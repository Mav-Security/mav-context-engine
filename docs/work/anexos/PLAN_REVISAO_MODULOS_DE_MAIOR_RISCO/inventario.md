# Inventário da §2 conferido na cópia congelada (ETAPA 1 do PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO)

Os 101 arquivos do perímetro da §2 conferidos um a um na cópia congelada: linhas, último commit, numstat da working tree e churn, com a divergência de rótulo e atribuição anotada (ETAPA 1).
# item	repo	arquivo	linhas	git	commit	numstat	confere	plan_cita

1	backend	srv/service.js	2896	M	a9b1e5c 2026-09-03	197/3	confere	2.896 linhas; commit a9b1e5c (done/PROMPT_CTX_IA_CONVERSA, arquivado nesse commit); working tree +197/−3; churn 19 (git log --since=2026-07-01 → 19)
2	backend	srv/ai-service.js	1708	M	aa93281 2026-09-09	386/13	confere	1.708 linhas; commit aa93281; working tree +386/−13; +505 líquidas desde a revisão de 2026-09-07 (git diff --numstat 03eb503 -- srv/ai-service.js → 527/22)
2	backend	srv/ai-service.cds	319	M	aa93281 2026-09-09	42/3	confere	319 linhas; commit aa93281; working tree +42/−3
2	backend	srv/lib/ai/metering.js	148	-	4e0b418 2026-09-02	-	confere	148 linhas; commit 4e0b418 (done/PROMPT_CTX_IA_FUNDACAO, arquivado nesse commit)
3	backend	srv/lib/ai/context-builder-scoped.js	1423	M	03eb503 2026-09-08	9/5	confere	1.423 linhas; commit 03eb503 (done/PROMPT_CTX_COPILOT_REFINO); working tree +9/−5
4	backend	srv/lib/ai/analysis-planner.js	946	-	03eb503 2026-09-08	-	confere	946 linhas; commit 03eb503
5	backend	srv/lib/classifier.js	1110	M	4e0b418 2026-09-02	93/42	confere	1.110 linhas; commit 4e0b418; working tree +93/−42; churn 7 (→ 7)
6	backend	srv/lib/rule-definition.js	135	M	544025b 2026-09-01	17/5	confere	135 linhas; commit 544025b; working tree +17/−5
7	backend	srv/lib/extract/exporter.js	741	-	9d73a7d 2026-08-14	-	confere	741 linhas; último toque 9d73a7d (done/PROMPT_CTX_QUALIDADE_ESTATICA, arquivado nesse commit)
7	backend	srv/lib/extract/janitor.js	328	-	02a52e1 2026-08-19	-	confere	328 linhas; commit 02a52e1 (done/PROMPT_CTX_ARQUIVO_RETENCAO, arquivado nesse commit)
7	backend	srv/connectors/archive.js	527	-	afd2636 2026-08-23	-	confere	527 linhas; último toque afd2636, 2 linhas (git show --numstat --format= afd2636 -- srv/connectors/archive.js → 1/1)
8	backend	srv/lib/retention.js	633	M	a9b1e5c 2026-09-03	16/1	confere	633 linhas; commits a9b1e5c, aa93281 (sem dizer qual arquivo); working tree +16/−1
8	backend	srv/lib/referential-integrity.js	289	M	aa93281 2026-09-09	9/0	confere	289 linhas; commits a9b1e5c, aa93281; working tree +9/0
9	backend	mtx/sidecar/lib/lifecycle.js	217	-	4e0b418 2026-09-02	-	confere	217 linhas; commit 4e0b418
9	backend	mtx/sidecar/lib/platform.js	206	-	691adad 2026-08-21	-	confere	206 linhas; commit 691adad
9	backend	mtx/sidecar/lib/ai-rg.js	119	-	4e0b418 2026-09-02	-	confere	119 linhas; commit 4e0b418
9b	backend	srv/lib/errors.js	966	M	a9b1e5c 2026-09-03	32/0	confere	966 linhas; commit a9b1e5c; working tree +32/0; churn 17 (→ 17)
9c	backend	db/schema.cds	1133	M	03eb503 2026-09-08	24/0	confere	1.133 linhas; commit 03eb503; working tree +24/0; churn 20 (→ 20)
9d	backend	srv/worker/loop.js	325	-	fa9a669 2026-08-15	-	confere	325 linhas; commit fa9a669 (done/PROMPT_CTX_OBSERVABILIDADE_WORKER)
9d	backend	srv/worker/index.js	204	-	fa9a669 2026-08-15	-	confere	204 linhas; commit fa9a669
9d	backend	srv/worker/health.js	72	-	fa9a669 2026-08-15	-	confere	72 linhas; commit fa9a669
9d	backend	srv/lib/job-queue.js	341	-	02a52e1 2026-08-19	-	confere	341 linhas; commit 02a52e1
9e	backend	srv/connectors/push.js	254	-	0c4d8b4 2026-08-19	-	confere	254 linhas; commit 0c4d8b4 (arquiva done/PROMPT_CTX_WATCHDOG_SILENCIO e cria PROMPT_CTX_INGESTAO_S4_PUSH)
9e	backend	srv/lib/platform-reader.js	255	-	4e0b418 2026-09-02	-	confere	255 linhas; commit 4e0b418
9f	backend	srv/lib/credit.js	320	-	4e0b418 2026-09-02	-	confere	320 linhas; commits 4e0b418 (ADMIN_CONSUMO) e 691adad (CREDITO_CONSUMO), sem dizer qual arquivo
9f	backend	srv/lib/tenant-plan.js	155	-	691adad 2026-08-21	-	confere	155 linhas; commits 4e0b418 e 691adad
9g	backend	srv/connectors/normalize.js	1024	-	a9b1e5c 2026-09-03	-	confere	1.024 linhas; commit a9b1e5c (done/PROMPT_CTX_IA_CONVERSA)
9g	backend	srv/connectors/watchdog.js	299	M	afd2636 2026-08-23	10/2	confere	sem linhas nem commit (entra como consumidor watchdog.js:159-163 do recorte); a §2 não declara working tree para ele
9h	backend	srv/connectors/check.js	357	-	4e0b418 2026-09-02	-	confere	357 linhas; commit 4e0b418 (done/PROMPT_CTX_INGESTAO_CF_EVENTS)
9i	backend	scripts/run-all-tests.js	181	-	7f636a7 2026-08-06	-	confere	181 linhas; commit 7f636a7 (done/PROMPT_CTX_FUNDACAO)
9i	backend	test/integration/test-cud-guardrails.js	854	-	4e0b418 2026-09-02	-	confere	854: o 2º número do item, que a §2 põe no 'bloco de boot das 24 suítes', é o wc -l do molde; âncora :57-67 confere (de const cds = require até o fecho do catch com process.exit(42)); commit não citado
9i	backend	test/integration/zz-skeptic-cachelag.js	140	-	afd2636 2026-08-23	-	confere	140 linhas; irmãos do afd2636
9i	backend	test/lib/test-lob-predicate-guard.js	122	-	afd2636 2026-08-23	-	confere	122 linhas; irmãos do afd2636
9i	backend	test/lib/test-error-contract-sync.js	249	-	f845cf9 2026-08-18	-	confere	249 linhas; irmãos do f845cf9 (done/PROMPT_CTX_GUARDS_COBERTURA)
9i	backend	test/lib/test-env-registry.js	212	M	f845cf9 2026-08-18	5/1	confere	212 linhas; irmãos do f845cf9; 'na working tree' (sem numstat)
9i	backend	docs/standards/testing.md	164	-	03eb503 2026-09-08	-	confere	164 linhas; commit 03eb503 (done/PROMPT_CTX_COPILOT_REFINO)
9j	backend	scripts/lint-adr-principle.js	160	-	544025b 2026-09-01	-	confere	160 linhas; irmãos do 544025b
9j	backend	scripts/lint-doc-links.js	215	-	544025b 2026-09-01	-	confere	215 linhas; irmãos do 544025b
9j	backend	scripts/gen-index.js	208	-	7f636a7 2026-08-06	-	confere	208 linhas; origem done/PROMPT_CTX_FUNDACAO sem hash (7f636a7 é o commit que arquiva esse PROMPT)
9j	backend	scripts/gen-openapi.js	88	-	a9b1e5c 2026-09-03	-	confere	88 linhas; origem done/PROMPT_CTX_IA_CONVERSA sem hash (a9b1e5c é o commit que arquiva esse PROMPT)
9j	backend	scripts/check-build-resources.js	64	-	923ff98 2026-08-19	-	confere	64 linhas; commit 923ff98
9j	backend	scripts/medir-risco-revisao.js	353	??		-	confere	353 linhas; 'este PLAN, fora do HEAD'
9k	backend	docs/api/requests/ia.http	220	M	aa93281 2026-09-09	27/0	confere	220 linhas; commits aa93281 e a9b1e5c; working tree
9k	backend	docs/api/07_IA_Copiloto.md	332	M	aa93281 2026-09-09	26/4	confere	332 linhas; commits aa93281 e a9b1e5c; working tree
9k	backend	docs/runtime/ENVIRONMENT_PARAMS.md	96	M	a9b1e5c 2026-09-03	3/0	confere	96 linhas; commits aa93281 e a9b1e5c; working tree
9k	backend	docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md	467	M	aa93281 2026-09-09	64/23	confere	467 linhas; commits aa93281 e a9b1e5c; working tree
9k	backend	docs/debt/DIVIDAS_PENDENTES.md	71	M	aa93281 2026-09-09	5/2	confere	71 linhas; commits aa93281 e a9b1e5c; working tree
9k	backend	docs/work/done/PROMPT_CTX_COPILOT_MANUTENCAO_CONVERSAS.md	533	??		-	confere	sem linhas nem commit; linkado como done/ (na cópia, só na working tree: o done/ está ?? e docs/work/PROMPT_CTX_COPILOT_MANUTENCAO_CONVERSAS.md aparece como ' D')
9k	backend	docs/work/done/PROMPT_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO.md	628	??		-	confere	sem linhas nem commit
9k	backend	docs/work/done/PROMPT_CTX_COPILOT_BIFURCAR_CONVERSA.md	451	??		-	confere	sem linhas nem commit
9k	backend	docs/work/PROMPT_CTX_AFINIDADE_CONECTOR_POR_REGRA.md	673	??		-	confere	sem linhas nem commit
9l	backend	srv/lib/notify/digest.js	602	-	e0c2ac8 2026-08-15	-	confere	602 linhas; commit e0c2ac8 (done/PROMPT_CTX_OCP_MOTOR, arquivado nesse commit)
9l	backend	srv/connectors/ingest.js	124	-	afd2636 2026-08-23	-	confere	124 linhas; irmãos do afd2636
10	shell	apps/ctx-onboarding/webapp/controller/Wizard.controller.js	1431	-	4575a41 2026-09-07	-	confere	1.431 linhas; commit 4575a41
10	shell	apps/ctx-onboarding/webapp/service/Api.js	272	-	cde3938 2026-09-02	-	confere	272 linhas; commit cde3938
10	shell	apps/ctx-onboarding/webapp/view/Wizard.view.xml	704	-	4575a41 2026-09-07	-	confere	704 linhas; commit 4575a41
10	shell	apps/ctx-onboarding/webapp/model/models.js	187	-	4575a41 2026-09-07	-	confere	187 linhas; commit 4575a41
10	shell	apps/ctx-onboarding/webapp/view/fragments/AddTargetDialog.fragment.xml	54	-	cde3938 2026-09-02	-	confere	54 linhas; commit cde3938
10	shell	apps/ctx-onboarding/webapp/view/fragments/DestinationRecipe.fragment.xml	101	-	cde3938 2026-09-02	-	confere	101 linhas; commit cde3938
10	shell	apps/ctx-onboarding/webapp/view/fragments/TypeSources.fragment.xml	42	-	cde3938 2026-09-02	-	confere	42 linhas; commit cde3938
10	shell	apps/ctx-onboarding/webapp/i18n/i18n.properties	232	-	4575a41 2026-09-07	-	confere	232 linhas; commit 4575a41
11	shell	apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js	1138	-	de6b887 2026-09-06	-	confere	1.138 linhas; commits de6b887, f3c76e6, cde3938, 19141e3 (sem dizer qual arquivo)
11	shell	apps/ctx-matrices/webapp/controller/MatrixList.controller.js	297	-	f3c76e6 2026-09-04	-	confere	297 linhas; mesmos 4 commits
11	shell	apps/ctx-matrices/webapp/service/Backend.js	233	-	cde3938 2026-09-02	-	confere	233 linhas; mesmos 4 commits
11	shell	apps/ctx-matrices/webapp/model/Lifecycle.js	105	-	cde3938 2026-09-02	-	confere	105 linhas; mesmos 4 commits
11	shell	apps/ctx-matrices/webapp/view/MatrixObjectPage.view.xml	717	-	f3c76e6 2026-09-04	-	confere	717 linhas; mesmos 4 commits
11	shell	apps/ctx-matrices/webapp/view/MatrixList.view.xml	240	-	19141e3 2026-09-06	-	confere	240 linhas; mesmos 4 commits
11	shell	apps/ctx-matrices/webapp/view/fragments/AddTargetDialog.fragment.xml	40	-	cde3938 2026-09-02	-	confere	487 linhas no total dos 7 fragmentos (soma medida: 487)
11	shell	apps/ctx-matrices/webapp/view/fragments/CreateMatrixDialog.fragment.xml	86	-	cde3938 2026-09-02	-	confere	487 linhas no total dos 7 fragmentos
11	shell	apps/ctx-matrices/webapp/view/fragments/EditBindingDialog.fragment.xml	127	-	f3c76e6 2026-09-04	-	confere	487 linhas no total dos 7 fragmentos
11	shell	apps/ctx-matrices/webapp/view/fragments/LinkRulesDialog.fragment.xml	58	-	cde3938 2026-09-02	-	confere	487 linhas no total dos 7 fragmentos
11	shell	apps/ctx-matrices/webapp/view/fragments/LinkSourcesDialog.fragment.xml	43	-	cde3938 2026-09-02	-	confere	487 linhas no total dos 7 fragmentos
11	shell	apps/ctx-matrices/webapp/view/fragments/PublishMatrixDialog.fragment.xml	68	-	cde3938 2026-09-02	-	confere	487 linhas no total dos 7 fragmentos
11	shell	apps/ctx-matrices/webapp/view/fragments/RollbackMatrixDialog.fragment.xml	65	-	cde3938 2026-09-02	-	confere	487 linhas no total dos 7 fragmentos
11	shell	apps/ctx-matrices/webapp/i18n/i18n.properties	336	-	19141e3 2026-09-06	-	confere	336 linhas; mesmos 4 commits
12	shell	apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js	878	-	146810e 2026-09-10	-	confere	878 linhas; commit 146810e de 2026-09-10
12	shell	apps/ctx-rules/webapp/controller/RulesList.controller.js	515	-	146810e 2026-09-10	-	confere	515 linhas; commit 146810e
12	shell	apps/ctx-rules/webapp/model/backend.js	246	-	146810e 2026-09-10	-	confere	246 linhas; commit 146810e
12	shell	apps/ctx-rules/webapp/model/formatter.js	196	-	146810e 2026-09-10	-	confere	196 linhas; commit 146810e
12	shell	apps/ctx-rules/webapp/view/RuleObjectPage.view.xml	546	-	146810e 2026-09-10	-	confere	546 linhas; commit 146810e
12	shell	apps/ctx-rules/webapp/view/RulesList.view.xml	280	-	146810e 2026-09-10	-	confere	280 linhas; commit 146810e
12	shell	apps/ctx-rules/webapp/view/fragments/CreateRuleDialog.fragment.xml	134	-	146810e 2026-09-10	-	confere	134 linhas; commit 146810e
12	shell	apps/ctx-rules/webapp/view/fragments/DryRunSection.fragment.xml	174	-	f3c76e6 2026-09-04	-	confere	174 linhas; commit f3c76e6
12	shell	apps/ctx-rules/webapp/view/fragments/PublishRuleDialog.fragment.xml	59	-	cde3938 2026-09-02	-	confere	59 linhas; commit cde3938
12	shell	apps/ctx-rules/webapp/i18n/i18n.properties	293	-	146810e 2026-09-10	-	confere	293 linhas; commit 146810e
13	shell	apps/ctx-sources/webapp/ext/controller/SystemsListExt.js	458	-	cde3938 2026-09-02	-	confere	458 linhas; commits cde3938, f3c76e6
13	shell	apps/ctx-sources/webapp/ext/controller/SourcesListExt.js	387	-	f3c76e6 2026-09-04	-	confere	387 linhas; commits cde3938, f3c76e6
13	shell	apps/ctx-sources/webapp/ext/lib/write.js	193	-	cde3938 2026-09-02	-	confere	193 linhas; commits cde3938, f3c76e6
13	shell	apps/ctx-sources/webapp/ext/lib/nav.js	154	-	cde3938 2026-09-02	-	confere	154 linhas; commits cde3938, f3c76e6
13	shell	tools/fe-extension-api-double.js	446	-	cde3938 2026-09-02	-	confere	446 linhas; commits cde3938, f3c76e6
14	shell	tools/test-verbos-runtime.js	7268	-	146810e 2026-09-10	-	confere	7.268 linhas; commits 146810e, cde3938, f3c76e6
14	shell	tools/check-deps.js	168	-	cde3938 2026-09-02	-	confere	168 linhas; mesmos 3 commits
14	shell	tools/check-i18n.js	296	-	f3c76e6 2026-09-04	-	confere	296 linhas; mesmos 3 commits
14	shell	tools/check-shared.js	304	-	f3c76e6 2026-09-04	-	confere	304 linhas; mesmos 3 commits
14	shell	tools/check-verbos.js	466	-	cde3938 2026-09-02	-	confere	466 linhas; mesmos 3 commits
15	shell	apps/ctx-copilot/webapp/controller/Copilot.controller.js	1944	-	146810e 2026-09-10	-	confere	1.944 linhas; commit 146810e
16	shell	apps/ctx-notify/webapp/controller/Settings.controller.js	544	-	ff2e6ca 2026-09-06	-	confere	544 linhas; commit ff2e6ca (origem dada a ESCOPO_E_NAVEGACAO e ADMIN_CONSUMO — ver divergências)
17	shell	apps/shared/base-controller-core.js	649	-	128f10c 2026-09-04	-	confere	649 linhas (também em §2:154); commits 128f10c, cde3938
17	shell	apps/shared/api-error.js	147	-	cde3938 2026-09-02	-	confere	147 linhas; commits 128f10c, cde3938
17	shell	apps/shared/user-scopes.js	93	-	cde3938 2026-09-02	-	confere	93 linhas; commits 128f10c, cde3938
18	shell	apps/ctx-runs/webapp/ext/ExtractionActions.js	342	-	cde3938 2026-09-02	-	confere	342 linhas; commit cde3938

## divergências
- Nenhum número de linhas e nenhum hash das duas tabelas da §2 diverge: 101 arquivos, wc -l e git log -1 conferem um a um. Os 11 numstat de working tree citados (service.js 197/3, ai-service.js 386/13, ai-service.cds 42/3, context-builder-scoped 9/5, classifier 93/42, rule-definition 17/5, retention 16/1, referential-integrity 9/0, errors 32/0, schema.cds 24/0 e os 5 docs do 9k marcados só como working tree) e os churns 19/20/7/17 também conferem. O que segue é rótulo, atribuição de PROMPT ou omissão.
- Item 9i (PLAN:135), 'o bloco de boot cds.test(ROOT) das 24 suítes'. O 24 vale para cds.test( — grep -laE 'cds\.test\(' test/lib/test-*.js test/integration/test-*.js ¦ wc -l → 24 —, mas com ROOT são só 23 (grep -laE 'cds\.test\(ROOT' … → 23). A 24ª é test/integration/test-provisioning-hooks.js:50 (const booted = cds.test(SIDECAR);): mesmo race com timeout .unref() e exit(42) em :51-58, mas outra raiz e outra mensagem. O 'bloco idêntico em 24 suítes' de H1 (PLAN:73) tem a mesma ressalva. Uma das 24 (test/integration/test-rule-affinity.js) é ?? na cópia.
- Cabeçalho da §2 (PLAN:113), método da coluna Origem: 'git log -1 -- <arquivo> com o PROMPT arquivado no mesmo commit (git show --stat)'. No shell esse método não se reproduz. Nenhum dos 8 hashes citados carrega docs/work/PROMPT_*, porque os PROMPTs ficam no backend. git rev-list --max-parents=0 HEAD → cde3938 ('first commit', 272 arquivos, 2026-09-02), e ele é o último commit de 22 dos 48 arquivos do shell no perímetro: para esses, a 'última alteração' é a importação do repositório e o PROMPT nomeado é inferido. Os outros commits carregam planos do próprio shell: f3c76e6 → docs/plano-padronizacao-ui.md + docs/qualidade-ui.md; de6b887 → docs/AUDITORIA_FRONTEND_2026-09-06.md; ff2e6ca → docs/plano-padronizacao-ui.md; 19141e3, 146810e e 128f10c → docs/qualidade-ui.md. Todos os hashes conferem.
- Item 16 (PLAN:150): a última alteração de Settings.controller.js é atribuída a done/PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO e done/PROMPT_CTX_ADMIN_CONSUMO, commit ff2e6ca (o hash confere). Nenhum dos dois é a última alteração. O ff2e6ca é de 2026-09-06 (ad=cd; 'Grupo 2: ajuda do notify converge para o core', com docs/plano-padronizacao-ui.md), anterior à entrega do ESCOPO_E_NAVEGACAO (2026-09-07 pela §1.2; o PROMPT entra no backend em 03eb503, 2026-09-08). Esse PROMPT só cita o arquivo como leitura: done/PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md:3 ('Settings.controller.js:516-520 (fragmento local)', em referências) e :87 ('sed -n 516,520p … → o molde de Fragment.load'). O ADMIN_CONSUMO foi arquivado em 4e0b418, de 2026-09-02. Observado.
- Itens 11, 14 e 17 (PLAN:145, :148, :151): a §2 dá done/PROMPT_CTX_CONSOLIDACAO_FRONT (arquivado no backend em 0c4d8b4, 2026-08-19) como origem do ctx-matrices, de check-deps/check-i18n/check-shared e do core. O último commit desses arquivos é posterior e de outra frente: ⏎ - MatrixObjectPage.controller.js → de6b887 (2026-09-06, 'auditoria de falhas front-end'); ⏎ - MatrixList.controller.js, MatrixObjectPage.view.xml, EditBindingDialog.fragment.xml, tools/check-i18n.js e tools/check-shared.js → f3c76e6 (2026-09-04, 'Padronização do frontend: fonte única de design/UX + norma ampliada + guards'); ⏎ - MatrixList.view.xml e o i18n do ctx-matrices → 19141e3 (2026-09-06, 'Pendências §8/§14/§16'); ⏎ - apps/shared/base-controller-core.js → merge 128f10c (pais f3c76e6 e 4e20349). O arquivo difere dos dois pais: git diff --stat 128f10c^1 128f10c → +42/−4; ^2 → +90/−6. ⏎ Os hashes estão na coluna; o PROMPT nomeado não é a última alteração desses arquivos. Observado pelas datas e pelo conteúdo dos commits.
- Item 2 (PLAN:120), 'commit aa93281 (done/PROMPT_CTX_COPILOT_MANUTENCAO_CONVERSAS)'. O hash confere para ai-service.js e .cds, mas git show --name-status aa93281 não arquiva esse PROMPT: traz 'M docs/work/PROMPT_CTX_COPILOT_MANUTENCAO_CONVERSAS.md' e arquiva outro, 'R082 docs/work/PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md → done/'. Na cópia, docs/work/done/PROMPT_CTX_COPILOT_MANUTENCAO_CONVERSAS.md é ?? e docs/work/PROMPT_CTX_COPILOT_MANUTENCAO_CONVERSAS.md é ' D', então o link done/ dos itens 2 e 9k aponta para arquivo que só existe na working tree. Isso é compatível com o 'entrou em parte no aa93281' do Gatilho (PLAN:5); só o método 'PROMPT arquivado no mesmo commit' não vale para esse hash.
- Omissão, não número errado. O item 9g (PLAN:133) lista srv/connectors/watchdog.js (consumidor :159-163) sem declarar a working tree, e a Origem do 9g só cita a9b1e5c (normalize.js). Medido: git status → ' M'; git diff --numstat → 10/2 (connectorType no SELECT…columns e no classify; hunks em HEAD :192 e :263, depois de :159-163, que não se desloca); git log -1 → afd2636 2026-08-23.

## listados na §2 que não são arquivo
- Item 9i: 'o bloco de boot cds.test(ROOT) das 24 suítes (molde test/integration/test-cud-guardrails.js:57-67)'. É um padrão repetido em 24 arquivos, não um arquivo. Inventariei o molde (854 linhas) e a lista do grep -laE 'cds\.test\(': ⏎ - test/lib: test-archive, test-authz, test-pack-corpus, test-push-port, test-retention, test-watchdog; ⏎ - test/integration: test-admin-surface, test-aggregate-flow, test-ai-chat-surface, test-ai-surface, test-cf-second-reader, test-classifier, test-cud-guardrails, test-error-locale, test-extraction-pipeline, test-notify-pipeline, test-provisioning-hooks (cds.test(SIDECAR)), test-rule-affinity (??), test-rule-dsl-service, test-rule-motor, test-scan-pipeline, test-systems, test-worker-lifecycle, test-worker-observability.
- Item 11: 'view/fragments/* (7)' é um glob. Virou os 7 arquivos AddTargetDialog 40, CreateMatrixDialog 86, EditBindingDialog 127, LinkRulesDialog 58, LinkSourcesDialog 43, PublishMatrixDialog 68 e RollbackMatrixDialog 65, que somam 487 e conferem com a §2.
- Item 9g: o recorte 'fallback de instante (normalize.js:639, :755, :961) e os consumidores que o herdam (classifier.js:724-729, watchdog.js:159-163, retention.js:199-200, archive.js:184-188)' são trechos. Os arquivos foram medidos inteiros: normalize.js e watchdog.js no 9g; classifier.js, retention.js e archive.js nos itens 5, 8 e 7.
- Item 9h: 'D13 da recusa de credencial com escopo de escrita (ADR-0010 r.2)' é um recorte de classe sobre srv/connectors/check.js. O arquivo foi medido inteiro. PLAN_CTX_MASTER.md:274 e GTM_PENDENCIAS_E_RISCOS.md:104 são o lado 'contra', não arquivos do item.
- Item 9l: 'só o parse de Jobs.payload (digest.js:404, ingest.js:68)' é um recorte. Os dois arquivos foram medidos inteiros.
- Item 15: 'Inclusão parcial: só D3, D5, D16, D6 e D12' é um recorte de classe. Copilot.controller.js foi medido inteiro; Copilot.view.xml:261 é só âncora da observação.
- §2:154, 'o lado de cá do diff' do D8/D15, cita apps/shared/odata-paging.js ao lado do core (649, confere) e do api-error, que já são linhas do item 17. O próprio item 17 declara odata-paging.js fora do perímetro: é referência, sem linha no inventário.
- §2:156, parágrafo 'Fora do perímetro': não é inventário, mas os números dele conferem na cópia. ⏎ - wc -l: srv/lib/rule-evaluator.js 649, srv/lib/pack-sync.js 572, srv/lib/destinations.js 498, srv/connectors/normalize.js 1024, srv/lib/notify/digest.js 602, apps/ctx-admin/webapp/controller/Admin.controller.js 548. ⏎ - Churn de srv/connectors/scan.js desde 2026-07-01: 10. ⏎ - apps/ctx-runs/webapp/ext/EmptyStates.controller.js e NavActions.js existem.
- Nota de execução, não é item da §2. A saída bruta (TSV, uma linha por arquivo, com churn) está em C:/Users/Vinicius/AppData/Local/Temp/claude/c--Users-Vinicius-OneDrive---MAV-Solu--es-Projetos-GIT---MAV/f8165c02-1d6e-4026-9b00-73f7fe016509/scratchpad/wf-rev/etapa1-inventario/inventario.tsv, gerada por inv.sh na mesma pasta. Todo git rodou com --no-optional-locks, sobre a cópia congelada (backend aa93281, shell 146810e com base.css na working tree).
