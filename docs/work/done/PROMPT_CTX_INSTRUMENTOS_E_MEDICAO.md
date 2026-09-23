---

# PROMPT — Instrumentos que discriminam e medição que não mente: sete dívidas pagas antes de retomar o motor agnóstico

**Ref:** [PLAN_CTX_INSTRUMENTOS_E_MEDICAO.md](PLAN_CTX_INSTRUMENTOS_E_MEDICAO.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); implementação de referência: `srv/lib/errors.js:567` (`ingestUnknownConnector`, o molde do erro tipado de ingestão), `srv/connectors/scan.js:68` (dep `degradeFactorFor`, o molde da leitura do fator), `test/integration/test-admin-surface.js:87-100` (harness `destinos.modo`), `test/integration/test-ai-chat-surface.js:100-176` (dublê que distingue o planner da resposta pelo teto de saída), `../mav-context-engine-shell/tools/check-paging-callsites.js:471` (`selfTest`), `../mav-context-engine-shell/tools/test-verbos-runtime.js:171-185` (piso de casos); docs: [02_Ingestao_e_Fontes.md](../../api/02_Ingestao_e_Fontes.md) §5/§8/§9, [06_Credito_e_Consumo.md](../../api/06_Credito_e_Consumo.md) §4, [00_Contrato_de_Erro.md](../../api/00_Contrato_de_Erro.md), [ENVIRONMENT_PARAMS.md](../../runtime/ENVIRONMENT_PARAMS.md), [RUNBOOK_DEV_HANA_FREE.md](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md) §3 (deploy), [PROMPT_GUIDE.md](../../process/PROMPT_GUIDE.md) §5.4 (sessão autenticada, skill `/sessao-dev`).
**Pré-requisito:** Nenhuma entrega anterior como base. A linha de base é a árvore fundida de 2026-09-21 (backend `6a12882` na `main`; shell `3e6008e` na `vini`), conferida na ETAPA 0.
**Resultado:** (1) `normalize(<conector>, registro sem instante)` lança `ingest_event_time_missing` (422) nomeando o `connectorType`, nos três produtores, e a porta push responde o mesmo código de forma **síncrona** (422, nenhum job) a um CloudEvent sem `time` legível; `grep -c "new Date(0).toISOString()" srv/connectors/normalize.js` → 0; no DEV, `Events?$count=true&$filter=occurredAt lt 1971-01-01T00:00:00Z` continua 0 depois do deploy. (2) Com fator de degradação 4 e fonte de 120 min, `sweep` do vigia não sintetiza silêncio; com fator 1, sintetiza como hoje. (3) Oito mutações nomeadas (`M-INS-1..8`) derrubam oito casos nomeados, cada uma revertida com hash conferido. (4) `node tools/check-paging-callsites.js` acusa `$top` entregue a `Backend.list(` e a `backend.readAll(`, nomeando `arquivo:linha`. (5) Seis dívidas saem dos registries e `DT-CTX-IA-TRES-CORRECOES-SEM-DISCRIMINADOR-01` fica reescrita ao resíduo A79 com `⚠️ PARCIAL`.

Categoria de criticidade: **não crítica** — a única mudança em worker é um multiplicador numa função pura do vigia (cálculo em memória), sem persistência transacional nova, sem máquina de estados, sem contrato entre serviços; a recusa na porta é código de normalização já coberto por suíte própria. Por isso a seção `ATALHO DE VALIDAÇÃO PROFUNDA` foi removida.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; a referência estrutural é `srv/lib/errors.js:567` (erro tipado de ingestão), `srv/connectors/scan.js:68` (dep lazy do fator), `test/lib/test-watchdog.js:97-98` (wrapper `sweep(ctx, over)`), `test/integration/test-ai-surface.js:40-55` (dublê de transporte) e `../mav-context-engine-shell/tools/test-verbos-runtime.js:171-185` (piso).
2. **Zero breaking changes** — Env vars, APIs e comportamento atual preservados como fallback: `windowFor` sem o 4º argumento vale fator 1 (os 15 casos de `test-watchdog.js` continuam verdes sem edição); a resposta HTTP dos dois `catch` do `service.js` não muda (só ganha uma linha de log); `RE_VERBO` continua casando os padrões antigos. Sem kill-switch: nenhuma das mudanças tem caminho alternativo a manter.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em **2026-09-21**; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, tabela de banco, módulo `require()`ado, env var ou recurso externo citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — API de framework (CAP/OData/UI5) prescrita fora do padrão já provado no repo exige smoke descartável ou link de evidência antes de entrar em caminho de produção. Nesta entrega, os ganchos `db.prepend(s => s.before('INSERT', …))` / `s.on('READ', …)` da ETAPA 4 são premissa de framework: o próprio caso `TC-INS-7` afirma, antes de qualquer outra asserção, que o `before` foi chamado exatamente uma vez e que o `on` respondeu só depois da colisão — se essas duas afirmações caírem, o gancho não funciona como o PROMPT descreve e a execução PARA (§10.2, contrato divergente).
7. **Contrato de retorno de lib externa** — Dois contratos do `@sap/cds` **10.0.5** controlam fluxo aqui, ambos nos testes:
   - `node_modules/@sap/cds/lib/log/cds-log.js:46-48,57` — `cds.log(id)` devolve **o mesmo objeto** do cache para o mesmo `id`: `const id = …, cache = log.loggers; const cached = cache[id]; if (cached && options == undefined) return cached` e `return cache[id] = Object.assign (cached || logger.log, { id, label, level, … })`. É isso que faz `cds.log('main-service').error = coletor` no teste alcançar o `LOG` que `srv/service.js:228` capturou no boot.
   - `node_modules/@sap/cds/lib/srv/srv-dispatch.js:52-58` — handlers `on` são pilha de interceptores: `handlers = this.handlers.on.filter (h => h.for(req))` … `const x = await each.handler.call (srv,r,next); if (x !== undefined) return r.reply(x)`. Um `on('READ')` registrado com `db.prepend` roda **antes** do genérico do banco e, devolvendo valor, encerra a cadeia — é assim que o teste devolve o "vencedor" sem tocar o banco. `srv-handlers.js:11` — `prepend (srv, fn)` é síncrono (`srv.prepend() doesn't accept asynchronous functions anymore`).
8. **Fim de linha por arquivo** — no shell, os controllers e `docs/new-app-guide.md` são **CRLF**; `tools/check-paging-callsites.js` e `tools/test-scope-filter.js` são **LF** (medido com `file` em 2026-09-21). Toda edição e toda mutação por script preserva o EOL do arquivo alvo (medir com `file <arquivo>` antes; converter `\n` para o EOL medido). Misturar EOL passa calado no editor e aparece como diff da linha inteira.
9. **Prova por mutação sem auto-aprovação** — cada `M-INS-n` é aplicada por script que grava o arquivo; o caso nomeado é executado e TEM de sair vermelho nomeando o caso; a reversão é conferida por `sha256sum` do arquivo **antes** da mutação × **depois** da reversão (nunca `git diff`, que não vê o que ainda não foi commitado, e nunca o hash lido pela própria execução). Mutação que não derruba o caso é finding **Alta** e a etapa não fecha.
10. **Segredos** — a senha do usuário temporário do DEV entra só por env var `PROBE_PASS`; o segredo devolvido por `regeneratePushCredential` (ETAPA 8) vive só em memória do processo da sondagem; token cacheado no diretório de rascunho é apagado ao fim da ETAPA 8. Nenhum desses valores entra em arquivo do repositório, em findings ou no relatório.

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

Quatro instrumentos dizem "verde" sem distinguir o antes do depois (a correção A145 sem mutação que a defenda; A39 e A135 sem caso; a guarda de paginação cega a dois receptores; o piso ausente na bancada do shell) e duas fontes de dado do DEV mentem para quem mede (evento sem instante caindo em 1970; o vigia de silêncio alarmando a varredura que o próprio produto espaçou por crédito esgotado). As decisões estão fechadas no PLAN (P1–P7, §3): recusa tipada na normalização, vigia lendo a cadência efetiva da sede do fator (`srv/lib/credit.js:358`), marcador de log nos dois `catch`, provas da IA pelo instrumento que já existe (logger, serviço de banco do CAP, dublê de transporte), receptores enumerados na guarda, piso e nulo no eixo na bancada.

**Onde a recusa se torna visível** (medido em 2026-09-21): a porta push (`srv/connectors/push.js:188`, `POST /ingest/em/<subdomain>/<sourceId>`) valida o CloudEvent (`validateCloudEvent`, `:129`: `specversion`, `id`, `source`, `type`) e **enfileira** um job `INGEST` respondendo 202; a normalização acontece no executor (`srv/connectors/ingest.js:86`) e, no pull, no `onPage` do SCAN (`srv/connectors/scan.js:213`), e nos dois o `throw` da normalização **não** é capturado por registro — o job falha com `lastError` carregando o código e o conector, o destino que `ingest_unknown_connector` já tem hoje. **Decisão do operador (2026-09-21, PLAN §3.2/§4.1b):** a porta push também recusa, síncrona — `validateCloudEvent` exige `time` legível e responde **422** com o mesmo código antes de enfileirar; a normalização mantém a recusa porque o pull não passa pela porta e porque o executor é a segunda linha. A ETAPA 8 mede os dois sentidos na porta deployada (sem `time` → 422 e nenhum job; com `time` → 202 e job `COMPLETED`).

**O que já existe e é reaproveitado:** `test/integration/test-ai-chat-surface.js` já distingue a chamada do planner da chamada da resposta (`tipoDe(config)`, `:123-135`, pelo `max_tokens` da política) e expõe `respostaPlan` (`:75`) — o caso do A135 nasce **nesse** arquivo, não no `test-ai-surface.js` (que não exercita `chat`). O `sweep` do vigia recebe colaboradores por `overrides` (`classify`, `srv/connectors/watchdog.js:191`) — é essa a costura por onde `degradeFactorFor` entra, com default lazy para `../lib/credit`, no molde de `scan.js:68`.

**Fixtures:** dos 56 casos de `test/fixtures/auditlog-payloads-referencia.json`, **16** têm `raw` sem `time` e **1** (`audit-source-silent`, origem `srv/connectors/watchdog.js (sweep)`) não tem `raw` — traz `normalized` pronto e nunca passa pela normalização. São 16 recortes a completar, não 17.

---

## ETAPA 0 — Re-validação de premissas nos dois repositórios (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em **2026-09-21**. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Linha de base da árvore (os dois repositórios)

```bash
# backend — a árvore fundida é a base; só os artefatos de doc desta redação podem estar fora do HEAD
git log --oneline -1                      # 6a12882
git status --short                        # esperado: só docs/INDEX.md, docs/api/openapi/main.v1.json (M) e este par (??)
# shell
git -C ../mav-context-engine-shell log --oneline -1     # 3e6008e (branch vini)
git -C ../mav-context-engine-shell status --short       # vazio
```

- Working tree do backend com **código** (`srv/`, `test/`, `db/`) fora do HEAD → **PARAR**: outra frente está viva na árvore e as mutações desta entrega não teriam base limpa.

### 0.2 Ancoragem no alvo — cada recurso citado pelo PROMPT

Backend:

- [ ] `grep -n "new Date(0).toISOString()" srv/connectors/normalize.js` → 3 linhas: `:639` (`mapAuditlog`, `raw?.time`), `:755` (`mapS4Event`, `ce?.time`), `:961` (`mapCfEvent`, `raw?.created_at`)
- [ ] `grep -n "const { ingestUnknownConnector, asError } = require('../lib/errors')" srv/connectors/normalize.js` → `:34`
- [ ] `grep -n "^const MAPPERS = " srv/connectors/normalize.js` → `:970` (`AUDITLOG: mapAuditlog, S4_EVENTS: mapS4Event, CF_EVENTS: mapCfEvent`)
- [ ] `grep -n "instanteOu422" srv/connectors/normalize.js` → sem saída (confirma que é novo)
- [ ] `grep -n "^function ingestUnknownConnector" srv/lib/errors.js` → `:567`; `grep -n "^  ingest_unknown_connector:" srv/lib/errors.js` → `:101`; `grep -n "^  ingestUnknownConnector,$" srv/lib/errors.js` → `:983`; `grep -n "^function isUniqueViolation" srv/lib/errors.js` → `:297`; `grep -n "^function asError" srv/lib/errors.js` → `:932`
- [ ] `grep -n "ingest_event_time_missing" srv/lib/errors.js` → sem saída (confirma que é novo)
- [ ] `grep -n "^ingest_unknown_connector=" _i18n/messages.properties _i18n/messages_en.properties _i18n/messages_pt.properties` → `:49` nos três
- [ ] `node -e "const {casos}=require('./test/fixtures/auditlog-payloads-referencia.json');console.log(casos.length, casos.filter(c=>c.raw&&c.raw.time===undefined).length, casos.filter(c=>!c.raw).length)"` → `56 16 1`
- [ ] `grep -n "^check('TC-AJ-PSH-3" test/lib/test-normalize.js` → `:194`; `grep -c "^check('" test/lib/test-normalize.js` = **11** hoje (12 depois da ETAPA 1)
- [ ] `grep -n "normalize('AUDITLOG', caso.raw)" test/lib/test-pack-areas.js` → `:647`, `:682`, `:940` (os três laços que a ETAPA 1 alimenta)
- [ ] `grep -n "^function windowFor(source, nowMs, params)" srv/connectors/watchdog.js` → `:116`; `grep -n "windowFor(source, now, params)" srv/connectors/watchdog.js` → `:208`; `grep -n "^async function sweep(db, ctx = {}, overrides = {})" srv/connectors/watchdog.js` → `:187`; `grep -n "const classify = overrides.classify" srv/connectors/watchdog.js` → `:191`; `grep -n "^const LOG = cds.log('watchdog')" srv/connectors/watchdog.js` → `:69`
- [ ] `grep -n "degradeFactorFor" srv/connectors/watchdog.js` → sem saída (confirma que é novo)
- [ ] `grep -n "^function degradeFactorFor" srv/lib/credit.js` → `:358`; `grep -n "degradeFactorFor: (tenant, nowMs) => require('../lib/credit')" srv/connectors/scan.js` → `:68`
- [ ] `grep -c "require('../connectors" srv/lib/credit.js` → **0** (sem ciclo `credit → watchdog`)
- [ ] `grep -n "const sweep = (ctx = {}, over = {}) =>" test/lib/test-watchdog.js` → `:97`; `grep -n "async function seedSource\|async function seedRealEvent\|async function seedRuleAndMatrix" test/lib/test-watchdog.js` → `:104`, `:140`, `:117`
- [ ] `grep -n "^const LOG = cds.log('main-service')" srv/service.js` → `:228`; `grep -n "this.on('listSourceCandidates'" srv/service.js` → `:3302`; `grep -n "this.on('checkSourceDestination'" srv/service.js` → `:3366`; `grep -n "if (e && e.code && e.status) return req.reject" srv/service.js` → `:2624`, `:3208`, `:3341`, `:3391` (só as duas últimas mudam)
- [ ] `grep -n "await check('TC-AJ-SVC-9" test/integration/test-admin-surface.js` → `:400`; `grep -n "^const destinos = " test/integration/test-admin-surface.js` → `:87`
- [ ] `grep -n "if (!isUniqueViolation(e)) throw e;" srv/ai-service.js` → `:982`; `grep -n "^const ENT_TRACES" srv/ai-service.js` → `:134`; `grep -n "^function respostaDe" srv/ai-service.js` → `:283`; `grep -n "const chave = {" srv/ai-service.js` → `:907`
- [ ] `grep -n "const analiseExecutada = executedPlan(preparo.context)" srv/ai-service.js` → `:1282`; `grep -n "if (plano.outcome === ANALYSIS_OUTCOMES.FALLBACK)" srv/ai-service.js` → `:1137`; `grep -n "^function executedPlan" srv/lib/ai/context-builder-scoped.js` → `:1412`
- [ ] `grep -n "^let respostaCompletion\|^function armarTransporte\|^const completionOk" test/integration/test-ai-surface.js` → `:38`, `:40`, `:61`; `grep -n "const db = await cds.connect.to('db')" test/integration/test-ai-surface.js` → `:113`; `grep -n "^  const CASOS = " test/integration/test-ai-surface.js` → `:126`; `grep -n "await check('TC-AJ-IAC-1" test/integration/test-ai-surface.js` → `:178`
- [ ] `grep -n "^let respostaPlan\|^function tipoDe\|^const PLAN_TOKENS\|^const respostaJson" test/integration/test-ai-chat-surface.js` → `:69`, `:75`, `:123`, `:219`; `grep -n "SELECT.from('mav.context.AiTraces').where({ conversation_ID: conv })" test/integration/test-ai-chat-surface.js` → `:381`
- [ ] `grep -n "^function validateCloudEvent(ce, contrato)" srv/connectors/push.js` → `:129`; `grep -n "const erro = validateCloudEvent(ce, contrato);" srv/connectors/push.js` → `:236`; `grep -n "entityNotFoundById, connectorNotAvailable, fieldRequired, fieldInvalidValue, pushIngestFailed," srv/connectors/push.js` → `:37`; `grep -n "ingestEventTimeMissing" srv/connectors/push.js` → sem saída (confirma que é novo)
- [ ] `grep -n "^const CE_VALIDO" test/lib/test-push-port.js` → `:61` (já traz `time`); `grep -n "await it('TC-S4P-4" test/lib/test-push-port.js` → `:232`; `grep -c "await it('" test/lib/test-push-port.js` = **14** hoje (15 depois da ETAPA 1)
- [ ] `grep -n "const evt = deps.normalize(source.connectorType, ce)" srv/connectors/ingest.js` → `:86`; `grep -n "const evt = deps.normalize(connectorType, raw)" srv/connectors/scan.js` → `:213`
- [ ] `grep -n "^entity Events\|^entity Sources\|^entity Findings\|^entity AiTraces" db/schema.cds` → `:484`, `:176`, `:564`, `:1020`; `grep -n "ruleKey            : String(60)" db/schema.cds` → `:282`
- [ ] `grep -n "prepend (srv, fn)" node_modules/@sap/cds/lib/srv/srv-handlers.js` → `:11`; `node -p "require('@sap/cds/package.json').version"` → `10.0.5`
- [ ] `grep -n "ingest_unknown_connector" docs/api/00_Contrato_de_Erro.md` → `:166`; `grep -n "^## 9. Watchdog de silêncio de fonte" docs/api/02_Ingestao_e_Fontes.md` → `:172`; `grep -n "^## 4. Degradação" docs/api/06_Credito_e_Consumo.md` → `:75`; `grep -n "CREDIT_DEGRADE_FACTOR" docs/runtime/ENVIRONMENT_PARAMS.md` → `:72`
- [ ] `grep -n "cadência efetiva" docs/api/02_Ingestao_e_Fontes.md` → sem saída; `grep -n "cadência efetiva" docs/api/06_Credito_e_Consumo.md` → sem saída (confirma que é novo)

Shell (caminhos a partir da raiz do backend; o repositório irmão é `../mav-context-engine-shell`):

- [ ] `grep -n "^const RE_VERBO" ../mav-context-engine-shell/tools/check-paging-callsites.js` → `:78` (`/\bApi\.(listAi|list)\s*\(|(\.callFunction)\s*\(/g`); `grep -n "^function selfTest" ../mav-context-engine-shell/tools/check-paging-callsites.js` → `:471`; `grep -n "^selfTest();" ../mav-context-engine-shell/tools/check-paging-callsites.js` → `:614`; `grep -n "porta(s) lida(s)" ../mav-context-engine-shell/tools/check-paging-callsites.js` → `:619`; `grep -n "self-test OK" ../mav-context-engine-shell/tools/check-paging-callsites.js` → `:610`
- [ ] `grep -n "Backend.list(" ../mav-context-engine-shell/tools/check-paging-callsites.js` → sem saída; `grep -n "backend.readAll(" ../mav-context-engine-shell/tools/check-paging-callsites.js` → sem saída; `grep -n "RECEPTORES" ../mav-context-engine-shell/tools/check-paging-callsites.js` → sem saída (confirma que é novo)
- [ ] `grep -n "Backend.list(" ../mav-context-engine-shell/apps/ctx-matrices/webapp/controller/MatrixList.controller.js ../mav-context-engine-shell/apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js | wc -l` → `7`; `grep -n "backend.readAll(" ../mav-context-engine-shell/apps/ctx-rules/webapp/controller/RulesList.controller.js` → `:87`
- [ ] `grep -n "list: function (entity, options)" ../mav-context-engine-shell/apps/ctx-matrices/webapp/service/Backend.js` → `:187`; `grep -n "readAll: function (sPath)" ../mav-context-engine-shell/apps/ctx-rules/webapp/model/backend.js` → `:184`
- [ ] `grep -n "^let falhas = 0" ../mav-context-engine-shell/tools/test-scope-filter.js` → `:39`; `grep -n "^function caso(sNome, fn)" ../mav-context-engine-shell/tools/test-scope-filter.js` → `:40`; `grep -c 'await caso("' ../mav-context-engine-shell/tools/test-scope-filter.js` = **4** hoje (5 depois da ETAPA 6); `grep -n "PISO_CASOS" ../mav-context-engine-shell/tools/test-scope-filter.js` → sem saída
- [ ] `grep -n "^const PISO_CASOS = 200" ../mav-context-engine-shell/tools/test-verbos-runtime.js` → `:171`; `grep -c "^[[:space:]]*await clicarChat(" ../mav-context-engine-shell/tools/test-verbos-runtime.js` → **0**
- [ ] `grep -n "function texto(vValor)" ../mav-context-engine-shell/apps/ctx-copilot/webapp/service/scope-filter.js` → `:83`; `grep -n "function filtrarFontes(aFontes, sSistemaId)" ../mav-context-engine-shell/apps/ctx-copilot/webapp/service/scope-filter.js` → `:137`
- [ ] `grep -n '^| `test-verbos-runtime` |' ../mav-context-engine-shell/docs/new-app-guide.md` → `:177`; `grep -n "coleta o retorno" ../mav-context-engine-shell/docs/new-app-guide.md` → sem saída
- [ ] `file ../mav-context-engine-shell/tools/check-paging-callsites.js ../mav-context-engine-shell/tools/test-scope-filter.js ../mav-context-engine-shell/docs/new-app-guide.md ../mav-context-engine-shell/apps/ctx-rules/webapp/controller/RulesList.controller.js` → os dois `tools/` **sem** `CRLF`; o guia e o controller **com** `CRLF` (Diretiva 8)

### 0.3 Medições no DEV (P2 e P3) — pela sessão autenticada

Pré-condição: `cf apps` responde (login é do operador) e `PROBE_USER`/`PROBE_PASS` do usuário temporário no ambiente. Receita completa em `/sessao-dev` (PROMPT_GUIDE §5.4): *password grant* no subdomínio do assinante (`customer-consumer-subaccount`) com `clientid`/`clientsecret` lidos em memória de `cf env mav-ctx-srv`; rota direta do serviço `https://mav-context-engine-cf-dev-mav-context-engine-dev-mav-ctx-srv.cfapps.us10-001.hana.ondemand.com/main/`.

- [ ] `GET …/main/Events?$count=true&$top=0&$filter=occurredAt lt 1971-01-01T00:00:00Z` → `"@odata.count": 0` (P2); `GET …/main/Events?$count=true&$top=0` → anotar o total (3790 em 2026-09-21)
- [ ] `POST …/main/getCreditStatement` (corpo `{}`) → anotar `balance`, `monthlyCap`, `monthDebit`. `balance < 0` ou `monthDebit ≥ monthlyCap > 0` ⇒ tenant degradado, elo 3 da ETAPA 8 observável. Caso contrário registrar `F-INS-0a: crédito reposto — elo 3 provado só pela bancada` e seguir
- [ ] `GET …/main/JobRuns?$top=6&$orderby=createdAt desc&$filter=kind eq 'SCAN'&$select=createdAt,scheduledAt,status,source_ID` → intervalos `scheduledAt − createdAt` de 480 min (degradado) ou 120 min (cache vencido) para a fonte de 120 min; outro valor é finding (não bloqueia)

### 0.4 Linhas de base das suítes e guardas

- [ ] backend: `npm test` → `76 suíte(s): 75 pass, 0 fail, 1 skip` (~96 s); `npm run lint` → exit 0; `npm run lint:docs` → exit 0
- [ ] shell: `npm run lint` → exit 0; `node tools/check-paging-callsites.js` → `self-test OK — 13 mutações detectadas` e `9 app(s) · 173 arquivo(s) varrido(s) · 6 porta(s) lida(s) · 27 chamada(s) a verbo paginado · 0 problema(s)`; `node tools/test-scope-filter.js` → 4 `ok` e `OK — nenhum caso falhou.`, exit 0

Divergência em qualquer contagem: anotar a nova como linha de base (é o que a ETAPA 10 compara) — só a ausência de âncora ou o código fora do HEAD (0.1) PARAM.

**Runtime:** medições de leitura (0.3) e suítes de linha de base (0.4) — nenhum caminho alterado é exercitado; os números viram a régua das etapas seguintes.

---

## ETAPA 1 — Recusa por instante ausente nos três produtores (Complexidade: Média)

**Arquivos:** `srv/lib/errors.js`, `_i18n/messages.properties`, `_i18n/messages_en.properties`, `_i18n/messages_pt.properties`, `srv/connectors/normalize.js`, `srv/connectors/push.js`, `test/fixtures/auditlog-payloads-referencia.json`, `test/lib/test-normalize.js`, `test/lib/test-pack-areas.js`, `test/lib/test-push-port.js`

Evento sem instante deixa de cair na época e passa a ser recusado com erro tipado que nomeia o conector — na normalização (os três produtores) e, síncrona, na porta push (PLAN §3.2, §4.1, §4.1b, §4.2).

### 1.1 `srv/lib/errors.js` — o erro, o catálogo, o export

Abaixo de `ingestUnknownConnector` (`:567-569`):

```js
/** 422 — registro sem instante; o evento não tem onde existir no tempo. Fail-closed, como o resto da porta. */
function ingestEventTimeMissing(connectorType) {
  return buildError('ingest_event_time_missing', 422, { connectorType });
}
```

No catálogo `MESSAGES` (`:47`), logo após `ingest_unknown_connector` (`:101`):

```js
  ingest_event_time_missing: "Record for connectorType '{connectorType}' has no timestamp — ingestion refused (an event without an instant has no window to live in).",
```

No `module.exports`, logo após `ingestUnknownConnector,` (`:983`): `ingestEventTimeMissing,`.

### 1.2 Os três bundles de `_i18n/`

Logo após a linha 49 (`ingest_unknown_connector=…`) de cada arquivo, **uma** linha:

- `messages.properties` e `messages_en.properties`: `ingest_event_time_missing=Record for connectorType '{connectorType}' has no timestamp — ingestion refused (an event without an instant has no window to live in).`
- `messages_pt.properties`: `ingest_event_time_missing=Registro do connectorType '{connectorType}' sem instante — ingestão recusada (evento sem instante não tem janela onde existir).`

### 1.3 `srv/connectors/normalize.js` — a função e os três produtores

Import (`:34`):

```js
// ANTES
const { ingestUnknownConnector, asError } = require('../lib/errors');
// DEPOIS
const { ingestUnknownConnector, ingestEventTimeMissing, asError } = require('../lib/errors');
```

Função nova, logo abaixo dos imports (antes do primeiro mapper). O comentário não cita o nome da função seguido de parêntese — a validação conta `instanteOu422(` e espera exatamente definição + três chamadas:

```js
/**
 * Instante obrigatório. Sem ele o evento caía em 1970 e nenhum consumidor
 * declarava o efeito: o vigia dava a fonte por muda, a agregação juntava tudo
 * na janela da época e o arquivo o mandava para onde ninguém busca. Carimbar
 * o relógio de agora está proibido (o mesmo evento reentregue mudaria de
 * payloadHash e a dedupe morreria); medido no DEV em 2026-09-21 (3790
 * eventos, zero na época), o produtor SEMPRE manda o instante — recusar não
 * descarta dado real. Instante ilegível recebe o mesmo tratamento: antes ele
 * também virava época, por `Invalid Date`, em silêncio.
 */
function instanteOu422(valor, connectorType) {
  if (!valor) throw asError(ingestEventTimeMissing(connectorType));
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) throw asError(ingestEventTimeMissing(connectorType));
  return d.toISOString();
}
```

Os três produtores — substituir a linha inteira de `occurredAt` e **apagar** o comentário de 3-4 linhas que, em `mapS4Event` (`:752-754`) e `mapCfEvent` (`:958-960`), justifica a época (ele passa a mentir):

```js
// ANTES (:639, mapAuditlog)
    occurredAt: raw?.time ? new Date(raw.time).toISOString() : new Date(0).toISOString(),
// DEPOIS
    occurredAt: instanteOu422(raw?.time, 'AUDITLOG'),

// ANTES (:755, mapS4Event)
    occurredAt: ce?.time ? new Date(ce.time).toISOString() : new Date(0).toISOString(),
// DEPOIS
    occurredAt: instanteOu422(ce?.time, 'S4_EVENTS'),

// ANTES (:961, mapCfEvent)
    occurredAt: raw?.created_at ? new Date(raw.created_at).toISOString() : new Date(0).toISOString(),
// DEPOIS
    occurredAt: instanteOu422(raw?.created_at, 'CF_EVENTS'),
```

### 1.4 `test/fixtures/auditlog-payloads-referencia.json` — os 16 recortes ganham `time`

Para cada `caso` com `raw` e sem `raw.time`, acrescentar `"time"` como **primeira** chave de `raw` (é a posição do campo nos 39 recortes que já o têm — ex.: `"time": "2026-04-15T20:04:42.509Z"`). Valor: um instante ISO **plausível e distinto por recorte** (mesmo dia dos demais, `2026-04-15T20:0M:SS.000Z` com `M`/`SS` crescentes); o teste afirma presença, nunca o valor (PLAN R5). Fazer por script Node lendo e regravando o JSON com a mesma indentação do arquivo (medir: `head -c 200` e `node -e "…JSON.stringify(f, null, <indent>)"` têm de bater byte a byte para um caso já completo antes de gravar). O caso `audit-source-silent` (sem `raw`) **não** é tocado.

### 1.5 `test/lib/test-normalize.js` — a recusa no lugar da época

Substituir o caso `TC-AJ-PSH-3` (`:181-211` — o bloco de comentário `ONDA 3.1` incluído: ele registra a medição que este PROMPT fecha) por dois casos. `TC-INS-1` cobre os três produtores com registros mínimos (o `mapS4Event` lê `ce.type`/`ce.id`/`ce.data`; o `mapCfEvent` lê `raw.type`/`raw.guid` — conferir nas linhas `:736-760` e `:943-968`):

```js
check('TC-INS-1: instante ausente é RECUSADO na porta, nos três produtores — nunca a época, nunca o relógio de agora', () => {
  const eRecusa = (conector) => (e) => e.code === 'ingest_event_time_missing' && e.status === 422 && String(e.message).includes(`'${conector}'`);
  const semInstante = { ...RAW_CONFIG_ROLECOLLECTION };
  delete semInstante.time;
  assert.throws(() => normalize('AUDITLOG', semInstante), eRecusa('AUDITLOG'));
  assert.throws(() => normalize('S4_EVENTS', { specversion: '1.0', id: 'e-1', source: '/s4', type: 'sap.s4.beh.businesspartner.v1.BusinessPartner.Created.v1', data: {} }), eRecusa('S4_EVENTS'));
  assert.throws(() => normalize('CF_EVENTS', { guid: 'g-1', type: 'audit.app.create', actor: { guid: 'a', name: 'x' } }), eRecusa('CF_EVENTS'));
  // O par legítimo: com instante, o occurredAt é o do registro — e continua estável entre reentregas.
  assert.strictEqual(normalize('AUDITLOG', RAW_CONFIG_ROLECOLLECTION).occurredAt, new Date(RAW_CONFIG_ROLECOLLECTION.time).toISOString());
});

check('TC-INS-2: instante ilegível é recusado como ausente (antes virava época por Invalid Date, em silêncio)', () => {
  assert.throws(() => normalize('AUDITLOG', { ...RAW_CONFIG_ROLECOLLECTION, time: 'ontem' }), (e) => e.code === 'ingest_event_time_missing');
});
```

Se algum registro mínimo acima não passar pelo mapper (campo obrigatório que o PROMPT não previu), completar o registro pelo que o mapper lê — nunca relaxar a asserção.

### 1.6 `test/lib/test-pack-areas.js` — nenhum fixture sem instante (TC-INS-3)

Caso novo, no molde dos `await check('TC-AREA-…')` do arquivo (`:379`), colocado antes do primeiro `TC-AREA-`:

```js
  await check('TC-INS-3: todo recorte com registro cru traz o instante — a recusa da porta não pode reprovar o corpus', () => {
    const semInstante = casos.filter((c) => c.raw && !c.raw.time).map((c) => c.ruleKey);
    assert.deepStrictEqual(semInstante, [], `recortes sem time: ${semInstante.join(', ')}`);
    assert.strictEqual(casos.filter((c) => !c.raw).length, 1, 'só o sintético do vigia vem sem registro cru');
  });
```

### 1.7 `srv/connectors/push.js` — a mesma recusa, síncrona, na porta

Import (`:36-38`): acrescentar `ingestEventTimeMissing` à lista desestruturada de `../lib/errors`. A função (`:129`) ganha o terceiro parâmetro e a exigência, logo após a verificação de `sourcePattern`:

```js
// ANTES (:129)
function validateCloudEvent(ce, contrato) {
// DEPOIS
function validateCloudEvent(ce, contrato, connectorType) {
  …
  if (!contrato.sourcePattern.test(String(ce.source))) {
    return fieldInvalidValue('event.source', String(ce.source), String(contrato.sourcePattern));
  }
  // `time` é opcional no CloudEvents, mas obrigatório aqui: sem instante o evento
  // não tem onde existir no tempo (normalize.js). Recusar síncrono é o que faz o
  // broker VER a recusa — enfileirar para o executor falhar depois seria um 202
  // mentindo (decisão do operador, 2026-09-21). Mesmo código da normalização.
  if (!ce.time || Number.isNaN(new Date(ce.time).getTime())) return ingestEventTimeMissing(connectorType);
  return null;
}
```

A chamada (`:236`) passa a `const erro = validateCloudEvent(ce, contrato, String(source.connectorType));`. `reject(res, 422, erro)` já escreve `{ error: { code, message } }` a partir do envelope de `buildError`. Nada mais muda na rota.

### 1.8 `test/lib/test-push-port.js` — TC-INS-11, os dois sentidos

Depois de `TC-S4P-4` (`:232-252`), no molde `await it('…', async () => { … })` do arquivo, com `clear`, `seedPushSource`, `call`, `jobs` e `CE_VALIDO` que já existem:

```js
  await it('TC-INS-11: porta push recusa `time` ausente/ilegível SÍNCRONA (422, nenhum job) — e continua aceitando o válido', async () => {
    await clear();
    const { ID, secret } = await seedPushSource();
    const auth = { authorization: `Bearer ${secret}` };
    const semTime = CE_VALIDO('sem-time'); delete semTime.time;
    for (const [nome, ce] of [['sem time', semTime], ['time ilegível', { ...CE_VALIDO('ilegivel'), time: 'ontem' }]]) {
      const r = await call('POST', `/ingest/em/sub/${ID}`, { headers: auth, json: ce });
      assert.strictEqual(r.status, 422, `'${nome}' devolveu ${r.status}`);
      const corpo = r.json;   // `call` resolve { status, headers, json, raw } (:107-119)
      assert.strictEqual(corpo?.error?.code, 'ingest_event_time_missing', `'${nome}': código ${corpo?.error?.code}`);
      assert.ok(String(corpo?.error?.message).includes("'S4_EVENTS'"), `'${nome}': a mensagem não nomeia o conector`);
    }
    assert.strictEqual((await jobs()).length, 0, 'CloudEvent sem instante criou job — a recusa não foi síncrona');
    // O outro sentido: com instante, a porta continua aceitando.
    const ok = await call('POST', `/ingest/em/sub/${ID}`, { headers: auth, json: CE_VALIDO('com-time') });
    assert.strictEqual(ok.status, 202, `CloudEvent válido devolveu ${ok.status}`);
    assert.strictEqual((await jobs()).length, 1, 'o válido não enfileirou');
  });
```

`seedPushSource` (`:126`) semeia a fonte `S4_EVENTS` com credencial e devolve `{ ID, secret }`; `jobs()` (`:150`) lê os jobs da fila — os mesmos que `TC-S4P-4` usa.

### Validação da Etapa 1

**Estática:**

- [ ] `grep -c "new Date(0).toISOString()" srv/connectors/normalize.js` → **0**
- [ ] `grep -c "ingestEventTimeMissing" srv/connectors/push.js` → **2** (import + uso)
- [ ] `grep -c "validateCloudEvent(ce, contrato, " srv/connectors/push.js` → **2** (definição + chamada)
- [ ] `grep -c "TC-INS-11" test/lib/test-push-port.js` → **1**
- [ ] `grep -c "instanteOu422(" srv/connectors/normalize.js` → **4**
- [ ] `grep -c "ingestEventTimeMissing" srv/connectors/normalize.js` → **3**
- [ ] `grep -c "ingestEventTimeMissing" srv/lib/errors.js` → **2**
- [ ] `grep -c "ingest_event_time_missing" srv/lib/errors.js` → **2**
- [ ] `grep -c "^ingest_event_time_missing=" _i18n/messages.properties` → **1**
- [ ] `grep -c "^ingest_event_time_missing=" _i18n/messages_en.properties` → **1**
- [ ] `grep -c "^ingest_event_time_missing=" _i18n/messages_pt.properties` → **1**
- [ ] `node -e "const {casos}=require('./test/fixtures/auditlog-payloads-referencia.json');console.log(casos.length, casos.filter(c=>c.raw&&c.raw.time===undefined).length, casos.filter(c=>!c.raw).length)"` → `56 0 1`
- [ ] `grep -c "^check('TC-INS-" test/lib/test-normalize.js` → **2**; `grep -c "TC-AJ-PSH-3" test/lib/test-normalize.js` → **0**
- [ ] `grep -c "TC-INS-3:" test/lib/test-pack-areas.js` → **1**
- [ ] `node --check srv/lib/errors.js && node --check srv/connectors/normalize.js && node --check srv/connectors/push.js && node --check test/lib/test-normalize.js && node --check test/lib/test-pack-areas.js && node --check test/lib/test-push-port.js` → sem saída, exit 0

**Runtime:**

- [ ] `node test/lib/test-normalize.js` → `OK — 12 caso(s), nenhum falhou.`, exit 0
- [ ] `node test/lib/test-push-port.js` → 15 casos `ok` (inclusive `TC-INS-11`; os 14 antigos seguem verdes porque `CE_VALIDO` já traz `time`), exit 0
- [ ] **M-INS-8** — remover a linha `if (!ce.time || …) return ingestEventTimeMissing(connectorType);` de `validateCloudEvent`; `node test/lib/test-push-port.js` → `FAIL … TC-INS-11 … 'sem time' devolveu 202`, exit 1; reverter; `sha256sum srv/connectors/push.js` idêntico
- [ ] `node test/lib/test-pack-areas.js` → todos os casos `ok` (inclusive `TC-INS-3`), exit 0; `node test/lib/test-rule-vocabulario.js` → exit 0 (é a outra suíte que a onda 3.1 viu reprovar com a recusa)
- [ ] **M-INS-1** — devolver a `:639` a linha antiga (`raw?.time ? new Date(raw.time).toISOString() : new Date(0).toISOString()`); `node test/lib/test-normalize.js` → `FAIL … TC-INS-1`, exit 1; reverter; `sha256sum srv/connectors/normalize.js` idêntico ao medido antes da mutação

**Após concluir:** documentar findings.

---

## ETAPA 2 — O vigia de silêncio usa a cadência efetiva (Complexidade: Média)

**Arquivos:** `srv/connectors/watchdog.js`, `test/lib/test-watchdog.js`

A janela de silêncio passa a ser `scanEveryMinutes × fator de degradação`, com o fator lido da mesma sede que o `scheduleNext` usa (PLAN §3.3, §4.3). O vigia **lê**, não recalcula.

### 2.1 `windowFor` ganha o fator

```js
// ANTES (:116-118)
function windowFor(source, nowMs, params) {
  const { cycles, minWindowMinutes } = params;
  const cadence = Number(source?.scanEveryMinutes ?? 60);
// DEPOIS — a cadência que o vigia mede é a que o scheduleNext praticou (scan.js:326)
function windowFor(source, nowMs, params, fator = 1) {
  const { cycles, minWindowMinutes } = params;
  const cadence = Number(source?.scanEveryMinutes ?? 60) * Math.max(1, Number(fator) || 1);
```

### 2.2 `sweep` lê o fator pela costura de `overrides`

No JSDoc de `sweep` (`:185`), acrescentar `degradeFactorFor?: Function` ao tipo de `overrides`. Depois da linha do `classify` (`:191`):

```js
  // O fator de degradação por crédito (ADR-0011 §4) vive em credit.js — o vigia
  // LÊ a mesma sede que o scheduleNext, nunca recalcula. Lazy require pelo mesmo
  // motivo de scan.js:68: credit.js puxa o registry inteiro no boot.
  const degradeFactorFor = overrides.degradeFactorFor ?? ((tenant, nowMs) => require('../lib/credit').degradeFactorFor(tenant, nowMs));
  const fator = Math.max(1, Number(degradeFactorFor(ctx.tenant, now)) || 1);
  if (fator > 1) {
    logger.info?.(`[watchdog] tenant=${ctx.tenant ?? '-'} fator=${fator} — janela de silêncio usa a cadência efetiva (scanEveryMinutes × ${fator})`);
  }
```

A chamada em `:208` passa a `windowFor(source, now, params, fator)`. Na linha de síntese (`:277-281`), acrescentar `cadence=${cadence}min ` antes de `synth=1` — `cadence` já é desestruturado em `:208` e passa a ser a efetiva.

### 2.3 `test/lib/test-watchdog.js` — TC-INS-4 e TC-INS-5

Depois de `TC-WDG-1` (`:162`), no molde dos casos existentes. Grade: fonte de 120 min com `cycles: 3` → janela 360 min com fator 1 e 1440 min com fator 4; evento real há 7 h cai fora da primeira e dentro da segunda:

```js
  await check('TC-INS-4: fator de degradação 4 alarga a janela de silêncio — a varredura espaçada por crédito NÃO é silêncio', async () => {
    await clear();
    await seedRuleAndMatrix();
    const src = await seedSource({ everyMinutes: 120 });
    await seedRealEvent(src, T0 - 7 * 60 * MIN);
    const chamadas = [];
    const out = await sweep({ now: T0, tenant: 't1' }, { degradeFactorFor: (tenant, nowMs) => { chamadas.push([tenant, nowMs]); return 4; } });
    assert.deepStrictEqual(chamadas, [['t1', T0]], 'o vigia tem de pedir o fator com o tenant e o relógio injetado');
    assert.strictEqual(out.silent, 0, `silent=${out.silent} — a janela efetiva é 1440 min e o evento tem 7 h`);
    assert.strictEqual((await synths(src)).length, 0, 'sintético criado sob fator 4');
  });

  await check('TC-INS-5: fator 1 é o de sempre — o mesmo cenário alarma', async () => {
    await clear();
    await seedRuleAndMatrix();
    const src = await seedSource({ everyMinutes: 120 });
    await seedRealEvent(src, T0 - 7 * 60 * MIN);
    const out = await sweep({ now: T0, tenant: 't1' }, { degradeFactorFor: () => 1 });
    assert.strictEqual(out.silent, 1, `silent=${out.silent} — janela de 360 min, evento há 7 h`);
    assert.strictEqual((await synths(src)).length, 1);
  });
```

Os 15 casos existentes não recebem `degradeFactorFor` e passam pelo default lazy (cache do fator vazio ⇒ 1): é a prova de retrocompatibilidade.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "function windowFor(source, nowMs, params, fator = 1)" srv/connectors/watchdog.js` → **1**
- [ ] `grep -c "windowFor(source, now, params, fatorDaFonte)" srv/connectors/watchdog.js` → **1**
- [ ] `grep -c "const gradeMs = Math.max(cycles \* cadence, minWindowMinutes)" srv/connectors/watchdog.js` → **1** (a grade de identidade **sem** o fator)
- [ ] `grep -c "const winMs = Math.max(cycles \* cadence \* efetivo, minWindowMinutes)" srv/connectors/watchdog.js` → **1** (a medição **com** o fator)
- [ ] `grep -c "source.destinationName ? fator : 1" srv/connectors/watchdog.js` → **1** (só o pull é espaçado)
- [ ] `grep -c "degradeFactorFor" srv/connectors/watchdog.js` → **4** (JSDoc, a leitura com default lazy, a chamada no try, o aviso do fallback)
- [ ] `grep -c "await check('TC-INS-" test/lib/test-watchdog.js` → **4**
- [ ] `node --check srv/connectors/watchdog.js && node --check test/lib/test-watchdog.js` → exit 0

**Runtime:**

- [ ] `node test/lib/test-watchdog.js` → 19 casos `ok`, exit 0 (15 antigos + 4 novos)
- [ ] **M-INS-2** — trocar `max(cycles * cadence * efetivo, …)` por `max(cycles * cadence, …)` na janela de medição; `node test/lib/test-watchdog.js` → `FAIL … TC-INS-4` (`silent=1`), exit 1; reverter; hash idêntico
- [ ] **M-INS-9** — devolver o fator à grade (`gradeMs = max(cycles * cadence * efetivo, …)`); → `FAIL … TC-INS-12` (`2 sintéticos para o mesmo silêncio`), exit 1; reverter; hash idêntico
- [ ] **M-INS-10** — `const fatorDaFonte = fator;`; → `FAIL … TC-INS-13` (`silent=0`), exit 1; reverter; hash idêntico

**Após concluir:** documentar findings.

---

## ETAPA 3 — Marcador de defeito relançado e o caso que o escuta (Complexidade: Baixa)

**Arquivos:** `srv/service.js`, `test/integration/test-admin-surface.js`

O caminho que sobe como defeito deixa rastro próprio no logger; é ele que o teste escuta (PLAN P6, §4.4).

### 3.1 Os dois `catch`

```js
// ANTES (:3341-3342, listSourceCandidates)
      if (e && e.code && e.status) return req.reject({ code: e.code, status: e.status, message: e.message });
      throw e;
// DEPOIS
      if (e && e.code && e.status) return req.reject({ code: e.code, status: e.status, message: e.message });
      LOG.error('listSourceCandidates: defeito não tratado, relançado', { message: e?.message, name: e?.name });
      throw e;
```

O mesmo em `:3391-3392`, com `'checkSourceDestination: defeito não tratado, relançado'`. Nada mais muda.

### 3.2 `TC-AJ-SVC-9` passa a observar o logger (TC-INS-6)

Renomear o título do caso (`:400`) para `'TC-AJ-SVC-9 / TC-INS-6: erro NÃO tipado é relançado como defeito e deixa marcador no logger (A145)'` — o texto `TC-INS-6` aparece **só** nesse título. Dentro do `try` existente, antes do laço `for (const acao of …)`:

```js
      // O que distingue `throw e` de `req.reject(e)` não está na resposta (medido
      // na onda 3.2): está no logger `main-service`, que é o mesmo objeto que o
      // serviço capturou no boot (cds.log cacheia por id — cds-log.js:46-48).
      const LOGM = cds.log('main-service');
      const errorOriginal = LOGM.error;
      const coletado = [];
      LOGM.error = (...args) => { coletado.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')); };
```

Dentro do laço, após a asserção existente do caminho `defeito`: `assert.ok(coletado.some((l) => l.includes(`${acao}: defeito não tratado, relançado`)), `${acao}: o defeito subiu sem marcador no logger`);` e `coletado.length = 0;` antes do caminho `tipado`; após as asserções do caminho tipado: `assert.strictEqual(coletado.filter((l) => l.includes('defeito não tratado')).length, 0, `${acao}: erro tipado escreveu o marcador de defeito`);`. No `finally` já existente: `LOGM.error = errorOriginal;`.

Atualizar o comentário `LIMITE MEDIDO (2026-09-12)` (`:425-433`) para dizer que o limite foi pago em 2026-09-21 pelo marcador no logger — e apagar a referência a `DT-CTX-ERRO-NAO-TIPADO-INDISCRIMINAVEL-01` (`:432`), que a ETAPA 11 fecha.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "defeito não tratado, relançado" srv/service.js` → **2**
- [ ] `grep -c "TC-INS-6" test/integration/test-admin-surface.js` → **1**
- [ ] `grep -c "DT-CTX-ERRO-NAO-TIPADO-INDISCRIMINAVEL-01" test/integration/test-admin-surface.js` → **0**
- [ ] `node --check srv/service.js && node --check test/integration/test-admin-surface.js` → exit 0

**Runtime:**

- [ ] `node test/integration/test-admin-surface.js` → todos os casos `ok` (inclusive `TC-AJ-SVC-9 / TC-INS-6`), exit 0
- [ ] **M-INS-3** — devolver ao `catch` de `listSourceCandidates` (`:3335-3343`) o corpo antigo inteiro: `catch (e) { return req.reject(e); }` (a `ML8a` da revisão — sem a linha de log); `node test/integration/test-admin-surface.js` → `FAIL … TC-INS-6 … o defeito subiu sem marcador`, exit 1; reverter; hash idêntico

**Após concluir:** documentar findings.

---

## ETAPA 4 — A39 e A135 provados sem costura no produto (Complexidade: Alta)

**Arquivos:** `test/integration/test-ai-surface.js`, `test/integration/test-ai-chat-surface.js`

Nenhuma linha de `srv/ai-service.js` muda: as provas observam o serviço de banco do CAP e o dublê de transporte que as suítes já têm (PLAN §3.1, §4.5).

### 4.1 `TC-INS-7` — colisão de UNIQUE forçada (A39), em `test-ai-surface.js`

Depois de `TC-AJ-IAC-1` (`:178-203`). Acrescentar `'colisao'` à lista `CASOS` (`:126`) para o caso ter achado próprio. Fluxo do produto (`ai-service.js:907-990`): consulta de cache (READ) → INSERT em tx curta → no `catch`, `isUniqueViolation(e)` → releitura (READ) em nova tx → `respostaDe(vencedor, { cached: true })`.

```js
  await check('TC-INS-7: colisão de UNIQUE FORÇADA — o perdedor relê e devolve a resposta do vencedor com cached:true (A39)', async () => {
    const ALVO = finding['colisao'];
    armarTransporte();
    respostaCompletion = completionOk('Resposta do perdedor.\nANCHORS: []');

    const ENT = 'mav.context.AiTraces';
    let colidiu = false;
    let chamadasBefore = 0;
    let leiturasDepois = 0;
    const VENCEDOR = {
      ID: 'aaaaaaaa-0000-4000-8000-0000000000c1', finding_ID: ALVO, output: 'Resposta do VENCEDOR.', anchors: '[]',
      model: 'gpt-teste', outcome: 'OK', locale: 'en', durationMs: 7, truncated: false, promptTokens: 1, completionTokens: 1,
    };
    // A forma que isUniqueViolation reconhece no sqlite (errors.js:297-301): errcode 2067.
    const antesDoInsert = () => { chamadasBefore++; colidiu = true; throw Object.assign(new Error('UNIQUE constraint failed: mav_context_AiTraces.cacheKey'), { errcode: 2067 }); };
    const leituraDoVencedor = (req, next) => { if (!colidiu) return next(); leiturasDepois++; return req.query.SELECT?.one ? VENCEDOR : [VENCEDOR]; };
    // prepend: antes do handler genérico do banco (srv-dispatch.js:52-58) — registrado depois, nunca rodaria.
    db.prepend((s) => { s.before('INSERT', ENT, antesDoInsert); s.on('READ', ENT, leituraDoVencedor); });
    try {
      const r = await comAiRead((tx) => tx.send('explainFinding', { finding: ALVO }));
      // Premissa de framework (Diretiva 6): os dois ganchos têm de ter agido na ordem descrita.
      assert.strictEqual(chamadasBefore, 1, `before INSERT chamado ${chamadasBefore}× — o gancho não alcançou o INSERT do trace`);
      assert.ok(leiturasDepois >= 1, 'o on READ não respondeu depois da colisão — o perdedor não releu o vencedor');
      assert.strictEqual(r.cached, true, 'o perdedor da UNIQUE tem de devolver cached:true');
      assert.strictEqual(r.content, 'Resposta do VENCEDOR.', `o perdedor devolveu '${r.content}' em vez de reler o vencedor`);
      assert.strictEqual(r.traceId, VENCEDOR.ID);
    } finally {
      db.handlers.before = db.handlers.before.filter((h) => h.handler !== antesDoInsert);
      db.handlers.on = db.handlers.on.filter((h) => h.handler !== leituraDoVencedor);
    }
    // Sanidade: com os ganchos removidos, a leitura de AiTraces volta ao banco.
    const linhas = await cds.tx({ tenant: TENANT }, (tx) => tx.run(SELECT.from(ENT).where({ finding_ID: ALVO })));
    assert.ok(Array.isArray(linhas), 'a remoção dos ganchos não restaurou o READ do banco');
  });
```

Se a remoção por `db.handlers.before/on` não existir com esse shape (conferir com `node -e` num boot descartável: `Object.keys(cds.db.handlers)` e o shape de um item), **PARAR** (§10.2, contrato divergente) — não inventar outra forma de remoção.

### 4.2 `TC-INS-8` — plano inválido força `FALLBACK` (A135), em `test-ai-chat-surface.js`

O planner tem **uma** retentativa (`ai-service.js:1137-1141`, ADR-0038 r.6): `respostaPlan` responde texto que não é JSON nas duas vezes. O caso nasce depois do primeiro caso de diálogo (`:393-…`), com o mesmo helper `eu` e a mesma semente:

```js
  await check('TC-INS-8: plano inválido do planner cai em FALLBACK e o marcador analysisFallback chega ao ChatResult.plan E ao AiTraces.plan (A135)', async () => {
    armarTransporte();
    respostaPlan = completionOk('Claro! Aqui vai o plano: {"view": "findings"} — espero que ajude.', PLAN_TOKENS);   // prosa em volta: JSON.parse cai
    respostaChat = respostaJson('Nos últimos 30 dias há 2 achados.', ['agg:total'], []);
    const eu = como('fallback@teste', READ);
    const r = await eu((tx) => tx.send('chat', {
      message: 'Compare as duas últimas janelas', scope: { system: seed.system },
      clientTurnId: '11111111-1111-4111-8111-00000000f135',
    }));
    assert.strictEqual(r.outcome, 'OK', `turno reprovado: ${r.outcome}`);
    const planoDaResposta = JSON.parse(r.plan);
    assert.strictEqual(planoDaResposta.analysisFallback, true, `ChatResult.plan sem analysisFallback: ${r.plan}`);
    const planners = chamadas.filter((c) => c.tipo === 'plan').length;
    assert.strictEqual(planners, 2, `${planners} chamada(s) ao planner — a retentativa única (ADR-0038 r.6) tem de existir e parar`);
    const traces = await cds.tx({ tenant: TENANT }, (tx) => tx.run(SELECT.from('mav.context.AiTraces').where({ conversation_ID: r.conversationId })));
    const doTurno = traces.find((t) => t.plan && JSON.parse(t.plan).analysisFallback === true);
    assert.ok(doTurno, 'nenhum AiTraces.plan da conversa carrega analysisFallback:true');
  });
```

Nomes de `seed`, `READ`, `como`, `TENANT`, `chamadas` são os do arquivo (`:74`, `:393`): usar os reais, nunca redeclarar.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -c "await check('TC-INS-7" test/integration/test-ai-surface.js` → **1**
- [ ] `grep -c "await check('TC-INS-8" test/integration/test-ai-chat-surface.js` → **1**
- [ ] `grep -c "db.prepend(" test/integration/test-ai-surface.js` → **1**
- [ ] `git diff --stat -- srv/ai-service.js` → sem saída (nenhuma linha de produto tocada nesta etapa)
- [ ] `node --check test/integration/test-ai-surface.js && node --check test/integration/test-ai-chat-surface.js` → exit 0

**Runtime:**

- [ ] `node test/integration/test-ai-surface.js` → todos `ok` (inclusive `TC-INS-7`), exit 0
- [ ] `node test/integration/test-ai-chat-surface.js` → todos `ok` (inclusive `TC-INS-8`), exit 0
- [ ] **M-INS-4** — em `srv/ai-service.js:982`, trocar `if (!isUniqueViolation(e)) throw e;` por `throw e;`; `node test/integration/test-ai-surface.js` → `FAIL … TC-INS-7`, exit 1; reverter; hash idêntico
- [ ] **M-INS-5** — em `srv/ai-service.js:1282`, trocar `executedPlan(preparo.context)` por `preparo.context.analysis`; `node test/integration/test-ai-chat-surface.js` → `FAIL … TC-INS-8 … sem analysisFallback`, exit 1; reverter; hash idêntico

**Após concluir:** documentar findings.

---

## ETAPA 5 — (shell) Guarda de paginação com os receptores reais (Complexidade: Média)

**Arquivos:** `../mav-context-engine-shell/tools/check-paging-callsites.js` (LF)

`RE_VERBO` enumera os receptores que paginam; cada um tem fixture no `selfTest()` e a linha de sumário diz quantos receptores a varredura enxerga (PLAN P5, §3.4, §4.6). `write.read(` do `ctx-sources` **não** entra (não pagina — `DT-CTX-PORTA-CONTRATO-DIVERGENTE-01`).

### 5.1 `RE_VERBO` e a lista que o acompanha

```js
// ANTES (:78)
const RE_VERBO = /\bApi\.(listAi|list)\s*\(|(\.callFunction)\s*\(/g;
// DEPOIS — os receptores que PAGINAM, cada um com nome próprio; write.read fica fora (não pagina; DT irmã)
const RE_VERBO = /\bApi\.(listAi|list)\s*\(|\bBackend\.list\s*\(|\bbackend\.readAll\s*\(|(\.callFunction)\s*\(/g;
/**
 * Os receptores que RE_VERBO enxerga, com nome — é o que a linha de sumário
 * publica, para que "0 problema(s)" não seja lido como cobertura de porta que
 * a regex nem vê. O self-test prende os dois: entrada aqui sem casar na regex
 * (ou o inverso) reprova.
 */
const RECEPTORES = ["Api.list(", "Api.listAi(", "Backend.list(", "backend.readAll(", ".callFunction("];
```

### 5.2 `selfTest()` — um fixture por receptor novo e o cadeado da lista

No `casos` (`:497`), depois do fixture `"function unbound paginada com $top"`, no mesmo molde `[nome, mutar, espera]`:

```js
    ["ctx-matrices: Backend.list com $top no nome da entidade (receptor nomeado)", (mm) => {
      mm.arquivos[1].txt = 'return Backend.list("Rules?$top=50").then(f);';
    }, "Backend.list"],
    ["ctx-rules: backend.readAll com $top (receptor nomeado)", (mm) => {
      mm.arquivos[1].txt = 'return backend.readAll("Rules?$orderby=name asc&$top=50").then(f);';
    }, "backend.readAll"],
```

Antes do `console.log(`[check-paging-callsites] self-test OK …`)` (`:610`), o cadeado:

```js
  for (const r of RECEPTORES) {
    RE_VERBO.lastIndex = 0;
    if (!RE_VERBO.test("x" + r)) { console.log("[check-paging-callsites] SELF-TEST FALHOU: receptor '" + r + "' listado e não casado por RE_VERBO"); process.exit(1); }
  }
  RE_VERBO.lastIndex = 0;
```

Se a mensagem `"nenhuma chamada a Api.list/Api.listAi/.callFunction no corpus"` (`:453`) enumerar verbos, passar a montar a lista de `RECEPTORES.join("/")`.

### 5.3 A linha de sumário

```js
// ANTES (:618-619)
console.log(`[check-paging-callsites] ${modelo.apps.length} app(s) · ${modelo.arquivos.length} arquivo(s) varrido(s) · ` +
  `${portas} porta(s) lida(s) · ${chamadas} chamada(s) a verbo paginado · ${problemas.length} problema(s)`);
// DEPOIS
console.log(`[check-paging-callsites] ${modelo.apps.length} app(s) · ${modelo.arquivos.length} arquivo(s) varrido(s) · ` +
  `${portas} porta(s) lida(s) · ${RECEPTORES.length} receptor(es) vigiado(s) · ${chamadas} chamada(s) a verbo paginado · ${problemas.length} problema(s)`);
```

### Validação da Etapa 5

**Estática** (caminhos a partir da raiz do backend):

- [ ] `grep -c "Backend.list(" ../mav-context-engine-shell/tools/check-paging-callsites.js` → **2** (lista + fixture)
- [ ] `grep -c "backend.readAll(" ../mav-context-engine-shell/tools/check-paging-callsites.js` → **2**
- [ ] `grep -c "^const RECEPTORES = " ../mav-context-engine-shell/tools/check-paging-callsites.js` → **1**
- [ ] `file ../mav-context-engine-shell/tools/check-paging-callsites.js` → sem `CRLF`; `node --check ../mav-context-engine-shell/tools/check-paging-callsites.js` → exit 0

**Runtime** (`cd ../mav-context-engine-shell`):

- [ ] `node tools/check-paging-callsites.js` → `self-test OK — 15 mutações detectadas` e `… 6 porta(s) lida(s) · 5 receptor(es) vigiado(s) · 35 chamada(s) a verbo paginado · 0 problema(s)` (27 + 7 `Backend.list` + 1 `backend.readAll`), exit 0. Um call site real acusado é R4 do PLAN: `$top` entregue a receptor que pagina é defeito da classe que a guarda existe para pegar — corrigir no mesmo ato se for em `ctx-matrices`/`ctx-rules` **só na URL** (trocar por `$select`/`$orderby` sem `$top`, ou por `Api.read` se a leitura for de 1 linha), e registrar finding com `arquivo:linha`
- [ ] **`ML27a` (critério de aceite da DT)** — em `apps/ctx-rules/webapp/controller/RulesList.controller.js:87` (CRLF), trocar `"Rules?$orderby=name asc"` por `"Rules?$orderby=name asc&$top=5"`; `node tools/check-paging-callsites.js` → `FALHA — 1 problema(s)` nomeando `apps/ctx-rules/webapp/controller/RulesList.controller.js:87`, exit 1; reverter; hash idêntico. **`ML27b`** — o mesmo em `apps/ctx-onboarding` num `Api.list(` (escolher pela saída de `grep -n "Api.list(" apps/ctx-onboarding/webapp/controller/*.js | head -1`): continua saindo 1, nomeando o call site; reverter; hash idêntico
- [ ] **M-INS-6** — devolver o `RE_VERBO` antigo (`/\bApi\.(listAi|list)\s*\(|(\.callFunction)\s*\(/g`); `node tools/check-paging-callsites.js` → `SELF-TEST FALHOU` nomeando o receptor `Backend.list(` (o cadeado) **ou** o fixture `ctx-matrices: Backend.list …` (TC-INS-9), exit 1; reverter; hash idêntico

**Após concluir:** documentar findings.

---

## ETAPA 6 — (shell) Piso de casos, nulo no eixo e a regra na norma (Complexidade: Baixa)

**Arquivos:** `../mav-context-engine-shell/tools/test-scope-filter.js` (LF), `../mav-context-engine-shell/docs/new-app-guide.md` (CRLF)

Um caso que suma passa a derrubar o runner, e `texto()` ganha o caso que passa nulo **como eixo** (PLAN 0.1, §4.7).

### 6.1 Contador e piso em `test-scope-filter.js`

```js
// ANTES (:39-45)
let falhas = 0;
function caso(sNome, fn) {
  return Promise.resolve()
    .then(fn)
// DEPOIS — piso no molde do test-verbos-runtime (PISO_CASOS): caso que some derruba o runner
let falhas = 0;
let executados = 0;
const PISO_CASOS = 5;
function caso(sNome, fn) {
  executados += 1;
  return Promise.resolve()
    .then(fn)
```

No fecho (`:196-197`), antes do `console.log(falhas === 0 ? …)`:

```js
  if (executados < PISO_CASOS) {
    falhas += 1;
    console.log("  FAIL  só " + executados + " caso(s) executados, piso " + PISO_CASOS + ": a bancada perdeu bloco inteiro.");
  }
```

### 6.2 `TC-INS-10` — nulo no eixo

Depois de `TC-CEN-2` (`:166`), no molde `await caso("…", function () { … })`, com as listas `FONTES` e a sentinela `T` do próprio arquivo:

```js
  await caso("TC-INS-10: nulo/undefined NO EIXO do filtro é \"sem recorte\" — texto() é a defesa, e a lista volta inteira", function () {
    assert.deepStrictEqual(ids(Scope.filtrarFontes(FONTES, null)), ids(Scope.filtrarFontes(FONTES, T)),
      "null no eixo não devolveu a lista inteira");
    assert.deepStrictEqual(ids(Scope.filtrarFontes(FONTES, undefined)), ids(Scope.filtrarFontes(FONTES, T)),
      "undefined no eixo não devolveu a lista inteira");
    assert.deepStrictEqual(ids(Scope.filtrarFontes(null, "S-1")), [], "lista nula tem de virar vazia, nunca lançar");
  });
```

### 6.3 A regra na norma — `docs/new-app-guide.md:177`

Na célula da linha `test-verbos-runtime` da tabela de guardas do §9, acrescentar ao fim: ` **Todo `clicar*` coleta o retorno — é ele que denuncia handler renomeado** (piso de casos em cada runner: `PISO_CASOS`).` Manter CRLF.

### Validação da Etapa 6

**Estática** (caminhos a partir da raiz do backend):

- [ ] `grep -c "PISO_CASOS" ../mav-context-engine-shell/tools/test-scope-filter.js` → **3** (const, comparação, mensagem)
- [ ] `grep -c 'await caso("' ../mav-context-engine-shell/tools/test-scope-filter.js` → **5**
- [ ] `grep -c "coleta o retorno" ../mav-context-engine-shell/docs/new-app-guide.md` → **1**
- [ ] `file ../mav-context-engine-shell/tools/test-scope-filter.js ../mav-context-engine-shell/docs/new-app-guide.md` → o runner sem `CRLF`, o guia com `CRLF`; `node --check ../mav-context-engine-shell/tools/test-scope-filter.js` → exit 0

**Runtime** (`cd ../mav-context-engine-shell`):

- [ ] `node tools/test-scope-filter.js` → 5 `ok` e `OK — nenhum caso falhou.`, exit 0
- [ ] **Piso vivo** — comentar o bloco de `TC-CEN-1` (`:81-…`) por script; `node tools/test-scope-filter.js` → `FAIL  só 4 caso(s) executados, piso 5`, exit 1; reverter; hash idêntico
- [ ] **M-INS-7** — remover o `if (executados < PISO_CASOS) { … }` do fecho **e**, com essa mutação em vigor, comentar de novo o bloco de `TC-CEN-1`: `node tools/test-scope-filter.js` → `OK — nenhum caso falhou.`, exit 0 — é o falso verde que o piso (TC-INS-10, o runner) existe para impedir, e é ele que prova que M-INS-7 não é vazia; reverter os dois; hashes idênticos

**Após concluir:** documentar findings.

---

## ETAPA 7 — Documentação da recusa por instante e da cadência efetiva (Complexidade: Baixa)

**Arquivos:** `docs/api/00_Contrato_de_Erro.md`, `docs/api/02_Ingestao_e_Fontes.md`, `docs/api/06_Credito_e_Consumo.md`, `docs/runtime/ENVIRONMENT_PARAMS.md`

Código de erro novo e parâmetro com efeito ampliado entram na doc na mesma janela (PROMPT_GUIDE §6.2/§6.3). Nenhum endpoint/action nasce: a coleção `docs/api/requests/ingestao.http` não muda.

### 7.1 `00_Contrato_de_Erro.md` — o código no catálogo

Logo após a linha 166 (`ingest_unknown_connector`), **uma** linha: `| \`ingest_event_time_missing\` | Registro sem instante (\`time\`/\`created_at\`) ou instante ilegível — a porta push recusa síncrona (422 na resposta, nenhum job); a normalização recusa também, e no pull o job \`SCAN\` falha com o código no \`lastError\` | 422 | \`{connectorType}\` |`.

### 7.2 `02_Ingestao_e_Fontes.md`

- §5 (`:62`): após a tabela de campos, um parágrafo: `**Instante obrigatório.** \`occurredAt\` vem do registro (\`time\` no Audit Log, \`time\` do CloudEvent, \`created_at\` no CF). Registro sem instante — ou com instante ilegível — é recusado com \`ingest_event_time_missing\` (422): na porta push a recusa é síncrona (§8.1) e nenhum job nasce; no pull o job \`SCAN\` falha com o código no \`lastError\`. Nenhuma linha entra em \`Events\`. Nunca a época, nunca o relógio de agora (o mesmo evento reentregue mudaria de \`payloadHash\`).` — é a **única** linha do arquivo com `ingest_event_time_missing`.
- §8.1 (`:147`, linha `Campos exigidos` da tabela do endpoint): passa a `| Campos exigidos | \`specversion\` (1.x), \`id\`, \`source\`, \`type\` e \`time\` (instante RFC 3339 legível) — ausência é \`422\`; para \`time\`, o código é o de §5 |`.
- §9 (`:181`, o parágrafo **Duas janelas, de propósito**): a fórmula `winMs = max(WATCHDOG_SILENCE_CYCLES × scanEveryMinutes, WATCHDOG_MIN_WINDOW_MINUTES)` passa a `winMs = max(WATCHDOG_SILENCE_CYCLES × scanEveryMinutes × fator, WATCHDOG_MIN_WINDOW_MINUTES)`, seguida de uma frase: `O \`fator\` é a **cadência efetiva** da degradação por crédito (<link relativo para 06_Credito_e_Consumo.md> §4): a varredura que o produto espaçou de propósito não é silêncio.` — única linha do arquivo com `cadência efetiva`.

### 7.3 `06_Credito_e_Consumo.md` §4 (`:77`)

Após a frase `O log avisa: \`[scan] cadência degradada …\``, acrescentar: `O vigia de silêncio (<link relativo para 02_Ingestao_e_Fontes.md> §9) lê o mesmo fator e alarga a janela na mesma proporção — a **cadência efetiva** é uma só para agendar e para vigiar; o log do worker registra \`[watchdog] tenant=… fator=N — janela de silêncio usa a cadência efetiva\`.` — única linha do arquivo com `cadência efetiva`.

### 7.4 `ENVIRONMENT_PARAMS.md:72`

Célula de efeito: `fator sobre \`scanEveryMinutes\` no agendamento da próxima varredura **e na janela de silêncio do vigia** (\`srv/connectors/watchdog.js\`, \`windowFor\`) sob saldo esgotado; espaça, nunca para`.

### Validação da Etapa 7

**Estática:**

- [ ] `grep -c "ingest_event_time_missing" docs/api/00_Contrato_de_Erro.md` → **1**
- [ ] `grep -c "ingest_event_time_missing" docs/api/02_Ingestao_e_Fontes.md` → **1**
- [ ] `grep -c "instante RFC 3339 legível" docs/api/02_Ingestao_e_Fontes.md` → **1**
- [ ] `grep -c "cadência efetiva" docs/api/02_Ingestao_e_Fontes.md` → **1**
- [ ] `grep -c "cadência efetiva" docs/api/06_Credito_e_Consumo.md` → **1**
- [ ] `grep -c "janela de silêncio do vigia" docs/runtime/ENVIRONMENT_PARAMS.md` → **1**
- [ ] `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação; nenhum caminho de código.

---

## ETAPA 8 — Deploy do backend no DEV e cadeia de observação (Complexidade: Alta)

**Arquivos:** somente execução (`mta_archives/`, sessão autenticada, `cf logs`).

A cadeia do PLAN §5.2, elo a elo, com a sessão autenticada de `/sessao-dev`. Segredos: Diretiva 10.

### 8.1 Build e deploy (RUNBOOK_DEV_HANA_FREE §3)

```bash
npm test                                             # exit 0, sem regressão vs ETAPA 0
mbt build                                            # binário GLOBAL; o log NÃO pode conter "resources.tgz was not created"
cf deploy mta_archives/mav-context-engine_1.0.0.mtar
cf apps                                              # mav-ctx-srv, mav-ctx-worker, mav-ctx-mtx: started
```

Anotar `DEPLOY_ISO` (instante do `cf deploy` terminar, UTC).

### 8.2 A cadeia

| # | Elo | Comando | Esperado | Se quebrar |
|---|---|---|---|---|
| 1 | Tenant ainda degradado | `POST …/main/getCreditStatement` | `balance < 0` ou `monthDebit ≥ monthlyCap > 0` (como na ETAPA 0.3) | Crédito reposto ⇒ elos 2-3 não observáveis: finding `F-INS-8a` e prova pela bancada (TC-INS-4) |
| 2 | O worker registra a cadência efetiva | após ≥ 1 tick de políticas (`WORKER_POLICY_INTERVAL_MS` = 10 min): `cf logs mav-ctx-worker --recent \| grep "\[watchdog\].*fator="` | ≥ 1 linha `[watchdog] tenant=<tenant> fator=4 — janela de silêncio usa a cadência efetiva (scanEveryMinutes × 4)` | Sem linha após 2 ticks: `credit-watch` correu depois do vigia (R2) — esperar mais 1 tick; persistindo, finding **Alta** |
| 3 | Nenhum achado sintético novo | após ≥ 2 ticks: `GET …/main/Findings?$count=true&$top=0&$filter=rule/ruleKey eq 'audit-source-silent' and detectedAt ge <DEPLOY_ISO>` | `"@odata.count": 0`, com a fonte de 120 min varrendo a cada 480 min | Achado presente: ler `explanation` do achado (`slotStart`/`silenceSince`) e comparar com a janela efetiva; finding **Alta** |
| 4 | Recusa na porta, no serviço deployado — os dois sentidos | (i) `POST …/main/Sources` `{ "destinationName": "INS-recusa-instante", "connectorType": "S4_EVENTS", "enabled": true }` → `ID`; (ii) `POST …/main/regeneratePushCredential` `{ "source": "<ID>" }` → segredo (só em memória); (iii) `POST https://mav-context-engine-cf-dev-mav-context-engine-dev-mav-ctx-srv.cfapps.us10-001.hana.ondemand.com/ingest/em/customer-consumer-subaccount/<ID>` com `Authorization: Bearer <segredo>` e corpo `{ "specversion": "1.0", "id": "ins-1", "source": "/s4/ins", "type": "sap.s4.beh.businesspartner.v1.BusinessPartner.Created.v1", "data": {} }` (**sem `time`**); (iv) o mesmo corpo com `"id": "ins-2"` e `"time": "<agora, ISO>"` | (iii) → **422** com `{ "error": { "code": "ingest_event_time_missing", "message": "… 'S4_EVENTS' …" } }` e `GET …/main/JobRuns?$filter=kind eq 'INGEST' and source_ID eq <ID>` → `value: []`; (iv) → **202** e, após ≤ 30 s (`WORKER_POLL_INTERVAL_MS` = 5 s), o job `INGEST` da fonte `COMPLETED` e `GET …/main/Events?$count=true&$top=0&$filter=source_ID eq <ID>` → **1** | (iii) com 202: a porta não recusa — §1.7 não chegou ao ar (conferir `cf app mav-ctx-srv` e o build), finding **crítico**, PARAR; (iv) com 422 ou job `FAILED`: a porta recusa demais, PARAR |
| 4b | Limpeza do elo 4 | `PATCH …/main/Sources(<ID>)` `{ "enabled": false, "destinationName": "INS-recusa-instante (apagar)" }` | 200/204 | Registrar em finding que a fonte (e o seu evento de teste) fica para o operador apagar pela tela |
| 5 | Nenhum evento na época depois do deploy | `GET …/main/Events?$count=true&$top=0&$filter=occurredAt lt 1971-01-01T00:00:00Z` (o mesmo `COUNT(*) … WHERE occurredAt < '1971-01-01'` no contêiner do tenant, se `cf ssh mav-ctx-srv` estiver disponível) | **0** | > 0: um produtor escapou de §1.3 — PARAR |

Também: `cf logs mav-ctx-srv --recent | grep "\[push\]" | wc -l` → ≥ 1 (o rastro de (iv): `[push] tenant=… source=<ID> type=S4_EVENTS events=1 job=<job>`); a recusa de (iii) não gera linha de `[push]` — é o 422 na resposta que a prova.

### Validação da Etapa 8

**Estática:**

- [ ] `ls mta_archives/mav-context-engine_1.0.0.mtar` → existe, com `mtime` desta execução
- [ ] `cf app mav-ctx-srv` e `cf app mav-ctx-worker` → instância `#0` em `running`

**Runtime:**

- [ ] Os cinco elos da tabela com o output observado colado na tabela de findings (contagens, a linha do log, o `lastError`) — elos 2-3 podem ficar `F-INS-8a` se o elo 1 mostrar crédito reposto; o elo 4 e o 5 **não** têm substituto: sem sessão autenticada (sem `PROBE_PASS` ou `cf` deslogado) ⇒ `DT-VALIDATION-RUNTIME-PENDING-01` com os comandos exatos da tabela, o output esperado e o bloqueador (credencial/login), e o par não arquiva
- [ ] Token cacheado apagado (`ls <rascunho>/token.txt` → não existe)

**Após concluir:** documentar findings.

---

## ETAPA 9 — Revisão adversarial das próprias correções (Complexidade: Média)

**Arquivos:** somente leitura dos diffs das ETAPAs 1-7 (`git diff -- srv/ test/ _i18n/ docs/` no backend; `git -C ../mav-context-engine-shell diff -- tools/ docs/`).

A segunda onda acha o que a primeira introduziu. Para cada diff, responder por escrito na tabela de findings (uma linha por classe, `Info` quando limpa):

1. **Regressão introduzida pelo conserto** — algum caminho que antes passava e agora recusa/loga/alarga sem que um caso cubra? (ex.: o vigia com `overrides.degradeFactorFor` não-função; `instanteOu422` com `time` numérico — epoch em ms é valor legítimo? `new Date(1718000000000)` é válido; confirmar que nenhum produtor manda número).
2. **Mutação vazia** — reler as oito `M-INS-*`: cada uma derruba o caso pelo mecanismo alegado, não por efeito colateral (ex.: M-INS-3 derruba pelo marcador ausente, não porque `req.reject(e)` mudou a resposta).
3. **Vazamento entre casos** — `TC-INS-7` remove os dois ganchos no `finally` mesmo quando a asserção falha; `TC-INS-6` restaura `LOGM.error`; `TC-INS-8` deixa `respostaPlan` no estado que o caso seguinte arma.
4. **Texto que passou a mentir** — comentários que ainda falam em época (`normalize.js`), em "não discriminável" (`test-admin-surface.js:424-433`), em "quatro fixtures" (DT), em `13 mutações` (a linha de sumário do self-test conta `casos.length`, que agora é 15).
5. **EOL e encoding** — `git diff --stat` do shell sem arquivos com a linha inteira trocada; `file` nos quatro alvos igual à ETAPA 0.2.
6. **Registries** — as seis DTs têm critério de aceite escrito; cada critério está satisfeito por evidência desta execução (colar a evidência na seção da RESOLVIDA na ETAPA 11).

Correção decorrente desta etapa re-roda a validação da etapa de origem.

### Validação da Etapa 9

**Estática:**

- [ ] Tabela de findings com ≥ 6 linhas desta etapa (uma por classe), cada uma com `Info` ou a correção aplicada
- [ ] `grep -c "vale a mesma convenção" srv/connectors/normalize.js` → **0** — era esta a frase com que os dois mappers antigos declaravam a época como convenção vigente; um `grep` pela palavra "época" não serve de teste, porque o texto novo a cita para dizer o que foi **eliminado**

**Runtime:** n/a (only static) — revisão; correções decorrentes re-rodam a validação da etapa de origem.

---

## ETAPA 10 — Validação consolidada (Complexidade: Baixa)

**Arquivos:** somente execução.

Linha de base da ETAPA 0.4 — só contam regressões introduzidas aqui.

**Runtime (obrigatória):**

- [ ] backend `npm test` → `76 suíte(s): 75 pass, 0 fail, 1 skip` (mesmo número de suítes: nenhuma nasceu; os casos novos vivem em suítes existentes); anotar o tempo
- [ ] backend `npm run lint` → exit 0; `npm run lint:docs` → exit 0
- [ ] shell `npm run lint` → exit 0 (os dois tools rodam dentro de `check:front`); `node tools/check-paging-callsites.js` e `node tools/test-scope-filter.js` com as saídas da ETAPA 5/6
- [ ] `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_INSTRUMENTOS_E_MEDICAO.md` → exit 0 (todo `grep -c` deste PROMPT re-executado contra a árvore transformada; os do shell apontam para `../mav-context-engine-shell/…` e resolvem a partir da raiz do backend)
- [ ] Comando impossível no ambiente do executor → `DT-VALIDATION-RUNTIME-PENDING-<NN>` (comando + output esperado + bloqueador de arquivamento)

---

## ETAPA 11 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/debt/DIVIDAS_REPRESADAS.md` (só se alguma DT tocada estiver represada — nenhuma está), `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN associado.

> Última etapa, sempre. **Operações git (commit/branch/push/PR/merge) NUNCA são etapa** — são exclusivas do operador humano; o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 11.0 Inventário de `PENDENTE-CONSUMIDOR` — nada é herdado (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/ apps/ tools/ mta.yaml` → cada hit listado aqui com a frente dona.
- [ ] Marcador cuja frente é **esta** entrega, ou cujo par já está em `docs/work/done/`: **consumido** ou **removido** — nunca fica para a próxima.
- [ ] Símbolo novo desta entrega sem consumidor: `ingestEventTimeMissing` tem consumidor em `normalize.js` (três chamadas); `RECEPTORES` tem consumidor no sumário e no cadeado; `executados`/`PISO_CASOS` no fecho do runner. `node scripts/check-exports-sem-consumidor.js --diff HEAD` → sem saída.

### 11.1 Dívidas resolvidas por este PROMPT

Fechar cada uma via **/close-dt** (portão DoD + dança RESOLVIDA → remoções). As seis, com o critério de aceite de cada e a evidência desta execução:

| DT | Onde vive hoje | Evidência que fecha |
|---|---|---|
| `DT-CTX-INSTANTE-AUSENTE-NA-PORTA-01` | CONSOLIDADA `:761`, PENDENTES `:78` | ETAPA 0.3 (0 eventos na época em 3790), ETAPA 1 (`grep -c "new Date(0).toISOString()"` → 0; suítes verdes; M-INS-1 e M-INS-8), elos 4 (422 síncrono na porta) e 5 |
| `DT-CTX-SCAN-CADENCIA-OBSERVADA-01` | CONSOLIDADA `:837`, PENDENTES `:33` | diagnóstico P3 (fator 4 sob `EXHAUSTED`, 480 min) + ETAPA 2 + elos 1-3 |
| `DT-CTX-ERRO-NAO-TIPADO-INDISCRIMINAVEL-01` | CONSOLIDADA `:772`, PENDENTES `:79` | M-INS-3 derruba `TC-INS-6` (saída real) |
| `DT-CTX-PAGING-GUARD-RECEPTOR-01` | CONSOLIDADA `:270`, PENDENTES `:44` | `ML27a` → 1 nomeando `RulesList.controller.js:87`; `ML27b` → 1; self-test com um fixture por receptor que pagina (`write.read` fora — DT irmã) |
| `DT-CTX-BANCADA-RETORNO-DESCARTADO-01` | CONSOLIDADA `:435`, PENDENTES `:55` | `grep -c "^[[:space:]]*await clicarChat("` → 0 (já valia); piso vivo nos dois runners; `TC-INS-10`; regra no guia |
| `DT-CTX-IA-TRES-CORRECOES-SEM-DISCRIMINADOR-01` | CONSOLIDADA `:794`, PENDENTES `:81` | **PARCIAL**: A39 (M-INS-4 → TC-INS-7) e A135 (M-INS-5 → TC-INS-8) provados; A79 fica |

- [ ] `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`: nova seção `## §57 — Instrumentos que discriminam e medição que não mente (PROMPT_CTX_INSTRUMENTOS_E_MEDICAO)`, após a de número mais alto (`grep -n "^## §" … | sort -t§ -k2 -n | tail -1`), com as cinco DTs fechadas (`Resolvida`, 2026-MM-DD, origem com link relativo, resolução em 2-3 linhas com a mutação e o caso) e a sexta como `Resolvida — parcial (A39, A135)`; + marco de execução com as contagens da ETAPA 10.
- [ ] `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`: **REMOVER** as cinco seções fechadas; **reescrever** `DT-CTX-IA-TRES-CORRECOES-SEM-DISCRIMINADOR-01` ao resíduo A79 — título `… — A79 está aplicado e nenhuma mutação o defende`, corpo só com A79 (o gancho descrito: apagar a conversa de origem entre a tx de estado e a tx2; "frágil e sem precedente" — decisão do operador de 2026-09-21 de deixar aberta), marcador `⚠️ PARCIAL` na primeira linha, e o que já foi pago (A39/A135) citado em uma linha com link para a RESOLVIDA §57; atualizar as contagens do cabeçalho (comandos em `:69-72`) e o índice.
- [ ] `docs/debt/DIVIDAS_PENDENTES.md`: **REMOVER** as cinco linhas; a linha da DT da IA recebe `⚠️ PARCIAL` na descrição e mantém a severidade; recontar o `## 1. ✅ Acionável agora — N DTs`.

### 11.2 Dívidas novas residuais criadas por este PROMPT

- [ ] Só as que nasceram na tabela de findings (ex.: fonte `INS-recusa-instante` a apagar pela tela; `F-INS-8a` se o crédito tiver sido reposto). Cada uma em `DIVIDA_TECNICA_CONSOLIDADA.md` (seção dedicada, PROMPT de origem, arquivo, gatilho, prioridade) **e** em `DIVIDAS_PENDENTES.md` na faixa correta, no mesmo ato.

### 11.3 Arquivamento do par (somente com as 3 portas do DoD atravessadas — checklist verde, suíte verde, runtime executado sem `DT-VALIDATION-RUNTIME-PENDING` ativa — e registries sincronizados)

- [ ] Mover PROMPT **e** PLAN de `docs/work/` para `docs/work/done/`:

  ```bash
  mv docs/work/PROMPT_CTX_INSTRUMENTOS_E_MEDICAO.md docs/work/done/
  mv docs/work/PLAN_CTX_INSTRUMENTOS_E_MEDICAO.md   docs/work/done/
  ```

- [ ] PLAN: `**Status:** Executado` no cabeçalho.
- [ ] Atualizar links cruzados: `grep -rln "work/PROMPT_CTX_INSTRUMENTOS_E_MEDICAO\|work/PLAN_CTX_INSTRUMENTOS_E_MEDICAO" docs/ srv/ test/ | grep -v "/done/"` — para cada hit, trocar o caminho antigo por `docs/work/done/<arquivo>.md`.
- [ ] `npm run gen:index` e `npm run lint:docs` → exit 0.
- [ ] DoD parcial? **NÃO mover** — nota no cabeçalho: `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`

### Validação da Etapa 11

- [ ] `grep -rn "PENDENTE-CONSUMIDOR(INSTRUMENTOS" db/ srv/ mtx/ apps/ tools/` → **0**
- [ ] `grep -rc "DT-CTX-INSTANTE-AUSENTE-NA-PORTA-01" docs/debt/` → **0** em cada arquivo; idem `DT-CTX-SCAN-CADENCIA-OBSERVADA-01`, `DT-CTX-ERRO-NAO-TIPADO-INDISCRIMINAVEL-01`, `DT-CTX-PAGING-GUARD-RECEPTOR-01`, `DT-CTX-BANCADA-RETORNO-DESCARTADO-01`
- [ ] `grep -c "DT-CTX-IA-TRES-CORRECOES-SEM-DISCRIMINADOR-01" docs/debt/DIVIDAS_PENDENTES.md` → **1**; `grep -n -A2 "DT-CTX-IA-TRES-CORRECOES-SEM-DISCRIMINADOR-01 —" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → o marcador `⚠️ PARCIAL` nas 3 linhas
- [ ] `grep -n "^## §57" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → 1 linha; cada uma das seis DTs citada na §57 (`grep -n "<ID>" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥ 1 linha dentro da seção)
- [ ] As três contagens fecham entre si: `grep -c "^### " docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` = corpo do cabeçalho; `awk` de `:70` = acionáveis do PENDENTES; `grep -c "^| DT-" docs/debt/DIVIDAS_REPRESADAS.md` = represadas
- [ ] `ls docs/work/PROMPT_CTX_INSTRUMENTOS_E_MEDICAO.md` → não existe; `ls docs/work/done/PROMPT_CTX_INSTRUMENTOS_E_MEDICAO.md docs/work/done/PLAN_CTX_INSTRUMENTOS_E_MEDICAO.md` → presentes
- [ ] `grep -rln "work/PROMPT_CTX_INSTRUMENTOS_E_MEDICAO" docs/ | grep -v "/done/"` → 0 links quebrados

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas nos dois repositórios + medições do DEV + linhas de base (bloqueador) | Baixa | somente leitura |
| 1 | Recusa por instante ausente: erro tipado, três bundles, três produtores, porta push síncrona, 16 fixtures, TC-INS-1..3 e 11, M-INS-1 e M-INS-8 | Média | `srv/lib/errors.js`, `_i18n/*`, `srv/connectors/normalize.js`, `srv/connectors/push.js`, `test/fixtures/auditlog-payloads-referencia.json`, `test/lib/test-normalize.js`, `test/lib/test-pack-areas.js`, `test/lib/test-push-port.js` |
| 2 | Vigia usa a cadência efetiva **só na medição** e **só no pull**; TC-INS-4/5/12/13; M-INS-2, M-INS-9, M-INS-10 | Média | `srv/connectors/watchdog.js`, `test/lib/test-watchdog.js` |
| 3 | Marcador de defeito relançado; TC-INS-6; M-INS-3 | Baixa | `srv/service.js`, `test/integration/test-admin-surface.js` |
| 4 | A39 (TC-INS-7, M-INS-4) e A135 (TC-INS-8, M-INS-5) sem costura no produto | Alta | `test/integration/test-ai-surface.js`, `test/integration/test-ai-chat-surface.js` |
| 5 | (shell) Guarda de paginação com os receptores reais; TC-INS-9; ML27a/b; M-INS-6 | Média | `../mav-context-engine-shell/tools/check-paging-callsites.js` |
| 6 | (shell) Piso + nulo no eixo + regra na norma; TC-INS-10; M-INS-7 | Baixa | `../mav-context-engine-shell/tools/test-scope-filter.js`, `../mav-context-engine-shell/docs/new-app-guide.md` |
| 7 | Docs: código de erro, instante obrigatório, cadência efetiva, `CREDIT_DEGRADE_FACTOR` | Baixa | `docs/api/00_Contrato_de_Erro.md`, `docs/api/02_Ingestao_e_Fontes.md`, `docs/api/06_Credito_e_Consumo.md`, `docs/runtime/ENVIRONMENT_PARAMS.md` |
| 8 | Deploy no DEV + cadeia de observação (5 elos) pela sessão autenticada | Alta | execução |
| 9 | Revisão adversarial das próprias correções | Média | tabela de findings |
| 10 | Validação consolidada | Baixa | somente execução |
| 11 | Sync de registries de dívida (6 DTs) + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11. As etapas 1-6 são independentes entre si (a 5 e a 6 no outro repositório); a 7 depende de 1 e 2; a 8 depende de 1-4 e 7; a 9 de 1-8; a 10 e a 11 de tudo.

**Mutações desta entrega** (cada uma revertida por texto, hash conferido; nomeando o caso que derruba):

Cada texto abaixo é o que **de fato** discrimina, medido na execução — a redação inicial de M-INS-2, M-INS-3, M-INS-4 e M-INS-7 foi corrigida na ETAPA 9 porque, ao pé da letra, deixava a bancada verde (F22).

| # | Mutação (reverter após cada) | Caso que TEM de falhar |
|---|---|---|
| M-INS-1 | devolver `new Date(0).toISOString()` ao produtor AUDITLOG (`normalize.js`, a linha do `occurredAt` de `mapAuditlog`) | `TC-INS-1` |
| M-INS-2 | tirar o fator da janela de **medição**: `max(cycles * cadence * efetivo, …)` → `max(cycles * cadence, …)` | `TC-INS-4` |
| M-INS-3 | trocar as DUAS linhas do fim do `catch` de `listSourceCandidates` (`LOG.error(…)` + `throw e`) por `return req.reject(e);` — com o `LOG.error` intacto a bancada fica verde | `TC-INS-6` |
| M-INS-4 | trocar `respostaDe(vencedor, { cached: true })` por `{ cached: false }` (`ai-service.js`) — aciona a asserção do mecanismo em vez de abortar o caso pela exceção crua | `TC-INS-7` |
| M-INS-5 | trocar `executedPlan(preparo.context)` por `preparo.context.analysis` (`ai-service.js`) | `TC-INS-8` |
| M-INS-6 | devolver o `RE_VERBO` antigo | `TC-INS-9` |
| M-INS-7 | **composta, e o veredito é invertido**: remover `if (executados < PISO_CASOS) { … }` **e** comentar um bloco de caso; o runner tem de sair **verde** (`OK — nenhum caso falhou`, exit 0) enquanto o mesmo buraco COM o piso sai `FAIL TC-INS-14: só 4 caso(s) executados, piso 5`. Removê-la sozinha não derruba nada — é código morto com a bancada íntegra | `TC-INS-14` (o piso do runner, id próprio: `TC-INS-10` mede outra coisa) |
| M-INS-8 | remover a exigência de `time` de `validateCloudEvent` (`push.js`) | `TC-INS-11` |
| M-INS-9 | devolver o fator à **grade de identidade**: `gradeMs = max(cycles * cadence, …)` → `… * efetivo` | `TC-INS-12` |
| M-INS-10 | aplicar o fator a toda fonte: `const fatorDaFonte = source.destinationName ? fator : 1;` → `= fator;` | `TC-INS-13` |
| M-INS-11 | devolver o `policies.register('credit-watch', …)` para depois do `silence-watchdog` (`srv/connectors/index.js`) | `TC-INS-15` |

**Total: 11 mutações, ids M-INS-1, M-INS-2, M-INS-3, M-INS-4, M-INS-5, M-INS-6, M-INS-7, M-INS-8, M-INS-9, M-INS-10, M-INS-11.**

Controles executados junto (não contam como prova da entrega, servem para saber *por que* um caso cai): `M-INS-4b` (remover o `catch` da UNIQUE) derruba `TC-INS-7` pela exceção crua, antes de qualquer asserção — por isso não é a mutação declarada; `ML27a`/`ML27b` são o critério de aceite da DT da guarda de paginação.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | A cadência de `Central_Audit_Log_Service` é **15 min** hoje (o PLAN P3 mediu 120); a régua avançou para `2026-09-21T17:41`, compatível com fator 4 (60 min). O tenant segue degradado: `balance=-389`, `monthlyCap=0`, `monthDebit=310`. | Nenhum na implementação: a relação `cadência × fator` da ETAPA 2 não depende do valor da cadência. | Linha de base anotada; o elo 3 da ETAPA 8 lê **esta** fonte, não a contagem global. |
| F2 | 0 | Baixa | Os 60 `SCAN` mais recentes são 59 `FAILED` + 1 `QUEUED`, de **7 fontes de teste** com credencial/parâmetro errados (`Failed to build headers.`, 3 tentativas) — as que o operador declarou esperadas. O `scheduledAt − createdAt` delas (+3 min) é o **backoff** do `scan-recovery`, não a cadência, e o caminho feliz foi expulso da janela dos 60 jobs. | Medir cadência por `JobRuns` recentes não distingue backoff de cadência — é o que produziu o "16 h 20 min" da `DT-CTX-SCAN-CADENCIA-OBSERVADA-01`. | Medição refeita **por fonte saudável** (régua do watermark) em vez de por job; entra no fecho da DT (ETAPA 11). |
| F3 | 0 | Baixa | **4 achados sintéticos de silêncio nas últimas 24 h**, todos das 7 fontes de cadeia genuinamente quebrada — o caso **legítimo** do vigia (ADR-0016), não o falso alarme por degradação. | O elo 3 da ETAPA 8 não pode exigir contagem **global** 0 de achados novos: as fontes quebradas continuarão (corretamente) alarmando depois do deploy. | Elo 3 passa a ser lido **por fonte**: a fonte saudável não pode ganhar achado sintético novo; as quebradas podem, e isso é acerto. |
| F4 | 0 | Info | Consequência aceita da decisão P3: sob fator 4 a detecção de cadeia **genuinamente** quebrada também atrasa na mesma proporção (720 min em vez de 180, para cadência de 60). | Enquanto o crédito está esgotado, o operador vê a fonte morta mais tarde. | Registrado como trade-off explícito da decisão do operador (PLAN P3), não desvio; a documentação da ETAPA 7 diz que a janela do vigia acompanha o fator. |
| F6 | 1 | **Média** | `TC-S4P-6` (`test/lib/test-push-port.js`) e `TC-VOC-9` (`test/lib/test-rule-vocabulario.js`) continham a **gêmea** do `TC-AJ-PSH-3`: afirmavam a convenção da época para `S4_EVENTS` (`assert.strictEqual(…occurredAt, new Date(0).toISOString())`). A ETAPA 0 ancorou só a de `test-normalize.js`, e as duas reprovaram no primeiro runtime da ETAPA 1. | Sem a correção a ETAPA 1 não fecharia, e relaxar as asserções teria apagado cobertura discriminadora. | As duas passam a afirmar a **recusa tipada** (`ingest_event_time_missing`, 422), no mesmo molde da §1.5 — o caso continua sendo sobre "o que acontece sem instante", só o comportamento esperado inverteu. Varredura confirmou que não há terceira: `grep -rn "new Date(0)" test/ srv/` só devolve `srv/lib/classifier.js:200` (reset de lease, não instante de evento). |
| F7 | 1 | Baixa | `TC-VOC-7` tinha uma fixture de CloudEvent sem `time` cujo propósito é medir **conjunto de chaves** do fallback, não o instante. | A recusa fazia a fixture lançar antes de exercitar as chaves. | Completada com `time` (é completar recorte, como a §1.4 fez com o corpus), com o porquê no comentário ao lado. |
| F8 | 1 | Info | `srv/connectors/push.js` é **CRLF** enquanto o resto de `srv/` é LF; a Diretiva 8 declarava o hazard de EOL só para o shell. O harness de mutação, procurando `\n`, não encontrou o texto em `push.js` e abortou (corretamente) antes de gravar. | Sem a guarda anti-mutação-parcial, `M-INS-8` teria sido lida como "não discrimina" quando o defeito era do harness. | Harness passou a detectar o EOL do **alvo** e adaptar o padrão. Medição confirma: nenhum dos 11 arquivos tocados ficou com EOL misto. |
| F9 | 4 | **Média** | O idioma de remoção prescrito (`db.handlers.*.filter((h) => h.handler !== fn)`) **não remove nada** quando o gancho é síncrono: `EventHandler` faz `h.handler = async(handler)` (`node_modules/@sap/cds/lib/srv/srv-handlers.js:115`) e o invólucro quebra a identidade. O smoke descartável da Diretiva 6 mediu: gancho síncrono → **não** achado; gancho `async` → achado (chaves `["before","path","handler"]`); e só com ele, após a remoção, o READ volta ao banco (0 linhas em vez do vencedor sintético). | Sem isso os dois ganchos sobreviveriam ao `finally` e **vazariam** para os 5 casos seguintes da suíte, que leem `AiTraces` — falso verde silencioso, a classe exata que esta entrega existe para fechar. | Os dois ganchos declarados `async` — `async(handler)` devolve a **mesma** função para `AsyncFunction` (`srv-handlers.js:137`), medido, não suposto. Não é outra forma de remoção: é a prescrita, com o pré-requisito que faltava. Além disso a asserção de sanidade do PROMPT foi **fortalecida**: a original (`assert.ok(Array.isArray(linhas))`) passava com o gancho vivo, porque o retorno sintético também é array; agora afirma que o ID do vencedor **não** está no que o banco devolve. |
| F10 | 4 | Baixa | `extrairJson` do planner é **tolerante** e recupera JSON embutido em prosa. O dublê prescrito (`'Claro! Aqui vai o plano: {"view": "findings"} — espero que ajude.'`) era **aceito**: o plano virava `PLANNED` e o caso mediria o caminho feliz com nome de fallback. | `TC-INS-8` passaria a afirmar o contrário do que promete, e `M-INS-5` não o derrubaria pelo mecanismo alegado. | Dublê trocado por prosa **sem chave nenhuma**, com o porquê no comentário. Confirmado pelo veredito de `M-INS-5`, cuja falha nomeia `analysisFallback` ausente. |
| F11 | 4 | Info | As duas suítes de IA têm **contador anti-vacuidade próprio** (`if (passed + failures !== 7)` em `test-ai-surface.js`; `const ESPERADOS = 8` em `test-ai-chat-surface.js`), que reprova quando a contagem muda. | Caso novo derruba a suíte até a régua ser reconhecida — é a guarda funcionando. | Réguas atualizadas para 8 e 9 no mesmo ato. É o mesmo mecanismo que a ETAPA 6 leva para o shell (`PISO_CASOS`). |
| F12 | 5 | **Média** | O `RE_VERBO` prescrito acrescentava as duas alternativas **sem grupo de captura**, e o consumidor (`tools/check-paging-callsites.js:421`) nomeia o verbo por `mm[1] ? "Api." + mm[1] : mm[2]`. Um `Backend.list(` acusado sairia como **`undefined(...) recebe URL com $top`**, e o receptor viria do identificador à esquerda do match — errado. | A guarda acusaria o call site certo com o nome errado; a DT fecha com critério "nomeando `arquivo:linha`", e a mensagem é metade disso. | Um grupo para os receptores nomeados — `\b(Backend\.list\|backend\.readAll)\s*\(` — e o consumidor estendido para `mm[2] \|\| mm[3]`, com o receptor derivado de `mm[2].split(".")[0]`. Provado: `ML27a` acusa `ctx-rules: controller/RulesList.controller.js:87 — backend.readAll("Rules?$orderby=name asc&$top=5") recebe URL com $top`. |
| F13 | 5 | Baixa | O cadeado prescrito testava `RE_VERBO.test("x" + r)`. `\b` exige fronteira de palavra: colar uma letra antes de `Api.list(` faz o teste **falhar por motivo errado** — a guarda diria que não enxerga um receptor que enxerga. | Self-test vermelho permanente, ou (pior) a lição de ignorá-lo. | Prefixo trocado por espaço (`" " + r`), com o porquê no comentário. Os 5 receptores passam. |
| F14 | 5 | Info | A guarda já tinha uma lista-sede — `VERBOS_PAGINADOS` (nomes de verbo que uma **porta exporta**, usada para reconhecer porta e para montar a remediação) — com cadeado próprio contra o `RE_VERBO`. | `RECEPTORES` poderia ser lido como sede duplicada. | São conceitos distintos (verbo exportado × call site receptor+verbo) e o comentário nomeia a diferença. `readAll` **não** entrou em `VERBOS_PAGINADOS`: isso mudaria reconhecimento de porta e remediação, fora do escopo do PLAN. A contagem `6 porta(s) lida(s)` fica inalterada, como o PROMPT previu. |
| F15 | 8 | **Média** | A primeira `npm test` antes do build reprovou `TC-GRD-X1` (`test/lib/test-guardas-do-repo.js`): `check-env-params` acusou `docs/runtime/ENVIRONMENT_PARAMS.md:39` — `PUSH_MAX_BODY_BYTES` apontava para `srv/connectors/push.js:65` e a leitura passara para `:66`. Causa: a linha que a ETAPA 1.7 acrescentou ao bloco de import de `push.js`. | **Deriva de âncora**: toda edição que acrescenta linha empurra as referências `arquivo:linha` que a documentação mantém — e só as de env var têm guarda executável. | Âncora corrigida para `:66`; `check-env-params` → `OK — toda âncora aponta para a leitura`. Varredura própria depois: **863** âncoras de `docs/` para os 5 arquivos tocados, e nenhuma outra em doc vivo ficou apontando para linha errada. |
| F16 | 8 | Info | Duas âncoras deslocadas pelas edições desta entrega (`srv/lib/errors.js:202` e `:608`) vivem em `docs/work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/` — o **anexo de uma revisão arquivada**, que registra o que foi medido em 2026-09-11. (As outras 22 suspeitas do anexo já apontavam para linha vazia no `HEAD` — deriva anterior a esta entrega.) | Nenhum: nenhuma guarda as cobre, e `lint:docs` segue verde. | **Não reancoradas, de propósito**: reescrever o anexo para satisfazer a árvore de hoje faria o registro alegar que mediu hoje — é a mesma razão pela qual `check-prompt-validacoes` exclui `docs/work/done/`. |
| F17 | 5, 6 | Info | Dois comentários que escrevi citavam literais (`` `Backend.list(` ``, `` `PISO_CASOS` ``) que **inflavam** as contagens `grep -c` declaradas no PROMPT (3 em vez de 2; 4 em vez de 3). | A triagem `check-prompt-validacoes --prompt` da ETAPA 10 reprovaria, e mudar o número declarado para caber no que eu escrevi seria auto-aprovação. | Comentários reescritos para dizer a mesma coisa sem o literal; os números declarados no PROMPT ficaram **intactos**. |
| F18 | 8 | Baixa | O comando do **elo 4** prescrevia `{"destinationName": "INS-recusa-instante", "connectorType": "S4_EVENTS", …}` na criação da fonte de sondagem, e o serviço recusou: `field_invalid_value` — `Accepted values: vazio em fonte push` (XOR de regime, `srv/service.js:741`; a destination é o ponteiro do PULL). | O elo 4 não rodaria como escrito. | Roteiro corrigido: fonte push nasce só com `connectorType` + `enabled`. **O PROMPT estava errado e o produto certo** — nenhuma linha de produto mudou por isso. O 4b também deixou de tentar renomear (mesmo motivo). |
| F19 | 8 | Info | O elo 2 apareceu já no **primeiro** tick de política depois do deploy (19:30:47Z, ~10 min após o restart do worker): `[watchdog] tenant=90ea880a-… fator=4 — janela de silêncio usa a cadência efetiva (scanEveryMinutes × 4)`. O risco R2 do PLAN (cache do fator vazio no 1º tick) **não se materializou**. | Nenhum — o `credit-watch` correu antes do vigia. | Registrado. As linhas de síntese do mesmo tick mostram a multiplicação aplicada: `silencio=[07:30 → 19:30]` = **12 h** para as fontes de 60 min (3 × 60 × 4) e `[03:30 → 19:30]` = **16 h** para a de 80 min (3 × 80 × 4). Antes da mudança seriam 3 h e 4 h. |
| F20 | 8 | Info | Elo 3 relido **depois** do tick, por fonte: 7 sintéticos de silêncio, **todos** de fontes com cadeia quebrada; `Central_Audit_Log_Service` (saudável, cad 15 min, degradada ×4) com **0**. | Confirma F3: a contagem global nunca seria 0, e a leitura por fonte é a que mede o que a entrega promete. | É a prova de campo da ETAPA 2: a fonte cuja varredura o próprio produto espaçou não foi dada por muda, e as genuinamente quebradas continuaram alarmando. |
| F21 | 8 | Baixa | A fonte de sondagem do elo 4 (`15dfc505-d420-41dc-8468-73c3ea95db03`, push `S4_EVENTS`, sem destination) e o 1 evento de teste que ela ingeriu ficam no tenant do DEV, desabilitados. | Resíduo de sondagem no ambiente de desenvolvimento; não afeta nenhuma medição (fonte desabilitada não é varrida nem vigiada). | Desabilitada no mesmo ato (HTTP 200). Remoção definitiva é ato do operador pela tela — ver DT nova na ETAPA 11. |
| F22 | 9 | **Alta** | *(classe 1 — regressão introduzida pelo conserto)* O fator de degradação entrou no `winMs`, que é a **grade de identidade** do sintético (`slotStartMs` → `nativeEventId`). O `credit-watch` publicando 1→4 entre dois ticks move a grade e o **mesmo silêncio contínuo alarma de novo** — a UNIQUE não absorve o que já não é a mesma chave. Quebra o invariante M4 que o próprio arquivo declara. Medido por sonda sobre o modelo real. | O cliente recebe a mesma notícia duas vezes a cada transição de crédito; `TC-WDG-2` não pega porque fixa o fator. | **CORRIGIDO**: `windowFor` separa as duas — grade de identidade só da cadência **configurada**, janela de medição com a **efetiva**. Caso novo `TC-INS-12` (dois ticks, fator 1→4, mesmo silêncio ⇒ 1 alarme e mesmo `nativeEventId`) e mutação `M-INS-9`, que reproduz o defeito: `FAIL … 2 sintéticos para o mesmo silêncio — a grade de identidade se moveu`. |
| F23 | 9 | **Média** | *(classe 1)* O fator era aplicado a **toda** fonte `enabled`, inclusive as de regime **push** — cuja entrega a degradação por crédito não espaça (quem entrega é o broker). Alargava em 4× o prazo para detectar webhook quebrado. | Detecção de entrega push quebrada atrasada justamente quando o tenant está sob pressão. | **CORRIGIDO**: o `SELECT` passou a trazer `destinationName` e o fator vale só para pull (`fatorDaFonte = source.destinationName ? fator : 1`). Caso `TC-INS-13` + mutação `M-INS-10`. |
| F24 | 9 | Baixa | *(classe 1)* A leitura do fator ficava **fora** do try por fonte, ao contrário de `classify`: um `degradeFactorFor` que lançasse derrubaria o tick inteiro do tenant, deixando **toda** fonte sem vigia. | Uma política inteira caindo por um colaborador injetado. | **CORRIGIDO**: leitura em try próprio com fallback 1, na mesma doutrina fail-open de `credit.js` ("incerteza ⇒ fator 1"). |
| F25 | 9 | **Média** | *(classe 2 — mutação vazia)* Quatro das oito mutações, **como a tabela as redigia**, não derrubavam o caso: `M-INS-7` sozinha é código morto (com a bancada íntegra `5 < 5` é falso); `M-INS-2` redigida como "remover `Math.max(1, …)`" deixa `* (Number(fator)\|\|1)` e segue verde; `M-INS-3` com o `LOG.error` intacto acima segue verde; `M-INS-4` derruba `TC-INS-7` pela **exceção crua**, antes de qualquer asserção do caso rodar. | A tabela que o leitor consulta prescreveria passos que não provam nada — exatamente a classe de defeito que esta entrega existe para fechar. | **CORRIGIDO**: os quatro textos reescritos para o que de fato discrimina (as execuções sempre usaram a forma correta); `M-INS-7` passa a declarar a forma **composta** com veredito invertido; `M-INS-4` troca `cached:true`→`false` e agora cai na asserção do mecanismo (`o perdedor da UNIQUE tem de devolver cached:true`); `M-INS-4b` fica registrada como controle. |
| F26 | 9 | Info | *(classe 3 — vazamento entre casos)* **Limpo.** A lente injetou falha em `node:assert` no meio de `TC-INS-7`, `TC-INS-6`, `TC-INS-8` e `TC-INS-4` (uma por vez): em todas o caso alvo ficou `FAIL` e **todos** os seguintes continuaram `ok`. Nenhum herdou gancho de `db.prepend`, coletor de `cds.log`, `respostaPlan`/`respostaChat` nem fonte/evento do watchdog. O `check()` das três suítes é try/catch/await puro, sem `Promise.race`, então asserção que falha nunca abandona o corpo antes do `finally`. | — | Nada a corrigir. |
| F27 | 9 | **Média** | *(classe 4 — texto que passou a mentir)* Dez trechos, **dois deles escritos por esta entrega**: (a) o jsdoc de `instanteOu422` e o título de `TC-INS-2` afirmavam que instante ilegível "virava época por `Invalid Date`, em silêncio" — **falso**, medido: `new Date('ontem').toISOString()` lança `RangeError`; (b) o comentário de `RECEPTORES` prometia cadeado de **mão dupla** e só um sentido existe; (c) `new-app-guide.md` generalizava o piso para "cada runner" quando são 2 de 14; (d) a doc do contrato de erro afirmava o **código** no `lastError`, e a fila grava `error.message`; (e) "RFC 3339" onde o código faz `new Date`; (f) a §9 dizia que as duas janelas têm o mesmo tamanho, que deixou de valer; (g) `WATCHDOG_SILENCE_CYCLES` sem o fator; (h) "na mesma proporção" ignorando que o piso não escala; (i) o sumário do self-test contava 3 casos cuja asserção é **não** acusar; (j) `VERBOS_PAGINADOS` dita "a MESMA lista" com `readAll` fora. | Comentário que descreve o comportamento antigo ensina o errado — é pior que comentário nenhum. | **TODOS CORRIGIDOS**, cada um pelo que foi medido. O ganho real do (a) é **tipar** o erro (RangeError cru → 422 com o conector), e é isso que o texto diz agora. |
| F28 | 9 | Info | *(classe 5 — EOL e encoding)* **Limpo.** Os 25 arquivos tocados nos dois repositórios: **zero** com EOL misto, zero `\r` órfão, zero BOM, zero mojibake (as 116 ocorrências de `Ã` são português legítimo). 24 dos 25 preservaram a convenção que já tinham; `docs/INDEX.md` foi convertido CRLF→LF pelo `gen:index`, é inofensivo (o blob do git é LF nos dois casos) e anterior à janela de execução. O fixture JSON: 16 adições / 0 remoções e round-trip byte a byte (56443 = 56443). | — | Nada a corrigir. |
| F29 | 9 | **Alta** | *(classe 6 — registries)* **BLOQUEADOR da ETAPA 11.** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` tem **dois conflitos de merge não resolvidos** commitados no `HEAD` (`6a12882`), nas linhas 65-91 e 828-883, vindos do merge `10a85f2`; `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` tem mais dois (81-90, 1397-1431). O arquivo declara ao mesmo tempo **`Total: 61 DTs ativas`** (:66) e **`Total: 70 DTs ativas`** (:81), e `DT-CTX-SCAN-CADENCIA-OBSERVADA-01` — uma das seis a fechar — vive **dentro** de um dos blocos. | A ETAPA 11 exige remover 5 DTs, reescrever 1 e **recontar** para que "as três contagens fechem entre si". Com duas contagens contraditórias e marcadores no meio, recontar é impossível e qualquer edição minha assaria o conflito mais fundo. | **PARADA** (§10.2: premissa caída / ambiguidade sem caminho conservador). Não é resíduo desta entrega e a resolução escolhe entre dois textos de autores diferentes — decisão do operador. Ver o handoff no relatório final. |
| F30 | 8 (2ª volta) | **Alta** | **O risco R2 do PLAN materializou em produção, e é pior do que o PLAN previu.** O tick do vigia às 21:19:48Z mediu janelas de **3 h e 4 h** (`silencio=[18:19 → 21:19]`) onde às 19:30 media 12 h e 16 h — leu **fator 1** com o tenant ainda `EXHAUSTED` (`balance=-389`, `credit-watch` registrando `fator 4` no mesmo log). Consequência medida: `Central_Audit_Log_Service` — **saudável**, cadência 15 min — ganhou achado sintético de silêncio (janela de 45 min contra varredura praticada a cada 60), e as 7 fontes quebradas alarmaram **de novo** (1 → 2 cada). | É o falso alarme que a entrega existe para eliminar, entrando por outra porta. O PLAN previa "um alarme como o de hoje, **uma vez**" e concluía "não é regressão"; o que se mediu é o fator **oscilando** entre ticks, com fonte saudável caindo junto. | **MITIGADO, com a causa raiz NÃO determinada** — e a distinção importa. Medido: `policyTick` itera na ordem de registro (`srv/worker/loop.js:287`) e `silence-watchdog` vinha **antes** de `credit-watch`, então o vigia sempre lia cache escrito num tick ANTERIOR; e `credit.watch` apaga o cache em plataforma indisponível ou em qualquer exceção (`srv/lib/credit.js:336-337,348`), de modo que uma falha transitória num tick envenena o tick seguinte. **O que NÃO se provou:** qual dos dois caminhos produziu a leitura de fator 1 às 21:19 — o 1º tick depois de **cada** um dos dois boots aplicou fator 4, o que enfraquece a hipótese do restart. A correção aplicada (registrar `credit-watch` **antes** do vigia, a mitigação que o próprio PLAN nomeou em R2) é boa nos dois casos: o vigia passa a ler cache escrito **no mesmo tick**, sem depender de tick anterior. Guarda `TC-INS-15` (compara índices em `policies.all()`) + mutação `M-INS-11`: `FAIL … credit-watch (7) tem de rodar ANTES do silence-watchdog (1)`. O resíduo fica em `DT-CTX-VIGIA-FATOR-OSCILANTE-01`. |
| F31 | 8 (2ª volta) | Info | A duplicação de alarme nas fontes quebradas (1 → 2) observada no mesmo tick é a assinatura exata do defeito da **grade de identidade** (F22), acontecendo na versão que estava no ar antes da correção da ETAPA 9. | Confirma no vivo o que a sonda da revisão mediu em bancada. | Já corrigido por F22 e re-deployado; a partir daqui a oscilação do fator não move mais a grade, então o mesmo silêncio não gera alarme novo. |
| F5 | 0 | Info | `TodoWrite` não está disponível nesta sessão (a busca de ferramentas não o encontra), e a FASE 2 da skill `/run-prompt` o exige. | Nenhum no produto; o rastreamento das 12 ETAPAs ficou no corpo das mensagens. | Contrato mantido: etapa só fecha com o bloco `Validação da ETAPA N` verde, reportado verbatim. |

### Dívida Técnica

> Estas DTs **ainda não foram levadas aos registries**: a ETAPA 11 está bloqueada pelo F29 (conflitos de merge commitados em `docs/debt/`). Elas nascem aqui, completas, e entram nos dois registries no mesmo ato assim que o operador resolver o conflito.

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| `DT-CTX-REGISTRIES-CONFLITO-MERGE-01` | 9 | `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` (linhas 65-91 e 828-883) e `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` (81-90, 1397-1431) têm marcadores `<<<<<<< HEAD` / `>>>>>>> 10a85f2` **commitados**, e a CONSOLIDADA declara duas contagens contraditórias (`61` e `70` DTs ativas) e dois `§29` com significados diferentes. **Gatilho:** resolver é pré-requisito de qualquer sincronização de registries — desta entrega e das próximas. | **Alta** | Veio do merge `10a85f2` (anterior a esta entrega). Escolher entre os dois lados é decidir qual texto de qual autor vale: é do operador, não do executor. |
| `DT-CTX-INGESTAO-REGISTRO-ENVENENADO-01` | 9 | Com a recusa por instante, `deps.normalize` fica **fora** do try por registro em `srv/connectors/scan.js:213` (pull) e `srv/connectors/ingest.js:86` (executor push): UM registro sem instante legível aborta a página/lote inteiro, os registros bons da mesma passada são perdidos no rollback do worker, o `scanWatermarkTo` não avança e o `recovery` re-enfileira para sempre — batendo na API do cliente e ainda alarmando a fonte como muda. Provado por sonda sobre o modelo real na revisão adversarial. **Gatilho:** qualquer produtor real emitir registro sem instante; ou a decisão de produto sobre o regime (descartar com contador `skippedNoTime` × falhar o lote). | **Alta** | O risco é latente hoje (P2: 3800 eventos do DEV, zero na época) e decidir entre "descartar o envenenado e seguir" × "falhar tudo" é decisão de produto que o PLAN não tomou. A recusa em si é a decidida; o **raio de alcance** dela não foi. |
| `DT-CTX-VIGIA-FATOR-OSCILANTE-01` | 9, 8 (2ª volta) | O vigia lê o fator **vigente no instante da varredura**, não a cadência que o `scheduleNext` praticou. Toda vez que o fator cai de 4 para 1 sem que a cadência praticada tenha voltado, a janela encolhe e a fonte fica "calada" por um adiamento que o próprio produto fez. **Medido no DEV em 2026-09-21** (F30): com o tenant `EXHAUSTED` o tempo todo, o vigia aplicou fator 4 às 19:30 e fator 1 às 21:19, e a fonte saudável alarmou. **Três gatilhos possíveis, nenhum isolado como a causa daquele tick:** (a) **plataforma indisponível ou exceção** no `credit-watch` — `srv/lib/credit.js:336-337,348` faz `statusCache.delete` por fail-open, envenenando o tick seguinte; (b) **restart do worker** — o `statusCache` é em processo e zera (enfraquecida: o 1º tick depois dos dois boots aplicou fator 4); (c) **recarga de crédito** — o fator volta a 1 na hora e o próximo SCAN segue agendado na cadência degradada. A reordenação das políticas (F30) tira a dependência de tick anterior, mas nenhum dos três fica coberto por caso. `TC-INS-4/5` fixam o fator por injeção e não cobrem transição. **Gatilho para fechar:** um caso que rode dois sweeps com o fator caindo entre eles e afirme que a fonte cuja varredura está agendada à frente não alarma; e instrumentar o `credit-watch` para registrar quando apaga o cache e por quê (hoje ele só loga o caminho feliz). | **Alta** (subiu de Média: deixou de ser hipótese — foi observado em produção com fonte saudável alarmando) | A correção conhecida é derivar a janela do `scheduledAt` do próximo SCAN da fonte — exatamente a alternativa que o PLAN §3.3 rejeitou de propósito ("cria uma segunda definição de cadência e uma leitura a mais por fonte por ciclo"). Reabrir essa decisão é do operador; o que esta entrega fez foi eliminar o gatilho mais frequente (a) e provar o resíduo. |
| `DT-CTX-INSTANTE-IMPLAUSIVEL-01` | 9 | `instanteOu422` (e a gêmea em `validateCloudEvent`) exige instante **legível**, não plausível: `new Date(1718000000)` — epoch em **segundos** — é válido e vira `1970-01-20T21:13:20.000Z` (medido). Um produtor que mande número em segundos põe evento na época sem nenhum `new Date(0)` no arquivo para o grep achar. **Gatilho:** aparecer `occurredAt` anterior a 2000 no DEV, ou entrar conector cujo instante seja numérico. | Baixa | Nenhum dos três produtores manda número (ISO no Audit Log e no CF, RFC 3339 no CloudEvents), e exigir plausibilidade é **regra nova**, não a decidida no PLAN. |
| `DT-CTX-PAGING-CADEADO-MEIA-VOLTA-01` | 9 | O cadeado do self-test de `check-paging-callsites.js` prende só `RECEPTORES → RE_VERBO`. Acrescentar alternativa ao regex sem pôr na lista passa verde, e a contagem "N receptor(es) vigiado(s)" passa a mentir. Junto: `readAll` está no regex e **não** em `VERBOS_PAGINADOS`, então um app cujo módulo de dados exporte só `readAll` não é reconhecido como porta e cai na remediação genérica. **Gatilho:** próximo receptor novo, ou o fecho da DT irmã `DT-CTX-PORTA-CONTRATO-DIVERGENTE-01`. | Baixa | Fechar exige derivar uma das duas visões da outra (ou montar o `RE_VERBO` a partir da lista) — redesenho da guarda, e mexer em `VERBOS_PAGINADOS` muda reconhecimento de porta e remediação, fora do escopo do PLAN (P5). |
| `DT-CTX-MARCADOR-CHECKDEST-SEM-PROVA-01` | 9 | O marcador `checkSourceDestination: defeito não tratado, relançado` (`srv/service.js`) não tem caso que o defenda: `TC-INS-6` itera só `['listSourceCandidates']` porque a outra action recusa antes da lib sem o contexto de tenant completo (`destination_tenant_context_required`). Apagar a linha não deixa nenhuma suíte vermelha (medido). **Gatilho:** montar na suíte o contexto que a action exige. | Baixa | A DT irmã fecha para o caminho provado; declarar o que **não** ficou provado é o que impede a próxima onda de herdar a ilusão de cobertura. |
| `DT-CTX-FIXTURE-TIME-FABRICADO-01` | 9 | Os 16 `time` acrescentados a `test/fixtures/auditlog-payloads-referencia.json` são uma rampa de um em um minuto (`20:10` … `20:25`), mas o `_comentario` do arquivo declara os payloads como recorte REAL e manda que cópia adaptada "nomeie o caso-irmão e o campo trocado" — nenhum `origem` foi atualizado. O caso `-severe` deveria repetir o `time` do irmão que seu `origem` declara. **Gatilho:** próxima frente que tocar o corpus. | Baixa | O teste afirma **presença**, nunca valor (PLAN R5), então nada mede errado hoje; o que falta é a marca de procedência que a convenção do próprio arquivo pede. |
| `DT-CTX-SONDA-INS-RESIDUO-01` | 8 | A fonte push de sondagem do elo 4 (`15dfc505-d420-41dc-8468-73c3ea95db03`) e o 1 evento de teste que ela ingeriu ficam no tenant do DEV, **desabilitados**. **Gatilho:** apagar pela tela do `ctx-sources`. | Baixa | Fonte desabilitada não é varrida nem vigiada; não contamina medição. Remoção é ato do operador pela tela. |
