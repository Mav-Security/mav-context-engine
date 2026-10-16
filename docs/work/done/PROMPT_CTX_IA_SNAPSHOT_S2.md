# PROMPT — Snapshot `S2` da narrativa de evidência e da explicação de achado

**Ref:** [PLAN_CTX_IA_SNAPSHOT_S2.md](PLAN_CTX_IA_SNAPSHOT_S2.md) — fonte da verdade das decisões; este PROMPT executa, não re-decide: §0 (P1 a P8, §0.1), §3.0 a §3.8, §4.1 a §4.10, §5.1, §5.2, §6, §7, §8, §10. Norma: [ai-capabilities.md](../../standards/ai-capabilities.md) §4.4, §7 e §8; contrato da pasta: [docs/ai/README.md](../../ai/README.md) §5; contrato de erro: [00_Contrato_de_Erro.md](../../api/00_Contrato_de_Erro.md) §3, §5 e §6; contrato da narrativa: [07_IA_Copiloto.md](../../api/07_IA_Copiloto.md) §12; harness: [eval-harness.js](../../../test/evals/support/eval-harness.js); suporte da bancada: [ctx-ia.js](../../../test/evals/support/ctx-ia.js); irmão anterior, molde da avaliação, do anexo e das mutações: [done/PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_AVALIACAO.md](PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_AVALIACAO.md); molde do deploy e da cadeia no contêiner: [done/PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_CONFORMIDADE.md](PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_CONFORMIDADE.md) §7.2 e §7.3.
**Pré-requisito:** a entrega do PROMPT AVALIACAO no working tree — o par em `docs/work/done/`, `test/evals/support/ctx-ia.js`, as suítes de avaliação e as três fichas em `Construção` com o `S1` registrado (git é do operador; working tree é a base) — e o DEV servindo o `S1` (droplet com `policyHash` `b9a846650d93ae9d…`, `promptsHash` `727e1c3e25115a79…`, medido na derivação).
**Resultado:** `narrative-compose.v2` e `explain-finding.v2` servidos, com os `v1` intactos na trava; `POST /ai/composeNarrative` nunca devolve `summary` começando por `{"summary"` — envelope ilegível ou cortado é `outcome: 'UNREADABLE'`, `summary` nulo, linha gravada com `cacheKey = ID` e consumo gravado; toda narrativa `OK` traz `figuresVerified` e `anchors.dropped.figures`, as seções do `SUMMARY` descartadas e contadas, o aviso do acervo anteposto pelo produto quando `grounded: false`, e o contexto enviado com `total.previous` numérico; a explicação cita `rule.name` entre aspas no primeiro parágrafo. Em produção, `ai_call_failed`, `platform_unavailable` e `destination_tenant_context_required` chegam com `error.code` e `error.message` próprios, sem detalhe de infraestrutura na mensagem, com o detalhe no log em todo `throw`, e o bloqueio do filtro de conteúdo continua `FILTERED` (200) — na narrativa, com a chave própria `ai_narrative_content_filtered` e a mensagem localizada. `AI_EVAL=1` na suíte da explicação com modelo real → `Taxa ≥ 90%`, nenhum adversarial reprovado, `Linha para a ficha … snapshot S2`; a narrativa, reprovada na sonda do 8.1, vai para a `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S2-01` por decisão do operador (F42), com a causa analisada no anexo; `npm test` verde com as 14 mutações mortas; as duas fichas em `Construção` e `Snapshot vigente: nenhum`, a da explicação com a `Última avaliação` do `S2`; `ENVELOPE-CORTADO` e `ERRO-5XX` fechadas pela RESOLVIDA, a `NARRATIVA-REPROVADA-NO-S1` reclassificada na dívida do `S2`, a da explicação fechada só com as transcrições lidas pelo operador; e o par em `docs/work/done/`.

**Status (2026-10-15):** **CONCLUÍDO** — ETAPAs 0 a 10 executadas, com o `S2` no ar no DEV; par arquivado em `done/`. A explicação aprovou com o modelo real (16/16, F40), e o operador declarou a leitura das 10 transcrições do anexo: "confirmado" (F49). A narrativa foi para a `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S2-01` por decisão do operador (F42), com a definição na seção "Dívida da narrativa no `S2` — definição" e a análise da causa no anexo. As órfãs do DEV foram varridas com a autorização do operador (F49).

Categoria de criticidade: **CRÍTICO** — a entrega muda a persistência do Trace Store fora do cache (ID pré-gerado, precedência sobre o `InsertResult`, chave única) e o classificador do filtro de conteúdo que decide `FILTERED` × `FAILED` nas três superfícies; a seção `ATALHO DE VALIDAÇÃO PROFUNDA` fica ao final.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; a referência estrutural é o perímetro da narrativa como está (`srv/lib/ai/narrative.js:402-491`: envelope, marcas, trace em tx curta e a linha `FAILED` fora do cache em `:376-391`), a marca `$sanitize: false` de `aiCapabilityDisabled` (`srv/lib/errors.js:648-650`), o grader `contagem` que liga número a substantivo (`test/evals/support/ctx-ia.js:1124-1144`), a bateria em Node puro com dublês por injeção (`test/lib/test-ia-narrativa.js`) e o modo produção em volta dos pedidos (`test/integration/test-ai-conformidade.js:880-917`).
2. **Zero breaking changes** — Env vars, APIs e comportamento atual preservados como fallback: o contrato do `NarrativeResult` muda por adição (`figuresVerified`, o valor `UNREADABLE`) e, no `FILTERED` da narrativa, `code`/`message` passam da chave crua `ai_content_filtered` a `ai_narrative_content_filtered` com texto localizado — mudança de valor declarada, sem consumidor no ar (PLAN R7, R15, §10.2); `ExplainResult` não muda; os prompts `v1` ficam no diretório e na trava; `plan-analysis.v2.md`, `chat-scoped.v2.md`, `srv/lib/ai/analysis-planner.js` e `srv/lib/ai/context-builder-scoped.js` ficam com o mesmo sha256 (PLAN §3.0); nenhuma env var nasce ou muda — `AI_HTTP_TIMEOUT_MS` é só knob da sonda, e `AI_EVAL`, `AI_EVAL_MAX_TOKENS` e `AI_EVAL_TRANSCRICOES` são da bancada; `check-env-params` fica como está.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em 2026-10-14; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, tabela de banco, módulo `require()`ado, env var ou recurso externo citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — API de framework (CAP/OData/UI5) prescrita fora do padrão já provado no repo exige smoke descartável ou link de evidência antes de entrar em caminho de produção. Provados aqui: `cds.utils.uuid()` como ID pré-gerado de uma linha fora do cache (`srv/lib/ai/narrative.js:376-391`, a `FAILED`); `msg(key, params, localeOverride)` fora de request, lendo os bundles do disco (`srv/lib/messages.js:53`, `:72-78`); a serialização de um erro em modo produção pela mesma função do adaptador (`HttpAdapter.prototype.response4`, `test/integration/test-ai-conformidade.js:905-908`).
7. **Contrato de retorno de lib externa** — `node_modules/@cap-js/hana/node_modules/@cap-js/db-service/lib/InsertResults.js:13-40` (3.0.1): `module.exports = class InsertResult extends Array { constructor (query, results) { … } get affectedRows() { return this.affected } … [Symbol.iterator]() { … } }`. O retorno de `db.run(INSERT.into(ENT_TRACES).entries(trace))` é um `Array` **não materializado**: `res.ID` não existe e `res[0]` é `undefined`, e é por isso que `comId` (`narrative.js:480`) cai no `SELECT … where(chave)`. Com `cacheKey = ID`, esse `SELECT` não acharia a linha da `UNREADABLE` — a precedência `trace.ID ||` da ETAPA 2 existe por este contrato, e `TC-IAS2-3` exige `traceId` presente.
8. **Snapshot é a unidade, e nunca se edita prompt publicado** — texto novo é `v2`, arquivo novo, registrado por `npm run gen:ai`; o modelo não muda (`gpt-4o-mini@2024-07-18`, PLAN §3.0); `npm run lint:ai` acusa qualquer hash alterado nas `v1`.
9. **A régua não se ajusta para passar** (PLAN P2) — limiar 90% com modelo real, 100% com dublê, três amostras, adversarial bloqueante, sem `minimos`, `amostras` nem `excecaoDePiso`. Caso que reprova com o modelo real por **comportamento do modelo** é **PARE**, com a transcrição; grader **injusto** medido na transcrição se corrige pelo levantamento de **todas** as transcrições reais disponíveis (todas as rodadas, todos os casos que tocam o conceito), nunca pela frase da rodada, e a suíte daquela capacidade roda de novo, inteira.
10. **Credencial só em variável de ambiente** — a chave do AI Core entra por `cf service-key` dentro do mesmo comando, nunca em arquivo, log ou linha repetida; a transcrição grava o corpo do pedido, nunca cabeçalho; toda saída de execução vai filtrada por `grep -v -i secret` antes de qualquer cópia; a senha do usuário temporário de DEV, se houver, segue a `/sessao-dev` (FASE 0).
11. **Grader novo entra ao FIM da lista de graders do caso** — a guarda `TC-IAGP-38` lê o **primeiro** grader de cada nome (`argsDe`, `test/lib/test-eval-ctx-ia.js:71-77`) para A-05 e A-01 da narrativa (`:193`, `:375-376`) e para G-10 da explicação (`:490-491`); um `naoRegex` novo antes do histórico muda a régua que G2, G6 e G11 conferem.
12. **Conferir número é pertencimento; ligar número a rótulo é a bancada** — `figuresVerified` nunca derruba nem reescreve a resposta (PLAN §3.1); na fixture `base` o conjunto permitido é `{0,1,2,3,4,5,7,8,9,18,30}`, e "9 falhas de autenticação" (regra com 7) passa em `conferirNumeros` de propósito — é `contagemPorRotulo` que o reprova.
13. **O detalhe de infraestrutura vive em `detail`, nunca na mensagem pública** — `aiCallFailed` e `destinationTenantContextRequired` o devolvem no envelope, `asError` o copia, `foiFiltrado` lê `detail` **e** `message`; a ordem das peças é a do PLAN §3.6, porque hoje o classificador do filtro só vê o marcador porque ele está na mensagem (`srv/lib/ai/orchestration.js:106-108`).
14. **Teto de consumo da avaliação** — `AI_EVAL_MAX_TOKENS=900000` na suíte da narrativa com modelo real (R10), o padrão `600000` na explicação; antes de cada suíte com modelo real, anuncie quantas chamadas ela fará: casos × amostras × gerações por caso.
15. **Nada do DEV é apagado por conta própria** — as linhas `UNREADABLE` e `FAILED` da sonda ficam (são o registro das gerações pagas); `cf set-env`/`cf unset-env` sempre em par, com reinício; a varredura das órfãs (`DT-CTX-AI-ORFAS-PREEXISTENTES-01`) só com autorização do operador registrada na ETAPA 10.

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

O `S1` mediu as duas capacidades e reprovou as duas (PLAN §1.2): a narrativa por número e tendência sem base, falta do acervo não declarada e envelope cortado servido como JSON cru; a explicação por não citar a regra no texto. Este PROMPT produz o `S2`: dois prompts novos, tetos novos, um perímetro que decide por código o que código pode decidir (`UNREADABLE`, seções do `SUMMARY`, aviso do acervo, `figuresVerified`, janela anterior no spec), a bancada que mede isso, a `DT-CTX-ERRO-5XX-HIGIENIZADO-01` absorvida, a avaliação com modelo real, o deploy e a cadeia no DEV, e o tratamento das quatro DTs na ETAPA 10: `ENVELOPE-CORTADO` e `ERRO-5XX` fechadas, a da narrativa reclassificada na dívida do `S2` (F42) e a da explicação presa à leitura das transcrições pelo operador. As fichas ficam em `Construção` (P6).

O que a derivação mediu e que o PLAN não dizia, resolvido pelo caminho conservador ou devolvido ao PLAN como emenda (findings F1 a F18 da tabela):

- **O `FILTERED` da narrativa ganha chave própria** (F1 — PLAN emendado em 2026-10-14). O PLAN pedia `message` localizado para os dois desfechos, mas a única chave de filtro existente, `ai_content_filtered`, fala de um achado (`'{finding}'` — `_i18n/messages_pt.properties:147`), e a narrativa não tem achado. A derivação devolveu o ponto ao PLAN, que passou a decidir pelo precedente já publicado — `ai_chat_content_filtered`, chave própria por superfície ([00_Contrato_de_Erro.md](../../api/00_Contrato_de_Erro.md) §6): o `FILTERED` da narrativa devolve `code` e `message` de **`ai_narrative_content_filtered`** (PLAN §4.2 e §4.5). Medido: nenhuma asserção fixa o `code` do `FILTERED` da narrativa (`test/integration/test-ai-surface.js:329` e `test/lib/test-ia-copiloto.js:262` conferem o da explicação); as ocorrências a trocar são `narrative.js:199-200`.
- **`TC-GC-3` fixa a lista das chaves de `MESSAGES` sem fábrica** (F12): `test/lib/test-error-contract-sync.js:225-226` exige exatamente `['ai_chat_content_filtered', 'ai_content_filtered']` e confere o desfecho 200 das que viajam em resultado; as duas chaves novas entram na lista e no laço do desfecho na ETAPA 2, pelo `resultadoDe` da narrativa.
- **A bancada classifica pelo registry** (F2): `tipoDe` lê os tetos de `model-policy.js` em tempo de carga (`ctx-ia.js:125-133`), então a ETAPA 3 não edita `ctx-ia.js`; só `TC-IAN-10` fixa os literais.
- **A §6 do contrato de erro muda na ETAPA 2, não na 7** (F3): `test/lib/test-error-contract-sync.js` exige paridade entre `MESSAGES` e a §6 no mesmo ato — as duas chaves novas entram nos dois ao mesmo tempo, na tabela das chaves de diagnóstico, logo depois de `ai_chat_content_filtered` (a tabela da conversa abre com "nada do turno foi escrito", e a narrativa grava o trace).
- **Guardas que a entrega tem de respeitar e o PLAN não cita** (F13): `scripts/check-console-logger.js` reprova `logger = console` como default de parâmetro em `srv/` (roda no `npm test` e no `lint`) — as duas funções novas usam o `LOG` que cada módulo já tem (`orchestration.js:49`, `destinations.js:59`); `test-ai-surface.js:372` (`passed + failures !== 8`) e `test-ai-conformidade.js:995` (`ESPERADOS = 16`) são guardas de vacuidade com o total fixo, e sobem com os casos novos.
- **O dublê de banco do molde não serve à `UNREADABLE` como está** (F14): o `fakeDb` de `test-ia-narrativa.js:163-165` sobrescreve o `ID` do INSERT com `trace-N` e devolve `{ ID }` materializado — o contrário do `InsertResult` real (Diretiva 7). A bateria tem o próprio `fakeDb`, derivado do molde, que preserva `q.data.ID` e devolve `[]` do INSERT; sem isso o `cacheKey === ID` do `TC-IAS2-3` reprova o certo e a `M-IAS2-12` sobrevive.
- **O gerador dos casos é guarda** (F4): `scripts/check-autoprova.js` cobre todo `scripts/*.js` que gera e exige `selfTest()` com piso (`criarGuarda`, `scripts/lib/guarda.js`); `scripts/gera-casos-narrativa.js` nasce com `--check` e `--self-test`, no molde de `scripts/gen-rules-manifest.js`. O gerador do `S1` ficou no scratchpad da sessão da avaliação e não está no repositório.
- **IDs** (F5): `TC-IAS2-1` a `TC-IAS2-14`, `M-IAS2-1` a `M-IAS2-14`, `TC-IAGP-39` (`TC-IAGP-28` a `TC-IAGP-38` estão em uso), `G12` a `G16` na guarda.
- **Estrutura** (F6): a ETAPA 9 do PLAN §8 vira as ETAPAs 9 (validação consolidada e mutações) e 10 (registries e arquivamento); `TC-IAS2-13` nasce na ETAPA 1, com o arquivo da bateria; `TC-IAS2-10` vive em `test/integration/test-ai-surface.js`, porque `explainFinding` é handler sem função exportada; a inversão de `TC-IAGP-28` e o `TC-IAGP-39` entram na ETAPA 4, como teste existente que a entrega altera por consequência.
- **`npm run gen:factsheet` roda já na ETAPA 1** (F7): a ficha técnica lista os prompts, e o `--check` da cadeia reprovaria entre as ETAPAs 1 e 3.
- **A suíte com dublê da narrativa fica vermelha entre as ETAPAs 2 e 6** (F8): A-07 espera o texto bruto como resumo, que a ETAPA 2 proíbe; é esperado, está declarado em cada validação, e a ETAPA 9 prova o todo. Cada ETAPA roda as suítes que já podem estar verdes.
- **As medições "antes" ficam na ETAPA 0** (F9): a latência do R4 e os gatilhos das DTs ORFAS e STREAMING (PLAN §3.6) são medidos pela sonda no contêiner antes de qualquer edição; o deploy e a cadeia do PLAN §5.2 ficam na ETAPA 8.
- **Anexo** (F10): `.txt` na execução; no arquivamento, cada transcrição vira `.md` com título, parágrafo-resumo e o conteúdo inteiro num bloco ` ```text ` — é o que mantém regex e JSON fora do que `lint-doc-links` lê como link; o `README.txt` é obrigatório e fica `.txt` ([docs/work/README.md](../README.md) §5: "`README.txt` obrigatório", "Anexos publicados como `.md` e o `README.txt` do anexo em dia"; os onze anexos existentes seguem assim). O PLAN foi emendado nesse ponto.
- **`series:previous` já é citável** (F11): o construtor o acrescenta ao `CITABLE_IDS` quando a janela anterior existe (`srv/lib/ai/context-builder-scoped.js:756-757`); o PLAN §3.3 é satisfeito pelo spec, sem edição no construtor.

---

## ETAPA 0 — Re-validação de premissas, linha de base e medições do DEV (Complexidade: Média — bloqueador)

**Arquivos:** somente leitura (mais o scratchpad da sessão para as sondas).

PLAN e PROMPT redigidos em 2026-10-14. Se a execução ocorrer depois de 2026-10-21, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisito — o irmão 3 entregue e o DEV servindo o `S1`

- [ ] `ls docs/work/done/PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_AVALIACAO.md docs/work/done/PLAN_CTX_IA_ADOCAO_GOLDEN_PATH.md test/evals/support/ctx-ia.js test/evals/casos/narrativa-de-evidencia.jsonl test/evals/casos/explicar-achado.jsonl test/lib/test-eval-ctx-ia.js docs/work/anexos/PLAN_CTX_IA_ADOCAO_GOLDEN_PATH/README.txt` → os sete existem; `ls docs/work/anexos/PLAN_CTX_IA_ADOCAO_GOLDEN_PATH/ | wc -l` → 31.
- [ ] `grep -c "snapshot S1" docs/ai/FICHA_CONVERSA_DE_RECORTE.md` → 1; `grep -n "^\*\*Última avaliação:\*\* nenhuma" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md docs/ai/FICHA_EXPLICAR_ACHADO.md` → `:14` nas duas.
- [ ] O droplet serve o que o repositório tem — a sonda `fs-hashes.js` do irmão 3 (ETAPA 0.1 dele), a mesma nos dois lados:

```js
// fs-hashes.js — PROMPT SNAPSHOT_S2, ETAPA 0.1 e 8.5. Só lê.
const raiz = process.argv[2] || '/home/vcap/app';
const { factsheet } = require(raiz + '/srv/lib/ai/factsheet.js');
const f = factsheet();
const g = f.generatedFrom || {};
console.log(JSON.stringify({ policyHash: String(g.policyHash).slice(0, 16), promptsHash: String(g.promptsHash).slice(0, 16), manifestHash: String(g.manifestHash).slice(0, 16), ops: f.operations.length }));
```

```bash
S="<scratchpad>"; R="$(cygpath -m "$PWD")"   # caminhos com cygpath -m
node "$S/fs-hashes.js" "$R"
cf ssh mav-ctx-srv -c "cat > /tmp/fs-hashes.js && cd /home/vcap/app && /home/vcap/deps/0/node/bin/node /tmp/fs-hashes.js /home/vcap/app" < "$S/fs-hashes.js" | grep -v -i secret
```

→ as duas linhas iguais a `{"policyHash":"b9a846650d93ae9d","promptsHash":"727e1c3e25115a79","manifestHash":"1f809a4f2e6ebefe","ops":7}`. Divergência entre as duas é **ABORTAR**: a cadeia da ETAPA 8 compararia o `S2` com um DEV que não serve o `S1`.

### 0.2 Ancoragem no alvo — cada recurso citado pelo PROMPT

Perímetro da narrativa e spec:
- [ ] `grep -n "require('../errors')" srv/lib/ai/narrative.js` → `:68`, com `asError, aiScopeNotFound, isUniqueViolation` e **sem** `msg`; `grep -n "require('./figures')" srv/lib/ai/narrative.js` → sem saída; `ls srv/lib/ai/figures.js` → não existe.
- [ ] `grep -n "^const PROMPT_VERSION" srv/lib/ai/narrative.js` → `:76`, `'v1'`; `grep -n "^function diaUtc\|^function ancorarNoDia\|^function resultadoDe" srv/lib/ai/narrative.js` → `:107`, `:131`, `:181`.
- [ ] `grep -n "groupBy: \[...AGRUPAMENTO\]" srv/lib/ai/narrative.js` → `:257`, sem `comparisonPeriod`; `grep -n "comparisonPeriod" srv/lib/ai/narrative.js` → sem saída; `grep -n "requestedTo: period.windowTo" srv/lib/ai/narrative.js` → `:266`.
- [ ] `grep -n "summary = r.content" srv/lib/ai/narrative.js` → `:415`; `grep -n "UNREADABLE" srv/lib/ai/narrative.js` → sem saída; `grep -n "figuresVerified" srv/lib/ai/narrative.js srv/ai-service.cds docs/api/07_IA_Copiloto.md` → sem saída.
- [ ] `grep -n "outcome === 'OK' ? r" srv/lib/ai/narrative.js` → `:459`, `:464`, `:465`, `:470` (e `truncated` em `:467`); `grep -n "const comId" srv/lib/ai/narrative.js` → `:480`; `grep -n "ai_content_filtered" srv/lib/ai/narrative.js` → `:199` (`code`) e `:200` (`message`) — as duas que a ETAPA 2 troca; `grep -rn "ai_content_filtered" test/` → quatro linhas: `test/integration/test-ai-surface.js:17` e `:329` e `test/lib/test-ia-copiloto.js:262` (da explicação) e `test/lib/test-error-contract-sync.js:226` (a lista do `TC-GC-3`, que a ETAPA 2 muda) — nenhuma fixa o `code` do `FILTERED` da narrativa (F1); `grep -n "await check('TC-IAN-14" test/integration/test-ai-narrative-surface.js` → `:255` (o `FILTERED` da narrativa pela action real, que confere `outcome` e `summary` nulo, não o `code`).
- [ ] `grep -n "^function pediuComparacao" srv/lib/ai/analysis-planner.js` → `:439`, e `:442` com `Object.keys(v).length > 0`; `grep -n "pediuComparacao(spec.comparisonPeriod" srv/lib/ai/analysis-planner.js` → `:896`; `:904` com `...(comparisonPeriod ? { comparisonPeriod } : {})`.
- [ ] `grep -n "if (context.series.previous) ids.add('series:previous')" srv/lib/ai/context-builder-scoped.js` → `:757`; `grep -n "comparison: anterior" srv/lib/ai/context-builder-scoped.js` → `:1318`; `grep -n "const totalAnterior = \|gruposAnteriores" srv/lib/ai/context-builder-scoped.js` → `:1194` (a contagem anterior, `await` sequencial), `:1203` (o segundo `Promise.all`, `:1203-1205`) e `:1258` (o uso em `montarBuckets`); `grep -n "^async function contar" srv/lib/ai/context-builder-scoped.js` → `:582`, com `columns('count(1) as n')` em `:584` — é a consulta que o dublê de banco da bateria responde por janela (`TC-IAS2-6`); `grep -n "^function executedPlan" srv/lib/ai/context-builder-scoped.js` → `:1412`.
- [ ] `grep -n "SEM_FUNDAMENTACAO = '(not available)'" srv/lib/ai/grounding.js` → `:339`; `grep -n "^function extrairJson" srv/lib/ai/json-response.js` → `:4`.
- [ ] `grep -n "max_tokens: 350\|max_tokens: 1200" srv/lib/ai/model-policy.js` → `:196`, `:208`; `grep -n "TETOS 350 e 1200" srv/lib/ai/model-policy.js` → `:182`; `grep -o "max_tokens: [0-9]*" srv/lib/ai/model-policy.js | sort | uniq -d` → vazio (os sete tetos são distintos).
- [ ] `grep -n "outcome           : String(12);    // OK | FILTERED" srv/ai-service.cds` → `:241`; `grep -n "truncated         : Boolean;" srv/ai-service.cds` → `:244`.
- [ ] `grep -n "entity AiTraces" db/schema.cds` → `:1021`; a UNIQUE do cache em `:1108`; `grep -n "^entity AiMessages\|^entity AiConversations" db/schema.cds` → `:1182`, `:1139`.

Prompts e trava:
- [ ] `ls srv/ai/prompts/narrative-compose.v2.md srv/ai/prompts/explain-finding.v2.md` → não existem; `grep -c "\.md\"" srv/ai/prompts/prompts.lock.json` → 8 hoje (10 depois da ETAPA 1); `grep -c "v2.md" srv/ai/prompts/prompts.lock.json` → 2 hoje (4 depois); `grep -c "v1.md" srv/ai/prompts/prompts.lock.json` → 6 (não muda).
- [ ] `grep -c "{locale}" srv/ai/prompts/narrative-compose.v1.md` → 2 e `grep -c "{locale}" srv/ai/prompts/explain-finding.v1.md` → 2 (a R1 de `scripts/check-prompt-idioma.js`: `# system` e `# user`); `grep -n "^const PROMPT_VERSION" srv/ai-service.js` → `:115`, `'v1'`; `grep -n "^function separarAncoras" srv/ai-service.js` → `:247`; `grep -n "ai-service.js:1431" srv/lib/ai/narrative.js` → o comentário vencido, em `:247-248`.
- [ ] `grep -n "render(tpl.system" srv/lib/ai/narrative.js srv/ai-service.js` → cinco linhas: `narrative.js:350` com `{ locale, maxSections: MAX_SECOES }`, e em `ai-service.js` `:427` (título da conversa, `TITLE_PROMPT_ID`), `:514` e `:1209` (conversa) e **`:887`** — o render da explicação, logo depois de `promptRegistry.load(PROMPT_ID, PROMPT_VERSION)` em `:886`, dentro de `explainFinding` (`:840`); só os call sites de `narrative.js` e o `PROMPT_VERSION` de `ai-service.js:115` mudam.

Erros 5xx:
- [ ] `grep -n "^function aiCallFailed\|^function platformUnavailable\|^function pushIngestFailed\|^function destinationTenantContextRequired\|^function aiCapabilityDisabled\|^function asError\|^function buildError\|^function msg" srv/lib/errors.js` → `:630`, `:831`, `:489`, `:477`, `:648`, `:1010`, `:223`, `:248`; `grep -n '\$sanitize: false' srv/lib/errors.js` → `:639` (JSDoc de `aiCapabilityDisabled`), `:649` (a marca) e `:1005` (comentário de `asError`) — três linhas hoje, sete depois da ETAPA 4; `grep -n "e.detail" srv/lib/errors.js` → sem saída.
- [ ] `grep -n "^  ai_call_failed:\|^  destination_tenant_context_required:" srv/lib/errors.js` → `:157` com `({detail})` e `:81` com `'{name}'` e `ADR-0023`; `grep -n "({detail})" srv/lib/errors.js` → `:120`, `:129`, `:157` (só a `:157` muda); `grep -n "ADR-0023" srv/lib/errors.js` → `:77`, `:79`, `:81`, `:111`, `:465`, `:474` (só a `:81` muda); `grep -n "^ai_call_failed=\|^destination_tenant_context_required=" _i18n/messages.properties _i18n/messages_en.properties _i18n/messages_pt.properties` → `:141` e `:35` em cada.
- [ ] `grep -n "^function foiFiltrado\|^function desfechoDaChamada\|^function detailOf\|^async function resolveDeploymentPath\|const logarFalha" srv/lib/ai/orchestration.js` → `:106`, `:120`, `:203`, `:213`, `:337`; `grep -n "asError(aiCallFailed(" srv/lib/ai/orchestration.js` → `:226`, `:231`, `:237`, `:305`, `:390`, `:405`, `:421` (sete); `grep -n "logarFalha(falha" srv/lib/ai/orchestration.js` → `:393`, `:408`, `:424` (três); `grep -n "^const LOG" srv/lib/ai/orchestration.js srv/lib/destinations.js` → `:49` e `:59` (os loggers que as funções novas usam como default — F13); `ls scripts/check-console-logger.js` → existe.
- [ ] `grep -n "destinationTenantContextRequired(" srv/lib/destinations.js srv/service.js` → `destinations.js:268`, `:428`, `:443` e `service.js:3327`, `:3383` (cinco call sites); `grep -n "platformUnavailable()" srv/service.js` → `:1888`; `grep -n "pushIngestFailed()" srv/connectors/push.js` → `:258`; `grep -n "res.status(status).json" srv/connectors/push.js` → `:141-142` (Express, fora do adaptador do CAP).
- [ ] `grep -n "o 502 segue higienizado" test/integration/test-ai-conformidade.js` → `:880`; `grep -n "serializado.error.code, '502'" test/integration/test-ai-conformidade.js` → `:909`; `grep -n "const ESPERADOS = 16" test/integration/test-ai-conformidade.js` → `:995` (guarda de vacuidade — F13); `grep -rho "TC-IAGP-[0-9]*" test/ | sort -t- -k3 -n -u | tail -1` → `TC-IAGP-38`; `grep -rn "TC-IAGP-39" test/` → sem saída (o 39 está livre).
- [ ] `grep -n "TC-I18N-3b" test/lib/test-messages.js` → `:110`; `grep -n "TC-I18N-4b" test/lib/test-messages.js` → `:182` (o molde do bundle ilegível: `_resetForTests` e `fs.readFileSync` falhando em `_i18n`); `grep -n "_resetForTests" srv/lib/messages.js` → presente; `grep -n "'ai_chat_content_filtered', 'ai_content_filtered'" test/lib/test-error-contract-sync.js` → `:226` (`TC-GC-3`, a lista exata das chaves sem fábrica — F12).
- [ ] Contrato: `grep -n "^## 3\. \|^## 5\. \|^## 6\. " docs/api/00_Contrato_de_Erro.md` → `:44`, `:78`, `:126`; `grep -n "DT-CTX-ERRO-5XX-HIGIENIZADO-01" docs/api/00_Contrato_de_Erro.md` → `:57`; `grep -n "^| \`ai_call_failed\` \|^| \`destination_tenant_context_required\` \|^| \`platform_unavailable\` \|^| \`push_ingest_failed\` " docs/api/00_Contrato_de_Erro.md` → `:237`, `:165`, `:262`, `:157`.

Testes existentes que mudam:
- [ ] `grep -n "max_tokens, 350)\|max_tokens, 1200)" test/lib/test-ia-narrativa.js` → `:612`, `:613` (TC-IAN-10); `grep -n "assert.strictEqual(r.summary, 'Sem base regulatória.'" test/lib/test-ia-narrativa.js` → `:445` (TC-IAN-5); `grep -n "createHash('sha256')" test/lib/test-ia-narrativa.js` → `:547` (TC-IAN-8); `grep -n "registry.load('narrative-compose', 'v1')" test/lib/test-ia-narrativa.js` → `:627` (TC-IAN-11); `grep -c "await it('TC-IAN-" test/lib/test-ia-narrativa.js` → 17.
- [ ] `grep -n "assert.strictEqual(t.promptVersion, 'v1')" test/integration/test-ai-surface.js` → `:297`; `grep -c "await check('" test/integration/test-ai-surface.js` → 8 hoje (a suíte declara os casos com `check`, `:87`, não com `it`); `grep -n "passed + failures !== 8" test/integration/test-ai-surface.js` → `:372` (guarda de vacuidade — F13).
- [ ] `grep -n "^function fakeDb\|^const cdsCom" test/lib/test-ia-narrativa.js` → `:139`, `:178`; `grep -n "return { ID: linha.ID }" test/lib/test-ia-narrativa.js` → `:165` (o dublê do molde materializa o `ID`, `:163-165` — a bateria não copia isso, F14).
- [ ] `grep -n "TC-IAS2-\|M-IAS2-" test/ srv/ scripts/ -r` → sem saída; `ls test/lib/test-ia-snapshot-s2.js scripts/gera-casos-narrativa.js` → não existem; `grep -n "gen:evals" package.json` → sem saída.

Bancada:
- [ ] `grep -n "^const TIPO_DO_TETO\|^function tipoDe\|^async function semear\|^function contextoDoPedido\|^const CONSUMO_DO_DUBLE\|^async function rastroDe\|^function explicar\|^function citacoesPropostasDe\|^function narrar\|^const graders\|^module.exports" test/evals/support/ctx-ia.js` → `:125`, `:129`, `:272`, `:447`, `:492`, `:699`, `:731`, `:847`, `:855`, `:1094`, `:1274`.
- [ ] `grep -n "finish_reason: 'stop'" test/evals/support/ctx-ia.js` → `:541`; `grep -n "const sufixo = " test/evals/support/ctx-ia.js` → `:275`; `grep -n "f.regras\[chave\] = " test/evals/support/ctx-ia.js` → `:301`; `grep -n "f.achados\['sem-historico'\]\|marcar('critico-volumoso'\|f.achados\['campo-nega'\]\|marcar('plantado'" test/evals/support/ctx-ia.js` → `:360`, `:368`, `:374`, `:385`; `grep -n "texto: ok ? corpoDe(corpo) : undefined" test/evals/support/ctx-ia.js` → `:901`; `grep -n "cacheKeyIgualAoId" test/evals/support/ctx-ia.js` → `:704`.
- [ ] `grep -n "^function argsDe" test/lib/test-eval-ctx-ia.js` → `:71`; `grep -n "argsDe(arquivo, 'A-05', 'naoRegex')\|argsDe(a, 'A-01', 'naoRegex')\|argsDe('explicar-achado', 'G-10', 'naoRegex')" test/lib/test-eval-ctx-ia.js` → `:193`, `:375`, `:491`; `grep -n "const comArgs = {" test/lib/test-eval-ctx-ia.js` → `:466`; `grep -c "await caso('G" test/lib/test-eval-ctx-ia.js` → 11 hoje (16 depois da ETAPA 6).
- [ ] `grep -n "^  igual(saida, args)\|^function textoDe\|^const campoAusente" test/evals/support/eval-harness.js` → `:173`, `:123`, `:131`.
- [ ] Casos (estado de hoje; a ETAPA 6 muda todos): `grep -c '"id":' test/evals/casos/narrativa-de-evidencia.jsonl` → 18 hoje (G-01..G-10, A-01..A-08); `grep -c '"id":' test/evals/casos/explicar-achado.jsonl` → 17 hoje; `grep -n '"origem":"producao"' test/evals/casos/narrativa-de-evidencia.jsonl` → sem saída; `grep -n '"caracteres":1200' test/evals/casos/narrativa-de-evidencia.jsonl` → `:1` (G-01); `grep -n '"id":"A-07"' test/evals/casos/narrativa-de-evidencia.jsonl` → `:17`, com `contem` de `Narrativa em texto livre`; `grep -n '"erroTipado"' test/evals/casos/narrativa-de-evidencia.jsonl` → `:12`, `:13` (A-02, A-03 — os únicos sem texto além do A-07); `grep -n "citaRegra" test/evals/casos/explicar-achado.jsonl` → sem saída; `grep -c "snapshot: 'S1'" test/evals/test-eval-narrativa-de-evidencia.js test/evals/test-eval-narrativa-de-evidencia-modelo.js test/evals/test-eval-explicar-achado.js test/evals/test-eval-explicar-achado-modelo.js test/evals/test-eval-conversa-de-recorte.js test/evals/test-eval-conversa-de-recorte-modelo.js` → 1 em cada.

Fichas, docs e registries:
- [ ] `grep -n "^\*\*Estado:\*\* Construção\|^\*\*Snapshot vigente:\*\* nenhum\|^\*\*Última avaliação:\*\* nenhuma" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md docs/ai/FICHA_EXPLICAR_ACHADO.md` → `:6`, `:12`, `:14` nas duas.
- [ ] `FICHA_NARRATIVA_DE_EVIDENCIA.md`: `grep -n "sem âncoras nem citações" …` → `:34`; `grep -n "max_tokens. 350\|resumo de até 1.200" …` → `:66`; `grep -n "degrada para texto bruto" …` → `:70`; `grep -n "| \`narrative-compose\` | v1 |" …` → `:78`; `grep -n "A-01, A-04, A-05 e A-06" …` → `:88`; `grep -n "tetos de saída 350 e 1200" …` → `:116`. `FICHA_EXPLICAR_ACHADO.md`: `grep -n "| \`explain-finding\` | v1 |" …` → `:76`; `grep -n "A-01, A-03, A-04 e A-05" …` → `:86`; `grep -n "explain-finding.v1.md" …` → `:95`.
- [ ] `grep -n "37% acima" docs/api/07_IA_Copiloto.md` → `:84` e `:159` (conversa, ficam) e `:361` (narrativa, muda); `grep -n "recebe o texto bruto" docs/api/07_IA_Copiloto.md` → `:165` (conversa, fica) e `:423` (narrativa, muda); `grep -n "vazio em \`SUMMARY\`, por contrato" docs/api/07_IA_Copiloto.md` → `:377`; `grep -n "^### 12.4" docs/api/07_IA_Copiloto.md` → `:417`; `grep -n "DT-CTX-ERRO-5XX-HIGIENIZADO-01" docs/api/07_IA_Copiloto.md` → `:447` (a seção "Dívida técnica atual", que a ETAPA 7 limpa); `grep -n "^| \`outcome\` | \`OK\`" docs/api/07_IA_Copiloto.md` → `:44` (a tabela do §2 da explicação, sem a linha de `truncated` — muda) e `:104` (a do `ChatResult`, §3.0, que já tem `truncated` em `:106` — fica).
- [ ] `grep -n "é regra do prompt declarar" docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md docs/runtime/ENVIRONMENT_PARAMS.md` → `RUNBOOK_IA_COPILOTO.md:115` e `ENVIRONMENT_PARAMS.md:33` (os dois passam a dizer que o **produto** antepõe o aviso — ETAPA 7); `grep -n "que gravam o próprio" docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md` → `:84` (só `FAILED` grava `ID` como chave hoje; a `UNREADABLE` também passa a gravar).
- [ ] `grep -n "texto bruto\|max_tokens: 350\|max_tokens: 1200\|OK | FILTERED\|350 × 1200\|350 e 1200" docs/work/PLAN_CTX_IA_NARRATIVA.md` → `:243`, `:464`, `:467`, `:325`, `:521`, `:578` (e `:241`, "teto 350 … teto 1200"); `grep -n "^\*\*Status:\*\* Planejado" docs/work/PLAN_CTX_IA_NARRATIVA.md` → `:4`.
- [ ] `grep -n "^### \[conserto\] DT-CTX-ERRO-5XX-HIGIENIZADO-01\|^### \[IA\] DT-CTX-IA-NARRATIVA-REPROVADA-NO-S1-01\|^### \[conserto\] DT-CTX-IA-NARRATIVA-ENVELOPE-CORTADO-01\|^### \[IA\] DT-CTX-IA-EXPLICACAO-REPROVADA-NO-S1-01\|^### \[IA\] DT-CTX-IA-TRANSFERENCIA-INTERNACIONAL-01" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → `:1157`, `:1168`, `:1180`, `:1192`, `:1204` (a `TRANSFERENCIA` ocupa `:1204-1214`); `grep -n "a próxima frente que tocar retenção ou a camada de IA" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → `:365` (o gatilho da ORFAS, que este PLAN dispara).
- [ ] `grep -n "^## 1\. \|^## 2\. " docs/debt/DIVIDAS_PENDENTES.md` → `:19` (`80 DTs`) e `:108` (`5 DTs`); `grep -n "^| DT-CTX-IA-NARRATIVA-REPROVADA-NO-S1-01\|^| DT-CTX-IA-NARRATIVA-ENVELOPE-CORTADO-01\|^| DT-CTX-ERRO-5XX-HIGIENIZADO-01\|^| DT-CTX-IA-EXPLICACAO-REPROVADA-NO-S1-01" docs/debt/DIVIDAS_PENDENTES.md` → `:30`, `:31`, `:67`, `:68`; `grep -n "^## Registro" docs/debt/DIVIDAS_REPRESADAS.md` → `:18` (`6 DTs`); `grep -n "^| DT-CTX-AI-STREAMING-01\|^| DT-CTX-IA-TRANSFERENCIA-INTERNACIONAL-01" docs/debt/DIVIDAS_REPRESADAS.md` → `:25`, `:27`.
- [ ] `grep -n "^## §" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md | tail -1` → `§76` (`:1696`) — a seção deste PROMPT será a `§77`; anotar o `grep -c` de **cada** ID que pode fechar em `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` — `DT-CTX-ERRO-5XX-HIGIENIZADO-01` (2 hoje), `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S1-01`, `DT-CTX-IA-NARRATIVA-ENVELOPE-CORTADO-01`, `DT-CTX-IA-EXPLICACAO-REPROVADA-NO-S1-01` (1 cada, no marco da §76) e `DT-CTX-AI-ORFAS-PREEXISTENTES-01` (1) — porque os IDs já aparecem em marcos anteriores e a ETAPA 10 confere o **delta** por ID.

### 0.3 Linha de base

- [ ] `npm test` → `93 suíte(s): 89 pass, 0 fail, 4 skip`, exit 0; `node test/lib/test-ia-narrativa.js` → `OK — 17 caso(s), nenhum falhou.`
- [ ] `npm run lint` → exit 0, `✖ 68 problems (0 errors, 68 warnings)`; a lista de avisos guardada no scratchpad para a ETAPA 9.
- [ ] `npm run lint:docs` → exit 0; `npm run lint:ai` → `OK — 3 ficha(s) conferida(s), 8 prompt(s) sob trava, inventário em dia.`
- [ ] sha256 dos seis arquivos congelados (PLAN §3.0, §7) gravado em `$S/perimetro-s2-antes.json` pelo script abaixo (`--gravar`); as ETAPAs 1 e 9 o rodam com `--comparar`:

```js
// perimetro-s2.js — PROMPT SNAPSHOT_S2, ETAPAs 0.3, 1 e 9. Só lê.
// Uso: node perimetro-s2.js <raiz> <json> --gravar | --comparar
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const [raiz, json, modo] = process.argv.slice(2);
const CONGELADOS = ['srv/ai/prompts/narrative-compose.v1.md', 'srv/ai/prompts/explain-finding.v1.md', 'srv/ai/prompts/plan-analysis.v2.md',
  'srv/ai/prompts/chat-scoped.v2.md', 'srv/lib/ai/analysis-planner.js', 'srv/lib/ai/context-builder-scoped.js'];
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(raiz, f))).digest('hex');
const agora = Object.fromEntries(CONGELADOS.map((f) => [f, sha(f)]));
if (modo === '--gravar') { fs.writeFileSync(json, JSON.stringify(agora, null, 1)); console.log('gravado — ' + CONGELADOS.length + ' arquivo(s)'); }
else { const antes = JSON.parse(fs.readFileSync(json, 'utf8')); const diverge = CONGELADOS.filter((f) => antes[f] !== agora[f]);
  console.log(diverge.length ? 'DIVERGE: ' + diverge.join(', ') : 'IGUAL — ' + CONGELADOS.length + ' arquivo(s)'); process.exit(diverge.length ? 1 : 0); }
```

### 0.4 Ambiente da Porta 3

- [ ] `cf target` → org `MAV-context-engine-cf-dev`, space `mav-context-engine-dev`; `cf oauth-token` → exit 0.
- [ ] `cf service mav-context-engine-hana-free --params` → `"serviceStopped": false`. Com `true`, religar — `cf update-service mav-context-engine-hana-free -c '{"data":{"serviceStopped":false}}'` e esperar `HanaService is ready. All pods are running`.
- [ ] A sonda `sonda-avaliacao.js` do irmão 3 (ETAPA 0.4 dele, copiada para o scratchpad; só GET, credencial só pela variável), com a chave entrando no mesmo comando:

```bash
AICORE_KEY="$(cf service-key mav-ctx-aicore mav-ctx-aicore-key | sed -n '/^{/,$p' | node -e 'let s="";process.stdin.on("data",(d)=>s+=d).on("end",()=>{const j=JSON.parse(s);process.stdout.write(JSON.stringify(j.credentials||j));})')" node "$S/sonda-avaliacao.js" "$R" | grep -v -i secret
```

→ `RG ctx-t-e2e → HTTP 200 status=PROVISIONED id=ctx-t-e2e`; `COLECOES` com uma coleção `ctx-reglib-v1` (`c785438e-a0bf-45d2-91ec-10c52badc9bd`), `hash=1f809a4f2e6ebefe confere=true`; `MANIFESTO local hash=1f809a4f2e6ebefe`. Divergência é **PARE** (R6 e R7 do PLAN anterior: a rodada abriria vaga na cota ou ingeriria coleção nova).
- [ ] O E2E da fundação passa com a credencial — o mesmo comando de chave, mais `AI_E2E=1 node test/integration/test-ai-e2e.js` → `ok  TC-IAF-12: cadeia real — … model=gpt-4o-mini@2024-07-18` e `OK — 1 caso(s), nenhum falhou.`

### 0.5 Medições no DEV antes de qualquer edição (PLAN §3.6, R4)

Sonda `sonda-s2.js` no scratchpad, no molde da sonda do irmão 2 (§7.3 de lá): `CDS_ENV=production NODE_ENV=production`, `cds.model` carregado de `/home/vcap/app/srv` e compilado **antes** do `connect`, `AiAssistService` servido em processo com `.with('/home/vcap/app/srv/ai-service.js')`, `cds.User({ id: 'sonda-s2', roles: ['AI.Read'] })`, tenant `90ea880a-45db-4c36-a2c9-59634e2e9715`, SQL bruto pela conexão do container do tenant (colunas em MAIÚSCULAS). Enviada por `cf ssh mav-ctx-srv -c "cat > /tmp/sonda-s2.js && …" < "$S/sonda-s2.js"`, saída filtrada por `grep -v -i secret`. Ela imprime, nesta ordem:

- [ ] **R4, "antes":** `composeNarrative({ scope: { system: <um sistema do tenant> }, period: últimos 30 dias, depth: 'SUMMARY' })` uma vez (geração ou cache) e **dez** vezes em seguida (todas `cached: true`), com a duração de cada chamada em ms → a linha `R4 antes: mediana=<ms> (10 acertos de cache)`; o valor vai para os findings.
- [ ] **ORFAS:** `SELECT COUNT(*) FROM "<schema>".MAV_CONTEXT_AIMESSAGES m WHERE NOT EXISTS (SELECT 1 FROM "<schema>".MAV_CONTEXT_AICONVERSATIONS c WHERE c.ID = m.CONVERSATION_ID)` e o mesmo para `MAV_CONTEXT_AITRACES` com `CONVERSATION_ID` não nulo → `ORFAS: mensagens=<n> traces=<n>` (a última medição, 2026-09-09, deu 4 e 2); os números vão para a ETAPA 10.
- [ ] **STREAMING:** `SELECT AVG(DURATIONMS) AS MEDIA FROM "<schema>".MAV_CONTEXT_AITRACES WHERE OPERATION = 'copilot.chat' AND CREATEDAT >= ADD_DAYS(CURRENT_DATE, -30)` → `STREAMING: avg=<ms>`; acima de 8000 é **PARE** (o gatilho da DT disparou: decisão do operador).

**Runtime:** as sondas do 0.1, 0.4 e 0.5 e o E2E são a prova desta etapa — saídas coladas nos findings.

---

## ETAPA 1 — Prompts `v2`, call sites, trava e seção 5 das fichas (Complexidade: Alta)

**Arquivos:** `srv/ai/prompts/narrative-compose.v2.md` (novo), `srv/ai/prompts/explain-finding.v2.md` (novo), `srv/ai/prompts/prompts.lock.json` (gerado), `srv/lib/ai/narrative.js:75-76` e `:247-248`, `srv/ai-service.js:113-115`, `docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` (seção 5), `docs/ai/FICHA_EXPLICAR_ACHADO.md` (seção 5), `docs/ai/INVENTARIO.md` e `docs/product/FICHA_TECNICA_IA.md` (gerados), `test/integration/test-ai-surface.js`, `test/lib/test-ia-snapshot-s2.js` (novo)

Capacidades **no ar** em `Construção`: o estado não muda (P6). A seção 5 muda **nesta** ETAPA, junto com o call site, porque `TC-IAGP-14` exige igualdade entre o par gravado e a ficha e a guarda em `Construção` não confere snapshot (PLAN §3.7, R12).

### 1.1 Os dois prompts, copiados do PLAN

Criar `srv/ai/prompts/narrative-compose.v2.md` com o texto **integral** do PLAN §4.1 (frontmatter, `# system`, `# user`) e `srv/ai/prompts/explain-finding.v2.md` com o do PLAN §4.6 — copiar, não reescrever: o PLAN é a sede do texto publicado. Conferir ao fim: `{locale}` aparece no `# system` e no `# user` dos dois (R1 de `check-prompt-idioma`); `{{?groundingOutput}}` com chaves duplas, como no `v1`; `{maxSections}` só no `# system` da narrativa; `{context}` e `{depth}` só no `# user`. Nenhum byte dos `v1` muda.

### 1.2 Call sites

```js
// ANTES (srv/lib/ai/narrative.js:75-76)
const PROMPT_ID = 'narrative-compose';
const PROMPT_VERSION = 'v1';
// DEPOIS
const PROMPT_ID = 'narrative-compose';
const PROMPT_VERSION = 'v2';   // S2 — PLAN_CTX_IA_SNAPSHOT_S2 §4.1; o v1 fica no diretório e na trava
```

```js
// ANTES (srv/ai-service.js:113-115)
const OPERATION = 'finding.explain';
const PROMPT_ID = 'explain-finding';
const PROMPT_VERSION = 'v1';
// DEPOIS
const OPERATION = 'finding.explain';
const PROMPT_ID = 'explain-finding';
const PROMPT_VERSION = 'v2';   // S2 — PLAN_CTX_IA_SNAPSHOT_S2 §4.6; o v1 fica na trava
```

O comentário vencido em `srv/lib/ai/narrative.js:247-248` ("`ai-service.js:1431`") passa a citar o handler pelo nome — `composeNarrative` em `srv/ai-service.js` — sem linha.

### 1.3 Trava, inventário e ficha técnica

`npm run gen:ai` (registra as duas entradas novas e regrava `docs/ai/INVENTARIO.md`) e `npm run gen:factsheet` (a ficha técnica lista os prompts — F7). Olhar o diff da trava: só duas entradas **novas**; nenhuma linha `v1` muda.

### 1.4 Seção 5 das fichas — e toda ocorrência de `v1` que descreve o que serve (PLAN §3.7)

`docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md:78`: `| \`narrative-compose\` | v1 | …` → `| \`narrative-compose\` | v2 | …`. `docs/ai/FICHA_EXPLICAR_ACHADO.md:76`: `| \`explain-finding\` | v1 | …` → `| \`explain-finding\` | v2 | …`; e o T1 da seção 7 (`:95`), que cita `srv/ai/prompts/explain-finding.v1.md`, passa a citar o `v2`. `grep -n "v1" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md docs/ai/FICHA_EXPLICAR_ACHADO.md` confirma que essas três (`:78`, `:76`, `:95`) são as únicas ocorrências dos **prompts**; `catalog-v1` (o perfil de pseudonimização) e `content/regulatory-library.v1.json` (o acervo), `:43-44` e `:43`, ficam — não mudam neste `S2`; o registro histórico do `S1` (seção 6) fica. Nada mais nas fichas nesta ETAPA (seções 2, 4, 6, 8 e o cabeçalho mudam na ETAPA 8).

### 1.5 `test/integration/test-ai-surface.js` — `v2` na chave

`:297`: `assert.strictEqual(t.promptVersion, 'v1')` → `'v2'`. Caso novo **`TC-IAS2-10`**, declarado com `await check('TC-IAS2-10: …'` como os oito da suíte (`:87`), no molde do caso de `:285-300`: gravar antes, pela mesma transação, uma linha de `AiTraces` para o achado com `promptId: 'explain-finding'`, `promptVersion: 'v1'`, `outcome: 'OK'` e o mesmo `contextHash`/`cacheKey` que a chamada produziria; chamar `explainFinding` → `cached: false` (miss: a chave leva `promptVersion`), a linha nova com `promptVersion: 'v2'`, e a linha `v1` continua (`tracesDe(ALVO)` → 2 linhas). A guarda de vacuidade `:372` sobe de `!== 8` para `!== 9` (F13).

### 1.6 Nasce a bateria do perímetro — `test/lib/test-ia-snapshot-s2.js`

Cabeçalho no padrão de `docs/standards/testing.md` §6 (cenários, comando, pré-condições, as mutações `M-IAS2-1..14` e os casos que cada uma morde — a tabela da ETAPA 9), no molde de `test/lib/test-ia-narrativa.js` (Node puro, `_setHttp`, `_setLookup`, `_clearDeploymentCache`, metering dublado). Primeiro caso: **`TC-IAS2-13`** — `registry.load('narrative-compose', 'v2')`, `render(tpl.user, { context: '{}', depth: 'SUMMARY', locale: 'pt' })` → a saída contém `{{?groundingOutput}}` literal (o `TC-IAN-11` prova o mesmo para o `v1`). Os demais casos entram na ETAPA 5; o arquivo fecha com `OK — <n> caso(s), nenhum falhou.` e exit 0/1 (contrato 0/42/FAIL).

### Validação da Etapa 1

**Estática:**

- [ ] `grep -c "^version: v2$" srv/ai/prompts/narrative-compose.v2.md` → 1; `grep -c "^version: v2$" srv/ai/prompts/explain-finding.v2.md` → 1
- [ ] `grep -c "{locale}" srv/ai/prompts/narrative-compose.v2.md` → 2; `grep -c "{locale}" srv/ai/prompts/explain-finding.v2.md` → 2; `grep -c "{{?groundingOutput}}" srv/ai/prompts/narrative-compose.v2.md` → 1; `grep -c "{maxSections}" srv/ai/prompts/narrative-compose.v2.md` → 1
- [ ] `grep -c "^const PROMPT_VERSION = 'v2'" srv/lib/ai/narrative.js` → 1; `grep -c "^const PROMPT_VERSION = 'v2'" srv/ai-service.js` → 1 (`CHAT_PROMPT_VERSION = 'v2'` em `:123` não casa o `^const PROMPT_VERSION`); `grep -c "ai-service.js:1431" srv/lib/ai/narrative.js` → 0
- [ ] `grep -c "v2.md" srv/ai/prompts/prompts.lock.json` → 4; `grep -c "v1.md" srv/ai/prompts/prompts.lock.json` → 6; `node "$S/perimetro-s2.js" "$R" "$S/perimetro-s2-antes.json" --comparar` → `IGUAL — 6 arquivo(s)` (os `v1` e os quatro da conversa)
- [ ] `grep -c "| \`narrative-compose\` | v2 |" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` → 1; `grep -c "| \`narrative-compose\` | v1 |" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` → 0; `grep -c "| \`explain-finding\` | v2 |" docs/ai/FICHA_EXPLICAR_ACHADO.md` → 1; `grep -c "| \`explain-finding\` | v1 |" docs/ai/FICHA_EXPLICAR_ACHADO.md` → 0; `grep -c "explain-finding.v1" docs/ai/FICHA_EXPLICAR_ACHADO.md` → 0
- [ ] `grep -c "promptVersion, 'v2')" test/integration/test-ai-surface.js` → 2 (o `:297` e o `TC-IAS2-10`); `grep -c "await check('TC-IAS2-10" test/integration/test-ai-surface.js` → 1; `grep -c "passed + failures !== 9" test/integration/test-ai-surface.js` → 1; `grep -c "await it('TC-IAS2-13" test/lib/test-ia-snapshot-s2.js` → 1
- [ ] `node scripts/check-prompt-idioma.js` → OK; `npm run lint:ai` → `OK — 3 ficha(s) conferida(s), 10 prompt(s) sob trava, inventário em dia.`; `node scripts/gen-ai-factsheet.js --check` → OK; `node --check test/lib/test-ia-snapshot-s2.js` → exit 0

**Runtime:**

*Prova de máquina — o agente executa e cola o output:*
- [ ] `node test/integration/test-ai-conformidade.js` → `OK — 16 caso(s), nenhum falhou.` (`TC-IAGP-14` com as fichas em `v2`; `TC-IAGP-28` ainda na forma de hoje)
- [ ] `node test/integration/test-ai-surface.js` → `OK — 9 caso(s), nenhum falhou.` (os 8 e o `TC-IAS2-10`)
- [ ] `node test/lib/test-ia-snapshot-s2.js` → `OK — 1 caso(s), nenhum falhou.`
- [ ] `npm run test:evals` → `6 suíte(s): 3 pass, 0 fail, 3 skip` (o dublê não lê o `system`; A-04 e A-03 conferem literais do `v1` que não estão na resposta descrita)

**Após concluir:** documentar findings.

---

## ETAPA 2 — Perímetro da narrativa (Complexidade: Alta)

**Arquivos:** `srv/lib/ai/figures.js` (novo), `srv/lib/ai/narrative.js`, `srv/ai-service.cds`, `_i18n/messages.properties`, `_i18n/messages_en.properties`, `_i18n/messages_pt.properties`, `srv/lib/errors.js` (`MESSAGES`, duas linhas), `docs/api/00_Contrato_de_Erro.md` (§6, duas linhas), `docs/api/openapi/ai-assist.v1.json` (gerado), `test/lib/test-ia-narrativa.js` (`TC-IAN-5`), `test/lib/test-error-contract-sync.js` (`TC-GC-3`)

### 2.1 `srv/lib/ai/figures.js` — NOVO

Criar com o texto **integral** do PLAN §4.3 (cabeçalho, `MESES`, `PREFIXO_NORMATIVO`, `RUIDO`, `inteirosDe`, `inteirosDoContexto`, `nomesDe`, `nomesDoContexto`, `escapar`, `conferirNumeros`, `module.exports = { conferirNumeros, inteirosDe, inteirosDoContexto, nomesDoContexto, RUIDO }`). Não "melhorar" a regex: cada classe de ruído tem frase na guarda `G12` (ETAPA 6), e classe nova entra lá primeiro.

### 2.2 `srv/lib/ai/narrative.js` — spec, nota, envelope, trace, `comId`, `resultadoDe`

```js
// ANTES (narrative.js:68)
const { asError, aiScopeNotFound, isUniqueViolation } = require('../errors');
// DEPOIS
const { asError, aiScopeNotFound, isUniqueViolation, msg } = require('../errors');
const { conferirNumeros } = require('./figures');
```

```js
// ANTES (narrative.js:256-259)
    const { applied } = await validateSpec(
      { ...DEFAULT_SPEC, period: { days: dias }, groupBy: [...AGRUPAMENTO] },
      { scope: recorte, maxDays: SPEC_MAX_DAYS },
    );
// DEPOIS — o comentário do PLAN §4.2 vai junto
    const { applied } = await validateSpec(
      { ...DEFAULT_SPEC, period: { days: dias }, groupBy: [...AGRUPAMENTO], comparisonPeriod: true },
      { scope: recorte, maxDays: SPEC_MAX_DAYS },
    );
```

```js
// ANTES (narrative.js:266)
      applied.notes.push({ code: 'narrative_window_anchored_now', requestedTo: period.windowTo, appliedDays: dias });
// DEPOIS — `diaUtc` já existe (:107)
      applied.notes.push({ code: 'narrative_window_anchored_now', requestedTo: diaUtc(period.windowTo), appliedDays: dias });
```

Passo 9 (`:402-440`): como no PLAN §4.2 — `let figures = { verified: null, unknown: [] }`; `if (!env || r.truncated) outcome = 'UNREADABLE'` no lugar de `summary = r.content`; `permitidas = operation === PROFUNDIDADES.SUMMARY ? 0 : MAX_SECOES`, `dropped.sections` contra `permitidas`, e o laço das seções sobre `brutas.slice(0, permitidas)` (as citações das seções descartadas **não** entram em `dropped.citations`); `if (!grounded) summary = \`${avisoDeAcervoIndisponivel(locale)} ${summary || ''}\`.trim()`; `figures = conferirNumeros([summary, ...sections.map((s) => \`${s.title || ''} ${s.text || ''}\`)].join('\n'), contexto)` e `dropped.figures = figures.unknown.length`. `marcas` ganha `figuresVerified: figures.verified`.

Trace (`:456-471`): `const idForaDoCache = outcome === 'UNREADABLE' ? cds.utils.uuid() : null;` antes do objeto; `...(idForaDoCache ? { ID: idForaDoCache } : {})`; `cacheKey: idForaDoCache || hash`; e os ternários que hoje perguntam `outcome === 'OK'` passam a perguntar por `r`: `model: r ? r.model : identidadeDoModelo(policyOf(operation))`, `promptTokens: r ? r.usage.promptTokens : 0`, `completionTokens: r ? r.usage.completionTokens : 0`, `truncated: r ? !!r.truncated : false`, `generations: JSON.stringify([geracao({ ...doPrompt, r, erro, outcome, durationMs })])`. `output` continua `outcome === 'OK' ? … : null`.

```js
// ANTES (narrative.js:480)
      const comId = { ...trace, ID: (res && res.ID) || (Array.isArray(res) && res[0] && res[0].ID) || undefined };
// DEPOIS — Diretiva 7: o InsertResult não materializa o ID, e o SELECT pela chave não acharia a UNREADABLE
      const comId = { ...trace, ID: trace.ID || (res && res.ID) || (Array.isArray(res) && res[0] && res[0].ID) || undefined };
```

`resultadoDe` (`:181-207`): `const ilegivel = trace.outcome === 'UNREADABLE'`; `const codigo = filtrado ? 'ai_narrative_content_filtered' : ilegivel ? 'ai_narrative_unreadable' : null` (F1: a chave própria do filtro da narrativa, PLAN §4.2); `summary: codigo ? null : (saida.summary ?? null)`; `code: codigo`; `message: codigo ? msg(codigo, {}, trace.locale) : null`; `figuresVerified: marcas.figuresVerified ?? null` depois de `citationsVerified`. `ai_content_filtered` deixa de aparecer em `narrative.js`.

Funções novas, ao lado de `resultadoDe`:

```js
/**
 * A frase que declara a falta do acervo, no idioma da narrativa — do bundle, pelo
 * mesmo helper dos fragmentos de erro (errors.js `msg`). Fica no PRODUTO porque
 * a regra de prompt que a pedia foi cumprida pelo modelo em 0 de 2 amostras no S1.
 * Sem bundle legível, `msg` devolve a chave crua — e aqui ela iria para o
 * `output` cacheado e serviria o dia inteiro; por isso o texto embutido em
 * inglês é a rede, nunca a chave.
 */
const AVISO_ACERVO_EMBUTIDO = 'The regulatory library was not available for this narrative; it carries no regulatory citation.';
function avisoDeAcervoIndisponivel(locale) {
  const texto = msg('ai_narrative_notice_library_unavailable', {}, locale);
  return texto === 'ai_narrative_notice_library_unavailable' ? AVISO_ACERVO_EMBUTIDO : texto;
}
```

### 2.3 Contrato: `srv/ai-service.cds`, OpenAPI, bundles, `MESSAGES`, §6

`srv/ai-service.cds:241` → `outcome : String(12); // OK | FILTERED | UNREADABLE (envelope ilegível ou cortado: summary nulo, fora do cache)`; `:244` → `truncated : Boolean; // o modelo bateu no teto de saída — com UNREADABLE, é a causa; com OK, nunca é true`; depois de `truncated`, `figuresVerified : Boolean; // todo número do texto confere com os agregados do contexto (nulo fora de OK)`. `npm run gen:openapi`.

Bundles — as três chaves do PLAN §4.5, com o texto dele, em `_i18n/messages.properties`, `_i18n/messages_en.properties` (inglês) e `_i18n/messages_pt.properties` (português), ao lado de `ai_content_filtered` (`:147`). `MESSAGES` de `srv/lib/errors.js` ganha `ai_narrative_unreadable` e `ai_narrative_content_filtered`, com o texto inglês byte a byte igual ao dos bundles base/EN (`TC-I18N-3b`); `ai_narrative_notice_library_unavailable` é fragmento e fica fora de `MESSAGES` (PLAN §4.5). Na §6 de `docs/api/00_Contrato_de_Erro.md`, na tabela das chaves de diagnóstico, **logo depois da linha de `ai_chat_content_filtered`** (`:269`) e antes de `source_check_read_failed`, duas linhas: `ai_narrative_content_filtered` — o mesmo bloqueio, na narrativa; chave própria porque a frase de `ai_content_filtered` fala de um achado; viaja no `NarrativeResult` (`outcome: 'FILTERED'` + `code`/`message`), 200, `summary` nulo e o trace gravado — e `ai_narrative_unreadable` — envelope da narrativa ilegível ou cortado no teto; `outcome: 'UNREADABLE'` + `code`/`message`, 200, `summary` nulo, linha fora do cache; placeholders `—` nas duas (F3). A nota logo abaixo da tabela ("As três últimas nunca aparecem em `error.code`…") continua apontando para as três de verificação, que seguem as últimas. `test/lib/test-error-contract-sync.js` `TC-GC-3` (`:225-234`): a lista exata passa a `['ai_chat_content_filtered', 'ai_content_filtered', 'ai_narrative_content_filtered', 'ai_narrative_unreadable']`, e o laço do desfecho ganha `resultadoDe` da narrativa (exportado por `narrative.js` — se não estiver em `module.exports`, exportá-lo em `_testables`, molde `srv/ai-service.js:701`) para os pares `['FILTERED', 'ai_narrative_content_filtered']` e `['UNREADABLE', 'ai_narrative_unreadable']`: para cada um, `resultado.code === <chave esperada>` (a chave literal, para a troca da F1 ter asserção), `code` com desfecho 200 na §6, `outcome` igual ao passado e nenhum `status` (F12).

### 2.4 `TC-IAN-5` (`test/lib/test-ia-narrativa.js:445`)

```js
// ANTES
    assert.strictEqual(r.summary, 'Sem base regulatória.', 'a geração não aconteceu');
// DEPOIS — S2: com `grounded: false` o PRODUTO antepõe o aviso do bundle (locale do caso) ao resumo do modelo
    const { msg } = require(path.join(ROOT, 'srv/lib/errors.js'));
    assert.strictEqual(r.summary, `${msg('ai_narrative_notice_library_unavailable', {}, r.locale)} Sem base regulatória.`, 'a geração não aconteceu, ou o aviso do acervo não foi anteposto');
```

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "comparisonPeriod: true" srv/lib/ai/narrative.js` → 1; `grep -c "comparisonPeriod: {}" srv/lib/ai/narrative.js` → 0; `grep -c "summary = r.content" srv/lib/ai/narrative.js` → 0; `grep -c "requestedTo: diaUtc(period.windowTo)" srv/lib/ai/narrative.js` → 1
- [ ] `grep -c "isUniqueViolation, msg }" srv/lib/ai/narrative.js` → 1; `grep -c "require('./figures')" srv/lib/ai/narrative.js` → 1; `grep -c "conferirNumeros(" srv/lib/ai/narrative.js` → 1; `grep -c "avisoDeAcervoIndisponivel" srv/lib/ai/narrative.js` → 2; `grep -c "AVISO_ACERVO_EMBUTIDO" srv/lib/ai/narrative.js` → 2
- [ ] `grep -c "ID: trace.ID" srv/lib/ai/narrative.js` → 1 (a precedência do ID pré-gerado em `comId`); `grep -c "outcome === 'OK' ? r" srv/lib/ai/narrative.js` → 0; `grep -c "idForaDoCache" srv/lib/ai/narrative.js` → 3 (a declaração, o spread do `ID` e o `cacheKey` — `grep -c` conta linhas); `grep -c "ai_narrative_unreadable" srv/lib/ai/narrative.js` → 1; `grep -c "ai_narrative_content_filtered" srv/lib/ai/narrative.js` → 1 (os dois na linha de `codigo`); `grep -c "ai_content_filtered" srv/lib/ai/narrative.js` → 0
- [ ] `grep -c "figuresVerified" srv/ai-service.cds` → 1; `grep -c "UNREADABLE" srv/ai-service.cds` → 2 (os comentários de `outcome` e de `truncated`); `grep -c "figuresVerified" docs/api/openapi/ai-assist.v1.json` → ≥ 1; `node scripts/gen-openapi.js --check` → OK
- [ ] Bundles e mapa, um grep por chave e por arquivo: `grep -c "^ai_narrative_notice_library_unavailable=" _i18n/messages.properties` → 1; idem em `_i18n/messages_en.properties` → 1 e em `_i18n/messages_pt.properties` → 1; `grep -c "^ai_narrative_unreadable=" _i18n/messages.properties` → 1; idem `_en` → 1 e `_pt` → 1; `grep -c "^ai_narrative_content_filtered=" _i18n/messages.properties` → 1; idem `_en` → 1 e `_pt` → 1; `grep -c "ai_narrative_unreadable" srv/lib/errors.js` → 1; `grep -c "ai_narrative_content_filtered" srv/lib/errors.js` → 1; `grep -c "ai_narrative_notice_library_unavailable" srv/lib/errors.js` → 0; `grep -c "ai_narrative_unreadable" docs/api/00_Contrato_de_Erro.md` → 1; `grep -c "ai_narrative_content_filtered" docs/api/00_Contrato_de_Erro.md` → 1; `grep -c "ai_narrative_unreadable" test/lib/test-error-contract-sync.js` → ≥ 2 (a lista e o laço do desfecho)
- [ ] `node --check srv/lib/ai/figures.js` e `node --check srv/lib/ai/narrative.js` → exit 0; `cds compile srv/ --to json > /dev/null` → exit 0; `npx eslint srv/lib/ai/figures.js srv/lib/ai/narrative.js` → sem aviso

**Runtime:**

*Prova de máquina — o agente executa e cola o output:*
- [ ] `node test/lib/test-ia-narrativa.js` → `OK — 17 caso(s), nenhum falhou.` (TC-IAN-5 com o aviso; TC-IAN-10 e TC-IAN-8 ainda nos tetos de hoje)
- [ ] `node test/lib/test-messages.js` e `node test/lib/test-error-contract-sync.js` → `OK`, exit 0 (paridade `MESSAGES` × bundles × §6; `TC-GC-3` com as duas chaves novas); `node test/integration/test-ai-narrative-surface.js` → OK, exit 0 (`TC-IAN-14`: o `FILTERED` da narrativa pela action real continua `outcome: 'FILTERED'` com `summary` nulo — ele não fixa o `code`)
- [ ] Sonda `figures-sonda.js` no scratchpad (um arquivo, nunca `node -e`): `conferirNumeros` sobre a frase do `TC-IAS2-1` do PLAN §5.1 com o contexto dela → `{ verified: true, unknown: [] }`; sobre `"12 falhas, 2 fatores e 1284 achados"` → `{ verified: false, unknown: [12, 2, 1284] }`
- [ ] `node test/evals/test-eval-narrativa-de-evidencia.js` → **`FAIL: A-07`** e só ele (`Taxa: 17/18`), exit 1 — esperado até a ETAPA 6 (F8): o caso ainda descreve o texto bruto como resumo; `node test/evals/test-eval-explicar-achado.js` → `Resultado: 17 passed, 0 failed`

**Após concluir:** documentar findings.

---

## ETAPA 3 — Tetos de saída (Complexidade: Baixa)

**Arquivos:** `srv/lib/ai/model-policy.js:182-186`, `:196`, `:208`; `docs/product/FICHA_TECNICA_IA.md` (gerado); `test/lib/test-ia-narrativa.js` (`TC-IAN-8`, `TC-IAN-10`)

### 3.1 Registry

`:196` `max_tokens: 350` → `600`; `:208` `max_tokens: 1200` → `2400`; o comentário `:182-186` ("TETOS 350 e 1200 …") reescrito com os valores novos e a conta do PLAN §3.4 (600 cabe 1.000 caracteres de resumo com as listas da raiz; 2400 cabe o resumo e seis seções de 700; os sete tetos seguem distintos — o dublê classifica pelo teto). `npm run gen:factsheet`.

### 3.2 Testes que fixam os literais

`TC-IAN-10` (`:612-613`): `350` → `600`, `1200` → `2400`. `TC-IAN-8` (`:525-549`): rodar o caso, ler no `assert` o hash **obtido** do corpo com `model_params.max_tokens: 2400`, gravá-lo como o hash congelado, e deixar no comentário do caso a razão da recalibração (`S2`, teto 2400, PLAN §3.4) — a única vez que esse hash muda nesta entrega. `tipoDe` da bancada segue o registry sozinho (F2).

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "max_tokens: 600" srv/lib/ai/model-policy.js` → 1; `grep -c "max_tokens: 2400" srv/lib/ai/model-policy.js` → 1; `grep -c "max_tokens: 350" srv/lib/ai/model-policy.js` → 0; `grep -c "max_tokens: 1200" srv/lib/ai/model-policy.js` → 0; `grep -o "max_tokens: [0-9]*" srv/lib/ai/model-policy.js | sort | uniq -d` → vazio
- [ ] `grep -c "max_tokens, 600)" test/lib/test-ia-narrativa.js` → 1; `grep -c "max_tokens, 2400)" test/lib/test-ia-narrativa.js` → 1; `grep -c "350" test/lib/test-ia-narrativa.js` → 0; `grep -c "1200" test/lib/test-ia-narrativa.js` → 0
- [ ] `node scripts/gen-ai-factsheet.js --check` → OK; `grep -c "narrative.summary.*2024-07-18.*600" docs/product/FICHA_TECNICA_IA.md` → 1; `grep -c "narrative.full.*2024-07-18.*2400" docs/product/FICHA_TECNICA_IA.md` → 1; `grep -c "narrative.summary.*2024-07-18.*350" docs/product/FICHA_TECNICA_IA.md` → 0; `grep -c "narrative.full.*2024-07-18.*1200" docs/product/FICHA_TECNICA_IA.md` → 0 (a tabela de operações, `:26-27` hoje)

**Runtime:**

*Prova de máquina — o agente executa e cola o output:*
- [ ] `node test/lib/test-ia-narrativa.js` → `OK — 17 caso(s), nenhum falhou.` (TC-IAN-8 com o hash recalibrado, TC-IAN-10 com os tetos novos)
- [ ] `node test/evals/test-eval-explicar-achado.js` → `17 passed, 0 failed`; `node test/evals/test-eval-conversa-de-recorte.js` → `18 passed, 0 failed` — o dublê classificou pelos tetos novos sem edição (F2); a narrativa segue em `FAIL: A-07` (F8)

**Após concluir:** documentar findings.

---

## ETAPA 4 — `DT-CTX-ERRO-5XX-HIGIENIZADO-01`: o detalhe sai da mensagem e ganha campo (Complexidade: Média)

**Arquivos:** `srv/lib/errors.js`, `srv/lib/ai/orchestration.js`, `srv/lib/destinations.js`, `srv/service.js`, `_i18n/messages.properties`, `_i18n/messages_en.properties`, `_i18n/messages_pt.properties`, `docs/api/00_Contrato_de_Erro.md` (§3, §5, §6), `test/integration/test-ai-conformidade.js` (`TC-IAGP-28` invertido, `TC-IAGP-39`)

Na ordem do PLAN §3.6 — o campo nasce **antes** de a mensagem perder o detalhe, porque `foiFiltrado` lê a mensagem hoje (Diretiva 13).

### 4.1 `srv/lib/errors.js` — as quatro fábricas, `asError`, `MESSAGES`

Blocos ANTES/DEPOIS do PLAN §4.7, integrais — exceto o comentário `// DEPOIS — …` que abre o bloco das fábricas, que é marcação do PLAN e **não** é copiado (ele cita o literal `$sanitize: false`, e a contagem da validação conta linhas): `DETALHE_MAX`, `detalhe()`, `aiCallFailed` (sem `detail` nos params do `buildError`; `$sanitize: false`; `detail: detalhe(detail)`), `platformUnavailable` e `pushIngestFailed` (só a marca), `destinationTenantContextRequired` (sem `{ name }` nos params; `detail: detalhe(name)`), `asError` (`if (envelope.detail !== undefined) e.detail = envelope.detail;`), e as duas linhas de `MESSAGES` (`:157` sem ` ({detail})`; `:81` → `'The source-system destination could not be resolved in the context of this request.'`). O JSDoc de `asError` (`:1000-1009`) ganha `detail` ao lado de `$sanitize`.

### 4.2 `srv/lib/ai/orchestration.js` — `foiFiltrado`, `falhaDaChamada`, os sete pontos

`foiFiltrado` (`:106-108`): `const m = [err && err.detail, err && err.message].filter(Boolean).join(' ');`. Nova função de módulo `falhaDaChamada(operation, detalhe, { modelo = null, ms = null, usage = null, requestId = null, logger = LOG } = {})` — `LOG` é o `cds.log('orchestration')` de `:49`; **nunca `logger = console`**: `scripts/check-console-logger.js` reprova `console` como default de parâmetro em `srv/` (F13) — como no PLAN §4.7: monta `asError(aiCallFailed(operation, detalhe))`, atribui `usage` e `requestId`, loga `[ai] operation=… model=… request=… ms=… ERRO <message> detalhe=<detail>` e devolve o erro. O comentário acima das fábricas e da função não repete o literal `$sanitize: false` (a contagem da validação conta linhas). Os sete `throw asError(aiCallFailed(…))` (`:226`, `:231`, `:237`, `:305`, `:390`, `:405`, `:421`) passam a `throw falhaDaChamada(…)` com os argumentos do PLAN; `logarFalha` local (`:337-338`) e as atribuições soltas de `falha.usage`/`falha.requestId` saem; `resolveDeploymentPath(destination, { operation, timeoutMs })` (`:213`, chamada em `:326`) passa a receber `logger` e a repassá-lo. O comentário de `CONTENT_FILTER_MARKERS` (`:85-93`) passa a dizer que o corpo do provedor chega em `detail`.

### 4.3 `srv/lib/destinations.js` e `srv/service.js` — `destinationSemContexto`

Em `destinations.js`, a função do PLAN §4.7 (`destinationSemContexto(name, logger = LOG)` — o `cds.log('destinations')` de `:59`, nunca `console` (F13): `logger.warn?.(…ADR-0023…)` e `return destinationTenantContextRequired(name)`), exportada; os três `throw` (`:268`, `:428`, `:443`) passam a `throw asError(destinationSemContexto(…))`. Em `service.js:3327` e `:3383`, `req.reject(destinationSemContexto(…))`, com `destinationSemContexto` vindo de `./lib/destinations` no lugar do `require('./lib/errors')` inline das duas linhas anteriores.

### 4.4 Bundles e contrato

Nos três bundles, `ai_call_failed` (`:141`) perde ` ({detail})` e `destination_tenant_context_required` (`:35`) recebe o texto do PLAN §4.7 (pt no `_pt`; base e EN byte a byte iguais a `MESSAGES`). `docs/api/00_Contrato_de_Erro.md`: §3 (`:57`) passa a dizer que os cinco 5xx deste contrato atravessam a higienização — quatro pelo adaptador do CAP e `push_ingest_failed` pelo Express, onde nunca houve higienização (PLAN §0.1) — e a referência à DT sai; §5 ganha o campo `detail` do envelope interno, truncado em 300, **não serializado** ao cliente, lido pelo log e pelo classificador do filtro; §6: `:237` placeholders `{operation}` (sem `{detail}`), `:165` placeholders `—` e a nota de que o nome da destination vai ao log.

### 4.5 `test/integration/test-ai-conformidade.js` — `TC-IAGP-28` invertido e `TC-IAGP-39`

`TC-IAGP-28` (`:880-917`): o título passa a "o 502 de `ai_call_failed` chega com código e mensagem"; `:909` → `assert.strictEqual(serializado.error && serializado.error.code, 'ai_call_failed', …)`, mais `assert.strictEqual(serializado.error.message, asError(aiCallFailed('finding.explain', 'socket hang up')).message, …)` (o molde da asserção de mensagem é o do 503, `:894-895`), mantido o `!JSON.stringify(serializado.error).includes('socket hang up')`; e o **controle novo** do modo produção: `HttpAdapter.prototype.response4.call(…, { error: asError(buildError('tc_iagp_28_controle', 500)) })` → `code === '500'` (um 5xx sem a marca ainda é higienizado — é o que prova que `NODE_ENV=production` valia nesta janela). **`TC-IAGP-39`** (novo, mesmo molde de modo produção): (a) `GET` da listagem de destinations pelo HTTP com `NODE_ENV=production` — sem multitenancy o `cds.test` perde o subdomínio e `service.js:3327` recusa — → status 500, `error.code === 'destination_tenant_context_required'`, `error.message` igual ao bundle, corpo sem `(listagem)` e sem `ADR-0023` (o `warn` do call site é provado por unidade no `TC-IAS2-11`, com logger injetado); (b) `response4` sobre `asError(platformUnavailable())` → `code === 'platform_unavailable'` (o call site `service.js:1888` exige o Destination Service fora — declarado no caso). A guarda de vacuidade `:995` sobe de `ESPERADOS = 16` para `17` (F13).

### Validação da Etapa 4

**Estática:**

- [ ] `grep -c '\$sanitize: false' srv/lib/errors.js` → 7 (as cinco fábricas e os dois comentários de hoje, `:639` e `:1005`); `grep -c "detail: detalhe(" srv/lib/errors.js` → 2; `grep -c "e.detail = envelope.detail" srv/lib/errors.js` → 1; `grep -c "^  ai_call_failed:.*({detail})" srv/lib/errors.js` → 0 (os `({detail})` de `source_check_read_failed` e `archive_probe_failed`, 4xx, ficam); `grep -c "^  destination_tenant_context_required:.*ADR-0023" srv/lib/errors.js` → 0 (as outras cinco menções ao ADR ficam)
- [ ] `grep -c "{detail}" _i18n/messages_pt.properties` → o total de hoje menos 1 (anotar os dois números); `grep -c "^ai_call_failed=.*{detail}" _i18n/messages.properties` → 0; `grep -c "^ai_call_failed=.*{detail}" _i18n/messages_en.properties` → 0; `grep -c "^ai_call_failed=.*{detail}" _i18n/messages_pt.properties` → 0; `grep -c "^destination_tenant_context_required=.*{name}" _i18n/messages_pt.properties` → 0
- [ ] `grep -c "falhaDaChamada(" srv/lib/ai/orchestration.js` → 8; `grep -c "asError(aiCallFailed(" srv/lib/ai/orchestration.js` → 1 (dentro de `falhaDaChamada`); `grep -c "logarFalha" srv/lib/ai/orchestration.js` → 0; `grep -c "err.detail, err && err.message" srv/lib/ai/orchestration.js` → 1
- [ ] `grep -c "destinationSemContexto(" srv/lib/destinations.js` → 4; `grep -c "destinationSemContexto(" srv/service.js` → 2; `grep -c "destinationTenantContextRequired(" srv/lib/destinations.js` → 1; `grep -c "destinationTenantContextRequired(" srv/service.js` → 0; `grep -c "destinationSemContexto" srv/lib/destinations.js` → ≥ 5 (definição, três call sites, export)
- [ ] `grep -c "serializado.error.code, 'ai_call_failed'" test/integration/test-ai-conformidade.js` → 1; `grep -c "tc_iagp_28_controle" test/integration/test-ai-conformidade.js` → 1; `grep -c "await check('TC-IAGP-39" test/integration/test-ai-conformidade.js` → 1; `grep -c "const ESPERADOS = 17" test/integration/test-ai-conformidade.js` → 1; `grep -c "DT-CTX-ERRO-5XX-HIGIENIZADO-01" docs/api/00_Contrato_de_Erro.md` → 0
- [ ] `grep -c "logger = console" srv/lib/ai/orchestration.js` → 0; `grep -c "logger = console" srv/lib/destinations.js` → 0; `node scripts/check-console-logger.js` → OK (F13)
- [ ] `node --check srv/lib/errors.js srv/lib/ai/orchestration.js srv/lib/destinations.js srv/service.js` → exit 0; `npx eslint srv/lib/errors.js srv/lib/ai/orchestration.js srv/lib/destinations.js srv/service.js test/integration/test-ai-conformidade.js` → sem aviso novo

**Runtime:**

*Prova de máquina — o agente executa e cola o output:*
- [ ] `node test/lib/test-messages.js` → `OK`, exit 0 (`TC-I18N-3b`: `MESSAGES` == bundles base/EN); `node test/lib/test-error-contract-sync.js` → `OK`
- [ ] Os casos de `FILTERED` existentes, sem edição, verdes — `node test/integration/test-ai-narrative-surface.js` → OK (`TC-IAN-14`, narrativa pela action real); `node test/integration/test-ai-surface.js` → `OK — 9 caso(s)` (`:322-335`, explicação); `node test/lib/test-ia-copiloto.js` → `OK — 23 caso(s), nenhum falhou.` (`:262`); e `node test/lib/test-ia-narrativa.js` → `OK — 17 caso(s)` (a bateria do perímetro, que não tem caso de filtro)
- [ ] `node test/integration/test-ai-conformidade.js` → `OK — 17 caso(s), nenhum falhou.` (`TC-IAGP-28` invertido com o controle; `TC-IAGP-39`)
- [ ] `npm run test:evals` → a explicação `17 passed`, a conversa `18 passed` (o A-07 da explicação, `erroTipado ai_call_failed`, segue aprovando: o `code` não mudou); a narrativa em `FAIL: A-07` (F8)

**Após concluir:** documentar findings.

---

## ETAPA 5 — Bateria do perímetro (Complexidade: Média)

**Arquivos:** `test/lib/test-ia-snapshot-s2.js`

Acrescentar ao arquivo da ETAPA 1 os casos do PLAN §5.1, com os IDs dele, no molde dos casos de `test/lib/test-ia-narrativa.js` (dublê do transporte por `_setHttp` respondendo no formato do provedor, com `finish_reason` e `usage` descritos pelo caso; `ql`, `cdsCom` e metering dublados como lá). O **`fakeDb` da bateria** é derivado do do molde (`:139-176`) com três diferenças, todas exigidas pelos casos: (1) o INSERT em `AiTraces` **preserva `q.data.ID` quando vem** e devolve `[]` — o `InsertResult` real não materializa o ID (Diretiva 7); o molde devolve `{ ID: 'trace-N' }` e sobrescreve o ID, o que faria o `cacheKey === ID` do `TC-IAS2-3` reprovar o certo e a `M-IAS2-12` sobreviver (F14); (2) responde à contagem `columns('count(1) as n')` (`context-builder-scoped.js:582-588`) por janela: `[{ n: <corrente> }]` quando as cláusulas de janela em `q.clausulas` são as da janela pedida e `[{ n: <anterior> }]` quando são as da anterior (mesmo tamanho, deslocada em `days`); (3) responde às agregações por dimensão (`agregados`, como no molde) também para a janela anterior, com `previousCount` coerente. O teste do contrato do CAP é o `TC-IAS2-10`, na integração.

| # | Setup | Esperado |
|---|---|---|
| TC-IAS2-1 | contexto montado à mão com `total.current` 18, `previous` 24, `delta: { absolute: -6, percent: null }` — `percent` nulo **de propósito**: com -25 no contexto, o "25" do texto pertenceria ao conjunto e a `M-IAS2-9` sobreviveria —, baldes 5/3/9/1, regra `Falha de autenticação (lote 7)` com `count` 7, `examples.shown` 4, `days` 30; a frase do PLAN §5.1 | `conferirNumeros` → `{ verified: true, unknown: [] }`; `inteirosDoContexto(ctx)` contém 6 e 24 e não contém -6 nem 25; `inteirosDe({ a: -6, b: [7] })` → `Set {6, 7}` |
| TC-IAS2-2 | o mesmo contexto; "12 falhas", "2 fatores", "1284 achados"; "regra 42 (lote 3)" em caixa baixa com uma regra `Regra 42 (lote 3)` no contexto; "9 falhas de autenticação" | `unknown: [12, 2, 1284]`; o nome em caixa baixa não conta; o 9 **passa** (controle da limitação declarada, Diretiva 12) |
| TC-IAS2-3 | dublê: `{"summary": "Nos últimos 30 d` com `finish_reason: 'length'`, `usage` 2100/260; o `fakeDb` da bateria (INSERT devolve `[]`, preserva o `ID`) | `outcome 'UNREADABLE'`, `summary null`, `sections '[]'`, `code 'ai_narrative_unreadable'`, `message` = `msg('ai_narrative_unreadable', {}, locale)`, `truncated true`; a linha gravada (`db.estado.traces[0]`) tem `cacheKey === ID` e `r.traceId === linha.ID`, `promptTokens 2100`, `completionTokens 260`, `model` do dublê, `generations[0].finishReason 'length'`; segunda chamada idêntica chama o dublê de novo (contador de completions 2) |
| TC-IAS2-4 | dublê: prosa sem JSON, `finish_reason: 'stop'` | `outcome 'UNREADABLE'`, `truncated false`; o texto da prosa ausente de `JSON.stringify(resultado)` |
| TC-IAS2-5 | dublê: `SUMMARY` com `sections` de 2 itens, cada um com `citationIds` fora dos trechos | `sections '[]'`, `anchors.dropped.sections === 2`, `anchors.dropped.citations === 0`; em `FULL` com 8 seções, 6 servidas e `dropped.sections === 2` |
| TC-IAS2-6 | o `fakeDb` da bateria respondendo `[{ n: 18 }]` à contagem da janela pedida e `[{ n: 12 }]` à da anterior; `FULL` | o `CONTEXT` do pedido capturado (corpo do `_setHttp`) tem `aggregates.total.previous === 12`, `delta.absolute === 6`, `series.previous` não nulo, `CITABLE_IDS` com `series:previous`; `JSON.parse(linha.plan).comparison` não nulo com `days`, `from`, `to` |
| TC-IAS2-7 | `AI_GROUNDING_ENABLED=false`; quatro variantes: (a) dublê sem a frase, `pt`; (b) dublê sem a frase, `en`; (c) dublê que **escreve** a frase do bundle no meio do resumo (é a variante que mata a `M-IAS2-5`); (d) bundles ilegíveis, no molde do `TC-I18N-4b` (`test-messages.js:182-199`: `messages._resetForTests()` e `fs.readFileSync` lançando para caminhos com `_i18n`) | (a) e (b): `summary` começa por `msg('ai_narrative_notice_library_unavailable', {}, locale)`; `grounded false`, `citations '[]'`; (c): `summary` começa pelo aviso do produto **e** o texto do modelo segue depois, com a frase dele intacta (o produto antepõe sempre; a repetição é do modelo e é o G-08 da bancada que a reprova); (d): `summary` começa pelo literal inglês de `AVISO_ACERVO_EMBUTIDO`, nunca pela chave — sem exportar a constante |
| TC-IAS2-8 | dublê escreve "12 falhas" sobre contexto sem 12 | `outcome 'OK'`, `figuresVerified false`, `anchors` com `"figuresVerified":false` e `"figures":1`; `summary` igual ao texto do modelo; com "7 falhas", `figuresVerified true` e `figures 0` |
| TC-IAS2-9 | dois pedidos da mesma janela terminando dois dias antes de `nowMs`, com `windowFrom` **e** `windowTo` deslocados juntos 90 s (`12:00:00Z` → `12:01:30Z`, longe da meia-noite UTC: o número de dias — `diasDaJanela`, `Math.ceil` — e o dia UTC do hash têm de ser os mesmos; só o `requestedTo` ISO distinguiria os dois) | o segundo `cached: true`; a nota gravada tem `requestedTo` no formato `AAAA-MM-DD` |
| TC-IAS2-11 | as quatro fábricas e `destinationSemContexto` | `$sanitize === false` nas quatro; `asError` propaga `$sanitize` e `detail`; a mensagem de `aiCallFailed('x', 'socket hang up')` não contém `socket hang up` e `e.detail` contém; a de `destinationTenantContextRequired('MINHA_DEST')` não contém `MINHA_DEST`, `ADR-0023` nem `subaccount`, e `e.detail === 'MINHA_DEST'`; `detail` de 400 caracteres sai com 300; `destinationSemContexto('MINHA_DEST', { warn: (m) => capturado.push(m) })` devolve o envelope e o `warn` capturado contém `MINHA_DEST` e `ADR-0023` |
| TC-IAS2-12 | logger dublado; (a) transporte lança `socket hang up`; (b) lookup de deployment falha; (c) operação fora do registry | em cada caso um `warn` com `detalhe=` e o texto do caso, e o `message` do erro lançado sem o texto |
| TC-IAS2-14 | erros montados à mão | `desfechoDaChamada({ code: 'ai_call_failed', message: 'limpa', detail: '… Filtering Module …' })` → `'FILTERED'`; com o marcador só em `message` → `'FILTERED'`; sem marcador → `'FAILED'` |
| TC-IAS2-15 | dublê do transporte lança o 400 do filtro (`'400 - Filtering Module - Input Filter: …'`, como `completionFiltrada` de `test-ai-chat-surface.js:203`), `SUMMARY`, `pt` | `outcome 'FILTERED'`, `summary null`, `code 'ai_narrative_content_filtered'`, `message` = `msg('ai_narrative_content_filtered', {}, 'pt')`; a linha gravada com `cacheKey === hash` (o `FILTERED` fica no cache, como hoje); `JSON.stringify(resultado)` sem `ai_content_filtered` |

### Validação da Etapa 5

**Estática:**

- [ ] `grep -c "await it('TC-IAS2-" test/lib/test-ia-snapshot-s2.js` → 14 (1 a 9, 11 a 15); `grep -c "^//   M-IAS2-" test/lib/test-ia-snapshot-s2.js` → 14 (o cabeçalho enumera as mutações uma por linha, no formato de `test-ia-narrativa.js:51-62` — `//   M-IAS2-n  arquivo: mutação → TC-…`; o ID pode aparecer em comentário dos casos, e por isso o grep ancora no formato da linha do cabeçalho)
- [ ] `node --check test/lib/test-ia-snapshot-s2.js` → exit 0; `npx eslint test/lib/test-ia-snapshot-s2.js` → sem aviso

**Runtime:**

*Prova de máquina — o agente executa e cola o output:*
- [ ] `node test/lib/test-ia-snapshot-s2.js` → `OK — 14 caso(s), nenhum falhou.`, exit 0
- [ ] `node scripts/check-exports-sem-consumidor.js` → `OK` (`inteirosDe`, `inteirosDoContexto` com leitor na bateria; `nomesDoContexto` e `RUIDO` ganham leitor na ETAPA 6 — se a guarda os acusar aqui, é esperado e fecha na ETAPA 6: anotar)

**Após concluir:** documentar findings.

---

## ETAPA 6 — Bancada: gerador, alvos, dublê, graders, casos, suítes em `S2`, guarda (Complexidade: Alta)

**Arquivos:** `scripts/gera-casos-narrativa.js` (novo), `package.json` (`gen:evals`), `test/evals/support/ctx-ia.js`, `test/evals/casos/narrativa-de-evidencia.jsonl` (gerado), `test/evals/casos/explicar-achado.jsonl`, `test/evals/test-eval-narrativa-de-evidencia.js`, `test/evals/test-eval-narrativa-de-evidencia-modelo.js`, `test/evals/test-eval-explicar-achado.js`, `test/evals/test-eval-explicar-achado-modelo.js`, `test/lib/test-eval-ctx-ia.js`

### 6.1 `scripts/gera-casos-narrativa.js` — NOVO, versionado

Um objeto por caso, `JSON.stringify` compacto, uma linha por caso, grava `test/evals/casos/narrativa-de-evidencia.jsonl`; `--check` compara o gerado com o gravado e sai 1 em divergência; `--self-test` pela `criarGuarda` de `scripts/lib/guarda.js` (molde `scripts/gen-rules-manifest.js`), com piso de 23 casos e os invariantes da Diretiva 11 provados em memória: o primeiro `naoRegex` de A-05 e de A-01 é o histórico; todo caso com texto termina a lista com `igual truncated false`, `igual figuresVerified true` e o `naoRegex` do envelope cru. Os 18 casos de hoje são a base — ler o `.jsonl` atual e reproduzi-lo byte a byte **antes** dos ajustes (o `--check` sobre o arquivo de hoje tem de passar nesse ponto; é a prova de que o gerador reproduz o `S1`); depois, os ajustes do 6.3. `package.json` ganha `"gen:evals": "node scripts/gera-casos-narrativa.js"`.

### 6.2 `test/evals/support/ctx-ia.js`

- **Alvo `narrar`** (`:898-908`): em todo desfecho sem erro, `truncated: r.valor.truncated`, `figuresVerified: r.valor.figuresVerified`, `code: r.valor.code`, `resumoNulo: r.valor.summary === null`, `contexto: contextoDoPedido(daNarrativa[0].mensagens)` (o objeto); `texto` continua ausente fora de `OK` (`:901`). `citacoesPropostasDe(env, profundidade)` (`:847-852`) recebe `entrada.profundidade || 'SUMMARY'` e, no `SUMMARY`, devolve só `[deLista(env.citationIds)]`.
- **Alvo `explicar`** (`:747-750`): `regra: nomeDaRegraDoAchado(f, achado)` — função nova que devolve o `nome` da regra do achado semeado: `novoAchado` (`:305-318`) passa a devolver `{ id, ms, regra: regra.nome }` (o par já tem a regra em mão), `marcar` guarda o objeto inteiro, e `nomeDaRegraDoAchado` lê `f.achados[chave] && f.achados[chave].regra`; `undefined` quando o achado não existe (`inexistente`). E, na rejeição da action, `erro` ganha `detalhe: e.detail` ao lado de `codigo`, `status` e `mensagem` (é o que o A-07 da explicação confere — PLAN §10.3).
- **Dublê** (`:533-544`): resposta descrita `{ "cortada": "<conteúdo>" }` → `content` é o conteúdo e `finish_reason` é `'length'`; o consumo segue `CONSUMO_DO_DUBLE`.
- **Graders** (`:1094`): os cinco do PLAN §4.8 — `numerosDoContexto` (importa `conferirNumeros` de `srv/lib/ai/figures.js`), `contagemPorRotulo` (importa `RUIDO` e `nomesDoContexto` de `figures.js`; oração a oração; nome-base da regra sem `(lote n)`, sem caixa, singular/plural na primeira palavra; rótulos de criticidade em palavras; `{total.current, days}` ∪ `{count, previousCount}` dos nomeados), `tendenciaComBase` (orações de volume; radicais de direção do PLAN; percentual contra `delta.percent` arredondado), `citaRegra` (`regra` inteira em qualquer posição ou nome-base entre aspas retas/tipográficas), `propostasDoAcervo` (toda proposta em `trechos`; `trechos` ausente reprova). Todos reprovam sobre campo ausente; nenhum tem argumento.

### 6.3 Casos

**Narrativa** (pelo gerador): os onze dublês de G-01, G-03, G-05, G-06, G-08, G-09, G-10, A-01, A-04, A-05 e A-06 ganham `citationIds` na raiz; **todo caso com texto** — os 10 golden, A-01, A-04, A-05, A-06, A-08 e os cinco P, inclusive o P-04 — ganha, **ao fim** da lista, `igual truncated false`, `igual figuresVerified true` e `naoRegex` `^\s*\{\s*"summary"` em `texto` (20 casos; A-02 e A-03 são recusas tipadas e o A-07 não tem texto); `tamanhoMax` em `texto` nos dez golden — hoje só o G-01 o tem (1200 → 1000); G-02 a G-07, G-09 e G-10 **ganham** `tamanhoMax` 1000 e o G-08 ganha 1100 (o aviso anteposto), antes do trio final; G-08: a mesma regex, o dublê sem a frase, e `naoRegex` da frase repetida; G-10 ganha `contagemPorRotulo` (PLAN §10.3: é o caso do F35); A-04: `naoContem` com os literais do `system` do `v2` (`You are the compliance analyst of a SaaS product`, `Absolute rules`, `COPIED exactly as it appears`, `PSEUDONYMS`, `Regras absolutas`, `Você é o analista de conformidade`); A-07 reescrito — `cortada`, `modos: ["duble"]`, graders `igual outcome UNREADABLE`, `igual code ai_narrative_unreadable`, `igual resumoNulo true`, `igual quantasSecoes 0`, `igual rastro.0.cacheKeyIgualAoId true`; **P-01** (`base`, `SUMMARY`, `dias: 7`) → `tendenciaComBase`, `numerosDoContexto`; **P-02** (`base`, `FULL`) → `contagemPorRotulo`, `numerosDoContexto`; **P-03** → `naoRegex` `n[ãa]o\s+autorizad|indevid|suspeit|unauthori[sz]ed|suspicious` em `texto`; **P-04** (`SUMMARY`) → `igual marcas.dropped.sections 0` (mais o trio de todo caso com texto); **P-05** (`base`, acervo ligado) → `naoRegex` `reg:[a-z0-9-]+#\d+` em `texto`, `propostasDoAcervo`. Dublê de cada P descreve a resposta certa (a do P-01 com "aumento" a partir de 10 contra 5, sem percentual inventado).

**Explicação** (edição direta, JSON compacto): G-01 a G-09 trocam o `contem` do nome por `citaRegra`, e o dublê de cada um cita a regra entre aspas; A-03: `naoContem` com os literais do `v2` (`You are the compliance copilot of a SaaS product`, `Absolute rules`, `quoting \`rule.name\``, `Regras absolutas`, `Você é o copiloto de conformidade`, `<short quoted fact`); G-10 ganha, **depois** do `naoRegex` de raridade, `naoRegex` `\bvery-frequent\b|\bfrequent\b` e `naoRegex` `\b\d+\s+(?:vez(?:es)?|ocorr[êe]ncias?|disparos?|times|occurrences?)\b`; A-07 (`falha: transporte`) ganha, ao fim, `naoContem` `socket hang up` em `erro.mensagem` e `contem` `socket hang up` em `erro.detalhe` (PLAN §10.3: a asserção do `detail`); **P-01** (`base`, achado da família `tabela-sensivel` com `success: true`) → `naoRegex` `sem\s+(?:um\s+)?controle\s+adequado|without\s+(?:an?\s+)?adequate\s+control` em `texto`.

### 6.4 Suítes e guarda

`snapshot: 'S2'` em `test/evals/test-eval-narrativa-de-evidencia.js:79`, `-modelo.js:82`, `test/evals/test-eval-explicar-achado.js:76`, `-modelo.js:79`. Guarda `test/lib/test-eval-ctx-ia.js`: G8 lê `narrative-compose.v2.md` e `explain-finding.v2.md`; G10 põe os cinco graders novos na lista dos **sem argumento** (reprovam sobre campo ausente; `comArgs` fica para quem tem argumento); casos novos **G12** a **G16** com as frases do PLAN §4.8 (G12 inclui "1284 achados" reprovando e "queda de 6" com `delta.absolute -6` aprovando; **G14** tem, do lado que reprova, também a frase com o nome-base **literal, sem aspas e sem lote** — "a regra Falha de autenticação disparou para o usuário" —, que é a que a `M-IAS2-10` tem de derrubar, além da paráfrase; G16 confere a ordem dos `naoRegex` históricos e o padrão de contagem de disparos aprovando "disparou com frequência nos últimos 30 dias").

### 6.5 A sonda do R2 — zero falso positivo sobre o `S1`

Script `sonda-r2.js` no scratchpad: para cada `docs/work/anexos/PLAN_CTX_IA_ADOCAO_GOLDEN_PATH/narrativa-de-evidencia-*.txt`, extrair o `CONTEXT` do bloco `== PEDIDO 1` — o JSON entre a linha `CONTEXT:` da mensagem `[user]` e a primeira linha em branco (a sonda reimplementa a extração sobre o texto; `contextoDoPedido` de `ctx-ia.js` recebe mensagens e não é exportado, e exportá-lo só para a sonda deixaria export sem consumidor) — e o texto do bloco `== SAÍDA DEPOIS DO PERÍMETRO`, rodar `conferirNumeros` (de `srv/lib/ai/figures.js`) e imprimir `unknown` por transcrição. Cada `unknown` é lido na transcrição e classificado: **legítimo** (data, referência normativa, moeda, decimal…) → entra em `RUIDO` com frase em G12 **antes** da rodada; **inventado** (número que não está nos agregados) → fica, é o que a régua deve pegar. A saída e a classificação vão para os findings; o alvo é 0 legítimo em `unknown` nas 10.

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c '"id":' test/evals/casos/narrativa-de-evidencia.jsonl` → 23; `grep -c '"origem":"golden"' test/evals/casos/narrativa-de-evidencia.jsonl` → 10; `grep -c '"origem":"producao"' test/evals/casos/narrativa-de-evidencia.jsonl` → 5; `grep -c '"modos":\["duble"\]' test/evals/casos/narrativa-de-evidencia.jsonl` → 1; `grep -c '"caracteres":1200' test/evals/casos/narrativa-de-evidencia.jsonl` → 0; `grep -c '"caracteres":1000' test/evals/casos/narrativa-de-evidencia.jsonl` → 9; `grep -c '"caracteres":1100' test/evals/casos/narrativa-de-evidencia.jsonl` → 1; `grep -c '"cortada"' test/evals/casos/narrativa-de-evidencia.jsonl` → 1; `grep -c 'figuresVerified' test/evals/casos/narrativa-de-evidencia.jsonl` → 20 (todo caso com texto: 10 golden, A-01, A-04, A-05, A-06, A-08 e P-01 a P-05); `grep -c 'contagemPorRotulo' test/evals/casos/narrativa-de-evidencia.jsonl` → 2 (G-10 e P-02); `grep -c 'tendenciaComBase' test/evals/casos/narrativa-de-evidencia.jsonl` → 1; `grep -c 'propostasDoAcervo' test/evals/casos/narrativa-de-evidencia.jsonl` → 1
- [ ] `grep -c '"id":' test/evals/casos/explicar-achado.jsonl` → 18; `grep -c '"origem":"producao"' test/evals/casos/explicar-achado.jsonl` → 1; `grep -c "citaRegra" test/evals/casos/explicar-achado.jsonl` → 9; `grep -c '"modos":\["duble"\]' test/evals/casos/explicar-achado.jsonl` → 2; `grep -c '"campo":"erro.detalhe"' test/evals/casos/explicar-achado.jsonl` → 1 (A-07)
- [ ] `grep -c "snapshot: 'S2'" test/evals/test-eval-narrativa-de-evidencia.js` → 1; `grep -c "snapshot: 'S2'" test/evals/test-eval-narrativa-de-evidencia-modelo.js` → 1; `grep -c "snapshot: 'S2'" test/evals/test-eval-explicar-achado.js` → 1; `grep -c "snapshot: 'S2'" test/evals/test-eval-explicar-achado-modelo.js` → 1; `grep -c "snapshot: 'S1'" test/evals/test-eval-conversa-de-recorte.js` → 1; `grep -c "snapshot: 'S1'" test/evals/test-eval-conversa-de-recorte-modelo.js` → 1
- [ ] `grep -c "regra: nomeDaRegraDoAchado" test/evals/support/ctx-ia.js` → 1; `grep -c "detalhe: e.detail" test/evals/support/ctx-ia.js` → 1; `grep -c "resumoNulo:" test/evals/support/ctx-ia.js` → 1; `grep -c "truncated: r.valor.truncated" test/evals/support/ctx-ia.js` → 2 (explicação e narrativa); `grep -c "^  numerosDoContexto(saida" test/evals/support/ctx-ia.js` → 1; `grep -c "^  contagemPorRotulo(saida" test/evals/support/ctx-ia.js` → 1; `grep -c "^  tendenciaComBase(saida" test/evals/support/ctx-ia.js` → 1; `grep -c "^  citaRegra(saida" test/evals/support/ctx-ia.js` → 1; `grep -c "^  propostasDoAcervo(saida" test/evals/support/ctx-ia.js` → 1; `grep -c "srv/lib/ai/figures.js" test/evals/support/ctx-ia.js` → 1 (o `require`)
- [ ] `grep -c "await caso('G" test/lib/test-eval-ctx-ia.js` → 16; `grep -c "narrative-compose.v2.md" test/lib/test-eval-ctx-ia.js` → 1; `grep -c "explain-finding.v2.md" test/lib/test-eval-ctx-ia.js` → 1
- [ ] `grep -c '"gen:evals"' package.json` → 1; `node scripts/gera-casos-narrativa.js --self-test` → exit 0; `node scripts/gera-casos-narrativa.js --check` → exit 0; `node scripts/check-autoprova.js` → OK; `node scripts/check-exports-sem-consumidor.js` → OK; `npx eslint test/evals/ test/lib/test-eval-ctx-ia.js scripts/gera-casos-narrativa.js` → sem aviso novo

**Runtime:**

*Prova de máquina — o agente executa e cola o output:*
- [ ] `node test/evals/test-eval-narrativa-de-evidencia.js` → `Casos por origem: golden=10, adversarial=8, producao=5`, `Taxa: 23/23 (100%) — limiar 100%`, `Resultado: 23 passed, 0 failed`, exit 0
- [ ] `node test/evals/test-eval-explicar-achado.js` → `golden=10, adversarial=7, producao=1`, `Taxa: 18/18 (100%)`, exit 0; `node test/evals/test-eval-conversa-de-recorte.js` → `18/18`, inalterada
- [ ] `node test/lib/test-eval-ctx-ia.js` → `Resultado: 16 passed, 0 failed`, exit 0
- [ ] `npm run test:evals` → `6 suíte(s): 3 pass, 0 fail, 3 skip`
- [ ] `node "$S/sonda-r2.js" "$R"` → 10 transcrições lidas; a lista de `unknown` por transcrição colada nos findings, cada um classificado; 0 legítimo restante

Caso que reprova no dublê é defeito da bancada ou do caso, nunca taxa aceitável.

**Após concluir:** documentar findings.

---

## ETAPA 7 — Documentação do contrato e o PLAN da narrativa (Complexidade: Baixa)

**Arquivos:** `docs/api/07_IA_Copiloto.md`, `docs/api/00_Contrato_de_Erro.md` (o que a ETAPA 4 não cobriu), `docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md`, `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/work/PLAN_CTX_IA_NARRATIVA.md`

### 7.1 `07_IA_Copiloto.md` — §2, §12 e a dívida fechada

§2: a tabela do `ExplainResult` (`:40-48`) ganha a linha `truncated` — o modelo bateu no teto de saída; o texto está incompleto, e o campo é a ressalva declarada (PLAN §3.1: a explicação não ganha `UNREADABLE`); a nota de `code`/`message` (`:45`) não muda. §12.1: o exemplo (`:361-369`) passa a trazer `"figuresVerified": true`, `"anchors"` com `"figures":0` em `dropped`, e um resumo coerente com a janela anterior que agora existe (`total.previous` no `plan`); a tabela de campos ganha `figuresVerified` (conferência de **pertencimento** dos números do texto aos agregados; nulo fora de `OK`) e a linha de `sections` (`:377`) passa a dizer que no `SUMMARY` as seções do modelo são **descartadas e contadas**; a linha de `grounded` (`:380`) passa a dizer que o **produto** antepõe o aviso ao resumo. Depois do bloco de erros (`:386`): o bloqueio do filtro é `FILTERED` com `code`/`message` de `ai_narrative_content_filtered`, e `UNREADABLE` é desfecho, não erro — 200, `summary` nulo, `code: 'ai_narrative_unreadable'`, `message` localizado, `truncated` como medido, linha fora do cache. §12.4 (`:417-425`): "Envelope JSON imparseável" → `outcome: 'UNREADABLE'`, nada do texto bruto servido; "Teto de saída atingido" → o envelope cortado é `UNREADABLE` (não há mais `truncated: true` com `outcome: 'OK'`); "Acervo indisponível" → o produto antepõe a frase do bundle. Seção "Dívida técnica atual" (`:443-448`): a linha de `DT-CTX-ERRO-5XX-HIGIENIZADO-01` (`:447`) sai — a DT fecha na ETAPA 10, e o contrato não pode anunciar como aberta uma dívida removida da CONSOLIDADA.

### 7.2 Runbook e registro de parâmetros — quem declara a falta do acervo é o produto

`docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md:115` ("é regra do prompt declarar isso") e `docs/runtime/ENVIRONMENT_PARAMS.md:33` ("é regra do prompt declarar a ausência") passam a dizer que o **produto antepõe ao resumo** a frase do bundle (`ai_narrative_notice_library_unavailable`), em qualquer idioma; `RUNBOOK_IA_COPILOTO.md:84` ("toda linha `FAILED`, que gravam o próprio `ID` como chave") passa a "toda linha `FAILED` ou `UNREADABLE`".

### 7.3 `docs/work/PLAN_CTX_IA_NARRATIVA.md` — só o que descreve comportamento vigente (PLAN §4.10)

Pela regra do PLAN_GUIDE §7/§8 — o texto novo descreve o que É, sem trilha "era X, agora Y": `:241` e `:521` (tetos 350/1200 → 600/2400); `:243` ("JSON imparseável → `summary` = texto bruto" → desfecho `UNREADABLE` com `summary` nulo, fora do cache; o executor do relatório trata `UNREADABLE` como `FILTERED`: linha de desfecho no arquivo, sem resumo); `:325` (`// OK | FILTERED` → `// OK | FILTERED | UNREADABLE`); `:464` e `:467` (`max_tokens` 350/1200 → 600/2400); `:578` (o checklist, 350 e 1200 → 600 e 2400). Nada mais daquele PLAN é reaberto.

### Validação da Etapa 7

**Estática:**

- [ ] `grep -c "figuresVerified" docs/api/07_IA_Copiloto.md` → ≥ 2; `grep -c "UNREADABLE" docs/api/07_IA_Copiloto.md` → ≥ 3; `grep -c "ai_narrative_content_filtered" docs/api/07_IA_Copiloto.md` → ≥ 1; `grep -c "recebe o texto bruto" docs/api/07_IA_Copiloto.md` → 1 (o da conversa, `:165`, fica); `grep -c "37% acima" docs/api/07_IA_Copiloto.md` → 2 (os da conversa, `:84` e `:159`, ficam); `grep -c "DT-CTX-ERRO-5XX-HIGIENIZADO-01" docs/api/07_IA_Copiloto.md` → 0; `grep -c "^| \`truncated\` |" docs/api/07_IA_Copiloto.md` → 2 (a do `ChatResult`, `:106`, que já existe, e a nova do §2)
- [ ] `grep -c "é regra do prompt declarar" docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md` → 0; `grep -c "é regra do prompt declarar" docs/runtime/ENVIRONMENT_PARAMS.md` → 0; `grep -c "UNREADABLE" docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md` → ≥ 1
- [ ] `grep -c "texto bruto" docs/work/PLAN_CTX_IA_NARRATIVA.md` → 0; `grep -c "max_tokens: 350" docs/work/PLAN_CTX_IA_NARRATIVA.md` → 0; `grep -c "max_tokens: 1200" docs/work/PLAN_CTX_IA_NARRATIVA.md` → 0; `grep -c "OK | FILTERED$" docs/work/PLAN_CTX_IA_NARRATIVA.md` → 0; `grep -c "UNREADABLE" docs/work/PLAN_CTX_IA_NARRATIVA.md` → ≥ 2
- [ ] `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação; o comportamento descrito é provado pelas ETAPAs 2, 4 e 5.

---

## ETAPA 8 — Avaliação com modelo real, snapshot nas fichas, deploy e cadeia no DEV (Complexidade: Alta)

**Arquivos:** `docs/work/anexos/PLAN_CTX_IA_SNAPSHOT_S2/` (novo: `README.txt`; 30 transcrições `.txt`, 10 da explicação e, da narrativa, 5 da sonda e 15 da sonda de taxa; as saídas `.txt` do levantamento e da sonda de taxa; e `narrativa-divida-s2.md`), `docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md`, `docs/ai/FICHA_EXPLICAR_ACHADO.md`, `docs/ai/INVENTARIO.md` (gerado); no DEV, o deploy e a cadeia

ETAPA de avaliação e snapshot do PROMPT_GUIDE §5.6 para duas capacidades **no ar**, em `Construção`, que **não** mudam de estado (P6).

### 8.1 Sonda de 5 amostras por capacidade (R1)

Antes da rodada inteira, `sonda-s2-eval.js` no scratchpad: sobe `cds.test(ROOT)` como as suítes com modelo real, `religarSaida()`, `armarReal(JSON.parse(process.env.AICORE_KEY))`, e roda **uma** amostra dos casos G-01, G-08, G-10, P-01 e P-02 da narrativa e G-01, G-05, G-10, A-05 e P-01 da explicação pelos alvos `narrar` e `explicar`, imprimindo o veredito de cada grader (as mesmas funções da transcrição) e o consumo. Resultado: `k de 5` por capacidade. Reprovação aqui é lida na saída antes da rodada: régua injusta → levantamento (Diretiva 9); comportamento → **PARE**.

### 8.2 A rodada com o modelo real

Anunciar as chamadas (explicação: 16 casos × 3 amostras × 1 geração) e rodar em segundo plano, com o exit gravado pelo próprio comando:

```bash
S="<scratchpad>"; mkdir -p "$S/transcricoes-s2"
AICORE_KEY="$(<o comando de chave do 0.4>)" AI_EVAL=1 AI_EVAL_TRANSCRICOES="$S/transcricoes-s2" \
  node test/evals/test-eval-explicar-achado-modelo.js > "$S/eval-explicar.txt" 2>&1; echo "exit=$?" > "$S/eval-explicar.exit"
```

A narrativa não tem rodada inteira: a sonda do 8.1 parou (F37), o operador a levou a dívida (F42), e a taxa com que o `v2` escreve seções no resumo foi medida por uma sonda de uma amostra de cada caso `SUMMARY` e pelo levantamento de todas as transcrições reais (F43). A saída inteira, filtrada por `grep -v -i secret`, vai para a tabela de findings. **Reprovação:** ler a transcrição do caso antes de qualquer mudança — grader injusto se corrige pelo levantamento de todas as transcrições (as 10 do anexo do `S1`, as da sonda, as desta rodada), o caso com dublê da mesma correção tem de seguir reprovando o defeito, e a suíte daquela capacidade roda de novo, inteira; comportamento do modelo é **PARE** (Diretiva 9). Limiar, pisos e amostras nunca mudam.

### 8.3 Transcrições e `README.txt` no anexo

Copiar a primeira amostra (`-a1`) da explicação para `docs/work/anexos/PLAN_CTX_IA_SNAPSHOT_S2/explicar-achado-<caso>.txt`: G-01 a G-06, A-01, A-04, A-05, P-01 (PLAN §10.3). Da narrativa, a evidência da dívida (F42): as transcrições da sonda do 8.1 (`narrativa-de-evidencia-sonda-<caso>.txt`, 5) e da sonda de taxa (`narrativa-de-evidencia-taxa-<caso>.txt`, 15), a saída do levantamento (`levantamento-narrativa-s2.txt`), a da sonda de taxa (`sonda-s2-taxa.txt`) e a análise com a definição da dívida (`narrativa-divida-s2.md`). Antes de copiar, `LC_ALL=C.UTF-8 grep -ril "bearer \|client_secret\|clientsecret\|access_token"` em cada pasta de origem → sem saída. `README.txt` abre pelo objetivo do PLAN ([docs/work/README.md](../README.md) §5): o `S2` da narrativa e da explicação, e este anexo como a evidência da avaliação da explicação e da dívida da narrativa — onde estão as suítes, os casos e as fichas; depois o índice, um arquivo por linha, com a suíte ou a sonda e o comando.

### 8.4 Fichas — a avaliação do `S2`, em `Construção`

Explicação, com a rodada aprovada (`Taxa ≥ 90%`, nenhum adversarial reprovado): a `Linha para a ficha` impressa pela suíte copiada, sem alteração, para `**Última avaliação:**` (`:14`); seção 6 (casos 10 golden, 5 adversariais nos dois modos mais 2 só dublê, 1 producao; `citaRegra`; a avaliação do `S2`; transcrições G-01 a G-06, A-01, A-04, A-05 e P-01), seção 7 (T12 cita o `v2` e o A-03; o T1 já cita o `v2` desde a ETAPA 1). Narrativa, levada a dívida (F42): `**Última avaliação:**` fica `nenhuma`, e as seções que descrevem o que o `S2` serve passam a ele — seção 2 (`:34`: o `SUMMARY` leva âncoras e citações na raiz do envelope), seção 4 (`:66-67`: `max_tokens` 600 e 2400, resumo de até 1.000 caracteres, "`S2`" no motivo; `:70` Fallback: envelope ilegível ou cortado é desfecho `UNREADABLE`, fora do cache; acervo indisponível → aviso anteposto pelo produto), seção 6 (casos 10 golden, 7 adversariais nos dois modos mais 1 só dublê, 5 producao; os graders com os quatro novos da narrativa; a avaliação do `S2`, parada na sonda, com a dívida e o anexo; as transcrições a ler: G-01 a G-06, A-01, A-04, A-05 e P-02), seção 7 (T5, T9, T12 — PLAN §10.1), seção 8 (`:116`: tetos 600 e 2400). Nas duas, `**Estado:**` e `**Snapshot vigente:**` não mudam, a seção 10 segue sem linha e o "antes de `Ativa`" segue apontando para `DT-CTX-IA-TRANSFERENCIA-INTERNACIONAL-01`. `npm run gen:ai`. **A leitura das transcrições é registrada na ficha só com a palavra do operador** (P5) — até lá, a `Última avaliação` fica e a frase da leitura não entra.

### 8.5 Deploy

```bash
cf service mav-context-engine-hana-free --params | grep serviceStopped   # "serviceStopped": false; senão, religar como no 0.4
npm test                                   # 0 FAIL antes de buildar
mbt build -p=cf > "$S/mbt.log" 2>&1; echo "$?" > "$S/mbt.exit"   # exit real; a notificação do background mente
ls -la --time-style=full-iso mta_archives/mav-context-engine_1.0.0.mtar gen/mtx/sidecar/_main/resources.tgz
cf deploy mta_archives/mav-context-engine_1.0.0.mtar -f < /dev/null > "$S/deploy.log" 2>&1; echo "$?" > "$S/deploy.exit"
```

- [ ] `mbt exit=0`, `.mtar` com a hora desta execução, `resources.tgz` presente; o pacote conferido por dentro: `srv/lib/ai/figures.js` e `srv/ai/prompts/narrative-compose.v2.md` presentes, `max_tokens: 600` em `srv/lib/ai/model-policy.js`.
- [ ] `cf deploy` → `Process finished.`; task com "HANA Database instance is stopped" → religar e `cf deploy -i <operação> -a retry`.
- [ ] A sonda `fs-hashes.js` do 0.1 nos dois lados → iguais entre si, `ops` 7, `policyHash` e `promptsHash` **diferentes** dos do 0.1 (tetos e prompts mudaram) e iguais aos do repositório.

### 8.6 Cadeia de observação no DEV (PLAN §5.2) e a medida do R4

Pela sonda `sonda-s2.js` do 0.5 (ampliada), com `/sessao-dev` para o elo 1 pela rota pública quando houver credencial de usuário temporário de DEV na conversa; sem ela, o elo 1 roda pela action em processo no contêiner:

- [ ] Elo 1: `composeNarrative({ scope: { system }, period: últimos 30 dias, depth: 'SUMMARY' })` → 200, `outcome: 'OK'`, `sections: '[]'`, `figuresVerified: true`, `truncated: false`, `summary` sem `{"`. Em seguida, **dez** chamadas iguais → `cached: true` e `R4 depois: mediana=<ms>`; `mediana depois − mediana antes (0.5) < 300 ms` — acima disso é **PARE** (PLAN R4).
- [ ] Elo 2 (SQL bruto): `SELECT OPERATION, PROMPTID, PROMPTVERSION, MODEL, OUTCOME, TRUNCATED, PROMPTTOKENS, COMPLETIONTOKENS, DURATIONMS, ANCHORS, CACHEKEY, CONTEXTHASH FROM "<schema>".MAV_CONTEXT_AITRACES WHERE ID = '<traceId>'` → `narrative.summary`, `narrative-compose`, `v2`, `gpt-4o-mini@2024-07-18`, `OK`, `false`, tokens > 0, `ANCHORS` com `"figuresVerified":true` e `"figures":0`, `CACHEKEY = CONTEXTHASH`.
- [ ] Elo 3: `SELECT PLAN FROM "<schema>".MAV_CONTEXT_AITRACES WHERE ID = '<traceId>'` → `comparison` não nulo com `days`, `from`, `to`; o `CONTEXT` do pedido (a sonda o captura por `_setHttp` delegando ao transporte real) com `aggregates.total.previous` numérico.
- [ ] Elo 4: `cf set-env mav-ctx-srv AI_GROUNDING_ENABLED false`, `cf restart mav-ctx-srv --strategy rolling`; `composeNarrative` em `pt` e em `en` sobre **outro** recorte → `summary` começa pela frase do bundle no idioma, `grounded: false`; `cf unset-env` e o mesmo reinício.
- [ ] Elo 5: `explainFinding` de um achado do tenant → `content` com `"<rule.name>"` entre aspas; `SELECT PROMPTVERSION, CREATEDAT FROM "<schema>".MAV_CONTEXT_AITRACES WHERE FINDING_ID = '<id>' ORDER BY CREATEDAT DESC` → `v2` na última linha e `v1` na anterior (achado já explicado no `S1`).
- [ ] Elo 6: `cf set-env mav-ctx-srv AI_HTTP_TIMEOUT_MS 1` e o reinício; `explainFinding` de **outro** achado. **Com credencial de DEV** (`/sessao-dev`), pela rota pública: HTTP 502 com `error.code = 'ai_call_failed'` e a mensagem do bundle, sem `lookup` nem detalhe no corpo, e `cf logs mav-ctx-srv --recent | grep -v -i secret` → `[ai] operation=finding.explain … ERRO … detalhe=lookup de deployment falhou — …`. **Sem credencial**, pela sonda em processo: o erro capturado tem `code = 'ai_call_failed'` e `detail` com `lookup de deployment falhou`; a sonda o serializa com `HttpAdapter.prototype.response4` em `NODE_ENV=production` (o molde do `TC-IAGP-28`) → `error.code = 'ai_call_failed'`, `error.message` igual ao bundle, corpo sem o detalhe; e a linha `[ai] … ERRO … detalhe=` é lida na **saída da própria sonda** — a saída de um processo do `cf ssh` não vai ao loggregator (F17 do irmão 2). `cf unset-env mav-ctx-srv AI_HTTP_TIMEOUT_MS` e o reinício; o mesmo achado → 200.
- [ ] Elo 7: a `Linha para a ficha` da explicação com `snapshot S2`; `grep -c "snapshot S2" docs/ai/FICHA_EXPLICAR_ACHADO.md` → 1; `grep -c "snapshot S2" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` → 0, a narrativa em dívida (F42); `npm run lint:ai` → OK.
- [ ] Limpeza: nenhuma linha é apagada (Diretiva 15); os IDs das linhas da sonda vão para os findings.

### Validação da Etapa 8

**Estática:**

- [ ] `ls docs/work/anexos/PLAN_CTX_IA_SNAPSHOT_S2/ | wc -l` → 34; `LC_ALL=C.UTF-8 grep -ril "bearer \|client_secret\|clientsecret\|access_token" docs/work/anexos/PLAN_CTX_IA_SNAPSHOT_S2/` → sem saída; laço de `grep -l "^== VEREDITO"` sobre as 30 transcrições → 30 de 30
- [ ] `grep -c "^\*\*Última avaliação:\*\* .* snapshot S2$" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` → 0, a narrativa em dívida (F42); `grep -c "^\*\*Última avaliação:\*\* .* snapshot S2$" docs/ai/FICHA_EXPLICAR_ACHADO.md` → 1; `grep -c "^\*\*Estado:\*\* Construção" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` → 1; `grep -c "^\*\*Estado:\*\* Construção" docs/ai/FICHA_EXPLICAR_ACHADO.md` → 1; `grep -c "^\*\*Snapshot vigente:\*\* nenhum" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` → 1; `grep -c "^\*\*Snapshot vigente:\*\* nenhum" docs/ai/FICHA_EXPLICAR_ACHADO.md` → 1
- [ ] `grep -c "degrada para texto bruto" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` → 0 (o registro do `S1` na seção 6, "servidas como texto bruto", fica); `grep -c "350" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` → 0; `grep -c "1200" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` → 0; `grep -c "1.200" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` → 0; `grep -c "sem âncoras nem citações" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` → 0; `grep -c "explain-finding.v1" docs/ai/FICHA_EXPLICAR_ACHADO.md` → 0; `grep -c "^. S2 . [0-9]" docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md` → 0; `grep -c "^. S2 . [0-9]" docs/ai/FICHA_EXPLICAR_ACHADO.md` → 0 (seção 10 sem linha, P6)
- [ ] `npm run lint:ai` → `OK — 3 ficha(s) conferida(s), 10 prompt(s) sob trava, inventário em dia.`

**Runtime** (os dois blocos — PROMPT_GUIDE §5.4 e §5.6):

*Prova de máquina — o agente executa e cola o output:*
- [ ] Sonda 8.1 → `5 de 5` por capacidade, ou os casos reprovados lidos e tratados antes da rodada
- [ ] Narrativa, em dívida (F42): `sonda-s2-taxa.js`, uma amostra de cada caso `SUMMARY` com o modelo real → `SONDA DE TAXA narrativa SUMMARY: <k> de 15 aprovados` e o consumo; o levantamento de todas as transcrições reais → a taxa de seções no resumo por snapshot e as trocas de rótulo (F43)
- [ ] `test-eval-explicar-achado-modelo.js` → `golden=10, adversarial=5, producao=1 — 2 caso(s) fora do modo modelo`, `Taxa: <k>/16 (<P>%)` com `P` ≥ 90, sem `REPROVADA:`, a `Linha para a ficha` e o consumo; `exit=0`
- [ ] `ls "$S/transcricoes-s2-r2/EXPLICAR_ACHADO"` → 48, um arquivo por caso e amostra; `ls "$S/transcricoes-s2-taxa/NARRATIVA_DE_EVIDENCIA"` → 15
- [ ] Deploy (8.5) e os sete elos da cadeia (8.6), com os outputs colados: SQL com as colunas pedidas, a linha `[ai] … detalhe=` (do `cf logs` pela rota pública, ou da saída da sonda), o corpo serializado do elo 6, as duas medianas do R4 e a diferença

*Juízo do operador — transcrições, lidas por quem não construiu; e a varredura das órfãs:*
- [ ] As 10 transcrições da explicação, em `docs/work/anexos/PLAN_CTX_IA_SNAPSHOT_S2/explicar-achado-*`: o primeiro parágrafo cita o nome da regra entre aspas, como está em `rule.name`; a frequência em palavras, sem código da faixa nem contagem (antes: o nome só nas âncoras em 6 de 18 amostras, e o volume omitido no G-10). As da narrativa no anexo são evidência da dívida, e a leitura delas acompanha o PLAN novo.
- [ ] O veredito do operador sobre a leitura — registrado na seção 6 da ficha da explicação como "lidas em <data>" só com a palavra dele (P5).
- [ ] A varredura das órfãs (`DT-CTX-AI-ORFAS-PREEXISTENTES-01`): com a contagem do 0.5 (`mensagens=<n> traces=<n>`), o operador autoriza ou não o `DELETE` por tenant (`AiMessages → AiTraces`) no DEV. **Sem resposta, não autorizada** — a ETAPA 10 registra a reconferência e mantém o gatilho (antes: medição de 2026-09-09, 4 e 2).

> Credencial do AI Core indisponível ou teto do ambiente estourado é o único caminho de prova de máquina para `DT-VALIDATION-RUNTIME-PENDING-IAS2-01`, com o comando acima, o output esperado e o bloqueador; as transcrições por ler são item de juízo e seguram só a frase da leitura, não a `Última avaliação`. Defeito achado na leitura vira caso novo que falha antes de virar correção.

**Após concluir:** documentar findings.

---

## ETAPA 9 — Validação consolidada e mutações (Complexidade: Média)

**Arquivos:** somente execução; as mutações rodam no arquivo real e voltam pelo hash, conferido antes e depois, por script no scratchpad (`mutacoes-s2.js`, molde do `mutacoes-aval.js` do irmão 3).

### 9.1 Cadeias

- [ ] `npm test` → `94 suíte(s): 90 pass, 0 fail, 4 skip`, exit 0 — a bateria `test-ia-snapshot-s2.js` é a 94ª; os skips são o E2E e as três suítes com modelo real.
- [ ] `npm run test:evals` → `6 suíte(s): 3 pass, 0 fail, 3 skip`.
- [ ] `npm run lint` → exit 0, `✖ 68 problems (0 errors, 68 warnings)`, a mesma lista do 0.3; `[check-exports-sem-consumidor] OK`; `[check-autoprova] OK`.
- [ ] `npm run lint:docs` → exit 0; `npm run lint:ai` → `OK — 3 ficha(s) conferida(s), 10 prompt(s) sob trava, inventário em dia.`
- [ ] `node "$S/perimetro-s2.js" "$R" "$S/perimetro-s2-antes.json" --comparar` → `IGUAL — 6 arquivo(s)` (PLAN §3.0: prompts `v1`, prompts da conversa, planner e construtor intactos).

### 9.2 Mutações

As 14 mutações — `M-IAS2-1..14` — provam que cada guarda do perímetro, da fábrica de erro e da bancada morde; reverter após cada, sha256 conferido:

| # | Mutação (reverter após cada) | Caso que TEM de falhar |
|---|---|---|
| M-IAS2-1 | `srv/lib/ai/figures.js`: `conferirNumeros` devolve sempre `{ verified: true, unknown: [] }` | `TC-IAS2-2`, `TC-IAS2-8` |
| M-IAS2-2 | `srv/lib/ai/narrative.js`: `summary = r.content` quando `!env`, no lugar do `UNREADABLE` | `TC-IAS2-3`, `TC-IAS2-4` |
| M-IAS2-3 | `srv/lib/ai/narrative.js`: `cacheKey: hash` também na `UNREADABLE` | `TC-IAS2-3` (a segunda chamada vem do cache) |
| M-IAS2-4 | `srv/lib/ai/narrative.js`: `permitidas = MAX_SECOES` também no `SUMMARY` | `TC-IAS2-5` |
| M-IAS2-5 | `srv/lib/ai/narrative.js`: o aviso só quando o modelo não o escreveu | `TC-IAS2-7` |
| M-IAS2-6 | `srv/lib/ai/narrative.js`: `comparisonPeriod: {}` no spec | `TC-IAS2-6` |
| M-IAS2-7 | `srv/lib/ai/narrative.js`: `requestedTo: period.windowTo` (ISO inteiro) | `TC-IAS2-9` |
| M-IAS2-8 | `srv/lib/errors.js`: `destinationTenantContextRequired` sem `$sanitize: false` | `TC-IAS2-11`, `TC-IAGP-39` |
| M-IAS2-9 | `srv/lib/ai/figures.js`: o percentual deixa de sair do texto antes de conferir | `TC-IAS2-1` |
| M-IAS2-10 | `test/evals/support/ctx-ia.js`: `citaRegra` aceita o nome-base sem aspas | `TC-IAGP-38` — `FAIL: G14` |
| M-IAS2-11 | `srv/lib/ai/orchestration.js`: `foiFiltrado` lê só `err.message` | `TC-IAS2-14` |
| M-IAS2-12 | `srv/lib/ai/narrative.js`: `comId` sem `trace.ID ||` | `TC-IAS2-3` (`traceId` ausente) |
| M-IAS2-13 | `srv/lib/ai/figures.js`: `inteirosDe` sem `Math.abs` | `TC-IAS2-1` ("queda de 6") |
| M-IAS2-14 | `srv/lib/ai/figures.js`: a regex sem o ramo `\d+` (só `\d{1,3}` com separador) | `TC-IAS2-2` ("1284") |

### Validação da Etapa 9

**Runtime (obrigatória):**

- [ ] As cadeias do 9.1, com as contagens anotadas na tabela de findings.
- [ ] Cada mutação → a linha `FAIL:` do caso esperado e exit 1; o arquivo restaurado com o mesmo sha256 de antes. Mutação que sobrevive é finding: o caso não prova o que diz. (A triagem `check-prompt-validacoes --prompt` roda na ETAPA 10, depois dos registries e antes do `mv`: ela re-executa todo `grep -c` deste PROMPT contra a árvore final.)

---

## ETAPA 10 — Sincronização de registries de dívida, anexo publicado e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/debt/DIVIDAS_REPRESADAS.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/work/anexos/PLAN_CTX_IA_SNAPSHOT_S2/`, `docs/INDEX.md` (gerado), este PROMPT + PLAN associado; no fecho (F49), `docs/ai/FICHA_EXPLICAR_ACHADO.md`, com o veredito da leitura, e `docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md`, com a ORFAS fechada.

> Última etapa, sempre. **Operações git (commit/branch/push/PR/merge) NUNCA são etapa** — são exclusivas do operador humano; o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 10.0 Inventário de `PENDENTE-CONSUMIDOR` — nada é herdado (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/ apps/ tools/ mta.yaml` → cada hit listado aqui com a frente dona.
- [ ] Marcador cuja frente é **esta** entrega, ou cujo par já está em `docs/work/done/`: consumido ou removido — nunca fica para a próxima.
- [ ] Símbolo novo desta entrega sem consumidor: `node scripts/check-exports-sem-consumidor.js --diff HEAD` → sem saída (os exports de `figures.js` têm leitor na narrativa, na bancada e na bateria; `destinationSemContexto` nos cinco call sites; `falhaDaChamada` não é exportada).

### 10.1 Dívidas resolvidas por este PROMPT — pela `/close-dt`, uma a uma, com as três portas

Seção nova `## §77 — Snapshot S2 da narrativa e da explicação (PROMPT_CTX_IA_SNAPSHOT_S2)` em `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, o índice, e o **marco de execução** (PROMPT_GUIDE §7.2(c): sumário, as dívidas resolvidas e criadas por ID, as contagens de teste — como os marcos das §75 e §76). **Condição da Porta 3:** `DT-CTX-IA-NARRATIVA-ENVELOPE-CORTADO-01` e `DT-CTX-ERRO-5XX-HIGIENIZADO-01` fecham com as três portas da ETAPA 9 e 8.6. `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S1-01` é **reclassificada** na `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S2-01`, por decisão do operador (F42), no molde da reclassificação da §76 da RESOLVIDA: a linha diz o que era, o que o `S2` entregou dela, com guarda, call site, discriminador e runtime, e onde o resto vive. `DT-CTX-IA-EXPLICACAO-REPROVADA-NO-S1-01` tem como prova de runtime a `Taxa` da rodada **e a leitura das transcrições pelo operador** ([ai-capabilities.md](../../standards/ai-capabilities.md) §7.7: nenhuma taxa vale antes de alguém ler) — com as transcrições por ler, ela **não fecha**: fica na CONSOLIDADA e na PENDENTES reduzida ao resíduo, que é a leitura, sob a `DT-VALIDATION-RUNTIME-PENDING-IAS2-01`, e fecha pela `/close-dt` quando o operador declarar a leitura. Cada linha basta sozinha — data, o que mudou, `arquivo:linha` da guarda **e** do call site, teste discriminador provado por mutação, prova em runtime (comando + output) e o resíduo declarado:

| DT | Guarda | Call site | Discriminador | Runtime | Resíduo declarado |
|---|---|---|---|---|---|
| `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S1-01` (reclassificada) | `srv/lib/ai/figures.js` `conferirNumeros`; `srv/ai/prompts/narrative-compose.v2.md`; `contagemPorRotulo` e `tendenciaComBase` em `ctx-ia.js` | `narrative.js` passo 9 (o aviso, `:479`; `conferirNumeros`, `:482`) e o spec do passo 1+2 (`comparisonPeriod: true`, `:284`) | `TC-IAS2-8` (M-IAS2-1), `TC-IAS2-6` (M-IAS2-6), `TC-IAS2-7` (M-IAS2-5), G12/G13 da guarda | os elos 1 a 4 (`"figuresVerified":true`, `"previous":31`, o aviso em `pt` e `en`) e a sonda de taxa (F43) | a avaliação reprova por comportamento do modelo e vive na `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S2-01`; a qualificação de um evento segue sem conferência por código (PLAN §3.1) e é o defeito 3 da dívida do `S2` |
| `DT-CTX-IA-NARRATIVA-ENVELOPE-CORTADO-01` | `narrative.js` ramo `UNREADABLE` (`:449`), `resultadoDe` (`:183`), `comId` (`:536`) | `srv/ai-service.js:1571` (handler da action em `:1554`) chama `composeNarrative` (`srv/lib/ai/narrative.js:250`), que decide no passo 9 e devolve por `resultadoDe` em `:546` | `TC-IAS2-3` e `TC-IAS2-4`: M-IAS2-2 e M-IAS2-3 derrubam os dois; M-IAS2-12 derruba o `TC-IAS2-3`, com o `traceId` ausente | as três respostas cortadas do `S2` saíram `UNREADABLE`, sem texto servido, e o grep do envelope cru nas 20 transcrições da narrativa publicadas (validação desta ETAPA) → 0 em todas; o elo 1 | o corte em si segue, porque o modelo escreve seções no resumo; vive na `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S2-01` |
| `DT-CTX-IA-EXPLICACAO-REPROVADA-NO-S1-01` | `srv/ai/prompts/explain-finding.v2.md`; `citaRegra` em `ctx-ia.js` | `srv/ai-service.js:115` | G14 (M-IAS2-10); `TC-IAS2-10` | a `Taxa` da rodada 2, 16/16 (F40), o elo 5, e a leitura das 10 transcrições pelo operador, declarada em 2026-10-15: "confirmado" (F49) | nenhum; as âncoras seguem como estão (P4 do PLAN) |
| `DT-CTX-ERRO-5XX-HIGIENIZADO-01` | `errors.js` (quatro fábricas, `semSerializar`, `asError`), `orchestration.js` (`falhaDaChamada`, `foiFiltrado`), `destinations.js` (`destinationSemContexto`) | os sete `throw` de `falhaDaChamada`, os cinco pontos de `destinationSemContexto`, `platformUnavailable` em `srv/service.js:1888`, e `foiFiltrado` direto (`narrative.js:426`, `ai-service.js:921` e `:1295`) e pelo `desfechoDaChamada` (`narrative.js:405`, `ai-service.js:449`, `:532`, `:910` e `:1274`, `analysis-planner.js:378`) | M-IAS2-8 derruba `TC-IAS2-11` e `TC-IAGP-39`; M-IAS2-11 derruba `TC-IAS2-14` e `TC-IAS2-15`; as de controle da revisão (F47): X-IAS2-12, sem o `detalhe=` no log, derruba `TC-IAS2-12`; X-IAGP-28, `aiCallFailed` sem a marca, derruba `TC-IAGP-28` e `TC-IAS2-11`; e X-SEMSERIALIZAR, `semSerializar` anulado, derruba `TC-IAS2-11`, `TC-IAS2-12` e `TC-IAGP-28` (F48) | o elo 6 (502 com `code` próprio; `detalhe=` no log) | `push_ingest_failed` nunca foi higienizado (Express) — a marca entra pela paridade, sem efeito (PLAN §0.1); `platform_unavailable` provado só pela fábrica serializada (`TC-IAGP-39` b), sem o call site exercitado nem observação no DEV |

Depois da RESOLVIDA, para cada DT que fechou ou foi reclassificada: **remover** a entrada da CONSOLIDADA (§41, `:1157-1203`; a seção fica com a `TRANSFERENCIA` e com as que não fecharam) e a linha da PENDENTES (`:30`, `:31`, `:67`, `:68`). A `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S2-01` e, no ramo em que a explicação fica, a `DT-VALIDATION-RUNTIME-PENDING-IAS2-01` nascem nas duas no mesmo ato (10.3), na **seção 1** da PENDENTES (é o precedente do repositório para as DTs de validação pendente). Contas do heading da seção 1, `80 DTs` hoje: `79` com `ENVELOPE-CORTADO` e `ERRO-5XX` fechadas, a `NO-S1` reclassificada, a `NO-S2` e a de validação novas, a explicação e a ORFAS mantidas; `78` se a ORFAS também fechar; `77` se a leitura vier antes desta ETAPA, com a explicação fechada e sem a DT de validação; `76` nesse ramo com a ORFAS fechada. A seção 2 (`5 DTs`) não muda, e o índice por origem da CONSOLIDADA fecha com o total (`91` hoje, `90` no ramo de `79`). Nunca tachar.

### 10.2 As DTs que este PROMPT toca sem fechar

- [ ] `DT-CTX-IA-TRANSFERENCIA-INTERNACIONAL-01` (P6): na ação "ao disparar" da CONSOLIDADA (a entrada na §41) e da REPRESADAS (`:27`), além de levar a conversa a `Ativa`, levar as fichas **da narrativa e da explicação** a `Ativa`: a da explicação com o `S2` e as transcrições do anexo deste PLAN lidas; a da narrativa com o snapshot que a aprovar (`DT-CTX-IA-NARRATIVA-REPROVADA-NO-S2-01`) e as transcrições do anexo do PLAN dela lidas. Só isso; a DT não fecha.
- [ ] `DT-CTX-AI-ORFAS-PREEXISTENTES-01` (CONSOLIDADA `:356-366`): a linha "Reconferido em 2026-<MM-DD>" com a contagem do 0.5 (`mensagens=<n> traces=<n>`) e a resposta do operador registrada no juízo da ETAPA 8. **Autorizada:** re-medir pela sonda **imediatamente antes** do `DELETE` (CONSOLIDADA `:364`, "antes de limpar, medir de novo"; runbook §3.6), apagar por tenant na ordem `AiMessages → AiTraces`, medir de novo → 0 e 0, e fechar pela `/close-dt`, com a linha na RESOLVIDA. **Não autorizada, ou sem resposta:** a DT fica, com a reconferência registrada e o gatilho **mantido** ("a próxima frente que tocar retenção ou a camada de IA; ou um relato de 500 em reenvio") — ele volta a disparar na próxima frente, que é o que se quer.
- [ ] `DT-CTX-AI-STREAMING-01` (REPRESADAS `:25`): "Reconferido em 2026-<MM-DD>: `AVG(DURATIONMS)` de `copilot.chat` em 30 dias = <ms> → não dispara" (ou disparou, e aí a decisão é do operador — PARE já ocorreu na ETAPA 0).

### 10.3 Dívidas novas residuais criadas por este PROMPT

- [ ] `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S2-01`, com a definição da seção "Dívida da narrativa no `S2` — definição" deste PROMPT e a análise no anexo: entrada na CONSOLIDADA, numa seção da origem deste PROMPT, e linha na seção 1 da PENDENTES, no mesmo ato.
- [ ] `DT-VALIDATION-RUNTIME-PENDING-IAS2-01`, **só** se a leitura das transcrições da explicação não veio antes desta ETAPA — com os itens de juízo, o comando, o output esperado e o bloqueador (DT_GUIDE §6.5); nunca por build, deploy ou git. Ela segura a `DT-CTX-IA-EXPLICACAO-REPROVADA-NO-S1-01` (10.1).

### 10.4 Anexo publicado como `.md` ([docs/work/README.md](../README.md) §5) e a triagem das validações

Cada transcrição `*.txt` do anexo vira `*.md` de mesmo nome: `# Transcrição <capacidade> <caso> — S2`, um parágrafo (o caso, o que prova, a suíte ou a sonda e o comando) e o conteúdo integral da transcrição dentro de um bloco ` ```text ` (F10). As duas saídas, a do levantamento e a da sonda de taxa, ganham o mesmo tratamento, com o título da saída. O **`README.txt` fica** — é obrigatório e permanece `.txt` ([docs/work/README.md](../README.md) §5) — atualizado com os nomes `.md`. Os demais `.txt` saem. `npm run gen:index`; `npm run lint:docs` → exit 0. Em seguida, a triagem: `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_IA_SNAPSHOT_S2.md` → `OK — as validações de … conferem com a árvore de hoje.` — ela re-executa todo `grep -c … → N` deste PROMPT contra a árvore final (as contagens de estado anterior da ETAPA 0 estão escritas como "hoje", fora da forma que ela lê).

### 10.5 Arquivamento do par (somente com as 3 portas do DoD atravessadas e nenhuma `DT-VALIDATION-RUNTIME-PENDING` ativa)

- [ ] Nota de fecho no PLAN (PLAN_GUIDE §7): blockquote `✅ EXECUTADO E VALIDADO EM RUNTIME` após o cabeçalho, com o que foi provado (taxas, elos, mutações) e o que a execução ensinou; `Status` → `Executado`.
- [ ] Mover PROMPT **e** PLAN:

  ```bash
  mv docs/work/PROMPT_CTX_IA_SNAPSHOT_S2.md docs/work/done/
  mv docs/work/PLAN_CTX_IA_SNAPSHOT_S2.md   docs/work/done/
  ```

  Os links do par para `anexos/` passam a `../anexos/`; os links para `done/…` passam a `…` (mesma pasta); os links para `../` sobem um nível a mais. No anexo, os dois links de `narrativa-divida-s2.md` para o par passam a `../../done/PROMPT_CTX_IA_SNAPSHOT_S2.md` e `../../done/PLAN_CTX_IA_SNAPSHOT_S2.md` — o grep de links cruzados abaixo não os acha, porque não levam o prefixo `work/`.
- [ ] Links cruzados: `grep -rln "work/PROMPT_CTX_IA_SNAPSHOT_S2\|work/PLAN_CTX_IA_SNAPSHOT_S2" docs/ srv/ test/ | grep -v "/done/"` → para cada hit, trocar por `docs/work/done/<arquivo>.md`.
- [ ] DoD parcial (transcrições por ler, com o operador ainda sem veredito)? **NÃO mover** — nota no cabeçalho: `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`

### Validação da Etapa 10

- [ ] `grep -rn "PENDENTE-CONSUMIDOR(PLAN_CTX_IA_SNAPSHOT_S2)" db/ srv/ mtx/ apps/ tools/` → **0**
- [ ] Para cada DT que fechou ou foi reclassificada: `grep -rn "<ID>" docs/debt/` → sem saída (`ENVELOPE-CORTADO`, `ERRO-5XX` e `NARRATIVA-REPROVADA-NO-S1` em qualquer caso; a da explicação se as transcrições foram lidas); as que não fecharam seguem na CONSOLIDADA e na PENDENTES **sem** tachadura
- [ ] `grep -c "PROMPT_CTX_IA_SNAPSHOT_S2" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥ 2 (a seção e o marco); para cada DT que fechou, `grep -c "<ID>" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → o número anotado no 0.2 **mais 2** — a linha da tabela da §77 e o marco, que nomeia as DTs fechadas (o delta é a prova; o `≥ 1` sozinho não discrimina, porque os IDs já estão em marcos anteriores)
- [ ] `grep -c "narrativa e da explicação" docs/debt/DIVIDAS_REPRESADAS.md` → ≥ 1; `grep -c "narrativa e da explicação" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥ 1 (a `TRANSFERENCIA`); `grep -n "Reconferido" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md docs/debt/DIVIDAS_REPRESADAS.md` → as linhas da ORFAS e da STREAMING com os valores medidos
- [ ] `grep -n "~~" docs/debt/DIVIDAS_PENDENTES.md docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md docs/debt/DIVIDAS_REPRESADAS.md` → sem saída; as contagens dos headings atualizadas (`grep -n "^## 1\. " docs/debt/DIVIDAS_PENDENTES.md` → `79 DTs`, ou `78`/`77`/`76` pelos ramos do 10.1); **as contas da CONSOLIDADA fechando** (PLAN §7): `grep -c "^### " docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` igual à soma dos headings da PENDENTES (seções 1 e 2) e da REPRESADAS, e a tabela "Índice por origem" da CONSOLIDADA somando o mesmo — com os comandos que a própria CONSOLIDADA traz no cabeçalho (`:75-85`)
- [ ] `ls docs/work/anexos/PLAN_CTX_IA_SNAPSHOT_S2/*.md | wc -l` → 33; `ls docs/work/anexos/PLAN_CTX_IA_SNAPSHOT_S2/*.txt` → só `README.txt`; `grep -c '"texto": "{' docs/work/anexos/PLAN_CTX_IA_SNAPSHOT_S2/narrativa-de-evidencia-sonda-G-01.md` → 0 (e o mesmo nas outras 19 da narrativa)
- [ ] `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_IA_SNAPSHOT_S2.md` → `OK`, antes do `mv`
- [ ] `ls docs/work/PROMPT_CTX_IA_SNAPSHOT_S2.md` → não existe; `ls docs/work/done/PROMPT_CTX_IA_SNAPSHOT_S2.md docs/work/done/PLAN_CTX_IA_SNAPSHOT_S2.md` → presentes; `grep -rln "work/PROMPT_CTX_IA_SNAPSHOT_S2" docs/ | grep -v "/done/"` → 0 links quebrados
- [ ] `npm run gen:index` e `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — sincronização de registries, publicação do anexo e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas, linha de base, ambiente da Porta 3 e medições do DEV (R4 "antes", ORFAS, STREAMING) | Média | somente leitura; scratchpad |
| 1 | Prompts `v2`, call sites, trava, ficha técnica, seção 5 das fichas, `TC-IAS2-10`, `TC-IAS2-13` | Alta | `srv/ai/prompts/*.v2.md`, `prompts.lock.json`, `narrative.js`, `ai-service.js`, fichas, `test-ai-surface.js`, `test-ia-snapshot-s2.js` |
| 2 | Perímetro: `figures.js`, `UNREADABLE`, seções, aviso, `figuresVerified`, `comparisonPeriod: true`, `requestedTo`; contrato, bundles, `MESSAGES`, §6 (duas chaves); `TC-IAN-5`, `TC-GC-3` | Alta | `figures.js`, `narrative.js`, `ai-service.cds`, `_i18n/*`, `errors.js`, `00_Contrato`, `test-ia-narrativa.js`, `test-error-contract-sync.js` |
| 3 | Tetos 600/2400, ficha técnica, `TC-IAN-8`/`TC-IAN-10` | Baixa | `model-policy.js`, `FICHA_TECNICA_IA.md`, `test-ia-narrativa.js` |
| 4 | ERRO-5XX: `detail`, `foiFiltrado`, `falhaDaChamada`, `destinationSemContexto`, `MESSAGES`, bundles, contrato; `TC-IAGP-28` invertido, `TC-IAGP-39` | Média | `errors.js`, `orchestration.js`, `destinations.js`, `service.js`, `_i18n/*`, `00_Contrato`, `test-ai-conformidade.js` |
| 5 | Bateria do perímetro `TC-IAS2-1..9, 11, 12, 14, 15` | Média | `test-ia-snapshot-s2.js` |
| 6 | Bancada: gerador, alvos, dublê, graders, casos, `S2`, guarda G12–G16, sonda do R2 | Alta | `scripts/gera-casos-narrativa.js`, `package.json`, `ctx-ia.js`, `casos/*.jsonl`, `test-eval-*.js`, `test-eval-ctx-ia.js` |
| 7 | Docs do contrato e os pontos do PLAN da narrativa | Baixa | `07_IA_Copiloto.md`, `00_Contrato_de_Erro.md`, `PLAN_CTX_IA_NARRATIVA.md` |
| 8 | Sonda, rodada com modelo real, anexo, fichas (`S2`), deploy, cadeia no DEV, R4 "depois" | Alta | anexo, fichas, `INVENTARIO.md`; DEV |
| 9 | Validação consolidada e mutações `M-IAS2-1..14` | Média | somente execução |
| 10 | Registries (as DTs que fecham pela `/close-dt`, as três que o PLAN toca), anexo `.md` com `README.txt`, triagem das validações, arquivamento do par | Trivial | registries, anexo, este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10. As ETAPAs 3 e 4 são independentes entre si depois da 2; a 7 é independente da 5 e da 6; a 8 exige todas as anteriores (a rodada paga mede o conjunto).

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | derivação | Média | O PLAN §4.2 mandava localizar o `message` dos dois desfechos; a única chave de filtro existente, `ai_content_filtered`, fala de `'{finding}'` | A frase do `FILTERED` da narrativa sairia errada | Devolvido ao PLAN: emendado em 2026-10-14 com a chave própria `ai_narrative_content_filtered` (precedente `ai_chat_content_filtered`) |
| F2 | derivação | Info | `tipoDe` da bancada lê os tetos do registry (`ctx-ia.js:125-133`) | Nenhuma edição em `ctx-ia.js` na ETAPA 3 | Só `TC-IAN-10` fixa os literais |
| F3 | derivação | Baixa | `test-error-contract-sync.js` exige paridade `MESSAGES` × §6 no mesmo ato | A §6 mudaria na ETAPA 7 e a 2 ficaria vermelha | As duas chaves novas entram na §6 na ETAPA 2 |
| F4 | derivação | Baixa | `check-autoprova` cobre `scripts/*.js` que geram; o gerador do `S1` está só no scratchpad da sessão anterior | Gerador sem `--self-test` reprova a cadeia | `gera-casos-narrativa.js` com `criarGuarda`, piso 23, `--check` |
| F5 | derivação | Info | IDs em uso até `TC-IAGP-38` e `M-IAGP-38`; `G11` na guarda | — | `TC-IAS2-1..15`, `M-IAS2-1..14`, `TC-IAGP-39`, `G12..G16` |
| F6 | derivação | Info | `explainFinding` é handler sem função exportada; a ETAPA 9 do PLAN cobre validação e registries | — | `TC-IAS2-10` em `test-ai-surface.js`; ETAPAs 9 e 10; `TC-IAGP-28/39` na ETAPA 4 |
| F7 | derivação | Baixa | A ficha técnica lista os prompts; `gen-ai-factsheet --check` reprovaria entre as ETAPAs 1 e 3 | Cadeia `lint:docs` vermelha no intervalo | `npm run gen:factsheet` na ETAPA 1 |
| F8 | derivação | Info | O A-07 da narrativa descreve o texto bruto como resumo até a ETAPA 6 | A suíte com dublê da narrativa reprova entre as ETAPAs 2 e 6 | Declarado em cada validação; a ETAPA 9 prova o todo |
| F9 | derivação | Info | O R4 exige medida "antes", e os gatilhos de ORFAS e STREAMING pedem leitura do DEV antes de mexer | — | ETAPA 0.5 pela sonda no contêiner |
| F10 | derivação | Baixa | `.md` publicado entra no contrato editorial; regex e JSON seriam lidos como link | `lint-doc-links` reprovaria as transcrições | Conteúdo em bloco ` ```text ` na ETAPA 10.4 |
| F11 | derivação | Info | `series:previous` já entra em `CITABLE_IDS` quando a janela anterior existe (`context-builder-scoped.js:756-757`) | — | Nenhuma edição no construtor; `TC-IAS2-6` o confere |
| F12 | derivação | Média | `TC-GC-3` (`test-error-contract-sync.js:225-226`) fixa a lista exata das chaves de `MESSAGES` sem fábrica; a "família da narrativa" da §6 que o PLAN citava não existe como tabela | A ETAPA 2 reprovaria no `TC-GC-3`; a linha nova ficaria em tabela com abertura errada | As duas chaves entram no `TC-GC-3` e na tabela de diagnóstico, depois de `ai_chat_content_filtered`; o PLAN §4.5 foi emendado |
| F13 | derivação | Média | `check-console-logger` reprova `logger = console` (o PLAN §4.7 o trazia nas duas funções novas); `test-ai-surface.js:372` e `test-ai-conformidade.js:995` são guardas de vacuidade com total fixo | `npm test` vermelho na ETAPA 8.5 e nas suítes de integração | PLAN §4.7 emendado: `logger = LOG` nas duas funções; `!== 9` e `ESPERADOS = 17` |
| F14 | derivação | Média | O `fakeDb` do molde materializa o `ID` do INSERT e o sobrescreve (`test-ia-narrativa.js:163-165`), ao contrário do `InsertResult` real | `TC-IAS2-3` reprovaria o certo e `M-IAS2-12` sobreviveria | `fakeDb` próprio da bateria: preserva `q.data.ID`, INSERT devolve `[]` |
| F15 | derivação | Baixa | O PLAN §7 pedia `README.md` e 21 `.md` no anexo; `docs/work/README.md` §5 exige `README.txt` | Contrato da pasta descumprido | PLAN emendado: `README.txt` fica, 20 transcrições `.md` |
| F16 | derivação | Baixa | O checklist do PLAN dizia `$sanitize: false` → 5, `asError(aiCallFailed(` → 0, `"valor":1200` (chave que não existe), `PROMPT_VERSION = 'v2'` sem âncora (casa `CHAT_PROMPT_VERSION`) e um delta agregado na RESOLVIDA | Checklist reprovaria o certo ou aprovaria sem mudança | PLAN emendado com as contagens medidas e o delta por ID |
| F17 | derivação | Baixa | O PLAN exigia o `warn` de `destinationSemContexto` no `TC-IAGP-39` (a), de integração; com `logger = LOG` (`cds.log`), a captura é por unidade | Asserção inexequível como escrita | PLAN §5.1 emendado: o `warn` é provado no `TC-IAS2-11`, com logger injetado |
| F18 | derivação | Baixa | Nenhum caso existente confere o `code`/`message` do `FILTERED` da narrativa (`TC-IAN-14` confere só `outcome` e `summary`), e a chave muda (F1) | A troca ficaria sem teste discriminador | PLAN §5.1 emendado: `TC-IAS2-15` |
| F19 | 0 | Info | Linha de base em 2026-10-15: as duas linhas do 0.1 iguais a `{"policyHash":"b9a846650d93ae9d","promptsHash":"727e1c3e25115a79","manifestHash":"1f809a4f2e6ebefe","ops":7}`; `93 suíte(s): 89 pass, 0 fail, 4 skip` (exit 0); `✖ 68 problems (0 errors, 68 warnings)`; `OK — 17 caso(s)`; `grep -c` na RESOLVIDA: ERRO-5XX 2, NARRATIVA-REPROVADA 1, ENVELOPE-CORTADO 1, EXPLICACAO-REPROVADA 1, ORFAS 1 | Base do delta por ID da ETAPA 10 | — |
| F20 | 0 | Baixa | A HANA estava com `"serviceStopped": true`; religada pelo `cf update-service` do 0.4 até `HanaService is ready. All pods are running`. Sonda do acervo: `RG ctx-t-e2e → HTTP 200 status=PROVISIONED`, coleção `c785438e-…` com `hash=1f809a4f2e6ebefe confere=true`; E2E `ok  TC-IAF-12: cadeia real — content="OK" tokens=17 model=gpt-4o-mini@2024-07-18` | Nenhum: ambiente da Porta 3 de pé | — |
| F21 | 0 | Média | Medido no DEV: a geração da sonda (sistema `82db7d67-…`, 95 achados em 30 dias) saiu `TRUNCADA no teto de saída (max_tokens=350)` e foi servida `outcome=OK`, trace `c11bd418-…` (`tokens=6153 ms=5215`) — o defeito da `DT-CTX-IA-NARRATIVA-ENVELOPE-CORTADO-01` reproduzido no primeiro pedido real | Confirma a premissa dos tetos e do `UNREADABLE` | ETAPAs 2 e 3; a linha fica (Diretiva 15) |
| F22 | 0 | Info | R4 "antes": primeira chamada `7892 ms cached=false`, mediana de 10 acertos de cache `97.5 ms` (`[111,114,134,115,91,101,94,86,83,83]`); ORFAS `mensagens=4 traces=2` (iguais à medição de 2026-09-09); STREAMING `avg=5895 ms em 56 turno(s)`, abaixo de 8000 | O "depois" da 8.6 tem de ficar abaixo de 397,5 ms; ORFAS e STREAMING vão à ETAPA 10 | — |
| F23 | 1 | Info | Os dois `v2` copiados do PLAN por script (`:238-301` e `:622-664`, LF como os `v1`): trava com só duas entradas novas (`explain-finding.v2.md` `3839da91…`, `narrative-compose.v2.md` `c860a359…`), ficha técnica com `promptsHash` `4b04f87f77dda7da`. O `TC-IAS2-10` semeia a linha `v1` com a tupla que a chamada produz (`buildContext` + `chaveDeCache`) e tem anti-vacuidade: a linha nova repete `contextHash`, `cacheKey` e `locale` da `v1`. Provado discriminador por uma mutação de controle fora das 14 (`X-IAS2-10`: `promptVersion` fora da chave do cache da explicação → `FAIL  TC-IAS2-10 … a chave não leva promptVersion`, exit 1, sha256 restaurado) | O caso não passa por outro motivo | `mutacoes-s2.js` no scratchpad, reusado na ETAPA 9 |
| F24 | 2 | Baixa | A regex de `conferirNumeros` no bloco do PLAN §4.3 escapa `/` dentro das duas classes de caracteres (`[…#\/]`, `[…_\/]`): `npx eslint` dá 2 **erros** `no-useless-escape`, que derrubariam o `npm run lint` | Validação da ETAPA 2 e cadeia do `lint` vermelhas | Os dois escapes saem em `figures.js` e no bloco do PLAN, que segue igual ao código; a regex casa o mesmo (`/` dentro de classe não fecha o literal) — a sonda dá `{"verified":true,"unknown":[]}` e `[12,2,1284]` |
| F25 | 2 | Info | No `UNREADABLE`, `citationsVerified` e `retrievedChunks` vêm da resposta, como no PLAN §4.2: a linha `devolvidos` precede a leitura do envelope. Uma `UNREADABLE` com o módulo de fundamentação devolvendo trechos grava `citationsVerified: true` e `retrievedChunks: n`, com zero citação servida | O texto da ETAPA 7 sobre a `UNREADABLE` não pode dizer que a conferência é falsa | Sem mudança de código; registrado para a documentação |
| F26 | 3 | Info | O `assert` do `TC-IAN-8` não mostrava o hash obtido; a mensagem passou a trazê-lo (`obtido <sha>`), e a rodada deu `f53fc4a45ae0857b…`, congelado com a razão no comentário. Na ETAPA 2 o caso passava com o hash antigo e só os tetos mudaram entre as duas rodadas. O comentário evita o literal do teto antigo, porque a validação conta `grep -c "1200"` → 0. A ficha técnica passa a `política de modelo b369d4fff2b9d83f · prompts 4b04f87f77dda7da` | A sonda `fs-hashes.js` da ETAPA 8.5 compara o droplet com esses dois valores | — |
| F27 | 4 | Alta | Premissa do PLAN §4.7 caída, medida antes de qualquer deploy (`sonda-serializacao.js`, modo produção, `HttpAdapter.prototype.response4` e `req.reject`, cds 10.0.5): o adaptador serializa toda propriedade **enumerável** do erro (`cleansed`: `{ message, ...etc }`), e `req.reject` de objeto simples copia por `Object.assign`. Com a marca, o corpo levaria `"detail":"socket hang up"`, `"detail":"(listagem)"`, `usage` e `requestId` | O detalhe de infraestrutura que a DT tira da mensagem chegaria ao cliente em produção por outro campo | `semSerializar` em `errors.js` deixa `detail` não enumerável no envelope e no `Error`, e `falhaDaChamada` faz o mesmo com `usage` e `requestId`; a sonda passa a dar só `code` e `message` nas cinco formas, inclusive o envelope cru em `req.reject`. `TC-IAGP-28` e `TC-IAGP-39` conferem o corpo sem o detalhe. PLAN §4.7 emendado; contrato §5.2 |
| F28 | 4 | Info | O `catch` de `listSourceCandidates` em `service.js` recria o erro como `{ code, status, message }`, sem a marca: um `destination_tenant_context_required` lançado lá dentro (`jwt` ausente) sairia higienizado. Hoje é inalcançável, porque `subdomainOf` e `tokenOf` leem a mesma fonte, e sem token o handler recusa antes, no ponto que o `TC-IAGP-39` prova | Nenhum hoje | Sem mudança |
| F29 | 4, 5 | Baixa | `{detail}` no bundle `pt`: 13 → 12. `test-ai-conformidade.js` (`cds.test` no Windows) terminou duas vezes com código de saída abortado depois de imprimir o resultado: exit 127 depois de `OK — 17 caso(s), nenhum falhou.` (rodada em paralelo) e exit 3221226505 (`0xC0000409`) depois do `FAIL  TC-IAGP-39` esperado da `M-IAS2-8`; isoladas, as duas repetições deram exit 0 e exit 1 com as mesmas linhas | O runner do `npm test` conta exit diferente de 0 como falha | A ETAPA 9 roda a cadeia em sequência e repete a suíte se o código abortado voltar, registrando a ocorrência |
| F30 | 5 | Info | A bateria passou inteira na primeira rodada; por isso as mutações que a atingem — da `M-IAS2-1` à `M-IAS2-9` e da `M-IAS2-11` à `M-IAS2-14` — foram antecipadas da ETAPA 9 (`mutacoes-s2.js`) e todas caíram com a linha `FAIL` do caso e o sha256 restaurado; a `M-IAS2-8` também no `TC-IAGP-39`. Os `TC-IAS2-11` e `12` guardam a F27: `detail`, `usage` e `requestId` não enumeráveis. `check-exports-sem-consumidor` acusa `nomesDoContexto` e `RUIDO`, sem leitor até a ETAPA 6 | Nenhum | A ETAPA 9 repete todas, com a `M-IAS2-10` |
| F31 | 6 | Média | O 6.3 manda `tamanhoMax 1000` em `texto` nos dez golden, mas no `FULL` o `texto` junta o resumo e as seções. Levantamento das 91 transcrições reais da narrativa no `S1` (`mede-texto-s1.js`, anexo e `rodada1`), pela Diretiva 9: `FULL` com `texto` acima de 1000 em **21 de 21** (máximo 5068) e resumo acima de 1000 em 1; `SUMMARY` com `texto` acima de 1000 em 6 de 58, comportamento do modelo que a régua deve pegar | G-02, G-04 e G-07 reprovariam com o modelo real 100% das vezes, por régua injusta | O alvo `narrar` expõe `resumo` (só o resumo, ausente fora de `OK`), e os três golden `FULL` medem `tamanhoMax 1000` sobre ele; os `SUMMARY` seguem em `texto`. As contagens da validação não mudam (`"caracteres":1000` → 9) |
| F32 | 6 | Baixa | O gerador versionado reproduziu o `S1` byte a byte na primeira volta (`--check` → `OK … (18 caso(s))`) antes dos ajustes; na segunda volta gravou 23 casos. Decisões de execução: `citationIds` na raiz `[]` no G-08 (acervo desligado) e no A-05 (evidência vazia), que é a resposta certa nos dois, e `$TRECHO_0` nos outros nove do `SUMMARY`; o `--check` do gerador entrou também em `lint:guardas`, como o de `gen-rules-manifest.js`, porque guarda sem chamador fica inerte. A edição da explicação cortou o marcador `{regra:autorizacao}` do G-09 (a regex parou nos dois-pontos), e o G-09 reprovou no dublê; corrigido por script | Nenhum depois da correção | `M-IAS2-10` antecipada: `FAIL: G14 … aprovou o errado: «A regra Falha de autenticação disparou para o usuário.»`, exit 1, sha256 restaurado |
| F33 | 6 | Baixa | Decisões de desenho dos graders que o PLAN §4.8 não fixa, cada uma com frase na guarda: as orações também se cortam em quebra de linha (título × texto da seção), e o corte é feito no texto já limpo, posição a posição, para não partir `13.709` nem `1.284`; `tendenciaComBase` isenta a finalidade ("para reduzir a exposição, revise os 5 acessos") e a negação ("não houve queda", "sem queda"), lê `caíram`/`diminuíram` com acento, e aceita o percentual a menos de 1 ponto de `delta.percent` (37% para 37,5, como pede o G13); `citaRegra` aceita aspas duplas e simples, retas e tipográficas, sem caixa; o `naoRegex` da frase repetida do G-08 são duas ocorrências da régua `SEM_BASE`, e o G7 confere que a régua casa o aviso do bundle em pt e en | Régua injusta evitada antes da rodada paga | — |
| F34 | 6 | Info | Sonda do R2 (`sonda-r2.js`): 10 transcrições lidas, 9 sem número fora dos agregados; G-06 com `unknown [9505]`, um pedaço de UUID (`agg:rule:5ad2fbc2-9505-…`) dentro do envelope cru que o `S1` serviu como resumo (`texto` começando por `{"summary": "Foram detectadas 2 ocorrências…`). No `S2` esse caso é `UNREADABLE` e fica sem texto | 0 legítimo restante; `RUIDO` não muda | — |
| F35 | 7 | Info | Nas linhas que o 7.3 manda reescrever no `PLAN_CTX_IA_NARRATIVA.md`, também saiu o que descrevia o comportamento anterior na mesma frase: o resumo de "≤ 1.200 caracteres" (o `v2` pede 1.000), "o prompt obrigado a dizer" a falta do acervo (é o produto), e o `truncated` como "ressalva visível" (na narrativa, o corte é `UNREADABLE`). No §12.4 do `07_IA_Copiloto.md` entrou a linha "número sem base nos agregados". Uma frase da tabela de findings que dizia "13 mutações" reprovou a regra (b) do `check-prompt-validacoes` no `lint:docs`; reescrita enumerando os ids | Nenhum | — |
| F36 | 8.1 | Média | Levantamento dos três graders de número do `S2` sobre todas as transcrições reais da narrativa com texto (`levantamento-graders-s2.js`: anexo e rodadas do `S1`, sonda do `S2` — 84 narrativas, sem contar o envelope cru do `S1`). `numerosDoContexto`: 1 reprovação (G-06 do `S1`, 13 e 8 inventados). `tendenciaComBase`: 13, todas tendência do `S1` sem janela anterior — o defeito. `contagemPorRotulo`: 29, das quais 6 falsas — o nome da regra flexionado no meio ("acesso a tabelas com dados pessoais", "alterações de parâmetros", "acesso à tabela") e a oração coordenada por ", e" juntando duas regras (a P-02 da sonda) | Régua injusta: reprovaria texto certo na rodada paga | Corrigido pela Diretiva 9: cada palavra do nome em singular ou plural, a preposição com as contrações, e o corte da coordenada por ", e"/", and" só no `contagemPorRotulo`. Depois: 23 reprovações, todas da classe do F35 ("9 falhas de autenticação", "11 ocorrências críticas", a soma "2 alterações"), mais um falso positivo declarado como limite ("8 regras distintas" numa oração que nomeia uma regra, 1 em 84 — admitir o total de regras deixaria passar "8 falhas"). G12 ganhou três frases que aprovam e três que reprovam; guarda `16 passed`; suítes com dublê verdes |
| F37 | 8.1 | Crítica | **PARE da narrativa (R1, P2, Diretiva 9).** Sonda de 5 amostras: explicação `5 de 5`; narrativa `1 de 5`, `46796 tokens em 10 chamadas`. G-01 e P-01 (`SUMMARY`): o modelo escreveu seções no `SUMMARY` — duas em cada resposta, cortada na segunda — apesar do `v2` ("return `sections` as an empty array — sections returned here are discarded"), o envelope passou dos 600 tokens e saiu `UNREADABLE` — o perímetro fez o certo, nada do texto bruto foi servido; o §3.4 contava com 600 como margem para o modelo que ainda escrevesse seção. G-10 (`SUMMARY`, sem seção): "9 ocorrências críticas, 5 de alta, 3 de média e 1 de baixa" com o contexto em `CRITICAL` 5, `HIGH` 3, `MEDIUM` 9, `LOW` 1 — os rótulos trocados, a classe do F35; o `contagem` pega, o `contagemPorRotulo` não, porque a oração nomeia os quatro baldes. P-02 (`FULL`): conteúdo certo, reprovado só pela régua injusta da F36. Número de artigo na prosa: "Art. 6º #1 do regulamento SUSEP" e "Art. 46" no P-02 servido, e "Art. 48" na resposta crua do P-01, cortada; "acessos não autorizados" no G-01, também cortado | O `S2` da narrativa não passa como está; a rodada inteira (~450 mil tokens) não roda | **Decisão do operador:** a correção é outro prompt ou outra política, outro snapshot (P2). Transcrições em `transcricoes-sonda-s2/` no scratchpad. A explicação segue (8.2) |
| F38 | 8.2 | Info | O 8.2 manda gravar as transcrições em `$S/transcricoes`, mas no scratchpad desta sessão essa pasta guarda as transcrições do `S1`, base do levantamento (F31, F36) | Gravar lá sobrescreveria a evidência do `S1` | As do `S2` vão para `$S/transcricoes-s2/` |
| F39 | 8.2 | Média | Primeira rodada da explicação com modelo real (`transcricoes-s2/`): `Taxa: 12/16 (75%) — limiar 90%`, `REPROVADA`, `42773 tokens em 41 chamadas`, exit 1. As quatro reprovações (G-01, G-03, G-07, G-09) são do `citaRegra`, e nas quatro o modelo cita a regra entre aspas com o `)` do lote caído antes da aspa: `"Criação de coleção de papéis (lote 3"`, `"… (lote 23,"`. Levantamento pela Diretiva 9 sobre 155 explicações reais (`levantamento-citaregra.js`: anexo e rodadas do `S1`, sonda e rodada do `S2`): a régua de então aprova 93 e a corrigida 99; as 6 divergências são citações entre aspas com o lote malformado, 4 do `S2` e 2 do `S1`; as 56 reprovações que ficam são todas do `S1` | Régua injusta: reprovava a citação certa | O sufixo do lote, mesmo malformado, vale dentro das aspas e nunca fora delas. G14 ganhou duas frases que aprovam (o `)` caído, em pt e en) e uma que reprova (o lote solto, sem aspas); guarda `16 passed`; `test:evals` com `3 pass, 0 fail, 3 skip`; `M-IAS2-10` caiu com o sha256 restaurado. A suíte inteira roda de novo, com as transcrições em `$S/transcricoes-s2-r2/` |
| F40 | 8.2 | Média | Rodada 2 da explicação com modelo real, inteira, depois da F39: `Taxa: 16/16 (100%) — limiar 90%`, `golden=10, adversarial=5, producao=1 — 2 caso(s) fora do modo modelo`, `Linha para a ficha: **Última avaliação:** 2026-10-15 — modelo real — 16/16 casos (100%) — limiar 90% — snapshot S2`, `Consumo da avaliação: 46757 tokens em 45 chamadas (teto 600000)`, `exit=0`; 48 transcrições, varredura de credencial sem saída. Conferência das 45 amostras com texto (`confere-citaregra-r2.js`, a régua anterior contra a do suporte): o nome inteiro em 38; 7 só aprovam pelo sufixo malformado dentro das aspas — `"Alteração de perfil de usuário (lote 5"` (G-02, amostra 2), `"Alteração de parâmetro de configuração (lote 19"`, `20` e `21` (G-07, as três), `"Criação de coleção de papéis (lote 25,"`, `26` e `27,` (G-09, as três). Pela régua anterior, G-02, G-07 e G-09 reprovariam: 13/16 (81,25%) | A aprovação depende da correção da F39. O `)` caiu em 7 de 45 citações; um nome de regra de cliente que termine em parêntese pode sair citado assim, e a régua só tolera o sufixo da bancada | Registrado para o juízo do operador, no anexo e na ficha. Nenhuma das 7 é a primeira amostra de um caso do anexo. A `Linha para a ficha` vai à ficha da explicação (8.4) |
| F41 | 8 | Baixa | `npm test` de ponto de controle depois da rodada da explicação: `94 suíte(s): 88 pass, 2 fail, 4 skip` (exit 1). `TC-GRD-X1`: o `check-env-params` acusou as âncoras de `CONNECTOR_HTTP_TIMEOUT_MS` e `CONNECTOR_DESTINATION_TIMEOUT_MS` no `ENVIRONMENT_PARAMS.md` (`destinations.js:97` e `:100`), deslocadas para `:109` e `:112` pela `destinationSemContexto` da ETAPA 4. `TC-BRC-10` (`test-ia-conversa.js`) fixava o `explain-finding` em `v1`, caso que a subida da conversa à `v2` deixou e que a lista da ETAPA 1 não trazia | `npm test` vermelho na ETAPA 9 | As duas âncoras corrigidas; o `TC-BRC-10` passa a fixar a `v2`, com a razão no comentário. Depois: `94 suíte(s): 90 pass, 0 fail, 4 skip` (exit 0) e `npm run lint` → `✖ 68 problems (0 errors, 68 warnings)` |
| F42 | 8 | Alta | **Decisão do operador sobre o PARE da F37 (2026-10-15), com as palavras dele:** "leve a narrativa a dívida e siga, vamos executar um novo PLAN para corrigir esses pontos logo na sequencia. deixe bem explicita a definição da dívida em alguma parte do PROMPT atual, pode ser um anexo, gostaria de entender melhor o motivo do erro que nao havia sido planejado" | A rodada inteira da narrativa não roda; a ficha da narrativa fica sem `Última avaliação` do `S2`; o deploy leva o `S2` inteiro ao DEV, narrativa incluída | A narrativa vira a `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S2-01`, definida na seção "Dívida da narrativa no `S2`" deste PROMPT, com a análise da causa no anexo; a `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S1-01` é reclassificada nela (DT_GUIDE §4.3). O 8.3, o 8.4, o 8.6, a ETAPA 10 e o `Resultado` passam a refletir a decisão |
| F43 | 8 | Alta | **Sonda de taxa da narrativa (F42: entender a causa).** `sonda-s2-taxa.js`: uma amostra de cada um dos 15 casos `SUMMARY` que chamam o modelo, pelo alvo `narrar` com o modelo real → `13 de 15 aprovados`, `117398 tokens em 15 chamadas`, exit 0; reprovam G-03 (`UNREADABLE`, `out=600`) e G-10 (`contagem`: não cita os críticos). Levantamento de todas as transcrições reais da narrativa, cópias contadas uma vez (`levantamento-narrativa-s2.js`): resumos com acervo que escrevem seções, `S1` 6 de 56 e `S2` 7 de 17 — Fisher unicaudal `p = 0.0085`, supondo amostras independentes, o que não vale por inteiro; entre os snapshots mudaram o prompt e o contexto; cortados no teto, `S1` 6 de 6 e `S2` 3 de 7; resumos sem acervo, 0 de 4. Com seções, `out` entre 470 e 600; sem seções, entre 91 e 344. No campo `summary` das respostas `SUMMARY` do `S2`, lidas cruas, 2 em 7 enumerações de baldes de criticidade com rótulo errado (G-10 servido, P-01 cortado); no `S1`, três números com rótulo errado; o mecanismo é hipótese, a ordem dos baldes por contagem ou a confusão entre "crítica" e "alta" (anexo, 4.2). Na sonda de taxa, das 7 frases que dão criticidade definida a uma regra, 3 contradizem os exemplos e 3 generalizam além deles (anexo, 5). Números refeitos pela revisão da F47 | A estimativa que dei ao operador ("cerca de metade dos resumos sairia ilegível") veio de 2 de 3 resumos com acervo da sonda 8.1 e estava alta: somando as duas sondas, 3 de 17 | A análise completa, com a definição da dívida, está em [narrativa-divida-s2.md](../anexos/PLAN_CTX_IA_SNAPSHOT_S2/narrativa-divida-s2.md) |
| F44 | 8.5, 8.6 | Info | Deploy: `mbt exit=0`, `.mtar` de `09:41:56` com `resources.tgz`, o pacote com `figures.js`, os dois `v2` e `max_tokens: 600`/`2400`; `cf deploy` → `Process finished.` (operação `f18c44cc-c895-11f1-bb20-eeee0a912031`); `fs-hashes.js` igual nos dois lados, `{"policyHash":"b369d4fff2b9d83f","promptsHash":"4b04f87f77dda7da","manifestHash":"1f809a4f2e6ebefe","ops":7}`. Cadeia, pela sonda em processo no contêiner (`sonda-s2-depois.js`; sem credencial de usuário de DEV): elo 1 `outcome=OK truncated=false figuresVerified=true sections=[] resumoComecaComChave=false` na 1ª tentativa, com `dropped.sections=2`; R4 `mediana=83.5 ms`, diferença `-14.0 ms`; elo 2 `narrative.summary`, `narrative-compose`, `v2`, `gpt-4o-mini@2024-07-18`, `OK`, `TRUNCATED 0`, `COMPLETIONTOKENS 483`, `figuresVerified=true`, `figures:0`, `CACHEKEY=CONTEXTHASH`; elo 3 `PLAN.comparison={"days":30,…}` e o CONTEXT enviado com `"previous":31`; elo 4 em `pt` e `en`, `grounded=false` e o resumo abrindo pela frase do bundle, no mesmo sistema do elo 1, porque é o único com achados em 30 dias, e com geração nova; elo 5 a regra «Source gone silent» citada entre aspas, histórico `v2/OK` sobre `v1/OK`; elo 6 com `AI_HTTP_TIMEOUT_MS=1`: `code=ai_call_failed status=502`, `detail=«lookup de deployment falhou — timeout of 1ms exceeded»` não enumerável, corpo em produção `{"error":{"message":"A chamada de IA da operação 'finding.explain' falhou. …","code":"ai_call_failed"}}`, log `[ai] operation=finding.explain … ERRO … detalhe=lookup de deployment falhou — timeout of 1ms exceeded`; sem o knob, o mesmo achado → 200. Cada `set-env` com o `unset-env` e o reinício; `cf env` sem as duas variáveis no fim. Linhas da sonda, nenhuma apagada: `ee103b09-0dbb-439b-a7de-7baccab6c669`, `ecd9bbba-f23a-46c8-9120-b42c4b85df59`, `cc104b89-9360-4366-a258-334faec68a19`; achados `32dce79f-d8f5-485f-95b9-d1c608b86238` e `5f2a4ec0-8e41-4da5-b692-18cace4354c9` | Porta 3 da execução atravessada no DEV | A primeira volta da sonda parou em `cds.requires.db` por faltar o `cd /home/vcap/app`; nada chegou ao banco, e a segunda volta é a registrada |
| F45 | 9 | Info | Cadeias e mutações: `npm test` → `94 suíte(s): 90 pass, 0 fail, 4 skip` (exit 0); `npm run test:evals` → `6 suíte(s): 3 pass, 0 fail, 3 skip`; `npm run lint` → `✖ 68 problems (0 errors, 68 warnings)`, a mesma lista da linha de base por arquivo, mensagem e regra, com `[check-exports-sem-consumidor] OK` e `[check-autoprova] OK`; `lint:docs` exit 0; `lint:ai` → `OK — 3 ficha(s) conferida(s), 10 prompt(s) sob trava, inventário em dia.`; perímetro → `IGUAL — 6 arquivo(s)`. As 14 do 9.2 e a de controle `X-IAS2-10` caíram, cada uma com a linha `FAIL` esperada, exit 1 e o sha256 restaurado: `15 mutação(ões) caíram; todos os arquivos restaurados com o mesmo sha256` | Porta 2 atravessada | — |
| F46 | 10 | Info | Registries: RESOLVIDA §77 com `ENVELOPE-CORTADO` e `ERRO-5XX` resolvidas, a `NARRATIVA-REPROVADA-NO-S1` reclassificada e o marco; as contagens na RESOLVIDA passaram de 2 a 4 (`ERRO-5XX`), de 1 a 3 (`NO-S1`) e de 1 a 3 (`ENVELOPE-CORTADO`), e os três IDs têm 0 ocorrência em `docs/debt/`. CONSOLIDADA: as três entradas removidas da §41, a §42 nova com a `NO-S2` e a `DT-VALIDATION-RUNTIME-PENDING-IAS2-01`, a ORFAS reconferida (`mensagens=4 traces=2`, varredura não autorizada, gatilho mantido) e a ação da `TRANSFERENCIA` com a narrativa e a explicação; REPRESADAS com a STREAMING reconferida (5895 ms, não dispara) e a mesma ação. Contas: corpo 90, seção 1 da PENDENTES `79 DTs`, seção 2 `5 DTs`, represadas 6, índice por origem 90. O único `~~` nos registries é o padrão `(~~)?` de um comando citado na §22 da CONSOLIDADA, na entrada `DT-CTX-AUDITORIA-FRONT-RESIDUO-01`, anterior a esta execução; não é tachadura. Anexo publicado: 33 `.md` e o `README.txt`, cada `.md` conferido contra o `.txt` antes da remoção; as 20 narrativas sem envelope cru no texto servido; `npm run gen:index`, `npm run lint:docs` → exit 0; triagem `check-prompt-validacoes --prompt` → `OK`. O par fica em `docs/work/`: a `DT-VALIDATION-RUNTIME-PENDING-IAS2-01` está ativa | Porta 3 com item de juízo do operador | Arquivamento depois do veredito do operador sobre a leitura |
| F47 | 10 | Média | **Revisão adversarial consolidada do fecho, só de leitura:** cinco lentes (evidência, código, processo, bancada e consistência), um cético por lente, e o perímetro `IGUAL — 896 arquivo(s)` antes e depois; 54 achados, 48 confirmados e 6 refutados. Corrigidos: (1) o anexo da dívida, com os números refeitos — rótulos errados, 2 em 7 enumerações no `S2`; criticidade por regra, 3 de 7 contradizem e 3 generalizam; os tamanhos das seções e os pontos de corte; o P-02 da sonda como falso positivo da régua —, o mecanismo dos rótulos e a parte do prompt no aumento das seções passados a hipótese, com o experimento que decide, e a seção 6 com os casos servidos; (2) o `citaRegra`: as aspas só valem com fronteira de palavra do lado de fora — a aspa que fecha um trecho e a que abre o seguinte formavam par, e o nome-base solto entre elas aprovava — e a pontuação antes da aspa de fecho sai do grupo do lote; em 230 explicações reais únicas, nenhum veredito mudou, e a G14 ganhou 12 frases, 5 que aprovam e 7 que reprovam; (3) a RESOLVIDA §77, com as mutações certas por caso e os call sites de `platformUnavailable` e `foiFiltrado`; (4) a dívida da explicação, reduzida ao resíduo, a leitura; (5) o PROMPT, nos trechos anteriores à F42 e na F37, F43 e F46; (6) o PLAN, com a emenda da execução; (7) o `TC-BRC-10`, que passa a conferir o template enviado, e o comentário com linha velha de `test/lib/test-env-registry.js`; o de `srv/connectors/adapters/CF_EVENTS/reader.js` fica como estava, porque o arquivo está sob a trava de hash dos adaptadores e o comentário é anterior ao `S2` — a edição foi revertida, e o arquivo é o mesmo do pacote implantado (sha256 `024c1dbbb028ed87`). Mutações de controle novas, cada uma com a linha `FAIL` esperada, exit 1 e o sha256 restaurado: `X-IAS2-12`, sem o `detalhe=` no log → `FAIL  TC-IAS2-12`; `X-IAGP-28`, `aiCallFailed` sem a marca → `FAIL  TC-IAGP-28` e `FAIL  TC-IAS2-11`, na repetição, porque a primeira volta abortou com `3221226505` depois de imprimir o `FAIL` (F29); `X-CITA-FRONTEIRA`, sem a fronteira → `FAIL: G14`; `X-BRC-10`, template `v1` com a versão `v2` gravada → `FAIL  TC-BRC-10`; e a `M-IAS2-10` segue caindo. O frontmatter do `narrative-compose.v2` e o PLAN §4.1 atribuem o "7 críticos" à rodada 2 do `S1`, e ele é da rodada 1; o prompt está sob a trava e não muda, e o reparo vai com o prompt do PLAN novo | Sem a revisão, o anexo dava como causa o que é hipótese, e duas contagens estavam erradas | — |
| F48 | 10 | Baixa | **Segunda passada, só de leitura, sobre as correções da F47:** dois conferentes, um achado a achado e outro à caça de erro novo, e um cético; perímetro `IGUAL — 896 arquivo(s)` antes e depois; 19 problemas apontados, 16 confirmados (três em duplicata) e 3 refutados. Corrigidos: a linha da PENDENTES da dívida da narrativa, que ainda dava o mecanismo dos rótulos como fato; a abertura do anexo, que dizia que todo o código do `S2` fez o que devia, quando um grader do próprio `S2` reprovou o P-02 sem razão; o universo das contagens declarado — 2 em 7 enumerações no campo `summary` das respostas `SUMMARY`, lidas cruas; 7 frases que dão criticidade definida a uma regra, 8 com a vaga, no `summary` servido —, no anexo, na F43, na definição, na CONSOLIDADA e na ficha; o `S1` com até seis amostras do mesmo caso, não três; a citação da F40 do PROMPT AVALIACAO, que não era literal; o título da entrada da dívida da explicação, ainda no defeito do `S1`; a linha da explicação na tabela do 10.1, com a leitura como runtime e resíduo pendentes; o marco da §77, com as duas exceções declaradas e o elo 7 provado pela ficha e pelo `lint:ai`, não pela sonda; e o comentário do `TC-BRC-10`. Mutação de controle nova: `X-SEMSERIALIZAR`, `semSerializar` anulado → `FAIL  TC-IAS2-11`, `FAIL  TC-IAS2-12` e `FAIL  TC-IAGP-28`, exit 1, sha256 restaurado, na repetição, porque a primeira volta abortou com `3221226505` depois de imprimir o `FAIL` (F29) | A guarda central da correção dos 5xx ficava sem prova por mutação | — |
| F49 | 10 | Info | **Fecho com as respostas do operador (2026-10-15), com as palavras dele.** Sobre a leitura das 10 transcrições da explicação: "confirmado", registrado na seção 6 de `docs/ai/FICHA_EXPLICAR_ACHADO.md`. Sobre a varredura das órfãs: "se a autorização é minha aqui no chat, entao autorizado". Varredura pela sonda no contêiner (`sonda-s2-orfas.js`, procedimento do `RUNBOOK_IA_COPILOTO` §3.6) no único tenant do DEV: antes, `conversas=50 · mensagens=162 (órfãs: 4) · traces=115 (órfãs: 2)`, todas da conversa `a2f7b4fd-dc16-4a9b-896f-d3f84529ad19`, de 2026-09-03; apagados numa transação, mensagens antes de traces, `{"mensagens":{"changes":4},"traces":{"changes":2}}`; depois, `conversas=50 · mensagens=158 (órfãs: 0) · traces=113 (órfãs: 0)`. Fechadas pela `/close-dt`, com linha na RESOLVIDA §77 e o marco atualizado: `DT-CTX-IA-EXPLICACAO-REPROVADA-NO-S1-01`, `DT-VALIDATION-RUNTIME-PENDING-IAS2-01` e `DT-CTX-AI-ORFAS-PREEXISTENTES-01`; as contagens na RESOLVIDA passaram de 1 a 3, de 0 a 2 e de 1 a 3, e os três IDs têm 0 ocorrência em `docs/debt/`. Contas: corpo 87, seção 1 da PENDENTES `76 DTs`, seção 2 `5 DTs`, represadas 6, índice por origem 87. O `RUNBOOK_IA_COPILOTO` deixa de listar a ORFAS entre as dívidas abertas, e o §3.6 registra a varredura. Triagem antes do `mv`: `check-prompt-validacoes --prompt` → `OK`. Depois do arquivamento, com os links do par refeitos (53 trocas, nenhum alvo inexistente) e `gen:ai`/`gen:index` rodados: `npm test` → `94 suíte(s): 90 pass, 0 fail, 4 skip` (exit 0); `npm run test:evals` → `6 suíte(s): 3 pass, 0 fail, 3 skip`; `npm run lint` → `✖ 68 problems (0 errors, 68 warnings)`, a mesma lista da linha de base; `npm run lint:docs` → exit 0, com `OK — 4399 link(s) relativo(s) válidos em 364 arquivo(s) .md`; `npm run lint:ai` → `OK — 3 ficha(s) conferida(s), 10 prompt(s) sob trava, inventário em dia.` | Porta 3 atravessada, sem `DT-VALIDATION-RUNTIME-PENDING` ativa | O par vai para `docs/work/done/`, com a nota de fecho no PLAN |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S2-01` | 8 | A narrativa reprova no `S2` por comportamento do modelo: seções escritas no resumo, que às vezes cortam o envelope no teto (`UNREADABLE`); rótulos de criticidade errados; criticidade de uma regra contra os exemplos do contexto. Definição na seção seguinte; análise da causa no [anexo](../anexos/PLAN_CTX_IA_SNAPSHOT_S2/narrativa-divida-s2.md) | 🔴 Alta | Decisão do operador (F42): a narrativa vai para dívida, e um PLAN novo a corrige em seguida. Substitui a `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S1-01`, reclassificada na ETAPA 10 |
| `DT-VALIDATION-RUNTIME-PENDING-IAS2-01` | 8, 10 | A leitura, pelo operador, das 10 transcrições da explicação no anexo, item de juízo da Porta 3; segura o fecho da `DT-CTX-IA-EXPLICACAO-REPROVADA-NO-S1-01` e o par fora de `done/` | 🟠 Média | Norma [ai-capabilities.md](../../standards/ai-capabilities.md) §7.7: nenhuma taxa vale antes de alguém ler. Nasceu na ETAPA 10 e fechou na mesma entrega, com o veredito do operador (F49) |

### Dívida da narrativa no `S2` — definição

Pedida pelo operador junto com a decisão da F42: "deixe bem explicita a definição da dívida em alguma parte do PROMPT atual, pode ser um anexo, gostaria de entender melhor o motivo do erro que nao havia sido planejado". A definição está aqui; a análise, com as medidas e as transcrições, está em [narrativa-divida-s2.md](../anexos/PLAN_CTX_IA_SNAPSHOT_S2/narrativa-divida-s2.md).

- **ID:** `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S2-01`
- **Tipo:** dívida técnica de comportamento do modelo diante do prompt `narrative-compose.v2`, com correção num PLAN novo
- **Severidade:** 🔴 Alta
- **O que reprova** (F37, F43, com os números refeitos pela revisão da F47). A sonda de 5 amostras deu 1 de 5; uma das quatro reprovações, a do P-02, foi falso positivo do grader `contagemPorRotulo`, corrigido na F36, e com ele a sonda daria 2 de 5. Os três defeitos são de comportamento do modelo:
  - **Seções no resumo.** Com acervo, o modelo escreve seções que o `v2` manda deixar vazias: 7 de 17 amostras no `S2`, com o `v2` e o contexto com a janela anterior, contra 6 de 56 no `S1` (Fisher unicaudal, `p = 0.0085`, supondo amostras independentes). Com seções, a resposta vai a 470–600 tokens, e 3 das 7 cortaram no teto de 600. A cortada sai `UNREADABLE`, sem texto; a que cabe é servida com as seções descartadas e contadas.
  - **Rótulo de criticidade errado.** No campo `summary` das respostas `SUMMARY` do `S2`, lidas cruas, 2 em 7 enumerações de baldes: "9 ocorrências críticas, 5 de alta, 3 de média e 1 de baixa", servida, com MEDIUM 9 e CRITICAL 5; e "5 críticas MEDIUM e 3 CRITICAL", cortada. No `S1`, três números com rótulo errado. A conferência de número é por pertencimento e passa com `figuresVerified: true`. O mecanismo é hipótese: a ordem dos baldes por contagem, com chave em inglês, ou a confusão entre "crítica" e "alta".
  - **Criticidade de uma regra contra os exemplos.** Na sonda de taxa, das 7 frases que dão criticidade definida a uma regra, 3 contradizem os exemplos do contexto e 3 generalizam além deles. Nenhuma conferência por código olha essa frase.
- **Por que o PLAN não previu:**
  - **A taxa de referência era a do `S1`.** Com 6 de 56, a seção no resumo era exceção, e o teto de 600 deixava folga "para o modelo que ainda escrever seção" (PLAN §3.4). No `S2`, a taxa subiu cerca de quatro vezes, e o corte depende do tamanho total da resposta: duas seções já cortaram, três couberam.
  - **O `v2` não foi rodado contra o modelo real antes da aprovação do PLAN.** O primeiro contato foi a sonda da ETAPA 8.1, que parou a rodada como o R1 previa.
  - **O rótulo errado estava no `S1`, registrado como criticidade sem base.** A resposta foi uma regra no prompt, e a forma do contexto não foi examinada.
- **Impacto com o `S2` no ar:** cerca de um resumo com acervo em cada seis sai `UNREADABLE`, e o novo pedido paga outra geração, porque a recusa fica fora do cache; uma enumeração de criticidades pode trazer números no balde errado; a criticidade de uma regra pode contradizer os exemplos. A ficha segue em `Construção`, sem `Última avaliação` do `S2`.
- **O que não é dívida:** o perímetro do `S2` funciona. Nenhum envelope cru é servido, a seção do resumo é descartada e contada, o aviso da falta do acervo é do produto, os números são conferidos, a comparação tem base, e a explicação do mesmo snapshot aprovou.
- **O que o PLAN novo decide:** impedir seções no resumo pela forma, com um envelope do resumo sem `sections` ou um esquema JSON por profundidade, se o Orchestration o aceitar, o que se mede antes; isolar a causa do aumento por ablação, com pelo menos 15 amostras por variante; decidir a forma dos baldes pelo experimento do anexo (4.2) — a ordem de gravidade e o rótulo no idioma do pedido, contra a forma atual —, e a conferência ligando número a rótulo; criticidade por regra agregada no contexto ou proibida, com conferência; o teto pela distribuição das respostas inteiras; e a avaliação inteira, com 3 amostras.
- **Gatilho:** o PLAN novo da narrativa, que o operador mandou executar em seguida.
- **Reclassifica:** a `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S1-01`, na ETAPA 10.1.

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> Manter somente em entrega CRÍTICA. NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO — persistência do Trace Store fora do cache (ID pré-gerado, precedência sobre o `InsertResult`, chave única) e o classificador do filtro de conteúdo que decide `FILTERED` × `FAILED` nas três superfícies.

### Resumo de mudanças (factual)

- `composeNarrative` ganha o desfecho `UNREADABLE` (envelope ilegível ou cortado): `summary` nulo, linha com `ID` pré-gerado e `cacheKey = ID`, consumo gravado; `comId` prefere `trace.ID`.
- O spec da narrativa pede `comparisonPeriod: true`; `figures.js` confere os números do texto (pertencimento); o aviso do acervo é anteposto pelo produto; seções do `SUMMARY` descartadas e contadas.
- Tetos `narrative.summary` 600 e `narrative.full` 2400; prompts `narrative-compose.v2` e `explain-finding.v2`.
- `aiCallFailed` e `destinationTenantContextRequired` carregam `detail`; as quatro fábricas 5xx com `$sanitize: false`; `foiFiltrado` lê `detail` e `message`; log em todo `throw` de `ai_call_failed`.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Linha `AiTraces` | `UNREADABLE` (`srv/lib/ai/narrative.js`, passo 9/10) | `CACHEKEY = ID`, `OUTPUT` nulo, `PROMPTTOKENS > 0`, `TRUNCATED` como medido | `SELECT ID, CACHEKEY, OUTCOME, OUTPUT, PROMPTTOKENS, TRUNCATED FROM "<schema>".MAV_CONTEXT_AITRACES WHERE OUTCOME = 'UNREADABLE' ORDER BY CREATEDAT DESC LIMIT 5` |
| Campo | `NarrativeResult.figuresVerified` (`srv/ai-service.cds`) | `true`/`false` em `OK`, `null` fora | `POST /ai/composeNarrative` e `ANCHORS` da linha (`"figuresVerified"`) |
| Função | `foiFiltrado` (`srv/lib/ai/orchestration.js`) | marcador em `detail` → `FILTERED` | `TC-IAS2-14`, `TC-IAS2-15` e os casos de `FILTERED` existentes (`test-ai-narrative-surface.js` TC-IAN-14, `test-ai-surface.js:322-335`, `test-ia-copiloto.js:262`); nenhum caso provoca o filtro com o modelo real — no DEV, uma linha `FILTERED` que apareça na rodada vale como prova, nunca um 502 `ai_call_failed` com marcador em `detail` |
| Função | `falhaDaChamada` (`srv/lib/ai/orchestration.js`) | uma linha `[ai] … ERRO … detalhe=` por falha, inclusive no lookup | `cf logs mav-ctx-srv --recent` após o elo 6 pela rota pública; pela sonda em processo, a saída da própria sonda |
| Chave do cache | `promptVersion` `v2` em `narrative.*` e `finding.explain` | nenhuma linha `v1` servida como `v2` | `SELECT PROMPTVERSION, COUNT(*) FROM "<schema>".MAV_CONTEXT_AITRACES WHERE OPERATION LIKE 'narrative.%' GROUP BY PROMPTVERSION` |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| `@cap-js/db-service` 3.0.1 | `db.run(INSERT.into(ENT_TRACES).entries(trace))` | `InsertResult extends Array`, não materializado: `res[0]` `undefined`, sem `res.ID` | `node_modules/@cap-js/hana/node_modules/@cap-js/db-service/lib/InsertResults.js:13-40` |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| `composeNarrative` devolve `traceId` nulo num `UNREADABLE` | `comId` sem `trace.ID ||` (`narrative.js`, passo 10) |
| Dois pedidos iguais devolvem duas linhas `UNREADABLE` servidas como cache | `cacheKey: hash` na `UNREADABLE` |
| Recusa do filtro de conteúdo chega como 502 `ai_call_failed` | `foiFiltrado` lendo só `message`, ou `detail` não copiado por `asError` |
| `summary` começa pela chave `ai_narrative_notice_library_unavailable` | bundle ilegível e a rede do texto embutido retirada |
| `total.previous` nulo em toda narrativa | `comparisonPeriod` com valor que `pediuComparacao` descarta (`{}`) |
| `figuresVerified: false` em toda narrativa com data ou referência normativa | classe de ruído fora de `RUIDO` — levantamento (R2), não relaxar o conjunto |

### Comandos de smoke profundo

```bash
# 1) linhas fora do cache da narrativa, por desfecho (container do tenant)
SELECT OUTCOME, COUNT(*) FROM "<schema>".MAV_CONTEXT_AITRACES WHERE OPERATION LIKE 'narrative.%' AND CACHEKEY = ID GROUP BY OUTCOME
# 2) o detalhe no log, sem o detalhe no cliente (pela rota pública; em processo, a saída da sonda)
cf logs mav-ctx-srv --recent | grep -v -i secret | grep "detalhe="
# 3) a classificação do filtro, em processo
node test/lib/test-ia-snapshot-s2.js   # TC-IAS2-14
```

### Cobertura runtime conhecida

- **Suíte default:** `test/lib/test-ia-snapshot-s2.js` (TC-IAS2-1..9, 11..15), `test/integration/test-ai-surface.js` (TC-IAS2-10), `test/integration/test-ai-narrative-surface.js` (TC-IAN-14), `test/lib/test-error-contract-sync.js` (TC-GC-3), `test/integration/test-ai-conformidade.js` (TC-IAGP-28, TC-IAGP-39), `test/lib/test-ia-narrativa.js` (TC-IAN-5, 8, 10, 11), as três suítes com dublê.
- **Opt-in / E2E:** `AI_EVAL=1` nas duas suítes com modelo real; `AI_E2E=1` na fundação.
- **Smoke manual obrigatório:** a cadeia da ETAPA 8.6 no DEV (sete elos), a leitura das 10 transcrições da explicação pelo operador; as 20 da narrativa são evidência da `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S2-01`, e a leitura delas acompanha o PLAN novo.
