# PLAN — Copiloto: manutenção de conversas (renomear, excluir) e a integridade que ela obriga a consertar

**TL;DR:** Onda 2 de duas. Cada conversa da lista ganha um segundo alvo de clique com **Renomear** e **Excluir** — e com ele nascem as **duas primeiras actions de escrita de estado do `/ai`**, uma delas destrutiva e irreversível sobre uma árvore de três entidades sem cascade nem constraint de banco. A onda carrega junto a correção de **dois defeitos já em produção** que ela esbarraria em cheio. (a) Hoje excluir um Sistema, Conector ou Matriz **apaga** as conversas daquele escopo e deixa mensagens e traces pendurados, contra o que o schema e o comentário da própria linha prometem por escrito. (b) A lista do copiloto mostrava, a quem tem papel de auditoria, as conversas dos colegas misturadas às do usuário — comportamento que **nenhuma tela decidiu**, e que o operador reportou em 2026-09-08 ao levar 403 tentando conversar numa delas. A leitura das três projeções passa a ser **do dono, sem exceção de papel**; auditar vira porta própria, especificada para nascer com o app que a consumir. Vem junto o conserto do composer, cujo botão de enviar cobre a área de digitação. Medição que fecha a pergunta óbvia: **o extrato de créditos não é tocado** — o metering grava em `ConsumptionCounters` no fecho de cada chamada, e `AiTraces` não participa nem do extrato nem do cache de explicação.
**Status:** Executado *(2026-09-09 — entregue, deployado e validado em tela pelo operador; par arquivado)*
**Dependências:** [PLAN_CTX_COPILOT_ESCOPO_E_NAVEGACAO](PLAN_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md) (**onda 1 — pré-requisito**: reescreve o `conversationItem` da lista, que esta onda passa a dar um SEGUNDO alvo de clique, e instala no `montarChat` a extensão de bancada que esta onda estende. O `masterBar` é vizinho e serve de âncora na ETAPA 0, mas **não é tocado** por nenhuma etapa desta onda — o §9.2 o põe fora de escopo) · [done/PLAN_CTX_IA_CONVERSA](PLAN_CTX_IA_CONVERSA.md) (IA-F1c — a guarda de dono, a ordem de expurgo) · [ADR-0038](../../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) r.1 (escopo imutável) e r.7 (perda de acesso jamais apaga) · [ADR-0018](../../architecture/adr/ADR-0018-auditoria-via-cap-audit-logging.md) (trilha de dado pessoal — lida e deliberadamente não acionada, P5)
**Escopo:** Service (`/ai` — duas actions) | Integridade referencial | App UI5 (shell) | Testes (dois repos) | Docs. **Sem schema change.** Entrega como frente única porque a action e o botão que a chama não se validam separados: uma exclusão sem tela é um `curl`, e um botão sem action é inerte.
**Arquivos afetados:**

- **Backend** (`mav-context-engine`): `srv/ai-service.cds` (as duas actions + o parágrafo de abertura), `srv/ai-service.js` (handlers + a função de apagar a árvore), `srv/lib/referential-integrity.js` (modo `ANULA` + as três arestas de `AiConversations`), `test/lib/test-ia-conversa.js` (ramo `DELETE` no motor do dublê + casos), `test/lib/test-referential-map.js`, `test/lib/support/csn.js` + `test/lib/test-model-coverage.js`, `docs/api/07_IA_Copiloto.md`, `docs/api/requests/ia.http`, `docs/api/openapi/ai-assist.v1.json` (regenerado)
- **Shell** (`mav-context-engine-shell`): `apps/ctx-copilot/webapp/service/Api.js` (dois verbos), `controller/Copilot.controller.js`, `view/Copilot.view.xml`, `view/fragments/ConversationActionsSheet.fragment.xml` e `RenameConversationDialog.fragment.xml` (**NOVOS**), `webapp/i18n/i18n*.properties`, `tools/test-verbos-runtime.js`, rebuild do `dist/` e do `.mtar`

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Cada conversa da lista ganha Renomear e Excluir**, num segundo alvo de clique do próprio item | Duas actions no `/ai`, um diálogo de ações, um diálogo de renomear, uma confirmação destrutiva, e a exclusão da árvore inteira em uma transação |
| P2 | **Quem renomeia e exclui é o DONO ou o TenantAdmin** *(diretriz do operador, 2026-09-07)* | O discriminador é `createdBy === req.user.id` **ou** `podeAuditar(req)`. Resolve a conversa de quem saiu da empresa e o pedido de titular de dados. Com a leitura escopada por dono (P10), esta capacidade **não tem entrada no `ctx-copilot`** — o consumidor previsto dela é o app de auditoria, e é por isso que ela fica no serviço em vez de sair junto |
| P3 | **Excluir apaga a árvore — mensagens E traces** *(diretriz do operador)* | É o que "apaga do banco todo o histórico" significa, e é a ordem que a retenção já usa. O que se perde é a **atribuição de custo daquela conversa** — perda declarada, não descoberta |
| P4 | **O defeito preexistente da aresta `LIMPA` é corrigido ANULANDO** *(diretriz do operador)* | As três arestas de `AiConversations` em `referential-integrity.js` passam a anular a FK: a conversa sobrevive ao cadastro com escopo nulo e a tela mostra "(recorte removido)" — o que `db/schema.cds`, o PLAN da IA-F1c (R5) e o comentário da própria linha prometem |
| P5 | **A exclusão não deixa registro de auditoria** *(diretriz do operador)* | Decisão consciente e escrita: é o padrão medido da casa — excluir `System`, `Source`, `Rule` ou `RuleMatrix` hoje é hard delete com guarda de integridade e zero registro. Anotar a camada de IA com `@PersonalData` e ligá-la ao Audit Log é frente própria (ADR-0018), maior que este botão |
| P6 | **As projeções continuam `@readonly`; a escrita nasce como ACTION** | Um `PATCH` em `AiConversations` abriria a linha inteira: `turns` (o token de concorrência otimista lido e escrito pelo handler de `chat`), `lastAt` (a chave temporal da retenção), `createdBy` (o discriminador de visibilidade) e o escopo declarado IMUTÁVEL (ADR-0038 r.1). Uma action com campos nomeados não encosta em nenhum deles |
| P7 | **O registro de consumo de créditos não é tocado — medido, não suposto** | O metering grava no fecho de cada chamada (`srv/lib/ai/metering.js`): linha rica em `AiConsumptionCounters` + espelho mensal `aiTokens` em `ConsumptionCounters`; o extrato lê o espelho (`srv/lib/credit.js:282`, peso `1/1000` do grupo AI em `credit-weights.js:39`). **`AiTraces` não participa.** O cache de explicação também não corre risco: o trace do `explainFinding` grava `finding_ID` e **não** `conversation_ID`. O que esta onda quebra é o **detector** de outra DT — registrado em `DT-CTX-AI-CUSTO-SEM-DETECTOR-01`, **fora deste escopo** |
| P8 | **Onda 1 entregue** | O `masterBar`, a busca, o diálogo de Desempenho e a extensão de bancada (`loadFragment` no alvo do `montarChat`) já existem. Esta onda **estende** a bancada com `confirm`, não a inaugura |
| P9 | **Diretriz do operador (2026-09-07): entre duas opções de desenho, vale a mais completa — a qualidade da solução manda sobre o custo da entrega** | Aplica-se diretamente ao segundo alvo de clique (§3.6): o critério de escolha entre `DetailAndActive` e `CustomListItem` não é "qual é mais barato", é **qual dá o ícone certo, o nome acessível certo e a semântica certa** |
| P10 | **O `ctx-copilot` é a tela de quem CONVERSA — ela lista só as conversas do próprio usuário** *(diretriz do operador, 2026-09-08)* | O `before READ` das três projeções do `/ai` passa a filtrar por `createdBy` para **todo papel**, sem exceção de auditoria. A tela não monta filtro nenhum: ela pede a coleção e recebe o que é dela, por construção. Duplicar a regra no cliente criaria uma segunda verdade — e a do cliente erraria primeiro, porque o id que o navegador conhece (`user.name \|\| user.email \|\| user.userId`) e o `req.user.id` que o servidor compara têm origens diferentes |
| P11 | **Auditar conversas alheias é OUTRA TELA, com porta própria** *(diretriz do operador, 2026-09-08)* | A visão de todas as conversas do tenant não volta como `if` de papel nos handlers: nasce como **projeção nova**, com `@requires` próprio de `Admin`/`TenantAdmin`, criada junto com o app que a consome. O contrato dela está escrito em `docs/api/07_IA_Copiloto.md` §4.2. Criá-la antes do app seria publicar superfície sem consumidor. A manutenção (renomear/excluir alheia) **fica** no `/ai` e é dali que a tela de auditoria a chama |

---

## 1. Contexto

### 1.1 Estado atual

- **A conversa não tem manutenção nenhuma.** O `AiAssistService` abre declarando que "aqui não existe nenhuma entidade gravável, nenhuma action que mude configuração e nenhuma projeção com escrita" (`srv/ai-service.cds:7-10`); as três projeções são `@readonly` (`:47`, `:192`, `:215`) e a superfície de ação tem três entradas — `explainFinding`, `chat`, `conversationStats`. O título nasce de `tituloDe(pergunta)` (`srv/ai-service.js:891`) e nunca é reescrito; o único `UPDATE` de `AiConversations` no handler escreve `turns` e `lastAt` (`:1071-1073`).
- **Não há cascade em lugar nenhum desta árvore.** `AiMessages.conversation` (`db/schema.cds:1076`, `not null`) e `AiTraces.conversation` (`:963`, anulável) são `Association`, não `Composition`; e o produto não gera constraint de integridade (`assert_integrity` desligado). Apagar a conversa apaga UMA linha, e nada no banco reclama.
- **`lastAt` é a chave temporal do expurgo** de `AiConversations` (`srv/lib/retention.js:161-166`), com um `antiJoin` contra `AiMessages` e `cursor: true`; o mapa explica em ~45 linhas por que não pode ser `createdAt` — a conversa *envelhece pelo uso*.
- **A UNIQUE de `clientTurnId` é GLOBAL no tenant**, sem `conversation` na chave (`db/schema.cds:1095-1109`), e `arbitrarClientTurnId` trata "achei a mensagem mas não achei a conversa" como turno **novo** (`srv/ai-service.js:605-606`) — um estado que na retenção é transitório, porque lá a mensagem morre antes da conversa.
- **Defeito em produção — a exclusão de conversa que já existe e está errada.** `referential-integrity.js` classifica as três arestas de escopo de `AiConversations` como `LIMPA` (`:59`, `:94`, `:131`), e `LIMPA` em `cleanupOperationalRows` é `DELETE.from(...)` (`:210-212`) — quem anula é o outro modo (`:214-220`). O comentário imediatamente acima da primeira aresta promete o contrário, verbatim: *"A conversa fica com o escopo nulo e a tela mostra '(escopo removido)'"* (`:57-58`), e `db/schema.cds:1043-1045` repete a promessa. Efeito hoje: excluir um cadastro **apaga** as conversas daquele escopo e deixa `AiMessages` e `AiTraces` apontando para uma linha inexistente — exatamente o estado que o módulo de retenção nomeia como *"pior do que trilha nenhuma"*. Só existem três modos (`BLOQUEIA`, `LIMPA`, `BLOQUEIA_ATIVOS_ANULA_TERMINAIS`): anular puro não é expressável.
- **Autorização já decidida para dois verbos.** `AiConversations.createdBy` (`db/schema.cds:1055`, `not null`) é o discriminador; a leitura é escopada por `before('READ')`, com bypass para `podeAuditar` (`Admin`/`TenantAdmin`); continuar a conversa é só do dono (`srv/ai-service.js:800`). O contrato publica a assimetria: *"Auditar é ler; conversar no nome de outro não é auditoria, é escrever no diálogo alheio"* (`docs/api/07_IA_Copiloto.md:213-219`).
- **Duas guardas executáveis não alcançam o que esta onda cria.** `test/lib/test-referential-map.js:42-48` enumera as arestas a partir de uma lista fechada de quatro pais graváveis, e `AiConversations` não está nela; `test/lib/test-model-coverage.js:136-137` chama `serviceEntities`/`serviceOperations` sem argumento, e o default é `'MainService'` (`support/csn.js:65`, `:85`) — actions novas no `/ai` nasceriam fora do guard de classificação de acesso.
- **O motor de banco do teste do backend não conhece `DELETE`.** `test/lib/test-ia-conversa.js` trata `SELECT`, `INSERT` e `UPDATE`, e a última linha lança `consulta não suportada pelo dublê` (`:416`).
- **A tela deixa entrar numa conversa que ela não pode continuar.** A assimetria do produto é deliberada — auditor LÊ tudo, só o dono CONTINUA (`srv/ai-service.js:800`, sem bypass; `docs/api/07_IA_Copiloto.md:213-219`) —, mas a tela não a exibe: o `Copilot.view.xml` habilita o campo de pergunta, o Enviar e os cards de sugestão por `{ui>/canUseAi}`, sem olhar de quem é a conversa aberta. O auditor abre, escreve a pergunta inteira e só no envio recebe *"A conversa '…' é de outro usuário"*. Relatado pelo operador em 2026-09-08 e diagnosticado: os únicos emissores de `ai_conversation_forbidden` são `:800` (`chat`, sem bypass) e `:1188` (`conversationStats`, **com** bypass), nenhum dos três `before('READ')` rejeita (eles filtram), e o backend no ar é byte a byte o fonte — `md5 63c137054e1c5780318cb089f76bf0fd` nos dois lados, 62/62 arquivos de `srv/` e o `csn.json` idênticos. Com a confirmação do operador de que a mensagem apareceu **ao enviar**, o emissor é `:800`.
- **`createdBy` chega à tela e não tem leitor.** `_loadConversations` mapeia `createdBy: oRow.createdBy || ""` (`Copilot.controller.js:725`) e é a única ocorrência do símbolo em todo o `webapp/` — o dado que responderia "esta conversa é minha?" já viaja e é jogado fora.
- **O botão de enviar cobre a área de digitação.** `.ctxComposerSend` é `position: absolute; bottom: 0.5rem` dentro de `.ctxComposer`; o `TextArea` tem `showExceededText="true"`, cujo contador ocupa a faixa de baixo do container. Com o botão medindo mais que o contador, ele sobra para cima e se sobrepõe ao campo — reportado pelo operador em 2026-09-08.
- **O shell nunca põe botão dentro de item clicável.** Onde há botão no item, o item é inerte (`ctx-onboarding`, `Wizard.view.xml:424-450`); onde o item é ativo, ele não contém controle interativo — cinco casos concordantes. `ObjectListItem` **não aceita filhos** (agregações fechadas e tipadas). E `sap.m.ActionSheet`/`sap.m.Menu` têm **zero** ocorrência no repositório inteiro. Medido: `ObjectListItem` só é usado **neste arquivo** em todo o shell (4 ocorrências, todas na lista de conversas) — não há argumento de consistência para preservá-lo.

### 1.2 Problema

(a) Um título derivado da primeira pergunta é o único rótulo possível, e uma conversa aberta por engano fica para sempre — o usuário não tem como corrigir nem como apagar. (b) A exclusão de conversa que o produto **já faz** hoje, por tabela, está errada nos dois sentidos: apaga o que prometeu preservar, e deixa órfão o que deveria ter apagado junto. (c) E as guardas que existiriam para pegar isso não alcançam a conversa: uma tem lista fechada de pais, a outra só varre o `MainService`. (d) A tela convida o auditor a escrever numa conversa que ela sabe que ele não pode continuar — o dado que a distinguiria já chega e não é lido, e o custo recai inteiro sobre quem digitou. (e) O botão de enviar cobre o campo que ele deveria servir.

### 1.3 Objetivo (verificável)

No DEV (standalone e Work Zone):

1. **Renomear:** o segundo alvo do item abre as ações; Renomear abre um diálogo com o título atual; salvar muda o título na lista **e nada mais** — `turns`, `lastAt`, escopo e transcrição intactos (SQL bruto: `LASTAT` idêntico ao de antes).
2. **Excluir:** a confirmação nomeia a conversa; confirmar remove a linha da lista e, no banco, **zero** `AiMessages`, **zero** `AiTraces` e **zero** `AiConversations` com aquele id (SQL bruto). Excluir a conversa aberta devolve a tela ao estado de conversa nova.
3. **Autorização:** o TenantAdmin renomeia e exclui conversa alheia; um usuário comum recebe `ai_conversation_forbidden` e nada muda no banco.
4. **O defeito corrigido:** excluir um Sistema que tem conversa naquele escopo deixa a conversa **legível**, com o escopo nulo e "(recorte removido)" na tela — e as mensagens e traces dela continuam de pé.
5. **Nenhuma órfã no tenant:** `SELECT COUNT(*) FROM AIMESSAGES m WHERE NOT EXISTS (SELECT 1 FROM AICONVERSATIONS c WHERE c.ID = m.CONVERSATION_ID)` → **0**.
6. **O extrato não muda:** `getCreditStatement` antes e depois de excluir uma conversa devolve o mesmo `aiTokens`.
7. **A lista é do dono:** com um usuário `TenantAdmin`, a lista de conversas traz **apenas as dele** — nenhuma conversa de outro usuário aparece. Provável por SQL: os ids listados na tela batem com `SELECT ID FROM …AICONVERSATIONS WHERE CREATEDBY = '<o usuário>'`.
8. **O composer não se sobrepõe:** com o campo em 3 linhas e em 6 (crescido), o botão de enviar **não cobre** nenhuma linha de texto.
9. `npm test` (backend) e `npm run lint` (shell) verdes sem regressão; `npm run lint:docs` verde com o OpenAPI regenerado.

---

## 2. Modelo de dados

**Sem schema change.** As entidades, colunas e associações permanecem como estão.

| Recurso | Estado | Localização verificável |
|---|---|---|
| `AiConversations.createdBy` (`not null`) | **Existente** — o discriminador de P2 | `db/schema.cds:1055`; escrito em `srv/ai-service.js:1050` |
| `AiConversations.title : String(120) not null` | **Existente** — o teto que o rename honra | `db/schema.cds:1048`; `TITLE_MAX_CHARS` em `srv/ai-service.js:120`; `tituloDe` em `:305-308` |
| `AiMessages.conversation` / `AiTraces.conversation` | **Existentes** — as duas arestas da árvore | `db/schema.cds:1076` (`not null`) / `:963` (anulável) |
| `podeAuditar` / `PAPEIS_DE_AUDITORIA` | **Existente** — reusado por P2 | `srv/ai-service.js:576-578`, `:125` |
| Ordem de expurgo `AiMessages → AiTraces → AiConversations` | **Existente** — o desenho que a exclusão herda | `srv/lib/retention.js:24-25`, `:104-166` |
| Modos de integridade (3) | **Existentes** — anular puro **não** existe | `srv/lib/referential-integrity.js:32-34` |
| Modo `ANULA` | **NOVO (criado neste PLAN)** | §3.5 |
| `renameConversation` / `deleteConversation` | **NOVAS (criadas neste PLAN)** | §3.1 |
| `fieldRequired` / `aiConversationForbidden` / `aiConversationNotFound` | **Existentes** — nenhum erro novo é criado | `srv/lib/errors.js:244`, `:870`; `srv/ai-service.js:800` |
| `PAIS_GRAVAVEIS` (lista fechada de 4) | **Existente — estendida** | `test/lib/test-referential-map.js:42-48` |
| `serviceEntities`/`serviceOperations` (default `MainService`) | **Existentes — alcance estendido** | `test/lib/support/csn.js:65`, `:85` |
| Ramo `DELETE` no motor do dublê | **NOVO (criado neste PLAN)** | `test/lib/test-ia-conversa.js:408-416` |
| `this.confirm()` do core | **Existente** — o único caminho permitido no freestyle | `apps/shared/base-controller-core.js:634-647`; regra R4 em `tools/check-ux.js:134-149` |

---

## 3. Arquitetura — decisões

### 3.1 As duas actions são a primeira escrita de estado do `/ai` — e nascem como action, não como CRUD

`renameConversation(conversation : UUID, title : String(120))` e `deleteConversation(conversation : UUID)`, unbound, sem retorno de entidade (a tela recarrega a lista). As três projeções permanecem `@readonly`, e a razão é medida (P6): um `PATCH` exporia `turns`, `lastAt`, `createdBy` e o escopo imutável — quatro colunas cuja escrita quebra coisas distintas e nenhuma delas pertence ao usuário.

O parágrafo de abertura do serviço muda junto. "Nenhuma projeção com escrita" continua verdadeiro; "nenhuma action que mude configuração" ganha a qualificação escrita: o `/ai` passa a manter o registro da **própria conversa do usuário** — nunca configuração de produto, que continua nascendo no `MainService` e, quando a agência chegar, no `RuleOpsService`.

### 3.2 Renomear — uma action que escreve exclusivamente `title`

Diálogo com `Label required` + `Input maxLength="120"` pré-preenchido com o título atual; **permanece aberto** quando o servidor recusa, para o usuário corrigir (é a decisão do único rename do produto, o de `Systems` no `ctx-sources`). No servidor, normaliza pelo `tituloDe` que já existe (colapsa espaços, `trim`, corta em 120) e recusa vazio com `fieldRequired('title')` — nenhum erro novo. Acima de 120 **não é recusa**: `tituloDe` trunca e o `Input` tem `maxLength`; recusar o que a coluna aceita truncado seria inventar regra.

**A armadilha, e o invariante que a fecha:** `lastAt` é a chave temporal do expurgo, e o mapa explica que a conversa envelhece pelo uso. Um handler que escrevesse `set({ title, lastAt: agora })` — a forma que se escreve por reflexo — rejuvenesceria por um ato que não é uso: renomear uma conversa parada há 89 dias adiaria o expurgo dela por mais 90, com a suíte verde, a lista reordenando, e ninguém ligando uma coisa à outra.

> **Invariante:** `renameConversation` escreve a coluna `title` e nenhuma outra. O teste mede `lastAt`, `turns` e o escopo inalterados depois do rename.

### 3.3 Excluir — atômica e em ordem

`deleteConversation` apaga a árvore em **uma** `cds.tx({ tenant })`, na ordem que a retenção já usa e pelo motivo escrito lá — cada `DELETE` encontra vazio o conjunto que o referenciava:

```
AiMessages (conversation_ID) → AiTraces (conversation_ID) → AiConversations (ID)
```

Nada avisa se um passo faltar: as duas arestas são `Association`, o CAP não faz deep-delete, e não há constraint. Por isso cada passo confere `affectedRows` e a transação **reverte inteira** em qualquer falha.

**Por que atomicidade não é zelo:** numa exclusão parcial, a mensagem órfã segue ocupando o `clientTurnId` da UNIQUE global; um reenvio com o mesmo id passa pelo fast-path como novo, **paga planner e resposta**, colide na UNIQUE no INSERT e devolve 500. "Apagou a conversa mas o DELETE das mensagens falhou" não é estado degradado tolerável — é armadilha que detona longe, cobrando duas gerações para devolver erro.

### 3.4 Autorização — dono ou auditor, nas duas actions (P2)

O discriminador é `createdBy === idDe(req) || podeAuditar(req)`, no molde de `:800`, com `aiConversationForbidden` para quem não é nenhum dos dois. O auditor herda a escrita **de propósito** aqui, por decisão do operador — e o PLAN registra que isso **estende** a assimetria publicada em vez de decorrer dela: o contrato hoje diz que auditar é ler, e continuar no nome de outro não é auditoria. Excluir no nome de outro é mais forte que continuar; a extensão resolve dois casos operacionais reais (funcionário que saiu, pedido de titular) e paga por isso com um caso de teste próprio e uma linha no contrato de API.

### 3.5 O defeito preexistente: modo `ANULA` novo, e a promessa do schema cumprida (P4)

`referential-integrity.js` ganha um quarto modo, `ANULA` — anular puro, sem semântica de bloqueio. Não reusar `BLOQUEIA_ATIVOS_ANULA_TERMINAIS`: ele carrega uma checagem de job ativo (`activeWhere`) que não tem sentido para conversa, e reusá-lo obrigaria a inventar um `activeWhere` vazio — mecanismo sem defeito para fechar. As três arestas de `AiConversations` passam a usar o modo novo, e `cleanupOperationalRows` ganha o ramo correspondente, no molde exato do `UPDATE(...).set({ [edge.fk]: null })` que já existe.

Com isso o código passa a fazer o que o comentário da própria linha, o `db/schema.cds:1043-1045` e o PLAN da IA-F1c (R5) prometem: **a conversa sobrevive ao cadastro**, com o escopo nulo, e a tela mostra "(recorte removido)" — que `_escopoTexto` já sabe renderizar. Nenhuma órfã é produzida, porque nada é apagado.

### 3.6 O segundo alvo de clique — `CustomListItem` com botão de overflow

O pedido cria dois alvos concêntricos num item que já é clicável. **O item é `CustomListItem`, e o segundo alvo é um `Button` nosso com `sap-icon://overflow` e `tooltip` próprio.**

**A razão é o nome acessível, e ela está medida na fonte da biblioteca.** O caminho barato seria `type="DetailAndActive"` + `detailPress`, que dá o segundo alvo pronto por uma propriedade. Só que o botão que ele desenha não é configurável, e é o que `sap/m/ListItemBase.js` diz que é:

```js
ListItemBase.prototype.DetailIconURI = IconPool.getIconURI("edit");     // um LÁPIS
tooltip: Library.getResourceBundleFor("sap.m").getText("LIST_ITEM_EDIT") // pt-BR: "Editar"
ShortcutHintsMixin.addConfig(this._oDetailControl, { shortcut: "Ctrl+E" })
```

O alvo anuncia **"Editar"** e um atalho **Ctrl+E**; atrás dele está um menu que renomeia **e exclui**, e o atalho anunciado não faz nada nesta tela. Nome acessível que mente sobre o destino é defeito — e o pior tipo, porque atinge exatamente quem não pode conferir pelo olho. `ObjectListItem` não deixa trocar esse nome: o `tooltip` do item não alcança o botão interno.

`overflow` (⋮) significa "mais ações", que é o que o botão faz, e o `tooltip` é nosso (`conversationActions`). **O preço, pago:** título, número de turnos e os dois atributos remontados em markup — `ObjectIdentifier` + `Text` dentro de um `HBox`, com o número e o botão à direita.

**A separação dos alvos não é implícita:** `Button.ontouchstart` chama `oEvent.setMarked()`, `ListItemBase.ontouchstart` guarda isso em `_eventHandledByControl`, e o `ontap` sai antes de selecionar. Clicar no ⋮ abre as ações **sem** abrir a conversa, por contrato da biblioteca — é o que TC-MAN-10 afirma, e agora com âncora em fonte em vez de hipótese.

**Consistência:** o argumento é fraco dos dois lados. `ObjectListItem` só aparecia neste arquivo em todo o shell; `CustomListItem` já é usado em quatro lugares, dois deles nesta mesma view.

**O padrão que isto rompe, e por quê.** A §1.1 mediu que o shell nunca põe botão dentro de item clicável: onde há botão, o item é inerte. Este item rompe o padrão deliberadamente, porque a alternativa que o preservaria — o botão pronto da biblioteca — é justamente a que dá o nome acessível errado. O padrão existia para evitar que os dois alvos disputassem o clique, e essa disputa **não acontece**: quem a impede é o `setMarked()` do próprio `sap.m.Button`, verificado em fonte. Um padrão que protege de um risco já eliminado não vale o defeito de acessibilidade que preservá-lo custaria.

**As ações:** um `ActionSheet` ancorado ao ⋮, com Renomear (lápis) e Excluir (lixeira, `type="Reject"`).

A primeira entrega usou um `Dialog` com dois botões, pelo argumento de que `ActionSheet` e `Menu` tinham **zero ocorrência** no repositório e seriam superfície inédita a exigir dublê próprio. O argumento estava certo sobre o custo e errado sobre o que se compra com ele: em tela, o resultado foi uma caixa grande no MEIO da tela para escolher entre duas coisas — o peso do controle não correspondia ao peso da decisão, e o operador recusou. O `ActionSheet` abre ancorado ao botão, do tamanho das opções que tem, ao lado do item de que fala.

O custo real da superfície nova foi **um método no dublê da bancada** (`openBy`, registrando a âncora). Registrar a âncora não é detalhe de dublê: é o que permite ao caso afirmar que a folha sai do botão daquele item, e não solta no centro — que era exatamente o desfecho recusado.

**O controller não fecha a folha:** `ActionSheet` liga `_buttonSelected` ao `press` de cada botão e esse handler chama `close()` (`sap/m/ActionSheet.js`). Um fechamento nosso seria mecanismo inerte, e os dois `close()` que o `Dialog` exigia saíram do controller junto com ele.

**Efeito na tela ao excluir:** o FCL desta view não navega (`layout` literal, sem binding, sem rota de coluna) — não há decisão de layout a tomar. A decisão é de estado: excluído o id que está aberto, a tela chama `onNewConversation()` antes de recarregar a lista; excluído outro, só recarrega.

### 3.7 As guardas que a onda obriga a estender

Com `deleteConversation`, `AiConversations` passa a ser um pai que o produto apaga. `PAIS_GRAVAVEIS` deixa de significar "pais graváveis pela API" e passa a significar **"todo pai que o produto apaga"** — `AiConversations` entra na lista, `AiMessages`/`AiTraces` entram no mapa com o modo que a exclusão usa, e o comentário da constante é reescrito junto (senão a próxima pessoa a devolve para fora por coerência com o nome antigo). E `test-model-coverage` passa a varrer também o `AiAssistService` — o parâmetro já existe nos helpers, são dois call sites.

### 3.8 A lista do copiloto é do DONO — e auditar é outra tela (P10, P11)

O `ctx-copilot` é a tela de quem **conversa**: alguém perguntando sobre o próprio recorte. Ela lista as conversas do usuário, e nada mais.

**A regra tem uma sede só, e ela é o servidor.** O `before READ` das três projeções do `/ai` filtra por `createdBy` para **todo papel** — `Admin` e `TenantAdmin` inclusive. A tela não monta filtro nenhum: pede a coleção e recebe o que é dela, por construção. A alternativa — o cliente filtrar — foi descartada por ser **duas identidades de origens diferentes**: o `/user-api/currentUser` entrega `user.name || user.email || user.userId` (`apps/shared/user-scopes.js:75`) e o servidor compara `req.user.id` (`srv/ai-service.js:574`). No dia em que divergissem, o filtro do cliente esconderia as conversas **do próprio usuário** — defeito pior e mais silencioso que o que ele pretendia corrigir.

**O que motivou a inversão.** O princípio "auditar é ler" continua válido; o que estava errado era **onde** ele vivia. Com a exceção de papel dentro destes handlers, **qualquer** app que lesse `AiConversations` com um papel de auditoria recebia as conversas de todos — inclusive apps que nunca pediram isso. Foi o que aconteceu com o copiloto: a lista misturava as conversas dos colegas às do usuário, e nenhuma tela decidiu isso; ela pede a coleção sem filtro e recebia o que o papel permitisse. Um app herdava visibilidade de auditoria por acidente do papel de quem o abriu.

> **Invariante:** neste serviço, a leitura devolve o mesmo conjunto independentemente do papel de quem lê. O caso mede isso na forma positiva — o MESMO pedido sob dois papéis tem de coincidir —, o que pega qualquer bypass que volte, inclusive num handler que ainda não existe.

O default passa a ser **restritivo**: tela nova nasce vendo só o que é do usuário, e ver mais exige um ato deliberado.

**A porta de auditoria, quando o app nascer.** Ela é uma **projeção nova**, nunca um `if` de papel devolvido a estes handlers — que é exatamente o desenho que se está desfazendo. O contrato dela está escrito em [`docs/api/07_IA_Copiloto.md` §4.2](../../api/07_IA_Copiloto.md): entidade própria e `@readonly`, com `@requires` de `Admin`/`TenantAdmin` **mais estrito que o do serviço que a hospeda**, sem o filtro de dono (a ausência dele é a funcionalidade, e por isso ela precisa de nome próprio), com as irmãs de transcript e traces se a tela abrir o diálogo, e `createdBy` visível — lista de auditoria sem a coluna de dono esconde o que a torna auditoria. **Nenhuma escrita nova:** `renameConversation`/`deleteConversation` já existem e já aceitam o auditor, e é dali que aquela tela as chama.

Criá-la antes do app seria publicar superfície que ninguém consome.

**O que esta decisão apaga do escopo desta onda.** Com a lista trazendo só conversas do usuário, não existe conversa alheia para abrir nesta tela — e portanto não há modo somente-leitura a construir aqui. O `ctx-copilot` não guarda veredito de continuidade, e a view não tem faixa de aviso: mecanismo que nenhum caso consegue alcançar não se valida, e o que não se valida apodrece. A necessidade migra inteira para o app de auditoria, onde ela tem sujeito.

### 3.9 O composer — campo em cima, barra de ações embaixo

O campo de pergunta ocupa a faixa inteira; **abaixo dele vem uma `OverflowToolbar` própria, com o Enviar à direita**. Duas faixas empilhadas, não duas colunas. É o floorplan de composer de chat que o operador tomou como referência.

**A barra existe para crescer.** Ela nasce com um item só, e é justamente por isso que é uma barra e não um botão solto: anexar, ditar ou trocar de modelo entram nela sem redesenhar o bloco. Um botão solto teria de virar barra depois, e a troca é exatamente o tipo de mexida que já custou três rodadas neste bloco.

`OverflowToolbar` e não `Toolbar` (norma §17): em coluna estreita o `Toolbar` cru esconde ações em silêncio. O Enviar leva `OverflowToolbarLayoutData priority="NeverOverflow"` — é a ação que não pode sumir de nenhuma largura, o mesmo tratamento que a busca da coluna da esquerda recebe.

**O invariante, e por que ele é mais forte assim:** o botão de enviar está numa **faixa separada** do campo, em fluxo normal. Não existe largura, tamanho de fonte, tema ou dispositivo em que ele encoste no texto — e, diferente da forma lado-a-lado, ele também não disputa largura com quem digita. Nenhuma regra de CSS do app pode tirar o composer do fluxo; o bloco continua **sem uma regra própria**.

**O histórico importa, porque ele é o argumento.** Três formas anteriores falharam em tela: botão absoluto com deslocamento no rodapé; botão absoluto com faixa reservada; botão irmão do campo na mesma linha. As duas primeiras mantinham o botão fora do fluxo e trocavam só o número — e o número depende de uma altura que muda com o tema e o estado do campo, porque o `showExceededText` desenha o contador embaixo do `textarea`. A terceira resolveu a sobreposição e deixou o botão baixo demais, ao lado do contador. A conclusão que a §3.9 registra: **posicionamento de composer é decisão de layout, não de valor de CSS.**

### 3.10 Diagrama

```
┌ Conversas ──────────────────────────┬ Conversa ──────────────────────────┐
│ [🔍 buscar…]  [+]  [↻]              │ Conversa              [📊] [?]     │
│ • Conversa 3   "IAS Produção"   [›] │ (onda 1: dois eixos, header pinado)│
│ • Conversa 2   "Todo o ambiente"[›] │                                     │
│ • Conversa 1   "IAS · ERP_MAIL"[›]  │                                     │
└─────────────────────────────────────┴─────────────────────────────────────┘
  [›] → Dialog «título da conversa»:  [Renomear]   [Excluir]
        Renomear → Dialog com Input(120), permanece aberto na recusa
        Excluir  → this.confirm() nomeando a conversa e dizendo que é irreversível
                   → AiMessages → AiTraces → AiConversations, numa tx atômica
```

---

## 4. Implementação

### 4.1 Backend — bancada primeiro

Ramo `q.DELETE` no motor do dublê de `test-ia-conversa.js`, ao lado de `q.UPDATE`, no mesmo molde (predicados, filtro, remoção, `{ changes }`), mais o acessor `banco.deletes(e)`. **Sem isso nenhum caso de exclusão mede produção** — ele morre na bancada.

### 4.2 Backend — actions, handlers, `ANULA`, guardas

`srv/ai-service.cds`: as duas actions e a qualificação do parágrafo de abertura. `srv/ai-service.js`: os dois handlers, com a função de apagar a árvore extraída e nomeada — ela é o núcleo dos testes, e o comentário dela explica por que a ordem é essa e por que nada avisa se um passo faltar. `srv/lib/referential-integrity.js`: `ANULA` + ramo + as três arestas. As duas guardas do §3.7.

### 4.3 Shell — porta, segundo alvo, diálogos

`Api.renameConversation` e `Api.deleteConversation` no molde do `chat` (POST de action com CSRF). `onConversationActions` resolve a linha pelo `getBindingContext("ui")` e abre o diálogo de ações. Renomear abre o diálogo próprio. Excluir chama `this.confirm()` do core — `MessageBox.confirm` cru derruba o `check-ux` R4 no freestyle. Sucesso responde com toast (norma §14: a linha sumir da lista é sutil demais). Erro por `ApiError.handle`, o padrão dos quatro sítios de erro deste controller.

### 4.4 Shell — a bancada, estendida

`montarChat` ganha `confirm` no alvo (registrando a pergunta e devolvendo a resposta que o caso ditar) e o dublê de `sap/m/MessageBox` se o controller passar a declará-lo. Da onda 1 já vêm prontos: o `loadFragment` com cache por nome (e a distinção `chamadas` × `cargas`, que é o que torna "carregado uma vez por view" afirmável), o `fieldError`/`fieldOk` com a caixa `reg.campos` separada da de `toasts`, e a opção `fragmentoFalha` para exercitar a carga que rejeita.

**Erro de preenchimento marca o CAMPO, não sai em toast** (norma §13; sede do padrão neste app fixada pela onda 1 em `onSend`): o rename recusado por título vazio marca o `Input` do diálogo com `valueState`/`valueStateText` e limpa a marca quando o valor passa a valer. O toast fica para o SUCESSO (norma §14 — a linha sumir da lista é sutil demais) e para estado de servidor, nunca para preenchimento.

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Request/Ação | Esperado |
|---|---|---|---|---|
| TC-MAN-1 | rename escreve SÓ o título | conversa do dono | `renameConversation` | `title` novo; **`lastAt`, `turns`, escopo e mensagens idênticos**. Mutação: handler gravando `lastAt` reprova |
| TC-MAN-2 | rename recusa título inválido | vazio e >120 | `renameConversation` | vazio recusado com `fieldRequired('title')` e **nada escrito**; >120 normalizado a 120 por `tituloDe` |
| TC-MAN-3 | exclusão apaga a ÁRVORE | conversa com 2 turnos + traces | `deleteConversation` | zero `AiMessages`, zero `AiTraces`, zero `AiConversations` com aquele id. Anti-vacuidade: a conversa **vizinha** e as filhas dela intactas. Mutação: remover o DELETE de `AiTraces` reprova |
| TC-MAN-4 | exclusão é atômica | falha injetada no 2º passo | `deleteConversation` | a transação reverte: as três contagens voltam ao estado inicial |
| TC-MAN-5 | autorização das duas actions | dono, TenantAdmin, terceiro | rename e delete | dono e TenantAdmin passam; terceiro recebe `ai_conversation_forbidden` e **nada muda no banco**. Mutação: remover a conferência reprova |
| TC-MAN-6 | `ANULA` cumpre a promessa | Sistema com conversa naquele escopo | `DELETE` do Sistema | a conversa **existe**, com `system_ID` nulo; mensagens e traces dela intactos. Mutação: voltar a aresta para `LIMPA` reprova |
| TC-MAN-7 | o guard alcança o pai novo | `test-referential-map` | — | `AiConversations` classificada como pai, com as duas arestas filhas declaradas; reprova se uma sumir |
| TC-MAN-8 | o guard de classificação alcança o `/ai` | `test-model-coverage` | — | as duas actions conferidas; reprova se uma nascer sem classificação |
| TC-MAN-9 | a porta do shell | dublê de `Api` | rename e delete | método, URL e corpo corretos; erro tipado tratado; CP23 (que lê os verbos do fonte) continua verde |
| TC-MAN-10 | o segundo alvo e as ações | runtime-test | segundo alvo → Renomear/Excluir | o item continua abrindo a conversa pelo clique normal; o segundo alvo abre as ações; Renomear pré-preenche com o título atual; Excluir **confirma** antes, e **cancelar não chama o serviço** |
| TC-MAN-11 | excluir a conversa ABERTA | conversa aberta | `deleteConversation` | após o sucesso, a tela volta ao estado de conversa nova e a lista recarrega; excluir OUTRA só recarrega |
| TC-MAN-12 | o extrato não se mexe | conversa com turnos | `getCreditStatement` antes e depois de excluir | `aiTokens` idêntico (P7 — prova executável da premissa, não confiança nela) |
| TC-MAN-13 | a leitura NÃO muda com o papel | duas conversas, donos diferentes | `READ AiConversations` como usuário comum e como `TenantAdmin` | os dois pedidos devolvem **o mesmo conjunto** — só as do usuário. Anti-vacuidade: o tenant tem conversa alheia para poder vazar. Mutação: devolver o bypass de auditor a qualquer um dos três handlers reprova |
| TC-MAN-14 | a tela pede a lista SEM filtro de dono | lista carregada | `onRefreshConversations` | o pedido não monta `createdBy` nenhum (a regra é do serviço, e duplicá-la no cliente cria uma segunda verdade); e o controller não guarda veredito de continuidade — símbolo que voltasse seria mecanismo sem caso que o alcance. Mutação: montar um filtro na tela reprova |

### 5.2 Cadeia de observação

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | **Rename** | renomear e conferir na lista; **SQL bruto**: `SELECT TITLE, LASTAT, TURNS FROM …AICONVERSATIONS WHERE ID='<uuid>'` → título novo, `LASTAT` e `TURNS` **idênticos** aos de antes | `LASTAT` mudou → o handler escreveu mais que `title` (§3.2) |
| 2 | **Exclusão** | excluir e conferir a lista; **SQL bruto**: as três contagens por `conversation_ID`/`ID` → **0, 0, 0** | resto > 0 → um passo da árvore faltou |
| 3 | **Nenhuma órfã no tenant** | `SELECT COUNT(*) FROM …AIMESSAGES m WHERE NOT EXISTS (SELECT 1 FROM …AICONVERSATIONS c WHERE c.ID = m.CONVERSATION_ID)` → **0** | > 0 → exclusão parcial em algum caminho |
| 4 | **Autorização** | com o TenantAdmin, renomear e excluir conversa alheia funciona; com um terceiro, 403 e o banco intacto | terceiro passou → a guarda não está nas duas actions |
| 5 | **`ANULA`** | excluir um Sistema com conversa naquele escopo → a conversa **continua na lista**, com "(recorte removido)"; **SQL bruto**: a linha existe com `SYSTEM_ID` nulo e as mensagens dela de pé | conversa sumiu → a aresta voltou a `LIMPA` |
| 6 | **Extrato** | `getCreditStatement` antes e depois → `aiTokens` idêntico | mudou → o metering depende de `AiTraces` (contradiz o medido em P7) |
| 7 | **Tela** | segundo alvo abre as ações sem abrir a conversa; a confirmação nomeia a conversa; excluir a aberta devolve ao estado de conversa nova | — |
| 8 | **A lista é do dono** | com um usuário `TenantAdmin`, abrir o copiloto: **nenhuma** conversa de outro usuário na lista. **SQL bruto**: os ids exibidos batem com os de `CREATEDBY = '<o usuário>'` | conversa alheia visível → algum dos três `before READ` ficou com o bypass de papel |
| 9 | **Órfãs no tenant** | a contagem do elo 3 antes e depois da entrega | > 0 antes é resíduo do defeito `LIMPA` (DT própria); > 0 **a mais** depois é exclusão parcial da entrega nova |
| 10 | **Composer** | com o campo em 3 linhas e crescido a 6, o botão de enviar não cobre texto nenhum; o contador de caracteres continua legível | sobreposição em algum estado → a faixa reservada não é alta o bastante, ou o botão voltou a ancorar no rodapé do container |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | O botão de ações roubar o clique que ABRE a conversa | o segundo alvo engoliria o primeiro, e o item viraria só um menu | ancorado em fonte, não suposto: `Button.ontouchstart` marca o evento, `ListItemBase` lê a marca em `_eventHandledByControl` e o `ontap` sai antes de selecionar. TC-MAN-10 mede os DOIS alvos, e uma mutação que apague o `selectionChange` reprova |
| R2 | Exclusão parcial em produção | órfã permanente que envenena a UNIQUE global de `clientTurnId` e cobra duas gerações para devolver 500 | uma `cds.tx` que reverte inteira + `affectedRows` por passo + TC-MAN-4 + o elo 3 da cadeia |
| R3 | Rename tocar `lastAt` | retenção esticada em silêncio, lista reordenada, suíte verde | invariante em forma positiva (§3.2) + TC-MAN-1 medindo `lastAt` + mutação |
| R4 | TenantAdmin com poder de excluir conversa alheia (P2) sem registro (P5) | exclusão irreversível e não rastreável por quem não é o dono | é decisão declarada do operador; a confirmação nomeia a conversa, e a DT de trilha (ADR-0018) fica registrada com gatilho |
| R5 | `ANULA` alterar o comportamento de exclusão de cadastro que alguém já dependia | conversa que "sumia junto" passa a ficar | é a correção pedida: o schema, o PLAN R5 e o comentário do código já prometiam esse comportamento; TC-MAN-6 o trava |
| R6 | Bancada recusar a entrega antes de medi-la (dependência AMD nova; `DELETE` no motor) | casos reprovam por bancada, escondendo falha de comportamento | §4.1 e §4.4 são as **primeiras** tarefas de cada bloco |
| R7 | Editar `webapp/` e não rebuildar o `dist/` | tela velha, ou metade nova | `check-dist` + conferência de CONTEÚDO no `dist` |
| R8 | Inverter o default esconder conversa de alguém que dependia de vê-la | um `TenantAdmin` que usava o copiloto para auditar perde a visão | é a correção pedida: aquela visão nunca foi decidida para esta tela. Nada consome a projeção com papel de auditoria hoje (medido: o único consumidor é o `ctx-copilot`), e a porta de auditoria fica especificada para o app que a substituir |
| R9 | A regra ganhar uma SEGUNDA sede no cliente | a do cliente erra primeiro (identidades de origens diferentes) e esconde as conversas do próprio usuário | TC-MAN-14 mede que a tela **não** monta filtro de dono; a mutação que o acrescenta reprova |
| R10 | Conserto do composer virar ajuste de número mágico | a sobreposição volta noutro tamanho de fonte ou estado do campo | o Enviar mora numa FAIXA separada do campo, em fluxo — não há offset a calibrar porque não há offset (§3.9); TC-MAN-15 tranca a construção, com mutação para cada uma das três formas que já falharam |

---

## 7. Checklist

- [ ] `grep -n "action renameConversation\|action deleteConversation" srv/ai-service.cds` → 2; `grep -c "@readonly" srv/ai-service.cds` → **3** (inalterado)
- [ ] `grep -n "set({ title" srv/ai-service.js` → 1 hit, e a chamada **sem** `lastAt`/`turns`/`modifiedAt`
- [ ] `grep -n "const ANULA" srv/lib/referential-integrity.js` → 1; `grep -c "mode: LIMPA, label: 'AiConversations'"` → **0**; `grep -c "mode: ANULA, label: 'AiConversations'"` → **3**
- [ ] `grep -n "AiConversations" test/lib/test-referential-map.js` → em `PAIS_GRAVAVEIS`; `grep -c "AiAssistService" test/lib/test-model-coverage.js` → ≥ 1
- [ ] `grep -n "q.DELETE" test/lib/test-ia-conversa.js` → ≥ 1
- [ ] `grep -n "renameConversation\|deleteConversation" apps/ctx-copilot/webapp/service/Api.js` → 2; `grep -c "MessageBox.confirm" .../Copilot.controller.js` → **0**
- [ ] `ls .../view/fragments/{ConversationActionsDialog,RenameConversationDialog}.fragment.xml` → ambos
- [ ] `grep -n "confirm:" tools/test-verbos-runtime.js` → presente no alvo do `montarChat`
- [ ] `npm test` (backend) sem regressão; `npm run lint` (shell) exit 0; `npm run lint:docs` exit 0 com o OpenAPI regenerado
- [ ] `docs/api/07_IA_Copiloto.md` documenta as duas actions e quem pode; `ia.http` tem os dois exemplos
- [ ] `grep -c "podeAuditar" srv/ai-service.js` → **1** (só a manutenção; os três `before READ` não o consultam mais)
- [ ] `grep -c "virtual mine" srv/ai-service.cds` → **0**; `grep -c "canContinue\|oRow.mine" apps/ctx-copilot/webapp/controller/Copilot.controller.js` → **0**
- [ ] `grep -c "stripReadOnly\|chatReadOnly" apps/ctx-copilot/webapp/view/Copilot.view.xml apps/ctx-copilot/webapp/i18n/i18n.properties` → **0** nos dois
- [ ] `grep -n "padding-bottom" apps/ctx-copilot/webapp/css/style.css` → na `.ctxComposer`; `grep -c "bottom: 0.5rem" …` → **0** na `.ctxComposerSend`

## 8. Ordem de execução

| Etapa | Tarefa | Repo |
|---|---|---|
| 1 | Bancada do backend: ramo `DELETE` no motor do dublê | backend |
| 2 | Actions, handlers, a função de apagar a árvore, `ANULA`, as duas guardas | backend |
| 2b | Visibilidade por dono sem exceção de papel nos três `before READ` e no agregado | backend |
| 3 | TC-MAN-1..8, TC-MAN-12 e TC-MAN-13, com as mutações | backend |
| 4 | Bancada do shell: `confirm` no alvo do `montarChat` | shell |
| 5 | **Porta**: verificar o segundo alvo em navegador e decidir pelo P9 | shell |
| 6 | Porta de dados, diálogos, i18n | shell |
| 6b | O composer (campo + barra de ações embaixo) | shell |
| 7 | TC-MAN-9/10/11 e TC-MAN-14/15 + a guarda de handlers do XML do `ctx-copilot` | shell |
| 8 | Docs, `ia.http`, OpenAPI regenerado | backend |
| 9 | Rebuild com conferência de CONTEÚDO; suítes e lints dos dois repos | — |
| 10 | Deploy dos 2 MTAs + cadeia de 10 elos; registries e arquivamento | — |

---

## 9. Frontend — app UI5

### 9.1 Posicionamento

| Campo | Valor |
|---|---|
| **Shell** | `mav-context-engine-shell` — o app `ctx-copilot` EXISTE; esta onda acrescenta manutenção à lista |
| **Serviços consumidos** | `odata/v4/ai/` — **`renameConversation` e `deleteConversation` (NOVAS)**, mais o que já havia |
| **Roles** | `AI.Read` (manter as próprias); `Admin`/`TenantAdmin` mantêm conversa alheia (P2) — sem escopo novo |
| **App de referência** | `ctx-sources` (o único rename do produto), `ctx-matrices` (diálogos por fragmento), `base-controller-core` (`confirm`, `loadFragment`, `toast`) |

### 9.2 Escopo do app

Manutenção de conversas na coluna da lista, a lista escopada por dono (§3.8) e o conserto do composer (§3.9). **Fora de escopo:** trilha de auditoria da camada de IA (P5 — frente própria, ADR-0018); `ActionSheet`/`Menu` como controle (§3.6); reconciliação de identidade de `createdBy`, se o elo 9 a revelar; qualquer alteração no recorte, na busca ou no Desempenho (onda 1) — o `masterBar` não é tocado.

### 9.3 Integração com backend

Duas actions novas, POST com CSRF no molde do `chat`, erro tipado verbatim. Nenhuma leitura nova: a lista já vem por `pageAi` — e é ela que passa a trazer `mine`, a coluna calculada do §3.8. Nenhum `$select` é introduzido na lista de conversas: a projeção é `{ *, … }` e a tela depende disso para receber a coluna.

### 9.4 UX

Diagrama no §3.10. Confirmação destrutiva por `this.confirm()` do core, com o rótulo do botão sendo o verbo real ("Excluir", não "OK") e a mensagem **nomeando a conversa** e dizendo que é irreversível — e que o consumo já cobrado permanece no extrato (é o que o usuário não adivinha). Diálogo de rename que permanece aberto na recusa. Botões-ícone com tooltip. Sucesso com toast.

**A barra do composer leva o contador de caracteres à esquerda e o Enviar à direita.** O contador é NOSSO (`formatCharsLeft`) porque o `showExceededText` do `TextArea` desenha o dele numa faixa própria embaixo do campo — uma terceira linha só para um número, ocupando justamente o canto de onde o Enviar precisa sair. Na barra, os dois dividem a linha que já existia. Ele nunca vai a negativo e fica mudo sem teto: "-12 caracteres restantes" e "NaN caracteres restantes" não descrevem nada que o usuário possa fazer.

**O texto do contador chega pelo BINDING (`i18n>charsLeft`), não pelo `_t`.** Um formatter roda na primeira renderização, e o `_t` do copiloto lê um bundle atribuído dentro de uma promessa do `onInit`: a tela exibia a chave crua "charsLeft" até a primeira tecla. Vindo do modelo de recurso, o binding se reavalia sozinho quando o bundle chega, e a janela fecha por construção. É a **terceira** regressão desta família (`DT-CTX-COPILOT-HELPER-T-DUPLICADO-01`), e a que finalmente a paga: onde há formatter, o texto vem do modelo.

**A lista conta MENSAGENS, em singular e plural separados** — "1 mensagem", "4 mensagens", nunca "1 mensagem(ns)". O bundle do UI5 não tem forma plural, então são duas chaves e quem escolhe é o controller; a forma com parênteses é o tipo de texto que denuncia software na cara do usuário. O número contado continua sendo o de turnos (uma pergunta com a resposta dela): chamá-lo de "mensagem" é decisão do operador por clareza, e está registrada no bundle para quem for conferir contando bolhas.

**O "?" diz quatro coisas, e nada além.** De onde vêm as respostas (o limite do que ele enxerga), que a IA **apenas lê** os sistemas conectados — a fronteira do [ADR-0010](../../architecture/adr/ADR-0010-fronteira-de-acao-da-ia.md), Plano B —, que a escolha vale para a conversa inteira, e que texto de IA pode errar e precisa ser conferido. O texto anterior tinha sete frases e explicava a ARQUITETURA ("é isso que torna o diálogo auditável") a quem só queria saber o que o campo faz. **O que ele deliberadamente não afirma** é que a IA age dentro do próprio produto (Plano A): é verdade do produto e não deste chat, que hoje só lê — prometer agência que a tela não tem é o mesmo defeito de rótulo que mente sobre o destino.

**A ressalva de IA saiu da faixa fixa e foi para o "?"** (decisão do operador). Ela não deixou de existir: mudou de lugar. Isto ajusta a mitigação R2 do [PLAN_CTX_IA_COPILOTO](PLAN_CTX_IA_COPILOTO.md) — "aviso fixo de conteúdo de IA" —, cujas outras duas pernas (âncoras citando só o contexto tipado, régua de desempenho) continuam de pé.

**Cinco sugestões, e cinco é teto.** Acima disso o trilho ganha barra de rolagem horizontal, e a sugestão deixa de ser oferta para virar gaveta. CP13 tranca o número.

**A tela fala a língua de quem a usa, não a de quem a construiu** (diretriz do operador, 2026-09-09). "Recorte", "turno" e "evidência" saíram de todo texto visível; o que ficou foram os substantivos do PRODUTO — achado, matriz, conector, grupo de fontes —, que têm tela própria e rótulo igual nos outros oito apps. Trocá-los só aqui deixaria o copiloto falando uma língua e o resto do produto outra, que é pior do que o termo ser técnico. A guarda é o TC-MAN-18, que varre os VALORES do bundle (não os comentários, que citam os termos de propósito para registrar por que saíram).

**O item da lista tem DUAS linhas: título e data.** O escopo saiu dele por decisão do operador (2026-09-09) — ele é longo, levava o item a três linhas e repete o que o cabeçalho da conversa aberta já mostra. O `scopeLabel` continua no modelo, com dois leitores: esse cabeçalho e o filtro da busca, que segue casando por recorte.

**O título não quebra.** Ele nasce da primeira pergunta do usuário e pode ser longo; quebrando, era ele quem inchava o item. Cortado com reticências, toda conversa tem a mesma altura — e é a altura constante que faz uma lista ser varrida com o olho em vez de lida.

Duas armadilhas de flexbox que este item pagou, e que ficam registradas porque a segunda não é óbvia:

- **Margem horizontal em container de `width="100%"` soma por fora** e empurra o último filho para além da borda. Foi o que cortou o botão de ações à direita. Margem de filho consome espaço por dentro; margem de container, não.
- **Item de flex nasce com `min-width: auto`**, o que o proíbe de encolher abaixo do próprio conteúdo. Sem `minWidth="0"`, um título sem quebra empurra a linha inteira em vez de virar reticências — ou seja, a defesa contra o título longo só funciona com as duas propriedades juntas.

### 9.5 Fluxo inicial do usuário

Inalterado até o item da lista; a partir dele, o segundo alvo oferece Renomear e Excluir.

### 9.6 Regras de negócio e permissões

Renomear e excluir são do dono **ou** do `Admin`/`TenantAdmin` (P2); a UI oferece, o backend barra, e o erro do backend aparece verbatim. Excluir a conversa aberta devolve a tela ao estado de conversa nova.

**CONTINUAR, porém, é só do dono** — e no copiloto isso não precisa de tela nenhuma: a lista é escopada por dono (§3.8), então a conversa que o usuário abre é sempre dele. A assimetria entre manter e continuar existe no **serviço**, e só se torna visível no dia em que a porta de auditoria ganhar o app que a consome.

### 9.7 Arquivos e integração no shell

**Criar:** `webapp/view/fragments/ConversationActionsDialog.fragment.xml` e `RenameConversationDialog.fragment.xml`. **Modificar:** `webapp/service/Api.js`, `controller/Copilot.controller.js`, `view/Copilot.view.xml`, `webapp/css/style.css` (o composer, §3.9), os dois `i18n*.properties`, `tools/test-verbos-runtime.js`. **Sem mudança** em manifest, datasources, rotas, approuter, cdm/tile. **Rebuild do `dist/` é parte da entrega.**

### 9.9 Nota de fecho (2026-09-09)

**Validado em tela pelo operador em 2026-09-09, e é por isso que o par fecha.** Os cinco elos de comportamento na palavra dele: só as próprias conversas aparecem; renomear, excluir e conversar funcionam; a conversa fica presa ao escopo escolhido; **excluir um conector não deixa a conversa órfã** — o modo `ANULA` visto em tela, e não só em suíte; e cancelar depois de clicar em Excluir não apaga nada. Mais os quatro pontos de layout: composer, item da lista, ações ancoradas, linguagem e `?`.

**O comportamento estava certo no primeiro deploy; a aparência levou cinco rodadas.** Vale registrar porque é o dado útil para a próxima onda de tela: nenhuma das cinco podia ser fechada pelo agente, porque todas dependiam de olhar a tela. O composer sozinho teve quatro formas — duas com o botão fora do fluxo (o defeito voltava porque a correção era um NÚMERO, não uma construção), uma com o botão ao lado do campo, e a que ficou, com barra própria. A lição virou regra escrita na §3.9: **posicionamento de composer é decisão de layout, não valor de CSS.**

**Três classes de erro se repetiram, e as três foram fechadas por mecanismo, não por atenção.** (i) Molde copiado sem responder por que ele funciona na origem — o `HBox` do `ctx-rules` depende do `SimpleForm` em volta, e fora dele o campo nasceu minúsculo. (ii) Asserção lendo o próprio comentário que explica o que saiu do código — três ocorrências, fechada com `CODIGO_COPILOT`, a view sem comentário, ao lado de `XML_COPILOT` na bancada. (iii) Texto vindo do bundle em cache dentro de um formatter, que roda antes de a promessa do `onInit` resolver — a chave crua `charsLeft` chegou à tela do operador; fechada trazendo o padrão pelo binding do modelo de recurso.

**A PORTA §3.6 foi aberta e reprovou, com dado da biblioteca.** O botão de detalhe do `DetailAndActive` é `IconPool.getIconURI("edit")` — um lápis —, anuncia `LIST_ITEM_EDIT` ("Editar") e oferece um `Ctrl+E` inerte, enquanto o menu atrás dele renomeia **e exclui**. Nome acessível que mente sobre o destino é defeito, e `ObjectListItem` não deixa corrigi-lo. Entrou a saída registrada: `CustomListItem` com botão de overflow e `tooltip` próprio. A reversibilidade da aposta inicial se pagou — o custo de ter errado foi uma propriedade.

**A tela passou a falar a língua de quem a usa.** "Recorte", "turno" e "evidência" saíram de todo texto visível; a lista conta "1 mensagem"/"4 mensagens" em chaves separadas; o `?` caiu de sete frases para quatro e absorveu a ressalva de IA que vivia numa faixa fixa. Ficaram os substantivos do produto — achado, matriz, conector, grupo de fontes —, que têm tela própria e rótulo igual nos outros oito apps.

**53 mutações, todas mordendo o caso certo.** Quatro delas reproduzem literalmente defeitos que o operador viu em tela (botão sobre o texto, campo minúsculo à esquerda, ⋮ cortado, chave crua no contador) — e duas sobreviveram à primeira rodada, expondo asserções que mediam vácuo. **Achado que fica:** mutação que não aplica, ou que erra o alvo, dá o **mesmo sinal** de teste cego.

**O que sai desta onda em DT própria:** `DT-CTX-AI-ORFAS-PREEXISTENTES-01` (as 6 órfãs que o defeito `LIMPA` já tinha produzido — a causa está fechada na RESOLVIDA, o resíduo não) e `DT-CTX-SHELL-ROLAGEM-VERTICAL-01` (barra de rolagem da moldura, medida como **compartilhada pelos nove apps** e por isso fora daqui). A `DT-CTX-AI-CUSTO-SEM-DETECTOR-01` teve o gatilho disparado e a direção decidida com o operador: instrumentar o ponto da falha, sem depender de conversa.

**A correção mais importante desta onda não estava no PLAN original.** Ela veio de uma pergunta do operador depois do primeiro deploy: *"não havia sido decidido que o usuário não pode ler conversas de outros usuários?"* A medição separou as duas coisas — a decisão do **serviço** (auditor lê tudo) estava escrita e era deliberada; o comportamento da **tela** (a lista misturar as conversas dos colegas) nunca foi decidido por ninguém. Caiu como consequência de a tela pedir a coleção sem filtro.

O default foi invertido: leitura é do dono, sem exceção de papel, e auditar ganhou porta própria — especificada, não construída, porque publicá-la antes do app que a consome seria superfície sem consumidor. **Provado contra o serviço no ar:** o mesmo pedido, sob `AI.Read` e sob `TenantAdmin`, devolve as mesmas 5 conversas do usuário, num tenant que tem 13 e dois donos.

E isso desfez parte do trabalho do mesmo dia: o `mine`, o modo somente-leitura e a faixa de aviso foram construídos para tornar legível uma conversa alheia que, pela decisão correta, não deve chegar à tela. Foi tratamento de sintoma sobre uma premissa minha que nunca foi verificada. Saíram do copiloto, e o caso que ficou **proíbe** o retorno deles.

**As duas actions e os dois defeitos entregues.** `renameConversation` escreve `title` e nenhuma outra coluna — o invariante que protege a chave temporal do expurgo, provado por mutação. `deleteConversation` apaga a árvore em transação que reverte inteira, e o modo `ANULA` fez o produto cumprir o que o schema prometia desde a IA-F1c: **excluir um Sistema deixou de apagar as conversas daquele escopo.**

**O 403 relatado pelo operador tinha o servidor certo e a tela errada.** Diagnóstico fechado por medição: só existem dois emissores de `ai_conversation_forbidden`, nenhum caminho de leitura rejeita, e o backend no ar era byte a byte o fonte. Com a confirmação de que a mensagem vinha **no envio**, o emissor é a guarda do `chat` — correta por desenho. O defeito estava um degrau acima: a conversa alheia não devia estar na lista. A correção não duplicou a regra no cliente, e não poderia — o id que o navegador conhece e o `req.user.id` que o servidor compara têm origens diferentes, e um filtro montado na tela esconderia as conversas do **próprio** usuário no dia em que divergissem. O invariante mede a AUSÊNCIA de qualquer recorte de dono no pedido, porque regra com duas sedes diverge.

**O composer parou de disputar espaço com o texto.** O Enviar desceu para uma barra própria abaixo do campo, e o bloco ficou sem CSS — a sobreposição deixou de ser possível pela estrutura, e não por um número bem escolhido. Foram TRÊS formas reprovadas em tela antes desta (absoluto com deslocamento, absoluto com faixa reservada, e irmão do campo na mesma linha), e a barra ainda dá lugar declarado para as opções que vierem.

**18 mutações, todas mordendo o caso certo** (9 no backend, 9 no shell). Quatro achados foram de **guarda inerte**, e o mais sério é do autor: a recusa de título vazio validava o retorno de `tituloDe`, que **nunca** devolve vazio — a guarda existia e não disparava. O TC-MAN-2 a pegou na primeira execução por exercitar os quatro vazios em vez de um.

**Três achados de bancada** (dublê com assinatura trocada, `byId` sem o campo do diálogo, mutação que não aplicava por fim de linha) confirmam a Diretiva 10: a bancada precede a entrega, e o que ela não declara vira caso medindo vácuo. A lição do EOL virou **mecanismo** no script de mutação, não atenção.

### 9.8 Verificação do frontend

- [ ] Técnico: os greps do §7; `check-view-integrity` verde com os dois fragmentos; `check-ux` verde (nenhum `MessageBox.confirm` cru)
- [ ] Integração: `dist/` com o CONTEÚDO conferido (`renameConversation`, `deleteConversation`, os dois fragmentos presentes)
- [ ] Funcional: os dez elos do §5.2, com o elo da porta (§3.6) conferido em navegador antes de seguir; o elo 9 (`mine` das conversas antigas do operador) é o que decide se existe um segundo defeito, de identidade
