# PLAN — Refino do copiloto: histórico de volta, escopo em cascata e a vista de inventário

**TL;DR:** Cinco frentes sobre a superfície conversacional entregue pela IA-F1c: (A) **correção do defeito** que derrubou a lista de conversas — a leitura com `$top=50` passa pelo paginador compartilhado, que recusa `$top` por contrato, então a tela falha ao iniciar, o histórico "some" e cada turno dispara uma MessageBox de erro; (B) **vista `inventory`** no planner/executor, para o copiloto responder perguntas de cadastro do recorte ("quais sistemas estão configurados?") com evidência e âncoras em vez de "fora do escopo"; (C) **refino de UX no padrão `admin_matrix` do Sentinel** (app já validado com usuários): escopo em cascata Sistema → Conector → Matriz com ComboBox de filtro *contains*, "(qualquer)" → "Todos", faixa de filtros com rótulo acima do campo e revisão textual pelos moldes de linguagem do Sentinel; (D) **sugestões do estado vazio como cards** abaixo do campo de pergunta (título em destaque + detalhe, molde Open WebUI) — clicar preenche o campo e o usuário edita antes de enviar —, com a pergunta de inventário entre elas, senão a vista nova nasce invisível; (E) **a mesma raiz do `$top` no `ctx-onboarding`**, onde ela mata o polling da primeira varredura (`_pollOnce` rejeita antes da rede e o laço reagenda para sempre), mais os três achados de `ctx-copilot` que a auditoria de front-end de 2026-09-06 mediu em navegador e que tocam as linhas desta entrega.
**Status:** Executado

> ✅ **EXECUTADO E VALIDADO (2026-09-06/07).** As cinco frentes estão no ar. O que a execução revelou, e que o desenho não previa:
>
> 1. **A guarda de call site nasceria inerte como especificada.** A regra "argumento literal contendo `$top`" não alcançaria NENHUMA das duas ocorrências históricas — as duas passavam variável (`Api.list(sJobPath)`, `Api.listAi(sPath)`). A guarda entregue examina as duas formas, e o ramo do identificador é o que a faz morder (§3.6/§4.8 já descrevem a forma final).
> 2. **A key vazia do ComboBox torna a premissa P2 inobservável.** `setSelectedKey("")` limpa o campo em vez de selecionar a linha "Todos", então o mesmo estado lógico tinha duas aparências conforme o caminho — e o critério de aceite 4 não era verificável no produto. Resolvido com a sentinela `ScopeFilter.TODOS`, traduzida num ponto único; foi ela que também fechou o C-06 (seletor congelado exibindo o recorte da conversa anterior).
> 3. **Três guardas do executor de `inventory` nasceram sem teste que as matasse** — universo por `COUNT`, teto de linhas e a tolerância a NULL da cascata sobreviviam à própria remoção com a suíte verde. TC-CPR-15..18 as fecham por mutação provada.
> 4. **O cross-filter por tipo apagava a coleção do próprio eixo.** Conversa com escopo `{source, matrix}` cujo conector teve o `connectorType` pinado pelo SCAN depois da criação respondia "não há nenhuma matriz configurada" sobre a matriz que dá nome ao recorte. Fechado com nota tipada `inventory_scope_axes_incompatible` e TC-CPR-19.
> 5. **Um artefato construído no MEIO da entrega é pior que um defasado.** Um build de terceiro às 18:07 congelou a view nova junto com controller, i18n e CSS velhos, e foi deployado: o estado vazio exibia cards mudos e o clique escrevia `suggestion.inventory` no campo. É o R5 numa forma que o risco não antecipava — não "esqueci o rebuild", e sim "rebuildei metade". O `check-dist` só mede recência; a coerência exige conferir CONTEÚDO no `dist`, que é o que a ETAPA 8 passou a fazer.
> 6. **O ferramental de build tem dois modos falhos distintos** (registrados em `pitfalls.md`): `npm run build` resolve o `mbt` de `node_modules`, cujo caminho é acentuado, e o `make` do MSYS não abre o binário — o `mbt` do PATH mora em caminho ASCII e passa; e o timeout de 10 min por módulo conta tempo de RELÓGIO, então uma hibernação no meio do build vira "timeout" enganoso.
**Dependências:** [done/PLAN_CTX_IA_CONVERSA](PLAN_CTX_IA_CONVERSA.md) (IA-F1c executada — este PLAN refina a entrega dela) · [done/PLAN_CTX_IA_COPILOTO](PLAN_CTX_IA_COPILOTO.md) (componentes transversais) · [ADR-0038](../../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) (conversa persistida; turno determinístico) · [ADR-0011](../../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md) · [ADR-0037](../../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md)
**Escopo:** Service (libs de IA) | App UI5 (shell) | Testes | Docs. **Sem schema change.** Estimativa acima do alvo de 300–700 L (duas pontas + cinco frentes); entrega como frente única em ETAPAs estanques — precedente da IA-F1/IA-F1c — porque as frentes validam juntas na MESMA superfície: a pergunta de inventário (B) só é observável pelo app, o app (C) só demonstra a cascata com as listas que o B também consome, os cards (D) vivem na mesma view e no mesmo bundle da C, e a frente (E) é a MESMA causa da (A) noutro app — separá-la deixaria o defeito de contrato fechado num call site e aberto no outro.
**Arquivos afetados:**

- `srv/lib/ai/analysis-planner.js` — vista `inventory` NOVA no registry `ANALYSIS_VIEWS` (allowlist do planner)
- `srv/lib/ai/context-builder-scoped.js` — executor NOVO da vista `inventory` (cadastro do recorte + âncoras)
- `srv/ai/prompts/plan-analysis.v2.md` — **NOVO** (id imutável: capacidade nova = versão nova; o v1 não é editado)
- `srv/lib/ai/prompt-registry.js` — registro do `plan-analysis.v2`
- `test/lib/test-ia-conversa.js` — casos da vista nova; a bateria de paridade cobre o registry por iteração
- `docs/api/07_IA_Copiloto.md` + `docs/api/requests/ia.http` — a vista de inventário no contrato, na mesma janela
- **Shell** (`mav-context-engine-shell`): `apps/ctx-copilot/webapp/service/Api.js` (verbo `pageAi`), `apps/ctx-copilot/webapp/service/scope-filter.js` (**NOVO** — cascata como funções puras), `apps/ctx-copilot/webapp/controller/Copilot.controller.js`, `apps/ctx-copilot/webapp/view/Copilot.view.xml`, `apps/ctx-copilot/webapp/i18n/i18n*.properties`, `apps/ctx-copilot/webapp/css/style.css` (classes dos cards de sugestão e alturas elásticas), `apps/ctx-onboarding/webapp/controller/Wizard.controller.js` (frente E — o polling da primeira varredura), `tools/test-verbos-runtime.js` (dublê do paginador vira módulo REAL + casos novos), `tools/check-paging-callsites.js` (**NOVO** — a guarda executável que fecha a classe do defeito nos 9 apps), `package.json` (os dois tools novos na cadeia `check:front`), rebuild do `dist/` dos apps tocados

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Diretriz do operador (2026-09-04): o escopo é em CASCATA** — Sistema filtra a lista de conectores, conector filtra a lista de matrizes; matriz solta ao lado de conector "não tem cabimento" | Seletores dependentes com limpeza de filho inválido; matriz relaciona-se ao conector por **tipo** (`connectorType`), não por instância — a cascata espelha o dado real, nunca inventa vínculo |
| P2 | **Diretriz do operador (2026-09-04): "(qualquer)" vira "Todos"** | `scopeAny=Todos` / `All` nos dois bundles; a semântica (item `key=""` = sem recorte naquele eixo) não muda |
| P3 | **Diretriz do operador (2026-09-04): o `admin_matrix` do Sentinel é o modelo de qualidade de front-end** (instruções, minimalismo, padrão de linguagem — app já revisado com usuários) | §9.4 adota os padrões nomeados dele: ComboBox com filtro *contains*, faixa de filtros `HBox wrap` com Label acima do campo, canais de instrução restritos (MessageStrip de pré-condição, `noDataText` que nomeia o escopo, placeholder só em campo livre, tooltip só em ícone/abreviação), moldes de texto (§9.6) |
| P4 | **Pergunta de cadastro do recorte é pergunta legítima do produto** (reporte do operador: "pode listar os sistemas configurados?" recebeu "fora do escopo") | Vista `inventory` na allowlist; a resposta atual era HONESTA — o gap é de capacidade, não de correção — e a solução segue a fronteira em três da IA-F1c: executor primeiro, planner só aceita o que o executor executa, nota tipada chega ao modelo |
| P5 | **O contrato do `shared/odata-paging` não afrouxa**: `$top` continua proibido no paginador | A lista de conversas ganha um verbo de leitura de PÁGINA ÚNICA na camada `Api` — a guarda do paginador fica intacta e continua protegendo as leituras de coleção inteira |
| P6 | **As decisões da IA-F1c permanecem** (ADR-0038): escopo congela na criação, idioma da sessão, texto do usuário é dado, geração sem efeito de estado, erro do servidor verbatim | Nenhuma frente deste PLAN toca esses contratos; o refino é de superfície e de allowlist |
| P7 | **Ids de prompt são imutáveis** (IA-F1, master §11.1) | Capacidade nova anunciada ao planner = `plan-analysis.v2` (arquivo novo); editar o v1 é proibido. O prompt da RESPOSTA (`chat-scoped.v1`) não muda: o bloco de inventário sai no formato de evidência rotulada que ele já consome |
| P8 | **Diretriz do operador (2026-09-06): as sugestões do estado vazio viram CARDS abaixo do campo de pergunta**, no molde do Open WebUI — título em destaque + detalhe em tom apagado, lista vertical; clicar PREENCHE o campo e o usuário edita antes de enviar | O card nunca envia (a sugestão é do produto, a pergunta é do usuário — regra que `onSuggestion` já cumpre); a lista ganha a pergunta de inventário em PRIMEIRO lugar — é a capacidade nova, e ninguém descobre sozinho que pode pedi-la (o mesmo argumento que pôs as analíticas nas sugestões) |
| P9 | **Diretriz do operador (2026-09-06): a auditoria de front-end de 2026-09-06 é absorvida por esta entrega** naquilo que toca as linhas dela — o mesmo `$top` no `ctx-onboarding` (mesma raiz da frente A) e os três achados de `ctx-copilot` que colidem com o que estas frentes reescrevem | Frente (E) com o call site do `_pollOnce`, a guarda executável que a auditoria pede, o aviso de escopo congelado que hoje é código morto e as alturas que cortam o painel em tela baixa. O que a auditoria levanta FORA dessas linhas (âncoras de agregação sem rótulo, achados dos outros apps) **não** entra: vira DT, com a frente dona nomeada |
| P10 | **Diretriz do operador (2026-09-06): o desenho do `$top` continua sendo o da opção A (§3.1)** — verbo de página única fora do paginador —, mesmo com a auditoria recomendando a opção B (remover o `$top` e paginar) | A auditoria mediu o SINTOMA em navegador e acertou a causa; a escolha entre A e B é de desenho e já estava decidida com o argumento de custo (navegação não é auditoria: 1 requisição de 50 linhas × até 20 páginas de 1000). `TC-CPR-1`/`TC-CPR-2` permanecem como escritos, e a frente E aplica a MESMA opção A no outro app (o `Api.read` do onboarding já é o verbo de página única de lá) |

---

## 1. Contexto

### 1.1 Estado atual

- **A lista de conversas não carrega.** `Copilot.controller.js:438` monta `AiConversations?$orderby=lastAt desc&$top=50` e envia por `Api.listAi` (`service/Api.js:242`), que delega ao paginador compartilhado — e `apps/shared/odata-paging.js:108-113` **rejeita `$top` por contrato** ("use paginação OU $top, nunca os dois"). No `onInit` a rejeição cai no `catch` (`Copilot.controller.js:252-259`): busy para, `loadError` acende, e o console mostra exatamente o erro reportado pelo operador. Depois de cada turno, `_afterTurn` (`:687`) relê a lista e a mesma rejeição vira MessageBox. O histórico EXISTE no servidor (`AiConversations`/`AiMessages` persistidas, projeção em `srv/ai-service.cds:193`) — a tela é que não consegue lê-lo.
- **Por que a suíte ficou verde:** o teste de runtime do shell substitui o paginador por um dublê que sempre resolve (`tools/test-verbos-runtime.js:3499` — `readAll: function () { return Promise.resolve({ rows: [], truncated: false }); }`). A guarda real nunca roda no teste — drift de contrato no STUB, o mesmo padrão já registrado em `docs/standards/pitfalls.md` pela IA-F1c.
- **Aviso `[FUTURE FATAL]` de `templateShareable`:** os três `HBox` de chips do transcript têm binding de `items` com template inline DENTRO do template clonado da lista (`Copilot.view.xml:391`, `:407`, `:420`) sem `templateShareable` declarado — o UI5 anuncia que isso vira erro fatal (vazamento de template / IDs duplicados) em versão futura.
- **Perguntas de cadastro não têm vista:** a allowlist `ANALYSIS_VIEWS` tem só `findings` (`srv/lib/ai/analysis-planner.js:140`) e `jobs` (`:161`); o executor re-valida contra o MESMO registry (`srv/lib/ai/context-builder-scoped.js:161`). "Quais sistemas estão configurados?" não é planejável, o planner degrada e a resposta diz — honestamente — que o escopo não inclui isso.
- **Seletores de escopo são três `Select` independentes** (`Copilot.view.xml:73-105`), populados por três leituras do `/main` (`Copilot.controller.js:353-378`); nada filtra nada, a opção vazia chama-se "(qualquer)" (`i18n/i18n.properties:48`), e os rótulos ficam ao lado do campo numa `Toolbar`.
- **Sugestões do estado vazio são chips numa linha ACIMA do transcript** (`Copilot.view.xml:278-292`, dentro do `chatEmpty`; `SUGGESTION_KEYS` em `Copilot.controller.js:92-99`, `_sugestoes` em `:325`, `onSuggestion` em `:700`): seis textos completos (`suggestion.*`), sem hierarquia título/detalhe, longe do campo que preenchem (`chatComposer`, `:445`); nenhuma leva à pergunta de inventário. O comportamento do clique — preencher `/chat/draft` e devolver o foco ao campo, nunca enviar — já é o que P8 pede e permanece.
- **O mesmo `$top` mata o polling do `ctx-onboarding`.** `_pollOnce` (`apps/ctx-onboarding/webapp/controller/Wizard.controller.js:1131`) monta `JobRuns?$top=1&$orderby=createdAt desc…` e chama `Api.list`, que também delega ao paginador; a rejeição cai no `then(null, …)` de `:1172-1182`, que trata tudo o que não é 401/403 como soluço de rede e **devolve `false` — o laço reagenda para sempre**. Medido em navegador: `_pollOnce()` → `{"resolveu":false,"ms":0,"status":""}` e **zero requisições OData em 14 s** de "rodando"; o assistente fica em "Aguardando o agendamento da varredura…" indefinidamente. A promessa "do zero à primeira varredura" nunca fecha. O `Api.count` do mesmo controller (`:1188`, `:1190`) usa `$top=1` e **funciona**, porque vai pelo `send` direto — é a prova de que o defeito é do roteamento pelo paginador, não do `$top`.
- **O aviso de escopo congelado é código morto.** Os três seletores têm `enabled="{= !${ui>/scopeFrozen} }"` (`Copilot.view.xml:80,91,102`) e o `onScopeChange` (`:411-416`) mostra `msgScopeFrozen` num toast — mas **campo desabilitado não emite `change`**: medido, clicar com a conversa em curso dá `toast: 0`. A chave `i18n:54` nunca chega ao usuário, que fica sem saber por que não consegue trocar o recorte.
- **Alturas fixas cortam o painel em tela baixa.** `masterScroll` tem `height="24rem"` (`Copilot.view.xml:163`) e `transcriptScroll` `height="28rem"` (`:291`). Medido em 1600×1000: 322 px de vazio na lista e `statsPanel.top: 900` de 1000; em laptop 1366×768 o painel Desempenho cai fora da área visível.
- **O caminho do transcript nunca executou em produção.** `onSelectConversation` (`:473-498`) e `_loadTranscript` (`:525-560`) só são alcançáveis pela lista de conversas — que é justamente o que a frente (A) conserta. As leituras em si respondem 200 e o casamento trace↔mensagem está correto; o que falta é exercício real.
- **Ruído de console sem ação:** o aviso `Permissions policy violation: unload` vem do core do UI5 (`ResizeHandler`), não do app — fica fora do escopo por não ser endereçável aqui.

### 1.2 Problema

(a) O app está **quebrado em produção** — sem lista de conversas, sem histórico após reload, uma caixa de erro por turno — por um defeito que o dublê de teste mascarou. (b) O aviso de template é uma **bomba armada** para o próximo upgrade de UI5. (c) O copiloto **não responde a pergunta mais básica de contexto** que um usuário faz no primeiro contato ("o que existe configurado aqui?"). (d) A escolha de escopo **permite combinações sem sentido** (matriz de um conector, fonte de outro sistema) e divergiu do padrão de qualidade de front-end que a MAV já validou com usuários no Sentinel. (e) As sugestões do estado vazio ficam **longe do campo que preenchem**, sem hierarquia visual, e **não anunciam a pergunta de inventário** — a vista nova (B) nasceria invisível para quem chega. (f) A **mesma causa da (a)** deixa o assistente de onboarding em espera eterna, e **nada impede a terceira ocorrência**: o defeito é de CONTRATO entre camadas (URL com `$top` entregue a um verbo que a recusa), e nenhuma guarda o vê. (g) Duas telas do copiloto **mentem por omissão**: a que não diz por que o recorte não muda, e a que esconde o painel de custo em tela baixa.

### 1.3 Objetivo (verificável)

No DEV (standalone e Work Zone):

1. Recarregar o app com conversas existentes → a lista aparece ordenada por `lastAt desc`, sem erro no console; abrir uma conversa remonta o transcript; enviar um turno **não** abre MessageBox de erro de paginação.
2. Console sem o aviso `[FUTURE FATAL] ... templateShareable` ao renderizar transcript com chips.
3. Pergunta "quais sistemas estão configurados?" numa conversa sem escopo → resposta lista os sistemas do tenant por NOME, com âncoras `system:<uuid>` conferidas, `plannerOutcome: PLANNED` e `plan.view: 'inventory'` no trace (SQL bruto).
4. Selecionar um Sistema → o ComboBox de Conector passa a listar só as fontes daquele sistema; selecionar um Conector → o de Matriz lista só matrizes compatíveis por tipo; seleção de filho que ficou inválida é limpa; "Todos" é o texto da opção vazia dos três.
5. `node tools/test-verbos-runtime.js` verde **com o módulo real** de `odata-paging` carregado (o caso que reproduzia o defeito falha na versão atual do app e passa na corrigida).
6. Estado vazio: ABAIXO do campo de pergunta aparece a lista de cards (título + detalhe), com **"O que está configurado — sistemas, conectores e matrizes deste recorte"** em primeiro; clicar num card preenche o campo com a pergunta completa, o campo continua editável e nada é enviado; com a conversa em curso os cards somem (os `followUps` de cada resposta assumem o papel).
7. No `ctx-onboarding`, concluir o assistente e ligar o monitoramento → o polling **emite requisição** a cada ciclo (visível na aba Rede) e o passo 6 sai de "Aguardando o agendamento da varredura…" para o estado real do job; falha de contrato (erro sem `status`) **para o laço e aparece**, em vez de reagendar em silêncio.
8. `node tools/check-paging-callsites.js` verde, e vermelho quando qualquer app volta a entregar URL com `$top` a um verbo que delega ao paginador (provado por mutação nos dois call sites históricos).
9. Com a conversa em curso, o usuário **lê** por que o recorte não muda; e em viewport de 1366×768 o painel Desempenho fica dentro da área visível, com a lista e o transcript encolhendo em vez de empurrá-lo para fora.

---

## 2. Modelo de dados

**Sem schema change.** As três listas da cascata e o inventário leem entidades existentes.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Systems` / `Sources` / `RuleMatrices` | **Existentes** | `db/schema.cds` (Sources `:172`, RuleMatrices `:285`); projeções em `srv/service.cds:37,68,93` — `Sources` expõe `system_ID` (projeção `*` menos `pushCredentialHash`) e `RuleMatrices` expõe `connectorType` |
| `RuleMatrices.connectorType` NULL-tolerante | **Existente** | `db/schema.cds:317-325` — filtro "só pula quando ambos os lados são conhecidos e diferem" (regra da M5, espelhada na cascata) |
| `AiConversations` (projeção com `systemName`/`sourceName`/`matrixName`) | **Existente** | `srv/ai-service.cds:193-201` |
| `ANALYSIS_VIEWS` (registry único planner⇄executor) | **Existente** | `srv/lib/ai/analysis-planner.js:140,161`; consumo no executor `srv/lib/ai/context-builder-scoped.js:161` |
| Vista `inventory` | **NOVA (criada neste PLAN)** | entrada no registry + executor próprio |
| `Api.pageAi` | **NOVA (criada neste PLAN)** | `apps/ctx-copilot/webapp/service/Api.js` |
| `scope-filter.js` | **NOVO (criado neste PLAN)** | `apps/ctx-copilot/webapp/service/scope-filter.js` (UMD, molde de `apps/shared/odata-paging.js:46-62`) |
| `plan-analysis.v2.md` | **NOVO (criado neste PLAN)** | `srv/ai/prompts/plan-analysis.v2.md`; v1 permanece byte a byte |

---

## 3. Arquitetura — decisões

### 3.1 Decisão central — como a lista de conversas volta a carregar

O desenho da IA-F1c está certo nos dois lados e errado na costura: a lista é NAVEGAÇÃO com teto deliberado (`CONVERSATIONS_TOP=50`, comentário em `Copilot.controller.js:77-83`), e o paginador proíbe `$top` para proteger leituras de coleção INTEIRA (`odata-paging.js:31-36`). O erro foi rotear a leitura de navegação pelo helper de auditoria.

| Critério | **A — verbo `pageAi` (página única pelo `send`)** ← escolhida | B — tirar o `$top` e paginar tudo | C — `fetch` cru fora da camada `Api` |
|---|---|---|---|
| Contrato do paginador | Intacto (P5) | Intacto | Intacto |
| Custo por carga | 1 requisição, 50 linhas | Até 20 páginas × 1000 linhas para uma lista de navegação | 1 requisição |
| Idioma/CSRF/erros | Herdados do `send` | Herdados | **Recriados à mão — o defeito que `http-lang` existe para fechar** |

**Opção B rejeitada:** navegação não é auditoria — quem audita lê o banco (decisão da IA-F1c que permanece).
**Opção C rejeitada:** 1 frase — é a cópia do helper recomeçando com outro nome (R1b do `check-http-lang`).
**Opção A escolhida:** `Api.pageAi(sPath)` faz UM `send` GET e devolve `{ rows }`; o contrato "com `$top` o CAP não emite `@odata.nextLink`; voltou cheia = há mais" fica documentado no verbo, e o sinal `aRows.length >= CONVERSATIONS_TOP` que o controller já usa (`:456`) continua sendo a evidência honesta que acende o aviso de truncamento. **Invariante que a protege:** o dublê do paginador no teste de runtime é substituído pelo módulo REAL (§4.4) — a guarda do `$top` passa a rodar no teste, e a regressão que reintroduzir `$top` num `listAi` reprova.

### 3.2 Vista `inventory` — executor primeiro, planner depois, nota ao modelo

| Critério | **A — vista nova no registry** ← escolhida | B — inventário no retrato padrão de todo turno | C — manter "fora do escopo" |
|---|---|---|---|
| Custo por turno | Paga só quando a pergunta é de inventário | Todo turno arrasta cadastro que ninguém pediu (tokens) | Zero |
| Honestidade da resposta | Evidência calculada + âncoras conferidas | Evidência presente mas não pedida | Resposta correta, produto incapaz |

**Opção B rejeitada:** infla o contexto de TODOS os turnos para servir uma classe de pergunta.
**Opção C rejeitada:** o produto TEM o dado e a pergunta é a primeira que um usuário faz.
**Opção A escolhida**, com a fronteira em três da IA-F1c (lição registrada no fecho do PLAN dela): (1) o **executor** nasce primeiro e é a fonte da verdade do que a vista devolve; (2) o **planner** só aceita a vista com o shape que o executor executa — na v1 da vista: **sem período, sem comparação, sem groupBy, sem filtros, métrica única `count`**; pedido que extrapola (ex.: "sistemas criados este mês") degrada para a vista inteira **com nota tipada** que chega ao modelo, obrigado a declarar a lacuna; (3) a bateria de **paridade existente itera as próprias allowlists** (`test/lib/test-ia-conversa.js:1785,1848` — asserções anti-vácuo), então a vista nova entra na varredura sem caso escrito à mão. Escopo intersecta como teto (ADR-0038 r.6): conversa com escopo de sistema X inventaria X e as fontes dele, nunca o tenant inteiro.

### 3.3 Cascata client-side sobre as listas já carregadas

As três listas já vêm inteiras numa leitura cada (`_loadScopeLists`). A cascata é **filtragem em memória** — o padrão do `RuleBuilder` do Sentinel (cache da lista completa; o filho é bindado a um array derivado que o handler troca) — e não releitura com `$filter` por troca de pai: recarregar pagaria rede a cada clique sem ganho, e a base de dados da tela não muda entre cliques. Regras do filtro (funções puras em `scope-filter.js`, testáveis em node):

- **Sistema filtra Conector:** fonte aparece se `!sistemaSelecionado || fonte.systemId === sistemaSelecionado`. Fonte sem sistema (desanexada) aparece só em "Todos".
- **Conector filtra Matriz por TIPO** (única relação real entre eles): com conector selecionado, matriz aparece se `!fonte.connectorType || !matriz.connectorType || iguais` — a MESMA tolerância a NULL do motor (`db/schema.cds:317-325`). Sistema **não** filtra matriz diretamente: não existe vínculo matriz↔sistema no modelo, e a cascata não inventa um.
- **Troca de pai limpa filho inválido e preserva o válido** (padrão `DigestJobs` do Sentinel): a key anterior só sobrevive se ainda existir na lista filtrada.

### 3.4 ComboBox com filtro *contains* no lugar de `Select`

Num tenant real as listas crescem; o Sentinel resolveu isso trocando o filtro default (*startsWith*) por *contains* case-insensitive em todos os ComboBoxes (`sentinel-shell/apps/admin_matrix/webapp/controller/BaseController.ts:231-266`). Os três seletores viram `ComboBox` com essa função de filtro. Guarda da norma "campo de escolha não aceita texto livre" (lista de qualidade do shell, §10): no `change`, texto sem item correspondente **limpa a seleção** — digitação nunca vira valor de escopo.

### 3.5 Sugestões como cards abaixo do campo de pergunta (P8)

| Critério | **A — lista de cards sob o `chatComposer`** ← escolhida | B — manter os chips acima do transcript e só somar a de inventário | C — `GenericTile` em grade |
|---|---|---|---|
| Diretriz P8 (abaixo do campo; título + detalhe) | Cumpre: `List` vertical logo abaixo do campo, cada item com dois textos | Não cumpre: longe do campo, sem hierarquia | Cumpre a hierarquia, não a posição natural (grade de tiles é linguagem de launchpad) |
| Acessibilidade e teclado | `role="list"`/`listitem` e navegação por setas de graça — a mesma razão pela qual o transcript é `List` | Botões: ok | Tiles: ok, mas tamanho fixo corta o detalhe |
| Contrato do clique | `onSuggestion` inalterado (lê `text`; preenche, nunca envia) | Inalterado | Inalterado |

**Opção B rejeitada:** não cumpre a diretriz — o usuário lê a sugestão num lugar e digita noutro.
**Opção C rejeitada:** tile tem tamanho fixo e visual de launchpad; numa coluna de conversa quebra a leitura e trunca o detalhe.
**Opção A escolhida:** `sap.m.List` com `CustomListItem type="Active"` (título em `Text` com peso, detalhe em `Text` apagado), visível só enquanto a conversa não tem turnos — depois os `followUps` de cada resposta assumem.

> **Refinamento do operador (2026-09-07, após ver em tela):** o trilho é **horizontal e arrastável**, não uma pilha vertical. Sete cards empilhados empurravam o resto da página para baixo — e, com a FlexBox quebrada em janela estreita, levavam o painel Desempenho junto. Cada item mantém **título + detalhe** (a explicação visível é o que separa o card do chip), e o bloco inteiro passa a custar a altura de UM card. A `List` permanece como controle — é ela que dá `role="list"`, navegação por teclado e o `press` por item; o que muda é a direção, no CSS. O corte por linha (`line-clamp`) mantém os cards da mesma altura: sem ele, títulos de comprimentos diferentes serrilham o trilho e a linha horizontal parece defeito. Modelo de dados de cada sugestão: `{ key, title, hint, text }` — `text` é a pergunta COMPLETA (as chaves `suggestion.<k>` existentes, o que entra no campo); `title`/`hint` são chaves novas `suggestion.<k>.title`/`.hint`. Sete sugestões: as seis atuais mais `inventory`, em primeiro lugar.

### 3.6 Frente E — o mesmo `$top` no `ctx-onboarding`, e a guarda que fecha a classe

A frente (A) conserta UM call site de um defeito que tem DOIS, e a causa não é do app: é de contrato entre camadas — uma URL com `$top` entregue a um verbo que a recusa por construção. Fechar só o do copiloto deixaria o assistente de onboarding em espera eterna e nada impediria a terceira ocorrência.

| Critério | **A — `Api.read` no call site + guarda executável** ← escolhida | B — remover o `$top` e paginar (recomendação da auditoria) | C — afrouxar o paginador para aceitar `$top` |
|---|---|---|---|
| Custo da leitura | 1 requisição, 1 linha — é o que a pergunta pede ("qual é o último job?") | até 20 páginas × 1000 linhas para achar 1 linha | 1 requisição |
| Contrato do paginador | Intacto (P5) | Intacto | **Destruído**: volta o defeito silencioso que ele existe para impedir |
| Simetria com a frente (A) | Mesma opção A dos dois lados; `Api.read` do onboarding **já é** o verbo de página única de lá | Desenhos divergentes para a mesma causa em dois apps | — |
| Impede a 3ª ocorrência | Sim — a guarda vê o call site | Não | Não |

**Opção B rejeitada** (P10): resolve o sintoma pagando paginação para ler UMA linha, e faria os dois apps divergirem no desenho da mesma correção.
**Opção C rejeitada** em 1 frase: é desfazer a guarda que revelou os dois defeitos.
**Opção A escolhida:** `_pollOnce` passa a usar `Api.read` (GET cru pelo `send`, o irmão exato do `pageAi`) e desembrulha `value`; o `$top=1` permanece, porque é ele que torna a leitura barata. Junto, duas coisas que a auditoria pede e que valem mais que o conserto:

1. **Erro sem `status` não é soluço de rede.** O `then(null, …)` do polling devolve `false` para tudo que não é 401/403, e por isso um defeito de programação vira laço infinito silencioso. Rejeição local (do paginador, um `TypeError`) chega **sem** `status` — o erro de rede legítimo carrega `status: 0`. A distinção existe no contrato de erro do shell e passa a parar o laço, soltar o busy e mostrar o erro.
2. **`tools/check-paging-callsites.js`** — guarda estática, no molde de `check-ux.js` (coletar/verificar puros, anti-vacuidade, self-test por mutação): nenhum literal de URL com `$top` pode ser argumento de um verbo que delega ao paginador (`Api.list`, `Api.listAi`, `callFunction`), em nenhum dos 9 apps. É o que transforma "corrigimos os dois" em "não volta".

### 3.6b O botão de enviar vive DENTRO da caixa (refinamento do operador, 2026-09-07)

Com o botão numa segunda coluna de FlexBox ao lado do campo, duas coisas foram observadas em tela: ele **roubava largura** da caixa de texto e, com o campo crescendo (`growing`), **descolava da base** — o desalinhamento reportado. A posição passa a ser do CSS: o composer vira o contexto (`position: relative`) e o botão um filho absoluto no canto inferior direito, no padrão de chat que o operador escolheu.

Duas consequências que precisam de guarda: o campo reserva à direita a área do botão (`padding-right`), senão a última linha digitada corre por baixo do ícone e o texto some; e o botão perde o rótulo textual, então o `i18n>btnSend` migra para `tooltip` — botão-ícone sem nome acessível é defeito de acessibilidade, e a chave permanece em uso (não vira órfã).

### 3.7 Dois achados de UX que colidem com as linhas desta entrega

Absorvidos por P9 porque a frente (C) reescreve exatamente estas linhas; fora deles, a auditoria vira DT.

- **O aviso de escopo congelado precisa de um canal que exista.** `enabled=false` não emite `change`, então o toast do `onScopeChange` é inalcançável por construção — não é bug de texto, é canal errado. A mensagem passa para um `MessageStrip` com `visible="{ui>/scopeFrozen}"` acima da faixa de escopo: é pré-condição do que o usuário pode fazer ali, que é exatamente o uso que a lista de qualidade do shell reserva ao MessageStrip. O `onScopeChange` perde o ramo morto e fica só com a cascata.
- **Altura elástica sem risco de tela vazia.** Trocar `height` fixo por `height="100%"` numa FlexBox é o caminho conhecido para o defeito de altura zero (tela em branco sem erro). A correção é por **teto relativo à viewport no CSS** — `max-height: min(24rem, 38vh)` na lista e `min(28rem, 46vh)` no transcript, mantendo o `height` como piso —: encolhe onde falta espaço, nunca zera, e não mexe na cadeia de containers.

### 3.8 Frente F — a UNIQUE de cache que alcança o chat (defeito de schema, detonado pela vista nova)

`AiTraces` carregava `@assert.unique.cache: [finding, promptId, promptVersion, contextHash, locale]`, e o comentário ao lado isentava os traces de conversa dessa chave apoiado num nulo que o HANA trataria como distinto de qualquer outro. **A premissa é falsa no HANA**: medido no container do DEV, o INSERT de dois traces de chat com a mesma tupla devolve `code 301, Index(MAV_CONTEXT_AITRACES_CACHE), value=';11,chat-scoped;2,v1;64,…'` — o `;` inicial é o nulo participando da chave. A premissa vinha medida só no dialeto de teste, o único dos dois em que o nulo fica fora da comparação.

Como todo trace de chat tem `finding` NULL, dois turnos com o mesmo `contextHash`, prompt e idioma colidem: a transação do turno reverte inteira e o cliente recebe 409. O defeito é **pré-existente** (nasceu com a IA-F1c), mas era latente — as vistas de evento ancoram a janela em `nowMs`, então o hash muda a cada turno. **A vista `inventory` não tem `period`**: o hash dela é determinístico e permanente, e por isso a pergunta mais comum do produto passou a falhar a partir da segunda vez.

| Critério | **A — `cacheKey` como discriminador de regime** ← escolhida | B — trocar `finding` por `conversation` na chave | C — remover a constraint e deixar a dedup só no service | D — injetar tempo no hash do inventário |
|---|---|---|---|---|
| Resolve o 409 | Sim | **Não**: dois turnos da MESMA conversa com a mesma evidência voltam a colidir | Sim | Sim |
| Preserva o cache do `explainFinding` | Sim, chave idêntica à de hoje | Sim | Perde o árbitro de banco para dois cliques simultâneos no mesmo achado (2 gerações pagas) | Sim |
| Custo | Coluna nova, sem migração de dado | Coluna nenhuma | Nenhum | Nenhum |
| Efeito colateral | — | — | — | **Quebra o contrato de auditoria**: `contextHash` é a impressão digital da evidência, e há teste que trava sua estabilidade |

**Opção B rejeitada** porque não resolve: a colisão volta dentro da mesma conversa.
**Opção C rejeitada** por perder o árbitro de concorrência que a constraint dá de graça — a dedup do explain no service existe, mas não arbitra dois cliques simultâneos (ADR-0030: o caso concorrente é justamente o que a constraint cobre e a política não).
**Opção D rejeitada** com veemência: trataria o sintoma destruindo a propriedade que torna o trace auditável, e deixaria a bomba armada para a próxima vista determinística.
**Opção A escolhida:** `AiTraces` ganha `cacheKey : String(64)` **anulável**, que a UNIQUE passa a incluir **ao lado** de `contextHash` — não no lugar dele. O `explainFinding` grava `cacheKey = contextHash` — sua dedup fica **idêntica** à de hoje; o chat grava `cacheKey = <ID do próprio trace>`, único por construção, então **nunca** disputa a chave. O `contextHash` permanece intacto nas duas superfícies, como impressão digital da evidência.

**Por que a coluna ENTRA na chave em vez de substituir uma existente** (é o que torna o deploy único e seguro): o índice novo precisa ser um **refinamento** do que já vigora em cada container HDI. Acrescentar coluna a uma chave única só a enfraquece — toda linha que satisfaz `[finding, promptId, promptVersion, contextHash, locale]` satisfaz também a chave com `cacheKey` junto —, então o `CREATE UNIQUE INDEX` do upgrade sobe em **qualquer** assinante sem que ninguém precise inspecionar dado de tenant: a pré-condição da [ADR-0030](../../architecture/adr/ADR-0030-unicidade-de-identificadores-naturais-constraint-x-politica.md) ("nenhum tenant pode conter duplicata pré-existente quando a constraint entra") fica satisfeita por construção. Substituir `contextHash` por `cacheKey` daria chave incomparável com a atual: as linhas já gravadas ficam com `cacheKey` nulo e os traces de chat antigos — todos com `finding` nulo — colidiriam entre si **na criação do índice**, quebrando o upgrade do container do assinante. Pelo mesmo motivo a coluna nasce anulável e sem default: `not null` obrigaria um valor para as linhas antigas, e default constante seria chave **compartilhada** — o defeito de volta com outro nome. Preço assumido: para o `explainFinding` a chave carrega o mesmo valor duas vezes (direto e como `cacheKey`); redundância deliberada, que é o que compra o upgrade que não pode falhar. Efeito residual: uma linha legada (`cacheKey` nulo) e uma nova do mesmo achado e da mesma evidência podem coexistir sem violar o índice — inofensivo, porque o SELECT do cache encontra a legada **antes** de qualquer geração, e a linha nova nunca chega a ser escrita.

Junto, duas correções que a investigação mostrou serem inseparáveis:

1. **Parar de chamar UNIQUE desconhecida de concorrência.** O `catch` modela só as chaves `turno` e `ordem` e classifica todo o resto como "a conversa avançou" — foi essa mensagem que fez o diagnóstico caçar concorrência inexistente por horas, e é ela que instrui o usuário a repetir, pagando duas gerações por volta. Chave não modelada passa a subir como erro inesperado, **com o índice no log**. Invariante barata junto: com `conversaNova`, "ocupada" nunca pode ser verdadeiro — a conversa não existia e ninguém a disputou.
2. **Corrigir a premissa escrita, onde quer que ela esteja.** Ela afirmava o contrário do que o HANA faz, e texto assim reintroduz o defeito pela próxima pessoa — então o comentário do schema, o §6 do `07_IA_Copiloto.md` e a nota de modelo de dados do [PLAN da IA-F1c](PLAN_CTX_IA_CONVERSA.md) passam a descrever o mecanismo real (`cacheKey` isenta a conversa; o nulo não isenta ninguém). A armadilha em si entra em [`pitfalls.md` §3.1d](../../standards/pitfalls.md), ao lado de "HANA não compara NCLOB" — mesma família: verde no dialeto de teste, quebrado só em produção.

### 3.9 Diagrama

Layout no §9.4 (as mudanças visuais são a faixa de escopo, o aviso de escopo congelado e os cards de sugestão; o restante da tela permanece).

---

## 4. Implementação

### 4.1 `Api.pageAi` (shell — `service/Api.js`, NOVO)

```js
/**
 * UMA página de coleção do AiAssistService, com `$top` explícito — leitura de
 * NAVEGAÇÃO, em contraste com `listAi` (coleção INTEIRA, para dado que não
 * pode ser afirmado pela metade). Com `$top` o CAP não emite
 * `@odata.nextLink` (contrato do `shared/odata-paging`): "voltou cheia" é o
 * único sinal honesto de que há mais, e é o CHAMADOR quem o interpreta.
 * Passa pelo MESMO `send` — Accept-Language, CSRF e contrato de erro.
 */
pageAi: function (sPath) {
  return send(_sAi, "GET", sPath).then(function (oJson) {
    return { rows: (oJson && oJson.value) || [] };
  });
},
```

`_loadConversations` (`Copilot.controller.js:438-439`) troca `Api.listAi(sPath)` por `Api.pageAi(sPath)` e o `truncated` vira só `aRows.length >= CONVERSATIONS_TOP`; o comentário de `CONVERSATIONS_TOP` (`:77-83`) passa a nomear o verbo. `listAi` continua sendo o caminho do transcript (`_loadTranscript` — coleção inteira, sem `$top`, correto como está).

### 4.2 `templateShareable` (shell — `Copilot.view.xml:391,407,420`)

```xml
<!-- ANTES -->  <HBox id="turnPlanChips" wrap="Wrap" items="{ui>planChips}">
<!-- DEPOIS --> <HBox id="turnPlanChips" wrap="Wrap" items="{path: 'ui>planChips', templateShareable: false}">
```

Idem `turnAnchorChips` e `turnFollowChips`. (O `suggestionsBox` fica fora: não vive dentro de template clonado.)

### 4.3 Cascata (shell — `service/scope-filter.js` NOVO + controller + view)

UMD no molde de `odata-paging.js` (roda no browser e em node, sem runner):

```js
filtrarFontes(aFontes, sSistemaId)   // !sSistemaId ? todas : systemId === sSistemaId
filtrarMatrizes(aMatrizes, oFonte)   // sem fonte OU fonte sem tipo ? todas
                                     // : matriz sem tipo OU tipo igual
manterSelecao(aLinhas, sKey)         // sKey ainda existe na lista ? sKey : ""
```

Controller: `_loadScopeLists` guarda as listas completas (`/systemsAll`, `/sourcesAll`, `/matricesAll` — o `$select` de `Sources` ganha `system_ID`, o de `RuleMatrices` ganha `connectorType`) e deriva as visíveis; `onScopeChange` identifica o eixo alterado, re-deriva os filhos via `scope-filter` e aplica `manterSelecao` (o aviso de escopo congelado da linha `:412-415` permanece). View: os três `Select` viram `ComboBox` com `selectedKey`, filtro *contains* aplicado no `onInit` (§3.4) e validação de texto livre no `change`.

### 4.4 Dublê → módulo real (shell — `tools/test-verbos-runtime.js:3499`)

```js
// ANTES
"ctx-copilot/shared/odata-paging": { readAll: function () { return Promise.resolve({ rows: [], truncated: false }); } },
// DEPOIS — o módulo REAL: UMD carrega em node (tools/test-odata-paging.js:20 prova),
// e a guarda do $top volta a rodar onde o defeito nasceu.
"ctx-copilot/shared/odata-paging": require(path.join(ROOT, "apps", "shared", "odata-paging.js")),
```

Casos novos: `pageAi` com `$top` devolve `{rows}` sem tocar o paginador; `listAi` com `$top` continua rejeitando (guarda intacta — a mutação que reverter o §4.1 reprova aqui).

### 4.5 Vista `inventory` (backend — executor, planner, prompt)

- **Executor** (`context-builder-scoped.js`): três leituras no container do tenant intersectadas com o escopo da conversa — `Systems` (id, nome), `Sources` (id, rótulo = `destinationName` ou tipo push — o MESMO rótulo que o builder já usa, `srv/ai-service.cds:184-187`), `RuleMatrices` (id, nome, `connectorType`, ativa) — com **teto de 50 linhas por coleção + contagem total por `COUNT`** (linhas de exemplo declaram o universo, como nas vistas existentes). Âncoras `system:<uuid>` / `source:<uuid>` / `matrix:<uuid>` somadas às `CITABLE_IDS` do turno. Escopo com sistema definido inventaria aquele sistema e as fontes dele; com fonte/matriz definida, idem.
- **Planner** (`analysis-planner.js`): entrada `inventory` no `ANALYSIS_VIEWS` com o shape EXATO do §3.2 (nada além de `count`); campo não suportado vira nota tipada + degrade para a vista inteira — o mecanismo de notas existente.
- **Prompt**: `plan-analysis.v2.md` descreve a vista e quando usá-la ("pergunta sobre o que existe configurado no recorte"); `prompt-registry.js` registra o v2; o v1 não é tocado. `chat-scoped.v1` não muda (P7). O cache de `explainFinding` não é afetado (chave por prompt do explain, intocado); turnos de conversa não são cacheados — o bump não custa nada.
- **i18n do app**: chave `analysisView.inventory` (pt "Inventário", en "Inventory") para o chip "Análise aplicada".

### 4.6 Revisão textual e da faixa de escopo (shell — view + i18n)

- `scopeAny=Todos` / `All` (`i18n.properties:48`, `i18n_en.properties:38`).
- Faixa de escopo no molde do Sentinel: `HBox wrap="Wrap" alignItems="End"`, cada seletor num `VBox` com o `Label` ACIMA do campo; larguras fixas (`14rem`); botões "Nova conversa" e ajuda permanecem à direita.
- Auditoria dos textos contra os moldes do `admin_matrix` (§9.6): instrução no imperativo, botão no infinitivo, vazio como "Nenhum(a) X …" nomeando o escopo, tooltip só em ícone/abreviação/truncado. Os textos que já cumprem o contrato de erro (mensagem do servidor verbatim) **não** são reescritos — a auditoria cobre só texto de autoria do app.

### 4.7 Sugestões como cards (shell — controller, view, i18n, css)

- **Controller:** `SUGGESTION_KEYS` ganha `"suggestion.inventory"` como PRIMEIRO item; `_sugestoes()` devolve `{ key, title: _t(key + ".title"), hint: _t(key + ".hint"), text: _t(key) }`; `onSuggestion` continua lendo `text`.
- **View:** o `HBox id="suggestionsBox"` sai do `chatEmpty` (a `IllustratedMessage` fica); logo após o `chatComposer` e antes do `chatAiNotice` entra o bloco `suggestionsBlock` (`visible="{= !${ui>/chat/hasTurns} }"`): cabeçalho curto (`suggestionsTitle`, ícone `lightbulb`) + `List id="suggestionsList"` de `CustomListItem type="Active"` com `press=".onSuggestion"`, cada um com `Text` de título e `Text` de detalhe. Sem `AI.Read` o item nasce `Inactive` (mesma régua do `enabled` dos chips).
- **CSS:** `.ctxSuggestionCard`, `.ctxSuggestionTitle`, `.ctxSuggestionHint` em `css/style.css`, ao lado das classes de chip.
- **i18n:** 7 pares `suggestion.<k>.title`/`.hint` + `suggestion.inventory` (a pergunta completa) + `suggestionsTitle`, nos dois bundles; os seis textos completos atuais permanecem (o CP13 os assere por regex).

### 4.8 Frente E (shell — `ctx-onboarding` + guarda executável)

- **`Wizard.controller.js:1135`:** `Api.list(sJobPath)` → `Api.read(sJobPath)`, com `var aJobs = (oBody && oBody.value) || [];` e o comentário que diz por que NÃO é `Api.list` (o `$top=1` é deliberado — a pergunta é "qual é o último job?" — e o paginador o recusa por contrato; `Api.count` do mesmo controller já lê assim).
- **`Wizard.controller.js:1172-1182`:** antes do ramo 401/403, o ramo novo — erro **sem `status`** não veio do servidor nem da rede (`status: 0` é rede): é defeito de contrato, para o laço, solta o busy, acende `canCheck` e mostra o erro.
- **`tools/check-paging-callsites.js` (NOVO):** varre `apps/*/webapp/**/*.js` e examina o primeiro argumento de `Api.list(`/`Api.listAi(`/`callFunction(` em duas formas — literal com `$top` **e identificador cuja atribuição no mesmo arquivo monta a URL** —, falhando com arquivo:linha e verbo. A segunda forma é a que decide: os dois call sites históricos passavam variável, e uma guarda só de literal nasceria verde e inerte. Self-test por mutação (injeta o call site histórico dos dois apps e exige que a guarda morda) e anti-vacuidade (número de arquivos varridos > 0). Entra em `check:front` junto do `test-scope-filter.js`.

### 4.9 Os dois achados de UX (shell — view, controller, i18n, css)

- **Escopo congelado:** `MessageStrip id="stripScopeFrozen"` com `type="Information"`, `text="{i18n>msgScopeFrozen}"` e `visible="{ui>/scopeFrozen}"`, imediatamente acima da faixa de escopo; `onScopeChange` perde o ramo do toast (fica só a cascata) e a chave `msgScopeFrozen` continua valendo, agora num canal que o usuário alcança.
- **Alturas:** `masterScroll` e `transcriptScroll` mantêm o `height` atual como piso e ganham as classes `ctxCopilotMasterScroll` / `ctxCopilotTranscriptScroll`, com `max-height: min(24rem, 38vh)` e `min(28rem, 46vh)` em `css/style.css`, ao lado das classes que já governam a coluna mestre.

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Request/Ação | Esperado |
|---|---|---|---|---|
| TC-CPR-1 | happy path da página única | fetch dublê com 3 conversas | `Api.pageAi("AiConversations?...&$top=50")` | `{rows:[3]}`, 1 requisição, header `Accept-Language` presente |
| TC-CPR-2 | guarda do paginador intacta | módulo real de `odata-paging` | `Api.listAi("X?$top=5")` | rejeição com a mensagem do contrato (mutação: reverter §4.1 reprova) |
| TC-CPR-3 | cascata sistema→fonte | 2 sistemas, 3 fontes | `filtrarFontes(aFontes, "S1")` | só fontes de S1; fonte desanexada só em "Todos" |
| TC-CPR-4 | tolerância a NULL na matriz | fonte sem tipo; matriz sem tipo | `filtrarMatrizes(...)` | ambas as ausências mantêm a matriz (regra M5) |
| TC-CPR-5 | limpeza × preservação do filho | seleção válida e inválida | `manterSelecao` após troca de pai | válida sobrevive, inválida vira `""` |
| TC-CPR-6 | inventário planejado e executado | dublê LLM devolve `{view:'inventory'}` | turno "quais sistemas…" | `plannerOutcome: PLANNED`, evidência com nomes + contagens, âncoras ⊆ `CITABLE_IDS` |
| TC-CPR-7 | escopo é teto no inventário | conversa com escopo do sistema X | mesmo turno | sistema Y ausente da evidência (prova por ausência) |
| TC-CPR-8 | degrade com nota | dublê pede `inventory` com filtro/período | turno | nota tipada no trace + instrução de lacuna no prompt da resposta |
| TC-CPR-9 | retrocompatibilidade | pergunta de postura comum | turno | vista `findings` inalterada como default (`analysis-planner.js:191`) |
| TC-CPR-10 | paridade cobre a vista nova | — | bateria de paridade existente | contadores anti-vácuo sobem (≥ vistas×lados anteriores + inventory) |
| TC-CPR-12 | polling do onboarding volta a emitir | dublê de `Api` com `read` e `list` | `_pollOnce()` | a leitura sai por `Api.read` (nunca por `Api.list`), a URL preserva `$top=1`, e o job devolvido chega ao modelo |
| TC-CPR-13 | erro de contrato para o laço | dublê rejeita com erro SEM `status` | `_pollOnce()` | `running=false`, `canCheck=true`, erro reportado, promessa resolve `true` (laço encerrado); com `status: 0` (rede) o laço CONTINUA — a distinção é o caso |
| TC-CPR-14 | guarda de call site morde | `tools/check-paging-callsites.js` | self-test por mutação | verde no repo atual; vermelho ao reinjetar os dois call sites históricos **nas duas formas** — literal e por variável —, nomeando arquivo:linha e verbo |
| TC-CPR-11 | cards de sugestão | bundles reais pt/en | `_sugestoes()` + clique num card | 7 sugestões com `title`/`hint`/`text` do bundle, `inventory` em primeiro; `suggestionsList` ABAIXO de `chatComposer` na view e `suggestionsBox` ausente; o clique preenche `/chat/draft` com `text` (a pergunta completa), não com o título; nada enviado (`reg.turnos` vazio) |

### 5.2 Cadeia de observação — histórico de conversas e pergunta de inventário

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | App abre e lê a lista | `GET /ai/AiConversations?$orderby=lastAt desc&$top=50` → 200 com N linhas (aba Rede) | rejeição local sem request → regressão do §4.1 |
| 2 | **SQL bruto** — as conversas existem | `SELECT ID, TITLE, LASTAT FROM <container>_AICONVERSATIONS ORDER BY LASTAT DESC` → as mesmas N | banco vazio → problema é de persistência, não desta frente |
| 3 | UI renderiza | lista lateral com N itens, sem MessageBox após turno | itens ausentes com 200 no elo 1 → mapeamento no `_loadConversations` |
| 4 | Turno de inventário planeja | `SELECT PLAN, PLANNEROUTCOME FROM <container>_AITRACES` do turno → `view:'inventory'`, `PLANNED` | `FALLBACK` → planner não recebeu/recusou a vista (prompt v2 ou registry) |
| 5 | Resposta cita o cadastro | bolha lista nomes reais; chips "Fontes citadas" com `system:<uuid>` | nomes certos sem âncora → executor não somou às `CITABLE_IDS` |
| 6 | Estado vazio oferece o inventário | cards abaixo do campo; clicar em "O que está configurado" preenche o campo com a pergunta completa e nada é enviado | card ausente → `SUGGESTION_KEYS`/bundle; campo preenchido com o TÍTULO → `onSuggestion` lendo o campo errado |
| 7 | **Transcript exercitado de verdade** (A7 da auditoria: este caminho nunca rodou em produção) | clicar numa conversa da lista → bolhas na ordem, chips de análise, chips de fontes, ressalva de resposta cortada quando houver, painel Desempenho com os números daquela conversa | transcript vazio com 200 nas duas leituras → mapeamento em `_loadTranscript`; chips ausentes → casamento por `traceId` |
| 8 | Polling do onboarding | aba Rede mostra `GET JobRuns?$top=1…` a cada ciclo; o passo 6 sai de "Aguardando o agendamento da varredura…" | zero requisição → o call site voltou ao `Api.list` |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Módulo real no teste de runtime muda o comportamento de OUTROS casos que dependiam do dublê permissivo | casos verdes hoje reprovarem | rodar a suíte inteira na ETAPA do §4.4 e corrigir os casos — reprovar ali é o teste fazendo o trabalho que o dublê impedia |
| R2 | ComboBox aceita texto livre como valor | escopo fantasma na criação da conversa | validação no `change` (§3.4) + caso de verbo no runtime-test; quem barra de verdade continua sendo o servidor (`ai_scope_not_found`) |
| R3 | Matriz de tipo NULL aparece sob qualquer conector | usuário estranhar a lista "grande demais" | aceito — espelha a regra do motor; esconder aqui divergiria da avaliação real |
| R4 | Vista `inventory` crescer por pedido ("filtra por status") sem o executor acompanhar | a mentira coerente da IA-F1c de volta | shape mínimo fechado no §3.2; paridade itera as allowlists; extensão futura = executor primeiro, de novo |
| R5 | Editar `webapp/` e esquecer o rebuild do `dist/` | correção "entregue" sem efeito no deployado | etapa explícita de rebuild no §8 + verificação de recência no §9.8 |
| R6 | Drift pt/en nos bundles | chave nova só num idioma | auditoria §4.6 fecha com diff de CHAVES entre os dois arquivos |
| R7 | Card sem `type="Active"` não recebe clique nem foco de teclado | sugestão visível e morta | `type` amarrado ao modelo (`Active`/`Inactive` por `canUseAi`) + TC-CPR-11 clica pelo mesmo caminho do handler |
| R8 | Sessão paralela editando o mesmo shell sobrescreve a entrega (aconteceu em 2026-09-06: as frentes A e C foram revertidas no meio da execução) | trabalho perdido em silêncio, e pior — metade aplicada | medir o estado com `grep` ANTES e DEPOIS de cada etapa do shell; a entrega só fecha com a bateria de guardas verde no estado final, nunca com o relato de quem editou |
| R9 | `max-height` relativo à viewport encolhe demais em janela muito baixa e o transcript vira uma fresta | leitura da conversa piora onde deveria melhorar | o `height` atual permanece como piso e o teto é `min(...)`; a verificação de tela mede 1366×768 E 1600×1000, e o critério é o painel Desempenho visível SEM o transcript perder o último turno |

---

## 7. Checklist

- [ ] `grep -n "pageAi" apps/ctx-copilot/webapp/service/Api.js` → definição; `grep -n "listAi(sPath)" .../Copilot.controller.js` → só no transcript (call site + guarda: §4.1 dos dois lados)
- [ ] `grep -n '\$top' apps/ctx-copilot/webapp/controller/Copilot.controller.js` → apenas na URL passada a `pageAi`
- [ ] `grep -c "templateShareable: false" apps/ctx-copilot/webapp/view/Copilot.view.xml` → 3
- [ ] `grep -n "scopeAny" apps/ctx-copilot/webapp/i18n/i18n.properties i18n_en.properties` → `Todos` / `All`
- [ ] `grep -c "^suggestion\.inventory" apps/ctx-copilot/webapp/i18n/i18n.properties i18n_en.properties` → 3 em cada (texto, `.title`, `.hint`); `grep -n '"suggestion.inventory"' apps/ctx-copilot/webapp/controller/Copilot.controller.js` → primeiro item de `SUGGESTION_KEYS`
- [ ] `grep -n 'id="chatComposer"\|id="suggestionsList"' apps/ctx-copilot/webapp/view/Copilot.view.xml` → `chatComposer` numa linha MENOR que `suggestionsList`; `grep -c 'id="suggestionsBox"'` → 0
- [ ] `grep -n "readAll: function" tools/test-verbos-runtime.js` → 0 (dublê do paginador removido)
- [ ] `grep -n "Api.list(sJobPath)" apps/ctx-onboarding/webapp/controller/Wizard.controller.js` → 0; `grep -n "Api.read(sJobPath)" ...` → 1 (guarda + call site da frente E)
- [ ] `node tools/check-paging-callsites.js` → exit 0; `grep -o "node tools/check-paging-callsites.js" package.json` → 1 hit
- [ ] `grep -c 'id="stripScopeFrozen"' apps/ctx-copilot/webapp/view/Copilot.view.xml` → 1; `grep -c "msgScopeFrozen" apps/ctx-copilot/webapp/controller/Copilot.controller.js` → 0 (o toast morto saiu; a chave vive no strip)
- [ ] `grep -c "ctxCopilotMasterScroll\|ctxCopilotTranscriptScroll" apps/ctx-copilot/webapp/css/style.css` → 2
- [ ] `grep -n "inventory" srv/lib/ai/analysis-planner.js srv/lib/ai/context-builder-scoped.js` → registry E executor (guarda + call site)
- [ ] `grep -n "plan-analysis.v2" srv/lib/ai/prompt-registry.js` → 1 hit; `srv/ai/prompts/plan-analysis.v1.md` sem edição (imutabilidade — inspeção)
- [ ] `node --check` nos .js tocados; `node tools/test-verbos-runtime.js` e `node tools/test-app-url.js` verdes
- [ ] `npm test` (backend) sem regressão vs baseline 64 pass / 1 skip; `npm run lint` e `npm run lint:docs` exit 0
- [ ] `docs/api/07_IA_Copiloto.md` descreve a vista `inventory`; `docs/api/requests/ia.http` tem o exemplo de pergunta de inventário

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 1 | Frente A: `pageAi` + troca no controller + `templateShareable` (§4.1–4.2) | `Api.js`, `Copilot.controller.js`, `Copilot.view.xml` |
| 2 | Módulo real no teste + casos TC-CPR-1/2 (§4.4) — roda a suíte e absorve o R1 | `tools/test-verbos-runtime.js` |
| 3 | Frentes C e D: `scope-filter.js` + cascata + ComboBox + faixa + textos (§4.3, §4.6) e cards de sugestão (§4.7) | `scope-filter.js`, controller, view, `i18n*`, `css/style.css` |
| 4 | Casos TC-CPR-3/4/5 (funções puras em node) + TC-CPR-11 (runtime-test) | `tools/` (molde `test-odata-paging.js`), `tools/test-verbos-runtime.js` |
| 4b | Frentes E e os dois achados de UX (§4.8, §4.9) + TC-CPR-12/13/14 | `ctx-onboarding/.../Wizard.controller.js`, `tools/check-paging-callsites.js`, `ctx-copilot` (view/controller/css) |
| 5 | Frente B: executor → planner → prompt v2 → registry (§4.5, nesta ordem) | `context-builder-scoped.js`, `analysis-planner.js`, `srv/ai/prompts/`, `prompt-registry.js` |
| 6 | Casos TC-CPR-6..10 | `test/lib/test-ia-conversa.js` |
| 7 | Docs de API na mesma janela (§5.2 do guia) | `docs/api/07_IA_Copiloto.md`, `docs/api/requests/ia.http` |
| 8 | Rebuild do `dist/` do app; suítes + lints dos DOIS repos vs baseline | — |

---

## 9. Frontend — app UI5

### 9.1 Posicionamento

| Campo | Valor |
|---|---|
| **Shell** | `mav-context-engine-shell` (consumer) — o app `ctx-copilot` EXISTE; esta frente o refina |
| **Justificativa** | mesmo público (usuário do tenant com `AI.Read`), mesmos dados, mesmas 5 superfícies já integradas |
| **Serviços consumidos** | `odata/v4/main/` (seletores, papel Viewer) e `odata/v4/ai/` (chat, stats, projeções) — inalterados como bases |
| **Roles** | `Viewer` (seletores) e `AI.Read` (conversar/listar) — sem escopo novo |
| **App de referência** | **`admin_matrix` do Sentinel** (`sentinel-shell/apps/admin_matrix/`) como padrão de qualidade (P3); `ctx-admin` como molde estrutural local do shell |

### 9.2 Escopo do app

Refino da tela existente: cascata de escopo, textos, correções. **Fora de escopo:** streaming da resposta — DT registrada (`DT-CTX-AI-STREAMING-01`, CONSOLIDADA §20) com gatilho de medição; morada definitiva do copiloto — decisão adiada com sede na IA-F2 (PLAN da IA-F1 §3.5); supressão do aviso `unload` do core UI5 — não endereçável no app.

### 9.3 Integração com backend

Contratos em [docs/api/07_IA_Copiloto.md](../../api/07_IA_Copiloto.md); subset novo desta frente: `Sources` ganha `system_ID` e `RuleMatrices` ganha `connectorType` no `$select` dos seletores (ambos já expostos pela projeção — §2); `AiConversations` passa a ser lida por página única (§3.1). `chat` e `conversationStats` inalterados.

### 9.4 UX

```
┌ (MessageStrip "o recorte não muda" — só com a conversa em curso) ──────────────┐
├ Escopo ─────────────────────────────────────────────┬──────────────────────────┤
│ Sistema          Conector          Matriz           │ [Nova conversa]  [?]     │
│ [Todos      ▾]   [Todos      ▾]   [Todos      ▾]   │                          │
│  ComboBox contains; Sistema filtra Conector;         │                          │
│  Conector filtra Matriz por tipo; filho inválido     │                          │
│  é limpo; congelam com a conversa (inalterado)       │                          │
├ Conversas ───────────────┬ Conversa ────────────────────────────────────────────┤
│ lista + truncamento      │ transcript (bolhas, chips) — inalterado              │
│ Desempenho (colapsado)   │ campo de pergunta                                    │
│                          │ ▸ SUGESTÕES (só sem turnos): lista de cards abaixo   │
│                          │   do campo — título + detalhe; clicar preenche,      │
│                          │   nunca envia                                        │
│                          │ aviso de IA — inalterado                             │
└──────────────────────────┴──────────────────────────────────────────────────────┘
```

Padrões adotados do `admin_matrix` (P3): rótulo ACIMA do campo (`VBox` por filtro, `HBox wrap alignItems="End"`); ComboBox com filtro *contains* case-insensitive; larguras fixas nos filtros; canais de instrução restritos — MessageStrip só para pré-condição/erro, `noDataText` nomeando o escopo, placeholder só em campo livre (o do chat permanece), tooltip só em botão-ícone/abreviação. **Desvio deliberado mantido:** o estado vazio do chat continua com `IllustratedMessage` e sugestões — é superfície de conversa, e as sugestões são a "saída oferecida" que a lista de qualidade do shell (§8) exige; o Sentinel não tem tela análoga. As sugestões, porém, deixam a linha de chips acima do transcript e viram **cards abaixo do campo de pergunta** (P8, §3.5): título em destaque, detalhe em tom apagado, lista vertical no molde do Open WebUI.

### 9.5 Fluxo inicial do usuário

1. Carga do bundle e escopos do usuário (inalterado); 2. seletores carregam as três listas completas e derivam as visíveis (Todos/Todos/Todos); 3. lista de conversas carrega por `pageAi` — **este passo hoje falha e passa a funcionar**; 4. estado default: chat vazio com sugestões; abrir conversa congela e reflete o escopo dela nos ComboBoxes (inalterado).

### 9.6 Regras de negócio e textos

Ciclo de vida do escopo (congela no 1º turno), recusa `FILTERED` em 200, `ai_conversation_busy` como toast — inalterados (P6). Moldes de texto do Sentinel aplicados ao que é de autoria do app: instrução = imperativo + finalidade; botão = infinitivo curto; vazio = "Nenhum(a) X …" nomeando o escopo; confirmação = "Deseja …?" + consequência. Roles como hoje: `Viewer` vê seletores; `AI.Read` conversa; default seguro `canUseAi=false`; a UI esconde, o backend barra.

### 9.7 Arquivos e integração no shell

**Criar:** `webapp/service/scope-filter.js`, `tools/test-scope-filter.js` (ou casos no runtime-test), `tools/check-paging-callsites.js`. **Modificar:** `webapp/service/Api.js`, `webapp/controller/Copilot.controller.js`, `webapp/view/Copilot.view.xml`, `webapp/i18n/i18n.properties` + `i18n_en.properties`, `webapp/css/style.css`, `apps/ctx-onboarding/webapp/controller/Wizard.controller.js`, `tools/test-verbos-runtime.js`, `package.json`. **Sem mudança** em manifest, datasources, rotas, approuter, cdm/tile. **Rebuild do `dist/` é parte da entrega** (apps servem de artefato buildado — norma ui5-frontend).

### 9.8 Verificação do frontend

- [ ] Técnico: `grep` do §7 (pageAi, templateShareable ×3, scopeAny, dublê removido); ids novos sem colisão na view
- [ ] Integração: `dist/` do app mais novo que qualquer fonte de `webapp/` após o rebuild; `tools/check-urls` e `tools/check-http-lang` verdes
- [ ] Funcional: recarregar com conversas existentes → lista + transcript sem erro; turno sem MessageBox; cascata filtra e limpa; estado vazio mostra os cards abaixo do campo e o clique preenche sem enviar; pergunta de inventário responde com nomes e âncoras nas DUAS superfícies (standalone e Work Zone)
- [ ] Funcional (frentes absorvidas): o transcript exercitado à mão (A7 — clicar numa conversa e conferir bolhas/chips/âncoras/Desempenho); o aviso de escopo congelado VISÍVEL com a conversa em curso; o painel Desempenho dentro da área visível em 1366×768 sem o transcript perder o último turno; no `ctx-onboarding`, o polling emitindo requisição a cada ciclo
