# PROMPT — Copiloto: "Perguntar isto em outro ambiente" sem redigitar, e título de conversa gerado por IA

**Ref:** [PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO.md](PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO.md) (fonte da verdade — este PROMPT executa, não re-decide; em especial §3.1 (onde a ação mora), §3.2 (título em paralelo, fora do caminho crítico), §3.3 (custo no trace do turno, sem trace próprio) e as premissas P7–P12). Moldes: `srv/ai-service.js:871-885` (`planejar()` — geração paralela com `usageOut` e consumo somado no trace, o desenho que o título copia), `srv/ai-service.js:955-969` (`orchestrate` + o `catch` que vira `FILTERED`), `srv/ai/prompts/chat-scoped.v1.md` (formato de arquivo de prompt: frontmatter + `# system` + `# user`), `test/lib/test-ia-conversa.js:536-559` (o dublê reconhece a operação pelo teto de saída), `apps/ctx-onboarding/webapp/view/Wizard.view.xml:213` (`MessageStrip` com `<link>`), `apps/ctx-copilot/webapp/controller/Copilot.controller.js:697-714` (`onNewConversation` — a ação nova o compõe, não o altera). Docs: [07_IA_Copiloto.md](../../api/07_IA_Copiloto.md), [ENVIRONMENT_PARAMS.md](../../runtime/ENVIRONMENT_PARAMS.md).
**Pré-requisito:** a onda 2 ([done/PROMPT_CTX_COPILOT_MANUTENCAO_CONVERSAS](PROMPT_CTX_COPILOT_MANUTENCAO_CONVERSAS.md)) **entregue, validada em tela e arquivada em 2026-09-09**; no shell ela está integrada (`7aa87c8`). Verificar na ETAPA 0 — inclusive se as rodadas de tela posteriores ao commit ainda estão em working tree.
**Status (2026-09-10):** **CONCLUÍDO** — ETAPAs 0 a 12 executadas; os dois MTAs no DEV e **validados em tela e no banco** em 2026-09-10; par arquivado em `done/`. A parte (1), o link, foi substituída no mesmo dia pela bifurcação ([PROMPT_CTX_COPILOT_BIFURCAR_CONVERSA](PROMPT_CTX_COPILOT_BIFURCAR_CONVERSA.md)); a parte (2), o título gerado, fechou em tela (A4 e A7) e na sonda (E5a' e E5b'). Backend **64/0** (`test-ia-conversa` em **69**), shell **154**, **18 mutações** todas mordendo o caso nomeado com restauração conferida por hash. O elo 7 estrito ficou em `DT-CTX-AI-TITULO-LATENCIA-AB-01`, represada até o gate final por decisão do operador.

**Resultado:** No DEV, (1) uma conversa aberta com turnos mostra na faixa do congelamento o link *"Perguntar isto em outro ambiente"*; o clique abre conversa nova com o escopo anterior destravado, a última pergunta no rascunho e o foco no seletor — e o envio seguinte sai com `scope` e sem `conversation`. (2) O 1º turno de toda conversa nova grava um título **gerado** (≤ 60 chars, idioma da sessão, sem aspas), devolve-o em `ChatResult.title`, e o cabeçalho e a lista o mostram; a linha rica `copilot.title` do extrato cresce **1 por conversa nova e 0 por turno seguinte**; com `AI_CHAT_TITLE_GENERATED=false`, ou com a geração falhando, o título é exatamente o de hoje e o turno responde igual; o `durationMs` do 1º turno não cresce.

Classe de risco da ENTREGA ([PROMPT_GUIDE §5.5](../../process/PROMPT_GUIDE.md)): **MEIO-TERMO** — toca o caminho transacional do turno (a tx2 que grava a conversa passa a receber o título decidido) e o contrato `ChatResult`, mas sem operação destrutiva, sem máquina de estados e sem mudança de isolamento. Seção `ATALHO DE VALIDAÇÃO PROFUNDA` mantida, enxuta, ao final.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; a referência estrutural do backend é `planejar()` (`srv/ai-service.js:871-885`: promessa iniciada cedo, `usageOut` acumulado, consumo somado ao trace) e a do shell é `onNewConversation` (`Copilot.controller.js:707`).
2. **Zero breaking changes** — `ChatResult` só ganha campo (aditivo, nulo fora do 1º turno); `tituloDe` continua existindo e é o fallback byte a byte; o kill-switch é `AI_CHAT_TITLE_GENERATED=false`.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em **2026-09-09**; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, módulo `require()`ado, env var, arquivo de prompt e recurso citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — `MessageStrip` com aggregation `link` e `Link.press` têm molde no repo (`Wizard.view.xml:213`, `:287`); `Select.focus()` é o mesmo contrato de `TextArea.focus()` que `_foco` já usa. Nada fora do padrão provado.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega. O que controla fluxo é nosso: `orchestrate()` (`srv/lib/ai/orchestration.js`) devolve `{ content, usage: { promptTokens, completionTokens }, model }` e **lança** em filtro de conteúdo (`foiFiltrado(e)`, `srv/ai-service.js:967-969`) — é por isso que `gerarTitulo` trata **toda** exceção como "sem título", sem distinguir.
8. **O título nunca entra no caminho crítico** — `pTitulo` é iniciada logo após a redação da pergunta e só é aguardada **imediatamente antes da tx2**. Um `await` antes de `planejar()` ou de `orchestrate(chat)` serializa a geração e devolve a latência que a decisão original temia (PLAN R4).
9. **`gerarTitulo` nunca rejeita** — resolve `null` em qualquer falha (erro, filtro, vazio, não-string). `null` significa `tituloDe(pergunta)`. Uma rejeição derrubaria um turno já pago (PLAN R5).
10. **O provedor só vê `perguntaSegura`** — a entrada do título é a pergunta pseudonimizada e os nomes do escopo pseudonimizados, nunca `pergunta`. A reversão de pseudônimos acontece **dentro do perímetro**, antes de gravar (P11).
11. **`max_tokens` de `copilot.title` é ÚNICO no registry** (40) — o dublê de teste reconhece a operação pelo teto; teto repetido faz dois casos medirem a mesma chamada.
12. **`onNewConversation` não muda** — `onAskElsewhere` o compõe (chama e depois ajusta rascunho e foco). Alterá-lo mudaria o `+` da lista, que já foi validado em tela.
13. **`raw` só para `role === "user"`** — a resposta do assistente nunca vira rascunho (PLAN §4.1).
14. **Linguagem de negócio** nas chaves novas — "ambiente", nunca "recorte"/"escopo"; `TC-MAN-18` varre o bundle e reprova a volta do jargão.
15. **`_applyTurn` só sobrescreve `/chat/title` se `title` vier preenchido** — o 2º turno devolve `null`, e `null` não pode apagar o título do cabeçalho (PLAN TC-TIT-7).

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada** — validação runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador. Ambiente genuinamente indisponível (sem login/credencial/dados) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador — nunca "smoke pendente — checks listados"; o par não é arquivado com ela aberta.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

Dois repositórios. **Backend** (`mav-context-engine`): o turno de conversa redige a pergunta com um dicionário (`:849`), roda o planner (`copilot.plan`, teto 300) e a resposta (`copilot.chat`, teto 700), soma o consumo do planner no trace do turno (`:1043-1044`) e grava conversa + mensagens + trace numa tx (`:1060-1100`). O título nasce de `tituloDe(pergunta)` (`:314-317`) já no objeto `conversa` em memória (`:915`). O metering por operação acontece dentro de `orchestrate` — uma operação nova no registry de política ganha a linha rica sozinha. **Shell** (`mav-context-engine-shell`): a tela congela os seletores ao abrir uma conversa (`onSelectConversation` `:854`, `/scopeFrozen`), a faixa `stripScopeFrozen` (`Copilot.view.xml:313`) explica sem oferecer saída, e o turno do usuário guarda só HTML (`:1137`, `:1157`). A bancada do shell tem 148 casos (`tools/test-verbos-runtime.js`), a do backend `ESPERADOS = 63` (`test/lib/test-ia-conversa.js:3573`), e o teste de superfície (`test/integration/test-ai-chat-surface.js:365-371`) afirma a ordem `plan→chat` das chamadas do 1º turno **por índice** — a chamada paralela do título muda essa ordem.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em **2026-09-09**. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisito: a onda 2 entregue e integrada

```bash
# shell — a onda 2 está no lugar e commitada
grep -c 'id="conversationActions"' apps/ctx-copilot/webapp/view/Copilot.view.xml      # 1
ls apps/ctx-copilot/webapp/view/fragments/ConversationActionsSheet.fragment.xml         # existe
git log --oneline -1 -- apps/ctx-copilot/webapp/view/fragments/RenameConversationDialog.fragment.xml   # 7aa87c8 …
git status --porcelain apps/ctx-copilot tools/ | wc -l                                  # anotar: >0 = rodadas de tela pós-commit ainda em working tree
# backend — as actions da onda 2 existem
grep -c "action renameConversation\|action deleteConversation" srv/ai-service.cds       # 2
git status --porcelain srv/ test/ docs/ | wc -l                                          # anotar
```

- (1)–(2) e o `grep -c … = 2` falhando → **ABORTAR**: a onda 2 não está no lugar.
- `git status` com linhas → **prosseguir com warning** e registrar `DT-GIT-PREREQ-COPILOT_OUTRO_AMBIENTE_E_TITULO` (Alta) na tabela de findings, nomeando os arquivos — é o molde da onda anterior; commit é ato do operador.

### 0.2 Ancoragem — backend

- [ ] `grep -n "^function tituloDe" srv/ai-service.js` → `:314`; `grep -n "title: tituloDe(pergunta)" srv/ai-service.js` → `:915`
- [ ] `grep -n "const CHAT_OPERATION\|const CHAT_PROMPT_ID\|const CHAT_PROMPT_VERSION" srv/ai-service.js` → `:101-103`
- [ ] `grep -n "redigirTextoComDicionario(pergunta, tenant, dicionario)" srv/ai-service.js` → `:849` (é o ponto onde `perguntaSegura` e `dicionario` nascem — `pTitulo` começa **depois** desta linha)
- [ ] `grep -n "const planejar = async" srv/ai-service.js` → `:871`; `grep -n "usoDoPlano.promptTokens" srv/ai-service.js` → 2 hits (a soma no trace, `:1043-1044`)
- [ ] `grep -n "r = await orchestrate" srv/ai-service.js` → `:959`; `grep -n "if (!foiFiltrado(e)) throw e" srv/ai-service.js` → `:968`
- [ ] `grep -n "INSERT.into(ENT_CONVERSATIONS)" srv/ai-service.js` → `:1073`; `grep -n "function chatResultDe" srv/ai-service.js` → `:517`; `grep -n "return chatResultDe" srv/ai-service.js` → `:1192`
- [ ] `grep -n "const locale = resolveLocale(req.locale)" srv/ai-service.js` → `:783` (o `locale` do turno)
- [ ] `grep -n "seq: seqDaPergunta" srv/ai-service.js` → `:1054` (assistente, `+ 1`) e `:1086` (usuário); `grep -n "const seqDaPergunta" srv/ai-service.js` → anotar a fórmula — ela decide como o replay do 1º turno reconhece que é o 1º (§3.9)
- [ ] `grep -n "'copilot.chat': Object.freeze" srv/lib/ai/model-policy.js` → `:104`; `grep -c "max_tokens: 40" srv/lib/ai/model-policy.js` → **0** (o teto é inédito)
- [ ] `grep -c "'copilot.title'\|TITLE_OPERATION\|gerarTitulo\|reverterPseudonimos\|readBoolEnv" srv/ai-service.js srv/lib/ai/model-policy.js srv/lib/destinations.js` → **0** em todos (símbolos novos)
- [ ] `ls srv/ai/prompts/` → `chat-scoped.v1.md`, `explain-finding.v1.md`, `plan-analysis.v1.md`, `plan-analysis.v2.md` — **sem** `chat-title.*`; `grep -n "^id:\|^version:\|^operation:\|^# system\|^# user" srv/ai/prompts/chat-scoped.v1.md` → o formato que o arquivo novo copia
- [ ] `grep -n "const { readPositiveIntEnv } = require('./lib/destinations')" srv/ai-service.js` → `:86`; `grep -n "^function readPositiveIntEnv" srv/lib/destinations.js` → `:64`
- [ ] `grep -n "title\s*:" srv/ai-service.cds` dentro de `type ChatResult` (`:123`) → **0**
- [ ] `grep -n "const E2 = " test/lib/test-env-registry.js` → `:37`, regex com `readPositiveIntEnv|positiveIntEnv` — **sem** `readBoolEnv` (a ETAPA 6 o acrescenta, senão a env nova fica invisível ao guard)
- [ ] `grep -n "const porTeto = {" test/lib/test-ia-conversa.js` → `:540`; `grep -n "const USO_CHAT\|const MAX_TOKENS_CHAT" test/lib/test-ia-conversa.js` → `:483`, `:474`; `grep -n "const ESPERADOS" test/lib/test-ia-conversa.js` → `:3573` = **63**
- [ ] `grep -n "function tipoDe" test/integration/test-ai-chat-surface.js` → presente; `grep -n "doTurno1\[0\].maxTokens, 300" test/integration/test-ai-chat-surface.js` → `:370`
- [ ] `grep -n "AI_CHAT_HISTORY_MAX_TURNS" docs/runtime/ENVIRONMENT_PARAMS.md` → `:24` (a linha nova entra ao lado); `grep -n "a 1ª mensagem truncada em 120 chars" docs/api/07_IA_Copiloto.md` → `:204`; `grep -n '"conversationId": "…", "seq": 4,' docs/api/07_IA_Copiloto.md` → `:77`

### 0.3 Ancoragem — shell

- [ ] `grep -n "onNewConversation: function" …/Copilot.controller.js` → `:707`; `grep -n "onSelectConversation: function"` → `:854`; `grep -n "_turnoUsuario: function"` → `:1131`; `grep -n "html: paraHtml(o.content)"` → `:1157`; `grep -n "_applyTurn: function"` → `:1072`; `grep -n '"/chat/conversationId", o.conversationId'` → `:1076`
- [ ] `grep -n 'id="stripScopeFrozen"' …/Copilot.view.xml` → `:313`; `grep -n 'id="selSystem"'` → `:346`
- [ ] `grep -c "raw:\|_ultimaPerguntaDoUsuario\|onAskElsewhere\|lnkAskElsewhere\|oResult.title" …/Copilot.controller.js …/Copilot.view.xml` → **0** em ambos
- [ ] `grep -c "^linkAskElsewhere=" …/i18n/i18n.properties …/i18n/i18n_en.properties` → 0 em cada
- [ ] `grep -n '<link>' apps/ctx-onboarding/webapp/view/Wizard.view.xml` → `:213`, `:287` (molde)
- [ ] `grep -n 'await caso("CP4' tools/test-verbos-runtime.js` → presente; `node tools/test-verbos-runtime.js | tail -2` → **148 caso(s)**, `OK`
- [ ] `grep -n "const CODIGO_COPILOT" tools/test-verbos-runtime.js` → `:2097` (toda asserção de XML nova lê daqui, não de `XML_COPILOT`)

### 0.4 Decisões que a ancoragem fecha

- **Reversão de pseudônimos:** `grep -rn "dicionario" srv/lib/ai/analysis-planner.js srv/ai-service.js | grep -v "^\s*//" | grep -i "revert\|origin\|inver"` — se existir função que devolva o valor original a partir do pseudônimo, **reusar** (anotar `arquivo:linha` no finding); senão `reverterPseudonimos` da ETAPA 3 é a sede. Conferir a **direção** do `Map` (`dicionario.entries()` → `[original, pseudonimo]` ou o inverso) lendo `redigirTextoComDicionario` — a implementação da ETAPA 3 depende disso.
- **`orchestrate` lança em filtro** (`:967-969`), não devolve `outcome`: o `catch` de `gerarTitulo` cobre filtro, transporte e teto de uma vez — não há `r.outcome` a consultar (o PLAN §4.6 previa a consulta; a medição a torna desnecessária). Registrar como finding Info.
- **`readBoolEnv` não existe**: nasce em `srv/lib/destinations.js` ao lado de `readPositiveIntEnv` (mesma família, mesmo export).

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado.

---

## ETAPA 1 — Backend: a operação `copilot.title` no registry (Complexidade: Baixa)

**Arquivos:** `srv/lib/ai/model-policy.js`.

Ao lado de `'copilot.chat'` (`:104`), com o comentário do PLAN §4.5:

```js
  'copilot.title': Object.freeze({
    model_name: 'gpt-4o-mini',
    model_params: Object.freeze({ max_tokens: 40 }),
    group: 'GENERATION',
    filtering: CONTENT_SAFETY_ESTRITO,
  }),
```

### Validação da Etapa 1

**Estática:**

- [ ] `grep -n "'copilot.title'" srv/lib/ai/model-policy.js` → 1; `grep -c "max_tokens: 40" srv/lib/ai/model-policy.js` → **1**
- [ ] `node -e "console.log(require('./srv/lib/ai/model-policy.js').policyOf('copilot.title').model_params.max_tokens)"` → `40`

**Runtime:** n/a (only static) — registro de política; o caminho que o consome nasce na ETAPA 3.

---

## ETAPA 2 — Bancadas ANTES do handler: a 3ª operação nos dois dublês (Complexidade: Média — bloqueador)

**Arquivos:** `test/lib/test-ia-conversa.js`, `test/integration/test-ai-chat-surface.js`.

Diretiva 10 da casa: a bancada precede a entrega, senão o caso mede o dublê. Duas bancadas reconhecem chamadas do modelo, e as duas hoje só conhecem duas operações do turno.

### 2.1 `test-ia-conversa.js` — o dublê por teto

```js
// DEPOIS — ao lado de MAX_TOKENS_CHAT (:474) e USO_CHAT (:483)
const MAX_TOKENS_TITULO = policy.policyOf('copilot.title').model_params.max_tokens;
const USO_TITULO = { prompt: 60, completion: 12 };
// no porTeto (:540)
        [MAX_TOKENS_TITULO]: 'copilot.title',
// no despacho (:554-559), ANTES do ramo do chat:
      if (operacao === 'copilot.title') {
        const f = roteiro.titulo || (() => 'Achados críticos no ambiente');
        return corpoOk(await f(config, n), { uso: USO_TITULO });
      }
```

Acrescentar `deTitulo = () => chamadas.filter((c) => c.operacao === 'copilot.title')` ao lado de `deChat`/`dePlano` (`:572-573`).

### 2.2 `test-ai-chat-surface.js` — classificar pelo teto, não pelo prefixo

`tipoDe(config)` hoje decide por `startsWith('SCOPE:')` na última mensagem → `plan`/`chat`. A chamada do título quebraria a classificação **e** a ordem por índice em `:365-371`.

```js
// DEPOIS
function tipoDe(config) {
  const teto = maxTokensDe(config);
  const porTeto = { 300: 'plan', 700: 'chat', 40: 'title' };
  if (!porTeto[teto]) throw new Error(`teto de saída fora do registry: ${teto}`);
  return porTeto[teto];
}
```

E em `:365-371`: filtrar `const pagas = doTurno1.filter((c) => c.tipo !== 'title')` e manter as asserções `['plan','chat']`/`300`/`700` sobre `pagas`; acrescentar `assert.strictEqual(doTurno1.filter((c) => c.tipo === 'title').length, 1, 'o 1º turno gera o título UMA vez')`; no bloco do 2º turno (`const marca = chamadas.length`, `:375+`), acrescentar que **nenhuma** chamada `title` acontece depois da marca.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -n "MAX_TOKENS_TITULO\|USO_TITULO\|roteiro.titulo\|deTitulo" test/lib/test-ia-conversa.js` → 4+ hits
- [ ] `grep -n "40: 'title'" test/integration/test-ai-chat-surface.js` → 1

**Runtime:**

- [ ] `npm test` → `64 pass, 0 fail` (a bancada nova não muda o produto ainda; as duas suítes seguem verdes — o `test-ai-chat-surface` continua passando porque ainda não há chamada `title`, e a asserção de "1 título" **tem de FALHAR** aqui: rodá-la e anotar a falha como prova de que ela mede algo; comentar com `PENDENTE-CONSUMIDOR(ETAPA 3)` até a ETAPA 3 e descomentar lá)

---

## ETAPA 3 — Backend: o título gerado no 1º turno (Complexidade: Alta)

**Arquivos:** `srv/lib/destinations.js`, `srv/ai/prompts/chat-title.v1.md` (**NOVO**), `srv/ai-service.js`.

### 3.1 `readBoolEnv` em `srv/lib/destinations.js`

Ao lado de `readPositiveIntEnv` (`:64`), exportado junto:

```js
/** `'false'`/`'0'`/`'off'` (case-insensitive) desligam; tudo o mais, inclusive ausente, vale `defaultValue`. */
function readBoolEnv(name, defaultValue) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return defaultValue;
  return !/^(false|0|off|no)$/i.test(String(raw).trim());
}
```

### 3.2 O prompt `srv/ai/prompts/chat-title.v1.md`

Mesmo formato de `chat-scoped.v1.md`: frontmatter (`id: chat-title`, `version: v1`, `operation: copilot.title`, nota de desenho comentada), `# system` com as regras do PLAN §4.7 (uma linha; ≤ 60 caracteres; idioma da pergunta — o `{locale}` entra como no `chat-scoped`; sem aspas nem ponto final; nomeia o assunto, não repete a pergunta; mantém o ambiente se a pergunta o citar; responde só com o título; **pseudônimos são rótulos — copie-os, não os decifre**), `# user`:

```
SCOPE:
{scope}

QUESTION:
{question}

Write the title.
```

O par (id, versão) é **imutável** a partir do primeiro trace que o cite (`prompt-registry.js:8-12`): editar depois é criar `v2`.

### 3.3 Constantes e imports em `srv/ai-service.js`

```js
// :86
const { readPositiveIntEnv, readBoolEnv } = require('./lib/destinations');
// ao lado de CHAT_PROMPT_VERSION (:103)
const TITLE_OPERATION = 'copilot.title';
const TITLE_PROMPT_ID = 'chat-title';
const TITLE_PROMPT_VERSION = 'v1';
const TITLE_MAX_OUT_CHARS = 60;
// ao lado dos knobs (:110-111)
const TITLE_GENERATED = readBoolEnv('AI_CHAT_TITLE_GENERATED', true);
```

### 3.4 `reverterPseudonimos` (se a 0.4 não achou sede existente)

Implementação completa do PLAN §4.6, com a direção do `Map` conferida na 0.4. Do pseudônimo mais longo para o mais curto. Exportar em `module.exports` (`:572`) para o caso unitário.

### 3.5 `gerarTitulo`

```js
async function gerarTitulo({ tenant, perguntaSegura, escopoSeguro, dicionario, locale, usageOut, logger }) {
  if (!TITLE_GENERATED) return null;
  try {
    const tpl = promptRegistry.load(TITLE_PROMPT_ID, TITLE_PROMPT_VERSION);
    const system = promptRegistry.render(tpl.system, { locale });
    const input = promptRegistry.render(tpl.user, {
      scope: escopoSeguro && Object.keys(escopoSeguro).length ? JSON.stringify(escopoSeguro) : 'whole environment',
      question: perguntaSegura,
    });
    const r = await orchestrate({ tenant, operation: TITLE_OPERATION, input, system, history: [], cds, logger });
    usageOut.promptTokens += r.usage.promptTokens;
    usageOut.completionTokens += r.usage.completionTokens;
    const limpo = tituloDe(reverterPseudonimos(r.content, dicionario))
      .replace(/^["'“”«»]+|["'“”«».]+$/g, '').trim();
    return limpo && limpo !== '…' ? limpo.slice(0, TITLE_MAX_OUT_CHARS) : null;
  } catch (e) {
    // Filtro, transporte, teto, template — TUDO cai aqui e vira "sem título".
    // Rejeitar derrubaria um turno já pago pelo planner (Diretiva 9).
    logger.warn?.(`[ai] ${TITLE_OPERATION} falhou — título cai no fallback: ${e && e.message}`);
    return null;
  }
}
```

Conferir o **shape real** de `escopoSeguro` (`:855`, `redigirNomesDoEscopo`) antes de serializá-lo — se for string, usar direto.

### 3.6 A corrida no handler `chat`

```js
// logo após a redação dos nomes do escopo (:855), ANTES de `const usoDoPlano` (:870)
const usoDoTitulo = { promptTokens: 0, completionTokens: 0 };
const pTitulo = !estado.conversa
  ? gerarTitulo({ tenant, perguntaSegura, escopoSeguro, dicionario, locale, usageOut: usoDoTitulo, logger: LOG })
  : Promise.resolve(null);
```

```js
// imediatamente ANTES da tx2 (:1060), depois de `traceDoTurno` estar montado
const titulo = (await pTitulo) || tituloDe(pergunta);
if (conversaNova) conversa.title = titulo;
```

```js
// no traceDoTurno (:1043-1044)
promptTokens: (outcome === 'OK' ? r.usage.promptTokens : 0) + usoDoPlano.promptTokens + usoDoTitulo.promptTokens,
completionTokens: (outcome === 'OK' ? r.usage.completionTokens : 0) + usoDoPlano.completionTokens + usoDoTitulo.completionTokens,
```

**Atenção à ordem:** `traceDoTurno` é montado em `:1005-1020` — a soma de `usoDoTitulo` exige que `await pTitulo` já tenha acontecido. Colocar o `await` **entre** a resposta (`:969`) e a montagem do trace, e conferir por grep que ele fica em linha **posterior** à de `orchestrate({ … CHAT_OPERATION` (Diretiva 8).

### 3.7 `chatResultDe` devolve o título

```js
// :517
function chatResultDe({ conversa, mensagem, trace, followUps = [], replayed = false, title = null }) {
  …
    conversationId: (conversa && conversa.ID) || null,
    title: title ?? null,
```

- Chamada em `:1192`: `title: conversaNova ? titulo : null`.
- **Replay do 1º turno** (`:1156`, `veredito.resultado`): onde `veredito.resultado` é montado, passar `title: conversa.title` quando a mensagem reapresentada for a do 1º turno — o critério é a fórmula de `seqDaPergunta` anotada na 0.2 (assistente do 1º turno = `seq 2` se o usuário nasce em `1`). Se a fórmula for outra, usar o equivalente e registrar.

### 3.8 Descomentar a asserção `PENDENTE-CONSUMIDOR(ETAPA 3)` da ETAPA 2.2.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -n "TITLE_OPERATION\|TITLE_PROMPT_ID\|TITLE_GENERATED\|^async function gerarTitulo\|^function reverterPseudonimos" srv/ai-service.js` → todos presentes
- [ ] `grep -n "await pTitulo" srv/ai-service.js` → **1**, com número de linha **maior** que o de `r = await orchestrate` e **menor** que o de `const traceDoTurno`
- [ ] `grep -c "usoDoTitulo" srv/ai-service.js` → **4** (declaração, `usageOut`, duas somas)
- [ ] `grep -n "title: conversaNova ? titulo : null" srv/ai-service.js` → 1; `grep -n "title = null" srv/ai-service.js` → na assinatura de `chatResultDe`
- [ ] `ls srv/ai/prompts/chat-title.v1.md`; `node -e "const r=require('./srv/lib/ai/prompt-registry.js');const t=r.load('chat-title','v1');console.log(t.system.length>0, t.user.includes('{question}'))"` → `true true`
- [ ] `grep -c "PENDENTE-CONSUMIDOR" test/integration/test-ai-chat-surface.js` → **0**
- [ ] `node --check srv/ai-service.js srv/lib/destinations.js`; `npx cds compile srv --to sql > /dev/null`

**Runtime:**

- [ ] `npm test` → `64 pass, 0 fail` — o `test-ai-chat-surface` agora conta **1** chamada `title` no 1º turno e **0** no 2º; `TC-IAC2-1` continua com **1 trace** por turno (o título não cria trace)

---

## ETAPA 4 — Contrato: `ChatResult.title` (Complexidade: Baixa)

**Arquivos:** `srv/ai-service.cds`, `docs/api/openapi/ai-assist.v1.json` (regenerado).

Em `type ChatResult` (`:123`), logo após `conversationId`, com o comentário do PLAN §4.8. Depois: `npm run gen:openapi`.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -n "title *: String(120)" srv/ai-service.cds` → 1, entre `conversationId` e `seq`
- [ ] `node scripts/gen-openapi.js --check` → OK; `grep -c '"title"' docs/api/openapi/ai-assist.v1.json` → cresceu em relação ao baseline (anotar os dois números)

**Runtime:** n/a (only static) — o campo é lido pela ETAPA 5 e pela tela na ETAPA 7.

---

## ETAPA 5 — Backend: `TC-TIT-1..6` e as mutações (Complexidade: Alta)

**Arquivos:** `test/lib/test-ia-conversa.js`.

Os seis casos da tabela do PLAN §5.1, no molde de `TC-IAC2-1` (`:1032`), com `roteiro.titulo` como sabotagem. Detalhes que decidem:

- **TC-TIT-1:** afirmar `title` no banco **e** em `ChatResult`, `deTitulo().length === 1`, e `promptTokens` do trace = `USO_CHAT.prompt + USO_PLANO.prompt + USO_TITULO.prompt`. Segunda metade: repetir o 1º turno com o **mesmo `clientTurnId`** → replay devolve `title` idêntico e `deTitulo().length` continua 1.
- **TC-TIT-3:** três montagens — `roteiro.titulo` que lança; que devolve `""`; e que devolve conteúdo com `finishReason` de filtro (usar o mecanismo que o dublê já tem para `FILTERED` no chat, `roteiro.finishReasonChat`/`foiFiltrado` — conferir como o dublê produz filtro e reproduzir para a operação `title`). Nos três, `outcome` do turno = `OK`.
- **TC-TIT-4:** `process.env.AI_CHAT_TITLE_GENERATED = 'false'` **antes** do `require` do módulo (o knob é lido na carga) — a suíte carrega `srv/ai-service.js` uma vez, então este caso roda num **processo filho** (`child_process.execFileSync(process.execPath, …)`) ou o knob é lido por função (`titleGenerated()`) em vez de constante. **Decidir pela função** se a suíte não tiver molde de processo filho: `const titleGenerated = () => readBoolEnv('AI_CHAT_TITLE_GENERATED', true)` e `if (!titleGenerated()) return null;` — registrar a escolha.
- **TC-TIT-5:** `roteiro.titulo` devolve `'Falhas de ' + <o pseudônimo que apareceu no input>` — o dublê lê `chamada.template` para achar o pseudônimo; afirmar que o input **não** contém o valor cru e que `AiConversations.title` **contém**.
- **TC-TIT-6:** `roteiro.titulo` com aspas + ponto final; 2ª montagem com 200 chars; afirmar `system` da chamada `title` contém o `locale`.

`ESPERADOS = 63` → **69**.

| # | Mutação (reverter após cada — hash do arquivo antes/depois, `git diff` não serve com a entrega não commitada) | Caso que TEM de falhar |
|---|---|---|
| M8 | `pTitulo` gerado em todo turno (tirar `!estado.conversa ?`) | TC-TIT-2 |
| M9 | `gerarTitulo` relança no `catch` | TC-TIT-3 |
| M10 | ignorar `TITLE_GENERATED` | TC-TIT-4 |
| M11 | passar `pergunta` em vez de `perguntaSegura` | TC-TIT-5 |
| M12 | não chamar `reverterPseudonimos` | TC-TIT-5 |
| M13 | não somar `usoDoTitulo` no trace | TC-TIT-1 |
| M14 | `max_tokens: 700` em `copilot.title` | o dublê reprova alto (`teto de saída fora do registry` **ou** classificação dupla) — anotar qual |

### Validação da Etapa 5

**Estática:**

- [ ] `grep -c "TC-TIT-" test/lib/test-ia-conversa.js` → **6**; `grep -n "const ESPERADOS = 69"` → 1

**Runtime:**

- [ ] `npm test` → `64 pass, 0 fail`, e a linha de `test-ia-conversa` reporta **69** casos
- [ ] Cada mutação M8–M14 aplicada → o caso nomeado reprova; arquivo restaurado (hash igual); resultados na tabela de findings

---

## ETAPA 6 — Docs do serviço e registro do parâmetro (Complexidade: Baixa)

**Arquivos:** `docs/api/07_IA_Copiloto.md`, `docs/runtime/ENVIRONMENT_PARAMS.md`, `test/lib/test-env-registry.js`.

1. `07_IA_Copiloto.md:204` — o texto do PLAN §4.10; `:77` (JSON de `ChatResult`) ganha `"title": "Falhas de login no IAS"` e a tabela campo a campo ganha a linha de `title` ("só no 1º turno; nulo depois").
2. `ENVIRONMENT_PARAMS.md` — linha de `AI_CHAT_TITLE_GENERATED` ao lado de `:24`, no formato da tabela (Env · Default `true` · Unidade booleano · Consumidor `srv/ai-service.js` com o que desliga e o que custa ligado · Doc `07_IA_Copiloto.md`).
3. `test-env-registry.js:37` — `E2` passa a `/(?:readPositiveIntEnv|positiveIntEnv|readBoolEnv)\(\s*'([A-Z][A-Z0-9_]+)'/g`: sem isso a env nova é invisível ao guard e a linha do registro poderia sumir sem que nada acusasse.

### Validação da Etapa 6

**Estática:**

- [ ] `grep -n "AI_CHAT_TITLE_GENERATED" docs/runtime/ENVIRONMENT_PARAMS.md` → 1; `grep -n "readBoolEnv" test/lib/test-env-registry.js` → 1
- [ ] `grep -n "gerado por IA no 1º turno" docs/api/07_IA_Copiloto.md` → ≥1; `grep -n '"title"' docs/api/07_IA_Copiloto.md` → ≥1
- [ ] `node test/lib/test-env-registry.js` → OK (e, como prova de que o guard vê a env: remover a linha do registro temporariamente → reprova; restaurar)
- [ ] `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação e registro.

---

## ETAPA 7 — Shell: o turno guarda o cru, a ação, e o título no cabeçalho (Complexidade: Média)

**Arquivos:** `apps/ctx-copilot/webapp/controller/Copilot.controller.js`.

1. `raw` em `_turnoUsuario` (`:1131`) e no mapeamento do histórico (`:1157`, só `role === "user"`) — PLAN §4.1.
2. `_ultimaPerguntaDoUsuario` e `onAskElsewhere` — PLAN §4.2, completos; `onAskElsewhere` **antes** de `onNewConversation` no arquivo, com o JSDoc do PLAN.
3. `_applyTurn` (`:1072`): `if (o.title) { this._oUi.setProperty("/chat/title", o.title); }` ao lado do `conversationId` (`:1075-1076`).

### Validação da Etapa 7

**Estática:**

- [ ] `grep -n "raw:" …/Copilot.controller.js` → **2**; `grep -n "_ultimaPerguntaDoUsuario: function\|onAskElsewhere: function"` → 2; `grep -n "o.title"` → 1 em `_applyTurn`
- [ ] Em `onAskElsewhere`: a linha de `_ultimaPerguntaDoUsuario()` tem número **menor** que a de `this.onNewConversation()`
- [ ] `onNewConversation` inalterado: `sed -n '707,714p'` idêntico ao baseline anotado na ETAPA 0
- [ ] `node --check …/Copilot.controller.js`

**Runtime:** n/a (only static) — a ETAPA 9 mede o comportamento.

---

## ETAPA 8 — Shell: o link na faixa e a chave i18n (Complexidade: Baixa)

**Arquivos:** `apps/ctx-copilot/webapp/view/Copilot.view.xml`, `apps/ctx-copilot/webapp/i18n/i18n.properties`, `i18n_en.properties`.

PLAN §4.3 (o `MessageStrip` ganha `<link>` com `lnkAskElsewhere`) e §4.4 (`linkAskElsewhere`, com comentário `#XLNK` acima da chave nos dois bundles).

### Validação da Etapa 8

**Estática:**

- [ ] `grep -n 'id="lnkAskElsewhere"' …/Copilot.view.xml` → 1, dentro de `<link>` de `stripScopeFrozen`, com `press=".onAskElsewhere"` e `visible="{ui>/chat/hasTurns}"`
- [ ] `grep -c "^linkAskElsewhere=" …/i18n.properties …/i18n_en.properties` → 1 em cada; `grep -n "^linkAskElsewhere=" …/i18n.properties | grep -ci "recorte\|escopo"` → **0**
- [ ] `node tools/check-view-integrity.js && node tools/check-ux.js && node tools/check-i18n.js && node tools/check-verbos.js` → OK

**Runtime:** n/a (only static) — a ETAPA 9 mede o comportamento.

---

## ETAPA 9 — Shell: `TC-OUT-1..5`, `TC-TIT-7` e as mutações (Complexidade: Média)

**Arquivos:** `tools/test-verbos-runtime.js` (seção do `ctx-copilot`, antes de `const iCasosCopilot`).

Os seis casos da tabela do PLAN §5.1 com `montarChat`/`clicarChat`; asserções de XML lêem `CODIGO_COPILOT`. Detalhes que decidem:

- **TC-OUT-1:** dois turnos do usuário (com um só, M1 passaria); afirmar `reg.focos` termina em `selSystem` — o dublê `byId` devolve `null` para ids desconhecidos (`:2790-2799`), então acrescentar `selSystem` ao `byId` com um `focus()` que registra em `reg.focos`, no molde de `campoPergunta`.
- **TC-OUT-3:** o request pós-troca lido de `reg.turnos` — afirmar **ausência** de `conversation` e presença de `scope.system === "S-9"`.
- **TC-TIT-7:** `RESPOSTA_CHAT.title` no 1º turno; 2º turno com `title: null` **não** apaga `/chat/title`.

| # | Mutação | Caso que TEM de falhar |
|---|---|---|
| M1 | `_ultimaPerguntaDoUsuario` varre de frente | TC-OUT-1 |
| M2 | ler a pergunta DEPOIS de `onNewConversation()` | TC-OUT-1 |
| M3 | remover `if (!sPergunta) return` | TC-OUT-2 |
| M4 | não zerar `conversationId` (simular: `onAskElsewhere` sem `onNewConversation`) | TC-OUT-3 |
| M5 | histórico grava `raw` também para `assistant` | TC-OUT-4 |
| M6 | tirar `visible="{ui>/chat/hasTurns}"` do link | TC-OUT-5 |
| M7 | `_applyTurn` grava `/chat/title` sem o `if` | TC-TIT-7 |

Mutações por script a partir de arquivo, com alvo casado por regex tolerante a EOL e resultado lido por `indexOf("FAIL  <caso>")` — nunca `node -e` com backtick (lições F13/F25 da onda 2).

### Validação da Etapa 9

**Estática:**

- [ ] `grep -c 'await caso("TC-OUT-\|await caso("TC-TIT-7' tools/test-verbos-runtime.js` → **6**

**Runtime:**

- [ ] `node tools/test-verbos-runtime.js | tail -2` → **154 caso(s)**, `OK — nenhum caso falhou`; a linha de contagem atribui os 6 a "verbos freestyle do ctx-copilot"
- [ ] `CP4` continua verde; cada M1–M7 reprova o caso nomeado; originais restaurados

---

## ETAPA 10 — Validação consolidada e build (Complexidade: Baixa)

**Arquivos:** somente execução.

Baseline do HEAD anotado na ETAPA 0 (64/0 backend; 148 shell).

**Runtime (obrigatória):**

- [ ] Backend: `npm test` → `64 pass, 0 fail` com `test-ia-conversa` em **69**; `npm run lint` e `npm run lint:docs` → exit 0
- [ ] Shell: `npm run lint` → exit 0 (inclui `test-verbos-runtime` **154** e `check-dist`); `npm run build` → `check-dist OK`
- [ ] Conteúdo do `.mtar` do shell conferido por dentro (molde da onda 2: extrair `mav-ctx-app-content/resources/data.zip` → `ctx-copilot.zip`): o `Copilot.view.xml` servido contém `lnkAskElsewhere`; o controller servido contém `onAskElsewhere` e `o.title`; o bundle servido contém `linkAskElsewhere`
- [ ] Backend: `mbt build` → `gen/srv` contém `chat-title.v1.md` e `srv/ai-service.js` com `gerarTitulo` — o prompt novo é arquivo, e arquivo esquecido no build é a classe do `resources.tgz`

---

## ETAPA 11 — Deploy DEV e cadeia de observação (Complexidade: Média)

**Pré-condição:** `cf target` responde; HANA ligada. **Os DOIS MTAs sobem** — o backend mudou.

1. `cf deploy` do backend e do shell → `EXIT_DEPLOY=0` nos dois; `cf app` → `started`.
2. **Cadeia de 7 elos** (PLAN §5.2). Elos 1, 2, 3 e 6 exigem navegador — o operador; elos 4, 5 e 7 são **probe somente-leitura** no droplet `mav-ctx-srv` (molde: `probe-cadeia.js` da onda 2 — `cds.model` linkado antes do `connect`, `SELECT` apenas), rodado **depois** de o operador criar uma conversa pelo link:
   - elo 4: `SELECT ID, TITLE, SYSTEM_ID, TURNS FROM AiConversations WHERE ID IN (<nova>, <anterior>)` → nova com título gerado (≠ 1ª pergunta, ≤ 60) e `SYSTEM_ID` novo; anterior idêntica ao antes
   - elo 5: `SELECT operation, calls, promptTokens FROM AiConsumptionCounters WHERE operation = 'copilot.title'` → `calls` +1; trace da nova com `promptTokens` = chat + plano + título
   - elo 7: `durationMs` do trace do 1º turno da nova × de um 1º turno anterior (mesma vista) — diferença dentro do ruído
3. Elo sem observador disponível → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com o **próximo número livre** (`grep -rho "DT-VALIDATION-RUNTIME-PENDING-[0-9]*" docs/debt docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md | sort -u`), comando exato + output esperado + bloqueador.

### Validação da Etapa 11

- [x] `EXIT_DEPLOY=0` ×2; `cf app mav-ctx-srv` e `cf app mav-ctx-shell` → `started` — **2026-09-10**: backend 01:26Z e shell 01:35Z, `Process finished` nos dois; `cf apps` → `started` em `mav-ctx-srv`, `mav-ctx-worker` e `mav-ctx-shell`; o droplet tem `copilot.title`, `AI_CHAT_TITLE_GENERATED` e `chat-title.v1.md`
- [x] Elos 4, 5 e 7 com output real colado; elos 1, 2, 3 e 6 aprovados pelo operador ou em DT pendente completa — **2026-09-10**: elos 1, 2, 3 e 6 aprovados pelo operador, já na forma da bifurcação (A1–A4 e A7 do roteiro); elos 4 e 5 pela fase `depois` da sonda (E4b, E4c, E5a' e E5b' ok — o E4a aprovou o nome dado no A7, e a prova do título gerado é o E5a' somado ao A4); elo 7 pelo proxy **reprovado** (8.075 ms numa resposta de 304 tokens) e o modo estrito adiado pelo operador em `DT-CTX-AI-TITULO-LATENCIA-AB-01`. Output colado na RESOLVIDA §36.

**Runtime:** deploy real + probes contra o DEV.

---

## ETAPA 12 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/debt/DIVIDAS_REPRESADAS.md` (se houver DT represada), `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN associado.

> Última etapa, sempre. **Operações git (commit/branch/push/PR/merge) NUNCA são etapa** — são exclusivas do operador humano; o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 12.1 Dívidas resolvidas/descartadas por este PROMPT

- [x] Nenhuma DT pré-existente é fechada por esta entrega (a `DT-CTX-SHELL-ROLAGEM-VERTICAL-01` é independente e fecha pela sua própria observação). Se a execução fechar alguma, seguir o rito: entrada na RESOLVIDA **primeiro**, depois REMOVER dos registries ativos. — **2026-09-10:** a ROLAGEM fechou pela própria observação, na mesma sessão de tela (RESOLVIDA §35).

### 12.2 Dívidas novas residuais criadas por este PROMPT

- [x] `DT-GIT-PREREQ-COPILOT_OUTRO_AMBIENTE_E_TITULO`, se a 0.1 a registrou; qualquer `DT-VALIDATION-RUNTIME-PENDING-<NN>` da ETAPA 11 — nos dois registries no mesmo ato, e contadores da CONSOLIDADA reconciliados (`corpo == acionáveis + decisão + represadas`). — **2026-09-10:** a `DT-GIT-PREREQ` não foi aberta; a `DT-VALIDATION-RUNTIME-PENDING-12` nasceu na ETAPA 11 e fechou depois da sessão de tela (RESOLVIDA §36); o resíduo virou `DT-CTX-AI-TITULO-LATENCIA-AB-01`, represada. Contadores: 34 = 30 + 1 + 3.
- [x] **Registrar o gatilho da sonda:** nota na `DT`/PLAN de que a opção B (escopo mutável) só entra se, duas semanas após o deploy, o operador reportar que a dor persiste — é o dado que a funcionalidade (1) existe para produzir. — **Disparou no primeiro dia:** o operador validou o link em 2026-09-10 e pediu o contexto da conversa original; a resposta foi a bifurcação, e a opção B continua descartada (nota no cabeçalho do PLAN).

### 12.3 Arquivamento do par (somente com as 3 portas do DoD atravessadas — checklist verde, suíte verde, runtime executado sem `DT-VALIDATION-RUNTIME-PENDING` ativa — e registries sincronizados)

- [x] Nota de fecho no PLAN (§9.9) + `Status → Executado`; status de conclusão no cabeçalho deste PROMPT. — feitos em 2026-09-10.
- [x] Mover PROMPT **e** PLAN de `docs/work/` para `docs/work/done/`; religar links nos dois sentidos (`../` → irmão para quem já está em `done/`; `../work/` → `../work/done/` para quem está fora); `npm run gen:index`; `npm run lint:docs` → exit 0. — **2026-09-10**, junto com o par da bifurcação: 4 arquivos movidos, 17 links religados, `lint:docs` exit 0 com 2154 links válidos.
- [x] DoD parcial? **NÃO mover** — nota no cabeçalho: `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.` — não se aplica: o DoD fechou, e o resíduo é uma DT represada, não uma validação pendente.

### Validação da Etapa 12

- [x] Para cada DT nova: `grep -c "DT-<ID>" docs/debt/DIVIDAS_PENDENTES.md` → 1 **e** `grep -c "DT-<ID>" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥1 — a única DT nova, `DT-CTX-AI-TITULO-LATENCIA-AB-01`, nasceu **represada**: CONSOLIDADA 1, REPRESADAS 1 e PENDENTES 0, que é o lugar de uma represada (DT_GUIDE §3.1). Contadores 34 = 30 + 1 + 3.
- [x] `ls docs/work/PROMPT_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO.md` → não existe; `ls docs/work/done/PROMPT_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO.md docs/work/done/PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO.md` → presentes
- [x] `grep -rln "work/PROMPT_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO\|work/PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO" docs/ | grep -v "/done/"` → 0, e 0 também para os caminhos do par da bifurcação

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Repo |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador) — inclui a onda 2 integrada e as 3 decisões da 0.4 | Baixa | leitura |
| 1 | Operação `copilot.title` no registry | Baixa | backend |
| 2 | **Bancadas antes do handler**: 3ª operação nos dois dublês | Média | backend |
| 3 | `readBoolEnv`, prompt `chat-title.v1`, `reverterPseudonimos`, `gerarTitulo`, a corrida, o trace, `ChatResult.title` | Alta | backend |
| 4 | `ChatResult.title` no CDS + OpenAPI | Baixa | backend |
| 5 | `TC-TIT-1..6` + M8–M14 | Alta | backend |
| 6 | Docs do serviço, registro do parâmetro, guard do registro | Baixa | backend |
| 7 | `raw`, `_ultimaPerguntaDoUsuario`, `onAskElsewhere`, `_applyTurn` | Média | shell |
| 8 | O link na faixa + i18n | Baixa | shell |
| 9 | `TC-OUT-1..5`, `TC-TIT-7` + M1–M7 | Média | shell |
| 10 | Validação consolidada + builds com conferência de conteúdo | Baixa | — |
| 11 | Deploy dos 2 MTAs + cadeia de 7 elos | Média | — |
| 12 | Sync de registries + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12. O bloco do backend (1–6) e o do shell (7–9) são independentes até a 10; a 7 depende da 4 só no `_applyTurn` (o campo precisa existir no contrato).

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0.4 | Média | **A âncora `:1157` do PLAN apontava para o lugar errado.** O PLAN §4.1 mandava gravar `raw` em dois pontos — `_turnoUsuario` e "o mapeamento do histórico" em `:1157`. Medido: `:1157` é `_turnoAssistente`, e o histórico chama a MESMA `_turnoUsuario` (`:948`) que o envio (`:1017`) | Seguir o PLAN ao pé da letra teria posto `raw` na bolha do ASSISTENTE — a resposta do copiloto viraria rascunho ao clicar no link | `raw` numa sede só, em `_turnoUsuario`. O `role === "user"` condicional que o PLAN previa deixou de ser necessário: a bolha do assistente não tem `raw` por construção. **TC-OUT-4** afirma as duas metades (o cru chega, e o assistente não tem `raw`) |
| F2 | 0.4 | Média | **`escopoSeguro` é objeto de TRÊS chaves fixas, não uma coleção.** O PLAN §4.6 escreveu `Object.keys(escopoSeguro).length ? … : 'whole environment'` | `Object.keys` seria **sempre 3** (os eixos não escolhidos vêm `null`), e o prompt nunca diria "ambiente inteiro" — a conversa sem recorte receberia um SCOPE mentiroso | O teste passou a ser sobre os VALORES: `['system','source','matrix'].map(…).filter(n => n && n.name)`. Achado antes da primeira linha de código, pela leitura de `redigirNomesDoEscopo` |
| F3 | 0.4 | Info | **`orchestrate` LANÇA em filtro de conteúdo, não devolve `outcome`.** O PLAN §4.6 previa consultar `r.outcome !== 'OK'` | A consulta seria código morto: `foiFiltrado(e)` (`:967`) mostra que filtro sobe como exceção | O `catch` de `gerarTitulo` cobre filtro, transporte, teto e template de uma vez — e a Diretiva 7 do PROMPT foi escrita com esse contrato medido, não suposto |
| F4 | 0.4 | Info | **Já existia meia sede para a reversão de pseudônimo:** `inverterDicionario` é exportado (`analysis-planner.js:942`) e o planner o usa para valores de filtro | Reimplementar a inversão criaria duas regras de colisão de HMAC em lugares diferentes | `reverterPseudonimos` REUSA `inverterDicionario` e acrescenta só o que faltava: substituição em texto livre, do pseudônimo mais longo para o mais curto (rótulos compartilham prefixo) |
| F5 | 2 | **Alta** | **O `tipoDe` novo do teste de superfície quebrou o `explainFinding`.** Troquei a classificação por prefixo (`SCOPE:`) pela do teto de saída, e mapeei só as três operações do turno — mas o mesmo dublê serve `finding.explain` (teto 500), que passou a cair em "teto fora do registry" | `TC-IAC2-15` caiu com uma falha que parecia defeito de produção e era da bancada | As QUATRO operações no `porTeto`, com `explain` ganhando tipo próprio (classificá-lo como `chat` seria duas operações no mesmo rótulo). A troca do critério era necessária: o `chat-title.v1` também abre por `SCOPE:`, e o prefixo passaria a chamar o título de plano |
| F6 | 3 | **Alta** | **O dublê do título media a si mesmo.** `completionOk(texto, tokens)` JÁ devolve a função `(config) => resposta`; eu a embrulhei noutra arrow, então o `orchestrate` recebia uma FUNÇÃO no lugar da resposta HTTP, a geração falhava e o título caía no fallback — **em silêncio** | A entrega pareceria funcionar com o título nunca sendo gerado. É a classe D4 (bancada que mede outra coisa), a mesma que a onda anterior pagou duas vezes | Desembrulhado. **Quem acusou foi a asserção de tokens** (`740` em vez de `800`): sem ela, o fallback silencioso teria passado por sucesso. É o argumento para números de dublê distintos por operação |
| F7 | 5 | **Alta** | **O prompt ENSINA o formato do pseudônimo com um exemplo literal, e o teste casou o exemplo.** O `# system` do `chat-title.v1` traz `email_9f3c1a77b2`; o dublê do TC-TIT-5 procurava `/email_[0-9a-f]+/` no template INTEIRO e ecoava o exemplo | Duas asserções passavam por vácuo: "o pseudônimo chegou ao prompt" media o exemplo, e a reversão não tinha o que reverter — o caso teria aprovado um vazamento | O dublê e a asserção passaram a ler só o papel `user`. **A falha apareceu como reversão que não reverteu**, e a causa era o teste. Classe: grep sobre conteúdo que inclui o que o próprio documento ensina — irmã da F14 da onda anterior (grep sobre código que inclui comentário) |
| F8 | 5 | Média | **Uma mutação inócua passou como "não detectada".** A M11 original (`arguments[0].perguntaCrua \|\| perguntaSegura`) lia um campo inexistente e caía de volta em `perguntaSegura`: não mudava comportamento nenhum | Mutação que não muda nada dá o **mesmo sinal** de teste cego, e eu quase registrei um gap que não existe | Refeita no CALL SITE (`perguntaSegura: pergunta`), e aí reprova com a mensagem exata do vazamento. **Lição:** antes de declarar que um caso não discrimina, conferir que a mutação MUDOU o comportamento |
| F9 | 6 | Média | **`readBoolEnv` nasceria invisível ao guard do registro de parâmetros.** `test-env-registry.js:37` (E2) só reconhecia `readPositiveIntEnv` | A env nova não seria cobrada pelo espelho: a linha do `ENVIRONMENT_PARAMS.md` poderia sumir sem nada acusar, e o operador voltaria a adivinhar o knob | E2 estendida com `readBoolEnv`. Provado pelos dois lados: com o helper na regex e sem a linha, o guard **acusa nominalmente** `AI_CHAT_TITLE_GENERATED (lida em srv/ai-service.js:154)`; com a linha, passa |
| F10 | 10 | Info | **A conferência do `.mtar` deu falso negativo em `o.title`.** O minificador do build renomeia o parâmetro de `_applyTurn` (`o` → `t`), e o grep por `o\.title` não casa | Eu quase registrei como "o guard não foi para o bundle" | Conferido pelo que NÃO muda com minificação: `if(t.title){this._oUi.setProperty("/chat/title",t.title)}` está no servido. Regra: conferência de artefato buildado ancora em STRING LITERAL (o caminho do modelo), nunca em nome de variável |
| F13 | 10 e 11 | **Alta** | **Deployei um `.mtar` de OUTRO DIA, e o deploy deu `EXIT 0`.** No shell, `npm run build` = `check-mbt && mbt build && check-dist`; no backend é só `cds build --production && check-build-resources` — **não gera o `.mtar`**. Assumi simetria. Timestamps: `.mtar` 21:54 de um dia anterior contra `gen/srv` 19:45–19:59 de hoje | O droplet subiu `started` servindo o código ANTIGO: `grep -c gerarTitulo srv/ai-service.js` → **0** e `srv/ai/prompts/` **sem** `chat-title.v1.md`. A cadeia de observação inteira teria medido a versão errada, e os elos 5 e 7 dariam "nada mudou" como se fosse aprovação | `mbt build` explícito (o **global**, que é o que funciona em caminho acentuado — `pitfalls §4.15`), conferência do CONTEÚDO do pacote (`gerarTitulo`/`copilot.title`/`chat-title.v1`/`readBoolEnv` = 4×True) e redeploy. Confirmado NO DROPLET: `gerarTitulo: 3`, `copilot.title: 1`, `readBoolEnv: 2`, os 5 prompts. **Lição: a ETAPA 10 conferiu `gen/srv`, que é intermediário — a conferência de conteúdo tem de ser sobre o ARTEFATO QUE SOBE, e o teste final é `cf ssh` no droplet, não o exit code do deploy** |
| F11 | 11 | **Alta** | **A sessão do Cloud Foundry expirou no meio da ETAPA 11** (`Authentication has expired`; `cf apps` confirma token revogado) | Sem deploy não há cadeia de observação, e dois dos sete elos só o DEV responde: o `CALLS` de `copilot.title` e o `durationMs` que prova o título fora do caminho crítico | `DT-VALIDATION-RUNTIME-PENDING-12` com os três campos obrigatórios (comando exato, output esperado concreto, bloqueador). O par fica em `docs/work/` com `Status: parcial`. **Login é ato do operador** |
| F12 | — | Info | **`TodoWrite` não está disponível nesta sessão**, e a FASE 2 do `/run-prompt` o exige | O rastreamento por ferramenta não aconteceu | Substituído por relato de 1-2 linhas por etapa, com o resultado-chave verbatim, como o §10.4 pede. Desvio declarado, não silencioso |
| F14 | 11 | Média | **Duas asserções da sonda mediram outra coisa na sessão real.** (i) O E4a aprovou o título da conversa nova, mas o operador tinha renomeado a conversa (A7) antes de a sonda rodar: o que passou foi o nome digitado. (ii) O E7 pelo proxy reprovou a conversa bifurcada com 8.075 ms, e o diagnóstico somente-leitura mostrou que o proxy agrupa só pela vista do planner, enquanto a latência acompanha os tokens de saída (304 na conversa medida, no máximo 203 no grupo) | Uma aprovação vazia e uma reprovação que não aponta defeito | A prova do título gerado passou a ser o E5a' somado ao A4 em tela; o E7 estrito foi adiado pelo operador com a receita corrigida (pelo menos cinco perguntas por lado, milissegundos por token de saída) em `DT-CTX-AI-TITULO-LATENCIA-AB-01` |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-VALIDATION-RUNTIME-PENDING-12 | 11 | O título gerado e a troca de ambiente não foram exercitados contra o DEV — a sessão do CF expirou. Traz o comando de login, os dois deploys e os 7 elos, com os dois que só o DEV responde nomeados (`CALLS` de `copilot.title`; `durationMs`) | Média | Ambiente indisponível, não escolha de escopo. Registrada nos dois registries no mesmo ato. **Fechada em 2026-09-10** (RESOLVIDA §36) |
| DT-GIT-PREREQ-COPILOT_OUTRO_AMBIENTE_E_TITULO | 0.1 | **NÃO ABERTA.** A onda 2 está integrada no shell (`7aa87c8`) e o que sobra em working tree (15 arquivos no backend, 8 no shell) são as rodadas de tela do MESMO dia, posteriores ao commit — trabalho em curso do operador, não pré-requisito ausente | — | Registrar uma DT aqui seria transformar o estado normal de uma sessão de trabalho em dívida |
| DT-CTX-AI-TITULO-LATENCIA-AB-01 | 11 | O elo 7 estrito — a mesma pergunta com a geração do título ligada e desligada — não foi feito; o proxy por vista reprovou a conversa medida por tamanho de resposta (8.075 ms, 304 tokens de saída) | Baixa | Adiada pelo operador em 2026-09-10 para o gate final; represada, não bloqueia o arquivamento |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> NÃO executar durante a entrega — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** MEIO-TERMO (toca a tx do turno e o contrato `ChatResult`; sem operação destrutiva).

### Resumo de mudanças (factual)

- Operação `copilot.title` (teto 40) e prompt `chat-title` v1; geração em paralelo ao turno, aguardada antes da tx2; consumo somado ao trace do turno; sem trace próprio
- `ChatResult.title` aditivo, preenchido só no 1º turno (e no replay dele)
- `AI_CHAT_TITLE_GENERATED` (default `true`) via `readBoolEnv`
- Shell: turno do usuário com `raw`; `onAskElsewhere` compõe `onNewConversation`; link na `stripScopeFrozen`; `_applyTurn` lê `title`

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Coluna | `AiConversations.title` da conversa nova | ≠ 1ª pergunta; ≤ 60; sem aspas | `SELECT TITLE FROM <schema>.MAV_CONTEXT_AICONVERSATIONS WHERE ID='<nova>'` |
| Linha rica | `AiConsumptionCounters` `operation='copilot.title'` | `calls` = nº de conversas novas do período | `SELECT CALLS FROM <schema>.MAV_CONTEXT_AICONSUMPTIONCOUNTERS WHERE OPERATION='copilot.title'` |
| Trace | `AiTraces` do 1º turno | `promptTokens` = chat + plano + título; **1** trace por turno | `SELECT COUNT(*), SUM(PROMPTTOKENS) FROM …AITRACES WHERE CONVERSATION_ID='<nova>'` |
| Request | `POST /ai/chat` pós-link | `scope` presente, `conversation` ausente | aba Rede |
| Knob | `AI_CHAT_TITLE_GENERATED=false` | título = 1ª pergunta truncada; 0 chamadas `title` | `cf set-env mav-ctx-srv AI_CHAT_TITLE_GENERATED false` + `cf restart` (ato do operador) → conversa nova → SELECT acima |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| 1º turno mais lento em ~1 geração | `await pTitulo` antes de `orchestrate(chat)` (Diretiva 8) |
| Título com pseudônimo (`USR_…`) na lista | `reverterPseudonimos` não aplicado, ou direção do `Map` invertida |
| Título vazio ou `…` | fallback não aplicado (`\|\| tituloDe(pergunta)`) |
| 2º turno apaga o título do cabeçalho | `_applyTurn` sem o `if (o.title)` |
| `calls` de `copilot.title` cresce em turnos seguintes | `pTitulo` sem `!estado.conversa` |
| Turno falha com erro de filtro no título | `gerarTitulo` relançando |

### Cobertura runtime conhecida

- **Suíte default:** `TC-TIT-1..6` (backend), `TC-OUT-1..5`/`TC-TIT-7` (shell), `test-ai-chat-surface` (ordem e contagem das chamadas por turno)
- **Smoke manual obrigatório:** os elos 1, 2, 3 e 6 (navegador) — o link, o rascunho, o request pós-troca e o título no cabeçalho e na lista
