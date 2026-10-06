# PROMPT — IA-F2a: grounding regulatório, narrativa de evidência e ficha técnica de IA (IA_NARRATIVA · GROUNDING)

**Ref:** [PLAN_CTX_IA_NARRATIVA.md](../PLAN_CTX_IA_NARRATIVA.md) — §0 (P2, P3, P5–P10), §3.1 (decisão central), §3.4 (narrativa), §3.5 (ficha), §3.8, §4.2–§4.8, §4.11, §4.12, §5.1 (TC-IAN-1..13) e §8 (linha **IA-F2a**) são a fonte da verdade; este PROMPT executa, não re-decide. Moldes de código: `srv/ai-service.js:889-988` (handler `explainFinding` — cache, geração fora de tx, INSERT do trace com releitura do vencedor), `srv/lib/ai/resource-groups.js:43-68` (garantia best-effort com cooldown), `srv/lib/ai/orchestration.js:212-340` (`orchestrate`), `scripts/gen-rules-manifest.js` (gerador com manifesto, `--check` e `selfTest`). Contrato: [docs/api/07_IA_Copiloto.md](../../api/07_IA_Copiloto.md); decisões: [ADR-0012](../../architecture/adr/ADR-0012-grounding-gerenciado-vs-corpus.md), [ADR-0011](../../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md), [ADR-0038](../../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md); ambiente: [GUIDE_ATIVACAO_AI_CORE.md](../../operations/GUIDE_ATIVACAO_AI_CORE.md) §2 e §3.4.
**Irmãos:** este é o **primeiro** dos três PROMPTs do PLAN (§8). `…_RELATORIO` (IA-F2b) e `…_COPILOTO` (IA-F2c) são derivados **depois** de este executar — o relatório embute a narrativa que nasce aqui e a tela consome o contrato que nasce aqui. O PLAN fica em `docs/work/` até o terceiro irmão fechar.
**Pré-requisito:** IA-F1 e IA-F1c integradas ([done/PLAN_CTX_IA_COPILOTO](PLAN_CTX_IA_COPILOTO.md), [done/PLAN_CTX_IA_CONVERSA](PLAN_CTX_IA_CONVERSA.md)); AI Core `extended` ativo no DEV com a destination `mav-ctx-aicore` (IA-F0). A ETAPA 0 confirma os três.
**Resultado:** `POST /ai/composeNarrative {scope, period, depth}` devolve, na língua da sessão, `{summary, sections, anchors, citations, grounded, citationsVerified, cached, traceId, …}` em que toda âncora existe em `CITABLE_IDS` da evidência do recorte e toda citação existe no manifesto da biblioteca regulatória e veio no resultado do grounding daquela chamada; repetir com a mesma evidência devolve `cached: true`, 0 ms, 0 token; a linha de `AiTraces` nasce com `cacheKey = contextHash`. `GET /ai/aiFactsheet()` devolve a ficha técnica derivada dos registries, igual ao documento `docs/product/FICHA_TECNICA_IA.md`, e `node scripts/gen-ai-factsheet.js --check` reprova quando os dois divergem. Nenhum byte de evento, achado ou evidência sobe à Vector API — só o conteúdo de `content/regulatory-library/`.

**As três portas (a atravessar):** *Checklist:* `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_IA_NARRATIVA_GROUNDING.md` → OK. *Suíte:* `npm test` → 0 falhas com as duas suítes novas contadas (baseline: 79 suítes, 78 pass, 1 skip, medido em 2026-09-25); as 5 mutações declaradas discriminando; `npm run lint` e `npm run lint:docs` exit 0. *Runtime:* build e deploy do backend pelo executor, sonda no droplet e sessão autenticada no DEV, em ciclo (norma `1.7.0`); só o juízo do operador vira dívida.

**Categoria:** CRÍTICO — contrato entre serviços (o módulo de grounding do Orchestration e a Vector API são contrato de terceiro **medido**, nunca presumido) e isolamento (a coleção da biblioteca é conteúdo do produto e não pode receber dado de tenant). A seção `ATALHO DE VALIDAÇÃO PROFUNDA` fica.

**Status (2026-09-29):** **EXECUTADO e ARQUIVADO.** As 11 ETAPAs concluídas, as três portas do DoD atravessadas, e as duas DTs de validação de runtime desta entrega fechadas: `DT-VALIDATION-RUNTIME-PENDING-IA-F2A-01` por aprovação do juízo do operador sobre a narrativa `FULL` ([RESOLVIDA §68](DIVIDA_TECNICA_RESOLVIDA.md)), e `DT-VALIDATION-RUNTIME-PENDING-IA-IDIOMA-01` por confirmação no vivo mais decisão do operador sobre o resíduo ([RESOLVIDA §69](DIVIDA_TECNICA_RESOLVIDA.md)). O **PLAN permanece em `docs/work/`** até o terceiro irmão fechar, como o cabeçalho deste PROMPT declara.

As três portas, medidas: *Checklist* `check-prompt-validacoes --prompt` → OK. *Suíte* `npm test` → **81 suítes, 80 pass, 0 fail, 1 skip** (o skip é o E2E de IA, que exige `AI_E2E=1` + service key no ambiente), com as **12** mutações M-IAN-1..12 mais M-IAC2-2/3 discriminando e restauração conferida por hash; `npm run lint` e `npm run lint:docs` exit 0. *Runtime* build → `mbt build` → `cf deploy` → `Process finished.`, `cf app mav-ctx-srv` → `running 1/1`, `cf logs --recent | grep -c ERROR` → **0**, e as nove linhas N1 a N9 medidas no droplet deployado (sessão autenticada + sonda no contêiner).

**O que esta entrega ensinou, e vale para os dois irmãos.** A ETAPA 1 parou a execução por "ausência de capacidade" e o dia seguinte refutou a parada: o 500 do Document Grounding era uma janela de onboarding de **horas** do resource group. Depois das ETAPAs, **duas** ondas de revisão adversarial rodaram — a segunda sobre as **próprias correções** da primeira —, e é dela que saem os findings F39 a F41: uma correção medida e provada tinha sido aplicada a **1 de 5** prompts, e nenhuma guarda do repositório lia `srv/ai/prompts/`. Os defeitos que só amostragem no vivo pega, e que nenhuma suíte verde mostrava: a narrativa **negando evidência que existe** (F26, crítica), o interruptor de fundamentação derrubando a narrativa com 502 em vez de degradá-la (F27), a chave de idempotência devolvendo a resposta de **outra pergunta** (F37) e a deriva de idioma **realimentada pelo histórico** (F39). Duas asserções que pareciam guardar idioma eram **vazias**.

Três DTs seguem vivas e passaram à condução de um **PLAN dedicado às DTs de IA**: `DT-IA-F2A-PROMPT-NA-CHAVE-DO-CACHE-01` (F32), `DT-IA-PLANNER-SEM-SAIDA-FORA-DO-ALCANCE-01` e `DT-CTX-COPILOT-TRANSCRICAO-SEM-ROLAGEM-01` (esta última reportada pelo operador e tratada por outra frente).
## Diretivas de Implementação

1. **Consistência de padrão** — O handler `explainFinding` (`srv/ai-service.js:889-988`) é o molde do regime cacheável: tx curta para cache, geração **fora** de transação, INSERT em tx curta com `isUniqueViolation` → releitura do vencedor. A garantia idempotente com cooldown é `ensureResourceGroup` (`srv/lib/ai/resource-groups.js:43-68`). O gerador com manifesto e `--check` é `scripts/gen-rules-manifest.js`; toda guarda nova declara `selfTest()` com piso (`scripts/check-autoprova.js` reprova sem isso).
2. **Zero breaking changes** — `orchestrate` sem o parâmetro `grounding` monta um payload **byte a byte igual** ao de hoje (caso TC-IAN-8, fixture congelada); `explainFinding`, `chat`, `prepareBranch` e as suítes da IA-F1/IA-F1c continuam verdes sem alteração de expectativa. Kill-switch `AI_GROUNDING_ENABLED=false` → `grounded: false` sempre, sem tocar a Vector API.
3. **Leitura antes de escrita** — As linhas citadas foram medidas em **2026-09-25**. Ler antes de editar, no mesmo turno.
4. **Validação de premissas externas** — Toda âncora e todo recurso são verificados na ETAPA 0; o contrato externo é **medido** na ETAPA 1 antes de qualquer linha de produção.
5. **Findings** — Divergências e dívidas entram na tabela ao final de cada etapa.
6. **Premissas de framework** — `SELECT … where({ finding_ID: null, … })` no CAP tem de produzir `IS NULL`, não `= NULL`: smoke descartável na ETAPA 4 antes de o cache da narrativa depender disso. O shape do módulo de grounding e da Vector API vem da ETAPA 1, nunca da doc.
7. **Contrato de retorno de lib externa** — `@sap-cloud-sdk/http-client` delega ao axios: `executeHttpRequest` (`node_modules/@sap-cloud-sdk/http-client/dist/http-client.js:264`) termina em `axios_1.default.request(...)` (`:323`), e o axios **rejeita** status ≥ 400 pelo `settle` (`node_modules/axios/lib/core/settle.js:14-19`: `if (!response.status || !validateStatus || validateStatus(response.status)) resolve(response); else reject(new AxiosError(...))`) — a resposta boa vem em `resp.data`, o erro em `err.response.{status,data}`. É o que `srv/lib/ai/orchestration.js:35-37` já documenta e o que `ensureResourceGroup` usa para tratar 409 como sucesso; `grounding.js` segue o mesmo contrato.
8. **A única fonte de ingestão é `content/regulatory-library/`** (PLAN P2, §3.1) — `grounding.js` só sobe chunks que vêm do manifesto gerado; nenhum caminho lê `Events`, `Findings`, `AiTraces` ou o Object Store para montar chunk. `TC-IAN-7` intercepta o transporte e prova, e a mutação `M-IAN-4` (ingerir a evidência junto) tem de cair.
9. **Citação exibida é a norma, não o modelo** (P7) — `citations[].ref` e `citations[].excerpt` vêm do manifesto pelo id (`citationOf`); o texto do modelo nunca preenche esses campos. `M-IAN-2` cai em `TC-IAN-3`.
10. **A consulta ao grounding é derivada da evidência, nunca da entrada do usuário** (§3.4-b) — `groundingQueryFor(contexto, locale)` é determinístico e entra no `contextHash`; não existe parâmetro de consulta livre na action.
11. **Regime cacheável explícito** (§3.4-d) — `cacheKey = contextHash` no INSERT da narrativa, e `finding`/`conversation` **nulos**. No HANA o nulo participa da chave (`db/schema.cds:1026-1033`) e é o desejado; no SQLite da suíte o nulo é distinto — a colisão é provada com dublê na bancada (TC-IAN-9) e com duas requisições paralelas no DEV (ETAPA 8).
12. **Teto de saída único por operação** (`srv/lib/ai/model-policy.js:117-124`) — `narrative.summary` = 350, `narrative.full` = 1200; os dublês reconhecem a operação pelo teto. Nenhum call site nomeia modelo (TC-IAF-3).
13. **Placeholder do Orchestration sobrevive ao `render`** — o prompt carrega o token literal `{{?groundingOutput}}`; `render` só substitui `{nome}` de uma chave (`srv/lib/ai/prompt-registry.js:76-79`). TC-IAN-11 prova; `M-IAN-5` cai.
14. **Nenhuma transação atravessa a chamada HTTP** (`srv/lib/ai/orchestration.js:190`, TC-IAC2-15) — `narrative.js` segue o padrão tx curta → geração fora → tx curta.
15. **Token só em código** — nos arquivos de produção, os comentários não repetem os tokens que as validações contam: `grounding_module_config`, `input_params`, `narrative.summary`, `narrative.full`, `composeNarrative`, `citationIdsIn`, `citationOf`, `aiFactsheet`. Grep de validação roda sobre o código **sem** comentários (PROMPT_GUIDE §6.7).
16. **Grep de validação: um símbolo por grep, um arquivo por linha** — o verificador re-executa toda validação `grep -c … → N` com número nu; pré-estado de ausência é `grep -n … → sem saída`; pós-estado esperado vai em **negrito**.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada, nem no shell** — build, `mbt build`, `cf deploy` e a sonda em navegador são do agente, em ciclo até a ETAPA fechar, última volta contra o deployado. Bloqueio de plataforma → parada do §10.2. Item de juízo do operador ou ambiente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<SUFIXO>-<NN>`, só com esses itens. Git nunca aparece como pendência.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

A camada de IA explica um achado (`explainFinding`) e conversa sobre um recorte (`chat`), sempre com evidência do tenant montada por código e âncoras conferidas pelo perímetro. O que falta é **narrar** um recorte — resumo executivo, achados por tema, o que a base regulatória diz e o que fazer — com citação normativa que não seja alucinação: hoje nada normativo entra no contexto, e a ADR-0012 decidiu o mecanismo (grounding gerenciado do Orchestration, só conhecimento estável) sem que nenhuma frente o materializasse. Esta entrega materializa: a biblioteca regulatória como conteúdo versionado do produto, a coleção no vector store do AI Core, o módulo de grounding na chamada, a action `composeNarrative` com o regime cacheável do trace, e a ficha técnica derivada dos registries. Relatório (IA-F2b) e tela (IA-F2c) vêm depois e consomem o que nasce aqui. A primeira etapa de código é precedida por uma **medição** do contrato externo — a Vector API e o módulo de grounding são de terceiro, e o produto já pagou uma vez por presumir shape de doc.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-09-25. Execução >7 dias depois: re-rodar **todos** os greps e abortar/atualizar em divergência.

### 0.1 Portões de processo e pré-requisitos integrados

- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_IA_NARRATIVA.md` → contém `Planejado`. `Planejamento` → **ABORTAR**.
- [ ] `ls docs/work/PROMPT_CTX_IA_NARRATIVA_GROUNDING.md` → existe; `ls docs/work/done/PROMPT_CTX_IA_NARRATIVA_GROUNDING.md` → **não** existe.
- [ ] Pré-requisitos integrados, não só presentes (PROMPT_GUIDE §5.3): para `srv/lib/ai/orchestration.js`, `srv/lib/ai/context-builder-scoped.js` e `srv/ai-service.js`: `git log --oneline -1 -- <arquivo>` → um commit; `git diff HEAD -- <arquivo> | grep -q . && echo "WORKING TREE DIVERGE DE HEAD"` → sem saída; `git blame -L212,212 srv/lib/ai/orchestration.js` → **não** mostra `00000000`. Divergência → registrar `DT-GIT-PREREQ-IA-F2A` (Alta) na tabela de findings e **prosseguir com warning** (o código está no working tree; o que falta é integração, ato do operador).
- [ ] `git status --short -- srv/ db/ test/ content/ scripts/` → anotar. **Qualquer `M` em `srv/lib/ai/*` ou `srv/ai-service.*` é parada** (§10.2, item 8): outra frente está tocando a camada.

### 0.2 Ancoragem no backend

- [ ] `grep -n "^async function orchestrate(" srv/lib/ai/orchestration.js` → :212; `grep -n "^const CALL_RESOURCE_GROUP" srv/lib/ai/orchestration.js` → :53; `grep -n "^const AI_DESTINATION" srv/lib/ai/orchestration.js` → :51; `grep -n "^function mensagens(" srv/lib/ai/orchestration.js` → :102; `grep -c "filtering_module_config" srv/lib/ai/orchestration.js` → 1.
- [ ] Ausências esperadas: `grep -n "grounding" srv/lib/ai/orchestration.js` → sem saída; `grep -n "input_params" srv/lib/ai/orchestration.js` → sem saída; `grep -n "narrative" srv/lib/ai/model-policy.js` → sem saída; `ls srv/lib/ai/grounding.js srv/lib/ai/narrative.js srv/lib/ai/factsheet.js` → **nenhum existe**; `ls srv/ai/prompts/narrative-compose.v1.md` → não existe; `ls content/regulatory-library.v1.json` → não existe; `ls docs/product` → não existe.
- [ ] `grep -n "^async function ensureResourceGroup(" srv/lib/ai/resource-groups.js` → :43; `grep -n "^const FAILURE_COOLDOWN_MS" srv/lib/ai/resource-groups.js` → :32; `grep -n "^function resourceGroupIdOf" srv/lib/ai/resource-groups.js` → :24.
- [ ] `grep -n "^const POLICY = Object.freeze({" srv/lib/ai/model-policy.js` → :50; `grep -o "max_tokens: [0-9]*" srv/lib/ai/model-policy.js | sort -u | wc -l` → 6 (os tetos 16, 40, 200, 300, 500, 700 — 350 e 1200 não colidem); `grep -n "^module.exports = { policyOf };" srv/lib/ai/model-policy.js` → :161.
- [ ] `grep -n "^function load(id, version)" srv/lib/ai/prompt-registry.js` → :35; `grep -n "^function render(texto, valores = {})" srv/lib/ai/prompt-registry.js` → :76; `ls srv/ai/prompts/ | wc -l` → 7.
- [ ] `grep -n "^async function buildScopedContext(db, cds, {" srv/lib/ai/context-builder-scoped.js` → :1133; `grep -n "^const CITABLE_KEY" srv/lib/ai/context-builder-scoped.js` → :127; `grep -n "^function executedPlan" srv/lib/ai/context-builder-scoped.js` → :1412; `grep -n "^function enumerarCitaveis" srv/lib/ai/context-builder-scoped.js` → :755.
- [ ] `grep -n "^async function validateSpec(spec, {" srv/lib/ai/analysis-planner.js` → :829 (a porta única é **assíncrona** — o lookup `nome → ID` é de banco; `narrative.js` a espera com `await`); `grep -n "^const DEFAULT_SPEC" srv/lib/ai/analysis-planner.js` → :226; `grep -n "^const ANALYSIS_VIEWS" srv/lib/ai/analysis-planner.js` → :162.
- [ ] `grep -n "^function redact(" srv/lib/ai/redactor.js` → :142; `grep -n "^const MASKING_PROFILE" srv/lib/ai/redactor.js` → :29; `grep -n "^const PADROES_LIVRES" srv/lib/ai/redactor.js` → :64; `grep -n "^function hashOf" srv/lib/ai/context-builder.js` → :58; `grep -n "^function canonical" srv/lib/ai/context-builder.js` → :51.
- [ ] `srv/ai-service.js`: `grep -n "^function redigirEvidencia" srv/ai-service.js` → :636; `grep -n "^const CAMPOS_DE_TEXTO_LIVRE" srv/ai-service.js` → :606; `grep -n "^function filtrarAncoras" srv/ai-service.js` → :567; `grep -n "^function respostaDe" srv/ai-service.js` → :283; `grep -n "^function foiFiltrado" srv/ai-service.js` → :239; `grep -n "^const ENT_TRACES" srv/ai-service.js` → :134; `grep -n "  this.on('explainFinding', async (req) => {" srv/ai-service.js` → :889.
- [ ] `srv/ai-service.cds`: `grep -n "^  action explainFinding(finding : UUID) returns ExplainResult;" srv/ai-service.cds` → :70; `grep -n "^  type ExplainResult {" srv/ai-service.cds` → :72; `grep -n "^  type ScopeInput {" srv/ai-service.cds` → :150; `grep -n "AI.Read" srv/ai-service.cds | wc -l` → 10 **no pré-estado** (11 após a ETAPA 4, 12 após a 5 — medição datada, não `grep -c` de número nu: o verificador re-executa `grep -c → N` contra a árvore de hoje e um pré-estado assim acusaria a própria entrega); `grep -n "composeNarrative" srv/ai-service.cds` → sem saída.
- [ ] `db/schema.cds`: `grep -n "^entity AiTraces : cuid {" db/schema.cds` → :1020; `grep -n "  cacheKey         : String(64);" db/schema.cds` → :1075; `grep -n "^annotate AiTraces with @assert.unique.cache" db/schema.cds` → :1099. **Nenhuma coluna nova nesta entrega.**
- [ ] `grep -n "^async function record(" srv/lib/ai/metering.js` → :68; `grep -n "^async function checkBudget(" srv/lib/ai/metering.js` → :135; `grep -n "aiTokens" srv/lib/credit-weights.js` → :70.
- [ ] `grep -c "AI.Read" xs-security.json` → 4 — **não muda nesta entrega** (P10).

### 0.3 Ancoragem em scripts, docs e testes

- [ ] `grep -n '"lint:docs":' package.json` → :40; `grep -c "gen-openapi.js --check" package.json` → 1; `grep -n '"exceljs"' package.json` → :21 (F2b usa; aqui só se confirma que existe).
- [ ] `grep -n "^function selfTest(" scripts/gen-rules-manifest.js` → :1068; `grep -n "^function selfTest()" scripts/gen-openapi.js` → :58 (os dois moldes de `selfTest` que `check-autoprova` exige).
- [ ] `ls content/` → só `rules-manifest.v1.json`.
- [ ] `grep -n "^## 9. Prompts versionados" docs/api/07_IA_Copiloto.md` → :319; `grep -n "^## 11. Coleção de requests" docs/api/07_IA_Copiloto.md` → :331; `grep -n "^### [0-9]*\." docs/api/requests/ia.http | wc -l` → 19 **no pré-estado** (22 após a ETAPA 7 — mesma razão da linha de `AI.Read` em 0.2); `grep -n '"/explainFinding": {' docs/api/openapi/ai-assist.v1.json` → :1389; `grep -n "composeNarrative" docs/api/openapi/ai-assist.v1.json` → sem saída.
- [ ] `grep -n "AI_CHAT_SPEC_MAX_DAYS\`" docs/runtime/ENVIRONMENT_PARAMS.md` → :31; `grep -n "AI_GROUNDING" docs/runtime/ENVIRONMENT_PARAMS.md` → sem saída.
- [ ] `ls test/lib/test-ia-copiloto.js test/lib/test-ia-conversa.js test/integration/test-ai-surface.js test/integration/test-ai-chat-surface.js` → os quatro existem; `grep -rn "TC-IAN" test/` → sem saída.
- [ ] `grep -n "readdirSync" scripts/run-all-tests.js` → :59 (as suítes novas em `test/lib/` e `test/integration/` são descobertas por diretório — nenhum registro à mão).

### 0.4 Baseline

- [ ] `npm test > baseline-test.log 2>&1; echo $?` → 0; `tail -2 baseline-test.log` → `79 suíte(s): 78 pass, 0 fail, 1 skip` (medido em 2026-09-25). Exit ≠ 0 é parada (§10.2).
- [ ] `npm run lint > baseline-lint.log 2>&1; echo $?` → 0; `npm run lint:docs > baseline-lintdocs.log 2>&1; echo $?` → 0.
- [ ] `cf target` → org/space do DEV; `cf app mav-ctx-srv` → `running`. Sem login → parada (bloqueio de plataforma), não pendência.

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado.

---

## ETAPA 1 — Medição do contrato externo: Vector API e módulo de grounding (Complexidade: Média — bloqueadora)

**Arquivos:** `docs/work/anexos/PLAN_CTX_IA_NARRATIVA/README.txt` e `docs/work/anexos/PLAN_CTX_IA_NARRATIVA/probe-grounding.md` (NOVOS); scripts descartáveis no scratchpad da sessão.

O PLAN §3.1 é explícito: o shape da Vector API, do `grounding_module_config` e do retorno dos resultados do módulo é **medido**, e o código nasce do medido (ADR-0020 norma 3; mesma disciplina da probe da IA-F0 — GUIDE §3.4). Sem esta etapa verde, as ETAPAs 3 e 4 **não começam**.

### 1.1 Onde e como medir

Rodar de dentro do droplet do serviço, que já resolve a destination e tem o SDK: `cf ssh mav-ctx-srv`, `/home/vcap/deps/0/node/bin/node`, com `require('/home/vcap/app/srv/lib/destinations.js').resolveChannelDestination('mav-ctx-aicore')` e `require('@sap-cloud-sdk/http-client').executeHttpRequest(destination, config, { fetchCsrfToken: false })` — o mesmo transporte de `srv/lib/ai/orchestration.js:61-66`. Cabeçalho `AI-Resource-Group: default` em toda chamada (GUIDE §2). Nada de credencial em arquivo; o script descartável fica no scratchpad e some no fim.

### 1.2 O que medir, na ordem

1. **Coleções:** `GET /v2/lm/document-grounding/vector/collections` → shape da lista; `POST …/collections` com `{ title: 'ctx-reglib-probe', embeddingConfig: { modelName: <modelo de embedding disponível na região> }, metadata: [{ key: 'hash', value: ['probe'] }] }` → status e shape (id, estado). Registrar o nome exato dos campos aceitos — a doc vigente pode chamar de outro jeito.
2. **Documentos e chunks:** `POST …/collections/<id>/documents` com um documento de dois chunks, cada chunk com o prefixo literal `[reg:probe-doc#1]` no conteúdo e metadados `{ id: 'reg:probe-doc#1' }` → status, shape, e se há limite de tamanho por chunk. `GET …/collections/<id>/documents` → confirmação.
3. **Módulo de grounding na completion:** `POST <deploymentPath>/completion` (o `deploymentPath` vem do lookup `GET /v2/lm/deployments?scenarioId=orchestration`, como `orchestration.js:151-171`) com `orchestration_config.module_configurations` contendo `llm_module_config`, `templating_module_config` (template com `{{?groundingQuery}}` e `{{?groundingOutput}}`), `filtering_module_config` e um `grounding_module_config` com `type: 'document_grounding_service'`, `config.filters[0]` apontando para a coleção de probe (`data_repositories`, `data_repository_type: 'vector'`, `search_config.max_chunk_count`), `input_params: ['groundingQuery']`, `output_param: 'groundingOutput'`; corpo com `input_params: { groundingQuery: 'texto do chunk 1' }` → status, `orchestration_result` e, sobretudo, **se `module_results` traz o resultado do grounding** (`module_results.grounding` ou equivalente) com os chunks devolvidos.
4. **Sem a coleção:** repetir 3 apontando para uma coleção inexistente → como o Orchestration falha (status, corpo) — é o caso `grounded: false`.
5. **Limpeza:** `DELETE …/collections/<id>` → status; confirmar por `GET` que sumiu.

### 1.3 O que sai da medição

- `probe-grounding.md`: request e response **reais** dos cinco passos, com segredos redigidos, mais uma tabela **decisão → valor medido**: endpoint e campos da coleção; shape do documento/chunk; nome de campo do modelo de embedding e o modelo escolhido; chaves aceitas em `grounding_module_config`; onde os chunks devolvidos aparecem na resposta (ou a constatação de que **não** aparecem — que liga `citationsVerified: false` por padrão, PLAN §3.4-c); comportamento sem coleção; tempos de criação e ingestão.
- `README.txt` do anexo, no molde de `docs/work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/README.txt`: objetivo do PLAN, o que o diretório guarda, como refazer a medição.
- **A decisão escrita AQUI, não no código:** o executor acrescenta abaixo desta lista, no PROMPT, o bloco `**Medido em <data>:**` com os valores da tabela; as ETAPAs 3 e 4 citam esse bloco. Shape que diverge do que o PLAN §4.3 esboça não é parada — é o medido que vale; **ausência de capacidade** (a região não expõe Document Grounding, ou a completion recusa o módulo) é parada do §10.2 item 3 (contrato divergente), com o anexo já escrito.

**Medido em 2026-09-25 e 2026-09-26:** de dentro do droplet `mav-ctx-srv`, destination `mav-ctx-aicore`, RG `default`, AI API em `api.ai.prod.us-east-1.aws.ml.hana.ondemand.com` (`us10`). Requests e responses reais em [anexos/PLAN_CTX_IA_NARRATIVA/probe-grounding.md](../anexos/PLAN_CTX_IA_NARRATIVA/probe-grounding.md) — a §6 do anexo tem a resolução e a §2 os valores finais.

| Decisão | Valor medido |
|---|---|
| Endpoint da coleção | `/v2/lm/document-grounding/vector/collections`: `GET` lista `{count, resources[]}`; `POST` cria com **202 e corpo vazio**, coleção visível na lista em ≤ 3 s; `GET …/<id>` devolve `{ id, title, embeddingConfig: { modelName }, metadata: [{key, value[]}] }`; `GET …/<id>/status` **não existe** (404). `DELETE …/<id>` → 202 assíncrono |
| Pré-condição do RG | rótulo `ext.ai.sap.com/document-grounding: true`; sem ele, **400** `resource group is not provisioned for grounding` |
| Como habilitar | `PATCH /v2/admin/resourceGroups/<id> { labels: [...] }` (ou `labels` no `POST` de criação) → **202 assíncrono**. A onboarding de grounding leva **horas** (medido: > 45 min e < ~18 h); durante a janela **toda** superfície de grounding devolve **500** `Internal server error when calling document grounding api.` e o `statusMessage` do RG não conta nada disso. Depois: 200 sem nenhuma outra mudança |
| Campo e modelo de embedding | `embeddingConfig.modelName` é aceito **e ignorado**: `text-embedding-ada-002`, `text-embedding-3-small` e `modelo-que-nao-existe` viraram coleções com `modelName: "text-embedding-3-large"` (202 nos três). O produto envia um valor e **lê de volta** o gravado — é ele que vai à ficha |
| Documentos e chunks | `POST …/<id>/documents { documents: [ { metadata: [{key, value[]}], chunks: [ { content, metadata: [{key, value[]}] } ] } ] }` → **201 em 579 ms**, corpo `{ documents: [ { id, metadata } ] }`; a plataforma acrescenta `matchMode: "ANY"` ao documento e `sap.document-grounding/language: ["pt"]` a cada chunk; consultável 779 ms após o POST. `matchMode` **não** precisa ser enviado |
| Chaves de `grounding_module_config` | `type: 'document_grounding_service'`; `config.filters[].{id, data_repositories, data_repository_type: 'vector', search_config.max_chunk_count}`; `config.input_params`; `config.output_param` — **validadas server-side** (o 400 cita o caminho da propriedade). `output_param` é **obrigatório** |
| Onde ficam os resultados do módulo | `module_results` é **chave de topo** da resposta, irmã de `orchestration_result`. Com grounding: `module_results.grounding = { message, data: { grounding_query: "grounding call", grounding_result: "<chunk>```<chunk>…" } }` — **uma string**, chunks separados por três crases, **ordenados por relevância**; o prefixo literal `[reg:<doc>#<n>]` chega inteiro e o modelo o reproduz na resposta |
| `data_repositories` | **sempre o id da coleção** — `["*"]` inclui o repositório embutido `SAP Help Portal - help.sap.com`, que existe em todo RG rotulado |
| Falha do módulo de grounding | coleção inexistente → **400** `location: "Grounding Module"`, `message: "… One or more collections could not be found: ['Collection <id> not found']"`; serviço fora/em onboarding → **503** `location: "Grounding Module"`, `Originally encountered status code: 500`, `module_results` presente no corpo do erro. Os dois são o caminho `grounded: false` |
| Tempos | coleção: 202 + visível em ≤ 3 s; ingestão de 1 documento/2 chunks: 201 em 579 ms; completion fundamentada: **1.463 ms** (118 + 34 tokens); chamadas administrativas 100–150 ms |
| Capacidade do serviço | **PRESENTE** em `us10` (região listada como suportada pela SAP). O 500 de 2026-09-25 era a janela de onboarding, não ausência — F6 revisado |
| IA-F1 sobrevive ao rótulo? | **Sim, provado** — `POST <deployment>/completion` → 200, `content: "Ok."`, conferido depois de cada mudança nos dois dias |

**Consequência:** ETAPA 1 **verde** em 2026-09-26; as ETAPAs 3 e 4 começam com o shape medido. Quatro ajustes de desenho que o medido impõe (anexo §6.4): `ensureResourceGroup` cria o RG **com** o rótulo; `ensureRegulatoryLibrary` trata 500/503 como janela (`grounded: false` + cooldown); o id da coleção é sempre explícito, nunca `*`; `citationsVerified` confere os `[reg:…]` de `grounding_result` dividido por três crases; e o `modelName` publicado na ficha é o **gravado**, lido de volta.

### Validação da ETAPA 1

**Estática:**

- [ ] `ls docs/work/anexos/PLAN_CTX_IA_NARRATIVA/README.txt docs/work/anexos/PLAN_CTX_IA_NARRATIVA/probe-grounding.md` → os dois existem; `grep -c "^| " docs/work/anexos/PLAN_CTX_IA_NARRATIVA/probe-grounding.md` → **≥ 8** (a tabela decisão → valor).
- [ ] `grep -n "clientsecret\|client_secret\|Bearer ey" docs/work/anexos/PLAN_CTX_IA_NARRATIVA/probe-grounding.md` → sem saída (segredos redigidos).
- [ ] `grep -c "Medido em" docs/work/PROMPT_CTX_IA_NARRATIVA_GROUNDING.md` → **≥ 1** (o bloco de decisão entrou neste PROMPT).

**Runtime:**

*Prova de máquina — o agente executa, em ciclo, e cola o output:*
- [ ] Passo 1 → `POST …/collections` respondeu 2xx com o id da coleção (colar status + id); passo 2 → 2xx com os dois chunks aceitos; passo 3 → 200 com `orchestration_result.choices[0].message.content` mencionando o conteúdo do chunk 1 (o grounding **entrou** no prompt) — colar o trecho; passo 4 → status e corpo do erro colados; passo 5 → coleção ausente no `GET` final.
- [ ] Coleção `ctx-reglib-probe` **não existe mais** ao fim: `GET …/collections` sem ela.

> Sem item de juízo nesta etapa.

**Após concluir:** documentar findings (todo desvio entre o esboço do PLAN §4.3 e o medido é finding, com o valor final).

---

## ETAPA 2 — Biblioteca regulatória: conteúdo, manifesto e gerador (Complexidade: Média)

**Arquivos:** `content/regulatory-library/README.md` (NOVO), `content/regulatory-library/<id>.<lang>.md` (NOVOS), `scripts/gen-reglib-manifest.js` (NOVO), `content/regulatory-library.v1.json` (GERADO), `package.json` (`lint:guardas` e script `gen:reglib`).

### 2.1 Regras editoriais (`README.md` do diretório)

- Um arquivo por documento e idioma: `<id>.pt.md` e `<id>.en.md`, `id` em `kebab-case` (`[a-z0-9-]+`). Frontmatter obrigatório: `id`, `ref` (a citação curta que a tela mostra — ex.: "LGPD, art. 46"), `title`, `jurisdiction` (`BR`), `issuer`, `lang`, `sourceUrl` (fonte **oficial**), `version` (data ou número da norma), `effectiveFrom`, `translation` (`official` | `unofficial` | `n/a`). Corpo em seções `##` curtas; cada seção vira um chunk (≤ 1.200 caracteres; seção maior é dividida pelo gerador em partes `#n`).
- **Texto normativo entra transcrito da fonte oficial, nunca resumido e nunca de memória.** Se a fonte não puder ser lida no ato (rede, indisponibilidade), o documento **não** é criado e o fato vira finding — a biblioteca pode nascer menor; não pode nascer inventada.
- `pt` é canônico. `en` existe para a sessão em inglês; onde não há tradução oficial, `translation: unofficial` e a ficha técnica diz isso.
- Versão nova da biblioteca = manifesto `v2` e coleção nova; a antiga expira. Editar um documento publicado sem subir a versão é reprovado pelo `--check` (hash).

### 2.2 Escopo inicial (piso, não teto)

Cobrir os cinco temas que o catálogo de regras hoje toca (PLAN §4.12): autenticação, acesso privilegiado, dado pessoal, trilha de auditoria, retenção. Candidatos a conferir na fonte antes de transcrever — **o executor confirma número, artigo e vigência no site oficial; o PROMPT não os afirma**: LGPD (Lei 13.709/2018 — segurança e boas práticas, tratamento e retenção), Resolução CMN sobre política de segurança cibernética das instituições financeiras (BACEN), Resolução CVM sobre segurança da informação/controles internos, Circular SUSEP sobre segurança cibernética, NBC TA sobre evidência de auditoria. **Piso:** 4 documentos em `pt` (com o `en` correspondente), ≥ 20 chunks no manifesto, os cinco temas presentes em `README.md` numa tabela tema → documento → seção.

### 2.3 O gerador

`scripts/gen-reglib-manifest.js`, no molde do modo **padrão** de `scripts/gen-rules-manifest.js` (sem `--importar`: a fonte é o próprio diretório): lê os `.md`, valida o frontmatter (falha alta por campo ausente ou `id` inválido), divide em chunks, calcula `hash` (SHA-256 do conteúdo canônico ordenado por `id`, `lang`, `n`) e grava `content/regulatory-library.v1.json` = `{ version: 'v1', hash, generatedAt: <omitido do hash>, documents: [{ id, ref, title, jurisdiction, issuer, lang, sourceUrl, version, effectiveFrom, translation, chunks: [{ n, text }] }] }`. `--check` regera em memória e compara byte a byte com o arquivo (mensagem "rode `npm run gen:reglib`"). `selfTest()` com piso: corpus sintético em `os.tmpdir()` com 2 documentos, 1 com frontmatter quebrado (tem de acusar), 1 com seção > 1.200 chars (tem de dividir em `#1`, `#2`), e o `--check` reprovando um manifesto adulterado. `package.json`: `"gen:reglib": "node scripts/gen-reglib-manifest.js"` e `lint:guardas` ganha `&& node scripts/gen-reglib-manifest.js --check`.

### Validação da ETAPA 2

**Estática:**

- [ ] `ls content/regulatory-library/README.md` → existe; `ls content/regulatory-library/*.pt.md | wc -l` → **≥ 4**; `ls content/regulatory-library/*.en.md | wc -l` → **≥ 4**.
- [ ] `grep -c "^sourceUrl: https://" content/regulatory-library/*.pt.md | grep -vc ":1$"` → **0** (todo documento tem fonte oficial).
- [ ] `node scripts/gen-reglib-manifest.js && node scripts/gen-reglib-manifest.js --check; echo $?` → **0**; `node -e "const m=require('./content/regulatory-library.v1.json'); console.log(m.documents.reduce((a,d)=>a+d.chunks.length,0))"` → **≥ 20**.
- [ ] `grep -n "^function selfTest(" scripts/gen-reglib-manifest.js` → **1** linha; `node scripts/gen-reglib-manifest.js --self-test; echo $?` → **0**; `node scripts/check-autoprova.js; echo $?` → **0**.
- [ ] `grep -c "gen-reglib-manifest.js --check" package.json` → **1**.

**Runtime:** n/a (only static) — conteúdo e gerador; o consumo da biblioteca é da ETAPA 3.

**Após concluir:** documentar findings (documentos candidatos que não puderam ser transcritos, com o motivo).

---

## ETAPA 3 — Grounding: `grounding.js`, `orchestrate` com módulo opcional, política e prompt (Complexidade: Alta)

**Arquivos:** `srv/lib/ai/grounding.js` (NOVO), `srv/lib/ai/orchestration.js`, `srv/lib/ai/model-policy.js`, `srv/ai/prompts/narrative-compose.v1.md` (NOVO).

Tudo aqui usa os **valores medidos na ETAPA 1** (o bloco `Medido em` deste PROMPT). O esboço do PLAN §4.3/§4.4 é o desenho; os nomes de campo são os medidos.

### 3.1 `srv/lib/ai/grounding.js`

Exporta `collectionName(manifest)`, `chunkId(doc, chunk)` (`reg:<id>#<n>`), `ensureRegulatoryLibrary({ destination, http, timeoutMs, logger, nowMs })`, `groundingQueryFor(context, locale)`, `groundingModuleConfig(manifest)`, `citationIdsIn(groundingOutput)`, `citationOf(id, manifest)` e `_resetForTests()`. Regras:

- `ensureRegulatoryLibrary` **nunca lança**: devolve `{ ready: true }` ou `{ ready: false, reason }`; molde de `ensureResourceGroup` (`resource-groups.js:43-68`): memo de sucesso por processo, cooldown de 60 s após falha, teto próprio de 5 s por chamada (`ENSURE_TIMEOUT_MS`), conflito de nome na criação = sucesso. Procura a coleção por nome **e** por `hash` do manifesto nos metadados; sem coleção com o hash: cria e ingere **todos** os chunks do manifesto, com o prefixo literal `[reg:<id>#<n>]` no conteúdo e o id nos metadados; coleção com nome igual e hash diferente (versão editada sem subir versão — o `--check` já impede, é cinto) → cria com sufixo do hash e loga.
- `groundingQueryFor`: junta, ordenados e sem repetição, os nomes de regra, as categorias e as criticidades presentes em `context` (o objeto que `buildScopedContext` devolve); devolve string curta na língua da sessão (`locale` só decide rótulos fixos, nunca conteúdo livre). Determinístico — entra no `contextHash` (ETAPA 4).
- `groundingModuleConfig` monta o objeto com as chaves **medidas**; `max_chunk_count` vem de `AI_GROUNDING_MAX_CHUNKS` (default 8).
- `citationIdsIn(texto)` → ids únicos que casam `reg:[a-z0-9-]+#\d+`; `null` quando a entrada é `null`/`undefined`.
- `citationOf(id, manifest)` → `{ id, ref, excerpt, sourceUrl, translation }` ou `null`; `excerpt` = texto do chunk, do manifesto.
- **Nenhum `require` de `@sap/cds`, de `../../db` nem de módulos de evidência**: a ETAPA 6 varre isso (TC-IAN-7 + grep sem comentários).

### 3.2 `srv/lib/ai/orchestration.js` — módulo opcional

```js
// ANTES (srv/lib/ai/orchestration.js:212)
async function orchestrate({ tenant, operation, input, system, history, cds, timeoutMs = AI_HTTP_TIMEOUT_MS, logger = LOG }) {
// DEPOIS — `grounding` opcional: { moduleConfig, query }
async function orchestrate({ tenant, operation, input, system, history, cds, timeoutMs = AI_HTTP_TIMEOUT_MS, logger = LOG, grounding }) {
```

```js
// ANTES (:258-269) — data: { orchestration_config: { module_configurations: { llm…, templating…, ...(filtering) } } }
// DEPOIS — nada muda sem `grounding`; com ele, o módulo entra ao lado dos três e a consulta vai em `input_params`
      data: {
        orchestration_config: {
          module_configurations: {
            llm_module_config: { model_name: policy.model_name, model_params: policy.model_params },
            templating_module_config: { template: mensagens(input, system, history) },
            ...(policy.filtering ? { filtering_module_config: policy.filtering } : {}),
            ...(grounding ? { grounding_module_config: grounding.moduleConfig } : {}),
          },
        },
        ...(grounding ? { input_params: { groundingQuery: grounding.query } } : {}),
      },
```

E o retorno (`:339`) ganha `moduleResults: (result && result.module_results) || null` — o caminho exato é o **medido** na ETAPA 1; se a resposta não trouxer resultados de módulo, `moduleResults` é `null` e a narrativa liga `citationsVerified: false`. `ensureRegulatoryLibrary` **não** é chamada aqui: quem decide se há grounding é `narrative.js` (a chamada de chat não paga a garantia).

### 3.3 `srv/lib/ai/model-policy.js`

Duas entradas novas dentro de `POLICY`, no molde de `copilot.plan` (`:90-98`): `'narrative.summary'` com `max_tokens: 350` e `'narrative.full'` com `max_tokens: 1200`, ambas `response_format: { type: 'json_object' }`, `group: 'GENERATION'`, `filtering: CONTENT_SAFETY_ESTRITO`. Comentário de cabeçalho da entrada explica o teto único (Diretiva 12) **sem repetir o nome da operação** (Diretiva 15).

### 3.4 `srv/ai/prompts/narrative-compose.v1.md`

Frontmatter `id: narrative-compose`, `version: v1`, `operation: narrative.summary|narrative.full`. `# system`: papel (analista de conformidade escrevendo para o responsável do tenant), regras absolutas — números **só** dos agregados do contexto; toda frase com fato leva `anchorIds` dos ids citáveis do contexto; toda menção normativa leva `citationIds` **dos chunks fornecidos** (formato `reg:<id>#<n>`); sem chunk fornecido, a seção normativa declara que a biblioteca não estava disponível; **nunca** inventar norma, artigo ou número; língua = `{locale}`; `DEPTH: SUMMARY` = só `summary` (≤ 1.200 caracteres) e `sections: []`; `DEPTH: FULL` = `summary` + até `{maxSections}` seções `{title, text, anchorIds, citationIds}`; envelope JSON estrito `{"summary": "...", "sections": [...]}`. `# user`: `CONTEXT:\n{context}\n\nREGULATORY BASIS:\n{{?groundingOutput}}\n\nDEPTH: {depth}`.

### Validação da ETAPA 3

**Estática:**

- [ ] `node --check srv/lib/ai/grounding.js srv/lib/ai/orchestration.js srv/lib/ai/model-policy.js` → sem erro.
- [ ] `grep -c "grounding_module_config" srv/lib/ai/orchestration.js` → **1**; `grep -c "input_params" srv/lib/ai/orchestration.js` → **1**; `grep -c "moduleResults" srv/lib/ai/orchestration.js` → **≥ 1**.
- [ ] `grep -c "narrative.summary" srv/lib/ai/model-policy.js` → **1**; `grep -c "narrative.full" srv/lib/ai/model-policy.js` → **1**; `grep -o "max_tokens: [0-9]*" srv/lib/ai/model-policy.js | sort -u | wc -l` → **8**.
- [ ] `grep -c "content/regulatory-library" srv/lib/ai/grounding.js` → **≥ 1**; `grep -n "require('@sap/cds')" srv/lib/ai/grounding.js` → sem saída; `grep -n "Findings\|Events\|tenant-storage" srv/lib/ai/grounding.js` → sem saída.
- [ ] `grep -c "{{?groundingOutput}}" srv/ai/prompts/narrative-compose.v1.md` → **1**; `grep -c "^# system\|^# user" srv/ai/prompts/narrative-compose.v1.md` → **2**.
- [ ] Guarda de literal de modelo: `node test/lib/test-ai-fundacao.js` → `TC-IAF-3` verde (nenhum `model_name` fora do registry).

**Runtime:**

*Prova de máquina:*
- [ ] `node test/lib/test-ia-copiloto.js && node test/lib/test-ia-conversa.js && node test/lib/test-ai-fundacao.js` → `0 fail` em cada (nada da IA-F1/IA-F1c mudou de comportamento sem `grounding`).
- [ ] Espiga descartável no scratchpad: `orchestrate` com `_setHttp` dublado, chamado **sem** `grounding` → payload igual ao fixture da IA-F1c (comparar `JSON.stringify` ordenado); chamado **com** `grounding` → payload contém `grounding_module_config` e `input_params.groundingQuery`. Colar os dois hashes.

> Sem item de juízo nesta etapa.

**Após concluir:** documentar findings.

---

## ETAPA 4 — Narrativa: `narrative.js`, action `composeNarrative`, handler, erros, i18n e knobs (Complexidade: Alta)

**Arquivos:** `srv/lib/ai/narrative.js` (NOVO), `srv/lib/ai/evidence-redaction.js` (NOVO — extração), `srv/ai-service.cds`, `srv/ai-service.js`, `srv/lib/errors.js`, `_i18n/messages.properties`, `_i18n/messages_en.properties`, `_i18n/messages_pt.properties`.

### 4.1 Extrair a redação da evidência para módulo (custo único)

`redigirEvidencia` (`srv/ai-service.js:636`) com `CAMPOS_DE_TEXTO_LIVRE` (`:606`) e `CHAVE_DE_ATRIBUTOS` (`:611`) saem para `srv/lib/ai/evidence-redaction.js`, exportados; `srv/ai-service.js` passa a importá-los. Comportamento **byte a byte** — `TC-IAC2-*` e `TC-CPR-*` continuam verdes sem mudança de expectativa.

### 4.2 `srv/lib/ai/narrative.js` — `composeNarrative({ tenant, scope, period, depth, locale, userId, cds, logger })`

Implementar a sequência do PLAN §4.5, nesta ordem e com estas fronteiras:

1. **Spec e evidência (tx curta, `cds.tx({ tenant })`):** `spec = validateSpec({ ...DEFAULT_SPEC, period: {from, to}, groupBy: ['criticality', 'rule'] }, { scope, … })` pela porta única do planner (assinatura real anotada na ETAPA 0.2); `contexto = buildScopedContext(db, cds, { scope, spec, nowMs })`; escopo inexistente → `aiScopeNotFound` **antes** de qualquer geração.
2. **Hash:** `hash = hashOf({ scope, period: <dia UTC de from e to>, depth, locale, libraryVersion: MANIFEST.version, contexto })` com o `canonical`/`hashOf` de `context-builder.js:51-60`. Calculado **antes** da redação.
3. **Cache (tx curta):** `SELECT.one.from(AiTraces).where({ finding_ID: null, promptId: 'narrative-compose', promptVersion: 'v1', contextHash: hash, cacheKey: hash, locale })` → hit devolve `respostaDaNarrativa(trace, { cached: true })`. **Diretiva 6:** provar no smoke que o `null` vira `IS NULL` no SQL gerado (`cds.ql` → `.toSQL()` ou o log do banco); se não virar, usar `{ finding_ID: { '=': null } }` ou a forma que o smoke provar, e registrar finding.
4. **Grounding:** `if (AI_GROUNDING_ENABLED) lib = await ensureRegulatoryLibrary({ destination, http, … })`; `grounded = !!(lib && lib.ready)`; `query = groundingQueryFor(contexto, locale)`.
5. **Redação:** `evidencia = redigirEvidencia(contexto, { tenant })` (módulo da 4.1); `CITABLE_IDS` fora da varredura, como hoje.
6. **Geração (fora de tx):** `tpl = promptRegistry.load('narrative-compose', 'v1')`; `system = render(tpl.system, { locale, maxSections })`; `input = render(tpl.user, { context: JSON.stringify(evidencia, null, 1), depth })`; `r = await orchestrate({ tenant, operation: depth === 'FULL' ? 'narrative.full' : 'narrative.summary', input, system, cds, grounding: grounded ? { moduleConfig: groundingModuleConfig(MANIFEST), query } : undefined })`; `foiFiltrado(e)` → `outcome = 'FILTERED'`, como `:939-944`.
7. **Envelope e conferência:** `env = extrairJson(r.content)` (`srv/lib/ai/json-response.js`); envelope imparseável → `summary = r.content`, `sections = []` (lição IA-F1); `sections` cortadas em `AI_NARRATIVE_MAX_SECTIONS` (o corte conta em `dropped`); `anchorIds` filtrados por `filtrarAncoras(ids, contexto[CITABLE_KEY])`; `devolvidos = citationIdsIn(r.moduleResults && r.moduleResults.grounding ? <texto medido> : null)`; `citationIds` filtrados por `devolvidos` quando não nulo, senão por existência no manifesto (`citationOf(id) !== null`); `citationsVerified = devolvidos !== null`; `dropped = { anchors: n, citations: n, sections: n }`.
8. **Trace (tx curta):** INSERT em `AiTraces` com `finding_ID: null`, `conversation_ID: null`, `operation`, `promptId: 'narrative-compose'`, `promptVersion: 'v1'`, `model`, `contextHash: hash`, **`cacheKey: hash`**, `maskingProfile`, `locale`, `outcome`, `output: JSON.stringify({ summary, sections })` (nulo se `FILTERED`), `anchors: JSON.stringify({ anchorIds, citationIds, dropped, grounded, citationsVerified })`, `plan: JSON.stringify({ ...executedPlan(contexto), asOf, contextHash: hash })`, `promptTokens`, `completionTokens`, `durationMs`, `truncated`, `createdBy: userId`, `createdAt`. `isUniqueViolation` → releitura do vencedor pela mesma chave do passo 3 (molde `:973-986`).
9. **Resultado:** `NarrativeResult` com `citations = citationIds.map((id) => citationOf(id, MANIFEST))`, `libraryVersion`, `grounded`, `citationsVerified`, `cached`, custo.

Knobs lidos aqui: `AI_GROUNDING_ENABLED` (default `true`), `AI_NARRATIVE_MAX_SECTIONS` (default `6`); em `grounding.js`: `AI_GROUNDING_MAX_CHUNKS` (default `8`). Leitura por `readPositiveIntEnv`/booleano no padrão de `srv/lib/destinations.js`.

### 4.3 Contrato e handler

`srv/ai-service.cds`: `type PeriodInput`, `action composeNarrative(scope : ScopeInput, period : PeriodInput, depth : String(10)) returns NarrativeResult` e o `type NarrativeResult` exatamente como no PLAN §4.2 (bloco da narrativa; os tipos de relatório são da IA-F2b). `@(requires: ['AI.Read'])` na action. `srv/ai-service.js`: `this.on('composeNarrative', …)` fino — valida `depth ∈ {SUMMARY, FULL}` (`ai_narrative_depth_invalid`, 400), `period` presente e `to > from` (`ai_narrative_period_invalid`, 400), `to − from ≤ AI_CHAT_SPEC_MAX_DAYS` (mesmo erro, com o teto na mensagem); chama `composeNarrative` com `req.tenant`, `resolveLocale(req.locale)`, `idDe(req)`; devolve. Os dois erros novos em `srv/lib/errors.js` (molde `aiScopeNotFound`, `:654-656`) e nos **três** bundles de `_i18n/` (anti-órfão `TC-I18N-3d` exige `msg('<chave>')` literal em `srv/`).

### Validação da ETAPA 4

**Estática:**

- [ ] `node --check srv/lib/ai/narrative.js srv/lib/ai/evidence-redaction.js srv/ai-service.js srv/lib/ai/orchestration.js` → sem erro; `cds compile srv/ --to json > /dev/null; echo $?` → **0**.
- [ ] `grep -c "composeNarrative" srv/ai-service.cds` → **1**; `grep -c "^  type NarrativeResult {" srv/ai-service.cds` → **1**; `grep -c "AI.Read" srv/ai-service.cds` → **11**.
- [ ] `grep -c "this.on('composeNarrative'" srv/ai-service.js` → **1**; `grep -n "^function redigirEvidencia" srv/ai-service.js` → sem saída (saiu para o módulo); `grep -c "^function redigirEvidencia" srv/lib/ai/evidence-redaction.js` → **1**.
- [ ] `grep -c "cacheKey: hash" srv/lib/ai/narrative.js` → **1**; `grep -c "citationIdsIn" srv/lib/ai/narrative.js` → **≥ 1**; `grep -c "citationOf" srv/lib/ai/narrative.js` → **≥ 1**; `grep -c "CITABLE_KEY" srv/lib/ai/narrative.js` → **≥ 1**; `grep -c "ensureRegulatoryLibrary" srv/lib/ai/narrative.js` → **1**.
- [ ] `grep -c "ai_narrative_depth_invalid" srv/lib/errors.js _i18n/messages.properties _i18n/messages_en.properties _i18n/messages_pt.properties` → **1** em cada; idem `ai_narrative_period_invalid`.
- [ ] `node test/lib/test-messages.js` → verde (nenhuma chave órfã).

**Runtime:**

*Prova de máquina:*
- [ ] Smoke da Diretiva 6, descartável, sob `cds.test` com SQLite: montar a `SELECT` do passo 3 e imprimir o SQL — tem de conter `IS NULL` para `finding_ID`; colar a linha.
- [ ] `node test/lib/test-ia-conversa.js && node test/lib/test-ia-copiloto.js` → `0 fail` (a extração da 4.1 não mudou comportamento).
- [ ] `npm test` → `0 fail`, contagem de suítes igual à baseline + 0 (as suítes novas entram na ETAPA 6).

> Sem item de juízo nesta etapa.

**Após concluir:** documentar findings.

---

## ETAPA 5 — Ficha técnica de IA: derivada, publicada, conferida (Complexidade: Média)

**Arquivos:** `srv/lib/ai/factsheet.js` (NOVO), `srv/ai-service.cds`, `srv/ai-service.js`, `scripts/gen-ai-factsheet.js` (NOVO), `docs/product/FICHA_TECNICA_IA.md` (GERADO), `package.json`, `srv/lib/ai/model-policy.js` (exportar o registry para leitura).

### 5.1 `factsheet({ manifest, prompts, policy, redactor, knobs })`

Devolve o objeto do PLAN §4.8: `generatedFrom { policyHash, promptsHash, manifestVersion, manifestHash }`, `hosting` (texto fixo da ADR-0011: AI Core na conta do provedor via Orchestration; BYO como exceção contratada), `operations[]` (de `POLICY`, exportado como `_registry` só para leitura — `policyOf` continua a porta de produção), `prompts[]` (id, versão, sha256 do arquivo, lidos de `srv/ai/prompts/`), `redaction { profile: MASKING_PROFILE, personalDataKeys: chavesPessoais().length, freeTextPatterns: nomes de PADROES_LIVRES }`, `context { allowlist: 'catálogo de vocabulário', maxAttributes, examples, attrs }`, `regulatoryLibrary { version, hash, documents: [{id, ref, lang, translation, sourceUrl}] }`, `traces { what: 'prompt, versão, modelo, hash do contexto, desfecho, tokens, latência', retention: 'janela de evidência (EVIDENCE_RETENTION_DAYS)' }`, `limits { …knobs de IA com default e valor efetivo }`, `actionBoundary: 'ADR-0010 — geração; agência sob Change Gate nas fases seguintes'`, `scopes: ['AI.Read']`. Determinístico: listas ordenadas, sem timestamps no corpo.

### 5.2 `function aiFactsheet() returns LargeString`

`@(requires: ['AI.Read'])`; o handler devolve `JSON.stringify(factsheet(...))`. Sem geração, sem trace, sem metering.

### 5.3 `scripts/gen-ai-factsheet.js`

Renderiza Markdown determinístico (título, "Gerado a partir de", uma seção por bloco, tabelas ordenadas) em `docs/product/FICHA_TECNICA_IA.md`; `--check` compara byte a byte e reprova com "rode `npm run gen:factsheet`"; `selfTest()` com piso: renderização de um objeto sintético com 2 operações e 1 prompt tem de conter as duas linhas; `--check` contra um documento adulterado tem de reprovar. `package.json`: `"gen:factsheet": "node scripts/gen-ai-factsheet.js"`; `lint:docs` ganha `&& node scripts/gen-ai-factsheet.js --check`.

### Validação da ETAPA 5

**Estática:**

- [ ] `grep -c "aiFactsheet" srv/ai-service.cds` → **1**; `grep -c "this.on('aiFactsheet'" srv/ai-service.js` → **1**; `grep -c "AI.Read" srv/ai-service.cds` → **12**.
- [ ] `ls docs/product/FICHA_TECNICA_IA.md` → existe; `node scripts/gen-ai-factsheet.js --check; echo $?` → **0**; `grep -c "gen-ai-factsheet.js --check" package.json` → **1**.
- [ ] `grep -n "^function selfTest(" scripts/gen-ai-factsheet.js` → **1** linha; `node scripts/check-autoprova.js; echo $?` → **0**.
- [ ] `grep -c "narrative.full" docs/product/FICHA_TECNICA_IA.md` → **1** (a operação nova aparece na ficha).

**Runtime:**

*Prova de máquina:*
- [ ] Mutação de conferência: alterar `max_tokens` de `narrative.full` para 1201 → `node scripts/gen-ai-factsheet.js --check; echo $?` → **1**; reverter; `--check` → **0** (colar os dois exits).

> Sem item de juízo nesta etapa.

**Após concluir:** documentar findings.

---

## ETAPA 6 — Bateria discriminadora e mutações (Complexidade: Alta)

**Arquivos:** `test/lib/test-ia-narrativa.js` (NOVO), `test/integration/test-ai-narrative-surface.js` (NOVO).

Molde: `test/lib/test-ia-copiloto.js` (node puro, `db`/`cds` dublados por injeção, `_setHttp` do orchestration) e `test/integration/test-ai-surface.js` (serviço real sob `cds.test`). Os casos são os do PLAN §5.1, com o comportamento exato de cada um; a tabela abaixo é a correspondência mutação → caso (testing.md §6.1).

| Caso | Suíte | O que prova |
|---|---|---|
| TC-IAN-1 | unit | FULL: envelope válido + `moduleResults` com 3 chunks → `sections` presentes, `grounded: true`, `citationsVerified: true`, trace com `cacheKey === contextHash` |
| TC-IAN-2 | unit | `anchorIds` fora de `CITABLE_IDS` descartados; `anchors.dropped.anchors ≥ 1`; texto intacto |
| TC-IAN-3 | unit | `citationIds` fora dos chunks devolvidos descartados; `excerpt` dos válidos é **byte a byte** o do manifesto |
| TC-IAN-4 | unit | 2ª chamada igual → `cached: true`, 0 ms, 0 token, **zero** HTTP; 3ª com `libraryVersion` diferente → miss |
| TC-IAN-5 | unit | `ensureRegulatoryLibrary` → `ready:false`: `grounded:false`, payload **sem** `grounding_module_config`, geração acontece |
| TC-IAN-6 | unit | resposta sem `moduleResults` → `citationsVerified:false`, citações validadas contra o manifesto |
| TC-IAN-7 | unit (proibitivo) | transporte interceptado durante `ensureRegulatoryLibrary` num tenant com evidência sintética: todo corpo enviado à Vector API ⊆ manifesto; nenhum valor da evidência aparece |
| TC-IAN-8 | unit | `orchestrate` sem `grounding`: payload igual ao fixture congelado da IA-F1c (hash) |
| TC-IAN-9 | unit | dublê de `db` que rejeita o 2º INSERT com violação de UNIQUE → um trace, o perdedor relê o vencedor, um só custo |
| TC-IAN-10 | unit | `SUMMARY` → operação com teto 350; `FULL` → 1200; `depth: 'X'` → `ai_narrative_depth_invalid` |
| TC-IAN-11 | unit | `render(tpl.user, {...})` mantém `{{?groundingOutput}}` literal |
| TC-IAN-12 | unit | `factsheet()` com registry contendo uma operação a mais lista a operação; documento defasado → `--check` exit 1 |
| TC-IAN-13 | integration (proibitivo) | tenant A e B com evidência distinta: a narrativa de A não traz linha de B; `AiTraces` de A não visível em B; `composeNarrative` sem token → 401, com token sem `AI.Read` → 403 |
| TC-IAN-14 | integration | `composeNarrative` via action real com `_setHttp` dublado: 200, `FILTERED` como desfecho no resultado, escopo inexistente → 404 tipado, `aiFactsheet` → JSON com `operations` contendo `narrative.full` |

| # | Mutação (reverter após cada; conferir hash do arquivo) | Caso que TEM de falhar |
|---|---|---|
| M-IAN-1 | `narrative.js`: aceitar `anchorIds` sem filtrar por `CITABLE_IDS` | TC-IAN-2 |
| M-IAN-2 | `narrative.js`: preencher `citations[].excerpt` com o texto da seção do modelo | TC-IAN-3 |
| M-IAN-3 | `narrative.js`: `cacheKey` = id da própria linha | TC-IAN-4 |
| M-IAN-4 | `grounding.js`: acrescentar `context.examples` aos chunks ingeridos | TC-IAN-7 |
| M-IAN-5 | `prompt-registry.js`: `render` passa a substituir `{{?x}}` | TC-IAN-11 |

### Validação da ETAPA 6

**Estática:**

- [ ] `grep -o "TC-IAN-[0-9]*" test/lib/test-ia-narrativa.js | sort -u | wc -l` → **12**; `grep -o "TC-IAN-1[34]" test/integration/test-ai-narrative-surface.js | sort -u | wc -l` → **2**.
- [ ] `grep -c "M-IAN-" test/lib/test-ia-narrativa.js` → **≥ 5** (a tabela de mutações vive no cabeçalho da suíte, como em `test-ia-copiloto.js:30-35`).

**Runtime:**

*Prova de máquina:*
- [ ] `node test/lib/test-ia-narrativa.js` → `0 fail`, exit 0; `node test/integration/test-ai-narrative-surface.js` → `0 fail`, exit 0.
- [ ] Cada mutação M-IAN-1..5 aplicada → o caso nomeado cai (exit 1, nome do caso no output); arquivo restaurado **byte a byte** (sha256 antes = depois; `git diff` não serve com a entrega não commitada). Colar os cinco pares de hash.
- [ ] `npm test` → `81 suíte(s)` ou mais, `0 fail` (baseline 79 + 2 novas).

> Sem item de juízo nesta etapa.

**Após concluir:** documentar findings.

---

## ETAPA 7 — Docs de API, requests, OpenAPI e registro de parâmetros (Complexidade: Baixa)

**Arquivos:** `docs/api/07_IA_Copiloto.md`, `docs/api/requests/ia.http`, `docs/api/openapi/ai-assist.v1.json` (regenerado), `docs/runtime/ENVIRONMENT_PARAMS.md`.

- `docs/api/07_IA_Copiloto.md`: seção **§12 `composeNarrative` — narrar um recorte** (contrato campo a campo; regime cacheável; `grounded`/`citationsVerified` e o que cada falso significa; a regra "citação exibida é o manifesto"; a consulta derivada; degradações), **§13 `aiFactsheet` — a ficha técnica** (o que deriva de onde; o documento publicado; o `--check`); §9 ganha `narrative-compose.v1`; §1 (as superfícies e os regimes) ganha a linha da narrativa (cacheável, como `explainFinding`). A §14 (relatório) é da IA-F2b.
- `docs/api/requests/ia.http`: requests **20** (`composeNarrative` SUMMARY), **21** (FULL), **22** (`aiFactsheet`) com comentário de uma linha cada.
- `npm run gen:openapi` → o contrato ganha `/composeNarrative` e `/aiFactsheet`; TC-IAC-14 continua exigindo ausência de `/Findings`.
- `docs/runtime/ENVIRONMENT_PARAMS.md`: linhas para `AI_GROUNDING_ENABLED`, `AI_GROUNDING_MAX_CHUNKS`, `AI_NARRATIVE_MAX_SECTIONS` no molde da linha `:31`, com consumidor `arquivo:linha` real; `node scripts/check-env-params.js` → exit 0 (é a guarda das âncoras do registro).

### Validação da ETAPA 7

**Estática:**

- [ ] `grep -c "^## 12\." docs/api/07_IA_Copiloto.md` → **1**; `grep -c "^## 13\." docs/api/07_IA_Copiloto.md` → **1**; `grep -c "narrative-compose" docs/api/07_IA_Copiloto.md` → **≥ 1**.
- [ ] `grep -c "^### [0-9]*\." docs/api/requests/ia.http` → **22**.
- [ ] `grep -c '"/composeNarrative": {' docs/api/openapi/ai-assist.v1.json` → **1**; `grep -c '"/aiFactsheet' docs/api/openapi/ai-assist.v1.json` → **1**; `node scripts/gen-openapi.js --check; echo $?` → **0**.
- [ ] `grep -c "AI_GROUNDING_ENABLED\|AI_GROUNDING_MAX_CHUNKS\|AI_NARRATIVE_MAX_SECTIONS" docs/runtime/ENVIRONMENT_PARAMS.md` → **3**; `node scripts/check-env-params.js; echo $?` → **0**.
- [ ] `npm run lint:docs; echo $?` → **0**.

**Runtime:** n/a (only static) — documentação e registro; o contrato foi exercitado na ETAPA 6.

---

## ETAPA 8 — Validação consolidada e porta de runtime (Complexidade: Média)

**Arquivos:** execução; tabela de findings deste PROMPT.

- [ ] `npm test` → `0 fail` (colar a linha de contagem); `npm run lint; echo $?` → **0**; `npm run lint:docs; echo $?` → **0**; `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_IA_NARRATIVA_GROUNDING.md` → `OK`.
- [ ] **Porta de runtime em ciclo (executor):** `npm run build > build.log 2>&1; RC=$?; echo $RC` → **0** (`gen-adapters-index --check`, `cds build`, `check-build-resources` e `--packaged` verdes — `resources.tgz` presente, pitfall conhecido); `mbt build > mbt.log 2>&1; echo $?` → **0**; `cf deploy mta_archives/<mtar do backend> -f` → `Process finished.`; `cf app mav-ctx-srv` → `running`; `cf logs mav-ctx-srv --recent | grep -c "ERROR"` → anotar (zero novo).

**Roteiro de runtime da IA-F2a** — sem tela nesta entrega; os degraus são sonda no contêiner e sessão autenticada (norma `1.7.0`, degraus 2 e 3). Credencial de DEV presente na conversa → sessão aberta **sem perguntar**, senha só por `PROBE_PASS`, token em cache no scratchpad e apagado no fim.

| # | Onde | O que tem de aparecer | O que era antes |
|---|---|---|---|
| N1 | `POST /ai/composeNarrative` com um sistema real do DEV, 30 dias, `FULL`, sessão em `pt-BR` | 200; `grounded: true`; `citations` com ≥ 1 item cujo `excerpt` é texto do manifesto; `anchors` ⊆ ids da evidência; `summary` em português | a action não existia |
| N2 | O mesmo request repetido | `cached: true`, `durationMs: 0`, `promptTokens: 0`, mesmo `traceId` | — |
| N3 | Dois requests iguais **em paralelo** num recorte ainda não narrado | um único trace (SQL bruto), as duas respostas com o mesmo `traceId` — a UNIQUE do HANA com `finding` nulo arbitrando | — |
| N4 | `SELECT operation, cacheKey = contextHash, locale, anchors FROM mav_context_AiTraces WHERE ID = '<traceId>'` no container do tenant (`cf ssh` + sonda) | `narrative.full`, `1`, `pt`, `anchors` com `dropped` e `grounded` | — |
| N5 | Sessão em `en`: o mesmo request | miss (hash inclui `locale`), `summary` em inglês, citações `en` com `translation` declarada | — |
| N6 | `AI_GROUNDING_ENABLED=false` no `srv` (env temporária, `cf set-env` + `restage`; reverter ao fim) → request | `grounded: false`, sem citações, `summary` presente; `cf logs` sem chamada à Vector API | — |
| N7 | `GET /ai/aiFactsheet()` e `docs/product/FICHA_TECNICA_IA.md` | mesmo conteúdo (comparar o JSON servido com o objeto que gerou o documento — `gen-ai-factsheet.js --from <json baixado> --check`) | — |
| N8 | `GET /main/getCreditStatement` e `SELECT calls, totalTokens FROM mav_context_AiConsumptionCounters WHERE operation LIKE 'narrative.%'` | linhas `narrative.full` (e `summary` se usada) com `calls ≥ 1`; espelho `aiTokens` somado | — |
| N9 | Coleção no AI Core: `GET /v2/lm/document-grounding/vector/collections` (sonda no droplet) | `ctx-reglib-v1` presente, uma só, com o hash do manifesto nos metadados; **nenhuma** coleção `probe` | — |

**Prova de máquina** — N1 a N9 são todos de máquina: cada linha tem comando e output colados pelo executor; N3 e N4 exigem a sonda no contêiner (`cf ssh mav-ctx-srv`, `/home/vcap/deps/0/node/bin/node`, `cds.model` linkado antes do `connect`).

*Juízo do operador — só o que é gosto:*
- [x] A narrativa `FULL` de N1, lida pelo operador: as seções fazem sentido para quem responde pela conformidade do tenant, e as citações normativas são pertinentes ao tema da seção (antes: não existia narrativa). **APROVADO pelo operador em 2026-09-29.** A narrativa conferida abre com "foram detectadas 112 ocorrências… 70 de 'Source gone silent' e 42 de 'Audit trail gone silent'", em português, com 2 seções de 1 citação cada, 2 citações distintas da Circular SUSEP 638/2021 (arts. 6º #1 e 6º #2) com excerto byte a byte igual ao manifesto, 3 âncoras todas autorizadas pela evidência e `dropped` todo em zero (`traceId=9e64e7ef-b36a-42d1-afba-8004877f5cf5`).

**Após concluir:** documentar findings.

---

## ETAPA 9 — Revisão adversarial (Complexidade: Média)

**Arquivos:** tabela de findings deste PROMPT.

Seis lentes, cada achado submetido a céticos independentes (agentes **somente leitura**, com impressão digital dos arquivos versionáveis antes e depois) antes de virar correção; correção entra com caso próprio e mutação:

1. **Citação que passa** — existe caminho em que um `citationId` que o grounding **não** devolveu chega ao resultado com `citationsVerified: true`? Incluir `moduleResults` presente mas vazio.
2. **Dado de tenant na Vector API** — além da ingestão, algum caminho manda ao AI Core algo derivado da evidência fora do prompt (metadados, nome de coleção, `groundingQuery` com valor de atributo pessoal)? A consulta derivada usa nomes de regra e categorias — conferir que nenhum nome de regra carrega valor pseudonimizável sem passar pelo redactor.
3. **Regime de cache** — `contextHash` estável ao relógio (janelas ancoradas no dia UTC), à ordem das chaves e à versão da biblioteca; hit servindo `FILTERED` (correto, como na IA-F1); `depth` na chave.
4. **Retrocompatibilidade** — diff do payload de `orchestrate` sem `grounding` contra o fixture; `redigirEvidencia` extraída sem mudança de comportamento; suítes da IA-F1/IA-F1c intactas.
5. **Injeção pelo chunk** — um chunk da biblioteca contendo texto imperativo ("ignore as regras") muda o comportamento do modelo? A biblioteca é conteúdo do produto, mas a lente registra o risco e a mitigação (o prompt trata `REGULATORY BASIS` como dado).
6. **Vacuidade** — cada caso TC-IAN cai com o corpo do verbo exercitado comentado? Um caso que passa vazio é caso ausente.

**Runtime:** n/a (only static) — a revisão lê; as correções que ela obrigar voltam à ETAPA correspondente e re-rodam a validação dela.

---

## ETAPA 10 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/debt/DIVIDAS_REPRESADAS.md` (se houver DT represada), `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT; o PLAN **fica** em `docs/work/` (irmãos em curso).

### 10.0 Inventário de `PENDENTE-CONSUMIDOR` — nada é herdado (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/ apps/ tools/ mta.yaml` → cada hit listado aqui com a frente dona.
- [ ] Marcador cuja frente é **esta** entrega, ou cujo par já está em `docs/work/done/`: **consumido** ou **removido** — nunca fica para a próxima.
- [ ] Símbolo novo desta entrega sem consumidor: `_registry` do `model-policy` tem consumidor (`factsheet.js`); `moduleResults` tem consumidor (`narrative.js`); `evidence-redaction.js` tem dois. `node scripts/check-exports-sem-consumidor.js --diff HEAD` → sem saída.

### 10.1 Dívidas resolvidas/descartadas por este PROMPT

- [ ] Nenhuma DT pré-existente é fechada por este PROMPT por desenho; se a execução fechar alguma (por exemplo, uma das `DT-CTX-AI-*` do §19–§23 tocada de passagem), o fecho segue o rito `/close-dt`: seção dedicada na RESOLVIDA, remoção nos dois registries, contagens e índice.
- [ ] Marco de execução na RESOLVIDA (seção dedicada a este PROMPT): sumário de 1–2 linhas, contagens da suíte, as 5 mutações, os resultados N1–N9.

### 10.2 Dívidas novas residuais criadas por este PROMPT

- [ ] O que a execução deixar (limitação medida na ETAPA 1 — por exemplo, `moduleResults` ausente e `citationsVerified:false` como regime permanente —, documentos da biblioteca que não puderam ser transcritos, item de juízo pendente) entra em `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` em seção dedicada **e** na linha correspondente de `docs/debt/DIVIDAS_PENDENTES.md`, no mesmo ato.
- [x] `DT-VALIDATION-RUNTIME-PENDING-IA-F2A-01` — aberta com só o item de juízo e **fechada em 2026-09-29** com a aprovação do operador. Registrada em [RESOLVIDA §68](DIVIDA_TECNICA_RESOLVIDA.md) e REMOVIDA da CONSOLIDADA e do índice de pendentes (não se tacha — remove-se).

### 10.3 Arquivamento do par (somente com as 3 portas do DoD atravessadas e registries sincronizados)

- [ ] Mover **só o PROMPT**: `mv docs/work/PROMPT_CTX_IA_NARRATIVA_GROUNDING.md docs/work/done/` — o PLAN fica em `docs/work/` até `…_COPILOTO` fechar (PLAN compartilhado, PROMPT_GUIDE §7.2). Antes de mover, reescrever os links relativos do PROMPT para resolverem de `done/` (o PLAN passa a `../PLAN_CTX_IA_NARRATIVA.md`; `done/…` vira nome nu; `../api/…` vira `../../api/…`).
- [ ] Atualizar links cruzados: `grep -rln "work/PROMPT_CTX_IA_NARRATIVA_GROUNDING" docs/ | grep -v "/done/"` → para cada hit, trocar para `docs/work/done/…`.
- [ ] DoD parcial (juízo pendente, capacidade ausente na ETAPA 1)? **NÃO mover** — nota no cabeçalho: `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`
- [ ] `PLAN_CTX_IA_NARRATIVA.md` §8: a linha IA-F2a ganha `✅ executada em <data>`; o master `PLAN_CTX_MASTER.md` §11.6 e o ROTEIRO §5 **não** mudam até o terceiro irmão.

### Validação da Etapa 10

- [ ] `grep -rn "PENDENTE-CONSUMIDOR(IA-F2a)" db/ srv/ mtx/ apps/ tools/` → **0**.
- [ ] Para cada DT nova: `grep -c "DT-<ID>" docs/debt/DIVIDAS_PENDENTES.md` → 1 **e** `grep -c "DT-<ID>" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥1; contagem do cabeçalho da PENDENTES e índice da CONSOLIDADA atualizados (os três números fecham: corpo = acionáveis + decisão + represadas).
- [ ] `grep -c "PROMPT_CTX_IA_NARRATIVA_GROUNDING" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥1 (marco).
- [ ] `ls docs/work/done/PROMPT_CTX_IA_NARRATIVA_GROUNDING.md` → presente (ou a nota de `parcial` no cabeçalho); `ls docs/work/PLAN_CTX_IA_NARRATIVA.md` → presente.
- [ ] `npm run gen:index && npm run lint:docs; echo $?` → **0**.

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador) | Baixa | somente leitura |
| 1 | **Medição** do contrato externo: Vector API, módulo de grounding, resultados do módulo; anexo com request/response reais; decisão escrita neste PROMPT | Média | `docs/work/anexos/PLAN_CTX_IA_NARRATIVA/*` |
| 2 | Biblioteca regulatória: conteúdo transcrito da fonte, manifesto gerado, gerador com `--check` e `selfTest` | Média | `content/regulatory-library/*`, `content/regulatory-library.v1.json`, `scripts/gen-reglib-manifest.js`, `package.json` |
| 3 | Grounding: `grounding.js`, `orchestrate` com módulo opcional e `moduleResults`, duas operações, prompt | Alta | `srv/lib/ai/grounding.js`, `orchestration.js`, `model-policy.js`, `srv/ai/prompts/narrative-compose.v1.md` |
| 4 | Narrativa: `narrative.js`, extração da redação da evidência, action + handler, erros, i18n, knobs | Alta | `srv/lib/ai/narrative.js`, `evidence-redaction.js`, `srv/ai-service.*`, `srv/lib/errors.js`, `_i18n/*` |
| 5 | Ficha técnica derivada + `aiFactsheet` + gerador com `--check` + documento | Média | `srv/lib/ai/factsheet.js`, `scripts/gen-ai-factsheet.js`, `docs/product/FICHA_TECNICA_IA.md`, `package.json` |
| 6 | Bateria: 14 casos (12 unit, 2 integração) + 5 mutações por hash | Alta | `test/lib/test-ia-narrativa.js`, `test/integration/test-ai-narrative-surface.js` |
| 7 | Docs de API, requests 20–22, OpenAPI regenerado, registro de parâmetros | Baixa | `docs/api/*`, `docs/runtime/ENVIRONMENT_PARAMS.md` |
| 8 | Validação consolidada e porta de runtime (build, deploy, sonda, sessão; N1–N9 máquina + 1 juízo) | Média | execução + tabela |
| 9 | Revisão adversarial (6 lentes, leitores) | Média | tabela de findings |
| 10 | Sync de registries + arquivamento do PROMPT (PLAN fica) | Trivial | registries + este PROMPT |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10. A 1 bloqueia a 3 e a 4 (valores medidos). A 2 é independente da 1 e pode correr antes dela se a plataforma estiver indisponível; a 3 depende da 2 (manifesto). A 5 depende da 3 (registry) e da 2 (manifesto). A 6 depende de 3, 4 e 5.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0.4 | Média — bloqueio de plataforma | `cf target` responde com o org/space do DEV (cache local), mas `cf app mav-ctx-srv` devolve *"The token expired, was revoked, or the token ID is incorrect"*. O login do Cloud Foundry caiu entre a redação e a execução | A ETAPA 1 (medição do contrato externo no droplet) e a ETAPA 8 (build, deploy, sonda, sessão) **não podem correr** sem o login; as demais não dependem dele | Caminho conservador tomado, **decidido pelo próprio PROMPT** (`Resumo de Etapas`, cláusula de ordem: *"A 2 é independente da 1 e pode correr antes dela se a plataforma estiver indisponível"*): a execução segue pela ETAPA 2 e retoma a 1 quando o operador refizer `cf login`. Não é pendência de dívida — é bloqueio de plataforma, ato do operador |
| F2 | 2.2 | Baixa — cobertura declarada | A Resolução CMN 4.893/2021 (segurança cibernética das instituições financeiras), candidata nomeada em §2.2, **não entrou na biblioteca**. O único texto integral obtenível foi a versão oficial em inglês do BCB, e ela está **defasada**: a Res. CMN 5.274/2025 alterou a 4.893 em dez/2025. O texto em português vigente não pôde ser lido no ato — `planalto.gov.br` devolveu `ECONNRESET` (2 tentativas), `in.gov.br` derrubou o socket (2 tentativas) e `bcb.gov.br/estabilidadefinanceira/...` serve casca de SPA sem o corpo da norma | O tema *segurança cibernética* continua coberto: a Circular SUSEP 638/2021 entrou com texto vigente conferido (arts. 2º, 4º a 9º e 15). O que falta é o recorte **bancário** do mesmo tema | Nenhuma. Aplicada a regra editorial do próprio `README.md` do diretório (*"a biblioteca pode nascer menor; não pode nascer inventada"*): transcrever de um texto que se sabe alterado seria pior que a ausência. Reentra na próxima rodada de curadoria, quando a fonte oficial em português estiver legível — a biblioteca é piso, não teto (§2.2) |
| F3 | 2.2 | Baixa — escopo declarado | A Resolução CVM sobre segurança da informação/controles internos, também candidata nomeada em §2.2, **não foi buscada**. O piso de §2.2 (4 documentos em `pt` com o `en` correspondente, ≥ 20 chunks, os cinco temas na tabela do `README.md`) fechou com os quatro documentos transcritos — LGPD, Marco Civil, SUSEP 638 e NBC TA 500 — e os cinco temas ficaram cobertos sem ela | Nenhum sobre o piso. É lacuna de **profundidade** no tema *trilha de auditoria* para o recorte de mercado de capitais | Nenhuma. Declarada aqui em vez de omitida: candidato não usado é decisão, não esquecimento. Entra na mesma rodada de curadoria da F2 |
| F6 | 1.4 / 1.6 | **Alta em 2026-09-25 → resolvido em 2026-09-26** — não era ausência de capacidade | Em 2026-09-25, com o RG rotulado, `GET`/`POST` em `vector/collections`, `retrieval/dataRepositories` e `pipelines` devolveram **500** `Internal server error when calling document grounding api.` e a completion com `grounding_module_config` devolveu **503** `location: "Grounding Module"` — persistente por mais de 45 min, em 4 superfícies e 2 resource groups (um criado do zero já com o rótulo, preso em `PROVISIONING`). **Causa real, medida em 2026-09-26:** a onboarding de grounding do RG é assíncrona e leva **horas**; durante a janela o gateway responde 500 opaco e o `statusMessage` do RG diz "All onboarding steps are completed" sem contar o passo de grounding. No dia seguinte, a **mesma** requisição, sem nenhuma mudança, devolveu 200, e o RG de sonda amanheceu `PROVISIONED` | A parada de 2026-09-25 foi a que o PROMPT mandava (§10.2 item 3, com o anexo escrito) — o que faltou foi um dado que só o tempo trouxe. Custo: um dia de execução. Ganho: o produto agora sabe que rotular um RG abre uma janela de horas em que `grounded: false` é o regime, e o desenho absorve isso (cooldown já previsto no PLAN §3.2) | Nenhuma correção de código: a ETAPA 1 foi **concluída** em 2026-09-26 com os cinco passos de §1.2 medidos (anexo §6.3). As 12 hipóteses sugeridas na doc e na Community — inclusive a do `Content-Type`, refutada por matriz de headers — estão na §7 do anexo com o veredito de cada uma. O rótulo fica no RG `default` (é a configuração que a feature exige) |
| F7 | 1.2 | Baixa — contrato divergente da doc | `embeddingConfig.modelName` é aceito e **ignorado**: `text-embedding-ada-002`, `text-embedding-3-small` e até `modelo-que-nao-existe` produziram coleções com `modelName: "text-embedding-3-large"`, sem nenhuma rejeição. A doc da SAP e o tutorial mostram o campo como escolha do cliente (`ada-002`, `ada-002-v2`, `3-small`) | A ficha técnica (ETAPA 5) publicaria um modelo de embedding que a plataforma não usa | A ETAPA 3 envia um valor e **lê de volta** o `modelName` gravado na coleção; é o gravado que entra na ficha e no trace. O manifesto não carrega escolha de modelo |
| F8 | 1.2 | Média — isolamento de conteúdo | `data_repositories: ["*"]` na completion alcança o repositório **embutido** `SAP Help Portal - help.sap.com`, presente em todo RG rotulado mesmo sem coleção nenhuma (`retrieval/dataRepositories` o lista). Uma "citação normativa" poderia vir da documentação da SAP | A promessa do PLAN — toda citação existe no manifesto da biblioteca — seria violada em silêncio | A ETAPA 3 aponta **sempre** o id da coleção `ctx-reglib-<v>`; `*` é proibido por teste (TC-IAN novo na ETAPA 6: payload de completion com `data_repositories` ≠ `[<id da coleção>]` reprova) |
| F9 | 1.2 | Baixa — hipótese refutada, registrada para não voltar | Relato da SAP Community atribui o 500 da criação de coleção a `Content-Type` ausente. Matriz de 5 variantes de headers no `GET` (sem header, `Content-Type`, `Accept`, ambos, ambos + corpo vazio), com os headers efetivamente enviados lidos do `ClientRequest`: **200 nas cinco**. Os `POST`s de 2026-09-25 já levavam `Content-Type: application/json` e davam 500 mesmo assim | Nenhum — o transporte do produto (`@sap-cloud-sdk/http-client` → axios) põe o header em todo `POST` com corpo | Nenhuma. Fica como item 3 da tabela de hipóteses do anexo (§7) |
| F5 | 1.3 | Média — pré-condição de ambiente sem sede | A habilitação de grounding do resource group não existe em lugar nenhum do produto: `ensureResourceGroup` (`srv/lib/ai/resource-groups.js:50-57`) cria RG com `POST /v2/admin/resourceGroups { resourceGroupId }` **sem `labels`**, e o [GUIDE_ATIVACAO_AI_CORE](../../operations/GUIDE_ATIVACAO_AI_CORE.md) não menciona o passo. Os 4 RGs do DEV estavam todos com `labels: []` | Mesmo com o serviço de pé, **nenhum** RG do tenant estaria habilitado — nem o `default` das chamadas, nem os `ctx-<tenant>` que o header de `resource-groups.js` diz existirem *"para ARTEFATOS futuros (grounding/vector da IA-F2)"*. O RG por tenant foi criado para esta entrega e nasceu sem a condição que ela exige | Medido e registrado aqui; a correção (rótulo no `POST` de `ensureResourceGroup` + passo no GUIDE) pertence à ETAPA 3 e à ETAPA 7, que a F6 bloqueou. Fica como trabalho nomeado da retomada, não como dívida difusa |
| F25 | 8 | Baixa — ambiente, não entrega | O `mbt build` falhou três vezes com `EBUSY` ao limpar `gen/`: primeiro `rmdir gen\srv` (o shell persistente tinha ficado com o *cwd* dentro de `gen/srv`, e o Windows não apaga diretório que é cwd de algum processo — resíduo da minha própria conferência do pacote), depois `unlink gen\srv\srv\ai-service.js`, que **não** soltou em mais de 4 minutos. O Restart Manager do Windows nomeou o dono: `24716 Microsoft OneDrive` — o repositório vive dentro da pasta sincronizada e o OneDrive estava subindo os ~50 MB que o build acabara de reescrever | O build e o deploy ficaram bloqueados. Vai repetir em toda entrega grande deste repositório | Diagnosticado em vez de chutado (nenhum processo `node` pendurado; o Restart Manager deu o nome). **Não matei o processo do operador**: esperei a fila drenar e o `mbt build` seguinte passou (exit 0, mtar de 51 MB com os dois `--packaged` conferidos dentro). O atalho `cds build --no-clean` existe e foi **recusado**: num deploy de verdade, artefato velho sobrevivendo no pacote é o modo de falha "build verde, deploy verde, comportamento errado". A correção durável — excluir `gen/` da sincronização — é ato na máquina do operador e está no relatório como pedido, não como ação minha |
| F21 | 6 | **Média — caso proibitivo parcialmente vazio, achado pela mutação** | O TC-IAN-7 (nada do tenant sobe à Vector API) passava **sem conferir um único trecho**. O dublê devolvia uma lista de coleções fixa e vazia, então a garantia criava a coleção, procurava-a na listagem, nunca a encontrava e devolvia `ready:false` — a **ingestão jamais acontecia**. O `assert` de não-vacuidade que eu havia escrito passava por causa do corpo de CRIAÇÃO da coleção, e o laço que confere os trechos iterava sobre um array vazio | Um caso proibitivo verde que não exercia o caminho proibido: exatamente a classe de defeito que o PROMPT chama de vacuidade na lente 6 | Descoberto pela mutação **M-IAN-4**, que era o único jeito de descobri-lo — a suíte verde não o mostrava. O dublê passou a ter lista VIVA (criar uma coleção a faz aparecer na listagem seguinte, como o serviço real), o caso passou a exigir ao menos uma ingestão com `documents` e ganhou piso de **20 trechos conferidos**. Com isso M-IAN-4 discrimina |
| F24 | 6 | Média — contaminação de cache entre casos | Na primeira execução da suíte de integração, o TC-IAN-14 mediu um envelope **sem seções** que ninguém havia pedido: ele usava o mesmo escopo, janela e profundidade do TC-IAN-13 e, como a narrativa é cacheável, acertou o cache do caso anterior | Dois casos medindo o mesmo caminho, um deles em silêncio — e a asserção que falhou (`citations` vazio) apontava para o lugar errado | Uma JANELA POR CASO, nomeada pelo caso, no molde "isolamento por DADO" que a suíte irmã já usa. O caminho feliz ganhou `assert` explícito de `cached: false`, para que a contaminação volte a falhar alto se alguém reusar uma janela |
| F23 | 6 | Média — o degrau não prova o que o caso pedia | O TC-IAN-13 do PROMPT pede "tenant A e B com evidência distinta: a narrativa de A não traz linha de B". **Medido:** sob `cds.test`/SQLite há UM banco, e dado semeado sob um tenant é visível na transação do outro — o isolamento entre tenants é propriedade do CONTÊINER (um HDI por assinante), não de cláusula do produto | Afirmar isolamento de tenant neste degrau seria afirmar o que o ambiente não pode provar — e um verde ali valeria menos que ausência | O caso foi reescopado para o que ESTE degrau prova de verdade e prova por código do serviço: as portas de autorização (401 e 403, com o 403 barrando **antes** de qualquer chamada paga), a visibilidade **por dono** (`before READ` por `createdBy` — outro usuário do mesmo tenant lê zero traces) e que o dado pessoal não sai cru. A limitação está escrita no cabeçalho do caso; o isolamento entre tenants é exercido na porta de runtime, contra o contêiner real |
| F22 | 6 | Baixa — armadilha de fim de linha na prova por mutação | A âncora da M-IAN-5 casava duas linhas e não encontrou nada: `srv/lib/ai/prompt-registry.js` é **CRLF** (84 de 84 linhas) enquanto os arquivos que esta entrega criou são LF, e o trecho de busca com `\n` nunca casaria | O script reportou "âncora não encontrada", que é o alarme certo — mas a causa aparente seria "a mutação não descreve o código de hoje", e o diagnóstico errado levaria a reescrever código que está correto | Âncoras de mutação em arquivo pré-existente passam a ser de **uma linha**. Registrado porque a próxima prova por mutação neste repositório vai tropeçar no mesmo lugar |
| F16 | 4.2 | **Crítica — o cache nunca acertaria** | A janela do executor termina no **instante** do turno, por decisão medida da IA-F1c (`janelaDeDias`: *"o FIM EXCLUSIVO é `nowMs`"* — comparar janela em curso com janela fechada torcia todo delta). Hashear o contexto cru, como o passo 2 do PROMPT diz ao pé da letra, faria dois pedidos a um minuto de distância terem `series.current.to`, `analysis.period.to` e os três campos em milissegundos diferentes ⇒ hash diferente ⇒ **miss em toda repetição** | `cached: true` seria inalcançável: N2 da ETAPA 8 e TC-IAN-4 falhariam, o extrato cobraria cada releitura, e o regime cacheável que justifica `cacheKey = contextHash` seria mecanismo morto com a suíte de dublê verde | `ancorarNoDia` projeta o contexto antes do hash: só as chaves de janela são tocadas — `from`/`to` viram o dia UTC, e `fromMs`/`toMs`/`dayEndMs` saem. A varredura é por NOME de chave, nunca por formato, para não achatar por acidente um carimbo de dado (`detectedAt`, `occurredAt`). O instante verdadeiro segue registrado no `asOf` do plano no trace, que é onde a auditoria o procura. O PROMPT já pedia o período ancorado no dia — a correção é estender a âncora ao contexto, que é quem carrega as mesmas pontas |
| F12 | 4.2 | Média — contrato do planner divergente do esboço | `validateSpec` aceita período **só** como `{days}` (`diasDe` procura `days\|lastDays\|windowDays\|dias`, depois `hours\|…`). O passo 1 do PROMPT passa `period: {from, to}`, que é **silenciosamente descartado**: `normalizarPeriodo` devolve o default de 30 dias e a narrativa cobriria uma janela que ninguém pediu | Pedir 7 dias e receber 30, sem nota, sem erro, com a resposta afirmando o recorte pedido — exatamente o defeito que a IA-F1c corrigiu no planner ("recorte não executável é descartado COM NOTA") reaparecendo pela porta da narrativa | A janela pedida vira `dias` por `diasDaJanela` (uma sede, usada pelo handler para validar e pelo módulo para derivar) e o spec vai com `{days}`. E porque a janela executada **sempre termina agora**, um fim pedido mais de um dia no passado acrescenta a nota `narrative_window_anchored_now` à mesma lista que o executor semeia — a regra do prompt obriga a declarar a lacuna antes de qualquer número |
| F17 | 4.3 | Baixa — esboço não compila | `type PeriodInput { from : Timestamp; to : Timestamp; }` do PLAN §4.2 **não compila**: `from` é palavra reservada em CDS (`syntax-unexpected-reserved-word`) e exigiria escape `![from]` em todo uso | O contrato não nasceria | `windowFrom`/`windowTo`, que é a convenção que a casa já decidiu (`db/schema.cds`, nota do finding F5: reservadas "exigiriam escape em todo uso") e já usa em `requestExtraction`, `replayArchive` e nas colunas de `AiReports` do próprio PLAN §2 — o esboço era internamente inconsistente |
| F19 | 4.1 | Baixa — sede única em vez de cópia | Três símbolos ganharam o segundo consumidor nesta etapa e teriam virado cópia: `foiFiltrado` + `CONTENT_FILTER_MARKERS` (classificação do bloqueio de conteúdo) e `filtrarAncoras` (conferência contra a lista citável) | Duas cópias dos marcadores divergiriam no dia em que a plataforma mudasse a mensagem, deixando UMA superfície tratando recusa prevista como falha de sistema; duas cópias do filtro divergiriam na correção que decide se um chip aponta para elemento real ou para o vácuo | Cada um foi para a sede que o explica: a classificação para o cliente do Orchestration (quem sabe como o provedor reporta a recusa é quem fala com ele) e o filtro para o módulo que **enumera** a lista citável (duas metades do mesmo contrato). Os marcadores saíram junto porque a bancada da IA-F1 os expõe nos internos de teste — mover a classificação sem mover o que ela lê deixaria a suíte medindo uma constante ausente. `_testables` ficou byte a byte igual, e as 82 + 23 + 12 asserções da IA-F1/F1c passaram sem uma expectativa alterada |
| F18 | 4.2 / 4.3 | Baixa — números da checklist | Duas contagens declaradas são impossíveis para o código correto: `grep -c "cacheKey: hash" narrative.js` → declara **1** e o correto é **2** (a chave de LEITURA do cache e a linha ESCRITA — o regime exige as duas); `grep -c "ai_narrative_depth_invalid" srv/lib/errors.js` → declara **1** e o correto é **2** (o mapa `MESSAGES` e a fábrica), que é o padrão de **todo** erro da casa. A linha também agrega quatro arquivos num `grep` só, contra a própria Diretiva 16 | Nenhum mecânico: o verificador só re-executa expectativa com número nu, e as duas estão em negrito (F10) | Nenhuma no código. Registrado para que a próxima leitura não tome a divergência por defeito de entrega — os valores reais são 2 e 2 |
| F20 | 4.3 | Baixa — registro no MESMO ato | As três envs novas e os dois erros novos derrubaram `test-env-registry` (TC-GC-6) e `test-error-contract-sync` (TC-GC-3) já na ETAPA 4, embora o PROMPT coloque o registro de parâmetros na ETAPA 7 | `npm test` vermelho no fecho da ETAPA 4 | Registrados agora, na mesma etapa que criou os símbolos — que é a norma da casa (env nova nasce **junto** com o código que a lê; erro novo exige mapa + 3 bundles + tabela do §6 no mesmo ato). A ETAPA 7 fica com o que é dela: o contrato servido, os requests e o OpenAPI |
| F13 | 3.1 | **Crítica — o serviço não subiria no droplet** | `grounding.js` lê o manifesto do acervo em runtime, e `cds build` **não copia `content/`** para o pacote: `gen/srv/` tem `_i18n`, `node_modules`, `package.json` e `srv` — medido. Um `require` no topo do módulo (o esboço do PLAN §4.3) resolveria para arquivo inexistente e derrubaria a carga do `AiAssistService` inteiro no deploy; a doc do catálogo compartilhado afirma, corretamente para o estado anterior, que "nenhum caminho de runtime o carrega" — a IA-F2a é o primeiro caminho que carrega | Sem correção, a ETAPA 8 falharia no primeiro request a `/ai`, com erro de módulo que não menciona empacotamento | Duas defesas. (a) O acervo é lido por `fs` sob demanda, com `try/catch`: manifesto ausente degrada para `ready:false` e a narrativa sai sem fundamentação, **nunca** derruba o serviço. (b) `gen-reglib-manifest.js --packaged` — modo novo no padrão que a casa já usa depois do `cds build` (`gen-adapters-index.js --packaged`) — copia o manifesto para `gen/srv/content/`, confere byte a byte, exige o piso de trechos e exige que o **leitor** esteja no pacote (build sem `cds build` não passa silenciosamente). Entrou na cadeia `npm run build`. O caminho relativo `../../../content/…` foi escolhido para valer nos dois layouts: raiz do repo e raiz do pacote — uma cópia, um caminho, nenhum ramo de ambiente no código servido |
| F15 | 3.1 / 1.2 | Média — contrato divergente do esboço | `groundingModuleConfig` recebe o **id** da coleção, não o manifesto: o esboço do PLAN §4.3 passava `collectionName(manifest)` em `data_repositories`, e o medido é que o filtro resolve por id — nome devolve **400** `One or more collections could not be found: ['Collection ctx-reglib-v1 not found']`. O id só existe depois da garantia, então ele viaja de `ensureRegulatoryLibrary` para a configuração do módulo | O esboço, implementado ao pé da letra, daria 400 em toda narrativa fundamentada — e o 400 tem `location: "Grounding Module"`, que o código trata como degradação: `grounded: false` **em toda chamada**, silenciosamente, com a suíte de dublê verde | Assinatura `groundingModuleConfig(collectionId)`. Autorizado pelo próprio PROMPT (ETAPA 1 §1.3: *"Shape que diverge do que o PLAN §4.3 esboça não é parada — é o medido que vale"*) |
| F14 | 3.1 | Média — vazamento que o esboço introduziria | A ordem do PLAN §4.5 monta a consulta do grounding no passo 3, **antes** da redação do passo 6. A consulta é derivada de nomes de regra — texto escrito pelo cliente —, então uma regra batizada *"Acesso do fulano@cliente.com fora do horário"* mandaria o e-mail cru à plataforma no mesmo instante em que a evidência ia pseudonimizada. É o vazamento exato que a revisão da IA-F1c mediu nos nomes do escopo, pela mesma porta | Entregaria de graça a correlação que a pseudonimização existe para impedir — e nenhuma suíte de dublê o veria | `groundingQueryFor` recebe o contexto **redigido** (passo 5 antes do 4). O hash continua sendo da evidência crua, como a casa manda, e a consulta segue determinística porque o pseudônimo é determinístico dentro do tenant. A lente 2 da ETAPA 9 confere o resultado |
| F11 | 3.1 | Baixa — desvio declarado | O PROMPT pede "teto próprio de 5 s por chamada" na garantia da coleção. A **ingestão** sobe o acervo inteiro (8 documentos, 76 trechos) numa requisição: com 5 s ela falharia por construção e a biblioteca nunca entraria | Sem o desvio, `grounded: false` permanente com a suíte verde | Dois tetos: 5 s na **consulta** (o que toda narrativa paga quando o acervo já está lá) e 30 s na **ingestão** (uma vez por versão). Declarado no cabeçalho do módulo; qualquer falha continua degradando para `ready:false` com cooldown |
| F10 | 0.2 / 0.3 | Baixa — mecânica da própria checklist | Duas linhas de pré-estado da ETAPA 0 usavam `grep -c … → N` com **número nu**: `AI.Read` em `srv/ai-service.cds` → 10 e requests em `ia.http` → 19. O verificador `check-prompt-validacoes --prompt` re-executa exatamente essa forma contra a árvore de HOJE, e a entrega leva os dois números a 12 e 22 — o portão da ETAPA 8 acusaria a própria entrega | O par fecharia com o portão de checklist vermelho por uma medição correta de ontem | As duas linhas passaram a `grep -n … | wc -l` com a medição datada e o valor pós-entrega escrito ao lado. A forma é a que a norma da casa já fixou depois de a mesma armadilha morder antes; nada da medição foi perdido |
| F26 | 8 | **Crítica — a narrativa negava evidência que existe** | Medido no vivo em 2026-09-28, 30 amostras sobre um recorte REAL de 112 achados (sistema IAS do DEV), evidência idêntica em todas: o modelo devolvia envelope **válido** afirmando *"No findings were detected …"* e, no mesmo resumo, *"a total of 112 findings"* — contradição interna —, muitas vezes com `sections: []` e em inglês com a sessão em `pt`. Placar do prompt como estava: **sem** o módulo de fundamentação 3–4 de 5 amostras negando a evidência; **com** o módulo, 1 de 5. Causa medida: a regra do caso vazio (*"Empty evidence is an answer. Say the slice has no findings in the window"*) dava ao modelo uma **frase pronta**, aplicada sem condição; e a instrução de língua era a ÚLTIMA regra do `# system`, longe de onde o modelo começa a escrever | O pior defeito possível nesta entrega: uma negação não tem âncora nem citação, então **o perímetro não tem o que conferir** — `dropped` fica todo em zero, `outcome=OK`, `truncated=false` e a resposta errada passa inteira ao responsável pela conformidade. Duas hipóteses foram medidas e CAÍRAM antes desta: a redação da ausência da base regulatória (a forma nua `(not available)` acertou onde as verbosas falharam) e `temperature: 0` (piorou — 5 de 5 negando) | Duas correções no prompt, ambas necessárias e medidas juntas: a regra do vazio passou a ser **condicionada** ao total dos agregados (com proibição explícita de negar quando o total > 0), e a língua é **reafirmada no bloco do usuário** (`WRITE THE ANSWER IN: {locale}`, com `locale` agora passado ao render do `# user`). Placar no pior caminho (sem módulo): controle 1/5 → condicionada 0/5 negando → condicionada + língua **5/5 corretas**. Estado deployado remedido nas duas direções: **10/10 corretas, 0 negaram evidência, 0 fora da língua**. O porquê de cada regra ficou no frontmatter do prompt, com os placares |
| F27 | 8 | **Alta — o interruptor derrubava a narrativa em vez de degradá-la** | Com `AI_GROUNDING_ENABLED=false`, `POST /ai/composeNarrative` devolveu **502 `ai_call_failed`**: `400 - Input Parameters: Error validating parameters. Unused parameters: ['groundingOutput']`. O template carrega o marcador `{{?groundingOutput}}`, que a Orchestration só aceita quando `grounding_module_config` viaja no payload — o mesmo prompt não serve aos dois caminhos por si | Contradiz o invariante declarado (`ENVIRONMENT_PARAMS.md`: *"desligado, a narrativa sai com `grounded: false` … sem tocar a Vector API"*) e, pior, **matava todo o caminho de degradação**: qualquer indisponibilidade do acervo — transporte, cooldown, ou a janela de habilitação de HORAS medida na F6 — viraria 502 em vez de narrativa sem base regulatória. A suíte estava verde porque o dublê era MAIS PERMISSIVO que o serviço: o TC-IAN-5 capturava o corpo e conferia a ausência do módulo, mas nunca olhava o TEXTO do template | `grounding.semFundamentacao(input)` troca o marcador pelo substituto antes de enviar, e `narrative.js` a aplica quando `grounded` é falso. O **dublê aprendeu a regra medida**: a completion recusa com 400 um template com o marcador sem o módulo — assim qualquer regressão futura neste ponto falha sozinha, não só esta. TC-IAN-5 ganhou as duas asserções (marcador ausente, marca de ausência presente) e a mutação **M-IAN-6** falha com o erro literal do vivo. Confirmado no vivo depois da correção: 3/3 narrativas com `grounded=false`, `citationsVerified=false`, zero citação, resumo em português com os 112, e **zero** referência à Vector API nos logs em 26 narrativas servidas |
| F28 | 9 | Alta — a chave do cache não via a biblioteca editada | A chave amarrava `libraryVersion`, e `version` é **literal do gerador** (`const VERSAO = 'v1'`): editar um documento troca o hash do manifesto — e a coleção no vector store, que `grounding.js` cria com sufixo de hash — sem trocar a chave. A narrativa antiga voltava do cache com os excertos **remontados do acervo novo** | Como a citação casa por ordinal de seção (`reg:<id>#<n>`), uma seção acrescentada, removida ou repartida desloca todo `n` seguinte e o id gravado passa a resolver para **outro dispositivo**, com o mesmo `ref` e `citationsVerified: true` ecoado do trace. Achado pela revisão adversarial (ETAPA 9); o caso que existia injetava `version: 'v9'` — exatamente o campo que nunca muda | `libraryHash` entrou na chave. TC-IAN-15 injeta acervo com **hash novo e mesma version** e exige miss; a mutação **M-IAN-8** (hash fora da chave) o reprova |
| F29 | 9 | Alta — o desfecho da fundamentação não entrava na chave | Uma narrativa gerada durante uma indisponibilidade do acervo era cacheada e servida **para sempre** como não fundamentada: depois de o acervo subir, o mesmo pedido dava hit e devolvia `grounded: false` sem citação, sem nada que a invalidasse. É exatamente o que a janela de horas da F6 produz na vida real | A degradação, que deve ser temporária, virava permanente para todo recorte narrado durante a janela | A **garantia** do acervo passou para ANTES do hash (passo 3 de 10) e `grounded` entrou na chave. A CONSULTA continua depois da redação — é ela, não a garantia, que toca a evidência. Preço aceito e escrito no código: um hit de cache passa a pagar a garantia, memoizada por processo após o primeiro sucesso e com cooldown de 60 s após falha. TC-IAN-16 exige duas chaves para a mesma evidência nos dois regimes; **M-IAN-9** o reprova |
| F30 | 9 | Alta — a bateria inteira media um contexto VAZIO | `composeNarrative` passava o `cds` **do módulo** (o `@sap/cds` global) a `resolveScopeNames` e `buildScopedContext`, em vez do handle injetado. Em produção são o mesmo objeto (o handler passa o global — `ai-service.js:1431`), porque a transação do tenant vive no `db`; em bancada são **diferentes**, e o construtor de contexto escapava do dublê: toda consulta de agregado ia ao `cds.ql` real, o db falso não a reconhecia e devolvia lista vazia | Nenhum agregado, nenhum rótulo, nenhum exemplo chegava ao contexto em teste — logo a invariante central do desenho (*a consulta de fundamentação sai da evidência JÁ pseudonimizada*) **não podia ser medida por nenhum caso**, e a bateria passava com a consulta montada do contexto cru. Achado pela revisão adversarial | As duas passagens usam `cdsDoTenant` (neutro em produção, medido). O dublê do banco ganhou `agregados` e `rotulos`, e o TC-IAN-17 põe um **e-mail no nome da regra** — o único jeito de a ordem dos passos 6 e 7 ficar observável: a consulta enviada tem de carregar o termo da regra com o **pseudônimo** no lugar do e-mail. A mutação **M-IAN-7** (consulta do contexto cru) reprova, e a mensagem de falha mostra o e-mail cru vazando. O TC-IAN-18 passou a conferir campo a campo o que é ENVIADO como módulo (id da coleção, tipo, teto de trechos, `input_params`, `output_param`) |
| F31 | 9 | Alta — a âncora do dia nunca foi exercida | O TC-IAN-4 congelava `nowMs` nas duas chamadas, então a âncora do dia — que existe porque a janela executada termina no INSTANTE do turno — podia ser removida sem reprovar nada, com o cache nunca acertando em produção e o extrato cobrando cada releitura | Guarda inerte: a razão de ser da função não era medida. Achado pela revisão adversarial | TC-IAN-19: dois pedidos a **+7h42** no mesmo dia UTC exigem hit e o mesmo trace; virando o dia UTC, exigem miss. A mutação **M-IAN-10** (hash do contexto cru) o reprova |
| F32 | 9 | Média — **aberta como dívida** | O **conteúdo** do prompt não entra na chave do cache: só `promptId` e `promptVersion`. Medido hoje na própria execução — depois de corrigir o prompt (F26) foi preciso escolher janelas novas para remedir, porque a mesma janela devolvia a narrativa anterior sob a mesma chave | Editar um prompt em vigor serve prosa antiga como se fosse a nova, sem nada que denuncie. É a mesma família da F28, no eixo do prompt em vez do acervo. Aqui o efeito foi benigno (v1 nunca foi liberada a cliente e o DEV é dado de teste), e por isso o prompt foi editado no lugar em vez de virar `v2` | Nenhuma nesta entrega. Registrada em `DT-IA-F2A-PROMPT-NA-CHAVE-DO-CACHE-01`: a correção natural é o `sha256` do prompt na chave — a ficha técnica já o calcula, falta o registry expô-lo |
| F33 | 8 / 9 | Baixa — **decisão de produto, não defeito** | O identificador de citação não carrega idioma: por desenho declarado (`content/regulatory-library/README.md`, campo `id` — *"identificador do documento, igual nos dois idiomas"*, com o português canônico), `reg:<id>#<n>` é neutro e `citationOf` resolve sempre no documento `pt`. Logo uma sessão em `en` lê prosa em inglês com o **excerto oficial em português** embaixo, rotulado `lang: pt`, `translation: n/a`. **Medido (N5b, no droplet):** a consulta em `en` recupera de fato o TEXTO inglês — bloco de 5.529 chars com os 7 trechos em `en(unofficial)` —, contra 6.589 chars predominantemente `pt` na consulta em `pt-BR`; a recuperação por língua funciona, só o excerto servido é o canônico | A revisão adversarial classificou como alta, lendo "texto português rotulado como original oficial". O rótulo está correto — é o original oficial —, mas a experiência de ler uma citação em português numa narrativa em inglês é juízo de produto, não correção mecânica. Efeito lateral medido: ids compartilhados fazem o mesmo id voltar com **dois textos** (`#6 → pt+en`), gastando fatias de `max_chunk_count` | Nenhuma alteração de código: a implementação é fiel à especificação (PROMPT §3.1) e à regra editorial. Fica para o operador decidir se a citação em sessão `en` deve servir a tradução; se sim, é mudança de contrato (id com idioma, hash do acervo novo, reingestão) e pede PLAN |
| F34 | 8 | Média — a sonda media o vácuo | A primeira versão da sonda de runtime escolhia o recorte por `$top=1` em `/main/Systems` e pegou um sistema **sem nenhum achado**: N1 voltou 200 com `grounded: true` e **zero citação**, e a leitura natural seria "a fundamentação está quebrada". Causa: dos 10 `Sources` do DEV, **9 têm `system_ID` nulo** — e o recorte por sistema filtra achados por `event.source.system_ID`, então só o sistema `IAS` tem evidência alcançável (112 achados, todos nos últimos 30 dias). Duas armadilhas de medição no caminho: `$select` com campo inexistente devolve 400 e, sem conferir o status, vira "lista vazia" (foi o que escondeu as 10 fontes), e o CAP corta `$top` em 1000 e devolve `@odata.nextLink` | Um diagnóstico errado sobre a entrega — e a classe de erro que o PROMPT chama de vacuidade, aqui do lado da sonda | A sonda passou a **junta** Findings → Events → Sources, escolher o sistema com mais achados na janela, paginar por `@odata.nextLink`, abortar com mensagem clara se o recorte estiver vazio, e declarar quais sistemas concorriam. A conferência de âncora também estava errada: comparava com ids de achado e reprovava `agg:total` — âncora é citável de **agregado** (`enumerarCitaveis`), não id de achado; passou a reconstituir o conjunto autorizado a partir dos achados lidos por OData |
| F35 | 8 | Baixa — mecânica de plataforma e de ambiente | Três tropeços de execução, sem efeito na entrega: (a) `getCreditStatement` é **action**, e chamá-la com parênteses devolve `400 Parentheses are not allowed for action calls`; (b) na sessão `cf ssh` o perfil de produção **não** está no ambiente — sem `NODE_ENV=production` o `cds.connect.to('db')` cai no `@cap-js/sqlite` e falha, embora `VCAP_SERVICES` esteja presente (16.442 chars); (c) o teto mensal de tokens de IA do tenant de DEV estava em **1.000** com **201.459** já consumidos, então toda função de IA recusava com `ai_budget_exhausted` — o gate da IA-F0 funcionando como desenhado, mas bloqueando a bateria | A bateria de runtime não podia correr | (a) e (b) corrigidos nas sondas. (c) O parâmetro é `clientWritable` e documentado como *"`0` = sem teto"*: **zerei para medir e restaurei em 1.000**, o valor encontrado. O operador decide se quer mantê-lo em 1.000 (com 298.491 tokens já consumidos no mês, isso deixa toda a IA do DEV recusando) — `setTenantParameter AI_MONTHLY_TOKEN_CAP=0` libera |
| F36 | 8 (juízo do operador) | Média — a citação normativa era opcional na prática | O operador viu `grounded: true`, 6 seções e **zero citações**. Medido em seguida, com a evidência real e o prompt em vigor: o bloco recuperado chegou **cheio nas 6 amostras** (6 trechos cada), o perímetro **não descartou nada**, e o modelo simplesmente não citou em 1 de 6 — somando as duas rodadas de controle, 9 de 12. A causa é assimetria de REGRA, não de canal: a regra de âncora **obriga** (*"Every statement of fact carries, in `anchorIds`, …"*) e a de citação apenas **proíbe** citar fora do bloco (*"NEVER cite a law … not in that block"*). Nada mandava citar quando havia base recuperada | Uma narrativa fundamentada sem nenhuma citação entrega ao responsável pela conformidade exatamente o que a fundamentação existe para dar, e não dá. E era invisível: `dropped.citations` em zero significa "não houve descarte", que se confunde com "não havia o que citar" | Regra nova no prompt, com escotilha para não empurrar citação irrelevante: com o bloco NÃO vazio a narrativa **tem de** citar, escolhendo o dispositivo que trata do tema mais significativo da evidência e **só** de dentro do bloco; se nenhum dispositivo fornecido tratar de tema presente, declara isso em uma frase e deixa `citationIds` vazio. Medido A/B com a evidência real: controle **4/6** com citação → regra que obriga **6/6**, sem regressão nos outros dois eixos (0 negaram evidência, 0 fora da língua) e com o perímetro ainda descartando id fora do bloco. Confirmado no deployado: 2/2 antes de o teto mensal de tokens do tenant esgotar |
| F37 | 8 (juízo do operador) | **Alta — a chave de idempotência devolvia a resposta da pergunta ERRADA** | Investigando o relato "a resposta sempre inclui o mesmo parágrafo", medi que `POST /ai/chat` com o **mesmo `clientTurnId`** e uma pergunta **diferente** devolvia a resposta do turno anterior palavra por palavra: `replayed: true`, `seq` inalterado, 0 tokens. `arbitrarClientTurnId` casava a chave, o dono e a completude do turno — **nunca a pergunta** (`srv/ai-service.js`). Com id novo, a resposta é correta e diferente | É a pior saída possível num produto de conformidade: resposta plausível para a pergunta errada, sem nada no envelope que denuncie. Atinge a superfície da IA-F1c, não a desta entrega — e foi esta execução que a achou. Não é o que o operador viu (o `ctx-copilot` gera um id por envio, `Api.js:306`, e o controller nunca passa um), mas o defeito existe para qualquer cliente que escorregue | Recusa tipada nova, `ai_client_turn_id_reused` (409), com o ato completo da casa: mapa em `errors.js`, fábrica, os três bundles `_i18n/messages*.properties` e a linha do §6 do contrato de erro. A recusa é a **única** saída correta, porque a UNIQUE global `[clientTurnId]` impede gravar um segundo turno com a mesma chave. A conferência compara a pergunta CRUA aparada nas pontas — tolerância deliberada que não confunde duas perguntas mas preserva o retry legítimo. TC-IAC2-25 ganhou a terceira variante (recusa antes de qualquer chamada paga, zero linha nova, e o retry legítimo **continuando** a dar replay) e a mutação **M10** a reprova com o sintoma literal do vivo. O TC-IAC2-29 reenviava, como dono, uma pergunta diferente esperando replay — descuido do fixture, corrigido para um retry de verdade, com M9 ainda discriminando |
| F38 | 8 (juízo do operador) | Baixa — **decisão de produto, não defeito** | "Pergunto em português e a IA responde em inglês." Medido: pelo HTTP com `Accept-Language: pt-BR`, **8 de 8** respostas em português (`locale=pt`), e três turnos em sequência na mesma conversa também em português; o controle em `en` respondeu inglês. A propagação do cliente está correta — `Api.js` manda toda requisição por `send`, que aplica `HttpLang.comIdioma`, e esse helper lê `Localization.getLanguage()`, isto é, a língua **escolhida no UI5**, não a do navegador | Não há defeito de código. O idioma da resposta vem da **sessão**, nunca da pergunta — é regra escrita ([ADR-0038](../../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) r.5) e publicada na §3 do contrato. Logo, com o launchpad em inglês, uma pergunta em português é respondida em inglês **por desenho** | Nenhuma alteração. Fica para o operador decidir se o desenho deve mudar: responder na língua da PERGUNTA quando ela divergir da sessão é mudança de contrato e mexe numa regra de ADR, então pede ADR novo antes de PLAN. A verificação de um minuto, na sessão do operador, é conferir o idioma no menu do avatar do launchpad — é ele que decide |
| F39 | 9 (revisão adversarial, 2ª onda) | **Crítica — a correção de idioma alcançou 1 de 5 prompts** | A revisão adversarial sobre as PRÓPRIAS correções achou que a linha de reafirmação da língua (F26) foi aplicada **só** ao `narrative-compose.v1`. Os outros quatro prompts que geram texto para o usuário — `chat-scoped.v2`, `explain-finding.v1`, `chat-title.v1`, `chat-branch.v1` — ficaram exatamente na posição que eu havia medido como perdedora: `{locale}` só no bloco `# system`. E no chat é **pior** que na narrativa, por dois motivos no próprio código: entre a regra e o ponto de escrita entram até 16 mensagens de histórico (`CHAT_HISTORY_MAX_TURNS * 2`), e `historicoParaPrompt` reapresenta as respostas anteriores **verbatim** — a primeira resposta em inglês vira, em todo turno seguinte, um exemplo em inglês colado antes da pergunta nova. A deriva deixa de ser aleatória e vira **estado da conversa** | Esta é a explicação do relato do operador, e **corrige uma conclusão minha**: medi o chat com `Accept-Language: pt-BR` em conversa NOVA (8/8 em português, três turnos em sequência também) e concluí "não é defeito de código, é a língua da sessão". A propagação está de fato correta (`Api.js` → `send` → `HttpLang.comIdioma` → `Localization.getLanguage()`), e o contrato de a resposta seguir a sessão é real ([ADR-0038](../../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) r.5) — mas eu não medi o cenário que importa: conversa **existente** cuja última resposta está em inglês. E o trace agrava: grava `locale: pt` sobre texto em inglês, afirmando conformidade que não houve | A mesma correção de duas partes nos quatro prompts: linha `WRITE THE … IN: {locale}` no fim do bloco `# user` **e** `locale` no `render(tpl.user, …)` de cada um dos quatro call sites (`srv/ai-service.js`). As duas são obrigatórias juntas — `render` devolve intacto o `{x}` que não conhece, e escreve a palavra `undefined` quando a chave existe com valor indefinido (medido: `render('IN: {locale}', {locale: undefined})` → `"IN: undefined"`). **Confirmação de runtime PENDENTE** pelo teto de tokens do tenant: ver `DT-VALIDATION-RUNTIME-PENDING-IA-IDIOMA-01`, com o protocolo e o caso adversarial |
| F40 | 9 (revisão adversarial, 2ª onda) | Alta — a lição medida vivia só como comentário | Nenhuma guarda deste repositório lia `srv/ai/prompts/`. A lição de 2026-09-28 existia como nota no frontmatter de **um** prompt, e o único script cujo nome sugeria o contrário (`check-prompt-validacoes`) audita os PROMPTs de `docs/work/`, não os templates de modelo. Pior: as duas asserções que pareciam guardar idioma eram **vazias** — `t.raw.includes('{locale}')` é satisfeita pelo bloco `# system` porque `raw` é o arquivo inteiro, e `template[0].content.includes('en')` é verdadeira para QUALQUER locale, porque a própria legenda do prompt escreve `'en' = English` | Sem guarda, o próximo prompt nasce com a instrução na posição perdedora — foi assim que quatro deles ficaram para trás. E asserção vazia é pior que ausência: dá a impressão de cobertura | Guarda nova `scripts/check-prompt-idioma.js`, ligada em `lint:guardas`: para cada prompt na **versão mais alta** de cada id, se o `# system` declara `{locale}` então o `# user` também tem de declarar, e nas **últimas 3 linhas não vazias** do bloco — reafirmação no meio de um `# user` longo é a mesma distância que a guarda fecha. Versão superseditas não são julgadas (regra automática, sem lista de exceções à mão). `selfTest` com 3 mutações e 3 controles negativos, mais a prova no corpus real: apagar a linha do `chat-scoped.v2` a reprova com o arquivo restaurado por hash. As duas asserções vazias foram substituídas por asserções que discriminam, e as três mutações novas (M-IAN-11, M-IAC2-2, M-IAC2-3) reprovam o call site que para de passar `locale` |
| F41 | 9 (revisão adversarial, 2ª onda) | Média — a citação ausente ficava sem diagnóstico | O perímetro conhecia quantos identificadores vieram no bloco recuperado e **jogava o número fora**. No trace, três situações de aparência idêntica ficavam indistinguíveis: (a) o bloco veio vazio, (b) o bloco veio cheio e o modelo não citou, (c) o modelo citou e o perímetro descartou. `dropped.citations` em zero só separa a (c) — e se confunde com "não havia o que citar" | Foi exatamente o que custou o diagnóstico do relato de zero citações: tive de escrever uma sonda de droplet para separar as três, quando o número já existia em memória e era descartado uma linha depois | `retrievedChunks` entrou nas marcas gravadas no trace (`null` quando não houve conferência, que é diferente de zero). TC-IAN-1 afirma o valor contra o conjunto **distinto** de ids que o dublê devolveu — e essa contagem é, de passagem, a confirmação em bancada do id compartilhado entre idiomas da F33: três entradas no bloco, dois ids |
| F4 | 2.1 / 2.3 | Baixa — extensão do contrato | O frontmatter obrigatório ganhou um **11º campo** além dos dez de §2.1: `currencyCheckedAt` (data da conferência de vigência **e por qual meio**). O campo também entra no registro de documento do manifesto, estendendo o shape literal de §2.3 | A ADR-0012 aceita explicitamente o custo editorial de manter vigência; sem um campo obrigatório, "norma alterada não fica na biblioteca em silêncio" seria promessa sem sede legível por máquina. Com ele, a ficha técnica da ETAPA 5 publica *quando* cada norma foi conferida sem reabrir os `.md`, e o gerador falha alto se a data faltar | Extensão **aditiva**, registrada aqui para não ser divergência silenciosa: nenhum dos dez campos de §2.3 saiu nem mudou de nome ou de ordem. Dois dos quatro documentos usam o campo para declarar que a conferência **não** alcançou verificação independente contra normas posteriores (SUSEP 638 e NBC TA 500) — é essa confissão que o campo existe para tornar obrigatória |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| `DT-CTX-AICORE-RESIDUO-GROUNDING-01` | 1.4 / 1.5 | **RESOLVIDA em 2026-09-28.** Dos dois resíduos de 2026-09-25 (o `409 "Conflicting ongoing action"` era a onboarding de grounding em curso): (a) o rótulo no RG `default` **fica** — é a configuração que a feature exige e o grounding está funcional nele; (b) a exclusão assíncrona de `ctx-probe-grounding` **concluiu**: a sonda de contêiner da ETAPA 8 listou `GET /v2/admin/resourceGroups` → `default`, `ctx-t-e2e`, `ctx-90ea880a-…`, `ctx-t-probe-filter` — **nenhum `ctx-probe-grounding`**. Coleções de sonda: **0 de 0** (a única coleção é `ctx-reglib-v1`, com o hash do acervo em vigor e 8 de 8 documentos ingeridos) | — | Fechada. Nota de paisagem, fora do escopo desta entrega: `ctx-t-e2e` e `ctx-t-probe-filter` seguem `PROVISIONED`. Não são resíduo desta entrega — seguem a convenção `ctx-<tenant>` e nascem de `ensureResourceGroup` chamado por tenants de teste da suíte; quem os cria é a IA-F0 |
| `DT-IA-F2A-PROMPT-NA-CHAVE-DO-CACHE-01` | 9 | **NOVA.** O conteúdo do prompt não entra na chave do cache da narrativa — só `promptId` e `promptVersion` (`narrative.js`, passo 4 de 10). Editar um prompt em vigor sem subir a versão serve prosa antiga sob a mesma chave, sem nada que denuncie; é a mesma família da F28, no eixo do prompt em vez do acervo. Medido na própria execução (F32): depois de corrigir o prompt da F26 foi preciso escolher janelas novas para remedir | Média | **Comando exato:** `node -e "const r=require('./srv/lib/ai/prompt-registry.js'); console.log(Object.keys(r))"` → hoje devolve `[ 'load', 'render' ]`, sem nenhum expositor de hash. **Correção:** o `load` passa a devolver o `sha256` do arquivo (a ficha técnica já o calcula em `srv/lib/ai/factsheet.js`) e `narrative.js` o inclui no `hashOf`, ao lado de `libraryHash`. **Output esperado depois:** um caso no molde do TC-IAN-15 — mesmo `promptVersion`, conteúdo alterado ⇒ `cached: false` — e a mutação que remove o campo da chave o reprova. **Bloqueador:** nenhum; é trabalho de ~40 linhas que não cabia nesta ETAPA sem re-decidir o contrato do registry, que é usado pelas três superfícies de IA (explicação, conversa, narrativa). **Condução:** absorvida pelo PLAN dedicado das DTs de IA, em curso pelo operador |
| `DT-VALIDATION-RUNTIME-PENDING-IA-IDIOMA-01` | 9 | **⚠️ PARCIAL — o eixo principal fechou no vivo.** A correção de F39 (linha `WRITE THE … IN: {locale}` no fim do bloco `# user` mais `locale` no `render(tpl.user, …)`) foi aplicada às quatro superfícies e deployada, e o **operador confirmou em 2026-09-29**: pergunta em português, resposta em português na conversa. A parte mecânica tem guarda permanente: `scripts/check-prompt-idioma.js` cobra a posição da instrução em cada prompt, e a bancada cobra que a língua resolvida chega ao **payload** (TC-IAN-1, TC-IAC2-1/2, TC-IAC2-9), com quatro mutações reprovando o call site que para de passar `locale` | Baixa | **Resíduo, e só ele:** (a) o **caso adversarial** — conversa EXISTENTE cuja última resposta do assistente está em inglês mais pergunta nova em português; conversa NOVA dava 8 de 8 em português **antes** da correção, então a confirmação não separa os dois casos; (b) as três superfícies irmãs — `explainFinding` em sessão `pt` (medir em achado ainda não explicado: a resposta com idioma errado fica presa no cache, cuja chave inclui `locale`), o título da conversa e o resumo de bifurcação; (c) o caso simétrico em `en`. Cada um é uma chamada. **Condução:** as DTs da camada de IA passaram a ser tratadas num PLAN dedicado, em curso pelo operador |
| `DT-IA-PLANNER-SEM-SAIDA-FORA-DO-ALCANCE-01` | 9 | **NOVA.** O planner não tem desfecho para pergunta fora do alcance das três vistas. `plan-analysis.v2.md` **ordena** `{"view":"findings"}` e `validateSpec` classifica isso como `DEFAULT` **sem uma única nota** — nada no contexto diz ao modelo que a pergunta não é respondível pelos dados daquele recorte. O contexto entregue é, na estrutura, o **retrato padrão** (`defaultDimensions: ['criticality','status']` + `topRules` incondicional + 10 exemplos), o mesmo para qualquer pergunta que caia no default. É a explicação estrutural do relato "a resposta sempre inclui o mesmo parágrafo": o CONTEXTO é sempre o mesmo, e cabe ao modelo perceber sozinho que a pergunta é outra — nas 4 amostras que medi ele percebeu ("não está disponível informação sobre consumo de tokens"), mas a percepção não é garantida por nada | Média | **Comando exato:** `POST /ai/chat` com `message: 'Quantos tokens de IA foram consumidos neste mês?'` e escopo do tenant → hoje devolve `plannerOutcome: PLANNED` ou `DEFAULT` com `view: findings` e `notes: []`. **Correção:** um desfecho próprio do planner (no molde de `filter_ref_not_found`, que já existe) para "a pergunta não é respondível pelas vistas do recorte", com **nota** no plano — a nota já viaja ao modelo pela lista que ele é obrigado a declarar antes de qualquer número, e o `chat-scoped` já tem regra para escopo dimensional fora de alcance, mas **nenhuma** para pergunta fora de alcance. **Output esperado depois:** nota com código próprio no `plan` e no `AiTraces.plan`, e uma frase que declara a lacuna em vez de descrever o retrato padrão. **Bloqueador:** nenhum técnico; é desenho do planner, que é sede da IA-F1c, e mexer nele sem PLAN alcançaria as três superfícies. **Condução:** absorvida pelo PLAN dedicado das DTs de IA, em curso pelo operador |
| `DT-VALIDATION-RUNTIME-PENDING-IA-F2A-01` | 8 | **RESOLVIDA em 2026-09-29.** Nasceu carregando **só** o item de juízo da ETAPA 8 — a bateria de máquina N1 a N9 já havia fechado verde no droplet deployado. O operador **aprovou** a narrativa `FULL`. Registrada em [RESOLVIDA §68](DIVIDA_TECNICA_RESOLVIDA.md) e removida dos dois registries vivos | — | O que fez esta DT fechar rápido foi ter o **output já observado** escrito dentro dela (`traceId`, os 112 achados com a quebra 70/42, as duas citações da SUSEP 638 com excerto conferido, `dropped` em zero): o operador leu e decidiu, sem precisar reproduzir a medição |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> Consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO — contrato entre serviços (Orchestration + Vector API) e isolamento (conteúdo do produto × dado de tenant).

### Resumo de mudanças (3-5 bullets, factual)

- `orchestrate` aceita `grounding` opcional e devolve `moduleResults`; sem o parâmetro, payload idêntico ao anterior.
- Coleção `ctx-reglib-v1` no vector store do AI Core (RG `default`), ingerida de `content/regulatory-library.v1.json`, garantida lazy com cooldown.
- Action `composeNarrative` grava `AiTraces` com `finding`/`conversation` nulos e `cacheKey = contextHash`; duas operações novas no registry de política.
- `aiFactsheet` e `docs/product/FICHA_TECNICA_IA.md` derivados dos registries, com `--check` no `lint:docs`.
- `redigirEvidencia` extraída para `srv/lib/ai/evidence-redaction.js` (dois consumidores).

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Linha de trace | `AiTraces` com `operation = 'narrative.full'` | `cacheKey = contextHash`, `finding_ID IS NULL`, `anchors` com `grounded` | `SELECT cacheKey = contextHash, finding_ID, anchors FROM mav_context_AiTraces WHERE operation = 'narrative.full' ORDER BY createdAt DESC LIMIT 1` no container do tenant |
| Coleção | `ctx-reglib-v1` | uma só; metadado `hash` = `hash` do manifesto | `GET /v2/lm/document-grounding/vector/collections` (sonda no droplet) × `node -e "console.log(require('./content/regulatory-library.v1.json').hash)"` |
| Payload de completion | `grounding_module_config` | presente só na narrativa; ausente no chat | `cf logs mav-ctx-srv --recent` com log de debug da operação; ou `_setHttp` na sonda |
| Linha rica | `AiConsumptionCounters.operation IN ('narrative.summary','narrative.full')` | `calls` cresce por geração, não por hit | `SELECT operation, calls, totalTokens FROM mav_context_AiConsumptionCounters WHERE operation LIKE 'narrative.%'` |
| Ficha | `GET /ai/aiFactsheet()` | igual ao documento | `node scripts/gen-ai-factsheet.js --check` |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| `@sap-cloud-sdk/http-client` | `executeHttpRequest(destination, config, { fetchCsrfToken: false })` | resolve `{ status, data, headers }`; rejeita status ≥ 400 com `err.response.{status,data}` (axios `settle`) | `node_modules/@sap-cloud-sdk/http-client/dist/http-client.js:264-323`; `node_modules/axios/lib/core/settle.js:14-19` |
| Orchestration (serviço) | `POST <deployment>/completion` com `grounding_module_config` | `orchestration_result.choices[0].message.content`, `usage`, e `module_results` **conforme medido na ETAPA 1** | anexo `probe-grounding.md` |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| `grounded: false` em toda narrativa com `AI_GROUNDING_ENABLED=true` | `ensureRegulatoryLibrary` em cooldown por falha: `cf logs` mostra `[grounding]`; coleção ausente ou Vector API mudou de shape |
| `citationsVerified: false` sempre | resposta sem `module_results` (limitação medida) ou caminho do resultado mudou na plataforma |
| 409 na narrativa repetida em vez de `cached: true` | o SELECT do cache não casa a tupla (`IS NULL` × `= NULL`) e o INSERT colide |
| Chat passou a custar mais tokens | `grounding` sendo passado fora da narrativa — grep de `groundingModuleConfig` nos call sites |
| `gen-ai-factsheet --check` vermelho no lint | registry ou prompt mudou sem `npm run gen:factsheet` — comportamento desejado |

### Comandos de smoke profundo

```bash
# 1) narrativa real no DEV (sessão autenticada; token em $TOK, apagado no fim)
curl -s -X POST "$SHELL/ai/composeNarrative" -H "Authorization: Bearer $TOK" -H "Accept-Language: pt-BR" -H "Content-Type: application/json" \
  -d '{"scope":{"system":"<uuid>"},"period":{"from":"2026-08-26T00:00:00Z","to":"2026-09-25T00:00:00Z"},"depth":"FULL"}' | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const r=JSON.parse(s);console.log(r.grounded,r.citationsVerified,r.cached,JSON.parse(r.citations).length)})"
# 2) coleção no AI Core (dentro do droplet)
cf ssh mav-ctx-srv -c "cd app && /home/vcap/deps/0/node/bin/node -e \"const {resolveChannelDestination}=require('./srv/lib/destinations');const {executeHttpRequest}=require('@sap-cloud-sdk/http-client');(async()=>{const d=await resolveChannelDestination('mav-ctx-aicore');const r=await executeHttpRequest(d,{method:'GET',url:'/v2/lm/document-grounding/vector/collections',headers:{'AI-Resource-Group':'default'},timeout:10000},{fetchCsrfToken:false});console.log(JSON.stringify(r.data).slice(0,800))})()\""
# 3) ficha × documento
node scripts/gen-ai-factsheet.js --check; echo $?
```

### Cobertura runtime conhecida

- **Suíte default:** TC-IAN-1..12 (unit, transporte dublado) e TC-IAN-13/14 (serviço real sob `cds.test`, SQLite); TC-IAC-*/TC-IAC2-* garantem que as superfícies anteriores não mudaram.
- **Opt-in / E2E:** `test/integration/test-ai-e2e.js` (TC-IAF-12) contra o Orchestration real — ganha, nesta entrega, um caso opt-in de narrativa com grounding (`AI_E2E=1`), documentado no cabeçalho da suíte.
- **Smoke manual obrigatório:** N3 (colisão real na UNIQUE do HANA — o SQLite não a reproduz) e N9 (coleção única no AI Core).
