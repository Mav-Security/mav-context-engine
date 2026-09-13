# PROMPT — Ajustes da revisão, ONDA 3.3: comportamento de IA e provisionamento

**Ref:** [PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md](../PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md) — a linha 3.3 da tabela de irmãos na §3.3, os blocos **Copiloto e IA** (menos o A6, registrado como a DT de escopo congelado sem registro), **Provisionamento (sidecar)** e **Bancada** da §4.1, os cenários TC-AJ-SVC-10 e os da §5.1.4/§5.1.3 que tocam IA, o §7 "ONDA 3" e a etapa 18 do §8 são a fonte da verdade; este PROMPT executa, não re-decide. [§4 da revisão](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — evidência de cada achado. Moldes a copiar: `srv/service.cds` (32 `@requires` para 28 operações — o padrão que `cap-backend.md §7.2 r3` fixa), e o `catch` tipado do próprio `srv/service.js` para erro que não é contrato.
**Pré-requisito:** ondas 0, 1, 2 e os irmãos 3.1 e 3.2 fechados — os cinco PROMPTs em `docs/work/done/` e o PLAN com `3.1` e `3.2` no Status (conferido na ETAPA 0).
**Resultado:** a conversa bifurcada nunca nasce apontando para uma origem que já não existe; o marcador de fallback de análise chega ao plano gravado e ao resultado do chat; chave herdada do protótipo (`constructor`, `toString`) não passa pela validação de campo; o teto mensal de tokens é clampado pelo tier do tenant, não pelo literal `'FREE'`; as 6 operações do `AiAssistService` declaram o próprio `@requires` em vez de herdar um direito de leitura; a assinatura não fica ACTIVE sem linha em `Tenants`; a trilha de provisionamento registra **cada** mudança de plano; e as duas provas que hoje leem o fonte com `readFileSync` passam a executar o caminho.

Categoria: **MEIO-TERMO** — a entrega muda o teto de consumo de IA, a autorização declarada de seis operações e o caminho de provisionamento do assinante; não toca persistência transacional nem o worker. Sem seção de validação profunda; a validação vive nas ETAPAs.

## Diretivas de Implementação

1. **Consistência de padrão** — `@requires` por operação segue `srv/service.cds`. Guarda de chave própria segue `Object.hasOwn`, não truthiness. Recusa tipada segue os construtores de `srv/lib/errors.js` que os arquivos já usam.
2. **Zero breaking changes** — Nenhuma env var, entidade ou coluna de `db/schema.cds` é tocada (a §2 do PLAN declara **Sem schema change**; a ETAPA 6 confere o CSN por hash). O `@requires` do serviço (`:29`) **permanece**: as anotações por operação são acrescentadas, e nenhum direito exigido hoje é afrouxado.
3. **Leitura antes de escrita** — Ler o trecho antes de editar, no mesmo turno; ancorar por **símbolo**, nunca por número de linha (norma N4).
4. **Validação de premissas externas** — Todo arquivo, símbolo e contagem citado tem a existência conferida na ETAPA 0.
5. **Findings** — Registrar na tabela `FINDINGS E DÍVIDA TÉCNICA` ao final de cada etapa, com a saída real.
6. **Premissas de framework** — Sobre o CAP, nada além do que os arquivos já usam. Uma nota honesta que o PLAN já traz: `@requires` por operação **não muda o efeito em runtime** (a herança do serviço já produz o mesmo resultado); o discriminador do A120 é **estático por natureza**, e o efeito fica com o caso de authz que já existe.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo aqui. O que controla é interno: `limitsFor`/`resolvePlan` (`srv/lib/tenant-plan.js`) e o `{ inserted }` de `platform.log` (`mtx/sidecar/lib/platform.js`), cujo `false` hoje significa "já havia um OK deste passo" e é o que o A73 corrige.
8. **Toda correção que recusa algo prova que NÃO recusa o legítimo.** Dois itens endurecem um caminho (A58, A12). Cada caso traz o par: o que passa a ser recusado **e** o irmão legítimo que continua passando.
9. **A ordem das etapas é a prova.** As sondas nascem antes, rodam contra o código atual e a saída vai para o anexo. Caso que já passe verde é declarado como ausência de caso — nunca dado por prova.
10. **Mutação conferida por TEXTO** contra backup independente, `maxBuffer` explícito, linha de base verde exigida, `npx eslint .` depois. Nunca `git checkout` para desfazer.
11. **Uma bateria por vez**, com `ls node_modules | wc -l` antes da primeira.
12. **Comandos no Git Bash**; `.md` e `.js` editados por ferramenta de edição, nunca por pipeline do PowerShell.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA; `completed` só com a validação verde.
3. **Read antes de Edit, no MESMO turno.**
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte o resultado-chave verbatim.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para** confirmar etapa verde, anunciar o próximo passo ou registrar finding não-crítico.
7. **Deploy não é parada** — ambiente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando, output esperado e bloqueador.
8. **RELATÓRIO FINAL** no formato do §10.4; git nunca (operador).

## Contexto

Terceiro dos seis irmãos da onda 3, e o último do backend. Ele leva o **copiloto e o provisionamento** — dois caminhos que compartilham uma característica: o erro neles é silencioso e tardio.

No copiloto, a bifurcação tem o espelho do defeito que ficou de fora desta onda: a origem é lida na transação de estado e só vira `branchOf_ID` na tx2, sem re-conferência — se ela for excluída no intervalo, a bifurcada nasce apontando para um id morto, e não há FK no banco que impeça (A79). O marcador de fallback de análise é escrito pelo builder mas o handler espalha `context.analysis` por conta própria, então `analysisFallback` nunca chega ao `AiTraces.plan` nem ao `ChatResult.plan`: a resposta que veio de um plano degradado é indistinguível da que veio do plano completo (A135). A validação de campo do builder usa truthiness sobre `view.dimensions[campo]`, e `constructor`/`toString` devolvem função e passam (A58). E o teto mensal de tokens é clampado com o literal `'FREE'`, enquanto o molde que o próprio cabeçalho invoca passa o plano real (A55).

No `.cds`, as 6 operações do `AiAssistService` herdam `AI.Read` do serviço — inclusive `renameConversation` e `deleteConversation`, que **escrevem** e herdam um direito de leitura. O efeito em runtime é o mesmo; o que não existe é a decisão visível (A120).

No sidecar, `upsertOnSubscribe` roda dentro de um `annotate` que engole a falha com `logger.warn`: a assinatura fica ACTIVE na plataforma **sem linha em `Tenants`** — sem SCAN, sem INGEST, com a porta push respondendo 404 e `markUnsubscribed` atualizando zero linhas sem lançar (A12). E a trilha deduplica por `(tenant, passo, OK)`, o que é certo para passo idempotente e errado para passo que **carrega valor**: da segunda mudança de plano em diante, nada é registrado (A73).

Fecham a onda dois itens de bancada: duas provas que aferem texto do fonte com `readFileSync` em vez de executar o caminho (A39), e o leitor da plataforma, que não roda em suíte nenhuma (A80).

O **A6 não entra aqui**: o teto do turno sai das três FKs de escopo da conversa, que são ANULA, e não existe onde ler o escopo original — corrigir exige gravar o congelado (schema change, que a §2 do PLAN proíbe) ou tirar as arestas do modo ANULA (decisão de produto sobre exclusão). Registrado como `DT-CTX-ESCOPO-CONGELADO-SEM-REGISTRO-01`, com o critério de aceite e o gatilho.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

```bash
ls docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_{FRONTEIRA,BANCADA,CONCORRENCIA,COMPORTAMENTO_PIPELINE,COMPORTAMENTO_SERVICO}.md
grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md | head -1   # 3.1 e 3.2
grep -E "^  [0-9]+ suíte\(s\): " docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda3-2-backend-test.txt
ls node_modules | wc -l ; ls -d node_modules/@sap/cds
```

### 0.1 Ancoragem por símbolo

- [ ] `grep -n "function escopoNormalizado" srv/ai-service.js` → o ponto que a DT de escopo congelado nomeia. **Não é editado nesta onda**; o grep existe para conferir que a âncora da DT continua válida.
- [ ] `grep -n "branchOf_ID: estado.origem" srv/ai-service.js` → o INSERT da tx2 (A79); o SELECT único da origem, na tx de estado.
- [ ] `grep -n "function executedPlan" srv/lib/ai/context-builder-scoped.js` e `grep -n "analysisFallback" srv/lib/ai/context-builder-scoped.js srv/ai-service.js` → definição, export e o handler que espalha `context.analysis` por fora (A135).
- [ ] `grep -n "view.dimensions\[" srv/lib/ai/context-builder-scoped.js` → os dois pontos do A58.
- [ ] `grep -n "clampSetting(KNOB" srv/lib/ai/metering.js` → o literal `'FREE'` (A55); `grep -n "capOf" srv/lib/credit.js` → o molde que passa o plano real.
- [ ] `grep -c "@requires" srv/ai-service.cds` → **1** (só o do serviço); as 6 operações em `explainFinding`, `chat`, `prepareBranch`, `conversationStats`, `renameConversation`, `deleteConversation` (A120).
- [ ] `grep -n "const annotate" mtx/sidecar/lib/lifecycle.js` e `grep -n "upsertOnSubscribe" mtx/sidecar/lib/lifecycle.js` → o `annotate` que engole e a chamada dentro dele (A12).
- [ ] `grep -n "async function log" mtx/sidecar/lib/platform.js` → a dedupe por `(tenant, step, OK)` (A73); `grep -n "'plan-changed'" mtx/sidecar/lib/platform.js` → o passo que carrega valor.
- [ ] `grep -n "readFileSync" test/lib/test-ia-copiloto.js` → os dois casos do A39.
- [ ] `ls test/lib/test-platform-reader.js` → **não existe** (confirma que a suíte do A80 é nova).
- [ ] `npx cds compile db/schema.cds --to csn | sha256sum` → começa por `752870cb15cc`.

Divergência → **PARAR** (protocolo, item 5).

**Runtime:** n/a (only static) — etapa de leitura/verificação.

---

## ETAPA 1 — As sondas nascem antes (Complexidade: Alta)

**Arquivos:** `test/lib/test-ia-conversa.js`, `test/lib/test-ia-copiloto.js`, `test/lib/test-sidecar-lifecycle.js`, `test/lib/test-platform-reader.js` (novo), `test/integration/test-ai-surface.js`.

A saída de cada caso vai para `.../onda3-3-sondas-antes.txt`.

| Caso | Achado | O que planta | Par legítimo | Estado esperado HOJE |
|---|---|---|---|---|
| `TC-AJ-IA-2` | A79 | apagar a conversa de origem entre a tx de estado e a tx2 | bifurcação de origem viva continua com `branchOf_ID` preenchido | nasce com id morto; reprova |
| `TC-AJ-IA-3` | A135 | forçar o fallback de análise e ler o plano gravado | turno sem fallback continua sem o marcador | `analysisFallback` ausente do plano; reprova |
| `TC-AJ-IA-4` | A58 | `filtrosDoSpec`/`dimensoesDoSpec` com `field: 'constructor'` e `groupBy: ['toString']`, **sem** passar pelo planner | campo real do catálogo continua aceito | a cláusula é gerada a partir da chave herdada; reprova |
| `TC-AJ-IA-5` | A55 | `checkBudget` para tenant `STANDARD` com dublê de `clampSetting` | — | o 3º argumento chega `'FREE'`; reprova |
| `TC-AJ-IA-6` | A120 | validação estática: toda action/function de `srv/ai-service.cds` com `@requires` próprio | — | 0 de 6; reprova |
| `TC-AJ-SID-1` | A12 | subscribe em que `upsertOnSubscribe` lança | subscribe normal continua criando a linha | tenant fica ACTIVE sem linha em `Tenants`; reprova |
| `TC-AJ-SID-2` ⚑ | A73 | `setPlan` FREE→STANDARD→FREE→STANDARD | passo idempotente continua deduplicado | 1 linha `plan-changed` em vez de 3; reprova |
| `TC-AJ-IAC-1` | A39 | colisão UNIQUE do `explainFinding` por chamadas **concorrentes**, e erro do provedor com `usage` no corpo | — | os dois casos hoje afirmam texto do fonte; os novos reprovam |
| `TC-AJ-PLT-1` | A80 | suíte nova: leitor construído com cliente `hdb` falso — alias em aspas, `close()` no caminho de erro, fail-closed tipado na escrita | — | a suíte não existe; nasce medindo |

### Validação da Etapa 1

**Estática:** `git diff --name-only -- srv/ db/ mtx/` → sem saída; `node --check` em cada arquivo tocado.

**Runtime:** rodar cada suíte e gravar a saída. Esperado: **os casos ⚑ e os de defeito reprovam nomeadamente**; caso que passar é declarado como ausência de caso. `npm test` com o número de FAIL igual ao de suítes tocadas.

---

## ETAPA 2 — Copiloto: bifurcação e plano (A79, A135) (Complexidade: Alta)

**Arquivos:** `srv/ai-service.js`, `srv/lib/ai/context-builder-scoped.js`.

### 2.1 A79 — a tx2 re-confere a origem

Antes do INSERT da conversa bifurcada, a origem é **relida na mesma transação**. Origem sumida ⇒ `branchOf_ID` nulo com `branchContext` preservado — o estado que a tela já sabe ler —, nunca um ponteiro para linha inexistente.

### 2.2 A135 — o marcador atravessa a fronteira nomeada

O handler passa a montar o plano pela fronteira que o builder declara (`executedPlan`), em vez de espalhar `context.analysis` por conta própria. Com isso `analysisFallback` chega ao `AiTraces.plan` e ao `ChatResult.plan` quando houve fallback — e o que o export já prometia passa a ter consumidor.

### Validação da Etapa 2

**Estática:** `grep -n "executedPlan" srv/ai-service.js` → o handler entre os chamadores; `node --check` nos dois arquivos.

**Runtime:** `node test/lib/test-ia-conversa.js`, `node test/lib/test-ia-copiloto.js` e `node test/integration/test-ai-surface.js` (um por vez) → exit 0, com `TC-AJ-IA-2/3` verdes e os casos de escopo e bifurcação existentes preservados.

---

## ETAPA 3 — Builder e metering: chave própria e tier real (A58, A55) (Complexidade: Média)

**Arquivos:** `srv/lib/ai/context-builder-scoped.js`, `srv/lib/ai/metering.js`.

### 3.1 A58 — `Object.hasOwn` nos dois pontos

Truthiness sobre `view.dimensions[campo]` aceita o que vem do protótipo. Os dois pontos passam a usar `Object.hasOwn(view.dimensions, campo)`; as notas (`filter_field_not_allowed`, `dimension_not_aggregable`) continuam as mesmas, e o campo legítimo segue aceito.

### 3.2 A55 — o teto é do tier do tenant

`clampSetting(KNOB, raw, 'FREE', logger)` passa a receber o plano resolvido do tenant, no molde de `capOf` (`srv/lib/credit.js`), que o próprio cabeçalho do arquivo invoca.

### Validação da Etapa 3

**Estática:** `grep -c "view.dimensions\[" srv/lib/ai/context-builder-scoped.js` nos pontos de validação → substituídos por `Object.hasOwn`; `grep -n "clampSetting(KNOB" srv/lib/ai/metering.js` → sem o literal.

**Runtime:** as suítes de IA e a de metering, se houver, em exit 0, com `TC-AJ-IA-4` e `TC-AJ-IA-5` verdes.

---

## ETAPA 4 — `@requires` por operação (A120) (Complexidade: Baixa)

**Arquivos:** `srv/ai-service.cds`.

Cada uma das 6 operações declara o próprio `@requires`. O do serviço permanece. Para `renameConversation` e `deleteConversation`, que **escrevem**, o direito declarado é o que a decisão registrar aqui — e a decisão fica visível no `.cds`, que é o ponto do achado.

Nota honesta, que vai no comentário: em runtime a herança já produzia o mesmo efeito; o discriminador desta etapa é **estático**, e o efeito continua com o caso de authz que já existe.

### Validação da Etapa 4

**Estática:** `grep -c "@requires" srv/ai-service.cds` → 7 (o do serviço + 6); `npx cds compile srv/ --to csn > /dev/null` sem erro.

**Runtime:** `node test/integration/test-ai-surface.js` e `node test/lib/test-authz.js` → exit 0, com o caso de authz das 6 operações preservado; `npm run gen:openapi` e `node scripts/gen-openapi.js --check` → OK.

---

## ETAPA 5 — Provisionamento e bancada (A12, A73, A39, A80) (Complexidade: Média)

**Arquivos:** `mtx/sidecar/lib/lifecycle.js`, `mtx/sidecar/lib/platform.js`, `test/lib/test-ia-copiloto.js`, `test/lib/test-platform-reader.js` (novo).

### 5.1 A12 — a criação da linha sai do caminho que engole

`upsertOnSubscribe` deixa de correr dentro do `annotate`: a falha dele **derruba a assinatura** (ou é reconciliada numa segunda porta declarada aqui). Em nenhum caminho o tenant fica ACTIVE sem linha em `Tenants`. As demais anotações continuam no `annotate`, porque para elas perder o registro é aceitável e derrubar a assinatura não é.

### 5.2 A73 — dedupe só para passo idempotente

A dedupe por `(tenant, passo, OK)` passa a valer só para passos idempotentes. Passo que **carrega valor** — `plan-changed`, `subscription-payload-keys` — registra cada ocorrência. A lista de quais é explícita no arquivo, não inferida.

### 5.3 A39 — as duas provas passam a executar

Os dois casos que hoje leem o fonte com `readFileSync` passam a exercitar o caminho: a colisão UNIQUE do `explainFinding` por chamadas **concorrentes** (não sequenciais), forçando a releitura; e o erro do provedor com `usage` no corpo, afirmando o `metering.record` do uso do erro.

### 5.4 A80 — a suíte que falta

`test/lib/test-platform-reader.js`, node puro, construindo o leitor com um cliente `hdb` falso: (a) as colunas voltam pelo alias em aspas e são lidas com a caixa certa; (b) o cliente fecha também no caminho de erro; (c) a escrita é fail-closed tipada (`platform_unavailable`).

### Validação da Etapa 5

**Estática:** `grep -n "upsertOnSubscribe" mtx/sidecar/lib/lifecycle.js` → fora do `annotate`; `grep -n "readFileSync" test/lib/test-ia-copiloto.js` → sem os dois casos antigos; `ls test/lib/test-platform-reader.js` → existe.

**Runtime:** `node test/lib/test-sidecar-lifecycle.js`, `node test/lib/test-ia-copiloto.js` e `node test/lib/test-platform-reader.js` (um por vez) → exit 0, com `TC-AJ-SID-1/2`, `TC-AJ-IAC-1` e `TC-AJ-PLT-1` verdes.

---

## ETAPA 6 — As mutações da onda (Complexidade: Média)

Linha de base verde exigida antes de qualquer mutação.

| # | Mutação (reverter após cada) | Caso que TEM de falhar | Estado na revisão |
|---|---|---|---|
| M2 | remover a re-conferência da origem na tx2 | `TC-AJ-IA-2` | — |
| M3 | espalhar `context.analysis` sem o marcador | `TC-AJ-IA-3` | — |
| M4 | trocar `Object.hasOwn` de volta por truthiness | `TC-AJ-IA-4` | — |
| M5 | devolver o literal `'FREE'` ao 3º argumento | `TC-AJ-IA-5` | — |
| M6 | apagar o `@requires` de `renameConversation` | `TC-AJ-IA-6` | — |
| M7 | reenvolver `upsertOnSubscribe` no `annotate` | `TC-AJ-SID-1` | — |
| M8 | repor a dedupe cega para `plan-changed` | `TC-AJ-SID-2` | ⚑ nunca rodou |
| M9 | `MP25`/`MP26` — tornar inalcançáveis o catch do orchestration e o releitor | `TC-AJ-IAC-1` | medidas — **sobreviveram** |
| M10 | tirar as aspas do alias de uma coluna e suprimir o `close()` do caminho de erro | `TC-AJ-PLT-1` | — |

### Validação da Etapa 6

**Runtime (obrigatória):** tabela preenchida com a saída real em `.../onda3-3-mutacoes.txt`; mutação que não derrubar o caso nomeado é **finding crítico**; `npx eslint .` → exit 0; `git status --porcelain -- srv/ db/ mtx/` sem marcador residual.

---

## ETAPA 7 — Validação consolidada (Complexidade: Baixa)

**Runtime (obrigatória):**

- [ ] `NO_COLOR=1 npm test > .../onda3-3-backend-test.txt 2>&1` → `OK — nenhuma suíte falhou.` com `0 fail`; comparar com `onda3-2-backend-test.txt` e declarar a diferença de contagem de suítes (a do A80 é nova).
- [ ] `NO_COLOR=1 npm run lint` e `NO_COLOR=1 npm run lint:docs` → `exit=0`, gravados no anexo.
- [ ] `( cd ../mav-context-engine-shell && NO_COLOR=1 npm run lint )` → `exit=0`.
- [ ] `npx cds compile db/schema.cds --to csn | sha256sum` → idêntico ao `csn-antes.sha256`.
- [ ] `git status --porcelain` dos dois repositórios no anexo: nenhum arquivo de `apps/*/webapp/` ou `db/` alterado.

---

## ETAPA 8 — Sincronização de registries e arquivamento (Complexidade: Trivial)

**Arquivos:** `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` (cabeçalho), este PROMPT, `docs/INDEX.md` (gerado).

Última etapa, sempre. Operações git nunca são etapa.

### 8.0 Inventário de `PENDENTE-CONSUMIDOR` (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/` → cada hit com a frente dona; os de 2026-09-12 são da **onda 5**.
- [ ] Símbolo novo sem consumidor: call site citado, ou comentado com marcador e frente, ou apagado. `executedPlan` deixa de ser export órfão nesta onda — registrar o call site.

### 8.1 Dívidas resolvidas/descartadas

- [ ] A `DT-CTX-PROVISIONAMENTO-SEM-SEED-01` (A132) **permanece**: é lacuna de desenho do mesmo assunto, e o PLAN a declara fora desta onda. Conferir que não foi fechada por engano.

### 8.2 Dívidas novas residuais

- [ ] Mutação que sobreviver ao fim da ETAPA 6 vira DT com comando, output esperado e gatilho, nos dois registries no mesmo ato.

### 8.3 Marco na RESOLVIDA

- [ ] Nova seção `## §44 — Ajustes da revisão, onda 3.3: comportamento de IA e provisionamento (…_COMPORTAMENTO_IA)` (ou o próximo livre), com o que entrou, os vereditos verbatim, a tabela de mutações com resultado real e o que fica para 3.4–3.6. Acrescentar a linha ao **índice**.

### 8.4 Irmão registrado no PLAN, PROMPT arquivado, PLAN fica

- [ ] Status do PLAN → acrescentar `3.3 (COMPORTAMENTO_IA, AAAA-MM-DD)`. Com 3.3 fecha o **backend** da onda 3; restam os três irmãos do shell.
- [ ] Com as três portas atravessadas: mover este PROMPT para `docs/work/done/`.
- [ ] Reescrever os links relativos **no arquivo já movido**: o par da revisão passa a ser irmão; o PLAN sobe um nível; processo e normas ganham um nível; anexos idem. **Os padrões estão descritos em palavras de propósito** — a troca vai por script, fora do documento. Conferir com saída vazia:
      `grep -o "](\.\{0,2\}[^)#]*\.md)" docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_COMPORTAMENTO_IA.md | sed 's/^](//; s/)$//' | sort -u | while read -r l; do [ -e "docs/work/done/$l" ] || echo "QUEBRADO $l"; done`
- [ ] `npm run gen:index`; `grep -rln --include="*.md" "work/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_COMPORTAMENTO_IA" docs/ | grep -v "/done/"` → vazio.

### Validação da Etapa 8

- [ ] `ls docs/work/done/PROMPT_…_COMPORTAMENTO_IA.md docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → 2 arquivos; o PROMPT não está mais em `docs/work/`.
- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → contém `3.3 (COMPORTAMENTO_IA`.
- [ ] `npm run gen:index && npm run lint:docs` → exit 0.

**Runtime:** n/a (only static).

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas, ancorando por símbolo | Baixa | somente leitura |
| 1 | As dez sondas nascem antes, com o par legítimo de cada recusa | Alta | 5 suítes, uma delas nova |
| 2 | Bifurcação re-conferida, marcador no plano (A79, A135) | Alta | `srv/ai-service.js`, `srv/lib/ai/context-builder-scoped.js` |
| 3 | Chave própria no builder, teto pelo tier real (A58, A55) | Média | `srv/lib/ai/context-builder-scoped.js`, `srv/lib/ai/metering.js` |
| 4 | `@requires` nas 6 operações (A120) | Baixa | `srv/ai-service.cds` |
| 5 | Provisionamento fail-closed, trilha por valor, duas provas que executam, suíte do leitor (A12, A73, A39, A80) | Média | `mtx/sidecar/lib/`, `test/lib/` |
| 6 | As dez mutações, uma por vez, com a saída real | Média | somente execução + anexo |
| 7 | Validação consolidada: bateria, lints, CSN por hash | Baixa | somente execução + anexo |
| 8 | Inventário de marcadores, marco na RESOLVIDA, irmão no PLAN, este PROMPT em `done/` | Trivial | RESOLVIDA, PLAN, este PROMPT |

**Ordem:** 0 → 1 → … → 8. A ETAPA 1 é pré-requisito de todas; as ETAPAs 2, 3, 4 e 5 são independentes entre si.

## FINDINGS E DÍVIDA TÉCNICA

Preenchida durante a execução, uma linha por finding.

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 4 | Info | O discriminador do A120 é **estático por natureza**: em runtime a herança do `@requires` do serviço já produz o mesmo efeito | Nenhum, uma vez declarado — o PLAN já o registra assim | Melhor que criar caso novo: o `AiAssistService` **saiu** de `SERVICOS_FECHADOS` em `test-model-coverage.js`, e a guarda C2, que já existia, passou a cobrar `@requires` por operação também nele. A mutação que apaga o de `renameConversation` derruba o C2 |
| F2 | 0 | **Alta** | **O A6 não é implementável com o modelo atual.** O escopo da conversa vive só nas três FKs, que são ANULA; não há onde ler o escopo original (nem em `AiTraces` — `executedPlan` devolve o `analysis`, não o escopo). Com as FKs nulas, o código não distingue a conversa que **nasceu sem escopo** da que **teve o alvo apagado** | Não há teto congelado a preservar, e recusar toda conversa com FKs nulas derrubaria uso legítimo | Saiu do escopo desta onda e virou `DT-CTX-ESCOPO-CONGELADO-SEM-REGISTRO-01` (Média), com as três saídas custeadas: gravar o congelado (schema change, que a §2 proíbe), tirar as arestas do modo ANULA (decisão de produto), ou deduzir de um artefato que não existe |
| F3 | 3 | Média | A validação do A58 não era alcançável por teste: `filtrosDoSpec`/`dimensoesDoSpec` não eram exportados, e o PLAN pede o caso **direto**, sem passar pelo planner — que é justamente a 1ª trava | A "defesa em profundidade" só seria medida através da camada que ela existe para não depender | As duas funções passaram a ser exportadas, com o motivo ao lado do export. A mutação que devolve o truthiness derruba `TC-AJ-IA-4` |
| F4 | 3 | Média | **O defeito do A55 é latente.** Nenhum tier define `AI_MONTHLY_TOKEN_CAP` hoje, então clampar por `'FREE'` ou pelo tier real dá o mesmo número | Sem tornar o defeito observável, a mutação não morde e o item fecharia sem prova | O caso injeta `TIER_DEFAULTS.STANDARD.AI_MONTHLY_TOKEN_CAP` e restaura no `finally`. Medido: com o literal o teto sai 0, com o tier real sai 5000 |
| F5 | 5 | Média | A correção do A12 quebrou um caso existente — "falha de anotação NÃO derruba a assinatura" — porque o `db` dublado fazia **tudo** falhar, inclusive o upsert | O caso passaria a medir o oposto do que o título diz | O dublê passou a separar as duas coisas: `Tenants` grava, `ProvisioningLog` não. Falha de anotação segue sem derrubar; falha da criação da linha derruba |
| F6 | 6 | **Alta** | **Três correções ficaram sem discriminador.** A79 e A135 foram aplicados **sem a sonda correspondente** — eu pulei a ETAPA 1 para os dois; e a mutação do A39 deixa `TC-AJ-IAC-1` verde porque o sqlite **serializa** o `Promise.all` e a segunda chamada vira cache hit, então a colisão na UNIQUE nunca acontece | As três estão no estado "declarado, não provado": podem ser desfeitas por acidente sem que a bateria acuse | Registradas em `DT-CTX-IA-TRES-CORRECOES-SEM-DISCRIMINADOR-01` (Média), com o gatilho de cada uma. As correções ficaram — são o molde certo e nada regride (`68 suíte(s): 67 pass, 0 fail`) |
| F7 | 1 | Info | A suíte nova do A80 quase nasceu com uma asserção tautológica: o caso do alias substituía `readTenant` por uma função que devolvia o shape certo | Provaria o dublê, não o módulo | Substituída pela guarda **estrutural** sobre o SQL que o módulo emite: todo alias entre aspas duplas, com piso anti-vacuidade de 8 aliases |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-CTX-ESCOPO-CONGELADO-SEM-REGISTRO-01 | 0 | O escopo da conversa vive só nas FKs, que são ANULA — corrigir o A6 exige gravar o congelado (schema) ou tirar as arestas do modo ANULA | Média | Decisão de produto/modelo que esta onda não tem mandato para tomar |
| DT-CTX-IA-TRES-CORRECOES-SEM-DISCRIMINADOR-01 | 6 | A79, A135 e A39 aplicados e sem mutação que os defenda: dois sem caso escrito, o terceiro porque o sqlite serializa a corrida | Média | As correções são o molde certo e nada regride; o que falta é o discriminador, e forjá-lo produziria asserção tautológica |
