# PROMPT — Ajustes da revisão, ONDA 3.2: comportamento do serviço

**Ref:** [PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md](../PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md) — a linha 3.2 da tabela de irmãos na §3.3, o bloco **Serviço: regras, matrizes e administração** da §4.1, os cenários TC-AJ-SVC-1 a TC-AJ-SVC-9 da §5.1.4, o §7 "ONDA 3" e a etapa 17 do §8 são a fonte da verdade; este PROMPT executa, não re-decide. [§4 da revisão](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — evidência de cada achado. Moldes a copiar: o `catch` tipado que `srv/service.js` já tem em `listSourceCandidates`/`checkSourceDestination`'s irmão (o que relança o não tipado), a guarda de modo do `before` de `Rules` (ADR-0033), e `srv/lib/tenant-plan.js` (`limitsFor`, a fonte que as guardas já leem).
**Pré-requisito:** ondas 0, 1, 2 e o irmão 3.1 fechados — os quatro PROMPTs em `docs/work/done/` e o PLAN com `3.1 (COMPORTAMENTO_PIPELINE)` no Status (conferido na ETAPA 0).
**Resultado:** `UpsertSimpleRule` recusa árvore junto com condições discretas nos dois caminhos, como o PATCH já recusa; `copyRule` compila a definição antes de publicar a v1; `replayArchive` passa a ter casos; `$select=description` sem `name` devolve o texto traduzido; `setMatrixActive` repetido por outro usuário não troca o autor da ativação; `PATCH {connectorType: null}` deixa de apagar o pin do SCAN e o PATCH de Admin deixa de gravar estado de executor; a listagem de parâmetros passa a concordar com a guarda que os aplica; erro não tipado dentro de `listSourceCandidates`/`checkSourceDestination` é relançado como defeito em vez de virar resposta tipada; e plano desconhecido sai do extrato como indisponível, não como `QUOTA`.

Categoria: **MEIO-TERMO** — a entrega muda contrato de escrita de três entidades (`Rules`, `RuleMatrices`, `Sources`) e a resposta de duas actions, mas não toca persistência transacional, worker nem isolamento de tenant. A seção `ATALHO DE VALIDAÇÃO PROFUNDA` foi removida; a validação vive nas ETAPAs.

## Diretivas de Implementação

1. **Consistência de padrão** — Recusa tipada segue os construtores de `srv/lib/errors.js` que o arquivo já usa (`fieldInvalidValue`, `fieldRequired`, `ruleDefinitionInvalid`, `entityNotFoundById`). Guarda de modo segue a do `before` de `Rules`; leitura de limites segue `limitsFor` de `srv/lib/tenant-plan.js`. Nenhuma forma nova é inventada.
2. **Zero breaking changes** — Nenhuma env var, entidade, coluna ou anotação de `db/schema.cds` é tocada (a §2 do PLAN declara **Sem schema change**, e a ETAPA 7 confere o CSN por hash). Caminho que hoje é aceito e está correto continua aceito byte a byte.
3. **Leitura antes de escrita** — Ler o trecho antes de editar, no mesmo turno. `srv/service.js` tem trabalho não commitado do operador e mudou desde a medição de 2026-09-11: vale sempre o **símbolo**, nunca o número de linha (norma N4).
4. **Validação de premissas externas** — Todo arquivo, símbolo e contagem citado tem a existência conferida na ETAPA 0 antes da primeira edição.
5. **Findings** — Registrar na tabela `FINDINGS E DÍVIDA TÉCNICA` ao final de cada etapa, com a saída real.
6. **Premissas de framework** — Nada de CAP é prescrito além do que o arquivo já usa: `this.before`/`this.on`, `req.reject`, CQN sobre `cds.db` dentro de handler de action, e o contrato 0/42/FAIL das suítes.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega. O que controla é contrato **interno**: `limitsFor` (`srv/lib/tenant-plan.js`) devolve `{ conhecido, maxSources, minScanMinutes }`, e `conhecido: false` é o estado que dois itens desta onda (A76, A45) tratam hoje como se fosse FREE.
8. **Toda correção que recusa algo precisa provar que NÃO recusa o legítimo.** Cinco dos dez itens endurecem uma escrita (A7, A35, A36, A74, A145). Para cada um, o caso traz o **par**: o payload que passa a ser recusado **e** o irmão legítimo que continua passando. Recusa sem o par é como a onda 3.1 quase descartou 29% dos eventos de auditoria.
9. **A ordem das etapas é a prova.** Os casos da ETAPA 1 nascem antes de qualquer correção e rodam contra o código atual, com a saída gravada. Caso que já passa verde antes da correção ou é declarado como tal (ausência de caso, não defeito) ou é finding.
10. **Mutação conferida por TEXTO** contra backup independente, `maxBuffer` explícito, linha de base verde exigida, `npx eslint .` depois. Nunca `git checkout` para desfazer.
11. **Uma bateria por vez**, e `ls node_modules | wc -l` antes da primeira (`npm ci` se vazio, nunca `npm install`).
12. **Comandos no Git Bash.** Os `.md` e os `.js` são editados com ferramenta de edição, nunca por pipeline do PowerShell.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim; falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada** — ambiente genuinamente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

Este é o segundo dos seis irmãos da onda 3, e ele leva a **superfície de escrita do serviço**: as actions e os `before` que decidem o que entra em `Rules`, `RuleMatrices` e `Sources`. Três dos dez itens (A62, A74, A118) **nunca tiveram mutação executada** — a revisão os mediu por leitura e registrou que a sonda não existia.

O padrão que atravessa metade deles é o mesmo: **a guarda existe num caminho e não no outro**. `UpsertSimpleRule` grava direto em `cds.db`, fora do `before` de `Rules` que recusa árvore junto com condições discretas — o estado que o PATCH recusa entra pelo CREATE e pelo UPDATE da action (A7). `copyRule` publica a v1 sem compilar, enquanto o `before` da entidade compila sempre que há árvore (A74). O `before UPDATE` de `Sources` recusa `connectorType` preenchido mas deixa passar `null` e `''`, que apagam o pin que o SCAN gravou (A35), e sai com `continue` fora da cadência, deixando o PATCH de Admin gravar `scanWatermarkTo`, `archiveWatermarkTo` e o orçamento de API (A36). Nos dois `catch` de `listSourceCandidates` e `checkSourceDestination`, qualquer erro vira rejeição tipada — inclusive um `TypeError`, que é defeito de programação disfarçado de resposta de negócio (A145).

Os outros quatro são divergências entre o que o serviço diz e o que ele faz. O complemento do before READ de tradução acrescenta `origin`, `ruleKey` e `pack_packId` ao `$select`, mas **não** `name` — e é `name` que identifica a matriz no catálogo, então `$select=description` sozinho devolve o texto na língua do banco (A62). `setMatrixActive` regrava `activeChangedBy`/`activeChangedAt` sem comparar com o estado atual, e o assistente do shell envia sempre `active: true`: o autor da ativação vira o último que clicou (A118). `listTenantParameters` normaliza plano desconhecido para FREE por conta própria, enquanto as guardas leem `limitsFor` — listagem e aplicação discordam (A76). E o extrato devolve `mode: 'QUOTA'` para plano desconhecido, misturando "sem crédito por desenho" com "não sei qual é o plano" (A45). Falta ainda `replayArchive`, que não tem **um caso sequer** (A40).

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-09-12. Se a execução ocorrer >7 dias depois, re-validar **todos** os comandos abaixo.

### 0.1 Pré-requisito: os quatro irmãos anteriores fechados

```bash
ls docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_{FRONTEIRA,BANCADA,CONCORRENCIA,COMPORTAMENTO_PIPELINE}.md
grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md | head -1   # 3.1 registrado
grep -E "^  [0-9]+ suíte\(s\): " docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda3-1-backend-test.txt
node scripts/check-harness.js; echo "exit=$?"
```

- Qualquer um vazio ou ≠ 0 → **ABORTAR**. A linha de sumário do irmão 3.1 é a **referência**: nenhuma suíte pode passar de PASS a FAIL sem estar declarada aqui.

### 0.2 Ambiente

```bash
ls node_modules | wc -l ; ls node_modules/.bin | wc -l ; ls -d node_modules/@sap/cds
```

### 0.3 Ancoragem por símbolo

- [ ] `grep -n "this.on('UpsertSimpleRule'" srv/service.js` e `grep -n "um modo por linha (ADR-0033)" srv/service.js` → a action e a guarda de modo do `before` (A7).
- [ ] `grep -n "this.on('copyRule'" srv/service.js` e `grep -n "buildDefinition" srv/service.js` → o `copyRule` e os pontos que já compilam (A74).
- [ ] `grep -n "this.on('replayArchive'" srv/service.js` e `grep -n "action replayArchive" srv/service.cds` → o handler e a porta `@requires` (A40).
- [ ] `grep -n "I18N_DISCRIMINADOR" srv/service.js` e `grep -n "idx.get(\`matrix:" srv/service.js` → o complemento do `$select` e a identidade da matriz no catálogo (A62).
- [ ] `grep -n "this.on('setMatrixActive'" srv/service.js` → o handler (A118).
- [ ] `grep -n "tipoNoPayload" srv/service.js` → a guarda de tipo do `before UPDATE` de `Sources` (A35); `grep -n "this.before('UPDATE', Sources" srv/service.js` → o handler onde o A36 entra.
- [ ] `grep -n "this.on('listTenantParameters'" srv/service.js` e `grep -c "plan ?? 'FREE'" srv/service.js` → a listagem e as duas normalizações locais (A76); `grep -n "function limitsFor" srv/lib/tenant-plan.js` → a fonte que as guardas leem.
- [ ] `grep -n "this.on('listSourceCandidates'\|this.on('checkSourceDestination'" srv/service.js` → os dois handlers do A145; achar no mesmo arquivo o `catch` irmão que **relança** o não tipado, que é o molde.
- [ ] `grep -n "conhecido || plan === 'FREE'" srv/lib/credit.js` → a condição do A45.
- [ ] `npx cds compile db/schema.cds --to csn | sha256sum` → começa por `752870cb15cc`.

Divergência em qualquer linha → **PARAR**. Divergência **não bloqueadora** prevista: números de linha da §4 do PLAN deslocados em `srv/service.js` — registrar em F e usar o símbolo.

**Runtime:** n/a (only static) — etapa de leitura/verificação.

---

## ETAPA 1 — As sondas nascem antes (Complexidade: Alta)

**Arquivos:** `test/integration/test-rule-dsl-service.js`, `test/integration/test-admin-surface.js`, `test/lib/test-matrices.js`, `test/lib/test-credit.js`, `test/lib/test-tenant-plan.js`, `test/lib/test-source-check.js`, `test/lib/test-destinations.js`.

Nenhuma linha de `srv/` é editada nesta etapa. A saída de cada caso vai para `docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda3-2-sondas-antes.txt`.

| Caso | Achado | O que planta | Par legítimo (Diretiva 8) | Estado esperado HOJE |
|---|---|---|---|---|
| `TC-AJ-SVC-1` | A7 | `UpsertSimpleRule` com `definition` **e** `field`/`operator` no mesmo payload, no CREATE e no UPDATE | payload só com árvore, e payload só com discretas — os dois continuam aceitos | grava nos dois caminhos; reprova |
| `TC-AJ-SVC-6` ⚑ | A74 | `copyRule` de regra cuja `definition` tem `IN_LIST` ilegível | `copyRule` de regra válida continua publicando v1 | v1 gravada com definição inválida; reprova |
| `TC-AJ-SVC-4` | A40 | `replayArchive`: janela sobrepondo objeto existente, janela sem objeto que a cubra, N objetos → N jobs | — (casos novos, comportamento atual é o esperado) | passa hoje; é **ausência de caso**, e fecha pela mutação |
| `TC-AJ-SVC-5` ⚑ | A62 | READ de `RuleMatrices` com `$select=description` e `Accept-Language` traduzido, **sem** `name` | o irmão com `name` no `$select` continua traduzindo | volta na língua do banco; reprova |
| `TC-AJ-SVC-8` ⚑ | A118 | `setMatrixActive(true)` por um usuário, repetido por **outro** | a transição real `true→false` continua atualizando os dois campos | o autor vira o segundo; reprova |
| `TC-AJ-SVC-2` | A35 | `PATCH Sources {connectorType: null}` e `{connectorType: ''}` numa fonte pinada pelo SCAN | `PATCH {connectorType: 'S4_EVENTS'}` continua aceito | o pin é apagado; reprova |
| `TC-AJ-SVC-3` | A36 | `PATCH Sources` com `scanWatermarkTo`, `archiveWatermarkTo`, `apiBudgetTokens`, `apiBudgetRefillAt` | `PATCH {scanEveryMinutes: 120}` continua aceito | as colunas são gravadas; reprova |
| `TC-AJ-SVC-7` | A76 | `listTenantParameters` num tenant de plano fora do catálogo | tenant de plano conhecido continua listando o mesmo | lista FREE; reprova contra `limitsFor` |
| `TC-AJ-SVC-9` | A145 | `TypeError` forçado dentro de `listSourceCandidates` e de `checkSourceDestination` | erro tipado continua virando rejeição tipada | vira resposta tipada; reprova |
| `TC-AJ-CRD-1` | A45 | `statement()` com `limitsFor` devolvendo `conhecido: false` | plano FREE conhecido continua em `QUOTA` | sai `QUOTA`; reprova |

### Validação da Etapa 1

**Estática:**

- [ ] `git diff --name-only -- srv/ db/ mtx/` → **sem saída**.
- [ ] `for f in $(git diff --name-only -- test/); do node --check "$f" || echo "SINTAXE: $f"; done` → sem saída.

**Runtime:**

- [ ] Rodar cada suíte tocada, uma por vez, e gravar a saída no anexo.
  Output esperado: **nove casos reprovam** nomeadamente; `TC-AJ-SVC-4` passa e está declarado como ausência de caso. Caso ⚑ que passar → **PARAR** e registrar finding.
- [ ] `NO_COLOR=1 npm test 2>&1 | grep -E "^  [0-9]+ suíte\(s\): "` → o número de FAIL é o de suítes tocadas, e nenhuma outra.

---

## ETAPA 2 — A guarda vale nos dois caminhos (A7, A74) (Complexidade: Média)

**Arquivos:** `srv/service.js`.

### 2.1 A7 — guarda de modo no corpo da action

A regra "um modo por linha" (ADR-0033) sai do `before` de `Rules` para uma função nomeada no mesmo arquivo, chamada pelos **dois** call sites: o `before` (como hoje) e o corpo de `UpsertSimpleRule`, antes do UPDATE e antes do INSERT. No UPDATE, o estado efetivo é `current` + `payload`; no CREATE, é o `payload`.

A mensagem de recusa é **a mesma** dos dois lados — pedido igual não pode devolver texto diferente conforme o caminho.

### 2.2 A74 — `copyRule` compila antes de publicar

`copyRule` passa a compilar a definição resultante antes de gravar a v1, no molde que `publishRule` já usa (`compile(buildDefinition(...), { knownKeys: chavesDoVocabulario() })`), recusando com `ruleDefinitionInvalid`. A cópia de regra válida continua publicando v1 igual.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "um modo por linha (ADR-0033)" srv/service.js` → **1** (a mensagem vive num lugar só).
- [ ] `grep -n "compile(" srv/service.js` → o `copyRule` entre os chamadores.
- [ ] `node --check srv/service.js`.

**Runtime:**

- [ ] `node test/integration/test-rule-dsl-service.js` → `OK — <N> caso(s), nenhum falhou.` com `TC-AJ-SVC-1` e `TC-AJ-SVC-6` verdes e os casos de árvore legítima preservados.

---

## ETAPA 3 — Matrizes: tradução e autoria (A62, A118) (Complexidade: Média)

**Arquivos:** `srv/service.js`.

### 3.1 A62 — `name` entra no complemento do `$select` das matrizes

O filtro que hoje só acrescenta `origin`, `ruleKey` e `pack_packId` passa a acrescentar também o campo que **identifica a linha no catálogo**: para `RuleMatrices` é `name`. O `after` continua removendo da resposta o que foi acrescentado (`req._i18nAdded`), então o contrato do `$select` sai intacto para o cliente.

### 3.2 A118 — autoria só muda na transição real

`setMatrixActive` passa a ler o estado atual e só grava `activeChangedBy`/`activeChangedAt` quando `active` **muda de valor**. Repetir o mesmo valor continua respondendo 200 com a matriz — o que não acontece mais é a troca do autor.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -n "I18N_DISCRIMINADOR" -A 6 srv/service.js` → `name` no conjunto acrescentável de `RuleMatrices`.
- [ ] `node --check srv/service.js`.

**Runtime:**

- [ ] `node test/lib/test-matrices.js` e a suíte de integração que exercita o READ traduzido → verdes, com `TC-AJ-SVC-5` e `TC-AJ-SVC-8`.
- [ ] `node test/integration/test-error-locale.js` → exit 0: é a suíte que protege a troca de idioma e não pode regredir.

---

## ETAPA 4 — Fontes: o que o Admin não escreve (A35, A36) (Complexidade: Média)

**Arquivos:** `srv/service.js`.

### 4.1 A35 — `connectorType` nulo ou vazio não apaga o pin

A guarda do `before UPDATE` de `Sources` passa a alcançar `null` e `''`: o PATCH que tentar limpar o tipo é recusado (ou o campo é descartado), e o pin que o SCAN gravou permanece. Trocar o tipo por outro **conhecido** continua aceito.

### 4.2 A36 — estado de executor não entra por PATCH

`scanWatermarkTo`, `archiveWatermarkTo`, `apiBudgetTokens` e `apiBudgetRefillAt` são estado que os executores escrevem, e o `before UPDATE` passa a recusá-los ou descartá-los **em qualquer caminho** — inclusive quando o PATCH não mexe na cadência, que é por onde eles passavam hoje. Os campos de configuração (cadência, destination, enabled) continuam editáveis.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -n "scanWatermarkTo" srv/service.js` → o conjunto recusado no `before UPDATE`.
- [ ] `node --check srv/service.js`.

**Runtime:**

- [ ] `node test/integration/test-admin-surface.js` e `node test/integration/test-scan-pipeline.js` (um por vez) → verdes, com `TC-AJ-SVC-2` e `TC-AJ-SVC-3`, e o pin do SCAN preservado no caminho normal.

---

## ETAPA 5 — Plano e erro: dizer o que se faz (A76, A45, A145) (Complexidade: Média)

**Arquivos:** `srv/service.js`, `srv/lib/credit.js`.

### 5.1 A76 — a listagem lê a mesma fonte da guarda

`listTenantParameters` (e o irmão latente do mesmo arquivo) deixa de normalizar plano desconhecido para FREE por conta própria e passa a devolver o que `limitsFor` diz. Listagem e guarda passam a concordar: o que a tela mostra é o que a escrita aplica.

### 5.2 A45 — desconhecido não é FREE

Em `srv/lib/credit.js`, a condição do ramo `QUOTA` passa a ser **só** `plan === 'FREE'`. Plano desconhecido segue para o extrato indisponível (`balance: null`), como o ramo irmão já faz para concessões indisponíveis — é o que `docs/api/06_Credito_e_Consumo.md` descreve.

### 5.3 A145 — defeito não vira resposta de negócio

Os dois `catch` de `listSourceCandidates` e `checkSourceDestination` passam a relançar o erro **não tipado**, no molde do irmão tipado do mesmo arquivo. Erro tipado continua virando rejeição tipada.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -c "plan ?? 'FREE'" srv/service.js` → **0** nos dois pontos da listagem.
- [ ] `grep -n "plan === 'FREE'" srv/lib/credit.js` → a condição sem `!conhecido`.
- [ ] `node --check srv/service.js srv/lib/credit.js` (um por vez).

**Runtime:**

- [ ] `node test/lib/test-credit.js`, `node test/lib/test-tenant-plan.js`, `node test/lib/test-source-check.js`, `node test/lib/test-destinations.js` e `node test/lib/test-authz.js` (um por vez) → todos exit 0, com `TC-AJ-SVC-7`, `TC-AJ-SVC-9` e `TC-AJ-CRD-1` verdes.

---

## ETAPA 6 — As mutações da onda, uma por vez (Complexidade: Média)

**Arquivos:** somente execução, sobre a árvore real com backup independente; o anexo.

Linha de base verde exigida antes de qualquer mutação.

| # | Mutação (reverter após cada) | Caso que TEM de falhar | Estado registrado na revisão |
|---|---|---|---|
| M1 | `MP1` — remover a guarda de modo do corpo da action | `TC-AJ-SVC-1` | medida |
| M2 | `ML6` — remover o `compile` do `copyRule` | `TC-AJ-SVC-6` | ⚑ nomeada e nunca executável |
| M3 | inverter o predicado de sobreposição de `replayArchive` | `TC-AJ-SVC-4` | — |
| M3b | trocar `TenantAdmin` por `Admin` na porta de `replayArchive` | o caso de authz de `TC-AJ-SVC-4` | — |
| M4 | remover `name` do complemento do before READ | `TC-AJ-SVC-5` | ⚑ nunca rodou |
| M5 | regravar autoria sempre em `setMatrixActive` | `TC-AJ-SVC-8` | ⚑ nunca rodou |
| M6 | `MP49` — a guarda voltar a exigir só tipo preenchido | `TC-AJ-SVC-2` | medida |
| M7 | `MP50` — remover o descarte dos campos de estado | `TC-AJ-SVC-3` | medida |
| M8 | repor o `plan ?? 'FREE'` na listagem | `TC-AJ-SVC-7` | — |
| M9 | `ML8a`/`ML8b` — voltar ao `catch (e) { return req.reject(e) }` | `TC-AJ-SVC-9` | medidas — **sobreviveram** a 67 casos |
| M10 | restaurar `!conhecido \|\| plan === 'FREE'` | `TC-AJ-CRD-1` | — |

### Validação da Etapa 6

**Runtime (obrigatória):**

- [ ] Tabela preenchida com a **saída real** de cada mutação, em `.../onda3-2-mutacoes.txt`. Mutação que não derrubar o caso nomeado é **finding crítico**; mutação que derrubar **mais** que o nomeado também.
- [ ] `npx eslint .; echo "exit=$?"` → `exit=0`.
- [ ] `git status --porcelain -- srv/ db/ mtx/` → só os arquivos desta etapa; nenhum marcador residual.

---

## ETAPA 7 — Validação consolidada (Complexidade: Baixa)

**Runtime (obrigatória):**

- [ ] `NO_COLOR=1 npm test > .../onda3-2-backend-test.txt 2>&1` → `OK — nenhuma suíte falhou.` com **67 suítes** e `0 fail`; comparar com `onda3-1-backend-test.txt`.
- [ ] `NO_COLOR=1 npm run lint` e `NO_COLOR=1 npm run lint:docs` → `exit=0` os dois, gravados no anexo.
- [ ] `( cd ../mav-context-engine-shell && NO_COLOR=1 npm run lint )` → `exit=0` (este irmão não edita o shell).
- [ ] `npx cds compile db/schema.cds --to csn | sha256sum` → idêntico ao `csn-antes.sha256`.
- [ ] `git status --porcelain` dos dois repositórios, gravado no anexo: nenhum arquivo de `apps/*/webapp/`, `mtx/` ou `db/` alterado.

---

## ETAPA 8 — Sincronização de registries e arquivamento (Complexidade: Trivial)

**Arquivos:** `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` (cabeçalho), este PROMPT, `docs/INDEX.md` (gerado).

Última etapa, sempre. Operações git nunca são etapa.

### 8.0 Inventário de `PENDENTE-CONSUMIDOR` (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/` → cada hit listado com a frente dona; os três de 2026-09-12 pertencem a frentes que a **onda 5** decide.
- [ ] Símbolo novo deste irmão sem consumidor: call site citado, ou comentado com marcador e frente, ou apagado.

### 8.1 Dívidas resolvidas/descartadas

- [ ] Nenhuma prevista.

### 8.2 Dívidas novas residuais

- [ ] Mutação que sobreviver ao fim da ETAPA 6 vira DT com comando exato, output esperado e gatilho, nos dois registries no mesmo ato.

### 8.3 Marco na RESOLVIDA

- [ ] Nova seção `## §43 — Ajustes da revisão, onda 3.2: comportamento do serviço (…_COMPORTAMENTO_SERVICO)` (ou o próximo número livre), com o que entrou, os vereditos verbatim, a tabela de mutações com resultado real e o que fica para 3.3–3.6. Acrescentar a linha ao **índice**.

### 8.4 Irmão registrado no PLAN, PROMPT arquivado, PLAN fica

- [ ] Status do PLAN → acrescentar `3.2 (COMPORTAMENTO_SERVICO, AAAA-MM-DD)`. A onda 3 só entra como executada quando os seis irmãos fecharem.
- [ ] Com as três portas atravessadas: mover este PROMPT para `docs/work/done/`.
- [ ] Reescrever os links relativos **no arquivo já movido**: o par da revisão, hoje alcançado pela subpasta de arquivados, passa a ser irmão; o PLAN, hoje irmão, passa a ficar um nível acima; as pastas de processo e de normas ganham um nível a mais; e a de anexos também. **Os padrões estão descritos em palavras de propósito** — escrevê-los na forma literal faz a substituição alcançar esta linha, o que já aconteceu duas vezes. Fazer a troca por script, fora do documento, e conferir depois com saída vazia:
      `grep -o "](\.\{0,2\}[^)#]*\.md)" docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_COMPORTAMENTO_SERVICO.md | sed 's/^](//; s/)$//' | sort -u | while read -r l; do [ -e "docs/work/done/$l" ] || echo "QUEBRADO $l"; done`
- [ ] `npm run gen:index`; `grep -rln --include="*.md" "work/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_COMPORTAMENTO_SERVICO" docs/ | grep -v "/done/"` → vazio.

### Validação da Etapa 8

- [ ] `ls docs/work/done/PROMPT_…_COMPORTAMENTO_SERVICO.md docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → 2 arquivos, e o PROMPT não está mais em `docs/work/`.
- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → contém `3.2 (COMPORTAMENTO_SERVICO`.
- [ ] `npm run gen:index && npm run lint:docs` → exit 0.

**Runtime:** n/a (only static) — sincronização de registries e arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas, com ancoragem por símbolo | Baixa | somente leitura |
| 1 | As dez sondas nascem antes, com o par legítimo de cada recusa | Alta | 7 suítes de `test/` |
| 2 | Guarda de modo nos dois caminhos (A7); `copyRule` compila (A74) | Média | `srv/service.js` |
| 3 | `name` no complemento do `$select` (A62); autoria só na transição (A118) | Média | `srv/service.js` |
| 4 | `connectorType` nulo não apaga o pin (A35); estado de executor fora do PATCH (A36) | Média | `srv/service.js` |
| 5 | Listagem lê `limitsFor` (A76); desconhecido não é FREE (A45); defeito relançado (A145) | Média | `srv/service.js`, `srv/lib/credit.js` |
| 6 | As onze mutações, uma por vez, com a saída real | Média | somente execução + anexo |
| 7 | Validação consolidada: bateria, lints, CSN por hash | Baixa | somente execução + anexo |
| 8 | Inventário de marcadores, marco na RESOLVIDA, irmão no PLAN, este PROMPT em `done/` | Trivial | RESOLVIDA, PLAN, este PROMPT |

**Ordem:** 0 → 1 → … → 8. A ETAPA 1 é pré-requisito de todas. As ETAPAs 2, 3, 4 e 5 são independentes entre si.

## FINDINGS E DÍVIDA TÉCNICA

Preenchida durante a execução, uma linha por finding.

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | Âncoras da §4 do PLAN deslocadas em `srv/service.js`: o arquivo tem trabalho não commitado do operador e mudou desde 2026-09-11 | Nenhum: a norma N4 manda ancorar por símbolo | Vale o símbolo; os números da §4 ficam como registro da medição original |
| F2 | 6 | **Média** | **A correção do A145 não é provável por esta bancada.** A mutação `ML8a`/`ML8b` (voltar a `catch (e) { return req.reject(e) }`) **não derruba** `TC-AJ-SVC-9`: com um `TypeError` forçado na lib, `req.reject(e)` e `throw e` produzem a mesma resposta — mesmo status e a mesma mensagem propagada pelo CAP | O item ficaria "declarado, não provado": a correção pode ser desfeita por acidente sem que a bateria acuse | A correção **ficou** (é o molde certo do próprio arquivo e não regride nada), e o limite virou `DT-CTX-ERRO-NAO-TIPADO-INDISCRIMINAVEL-01` (Baixa) com o gatilho: um observador do caminho de erro **fora** da resposta HTTP. O caso passou a provar o lado observável e declara o limite no corpo |
| F3 | 2 | **Média** | **A guarda de modo na ordem errada quebrou o TC-F2-4.** Posta antes de `recusaConteudoManaged`, ela fez um pedido que devia responder `rule_pack_content_immutable` responder `rule_definition_invalid` | Regressão real: o mesmo pedido passaria a devolver códigos diferentes conforme o caminho — exatamente o defeito irmão do A7 | A guarda foi movida para **depois** de conteúdo e baseline, na mesma ordem do PATCH, com o motivo escrito ao lado. `npm test` de volta a `66 pass, 0 fail` |
| F4 | 1 | Média | **A sonda do A74 não alcançava o defeito pelo caminho óbvio.** Criar a regra de origem com árvore inválida é recusado pelo próprio `before`, que compila toda árvore na escrita | O caso reprovava no fixture, não no defeito | A regra de origem nasce **discreta**, com o `value` do `IN_LIST` ilegível — o caso degenerado que `valorDoSnapshot` declara e repassa adiante ("quem valida é a escrita"). É por aí que a definição ilegível chega ao `copyRule` |
| F5 | 1 | Info | `checkSourceDestination` recusa antes da lib sem contexto de tenant completo (`destination_tenant_context_required`): não é alcançável nesta suíte | A metade do A145 que vive nele não entra no caso | Declarado no corpo do caso; o `listSourceCandidates` é alcançado com o claim `ext_attr.zdn`, que é de onde `subdomainOf` lê |
| F6 | 5 | Info | O A76 precisou de mais que remover o `plan ?? 'FREE'`: o default do registry para `MAX_SOURCES` **é** o do FREE, então a listagem continuava afirmando 1 | A correção parcial não fecharia o item | Entrou `LIMITES_SEM_TIER`, que espelha o que `limitsFor` aplica sem tier reconhecido (`MAX_SOURCES: null`, `MIN_SCAN_MINUTES: 0`), com a nota de que limite novo lá entra aqui — e o caso compara listagem × guarda, acusando a divergência |
| F7 | 1 | Info | Dois pisos anti-vacuidade subiram: `test-credit.js` (13 → 14) e `test-admin-surface.js` (8 → 14) | Nenhum | Ajustados no mesmo ato dos casos novos |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-CTX-ERRO-NAO-TIPADO-INDISCRIMINAVEL-01 | 6 | A correção do A145 está aplicada e nenhuma mutação a defende: `req.reject(e)` e `throw e` dão a mesma resposta para um `TypeError`. **Gatilho:** um observador do caminho de erro fora da resposta HTTP (coletor de `error` do serviço, ou asserção sobre o que o logger recebeu). **Aceite:** `ML8a`/`ML8b` derruba `TC-AJ-SVC-9`, com a saída no anexo da onda | Baixa | A correção não regride nada e é o molde do próprio arquivo; o que falta é o discriminador, e inventá-lo na marra produziria asserção tautológica |
