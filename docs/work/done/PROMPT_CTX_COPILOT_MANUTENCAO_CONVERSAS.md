# PROMPT — Copiloto: manutenção de conversas (renomear, excluir) e a integridade que ela obriga a consertar

**Ref:** [PLAN_CTX_COPILOT_MANUTENCAO_CONVERSAS.md](PLAN_CTX_COPILOT_MANUTENCAO_CONVERSAS.md) (fonte da verdade — este PROMPT executa, não re-decide; em especial §3.2 (o invariante do rename), §3.3 (a árvore e a atomicidade), §3.4 (a autorização estendida), §3.5 (o modo `ANULA`) e §3.6 (o segundo alvo, com o critério de qualidade)); [ADR-0038](../../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) r.1/r.7. Moldes: `srv/lib/retention.js:24-25` e `:104-166` (a ordem de expurgo que a exclusão herda), `srv/lib/referential-integrity.js:205-222` (`cleanupOperationalRows` — o ramo de anular já existe, para `Jobs`), `srv/ai-service.js:800` (a guarda de dono do `chat`), `srv/ai-service.js:161-167` (`TurnoPerdido` — reversão de tx), `apps/ctx-sources/webapp/ext/controller/SystemsListExt.js:372-389` (o único rename do produto), `apps/shared/base-controller-core.js:634-647` (`confirm`) e `:546-561` (`loadFragment`).
**Pré-requisito:** **a onda 1 executada e arquivada** — [PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO](PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md), **satisfeito em 2026-09-07** (deployado, sete elos observados, par em `done/`). Ela reescreve o `conversationItem` da lista — o controle que esta onda passa a dar um SEGUNDO alvo de clique — e instala no `montarChat` o `loadFragment` que esta onda estende. O `masterBar` é vizinho e serve de âncora na ETAPA 0, mas **nenhuma etapa desta onda o toca**. Verificar na ETAPA 0.
**Status (2026-09-09):** **CONCLUÍDO** — ETAPAs 0 a 10 executadas, deployadas e **validadas em tela pelo operador**; par arquivado em `done/`. `mav-ctx-srv` de 2026-09-08 21:57:15 e `mav-ctx-shell` de 2026-09-09 20:07 UTC, ambos `started`, com o conteúdo dos pacotes conferido por dentro. Backend 64/0, shell **148 casos**, **53 mutações todas mordendo o caso certo**; `lint`, `lint:docs` e `check-dist` em 0. Elos 2, 3, 8 e 9 medidos contra o DEV real; os de tela aprovados pelo operador, incluindo o `ANULA` visto ao excluir um conector. A PORTA da ETAPA 5 foi aberta, **reprovou**, e a saída registrada (`CustomListItem` + `overflow`) entrou e foi validada. Nenhuma `DT-VALIDATION-RUNTIME-PENDING` desta onda continua ativa.

**Diagnóstico que esta onda carrega (2026-09-08, medido):** o operador relatou *"A conversa '…' é de outro usuário"* ao usar o copiloto. Fechado: os únicos emissores de `ai_conversation_forbidden` são `srv/ai-service.js:800` (`chat`, **sem** bypass de auditor, por desenho) e `:1188` (`conversationStats`, **com** bypass); nenhum dos três `before('READ')` rejeita — eles filtram; e o backend no ar é **byte a byte** o fonte (md5 `63c137054e1c5780318cb089f76bf0fd`, 62/62 arquivos de `srv/` e o `csn.json` idênticos entre worktree, `gen/srv` e o droplet). Com a confirmação do operador de que a mensagem apareceu **ao ENVIAR** — não ao abrir —, o emissor é `:800`, e ele está certo. **O defeito é um degrau acima: a conversa alheia não devia estar na lista.** O elo 9 mediu os donos no DEV e fechou a pergunta que restava (a conversa era mesmo de `admin@test.com`, sem divergência de identidade). A correção é a §2.5 — visibilidade por dono para todo papel, com a auditoria virando porta própria.

**Resultado:** no DEV, cada conversa tem Renomear e Excluir num segundo alvo do próprio item. Renomear muda **só** o título (`LASTAT` e `TURNS` idênticos no SQL bruto). Excluir apaga mensagens, traces e conversa numa transação atômica, e a tela volta ao estado de conversa nova se a excluída era a aberta. O TenantAdmin faz as duas em conversa alheia; um terceiro recebe 403 com o banco intacto. **E excluir um Sistema deixa de apagar as conversas daquele escopo** — elas sobrevivem com escopo nulo e "(recorte removido)", que é o que o schema sempre prometeu. O extrato de créditos devolve o mesmo `aiTokens` antes e depois.

Classe de risco da ENTREGA ([PROMPT_GUIDE §5.5](../../process/PROMPT_GUIDE.md)): **CRÍTICO**. Cria a primeira escrita de estado do `/ai`, e uma delas é **destrutiva e irreversível** sobre uma árvore de três entidades sem cascade nem constraint de banco; toca integridade referencial de quatro pais graváveis e a autorização entre usuários do mesmo tenant. Seção `ATALHO DE VALIDAÇÃO PROFUNDA` mantida e preenchida ao final.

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
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → 10, com a 6b).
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

- [ ] `grep -n "Association to AiConversations" db/schema.cds` → 2 hits: `:963` (AiTraces, **anulável**) e `:1076` (AiMessages, **not null**); nenhuma é `Composition`. *(O padrão não repete o espaçamento do arquivo de propósito: o `.cds` alinha os nomes de campo por colunas, e um grep literal com um espaço só devolve 0.)* Se alguma for, o CAP faz deep-delete e o desenho da ETAPA 2 muda — **PARAR** (Diretiva 7)
- [ ] `grep -n "^const BLOQUEIA = \|^const LIMPA = \|^const BLOQUEIA_ATIVOS_ANULA_TERMINAIS = " srv/lib/referential-integrity.js` → 32 / 33 / 34; `grep -c "mode: LIMPA, label: 'AiConversations'"` → **3** (`:59`, `:94`, `:131`); `sed -n 205,222p` → o ramo `LIMPA` = `DELETE.from` e o `BLOQUEIA_ATIVOS_ANULA_TERMINAIS` = `UPDATE(...).set({ [edge.fk]: null })` (o molde do ramo novo)
- [ ] `sed -n 53,59p srv/lib/referential-integrity.js` → o comentário que promete "escopo nulo" **imediatamente acima** da aresta que apaga; `sed -n 1041,1046p db/schema.cds` → a mesma promessa no schema
- [ ] `grep -n "^const TITLE_MAX_CHARS\|^function tituloDe\|title: tituloDe(pergunta)" srv/ai-service.js` → 120 / 305 / 891; `grep -nE "^ +title +: String\(120\) not null" db/schema.cds` → 1048 *(alinhado por colunas; com um espaço só, o grep devolve 0)*
- [ ] `grep -n "UPDATE(ENT_CONVERSATIONS)" srv/ai-service.js` → o único UPDATE hoje (`:1071-1073`), escrevendo `turns` e `lastAt` — o contraexemplo do invariante da Diretiva 8
- [ ] `grep -n "'mav.context.AiConversations': {" srv/lib/retention.js` → ~161, com `key: 'lastAt'`, `antiJoin` e `cursor: true`; `sed -n 24,25p` → a ordem `AiMessages → AiTraces → AiConversations`
- [ ] `grep -n "^const idDe\|^function podeAuditar\|PAPEIS_DE_AUDITORIA = " srv/ai-service.js` → 574 / 576 / 125; `grep -n "conversa.createdBy !== dono" srv/ai-service.js` → 800 (a guarda que as duas actions replicam, com o ramo de auditor); `grep -nE "^ +createdBy +: String\(255\) not null" db/schema.cds` → **1055** (o dono da conversa) e 1015 (`AiTraces`, outro campo homônimo — não confunda os dois)
- [ ] `sed -n 408,417p test/lib/test-ia-conversa.js` → o motor trata `q.UPDATE` e depois **lança**; `grep -c "q.DELETE" test/lib/test-ia-conversa.js` → **0** (o ramo a criar na ETAPA 1)
- [ ] `sed -n 42,48p test/lib/test-referential-map.js` → `PAIS_GRAVAVEIS` com 4 nomes, sem `AiConversations`; `grep -n "function serviceEntities(m, service = 'MainService')\|function serviceOperations(m, service = 'MainService')" test/lib/support/csn.js` → 65 / 85; `sed -n 136,137p test/lib/test-model-coverage.js` → os dois call sites sem argumento
- [ ] `grep -cE "^ *@readonly *$" srv/ai-service.cds` → **3** (as três anotações; `grep -c "@readonly"` devolve **5**, porque conta duas menções dentro de comentário — meça a anotação, não a palavra); `grep -n "@(requires: \['AI.Read'\])" srv/ai-service.cds` → 27 (o `requires` é do serviço; nenhuma entrada tem anotação própria)
- [ ] `grep -n "function fieldRequired\|function fieldInvalidValue" srv/lib/errors.js` → 244 / 254, ambos exportados (`:870-871`) — **nenhum erro novo é criado** (Diretiva 11)
- [ ] **A premissa P7 do PLAN, conferida:** `sed -n 1,20p srv/lib/ai/metering.js` (as duas escritas no fecho da chamada) e `grep -n "ConsumptionCounters" srv/lib/credit.js` → `:282` (o extrato lê o espelho, não `AiTraces`); e no objeto `trace` do `explainFinding` (`srv/ai-service.js`, ~`:713`) **não há `conversation_ID`** — a exclusão por conversa nunca o alcança. Se qualquer um dos três divergir, **PARAR**: a premissa caiu e o escopo muda
- [ ] `npm test` → **verde**, anotar as contagens (baseline)

### 0.3 Ancoragem — shell

- [ ] `grep -n 'id="conversationsList"\|id="conversationItem"\|type="Active"\|id="masterBar"' apps/ctx-copilot/webapp/view/Copilot.view.xml` → presentes (as linhas mudaram com a onda 1 — anotar as atuais)
- [ ] `grep -n "listAi: function\|pageAi: function\|chat: function\|conversationStats: function" apps/ctx-copilot/webapp/service/Api.js` → os quatro (molde dos dois verbos novos, com CSRF)
- [ ] `grep -n "onSelectConversation: function\|_loadConversations: function\|onNewConversation: function\|_escopoTexto: function" apps/ctx-copilot/webapp/controller/Copilot.controller.js` → anotar as linhas atuais
- [ ] `sed -n 206,213p tools/test-verbos-runtime.js` → `instanciar()` lança em dependência sem dublê; `grep -n "loadFragment:" tools/test-verbos-runtime.js` → presente (onda 1); `grep -n "confirm:" tools/test-verbos-runtime.js` → **2**, e nenhum deles é o alvo do `montarChat`: `:346` pertence a outro montador e `:2364` é o dublê de `sap/m/MessageBox` do helper que lê o filtro do corpo comum. O que a ETAPA 4 acrescenta é `confirm` **no alvo do `montarChat`** — meça a ausência com `grep -c "confirm: function (sMensagem" tools/test-verbos-runtime.js` → **0**; `grep -c "montarChat(" tools/test-verbos-runtime.js` → anotar
- [ ] `sed -n 134,149p tools/check-ux.js` → R4: fora de `ext/`, `MessageBox.confirm` cru **falha incondicionalmente**; `sed -n 634,647p apps/shared/base-controller-core.js` → `confirm` (Promise de booleano, `emphasizedAction` = `confirmText`)
- [ ] `grep -rln "ActionSheet" apps/*/webapp` → só o `ctx-copilot` (o PLAN §3.6 registra que a superfície nasce aqui e o que ela custou de bancada); `grep -c "ObjectListItem" apps/*/webapp/view/*.xml` → **0**
- [ ] `grep -n "^btnCancel=\|^btnClose=" apps/ctx-copilot/webapp/i18n/i18n.properties apps/shared/i18n/shared.properties` → conferir se `btnCancel` já existe no compartilhado antes de criar uma local (uma chave local sombreando a compartilhada é dívida silenciosa)
- [ ] `node tools/check-view-integrity.js && node tools/check-ux.js && node tools/check-i18n.js && node tools/test-verbos-runtime.js | tail -3` → verdes ANTES de editar; anotar a contagem (baseline)

### 0.4 Decisões escritas aqui

- **D1 — as duas actions são unbound, com campos nomeados** (PLAN P6): `renameConversation(conversation : UUID, title : String(120))` e `deleteConversation(conversation : UUID)`, sem retorno de entidade — a tela recarrega a lista.
- **D2 — a guarda das duas é `createdBy === idDe(req) || podeAuditar(req)`** (PLAN P2), no molde de `:800`, com `aiConversationForbidden`. O auditor herda a escrita **de propósito**, por decisão do operador — não reuso acidental.
- **D3 — o modo novo chama-se `ANULA`** e é anular puro. Não reusar `BLOQUEIA_ATIVOS_ANULA_TERMINAIS`: ele carrega `activeWhere` (checagem de job ativo) que não tem sentido para conversa, e reusá-lo obrigaria a inventar um `activeWhere` vazio — mecanismo sem defeito para fechar.
- **D4 — `PAIS_GRAVAVEIS` muda de significado**: de "pais graváveis pela API" para **"todo pai que o produto apaga"**. O comentário da constante é reescrito junto, senão a próxima pessoa devolve `AiConversations` para fora por coerência com o nome antigo.
- **D5 — as ações saem num `ActionSheet` ANCORADO ao ⋮** (PLAN §3.6), não num `Dialog` centralizado. A superfície é nova no repositório e custou um `openBy` no dublê da bancada — que registra a ÂNCORA, e é isso que faz o caso medir "abriu ao lado do item" em vez de "abriu".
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

### 2.5 Visibilidade por dono, sem exceção de papel (PLAN §3.8)

Os três `before('READ')` de `AiConversations`/`AiTraces`/`AiMessages` perdem o `if (podeAuditar(req)) return;`: passam a filtrar por `createdBy` para **todo papel**. O mesmo em `conversationStats` — os números de uma conversa são leitura dela.

`podeAuditar` **fica**, com um consumidor só: a manutenção (renomear/excluir a conversa de outro), que é diretriz do operador e cujo consumidor previsto é o app de auditoria.

**Não** criar a projeção de auditoria agora: ela nasce com o app que a consome, pelo contrato do `docs/api/07_IA_Copiloto.md` §4.2. Publicá-la antes seria superfície sem consumidor.

### Validação da Etapa 2

- [ ] `grep -n "action renameConversation\|action deleteConversation" srv/ai-service.cds` → 2; `grep -cE "^ *@readonly *$" srv/ai-service.cds` → **3** (inalterado)
- [ ] `grep -c "podeAuditar" srv/ai-service.js` → **1** (só a manutenção); `grep -c "virtual mine" srv/ai-service.cds` → **0**
- [ ] `grep -A2 "before('READ', 'AiConversations'" srv/ai-service.js | grep -c "createdBy: idDe(req)"` → 1, e nenhum `return` de papel antes dele
- [ ] `grep -n "set({ title" srv/ai-service.js` → 1 hit, e a linha (mais as duas seguintes) **sem** `lastAt`/`turns`/`modifiedAt`
- [ ] `grep -n "const ANULA" srv/lib/referential-integrity.js` → 1; `grep -c "mode: LIMPA, label: 'AiConversations'"` → **0**; `grep -c "mode: ANULA, label: 'AiConversations'"` → **3**
- [ ] `grep -n "AiConversations" test/lib/test-referential-map.js` → em `PAIS_GRAVAVEIS`; `grep -c "AiAssistService" test/lib/test-model-coverage.js` → ≥ 1
- [ ] `npx cds compile srv --to sql > /dev/null` sem erro; `npm test` → verde vs baseline

**Runtime:** suíte do backend com o motor estendido.

---

## ETAPA 3 — Provas do backend: TC-MAN-1..8, TC-MAN-12 e TC-MAN-13, com as mutações (Complexidade: Alta)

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
| TC-MAN-13 (a leitura não muda com o papel) | devolver `if (podeAuditar(req)) return;` a qualquer um dos três `before READ` |

Anti-vacuidade em TC-MAN-3: a conversa **vizinha** e as filhas dela ficam intactas — sem isso, um `DELETE` sem `where` passaria. **TC-MAN-12** afirma que os contadores de consumo não se mexem com a exclusão — é a prova executável da premissa P7, não confiança nela. **TC-MAN-13** lê  sob três identidades (dono, auditor e terceiro) e exige  só para o dono: o auditor lê a linha e recebe , que é a assimetria do produto virando dado.

### Validação da Etapa 3

- [ ] `npm test` → verde; `grep -ac "await it('TC-MAN-" test/lib/test-ia-conversa.js` → ≥ 7 (os dois de guarda vivem nos arquivos próprios)
- [ ] As 7 mutações aplicadas, reprovadas e restauradas — cada par colado na tabela de findings
- [ ] Contagem da suíte anotada vs baseline da ETAPA 0

**Runtime:** suíte do backend.

---

## ETAPA 4 — Bancada do shell: `confirm` no alvo (Complexidade: Baixa — bloqueador)

**Arquivos:** `tools/test-verbos-runtime.js`.

`montarChat` ganha `confirm` no `alvo`: registra a pergunta feita e devolve a resposta que o caso ditar (`Promise.resolve(true|false)`) — é o que TC-MAN-10 mede (cancelar não chama o serviço). Se o controller passar a declarar `sap/m/MessageBox` (para o `icon` da confirmação), acrescentar o dublê em `mStubs` no mesmo ato. Da onda 1 já vêm prontos e **não precisam ser acrescentados**: o `loadFragment` no alvo, com o dublê registrando o NOME em `reg.chamadas` (toda invocação) e em `reg.cargas` (só as que instanciaram — é essa distinção que torna "carregado uma vez por view" afirmável), a opção `fragmentoFalha` para a carga que rejeita, e o par `fieldError`/`fieldOk` com a caixa `reg.campos` separada da de `toasts`. Confira antes de escrever: `grep -n "cargas\|fragmentoFalha\|fieldError:" tools/test-verbos-runtime.js`. O que ainda falta é só o `confirm` no alvoo, para TC-MAN-10 provar **qual** fragmento abriu.

Anti-vacuidade: um caso afirma que a bancada nova não altera o comportamento dos casos existentes.

### Validação da Etapa 4

- [ ] `grep -n "confirm:" tools/test-verbos-runtime.js` → presente no `alvo`
- [ ] `node tools/test-verbos-runtime.js | tail -3` → OK, contagem idêntica ao baseline + o caso de sanidade
- [ ] **Mutação:** remover `confirm` do alvo → o caso de sanidade reprova; restaurar

**Runtime:** harness em node.

---

## ETAPA 5 — O segundo alvo de clique: `CustomListItem` com botão de overflow (Complexidade: Média)

**Arquivos:** `view/Copilot.view.xml`, `webapp/i18n/i18n*.properties`.

O `conversationItem` deixa de ser `ObjectListItem` e vira `CustomListItem type="Active"`, com o conteúdo remontado em markup (PLAN §3.6):

- `HBox` de largura cheia, `alignItems="Center"`, **sem margem horizontal** — com `width="100%"` ela somaria por fora e empurraria o ⋮ para fora do item;
- `VBox` que cresce (`growFactor="1" baseSize="0%" minWidth="0"`) com o título (`Text wrapping="false" class="ctxItemTitle"`) e, abaixo, só a data — **o escopo NÃO entra no item** (decisão do operador: ele é longo e repete o cabeçalho da conversa aberta);
- `Text` com `{ui>turnsText}` — o que era o `number`;
- `Button id="conversationActions"` com `icon="sap-icon://overflow"`, `type="Transparent"`, `tooltip="{i18n>conversationActions}"` e `press=".onConversationActions"`.

**Por que não `type="DetailAndActive"`, que custaria uma propriedade.** Porque o botão que ele desenha não é configurável e mente sobre o destino — `ListItemBase.js` o cria com `IconPool.getIconURI("edit")`, `tooltip` = `LIST_ITEM_EDIT` ("Editar") e uma dica de `Ctrl+E` inerte nesta tela, enquanto o menu atrás dele renomeia **e exclui**. O `tooltip` do item não alcança o botão interno, então o nome não tem como ser corrigido. P9 vale aqui: **o critério é a qualidade da solução, não o custo da entrega.**

**Chave nova:** `conversationActions` = "Ações da conversa" / "Conversation actions", com comentário `#XTOL` dizendo que é o nome que o leitor de tela anuncia.

O handler não muda: `onConversationActions` já resolve o contexto por `oEvent.getSource().getBindingContext("ui")` quando não há `listItem` no evento.

### Validação da Etapa 5

- [ ] `grep -n '<CustomListItem id="conversationItem"' .../Copilot.view.xml` → 1; `grep -c "DetailAndActive"` sobre o XML **sem comentário** → **0**
- [ ] `grep -n "sap-icon://overflow" .../Copilot.view.xml` → no `conversationActions`, junto com `tooltip=` e `press=".onConversationActions"`
- [ ] A lista mantém `selectionChange=".onSelectConversation"` — é ele o alvo que ABRE a conversa
- [ ] `grep -c "conversationScope" .../Copilot.view.xml` → **0**, e `{ui>/chat/scopeLabel}` continua no cabeçalho (o campo não pode ficar sem leitor); `minWidth="0"` e `wrapping="false"` presentes no bloco do título
- [ ] `node tools/check-view-integrity.js && node tools/check-ux.js && node tools/check-i18n.js` → OK

**Runtime:** a ETAPA 7 mede o comportamento (TC-MAN-10); a aparência do item remontado é observação de tela.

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

## ETAPA 6b — O composer, e a visibilidade com uma sede só (Complexidade: Baixa)

**Arquivos:** `apps/ctx-copilot/webapp/css/style.css`, `view/Copilot.view.xml`, `controller/Copilot.controller.js`.

O segundo defeito que o operador relatou em 2026-09-08, e a contrapartida na tela da §2.5. **Ler o PLAN §3.8 e §3.9 antes de editar** — os dois têm invariante próprio.

### 6b.1 O composer

O composer vira **campo em cima, barra embaixo**: `VBox id="chatComposer"` com o `TextArea width="100%"` e, abaixo, uma `OverflowToolbar id="chatComposerBar" design="Transparent"` com `ToolbarSpacer` e o `btnSend` à direita, levando `OverflowToolbarLayoutData priority="NeverOverflow"`. O composer fica **sem CSS nenhum**: as três regras `.ctxComposer*` saem do `style.css`, e o comentário que fica no lugar registra o modo falho e a regra ("posicionamento de composer é do layout do UI5, não daqui").

**O contador de caracteres entra na barra**, à esquerda do `ToolbarSpacer`, ligado a `.formatCharsLeft` (`parts` do teto e do rascunho); o `showExceededText` do `TextArea` **sai**. Sem isso são duas faixas de contador — a da biblioteca embaixo do campo, e o canto que o Enviar quer.

**Por que a barra, e não o botão ao lado.** Numa faixa separada, o botão não encosta no texto em largura nenhuma **e** não disputa largura com quem digita — as duas coisas de uma vez. E a barra é o lugar declarado das opções que vierem (anexar, ditar), que é o pedido do operador: um botão solto teria de virar barra depois. `OverflowToolbar` e não `Toolbar` pela norma §17; o `NeverOverflow` porque enviar é a ação que não pode sumir em coluna estreita.

### 6b.2 A tela não duplica a regra de visibilidade

A §2.5 pôs a regra numa sede só: o `before('READ')` do serviço, que filtra por dono para **todo** papel. A tela **não** a repete — e não poderia. O id que o navegador conhece (`user.name || user.email || user.userId`) e o `req.user.id` que o servidor compara têm origens diferentes; um filtro de dono montado aqui esconderia as conversas do **próprio** usuário no dia em que divergissem.

Consequência concreta: `_loadConversations` pede a coleção **sem** recorte de dono, e `createdBy` **sai** da linha mapeada — ele existia sem leitor. Nenhum estado de somente-leitura nasce na tela: quem não é dono não vê a conversa, então não há o que desabilitar nem faixa a exibir.

### Validação da Etapa 6b

- [ ] `grep -c "ctxComposer" .../css/style.css` → **0** fora de comentário (o composer não tem CSS); `grep -n 'VBox id="chatComposer"' .../Copilot.view.xml` → 1, com o `chatInput` em `width="100%"` e o `btnSend` DENTRO do `chatComposerBar` com `NeverOverflow`
- [ ] `grep -c "createdBy" .../Copilot.controller.js` → **0**; `grep -cE "canContinue|oRow\.mine|stripReadOnly" .../Copilot.controller.js .../Copilot.view.xml` → **0** em cada (é a asserção de que a regra não ganhou uma segunda sede)
- [ ] `node tools/check-view-integrity.js && node tools/check-ux.js && node tools/check-i18n.js` → OK; `node --check` no controller

**Runtime:** n/a — a ETAPA 7 mede a ausência dos símbolos; o elo 10 mede o pixel.

---

## ETAPA 7 — Provas do shell: TC-MAN-9/10/11 e TC-MAN-14/15 + a guarda de handlers (Complexidade: Média)

**Arquivos:** `tools/test-verbos-runtime.js`.

**TC-MAN-9:** os dois verbos — método, URL, corpo e erro tipado; CP23 verde sozinho. **TC-MAN-10:** o segundo alvo abre as ações **sem** abrir a conversa; Renomear pré-preenche com o título atual; Excluir **confirma antes** (a pergunta registrada pelo `confirm` da bancada), e **cancelar não chama o serviço**. **TC-MAN-11:** excluir a conversa aberta devolve a tela ao estado de conversa nova e recarrega; excluir outra só recarrega.

**TC-MAN-14** mede a AUSÊNCIA que a §2.5 e a 6b.2 obrigam: a tela pede `AiConversations` **sem** recorte de dono (quem escopa é o serviço), e nem o controller nem o XML voltam a conter `canContinue`, `oRow.mine` ou `stripReadOnly`. É o caso que impede a regra de reganhar uma segunda sede numa frente futura.

**TC-MAN-15** tranca a CONSTRUÇÃO do composer: o `chatComposer` é `VBox`, o `chatInput` ocupa `width="100%"`, o `btnSend` mora DENTRO do `chatComposerBar` (que é `OverflowToolbar`, não `Toolbar`) com `NeverOverflow`, a barra vem depois do campo, e nenhuma regra `.ctxComposer*` do `style.css` tira o composer do fluxo. Ele não mede pixel — mede a propriedade que faz o pixel ser impossível de errar.

**TC-MAN-17** mede a aritmética do contador, que passou a ser nossa: a conta do que falta, o campo vazio nas três formas que o modelo dá (`""`, `null`, `undefined` — `String(null)` são quatro caracteres que sumiriam do teto), o piso em zero e o silêncio sem teto.

**TC-MAN-16** tranca o ITEM da lista: a linha não tem margem horizontal (com `width="100%"` ela cortaria o ⋮), o título tem `wrapping="false"`, o bloco de texto tem `minWidth="0"` (sem ele o corte não acontece), o escopo não voltou ao item, e o `scopeLabel` continua com leitor no cabeçalho — a linha que separa "saiu da lista" de "virou campo morto".

Acrescentar, no molde do `SA0` do `ctx-admin`, um caso que confere que **todo handler referenciado no XML do `ctx-copilot` e dos seus fragmentos existe** no alvo composto (módulo + o que o core injeta) — hoje nenhuma guarda cobre este app, e a entrega multiplica os handlers.

### Validação da Etapa 7

- [ ] `node tools/test-verbos-runtime.js | tail -3` → OK; contagem **absoluta** anotada (a da ETAPA 0 + os casos novos), nunca um piso relativo a baseline não gravado
- [ ] **Mutações:** chamar o serviço sem esperar o `confirm` → TC-MAN-10 reprova; excluir a conversa aberta sem `onNewConversation()` → TC-MAN-11 reprova; remover um handler do controller → a guarda nova reprova; **filtro de `createdBy` na leitura da lista → TC-MAN-14 reprova**; **as 5 do composer → TC-MAN-15 reprova** (voltar a `HBox`; tirar o `width` do campo; `NeverOverflow` → `Low` **no `ldSend` nomeado**; `OverflowToolbar` → `Toolbar`; `position: absolute` numa regra `.ctxComposer*`); **as 4 do item → TC-MAN-16 reprova** (margem horizontal na linha; título voltando a quebrar; tirar o `minWidth`; escopo de volta no item); **as 7 da 3ª rodada** — `open()` no lugar de `openBy()` e `openBy(undefined)` → TC-MAN-10; contador de volta ao `TextArea` e contador depois do espaçador → TC-MAN-15; sem `Math.max`, sem a sentinela de nulo e sem a guarda de teto → TC-MAN-17. Restaurar e registrar
- [ ] **Toda asserção sobre XML lê `CODIGO_COPILOT`** (a view sem comentário), não `XML_COPILOT` — os comentários citam de propósito o que saiu da tela, e uma varredura crua aprova a própria explicação
- [ ] A contagem final da suíte atribui os casos ao APP certo: `TC-MAN-*` do copiloto contam em "verbos freestyle do ctx-copilot", não no bloco do vizinho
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
2. **Cadeia de 10 elos** (PLAN §5.2). Provável por probe/SQL: elo 1 (`LASTAT`/`TURNS` idênticos após rename), elo 2 (as três contagens em 0), elo 3 (**nenhuma órfã no tenant**), elo 4 (403 do terceiro, banco intacto), elo 5 (`ANULA`: a conversa sobrevive ao Sistema excluído) e elo 6 (`getCreditStatement` com `aiTokens` idêntico). Os elos 7 e 10 exigem navegador; o **elo 8** é probe contra o serviço deployado (o mesmo pedido sob dois papéis devolve o mesmo conjunto — asserção que só vale num tenant com mais de um dono, e o probe confere isso antes de afirmar); o **elo 9** é probe/SQL e é o que decide se existe um segundo defeito — ler o `createdBy` das conversas ANTIGAS do operador e conferir de quem elas são. O que exigir navegador vai para `DT-VALIDATION-RUNTIME-PENDING-<NN>` com roteiro fechado, **usando o próximo número LIVRE da série** (`grep -rho "DT-VALIDATION-RUNTIME-PENDING-[0-9]*" docs/debt docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md | sort -u`).
3. **Registries:** o defeito da aresta `LIMPA` entra na RESOLVIDA (com a decisão P4) e sai dos registries ativos; `DT-CTX-AI-CUSTO-SEM-DETECTOR-01` tem o **gatilho disparado** por esta entrega — reavaliar a prioridade dela com o operador; DTs novas nos dois registries no mesmo ato.
4. **Nota de fecho** no PLAN + Status → `Executado`; mover o par para `done/` só com as 3 portas e nenhuma `DT-VALIDATION-RUNTIME-PENDING` ativa.

### Validação da Etapa 10

- [ ] `EXIT_DEPLOY=0` nos dois; `cf app` de cada um → `started`
- [ ] Elos 1-6, 8 e 9 com output real colado — **o elo 5 é o que prova a correção do defeito preexistente**, o elo 3 é o que prova que a exclusão não deixa rastro quebrado, e o **elo 9** é o que separa "o 403 era o desenho funcionando" de "a identidade divergiu e o dono perdeu as próprias conversas antigas"
- [ ] Registries sincronizados; `npm run lint:docs` → exit 0; `gen-index --check` → exit 0

**Runtime:** deploy real + probes contra o DEV.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Repo |
|---|---|---|---|
| 0 | Re-validação (inclui a onda 1 integrada e a premissa P7 conferida) + D1-D6 | Média | leitura |
| 1 | **Bancada do backend**: ramo `DELETE` no motor do dublê | Baixa | backend |
| 2 | Actions, handlers, a árvore, `ANULA`, as 2 guardas, a visibilidade por dono | Alta | backend |
| 3 | TC-MAN-1..8, TC-MAN-12 e TC-MAN-13, com as mutações | Alta | backend |
| 4 | **Bancada do shell**: `confirm` no alvo | Baixa | shell |
| 5 | Segundo alvo: `CustomListItem` + botão de overflow | Média | shell |
| 6 | Porta de dados, diálogos, i18n | Alta | shell |
| 6b | O composer + a visibilidade com uma sede só | Baixa | shell |
| 7 | TC-MAN-9/10/11 e TC-MAN-14 + a guarda de handlers do XML | Média | shell |
| 8 | Docs, `ia.http`, OpenAPI regenerado | Baixa | backend |
| 9 | Rebuild com conferência de CONTEÚDO; suítes e lints | Média | — |
| 10 | Deploy dos 2 MTAs + cadeia de 10 elos + registries | Média | — |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → **6b** → 7 → 8 → 9 → 10. O bloco do backend (1-3, 8) e o do shell (4-7) são independentes; a 6b depende da 2 (é a contrapartida na tela da visibilidade que a §2.5 decide) e a 9 depende de todos.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | A âncora `grep -n "conversa.createdBy !== dono"` prometia **1** hit (`:800`); há **3** — `:607` (arbitragem de `clientTurnId`, devolve `estado: 'alheio'`), `:800` (a guarda do `chat`) e `:1187` (o `conversationStats`, com `!auditor &&` na frente) | Nenhum: o `:800` está lá como descrito. Mas quem edite "a guarda" por esse grep acerta três lugares com semânticas diferentes | Registrado. A ETAPA 2 nomeia o call site por número, não pelo grep. Classe D6 do catálogo de revisão (contagem que não bate) |
| F2 | 0 | Info | Deriva de linha entre a redação (2026-09-07) e a execução: `podeAuditar` está em `:577` (o PROMPT dizia 576); `tituloDe` em `:305`; `conversationsList`/`conversationItem`/`masterBar` em `:144`/`:153`/`:66` | Nenhum — o PROMPT já mandava "anotar as atuais" | Linhas atuais anotadas aqui; as etapas leem antes de editar |
| F17 | pós-10 | **Alta** | **A lista do copiloto mostrava conversas de outros usuários — e ninguém tinha decidido isso.** Medido: `PLAN_CTX_IA_CONVERSA §3.6` decide que `Admin`/`TenantAdmin` leem todas, mas a frase escopa o **serviço**; nenhum dos três PLANs do copiloto decide o comportamento da **tela**. `Copilot.controller.js` pedia `AiConversations` sem filtro e recebia o que o papel permitisse | Um app herdava visibilidade de auditoria **por acidente do papel de quem o abriu**. Qualquer tela nova que lesse a projeção teria o mesmo | Default invertido (diretriz do operador): os três `before READ` e o `conversationStats` filtram por dono para **todo papel**. Auditar vira **porta própria**, especificada em `07_IA_Copiloto §4.2` para nascer com o app que a consumir. 4 mutações, todas mordendo |
| F18 | pós-10 | **Alta** | **Eu tratei o sintoma em vez de questionar a premissa.** Construí `mine` + modo somente-leitura assumindo que exibir a conversa alheia era intencional — premissa minha, nunca verificada com o operador. Com a decisão correta, a conversa alheia não chega à lista, e todo o mecanismo de ontem ficou **inalcançável nesta tela** | Mecanismo inerte: UI que nenhum caso consegue exercitar não se valida, e o que não se valida apodrece — a classe que esta mesma onda registrou quatro vezes | Removidos do copiloto: `mine` na linha mapeada, `/chat/canContinue`, a guarda de `onSend`, a faixa `stripReadOnly`, os três `enabled` e a chave `chatReadOnly`. `TC-MAN-14` foi reescrito para medir a regra que ficou, e ele **proíbe** o retorno dos símbolos. **Lição:** antes de projetar a correção de um sintoma, perguntar se o estado que o produz deveria existir |
| F19 | pós-10 | **Alta** | **O conserto do composer falhou DUAS vezes, e as duas correções eram do mesmo tipo.** A 1ª ancorava o botão no rodapé com deslocamento (`bottom: 0.5rem`); a 2ª reservava uma faixa (`padding-bottom: 3rem`). O operador reprovou as duas em tela — e nomeou a causa antes de mim: *"a forma como foi criado tende a sempre dar problema, dependendo do dispositivo"* | Eu tratei duas vezes o mesmo defeito trocando o NÚMERO e mantendo a CONSTRUÇÃO (`position: absolute`, botão fora do fluxo). Enquanto o botão não pertence ao fluxo, a altura de que o deslocamento depende varia com tema, fonte e estado do campo, e alguma combinação o devolve para cima do texto. Escrevi "por construção" nas duas, e nas duas era por número | Construção trocada: `HBox` + `growFactor="1"` no campo + botão irmão (molde do `ctx-rules`), **zero CSS** no composer. **TC-MAN-15** tranca a estrutura (é `HBox`, o campo cresce, o botão vem depois, e nenhuma regra `.ctxComposer*` usa `absolute`), com **3 mutações, todas mordendo**. **Lição:** quando o mesmo defeito volta depois de corrigido, o suspeito é a construção, não o valor — e a 2ª correção do mesmo tipo é o sinal, não a 3ª |
| F20 | pós-10 | Baixa | **A linha de contagem da suíte do shell atribuía os casos ao app errado.** Os `TC-MAN-9/10/11/14` do copiloto foram escritos DEPOIS do marcador `iCasosAntesOnboarding` e contavam como "verbos freestyle do ctx-onboarding": a linha dizia 30 copiloto + 6 onboarding quando eram 34 + 2 | Total certo, atribuição errada — e é essa linha que o PROMPT e a DT citam como evidência de cobertura por app. Uma frente que fosse medir a cobertura do `ctx-onboarding` por ela veria o triplo do que existe | Bloco movido para dentro da seção do copiloto (antes de `const iCasosCopilot`). A linha passou a dizer **35 de ctx-copilot + 2 de ctx-onboarding = 145**. Achado ao ver o contador do vizinho subir com um caso do copiloto |
| F21 | pós-10 | **Alta** | **O segundo alvo anunciava "Editar" e abria um menu que EXCLUI.** Medido na fonte da biblioteca depois de o operador ver o ícone e o tooltip em tela: `ListItemBase.getDetailControl` cria o botão com `IconPool.getIconURI("edit")`, `tooltip` = `LIST_ITEM_EDIT` (pt-BR "Editar") e `ShortcutHintsMixin` anunciando `Ctrl+E` — atalho que nesta tela não faz nada | Nome acessível que mente sobre o destino, e atingindo justamente quem não pode conferir pelo olho: o leitor de tela diz "Editar" e o menu tem ação destrutiva. `ObjectListItem` não deixa corrigir — o `tooltip` do item não alcança o botão interno | Saída registrada no PLAN §3.6 executada: `CustomListItem` com `Button` `sap-icon://overflow` e `tooltip="{i18n>conversationActions}"`; título, turnos e os dois atributos remontados em markup. **TC-MAN-10** ganhou 4 asserções (handler, glifo, nome acessível, e a lista mantendo o `selectionChange` que ABRE) com **3 mutações, todas mordendo**. A separação dos dois alvos deixou de ser hipótese: `Button.ontouchstart` marca o evento e o `ontap` do `ListItemBase` sai antes de selecionar |
| F22 | pós-10 | **Alta** | **A 3ª forma do composer nasceu quebrada, e pelo mesmo tipo de erro da F19: molde copiado sem conferir por que ele funciona.** Troquei o botão absoluto por `HBox` + `growFactor`, copiando o `CreateRuleDialog` do `ctx-rules` — e tirei o `width="100%"` do campo por raciocínio meu ("duas fontes de largura"). Em tela o campo saiu **minúsculo e encostado à esquerda** | O molde do `ctx-rules` vive dentro de um `SimpleForm`, que dá largura aos campos por CSS próprio; fora dele, o molde não se sustenta sozinho. E o raciocínio estava invertido | Lido na fonte: o `FlexBoxRenderer` escreve o `flex-grow` da `layoutData` no `<div>` WRAPPER que o `FlexBox` cria (`renderType` default = `Div`), **nunca no controle** — logo `width` e `growFactor` agem em elementos diferentes e são os dois necessários. Acrescentado `baseSize="0%"` para a largura não depender do conteúdo. **TC-MAN-15** passou a EXIGIR os três, e a asserção que proibia o `width` — que teria travado esta correção — foi invertida. 5 mutações, duas delas reproduzindo exatamente os dois desfechos que o operador viu em tela. **Lição:** copiar molde exige responder por que ele funciona na origem |
| F23 | pós-10 | Média | **A 3ª forma do composer também reprovou em tela: o botão ficou baixo demais e ainda roubando largura do campo.** O operador pediu a forma de chat — campo em cima, barra de ações embaixo — e disse por quê: as opções que ele pretende acrescentar (anexar, ditar) precisam de um lugar | Quatro formas para o mesmo bloco. As três primeiras trataram o botão como um objeto a POSICIONAR (deslocamento, faixa reservada, coluna ao lado); nenhuma perguntou que ESTRUTURA o composer deveria ter | `VBox` + `OverflowToolbar` abaixo do campo, com `NeverOverflow` no Enviar (norma §17: `Toolbar` cru esconde ação em coluna estreita). Numa faixa separada o botão não encosta no texto **e** não disputa largura — as duas de uma vez. TC-MAN-15 reescrito, **5 mutações, todas mordendo** |
| F24 | pós-10 | Média | **O `CustomListItem` nasceu com o item "gigantesco" e o ⋮ cortado à direita.** Duas causas medidas: três linhas de texto por item (título + escopo + data), e `width="100%"` no `HBox` **mais** `sapUiSmallMarginBeginEnd` — os 2rem da margem somam à largura total e empurram o último filho para fora | A lista ficou pior do que a que ela substituiu, que era o risco declarado no PLAN §3.6 ao pagar a reconstrução. Margem de CONTAINER soma por fora; margem de FILHO consome por dentro — a distinção que cortou o botão | Escopo removido do item (decisão do operador; o `scopeLabel` mantém dois leitores: o cabeçalho da conversa e o filtro da busca), margem horizontal fora da linha, título com `wrapping="false"` + `minWidth="0"` na `layoutData` — **as duas juntas**, porque item de flex nasce com `min-width: auto` e sem isso o título longo empurra a linha em vez de virar reticências. **TC-MAN-16** novo, 4 mutações |
| F25 | pós-10 | Média | **Duas mutações "passaram" e nenhuma das duas media o que eu disse que media.** A do `NeverOverflow` casou com o `priority` da BUSCA (primeira ocorrência no arquivo) em vez do Enviar; a do `minWidth` aplicou certo, mas a asserção encontrou o símbolo dentro do **meu próprio comentário** e passou | Mutação que erra o alvo e asserção que lê comentário dão o **mesmo sinal** de teste cego — e aqui os dois apareceram na mesma rodada. É a 3ª vez desta classe nesta entrega (F14 no `.mtar`, o `DetailAndActive` no TC-MAN-10) | Mutação passou a nomear o alvo (`id="ldSend"`). E a classe foi fechada por MECANISMO, não por remendo: `CODIGO_COPILOT` — a view sem comentário — nasce ao lado de `XML_COPILOT` na bancada, e é dela que toda asserção de código lê. **Lição:** quando a mesma classe reaparece pela terceira vez, o conserto é a ferramenta, não o caso |
| F26 | pós-10 | Média | **O `Dialog` de ações era pesado demais para a decisão que abrigava.** Em tela: uma caixa grande no MEIO da tela para escolher entre Renomear e Excluir. O PLAN §3.6 tinha rejeitado `ActionSheet` por ser superfície inédita no repositório (zero ocorrência), exigindo dublê próprio | O argumento de custo estava certo; o que ele não pesou foi o que se compra com ele. Escolher entre duas ações é um gesto pequeno, e o controle anunciava um gesto grande — ainda por cima longe do item de que fala | `ConversationActionsSheet` (`ActionSheet` ancorado por `openBy` ao ⋮ do item, Renomear/lápis e Excluir/lixeira em `Reject`). O custo real da superfície nova foi **um método no dublê**: `openBy`, que registra a ÂNCORA — e é isso que faz TC-MAN-10 medir "abriu ao lado daquele item" em vez de "abriu". Os dois `close()` do controller saíram: `ActionSheet` fecha sozinho no `press` (`_buttonSelected`, lido na fonte), e mantê-los seria mecanismo inerte. **2 mutações** (`open()` e `openBy(undefined)`), as duas mordendo |
| F27 | pós-10 | Média | **O contador do `TextArea` custava uma faixa inteira da tela para exibir um número**, e ocupava o canto de onde o Enviar precisava sair — o operador reportou como "não achei nada amigável" | O `showExceededText` desenha na largura toda, alinhado à direita: com a barra nova, o composer passava a custar TRÊS faixas (campo, contador, ações). O ganho da barra estava sendo devolvido | Contador próprio (`formatCharsLeft`) à esquerda do `ToolbarSpacer`, dividindo a barra com o Enviar; `showExceededText` removido. Sendo nosso, a aritmética virou nossa: **TC-MAN-17** mede a conta, os três vazios do modelo (`String(null)` são 4 caracteres fantasmas), o piso em zero e o silêncio sem teto. **3 mutações**, todas mordendo |
| F28 | pós-10 | Baixa | **"{0} turno(s)" na lista era vocabulário de quem escreveu o motor**, não de quem usa a tela | Termo interno vazando para a interface — a mesma classe que o cabeçalho do bundle proíbe por escrito na primeira linha dele | `{0} pergunta(s)` / `{0} question(s)`. **Não** "mensagem", que o operador sugeriu: um turno é UMA pergunta com a resposta dela, então contar mensagens mostraria o dobro do número que a lista significa — o termo mais amigável não pode ser o menos verdadeiro |
| F29 | pós-10 | **Alta** | **A tela exibiu a chave crua `charsLeft` no lugar do texto.** O `_t` do copiloto lê `this._oBundle`, atribuído DENTRO de uma promessa no `onInit` (`Promise.resolve(this.getBundle()).then(...)`) — e um formatter roda na PRIMEIRA renderização, antes de a promessa resolver. O contador só corrigia sozinho quando o usuário digitava a 1ª letra e o binding reavaliava | É a **terceira** regressão da mesma família nesta entrega (F5 da onda 1 no `noDataText`; o defeito irmão em `_derivarConversas` que a revisão achou), e a primeira a chegar à tela do operador. A `DT-CTX-COPILOT-HELPER-T-DUPLICADO-01` descreve exatamente este cache | O padrão passou a ser **parte do binding** (`i18n>charsLeft`), lido do modelo de recurso: o binding se reavalia quando o bundle chega, e a janela fecha por construção. Guarda de saída no formatter — padrão sem `{0}` é chave crua e devolve vazio, porque não mostrar nada é melhor que mostrar "charsLeft". **TC-MAN-17** exercita os quatro padrões não traduzidos; **TC-MAN-15** exige a parte `i18n>` no binding (sem ela o contador SOME em silêncio — foi a M26, que sobreviveu à 1ª rodada e virou asserção). **Regra que fica: onde há formatter, o texto vem do MODELO, nunca do bundle em cache** |
| F30 | pós-10 | Média | **A tela falava a língua de quem a construiu.** "Recorte" em 12 textos, "turno" em 4, "evidência" em 3 — e "{0} pergunta(s)", com o sufixo entre parênteses que denuncia software. Diretriz do operador: linguagem de negócio, público leigo | O cabeçalho do próprio bundle proíbe isso por escrito na primeira linha ("nada de prompt registry, context hash…") e a regra tinha sido cumprida só contra o vocabulário de IA, não contra o do produto | Varredura nos dois bundles: "recorte" → "seus ambientes"/"o que você escolheu acima", "turno" → "mensagem", "evidência" → "os dados dos seus ambientes". Singular e plural em chaves separadas (`conversationMsgOne`/`Many`), escolhidas no controller. **Ficaram** achado, matriz, conector e grupo de fontes: são substantivos do produto, com tela própria e rótulo igual nos outros oito apps. **TC-MAN-18** varre os VALORES do bundle (não os comentários) e proíbe a volta dos três termos e do "(s)"; 3 mutações, todas mordendo. A varredura em EN esqueceu os dois textos longos de ajuda — **quem achou foi o caso**, não eu |
| F31 | pós-10 | Média | **A sugestão que o operador pediu ("usuários mais críticos") o produto não sabe responder.** Medido em `srv/lib/ai/analysis-planner.js` (`ANALYSIS_VIEWS`): as vistas são `findings`, `jobs` e `inventory`, e as dimensões agrupáveis são criticidade, situação, regra, matriz, conector, grupo de fontes e dia. **Não há dimensão de usuário** | Card de sugestão é o que o leigo clica por confiar que funciona. Um que pedisse agrupamento inexistente levaria a uma resposta ruim com a assinatura do produto | Entrou `suggestion.topRule` ("Quais verificações mais apontaram problemas nos últimos 30 dias?"), que é a pergunta de ranqueamento mais próxima que o planner SABE responder; `suggestion.trend` saiu a pedido do operador. **CP13 ganhou uma guarda**: nenhuma sugestão pode citar "usuári" enquanto a dimensão não existir. O pedido não foi descartado — falta a dimensão, e isso é frente de backend |
| F32 | pós-10 | Média | **O texto do "?" explicava a arquitetura para quem só queria usar a tela.** Sete frases, incluindo "é isso que torna o diálogo auditável" — verdadeiro, e irrelevante para o público que abre o `?` | Ajuda longa não é lida: quem clica no `?` está confuso, e um texto denso confirma a confusão em vez de resolvê-la | Quatro frases curtas: de onde vêm as respostas, que a IA **apenas lê** os sistemas conectados (fronteira do ADR-0010, Plano B), que a escolha vale para a conversa toda, e que texto de IA pode errar. **Não** afirma o Plano A ("a IA age dentro do produto"): é verdade do produto e não deste chat, que hoje só lê. As quebras de linha são seguras — `sap.m.Text` documenta que *"line breaks will always be visualized except when wrapping is false"*, e o `popHelpText` usa o default |
| F33 | pós-10 | Média | **O aviso fixo de IA saiu da tela** a pedido do operador, e ele era uma das três pernas da mitigação R2 do `PLAN_CTX_IA_COPILOTO` ("aviso fixo de conteúdo de IA") | Remover mitigação declarada sem registrar deixaria um PLAN arquivado prometendo defesa que não existe mais — a classe "doc afirma mais que o código" | A ressalva **mudou de lugar, não de existência**: virou a última frase do `?`. As outras duas pernas de R2 (âncoras citando só o contexto tipado, régua de desempenho) continuam de pé. Ajuste registrado no §9.4 do PLAN desta onda, que é onde um leitor de R2 vai parar |
| F34 | pós-10 | Baixa | **Cinco sugestões é teto, não preferência.** A sexta reintroduz barra de rolagem horizontal no trilho — medido em tela pelo operador | Sugestão atrás de rolagem lateral deixa de ser oferta e vira gaveta: ninguém arrasta um trilho para descobrir o que pode perguntar | Saiu a `suggestion.topRule` (texto ruim, por avaliação do operador) e ficaram cinco. **CP13 conta as chaves do bundle** e reprova acima de cinco — o teto passou a ser executável em vez de combinado |
| F15 | 10 | **Alta** | **O elo 3 NÃO dá zero: o tenant DEV já tem 6 órfãs.** Probe somente-leitura no droplet (`cf ssh mav-ctx-srv`, tenant `90ea880a-…`): `conversas=13  mensagens=46 (órfãs: 4)  traces=25 (órfãs: 2)` | São o RESÍDUO do defeito `LIMPA` que esta onda corrigiu — excluir um Sistema/Fonte/Matriz apagava a conversa e deixava mensagens e traces pendurados. Cada mensagem órfã continua ocupando o `clientTurnId` da UNIQUE **global** do tenant: um reenvio com aquele id passa pelo fast-path, **paga planner e resposta**, colide no INSERT e devolve 500 | O produto **deixou de produzi-las** (modo `ANULA`, provado por TC-MAN-6 + mutação; e a exclusão nova é atômica, TC-MAN-3/4). As 6 existentes precisam de limpeza — **`DT-CTX-AI-ORFAS-PREEXISTENTES-01`**, com o probe como instrumento. Este achado é o valor de medir a cadeia contra dado real em vez de deduzi-la do código |
| F16 | 10 | Info | **O 403 do operador era o desenho funcionando** — não havia defeito de identidade. Medido: a conversa `93e9fd19…` é de `admin@test.com`; o operador é `vinicius.asada@mavhub.com`. Os dois donos do tenant estão no MESMO formato (e-mail), sem divergência | A hipótese de identidade divergente (o dono virando estranho para si mesmo) fica **refutada com dado**, não descartada por argumento | Fecha a pergunta que o operador respondeu "não sei dizer". O que faltava era a conversa alheia não estar na lista — que é o que a §2.5 entregou |
| F11 | 7 | Média | O dublê de `Api` do `montarChat` recebia os dois verbos novos como **um objeto** (`function (mArgs)`), enquanto a porta real os expõe com argumentos **posicionais** (`renameConversation(sConversation, sTitle)`). O `reg` guardava `"c1"` no lugar do corpo | A asserção sobre o corpo enviado passaria a medir a bancada em vez do produto — e um dia aprovaria uma porta com assinatura trocada | Dublê alinhado à assinatura real, com o comentário dizendo por quê. **Classe D4** (bancada que mede outra coisa); pego pelo próprio TC-MAN-9 na 1ª execução |
| F12 | 7 | Média | O `byId` do dublê não conhecia `inpConversationTitle`, e `fieldError` resolve o controle por ele. A asserção "título vazio marca o campo" media **vácuo**: passaria afirmando apenas que nada foi registrado | Guarda de norma §13 com cobertura zero, exatamente a classe que a onda anterior encontrou no CP16 | Campo do diálogo acrescentado ao dublê. A mutação M3 (remover a recusa) agora reprova |
| F13 | 7 | Baixa | Três das nove mutações do shell não aplicaram por **fim de linha**: o controller é CRLF, a view e o `Api.js` são LF, e o alvo literal só casava um dos dois | Mutação que não aplica dá **o mesmo sinal** de teste cego — "não acusou" | O script passou a casar o alvo independente do EOL (`casar()`), em vez de eu acertar o escape alvo a alvo. É a 2ª vez que esta classe aparece (a onda anterior teve M1/M3 com o mesmo modo falho): a lição virou mecanismo, não atenção |
| F14 | 9 | Baixa | A minha própria conferência de CONTEÚDO do `.mtar` reprovou `bottom: 0.5rem` no CSS — que só existe no **comentário** que explica o modo falho corrigido | Falso positivo que levaria a "corrigir" código correto | Conferência passou a medir o CSS **sem comentário**. É a terceira ocorrência da classe já normatizada no `PROMPT_GUIDE §6.7` (grep sobre código roda sobre código sem comentário) — e desta vez quem a cometeu foi o autor da norma |
| F10 | 5 | Média | **A porta da ETAPA 5 não pôde ser ABERTA pelo agente**: ela exige navegador (ver o glifo do botão de detalhe e o nome acessível que a biblioteca dá), e o agente não tem um | A escolha entre `DetailAndActive` e `CustomListItem` teve de ser feita sem o dado que o PLAN §3.6 elegeu como critério | Escolhido `DetailAndActive` provisoriamente, pelo critério da REVERSIBILIDADE, e registrado como HIPÓTESE no comentário da view. **Em 2026-09-09 a porta foi aberta pelo operador e REPROVOU:** o glifo é um lápis, o nome acessível é "Editar" e há uma dica de `Ctrl+E` inerte. Entrou a saída registrada (`CustomListItem` + botão `overflow` com `tooltip` próprio) — ver F21. A reversibilidade se pagou: o custo de ter apostado errado foi uma propriedade, e a decisão final saiu com o dado que faltava |
| F9 | 3 | **Alta** | A recusa de título vazio do `renameConversation` era **código morto**: eu a escrevi validando o retorno de `tituloDe`, e `tituloDe` **nunca** devolve vazio — ele cai em `'…'` (`srv/ai-service.js:307`), de propósito, porque o título que nasce da 1ª pergunta precisa existir mesmo quando a pergunta é só espaço | Guarda que nunca dispara: o usuário salvaria `'…'` como título achando que renomeou, e a Diretiva 11 ("vazio é `fieldRequired`") seria letra morta | A recusa passou a olhar o **bruto** (`req.data.title`), não o normalizado. Achado pelo TC-MAN-2 na primeira execução — é a classe "gap fechado com mecanismo inerte", e o que o pegou foi o caso exercitar os quatro vazios (`''`, `'   '`, `null`, `undefined`) em vez de um só |
| F6 | 2 | **Alta** | O dublê de serviço de `test-ia-conversa.js` (`carregarServico`, `:768-775`) declarava só `on` e `before`. O `after('READ')` da coluna `mine` derrubou o **módulo inteiro** com `TypeError: this.after is not a function` — os 55 casos morreram na carga | Falha de BANCADA que se parece com defeito de produção: a suíte fica vermelha inteira e aponta para `srv/ai-service.js` | `after` acrescentado ao dublê com o comentário explicando por quê. É a Diretiva 10 se pagando: a bancada precede a entrega, e aqui a extensão **não** tinha sido prevista — o PLAN §4.4 previu a do shell, não a do backend |
| F7 | 2 | Média | Estender `test-model-coverage` ao `AiAssistService` reprovou 3 entidades e 5 operações "sem classificação". Não era defeito: o `/ai` classifica no **nível do serviço** (`@(requires: ['AI.Read'])`), e o `MainService` classifica por entidade | O guard exigiria 8 anotações redundantes; a "correção" óbvia seria repetir a mesma decisão 8 vezes — e decisão repetida diverge | `SERVICOS_FECHADOS` no guard: membro de serviço com `@requires` próprio é considerado classificado, **com a contrapartida** de o caso de serviço passar a exigir esse `@requires` (array não-vazio, papéis conhecidos) para cada serviço da lista. Sem a contrapartida, a dispensa seria um buraco |
| F8 | 2 | Média | O check de serviço reprovou `AI.Read` como "papel fora do xs-security.json". Medido: `AI.Read` é **escopo** (`scopes[].name = $XSAPPNAME.AI.Read`), não role template — `declaredRoles()` só lia `role-templates` | Acusação falsa; a "correção" seria inventar um role template `AI.Read` que o produto deliberadamente não tem | `declaredScopes()` novo em `test/lib/support/csn.js`, e o check aceita **papel OU escopo** — o `@requires` do CAP aceita os dois, e o produto usa os dois. Um nome fora das duas listas continua sendo acusado |
| F3 | 0 | Info | `btnCancel` **não existe** nem no bundle compartilhado nem no do copiloto (`grep -c "^btnCancel="` → 0 nos dois) | A ETAPA 6 precisa criar a chave; não há sombreamento a evitar | Criar `btnCancel` no bundle **do copiloto** (é onde os diálogos vivem); promover ao compartilhado é decisão de outra frente |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-VALIDATION-RUNTIME-PENDING-11 ⚠️ PARCIAL | 5 e 10 | Os elos de TELA. **Já fechados** pelo operador: lista do dono, renomear, excluir, conversa nova, teto de escopo, cancelar-não-apaga, e a PORTA §3.6 (que **reprovou** e teve a saída registrada executada). **Resta uma sessão** sobre o que subiu em 2026-09-09 20:07 | Baixa | O agente não tem navegador. O comportamento está coberto por 148 casos e 53 mutações; o que falta é o olho |
| DT-CTX-AI-ORFAS-PREEXISTENTES-01 | 10 | 6 órfãs no tenant DEV (4 mensagens, 2 traces), resíduo do defeito `LIMPA` que esta onda corrigiu. Cada mensagem órfã ocupa o `clientTurnId` da UNIQUE **global**: um reenvio com aquele id paga planner e resposta, colide e devolve 500 | Média | O produto **deixou de produzi-las** (modo `ANULA`, provado por mutação); as existentes exigem varredura por tenant, que é operação e não código desta entrega |
| DT-CTX-SHELL-ROLAGEM-VERTICAL-01 | pós-10 | Barra de rolagem vertical permanente — a moldura sobra da viewport. A cadeia de altura é **idêntica em código** nos nove apps, então o conserto pode ser compartilhado | Baixa | Exige medir pixel em navegador. É a área que já rendeu **tela em branco em produção** (comentário em `style.css:14-19`): consertar às cegas troca um incômodo por risco de tela morta |
| DT-CTX-AI-CUSTO-SEM-DETECTOR-01 | 10 | **Não é nova — o gatilho dela disparou aqui.** Com a conversa excluível, uma exclusão legítima passa a ter a mesma assinatura de uma geração queimada, e a P5 decidiu não registrar a exclusão | Média | **Pende de decisão do operador:** reavaliar a prioridade agora que o botão Excluir está no ar. Registrado na ETAPA 10 |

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
| SAPUI5 `ListItemBase` | `getDetailControl`: ícone `edit`, nome `LIST_ITEM_EDIT`, dica `Ctrl+E` | o botão de detalhe do `DetailAndActive` anuncia EDITAR | **lido na fonte da biblioteca** (2026-09-09) — foi o que tirou o `DetailAndActive` da entrega |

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
- **Smoke manual obrigatório:** o clique real nas duas superfícies — o botão de overflow do item, rename, confirmação, o estado da tela depois de excluir a conversa aberta, e o composer com o campo em 3 e em 6 linhas.
