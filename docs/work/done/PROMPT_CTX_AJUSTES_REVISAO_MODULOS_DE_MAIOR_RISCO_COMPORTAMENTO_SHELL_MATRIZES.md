# PROMPT — Ajustes da revisão, ONDA 3.4: comportamento de `ctx-matrices` e `ctx-rules`

**Ref:** [PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md](../PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md) — a linha 3.4 da tabela de irmãos na §3.3, as subseções **§4.2.1 `ctx-matrices`** (S1–S9) e **§4.2.3 `ctx-rules`** (S22–S30) da §4.2, os cenários da §5.1 que citam os mesmos ids, o §7 "ONDA 3" e a etapa 19 do §8 são a fonte da verdade; este PROMPT executa, não re-decide. [§4 da revisão](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — evidência de cada achado. Moldes a copiar: `apps/ctx-onboarding/webapp/service/Api.js` (embrulho de rede em `network_error` e `Api.guid`), `apps/ctx-matrices/webapp/service/Backend.js` (`UUID_RE`), `apps/ctx-sources/webapp/ext/controller/SystemsListExt.js` (as duas formas de falha de refresh, já tratadas) e o regime de falha do dublê FE entregue na onda 1.
**Pré-requisito:** ondas 0, 1, 2 e os irmãos 3.1, 3.2 e 3.3 fechados — os seis PROMPTs em `docs/work/done/` e o PLAN com o backend da onda 3 registrado (conferido na ETAPA 0). **O regime de falha de refresh do dublê (B85, onda 1) é o que torna estes casos possíveis.**
**Resultado:** a releitura do cabeçalho que falha deixa de virar silêncio e o toast de sucesso deixa de anunciar estado que ninguém confirmou; cadeia de vínculos não termina sem tratador; o toast de rascunho corresponde ao campo salvo e a tarja nomeia a causa; subir vínculo com `sortOrder` empatado produz a ordem pedida; o texto de lista vazia distingue "nada corresponde ao filtro" de "não há nada"; o termo de busca não atravessa a troca de matriz; a página não fica com o conteúdo da matriz anterior sob leitura que rejeita; e o clique na linha respeita a mesma permissão do botão. No `ctx-rules`: versão desconhecida não sai como "Avaliando"; erro de rede e 500 sem corpo chegam ao usuário pelo bundle, com o técnico em `details`; 200 com HTML não é lido como "não tem"; PATCH que falha não apaga a edição em curso; versão ilegível responde "não sei" em vez de "sem alterações"; o item avulso do Select não vaza entre regras; o catálogo de conector não duplica ao reabrir o diálogo; e o `ruleId` da rota não entra cru na URL.

Categoria: **MEIO-TERMO** — a entrega muda o que o usuário vê em falha e o que o app escreve a partir da rota, em dois apps; não toca persistência do backend salvo num ponto declarado (S4). Sem seção de validação profunda.

## Diretivas de Implementação

1. **Consistência de padrão** — Embrulho de rede segue `apps/ctx-onboarding/webapp/service/Api.js`; validação de id de rota segue `UUID_RE` (`ctx-matrices/service/Backend.js`) ou `Api.guid` (`ctx-onboarding`); tratamento de rejeição em cadeia segue `apps/ctx-sources/webapp/ext/controller/SystemsListExt.js`. Nenhuma forma nova é inventada.
2. **Zero breaking changes** — Nenhuma rota, nome de fragmento, id de controle ou chave de i18n **existente** é removida ou renomeada; chave nova entra nos bundles que o `check-i18n` cobra. Caminho que hoje funciona e está correto continua byte a byte.
3. **Leitura antes de escrita** — Ler o trecho antes de editar, no mesmo turno; ancorar por **símbolo**, nunca por número de linha (norma N4). As âncoras da §4.2 são de 2026-09-11.
4. **Validação de premissas externas** — Todo arquivo, símbolo, id de controle e chave de i18n citado tem a existência conferida na ETAPA 0 antes da primeira edição.
5. **Findings** — Registrar na tabela `FINDINGS E DÍVIDA TÉCNICA` ao final de cada etapa, com a saída real.
6. **Premissas de framework** — Sobre UI5, nada além do que os apps já usam. Uma que importa e é medida: `ODataModel#refresh()` falha de **duas** formas — exceção síncrona e promessa rejeitada —, e o dublê da bancada sabe produzir as duas desde a onda 1. Todo `catch` que esta onda escrever trata as duas.
7. **Contrato de retorno de lib externa** — `fetch` **não rejeita** por status HTTP: 500 e 404 chegam como resposta resolvida, e só falha de rede rejeita. É por isso que `fetch().then(check)` sem ramo de rejeição (S23) deixa o erro de rede passar cru até a caixa, e é o contrato que o embrulho existe para cobrir.
8. **O app roda do `dist/`, não do `webapp/`.** Toda edição em `apps/*/webapp/` exige rebuild antes de qualquer observação de tela, e `tools/check-dist.js` fecha a cadeia `check:front` comparando `mtime`. A ETAPA 8 faz o rebuild; nenhuma conclusão sobre comportamento em tela vale antes dele.
9. **Toda correção que recusa ou esconde algo prova que não recusa o legítimo.** Sete itens endurecem um caminho (S1, S2, S8, S9, S24, S26, S30). Cada caso traz o par: o que passa a ser barrado **e** o irmão legítimo que continua passando.
10. **A ordem das etapas é a prova.** As sondas nascem antes, rodam contra o código atual e a saída vai para o anexo. Caso que já passe verde é declarado como ausência de caso.
11. **Mutação conferida por TEXTO** contra backup independente, `maxBuffer` explícito, linha de base verde exigida. A bancada do shell imprime bastante: `maxBuffer` de 1 MB faz **qualquer** mutação parecer que morde (F6 da onda 1).
12. **Uma bateria por vez**; nunca `npm test` do backend concorrendo com `npm run lint` do shell ou com `mbt build`.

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

Quarto dos seis irmãos da onda 3 e o **primeiro do shell**. O backend fechou nos irmãos 3.1 a 3.3; daqui em diante o perímetro é `mav-context-engine-shell`, a bancada é `tools/test-verbos-runtime.js` (172 casos hoje) e a porta é `npm run lint` → `check:front`.

Os dezoito itens se organizam em três famílias, e as três têm a mesma assinatura: **a tela afirma mais do que sabe**.

A primeira é a rejeição engolida. `_refreshHeader` do `ctx-matrices` faz `_loadMatrix().catch(function () {})`, e os cinco chamadores — salvar, publicar, ativar e os dois confirmadores — anunciam sucesso com o cabeçalho velho na tela (S1). Duas cadeias de vínculos terminam sem tratador (S2). No `ctx-rules`, quatro chamadas `fetch().then(check)` não tratam rejeição, e como `fetch` só rejeita por falha de **rede**, o erro cru chega à caixa do usuário (S23); o fallback de `normalizeError` escreve `HTTP 500` em `err.message`, que é o que a caixa mostra (S25); e um 200 com corpo HTML é lido como "não tem nenhum" em vez de erro (S24).

A segunda é o estado que atravessa a navegação. O termo de busca do `sfBindings` sobrevive à troca de matriz (S7); a página fica com o conteúdo da matriz anterior quando a leitura da nova rejeita, com `_matrixId` já trocado — e um PATCH pode sair com a chave nova e o `_original` da antiga (S8); o item avulso do Select de fonte vaza da regra A para a regra B (S28); e o catálogo de conector duplica quando o diálogo é reaberto antes de a primeira resposta chegar (S29).

A terceira é o texto que não corresponde ao fato. O toast de rascunho aparece para salvamento que não abre rascunho (S3); a tarja de rascunho não diz a causa e o flip acontece por campo que não deveria flipar (S4, que **é o único item desta onda que toca o backend**); o texto de lista vazia afirma ausência total sob filtro ativo (S6); versão desconhecida sai como "Avaliando" em verde (S22); e versão ilegível responde "sem alterações" (S27).

Fecham a lista dois itens de permissão e de rota: o clique na linha abre diálogo editável para quem não pode editar (S9), e o `ruleId` da rota entra cru na URL em quatro caminhos — a `probe-l18` observou o `pathname` virar `RuleMatrices(<uuid>)` (S30).

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

```bash
ls docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_{FRONTEIRA,BANCADA,CONCORRENCIA,COMPORTAMENTO_PIPELINE,COMPORTAMENTO_SERVICO,COMPORTAMENTO_IA}.md
grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md | head -1
( cd ../mav-context-engine-shell && node tools/test-verbos-runtime.js 2>&1 | tail -2 )   # 172 casos, OK
( cd ../mav-context-engine-shell && ls node_modules | wc -l )
```

- Qualquer um vazio ou ≠ 0 → **ABORTAR**. A linha `= 172 caso(s).` é a **referência desta onda**: nenhum caso pode sumir.

### 0.1 Ancoragem por símbolo — `ctx-matrices`

- [ ] `grep -n "_refreshHeader" apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` → a função e os chamadores (S1).
- [ ] `grep -n "_loadBindings\|_loadScopes" apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` → as cadeias sem tratador (S2).
- [ ] `grep -n "msgSaved" apps/ctx-matrices/webapp/i18n/i18n.properties` e `grep -n "digestEveryMinutes" apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` (S3).
- [ ] `grep -n "contentDraftExplain" apps/ctx-matrices/webapp/i18n/i18n.properties apps/ctx-matrices/webapp/model/Lifecycle.js` e, no backend, `grep -n "flipToDraft\|MATRIX_DRAFT_FIELDS" ../mav-context-engine/srv/service.js` (S4 — **único item que cruza para o backend**).
- [ ] `grep -n "_move\|sortOrder" apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` (S5).
- [ ] `grep -n "noDataText" apps/ctx-matrices/webapp/view/MatrixList.view.xml apps/ctx-matrices/webapp/view/fragments/LinkRulesDialog.fragment.xml apps/ctx-matrices/webapp/view/fragments/LinkSourcesDialog.fragment.xml` (S6).
- [ ] `grep -n "sfBindings\|_onRouteMatched" apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` (S7, S8).
- [ ] `grep -n "onBindingPress\|canAdmin" apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js apps/ctx-matrices/webapp/view/MatrixObjectPage.view.xml` (S9).

### 0.2 Ancoragem por símbolo — `ctx-rules`

- [ ] `grep -n "versionsUnknown\|iLastPublishedAt\|_applyEvaluationSummary" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` (S22).
- [ ] `grep -n "fetch(" apps/ctx-rules/webapp/model/backend.js` → as quatro chamadas sem ramo de rejeição (S23); `grep -n "network_error" apps/ctx-onboarding/webapp/service/Api.js` → o molde.
- [ ] `grep -n "function soft\|content-type" apps/ctx-rules/webapp/model/backend.js` e `grep -n "oJson.value" apps/shared/odata-paging.js` (S24).
- [ ] `grep -n "normalizeError" apps/ctx-rules/webapp/model/backend.js apps/shared/api-error.js` (S25).
- [ ] `grep -n "bClearConnector\|onConflict" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` (S26).
- [ ] `grep -n "_differsFromPublished" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` (S27).
- [ ] `grep -n "_fillSelects\|attachPatternMatched" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` (S28).
- [ ] `grep -n "_connectorTypesFilled" apps/ctx-rules/webapp/controller/RulesList.controller.js` (S29).
- [ ] `grep -n "ruleId" apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js | head` → os quatro caminhos de URL (S30); `grep -n "UUID_RE" apps/ctx-matrices/webapp/service/Backend.js` → o molde.

Divergência → **PARAR**.

**Runtime:** n/a (only static) — etapa de leitura/verificação.

---

## ETAPA 1 — As sondas nascem antes (Complexidade: Alta)

**Arquivos:** `tools/test-verbos-runtime.js` (e `tools/fe-extension-api-double.js` só se faltar regime).

Nenhuma linha de `apps/*/webapp/` é editada nesta etapa. A saída vai para `docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda3-4-sondas-antes.txt` (no repositório do backend, onde vive o anexo do PLAN).

Um caso por item, com o id `TC-AJ-SHM-<n>`. Regras:

- **Rejeição engolida (S1, S2, S23):** o caso exige que a rejeição **chegue** ao tratador de erro do controller (`fail()`/`showError`) e que nenhum toast de sucesso saia. O dublê já sabe rejeitar **e** lançar; o caso cobre as duas formas.
- **Estado que atravessa (S7, S8, S28, S29):** o caso navega duas vezes — A, depois B — e afirma sobre o estado observável em B. Caso que só olha A não discrimina.
- **Texto que não corresponde (S3, S6, S22, S27):** o caso afirma **qual** chave de i18n foi usada, nunca o texto renderizado; texto muda com tradução, chave não.
- **Permissão e rota (S9, S30):** o caso afirma o efeito — nenhum PATCH emitido, `pathname` que continua em `Rules(...)` —, nunca a presença do `if` no fonte.
- **S4** tem duas metades: o flip por campo é do backend e seu caso vive em `test/integration/` do `mav-context-engine`; a tarja que nomeia a causa é do shell. As duas entram nesta etapa.

### Validação da Etapa 1

**Estática:** `git -C ../mav-context-engine-shell diff --name-only -- apps/` → sem saída; `node --check` em cada arquivo tocado.

**Runtime:** `node tools/test-verbos-runtime.js` → os casos novos **reprovam nomeadamente**, e os 172 existentes continuam passando. Saída no anexo.

---

## ETAPA 2 — `ctx-matrices`: a rejeição chega, e o toast não mente (S1, S2, S3, S6) (Complexidade: Alta)

**Arquivos:** `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js`, `controller/MatrixList.controller.js`, `view/MatrixList.view.xml`, `view/fragments/LinkRulesDialog.fragment.xml`, `view/fragments/LinkSourcesDialog.fragment.xml`, `i18n/i18n.properties`.

- **S1** — `_refreshHeader` propaga a rejeição para `fail()`; os chamadores que hoje só emitem toast passam a exibir o aviso e a **não** marcar a versão anterior como "em vigor". O `.catch` que engole fica só no ramo de 401, que o `session-guard` já trata.
- **S2** — `.catch(function (err) { that.fail(err); })` antes do `.finally` nos dois confirmadores, com a cadeia devolvida por `return`; `_loadBindings` e `_loadScopes` deixam de devolver `Backend.list().then()` sem tratador.
- **S3** — o toast é escolhido pelo campo salvo: `digestEveryMinutes` está fora das duas listas de flip e é lido ao vivo pelo digest, então só `name`, `description` e `firstMatchWins` respondem com a frase de rascunho. O JSDoc é alinhado ao código depois da mudança.
- **S6** — `noDataText` escolhido pelo estado: texto de "nada corresponde ao filtro" com busca ativa, e o de ausência total só com a coleção vazia sem filtro. Vale para a lista e para os dois diálogos.

### Validação da Etapa 2

**Estática:** `grep -n "catch" no controller` → nenhum `.catch` vazio fora do ramo de 401; chaves novas presentes nos bundles (`node tools/check-i18n.js`).

**Runtime:** `node tools/test-verbos-runtime.js` → `TC-AJ-SHM-*` de S1, S2, S3 e S6 verdes, com os 172 preservados.

---

## ETAPA 3 — `ctx-matrices`: ordem, navegação e permissão (S5, S7, S8, S9) (Complexidade: Média)

**Arquivos:** `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js`, `view/MatrixObjectPage.view.xml`.

- **S5** — `_move` renumera os empatados em vez de gravar só o par; a ordem final é a pedida.
- **S7** — `_onRouteMatched` zera o `sfBindings` junto com `/editMode`.
- **S8** — o catch de `_loadAll` volta à lista, como `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` já faz, em vez de deixar na tela o conteúdo da matriz anterior com a chave nova.
- **S9** — a rota de clique na linha respeita a mesma permissão do botão Editar: sem `canAdmin`, o diálogo abre em leitura (sem Salvar) ou não abre.

### Validação da Etapa 3

**Runtime:** `node tools/test-verbos-runtime.js` → os quatro casos verdes; `node tools/check-view-integrity.js` e `node tools/check-ux.js` → exit 0.

---

## ETAPA 4 — `ctx-rules`: o erro chega ao usuário pelo bundle (S23, S24, S25) (Complexidade: Média)

**Arquivos:** `apps/ctx-rules/webapp/model/backend.js`, `apps/shared/odata-paging.js`.

- **S23** — o cliente embrulha a rejeição de rede, no molde de `apps/ctx-onboarding/webapp/service/Api.js`: a caixa mostra texto do bundle e o técnico fica em `details`.
- **S24** — a leitura confere `content-type` e o parse antes de concluir; corpo não-JSON em rota de dados vira `{ok:false}`, nunca `{ok:true, rows:[]}`.
- **S25** — o fallback de `normalizeError` deixa de escrever em `err.message`; a frase vem do bundle e o status fica em `details`.

**Cuidado declarado:** `apps/shared/odata-paging.js` é **compartilhado** pelos oito apps. A mudança do S24 é aditiva (conferir antes de concluir), e `tools/check-shared.js` mais `tools/test-odata-paging.js` fecham a cadeia — se algum outro app depender de `{ok:true, rows:[]}` para corpo não-JSON, isso é finding, não ajuste silencioso.

### Validação da Etapa 4

**Runtime:** `node tools/test-odata-paging.js`, `node tools/test-api-error.js`, `node tools/check-shared.js` e `node tools/test-verbos-runtime.js` (um por vez) → exit 0.

---

## ETAPA 5 — `ctx-rules`: o que a tela sabe e o que ela não sabe (S22, S26, S27, S28, S29) (Complexidade: Alta)

**Arquivos:** `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js`, `controller/RulesList.controller.js`, `view/RuleObjectPage.view.xml`.

- **S22** — com `RuleVersions {ok:false}`, `iLastPublishedAt` deixa de virar `0`: o efeito sai como `versionsUnknown`, e o resumo do cabeçalho e o ObjectStatus refletem o desconhecimento em vez de verde.
- **S26** — o catch deixa de tratar a falha do próprio PATCH como commit: sem `_load` no erro, e sem segundo `_load` disparado pelo `onConflict` no mesmo erro.
- **S27** — `_differsFromPublished` devolve o estado "não sei" quando a definição não é JSON, em vez de `false`.
- **S28** — o item avulso do Select de fonte é limpo no `attachPatternMatched`.
- **S29** — a flag `_connectorTypesFilled` é gravada **antes** do pedido, ou o preenchimento reconcilia por chave.

### Validação da Etapa 5

**Runtime:** `node tools/test-verbos-runtime.js` → os cinco casos verdes; `RulesList`, que não tinha caso na bancada, passa a ter.

---

## ETAPA 6 — O id da rota não entra cru na URL (S30) (Complexidade: Média)

**Arquivos:** `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js`.

O `ruleId` é validado/codificado antes de montar a URL no GET, no PATCH, no DELETE e no `$filter`, no molde de `UUID_RE` (`ctx-matrices/service/Backend.js`) ou `Api.guid` (`ctx-onboarding`). O verbo recusa antes de montar a URL, ou codifica — e o `pathname` observado continua em `Rules(...)`, nunca `RuleMatrices(...)`.

### Validação da Etapa 6

**Runtime:** o caso com `ruleId = 'x)/../RuleMatrices(<uuid>'` e `ruleId = 'a#b'` verde nos quatro caminhos; `node tools/check-urls.js` → exit 0.

---

## ETAPA 7 — S4: o flip por campo e a tarja que nomeia a causa (Complexidade: Média)

**Arquivos:** `mav-context-engine/srv/service.js`, `apps/ctx-matrices/webapp/model/Lifecycle.js`, `i18n/i18n.properties`.

O **único item desta onda que cruza para o backend**. O flip para rascunho passa a filtrar por campo — mudança de `enabled`/`active` de vínculo não abre rascunho —, e `Lifecycle.decorate` deixa de pôr `contentDraftExplain` em todo status draft, nomeando a causa. As duas frases sobre o mesmo clique passam a concordar.

**Cuidado:** esta etapa altera `srv/service.js`, então a bateria do backend (`npm test`) entra na validação junto com a do shell.

### Validação da Etapa 7

**Runtime:** `( cd ../mav-context-engine && npm test )` → sem regressão contra `onda3-3-backend-test.txt`; `node tools/test-verbos-runtime.js` → o caso do shell verde.

---

## ETAPA 8 — Rebuild do artefato servido (Complexidade: Baixa)

**Arquivos:** `apps/*/dist/` (gerado).

O app roda do `dist/`. Depois de toda edição em `webapp/`, rebuild e conferência:

```bash
npm run build            # tools/check-mbt.js barra o mbt que não builda neste caminho
node tools/check-dist.js # cadeia webapp/ → dist/ → .mtar em ordem
```

Nenhuma conclusão sobre comportamento em tela vale antes deste passo (risco R9 do PLAN).

---

## ETAPA 9 — As mutações da onda (Complexidade: Média)

Uma por item, sobre cópia com backup independente, com a linha de base verde exigida e `maxBuffer` de 64 MB. Cada mutação é a que o item da §4.2 nomeia, e tem de derrubar **exatamente** o caso nomeado.

### Validação da Etapa 9

**Runtime (obrigatória):** tabela preenchida com a saída real em `.../onda3-4-mutacoes.txt`. Mutação que não derrubar o caso nomeado é **finding crítico** — e, pelo que as ondas 3.1 a 3.3 mediram, é mais provável do que parece: item corrigido sem sonda escrita antes não tem quem o defenda.

---

## ETAPA 10 — Validação consolidada (Complexidade: Baixa)

**Runtime (obrigatória):**

- [ ] `( cd ../mav-context-engine-shell && NO_COLOR=1 npm run lint )` → `exit=0`, com `check:ws`, `check:deps`, `check:apps` e `check:front` inteiros; gravado no anexo.
- [ ] `node tools/test-verbos-runtime.js` → `= <N> caso(s).` com N ≥ 172 + os casos novos, e `OK — nenhum caso falhou.`
- [ ] `( cd ../mav-context-engine && NO_COLOR=1 npm test )` → `0 fail` (a ETAPA 7 toca o backend); `npm run lint` e `npm run lint:docs` em `exit=0`.
- [ ] `npx cds compile db/schema.cds --to csn | sha256sum` → idêntico ao `csn-antes.sha256`.
- [ ] `git status --porcelain` dos dois repositórios no anexo.

---

## ETAPA 11 — Sincronização de registries e arquivamento (Complexidade: Trivial)

**Arquivos:** `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` (cabeçalho), este PROMPT, `docs/INDEX.md` (gerado).

Última etapa, sempre. Operações git nunca são etapa.

### 11.0 Inventário de `PENDENTE-CONSUMIDOR` (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" ../mav-context-engine/db/ ../mav-context-engine/srv/ ../mav-context-engine/mtx/ apps/ tools/` → cada hit com a frente dona; os de 2026-09-12 são da **onda 5**.
- [ ] Chave de i18n nova sem consumidor, ou id de controle sem uso: consumido, ou comentado com marcador e frente, ou apagado. `node tools/check-i18n.js` cobra os órfãos.

### 11.1 Dívidas resolvidas/descartadas

- [ ] Nenhuma prevista.

### 11.2 Dívidas novas residuais

- [ ] Mutação que sobreviver ao fim da ETAPA 9 vira DT com comando, output esperado e gatilho, nos dois registries no mesmo ato.
- [ ] Item cujo efeito só se observe em navegador entra como `DT-VALIDATION-RUNTIME-PENDING-<NN>`, com os passos exatos da sessão de tela — nunca "smoke pendente".

### 11.3 Marco na RESOLVIDA

- [ ] Nova seção `## §45 — Ajustes da revisão, onda 3.4: ctx-matrices e ctx-rules (…_COMPORTAMENTO_SHELL_MATRIZES)` (ou o próximo livre), com o que entrou, os vereditos verbatim, a tabela de mutações e o que fica para 3.5 e 3.6. Acrescentar a linha ao **índice**.

### 11.4 Irmão registrado no PLAN, PROMPT arquivado, PLAN fica

- [ ] Status do PLAN → acrescentar `3.4 (COMPORTAMENTO_SHELL_MATRIZES, AAAA-MM-DD)`.
- [ ] Com as três portas atravessadas: mover este PROMPT para `docs/work/done/`.
- [ ] Reescrever os links relativos **no arquivo já movido**: o par da revisão passa a ser irmão; o PLAN sobe um nível; processo e normas ganham um nível; anexos idem. **Os padrões estão descritos em palavras de propósito** — a troca vai por script, fora do documento. Conferir com saída vazia:
      `grep -o "](\.\{0,2\}[^)#]*\.md)" docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_COMPORTAMENTO_SHELL_MATRIZES.md | sed 's/^](//; s/)$//' | sort -u | while read -r l; do [ -e "docs/work/done/$l" ] || echo "QUEBRADO $l"; done`
- [ ] `npm run gen:index`; `grep -rln --include="*.md" "work/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_COMPORTAMENTO_SHELL_MATRIZES" docs/ | grep -v "/done/"` → vazio.

### Validação da Etapa 11

- [ ] `ls docs/work/done/PROMPT_…_COMPORTAMENTO_SHELL_MATRIZES.md docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → 2 arquivos.
- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → contém `3.4 (COMPORTAMENTO_SHELL_MATRIZES`.
- [ ] `npm run gen:index && npm run lint:docs` → exit 0.

**Runtime:** n/a (only static).

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas, ancorando por símbolo nos dois apps | Baixa | somente leitura |
| 1 | As 18 sondas nascem antes, na bancada do shell | Alta | `tools/test-verbos-runtime.js` |
| 2 | `ctx-matrices`: rejeição que chega e toast que não mente (S1, S2, S3, S6) | Alta | controller, views, i18n |
| 3 | `ctx-matrices`: ordem, navegação e permissão (S5, S7, S8, S9) | Média | controller, view |
| 4 | `ctx-rules`: erro pelo bundle, não cru (S23, S24, S25) | Média | `model/backend.js`, `apps/shared/odata-paging.js` |
| 5 | `ctx-rules`: o que a tela sabe e o que não sabe (S22, S26, S27, S28, S29) | Alta | controllers, view |
| 6 | O id da rota não entra cru na URL (S30) | Média | `RuleObjectPage.controller.js` |
| 7 | S4: flip por campo (backend) + tarja que nomeia a causa (shell) | Média | `srv/service.js`, `model/Lifecycle.js`, i18n |
| 8 | Rebuild do artefato servido | Baixa | `apps/*/dist/` |
| 9 | As 18 mutações, uma por vez | Média | somente execução + anexo |
| 10 | Validação consolidada: as duas bancadas, os dois lints, CSN | Baixa | somente execução + anexo |
| 11 | Inventário de marcadores, marco na RESOLVIDA, irmão no PLAN, arquivamento | Trivial | RESOLVIDA, PLAN, este PROMPT |

**Ordem:** 0 → 1 → … → 11. A ETAPA 1 é pré-requisito de todas; 2 a 7 são independentes entre si; a 8 vem depois de toda edição em `webapp/`.

## FINDINGS E DÍVIDA TÉCNICA

Preenchida durante a execução, uma linha por finding.

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | Âncoras da §4.2 são de 2026-09-11 e o shell recebeu a onda 1 desde então (`tools/fe-extension-api-double.js`, `tools/test-verbos-runtime.js`) | Nenhum: a norma N4 manda ancorar por símbolo | Vale o símbolo |
| F2 | 1 | Média | A sonda do S30 dava a recusa por provada porque o `showError` ausente no dublê fazia o próprio `catch` de `_load` estourar — "recusou" por TypeError, não pela guarda | Caso verde sem medir a guarda | Dublê ganhou `showError`/`getRouter` e a asserção passou a exigir `code === "invalid_route_id"` |
| F3 | 6 | Média | `_guid` lançava **síncrono** dentro de `_load`, de `onSave` e do `then` do `onDelete`: a exceção não tinha tratador e a tela ficava presa no `busy`, sem dizer o que houve | Recusa correta, efeito pior que o defeito | A conferência corre dentro da cadeia (`_load`) ou em `try/catch` que mostra o erro e devolve o `busy` |
| F4 | 1 | Baixa | Fixture do `TC-AJ-SHM-26` tinha `_valueLines: ""` com operador `EQ`: `onSave` devolvia em `fieldError` antes de qualquer requisição, e o caso "passava" sem alcançar o caminho | Sonda vazia | Fixture corrigida; a asserção de anti-vacuidade (nenhuma carga **e** nenhum conflito) foi a que denunciou |
| F5 | 4 | Média | `tools/test-odata-paging.js` fixava o contrato ANTIGO ("resposta sem `value` não quebra: devolve lista vazia") — o caso existente era a afirmação que o S24 vem desfazer | Mudança de contrato em módulo compartilhado | Caso reescrito para o contrato novo, com o gêmeo legítimo (`value: []`) ao lado; `sync-shared` + `check-shared` fecharam a cadeia nas 9 cópias |
| F6 | 9 | **Alta** | O comparador de caso do executor de mutação casava por **substring**: `TC-AJ-SHM-2` achava a linha do `TC-AJ-SHM-22` e reportava "não derrubou" com a suíte vermelha (`exit=1`) | Dois findings críticos falsos (M2, M3) | Matcher passou a casar por palavra (`(?![0-9])`); as duas mutações derrubam |
| F7 | 9 | **Alta** | A mutação do S24 apagava só a guarda, deixando `concat(oJson.value)` estourar `TypeError` — o caso passava por exceção, não pelo comportamento medido | Mutação que "não derruba" por não reverter o código antigo | Mutação passou a restaurar a linha original inteira (guarda + `concat`) |
| F8 | 9 | Média | Corpo HTML era barrado **duas vezes** (porta e paginador): a mutação de qualquer uma deixava o caso verde, e as duas guardas ficavam sem prova | Redundância cega na bateria | O caso ganhou a asserção que só cada guarda alcança (leitura de entidade × JSON sem `value`), e cada metade ganhou a sua mutação (M12, M12b) |
| F9 | 9 | Baixa | Âncoras de mutação escritas em LF não casavam nos arquivos do shell, que estão em **CRLF** | Mutação dada por impossível num arquivo que a contém | Executor converte a âncora para o fim de linha do arquivo |
| F10 | 10 | Baixa | A bateria de mutação reescreve os arquivos ao reverter, e o `mtime` novo deixa o `check-dist` acusando `dist/` defasado | `npm run lint` vermelho depois de uma bateria verde | Rebuild **depois** da ETAPA 9, não só depois da 7 |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | Nenhuma. As 19 mutações derrubaram o caso nomeado, e nenhum item ficou sem discriminador | — | — |
