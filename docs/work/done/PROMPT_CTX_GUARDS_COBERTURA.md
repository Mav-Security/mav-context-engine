# PROMPT — Malha de guards de cobertura dirigidos pelo modelo (CSN)

**Ref:** [`PLAN_CTX_GUARDS_COBERTURA.md`](PLAN_CTX_GUARDS_COBERTURA.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide; os snippets integrais dos checkers vivem nas §4.1–§4.7 do PLAN); [ADR-0008](../../architecture/adr/ADR-0008-isolamento-object-store-por-prefixo.md) (fronteira do Object Store que o C5 transforma em teste); [testing.md](../../standards/testing.md) (runner, contrato 0/42/FAIL, node puro em `test/lib/`); [contrato de erro](../../api/00_Contrato_de_Erro.md) §6 (corpus doc-side do C3); moldes vivos no repo: `test/lib/test-system-types.js:54-59` (bloco discriminador in-suite), `test/lib/test-job-queue.js` (guard estrutural sobre o próprio fonte), `scripts/run-all-tests.js:53-69` (descoberta `test/**/test-*.js`) e `:79` (`env: process.env` — herança do `NODE_V8_COVERAGE`).
**Pré-requisito:** a onda backend INTEIRA integrada — os 6 pares ([GUARDRAILS_CUD](PROMPT_CTX_GUARDRAILS_CUD.md), [RETENCAO_DADOS](PROMPT_CTX_RETENCAO_DADOS.md), [OCP_MOTOR](PROMPT_CTX_OCP_MOTOR.md), [OBSERVABILIDADE_WORKER](PROMPT_CTX_OBSERVABILIDADE_WORKER.md), [I18N_BACKEND](PROMPT_CTX_I18N_BACKEND.md), [MANUTENCAO_NORMAS](PROMPT_CTX_MANUTENCAO_NORMAS.md)) em `docs/work/done/` e seus efeitos verificados como **integrados** na ETAPA 0 (constraint de `Sources`, chaves novas de `MESSAGES`, envs novas, DT reescrita ao resíduo).
**Resultado:** `npm test` → **41 suítes, 0 FAIL** (36 da baseline de 2026-08-17 + 5 novas); cada mutação M-GC-1..6 derruba a suíte correspondente **nomeando o item violado**; `npm run test:coverage` imprime sumário c8 por arquivo com `srv/service.js` > 0%; CI com passo "Cobertura (informativo)" como último do job, sem poder de veto; `docs/api/00_Contrato_de_Erro.md` §6 com paridade bidirecional exata (42 implementados ≡ 42 documentados, ∩ com §6.3 = ∅) e `docs/runtime/ENVIRONMENT_PARAMS.md` com as 34 envs OWNED + teste guardião; `DT-CTX-SOURCE-UNIQUE-INERTE-01` fechada pelo rito e par arquivado.

**Criticidade:** NÃO-CRÍTICO — nenhum caminho de runtime novo: todos os mecanismos rodam em tempo de teste/CI (§3.2 do PLAN: tabela de corrida não se aplica); a única edição em `srv/` é o bloco `_testables`, inerte em produção. Seção `ATALHO DE VALIDAÇÃO PROFUNDA` removida conforme nota do template.

## Diretivas de Implementação

1. **Consistência de padrão** — Checkers são **funções puras sobre corpus injetável**, no molde de `test/lib/test-system-types.js:54-59` (o bloco discriminador injeta a violação sintética e exige o FAIL na MESMA suíte); suítes novas seguem o contrato 0/42/FAIL de [testing.md](../../standards/testing.md) §2 e rodam com `node <arquivo>`.
2. **Zero breaking changes** — Nenhuma suíte pré-existente alterada; nenhuma env nova; `srv/service.js` muda SÓ pelo bloco `_testables` no escopo de módulo (comportamento idêntico); os gates existentes do CI ("Testes" `.github/workflows/ci.yml:46`, "Compilar modelo CDS" `:49`) ficam intocados — o passo novo entra DEPOIS deles, sem `--check-coverage`.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em **2026-08-17**; o arquivo evolui — toda âncora é nominal e a ETAPA 0 fixa as linhas correntes.
4. **Validação de premissas externas** — Todo recurso citado é verificado na ETAPA 0 (`grep`/`ls`/`node`) antes da primeira linha de código; os valores esperados são os da medição de 2026-08-17 registrada no PLAN §3.1 — divergência é parada do §10.2.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — Nenhuma API nova de framework: `cds.load`/`cds.linked` já são usados por suítes do repo; o único contrato não-trivial (shape do CSN de actions) está MEDIDO na Diretiva 7 e coberto por dedup.
7. **Contrato de retorno de lib externa** — O CSN do `@sap/cds` 10.0.5 (medido em 2026-08-17) expõe as actions de serviço **nas DUAS formas ao mesmo tempo**: 19 defs top-level com `kind: 'action'|'function'` e nome `MainService.<op>` **e** as mesmas 19 aninhadas em `m.definitions.MainService.actions` — `serviceOperations()` (PLAN §4.1) une as duas formas e **deduplica por nome**, senão o C2 conta em dobro. Segundo contrato que controla fluxo: o c8 só alcança os subprocessos do runner porque `scripts/run-all-tests.js:79` repassa `env: process.env` (o `NODE_V8_COVERAGE` é herdado); remover esse repasse zeraria a cobertura em silêncio.
8. **Allowlist explícita, nunca silenciosa (P5)** — toda exceção de guard vive em constante nomeada `Object.freeze({...})` no topo da suíte, com justificativa por entrada; **todas nascem vazias**. Exceção nova = editar a constante (o diff denuncia).
9. **Pisos, nunca igualdade** — toda asserção de contagem é `≥` (anti-vacuidade); as paridades de **conjunto** do C3 são exatas. Corpus abaixo do piso = FAIL do harness, não do modelo.
10. **`test/lib/support/` fica FORA do padrão `test-*.js`** — o runner descobre `test/**/test-*.js` (`scripts/run-all-tests.js:53-69`); o helper não pode virar suíte.
11. **`_testables` é superfície DE TESTE, não API** — nenhum código de produção o importa; `grep -rn "_testables" srv/` → só a definição, para sempre (R7).
12. **Os 17 fragmentos `detail_*` ficam FORA do C3 por construção** — não são `error.code`, não entram em `MESSAGES` (contrato §5.1); o C3 pareia `Object.keys(MESSAGES)` com o §6, e `test/lib/test-messages.js` já guarda `MESSAGES` ↔ bundles ([ADR-0032](../../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md) — a paridade do C3 é de CHAVES, o idioma do texto é irrelevante).
13. **Harvest sem import (P1)** — os moldes da referência entram reescritos; `grep -rn "sentinel/" test/ srv/` → 0 ao final.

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

As sete regras transversais do produto vivem em prosa (comentários, checklists, tabelas de doc) e divergir delas não quebra nada hoje — o PLAN §1 mede os sete buracos. Esta entrega os transforma em **5 suítes executáveis** (C1..C7 agrupados) + registro central de envs + cobertura informativa no CI, e fecha a `DT-CTX-SOURCE-UNIQUE-INERTE-01` cujo único resíduo é a varredura anti-reincidência (C4). É o último PLAN da trilha backend: a foto de 2026-08-17 que ele congela já contém a onda inteira.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN atualizado e PROMPT redigidos em **2026-08-17**. Se a execução ocorrer >7 dias depois, re-rodar **todos** os checks e abortar/atualizar em divergência.

### 0.1 Pré-requisitos da onda integrados (não só presentes)

```bash
# constraint de Sources (GUARDRAILS_CUD) — existe E está integrada
grep -n "@assert.unique: { destination: \[destinationName\] }" db/schema.cds   # → :156
git log --oneline -1 -- db/schema.cds
git diff HEAD -- db/schema.cds | grep -q . && echo "WORKING TREE DIVERGE DE HEAD"
# chaves da onda em MESSAGES (GUARDRAILS +3, OCP_MOTOR +1)
node -e "const m=require('./srv/lib/errors.js').MESSAGES;for(const k of ['payload_property_unknown','entity_duplicate_key','entity_has_children','notify_unknown_channel'])if(!(k in m))throw new Error(k)" && echo OK
# envs da onda (RETENCAO +3, OBSERVABILIDADE +3) legíveis no fonte
grep -rn "RETENTION_EVERY_HOURS\|WORKER_TELEMETRY_INTERVAL_MS" srv/ --include="*.js" | head -2
# DT reescrita ao resíduo (MANUTENCAO_NORMAS) — entrada ⚠️ PARCIAL presente
grep -n "DT-CTX-SOURCE-UNIQUE-INERTE-01" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md docs/debt/DIVIDAS_PENDENTES.md
```

Se qualquer check não casa: **ABORTAR** — premissa do PLAN caiu. Se o working tree diverge de HEAD em arquivo-âncora: prosseguir com warning + finding (a entrega anterior desta janela ainda não foi integrada pelo operador — fato, não bloqueio).

### 0.2 Ancoragem no alvo — valores esperados = medição de 2026-08-17 (PLAN §3.1)

- [ ] `node -e "console.log(Object.keys(require('./srv/lib/errors.js').MESSAGES).length)"` → **42**
- [ ] Probe do CSN (colar em `node -e` ou arquivo descartável): carregar `cds.linked(await cds.load('*'))` e contar — entidades `MainService.*` → **21**; operações (top-level ∪ aninhadas, dedup por nome) → **19**; entidades `mav.context.*` com `@assert.unique` de **entidade** → **5** (`Sources`, `RuleMatrices`, `MatrixNotificationTargets`, `Events`, `Findings`); `@assert.unique` de **elemento** → **0**
- [ ] União E1∪E2∪E3 (regexes da §4.5 do PLAN, sobre CONTEÚDO) em `srv/**/*.js` + `mtx/sidecar/lib/**/*.js`, menos `{VCAP_SERVICES, VCAP_APPLICATION, CF_INSTANCE_INDEX, PORT}` → **34** envs OWNED
- [ ] `grep -c "test-" <(ls test/lib test/integration)` e `npm test` → baseline **36 pass, 0 fail** (registrar verbatim — só regressões contra ESTA baseline contam)
- [ ] `grep -n "@requires: \['Viewer'\]" srv/service.cds` → `:29` (service-level, forma array) · prosa das 3 decisões em `srv/service.cds:11-27`
- [ ] `grep -n "module.exports = cds.service.impl" srv/service.js` → `:248` · fecho `});` na última linha (`:2041`) · helpers `bearerOf:107 bearerPayload:115 tokenOf:126 subdomainOf:135 positiveIntEnv:163 toInstant:184 enumValues:194 buildDefinition:236`
- [ ] `grep -rn "putObject\|getSignedUrl\|S3Client\|@aws-sdk" srv/ --include="*.js" | grep -v tenant-storage` → **0** · tokens presentes em `srv/lib/tenant-storage.js:10-12`
- [ ] `grep -n "^## 6\.\|^## 7\." docs/api/00_Contrato_de_Erro.md` → §6 `:124`, §7 `:220` · `grep -c '^| `source_destination_taken`' docs/api/00_Contrato_de_Erro.md` → **0** (âncora de LINHA DE TABELA, 1ª coluna — o mesmo critério do `tableCodes`; contar ocorrência solta daria 1 por causa da referência cruzada em prosa na linha de `entity_duplicate_key`, `:152` — ver finding F1) · `grep -c "### 6.3" docs/api/00_Contrato_de_Erro.md` → **0**
- [ ] `node -e "console.log(require('./xs-security.json')['role-templates'].map(r=>r.name).join(','))"` → `Viewer,Admin,TenantAdmin`
- [ ] Símbolos NOVOS ainda ausentes: `ls test/lib/support docs/runtime/ENVIRONMENT_PARAMS.md` → não existem · `grep -c "_testables" srv/service.js` → 0 · `grep -c "c8" package.json` → 0

**Runtime:** n/a (only static) — etapa de leitura/medição; nenhum caminho de produção é exercitado (o `npm test` acima só registra a baseline do HEAD).

---

## ETAPA 1 — Harness CSN + suíte C1/C2/C4 (Complexidade: Alta)

**Arquivos:** `test/lib/support/csn.js` (NOVO), `test/lib/test-model-coverage.js` (NOVO)

Materializar o harness e os três checkers de modelo. **Código integral no PLAN §4.1 (helper, ~60 linhas) e §4.2 (checkers)** — copiar de lá, não reescrever de memória.

### 1.1 `test/lib/support/csn.js`

Implementar conforme PLAN §4.1: `skipWithoutCds()` (exit **42** sem `@sap/cds`), `loadModel()` (cacheado, `cds.linked(cds.load('*'))` com root no repo), `serviceEntities()`, `serviceOperations()` (**as duas formas do CSN, dedup por nome** — Diretiva 7), `dbEntities()`. Sem shebang, sem padrão `test-*.js` (Diretiva 10).

### 1.2 `test/lib/test-model-coverage.js`

Checkers puros conforme PLAN §4.2 — papéis lidos de `xs-security.json` (`role-templates[].name`), nunca duplicados à mão; `ENTITY_ALLOWLIST`/`OPERATION_ALLOWLIST` congeladas e **vazias**:

- **C1** `checkEntityClassification(entities, roles)` — as 3 regras da prosa de `service.cds:11-27`: sem `@restrict` = violação; regra sem `grant`/`to` explícitos = violação; papel fora dos role-templates = violação; `@readonly` com grant ≠ READ = violação.
- **C2** `checkOperationRequires(ops, roles)` — `@requires` ausente, em STRING (o runtime casa por substring), papel desconhecido, e `@restrict` em action (descartado/reescrito pelo runtime) = violações, cada uma citando a linha da prosa.
- **C4** `checkInertUnique(dbEntities(m))` — **corpus = entidades `mav.context.*`, NUNCA projeções** (anotação propaga e contaria em dobro; só o corpus de `db/` vê entidade não exposta): forma de **elemento** = violação nomeando a alternativa correta; devolve `entityForm` para anti-vacuidade.

Blocos da suíte: (a) corpus real → **0 violações** nos três; (b) anti-vacuidade: `entidades ≥15`, `operações ≥12`, `entityForm ≥4`, e `m.definitions.MainService['@requires']` é array; (c) **discriminadores** — modelo sintético com: entidade sem `@restrict`; entidade com papel `Auditor`; action com `@requires: 'Admin'` string; action sem `@requires`; action com `@restrict`; action com `@requires: ['Auditor']`; elemento com `@assert.unique: true` → **cada checker acusa a linha certa** (asserção sobre o texto da violação).

### Validação da Etapa 1

**Estática:**

- [ ] `node --check test/lib/support/csn.js test/lib/test-model-coverage.js` → limpo
- [ ] `grep -c "Object.freeze({})" test/lib/test-model-coverage.js` → **2** (allowlists vazias)
- [ ] `ls test/lib/support/ | grep -c "^test-"` → **0** (Diretiva 10)

**Runtime:**

- [ ] Comando: `node test/lib/test-model-coverage.js`
  Output esperado: exit **0**; imprime as contagens reais (`entidades=21 operações=19 entityForm=5`) e os blocos discriminadores acusando as violações sintéticas
- [ ] `npm test` → **37 pass, 0 fail** (36 baseline + esta)

**Após concluir:** documentar findings.

---

## ETAPA 2 — Contrato de erro §6 completo + suíte C3 (Complexidade: Média)

**Arquivos:** `docs/api/00_Contrato_de_Erro.md`, `test/lib/test-error-contract-sync.js` (NOVO)

### 2.1 Edições no doc (ANTES do teste entrar — o teste nasce contra o doc já corrigido)

1. Tabela nova no §6: **"Famílias do motor de regras e content packs (F2/F5)"** com os 10 códigos hoje só em `01_Motor_de_Regras.md` (`cadence_below_floor`, `cadence_above_ceiling`, `overlap_exceeds_interval`, `rule_definition_invalid`, `rule_version_conflict`, `rule_version_not_found`, `rule_baseline_protected`, `rule_not_published`, `content_pack_not_found`, `content_pack_invalid`) — texto de emissor/quando derivado dos call sites reais e do `01_Motor_de_Regras.md`, nunca inventado.
2. Linha `source_destination_taken` na tabela F7, espelhando o guard `recusaDestinationRepetida` (`srv/service.js:439` — âncora nominal).
3. Subseção **`### 6.3 Famílias reservadas — documentadas antes do emissor`** ao FIM do §6 (antes do `## 7.`): tabela `| Chave | Consumidor previsto |` com as famílias genéricas **que a medição do ato apontar sem emissor** (11 em 2026-08-17 — lista nominal no PLAN §3.3), consumidor "genérica — primeiro emissor leva". As linhas dessas chaves SAEM das tabelas de implementadas se lá estiverem.

### 2.2 `test/lib/test-error-contract-sync.js`

Node puro (`require` direto de `errors.js` — sem deps). Conforme PLAN §4.3: `docRegion` (recorte `^## 6\.` → `^## 7\.`), `tableCodes` (1ª coluna de linha de tabela com `` `code` ``), `reservedCodes` (idem, SÓ dentro de `### 6.3`), `scanCallSites` (builder camelCase invocado OU literal `'chave'`, fora de `srv/lib/errors.js`, sobre `srv/**/*.js`). Asserções: (1) `Object.keys(MESSAGES)` ≡ `tableCodes − reservedCodes` como **conjuntos**, diff nominal nas duas direções; (2) todo implementado com ≥1 call site; (3) `reservedCodes ∩ MESSAGES = ∅`; (4) pisos: implementados ≥30, doc ≥250 linhas, reservadas ≥10; (5) discriminadores — 4 corpora sintéticos (impl sem doc, doc sem impl, reservada com impl, impl sem call site) → 4 FAILs nomeando chave e correção.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "source_destination_taken\|cadence_below_floor\|content_pack_invalid" docs/api/00_Contrato_de_Erro.md` → ≥3 · `grep -c "### 6.3" docs/api/00_Contrato_de_Erro.md` → 1
- [ ] `node --check test/lib/test-error-contract-sync.js` → limpo

**Runtime:**

- [ ] Comando: `node test/lib/test-error-contract-sync.js`
  Output esperado: exit **0**; imprime `42 implementados ≡ 42 documentados · 42/42 com call site · reservadas=11 · ∩=∅` e os 4 FAILs sintéticos acusados
- [ ] `npm test` → **38 pass, 0 fail**

**Após concluir:** documentar findings.

---

## ETAPA 3 — Fronteira do bucket como teste (C5) (Complexidade: Baixa)

**Arquivos:** `test/lib/test-storage-boundary.js` (NOVO)

Conforme PLAN §4.4: `TOKENS = /@aws-sdk|S3Client|putObject|getSignedUrl/`, `BOUNDARY = 'srv/lib/tenant-storage.js'`, `FILE_ALLOWLIST` congelada vazia; `scanBoundary(files)` puro sobre `[{path, content}]` injetável. Blocos: (a) varredura real de `srv/**/*.js` → 0 violações; (b) **anti-vacuidade**: o BOUNDARY existe E contém os tokens (senão a fronteira mudou de lugar e o teste aponta para o nada); (c) discriminador: arquivo sintético com `require('@aws-sdk/client-s3')` → flagrado com `arquivo:linha`. Comentário casa **de propósito** (comentário ensinando o padrão proibido já é drift — R3).

### Validação da Etapa 3

**Estática:**

- [ ] `node --check test/lib/test-storage-boundary.js` → limpo · `grep -c "Object.freeze({})" test/lib/test-storage-boundary.js` → 1

**Runtime:**

- [ ] Comando: `node test/lib/test-storage-boundary.js` → exit **0**; real 0 violações, boundary com tokens, sintético flagrado com linha
- [ ] `npm test` → **39 pass, 0 fail**

**Após concluir:** documentar findings.

---

## ETAPA 4 — Registro de envs + suíte C6 (Complexidade: Média)

**Arquivos:** `docs/runtime/ENVIRONMENT_PARAMS.md` (NOVO), `test/lib/test-env-registry.js` (NOVO)

### 4.1 O registro

Tabela `| Env | Default | Unidade | Consumidor | Doc de domínio |` com as **34 OWNED** (lista nominal no PLAN §4.5; defaults conferidos NO CÓDIGO no ato — nunca copiados do PLAN) + seção **EXEMPT** com as 4 de infra (`VCAP_SERVICES`, `VCAP_APPLICATION`, `CF_INSTANCE_INDEX`, `PORT`) e justificativa por entrada. Preâmbulo declara o teste guardião ("linha nova aqui sem código, ou env nova sem linha aqui, quebram `test-env-registry`") e aponta as tabelas de domínio indexadas (`job-queue.md`, `lifecycle.md`, `04_Extracao_e_Evidencia.md`).

### 4.2 `test/lib/test-env-registry.js`

Conforme PLAN §4.5: as 3 regexes E1/E2/E3 rodando sobre o **CONTEÚDO** dos arquivos (nunca linha a linha — `CONNECTOR_DESTINATION_TIMEOUT_MS` é lida em chamada quebrada em `destinations.js:80-81`), escopo `srv/**/*.js` + `mtx/sidecar/lib/**/*.js`, `EXEMPT_INFRA` congelada com as 4 entradas. Asserções: união − EXEMPT ⊆ registro (env fora → FAIL com instrução "registre em docs/runtime/ENVIRONMENT_PARAMS.md com default e consumidor"); inverso: linha do registro sem ocorrência no código = **fantasma** → FAIL; piso ≥20 OWNED; discriminadores: fonte sintética com `process.env.FAKE_KNOB_X` → acusada; linha órfã sintética → acusada.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -c "SOURCE_CHECK_TIMEOUT_MS\|NOTIFY_MAIL_TIMEOUT_MS\|SOURCE_BUDGET_PAGES_PER_HOUR" docs/runtime/ENVIRONMENT_PARAMS.md` → ≥3
- [ ] Contagem de linhas OWNED da tabela → **34** · seção EXEMPT com 4 entradas justificadas

**Runtime:**

- [ ] Comando: `node test/lib/test-env-registry.js` → exit **0**; imprime `34 OWNED ⊆ registro · 0 fantasmas` e os discriminadores acusados
- [ ] `npm test` → **40 pass, 0 fail**

**Após concluir:** documentar findings.

---

## ETAPA 5 — `_testables` + suíte C7 + cobertura informativa (Complexidade: Média)

**Arquivos:** `srv/service.js`, `test/lib/test-service-unit.js` (NOVO), `package.json`, `.github/workflows/ci.yml`

### 5.1 Bloco `_testables`

Snippet do PLAN §4.6, **após o fecho `});` do `cds.service.impl` (`:2041`), no escopo de módulo** — nunca dentro do corpo do impl: `Object.freeze({ bearerOf, bearerPayload, tokenOf, subdomainOf, positiveIntEnv, toInstant, enumValues, buildDefinition })`, com o comentário-contrato ("superfície DE TESTE — nenhum código de produção importa daqui").

### 5.2 `test/lib/test-service-unit.js`

SKIP 42 sem `@sap/cds` (o require de `service.js` puxa cds e as libs). Casos do PLAN §4.6: `positiveIntEnv` estrito (`'90abc'`→default, `'12e5'`→default, `'0'`→default, negativo→default, válido→número); `toInstant` (null/`''`/inválido→null, ISO válido→instante); `bearerPayload` (sem header→null, token malformado→null, JWT b64url válido→claims, **sem** verificação de assinatura); `subdomainOf` (`zdn` presente/ausente); `buildDefinition` (regra simples → JSON canônico); `enumValues` — **ramo de erro**: type inexistente **lança** nomeando o type, com `cds.model` sintético injetado e restaurado em `finally`.

### 5.3 Cobertura

`package.json`: devDependency `"c8": "^10"` + script `"test:coverage": "c8 --include 'srv/**' --reporter=text --reporter=text-summary node scripts/run-all-tests.js"`. `.github/workflows/ci.yml`: passo `Cobertura (informativo — não bloqueia; promover a gate exige baseline medida)` com `run: npm run test:coverage`, como **último passo do job**, depois de "Testes" (`:46`) e "Compilar modelo CDS" (`:49`) — nenhum passo informativo entre dois gates, sem `--check-coverage` (P4).

### Validação da Etapa 5

**Estática:**

- [ ] `grep -rn "_testables" srv/` → **só** a definição em `service.js`, após o fecho do impl · `node --check srv/service.js` → limpo · `npx cds compile srv` → exit 0
- [ ] `grep -n "c8" package.json` → devDependency + script · `grep -n "Cobertura" .github/workflows/ci.yml` → 1 passo, último do job

**Runtime:**

- [ ] Comando: `node test/lib/test-service-unit.js` → exit **0**, todos os ramos passando; `enumValues('TypeInexistente')` lança nomeando o type
- [ ] Comando: `npm run test:coverage` → sumário c8 imprime `srv/service.js` com **% > 0** (anotar a baseline observada na tabela de findings — ela alimenta a decisão futura de threshold)
- [ ] `npm test` → **41 pass, 0 fail**

**Após concluir:** documentar findings.

---

## ETAPA 6 — Bateria consolidada + prova por mutação (Complexidade: Média)

**Arquivos:** somente execução (mutações revertidas por edição).

Rodar a suíte inteira e provar que cada guard morde. **Revert por edição com `git hash-object` conferido antes/depois** (arquivos novos não estão na árvore — `git checkout` é no-op e `git diff` não ancora; a igualdade de hash é a prova do revert).

| # | Mutação (reverter após cada) | Caso que TEM de falhar |
|---|---|---|
| M-GC-1 | remover `@restrict` de `Systems` em `srv/service.cds` | TC-GC-1 (`test-model-coverage`) |
| M-GC-2 | trocar `@requires: ['Admin']` por string em `publishRule` | TC-GC-2 (`test-model-coverage`) |
| M-GC-3 | remover a linha `source_destination_taken` recém-adicionada ao §6 | TC-GC-3 (`test-error-contract-sync`) |
| M-GC-4 | recolocar `@assert.unique` no **elemento** `destinationName` de `Sources` | TC-GC-4 (`test-model-coverage`, bloco C4) |
| M-GC-5 | plantar `getSignedUrl` em `srv/lib/job-queue.js` | TC-GC-5 (`test-storage-boundary`) |
| M-GC-6 | ler `process.env.KNOB_TESTE` em `srv/worker/loop.js` | TC-GC-6 (`test-env-registry`) |

**Runtime (obrigatória):**

- [ ] `npm test` → **41 pass, 0 fail, SKIPs só por ambiente** — colar o sumário verbatim; nenhuma suíte pré-existente alterada (diff da baseline da ETAPA 0 = só as 5 novas)
- [ ] Cada M-GC-x → exit 1 **nomeando o item violado** (colar 1 linha do FAIL de cada); hash do arquivo idêntico após o revert
- [ ] `npm run lint` → 0 erros · `npm run lint:docs` → exit 0

**Após concluir:** documentar findings.

---

## ETAPA 7 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/INDEX.md`, este PROMPT + PLAN associado.

Última etapa, sempre. **Operações git NUNCA são etapa** — são exclusivas do operador humano; o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 7.1 Fechar `DT-CTX-SOURCE-UNIQUE-INERTE-01` pelo rito (ordem do DT_GUIDE §4.2)

As 3 portas **re-medidas no ato**, com as 4 pernas do PLAN §7: (1) forma de elemento ausente do modelo inteiro + varredura TC-GC-4 ativa (a trava anti-reincidência — a perna NOVA); (2) forma de entidade (`db/schema.cds:156`) + guarda `recusaDestinationRepetida` + call site (âncoras nominais re-medidas); (3) discriminador TC-F7-14a/14b/14d já provado por mutação; (4) suíte 41/0 + a prova de runtime desta entrega. Então, **na ordem**: entrada na `RESOLVIDA` primeiro (seção dedicada a este PROMPT, com data, `arquivo:linha` de guarda E call site, teste discriminador e prova em runtime — o texto da DT nos registries está mais conservador que a árvore, a RESOLVIDA conta a verdade re-medida); conferir contrapartida; **REMOVER** (nunca tachar) da `CONSOLIDADA` (seção §F7 e índice, contagens atualizadas) e da `PENDENTES` (linha + contagem do heading).

### 7.2 Dívidas novas residuais

Registrar nos DOIS registries no mesmo ato, se a execução as criar (candidatas já previstas no PLAN: promover c8 a gate bloqueante com a baseline medida — resíduo declarado, entra como DT nova só se o operador quiser rastreá-la; unit de handlers exige o split H7 — resíduo declarado SEM DT, decisão registrada no PLAN §3.5/R6).

### 7.3 Arquivamento do par (somente com as 3 portas atravessadas e nenhuma `DT-VALIDATION-RUNTIME-PENDING-*` ativa)

```bash
mv docs/work/PROMPT_CTX_GUARDS_COBERTURA.md docs/work/done/
mv docs/work/PLAN_CTX_GUARDS_COBERTURA.md   docs/work/done/
```

Nota de fecho no PLAN (blockquote `✅ EXECUTADO E VALIDADO` com o entregue, as contagens e o que a execução ensinou; `Status` → `Executado`); links cruzados: `grep -rln "work/PROMPT_CTX_GUARDS_COBERTURA\|work/PLAN_CTX_GUARDS_COBERTURA" docs/ srv/ test/ | grep -v "/done/"` → trocar cada hit para `done/`; `npm run gen:index` + `npm run lint:docs`.

### Validação da Etapa 7

- [ ] `grep -r "DT-CTX-SOURCE-UNIQUE-INERTE-01" docs/debt/` → **0** · `grep -c "DT-CTX-SOURCE-UNIQUE-INERTE-01" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥1
- [ ] `grep -n "~~" docs/debt/DIVIDAS_PENDENTES.md docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 0 (nada tachado)
- [ ] `ls docs/work/PROMPT_CTX_GUARDS_COBERTURA.md` → não existe · par presente em `done/` · links antigos → 0
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador; baseline 36 registrada) | Baixa | somente leitura |
| 1 | Harness `support/csn.js` + suíte C1/C2/C4 com discriminadores | Alta | `test/lib/support/csn.js`, `test/lib/test-model-coverage.js` |
| 2 | Contrato §6 (motor/packs + `source_destination_taken` + §6.3) + suíte C3 | Média | `docs/api/00_Contrato_de_Erro.md`, `test/lib/test-error-contract-sync.js` |
| 3 | Fronteira do bucket como teste (C5) | Baixa | `test/lib/test-storage-boundary.js` |
| 4 | Registro de envs (34 OWNED + EXEMPT) + suíte C6 | Média | `docs/runtime/ENVIRONMENT_PARAMS.md`, `test/lib/test-env-registry.js` |
| 5 | `_testables` + suíte C7 + c8 + passo do CI | Média | `srv/service.js`, `test/lib/test-service-unit.js`, `package.json`, `.github/workflows/ci.yml` |
| 6 | Bateria consolidada + mutações M-GC-1..6 (revert por hash) | Média | somente execução |
| 7 | Fechamento da DT pelo rito + sync de registries + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7. As etapas 1–5 são independentes entre si (cada suíte nasce sozinha), mas a ordem acima segue o PLAN §8 e mantém o `npm test` verde a cada fecho de etapa; 6 e 7 exigem tudo anterior.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F6 | 7 | Baixa | **Inconsistência pré-existente no índice da CONSOLIDADA:** a linha do §8 declarava `3` DTs ativas enquanto a seção continha **5** (a contagem não foi atualizada quando `DT-CTX-REVERT-PACK-GUARD-01` nasceu, na janela do i18n). Não introduzida por esta execução — `git diff HEAD` confirma | Baixo, mas corrosivo: o índice é o que se lê para dimensionar a dívida, e um número que não bate treina a ignorá-lo | Corrigida no ato para o valor real pós-remoção: **4 (1 represada)**. A contagem da PENDENTES (`3 → 2` na seção "Acionável agora") estava correta e foi atualizada normalmente |
| F7 | 7 | Info | O check da FASE 5 do rito (`grep -n "~~"` nos registries ativos → 0) acusou **1 ocorrência**, em `DIVIDA_TECNICA_CONSOLIDADA.md:55`. Investigado: é pré-existente (está no HEAD) e **legítimo** — não é DT tachada, é um *comando* tachado dentro do campo "Gatilho" de outra DT, documentando que o glob antigo (`ls docs/work/done/PROMPT_CTX_FILA*.md`) nunca casaria e foi reescrito | Nenhum: o invariante que o check protege ("DT se remove, não se tacha") está intacto — o diff desta execução nos registries tem só remoções | Nenhuma ação. O check é um instrumento rombudo: pega qualquer `~~`, inclusive uso editorial correto. Fica o registro para quem o rodar de novo não gastar o mesmo tempo investigando |
| F4 | 5 | Info | O comentário-contrato que escrevi para o bloco `_testables` **citava o grep do próprio identificador**, fazendo `grep -rn "_testables" srv/` devolver 2 — a mesma armadilha que mordeu na entrega de i18n (menção em prosa contando como ocorrência). O checklist exige 1 | Nenhum funcional; o checklist é que ficaria impossível de cumprir literalmente, e a saída fácil seria afrouxá-lo | Comentário reescrito sem repetir o identificador. `grep -rn "_testables" srv/` → **1**, só a definição em `srv/service.js:2063` |
| F5 | 5 | Info | **R2 não se materializou:** o c8 alcança os subprocessos do runner. Medido: `All files 96.44%` de statements com as 41 suítes, e `srv/service.js` com **95.45%** de linhas / 79.02% de branches | Positivo — a herança do `NODE_V8_COVERAGE` via `env: process.env` (`scripts/run-all-tests.js:79`) está provada, e o passo do CI mede de verdade em vez de reportar zero | Nenhuma ação. Baseline anotada para a decisão futura de threshold (P4): statements 96.44%, branches 80.94%, functions 95.64% |
| F3 | 4 | Baixa | O registro de envs (§4.1 da etapa) previa `PURGE_GRACE_DAYS_DEFAULT` com default documentável; medido no código, `mtx/sidecar/lib/lifecycle.js:24` **não tem default literal** — a carência vem do override por tenant em `TenantSettings` e, na falta dele, de constante interna do módulo | Nenhum: o registro precisa dizer a verdade, e "sem default no código" é a verdade. A linha registra isso explicitamente em vez de inventar um número | Linha da tabela OWNED redigida com "— (sem default no código; o override por tenant em `TenantSettings` tem precedência)" |
| F2 | 4 | **Média** | A estratégia **E3 prescrita pelo PLAN §4.5** (`/\benv\.([A-Z][A-Z0-9_]+)/g`) casa **dentro** de `process.env.X` — o `\b` bate entre o ponto e o `e` —, tornando-a **superconjunto de E1**. Medido: E3 solto via 21 das 34 envs e E1 nenhuma exclusiva. A promessa "nenhuma estratégia sozinha vê todas" era decorativa para E1, que podia ser removida sem nenhum teste reclamar — e aí as `process.env` diretas sairiam do radar em silêncio | Alto se explorado: com E1 removida por parecer redundante, `JANITOR_GRACE_MINUTES`, `DIGEST_*`, `NOTIFY_MAIL_*` e as `WORKER_*` deixariam de ser cobradas pelo registro | E3 estreitada com lookbehind (`/(?<!process\.)\benv\./`) ao seu propósito declarado (o sidecar, que recebe `env = process.env` como parâmetro). **União inalterada: 34 = 34**, verificado antes de aplicar; agora E1=17, E2=13, E3=4 exclusivas. Caso novo na suíte cobra que as três continuem carregando peso próprio |
| F1 | 0 | Baixa | O check pinado `grep -c "source_destination_taken"` esperava **0** e mediu **1**: a chave aparece como **referência cruzada em prosa** na coluna "Quando" da linha de `entity_duplicate_key` (`docs/api/00_Contrato_de_Erro.md:152`), não como linha de tabela própria. A premissa do PLAN ("não aparece em nenhum doc de `docs/api/`") é imprecisa nessa borda; a premissa OPERANTE (não existe família própria no §6) **se confirma**: `grep -c '^| \`source_destination_taken\`'` → 0 | Nenhum no desenho — o `tableCodes` do C3 já ancora na 1ª coluna de linha de tabela (PLAN §4.3), então a menção em prosa nunca contaria como "documentado". Risco real era o inverso: um checker que buscasse ocorrência solta nasceria com falso-verde | Check da ETAPA 0 reescrito com a âncora de linha de tabela (mesmo critério do checker); `tableCodes` implementado com `^\|\s*\`code\`` obrigatoriamente. Sem mudança de escopo |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | *nenhuma prevista; residuais declarados sem DT no PLAN §3.5/R6* | — | — |
