# PROMPT — Adoção do golden path de IA, irmão 2 de 3: a conformidade do código da camada

**Ref:** [PLAN_CTX_IA_ADOCAO_GOLDEN_PATH.md](PLAN_CTX_IA_ADOCAO_GOLDEN_PATH.md) §3.4–§3.8, §3.10, §3.11, §4.1–§4.8, §5.1–§5.3, §6, §7, §8 (PROMPT irmão 2) e §10.2–§10.5 — fonte da verdade das decisões; este PROMPT executa, não re-decide. Norma: [ai-capabilities.md](../../standards/ai-capabilities.md) §2.4, §2.7, §6.2, §6.5 e §8.4. Irmão 1: [done/PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_NORMA.md](PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_NORMA.md). Contrato servido: [07_IA_Copiloto.md](../../api/07_IA_Copiloto.md); operação: [RUNBOOK_IA_COPILOTO.md](../../operations/runbooks/RUNBOOK_IA_COPILOTO.md).
**Pré-requisito:** a entrega do PROMPT NORMA no working tree, ainda sem commit — git é do operador —, e no DEV desde o deploy de 2026-10-08 (droplet com `policyHash` `56f0b87d6af57453…`).
**Resultado:** toda operação do registry leva `model_version` pinado na versão medida na ETAPA 0, e a identidade `gpt-4o-mini@<versão>` aparece nas respostas, em `AiTraces.model`, na chave de `AiConsumptionCounters` e no log de cada chamada, com o `request_id` do provedor; cada superfície — explicação, turno, narrativa e preparo de bifurcação — grava uma linha com a lista `generations`, inclusive quando a chamada falha (`outcome: FAILED`, `cacheKey` igual ao ID, sem ocupar o cache); o modelo entra na chave de cache da explicação e da narrativa; `conversationStats` conta só turnos concluídos; `AI_DISABLED_CAPABILITIES=<ID>` mais reinício devolve `503 ai_capability_disabled` naquela capacidade e mantém as outras respondendo; `@PersonalData` nas três entidades de IA, com zero eventos de auditoria medidos; `DT-CTX-AI-OUTCOME-FAILED-01` e `DT-CTX-AI-TRACE-PROMPT-DO-PLANNER-01` fechadas e `DT-CTX-IA-ALERTA-ANTES-DO-TETO-01` aberta, aguardando decisão.

**Categoria:** CRÍTICO — persistência transacional (coluna nova, linha de falha em transação própria), contrato entre serviços (formato de `model`, erro novo, coluna nova na projeção `AiTraces`) e regime de cache. A seção `ATALHO DE VALIDAÇÃO PROFUNDA` fica, ao final.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; a referência estrutural é `srv/lib/ai/orchestration.js:105-163` (classificadores do erro da porta de modelo: `foiFiltrado`, `usageDeErro`) e a gravação em transação curta de `srv/ai-service.js:877-890`.
2. **Zero breaking changes** — As actions, os tipos e os códigos de erro existentes ficam; o campo `model` das respostas muda de formato (de `gpt-4o-mini` para `gpt-4o-mini@<versão>`), mudança que o PLAN aceita (R4) e que nenhuma tela compara. Kill-switch novo: `AI_DISABLED_CAPABILITIES`. Os interruptores por operação que existem (`AI_CHAT_TITLE_GENERATED`, `AI_CHAT_BRANCH_SUMMARY_GENERATED`, `AI_GROUNDING_ENABLED`) seguem com o papel que têm.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em 2026-10-08; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, tabela de banco, módulo `require()`ado, env var ou recurso externo citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — API de framework (CAP/OData/UI5) prescrita fora do padrão já provado no repo exige smoke descartável ou link de evidência antes de entrar em caminho de produção.
7. **Contrato de retorno de lib externa** — `node_modules/@sap-cloud-sdk/http-client/dist/http-client.js:322-323` (versão 4.8.0): `function executeWithAxios(request) { return axios_1.default.request(mergeRequestWithAxiosDefaults(request)); }` — a resposta é a do axios (`resp.data` é o corpo; o identificador do provedor, quando vem, é `resp.data.request_id`), e o erro HTTP é o do axios (`err.response.status`, `err.response.data`), que é de onde `usageDeErro` (`srv/lib/ai/orchestration.js:150-163`) já lê o consumo da chamada reprovada e de onde o identificador da falha sai (`err.response.data.request_id`). A ETAPA 0.4 mede a presença dos dois no Orchestration real.
8. **Nenhuma transação atravessa a chamada ao modelo** — a linha de falha e a linha do preparo de bifurcação gravam em `cds.tx({ tenant })` curta e própria, aberta **depois** de a chamada terminar; se a gravação falhar, loga e o erro original sobe intacto (PLAN §3.6, regra 3). `npm run lint` roda `check-tx-fronteira`.
9. **Portão não é geração** — recusa do teto (`ai_budget_exhausted`) e recusa por desligamento (`ai_capability_disabled`) não deixam linha nem item em `generations` (PLAN §3.6, regra 1). Quem classifica o erro é `orchestration.js` (`desfechoDaChamada`, ao lado de `foiFiltrado`): `srv/ai-service.js` não cita `ai_budget_exhausted` e mantém a linha `if (!foiFiltrado(e)) throw e;` — é o que o `TC-IAC-9` (`test/lib/test-ia-copiloto.js:395-398`) exige.
10. **A identidade é uma função** — `identidadeDoModelo(policy)` monta `modelo@versão`; nenhum `@` montado fora dela e nenhum literal de versão fora de `srv/lib/ai/model-policy.js` (TC-IAGP-13).
11. **Teste acoplado a decisão que o PLAN muda** é reescrito na MESMA ETAPA que muda o comportamento, com a regra do PLAN citada no comentário do caso — nunca afrouxado, nunca apagado (P4). Lista fechada: `test/lib/test-ai-fundacao.js:178` (nome do modelo), `TC-IAN-8` (`test/lib/test-ia-narrativa.js:525`, hash congelado do corpo), `TC-IAC2-40` (`test/lib/test-ia-conversa.js:2799`, zero linhas depois de falha), `TC-IAC2-42` (`:3395`, consulta do cache da explicação sem `cacheKey`) com o catálogo de mutações M-C1 a M-C8 do cabeçalho (`:131-140`), e `TC-BRC-1` (`:3945`, preparo que não grava linha). Teste que quebrar fora desta lista é **PARE**: o comportamento mudou onde o PLAN não previu.
12. **Sonda no droplet** — script no scratchpad da sessão, levado por stdin ao `mav-ctx-srv`, nunca no repositório; o `@cap-js/audit-logging` imprime o `client_secret` numa linha de erro `401 invalid_client`, então a saída da sonda vai filtrada para os findings; o que a sonda cria de visível ao usuário (a conversa do turno) sai no `finally`, pelo `deleteConversation`.
13. **Credencial só em variável de ambiente** — a chave do AI Core do E2E entra por `cf service-key` dentro do mesmo comando, nunca em arquivo, log ou linha repetida.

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

O irmão 1 deixou a governança no lugar: a norma, as três fichas em `Construção`, a trava dos prompts e a guarda `npm run lint:ai` na cadeia `lint:docs`, o campo `capability` em cada operação do registry e a paridade registry × fichas. Este irmão muda o **comportamento** da camada para cumprir o que a norma exige do código: versão pinada e identidade, registro de toda geração, modelo na chave de cache, desligamento por capacidade e anotação de dado pessoal. O irmão 3 (AVALIACAO) mede o `S1` que este deixa no DEV.

A ETAPA de avaliação e snapshot do PROMPT_GUIDE §5.6 é a do irmão 3, por decisão do PLAN (§3.2): aqui nenhum prompt muda, e o modelo efetivo é o servido hoje, só que pinado (P3, conferido na ETAPA 0.4). As fichas seguem em `Construção`, sem snapshot, e `npm run lint:ai` cobra delas o desenho completo.

O que a derivação mediu e que o PLAN não diz, resolvido aqui pelo caminho conservador (findings F1 a F8):

- `srv/lib/ai/analysis-planner.js` entra no escopo: o plano é gerado lá, e `planAnalysis` engole qualquer erro (`:374`) e devolve só consumo por `usageOut` (`:367-370`). Sem um canal próprio, a lista `generations` do turno não teria desfecho nem identificador do plano (PLAN §3.6).
- Duas linhas de documentação mudam de ETAPA: a do erro em `docs/api/00_Contrato_de_Erro.md` (cobrada por `test/lib/test-error-contract-sync.js`) e a do knob em `docs/runtime/ENVIRONMENT_PARAMS.md` (cobrada pelo `TC-GC-6` e por `check-env-params`) entram na ETAPA 3, junto do código, e não na de documentação.
- A projeção `AiAssistService.AiTraces` publica `*` (`srv/ai-service.cds:50-54`): `generations` aparece em `/ai/AiTraces`, o OpenAPI gerado muda (`npm run gen:openapi`) e o §8 do contrato ganha a coluna.
- A linha do preparo de bifurcação existe quando o preparo **chamou** o modelo: com `AI_CHAT_BRANCH_SUMMARY_GENERATED=false` ou transcript vazio não há geração a registrar, e o preparo responde como hoje.
- `plan.plannerModel` (`srv/ai-service.js:1230`) continua com o nome do modelo: a identidade completa de cada geração do turno vai em `generations`, e o `ChatResult.plan` não muda de contrato.
- A consulta 1 do runbook marca como cacheável a linha com `CACHEKEY = CONTEXTHASH`; com o modelo na chave da explicação isso deixa de valer, e o critério passa a ser `CACHEKEY <> ID`.

---

## ETAPA 0 — Re-validação de premissas e medição da versão (Complexidade: Média — bloqueador)

**Arquivos:** somente leitura (mais o scratchpad da sessão para a sonda).

PLAN e PROMPT redigidos em 2026-10-08. Se a execução ocorrer depois de 2026-10-15, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisito — o irmão 1 entregue e servido

- [ ] `ls docs/work/done/PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_NORMA.md docs/ai/FICHA_EXPLICAR_ACHADO.md srv/ai/prompts/prompts.lock.json` → os três existem.
- [ ] `grep -n "capability: '" srv/lib/ai/model-policy.js` → as sete operações (`:53`, `:84`, `:99`, `:126`, `:145`, `:169`, `:180`); `grep -n "'ai.ping'" srv/lib/ai/model-policy.js` → sem saída.
- [ ] O droplet serve o NORMA — o comando do 0.5 de `done/PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_NORMA.md` → `policyHash` `56f0b87d6af57453…`, `ops` 7. Divergência é **ABORTAR**: o DEV não serve o que este PROMPT parte.

### 0.2 Ancoragem no alvo

- [ ] `grep -n "^async function orchestrate\|const policy = policyOf\|checkBudget\|llm_module_config\|metering.record\|return { content" srv/lib/ai/orchestration.js` → `:249`, `:264`, `:270`, `:298`, `:328`, `:364`, `:392`; o log em `:391`; o caminho de erro em `:316-337`, com `usageDeErro` em `:322`.
- [ ] `grep -n "^function foiFiltrado\|^function usageDeErro\|^function detailOf\|^module.exports" srv/lib/ai/orchestration.js` → `:105`, `:150`, `:166`, `:395`.
- [ ] `grep -n "^const POLICY\|^function policyOf\|^module.exports" srv/lib/ai/model-policy.js` → `:50`, `:192`, `:196`; `grep -n "model_version" srv/lib/ai/model-policy.js` → sem saída.
- [ ] `grep -n "this.on('explainFinding'\|this.on('chat'\|this.on('composeNarrative'\|this.on('conversationStats'\|this.on('prepareBranch'" srv/ai-service.js` → `:786`, `:896`, `:1433`, `:1472`, `:1533`.
- [ ] Explicação: chave da consulta em `srv/ai-service.js:804-807`, comentário que a justifica em `:796-803`, `orchestrate` em `:844`, `if (!foiFiltrado(e)) throw e;` em `:846`, `model` do trace em `:855`, `cacheKey: contextHash` em `:862`, gravação em `:877-890`.
- [ ] Turno: fast-path de idempotência em `:908-925`; título disparado em `:1018-1020`; `planAnalysis` em `:1033-1035`; resposta em `:1140-1150`; `traceDoTurno` em `:1199-1253` (`model` em `:1204`, `cacheKey: traceId` em `:1214`, `plannerModel` em `:1230`, somas em `:1246-1249`).
- [ ] `conversationStats`: consulta em `:1491-1493`. `prepareBranch`: geração em `:1566-1571`, resposta em `:1579-1588`. `gerarTitulo` em `:419-454`; `gerarResumoDeBifurcacao` em `:494-521`; `_testables` em `:665-669`.
- [ ] `grep -n "chaveDeCache\|ai/desligamento\|desfechoDaChamada\|generations" srv/ai-service.js srv/lib/ai/orchestration.js srv/lib/ai/narrative.js srv/lib/ai/analysis-planner.js` → sem saída (símbolos novos).
- [ ] Narrativa: `hashOf` em `srv/lib/ai/narrative.js:306-315`, chave em `:320-323`, `orchestrate` em `:352-357`, falha em `:359`, trace em `:418-432`; `hashOf` canônico em `srv/lib/ai/context-builder.js:58`.
- [ ] Planejador: `planAnalysis` em `srv/lib/ai/analysis-planner.js:345`, `orchestrate` em `:358-366`, `usageOut` em `:367-370`, `catch` em `:374-379`.
- [ ] Erros: `ai_budget_exhausted` e `ai_call_failed` em `srv/lib/errors.js:156-157`, fábricas em `:619-631`, `asError` em `:989`; `grep -n "^ai_budget_exhausted=" _i18n/messages.properties _i18n/messages_en.properties _i18n/messages_pt.properties` → a linha `:140` nos três.
- [ ] Schema: `AiConsumptionCounters` em `db/schema.cds:985` (`model` chave em `:988`), `AiTraces` em `:1020` (`model` em `:1048`, `cacheKey` em `:1075`, `outcome` em `:1078`, `plannerOutcome` em `:1091`), UNIQUE `cache` em `:1099`, `AiConversations` em `:1130`, `AiMessages` em `:1173`; `db/data-privacy.cds` com a anotação de `Events` em `:38-44`.
- [ ] Ficha técnica: `KNOBS` em `srv/lib/ai/factsheet.js:65-81`, operações em `:114-118`; tabela das operações em `scripts/gen-ai-factsheet.js:91-92`, fixture em `:214-217`.
- [ ] Testes acoplados (Diretiva 11): `test/lib/test-ai-fundacao.js:178`, `:200-210` (TC-IAF-3); `test/lib/test-ia-narrativa.js:525-551` (TC-IAN-8); `test/lib/test-ia-copiloto.js:395-398` (TC-IAC-9); em `test/lib/test-ia-conversa.js`, `:2799`, `:3395`, `:3945` e o catálogo `:131-140` (ler com `grep -an`: o arquivo tem bytes que o `grep` trata como binário).
- [ ] Dívidas: `grep -n "DT-CTX-AI-OUTCOME-FAILED-01\|DT-CTX-AI-TRACE-PROMPT-DO-PLANNER-01" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md docs/debt/DIVIDAS_PENDENTES.md docs/api/07_IA_Copiloto.md` → CONSOLIDADA `:226` e `:266`, PENDENTES `:54` e `:58`, contrato `:433` e `:434`; `grep -n "DT-CTX-IA-ALERTA-ANTES-DO-TETO-01" docs/debt/*.md` → sem saída.

### 0.3 Linha de base

- [ ] `npm test` → `85 suíte(s): 84 pass, 0 fail, 1 skip`, exit 0.
- [ ] `npm run lint` → exit 0, 68 avisos (`✖ 68 problems (0 errors, 68 warnings)`); a lista de avisos guardada no scratchpad para a comparação da ETAPA 7.
- [ ] `npm run lint:docs` → exit 0.

### 0.4 Medição da versão no Orchestration real (PLAN §3.5)

Sonda descartável no scratchpad (`sonda-versao.js`), levada por stdin. Só leitura, mais quatro completions de até 5 tokens:

```js
// sonda-versao.js — PROMPT CONFORMIDADE, ETAPA 0.4.
const { resolveChannelDestination } = require('/home/vcap/app/srv/lib/destinations.js');
const { executeHttpRequest } = require('/home/vcap/app/node_modules/@sap-cloud-sdk/http-client');
const pedir = (d, cfg) => executeHttpRequest(d, { headers: { 'AI-Resource-Group': 'default' }, ...cfg }, { fetchCsrfToken: false });
(async () => {
  const d = await resolveChannelDestination('mav-ctx-aicore');
  const m = await pedir(d, { method: 'get', url: '/v2/lm/scenarios/foundation-models/models' });
  const mini = (m.data.resources || []).find((x) => x.model === 'gpt-4o-mini');
  console.log('MODELO ' + JSON.stringify(mini ? { versions: mini.versions } : (m.data.resources || []).map((x) => x.model)));
  const dep = await pedir(d, { method: 'get', url: '/v2/lm/deployments?scenarioId=orchestration' });
  const caminho = new URL(dep.data.resources.find((x) => x.status === 'RUNNING').deploymentUrl).pathname;
  const corpo = (v) => ({ orchestration_config: { module_configurations: {
    llm_module_config: { model_name: 'gpt-4o-mini', ...(v ? { model_version: v } : {}), model_params: { max_tokens: 5 } },
    templating_module_config: { template: [{ role: 'user', content: 'Responda apenas: ok' }] } } } });
  const latest = mini && ((mini.versions || []).find((v) => v.isLatest) || {}).name;
  for (const v of [latest, 'latest', null, '1999-01-01']) {
    try {
      const r = await pedir(d, { method: 'post', url: `${caminho}/completion`, data: corpo(v) });
      console.log(`VERSAO ${v} → HTTP ${r.status} modelo=${r.data.orchestration_result && r.data.orchestration_result.model} request_id=${r.data.request_id}`);
    } catch (e) {
      const dd = e.response && e.response.data;
      console.log(`VERSAO ${v} → HTTP ${e.response && e.response.status} request_id=${dd && dd.request_id} ${JSON.stringify(dd).slice(0, 200)}`);
    }
  }
})().catch((e) => { console.error('ERRO ' + e.message); process.exit(1); });
```

```bash
S="<scratchpad>"   # caminho com cygpath -m, como no irmão 1
cf ssh mav-ctx-srv -c "cat > /tmp/sonda-versao.js && cd /home/vcap/app && /home/vcap/deps/0/node/bin/node /tmp/sonda-versao.js" < "$S/sonda-versao.js"
```

| Medição | Esperado | Se divergir |
|---|---|---|
| `MODELO` | `gpt-4o-mini` com a lista de versões, uma marcada `isLatest`, e as datas de descontinuação e de retirada | sem `gpt-4o-mini` ou sem versões: **PARE** |
| `VERSAO <a marcada isLatest>` | `HTTP 200`, `modelo=` que corresponde a ela | outro modelo efetivo: **PARE** |
| `VERSAO null` (sem `model_version`) | o mesmo `modelo=` da linha acima — é o comportamento de hoje (P3) | diferente: **PARE**, porque `S1` tem de ser o servido hoje |
| `VERSAO 1999-01-01` | `HTTP 400` | `200`: a plataforma ignora a versão e o pino seria decorativo — **PARE** com os números para o operador |
| `request_id` | presente na resposta `200` e na de erro | ausente: log e `generations` gravam nulo; segue, com finding |
| Data de retirada da versão marcada | 90 dias ou mais depois de hoje | menos de 90 dias: **PARE** — a troca seria `S2` antes de `S1` existir |

A versão pinada é a marcada `isLatest` na medição. Registrar na tabela de findings, verbatim, as cinco linhas impressas e a data de retirada — elas viram o comentário da constante (ETAPA 1) e o campo *Revisão do modelo prevista para* das fichas (ETAPA 6). A linha `VERSAO latest` é informativa: diz se a plataforma aceita o apelido.

### 0.5 Ambiente

- [ ] `cf target` → org `MAV-context-engine-cf-dev`, space `mav-context-engine-dev`; `cf oauth-token` → exit 0.
- [ ] `powershell -Command "(Get-MpComputerStatus).SmartAppControlState"` → `Off`, e `mbt --version` → `Cloud MTA Build Tool version …`.
- [ ] `cf service mav-context-engine-hana-free --params` → `"serviceStopped": false`. Com `true`, religar — `cf update-service mav-context-engine-hana-free -c '{"data":{"serviceStopped":false}}'` e esperar `HanaService is ready. All pods are running` (o `hana-free` do DEV para sozinho; finding F13 do irmão 1).

**Runtime:** a medição do 0.4 é a prova desta etapa — saída colada nos findings.

---

## ETAPA 1 — Versão pinada e identidade (Complexidade: Média)

**Arquivos:** `srv/lib/ai/model-policy.js`, `srv/lib/ai/orchestration.js`, `srv/lib/ai/factsheet.js`, `scripts/gen-ai-factsheet.js`, `docs/product/FICHA_TECNICA_IA.md` (gerado), `test/lib/test-ai-fundacao.js`, `test/lib/test-ia-narrativa.js`

### 1.1 Registry — `srv/lib/ai/model-policy.js` (PLAN §4.1)

- Depois de `CONTENT_SAFETY_ESTRITO` (`:40-49`), a constante da versão, com o comentário da medição:

  ```js
  /**
   * Versão do gpt-4o-mini pinada em TODAS as operações (ai-capabilities §2.4.2).
   * MEDIDA em <data da ETAPA 0.4> no Orchestration do DEV: a versão marcada como
   * mais recente — a que a chamada sem versão resolvia —, retirada prevista para
   * <data>. Versão inválida responde 400, então o pino vale. Trocar a versão é
   * snapshot novo, avaliado (ficha, seção 10).
   */
  const GPT_4O_MINI_VERSAO = '<versão medida>';
  ```

- Nas sete entradas, `model_version: GPT_4O_MINI_VERSAO,` logo depois de `model_name: 'gpt-4o-mini',`.
- No cabeçalho (`:3-30`), um parágrafo: temperatura e `top_p` ficam no default do provedor, declarados e não enviados; mudar qualquer um muda o comportamento e é snapshot novo, avaliado.
- Funções novas, depois de `policyOf` (`:192-194`), exportadas ao lado dela:

  ```js
  /** "modelo@versão": a identidade que o registro, o metering, o log e a chave de cache gravam. */
  function identidadeDoModelo(policy) { return `${policy.model_name}@${policy.model_version}`; }

  /** As capacidades do registry, ordenadas — a lista que o desligamento aceita. */
  function capacidades() { return [...new Set(Object.values(POLICY).map((p) => p.capability))].sort(); }
  ```

  `module.exports` continua objeto simples (não congelado): o `TC-IAGP-15` troca a identidade antes do boot do serviço (ETAPA 5).

### 1.2 Porta de modelo — `srv/lib/ai/orchestration.js` (PLAN §4.2)

- `:298` → `llm_module_config: { model_name: policy.model_name, model_version: policy.model_version, model_params: policy.model_params },`
- `:329` e `:365` → `model: identidadeDoModelo(policy),` nas duas chamadas de `metering.record`.
- `:391-392` →

  ```js
  const modelo = identidadeDoModelo(policy);
  const requestId = (resp.data && resp.data.request_id) || null;
  logger.info?.(`[ai] operation=${operation} model=${modelo} request=${requestId} tokens=${usage.totalTokens}${truncated ? ' TRUNCADA' : ''}`);
  return { content, usage, model: modelo, finishReason, truncated, moduleResults, requestId };
  ```

- O JSDoc de `orchestrate` (`:247`) passa a declarar `model` como `modelo@versão` e `requestId`.

### 1.3 Ficha técnica — versão e capacidade por operação

- `srv/lib/ai/factsheet.js:114-118`: cada operação ganha `capability: p.capability ?? null` e `version: p.model_version ?? null`, com `model` mantido como o nome. O `policyHash` muda, por construção.
- `scripts/gen-ai-factsheet.js:91-92`: a tabela das operações ganha as colunas `Capacidade` (antes de `Modelo`) e `Versão` (depois dela), com `—` para nulo; as duas linhas da fixture do self-test (`:216-217`) ganham `capability` e `version`, e o self-test afirma que a versão aparece no documento.
- `npm run gen:factsheet`.

### 1.4 Testes acoplados (Diretiva 11)

- `test/lib/test-ai-fundacao.js:178` → `assert.strictEqual(r.model, \`gpt-4o-mini@${policy.policyOf('copilot.title').model_version}\`)` — a identidade é do registry; e, ao lado da asserção de `model_name` (`:185`), `assert.strictEqual(llm.model_version, policy.policyOf('copilot.title').model_version)`.
- `TC-IAN-8` (`test/lib/test-ia-narrativa.js:525-551`): o corpo sem fundamentação ganha `model_version` por decisão do PLAN §3.5. A asserção das chaves de topo e dos três módulos continua; acrescentar `assert.strictEqual(corpo.orchestration_config.module_configurations.llm_module_config.model_version, policy.policyOf('narrative.full').model_version)`; e `CONGELADO` passa ao hash do corpo novo, com o comentário: congelado de novo em 2026-10-08, porque o corpo ganhou `model_version` (PLAN §3.5) e nada mais.

### Validação da Etapa 1

**Estática:**

- [ ] `grep -c "^const GPT_4O_MINI_VERSAO = '" srv/lib/ai/model-policy.js` → 1
- [ ] `grep -c "model_version: GPT_4O_MINI_VERSAO," srv/lib/ai/model-policy.js` → 7
- [ ] `grep -c "^function identidadeDoModelo" srv/lib/ai/model-policy.js` → 1
- [ ] `grep -c "^function capacidades" srv/lib/ai/model-policy.js` → 1
- [ ] `grep -c "model_version: policy.model_version" srv/lib/ai/orchestration.js` → 1
- [ ] `grep -c "model: identidadeDoModelo(policy)," srv/lib/ai/orchestration.js` → 2
- [ ] `grep -c "request=" srv/lib/ai/orchestration.js` → 2 (a linha de log do sucesso e a da falha, que a 7.4 acrescentou — F22, R15)
- [ ] `grep -c "capability: p.capability" srv/lib/ai/factsheet.js` → 1
- [ ] `grep -c "version: p.model_version" srv/lib/ai/factsheet.js` → 1
- [ ] `grep -c "8ac461e0039f0f22cd500d604350121cbe9d0ee526b6f309af4be8bab7ac40e9" test/lib/test-ia-narrativa.js` → 0
- [ ] `node --check` nos quatro arquivos de `srv/` e `scripts/` alterados → sem erro

**Runtime** (bancada com dublê — degrau 1 da porta):

- [ ] `node test/lib/test-ai-fundacao.js` → `OK — <N> caso(s), nenhum falhou.`, exit 0
- [ ] `node test/lib/test-ia-narrativa.js` → fecho sem falha, exit 0
- [ ] `node scripts/gen-ai-factsheet.js --check` → `OK` com `7 operação(ões), 8 prompt(s), 8 documento(s)`
- [ ] `npm test` → `85 suíte(s): 84 pass, 0 fail, 1 skip`, exit 0

**Após concluir:** documentar findings.

---

## ETAPA 2 — Registro completo da geração e o modelo na chave (Complexidade: Alta)

**Arquivos:** `db/schema.cds`, `srv/lib/ai/orchestration.js`, `srv/lib/ai/analysis-planner.js`, `srv/ai-service.js`, `srv/lib/ai/narrative.js`, o OpenAPI gerado (`npm run gen:openapi`), `test/lib/test-ia-conversa.js`

### 2.1 Schema — `AiTraces.generations` (PLAN §2)

Em `db/schema.cds`, entidade `AiTraces`, depois de `plannerOutcome` (`:1091`):

```cds
  // As GERAÇÕES que esta linha pagou, uma por chamada ao modelo (ai-capabilities
  // §2.7.1): a linha é da SUPERFÍCIE (ADR-0038 r.4) e a lista diz como cada parte
  // foi produzida. JSON array; nulo nas linhas gravadas antes da coluna.
  generations      : LargeString;
```

O comentário de `outcome` (`:1078`) passa a dizer: `OK | FILTERED | FAILED — FAILED com cacheKey = ID, nunca ocupa o cache`.

### 2.2 Porta de modelo — o desfecho, o item e o erro decorado

Em `srv/lib/ai/orchestration.js`, ao lado de `foiFiltrado` (`:105`), e exportadas:

```js
/**
 * Desfecho de uma chamada que LANÇOU (ai-capabilities §2.7.1): `FILTERED` quando o
 * filtro de conteúdo recusou, `FAILED` quando a chamada foi tentada e não devolveu
 * resposta utilizável, e `null` quando o erro é PORTÃO — teto do tenant ou
 * capacidade desligada —, que não chama o modelo e não deixa registro.
 */
function desfechoDaChamada(err) {
  const code = err && err.code;
  if (code === 'ai_budget_exhausted' || code === 'ai_capability_disabled') return null;
  return foiFiltrado(err) ? 'FILTERED' : 'FAILED';
}

/** Um item de `AiTraces.generations` (PLAN §4.6). `r` é o retorno de `orchestrate`;
 *  `erro`, o que ele lançou — com `usage` e `requestId` quando a resposta de erro os trouxe. */
function geracao({ operation, promptId, promptVersion, r = null, erro = null, outcome, durationMs }) {
  const usage = r ? r.usage : (erro && erro.usage) || null;
  return {
    operation, promptId, promptVersion,
    model: r ? r.model : identidadeDoModelo(policyOf(operation)),
    outcome,
    promptTokens: usage ? usage.promptTokens : 0,
    completionTokens: usage ? usage.completionTokens : 0,
    totalTokens: usage ? usage.totalTokens : 0,
    durationMs,
    finishReason: r ? r.finishReason : null,
    requestId: r ? r.requestId : (erro && erro.requestId) || null,
  };
}
```

E o erro que `orchestrate` lança passa a carregar o que a resposta trouxe (PLAN §3.6, regra 4):

- no `catch` do POST (`:316-337`): `const falha = asError(aiCallFailed(operation, detailOf(err))); falha.usage = gasto; falha.requestId = (err && err.response && err.response.data && err.response.data.request_id) || null; throw falha;`
- nas duas falhas de forma da resposta (`:344-346`, `:352-358`): `requestId` de `resp.data.request_id`, `usage` nulo.

### 2.3 Planejador — o canal das gerações do plano

Em `srv/lib/ai/analysis-planner.js`, `planAnalysis` (`:345`) ganha o out-param opcional `geracoesOut = null`, no molde de `usageOut`, documentado no JSDoc (`:330-343`). O `orchestrate` (`:358-366`) é cronometrado e, quando `geracoesOut` existe, empurra um item: `outcome: 'OK'` com `r` no sucesso; no erro, `desfechoDaChamada(e)` — e nada quando ele for `null` —, antes de o erro seguir para o `catch` externo (`:374`), que continua degradando para o retrato padrão. Duas chamadas (com a retentativa) são dois itens.

### 2.4 Serviço — `srv/ai-service.js`

**Importações.** `desfechoDaChamada` e `geracao` de `./lib/ai/orchestration`; `identidadeDoModelo` de `./lib/ai/model-policy`; `hashOf` de `./lib/ai/context-builder`; `MASKING_PROFILE` de `./lib/ai/redactor`.

**Chave da explicação** (PLAN §4.4). No nível do módulo, ao lado das funções puras, e em `_testables` (`:665-669`):

```js
/** Chave de cache da explicação: a evidência E o modelo que a explicou (ai-capabilities §6.2.4). */
function chaveDeCache(contextHash, modelo) { return hashOf({ contextHash, model: modelo }); }
```

Na `explainFinding`: `const cacheKey = chaveDeCache(encontrado.contextHash, identidadeDoModelo(policyOf(OPERATION)));`, `cacheKey` na `chave` da consulta (`:804-807`) e no INSERT (`:862`, no lugar de `cacheKey: contextHash`). O comentário de `:796-803` é reescrito para dizer o que passa a valer: a chave leva o modelo, e linha gravada sem ele — ou com `cacheKey` igual ao `contextHash`, ou nulo — é miss uma vez, por desenho (PLAN §3.6, regra 5; R3). O comentário de `:856-861` diz que `cacheKey` é o hash da evidência com o modelo.

**Linha fora do cache.** Dentro do `cds.service.impl`, ao lado de `idDe`:

```js
/**
 * Grava uma linha que NÃO disputa a chave de cache: `cacheKey` = o próprio ID.
 * É a linha de falha (PLAN §3.6, regras 1-3) e a do preparo de bifurcação. Roda
 * em transação curta PRÓPRIA, depois da chamada; se a gravação falhar, loga e
 * quem chamou segue com o próprio desfecho.
 */
const gravarLinhaForaDoCache = async (tenant, linha) => {
  const ID = cds.utils.uuid();
  try {
    await cds.tx({ tenant }, (db) => db.run(INSERT.into(ENT_TRACES).entries({
      ...linha, ID, cacheKey: ID, createdAt: new Date().toISOString(),
    })));
  } catch (e) {
    LOG.warn?.(`[ai] linha de ${linha.operation} (${linha.outcome}) não gravada: ${e && e.message}`);
  }
};
```

**Explicação.** O `catch` de `:845-848` passa a ser:

```js
} catch (e) {
  if (desfechoDaChamada(e) === 'FAILED') {
    await gravarLinhaForaDoCache(tenant, { /* finding, operação, prompt, identidade, contextHash,
      maskingProfile, locale, outcome 'FAILED', output null, anchors '[]', tokens do erro,
      durationMs, truncated false, createdBy, generations [item FAILED] */ });
  }
  if (!foiFiltrado(e)) throw e;   // budget/transporte sobem intactos
  outcome = 'FILTERED';
  erro = e;
}
```

O trace normal (`:852-871`) grava `model: outcome === 'OK' ? r.model : identidadeDoModelo(policyOf(OPERATION))` e `generations: JSON.stringify([geracao({ operation: OPERATION, promptId: PROMPT_ID, promptVersion: PROMPT_VERSION, r, erro, outcome, durationMs })])`.

**Turno.** Um array `geracoesDoTurno`, criado antes do título (`:1017`), recebe as gerações do turno:

- `gerarTitulo` (`:419`) ganha `geracoesOut` e empurra o item da chamada — `OK` no sucesso; no `catch` (`:450`), `desfechoDaChamada(e)` quando não for `null`. Título desligado não chama nem empurra.
- `planejar` (`:1031-1044`) passa `geracoesOut: geracoesDoTurno` a `planAnalysis`.
- A resposta (`:1137-1150`): no `catch`, quando `desfechoDaChamada(e) === 'FAILED'`, aguardar `pTitulo` (nunca rejeita) e gravar a linha de falha do turno — `conversation_ID` só quando a conversa já existe (`conversaNova ? null : conversa.ID`), `contextHash: preparo.contextHash`, `maskingProfile`, `plan` e `plannerOutcome` como o turno os montaria, tokens somados de plano e título, `generations` com os itens do turno mais o da resposta `FAILED` —, e só então a linha `if (!foiFiltrado(e)) throw e;`.
- `traceDoTurno` (`:1199-1253`): `model` (`:1204`) → `outcome === 'OK' ? r.model : identidadeDoModelo(policyOf(CHAT_OPERATION))`; `generations: JSON.stringify([...geracoesDoTurno, <item da resposta>])`. `plannerModel` (`:1230`) fica como está (Contexto).

**Preparo de bifurcação.** `gerarResumoDeBifurcacao` (`:494`) ganha `geracoesOut`, no molde do título. Em `prepareBranch`, depois da geração (`:1566-1571`), se houve item, gravar com `gravarLinhaForaDoCache` a linha `copilot.branch`: `conversation_ID` da conversa de origem, `promptId`/`promptVersion` do resumo, `model` do item, `contextHash: hashOf({ linhas: estado.linhas, escopo: estado.escopo })`, `maskingProfile: MASKING_PROFILE`, `locale`, `outcome` do item, `output` = o resumo gerado (nulo no fallback), tokens e duração do item, `truncated` pelo `finishReason`, `createdBy: dono`, `generations` com o item. O comentário de `:1527-1531` passa a dizer que o preparo grava a linha do registro de geração, sem conversa nem mensagem.

**Estatística** (PLAN §4.7). `:1493` → `.where({ conversation_ID: conversationId, operation: CHAT_OPERATION, outcome: { in: ['OK', 'FILTERED'] } }));` — a forma `{ in: [...] }` é a que o produto já usa (`srv/connectors/scan.js:310`).

### 2.5 Narrativa — `srv/lib/ai/narrative.js`

- `hashOf` (`:306-315`) ganha `model: identidadeDoModelo(policyOf(operation)),` depois de `locale` (PLAN §4.5).
- O `catch` (`:358-361`), no molde da explicação: com `desfechoDaChamada(e) === 'FAILED'`, gravar em transação curta própria a linha de falha — `contextHash: hash`, `cacheKey` = o ID da própria linha, `outcome: 'FAILED'`, `output` nulo, `anchors` com as marcas do caminho sem resposta, `plan` como o trace normal, `generations` com o item `FAILED` —, logando se a gravação falhar; depois, a linha `if (!foiFiltrado(e)) throw e;` como está.
- O trace (`:418-432`): `model` → identidade no `FILTERED`; `generations` com o item da chamada.

### 2.6 OpenAPI e testes acoplados

- `npm run gen:openapi` — `generations` entra em `/ai/AiTraces`.
- `test/lib/test-ia-conversa.js` (Diretiva 11), lido e editado com `grep -an`:
  - `TC-IAC2-42` (`:3395`): (a) a chave gravada é `chaveDeCache(contextHash, identidadeDoModelo(policyOf('finding.explain')))` e é diferente do `contextHash`; (b) o 2º clique é hit; (c) a linha antiga — `cacheKey` igual ao `contextHash` e, depois, nulo — vira **um** miss pago e uma linha nova, e o clique seguinte é hit (PLAN §3.6, regra 5; R3).
  - O catálogo do cabeçalho (`:131-140`): M-C4 passa a ser "`cacheKey` fora da `chave` do SELECT do cache → 42 (a linha de outro modelo seria servida)"; as demais conferidas contra o código novo.
  - `TC-IAC2-40` (`:2799`): as três tentativas deixam **três** linhas `FAILED`, cada uma com `conversation_ID` nulo e `cacheKey` igual ao ID; zero conversa, zero mensagem — a intenção do caso fica.
  - `TC-BRC-1` (`:3945`): o preparo grava **uma** linha `copilot.branch` com a conversa de origem e nenhuma conversa nova; o título do caso diz isso.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "generations *: LargeString;" db/schema.cds` → 1
- [ ] `grep -c "^function desfechoDaChamada" srv/lib/ai/orchestration.js` → 1
- [ ] `grep -c "^function geracao" srv/lib/ai/orchestration.js` → 1
- [ ] `grep -c "^function chaveDeCache" srv/ai-service.js` → 1
- [ ] `grep -c "cacheKey: contextHash" srv/ai-service.js` → 0
- [ ] `grep -c "const gravarLinhaForaDoCache" srv/ai-service.js` → 1
- [ ] `grep -c "if (!foiFiltrado(e)) throw e;" srv/ai-service.js` → 2
- [ ] `grep -c "ai_budget_exhausted" srv/ai-service.js` → 0
- [ ] `grep -n "'OK', 'FILTERED'" srv/ai-service.js` → a consulta de `conversationStats`
- [ ] `grep -n "identidadeDoModelo" srv/lib/ai/narrative.js` → a importação, o campo `model` dentro do `hashOf`, o trace e a linha de falha
- [ ] `grep -n "geracoesOut" srv/lib/ai/analysis-planner.js` → a assinatura, o JSDoc e os pontos de registro
- [ ] `npx cds compile srv/ --to sql > /dev/null` → exit 0; `node --check` nos cinco arquivos de `srv/` → sem erro

**Runtime** (bancada):

- [ ] `node test/lib/test-ia-conversa.js`, `node test/lib/test-ia-copiloto.js`, `node test/lib/test-ia-narrativa.js` → fecho sem falha, exit 0 em cada
- [ ] `node test/integration/test-ai-chat-surface.js`, `node test/integration/test-ai-surface.js`, `node test/integration/test-ai-narrative-surface.js` → fecho sem falha, exit 0 em cada
- [ ] `npm test` → `85 suíte(s): 84 pass, 0 fail, 1 skip`, exit 0
- [ ] `npm run lint:docs` → exit 0 (o OpenAPI em dia)

**Após concluir:** documentar findings.

---

## ETAPA 3 — Desligamento por capacidade (Complexidade: Média)

**Arquivos:** `srv/lib/ai/desligamento.js` (novo), `srv/lib/ai/orchestration.js`, `srv/ai-service.js`, `srv/lib/errors.js`, `_i18n/messages.properties`, `_i18n/messages_en.properties`, `_i18n/messages_pt.properties`, `docs/api/00_Contrato_de_Erro.md`, `docs/runtime/ENVIRONMENT_PARAMS.md`, `srv/lib/ai/factsheet.js`, `docs/product/FICHA_TECNICA_IA.md` (gerado)

### 3.1 Módulo — `srv/lib/ai/desligamento.js`

O código do PLAN §4.3, inteiro: `desligadas(env = process.env)`, `capacidadeDesligada(capacidade, env)`, `assertCapacidadeLigada(capacidade, env)`, falha fechada para ID desconhecido com log uma vez por processo, `*` para todas, vazio para nenhuma. A leitura é `env.AI_DISABLED_CAPABILITIES` — a forma que o `TC-GC-6` e o `check-env-params` reconhecem.

### 3.2 Erro

- `srv/lib/errors.js`, depois de `ai_call_failed` (`:157`): `ai_capability_disabled: "The AI capability {capability} is disabled in this environment.",`; a fábrica `aiCapabilityDisabled(capability)` → `buildError('ai_capability_disabled', 503, { capability })`, ao lado de `aiCallFailed` (`:629`), exportada. Nenhuma outra menção ao código no arquivo.
- `_i18n/messages.properties` e `_i18n/messages_en.properties`, depois de `ai_call_failed` (`:141`): `ai_capability_disabled=The AI capability {capability} is disabled in this environment.`; `_i18n/messages_pt.properties`: `ai_capability_disabled=A capacidade de IA {capability} está desligada neste ambiente.`
- `docs/api/00_Contrato_de_Erro.md`, na tabela da fundação de IA (`:234-235`): a linha `ai_capability_disabled` — a capacidade está desligada por `AI_DISABLED_CAPABILITIES`, ato de emergência sem deploy; desligada, não serve nem o cache; listar, abrir, renomear e excluir conversas, `conversationStats` e `aiFactsheet` seguem respondendo —, status `503`, placeholder `{capability}`.

### 3.3 Onde é conferido

- `srv/lib/ai/orchestration.js`, depois da política (`:264-265`) e antes do teto (`:270`): `assertCapacidadeLigada(policy.capability);` — com `require('./desligamento')`.
- `srv/ai-service.js`, primeira linha de cada handler, antes de qualquer leitura, cache ou replay de turno (PLAN §4.3):
  - `explainFinding` (`:786`): `if (capacidadeDesligada('EXPLICAR_ACHADO')) return req.reject(asError(aiCapabilityDisabled('EXPLICAR_ACHADO')));`
  - `chat` (`:896`) e `prepareBranch` (`:1533`): o mesmo com `'CONVERSA_DE_RECORTE'`;
  - `composeNarrative` (`:1433`): o mesmo com `'NARRATIVA_DE_EVIDENCIA'`.

### 3.4 Registro do knob e ficha técnica

- `docs/runtime/ENVIRONMENT_PARAMS.md`, depois de `AI_NARRATIVE_MAX_SECTIONS` (`:35`): a linha `AI_DISABLED_CAPABILITIES`, default vazio escrito como código vazio (dois acentos graves, o que `conferirLimites` lê como `''`), unidade `IDs de ficha`, consumidor `` `srv/lib/ai/desligamento.js:<linha que lê env.AI_DISABLED_CAPABILITIES>` `` — o ato de emergência da norma §8.4: IDs separados por vírgula ou `*`; vazio, nenhuma; ID desconhecido desliga **todas** (falha fechada) —, doc de domínio: o runbook do módulo.
- `srv/lib/ai/factsheet.js` (`:65-81`): `{ name: 'AI_DISABLED_CAPABILITIES', default: '', governs: 'capacidades de IA desligadas por ato de emergência — IDs de ficha, ou * para todas; vazio, nenhuma' }`.
- `npm run gen:factsheet`.

### Validação da Etapa 3

**Estática:**

- [ ] `ls srv/lib/ai/desligamento.js` → existe
- [ ] `grep -c "capacidadeDesligada('" srv/ai-service.js` → 4
- [ ] `grep -c "assertCapacidadeLigada(policy.capability);" srv/lib/ai/orchestration.js` → 1
- [ ] `grep -c "ai_capability_disabled" srv/lib/errors.js` → 2
- [ ] `grep -c "^ai_capability_disabled=" _i18n/messages.properties` → 1
- [ ] `grep -c "^ai_capability_disabled=" _i18n/messages_en.properties` → 1
- [ ] `grep -c "^ai_capability_disabled=" _i18n/messages_pt.properties` → 1
- [ ] `grep -c "ai_capability_disabled" docs/api/00_Contrato_de_Erro.md` → 2 (a linha do código e o parágrafo dos 5xx em produção — F20)
- [ ] `grep -c "AI_DISABLED_CAPABILITIES" docs/runtime/ENVIRONMENT_PARAMS.md` → 1
- [ ] `grep -c "AI_DISABLED_CAPABILITIES" srv/lib/ai/factsheet.js` → 1

**Runtime** (bancada):

- [ ] `node test/lib/test-env-registry.js`, `node test/lib/test-error-contract-sync.js`, `node test/lib/test-messages.js` → fecho sem falha, exit 0
- [ ] `npm test` → `85 suíte(s): 84 pass, 0 fail, 1 skip`, exit 0
- [ ] `npm run lint` → exit 0 (`check-env-params` confere a âncora; `check-tx-fronteira` e `check-exports-sem-consumidor` limpos)
- [ ] `npm run lint:docs` → exit 0

**Após concluir:** documentar findings.

---

## ETAPA 4 — Dado pessoal (Complexidade: Baixa)

**Arquivos:** `db/data-privacy.cds`

O bloco do PLAN §4.8 inteiro, depois da anotação de `Events`, com o comentário dele: `AiConversations` e `AiTraces` como `DataSubject` com `createdBy` como `DataSubjectID`; `AiMessages` como `Other`, alcançando o titular pela associação `conversation`; texto livre como `IsPotentiallyPersonal`. A forma é a do README do `@cap-js/audit-logging` para entidade `Other`, e o molde é o de `Events` no mesmo arquivo; a projeção do serviço exclui a associação de `AiMessages` (`srv/ai-service.cds:372`), o que não muda o efeito esperado — zero eventos —, que a ETAPA 5 mede (`TC-IAGP-27`).

### Validação da Etapa 4

**Estática:**

- [ ] `grep -c "annotate db.AiConversations with @PersonalData" db/data-privacy.cds` → 1
- [ ] `grep -c "annotate db.AiMessages with @PersonalData" db/data-privacy.cds` → 1
- [ ] `grep -c "annotate db.AiTraces with @PersonalData" db/data-privacy.cds` → 1
- [ ] `npx cds compile db/ --to json > /dev/null` → exit 0

**Runtime:** `npm test` → `85 suíte(s): 84 pass, 0 fail, 1 skip`, exit 0 — a anotação compila no modelo de todas as suítes; a prova do efeito é o `TC-IAGP-26` e o `TC-IAGP-27` da ETAPA 5.

**Após concluir:** documentar findings.

---

## ETAPA 5 — Bateria discriminadora e mutações (Complexidade: Alta)

**Arquivos:** `test/integration/test-ai-conformidade.js` (novo), `test/lib/test-ai-fundacao.js`

### 5.1 Casos na bancada unitária — `test/lib/test-ai-fundacao.js`

No molde dos casos `it(...)` do arquivo, com o dublê de transporte (`_setHttp`) que ele já usa:

| Caso | O que prova |
|---|---|
| `TC-IAGP-10` | as sete operações do registry têm `model_version` igual ao da constante, não vazio e diferente de `latest` |
| `TC-IAGP-11` | `orchestrate` de cada operação envia `llm_module_config.model_version` igual ao do registry (dublê que captura o corpo) |
| `TC-IAGP-13` | nenhum literal de versão fora de `model-policy.js`: a varredura do `TC-IAF-3` estendida a `model_version\s*:\s*['"]` em `srv/`, e à identidade `modelo@AAAA-MM-DD` escrita à mão (R14 da 7.4) |
| `TC-IAGP-24` | com a capacidade desligada, `orchestrate` lança `ai_capability_disabled` antes do teto — zero leitura de teto e zero HTTP |
| `TC-IAGP-25` | `capacidadeDesligada(<cada capacidade>, env)`: ID desconhecido desliga todas e loga o ID uma vez em duas chamadas; `*` desliga todas; vazio, nenhuma |
| `TC-IAGP-31` | o log de cada chamada leva o `request_id` do provedor e a latência (`ms=`), e a chamada que falha deixa a própria linha com os dois — norma §2.7, item 3 (R15 da 7.4) |

### 5.2 Suíte de integração — `test/integration/test-ai-conformidade.js`

No molde de `test/integration/test-ai-chat-surface.js`: `cds.test(ROOT)` com cão de guarda de 90 s e `clearTimeout` no sucesso (regra (b) de `check-harness`), dublê de transporte por `_setHttp` roteando `/completion` primeiro, isolamento por dado (cada caso semeia o seu), saída por `fs.writeSync(2, …)` e o fecho `OK — <N> caso(s), nenhum falhou.`. Antes de qualquer outro `require` de `srv/` — inclusive o de `orchestration.js` para o `_setHttp` — e antes do boot, a suíte envolve `identidadeDoModelo` do `model-policy` com um sufixo controlável (`TC-IAGP-15`): todo consumidor desestrutura a função ao carregar, e só assim a porta, o serviço e a narrativa enxergam a mesma identidade. É por isso que o `module.exports` do registry fica objeto simples (ETAPA 1).

| Caso | Setup | Ação | Esperado |
|---|---|---|---|
| `TC-IAGP-12` | dublê | uma explicação | `ExplainResult.model`, `AiTraces.model` e a chave de `AiConsumptionCounters` iguais a `identidadeDoModelo(policyOf('finding.explain'))` |
| `TC-IAGP-14` | dublê; as quatro superfícies | explicação, 1º turno com título, narrativa, preparo | todo item de `generations` tem `promptId`/`promptVersion` igual ao da seção 5 da ficha da capacidade — lida do arquivo da ficha |
| `TC-IAGP-15` | explicação e narrativa já gravadas | trocar o sufixo da identidade e pedir de novo; voltar o sufixo e pedir de novo | com identidade trocada, `cached: false` e linha nova nas duas superfícies; com a original, `cached: true`; a chave gravada da explicação é `chaveDeCache(contextHash, identidade)` |
| `TC-IAGP-16` | 1º turno com título | `chat` | `generations` com plano, resposta e título, cada um com par de prompt, identidade, os três contadores e `outcome: OK` |
| `TC-IAGP-17` | dublê que derruba o transporte de `finding.explain` | `explainFinding` duas vezes, a 2ª com o transporte de volta | 1ª: 502 `ai_call_failed` e linha `FAILED` com `cacheKey` igual ao ID, `output` nulo e um item `FAILED`; 2ª: gera de novo (`cached: false`) |
| `TC-IAGP-18` | dublê que derruba só `copilot.chat`, com o título demorando 400 ms | `chat` | 502; linha `FAILED` com o item do plano `OK` na lista; nenhuma mensagem; nenhuma conversa nova; a duração do item da resposta é a da chamada, não a espera pelo título (R13 da 7.4) |
| `TC-IAGP-19` | dublê que derruba a narrativa | `composeNarrative` duas vezes | 502 e linha `FAILED`; a 2ª gera de novo |
| `TC-IAGP-20` | conversa com dois turnos | `conversationStats`; `prepareBranch`; `conversationStats` | linha `copilot.branch` com a conversa de origem; a estatística depois é igual à de antes |
| `TC-IAGP-21` | explicação em cache; `AI_DISABLED_CAPABILITIES=EXPLICAR_ACHADO` | `explainFinding`; `chat` | 503 `ai_capability_disabled`, zero HTTP, cache não servido; o `chat` responde |
| `TC-IAGP-22` | `CONVERSA_DE_RECORTE` | `chat` novo e com `clientTurnId` repetido; `prepareBranch`; renomear, listar, excluir | 503 nos três primeiros, inclusive no replay; os demais respondem |
| `TC-IAGP-23` | narrativa em cache; `NARRATIVA_DE_EVIDENCIA` | `composeNarrative` pelo handler e direto pelo módulo; `aiFactsheet` | 503 nos dois caminhos, sem servir o cache (R8 e R16 da 7.4); a ficha técnica responde |
| `TC-IAGP-26` | — | ler o modelo compilado (`cds.model`) | `@PersonalData` nas três entidades, com os campos do PLAN §4.8 e `AiTraces.plan` (R10 da 7.4) |
| `TC-IAGP-27` | o serviço `audit-log` observado (`cds.connect.to('audit-log')`, no molde de `test/integration/test-cud-guardrails.js:671-704`), com espera da outbox | uma explicação, uma narrativa, um turno, uma leitura de conversa pela projeção, uma exclusão (a explicação e a narrativa entram pelo R7 da 7.4) | zero eventos sobre as entidades de IA; controle positivo: uma emissão manual `audit.log('SensitiveDataRead', …)` é contada pelo mesmo observador |
| `TC-IAGP-28` | `CONVERSA_DE_RECORTE`; usuário HTTP simulado; `NODE_ENV=production` só em volta do pedido (F20) | `POST /ai/chat` pela porta HTTP; e um `ai_call_failed` serializado pela `response4` do CAP | 503 com `code` `ai_capability_disabled` e a mensagem em português no corpo; o 502 segue higienizado (`code` `502`, sem o detalhe do provedor) |
| `TC-IAGP-29` | teto de 1.000 tokens com o mês já em 1.000 (R3 da 7.4) | `explainFinding`; `composeNarrative` | 429 `ai_budget_exhausted` nos dois, zero chamada ao modelo e zero linha — portão não é geração |
| `TC-IAGP-30` | dublê que derruba o plano e o título; depois o resumo de bifurcação (R4 da 7.4) | 1º turno; `prepareBranch` | o turno responde em `FALLBACK` com a lista `copilot.plan:FAILED` ×2, `copilot.title:FAILED` e `copilot.chat:OK`; o preparo deixa uma linha `copilot.branch` `FAILED`, fora do cache, e cai no trecho literal |

A retenção ganhou o caso `TC-RET-15` em `test/lib/test-retention.js` (R2 da 7.4): a conversa vencida leva junto as linhas de falha e de bifurcação que a citam, mesmo as mais novas que ela.

Mais de zero eventos no `TC-IAGP-27` é **PARE** (PLAN §3.8, R10): volume novo no Audit Log Service é decisão do operador.

### 5.3 Mutações

As 14 mutações desta entrega são M-IAGP-3, M-IAGP-4, M-IAGP-5, M-IAGP-6, M-IAGP-7, M-IAGP-8, M-IAGP-9, M-IAGP-10, M-IAGP-13, M-IAGP-14, M-IAGP-15, M-IAGP-16, M-IAGP-17 e M-IAGP-18 — a 13 e a 14 vigiam a correção do F20; da 15 à 18, as da revisão da 7.4 (F22). Cada uma roda sobre a árvore viva por um script no scratchpad, no molde do irmão 1: sha256 do arquivo antes, mutação por âncora única, a suíte do caso, bytes originais restaurados no `finally`, sha256 conferido depois (`git diff` não serve: a entrega não está commitada).

| ID | Mutação (reverter depois) | Caso que TEM de cair |
|---|---|---|
| M-IAGP-3 | `model_version` fora de `llm_module_config` | TC-IAGP-11 |
| M-IAGP-4 | `model` fora do `hashOf` da narrativa | TC-IAGP-15 |
| M-IAGP-5 | `cacheKey` da explicação volta a ser o `contextHash` | TC-IAGP-15 |
| M-IAGP-6 | linha de falha da explicação grava `cacheKey` igual ao `contextHash` | TC-IAGP-17 |
| M-IAGP-7 | sai a primeira linha de `explainFinding` | TC-IAGP-21 |
| M-IAGP-8 | sai `assertCapacidadeLigada` de `orchestrate` | TC-IAGP-24 |
| M-IAGP-9 | ID desconhecido devolve conjunto vazio | TC-IAGP-25 |
| M-IAGP-10 | sai a anotação de `AiMessages` | TC-IAGP-26 |
| M-IAGP-13 | sai `$sanitize: false` de `aiCapabilityDisabled` | TC-IAGP-28 |
| M-IAGP-14 | `asError` marca todo erro com `$sanitize = false` | TC-IAGP-28 |
| M-IAGP-15 | o teto passa a ser tratado como falha em `desfechoDaChamada` | TC-IAGP-29 |
| M-IAGP-16 | sai o item do plano que falha, no `catch` do planejador | TC-IAGP-30 |
| M-IAGP-17 | sai o `cascade` de `AiTraces` da conversa no mapa de retenção | TC-RET-15 |
| M-IAGP-18 | sai a conferência da capacidade no módulo da narrativa | TC-IAGP-23 |

### Validação da Etapa 5

**Estática:**

- [ ] `grep -c "await it('TC-IAGP-" test/lib/test-ai-fundacao.js` → 6
- [ ] `grep -c "await check('TC-IAGP-" test/integration/test-ai-conformidade.js` → 16

**Runtime:**

- [ ] `node test/lib/test-ai-fundacao.js` → `OK — <N> caso(s), nenhum falhou.`, exit 0
- [ ] `node test/integration/test-ai-conformidade.js` → `OK — 16 caso(s), nenhum falhou.`, exit 0
- [ ] `node test/lib/test-retention.js` → `OK — <N> caso(s), nenhum falhou.`, exit 0
- [ ] `node scripts/check-harness.js` → OK, com a suíte nova contada
- [ ] Cada mutação: exit diferente de 0 com o caso esperado nomeado, e o sha256 do arquivo igual antes e depois — saída inteira nos findings

**Após concluir:** documentar findings.

---

## ETAPA 6 — Contrato, runbook, arquitetura e fichas (Complexidade: Média)

**Arquivos:** `docs/api/07_IA_Copiloto.md`, `docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md`, `docs/architecture/camada-de-ia.md`, `docs/features/07_Motor_de_IA_Embarcado.md`, `docs/ai/FICHA_EXPLICAR_ACHADO.md`, `docs/ai/FICHA_CONVERSA_DE_RECORTE.md`, `docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md`, `docs/ai/INVENTARIO.md` (gerado)

Na voz do que é, sem "antes/agora"; regra com sede fica com ponteiro (`lint-regra-uma-sede`).

### 6.1 Contrato — `docs/api/07_IA_Copiloto.md`

- Os três exemplos de `"model": "gpt-4o-mini"` (`:32`, `:86`, `:358`) → `"gpt-4o-mini@<versão>"`; a descrição do campo (`:106`) → a identidade `modelo@versão` da política da operação.
- As listas de erro da explicação (`:49`), da conversa (`:198`), do preparo (§3.8) e da narrativa (`:376`) ganham `ai_capability_disabled` (503).
- §3.8: o preparo grava a linha `copilot.branch` do registro de geração, sem conversa e sem mensagem.
- §4: `conversationStats` conta só os turnos concluídos — linhas `copilot.chat` com desfecho `OK` ou `FILTERED`.
- §6: na explicação, `cacheKey` é o hash da evidência com a identidade do modelo; troca de modelo é miss.
- §8 (`:298-310`): uma linha por superfície — explicação, turno, narrativa e preparo —, inclusive quando a chamada falha (`outcome: FAILED`, `cacheKey` igual ao ID, sem ocupar o cache); a coluna `generations`, com os campos do PLAN §2; o desligamento não deixa linha.
- §12.3: a chave da narrativa leva o modelo, ao lado do acervo.

### 6.2 Runbook — `docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md`

- §1: a linha do sintoma `503 ai_capability_disabled` — capacidade desligada por `AI_DISABLED_CAPABILITIES` —, apontando o §3 novo.
- §2.2, consulta 1: `CACHEAVEL` passa a `CASE WHEN CACHEKEY <> ID THEN 1 ELSE 0 END`, e a consulta mostra `GENERATIONS`; consulta nova, o **painel** da norma §9.1: por operação e desfecho, nos últimos 30 dias, a contagem, a duração média e os tokens somados.
- §3, ação nova **Desligar e religar uma capacidade**: `cf set-env mav-ctx-srv AI_DISABLED_CAPABILITIES <ID>` e `cf restart mav-ctx-srv --strategy rolling`; religar com `cf unset-env mav-ctx-srv AI_DISABLED_CAPABILITIES` e o mesmo reinício; IDs válidos são os das fichas, `*` desliga todas, e ID errado desliga todas e loga as conhecidas.
- §3, ação nova **Pedido de eliminação do titular** (PLAN §3.8): no container do tenant, as mensagens, os traces e as conversas do usuário, nessa ordem, por `CREATEDBY` da conversa; e, nas linhas de explicação e narrativa que ele originou, `CREATEDBY` trocado por um marcador anônimo — elas são cache compartilhado do tenant. Ação destrutiva, com as pré-condições escritas no molde do §3.6.
- `**Última revisão:**` → a data da execução.

### 6.3 Arquitetura e documento funcional

- `docs/architecture/camada-de-ia.md`: o exemplo do corpo (`:98`) ganha `"model_version"`; o caminho da chamada (§3) ganha o desligamento antes do teto e a linha de falha.
- `docs/features/07_Motor_de_IA_Embarcado.md`: em *Como desligar* (ou na seção de parâmetros), uma linha — cada capacidade se desliga sem deploy por `AI_DISABLED_CAPABILITIES`, procedimento no runbook.

### 6.4 Fichas — seções 3, 4, 7, 8 e 9 (PLAN §10.3–§10.5)

Nas três, todo texto que hoje cita o PROMPT CONFORMIDADE vira o que foi entregue:

- **3.2:** dado pessoal "sim — `@PersonalData` em `db/data-privacy.cds`; a trilha de auditoria não registra estes fluxos, medido (`TC-IAGP-27`). O §6.2.3 da norma, provar a anotação lendo a trilha num acesso real, está desligado por decisão do PLAN §3.8: não há leitura por terceiro no produto, a leitura pelo criador não é auditável por desenho do plugin e a escrita é direta; a prova em runtime é a anotação no modelo servido mais a medição de zero eventos".
- **4:** a coluna Versão com a versão medida; *Revisão do modelo prevista para:* a data de retirada medida na ETAPA 0.4.
- **7:** T4 com a versão pinada; T6 com o modelo na chave do cache; T10 com o desligamento por `AI_DISABLED_CAPABILITIES` e a linha de falha.
- **8:** *Desligamento*: `AI_DISABLED_CAPABILITIES=<ID>` mais reinício, procedimento no runbook (§3), provado no DEV na ETAPA 7; *Painel*: a consulta do runbook §2.2.
- **9:** o pedido de eliminação segue o procedimento do runbook (§3).
- `npm run gen:ai` (o inventário não muda de estado: as três seguem em `Construção`).

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c "PROMPT CONFORMIDADE" docs/ai/FICHA_EXPLICAR_ACHADO.md` → 0
- [ ] `grep -c "PROMPT CONFORMIDADE" docs/ai/FICHA_CONVERSA_DE_RECORTE.md` → 0
- [ ] `grep -c "PROMPT CONFORMIDADE" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` → 0
- [ ] `grep -c "CACHEKEY = CONTEXTHASH" docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md` → 0
- [ ] `grep -c "model.: .gpt-4o-mini.," docs/api/07_IA_Copiloto.md` → 0 (nenhum exemplo com o nome sem versão)
- [ ] `grep -n "ai_capability_disabled" docs/api/07_IA_Copiloto.md` → as quatro listas de erro
- [ ] `grep -n "AI_DISABLED_CAPABILITIES" docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md docs/features/07_Motor_de_IA_Embarcado.md` → o sintoma, as duas ações e a linha do documento funcional
- [ ] `npm run lint:ai` → exit 0

**Runtime:** n/a (only static) — documentação; o comportamento descrito é provado nas ETAPAs 5 e 7.

**Após concluir:** documentar findings.

---

## ETAPA 7 — Validação consolidada, deploy, cadeia de observação e revisão adversarial (Complexidade: Alta)

**Arquivos:** somente execução — e as correções que a revisão confirmar, com teste antes.

### 7.1 Cadeias

- [ ] `npm test` → `86 suíte(s): 85 pass, 0 fail, 1 skip`, exit 0 — a suíte nova é `test-ai-conformidade`; o skip segue o E2E
- [ ] `npm run lint` → exit 0; avisos comparados com a lista da ETAPA 0.3, os novos anotados nos findings
- [ ] `npm run lint:docs` → exit 0
- [ ] E2E real numa operação de produção — a credencial só vive na variável do comando:

  ```bash
  AICORE_KEY="$(cf service-key mav-ctx-aicore mav-ctx-aicore-key | sed -n '/^{/,$p' | node -e 'let s="";process.stdin.on("data",(d)=>s+=d).on("end",()=>{const j=JSON.parse(s);process.stdout.write(JSON.stringify(j.credentials||j));})')" AI_E2E=1 node test/integration/test-ai-e2e.js
  ```

  → `ok  TC-IAF-12: cadeia real — … model=gpt-4o-mini@<versão>` e `OK — 1 caso(s), nenhum falhou.`

### 7.2 Deploy

```bash
npm test                                   # 0 FAIL antes de buildar
mbt build -p=cf > "$TEMP/mbt.log" 2>&1; echo "$?" > "$TEMP/mbt.exit"   # exit real; a notificação do background mente
ls -la --time-style=full-iso mta_archives/mav-context-engine_1.0.0.mtar gen/mtx/sidecar/_main/resources.tgz
cf deploy mta_archives/mav-context-engine_1.0.0.mtar -f < /dev/null > "$TEMP/deploy.log" 2>&1; echo "$?" > "$TEMP/deploy.exit"
```

- [ ] `mbt exit=0`, `.mtar` com a hora desta execução, `resources.tgz` presente, e o pacote conferido por dentro: `srv/lib/ai/desligamento.js` presente e `model_version` em `srv/lib/ai/model-policy.js`.
- [ ] `cf deploy` → `Process finished.`; o `upgrade` dos tenants leva `generations` aos containers (hook `cds-mtx upgrade '*'`). Task de deploy com "HANA Database instance is stopped": religar como no 0.5 e `cf deploy -i <operação> -a retry`.
- [ ] A sonda do 0.5 do irmão 1 → `ops` 7, `policyHash` igual ao do repositório e ao da ficha técnica regenerada.

### 7.3 Cadeia de observação no DEV (PLAN §5.3)

Sonda descartável (`sonda-cadeia.js`) no molde da receita do serviço deployado: `CDS_ENV=production NODE_ENV=production`, `cds.model` carregado de `/home/vcap/app/srv` e compilado **antes** do `connect`, `AiAssistService` servido em processo com `.with('/home/vcap/app/srv/ai-service.js')`, `cds.User({ id: 'sonda-conformidade', roles: ['AI.Read'] })`, tenant `90ea880a-45db-4c36-a2c9-59634e2e9715`. SQL bruto pela conexão do container do tenant, com colunas em maiúsculas.

*Prova de máquina — o agente executa e cola o output:*
- [ ] Elo 1: `explainFinding` de um achado do tenant → `model` = `gpt-4o-mini@<versão>`.
- [ ] Elo 2 (SQL bruto): `SELECT "MODEL", "OUTCOME", "CACHEKEY", "CONTEXTHASH", "GENERATIONS" FROM "MAV_CONTEXT_AITRACES" WHERE "OPERATION" = 'finding.explain' ORDER BY "CREATEDAT" DESC LIMIT 1` → identidade, `OK`, `CACHEKEY` diferente de `CONTEXTHASH`, lista com um item.
- [ ] Elo 3: um 1º turno (escopo do tenant inteiro) → `SELECT "GENERATIONS", "PLANNEROUTCOME" … WHERE "OPERATION" = 'copilot.chat' …` → plano e resposta com os pares `plan-analysis`/`v2` e `chat-scoped`/`v2`, e o título; `prepareBranch` dessa conversa → linha `copilot.branch`.
- [ ] Falha no HANA: a sonda derruba só o POST de completion por `_setHttp` (o resto delegado ao transporte real) e pede a explicação de **outro** achado → 502; a linha mais recente de `finding.explain` tem `OUTCOME` `FAILED` e `CACHEKEY` igual ao `ID`. `_setHttp(null)` em seguida.
- [ ] Elo 4 (SQL bruto): `SELECT "OPERATION", "MODEL", "CALLS" FROM "MAV_CONTEXT_AICONSUMPTIONCOUNTERS" WHERE "PERIOD" = '<AAAA-MM>'` → linhas com `modelo@versão`.
- [ ] Elo 5: `cf logs mav-ctx-srv --recent` → `[ai] operation=finding.explain model=gpt-4o-mini@<versão> request=<id>`.
- [ ] Elo 6: `cf set-env mav-ctx-srv AI_DISABLED_CAPABILITIES EXPLICAR_ACHADO` e `cf restart mav-ctx-srv --strategy rolling` → a sonda recebe `503 ai_capability_disabled` na explicação e um turno responde.
- [ ] Elo 8: `cf unset-env mav-ctx-srv AI_DISABLED_CAPABILITIES` e o mesmo reinício → a explicação responde 200.
- [ ] Elo 9: no modelo carregado pela sonda, `@PersonalData` nas três entidades de IA.
- [ ] Limpeza: a conversa da sonda sai por `deleteConversation`; as linhas de explicação, falha e narrativa ficam, com os IDs nos findings — são o registro das gerações pagas e saem com a retenção.

*Juízo do operador:*
- [ ] Elo 7 — `ctx-copilot` com `AI_DISABLED_CAPABILITIES=CONVERSA_DE_RECORTE` aplicado pelo agente: ao enviar uma pergunta, a tela mostra a mensagem do erro em português — "A capacidade de IA CONVERSA_DE_RECORTE está desligada neste ambiente." (antes: a capacidade não se desligava). O agente religa logo depois. Mensagem genérica no lugar dela é finding para a frente do shell, não defeito desta entrega (PLAN §5.3).

### 7.4 Revisão adversarial de leitura (PLAN §6)

Uma, consolidada, pelo agente `revisor-adversarial` (só leitura), sobre os arquivos desta entrega, com a frente de capacidade de IA. sha256 de cada arquivo do perímetro conferido antes e depois da revisão; divergência é **PARE**. Cada achado confirmado vira caso que falha antes da correção; a correção re-roda a 7.1 e a 7.2. Achado recusado fica nos findings com o motivo.

**Após concluir:** documentar findings.

---

## ETAPA 8 — Sincronização de registries de dívida e arquivamento do PROMPT (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/api/07_IA_Copiloto.md`, `docs/features/07_Motor_de_IA_Embarcado.md`, este PROMPT. O PLAN fica em `docs/work/`: o irmão 3 ainda vai citá-lo.

### 8.0 Inventário de `PENDENTE-CONSUMIDOR`

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/ apps/ scripts/ mta.yaml` → `IA-F5` e `F5b` em `db/schema.cds`, de outras frentes, e `PLAN_CTX_IA_ADOCAO_GOLDEN_PATH` em `scripts/check-harness.js` — os exports `avaliar` e `skipSeAusente` do harness, que o irmão 3 consome e de onde ele remove o marcador.
- [ ] `node scripts/check-exports-sem-consumidor.js` → OK: `identidadeDoModelo`, `capacidades`, `desfechoDaChamada`, `geracao`, `capacidadeDesligada`, `assertCapacidadeLigada`, `aiCapabilityDisabled` e `chaveDeCache` têm leitor.

### 8.1 Dívidas resolvidas — via `/close-dt`

- [ ] `DT-CTX-AI-OUTCOME-FAILED-01` e `DT-CTX-AI-TRACE-PROMPT-DO-PLANNER-01` → RESOLVIDA, seção nova `## §74 — Adoção do golden path de IA, irmão 2 (PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_CONFORMIDADE)`, com a linha do índice. A primeira: guarda `gravarLinhaForaDoCache` e os três `catch` que a chamam; discriminador `TC-IAGP-17` a `TC-IAGP-19` e a mutação M-IAGP-6; runtime, a linha `FAILED` do HANA do DEV (7.3). A segunda: `generations` com o par de cada geração do turno; discriminador `TC-IAGP-14` e `TC-IAGP-16`; runtime, o elo 3. Mais o marco de execução, com as contagens de teste.
- [ ] CONSOLIDADA: saem as duas entradas; a §19 fica com **0** e entra na lista de seções vazias da frase das contas; a §22 fica com **5**.
- [ ] PENDENTES: saem as duas linhas da seção 1.
- [ ] `07_IA_Copiloto.md`, *Dívida técnica atual*: saem os dois itens.
- [ ] CONSOLIDADA §22: a `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01` é reescrita com o resíduo (F22, R1) — a falha da resposta já deixa a linha com o plano e o título pagos; seguem sem linha o portão que recusa a resposta depois das gerações pagas, a disputa ao gravar o turno, o erro de banco entre o plano e a resposta e o perdedor da chave única na explicação e na narrativa —, com as linhas de `srv/ai-service.js` medidas de novo.

### 8.2 Dívida nova

- [ ] `DT-CTX-IA-ALERTA-ANTES-DO-TETO-01` (PLAN §3.10) — o canal, o limiar e o destinatário do alerta antes do teto de tokens (§6.5.1 da norma), e se o teto passa a ter padrão diferente de desligado; decisão do operador. Nasce nos dois registros no mesmo ato: CONSOLIDADA, seção nova `## §41 — Adoção do golden path de IA (PLAN_CTX_IA_ADOCAO_GOLDEN_PATH)` com a linha do índice; PENDENTES, seção 2, área `IA / custo`. No `07_IA_Copiloto.md` (item *Aguardando decisão*) e no `07_Motor_de_IA_Embarcado.md` (entra na lista das que esperam decisão).
- [ ] `DT-CTX-ERRO-5XX-HIGIENIZADO-01` (F20) — os quatro 5xx tipados que seguem higienizados em produção; decidir, código a código, se a mensagem é para quem usa. Nasce nos dois registros no mesmo ato: CONSOLIDADA, na mesma §41; PENDENTES, seção 2, área `API / erro`. No `07_IA_Copiloto.md` (item *Aguardando decisão*, por causa do `ai_call_failed`); o `00_Contrato_de_Erro.md` §3 já a cita.
- [ ] `DT-CTX-IA-CHAVE-SEM-PARAMETROS-01` (F22, R9) — a chave de cache sem os parâmetros da política; decisão do operador. Nasce nos dois registros no mesmo ato: CONSOLIDADA, na mesma §41; PENDENTES, seção 2, área `IA / cache`. No `07_IA_Copiloto.md` (item *Aguardando decisão*) e no `07_Motor_de_IA_Embarcado.md`, cuja lista das que esperam decisão passa a seis.
- [ ] Contas: **Total: 88**; `grep -c "^### "` da CONSOLIDADA → 88; acionáveis 76; aguardando decisão 7; represadas 5; a frase passa a `76 + 7 + 5 = 88.`

### 8.3 Arquivamento

- [ ] `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_CONFORMIDADE.md` → exit 0 (todo `grep -c → N` deste PROMPT re-executado contra a árvore final).
- [ ] Com as 3 portas atravessadas e nenhuma `DT-VALIDATION-RUNTIME-PENDING` ativa: `mv docs/work/PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_CONFORMIDADE.md docs/work/done/`, links relativos do arquivo movido reescritos para a pasta nova, `npm run gen:index`. Com item de juízo pendente: nota `**Status (AAAA-MM-DD):** parcial — <itens>. Move para done/ após <gatilho>.` no cabeçalho, e a DT de juízo nos dois registros.

### Validação da Etapa 8

- [ ] `grep -c "DT-CTX-AI-OUTCOME-FAILED-01" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 0
- [ ] `grep -c "DT-CTX-AI-OUTCOME-FAILED-01" docs/debt/DIVIDAS_PENDENTES.md` → 0
- [ ] `grep -c "DT-CTX-AI-TRACE-PROMPT-DO-PLANNER-01" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 0
- [ ] `grep -c "DT-CTX-AI-TRACE-PROMPT-DO-PLANNER-01" docs/debt/DIVIDAS_PENDENTES.md` → 0
- [ ] `grep -c "DT-CTX-AI-OUTCOME-FAILED-01" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → 1
- [ ] `grep -c "DT-CTX-AI-TRACE-PROMPT-DO-PLANNER-01" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → 1
- [ ] `grep -c "DT-CTX-IA-ALERTA-ANTES-DO-TETO-01" docs/debt/DIVIDAS_PENDENTES.md` → 1
- [ ] `grep -c "DT-CTX-ERRO-5XX-HIGIENIZADO-01" docs/debt/DIVIDAS_PENDENTES.md` → 1
- [ ] `grep -c "DT-CTX-IA-CHAVE-SEM-PARAMETROS-01" docs/debt/DIVIDAS_PENDENTES.md` → 1
- [ ] `grep -c "^### " docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 88
- [ ] `grep -c "78 + 4 + 5 = 87" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 0
- [ ] `grep -c "DT-CTX-AI-OUTCOME-FAILED-01" docs/api/07_IA_Copiloto.md` → 0
- [ ] `ls docs/work/PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_CONFORMIDADE.md` → inexistente; `ls docs/work/done/PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_CONFORMIDADE.md docs/work/PLAN_CTX_IA_ADOCAO_GOLDEN_PATH.md` → presentes
- [ ] `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas e medição da versão (bloqueador) | Média | somente leitura; sonda no scratchpad |
| 1 | Versão pinada e identidade; ficha técnica com versão e capacidade | Média | `srv/lib/ai/model-policy.js`, `orchestration.js`, `factsheet.js`, `scripts/gen-ai-factsheet.js`, dois testes |
| 2 | `generations`, linhas de falha, linha do preparo, modelo na chave, estatística | Alta | `db/schema.cds`, `srv/ai-service.js`, `srv/lib/ai/` (porta, planejador, narrativa), OpenAPI, `test/lib/test-ia-conversa.js` |
| 3 | Desligamento por capacidade; erro, knob e ficha técnica | Média | `srv/lib/ai/desligamento.js`, `srv/`, `_i18n/`, `docs/api/00_Contrato_de_Erro.md`, `docs/runtime/ENVIRONMENT_PARAMS.md` |
| 4 | Anotação de dado pessoal | Baixa | `db/data-privacy.cds` |
| 5 | Bateria `TC-IAGP-10` a `TC-IAGP-27`; mutações M-IAGP-3 a 10 | Alta | `test/integration/test-ai-conformidade.js`, `test/lib/test-ai-fundacao.js` |
| 6 | Contrato, runbook, arquitetura, documento funcional e fichas | Média | `docs/` |
| 7 | Validação consolidada, deploy, cadeia do §5.3, revisão adversarial | Alta | somente execução |
| 8 | Sync de registries de dívida + arquivamento do PROMPT | Trivial | registries + este PROMPT |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8. A 4 só depende da 0; a 5 depende de 1 a 4; a 6 pode correr depois da 5; a 7 fecha todas.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | derivação | Baixa | O PLAN não lista `srv/lib/ai/analysis-planner.js`, e `planAnalysis` engole qualquer erro (`:374`) e devolve só consumo (`:367-370`) | Sem canal próprio, `generations` do turno não teria desfecho nem identificador do plano (§3.6) | O planejador ganha `geracoesOut` (ETAPA 2.3) |
| F2 | derivação | Média | Cinco casos existentes fixam decisões que o PLAN muda: o nome do modelo (`test-ai-fundacao.js:178`), o hash congelado do corpo (`TC-IAN-8`), zero linhas depois de falha (`TC-IAC2-40`), a consulta do cache da explicação sem `cacheKey` (`TC-IAC2-42`) e o preparo sem linha (`TC-BRC-1`) | Sem a lista, o executor veria vermelho e poderia afrouxar a régua | Diretiva 11: reescritos na ETAPA que muda o comportamento, com a regra do PLAN citada; teste fora da lista que quebrar é PARE |
| F3 | derivação | Baixa | `test-error-contract-sync` cobra a linha do erro no `00_Contrato_de_Erro.md`, e o `TC-GC-6` com o `check-env-params` cobra a linha do knob no registro, na mesma suíte que o código | Na ETAPA de documentação, a suíte da ETAPA 3 ficaria vermelha | As duas linhas entram na ETAPA 3 |
| F4 | derivação | Baixa | A projeção `AiAssistService.AiTraces` publica `*` (`srv/ai-service.cds:50-54`) | `generations` aparece em `/ai/AiTraces` e o OpenAPI gerado muda | `npm run gen:openapi` na ETAPA 2; a coluna no §8 do contrato na ETAPA 6 |
| F5 | derivação | Info | "Uma linha por preparo" (§3.6) não diz o que fazer quando o preparo não chama o modelo | Linha sem geração seria registro de geração vazio | A linha existe quando o preparo chamou o modelo; título desligado ou transcript vazio não chamam nem gravam |
| F6 | derivação | Info | `plan.plannerModel` (`srv/ai-service.js:1230`) grava o nome do modelo, e o PLAN não o cita | Mudar o formato mudaria o `ChatResult.plan`, que a tela lê | Fica como está; a identidade de cada geração do turno vai em `generations` |
| F7 | derivação | Baixa | A consulta 1 do runbook marca cacheável a linha com `CACHEKEY = CONTEXTHASH`, o que deixa de valer para a explicação | Quem diagnostica leria toda explicação nova como não cacheável | Critério `CACHEKEY <> ID` na ETAPA 6.2 |
| F8 | derivação | Baixa | O `TC-IAC-9` proíbe `ai_budget_exhausted` em `srv/ai-service.js` e exige o literal `if (!foiFiltrado(e)) throw e;` | Classificar "portão" no handler derrubaria o caso | `desfechoDaChamada` em `orchestration.js`, e a linha de falha gravada antes do literal (Diretiva 9) |
| F9 | 0 | Info | Duas referências da ETAPA 0.2 estavam imprecisas: a anotação de `Events` começa em `db/data-privacy.cds:38`, não `:39`; e o padrão dos símbolos novos casava a palavra "desligamento" em três comentários antigos (`srv/ai-service.js:172`, `:181`; `srv/lib/ai/narrative.js:95`) | Nenhum: 89 de 90 âncoras conferiram, e a 90ª está uma linha acima | Referência corrigida para `:38-44`, e o padrão passou a `ai/desligamento` |
| F10 | 0 | Média | Medição de 2026-10-08 no Orchestration do DEV (sonda da 0.4), verbatim: `MODELO {"versions":[{"name":"2024-07-18","isLatest":true,"deprecated":true,"retirementDate":"2027-04-14",…}]}` · `VERSAO 2024-07-18 → HTTP 200 modelo=gpt-4o-mini-2024-07-18 request_id=789d21cf-9bda-95d3-b492-0d6fcf8a4643` · `VERSAO latest → HTTP 200 modelo=gpt-4o-mini-2024-07-18 request_id=08b1634a-…` · `VERSAO null → HTTP 200 modelo=gpt-4o-mini-2024-07-18 request_id=7486753d-…` · `VERSAO 1999-01-01 → HTTP 400 … "400 - LLM Module: Model gpt-4o-mini in version 1999-01-01 not found."`. Os cinco critérios da tabela da 0.4 passam; a única versão do `gpt-4o-mini` já está **descontinuada** (`deprecated: true`), com retirada em 2027-04-14 | `S1` nasce numa versão com data de retirada: a troca de modelo é snapshot `S2`, com PLAN e avaliação próprios, e tem de acontecer antes de 2027-04-14 | Versão pinada `2024-07-18`; a retirada vai para o campo *Revisão do modelo prevista para* das fichas (ETAPA 6), e a constante leva a data no comentário |
| F11 | 3 | Baixa | Duas funções nasceram antes do leitor e o `check-exports-sem-consumidor` reprovou o `npm run lint` entre ETAPAs: `capacidades` (ETAPA 1), lida por `desligamento.js` só na ETAPA 3; e `desligadas`, exportada pelo desenho do PLAN §4.3, que nenhum código de produção lê — só o teste da ETAPA 5 a leria | A validação da ETAPA 3 (`npm run lint` → exit 0) não fecharia até a ETAPA 5 | `capacidades` fica limpa com o leitor da ETAPA 3; `desligadas` fica interna (invariante 11), e o `TC-IAGP-25` a prova por `capacidadeDesligada(…, env)`, que a usa — a mutação M-IAGP-9 continua mordendo |
| F12 | 5 | Info | Mutações M-IAGP-3 a 10 sobre a árvore viva (script `mutacoes-conf.js` no scratchpad), saída verbatim: `M-IAGP-3 (TC-IAGP-11) srv/lib/ai/orchestration.js → exit 1 │ FAIL  TC-IAGP-11: … finding.explain: a versão não viajou no corpo` (cai também o `TC-IAF-1`) · `M-IAGP-4 (TC-IAGP-15) srv/lib/ai/narrative.js → exit 1 │ FAIL  TC-IAGP-15: … com a identidade trocada a narrativa veio do cache: o modelo não está no hash` · `M-IAGP-5 (TC-IAGP-15) srv/ai-service.js → exit 1 │ FAIL  TC-IAGP-15: … a chave gravada da explicação não é chaveDeCache(contextHash, identidade)` · `M-IAGP-6 (TC-IAGP-17) srv/ai-service.js → exit 1 │ FAIL  TC-IAGP-17: … a linha de falha disputa a chave do cache — cacheKey tem de ser o ID` · `M-IAGP-7 (TC-IAGP-21) srv/ai-service.js → exit 1 │ FAIL  TC-IAGP-21: … a capacidade desligada serviu a explicação (cached: true)` · `M-IAGP-8 (TC-IAGP-24) srv/lib/ai/orchestration.js → exit 1 │ FAIL  TC-IAGP-24: … Missing expected rejection.` · `M-IAGP-9 (TC-IAGP-25) srv/lib/ai/desligamento.js → exit 1 │ FAIL  TC-IAGP-25: … um erro de digitação num ato de emergência tem de desligar TODAS, nunca nenhuma` · `M-IAGP-10 (TC-IAGP-26) db/data-privacy.cds → exit 1 │ FAIL  TC-IAGP-26: … Expected values to be strictly equal` · `8 mutações caíram; 8 arquivos restaurados com o mesmo sha256` (orchestration `c576e07a…`, narrative `b2991526…`, ai-service `f912c279…`, desligamento `45bcbc54…`, data-privacy `04a03efd…`, iguais antes e depois). A M-IAGP-6 é aplicada em `gravarLinhaForaDoCache`, que impõe `cacheKey` = ID a quem a chama, e só para `finding.explain` | Nenhum: cada mutação derruba o caso que a vigia | — |
| F13 | 5 | Baixa | Três comentários de `db/schema.cds` descreviam o regime anterior: `AiConsumptionCounters.model` e `AiTraces.model` como "model_name efetivo", e o campo `cacheKey`, com o cabeçalho de `AiTraces`, afirmando que a explicação grava o próprio `contextHash` e que só `srv/ai-service.js` escreve a coluna — a narrativa escreve em `srv/lib/ai/narrative.js` | Quem lê o modelo para diagnosticar entenderia a chave da explicação sem o modelo, que é o que o `TC-IAGP-15` prova errado | Comentários reescritos na voz do que é; `gen-openapi --check` → `2 contrato(s) OpenAPI em dia com o CDS` |
| F14 | 6 | Baixa | Textos vivos que já não descreviam o código, achados ao editar os documentos da ETAPA 6: o contrato trocava os códigos de filtro entre explicação e conversa (`07_IA_Copiloto.md` §2 dizia `ai_chat_content_filtered`, §3.0 `ai_content_filtered`; o código devolve o inverso — `srv/ai-service.js:294` e `:652`); a §3.8 dizia que o preparo "nada grava"; o §8 dizia `plan` só no turno (a narrativa também grava); `camada-de-ia.md` §4.2 contava "8 operações" (o registry tem 7, que o `TC-IAGP-10` afirma); e o comentário de `BRANCH_OPERATION` em `srv/ai-service.js` dizia "não há trace a somar" | Quem integra pela API trataria o código de filtro errado em cada superfície | Os cinco textos corrigidos na voz do que é; `npm run lint:docs` → exit 0 |
| F15 | 6 | Baixa | O procedimento de eliminação do PLAN §3.8 nomeia as conversas do titular e as linhas de explicação e narrativa; a linha `FAILED` de um 1º turno não cai em nenhuma das duas — tem conversa nula, leva o plano executado do usuário e não é cache | Seguido ao pé da letra, o procedimento a anonimizaria em vez de apagá-la, e o plano dele ficaria | O passo 2 do runbook §3.9 apaga também as linhas do titular com `CACHEKEY = ID`; a anonimização fica só para o que é cache (explicação e narrativa), como o PLAN decide |
| F16 | 7 | Baixa | O texto do rastro na ficha técnica (`RASTRO.what` em `srv/lib/ai/factsheet.js`, projetado em `docs/product/FICHA_TECNICA_IA.md`) diz "Uma linha por geração … modelo efetivo": a linha é por superfície, inclusive na falha, com a identidade `modelo@versão` e a lista `generations` com o `request_id` | A ficha que se entrega a quem compra e audita descreve o registro anterior | Corrigido no ciclo do F20, que refez a 7.1 e a 7.2: o texto descreve a linha por superfície, inclusive na falha, a versão pinada e a lista das chamadas com o identificador da requisição; `npm run gen:factsheet` regravou a ficha, e o `policyHash` seguiu `b9a846650d93ae9d…` |
| F17 | 7 | Info | O elo 5 pede a linha `[ai] … model=… request=…` em `cf logs mav-ctx-srv --recent`, e ela não aparece ali: a sonda roda num processo do `cf ssh`, cuja saída não vai ao loggregator, e nenhum pedido de IA atravessou o processo do app na janela — a explicação não tem tela que a peça. A linha foi medida na saída da sonda, no mesmo contêiner e no mesmo logger (`ai-service`), em JSON: `2026-10-08T15:16:35.193Z [ai] operation=finding.explain model=gpt-4o-mini@2024-07-18 request=d9c9609f-1923-9bc9-8c91-f8b88dc059f6 tokens=826` — o mesmo `request` que o elo 2 leu em `GENERATIONS` | Nenhum: o formato e o identificador estão provados no código deployado; o canal `cf logs` é o mesmo stdout do processo do app | Evidência pela saída da sonda (degrau 2); a próxima chamada que atravessar o app sai em `cf logs` no mesmo formato |
| F18 | 7 | Info | No mês da troca, `AiConsumptionCounters` tem duas linhas por operação — `gpt-4o-mini` (antes do deploy) e `gpt-4o-mini@2024-07-18` (depois), medido no elo 4: `copilot.chat gpt-4o-mini calls=18` e `copilot.chat gpt-4o-mini@2024-07-18 calls=1` | Quem lê o consumo por modelo vê a troca de identidade; o teto mensal soma todas as linhas do período sem olhar o modelo (`srv/lib/ai/metering.js:126`) e não muda | Nenhuma: é a repartição que o PLAN §2 prevê, com a identidade no metering decidida no §4.2 |
| F19 | 7 | Info | Cadeia de observação no DEV (sonda `sonda-cadeia.js`, degrau 2, tenant `90ea880a-…`) na primeira volta, saída verbatim. **7.2:** `mbt exit=0`, `.mtar` de `2026-10-08 03:30:08`, `resources.tgz` com 76 artefatos e `generations NCLOB` em `mav.context.AiTraces.hdbtable`; os sete módulos da entrega com o mesmo sha256 no pacote e no disco; `cf deploy` → `Process finished.` com o hook `upgrade-all`; `FICHA ops=7 policyHash=b9a846650d93ae9d…` (igual ao do repositório e ao de `docs/product/FICHA_TECNICA_IA.md`) `versões=2024-07-18`. **Elo 1:** `explainFinding f1 → cached=false model=gpt-4o-mini@2024-07-18 outcome=OK traceId=60119a09-c126-4d70-a454-b8a42824c69f`. **Elo 2:** `MODEL=gpt-4o-mini@2024-07-18 OUTCOME=OK CACHEKEY≠CONTEXTHASH=true GENERATIONS=[finding.explain\|explain-finding\|v1\|OK\|gpt-4o-mini@2024-07-18\|tokens=826\|req=d9c9609f-…]`. **Elo 3:** turno `outcome=OK`, `PLANNEROUTCOME=DEFAULT`, `GENERATIONS=[copilot.plan\|plan-analysis\|v2\|OK … ; copilot.title\|chat-title\|v1\|OK … ; copilot.chat\|chat-scoped\|v2\|OK …]`; `prepareBranch → generated=true; linhas copilot.branch=1 CACHEKEY=ID? true OUTCOME=OK`. **Falha no HANA:** `explainFinding f2 → 502 ai_call_failed`; linha `057c1f39-7b49-4ea8-ac41-7d82f6c21144` `OUTCOME=FAILED CACHEKEY=ID? true OUTPUT=null GENERATIONS=[finding.explain\|explain-finding\|v1\|FAILED\|…\|req=null]`. **Elo 4:** `2026-10 finding.explain gpt-4o-mini@2024-07-18 calls=1`, e uma linha `@2024-07-18` para `copilot.plan`, `.chat`, `.title` e `.branch` (F18). **Elo 5:** F17. **Elo 6** (`EXPLICAR_ACHADO`): `explainFinding f1 → 503 ai_capability_disabled "The AI capability EXPLICAR_ACHADO is disabled in this environment."` com a explicação em cache, e `chat → outcome=OK`. **Elo 8** (religada): `explainFinding f1 → 200 cached=true model=gpt-4o-mini@2024-07-18`. **Elo 9:** `AiConversations EntitySemantics=DataSubject DataSubjectRole=User`, `createdBy` `DataSubjectID`, `title` e `branchContext` potencialmente pessoais; `AiMessages EntitySemantics=Other`, `conversation` `DataSubjectID`, `content` potencialmente pessoal; `AiTraces EntitySemantics=DataSubject DataSubjectRole=User`, `createdBy` `DataSubjectID`, `output` potencialmente pessoal. **Pré-conferência do elo 7** (`CONVERSA_DE_RECORTE`): `chat (pt) → 503 ai_capability_disabled "A capacidade de IA CONVERSA_DE_RECORTE está desligada neste ambiente."` e `explainFinding f1 → 200 cached=true`. **Limpeza:** as duas conversas da sonda excluídas (`06b3644f-…`, `ab39b1ce-…`); ficam a explicação `60119a09-c126-4d70-a454-b8a42824c69f` e a falha `057c1f39-7b49-4ea8-ac41-7d82f6c21144`, registro de geração paga que sai com a retenção | Nenhum | — |
| F20 | 7 | Alta | **Elo 7, juízo do operador: reprovado.** Com `CONVERSA_DE_RECORTE` desligada, a tela do `ctx-copilot` mostrou "503 Service Unavailable". O backend recusou certo — log do app: `503 - Error: A capacidade de IA CONVERSA_DE_RECORTE está desligada neste ambiente. … { code: 'ai_capability_disabled', status: 503 }` —, e a resposta saiu com 56 bytes: `"POST /ai/chat HTTP/1.1" 503 79 56`. Causa: em produção, o adaptador HTTP do CAP troca o código e a mensagem de todo erro com status ≥ 500 por `{"code":"503","message":"Service Unavailable"}` (`sanitized` em `@sap/cds/lib/srv/protocols/http.js:169-175`, CAP 10.0.5), a não ser que o erro declare `$sanitize = false`. A bateria e a sonda não viam: chamam o serviço em processo, sem o adaptador, e fora de produção. O shell exibe a `message` que recebe (`apps/shared/api-error.js`) — a tela não tem defeito | O desligamento quebrava o contrato em produção: o usuário não sabia que a capacidade estava desligada nem qual | `TC-IAGP-28` escrito antes da correção, vermelho com o sintoma do DEV (`o código chegou higienizado ao cliente: {"error":{"message":"Service Unavailable","code":"503"}}`); correção: `aiCapabilityDisabled` declara `$sanitize: false`, e `asError` a carrega (`srv/lib/errors.js`); `TC-IAGP-28` verde, com o controle de que o 502 segue higienizado; M-IAGP-13 (sai a marca) e M-IAGP-14 (`asError` marca todo erro) caíram, com `errors.js` restaurado em `8cd39777…`; armadilha no `pitfalls.md` §2.9 e regra no `00_Contrato_de_Erro.md` §3; os outros quatro 5xx tipados seguem higienizados (`DT-CTX-ERRO-5XX-HIGIENIZADO-01`). Segunda volta: 7.1 (`86 suíte(s): 85 pass, 0 fail, 1 skip`; lint com os 68 avisos iguais; `lint:docs` 0; E2E `OK — 1 caso(s)`) e 7.2 (`mbt exit=0`, `.mtar` de `13:51:37`, os sete módulos iguais no pacote e no disco, `Process finished.`, `AI_DISABLED_CAPABILITIES` mantido); no droplet, a `response4` do CAP deployado sobre o erro real do serviço deployado, em produção → `503 {"error":{"message":"A capacidade de IA CONVERSA_DE_RECORTE está desligada neste ambiente.","code":"ai_capability_disabled"}}`, e o controle `{"error":{"message":"Bad Gateway","code":"502"}}` |
| F21 | 7 | Info | **Elo 7, segunda volta, juízo do operador: aprovado.** Com `CONVERSA_DE_RECORTE` desligada, a tela do `ctx-copilot` mostrou "A capacidade de IA CONVERSA_DE_RECORTE está desligada neste ambiente." com `ai_capability_disabled` nos detalhes — em inglês na sessão em inglês —, e excluir e renomear conversas seguiram funcionando. Religada logo depois (`cf unset-env` e reinício rolling; `AI_DISABLED_CAPABILITIES` ausente do `cf env`), a sonda confirmou `chat → outcome=OK model=gpt-4o-mini@2024-07-18`, com a conversa dela excluída | Nenhum | Registrado na seção 8 da ficha da conversa |
| F22 | 7 | Média | **Revisão adversarial da 7.4** — uma, consolidada, com o roteiro de `.claude/agents/revisor-adversarial.md` dado a um agente sem Edit nem Write (o tipo `revisor-adversarial` não estava carregado na sessão): 18 achados, e o perímetro de 33 arquivos com o mesmo sha256 antes e depois. Triagem, cada achado re-medido no código: **R2** a retenção deixava a linha `FAILED` de continuação e a `copilot.branch` órfãs da conversa vencida (a conversa saía sem `cascade` para `AiTraces`) — confirmado; **R8** o desligamento não alcançava o cache da narrativa para quem chama o módulo sem o handler — confirmado; **R10** `AiTraces.plan` sem `IsPotentiallyPersonal`, e ele guarda rótulos escritos pelo cliente — confirmado; **R13** a duração do item da resposta que falha incluía a espera pelo título — confirmado; **R15** o log por chamada sem a latência e a chamada que falha sem linha própria, que a norma §2.7, item 3, pede — confirmado; **R3, R4, R7, R14 e R16** guardas e caminhos corretos sem caso que os vigiasse — confirmados como lacuna de teste; **R1, R5, R6, R11, R12, R17 e R18** texto que o código não sustenta, ou operação sem procedimento — confirmados; **R9** a chave de cache leva a identidade do modelo e não os parâmetros da política — confirmado e levado à decisão do operador (`DT-CTX-IA-CHAVE-SEM-PARAMETROS-01`), porque mudar a fórmula re-decide o PLAN §4.4 | A retenção quebrava "nenhum acessório sobrevive ao que descreve"; um consumidor da narrativa sem o handler a serviria desligada; o log não ligava a falha a uma requisição | Casos escritos antes, vermelhos com o sintoma: `TC-RET-15` (`linhas de falha e de bifurcação sobreviveram à conversa que citam`), `TC-IAGP-18` (`a duração da resposta que falhou incluiu a espera pelo título — veio 402 ms`), `TC-IAGP-23` (`o módulo serviu a narrativa com a capacidade desligada (cached: true)`), `TC-IAGP-26` (`AiTraces.plan guarda texto escrito pelo cliente`) e `TC-IAGP-31` (`a linha da chamada não leva requisição e latência`); casos que vigiam o que já estava certo: `TC-IAGP-29` (portão), `TC-IAGP-30` (gerações degradadas), `TC-IAGP-27` com explicação e narrativa, `TC-IAGP-13` com a identidade literal, `TC-IAGP-23` com a narrativa em cache. Correções: `cascade` de `AiTraces` na conversa (`srv/lib/retention.js`), `assertCapacidadeLigada` no módulo da narrativa, duração medida antes de esperar o título (`srv/ai-service.js`), `ms=` e linha de falha no log (`srv/lib/ai/orchestration.js`), `plan` anotado (`db/data-privacy.cds`). Textos: contrato §8 (as situações sem linha e a soma dos tokens), fichas (T10, trilha de auditoria e parâmetros no default), runbook §3.9 (trace de conversa órfão), §3.10 (voltar a versão anterior) e consulta 1, e a fórmula da chave no PLAN §4.4. Resultado: `test-ai-fundacao` 18, `test-retention` 17, `test-ai-conformidade` 16, e as 14 mutações caíram sobre a árvore final, com os arquivos restaurados (orchestration `2c20263b…`, narrative `43857f0a…`, ai-service `cd168a72…`, desligamento `45bcbc54…`, data-privacy `ea48cbd2…`, errors `8cd39777…`, analysis-planner `48761b1f…`, retention `d5d8cae8…`). A 7.1 refeita: `npm test` → `86 suíte(s): 85 pass, 0 fail, 1 skip`; `npm run lint` → exit 0 com os 68 avisos iguais, depois de reconferir três âncoras do registro de parâmetros que o comentário novo de `retention.js` deslocou (`check-env-params`: `RETENTION_EVERY_HOURS` `:431`→`:435`, `RETENTION_BATCH_SIZE` `:650`→`:654`, `RETENTION_COUNTERS_MONTHS` `:651`→`:655`); `lint:docs` e `lint:ai` → exit 0; E2E real `[ai] operation=copilot.title model=gpt-4o-mini@2024-07-18 request=aa51b9c4-… tokens=17 ms=919`. A 7.2 refeita: `mbt exit=0`, `.mtar` de `22:01:32`, os nove módulos tocados iguais no pacote e no disco, `cf deploy` → `Process finished.` com `upgrade-all`. No DEV, a sonda: `AiTraces.plan IsPotentiallyPersonal=true`, explicação e turno `OK`, e as linhas `[ai] operation=finding.explain … request=ec773303-… tokens=854 ms=2331` e `[ai] operation=copilot.chat … ms=3172` |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-CTX-IA-ALERTA-ANTES-DO-TETO-01 | 8 | O canal, o limiar e o destinatário do alerta antes do teto mensal de tokens (§6.5.1 da norma), e se o teto passa a ter padrão diferente de desligado. Gatilho: decisão do operador | Média | Decisão de produto e de custo, fora do que o PLAN decide (§3.10) |
| DT-CTX-ERRO-5XX-HIGIENIZADO-01 | 8 | Os 5xx tipados `ai_call_failed` (502), `platform_unavailable` (503), `push_ingest_failed` (500) e `destination_tenant_context_required` (500) chegam ao cliente em produção como o número do status e o texto do protocolo, e o código do contrato só fica no log do app (F20). Decidir, código a código, se a mensagem é para quem usa — e entra com `$sanitize: false`, sem detalhe de infraestrutura — ou se segue higienizada; a de `ai_call_failed` leva o detalhe da resposta do provedor. Gatilho: decisão do operador | Média | O que sai em produção é decisão de exposição de detalhe, fora do que o PLAN decide |
| DT-CTX-IA-CHAVE-SEM-PARAMETROS-01 | 8 | A chave de cache da explicação e o hash da narrativa levam a identidade `modelo@versão` e não os parâmetros da política — teto de saída, `response_format`, filtro. A norma §6.2.4 pede tudo o que muda a resposta, e a §8.3 trata parâmetro novo como snapshot novo: um snapshot que mude só um parâmetro continuaria servindo o cache gerado com o anterior (F22, R9). Decidir se a chave passa a levar a assinatura da política da operação, o que muda a fórmula do PLAN §4.4. Gatilho: decisão do operador, ou o primeiro snapshot que mude um parâmetro sem mudar a versão | Baixa | Mudar a fórmula re-decide o PLAN; enquanto nenhum parâmetro muda, o cache não serve texto de outra política |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> Consumir apenas se a cadeia da ETAPA 7 mostrar comportamento que as dívidas declaradas não explicam.

**Categoria:** CRÍTICO

### Resumo de mudanças (3-5 bullets, factual)

- Toda chamada ao modelo envia `model_version` e grava a identidade `modelo@versão` na resposta, no registro, no consumo e no log, com o `request_id` do provedor.
- `AiTraces` ganha `generations` e linhas `FAILED` (cacheKey = ID); o preparo de bifurcação passa a gravar linha; `conversationStats` filtra turnos concluídos.
- A chave de cache da explicação e a da narrativa levam o modelo.
- `AI_DISABLED_CAPABILITIES` desliga capacidade na entrada dos handlers e na porta de modelo, com `503 ai_capability_disabled`.
- `@PersonalData` em `AiConversations`, `AiMessages` e `AiTraces`.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Coluna DB | `AiTraces.generations` | JSON array nas linhas novas; nulo nas antigas | `SELECT "GENERATIONS" FROM "MAV_CONTEXT_AITRACES" ORDER BY "CREATEDAT" DESC LIMIT 5` |
| Coluna DB | `AiTraces.cacheKey` | igual ao `ID` nas linhas `FAILED`, de turno e de preparo; hash nas de explicação e narrativa | `SELECT "OPERATION", "OUTCOME", CASE WHEN "CACHEKEY" = "ID" THEN 1 ELSE 0 END FROM "MAV_CONTEXT_AITRACES" ORDER BY "CREATEDAT" DESC LIMIT 20` |
| Chave DB | `AiConsumptionCounters.model` | `gpt-4o-mini@<versão>` no mês corrente | `SELECT "OPERATION", "MODEL", "CALLS" FROM "MAV_CONTEXT_AICONSUMPTIONCOUNTERS" WHERE "PERIOD" = '<AAAA-MM>'` |
| Função | `orchestrate` (`srv/lib/ai/orchestration.js:249`) | corpo com `model_version`; desligamento antes do teto | `cf logs mav-ctx-srv --recent` → `model=gpt-4o-mini@<versão> request=<id>` |
| Env | `AI_DISABLED_CAPABILITIES` | 503 na capacidade citada; as outras respondem | `cf env mav-ctx-srv` e a sonda da ETAPA 7.3 |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| `@sap-cloud-sdk/http-client` 4.8.0 | `executeHttpRequest(destination, config)` | sucesso: `{ status, data }` com `data.orchestration_result` e `data.request_id`; erro: `err.response.{ status, data }` | `node_modules/@sap-cloud-sdk/http-client/dist/http-client.js:322-323`; medição da ETAPA 0.4 |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| `model` sem `@` na resposta ou no consumo | `identidadeDoModelo` fora de `orchestrate` (ETAPA 1.2) |
| Explicação sempre `cached: false` no mesmo achado | `cacheKey` ausente da `chave` da consulta ou diferente do gravado (ETAPA 2.4) |
| 409 ou 500 numa explicação depois de uma falha | linha `FAILED` ocupando a chave única — `cacheKey` diferente do ID |
| Desligada, a capacidade ainda responde do cache | a primeira linha do handler ausente ou depois da consulta do cache |
| Desligada, a tela mostra "Service Unavailable" em vez da frase | a marca `$sanitize: false` saiu de `aiCapabilityDisabled`, ou `asError` deixou de carregá-la (F20) |
| `invalid column name GENERATIONS` no container do tenant | `upgrade` do tenant não rodou ou `resources.tgz` ausente no build |

### Comandos de smoke profundo

```bash
# 1) O registro das últimas gerações no container do tenant (receita do runbook §2.2)
SELECT "OPERATION", "OUTCOME", "MODEL", "CACHEKEY" = "ID" AS "FORA_DO_CACHE", "GENERATIONS" FROM "MAV_CONTEXT_AITRACES" ORDER BY "CREATEDAT" DESC LIMIT 20;
# 2) O desligamento, sem deploy
cf set-env mav-ctx-srv AI_DISABLED_CAPABILITIES EXPLICAR_ACHADO && cf restart mav-ctx-srv --strategy rolling
cf unset-env mav-ctx-srv AI_DISABLED_CAPABILITIES && cf restart mav-ctx-srv --strategy rolling
```

### Cobertura runtime conhecida

- **Suíte default:** `test/integration/test-ai-conformidade.js` (`TC-IAGP-12`, `14` a `23`, `26` a `30`), `test/lib/test-ai-fundacao.js` (`TC-IAGP-10`, `11`, `13`, `24`, `25`, `31`) e `test/lib/test-retention.js` (`TC-RET-15`).
- **Opt-in / E2E:** `AI_E2E=1` com `AICORE_KEY` — `test/integration/test-ai-e2e.js` contra o Orchestration real, com a versão pinada.
- **Smoke manual obrigatório:** a mensagem do erro na tela do `ctx-copilot` com a conversa desligada (elo 7, juízo do operador).
