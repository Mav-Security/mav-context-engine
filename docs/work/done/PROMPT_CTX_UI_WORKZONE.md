# PROMPT — F7: Shell UI (FE + freestyle), autorização por papel e Work Zone

**Status (2026-08-14):** Executado — par arquivado por decisão do operador. ETAPAs 0 a 12 concluídas (25 suítes verdes, lints em zero); a `DT-VALIDATION-RUNTIME-PENDING-02` foi fechada com o resíduo convertido em `DT-CTX-WZ-SERVING-01` (⏸️ serving da federação Work Zone — aguarda SAP; dossiê em [docs/operations/incidents/2026-08-14-workzone-federation.md](../../operations/incidents/2026-08-14-workzone-federation.md)) e `DT-CTX-CHECKDEST-RUNTIME-01` (⛔ ato do operador). Acesso oficial ao produto: approuter customizado (runbook §8.2).
>
> **Movido a `done/` em 2026-08-14** pela decisão acima — nada mais deste PROMPT está pendente; os ajustes remanescentes de front-end migraram para os PLANs novos abertos em 2026-08-11.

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

## ETAPA 12 — Verificação de destination no passo Fonte (Complexidade: Média)

**Arquivos:** `srv/connectors/check.js` (novo), `srv/connectors/auditlog.js`, `srv/lib/errors.js`, `srv/service.cds`, `srv/service.js`, `test/lib/test-source-check.js` (novo), `test/lib/test-authz.js`, `docs/api/05_Autorizacao_e_Onboarding.md`, `docs/api/00_Contrato_de_Erro.md`, `docs/api/requests/onboarding.http`, `../mav-context-engine-shell/apps/ctx-onboarding/**`

Fechar o buraco que a ETAPA 3 deixou aberto: o picker prova que a destination EXISTE e cumpre o contrato, não que ela FUNCIONA — segredo errado, URL trocada ou cliente OAuth sem permissão passam por tudo e só falham na primeira varredura, quando o cliente já saiu da tela. Action `checkSourceDestination(destinationName)` `@requires: 'Admin'`, retorno em tipo NOMEADO `SourceCheckResult`, escopo de tenant pelo `subdomainOf(req)` do ADR-0023 (nunca `req.data`). Três camadas, cada uma com `stage` próprio: `DESTINATION` (contrato `MAV.*`, pelo ponto único `resolveSourceDestination`), `CONNECTOR` (existe leitor para o tipo) e `CREDENTIAL` (**leitura real** contra a origem — 1 página, janela de 5 min, orçamento 1, teto `SOURCE_CHECK_TIMEOUT_MS` = 15 s, menor que o do worker porque aqui há um humano esperando). Falha de verificação é **resultado** `ok: false` + diagnóstico, nunca exceção — no wizard isso é estado de tela; continuam erro tipado o campo ausente, o contexto de assinante ausente e a destination inexistente. No `ctx-onboarding`: verificação ao selecionar a conexão, ocupado com texto próprio, sucesso discreto, falha exibindo a `message` do servidor **como veio** (norma item 7) com "testar de novo" ao lado — e continuar reprovado exige confirmação que diz a consequência (a fonte nasce e não lê nada até o cadastro ser corrigido). Textos nos dois bundles, chaves idênticas.

| # | Mutação (reverter por cópia + sha1sum) | Caso que TEM de falhar |
|---|---|---|
| M4 | desligar a guarda da camada 2 (`if (!probe)` em `check.js`) | TC-F7-13i |
| M5 | remover a regra "`CONNECTOR_MAX_PAGES` é sucesso" da probe `AUDITLOG` | TC-F7-13e |
| M6 | renomear um campo do objeto devolvido (`checkedAt`) | TC-F7-13f0 (+ 13b) |

### Validação da Etapa 12

**Estática:** `grep -n "checkSourceDestination" srv/service.cds srv/service.js srv/connectors/check.js docs/api/05_Autorizacao_e_Onboarding.md docs/api/requests/onboarding.http` → presente nos 5; `grep -c "SourceCheckResult" srv/service.cds` → 2 (declaração do tipo + retorno da action); `node --check` em todo arquivo `.js` tocado → exit 0; `npm run lint:docs` → exit 0; no shell, `npm run lint` → exit 0 e `diff` das chaves dos dois bundles do `ctx-onboarding` → sem diferença.
**Runtime:** `npm test` → 25 suítes, **0 fail** — 17 casos de TC-F7-13 em `test-source-check.js` mais TC-F7-13q/r (autorização) em `test-authz.js`; M4/M5/M6 → exit 1 **só** no caso esperado, hash do arquivo restaurado byte a byte. **Em DEV** (elo novo da `DT-VALIDATION-RUNTIME-PENDING-02`): `POST /main/checkSourceDestination {"destinationName":"Central_Audit_Log_Service"}` com token do assinante → `ok: true`, `stage: "CREDENTIAL"`, `connectorType: "AUDITLOG"`; a MESMA destination com `clientSecret` adulterado no cockpit → `ok: false`, `stage: "CREDENTIAL"`, `code: "source_check_read_failed"` e `HTTP 401` na `message`; destination sem `MAV.connectorType` → `ok: false`, `stage: "DESTINATION"`.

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
| 12 | Verificação de destination no passo Fonte (M4/M5) | Média | check.js, service.*, errors.js, test, docs/api, shell/ctx-onboarding |
| 11 | Registries + arquivamento | Trivial | registries + par |

> A numeração não é monotônica de propósito: a ETAPA 11 é o fechamento do par e **executa por último**, como manda o PROMPT_GUIDE §7.2. A ETAPA 12 nasceu depois dela, já com os registries apontando para esse número — renumerar trocaria referência em quatro documentos para ganhar só a aparência de ordem. A ordem de execução é a desta tabela.

**Ordem:** 0 → 0b → 1 → 2 → 3 → 4 → 5 → 5b → 6 → 7 → 8 → 9 → 10 → 12 → 11. (0b vem antes da 1 — a autorização anota `Systems` também; 1–3 são independentes entre si após a 0b; 5, 5b e 6 podem paralelizar após a 4; 7 depende da 5/5b. A **12** é adendo do par reaberto: depende da 3 — reusa o ponto único de resolução — e da 6, que é a tela onde ela aparece; a 11 continua sendo a última, sempre.)

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0.3.1 | 🔴 **Alta** | `getAllDestinationsFromDestinationService` faz **fallback silencioso para o PROVIDER**: `(await getSubscriberToken(options))?.serviceJwt \|\| (await getProviderServiceToken(options))` (`destination-accessor.js:105-106`); falha do token de subscriber vira só `logger.warn` (`get-subscriber-token.js:42-45`). **Medido no DEV:** `iss` de subdomain inexistente → devolve as 2 destinations do provider **sem lançar**; JWT forjado → idem. É o mesmo defeito do ADR-0023 (F1/F3) reencarnado na listagem — e `alwaysSubscriber` **não existe** aqui (`AllDestinationOptions = Omit<…,'selectionStrategy'…>`, `destination-accessor-types.d.ts:109`) | O picker do wizard mostraria `SMTP_MAIL` e `mav-ctx-auditlog-mgmt` (provider) como se fossem do cliente — vazamento cross-tenant na UI de onboarding | `listSourceCandidates` valida o token do tenant **antes** de listar (`serviceToken('destination',{jwt})` **lança** com token inválido — medido) e recusa com erro tipado; teste discriminador + mutação na ETAPA 3 |
| F2 | 0.3.1 | 🟠 Média | Na **listagem**, as Additional Properties `MAV.*` ficam em `originalProperties` **na raiz** (item cru sem wrapper `destinationConfiguration`) — **diferente do `getDestination`**, onde vivem em `originalProperties.destinationConfiguration` (pitfall §4.9). Causa medida: `getDestinationConfig` só desembrulha se a chave existir (`destination.js:127-131`) | Fixture/leitor escrito pelo shape do `getDestination` não acha `MAV.connectorType` na listagem — falharia em silêncio devolvendo lista vazia | Leitor da function usa o shape da LISTAGEM; fixture do teste replica o shape medido; pitfall §4.9 ganha a ressalva |
| F3 | 0.3.1 | 🟠 Média | A listagem **devolve `clientSecret` e `tokenServiceUrl`** em claro (12 chaves de topo medidas; `authTokens` é removido, o resto não) | Se a function projetar o objeto do SDK, credencial do cliente vaza pela API do produto | Projeção explícita `{name, connectorType}` — nunca spread do objeto do SDK; caso de teste conferindo ausência de `clientSecret` |
| F4 | 0.3.2 | 🔴 **Alta** | `@requires`/`@restrict` **não aparecem no `$metadata`** (0 ocorrências de `requires` no EDMX; a entidade com `@restrict` sequer ganha `<Annotations>`). Só `@readonly` vira `Capabilities.*Restrictions` | A UI **não consegue** ocultar botão lendo o `$metadata` — o desenho do PLAN §9.6 ("UI oculta, backend barra") precisa de outra fonte para o lado da UI | Apps leem os escopos do usuário pelo `/user-api/currentUser` do approuter (ETAPA 4/5); a autorização real continua 100% backend |
| F5 | 0.3.2 | 🟠 Média | Em **action unbound**, o `grant` do `@restrict` é **descartado** e reescrito para o nome da action (`auth/restrictions.js:80-88`); `where` instance-based idem. E `to` omitido vira `['any']` = irrestrito (`:51`, `:81`) | `@restrict` em action daria falsa sensação de proteção | ETAPA 1 usa **`@requires`** nas 16 actions/functions (forma honesta); `@restrict` só em entidade |
| F6 | 0.3.2 | 🟠 Média | `@readonly` (405) dispara **antes** de `@restrict` (403) (`auth/index.js:73` vs `:79`) | Em entidade `@readonly`, `@restrict` com `grant:'*'` é inerte; e `NotificationTemplates` **não pode** ganhar `@readonly` (engoliria o guard 403 tipado — o próprio `service.cds:74-80` já documenta) | Nas 10 entidades `@readonly`, `@restrict` só com `grant:'READ'`; `NotificationTemplates` intocada |
| F7 | 0.3.2 | 🔴 **Alta** | **A suíte inteira usa `cds.User.Privileged`**, que curto-circuita os 3 pontos de rejeição (`req/user.js:60-66`; `auth/service.js:12`). Impacto na retrocompat: **zero 403** — mas a cobertura da autorização também é **zero** | A autorização entraria em produção sem um único teste que a prove; TC-F7-8 como estava ("suíte verde") não prova nada | TC-F7-1..3 **obrigatoriamente** com usuário NÃO-privilegiado (`new cds.User({id,roles:['Viewer']})`); TC-F7-8 rebaixado a checagem de não-regressão |
| F8 | 0.3.2 | 🟢 Baixa | `roles4` usa `String.includes` quando `@requires` é string: role cujo nome contenha `any` desliga o check (`auth/service.js:4-8`). Os 3 papéis atuais são seguros | Armadilha para papel futuro | Usar **sempre a forma de array** nas annotations |
| F9 | 0.3.2 | 🟢 Baixa | `excluding` **não remove** as NavigationProperties `source`/`matrix` da projeção `JobRuns` | UI poderia navegar de `JobRuns` para `Sources`/`RuleMatrices` | Aceito (a navegação é útil e as duas já são expostas com autorização própria); documentado |
| F10 | 0.3.3 | 🔴 **Alta** | A federação **não passa pela assinatura SaaS** nem pelo canal "HTML5 Apps" (que só enxerga o repo da própria subaccount — vazio no consumer). O mecanismo suportado é **HTML5 Business Solution as Content Provider**: `sap.cloud.service` + `"public": true` em todo manifest, `html5-apps-repo` **app-host E app-runtime** no provider, destination **design-time** (endpoint `/applications/cdm/<service>`) + destination **runtime** com `CEP.HTML5contentprovider: true`, importadas na subaccount consumer | O PLAN §3.7 deixou o formato em aberto ("probe fixa"); sem isso a ETAPA 7 construiria o artefato errado | ETAPA 7 segue o mecanismo medido; `cdm.json` + 2 destinations no `mta.yaml` do shell; passos de cockpit viram runbook (ETAPA 8) |
| **F14** | 3 (runtime) | 🔴 **Alta — vazamento cross-tenant, pego só na porta 3** | A guarda anti-fallback da ETAPA 3, **como projetada, não segurava**. Ela chamava `serviceToken('destination', { iss })` e aceitava qualquer token devolvido — porque a probe 0.3.1 mediu esse método **lançando** com JWT forjado, e eu generalizei para o `iss`. **A generalização é falsa**: medido no DEV em 2026-08-10, `iss` de subdomínio inexistente (`subdomain-que-nao-existe-zzz9`) devolve um token do PROVIDER **sem erro nenhum**, e a listagem feita com ele trouxe `mav-ctx-auditlog-mgmt` — destination da MAV — como se fosse candidata a fonte do cliente | O picker do wizard mostraria conexões do provedor a um assinante. Nenhuma suíte pegaria: os stubs devolviam "um token" e o teste dava verde Corrigido em **duas rodadas, ambas dirigidas por medição** (a 1ª correção quebrou o caso legítimo e a 2ª medição explicou por quê): (a) a guarda passou a comparar o claim `ext_attr.zdn` do token emitido com o subdomínio pedido, recusando na divergência; (b) descobriu-se que **`serviceToken('destination', { iss })` IGNORA o `iss`** e devolve token do provider até para subdomínio legítimo — só `jwt` é honrado. Desenho final: `listSourceCandidates` **exige o token da requisição** (inforjável: o CAP já o validou) e o caminho por `iss` foi removido em vez de mantido como porta que só falha. Casos TC-F7-7c2/c3. **Re-medido no DEV após redeploy:** token do assinante → 1 candidata (`Central_Audit_Log_Service`, sem credencial); token do provider fingindo ser assinante → `destination_listing_tenant_unresolved`; sem token → `destination_tenant_context_required` |
| F12 | 0b | 🟠 Média | **Defeito PRÉ-EXISTENTE desenterrado pelo teste novo:** `INSERT.into(Sources).entries([...])` em **lote** é recusado com `field_required('destinationName')`. Causa: o guard `before ['CREATE','UPDATE'] Sources` (`srv/service.js:180`) desestrutura `req.data.destinationName`, e num lote o CAP entrega `req.data` como **array** — o campo vem `undefined` e a guarda rejeita a operação inteira. Não é regressão desta entrega | Nenhum caminho de produção insere fontes em lote hoje (UI e wizard inserem uma a uma), mas qualquer importação em massa futura bate nisso; e o mesmo padrão pode existir em outros guards que leem `req.data` direto | Não corrigido aqui (fora do escopo da F7 e sem consumidor): registrado como `DT-CTX-GUARD-BATCH-01`. O teste insere uma por vez, com o motivo no comentário |
| **F24** | 4/8 (runtime) | 🔴 **Alta — nenhum app carregava dados** | **Rota do backend no approuter apontava para um caminho inexistente.** O serviço declara `@path: '/main'` **com barra inicial**, que no CAP é caminho ABSOLUTO — ele responde em `/main`, e não em `/odata/v4/main`. Eu escrevi a rota (e a doc de API nova, e a coleção `.http`) assumindo o caminho convencional. Medido no backend: `/odata/v4/main/$metadata` → **404**; `/main/$metadata` → **403 "User system is lacking required roles: [Viewer]"** (existe, e a autorização funciona). As coleções das frentes anteriores (01–04) já usavam `{{host}}/main/…` — a convenção do repositório estava certa e eu a contrariei | Todo app abria e falhava com 404 em cada chamada; o produto parecia vazio | Approuter reescreve `^/odata/v4/main/(.*)$` → `/main/$1`: a URL pública dos apps segue a convenção do CAP e o backend recebe o caminho real. Doc 05 e `onboarding.http` corrigidos para `/main` (com nota explicando a diferença entre chamada direta e pelo shell) |
| **F22** | 6 (runtime) | 🔴 **Alta — o app não abria** | **Modelo do Component não propaga para view do router no `onInit`.** O `ctx-onboarding` lia `this.getView().getModel("wiz")` dentro do `onInit`; numa view criada pelo router o `onInit` roda ANTES de a view ganhar pai, a propagação de modelos do component ainda não aconteceu e o retorno é `undefined` — `TypeError: Cannot read properties of undefined (reading getData)` no primeiro carregamento. O mesmo valia para o bundle `i18n` | O assistente de onboarding — o app mais importante da entrega — não abria | `_m()` e `_t()` passam a ler de `getOwnerComponent()`. Varredura nos outros 5 apps: **só este** tinha o padrão (os demais criam o modelo na própria view ou já usavam `getOwnerComponent`). Deployado e verificado |
| **F23** | 6 | 🟠 Média (decisão do operador) | **A superfície standalone era uma lista de links HTML** — "nem parece Fiori". O PLAN §3.5 tinha decidido assim de propósito (anti-catálogo: nada de FLP caseiro), mas a decisão media o custo errado: o anti-catálogo rejeita FLP caseiro **como entrada principal**, e essa continua sendo o Work Zone. O fallback merecia ser um launchpad de verdade | Primeira impressão pobre para todo cliente sem Work Zone e para MSSP/SOC | App **`ctx-launchpad`** novo, harvest adaptado do FLP maduro do produto anterior (ShellBar, tiles Fiori em 2 blocos, menu de usuário, troca de idioma, logout). É a nova home do approuter; **não** entra no CDM nem declara inbound — no Work Zone o launchpad é o próprio Work Zone |
| **F21** | 10 (runtime) | 🟠 Média | **A rota sem prefixo de tenant produzia um erro de OAuth indecifrável.** O operador abriu `mav-ctx-shell.cfapps…` (sem subdomínio) e recebeu *"OpenID provider cannot process the request due to configuration issues / Authorization Request Error"*. Rastreada a cadeia: nessa entrada o `TENANT_HOST_PATTERN` captura vazio e o approuter monta o authorize contra `authentication.us10.hana.ondemand.com` — host que não pertence a subaccount nenhuma (medido lado a lado com a URL do assinante, que monta `customer-consumer-subaccount.authentication.us10…` e funciona) | Erro que não aponta para a causa, no primeiro contato com a UI; e o diagnóstico natural ("problema no IAS") leva para o lado errado | **Rota sem prefixo REMOVIDA do `mta.yaml`** — num SaaS multitenant não existe entrada de UI do provider, e sem a rota o engano vira 404 legível em vez de erro de OAuth. Armadilha também documentada no runbook §8.2 |
| **F18** | 7 (runtime) | 🔴 **Alta — todos os apps dariam 503** | **O HTML5 Application Repository normaliza o nome do app**: `sap.app.id: "ctx-sources"` é publicado como **`ctxsources`**. Medido: `/applications/content/ctxsources/manifest.json` → **200**; `/applications/content/ctx-sources/manifest.json` → **503**. As rotas do approuter pediam a forma com hífen. E o CDM identifica o mesmo app pela forma **com** hífen (`businessapp: ctx-sources`) — as duas superfícies pedem grafias diferentes, e só uma existe no repositório | Cada app responderia 503 no standalone; a federação poderia funcionar ou não, dependendo de qual grafia o Work Zone usa para montar a URL | **Duas rotas de origem por app** (`/ctx-sources/**` e `/ctxsources/**`) apontando para o mesmo destino normalizado — 12 rotas em vez de 6, e a classe de falha some. Documentado no `approuter/README.md` do shell |
| **F19** | 7 (runtime) | 🟠 Média | O endpoint do CDM é `https://html5-apps-repo-rt.cfapps.**us10**.hana.ondemand.com` — **código de região puro**, enquanto `${default-domain}` do MTA resolve para `cfapps.us10-001…`. É exatamente o risco R1 previsto pela probe 0.3.3, agora **confirmado com o valor real** lido do binding | A destination design-time criada pelo deploy apontaria para um host inexistente e a federação falharia tarde, no cockpit | O host correto está medido e vai para o `mta.yaml`/runbook; o gate do runbook (GET no endpoint antes de qualquer passo de cockpit) já existia por causa da probe |
| **F20** | 7 (runtime) | 🟢 Baixa | O approuter **recusa token de `client_credentials`** — as rotas `xsuaa` exigem sessão de usuário (authorization code). Toda resposta a `Bearer <token técnico>` é a página de bootstrap de login (HTTP **200**, não 401/302), o que também explica por que um `curl` ingênuo parece indicar rota desprotegida | A cadeia visual do shell **não é validável por script**: exige login real no navegador, com role collection atribuída | Elo 1 da cadeia §5.2 (login + índice + apps na tela) fica como validação do operador; o que é automatizável foi validado por API (conteúdo publicado, CDM, backend) |
| **F15** | 6 | 🔴 **Alta — atinge a promessa do wizard (TC-CTX-21)** | **Ordem ativação × classificação.** O wizard cria a fonte no passo 1 (que dispara SCAN imediato — ETAPA 2) e só ativa a matriz no passo 5. Se a varredura fechar antes da ativação, o classificador roda com a matriz ainda inativa, **marca `Events.classifiedAt`** (`srv/lib/classifier.js:267,329`) e os eventos **nunca são reavaliados** — `classifiedAt` não-nulo os exclui do próximo ciclo. Resultado: o resumo de amostra do wizard mostra "N eventos, **0 achados**" com frequência, e o cliente conclui que o produto não detecta nada logo no primeiro contato | A promessa "primeira varredura com resumo" entrega o número que mais desanima. Achado por leitura de código pelo agente do wizard, não por execução | **Não corrigido nesta entrega** (é decisão de produto: reabrir janela de classificação ao ativar × classificar só com matriz ativa × marcar `classifiedAt` por matriz). A UI trata com honestidade (explica que zero achado aqui não é falha e que os ciclos seguintes rodam com a matriz ligada) e o caso vira `DT-CTX-ATIVACAO-CLASSIFICACAO-01` |
| **F16** | 5b | 🟠 Média | **`UpsertSimpleRule` contorna a guarda de conteúdo gerenciado.** O `before(['UPDATE'], Rules)` recusa PATCH que toque `CONTENT_FIELDS` em regra `origin=PACK` (`srv/service.js:337-343`), mas a **action** faz `UPDATE(Rules).set(payload)` direto (`:376`) sem passar por esse handler — só `baselineProtected` a barra. Regra de pack **não** protegida tem o conteúdo reescrito pela action e recusado pelo PATCH: dois caminhos, duas respostas | O invariante do ADR-0022 ("conteúdo managed é imutável; customizar é copiar") vale só em metade da superfície | Registrado como `DT-CTX-UPSERT-PACK-GUARD-01`. A UI desabilita os campos, mas isso é ornamento (L10) |
| **F17** | 6 | 🟢 Baixa | `NotificationSettings`: o `before('UPDATE')` grava `disabledBy/disabledAt`, o `before('CREATE')` **não**. Num tenant sem a linha `DEFAULT`, um CREATE já com `digestEnabled:false` registraria a decisão **sem autor nem data** | Buraco pontual de trilha, no primeiro toque do tenant | UI contorna (cria com defaults e só então faz o PATCH); a guarda pertence ao serviço → `DT-CTX-SETTINGS-CREATE-TRAIL-01` |
| F13 | 0b | 🟢 Baixa | O guard "conector `planned` não vira fonte" não pôde ficar no `CREATE Sources`: `Sources` guarda só o ponteiro, e o `connectorType` vive na destination — validar no CREATE exigiria resolver a destination (chamada externa) no caminho de request | Um CREATE direto via API ainda pode apontar para destination de conector `planned` | Guard fica onde o consumidor real está: `listSourceCandidates` marca `available` por candidato (ETAPA 3) e o wizard não oferece o indisponível; o backstop de runtime já existe (`ingest_unknown_connector`, 422, no fecho do SCAN). Desvio do esboço do PROMPT registrado aqui |
| F11 | 0.3.3 | 🟠 Média | Risco documentado: o `${default-domain}` deste org resolve para `cfapps.us10-001…`, mas o endpoint CDM espera o **código de região puro** (`us10`) — fonte de 404 silencioso na destination design-time. Pré-requisito duro adicional: provider e consumer no **mesmo IAS** | Federação falha na criação do content provider, tarde | Gate explícito na ETAPA 7: `GET` autenticado na URL da DT **tem** de devolver o JSON do CDM antes de qualquer passo de cockpit |

> **F14 a F24** ficaram registrados nos blocos de validação das próprias ETAPAs (0.3 a 8), e não aqui. São os cinco que só o runtime pegou — `serviceToken({iss})` ignorando `iss`, a normalização de nome do HTML5 repo, o código de região do CDM, `getView().getModel()` em `onInit` de view do router e o `@path: '/main'` absoluto — mais os de topologia do approuter. Não foram movidos para esta tabela: reescrevê-los de memória perderia a evidência que está junto da etapa que os mediu.

**Onda de qualidade da UI e correções (2026-08-11).** Findings da passada aberta pelo operador (*"faça uma lista de qualidade … e atualize o shell"*) e das correções que ela desencadeou. Todos foram corrigidos nesta mesma onda, salvo onde a coluna Decisão diz outra coisa.

| # | Etapa | Severidade | Descrição | Impacto | Decisão |
|---|---|---|---|---|---|
| F25 | 12 | 🔴 **Alta** | **`@assert.unique` na forma de ELEMENTO é inerte no CAP** — só a forma de entidade chega ao DDL. Medido: `cds compile --to sql` emite 4 constraints, nenhuma em `Sources`, apesar da anotação sobre `destinationName` (`db/schema.cds:152`) | Duas fontes para a mesma destination ⇒ o mesmo evento entra duas vezes (a unicidade de `Events` inclui `source`) e o cliente recebe **alerta duplicado**. O schema afirmava uma proteção inexistente | Guarda em código (`source_destination_taken`, 409) + anotação inerte REMOVIDA + TC-F7-14a/b/c/d, provados por mutação. Resíduo de constraint real: `DT-CTX-SOURCE-UNIQUE-INERTE-01` |
| F26 | 12 | 🔴 **Alta** | **Extensão de controller do FE exige sufixo `.controller.js`** — arquivo gravado como `EmptyStates.js` com `controllerName` no manifest ⇒ 404 e o app inteiro morre em cascata. Atingiu **dois** apps (`ctx-sources`, `ctx-runs`) | Tela branca. Build, lint e a checagem de dependências AMD passavam: nenhum lia o `manifest.json` | Arquivos renomeados; `tools/check-deps.js` passou a **ler o manifest** e achou o segundo app sozinho. Regra na norma de UI |
| F27 | 12 | 🔴 **Alta** | `ctx-settings` chamava `ApiError.setBundle()`, método que o módulo compartilhado não tem (ele expõe `init`) — `TypeError` dentro do `.then` do `onInit`, engolido pelo `.catch` genérico | A tela de configurações da assinatura ficava **100% inoperante**, exibindo "não foi possível carregar" como se fosse falha de rede | Linha removida (o `Component` já entrega o bundle). Achado pela revisão adversarial, confirmado por dois juízes independentes |
| F28 | 12 | 🔴 **Alta** | `subdomainOf(req)` devolvia `null` para usuário legítimo: as três fontes que consulta dependem da forma de `authInfo`/`tokenInfo` do `@sap/xssec`, e nesta versão nenhuma responde — num tenant cujo subdomínio o próprio log do CAP imprimia | `listSourceCandidates` recusava com `destination_tenant_context_required` (500) e o passo Fonte do wizard não abria | 4ª fonte: claim `ext_attr.zdn` lido do bearer JÁ VALIDADO pelo CAP. Subdomínio vindo de `req.data`/query continua proibido (ADR-0023). Diagnóstico nomeando a fonte que falhou, para não custar um deploy por hipótese |
| F29 | 12 | 🟠 Média | **Dois `before` na mesma entidade, um lendo a tabela e o outro recusando, travam o SQLite de teste** — `test-rule-motor.js` parava no primeiro caso, sem saída, 3 execuções de 3. Ler-e-recusar dentro do MESMO handler funciona | Regressão introduzida e removida na mesma onda; a suíte foi de 17 s para timeout | Checagem de unicidade movida para dentro do handler de cadência, e **antes** dele — porque o guard de cadência ainda lê `req.data` direto e recusaria um lote com `field_required` (DT-CTX-GUARD-BATCH-01, aberta) |
| F30 | 12 | 🟠 Média | `ctx-rules` era o único dos 7 sem a rota curinga `^(.*)$` para o `html5-apps-repo-rt` no `xs-app.json` | Dentro do Work Zone os arquivos do próprio app não seriam servidos — o app não abriria | Rota acrescentada. Achado pela lente de consistência da revisão adversarial |
| F31 | 12 | 🟠 Média | **Texto servido pelo BACKEND não é traduzido.** O catálogo era o menor caso (30 campos); há ainda 36 templates de `errors.js` — que alimentam os 7 apps, porque a norma manda exibir a `message` do servidor — mais 16 fragmentos de detalhe, 14 campos de content pack e o `Jobs.lastError` | Tela em inglês com frases em português. E só corrigir o backend não bastava: `fetch` manda o `Accept-Language` do NAVEGADOR, não o idioma escolhido no menu | Catálogo passou a responder por `req.locale` e o `ctx-onboarding` carimba o cabeçalho com o idioma do UI5. O resto virou `DT-CTX-I18N-BACKEND-01` — a parte dos packs exige decisão de produto (o texto é GRAVADO no container do assinante, não servido) |
| F32 | 12 | 🟢 Baixa | Três agentes isolados implementaram a MESMA decisão ("estou no Work Zone?") de dois jeitos diferentes, cada um rejeitando explicitamente o critério do outro — e ambos com razão, porque cada sinal tem um ponto cego | Barra dupla ou barra ausente, dependendo de como o Work Zone carrega o app | `apps/shared/surface.js` combina os dois sinais e **documenta o ponto cego que sobra** (Work Zone servindo o `index.html` dentro de iframe). Virou §2.2 da norma de UI |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| ✅ DT-CTX-ATIVACAO-CLASSIFICACAO-01 **(FECHADA em 2026-08-11)** | 6 | Evento classificado antes da ativação da matriz nunca é reavaliado — o resumo da primeira varredura mostra 0 achados com frequência | 🔴 Alta | **Decisão de produto do operador**, não de implementação: três caminhos possíveis (reabrir janela ao ativar · não classificar sem matriz ativa · `classifiedAt` por matriz), com custos diferentes | — **Decisão do operador:** caminho "b", não classificar sem matriz ativa. Fechada com as 3 portas; prova e consequências em [DIVIDA_TECNICA_RESOLVIDA §5](DIVIDA_TECNICA_RESOLVIDA.md).
| DT-CTX-UPSERT-PACK-GUARD-01 | 5b | `UpsertSimpleRule` contorna a imutabilidade de conteúdo gerenciado que o PATCH aplica | 🟠 Média | Fora do escopo da F7 (é do motor); exige extrair a guarda para função única chamada pelos dois caminhos + teste de paridade |
| DT-CTX-GUARD-BATCH-01 | 0b | Guard de `Sources` recusa INSERT em lote (lê `req.data` como objeto) | 🟠 Média | Sem chamador em produção hoje; a correção pede varredura dos demais guards com o mesmo padrão, o que é frente própria |
| DT-CTX-SETTINGS-CREATE-TRAIL-01 | 6 | `CREATE` de `NotificationSettings` não grava trilha (o `UPDATE` grava) | 🟢 Baixa | Buraco pontual; a UI contorna criando com defaults antes do PATCH — contorno de cliente não é guarda, mas o risco é baixo |
| DT-CTX-SOURCE-UNIQUE-INERTE-01 | 12 | Unicidade de `Sources.destinationName` é guarda de service, não constraint de banco (F25) | 🔴 Alta | A guarda fecha o caso real, mas deixa a janela TOCTOU. A constraint de verdade exige limpar duplicados antes — constraint nova sobre tabela com duplicata **derruba o deploy HDI** — e o projeto não tem runner de migração. Decisão de operador, em janela de frota |
| DT-CTX-I18N-BACKEND-01 | 12 | Texto servido pelo backend fora do catálogo continua monolíngue (F31) | 🟠 Média | Três frentes de custo desigual: erros (mecânica), digest (falta modelar o idioma do destinatário) e **packs — decisão de produto**, porque o texto é gravado no container do assinante pelo `pack-sync` e traduzir o JSON não muda o que já está no banco |
| **DT-VALIDATION-RUNTIME-PENDING-02** | 10 · 12 | **Cadeia visual do shell não observada** — elos 1 (login + índice), 6 (apps com dados na tela) e 7 (federação no Work Zone); **ampliada na ETAPA 12** com a verificação de destination (as três camadas contra um sistema de origem real) | 🔴 Alta | **Bloqueia o arquivamento do par.** (1) **Comando:** abrir `https://customer-consumer-subaccount-mav-ctx-shell.cfapps.us10-001.hana.ondemand.com/` num navegador, autenticar no IAS e percorrer o wizard; depois executar os passos §8.3 do runbook no cockpit. Para a ETAPA 12, além disso: `POST /main/checkSourceDestination {"destinationName":"Central_Audit_Log_Service"}` com token do assinante, e o mesmo POST depois de adulterar o `clientSecret` da destination no cockpit do consumer. (2) **Output esperado concreto:** índice com os 2 blocos e 6 apps; `ctx-runs`/Execuções listando o job `SCAN` da fonte criada com `status` e janela; tiles do produto visíveis no Work Zone do assinante e intent `CtxMatrix-manage` abrindo o app federado; da ETAPA 12 — destination sadia → `{"ok":true,"stage":"CREDENTIAL","connectorType":"AUDITLOG"}`, destination com segredo adulterado → `{"ok":false,"stage":"CREDENTIAL","code":"source_check_read_failed"}` com `HTTP 401` na `message`, e o passo Fonte do wizard exibindo essa mensagem inline com "testar de novo". (3) **Bloqueador:** o approuter **recusa token de `client_credentials`** (finding F20) — a superfície exige sessão de usuário, e a role collection precisa estar atribuída a um usuário real no IAS; a camada 3 exige, ainda, uma destination de teste que o operador possa quebrar e restaurar de propósito. Todos são atos do operador |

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
