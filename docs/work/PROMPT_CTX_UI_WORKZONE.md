# PROMPT — F7: Shell UI (FE + freestyle), autorização por papel e Work Zone

**Ref:** [PLAN_CTX_UI_WORKZONE.md](PLAN_CTX_UI_WORKZONE.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); receita HTML5-module: `sentinel-shell/apps/*` (harvest §1.5-⑧ — ler, nunca importar); **base de harvest dos editores: `sentinel-shell/apps/admin_matrix` e `admin_rules`** (PLAN §4.5 — cópia adaptada, TypeScript); referência funcional de execuções: `sentinel-shell/apps/ops_classification`; docs de API `docs/api/00…04`.
**Pré-requisito:** F5+F6 integradas (verificar na ETAPA 0); pré-requisitos do OPERADOR: entitlement HTML5 Application Repository; subaccount de teste com Work Zone standard (só para o elo de federação).
**Resultado:** (a) usuário do tenant assinado abre `https://<subdomain>-mav-ctx-shell.cfapps…`, faz login IAS e opera os 6 apps com dados reais; (b) wizard completo dispara o primeiro SCAN em ≤ 60 s e exibe o resumo de amostra (TC-CTX-21); (c) toda mutação com papel insuficiente responde 403 **do backend**; (d) apps federados no Work Zone de teste com navegação por intenção (elo dependente do operador — ver ETAPA 7).

> Categoria de criticidade: **CRÍTICO** — autorização na superfície OData inteira + approuter multitenant + contrato entre serviços (shell↔CAP). Seção `ATALHO DE VALIDAÇÃO PROFUNDA` mantida.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; referência estrutural: handlers/guards de `srv/service.js` (matrizes) e, no shell, a anatomia de app do `sentinel-shell/apps/admin_rules` (infra, não FE).
2. **Zero breaking changes** — A API não muda shape; autorização é aditiva mas **restritiva**: a suíte existente prova a retrocompat com usuários de teste recebendo roles (TC-F7-8). Sem kill-switch — autorização não se desliga.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Linhas citadas medidas em 2026-08-09; o arquivo evolui.
4. **Validação de premissas externas** — Todo recurso citado (entidade, módulo, env var, entitlement) verificado na ETAPA 0 antes da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — `@restrict` em action bound/unbound, FE V4 sem draft com actions em dialog e `TENANT_HOST_PATTERN` do approuter: cada um passa por smoke descartável (compile/deploy mínimo) antes de entrar no caminho de produção.
7. **Contrato de retorno de lib externa** — O único contrato externo NOVO que controla fluxo é o método de listagem de destinations do `@sap-cloud-sdk/connectivity` (consumido por `listSourceCandidates`): a assinatura e o shape de retorno são **medidos na ETAPA 0.3** (probe bloqueadora com `node_modules/@sap-cloud-sdk/connectivity/…` citado por arquivo:linha na tabela de findings) — nenhum código o consome antes da medição. Nenhuma outra lib externa controla fluxo nesta entrega.
8. **Mutação se reverte por CÓPIA** (`cp` + `sha1sum -c`), nunca por git — a onda pode conter trabalho não commitado.
9. **Harvest é cópia adaptada** — `grep -rn "sentinel/" ../mav-context-engine-shell/` → 0 ao final de TODA etapa que tocar o shell.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → 11); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada** — validação runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador. Ambiente genuinamente indisponível (sem login/credencial/dados) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador — nunca "smoke pendente — checks listados"; o par não é arquivado com ela aberta.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

Backend F1–F6 completo e sem UI; superfície OData aberta a qualquer papel (`srv/service.cds:11` guarda o marcador). Esta entrega cria o repo shell (ADR-0002), fecha a autorização, arma o primeiro SCAN imediato e federa os apps no Work Zone (ADR-0013). Decisões, fluxos reconciliados (matrizes — §0.1 do PLAN), UX e tabela papel→operações: PLAN §§3, 4 e 9.

---

## ETAPA 0 — Re-validação de premissas + probes (Complexidade: Média — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-08-09. Se a execução ocorrer >7 dias depois, re-validar todos os greps e abortar/atualizar em divergência.

### 0.1 Pré-requisitos integrados

```bash
git status --short -- srv/ test/    # arquivos-alvo com mudança não commitada → PARAR e pedir commit ao operador
git log --oneline -1 -- srv/service.js srv/lib/tenant-storage.js   # F5/F6 presentes no histórico
```

### 0.2 Ancoragem no alvo

- [ ] `grep -n "AJUSTE (F7" srv/service.cds` → linha 11 (marcador vivo).
- [ ] `grep -n "hasLiveScanJob" srv/connectors/scan.js` → ~228; `grep -n "async function recovery" srv/connectors/scan.js` → ~252; `grep -n "hasLiveScanJob" srv/connectors/scan.js | grep module.exports` → **0** (export é desta entrega).
- [ ] `grep -c "listSourceCandidates" -r srv/` → **0** (símbolo novo).
- [ ] `grep -n "Viewer\|Admin\|TenantAdmin" xs-security.json` → 3 role templates.
- [ ] `grep -n "entity RuleMatrices\|entity MatrixNotificationTargets\|entity Extractions" db/schema.cds` → 192/293/549.
- [ ] `ls ../mav-context-engine-shell 2>&1` → **falha** (repo ainda não existe); `ls ../sentinel-shell/apps/admin_rules/ui5-deploy.yaml` → existe (receita do harvest).
- [ ] Bases do harvest de editores: `ls ../sentinel-shell/apps/admin_matrix/webapp/controller ../sentinel-shell/apps/admin_rules/webapp/controller ../sentinel-shell/apps/ops_classification/webapp/controller` → controllers `.ts` presentes.
- [ ] `grep -c "JobRuns" srv/service.cds` → **0** (projeção é desta entrega).
- [ ] `grep -c "entity Systems" db/schema.cds` → **0** e `ls srv/catalog 2>&1` → falha (ADR-0027 é desta entrega); `grep -n "Proposta\|Aceita" docs/architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md` → **Aceita** (promoção é ato do operador; Proposta → PARAR).
- [ ] `cf marketplace -e html5-apps-repo` → planos `app-host`/`app-runtime` disponíveis (entitlement do operador).

### 0.3 Probes bloqueadoras (medir ANTES de codar — ADR-0020)

1. **Listagem de destinations**: localizar no `node_modules/@sap-cloud-sdk/connectivity` o método de listagem por service binding (candidato: `getAllDestinationsFromDestinationService`); escrever probe descartável no DEV (tenant assinado, `iss` do subdomain) e colar na tabela de findings: assinatura real, shape de retorno, presença das Additional Properties `MAV.*` (raiz × `originalProperties` — pitfall §4.9).
2. **`@restrict` por action**: smoke de compile (`cds compile srv/`) com uma annotation de prova em action bound e unbound — fixa a sintaxe que a ETAPA 1 usa.
3. **Federação Work Zone**: com a subaccount de teste do operador, medir o mecanismo real de content provider (CDM/app-host × site content × destinations design/runtime) e fixar o formato do artefato da ETAPA 7. **Subaccount indisponível** → registrar a decisão aqui, ETAPA 7 executa só a autoria do artefato e o elo de federação vira `DT-VALIDATION-RUNTIME-PENDING-<NN>` (comando/passos + esperado + bloqueador).

**Runtime:** as probes 1 e 3 SÃO runtime (outputs reais na tabela de findings); o restante é leitura.

---

## ETAPA 0b — Pré-etapa ADR-0027: Sistemas + catálogo de tipos (Complexidade: Média)

**Arquivos:** `db/schema.cds`, `srv/catalog/system-types.v1.json` (novo), `srv/service.cds`, `srv/service.js`, `test/lib/test-authz.js`

Schema aditivo do PLAN §2 (`Systems` + `Sources.system` opcional — retrocompat permanente, TC-F7-10); catálogo v1 com os tipos IAS/BTP_SUBACCOUNT/S4HANA/IAG (fontes recomendadas, guia SAP, receita `MAV.*`, `availability` — só `AUDITLOG` é `available` hoje); expor `Systems` (CRUD Admin) e o catálogo (function de leitura); guard: CREATE de `Sources` via catálogo recusa entrada `planned` (TC-F7-12). Casos TC-F7-10..12.

| # | Mutação (reverter por cópia + sha1sum) | Caso que TEM de falhar |
|---|---|---|
| M0 | marcar como `available` uma entrada sem conector no registry | TC-F7-12 (verificação estrutural) |

### Validação da Etapa 0b

**Estática:** `grep -n "entity Systems" db/schema.cds` → presente; `cds compile srv/` sem erro; `node -e "JSON.parse(require('fs').readFileSync('srv/catalog/system-types.v1.json'))"` → exit 0.
**Runtime:** suíte → 0 fail incl. TC-F7-10..12; M0 → exit 1; **deploy + upgrade de frota** → `cds upgrade` verde no tenant DEV e `SELECT COUNT(*) FROM …_SYSTEMS` responde (tabela criada).

---

## ETAPA 1 — Autorização por papel + retrocompat da suíte (Complexidade: Média)

**Arquivos:** `srv/service.cds`, `test/**` (helpers de usuário), `test/lib/test-authz.js` (novo)

Aplicar a tabela papel→operações do PLAN §9.6: `requires: 'Viewer'` no service; `Admin` nas actions de conteúdo/operação (inclui `requestExtraction`/`getDownloadUrl`); `TenantAdmin` em `uploadNotificationTemplate`/`setTemplateMode` e no CRUD de `NotificationSettings`; `@restrict` `READ→Viewer / *→Admin` nas entidades editáveis. Substituir o marcador de `srv/service.cds:11`. **Na mesma passada**: projeção `JobRuns` (`@readonly`, `excluding { payload, leaseUntil, lockedBy, runtimeCapSeconds }` — PLAN §4.1/P9b). **Na mesma etapa**: usuários mockados da suíte ganham as roles necessárias (helper único, não caso a caso) e nasce `test/lib/test-authz.js` com TC-F7-1..3 e TC-F7-9 (`JobRuns`: GET 200; toda mutação recusada; internos fora do $metadata).

### Validação da Etapa 1

**Estática:** `grep -c "AJUSTE (F7" srv/service.cds` → 0; `grep -c "requires" srv/service.cds` → ≥ 10; `grep -n "JobRuns" srv/service.cds` → projeção com `excluding`; `cds compile srv/` sem erro.
**Runtime:** `npm test` → **0 fail** (TC-F7-8 é a própria suíte verde); `node scripts/run-all-tests.js` com contagens anotadas.

---

## ETAPA 2 — Primeiro SCAN imediato (Complexidade: Baixa)

**Arquivos:** `srv/service.js`, `srv/connectors/scan.js` (export), `test/integration/test-scan-pipeline.js`

Implementar o hook `after CREATE Sources` do PLAN §4.2 (predicado `hasLiveScanJob` compartilhado — exportá-lo em `scan.js`); casos TC-F7-4..6.

| # | Mutação (reverter por cópia + sha1sum) | Caso que TEM de falhar |
|---|---|---|
| M1 | comentar o call site do hook (`after CREATE`) | TC-F7-4 |
| M2 | remover a checagem `hasLiveScanJob` do hook | TC-F7-6 |

### Validação da Etapa 2

**Estática:** `grep -n "after('CREATE', Sources" srv/service.js` → 1 hit; `grep -n "hasLiveScanJob" srv/connectors/scan.js | tail -1` → no `module.exports`.
**Runtime:** suíte de integração → 0 fail; M1/M2 → exit 1 no caso esperado; hash restaurado byte a byte.

---

## ETAPA 3 — `listSourceCandidates` (Complexidade: Média)

**Arquivos:** `srv/lib/destinations.js`, `srv/service.cds`, `srv/service.js`, `test/lib/test-authz.js` (TC-F7-7)

Function `@requires: 'Admin'` que lista as destinations do ASSINANTE (caminho tenant-aware do ADR-0023 — `iss` + `alwaysSubscriber`, método medido na probe 0.3) filtrando `MAV.connectorType` válido; retorno `[{ name, connectorType }]` — **nunca** credencial nem properties fora do contrato público.

| # | Mutação | Caso que TEM de falhar |
|---|---|---|
| M3 | remover o filtro `MAV.connectorType` | TC-F7-7 |

### Validação da Etapa 3

**Estática:** `grep -n "listSourceCandidates" srv/service.cds srv/lib/destinations.js srv/service.js` → presente nos 3.
**Runtime:** TC-F7-7 verde; M3 → exit 1; probe real no DEV (tenant assinado) devolvendo a destination de teste do consumer — output colado.

---

## ETAPA 4 — Esqueleto do shell (Complexidade: Média)

**Arquivos:** `../mav-context-engine-shell/**` (novo): `mta.yaml`, `approuter/`, `apps/shared/`, `package.json`, README

Criar o repo pela árvore do PLAN §9.7: approuter com `TENANT_HOST_PATTERN` (§3.5), rota autenticada `/odata/v4/main` → `mav-ctx-srv`, índice estático mínimo; recursos `mav-ctx-shell`/`mav-ctx-html5-host` + `mav-ctx-auth`/`mav-ctx-destination` como `existing-service`; `session-guard.js` adaptado em `apps/shared/`.

### Validação da Etapa 4

**Estática:** `grep -n "TENANT_HOST_PATTERN" mta.yaml` (shell) → 1; `grep -rn "sentinel/"` → 0; `grep -n "name: mav-ctx" mta.yaml` → todos os recursos novos.
**Runtime:** `mbt build` do shell → mtar gerado; `cf deploy` → approuter no ar; `curl -s -o /dev/null -w '%{http_code}' https://<subdomain-consumer>-mav-ctx-shell.cfapps…/` (após `cf map-route` do runbook) → **redirect de login (302/303)** — nunca 404 de rota.

---

## ETAPA 5 — Apps FE ×2: `ctx-sources` e `ctx-runs` (Complexidade: Média)

**Arquivos:** `apps/ctx-sources/`, `apps/ctx-runs/`

Manifest V4 + annotations LOCAIS + inbounds `semanticObject` por app (PLAN §4.4/§9.2); mutação só por action em dialog; progressividade P5; estados vazios com call-to-action (PLAN §9.4). `ctx-runs` com 4 visões — **Execuções** (`JobRuns` read-only, filtros por fonte/matriz, `lastError` visível), Achados, Notificações, Extrações.

### Validação da Etapa 5

**Estática:** por app: `grep -c "semanticObject" webapp/manifest.json` → ≥ 1; `grep -rn "draft" webapp/manifest.json` → 0; `ui5 build` + eslint verdes.
**Runtime:** deploy → apps abrem no índice standalone com dados reais; Execuções lista o job SCAN mais recente com status e janela; `requestExtraction` com Admin → 200; com Viewer → botão oculto **e** `curl` direto → **403**.

---

## ETAPA 5b — Editores harvestados ×2: `ctx-matrices` ← `admin_matrix` · `ctx-rules` ← `admin_rules` (Complexidade: Alta)

**Arquivos:** `apps/ctx-matrices/`, `apps/ctx-rules/`

Cópia **adaptada** (PLAN §4.5 — a tabela de adaptações por camada é o contrato desta etapa): modelo sem orgUnit, actions/payloads do CTX, contrato de erro snake_case via `handleApiError`, filtro custom dos ComboBoxes preservado, publicar/descartar explícitos (o rascunho de DOMÍNIO é a sessão de edição — PLAN §3.1), progressividade P5, inbounds Work Zone no manifest (o FLP caseiro do original NÃO migra — anti-catálogo).

### Validação da Etapa 5b

**Estática:** `grep -rn "sentinel/\|orgUnit\|orgunit" apps/ctx-matrices apps/ctx-rules` → **0**; `grep -c "semanticObject" webapp/manifest.json` → ≥ 1 por app; `ui5 build` + eslint verdes nos 2.
**Runtime:** editar matriz num tenant real — adicionar/remover vínculos de regra e fonte, mudar atributo avançado, **publicar UMA vez** → `SELECT COUNT(*) FROM …_MATRIXVERSIONS WHERE MATRIX_ID='…'` cresce em **exatamente 1**; `discardDraft` → zero versão nova; `setMatrixActive` com Admin → 200 + trilha; com Viewer → 403.

---

## ETAPA 6 — Wizard + settings (Complexidade: Alta)

**Arquivos:** `apps/ctx-onboarding/`, `apps/ctx-settings/`

Wizard **sistema-first** com o fluxo reconciliado (PLAN §4.6, passos 0–5: sistema do catálogo → fonte vinculada ao sistema → pack/matriz → destinatários → cadências → ativação; polling final); fontes `planned` do catálogo aparecem como roadmap informativo, nunca clicáveis; settings com kill-switch, `templateMode` e upload/preview de template CUSTOM (ADR-0025).

### Validação da Etapa 6

**Estática:** `ui5 build` + eslint verdes; i18n nos 3 arquivos do contrato.
**Runtime:** **TC-CTX-21 completo em DEV** — wizard num tenant limpo: picker mostra a destination real; pack instala matriz INATIVA; destinatários; ativação; SQL no container do tenant: `SELECT KIND, STATUS, SCHEDULEDAT FROM …_JOBS WHERE SOURCE_ID='…'` → `SCAN·QUEUED` ≤ 60 s da criação; tela final exibe contagens reais de `Events`/`Findings`. Outputs colados.

---

## ETAPA 7 — Content provider Work Zone (Complexidade: Média — elo de federação depende do operador)

**Arquivos:** `content/` do shell (formato fixado pela probe 0.3.3)

Autoria do artefato com os 6 apps/inbounds em **2 blocos** — Configuração (wizard, fontes, matrizes, regras, settings) e Operações (runs) — PLAN §3.6; visões por papel; deploy; federação na subaccount de teste (atos de cockpit: **operador** — runbook da ETAPA 8). O bloco Relatórios/Dashboards NÃO é criado (nasce com a frente Analyze).

### Validação da Etapa 7

**Estática:** artefato presente e referenciando os 6 apps (`grep` dos ids).
**Runtime:** apps visíveis no Work Zone de teste; intent `CtxMatrix-manage` abre o app federado. Subaccount indisponível → `DT-VALIDATION-RUNTIME-PENDING-<NN>` (decisão da 0.3.3) e o par **não** arquiva.

---

## ETAPA 8 — Docs de API + runbook (Complexidade: Baixa)

**Arquivos:** `docs/api/05_Autorizacao_e_Onboarding.md` (novo), `docs/api/requests/onboarding.http` (novo), `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` (§ shell)

Roles por operação (tabela §9.6 como contrato), `listSourceCandidates` (endpoint novo → doc + requests NESTA janela), fluxo do wizard; runbook: deploy do shell, `cf map-route` por subscriber, passos de federação do operador. Sem env var nova além do `TENANT_HOST_PATTERN` (documentado no runbook + mta do shell).

### Validação da Etapa 8

**Estática:** `grep -n "listSourceCandidates" docs/api/05_Autorizacao_e_Onboarding.md docs/api/requests/onboarding.http` → presente; `npm run gen:index && npm run lint:docs` → exit 0.
**Runtime:** n/a (only static) — documentação; nenhum caminho de código.

---

## ETAPA 9 — Validação consolidada (Complexidade: Baixa)

**Arquivos:** somente execução.

Registrar baseline antes: só contam regressões introduzidas aqui.

**Runtime (obrigatória):** `npm test` (CAP) → N passed, **0 failed**; `ui5 build` + eslint nos 6 apps → exit 0; `cds compile srv/` → exit 0; contagens na tabela de findings.

---

## ETAPA 10 — Cadeia de observação em DEV (porta 3) (Complexidade: Média)

**Arquivos:** somente execução (deploy dos dois repos já feito nas etapas 4–7).

Executar a cadeia §5.2 do PLAN, elos 1–8, com outputs reais colados — elos 3–4 em **SQL bruto** no container do tenant; elo 7 conforme ETAPA 7; elo 8 com usuário só-Viewer (403 do backend + botão oculto).

**Runtime:** a etapa inteira é runtime; evidência = outputs verbatim na tabela de findings e no relatório.

---

## ETAPA 11 — Sincronização de registries e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/*`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN.

> Última etapa, sempre. **Operações git NUNCA são etapa** — o PROMPT termina com registries sincronizados e checklist verde.

- [ ] DTs novas residuais → CONSOLIDADA + PENDENTES no mesmo ato; resolvidas → RESOLVIDA primeiro, depois REMOVER (nunca tachar).
- [ ] Nota de fecho no PLAN (`✅ EXECUTADO…`, Status → Executado) e `mv` do par para `done/` **somente** com as 3 portas atravessadas e nenhuma `DT-VALIDATION-RUNTIME-PENDING` ativa; senão, nota `**Status (AAAA-MM-DD):** parcial — <o que falta>`.
- [ ] Relink: `grep -rln "work/PROMPT_CTX_UI_WORKZONE\|work/PLAN_CTX_UI_WORKZONE" docs/ | grep -v done` → 0 após o move.

**Runtime:** n/a (only static) — registries e arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Premissas + 3 probes (SDK, @restrict, Work Zone) | Média (bloqueador) | leitura |
| 0b | Pré-etapa ADR-0027: Systems + catálogo (M0) | Média | schema.cds, catalog, service.*, test |
| 1 | Autorização + `JobRuns` read-only + retrocompat da suíte | Média | service.cds, test/** |
| 2 | Primeiro SCAN imediato (M1/M2) | Baixa | service.js, scan.js, test |
| 3 | `listSourceCandidates` (M3) | Média | destinations.js, service.* |
| 4 | Esqueleto do shell + approuter multitenant | Média | shell/** |
| 5 | Apps FE ×2 (sources, runs c/ Execuções) | Média | shell/apps/** |
| 5b | Editores harvestados ×2 (matrices, rules) | Alta | shell/apps/** |
| 6 | Wizard + settings (TC-CTX-21) | Alta | shell/apps/** |
| 7 | Content provider em 2 blocos (federação: operador) | Média | shell/content |
| 8 | Doc de API + requests + runbook | Baixa | docs/** |
| 9 | Validação consolidada | Baixa | execução |
| 10 | Cadeia §5.2 em DEV (SQL bruto) | Média | execução |
| 11 | Registries + arquivamento | Trivial | registries + par |

**Ordem:** 0 → 0b → 1 → 2 → 3 → 4 → 5 → 5b → 6 → 7 → 8 → 9 → 10 → 11. (0b vem antes da 1 — a autorização anota `Systems` também; 1–3 são independentes entre si após a 0b; 5, 5b e 6 podem paralelizar após a 4; 7 depende da 5/5b.)

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| — | — | — | — | — | — |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | — | — | — |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO — autorização da superfície OData + approuter multitenant + contrato shell↔CAP.

### Resumo de mudanças

- `@requires`/`@restrict` em todo o MainService (papel→operação do PLAN §9.6)
- Hook `after CREATE Sources` → job SCAN imediato (predicado compartilhado com recovery/scheduleNext)
- Function `listSourceCandidates` (destinations do assinante, tenant-aware)
- Repo shell novo: approuter multitenant + 6 apps + content provider

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Action guardada | `setMatrixActive` (`srv/service.cds`) | 403 sem `Admin`; 200 com | curl com token de cada papel |
| Hook | `after CREATE Sources` (`srv/service.js`) | job `SCAN QUEUED` ≤ 60 s | `SELECT KIND,STATUS,SCHEDULEDAT FROM …_JOBS WHERE SOURCE_ID='…'` |
| Function | `listSourceCandidates` | só destinations com `MAV.connectorType`; zero credencial | GET da function num tenant com destination de teste |
| Projeção | `JobRuns` (`srv/service.cds`) | GET 200; mutação recusada; sem `payload`/`lockedBy`/`leaseUntil` no $metadata | curl GET/POST + inspeção do $metadata |
| Versionamento | `MatrixVersions` após sessão de edição no `ctx-matrices` | N edições + 1 publish → **+1 versão** (nunca 1 por edição) | `SELECT COUNT(*) FROM …_MATRIXVERSIONS WHERE MATRIX_ID='…'` antes/depois |
| Entidade nova | `Systems` + `Sources.system` (ADR-0027) | fonte SEM sistema segue 100% funcional; filtro por sistema isola pelo join | TC-F7-10/11; `SELECT COUNT(*) FROM …_SOURCES WHERE SYSTEM_ID IS NULL` |
| Rota multitenant | `TENANT_HOST_PATTERN` (shell mta) | `<subdomain>-mav-ctx-shell…` → login IAS | curl -w '%{http_code}' → 302/303 |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| `@sap-cloud-sdk/connectivity` | listagem de destinations (probe 0.3.1) | preencher na ETAPA 0 com arquivo:linha | `node_modules/@sap-cloud-sdk/connectivity/…` |

### Sintomas esperados se quebrar

| Sintoma observável | Provável elo quebrado |
|---|---|
| Suíte inteira 403 | roles ausentes nos usuários mockados (Etapa 1) |
| Wizard fecha e SCAN só ~10 min depois | hook ausente/call site comentado — recovery é quem agendou |
| Picker do wizard sempre vazio | método/iss errado no `listSourceCandidates` (probe 0.3.1) |
| 404 na URL do subscriber | rota não mapeada (`cf map-route` do runbook) |
| App abre sem dados com 401 no console | approuter sem rota autenticada para `/odata/v4/main` ou XSUAA não compartilhado |

### Comandos de smoke profundo

```bash
# papel→operação com token real de cada role
curl -s -o /dev/null -w '%{http_code}' -X POST "$SRV/odata/v4/main/setMatrixActive" -H "Authorization: Bearer $VIEWER_TOKEN" …  # 403
# job imediato
cf ssh mav-ctx-srv -c "node /tmp/diag.js 'SELECT KIND,STATUS FROM ..._JOBS ORDER BY CREATEDAT DESC LIMIT 3'"
```

### Cobertura runtime conhecida

- **Suíte default:** TC-F7-1..8 (authz, hook, function); suíte integração do scan.
- **Opt-in / E2E:** cadeia §5.2 (ETAPA 10) — exige DEV com tenant assinado.
- **Smoke manual obrigatório:** federação Work Zone (cockpit do operador); atribuição de role collections a usuários IAS.
