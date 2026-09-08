# PLAN — Copiloto: manutenção de conversas (renomear, excluir) e a integridade que ela obriga a consertar

**TL;DR:** Onda 2 de duas. Cada conversa da lista ganha um segundo alvo de clique com **Renomear** e **Excluir** — e com ele nascem as **duas primeiras actions de escrita de estado do `/ai`**, uma delas destrutiva e irreversível sobre uma árvore de três entidades sem cascade nem constraint de banco. A onda carrega junto a correção de um defeito **já em produção** que ela esbarraria em cheio: hoje excluir um Sistema, Conector ou Matriz **apaga** as conversas daquele escopo e deixa mensagens e traces pendurados, contra o que o schema e o comentário da própria linha prometem por escrito. Medição que fecha a pergunta óbvia: **o extrato de créditos não é tocado** — o metering grava em `ConsumptionCounters` no fecho de cada chamada, e `AiTraces` não participa nem do extrato nem do cache de explicação.
**Status:** Planejamento
**Dependências:** [PLAN_CTX_COPILOT_ESCOPO_E_NAVEGACAO](PLAN_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md) (**onda 1 — pré-requisito**: reescreve o `masterBar` que esta onda toca e instala no `montarChat` a extensão de bancada que esta onda estende) · [done/PLAN_CTX_IA_CONVERSA](done/PLAN_CTX_IA_CONVERSA.md) (IA-F1c — a guarda de dono, a ordem de expurgo) · [ADR-0038](../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) r.1 (escopo imutável) e r.7 (perda de acesso jamais apaga) · [ADR-0018](../architecture/adr/ADR-0018-auditoria-via-cap-audit-logging.md) (trilha de dado pessoal — lida e deliberadamente não acionada, P5)
**Escopo:** Service (`/ai` — duas actions) | Integridade referencial | App UI5 (shell) | Testes (dois repos) | Docs. **Sem schema change.** Entrega como frente única porque a action e o botão que a chama não se validam separados: uma exclusão sem tela é um `curl`, e um botão sem action é inerte.
**Arquivos afetados:**

- **Backend** (`mav-context-engine`): `srv/ai-service.cds` (as duas actions + o parágrafo de abertura), `srv/ai-service.js` (handlers + a função de apagar a árvore), `srv/lib/referential-integrity.js` (modo `ANULA` + as três arestas de `AiConversations`), `test/lib/test-ia-conversa.js` (ramo `DELETE` no motor do dublê + casos), `test/lib/test-referential-map.js`, `test/lib/support/csn.js` + `test/lib/test-model-coverage.js`, `docs/api/07_IA_Copiloto.md`, `docs/api/requests/ia.http`, `docs/api/openapi/ai-assist.v1.json` (regenerado)
- **Shell** (`mav-context-engine-shell`): `apps/ctx-copilot/webapp/service/Api.js` (dois verbos), `controller/Copilot.controller.js`, `view/Copilot.view.xml`, `view/fragments/ConversationActionsDialog.fragment.xml` e `RenameConversationDialog.fragment.xml` (**NOVOS**), `webapp/i18n/i18n*.properties`, `tools/test-verbos-runtime.js`, rebuild do `dist/` e do `.mtar`

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Cada conversa da lista ganha Renomear e Excluir**, num segundo alvo de clique do próprio item | Duas actions no `/ai`, um diálogo de ações, um diálogo de renomear, uma confirmação destrutiva, e a exclusão da árvore inteira em uma transação |
| P2 | **Quem renomeia e exclui é o DONO ou o TenantAdmin** *(diretriz do operador, 2026-09-07)* | O discriminador é `createdBy === req.user.id` **ou** `podeAuditar(req)`. É extensão deliberada da assimetria publicada (auditor lê tudo, continua só as próprias): resolve a conversa de quem saiu da empresa e o pedido de titular de dados — e, por não decorrer do princípio existente, exige erro tipado e caso de teste próprios |
| P3 | **Excluir apaga a árvore — mensagens E traces** *(diretriz do operador)* | É o que "apaga do banco todo o histórico" significa, e é a ordem que a retenção já usa. O que se perde é a **atribuição de custo daquela conversa** — perda declarada, não descoberta |
| P4 | **O defeito preexistente da aresta `LIMPA` é corrigido ANULANDO** *(diretriz do operador)* | As três arestas de `AiConversations` em `referential-integrity.js` passam a anular a FK: a conversa sobrevive ao cadastro com escopo nulo e a tela mostra "(recorte removido)" — o que `db/schema.cds`, o PLAN da IA-F1c (R5) e o comentário da própria linha prometem |
| P5 | **A exclusão não deixa registro de auditoria** *(diretriz do operador)* | Decisão consciente e escrita: é o padrão medido da casa — excluir `System`, `Source`, `Rule` ou `RuleMatrix` hoje é hard delete com guarda de integridade e zero registro. Anotar a camada de IA com `@PersonalData` e ligá-la ao Audit Log é frente própria (ADR-0018), maior que este botão |
| P6 | **As projeções continuam `@readonly`; a escrita nasce como ACTION** | Um `PATCH` em `AiConversations` abriria a linha inteira: `turns` (o token de concorrência otimista lido e escrito pelo handler de `chat`), `lastAt` (a chave temporal da retenção), `createdBy` (o discriminador de visibilidade) e o escopo declarado IMUTÁVEL (ADR-0038 r.1). Uma action com campos nomeados não encosta em nenhum deles |
| P7 | **O registro de consumo de créditos não é tocado — medido, não suposto** | O metering grava no fecho de cada chamada (`srv/lib/ai/metering.js`): linha rica em `AiConsumptionCounters` + espelho mensal `aiTokens` em `ConsumptionCounters`; o extrato lê o espelho (`srv/lib/credit.js:282`, peso `1/1000` do grupo AI em `credit-weights.js:39`). **`AiTraces` não participa.** O cache de explicação também não corre risco: o trace do `explainFinding` grava `finding_ID` e **não** `conversation_ID`. O que esta onda quebra é o **detector** de outra DT — registrado em `DT-CTX-AI-CUSTO-SEM-DETECTOR-01`, **fora deste escopo** |
| P8 | **Onda 1 entregue** | O `masterBar`, a busca, o diálogo de Desempenho e a extensão de bancada (`loadFragment` no alvo do `montarChat`) já existem. Esta onda **estende** a bancada com `confirm`, não a inaugura |
| P9 | **Diretriz do operador (2026-09-07): entre duas opções de desenho, vale a mais completa — a qualidade da solução manda sobre o custo da entrega** | Aplica-se diretamente ao segundo alvo de clique (§3.6): o critério de escolha entre `DetailAndActive` e `CustomListItem` não é "qual é mais barato", é **qual dá o ícone certo, o nome acessível certo e a semântica certa** |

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
- **O shell nunca põe botão dentro de item clicável.** Onde há botão no item, o item é inerte (`ctx-onboarding`, `Wizard.view.xml:424-450`); onde o item é ativo, ele não contém controle interativo — cinco casos concordantes. `ObjectListItem` **não aceita filhos** (agregações fechadas e tipadas). E `sap.m.ActionSheet`/`sap.m.Menu` têm **zero** ocorrência no repositório inteiro. Medido: `ObjectListItem` só é usado **neste arquivo** em todo o shell (4 ocorrências, todas na lista de conversas) — não há argumento de consistência para preservá-lo.

### 1.2 Problema

(a) Um título derivado da primeira pergunta é o único rótulo possível, e uma conversa aberta por engano fica para sempre — o usuário não tem como corrigir nem como apagar. (b) A exclusão de conversa que o produto **já faz** hoje, por tabela, está errada nos dois sentidos: apaga o que prometeu preservar, e deixa órfão o que deveria ter apagado junto. (c) E as guardas que existiriam para pegar isso não alcançam a conversa: uma tem lista fechada de pais, a outra só varre o `MainService`.

### 1.3 Objetivo (verificável)

No DEV (standalone e Work Zone):

1. **Renomear:** o segundo alvo do item abre as ações; Renomear abre um diálogo com o título atual; salvar muda o título na lista **e nada mais** — `turns`, `lastAt`, escopo e transcrição intactos (SQL bruto: `LASTAT` idêntico ao de antes).
2. **Excluir:** a confirmação nomeia a conversa; confirmar remove a linha da lista e, no banco, **zero** `AiMessages`, **zero** `AiTraces` e **zero** `AiConversations` com aquele id (SQL bruto). Excluir a conversa aberta devolve a tela ao estado de conversa nova.
3. **Autorização:** o TenantAdmin renomeia e exclui conversa alheia; um usuário comum recebe `ai_conversation_forbidden` e nada muda no banco.
4. **O defeito corrigido:** excluir um Sistema que tem conversa naquele escopo deixa a conversa **legível**, com o escopo nulo e "(recorte removido)" na tela — e as mensagens e traces dela continuam de pé.
5. **Nenhuma órfã no tenant:** `SELECT COUNT(*) FROM AIMESSAGES m WHERE NOT EXISTS (SELECT 1 FROM AICONVERSATIONS c WHERE c.ID = m.CONVERSATION_ID)` → **0**.
6. **O extrato não muda:** `getCreditStatement` antes e depois de excluir uma conversa devolve o mesmo `aiTokens`.
7. `npm test` (backend) e `npm run lint` (shell) verdes sem regressão; `npm run lint:docs` verde com o OpenAPI regenerado.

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

### 3.6 O segundo alvo de clique — o critério é qualidade, não custo (P9)

O pedido cria dois alvos concêntricos num item que já é clicável. Duas opções, e o operador já deu o critério de desempate:

| | `type="DetailAndActive"` + `detailPress` | `CustomListItem` + `Button` próprio |
|---|---|---|
| separação dos alvos | **do framework**, por evento distinto (contratual) | do `sap.m` por marcação de evento (implícita, não ancorável em fonte) |
| ícone do segundo alvo | **da biblioteca** — não configurável | **nosso** (`overflow`), com a semântica certa |
| nome acessível | **da biblioteca** — `tooltip` no item não alcança o botão interno | **nosso**, por `tooltip` |
| custo | uma propriedade | reconstruir `title`, `number` e os dois `ObjectAttribute` em markup + CSS |
| consistência | preserva `ObjectListItem` — que, medido, **só é usado neste arquivo** em todo o shell | rompe o padrão de "item ativo não hospeda controle" (5 precedentes) |

**Decisão:** verificar `DetailAndActive` em tela como **porta** — é uma propriedade, custa minutos —, e escolher pelo P9: se o glifo do botão de detalhe não comunicar "ações" ou o nome acessível vier ilegível da biblioteca, ir de `CustomListItem` e pagar a reconstrução. O argumento de consistência é fraco dos dois lados: `ObjectListItem` não aparece em nenhum outro app.

**As ações:** dois botões diretos num `Dialog` pequeno, e **não** um `ActionSheet` — `ActionSheet` e `Menu` têm zero ocorrência no repositório, o que os tornaria superfície inédita a exigir dublê de bancada próprio; dois botões reusam o molde de diálogo que a onda 1 já instalou. O diálogo nomeia a conversa no título.

**Efeito na tela ao excluir:** o FCL desta view não navega (`layout` literal, sem binding, sem rota de coluna) — não há decisão de layout a tomar. A decisão é de estado: excluído o id que está aberto, a tela chama `onNewConversation()` antes de recarregar a lista; excluído outro, só recarrega.

### 3.7 As guardas que a onda obriga a estender

Com `deleteConversation`, `AiConversations` passa a ser um pai que o produto apaga. `PAIS_GRAVAVEIS` deixa de significar "pais graváveis pela API" e passa a significar **"todo pai que o produto apaga"** — `AiConversations` entra na lista, `AiMessages`/`AiTraces` entram no mapa com o modo que a exclusão usa, e o comentário da constante é reescrito junto (senão a próxima pessoa a devolve para fora por coerência com o nome antigo). E `test-model-coverage` passa a varrer também o `AiAssistService` — o parâmetro já existe nos helpers, são dois call sites.

### 3.8 Diagrama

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

`montarChat` ganha `confirm` no alvo (registrando a pergunta e devolvendo a resposta que o caso ditar) e o dublê de `sap/m/MessageBox` se o controller passar a declará-lo. O `loadFragment` já veio da onda 1.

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

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | `DetailAndActive` não se comportar como esperado (hipótese não ancorável em fonte) | o segundo alvo não existe ou rouba o clique de abrir | verificação em navegador como **porta** antes de seguir; a escolha é pelo P9 (qualidade), com `CustomListItem` como caminho legítimo e não como consolo |
| R2 | Exclusão parcial em produção | órfã permanente que envenena a UNIQUE global de `clientTurnId` e cobra duas gerações para devolver 500 | uma `cds.tx` que reverte inteira + `affectedRows` por passo + TC-MAN-4 + o elo 3 da cadeia |
| R3 | Rename tocar `lastAt` | retenção esticada em silêncio, lista reordenada, suíte verde | invariante em forma positiva (§3.2) + TC-MAN-1 medindo `lastAt` + mutação |
| R4 | TenantAdmin com poder de excluir conversa alheia (P2) sem registro (P5) | exclusão irreversível e não rastreável por quem não é o dono | é decisão declarada do operador; a confirmação nomeia a conversa, e a DT de trilha (ADR-0018) fica registrada com gatilho |
| R5 | `ANULA` alterar o comportamento de exclusão de cadastro que alguém já dependia | conversa que "sumia junto" passa a ficar | é a correção pedida: o schema, o PLAN R5 e o comentário do código já prometiam esse comportamento; TC-MAN-6 o trava |
| R6 | Bancada recusar a entrega antes de medi-la (dependência AMD nova; `DELETE` no motor) | casos reprovam por bancada, escondendo falha de comportamento | §4.1 e §4.4 são as **primeiras** tarefas de cada bloco |
| R7 | Editar `webapp/` e não rebuildar o `dist/` | tela velha, ou metade nova | `check-dist` + conferência de CONTEÚDO no `dist` |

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

## 8. Ordem de execução

| Etapa | Tarefa | Repo |
|---|---|---|
| 1 | Bancada do backend: ramo `DELETE` no motor do dublê | backend |
| 2 | Actions, handlers, a função de apagar a árvore, `ANULA`, as duas guardas | backend |
| 3 | TC-MAN-1..8 e TC-MAN-12, com as 6 mutações | backend |
| 4 | Bancada do shell: `confirm` no alvo do `montarChat` | shell |
| 5 | **Porta**: verificar o segundo alvo em navegador e decidir pelo P9 | shell |
| 6 | Porta de dados, diálogos, i18n | shell |
| 7 | TC-MAN-9/10/11 + a guarda de handlers do XML do `ctx-copilot` | shell |
| 8 | Docs, `ia.http`, OpenAPI regenerado | backend |
| 9 | Rebuild com conferência de CONTEÚDO; suítes e lints dos dois repos | — |
| 10 | Deploy dos 2 MTAs + cadeia de 7 elos; registries e arquivamento | — |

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

Manutenção de conversas na coluna da lista. **Fora de escopo:** trilha de auditoria da camada de IA (P5 — frente própria, ADR-0018); `ActionSheet`/`Menu` como controle (§3.6); qualquer alteração no recorte, na busca ou no Desempenho (onda 1).

### 9.3 Integração com backend

Duas actions novas, POST com CSRF no molde do `chat`, erro tipado verbatim. Nenhuma leitura nova: a lista já vem por `pageAi`.

### 9.4 UX

Diagrama no §3.8. Confirmação destrutiva por `this.confirm()` do core, com o rótulo do botão sendo o verbo real ("Excluir", não "OK") e a mensagem **nomeando a conversa** e dizendo que é irreversível — e que o consumo já cobrado permanece no extrato (é o que o usuário não adivinha). Diálogo de rename que permanece aberto na recusa. Botões-ícone com tooltip. Sucesso com toast.

### 9.5 Fluxo inicial do usuário

Inalterado até o item da lista; a partir dele, o segundo alvo oferece Renomear e Excluir.

### 9.6 Regras de negócio e permissões

Renomear e excluir são do dono **ou** do `Admin`/`TenantAdmin` (P2); a UI oferece, o backend barra, e o erro do backend aparece verbatim. Excluir a conversa aberta devolve a tela ao estado de conversa nova.

### 9.7 Arquivos e integração no shell

**Criar:** `webapp/view/fragments/ConversationActionsDialog.fragment.xml` e `RenameConversationDialog.fragment.xml`. **Modificar:** `webapp/service/Api.js`, `controller/Copilot.controller.js`, `view/Copilot.view.xml`, os dois `i18n*.properties`, `tools/test-verbos-runtime.js`. **Sem mudança** em manifest, datasources, rotas, approuter, cdm/tile. **Rebuild do `dist/` é parte da entrega.**

### 9.8 Verificação do frontend

- [ ] Técnico: os greps do §7; `check-view-integrity` verde com os dois fragmentos; `check-ux` verde (nenhum `MessageBox.confirm` cru)
- [ ] Integração: `dist/` com o CONTEÚDO conferido (`renameConversation`, `deleteConversation`, os dois fragmentos presentes)
- [ ] Funcional: os sete elos do §5.2, com o elo da porta (§3.6) conferido em navegador antes de seguir
