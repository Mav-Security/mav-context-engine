# PROMPT — E2: política efetiva, supressão por atributos e simulação em dois contextos (MOTOR_POLITICAS_E_SIMULACAO)

**Ref:** [PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md](PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); master [PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md](../PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md) §3.1, §3.5.1, §4.2, §5.1 (TC-MRA-06..10, 17..19) e §9.4; implementação de referência: `srv/lib/matrices.js` (`BINDING_FIELDS` `:28`, `frozenConnectorType` `:57-64`, `buildSnapshot` `:75-110`, `effective*` `:134-149`, exports `:151-160`), `srv/lib/rule-definition.js` (`buildDefinition` `:73-103`), `srv/lib/classifier.js` (`loadEligibleMatrices` `:343-548`, livro de cooldown `:774-784`, laço `:852-854`, decisão `:1049-1052`, arme `:1085-1098`), `srv/lib/retention.js` (`RETENTION_OWNED` `:99`, `RETENTION_EXEMPT` `:276-291`, `purgeEntity` `:466-476`, executor `:609-624`), `srv/lib/aggregate-matcher.js` (`chaveDoGrupo` `:103-107`), `srv/service.js` (`before CREATE/UPDATE Rules` `:905-948`, `UpsertSimpleRule` `:1032-1081`, `dryRunRule` `:1256-1406`, `copyRule` `:1836-1868`, `before MatrixRules` `:2223-2253`, `restoreBindings` `:2327-2360`, `copyMatrix` `:2483-2521`), `srv/service.cds` (`UpsertSimpleRule` `:238-255`, `dryRunRule` `:279-295`, tipos `:549-640`), `srv/lib/content-packs.js` (`assertValid` `:147-249`, `CONTENT_FIELDS` `:263`, `contentOf` `:354-369`), `srv/lib/pack-sync.js` (`publishMatrixVersion` `:146-182`, sync `:461-471`, install `:491-511`), `srv/lib/errors.js` (`MESSAGES` `:57-84`, `msg` `:240`, construtores `:360-392`, exports `:921`); suítes-molde `test/integration/test-classifier.js` (fixtures `:81-184`), `test/integration/test-rule-contrato-service.js` (`cds.test`, `srv.tx`, `rejects` `:1-88`), `test/lib/test-retention.js` (`rodar` `:87-91`), `test/lib/test-matrices.js` (fixture `:40-57`); sonda-molde `scripts/probe-contrato-runtime.js`; contratos: `docs/api/01_Motor_de_Regras.md`, `docs/api/03_Classificacao_e_Notificacao.md` §2, `docs/api/00_Contrato_de_Erro.md` §6.
**Pré-requisito:** E1 arquivada em `docs/work/done/` (2026-09-16) e master Planejado; PLAN E2 promovido a Planejado (2026-09-16). A ETAPA 0.1 confere.
**Resultado:** regra com `suppressionKeyFields = ["actorId"]` numa matriz ativa: quatro eventos `A, B, A, B` na janela produzem `Findings` `NEW, NEW, SUPPRESSED, SUPPRESSED`, duas linhas em `SuppressionStates` e nenhuma em `CooldownStates` para a regra; regra sem chave continua exatamente como hoje (uma linha em `CooldownStates`, snapshot com o mesmo hash); a varredura de retenção remove só as linhas vencidas de `SuppressionStates` e a passada seguinte remove 0; `POST /main/dryRunRule` com `sampleEvents` responde sem ler `Events`, com `context.kind = "sample"`, `notified`, `suppressed` e `policy`; `POST /main/dryRunMatrix` numa matriz publicada e inativa responde por regra `matched`/`notified`/`suppressed` e a política com origem, sem alterar nenhuma contagem de `SuppressionStates`, `CooldownStates`, `Findings` ou `AggregateStates`; matriz sem publicação responde 409 `matrix_not_published`; `classifyPending` e `dryRunMatrix` devolvem os mesmos números por regra sobre a mesma fixture.

**Categoria de criticidade:** CRÍTICO — persistência transacional nova (`SuppressionStates`), caminho do worker (classificador e retenção) e contrato entre serviços (política efetiva servida). A seção `ATALHO DE VALIDAÇÃO PROFUNDA` está preenchida ao final.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; referências estruturais: afinidade congelada na definição `srv/lib/matrices.js:57-64` + `srv/lib/rule-definition.js:85-88`, chave condicional no snapshot `srv/lib/matrices.js:96-104`, `UPSERT` de estado de supressão `srv/lib/classifier.js:1092-1097`, spec de retenção `srv/lib/retention.js:117-120`, helper de validação com `req.reject` (`validarDefinicao`, E1), handler de action `srv/service.js:1256`, chamada de lib com `cds.tx(req)` `srv/service.js:2295`, suíte `cds.test` `test/integration/test-rule-contrato-service.js:1-88`, fixtures de classificação `test/integration/test-classifier.js:81-184`, sonda in-process no droplet `scripts/probe-contrato-runtime.js`.
2. **Zero breaking changes** — `CooldownStates` não muda de PK, de conteúdo nem de leitor; regra sem `suppressionKeyFields` e vínculo sem override produzem o **mesmo** snapshot (byte a byte) e o mesmo comportamento; `DryRunResult` só ganha campos; `dryRunRule` sem `sampleEvents` responde como hoje mais os campos novos; nenhum snapshot publicado muda de bytes (TC-DSL-12 e TC-POL-5/7 continuam verdes); `BINDING_FIELDS` permanece a lista de quatro.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em 2026-09-16; `srv/service.js` e `srv/service.cds` evoluem por outras entregas.
4. **Validação de premissas externas** — Toda entidade CDS, módulo, função, constante, chave de erro, bundle e âncora `arquivo:linha` citada é verificada na ETAPA 0 antes da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — Nenhuma fora do padrão já provado: `UPSERT` por PK composta é o de `CooldownStates` (`classifier.js:1092`); lib chamada de handler com `cds.tx(req)` é o de `publishVia` (`service.js:2295`); `many String(60)` em `type` segue `RuleDefinitionDescription.referencedFields` (`service.cds:625`); `@assert.unique` **não** é usado (a tupla é a própria PK).
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa NOVO controla fluxo nesta entrega. `db.run(UPSERT…)` é usado sem ler o retorno (como em `:1092`); `db.run(DELETE…)` no `bulk` já passa por `affectedRows` (`retention.js:475`); `req.reject` lança no CAP 10 (`service.js:875-876`).
8. **Duas tabelas, uma política** — quem decide em qual tabela armar é `effectiveSuppressionKeyFields(entry)`: lista vazia ⇒ `CooldownStates`, senão `SuppressionStates` com `attributeHashOf`. Nenhum outro lugar do código escolhe tabela; nenhum caminho fora de `classifyPending` grava nas duas.
9. **Hash nunca carrega valor** — `attributeHashOf` é `chaveDoGrupo`; nenhuma coluna, log ou resposta recebe os valores dos atributos da chave. TC-POL-1 afirma 64 hex; a sonda confere a coluna.
10. **`[]` é valor** — override `'[]'` grava `'[]'` (nunca `null`), o snapshot emite `suppressionKeyFieldsOverride: []`, e a política efetiva lê "sem atributos" (chave legada). `null` herda. TC-POL-4/12/24 discriminam.
11. **Simulação não grava** — `dryRunRule` e `dryRunMatrix` nunca tocam `SuppressionStates`, `CooldownStates`, `AggregateStates`, `AggregateContributions` ou `Findings`; o livro é `new SuppressionLedger()` por chamada. TC-POL-21 mede as quatro contagens antes/depois; M-POL-9 discrimina.
12. **Elegibilidade única** — `dryRunMatrix` chama `loadEligibleMatrices(cds.tx(req), cds, sourceId, LOG, source.connectorType, stats, { matrixId })`; não existe SELECT próprio de `MatrixVersions`, `MatrixRules` ou `MatrixSources` no handler. M-POL-8 discrimina (ler vínculo vivo em vez do snapshot).
13. **`matchesOf` no laço quente** — a troca em `classifier.js:853-854` é de DUAS linhas: o `for` passa a iterar `matchesOf(matrix.entries, matrix.firstMatchWins, normalized)` e a linha `if (!entry.predicate.test(normalized)) continue;` some. Os `if (matrix.firstMatchWins) break;` existentes **ficam**.
14. **Token só em código** — nos arquivos de produção desta entrega, os comentários não repetem os tokens que as validações contam (`sampleEvents`, `opts.matrixId`, `suppressionKeyFieldsOverride`, `DRY_RUN_SAMPLE_SIZE`, `cooldownKey`, `cooldownUntil`): a prosa descreve, o código carrega o nome (PROMPT_GUIDE §6.7).
15. **Corte "agora" sem folga** — `unit: 'expiry'` produz `cutoffIso = iso(now)`; nenhuma constante de folga nasce. M-POL-7 discrimina.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → 10); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada** — validação runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador. Ambiente genuinamente indisponível (sem login/credencial/dados) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador — nunca "smoke pendente — checks listados"; o par não é arquivado com ela aberta.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

A supressão conhece só a regra (`CooldownStates`, chave `(regra, fonte, matriz)`), a política efetiva é resolvida numa sede que só o classificador lê, e a simulação tem um contexto só. O PLAN §1.1 traz o estado medido, o §3 as decisões (tabela própria com PK composta e `UPSERT`; limpeza pela retenção diária com `unit: 'expiry'` e `bulk`; política com origem numa projeção única; dois contextos de simulação sobre as sedes do motor; metadados do SENTINEL sem coluna) e o §4 o código. As ETAPAs abaixo seguem a ordem do PLAN §8. A entrega tem DDL: a cadeia de observação roda **depois** do deploy no DEV (ETAPA 8).

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura, mais dois scripts descartáveis no scratchpad.

PLAN e PROMPT redigidos em 2026-09-16. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Portões de processo

- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md` → contém `Planejado`. Se contém `Planejamento`: **ABORTAR**.
- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md` → contém `Planejado`; `ls docs/work/done/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md docs/work/done/PROMPT_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md` → os dois presentes (E1 arquivada).
- [ ] `ls docs/work/PROMPT_CTX_MOTOR_POLITICAS_E_SIMULACAO.md docs/work/PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md` → os dois presentes; `ls docs/work/done/PROMPT_CTX_MOTOR_POLITICAS_E_SIMULACAO.md` → não existe.
- [ ] Pré-requisito integrado: `git log --oneline -1 -- srv/lib/rule-evaluator.js srv/service.js` e `git diff HEAD --stat -- srv/lib/rule-evaluator.js srv/lib/rule-describe.js srv/service.js srv/service.cds` → anotar. Se os arquivos da E1 (`validarDefinicao`, `explain`) aparecem como `00000000 (Not Committed Yet)` em `git blame -L1282,1282 srv/service.js`: prosseguir com warning `F0-git` e registrar `DT-GIT-PREREQ-MOTOR-E1` (Alta) na tabela de findings — o PROMPT edita os mesmos blocos e o operador integra os dois na mesma janela.

### 0.2 Ancoragem no alvo — cada recurso citado

- [ ] Schema: `grep -n "^entity Rules" db/schema.cds` → :241; `grep -n "cooldownMinutes    : Integer not null default 60" db/schema.cds` → :265; `grep -n "^entity MatrixRules" db/schema.cds` → :363; `grep -n "cooldownMinutesOverride : Integer" db/schema.cds` → :370; `grep -n "^entity CooldownStates" db/schema.cds` → :610; `grep -n "a ÚNICA supressão automática" db/schema.cds` → :606; `grep -n "^entity AggregateStates" db/schema.cds` → :644.
- [ ] Símbolos novos ausentes: `grep -c "suppressionKeyFields" db/schema.cds` → **0**; `grep -c "SuppressionStates" db/schema.cds` → **0**; `ls srv/lib/suppression.js` → não existe; `grep -c "matchesOf" srv/lib/matrices.js` → **0**; `grep -c "effectivePolicy" srv/lib/matrices.js` → **0**; `grep -c "OPTIONAL_BINDING_FIELDS" srv/lib/matrices.js` → **0**; `grep -c "unit: 'expiry'" srv/lib/retention.js` → **0**; `grep -c "SuppressionStates" srv/lib/retention.js` → **0**; `grep -c "dryRunMatrix" srv/service.cds` → **0**; `grep -c "sampleEvents" srv/service.cds` → **0**; `grep -c "rule_suppression_key_invalid" srv/lib/errors.js` → **0**; `grep -c "matrix_not_published" srv/lib/errors.js` → **0**; `grep -c "dry_run_sample_invalid" srv/lib/errors.js` → **0**; `grep -rc "TC-POL-" test/` → todos 0.
- [ ] `matrices.js`: `grep -n "^const BINDING_FIELDS" srv/lib/matrices.js` → :28; `grep -n "^function frozenConnectorType" srv/lib/matrices.js` → :57; `grep -n "^function buildSnapshot" srv/lib/matrices.js` → :75; `grep -n "for (const f of BINDING_FIELDS) entry\[f\] = b\[f\] ?? null;" srv/lib/matrices.js` → :106; `grep -n "^function effectiveCooldownMinutes" srv/lib/matrices.js` → :146; `grep -n "^module.exports" srv/lib/matrices.js` → :151.
- [ ] `rule-definition.js`: `grep -n "^function buildDefinition" srv/lib/rule-definition.js` → :73; `grep -c "connectorType: rule.connectorType" srv/lib/rule-definition.js` → 2 (:88 e :100 — o molde da chave condicional).
- [ ] `classifier.js`: `grep -n "^async function loadEligibleMatrices" srv/lib/classifier.js` → :343; `grep -n ".where({ active: true })" srv/lib/classifier.js` → :330 (em `hasAnyActiveMatrix`, que **não** muda) e :363 (o SELECT de `loadEligibleMatrices`, o único que ganha `opts.matrixId`); `grep -n "^const COOLDOWNS" srv/lib/classifier.js` → :59; `grep -n "const cooldownKey = " srv/lib/classifier.js` → :774; `grep -n "const cooldownUntil = new Map();" srv/lib/classifier.js` → :775; `grep -n "const cds_now = new Date(now).toISOString();" srv/lib/classifier.js` → :784; `grep -n "for (const entry of matrix.entries) {" srv/lib/classifier.js` → :853; `grep -n "if (!entry.predicate.test(normalized)) continue;" srv/lib/classifier.js` → :854; `grep -n "const ckey = cooldownKey(entry.rule_ID, matrix.matrixId);" srv/lib/classifier.js` → :1049; `grep -n "UPSERT.into(COOLDOWNS)" srv/lib/classifier.js` → :1092; `grep -n "^module.exports" srv/lib/classifier.js` → :1167.
- [ ] `retention.js`: `grep -n "^const RETENTION_OWNED" srv/lib/retention.js` → :99; `grep -n "^const RETENTION_EXEMPT" srv/lib/retention.js` → :276; `grep -n "'mav.context.CooldownStates':" srv/lib/retention.js` → :289; `grep -n "if (spec.bulk) {" srv/lib/retention.js` → :472; `grep -n "if (spec.unit === 'months') {" srv/lib/retention.js` → :441 e :615; `grep -n "const dias = windows\[spec.knob\];" srv/lib/retention.js` → :618; `grep -n "assert.ok(spec.knob || spec.env" test/lib/test-retention-coverage.js` → :118.
- [ ] Packs: `grep -n "^const CONTENT_FIELDS" srv/lib/content-packs.js` → :263; `grep -n "compile(rule.definition ? rule.definition : rule, { knownKeys });" srv/lib/content-packs.js` → :243; `grep -n "out\[f\] = (f === 'value' || f === 'definition') ? normalizeValue(rule\[f\]) : rule\[f\];" srv/lib/content-packs.js` → :367; `grep -n "^function _setPacksDir" srv/lib/content-packs.js` → :483; `grep -n "assert.deepStrictEqual(packs.CONTENT_FIELDS" test/lib/test-pack-sync.js` → :263.
- [ ] `pack-sync.js`: `grep -n ".columns('rule_ID', 'sortOrder', 'criticalityOverride', 'notifyOverride', 'cooldownMinutesOverride')" srv/lib/pack-sync.js` → :161; `grep -n ".columns('ID', 'name', 'ruleKey', 'origin', 'enabled', 'field', 'operator', 'value', 'criticality', 'definition', 'connectorType')" srv/lib/pack-sync.js` → :469; `grep -n "cooldownMinutes: rule.cooldownMinutes ?? 60," srv/lib/pack-sync.js` → :504.
- [ ] Erros e bundles: `grep -n "^  rule_not_published:" srv/lib/errors.js` → :62; `grep -n "^  matrix_version_conflict:" srv/lib/errors.js` → :83; `grep -n "^function ruleNotPublished" srv/lib/errors.js` → :375; `grep -n "^module.exports" srv/lib/errors.js` → :921; `grep -c "^rule_definition_invalid=" _i18n/messages.properties` → 1, idem `_i18n/messages_en.properties` e `_i18n/messages_pt.properties` (**três** bundles, TC-I18N-3); `grep -n "^detail_definition_json_malformed=" _i18n/messages.properties` → :65.
- [ ] CDS: `grep -n "action UpsertSimpleRule(" srv/service.cds` → :238; `grep -n "    enabled         : Boolean" srv/service.cds` → :254; `grep -n "action dryRunRule(" srv/service.cds` → :279; `grep -n "    explain    : Boolean" srv/service.cds` → :294; `grep -n "^  type DryRunResult {" srv/service.cds` → :549; `grep -n "    explanations : many DryRunExplanation;" srv/service.cds` → :566; `grep -n "^  type DryRunExplanation {" srv/service.cds` → :570; `grep -n "^  type DryRunSample {" srv/service.cds` → :628; `grep -n "^  type DryRunSourceOption {" srv/service.cds` → :635.
- [ ] Service: `grep -n "^} = require('./lib/errors');" srv/service.js` → :36; `grep -n "require('./lib/aggregate-matcher')" srv/service.js` → :95; `grep -n "const { parseSnapshot } = require('./lib/matrices');" srv/service.js` → :114; `grep -n "^const DRY_RUN_MAX_EVENTS = 5000;" srv/service.js` → :141; `grep -n "require('./lib/rule-definition')" srv/service.js` → :287; `grep -n "const validarDefinicao = (req, definition) => {" srv/service.js` → :87 (helper da E1); `grep -n "this.before(\['CREATE', 'UPDATE'\], Rules, async (req) => {" srv/service.js` → :905; `grep -n "const operator = entrada.operator;" srv/service.js` → :949; `grep -n "this.on('UpsertSimpleRule'" srv/service.js` → :1032; `grep -n "if (payload.connectorType !== undefined) {" srv/service.js` → :1048; `grep -n "this.on('dryRunRule'" srv/service.js` → :1256; `grep -n "const predicate = validarDefinicao(req, definition);" srv/service.js` → :1282; `grep -n "if (gatilhos.length < 20) gatilhos.push(row);" srv/service.js` → :1373; `grep -n "{ maxSample: 20 }" srv/service.js` → :1393; `grep -n "if (matchedRows.length >= 20) break;" srv/service.js` → :1396; `grep -n "cooldownMinutes: rule.cooldownMinutes," srv/service.js` → 1 linha dentro de `copyRule` (`:1836-1856`); `grep -n "const MATRIX_RULE_LIVE_FIELDS = \['enabled'\];" srv/service.js` → :1942; `grep -n "this.before(\['CREATE', 'UPDATE', 'DELETE'\], MatrixRules" srv/service.js` → :2223; `grep -n "await publishMatrixVersion(cds.tx(req), cds, matrixId, {" srv/service.js` → :2295; `grep -n "async function restoreBindings" srv/service.js` → :2327; `grep -n "cooldownMinutesOverride: e.cooldownMinutesOverride ?? null," srv/service.js` → :2357; `grep -n "this.on('copyMatrix'" srv/service.js` → :2483; `grep -n "cooldownMinutesOverride: b.cooldownMinutesOverride," srv/service.js` → :2519; `grep -n "this.on('ruleDslCapabilities'" srv/service.js` → :2949.
- [ ] Docs: `grep -n "^## 2. Cooldown (única supressão automática)" docs/api/03_Classificacao_e_Notificacao.md` → :32; `grep -n "^| \`dryRunRule\` |" docs/api/01_Motor_de_Regras.md` → :165; `grep -n "^#### Capacidades, descrição e diagnóstico" docs/api/01_Motor_de_Regras.md` → :297; `grep -n "^| \`DRY_RUN_MAX_EVENTS\` |" docs/api/01_Motor_de_Regras.md` → :357; `grep -n "^| \`rule_not_published\` |" docs/api/00_Contrato_de_Erro.md` → :192; `grep -n "^| \`matrix_version_conflict\` |" docs/api/00_Contrato_de_Erro.md` → :175; `grep -n "Política efetiva e simulação em dois contextos" docs/features/01_Regras_Versoes_Matrizes.md` → :83; `grep -n "E1 (motor agnóstico" docs/ROTEIRO_IMPLEMENTACAO.md` → :163; `grep -n "srv/lib/retention.js:395\|srv/lib/retention.js:605\|srv/lib/retention.js:606\|srv/service.js:230\|srv/service.js:232\|srv/service.js:234" docs/runtime/ENVIRONMENT_PARAMS.md` → 6 linhas (`:56-61`) — âncoras que a ETAPA 7 re-mede.
- [ ] Suítes-molde e casos que a ETAPA 4 re-executa: `ls test/integration/test-classifier.js test/integration/test-rule-contrato-service.js test/lib/test-retention.js test/lib/test-matrices.js test/_harness/boot.js` → 5 arquivos; `grep -n "TC-AGG-12\|TC-AGG-16\|TC-AGG-18\|TC-EXA-6:\|TC-EXA-7:\|TC-EXA-7b" test/integration/test-aggregate-flow.js` → 6 linhas.
- [ ] Referência (só leitura, para a tabela da §3.6 do PLAN na doc): `grep -rho '"critLevelId":"P[0-9]"' ../sentinel/scripts/seed/ | sort | uniq -c` → `P0` 13, `P1` 18, `P2` 24, `P3` 4; `grep -rho '"dedupCooldownSec":[0-9]*' ../sentinel/scripts/seed/ | sort | uniq -c` → 58 × `0`, 2 × `60`.

### 0.3 Estado do working tree e entregas vizinhas

- [ ] `git status --short db/schema.cds srv/service.js srv/service.cds srv/lib/classifier.js srv/lib/matrices.js srv/lib/retention.js srv/lib/pack-sync.js srv/lib/content-packs.js` → anotar na tabela de findings quais estão `M`. Arquivo modificado por outra entrega **não aborta**: prosseguir com warning `F0` e editar só os blocos ancorados, relidos no turno.
- [ ] `grep -rn "^\*\*Status" docs/work/PROMPT_*.md | grep -v POLITICAS` → anotar; PROMPT irmão com ETAPA de código em curso que toque `srv/service.js`, `srv/lib/classifier.js` ou `db/schema.cds` → **PARAR** (§10.2 item 8) e alinhar a ordem com o operador.

### 0.4 Medições que os testes de retrocompatibilidade congelam (TC-POL-5 e TC-POL-7)

Script descartável no scratchpad, `medir-pre-e2.cjs`, rodado **contra o código atual** (antes de qualquer edição):

```js
const m = require('<raiz do repo>/srv/lib/matrices');
const { buildDefinition } = require('<raiz do repo>/srv/lib/rule-definition');
const RULES = new Map([
  ['r-a', { ID: 'r-a', ruleKey: 'k-a', name: 'Regra A', criticality: 'HIGH', cooldownMinutes: 30, notify: true, currentVersionNo: 2 }],
  ['r-b', { ID: 'r-b', ruleKey: 'k-b', name: 'Regra B', criticality: 'LOW', cooldownMinutes: 60, notify: false, currentVersionNo: 1 }],
]);
const DEFS = new Map([
  ['r-a', '{"field":"eventType","operator":"EQ","value":"a","sources":[]}'],
  ['r-b', '{"field":"eventType","operator":"EQ","value":"b","sources":[]}'],
]);
const snap = m.buildSnapshot(
  [{ rule_ID: 'r-a', sortOrder: 0, criticalityOverride: 'LOW', notifyOverride: false, cooldownMinutesOverride: 0 }, { rule_ID: 'r-b', sortOrder: 1 }],
  RULES, DEFS,
);
console.log('HASH_PRE_E2=' + m.snapshotHash(JSON.stringify(snap)));
console.log('DEF_PRE_E2=' + JSON.stringify(buildDefinition({ field: 'eventType', operator: 'EQ', value: 'a', criticality: 'HIGH', cooldownMinutes: 30, notify: true })));
console.log('DEF_ARVORE_PRE_E2=' + JSON.stringify(buildDefinition({ definition: '{"when":{"field":"eventType","op":"eq","value":"a"}}', criticality: 'HIGH', cooldownMinutes: 30, notify: true })));
```

- [ ] `node <scratchpad>/medir-pre-e2.cjs` → três linhas; anotar os três valores na tabela de findings (`F0-hash`). São as constantes que TC-POL-5 e TC-POL-7 afirmam depois da mudança.

### 0.5 Baseline

- [ ] `npm test` → anotar `N suítes, P pass, F fail, S skip` na tabela de findings (baseline do HEAD + working tree); `npm run lint` → exit code anotado; `npm run lint:docs` → exit 0.

**Runtime:** n/a (only static) — etapa de leitura/verificação; os scripts do scratchpad são descartáveis e não entram no repositório.

---

## ETAPA 1 — Schema aditivo e `suppression.js` (Complexidade: Média)

**Arquivos:** `db/schema.cds`, `srv/lib/suppression.js` (novo), `test/lib/test-suppression.js` (novo).

### 1.1 `db/schema.cds`

- Em `Rules`, após `cooldownMinutes` (`:265`): a coluna `suppressionKeyFields : String(1000);` com o comentário do PLAN §2.
- Em `MatrixRules`, após `cooldownMinutesOverride` (`:370`): `suppressionKeyFieldsOverride : String(1000);` com o comentário do PLAN §2.
- Após `CooldownStates` (`:621`) e antes do bloco de `AggregateStates` (`:623`): a entidade `SuppressionStates` do PLAN §2, com o comentário integral. PK composta `(rule, source, matrix, attributeHash)`; sem `cuid`; sem `@assert.unique`.
- Comentário de `CooldownStates` (`:605-609`): o texto do PLAN §4.1 ("a supressão SEM atributos: a chave legada…").

### 1.2 `srv/lib/suppression.js`

Criar com o conteúdo integral do PLAN §4.2 (`MAX_SUPPRESSION_KEY_FIELDS = 10`, `MAX_KEY_FIELD_LEN = 60`, `SuppressionKeyError`, `parseKeyFields`, `assertKeyFields`, `attributeHashOf`, `ledgerKey`, `SuppressionLedger`; exports na ordem do PLAN). Único `require`: `./aggregate-matcher`.

### 1.3 Suíte unit — parte A

Criar `test/lib/test-suppression.js` no molde de `test/lib/test-matrices.js` (cabeçalho com cenários, tabela de mutações M-POL em comentário, `check`/`failures`, fecho `OK — N caso(s), nenhum falhou.` / `N caso(s) falharam.` — o `FECHO_RE` de `scripts/lib/contrato-suite.js:25`). Casos desta etapa, nomes começando por `TC-POL-n:` e citando `(TC-MRA-08)` onde o PLAN §5.1 manda: TC-POL-1, TC-POL-2, TC-POL-3. TC-POL-3 inclui a lista de 10 chaves de 60 caracteres (aceita) e a 11ª (recusa `too_many` com `params.max === 10`).

### Validação da Etapa 1

**Estática:**

- [ ] `grep -c "suppressionKeyFields *: String(1000)" db/schema.cds` → 1; `grep -c "suppressionKeyFieldsOverride *: String(1000)" db/schema.cds` → 1; `grep -c "^entity SuppressionStates" db/schema.cds` → 1; `grep -c "key attributeHash *: String(64)" db/schema.cds` → 1; `grep -c "a ÚNICA supressão automática" db/schema.cds` → 0; `grep -c "cuid" db/schema.cds` → o mesmo número da ETAPA 0 (a entidade nova não usa `cuid`)
- [ ] `grep -c "^function parseKeyFields" srv/lib/suppression.js` → 1; `grep -c "^function assertKeyFields" srv/lib/suppression.js` → 1; `grep -c "^function attributeHashOf" srv/lib/suppression.js` → 1; `grep -c "^function ledgerKey" srv/lib/suppression.js` → 1; `grep -c "^class SuppressionLedger" srv/lib/suppression.js` → 1; `grep -c "^class SuppressionKeyError" srv/lib/suppression.js` → 1; `grep -c "^const MAX_SUPPRESSION_KEY_FIELDS = 10;" srv/lib/suppression.js` → 1; `grep -c "require('./aggregate-matcher')" srv/lib/suppression.js` → 1; `grep -c "require('@sap/cds')" srv/lib/suppression.js` → 0
- [ ] `grep -c "check('TC-POL-" test/lib/test-suppression.js` → 4 (TC-POL-1/2/3 nesta etapa e TC-POL-7 na ETAPA 2; TC-POL-9 usa `checkAsync` e não casa este padrão — a contagem é a do estado FINAL do arquivo, não a da etapa)
- [ ] `npx cds compile db/ --to json > /dev/null` sem erro; `node --check srv/lib/suppression.js` sem erro
- [ ] `node test/lib/test-retention-coverage.js` → **FAIL em TC-RET-1a** nomeando `mav.context.SuppressionStates` como "sem decisão de retenção" — é o comportamento esperado até a ETAPA 3 (a guarda enxerga a entidade nova); anotar como `F1-ret` e seguir
- [ ] `node test/lib/test-model-coverage.js` → 0 falhas (entidade não exposta no service não entra na classificação de acesso)

**Runtime:**

- [ ] `node test/lib/test-suppression.js` → `OK — 3 caso(s), nenhum falhou.`, exit 0
- [ ] `node -e "const s=require('./srv/lib/suppression');const h=s.attributeHashOf({actorId:'a@x'},['actorId']);const l=new s.SuppressionLedger();l.arm('k',0,60);console.log(h.length, l.isSuppressed('k',1), l.isSuppressed('k',3600000), JSON.stringify(s.parseKeyFields('[]')))"` → `64 true false []`

**Após concluir:** documentar findings.

---

## ETAPA 2 — Snapshot, política com origem e travessia (Complexidade: Média)

**Arquivos:** `srv/lib/matrices.js`, `srv/lib/rule-definition.js`, `test/lib/test-matrices.js`, `test/lib/test-suppression.js`.

### 2.1 `srv/lib/matrices.js`

- Import `const { parseKeyFields } = require('./suppression');` após o `require('@sap/cds')` (`:24`).
- `OPTIONAL_BINDING_FIELDS` após `BINDING_FIELDS` (`:28`), `frozenSuppressionKeyFields` após `frozenConnectorType` (`:64`), as duas alterações em `buildSnapshot` (`:85` e `:104-106`), e `effectiveSuppressionKeyFields`, `effectivePolicy`, `matchesOf` após `effectiveCooldownMinutes` (`:149`) — todos com o texto do PLAN §4.3.
- Exports (`:151-160`): acrescentar `OPTIONAL_BINDING_FIELDS, effectiveSuppressionKeyFields, effectivePolicy, matchesOf`.

### 2.2 `srv/lib/rule-definition.js`

Import `const { parseKeyFields } = require('./suppression');`. Em `buildDefinition` (`:73`), antes do `if (when !== null)`: `const chave = parseKeyFields(rule.suppressionKeyFields);`. Nos dois ramos, logo após a chave condicional de `connectorType` (`:88` e `:100`), com o comentário do PLAN §4.4:

```js
      ...(chave?.length ? { suppressionKeyFields: chave } : {}),
```

### 2.3 Suítes

- `test/lib/test-matrices.js`: import (`:26-29`) ganha `OPTIONAL_BINDING_FIELDS, effectiveSuppressionKeyFields, effectivePolicy, matchesOf`; casos TC-POL-4 (`(TC-MRA-08)`), TC-POL-5 (`(TC-MRA-06)`, com `HASH_PRE_E2` da ETAPA 0.4 como constante e a asserção `deepStrictEqual(OPTIONAL_BINDING_FIELDS, ['suppressionKeyFieldsOverride'])`) e TC-POL-6, após o caso `TC-AFN-3`. A asserção de `:174-175` (`BINDING_FIELDS` com quatro itens) **permanece**.
- `test/lib/test-suppression.js`: casos TC-POL-7 (`(TC-MRA-06)`, com `DEF_PRE_E2` e `DEF_ARVORE_PRE_E2` da ETAPA 0.4 como constantes; `buildDefinition` com `suppressionKeyFields: '["actorId"]'` produz a propriedade como array nos dois modos) e TC-POL-9 (CSN: `cds.load(path.join(ROOT, 'srv'))` → `model.definitions['MainService.EffectivePolicy'].elements`; `deepStrictEqual` das chaves ordenadas com `Object.keys(effectivePolicy({})).sort()`). TC-POL-9 fica **vermelho** até a ETAPA 5 declarar o tipo — anotar `F2-csn` e seguir; a validação desta etapa cobra 4 verdes e 1 vermelho nomeado.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "^const OPTIONAL_BINDING_FIELDS" srv/lib/matrices.js` → 1; `grep -c "^function frozenSuppressionKeyFields" srv/lib/matrices.js` → 1; `grep -c "^function effectiveSuppressionKeyFields" srv/lib/matrices.js` → 1; `grep -c "^function effectivePolicy" srv/lib/matrices.js` → 1; `grep -c "^function matchesOf" srv/lib/matrices.js` → 1; `grep -c "for (const f of OPTIONAL_BINDING_FIELDS)" srv/lib/matrices.js` → 1; `grep -c "require('./suppression')" srv/lib/matrices.js` → 1
- [ ] `grep -c "require('./suppression')" srv/lib/rule-definition.js` → 1; `grep -c "const chave = parseKeyFields(rule.suppressionKeyFields);" srv/lib/rule-definition.js` → 1; `grep -c "{ suppressionKeyFields: chave }" srv/lib/rule-definition.js` → 2
- [ ] `grep -c "check('TC-POL-" test/lib/test-matrices.js` → 3; `grep -c "assert.deepStrictEqual(BINDING_FIELDS, \['sortOrder', 'criticalityOverride', 'notifyOverride', 'cooldownMinutesOverride'\]" test/lib/test-matrices.js` → 1; `grep -c "check('TC-POL-" test/lib/test-suppression.js` → 5
- [ ] `node --check srv/lib/matrices.js` e `node --check srv/lib/rule-definition.js` sem erro

**Runtime:**

- [ ] `node test/lib/test-matrices.js` → `0 failed` (ou o fecho da suíte), exit 0 — inclui TC-POL-5 com o hash pré-E2 igual
- [ ] `node test/lib/test-suppression.js` → 4 casos verdes e **1 falha, `TC-POL-9`** (tipo ainda não declarado — `F2-csn`); exit 1 é o esperado nesta etapa
- [ ] `node test/lib/test-rule-dsl.js` → 0 failed (TC-DSL-12: snapshot v1 byte a byte igual)

**Após concluir:** documentar findings.

---

## ETAPA 3 — Retenção: spec, corte por vencimento, guarda e provas (Complexidade: Média)

**Arquivos:** `srv/lib/retention.js`, `test/lib/test-retention-coverage.js`, `test/lib/test-retention.js`.

### 3.1 `srv/lib/retention.js`

- Entrada `'mav.context.SuppressionStates'` em `RETENTION_OWNED`, como **última** entrada do mapa, com o comentário e a spec do PLAN §4.6 (`key: 'suppressUntil'`, `unit: 'expiry'`, `bulk: true`).
- Executor (`:615-624`): o ramo `else if (spec.unit === 'expiry') { cutoffIso = iso(now); }` entre o `months` e o `else` dos dias, com o comentário do PLAN.
- `purgeEntity` (`:469-471`): comentário passa a nomear as duas classes que autorizam `bulk` (PLAN §4.6).

### 3.2 Guarda de cobertura

`test/lib/test-retention-coverage.js:118` — **ANTES:** `assert.ok(spec.knob || spec.env, `${entidade}: sem knob nem env que dimensione a janela`);` **DEPOIS:** `assert.ok(spec.knob || spec.env || spec.unit === 'expiry', `${entidade}: sem knob, env nem vencimento na própria linha que dimensione a janela`);`. Acrescentar o caso TC-POL-8 após TC-RET-1f: spec de `SuppressionStates` com `key === 'suppressUntil'`, `unit === 'expiry'`, `bulk === true`, sem `knob`; `CooldownStates` em `RETENTION_EXEMPT`; o elemento `suppressUntil` de `mav.context.SuppressionStates` é `cds.Timestamp` no CSN.

### 3.3 Provas do executor

Em `test/lib/test-retention.js`, após TC-RET-13, com o `db`, `rodar` e `count` da suíte (`:61-91`) e `E.suppressions = 'mav.context.SuppressionStates'`:

- TC-POL-15 `(TC-MRA-17)`: semear uma regra, uma fonte e uma matriz mínimas (só as PKs que as associações exigem — `Rules`, `Sources`, `RuleMatrices` com `name`), 5 linhas com `suppressUntil` = `iso(now − 60_000)` e hashes distintos, 3 com `iso(now + 3_600_000)`; `rodar(janelas())` → `count` 3, e o retorno do executor reporta 5 removidas para a entidade; `rodar` de novo → `count` 3, 0 removidas.
- TC-POL-16 `(TC-MRA-18)`: embrulhar `db.run` com um interceptador que registra todo CQN de `DELETE` sobre `SuppressionStates`; ordem A — linha vencida, `UPSERT` com `suppressUntil` futuro (o mesmo statement do classificador), `rodar` → 1 linha, com o `suppressUntil` do rearme; ordem B — linha vencida, `rodar`, `UPSERT` → 1 linha, com o `suppressUntil` do rearme; nas duas ordens, o interceptador viu **exatamente 1** `DELETE` sobre a entidade por passada, cujo `where` contém `suppressUntil` com `<` (statement único com predicado — a §3.2 do PLAN em prova). Restaurar `db.run` no `finally`.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "'mav.context.SuppressionStates':" srv/lib/retention.js` → 1; `grep -c "unit: 'expiry'" srv/lib/retention.js` → 1; `grep -c "spec.unit === 'expiry'" srv/lib/retention.js` → 1; `grep -c "'mav.context.CooldownStates':" srv/lib/retention.js` → 1 (continua EXEMPT)
- [ ] `grep -c "spec.unit === 'expiry'" test/lib/test-retention-coverage.js` → 1; `grep -c "check('TC-POL-8" test/lib/test-retention-coverage.js` → 1; `grep -c "check('TC-POL-" test/lib/test-retention.js` → 2
- [ ] `node --check srv/lib/retention.js` sem erro

**Runtime:**

- [ ] `node test/lib/test-retention-coverage.js` → `nenhum falhou`, exit 0 (o `F1-ret` da ETAPA 1 fecha aqui)
- [ ] `node test/lib/test-retention.js` → `nenhum falhou`, exit 0

**Após concluir:** documentar findings.

---

## ETAPA 4 — Classificador: livro das duas tabelas, arme por atributos, `matchesOf`, `opts.matrixId` (Complexidade: Alta)

**Arquivos:** `srv/lib/classifier.js`, `test/integration/test-suppression-classifier.js` (novo).

### 4.1 Imports e constante

- Import de `./matrices` (`:35-41`): acrescentar `effectiveSuppressionKeyFields, matchesOf`.
- Nova linha após o import de `./aggregate-matcher` (`:49`): `const { attributeHashOf, ledgerKey, SuppressionLedger } = require('./suppression');`.
- Após `const COOLDOWNS` (`:59`): `const SUPPRESSIONS = 'mav.context.SuppressionStates';`.

### 4.2 `loadEligibleMatrices`

Assinatura (`:343`) ganha `opts = {}` como último parâmetro; o SELECT de `:360-364` passa a `.where(opts.matrixId ? { ID: opts.matrixId } : { active: true })` com o comentário do PLAN §4.5. Nada mais muda na função.

### 4.3 `classifyPending`

- Livro (`:774-784`): remover `cooldownKey` e `cooldownUntil`; mover `const cds_now = …` para antes do livro; carregar `COOLDOWNS` e `SUPPRESSIONS` (`suppressUntil > cds_now`) em `const ledger = new SuppressionLedger();` — bloco do PLAN §4.5. O comentário de `:768-773` permanece.
- Laço (`:853-854`): Diretiva 13.
- Decisão (`:1049-1052`) e arme (`:1089-1098`): blocos do PLAN §4.5 (`fields`, `attributeHash`, `ckey = ledgerKey(...)`, `ledger.isSuppressed`, `ledger.arm`, `UPSERT` em `SUPPRESSIONS` quando há hash, senão em `COOLDOWNS`).

### 4.4 Suíte de integração — classificação

Criar `test/integration/test-suppression-classifier.js` no molde de `test/integration/test-classifier.js` (`cds.test`, `falhaDeBoot`, fixtures `seedSource`, `seedRule`, `seedMatrix`, `bind`, `publish`, `setActive`, `readyMatrix`, `seedEvent`, `classify` copiadas e estendidas: `seedRule` aceita `suppressionKeyFields` e o grava na linha **e** na `definition` da versão; `seedEvent` aceita `actorId`; `bind` aceita `suppressionKeyFieldsOverride`; `clear` inclui `mav.context.SuppressionStates`). Cabeçalho com os cenários e as mutações M-POL-1/2/3/5 que esta suíte discrimina. Casos: TC-POL-10 `(TC-MRA-07)`, TC-POL-11 `(TC-MRA-06)`, TC-POL-12 `(TC-MRA-08)`, TC-POL-13, TC-POL-14 — conforme o PLAN §5.1; TC-POL-14 republica a regra (nova `RuleVersions` com `suppressionKeyFields: ['target']` e `currentVersionNo` +1) e a matriz (`publish`), depois classifica um evento do ator A dentro da janela e espera `NEW`.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -c "^const SUPPRESSIONS = 'mav.context.SuppressionStates';" srv/lib/classifier.js` → 1; `grep -c "require('./suppression')" srv/lib/classifier.js` → 1; `grep -c "stats = null, opts = {})" srv/lib/classifier.js` → 1; `grep -c ".where(opts.matrixId ? { ID: opts.matrixId } : { active: true })" srv/lib/classifier.js` → 1
- [ ] `grep -c "matchesOf(matrix.entries, matrix.firstMatchWins, normalized)" srv/lib/classifier.js` → 1; `grep -c "if (!entry.predicate.test(normalized)) continue;" srv/lib/classifier.js` → 0; `grep -c "cooldownUntil" srv/lib/classifier.js` → 0; `grep -c "cooldownKey" srv/lib/classifier.js` → 0; `grep -c "new SuppressionLedger()" srv/lib/classifier.js` → 1; `grep -c "UPSERT.into(SUPPRESSIONS)" srv/lib/classifier.js` → 1; `grep -c "UPSERT.into(COOLDOWNS)" srv/lib/classifier.js` → 1; `grep -c "ledger.isSuppressed(ckey, now)" srv/lib/classifier.js` → 1
- [ ] `grep -c "check('TC-POL-" test/integration/test-suppression-classifier.js` → 5
- [ ] `node --check srv/lib/classifier.js` sem erro; `node scripts/check-exports-sem-consumidor.js` → sem saída

**Runtime:**

- [ ] `node test/integration/test-suppression-classifier.js` → `OK — 5 caso(s), nenhum falhou.`, exit 0
- [ ] `node test/integration/test-classifier.js` → 0 falhas (TC-M7/TC-M7b/TC-M24 intactos com `matchesOf`)
- [ ] `node test/integration/test-aggregate-flow.js` → 0 falhas — **TC-POL-17 (TC-MRA-19)**: TC-AGG-12/16/18 e TC-EXA-6/7/7b verdes sem alteração nos caminhos de fecho; anotar os seis nomes na tabela de findings

**Após concluir:** documentar findings.

---

## ETAPA 5 — Erros, CDS, service, packs e OpenAPI (Complexidade: Alta)

**Arquivos:** `srv/lib/errors.js`, `_i18n/messages.properties`, `_i18n/messages_en.properties`, `_i18n/messages_pt.properties`, `docs/api/00_Contrato_de_Erro.md`, `srv/service.cds`, `srv/service.js`, `srv/lib/content-packs.js`, `srv/lib/pack-sync.js`, `test/lib/test-pack-sync.js`, `docs/api/openapi/main.v1.json` (gerado).

### 5.1 Erros e bundles

- `MESSAGES`: `rule_suppression_key_invalid` após `rule_not_published` (`:62`); `matrix_not_published` após `matrix_version_conflict` (`:83`); `dry_run_sample_invalid` após `rule_suppression_key_invalid` — textos do PLAN §4.8.
- Construtores `ruleSuppressionKeyInvalid(detail)` (400), `matrixNotPublished(matrix)` (409), `dryRunSampleInvalid(detail)` (400) após `ruleNotPublished` (`:375`), com JSDoc de uma linha que **não** repete o código em texto; os três nomes entram em `module.exports` (`:921`).
- Os sete fragmentos `detail_*` do PLAN §4.8 nos **três** bundles, após `detail_definition_json_malformed` (`:65` em `messages.properties`; a linha correspondente nos outros dois); as três chaves-mãe também nos três bundles.
- `docs/api/00_Contrato_de_Erro.md`: `rule_suppression_key_invalid` (400, `{detail}`) e `dry_run_sample_invalid` (400, `{detail}`) na tabela do motor após `rule_definition_invalid` (`:189`); `matrix_not_published` (409, `{matrix}`) após `matrix_version_conflict` (`:175`); o parágrafo de mensagens compostas (`:96`) passa a listar as duas novas entre as que recebem fragmento.

### 5.2 `srv/service.cds`

Blocos do PLAN §4.9: parâmetro de `UpsertSimpleRule` após `enabled` (`:254`, com vírgula na linha anterior); `sampleEvents` em `dryRunRule` após `explain` (`:294`); action `dryRunMatrix` após `dryRunRule`; `notified`, `suppressed`, `policy`, `context` em `DryRunResult` após `explanations` (`:566`); `sampleIndex : Integer;` em `DryRunExplanation` (`:570-574`) e em `DryRunSample` (`:628-632`); tipos `EffectivePolicy`, `DryRunContext`, `MatrixDryRunResult`, `MatrixDryRunRule` após `DryRunSourceOption`.

### 5.3 `srv/service.js`

- Imports: `:36` ganha `ruleSuppressionKeyInvalid, matrixNotPublished, dryRunSampleInvalid`; `:114` passa a `const { parseSnapshot, effectivePolicy, matchesOf } = require('./lib/matrices');`; nova linha `const { parseKeyFields, assertKeyFields, SuppressionKeyError, attributeHashOf, ledgerKey, SuppressionLedger } = require('./lib/suppression');`; nova linha `const { loadEligibleMatrices } = require('./lib/classifier');`.
- Constantes após `DRY_RUN_MAX_EVENTS` (`:141`): `const DRY_RUN_MAX_SAMPLE_EVENTS = 100;` e `const DRY_RUN_SAMPLE_SIZE = 20;`; os três literais `20` de `:1373`, `:1393` e `:1396` passam a usar `DRY_RUN_SAMPLE_SIZE`.
- Helper `validarChaveDeSupressao` (PLAN §4.10) logo após `validarDefinicao`.
- `before CREATE/UPDATE Rules`: dentro do `for (const [i, entrada] of entradas.entries())` (`:916`), antes de `const operator = entrada.operator;` (`:949`): `if (entrada.suppressionKeyFields !== undefined) entrada.suppressionKeyFields = validarChaveDeSupressao(req, entrada.suppressionKeyFields);`.
- `UpsertSimpleRule`: após o bloco de `connectorType` (`:1048-1059`): `if (payload.suppressionKeyFields !== undefined) payload.suppressionKeyFields = validarChaveDeSupressao(req, payload.suppressionKeyFields);` — ausente não altera, `'[]'` grava `'[]'` (Diretiva 10).
- `before CREATE/UPDATE/DELETE MatrixRules` (`:2223`): antes de `req._matricesToFlip = …`: `for (const e of entradasDe(req)) if (e.suppressionKeyFieldsOverride !== undefined) e.suppressionKeyFieldsOverride = validarChaveDeSupressao(req, e.suppressionKeyFieldsOverride);` — o campo **não** entra em `MATRIX_RULE_LIVE_FIELDS`.
- `restoreBindings` (`:2357`): após `cooldownMinutesOverride`, `suppressionKeyFieldsOverride: Array.isArray(e.suppressionKeyFieldsOverride) ? JSON.stringify(e.suppressionKeyFieldsOverride) : null,`. `copyMatrix` (`:2519`): `suppressionKeyFieldsOverride: b.suppressionKeyFieldsOverride,`. `copyRule` (`:1836-1856`, após `cooldownMinutes`): `suppressionKeyFields: rule.suppressionKeyFields ?? null,` com o comentário "a chave acompanha a cópia pelo mesmo motivo que a afinidade".
- `dryRunRule` (`:1256-1406`): as três mudanças do PLAN §4.10 — (1) `sampleEvents` na desestruturação e o bloco de contexto (colada × fonte) após `predicate` (`:1282`), com `ruleVersion` capturado em `:1272-1275` (`version.versionNo`, senão `null`) e a consulta de `:1289-1332` extraída em `eventosDaJanela(sourceIds, windowFrom, windowTo, limit)` que devolve `{ parsed, truncated }`; (2) `simularSupressao` e `policy` (bloco do PLAN); (3) o corpo do laço de agregação (`:1363-1375`) extraído em `simularAgregacao(estados, predicate, row, normalized)` → `boolean`, e os dois `return` (`:1376-1391`, `:1399-1405`) com `...simularSupressao(<gatilhos|correspondências>, policy), policy, context`, `truncated` da variável, `sample`/`explanations` com `sampleIndex: r.sampleIndex ?? null`. No ramo de evento, a lista passada a `simularSupressao` é a de **todas** as correspondências (`parsed.filter((p) => predicate.test(p.normalized))`), não só as 20 da amostra; no de agregação, todos os disparos.
- Handler `dryRunMatrix` (PLAN §4.10) após `dryRunRule`. `eventosDaJanela`, `simularAgregacao` e `simularSupressao` vivem no escopo do `module` do service (ao lado de `validarDefinicao`), compartilhadas pelos dois handlers.

### 5.4 Packs e sync

- `content-packs.js`: import `const { assertKeyFields, SuppressionKeyError } = require('./suppression');`; `CONTENT_FIELDS` (`:263`) ganha `'suppressionKeyFields'` como último item, com a frase do PLAN §4.7 no comentário; em `assertValid`, dentro do `try` de `:237-246`, antes de `compile(...)`: `assertKeyFields(rule.suppressionKeyFields, knownKeys);` — o `catch` já converte em `invalidPack(...)` com `e.detail || e.message` (para `SuppressionKeyError` usar `e.fragment` + `e.params.field ?? e.params.max ?? ''` no texto); `contentOf` (`:367`): a condição passa a `(f === 'value' || f === 'definition' || f === 'suppressionKeyFields')`.
- `pack-sync.js`: `:161` ganha `'suppressionKeyFieldsOverride'`; `:469` ganha `'suppressionKeyFields'` (o comentário `:463-468` exige toda `CONTENT_FIELDS`); install (`:504`, após `cooldownMinutes`): `suppressionKeyFields: packs.normalizeValue(rule.suppressionKeyFields) ?? null,`. O SELECT de regras de `publishMatrixVersion` (`:175`) **não** muda (a chave sai da definição congelada).
- `test/lib/test-pack-sync.js:263` (TC-F5-5): a lista esperada ganha `'suppressionKeyFields'` — é a guarda acusando a entrada nova, como desenhada.

### 5.5 OpenAPI

`npm run gen:openapi` → `docs/api/openapi/main.v1.json` regenerado.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -c "rule_suppression_key_invalid:" srv/lib/errors.js` → 1; `grep -c "'rule_suppression_key_invalid'" srv/lib/errors.js` → 1; `grep -c "matrix_not_published:" srv/lib/errors.js` → 1; `grep -c "'matrix_not_published'" srv/lib/errors.js` → 1; `grep -c "dry_run_sample_invalid:" srv/lib/errors.js` → 1; `grep -c "'dry_run_sample_invalid'" srv/lib/errors.js` → 1; `grep -c "^function ruleSuppressionKeyInvalid" srv/lib/errors.js` → 1; `grep -c "^function matrixNotPublished" srv/lib/errors.js` → 1; `grep -c "^function dryRunSampleInvalid" srv/lib/errors.js` → 1
- [ ] `grep -c "^rule_suppression_key_invalid=" _i18n/messages.properties` → 1; `grep -c "^matrix_not_published=" _i18n/messages.properties` → 1; `grep -c "^dry_run_sample_invalid=" _i18n/messages.properties` → 1; `grep -c "^detail_suppression_key_" _i18n/messages.properties` → 4; `grep -c "^detail_sample_" _i18n/messages.properties` → 3; os mesmos cinco números em `_i18n/messages_en.properties` e em `_i18n/messages_pt.properties`
- [ ] `grep -c "| \`rule_suppression_key_invalid\` |" docs/api/00_Contrato_de_Erro.md` → 1; `grep -c "| \`matrix_not_published\` |" docs/api/00_Contrato_de_Erro.md` → 1; `grep -c "| \`dry_run_sample_invalid\` |" docs/api/00_Contrato_de_Erro.md` → 1
- [ ] `grep -c "action dryRunMatrix(" srv/service.cds` → 1; `grep -c "sampleEvents *: LargeString" srv/service.cds` → 1; `grep -c "suppressionKeyFields *: String(1000)" srv/service.cds` → 1; `grep -c "^  type EffectivePolicy {" srv/service.cds` → 1; `grep -c "^  type DryRunContext {" srv/service.cds` → 1; `grep -c "^  type MatrixDryRunResult {" srv/service.cds` → 1; `grep -c "^  type MatrixDryRunRule {" srv/service.cds` → 1; `grep -c "sampleIndex *: Integer" srv/service.cds` → 2; `grep -c "policy *: EffectivePolicy" srv/service.cds` → 2; `grep -c "context *: DryRunContext" srv/service.cds` → 1; `grep -c "notified *: Integer" srv/service.cds` → 2; `grep -c "suppressed *: Integer" srv/service.cds` → 2
- [ ] `grep -c "this.on('dryRunMatrix'" srv/service.js` → 1; `grep -c "validarChaveDeSupressao(req," srv/service.js` → 3; `grep -c "^const DRY_RUN_MAX_SAMPLE_EVENTS = 100;" srv/service.js` → 1; `grep -c "^const DRY_RUN_SAMPLE_SIZE = 20;" srv/service.js` → 1; `grep -c "length < 20" srv/service.js` → 0; `grep -c "length >= 20" srv/service.js` → 0; `grep -c "maxSample: 20" srv/service.js` → 0; `grep -c "entrada.suppressionKeyFields = validarChaveDeSupressao" srv/service.js` → 1; `grep -c "payload.suppressionKeyFields = validarChaveDeSupressao" srv/service.js` → 1; `grep -c "e.suppressionKeyFieldsOverride = validarChaveDeSupressao" srv/service.js` → 1; `grep -c "suppressionKeyFieldsOverride: " srv/service.js` → 2; `grep -c "suppressionKeyFields: rule.suppressionKeyFields ?? null," srv/service.js` → 1; `grep -c "loadEligibleMatrices(" srv/service.js` → 1; `grep -c "matchesOf(" srv/service.js` → 1; `grep -c "effectivePolicy(" srv/service.js` → 2; `grep -c "new SuppressionLedger()" srv/service.js` → 1; `grep -c "matrixNotPublished(" srv/service.js` → 1; `grep -c "dryRunSampleInvalid(" srv/service.js` → 4; `grep -c "const MATRIX_RULE_LIVE_FIELDS = \['enabled'\];" srv/service.js` → 1
- [ ] `grep -c "'suppressionKeyFields'" srv/lib/content-packs.js` → 2; `grep -c "assertKeyFields(rule.suppressionKeyFields, knownKeys);" srv/lib/content-packs.js` → 1; `grep -c "'suppressionKeyFieldsOverride'" srv/lib/pack-sync.js` → 1; `grep -c "'suppressionKeyFields'" srv/lib/pack-sync.js` → 1; `grep -c "suppressionKeyFields: packs.normalizeValue(rule.suppressionKeyFields)" srv/lib/pack-sync.js` → 1; `grep -c "'connectorType', 'suppressionKeyFields'\]" test/lib/test-pack-sync.js` → 1
- [ ] `npx cds compile srv/ --to json > /dev/null` sem erro; `node --check srv/service.js` sem erro; `node scripts/gen-openapi.js --check` → OK; `node scripts/check-exports-sem-consumidor.js` → sem saída
- [ ] `node test/lib/test-model-coverage.js` → 0 falhas (`dryRunMatrix` com `@requires` em array); `node test/lib/test-messages.js` → 0 falhas (paridade tripla); `node test/lib/test-error-contract-sync.js` → 0 falhas

**Runtime:**

- [ ] `node test/lib/test-suppression.js` → `OK — 5 caso(s), nenhum falhou.` (TC-POL-9 fecha aqui: `EffectivePolicy` declarado)
- [ ] `node test/lib/test-pack-sync.js` → 0 falhas; `node test/lib/test-content-packs.js` (se existir) → 0 falhas; `node test/integration/test-rule-contrato-service.js` → 0 falhas; `node test/integration/test-rule-dsl-service.js` → 0 falhas (as portas continuam recusando e publicando como antes)

**Após concluir:** documentar findings.

---

## ETAPA 6 — Integração TC-POL-18..26 e prova por mutação (Complexidade: Alta)

**Arquivos:** `test/integration/test-simulacao-service.js` (novo); leitura de todos os arquivos de produção tocados, para as mutações.

### 6.1 Suíte

Criar no molde de `test/integration/test-rule-contrato-service.js` (`cds.test(ROOT)`, `falhaDeBoot`, `as`/`call`/`asUser`, `rejects`, `viewer`/`admin` reais). Fixtures como na ETAPA 4 (fonte, regra com chave, matriz, eventos), mais `_setPacksDir` de `content-packs.js:483` apontando para um diretório de fixture do próprio teste (`test/fixtures/packs-politicas/`, um pack `pack-politicas-teste` com uma regra `suppressionKeyFields: ["actorId"]` e uma com chave inválida em outro arquivo), restaurado no `finally` com `_setPacksDir(null)`. Cenários do PLAN §5.1, cada um citando o `TC-MRA` quando houver: TC-POL-18 `(TC-MRA-10)`, TC-POL-19, TC-POL-20, TC-POL-21 `(TC-MRA-10)`, TC-POL-22 `(TC-MRA-09)`, TC-POL-23, TC-POL-24, TC-POL-25, TC-POL-26. TC-POL-22 chama `classifier.classifyPending(db, { cds, sourceId, logger })` e `tx.send('dryRunMatrix', …)` sobre a mesma fixture e compara, por regra, `matched`, `notified` e `suppressed` (as contagens do classificador saem de `Findings` por regra: `NEW` notificável = `notified`, `SUPPRESSED` = `suppressed`, soma = `matched`), com `firstMatchWins` e uma entrada de agregação material em 1º. TC-POL-21 mede `count(*)` de `SuppressionStates`, `CooldownStates`, `Findings` e `AggregateStates` antes e depois de duas chamadas, e altera um override em rascunho entre as duas.

### 6.2 Prova por mutação — 12 mutações, M-POL-1..12, cada uma revertida por hash antes da seguinte

| # | Mutação (reverter após cada) | Caso que TEM de falhar |
|---|---|---|
| M-POL-1 | `srv/lib/classifier.js`: `const attributeHash = '';` (ignora os atributos) | TC-POL-10 |
| M-POL-2 | `srv/lib/classifier.js`: arme sempre em `UPSERT.into(COOLDOWNS)`, mesmo com hash | TC-POL-10 |
| M-POL-3 | `srv/lib/matrices.js`: `effectiveSuppressionKeyFields` devolve a chave da regra quando o override é `[]` | TC-POL-4, TC-POL-12 |
| M-POL-4 | `srv/lib/matrices.js`: `buildSnapshot` emite `entry.suppressionKeyFieldsOverride = null` quando ausente | TC-POL-5 |
| M-POL-5 | `srv/lib/matrices.js`: `matchesOf` sem `if (firstMatchWins) break;` | TC-POL-6, TC-POL-22 |
| M-POL-6 | `srv/lib/retention.js`: spec de `SuppressionStates` sem `bulk: true` | TC-POL-16 |
| M-POL-7 | `srv/lib/retention.js`: `cutoffIso = iso(now - 30 * 86_400_000)` no ramo `expiry` | TC-POL-15 |
| M-POL-8 | `srv/service.js`: `dryRunMatrix` lê `MatrixRules` vivo (SELECT dos overrides) em vez do snapshot de `loadEligibleMatrices` | TC-POL-21 |
| M-POL-9 | `srv/service.js`: `simularSupressao` faz `UPSERT` em `SuppressionStates` a cada arme | TC-POL-21 |
| M-POL-10 | `srv/service.js`: `DRY_RUN_MAX_SAMPLE_EVENTS = 1000` | TC-POL-18 |
| M-POL-11 | `srv/service.js`: `before CREATE/UPDATE Rules` sem a linha de `validarChaveDeSupressao` | TC-POL-24 |
| M-POL-12 | `srv/lib/rule-definition.js`: `buildDefinition` sem as duas linhas `{ suppressionKeyFields: chave }` | TC-POL-7, TC-POL-25 |

Procedimento por mutação: `sha256sum` do arquivo antes; aplicar; rodar a suíte nomeada; anotar `FAIL: <caso>` e exit ≠ 0; restaurar; `sha256sum` igual ao original — conferir a reversão por **texto**, e abortar a bateria se a base não estiver verde antes de mutar ([testing.md §6.1](../../standards/testing.md)). Mutação que sobrevive é finding **crítico** (§10.2 item 7). Preencher a tabela de desfechos (mutação, arquivo, caso que caiu, exit, sha revertido) na seção de findings.

**Desfechos medidos em 2026-09-16** — a bateria conferiu primeiro que as **5 suítes envolvidas estavam verdes** e só então mutou. **12 de 12 caíram no caso nomeado**, nenhuma sobreviveu, e cada arquivo voltou com o texto idêntico ao original e o `sha256` conferido:

| Mutação | Arquivo | Caso que caiu | exit | sha revertido |
|---|---|---|---|---|
| M-POL-1 | `srv/lib/classifier.js` | TC-POL-10 | 1 | OK |
| M-POL-2 | `srv/lib/classifier.js` | TC-POL-10 | 1 | OK |
| M-POL-3 | `srv/lib/matrices.js` | TC-POL-4 | 1 | OK |
| M-POL-4 | `srv/lib/matrices.js` | TC-POL-5 | 1 | OK |
| M-POL-5 | `srv/lib/matrices.js` | TC-POL-6 | 1 | OK |
| M-POL-6 | `srv/lib/retention.js` | TC-POL-16 | 1 | OK |
| M-POL-7 | `srv/lib/retention.js` | TC-POL-15 | 1 | OK |
| M-POL-8 | `srv/service.js` | TC-POL-21 | 1 | OK |
| M-POL-9 | `srv/service.js` | TC-POL-21 | 1 | OK |
| M-POL-10 | `srv/service.js` | TC-POL-18 | 1 | OK |
| M-POL-11 | `srv/service.js` | TC-POL-24 | 1 | OK |
| M-POL-12 | `srv/lib/rule-definition.js` | TC-POL-7 | 1 | OK |

Duas mutações foram **reescritas antes de valer** (finding `F6-mutacao`): as redigidas para M-POL-8 e M-POL-9 usavam identificadores inexistentes e derrubariam a suíte por `ReferenceError`, provando apenas que o arquivo fora editado. As que rodaram são semânticas: M-POL-8 descarta os overrides congelados (o efeito de ler o vínculo vivo) e M-POL-9 faz a simulação gravar em `SuppressionStates`.

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c "check('TC-POL-" test/integration/test-simulacao-service.js` → 9; `grep -c "check('TC-POL-22 (TC-MRA-09)" test/integration/test-simulacao-service.js` → 1; `grep -c "(TC-MRA-10)" test/integration/test-simulacao-service.js` → ≥ 2 (TC-POL-18 e TC-POL-21 citam no nome do caso)
- [ ] `ls test/fixtures/packs-politicas/` → os arquivos de pack da fixture; `grep -c "_setPacksDir" test/integration/test-simulacao-service.js` → 2 (aponta e restaura)
- [ ] `sha256sum` dos seis arquivos mutados igual ao medido antes da 6.2

**Runtime:**

- [ ] `node test/integration/test-simulacao-service.js` → `OK — 9 caso(s), nenhum falhou.`, exit 0
- [ ] `node test/integration/test-suppression-classifier.js`, `node test/lib/test-suppression.js`, `node test/lib/test-matrices.js`, `node test/lib/test-retention.js` → todos `nenhum falhou`
- [ ] Cada M-POL-1..12 produz exit ≠ 0 com `FAIL: TC-POL-<n>` do caso nomeado; tabela de desfechos preenchida; `grep -rc "MUTACAO M-POL" srv/` → 0 em todos os arquivos

**Após concluir:** documentar findings.

---

## ETAPA 7 — Docs: API, coleção, features, âncoras de parâmetros, ROTEIRO, pitfalls (Complexidade: Baixa)

**Arquivos:** `docs/api/01_Motor_de_Regras.md`, `docs/api/03_Classificacao_e_Notificacao.md`, `docs/api/requests/01_motor_de_regras.http`, `docs/features/01_Regras_Versoes_Matrizes.md`, `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/ROTEIRO_IMPLEMENTACAO.md`, `docs/standards/pitfalls.md`.

- `docs/api/01_Motor_de_Regras.md`: linha de `UpsertSimpleRule` (`:161`) com `suppressionKeyFields?`; linha de `dryRunRule` (`:165`) com `sampleEvents?` e `{…, notified, suppressed, policy, context}`; linha nova de `dryRunMatrix` após a de `dryRunRule`; parâmetros (`:352-358`): `DRY_RUN_MAX_SAMPLE_EVENTS` (`100`) e `DRY_RUN_SAMPLE_SIZE` (`20`); subseção nova `#### Política efetiva, supressão por atributos e os dois contextos de simulação` após a subseção da E1 (`:297-348`), com: a chave por atributos e o override (`[]` explícito), a política com origem (`EffectivePolicy`), o exemplo de `dryRunRule` com `sampleEvents` e o de `dryRunMatrix` (PLAN §1.3), as duas divergências declaradas (PLAN §3.5) e a tabela de equivalência SENTINEL → CTX do PLAN §3.6 — a escala escrita literalmente como `P0 → CRITICAL`, `P1 → HIGH`, `P2 → MEDIUM`, `P3 → LOW`, e a regra do cooldown "`÷ 60` exato; não múltiplo de 60 é recusado nominalmente, nunca arredondado"; erros (`:389-399`): as três chaves; limitações (`:421`): a amostra colada tem teto de 100.
- `docs/api/03_Classificacao_e_Notificacao.md` §2 (`:32-36`): título `## 2. Supressão (cooldown por regra e por atributos)`; primeiro parágrafo como está (chave legada) + parágrafo da chave por atributos (`SuppressionStates`, hash SHA-256 dos valores canonizados, vigência por `suppressUntil`, varredura diária de retenção com corte "agora", efeito da mudança de política: hash novo, linha antiga vence e sai); "Por que a matriz entra na chave" mantido.
- `docs/api/requests/01_motor_de_regras.http`: após o bloco de `dryRunRule` com `explain` (`:380-`): `PATCH {{host}}/main/Rules(<id>)` com `suppressionKeyFields`; `POST {{host}}/main/dryRunRule` com `sampleEvents` (três eventos colados); `POST {{host}}/main/dryRunMatrix`.
- `docs/features/01_Regras_Versoes_Matrizes.md`: em "Regras de negócio, limites e defaults" (`:46-55`), dois itens: a supressão por atributos (com `[]` desligando no vínculo) e a política efetiva que diz de onde veio cada valor; "Planos futuros" (`:83`): a linha da E2 sai, a da E3 fica.
- `docs/runtime/ENVIRONMENT_PARAMS.md` (`:56-61`): re-medir as seis âncoras (`grep -n "RETENTION_EVERY_HOURS\|RETENTION_BATCH_SIZE\|RETENTION_COUNTERS_MONTHS" srv/lib/retention.js` e `grep -n "EXPORT_MAX_WINDOW_DAYS\|EXPORT_MAX_RUNS_PER_DAY\|PRESIGNED_TTL_SECONDS" srv/service.js`) e escrever os números novos.
- `docs/ROTEIRO_IMPLEMENTACAO.md`: nota `> **✅ E2 (motor agnóstico — políticas e simulação) EXECUTADA E VALIDADA EM RUNTIME — <data>** — par em …` após a da E1 (`:163`), com os números finais.
- `docs/standards/pitfalls.md` (`:227`): a ressalva do PLAN §4.12 no item "Regra prática".

### Validação da Etapa 7

**Estática:**

- [ ] `grep -c "dryRunMatrix" docs/api/01_Motor_de_Regras.md` → ≥ 3; `grep -c "sampleEvents" docs/api/01_Motor_de_Regras.md` → ≥ 2; `grep -c "P0 → CRITICAL" docs/api/01_Motor_de_Regras.md` → 1; `grep -c "DRY_RUN_MAX_SAMPLE_EVENTS" docs/api/01_Motor_de_Regras.md` → 1; `grep -c "matrix_not_published" docs/api/01_Motor_de_Regras.md` → ≥ 1
- [ ] `grep -c "SuppressionStates" docs/api/03_Classificacao_e_Notificacao.md` → ≥ 2; `grep -c "única supressão automática" docs/api/03_Classificacao_e_Notificacao.md` → 0
- [ ] `grep -c "dryRunMatrix" docs/api/requests/01_motor_de_regras.http` → 1; `grep -c "sampleEvents" docs/api/requests/01_motor_de_regras.http` → 1; `grep -c "suppressionKeyFields" docs/api/requests/01_motor_de_regras.http` → 1
- [ ] `grep -c "MOTOR_POLITICAS_E_SIMULACAO" docs/ROTEIRO_IMPLEMENTACAO.md` → ≥ 1; `grep -c "Política efetiva e simulação em dois contextos" docs/features/01_Regras_Versoes_Matrizes.md` → 0 (a linha de plano futuro saiu)
- [ ] `node scripts/check-env-params.js` → exit 0; `npm run gen:index` e `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação; o contrato descrito é provado nas ETAPAs 6 e 8.

---

## ETAPA 8 — Validação consolidada, deploy DEV e cadeia de observação (Complexidade: Alta)

**Arquivos:** somente execução; sonda `scripts/probe-politicas-runtime.js` (nova, no molde de `scripts/probe-contrato-runtime.js`, **sem** overlay: a árvore deployada é a da entrega).

Registrar o baseline da ETAPA 0.5 **antes** de atribuir qualquer falha a esta entrega — só contam regressões introduzidas aqui.

**Runtime (obrigatória):**

- [ ] `npm test` → sem regressão vs baseline; anotar `N suítes, P pass, 0 fail` na tabela de findings
- [ ] `npm run lint` → exit 0; `npm run lint:docs` → exit 0
- [ ] Build e deploy conforme `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` §3: `npm run build` (inclui `scripts/check-build-resources.js` — o `resources.tgz` é o que leva a tabela nova ao container do assinante), `mbt build` (binário **global**, pitfall do caminho acentuado), `cf deploy mta_archives/mav-context-engine_1.0.0.mtar`; o hook `upgrade-all` roda `cds-mtx upgrade '*'` — conferir no log do deploy a linha do upgrade do tenant `90ea880a-45db-4c36-a2c9-59634e2e9715`; depois `cf restart` do `srv` e do worker
- [ ] Sonda in-process no droplet (`cf ssh mav-ctx-srv`, `PROBE_TENANT=<tenant>`, auth `mocked` com usuários `probe`/`leitor` como no molde `:40-46`), percorrendo os oito elos do PLAN §5.2 com fixtures próprias (IDs fixos `…00e2`, removidas no `finally`, na ordem `Findings → SuppressionStates → CooldownStates → Events → MatrixRules → MatrixVersions → RuleMatrices → RuleVersions → Rules → Sources`): elo 1 `PATCH /main/Rules(<id>)` + `publishRule` + SQL `SELECT DEFINITION FROM MAV_CONTEXT_RULEVERSIONS WHERE RULE_ID='<id>' ORDER BY VERSIONNO DESC` contendo `"suppressionKeyFields":["actorId"]`; elo 2 `publishMatrix` + SQL em `MAV_CONTEXT_MATRIXVERSIONS` com a entrada carregando a chave; elo 3 dois eventos (atores distintos) inseridos e `classifyPending` chamado sob `cds.tx({ tenant })` → `GET /main/Findings?$filter=rule_ID eq <id>` com 2 `NEW`; elo 4 **SQL bruto** `SELECT ATTRIBUTEHASH, SUPPRESSUNTIL FROM MAV_CONTEXT_SUPPRESSIONSTATES WHERE RULE_ID='<id>'` → 2 linhas com hashes de 64 hex, e `SELECT COUNT(*) FROM MAV_CONTEXT_COOLDOWNSTATES WHERE RULE_ID='<id>'` → 0; elo 5 terceiro evento (ator A) + `classifyPending` → achado `SUPPRESSED`; elo 6 com `cooldownMinutes: 1` na regra da sonda, esperar 61 s e executar `retention.executor({ ID, payload: <payload do último job RETENTION do tenant, ou resolveWindows(plan) se não houver> }, { db: tx, logger, tenant, plan, now: Date.now() })` sob `cds.tx({ tenant })` — a mesma passada que o worker faz diariamente — e **SQL bruto** `SELECT COUNT(*) FROM MAV_CONTEXT_SUPPRESSIONSTATES WHERE RULE_ID='<id>'` → 0; elo 7 `POST /main/dryRunRule` com `sampleEvents` de três eventos → `context.kind === 'sample'`, `notified`/`suppressed` coerentes; elo 8 `POST /main/dryRunMatrix` → `rules[0].policy.suppressionKeyFieldsSource === 'rule'` e o `COUNT(*)` do elo 4 inalterado; papéis: `leitor` em `dryRunMatrix` → 403. Output real de cada elo colado na tabela abaixo
- [ ] Ambiente indisponível (sem login CF/credencial) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato, output esperado concreto e bloqueador; o par não é arquivado com ela aberta

### Cadeia de observação — executada em 2026-09-16 no HANA real

Build com a guarda (`resources.tgz: 8314 bytes`), `mbt build` (binário global) e `cf deploy` exit 0, com o hook `upgrade-all` executando `Executing task "upgrade" on application "mav-ctx-mtx"`. Os quatro apps de pé. Sonda: `scripts/probe-politicas-runtime.js`, injetada por stdin e executada **dentro** do droplet, tenant `90ea880a-45db-4c36-a2c9-59634e2e9715`, adapter `hana` conferido pela própria sonda. Sem overlay: a árvore exercitada é a deployada, e é isso que torna o elo 4 uma prova da DDL nova.

```bash
npm run build && mbt build && cf deploy mta_archives/mav-context-engine_1.0.0.mtar -f
cat scripts/probe-politicas-runtime.js | cf ssh mav-ctx-srv -c "cat > /tmp/probe-politicas.js && cd /home/vcap/app && CDS_ENV=production NODE_ENV=production PROBE_TENANT=<tenant> /home/vcap/deps/0/bin/node /tmp/probe-politicas.js"
```

| Elo | Output real observado |
|---|---|
| 1 chave publicada | `{"field":"eventType","operator":"EQ","value":"probe.user.created","criticality":"LOW","cooldownMinutes":1,"notify":true,"suppressionKeyFields":["actorId"],"sour…` — lido por SQL de `MAV_CONTEXT_RULEVERSIONS` |
| 2 snapshot da matriz | `snapshot v1 com suppressionKeyFields=["actorId"]` — lido de `MAV_CONTEXT_MATRIXVERSIONS` |
| 3 dois atores, dois avisos | `dois atores distintos geraram 2 achados NEW` (`GET /main/Findings` → `["NEW","NEW"]`) |
| 4 **SQL bruto** — estado por atributos | `2 linhas em SUPPRESSIONSTATES (hashes 9acfa8e3a423…, 16d465e65ffb…), 0 em COOLDOWNSTATES` — a tabela nova existe no container do assinante e recebeu uma linha por ator |
| 5 repetição do mesmo ator | `repetição do mesmo ator virou SUPPRESSED (3 achados no total)` |
| 6 **SQL bruto** — expiração e varredura | `2 → 0 linhas; a varredura removeu 2` — com `cooldownMinutes: 1`, após 61 s as duas janelas venceram e `retention.executor` (a MESMA passada diária do worker) as removeu |
| 7 amostra colada | `evaluated=3, notified=2, suppressed=1, kind=sample` — sem tocar `Events` |
| 8 simulação da matriz sem efeito | `matched=3, notified=2, suppressed=1; SUPPRESSIONSTATES 2 → 2` — a contagem do elo 4 não mudou |
| papéis | **não observado** — o `fetch` do Viewer estourou o prazo dentro do droplet (`F8-papeis`). Coberto por TC-POL-23 na suíte, que exercita Viewer → 403 e Admin → 200 |

Fecho da sonda: `OK — supressão por atributos, expiração pela retenção e os dois contextos de simulação observados no HANA real.` A fixture (`…00e2`/`…00e3`/`…00e4`) foi removida pelo `finally`. **Nenhuma `DT-VALIDATION-RUNTIME-PENDING` aberta:** os oito elos da cadeia foram observados; o item de papéis não é elo.

---

## ETAPA 9 — Revisão adversarial da entrega (Complexidade: Média)

**Arquivos:** leitura de tudo que as ETAPAs 1–8 tocaram; escrita só na tabela de findings e, quando a correção for ordinária, no arquivo apontado.

Percorrer, com a suíte verde, as classes do [REVIEW_GUIDE §3](../../process/REVIEW_GUIDE.md) sobre o diff desta entrega: prosa que afirma mais que o código (D1 — em especial a doc de API sobre as duas divergências declaradas e o comentário de `SuppressionStates`), guarda que só existe em comentário, asserção tautológica (TC-POL-22 comparando o simulador com ele mesmo; TC-POL-16 contando um DELETE que não é o de `SuppressionStates`), `grep` de validação que reprova o código certo (D5 — rodar `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_MOTOR_POLITICAS_E_SIMULACAO.md` e corrigir AQUI o que diverge, com finding), consumidor prometido e ausente (`check-exports-sem-consumidor --diff HEAD`), coluna só escrita (`suppressionKeyFieldsOverride` tem leitor em `buildSnapshot`; `suppressionKeyFields` em `buildDefinition`), e a corrida da §3.2 relida contra o código final. Confrontar cada item do PLAN §7 com o `arquivo:linha` da guarda **e** do call site. Registrar cada achado com evidência; corrigir dentro do escopo; o que exigir redecisão segue o master P8.

### Validação da Etapa 9

- [ ] Tabela de findings com ≥ 1 linha `F9-*` (listar as classes percorridas e o que cada uma leu; "nenhum achado" sem o comando que o mediu não é aceito)
- [ ] `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_MOTOR_POLITICAS_E_SIMULACAO.md` → sem problemas
- [ ] `npm test` → 0 falhas após as correções ordinárias

**Runtime:** n/a (only static) — a revisão lê; correções re-rodam as validações das etapas de origem.

---

## ETAPA 10 — Sincronização de registries de dívida, nota de fecho e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/debt/DIVIDAS_REPRESADAS.md` (se houver DT represada), `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + `PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md`, `PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md` (§4.2 e a linha da E2 na §8).

### 10.0 Inventário de `PENDENTE-CONSUMIDOR` — nada é herdado (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/ apps/ tools/ mta.yaml` → cada hit listado aqui com a frente dona.
- [ ] Marcador cuja frente é **esta** entrega, ou cujo par já está em `docs/work/done/`: **consumido** ou **removido** — nunca fica para a próxima.
- [ ] Símbolo novo desta entrega sem consumidor: comentado com `PENDENTE-CONSUMIDOR(<frente>)` + 1 linha de serventia, ou apagado. `node scripts/check-exports-sem-consumidor.js --diff HEAD` → sem saída.

### 10.1 Dívidas resolvidas/descartadas por este PROMPT

- [ ] `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`: seção **dedicada a este PROMPT** com marco de execução (contagens de teste, 12 mutações, oito elos). `DT-CTX-VOCABULARIO-POR-CONECTOR-01` (§27 da CONSOLIDADA, `:817`) **continua aberta**: a E2 não toca enriquecimento do produtor; acrescentar em `§27` a linha "Parte E2 (data): política e simulação contextual em dois contextos entregues — `sampleEvents` e `dryRunMatrix`" sem fechar a DT.
- [ ] `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` e `docs/debt/DIVIDAS_PENDENTES.md`: **REMOVER** só o que fechou por inteiro; atualizar contagens.

### 10.2 Dívidas novas residuais criadas por este PROMPT

- [ ] CONSOLIDADA em seção dedicada + linha na PENDENTES, no mesmo ato — DT nasce nos dois registries.

### 10.3 Nota de fecho e arquivamento

- [ ] Nota de fecho em blockquote no `PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md` ([PLAN_GUIDE §7](../../process/PLAN_GUIDE.md)): entregue e provado, o que a execução ensinou sobre ESTE PLAN, sucessor (`PLAN_CTX_REGRAS_AUTORIA_COMPLETA`, E3, consumindo os oito elos e `EffectivePolicy`). Status → `Executado`.
- [ ] No master: §4.2 "Desdobramento" passa a apontar `done/PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md` e `done/PROMPT_CTX_MOTOR_POLITICAS_E_SIMULACAO.md` com `✅ executada em <data>`; a linha da E2 na §8 (`:350`) recebe `✅ executada em <data>` na coluna Resultado; **o master permanece em `docs/work/`** (cobre E3–E5).
- [ ] Mover o par (somente com as 3 portas atravessadas e sem `DT-VALIDATION-RUNTIME-PENDING` ativa):

  ```bash
  mv docs/work/PROMPT_CTX_MOTOR_POLITICAS_E_SIMULACAO.md docs/work/done/
  mv docs/work/PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md   docs/work/done/
  ```

- [ ] Atualizar links cruzados: `grep -rln "work/PROMPT_CTX_MOTOR_POLITICAS_E_SIMULACAO\|work/PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO" docs/ srv/ test/ | grep -v "/done/"` — para cada hit, trocar o caminho por `docs/work/done/<arquivo>.md`; os links relativos do PLAN arquivado (`../process/`, `../architecture/`, `anexos/`, `done/`) sobem um nível.
- [ ] DoD parcial? **NÃO mover** — nota no cabeçalho: `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`

### Validação da Etapa 10

- [ ] `grep -rn "PENDENTE-CONSUMIDOR(E2)" db/ srv/ mtx/ apps/ tools/` → **0**
- [ ] `grep -c "MOTOR_POLITICAS_E_SIMULACAO" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥ 1; `grep -c "DT-CTX-VOCABULARIO-POR-CONECTOR-01" docs/debt/DIVIDAS_PENDENTES.md` → 1 (continua aberta)
- [ ] Para cada DT nova: `grep -c "DT-<ID>" docs/debt/DIVIDAS_PENDENTES.md` → 1 **e** `grep -c "DT-<ID>" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥ 1
- [ ] `ls docs/work/PROMPT_CTX_MOTOR_POLITICAS_E_SIMULACAO.md` → não existe; `ls docs/work/done/PROMPT_CTX_MOTOR_POLITICAS_E_SIMULACAO.md docs/work/done/PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md` → presentes; `ls docs/work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md` → presente
- [ ] `grep -rln "work/PROMPT_CTX_MOTOR_POLITICAS_E_SIMULACAO" docs/ | grep -v "/done/"` → 0 links quebrados; `npm run gen:index` e `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas, working tree, medições pré-E2, baseline (bloqueador) | Baixa | somente leitura |
| 1 | Schema aditivo + `suppression.js`; unit TC-POL-1/2/3 | Média | `db/schema.cds`, `srv/lib/suppression.js`, `test/lib/test-suppression.js` |
| 2 | Snapshot, política com origem, `matchesOf`, `buildDefinition`; TC-POL-4/5/6/7/9 | Média | `srv/lib/matrices.js`, `srv/lib/rule-definition.js`, `test/lib/test-matrices.js`, `test/lib/test-suppression.js` |
| 3 | Retenção: spec `expiry`+`bulk`, executor, guarda; TC-POL-8/15/16 | Média | `srv/lib/retention.js`, `test/lib/test-retention-coverage.js`, `test/lib/test-retention.js` |
| 4 | Classificador: livro das duas tabelas, arme, `matchesOf`, `opts.matrixId`; TC-POL-10..14, TC-POL-17 | Alta | `srv/lib/classifier.js`, `test/integration/test-suppression-classifier.js` |
| 5 | Erros/bundles/contrato §6, CDS, service (portas, `sampleEvents`, `dryRunMatrix`, restore/copy), packs/sync, OpenAPI | Alta | `srv/lib/errors.js`, `_i18n/*`, `docs/api/00_*`, `srv/service.cds`, `srv/service.js`, `srv/lib/content-packs.js`, `srv/lib/pack-sync.js`, `test/lib/test-pack-sync.js`, `docs/api/openapi/main.v1.json` |
| 6 | Integração TC-POL-18..26 + mutações M-POL-1..12 | Alta | `test/integration/test-simulacao-service.js`, `test/fixtures/packs-politicas/` |
| 7 | Docs: API 01/03, coleção, features, âncoras de parâmetros, ROTEIRO, pitfalls | Baixa | `docs/api/*`, `docs/features/01_*`, `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/ROTEIRO_IMPLEMENTACAO.md`, `docs/standards/pitfalls.md` |
| 8 | Validação consolidada, build + deploy DEV, cadeia §5.2 | Alta | `scripts/probe-politicas-runtime.js` + execução |
| 9 | Revisão adversarial | Média | tabela de findings |
| 10 | Sync de registries, nota de fecho, arquivamento (master fica) | Trivial | registries + este par + master |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10. A ETAPA 3 depende só da 1; as ETAPAs 2 e 3 podem ser executadas em qualquer ordem entre si; as demais são sequenciais. A ETAPA 7 pode começar assim que a 5 estiver verde, em paralelo com a 6.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F0 | 0.3 | Info | Working tree com 4 arquivos `M`: `db/schema.cds`, `srv/lib/classifier.js`, `srv/service.cds`, `srv/service.js`. As regiões alteradas foram medidas com `git diff -U0`: no schema, linhas 701+, 852+, 893+, 1050+, 1063 (IA/registro de objetos); no classifier, só a linha 993 (bloco de agregação). `srv/lib/matrices.js`, `retention.js`, `pack-sync.js` e `content-packs.js` estão limpos | Nenhum: nenhuma região colide com os blocos desta entrega (schema `:265`/`:370`/`:605-621`; classifier `:774-784`, `:853-854`, `:1049-1052`, `:1089-1098`) | Prosseguir com warning; cada bloco relido no turno antes de editar (Diretiva 3) |
| F0-git | 0.1 | Média | **A E1 não está integrada na main.** `git blame -L1282,1282 srv/service.js` → `00000000 (Not Committed Yet)`; `srv/lib/rule-describe.js`, `test/lib/test-rule-contrato.js`, `test/integration/test-rule-contrato-service.js` e `scripts/probe-contrato-runtime.js` estão untracked. O último commit que tocou `srv/service.js` é `2b533ef` (ondas 1-5 da revisão) | Esta entrega edita os mesmos blocos da E1; as duas vão para a main na mesma janela do operador | Prosseguir com warning (o PROMPT autoriza) e registrar `DT-GIT-PREREQ-MOTOR-E1` |
| F0-lint | 0.5 | Média | **O baseline de `npm run lint` estava VERMELHO, e não por esta entrega:** `check-exports-sem-consumidor` acusava `scripts/probe-contrato-runtime.js:108` repetindo como literal o conjunto `AGGREGATE_METRICS` de `srv/lib/aggregate-matcher.js:52`. A sonda nasceu na ETAPA 7 da E1, depois da última rodada de lint daquela entrega, e o par foi arquivado sem a guarda reprovar | Sem correção, a porta 1 do DoD desta entrega herdaria um vermelho alheio e a prova por mutação partiria de base não-verde ([testing.md §6.1](../../standards/testing.md)) | Corrigido no ato, como a própria mensagem da guarda prescreve: a sonda importa a sede do overlay (`require(path.join(OVERLAY, 'srv/lib/aggregate-matcher'))`) e o elo 1 compara o servido com `[...AGGREGATE_METRICS]`. `npm run lint` → exit 0 |
| F0-hash | 0.4 | Info | Constantes de retrocompatibilidade medidas contra o código pré-E2: `HASH_PRE_E2=0db0f2c64f4348ded0300aef76642587a84869dd1ea99a2feaa2d2c35a3713e0`; `DEF_PRE_E2={"field":"eventType","operator":"EQ","value":"a","criticality":"HIGH","cooldownMinutes":30,"notify":true,"sources":[]}`; `DEF_ARVORE_PRE_E2={"when":{"field":"eventType","op":"eq","value":"a"},"criticality":"HIGH","cooldownMinutes":30,"notify":true,"sources":[]}` | São o que TC-POL-5 e TC-POL-7 afirmam depois da mudança | Gravadas nas suítes como constantes literais |
| F1-ret | 1 | Info | `node test/lib/test-retention-coverage.js` → `FAIL TC-RET-1a: entidade(s) sem decisão de retenção: mav.context.SuppressionStates`, exit 1 — previsto pelo PROMPT: a guarda enxerga a entidade nova antes de a ETAPA 3 declarar a spec | Nenhum: a falha É a guarda funcionando; fecha na ETAPA 3 | Nenhuma nesta etapa; conferido verde na validação da ETAPA 3 |
| F1-fixture | 1 | Baixa | TC-POL-3 reprovou na primeira execução por defeito da **fixture**, não do código: as recusas de forma e de duplicata usavam a chave `"a"`, que não está no vocabulário de teste, então `assertKeyFields` saía por `detail_suppression_key_unknown` antes de alcançar o ramo que o caso queria provar — dois dos seis fragmentos nunca eram exercitados | Caso passaria a existir sem cobrir o que promete (asserção que mede outro ramo) | Fixtures trocadas para chaves do próprio vocabulário (`actorId`), isolando forma → duplicata → vocabulário; comentário explicando por que as chaves são do `VOC`. Suíte: `OK — 3 caso(s), nenhum falhou.` |
| F2-csn | 2 | Info | `node test/lib/test-suppression.js` → 4 verdes e `FAIL TC-POL-9: o tipo MainService.EffectivePolicy não existe no CSN`, exit 1 — previsto pelo PROMPT: o tipo OData nasce na ETAPA 5 | Nenhum: o caso é a guarda de paridade entre a projeção e o contrato servido; fecha na ETAPA 5 | Nenhuma nesta etapa; conferido verde na validação da ETAPA 5 |
| F2-hash | 2 | Info | `TC-POL-5` comparou o snapshot de vínculos sem chave com `HASH_PRE_E2` (medido na ETAPA 0.4 contra o código pré-E2) e bateu: `0db0f2c6…13e0`. `test-matrices.js` → 26 casos, nenhum falhou; `test-rule-dsl.js` (TC-DSL-12, snapshot v1 byte a byte) verde | Confirma a Diretiva 2: a chave nova não muda o hash de nenhuma matriz já publicada | Nenhuma |
| F4-publish | 4 | Média | **Dependência de etapa que o PROMPT ordenou errado:** TC-POL-12 (override `[]`, ETAPA 4) só passa se `publishMatrixVersion` trouxer `suppressionKeyFieldsOverride` no SELECT dos vínculos — e essa linha estava na ETAPA 5.4. Sem ela o override nunca chega ao snapshot, e o classificador lê uma política que o cliente configurou e o publish jogou fora | O caso reprovou na primeira execução com a matriz A avisando os dois atores | Uma linha de `srv/lib/pack-sync.js:161` antecipada da ETAPA 5 para a 4; a ETAPA 5 apenas confirma a contagem. Registrado porque a ordem do PROMPT estava errada, não a implementação |
| F4-ordem | 4 | Média | **Três asserções minhas mediam o acaso, não o contrato.** Elas afirmavam QUAL evento avisa e qual é suprimido, mas os achados de um lote nascem todos com o mesmo `detectedAt` (o `cds_now` da execução) e o SELECT de pendentes de `classifyPending` (`srv/lib/classifier.js:853-856`) **não declara `orderBy`** — a ordem é a que o banco quiser | Casos verdes ou vermelhos por plano de execução do banco, não por comportamento. Não é defeito de produção: o contrato é "a primeira ocorrência de cada CHAVE avisa", e qual delas chegou primeiro é indiferente | Asserções trocadas por CONTAGEM por chave (`contarStatus`), que é ordem-independente e afirma a propriedade certa: com chave por ator, cada ator tem exatamente 1 `NEW` e 1 `SUPPRESSED`; sem chave, 1 `NEW` e 2 `SUPPRESSED` no total. O comentário do helper registra o porquê |
| F5-i18n | 5 | Média | **A guarda anti-órfã de fragmentos (`TC-I18N-3d`) reprovou o desenho, e tinha razão.** Ela exige `msg('detail_*')` **literal** em `srv/` para cada fragmento do bundle; os quatro de supressão chegavam por variável (`msg(e.fragment)`), porque `suppression.js` carregava a chave de bundle dentro do erro | Quatro fragmentos pareceriam órfãos para sempre, e a guarda perderia o sentido se fosse relaxada para aceitá-los | Corrigido no DESENHO, não na guarda: `SuppressionKeyError` passa a carregar uma **razão de domínio** (`not_array`, `too_many`, `unknown`, `duplicate`) e a tradução vive no service, num mapa `FRAGMENTO_DA_CHAVE` com os quatro `msg('detail_suppression_key_*')` literais. Lib pura deixa de conhecer nomes de bundle — é melhor fronteira do que a original. `test-messages.js` → 9 casos verdes |
| F5-select | 5 | Baixa | `TC-F5-5b` (`test/lib/test-pack-sync.js:273`) lê o SELECT do sync procurando **uma única linha** com `.columns(…'ruleKey'…'origin'…)` e exigindo nela toda a `CONTENT_FIELDS`. Ao acrescentar `suppressionKeyFields` eu quebrei a chamada em duas linhas, e a guarda passou a não ver `definition`, `connectorType` nem o campo novo | Falso positivo de "diff eterno"; a suíte de pack reprovou | `.columns(...)` reunido numa linha só. `test-pack-sync.js` → 28 casos verdes. A fragilidade da guarda (depender de formatação) fica registrada para quem a revisar |
| F6-install | 6 | **Alta** | **Defeito real, e reincidência de uma classe já conhecida:** a action `installContentPack` (`srv/service.js:1978-2030`) monta um bloco de conteúdo PRÓPRIO, separado do `toCreate` do `pack-sync.js` — e o PLAN/PROMPT só mapearam o caminho do sync. Sem a correção, regra instalada por pack nascia com `suppressionKeyFields` NULL: o catálogo pedia um aviso por ator e o tenant detectava com um aviso por regra. O comentário de `:1997-2001` registra que **o mesmo já aconteceu com `definition`** ("era o install que divergia") | Política do catálogo silenciosamente perdida na instalação — o modo de falha que a ADR-0022 chama de pior, porque tudo parece verde | O campo entrou no bloco `conteudo` (que alimenta a linha **e** o `buildDefinition` da v1) e no INSERT com `packs.normalizeValue`. TC-POL-26 pega: reprovou com `null` antes da correção e passou depois |
| F6-mutacao | 6 | Média | Duas das doze mutações que EU redigi no PROMPT (M-POL-8 e M-POL-9) usavam identificadores inexistentes (`vivosPorRegra`, `gravouNaSimulacao`): derrubariam a suíte por `ReferenceError`, provando só que o arquivo foi editado — a auto-aprovação clássica da prova por mutação | Duas mutações valeriam como prova sem discriminar comportamento nenhum | Reescritas como mutações semânticas antes de rodar: M-POL-8 descarta os overrides congelados (o efeito de ler o vínculo vivo), M-POL-9 faz a simulação gravar em `SuppressionStates`. As duas caem em TC-POL-21 por comportamento |
| F6-403 | 6 | Baixa | TC-POL-23 esperava `code: 'FORBIDDEN'` para o Viewer em `dryRunMatrix`; o CAP devolve `'403'` | Caso reprovava por expectativa errada, não por defeito | Expectativa corrigida para `'403'` |
| F8-refmap | 8 | Média | **A suíte COMPLETA acusou o que nenhuma etapa isolada via** (o mesmo padrão que a E1 registrou como F6): `test/lib/test-referential-map.js` reprovou com `TC-GRD-13: aresta(s) sem decisão no mapa: SuppressionStates.rule → Rules; .source → Sources; .matrix → RuleMatrices`. O PROMPT previu a guarda de **retenção** para a entidade nova, mas não a de **integridade referencial** — que exige decisão explícita para toda associação a um pai gravável | Sem a decisão, excluir uma fonte, regra ou matriz encontraria estado órfão, e a guarda seguiria vermelha | As três arestas classificadas como `LIMPA`, o mesmo modo da tabela irmã `CooldownStates` e pelo mesmo motivo (estado que a próxima detecção refaz; bloquear a exclusão do cadastro por causa dele seria prender o cadastro a algo descartável). `LIMPA` já tem executor (`srv/lib/referential-integrity.js:229` e `:265`), então a decisão não é inerte. Suíte verde |
| F8-csn | 8 | Baixa | A sonda foi redigida carregando `srv/service.cds`, e o droplet **não tem `.cds`**: o app roda do build, com o modelo compilado em `srv/csn.json` (pitfall "CAP roda de gen/srv, não de srv/"). A sonda da E1 não esbarrou nisso porque usava overlay com a árvore-fonte injetada; esta entrega tem DDL e roda contra a árvore deployada | Primeira execução abortou com `Couldn't find a CDS model for '/home/vcap/app/srv/service.cds'` | Sonda passou a linkar do CSN compilado (`cds.linked(cds.compile.for.nodejs(JSON.parse(fs.readFileSync('srv/csn.json'))))`), preservando a regra de linkar ANTES do connect |
| F8-papeis | 8 | Baixa | A verificação acessória de papéis (Viewer → 403 em `dryRunMatrix`) estourou o prazo do `fetch` dentro do droplet, nas duas execuções. Na primeira ela vinha ANTES do elo 6 e impediu que ele rodasse — o elo de SQL bruto mais importante da entrega | Elo 6 não observado na primeira tentativa | Reordenada para depois do elo 6 e isolada em `try/catch` com prazo curto: verificação acessória não pode custar um elo de estado. O comportamento está coberto por TC-POL-23 (Viewer → 403, Admin → 200) na suíte. A causa do timeout no droplet fica registrada como observação, sem DT: não é caminho de produto |
| F8-ativa | 8 | Info | O elo 8 da sonda rodou com a matriz **ativa** (`active: true`), e não inativa como o PLAN §5.2 descreve: a mesma fixture precisa estar ativa para o elo 3 classificar de verdade | Nenhum: o que o elo 8 prova é que a simulação não grava, e isso independe da ativação | O caso da matriz **inativa** é TC-POL-21 na suíte, que simula antes de ativar e compara as quatro contagens de estado |
| F9-tcpol17 | 9 | Média | **ID de teste prometido sem sede:** o PLAN §5.1 e o PROMPT declaram `TC-POL-17 (TC-MRA-19)`, mas `grep -r "TC-POL-17" test/` não devolvia nada — o compromisso é re-executar seis casos existentes do fecho de agregados, e quem procurasse o id no repositório não acharia o que o prova. É a classe D1 aplicada a um identificador de caso | Rastreabilidade quebrada: um aceite do master apontava para o vazio | Comentário de rastreabilidade no cabeçalho de `test/integration/test-aggregate-flow.js`, nomeando os seis casos (TC-AGG-12/16/18, TC-EXA-6/7/7b) e dizendo por que a E2 não cria caso novo ali. `grep -c "TC-POL-17"` → 2; a suíte segue com 34 casos verdes |
| F9-d5 | 9 | Baixa | `check-prompt-validacoes --prompt` (classe D5) acusou uma validação **minha** que reprovava o que a própria entrega produziu: a ETAPA 1 declarava `grep -c "check('TC-POL-" test/lib/test-suppression.js` → 3, mas a ETAPA 2 acrescenta TC-POL-7 ao mesmo arquivo, e o estado final é 4 | Quem rodasse o checklist ao final veria vermelho no código certo — exatamente o que ensina a equipe a ignorar a validação | Número corrigido para 4, com a razão escrita na própria linha (a contagem é a do estado FINAL, e TC-POL-9 usa `checkAsync`). A guarda passou a devolver `OK — as validações … conferem com a árvore de hoje` |
| F9-classes | 9 | Info | Classes percorridas e o que cada uma mediu: **D1** (prosa > código) — `dryRunRule` e `dryRunMatrix` têm **0** ocorrências de `INSERT\|UPDATE(\|UPSERT\|DELETE` e `simularSupressao` **0** de `db.\|await`, então "não persiste nada" se verifica; a tabela de divergências declaradas casa com o código (`Date.parse(row.occurredAt)` na simulação × `ledger.arm(ckey, now,…)` no classificador). **Guarda só em comentário** — `matchesOf` tem call site nos dois lados (1 em `classifier.js`, 1 em `service.js`). **Asserção tautológica** — TC-POL-22 lê uma ponta da action e a outra de `Findings` gravados por `classifyPending`, com anti-vacuidade (`achados.length > 0`); TC-POL-16 filtra o DELETE pelo nome da entidade. **Consumidor ausente** — `check-exports-sem-consumidor --diff HEAD` verde sobre 96 arquivos tocados. **Coluna só escrita** — `suppressionKeyFields` tem leitor em 4 libs, `suppressionKeyFieldsOverride` em `matrices.js` (3 pontos) e `pack-sync.js`. **Corrida §3.2** — os quatro elementos existem: UPSERT por PK (`classifier.js:1132`), carga só das vigentes (`:803`), DELETE único com predicado (`retention.js:501`), corte "agora" (`:648`) | — | Dois achados corrigidos (acima); os demais itens conferidos sem alteração |
| F0-base | 0.5 | Info | Baseline do HEAD + working tree: `npm test` → **72 suíte(s): 71 pass, 0 fail, 1 skip** em 94,8 s, exit 0 (o skip é `test-ai-e2e.js`, que exige `AI_E2E=1` + `AICORE_KEY`); `npm run lint` → exit 0 **após** o F0-lint; `npm run lint:docs` → exit 0 | Referência para a ETAPA 8 | Anotado |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-GIT-PREREQ-MOTOR-E1 | 0.1 | A entrega E1 (`PLAN/PROMPT_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO`, arquivada em `docs/work/done/`) está no working tree e **não** na main: `git blame -L1282,1282 srv/service.js` → `00000000 (Not Committed Yet)`, e quatro arquivos dela seguem untracked. Gatilho para fechar: o operador integrar E1 e E2 na main; conferir com `git blame -L<linha do helper>,+1 srv/service.js` sem `00000000` | Alta | Operações git são exclusivas do operador ([PROMPT_GUIDE §7.2](../../process/PROMPT_GUIDE.md)); o PROMPT não commita nem propõe commit. A dívida existe para que a integração das duas entregas não seja esquecida, já que ambas editam os mesmos blocos |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> Entrega CRÍTICA. NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO (persistência transacional nova, caminho do worker de classificação e de retenção, contrato entre serviços).

### Resumo de mudanças (factual)

- Tabela nova `SuppressionStates` com PK `(rule, source, matrix, attributeHash)` e coluna `suppressUntil`; colunas novas `Rules.suppressionKeyFields` e `MatrixRules.suppressionKeyFieldsOverride`.
- O classificador carrega o livro de `CooldownStates` e de `SuppressionStates` (vigentes) por fonte, decide a chave pela política efetiva e arma por `UPSERT` na tabela correspondente; a travessia da matriz passa por `matchesOf`.
- A retenção diária apaga `SuppressionStates` com `suppressUntil < agora` num único `DELETE` com predicado (`bulk`).
- `dryRunRule` aceita `sampleEvents` e devolve `notified`, `suppressed`, `policy`, `context`; `dryRunMatrix` simula a matriz publicada numa fonte pela elegibilidade do motor, em estado efêmero.
- `suppressionKeyFields` é conteúdo (`CONTENT_FIELDS`), viaja em `RuleVersions.definition` e no snapshot da matriz; o override viaja no snapshot só quando presente.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Tabela | `MAV_CONTEXT_SUPPRESSIONSTATES` (`db/schema.cds`, entidade `SuppressionStates`) | existe no container do tenant, com 5 colunas | `SELECT COLUMN_NAME FROM SYS.TABLE_COLUMNS WHERE TABLE_NAME='MAV_CONTEXT_SUPPRESSIONSTATES'` → `RULE_ID, SOURCE_ID, MATRIX_ID, ATTRIBUTEHASH, SUPPRESSUNTIL` |
| Coluna | `MAV_CONTEXT_RULES.SUPPRESSIONKEYFIELDS` | `NVARCHAR(1000)`, nula nas regras existentes | `SELECT COUNT(*) FROM MAV_CONTEXT_RULES WHERE SUPPRESSIONKEYFIELDS IS NOT NULL` → só as regras configuradas |
| Função | `matrices.effectiveSuppressionKeyFields` (`srv/lib/matrices.js`) | `[]` para override `[]`; chave da regra para override nulo | `node -e "const m=require('./srv/lib/matrices');console.log(JSON.stringify(m.effectiveSuppressionKeyFields({suppressionKeyFields:['actorId'],suppressionKeyFieldsOverride:[]})), JSON.stringify(m.effectiveSuppressionKeyFields({suppressionKeyFields:['actorId']})))"` → `[] ["actorId"]` |
| Caminho | arme em `classifyPending` (`srv/lib/classifier.js`, `UPSERT.into(SUPPRESSIONS)`) | uma linha por (regra, fonte, matriz, hash) com `SUPPRESSUNTIL` futuro após achado notificável | `SELECT RULE_ID, ATTRIBUTEHASH, SUPPRESSUNTIL FROM MAV_CONTEXT_SUPPRESSIONSTATES WHERE SOURCE_ID='<fonte>' ORDER BY SUPPRESSUNTIL DESC` |
| Caminho | retenção `unit: 'expiry'` (`srv/lib/retention.js`, entrada `SuppressionStates`) | linhas vencidas somem na passada; vigentes ficam | `SELECT COUNT(*) FROM MAV_CONTEXT_SUPPRESSIONSTATES WHERE SUPPRESSUNTIL < CURRENT_UTCTIMESTAMP` → 0 logo após o job `RETENTION` |
| Action | `dryRunMatrix` (`srv/service.js`) | 200 com `inScope`, `rules[*].policy.*Source`; nenhuma escrita | `POST /main/dryRunMatrix {"matrix":"<m>","source":"<s>","maxEvents":100}` e `SELECT COUNT(*) FROM MAV_CONTEXT_SUPPRESSIONSTATES` antes/depois iguais |
| Action | `dryRunRule` com `sampleEvents` | `context.kind = "sample"`, `evaluated` = itens colados, `Events` não lido | `POST /main/dryRunRule {"definition":"…","sampleEvents":"[{\"eventType\":\"x\",\"actorId\":\"a\"}]"}` → `evaluated: 1` |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| — | `db.run(UPSERT…)` e `db.run(DELETE…)` do `@sap/cds` | retorno do `UPSERT` ignorado (como em `classifier.js:1092`); o do `DELETE` passa por `affectedRows` (`retention.js:475`), já auditado pela frente de retenção | `srv/lib/job-queue.js` (`affectedRows`) |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| Dois atores distintos, o segundo vira `SUPPRESSED` | `effectiveSuppressionKeyFields` devolveu `[]` (override `[]` lido como herdar, ou chave não chegou ao snapshot — `frozenSuppressionKeyFields`/`buildDefinition`) |
| `SuppressionStates` cresce sem parar | spec sem `unit: 'expiry'`, executor sem o ramo, ou job `RETENTION` não rodando (`Jobs` sem `COMPLETED` recente) |
| Aviso duplicado logo após a varredura diária | rearme não é `UPSERT` por PK, ou o DELETE perdeu o predicado (`bulk` removido) |
| `dryRunMatrix` diverge de `classifyPending` | `matchesOf` não é a travessia dos dois lados, ou o handler leu vínculo vivo em vez do snapshot |
| `dryRunRule` com `sampleEvents` devolve `evaluated` da fonte | o bloco de contexto não desviou da consulta (`eventosDaJanela` chamado mesmo com amostra) |
| Deploy verde e tabela ausente no tenant | `resources.tgz` fora do build (pitfall registrado) — `scripts/check-build-resources.js` |

### Comandos de smoke profundo

```bash
# 1) tabela e colunas no container do tenant (hdb via cf ssh, runbook §4)
SELECT COLUMN_NAME, DATA_TYPE_NAME FROM SYS.TABLE_COLUMNS WHERE TABLE_NAME='MAV_CONTEXT_SUPPRESSIONSTATES' ORDER BY POSITION;
# 2) estado por atributos de uma fonte
SELECT RULE_ID, MATRIX_ID, ATTRIBUTEHASH, SUPPRESSUNTIL FROM MAV_CONTEXT_SUPPRESSIONSTATES WHERE SOURCE_ID='<fonte>' ORDER BY SUPPRESSUNTIL DESC;
# 3) resíduo vencido (deve ser 0 logo após a varredura)
SELECT COUNT(*) FROM MAV_CONTEXT_SUPPRESSIONSTATES WHERE SUPPRESSUNTIL < CURRENT_UTCTIMESTAMP;
# 4) última varredura de retenção do tenant
SELECT ID, STATUS, MODIFIEDAT, PAYLOAD FROM MAV_CONTEXT_JOBS WHERE KIND='RETENTION' ORDER BY MODIFIEDAT DESC LIMIT 3;
# 5) simulação sem efeito (contagem antes/depois)
SELECT COUNT(*) FROM MAV_CONTEXT_SUPPRESSIONSTATES;   # depois: POST /main/dryRunMatrix e repetir
```

### Cobertura runtime conhecida

- **Suíte default:** TC-POL-10..14 (classificação com atributos, legado, override `[]`, duas matrizes, mudança de política), TC-POL-15/16 (varredura e corrida), TC-POL-18..26 (simulações, portas, cópias, pack), TC-M7/TC-M24 (classificador existente), TC-AGG-12/16/18 e TC-EXA-6/7/7b (fecho de agregados).
- **Opt-in / E2E:** nenhum; a cadeia da ETAPA 8 é a prova no HANA real.
- **Smoke manual obrigatório:** os elos 4 e 6 (SQL bruto no HDI do tenant) — o SQLite da suíte não prova o `UPSERT` por PK composta nem o `DELETE` em lote no HANA.
