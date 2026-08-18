# PLAN — Malha de guards de cobertura dirigidos pelo modelo (CSN)

**TL;DR:** Transformar em **teste executável** as sete regras transversais que hoje vivem em prosa: entidade exposta sem classificação de acesso deliberada, action sem `@requires` em array, código de erro sem doc (e doc sem emissor), `@assert.unique` na forma inerte, SDK do Object Store fora do ponto único, env nova sem registro e `srv/service.js` sem suíte própria nem cobertura medida. Cinco suítes novas em `test/lib/` (node puro, contrato 0/42/FAIL), dirigidas pelo **CSN compilado** onde o alvo é modelo e por varredura de fonte com discriminador onde o alvo é JS — no molde da malha que a referência (`sentinel/`) provou em produção, reescrito por harvest (nunca import). Resultado observável: `npm test` roda a **baseline vigente + 5 suítes novas, 0 FAIL** e cada classe de drift acima vira FAIL com mensagem acionável; cobertura c8 aparece no CI como gate **informativo**.
**Status:** Executado *(aprovado pelo operador em 2026-08-17, após revisão com re-medição integral das premissas contra a árvore pós-onda — previsões confirmadas uma a uma; a "foto" numérica deste texto foi atualizada aos valores medidos na mesma data)*
**Dependências:** [PLAN_CTX_MASTER](../PLAN_CTX_MASTER.md) §1.5/P1 (harvest seletivo) · [ADR-0008](../../architecture/adr/ADR-0008-isolamento-object-store-por-prefixo.md) (fronteira do Object Store — o C5 executa o checklist da F6 como teste) · [testing.md](../../standards/testing.md) (runner, contrato 0/42/FAIL, node puro em `test/lib/`) · [done/PLAN_CTX_EVIDENCIA](PLAN_CTX_EVIDENCIA.md) (origem do checklist que o C5 materializa). **Coordenação (SATISFEITA em 2026-08-17):** este PLAN é o **último da trilha backend**, e os seis pares de que dependia — [PLAN_CTX_GUARDRAILS_CUD](PLAN_CTX_GUARDRAILS_CUD.md), [PLAN_CTX_RETENCAO_DADOS](PLAN_CTX_RETENCAO_DADOS.md), [PLAN_CTX_OCP_MOTOR](PLAN_CTX_OCP_MOTOR.md), [PLAN_CTX_OBSERVABILIDADE_WORKER](PLAN_CTX_OBSERVABILIDADE_WORKER.md), [PLAN_CTX_I18N_BACKEND](PLAN_CTX_I18N_BACKEND.md) e [PLAN_CTX_MANUTENCAO_NORMAS](PLAN_CTX_MANUTENCAO_NORMAS.md) (reescrita da `DT-CTX-SOURCE-UNIQUE-INERTE-01` ao resíduo) — estão **todos em `done/`**: a foto que cada asserção fotografa parou de mudar, e os números deste texto são os **medidos em 2026-08-17**, não previsões (§3.1). Este PLAN fecha pelo rito a DT já reescrita. O helper `test/lib/support/csn.js` é **local desta entrega** — como este PLAN é o último, não pode ser provedor de harness para os anteriores; ele nasce em `test/lib/support/` apenas para ficar fora do padrão `test-*.js` e não ser descoberto como suíte.
**Escopo:** Testes (5 suítes novas + helper `support/`) | Service (bloco `_testables`, zero mudança de comportamento) | CI (passo de cobertura informativo) | Docs (contrato de erro §6, registro de envs NOVO, fechamento de DT). **Sem schema change. Sem frontend.**

> ## ✅ EXECUTADO E VALIDADO — 2026-08-17 (nota de fecho)
>
> **Entregue e provado:** as sete regras que viviam em prosa passaram a valer como teste. A suíte saiu de **36 para 41** (`41 pass, 0 fail, 0 skip`), e as seis mutações `M-GC-1..6` derrubaram cada guard **nomeando o item violado**, todas revertidas por edição com `git hash-object` idêntico. Nasceram `test/lib/support/csn.js` (harness) e cinco suítes: `test-model-coverage` (C1/C2/C4 sobre o CSN compilado), `test-error-contract-sync` (C3), `test-storage-boundary` (C5), `test-env-registry` (C6) e `test-service-unit` (C7, via `_testables`). O §6 do contrato ganhou a família do motor/packs, `source_destination_taken` e a §6.3 de reservadas; `docs/runtime/ENVIRONMENT_PARAMS.md` nasceu com as 34 envs OWNED. Cobertura informativa no CI, com baseline medida: `statements 96.44% · branches 80.94% · functions 95.64%`, `srv/service.js` em **95.45%** de linhas. A `DT-CTX-SOURCE-UNIQUE-INERTE-01` fechou pelo rito, com os dois discriminadores re-provados por mutação no ato.
>
> **A previsão do PLAN bateu inteira.** As 6 medições pinadas na ETAPA 0 (`42 chaves · 21 entidades · 19 operações · 5 constraints de entidade · 0 de elemento · 34 envs`) confirmaram-se uma a uma, e o R1 se materializou exatamente como previsto: o CSN expõe as 19 operações nas **duas** formas ao mesmo tempo, e sem o dedup de `serviceOperations` o C2 as contaria em dobro. O R2 **não** se materializou — o c8 alcança os subprocessos do runner.
>
> **O que a execução ensinou sobre ESTE PLAN:**
> 1. **A estratégia E3 prescrita no §4.5 engolia a E1.** `\benv\.` casa dentro de `process.env.X` (o `\b` bate entre o ponto e o `e`), então E3 via 21 das 34 envs e E1 não via nada de exclusivo. A promessa de "três estratégias, nenhuma sozinha vendo todas" era decorativa justamente para a estratégia mais óbvia — e E1 podia ser removida por parecer redundante, tirando do radar as envs lidas direto (`JANITOR_*`, `DIGEST_*`, `NOTIFY_MAIL_*`, `WORKER_*`). Corrigida com lookbehind, união idêntica (34), e um caso novo cobra que as três continuem carregando peso próprio. **Regra que fica:** espelho de varredura com N estratégias precisa de um teste que prove que as N são necessárias — senão é uma só, com decoração.
> 2. **Parser de doc ancora na 1ª coluna da tabela, nunca em ocorrência solta.** `source_destination_taken` já aparecia em PROSA dentro da célula "Quando" de outra chave; um `grep` simples teria feito o C3 nascer com falso-verde — e guard que nasce verde por engano nunca é revisado.
> 3. **O comentário que descreve um grep quebra o grep que descreve** — terceira aparição desta classe (as outras duas na entrega de i18n). O comentário-contrato do `_testables` citava o próprio identificador e fazia a varredura devolver 2.
> 4. **O discriminador re-provado ensinou mais que o herdado.** Removendo o call site da guarda de `Sources`, os casos falham com `entity_duplicate_key` em vez de `source_destination_taken`: a constraint de banco ainda recusa, mas com o código genérico. É a prova de que as duas camadas do ADR-0030 são complementares, não redundantes — o que a DT afirmava sem demonstrar.

**Arquivos afetados:**
- `test/lib/support/csn.js` — **NOVO**: carga única do modelo compilado (`cds.load`) + SKIP 42 sem `@sap/cds`; helper **local** desta entrega, fora do padrão `test-*.js` para não virar suíte
- `test/lib/test-model-coverage.js` — **NOVO** (C1+C2+C4): classificação de entidades expostas, `@requires` em array nas operações, proibição da forma inerte de `@assert.unique`
- `test/lib/test-error-contract-sync.js` — **NOVO** (C3): paridade bidirecional `errors.js` ↔ `00_Contrato_de_Erro.md` §6 + call site real
- `test/lib/test-storage-boundary.js` — **NOVO** (C5): fronteira única do SDK do bucket como teste, não checklist
- `test/lib/test-env-registry.js` — **NOVO** (C6): toda env de `srv/` + `mtx/sidecar/lib/` registrada; 3 estratégias de extração
- `test/lib/test-service-unit.js` — **NOVO** (C7): units dos helpers de módulo de `srv/service.js` (ramos de erro incluídos)
- `srv/service.js` — só o bloco `module.exports._testables` após `srv/service.js:1771` (**fecho** do `cds.service.impl`; a abertura é `:239`)
- `docs/api/00_Contrato_de_Erro.md` — §6 ganha as famílias faltantes (motor/packs, `source_destination_taken`) + §6.3 "famílias reservadas"
- `docs/runtime/ENVIRONMENT_PARAMS.md` — **NOVO**: registro canônico de parâmetros de ambiente
- `package.json` — devDependency `c8` + script `test:coverage`
- `.github/workflows/ci.yml` — passo "Cobertura (informativo)" como **último do job**, depois de "Testes" (`:42-43`) e de "Compilar modelo CDS" (`:45-46`)
- `docs/debt/DIVIDAS_PENDENTES.md`, `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` — fechamento da `DT-CTX-SOURCE-UNIQUE-INERTE-01` pelo rito `/close-dt` (o C4 entrega a varredura que faltava), sobre a entrada **já reescrita ao resíduo** por [PLAN_CTX_MANUTENCAO_NORMAS](PLAN_CTX_MANUTENCAO_NORMAS.md)

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Harvest seletivo, nunca import** (master §1.5/P1): os moldes do Sentinel — `test-retention-coverage.js` (dirigido por `cds.load`, anti-vacuidade, mensagem acionável), `test-audit-catalog-doc-sync.js` (paridade doc↔código↔call-site, piso anti-vazio), `test-env-registry-completeness.js` (3 estratégias de extração), `test-entity-guard-lint.js` (teste-do-guard por mutação) — entram **reescritos** para o nosso runner node-puro | `grep -rn "sentinel/" test/ srv/` → 0 é item do checklist; nenhum caminho de arquivo da referência aparece em código |
| P2 | **Doutrina teste-do-guard** (regra de ouro: guarda E call site E teste discriminador): cada checker novo é **função pura** sobre corpus injetável, e a própria suíte contém o bloco que injeta a violação sintética e exige o FAIL — molde já vivo no repo em `test/lib/test-system-types.js:54-59` | Nenhum guard passa por vacuidade; reverter um guard quebra a própria suíte dele |
| P3 | **Contrato de suíte 0/42/FAIL e node puro** ([testing.md](../../standards/testing.md) §2/§4): suítes novas vivem em `test/lib/`, rodam com `node <arquivo>`, e as que precisam de `@sap/cds` (carga de CSN) saem com **42/SKIP** quando a dependência não está instalada — nunca FAIL por ambiente | O runner (`scripts/run-all-tests.js:54-69`) as descobre sozinho; `test/lib/support/` fica FORA do padrão `test-*.js` para não virar suíte |
| P4 | **Gate de cobertura INFORMATIVO no início** (decisão do operador nesta frente): o c8 mede e publica; **não** existe `--check-coverage` nem threshold bloqueante nesta entrega | Promover a bloqueante é decisão futura com baseline medida — registrada como resíduo, não como etapa |
| P5 | **Allowlist explícita, nunca silenciosa** (convenção `UNCHECKED_ALLOWLIST` da referência): toda exceção de guard vive em constante nomeada no topo da suíte, com justificativa por entrada; todas nascem **vazias** | Exceção nova exige editar a constante — o diff denuncia; guard não tem "buraco de conveniência" |
| P6 | **Invariante 11 respeitado por construção**: todo guard nasce com consumidor real (o `npm test` que o executa) e toda entrada de doc nova (registro de envs, famílias reservadas) tem o teste que a lê como consumidor | Nada PROJETADO neste PLAN; nenhum marcador `PENDENTE-CONSUMIDOR` necessário |
| P7 | **ADR-0029 intocado**: nenhuma mudança de conector, schema ou topologia; a malha protege a superfície autorizada existente | Escopo multitenant-only não é reaberto; nenhuma decisão estrutural nova ⇒ **sem ADR novo** |

### 0.1 Correção de premissa herdada

1. O registro da `DT-CTX-SOURCE-UNIQUE-INERTE-01` descreve um estado que a árvore já superou — re-medido em 2026-08-17: a anotação de **elemento** não existe em lugar nenhum do modelo (varredura pelo CSN: 0 ocorrências), e desde [PLAN_CTX_GUARDRAILS_CUD](PLAN_CTX_GUARDRAILS_CUD.md) a unicidade de `Sources.destinationName` tem **as duas camadas legítimas**: a forma de **entidade** (`db/schema.cds:156`, `@assert.unique: { destination: [destinationName] }`) e o guard de service (`recusaDestinationRepetida`, `srv/service.js:439`, chamado em `:480`), com o teste discriminador provado por mutação (`test/integration/test-systems.js:212-249` — `:212` declara "14a/14b/14d são DISCRIMINADORES"). O texto da DT nos registries está **mais conservador que a árvore** (ainda diz faltar o discriminador que já existe) — o rito `/close-dt` re-mede e a entrada na RESOLVIDA conta a verdade. O que a DT ainda pede de NOVO é **só a varredura anti-reincidência** — o C4 a entrega e habilita o fechamento.
2. "Cobertura indireta por 8 suítes de integração" (health-check) — re-medido em 2026-08-17: **9** suítes citam `MainService` (a onda acrescentou `test-error-locale`, `test-rule-motor` e outras). O fato relevante permanece: **nenhuma** é dedicada a `srv/service.js`.

---

## 1. Contexto

### 1.1 Estado atual

As regras transversais do produto estão escritas — e só escritas: a política de autorização vive num comentário exemplar (`srv/service.cds:11-27`: `@requires` sempre em **array** porque a forma string casa por substring; action usa `@requires`, nunca `@restrict`; `@readonly` só combina com `grant: 'READ'`); a fronteira do Object Store é um grep de checklist dentro de um comentário (`srv/lib/tenant-storage.js:10-12`); o contrato de erro exige entrada na tabela de famílias para cada chave nova (`srv/lib/errors.js:44-45`) sem nada que confira; os knobs de env têm leitor estrito (`positiveIntEnv`, `srv/service.js:163`; `readPositiveIntEnv`, `srv/lib/destinations.js:61-70`) mas registro espalhado (F6 em `docs/api/04_Extracao_e_Evidencia.md` `## 10. Parâmetros (env)` — `:225-239`; worker em `docs/runtime/job-queue.md:36-47`; ciclo de vida em `docs/runtime/lifecycle.md:38-41`) e sem índice único. O repo já tem guards estruturais fortes (`test-job-queue.js:74-127` sobre o próprio SQL; `test-system-types.js:36-60` catálogo×registry) — a malha existe, mas com **sete buracos nomeados** pelo health-check MCE×Sentinel de 2026-08-10/11 (`../temp/healthcheck-mce-vs-sentinel/`, fora do repositório, docs 03 §"Testes & guards" e 06 §"Candidato a PLAN C").

### 1.2 Problema

Divergir da prosa **não quebra nada hoje**: entidade nova expor-se sem `@restrict` passa; action nova com `@requires: 'Admin'` (string — check desligável por substring) passa; código de erro sem doc passa — e o inverso também: o §6 do contrato documenta **11 famílias genéricas sem nenhum emissor** (re-medido em 2026-08-17; eram 14 na concepção — [PLAN_CTX_GUARDRAILS_CUD](PLAN_CTX_GUARDRAILS_CUD.md) implementou `payload_property_unknown`, `entity_duplicate_key` e `entity_has_children`, que hoje estão nas tabelas do §6 **com emissor**, exatamente como coordenado) e ao mesmo tempo **11 códigos implementados e emitidos não estão em nenhuma tabela do §6** (re-medido: `cadence_below_floor`, `cadence_above_ceiling`, `overlap_exceeds_interval`, `rule_definition_invalid`, `rule_version_conflict`, `rule_version_not_found`, `rule_baseline_protected`, `rule_not_published`, `content_pack_not_found`, `content_pack_invalid` — documentados só em `01_Motor_de_Regras.md` — e `source_destination_taken`, que não aparece em **nenhum** doc de `docs/api/`). `@assert.unique` de elemento já enganou uma vez (a classe da `DT-CTX-SOURCE-UNIQUE-INERTE-01`) e nada impede a segunda. `SOURCE_CHECK_TIMEOUT_MS` **não aparece em nenhuma tabela de env** — só em prosa (`docs/api/05_Autorizacao_e_Onboarding.md:153`) e como placeholder de erro no contrato; quem quiser a lista dos knobs não a encontra junto com as demais. E `srv/service.js` (**2.041 linhas** após a onda, ~37 handlers) não tem suíte própria nem número de cobertura — o `ReferenceError` do `iss` em `destinations.js` (bug do health-check, **já corrigido**; o comentário-lápide em `destinations.js:333` conta a história) era exatamente um ramo de erro que ninguém media, e a **classe** continua sem medição.

### 1.3 Objetivo (verificável)

- `npm test` → **baseline vigente + 5 suítes novas, 0 FAIL**, e cada uma das mutações M-GC-1..6 (§5) faz a suíte correspondente **falhar nomeando o item**;
- `npm run test:coverage` → sumário c8 por arquivo de `srv/` impresso; passo "Cobertura (informativo)" visível no CI sem poder de veto;
- paridade exata **de conjuntos** (a contagem é medida na execução, nunca fixada): `Object.keys(MESSAGES)` (`srv/lib/errors.js:47-126` — ≥38; **42 medidos em 2026-08-17**, já com as chaves de [PLAN_CTX_GUARDRAILS_CUD](PLAN_CTX_GUARDRAILS_CUD.md) e [PLAN_CTX_OCP_MOTOR](PLAN_CTX_OCP_MOTOR.md)) ≡ códigos implementados nas tabelas do §6 do contrato, cada um com call site real em `srv/`; famílias sem emissor listadas SÓ em §6.3;
- `docs/runtime/ENVIRONMENT_PARAMS.md` com **todas as envs OWNED medidas no ato** (piso ≥20; **34 medidas em 2026-08-17** = 30 em `srv/` + 4 em `mtx/sidecar/lib/lifecycle.js`, já incluídas as da onda — a lista nominal está na §4.5) e o teste que o mantém.

---

## 2. Modelo de dados

**Sem schema change.** Nenhuma entidade, campo ou anotação de `db/schema.cds` muda — a malha apenas **lê** o modelo compilado.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Systems` | **Existente** | `db/schema.cds:138` |
| `Sources` (`@assert.unique` forma de entidade, entregue por [PLAN_CTX_GUARDRAILS_CUD](PLAN_CTX_GUARDRAILS_CUD.md)) | **Existente** | `db/schema.cds:156-157` |
| `RuleMatrices` (`@assert.unique` forma de entidade) | **Existente** | `db/schema.cds:239-240` |
| `MatrixNotificationTargets` (idem) | **Existente** | `db/schema.cds:340-341` |
| `Events` (`annotate … @assert.unique.idempotency`) | **Existente** | `db/schema.cds:415` |
| `Findings` (`annotate … @assert.unique.eventRuleMatrix`) | **Existente** | `db/schema.cds:484` |
| `MainService` (21 entidades expostas, 19 operações) | **Existente** | `srv/service.cds:30-451` |
| `loadModel()` e demais helpers de `support/csn.js` | **NOVA (criada neste PLAN)** | `test/lib/support/csn.js` |
| `module.exports._testables` | **NOVA (criada neste PLAN)** | `srv/service.js` (após o **fecho** `:2041`; a abertura do `cds.service.impl` é `:248`) |

> **Âncoras de `db/schema.cds`:** as linhas acima foram **re-medidas em 2026-08-17**, já com os deslocamentos da onda ([PLAN_CTX_RETENCAO_DADOS](PLAN_CTX_RETENCAO_DADOS.md) e [PLAN_CTX_GUARDRAILS_CUD](PLAN_CTX_GUARDRAILS_CUD.md) executaram — a constraint de `Sources` **entrou**, `:156`). A âncora estável continua o **nome da entidade**; a etapa 0 da §8 re-valida as linhas por nome antes de qualquer edição.

---

## 3. Arquitetura — decisões

### 3.1 Decisão central — guards dirigidos pelo CSN compilado, não por regex sobre o fonte `.cds`

| Critério | **A — CSN via `cds.load` (escolhida)** | B — regex sobre `db/schema.cds`/`service.cds` |
|---|---|---|
| Rename/refactor | detecta nas duas direções (o modelo é a verdade) | regex quebra calada ou casa comentário |
| Anotação herdada/composta | vê o valor efetivo pós-compilação | não resolve `annotate … with` |
| Custo | exige `@sap/cds` (SKIP 42 sem ele — P3) | roda em node puro |

**Opção B rejeitada** para C1/C2/C4 — regex sobre fonte casa comentário e perde `annotate`; é o mesmo racional do molde `test-retention-coverage.js` da referência ("dirigido pelo CSN, não por regex — detecta rename nas duas direções"). **Opção B escolhida deliberadamente** onde o alvo **é** fonte JS (C5, C6) e para o recorte do §6 do contrato (C3) — sempre com bloco discriminador (P2) provando que o padrão casa a violação.
**Invariante que protege a decisão A:** anti-vacuidade com pisos (valores re-medidos em 2026-08-17) — ≥15 entidades expostas (hoje 21), ≥12 operações (hoje 19), ≥4 constraints de forma de **entidade** vistas pelo C4 (hoje 5: `Sources`, `RuleMatrices`, `MatrixNotificationTargets`, `Events`, `Findings`), ≥30 chaves em `MESSAGES` (hoje 42), ≥20 envs OWNED (hoje 34). Corpus abaixo do piso = FAIL (o guard não pode passar lendo modelo vazio).

**Toda asserção numérica deste PLAN é PISO (`≥`), nunca igualdade.** A regra nasceu porque a onda ainda ia mudar a foto; a onda executou, a foto foi re-medida em 2026-08-17, e a regra fica — os pisos absorvem o drift futuro e a ETAPA 0 confirma os valores em vez de re-derivá-los. As paridades de **conjunto** (C3: implementados ≡ documentados; exclusividade das reservadas) continuam exatas; o que é piso é a **contagem**.

**Corpus × movimento da onda (REALIZADO — medição de 2026-08-17; todos os pisos são `≥`):**

| Corpus | Medido | Movimento da onda (realizado como previsto) | Piso asserido |
|---|---|---|---|
| `Object.keys(MESSAGES)` (`srv/lib/errors.js:47-126`) | **42** | [PLAN_CTX_GUARDRAILS_CUD](PLAN_CTX_GUARDRAILS_CUD.md) **+3** (`payload_property_unknown`, `entity_duplicate_key`, `entity_has_children`) · [PLAN_CTX_OCP_MOTOR](PLAN_CTX_OCP_MOTOR.md) **+1** (`notify_unknown_channel`) — 38 → 42 | ≥30 |
| `@assert.unique` de **entidade** (C4) | **5** | [PLAN_CTX_GUARDRAILS_CUD](PLAN_CTX_GUARDRAILS_CUD.md) **+1** em `Sources` (`db/schema.cds:156` — o ADR de unicidade aceitou) | ≥4 |
| Entidades expostas em `MainService` | **21** | [PLAN_CTX_OBSERVABILIDADE_WORKER](PLAN_CTX_OBSERVABILIDADE_WORKER.md) **+1** (`JobStatusSummary`, `@readonly` + `@restrict` com `grant:'READ'` — passa no C1) | ≥15 |
| Envs OWNED (registro do C6) | **34** | [PLAN_CTX_RETENCAO_DADOS](PLAN_CTX_RETENCAO_DADOS.md) **+3** (`RETENTION_*`) · [PLAN_CTX_OBSERVABILIDADE_WORKER](PLAN_CTX_OBSERVABILIDADE_WORKER.md) **+3** (`WORKER_TELEMETRY_*`, `WORKER_BACKLOG_*`) — `PORT` na `EXEMPT_INFRA` (§4.5); `NODE_ENV`: 0 leituras em `srv/`+sidecar, EXEMPT de 4 entradas basta | ≥20 |
| §6.3 famílias reservadas | **11 a listar** | [PLAN_CTX_GUARDRAILS_CUD](PLAN_CTX_GUARDRAILS_CUD.md) **−3** (as três ganharam emissor e já estão nas tabelas do §6 — `entity_duplicate_key` medida em `00_Contrato_de_Erro.md:152`) | ≥10 |
| Suítes descobertas pelo runner | **36** | +11 na onda; **+5 desta entrega → 41 esperadas** | baseline vigente + 5 novas, 0 FAIL |
| Linhas de `docs/api/00_Contrato_de_Erro.md` | **321** | §6.3 + tabela do motor (etapa 2 da §8) → ~350 | ≥250 |

Cada PLAN da onda acrescentou ao registro de envs e ao §6 do contrato **na sua própria janela**; este PLAN mede o resultado uma vez e o congela — a medição acima é o ponto de partida que a ETAPA 0 confirma.

### 3.2 Tabela de corrida

Não se aplica — nenhum caminho de **runtime** novo: todos os mecanismos deste PLAN rodam em tempo de teste/CI e não alcançam linha de dado que outro caminho grave.

### 3.3 C3 — corpus canônico da paridade de erros: §6 do `00_Contrato_de_Erro.md` + §6.3 de reservadas

- **Escolhida:** o §6 do contrato é a **única** fonte doc-side. A execução adiciona ao §6 a tabela de famílias do **motor de regras e packs** (os 10 códigos hoje só em `01_Motor_de_Regras.md`) e a linha `source_destination_taken` na tabela F7; os docs de domínio continuam detalhando uso, mas o teste não os varre. As famílias genéricas que **ainda** não tiverem emissor no momento da execução migram para uma subseção nova **§6.3 "Famílias reservadas — documentadas antes do emissor"** (tabela `| Chave | Consumidor previsto |`), que o teste lê como allowlist **exclusiva**: chave reservada que ganhar emissor (entrar em `MESSAGES`) obriga a sair da §6.3 — o teste força o movimento. São **11** (re-medido em 2026-08-17 — nenhuma ganhou emissor desde a concepção; [PLAN_CTX_GUARDRAILS_CUD](PLAN_CTX_GUARDRAILS_CUD.md) já implementou `payload_property_unknown`, `entity_duplicate_key` e `entity_has_children`, que estão nas tabelas de implementadas com call site): `field_cannot_be_empty`, `field_must_be_uuid`, `field_must_be_boolean`, `field_must_be_integer`, `field_max_length`, `field_immutable_on_update`, `field_url_payload_mismatch`, `payload_invalid_fields`, `entity_not_found`, `entity_not_owned_by_tenant`, `entity_state_changed`. **A lista é medida na execução, não copiada daqui** (piso ≥10).
- **Rejeitada — varrer todos os `docs/api/*.md`:** códigos aparecem em prosa e exemplos (o meu probe pegou até a tabela de status §3); recorte por arquivo único com região delimitada (`## 6.` → `## 7.`) e só linhas de tabela é parseável e estável.
- **Rejeitada — exigir só call site, sem doc:** perderia o drift inverso (doc fantasma), que é metade do molde `test-audit-catalog-doc-sync`.
- **Coordenação (CONFIRMADA na re-medição):** as reservadas de payload/duplicata/filhas (`payload_property_unknown`, `entity_duplicate_key`, `entity_has_children`) eram exatamente o que [PLAN_CTX_GUARDRAILS_CUD](PLAN_CTX_GUARDRAILS_CUD.md) (G1/G3/G4) emitiria — ele executou, adotou os três nomes e placeholders, e elas estão **implementadas e nas tabelas do §6 com call site** (medido: `entity_duplicate_key` em `00_Contrato_de_Erro.md:152`, 1 call site cada). A §6.3 nasce sem elas e o R4 abaixo não se materializa no dia 1. `notify_unknown_channel` chegou pelo mesmo caminho, por [PLAN_CTX_OCP_MOTOR](PLAN_CTX_OCP_MOTOR.md) (medido: `00_Contrato_de_Erro.md:179`).

### 3.4 C6 — doc-alvo do registro de envs: `docs/runtime/ENVIRONMENT_PARAMS.md` (NOVO)

`docs/runtime/` já é a casa da operação (`guide.md`, `job-queue.md`, `lifecycle.md`) e **não existe registro central**. Medido: o que há são **3 tabelas parciais** — worker em `docs/runtime/job-queue.md:36-43`, ciclo de vida em `docs/runtime/lifecycle.md:38-41`, F6 em `docs/api/04_Extracao_e_Evidencia.md` `## 10. Parâmetros (env)` (`:225-239`) — mais **prosa fora de tabela** (conector e notificação em `docs/runtime/job-queue.md:45,47`) e uma env que só existe em texto corrido, `SOURCE_CHECK_TIMEOUT_MS` (`docs/api/05_Autorizacao_e_Onboarding.md:153`). Nenhuma das três se declara canônica nem aponta para as outras: não há como responder "quais são os knobs do produto" sem ler o código. **Rejeitado** manter o registro espalhado por doc de domínio: foi o que produziu o buraco atual. O registro central referencia o doc de domínio (coluna própria), não o substitui. Escopo de varredura: `srv/**/*.js` + `mtx/sidecar/lib/**/*.js`; infra da plataforma (`VCAP_SERVICES`, `VCAP_APPLICATION`, `CF_INSTANCE_INDEX` e **`PORT`**, esta lida pelo health endpoint que [PLAN_CTX_OBSERVABILIDADE_WORKER](PLAN_CTX_OBSERVABILIDADE_WORKER.md) instalou) em lista EXEMPT nomeada com justificativa (BTP injeta; não são knobs do produto). Re-medido em 2026-08-17: as 4 entradas EXEMPT bastam — `NODE_ENV` tem 0 leituras no escopo varrido.

### 3.5 C7 — escopo honesto da suíte unitária + gate informativo

`srv/service.js` exporta **uma** coisa (`module.exports = cds.service.impl(...)`, `:248`); os helpers de módulo (`bearerOf` `:107`, `bearerPayload` `:115`, `tokenOf` `:126`, `subdomainOf` `:135`, `positiveIntEnv` `:163`, `toInstant` `:184`, `enumValues` `:194`, `buildDefinition` `:236` — re-medidos em 2026-08-17) são exatamente a camada onde mora a classe do bug `iss` (ramo de erro de infra sem teste) e são testáveis **sem refactor** via bloco `_testables` anexado ao export — precedente no próprio repo: `destinations.js:436` exporta `readPositiveIntEnv` para consumo cruzado. **Rejeitado** testar handlers unitariamente nesta entrega: exigiria o split em handler-modules (item H7 do health-check — refactor de fôlego, **resíduo declarado sem PLAN nesta onda**); a cobertura dos handlers continua com as suítes de integração e passa a ser **medida** pelo c8. **Rejeitado** gate bloqueante: sem baseline medida, qualquer threshold é chute — P4. O CI ganha passo informativo que roda `npm run test:coverage` como **último passo do job** — depois dos gates "Testes" (`.github/workflows/ci.yml:46`) e "Compilar modelo CDS" (`:49`, âncoras re-medidas em 2026-08-17), ambos intocados, para que nenhum passo informativo se interponha entre dois gates; o c8 alcança os subprocessos porque o runner repassa o ambiente (`scripts/run-all-tests.js:79`, `env: process.env` — o `NODE_V8_COVERAGE` do c8 é herdado).

### 3.6 Diagrama (ASCII)

```
corpus                    checker (função pura)            consumidor
──────                    ──────────────────────           ──────────
CSN (cds.load) ──┬──────► C1 entidades classificadas ──┐
                 ├──────► C2 operações @requires[]   ──┤
                 └──────► C4 @assert.unique inerte   ──┤
errors.js + §6 do doc ──► C3 paridade + call site    ──┼──► npm test (baseline
fonte srv/**/*.js ──────► C5 fronteira do bucket     ──┤    + 5 novas, 0/42/FAIL) ► CI
fonte + sidecar ────────► C6 envs × registro         ──┘
                                                          npm run test:coverage
srv/service.js _testables ► C7 units de helpers  ────────► (c8, INFORMATIVO)
cada checker ◄── bloco discriminador injeta violação sintética e exige FAIL (P2)
```

---

## 4. Implementação

### 4.1 `test/lib/support/csn.js` — NOVO (helper local desta entrega; ~60 linhas)

```js
'use strict';
// Carga ÚNICA do modelo compilado para os guards dirigidos pelo CSN.
// Contrato: exige @sap/cds instalado — quem não o tiver deve SKIPar (42).
// Helper LOCAL desta entrega: nenhum outro PLAN da onda o consome (os que
// carregam CSN executam antes e trazem o seu próprio cds.load).
// NÃO se chama test-*.js de propósito: o runner não pode descobri-lo como suíte.
let _model = null;
function tryRequireCds() { try { return require('@sap/cds'); } catch { return null; } }
function skipWithoutCds() {           // chamar no topo da suíte
  if (!tryRequireCds()) { console.log('SKIP: @sap/cds não instalado'); process.exit(42); }
}
async function loadModel() {          // cacheado por processo
  if (_model) return _model;
  const cds = require('@sap/cds');
  _model = cds.linked(await cds.load('*', { root: require('path').resolve(__dirname, '../../..') }));
  return _model;
}
function serviceEntities(m, service = 'MainService') {
  return Object.values(m.definitions).filter((d) => d.kind === 'entity' && d.name.startsWith(service + '.'));
}
function serviceOperations(m, service = 'MainService') {
  // Cobre as DUAS formas de CSN (defs próprios kind action|function E `actions`
  // aninhadas no def do service) — o shape varia entre versões do cds (R1).
  const top = Object.values(m.definitions).filter((d) =>
    (d.kind === 'action' || d.kind === 'function') && d.name.startsWith(service + '.'));
  const svc = m.definitions[service];
  const nested = svc && svc.actions ? Object.entries(svc.actions).map(([n, d]) => ({ name: `${service}.${n}`, ...d })) : [];
  const seen = new Set(top.map((d) => d.name));
  return top.concat(nested.filter((d) => !seen.has(d.name)));
}
function dbEntities(m, ns = 'mav.context.') {
  return Object.values(m.definitions).filter((d) => d.kind === 'entity' && d.name.startsWith(ns));
}
module.exports = { skipWithoutCds, loadModel, serviceEntities, serviceOperations, dbEntities };
```

### 4.2 `test/lib/test-model-coverage.js` — NOVO (C1 + C2 + C4; ~200 linhas)

Checkers puros recebem o modelo (real ou sintético — é assim que o discriminador injeta a violação). Papéis válidos lidos de `xs-security.json` (`role-templates[].name` → `{Viewer, Admin, TenantAdmin}`) — nunca duplicados à mão.

```js
const ENTITY_ALLOWLIST = Object.freeze({});     // nome exposto → justificativa (vazia — P5)
const OPERATION_ALLOWLIST = Object.freeze({});  // idem

function checkEntityClassification(entities, roles) {  // C1 — três regras da prosa de service.cds:11-27
  const v = [];
  for (const e of entities) {
    if (ENTITY_ALLOWLIST[e.name]) continue;
    const restrict = e['@restrict'];
    if (!Array.isArray(restrict) || restrict.length === 0)
      v.push(`${e.name}: entidade exposta SEM @restrict — classifique o acesso ` +
             `(grant/to explícitos) ou registre exceção justificada em ENTITY_ALLOWLIST`);
    else for (const r of restrict) {
      const to = [].concat(r.to ?? []);
      if (!r.grant || to.length === 0) v.push(`${e.name}: regra de @restrict sem grant/to explícitos ('to' omitido = any)`);
      to.filter((t) => !roles.includes(t)).forEach((t) => v.push(`${e.name}: papel '${t}' fora do xs-security.json`));
      if (e['@readonly'] && ![].concat(r.grant).every((g) => g === 'READ'))
        v.push(`${e.name}: @readonly com grant ≠ READ — o 405 dispara antes do 403 (prosa nº 3)`);
    }
  }
  return v;
}
function checkOperationRequires(ops, roles) {           // C2 — array SEMPRE (prosa nº 1 e 2)
  const v = [];
  for (const op of ops) {
    if (OPERATION_ALLOWLIST[op.name]) continue;
    const req = op['@requires'];
    if (req === undefined) v.push(`${op.name}: action/function SEM @requires — papel novo passaria batido`);
    else if (!Array.isArray(req)) v.push(`${op.name}: @requires em STRING — o runtime casa por substring (service.cds:16-18); use array`);
    else req.filter((r) => !roles.includes(r)).forEach((r) => v.push(`${op.name}: papel '${r}' fora do xs-security.json`));
    if (op['@restrict']) v.push(`${op.name}: @restrict em action é descartado/reescrito pelo runtime (service.cds:19-21) — use @requires`);
  }
  return v;
}
// CORPUS do C4 = dbEntities(m) — as entidades `mav.context.*`, NUNCA as projeções.
// Motivo: a anotação propaga para a projeção do MainService (contaria em dobro),
// e só o corpus de `db/` enxerga entidade NÃO exposta com @assert.unique de
// elemento — exatamente a classe que a DT quer proibir. Chamada: checkInertUnique(dbEntities(m)).
function checkInertUnique(entities) {                   // C4 — a classe da DT-CTX-SOURCE-UNIQUE-INERTE-01
  const v = []; let entityForm = 0;
  for (const e of entities) {
    if (Object.keys(e).some((k) => k.startsWith('@assert.unique.') || k === '@assert.unique')) entityForm++;
    for (const [el, def] of Object.entries(e.elements ?? {}))
      if (def && def['@assert.unique'] !== undefined)
        v.push(`${e.name}.${el}: @assert.unique de ELEMENTO é INERTE (não gera constraint — medido em 2026-08-10); ` +
               `use a forma de entidade ou guarda de service como em srv/service.js:353-380`);
  }
  return { violations: v, entityForm };                 // entityForm >= 4 = anti-vacuidade
}                                                       // (hoje 4: RuleMatrices, MatrixNotificationTargets, Events, Findings)
```

Blocos da suíte: (a) C1/C2 sobre `serviceEntities(m)`/`serviceOperations(m)` e **C4 sobre `dbEntities(m)`** → zero violações em todos; (b) anti-vacuidade (pisos do §3.1; `entityForm >= 4` — **piso, nunca igualdade**: [PLAN_CTX_GUARDRAILS_CUD](PLAN_CTX_GUARDRAILS_CUD.md) pode levá-lo a 5); (c) **discriminadores** — modelo sintético com entidade sem `@restrict`, action com `@requires: 'Admin'` string, action com `@restrict`, elemento com `@assert.unique: true` → cada checker acusa a linha certa; (d) service-level: `m.definitions.MainService['@requires']` é array (`service.cds:29`).

### 4.3 `test/lib/test-error-contract-sync.js` — NOVO (C3; ~150 linhas)

```js
const { MESSAGES } = require('../../srv/lib/errors.js');   // node puro — errors.js não tem deps
function docRegion(doc, from = /^## 6\./m, to = /^## 7\./m) { /* recorte §6 */ }
function tableCodes(region)    { /* linhas `| \`code\` |` iniciando tabela — só 1ª coluna */ }
function reservedCodes(region) { /* idem, mas SÓ dentro da subseção "### 6.3" */ }
function scanCallSites(files, keys) {
  // builder camelCase invocado (`sourceDestinationTaken(`) OU literal `'source_destination_taken'`
  // fora de srv/lib/errors.js — devolve Map chave → [arquivo:linha]
}
```

Asserções: (1) implementados ≡ documentados como **conjuntos** (`Object.keys(MESSAGES)` ≡ `tableCodes − reservedCodes`), com diff nominal nas duas direções na mensagem — a contagem é medida na execução, nunca fixada; (2) **todo** código implementado tem ≥1 call site em `srv/` (medido hoje: 38/38); (3) exclusividade: `reservedCodes ∩ Object.keys(MESSAGES)` = ∅ — reservada que ganhou emissor tem de migrar de tabela; (4) pisos anti-vazio: ≥30 implementados, **≥250 linhas no doc** (hoje **285**; ~317 após a §6.3 + a tabela do motor desta mesma etapa); (5) discriminadores: corpus sintético com chave implementada fora do doc, chave documentada sem impl, reservada com impl e chave sem call site → 4 FAILs nomeando chave e correção.

**Edições no `docs/api/00_Contrato_de_Erro.md` (mesma etapa, antes do teste entrar):** tabela nova "Famílias do **motor de regras e content packs** (F2/F5; consumidor: `01_Motor_de_Regras.md`)" com os 10 códigos medidos no §1.2; linha `source_destination_taken` na tabela F7 (espelhando o texto do guard `recusaDestinationRepetida`, `srv/service.js:439` — âncora nominal); §6.3 com as reservadas **que restarem na medição** (11 medidas em 2026-08-17 — as 3 de payload/duplicata/filhas já têm emissor por [PLAN_CTX_GUARDRAILS_CUD](PLAN_CTX_GUARDRAILS_CUD.md) e estão nas tabelas de implementadas), consumidor previsto "genérica — primeiro emissor leva".

**Fato pós-concepção (2026-08-17) — [ADR-0032](../../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md):** o inglês virou o idioma canônico — o texto de `MESSAGES` está em **inglês** e os bundles `_i18n/messages*.properties` existem com 59 chaves cada. **Zero impacto no C3**: a paridade dele é de **chaves e call sites**, nunca de texto. Fronteira com a suíte vizinha, para o executor não confundir os papéis: `test/lib/test-messages.js` guarda `MESSAGES` ↔ **bundles** (byte a byte com o base, diferença contra o `_pt`); o C3 guarda `MESSAGES` ↔ **doc §6** — complementares, sem sobreposição. Os 17 fragmentos `detail_*` dos bundles ficam FORA do C3 por construção (não são `error.code` e não entram em `MESSAGES` — contrato §5.1).

### 4.4 `test/lib/test-storage-boundary.js` — NOVO (C5; ~80 linhas)

```js
const TOKENS = /@aws-sdk|S3Client|putObject|getSignedUrl/;   // os 4 do checklist da F6 (tenant-storage.js:10-12)
const BOUNDARY = 'srv/lib/tenant-storage.js';                // único arquivo autorizado
const FILE_ALLOWLIST = Object.freeze({});                    // vazia (P5)
function scanBoundary(files) {                               // files: [{path, content}] — injetável
  return files.filter((f) => f.path !== BOUNDARY && !FILE_ALLOWLIST[f.path])
    .flatMap((f) => f.content.split('\n')
      .map((l, i) => (TOKENS.test(l) ? `${f.path}:${i + 1}: fala com o SDK do bucket fora do ponto único (ADR-0008)` : null))
      .filter(Boolean));
}
```

Blocos: (a) varredura real de `srv/**/*.js` → 0 violações (estado atual conferido: só `tenant-storage.js` referencia os tokens); (b) anti-vacuidade: `BOUNDARY` existe E contém os tokens (senão a fronteira mudou de lugar e o teste está apontando para o nada); (c) discriminador: arquivo sintético com `require('@aws-sdk/client-s3')` → flagrado com arquivo:linha. Comentário casa **de propósito** (comentário ensinando a chamar o SDK já é drift); exceção futura → allowlist nomeada.

### 4.5 `test/lib/test-env-registry.js` — NOVO (C6; ~130 linhas) + `docs/runtime/ENVIRONMENT_PARAMS.md` — NOVO

Três estratégias de extração — **nenhuma sozinha vê todas** (provado no corpus atual: E1 não vê `SOURCE_CHECK_TIMEOUT_MS`/`CONNECTOR_*` — leitura via helper, `check.js:61`, `destinations.js:74-79`; E2 não vê as diretas `janitor.js:66`/`digest.js:63,69`/`mail-channel.js:37,44`/`worker/index.js:31-36`; E3 é a única que vê as do sidecar, `mtx/sidecar/lib/lifecycle.js:24,157-163`):

```js
const E1 = /process\.env\.([A-Z][A-Z0-9_]+)/g;                       // leitura direta
const E2 = /(?:readPositiveIntEnv|positiveIntEnv)\(\s*'([A-Z][A-Z0-9_]+)'/g;  // helpers estritos
const E3 = /\benv\.([A-Z][A-Z0-9_]+)/g;                              // param `env = process.env` (sidecar)
const EXEMPT_INFRA = Object.freeze({ VCAP_SERVICES: 'binding BTP', VCAP_APPLICATION: 'runtime CF',
  CF_INSTANCE_INDEX: 'runtime CF', PORT: 'porta injetada pelo runtime CF — lida pelo health endpoint (PLAN_CTX_OBSERVABILIDADE_WORKER), não é knob do produto' });
```

**As três regexes rodam sobre o CONTEÚDO do arquivo, nunca linha a linha:** `CONNECTOR_DESTINATION_TIMEOUT_MS` é lida em chamada quebrada em duas linhas (`srv/lib/destinations.js:80-81`) e só o `\s*` atravessando o `\n` a vê — varredura por linha a perderia e o registro a acusaria como fantasma.

Asserções: união(E1∪E2∪E3 sobre `srv/**/*.js` + `mtx/sidecar/lib/**/*.js`) − EXEMPT ⊆ envs do registro (env fora → FAIL "registre em docs/runtime/ENVIRONMENT_PARAMS.md com default e consumidor"); inverso: linha do registro sem ocorrência no código = fantasma → FAIL; piso **≥20** OWNED (hoje 28; 34 depois das envs de [PLAN_CTX_RETENCAO_DADOS](PLAN_CTX_RETENCAO_DADOS.md) e [PLAN_CTX_OBSERVABILIDADE_WORKER](PLAN_CTX_OBSERVABILIDADE_WORKER.md) — §3.1); discriminador: fonte sintética com `process.env.FAKE_KNOB_X` → acusada.

**Registro** (`docs/runtime/ENVIRONMENT_PARAMS.md`): tabela `| Env | Default | Unidade | Consumidor | Doc de domínio |` com **todas as OWNED medidas no ato** (**34** em 2026-08-17 = 30 em `srv/` + 4 em `mtx/sidecar/lib/lifecycle.js`) — `CONNECTOR_HTTP_TIMEOUT_MS` (120000), `CONNECTOR_DESTINATION_TIMEOUT_MS` (min(30000, HTTP)), `SOURCE_CHECK_TIMEOUT_MS` (15000), `SOURCE_BUDGET_PAGES_PER_HOUR` (120), `JANITOR_GRACE_MINUTES` (30), `DIGEST_MAX_FINDINGS`, `DIGEST_EVERY_MINUTES`, `NOTIFY_MAIL_DESTINATION` (`SMTP_MAIL`), `NOTIFY_MAIL_FROM`, `NOTIFY_MAIL_TIMEOUT_MS` (30000), `WORKER_ENABLED` (true), `WORKER_POLL_INTERVAL_MS` (5000), `WORKER_REAPER_INTERVAL_MS` (60000), `WORKER_POLICY_INTERVAL_MS` (600000), `WORKER_LEASE_SECONDS` (60), `WORKER_BACKOFF_BASE_SECONDS` (30), `WORKER_TELEMETRY_INTERVAL_MS`, `WORKER_BACKLOG_WARN_SECONDS`, `WORKER_BACKLOG_WARN_COOLDOWN_SECONDS` (as 3 de [PLAN_CTX_OBSERVABILIDADE_WORKER](PLAN_CTX_OBSERVABILIDADE_WORKER.md)), `RETENTION_EVERY_HOURS`, `RETENTION_BATCH_SIZE`, `RETENTION_COUNTERS_MONTHS` (as 3 de [PLAN_CTX_RETENCAO_DADOS](PLAN_CTX_RETENCAO_DADOS.md)), `EXPORT_MAX_WINDOW_DAYS` (90), `EXPORT_MAX_RUNS_PER_DAY` (20), `PRESIGNED_TTL_SECONDS` (300), `EXPORT_PAGE_SIZE` (2000), `XLSX_MAX_ROWS_PER_FILE` (100000), `XLSX_MAX_ROWS_ABS` (1000000), `EVIDENCE_RETENTION_DAYS` (30), `CORPUS_RETENTION_DAYS` (= evidência), `PURGE_GRACE_DAYS_DEFAULT`, `PURGE_SWEEP_ENABLED`, `PURGE_SWEEP_INTERVAL_MS`, `PURGE_SWEEP_INITIAL_DELAY_MS` — defaults conferidos no código na execução (âncoras nominais); mais a seção EXEMPT com justificativa. Preâmbulo declara o teste como guardião ("linha nova aqui sem código, ou env nova sem linha aqui, quebram `test-env-registry`") e aponta as tabelas de domínio que ele passa a indexar (`job-queue.md`, `lifecycle.md`, `04_Extracao_e_Evidencia.md`).

### 4.6 `srv/service.js` — bloco `_testables` + `test/lib/test-service-unit.js` — NOVO (C7; ~145 linhas)

```js
// DEPOIS (srv/service.js, após :2041 — o FECHO do cds.service.impl, que abre em
// :248; âncoras re-medidas em 2026-08-17, nominais na execução; o bloco fica no
// escopo de módulo, NUNCA dentro do corpo do impl):
// Superfície DE TESTE dos helpers de módulo — não é API: nenhum código de
// produção pode importar daqui (o teste de fronteira é o próprio uso).
module.exports._testables = Object.freeze({
  bearerOf, bearerPayload, tokenOf, subdomainOf,
  positiveIntEnv, toInstant, enumValues, buildDefinition,
});
```

Suíte (SKIP 42 sem `@sap/cds` — o require de `service.js` puxa `cds` e as libs): `positiveIntEnv` estrito (`'90abc'`→default, `'12e5'`→default, `'0'`→default, negativo, válido — a classe do typo silencioso); `toInstant` (null/''/inválido→null, ISO válido); `bearerPayload` (sem header→null, token malformado→null, JWT b64url válido→claims — **sem** verificação de assinatura, contrato documentado `service.js:106-115`); `subdomainOf` (`zdn` presente/ausente); `buildDefinition` (regra simples → JSON canônico); `enumValues` — ramo de erro (type inexistente **lança** nomeando o type) com `cds.model` sintético injetado e restaurado. É a camada da classe do bug `iss`: helper de infra com ramo de erro nunca exercitado.

### 4.7 `package.json` + `.github/workflows/ci.yml` — cobertura informativa

```jsonc
// package.json — devDependencies: + "c8": "^10"
// scripts: + "test:coverage": "c8 --include 'srv/**' --reporter=text --reporter=text-summary node scripts/run-all-tests.js"
```

```yaml
# ci.yml — ÚLTIMO passo do job, depois de "Testes" (:42-43) E de
# "Compilar modelo CDS" (:45-46); os gates existentes ficam intocados e
# nenhum passo informativo se interpõe entre dois gates:
- name: Cobertura (informativo — não bloqueia; promover a gate exige baseline medida)
  run: npm run test:coverage
```

Sem `--check-coverage` (P4). O sumário por arquivo de `srv/` é o entregável; a baseline observada na execução entra na nota de fecho e alimenta a decisão futura de threshold.

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Verificação | Esperado |
|---|---|---|---|---|
| TC-GC-1 | C1 happy + guard | modelo real; sintético sem `@restrict`/`to` implícito/`@readonly` com grant `*` **e entidade com papel `Auditor`** (fora dos `role-templates`) | `node test/lib/test-model-coverage.js` | real: 0 violações, ≥15 entidades; sintético: FAIL nomeando entidade e regra da prosa, inclusive o papel inexistente |
| TC-GC-2 | C2 happy + guard | modelo real; sintético com `@requires` string, sem `@requires`, com `@restrict` em action **e action com `@requires: ['Auditor']`** (papel fora dos `role-templates` de `xs-security.json`, que só tem `Viewer|Admin|TenantAdmin`) | idem | real: ≥12 operações ok (hoje 19); sintético: **4 FAILs distintos** com a linha da prosa citada |
| TC-GC-3 | C3 paridade bidirecional | `errors.js` real × §6 real; 4 corpora sintéticos (impl s/ doc, doc s/ impl, reservada c/ impl, impl s/ call site) | `node test/lib/test-error-contract-sync.js` | real: conjuntos idênticos nas duas direções (≥38; a contagem sai do `MESSAGES` na hora), 100% com call site, ∩ reservadas = ∅; sintéticos: 4 FAILs nomeando a chave |
| TC-GC-4 | C4 forma inerte | modelo real via **`dbEntities(m)`** (`mav.context.*`, nunca as projeções); sintético com elemento `@assert.unique: true` | `test-model-coverage.js` bloco C4 | real: 0 inertes E `entityForm >= 4` (controle; hoje 4 — `RuleMatrices`, `MatrixNotificationTargets`, `Events`, `Findings`); sintético: FAIL citando a alternativa correta |
| TC-GC-5 | C5 fronteira do bucket | `srv/**/*.js` real; arquivo sintético com `@aws-sdk` | `node test/lib/test-storage-boundary.js` | real: 0 fora de `tenant-storage.js` + tokens presentes no boundary (anti-vacuidade); sintético: arquivo:linha |
| TC-GC-6 | C6 envs × registro | fonte real × registro novo; fonte sintética com env fantasma; linha órfã no registro | `node test/lib/test-env-registry.js` | real: **todas** as OWNED medidas ⊆ registro (≥20; 28 no tree de hoje, mais as da onda), 0 fantasmas; sintéticos: FAIL com instrução de registro |
| TC-GC-7 | C7 units + ramos de erro | `_testables` de `service.js` | `node test/lib/test-service-unit.js` | todos os ramos da §4.6 passam; `enumValues` de type inexistente LANÇA nomeando o type |
| TC-GC-8 | Retrocompatibilidade | suíte inteira | `npm test` | **baseline vigente + 5 suítes novas, 0 FAIL**, SKIPs só por ambiente; nenhuma suíte pré-existente alterada (baseline medida na execução — **36 em 2026-08-17**; esperado **41** ao fim) |

Mutações que provam os guards (executadas na bateria da execução, além dos discriminadores in-suite): M-GC-1 remover `@restrict` de `Systems` no `service.cds` → TC-GC-1 FAIL; M-GC-2 trocar `@requires: ['Admin']` por string em `publishRule` → TC-GC-2 FAIL; M-GC-3 remover a linha `source_destination_taken` recém-adicionada ao §6 → TC-GC-3 FAIL; M-GC-4 recolocar `@assert.unique` no elemento `destinationName` → TC-GC-4 FAIL; M-GC-5 plantar `getSignedUrl` em `srv/lib/job-queue.js` (revertido) → TC-GC-5 FAIL; M-GC-6 ler `process.env.KNOB_TESTE` em `srv/worker/loop.js` (revertido) → TC-GC-6 FAIL. Isolamento de tenant: não aplicável (nenhuma suíte toca dado de tenant).

### 5.2 Cadeia de observação

Não se aplica — nenhum efeito visível ao usuário nem persistência nova: o efeito é FAIL/PASS no `npm test` e sumário no CI, ambos já verificados nos cenários acima.

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Shape do CSN para actions varia com a versão do cds (defs próprios × `actions` aninhadas) | C2 passa em vazio (vacuidade) | `serviceOperations` cobre as duas formas (§4.1) + piso ≥12 operações como caso de CONTROLE — achar menos que isso é FAIL do harness, não do modelo |
| R2 | c8 não capturar subprocessos do runner | número de cobertura falso-baixo | mecanismo verificado no desenho (`run-all-tests.js:79` repassa `env`, `NODE_V8_COVERAGE` herda); a execução confere que `srv/service.js` aparece com % > 0 no sumário; se não capturar, o passo segue informativo (P4) e vira DT com o bloqueador medido |
| R3 | Falso-positivo de C5/C6 em comentário legítimo futuro | fricção em PR | decisão deliberada (comentário ensinando o padrão proibido também é drift) + allowlist nomeada por arquivo com justificativa (P5) |
| R4 | §6.3 virar estacionamento eterno de famílias nunca implementadas | doc promete o que não existe | as 3 reservadas com consumidor nomeado (payload/duplicata/filhas) já terão emissor por [PLAN_CTX_GUARDRAILS_CUD](PLAN_CTX_GUARDRAILS_CUD.md), que executa antes — a §6.3 nasce só com genéricas ("primeiro emissor leva"); a exclusividade do TC-GC-3 força a migração no dia em que o emissor nascer |
| R5 | Espelho de regex do C6 defasar quando surgir um 4º padrão de leitura de env | env invisível volta | o registro é bidirecional (fantasma também falha) + o discriminador documenta como adicionar estratégia; leitor de env novo deve reusar os helpers estritos existentes ([cap-backend.md](../../standards/cap-backend.md)) |
| R6 | Escopo crescer (suíte plena de handlers, DLQ, telemetria) | estourar o alvo de linhas | **resíduo declarado**: unit de handlers exige o split H7, refactor de fôlego **sem PLAN nesta onda**; DLQ/telemetria são de [PLAN_CTX_OBSERVABILIDADE_WORKER](PLAN_CTX_OBSERVABILIDADE_WORKER.md) (candidato E do health-check), que executa antes — fora deste PLAN |
| R7 | `_testables` ser importado por código de produção | acoplamento a superfície de teste | comentário-contrato no bloco + item de checklist (`grep -rn "_testables" srv/` → só a definição) |

---

## 7. Checklist

- [ ] Suítes novas descobertas pelo runner: `npm test` → **baseline vigente + 5 suítes novas, 0 FAIL** (a baseline é contada na execução, não pinada aqui — as 5 novas nomeadas no sumário); `node --check` limpo em cada arquivo novo
- [ ] Guarda E call site, por item: **C1/C2/C4** guarda `test/lib/test-model-coverage.js:<linha dos checkers>` E consumo `scripts/run-all-tests.js:54-69` (descoberta) E âncora protegida `srv/service.cds:11-27` / as 4 entidades com `@assert.unique` de forma de entidade em `db/schema.cds` (`RuleMatrices`, `MatrixNotificationTargets`, `Events`, `Findings` — linhas re-validadas por nome na etapa 0 da §8); **C3** guarda `test-error-contract-sync.js:<linha>` E corpus `srv/lib/errors.js:32-97` + `docs/api/00_Contrato_de_Erro.md` §6/§6.3; **C5** guarda `test-storage-boundary.js:<linha>` E fronteira `srv/lib/tenant-storage.js:10-12`; **C6** guarda `test-env-registry.js:<linha>` E registro `docs/runtime/ENVIRONMENT_PARAMS.md`; **C7** guarda `test-service-unit.js` E superfície `srv/service.js:<linha do _testables>`
- [ ] Cada suíte nova tem bloco de corpus sintético que **exige** violação — arquivo:linha do bloco registrado na entrega — e as mutações M-GC-1..6 rodadas com o FAIL colado e revertidas
- [ ] Paridade C3 no estado real: `grep -n "source_destination_taken" docs/api/00_Contrato_de_Erro.md` → ≥1 (0 em 2026-08-17); `grep -c "cadence_below_floor\|rule_baseline_protected\|content_pack_not_found" docs/api/00_Contrato_de_Erro.md` → ≥3; §6.3 existe com **≥10 linhas** (11 medidas em 2026-08-17 — as 3 de payload/duplicata/filhas já estão nas tabelas de implementadas por [PLAN_CTX_GUARDRAILS_CUD](PLAN_CTX_GUARDRAILS_CUD.md)); `wc -l docs/api/00_Contrato_de_Erro.md` → ≥250 (321 em 2026-08-17)
- [ ] Fronteira C5 no estado real: `grep -rn "putObject\|getSignedUrl\|S3Client\|@aws-sdk" srv/ --include="*.js" | grep -v tenant-storage` → 0
- [ ] Registro C6: `docs/runtime/ENVIRONMENT_PARAMS.md` com **≥34 linhas OWNED** (todas as medidas no ato; 34 no tree de 2026-08-17, lista nominal na §4.5) + seção EXEMPT com `PORT`; presentes `SOURCE_CHECK_TIMEOUT_MS`, `NOTIFY_MAIL_TIMEOUT_MS` e `SOURCE_BUDGET_PAGES_PER_HOUR` (`grep -c "SOURCE_CHECK_TIMEOUT_MS\|NOTIFY_MAIL_TIMEOUT_MS\|SOURCE_BUDGET_PAGES_PER_HOUR" docs/runtime/ENVIRONMENT_PARAMS.md` → ≥3)
- [ ] C7: `grep -rn "_testables" srv/` → só a definição em `service.js`, **no escopo de módulo** (após o fecho do `cds.service.impl`, não dentro dele); `grep -n "c8" package.json` → devDependency + script; `grep -n "Cobertura" .github/workflows/ci.yml` → 1 passo, **último do job**, depois de "Testes" e de "Compilar modelo CDS"; sumário c8 imprime `srv/service.js` com % > 0
- [ ] Harvest limpo: `grep -rn "sentinel/" test/ srv/` → 0 (P1)
- [ ] `DT-CTX-SOURCE-UNIQUE-INERTE-01` — já reescrita ao resíduo por [PLAN_CTX_MANUTENCAO_NORMAS](PLAN_CTX_MANUTENCAO_NORMAS.md) — fechada pelo rito `/close-dt` com a prova das **4 pernas re-medidas no ato** (valores de 2026-08-17; âncoras nominais): (1) forma de **elemento** ausente do modelo inteiro — a varredura TC-GC-4 é a trava anti-reincidência, a perna NOVA desta entrega; (2) forma de **entidade** presente (`db/schema.cds:156`, entregue por [PLAN_CTX_GUARDRAILS_CUD](PLAN_CTX_GUARDRAILS_CUD.md)) convivendo com a guarda de service `recusaDestinationRepetida` (`srv/service.js:439` + call site `:480`); (3) discriminador TC-F7-14a/14b/14d (`test/integration/test-systems.js:212-249`) já existente e provado por mutação naquela entrega; (4) o rito completo — o texto da DT nos registries está mais conservador que a árvore (diz faltar o discriminador que já existe), e a entrada na `RESOLVIDA` conta a verdade re-medida. Fora da `PENDENTES`/`CONSOLIDADA`, entrada na `RESOLVIDA`
- [ ] `npm run lint:docs` verde (INDEX regenerado por `npm run gen:index`; links novos válidos)

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | **Confirmar a medição de 2026-08-17** (§3.1) antes de qualquer edição — a etapa confirma, não re-deriva: âncoras por **nome** em `service.cds`/`errors.js`/`schema.cds`, fecho do `cds.service.impl` (`:2041`), shape dual do CSN das actions (R1 — confirmado na revisão: 19 top-level + 19 aninhadas, mesmo conjunto), `MESSAGES`=42, constraints de entidade=5, envs OWNED=34, baseline de suítes=36; divergência de valor = parada do §10.2 | leitura/grep, sem edição |
| 1 | Harness comum + suíte C1/C2/C4 com discriminadores (§4.1, §4.2) | `test/lib/support/csn.js`, `test/lib/test-model-coverage.js` |
| 2 | Contrato de erro: famílias motor/packs + `source_destination_taken` + §6.3 com as reservadas **que sobrarem na medição** (11 em 2026-08-17 — as 3 de payload/duplicata/filhas já implementadas por [PLAN_CTX_GUARDRAILS_CUD](PLAN_CTX_GUARDRAILS_CUD.md), `notify_unknown_channel` já entrada por [PLAN_CTX_OCP_MOTOR](PLAN_CTX_OCP_MOTOR.md)); depois a suíte C3 (§4.3) | `docs/api/00_Contrato_de_Erro.md`, `test/lib/test-error-contract-sync.js` |
| 3 | Fronteira do bucket como teste (§4.4) | `test/lib/test-storage-boundary.js` |
| 4 | Registro de envs (**todas as OWNED medidas na etapa 0** — 28 no tree de hoje, mais as da onda — + EXEMPT com `PORT`) e a suíte C6 (§4.5) | `docs/runtime/ENVIRONMENT_PARAMS.md`, `test/lib/test-env-registry.js` |
| 5 | Bloco `_testables` + suíte C7 (§4.6); c8 + script + passo do CI (§4.7) | `srv/service.js`, `test/lib/test-service-unit.js`, `package.json`, `.github/workflows/ci.yml` |
| 6 | Bateria consolidada: `npm test` (baseline vigente + 5 novas, 0 FAIL), mutações M-GC-1..6 com FAIL observado e revertidas, `npm run test:coverage` com baseline anotada | — |
| 7 | Sincronização: fechamento da DT já reescrita ao resíduo por [PLAN_CTX_MANUTENCAO_NORMAS](PLAN_CTX_MANUTENCAO_NORMAS.md), pelo rito `/close-dt` + `npm run gen:index` + `npm run lint:docs` | `docs/debt/*`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/INDEX.md` |

Estimativa: ~650 linhas de código+teste (helper 60 + suítes 200/150/80/130/145 + `_testables`/CI/package ~30) — dentro do alvo de 300–700 do [PLAN_GUIDE](../../process/PLAN_GUIDE.md) §6; docs (~130 linhas) fora da conta de código.

---

**§9 Frontend — não se aplica:** sem app UI5; a mudança é de testes, CI e documentação.
