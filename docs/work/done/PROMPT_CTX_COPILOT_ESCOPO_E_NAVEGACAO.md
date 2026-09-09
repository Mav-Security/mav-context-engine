# PROMPT — Copiloto: recorte em dois eixos, Desempenho em diálogo e navegação da lista

**Ref:** [PLAN_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md](PLAN_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md) (fonte da verdade — este PROMPT executa, não re-decide; em especial §3.1, que fecha a pergunta "mexer no backend?" com **não**, §3.2, a lista do que NÃO se faz com o Sistema, e §4.6, a bancada antes do que depende dela); [ADR-0038](../../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) r.1/r.6; [PLAN_CTX_COPILOT_REFINO](PLAN_CTX_COPILOT_REFINO.md) (a entrega anterior, na mesma superfície). Moldes no shell: `apps/ctx-matrices/webapp/controller/MatrixList.controller.js:80-99` (busca client-side) e `view/MatrixList.view.xml:40-45` (`SearchField`), `apps/ctx-notify/webapp/controller/Settings.controller.js:516-520` (fragmento local), `apps/shared/base-controller-core.js:489-529` (`onHelp`/`onCloseHelp` — o par abrir/fechar com cache por view) e `:546-561` (`loadFragment`); norma: `mav-context-engine-shell/docs/qualidade-ui.md` §3 (placeholder só em busca), §17 (OverflowToolbar); [pitfalls §5.9/§5.10](../../standards/pitfalls.md).
**Pré-requisito:** refino do copiloto integrado nos dois repos — backend em `a9b1e5c` (**não será tocado**), shell em `a5c5a1b` ou posterior (sentinela `ScopeFilter.TODOS`, `pageAi`, cards, `headerPinned`) — verificar na ETAPA 0.
**Sucessor:** [PROMPT_CTX_COPILOT_MANUTENCAO_CONVERSAS](../PROMPT_CTX_COPILOT_MANUTENCAO_CONVERSAS.md) — a onda 2 (Renomear/Excluir), que **depende desta**.
**Status (2026-09-07):** **Executado e arquivado.** As 10 etapas executadas, revisadas adversarialmente e deployadas (`EXIT_DEPLOY=0`, `mav-ctx-shell` started às 23:12:53); os sete elos da cadeia §5.2 fechados — o 7 por dentro do `.mtar` deployado, os 1 a 6 observados pelo operador. As três portas do DoD atravessadas.
**Resultado:** no DEV, dois seletores em cascata de um elo; a primeira pergunta cria a conversa com `matrix_ID` NULL e o `POST /ai/chat` sai com `scope` sem a chave `matrix`; conversa antiga gravada com matriz mostra a matriz no rótulo, os dois eixos congelados, e o `+` a partir dela herda só Sistema e Conector; a coluna tem `+` e busca client-side por título e recorte; o Desempenho abre num diálogo pelo botão das ações do título; "Iniciar conversa com este escopo" e o painel da coluna não existem mais; `npm run lint` do shell e `npm run lint:docs` do backend verdes; **o backend não tem um byte de código alterado**.

Classe de risco da ENTREGA ([PROMPT_GUIDE §5.5](../../process/PROMPT_GUIDE.md)): **FRONTEND PURO** — view, controller, módulo puro, fragmento, bundles e tools de teste do shell, mais uma frase num doc de API; nenhuma persistência, worker, máquina de estados, isolamento de tenant ou contrato entre serviços é tocado (o PLAN §3.1 decide **não** tocar o contrato, e a ETAPA 0 mede que o executor honra eixo ausente sem código novo). Seção `ATALHO DE VALIDAÇÃO PROFUNDA` **removida** conforme o guia. *(A onda 2 é CRÍTICO e traz a seção de volta.)*

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar o que existe: a cascata pura de `scope-filter.js` (UMD, sentinela `TODOS` traduzida num ponto único), o `_derivarCascata` (lista completa → lista visível, derivada no modelo) e o `onHelp` compartilhado para carregar um fragmento uma vez por view.
2. **Zero breaking changes** — `chat`, `ScopeInput`, `ChatResult`, `conversationStats`, as projeções `@readonly`, o schema e os prompts não mudam; `git diff --stat HEAD -- srv/ db/ test/` no backend termina **vazio**. No shell, `listAi`/`pageAi`/`list` e o paginador ficam como estão; `onNewConversation`, `onScopeChange`, `onSend`, `_escopoTexto` mantêm o comportamento.
3. **Leitura antes de escrita** — As linhas foram medidas em 2026-09-07; o arquivo evolui. Ler antes de editar, no mesmo turno.
4. **Validação de premissas externas** — Toda entidade, módulo, constante, âncora `arquivo:linha`, chave de i18n e ferramenta citada é verificada na ETAPA 0 antes da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — `sap.m.SearchField` (`liveChange`/`search`) e o `loadFragment` do core (`Fragment.load({ id, name, controller })` + `addDependent`) são API em uso validado no shell. Os parâmetros de evento `getParameter("newValue")` (liveChange) e `getParameter("query")` (search) **não** tinham âncora neste repositório e têm na referência, idênticos: `sentinel-shell/apps/admin_matrix/webapp/controller/MatrixList.controller.ts:347` e `MatrixObjectPage.controller.ts:687` (o fallback em `getSource().getValue()` continua, por robustez). O ícone `sap-icon://bar-chart` é do conjunto padrão SAP mas **não** está em uso aqui: a ETAPA 8 confere em tela que renderiza (ícone vazio ⇒ trocar por `sap-icon://performance` e registrar finding).
7. **Contrato de retorno de lib externa** — Nenhuma lib externa controla branch/return. O único contrato que governa fluxo é o do PRÓPRIO backend: `escopoNormalizado` (`srv/ai-service.js:242-249`) faz `if (v) out[k] = String(v)` — eixo ausente não entra, e é isso que permite ao app mandar `scope` sem a chave `matrix`. A ETAPA 0 lê a função e PARA se ela não pular eixo ausente.
8. **Matriz sai do RECORTE, não do produto** — `analysisDim.matrix`, `suggestion.inventory*`, `scopeRemoved` e as três partes de `_escopoTexto` permanecem. Remover qualquer um é regressão, não limpeza.
9. **Sistema não ganha lógica** (PLAN §3.2) — nenhuma expansão sistema→conectores no cliente, nenhum preenchimento do sistema a partir do conector, nenhuma validação de pertencimento no cliente, nenhum auto-select com um sistema só.
10. **Derivação no modelo, não no binding** — a busca produz `/conversations/visible` a partir de `/conversations/rows`, como a cascata produz `/sources` a partir de `/sourcesAll`. `Filter` de binding não é usado: o harness prova modelo, não bindings.
11. **A bancada antes da entrega** — dependência AMD nova ou membro novo no `alvo` derrubam os **23** casos que passam por `montarChat`, na construção. A ETAPA 3 é própria e **anterior** ao que depende dela.
12. **Apps rodam de `dist/`** — editar `webapp/` sem `ui5 build` + `mbt build` é fix inerte; `check-dist` é o último elo de `npm run lint` e fica vermelho de propósito entre a edição e o rebuild da ETAPA 8. Rebuild com o `mbt` do PATH (ASCII), nunca `npm run build` (pitfalls §4.15b), com a máquina acordada.
13. **Medir o estado antes e depois de cada etapa** — sessão paralela reverteu trabalho neste shell duas vezes em 2026-09-06/07. Se um símbolo que você acabou de escrever sumiu, reaplique e registre; `check-view-integrity` pega o merge que junta os dois lados de uma view.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → 9).
3. **Read antes de Edit, no MESMO turno.**
4. **Ao fechar cada etapa** — rode o bloco de validação e reporte 1-2 linhas com o resultado-chave verbatim; falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN decide, registrar finding não-crítico.
7. **Deploy não é parada.** Ambiente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato, output esperado concreto e bloqueador.
8. **RELATÓRIO FINAL** no formato do §10.4; git nunca (operador).

## Contexto

O refino do copiloto entregou a cascata de três eixos, o `pageAi`, os cards e o FCL; a validação em tela aprovou o caminho principal e ditou correções de desenho. Esta é a **onda 1**, toda de tela: dois eixos, Desempenho em diálogo, `+` e busca, e o fim de "Iniciar conversa com este escopo". A manutenção de conversas (Renomear/Excluir) é a onda 2, com par próprio, porque atravessa a fronteira do backend e muda a classe de risco. Esta onda **prepara** o terreno dela: o `masterBar` reescrito e a extensão de bancada da ETAPA 3.

**Dois repositórios:** `mav-context-engine` (raiz deste documento — só `docs/api/07_IA_Copiloto.md` é tocado) e `mav-context-engine-shell` (`../mav-context-engine-shell`; os caminhos `apps/...` e `tools/...` são relativos à raiz do shell).

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-09-07. Execução >7 dias depois: re-validar **todos** os greps e abortar/atualizar em divergência.

### 0.1 Pré-requisito nos dois repos

```bash
# backend
git log --oneline -1                                                                  # a9b1e5c (ou posterior)
git diff --stat HEAD -- srv/ db/ test/ | grep -q . && echo "BACKEND DIVERGE DE HEAD"  # esperado: silêncio
# shell
grep -c 'headerPinned="true"' apps/ctx-copilot/webapp/view/Copilot.view.xml            # 1
grep -c 'TODOS = "\*"' apps/ctx-copilot/webapp/service/scope-filter.js                 # 1
git status --short apps/ctx-copilot tools | grep -q . && echo "SHELL DIVERGE DE HEAD"
```

`headerPinned` ou a sentinela ausentes → **ABORTAR**: a premissa P7 do PLAN caiu. Working tree divergindo → warning + `DT-GIT-PREREQ-COPILOT_ESCOPO_E_NAVEGACAO` (Alta) na tabela de findings.

### 0.2 Ancoragem — backend (só leitura; nada é editado além do doc)

- [ ] `sed -n 242,249p srv/ai-service.js` → `escopoNormalizado` com `if (v) out[k] = String(v);`. Se gravar `null`/`''` ou exigir a chave, **PARAR** (Diretiva 7)
- [ ] `grep -n "escopoNormalizado({ system: conversa.system_ID" srv/ai-service.js` → 806 (a conversa existente relê o teto das três FKs — o argumento do PLAN §3.1)
- [ ] `grep -n "type ScopeInput\|    matrix : UUID;" srv/ai-service.cds` → 115 / 118; `grep -n "^const ESCOPO_POR_VISTA" srv/lib/ai/context-builder-scoped.js` → 231
- [ ] `grep -n "^| \`scope\` | não |" docs/api/07_IA_Copiloto.md` → 69; `grep -c "ctx-copilot" docs/api/07_IA_Copiloto.md` → 0

### 0.3 Ancoragem — shell

- [ ] `grep -n "^  function filtrarFontes\|^  function filtrarMatrizes\|^  function manterSelecao\|^  function paraServidor\|^  function paraTela" apps/ctx-copilot/webapp/service/scope-filter.js` → 139 / 165 / 203 / 227 / 244
- [ ] `grep -n "_loadScopeLists: function\|_derivarCascata: function\|_comRecorteRemovido: function\|_aplicarFiltroContains: function\|_rotuloDaFonte: function\|onScopeChange: function\|onNewConversation: function\|_loadConversations: function\|onSelectConversation: function\|onSend: function\|_afterTurn: function\|onStatsExpand: function\|_loadStats: function\|_escopoTexto: function\|onInit: function" apps/ctx-copilot/webapp/controller/Copilot.controller.js` → 418 / 507 / 564 / 593 / 616 / 649 / 687 / 698 / 737 / 855 / 964 / 1272 / 1288 / 1341 / 242
- [ ] `sed -n 605,624p apps/ctx-copilot/webapp/controller/Copilot.controller.js` → `_rotuloDaFonte` lê `connectorType` para rotular a fonte PUSH: **o `$select` de `Sources` NÃO perde `connectorType`** (fica pelo rótulo, não pela cascata); o campo `connectorType` da linha MAPEADA (`fnFonte`, `:453`) é que fica sem consumidor
- [ ] `grep -n 'id="masterBar"\|id="btnRefreshConversations"\|id="conversationsList"\|id="statsPanel"\|id="statsBox"\|id="btnHelpStats"\|id="chatPageTitle"\|id="btnNewConversation"\|id="btnHelpScope"\|id="scopeMatrixBox"\|id="selMatrix"' apps/ctx-copilot/webapp/view/Copilot.view.xml` → 48 / 52 / 73 / 99 / 121 / 109 / 172 / 198 / 205 / 288 / 291; `grep -c 'enabled="{= !${ui>/scopeFrozen} }"' ...` → 3; `grep -c "btnNewWithScope" ...` → 1
- [ ] `sed -n 1,20p apps/ctx-copilot/webapp/controller/Copilot.controller.js` → contar as dependências AMD (**6**); `grep -c '"sap/ui/core/Fragment"' ...` → 0
- [ ] `sed -n 206,213p tools/test-verbos-runtime.js` → `instanciar()` **lança** `dependência sem dublê no teste`; `sed -n 2552,2561p` → os 6 stubs do `montarChat`; `sed -n 2625,2643p` → o `alvo` (sem `loadFragment`); `grep -c "montarChat(" tools/test-verbos-runtime.js` → **23** — as âncoras da Diretiva 11
- [ ] `grep -n "const PATH_MATRICES\|const PATH_SOURCES\|const LISTAS_ESCOPO\|const EIXO_DO_SELETOR\|function montarChat\|conversationStats: function\|byId: function (sId)\|async function clicarChat\|function eventoExpand\|const XML_COPILOT\|function criarFragmentDouble" tools/test-verbos-runtime.js` → 2270 / 2269 / 2290 / 2315 / 2525 / 2591 / 2638 / 2658 / 2693 / 2073 / 300
- [ ] `grep -n "^  await caso(\"CP1 \|CP3 \|CP4 \|CP10 \|CP20 \|CP21 \|CP22 \|CP23 \|TC-CPR-11 " tools/test-verbos-runtime.js` → 2754 / 2919 / 2983 / 3393 / 4234 / 4385 / 4482 / 4626 / 4679; `grep -n "btnNewWithScope\|iEnabled !== 3\|expandable=\"true\"" tools/test-verbos-runtime.js` → 3065 / 3059 / 3407 (as três asserções que a entrega INVERTE)
- [ ] `grep -n "^scopeMatrix=\|^btnNewConversation=\|^btnNewWithScope=\|^msgScopeFrozen=\|^msgScopeNoMatch=\|^conversationsEmpty=\|^conversationsTruncated=\|^statsEmpty=\|^help.scope.text=\|^appDescription=" apps/ctx-copilot/webapp/i18n/i18n.properties` → 39 / 56 / 57 / 61 / 64 / 68 / 69 / 164 / 177 / 20; o mesmo conjunto em `i18n_en.properties`; `grep -n "^btnStats=\|^phSearchConversations=\|^conversationsNoMatch=" i18n*.properties` → **0**
- [ ] `grep -n "^btnClose=" apps/shared/i18n/shared.properties` → 30; `grep -n '"bundleName": "ctx-copilot.shared.i18n.shared"\|"enhanceWith"' apps/ctx-copilot/webapp/manifest.json` → 107 / 113 (a chave compartilhada chega ao app pelo bundle base)
- [ ] `ls apps/ctx-copilot/webapp/view/fragments/` → diretório **vazio**; `sed -n 516,520p apps/ctx-notify/webapp/controller/Settings.controller.js` → o molde de `Fragment.load`; `sed -n 546,561p apps/shared/base-controller-core.js` → `loadFragment` (cache + `addDependent`)
- [ ] `sed -n 40,45p apps/ctx-matrices/webapp/view/MatrixList.view.xml` e `sed -n 80,99p .../MatrixList.controller.js` → `SearchField` + filtro *contains* client-side
- [ ] `grep -n "R2 §3\|R3 §17" tools/check-ux.js` → 9 / 10
- [ ] `node tools/check-view-integrity.js && node tools/check-ux.js && node tools/check-i18n.js && node tools/test-scope-filter.js && node tools/test-verbos-runtime.js | tail -3` → todos verdes ANTES de editar; anotar a contagem do runtime-test (**136** em 2026-09-07)

### 0.4 Decisões escritas aqui

- **D1 — a flag chama-se `statsOpen`.** `statsExpanded` descreve um painel que deixa de existir; renomear (não aliasar) em modelo, controller e testes.
- **D2 — busca derivada no modelo; o texto PADRÃO continua da view.** `/conversations/{rows, query, visible, noDataText}`. O controller calcula `noDataText` **só** para o caso parametrizado (busca sem resultado, `conversationsNoMatch` com `{0}`) e grava `""` fora dele; a view resolve o padrão por expressão — `noDataText="{= ${ui>/conversations/noDataText} || ${i18n>conversationsEmpty} }"`. Um `noDataText` calculado no construtor de estado inicial roda **antes** de o bundle chegar e devolve a chave crua (finding F5; norma `qualidade-ui.md §21`). Sem `Filter` de binding.
- **D3 — `paraServidor` devolve DUAS chaves**, não `matrix: ""`: o servidor trata ausente e vazio igual (0.2), e mandar uma chave que a tela não oferece seria declarar um eixo que ela não tem.
- **D4 — o botão de Desempenho vive nas ações do título**, à esquerda da ajuda de escopo, com `enabled="{= ${ui>/canUseAi} &amp;&amp; !!${ui>/chat/conversationId} }"`; `onOpenStats` também recusa sem conversa (a UI esconde, o handler barra).
- **D5 — o diálogo é carregado UMA vez por view** pelo `loadFragment` do core; os ids do `statsBox` seguem os mesmos, então `byId("statsTurnsValue")` continua resolvendo dentro do diálogo.

**Runtime:** n/a (only static).

---

## ETAPA 1 — Frente A: o recorte em dois eixos (Complexidade: Média)

**Arquivos:** `service/scope-filter.js`, `controller/Copilot.controller.js`, `view/Copilot.view.xml`, os dois `i18n*.properties`.

### 1.1 `scope-filter.js`

Remover `filtrarMatrizes` (`:151-182`) e a exportação (`:257`). `paraServidor` e `paraTela` devolvem `{ system, source }` (D3). Cabeçalho reescrito para a cascata de UM elo e o vínculo único (`Sources.system_ID`) — sem trilha do que saiu (PLAN_GUIDE §7).

### 1.2 Controller

Estado inicial: `scope: { system, source }`; sem `matricesAll`/`matrices`; o comentário dos "três seletores" passa a falar de dois. `_aplicarFiltroContains(["selSystem", "selSource"])` — **e este método foi depois APAGADO** pela revisão (R16): era reimplementação local do `applyContainsFilter` do corpo comum, sem o casamento por key, invisível ao `check-shared` porque o nome era outro. O call site final é `this.applyContainsFilter()`, e a suíte assere a ausência do nome local. `_loadScopeLists`: `fnMatriz` e a terceira `fnCarregar` saem; o `Promise.all` fica com duas leituras; **`connectorType` permanece no `$select` de `Sources`** e o comentário diz que é pelo rótulo (0.3). `_derivarCascata`: um elo — `manterSelecao` no sistema, `filtrarFontes` + `manterSelecao` na fonte; `oFonte`, `aMatrizesVisiveis`, `sMatriz` e os `setProperty` de `/matrices` e `/scope/matrix` saem. `onSelectConversation`: `paraTela({ system, source })`. `_loadConversations` **mantém** `matrixId`/`matrixName` (Diretiva 8). **Inalterados:** `onScopeChange`, `onNewConversation`, `onSend`, `_escopoTexto`, `_comRecorteRemovido`.

### 1.3 View

Remover o `VBox scopeMatrixBox` (`:288-304`); o comentário do bloco ESCOPO fala de dois seletores.

### 1.4 i18n (paridade pt/en)

Remover `scopeMatrix`. Reescrever nos dois bundles (textos exatos — o executor não inventa):

| Chave | pt-BR | en |
|---|---|---|
| `appDescription` | Converse em texto livre sobre a postura de conformidade de um sistema ou conector, com as fontes que sustentam cada resposta e o custo de cada conversa à vista | Have a free-text conversation about the compliance posture of a system or connector, with the sources behind every answer and the cost of each conversation in plain sight |
| `msgScopeFrozen` | O recorte desta conversa não muda: ele é o que torna o diálogo auditável. Para falar de outro sistema ou conector, comece uma conversa nova. | The scope of this conversation does not change: it is what makes the dialogue auditable. To talk about another system or connector, start a new conversation. |
| `msgScopeNoMatch` | Escolha um item da lista. O texto digitado não corresponde a nenhum sistema ou conector. | Pick an item from the list. The text you typed matches no system or connector. |
| `help.scope.text` | O sistema e o conector que você escolhe aqui delimitam TUDO o que o copiloto pode enxergar naquela conversa: ele responde a partir dos achados, eventos e execuções desse recorte, e nada de fora dele entra na resposta. Um sistema é o conjunto dos seus conectores: escolher só o sistema fala de todos eles. Deixar os dois em branco é uma escolha legítima — a conversa passa a falar do ambiente inteiro. O recorte é gravado quando a conversa nasce e não muda depois: é ele que torna o diálogo auditável, porque quem lê a conversa meses depois sabe exatamente sobre o que ela falava. Para mudar de recorte, comece uma conversa nova pelo botão + da lista. O sistema escolhido filtra a lista de conectores. | The system and the connector you pick here bound EVERYTHING the copilot can see in that conversation: it answers from the findings, events and runs of that scope, and nothing outside it enters the answer. A system is the set of its connectors: picking only the system talks about all of them. Leaving both blank is a legitimate choice — the conversation then talks about the whole environment. The scope is recorded when the conversation is born and does not change afterwards: it is what makes the dialogue auditable, because whoever reads the conversation months later knows exactly what it was about. To change scope, start a new conversation with the + button of the list. The chosen system filters the connector list. |
| `conversationsEmpty` | Nenhuma conversa ainda. Escolha um recorte e faça a primeira pergunta. | No conversations yet. Pick a scope and ask the first question. |

O comentário de `scopeRemoved` continua falando de "sistema/conector/matriz": é o registro gravado, e a matriz gravada continua aparecendo.

### Validação da Etapa 1

- [ ] `grep -c "filtrarMatrizes\|matrix" apps/ctx-copilot/webapp/service/scope-filter.js` → 0
- [ ] `grep -n "matricesAll\|/matrices\|scope/matrix\|\"selMatrix\"\|fnMatriz\|RuleMatrices" .../Copilot.controller.js` → 0; `grep -n "matrixId\|matrixName" ...` → só `_loadConversations` e `_escopoTexto`
- [ ] `grep -c 'id="scopeMatrixBox"\|id="selMatrix"\|id="itemMatrix"\|id="axisMatrix"\|id="lblMatrix"' .../Copilot.view.xml` → 0; `grep -c 'enabled="{= !${ui>/scopeFrozen} }"' ...` → 2
- [ ] `grep -n "^scopeMatrix=" i18n*.properties` → 0; `grep -in "matriz\|matrix" i18n.properties` (fora de comentário) → só `suggestion.inventory`, `suggestion.inventory.hint`, `analysisDim.matrix`
- [ ] `node --check` nos dois .js; `check-view-integrity`, `check-i18n`, `check-ux` → OK
- [ ] `node tools/test-scope-filter.js` → **falha esperada** em TC-CPR-4 e no caso "cascata"; não corrigir aqui

**Runtime:** n/a — o runtime desta frente é a ETAPA 2 e a ETAPA 9.

---

## ETAPA 2 — Provas da Frente A (Complexidade: Média)

**Arquivos:** `tools/test-scope-filter.js`, `tools/test-verbos-runtime.js`.

**`test-scope-filter.js`:** cabeçalho para um elo; fixtures de matriz (`VAZIA_MATRIZ`, `M_S4`, `M_AUD`, `M_9`, `MATRIZES`) saem; as linhas "Todos" passam a usar `Scope.TODOS` como `ID`. **TC-CPR-3** e **TC-CPR-5** ficam (ajustados à sentinela); **TC-CPR-4** sai. **TC-CEN-1** (novo): `typeof Scope.filtrarMatrizes === "undefined"`; `paraServidor({ system: "S-1", source: Scope.TODOS })` → `{ system: "S-1", source: "" }` com `!("matrix" in resultado)`; `paraTela({ system: "", source: "F-1" })` → `{ system: Scope.TODOS, source: "F-1" }` sem `matrix`; e `paraServidor({ system, source, matrix: "M-9" })` → **sem** `matrix` na saída (o que a tela não oferece não viaja, mesmo injetado). **TC-CEN-2** (substitui o caso "cascata"): recorte sob S-2 com F-2; trocar para S-1 devolve a key de "Todos"; conector válido sobrevive; fonte desanexada só em "Todos".

**Runtime-test:** `PATH_MATRICES` e a entrada dela em `LISTAS_ESCOPO` saem; os comentários falam de UM vínculo e dois eixos (as linhas de fonte anexada/desanexada e o 2º sistema permanecem — são os casos do elo que existe). `EIXO_DO_SELETOR` e as listas de combos (`:2467`, `:4532`, `:4613`) perdem a matriz. **`PATH_SOURCES` fica idêntico** (o `$select` não mudou) — o stub responde por caminho EXATO. O stub de `Api.list` precisa **registrar os caminhos lidos**; se ainda não registrar, acrescentar, porque TC-CEN-3 prova uma AUSÊNCIA.

**Casos:** **TC-CEN-3** (2 leituras, nenhuma `RuleMatrices`, modelo sem `/matricesAll`/`/matrices`/`/scope/matrix`, view sem `selMatrix` e com 2 `enabled`); **TC-CEN-4** (corpo do `chat` sem a chave `matrix`); **TC-CEN-5** (conversa antiga com matriz: rótulo com "Matriz LGPD", `/scope` com dois eixos, e após `onNewConversation` nada de matriz). **CP1** (`estado.scope` sem matriz; a asserção de `:2765` vira TC-CEN-4); **CP2** permanece; **CP3** (a asserção de `:2972` INVERTE — `/scope` sem a chave `matrix`; `scopeLabel` contém "Matriz LGPD"); **CP20** reescrito para um elo (as asserções de `/matricesAll`/`/matrices` saem); **CP21** com o laço sobre dois seletores; **CP22** com as listas sem `selMatrix`. **CP23** e **TC-CPR-11** inalterados.

### Validação da Etapa 2

- [ ] `node tools/test-scope-filter.js` → OK com TC-CPR-3, TC-CPR-5, TC-CEN-1, TC-CEN-2; `grep -c "TC-CPR-4\|MATRIZES" tools/test-scope-filter.js` → 0. **`filtrarMatrizes` NÃO entra nesta varredura:** o TC-CEN-1 o nomeia de propósito, num `assert.strictEqual(typeof Scope.filtrarMatrizes, "undefined", …)` — é a prova por ausência, e uma checagem que a proibisse reprovaria a implementação correta (finding F3 desta execução)
- [ ] `node tools/test-verbos-runtime.js | tail -3` → OK; contagem ≥ baseline + 3
- [ ] `grep -c "PATH_MATRICES\|selMatrix\|matricesAll" tools/test-verbos-runtime.js` → 0
- [ ] **Mutação:** reintroduzir a 3ª `fnCarregar("RuleMatrices", ...)` → TC-CEN-3 reprova; restaurar (`git diff --stat` do controller idêntico ao de antes). **Mutação:** `paraServidor` devolvendo `matrix: ""` → TC-CEN-1 e TC-CEN-4 reprovam; restaurar. Registrar os dois pares na tabela de findings

**Runtime:** harness em node com o módulo REAL de `scope-filter` e o paginador REAL.

---

## ETAPA 3 — A BANCADA, antes do que depende dela (Complexidade: Baixa — bloqueador)

**Arquivos:** `tools/test-verbos-runtime.js`.

**Correção de rumo medida na execução (finding F4): NÃO há dependência AMD nova.** O `loadFragment` do `base-controller-core` (`:546-561`) já importa o `Fragment`, resolve `<namespace>.view.fragments.<nome>`, usa o id da view e faz `addDependent` — o controller só chama `this.loadFragment("StatsDialog")`. Declarar `sap/ui/core/Fragment` no `sap.ui.define` seria importação sem uso, e o dublê correspondente apontaria para `P_COPILOT.fragmento`, que é `webapp/ext/fragment` (convenção do Fiori Elements) e não `webapp/view/fragments`, onde este app freestyle guarda os seus. O risco R1 do PLAN é real como CLASSE, e esta etapa continua sendo a primeira do bloco — o que não se materializa é o gatilho concreto.

Estender `montarChat`:

1. **`loadFragment` no `alvo`:** molde do `montarAdmin` (`:1890-1899`), devolvendo um diálogo dublê com `open`/`close`/`isOpen` e **registrando o NOME carregado** em `reg.cargas`. O CACHE é do dublê, e é ele que torna "carregado uma vez por view" afirmável: um dublê que instanciasse de novo aprovaria um controller sem cache, e em produção isso são dois diálogos com os mesmos ids — erro de id duplicado no UI5.
2. **`reg.cargas` / `reg.abertos` / `reg.fechados`** no registro do ambiente.
3. **`getView`**, se algum caminho novo o exigir.
4. **Se um dia o controller importar algo novo**, o dublê entra em `mStubs` — antes da etapa que o introduz. O comentário no lugar do stub removido diz isso, para a próxima pessoa não descobrir o mecanismo pelo estrago.

Anti-vacuidade: rodar a suíte inteira e conferir que a contagem e o resultado são **idênticos** aos da ETAPA 2 — a bancada nova não pode tornar verde o que era vermelho, nem inventar casos.

> A onda 2 estende este mesmo alvo com `confirm`. Deixe o ponto de extensão legível.

### Validação da Etapa 3

- [ ] `grep -n "loadFragment:" tools/test-verbos-runtime.js` → presente no `alvo` do `montarChat`
- [ ] `node tools/test-verbos-runtime.js | tail -3` → OK, contagem **idêntica** à da ETAPA 2 (a bancada não inventa casos)
- [ ] **Mutação:** remover `loadFragment` do alvo → o caso de sanidade da etapa reprova; restaurar

**Runtime:** harness em node.

---

## ETAPA 4 — Frentes C e D: `+`, busca, e o botão sai do título (Complexidade: Média)

**Arquivos:** controller, view, os dois `i18n*`.

**View —** `masterBar` (segue `OverflowToolbar`): Título · `ToolbarSpacer` · `SearchField id="inpSearchConversations" width="12rem" placeholder="{i18n>phSearchConversations}" value="{ui>/conversations/query}" liveChange=".onSearchConversations" search=".onSearchConversations"` · `Button id="btnNewConversation" icon="sap-icon://add" type="Transparent" tooltip="{i18n>btnNewConversation}" enabled="{ui>/canUseAi}" press=".onNewConversation"` · `btnRefreshConversations` (como está). Remover o `btnNewConversation` das ações do título (`:197-203`) e o comentário dele. `conversationsList`: `items="{ui>/conversations/visible}"`, `noDataText="{ui>/conversations/noDataText}"`.

**Controller —** estado `conversations: { loaded, truncated, count, rows, query: "", visible: [], noDataText }` (o `noDataText` inicial é `this._t("conversationsEmpty")` — **esta instrução estava errada e a ETAPA 4b a corrige**: `_emptyState` roda antes do bundle e `_t` devolveria a chave crua. Ver F5, e a norma `qualidade-ui §21`; não copie esta linha como molde); `_filtrarConversas(aRows, sQuery)` puro (query `trim().toLowerCase()`; vazia → cópia; senão `title` OU `scopeLabel` em minúsculas contendo a query; **sem acento-folding** — o que se digita é o que se lê na lista — e **sem regex** — texto do usuário nunca vira padrão); `_derivarConversas()` grava `visible` e `noDataText`; `onSearchConversations(oEvent)` lê `newValue`/`query`/`getValue()` e deriva, **sem tocar a rede**; `_loadConversations` chama `_derivarConversas()` ao fim. `onNewConversation` **inalterado**.

**i18n —** remover `btnNewWithScope`; `btnNewConversation` = "Nova conversa" / "New conversation"; novas `phSearchConversations` ("Buscar por título ou recorte" / "Search by title or scope") e `conversationsNoMatch` ("Nenhuma conversa com «{0}» entre as mais recentes." / "No conversation matching \"{0}\" among the most recent ones."); `conversationsTruncated` passa a citar **a lista e a busca**.

### Validação da Etapa 4

- [ ] `grep -n 'id="btnNewConversation"' .../Copilot.view.xml` → 1 hit, entre `masterBar` e `btnRefreshConversations`; `grep -c "btnNewWithScope"` na view, no controller e nos 2 bundles → 0 em todos
- [ ] `grep -n 'items="{ui>/conversations/visible}"' ...` → 1; `grep -n "_filtrarConversas\|_derivarConversas\|onSearchConversations" .../Copilot.controller.js` → 3. **Não meça o `noDataText` aqui:** ele é reescrito duas vezes depois (4b e a revisão R13), e o valor final é a expressão de TRÊS estados da linha abaixo — exigir a forma desta etapa reprovaria o código correto e induziria a reintroduzir o defeito
- [ ] `grep -n "^phSearchConversations=\|^conversationsNoMatch=" i18n*.properties` → 2 por bundle; `check-ux` → OK (o `placeholder` está num `SearchField`; a barra é `OverflowToolbar`); `check-i18n`, `check-view-integrity` → OK

**Runtime:** n/a — ETAPA 6.

---

## ETAPA 4b — Correções do diagnóstico de 2026-09-07 sobre as ETAPAs 1-4 (Complexidade: Baixa)

**Arquivos:** `controller/Copilot.controller.js`, `view/Copilot.view.xml`.

A revisão adversarial das ETAPAs 1-4 (contra o Sentinel como referência) encontrou uma regressão e dois defeitos de prosa **introduzidos nesta execução**. Corrigem-se aqui, antes de construir em cima:

### 4b.1 F5 — a chave crua no `noDataText` (regressão, Alta)

- `_emptyState()` (`:352`): `noDataText: ""` — **nenhum `_t(`** no construtor de estado. O `_t` devolve a chave crua quando `_oBundle` ainda não chegou, e `_emptyState` roda no `onInit` antes do bundle; no caminho sem `AI.Read`, `_loadConversations` retorna cedo e a chave ficava na tela para sempre.
- View, `conversationsList`: `noDataText="{= ${ui>/conversations/noDataText} || ${i18n>conversationsEmpty} }"` — o padrão volta a ser do framework, que espera o bundle.
- `_derivarConversas`: grava `this._t("conversationsNoMatch", [sQuery])` **só** quando há query e zero visíveis; caso contrário grava `""`, e a expressão da view cai no i18n.
- Comentário do estado `conversations` e da `List`: reescritos para o desenho atual (o padrão é da view; o controller só calcula o parametrizado).

### 4b.2 F6 e F7 — prosa que afirma o que o código não faz

- Comentário da `masterBar`: a frase *"`placeholder` só existe aqui na tela inteira"* é **falsa** (a `TextArea` do chat tem um, com `OVERRIDE-INTENCIONAL`). Reescrever: *"`placeholder` num campo de busca é o único uso que a norma admite sem exceção declarada (§3); o outro desta tela, no campo de pergunta, carrega o `OVERRIDE-INTENCIONAL`"*.
- Comentário da posição da busca: *"é o primeiro a cair no overflow se disputar com eles"* é ambíguo. Reescrever pelo mecanismo: *"o `OverflowToolbar` recolhe da direita para a esquerda; a busca fica antes dos botões para que sejam ELES a ir para o menu de overflow em coluna estreita, e não ela"*.

### 4b.3 Redundância declarada (não corrigida)

O `value="{ui>/conversations/query}"` (modelo TwoWay) e o `onSearchConversations` gravam o mesmo valor. Fica, **declarado** num comentário de uma linha na view: o binding mantém o campo espelhando o modelo se algo o zerar por fora; o handler é quem deriva a lista. Remover um dos dois trocaria uma redundância inócua por um caminho sem derivação.

### Validação da Etapa 4b

- [ ] `_t(` em **código** dentro de `_emptyState`/`_emptyChat`/`_emptyStats` → **0**. A varredura tem de **tirar os comentários antes de contar** (molde do CP4: `.replace(/\/\*[\s\S]*?\*\//g,"").replace(/^\s*\/\/.*$/gm,"")`) — o comentário que explica por que `_t` não pode estar ali cita `_t()`, e um `grep` cru conta a prosa como código, reprovando a implementação correta. Foi o que aconteceu nesta execução (finding F10, mesma classe do F3)
- [ ] `grep -c 'noDataText="{= ${ui>/conversations/noDataText} ||' apps/ctx-copilot/webapp/view/Copilot.view.xml` → 1 — a sobreposição do controller vem primeiro e o padrão é do i18n. **A forma FINAL tem três estados** (a revisão R13 acrescentou `conversationsNotRead`, porque "não há conversa" é afirmação sobre o banco): `{= ${ui>/conversations/noDataText} || (${ui>/conversations/loaded} ? ${i18n>conversationsEmpty} : ${i18n>conversationsNotRead}) }`
- [ ] `grep -c "só existe aqui na tela inteira\|primeiro a cair no overflow" apps/ctx-copilot/webapp/view/Copilot.view.xml` → 0
- [ ] `grep -c "placeholder=" apps/ctx-copilot/webapp/view/Copilot.view.xml` → 2 (e o comentário novo diz isso)
- [ ] `node --check` no controller; `check-view-integrity`, `check-ux`, `check-i18n` → OK

**Runtime:** n/a — a prova é o TC-CEN-11 da ETAPA 6, que constrói o estado SEM bundle.

---

## ETAPA 5 — Frente B: Desempenho em diálogo (Complexidade: Média)

**Arquivos:** `view/fragments/StatsDialog.fragment.xml` (**NOVO**), controller, view, os dois `i18n*`.

**Fragmento:** `core:FragmentDefinition` (`xmlns="sap.m"`, `xmlns:core="sap.ui.core"`) com `Dialog id="dlgStats" contentWidth="22rem" afterClose=".onStatsClosed"`: `customHeader` = `OverflowToolbar id="statsBar"` (`Title statsTitle`, `ToolbarSpacer statsSpacer`, `Button btnHelpStats` com `CustomData id="helpStatsData" key="help" value="performance"`, movidos da view `:105-118`); `content` = o `VBox id="statsBox"` **verbatim** da view (`:121-153`), ids intactos; `endButton` = `Button id="btnStatsClose" text="{i18n>btnClose}" press=".onCloseStats"`.

**View:** remover o `Panel statsPanel` inteiro (`:92-155`, comentário incluso); inserir, ANTES de `btnHelpScope`, `Button id="btnStats" icon="sap-icon://bar-chart" type="Transparent" tooltip="{i18n>btnStats}" enabled="{= ${ui>/canUseAi} &amp;&amp; !!${ui>/chat/conversationId} }" press=".onOpenStats"` (o `&amp;&amp;` é a grafia XML de `&&` — a norma proíbe `and`/`or`).

**Controller:** ~~acrescentar `"sap/ui/core/Fragment"` ao `sap.ui.define`~~ — **instrução ERRADA, e o F4 deste documento a derruba**: o `loadFragment` do corpo comum já importa o `Fragment` e resolve `.view.fragments.`; o controller não o importa e não deve importar. `statsOpen` no lugar de `statsExpanded` (D1), com o comentário "diálogo FECHADO por default"; `onOpenStats()` (recusa sem `canUseAi` ou sem `/chat/conversationId`; marca a flag; carrega uma vez pelo `loadFragment`; abre; `_loadStats()`; devolve a promessa, que o harness espera); `onCloseStats()`; `onStatsClosed()`; `_afterTurn` (`:968`) e `onSelectConversation` (`:770`) leem `/statsOpen`; `onStatsExpand` (`:1272-1282`) **sai**.

**i18n:** `btnStats` = "Desempenho desta conversa" / "Performance of this conversation"; `statsEmpty` = "Os números desta conversa não estão disponíveis agora." / "The numbers of this conversation are not available right now."

### Validação da Etapa 5

- [ ] `ls .../view/fragments/StatsDialog.fragment.xml` → existe; `grep -c 'id="statsBox"\|id="dlgStats"\|id="btnStatsClose"\|afterClose=".onStatsClosed"' nele` → 4; `grep -c 'id="statsPanel"\|id="statsBox"\|expandable=' .../Copilot.view.xml` → 0
- [ ] `grep -n 'id="btnStats"' .../Copilot.view.xml` → 1 hit, em linha MENOR que a de `btnHelpScope`; `grep -nE '\{=.*\b(and|or|not)\b' view e fragmento` → 0
- [ ] `grep -n "statsExpanded\|onStatsExpand" controller e view` → 0; `grep -c "statsOpen" controller` → ≥ 4; `grep -c '"sap/ui/core/Fragment"' controller` → **0** (o corpo comum é quem o importa — ver F4; a versão anterior desta linha exigia 1 e reprovaria o código correto)
- [ ] `node --check`; `check-view-integrity`, `check-ux`, `check-i18n` → OK

**Runtime:** n/a — ETAPA 6.

---

## ETAPA 6 — Provas de B, C e D (Complexidade: Média)

**Arquivos:** `tools/test-verbos-runtime.js`.

**CP4** (`:2983-3081`): `iEnabled !== 2` (`:3059`); a asserção de `:3065-3067` INVERTE — `XML_COPILOT` **não** contém `btnNewWithScope`; o resto permanece. **TC-CEN-7:** `btnNewConversation` dentro do bloco `masterBar` (posição no XML) e ausente do bloco `chatPageTitle`; `btnNewWithScope` ausente dos quatro arquivos. **CP10 → TC-CEN-6:** ① `statsOpen === false` e `XML_COPILOT` sem `expandable=`/`statsPanel`; ② fechado não custa leitura; ③ `onOpenStats` carrega `ctx-copilot.view.fragments.StatsDialog` UMA vez (2º clique reusa — molde C1), abre, e lê da conversa aberta, com os seis números chegando (asserções atuais de `:3420-3434`); ④ sem conversa, o `enabled` da view **e** o handler barram; ⑤ com `statsOpen: true`, `onSend` recalcula; ⑥ falha volta a `_emptyStats()` e o erro sai pelo `ApiError`; ⑦ `onCloseStats`/`onStatsClosed` fecham e zeram. `eventoExpand` (`:2693`) sai se ficar sem consumidor. **TC-CEN-8:** três conversas com títulos e rótulos distintos; `"ias"` casa pelo rótulo, `"resumo"` pelo título, `"zzz"` devolve vazio com `noDataText` contendo "zzz", `""` devolve as três; **zero requisição** entre as buscas; e a query sobrevive a um `_loadConversations`.

**TC-CEN-11 — o estado inicial não carrega chave crua (prova da janela pré-bundle).** Construir o ambiente com `_oBundle` **ausente** do alvo (variante do `montarChat` ou remoção explícita), chamar `_emptyState()` e percorrer o objeto devolvido: **nenhuma** string em nenhuma profundidade pode ser igual a uma chave de `i18n/i18n.properties` (ler o bundle do disco e montar o conjunto de chaves). Depois, afirmar na `XML_COPILOT` que o `noDataText` da lista leva o fallback `|| ${i18n>conversationsEmpty}`. É o detector genérico da classe D4 do catálogo de revisão: qualquer `_t(` que alguém ponha num construtor de estado no futuro reprova aqui. **Mutação:** devolver `_t("conversationsEmpty")` no estado → reprova.

Rodar a suíte inteira: se a sanidade S4/S8 exigir clique nos handlers novos, TC-CEN-6/8 já os cobrem.

### Validação da Etapa 6

- [ ] `node tools/test-verbos-runtime.js | tail -3` → OK; contagem ≥ baseline + 7. **Este portão não é conferível** (ver F12): o baseline da ETAPA 0 nunca foi anotado, e o `+7` pressupunha que todo caso novo se somasse — mas parte deles SUBSTITUIU casos existentes (o CP10 virou TC-CEN-6, o CP16 trocou de verbo). Entregue: **140 casos**, com as mutações provando o que cada um discrimina.
- [ ] `grep -c "statsExpanded\|onStatsExpand\|eventoExpand" tools/test-verbos-runtime.js` → 0; `grep -c "btnNewWithScope" tools/test-verbos-runtime.js` → só a asserção de AUSÊNCIA
- [ ] **Mutações:** `onOpenStats` sem `_loadStats()` → TC-CEN-6 reprova; `_filtrarConversas` devolvendo `aRows` sempre → TC-CEN-8 reprova; `_emptyState` devolvendo `_t("conversationsEmpty")` → TC-CEN-11 reprova. Restaurar e registrar os três pares
- [ ] `node tools/test-scope-filter.js` → OK (regressão da ETAPA 2)

**Runtime:** harness em node com o fragmento lido do disco.

---

## ETAPA 7 — A frase no contrato de API (Complexidade: Baixa)

**Arquivos:** `docs/api/07_IA_Copiloto.md` (backend).

Na linha do parâmetro `scope` (`:69`), acrescentar ao fim da célula: *O app `ctx-copilot` declara `system` e `source`; `matrix` continua parte do contrato e é honrado como teto em toda conversa que o tenha gravado ([ADR-0038](../../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) r.1).* Nada mais muda; `ia.http` não muda (os exemplos com `matrix` continuam válidos para a API).

### Validação da Etapa 7

- [ ] `grep -c "ctx-copilot" docs/api/07_IA_Copiloto.md` → 1, na linha 69; `git diff --stat HEAD -- docs/api/` → só esse arquivo, 1 linha
- [ ] `node scripts/lint-doc-links.js` → exit 0

**Runtime:** n/a.

---

## ETAPA 8 — Rebuild, suítes e lints dos dois repos (Complexidade: Média)

1. **Medir antes** (Diretiva 13): os greps das Validações 1, 4 e 5 continuam verdes — se um símbolo sumiu, reaplicar e registrar.
2. Shell: `mbt build` (o do PATH — `where mbt` em caminho ASCII; nunca `npm run build`) → `EXIT_BUILD=0`; `node tools/check-dist.js` → OK.
3. **Conteúdo do `dist`, não recência** (pitfalls §4.14b): em `apps/ctx-copilot/dist/Component-preload.js`, presentes `inpSearchConversations`, `btnStats`, `view/fragments/StatsDialog.fragment.xml`, `headerPinned`, `ctxComposerSend`; ausentes `selMatrix`, `statsPanel`, `btnNewWithScope`, `scopeMatrixBox`. Conferir o mesmo por dentro do `.mtar`.
4. Shell: `npm run lint` → exit 0. Backend: `git diff --stat HEAD -- srv/ db/ test/` → **vazio**; `npm run lint:docs` → exit 0.

### Validação da Etapa 8

- [ ] `EXIT_BUILD=0`; `[check-dist] OK`; as contagens do item 3 coladas na tabela de findings
- [ ] `npm run lint` (shell) → exit 0; `npm run lint:docs` (backend) → exit 0
- [ ] `node tools/test-verbos-runtime.js | grep "caso(s)"` → contagem anotada vs baseline da ETAPA 0

**Runtime:** suítes completas dos dois repos.

---

## ETAPA 9 — Deploy DEV + cadeia de observação + registries (Complexidade: Média)

**Pré-condição:** `cf target` e `cf apps` respondem (token válido; se expirar, o operador reloga com `cf login --sso -a https://api.cf.us10-001.hana.ondemand.com -o MAV-context-engine-cf-dev -s mav-context-engine-dev` e o agente repete o deploy). **Só o shell sobe** — o backend não mudou. HANA ligada para a cadeia (`cf update-service … serviceStopped:false` se parada).

1. `cf deploy mta_archives/mav-ctx-shell_1.0.0.mtar -f` → `EXIT_DEPLOY=0`, app started.
2. **Cadeia de 7 elos** (PLAN §5.2). O **elo 7** (Ausências) é o único que se prova sem navegador, e a fonte de verdade é o que se SERVE: descompactar o `ctx-copilot.zip` de dentro do `.mtar` que subiu e conferir o `Component-preload.js` — nunca `webapp/`, nunca a data do arquivo. Os elos **1 a 6** exigem navegador, e o elo 3 exige ainda um `SELECT` no HANA do DEV, depois de a conversa nascer da tela nova; se não houver sessão de operador no mesmo dia, abrir `DT-VALIDATION-RUNTIME-PENDING-<NN>` com o roteiro fechado, **substituindo** os itens da `DT-VALIDATION-RUNTIME-PENDING-08` que esta onda torna obsoletos (a cascata de três eixos e o painel na coluna).
3. Se `sap-icon://bar-chart` renderizar vazio, trocar por `sap-icon://performance`, rebuild e finding.
4. **Registries e arquivamento:** DTs novas nos dois registries no mesmo ato; nota de fecho no PLAN (PLAN_GUIDE §7) e Status → `Executado`; mover o par para `done/` com as 3 portas e sem nenhuma `DT-VALIDATION-RUNTIME-PENDING` ativa. Ao mover, **conferir os links relativos dos dois arquivos**: eles foram escritos de `docs/work/` e ganham um nível (`../` → `../../`, `done/X` → `X`), e os documentos que apontam para eles ganham o `done/` — foi assim que um arquivamento anterior quebrou 20 links com o `lint:doc-links` acusando só depois.

### Validação da Etapa 9

- [x] `EXIT_DEPLOY=0`; `cf app mav-ctx-shell` → `started`, `last uploaded` 2026-09-07 23:12:53 (posterior ao build de 23:10)
- [x] Elo 7 conferido por dentro do `ctx-copilot.zip` do `.mtar` deployado (7 marcadores presentes, 7 ausentes); elos 1 a 6 observados pelo operador em 2026-09-07 e aprovados um a um
- [x] Para cada DT nova: 1 linha na PENDENTES **e** ≥1 entrada na CONSOLIDADA; `npm run lint:docs` → exit 0; `node scripts/gen-index.js --check` → exit 0
- [x] `ls docs/work/done/{PLAN,PROMPT}_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md` → presentes

**Runtime:** deploy real + probes contra o DEV.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Repo |
|---|---|---|---|
| 0 | Re-validação de premissas nos 2 repos + decisões D1-D5 | Baixa | leitura |
| 1 | Frente A: dois eixos — módulo puro, controller, view, i18n | Média | shell |
| 2 | TC-CEN-1/2 + TC-CEN-3/4/5 e reescrita de CP1/CP3/CP20/CP21/CP22 | Média | shell |
| 3 | **A bancada** (`loadFragment` + dependência AMD) | Baixa | shell |
| 4 | Frentes C e D: `+`, busca, o botão sai do título | Média | shell |
| 4b | Correções do diagnóstico sobre 1-4: `noDataText` (F5), prosa (F6/F7), redundância declarada | Baixa | shell |
| 5 | Frente B: Desempenho em diálogo | Média | shell |
| 6 | TC-CEN-6/7/8 + reescrita de CP4/CP10 | Média | shell |
| 7 | A frase no contrato de API | Baixa | backend |
| 8 | Rebuild com conferência de CONTEÚDO; lints e suítes dos 2 repos | Média | — |
| 9 | Deploy DEV + cadeia de 7 elos + registries e arquivamento | Média | — |

**Ordem:** 0 → 1 → 2 → 3 → 4 → **4b** → 5 → 6 → 7 → 8 → 9. A ETAPA 3 precede a 5; as 4 e 5 podem trocar de ordem entre si; a 4b depende da 4; 8 depende de 1-7; 9 de 8.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | `grep -c "montarChat("` → **36**, não 23: o número do PROMPT contava casos, não chamadas | Nenhum — o mecanismo (`instanciar()` lança em dependência sem dublê) confirma | Registrado; classe D6 do catálogo de revisão |
| F2 | 0 | **Alta** | Working tree dos dois repos diverge de HEAD (a IA-F1c e os ajustes de 2026-09-07 sem commit) | Execução por cima de trabalho não registrado | `DT-GIT-PREREQ-COPILOT_ESCOPO_E_NAVEGACAO` — ato do operador |
| F3 | 2 | Média | A validação da ETAPA 2 pedia `grep -c filtrarMatrizes → 0`, mas o TC-CEN-1 **nomeia** `filtrarMatrizes` para provar a ausência — a checagem reprovaria a implementação correta | Validação com sinal errado (classe D5) | PROMPT corrigido; regra nova em PROMPT_GUIDE §6.7 |
| F4 | 3 | Média | A ETAPA 3/5 mandava importar `sap/ui/core/Fragment`; o `loadFragment` do core já o importa e resolve `.view.fragments.`. O dublê correspondente apontaria para `webapp/ext/fragment` (Fiori Elements), não `view/fragments` | Importação sem uso + stub para a pasta errada (classe D14) | Stub removido com comentário explicando; PROMPT corrigido; R1 permanece como classe |
| F5 | 4 | **Alta** | `noDataText` movido da view (`{i18n>…}`) para `_t(...)` dentro de `_emptyState()`, que roda **antes** do bundle: chave crua na tela, permanente no caminho sem `AI.Read`. A suíte não viu porque `montarChat` injeta `_oBundle` | Regressão introduzida; ponto cego de bancada (classes D3 e D4) | ETAPA 4b.1 + TC-CEN-11; norma nova `qualidade-ui.md §21`; `testing.md §4.5` |
| F6 | 4 | Baixa | Comentário na `masterBar`: "`placeholder` só existe aqui na tela inteira" — falso, a `TextArea` do chat tem um | Prosa afirmando o que o código não faz (classe D1) | ETAPA 4b.2; regra nova em PROMPT_GUIDE §6.4 |
| F7 | 4 | Baixa | Comentário sobre a posição da busca no overflow ambíguo | Prosa que não descreve o mecanismo | ETAPA 4b.2 |
| F8 | rev | Info | `getParameter("newValue") \|\| getParameter("query")` não tinha âncora no shell; existe idêntico no Sentinel (`MatrixList.controller.ts:347`) | Premissa de API (classe D2) **validada pela referência** | Âncora acrescentada à Diretiva 6; regra da segunda âncora em PROMPT_GUIDE §6.4 |
| F9 | rev | Info | `+` só ícone e `Transparent` × Sentinel: texto + ícone, `Emphasized` (`MatrixList.view.xml:92`); `enabled=` sem permissão × norma §6 "esconde" (dois botões da mesma barra) | Divergências da referência e da norma (classes D15 e D11) | A primeira é instrução literal do operador — declarada; a segunda é conflito norma × prática pré-existente → DT |
| F12 | 2/6 | Baixa | Os dois portões de contagem da suíte são **relativos a um baseline que o próprio PROMPT mandou "anotar" e ninguém anotou** ("contagem ≥ baseline + 3" e "+ 7"). Sem o número da ETAPA 0 eles não são conferíveis nem depois. Pior: o `+7` pressupõe que todo caso novo SOME, e parte deles substituiu casos existentes (CP10 → TC-CEN-6; o CP16 trocou de verbo) | Portão inerte — passa por não ter com o que comparar | Entregue: **140 casos**, número absoluto e reproduzível. **Regra:** portão de contagem ou é **absoluto**, ou o valor de referência é gravado no próprio documento no momento em que é medido — "anotar" numa checkbox não grava nada. A cobertura de verdade quem prova são as mutações, não a contagem |
| F11 | 8 | Média | O agente rodou `npm run build`, que a própria ETAPA 8 proíbe por escrito ("o do PATH — `where mbt` em caminho ASCII; **nunca** `npm run build`"). Falhou com `Error 127`, e as duas tentativas seguintes (`npx mbt`, `.exe` de `node_modules`) resolveram o **mesmo binário local**. Daí concluiu que a premissa da `pitfalls §4.15` tinha caído, recriou uma junção ASCII e **reescreveu a norma** como "intermitente" | Norma correta invertida por três medições do comando errado; junção recriada contra a decisão de 2026-09-06 | Medido em 2026-09-08: o `mbt` do PATH (`AppData/Roaming/npm`, ASCII) builda direto no caminho acentuado, `EXIT=0`, `.mtar` de conteúdo idêntico. §4.15 restaurada e endurecida com o discriminador (binário, não repositório) e com esta armadilha; runbook §8.1 e memória corrigidos. **Lição:** antes de declarar que uma premissa caiu, confira que você executou o comando que ela descreve — e que o PROMPT já nomeava |
| F10 | 4b | Média | A validação da própria ETAPA 4b (`grep -c "_t("` no bloco do `_emptyState`) contava o **comentário** que explica por que `_t` não pode estar ali — reprovando o código correto. Mesma classe do F3, no mesmo PROMPT, duas etapas depois | Validação com sinal errado (classe D5), agora contando prosa como código | Varredura passa a tirar comentários antes de contar (molde `sJsSemComentario` do CP4); PROMPT corrigido. **Lição:** todo grep de validação sobre código roda sobre o código SEM comentários — a prosa que descreve o proibido contém o proibido |

### Revisão de arquitetura das ETAPAs 1-6 (primeira aplicação do `REVIEW_GUIDE`)

Quatro grupos percorreram o catálogo de 16 classes sobre os 7 arquivos do perímetro, com céticos de ônus invertido: **26 achados, 20 confirmados, 6 refutados**. Os refutados caíram por medição — entre eles a acusação de que o `_aplicarFiltroContains` local era "versão mais fraca" em três mecanismos (só **um** se sustentou: o casamento por key) e a de que o copiloto seria o único app a desabilitar por papel (são nove).

| # | Classe | Severidade | O quê | Destino |
|---|---|---|---|---|
| R1 | D1 | Média | Cabeçalho declarava `POST /ai/conversationStats`; o contrato é `function` por GET, e POST daria 404 | Corrigido (`:29-34`) |
| R2 | D1 | Média | "três seletores/eixos/campos" sobrevivia em 8 pontos numa tela com dois — um deles justificando o `headerPinned`, decisão viva | Corrigido nos 8 |
| R3 | D1 | Média | Seis comentários chamavam de "core" o `loadFragment` do corpo comum; apagar o "override redundante" recriaria o erro de id duplicado que o próprio comentário diz evitar | Corrigido nos 6 |
| R4 | D1 | Baixa | Fragmento afirmava "os casos que já mediam esses valores seguem medindo os mesmos" — nenhum caso consulta aqueles ids | Corrigido |
| R5 | D1 | Baixa | `_foco` dizia que o `byId` devolve nulo "no dublê do teste"; o dublê devolve um stub, de propósito | Corrigido (a guarda passa a ser declarada como INFERIDA) |
| R6 | D1 | Baixa | `_credits` dizia "formato do idioma da tela"; `toLocaleString` segue o locale do NAVEGADOR | Corrigido |
| R7 | D9 | Baixa | Linha sintética de `_comRecorteRemovido` declarava `connectorType: ""`, contradizendo a regra que o mesmo arquivo enuncia 100 linhas acima | Corrigido |
| R8 | D4 | **Alta** | **A bancada nunca executava o `onInit`**: o ciclo de vida inteiro só existia como texto-fonte. Apagar `this._oBundle = oBundle` — que põe a CHAVE CRUA em todo texto do controller — deixava a suíte verde | **TC-CEN-12** (o `onInit` de verdade, 4 cenários); mutações M1/M2/M3 mordem |
| R9 | D8 | Baixa | `getResourceBundle()` sem null-guard: o throw é SÍNCRONO e escapa do `.catch` do próprio `onInit`, deixando `/busy` preso e a tela sob overlay sem faixa de erro | Corrigido — passa a usar `getBundle()` do corpo comum; TC-CEN-12 ④ |
| R10 | D3 | Média | A janela pré-bundle que o TC-CEN-11 não fechava: com o `catch` destravando a tela sem `_oBundle`, a busca (único controle sem `enabled`) gravava `conversationsNoMatch` cru no modelo | Corrigido; TC-CEN-11 estendido; mutação M4 morde |
| R11 | D12 | **Alta** | **CP16 media o vácuo**: chamava `onStatsExpand`, handler que o redesenho apagou, e descartava o relato de ausência — a guarda `canUseAi` do `onOpenStats` ficava com cobertura zero | Corrigido (chama `onOpenStats` com conversa aberta, coletando o retorno) |
| R12 | D3 | Média | `/statsOpen` acendia antes de o fragmento resolver, e o cache do corpo comum memoiza a PROMESSA: uma rejeição ficaria guardada, o botão morreria calado e todo turno pagaria uma leitura | Corrigido (`catch` que apaga e reporta); TC-CEN-6 ⑧; mutação M6 morde. **Medido: a ordem sozinha não muda nada observável — quem fecha é o `catch`** |
| R13 | D11 | **Alta** | A lista dizia "não há conversa" quando o certo é "não sei" — afirmação sobre o banco feita sem lê-lo, oferecendo uma saída que o gating desabilitou. O campo que distinguiria (`loaded`) existia e era morto | Corrigido: `noDataText` de três estados na view + chave `conversationsNotRead` nos dois bundles; mutação M7 morde |
| R14 | D11 | Média | §13 — as duas validações locais de `onSend` saíam em toast, com o `fieldError` da norma disponível no próprio app e 16 call sites nos vizinhos | Corrigido; **TC-CEN-13**; mutação M5 morde |
| R15 | D11 | Média | §17 — as duas listas de servidor sem `growing` e sem a decisão declarada que a norma admite | Corrigido: `growing` na lista de conversas; decisão declarada no transcript |
| R16 | D8 | Média | `_aplicarFiltroContains` reimplementava o `applyContainsFilter` do corpo comum sem o casamento por KEY, e o `check-shared` não via porque o nome era outro | Corrigido: cópia local apagada, call site trocado; CP20 ⑦ mede a função REAL lida de `apps/shared/`; mutação M8 morde |
| R17 | D16 | Média | `check-view-integrity` varria arquivo a arquivo, mas o fragmento carrega com o id da VIEW: os dois dividem um espaço de nomes em runtime, e o guard aprovaria a colisão. Os fragmentos COMPARTILHADOS não eram varridos por caminho nenhum | Corrigido: **R4** (id único por grupo de runtime) + `apps/shared/fragments` na varredura + 1 mutação e 1 controle negativo novos no self-test |
| R18 | D16 | Média | `dist/` defasado — o artefato servido ainda era o de três eixos, e o `check-dist` reprovava | Fechado pela ETAPA 8 |
| R19 | D9/D8 | Baixa | `_num`/`_dateTime` em 3 cópias entre apps, com o do `ctx-notify` já divergindo (devolve `"0"` para null); `fail()` do core com zero call sites; `/chat/title`, `key` de bolha, `matrixId`/`createdBy` sem leitor | **DT** `-FORMATADORES-SEM-DONO-01` e `-CAMPOS-SEM-LEITOR-01` |
| R20 | D11/D2/D12 | Baixa | Desvios de §16/§18/§19 e tipo de botão (mudam layout); 4 premissas de framework sem âncora; 11 `clicarChat` com retorno descartado; sem contador anti-vacuidade nas duas suítes | **DT** `-NORMAS-UI-RESIDUO-01`, `-PREMISSAS-DE-FRAMEWORK-SEM-ANCORA-01`, `-BANCADA-RETORNO-DESCARTADO-01` |

### Cadeia de observação — resultado (2026-09-07)

| Elo | O que foi observado | Por quem |
|---|---|---|
| 1 | Sistema e Conector no header, **nenhum** campo Matriz; `Systems` e `Sources` na rede, zero `RuleMatrices` | operador |
| 2 | Escolher Sistema estreita a lista de Conectores; trocar devolve o conector inválido a **"Todos"** escrito no campo | operador |
| 3 | Conversa criada pela tela nova grava `MATRIX_ID` **NULL** | operador |
| 4 | Conversa antiga com matriz **continua limitada** por ela — a remoção do eixo não alargou o teto de nenhum registro já gravado | operador |
| 5 | `+` limpa a transcrição mantendo o recorte; busca filtra com a rede **quieta** | operador |
| 6 | Botão desabilitado sem conversa; uma leitura ao abrir; segunda no turno com o diálogo aberto; nenhuma depois de fechado | operador |
| 7 | `ctx-copilot.zip` de dentro do `.mtar` deployado: 7 marcadores presentes, 7 ausentes | agente |

Os elos **3 e 4** são o par que decide a onda: separados, cada um é uma checagem; juntos, são a prova de que a tela deixou de **declarar** o eixo e o servidor continua **honrando** o que foi declarado antes ([ADR-0038](../../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) r.1/r.6). Se o 4 tivesse trazido matrizes de fora do recorte, a onda teria quebrado um registro de auditoria em silêncio, com todo o resto verde.

**Rodada de mutação da revisão (obrigatória):** 8 mutações, **todas mordidas pelo caso esperado**. A M6 original (mover a escrita de `/statsOpen` para antes da carga) **sobreviveu** — a ordem não é observável com o `catch` no lugar —, e a prosa foi corrigida para dizer o que se mediu em vez de atribuir a defesa à ordem. É a mesma disciplina que o `REVIEW_GUIDE` cobra: **a mutação que sobrevive corrige o comentário, não só o teste.**

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-GIT-PREREQ-COPILOT_ESCOPO_E_NAVEGACAO | 0 | Working tree dos dois repos sem registro em git (F2) | Alta | Ato do operador |
| DT-CTX-COPILOT-HELPER-T-DUPLICADO-01 | rev | O copiloto reimplementa o `t()` do core (`base-controller-core.js:133`) num `_t` próprio com bundle **cacheado** — e é o cache que abre a janela pré-bundle do F5. O core lê o bundle a cada chamada. Classe D8 | Baixa | Trocar todas as chamadas é frente própria (a onda 2 acrescenta mais `_t`); gatilho: a próxima frente que tocar o controller |
| DT-CTX-FRONT-FORMATADORES-SEM-DONO-01 | rev | `_num`/`_dateTime` em 3 cópias entre apps; o do `ctx-notify` sem a sentinela de nulo (R19) | Baixa | Promover ao corpo comum pela união das defesas; alcança apps fora deste perímetro |
| DT-CTX-COPILOT-NORMAS-UI-RESIDUO-01 | rev | §16 (SimpleForm), §18 (prefixos de chave), §19 (recuo), tipo do botão de criar, `OverflowToolbarLayoutData` da `statsBar` (R20) | Baixa | Os quatro mudam o que se VÊ; a §20 exige smoke renderizado |
| DT-CTX-FRONT-PREMISSAS-DE-FRAMEWORK-SEM-ANCORA-01 | rev | `Dialog customHeader`, `ariaLabelledBy`, `press` em `CustomListItem` — sem precedente nos dois shells (R20) | Baixa | Fecham no mesmo smoke renderizado da DT acima |
| DT-CTX-BANCADA-RETORNO-DESCARTADO-01 | rev | 11 `clicarChat` sem coletar o retorno; sem piso anti-vacuidade nas duas suítes; `texto()` do scope-filter sem medição (R20) | Média | É o mecanismo que já deixou passar o CP16 medindo o vácuo (R11) |
| DT-CTX-COPILOT-CAMPOS-SEM-LEITOR-01 | rev | `/chat/title`, `key` de bolha, `matrixId`/`createdBy`; `fail()` do core sem call sites (R19) | Baixa | Estado sem leitor é convite a leitura errada — foi o que aconteceu com `loaded` |
| DT-CTX-UI-ENABLED-VS-VISIBLE-01 | rev | Dois botões da `masterBar` (`+` e Atualizar) **desabilitam** sem permissão; a norma §6 do shell diz **esconder**. Conflito norma × prática, compartilhado (classe D11) | Baixa | Decisão do operador: alinhar os apps à norma, ou a norma à prática — nunca corrigir só o novo em silêncio |
