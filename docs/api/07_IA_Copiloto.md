# 07 — Copiloto de IA

O `AiAssistService`: explicação de achado em linguagem natural, o Trace Store que registra como cada texto foi produzido e o contrato de skill publicado para canais de agente.

**Base:** `/ai` · **Autenticação:** XSUAA (token do assinante) · **Escopo:** `AI.Read` · **Frentes:** IA-F1 (explicação de achado) e IA-F1c (conversa por escopo, [ADR-0038](../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md)).

> **Serviço apartado de propósito.** Geração NÃO mora no `MainService`: o `AiAssistService` não tem nenhuma entidade gravável nem action que mude configuração, e o apartamento é verificável em revisão (master §11.1). Quando a agência chegar (IA-F4+), ela nasce no `RuleOpsService`, com Change Gate próprio. Conversa lê e explica — persistir a própria conversa é registro interno do serviço, não caminho de escrita para o cliente.

> **Caminho absoluto.** `@path: '/ai'` responde em `/ai`, não em `/odata/v4/ai` — mesma convenção do `/main`. Pelo shell, a URL é a convencional e o approuter reescreve.

---

## 1. Duas superfícies de geração, dois regimes

| Operação | Unidade | Grounding | Cacheável? |
|---|---|---|---|
| `explainFinding` (§2) | 1 achado → 1 explicação | o achado, a versão publicada da regra e o evento normalizado | **Sim** — o trace É o cache (§6) |
| `chat` (§3) | 1 turno de uma conversa persistida | o **escopo** da conversa, refinado pelo plano de análise validado do turno, mais a janela de histórico | **Não** — a janela de histórico muda a cada turno, então cache viraria mecanismo morto ([ADR-0038](../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md)) |
| `composeNarrative` (§12) | 1 recorte declarado (escopo + janela) → 1 narrativa | a evidência calculada do recorte **mais** a base regulatória do acervo do produto, recuperada por fundamentação documental | **Sim** — o recorte é declarado, não deduzido de pergunta livre, então a evidência é reproduzível e o trace volta a ser o cache (§12.3) |

As três compartilham tudo que é determinístico: montagem do contexto por código (§5), pseudonimização antes da inferência, política de modelo/filtro por operação no registry e registro no Trace Store (§8). O que muda é a unidade de auditoria — chamada avulsa contra conversa inteira.

## 2. `explainFinding` — explicar um achado

`POST /ai/explainFinding` · corpo `{ "finding": "<uuid>" }` · escopo `AI.Read`

Devolve a explicação do achado em linguagem natural, ancorada nos fatos do próprio achado.

```json
{ "content": "A regra 'Role collection criada' disparou porque…",
  "anchors": "[\"Role collection criada\", \"rolecollection.created\"]",
  "cached": false, "traceId": "…", "model": "gpt-4o-mini@2024-07-18",
  "outcome": "OK", "code": null, "message": null, "locale": "pt",
  "durationMs": 3412, "promptTokens": 700, "completionTokens": 120 }
```

*(exemplo ilustrativo)*

| Campo | Significado |
|---|---|
| `content` | O texto gerado. **Nulo** quando `outcome != 'OK'` |
| `anchors` | JSON array (serializado) dos fatos do contexto que a geração citou — o cliente faz `JSON.parse` |
| `cached` | `true` = veio do Trace Store, **sem chamada ao modelo e sem custo** (§6) |
| `outcome` | `OK` \| `FILTERED` (§7) |
| `truncated` | `true` = o modelo bateu no teto de saída e o texto está **incompleto**. É a ressalva declarada: a explicação não tem desfecho `UNREADABLE` — o texto é prosa, não envelope, e quem exibe mostra a ressalva junto dele |
| `code` / `message` | Preenchidos só em `FILTERED`: `ai_content_filtered` + texto pronto para exibir |
| `model` | Identidade `modelo@versão` da política da operação — e **parte da chave do cache** (§6) |
| `locale` | Idioma em que a explicação foi gerada — vem do request e é **parte da chave do cache** |
| `durationMs` / `promptTokens` / `completionTokens` | Régua de performance da chamada; `durationMs` é 0 em resposta cacheada |

Erros (envelope padrão — [00_Contrato_de_Erro.md](00_Contrato_de_Erro.md)): `entity_not_found_by_id` (404, achado inexistente ou de outro tenant), `ai_budget_exhausted` (429, teto de tokens do tenant — herdado da IA-F0), `ai_call_failed` (502), `ai_capability_disabled` (503, a capacidade `EXPLICAR_ACHADO` desligada por `AI_DISABLED_CAPABILITIES` — recusada antes de tudo, sem servir nem o cache).

**Assimetria declarada de âncoras.** As `anchors` desta operação seguem o protocolo v1 — o modelo devolve uma linha `ANCHORS` e o produto a lê como rótulos, sem conferir contra uma lista de ids citáveis. O `chat` usa o regime mais forte da §3.4. A assimetria é aceita e conhecida: `explainFinding` continua no contrato publicado (a IA-F7 o consome), e migra para o regime novo junto com a superfície de UI que voltar a exibi-lo.

## 3. `chat` — conversar sobre um recorte

`POST /ai/chat` · escopo `AI.Read`

```json
{ "conversation": null,
  "message": "Compare os achados críticos desta semana com a semana anterior.",
  "scope": { "system": "<uuid>", "source": null, "matrix": "<uuid>" },
  "clientTurnId": "11111111-1111-4111-8111-111111111111" }
```

*(exemplo ilustrativo — 1º turno: sem `conversation`, com `scope`)*

| Parâmetro | Obrigatório | Uso |
|---|---|---|
| `conversation` | não | Ausente = **cria** a conversa com o `scope` informado. Presente = continua a conversa existente |
| `message` | **sim** | A pergunta, texto livre. Acima de `AI_CHAT_INPUT_MAX_CHARS` → `ai_input_too_long` (400) antes de qualquer geração |
| `scope` | não | `{ system, source, matrix }`, todos opcionais e independentes; nenhum = tenant inteiro. **Ignorado quando `conversation` vem** — o escopo é imutável depois da criação (§3.1). O app `ctx-copilot` declara **`system` e `source`**; `matrix` continua parte do contrato e é honrado como teto em toda conversa que o tenha gravado ([ADR-0038](../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) r.1) — chave ausente e chave vazia são o mesmo caso para o servidor |
| `clientTurnId` | **sim** | UUID gerado pelo cliente **por envio** e reusado no retry — é a chave de idempotência do turno (§3.5) |
| `branchOf` | não | **Bifurcação** (§3.8): a conversa de origem cujo contexto esta conversa herda. Só no 1º turno; com `conversation` presente é ignorado, como o `scope`. Tem de existir e ser do mesmo dono — senão `ai_conversation_not_found` / `ai_conversation_forbidden`, e nada é criado |
| `branchContext` | não | O texto herdado, **exatamente como a tela o exibiu** (o `summary` de `prepareBranch`). Entrada do usuário: passa pela redação e pelo teto de 2.000 caracteres (`ai_branch_context_too_long`, 400). Só faz sentido com `branchOf` — sem origem validada, nada é gravado |

O idioma da resposta vem da sessão do usuário (`Accept-Language`, propagado pelo shell), nunca de opção dentro do chat nem da língua da PERGUNTA: conversa é diálogo na língua de trabalho de quem pergunta, e o turno registra em qual respondeu ([ADR-0038](../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) r.5). Consequência prática, e fonte recorrente de dúvida: com o launchpad em inglês, uma pergunta escrita em português é respondida em inglês — é o contrato, não defeito. O shell manda a língua **escolhida no UI5**, não a do navegador.

**Como a regra é honrada, e por que ela aparece duas vezes no prompt.** A instrução de língua é reafirmada no fim do bloco `# user`, imediatamente antes de o modelo escrever, e não só como regra do `# system`. Medido em 2026-09-28: só no `# system`, a resposta saía fora do idioma em **4 a 5 de 5** amostras; reafirmada no fim do `# user`, **0 de 5**. Na conversa a distância é maior que na narrativa — entre a regra e o ponto de escrita entram até 16 mensagens de histórico — e, pior, o histórico reapresenta as respostas anteriores verbatim: a primeira resposta que sai fora do idioma vira, em todo turno seguinte, um exemplo fora do idioma colado antes da pergunta nova, e a deriva deixa de ser aleatória para virar **estado da conversa**. Quem cobra a posição da instrução é `scripts/check-prompt-idioma.js`, na cadeia do `npm run lint`; quem cobra que o valor chega ao payload é a bancada, afirmando sobre o template enviado.

### 3.0 `ChatResult`, campo a campo

```json
{ "conversationId": "…", "title": null, "seq": 4,
  "content": "Nos últimos 7 dias houve 312 achados críticos, 37% acima…",
  "anchors": "[\"agg:criticality:CRITICAL\",\"series:current\",\"series:previous\"]",
  "outcome": "OK", "code": null, "message": null,
  "truncated": false, "model": "gpt-4o-mini@2024-07-18", "locale": "pt",
  "plan": "{\"view\":\"findings\",\"period\":{\"days\":7},\"comparisonPeriod\":…}",
  "plannerOutcome": "PLANNED",
  "followUps": "[\"Qual conector concentra os críticos?\"]",
  "replayed": false,
  "durationMs": 5120, "promptTokens": 1430, "completionTokens": 260 }
```

*(exemplo ilustrativo)*

| Campo | Significado |
|---|---|
| `conversationId` | A conversa — **devolvido inclusive no replay** do 1º turno, que é o único jeito de o cliente descobri-lo quando a primeira resposta se perdeu (§3.5) |
| `title` | O título da conversa — **preenchido só no turno que a CRIOU** (e no replay dele); `null` nos seguintes. Existe para o cabeçalho da tela mostrar o título gerado sem esperar a lista recarregar. Um `null` aqui significa **não mudou**, nunca "sem título": o cliente não pode apagar o que já exibe |
| `seq` | Posição na ordem total da conversa. Cada turno ocupa duas posições consecutivas em `AiMessages`: a pergunta do usuário e a resposta do assistente |
| `content` | O texto da resposta. **Nulo** quando `outcome != 'OK'` |
| `anchors` | JSON array (serializado) dos ids citáveis que a resposta usou — **já filtrados** contra a evidência do turno (§3.4) |
| `outcome` | `OK` \| `FILTERED` (§3.6) |
| `code` / `message` | Preenchidos só em `FILTERED`: `ai_chat_content_filtered` + texto pronto para exibir |
| `truncated` | `true` = o modelo bateu no teto de saída e o texto está **incompleto**. É ressalva sobre a resposta, não medida de custo: quem exibe mostra junto do texto |
| `model` / `locale` | Identidade `modelo@versão` da política da operação (do registry, nunca do request) e idioma em que respondeu |
| `plan` | O `AnalysisSpec` **aplicado** (JSON), depois da validação e da interseção com o escopo — é o que alimenta os chips "Análise aplicada". Nunca o que o modelo pediu: o que o produto executou (§3.2) |
| `plannerOutcome` | `PLANNED` \| `DEFAULT` \| `FALLBACK` (§3.2) |
| `followUps` | JSON array com até 3 sugestões de pergunta seguinte (≤80 chars cada), tratadas como texto |
| `replayed` | `true` = retry idempotente; este turno já existia e **nada foi gerado nem cobrado** (§3.5) |
| `durationMs` / `promptTokens` / `completionTokens` | Totais **do turno**: planner (incluindo uma retentativa quando necessária), resposta e título no primeiro turno. Até quatro gerações no primeiro turno e três nos seguintes; a régua soma o uso efetivo |

Um turno bem-sucedido persiste, atomicamente, duas `AiMessages` (usuário e assistente), um `AiTraces` atribuído à conversa e o incremento de `turns`/`lastAt` na conversa.

### 3.1 Os dois níveis de recorte — teto e lente

O **escopo da conversa** (`scope` na criação) é o TETO do que aquela conversa pode enxergar, e é **imutável** dali em diante ([ADR-0038](../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) r.1): trocar de recorte é abrir outra conversa, não reescrever o passado da atual — é isso que faz uma conversa ser uma unidade de auditoria em vez de um fio solto.

Os **filtros do turno** — derivados da pergunta pelo planner (§3.2) — são a lente dentro desse teto: eles **estreitam, nunca alargam**. O spec validado é ANDado com o escopo antes de qualquer consulta, então uma pergunta que aponta para fora do teto ("e o sistema X?" numa conversa escopada no sistema Y) não vaza: aquela faceta da evidência sai **vazia**, com uma nota estruturada, e o assistente responde honestamente que o recorte está fora do escopo desta conversa e sugere abrir outra. A garantia é da consulta, não da boa vontade do prompt.

> Escopo apagado depois (a `Source` ou a `RuleMatrix` foi removida) deixa a associação nula: a conversa continua legível e auditável, exibida como "(escopo removido)". Auditoria não pode quebrar porque um cadastro mudou.

### 3.2 O planner — a pergunta vira plano, o plano vira consulta

```text
pergunta (pseudonimizada) ─► copilot.plan ─► AnalysisSpec (JSON) ─► validação por allowlist
                                                                    ∧ interseção com o escopo
                                                                    ▼
                                          consultas determinísticas ─► evidência ─► copilot.chat
```

**O modelo nunca gera SQL nem CQN.** Ele devolve um plano declarativo — `{ view, period, comparisonPeriod?, filters[], groupBy[], metrics[], orderBy?, limit? }` — e quem decide se aquilo é executável é o perímetro, contra um registry fechado de vistas:

| Vista | Dimensões aceitas | Métricas |
|---|---|---|
| `findings` | `criticality`, `status`, `rule`, `matrix`, `source`, `system`, `day` + as chaves do catálogo de vocabulário | `count` |
| `jobs` | `kind`, `status`, `source`, `matrix`, `day` | `count`, `avgAttempts` |
| `inventory` | nenhuma — vista de **cadastro**: os sistemas, os conectores e as matrizes do recorte. Recorte pedido junto é descartado com nota `inventory_cut_unsupported`, uma por campo | `count` |

Campo, métrica ou agrupamento fora da vista é descartado; `period` e `limit` acima de `AI_CHAT_SPEC_MAX_DAYS`/`AI_CHAT_SPEC_MAX_ROWS` são **clampados** (o trace grava o aplicado, não o pedido). Valores de filtro chegam pseudonimizados — a pergunta vai ao planner com o mesmo HMAC da evidência — e são revertidos pelo dicionário do turno antes da consulta: o dado cru nunca sai do perímetro e o filtro mesmo assim funciona. Referência por nome ("a matriz LGPD") resolve por lookup determinístico dentro do tenant; ambígua ou inexistente vira nota de evidência, nunca chute.

**A vista de cadastro responde "o que existe configurado aqui?" e tem outro teto.** O único shape executável é `{"view":"inventory"}`, e o plano aplicado **não tem `period`**: a vista não olha janela nenhuma, e uma janela declarada viraria chip de período na tela para uma consulta que ninguém fez. Por isso período, comparação, filtro, agrupamento, ordenação e métrica diferente de `count` pedidos junto saem do plano e entram no contexto como nota — a resposta declara a lacuna antes do número, em vez de citar o cadastro inteiro como se fosse o do mês. O escopo da conversa continua sendo o TETO (§3.1): cada eixo restringe a coleção homônima à própria linha e atravessa para as outras duas **só pelo vínculo que existe no dado** — sistema → as fontes dele (sistema e matriz não têm vínculo, e o contexto diz isso na nota `inventory_matrices_not_linked_to_system`, em vez de filtrar por um vínculo imaginado); fonte → o sistema dela (fonte sem sistema deixa a lista de sistemas vazia, com `inventory_source_without_system`) e as matrizes compatíveis por tipo de conector; matriz → as fontes compatíveis por tipo e os sistemas alcançados por elas. Cada coleção volta com até 50 linhas (`INVENTORY_MAX_ROWS`, constante do produto — entra no hash do contexto, nunca vem de env) e o `COUNT` do universo ao lado, em `shown`/`total`: o número da resposta é o total, nunca o tamanho da lista (§3.3).

**A resposta nunca é bloqueada pelo planner** — o desfecho fica registrado, e é isso que `plannerOutcome` conta:

| `plannerOutcome` | O que aconteceu | O que o cliente faz |
|---|---|---|
| `PLANNED` | O plano foi validado e o recorte aplicado (período, comparação, filtros, agrupamento) | Exibe os chips "Análise aplicada" a partir do `plan` |
| `DEFAULT` | A pergunta não pedia recorte analítico ("como está?") — a evidência é o retrato padrão do escopo | Idem, com o recorte padrão |
| `FALLBACK` | O plano era inválido (JSON quebrado, vista desconhecida, plano inteiro fora da allowlist). A resposta **sai assim mesmo**, com o retrato padrão, e a degradação fica no trace | **Não exibe chips de análise** — a UI não finge um recorte que não houve |

O plano aplicado é persistido em `AiTraces.plan` por turno: a auditoria mostra o que FOI analisado, não o que o modelo quis analisar. Como o plano não é determinístico entre execuções da mesma pergunta, a reprodutibilidade vem do plano **gravado**, nunca da repetição da chamada.

### 3.3 Agregados são a conta; `examples` é ilustração

Todo número da resposta — contagem, ranking, delta entre janelas — vem de **consulta agregada no banco**. A comparação de períodos é a mesma consulta na janela deslocada, com as séries rotuladas `current`/`previous` e o delta calculado no perímetro. As linhas compactas que entram na evidência sob a chave `examples` (até `AI_CHAT_CONTEXT_MAX_FINDINGS`, com até `AI_CHAT_FINDING_ATTRS` atributos cada) existem para ilustrar e permitir drill-down — nunca como base de cálculo.

A distinção não é preciosismo. Num tenant com milhões de achados, pedir ao modelo que raciocine sobre uma amostra de 10 produz *"existem 10 falhas"* dito com total convicção — uma contagem errada indistinguível de uma certa. Por isso a defesa está na **estrutura** do contexto, e não só no texto do prompt: toda lista truncada declara o universo de onde saiu (`examples: 10 de 1.284`, `topRules: top 5 de 37`). A forma-alvo da resposta é "existem 1.284 falhas, 37% acima da janela anterior; os três padrões principais são X/Y/Z; exemplos: A/B/C".

### 3.4 Âncoras validadas — o modelo escolhe, o perímetro confere

A evidência do turno enumera os ids citáveis (`CITABLE_IDS`), e a lista é a da vista que rodou (§3.2). Nas vistas de evento: `agg:<dimensão>:<valor>`, `series:current`/`series:previous`, `finding:<uuid>`, `job:<uuid>`, `rule:<uuid>`. Na vista de cadastro: `agg:inventory:systems`, `agg:inventory:sources`, `agg:inventory:matrices` — os três agregados que carregam os totais — mais `system:<uuid>`, `source:<uuid>` e `matrix:<uuid>` de cada linha efetivamente listada. A geração devolve `{ answer, anchorIds, followUps }` e o backend **descarta em silêncio toda âncora que não esteja na lista daquele turno**.

A consequência é o que o usuário vê: um chip de "Fontes citadas" sempre aponta para um elemento real da evidência que fundamentou aquela resposta — não existe o modo de falha "citação plausível para um id que nunca existiu". Salvaguarda herdada da IA-F1: âncora malformada é **ausência de âncora, não erro**; se o JSON da resposta vier imparseável (truncagem no teto, formato divergente), `content` recebe o texto bruto e `anchors`/`followUps` saem vazios. A resposta nunca se perde por causa do envelope.

### 3.5 Idempotência: `clientTurnId` e o retry que não cobra duas vezes

`clientTurnId` é **obrigatório**. O cliente gera um UUID por envio e **reusa exatamente o mesmo** no retry. O problema real é banal e caro: o turno gerou, o servidor persistiu, a resposta HTTP se perdeu no caminho e o cliente reenviou — sem idempotência isso seria uma segunda geração paga e um turno duplicado na conversa.

Dois degraus, no padrão guarda-mais-árbitro:

1. **Fast-path, antes de qualquer chamada ao modelo** — `clientTurnId` já persistido no tenant devolve o turno pronto com `replayed: true` e **custo zero**; nem o planner roda. A busca é pelo `clientTurnId` sozinho, sem exigir `conversation`, porque o caso mais traiçoeiro é justamente o retry do **primeiro** turno: o cliente nunca soube o `conversationId`, e é o replay que o entrega. Linha de **outro dono** não é replay e também não segue como turno novo: a chave é única no tenant, e reusá-la devolve `ai_client_turn_id_in_use` (409) — o erro que diz a única coisa que resolve, que é gerar um id de turno novo.
2. **A pergunta é conferida, não só a chave** — replay exige que a pergunta persistida seja a MESMA do envio (comparada crua, aparada nas pontas). Chave do próprio dono registrada para uma pergunta **diferente** devolve `ai_client_turn_id_reused` (409), e a recusa vem antes de qualquer chamada paga. Medido no vivo em 2026-09-28: sem esta conferência, um cliente que reusasse o id recebia a **resposta da pergunta anterior** — `replayed: true`, `seq` inalterado, custo zero — e nada no envelope denunciava. Num produto de conformidade é a pior saída possível, porque a resposta é plausível e responde outra coisa. Não existe "seguir adiante": a UNIQUE global impede gravar um segundo turno com a mesma chave, então a única saída é um id novo.
3. **A UNIQUE global do turno** arbitra o retry que chega enquanto o original ainda está gerando: o perdedor da fase de gravação relê o turno do vencedor e devolve o mesmo resultado.

Janela residual aceita e conhecida: dois requests do mesmo `clientTurnId` gerando em paralelo pagam duas gerações e persistem **uma**. Custo raro, consistência sempre.

Envio concorrente de turnos **diferentes** na mesma conversa é outro problema e tem outro mecanismo: a conversa carrega `turns` como token otimista e o segundo turno recebe `ai_conversation_busy` (409) sem nada meio-gravado. A UI trava o envio em voo — o erro é o cinto, não o fluxo.

### 3.6 `FILTERED` é desfecho, não erro

Bloqueio do content filter (na geração do plano **ou** na da resposta) devolve **200** com `outcome: 'FILTERED'`, `content: null` e `code`/`message` preenchidos — mesmo regime das sondas do produto (§7). A mensagem do assistente é persistida com `content` nulo: a recusa é parte da história da conversa, e o turno seguinte funciona normalmente.

### 3.7 Erros tipados da conversa

Envelope padrão — [00_Contrato_de_Erro.md](00_Contrato_de_Erro.md). Nenhum destes é `FILTERED`, que é resultado (§3.6).

| Código | Status | Quando |
|---|---|---|
| `ai_input_too_long` | 400 | `message` acima de `AI_CHAT_INPUT_MAX_CHARS`. Recusado antes de qualquer geração — nada persistido, nada cobrado |
| `ai_branch_context_too_long` | 400 | `branchContext` acima de 2.000 caracteres (§3.8). Recusado antes de qualquer geração — nada persistido |
| `ai_conversation_forbidden` | 403 | Tentativa de **continuar** conversa de outro dono. Ler também é só do dono: os três `before READ` de `/ai` filtram por `createdBy` para **todo** papel (§4) |
| `ai_scope_not_found` | 404 | `scope` aponta para `System`/`Source`/`RuleMatrix` inexistente no tenant. Verificado antes de gerar |
| `ai_conversation_not_found` | 404 | `conversation` inexistente no tenant |
| `ai_conversation_busy` | 409 | Outro turno concluiu entre as fases deste (§3.5). Recarregar a conversa e reenviar |
| `ai_client_turn_id_in_use` | 409 | O `clientTurnId` já está registrado na conversa de **outro** usuário. A chave é única no tenant: reenviar com o mesmo id nunca grava nada. Gerar um id de turno novo (§3.5) |
| `ai_capability_disabled` | 503 | A capacidade `CONVERSA_DE_RECORTE` está desligada por `AI_DISABLED_CAPABILITIES`. Recusado antes de tudo, inclusive do replay de turno: nada persistido, nada cobrado |

Herdados da IA-F0: `ai_budget_exhausted` (429) e `ai_call_failed` (502).

### 3.8 Bifurcar: `prepareBranch` e o contexto herdado

`POST /ai/prepareBranch` · escopo `AI.Read`

```json
{ "conversation": "<uuid>" }
```

→ `{ "summary": "…", "sourceTitle": "…", "scope": { "system": "<uuid>", "source": null, "matrix": null }, "generated": true }`

Bifurcar é abrir uma conversa **nova** que herda um resumo da atual. A atual não muda, e o escopo de cada uma continua imutável (§3.1) — a bifurcação não é escopo mutável, é outra unidade de auditoria com um registro de onde veio. O preparo lê e gera, e grava só a linha `copilot.branch` do registro de geração (§8), na conversa de origem — nenhuma conversa e nenhuma mensagem: pseudonimiza os últimos turnos da origem (`AI_CHAT_BRANCH_TURNS`), pede o resumo ao modelo (operação `copilot.branch`, teto de saída 200 tokens, prompt `chat-branch.v1`) e o devolve revertido, legível. `generated: false` quando a geração falhou, devolveu nada, ou `AI_CHAT_BRANCH_SUMMARY_GENERATED=false`: o resumo passa a ser o trecho literal das últimas mensagens, e a bifurcação funciona igual. Sem chamada ao modelo — interruptor desligado ou transcript vazio — não há linha. Só o dono prepara — os mesmos erros de continuar a conversa, e `ai_capability_disabled` (503) com a capacidade `CONVERSA_DE_RECORTE` desligada.

**O que a tela exibe é o que ela devolve.** O 1º `chat` da conversa nova leva `branchOf` e `branchContext` (§3), e o servidor os grava na conversa (`AiConversations.branchOf`, `branchContext`; na projeção, `branchOfId`, `branchOfTitle` e `branchContext`). Origem excluída depois deixa `branchOfTitle` nulo e a conversa bifurcada íntegra — o registro de origem não tem constraint, por decisão.

Em **todo** turno da conversa bifurcada o texto herdado vai ao modelo pseudonimizado com o dicionário do turno, no bloco `INHERITED CONTEXT` do prompt `chat-scoped.v2` — como **fundo**, nunca como evidência: a regra do prompt proíbe tirar números, nomes ou datas dele. Na conversa comum o bloco vai vazio; é o estado normal.

**Custo.** A geração do resumo acontece no preparo, fora de qualquer turno: a linha `copilot.branch` de `AiTraces` a registra, e a linha rica `copilot.branch` em `AiConsumptionCounters` é a sede desse custo no extrato. Ela não entra no `conversationStats` (§4), que conta turnos. O turno da conversa bifurcada paga o de sempre (plano + resposta, mais o título no 1º); o resumo entra como ~150 tokens de entrada por turno.

## 4. Ler a conversa: `conversationStats` e as projeções

`GET /ai/conversationStats(conversation=<uuid>)` · function (leitura pura, sem corpo) — agregado calculado em SQL:

| Campo | Significado |
|---|---|
| `turns` | Turnos concluídos |
| `promptTokens` / `completionTokens` | Somas dos turnos concluídos |
| `avgDurationMs` | Latência média por turno |
| `filtered` / `truncated` | Quantas respostas foram recusadas pelo filtro e quantas saíram cortadas no teto |

A conta é só de **turnos concluídos**: as linhas `copilot.chat` da conversa com desfecho `OK` ou `FILTERED`. A linha de falha de uma resposta e a do preparo de bifurcação também levam a conversa (§8) e ficam fora — nenhuma das duas é turno.

A function existe para que o painel de desempenho **nunca precise arrastar o texto das mensagens** para contar tokens: somar no banco custa uma consulta; paginar `LargeString` para somar no cliente custa a conversa inteira na rede a cada abertura de tela.

`GET /ai/AiConversations` · `@readonly` — uma linha por conversa: `title` (**gerado por IA no 1º turno** a partir da pergunta: uma linha, ≤ 60 chars, no idioma da sessão, nomeando o assunto em vez de repetir a pergunta — operação `copilot.title`, teto de saída 40 tokens, em paralelo ao turno. Falha, filtro ou título imprestável caem na 1ª pergunta truncada em 120 chars, e `AI_CHAT_TITLE_GENERATED=false` devolve esse comportamento por completo. O usuário corrige pelo `renameConversation`), `turns`, `lastAt`, `createdBy`, `createdAt` e o escopo achatado em `systemId`/`systemName`, `sourceId`/`sourceName`, `matrixId`/`matrixName`.

`GET /ai/AiMessages` · `@readonly` — `conversationId`, `seq`, `role` (`user` \| `assistant`), `content`, `traceId`, `clientTurnId`, `createdAt`.

As **associações são excluídas das duas projeções** de propósito, exatamente como em `AiTraces` (§8): projeção que exponha a association faz o CAP publicar a entidade-alvo navegável aqui — uma segunda porta de leitura sob outro escopo. Quem precisa do alvo usa o id cru e o serviço dono dele.

**Visibilidade por dono** (guarda no serviço, nunca só na UI):

| Papel | Lê **neste serviço** | Continua | Renomeia / Exclui |
|---|---|---|---|
| `AI.Read` (dono) | as próprias conversas | as próprias | as próprias |
| `AI.Read` + `Admin`/`TenantAdmin` | **as próprias, e só** | as próprias | **todas** |

**Leitura aqui é do dono, sem exceção de papel** — o `before READ` das três projeções filtra por `createdBy` para todos. Este é o serviço do COPILOTO: alguém conversando sobre o próprio recorte.

Auditar conversas alheias é legítimo, mas não é função deste serviço: é outra tela, com porta própria (§4.2). O default é **restritivo** — uma tela nova nasce vendo só o que é do usuário, e ver mais exige um ato deliberado, com nome e papel próprios.

**Manter** (renomear/excluir) é a exceção que fica: o auditor precisa dela para a conversa de quem saiu da empresa e para o pedido de titular de dados. Ela não decorre do princípio de leitura — é decisão registrada, com caso de teste próprio — e o consumidor previsto dela é a tela de auditoria, não o copiloto.

### 4.1 Manutenção: `renameConversation` e `deleteConversation`

`POST /ai/renameConversation` · `{ conversation : UUID, title : String(120) }` — escreve **a coluna `title` e nenhuma outra**. `lastAt` é a chave temporal do expurgo e a conversa envelhece pelo uso: um rename que a tocasse adiaria o expurgo pela janela `RETENTION_FINDINGS_DAYS` (default 180 dias) sem que nada acusasse. Título vazio → `field_required`; acima de 120 **não é recusa**, é truncado (a coluna aceita truncado, e recusar seria inventar regra).

`POST /ai/deleteConversation` · `{ conversation : UUID }` — apaga a árvore inteira numa transação atômica, na ordem `AiMessages → AiTraces → AiConversations`. **Irreversível e sem trilha de auditoria** (decisão registrada: é o padrão da casa para exclusão de cadastro). O consumo de créditos que a conversa gerou **permanece no extrato** — o metering grava em `ConsumptionCounters` no fecho de cada chamada, e `AiTraces` não participa dele.

As duas recusam com `ai_conversation_forbidden` (403) para quem não é dono nem auditor, e `ai_conversation_not_found` (404) para id inexistente — os mesmos erros que o resto do serviço usa.

**Excluir um `System`, `Source` ou `RuleMatrix` NÃO apaga as conversas daquele escopo:** a FK é anulada e a conversa sobrevive, com a tela mostrando "(recorte removido)". O diálogo é registro de auditoria, e o valor dele — quem perguntou o quê, o que foi respondido, quanto custou — não depende de o cadastro continuar existindo.

### 4.2 Auditoria de conversas alheias — fora deste serviço

Não existe projeção de auditoria. Quando um app precisar ler conversas de outros usuários, ele nasce com uma projeção própria — `@readonly`, sob papel de auditoria, sem o filtro de dono — criada junto com a tela que a consome; a manutenção (§4.1) já aceita o auditor e é chamada de lá. O desenho está registrado em `DT-CTX-IA-PORTA-DE-AUDITORIA-01` (bloco *Dívida técnica e planos*).

## 5. Como o contexto é montado (e o que NUNCA sai daqui)

Antes de qualquer chamada ao modelo, o produto monta um **contexto tipado e determinístico** — `srv/lib/ai/context-builder.js` para o achado, `srv/lib/ai/context-builder-scoped.js` para o recorte da conversa. Três garantias, iguais nas duas superfícies:

1. **Allowlist estrutural** — do payload do evento entram SÓ as chaves do catálogo de vocabulário ([01_Motor_de_Regras.md](01_Motor_de_Regras.md)). Campo que uma porta de ingestão traga e o catálogo não declare **nunca** chega ao modelo, sem ninguém precisar lembrar de bloqueá-lo.
2. **Pseudonimização antes da inferência** — os campos que o catálogo marca como dado pessoal saem como `<campo>_<hash>` (`srv/lib/ai/redactor.js`, perfil `catalog-v1`), determinístico dentro do tenant e inútil fora dele. Isso é **adicional** ao data masking do próprio Orchestration. Na conversa, a mesma varredura passa pela pergunta e pelo histórico: um e-mail citado na pergunta e o mesmo e-mail presente na evidência convergem no **mesmo pseudônimo**, e é essa convergência que faz a resposta ser útil sem expor o dado.
3. **Teto explícito de atributos** (`CONTEXT_MAX_ATTRIBUTES` no achado, `AI_CHAT_FINDING_ATTRS` na linha de exemplo) com corte alfabético e marca `truncated` no contexto — o modelo sabe quando a foto está incompleta.

Nenhuma dessas etapas usa IA: são código determinístico, e é isso que torna o cache do §6 possível.

**O texto do usuário é dado, nunca instrução** ([ADR-0038](../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) r.3): pergunta e histórico viajam em papel `user`; as regras de comportamento viajam em papel de sistema e são geradas só pelo produto, sem interpolar dado do tenant. O histórico é uma **janela** de `AI_CHAT_HISTORY_MAX_TURNS` turnos, e o prompt diz isso ao modelo — afirmar sobre turnos fora da janela ("você nunca perguntou X") seria inverificável.

## 6. Cache: o trace É o cache — e por que a conversa fica de fora

A mesma linha que registra "como este texto foi produzido" é a que serve a repetição ([ADR-0011](../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md) r.6). Chave: **achado + prompt + versão do prompt + hash do contexto + `cacheKey` + idioma**.

A consequência prática é que **a invalidação é estrutural, não uma política**: a evidência mudou ⇒ o hash muda ⇒ a próxima pergunta é um miss natural. Não existe TTL, flag de invalidação nem job de limpeza — e não existe o modo de falha "cache serve texto velho para evidência nova".

Repetir a mesma pergunta em `explainFinding` devolve `cached: true`, com `durationMs: 0` e **zero consumo** de tokens. Perguntar em outro idioma é outra chave: pt e en coexistem para o mesmo achado. Outro modelo também é outra chave: o `cacheKey` da explicação é o hash da evidência **com a identidade `modelo@versão`** ([ai-capabilities.md](../standards/ai-capabilities.md) §6.2.4), então trocar o modelo ou a versão pinada é miss, e o cache nunca serve texto de outro modelo.

**Diálogo não cacheia**, por construção: a janela de histórico muda a cada turno, então a chave nunca repetiria e o mecanismo nasceria morto. Quem mantém a conversa fora da chave é o campo **`cacheKey`, o discriminador de regime da linha**: `explainFinding` grava nele o hash da evidência com o modelo — mesma evidência e mesmo modelo ⇒ mesma tupla ⇒ dois cliques simultâneos no mesmo achado colidem no banco e o perdedor relê a resposta do vencedor —, e o turno de conversa grava o **ID do próprio trace**, único por construção, então turno nenhum disputa a chave com ninguém. O `contextHash` permanece na chave **ao lado** do `cacheKey`, e a redundância é deliberada: acrescentar coluna a uma chave única só a enfraquece — é o que faz o índice novo subir no upgrade de qualquer assinante sem inspecionar dado de tenant, enquanto substituir uma coluna produziria chave incomparável com a que já vigora nos containers.

O nulo **não** isenta ninguém: o trace de conversa tem `finding` nulo, e no HANA o nulo participa da chave composta como valor — medido no container do DEV, dois traces de chat com a mesma tupla derrubam o INSERT com `code 301 ... unique constraint violated: Table(MAV_CONTEXT_AITRACES), Index(MAV_CONTEXT_AITRACES_CACHE) ... value=';11,chat-scoped;2,v1;64,7d0ef26055…'`, em que o `;` inicial é o próprio nulo ocupando a posição de `finding`. Quem trata nulo como distinto é o sqlite da suíte, e foi essa premissa medida só no dialeto de teste que fez a vista determinística `inventory` (§3.2 — sem `period`, logo com hash permanente) responder **409 a partir do segundo turno da mesma pergunta**, sobre um plano e uma resposta já pagos. A armadilha está catalogada em [pitfalls §3.1d](../standards/pitfalls.md).

A economia da conversa vem de grounding enxuto e da janela de histórico, não de cache; a repetição barata que existe ali é a idempotência do turno (§3.5), que é outro mecanismo com outra finalidade.

## 7. Content filter: desfecho, não falha

O produto ingere log de terceiros por construção, e uma evidência pode carregar texto que o filtro de segurança recusa processar. Quando isso acontece, a resposta é **200** com `outcome: 'FILTERED'`, `content: null` e `code`/`message` preenchidos — mesmo regime das sondas do produto (diagnóstico viaja no resultado). O bloqueio **fica registrado** no Trace Store com `outcome: 'FILTERED'`; o achado, a evidência e a notificação seguem intactos.

O filtro é módulo do Orchestration declarado **por operação** no registry de política (`srv/lib/ai/model-policy.js`) — trocar modelo ou ajustar categorias é editar o registry, nunca o call site. Toda operação do registry declara `CONTENT_SAFETY_ESTRITO`. Medição de 2026-09-03: sem o módulo declarado **não existe filtro** (o provedor responde 200 e o modelo apenas se recusa educadamente, o que é indistinguível de uma resposta boa).

Planner e resposta serem operações **separadas** no registry tem um efeito de governança: cada uma gera sua linha rica de metering, e o custo do plano fica visível e separável do custo do texto.

## 8. `AiTraces` — o Trace Store

`GET /ai/AiTraces` · `@readonly` · escopo `AI.Read`

Uma linha por superfície que gera — explicação, turno de conversa, narrativa e preparo de bifurcação —, **inclusive quando a chamada ao modelo falha**: `findingId`, `conversationId`, `operation`, `promptId`/`promptVersion`, `model`, `contextHash`, `cacheKey`, `maskingProfile`, `locale`, `outcome`, `output`, `anchors`, `plan`, `plannerOutcome`, `generations`, `promptTokens`, `completionTokens`, `durationMs`, `createdBy`, `createdAt`. `model` é a identidade `modelo@versão`.

`generations` é a lista (JSON) das chamadas ao modelo que a linha pagou, uma por chamada: `operation`, `promptId`, `promptVersion`, `model`, `outcome`, `promptTokens`, `completionTokens`, `totalTokens`, `durationMs`, `finishReason` e `requestId` — o `request_id` do provedor, nulo quando a resposta não o trouxe. A linha do turno lista o plano (e a retentativa, quando houve), a resposta e, no 1º turno, o título — inclusive os que falharam ou foram filtrados, cada um com o desfecho dele. Os tokens da linha somam as chamadas que devolveram conteúdo e a que falhou; o consumo de uma chamada recusada pelo filtro fica no item dela e no metering, não na linha. Nula só nas linhas gravadas antes de a coluna existir.

`outcome` é `OK`, `FILTERED` (§7) ou `FAILED`: a chamada foi tentada e não devolveu resposta utilizável — transporte, HTTP de erro ou resposta sem forma. A linha `FAILED` grava `cacheKey` igual ao próprio `ID` e por isso **nunca ocupa o cache** — o pedido seguinte gera de novo —, com `output` nulo e o item da chamada que falhou na lista; no turno, ela leva também os itens já pagos (plano, título), e nenhuma mensagem nem conversa nova é gravada. O cliente recebe o 502 de sempre (`ai_call_failed`; em produção, com o corpo higienizado — [00_Contrato_de_Erro.md](00_Contrato_de_Erro.md) §3). **Portão não deixa linha**: o teto do tenant (`ai_budget_exhausted`) e a capacidade desligada (`ai_capability_disabled`) recusam antes de chamar o modelo.

Duas situações não deixam linha nenhuma, e o consumo delas fica só no metering: o portão que recusa a resposta do turno **depois** de o plano e o título já terem sido pagos — o teto é conferido a cada chamada —, e a perda depois da geração: a disputa de concorrência ao gravar o turno (`ai_conversation_busy`), um erro de banco entre o plano e a resposta, e o perdedor da chave única na explicação e na narrativa, que devolve a linha do vencedor. As duas estão registradas em `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01`.

`cacheKey` é o regime da linha (§6), e a superfície se lê por ele: na explicação e na narrativa, o hash da evidência com o modelo; no turno, no preparo e em toda linha `FAILED`, o `ID` da própria linha. É `null` apenas nos traces gravados antes de a coluna existir.

`findingId` e `conversationId` são **ambos anuláveis e mutuamente exclusivos na prática**: o trace da explicação aponta para um achado; o do turno, para a conversa (um turno analisa um recorte, não um achado único); o do preparo, para a conversa de origem; o da narrativa, para nenhum dos dois. `plan` existe no turno e na narrativa, e `plannerOutcome` só no turno: são o que torna a análise auditável depois do fato.

Serve a três leituras: auditoria ("como este texto foi produzido"), cache (§6) e **performance agregada** — `durationMs` e tokens por geração são o insumo medido para decidir onde o copiloto deve viver no produto.

A escrita é interna do handler: o serviço não tem caminho de escrita, e a projeção é `@readonly`. A associação ao achado é exposta como `findingId` (id cru) de propósito — projeção com a associação faria o CAP publicar `/Findings` aqui, uma segunda porta de leitura de achados sob outro escopo. Retenção: mesma janela dos achados (`RETENTION_FINDINGS_DAYS`), expurgando `AiMessages` → `AiTraces` → `AiConversations` **antes** de `Findings` — mensagem nunca sobrevive ao próprio trace, e trace nunca sobrevive ao achado que explica.

## 9. Prompts versionados

Os templates vivem no repositório (`srv/ai/prompts/<id>.<versão>.md`) e o par (id, versão) é **imutável**: mudar o texto de um prompt publicado é criar `v2`, nunca editar o `v1`. A versão é chave do cache e do trace — editar no lugar faria explicações antigas serem servidas como se tivessem nascido do texto novo, e o trace mentiria sobre como o texto foi produzido.

Hoje: `explain-finding.v1` (§2), `plan-analysis.v2` (o tradutor de pergunta em `AnalysisSpec`, §3.2 — é a versão que os turnos usam, e é a que anuncia a vista `inventory`), `chat-scoped.v2` (a resposta da conversa, §3.3/§3.4 — v2 = v1 + o bloco `INHERITED CONTEXT` da bifurcação, §3.8), `chat-branch.v1` (o resumo herdado, §3.8; sem envelope JSON, como o `chat-title.v1`) e `narrative-compose.v1` (a narrativa, §12 — **um prompt, duas operações**: o `{depth}` muda só a instrução de forma, e o teto de saída de cada profundidade vem do registry).

`plan-analysis.v1` e `chat-scoped.v1` continuam no repositório e continuam carregáveis: cada trace grava a versão com que foi produzido, e um par (id, versão) que sumisse do disco deixaria os traces antigos apontando para um texto inexistente — a auditoria de um turno é lê-lo com o prompt que o gerou, não com o de hoje.

## 10. Contrato de skill (OpenAPI)

[`openapi/ai-assist.v1.json`](openapi/ai-assist.v1.json), gerado do CDS por `npm run gen:openapi` e verificado no lint (artefato defasado reprova). É o contrato que os canais de agente da IA-F7 (A2A/BYOA, Joule) consomem — publicado desde já para que o canal seja adaptador sobre o motor, nunca o contrário.

## 11. Coleção de requests

Exemplos executáveis: [`requests/ia.http`](requests/ia.http).

## 12. `composeNarrative` — narrar um recorte

`POST /ai/composeNarrative` · escopo `AI.Read`

```json
{ "scope": { "system": "<uuid>", "source": null, "matrix": null },
  "period": { "windowFrom": "2026-08-27T00:00:00Z", "windowTo": "2026-09-26T00:00:00Z" },
  "depth": "FULL" }
```

*(exemplo ilustrativo)*

Narra o recorte **declarado**: resumo executivo em `SUMMARY`, resumo mais seções por tema — o que foi achado, o que a base regulatória exige sobre ele e o que conferir — em `FULL`. Não há planner aqui: o recorte vem da chamada, não de pergunta livre, e é por isso que a evidência é reproduzível e o trace volta a ser o cache.

| Parâmetro | Obrigatório | Uso |
|---|---|---|
| `scope` | não | `{ system, source, matrix }`, todos opcionais e independentes; nenhum = tenant inteiro. Escopo que aponte para cadastro inexistente → `ai_scope_not_found` (404) **antes** de qualquer geração |
| `period` | **sim** | `{ windowFrom, windowTo }`. `windowTo` tem de ser depois de `windowFrom`, e o intervalo não passa de `AI_CHAT_SPEC_MAX_DAYS` — senão `ai_narrative_period_invalid` (400). `windowFrom`/`windowTo`, e não `from`/`to`, porque `from` é palavra reservada em CDS: é o mesmo par de nomes da janela de extração |
| `depth` | **sim** | `SUMMARY` ou `FULL`. Outro valor → `ai_narrative_depth_invalid` (400), sem default silencioso: cair no resumo quando o cliente pediu o texto completo entregaria menos do que ele pediu com a mesma cara de sucesso |

### 12.1 `NarrativeResult`, campo a campo

```json
{ "summary": "Nos últimos 30 dias o recorte acumulou 312 achados, contra 228 nos 30 dias anteriores…",
  "sections": "[{\"title\":\"Dado pessoal\",\"text\":\"…\",\"anchorIds\":[\"agg:criticality:CRITICAL\"],\"citationIds\":[\"reg:lgpd-seguranca#4\"]}]",
  "anchors": "{\"anchorIds\":[…],\"citationIds\":[…],\"dropped\":{\"anchors\":1,\"citations\":0,\"sections\":0,\"figures\":0},\"grounded\":true,\"citationsVerified\":true,\"libraryVersion\":\"v1\",\"figuresVerified\":true}",
  "citations": "[{\"id\":\"reg:lgpd-seguranca#4\",\"ref\":\"LGPD\",\"excerpt\":\"Art. 46\\n\\nOs agentes de tratamento devem adotar…\",\"sourceUrl\":\"https://…\",\"translation\":\"n/a\",\"lang\":\"pt\"}]",
  "grounded": true, "citationsVerified": true, "figuresVerified": true,
  "plan": "{\"view\":\"findings\",\"period\":{…},\"comparison\":{…},\"asOf\":\"2026-09-26T12:00:00.000Z\",\"contextHash\":\"…\"}",
  "cached": false, "traceId": "…", "outcome": "OK", "code": null, "message": null,
  "truncated": false, "locale": "pt", "model": "gpt-4o-mini@2024-07-18", "libraryVersion": "v1",
  "durationMs": 4120, "promptTokens": 1180, "completionTokens": 640 }
```

*(exemplo ilustrativo)*

| Campo | Significado |
|---|---|
| `summary` | O resumo executivo. **Nulo** quando `outcome != 'OK'` |
| `sections` | JSON array (serializado) das seções por tema; vazio em `SUMMARY`, por forma e por contrato: o envelope que o `response_format` impõe ao `SUMMARY` (um esquema JSON por profundidade) **não tem o campo**, e, como rede para o provedor que ignorar o esquema, as seções que vierem no `SUMMARY` são **descartadas e contadas** em `anchors.dropped.sections`, sem que as citações delas entrem em `dropped.citations`. No `FULL`, o esquema e o perímetro cortam no mesmo teto, `AI_NARRATIVE_MAX_SECTIONS`, e o excedente é **contado** no mesmo campo |
| `anchors` | JSON com os ids conferidos, a contagem de descartes e o regime da geração — é o que a auditoria lê para saber **quanto** o modelo propôs e o perímetro recusou |
| `citations` | JSON array `{id, ref, excerpt, sourceUrl, translation, lang}`. `ref` e `excerpt` vêm do **manifesto do acervo**, pelo id — nunca do modelo |
| `grounded` | `true` = o acervo estava disponível nesta chamada. `false` = a narrativa saiu **sem citação normativa nenhuma**, e o **produto antepõe ao resumo** a frase que declara a ausência da base regulatória (`ai_narrative_notice_library_unavailable`, no idioma do pedido) |
| `citationsVerified` | `true` = as citações foram conferidas contra os trechos que a recuperação devolveu NESTA chamada. `false` = a resposta não trouxe os resultados do módulo e a conferência caiu para "existe no acervo" — declarado, não escondido |
| `figuresVerified` | `true` = todo número do texto pertence aos agregados do contexto enviado (totais, contagens de balde e anteriores, delta, contagens de regra e por nível de cada regra, exemplos, dias da janela) **e**, quando a oração o prende a uma regra ou a um nível de criticidade, é o dela/dele: pertencimento **e** ligação — "5 ocorrências críticas sob a regra X", com X em 3, sai `false`; "das 5 críticas, 3 são de X" sai `true`; a referência por tema sem o nome da regra não é ligada; o total do recorte e os dias da janela valem em qualquer oração — com um balde só, igual ao total, o total preso a uma regra sai `true` — e o número por extenso não é lido. Também sai `false` o **nível sem base**: a regra nomeada sem achado em nenhum dos níveis de criticidade que a oração lhe dá ("a regra X, classificada como crítica", com X só em média), mesmo sem número na frase; com dois níveis na oração, basta um deles ter base. O nível negado até quatro palavras antes ("nenhuma delas crítica", "não foram registradas ocorrências críticas") não é ligado. `false` = ao menos um número sem base ou preso a outro rótulo, ou um nível sem base; `anchors.dropped.figures` conta cada número uma vez e cada nível sem base (regra e nível) uma vez; o texto é servido como o modelo o escreveu — sinalizado, nunca reescrito. Nulo fora de `OK` |
| `plan` | O recorte **executado**, mais `asOf` (o instante de referência) e `contextHash`. O trio que reproduz a narrativa |
| `cached` | `true` = veio do Trace Store, **sem chamada ao modelo e sem custo** |
| `libraryVersion` | Versão do acervo que fundamentou. Ela e o **hash** do acervo entram na chave do cache — o hash porque a versão é literal do gerador e não sobe quando um documento é editado (§12.3) |

Erros (envelope padrão — [00_Contrato_de_Erro.md](00_Contrato_de_Erro.md)): `ai_narrative_depth_invalid` (400), `ai_narrative_period_invalid` (400), `ai_scope_not_found` (404), `ai_budget_exhausted` (429), `ai_call_failed` (502), `ai_capability_disabled` (503, a capacidade `NARRATIVA_DE_EVIDENCIA` desligada por `AI_DISABLED_CAPABILITIES`).

Dois desfechos saem sem texto, e nenhum é erro: os dois respondem 200 com `summary` nulo e `code`/`message` próprios da narrativa, a `message` na frase do bundle do idioma do pedido.

- **`FILTERED`**: o bloqueio do content filter, com `code: 'ai_narrative_content_filtered'` e o trace gravado na chave do cache (mesmo regime de §7 e §3.6) — o bloqueio de entrada é determinístico.
- **`UNREADABLE`**: o envelope do modelo saiu ilegível ou cortado no teto de saída, com `code: 'ai_narrative_unreadable'` e `truncated` como medido (`true` quando o corte foi a causa). Nada do texto bruto é servido, e a linha fica **fora do cache** (`cacheKey` = ID, como a `FAILED`), com o consumo da chamada: o pedido seguinte gera de novo.

### 12.2 A citação é a norma, não a paráfrase

O acervo regulatório é **conteúdo do produto**: documentos transcritos da fonte oficial, curados e versionados no repositório, iguais para todos os assinantes ([ADR-0012](../architecture/adr/ADR-0012-grounding-gerenciado-vs-corpus.md); regras editoriais no `README` de `content/regulatory-library/`). Eles viram uma coleção no vector store gerenciado do Orchestration, e o modelo cita **por identificador** (`reg:<documento>#<n>`).

Duas conferências do perímetro, e nenhuma é opcional: `anchorIds` é confrontado com os identificadores citáveis da evidência daquele recorte, e `citationIds` com os trechos que a recuperação devolveu. O que o modelo inventar é descartado em silêncio e **contado**. O texto que a tela exibe numa citação é o do acervo, servido pelo perímetro a partir do id — o modelo escolhe QUAL dispositivo citar, nunca o que ele diz.

**A consulta ao acervo é derivada da evidência, nunca da entrada do usuário**: os temas do recorte (nomes das regras que dispararam e valores das dimensões agrupadas) montam a consulta, e ela é montada a partir da evidência **já pseudonimizada** — um nome de regra que carregue o e-mail do responsável não chega ao provedor.

**Nada do tenant sobe ao vector store.** A única fonte de ingestão é o manifesto do acervo, e a garantia é estrutural: o módulo de fundamentação não requer banco, não requer armazenamento e não tem caminho de código capaz de alcançar dado de tenant. Um caso proibitivo intercepta o transporte e confere corpo por corpo.

### 12.3 Regime de cache, e por que a chave é ancorada no dia

Chave: **escopo + janela (ancorada no dia UTC) + profundidade + idioma + identidade do modelo + versão do acervo + hash do acervo + houve fundamentação + evidência**. `cacheKey` e `contextHash` carregam esse mesmo hash, e `finding`/`conversation` são nulos, que no HANA participam da chave composta.

O **modelo** entra ao lado do acervo pela norma ([ai-capabilities.md](../standards/ai-capabilities.md) §6.2.4): trocar o modelo ou a versão pinada é snapshot novo, e a narrativa de outro modelo nunca volta do cache.

O hash do acervo e o regime de fundamentação entraram por medição, e cada um fecha um modo de falha concreto:

- **hash do acervo**, e não só a versão: `version` é literal do gerador e não sobe quando alguém edita um documento da biblioteca. Sem o hash na chave, a narrativa antiga voltava do cache com os excertos **remontados do acervo novo** — e como a citação casa por ordinal de seção (`reg:<id>#<n>`), uma seção acrescentada ou repartida desloca todo `n` seguinte e o identificador gravado passa a resolver para **outro dispositivo**, com o mesmo `ref`.
- **houve fundamentação:** a habilitação do serviço de grounding num resource group novo leva **horas** (medido), e nessa janela toda narrativa sai com `grounded: false`. Sem esse campo na chave, o recorte narrado durante a janela ficava cacheado assim **para sempre** — a degradação, que é temporária por natureza, virava permanente.

O preço é explícito: um acerto de cache passa a pagar a garantia do acervo, que é memoizada por processo depois do primeiro sucesso e tem cooldown de 60 s após falha.

A âncora no dia não é arredondamento: a janela do executor termina no **instante** do pedido (decisão medida da conversa — comparar janela em curso com janela fechada torcia todo delta), então hashear a evidência crua faria dois pedidos a um minuto de distância terem chaves diferentes e o cache **nunca** acertaria, cobrando cada releitura. O instante verdadeiro continua registrado no `asOf` do plano, que é onde a auditoria o procura.

Consequência: evidência mudou ⇒ hash mudou ⇒ miss natural. Acervo novo, ou acervo **editado** sem subir a versão ⇒ hash novo ⇒ miss natural. Acervo que estava fora do ar e voltou ⇒ miss natural. Sem TTL, sem flag, sem job de limpeza.

**O conteúdo do prompt entra pela identidade.** Do prompt, a chave leva `promptId` e `promptVersion`, e o par é imutável: a trava de hash dos prompts (`npm run lint:ai`) reprova prompt publicado alterado, e texto novo é versão nova ([ai-capabilities.md](../standards/ai-capabilities.md) §8.2). Texto diferente tem versão diferente, e a chave muda com ela.

### 12.4 Degradações, todas declaradas

| Situação | O que acontece |
|---|---|
| Acervo indisponível (indisponibilidade, ou `AI_GROUNDING_ENABLED=false`) | `grounded: false`, `citationsVerified: false`, nenhuma citação, e o **produto antepõe ao resumo** a frase do bundle que declara que a base regulatória não estava disponível, no idioma do pedido — sem bundle legível, o texto embutido em inglês, nunca a chave. A geração acontece; nada bloqueia — e **nenhuma** requisição sai para a Vector API. O marcador que a Orchestration preenche com o resultado da recuperação é retirado do prompt quando o módulo não viaja: medido em 2026-09-28, um template que o carrega sem o módulo é recusado com `400 … Unused parameters`, e a narrativa inteira cairia em 502 exatamente na janela em que a degradação deveria salvá-la |
| Resposta sem os resultados do módulo | `citationsVerified: false`; as citações são validadas contra o manifesto |
| Envelope JSON imparseável | `outcome: 'UNREADABLE'`, `summary` nulo, `code: 'ai_narrative_unreadable'`: nada do texto bruto é servido, e a linha fica fora do cache — o pedido seguinte gera de novo |
| Teto de saída atingido | O envelope cortado é `UNREADABLE`, com `truncated: true` e o consumo da chamada gravado na linha; nenhuma narrativa `OK` sai com `truncated: true` |
| Número sem base nos agregados, ou ligado ao rótulo errado; regra nomeada sem achado em nenhum dos níveis que a oração lhe dá | `figuresVerified: false` e o número (ou o nível sem base) contado em `anchors.dropped.figures`; o texto é servido como o modelo o escreveu — a conferência sinaliza, não reescreve |
| Janela pedida terminando no passado | Aceita, e a diferença entra como **nota** no contexto: a janela executada termina no instante do pedido, e a regra do prompt obriga a declarar a lacuna antes de qualquer número |

## 13. `aiFactsheet` — a ficha técnica desta IA

`GET /ai/aiFactsheet()` · escopo `AI.Read` · function (leitura pura, sem corpo) → `LargeString` com JSON.

Responde, para quem compra e para quem audita: hospedagem e caminho da inferência, modelo e teto por operação, prompts publicados com o hash de cada arquivo, o que é pseudonimizado e como, o que entra no contexto e o que nunca entra, a base regulatória com a proveniência e a data de conferência de vigência de cada documento, o rastro e a retenção, os limites e a fronteira de ação.

**Derivada, nunca redigida.** Cada afirmação é projeção de um registry que já existe — a política de modelo, o diretório de prompts, o perfil de pseudonimização, o manifesto do acervo, os tetos de contexto. É a **mesma** projeção que gera [`docs/product/FICHA_TECNICA_IA.md`](../product/FICHA_TECNICA_IA.md), e `node scripts/gen-ai-factsheet.js --check` roda na cadeia `lint:docs`: documento defasado reprova. Uma ficha redigida à mão seria verdadeira no dia em que alguém a escreveu e mentira na primeira operação nova.

Sem geração, sem trace e sem metering: é leitura de configuração, não inferência.

Os **limites** publicados são os *defaults declarados do produto*, não os valores em vigor no processo. Lendo o ambiente, a ficha servida pelo droplet divergiria do documento publicado sempre que uma env estivesse ajustada — quebrando a comparação que ela existe para permitir. O que um ambiente está rodando é pergunta de operação; a sede de cada parâmetro é o [registro central](../runtime/ENVIRONMENT_PARAMS.md), e o gerador confere a ficha contra ele.

## Dívida técnica e planos

### Dívida técnica atual

Detalhe de cada uma na [CONSOLIDADA](../debt/DIVIDA_TECNICA_CONSOLIDADA.md):

- [ ] `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01` — as situações que não deixam linha (§8): o portão depois de gerações pagas e a perda depois da geração.
- [ ] `DT-IA-PLANNER-SEM-SAIDA-FORA-DO-ALCANCE-01` — pergunta fora do alcance das vistas cai no retrato padrão sem nota.
- [ ] Aguardando decisão: `DT-CTX-COPILOT-BIFURCADA-SEM-AVISO-01` (sinal de origem excluída na projeção, ou retirar a promessa do aviso), `DT-CTX-IA-PORTA-DE-AUDITORIA-01` (a projeção de auditoria da §4.2), `DT-CTX-IA-MASKING-GERENCIADO-01` (ligar ou não o masking do Orchestration além da pseudonimização do produto) e `DT-CTX-IA-ALERTA-ANTES-DO-TETO-01` (o limiar do alerta antes do teto mensal de tokens e o padrão do teto; o alerta vai por e-mail aos admin recipients do tenant).

### Limitações conhecidas

- `explainFinding` segue o protocolo v1 de âncoras, sem conferência contra ids citáveis (§2).
- A resposta chega inteira, sem streaming — `DT-CTX-AI-STREAMING-01`, represada com gatilho de latência.

### Planos futuros

- `requestReport`, `getReportDownloadUrl` e a projeção `AiReports` (IA-F2b) — desenho no [PLAN_CTX_IA_NARRATIVA](../work/PLAN_CTX_IA_NARRATIVA.md) §8.

### Fora do escopo deste documento

- O comportamento funcional, em linguagem de uso: [07_Motor_de_IA_Embarcado.md](../features/07_Motor_de_IA_Embarcado.md).
- Diagnóstico e procedimento de incidente: [RUNBOOK_IA_COPILOTO.md](../operations/runbooks/RUNBOOK_IA_COPILOTO.md).
- Classe de risco, avaliação, snapshot e desligamento de cada capacidade: as [fichas](../ai/README.md).
