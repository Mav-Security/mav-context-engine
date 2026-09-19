# PLAN — Ajustes da revisão: módulos de maior risco, backend e shell

**TL;DR:** Executa os cinco destinos fechados pela revisão dos módulos de maior risco ([PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO §5](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md)): 94 correções de código no `mav-context-engine` e no `mav-context-engine-shell`, 62 guardas executáveis na cadeia do lint dos dois repositórios, 20 endurecimentos de norma nas três sedes (`docs/standards/cap-backend.md`, `docs/standards/testing.md`, `mav-context-engine-shell/docs/qualidade-ui.md`), 72 declarações que põem a prosa no que o código faz e 54 DTs registradas nos dois registries. Cada item cita o id do achado na [§4 da revisão](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados), o `arquivo:linha` do **estado final (2026-09-11)**, o caso que o discrimina e a mutação que **tem de falhar** sem a correção. Resultado observável: a bateria dos dois repositórios recusa cada defeito quando ele é replantado, e nenhum achado da §4 fica sem destino executado ou sem registro.
**Status:** Concluído em 2026-09-16 — ondas 0–6 executadas; 94 correções, 62 guardas, 20 normas, 72 declarações e 54 achados de fronteira conferidos; três portas verdes e par global arquivado.
**Execução da onda 6 (2026-09-16):** ETAPAs 0–12 de NORMA_E_PROSA concluídas; N16 foi corrigida por [decisão documental aprovada](../anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-n16-ajuste-proposto.md). [Normas UI](../anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa6-normas.md): roster 20/20, shell lint e `check-dist` verdes. [Declarações backend](../anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa7-declaracoes.md): 35 IDs/84 âncoras, backend lint verde e CSN idêntico. [Declarações shell](../anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa8-declaracoes.md): 31 IDs/76 âncoras, build/dist e lint verdes (236 casos). [Seis registros](../anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa9-registros.md): 24 âncoras, roster 72/72 e F4=72. [Publicação](../anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa10-publicacao.md): navegação das ondas, roster de execução, armadilha comprovada e lint documental verde. [Revisão adversarial](../anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-revisao-adversarial.md): zero achados, conjuntos 94/62/20/72/54 sem diferenças, backend 69 PASS/0 FAIL/1 SKIP opt-in, shell 236 casos, CSN idêntico. [Fecho e arquivamento](../anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa12-fecho.md): consumidores inventariados, registries sincronizados, links válidos e índice atualizado. Nenhuma DT nova nesta onda.
**Dependências:**
- [PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md) e [PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO](PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO.md) — par que produziu a tabela de achados, a passada cética e os destinos; é a fonte da evidência deste PLAN (P3).
- Anexos da revisão em [`anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/`](../anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/) — `onda-a-mutacoes.md` e `onda-b-mutacoes.md` (saída de cada mutação rodada), `onda-a-cetico.md` e `onda-b-cetico.md` (refutações), `delta-final.md` (re-medição no repositório vivo), `medicao-backend-2026-09-11.md` e `medicao-shell-2026-09-11.md` (linha de base do instrumento).
- [REVIEW_GUIDE](../../process/REVIEW_GUIDE.md) (catálogo de classes e formato de achado), [PROMPT_GUIDE §6.7](../../process/PROMPT_GUIDE.md) (teste discriminador e mutação por item), [DT_GUIDE §4.1](../../process/DT_GUIDE.md) (DT nos dois registries no mesmo ato), [PLAN_GUIDE](../../process/PLAN_GUIDE.md).
- Entregas em curso que alcançam parte do perímetro: [PROMPT_CTX_PACKS_AUDITLOG_POR_AREA](../PROMPT_CTX_PACKS_AUDITLOG_POR_AREA.md) (fechou B9 e B15 e deslocou âncoras de 18 achados), [PROMPT_CTX_AFINIDADE_CONECTOR_POR_REGRA](PROMPT_CTX_AFINIDADE_CONECTOR_POR_REGRA.md) e [PROMPT_CTX_INGESTAO_S4_PUSH](../PROMPT_CTX_INGESTAO_S4_PUSH.md) — achado que uma delas alcança fica com ela (P8).

**Escopo:** Service | Worker | Conectores | Libs | Sidecar MTX | Apps UI5 do shell (8 apps) | Bancadas e guardas dos dois repositórios | Docs (standards, API, registries de DT). Schema — `db/schema.cds` entra como texto de contrato citado por achado (A4), não como mudança de entidade.

**Arquivos afetados:**

*Backend `mav-context-engine`*

- `srv/service.js` — 14 citações dos achados de correção: `UpsertSimpleRule` gravando fora do before de `Rules` (A7), a regra de leitor único que os vizinhos não cumprem (A8), superfície de admin e extrato.
- `srv/ai-service.js` (5) e `srv/ai-service.cds` (2) — escopo da conversa prometido imutável contra as arestas que anulam a FK (A6), custo de turno e trace.
- `srv/worker/index.js` (4), `srv/worker/loop.js` (3), `srv/worker/health.js` (1), `srv/lib/job-queue.js` (1) — claim, executor e fecho na mesma root tx por tenant e a régua do `/health` (A2, A4, A16, raiz compartilhada).
- `srv/connectors/push.js` (4), `srv/connectors/archive.js` (4), `srv/connectors/scan.js` (2), `srv/connectors/normalize.js` (1), `srv/server.js` (1) — 202 devolvido antes do commit (A13+A20, um item só), watermark que trava no dia UTC sem evento (A1), leitor de plataforma por requisição (A8).
- `srv/lib/` — `retention.js` (3), `platform-reader.js` (3), `classifier.js` (3), `tenant-plan.js` (2), `errors.js` (2), `ai/context-builder-scoped.js` (2), `rule-definition.js`, `extract/exporter.js`, `credit.js`, `ai/metering.js` (1 cada).
- `mtx/sidecar/lib/lifecycle.js` (2) e `mtx/sidecar/lib/platform.js` (1) — provisionamento do assinante (A12 e A73 como defeito; a lacuna de desenho fica em A132, destino DT).
- `db/schema.cds` — linha de contrato que o worker desmente (A4); sem mudança de entidade ou coluna.
- `_i18n/messages.properties`, `_i18n/messages_en.properties`, `_i18n/messages_pt.properties` — texto do 403 que promete leitura de admin sobre todas as conversas (A5).
- `test/lib/` e `test/integration/` — casos discriminadores novos e ajuste dos existentes (`test-ia-conversa.js`, `test-ia-copiloto.js`, `test-push-port.js`, `test-scan-pipeline.js`, `test-aggregate-flow.js`, `test-admin-surface.js`).
- `scripts/run-all-tests.js` e `scripts/medir-risco-revisao.js` — linha de fecho exigida pelo runner e self-test do próprio instrumento de medição.

*Shell `mav-context-engine-shell`*

- `apps/ctx-onboarding/webapp/controller/Wizard.controller.js` (14 citações), `webapp/service/Api.js` (3), `webapp/i18n/i18n.properties` (1).
- `apps/ctx-matrices/webapp/` — `controller/MatrixObjectPage.controller.js` (7), `view/MatrixObjectPage.view.xml`, `view/MatrixList.view.xml`, `service/Backend.js`, `model/Lifecycle.js`, `i18n/i18n.properties` (2).
- `apps/ctx-rules/webapp/` — `controller/RuleObjectPage.controller.js` (6), `model/backend.js` (3), `controller/RulesList.controller.js`, `model/formatter.js`.
- `apps/ctx-runs/webapp/ext/ExtractionActions.js` (4) — B58+B67+B85 no mesmo call site, um item só.
- `apps/ctx-notify/webapp/controller/Settings.controller.js` (4); `apps/ctx-copilot/webapp/controller/Copilot.controller.js` (4).
- `apps/ctx-sources/webapp/ext/controller/SystemsListExt.js` (3), `ext/controller/SourcesListExt.js`, `ext/lib/write.js` (2).
- `apps/shared/` — `base-controller-core.js` (5), `user-scopes.js`, `odata-paging.js`, `api-error.js`.
- `tools/test-verbos-runtime.js` (7) — casos discriminadores da bancada do shell; `tools/fe-extension-api-double.js` (2) — regime de falha de refresh no dublê, sem o qual o discriminador de B58+B67+B85 não existe.
- Guardas em `tools/` dos dois repositórios, na cadeia do lint, cada uma com self-test por mutação (molde `tools/check-view-integrity.js`): `check-membros-sem-uso.js`, `check-modelo-sem-leitor.js`, `check-exports-sem-consumidor.js`, `check-i18n.js`, `check-shared.js`, `check-deps.js`, `check-ux.js`, `check-console-logger.js`, `check-duplicatas.js`, `check-ancoras.js`, `check-amd-unused.js`.

*Documentação*

- `docs/standards/cap-backend.md`, `docs/standards/testing.md`, `mav-context-engine-shell/docs/qualidade-ui.md`, `mav-context-engine-shell/docs/plano-padronizacao-ui.md` — sedes dos 20 endurecimentos de norma.
- `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` e `docs/debt/DIVIDAS_PENDENTES.md` — a fronteira: as 15 DTs novas (§26) e as existentes que os 39 achados de destino DT redimensionam, escritas nos dois registries no mesmo ato pela ETAPA 10 da revisão; a ONDA 0 as confere por comando e escreve só o que faltar.
- `docs/api/06_Credito_e_Consumo.md` e demais docs de API alcançadas por achado de declaração; `docs/INDEX.md` — registro deste PLAN e do PROMPT derivado.

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **A revisão não corrige; os ajustes vivem aqui** | A [§4 da revisão](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) fica congelada como medição. Toda escrita em código, guarda, norma, comentário e registry nasce deste PLAN e do PROMPT derivado dele |
| P2 | **Git é ato do operador** | Commit, branch, push, merge e PR não aparecem como etapa, tarefa, checklist ou critério de aceite. Este PLAN termina em código + testes + documentação ([PLAN_GUIDE §5.4](../../process/PLAN_GUIDE.md)) |
| P3 | **O par da revisão continua sendo a fonte da evidência** | Nenhum achado novo nasce aqui: todo item aponta um id existente da §4. Comando, mutação e saída já registrados ficam nos anexos da revisão e são citados, não recopiados |
| P4 | **O `arquivo:linha` vem do estado final (2026-09-11), nunca da âncora original** | 184 achados foram re-medidos no repositório vivo depois da entrega concorrente (158 `persiste`, 18 `alterado`, 2 `corrigido`). Item que cite âncora anterior ao estado final aponta linha deslocada |
| P5 | **Veredito cético não se reabre** | O que a passada cética da §4.1 derrubou está derrubado: A146 e B154 não viram item. O que ela ajustou entra com a severidade final que ela fixou |
| P6 | **Os 15 itens do catálogo do Sentinel ficam fora** | Decisão do operador. Nenhum item deste PLAN os traz de volta, nem por comparação nem como norma |
| P7 | **O que só se mede em tela permanece na [§4.3 da revisão](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md)** | Runtime no DEV, sessão de navegador, HANA real, instância de serviço externo e navegador específico não viram item aqui: continuam listados lá com o que seria preciso, ou viram DT com gatilho |
| P8 | **Achado que uma entrega em curso alcança fica com aquela entrega** | B9 e B15 já foram fechados por `PROMPT_CTX_PACKS_AUDITLOG_POR_AREA` e não viram item; o que `PROMPT_CTX_AFINIDADE_CONECTOR_POR_REGRA` e `PROMPT_CTX_INGESTAO_S4_PUSH` alcançarem entra como finding na tabela daquele PROMPT |
| P9 | **Todo item carrega teste discriminador e mutação que tem de falhar** | Correção sem caso que a discrimine não fecha. Onde a §4 não nomeia mutação (A11, A62, A63, A67, A73, A118) ou nomeia mutação que ninguém rodou (A74 → ML6, A75 → ML4), o item **cria a sonda antes** e só então aplica a mutação; o resultado registrado é o da execução, nunca o previsto |
| P10 | **Achado que compartilha conserto é um item só** | A13+A20 (202 antes do commit, mesma mutação MP32); B58+B67+B85 (mesmo call site de `ExtractionActions.js`); A2+A4+A16 (claim, executor e fecho na mesma root tx por tenant). Item duplicado por id produz duas correções do mesmo defeito |
| P11 | **A fronteira já está nos registries, e a ONDA 0 a confere antes de qualquer código** | A ETAPA 10 da revisão escreveu as 15 DTs novas (CONSOLIDADA §26) e reescreveu no lugar as existentes que os 39 achados de destino DT redimensionam, nos dois registries no mesmo ato. A ONDA 0 roda os quatro contadores e os laços de id do §7; o que faltar é escrito no mesmo ato — sem duplicar, sem tachar, sem abrir gêmea |
| P12 | **Norma vai para a sede, e o que previne regressão é check executável** | Os 20 endurecimentos alteram `cap-backend.md`, `testing.md` e `qualidade-ui.md`; onde a norma tiver forma mecânica, a guarda correspondente entra entre as 62 |
| P13 | **"Aceito e declarado" muda texto, não comportamento** | Os 72 achados desse destino ganham a linha que declara o comportamento real na `arquivo:linha` citada; nenhum caso da bancada muda de resultado por causa deles |
| P14 | **Dois repositórios, um PLAN, duas bancadas** | Backend e shell são um escopo só, mas cada um valida com a própria cadeia: `scripts/run-all-tests.js` no backend, `tools/test-verbos-runtime.js` e `npm run lint` → `check:front` no shell. Item do shell não se dá por provado por suíte do backend |

---

## 1. Contexto

### 1.1 Estado atual

A revisão dos módulos de maior risco fechou em 2026-09-11 com **304 achados** na [§4](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados), cada um com `arquivo:linha`, evidência, rótulo observado/inferido, origem, severidade e destino declarado: **149** da onda A (backend `mav-context-engine`) e **155** da onda B (shell `mav-context-engine-shell`).

Distribuição por destino ([§5 da revisão](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md)) — as seis linhas somam os 304:

| Destino | Total | Onda A | Onda B | O que o destino significa |
|---|---|---|---|---|
| Correção num PROMPT | 94 | 43 | 51 | defeito corrigível, com caso discriminador e mutação |
| Guarda executável | 62 | 32 | 30 | `tools/`/`scripts/` com self-test por mutação, na cadeia do lint |
| Aceito e declarado | 72 | 39 | 33 | comportamento correto, prosa que o descreve errado |
| DT | 54 | 24 | 30 | lacuna de desenho ou medição que exige ambiente |
| Endurecimento de norma | 20 | 10 | 10 | regra na sede, não no achado |
| Refutado | 2 | 1 (A146) | 1 (B154) | não se sustentou na passada cética |

Por severidade: **4 Alta**, **59 Média**, **239 Baixa**. As quatro Alta são A1 (watermark do arquivo travando no primeiro dia UTC sem evento, `srv/connectors/archive.js`), A2 e A4 (claim, executor e fecho do job numa única root tx por tenant, e a régua de 120 s do `/health` que ela atravessa, `srv/worker/`) e A3 (boot quebrado de suíte `cds.test` saindo exit 0, sem caso e sem SKIP, com o runner decidindo só pelo exit code).

Das 54 DTs, **15 são novas** e **39 redimensionam 23 DTs já abertas** (`awk '/^## §26/{exit} /^### /{h=$0} /PLAN_REVISAO_MODULOS/ && h {print h}' docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md | sort -u | wc -l` → 23 em 2026-09-12) — entre elas `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01`, `DT-CTX-BANCADA-RETORNO-DESCARTADO-01`, `DT-CTX-FRONT-PREMISSAS-DE-FRAMEWORK-SEM-ANCORA-01`, `DT-CTX-I18N-BACKEND-01`, `DT-CTX-COPILOT-CAMPOS-SEM-LEITOR-01` e `DT-CTX-UI-ENABLED-VS-VISIBLE-01`.

A tabela foi re-medida no repositório vivo depois da entrega concorrente `PROMPT_CTX_PACKS_AUDITLOG_POR_AREA`: **184 achados** carregam `estado final (2026-09-11)` — **158** com o fato e a âncora intactos, **18** com âncora deslocada pela entrega concorrente (é essa a linha a citar), **2** corrigidos por ela (B9 e B15). A medição está em `anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/delta-final.md`.

Estado dos repositórios em que a revisão mediu e em que estes ajustes entram: backend em `aa93281` (2026-09-09) com a entrega concorrente e as três ondas de 2026-09-09/10 na working tree; shell em `146810e` (2026-09-10) com `apps/ctx-onboarding/webapp/controller/Wizard.controller.js`, `apps/shared/css/base.css` e `tools/test-verbos-runtime.js` fora do HEAD.

O que a revisão deixou fora do alcance de qualquer item: a [§4.3](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md) lista o que só se mede com tenant DEV, HANA real, sessão de navegador, instância de serviço externo ou versão de UI5 servida — incluindo a visibilidade do claim do worker para uma segunda sessão, o predicado de lease do classificador, o acúmulo de conexões `hdb` do container do provider, a segunda visita do assistente em tela e os desfechos por papel nas duas superfícies.

### 1.2 Problema

Os 304 achados estão medidos e destinados, e, fora as 54 DTs já nos registries, nenhum deles foi executado: a §4 é uma tabela, e o destino de cada linha é uma intenção sem dono. Enquanto isso durar:

1. **Os 4 achados Alta continuam no código com a bateria verde.** A3 é a razão pela qual isso se sustenta: exceção no boot de 24 suítes `cds.test` sai exit 0, sem caso executado e sem SKIP, e `scripts/run-all-tests.js` decide pelo exit code — o verde do backend não distingue "passou" de "não rodou". A2 e A4 mantêm claim, execução e fecho do job na mesma root tx por tenant, e as três suítes que carregam o loop injetam `withTenant: async (_t, fn) => fn(db)`, isto é, o autocommit do dublê é o que sustenta o verde (MP29 saiu exit 124 duas vezes com a tx de produção no lugar do dublê).
2. **62 defeitos hoje só têm detecção humana.** São achados cujo destino é guarda: sem o check na cadeia do lint com self-test por mutação, a mesma discrepância volta na próxima entrega e ninguém a vê até a revisão seguinte.
3. **72 linhas de prosa afirmam o que o código não faz**, e 20 regras que deveriam valer para o produto inteiro só existem dentro do achado. Prosa que o código desmente é o insumo da próxima decisão errada — foi assim que a revisão achou o texto do 403 prometendo leitura de admin (A5) e o contrato de escopo imutável contra arestas que anulam a FK (A6).
4. **Seis correções não têm mutação e duas nomeiam mutação que ninguém rodou.** A11, A62, A63, A67, A73 e A118 chegam sem mutação nomeada na coluna de evidência da §4; A74 aponta ML6 (nunca executável, por falta de caso-sonda) e A75 aponta ML4 (caso-sonda em prosa e harness `tools/test-nav.js` síncrono). Corrigir sem a sonda produz correção que ninguém sabe distinguir de nenhuma correção.

O custo de adiar é conhecido e já foi pago uma vez: a entrega concorrente deslocou âncora de 18 achados em dois dias. Quanto mais tempo a tabela fica parada, mais itens citam linha que não existe mais.

### 1.3 Objetivo (verificável)

Ao final, cada afirmação abaixo é conferível por comando, sem julgamento:

1. **Os 304 achados da §4 têm destino executado ou registro**, e a soma fecha: 94 corrigidos, 62 com guarda na cadeia do lint, 20 com norma na sede, 72 com a linha de declaração no lugar, 54 nos dois registries, 2 refutados sem item. Nenhum item cita id fora da §4; nenhum achado da §4 fica sem item, sem registro ou sem a razão declarada para não ter nenhum dos dois (P7, P8).
2. **Cada item de correção tem caso discriminador e mutação com resultado de execução registrado.** Para cada um: o `arquivo:linha` do estado final está corrigido, existe um caso na bancada que reprova o defeito, e a mutação que replanta o defeito faz esse caso falhar — com a saída real anotada, nunca o desfecho previsto. Onde a §4 não nomeava mutação (A11, A62, A63, A67, A73, A118) ou nomeava uma nunca executada (A74 → ML6, A75 → ML4), a sonda é criada antes e o item registra que ela nasceu aqui.
3. **Achado que compartilha conserto aparece como um item só:** A13+A20 sob a mutação MP32, B58+B67+B85 no call site de `ExtractionActions.js` com o regime de falha de refresh no dublê, A2+A4+A16 na raiz de claim, executor e fecho por tenant. A12 e A73 tratam do provisionamento como defeito; A132 fica como DT.
4. **As 62 guardas rodam e mordem:** cada uma está na cadeia do lint do seu repositório, sai 0 no estado corrigido e sai diferente de 0 com o defeito plantado pelo próprio self-test.
5. **As bancadas dos dois repositórios continuam verdes contra a linha de base**, com a contagem de casos medida pela execução: `node scripts/run-all-tests.js` no backend e `node tools/test-verbos-runtime.js` mais `npm run lint` → `check:front` no shell. Contagem afirmada sem execução não conta (a §4.3 da revisão lista as que ficaram nessa condição).
6. **Os dois registries conferem:** 15 DTs novas presentes na CONSOLIDADA e na PENDENTES, e as 23 DTs existentes redimensionadas reescritas no lugar — sem duplicata, sem entrada tachada e sem DT gêmea.
7. **Nenhuma norma nova nasce dentro de um item:** as 20 estão em `docs/standards/cap-backend.md`, `docs/standards/testing.md` e `mav-context-engine-shell/docs/qualidade-ui.md`, cada uma com critério e exemplo.
8. **O que só se mede em tela continua na §4.3 da revisão** ou vira DT com gatilho e sede — nunca item deste PLAN dado como concluído sem a observação que ele exige.

---

## 2. Modelo de dados

**Sem schema change.**

Nenhum elemento de `db/schema.cds` (1136 linhas) ou de `db-platform/schema.cds` (69 linhas) é criado, removido ou tem tipo, chave, associação ou anotação de persistência alterados; os quatro índices de `db/src/*.hdbindex` ficam como estão. Não há entidade **NOVA** nem **PENDENTE-CONSUMIDOR** neste PLAN.

**Prova mecânica da declaração** (entra no checklist): `npx cds compile db/schema.cds --to csn > /tmp/csn-antes.json` antes da primeira etapa e a mesma compilação ao final — os dois JSON têm de ser byte a byte iguais. O diff da entrega em `db/` contém somente linhas de comentário.

Os itens tocam o modelo por três vias, e só a terceira edita arquivo `.cds`:

**(a) Régua citada, não alterada.** O achado usa a promessa do schema como critério e o conserto fica no handler ou no executor: [A4](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) (contrato de `attempts` de `Jobs`, `srv/lib/job-queue.js:10-21`), [A35](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) e [A36](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) (`Sources`; a recusa entra como guarda no `before UPDATE` de `srv/service.js:600-607` e `:625`, não como `@readonly` no modelo), [A14](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) (`Events`), [A63](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) (anti-join `AiTraces` → `Findings`), [A30](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) (`AiMessages`, `AiTraces`), [A37](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) (`Extractions`), [A1](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados)/[A10](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados)/[A11](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) (`ObjectRegistry` e `Sources.archiveWatermarkTo`), [A75](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) (`AggregateStates.distinctJson`), [A62](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados)/[A118](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) (`RuleMatrices`), [A12](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) (`Tenants`) e [A73](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) (`ProvisioningLog`).

**(b) Comentário do schema reescrito, elemento intocado.** [A43](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) (`db/schema.cds:1047-1048`, `:1060`), [A65](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) (`:850-851`), [A126](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) (`:1050-1052`), [A128](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) (`:891-894`) e [A129](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) (`:700-701`) — família "prosa de desenvolvedor" (§3.2).

**(c) A única edição de modelo é de serviço, não de dados.** [A120](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) declara `@requires` nas 6 operações de `srv/ai-service.cds` (`:68`, `:122`, `:136`, `:196`, `:223`, `:224`), que hoje herdam o `@(requires: ['AI.Read'])` do serviço (`:29`) — inclusive `renameConversation` e `deleteConversation`, que herdam direito de leitura. Muda o contrato de autorização exposto pelo serviço; o CSN de `db/schema.cds` continua idêntico, e a prova mecânica acima vale sem exceção.

**Mudança estrutural fica fora deste PLAN, como DT** (decisão fechada; não reabrir na execução): [A61](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) → `DT-CTX-SCAN-JOB-UNICO-SEM-UNIQUE-01` (constraint parcial de "job vivo" em coluna indexável + migração no HANA) e [A127](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) → `DT-CTX-RULEVERSIONS-GARANTIA-TRIGGER-01` (trigger HDI prometido em `db/schema.cds:425-426`, inexistente em `db/` e `db-platform/`). Na mesma linha, [A73](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) fecha por código — dedupe por passo em `mtx/sidecar/lib/platform.js:183-191` —, e a ausência de UNIQUE em `ProvisioningLog` continua registrada como lacuna não medida na §4.3 da revisão.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Sources` | **Existente** | `grep -n "entity Sources" db/schema.cds` → `:175` |
| `RuleMatrices` | **Existente** | `db/schema.cds:297` |
| `Events` | **Existente** | `db/schema.cds:471` |
| `Jobs` | **Existente** | `db/schema.cds:519` |
| `Findings` | **Existente** | `db/schema.cds:551` |
| `AggregateStates` | **Existente** | `db/schema.cds:643` |
| `Extractions` | **Existente** | `db/schema.cds:808` |
| `ObjectRegistry` | **Existente** | `db/schema.cds:849` |
| `ConsumptionCounters` / `AiConsumptionCounters` | **Existente** | `db/schema.cds:896` / `:918` |
| `AiTraces` | **Existente** | `db/schema.cds:951` |
| `AiConversations` / `AiMessages` | **Existente** | `db/schema.cds:1059` / `:1102` |
| `Tenants` | **Existente** | `grep -n "entity Tenants" db-platform/schema.cds` → `:18` |
| `ProvisioningLog` | **Existente** | `db-platform/schema.cds:61` |
| 6 operações de `/ai` | **Existente, anotação acrescentada (A120)** | `grep -nE "^\s*(action\|function) " srv/ai-service.cds` → 6 linhas; `grep -n "requires" srv/ai-service.cds` → `:29` |

---

## 3. Arquitetura — decisões

O objeto deste PLAN não é uma funcionalidade: são **248 edições** distribuídas por dois repositórios — 94 correções de código, 62 guardas executáveis, 20 endurecimentos de norma e 72 comentários "no lugar" (§5 da revisão; 54 linhas de DT e 2 refutados ficam fora da conta). Das 248, **176 mudam mecanismo** e 72 mudam só texto de desenvolvedor. A divisão por repositório é quase meio a meio: 43 correções no backend e 51 no shell, 32 e 30 guardas, 10 e 10 normas, 39 e 33 comentários.

### 3.1 Decisão central — a unidade de trabalho é a família de conserto, e a ordem entre famílias é a decisão

| Critério | **A — família de conserto + ondas neste PLAN (escolhida)** | B — uma etapa por achado, na ordem dos ids |
|---|---|---|
| Bancada compartilhada | os itens que consertam o runner e os dublês (`scripts/run-all-tests.js:131`, `tools/fe-extension-api-double.js`) entram numa onda só e valem para todos os discriminadores seguintes | cada etapa reconstrói a bancada de que precisa, ou escreve caso sobre dublê que a etapa seguinte invalida |
| Ordem guarda × defeito | a família de guarda entra depois da família de correção que ela acusa | guarda de id baixo acusa defeito de id alto ainda vivo e trava a cadeia |
| Conflito no mesmo arquivo | `srv/service.js` é alcançado por 4 famílias; a onda junta as edições do arquivo numa janela | 19 reaberturas do mesmo arquivo em ordem arbitrária |
| Revisão humana | 7 janelas, uma pergunta por janela ("a tx está certa?", "o texto está certo?") | 248 janelas sem critério comum |
| Rastreabilidade id → etapa | preservada: cada etapa cita o id, o link da §4 e o `arquivo:linha` do estado final | preservada |
| Custo de fecho (PLAN_GUIDE §6) | 7 baterias + 7 rodadas de doc | 248 baterias |

**Opção B rejeitada:** paga o overhead de fecho 248 vezes e ordena guardas antes dos defeitos que elas acusam.
**Opção C — um PLAN por família (7 PLANs) — rejeitada:** os sinais de over-decomposition do §6.2 aparecem todos (vários PLANs editando `srv/service.js` na mesma região, bateria de um cobrindo o escopo do outro) e a ordem entre famílias, que é a decisão deste documento, ficaria sem sede.
**Opção D — um PLAN por módulo tocado — rejeitada:** o eixo de risco aqui é a natureza do conserto, não o arquivo — a mesma mutação discrimina itens de seis arquivos diferentes.

**Opção A escolhida.** A família é definida por regra mecânica (coluna 2 da tabela abaixo), não por julgamento, e o invariante que a protege é a regra de admissão de etapa (§3.4): etapa sem id, sem `arquivo:linha` do estado final, sem discriminador e sem mutação que tem de falhar não entra na onda.

#### Custo único × custo recorrente (PLAN_GUIDE §3.5.1)

A costura com recorrência certa é a **lista literal de guardas na cadeia do lint**: `package.json:39` do backend (5 scripts) e `package.json:19` do shell (`check:front`, 23 ferramentas). Este PLAN sozinho acrescenta até 48 itens de guarda, e toda revisão futura acrescenta mais — logo a família F5 paga o custo único: derivar a cadeia do diretório de guardas e acrescentar um teste de paridade que nomeia a guarda presente no diretório e ausente da cadeia, ou sem `selfTest()`. A costura homóloga de **custo único** — o registry de executores e políticas do worker (`srv/connectors/index.js:51-88`) — fica intacta: ninguém a edita por entrega de revisão.

### 3.2 As sete famílias

| # | Família | Regra de pertencimento | Itens | Onde mora o conserto |
|---|---|---|---|---|
| F1 | Defeito de concorrência | o conserto muda fronteira de transação, visibilidade do commit, posse/lease ou reentrância do laço | núcleo verificado: 7 ids em 4 etapas — A2+A4+A16, A13+A20, A10, A37 | `srv/worker/`, `srv/lib/job-queue.js`, `srv/connectors/push.js` |
| F2 | Defeito de comportamento local | destino "Correção" que não é F1, F3 nem F7 (fechamento por diferença) | ~70 | `srv/`, `mtx/sidecar/`, `apps/*/webapp/` |
| F3 | Texto que o usuário lê | o artefato editado é bundle i18n, mensagem do catálogo de erros, doc de API publicada ou coleção de requests | 16: A5, A9, A31, B2, B3, B4, B5, B19, B24, B27, B39, B41, B42, B115, B138, B142 | `_i18n/messages*.properties`, `srv/lib/errors.js`, `docs/api/`, `apps/*/webapp/i18n/` |
| F4 | Prosa de desenvolvedor | destino "Aceito e declarado" — o runtime está decidido, a declaração é escrita no arquivo vivo ou no registro desta revisão | 72 (66 em arquivo, 6 em registro) | comentário no arquivo que o afirma ou nota da revisão |
| F5 | Guarda executável | destino "Guarda executável" que não é F7 | 48 | `scripts/`, `tools/`, na cadeia do lint |
| F6 | Norma sem sede | destino "Endurecimento de norma" | 20 | `docs/standards/`, `mav-context-engine-shell/docs/qualidade-ui.md` |
| F7 | Símbolo morto | classe D10/D14 da revisão — export, stub ou caminho sem consumidor | 16: A134–A140, B144–B152 | varredura de exports + remoção ou call site |

Conferência: 7 + 70 + 16 + 1 (A135, correção de símbolo morto) = 94 correções; 66 declarações em arquivo + 6 registros = 72; 48 + 14 = 62 guardas; 20 normas. Total 248.

**Registro da revisão para F4 (2026-09-15):** A22 aponta [F-NP-09](PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_NORMA_E_PROSA.md#findings) — M-A-2 sem violação plantada deixa TC-GRD-15 verde; só TC-GRD-15b discrimina a regex. A24 aponta F-NP-10 — M-A-8 alcança TC-E1 abs antes de TC-E5 e, em `npm test`, o timeout do runner dá FAIL sem nomear o caso. A25 aponta F-NP-11 — a probe fixa `metric:'count'`; M-A-13 sobre `distinctCount` não passa pelo ramo medido, cujo par discriminador é uma mutação do ramo `count` coberta por TC-AGG-9. A96 aponta F-NP-12 — a F9 arquivada cita `turnoPersistido` e linhas que não resolvem em `a9b1e5c`; ali a função é `arbitrarClientTurnId:602`, e nenhuma guarda da cadeia revalida essa prosa arquivada.

**Detectores desta revisão (2026-09-15):** B68 aponta F-NP-13: a escrita dupla de `/selectedPackId` no assistente é handler × handler, sem binding TwoWay de `wiz>/matrix`; a forma TwoWay de D10 não mordeu, embora o estado observado tenha sido registrado. B107 aponta F-NP-14: D12(c) conta `catch` que engole segundo o corpo; a medida histórica foi 11 + 11 em 33 blocos, enquanto as 12 suítes têm 28 `catch` e nenhum engole uma asserção. Detector que não mordeu não vira comportamento aprovado.

**As seis famílias propostas não cobrem o conjunto:** 70 correções não são de concorrência, não editam texto visível e não removem símbolo morto — por isso F2 existe e é fechada por diferença, com roster nominal na §4. O roster de F1 é o núcleo verificado; o restante fecha na §4 pela mesma regra.

### 3.3 Ordem entre as famílias e corte em ondas — portfólio declarado

**Declaração explícita (PLAN_GUIDE §6):** 248 edições em dois repositórios excedem em várias vezes o alvo de 300–700 linhas e 8–15 cenários por PLAN. O corte é em **ondas dentro deste PLAN**, uma por janela de execução, cada uma derivando o próprio PROMPT — e não em N PLANs, pelos motivos da Opção C.

Três invariantes ordenam as ondas:

1. **A fronteira entra antes do trabalho.** Achado com DT registrada não vira etapa; conferir as 54 DTs nos dois registries antes da primeira edição torna a fronteira conferível por `grep` em vez de por memória, e a mesma onda grava a linha de base contra a qual as seguintes medem regressão.
2. **A bancada entra antes do que ela mede.** A revisão mediu boot quebrado saindo exit 0 em quatro suítes (M-A-1/MP23), promessa pendente saindo 0 (MP24) e quatro mutações sobrevivendo no dublê do Fiori Elements (M-B-9, 9a, 9b, 9c). Enquanto isso valer, qualquer discriminador escrito nas ondas seguintes pode nascer verde por vácuo.
3. **A guarda entra depois do defeito que ela acusa.** Guarda que acusa defeito ainda vivo reprova a cadeia do lint e bloqueia as ondas seguintes.

| Onda | PROMPT derivado | TL;DR | Depende de | Itens | Linhas (estimativa, não medida) |
|---|---|---|---|---|---|
| 0 | `…_FRONTEIRA` | linha de base dos dois repositórios gravada no anexo; as 54 DTs conferidas nos dois registries, com os quatro contadores fechando | — | 54 | 0 de código (anexo + o que faltar nos registries) |
| 1 | `…_BANCADA` | runner exige linha de fecho e cão de guarda; dublê estrito contra o CSN; regime de falha de refresh no dublê FE; self-test do instrumento | 0 | A3, A18, A27, A38, B85 | 400–700 |
| 2 | `…_CONCORRENCIA` | claim comitado antes do executor, guarda de reentrância, resposta ao broker depois do commit, reexecução que reconhece o STORED, fecho com estado no WHERE | 1 | A2+A4+A16, A13+A20, A10, A37 | 400–700 |
| 3 | `…_COMPORTAMENTO_*` (6 irmãos) | 77 correções locais, backend antes do shell | 1, 2 | F2 | 2000–3000 |
| 4 | `…_TEXTO` | i18n dos dois repositórios, catálogo de erros, doc de API e coleção de requests na mesma janela (PLAN_GUIDE §5.2) | 3 | F3 (16) | 300–500 |
| 5 | `…_GUARDAS` | cadeia derivada do diretório, `selfTest()` por guarda, varredura de exports que fecha o símbolo morto | 2, 3, 4 | F5 (48) + F7 (16) | 900–1500 |
| 6 | `…_NORMA_E_PROSA` | regra na sede certa e declaração no arquivo/registro, com o lint de docs como porta | 5 | F6 (20) + F4 (72) | 600–900 (texto) |

Dentro de cada onda, backend antes do shell: os discriminadores do shell dependem do regime de falha do dublê entregue na onda 1, e o par B58+B67+B85 só é mensurável depois dele.

**A onda 3 é a única com mais de um PROMPT irmão**, porque 77 itens não cabem em nenhuma janela de execução e um PROMPT que não cabe fecha declarando, não provando. O corte segue o R1 — primeiro o eixo do **repositório**, depois o eixo do **subsistema**, nunca o eixo do achado — e nenhum agrupamento obrigatório da §3.4 cruza as fronteiras abaixo. Os seis irmãos executam nesta ordem:

| # | PROMPT irmão | Perímetro | Itens |
|---|---|---|---|
| 3.1 | `…_COMPORTAMENTO_PIPELINE` | `srv/connectors/`, `srv/lib/retention.js`, `srv/lib/classifier.js`, `srv/lib/platform-reader.js` | A1, A8, A11, A14, A63, A67, A68, A75, A82, A116, A147 (11) |
| 3.2 | `…_COMPORTAMENTO_SERVICO` | `srv/service.js`, `srv/lib/credit.js`, `srv/lib/tenant-plan.js` | A7, A35, A36, A40, A45, A62, A74, A76, A118, A145 (10) |
| 3.3 | `…_COMPORTAMENTO_IA` | `srv/ai-service.js`, `srv/ai-service.cds`, `srv/lib/ai/`, `mtx/sidecar/` | A6, A12+A73, A39, A55, A58, A79, A80, A120, A135 (9) |
| 3.4 | `…_COMPORTAMENTO_SHELL_MATRIZES` | `apps/ctx-matrices/`, `apps/ctx-rules/` | §4.2.1 e §4.2.3 |
| 3.5 | `…_COMPORTAMENTO_SHELL_ASSISTENTE` | `apps/ctx-onboarding/`, `apps/ctx-copilot/` | §4.2.2 e §4.2.4 |
| 3.6 | `…_COMPORTAMENTO_SHELL_COMUM` | `apps/ctx-sources/`, `apps/ctx-runs/`, `apps/shared/`, `apps/ctx-notify/`, `tools/` | §4.2.5, §4.2.6 e §4.2.7 |

A onda 3 só entra no `Status` como executada quando os seis fecharem; cada irmão registra o próprio marco na RESOLVIDA.

O `…` da coluna é `PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO`. Cada PROMPT nasce quando a onda anterior fecha, vai para `docs/work/done/` ao atravessar as três portas, e este PLAN permanece em `docs/work/` até o último irmão concluir ([PROMPT_GUIDE §7.2](../../process/PROMPT_GUIDE.md)); o cabeçalho registra, ao lado do Status, as ondas já executadas.

### 3.4 Regra de admissão de etapa

Toda etapa carrega, sem exceção: o **id** com link para a §4 da revisão, o **`arquivo:linha` do estado final** (a re-medição no repositório vivo, não a âncora original), o **teste discriminador** e a **mutação que tem de falhar** sem a correção. Além disso:

- **Agrupamentos obrigatórios**, cada um uma etapa só: A2+A4+A16 (claim, executor e fecho na mesma root tx por tenant); A13+A20 (mesmo conserto na porta push, mesma mutação MP32); B58+B67+B85 (mesmo call site de `ExtractionActions.js:74-84`, discriminador só existente depois do regime de falha de refresh no dublê); A12+A73 como defeitos corrigíveis, com A132 permanecendo DT única de provisionamento — os três convergem para uma DT, não três.
- **Seis itens sem mutação especificada** — A11, A62, A63, A67, A73, A118: a etapa **cria a sonda antes** de aplicar a correção, e o PLAN registra que nenhuma mutação foi executada para eles até aqui.
- **Dois itens cuja mutação nomeada nunca rodou** — A74 (ML6, sem caso-sonda que a tornasse executável) e A75 (a sonda do reset de `distinctJson`, `srv/lib/classifier.js:791`, listada entre as não executadas na §4.3 da revisão, e cujo código de mutação diverge entre as fontes): a etapa re-especifica a mutação, roda numa cópia temporária e só então declara o resultado. Nada é dado por provado antes disso.
- **Re-medição do estado final antes de abrir a etapa**: a entrega concorrente já fechou B9 e B15; a etapa que encontrar o estado fechado registra o fato e não reabre.

### 3.5 Tabela de corrida — nenhum caminho novo, alcance que muda

Nenhuma das correções cria varredor, reaper ou job periódico: as de F1 mudam **quando** um caminho existente enxerga a linha e **qual** predicado ele aplica. As duas tabelas abaixo dizem, com números, quem chega primeiro depois da mudança.

**Bloco A — fila de jobs (após A2+A4+A16 e A13+A20).**

| Caminho | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|
| `claim` | 5 s (`WORKER_POLL_INTERVAL_MS`, `srv/worker/index.js:33`, `:144`) | `ID=? AND status='QUEUED'` (`srv/lib/job-queue.js:107`) | `RUNNING` + `lockedBy` + `leaseUntil` + `attempts+1` |
| `renewLease` | 20 s = lease/3 (`srv/worker/loop.js:119-120`; lease 60 s, `index.js:36`) | `ID=? AND lockedBy=? AND status='RUNNING'` (`job-queue.js:112-113`) | `leaseUntil` renovado |
| `runReaper` | 60 s (`index.js:34`, `:145`) | `status='RUNNING' AND leaseUntil < ?` (`job-queue.js:136-138`) | `QUEUED` (requeue, `:142-143`) ou `FAILED` (`:145`) |
| `releaseInFlight` (SIGTERM) | uma vez, no sinal (`index.js:169-173`) | `ID=? AND lockedBy=? AND status='RUNNING'` (`job-queue.js:132-133`) | `QUEUED`, `attempts−1` |
| fecho do executor | ao fim do job; teto 300 s (`loop.js:135`), 600 s na retenção (`retention.js:390`) | `ID=? AND lockedBy=? AND status='RUNNING'` (`job-queue.js:117-128`) | `COMPLETED` / `QUEUED` / `FAILED` |
| 2º `runTick` reentrante | 5 s (`index.js:144`) | o mesmo do `claim` | abre 2ª root tx do mesmo tenant sobre a linha reivindicada |

**Leitura.** Hoje os quatro primeiros medem um estado que ninguém vê: claim, renovação, executor e fecho correm numa única root tx por tenant (`index.js:63` × `loop.js:196-204`), então o reaper de 60 s e o `releaseInFlight` do SIGTERM afetam 0 linhas enquanto o job está em voo, e um crash desfaz o `attempts+1` — job venenoso nunca alcança `maxAttempts`. Com o claim comitado, o reaper passa a alcançar a linha: o que o mantém longe é a renovação a 20 s contra lease de 60 s (três renovações por lease) e o fencing `lockedBy=? AND status='RUNNING'` em todo fecho. **Janela em que o reaper de fato chega primeiro:** processo que parou de renovar por mais de 60 s — a classe de causa que ele existe para tratar. Os estados terminais divergem (reaper grava `QUEUED`/`FAILED`; executor grava `COMPLETED`/`QUEUED`/`FAILED`), e a divergência é **aceita**: particiona por classe de causa — lease vencida significa dono morto, fecho significa execução concluída — e o fencing garante que o perdedor afete 0 linhas. A guarda de reentrância (A16) tira o 2º tick da corrida: ele retorna sem abrir tx nem tentar claim. O mesmo commit intermediário resolve o carimbo do `/health`, hoje gravado no `finally` do tick (`index.js:119`) contra a régua de `max(10 × 5 s, 120 s)` = 120 s (`srv/worker/health.js:29`) e a sonda `http` do CF (`mta.yaml:90-92`), com teto de job de 300/600 s.

**Bloco B — arquivo, retenção e janitor (após A1, A10, A11).**

| Caminho | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|
| `archive-schedule` | 10 min (`WORKER_POLICY_INTERVAL_MS`, `index.js:35`, `:146`; registro em `srv/connectors/index.js:84`) | fonte habilitada, 1 job por fonte por tick (`srv/connectors/archive.js:173-202`, `continue` em `:202`) | enfileira `ARCHIVE` |
| executor `ARCHIVE` | por job, teto 300 s | janela do payload; avanço só sob `marcaOk` (`archive.js:388-390`) | `Sources.archiveWatermarkTo = windowTo` (`:392-393`, escritor único) |
| `retention-schedule` | 10 min (`srv/connectors/index.js:79`) | cutoff por knob; `Events` só sai sob `min(cutoff, watermark)` (`archive.js:32-33`) | enfileira `RETENTION` (teto 600 s) |
| `storage-janitor` | 10 min (`srv/connectors/index.js:73`) | objeto `STORED` com `expiresAt` vencido | apaga bytes e marca `EXPIRED` |

**Leitura.** Os quatro leem a mesma régua e só o executor `ARCHIVE` a escreve. Com o watermark travado no primeiro dia UTC sem evento (A1), os outros três rodam 144 vezes por dia sem alcançar nada: o expurgo de `Events` fica bloqueado por `min(cutoff, watermark)` e o alerta fail-closed de `archive.js:224-240` não dispara. A1 devolve o avanço condicionado; A10 impede que a reexecução do mesmo job vire suplemento — que, por construção, não move a marca; A11 tira do executor a gravação de `expiresAt` derivada do default do tier quando a leitura de settings falha, que é o valor que o janitor lê 10 minutos depois. Nenhum caminho novo nasce e nenhum estado terminal novo é gravado: as três correções mudam predicado e valor dentro de caminhos existentes.

### 3.6 Diagrama — ondas e o que cada uma libera

```
ONDA 0  fronteira      linha de base + 54 DT conferidas ..... nenhum código
   │                   (achado com DT não vira etapa)
ONDA 1  bancada        runner + dublês ...................... A3 · A18 · A27 · A38 · B85
   │                   libera: discriminador que pode falhar
ONDA 2  concorrência   tx, posse, reentrância ............... A2+A4+A16 · A13+A20 · A10 · A37
   │                   libera: bancada com tx de produção
ONDA 3  comportamento  backend → shell ...................... 77 itens em 6 irmãos
   │                   PIPELINE · SERVICO · IA · SHELL_MATRIZES
   │                   SHELL_ASSISTENTE · SHELL_COMUM
   │
ONDA 4  texto          i18n + catálogo + docs/api + .http ... 16 itens, janela única
   │
ONDA 5  guardas        selfTest por mutação + exports ....... 48 + 16
   │                   libera: cadeia derivada, sem lista literal
ONDA 6  norma + prosa  sede certa + comentário no lugar ..... 20 + 71
```

---

## 4. Implementação

Um item por achado, com o id ligado à [§4 da revisão](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados), o `arquivo:linha` do estado final (2026-09-11), o caso que o discrimina e a mutação que tem de falhar sem a correção. Item sem sonda registrada diz isso na letra e manda criá-la antes da correção.

### 4.1 Implementação — backend

Trinta e nove itens que fecham os 43 achados `A*` roteados para correção na [§5 Destinos](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#5-destinos). Cada item traz: o id com link para a [§4 Achados](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados), o `arquivo:linha` do **estado final (2026-09-11)** — a re-medição no repositório vivo, não a âncora original —, o que muda, o teste discriminador e a mutação que tem de falhar depois da correção.

Convenção das duas últimas linhas de cada item:

- **Mutação medida (`MPxx`/`MLxx`/`M-…`)** — a revisão executou essa mutação e registrou o resultado; a correção tem de inverter o resultado registrado.
- **Sonda a criar** — nenhuma mutação rodou sobre o ponto. A ordem é: primeiro o caso discriminador, depois a mutação; declarar a mutação como verificada antes de o caso existir é afirmar o que ninguém mediu. Vale para A11, A62, A63, A67, A73 e A118 (sem mutação especificada na revisão), para A74 (a `ML6` não foi executável por falta de caso-sonda) e para A75 (a `ML4` nunca foi executada).

| Item | Sede no estado final | Sonda |
|---|---|---|
| A2 + A4 + A16 | `srv/worker/index.js`, `loop.js`, `health.js` | `ML10` e `MP29` medidas; A16 sem sonda |
| A37 | `srv/lib/extract/exporter.js:700-704` | `MP48` medida |
| A1 | `srv/connectors/archive.js:186`, `:202`, `:388`, `:392` | `MP6` medida |
| A10 | `srv/connectors/archive.js:279-293` | `MP7` medida |
| A11 | `srv/connectors/archive.js:95-101`, `:296` | sonda a criar |
| A63 | `srv/lib/retention.js:114-119` × `:179-183` | sonda a criar |
| A116 | `srv/lib/retention.js:60`; `srv/worker/index.js:29` | sem sonda registrada |
| A13 + A20 | `srv/connectors/push.js:232`, `:238`; `test/lib/test-push-port.js:99` | `MP32` medida |
| A82 | `srv/connectors/push.js:87`, `:198` | `M-A-9` medida (sobreviveu) |
| A8 | `srv/connectors/push.js:157`/`:180`; `archive.js:80`; `platform-reader.js:37-56` | sem sonda registrada |
| A14 | `srv/connectors/normalize.js:639`, `:755`, `:961` | `MP8a`/`MP8b` medidas |
| A67 | `srv/lib/classifier.js:721`, `:728`, `:753`, `:765`, `:820` | sonda a criar |
| A68 | `srv/lib/classifier.js:614-620` × `:1006` | sem sonda registrada |
| A75 | `srv/lib/classifier.js:791` × `:796` | `ML5` sobreviveu; `ML4` a criar |
| A7 | `srv/service.js:999`, `:1007` × `:851-854` | `MP1` medida |
| A74 | `srv/service.js:1669-1672` × `rule-definition.js:128-131` | sonda a criar (`ML6`) |
| A40 | `srv/service.js:1301-1327`; `srv/service.cds:302` | sem sonda registrada |
| A62 | `srv/service.js:744` × `:775` | sonda a criar |
| A118 | `srv/service.js:2223-2231` | sonda a criar |
| A35 | `srv/service.js:600-607` × `scan.js:274-275` | `MP49` medida |
| A36 | `srv/service.js:625`; `srv/service.cds:68` | `MP50` medida |
| A76 | `srv/service.js:1361-1362`, `:1386`, `:1438` | sem sonda registrada |
| A55 | `srv/lib/ai/metering.js:135` | sem sonda registrada |
| A145 | `srv/service.js:2749-2751`, `:2790-2792` | `ML8a`/`ML8b` medidas (sobreviveram) |
| A45 | `srv/lib/credit.js:185` | sem sonda registrada |
| A6 | `srv/ai-service.js:1061-1066` | `MP2` medida |
| A79 | `srv/ai-service.js:1079`, `:1185`, `:1365` | sem sonda registrada |
| A135 | `srv/lib/ai/context-builder-scoped.js:1407-1416` | sem sonda registrada |
| A58 | `srv/lib/ai/context-builder-scoped.js:425`, `:471` | sem sonda registrada |
| A31 | `docs/api/requests/ia.http:60`…`:220`; `ai-service.js:1024-1025` | sem sonda registrada |
| A30 | `docs/api/requests/ia.http:189-193`; `ai-service.js:1671` | sem sonda registrada |
| A5 | `srv/lib/errors.js:163`; `_i18n/messages*.properties:88` | sem sonda registrada |
| A9 | `srv/lib/errors.js:783-788` (literais `:785-786`) | sem sonda registrada |
| A120 | `srv/ai-service.cds:29` × `:68`, `:122`, `:136`, `:196`, `:223`, `:224` | discriminador estático |
| A12 + A73 | `mtx/sidecar/lib/lifecycle.js:74`, `:90`; `platform.js:186-191` | A73 sonda a criar |
| A18 | `test/lib/test-ia-conversa.js:252`, `:254`, `:306`, `:453-465` | sem sonda registrada |
| A39 | `test/lib/test-ia-copiloto.js:238-251`, `:364-376` | `MP25`/`MP26` medidas (sobreviveram) |
| A80 | `srv/lib/platform-reader.js` (sem suíte) | sem bancada hoje |
| A147 | `test/integration/test-aggregate-flow.js:37` | `MP38` medida |

---

#### Worker, fila e extração

**[A2](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) + [A4](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) + [A16](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — claim, heartbeat e reentrância no tick do worker**

Os três partem da mesma raiz: claim, renovação de lease, executor e fecho correm numa única root tx por tenant, que só comita quando o job fecha. A correção da raiz (A4) é pré-requisito das outras duas e as três entregam juntas.

- **Sede (estado final):** `srv/worker/index.js:63` (`withTenant` = root tx por tenant), `:119` (carimbo de `lastTickAt` no `finally` do `runTick`), `:144` (`setInterval`), `runTick` em `:102-121` com `:103` olhando só `stopping`/`enabled`; `srv/worker/loop.js:196-204` (claim + `runJob` + fecho no mesmo callback), `:61` (`inFlight` por job); `srv/worker/health.js:29` (régua de 120 s), `:41-42` (503); contrato de `attempts` em `db/schema.cds:515-517`; `srv/lib/job-queue.js:19-21`; restart http em `mta.yaml:90-92`.
- **A4 — muda:** ANTES, `loop.js:196-204` põe claim e `runJob` no mesmo `cds.tx`; DEPOIS, o claim (`RUNNING`, `lockedBy`, `leaseUntil`, `attempts+1`) comita antes de `runJob`, e executor e fecho abrem tx próprias. A mudança arrasta os 8 `withTenant: async (_t, fn) => fn(db)` das 3 suítes, cujo autocommit é o que hoje deixa a bancada verde.
  - **Teste discriminador:** caso com a tx de produção no lugar do dublê — outro observador enxerga `RUNNING`/`lockedBy`/`attempts+1` enquanto o job corre, e o `attempts+1` sobrevive a um crash simulado do executor (job venenoso alcança `maxAttempts`).
  - **Mutação que tem de falhar:** devolver claim e `runJob` ao mesmo `cds.tx` (`loop.js:196-204`) → o caso novo tem de falhar. Some-se a re-execução da `MP29` (tx de produção no lugar do dublê no TC-F3-4), que na revisão terminou em `exit 124`: enquanto ela não fechar sem timeout, a medida da bancada não existe.
- **A2 — muda:** ANTES, `lastTickAt` só é carimbado no boot e no `finally` do `runTick` (`index.js:119`), e o tick só fecha quando o job fecha; DEPOIS, o heartbeat é carimbado por um batimento próprio, independente do fecho do tick, e `/health` distingue "processo vivo com job longo em curso" de "tick parado".
  - **Teste discriminador:** caso que carrega `srv/worker/index.js` de verdade — hoje `test/lib/test-worker-health.js:66`, `:102` e `:109` injetam `lastTickAt` pronto — e afirma `/health` 200 com job de 300 s em voo.
  - **Mutação que tem de falhar (`ML10`, medida):** devolver o carimbo de `lastTickAt` para o `finally` do `runTick` (`index.js:119`) → o caso novo tem de falhar. Hoje a `ML10` sobrevive a 3 suítes e ao `npm test`.
- **A16 — muda:** ANTES, `setInterval(runTick)` (`index.js:144`) dispara tick novo sobre a linha já reivindicada; DEPOIS, `runTick` tem guarda de reentrância por tenant e o tick sobreposto retorna sem abrir tx nem tentar claim.
  - **Teste discriminador:** disparar `runTick` de novo com o anterior em voo — contador de claims por tenant = 1.
  - **Mutação que tem de falhar:** remover a guarda de reentrância → o caso tem de falhar. **Sonda a criar:** nenhuma mutação rodou sobre este ponto.

**[A37](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — o catch do exporter sobrescreve o `COMPLETED` do próprio run**

- **Sede (estado final):** `srv/lib/extract/exporter.js:700-704` — `UPDATE … .where({ ID: extractionId })`, sem o estado esperado.
- **Muda:** ANTES, `.where({ ID: extractionId })`; DEPOIS, o WHERE repete o estado esperado, como já fazem o fecho (`:678`, `status != 'COMPLETED'`) e o janitor (`janitor.js:260`, `status in ('QUEUED','RUNNING')`).
- **Teste discriminador:** TC-E5 estendido (a forma da `MP48`) — extração fechada `COMPLETED` antes de o catch rodar não volta a `RUNNING`/`FAILED`.
- **Mutação que tem de falhar (`MP48`, medida):** remover o estado do WHERE de `:700-704` (voltar a `where { ID }`) → o caso tem de falhar. A `MP48` já sai vermelha hoje contra a sonda.

---

#### Arquivamento e expurgo

**[A1](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — o primeiro dia UTC sem evento trava o watermark para sempre**

- **Sede (estado final):** `srv/connectors/archive.js:186` (janela a partir da marca), `:202` (`continue` — 1 job por fonte por tick), `:388` (`marcaOk`), `:392` (único escritor de `archiveWatermarkTo`), alerta fail-closed em `:224-240`.
- **Muda:** ANTES, o schedule pula o dia sem evento e o executor só avança a marca quando ela alcança `windowFrom`, então a sequência nunca retoma; DEPOIS, o dia vazio entra na sequência (marca avança para o dia coberto), e `marcaOk` do dia seguinte volta a ser satisfeito. Expurgo, arquivo e o alerta de `:224-240` deixam de ficar presos atrás da marca.
- **Teste discriminador:** TC-ARC-5b em `test/lib/test-archive.js` — schedule atravessando um dia UTC sem evento; o watermark chega a 2026-07-13 (hoje para em D0+DIA, 2026-07-11). O caso chama o schedule, não `rodarJanela` direto como o TC-ARC-5.
- **Mutação que tem de falhar (`MP6`, medida):** restaurar o avanço condicionado (`continue` de `:202` + `marcaOk` de `:388`) → TC-ARC-5b tem de falhar.

**[A10](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — reexecução do mesmo job vira suplemento e não avança o watermark**

- **Sede (estado final):** `srv/connectors/archive.js:273-274`, `:279-293` (`isSupplement = part > 1`), `:372-398`; `srv/worker/loop.js:156-161` (`queue.fail` na mesma tx do que o executor já escreveu).
- **Muda:** ANTES, falha depois do `markArchiveStored` faz a reexecução do MESMO job abrir suplemento (`part > 1`), que não avança o watermark e devolve a janela como no-op a cada rodada; DEPOIS, a reexecução reconhece o registro `STORED` do próprio job na mesma janela e segue para o avanço do watermark.
- **Teste discriminador:** TC-ARC-2b em `test/lib/test-archive.js` — falha plantada depois do `markArchiveStored`; a reexecução reconhece o `STORED` e o watermark avança (hoje fica null).
- **Mutação que tem de falhar (`MP7`, medida):** restaurar `isSupplement = part > 1` sem reconhecer o `STORED` do próprio job (`:279-293`) → TC-ARC-2b tem de falhar.

**[A11](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — falha de `listTenantSettings` grava `expiresAt` do default do tier**

- **Sede (estado final):** `srv/connectors/archive.js:95-101` (catch → `logger.warn`, com o comentário "defaults do tier" em `:98-99`), `:295-296` (`expiresAt`, único escritor, nunca recalculado); leitor novo por job em `:80`; `srv/lib/platform-reader.js:190-193`; `srv/lib/tenant-plan.js:26-27`.
- **Muda:** ANTES, o catch deixa `clampSetting` receber `raw` undefined e o default do tier (365; FREE 90) é persistido no objeto; DEPOIS, o job ARCHIVE é fail-closed quando `listTenantSettings` lança — não materializa objeto com `expiresAt` derivado de override desconhecido —, e os três comentários que declaram o fallback seguro passam a descrever o que o código faz.
- **Teste discriminador:** caso com `listTenantSettings` lançando: o job falha (nada de objeto novo) ou grava o override conhecido; em nenhum caminho grava 365 para um tenant FREE de 90.
- **Mutação que tem de falhar:** voltar a chamar `clampSetting` com `raw` undefined no caminho do catch (`:95-101` → `:296`) → o caso tem de falhar. **Sonda a criar:** nenhuma mutação rodou aqui; o caso vem antes da mutação.

**[A63](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — trace de IA sobrevive ao expurgo do achado que ele explica**

- **Sede (estado final):** `srv/lib/retention.js:26-28` (a ordem que promete "cada DELETE encontra vazio o conjunto que o referenciava"), `:114-119` (`AiTraces` por `createdAt`, knob `RETENTION_FINDINGS_DAYS`) × `:179-183` (`Findings` por `detectedAt`, mesmo knob, `status in ('NOTIFIED','SUPPRESSED')`).
- **Muda:** ANTES, as duas entradas usam chaves distintas sem anti-join e o próprio comentário `:115` admite que o trace é mais novo que o achado; DEPOIS, a entrada de `AiTraces` recebe o anti-join contra `Findings` — o molde já está no arquivo, na entrada de `AiConversations`.
- **Teste discriminador:** caso de retenção que semeia `Finding` com `detectedAt` fora da janela e `AiTrace` com `createdAt` dentro dela apontando para esse achado; depois do expurgo, zero `AiTrace` com `finding_ID` inexistente.
- **Mutação que tem de falhar:** remover o anti-join de `Findings` da entrada de `AiTraces` → o caso tem de falhar acusando o trace sobrevivente. **Sonda a criar:** não há caso hoje; escreva-o antes da mutação.

**[A116](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — leitor `num` aceita `'12e5'`, `'1.5'` e `'0x10'`**

- **Sede (estado final):** `srv/lib/retention.js:60` e `srv/worker/index.js:29` — `const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);`, as duas cópias idênticas entre si.
- **Muda:** ANTES, `Number()`; DEPOIS, leitura estrita de inteiro conforme `ENVIRONMENT_PARAMS.md:16`, nas duas cópias — `RETENTION_BATCH_SIZE` chega a `.limit(batch)` em `retention.js:462`.
- **Teste discriminador:** caso que define `RETENTION_BATCH_SIZE='12e5'`, depois `'1.5'`, depois `'0x10'` e afirma que vale o default declarado e que o valor entregue a `.limit()` é inteiro; par idêntico para a env lida em `srv/worker/index.js:29`.
- **Mutação que tem de falhar:** restaurar o `num` com `Number()` em `srv/lib/retention.js:60` → o caso falha com 1200000 / 1.5 / 16.

---

#### Portas de ingestão

**[A13](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) + [A20](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — 202 antes do commit, e a bancada que não consegue acusá-lo**

Um conserto só: o código e o caso que lhe dá dente saem juntos, e a mutação é a mesma (`MP32`).

- **Sede (estado final):** `srv/connectors/push.js:232` (`res.status(202).json(...)` dentro do callback de `deps.tx`), `:234-238` (catch que só responde com `!res.headersSent`); bancada em `test/lib/test-push-port.js:99` (`tx: (_tenant, fn) => fn(db)`), única suíte que monta o webhook; montagem de produção em `srv/server.js:22`.
- **Muda:** ANTES, o 202 sai de dentro do callback, antes do commit, e um commit que rejeita encontra `headersSent`; DEPOIS, o callback devolve o resultado e a resposta 202 é escrita depois de o commit retornar — commit que falha vira 5xx, para o broker reentregar (a UNIQUE deduplica). No dublê, `tx` passa a ser uma função cujo commit pode rejeitar.
- **Teste discriminador:** caso em `test/lib/test-push-port.js` que injeta tx cujo commit rejeita depois do callback e afirma resposta 5xx e nenhum job INGEST sobrevivente.
- **Mutação que tem de falhar (`MP32`, medida):** devolver o `res.status(202)` para dentro do callback de `deps.tx` → o caso novo tem de falhar. Hoje a `MP32` sai `exit 0`, com TC-S4P-1, -2 e -8 recebendo 202.

**[A82](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — fonte push sem `pushCredentialHash` não tem caso negativo**

- **Sede (estado final):** `srv/connectors/push.js:87` (`credentialMatches` recusa não-string) e `:198` (guarda de `source.pushCredentialHash`); seed só com hash em `test/lib/test-push-port.js:124-128`.
- **Muda:** entra o caso que falta — as duas guardas permanecem, e passam a ter quem as acuse.
- **Teste discriminador:** caso em `test/lib/test-push-port.js` que semeia fonte push SEM `pushCredentialHash`, faz POST no webhook e afirma 401 tipado (nunca 500) e nenhuma reentrega enfileirada.
- **Mutação que tem de falhar (`M-A-9`, medida):** remover as duas guardas de `push.js:87` e `:198` juntas → o caso novo tem de falhar. Hoje essa mutação sobrevive inteira: `exit 0` em `test-push-port`, `test-source-check` e `test-system-types`.

**[A8](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — leitor da plataforma criado por requisição e por job**

- **Sede (estado final):** `srv/service.js:1345-1346` (a regra "um cliente hdb por processo, nunca um por requisição") × `:1347-1354` (o único ponto que a cumpre); `srv/connectors/push.js:157` (criação) e `:180` (chamada por POST); `srv/connectors/archive.js:80` (um por job ARCHIVE); `srv/lib/platform-reader.js:37-56` (client guardado no closure); único `close()` em `srv/worker/index.js:183`.
- **Muda:** ANTES, `createPlatformReader` é chamado dentro do handler da porta push e dentro do job de arquivamento; DEPOIS, os dois passam a usar um leitor por processo, no molde dos quatro singletons de módulo já existentes (`metering.js`, `credit.js`, `tenant-plan.js`, `retention.js`).
- **Teste discriminador:** caso que faz N POSTs na porta push e enfileira N jobs ARCHIVE com um dublê que registra `create`/`close` do platform-reader: 1 cliente por processo, não N.
- **Mutação que tem de falhar:** voltar a chamar `createPlatformReader` dentro do handler por requisição e por job → o caso tem de falhar.

**[A14](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — instante ausente vira época (1970) em três produtores**

- **Sede (estado final):** `srv/connectors/normalize.js:639`, `:755` e `:961` — `new Date(0).toISOString()` quando falta o instante; consumidores em `push.js:129-141` (não exige `time`), `classifier.js:724-729`, `watchdog.js:159-163`, `retention.js:199-200`, `archive.js:183-188`.
- **Muda:** ANTES, evento sem instante entra com `occurredAt` na época e nenhum consumidor declara o efeito; DEPOIS, os três produtores recusam o evento sem instante utilizável, com erro tipado na porta. Carimbar o relógio de agora continua proibido pelo motivo já escrito em `:753-754` e `:959-960` (o mesmo evento reentregue mudaria de `payloadHash`).
- **Teste discriminador:** TC-WDG-4c (`test/lib/test-watchdog.js`) — fonte cujos eventos chegam sem instante não é declarada muda (`sweep.silent = 0`) — e TC-AGG-SONDA-H10 (`test/integration/test-aggregate-flow.js`) — o grupo não agrega na janela de 1970.
- **Mutação que tem de falhar (`MP8a`/`MP8b`, medidas):** restaurar `new Date(0)` como instante silencioso nos três produtores → os dois casos têm de falhar. As duas sondas já saem vermelhas hoje.

---

#### Classificação e agregação

**[A67](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — evento material não marca match em matriz `firstMatchWins`**

- **Sede (estado final):** `srv/lib/classifier.js:721`, `:728`, `:753`, `:765` e `:820` (cinco ramos de evento material saindo por `continue`) × o invariante declarado em `:856` ("material conta como match para a ordem") e `:931-934`; os vizinhos `:845`, `:857` e `:867` já usam `break`.
- **Muda:** ANTES, os cinco ramos saem por `continue` e a regra seguinte da matriz avalia o mesmo evento; DEPOIS, cada um respeita `firstMatchWins` como os vizinhos — o evento consumido como material encerra a ordem.
- **Teste discriminador:** classificação com matriz `firstMatchWins` e duas regras na ordem [agregação material abaixo do limiar, regra simples que dispararia]: zero achado da 2ª regra para o evento que a 1ª consumiu como material.
- **Mutação que tem de falhar:** devolver `continue` no lugar da marcação de match em qualquer um dos cinco ramos → o caso tem de falhar com o achado indevido. **Sonda a criar:** nenhuma mutação rodou aqui.

**[A68](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — `classifyPending` retorna antes do fecho e deixa estado isento de retenção**

- **Sede (estado final):** `srv/lib/classifier.js:614-620` (`return stats` quando o tenant não tem matriz ativa) × `:1006` (início do fecho de três fases, com o critério de inatividade explicado em `:984-989`); a isenção declarada em `srv/lib/retention.js:261` ("vida máxima de ~49 h").
- **Muda:** ANTES, o ramo deferido sai antes do fecho e `AggregateStates`/`AggregateContributions` ficam sem apagador; DEPOIS, o fecho por inatividade roda também no ramo deferido — que é justamente o caso de matriz desativada que `:984-989` diz alcançar.
- **Teste discriminador:** caso que semeia `AggregateStates`/`AggregateContributions` com `lastEventAt` além do corte num tenant SEM matriz ativa, roda `classifyPending` e afirma estado e contribuições apagados, com `stats.deferred` seguindo `true`.
- **Mutação que tem de falhar:** devolver o `return stats` do ramo deferido para antes do fecho → o caso tem de falhar acusando as linhas sobreviventes.

**[A75](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — `distinctJson` ilegível reinicia mudo e grava `count` incoerente**

- **Sede (estado final):** `srv/lib/classifier.js:791` (`catch { distintos = new Set(); }`, "conteúdo ilegível reinicia (fail-soft)") × `:796` (CAS grava `count: vistoCount + 1`) × os invariantes de `:781-782` ("count É o tamanho do conjunto") e `:253-254` ("o livro nunca encolhe").
- **Muda:** ANTES, o catch zera o conjunto sem aviso e o CAS grava `vistoCount + 1`; DEPOIS, o reinício emite `warn` e o `count` gravado é o tamanho do conjunto resultante.
- **Teste discriminador:** caso unitário que semeia `AggregateStates.distinctJson` com conteúdo ilegível, apresenta um valor novo e afirma (a) `warn` emitido e (b) `count` igual ao tamanho do conjunto resultante, nunca o anterior + 1.
- **Mutação que tem de falhar:** voltar o catch ao reinício mudo com `count: vistoCount + 1` → o caso tem de falhar nas duas asserções. **Sonda a criar:** a `ML5` (catch mutado) sobreviveu a `test-aggregate-flow` (31 ok) e a `test-classifier` (20) por falta de caso, e a `ML4` nunca foi executada — escreva o caso antes de rodar qualquer uma.

---

#### Serviço: regras, matrizes e administração

**[A7](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — `UpsertSimpleRule` aceita árvore junto com condições discretas**

- **Sede (estado final):** `srv/service.js:1001-1002` (o comentário que dá o guard por garantido), UPDATE em `:999` e INSERT em `:1007`, ambos em `cds.db`, fora do before de `Rules` que recusa a combinação (`:851-854`).
- **Muda:** ANTES, a action grava direto e escapa do before; DEPOIS, a guarda de modo vale no corpo da action, nos dois caminhos — o estado que o PATCH recusa passa a ser recusado também no CREATE e no UPDATE, conforme ADR-0033 r.2.
- **Teste discriminador:** TC-DSL-SONDA-1/2 em `test/integration/test-rule-dsl-service.js` — `UpsertSimpleRule` com árvore e condições discretas no mesmo payload devolve 400 no INSERT (`:1007`) e no UPDATE (`:999`).
- **Mutação que tem de falhar (`MP1`, medida):** remover a guarda de modo do corpo da action → os dois casos têm de falhar. As sondas já saem vermelhas hoje.

**[A74](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — `copyRule` publica v1 sem compilar a definição**

- **Sede (estado final):** `srv/service.js:1669-1672` (`copyRule` grava v1 com `buildDefinition`, sem `compile`), contra o before de `Rules` que compila só quando há árvore (`:868-876`, com o `compile` em `:872`); catch que devolve a string crua em `srv/lib/rule-definition.js:128-131`; descarte tardio com `warn` em `srv/lib/classifier.js:289-293`.
- **Muda:** ANTES, definição com `IN_LIST` ilegível é publicada como v1 e só cai no classificador; DEPOIS, `copyRule` compila antes de gravar e recusa na escrita, onde o contrato diz que a porta fecha.
- **Teste discriminador:** `copyRule` de regra cuja definição tem `IN_LIST` ilegível → recusa tipada na própria action, nenhuma `RuleVersion` v1 gravada; o irmão com definição válida continua publicando v1.
- **Mutação que tem de falhar:** remover o `compile` do `copyRule` → o caso tem de falhar com a v1 gravada. **Sonda a criar:** a `ML6` não foi executável na revisão por falta de caso-sonda; o caso vem antes.

**[A40](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — `replayArchive` sem um caso sequer**

- **Sede (estado final):** `srv/service.js:1301-1327` — predicado de sobreposição em `:1310-1311`, recusa em `:1312-1314`, um job ARCHIVE por objeto em `:1316-1322`; porta `@(requires: ['TenantAdmin'])` em `srv/service.cds:302`, hoje coberta só pela guarda genérica C2 de `test/lib/test-model-coverage.js:102-125`, que aceita a troca de `TenantAdmin` por `Admin`.
- **Muda:** entram os casos que faltam; o handler permanece.
- **Teste discriminador:** casos para `replayArchive` — janela que se sobrepõe a objetos existentes, janela sem objeto que a cubra (recusa) e N objetos → N jobs ARCHIVE —, mais um caso de autorização que amarre o papel exigido ao declarado em `service.cds:302`.
- **Mutação que tem de falhar:** inverter o predicado de sobreposição (`:1310-1311`) e, em separado, trocar `TenantAdmin` por `Admin` na porta → os casos novos têm de falhar.

**[A62](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — `$select` sem `name` devolve `description` na língua do banco**

- **Sede (estado final):** `srv/service.js:744` (o complemento do before READ acrescenta `origin`, `ruleKey` e `pack_packId`) × `:775` (a identidade da matriz no catálogo é o TEXTO, `idx.get('matrix:' + linha.name)`); a promessa está em `:719-720`.
- **Muda:** ANTES, `name` fica fora do complemento; DEPOIS, `name` entra no complemento e a troca de idioma alcança a `description` mesmo quando o cliente não pede `name`.
- **Teste discriminador:** READ de matrizes com `$select=description` e `Accept-Language` de locale traduzido, SEM pedir `name`, afirmando `description` traduzida; o irmão com `name` no `$select`, que já passa, continua passando.
- **Mutação que tem de falhar:** remover `name` do complemento do before READ → o caso tem de falhar devolvendo o texto na língua do banco. **Sonda a criar:** nenhuma mutação rodou aqui.

**[A118](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — `setMatrixActive` troca o autor da ativação a cada chamada**

- **Sede (estado final):** `srv/service.js:2223-2231` — lê só `ID` e `name` e regrava `active`, `activeChangedBy` e `activeChangedAt` (`:2229-2230`) sem comparar com o estado atual; o assistente do shell envia sempre `active: true` (`Wizard.controller.js:1192`).
- **Muda:** ANTES, repetir o mesmo valor regrava autor e instante; DEPOIS, a escrita de `activeChangedBy`/`activeChangedAt` acontece só na transição real de `active`.
- **Teste discriminador:** `setMatrixActive(active: true)` por um usuário, repetido por OUTRO usuário: `activeChangedBy`/`activeChangedAt` continuam os do primeiro; uma transição real (`true → false`) atualiza os dois.
- **Mutação que tem de falhar:** remover a comparação com o estado atual (regravar sempre) → o caso falha ao ver o segundo usuário como autor da ativação. **Sonda a criar:** nenhuma mutação rodou aqui.

**[A35](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — `PATCH {connectorType: null}` apaga o pin do SCAN**

- **Sede (estado final):** `srv/service.js:600-607` (a guarda recusa só tipo preenchido), `:573` (`tipoNoPayload` falso para `null` e `''`) × `srv/connectors/scan.js:274-275` (o pin só grava onde `connectorType` é null, então `''` nunca volta); contrato em `db/schema.cds:195-196`.
- **Muda:** ANTES, o CRUD de Admin apaga o pin e deixa a fonte push sem regime; DEPOIS, `connectorType` nulo ou vazio no PATCH é recusado (ou descartado) e o pin permanece.
- **Teste discriminador:** TC-CFE-13 — PATCH de Admin com `connectorType: null` (e com `''`) numa fonte já pinada pelo SCAN: recusa ou descarte, com o pin intacto.
- **Mutação que tem de falhar (`MP49`, medida):** remover a guarda nova (voltar a exigir apenas tipo preenchido, `:600-607`) → TC-CFE-13 tem de falhar.

**[A36](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — CRUD de Admin grava estado dos executores**

- **Sede (estado final):** `srv/service.js:625` (o before UPDATE sai com `continue` quando o PATCH não mexe na cadência) e `srv/service.cds:68` (a projeção exclui só `pushCredentialHash`); anti-retrocesso vive só no WHERE dos executores (`archive.js:392-393`, `scan.js:263-264`).
- **Muda:** ANTES, `scanWatermarkTo`, `archiveWatermarkTo`, `apiBudgetTokens` e `apiBudgetRefillAt` chegam ao banco pelo PATCH; DEPOIS, o before UPDATE recusa ou descarta esses campos em qualquer caminho — inclusive fora da cadência.
- **Teste discriminador:** TC-CFE-13s — PATCH de Admin em `Sources` com os quatro campos: nenhum é gravado.
- **Mutação que tem de falhar (`MP50`, medida):** remover o descarte/recusa dos campos de estado → TC-CFE-13s tem de falhar. Hoje as três colunas medidas são gravadas.

**[A76](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — a listagem de parâmetros contradiz a guarda**

- **Sede (estado final):** `srv/service.js:1361-1362` e `:1386` (`listTenantParameters` normaliza plano desconhecido para FREE: `MAX_SOURCES=1`, `MIN_SCAN_MINUTES=60`), irmão latente em `:1438` × `srv/lib/tenant-plan.js:141` (`limitsFor` devolve `{ conhecido: false, maxSources: null, minScanMinutes: 0 }`).
- **Muda:** ANTES, a listagem tem a própria normalização; DEPOIS, ela lê a mesma fonte das guardas (`limitsFor`), e o `:1438` acompanha.
- **Teste discriminador:** tenant de plano fora do catálogo — `listTenantParameters` devolve exatamente o que `limitsFor` diz (`maxSources` ausente/nulo, `minScanMinutes` 0); no par, criar 2 fontes e agendar cadência abaixo de 60 min funciona, provando que listagem e guarda concordam.
- **Mutação que tem de falhar:** repor o `plan ?? 'FREE'` na normalização da listagem → o caso falha pela divergência entre o valor listado e o aplicado.

**[A55](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — teto mensal de tokens clampado com o tier literal `'FREE'`**

- **Sede (estado final):** `srv/lib/ai/metering.js:135` — `const cap = clampSetting(KNOB, raw, 'FREE', logger);`, enquanto o molde que o cabeçalho invoca (`capOf`, `srv/lib/credit.js:234`) passa o plano real.
- **Muda:** ANTES, literal `'FREE'`; DEPOIS, o plano resolvido do tenant, como no molde citado pelo próprio cabeçalho (`:18-20`).
- **Teste discriminador:** caso em `test/lib` que chama `checkBudget` para um tenant em `STANDARD` com dublê de `clampSetting`, afirmando que o 3º argumento recebido é `'STANDARD'`; complementado por um caso que injeta um `TIER_DEFAULT` distinto para `AI_MONTHLY_TOKEN_CAP` e afirma o teto do tier certo.
- **Mutação que tem de falhar:** devolver o literal `'FREE'` ao 3º argumento em `metering.js:135` → o caso tem de falhar. Hoje ele não existe e a suíte fica verde com o literal.

**[A145](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — `catch (e) { return req.reject(e) }` repassa defeito de programação**

- **Sede (estado final):** `srv/service.js:2749-2751` (`listSourceCandidates`) e `:2790-2792` (`checkSourceDestination`), contra o irmão tipado do mesmo arquivo em `:2069-2074`.
- **Muda:** ANTES, qualquer erro vira rejeição tipada; DEPOIS, só erro tipado é rejeitado e o resto é relançado como defeito, no molde de `:2069-2074`.
- **Teste discriminador:** forçar um erro NÃO tipado (por exemplo `TypeError`) dentro de `listSourceCandidates` e de `checkSourceDestination` e afirmar que ele é relançado, não convertido em resposta tipada; e um caso com erro tipado, que continua rejeitando.
- **Mutação que tem de falhar (`ML8a`/`ML8b`, medidas):** voltar ao `catch (e) { return req.reject(e) }` nos dois pontos → os casos de erro não tipado têm de falhar. Hoje as duas mutações sobrevivem a `test-authz` (32), `test-source-check` (18) e `test-destinations` (17).

**[A45](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — plano desconhecido sai do extrato como `QUOTA`**

- **Sede (estado final):** `srv/lib/credit.js:185` — `if (!conhecido || plan === 'FREE')` devolve `mode: 'QUOTA'` com `balance: null`; contrato em `docs/api/06_Credito_e_Consumo.md:75` e `:77` e em `done/PLAN_CTX_CREDITO_CONSUMO.md:233`; princípio em `srv/lib/tenant-plan.js:38-41`.
- **Muda:** ANTES, desconhecido e FREE caem no mesmo ramo; DEPOIS, a condição é só `plan === 'FREE'`, e desconhecido segue para o extrato indisponível (`balance: null`), como o ramo irmão de `:190-193` já faz para concessões indisponíveis.
- **Teste discriminador:** `statement()` com `limitsFor` devolvendo `conhecido: false` (plataforma fora e tenant sem linha) e com plano fora do catálogo: a resposta não sai em `mode: 'QUOTA'` — sai como indisponível, conforme `06:75`.
- **Mutação que tem de falhar:** restaurar a condição `!conhecido || plan === 'FREE'` em `credit.js:185` → o caso tem de falhar. Hoje os dublês de `test/lib/test-credit.js` só usam `conhecido: true`, e o ramo não é exercitado.

---

#### Copiloto e IA

**[A6](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — FK de escopo anulada alarga o teto para o tenant inteiro**

- **Sede (estado final):** `srv/ai-service.js:1061-1066` (a continuação monta o teto com `escopoNormalizado` das FKs) × `srv/ai-service.cds:99-102` e `:214` (escopo congelado e imutável por contrato) × `srv/lib/referential-integrity.js:78`, `:113`, `:150` (as três arestas são ANULA).
- **Muda:** ANTES, FK nula produz `{}` — teto igual ao tenant inteiro; DEPOIS, continuar conversa cujo alvo de escopo desapareceu é recusado, ou o teto congelado é preservado; em nenhum caminho o escopo alarga.
- **Teste discriminador:** TC-MAN-6 estendido (a sonda `MP2`, em `test/lib/test-ia-conversa.js:3559-3581`) — continuar conversa cujo `system_ID` foi anulado: turno recusado ou teto congelado mantido; hoje é aceito com `plan.scope = {}`.
- **Mutação que tem de falhar (`MP2`, medida):** remover a guarda nova (voltar a derivar o teto do `escopoNormalizado` das FKs, sem tratar FK nula) → a sonda tem de falhar.

**[A79](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — bifurcação nasce apontando para conversa excluída**

- **Sede (estado final):** `srv/ai-service.js:1079` (único SELECT da origem, na tx de estado), `:1185` (`branchOf_ID: estado.origem ? estado.origem.ID : null`) e `:1365` (INSERT da conversa na tx2, sem re-conferência); `srv/lib/referential-integrity.js:179` só ANULA na exclusão; sem FK no banco (`db/schema.cds:944-945`).
- **Muda:** ANTES, a origem é lida uma vez e só vira `branchOf_ID` na tx2; DEPOIS, a tx2 re-confere a origem antes do INSERT — origem sumida dá `branchOf_ID` nulo com `branchContext` preservado, o estado que a tela sabe ler.
- **Teste discriminador:** apagar a conversa de origem entre a tx de estado e a tx2 (gancho/dublê no ponto de geração) e afirmar que a bifurcada nasce com `branchOf_ID` NULO, nunca com o id morto.
- **Mutação que tem de falhar:** remover a re-conferência da origem dentro da tx2 → o caso tem de falhar com a bifurcada apontando para conversa inexistente.

**[A135](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — `executedPlan` morto e o marcador `analysisFallback` que nunca chega ao trace**

- **Sede (estado final):** `srv/lib/ai/context-builder-scoped.js:1407-1413` (definição), `:1416` (export), `:1411` (o marcador), promessa em `:33-35`; o handler espalha `context.analysis` por conta própria em `srv/ai-service.js:1288` e `:1313`, e quem escreve `context.analysisFallback` (`:1385`) não tem leitor vivo.
- **Muda:** ANTES, as 4 ocorrências de `executedPlan` são dois comentários, a definição e o export; DEPOIS, o handler passa pela fronteira nomeada em `:33-35`, e `AiTraces.plan` e `ChatResult.plan` carregam `analysisFallback` quando houve fallback.
- **Teste discriminador:** caso que força o fallback de análise e afirma `analysisFallback` presente no plano gravado (`AiTraces.plan`) e no `ChatResult.plan`.
- **Mutação que tem de falhar:** espalhar `context.analysis` sem o marcador (exatamente o que o handler faz hoje) → o caso tem de falhar. Hoje a ausência do marcador é invisível para toda a suíte.

**[A58](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — chave herdada do protótipo passa pela validação de campo**

- **Sede (estado final):** `srv/lib/ai/context-builder-scoped.js:425` (`const coluna = view.dimensions[campo];` com `if (!coluna)` em `:426`) e `:471` (`if (!view.dimensions[d])`); o módulo se declara defesa em profundidade em `:74-75`, e a 1ª trava está em `analysis-planner.js:261-268`.
- **Muda:** ANTES, truthiness — `constructor`/`toString` devolvem função e passam; DEPOIS, `Object.hasOwn(view.dimensions, campo)` (ou mapa de protótipo nulo) nos dois pontos.
- **Teste discriminador:** caso unitário que chama `filtrosDoSpec`/`dimensoesDoSpec` DIRETO, sem passar pelo planner, com `field: 'constructor'` e `groupBy: ['toString']`, afirmando as notas `filter_field_not_allowed` / `dimension_not_aggregable` e zero cláusula CQN gerada.
- **Mutação que tem de falhar:** trocar `Object.hasOwn` de volta pelo truthiness → o caso tem de falhar acusando a cláusula gerada a partir da chave herdada.

**[A31](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — `clientTurnId` literal na coleção e 409 não documentada**

- **Sede (estado final):** `docs/api/requests/ia.http:60`, `:73`, `:87`, `:102`, `:143`, `:220` (literais), `:46` (única menção ao contrato); `srv/ai-service.js:1024-1025` (409 `ai_client_turn_id_in_use`); doc 07 §3.5 (`:169`) afirmando "Linha de outro dono não casa — segue como turno novo" e §3.7 sem o código.
- **Muda:** os literais dão lugar a valor por execução na coleção; o doc 07 §3.7 passa a listar `ai_client_turn_id_in_use` e o §3.5 deixa de afirmar o contrário do que o código faz.
- **Teste discriminador:** caso que exercita `clientTurnId` já usado por outro dono e afirma 409 `ai_client_turn_id_in_use`; somado à verificação estática de que o 07 §3.7 lista o código, o §3.5 não o contradiz e a coleção não repete literais entre execuções.
- **Mutação que tem de falhar:** trocar o reject de `ai-service.js:1024-1025` por "segue como turno novo" (a frase do 07 §3.5) → o caso tem de falhar.

**[A30](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — a prova de exclusão sem órfã não consegue falhar**

- **Sede (estado final):** `docs/api/requests/ia.http:189-193` (request 17) × `srv/ai-service.js:893-895` (o before READ de `AiMessages` restringe `conversationId` às conversas existentes do usuário, então o GET volta vazio com ou sem órfã), `:883-885`, `:1671` (DELETE de `AiMessages`/`AiTraces` no `deleteConversation`), `:1538`.
- **Muda:** a prova sai da coleção e vira caso de teste; a request 17 é reescrita para afirmar só o que demonstra — o GET não distingue órfã.
- **Teste discriminador:** caso que exclui a conversa e afirma, lendo `AiMessages` e `AiTraces` direto no banco (fora do filtro do serviço), zero linha remanescente por `conversation_ID`.
- **Mutação que tem de falhar:** remover o DELETE de `AiMessages`/`AiTraces` do `deleteConversation` (`ai-service.js:1671`) → o caso novo tem de falhar. Hoje a request 17 continua verde com essa mutação aplicada.

**[A5](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — o 403 promete leitura que o serviço recusa**

- **Sede (estado final):** `srv/lib/errors.js:163` e `_i18n/messages*.properties:88` (`ai_conversation_forbidden`) × `srv/ai-service.js:879-896` (os três before READ filtram por dono para todo papel).
- **Muda:** ANTES, o texto afirma que administradores leem todas as conversas do tenant para auditoria; DEPOIS, o texto dos dois bundles descreve a regra aplicada — sem promessa de leitura por Admin/TenantAdmin.
- **Teste discriminador:** caso que renderiza `ai_conversation_forbidden` nos dois locales e afirma que a frase não promete leitura por Admin/TenantAdmin, pareado com um caso de runtime em que Admin recebe 403 ao ler conversa alheia.
- **Mutação que tem de falhar:** reintroduzir a frase "Administrators read every conversation…" em `messages*.properties` → o caso tem de falhar.

**[A9](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — 409 genérico sai misturado em `en`**

- **Sede (estado final):** `srv/lib/errors.js:783-788` — os literais em pt estão em `:785-786` (`{entity}` = "um registro em '<label>'" e `{key}` = "'<key>' repetido"); o hook G1 que emite o 409 está em `srv/service.js:298`; o cabeçalho decide o idioma na cadeia e declara os templates em inglês (ADR-0032).
- **Muda:** ANTES, o builder injeta fragmentos literais em pt nos templates; DEPOIS, os fragmentos vêm da cadeia de i18n, e a frase sai inteiramente no idioma pedido.
- **Teste discriminador:** caso que renderiza `entity_duplicate_key` nos dois locales e afirma frase inteiramente no idioma pedido — em `en`, zero ocorrência de "um registro em" e de "repetido".
- **Mutação que tem de falhar:** reintroduzir os literais em pt em `errors.js:785-786` → o caso tem de falhar. Hoje ele passa: `grep 'um registro em' test/` → vazio.

**[A120](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — as 6 operações do `AiAssistService` herdam `AI.Read`**

- **Sede (estado final):** `srv/ai-service.cds:29` (`@(requires: ['AI.Read'])` no serviço) × as 6 operações em `:68`, `:122`, `:136`, `:196`, `:223` e `:224`, inclusive `rename` e `delete`, que herdam um direito de LEITURA; o vizinho `srv/service.cds` declara 32 `@requires` para 28 operações, conforme `cap-backend.md §7.2 r3`.
- **Muda:** cada uma das 6 operações declara o próprio `@requires`, e o direito exigido por `rename`/`delete` fica visível para decisão em vez de invisível por herança.
- **Teste discriminador:** validação estática — toda action/function de `srv/ai-service.cds` tem `@requires` na própria declaração (6 de 6) —, somada ao caso de authz existente que afirma 403 para quem não tem o direito em cada uma das 6.
- **Mutação que tem de falhar:** apagar o `@requires` de `rename` → a validação estática cai de 6 para 5 e reprova. Nota honesta: em runtime a herança mantém o mesmo efeito, então o discriminador desta linha é estático por natureza; o efeito fica com o caso de authz.

---

#### Provisionamento (sidecar)

**[A12](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) + [A73](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — assinatura sem linha em `Tenants` e trilha muda a partir da 2ª mudança**

Os dois defeitos corrigíveis do mesmo provisionamento entregam juntos; a lacuna de desenho do mesmo assunto (A132) é DT e não entra aqui.

- **Sede (estado final):** `mtx/sidecar/lib/lifecycle.js:72-75` (o `annotate` engole a falha com `logger.warn` em `:74`) e `:90` (`upsertOnSubscribe`, único criador da linha de `Tenants`); `mtx/sidecar/lib/platform.js:186-191` (`log()` faz `SELECT COUNT(*) … step = ? AND status = 'OK'` e devolve `{ inserted: false }`) × `:90-92` (a promessa de registrar toda mudança REAL) e `:114` (`plan-changed`).
- **A12 — muda:** ANTES, `upsertOnSubscribe` roda dentro do `annotate`, e a assinatura fica ACTIVE na plataforma sem linha em `Tenants` (sem SCAN/INGEST/DIGEST/RETENTION, push em 404, `markUnsubscribed` atualizando 0 linhas sem lançar); DEPOIS, a criação da linha sai do caminho que engole: a falha derruba a assinatura ou é reconciliada numa 2ª porta.
  - **Teste discriminador:** subscribe em que `upsertOnSubscribe` falha — a assinatura falha (ou a linha é reconciliada), e em nenhum caminho o tenant fica ACTIVE sem linha em `Tenants`.
  - **Mutação que tem de falhar:** reenvolver `upsertOnSubscribe` no catch que só faz `logger.warn` (`lifecycle.js:74`) → o caso tem de falhar.
- **A73 — muda:** ANTES, a dedupe por `(tenant, passo, OK)` vale para todo passo; DEPOIS, ela vale só para passos idempotentes — passos que carregam valor (`plan-changed`, `subscription-payload-keys`) registram cada ocorrência.
  - **Teste discriminador:** caso em `test-sidecar-lifecycle` que roda `setPlan` FREE→STANDARD→FREE→STANDARD e afirma TRÊS linhas `plan-changed` no `ProvisioningLog`, com `from`/`to` corretos em cada uma.
  - **Mutação que tem de falhar:** repor a dedupe cega por `(tenant, passo, OK)` para o passo `plan-changed` → o caso tem de falhar contando uma linha só. **Sonda a criar:** `grep -c plan-changed test-sidecar-lifecycle.js` → 0; o caso vem antes da mutação.

---

#### Bancada

**[A18](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — o dublê aceita entidade e coluna que não existem**

- **Sede (estado final):** `test/lib/test-ia-conversa.js:252` (coluna inexistente devolve `undefined`), `:254` (só associação não declarada lança), `:306` (entidade não semeada devolve `[]`), `:453-465` (o `cds.tx` dublado restaura o snapshot inteiro) × `srv/ai-service.js:1535-1536` — rename e delete de conversa rodam SÓ nesse dublê.
- **Muda:** o dublê passa a ser estrito contra o CSN: CQN sobre entidade fora do modelo ou sobre coluna inexistente lança, como em produção.
- **Teste discriminador:** casos do dublê — CQN sobre entidade fora do CSN e sobre coluna inexistente têm de lançar; rename e delete de conversa exercitados sob o dublê estrito.
- **Mutação que tem de falhar:** trocar o nome da entidade no CQN de `renameConversation`/`deleteConversation` (`ai-service.js:1535-1536`) por um inexistente → a suíte tem de falhar. Hoje ela sai verde.

**[A39](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — dois casos provam comportamento por `readFileSync`**

- **Sede (estado final):** `test/lib/test-ia-copiloto.js:238-251` (TC-IAC-7) e `:364-376` (TC-IAC-21) × `srv/ai-service.js:993-997` (catch da colisão UNIQUE do `explainFinding`, com a releitura em `:994`) e o metering do uso que vem no erro.
- **Muda:** os dois casos deixam de aferir texto do fonte e passam a executar os caminhos.
- **Teste discriminador:** casos que executam os dois caminhos — colisão UNIQUE do `explainFinding` forçando a releitura (chamadas concorrentes, não sequenciais) e erro do provedor com `usage` no corpo, afirmando o `metering.record` do uso do erro.
- **Mutação que tem de falhar (`MP25`/`MP26`, medidas):** tornar inalcançáveis o catch do orchestration (`MP25`) e o releitor (`MP26`) → os casos novos têm de falhar. Hoje TC-IAC-21 e TC-IAC-7 ficam verdes com as duas mutações aplicadas.

**[A80](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — o leitor da plataforma não roda em suíte nenhuma**

- **Sede (estado final):** `srv/lib/platform-reader.js` (Node puro, `hdb` exigido lazy dentro da fábrica) × `test/integration/test-admin-surface.js:36-54` (troca o módulo no `require.cache`), `test/integration/test-scan-pipeline.js:645-653` (TC-CTX-23c prova o alias por regex sobre o fonte); as demais suítes injetam `_setPlatformReader` ou `listTenants`.
- **Muda:** entra a suíte que falta, em `test/lib`, construindo o leitor com um cliente `hdb` falso.
- **Teste discriminador:** a suíte nova afirma (a) que as colunas voltam pelo alias em aspas e são lidas com a caixa certa, (b) que o cliente é fechado também no caminho de erro e (c) o fail-closed tipado `platform_unavailable` na escrita.
- **Mutação que tem de falhar:** tirar as aspas do alias de uma coluna e suprimir o `close()` do caminho de erro → a suíte nova tem de falhar nas duas. Hoje nenhuma suíte acusa.

**[A147](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — o mapa de mutações nomeia o caso errado**

- **Sede (estado final):** `test/integration/test-aggregate-flow.js:37` — `M-EXA-2 decidir pelo contador materializado → TC-EXA-3`, enquanto quem morde é TC-EXA-2b (`:570`) e TC-EXA-3 (`:503`) fica verde.
- **Muda:** a linha `:37` passa a nomear o caso que de fato falha.
- **Teste discriminador:** rodar a forma da `M-EXA-2` (`MP38`) e conferir que o caso que falha é exatamente o nomeado no mapa do cabeçalho.
- **Mutação que tem de falhar (`MP38`, medida):** aplicar a `M-EXA-2` → `exit 1` com FAIL só em TC-EXA-2b e TC-EXA-3 verde; se o cabeçalho continuar dizendo TC-EXA-3, a conferência reprova.

---

### 4.2 Implementação — shell

Todas as âncoras desta subseção são do repositório `mav-context-engine-shell`, no estado medido em 2026-09-11 (coluna **estado final** da §4 da revisão). Cada item traz o achado com link para a [§4 da revisão](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados), o `arquivo:linha` onde a correção mora, o caso discriminador e a mutação que tem de derrubar esse caso.

**Sede dos casos.** As sondas que provaram os fatos (`harness-matrices.js`, `harness-wizard.js`, `harness-c14.js`, `probe-apply.js`, `probe-erros.js`, `probe-l18.js`, `h24-clientes.js`, `d8-*.js`) rodaram no diretório de trabalho da revisão, fora dos dois repositórios; delas restam as saídas no anexo ([`onda-b-classes.md`](../anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/onda-b-classes.md), [`onda-b-mutacoes.md`](../anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/onda-b-mutacoes.md), [`onda-b-cetico.md`](../anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/onda-b-cetico.md)). Nenhuma delas é caso permanente: cada discriminador abaixo nasce em `tools/test-verbos-runtime.js` (ou na suíte `tools/test-*.js` nomeada no item) e passa a rodar na cadeia `npm run lint` → `check:front`.

**Protocolo de mutação.** Toda mutação é aplicada numa cópia temporária do repositório, com a raiz passada por `process.argv[2]` (`tools/check-deps.js:15`, `tools/check-i18n.js:27`, `tools/check-shared.js:42`, `tools/test-verbos-runtime.js:134`), e o item só fecha quando o caso novo falha sob a mutação e passa sem ela. Mutação registrada como sobrevivente na §4 está marcada no item; onde a mutação foi especificada e ainda não rodou, o item diz isso na letra.

#### Já corrigidos pela entrega concorrente (sem tarefa)

- [B9](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — troca de pack descartando a matriz do pack anterior: corrigido por [PROMPT_CTX_PACKS_AUDITLOG_POR_AREA](../PROMPT_CTX_PACKS_AUDITLOG_POR_AREA.md) ETAPA 7. `onPackSelect` (`apps/ctx-onboarding/webapp/controller/Wizard.controller.js:930-944`) descarta `/matrix`, `/installDone`, `/installText` e `/matrixMissing` na troca de pack, e `_ensureInstall` (`:968`) deixa de devolver a matriz do pack antigo. O caminho tem caso: TC-ONB-1, com o controle TC-ONB-2.
- [B15](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — DT com as duas linhas que o código desmentia: corrigido por [PROMPT_CTX_PACKS_AUDITLOG_POR_AREA](../PROMPT_CTX_PACKS_AUDITLOG_POR_AREA.md) ETAPA 11. `DT-CTX-ONBOARDING-SEGUNDA-VISITA-01` foi reescrita como `⚠️ PARCIAL — falta observar em tela a 2ª visita` (`docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md:334-342`, `docs/debt/DIVIDAS_PENDENTES.md:38`), com prioridade Média.

#### 4.2.1 `ctx-matrices`

**S1 · [B1](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — a releitura do cabeçalho que falha em silêncio**
- **Onde:** `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js:102-104` (o `.catch` de `:103`) × chamadores `:191` (onSave), `:234` (onConfirmPublish → `:1060-1064`), `:297` (onToggleActive), `:518` e `:850`.
- **Mudança:** `_refreshHeader` propaga a rejeição para `fail()`; os chamadores que hoje só emitem toast passam a exibir o aviso e a não marcar a versão anterior como "em vigor". O `.catch` que engole fica só no ramo de 401, que o `session-guard` (`apps/shared/session-guard.js:258`, `:306-316`) já trata.
- **TC discriminador:** `harness-matrices` M2 promovido a caso — `Backend.one` (cabeçalho) rejeita 503 depois de `publishMatrix` resolver e `Backend.list` resolve: o caso exige `fail()`/aviso e nenhuma versão anterior marcada "em vigor". M1 é o gêmeo em `onToggleActive`: nenhum toast `msgActivated` com `matrix.active` desatualizado.
- **Mutação que tem de falhar:** restaurar `_loadMatrix().catch(function () { /* o erro real já apareceu */ })` em `:103`.

**S2 · [B23](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — cadeia de vínculos que termina sem tratador**
- **Onde:** `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js:507-521` e `:848-853`, com `_loadBindings` (`:333-339`) e `_loadScopes` (`:734-740`).
- **Mudança:** `.catch(function (err) { that.fail(err); })` antes do `.finally` nos dois confirmadores, e a cadeia devolvida por `return` em `:507` e `:848`; `_loadBindings` e `_loadScopes` deixam de devolver `Backend.list().then()` sem tratador.
- **TC discriminador:** `create` resolve e `_loadBindings`/`_loadScopes` rejeitam — a rejeição chega a `fail()` e nenhuma promessa termina sem tratador.
- **Mutação que tem de falhar:** remover o `.catch` antes do `.finally` em `:507-521` e `:848-853`.
- **Depende de:** S1 — os dois itens tocam os mesmos chamadores `:518` e `:850`; aplicar na mesma passada.

**S3 · [B27](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — toast de rascunho para salvamento que não abre rascunho**
- **Onde:** `apps/ctx-matrices/webapp/i18n/i18n.properties:154` (`msgSaved`) e `:59`; `controller/MatrixObjectPage.controller.js:96-98` × `mav-context-engine/srv/service.js:1685` (`MATRIX_DRAFT_FIELDS`) e `:1692` (`MATRIX_DEEP_FIELDS`).
- **Mudança:** o toast é escolhido pelo campo salvo — `digestEveryMinutes` está fora das duas listas do flip e é lido ao vivo pelo digest (`mav-context-engine/srv/lib/notify/digest.js:82`); só `name`, `description` e `firstMatchWins` respondem com a frase de rascunho. O JSDoc de `:96-98` é alinhado ao código depois da mudança.
- **TC discriminador:** salvar apenas `digestEveryMinutes` numa matriz publicada — nenhum toast de rascunho e nenhuma tarja de rascunho; salvar `name`/`description`/`firstMatchWins` mantém o toast de rascunho.
- **Mutação que tem de falhar:** voltar `msgSaved` único em todos os caminhos de salvar.

**S4 · [B5](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — liveness do vínculo × flip para rascunho**
- **Onde:** shell — `apps/ctx-matrices/webapp/i18n/i18n.properties:65` (`contentDraftExplain`) × `:199` (`tipToggleBinding`) e `:318`, `controller/MatrixObjectPage.controller.js:619-623`, `model/Lifecycle.js:65-69`. Backend — `mav-context-engine/srv/service.js:2001-2003` e `:2028-2041`, com `flipToDraft` em `:1756-1764`.
- **Mudança:** o flip para rascunho passa a filtrar por campo (mudança de `enabled`/`active` não abre rascunho) e `Lifecycle.decorate` deixa de pôr `contentDraftExplain` em todo status draft, nomeando a causa do rascunho. As duas frases sobre o mesmo clique passam a concordar.
- **TC discriminador:** ligar/desligar `MatrixRules.enabled` e `MatrixSources.active` numa matriz PUBLICADA — o backend não flipa para draft e o cabeçalho não acende `contentDraftExplain`.
- **Mutação que tem de falhar:** voltar `flipToDraft` sem filtro de campo em `srv/service.js:2001-2003`/`:2028-2041` e `Lifecycle.js:65-69` incondicional.

**S5 · [B30](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — subir vínculo com `sortOrder` empatado**
- **Onde:** `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js:671-679` (JSDoc) × `:697-709` (`_move`).
- **Mudança:** `_move` renumera os empatados em vez de gravar só o par, de modo que subir o item do meio troque com o vizinho imediato.
- **TC discriminador:** M3 do `harness-matrices` promovido a caso — vínculos `[A0, B0, C0]`, item `/1`, `_move(-1)` → ordem final B, A, C.
- **Mutação que tem de falhar:** voltar o `_move` que grava só o par (`B {sortOrder:0}`, `A {sortOrder:1}`) sem renumerar os empatados.

**S6 · [B39](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — texto de vazio afirmando ausência total sob filtro**
- **Onde:** `apps/ctx-matrices/webapp/view/MatrixList.view.xml:101-106`, `view/fragments/LinkRulesDialog.fragment.xml:18`, `LinkSourcesDialog.fragment.xml:12` × `controller/MatrixList.controller.js:80-97` (`:96` faz `setData` da lista já filtrada); `i18n/i18n.properties:99` e `:233`.
- **Mudança:** o `noDataText` é escolhido pelo estado — texto de "nada corresponde ao filtro" quando há busca/filtro ativo, e o de ausência total só com a coleção vazia sem filtro.
- **TC discriminador:** `MatrixList` e os dois diálogos com busca/filtro que esvaziam a lista — o `noDataText` é o de filtro; com a coleção vazia e sem filtro, o de ausência total.
- **Mutação que tem de falhar:** voltar o `noDataText` único (`i18n:99`/`:233` incondicionais).

**S7 · [B81](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — termo de busca que atravessa a troca de matriz**
- **Onde:** `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js:57-61` (`_onRouteMatched`) × `:367-387` (`_applyBindingSearch`, `:378`) e `:681-696`; `view/MatrixObjectPage.view.xml:310-317` (SearchField `sfBindings`, sem binding).
- **Mudança:** `_onRouteMatched` zera o `sfBindings` junto com `/editMode`, de modo que a matriz seguinte abra com a lista e a contagem sem filtro.
- **TC discriminador:** entrar na matriz A, digitar termo no `sfBindings`, navegar para a matriz B — campo vazio, lista completa de vínculos e contagem sem filtro.
- **Mutação que tem de falhar:** remover o zeramento do SearchField em `_onRouteMatched`.

**S8 · [B82](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — página da matriz anterior sob leitura que rejeita**
- **Onde:** `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js:57-78` (`_matrixId` trocado antes das leituras; catch de `:73-74`) × `:143-196` (`onSave`, PATCH em `:188` pela diferença do `_original`) e `:269-296` (`onToggleActive`).
- **Mudança:** o catch de `_loadAll` volta à lista, como já fazem `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js:254-255` e a referência Sentinel (`MatrixObjectPage.controller.ts:67-68`), em vez de deixar na tela o conteúdo da matriz anterior com a chave nova.
- **TC discriminador:** rota para a matriz B com `_loadAll` rejeitando — a tela não exibe dados da matriz A e nenhum PATCH sai com a chave de B usando o `_original` de A.
- **Mutação que tem de falhar:** voltar o catch de `_loadAll` a só `fail(err)`, mantendo `_matrixId` já trocado.

**S9 · [B94](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — clique na linha abrindo diálogo editável para Viewer**
- **Onde:** `apps/ctx-matrices/webapp/view/MatrixObjectPage.view.xml:406` (`ColumnListItem type=Active press=.onBindingPress`, sem `visible`) × `controller/MatrixObjectPage.controller.js:532-534` (`_openBindingDialog`) e `:602-604` (`Backend.update(MatrixRules)`); `view/fragments/EditBindingDialog.fragment.xml:16`, `:59`.
- **Mudança:** a rota de clique na linha respeita a mesma permissão do botão Editar vínculo — sem `canAdmin`, o diálogo abre em leitura (sem Salvar) ou não abre.
- **TC discriminador:** `onBindingPress` com `canAdmin=false` — diálogo em leitura ou fechado, e nenhum PATCH em `MatrixRules` emitido.
- **Mutação que tem de falhar:** remover a checagem de `canAdmin` de `onBindingPress`/`_openBindingDialog` (`:532-534`).

#### 4.2.2 `ctx-onboarding`

**S10 · [B2](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — "0 eventos, 0 achados" com a contagem falhando**
- **Onde:** `apps/ctx-onboarding/webapp/controller/Wizard.controller.js:1258-1261` (`_finishRun`), `:27`, `:1204` × `:1325-1337` (o `.then(null)` que só trata `undefined`/401/403); `service/Api.js:219-223` (`:222`).
- **Mudança:** `Api.count` distingue contagem ausente de zero, e `_finishRun` mostra texto de contagem desconhecida em vez do `0` do `initialState`, com o erro passando por `ApiError.handle`.
- **TC discriminador:** W4 do `harness-wizard` promovido a caso — `Api.count` rejeita 503 e `_scanClosedAt = agora−61 s`: `resultText` não afirma `0¦0` e `ApiError.handle` é chamado ao menos uma vez.
- **Mutação que tem de falhar:** voltar `Number.isFinite(Number(n)) ? Number(n) : 0` em `service/Api.js:222` e o `0` do `initialState` em `_finishRun`.

**S11 · [B3](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — textos do caminho de criação na retomada**
- **Onde:** `apps/ctx-onboarding/webapp/i18n/i18n.properties:96`, `:204`, `:80`, `:173`, `:164`, `:82` × `controller/Wizard.controller.js:769-783` e `:865-888` (a adoção da fonte, sem POST).
- **Mudança:** os seis textos passam a depender do caminho (adoção × criação): confirmação, busy, faixa do passo 1, painel da varredura, resumo e nota de cadência refletem a fonte adotada e a cadência dela.
- **TC discriminador:** W2 do `harness-wizard` promovido a caso — candidata `alreadyConnected` com `scanEveryMinutes` 30: `busyText` ≠ `busy.creatingSource`, faixa ≠ `step1.created`, painel ≠ `run.promise`, e a nota de cadência mostra 30 min.
- **Mutação que tem de falhar:** remover a condição de retomada e voltar os textos únicos (`i18n:96`, `:204`, `:80`, `:173`, `:164`, `:82`).

**S12 · [B4](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — piso de cadência fixo na view × piso por plano**
- **Onde:** `apps/ctx-onboarding/webapp/controller/Wizard.controller.js:1144-1147` × `view/Wizard.view.xml:498-499`; ajuda em `i18n/i18n.properties:155`; piso real em `mav-context-engine/srv/service.js:91` (`SCAN_FLOOR_MINUTES=10`) e `:640-662` (`max(10, minScanMinutes do plano)`; FREE = 60).
- **Mudança:** o piso da cadência da fonte e a frase de ajuda deixam de ser literais na view e passam a vir do plano do tenant.
- **TC discriminador:** bancada com plano FREE exigindo piso 60 na view — o campo recusa 15–59 antes do PATCH e a ajuda nomeia 60.
- **Mutação que tem de falhar:** restaurar o literal `15` em `view/Wizard.view.xml:498`. Mutação especificada na §4.1 desta revisão e **ainda não executada** — a etapa começa por rodá-la contra o caso novo.
- **Fronteira:** o teto fixo `1440` (`view:559`) e os dois PATCH em `Promise.all` sem compensação (`:1167`) são objeto da DT de [B25](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) e ficam fora deste item.
- **Prova que falta:** a porta pela qual o shell lê o piso por plano não foi medida nesta revisão; localizá-la é o primeiro passo da etapa.

**S13 · [B8](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — Admin sem escopo lido cria a fonte sem confirmação**
- **Onde:** `apps/ctx-onboarding/webapp/controller/Wizard.controller.js:93-96` × `:628` (`_checkDestination`) × `:769` (`_continueFromSource`); `model/models.js:33` (`/isAdmin` nasce `false`); `apps/shared/user-scopes.js:81-87` (`:85` o `false`, `:87` a memoização).
- **Mudança:** `/isAdmin` ganha o terceiro estado "não sei", distinto de "não é Admin", e a memoização de `user-scopes.js` passa a guardar só o sucesso; com "não sei", `_continueFromSource` não cria a fonte sem `checkSourceDestination` ou confirmação explícita.
- **TC discriminador:** W3 do `harness-wizard` com `UserScopes.load()` rejeitando (e um caso com a resposta pendente) — `Api.create` não é chamado sem `checkSourceDestination ≥ 1` ou confirmação, e o estado distingue "não sei" de "não é Admin".
- **Mutação que tem de falhar:** restaurar o `_cache` no catch de `apps/shared/user-scopes.js:81-86` e o `/isAdmin` `false` sem terceiro estado (`model/models.js:33`). Registro da §4: `M-B-11` sobrevive hoje; o controle `ML20` derruba TUS-3, então o instrumento discrimina.

**S14 · [B10](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — passo 5 pedindo ativação de matriz já ativa**
- **Onde:** `apps/ctx-onboarding/webapp/controller/Wizard.controller.js:1012-1027` (a retomada grava `/matrix.active=true`) × `:941` e `:1195` (os dois escritores de `/activated`) × `:286`; `view/Wizard.view.xml:602`, `:693-695`.
- **Mudança:** na retomada, `/activated` reflete o estado da matriz, de modo que o passo 5 não exiba o aviso pré-ativação nem o botão; existindo o botão, o clique não reenvia `setMatrixActive` nem abre polling sobre o SCAN anterior.
- **TC discriminador:** `harness-c14` promovido a caso — retomada com `/matrix.active=true`: sem aviso pré-ativação, sem botão "Ativar monitoramento", e nenhum `setMatrixActive` reenviado.
- **Mutação que tem de falhar:** voltar `/activated` a não herdar o estado da matriz na retomada (escritores `:941`/`:1195` intocados).

**S15 · [B24](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — painel anunciando varredura que a ativação não agenda**
- **Onde:** `apps/ctx-onboarding/webapp/controller/Wizard.controller.js:1289-1291` (GET `JobRuns?$top=1` sem janela) e `:1364-1367` (contagens sobre todo o histórico) × `:871-887` (adoção sem CREATE); `i18n/i18n.properties:173`, `:181`; `apps/ctx-sources/webapp/ext/controller/SourcesListExt.js:237-238`. Backend: `mav-context-engine/srv/service.js:685-712` (SCAN imediato só no after CREATE) e `:2218-2234` (`setMatrixActive`, UPDATE em `:2227-2231`).
- **Mudança:** o polling filtra a leitura por janela (`createdAt ≥ _pollStartedAt`) e o texto "agendada no instante em que a fonte foi criada" fica condicionado ao caminho de criação.
- **TC discriminador:** retomada com fonte adotada e SCAN antigo COMPLETED com contagens históricas — o painel não anuncia a varredura da ativação e a leitura não devolve o SCAN anterior.
- **Mutação que tem de falhar:** remover o filtro de janela do GET `JobRuns?$top=1` (voltar a `:1289-1291` sem tempo) e tornar `i18n:173` incondicional.

**S16 · [B28](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — nova escolha de sistema ignorada em silêncio**
- **Onde:** `apps/ctx-onboarding/webapp/controller/Wizard.controller.js:438-441`, `:448-452` × `:459` (`if (d.system) return Promise.resolve(d.system);`); `view/Wizard.view.xml:80`.
- **Mudança:** `_ensureSystem` usa o sistema selecionado ou recusa dizendo que ignorou a nova escolha. O caso inalcançável do `RadioButtonGroup` (item (a) do achado) é corrigido no texto na mesma etapa.
- **TC discriminador:** W1 do `harness-wizard` promovido a caso — escolher o sistema A, avançar, voltar e escolher B: `_ensureSystem` devolve B (ou recusa com aviso), nunca A em silêncio.
- **Mutação que tem de falhar:** restaurar `if (d.system) return Promise.resolve(d.system);` em `:459` sem comparar com o selecionado.

**S17 · [B29](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — linha "Eventos analisados" verde com o laço ainda esperando**
- **Onde:** `apps/ctx-onboarding/webapp/controller/Wizard.controller.js:1395` × `:1325-1336` e `:1422-1429`; `view/Wizard.view.xml:606`.
- **Mudança:** o estado da linha passa a depender do fim do ciclo; enquanto `terminou=false`, a linha não sai `{state:Success, icon:accept}`.
- **TC discriminador:** W5 do `harness-wizard` promovido a caso — SCAN COMPLETED, `Events` 7, `Findings` 0: com `terminou=false`, o passo de eventos não está Success/accept.
- **Mutação que tem de falhar:** voltar o `state` incondicional da linha "Eventos analisados".

**S18 · [B76](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — restauração de conteúdo fora do envelope de busy**
- **Onde:** `apps/ctx-onboarding/webapp/controller/Wizard.controller.js:792-795` (`_loadPacks().then(_restoreInstalledContent)` fora do `_run`) × `:168` (`/busy` só no `_run`).
- **Mudança:** a restauração passa para dentro do `_run`, de modo que o passo 2 não fique interativo durante as leituras.
- **Estado:** as duas consequências inferidas foram fechadas pela entrega concorrente ([PROMPT_CTX_PACKS_AUDITLOG_POR_AREA](../PROMPT_CTX_PACKS_AUDITLOG_POR_AREA.md) ETAPA 10) com as guardas de pack em `:1005`, `:1015` e `:833`; o que este item trata é a restauração fora do envelope.
- **TC discriminador:** **não existe** — a revisão não escreveu sonda para este achado. A etapa começa criando o caso que observe `/busy` durante `_restoreInstalledContent` com o passo 2 na tela.
- **Mutação que tem de falhar:** especificar junto com o caso, a partir do envelope `_run` de `:166-178`. **Nenhuma mutação foi executada para este achado** — não há medida a citar antes de a sonda existir.

**S19 · [B77](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — candidata zerada a cada Continuar do passo 0**
- **Onde:** `apps/ctx-onboarding/webapp/controller/Wizard.controller.js:565` (via `:422`) × `:317-320` (rótulo do passo 1) e `:814-816` (restauração).
- **Mudança:** `_loadCandidates` zera `/selectedCandidate` só quando a fonte muda, preservando a candidata adotada.
- **TC discriminador:** adotar a fonte existente no passo 0, avançar, voltar e Continuar de novo — `/selectedCandidate` preservado, rótulo do passo 1 coerente com a fonte adotada e passo 2 abrindo com matriz.
- **Mutação que tem de falhar:** restaurar `m.setProperty("/selectedCandidate", null)` incondicional em `:565`.

**S20 · [B78](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — "Verificar agora" reentrando com a graça vencida**
- **Onde:** `apps/ctx-onboarding/webapp/controller/Wizard.controller.js:1230-1237` (`onPollNow`) × `:1210` (o único reset de `_scanClosedAt`, em `_startPolling`) × `:1254-1263` e `:1316`; `view/Wizard.view.xml:660`.
- **Mudança:** `onPollNow` zera `_scanClosedAt` ao reentrar, como `_startPolling`.
- **TC discriminador:** concluir um ciclo, clicar "Verificar agora" com um SCAN em curso — o run não fecha na hora e as contagens exibidas são as do ciclo novo.
- **Mutação que tem de falhar:** remover o zeramento de `_scanClosedAt` de `onPollNow`.

**S21 · [B153](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — confirmar destinatário em branco sem resposta na tela**
- **Onde:** `apps/ctx-onboarding/webapp/controller/Wizard.controller.js:1070` (`if (!sAddress || !oMatrix) { return; }`) × `view/fragments/AddTargetDialog.fragment.xml:26`, `:34-46`; forma de referência interna em `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js:978-982` (`fieldError('inpTargetAddress', msgAddressRequired)`).
- **Mudança:** o Wizard usa `fieldError` para o endereço em branco, como o `ctx-matrices` para a mesma entidade.
- **TC discriminador:** confirmar o diálogo de destinatário com endereço em branco — `fieldError` em `inpTargetAddress` com `msgAddressRequired`, diálogo aberto e nenhuma chamada ao backend; caso gêmeo com endereço preenchido confirmando o caminho feliz.
- **Mutação que tem de falhar:** remover `!sAddress` da guarda de `:1070`. Registro da §4: `ML11` sobrevive hoje.

#### 4.2.3 `ctx-rules`

**S22 · [B6](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — versões desconhecidas saindo como "Avaliando"**
- **Onde:** `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js:237-240` × `:269`, `:306`, `:383`, `:427-428`, `:449-450`; `view/RuleObjectPage.view.xml:106-108` (resumo do cabeçalho) e `:434-437` (ObjectStatus).
- **Mudança:** com `RuleVersions {ok:false}`, `iLastPublishedAt` deixa de virar `0`: o efeito sai como `versionsUnknown`, e o resumo do cabeçalho e o ObjectStatus refletem o desconhecimento em vez de verde.
- **TC discriminador:** `probe-apply` promovido a caso — `RuleVersions {ok:false}`: efeito `versionsUnknown`/"não sei", nunca `effectEvaluating`/Success, com o cabeçalho e o ObjectStatus acompanhando.
- **Mutação que tem de falhar:** voltar `iLastPublishedAt = 0` no ramo desconhecido e `_applyEvaluationSummary` ignorando `versionsUnknown`.

**S23 · [B19](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — erro de rede cru na caixa**
- **Onde:** `apps/ctx-rules/webapp/model/backend.js:91-108`, `:121-126`, `:143`, `:172` (as quatro chamadas `fetch().then(check)` sem ramo de rejeição) × `apps/ctx-onboarding/webapp/service/Api.js:139-143` (a forma que embrulha em `network_error`); `apps/shared/base-controller-core.js:430-434`.
- **Mudança:** o cliente do `ctx-rules` embrulha a rejeição de rede, de modo que a caixa mostre texto do bundle e o técnico fique em `details`.
- **TC discriminador:** `h24-clientes` promovido a caso — cenário "rede-caiu" no `ctx-rules`: caixa com `errNetwork`/`errGenericText` e o técnico em `details`.
- **Mutação que tem de falhar:** remover o embrulho de rede em `model/backend.js` (voltar `fetch().then(check)` sem ramo de rejeição em `:97`, `:122`, `:143`, `:172`).
- **Norma irmã:** o endurecimento de `docs/qualidade-ui.md` correspondente é o destino de [B18](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) e não entra nesta etapa.

**S24 · [B40](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — 200 com HTML lido como "não tem"**
- **Onde:** `apps/ctx-rules/webapp/model/backend.js:226-241` (`soft()`) × `:62-66`, `:69-70`; `apps/shared/odata-paging.js:120` (`(oJson.value) || []`).
- **Mudança:** a leitura confere `content-type` e o parse antes de concluir; corpo não-JSON em rota de dados vira `{ok:false}`.
- **TC discriminador:** `probe-erros` caso B promovido a caso — 200 com corpo `text/html` em rota de dados: `soft()` devolve `{ok:false}`, nunca `{ok:true, rows:[]}`.
- **Mutação que tem de falhar:** voltar a leitura `(oJson.value) || []` sem conferir `content-type`/parse (`odata-paging.js:120` + `backend.js:62-70`).

**S25 · [B41](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — "HTTP 500" na caixa**
- **Onde:** `apps/ctx-rules/webapp/model/backend.js:52-54` × `:72` (`normalizeError(..., 'HTTP ' + status)`); `controller/BaseController.js:32-33`; `apps/shared/api-error.js:134-135`.
- **Mudança:** o fallback de `normalizeError` deixa de escrever em `err.message`, de modo que a frase venha do bundle e o status fique em `details`.
- **TC discriminador:** `probe-erros` caso A / `h24-clientes` "500-sem-corpo" no `ctx-rules` — a caixa mostra `errGenericText` e o "HTTP 500" só aparece em `details`.
- **Mutação que tem de falhar:** voltar `normalizeError(..., 'HTTP ' + oResponse.status)` gravando em `err.message` (`backend.js:72`).

**S26 · [B48](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — recarga que apaga edição em curso depois de PATCH que falhou**
- **Onde:** `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js:683-686` × `:672-690` (`:687` o `_load` incondicional; `:688` o `showError(oErr, {onConflict: _load})`) e `:288` (`setData`).
- **Mudança:** o catch deixa de tratar a falha do próprio PATCH como commit — sem `_load` no erro, e sem segundo `_load` disparado pelo `onConflict` no mesmo erro.
- **TC discriminador:** `RuleObjectPage` com o PATCH de limpeza falhando — as edições em curso permanecem e `_load` é chamado zero vez (no 409, uma vez apenas).
- **Mutação que tem de falhar:** voltar `if (bClearConnector) { that._load(); }` incondicional no catch (`:687`).

**S27 · [B66](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — versão ilegível respondida como "sem alterações"**
- **Onde:** `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js:532` (`try { JSON.parse(...) } catch (e) { return false; }`) × `:338-340` e `:330-331` (a política de "não sei" que a tela declara).
- **Mudança:** `_differsFromPublished` passa a devolver o estado "não sei" quando `RuleVersions.definition` não é JSON, em vez de `false`.
- **TC discriminador:** caso com `RuleVersions.definition` não-JSON injetado pelo dublê — a tarja mostra o "não sei" de `:340`, não "sem alterações". O caminho é hoje inalcançável em produção (todo escritor usa `JSON.stringify`: `mav-context-engine/srv/service.js:1121`, `:1564`, `:1665`, `srv/lib/pack-sync.js:81`), então o caso depende do dublê injetar o valor.
- **Mutação que tem de falhar:** restaurar `try { JSON.parse(...) } catch (e) { return false; }` em `:532`.

**S28 · [B79](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — item avulso do Select vazando entre regras**
- **Onde:** `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js:207-209` (o item avulso) × `:55` (`_fillSelects` só no `onInit`) e `:225-230`; `:69` (`attachPatternMatched`, a view é reusada).
- **Mudança:** o item avulso do Select de fonte é limpo no `attachPatternMatched`, de modo que a regra seguinte não herde o tipo fora do catálogo da anterior.
- **TC discriminador:** abrir a regra A com `connectorType` fora do catálogo e navegar por padrão de rota para a regra B — o Select de fonte não contém o item avulso de A.
- **Mutação que tem de falhar:** remover a limpeza do item avulso no `attachPatternMatched` (voltar a montar só no `onInit`).

**S29 · [B83](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — catálogo de conector duplicado ao reabrir o diálogo**
- **Onde:** `apps/ctx-rules/webapp/controller/RulesList.controller.js:423-445` (guarda em `:428`, flag gravada só em `:438`) × `:354-385` e `:448-450`.
- **Mudança:** a flag `_connectorTypesFilled` é gravada antes do pedido, ou o preenchimento reconcilia por chave, de modo que duas respostas não acrescentem o catálogo duas vezes ao mesmo Select.
- **TC discriminador:** caso novo para `RulesList` — abrir o diálogo, fechar e reabrir antes de `listSystemTypes` resolver, resolver as duas: cada tipo de conector aparece exatamente uma vez no Select. `RulesList` não tem caso na bancada hoje.
- **Mutação que tem de falhar:** voltar a gravação da flag para depois do resolve (`:438`).

**S30 · [B125](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — `ruleId` da rota entrando cru na URL**
- **Onde:** `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js:226` → `:242-244`, `:673`, `:785`; formas de referência em `apps/ctx-matrices/webapp/service/Backend.js:53-64` (`UUID_RE`) e `apps/ctx-onboarding/webapp/service/Api.js:258-261` (`Api.guid`).
- **Mudança:** o `ruleId` é validado/codificado antes de montar a URL no GET, no PATCH, no DELETE e no `$filter`.
- **TC discriminador:** `ruleId = 'x)/../RuleMatrices(<uuid>'` e `ruleId = 'a#b'` — o verbo recusa antes de montar a URL (ou codifica) e o `pathname` observado continua em `Rules(...)`, nunca `RuleMatrices(...)`, nos quatro caminhos.
- **Mutação que tem de falhar:** remover a validação/codificação do `ruleId` — o caso reproduz o `pathname` `RuleMatrices(<uuid>)` que a `probe-l18` observou.

#### 4.2.4 `ctx-copilot`

**S31 · [B11](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — resposta do turno de A caindo na conversa B**
- **Onde:** `apps/ctx-copilot/webapp/controller/Copilot.controller.js:1166-1175` → `:1217-1232` (`_applyTurn`) × `:729-735` e `:973-1001` (os dois trocadores de conversa); `view/Copilot.view.xml:96-102`, `:146-149`.
- **Mudança:** `_applyTurn` confere a conversa antes de gravar, e a troca de conversa fica travada enquanto `/chat/sending` — as duas metades do mesmo fecho.
- **TC discriminador:** enviar em A, trocar para B com o turno em voo e resolver `Api.chat` — nada do turno de A (`conversationId`, título, `scopeFrozen`, mensagens) é gravado no `/chat` de B, e o Enviar seguinte vai para B.
- **Mutação que tem de falhar:** remover a conferência da conversa em `_applyTurn` (`:1217-1232`) ou a trava de "+" e da lista durante `/chat/sending`.

**S32 · [B80](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — transcript que não carregou lido como conversa sem turno**
- **Onde:** `apps/ctx-copilot/webapp/controller/Copilot.controller.js:980-1000`, `:1057-1092` (`:1090` grava `/chat/hasTurns`), `:1845-1853`; `view/Copilot.view.xml:384` (`chatEmpty`), `:763`.
- **Mudança:** `/chat/hasTurns` distingue desconhecido de vazio; com a leitura do transcript rejeitando, nem `chatEmpty` nem as sugestões aparecem.
- **TC discriminador:** CP19 ⑧ passa a conferir o valor de `/chat/hasTurns`, mais um caso novo com a leitura do transcript rejeitando — nenhum estado vazio, nenhuma sugestão, e o campo não promete conversa vazia.
- **Mutação que tem de falhar:** `ML7` — remover a escrita de `/chat/hasTurns` em `_loadTranscript` (`:1090`): os dois casos têm de falhar. Registro da §4: `ML7` sobrevive hoje com a bancada verde.

**S33 · [B93](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — Bifurcar aceito com turno em voo**
- **Onde:** `apps/ctx-copilot/webapp/controller/Copilot.controller.js:799-804` (`onBranchConversation`, que recusa `canUseAi`, id vazio e `!hasTurns`) × `view/Copilot.view.xml:693-698`, `:707`.
- **Mudança:** o handler recusa também `/chat/sending`, como o `enabled` da view já faz.
- **TC discriminador:** passo ⑤ do TC-BRC-UI-2 promovido a caso permanente — `onBranch` com `/chat/sending` true: nenhuma chamada a `prepareBranch`, nenhuma troca de conversa e nenhum rascunho.
- **Mutação que tem de falhar:** remover a recusa por `/chat/sending` do `onBranchConversation` (`:799-804`). Registro da §4: a sonda `MP26` já mediu o FAIL nas linhas do ⑤ com o código de hoje.

#### 4.2.5 `ctx-sources` e `ctx-runs`

**S34 · [B42](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — "502 Bad Gateway" na caixa**
- **Onde:** `apps/ctx-sources/webapp/ext/lib/write.js:33-35` (cabeçalho) × `:84-86` (`oPayload.message || (oRes.status + ' ' + oRes.statusText)`) e `:66`.
- **Mudança:** resposta não-OK sem corpo tipado deixa de virar `status + statusText` no texto da caixa; a frase vem do bundle e o técnico fica em `details`.
- **TC discriminador:** `probe-erros` caso C promovido a caso — PATCH 502 com corpo HTML: caixa com texto do bundle e "502 Bad Gateway" só em `details`.
- **Mutação que tem de falhar:** voltar `oPayload.message || (oRes.status + ' ' + oRes.statusText)` como texto da caixa (`write.js:86`).

**S35 · [B85](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) + [B58](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) + [B67](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — refresh que falha: regime no dublê e os três call sites**
- **Onde:** dublê — `tools/fe-extension-api-double.js:357-361`, `:218-221`, `:231-238`. Call sites — `apps/ctx-runs/webapp/ext/ExtractionActions.js:74-84` (o catch síncrono de `:80` e o catch de `:81-83`, "nada pendente para refrescar") × as formas do `ctx-sources`: `SystemsListExt.js:159-168`, `:179-181` e `SourcesListExt.js:125-131`.
- **Mudança, em duas metades na mesma etapa:** (1) o dublê ganha regime de falha de refresh — do próprio dublê e do modelo —, e a bancada ganha casos que atravessam `recarregar` e `repintarModelo`; (2) `refreshList` trata as duas formas (`Promise.resolve(oExtensionAPI.refresh()).catch(...)`, como `SystemsListExt.js:159-168`) e o comentário de `:81-83` nomeia a causa que o `d.ts` do ODataModel V4 documenta (o `refresh` lança quando HÁ mudanças pendentes).
- **TC discriminador:** com o refresh do dublê devolvendo promessa rejeitada, o erro chega ao tratador nos três chamadores de `refreshList`, sem rejeição solta; com `getModel().refresh()` lançando por mudanças pendentes, o erro não fica mudo; e o PATCH bem-sucedido continua anunciado como sucesso com o refresh falhando.
- **Mutações que têm de falhar:** `M-B-9`, `M-B-9a`, `M-B-9b` e `M-B-9c` (remover, uma por vez, o `.catch` de `recarregar`, o try/catch síncrono, o catch de `repintarModelo` e a gêmea de `SourcesListExt.js:128`); voltar `refreshList` ao catch síncrono sem `Promise.resolve(...).catch(...)`; restaurar `catch (oIgnored) { /* nada pendente para refrescar */ }` em `:81-83`. Registro da §4: as quatro `M-B-9*` sobrevivem hoje.
- **Ordem interna:** o regime do dublê vem primeiro — sem ele o discriminador dos dois call sites não existe.

**S36 · [B89](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — superfície de escrita do `ctx-runs` não clicável no dublê**
- **Onde:** `tools/fe-extension-api-double.js:207-226` (modelo sem `bindContext`) × `apps/ctx-runs/webapp/ext/ExtractionActions.js:59-84`, `:216-218`; `tools/test-verbos-runtime.js:397-406` (dublê de `api-error` sem `onConflict`, que o `api-error` real chama no 409 — `apps/shared/api-error.js:119-123`).
- **Mudança:** o dublê ganha `bindContext` e `onConflict`, e a bancada ganha casos que cliquem `requestExtraction` e `getDownloadUrl`, incluindo o 409 e a recusa de janela invertida.
- **TC discriminador:** os casos novos sobre as duas actions, com o 409 chegando ao `onConflict` e a janela invertida recusada.
- **Mutações que têm de falhar:** `ML19` (remover o `onConflict` do `api-error`), `ML25a` e `ML25b` (remover a recusa da janela invertida e a validação do texto do pedido). Registro da §4: as três sobrevivem hoje.
- **Depende de:** S35 — mesma sede de dublê; aplicar depois do regime de falha de refresh.

**S37 · [B115](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — transporte em duas cópias e 2xx não-JSON aceito**
- **Onde:** `apps/ctx-sources/webapp/ext/lib/write.js:65-146` (`readBody` em `:72-77`) × `apps/ctx-onboarding/webapp/service/Api.js:76-158` (`readBody` em `:83-88`); consumidor em `SourcesListExt.js:263-269`.
- **Mudança, dupla e na mesma etapa:** o transporte passa a ter sede única em `apps/shared/`, e 2xx com corpo não-JSON é tratado como quebra de contrato em vez de virar `{_raw: texto}`.
- **TC discriminador:** `write.read('Systems?...')` com resposta 200 e `content-type: text/html` — o verbo rejeita com erro de contrato, o diálogo de vincular não abre com lista vazia e a mensagem chega por `ApiError.handle`; caso gêmeo para `Api.read` do `ctx-onboarding` provando a sede única.
- **Mutação que tem de falhar:** restaurar o fallback `{_raw: texto}` do `readBody` (ou reintroduzir a segunda cópia do transporte em `ext/lib/write.js`) — o caso do 200 HTML tem de falhar; hoje passa nas duas vias.

**S38 · [B138](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — validação do diálogo de extração saindo por MessageBox**
- **Onde:** `apps/ctx-runs/webapp/ext/ExtractionActions.js:176`, `:180`, `:191` × `docs/qualidade-ui.md:267`, `:271` (§13: MessageBox não é canal de validação).
- **Mudança:** janela ausente, janela invertida e escolha inválida passam a marcar `valueState` no campo, com o diálogo aberto, em vez de abrir `MessageBox.warning`.
- **TC discriminador:** confirmar o diálogo com janela ausente, com janela invertida e com escolha inválida — o campo recebe `valueState` Error com a mensagem, o diálogo permanece aberto e o dublê de `MessageBox` registra zero chamadas.
- **Mutação que tem de falhar:** restaurar qualquer um dos três `MessageBox.warning` (`msgWindowRequired`, `msgWindowInverted`, `msgInvalidChoice`) — o caso correspondente tem de falhar.

#### 4.2.6 Corpo comum (`apps/shared`) e `ctx-notify`

**S39 · [B143](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — cache de fragmento guardando a promessa rejeitada**
- **Onde:** `apps/shared/base-controller-core.js:546-561` (`loadFragment`, sem `catch`/`delete`) e `apps/ctx-notify/webapp/controller/Settings.controller.js:513-528` (`_fragment`); 22 dos 28 call sites dos itens 10–12 e 16 sem tratador.
- **Mudança:** o cache guarda só o sucesso — a promessa rejeitada sai de `_fragments`/`_pFragments` — e cada call site recebe a rejeição tratada.
- **TC discriminador:** `Fragment.load` rejeita na 1ª chamada — a promessa não fica no cache, a 2ª chamada refaz o load com sucesso, e o call site recebe a rejeição tratada, sem rejeição solta.
- **Mutação que tem de falhar:** manter a promessa rejeitada em `_fragments`/`_pFragments` — o caso tem de falhar na 2ª chamada; hoje nada mede esse caminho.
- **Conflito registrado:** mesma sede de S40 (`base-controller-core.js:546-561`); os dois itens são aplicados na mesma passada, com um só desenho de cache.

**S40 · [B88](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — dublê de fragmento medindo a si mesmo**
- **Onde:** `tools/test-verbos-runtime.js:2891-2898` (o dublê de `loadFragment` do `montarChat` rejeita a cada chamada, antes do cache) × `apps/shared/base-controller-core.js:546-561`.
- **Mudança:** o dublê passa a cachear como o corpo comum, de modo que o caso meça o core e não o dublê; o core passa a cachear só o sucesso (a metade compartilhada com S39).
- **TC discriminador:** dois cliques depois de uma falha de `Fragment.load` — o segundo clique abre o fragmento. O TC-CEN-6 ⑧ clica uma vez e não distingue os dois comportamentos.
- **Mutação que tem de falhar:** `MP19` — o cache de `loadFragment` do core voltando a guardar a promessa rejeitada. Registro da §4: `MP19` sobrevive hoje, com `test-nav` e `test-shell-home-link` verdes.
- **Depende de:** S39 (mesma sede).

**S41 · [B117](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — três formatações de data com três comportamentos**
- **Onde:** `apps/ctx-matrices/webapp/model/Lifecycle.js:29-33` × `apps/ctx-rules/webapp/model/formatter.js:122-129` × `apps/ctx-notify/webapp/controller/Settings.controller.js:538-542`.
- **Mudança:** um formatador de data no corpo comum, com comportamento único para entrada ilegível e para ISO com microssegundos, e os três call sites passando a usá-lo; nenhum caminho usa `toLocaleString` do navegador.
- **TC discriminador:** caso único sobre o formatador do core exercitado pelos três call sites — `'texto-ilegível'` produz a mesma saída declarada nos três; ISO com microssegundos produz a mesma saída.
- **Mutação que tem de falhar:** fazer um dos três voltar a devolver a entrada crua (ou voltar a chamar `toLocaleString`) — o caso tem de falhar; hoje os três divergem com a suíte verde.

**S42 · [B120](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — tradutor do `ctx-notify` devolvendo a chave**
- **Onde:** `apps/ctx-notify/webapp/controller/Settings.controller.js:530-532` (`_t`, com `_oBundle` preenchido por promessa) e `:63-65` × `apps/shared/base-controller-core.js:121-136` (`t()` do core, que relê o bundle a cada chamada).
- **Mudança:** o `ctx-notify` usa o `t()` do corpo comum no lugar do `_t` local.
- **TC discriminador:** chamar o tradutor antes de o bundle resolver — devolve o TEXTO do bundle, nunca a chave, com asserção explícita sobre `digestOnDone`.
- **Mutação que tem de falhar:** reintroduzir o `_t` com `_oBundle` preenchido por promessa (devolvendo a chave até resolver) — o caso tem de falhar; hoje a suíte não olha esse caminho.

#### 4.2.7 Bancada (`tools/`)

**S43 · [B86](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — caso que não alcança o ramo que afirma medir**
- **Onde:** `tools/test-verbos-runtime.js:7435-7438` e `:7473-7479` (TC-RUL-AFN-3/4 montados com `Object.assign`, sem o Proxy estrito, e `byId` devolvendo `null`) × `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js:199-220`, `:292`.
- **Mudança:** TC-RUL-AFN-3/4 remontados com o Proxy estrito dos demais `montar*` e `byId` devolvendo o dublê do Select, de modo que o ramo `forceSelection` (`:202-220`) seja executado e asseverado.
- **TC discriminador:** TC-RUL-AFN-1..4 na forma nova, com asserção sobre o resultado do ramo `forceSelection`.
- **Mutação que tem de falhar:** `M-B-2` — reduzir o ramo `forceSelection` de `:203-220` a `setSelectedKey`. Registro da §4: `M-B-2` sobrevive hoje.

**S44 · [B87](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — caso medindo uma cópia do guard, não o corpo comum**
- **Onde:** `tools/test-verbos-runtime.js:5286-5297` (`montarOnInit` com cópia textual do null-guard) × `apps/shared/base-controller-core.js:116-124`.
- **Mudança:** `montarOnInit` passa a usar o `getOwnerModel`/`getBundle` reais do corpo comum, e o TC-CEN-12 ④ assevera contra eles.
- **TC discriminador:** TC-CEN-12 ④ na forma nova.
- **Mutação que tem de falhar:** `MP18` — remover o null-guard do `getBundle` do core. Registro da §4: `MP18` sobrevive hoje, com `test-nav` e `test-shell-home-link` verdes.

**S45 · [B141](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — passo que assevera sobre o estado inicial**
- **Onde:** `tools/test-verbos-runtime.js:3844-3862` (passo ⑦ montado sem leitura anterior) × `apps/ctx-copilot/webapp/controller/Copilot.controller.js:1662-1668` (o catch de `_loadStats`).
- **Mudança:** o passo ⑦ é remontado com uma leitura ANTERIOR bem-sucedida (agregado não vazio em `/stats`) e só então falha a segunda, asseverando que `/stats` voltou a `_emptyStats` e não ao agregado anterior.
- **TC discriminador:** o passo ⑦ na forma nova.
- **Mutação que tem de falhar:** `ML2` — o catch de `_loadStats` passando a manter o agregado e só desligar o busy. Registro da §4: `ML2` sobrevive hoje.

**S46 · [B142](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — guarda de lote em 6 verbos com caso em 1**
- **Onde:** `apps/ctx-sources/webapp/ext/controller/SystemsListExt.js:408`, `:423`; `SourcesListExt.js:258`, `:291`, `:310`, `:336`, `:357` × `tools/test-verbos-runtime.js:891` (o único caso, V2b), `:491` e `:1858` (o dublê de `MessageBox` com default "OK"), `:909-1018`.
- **Mudança:** um caso por verbo sem cobertura (5) e capacidade nova no dublê de `MessageBox` para responder CANCEL / `!== DELETE` / `!== OK`.
- **TC discriminador:** cada verbo invocado com seleção múltipla → `msgSelectOne` e nenhuma chamada ao backend; e cada verbo com o dublê respondendo cancelar → aborta sem efeito.
- **Mutações que têm de falhar:** `ML21a–e` (remover a guarda `selecionouMaisDeUm` de cada um dos cinco verbos) e a inversão de cada guarda do lado cancelar — cada mutação derruba o seu caso. Registro da §4: `ML21a–e` sobrevivem hoje; os controles `ML21f` e `ML23` caem, então o instrumento discrimina.

**S47 · [B155](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — treze guardas locais sem caso**
- **Onde:** `apps/ctx-onboarding/webapp/controller/Wizard.controller.js:276`, `:641`, `:856`, `:1351-1356`; `apps/ctx-onboarding/webapp/service/Api.js:148`; `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js:124`, `:576`, `:586`, `:871`; `apps/ctx-matrices/webapp/service/Backend.js:55`, `:149`; `apps/ctx-matrices/webapp/model/Lifecycle.js:39`; `apps/shared/base-controller-core.js:643`; `apps/ctx-notify/webapp/controller/Settings.controller.js:259`, `:373`.
- **Mudança:** um caso por guarda (13), cada um nomeando a guarda e o efeito: segunda falha de CSRF não gera terceira tentativa (`Api.js:148` e `Backend.js:149`); `confirm` do core devolvendo CANCEL aborta; alterações não salvas bloqueiam a saída; `sortOrder`, cooldown e cadência negativos são recusados; desligar o digest exige confirmação; o teto do template do `ctx-notify` é respeitado.
- **TC discriminador:** os 13 casos novos, cada um derrubado pela sua mutação.
- **Mutações que têm de falhar:** `ML8a/b`, `ML9`, `ML10`, `ML12a/b`, `ML13a/b`, `ML14`, `ML15a/b/c`, `ML16` e `ML24a/b`, uma a uma na cópia. Registro da §4: todas sobrevivem hoje, com as 166 asserções da bancada e as 26 guardas do shell verdes; os controles `ML20`, `ML21f` e `ML23` caem. Os 7 casos da entrega concorrente (TC-ONB-1..7) medem o descarte de pack, não estas guardas.

---

### 4.3 Guardas executáveis

62 achados da revisão cabem em 24 guardas — 12 em `scripts/` (backend) e 12 em `tools/` (shell). Cada uma decide mecanicamente uma regra que hoje é afirmada em comentário, em norma ou em Status de PROMPT, e reprova a próxima entrega que a quebrar.

**Sede por repositório.** O backend não tem `tools/` (`ls tools` → inexistente); suas guardas vivem em `scripts/`, ao lado de `lint-doc-links.js`, `lint-adr-principle.js` e `lint-regra-uma-sede.js`. O shell mantém as suas em `tools/`, ao lado das 16 que já existem.

**Contrato de guarda** (molde `mav-context-engine-shell/tools/check-view-integrity.js`), válido para as 24:

1. **Raiz por parâmetro** — `const ROOT = process.argv[2] || <raiz do repo>` (`check-view-integrity.js:70`), para que toda mutação rode numa cópia temporária e nunca na árvore medida.
2. **`coletar()` faz I/O, `verificar()` é puro** (`:112`, `:261`) — o self-test monta o corpus em memória, sem gravar arquivo.
3. **`selfTest()` roda no `main()` antes da varredura** (`:364`), com pelo menos um caso positivo (a mutação que a guarda existe para morder) e um controle negativo (o falso positivo que derrubaria a guarda por ruído).
4. **Anti-vacuidade** — corpus vazio ou piso de itens não atingido é saída ≠ 0, nunca "OK" (`:267-269`, `:373-377`). É o vácuo que a MP22 mediu em `check-deps` (sai 0 com 0 referências verificadas).
5. **Mensagem no formato `arquivo:linha: o quê — o que fazer`** (`:202`), para que a falha leve direto ao ponto.
6. **Entrada numa cadeia executada** — sem isso a guarda é código morto que se apresenta como proteção, a mesma classe do [A139](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados).

**Cadeia.** No shell tudo entra em `check:front` (`mav-context-engine-shell/package.json:19`), que `lint` (`:14`) já chama. No backend, criar `lint:guardas` como linha vizinha de `lint:docs` (`package.json:39`) e fazer `lint` (`package.json:38`) chamá-la depois do `eslint .`; as guardas cujo corpus é `docs/` entram em `lint:docs`, e o fecho de suíte (§4.3.1) vive no runner, exercitado por `npm test` (`package.json:36`).

**Protótipos.** Os detectores da revisão (`env-check.js`, `l2-prompt-greps.js`, `d9-caminhos.js`, `d9-decorados.js`, `amd-unused.js`, `membros-sem-uso.js`, `harness-scan.js`, `recount-l10.js`, `deps-pulados.js`, `i18n-uso.js`, `probe-chaves.js`) rodaram na cópia congelada e **não estão versionados**; o que existe é a saída registrada em `docs/work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/` (`onda-a-classes.md`, `onda-b-classes.md`, `delta-final.md`). Cada guarda é escrita no repositório a partir da regra, e a saída do anexo é a linha de base do piso — não a implementação.

**Mutações.** A coluna "Mutação que TEM de falhar" marca `[medida: sobrevive]` quando a §4 registra a execução e o resultado, e `[sonda a criar]` quando a mutação nunca rodou. Nas linhas `[sonda a criar]`, a ordem é: escrever a sonda e registrar a saída de hoje **antes** de escrever a guarda — guarda cuja mutação ninguém rodou é promessa, não prova.

---

#### 4.3.1 `scripts/check-harness.js` + fecho no runner — suíte que não fecha reprova

**Sede:** `scripts/check-harness.js` (nova) + `scripts/run-all-tests.js:131` (veredito hoje decidido só por `r.status === 0`).
**Decide:** (a) toda suíte de `test/**/test-*.js` imprime a linha de fecho com o total executado, e o runner reprova quem não a imprime; (b) toda suíte com caso assíncrono arma cão de guarda **não-`unref`** — um timer `.unref()` não impede o processo de sair 0 com promessa pendente.
**Self-test:** corpus sintético com três suítes — uma que fecha, uma sem linha de fecho e uma com watchdog `.unref()`; a guarda acusa as duas últimas e mantém a primeira limpa. Mutação no próprio check: aceitar `unref()` como cão de guarda → o self-test falha.
**Cadeia:** `npm test` (`package.json:36`) — o fecho é do runner; `check-harness.js` entra também em `lint:guardas`.

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [A3](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `scripts/run-all-tests.js:131` × `test/integration/test-cud-guardrails.js:57-67` (24 suítes `cds.test`, todas com `.unref()` e `exit(42)`) | Suíte `cds.test` cujo impl lança no boot sai FAIL — hoje sai 0 com `ℹ tests 0`, sem SKIP e sem o erro no log | `M-A-1`/`MP23` — `throw` na 1ª instrução do `cds.service.impl` (e no bootstrap) em `test-cud-guardrails`, `test-rule-motor`, `test-authz` e `test-systems`: o runner tem de reprovar as quatro — **[medida: sobrevive]** (exit 0 nas quatro, ~0,23 s) |
| [A38](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `test/lib/test-ai-fundacao.js:44-50`; `test-credit.js:28`; `test-ia-copiloto.js:52`; `test-sidecar-lifecycle.js:249-253` × `test-ia-conversa.js:1062` (único com watchdog) | Caso assíncrono que nunca assenta sai FAIL: ausência da linha de fecho é reprovação, e o harness-scan exige cão de guarda nas 16 suítes node | `MP24` — rejeição plantada em `test-ai-fundacao`: o runner tem de reprovar — **[medida: sobrevive]** (exit 0 sem linha de fecho; o controle `test-ia-conversa`, com watchdog, sai 1) |

---

#### 4.3.2 `scripts/check-autoprova.js` — guarda sem self-test e sem piso reprova

**Sede:** `scripts/check-autoprova.js` (nova).
**Decide:** todo artefato que decide por outro código — `scripts/*.js` e `test/lib/test-*-guard.js` — declara `selfTest()` (ou suíte guard-do-guard, molde `test/lib/test-lint-regra-uma-sede.js`) **e** um piso de itens verificados; e prova a chave pelo símbolo real, nunca por cópia literal da expressão.
**Self-test:** fixture com um script que tem `selfTest()` e piso (limpo), um sem `selfTest()` e um que imprime a contagem sem comparar com piso (acusados). Mutação no próprio check: aceitar a menção da palavra `selfTest` em comentário como declaração → o fixture do script sem autoprova deixa de ser reportado e o self-test falha.
**Cadeia:** `lint:guardas`.

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [A21](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `test/lib/test-lob-predicate-guard.js:91-92` × `:113-115` (scanner `:50-66`, piso `:81`) | TC-GRD-15b consome o `new RegExp` de `:91` (não a cópia de `:115`) e exercita os dois ramos, com piso de predicados que inclua as 13 chamadas `.where\`` e as 15 linhas de SQL cru hoje fora do scanner | `M-A-2` — `\s*:` → `\s*=` em `:91` com a violação `distinctJson` plantada (`MP33`/`MP34`): TC-GRD-15b tem de falhar — **[medida: sobrevive]** (exit 0, TC-GRD-15 e TC-GRD-15b verdes) |
| [A26](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `scripts/lint-adr-principle.js:113-120`, `:156` × `scripts/lint-doc-links.js:130-132`, `:210`; `gen-index.js`, `gen-openapi.js`, `check-build-resources.js`, `medir-risco-revisao.js` sem self-test nem suíte | Piso de ADRs verificadas nas duas lints, conferido contra `ls docs/architecture/adr` (hoje 32), e `selfTest()` nos seis scripts | Quebrar `/^ADR-\d{4}-.*\.md$/` em `lint-adr-principle.js:120` e `lint-doc-links.js:131-132`: o piso tem de falhar — **[sonda a criar]**, a §4 registra a ausência de self-test, não a execução desta mutação |

---

#### 4.3.3 `scripts/medir-risco-revisao.js` — self-test por mutação no próprio instrumento

**Sede:** o próprio `scripts/medir-risco-revisao.js` (ampliação), com `selfTest()` no `main()`.
**Decide:** o instrumento que escolhe o perímetro de uma revisão mede pela convenção que declara — comentário e string não são código, o bloco de export é lido inteiro, comentário não é consumidor, falha de `git` não vira zero e a leitura não escreve na árvore.
**Self-test:** cinco fixtures, um por convenção (abaixo), mais um controle negativo com arquivo são. Mutação no próprio instrumento: desligar o mascaramento de strings/comentários → o self-test acusa 2 `catch` onde o fixture tem 0 e falha.
**Cadeia:** `lint:guardas` (roda o `selfTest()` sem executar a medição completa, via `--self-test`).

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [A27](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `scripts/medir-risco-revisao.js:248-251`, `:264-267` | Fixture de exports conhecido: a seção E devolve o conjunto exato, sem símbolo inventado e sem morto escondido | `ML14` — vírgula em comentário dentro do bloco de exports: o self-test tem de acusar — **[medida: sobrevive]** (E1 lista `zzAntes`, perde `zzDepois`, inventa a palavra `com`) |
| [A84](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `scripts/medir-risco-revisao.js:151`, `:154-157`, `:309`, `:317` (`semComentarios` existe em `:102-123` e não é usado) | Fixture com `} catch (err) {` dentro de string e dentro de comentário: a contagem dá 0 blocos | `ML13` — literal e comentário com forma de `catch`: a contagem tem de ignorá-los — **[medida: sobrevive]** (a seção C passa de 1 de 1 para 3 de 3) |
| [A104](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | mesmo contador; instância em `test/lib/test-ia-copiloto.js:372` (51 do instrumento × 50 do AST) | O contador devolve 1 só para o bloco real do fixture | Remover o mascaramento de strings/comentários do contador → o self-test acusa 2 em vez de 0 — **[sonda a criar]** |
| [A105](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | levantamento de exports por texto (fantasmas `T_SETTINGS`/`T_LOG` em `mtx/sidecar/lib/platform.js`; `evaluateWhen` perdido em `srv/lib/rule-evaluator.js`) | Fixture que exporta A e cita B só em comentário/string: o levantamento por `require` real lista só os exportados e marca B sem consumidor | Voltar o levantamento para regex de texto → o fixture ganha fantasma e perde export real — **[sonda a criar]** |
| [A106](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/errors.js:968-969` — `entityDuplicateKey` logo após linha de comentário dentro do bloco de export (instrumento 71 × `require` real 64 fábricas no repositório vivo) | Fixture com comentário no meio do bloco: o contador devolve todos os nomes, inclusive o seguinte ao comentário | Restaurar a leitura que pula a linha após comentário → o fixture perde um nome — **[sonda a criar]** |
| [A107](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | menção em comentário contada como consumidor (molde `srv/lib/ai/analysis-planner.js:96`, `srv/connectors/archive.js:32`, `:132`) | Fixture cujo único "uso" é comentário: o export sai classificado como sem consumidor | Voltar a contar comentário como consumidor → o fixture passa de "sem consumidor" a "vivo" — **[sonda a criar]** |
| [A124](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `scripts/medir-risco-revisao.js:95-98` (wrapper `git` com `catch` que devolve `''` e `stdio` ignorado) | Rodar o instrumento numa pasta sem `.git`: churn, coluna git e seção G saem como `n/d` ou o processo sai ≠ 0 — nunca 0 | Restaurar o `catch` silencioso → os sinais voltam zerados e indistinguíveis de "sem churn" — **[sonda a criar]** |
| [A149](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `scripts/medir-risco-revisao.js:9` (declaração SOMENTE LEITURA) × `:131` (`git status --porcelain`) | Gravar `mtime`/`ctime` de `.git/index` numa cópia, rodar o instrumento inteiro e afirmar que os dois não mudaram | Remover `--no-optional-locks` (ou `GIT_OPTIONAL_LOCKS=0`) de `:131` → o índice é regravado e o self-test falha — **[sonda a criar]**; a §4 mede o carimbo do índice, não a mutação |

---

#### 4.3.4 `scripts/check-exports-sem-consumidor.js` — superfície exportada sem leitor reprova

**Sede:** `scripts/check-exports-sem-consumidor.js` (nova), sobre `srv/`, `mtx/`, `db/`, `scripts/` e `test/`.
**Decide:** nome exportado sem nenhum consumidor fora do próprio módulo é erro; conjunto exportado reescrito como literal noutro arquivo é erro (uma sede, um conjunto); e arquivo `test/**/*.js` que o runner não descobre (`scripts/run-all-tests.js:63`) ou que não tem asserção é erro. Convenção presa: levantamento por `require` real, comentário e string **não** contam como consumidor (a mesma de §4.3.3). Três regras a mais, que são a invariante 11 do `AGENTS.md` em forma executável ([cap-backend §4 regra 6](../../standards/cap-backend.md)): **(d)** coluna de `db/schema.cds` com escritor em `srv/`/`mtx/` e **nenhum leitor**, nem em projeção servida, é erro — leitor consome, escritor não; foi assim que `AiConsumptionCounters.operationGroup` virou a `DT-CTX-EXTRATO-CUSTO-POR-OPERACAO-01` ([A34](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados)); **(e)** marcador `PENDENTE-CONSUMIDOR(<frente>)` cuja frente não existe em `docs/work/`, no `ROTEIRO_IMPLEMENTACAO.md` nem no `PLAN_CTX_MASTER`, ou cujo par já está em `docs/work/done/`, é erro — o marcador morre com a frente; **(f)** `--diff <ref>` restringe o relatório aos símbolos que o diff introduziu, é a triagem da última ETAPA de todo PROMPT (TEMPLATE_PROMPT N+1.0) e sai vazio na árvore limpa. Exceção declarada: símbolo comentado com marcador válido não é erro em (a) nem em (d).
**Self-test:** fixture com um export consumido (limpo), um export só citado em comentário, um conjunto duplicado como literal e um arquivo `test-*.js` sem asserção; mais os de (d) e (e): coluna com `INSERT` e sem `SELECT`/projeção, marcador de frente inexistente e marcador de frente arquivada. Mutações no próprio check: contar comentário/string como consumidor → os fixtures deixam de ser reportados; contar escritor como consumidor → o fixture (d) idem; aceitar frente sem PLAN → o fixture (e) idem; o self-test falha em cada uma.
**Cadeia:** `lint:guardas`.
**Estado de partida da guarda** (`grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/` em 2026-09-12): três marcadores vivos, todos de frente já decidida sem eles — `db/schema.cds:79` (`CANCELLED`, frente F6, cujo par `PLAN_CTX_EVIDENCIA` está em `done/` desde 2026-08-09), `db/schema.cds:109` (`ANS`/`TENANT_SMTP`, frente F5b, `PLAN_CTX_NOTIFY_CANAIS_AVANCADOS`, nunca aberta) e `srv/connectors/readers.js:15` (leitor de estado do ADR-0028, sem frente aberta). A guarda nasce acusando os três pela regra (e), e a etapa que a entrega decide cada um no mesmo ato — consome, remove ou registra DT com gatilho — em vez de herdá-los para a onda 6.

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [A134](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/errors.js:615` (export `:948`) × emissor literal em `srv/ai-service.js:294-295` | `aiContentFiltered` aparece na lista enquanto não tiver chamador; TC-GC-3 passa a comparar CODE **e** STATUS de cada chave contra `docs/api/00_Contrato_de_Erro.md:257` | Voltar o literal de `ai-service.js:294-295` (ou o 422 na fábrica) → TC-GC-3 falha pela divergência de status — **[sonda a criar]**; hoje nenhum caso compara status |
| [A136](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `mtx/sidecar/lib/ai-rg.js:119` (`_destinationServiceCredentials`) | O alias aparece na lista até ser removido; TC-IAF-9 injeta por `process.env.VCAP_SERVICES` (`test/lib/test-ai-fundacao.js:327`) e não pelo export | Contar comentário/string como consumidor → o fixture deixa de ser reportado — **[sonda a criar]** |
| [A137](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `mtx/sidecar/lib/platform.js:205` (`_tables`) | `_tables` listado enquanto existir sem leitor — as suítes escrevem os nomes das tabelas à mão (`test/integration/test-provisioning-hooks.js:25-136`) | Reintroduzir um export sem consumidor depois de a guarda ficar verde → a guarda tem de morder — **[sonda a criar]** |
| [A138](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | 47 nomes em 16 arquivos: `srv/connectors/archive.js:517`; `srv/connectors/push.js:245`; `srv/lib/ai/analysis-planner.js:938`; `srv/lib/extract/exporter.js:718`; `mtx/sidecar/lib/lifecycle.js:217` | A guarda devolve lista vazia depois da limpeza dos 47 (`extrairJson`, `parsePayload`, `markStored`, `resolvePlan`, `tenantOf`, `planoDoCallback`…) | Exportar de novo um nome interno (ex.: `markStored`) sem consumidor → a guarda tem de morder — **[sonda a criar]** |
| [A139](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `test/integration/zz-skeptic-cachelag.js:108`, `:115`, `:136`, `:139` × `scripts/run-all-tests.js:63` | O arquivo é acusado por não ser descoberto pelo runner e não ter asserção (`grep -c assert` → 0); a cobertura da corrida fica com TC-AGG-9/TC-AGG-20, provada por `MP38` numa suíte **descoberta** | `MP38` (ramo `count`) com a probe removida: a suíte descoberta sai ≠ 0 — **[medida na probe: sobrevive]** (saída idêntica com e sem a mutação); a execução do lado TC-AGG é **[sonda a criar]** |
| [A140](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/job-queue.js:38` (export `:338`) × `srv/lib/retention.js:215` (mesmo conjunto reescrito como literal) | A retenção importa a sede; caso que acrescenta um estado a `TERMINAL` e afirma que a varredura passa a considerá-lo | Divergir o literal de `retention.js:215` do conjunto de `job-queue.js:38` → o caso falha — **[a mutação irmã `ML15` foi medida: sobrevive]** em `test-ia-conversa` (79), `test-ai-chat-surface` (8) e `npm test`; o caso que discrimina é **[sonda a criar]** |

---

#### 4.3.5 `scripts/check-env-params.js` — âncora e leitura estrita de todo knob

**Sede:** `scripts/check-env-params.js` (nova), corpus `docs/runtime/ENVIRONMENT_PARAMS.md` × leitores em `srv/`, `mtx/`; irmã de `test/lib/test-env-registry.js` (TC-GC-6), que hoje cobra só os nomes.
**Decide:** para cada knob do registro, (a) a linha citada na coluna Consumidor **contém** a leitura daquela env e (b) o leitor é estrito, ou a própria linha do registro declara a leitura permissiva.
**Self-test:** fixture de registro + módulos com quatro casos — âncora certa e leitor estrito (limpo), âncora deslocada, âncora que nunca apontou para a leitura e knob lido por `Number(process.env.X)` sem declaração. Mutação no próprio check: comparar só o nome do arquivo, ignorando a linha → os dois fixtures de âncora deixam de ser reportados.
**Cadeia:** `lint:guardas`.

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [A70](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `docs/runtime/ENVIRONMENT_PARAMS.md:16` ("Leitura estrita, sempre") × `srv/worker/index.js:29`, `:33-40`; `srv/lib/retention.js:60`, `:365`, `:551-552`; `srv/lib/notify/digest.js:65`, `:71`; `mtx/sidecar/lib/lifecycle.js:25-28`, `:203-206` (13 + 3 leitores frouxos) | Knob lido por `num()`/`Number()` exige leitor estrito ou marca de leitura permissiva na linha do registro | Acrescentar numa cópia um knob lido por `Number(process.env.X)` sem marca → o check sai 1 — **[sonda a criar]**; hoje os 16 passam |
| [A97](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `docs/runtime/ENVIRONMENT_PARAMS.md:33-36`, `:38`, `:40`, `:56-61`, `:74-77` — `EXPORT_MAX_WINDOW_DAYS` diz `service.js:173` e lê em `:207`; `RETENTION_EVERY_HOURS` diz `:244` e lê em `retention.js:365`; `PURGE_SWEEP_INTERVAL_MS` diz `:161` e lê em `lifecycle.js:203`; `SOURCE_BUDGET_PAGES_PER_HOUR` diz `:43` e lê em `scan.js:50` | O check nomeia knob, âncora e linha real da leitura | Deslocar a leitura de um knob (inserir linhas acima dela) sem atualizar o registro → o check sai 1 — **[sonda a criar]**; as 16 divergências estão medidas, a mutação não |
| [A98](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `docs/runtime/ENVIRONMENT_PARAMS.md:37` e `:70` × leitura real em `srv/connectors/watchdog.js:92` e `srv/lib/tenant-plan.js:42` | Âncora que já nasce apontando para um `require` ou para um comentário sai 1 — a conferência é permanente, não só na edição | Fixture cuja âncora nunca conteve a leitura → o check sai 1 — **[sonda a criar]** |

---

#### 4.3.6 `scripts/check-prompt-validacoes.js` — validação declarada em PROMPT é re-executada

**Sede:** `scripts/check-prompt-validacoes.js` (nova), corpus `docs/work/**/PROMPT_*.md`; o `l2-prompt-greps.js` da revisão é a especificação, não a implementação.
**Decide:** (a) todo grep de validação declarado num PROMPT é re-executado e o obtido casa com o esperado; (b) o total de mutações do Status casa com os ids `M-*` enumerados no documento; (c) mutação declarada nomeia um caso que existe e que ela morde — mutante equivalente não conta, e PLAN e PROMPT nomeiam a mesma mutação; (d) validação estática não usa alternativas OR com piso agregado — um grep por símbolo, com contagem exata.
**Self-test:** fixture com quatro PROMPTs sintéticos, um por regra, mais um PROMPT conforme como controle negativo. Mutação no próprio check: aceitar piso agregado (`6+`) sobre alternativas → o fixture (d) deixa de ser reportado.
**Cadeia:** `lint:docs` (corpus em `docs/`), depois de `lint-doc-links.js`.

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [A83](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `docs/work/done/PROMPT_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO.md:335`, `:391`; `PROMPT_CTX_COPILOT_MANUTENCAO_CONVERSAS.md:161`; `PROMPT_CTX_COPILOT_BIFURCAR_CONVERSA.md:245` | PROMPT com grep declarado "esperado 1" cujo alvo tem 2 ocorrências sai 1, nomeando PROMPT e linha | Plantar numa cópia esse PROMPT → o check sai 1 — **[sonda a criar]**; os quatro casos reais estão medidos (`TITULO:335` 1 → 2; `:391` 1 → 2; `MANUTENCAO:161` 1 → 2) |
| [A94](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `docs/work/done/PROMPT_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO.md:5` (Status "18" × 14 ids `M-*`, `:358-364` e `:451-457`) | Total declarado × ids enumerados: divergência sai 1 com PROMPT, declarado e contado | Declarar "9 mutações" num PROMPT que enumera 7 ids → o check sai 1 — **[sonda a criar]**; a contagem real (14) está medida |
| [A95](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `docs/work/done/PROMPT_CTX_COPILOT_MANUTENCAO_CONVERSAS.md:5`, `:457` (Status "53" × 3 ids `M-*` distintos) | Mesmo caso de A94, sobre o mesmo check | Inflar o total num fixture → o check reprova — **[sonda a criar]** |
| [A108](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `docs/work/done/PROMPT_CTX_COPILOT_BIFURCAR_CONVERSA.md:6`, `:217` × `srv/ai-service.js:1080-1081`, `:1185` × `docs/work/done/PLAN_CTX_COPILOT_BIFURCAR_CONVERSA.md:318` | Mutação declarada que não morde caso existente (TC citado inexistente, ou mutante equivalente) sai 1; PLAN e PROMPT com `M-BRC-5` diferentes sai 1 | `M-A-11.M-BRC-5` — `branchOf_ID` sem `estado.origem` em `:1185`: **[medida: sobrevive]** (exit 0, 79/79, TC-BRC-4 ok), porque a tx de estado já recusa origem alheia em `:1080-1081` |
| [A148](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `docs/work/done/PROMPT_CTX_COPILOT_BIFURCAR_CONVERSA.md:187` (seis alternativas num grep com piso `6+`) | Piso agregado sobre alternativas OR é recusado; cada símbolo tem `grep -cF` com contagem exata (registro `this.on('prepareBranch'` → 1) | `ML3` — registro de `prepareBranch` removido: a validação tem de reprovar — **[medida: sobrevive]** (got 11 → 10, status OK) |

---

#### 4.3.7 `scripts/check-console-logger.js` — `console` como valor de logger reprova

**Sede:** `scripts/check-console-logger.js` (nova), sobre os `.js` de `srv/`, `mtx/` e `scripts/`.
**Decide:** `console` usado como **valor** — atribuição, valor de propriedade `logger:`, argumento de função — é erro; a norma é `cds.log` (`docs/standards/cap-backend.md §2.4`). O `no-console` do ESLint só olha acesso membro (`node_modules/eslint/lib/rules/no-console.js:99-105`) e não alcança essa forma.
**Self-test:** fixture com as três formas (atribuição, propriedade, argumento) acusadas e um `cds.log` como controle negativo. Mutação no próprio check: remover o caso "console como argumento" → o fixture correspondente deixa de ser reportado e o self-test falha.
**Cadeia:** `lint:guardas`.

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [A119](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/platform-reader.js:82`; `srv/lib/tenant-plan.js:58`; `srv/lib/credit.js:51`; `srv/lib/retention.js:336`; `srv/lib/ai/metering.js:49`; `srv/connectors/archive.js:80` (31 linhas em 14 arquivos) | As 31 linhas são acusadas nominalmente; a guarda fica verde só depois da troca por `cds.log` | Remover da guarda o caso "console como argumento" (ou como valor de propriedade) → o self-test falha — **[sonda a criar]**; as 31 linhas estão medidas por `grep -nw console` |

---

#### 4.3.8 `scripts/check-tx-fronteira.js` — a fronteira de transação que o comentário promete

**Sede:** `scripts/check-tx-fronteira.js` (nova), sobre `srv/ai-service.js`.
**Decide:** `await SELECT|INSERT|UPDATE|DELETE` fora de `cds.tx({ tenant })` nos handlers do `/ai` é erro, com lista de isenção declarada arquivo:linha e motivo.
**Self-test:** fixture com um handler conforme (dentro de `cds.tx`), um com `await SELECT` solto e um isento declarado. Mutação no próprio check: aceitar `cds.db` como fronteira → o fixture solto deixa de ser reportado.
**Cadeia:** `lint:guardas`.

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [A48](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/ai-service.js:62-65` (o cabeçalho promete "o zero do grep que vigia a regra") × `:893`, único `await SELECT` solto, no `before READ` de `AiMessages` | O check acusa `:893` até ele ser corrigido ou entrar na isenção declarada; TC-IAC2-15 (`test/integration/test-ai-chat-surface.js:826`) instrumenta só `cds.tx` e não discrimina | Plantar um `await SELECT` solto noutro handler do `/ai` → o check tem de acusar — **[sonda a criar]**; hoje nada acusa |

---

#### 4.3.9 `scripts/check-testables.js` — uma declaração de `_testables` por serviço

**Sede:** `scripts/check-testables.js` (nova), sobre `srv/`.
**Decide:** `_testables` é declarado uma única vez por serviço; segunda declaração no mesmo arquivo é erro, e a lista exportada casa com as chaves que a suíte do serviço confere.
**Self-test:** fixture com um serviço de bloco único (limpo) e um com dois blocos homônimos (acusado). Mutação no próprio check: contar declarações por arquivo em vez de por serviço → o fixture de dois blocos deixa de ser reportado.
**Cadeia:** `lint:guardas`.

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [A60](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/service.js:2879-2882` (comentário afirma "a fronteira é conferida por grep" e "a definição tem de ser a ÚNICA ocorrência") × `srv/ai-service.js:782`, `:1708` | O check enumera as declarações e exige uma por serviço; `test/lib/test-service-unit.js:58-60` conta só as 8 chaves e não discrimina | Acrescentar numa cópia uma 2ª declaração de `_testables` em `srv/service.js` → o check sai 1 — **[sonda a criar]**; hoje nada acusa, com dois blocos convivendo |

---

#### 4.3.10 `scripts/gen-openapi.js --check` — contrato OpenAPI por serviço

**Sede:** `scripts/gen-openapi.js:25` (ampliação de `FONTE` para todo `srv/*.cds`, um contrato por serviço em `docs/api/openapi/`).
**Decide:** elemento novo em qualquer entidade de `srv/*.cds` sem o contrato correspondente regenerado é erro.
**Self-test:** fixture com dois `.cds` e dois contratos; elemento acrescentado num deles sai 1, contrato regenerado sai 0; corpus com zero `.cds` sai 1 por vacuidade.
**Cadeia:** `lint:docs` (`package.json:39`), onde `gen-openapi.js --check` já está.

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [A81](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `scripts/gen-openapi.js:25` (`const FONTE = path.join(RAIZ, 'srv', 'ai-service.cds')`) × `docs/api/openapi/` com um único contrato (`ai-assist.v1.json`) × `docs/work/done/PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO.md:180` | Elemento novo numa entidade de `srv/service.cds` faz `--check` sair 1; em `srv/ai-service.cds` continua saindo 1 | `M-A-12d` (elemento em `service.cds`) → tem de sair 1 — **[medida na cópia congelada: sobrevive]** (exit 0); **re-executar no repositório vivo antes de escrever a ampliação**, porque a §4 registra que ela não foi re-rodada |

---

#### 4.3.11 `scripts/check-alias-quotado.js` — alias de agregação sem aspas reprova

**Sede:** `scripts/check-alias-quotado.js` (nova), promovendo TC-CTX-11/L5 (`test/lib/test-licoes.js:310-316`, `:331`) para varrer `srv/` **e** `mtx/`, sem pular colunas `count(`.
**Decide:** alias de coluna em SQL cru sem aspas é erro — o HANA devolve `N` para `AS n` e o consumidor lê `undefined`; a lista de autorizados é explícita e não se estende por omissão.
**Self-test:** fixture com `COUNT(*) AS "n"` (limpo) e `COUNT(*) AS n` (acusado), mais um autorizado declarado. Mutação no próprio check: casar o alias por substring insensível às aspas → o fixture não quotado deixa de ser reportado. O dublê de `test/lib/test-sidecar-lifecycle.js:19-31` passa a distinguir `AS "n"` de `AS n` (needle sensível às aspas).
**Cadeia:** `lint:guardas`.

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [A19](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `mtx/sidecar/lib/platform.js:49`, `:56` × `test/lib/test-licoes.js:310-316`, `:331` (varre só `srv/`, dois autorizados, pula `count(`) × `test/lib/test-sidecar-lifecycle.js:19-31` (needle `'COUNT(*)'` em `:140`, `:240`) × `test/integration/test-provisioning-hooks.js:23-37`, `:155` | A guarda acusa qualquer alias não quotado em `srv/` e `mtx/`, inclusive em coluna de agregação; o dublê reprova o SQL sem aspas | Remover as aspas do alias em `mtx/sidecar/lib/platform.js:49` → a guarda tem de acusar — **[sonda a criar]**; a §4 mede o ponto cego (`grep -cE 'AS "'` → 10; SQLite devolve `n` igual ao quotado), não esta mutação |

---

#### 4.3.12 `scripts/check-escrita-em-conector.js` — escrita no ambiente do cliente só com isenção declarada

**Sede:** `scripts/check-escrita-em-conector.js` (nova), promovendo TC-CTX-23a (`test/integration/test-scan-pipeline.js:600`).
**Decide:** em `srv/connectors/`, escrita no ambiente do cliente — `method` `POST|PUT|PATCH|DELETE` literal **e** chamada de SDK via destination (`putStream`, `deleteObject` e equivalentes) — só passa dentro da lista de isenção, que cita o recurso e a razão do ADR-0010 r.2.
**Self-test:** fixture com um `GET` (limpo), um `method: "POST"` (acusado), um `putStream` fora da isenção (acusado) e o mesmo `putStream` na isenção (limpo). Mutação no próprio check: voltar a casar só `method` literal → o fixture de SDK deixa de ser reportado.
**Cadeia:** `lint:guardas`.

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [A131](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `test/integration/test-scan-pipeline.js:600` (regex de `method:`) × `srv/connectors/archive.js:113`, `:308`, `:499`, `:505` (grava e apaga no Object Store do cliente por SDK) | As quatro linhas do `archive.js` entram na isenção com a razão escrita, ou são acusadas; o invariante 7 do `AGENTS.md` passa a ser conferido dos dois lados | Acrescentar um `putStream` novo em `srv/connectors/` fora da isenção → a guarda tem de morder — **[sonda a criar]**; hoje passa verde por não haver `method` literal |

---

#### 4.3.13 `tools/check-i18n.js` — binding sem chave, chave sem leitor e ajuda por controller

**Sede:** `mav-context-engine-shell/tools/check-i18n.js` (ampliação de `verificar`, `:173-283`).
**Decide:** (a) toda chave usada em `{i18n>chave}`, `getText('chave')` ou `t('chave')` existe nos dois bundles do app; (b) chave presente nos bundles sem nenhum leitor em `webapp/` ou `tools/` é erro; (c) `CHAVES_DO_CORE` sai da varredura dos fragmentos e do corpo comum, não de lista literal; (d) `onHelp` próprio desliga a cobrança de `help.<tópico>` **só** para o controller que sobrescreve.
**Self-test:** fixture de app com binding para chave ausente, chave órfã nos dois bundles, `appTitle`/`appSubTitle` fora da lista e um controller com `onHelp` próprio ao lado de outro sem — e um app conforme como controle negativo. Mutação no próprio check: voltar `CHAVES_DO_CORE` a lista literal → o fixture (c) deixa de ser reportado.
**Cadeia:** `check:front` (`package.json:19`), onde `check-i18n.js` já está.

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [B14](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/check-i18n.js:173-283` × cabeçalho `:1-21` — mede paridade, `CHAVES_DO_CORE`, tópicos e `@i18n`, e não lê `{i18n>chave}` nem `getText`/`t('chave')` | Binding `{i18n>chaveQueNaoExiste}` em `RulesList.view.xml` (ausente dos 4 bundles) sai ≠ 0; chave sem leitor (`actionBack`/`actionClose` do matrices, `actionBack`/`helpTitle` do rules) é reportada | `M-B-5` — binding para chave inexistente: **[medida: sobrevive]** (check-i18n sai 0) |
| [B53](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/check-i18n.js:29-45` (`CHAVES_DO_CORE` sem `appTitle`/`appSubTitle`) × `apps/shared/fragments/ShellHeader.fragment.xml:34`; `apps/shared/base-controller-core.js:244` | Fixture cujos dois bundles não têm `appTitle`/`appSubTitle` sai 1 nomeando as duas chaves | `MP6` — apagar `appTitle` e depois `appSubTitle` dos dois bundles do `ctx-rules`: **[medida: sobrevive]** nas duas rodadas (exit 0) |
| [B92](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/check-i18n.js:126-139`, `:228` (`temOnHelpProprio` desliga o app inteiro) | Fixture com `onHelp` próprio num controller e tópico faltando noutro sai 1 nomeando o tópico | `MP23` (a)+(b) — apagar `help.operator` e pôr um `onHelp: function` vazio num único controller: **[medida: sobrevive]** ((a) sozinha sai 1; (a)+(b) sai 0) |
| [B145](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `apps/ctx-matrices/webapp/i18n/i18n.properties:32-33` (en `:28-29`); `apps/ctx-rules/webapp/i18n/i18n.properties:35` (en `:32`) | `actionBack` e `actionClose` são acusadas enquanto estiverem sem leitor | Acrescentar `chaveOrfa=x` aos bundles do `ctx-matrices` → sai 1; dar-lhe um binding numa view → sai 0 — **[sonda a criar]** |
| [B146](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `apps/ctx-rules/webapp/i18n/i18n.properties:30` (en `:27`) | `helpTitle` é acusada pela mesma regra "chave sem uso" | Restaurar `helpTitle` nos dois bundles sem leitor → sai 1 nomeando `i18n.properties:30` e `i18n_en.properties:27` — **[sonda a criar]** |

---

#### 4.3.14 `tools/lib/chaves-properties.js` — uma gramática de `.properties` para as duas guardas

**Sede:** `mav-context-engine-shell/tools/lib/chaves-properties.js` (nova), consumida por `tools/check-i18n.js:48-58` e `tools/check-verbos.js:81-88`.
**Decide:** o que é uma chave num bundle — `chave=`, `chave :`, chave indentada, e o tratamento declarado da linha de continuação (barra no fim) — é decidido num lugar só; as duas guardas respondem o mesmo sobre o mesmo arquivo.
**Self-test:** bundle-fixture com as quatro formas e uma continuação; a chave continuada conta como uma, e a linha seguinte não vira chave fantasma (ou, se a decisão for não suportar continuação, a guarda recusa o bundle nomeando arquivo:linha). Mutação no próprio módulo: retirar o tratamento da barra → o self-test falha.
**Cadeia:** `check:front` pelos dois consumidores; o módulo não tem entrada própria.

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [B62](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/check-i18n.js:47` (a doc promete ignorar continuação) × `:48-58` (o parser só descarta vazia, `#`, `!` e `iSep<=0`) | Fixture com continuação: uma chave, sem fantasma na linha seguinte | Retirar o tratamento da barra de `chavesDe` → o self-test falha — **[sonda a criar]**; hoje nenhum bundle exercita o caso, e a guarda sai 0 |
| [B127](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/check-i18n.js:48-58` × `tools/check-verbos.js:81-88` (`:201`) — duas gramáticas divergentes | As duas guardas concordam sobre o mesmo bundle: as duas 0, ou as duas 1 pelo mesmo motivo | `ML28` — `actionNewSystem : Novo grupo` no bundle pt do `ctx-sources`: **[medida: sobrevive]** (check-i18n sai 0 e check-verbos sai 1 sobre o mesmo arquivo) |

---

#### 4.3.15 `tools/check-deps.js` — nome curto, constante, rota freestyle, piso

**Sede:** `mav-context-engine-shell/tools/check-deps.js` (ampliação de `:141-159`, regex `:146-149`, e do sumário `:162-168`).
**Decide:** (a) `loadFragment('Nome')` resolve em `<ns>.view.fragments.<Nome>` e o arquivo existe; (b) `Fragment.load({ name: CONSTANTE })` resolve a constante antes de conferir; (c) `viewName` curto de alvo de rota freestyle é resolvido, não pulado por "não começa com o `sap.app.id`"; (d) a guarda tem `selfTest()` e piso — corpus sem referência é falha, não "OK".
**Self-test:** fixture de app com fragmento de nome curto inexistente, `Fragment.load` com constante inexistente, `viewName` de rota inexistente e um app conforme; mais o caso de raiz sem `webapp/`, que sai 1. Mutação no próprio check: voltar a pular referência que não começa com o `sap.app.id` → os fixtures (a) e (c) deixam de ser reportados.
**Cadeia:** `check:deps` (`package.json:17`), onde já está.

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [B13](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/check-deps.js:141-159` (regex `:146-149`), `:2-3`, `:168` × `apps/shared/base-controller-core.js:546-560` (40 chamadas de nome curto, 4 `Fragment.load({name: CONSTANTE})`) | `loadFragment('NomeInexistente')` em `ctx-matrices`/`ctx-rules`/`ctx-notify`/`ctx-onboarding`/`ctx-runs` e `Fragment.load({name: CONSTANTE_INEXISTENTE})` em `ExtractionActions.js` saem ≠ 0 | `M-B-4` e `MP5`: **[medidas: sobrevivem]** (check-deps "194 referência(s)… OK"; 23 guardas em exit 0) |
| [B90](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/check-deps.js:106`, `:154` × `apps/ctx-matrices/webapp/manifest.json:155`, `:160`; `apps/ctx-rules/webapp/manifest.json:160`, `:165`; `apps/ctx-onboarding/webapp/manifest.json:136` | Manifest freestyle com `viewName` de view inexistente sai 1, nomeando `viewName` e manifest | `MP21` — `viewName` `MatrixObjectPge` em `apps/ctx-matrices/webapp/manifest.json:155`: **[medida: sobrevive]** (exit 0, mesmas 194 referências) |
| [B91](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/check-deps.js:162-168` (`:25` `let checados = 0`, só impresso) | Raiz sem referência nenhuma sai 1 ("nada verificado"); o número de referências é comparado com um mínimo | `MP22` — apontar a guarda para uma raiz sintética sem `webapp/`: **[medida: sobrevive]** (exit 0 com 0 referências e mensagem de OK) |

---

#### 4.3.16 `tools/check-shared.js` — redeclaração do core em qualquer controller

**Sede:** `mav-context-engine-shell/tools/check-shared.js` (ampliação da coleta, `:111-112`, `:122`).
**Decide:** método do corpo comum redeclarado em **qualquer** controller de app — não só no `BaseController.js` — exige o marcador `OVERRIDE-INTENCIONAL`; é o que o cabeçalho ② (`:15-18`) e `apps/shared/base-controller-core.js:256-259` já enunciam.
**Self-test:** fixture com redeclaração marcada (limpa), redeclaração sem marcador num controller de página (acusada) e método homônimo que não existe no core (limpo). Mutação no próprio check: restringir a coleta ao `BaseController.js` → o fixture do controller de página deixa de ser reportado.
**Cadeia:** `check:front` (`package.json:19`), onde já está.

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [B12](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/check-shared.js:111-112`, `:122` (sai 0 com "nenhuma redeclaração silenciosa") × `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js:106`; `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js:863` | `onNavBack` redeclarado sem `OVERRIDE-INTENCIONAL` em `RulesList.controller.js:344` faz a guarda sair ≠ 0 | `M-B-6`: **[medida: sobrevive]** (exit 0, "nenhuma redeclaração silenciosa") |

---

#### 4.3.17 `tools/check-verbos.js` — todo `press` do manifest tem handler

**Sede:** `mav-context-engine-shell/tools/check-verbos.js` (ampliação de `:58`, `:70-78`, `:240`).
**Decide:** todo `press` declarado em manifest de qualquer app resolve num método que existe no controller/extensão alvo — não só os 7 `VERBOS` fixos do `ctx-sources`. O FE resolve o handler no clique: sem isso o botão fica mudo sem nenhum sinal.
**Self-test:** fixture de manifest com `press` para método existente (limpo) e para método renomeado (acusado), em app freestyle e em extensão FE. Mutação no próprio check: voltar a ler só a lista fixa `VERBOS` → os fixtures fora dela deixam de ser reportados.
**Cadeia:** `check:front` (`package.json:19`), onde já está.

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [B21](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/check-verbos.js:58`, `:70-78`, `:240` × `tools/test-verbos-runtime.js:1349-1364` × `apps/ctx-sources/webapp/manifest.json:237`; `apps/ctx-runs/webapp/manifest.json:445`, `:483` | Renomear, um por vez, o `press` de `SourcesListExt.onConnectSystem`, `ExtractionActions.onRequestExtraction` e `onOpenDownload` faz a guarda sair ≠ 0 | `M-B-7a`/`7b`/`7c`: **[medidas: sobrevivem]** (check-verbos "self-test OK — 10 mutações" / "OK — 7 verbo(s)", exit 0; as 22 guardas e a bancada verdes) |

---

#### 4.3.18 `tools/test-verbos-runtime.js` — piso executável da bancada

**Sede:** `mav-context-engine-shell/tools/test-verbos-runtime.js:7548-7560` (linha de contagem sem piso; o OK olha só falhas).
**Decide:** o número de casos **executados** é comparado com a soma das parcelas declaradas; divergência é saída ≠ 0, mesmo sem nenhuma falha de caso.
**Self-test:** rodar a bancada com um bloco de casos desligado por flag de teste: o piso reprova. Mutação na própria bancada: comparar o piso com a própria contagem impressa (em vez de com a soma das parcelas) → o self-test falha.
**Cadeia:** `check:front` (`package.json:19`), onde a bancada já está — hoje sem nenhum leitor externo da contagem.

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [B22](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/test-verbos-runtime.js:7548-7560` (a bancada imprime 166 casos; os 7 novos do `ctx-onboarding` entraram sem nada comparar) | Esvaziar o laço de diálogo (`CASOS_DIALOGO`) ou qualquer bloco de casos faz a bancada sair ≠ 0 por piso | `MP17` — um termo da soma retirado do laço: **[medida: sobrevive]** (imprime 159 com as parcelas executadas somando 137, e nada reprova) |

---

#### 4.3.19 `tools/check-view-integrity.js` — id de chamada, paginação e atraso de busy

**Sede:** `mav-context-engine-shell/tools/check-view-integrity.js` (ampliação — a guarda já resolve ids de view por grupo de runtime, `:170-200`).
**Decide:** (a) todo literal de `fieldError("...")` casa com um `id` declarado nas views do mesmo app; (b) lista/tabela com `items` ligados a serviço declara `growing`/`growingThreshold` ou o comentário de exceção que a norma §17 já aceita; (c) página raiz e todo controle que ligue `busy` declaram `busyIndicatorDelay="0"` (norma §11).
**Self-test:** três casos positivos (id inexistente, lista sem `growing` e sem comentário, página sem o atributo) e três controles negativos (id existente, lista com comentário de exceção, página conforme). Mutação no próprio check: aceitar qualquer id que exista em **outro** app → o fixture (a) deixa de ser reportado.
**Cadeia:** `check:front` (`package.json:19`), onde já está.

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [B95](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `apps/shared/base-controller-core.js:614-626` (`fieldError` só marca quando `byId` resolve, sem `else`) × `MatrixObjectPage.controller.js:150`, `:173`, `:577`, `:587`, `:980`; `MatrixList.controller.js:168`, `:184` | `fieldError("id")` com id ausente das views do app sai 1 nomeando arquivo:linha | `ML18` — `fieldError("inpNome")` com id inexistente: **[medida: sobrevive]** (bancada e as 26 guardas verdes; o Salvar vira clique mudo) |
| [B134](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `apps/ctx-onboarding/webapp/view/Wizard.view.xml:224`, `:305`, `:370`, `:419`; `apps/ctx-rules/webapp/view/RuleObjectPage.view.xml:397`; `view/fragments/DryRunSection.fragment.xml:142` | Cada uma das seis listas passa a ter `growing` ou o comentário de exceção na linha anterior — a decisão fica no arquivo | Remover o `growing` de `MatrixList.view.xml:86` → sai 1; acrescentar o comentário de exceção → sai 0 — **[sonda a criar]** |
| [B136](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `apps/ctx-matrices/webapp/view/MatrixList.view.xml:11`; `MatrixObjectPage.view.xml:16`; `apps/ctx-rules/webapp/view/RulesList.view.xml:11`, `:154` (liga `busy` sem o atributo) | Página raiz sem `busyIndicatorDelay="0"` sai 1 nomeando a view | Apagar o `busyIndicatorDelay="0"` de `RuleObjectPage.view.xml` → sai 1 — **[sonda a criar]** |
| [B63](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `mav-context-engine-shell/docs/qualidade-ui.md:241` (a norma enuncia a regra com uma foto de qual app usa qual valor) × `apps/ctx-onboarding/webapp/view/Wizard.view.xml:14` | Com a regra (c) conferida pelo check, a norma enuncia o princípio e a foto sai do texto — quem responde "quem cumpre hoje" é a guarda | Fechado pela mutação de B136; **sem mutação própria** — não há defeito de código a morder aqui |

---

#### 4.3.20 `tools/check-ancoras.js` — `arquivo:linha` citado em texto vivo tem de conter o símbolo

**Sede:** `mav-context-engine-shell/tools/check-ancoras.js` (nova), corpus `apps/**/webapp` (comentários) e as normas vivas `docs/qualidade-ui.md`, `docs/plano-padronizacao-ui.md`.
**Decide:** toda citação `arquivo:linha` em comentário ou norma viva aponta para uma linha que contém o símbolo declarado ao lado; citação que não resolve é erro. Documento arquivado em `done/` é histórico e fica fora do corpus.
**Self-test:** fixture com comentário citando `arquivo:linha` correto (limpo), citação deslocada (acusada) e citação por símbolo sem número (limpa). Mutação no próprio check: comparar só o nome do arquivo → o fixture deslocado deixa de ser reportado.
**Cadeia:** `check:front` (`package.json:19`).

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [B105](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `apps/ctx-onboarding/webapp/model/models.js:151-153` (cita `MatrixObjectPage.controller.js:430,784`; `setSizeLimit` está em `:432` e `:794`) | O check nomeia `models.js` e a linha que não contém o símbolo | Inserir uma linha em `MatrixObjectPage.controller.js` antes de `:432`, deslocando `setSizeLimit`, sem tocar em `models.js:151-153` → o check sai 1 — **[sonda a criar]**; o deslocamento está medido por `grep`, a mutação não |
| [B103](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `docs/qualidade-ui.md:169` (aponta `Wizard.view.xml:310`; hoje `:327`), `:170` e `docs/plano-padronizacao-ui.md:147` (apontam `RuleObjectPage.view.xml:386`; hoje `:403`) | As três citações passam a resolver — por símbolo/id, ou com a linha conferida pelo check | Mesma mutação de B105 aplicada a uma das duas views → o check sai 1 nomeando a norma — **[sonda a criar]** |

---

#### 4.3.21 `tools/check-modelo-sem-leitor.js` — caminho de modelo escrito e nunca lido

**Sede:** `mav-context-engine-shell/tools/check-modelo-sem-leitor.js` (nova); a regra do detector `d9-caminhos.js`/`d9-decorados.js` da revisão é a especificação.
**Decide:** caminho de modelo (`wiz>`, `page>`, `list>`…) escrito sem nenhum leitor em view, fragmento ou controller é erro; campo trazido por `$select` ou gravado sem leitor é erro; exceção só com comentário declarado ao lado da escrita.
**Self-test:** fixture com `setProperty('/naoLido', …)` sem leitor (acusado), o mesmo caminho com binding na view (limpo), campo de `$select` sem leitor (acusado) e exceção comentada (limpa). Mutação no próprio check: contar a própria escrita como leitura → nenhum fixture é reportado e o self-test falha.
**Cadeia:** `check:front` (`package.json:19`).

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [B128](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `apps/ctx-onboarding/webapp/controller/Wizard.controller.js:95`, `:342`, `:515`, `:599`, `:670`, `:1213` (5 caminhos sem leitor, entre eles `/checkStage`, que carrega dado do servidor, e `/systemMode`) | Escrita sem leitor sai 1 nomeando o caminho; binding na view zera | Acrescentar `setProperty('/naoLido', …)` sem leitor na fixture → sai 1; dar-lhe binding → sai 0 — **[sonda a criar]** |
| [B129](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `apps/ctx-onboarding/webapp/controller/Wizard.controller.js:1013` (`$select` de `_resolveMatrix` com `status`, `publishedVersion`, `origin`, `description`), `:550-551`, `:734` | Campo de `$select`/objeto sem leitor é acusado | Acrescentar um campo ao `$select` de `_resolveMatrix` sem leitor → sai 1 — **[sonda a criar]**; hoje os quatro passam |
| [B130](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `apps/ctx-rules/webapp/controller/RulesList.controller.js:295-296`; `RuleObjectPage.controller.js:424`, `:447-448` (e `/managedContent` recalculado em `:420` × `:561`) | Os cinco caminhos são acusados, e o derivado com duas contas fica visível | Remover o binding de `/countText` (único leitor de `/total` e `/shown`) → o check acusa os dois caminhos — **[sonda a criar]** |
| [B131](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js:347` (`page>/typeHasNoSource`, gravado e nunca lido) | O caminho é acusado no ato da entrega que o introduz | Reintroduzir a escrita de `/typeHasNoSource` sem binding → sai 1 nomeando `RuleObjectPage.controller.js:347` — **[sonda a criar]** |

---

#### 4.3.22 `tools/check-ux.js` — toast cru fora do corpo comum

**Sede:** `mav-context-engine-shell/tools/check-ux.js` (regra nova; a coleta já inclui `controller/` e `ext/`, `:64`).
**Decide:** `MessageToast.show` cru fora do corpo comum (`ApiError.ok` / `toast` do core) é erro (`docs/qualidade-ui.md:284`); a exceção de Fiori Elements vale só para `MessageBox.confirm` (`:294`).
**Self-test:** fixture com `MessageToast.show` cru em `controller/` e em `ext/` (acusados), `ApiError.ok` (limpo) e `MessageBox.confirm` em extensão FE (limpo). Mutação no próprio check: restringir a varredura a `controller/` → o fixture de `ext/` deixa de ser reportado.
**Cadeia:** `check:front` (`package.json:19`), onde já está.

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [B139](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `apps/ctx-sources/webapp/ext/controller/SystemsListExt.js:149`, `:334`, `:427`, `:436`; `SourcesListExt.js:115`, `:192`, `:213`, `:314`, `:345` (9 chamadas) | As nove são acusadas e trocadas por `ApiError.ok` no mesmo ato; `ExtractionActions.js:207`, já conforme, permanece limpo | Plantar um `MessageToast.show` cru em `apps/ctx-runs/webapp/ext/ExtractionActions.js` → o check sai 1 — **[sonda a criar]**; hoje sai 0 mesmo com as 9 chamadas presentes |

---

#### 4.3.23 `tools/check-amd-unused.js` — dependência AMD sem uso

**Sede:** `mav-context-engine-shell/tools/check-amd-unused.js` (nova); a regra do detector `amd-unused.js` da revisão é a especificação.
**Decide:** módulo declarado em `sap.ui.define`/`define` sem uso no corpo é erro — menção em comentário não conta como uso.
**Self-test:** fixture de controller com dependência usada (limpo), dependência só citada em comentário (acusada) e dependência ausente do corpo (acusada). Mutação no próprio check: contar a menção em comentário como uso → os dois fixtures deixam de ser reportados.
**Cadeia:** `check:front` (`package.json:19`).

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [B144](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `apps/ctx-onboarding/webapp/controller/Wizard.controller.js:3`, `:10` (`JSONModel` sem uso, só o comentário `:107`) × dublê em `tools/test-verbos-runtime.js:6834` | `JSONModel` é acusado; a remoção derruba junto o dublê da bancada | Acrescentar uma dependência AMD sem uso a um controller-fixture → sai 1 nomeando arquivo e símbolo; removê-la → sai 0 — **[sonda a criar]**; o estado (19 módulos limpos, um acusado) está medido |

---

#### 4.3.24 `tools/check-membros-sem-uso.js` — membro, registro e variável sem leitor

**Sede:** `mav-context-engine-shell/tools/check-membros-sem-uso.js` (nova), sobre `tools/` e `apps/`; a regra do detector `membros-sem-uso.js` da revisão é a especificação.
**Decide:** (a) membro exportado/registrado sem leitor fora da própria declaração é erro, com exceção só por comentário declarado; (b) método declarado em dublê sem chamada no código que ele dubla é erro; (c) membro comentado como "só para teste" exige ao menos um chamador em `tools/`; (d) variável coletada e nunca lida — inclusive dentro das guardas — é erro.
**Self-test:** fixture com campo de registro lido (limpo) e não lido (acusado), dublê com método sem chamador (acusado), membro "só para teste" sem chamador (acusado) e variável coletada sem leitor (acusada). Mutação no próprio check: aceitar a escrita como leitura → os quatro fixtures deixam de ser reportados.
**Cadeia:** `check:front` (`package.json:19`).

| Id | Estado final (arquivo:linha) | Teste discriminador | Mutação que TEM de falhar |
|---|---|---|---|
| [B147](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/fe-extension-api-double.js:252-272`, `:437`, `:233`, `:248` (14 dos 22 campos do registro sem leitor; `VERSAO_SONDADA` e `selecionados` sem consumidor; `escritas`/`leiturasToleradas` sem asserção que os leia) | Campo de registro sem leitor em nenhuma suíte sai 1 | Acrescentar um campo ao registro do dublê sem leitor → sai 1; consumi-lo numa asserção → sai 0 — **[sonda a criar]** |
| [B148](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/test-verbos-runtime.js:229-230`, `:235` (`fragmento`, `idFragmento` e `reg.setModel` só escritos) | Os três são acusados nominalmente | Acrescentar um campo ao registro do dublê de diálogo sem leitor → sai 1 nomeando a linha — **[sonda a criar]** |
| [B150](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/test-verbos-runtime.js:6845` (`getBase`) e `:6875` (`init`) — o dublê foi editado na ETAPA 7 de `PROMPT_CTX_PACKS_AUDITLOG_POR_AREA` sem que os dois saíssem | Método de dublê sem chamada no código dublado sai 1 | Reintroduzir `getBase` no dublê do `Api` do onboarding sem chamador no Wizard → sai 1 — **[sonda a criar]**; hoje a edição passa verde |
| [B151](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `apps/ctx-onboarding/webapp/service/Api.js:193`, `:269-270`; `apps/ctx-matrices/webapp/service/Backend.js:230-231`; `apps/ctx-rules/webapp/model/backend.js:243-244`; `apps/shared/user-scopes.js:91` | Membro marcado "Só para teste" sem chamador em `tools/` sai 1 | Acrescentar um `_resetToken` com o comentário "Só para teste" e sem chamador → sai 1; chamá-lo de uma suíte → sai 0 — **[sonda a criar]** |
| [B152](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/check-shared.js:184` (`nLinhasBase` coletado para todo app, sem leitor) | Variável coletada e nunca lida dentro de uma guarda sai 1 | Manter `nLinhasBase` coletado e sem leitor → sai 1 nomeando `tools/check-shared.js:184`; consumi-lo no sumário → sai 0 — **[sonda a criar]** |

---

#### 4.3.25 Fecho da cadeia

| Repositório | Ponto de entrada | Guardas |
|---|---|---|
| `mav-context-engine` | `package.json:36` (`npm test` → `scripts/run-all-tests.js`) | fecho de suíte e cão de guarda (§4.3.1) |
| `mav-context-engine` | `package.json:38-39` — `lint` passa a chamar `lint:guardas` (linha nova) | §4.3.1 (`check-harness.js`), §4.3.2, §4.3.3 (`--self-test`), §4.3.4, §4.3.5, §4.3.7, §4.3.8, §4.3.9, §4.3.11, §4.3.12 |
| `mav-context-engine` | `package.json:39` (`lint:docs`) | §4.3.6, §4.3.10 |
| `mav-context-engine-shell` | `package.json:17` (`check:deps`) | §4.3.15 |
| `mav-context-engine-shell` | `package.json:19` (`check:front`, chamado por `lint` em `:14`) | §4.3.13, §4.3.14 (pelos consumidores), §4.3.16 a §4.3.24 |

Linhas marcadas **[sonda a criar]** ordenam a criação da sonda e o registro da saída de hoje antes da guarda: §4.3.2 (A26), §4.3.3 (A104–A107, A124, A149), §4.3.4 (A134, A136–A140 no lado TC-AGG), §4.3.5 (A70, A97, A98), §4.3.6 (A83, A94, A95), §4.3.7 (A119), §4.3.8 (A48), §4.3.9 (A60), §4.3.11 (A19), §4.3.12 (A131), §4.3.13 (B145, B146), §4.3.14 (B62), §4.3.19 (B134, B136), §4.3.20 (B103, B105), §4.3.21 (B128–B131), §4.3.22 (B139), §4.3.23 (B144) e §4.3.24 (B147, B148, B150–B152). A ampliação de §4.3.10 (A81) parte de uma mutação medida na cópia congelada e não re-executada no repositório vivo: re-executar `M-A-12d` antes de escrever a ampliação.

---

### 4.4 Endurecimento de norma

Vinte achados em que o código medido está certo e o que falta é sede: a regra não existe, existe em dois lugares com vozes diferentes, ou descreve uma bancada que não é a que roda. Cada item abaixo entrega **texto de norma**, não código. Três deles (`A115`, `A117`, `B116`) carregam teste e mutação porque a regra só fecha junto com a consolidação que ela ordena; os demais declaram, na própria linha, que não há mutação — e por quê.

Âncora marcada com **(1ª passada)** é a da tabela original: a §4 não registrou re-medição para ela, e a etapa confere a âncora antes de editar.

---

**N1 · [A15](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — a bancada real do `cds.test`**
- **Sede:** `docs/standards/testing.md` §1 (tabela, `:11-12`), §2 regras 1/3/4 (`:33`, `:35-36`), §4.2 item 5 (`:77`), §5.2 item 1 (`:112-114`) **(1ª passada)**.
- **Regra:** toda suíte roda com `node <arquivo>`; a de integração HTTP sobe o servidor pela fixture `node-test` do `@cap-js/cds-test`, sem runner externo. Pré-condição de ambiente ausente sai **42** com `SKIP: <motivo>` — inclusive no boot do `cds.test`, que troca o estouro de tempo por 42. Toda suíte encerra com `Resultado: N passed, M failed`.
- **Prova:** sem mutação — o objeto é o texto. O fecho vira cobrável pelo check do runner previsto no destino "Guarda executável" (§5); a contagem que motiva a regra (5 de 66 suítes imprimem o fecho; 13 de 46 suítes de `test/lib` dão `require('@sap/cds')`) está na evidência do achado.

**N2 · [A33](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — payload de fila numa sede só**
- **Sede:** `docs/standards/cap-backend.md`, subseção nova em §5 (`5.10 Payload de fila`) e espelho no §11 **(1ª passada: `srv/lib/extract/janitor.js:96`, `:120`; `srv/connectors/ingest.js:68`; `srv/lib/notify/digest.js:404`; `srv/connectors/archive.js:259`; `srv/lib/retention.js:542`; `srv/lib/extract/exporter.js:131-138`)**.
- **Regra:** o payload de um job é lido por um módulo único, que devolve objeto válido ou erro tipado; nenhum consumidor reimplementa o parse. `catch` que engole traz na própria linha o motivo e o desfecho.
- **Prova:** sem mutação neste item — a MP46 (payload ilegível em job `RUNNING` com lease no futuro) já derrubou o TC-CTX-15 (c) e é o que mede o desfecho divergente; a regra não acrescenta caso.

**N3 · [A71](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — o que roda antes do `npm install`**
- **Sede:** `docs/standards/testing.md` §3, parágrafo "Convenção de `scripts/`" (`:59`) **(1ª passada)**.
- **Regra:** antes do `npm install` rodam o runner e os lints, em Node puro e sem dependência externa. Gerador e probe podem exigir devDependency declarada, desde que falhem com mensagem que nomeia o que instalar (molde: `scripts/gen-openapi.js:50-62`) e fiquem fora do caminho de pré-install.
- **Prova:** sem mutação — `gen-openapi.js --check` já está na cadeia do `lint:docs`, que roda depois do install; o texto passa a descrever o que o repositório faz.

**N4 · [A102](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — comentário cita símbolo, não linha**
- **Sede:** `docs/standards/cap-backend.md` §3 (regra adicional) e §11.
- **Âncora (estado final):** `srv/service.js:995-996` (o comentário segue citando `:685`, que é o `after('CREATE', Sources)`); `srv/ai-service.js:1530-1531` e `srv/lib/ai/analysis-planner.js:96`, `:245`, `:256`, `:259`, `:363`, `:634`, `:695-696` inalterados.
- **Regra:** comentário e JSDoc citam o **nome do símbolo** (função, handler, entidade, constante); âncora de linha só dentro do mesmo arquivo e só quando o alvo não tem nome; referência a outro arquivo cita arquivo + símbolo.
- **Prova:** sem mutação — nenhuma guarda julga se `:685` "é o PATCH". As três âncoras erradas se corrigem no mesmo ato da entrada de norma.

**N5 · [A114](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — leitura de campo serializado com desfecho declarado**
- **Sede:** `docs/standards/cap-backend.md` §5.10 (a mesma subseção de N2) **(1ª passada: `srv/lib/ai/context-builder-scoped.js:697`; `srv/lib/ai/context-builder.js:122-135`; `srv/lib/extract/exporter.js:369`, `:398`)**.
- **Regra:** `Events.normalized` é lido por uma sede, que devolve o mesmo veredito a todos os chamadores; chamador que precisa de desfecho próprio (pular com contador, cair para texto cru) o declara na chamada, nunca num parse próprio.
- **Prova:** sem mutação — nenhum desfecho isolado é defeito medido; o que a regra fecha é a divergência entre os 7 call sites de 6 módulos.

**N6 · [A115](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — helper de ambiente com definição única**
- **Sede:** `docs/standards/cap-backend.md` §1 regra 3 (estendida de "allowlist de enum" para helper de leitura de ambiente).
- **Âncora (estado final):** sede em `srv/lib/destinations.js:64`; cópias em `srv/service.js:197` (`:188-195`) e `srv/lib/extract/exporter.js:83` (`:79-81`) — as três persistem.
- **Regra:** helper de leitura de variável de ambiente tem definição única em `srv/lib/`; o consumidor importa. Custo de carga do SDK não sustenta cópia quando o grafo de `require` já o paga (`srv/service.js:39` → `tenant-plan.js:35` → `destinations`).
- **Teste discriminador:** caso unitário que importa `positiveIntEnv` da sede e cobre `'12e5'`, `'1.5'`, `'0x10'` e vazio, mais asserção estática de definição única (`grep 'positiveIntEnv =' srv/ mtx/` → 1).
- **Mutação que TEM de falhar:** reintroduzir uma cópia local em `srv/service.js` divergindo numa entrada (aceitar `'1.5'`) → a asserção de definição única falha **e** o caso da entrada divergente falha. Hoje a troca de uma cópia pela outra passa com a suíte verde.

**N7 · [A117](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — extração de JSON da resposta do modelo com sede única**
- **Sede:** `docs/standards/cap-backend.md` §1 regra 3 (a mesma de N6).
- **Âncora (estado final):** `srv/ai-service.js:539-565` (`parseRespostaChat`) × `srv/lib/ai/analysis-planner.js:315-331` (`extrairJson`) — mesma remoção de cerca, mesmo recorte por `indexOf`/`lastIndexOf`, mesmo filtro de objeto; 8 vereditos iguais em 9 entradas e nenhuma suíte cita os dois nomes.
- **Regra:** a extração de JSON da resposta do modelo tem sede única; verificação adicional (presença de `answer`) entra como camada sobre a sede, nunca como segunda implementação.
- **Teste discriminador:** tabela das 9 entradas (incluindo `{"answer":123}` e "cerca seguida de texto") exercitando `parseRespostaChat`, que delega a `extrairJson` e só aplica a checagem de `answer` por cima; cada entrada nomeia o veredito esperado.
- **Mutação que TEM de falhar:** divergir a extração delegada (remover o recorte por `lastIndexOf` de um dos lados) → ao menos uma entrada muda de veredito e o caso cai. Hoje a mutação passa calada nos dois arquivos.

**N8 · [A121](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — quando o DML direto no handler é legítimo**
- **Sede:** `docs/standards/cap-backend.md` §1 regra 8 (reescrita) e item correspondente do §12.
- **Âncora (estado final):** `srv/service.js:999`, `:1085`, `:2117`, `:2120`, `:2154`, `:2178`, `:2227`, `:2254`, `:2275` — 32 escritas diretas, `this.run`/`srv.run` em zero, desenho declarado em `:1876-1881`.
- **Regra:** o handler de action escreve direto no banco quando a escrita é do domínio do próprio serviço e a regra que a governa já vive no `before` da entidade; a normalização do valor escrito (o `connectorType` é o caso medido, com 3 sedes divergentes) tem sede única e é importada. Escrita que atravessa entidade de outro dono continua delegando ao serviço.
- **Prova:** sem mutação — a contagem é idêntica no congelado e no vivo, e a referência Sentinel faz igual (`apply-rules-service-handlers.js` 35/0; `internal-service.js` 31/0). A parte cobrável é a sede única da normalização, que entra pelo destino "Guarda executável" (§5).

**N9 · [A122](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — nomenclatura × contrato OData publicado**
- **Sede:** `docs/standards/cap-backend.md` §3 (tabela + regras adicionais).
- **Âncora (estado final):** `srv/ai-service.cds:30` × `srv/service.js:1024-2795` — 28 `this.on('<minúscula>'`, de `publishRule` (`:1024`) a `listContentPacks` (`:2795`).
- **Regra:** serviço novo nasce `<Projeto><Dominio>Service` com action unbound em PascalCase. Serviço com contrato OData já publicado mantém os nomes publicados, e a exceção é nominal (`MainService`, `AiAssistService`): operação nova nesses serviços segue a grafia do serviço que a hospeda.
- **Prova:** sem mutação — renomear quebraria cliente; o item entrega a delimitação por escrito.

**N10 · [A144](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — uma forma de rejeitar em handler com `req`**
- **Sede:** `docs/standards/cap-backend.md` §6 (regra nova) + o JSDoc de `asError`.
- **Âncora (estado final):** `srv/lib/errors.js:887-893` (JSDoc, função em `:894`) × as 18 rejeições de `srv/ai-service.js` (`:935-1703`).
- **Regra:** em handler com `req`, a rejeição passa o envelope de `srv/lib/errors.js` **direto** a `req.reject`; `asError` é para caminho sem `req`, e o JSDoc diz isso. A conversão dos call sites existentes é oportunista: chamada tocada é chamada convertida.
- **Prova:** sem mutação — a ML7 (envelope cru no lugar do `asError` em `:1085`) mediu 8 casos ok e o mesmo `code` no TC-IAC2-4: a resposta HTTP é a mesma nas duas formas.

**Decisão do operador (2026-09-14, retomada da onda 6):** N11/B18 inclui consolidação executável de Core.fail em ApiError.handle, preservando as defesas do Core, tradução, retorno, sessão, details e onConflict, com testes dos dois pontos de entrada e mutações. N17/B122 mantém ApiError.ok como sede e Core.toast delega a ele, sem importação inversa, com prova de emissão única. A execução ocorre antes da publicação das normas.

**N11 · [B18](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — um tratador de erro por contrato**
- **Sede:** `mav-context-engine-shell/docs/qualidade-ui.md` §7, com a linha `:250` do §12 alinhada (hoje ela nomeia `api-error`/`fail` como donos).
- **Âncora (1ª passada, números re-rodados na §4.1):** `apps/shared/base-controller-core.js:426-478` (`fail`; `:411-424`) × `apps/shared/api-error.js:84-140` (`handle`; `:134-138`); 25 `fail` no `ctx-matrices` × 25 `handle` nos demais apps.
- **Regra:** o corpo comum tem um dono por contrato — `ApiError.handle` — e o `fail` do core delega a ele. O dono mostra `errGenericText` com o técnico em `details` quando o erro não traz `status`, e leva o `code` a `details` em 403 e 409. Nenhum cliente embrulha a queda de rede numa terceira cópia.
- **Prova:** sem mutação nova. A medida que sustenta a regra já existe: `h24-clientes.js` separa os dois desfechos, e a ML17 (remover o `onConflict` do `fail`) **sobrevive** com a bancada e o `test-api-error` verdes — nenhum caso prende hoje o recarregamento após 409.

**N12 · [B20](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — retorno de verbo nunca descartado**
- **Sede:** `docs/standards/testing.md`, subseção nova ao lado do §4.5 ("o ponto cego da bancada"), com espelho na bancada do shell (`tools/test-verbos-runtime.js`).
- **Âncora (estado final):** `tools/test-verbos-runtime.js:3351`, `:3505`, `:3812`, `:3903` — 9 das 78 chamadas a `clicarChat` descartam a lista devolvida, nas mesmas linhas.
- **Regra:** chamada de verbo que devolve relato confere a lista devolvida no mesmo caso; descarte é declarado na linha, com o outro relato que o substitui.
- **Prova:** as mutações existem e o desfecho está medido — M-B-8b (throw em `onOpenStats` sem conversa) e M-B-8c (throw em `onSend` com envio em voo) **sobrevivem hoje**, com a bancada inteira verde. Com o espelho da regra na bancada, são elas que **TÊM de derrubar** TC-CEN-6 ④ e CP11.

**N13 · [B106](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — mutação nomeia caso, e o caso responde**
- **Sede:** `docs/standards/testing.md`, subseção nova no §6, com referência cruzada em `PROMPT_GUIDE` §6.7.
- **Âncora (estado final):** `docs/work/done/PROMPT_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO.md:445-457`, `:470` e `PROMPT_CTX_COPILOT_BIFURCAR_CONVERSA.md:307-312` (os dois byte-idênticos) × `tools/test-verbos-runtime.js:6242-6787`.
- **Regra:** a mutação nomeia o caso que tem de cair; caso renomeado ou removido obriga a re-especificar a mutação na mesma janela; o PROMPT registra o **desfecho por mutação** (sobreviveu/caiu), não a caixa.
- **Prova:** sem mutação nova — os dois PROMPTs estão em `done/` e não se reescrevem. A medida que sustenta a regra é a re-especificação M1'–M6' sobre o código da bifurcação: como escritas no PROMPT do título, só a M7 rodaria.

**N14 · [B113](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — evidência de ambiente vivo**
- **Sede:** `docs/standards/testing.md`, subseção nova após o §5.2 (medição em ambiente vivo).
- **Âncora (estado final):** `docs/work/anexos/PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO/roteiro-sessao-de-tela.md:81`, `:104-114`, `:128` × `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md:453`.
- **Regra:** medição em ambiente vivo citada por roteiro, DT ou PLAN carrega o comando que a produziu, a data e a condição de re-medida; passo que cria ou ativa objeto real declara o que fica e quem limpa.
- **Prova:** sem mutação — o objeto é método. A medição das 02:08 UTC de 2026-09-10 segue sem comando de origem nos dois documentos.

**N15 · [B116](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — helper de app com sede única**
- **Sede:** `mav-context-engine-shell/docs/qualidade-ui.md` §11 (Convenções estruturais), ao lado da regra do `OVERRIDE-INTENCIONAL`.
- **Âncora (1ª passada):** `apps/ctx-sources/webapp/ext/controller/SystemsListExt.js:62-172`, `:344-346` × `SourcesListExt.js:48-132`, `:224-226` — nove funções homônimas e byte-idênticas num app que já tem `ext/lib`.
- **Regra:** função de mesmo nome e corpo equivalente em dois arquivos do mesmo app vive em `ext/lib` (extensão FE) ou no `BaseController` do app (freestyle); a cópia entre irmãos é recusada pelo check.
- **Teste discriminador:** `selfTest()` em `tools/check-shared.js` (ou `tools/check-duplicatas.js`) que falha quando dois arquivos do mesmo app declaram função de mesmo nome e corpo equivalente e o app possui `ext/lib` ou `shared`.
- **Mutação que TEM de falhar:** duplicar `recarregar` numa fixture com dois controllers do mesmo app → o check sai 1; removê-la de um dos lados → sai 0.

**N16 · [B121](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — busy de página**
- **Sede:** `mav-context-engine-shell/docs/qualidade-ui.md`, junto ao molde de `:390` (§20.1).
- **Âncora (estado final):** `apps/ctx-onboarding/webapp/controller/Wizard.controller.js:166-178` × `apps/shared/base-controller-core.js:138-141`.
- **Regra (decisão do operador em 2026-09-15):** o ocupado da **página inteira** vive no modelo de view e é ligado na raiz do floorplan (`busy="{ui>/busy}"`, com `busyIndicatorDelay="0"`). Para controle pontual sem propriedade ligada, use `setBusy` do próprio controle e nomeie o alvo na chamada. `Core.setBusy(bBusy)` continua a ocupar a view sem binding de busy; as chamadas existentes preservam esse contrato. A norma traz um exemplo de cada.
- **Prova:** sem mutação — [prova local de N16](../anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-n16-busy-prova.json) distingue view (`[true]`) de controle (`[]`) ao chamar `Core.setBusy` com segundo argumento. A divisão medida é de 3 apps por modelo (`wiz>/busy`, `page>/busy`, `ui>/busy`) contra 48 chamadas de `setBusy` no `ctx-matrices`.

**N17 · [B122](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — canal único de sucesso**
- **Sede:** `mav-context-engine-shell/docs/qualidade-ui.md` §14 (a regra hoje fala do lado dos apps; passa a valer para `apps/shared/`).
- **Âncora (1ª passada):** `apps/shared/api-error.js:143` × `apps/shared/base-controller-core.js:143-145`.
- **Regra:** no corpo comum, `ApiError.ok` é a sede do toast de sucesso e o helper `toast` do core delega a ela; app nenhum chama `MessageToast.show` direto.
- **Prova:** sem mutação — o comportamento é igual hoje nas duas vias. A conferência já está escrita no §14 (`grep -rn 'MessageToast' webapp/controller/ webapp/ext/`) e passa a cobrir também `apps/shared/`.

**N18 · [B126](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — filtro "contém" em todo ComboBox**
- **Sede:** `mav-context-engine-shell/docs/qualidade-ui.md` §10.
- **Âncora (1ª passada):** `apps/ctx-runs/webapp/ext/ExtractionActions.js:41-44`, `:166-168` × `apps/shared/base-controller-core.js:565-604` (o comentário do core justifica a regra citando `reqSource` e `reqMatrix`, que ficam de fora por serem fragmento de extensão FE).
- **Regra:** todo ComboBox do produto filtra por "contém": o freestyle herda o `setFilterFunction` do corpo comum e a extensão FE o aplica no fragmento que monta o controle.
- **Prova:** sem mutação — o efeito em tela é inferido (o "começa com" tem âncora só no comentário do core). Declarada a norma, o desvio do `ctx-runs` passa a ser detectável por `grep setFilterFunction` fora do core.

**N19 · [B137](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — a moldura tem fonte única, com uma voz só**
- **Sede:** `mav-context-engine-shell/docs/qualidade-ui.md` — Verificação rápida (`:462`) e checklist do §2 (`:40`), alinhados à §2.3 (`:95-98`) **(1ª passada)**.
- **Regra:** o app referencia `<ns>.shared.fragments.ShellHeader`/`UserMenu` e não mantém cópia local; a verificação confere a **referência** e a **ausência** do arquivo local.
- **Prova:** o número existe e reprova a norma, não o código — o `ls $APP/webapp/view/fragments/ShellHeader.fragment.xml` de `:462` dá "No such file or directory" em 9 de 9 apps, todos referenciando o fragmento compartilhado. A mutação inversa (criar uma cópia local num app e exigir que a verificação reescrita acuse) **ainda não foi rodada** e entra junto da reescrita.

**N20 · [B140](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — o que é ação crítica**
- **Sede:** `mav-context-engine-shell/docs/qualidade-ui.md` §17.
- **Âncora (estado final):** `apps/ctx-onboarding/webapp/view/Wizard.view.xml:672`; `apps/ctx-matrices/webapp/view/MatrixObjectPage.view.xml:145`; `apps/ctx-rules/webapp/view/RuleObjectPage.view.xml:479`; `fragments/DryRunSection.fragment.xml:97` — todos byte-idênticos.
- **Regra:** ação crítica é a que **confirma, publica, ativa ou salva o objeto da página**; toda ação crítica declara `OverflowToolbarLayoutData priority="NeverOverflow"`.
- **Prova:** sem mutação — o efeito em tela é inferido e a seleção do que é crítico foi feita por leitura, justamente porque a §17 cobra `NeverOverflow` sem definir "crítico". Com o critério escrito, os quatro casos do perímetro passam a ser cobráveis (hoje 4 das 17 `OverflowToolbar` com botão o declaram).

---

### 4.5 Aceito e declarado

Setenta e dois achados em que o comportamento é o desejado e falta **a linha que o diz no lugar**. O molde já existe no repositório: `srv/connectors/archive.js:368` ("abort do multipart é o efeito desejado") — o `catch` intencional que declara o motivo na própria linha.

**Contagem:** dos 72, **66 exigem edição de arquivo** (comentário, JSDoc, cabeçalho de suíte, texto de log, linha de schema, documento de API) e **6 são só registro nesta revisão** — A22, A24, A25, A96, B68 e B107, cujo objeto é a especificação da própria revisão ou um documento em `done/`, que não se reescreve. Dos 66, **43 têm âncora re-medida no estado final** e **23 carregam a âncora da 1ª passada**, marcada com **(1ª)**: a etapa confere a âncora antes de escrever.

**Prova:** nenhum item desta seção muda comportamento — não há teste discriminador nem mutação. A conferência é o `grep` da âncora com o texto novo, e é assim que cada item entra no checklist. Onde o registro do destino também nomeia um caso de suíte que a linha nova passa a citar, ele fica disponível ao operador, mas não é o que esta seção entrega.

O item vive no grupo do arquivo que abre a sua lista de âncoras; as demais âncoras do mesmo item ficam na própria linha.

#### 4.5.1 Backend — `srv/` (copiloto e IA)

| id | Âncora | Linha que falta |
|---|---|---|
| [A46](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/errors.js:641-642`; `srv/ai-service.cds:46-47`, `:218-221`; `srv/ai-service.js:1057-1058` | A leitura de conversa e de trace é do dono, sem exceção de papel: os três `before READ` filtram por `createdBy` (`ai-service.js:880`, `:884`, `:893`) e nem o auditor passa (`:857`) |
| [A47](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/ai-service.cds:208`, `:35`, `:230` | O serviço escreve estado por desenho — as 11 escritas de `ai-service.js` (`:987`, `:1365`, `:1375`, `:1376`, `:1385`, `:1387`, `:1643`, `:1671`, `:1672`, `:1676`, `:1678`) mais as da retenção (`retention.js:106`, `:116`, `:163`, `:166`, `:175`) |
| [A49](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/ai-service.js:1127`, `:1327`; `srv/lib/ai/analysis-planner.js:349`; `srv/lib/errors.js:671` (+ cópias em `:822`, `:1019`, `:1430`, `:1668`) | O teto é 4 gerações no 1º turno e 3 nos seguintes, contando o título (`:1120`) e a retentativa do planner (`:1156`) |
| [A50](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/ai-service.js:1323-1336` | Geração recusada (`FILTERED`) entra zerada no trace (`:1333`, `:1335`); quem mede o uso que vem no erro é o `orchestrate` (`orchestration.js:272`) |
| [A51](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/ai-service.js:815-818` (`:833`, `:1452-1456`) | `em_voo` é defesa: pergunta e resposta entram na mesma `cds.tx` (`:1376` e `:1385`), então o estado só aparece se a transação morrer entre os dois INSERTs — sem caso de suíte por construção |
| [A52](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/errors.js:157-160`, `:654-655`, `:670-672` | O `tx0` recusa em `ai-service.js:1025` **antes** de gastar geração; o bloco declara isso e as três frases passam a concordar entre si |
| [A53](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/errors.js:202`, `:206` | O fallback do `buildError` sai em inglês — o mapa `MESSAGES` é inglês por decisão (`:42`, ADR-0032) |
| [A54](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `srv/lib/ai/metering.js:8` | A medição é síncrona ao fecho por escolha (`orchestration.js:314`, antes do `return` de `:334`): custa latência e conexão, e a falha dela não derruba o turno |
| [A56](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `srv/ai-service.cds:17-19` | `AI.Read` é herdado pelos três role templates, por decisão registrada em `PLAN_CTX_MASTER.md:378` |
| [A57](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `srv/lib/ai/analysis-planner.js:128-129` | Vista nova registra entradas **e** escreve código nas duas pontas — `validarInventario` (`:800`, `:874`) e o ramo `inventario` de `context-builder-scoped.js` (`:901`, `:1159`) |
| [A72](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `srv/lib/tenant-plan.js:74` | `resolvePlan` devolve `null` (sem tenant, sem linha, plataforma fora — `:79`) e plano fora do catálogo (`:135-139`); quem trata os dois é `limitsFor` |
| [A141](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `srv/lib/platform-reader.js:119` | Tenant sem binding vira plano **desconhecido**, sem limite comercial aplicado (`tenant-plan.js:87`, `:38-41`, `:134-141`) — o WARN passa a dizer isso |

#### 4.5.2 Backend — `srv/` (regras, extração e integridade)

| id | Âncora | Linha que falta |
|---|---|---|
| [A59](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/service.js:807-808`, `:193-195`, `:2051` | Cada uma das três afirmações nomeia as sedes reais: `revertRule` (`:1064`), `checkSourceDestination`/sonda de arquivo (`:1261`, `:1277`) e `ensureManagedMatrix` (`:1597`) |
| [A78](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/service.js:815`, `:821-822`, `:1967-1970` | `req.reject` **lança** no CAP 10 (`request.js:106-117`): o `return true` seguinte é defesa morta, e o helper não devolve o controle ao chamador |
| [A143](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/service.js:1212` | Evento com `occurredAt` fora da janela é descartado e o dry-run segue — no molde do irmão `:1193` e de `archive.js:368` |
| [A23](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/referential-integrity.js:22-25` | O mapa é fonte única dos pais **sem action própria**; para `AiConversations` ele classifica e quem executa é o handler da action (`:158-162`, `:167-168`) |
| [A64](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `srv/lib/referential-integrity.js:58`, `:145-150` | O cabeçalho declara pais e arestas pela derivação de `CHILD_EDGES` (hoje 28 arestas em 5 pais), sem número escrito à mão; o comentário de cada aresta nomeia o `mode` que ela declara (`:150` é `ANULA`) |
| [A65](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/extract/janitor.js:4-5`; `db/schema.cds:850-851` | A sonda do modo avançado (`archive.js:505`, `:509`, inclusive no bucket do cliente) é chamadora autorizada de `deleteObject`; a exclusividade do janitor vale para o caminho de expiração (P7) |
| [A66](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `srv/lib/classifier.js:233-234`, `:644-647` | Em `distinctCount` o limiar sai do conjunto lido de `AggregateStates.distinctJson` (`:822-826`), sancionado pela ADR-0036 r.2 |

#### 4.5.3 Backend — `db/schema.cds`

| id | Âncora (estado final) | Linha que falta |
|---|---|---|
| [A43](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `db/schema.cds:1047-1048`, `:1060` | O título é gerado por IA quando `AI_CHAT_TITLE_GENERATED` está ligado — e ele nasce `true` (`ai-service.js:167`), sem knob no `mta.yaml` |
| [A126](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `db/schema.cds:1050-1052` | A leitura é filtrada por dono para todo papel (`ai-service.js:880`, `:884`, `:893`); Admin e TenantAdmin não leem conversa alheia |
| [A128](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `db/schema.cds:891-894` | `ConsumptionCounters` é lido pelo extrato e pelo watch de crédito (`credit.js:282`; `exporter.js:63`, `:422`); o teto diário de extração conta `Extractions` (`service.js:2507`) |
| [A129](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `db/schema.cds:700-701` | Lease detido por outra execução **pula** a fonte (`skippedByLease`, `classifier.js:567-575`); só a falha do mecanismo segue sem lease |

#### 4.5.4 Backend — ADR e suítes

| id | Âncora | Linha que falta |
|---|---|---|
| [A77](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `docs/architecture/adr/ADR-0028-…:28` (× ADR-0035 `:23`, `:27`) | A premissa "regra é sem estado por construção" foi superada pela ADR-0035, que deu estado persistido à regra de agregação (consumido em `classifier.js:744`, `:795`); a linha declara o que resta válido da decisão |
| [A90](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `test/lib/test-service-unit.js:7` | O motivo da suíte unitária é o tamanho do arquivo de handlers, escrito sem número que envelhece a cada onda |
| [A91](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `test/integration/test-ai-e2e.js:8` | `42` = SKIP, pelo contrato 0/42/FAIL (`testing.md` §2), como faz a suíte citada (`test-cf-second-reader.js:60-61`) |
| [A92](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `test/lib/test-ia-conversa.js:151` | TC-IAC2-43 e TC-IAC2-44 dependem do `LOG.error` capturado por `comLogDeErro` e afirmam o texto (`:3313`, `:3332`, `:3384`) |
| [A93](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `test/lib/test-ia-conversa.js:544` | O invariante é `model_name` igual em **todas** as operações do mapa `porTeto` (`:548-554`), sem enumerar quantas |

#### 4.5.5 Backend — `docs/api/`

| id | Âncora (estado final) | Linha que falta |
|---|---|---|
| [A32](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `docs/api/requests/ia.http:113-114`; `docs/api/07_IA_Copiloto.md:188` | A leitura de conversa é do dono, e só — não há porta de leitura para Admin/TenantAdmin (o próprio `07:237` já diz "as próprias, e só") |
| [A99](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `docs/api/07_IA_Copiloto.md:108` | O turno soma plano, resposta, título e a retentativa do planner — o mesmo que `ai-service.js:1327` declara |
| [A100](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `docs/api/07_IA_Copiloto.md:300` | Toda operação de geração do registry declara `CONTENT_SAFETY_ESTRITO` (`model-policy.js:130-134`, `:148-152`) — critério, não contagem |
| [A101](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `docs/api/07_IA_Copiloto.md:262`; `docs/api/requests/ia.http:166`; `srv/ai-service.js:1621` | A janela de expurgo é `RETENTION_FINDINGS_DAYS` (default 180 em `tenant-settings-registry.js:19`); os três textos citam o parâmetro, não o número |
| [A109](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `docs/api/requests/ia.http:50-53` | Com o default vigente, o 1º turno gera, grava e devolve `title` — a saída esperada da request nomeia o parâmetro que governa isso |
| [A125](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `docs/api/07_IA_Copiloto.md:101`; `docs/api/requests/ia.http:145-149` | A chave do `ChatResult` filtrado é `ai_chat_content_filtered` (`ai-service.js:742-743`; contrato em `00_Contrato_de_Erro.md:259`) |

#### 4.5.6 Backend — premissa de PROMPT em execução

| id | Âncora (estado final) | Linha que falta |
|---|---|---|
| [A103](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `docs/work/PROMPT_CTX_AFINIDADE_CONECTOR_POR_REGRA.md:79` | A premissa conta **2** call sites de `deps.classify(db` (`ingest.js:115`, `archive.js:449`) e nomeia à parte o alias local de `watchdog.js:189`. Entra como finding na tabela daquele PROMPT (§5), antes de a precondição da ETAPA 0 parar a execução |

#### 4.5.7 Shell — `apps/ctx-onboarding`

| id | Âncora | Linha que falta |
|---|---|---|
| [B26](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `webapp/view/fragments/TypeSources.fragment.xml:16-19` | Quem barra a fonte sem conector é a lista não selecionável; o backend recusa só PUSH fora de `PUSH_TYPES` (`srv/service.js:594`) e a fonte pull grava com destination `planned`, falhando no SCAN (`scan.js:169`) |
| [B32](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `webapp/service/Api.js:9`, `:25-27` (× `ctx-matrices/webapp/service/Backend.js:9`; `ctx-rules/webapp/model/backend.js:9`, `:35-36`) | A exceção ao "ponto único" é `UserScopes.load`, que faz `fetch` direto de `myScopes()` (`apps/shared/user-scopes.js:60`); e o `ODataModel` V4 declarado no manifest do `ctx-matrices` não é o que o `Backend.js` usa |
| [B35](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `webapp/service/Api.js:199-204` (× `Backend.js:26-28`, `:180`; `ctx-rules/model/backend.js:21-25`, `:129-131`, `:166`) | O paginador compartilhado para em 20 páginas e devolve `truncated:true` (`apps/shared/odata-paging.js:95`, `:124`); os três JSDoc declaram o teto ao lado do `console.warn` |
| [B37](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `webapp/view/fragments/AddTargetDialog.fragment.xml:22` | São 18 outros diálogos — 15 com `sapUiSmallMargin` e os 3 do `ctx-sources` sem |
| [B38](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `webapp/model/models.js:10-14` (× `Wizard.controller.js:292`, `:344`, `:525`, `:559`) | Onde cada flag é escrita: `/canContinue` em `_recompute`, `/modeExisting` em `_setSystemMode`, `/hasAvailable` em `_loadCandidates` |
| [B61](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `webapp/view/Wizard.view.xml:41-42` | O módulo de escopos resolve `{}` quando o `user-api` falha (`apps/shared/user-scopes.js:46-51`); a somente-leitura vem da falha de `myScopes()` |
| [B96](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `webapp/controller/Wizard.controller.js:112`, `:202`, `:508` | A data dos três fatos é 2026-09-07 (commit `4575a41`) |
| [B111](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `webapp/service/Api.js:76` | O bloco de transporte (`makeError`/`readBody`/`errorFrom`/`fetchToken`/`send`) é o molde vivo; quem copiar cita o **símbolo**, não a linha de um documento arquivado |
| [B118](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `webapp/controller/Wizard.controller.js:773-783` (× `ctx-notify/webapp/controller/Settings.controller.js:253-266`) | Por que a ênfase fica no cancelar nas duas confirmações destrutivas, contra o `this.confirm()` do core (`base-controller-core.js:634-647`), que sempre enfatiza a ação |

#### 4.5.8 Shell — `apps/ctx-matrices`

| id | Âncora | Linha que falta |
|---|---|---|
| [B31](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `webapp/controller/MatrixObjectPage.controller.js:480-482` | A cadeia é sequencial de propósito e mostra o erro do servidor **uma vez** (`fail(aFailed[0].err)`), sem nome de regra |
| [B33](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `webapp/i18n/i18n.properties:41-53`, `:335-336` (× `ctx-onboarding/webapp/i18n/i18n.properties:18-27`, `:228-231`) | As chaves anunciadas moram em `apps/shared/i18n/shared.properties:21`, `:27`, estendido pelo manifest |
| [B36](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `webapp/service/Backend.js:85-89` | `uuid()` (`:53-58`) lança frase fixa — contrato interno, rebaixado a `details` pelo core, não mensagem de usuário |
| [B135](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `webapp/view/MatrixObjectPage.view.xml:303` | `tblBindings` pagina de 100 em 100 por paridade com a referência (`MatrixObjectPage.view.xml:216`), para a próxima varredura não "corrigir" para 50 |

#### 4.5.9 Shell — `apps/ctx-rules`

| id | Âncora | Linha que falta |
|---|---|---|
| [B43](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `webapp/controller/RulesList.controller.js:99-102` | Fonte sem tipo produz um terceiro estado — "não sei" —, respondido por `_enrich` (`:185-186`) e alinhado ao comentário do `RuleObjectPage` (`:314-320`) |
| [B44](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `webapp/controller/RulesList.controller.js:31-33` | São **três** requisições a mais: o `_load` também lê `Sources?$select=ID,connectorType` |
| [B45](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `webapp/model/backend.js:41-44` | São **cinco** pontos de carimbo de idioma (`:81`, `:95`, `:123`, `:144`, `:173`) |
| [B46](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `webapp/controller/RuleObjectPage.controller.js:18-21` | O invariante declara as duas mutações fora do padrão: o PATCH de limpeza de `connectorType` (`:672-674`) e o DELETE de `Rules` (`:785`) |
| [B47](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `webapp/controller/RuleObjectPage.controller.js:652-655` | A action apara a string vazia e faz `delete payload.connectorType` antes de qualquer conferência (`srv/service.js:975-981`); o `fieldInvalidValue` só existe no ramo do não-vazio (`:985`) |
| [B49](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `webapp/controller/RuleObjectPage.controller.js:820-822` | O rascunho do `dryRun` omite `connectorType`, e por quê — para a divergência aparecer quando o `dryRunRule` passar a ler o tipo |
| [B65](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `webapp/view/RuleObjectPage.view.xml:204-210` | `editable` existe em `sap.m.Select` desde 1.66.0 e os manifests exigem 1.136.0: a escolha por `enabled` fica declarada pelo efeito (o controle sai da ordem de foco), e trocar a propriedade é decisão de UX ligada à DT-CTX-UI-ENABLED-VS-VISIBLE-01 |

#### 4.5.10 Shell — `apps/ctx-notify`, `apps/ctx-runs`, `apps/ctx-sources`, `apps/shared`

| id | Âncora | Linha que falta |
|---|---|---|
| [B51](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `ctx-notify/webapp/controller/Settings.controller.js:20-22`, `:288-291` | O backend assina `disabledBy`/`disabledAt` no `before(['CREATE','UPDATE'])` (`srv/service.js:2429`, `:2431-2432`): o CREATE já entra com trilha |
| [B119](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `ctx-notify/webapp/controller/Settings.controller.js:513-528` | `// OVERRIDE-INTENCIONAL:` cache próprio de fragmentos, com destruição no `onExit` (`:93-99`) — o que o `loadFragment` do core não faz |
| [B59](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `ctx-runs/webapp/ext/ExtractionActions.js:294-297` | O UPDATE para `EXPIRED` roda em transação própria dentro de `req.on('done')` (`srv/service.js:2615-2617`) e o 410 sai antes (`:2622`): o refresh pode ler a linha antes do UPDATE |
| [B56](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `ctx-sources/webapp/ext/lib/nav.js:41-45`; `tools/test-verbos-runtime.js:113-115`, `:785-786`, `:1113` | `routing` **é** propriedade da ExtensionAPI (dublê `tools/fe-extension-api-double.js:51-59`; UI5 1.136.21): o fallback do hash é redundância, não correção de ausência — nos dois lados, no mesmo ato |
| [B57](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `ctx-sources/webapp/ext/lib/nav.js:115-117` | O carimbo de idioma vem do corpo comum (`Core.withLanguage`, `:125`), como o topo do arquivo já diz (`:7-13`) |
| [B55](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | `apps/shared/base-controller-core.js:2` | O corpo comum é dos `BaseController` de **9** apps, os dois FE incluídos — número que `node tools/check-shared.js` imprime |

#### 4.5.11 Shell — `tools/` (guardas e bancada)

| id | Âncora | Linha que falta |
|---|---|---|
| [B52](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/check-i18n.js:118-125` | Trocar o exemplo citado: nenhum app tem `onHelp` próprio desde o `ff2e6ca`, só o do core |
| [B54](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/check-shared.js:246-249` | A mensagem emitida ao desenvolvedor diz o que o laço aceita (`:114-130`): o marcador `// OVERRIDE-INTENCIONAL` vale em qualquer linha do bloco de comentário imediatamente acima |
| [B60](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/check-verbos.js:408-412` | Os 7 verbos estão entregues e `node tools/check-verbos.js` sai 0; o modelo sintético existe para partir de um verde conhecido |
| [B64](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/test-verbos-runtime.js:6973-6975` | A recusa do `$top` **para** o laço e mostra o erro (`Wizard.controller.js:1343-1345`) — o motivo verdadeiro da exigência de `Api.read` |
| [B149](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/test-verbos-runtime.js:396` (bloco `:488-496`) | O `montar` instala a **união** dos dublês de todos os apps porque instanciar controller exige dublê para toda dependência AMD — os extras não são engano a remover |

#### 4.5.12 Registro nesta revisão (sem edição de arquivo de produto)

Seis itens cujo objeto é a especificação desta revisão ou um documento em `done/`. A linha que falta é escrita **no lugar em que o próximo leitor cai** — a tabela FINDINGS do PROMPT desta revisão e a §3 deste PLAN —, e nenhum arquivo dos dois repositórios muda.

| id | Onde | O que a nota registra |
|---|---|---|
| [A22](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | FINDINGS do `PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO.md` (junto de M-A-8 e M-BRC-5), sobre `PROMPT:170` e `PLAN:85` | O discriminador do predicado NCLOB é a M-A-2 **com violação plantada** (MP33), e só TC-GRD-15b discrimina; a M-A-2 como escrita não planta violação (0 com a regex original e 0 com a mutada) |
| [A24](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | FINDINGS do mesmo PROMPT, sobre `PROMPT:176` e `PLAN:172` | O caso atingido pela M-A-8 é o **TC-E1 abs** (`test/integration/test-extraction-pipeline.js:824`), que roda antes do TC-E5 (`:1200`); no `npm test` a suíte morre em `PER_SUITE_TIMEOUT_MS` e o runner dá FAIL sem nomear caso |
| [A25](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | FINDINGS do mesmo PROMPT, sobre `PROMPT:181` | O par discriminador do cenário da probe é uma mutação no ramo `count` do classifier (`:827-848`), coberto por TC-AGG-9; a M-A-13 cai fora do caminho porque os três cenários fixam `metric: 'count'` (`test/integration/zz-skeptic-cachelag.js:71`) |
| [A96](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | Esta §4 (o alvo, `docs/work/done/PROMPT_CTX_IA_CONVERSA.md:388`, é história) | As âncoras da F9 (`ai-service.js:511-522`, `:662`, `:864`) não resolvem em `a9b1e5c` — `turnoPersistido` não existe ali (a função é `arbitrarClientTurnId`, `:602`); documento arquivado não se reescreve e nenhum check da cadeia do lint age sobre ele |
| [B68](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | §3 deste PLAN (detector D10) e nota de fecho | A escrita dupla medida no assistente é handler × handler em `/selectedPackId`; não há binding TwoWay de `wiz>/matrix` (`Wizard.view.xml:366`, `:384`, `:589`) — D10 entra na nota como detector que não mordeu |
| [B107](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) **(1ª)** | §3 deste PLAN, D12(c) | O detector conta `catch` que **engolem** em suítes e guardas (11 + 11 de 33 blocos varridos, `scripts/medir-risco-revisao.js:146-159`); as 12 suítes têm 28 blocos e nenhum engole asserção |

---

## 5. Testes

Cada item de correção da §5 da revisão ganha **uma linha** com ID estável, o achado ligado à [§4 da revisão](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados), a sede em `arquivo:linha`, o discriminador e a **mutação que TEM de falhar** sem a correção. São 91 linhas para os 94 achados de correção: [A13](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados)+[A20](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) fecham juntos (mesmo conserto — 202 antes do commit — e a mesma MP32) e [B58](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados)+[B67](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados)+[B85](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) também (o mesmo call site de `ExtractionActions.js`, e o discriminador só existe depois do regime de falha de refresh no dublê).

Regras que valem para a tabela inteira:

- **Sede da correção.** Onde a §4 traz a cláusula `estado final (2026-09-11)`, a linha usa a âncora re-medida. Onde não traz — a re-medição cobriu 184 dos 304 achados —, a linha usa a âncora da §4 e vem marcada `âncora §4, sem re-medição`: conferir a linha antes de editar.
- **Sede do caso.** Backend: `test/lib/test-*.js` (unitária, `node` puro) ou `test/integration/test-*.js`, descobertos por `npm test` (`scripts/run-all-tests.js`, contrato 0/42/FAIL). Shell: a bancada `tools/test-verbos-runtime.js`, o dublê `tools/fe-extension-api-double.js` e as suítes `tools/test-*.js` da cadeia `npm run check:front`.
- **Instrumento da revisão ≠ caso do repositório.** `harness-wizard.js`, `harness-matrices.js`, `harness-c14.js`, `probe-apply.js`, `probe-erros.js`, `probe-l18.js`, `h24-clientes.js` e `d8-api-x-write.js` vivem fora dos dois repositórios (`ls tools/` do shell não os lista). Onde a linha cita um deles, cita a **forma**; o caso permanente nasce na suíte do repositório.
- **Mutação.** Roda em cópia temporária, com a raiz passada por `process.argv[2]`; nenhum repositório medido é alterado. O item fecha quando a mutação derruba **exatamente** o caso nomeado. Rótulos `MP*`/`ML*`/`M-*` se repetem entre as ondas (`ML8a`, `ML10` existem nas duas): cada linha diz o anexo — `onda-a-mutacoes.md` para os achados `A`, `onda-b-mutacoes.md` para os `B`.
- **⚑** marca a mutação que ninguém rodou. Essas oito linhas exigem a sonda criada **antes** da correção (§5.3).
- Classes cobertas: happy (ex.: `TC-AJ-ARC-1`, `TC-AJ-WIZ-2`), guarda (ex.: `TC-AJ-WRK-3`, `TC-AJ-SVC-8`), fallback (ex.: `TC-AJ-MET-1`, `TC-AJ-RUL-3`), retrocompatibilidade (`TC-AJ-TST-1`, `TC-AJ-RUL-9`, `TC-AJ-CORE-1`, `TC-AJ-WIZ-13`, `TC-AJ-WIZ-14`) e isolamento de tenant (`TC-AJ-ERR-1`).

### 5.1 Cenários

#### 5.1.1 Worker, fila e heartbeat — mesma raiz: claim, execução e fecho na mesma root tx por tenant

| # | Classe | Achado | Sede (estado final) | Setup e ação | Esperado (discriminador) | Mutação que TEM de falhar |
|---|---|---|---|---|---|---|
| TC-AJ-WRK-1 | happy | [A2](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/worker/health.js:29, :41-42` × `srv/worker/index.js:119, :144` × `srv/worker/loop.js:196-207` | Caso novo que carrega `srv/worker/index.js` de verdade (hoje `test-worker-health.js:66/:102/:109` injetam `lastTickAt` pronto), com job de 300 s em curso | `/health` responde 200 durante o job: o heartbeat avança sem esperar o tick fechar | ML10 (onda A) — devolver o carimbo de `lastTickAt` para o `finally` do `runTick` (`index.js:119`): o caso novo falha. Hoje ML10 sobrevive a 3 suítes e ao `npm test` |
| TC-AJ-WRK-2 | guarda | [A4](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/worker/loop.js:196-204` × `srv/worker/index.js:63` × `srv/lib/job-queue.js:19-21` | Caso com a tx de produção (não `withTenant: (_t, fn) => fn(db)`); observador externo lê a linha durante `runJob`; crash simulado do executor | O observador vê `RUNNING`/`lockedBy`/`attempts+1` durante o job, e o `attempts+1` sobrevive ao crash | Devolver claim e `runJob` ao mesmo `cds.tx` (`loop.js:196-204`): o caso falha. Re-rodar a MP29 (tx de produção no lugar do dublê no TC-F3-4) sem exit 124 |
| TC-AJ-WRK-3 | guarda | [A16](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/worker/index.js:144` (runTick `:102-121`) | Disparar `runTick` com o anterior em voo | O 2º tick retorna sem abrir tx e sem claim: contador de claims por tenant = 1 | Remover a guarda de reentrância do `runTick`: o caso falha |

#### 5.1.2 Arquivo — janela, watermark e expiração

| # | Classe | Achado | Sede | Setup e ação | Esperado (discriminador) | Mutação que TEM de falhar |
|---|---|---|---|---|---|---|
| TC-AJ-ARC-1 | happy | [A1](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/connectors/archive.js:22-27` × `:183-202`, `:384-397` (âncora §4, sem re-medição) | TC-ARC-5b: a sonda da MP6 promovida a caso — schedule atravessando um dia UTC sem evento; o caso chama o **schedule**, não `rodarJanela` direto como o TC-ARC-5 | O watermark chega a 2026-07-13; hoje para em D0+DIA (2026-07-11) | Restaurar o avanço condicionado (`continue` de `archive.js:202` + `marcaOk` de `:388`): TC-ARC-5b falha |
| TC-AJ-ARC-2 | guarda | [A10](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/connectors/archive.js:273-274, :279-293, :372-398` × `srv/worker/loop.js:156-161` | TC-ARC-2b: falha plantada depois do `markArchiveStored`, reexecutando o MESMO job | A reexecução reconhece o registro `STORED` e avança o watermark; hoje vira suplemento e o watermark fica nulo | Restaurar `isSupplement = part > 1` sem reconhecer o `STORED` do próprio job (`archive.js:279-293`): TC-ARC-2b falha |
| TC-AJ-ARC-3 ⚑ | fallback | [A11](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/connectors/archive.js:98-99, :295-296`; `srv/lib/tenant-plan.js:26-27`; `srv/lib/platform-reader.js:190-193` (âncora §4, sem re-medição) | Caso com `listTenantSettings` lançando, no leitor novo do job ARCHIVE | O job não grava `expiresAt` derivado do default do tier: falha o job ou usa o valor conhecido; hoje grava 365 com FREE 90, em silêncio | ⚑ Voltar a chamar `clampSetting` com `raw` indefinido no caminho do `catch` (`archive.js:95-101` → `:296`): o caso falha. A sonda não existe (§5.3) |

#### 5.1.3 Porta push, plataforma e instantes

| # | Classe | Achado | Sede | Setup e ação | Esperado (discriminador) | Mutação que TEM de falhar |
|---|---|---|---|---|---|---|
| TC-AJ-PSH-1 | happy | [A8](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/service.js:1345-1346` × `:1347-1354`; `srv/connectors/push.js:157, :180`; `srv/worker/index.js:183` | N POSTs na porta push e N jobs ARCHIVE, com dublê que registra `create`/`close` do platform-reader | 1 cliente `hdb` por processo, não N, e `close()` chamado | Voltar a chamar `createPlatformReader` dentro do handler por requisição e por job: o caso falha |
| TC-AJ-PSH-2 | guarda | [A13](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) + [A20](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/connectors/push.js:235-236` × `:184, :232-238` (âncora §4) e `srv/server.js:22` (estado final) | Caso em `test/lib/test-push-port.js` que injeta tx cujo commit rejeita depois do callback; a porta monta em `srv/server.js:22` | Resposta 5xx para o broker reentregar, nunca 202 | MP32 — fazer o commit da tx do dublê falhar depois do callback: o caso falha. Hoje MP32 sai exit 0 com TC-S4P-1, -2 e -8 recebendo 202 |
| TC-AJ-PSH-3 | guarda | [A14](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/connectors/normalize.js:639, :755, :961` × `push.js:129-141`; `classifier.js:724-729`; `watchdog.js:159-163`; `retention.js:199-200`; `archive.js:183-188` (âncora §4) | TC-WDG-4c e TC-AGG-SONDA-H10: fonte cujos eventos chegam sem instante | A fonte não é declarada muda (`sweep.silent = 0`) e o grupo não agrega na janela de 1970 | Restaurar `new Date(0)` como instante silencioso nos três produtores: os dois casos falham |
| TC-AJ-PSH-4 | guarda | [A80](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/platform-reader.js:37-56` (`test/integration/test-admin-surface.js:36-54`; `test-scan-pipeline.js:645-653`) (âncora §4) | Suíte nova em `test/lib/` que constrói o platform-reader com um cliente `hdb` falso | (a) colunas voltam pelo alias em aspas e são lidas com a caixa certa; (b) o cliente fecha também no caminho de erro; (c) fail-closed tipado `platform_unavailable` na escrita | Tirar as aspas do alias de uma coluna e suprimir o `close` do caminho de erro: a suíte nova falha nas duas. Hoje nenhuma suíte acusa |
| TC-AJ-PSH-5 | guarda | [A82](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/connectors/push.js:87, :198` × `test/lib/test-push-port.js:124-128` (âncora §4) | Semear fonte push SEM `pushCredentialHash` e fazer POST no webhook | 401 tipado, nunca 500, e nenhuma reentrega enfileirada | Remover as duas guardas de `push.js` (`:87` e `:198`) juntas: o caso novo falha. Hoje essa mutação sobrevive à suíte inteira |

#### 5.1.4 Service — fontes, regras e matrizes

| # | Classe | Achado | Sede | Setup e ação | Esperado (discriminador) | Mutação que TEM de falhar |
|---|---|---|---|---|---|---|
| TC-AJ-SVC-1 | guarda | [A7](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/service.js:1001-1002` (UPDATE `:999`, INSERT `:1007`) | TC-DSL-SONDA-1/2: `UpsertSimpleRule` com árvore e condições discretas no mesmo payload | 400 no INSERT (`:1007`) e no UPDATE (`:999`) | Remover a guarda de modo do corpo da action: os dois casos falham |
| TC-AJ-SVC-2 | guarda | [A35](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/service.js:573, :600-607` × `srv/connectors/scan.js:274-275` | TC-CFE-13: PATCH de Admin com `connectorType` nulo (e com `''`) numa fonte já pinada pelo SCAN | Recusado ou descartado — o pin permanece | Remover a guarda nova (voltar a exigir só tipo preenchido, `service.js:600-607`): TC-CFE-13 falha |
| TC-AJ-SVC-3 | guarda | [A36](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/service.js:625` × `srv/service.cds:68` | TC-CFE-13s: PATCH de Admin em `Sources` com `scanWatermarkTo`/`archiveWatermarkTo`/`apiBudgetTokens`/`apiBudgetRefillAt` | Recusado ou descartado pelo before UPDATE (`:625` não sai mais com `continue` fora da cadência) | Remover o descarte/recusa dos campos de estado: TC-CFE-13s falha. Hoje as três colunas são gravadas |
| TC-AJ-SVC-4 | guarda | [A40](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/service.js:1301-1327` (`:1310-1311`, `:1312-1314`, `:1316-1322`) × `srv/service.cds:302` | Casos de `replayArchive`: janela sobrepondo objetos existentes, janela sem objeto que a cubra, N objetos; mais caso de autorização amarrando `TenantAdmin` ao declarado no `.cds` | Sobreposição reconhecida, recusa na janela descoberta, N jobs ARCHIVE, e papel exigido = declarado | Inverter o predicado de sobreposição (`:1310-1311`) e trocar `TenantAdmin` por `Admin` na porta: os casos novos falham |
| TC-AJ-SVC-5 ⚑ | happy | [A62](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/service.js:719-720` × `:744` × `:775` | READ de matrizes com `$select=description` e `Accept-Language` de locale traduzido, SEM pedir `name` | `description` volta traduzida; o irmão com `name` no `$select` continua passando | ⚑ Remover `name` do complemento do before READ: o caso falha devolvendo o texto na língua do banco. A sonda não existe (§5.3) |
| TC-AJ-SVC-6 ⚑ | guarda | [A74](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/rule-definition.js:128-131` × `srv/service.js:868-876` (`:872`) e `:1669-1672` | `copyRule` de uma regra cuja definição tem `IN_LIST` ilegível; irmão com definição válida | Recusa tipada na própria action, nenhuma `RuleVersion` v1 gravada; o irmão continua publicando v1 | ⚑ ML6 (onda A) — remover o compile do `copyRule`: o caso falha com a v1 gravada. ML6 nunca foi executável por falta de caso-sonda (§5.3) |
| TC-AJ-SVC-7 | fallback | [A76](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/service.js:1361-1362, :1386` (irmão latente `:1438`) × `srv/lib/tenant-plan.js:141` | Admin com tenant de plano fora do catálogo chamando `listTenantParameters`; par que cria 2 fontes e agenda cadência abaixo de 60 min | A listagem devolve o que `limitsFor` diz (`maxSources` ausente/nulo, `minScanMinutes` 0) e a guarda concorda com o listado | Repor o `plan ?? 'FREE'` na normalização da listagem: o caso falha pela divergência entre listado e aplicado |
| TC-AJ-SVC-8 ⚑ | guarda | [A118](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/service.js:2223-2231` (`:2229-2230`) | `setMatrixActive(active: true)` por um usuário, repetido por OUTRO usuário; depois transição real `true→false` | `activeChangedBy`/`activeChangedAt` continuam os do primeiro; a transição real atualiza os dois | ⚑ Remover a comparação com o estado atual (regravar sempre): o caso falha ao ver o segundo usuário como autor. A sonda não existe (§5.3) |
| TC-AJ-SVC-9 | guarda | [A145](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/service.js:2749-2751, :2790-2792` | Erro NÃO tipado (ex.: `TypeError`) dentro de `listSourceCandidates` e de `checkSourceDestination`; par com erro tipado | O não tipado é relançado como defeito, não convertido em resposta tipada; o tipado continua rejeitando | ML8a/ML8b (onda A) — voltar ao `catch (e) { return req.reject(e) }`: os casos de erro não tipado falham. Hoje as duas mutações sobrevivem a 67 casos |
| TC-AJ-SVC-10 | guarda | [A120](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/ai-service.cds:68, :122, :136, :196, :223, :224` (âncora §4) | Validação estática: toda action/function de `srv/ai-service.cds` com `@requires` na própria declaração (6 de 6), somada ao caso de authz que afirma 403 sem `AI.Read` em cada uma | 6 de 6 com `@requires` explícito; 403 nas 6 | Apagar o `@requires` de `rename`: a validação estática cai de 6 para 5 e reprova. Em runtime a herança mantém o efeito — o discriminador desta linha é estático por natureza, e o caso de authz cobre o efeito |

#### 5.1.5 Classificador e agregação

| # | Classe | Achado | Sede | Setup e ação | Esperado (discriminador) | Mutação que TEM de falhar |
|---|---|---|---|---|---|---|
| TC-AJ-CLS-1 ⚑ | guarda | [A67](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/classifier.js:856, :931-934` × `:721, :728, :753, :765, :820` (âncora §4) | Classificação com matriz `firstMatchWins` e duas regras na ordem [agregação material abaixo do limiar, regra simples que dispararia] | ZERO achado da 2ª regra para o evento que a 1ª consumiu como material | ⚑ Devolver `continue` no lugar da marcação de match em qualquer um dos cinco ramos: o caso falha com o achado indevido. A sonda não existe (§5.3) |
| TC-AJ-CLS-2 ⚑ | fallback | [A75](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/classifier.js:791` × `:781-782, :253-254, :822-826` (âncora §4) | Caso unitário que semeia `AggregateStates.distinctJson` com conteúdo ilegível e apresenta um valor novo | (a) `warn` emitido; (b) `count` igual ao tamanho do conjunto resultante, nunca `count` anterior + 1 | ⚑ ML4 (onda A) — voltar o `catch` ao reinício mudo com `count: vistoCount + 1`: o caso falha nas duas asserções. ML4 nunca rodou (§5.3) |
| TC-AJ-CLS-3 | guarda | [A58](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/ai/context-builder-scoped.js:74-75, :413-416` (`:425`, `:471`) (âncora §4) | Chamar `filtrosDoSpec`/`dimensoesDoSpec` DIRETO (sem passar pelo planner) com `field: 'constructor'` e `groupBy: ['toString']` | Nota `filter_field_not_allowed` / `dimension_not_aggregable` e zero cláusula CQN gerada | Trocar a checagem por `Object.hasOwn(view.dimensions, campo)` de volta pelo truthiness atual: o caso reprova acusando a cláusula gerada a partir da chave herdada |

#### 5.1.6 Retenção

| # | Classe | Achado | Sede | Setup e ação | Esperado (discriminador) | Mutação que TEM de falhar |
|---|---|---|---|---|---|---|
| TC-AJ-RET-1 ⚑ | happy | [A63](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/retention.js:26-28, :93-94` × `:114-119, :179-183` (âncora §4) | Semear `Finding` com `detectedAt` fora da janela e `AiTrace` com `createdAt` dentro dela apontando para esse achado; rodar o expurgo | Zero trace órfão ao fim (nenhum `AiTrace` com `finding_ID` inexistente) | ⚑ Remover o anti-join de `Findings` da entrada de `AiTraces`: o caso reprova acusando o trace sobrevivente. Hoje não há caso e o defeito passa (§5.3) |
| TC-AJ-RET-2 | guarda | [A68](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/retention.js:261`; `srv/lib/classifier.js:984-989` × `:614-621, :1006` (âncora §4) | Semear `AggregateStates`/`AggregateContributions` com `lastEventAt` além do corte num tenant SEM matriz ativa; rodar `classifyPending` | Estado e contribuições apagados, e `stats.deferred` continua `true` | Devolver o `return stats` do ramo deferido para antes do fecho: o caso reprova acusando as linhas sobreviventes |

#### 5.1.7 Extração

| # | Classe | Achado | Sede | Setup e ação | Esperado (discriminador) | Mutação que TEM de falhar |
|---|---|---|---|---|---|---|
| TC-AJ-EXT-1 | guarda | [A37](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/extract/exporter.js:700-704` (âncora §4) | TC-E5 estendido (forma da sonda MP48): extração fechada `COMPLETED` antes de o `catch` rodar | Não volta a `RUNNING`/`FAILED` | Remover o estado do WHERE de `exporter.js:700-704` (voltar a `where { ID }`): o caso falha |

#### 5.1.8 Copiloto e ai-service

| # | Classe | Achado | Sede | Setup e ação | Esperado (discriminador) | Mutação que TEM de falhar |
|---|---|---|---|---|---|---|
| TC-AJ-IA-1 | guarda | [A6](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/ai-service.cds:99-102, :214` × `srv/ai-service.js:1061-1066` | TC-MAN-6 estendido (forma da sonda MP2): continuar conversa cujo `system_ID` foi anulado | O turno é recusado ou mantém o teto congelado; hoje é aceito com `plan.scope={}` | Remover a guarda nova (voltar a derivar o teto do `escopoNormalizado` das FKs, sem tratar FK nula): a sonda falha |
| TC-AJ-IA-2 | guarda | [A18](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `test/lib/test-ia-conversa.js:249-257, :306, :453-465` × `srv/ai-service.js:1535-1536` | Dublê estrito: CQN sobre entidade fora do CSN e sobre coluna inexistente; `rename`/`delete` de conversa exercitados com ele | Os dois lançam; hoje entidade errada vira "não encontrado" e coluna errada vira `undefined` que segue adiante | Trocar o nome da entidade no CQN de `renameConversation`/`deleteConversation` (`ai-service.js:1535-1536`) por um inexistente: a suíte falha. Hoje sai verde |
| TC-AJ-IA-3 | happy | [A30](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `docs/api/requests/ia.http:189-193` × `srv/ai-service.js:1671` | Excluir a conversa e ler `AiMessages` e `AiTraces` direto no banco, fora do filtro do serviço; mais a request 17 reescrita dizendo que o GET não distingue órfã | Zero linha remanescente por `conversation_ID` | Remover o DELETE de `AiMessages`/`AiTraces` do `deleteConversation` (`ai-service.js:1671`): o caso novo falha. Hoje a request 17 continua verde |
| TC-AJ-IA-4 | guarda | [A31](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `docs/api/requests/ia.http:60, :73, :87, :102, :143, :220` × `srv/ai-service.js:1024-1025` | `clientTurnId` já usado por outro dono; verificação estática de que o doc 07 §3.7 lista o código e o §3.5 não o contradiz; coleção sem literais repetidos entre execuções | 409 `ai_client_turn_id_in_use` | Trocar o reject de `ai-service.js:1024-1025` por "segue como turno novo" (a frase do 07 §3.5): o caso falha |
| TC-AJ-IA-5 | happy | [A39](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `test/lib/test-ia-copiloto.js:238-251` (TC-IAC-7), `:364-376` (TC-IAC-21) (âncora §4) | Executar os dois caminhos: colisão UNIQUE do `explainFinding` forçando releitura (chamadas concorrentes, não sequenciais) e erro do provedor com `usage` no corpo | Releitura executada; `metering.record` do uso que vem no erro | MP25 (catch do orchestration inalcançável) e MP26 (releitor inalcançável): os casos novos falham. Hoje TC-IAC-21 e TC-IAC-7 ficam verdes provando só por texto do fonte |
| TC-AJ-IA-6 | guarda | [A79](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/ai-service.js:1079, :1185, :1365` | Apagar a conversa de origem entre a tx de estado e a tx2 (gancho/dublê no ponto de geração) | A bifurcada nasce com `branchOf_ID` NULO e `branchContext` preservado, nunca com o id morto | Remover a re-conferência da origem dentro da tx2: o caso reprova com a bifurcada apontando para conversa inexistente |
| TC-AJ-IA-7 | fallback | [A135](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/ai/context-builder-scoped.js:1407, :1416` (fronteira `:33-35`) | Forçar o fallback de análise | `analysisFallback` presente no plano gravado (`AiTraces.plan`) e no `ChatResult.plan` | Espalhar `context.analysis` sem o marcador (o que o handler faz hoje): o caso falha. Hoje a ausência do marcador é invisível para a suíte |

#### 5.1.9 Contrato de erro e i18n

| # | Classe | Achado | Sede | Setup e ação | Esperado (discriminador) | Mutação que TEM de falhar |
|---|---|---|---|---|---|---|
| TC-AJ-ERR-1 | isolamento | [A5](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/errors.js:163`; `_i18n/messages*.properties:88` | Renderizar `ai_conversation_forbidden` nos dois locales, pareado com caso de runtime em que Admin lê conversa alheia | A frase não promete leitura por Admin/TenantAdmin; Admin recebe 403 | Reintroduzir a frase "Administrators read every conversation…" em `messages*.properties`: o caso falha |
| TC-AJ-ERR-2 | guarda | [A9](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/errors.js:783-788` (literais em pt `:785-786`) | Renderizar `entity_duplicate_key` nos dois locales | Frase inteiramente no idioma pedido — em `en`, zero ocorrência de "um registro em" e de "repetido" | Reintroduzir os literais em pt em `errors.js:785-786`: o caso falha. Hoje passa porque `grep 'um registro em' test/` é vazio |

#### 5.1.10 Crédito e metering

| # | Classe | Achado | Sede | Setup e ação | Esperado (discriminador) | Mutação que TEM de falhar |
|---|---|---|---|---|---|---|
| TC-AJ-MET-1 | fallback | [A45](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/credit.js:185-187` × `srv/lib/tenant-plan.js:38-41, :112-121` × `docs/api/06_Credito_e_Consumo.md:75` (âncora §4) | `statement()` com `limitsFor` devolvendo `conhecido: false` (plataforma fora, tenant sem linha) e com plano fora do catálogo | A resposta não sai em modo QUOTA: sai indisponível / `balance` nulo, conforme o doc 06:75 | Restaurar a condição `!conhecido` ou `plan === 'FREE'` em `credit.js:185`: o caso falha |
| TC-AJ-MET-2 | guarda | [A55](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/ai/metering.js:18-20` × `:135` (âncora §4) | Caso em `test/lib` chamando `checkBudget` para tenant STANDARD com dublê de `clampSetting`; par que injeta `TIER_DEFAULT` distinto para `AI_MONTHLY_TOKEN_CAP` | O 3º argumento recebido é o plano resolvido (`'STANDARD'`), nunca o literal `'FREE'`; o teto é o do tier certo | Devolver o literal `'FREE'` ao 3º argumento de `clampSetting` em `metering.js:135`: o caso reprova. Hoje ele não existe e a suíte fica verde com o literal |

#### 5.1.11 Plataforma e provisionamento

| # | Classe | Achado | Sede | Setup e ação | Esperado (discriminador) | Mutação que TEM de falhar |
|---|---|---|---|---|---|---|
| TC-AJ-PLT-1 | guarda | [A12](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `mtx/sidecar/lib/lifecycle.js:69-75, :139-142` × `:88-90` (âncora §4) | Subscribe em que `upsertOnSubscribe` falha | A assinatura falha (ou reconcilia a linha numa 2ª porta); o tenant não fica ACTIVE na plataforma sem linha em `Tenants` | Reenvolver `upsertOnSubscribe` no `catch` que só faz `logger.warn` (`lifecycle.js:74`): o caso falha |
| TC-AJ-PLT-2 ⚑ | happy | [A73](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `mtx/sidecar/lib/platform.js:90-92, :183-184`; `lifecycle.js:51-53` × `platform.js:114, :186-191` (âncora §4) | Caso em `test/lib/test-sidecar-lifecycle.js` rodando `setPlan` FREE→STANDARD→FREE→STANDARD | TRÊS linhas `plan-changed` no `ProvisioningLog`, com os pares from/to corretos em cada uma | ⚑ Repor a dedupe cega por (tenant, passo, OK) para o passo `plan-changed`: o caso reprova contando uma linha só. A sonda não existe (§5.3) |

#### 5.1.12 Ambiente e instrumento de medida

| # | Classe | Achado | Sede | Setup e ação | Esperado (discriminador) | Mutação que TEM de falhar |
|---|---|---|---|---|---|---|
| TC-AJ-ENV-1 | fallback | [A116](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/lib/retention.js:60` e `srv/worker/index.js:29` | Definir `RETENTION_BATCH_SIZE='12e5'`, depois `'1.5'`, depois `'0x10'`; idem para a env lida no worker | Vale o default declarado e o valor passado a `.limit()` é inteiro | Restaurar o `num` com `Number()` em `srv/lib/retention.js:60`: o caso falha com 1200000 / 1.5 / 16 |
| TC-AJ-TST-1 | retrocompat | [A147](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `test/integration/test-aggregate-flow.js:37` × `:503` (TC-EXA-3) × `:570` (TC-EXA-2b) (âncora §4) | Rodar a forma da M-EXA-2 (MP38) e conferir que o caso que falha é exatamente o nomeado no mapa do cabeçalho | Exit 1 com FAIL só em TC-EXA-2b e TC-EXA-3 verde | Aplicar M-EXA-2: se o cabeçalho continuar dizendo TC-EXA-3, a conferência reprova |

#### 5.1.13 Shell — ctx-onboarding (assistente)

| # | Classe | Achado | Sede | Setup e ação | Esperado (discriminador) | Mutação que TEM de falhar |
|---|---|---|---|---|---|---|
| TC-AJ-WIZ-1 | fallback | [B2](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `Wizard.controller.js:1258-1261, :27, :1204` × `:1325-1337`; `service/Api.js:219-223` | Forma do W4: `Api.count` rejeita 503 com `_scanClosedAt = agora−61 s` | `resultText` não afirma 0 e 0: texto de contagem desconhecida e `ApiError.handle` ≥ 1 | Voltar `Number.isFinite(Number(n)) ? Number(n) : 0` em `service/Api.js:222` e o 0 do `initialState` em `_finishRun`: o caso falha |
| TC-AJ-WIZ-2 | happy | [B3](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `i18n.properties:96, :204, :80, :173, :164, :82` × `Wizard.controller.js:769-783, :865-888` | Forma do W2: candidata `alreadyConnected` com `scanEveryMinutes` 30 | `busyText` ≠ `busy.creatingSource`, faixa ≠ `step1.created`, painel ≠ `run.promise`, e a nota de cadência reflete os 30 min da fonte adotada | Remover a condição de retomada e voltar os textos únicos (i18n `:96, :204, :80, :173, :164, :82`): o caso falha |
| TC-AJ-WIZ-3 | retrocompat | [B4](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `Wizard.controller.js:1144-1147, :1167`; `i18n.properties:155` | Conferência estática: o texto de ajuda e o comentário não afirmam faixa fixa contra o piso `max(10, minScanMinutes do plano)`; o caso existente de recusa tipada (400 `cadence_below_floor`) segue verde | Nenhuma afirmação de piso fixo no controller nem no i18n; a recusa tipada continua passando por `ApiError.handle` | **Sem mutação.** A distribuição não especificou discriminador e o ajuste é de prosa: nenhuma mutação de código o derruba. Fechar por `grep` e pelo caso de recusa já existente |
| TC-AJ-WIZ-4 | guarda | [B8](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `Wizard.controller.js:93-96` × `:628` × `:769`; `model/models.js:33`; `apps/shared/user-scopes.js:81-87` | Forma do W3: `UserScopes.load()` rejeitando, e um caso com resposta pendente | `_continueFromSource` não chama `Api.create` sem `checkSourceDestination` ≥ 1 ou confirmação explícita; o estado distingue "não sei" de "não é Admin" | Restaurar o `_cache` no `catch` de `apps/shared/user-scopes.js:81-86` e o `/isAdmin` falso sem terceiro estado (`models.js:33`): o caso falha. O controle ML20 já provou que o instrumento discrimina |
| TC-AJ-WIZ-5 | guarda | [B10](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `Wizard.controller.js:1012-1027` × `:1195` × `:286`; `view/Wizard.view.xml:602, :693-695` | Retomada com `/matrix.active=true` | O passo 5 não exibe o aviso pré-ativação nem o botão "Ativar monitoramento"; existindo o botão, o clique não reenvia `setMatrixActive` nem chama `_startPolling` sobre o SCAN anterior | Voltar `/activated` a não herdar o estado da matriz na retomada (escritores `:941`/`:1195` intocados): o caso falha |
| TC-AJ-WIZ-6 | fallback | [B24](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `Wizard.controller.js:1289-1291, :1364-1367` × `:871-887`; `i18n.properties:173, :181` | Retomada com fonte adotada, SCAN antigo COMPLETED e contagens históricas | O painel não anuncia a varredura da ativação: a leitura filtra por janela (`createdAt ≥ _pollStartedAt`) e a frase "agendada no instante em que a fonte foi criada" não aparece | Remover o filtro de janela do `GET JobRuns?$top=1` (voltar a `:1289-1291` sem tempo) e o i18n `:173` incondicional: o caso falha |
| TC-AJ-WIZ-7 | guarda | [B28](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `Wizard.controller.js:438-441, :448-452` × `:459`; `view/Wizard.view.xml:80` | Forma do W1: escolher o sistema A, avançar, voltar e escolher B | `_ensureSystem` usa B, ou recusa dizendo que ignorou — nunca devolve A em silêncio | Restaurar `if (d.system) return Promise.resolve(d.system);` em `:459` sem comparar com o selecionado: o caso falha |
| TC-AJ-WIZ-8 | guarda | [B29](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `Wizard.controller.js:1395` × `:1325-1336, :1422-1429`; `view/Wizard.view.xml:606` | Forma do W5: COMPLETED, Events 7, Findings 0 | Enquanto `terminou=false`, o passo de eventos não fica `{state: Success, icon: accept}` | Voltar o `state` incondicional da linha "Eventos analisados": o caso falha |
| TC-AJ-WIZ-9 | guarda | [B76](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `Wizard.controller.js:792-795` | Restauração do conteúdo instalado correndo com o passo 2 aberto | Discriminador **a definir na execução**: a distribuição não o especificou. A forma indicada é o caso da bancada que afirme o passo 2 sem interação enquanto a restauração corre | **Nenhuma mutação rodou.** O item só fecha com o par caso+mutação escrito na execução, ou com o registro de que não há discriminador possível |
| TC-AJ-WIZ-10 | happy | [B77](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `Wizard.controller.js:565` (via `:422`) × `:317-320, :814-816` | Adotar a fonte existente no passo 0, avançar, voltar e Continuar de novo | `/selectedCandidate` preservado, rótulo do passo 1 coerente com a fonte adotada, passo 2 abrindo com matriz | Restaurar o `m.setProperty("/selectedCandidate", null)` incondicional em `Wizard.controller.js:565`: o caso falha |
| TC-AJ-WIZ-11 | guarda | [B78](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `Wizard.controller.js:1230-1237` × `:1210, :1316` × `:1254-1263` | Concluir um ciclo e clicar "Verificar agora" (`onPollNow`) com um SCAN em curso | O run não fecha imediatamente e as contagens exibidas são as do ciclo novo | Remover o zeramento de `_scanClosedAt` de `onPollNow`: o caso falha — é o estado de hoje |
| TC-AJ-WIZ-12 | guarda | [B153](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `Wizard.controller.js:1070`; `view/fragments/AddTargetDialog.fragment.xml:26, :34-46`; `MatrixObjectPage.controller.js:978-982` | Confirmar o diálogo de destinatário com endereço em branco; gêmeo com endereço preenchido | `fieldError` em `inpTargetAddress` com `msgAddressRequired`, diálogo aberto, nenhuma chamada ao backend; o gêmeo confirma o caminho feliz | ML11 (onda B) — remover `!sAddress` da guarda de `Wizard.controller.js:1070`: o caso falha. Hoje ML11 sobrevive |
| TC-AJ-WIZ-13 | retrocompat | [B9](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `Wizard.controller.js:930-944` (× `:968`) — entregue por `PROMPT_CTX_PACKS_AUDITLOG_POR_AREA` ETAPA 7 | TC-ONB-1 (troca de pack descarta a matriz do pack antigo) com o controle TC-ONB-2, já entregues | Os dois casos seguem verdes | Remover o descarte de `/matrix` em `onPackSelect`: TC-ONB-1 falha — verificado pela entrega concorrente |
| TC-AJ-WIZ-14 | retrocompat | [B15](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | Registries de dívida em `docs/debt/` (CONSOLIDADA `:334-342`, PENDENTES `:38`) — entregue por `PROMPT_CTX_PACKS_AUDITLOG_POR_AREA` ETAPA 11 | Conferência estática: `grep -nxF` do conteúdo congelado nos dois registries | NAO-ENCONTRADA nos dois; a DT segue registrada como PARCIAL | **Sem mutação de código:** a sede é registro de dívida. O discriminador é o `grep` acima |

#### 5.1.14 Shell — ctx-matrices

| # | Classe | Achado | Sede | Setup e ação | Esperado (discriminador) | Mutação que TEM de falhar |
|---|---|---|---|---|---|---|
| TC-AJ-MTX-1 | fallback | [B1](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js:102-104` × `:231-234` e 12 chamadores (âncora §4) | Forma do M2: `Backend.one` (cabeçalho) rejeita 503 depois de `publishMatrix` OK e `Backend.list` resolve; forma do M1 em `onToggleActive` | A falha chega a `fail()`/aviso, a versão anterior não sai como "em vigor", e nenhum toast `msgActivated` com `matrix.active` desatualizado | Restaurar `_loadMatrix().catch(function () { /* o erro real já apareceu */ })` em `MatrixObjectPage.controller.js:103`: o caso falha |
| TC-AJ-MTX-2 | guarda | [B5](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/service.js:2001-2003, :2028-2041` (backend, +7) × `ctx-matrices` `Lifecycle.js:65-69`; `i18n.properties:65, :199` | Ligar/desligar `MatrixRules.enabled` e `MatrixSources.active` numa matriz PUBLICADA | O backend não flipa para draft por mudança de liveness e o cabeçalho não acende `contentDraftExplain` | Voltar `flipToDraft` sem filtro de campo em `srv/service.js:2001-2003/:2028-2041` e `Lifecycle.js:65-69` incondicional: o caso falha |
| TC-AJ-MTX-3 | fallback | [B23](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `MatrixObjectPage.controller.js:507-521, :848-853` (× `:333, :734-755`) (âncora §4) | `create` OK com `_loadBindings`/`_loadScopes` rejeitando | A rejeição chega a `fail()` (aviso na tela) e nenhuma promessa termina sem tratador | Remover o `.catch(function (err) { that.fail(err); })` antes do `.finally` em `:507-521` e `:848-853`: o caso falha |
| TC-AJ-MTX-4 | happy | [B27](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `srv/service.js:1685` (`MATRIX_DRAFT_FIELDS`) × `i18n.properties:154, :59`; controller `:96-98` | Salvar apenas `digestEveryMinutes` numa matriz PUBLICADA; par salvando `name`/`description`/`firstMatchWins` | O toast não afirma "no rascunho" e a tarja de rascunho não acende; o par mantém o toast de rascunho | Voltar o `msgSaved` único em todos os caminhos de salvar: o caso falha |
| TC-AJ-MTX-5 | happy | [B30](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `MatrixObjectPage.controller.js:671-679` × `:697-709` (âncora §4) | Forma do M3: bindings `[A0, B0, C0]`, `'/1'`, `_move(-1)` | Ordem final B, A, C | Voltar o `_move` que grava só o par (B `{sortOrder:0}`, A `{sortOrder:1}`) sem renumerar os empatados: o caso falha |
| TC-AJ-MTX-6 | fallback | [B39](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `view/MatrixList.view.xml:101-106`; `view/fragments/LinkRulesDialog.fragment.xml:18`; `LinkSourcesDialog.fragment.xml:12` × `controller/MatrixList.controller.js:80-97` (âncora §4) | `MatrixList` e os dois diálogos com filtro/busca que esvazia a lista; par com a coleção vazia sem filtro | `noDataText` de "nada corresponde ao filtro"; o de ausência total só sem filtro | Voltar o `noDataText` único (i18n `:99`/`:233` incondicionais): o caso falha |
| TC-AJ-MTX-7 | guarda | [B81](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `MatrixObjectPage.controller.js:57-61` × `:367-387` (`:378`), `:681-696` (âncora §4) | Entrar na matriz A, digitar termo no `sfBindings`, navegar para a matriz B | Campo vazio, lista completa de vínculos e contagem sem filtro | Remover o zeramento do `SearchField` em `_onRouteMatched`: o caso falha |
| TC-AJ-MTX-8 | guarda | [B82](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `MatrixObjectPage.controller.js:57-78` × `:143-196` (`:188`), `:269-296` (âncora §4) | Rota para a matriz B com `_loadAll` rejeitando | A tela não exibe dados da matriz A (volta à lista, como `RuleObjectPage`) e nenhum PATCH sai com a chave de B usando o `_original` de A | Voltar o `catch` de `_loadAll` a só `fail(err)`, mantendo `_matrixId` já trocado: o caso falha |
| TC-AJ-MTX-9 | guarda | [B94](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `view/MatrixObjectPage.view.xml:406` × `controller/MatrixObjectPage.controller.js:532-534, :602-604`; `view/fragments/EditBindingDialog.fragment.xml:16, :59` (âncora §4) | Bancada com `canAdmin=false`: `onBindingPress` | O diálogo abre em leitura (sem Salvar) ou não abre, e nenhum PATCH em `MatrixRules` é emitido | Remover a checagem de `canAdmin` do `onBindingPress`/`_openBindingDialog` (`:532-534`): o caso falha |

#### 5.1.15 Shell — ctx-rules

| # | Classe | Achado | Sede | Setup e ação | Esperado (discriminador) | Mutação que TEM de falhar |
|---|---|---|---|---|---|---|
| TC-AJ-RUL-1 | fallback | [B6](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `RuleObjectPage.controller.js:237-240` × `:269, :306, :383, :427-428, :449-450` (âncora §4) | Forma da `probe-apply.js` com `RuleVersions {ok:false}` | O efeito sai `versionsUnknown`/"não sei", nunca `effectEvaluating`/`Success`; o resumo do cabeçalho (`:106-108`) e o `ObjectStatus` (`:434-437`) refletem o desconhecimento | Voltar `iLastPublishedAt = 0` no ramo desconhecido (e `_applyEvaluationSummary` ignorando `versionsUnknown`): o caso falha |
| TC-AJ-RUL-2 | fallback | [B19](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `ctx-rules/model/backend.js:91-108, :121-126, :143, :172`; `ctx-onboarding/service/Api.js:139-143`; `apps/shared/base-controller-core.js:430-434` | Cenários "rede caiu" e "502 com corpo HTML" no ctx-rules | A caixa mostra texto do bundle (`errNetwork`/`errGenericText`) com o técnico em `details`; nada de `<html>…502 Bad Gateway` no corpo | Remover o embrulho de rede em `ctx-rules/model/backend.js` (voltar `fetch().then(check)` sem ramo de rejeição em `:97, :122, :143, :172`): o caso falha |
| TC-AJ-RUL-3 | fallback | [B40](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `ctx-rules/webapp/model/backend.js:226-241` × `:62-66, :69-70`; `apps/shared/odata-paging.js:120` (âncora §4) | 200 com corpo `text/html` em rota de dados | `soft()` devolve `{ok:false}` ("não sei"), nunca `{ok:true, rows:[]}` | Voltar a leitura `(oJson.value) || []` sem conferir content-type/parse (`odata-paging.js:120` + `backend.js:62-70`): o caso falha |
| TC-AJ-RUL-4 | fallback | [B41](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `ctx-rules/webapp/model/backend.js:52-54` × `:72`; `controller/BaseController.js:32-33`; `apps/shared/api-error.js:134-135` (âncora §4) | 500 sem corpo | A caixa mostra `errGenericText` e o "HTTP 500" só aparece em `details` | Voltar `normalizeError(..., 'HTTP ' + oResponse.status)` gravando em `err.message` (`backend.js:72`): o caso falha |
| TC-AJ-RUL-5 | guarda | [B48](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `RuleObjectPage.controller.js:683-686` × `:672-690, :288` (âncora §4) | PATCH de limpeza FALHANDO | O `catch` não chama `_load` (as edições em curso permanecem) e o `onConflict` não dispara um segundo `_load` no mesmo erro | Voltar `if (bClearConnector) { that._load(); }` incondicional no `catch` (`:687`): o caso falha |
| TC-AJ-RUL-6 | fallback | [B66](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `RuleObjectPage.controller.js:532` × `:338-340, :330-331` (âncora §4) | `RuleVersions.definition` não-JSON | A tarja mostra o estado "não sei" de `:340`, não "sem alterações" | Restaurar `try { JSON.parse(...) } catch (e) { return false; }` em `:532`: o caso falha |
| TC-AJ-RUL-7 | guarda | [B79](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `RuleObjectPage.controller.js:207-209` × `:55, :225-230` (âncora §4) | Abrir a regra A com `connectorType` fora do catálogo e navegar por padrão de rota para a regra B | O Select de fonte não contém o item avulso de A | Remover a limpeza do item avulso no `attachPatternMatched` (voltar a montar só no `onInit`): o caso falha |
| TC-AJ-RUL-8 | guarda | [B83](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `RulesList.controller.js:423-445` (`:428`, `:438`) × `:354-385, :448-450` (âncora §4) | Abrir o diálogo, fechar e reabrir antes de `listSystemTypes` resolver; resolver as duas | Cada tipo de conector aparece exatamente uma vez no Select | Voltar a gravação da flag para depois do resolve (`:438`): o caso falha |
| TC-AJ-RUL-9 | retrocompat | [B86](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/test-verbos-runtime.js:7435-7438, :7473-7479` × `RuleObjectPage.controller.js:199-220, :292` | TC-RUL-AFN-3/4 remontados com o Proxy estrito dos demais `montar*` e `byId` devolvendo o dublê do Select | O ramo `forceSelection` de `:202-220` é executado e asseverado | M-B-2 (onda B) — reduzir o ramo `forceSelection` de `:203-220` a `setSelectedKey`: TC-RUL-AFN-1..4 falham. Hoje continuam OK |
| TC-AJ-RUL-10 | guarda | [B125](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `RuleObjectPage.controller.js:226` → `:242-244, :673, :785` × `Backend.js:53-64`; `ctx-onboarding/service/Api.js:258-261` | `ruleId = 'x)/../RuleMatrices(<uuid>'` e `'a#b'` em GET, PATCH, DELETE e `$filter` | O verbo recusa antes de montar a URL (ou codifica) e o `pathname` observado continua em `Rules(...)`, nunca `RuleMatrices(...)` | Remover a validação/codificação do `ruleId`: o caso falha reproduzindo o `pathname` `RuleMatrices(<uuid>)` que a sonda da revisão observou |

#### 5.1.16 Shell — ctx-sources

| # | Classe | Achado | Sede | Setup e ação | Esperado (discriminador) | Mutação que TEM de falhar |
|---|---|---|---|---|---|---|
| TC-AJ-SRC-1 | fallback | [B42](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `apps/ctx-sources/webapp/ext/lib/write.js:33-35` × `:84-86, :66` (âncora §4) | PATCH 502 com corpo HTML | A caixa mostra texto do bundle e "502 Bad Gateway" só em `details` | Voltar `oPayload.message || (oRes.status + ' ' + oRes.statusText)` como texto da caixa (`write.js:86`): o caso falha |
| TC-AJ-SRC-2 | fallback | [B115](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `ctx-sources/ext/lib/write.js:65-146` (`readBody :72-77`) × `ctx-onboarding/service/Api.js:76-158` (`readBody :83-88`); `SourcesListExt.js:263-269` | `write.read('Systems?...')` com 200 e content-type `text/html`; caso gêmeo para `Api.read` do ctx-onboarding | O verbo rejeita com erro de contrato, o diálogo NÃO abre com lista vazia e a mensagem chega por `ApiError.handle` | Restaurar o fallback `{_raw: texto}` do `readBody` (ou reintroduzir a segunda cópia do transporte em `ext/lib/write.js`): o caso do 200 HTML falha. Hoje passa verde nas duas vias |
| TC-AJ-SRC-3 | guarda | [B142](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/test-verbos-runtime.js:891, :491, :909-1018` × `SystemsListExt.js`/`SourcesListExt.js` | Um caso por verbo sem cobertura (5) com seleção múltipla; casos com o dublê de `MessageBox` respondendo CANCEL / `!== DELETE` / `!== OK` | `msgSelectOne` e nenhuma chamada ao backend; o verbo aborta sem efeito no lado cancelar | ML21a–e (onda B) — remover a guarda `selecionouMaisDeUm` de cada um dos cinco verbos e inverter cada guarda do lado cancelar: cada mutação derruba o seu caso. Hoje todas sobrevivem |

#### 5.1.17 Shell — ctx-runs e extração

| # | Classe | Achado | Sede | Setup e ação | Esperado (discriminador) | Mutação que TEM de falhar |
|---|---|---|---|---|---|---|
| TC-AJ-RUN-1 | fallback | [B58](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) + [B67](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) + [B85](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `apps/ctx-runs/webapp/ext/ExtractionActions.js:74-84` (catch `:80`), `:81-83` × `ctx-sources/ext/controller/SystemsListExt.js:159-168, :179-181, :165-171, :187-195`; `SourcesListExt.js:125-131` × `tools/fe-extension-api-double.js:357-361, :218-221, :231-238` (âncoras §4) | **Ordem obrigatória:** primeiro o regime novo no dublê (refresh do dublê e do modelo falhando); depois os casos que atravessam `refreshList`, `recarregar` e `repintarModelo` | Nos três chamadores de `refreshList` o erro chega ao tratador, na forma de `SystemsListExt.js:159-168` (`Promise.resolve(...).catch`), sem rejeição solta; o `getModel().refresh()` que lança por mudanças pendentes chega ao tratador; o PATCH bem-sucedido continua anunciado como sucesso com o refresh falhando | M-B-9, M-B-9a, M-B-9b e M-B-9c (onda B), uma por vez — remover o `.catch` de `recarregar`, o try/catch síncrono, o `catch` de `repintarModelo` e a gêmea de `SourcesListExt.js:128`; mais voltar `refreshList` ao catch síncrono e restaurar `catch (oIgnored)` em `ExtractionActions.js:81-83`: cada uma derruba o seu caso. Hoje as quatro sobrevivem |
| TC-AJ-RUN-2 | guarda | [B89](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/fe-extension-api-double.js:207-226` × `tools/test-verbos-runtime.js:397-406` | Dublê com `bindContext` e com `onConflict`; casos que clicam `requestExtraction` e `getDownloadUrl`, incluindo o 409 e a recusa de janela invertida | 409 tratado pelo `onConflict`; janela invertida recusada; texto do pedido validado | ML19 (remover o `onConflict` do api-error), ML25a e ML25b (remover a recusa da janela invertida e a validação do texto): as três falham. Hoje as três sobrevivem |
| TC-AJ-RUN-3 | guarda | [B138](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `apps/ctx-runs/webapp/ext/ExtractionActions.js:176, :180, :191` (âncora §4) | Confirmar o diálogo de extração com janela ausente, com janela invertida e com escolha inválida | O campo recebe `valueState Error` com a mensagem, o diálogo permanece aberto e NENHUM `MessageBox` é aberto (dublê sem chamadas) | Restaurar qualquer um dos três `MessageBox.warning` (`msgWindowRequired`, `msgWindowInverted`, `msgInvalidChoice`): o caso correspondente falha. Hoje os três passam sem caso |

#### 5.1.18 Shell — ctx-copilot

| # | Classe | Achado | Sede | Setup e ação | Esperado (discriminador) | Mutação que TEM de falhar |
|---|---|---|---|---|---|---|
| TC-AJ-COP-1 | guarda | [B11](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `Copilot.controller.js:1166-1175` → `:1217-1232` × `:729-735, :973-1001`; `view/Copilot.view.xml:96-102, :146-149` (âncora §4) | Enviar em A, trocar para B com o turno em voo, resolver `Api.chat` | Nada do turno de A (`conversationId`, título, `scopeFrozen`, mensagens) é gravado no `/chat` de B, e o Enviar seguinte vai para B | Remover a conferência da conversa em `_applyTurn` (`:1217-1232`) ou a trava de "+" e da lista durante `/chat/sending`: o caso falha |
| TC-AJ-COP-2 | fallback | [B80](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `Copilot.controller.js:980-1000, :1057-1092` (`:1090`), `:1845-1853`; `view/Copilot.view.xml:384, :763` (âncora §4) | CP19 ⑧ passa a conferir `/chat/hasTurns`; caso novo com a leitura do transcript rejeitando | Nem `chatEmpty` (view `:384`) nem as sugestões aparecem, e o campo não promete conversa vazia | ML7 (onda B) — remover a escrita de `/chat/hasTurns` em `_loadTranscript` (`:1090`): os dois casos falham. Hoje a bancada sai verde |
| TC-AJ-COP-3 | guarda | [B93](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `Copilot.controller.js:799-804` × `view/Copilot.view.xml:693-698, :707` (âncora §4) | Passo ⑤ do TC-BRC-UI-2 promovido a caso permanente: chamar `onBranch` com `/chat/sending` verdadeiro | Nenhuma chamada a `prepareBranch`, nenhuma troca de conversa, nenhum rascunho | Remover a recusa por `/chat/sending` do `onBranch` (`:799-804`): o passo ⑤ falha, exatamente como a MP26 mediu |
| TC-AJ-COP-4 | fallback | [B141](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/test-verbos-runtime.js:3844-3862` × `Copilot.controller.js:1662-1668` | Reescrever o passo ⑦ para montar com uma leitura ANTERIOR bem-sucedida (agregado não vazio em `/stats`) e só então falhar a segunda | `/stats` volta a `_emptyStats`, não ao agregado anterior | ML2 (onda B) — o `catch` de `_loadStats` (`:1662-1668`) passa a manter o agregado e só desligar o busy: o passo ⑦ falha. Hoje sobrevive verde |

#### 5.1.19 Shell — ctx-notify

| # | Classe | Achado | Sede | Setup e ação | Esperado (discriminador) | Mutação que TEM de falhar |
|---|---|---|---|---|---|---|
| TC-AJ-NTF-1 | fallback | [B120](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `apps/ctx-notify/webapp/controller/Settings.controller.js:530-532` (`:63-65`) × `apps/shared/base-controller-core.js:121-136` (âncora §4) | Chamar o tradutor antes de o bundle resolver | Devolve o TEXTO do bundle, nunca a chave; asserção explícita sobre `digestOnDone` | Reintroduzir o `_t` com `_oBundle` preenchido por promessa (devolvendo a chave até resolver): o caso falha. Hoje a suíte não olha esse caminho |

#### 5.1.20 Shell — apps/shared e bancada

| # | Classe | Achado | Sede | Setup e ação | Esperado (discriminador) | Mutação que TEM de falhar |
|---|---|---|---|---|---|---|
| TC-AJ-CORE-1 | retrocompat | [B87](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/test-verbos-runtime.js:5286-5297` × `apps/shared/base-controller-core.js:116-124` | `montarOnInit` passa a usar o `getBundle` real do core (sem cópia) e o TC-CEN-12 ④ assevera contra ele | O caso mede o core, não a cópia | MP18 (onda B) — remover o null-guard do `getBundle` do core: TC-CEN-12 falha. Hoje sobrevive com `test-nav` e `test-shell-home-link` verdes |
| TC-AJ-CORE-2 | fallback | [B88](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `tools/test-verbos-runtime.js:2891-2898` × `apps/shared/base-controller-core.js:546-561` | Dois cliques depois de uma falha de `Fragment.load`; o dublê passa a cachear como o core | O segundo clique abre o fragmento | MP19 (onda B) — o cache de `loadFragment` do core voltando a guardar a promessa rejeitada: o caso do 2º clique falha. Hoje MP19 sobrevive |
| TC-AJ-CORE-3 | happy | [B117](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `ctx-matrices/webapp/model/Lifecycle.js:29-33` × `ctx-rules/webapp/model/formatter.js:122-129` × `ctx-notify/webapp/controller/Settings.controller.js:538-542` (âncora §4) | Caso único sobre o formatador do core exercitado pelos três call sites: `'texto-ilegível'` e ISO com microssegundos | Mesma saída declarada nos três; nenhum caminho usa `toLocaleString` do navegador | Fazer um dos três voltar a devolver a entrada crua (ou voltar a chamar `toLocaleString`): o caso falha. Hoje os três divergem com a suíte verde |
| TC-AJ-CORE-4 | fallback | [B143](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `apps/shared/base-controller-core.js:546-561`; `ctx-notify/webapp/controller/Settings.controller.js:513-528` (âncora §4) | `Fragment.load` rejeita na 1ª chamada (core e `_fragment` do notify) | A promessa NÃO fica no cache, a 2ª chamada refaz o load com sucesso e o call site recebe a rejeição tratada, sem unhandled rejection | Manter a promessa rejeitada em `_fragments`/`_pFragments` (estado de hoje): o caso falha na 2ª chamada. Hoje nada mede esse caminho |
| TC-AJ-CORE-5 | guarda | [B155](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `Wizard.controller.js:276, :641, :856, :1351-1356`; `service/Api.js:148`; `Backend.js:149` | Um caso por guarda (13), nomeando a guarda e o efeito: 2ª falha de CSRF sem terceira tentativa; `confirm` do core devolvendo CANCEL aborta; alterações não salvas bloqueiam a saída; `sortOrder`/cooldown/cadência negativos recusados; desligar o digest exige confirmação; teto do template respeitado | Cada guarda observada pelo seu caso | ML8a/b, ML9, ML10, ML12a/b, ML13a/b, ML14, ML15a/b/c, ML16, ML24a/b (onda B), uma a uma na cópia: cada uma derruba o seu caso novo. Hoje todas sobrevivem, e os controles ML20/ML21f/ML23 seguem caindo |

### 5.2 Cadeia de observação

Cinco efeitos. Cada elo tem uma fonte de verdade concreta e, onde há persistência, pelo menos um elo é SQL bruto. Os nomes físicos saem de `db/schema.cds` (`mav.context`) e `db-platform/schema.cds` (`mav.context.platform`): a tabela de jobs é `Jobs` (`db/schema.cds:519`) e `JobRuns` é a projeção OData (`srv/service.cds:202`); confirmar os nomes de coluna nas linhas citadas antes de rodar.

#### 5.2.1 Ativação da matriz e autoria da vigilância (A118, B10, B24, B1, B5, B6, B27)

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Operador ativa a matriz no assistente | `POST /rules/setMatrixActive {matrix, active:true}` → 200 com a matriz | 4xx: handler da action ou papel do ctx-onboarding |
| 2 | **SQL bruto** — autoria gravada uma vez | `SELECT active, activeChangedBy, activeChangedAt FROM mav_context_RuleMatrices WHERE ID='<m>'` → o autor é quem ligou; repetir a ação com outro usuário não troca o par | Par trocado: a guarda de `srv/service.js:2223-2231` não compara com o estado atual (A118) |
| 3 | Leitura OData que a tela usa | `GET /rules/RuleMatrices(<m>)?$select=active,activeChangedBy,activeChangedAt` → o mesmo par do elo 2 | Divergência: projeção ou complemento do before READ |
| 4 | Retomada do assistente | Passo 5 sem o aviso pré-ativação e sem o botão "Ativar monitoramento" | Botão presente: `/activated` não herdou o estado da matriz (B10) |
| 5 | Cabeçalho do ctx-matrices | "em vigor" com a versão do elo 2; falha de releitura vira aviso, não toast de sucesso | Cabeçalho velho: rejeição engolida em `MatrixObjectPage.controller.js:102-104` (B1); "não sei" ausente em `RuleObjectPage.controller.js:237-240` (B6) |
| 6 | Tarja de rascunho | Salvar só `digestEveryMinutes` numa matriz publicada não acende a tarja; ligar/desligar vínculo não flipa para draft | Tarja acesa: `MATRIX_DRAFT_FIELDS` (`srv/service.js:1685`) ou `flipToDraft` (`:2001-2003`) sem filtro de campo (B27, B5) |

#### 5.2.2 Primeira varredura no assistente (B2, B3, B24, B29, B77, B78)

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Criar ou adotar a fonte | `POST` da criação → 200/201 com o id da fonte; com fonte adotada, `/selectedCandidate` preservado ao voltar e Continuar (B77) | Candidata perdida: `Wizard.controller.js:565` zera incondicionalmente |
| 2 | **SQL bruto** — o SCAN nasce | `SELECT ID, status, createdAt FROM mav_context_Jobs WHERE <coluna de tipo>='SCAN' AND createdAt >= '<instante do clique>'` (`db/schema.cds:519`) → 1 linha `QUEUED` | Vazio: agendamento do serviço (`srv/service.js:685-712`) |
| 3 | Leitura por janela | `GET /rules/JobRuns?$filter=createdAt ge <_pollStartedAt>&$top=1` → o job do elo 2, nunca o SCAN histórico | Job antigo anunciado: filtro de janela ausente em `Wizard.controller.js:1289-1291` (B24) |
| 4 | Contagens de eventos e achados | `GET .../$count` dos dois; com a leitura falhando, o texto diz contagem desconhecida | "0 e 0" com a leitura falhando: `Number(n) : 0` de volta em `service/Api.js:222` (B2) |
| 5 | Texto do passo | "Eventos analisados" não fica `Success` enquanto `terminou=false`; a nota de cadência traz os minutos da fonte adotada | `state` incondicional (B29); textos únicos de i18n (B3) |
| 6 | Verificar agora | `onPollNow` com SCAN em curso não fecha o run e mostra as contagens do ciclo novo | `_scanClosedAt` não zerado em `onPollNow` (B78) |

#### 5.2.3 Arquivo: janela, watermark e expiração (A1, A10, A11, A8)

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Operador dispara o replay | `POST /rules/replayArchive {source, from, to}` → 200 com N jobs; janela sem objeto que a cubra recusa | Aceite indevido: predicado de sobreposição (`srv/service.js:1310-1311`, A40) |
| 2 | **SQL bruto** — registro do objeto | `SELECT status, part, windowFrom, windowTo, expiresAt FROM mav_context_ObjectRegistry WHERE source_ID='<s>'` (`db/schema.cds:849`) → `STORED` com `expiresAt` do override do tenant | `expiresAt` do default do tier com a plataforma fora: A11 |
| 3 | **SQL bruto** — watermark | `SELECT archiveWatermarkTo FROM mav_context_Sources WHERE ID='<s>'` (`db/schema.cds:216`) → avança até o fim da janela confirmada, inclusive atravessando dia UTC sem evento | Parado no 1º dia vazio: A1. Reexecução do mesmo job virando suplemento com watermark nulo: A10 |
| 4 | Conexões da plataforma | Log do worker: 1 cliente `hdb` por processo, com `close()` em `srv/worker/index.js:183` | N clientes por requisição/job: A8 |
| 5 | ctx-runs renderiza | Diálogo de download lista o objeto da janela do elo 2 (`DownloadArtifactDialog.fragment.xml`, `annotations.xml`) | Lista vazia com 200 HTML: `readBody` sem contrato (B115) |

#### 5.2.4 Turno do copiloto: escopo, bifurcação e transcript (A6, A79, B11, B80, B93)

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Usuário envia o turno | `POST /ai/chat {...}` → 200 com o turno; escopo anulado é recusado ou mantém o teto congelado | Aceito com `plan.scope={}`: guarda de `srv/ai-service.js:1061-1066` (A6) |
| 2 | **SQL bruto** — o turno cai na conversa certa | `SELECT conversation_ID, createdAt FROM mav_context_AiMessages WHERE conversation_ID='<A>'` (`db/schema.cds:1102`) → só as mensagens de A | Turno de A na conversa B: `_applyTurn` sem conferência (B11) |
| 3 | **SQL bruto** — bifurcação | `SELECT ID, branchOf_ID FROM mav_context_AiConversations WHERE ID='<nova>'` (`db/schema.cds:1059`) → `branchOf_ID` existente ou NULO | Id morto: falta a re-conferência da origem na tx2 (A79) |
| 4 | Leitura do transcript | `GET /ai/AiMessages?$filter=conversation_ID eq <A>` → os turnos do elo 2 | Só o dono lê; 403 para Admin (A5) |
| 5 | Tela do copiloto | Transcript renderizado; com a leitura falhando não aparece "conversa vazia" nem as sugestões; Bifurcar recusa com turno em voo | `hasTurns` lido como "sem turno" (B80); `onBranch` sem recusa por `sending` (B93) |

#### 5.2.5 Expurgo e provisionamento — cadeias que terminam fora da tela (A63, A68, A12, A73)

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Retenção executa | `SELECT status FROM mav_context_Jobs WHERE <coluna de tipo>='RETENTION'` → `COMPLETED` | Job ausente: seleção do worker |
| 2 | **SQL bruto** — traces órfãos | `SELECT t.ID FROM mav_context_AiTraces t LEFT JOIN mav_context_Findings f ON f.ID = t.finding_ID WHERE t.finding_ID IS NOT NULL AND f.ID IS NULL` → 0 linhas | Linhas presentes: falta o anti-join de `Findings` na entrada de `AiTraces` (A63) |
| 3 | **SQL bruto** — livro do agregado | `SELECT COUNT(*) FROM mav_context_AggregateStates` e `mav_context_AggregateContributions` para tenant sem matriz ativa com `lastEventAt` além do corte → 0 | Linhas sobreviventes: `classifyPending` retorna antes do fecho (A68) |
| 4 | **SQL bruto** — assinatura e trilha | `SELECT ... FROM mav_context_platform_Tenants WHERE <chave do tenant>='<t>'` (`db-platform/schema.cds:18`) → 1 linha; `SELECT ... FROM mav_context_platform_ProvisioningLog WHERE <coluna do passo>='plan-changed'` (`db-platform/schema.cds:61`) → 3 linhas para FREE→STANDARD→FREE→STANDARD | Tenant ACTIVE sem linha: `upsertOnSubscribe` engolido (A12). Uma linha só: dedupe cega por (tenant, passo, OK) (A73) |
| 5 | Renderização | **Não há.** Nenhum app do shell lê `ProvisioningLog` nem `Tenants` (`grep -rl "ProvisioningLog" apps` → zero arquivo) e o único leitor de `AiTraces` é o ctx-copilot, pela conversa: a cadeia termina no elo 4, e isso fica declarado | Se um app passar a exibir qualquer um deles, a cadeia ganha o elo de tela |

### 5.3 Sondas de mutação a criar antes da correção

Estas oito mutações **não existem hoje** ou nunca foram executáveis. Em cada uma, a ordem é: escrever a sonda, rodá-la contra o código atual e registrar o resultado; só então corrigir; e ao fim rodar a mutação e conferir que derruba exatamente o caso nomeado. Nenhum destes itens fecha com a mutação por rodar.

| Sonda | Achado | Onde nasce | O que planta | Estado hoje |
|---|---|---|---|---|
| S1 | [A11](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `test/lib/test-archive.js` | `listTenantSettings` lançando no leitor do job ARCHIVE; depois `clampSetting` com `raw` indefinido no caminho do `catch` (`archive.js:95-101` → `:296`) | Sem caso e sem mutação: o `expiresAt` do default do tier passa em silêncio |
| S2 | [A62](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `test/integration/` (READ de matrizes com `Accept-Language`) | Remoção de `name` do complemento do before READ (`srv/service.js:744`) | Sem caso e sem mutação: o `$select=description` sem `name` não é medido |
| S3 | [A63](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `test/lib/test-retention.js` | Remoção do anti-join de `Findings` da entrada de `AiTraces` | Sem caso e sem mutação: o trace órfão sobrevive sem ninguém acusar |
| S4 | [A67](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `test/lib/test-rule-evaluator.js` ou `test/integration/test-classifier.js` | `continue` no lugar da marcação de match em qualquer um dos cinco ramos (`classifier.js:721, :728, :753, :765, :820`) | Sem caso e sem mutação: o achado indevido da 2ª regra em `firstMatchWins` não é medido |
| S5 | [A73](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `test/lib/test-sidecar-lifecycle.js` | Reposição da dedupe cega por (tenant, passo, OK) no passo `plan-changed` | Sem caso e sem mutação: a 2ª mudança de plano some da trilha |
| S6 | [A118](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) | `test/lib/test-matrices.js` ou `test/integration/` | Remoção da comparação com o estado atual em `setMatrixActive` | Sem caso e sem mutação: a troca de autor da ativação é invisível |
| S7 | [A74](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) → ML6 | `test/integration/test-rule-dsl-service.js` | Remoção do compile do `copyRule` (`srv/service.js:1669-1672`) | A mutação ML6 está nomeada no anexo `onda-a-mutacoes.md` e **nunca foi executável** por falta de caso-sonda |
| S8 | [A75](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) → ML4 | `test/lib/test-aggregate-matcher.js` | `catch` de volta ao reinício mudo com `count: vistoCount + 1` (`classifier.js:791`) | A mutação ML4 está nomeada no anexo e **nunca rodou**; o caminho é inalcançável pelo único escritor de hoje, então o caso precisa alcançá-lo por injeção |

Duas linhas da tabela chegaram da distribuição **sem teste e sem mutação** e assim permanecem registradas: `TC-AJ-WIZ-3` ([B4](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados)), cujo ajuste é de prosa e só admite conferência estática, e `TC-AJ-WIZ-9` ([B76](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados)), cujo discriminador a execução define. Nenhuma das duas conta como fechada enquanto não houver a conferência estática (B4) ou o par caso+mutação escrito (B76).

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | **O PLAN é grande demais para uma revisão humana e para uma execução só** — 304 achados, 248 edições, 91 linhas de caso (§5), contra o alvo de 300–700 linhas e 8–15 cenários do [PLAN_GUIDE §6](../../process/PLAN_GUIDE.md) | O revisor aprova por amostragem e o executor perde o fio no meio; item sem dono passa por entregue | A unidade de execução é a **onda** da §3.6, não o PLAN: cada uma das 7 ondas vira um PROMPT próprio, com a bateria dos dois repositórios rodada no fecho. Onda que passar de ~700 linhas de diff se parte no eixo do repositório (backend × shell), nunca no eixo do achado — partir por achado separa guarda e call site do mesmo conserto |
| R2 | **Corrigir a prosa e deixar o código** — 72 achados "Aceito e declarado", 20 de norma e os comentários da ONDA 6 são edição de texto: é o trabalho mais barato do PLAN e o único que não muda comportamento | Fecho declarado com o mecanismo intocado — a mesma classe do [A139](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) (guarda fora de cadeia) | A ONDA 6 é a **última** (§3.6) e nenhum item dela fecha item de onda anterior. O §7 exige, para todo gap declarado fechado, `arquivo:linha` da guarda **E** do call site; linha de "Aceito e declarado" que cite arquivo que as ondas 2–3 ainda vão editar reconfere a âncora antes de escrever |
| R3 | **Mutação prometida e nunca rodada** — 6 itens sem mutação na §4 ([A11](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados), [A62](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados), [A63](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados), [A67](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados), [A73](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados), [A118](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados)) e 2 que nomeiam mutação não executada ([A74](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) → ML6, [A75](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) → ML4) | Item fecha citando prova que ninguém produziu | P9: a sonda nasce **antes** e o resultado registrado é o da execução. Esses 8 ids têm etapa própria na ONDA 3 (§8) e linha própria no §7, marcada ⚑; a linha só fecha com a saída da mutação gravada no anexo. A §4.3 da revisão registra que a ML6 não foi executável por falta de caso-sonda e que a sonda do reset de `distinctJson` (`srv/lib/classifier.js:791`) não rodou |
| R4 | **Âncora defasada** — a re-medição cobriu 184 dos 304 achados; os demais carregam a âncora da §4 sem re-medição, e `PROMPT_CTX_AFINIDADE_CONECTOR_POR_REGRA` e `PROMPT_CTX_INGESTAO_S4_PUSH` seguem editando os mesmos arquivos | Etapa aplicada na linha errada, ou correção escrita sobre código que já mudou | Item marcado `âncora §4, sem re-medição` confere a âncora **por símbolo** antes de editar (a norma N4/[A102](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) manda citar o nome do símbolo, não a linha); a ONDA 0 grava o estado de partida dos dois repositórios no anexo e cada onda reconfere os arquivos que as entregas em curso tocam |
| R5 | **Achado que uma entrega em curso alcança** — [B9](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) e [B15](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) já foram fechados por `PROMPT_CTX_PACKS_AUDITLOG_POR_AREA` (`apps/ctx-onboarding/webapp/controller/Wizard.controller.js:930-944`, `:968`; `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md:334-342`) | Dois consertos do mesmo defeito, ou conserto em curso revertido pela onda | P8: achado já entregue entra no PLAN como linha declarada **sem tarefa**; o que as outras duas entregas alcançarem vira finding na tabela daquele PROMPT, não etapa aqui |
| R6 | **Guarda nova que passa no vácuo** — a MP22 mediu `check-deps` saindo 0 com 0 referências verificadas, e 13 das 30 guardas de `tools/` têm self-test hoje | 62 achados declarados fechados por guarda que não mede nada | Contrato de guarda da §4.3 aplicado às 24: raiz em `process.argv[2]`, `selfTest()` no `main()` com caso positivo e controle negativo, piso anti-vacuidade com saída ≠ 0, mensagem `arquivo:linha: o quê — o que fazer`, e entrada numa cadeia executada. O §7 pede, por guarda, a linha da cadeia que a chama |
| R7 | **Suíte verde que não prova** — o runner decide só por `r.status === 0` (`scripts/run-all-tests.js:131`) e o boot do `cds.test` sai 0 com o corpo não executado ([A3](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados)) | Caso novo das ondas 2–4 "passa" sem ter rodado, e a mutação não morde | A ONDA 1 entrega o fecho exigido pelo runner e o cão de guarda não-`unref` **antes** de qualquer caso novo; nenhum caso das ondas seguintes é aceito sem a linha de fecho impressa |
| R8 | **Correção de concorrência sem ambiente que a exiba** — a §4.3 registra que a visibilidade do claim, o predicado do lease e a semântica do HANA não foram medidos, e o dublê `withTenant: (_t, fn) => fn(db)` não tem transação | [A2+A4+A16](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) declarados fechados com o caso rodando fora do regime que o defeito exige | O caso da ONDA 2 roda com a tx de produção e a MP29 é re-rodada sem `exit 124`; o que continua sem medida (HANA real, duas instâncias) permanece na §4.3 como resíduo nomeado, nunca como item fechado |
| R9 | **Editar `webapp/` e deixar o artefato servido defasado** — o app roda do build, e `ExtractionActions.js` existe em `apps/ctx-runs/webapp/ext/` e em `apps/ctx-runs/dist/ext/` | Correção do shell sem efeito na tela, com a bancada verde | `check-dist.js` fecha a cadeia `check:front` (`mav-context-engine-shell/package.json:19`); toda observação em tela vem depois do rebuild, e `tools/check-mbt.js` já barra o `mbt` que não builda neste caminho |
| R10 | **Os contadores dos registries deixam de fechar** — toda onda que abre ou fecha DT muda os quatro números que a CONSOLIDADA declara conferíveis (`docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md:62-71`; em 2026-09-12, 58 no corpo e 54 + 1 + 3 nas views) | DT em registry só — o modo pelo qual uma dívida some sem ser resolvida | A ONDA 0 roda os quatro comandos e confere que fecham; cada onda seguinte que tocar DT reescreve o total no mesmo ato; o §7 confere que cada id novo devolve 2 arquivos em `docs/debt/` |
| R11 | **Números divergentes entre seções deste PLAN** — a §3.6 conta 71 na prosa e o destino "Aceito e declarado" da §5 da revisão tem 72 | Roster com item sem dono, que ninguém percebe porque cada seção fecha sozinha | O §7 recompõe cada roster por `grep` dos ids da §5 contra este PLAN, destino a destino; divergência vira linha corrigida no roster, não nota de rodapé |
| R12 | **Entrada de norma que reenuncia regra já existente** — `lint-regra-uma-sede.js` mede hoje 1063 regras em 48 documentos | Regra em duas sedes, com as duas vozes divergindo na próxima entrega | `npm run lint:docs` verde no fecho da ONDA 6, e busca em `docs/standards/` antes de escrever cada uma das 20 entradas |
| R13 | **Veredito cético reaberto** — [A146](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) e [B154](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) não se sustentaram na §4.1 | Trabalho gasto contra achado já refutado | Nenhum item os cita; o §7 tem `grep` que devolve 0 ocorrências deles fora da linha que declara a refutação |

---

## 7. Checklist

Cada item é conferível por `grep`, comando ou inspeção pontual. **⚑** marca a linha cuja mutação nunca rodou: ela só fecha com a sonda criada antes e a saída registrada no anexo.

### Fronteira e roster

- [x] Roster de correção completo — saída vazia:
      `for id in $(grep "^| Correção num PROMPT |" docs/work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md | cut -d'|' -f3 | tr -d ' ' | tr ',' '\n'); do grep -q "\[$id\](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados)" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md || echo "sem item: $id"; done`
- [x] O mesmo laço para `Guarda executável`, `Endurecimento de norma` e `Aceito e declarado` → saída vazia nos três (62, 20 e 72 ids)
- [x] Fronteira: cada id da linha `DT` da §5 da revisão tem DT na CONSOLIDADA — a saída é só a linha de fecho:
      `for id in $(awk '/^## 5\./,/^## 6\./' docs/work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md | grep "^| DT |" | cut -d'|' -f3 | tr -d ' ' | tr ',' '\n'); do [ "$(grep -cw "$id" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md)" = 0 ] && echo "SEM DT: $id"; done; echo "fim: 54 ids conferidos"`
- [x] `grep -n "A146\|B154" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → só a linha que declara a refutação; nenhuma etapa, caso ou mutação
- [x] Agrupamentos com uma etapa só: `grep -c "A13.*A20\|A20.*A13"` ≥ 1 e nenhuma etapa isolada de A20; idem para `B58`+`B67`+`B85` e para `A2`+`A4`+`A16`
- [x] [A12](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) e [A73](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) aparecem como correção e [A132](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) só como DT (`DT-CTX-PROVISIONAMENTO-SEM-SEED-01`), sem etapa de código
- [x] Os 8 ids ⚑ (A11, A62, A63, A67, A73, A118, A74, A75) têm etapa de **sonda antes** da etapa de correção na §8

### ONDA 0 — fronteira: linha de base gravada e fronteira conferida nos dois registries (nenhum código)

- [x] Cada uma das 15 DTs novas da §26 em dois arquivos — 15 linhas, cada uma terminando em `2`:
      `for id in $(awk '/^## §26/{f=1;next} f&&/^### /' docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md | grep -o "DT-[A-Za-z0-9_-]*"); do echo "$id $(grep -rl "$id" docs/debt/ | wc -l)"; done`
- [x] `grep -c "^### " docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 58
- [x] Os quatro comandos de `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md:65-68` fecham entre si e com o total de `:62` e `:71` (58 = 54 + 1 + 3 em 2026-09-12); a §26 está no índice por origem (`:60`)
- [x] Linha de base gravada: `ls docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/` → `README.txt` (abre pelo objetivo do PLAN), `execucao-estado.txt`, `linha-de-base-backend-test.txt`, `linha-de-base-backend-lint.txt`, `linha-de-base-backend-lint-docs.txt`, `linha-de-base-shell-lint.txt`, `csn-antes.json`, `csn-antes.sha256`; o veredito final de cada bateria está no arquivo verbatim, seguido da linha `exit=<código>`
- [x] Nenhuma gêmea e nenhum tachado, para todo cabeçalho da CONSOLIDADA — `0` desvios sobre 58 linhas e `0` tachados nos três registries:
      `for id in $(grep "^### " docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md | grep -o "DT-[A-Za-z0-9_-]*" | sed 's/-$//' | sort -u); do echo "$id cabecalhos=$(grep -c "^### .*\b$id\b" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md) views=$(grep -lw "$id" docs/debt/DIVIDAS_PENDENTES.md docs/debt/DIVIDAS_REPRESADAS.md | wc -l)"; done | grep -vc "cabecalhos=1 views=1"` → `0`; `grep -c "~~DT-" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md docs/debt/DIVIDAS_PENDENTES.md docs/debt/DIVIDAS_REPRESADAS.md` → `0` nos três
- [x] As DTs existentes que os 39 achados de destino DT redimensionam citam a revisão na Origem: `awk '/^## §26/{exit} /^### /{h=$0} /PLAN_REVISAO_MODULOS/ && h {print h}' docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md | sort -u | wc -l` → 23

### ONDA 1 — bancada (libera discriminador que pode falhar)

- [x] [A38](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) fecho de suíte: **guarda** `scripts/check-harness.js` (nova) **E** call site em `scripts/run-all-tests.js:131` (o veredito deixa de sair só de `r.status === 0`) e em `package.json` (`lint:guardas`). Mutação: aceitar suíte sem linha de fecho → o self-test da guarda falha
- [x] [A3](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) cão de guarda: `grep -rn "unref()" test/integration/test-*.js` → 0 no timer de boot das 24 suítes `cds.test` (molde `test/integration/test-cud-guardrails.js:57-67`). Mutação: aceitar `unref()` como cão de guarda → o self-test de `check-harness.js` falha
- [x] [B85](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) regime de falha de refresh no dublê: `grep -n "refresh" tools/fe-extension-api-double.js` → o regime novo, com casos em `tools/test-verbos-runtime.js`. Mutações M-B-9, M-B-9a, M-B-9b e M-B-9c, uma por vez → cada uma derruba o caso nomeado (as quatro sobrevivem hoje, `onda-b-mutacoes.md`)
- [x] [A18](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) dublê de IA: `test/lib/test-ia-conversa.js:252`, `:254`, `:306`, `:453-465` exercitam o ponto cego que o achado mede
- [x] `node scripts/check-harness.js <cópia temporária>` sai ≠ 0 sobre o corpus sintético sem fecho e 0 sobre o corpus com fecho

### ONDA 2 — concorrência (libera bancada com tx de produção)

- [x] [A2+A4+A16](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) num item: **guarda** de reentrância em `srv/worker/index.js` **E** call site no agendador de 5 s (`srv/worker/index.js:144`); claim comitado antes do `runJob` (`srv/worker/loop.js:196-204`); carimbo de `lastTickAt` fora do `finally` (`srv/worker/index.js:119`) com leitor em `srv/worker/health.js:29`, `:41-42`
- [x] Caso da ONDA 2 roda com a tx de produção, não com `withTenant: (_t, fn) => fn(db)`; a MP29 é re-rodada sem `exit 124`
- [x] Mutações da mesma linha: ML10 (devolver o carimbo ao `finally`) → o caso do heartbeat falha; devolver claim e `runJob` ao mesmo `cds.tx` → o caso do observador externo falha; remover a guarda de reentrância → o caso do 2º tick falha (contador de claims por tenant = 1)
- [x] [A13+A20](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) num item: `srv/connectors/push.js:232`, `:238`, com a porta montada em `srv/server.js:21` e o caso em `test/lib/test-push-port.js:99`. Mutação MP32 (commit da tx do dublê rejeita depois do callback) → o caso falha; hoje a MP32 sai 0 com 202 em TC-S4P-1, -2 e -8 (`onda-a-mutacoes.md`)
- [x] [A10](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) `srv/connectors/archive.js:279-293` — mutação MP7 → o caso do registro `STORED` preso falha
- [x] [A37](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) `srv/lib/extract/exporter.js:700-704` — mutação MP48 → o caso do run abandonado falha

### ONDA 3 — comportamento (backend → shell)

- [x] [A1](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) `srv/connectors/archive.js:186`, `:202`, `:388-390`, `:392-393` — caso do schedule atravessando dia UTC sem evento (o watermark chega a 2026-07-13). Mutação MP6 (restaurar o `continue` de `:202` e o `marcaOk` de `:388`) → o caso falha
- [x] ⚑ [A11](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) `srv/connectors/archive.js:95-101`, `:296` — sonda criada antes: job ARCHIVE com `listTenantSettings` lançando não grava `expiresAt` derivado do default do tier. Mutação a rodar: voltar a chamar `clampSetting` com `raw` undefined no caminho do catch → o caso falha
- [x] ⚑ [A63](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) `srv/lib/retention.js:114-119` × `:179-183` — sonda: expurgo com `Finding` fora da janela e `AiTrace` dentro dela; zero trace órfão ao fim. Mutação: remover o anti-join de `Findings` da entrada de `AiTraces` → o caso falha
- [x] ⚑ [A67](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) `srv/lib/classifier.js:721`, `:728`, `:753`, `:765`, `:820` — sonda: matriz `firstMatchWins` com agregação abaixo do limiar seguida de regra simples; zero achado da 2ª regra. Mutação: devolver `continue` no lugar da marcação de match em qualquer um dos cinco ramos → o caso falha
- [x] ⚑ [A62](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) `srv/service.js:744` × `:775` e ⚑ [A118](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) `srv/service.js:2223-2231` — sondas criadas antes; mutações: remover `name` do complemento do before READ, e remover a comparação com o estado atual em `setMatrixActive` → cada caso falha
- [x] ⚑ [A74](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) `srv/service.js:1669-1672` × `srv/lib/rule-definition.js:128-131` — sonda criada antes (a ML6 não foi executável por falta de caso-sonda); mutação: remover o compile do `copyRule` → o caso falha com a v1 gravada
- [x] ⚑ [A75](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) `srv/lib/classifier.js:791` × `:796` — sonda criada antes (a ML4 nunca rodou; a ML5 sobreviveu); mutação: voltar o catch ao reinício mudo com `count: vistoCount + 1` → o caso falha nas duas asserções
- [x] ⚑ [A73](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) `mtx/sidecar/lib/platform.js:186-191` — sonda em `test-sidecar-lifecycle`: `setPlan` FREE→STANDARD→FREE→STANDARD grava três linhas `plan-changed`. Mutação: repor a dedupe cega por (tenant, passo, OK) → o caso conta uma linha só
- [x] [A12](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) `mtx/sidecar/lib/lifecycle.js:74`, `:90` — mutação: reenvolver `upsertOnSubscribe` no catch que só faz `logger.warn` → o caso do subscribe falho falha
- [x] [A120](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) `grep -n "@requires" srv/ai-service.cds` → 6 operações anotadas (`:68`, `:122`, `:136`, `:196`, `:223`, `:224`), sem depender da herança de `:29`; discriminador estático sobre o CSN do serviço
- [x] [B1](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js:102-104` com os call sites `:191`, `:234`, `:297`, `:518` e `:850`. Mutação: restaurar `_loadMatrix().catch(function () {})` em `:103` → o caso falha
- [x] [B58+B67+B85](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) num item: `apps/ctx-runs/webapp/ext/ExtractionActions.js:81-83` e os três chamadores de `refreshList`, no molde de `SystemsListExt.js:159-168`. Mutação: restaurar `catch (oIgnored) { }` em `:81-83` → o caso falha
- [x] Artefato servido em dia: `apps/ctx-runs/dist/ext/ExtractionActions.js` reflete `webapp/`; `node tools/check-dist.js` sai 0

### ONDA 4 — texto (janela única)

- [x] [A5](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) e [A9](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados): `srv/lib/errors.js:163` e `:783-788` (literais `:785-786`), com a chave presente nos três bundles — `grep -c "<chave>" _i18n/messages.properties _i18n/messages_en.properties _i18n/messages_pt.properties` → 1 em cada
- [x] [A31](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) e [A30](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados): `docs/api/requests/ia.http` coerente com `srv/ai-service.js:1024-1025` e `:1671`
- [x] `npm run gen:openapi` rodado depois da mudança de `srv/ai-service.cds`; `node scripts/gen-openapi.js --check` → OK

### ONDA 5 — guardas

- [x] Cada uma das 24 guardas tem as cinco marcas do contrato (molde `tools/check-view-integrity.js`): raiz em `process.argv[2]` (`:70`), `coletar()`/`verificar()` separados (`:112`, `:261`), `selfTest()` no `main()` (`:364`), piso anti-vacuidade com saída ≠ 0 (`:267-269`, `:373-377`) e mensagem `arquivo:linha:` (`:202`)
- [x] Call site de cada guarda na cadeia: backend `grep -n "lint:guardas" package.json` → definido e chamado por `lint`; shell `grep -c "check-" package.json` → as novas dentro de `check:front` (`:19`), que `lint` (`:14`) chama
- [x] `grep -l "selfTest" tools/*.js | wc -l` → 13 + as guardas novas do shell
- [x] Cada guarda roda sobre a cópia temporária com o defeito replantado e sai ≠ 0; sobre a árvore limpa sai 0
- [x] `scripts/check-exports-sem-consumidor.js` acusa, no self-test, coluna com escritor sem leitor e marcador de frente arquivada ou inexistente (§4.3.4, regras d–e); na árvore, os três marcadores de 2026-09-12 estão decididos (`grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/` → só frentes abertas) e `node scripts/check-exports-sem-consumidor.js --diff HEAD` sai 0

### ONDA 6 — norma e prosa

- [x] As 20 entradas de norma nas três sedes: `docs/standards/cap-backend.md` (§5.10 nova e espelho no §11), `docs/standards/testing.md` (§1, §2, §3, §4.2, §5.2) e `mav-context-engine-shell/docs/qualidade-ui.md`
- [x] `node scripts/lint-regra-uma-sede.js` → OK, nenhuma regra reenunciada sem referência à sede
- [x] Cada id de "Aceito e declarado" aponta o `arquivo:linha` do comentário escrito, no molde de `srv/connectors/archive.js:368`

### Fecho das ondas

- [x] `npx cds compile db/schema.cds --to csn` byte a byte igual ao de antes da ONDA 0 — a §2 declara **Sem schema change**
- [x] `npm test` (backend) sem FAIL novo contra a linha de base gravada no anexo, e toda suíte imprime a linha de fecho
- [x] `npm run lint` e `npm run lint:docs` (backend) verdes; `npm run lint` (shell) verde, incluindo `check:ws`, `check:deps`, `check:apps` e `check:front`
- [x] `node tools/test-verbos-runtime.js` imprime `… = N caso(s).` (`:7555`) e `OK — nenhum caso falhou.` (`:7560`), com N ≥ a base da onda
- [x] Anexos das ondas publicados como `.md`, e `npm run gen:index` → `docs/INDEX.md` em dia, com este PLAN e os anexos indexados
- [x] Nenhum achado da §4 da revisão sem destino executado ou sem registro: os quatro laços de roster (94, 62, 20 e 72) saem vazios e o laço da fronteira devolve só `fim: 54 ids conferidos`

---

## 8. Ordem de execução

Ordenada pelas ondas da §3.6. Dentro de cada onda, a sonda nasce antes da correção (P9) e a guarda entra na cadeia no mesmo ato em que é escrita. Cada onda fecha com a bateria dos dois repositórios comparada à linha de base da etapa 2.

| Etapa | Onda | Tarefa | Arquivo |
|---|---|---|---|
| 1 | 0 | Criar o anexo com `README.txt` que abre pelo objetivo do PLAN e gravar o estado de partida (HEAD e `git status --porcelain`) dos dois repositórios | `docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/` (novo) |
| 2 | 0 | Gravar a linha de base: saída integral de `npm test`, `npm run lint` e `npm run lint:docs` do backend, `npm run lint` do shell, e o CSN de partida (`npx cds compile db/schema.cds --to csn`) com hash | o mesmo anexo |
| 3 | 0 | Conferir a fronteira: os 54 ids de destino DT da §5 da revisão com DT na CONSOLIDADA, as 15 novas nos dois registries e as existentes reescritas sem gêmea e sem tachado; escrever no mesmo ato o que faltar | `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, mais `docs/debt/DIVIDAS_REPRESADAS.md` quando a DT for represada |
| 4 | 0 | Rodar os quatro comandos de contagem e conferir que fecham com o total; reescrever o total só se algo foi escrito na etapa 3 | `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md:62-71` |
| 5 | 1 | Exigir a linha de fecho no veredito do runner e escrever a guarda que a cobra (A38, A3) | `scripts/run-all-tests.js:131`, `scripts/check-harness.js` (novo) |
| 6 | 1 | Criar `lint:guardas` e fazer `lint` chamá-lo depois do `eslint .` | `package.json` (`:38-39`) |
| 7 | 1 | Trocar o cão de guarda `.unref()` do boot das 24 suítes `cds.test` | `test/integration/test-*.js` (molde `test-cud-guardrails.js:57-67`) |
| 8 | 1 | Fechar o ponto cego do dublê de IA (A18) | `test/lib/test-ia-conversa.js:252`, `:254`, `:306`, `:453-465` |
| 9 | 1 | Regime de falha de refresh no dublê FE (B85) — pré-requisito de B58+B67 | `tools/fe-extension-api-double.js`, `tools/test-verbos-runtime.js` |
| 10 | 1 | Rodar as duas baterias e as mutações da onda; registrar a saída | `docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/` |
| 11 | 2 | Escrever os casos com a tx de produção (claim visível, heartbeat, 2º tick) antes de tocar o worker | `test/lib/test-worker-health.js`, `test/integration/test-*.js` |
| 12 | 2 | A2+A4+A16 num item: comitar o claim antes do `runJob`, carimbar o heartbeat fora do `finally`, guarda de reentrância no tick | `srv/worker/loop.js:196-204`, `srv/worker/index.js:119`, `:144`, `srv/worker/health.js:29` |
| 13 | 2 | A13+A20 num item: responder 202 só depois do commit | `srv/connectors/push.js:232`, `:238`; caso em `test/lib/test-push-port.js:99` |
| 14 | 2 | A10 (reciclagem do registro `STORED`) e A37 (run abandonado) | `srv/connectors/archive.js:279-293`, `srv/lib/extract/exporter.js:700-704` |
| 15 | 2 | Rodar ML10, MP29, MP32, MP7 e MP48 na cópia temporária e registrar o resultado da execução | `docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/` |
| 16 | 3.1 | Sondas de A11, A63, A67 e A75 (sem mutação executada) e correções do pipeline: conectores, retenção, classificação, leitor de plataforma | `srv/connectors/archive.js`, `push.js`, `normalize.js`; `srv/lib/retention.js`, `classifier.js`, `platform-reader.js`; `test/lib/test-archive.js`, `test-retention.js`, `test-push-port.js`, `test-watchdog.js`, `test-aggregate-matcher.js`, `test/integration/test-classifier.js`, `test-aggregate-flow.js` |
| 17 | 3.2 | Sondas de A62, A74 e A118 e correções do serviço: regras, matrizes, fontes, plano e extrato | `srv/service.js`, `srv/service.cds`; `srv/lib/rule-definition.js`, `credit.js`, `tenant-plan.js`; `test/integration/test-rule-dsl-service.js`, `test-admin-surface.js`, `test/lib/test-matrices.js`, `test-credit.js` |
| 18 | 3.3 | Sonda de A73 e correções de IA e provisionamento: escopo do turno, bifurcação, marcador do plano, chave herdada, teto por tier, `@requires`, A12+A73 (A132 fica como DT da onda 0), e as duas suítes que faltam (A39, A80) | `srv/ai-service.js`, `srv/ai-service.cds`; `srv/lib/ai/`; `mtx/sidecar/lib/lifecycle.js`, `platform.js`; `test/lib/test-ia-conversa.js`, `test-ia-copiloto.js`, `test-sidecar-lifecycle.js`, `test-platform-reader.js` (novo) |
| 19 | 3.4 | Correções de `ctx-matrices` e `ctx-rules` (§4.2.1 e §4.2.3) | `apps/ctx-matrices/webapp/`, `apps/ctx-rules/webapp/`; `tools/test-verbos-runtime.js` |
| 20 | 3.5 | Correções de `ctx-onboarding` e `ctx-copilot` (§4.2.2 e §4.2.4) | `apps/ctx-onboarding/webapp/`, `apps/ctx-copilot/webapp/`; `tools/test-verbos-runtime.js` |
| 21 | 3.6 | Correções de `ctx-sources`, `ctx-runs`, `apps/shared`, `ctx-notify` e bancada (§4.2.5–§4.2.7), com B58+B67+B85 num item só | `apps/ctx-sources/webapp/`, `apps/ctx-runs/webapp/ext/ExtractionActions.js`, `apps/shared/`, `apps/ctx-notify/webapp/`, `tools/` |
| 22 | 3.4–3.6 | Rebuild do artefato servido antes de qualquer observação em tela, e a mutação de cada item | `apps/*/dist/` (via `npm run build`, com `tools/check-mbt.js` e `tools/check-dist.js` na cadeia) |
| 23 | 4 | Mensagem e chave i18n nos três bundles, na mesma janela (A5, A9) | `srv/lib/errors.js:163`, `:783-788`; `_i18n/messages.properties`, `_i18n/messages_en.properties`, `_i18n/messages_pt.properties` |
| 24 | 4 | Doc de API e coleção de requests (A31, A30) | `docs/api/00_Contrato_de_Erro.md`, `docs/api/requests/ia.http` |
| 25 | 4 | Regerar o contrato OpenAPI depois da mudança de `srv/ai-service.cds` | `npm run gen:openapi` → `docs/api/openapi/` |
| 26 | 5 | Escrever as 12 guardas do backend com self-test e piso anti-vacuidade | `scripts/*.js` (molde `tools/check-view-integrity.js:70`, `:112`, `:202`, `:261-269`, `:364`, `:373-377`) |
| 27 | 5 | Escrever as 12 guardas do shell e ligá-las à cadeia | `tools/*.js`, `mav-context-engine-shell/package.json:19` |
| 28 | 5 | Rodar cada guarda sobre a cópia temporária com o defeito replantado e sobre a árvore limpa | — |
| 29 | 6 | Escrever as 20 entradas de norma nas três sedes | `docs/standards/cap-backend.md` (§5.10 nova, §11), `docs/standards/testing.md`, `mav-context-engine-shell/docs/qualidade-ui.md` |
| 30 | 6 | Escrever o comentário no lugar para cada linha de "Aceito e declarado" (§4.5) | os arquivos nomeados na §4.5, no molde de `srv/connectors/archive.js:368` |
| 31 | 6 | Publicar os anexos das ondas como `.md` (título, parágrafo-resumo, regex entre crases; `README.txt` em dia) e atualizar o índice de documentos | `docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/`; `npm run gen:index` → `docs/INDEX.md` |
| 32 | 6 | Rodar `npm test`, `npm run lint` e `npm run lint:docs` (backend) e `npm run lint` (shell); comparar com a linha de base da etapa 2 (§7) | — |

---

## 9. Frontend — app UI5

Sem app novo e sem mudança de posicionamento: os ajustes dos oito apps do shell são pontuais e estão na §4.2 (correções), na §4.3 (guardas) e na §4.4 (norma em `qualidade-ui.md`), cada um com o `arquivo:linha` do estado final.
