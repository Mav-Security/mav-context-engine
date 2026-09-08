# PROMPT — Copiloto: manutenção de conversas (renomear, excluir) e a integridade que ela obriga a consertar

**Ref:** [PLAN_CTX_COPILOT_MANUTENCAO_CONVERSAS.md](PLAN_CTX_COPILOT_MANUTENCAO_CONVERSAS.md) (fonte da verdade — este PROMPT executa, não re-decide; em especial §3.2 (o invariante do rename), §3.3 (a árvore e a atomicidade), §3.4 (a autorização estendida), §3.5 (o modo `ANULA`) e §3.6 (o segundo alvo, com o critério de qualidade)); [ADR-0038](../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) r.1/r.7. Moldes: `srv/lib/retention.js:24-25` e `:104-166` (a ordem de expurgo que a exclusão herda), `srv/lib/referential-integrity.js:205-222` (`cleanupOperationalRows` — o ramo de anular já existe, para `Jobs`), `srv/ai-service.js:800` (a guarda de dono do `chat`), `srv/ai-service.js:161-167` (`TurnoPerdido` — reversão de tx), `apps/ctx-sources/webapp/ext/controller/SystemsListExt.js:372-389` (o único rename do produto), `apps/shared/base-controller-core.js:634-647` (`confirm`) e `:546-561` (`loadFragment`).
**Pré-requisito:** **a onda 1 executada e arquivada** — [PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO](PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md). Ela reescreve o `masterBar` que esta onda toca e instala no `montarChat` o `loadFragment` que esta onda estende. Verificar na ETAPA 0.
**Resultado:** no DEV, cada conversa tem Renomear e Excluir num segundo alvo do próprio item. Renomear muda **só** o título (`LASTAT` e `TURNS` idênticos no SQL bruto). Excluir apaga mensagens, traces e conversa numa transação atômica, e a tela volta ao estado de conversa nova se a excluída era a aberta. O TenantAdmin faz as duas em conversa alheia; um terceiro recebe 403 com o banco intacto. **E excluir um Sistema deixa de apagar as conversas daquele escopo** — elas sobrevivem com escopo nulo e "(recorte removido)", que é o que o schema sempre prometeu. O extrato de créditos devolve o mesmo `aiTokens` antes e depois.

Classe de risco da ENTREGA ([PROMPT_GUIDE §5.5](../process/PROMPT_GUIDE.md)): **CRÍTICO**. Cria a primeira escrita de estado do `/ai`, e uma delas é **destrutiva e irreversível** sobre uma árvore de três entidades sem cascade nem constraint de banco; toca integridade referencial de quatro pais graváveis e a autorização entre usuários do mesmo tenant. Seção `ATALHO DE VALIDAÇÃO PROFUNDA` mantida e preenchida ao final.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar o que existe: a ordem e a disciplina de expurgo de `retention.js`, a forma de `cleanupOperationalRows`, a guarda de dono do `chat`, a reversão de tx do `TurnoPerdido`, e o `confirm`/`loadFragment`/`toast` do `base-controller-core`.
2. **Zero breaking changes** — `chat`, `ScopeInput`, `ChatResult`, `conversationStats`, o schema e os prompts não mudam. As três projeções permanecem `@readonly` (PLAN P6): a escrita nasce como **action**, nunca como afrouxamento de projeção.
3. **Leitura antes de escrita** — As linhas foram medidas em 2026-09-07; o arquivo evolui, e a onda 1 mexeu no controller e na view do copiloto. Ler antes de editar, no mesmo turno.
4. **Validação de premissas externas** — Toda entidade, módulo, constante, âncora e ferramenta citada é verificada na ETAPA 0 antes da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa.
6. **Premissas de framework** — `this.confirm()` e `loadFragment` do core são API em uso validado. **`ListItemBase#type="DetailAndActive"` + `detailPress` NÃO é** — é hipótese (PLAN §3.6, R1): a biblioteca do UI5 não está no repositório para ser citada, e o glifo e o nome acessível do botão de detalhe vêm dela. A ETAPA 5 é **porta**: verificar em navegador e decidir pelo P9 do PLAN — **o critério é qualidade, não custo**. Não fundamentar nada na marcação de evento do `sap.m`.
7. **Contrato de retorno de lib externa** — O que governa fluxo é o contrato do **próprio backend**: o CAP **não faz deep-delete** nesta árvore — `AiMessages.conversation` e `AiTraces.conversation` são `Association`, não `Composition`, e o produto não gera constraint de integridade, então apagar a conversa apaga UMA linha e nada reclama. A ETAPA 0 confere e PARA em divergência.
8. **O rename escreve `title` e nada mais** (PLAN §3.2) — `lastAt` é a chave temporal da retenção, e tocá-la rejuvenesce a conversa e estica o expurgo em 90 dias, com a suíte verde. Um `UPDATE` de rename que contenha `lastAt` é defeito, não estilo.
9. **A exclusão é atômica e completa** (PLAN §3.3) — uma `cds.tx`, ordem `AiMessages → AiTraces → AiConversations`, `affectedRows` por passo, reversão total em qualquer falha. Exclusão parcial não é estado degradado tolerável: a mensagem órfã segue ocupando o `clientTurnId` da UNIQUE **global** e faz um reenvio pagar duas gerações para devolver 500.
10. **A bancada antes da entrega** — no backend o motor do dublê não conhece `DELETE`; no shell, dependência AMD nova ou membro novo no `alvo` derrubam os casos que passam por `montarChat`. As duas extensões são ETAPAs próprias e **anteriores**.
11. **Nenhum erro novo** — vazio no rename é `fieldRequired('title')`; proibição é `aiConversationForbidden`; conversa inexistente é `aiConversationNotFound`. Os três existem. Acima de 120 **não é recusa**: `tituloDe` trunca e o `Input` tem `maxLength`.
12. **Apps rodam de `dist/`** — `check-dist` é o último elo de `npm run lint` e fica vermelho de propósito entre a edição e o rebuild. `mbt` do PATH, máquina acordada.
13. **Medir o estado antes e depois de cada etapa** — sessão paralela reverteu trabalho neste shell duas vezes em 2026-09-06/07.
14. **Texto padrão é da view; `_t` nunca num construtor de estado** — regra `qualidade-ui.md §21`, nascida da regressão F5 da onda 1 (chave crua no `noDataText` porque `_emptyState()` roda antes do bundle). Os diálogos desta onda ligam todo texto padrão por i18n na view; o controller só calcula o parametrizado (o título da conversa no diálogo de ações, o termo da confirmação). E esta onda é o **gatilho** da `DT-CTX-COPILOT-HELPER-T-DUPLICADO-01` (o `_t` do copiloto duplica o `t()` do core com bundle cacheado): na ETAPA 0, perguntar ao operador se a migração para `this.t()` entra aqui ou fica na DT — não decidir sozinho, porque troca todas as chamadas do controller.

## Protocolo de execução (obrigatório para o agente executor)

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA**; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → 10).
3. **Read antes de Edit, no MESMO turno.**
4. **Ao fechar cada etapa** — rode o bloco de validação e reporte 1-2 linhas verbatim.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora inexistente; shape/contrato difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira. **Parada própria desta onda:** se a porta da ETAPA 5 reprovar, execute o caminho do PLAN §3.6 escolhido pelo critério de qualidade e registre — não invente um terceiro.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN decide, registrar finding não-crítico.
7. **Deploy não é parada.**
8. **RELATÓRIO FINAL** no formato do §10.4; git nunca (operador).

## Contexto

A onda 1 entregou a tela (dois eixos, `+`, busca, Desempenho em diálogo). Esta onda acrescenta **manutenção**: cada conversa ganha Renomear e Excluir. Isso atravessa a fronteira do backend — `AiConversations`, `AiMessages` e `AiTraces` são `@readonly` por contrato declarado, não há nenhuma action de escrita no `/ai`, e a árvore da conversa não tem cascade nem constraint. A investigação que precedeu este par encontrou, de quebra, um defeito já em produção que a onda esbarraria em cheio: as três arestas de escopo de `AiConversations` estão classificadas como `LIMPA` (que é DELETE) enquanto o comentário da própria linha e o `db/schema.cds` prometem que a conversa sobrevive com escopo nulo. O operador decidiu corrigir anulando.

**Dois repositórios:** `mav-context-engine` (raiz deste documento) e `mav-context-engine-shell` (`../mav-context-engine-shell`).

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Média — bloqueador)

**Arquivos:** somente leitura.

### 0.1 Pré-requisito: a onda 1 entregue

```bash
# backend
grep -c "renameConversation\|deleteConversation" srv/ai-service.cds     # 0 (ainda não existem)
grep -c "const ANULA" srv/lib/referential-integrity.js                  # 0
# shell — a onda 1 tem de estar no lugar
grep -c 'id="inpSearchConversations"' apps/ctx-copilot/webapp/view/Copilot.view.xml   # 1
grep -c 'id="btnStats"' apps/ctx-copilot/webapp/view/Copilot.view.xml                # 1
grep -c "loadFragment:" tools/test-verbos-runtime.js                                  # >= 1 (o alvo do montarChat)
grep -c "selMatrix" apps/ctx-copilot/webapp/view/Copilot.view.xml                     # 0
```

Qualquer divergência → **PARAR**: a onda 1 não está integrada, e esta onda constrói em cima dela.

### 0.2 Ancoragem — backend

- [ ] `grep -n "conversation : Association to AiConversations" db/schema.cds` → 2 hits: `:963` (AiTraces, **anulável**) e `:1076` (AiMessages, **not null**); nenhuma é `Composition`. Se alguma for, o CAP faz deep-delete e o desenho da ETAPA 2 muda — **PARAR** (Diretiva 7)
- [ ] `grep -n "^const BLOQUEIA = \|^const LIMPA = \|^const BLOQUEIA_ATIVOS_ANULA_TERMINAIS = " srv/lib/referential-integrity.js` → 32 / 33 / 34; `grep -c "mode: LIMPA, label: 'AiConversations'"` → **3** (`:59`, `:94`, `:131`); `sed -n 205,222p` → o ramo `LIMPA` = `DELETE.from` e o `BLOQUEIA_ATIVOS_ANULA_TERMINAIS` = `UPDATE(...).set({ [edge.fk]: null })` (o molde do ramo novo)
- [ ] `sed -n 53,59p srv/lib/referential-integrity.js` → o comentário que promete "escopo nulo" **imediatamente acima** da aresta que apaga; `sed -n 1041,1046p db/schema.cds` → a mesma promessa no schema
- [ ] `grep -n "^const TITLE_MAX_CHARS\|^function tituloDe\|title: tituloDe(pergunta)" srv/ai-service.js` → 120 / 305 / 891; `grep -n "title : String(120) not null" db/schema.cds` → 1048
- [ ] `grep -n "UPDATE(ENT_CONVERSATIONS)" srv/ai-service.js` → o único UPDATE hoje (`:1071-1073`), escrevendo `turns` e `lastAt` — o contraexemplo do invariante da Diretiva 8
- [ ] `grep -n "'mav.context.AiConversations': {" srv/lib/retention.js` → ~161, com `key: 'lastAt'`, `antiJoin` e `cursor: true`; `sed -n 24,25p` → a ordem `AiMessages → AiTraces → AiConversations`
- [ ] `grep -n "^const idDe\|^function podeAuditar\|PAPEIS_DE_AUDITORIA = " srv/ai-service.js` → 574 / 576 / 125; `grep -n "conversa.createdBy !== dono" srv/ai-service.js` → 800 (a guarda que as duas actions replicam, com o ramo de auditor); `grep -n "createdBy : String(255) not null" db/schema.cds` → 1055
- [ ] `sed -n 408,417p test/lib/test-ia-conversa.js` → o motor trata `q.UPDATE` e depois **lança**; `grep -c "q.DELETE" test/lib/test-ia-conversa.js` → **0** (o ramo a criar na ETAPA 1)
- [ ] `sed -n 42,48p test/lib/test-referential-map.js` → `PAIS_GRAVAVEIS` com 4 nomes, sem `AiConversations`; `grep -n "function serviceEntities(m, service = 'MainService')\|function serviceOperations(m, service = 'MainService')" test/lib/support/csn.js` → 65 / 85; `sed -n 136,137p test/lib/test-model-coverage.js` → os dois call sites sem argumento
- [ ] `grep -c "@readonly" srv/ai-service.cds` → 3; `grep -n "@(requires: \['AI.Read'\])" srv/ai-service.cds` → 27 (o `requires` é do serviço; nenhuma entrada tem anotação própria)
- [ ] `grep -n "function fieldRequired\|function fieldInvalidValue" srv/lib/errors.js` → 244 / 254, ambos exportados (`:870-871`) — **nenhum erro novo é criado** (Diretiva 11)
- [ ] **A premissa P7 do PLAN, conferida:** `sed -n 1,20p srv/lib/ai/metering.js` (as duas escritas no fecho da chamada) e `grep -n "ConsumptionCounters" srv/lib/credit.js` → `:282` (o extrato lê o espelho, não `AiTraces`); e no objeto `trace` do `explainFinding` (`srv/ai-service.js`, ~`:713`) **não há `conversation_ID`** — a exclusão por conversa nunca o alcança. Se qualquer um dos três divergir, **PARAR**: a premissa caiu e o escopo muda
- [ ] `npm test` → **verde**, anotar as contagens (baseline)

### 0.3 Ancoragem — shell

- [ ] `grep -n 'id="conversationsList"\|id="conversationItem"\|type="Active"\|id="masterBar"' apps/ctx-copilot/webapp/view/Copilot.view.xml` → presentes (as linhas mudaram com a onda 1 — anotar as atuais)
- [ ] `grep -n "listAi: function\|pageAi: function\|chat: function\|conversationStats: function" apps/ctx-copilot/webapp/service/Api.js` → os quatro (molde dos dois verbos novos, com CSRF)
- [ ] `grep -n "onSelectConversation: function\|_loadConversations: function\|onNewConversation: function\|_escopoTexto: function" apps/ctx-copilot/webapp/controller/Copilot.controller.js` → anotar as linhas atuais
- [ ] `sed -n 206,213p tools/test-verbos-runtime.js` → `instanciar()` lança em dependência sem dublê; `grep -n "loadFragment:" tools/test-verbos-runtime.js` → presente (onda 1); `grep -n "confirm:" tools/test-verbos-runtime.js` → **0** (o que a ETAPA 4 acrescenta); `grep -c "montarChat(" tools/test-verbos-runtime.js` → anotar
- [ ] `sed -n 134,149p tools/check-ux.js` → R4: fora de `ext/`, `MessageBox.confirm` cru **falha incondicionalmente**; `sed -n 634,647p apps/shared/base-controller-core.js` → `confirm` (Promise de booleano, `emphasizedAction` = `confirmText`)
- [ ] `grep -rn "ActionSheet\|MenuButton\|sap/m/Menu" apps/ tools/` → **0** (a ausência que o PLAN §3.6 registra); `grep -c "ObjectListItem" apps/*/webapp/view/*.xml` → só o `ctx-copilot`
- [ ] `grep -n "^btnCancel=\|^btnClose=" apps/ctx-copilot/webapp/i18n/i18n.properties apps/shared/i18n/shared.properties` → conferir se `btnCancel` já existe no compartilhado antes de criar uma local (uma chave local sombreando a compartilhada é dívida silenciosa)
- [ ] `node tools/check-view-integrity.js && node tools/check-ux.js && node tools/check-i18n.js && node tools/test-verbos-runtime.js | tail -3` → verdes ANTES de editar; anotar a contagem (baseline)

### 0.4 Decisões escritas aqui

- **D1 — as duas actions são unbound, com campos nomeados** (PLAN P6): `renameConversation(conversation : UUID, title : String(120))` e `deleteConversation(conversation : UUID)`, sem retorno de entidade — a tela recarrega a lista.
- **D2 — a guarda das duas é `createdBy === idDe(req) || podeAuditar(req)`** (PLAN P2), no molde de `:800`, com `aiConversationForbidden`. O auditor herda a escrita **de propósito**, por decisão do operador — não reuso acidental.
- **D3 — o modo novo chama-se `ANULA`** e é anular puro. Não reusar `BLOQUEIA_ATIVOS_ANULA_TERMINAIS`: ele carrega `activeWhere` (checagem de job ativo) que não tem sentido para conversa, e reusá-lo obrigaria a inventar um `activeWhere` vazio — mecanismo sem defeito para fechar.
- **D4 — `PAIS_GRAVAVEIS` muda de significado**: de "pais graváveis pela API" para **"todo pai que o produto apaga"**. O comentário da constante é reescrito junto, senão a próxima pessoa devolve `AiConversations` para fora por coerência com o nome antigo.
- **D5 — o diálogo de ações é um `Dialog` com dois botões**, não `ActionSheet` (PLAN §3.6): superfície inédita exigiria dublê de bancada próprio; dois botões reusam o molde que a onda 1 instalou.
- **D6 — a função de apagar a árvore é extraída e nomeada** em `srv/ai-service.js`. Ela é o núcleo de TC-MAN-3/4, e o comentário dela explica por que a ordem é essa e por que nada no sistema avisa se um passo faltar.

**Runtime:** n/a (only static).

---

## ETAPA 1 — Bancada do backend: o ramo `DELETE` no motor do dublê (Complexidade: Baixa — bloqueador)

**Arquivos:** `test/lib/test-ia-conversa.js`.

Ao lado de `q.UPDATE` (`:408-415`), um `q.DELETE` no mesmo molde: entidade de `q.DELETE.from.ref`, predicados de `q.DELETE.where`, remoção das linhas que casam, `banco.ops.push({ tipo: 'DELETE', entidade, q })` e retorno `{ changes: n }`. Acrescentar `banco.deletes(e)` ao lado de `banco.selects`/`banco.inserts`. **Sem isso nenhum caso de exclusão mede produção** — ele morre na bancada com `consulta não suportada pelo dublê`.

Anti-vacuidade: um caso desta etapa apaga uma linha por predicado e afirma que **só** ela saiu (um `DELETE` sem `where` que apagasse a tabela toda passaria num teste que só conta a linha alvo).

### Validação da Etapa 1

- [ ] `grep -n "q.DELETE" test/lib/test-ia-conversa.js` → ≥ 1; `grep -n "deletes(" test/lib/test-ia-conversa.js` → o acessor novo
- [ ] `npm test` → verde, contagem **idêntica** ao baseline + o caso de sanidade da etapa
- [ ] **Mutação:** `DELETE` ignorando o `where` → o caso de sanidade reprova; restaurar

**Runtime:** suíte do backend.

---

## ETAPA 2 — Backend: actions, handlers, `ANULA` e as duas guardas (Complexidade: Alta)

**Arquivos:** `srv/ai-service.cds`, `srv/ai-service.js`, `srv/lib/referential-integrity.js`, `test/lib/test-referential-map.js`, `test/lib/support/csn.js`, `test/lib/test-model-coverage.js`.

### 2.1 `srv/ai-service.cds`

As duas actions (D1), ao lado das existentes; as três `@readonly` **não** se movem. O parágrafo de abertura (`:5-10`) ganha a qualificação: o `/ai` mantém o registro da **própria conversa do usuário** — nunca configuração de produto, que continua nascendo no `MainService` e, quando a agência chegar, no `RuleOpsService`.

### 2.2 `srv/ai-service.js`

**`renameConversation`:** resolve a conversa (`aiConversationNotFound`), aplica a guarda de D2, normaliza por `tituloDe`, recusa vazio com `fieldRequired('title')`, e `UPDATE(ENT_CONVERSATIONS).set({ title }).where({ ID })`. **A chamada contém `title` e mais nada** (Diretiva 8) — nem `lastAt`, nem `modifiedAt`, nem `turns`.

**`deleteConversation`:** mesma resolução e guarda; a árvore numa `cds.tx({ tenant })`, na ordem `AiMessages → AiTraces → AiConversations`, com `affectedRows` por passo e reversão total em qualquer falha (Diretiva 9). Função extraída e nomeada (D6).

### 2.3 `srv/lib/referential-integrity.js`

Constante `ANULA` (D3) ao lado das três existentes; ramo em `cleanupOperationalRows` no molde exato do `UPDATE(...).set({ [edge.fk]: null })`; as três arestas de `AiConversations` (`:59`, `:94`, `:131`) passam a usá-lo. O comentário de `:53-58` — que já promete o comportamento certo — passa a ser verdadeiro pela primeira vez; ajustar só o que estiver desatualizado.

### 2.4 As duas guardas

`AiConversations` entra em `PAIS_GRAVAVEIS` e o comentário da constante é reescrito (D4); as arestas `AiMessages` e `AiTraces` recebem classificação declarada. Em `test-model-coverage.js:136-137`, os dois call sites passam a varrer também `AiAssistService` — o parâmetro já existe.

### Validação da Etapa 2

- [ ] `grep -n "action renameConversation\|action deleteConversation" srv/ai-service.cds` → 2; `grep -c "@readonly" srv/ai-service.cds` → **3** (inalterado)
- [ ] `grep -n "set({ title" srv/ai-service.js` → 1 hit, e a linha (mais as duas seguintes) **sem** `lastAt`/`turns`/`modifiedAt`
- [ ] `grep -n "const ANULA" srv/lib/referential-integrity.js` → 1; `grep -c "mode: LIMPA, label: 'AiConversations'"` → **0**; `grep -c "mode: ANULA, label: 'AiConversations'"` → **3**
- [ ] `grep -n "AiConversations" test/lib/test-referential-map.js` → em `PAIS_GRAVAVEIS`; `grep -c "AiAssistService" test/lib/test-model-coverage.js` → ≥ 1
- [ ] `npx cds compile srv --to sql > /dev/null` sem erro; `npm test` → verde vs baseline

**Runtime:** suíte do backend com o motor estendido.

---

## ETAPA 3 — Provas do backend: TC-MAN-1..8 e TC-MAN-12, com as mutações (Complexidade: Alta)

**Arquivos:** `test/lib/test-ia-conversa.js`, `test/lib/test-referential-map.js`, `test/lib/test-model-coverage.js`.

Os casos do PLAN §5.1, cada um com a mutação que o mata **aplicada, reprovada e restaurada** (`git diff --stat` vazio no arquivo mutado depois):

| Caso | Mutação que o mata |
|---|---|
| TC-MAN-1 (rename escreve só o título) | o handler gravando `lastAt` |
| TC-MAN-3 (exclusão apaga a árvore) | remover o `DELETE` de `AiTraces` |
| TC-MAN-5 (autorização) | remover a conferência de dono/auditor |
| TC-MAN-6 (`ANULA`) | devolver a aresta para `LIMPA` |
| TC-MAN-7 (guard do pai novo) | tirar `AiConversations` de `PAIS_GRAVAVEIS` |
| TC-MAN-8 (guard de classificação) | nascer uma action sem classificação |

Anti-vacuidade em TC-MAN-3: a conversa **vizinha** e as filhas dela ficam intactas — sem isso, um `DELETE` sem `where` passaria. **TC-MAN-12** afirma que os contadores de consumo não se mexem com a exclusão — é a prova executável da premissa P7, não confiança nela.

### Validação da Etapa 3

- [ ] `npm test` → verde; `grep -ac "await it('TC-MAN-" test/lib/test-ia-conversa.js` → ≥ 7 (os dois de guarda vivem nos arquivos próprios)
- [ ] As 6 mutações aplicadas, reprovadas e restauradas — cada par colado na tabela de findings
- [ ] Contagem da suíte anotada vs baseline da ETAPA 0

**Runtime:** suíte do backend.

---

## ETAPA 4 — Bancada do shell: `confirm` no alvo (Complexidade: Baixa — bloqueador)

**Arquivos:** `tools/test-verbos-runtime.js`.

`montarChat` ganha `confirm` no `alvo`: registra a pergunta feita e devolve a resposta que o caso ditar (`Promise.resolve(true|false)`) — é o que TC-MAN-10 mede (cancelar não chama o serviço). Se o controller passar a declarar `sap/m/MessageBox` (para o `icon` da confirmação), acrescentar o dublê em `mStubs` no mesmo ato. O `loadFragment` já veio da onda 1; o diálogo dublê precisa registrar o NOME carregado, para TC-MAN-10 provar **qual** fragmento abriu.

Anti-vacuidade: um caso afirma que a bancada nova não altera o comportamento dos casos existentes.

### Validação da Etapa 4

- [ ] `grep -n "confirm:" tools/test-verbos-runtime.js` → presente no `alvo`
- [ ] `node tools/test-verbos-runtime.js | tail -3` → OK, contagem idêntica ao baseline + o caso de sanidade
- [ ] **Mutação:** remover `confirm` do alvo → o caso de sanidade reprova; restaurar

**Runtime:** harness em node.

---

## ETAPA 5 — PORTA: o segundo alvo de clique, decidido em navegador pelo critério de qualidade (Complexidade: Média — bloqueador)

**Arquivos:** `view/Copilot.view.xml` (uma propriedade, temporária).

Trocar `type="Active"` por `type="DetailAndActive"` no `conversationItem`, rebuildar o `dist/` do app **só para este teste**, abrir em navegador e conferir **quatro** coisas:

1. o segundo alvo **aparece** no item;
2. clicar nele dispara `detailPress` e **não** abre a conversa;
3. clicar no resto do item continua abrindo;
4. **o glifo comunica "ações" e o nome acessível do botão é legível** — inspecionar o elemento e ler o `aria-label`/`title` que a biblioteca deu.

Reprovando 1, 2 ou 3, o caminho é `CustomListItem`. Reprovando **só o 4** — o botão funciona mas o glifo é de "detalhe" e o nome acessível vem ilegível —, o PLAN P9 manda ir de `CustomListItem` também: **o critério é a qualidade da solução, não o custo da entrega**. Nesse caminho, reconstruir `title`, `number` e os dois `ObjectAttribute` em markup + CSS, com um `Button` de ícone `overflow` e `tooltip` próprio.

Registrar o desfecho com o que foi visto (não "aprovado", e sim o que o glifo era e qual o nome acessível).

### Validação da Etapa 5

- [ ] O desfecho registrado na tabela de findings, com os quatro pontos respondidos
- [ ] O caminho escolhido declarado, e a view no estado correspondente
- [ ] `node tools/check-view-integrity.js` → OK

**Runtime:** navegador — é a única forma de responder os pontos 1 e 4.

---

## ETAPA 6 — Shell: porta de dados, diálogos e i18n (Complexidade: Alta)

**Arquivos:** `service/Api.js`, `controller/Copilot.controller.js`, `view/Copilot.view.xml`, `view/fragments/ConversationActionsDialog.fragment.xml` e `RenameConversationDialog.fragment.xml` (**NOVOS**), os dois `i18n*`.

### 6.1 Porta de dados

`Api.renameConversation(sId, sTitle)` e `Api.deleteConversation(sId)` no molde do `chat` (POST de action com CSRF). CP23 lê os verbos do fonte do controller e passa a conferi-los sozinho.

### 6.2 Controller e fragmentos

`onConversationActions(oEvent)` resolve a linha pelo `getBindingContext("ui")` e abre o diálogo de ações (D5), que nomeia a conversa no título. Renomear abre `RenameConversationDialog` (`Label required` + `Input maxLength="120"` pré-preenchido), salva, e **permanece aberto** se o servidor recusar. Excluir chama `this.confirm(...)` do core — **nunca** `MessageBox.confirm` cru (R4) — com a mensagem nomeando a conversa e `confirmText` = "Excluir". Sucesso: toast e `_loadConversations()`; se o id excluído for o de `/chat/conversationId`, `onNewConversation()` **antes** (PLAN §3.6). Erro: `ApiError.handle`.

### 6.3 i18n — os textos exatos, nos dois bundles

| Chave | pt-BR | en |
|---|---|---|
| `convActionsTooltip` | Ações desta conversa | Actions for this conversation |
| `convActionsTitle` | {0} | {0} |
| `btnRenameConversation` | Renomear | Rename |
| `btnDeleteConversation` | Excluir | Delete |
| `dlgRenameTitle` | Renomear conversa | Rename conversation |
| `lblConversationTitle` | Título | Title |
| `btnSaveConversationTitle` | Salvar | Save |
| `msgTitleRequired` | Escreva um título antes de salvar. | Write a title before saving. |
| `msgConversationRenamed` | Conversa renomeada. | Conversation renamed. |
| `confirmDeleteTitle` | Excluir conversa | Delete conversation |
| `confirmDeleteText` | Excluir «{0}»? As perguntas, as respostas e a medição desta conversa são apagadas do banco e não há como recuperá-las. O consumo de créditos que ela já gerou permanece no extrato. | Delete "{0}"? The questions, the answers and the measurement of this conversation are erased from the database and cannot be recovered. The credit consumption it already generated stays in the statement. |
| `msgConversationDeleted` | Conversa excluída. | Conversation deleted. |

`convActionsTitle` é `{0}` de propósito: o título do diálogo **é** o título da conversa, e uma moldura ("Ações de …") só gastaria a largura que o título precisa. `confirmDeleteText` diz as duas coisas que o usuário não adivinha — que é irreversível, e que o custo já cobrado **não** volta (medido: o extrato lê `ConsumptionCounters`, não `AiTraces`). `btnCancel` sai do bundle compartilhado se já existir lá (0.3).

### Validação da Etapa 6

- [ ] `grep -n "renameConversation\|deleteConversation" apps/ctx-copilot/webapp/service/Api.js` → 2; `grep -c "MessageBox.confirm" .../Copilot.controller.js` → **0**
- [ ] `ls .../view/fragments/{ConversationActionsDialog,RenameConversationDialog}.fragment.xml` → ambos; `check-view-integrity`, `check-ux`, `check-i18n` → OK
- [ ] `grep -c "^convActionsTooltip=\|^confirmDeleteText=\|^msgConversationDeleted=" i18n*.properties` → 3 por bundle
- [ ] `node --check` no controller

**Runtime:** n/a — ETAPA 7.

---

## ETAPA 7 — Provas do shell: TC-MAN-9/10/11 + a guarda de handlers (Complexidade: Média)

**Arquivos:** `tools/test-verbos-runtime.js`.

**TC-MAN-9:** os dois verbos — método, URL, corpo e erro tipado; CP23 verde sozinho. **TC-MAN-10:** o segundo alvo abre as ações **sem** abrir a conversa; Renomear pré-preenche com o título atual; Excluir **confirma antes** (a pergunta registrada pelo `confirm` da bancada), e **cancelar não chama o serviço**. **TC-MAN-11:** excluir a conversa aberta devolve a tela ao estado de conversa nova e recarrega; excluir outra só recarrega.

Acrescentar, no molde do `SA0` do `ctx-admin`, um caso que confere que **todo handler referenciado no XML do `ctx-copilot` e dos seus fragmentos existe** no alvo composto (módulo + o que o core injeta) — hoje nenhuma guarda cobre este app, e a entrega multiplica os handlers.

### Validação da Etapa 7

- [ ] `node tools/test-verbos-runtime.js | tail -3` → OK; contagem ≥ baseline + 4
- [ ] **Mutações:** chamar o serviço sem esperar o `confirm` → TC-MAN-10 reprova; excluir a conversa aberta sem `onNewConversation()` → TC-MAN-11 reprova; remover um handler do controller → a guarda nova reprova. Restaurar e registrar
- [ ] `node tools/test-scope-filter.js` → OK (regressão da onda 1)

**Runtime:** harness em node.

---

## ETAPA 8 — Docs, coleção de requests e OpenAPI (Complexidade: Baixa)

**Arquivos:** `docs/api/07_IA_Copiloto.md`, `docs/api/requests/ia.http`, `docs/api/openapi/ai-assist.v1.json` (regenerado).

Seção nova para as duas actions: assinatura, autorização (dono **ou** `Admin`/`TenantAdmin` — PLAN P2), o que a exclusão apaga (as três entidades) e o que ela **não** deixa (registro de auditoria — P5, decisão declarada, não omissão). A tabela de assimetria (`:213-219`) ganha as colunas dos dois verbos novos. Dois exemplos em `ia.http`. `node scripts/gen-openapi.js` para regenerar.

### Validação da Etapa 8

- [ ] `grep -c "renameConversation\|deleteConversation" docs/api/07_IA_Copiloto.md docs/api/requests/ia.http docs/api/openapi/ai-assist.v1.json` → ≥ 2 em cada
- [ ] `npm run lint:docs` → exit 0 (inclui `gen-openapi --check`)

**Runtime:** n/a.

---

## ETAPA 9 — Rebuild, suítes e lints (Complexidade: Média)

1. **Medir antes** (Diretiva 13): os greps das Validações 2, 5 e 6 continuam verdes.
2. Shell: `mbt build` (o do PATH) → `EXIT_BUILD=0`; `check-dist` OK.
3. **Conteúdo do `dist`:** presentes `renameConversation`, `deleteConversation`, `ConversationActionsDialog`, `RenameConversationDialog`, mais os marcadores da onda 1 (`inpSearchConversations`, `btnStats`, `StatsDialog`). Conferir por dentro do `.mtar`.
4. Shell: `npm run lint` → exit 0. Backend: `npm test` → verde vs baseline; `npm run lint:docs` → exit 0.

### Validação da Etapa 9

- [ ] `EXIT_BUILD=0`; `[check-dist] OK`; as contagens do item 3 na tabela de findings
- [ ] `npm run lint` (shell) e `npm test` + `npm run lint:docs` (backend) → exit 0

**Runtime:** suítes completas.

---

## ETAPA 10 — Deploy DEV, cadeia de observação e registries (Complexidade: Média)

**Pré-condição:** `cf target`/`cf apps` respondem; HANA ligada. **Os DOIS MTAs sobem** — o backend mudou.

1. `cf deploy` do backend e do shell → `EXIT_DEPLOY=0` nos dois.
2. **Cadeia de 7 elos** (PLAN §5.2). Provável por probe/SQL: elo 1 (`LASTAT`/`TURNS` idênticos após rename), elo 2 (as três contagens em 0), elo 3 (**nenhuma órfã no tenant**), elo 4 (403 do terceiro, banco intacto), elo 5 (`ANULA`: a conversa sobrevive ao Sistema excluído) e elo 6 (`getCreditStatement` com `aiTokens` idêntico). O elo 7 (tela) exige navegador → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com roteiro fechado.
3. **Registries:** o defeito da aresta `LIMPA` entra na RESOLVIDA (com a decisão P4) e sai dos registries ativos; `DT-CTX-AI-CUSTO-SEM-DETECTOR-01` tem o **gatilho disparado** por esta entrega — reavaliar a prioridade dela com o operador; DTs novas nos dois registries no mesmo ato.
4. **Nota de fecho** no PLAN + Status → `Executado`; mover o par para `done/` só com as 3 portas e nenhuma `DT-VALIDATION-RUNTIME-PENDING` ativa.

### Validação da Etapa 10

- [ ] `EXIT_DEPLOY=0` nos dois; `cf app` de cada um → `started`
- [ ] Elos 1-6 com output real colado — **o elo 5 é o que prova a correção do defeito preexistente**, e o elo 3 é o que prova que a exclusão não deixa rastro quebrado
- [ ] Registries sincronizados; `npm run lint:docs` → exit 0; `gen-index --check` → exit 0

**Runtime:** deploy real + probes contra o DEV.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Repo |
|---|---|---|---|
| 0 | Re-validação (inclui a onda 1 integrada e a premissa P7 conferida) + D1-D6 | Média | leitura |
| 1 | **Bancada do backend**: ramo `DELETE` no motor do dublê | Baixa | backend |
| 2 | Actions, handlers, a árvore, `ANULA`, as 2 guardas | Alta | backend |
| 3 | TC-MAN-1..8 e TC-MAN-12, com as 6 mutações | Alta | backend |
| 4 | **Bancada do shell**: `confirm` no alvo | Baixa | shell |
| 5 | **PORTA**: o segundo alvo em navegador, decidido por qualidade | Média | shell |
| 6 | Porta de dados, diálogos, i18n | Alta | shell |
| 7 | TC-MAN-9/10/11 + a guarda de handlers do XML | Média | shell |
| 8 | Docs, `ia.http`, OpenAPI regenerado | Baixa | backend |
| 9 | Rebuild com conferência de CONTEÚDO; suítes e lints | Média | — |
| 10 | Deploy dos 2 MTAs + cadeia de 7 elos + registries | Média | — |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10. O bloco do backend (1-3, 8) e o do shell (4-7) são independentes; 9 depende de todos.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| — | — | — | (preencher durante a execução) | — | — |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | (preencher durante a execução) | — | — |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> NÃO executar durante a entrega — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO — primeira escrita de estado do `/ai`, uma delas destrutiva e irreversível sobre uma árvore sem cascade nem constraint; integridade referencial de 4 pais graváveis; autorização entre usuários do mesmo tenant.

### Resumo de mudanças (factual)

- Duas actions no `/ai` (`renameConversation`, `deleteConversation`) com guarda dono-ou-auditor; as três projeções permanecem `@readonly`
- A exclusão apaga `AiMessages → AiTraces → AiConversations` numa `cds.tx` atômica, com `affectedRows` por passo
- Modo `ANULA` novo; as três arestas de `AiConversations` deixam de apagar e passam a anular a FK
- `PAIS_GRAVAVEIS` passa a significar "todo pai que o produto apaga"; `test-model-coverage` passa a varrer o `AiAssistService`
- Shell: segundo alvo por item, diálogo de ações, diálogo de rename, confirmação destrutiva

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Action | `renameConversation` | escreve `title` e **nada mais** | `SELECT TITLE, LASTAT, TURNS FROM <schema>.MAV_CONTEXT_AICONVERSATIONS WHERE ID='<uuid>'` antes e depois: só `TITLE` difere |
| Action | `deleteConversation` | árvore inteira, ou nada | as três contagens por id → 0/0/0; com falha injetada, as três voltam ao inicial |
| Guarda | dono-ou-auditor | 403 para terceiro, banco intacto | `POST /ai/deleteConversation` com token de terceiro → `ai_conversation_forbidden`; contagem inalterada |
| Modo | `ANULA` nas 3 arestas | conversa sobrevive ao cadastro | `DELETE` de um `System` com conversa naquele escopo → a linha existe com `SYSTEM_ID` nulo, e `AiMessages` dela de pé |
| Invariante | UNIQUE global `clientTurnId` | nenhuma mensagem órfã | `SELECT COUNT(*) FROM …AIMESSAGES m WHERE NOT EXISTS (SELECT 1 FROM …AICONVERSATIONS c WHERE c.ID = m.CONVERSATION_ID)` → **0** |
| Contadores | extrato de crédito | **não** muda ao excluir | `getCreditStatement` antes e depois: `aiTokens` idêntico |
| Guarda | `test-referential-map` | reprova se uma aresta filha sumir | mutação: remover `AiMessages` do mapa → vermelho |

### Libs externas cujo contrato controla flow

| Lib | Chamada | Shape verificado | Fonte de verdade |
|---|---|---|---|
| CAP (`@sap/cds`) | `DELETE.from(E).where(...)` sobre `Association` | apaga **só** a entidade alvo; sem deep-delete, sem FK no banco | medido em 2026-09-07; `db/schema.cds:963`, `:1076` |
| CAP | `cds.tx({ tenant })` | reverte tudo em exceção dentro do bloco | molde de `TurnoPerdido`, `srv/ai-service.js:161-167` |
| SAPUI5 `ListItemBase` | `type="DetailAndActive"`, `detailPress` | segundo alvo com evento próprio | **não ancorável no repo** — porta na ETAPA 5 |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| Conversa renomeada sobe para o topo da lista | o `UPDATE` do rename tocou `lastAt` (Diretiva 8) |
| Conversa some da lista mas o custo dela aparece no Desempenho de outra | contagem por `conversation_ID` errada no DELETE de `AiTraces` |
| Reenvio de uma pergunta antiga demora e devolve 500 | mensagem órfã ocupando o `clientTurnId` — exclusão parcial (Diretiva 9) |
| Excluir um Sistema faz conversas sumirem | a aresta voltou a `LIMPA` |
| Um usuário comum consegue excluir conversa alheia | a guarda de D2 não está nas duas actions |
| Clicar no segundo alvo abre a conversa | o caminho escolhido na ETAPA 5 não separou os alvos |
| Confirmação some e a conversa é apagada no primeiro clique | `this.confirm()` não aguardado |

### Comandos de smoke profundo

```bash
# 1) rename escreve só o título (SRV/TOK da receita IA-F1c)
curl -s -X POST "$SRV/ai/renameConversation" -H "Authorization: Bearer $TOK" -H "Content-Type: application/json" \
  -d '{"conversation":"<uuid>","title":"Auditoria de acessos — IAS"}'
# depois: SELECT TITLE, LASTAT, TURNS FROM <schema>.MAV_CONTEXT_AICONVERSATIONS WHERE ID='<uuid>'
# 2) exclusão apaga a árvore
curl -s -X POST "$SRV/ai/deleteConversation" -H "Authorization: Bearer $TOK" -H "Content-Type: application/json" \
  -d '{"conversation":"<uuid>"}'
# depois, as três contagens têm de dar 0:
# SELECT (SELECT COUNT(*) FROM <s>.MAV_CONTEXT_AIMESSAGES WHERE CONVERSATION_ID='<uuid>') AS M,
#        (SELECT COUNT(*) FROM <s>.MAV_CONTEXT_AITRACES   WHERE CONVERSATION_ID='<uuid>') AS T,
#        (SELECT COUNT(*) FROM <s>.MAV_CONTEXT_AICONVERSATIONS WHERE ID='<uuid>')         AS C FROM DUMMY;
# 3) nenhuma órfã no tenant inteiro (o invariante que a exclusão parcial quebra)
# SELECT COUNT(*) FROM <s>.MAV_CONTEXT_AIMESSAGES m
#   WHERE NOT EXISTS (SELECT 1 FROM <s>.MAV_CONTEXT_AICONVERSATIONS c WHERE c.ID = m.CONVERSATION_ID);
```

### Cobertura runtime conhecida

- **Suíte default:** backend — TC-MAN-1..8 e TC-MAN-12; shell — TC-MAN-9/10/11 e a guarda de handlers.
- **Opt-in / E2E:** a cadeia de 7 elos da ETAPA 10 contra o DEV, com SQL no schema do tenant.
- **Smoke manual obrigatório:** a porta da ETAPA 5 e o clique real nas duas superfícies — segundo alvo, rename, confirmação e o estado da tela depois de excluir a conversa aberta.
