# PLAN — Copiloto: recorte em dois eixos, Desempenho em diálogo e navegação da lista

**TL;DR:** Onda 1 de duas sobre a superfície conversacional, ditada pelo operador em 2026-09-07 depois da validação em tela do refino anterior. Quatro frentes, todas de tela. (A) **O recorte tem DOIS eixos** — Sistema e Conector; o Sistema é um agrupamento de conectores, e a Matriz deixa de ser eixo declarável. (B) **Desempenho vira diálogo**, aberto das ações do título da conversa. (C) **A coluna de conversas ganha `+` e busca** sobre a página carregada. (D) **"Iniciar conversa com este escopo" sai** — o `+` é a única entrada. A avaliação pedida junto ("é preciso mexer no backend?") tem resposta medida no §3.1: **o servidor não muda uma linha** — `matrix` continua no contrato porque conversas já gravadas com matriz são registro imutável e precisam continuar sendo LIMITADAS por ela (ADR-0038 r.1/r.6); tirar o eixo do servidor alargaria o teto delas em silêncio.
**Status:** Executado *(aprovado pelo operador em 2026-09-07; implementado, revisado e deployado no DEV em 2026-09-07)*
**Dependências:** [PLAN_CTX_COPILOT_REFINO](PLAN_CTX_COPILOT_REFINO.md) (executado — mesma superfície: cascata com sentinela `ScopeFilter.TODOS`, `pageAi`, cards de sugestão, `headerPinned`) · [done/PLAN_CTX_IA_CONVERSA](PLAN_CTX_IA_CONVERSA.md) (IA-F1c — o contrato `chat`/`ScopeInput`) · [ADR-0038](../../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) r.1 e r.6
**Sucessor:** [PLAN_CTX_COPILOT_MANUTENCAO_CONVERSAS](../PLAN_CTX_COPILOT_MANUTENCAO_CONVERSAS.md) — a onda 2, que traz Renomear e Excluir por conversa. Ela **depende desta**: reusa a extensão de bancada da §4.6 e o `masterBar` que esta onda reescreve.
**Escopo:** App UI5 (shell) | Testes (shell) | Docs (uma frase no contrato de API). **Sem schema change. Sem mudança de código no backend.** Dentro do alvo de 300–700 L; entrega como frente única porque as quatro reescrevem as MESMAS três regiões da tela (header de escopo, título da conversa, barra da coluna) e se validam no mesmo clique.
**Arquivos afetados:**

- **Shell** (`mav-context-engine-shell`): `apps/ctx-copilot/webapp/service/scope-filter.js`, `controller/Copilot.controller.js`, `view/Copilot.view.xml`, `view/fragments/StatsDialog.fragment.xml` (**NOVO**), `webapp/i18n/i18n*.properties`, `tools/test-scope-filter.js`, `tools/test-verbos-runtime.js`, rebuild do `dist/` e do `.mtar`
- **Backend** (`mav-context-engine`): `docs/api/07_IA_Copiloto.md` (uma frase na linha do `scope`) — nenhum arquivo de `srv/`, `db/` ou `test/`

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **O recorte tem dois eixos — Sistema e Conector.** O Sistema é um agrupamento de conectores; a Matriz não é eixo declarável na tela | O seletor de matriz sai da view, do modelo, da cascata e da tradução tela↔servidor. A cascata vira UM elo (Sistema → Conector por `Sources.system_ID`). Matriz permanece como **dimensão de análise** (chips "Análise aplicada") e como **coleção do inventário** |
| P2 | **Sistema não ganha lógica própria** — "cuidado para não criar lógica desnecessária" | §3.2 lista o que NÃO se faz. O servidor já resolve o sistema por `source.system_ID` (um join); a tela só filtra a lista |
| P3 | **Desempenho é diálogo aberto da conversa**, não painel na coluna de lista | Fragmento com o MESMO conteúdo; leitura lazy ao abrir; acompanha o turno enquanto aberto |
| P4 | **"Iniciar conversa com este escopo" sai.** O `+` da coluna é a única entrada para conversa nova | O botão sai das ações do título; `btnNewWithScope` sai dos bundles; `onNewConversation` mantém o comportamento |
| P5 | **A coluna de conversas ganha `+` e busca** sobre a página carregada (`pageAi`, 50 linhas) | Busca client-side derivada no modelo; custo zero de rede; o truncamento já é declarado na tela. Busca no servidor fica fora — sem pedido e sem consumidor |
| P6 | **O backend não muda** (resultado da avaliação do §3.1) | `ScopeInput.matrix`, `AiConversations.matrix`, `ESCOPO_POR_VISTA.*.matrix` e os ramos de matriz do `inventario()` permanecem. Conversa gravada com matriz continua limitada por ela |
| P7 | **Tudo o que o refino anterior entregou permanece** | Sentinela `ScopeFilter.TODOS`, `pageAi`, cards de sugestão, `headerPinned`, FCL com `ctxFclFill` |
| P8 | **A manutenção de conversas (Renomear/Excluir) é a ONDA 2** | Decisão do operador em 2026-09-07 de dividir. Esta onda **prepara** o terreno: a extensão de bancada da §4.6 e o `masterBar` reescrito são pré-requisitos dela |

---

## 1. Contexto

### 1.1 Estado atual

- **Três seletores de recorte** no `f:DynamicPageHeader` (`Copilot.view.xml:253-305`), em cascata de dois elos (`service/scope-filter.js`); três leituras do `/main` no `onInit` (`_loadScopeLists`, `Copilot.controller.js:418-473`); a tradução tela↔servidor (`paraServidor`/`paraTela`) fala três eixos.
- **O Sistema já é "um agrupamento de conectores" nos dois lados:** no schema ele só existe como `Sources.system_ID`; no executor, o eixo `system` é o caminho `event.source.system_ID` / `source.system_ID` (`context-builder-scoped.js:198-233`) — um join pela fonte, nunca um filtro de primeira classe.
- **Desempenho é um `Panel` expansível na coluna de conversas** (`Copilot.view.xml:98-155`), colapsado por default, lido só ao abrir (`onStatsExpand`, `:1272-1282`), recalculado depois do turno quando aberto, zerado ao trocar de conversa.
- **"Iniciar conversa" vive nas ações do título** (`:197-203`) com rótulo dinâmico (`btnNewConversation` / `btnNewWithScope`).
- **A barra da coluna** (`masterBar`, `:48-58`) tem título, espaçador e Atualizar. Não há busca; a lista é página única de até 50 conversas (`CONVERSATIONS_TOP`), com faixa de truncamento.
- **A bancada do shell recusa dependência AMD nova.** `instanciar()` (`tools/test-verbos-runtime.js:206-213`) mapeia cada `deps` do `sap.ui.define` contra os dublês e **lança** na ausência; o `alvo` do `montarChat` (`:2625-2643`) é um Proxy estrito que lança em membro não declarado. Hoje o controller declara seis dependências e o alvo não expõe `loadFragment` — os **23** casos que passam por `montarChat` reprovariam juntos, na construção, assim que o diálogo do Desempenho exigir `sap/ui/core/Fragment`.
- **Textos que nomeiam a matriz como eixo de recorte:** `appDescription`, `scopeMatrix`, `msgScopeFrozen`, `msgScopeNoMatch`, `help.scope.text`. Já `suggestion.inventory*` e `analysisDim.matrix` nomeiam a matriz como **coleção do inventário** e **dimensão de análise** — papéis que continuam.

### 1.2 Problema

(a) Um eixo de recorte que o operador não quer oferecer continua na tela, com a cascata de dois elos, a terceira leitura do `/main` e um vocabulário de três eixos nos textos. (b) O painel de Desempenho ocupa a coluna de navegação — que é lugar de navegar, não de medir — e é empurrado pela lista. (c) "Iniciar conversa com este escopo" promete uma distinção que não existe: o efeito é o mesmo de "nova conversa" mantendo o recorte herdado. (d) A coluna de conversas não tem entrada explícita para conversa nova nem busca — quem tem 50 conversas carregadas rola a lista. (e) E a pergunta "isso exige mexer no backend?" precisa de resposta medida, não de opinião: o eixo matriz está gravado em conversas que existem.

### 1.3 Objetivo (verificável)

No DEV (standalone e Work Zone):

1. O header mostra **dois** seletores; escolher um Sistema filtra os Conectores; trocar de Sistema devolve o Conector inválido a "Todos". Não há seletor de Matriz.
2. A primeira pergunta cria a conversa com `matrix_ID` **NULL** (SQL bruto), e o `POST /ai/chat` carrega `scope` **sem** a chave `matrix`.
3. Conversa antiga gravada com matriz: o rótulo mostra o nome da matriz; os dois seletores mostram Sistema e Conector congelados; o `+` a partir dela herda Sistema e Conector, e nada de matriz.
4. A coluna tem `+` e busca; digitar filtra a lista carregada por título e por recorte, sem requisição; sem resultado, a lista diz que nada casou **entre as mais recentes**.
5. O botão de Desempenho nas ações do título abre o diálogo com os seis números da conversa aberta (uma leitura de `conversationStats`); enviar um turno com o diálogo aberto recalcula. Não há painel na coluna.
6. Não existe "Iniciar conversa com este escopo" em view, controller ou bundles.
7. `npm run lint` do shell verde (inclui `check-view-integrity`, `check-ux`, `check-i18n`, `test-scope-filter`, `test-verbos-runtime`); `npm run lint:docs` do backend verde.

---

## 2. Modelo de dados

**Sem schema change. Sem mudança de código no backend.** O modelo do escopo permanece com três associações anuláveis em `AiConversations` — e é isso que sustenta o §3.1.

| Recurso | Estado | Localização verificável |
|---|---|---|
| `ScopeInput { system, source, matrix }` | **Existente — inalterado** | `srv/ai-service.cds:115-119` |
| `AiConversations.system/source/matrix` | **Existentes — inalterados** | `db/schema.cds:1047-1053` |
| Releitura do teto das FKs na conversa existente | **Existente — inalterado** | `srv/ai-service.js:806` |
| `escopoNormalizado` pula eixo ausente/vazio | **Existente — inalterado** | `srv/ai-service.js:242-249` (`if (v) out[k] = String(v)`) |
| Projeção `AiConversations` com `matrixId`/`matrixName` | **Existente** — de onde sai o rótulo da conversa antiga | `srv/ai-service.cds:193-201` |
| `scope-filter.js` (cascata pura, UMD) | **Existente — reescrito para um elo** | `apps/ctx-copilot/webapp/service/scope-filter.js` |
| `StatsDialog.fragment.xml` | **NOVO (criado neste PLAN)** | `apps/ctx-copilot/webapp/view/fragments/` (pasta já existe, vazia) |
| `loadFragment` do core (cache + `addDependent`) | **Existente (molde)** | `apps/shared/base-controller-core.js:546-561` |
| `SearchField` + filtro client-side | **Existente (molde)** | `ctx-matrices`: `MatrixList.view.xml:40-45`, `MatrixList.controller.js:80-99` |

---

## 3. Arquitetura — decisões

### 3.1 O eixo matriz sai da TELA e permanece no SERVIDOR — e isso é correção, não economia

O ADR-0038 r.1 fixa o escopo como declarado na criação e **imutável**; o r.6, como **TETO**. Conversas gravadas com matriz existem, e ao continuá-las o servidor relê o teto das três FKs (`srv/ai-service.js:806`) e ANDa `matrix_ID` em toda consulta. Tirar o eixo do executor faria essas conversas responderem sobre **todas** as matrizes enquanto o registro delas diz "Matriz LGPD" — o teto alargado em silêncio. O ramo de matriz não é código morto: é o caminho de leitura de um registro imutável.

O app simplesmente deixa de mandar a chave: `escopoNormalizado` não põe no objeto o eixo ausente, que é o mesmo efeito que "Todos" já produz.

**Alternativas rejeitadas:** remover `matrix` do contrato e do executor (alarga o teto das conversas gravadas, exige migration por container HDI e quebra a API por um ganho que a tela entrega sozinha); manter o contrato e **recusar** `matrix` na criação (lógica nova para negar o que ninguém mais envia).

### 3.2 Sistema é agrupamento de conectores — o que NÃO se faz (P2)

Lista fechada, porque cada item é uma tentação natural ao tirar o terceiro eixo:

1. **Não expandir o sistema em conectores no cliente** (mandar N `source` em vez de um `system`): o servidor já faz o join, e a conversa gravada com `system_ID` é o registro correto do que o usuário escolheu.
2. **Não preencher o sistema a partir do conector escolhido**: mudaria o recorte gravado sem o usuário ter pedido.
3. **Não validar pertencimento no cliente**: a cascata só oferece conectores do sistema escolhido, e quem barra é o servidor (`ai_scope_not_found`).
4. **Não esconder nem pré-selecionar o Sistema quando há um só**: "Todos" é escolha legítima, e a lista de um item é a verdade do cadastro.

### 3.3 Conversa antiga gravada com matriz — o rótulo diz, os seletores mostram dois eixos, nada é herdado

`_escopoTexto` (`Copilot.controller.js:1341-1353`) continua montando o rótulo com as TRÊS partes da projeção (com "(recorte removido)" para id sem nome): o rótulo é o registro da conversa e não pode omitir o que ela analisou. `paraTela` traduz **dois** eixos para os seletores congelados; a matriz aparece só no rótulo. `onNewConversation` herda `/scope`, que passa a ter dois eixos — então a matriz da conversa antiga **não** migra para a nova por construção, sem `if` nenhum.

### 3.4 Desempenho como diálogo — mesmo conteúdo, morada nova, mesma disciplina de leitura

Fragmento `view/fragments/StatsDialog.fragment.xml`: `sap.m.Dialog` com `customHeader` em `OverflowToolbar` (título + o botão de ajuda `help.performance` que já existe), o `VBox statsBox` **movido verbatim** do `Panel` (mesmos ids, mesmos bindings) e `endButton` "Fechar". Gatilho: botão-ícone nas ações do `DynamicPageTitle`, habilitado por `{= ${ui>/canUseAi} && !!${ui>/chat/conversationId} }` — sem conversa aberta não há o que medir, e um botão desabilitado é mais honesto que um diálogo que abre para dizer "abra uma conversa". Carga uma vez por view pelo `loadFragment` do core. A flag `statsExpanded` passa a chamar-se **`statsOpen`**; `_afterTurn` continua recalculando enquanto aberta, `onSelectConversation` continua zerando.

### 3.5 A coluna de conversas — `+` e busca

- **`masterBar`** (`OverflowToolbar`, norma §17): Título · espaçador · `SearchField` (largura fixa; `placeholder` é permitido só aqui, `check-ux` R2) · `+` (ícone `add`, tooltip, `onNewConversation`) · Atualizar.
- **Busca client-side derivada no modelo**, o mesmo desenho da cascata: `/conversations/rows` é a página carregada, `/conversations/query` o texto, `/conversations/visible` a derivação; a `List` liga-se a `visible`. Casamento *contains* case-insensitive em `title` e `scopeLabel`. Derivar no modelo — e não com `Filter` no binding — é o que torna a busca provável pelo mesmo harness que prova a cascata.
- **Estado vazio com busca — o padrão é da view, o parametrizado é do controller.** A view resolve o texto padrão por i18n, com o calculado como sobreposição: `noDataText="{= ${ui>/conversations/noDataText} || ${i18n>conversationsEmpty} }"`. O controller grava o texto **só** no caso que leva parâmetro (busca sem resultado, `conversationsNoMatch` com o termo) e `""` fora dele — nunca dentro do construtor de estado inicial, que roda antes de o bundle chegar e devolveria a chave crua (norma `qualidade-ui.md §21`, nascida desta entrega). A faixa de truncamento passa a dizer que **a lista e a busca** cobrem as mais recentes — é o limite honesto de P5.

### 3.6 Diagrama

```
┌ Conversas ──────────────────────────┬ Conversa ───────────────────────────────────────────┐
│ [🔍 buscar…]  [+]  [↻]              │ Conversa                          [📊] [?]          │
│ ─────────────────────────────────── │ (recolhido: "Sistema · Conector · Matriz antiga")  │
│ • Conversa 3   "IAS Produção"       │ ├ Escopo (header PINADO) ───────────────────────── │
│ • Conversa 2   "Todo o ambiente"    │ │  Sistema        Conector                          │
│ • Conversa 1   "IAS · ERP_MAIL ·    │ │  [Todos    ▾]   [Todos    ▾]                      │
│                 Matriz LGPD"        │ ├ transcrição (bolhas, chips) — inalterada          │
│ (faixa: lista E busca cobrem as     │ │ campo de pergunta [Enviar dentro]                 │
│  mais recentes)                     │ │ ▸ sugestões em trilho — inalteradas               │
└─────────────────────────────────────┴─────────────────────────────────────────────────────┘
          [📊] → Dialog "Desempenho": Turnos · Tokens · Custo · Latência · Recusas · Cortadas
```

---

## 4. Implementação

### 4.1 `scope-filter.js`

Cascata de **um** elo: `filtrarFontes` e `manterSelecao` permanecem (contrato provado por TC-CPR-3/5); `filtrarMatrizes` **sai** do módulo e da exportação; `paraServidor`/`paraTela` devolvem `{ system, source }`. Cabeçalho reescrito para o desenho atual, sem trilha do que saiu.

### 4.2 Controller

Estado inicial com dois eixos e sem `matricesAll`/`matrices`; `statsOpen` no lugar de `statsExpanded`. `_loadScopeLists` com **duas** leituras — **`connectorType` permanece no `$select` de `Sources`**, porque `_rotuloDaFonte` (`:616-624`) o usa para rotular a fonte PUSH; o que fica sem consumidor é o campo `connectorType` da linha MAPEADA. `_derivarCascata` com um elo. `onSelectConversation` com `paraTela({ system, source })`. Conversas: `_filtrarConversas` puro, `_derivarConversas`, `onSearchConversations`. Desempenho: `onOpenStats`/`onCloseStats`/`onStatsClosed`; `onStatsExpand` sai. Inalterados: `onScopeChange`, `onNewConversation`, `onSend`, `_escopoTexto`, `_comRecorteRemovido`, `_loadConversations` (que **mantém** `matrixId`/`matrixName` — é o rótulo).

### 4.3 View

Header: o `VBox scopeMatrixBox` sai. Ações do título: `btnNewConversation` sai, `btnStats` entra. `masterBar`: `SearchField` + `+`. `conversationsList`: `items` em `visible`, `noDataText` calculado. O `Panel statsPanel` sai da coluna.

### 4.4 Fragmento

`Dialog id="dlgStats"` · `customHeader` (`OverflowToolbar` com título, espaçador e `btnHelpStats` + `CustomData help=performance`) · `content` = `statsBox` verbatim · `endButton` `btnClose` · `afterClose=".onStatsClosed"` · `contentWidth="22rem"`.

### 4.5 i18n

Removidas: `scopeMatrix`, `btnNewWithScope`. Reescritas: `appDescription`, `msgScopeFrozen`, `msgScopeNoMatch`, `help.scope.text`, `conversationsEmpty`, `conversationsTruncated`, `btnNewConversation`, `statsEmpty`. Novas: `btnStats`, `phSearchConversations`, `conversationsNoMatch`. **Intocadas de propósito:** `analysisDim.matrix`, `suggestion.inventory*`, `scopeRemoved`.

### 4.6 A bancada, ANTES do que depende dela

`montarChat` ganha `loadFragment` no alvo — o controller carrega diálogo pelo `loadFragment` do core, que já importa o `Fragment`, então **não há dependência AMD nova** nem dublê para ela. **É a primeira tarefa do bloco**, não a última: um membro que o handler toca e o Proxy estrito não declara derruba os casos que passam por `montarChat` na construção, com uma mensagem que fala do teste e não da entrega. É também pré-requisito da onda 2, que acrescenta `confirm` ao mesmo alvo.

A bancada tem um ponto cego por construção, e ele é **inventariado**: `montarChat` injeta `_oBundle` pronto, mas em produção o bundle chega numa promessa depois do `onInit`. Todo caminho que roda antes dele — o construtor de estado inicial, em especial — ganha um caso que constrói o objeto **sem** o bundle e afirma que nenhum valor derivado chega a propriedade ligada (TC-CEN-11). É a classe D4 do catálogo de revisão (`testing.md §4.5`).

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Request/Ação | Esperado |
|---|---|---|---|---|
| TC-CEN-1 | o módulo fala dois eixos | `scope-filter.js` real em node | `paraServidor`/`paraTela` | `filtrarMatrizes` ausente; saída sem a chave `matrix` (`"matrix" in obj === false`), inclusive quando o modelo a injeta |
| TC-CEN-2 | cascata de um elo | cadastro de TC-CPR-3 | trocar de sistema | conector válido sobrevive, inválido volta à key de "Todos" |
| TC-CEN-3 | a tela carrega só o que oferece | runtime-test | `onInit` | 2 leituras de cadastro; nenhuma URL com `RuleMatrices`; modelo sem `/matricesAll`; view sem `selMatrix` e com 2 seletores amarrados a `!scopeFrozen` |
| TC-CEN-4 | a conversa nasce sem matriz | `scope: {system, source}` | `onSend` | corpo do `chat` sem a chave `matrix` |
| TC-CEN-5 | conversa antiga com matriz | linha com `matrixId`/`matrixName` | abrir → `+` | rótulo com o nome da matriz; `/scope` com dois eixos; após `+`, nada de matriz |
| TC-CEN-6 | Desempenho em diálogo | dublê de fragmento | abrir, turno, falha | fechado por default e sem leitura; abrir carrega UMA vez e lê da conversa aberta; sem conversa não chama; aberto recalcula no turno; falha volta a vazio; view sem `Panel` |
| TC-CEN-7 | `+` é a única entrada | runtime-test | leitura da view + clique | `+` dentro de `masterBar` e ausente do título; `btnNewWithScope` ausente dos 4 arquivos; clique descongela mantendo o recorte |
| TC-CEN-8 | busca sobre a página carregada | 3 conversas distintas | `onSearchConversations` | filtra por título e por rótulo; vazio devolve tudo; zero requisição; `noDataText` nomeia a query; a query sobrevive a um `_loadConversations` |
| TC-CEN-9 | vocabulário de dois eixos | bundles pt/en | `check-i18n` + grep | chaves removidas/novas nos dois; nenhuma chave de escopo menciona matriz; `analysisDim.matrix` e `suggestion.inventory*` intactas |
| TC-CEN-10 | views parseáveis | `check-view-integrity` | — | verde com o fragmento novo |
| TC-CEN-11 | o estado inicial não carrega chave crua | ambiente **sem** `_oBundle`; conjunto de chaves lido de `i18n.properties` | `_emptyState()` percorrido em profundidade | nenhuma string do estado é chave do bundle; a view leva o fallback `\|\| ${i18n>conversationsEmpty}` no `noDataText`. Mutação: `_t("conversationsEmpty")` no estado reprova |

### 5.2 Cadeia de observação

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Dois seletores | header com Sistema e Conector; aba Rede com `Systems` e `Sources` e **nenhum** `RuleMatrices` | terceira leitura → `_loadScopeLists` não reescrito |
| 2 | Cascata de um elo | escolher Sistema filtra Conectores; trocar devolve o filho inválido a "Todos" | filho em branco → `manterSelecao` fora do eixo |
| 3 | Conversa nova sem matriz | **SQL bruto**: `SELECT SYSTEM_ID, SOURCE_ID, MATRIX_ID FROM <container>_AICONVERSATIONS ORDER BY CREATEDAT DESC LIMIT 1` → `MATRIX_ID` NULL | chave presente → `paraServidor` ainda fala três eixos |
| 4 | Conversa antiga continua limitada | numa conversa com matriz, perguntar "quais matrizes existem?" → só a do recorte; trace com `plan.scope.matrix` | outras matrizes → o backend mudou (não devia) |
| 5 | `+` e busca | `+` abre nova mantendo o recorte; digitar filtra com a aba Rede quieta | requisição na busca → filtro foi para o servidor |
| 6 | Desempenho | botão desabilitado sem conversa; com conversa, UM `conversationStats`; turno com o diálogo aberto → segunda leitura | nenhuma leitura → `statsOpen` não é lido em `_afterTurn` |
| 7 | Ausências | nenhum "Iniciar conversa com este escopo"; nenhum painel na coluna; nenhum seletor de Matriz | presença → rebuild do `dist/` não aconteceu (R3) |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Bancada recusar a entrega antes de medi-la (dependência AMD nova / Proxy estrito) | 23 casos reprovam juntos, com mensagem que fala do teste | §4.6 é a **primeira** tarefa do bloco, não a última |
| R2 | Conversa antiga com matriz parecer "diferente" (rótulo com três partes, seletores com dois) | estranhamento pontual | aceito — é a verdade do registro (§3.3); o rótulo é a fonte, os seletores são a tela de hoje |
| R3 | Editar `webapp/` e não rebuildar o `dist/` — ou rebuildar no MEIO | tela velha ou, pior, metade nova | `check-dist` + conferência de CONTEÚDO no `dist` (pitfalls §4.14b) |
| R4 | Sessão paralela editando o mesmo shell (duas vezes em 2026-09-06/07) | trabalho perdido em silêncio | medir com `grep` antes e depois de cada etapa; `check-view-integrity` pega o merge que junta dois lados |
| R5 | `SearchField` numa `OverflowToolbar` estreita cair no overflow | busca invisível na coluna Begin | largura fixa moderada e posição antes dos botões; conferir no FCL na largura default |
| R6 | Remover `filtrarMatrizes` deixar casos do runtime-test referenciando símbolo inexistente | a suíte cai por bancada, escondendo falha de comportamento | reescrever os casos ANTES de rodar a suíte inteira; o cadastro do harness perde a matriz no mesmo ato |
| R7 | Texto calculado no controller antes de o bundle existir (a bancada injeta o bundle e não vê) | chave i18n crua na tela, permanente no caminho sem `AI.Read` — aconteceu nesta execução (F5) | texto padrão é da view por expressão de fallback; construtor de estado sem `_t(`; TC-CEN-11 constrói o estado SEM bundle |

---

## 7. Checklist

- [ ] `grep -c "filtrarMatrizes\|matrix" apps/ctx-copilot/webapp/service/scope-filter.js` → 0; `grep -n "matricesAll\|/matrices\|scope/matrix\|selMatrix" controller e view` → 0
- [ ] `grep -n "matrixId\|matrixName" .../Copilot.controller.js` → só em `_loadConversations` e `_escopoTexto`
- [ ] `grep -c 'enabled="{= !${ui>/scopeFrozen} }"' .../Copilot.view.xml` → 2
- [ ] `grep -n 'id="btnNewConversation"' .../Copilot.view.xml` → 1 hit, dentro de `masterBar`; `grep -c "btnNewWithScope"` nos 4 arquivos → 0
- [ ] `grep -n 'id="inpSearchConversations"\|id="btnStats"' .../Copilot.view.xml` → 2; `grep -c 'id="statsPanel"'` → 0
- [ ] `ls .../view/fragments/StatsDialog.fragment.xml` → existe; `grep -c 'id="statsBox"'` nele → 1
- [ ] `grep -n "statsExpanded\|onStatsExpand" controller, view e runtime-test` → 0; `grep -c "statsOpen" controller` → ≥ 4
- [ ] `grep -n "^scopeMatrix=\|^btnNewWithScope=" i18n*.properties` → 0; `grep -n "^btnStats=\|^phSearchConversations=\|^conversationsNoMatch=" i18n*.properties` → 3 por bundle
- [ ] `grep -in "matriz\|matrix" i18n.properties i18n_en.properties` → só `analysisDim.matrix`, `suggestion.inventory*` e comentários
- [ ] `grep -n "loadFragment:" tools/test-verbos-runtime.js` → presente no alvo do `montarChat`
- [ ] `node tools/test-scope-filter.js`, `test-verbos-runtime.js`, `check-view-integrity.js`, `check-ux.js`, `check-i18n.js` verdes; `npm run lint` exit 0 após o rebuild
- [ ] `git diff --stat HEAD -- srv/ db/ test/` (backend) → **vazio**; `grep -c "ctx-copilot" docs/api/07_IA_Copiloto.md` → ≥ 1; `npm run lint:docs` exit 0

## 8. Ordem de execução

| Etapa | Tarefa | Repo |
|---|---|---|
| 1 | Frente A: dois eixos — módulo puro, controller, view, i18n | shell |
| 2 | Provas da A: TC-CEN-1/2 + TC-CEN-3/4/5 e reescrita de CP1/CP3/CP20/CP21/CP22 | shell |
| 3 | **A bancada** (§4.6): `loadFragment` e a dependência AMD nova no `montarChat` | shell |
| 4 | Frentes C e D: `+`, busca, e o botão sai do título | shell |
| 5 | Frente B: Desempenho em diálogo | shell |
| 6 | Provas de B/C/D: TC-CEN-6/7/8 + reescrita de CP4/CP10 | shell |
| 7 | A frase no contrato de API | backend |
| 8 | Rebuild do `dist/` + `.mtar` com conferência de CONTEÚDO; lints e suítes dos dois repos | — |
| 9 | Deploy DEV do shell + cadeia de 7 elos; registries e arquivamento | — |

---

## 9. Frontend — app UI5

### 9.1 Posicionamento

| Campo | Valor |
|---|---|
| **Shell** | `mav-context-engine-shell` (consumer) — o app `ctx-copilot` EXISTE; esta frente o refina |
| **Justificativa** | mesmo público (usuário do tenant com `AI.Read`), mesmos dados, mesmas superfícies |
| **Serviços consumidos** | `odata/v4/main/` (Systems, Sources — Viewer) e `odata/v4/ai/` (chat, conversationStats, projeções) — inalterados |
| **Roles** | `Viewer` (seletores) e `AI.Read` (conversar/listar/medir) — sem escopo novo |
| **App de referência** | `admin_matrix` do Sentinel (qualidade); `ctx-matrices` (busca client-side); `ctx-notify` (fragmento local por `Fragment.load`) |

### 9.2 Escopo do app

Refino da tela existente: dois eixos, diálogo de Desempenho, `+` e busca. **Fora de escopo:** manutenção de conversas (Renomear/Excluir) — é a onda 2, com PLAN próprio; busca no servidor (sem pedido e sem consumidor); qualquer mudança de contrato em `/ai` (§3.1).

### 9.3 Integração com backend

Contratos em [docs/api/07_IA_Copiloto.md](../../api/07_IA_Copiloto.md). `chat` recebe `scope` com dois eixos — `matrix` não viaja, e o contrato a aceita como opcional. `AiConversations` continua lida por `pageAi` com `matrixId`/`matrixName` no `$select`. `conversationStats` inalterado. As leituras de cadastro caem de três para duas.

### 9.4 UX

Diagrama no §3.6. Padrões: rótulo acima do campo nos dois seletores; `SearchField` com `placeholder` (o único lugar admitido); botões-ícone com tooltip; `OverflowToolbar` na barra e no cabeçalho do diálogo; `Dialog` com "Fechar" explícito; botão de Desempenho desabilitado sem conversa. O header do escopo continua pinado.

### 9.5 Fluxo inicial do usuário

1. Carga do bundle e escopos; 2. dois seletores carregam e derivam (Todos/Todos); 3. lista por `pageAi`, derivada em `visible`; 4. chat vazio com sugestões; `+` abre conversa nova mantendo o recorte; abrir conversa congela e reflete Sistema/Conector; o botão de Desempenho habilita.

### 9.6 Regras de negócio e textos

Ciclo de vida do escopo (congela no 1º turno), recusa `FILTERED` em 200, `ai_conversation_busy` como toast — inalterados. Moldes de texto: botão = infinitivo curto; vazio nomeando o escopo; instrução = imperativo + finalidade. Roles como hoje; a UI esconde, o backend barra.

### 9.7 Arquivos e integração no shell

**Criar:** `webapp/view/fragments/StatsDialog.fragment.xml`. **Modificar:** `webapp/service/scope-filter.js`, `webapp/controller/Copilot.controller.js`, `webapp/view/Copilot.view.xml`, os dois `i18n*.properties`, `tools/test-scope-filter.js`, `tools/test-verbos-runtime.js`. **Sem mudança** em manifest, datasources, rotas, approuter, cdm/tile, CSS. **Rebuild do `dist/` é parte da entrega.**

### 9.8 Verificação do frontend

- [x] Técnico: os greps do §7; `check-view-integrity` verde com o fragmento novo
- [x] Integração: `dist/` mais novo que qualquer fonte, com o CONTEÚDO conferido (`inpSearchConversations`, `btnStats`, `StatsDialog` presentes; `selMatrix`, `statsPanel`, `btnNewWithScope` ausentes)
- [x] Funcional: os sete elos do §5.2 — o **7** conferido por dentro do `ctx-copilot.zip` do `.mtar` deployado, os **1 a 6** observados pelo operador em 2026-09-07

---

## 10. Nota de fecho (2026-09-07)

**Entregue e no ar.** As quatro frentes estão implementadas, revisadas adversarialmente e deployadas: `mav-ctx-shell` subiu às 23:12:53 com `EXIT_DEPLOY=0` e `started`, a partir do `.mtar` de 23:10. O **backend não teve um byte de código alterado** — só a frase do §3.1 no contrato de API —, e a §3.1 se sustentou na execução: o executor honra eixo ausente sem nenhuma linha nova.

**A revisão de arquitetura fez parte da entrega, não veio depois dela.** Quatro grupos percorreram o catálogo de 16 classes do [`REVIEW_GUIDE`](../../process/REVIEW_GUIDE.md) sobre os 7 arquivos do perímetro, com céticos de ônus invertido: **20 confirmados, 6 refutados**, e os refutados caíram por medição — inclusive uma acusação contra três mecanismos do filtro *contains* local, da qual **um** se sustentou. Dezesseis achados foram corrigidos aqui dentro; os quatro que não pertencem a esta onda viraram DT na [§23](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md#23--revisão-de-arquitetura-do-copiloto-prompt_ctx_copilot_escopo_e_navegacao).

**O achado mais fundo era da bancada, não do produto:** ela nunca executava o `onInit`. Todo caso montava o estado por `_emptyState` e injetava `_oUi`/`_oBundle` prontos, então a espera do bundle, a derivação de `canUseAi`, a ordem das cargas e a rede de `catch` só existiam como texto-fonte — e apagar `this._oBundle = oBundle`, que em produção põe a CHAVE CRUA em todo texto do controller, deixava a suíte inteira verde. O **TC-CEN-12** roda o `onInit` de verdade em quatro cenários, e é ele que morde três das oito mutações.

**Três guardas ficaram mais fortes do que entraram:** o `check-view-integrity` ganhou o **R4** (id único por GRUPO DE RUNTIME — view mais os fragmentos que ela carrega, porque o `loadFragment` do corpo comum usa o id da view) e passou a varrer `apps/shared/fragments`, que não era medido por caminho nenhum; a validação por `grep` sobre código passa a rodar sobre o código **sem comentários**, depois de a prosa que descreve o proibido ter satisfeito duas checagens; e o filtro *contains* do copiloto deixou de ser cópia local para ser o do corpo comum, com o caso lendo a função REAL de `apps/shared/`.

**A cadeia dos sete elos fechou.** O elo 7 (ausências) foi provado por dentro do `ctx-copilot.zip` do `.mtar` que subiu; os elos 1 a 6 foram observados pelo operador em 2026-09-07 — dois seletores sem Matriz e sem `RuleMatrices` na rede, cascata de um elo devolvendo o filho inválido a "Todos", conversa nova com `MATRIX_ID` NULL, conversa antiga **ainda limitada** pela matriz que gravou, `+`/busca sem tocar a rede, e o Desempenho lendo uma vez por abertura e outra por turno enquanto aberto.

Os elos **3 e 4** são o par que importa: juntos, provam que tirar o eixo da tela **não alargou** o teto de nenhuma conversa já gravada. Era o risco central da onda, e a decisão §3.1 — não tocar o contrato — se sustentou na observação, não só no argumento.

**O que sobra não é desta onda.** Cinco DTs de revisão ([§23](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md#23--revisão-de-arquitetura-do-copiloto-prompt_ctx_copilot_escopo_e_navegacao)), das quais só uma é Média: `DT-CTX-BANCADA-RETORNO-DESCARTADO-01`, os onze `clicarChat` que descartam o retorno — o mesmo mecanismo que deixou o CP16 medir o vácuo por uma entrega inteira. As de layout e de premissa de framework continuam abertas de propósito: os seis elos medem comportamento, e nem um layout fora da norma nem um diálogo de título duplicado tropeçariam em nenhum deles.
