# PLAN — Instrumentos que discriminam e medição que não mente: sete dívidas pagas antes de retomar o motor agnóstico

**TL;DR:** Antes de voltar aos PROMPTs do `PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER`, pagar as dívidas que fazem cada medição futura herdar dúvida: quatro provas que hoje não discriminam (uma correção sem mutação que a defenda, duas correções da IA sem caso, uma guarda de paginação cega para dois apps, e o resíduo do ponto cego da bancada do shell) e duas fontes de dado envenenado no DEV (evento sem instante caindo em 1970, e o vigia de silêncio alarmando uma varredura que o próprio produto espaçou por crédito esgotado). Ao fim, sete dívidas saem dos registries com prova por mutação, e nenhum evento novo pode entrar sem instante.
**Status:** Planejado
**Dependências:** Nenhum PLAN aberto. Fecha `DT-CTX-INSTANTE-AUSENTE-NA-PORTA-01`, `DT-CTX-SCAN-CADENCIA-OBSERVADA-01`, `DT-CTX-ERRO-NAO-TIPADO-INDISCRIMINAVEL-01`, `DT-CTX-IA-TRES-CORRECOES-SEM-DISCRIMINADOR-01` (as partes A39 e A135), `DT-CTX-PAGING-GUARD-RECEPTOR-01` e `DT-CTX-BANCADA-RETORNO-DESCARTADO-01`. Toca `ADR-0011` §4 (degradação por crédito) sem alterá-la.
**Escopo:** Service | Worker | Testes (backend) | Ferramentas de guarda e bancada (shell) | Docs
**Arquivos afetados:**
- `srv/connectors/normalize.js` — os três produtores deixam de carimbar a época e passam a recusar com erro tipado
- `srv/lib/errors.js`, `_i18n/messages.properties`, `_i18n/messages_en.properties`, `_i18n/messages_pt.properties` — erro `ingest_event_time_missing` (422)
- `srv/connectors/push.js`, `test/lib/test-push-port.js` — a porta push recusa `time` ausente ou ilegível de forma **síncrona** (422), com o mesmo código (decisão do operador, 2026-09-21)
- `test/fixtures/auditlog-payloads-referencia.json` — os 16 recortes com registro cru e sem `time` ganham o campo
- `test/lib/test-normalize.js` — os casos que hoje afirmam a época passam a afirmar a recusa
- `srv/connectors/watchdog.js` — a janela de silêncio usa a cadência efetiva (configurada × fator de degradação)
- `test/lib/test-watchdog.js` — dois casos: fator 4 não alarma; fator 1 é o de sempre
- `srv/service.js` — uma linha de log com marcador estável nos dois `catch` que relançam defeito
- `test/integration/test-admin-surface.js` — `TC-AJ-SVC-9` passa a observar o logger
- `test/integration/test-ai-surface.js` — caso novo: colisão de UNIQUE forçada (A39)
- `test/integration/test-ai-chat-surface.js` — caso novo: plano inválido (A135); é a suíte que exercita `chat` e cujo dublê já distingue o planner da resposta
- `mav-context-engine-shell/tools/check-paging-callsites.js` — `RE_VERBO` com os receptores reais e um fixture por receptor no autoteste
- `mav-context-engine-shell/tools/test-scope-filter.js` — piso de casos e um caso com nulo no eixo
- `mav-context-engine-shell/docs/new-app-guide.md` — a regra "todo `clicar*` coleta o retorno" na linha da bancada
- `docs/api/02_Ingestao_e_Fontes.md` (recusa por instante ausente; o vigia de silêncio está descrito aqui), `docs/api/06_Credito_e_Consumo.md` (a degradação passa a valer também para a janela de silêncio), `docs/runtime/ENVIRONMENT_PARAMS.md` (`CREDIT_DEGRADE_FACTOR`)
- `docs/debt/*`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` — dança dos registries no fecho

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Escopo enxuto, decidido pelo operador em 2026-09-21.** Ficam fora deste PLAN as dívidas do `ctx-rules` e do `ctx-matrices` (`CARGA-CONCORRENTE`, `CAPS-SEM-RETENTATIVA`, `COERENCIA-COLUNA-ORDEM-FILTRO`, `FONTE-DESLIGADA` (b), `FORMATADORES-SEM-DONO`, `ENABLED-VS-VISIBLE`), que a E3b e a E3c absorvem nas funções que já reescrevem; e fica fora `DT-CTX-PACK-FOLHA-SEM-NEGATIVO-01`, cujo gatilho é dado novo aparecer no DEV, não esforço | Nenhuma ETAPA toca `apps/ctx-rules` nem `apps/ctx-matrices`; nenhuma inventa payload de catálogo |
| P2 | **O Audit Log do BTP emite `time` em todo registro — medido.** Em 2026-09-21, o tenant do DEV tem **3790** eventos e **zero** com `occurredAt` na época ou anterior a 2026 (`GET /main/Events?$count=true&$filter=occurredAt lt 1971-01-01T00:00:00Z` → 0). Os 16 fixtures com registro cru e sem `time` são recortes do catálogo, não retrato do produtor (o 17º caso sem `time`, `audit-source-silent`, não tem registro cru — traz `normalized` pronto e nunca passa pela normalização) | A recusa na porta é segura: evento sem instante é recusado com erro tipado; os 16 recortes ganham o campo (é completar um recorte, não inventar valor de negócio: o teste afirma a presença do instante, nunca o seu valor) |
| P3 | **A cadência degradada é comportamento de produto, não defeito** (ADR-0011 §4, `CREDIT_DEGRADE_FACTOR` default 4): tenant com crédito `EXHAUSTED` tem a próxima varredura espaçada pelo fator, e coleta e notificação seguem. Medido no DEV em 2026-09-21: `getCreditStatement` → `balance = -388`, `monthlyCap = 0`, `monthDebit = 309`; os SCANs de `Central_Audit_Log_Service` (cadência 120 min) são agendados **480 min** depois de criados enquanto o status vale, e 120 min quando o cache do status vence; o worker registra `[credit] … status=EXHAUSTED … cadência degradada (fator 4); coleta e notificação SEGUEM` | **Decisão do operador (2026-09-21): o vigia de silêncio passa a usar a cadência efetiva.** A janela de silêncio é `scanEveryMinutes × fator` quando há fator em vigor. Sem achado sintético novo, sem alerta próprio de degradação: a degradação continua visível no log e no extrato de crédito |
| P4 | **A79 fica aberta; A39 e A135 são provadas.** Decisão do operador (2026-09-21): provar A79 exigiria um gancho no serviço de banco apagando a origem entre a leitura e a releitura, frágil e sem precedente no repositório | A dívida `DT-CTX-IA-TRES-CORRECOES-SEM-DISCRIMINADOR-01` fecha **parcial**, reescrita ao resíduo A79 com o gancho descrito; A39 e A135 saem com mutação derrubando o caso |
| P5 | **A guarda de paginação enumera os receptores reais** (decisão do operador, 2026-09-21), com um fixture por receptor no autoteste que já existe. `write.read(` do `ctx-sources` **não** entra: é leitura sem paginador, que é o outro lado do mesmo buraco e pertence a `DT-CTX-PORTA-CONTRATO-DIVERGENTE-01` — cobrir aqui um verbo que não pagina faria a guarda afirmar o falso | `RE_VERBO` ganha `Backend.list(` e `backend.readAll(`; o critério de aceite da dívida passa de "quatro fixtures" a "um fixture por receptor que pagina", com a razão escrita |
| P6 | **O erro não tipado é observado pelo logger, não pela resposta.** Medido na onda 3.2 (2026-09-12): `req.reject(e)` e `throw e` produzem a mesma resposta HTTP para um `TypeError`. O que distingue os dois é o caminho que sobe como defeito, e é o log que o vê | Os dois `catch` ganham **uma** linha `LOG.error` com marcador estável antes do `throw e`; `TC-AJ-SVC-9` captura o logger `main-service` e afirma o marcador. Mutação `req.reject(e)` deixa de escrever o marcador e derruba o caso |
| P7 | Nenhuma operação git é etapa; build e deploy do shell são do operador (`docs/new-app-guide.md` §10.4); deploy do backend é do executor, pelo protocolo | O PROMPT termina com `DT-VALIDATION-RUNTIME-PENDING` só para o que exigir tela; o vigia e a recusa são observáveis por sessão autenticada (`/sessao-dev`) |

### 0.1 Correção de premissa herdada

- **`DT-CTX-BANCADA-RETORNO-DESCARTADO-01` diz que 9 dos 78 `await clicarChat(` descartam o retorno** — **não se verifica mais**: `grep -c "^[[:space:]]*await clicarChat(" mav-context-engine-shell/tools/test-verbos-runtime.js` → **0** (79 chamadas hoje, todas coletando). O redesenho do copiloto (`79b7916`) pagou a parte principal sem fechar a dívida. Sobra o resíduo: o piso de casos em `tools/test-scope-filter.js` (o `test-verbos-runtime` já compara com `PISO_CASOS = 200`), um caso com nulo **no eixo** (os quatro `null`/`undefined` de hoje em `test-scope-filter.js:85,128,159,161` passam nulo em linha ou em seleção, nunca como o eixo de `filtrarFontes`), e a regra na norma.
- **`DT-CTX-INSTANTE-AUSENTE-NA-PORTA-01` diz 16 de 55 fixtures sem `time`** — hoje são **17 de 56** sem `time`, dos quais **16** com registro cru; o outro é o sintético do vigia (`audit-source-silent`), sem `raw`, que não passa pela normalização. A fusão de 2026-09-21 acrescentou um recorte.
- **`DT-CTX-SCAN-CADENCIA-OBSERVADA-01` diz "não diagnosticada"** — diagnosticada em 2026-09-21 (P3). O intervalo de 16 h 20 min medido em 19/09 não foi mais reproduzido: os seis SCANs mais recentes mostram 480 min ou 120 min, nunca outro valor.

---

## 1. Contexto

### 1.1 Estado atual

- **Instante ausente.** `srv/connectors/normalize.js:639` (`raw.time`), `:755` (`ce.time`) e `:961` (`raw.created_at`) carimbam `new Date(0).toISOString()` quando o registro não traz instante. `test/lib/test-normalize.js:199-208` **afirma** esse comportamento (11 casos na suíte). Nenhum consumidor declara o efeito: o vigia (`srv/connectors/watchdog.js`) dá a fonte por muda, a agregação junta tudo na janela da época, o arquivamento manda o evento para uma janela que ninguém busca.
- **Cadência.** `srv/connectors/scan.js:282-286` lê `degradeFactorFor(tenant)` (`srv/lib/credit.js:358`, cache alimentado pela política `credit-watch`) e agenda a próxima varredura em `now + scanEveryMinutes × fator` (`:326`). `srv/connectors/watchdog.js:116` (`windowFor`) calcula a janela de silêncio com `source.scanEveryMinutes` e nada mais; `sweep` (`:187`) tem `ctx.tenant` em mãos (`:271`, `:277`). As duas políticas rodam no mesmo processo, o worker (`srv/connectors/index.js:60-65`).
- **Erro não tipado.** `srv/service.js:3335-3342` (`listSourceCandidates`) e `:3385-3393` (`checkSourceDestination`): só erro com `code` **e** `status` vira `req.reject`; o resto é relançado, sem log próprio. `LOG = cds.log('main-service')` (`:228`). `TC-AJ-SVC-9` (`test/integration/test-admin-surface.js:400`) documenta o limite: a mutação `req.reject(e)` não o derruba.
- **Correções da IA.** A39: `srv/ai-service.js:975-990` insere o trace em tx curta própria; o `catch` só engole `isUniqueViolation(e)` (`srv/lib/errors.js:297`: `errcode` 1555/2067 no sqlite, `code` 301 no HANA) e relê o vencedor numa **nova** tx, devolvendo `cached: true`. `TC-AJ-IAC-1` (`test/integration/test-ai-surface.js:178`) executa dois cliques em `Promise.all`, mas o sqlite serializa e o segundo vira cache hit: o `catch` nunca é alcançado. A135: `srv/ai-service.js:1137` decide `FALLBACK`, `:1195` põe `analysisFallback` no contexto, `:1282` lê o plano por `executedPlan(preparo.context)`; nenhum caso força o plano inválido. O dublê de transporte da suíte (`test/integration/test-ai-surface.js:38-55`, `respostaCompletion` é uma função trocável por caso) responde a toda chamada de `/completion` sem distinguir o passo do planner do passo da resposta.
- **Guarda de paginação.** `mav-context-engine-shell/tools/check-paging-callsites.js:78`: `const RE_VERBO = /\bApi\.(listAi|list)\s*\(|(\.callFunction)\s*\(/g;`. Ficam fora as 7 `Backend.list(` do `ctx-matrices` (`MatrixObjectPage.controller.js`, `MatrixList.controller.js`) e a `backend.readAll(` do `ctx-rules` (`RulesList.controller.js`) — os dois receptores **paginam** (`Backend.list` segue `@odata.nextLink`; `readAll` usa `odata-paging`). O `selfTest()` (`:471`, chamado em `:614`) tem `casos` na forma `[nome, mutar, espera, proibido]` sobre uma porta de mentira (`PORTA`).
- **Bancada do shell.** `tools/test-scope-filter.js:39` conta só `falhas`; `:196` imprime `OK — nenhum caso falhou.` sem comparar com piso. `apps/ctx-copilot/webapp/service/scope-filter.js:83-85` (`texto()`) é a defesa central contra `null`/`undefined`, e nenhum caso passa nulo **como eixo**.

### 1.2 Problema

Quatro instrumentos dizem "verde" sem distinguir o antes do depois, e duas fontes de dado do DEV mentem para quem mede. Cada validação de runtime das próximas entregas (E3b, E3c, E4, E5) lê esse tenant e roda essas suítes. Uma correção que ninguém consegue derrubar por mutação pode ser desfeita por acidente sem sinal; um evento em 1970 entra em qualquer janela que se meça; e um alarme de silêncio disparado por uma varredura que o produto espaçou de propósito faz o cliente (e o operador que testa) desconfiar do vigia. Agora, porque o operador vai retomar o motor agnóstico logo depois, e cada dia de espera acumula medição contaminada.

### 1.3 Objetivo (verificável)

- Registro sem instante → recusa tipada `ingest_event_time_missing` (422) nomeando o conector, em dois lugares: na porta push, **síncrona** (`validateCloudEvent`, `srv/connectors/push.js:129` — o broker vê o 422 e nenhum job nasce); e na normalização (`srv/connectors/normalize.js`), que é a linha que o pull atravessa (`srv/connectors/scan.js:213`) e a segunda linha do push (`srv/connectors/ingest.js:86`): o job falha com o código no `lastError` e nenhuma linha entra em `Events`; `grep -c "new Date(0).toISOString()" srv/connectors/normalize.js` → **0**; `GET /main/Events?$count=true&$filter=occurredAt lt 1971-01-01T00:00:00Z` no DEV continua **0** depois do deploy.
- Com o tenant em `EXHAUSTED` (fator 4) e a fonte varrendo a cada 480 min, o vigia **não** cria achado sintético de silêncio; com fator 1, cria nas mesmas condições de hoje.
- Sete mutações nomeadas derrubam sete casos nomeados, cada uma revertida por texto; nenhuma delas é vazia (§5.1).
- `node tools/check-paging-callsites.js` acusa `$top` entregue a `Backend.list(` e a `backend.readAll(`, nomeando `arquivo:linha`.
- Os registries saem sem as seis dívidas fechadas e com `DT-CTX-IA-TRES-CORRECOES-SEM-DISCRIMINADOR-01` reescrita ao resíduo A79.

---

## 2. Modelo de dados

**Sem schema change.** A recusa por instante ausente é código de normalização; a cadência efetiva é cálculo em memória; nenhuma coluna nasce.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Events` (`occurredAt`) | **Existente** | `db/schema.cds` — `grep -n "^entity Events" db/schema.cds` |
| `Sources` (`scanEveryMinutes`) | **Existente** | `db/schema.cds` — `grep -n "^entity Sources" db/schema.cds` |
| `Jobs` (`scheduledAt`) | **Existente** | `db/schema.cds:532` |
| `AiTraces` (`plan`, UNIQUE de `cacheKey`) | **Existente** | `db/schema.cds` — `grep -n "^entity AiTraces" db/schema.cds` |
| `ingestEventTimeMissing(connectorType)` | **NOVA (criada neste PLAN)** | `srv/lib/errors.js`, ao lado de `ingestUnknownConnector` (`:567`) |
| `ingest_event_time_missing` | **NOVA (criada neste PLAN)** | `_i18n/messages.properties` e `_i18n/messages_en.properties`, ao lado de `ingest_unknown_connector` (`:49`) |
| parâmetro `fator` de `windowFor` + dep `degradeFactorFor` | **NOVA (criada neste PLAN)** | `srv/connectors/watchdog.js` (`windowFor` em `:116`, chamada em `:208`); a sede do fator continua em `srv/lib/credit.js:358` |

---

## 3. Arquitetura — decisões

### 3.1 Decisão central — provar pelo instrumento que já existe, sem costura nova no produto

O que este PLAN entrega é discriminação: cada correção passa a ter um caso que cai quando ela é desfeita. A escolha que muda tudo é **onde** essa observação acontece.

| Critério | **A — pelo instrumento existente (logger, serviço de banco do CAP, dublê de transporte)** | B — costuras de teste no produto (`deps`, ganchos `hooks.beforeTx2`) |
|---|---|---|
| Código de produto tocado | Uma linha de log em dois `catch`; nada na IA | Objetos de injeção em `ai-service.js` e `service.js` |
| Risco de regressão | Nulo: o log é aditivo, o resto é teste | Costura nova em módulo de maior risco |
| Alcance | A39, A135, A145 e o vigia — tudo o que o operador pediu | Alcançaria também A79 |
| Fragilidade | O gancho de banco do A39 depende do fluxo lookup → INSERT → releitura, documentado no próprio código | Depende de manter a costura viva |

**Opção B rejeitada:** cria superfície no produto só para o teste, num módulo que a revisão de risco classificou como o mais sensível; A79, o único item que exigiria isso, fica registrado como resíduo (P4).
**Opção A escolhida:** cada prova observa o que já existe — o logger nomeado do serviço, os handlers `before`/`on` do serviço de banco do CAP, e o dublê de transporte que a suíte de IA já usa. Invariante que a protege: **toda mutação declarada derruba o caso nomeado, e a reversão é conferida por texto**, no molde de `check-prompt-validacoes`.

### 3.2 Recusa na porta, não instante sintético

Para o evento sem instante, três saídas eram possíveis: carimbar o relógio de agora, marcar "instante desconhecido", ou recusar. A primeira já está proibida no arquivo (`normalize.js`): o mesmo evento reentregue mudaria de `payloadHash` e a dedupe pela UNIQUE morreria. A segunda exige coluna nova e leitor em cada consumidor — só faria sentido se o produtor omitisse o instante, e a medição (P2) diz que não omite. **Recusar** é a única que não inventa dado e não muda schema: o registro sem instante volta ao remetente com 422 tipado, no molde de `ingestUnknownConnector`, e o log da ingestão nomeia o conector. Fail-closed, como o resto da porta. Na porta push a recusa é **síncrona** (decisão do operador, 2026-09-21): `validateCloudEvent` exige `time` legível e responde 422 na hora — enfileirar para o executor falhar depois seria um 202 mentindo ao broker. A normalização mantém a mesma recusa, porque o pull não passa pela porta push e porque o executor é a segunda linha de qualquer porta.

### 3.3 Cadência efetiva no vigia, com a mesma sede da degradação

A janela de silêncio passa a ser `scanEveryMinutes × degradeFactorFor(ctx.tenant, now)`. A sede do fator continua sendo `srv/lib/credit.js` — o vigia **lê**, não recalcula. Alternativa rejeitada: o vigia ler o `scheduledAt` do próximo SCAN e derivar a cadência real; mais fiel, mas cria uma segunda definição de "cadência" e uma leitura a mais por fonte por ciclo, para o mesmo resultado no caso que importa. Risco declarado (R2): o cache do fator é preenchido por `credit-watch`; se o vigia rodar antes dela no primeiro tick depois de um boot, usa fator 1 por um ciclo — que é o comportamento de hoje, não uma regressão.

### 3.4 Costura de extensão — a lista de receptores da guarda

`RE_VERBO` enumerado é uma lista que cresce por entrega: um receptor novo exige uma entrada nova. Custo único × recorrente (PLAN_GUIDE §3.5.1): a alternativa de generalizar por nome de método pagaria menos por receptor novo, mas ao preço de acusar objetos que não são porta de dados e de calibrar exceções a cada falso positivo. A enumeração foi a escolha do operador (P5), e o que a protege é o **check executável**: cada receptor tem um fixture no `selfTest()`, e a linha de sumário passa a dizer quantos receptores a varredura enxerga — uma porta nova sem entrada aparece como "porta lida, zero chamadas", não como cobertura.

### 3.5 Tabela de corrida

Não se aplica: nenhum caminho novo alcança linhas de caminho existente. O vigia continua sendo o único escritor do achado sintético; a recusa na porta acontece antes de qualquer gravação.

### 3.6 Diagrama (ASCII)

```
ingestão            normalize ──► sem instante? ──► 422 ingest_event_time_missing (novo)
                                  └── com instante ──► occurredAt real (como hoje)

worker (por tenant) credit-watch ──► cache {status, factor} ──┬──► scan.scheduleNext: now + cad × factor  (hoje)
                                                              └──► watchdog.windowFor: cad × factor      (novo)

service.js          catch(e) ──► code+status? ──► req.reject (hoje)
                                └── senão ──► LOG.error(marcador) ──► throw e   (marcador novo; o teste o escuta)

ai-service          A39: INSERT trace ──► before-INSERT (teste) lança UNIQUE ──► catch ──► on-READ (teste) devolve vencedor ──► cached:true
                    A135: transporte (teste) responde plano inválido ao planner ──► FALLBACK ──► executedPlan carrega analysisFallback
```

---

## 4. Implementação

### 4.1 `srv/connectors/normalize.js` — recusa por instante ausente

```js
// ANTES (normalize.js:639; o mesmo molde em :755 com `ce.time` e em :961 com `raw.created_at`)
occurredAt: raw?.time ? new Date(raw.time).toISOString() : new Date(0).toISOString(),
// DEPOIS — a época sai; sem instante, a normalização recusa antes de montar o evento
occurredAt: instanteOu422(raw?.time, 'AUDITLOG'),
```

Função nova, no topo do módulo, ao lado dos imports de `../lib/errors`:

```js
/**
 * Instante obrigatório. Sem ele o evento caía em 1970 e nenhum consumidor
 * declarava o efeito: o vigia dava a fonte por muda, a agregação juntava tudo
 * na janela da época e o arquivo o mandava para onde ninguém busca. Carimbar
 * o relógio de agora está proibido (o mesmo evento reentregue mudaria de
 * payloadHash e a dedupe morreria); medido no DEV em 2026-09-21, o produtor
 * SEMPRE manda o instante — recusar não descarta dado real.
 */
function instanteOu422(valor, connectorType) {
  if (!valor) throw asError(ingestEventTimeMissing(connectorType));
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) throw asError(ingestEventTimeMissing(connectorType));
  return d.toISOString();
}
```

Os três produtores passam a chamá-la com o seu tipo de conector: `:639` lê `raw.time` (Audit Log), `:755` lê `ce.time` (o CloudEvent da porta push) e `:961` está em `mapCfEvent` (`CF_EVENTS`, `raw.created_at`). Instante ilegível (`new Date('x')`) recebe o mesmo tratamento: hoje ele também vira época por `Invalid Date`, silenciosamente.

### 4.1b `srv/connectors/push.js` — a mesma recusa, síncrona, na porta push

```js
// ANTES (push.js:129) — `time` é opcional na spec e a porta não o olha
function validateCloudEvent(ce, contrato) {
  …
  if (!contrato.sourcePattern.test(String(ce.source))) { … }
  return null;
}
// DEPOIS — sem instante legível, o 422 é dado AQUI, antes de enfileirar
function validateCloudEvent(ce, contrato, connectorType) {
  …
  if (!contrato.sourcePattern.test(String(ce.source))) { … }
  // `time` é opcional no CloudEvents, mas obrigatório aqui: sem instante o evento
  // não tem onde existir no tempo (normalize.js). Recusar síncrono é o que faz o
  // broker VER a recusa — enfileirar para o executor falhar depois seria um 202
  // mentindo (decisão do operador, 2026-09-21). Mesmo código da normalização.
  if (!ce.time || Number.isNaN(new Date(ce.time).getTime())) return ingestEventTimeMissing(connectorType);
  return null;
}
```

A chamada (`:236`) passa a `validateCloudEvent(ce, contrato, String(source.connectorType))`; `ingestEventTimeMissing` entra no import de `../lib/errors` (`:36-38`). O envelope de `buildError` (`code`, `status`, `message`) é o que `reject(res, 422, erro)` já escreve.

### 4.2 `srv/lib/errors.js` e `_i18n/messages*.properties`

```js
// DEPOIS — ao lado de ingestUnknownConnector (errors.js:567)
/** 422 — registro sem instante; o evento não tem onde existir no tempo. Fail-closed, como o resto da porta. */
function ingestEventTimeMissing(connectorType) {
  return buildError('ingest_event_time_missing', 422, { connectorType });
}
```

Catálogo (`errors.js:101`, `_i18n/messages.properties:49`, `_i18n/messages_en.properties:49`): `ingest_event_time_missing=Record for connectorType '{connectorType}' has no timestamp — ingestion refused (an event without an instant has no window to live in).` Exportar no `module.exports` do arquivo. O texto entra nos **três** bundles de `_i18n/` (`messages.properties`, `messages_en.properties`, `messages_pt.properties`) no mesmo ato.

### 4.3 `srv/connectors/watchdog.js` — cadência efetiva

O arquivo já separa **duas** janelas: a grade de identidade (`slotStartMs`, que dá o `nativeEventId` determinístico) e a janela deslizante de medição. O fator entra **só na segunda** — identidade não pode depender de um insumo que muda sozinho, ou o `credit-watch` publicando 1→4 entre dois ticks moveria o slot e o mesmo silêncio contínuo alarmaria duas vezes, quebrando o invariante M4.

```js
// ANTES (watchdog.js:116-121)
function windowFor(source, nowMs, params) {
  const { cycles, minWindowMinutes } = params;
  const cadence = Number(source?.scanEveryMinutes ?? 60);
  const winMs = Math.max(cycles * cadence, minWindowMinutes) * 60_000;
  const slotStartMs = Math.floor(nowMs / winMs) * winMs;
// DEPOIS — a MEDIÇÃO usa a cadência que o scheduleNext praticou; a GRADE não
function windowFor(source, nowMs, params, fator = 1) {
  const { cycles, minWindowMinutes } = params;
  const cadence = Number(source?.scanEveryMinutes ?? 60);
  const efetivo = Math.max(1, Number(fator) || 1);
  const gradeMs = Math.max(cycles * cadence, minWindowMinutes) * 60_000;   // identidade
  const slotStartMs = Math.floor(nowMs / gradeMs) * gradeMs;
  const winMs = Math.max(cycles * cadence * efetivo, minWindowMinutes) * 60_000;   // medição
```

O fator vale **só para fonte de pull** (a que tem `destinationName`): fonte push não varre — quem entrega é o broker —, e alargar a janela dela só atrasaria a detecção de um webhook quebrado.

Em `sweep` (`:187`), antes do laço das fontes: `const degradeFactorFor = overrides.degradeFactorFor ?? ((tenant, nowMs) => require('../lib/credit').degradeFactorFor(tenant, nowMs)); const fator = Math.max(1, Number(degradeFactorFor(ctx.tenant, now)) || 1);` — a costura do módulo é `overrides` (a mesma de `classify`, `:191`); o default é lazy pelo mesmo motivo de `scan.js:68`. A chamada em `:208` passa a `windowFor(source, now, params, fator)`. Quando `fator > 1`, o vigia registra **uma** linha por tick (`[watchdog] tenant=… fator=N — janela de silêncio usa a cadência efetiva (scanEveryMinutes × N)`) — a linha de síntese (`:277`) só sai quando há sintético, e sob fator alto é justamente quando não há — e acrescenta `cadence=` (a efetiva) à linha de síntese, para o operador ler por que a janela cresceu.

### 4.4 `srv/service.js` — marcador de defeito relançado

```js
// ANTES (service.js:3341-3342; idêntico em :3391-3392)
if (e && e.code && e.status) return req.reject({ code: e.code, status: e.status, message: e.message });
throw e;
// DEPOIS — o caminho que sobe como defeito deixa rastro próprio; é ele que o teste escuta
if (e && e.code && e.status) return req.reject({ code: e.code, status: e.status, message: e.message });
LOG.error('listSourceCandidates: defeito não tratado, relançado', { message: e?.message, name: e?.name });
throw e;
```

O texto do marcador nomeia a ação em cada `catch`. Nada mais muda: a resposta HTTP continua a mesma, e é por isso que o teste não a usa.

### 4.5 Testes de backend — os dois casos da IA sem costura no produto

- **A39 (`TC-INS-7`)** — o caso registra dois handlers no serviço de banco do CAP e os remove no `finally`: `cds.db.before('INSERT', <entidade de AiTraces>)`, que na primeira inserção marca `colidiu = true` e lança `Object.assign(new Error('UNIQUE'), { errcode: 2067 })` — a forma que `isUniqueViolation` reconhece no sqlite; e `cds.db.on('READ', <entidade>)`, que **só depois** de `colidiu` devolve uma linha-vencedora com a mesma chave (e um `output` distinguível) em vez de consultar o banco. O caso chama `explainFinding` uma vez e afirma `cached: true` com o `output` do vencedor. A ordem importa e está no próprio código (`ai-service.js:975-990`): a consulta de cache vem **antes** do INSERT, por isso o `on('READ')` fica inerte até a colisão — sem esse portão, o caso viraria cache hit e não provaria nada.
- **A135 (`TC-INS-8`)** — em `test/integration/test-ai-chat-surface.js`, cujo dublê já distingue a chamada do planner da chamada da resposta pelo teto de saída da política (`tipoDe`, `:123-135`) e expõe `respostaPlan` (`:75`): o caso arma `respostaPlan` com texto que não é JSON (nas duas chamadas — o planner tem uma retentativa, `ai-service.js:1137`), chama `chat` e afirma `analysisFallback === true` no `ChatResult.plan` **e** na linha de `AiTraces` gravada.
- **A145 (`TC-AJ-SVC-9`, estendido)** — antes da chamada, substitui `cds.log('main-service').error` por um coletor (restaurado no `finally`); afirma que o marcador `defeito não tratado, relançado` foi coletado no caminho do `TypeError` e **não** foi no caminho do erro tipado.

### 4.6 `mav-context-engine-shell/tools/check-paging-callsites.js` — receptores reais

```js
// ANTES (:78)
const RE_VERBO = /\bApi\.(listAi|list)\s*\(|(\.callFunction)\s*\(/g;
// DEPOIS — os receptores que PAGINAM, cada um com nome próprio; write.read fica fora (não pagina; DT irmã)
const RE_VERBO = /\bApi\.(listAi|list)\s*\(|\bBackend\.list\s*\(|\bbackend\.readAll\s*\(|(\.callFunction)\s*\(/g;
```

`selfTest()` (`:471`) ganha dois fixtures no `casos`, no molde dos existentes: um controller de mentira com `Backend.list("Rules?$top=50")` e outro com `backend.readAll("Rules?$top=50")`, ambos com `espera` nomeando `arquivo:linha` — e a linha de sumário (`:618-619`) passa a dizer quantos receptores a varredura enxerga, para que "0 problema(s)" não seja lido como cobertura.

### 4.7 `mav-context-engine-shell/tools/test-scope-filter.js` e a norma

Piso no molde do `test-verbos-runtime`: contador de casos executados, `PISO_CASOS` com o número de hoje, e o fecho falha se `casos < PISO_CASOS` — um caso que suma passa a derrubar o runner. Caso novo `TC-INS-10`: `Scope.filtrarFontes(linhas, null)` e `Scope.filtrarFontes(linhas, undefined)` devolvem a lista inteira, e `texto()` é o que os torna iguais a `""`. Na `docs/new-app-guide.md` §9, a linha do `test-verbos-runtime` (`:177`) ganha a frase: **todo `clicar*` coleta o retorno — é ele que denuncia handler renomeado**.

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Request | Esperado |
|---|---|---|---|---|
| TC-INS-1 | Recusa por instante ausente, nos três produtores | payload sem `time` / `ce.time` / `created_at` | `normalize(<conector>, payload)` | lança `ingest_event_time_missing` (422) com o `connectorType`; `test-normalize.js:199-208` reescrito para afirmar a recusa, não a época |
| TC-INS-2 | Instante ilegível é recusado como ausente | `time: "ontem"` | idem | mesma recusa (hoje vira época por `Invalid Date`) |
| TC-INS-3 | Retrocompatibilidade: instante presente segue igual | os 56 fixtures, todos com `time` | `test-pack-areas`, `test-rule-vocabulario` | verdes, com `occurredAt` real; nenhum fixture sem `time` (asserção nova na suíte de packs) |
| TC-INS-4 | Vigia com fator 4 não alarma | `degradeFactorFor` dublado → 4; fonte de 120 min; último evento real há 6 h | `sweep(db, ctx)` | nenhum achado sintético (janela efetiva = 480 × cycles) |
| TC-INS-5 | Vigia com fator 1 é o de sempre | mesmo setup, fator 1 | `sweep` | achado sintético como hoje (regressão dos 15 casos de `test-watchdog.js`) |
| TC-INS-6 | A145: marcador no logger | `destinos.modo = 'defeito'` (harness existente) | `listSourceCandidates` | coletor recebe o marcador; no caminho tipado, não recebe |
| TC-INS-7 | A39: colisão de UNIQUE forçada | ganchos `before INSERT` / `on READ` (§4.5) | `explainFinding` | `cached: true`, `output` do vencedor |
| TC-INS-8 | A135: plano inválido | transporte responde não-JSON ao planner | `chat` | `plan.analysisFallback === true` no resultado e no trace |
| TC-INS-9 | Guarda acusa os receptores reais | `$top` em `Backend.list(` e em `backend.readAll(` (fixtures do `selfTest`) | `node tools/check-paging-callsites.js` | `FALHA` nomeando `arquivo:linha`; `ML27a` passa a sair 1, `ML27b` continua 1 |
| TC-INS-10 | Nulo no eixo do filtro de escopo | `filtrarFontes(linhas, null)` e `(linhas, undefined)` | `node tools/test-scope-filter.js` | lista inteira nos dois; runner falha se `casos < PISO_CASOS` |
| TC-INS-11 | Porta push recusa `time` ausente/ilegível de forma síncrona | fonte push semeada (harness de `test-push-port.js`) | `POST /ingest/em/sub/<ID>` com CloudEvent sem `time` e com `time: "ontem"`; depois o `CE_VALIDO` | 422 com `error.code = ingest_event_time_missing` nos dois, **nenhum** job; o válido continua 202 (os dois sentidos) |
| TC-INS-12 | A identidade do alarme não se move com o fator | fonte muda, cadência 120 min | dois `sweep`, fator 1 e depois 4, com 10 min entre eles | **1** sintético no total e o mesmo `nativeEventId` — o fator entra na medição, nunca na grade (invariante M4) |
| TC-INS-13 | Fonte push não é alargada pelo fator | fonte **sem** `destinationName`, último evento há 7 h | `sweep` com fator 4 | alarma na janela de sempre (360 min): a degradação espaça varredura, e push não varre |

**Mutações (cada uma revertida por texto, conferida por `grep`, e nomeando o caso que derruba):** M-INS-1 devolve `new Date(0)` a um produtor → TC-INS-1; M-INS-2 remove `Math.max(1, …)` do fator em `windowFor` → TC-INS-4; M-INS-3 troca o `throw e` por `req.reject(e)` num dos `catch` → TC-INS-6; M-INS-4 remove o `catch` da UNIQUE → TC-INS-7; M-INS-5 troca `executedPlan(preparo.context)` por `preparo.context.analysis` → TC-INS-8; M-INS-6 devolve o `RE_VERBO` antigo → TC-INS-9; M-INS-7 remove a comparação com o piso **e** comenta um caso, com veredito invertido (o runner tem de sair verde) → TC-INS-14 (o piso do runner); M-INS-8 remove a exigência de `time` de `validateCloudEvent` → TC-INS-11; M-INS-9 devolve o fator à grade de identidade → TC-INS-12; M-INS-10 aplica o fator a toda fonte → TC-INS-13. **Total: 10 mutações, ids M-INS-1, M-INS-2, M-INS-3, M-INS-4, M-INS-5, M-INS-6, M-INS-7, M-INS-8, M-INS-9, M-INS-10.**

### 5.2 Cadeia de observação — o vigia deixa de alarmar a varredura espaçada por crédito

| # | Elo | Fonte de verdade (SQL, OData, log, UI) | Ação se quebrar |
|---|---|---|---|
| 1 | Deploy do backend no DEV com o tenant ainda em `EXHAUSTED` | `POST /main/getCreditStatement` → `balance < 0`, `monthlyCap = 0` | Se o crédito tiver sido reposto, o elo 3 não é observável: registrar e provar pela bancada |
| 2 | O worker registra a cadência efetiva | `cf logs mav-ctx-worker --recent` → linha `[watchdog] tenant=… fator=N — janela de silêncio usa a cadência efetiva (scanEveryMinutes × N) nas fontes de PULL` | Ver se `credit-watch` correu antes do vigia no tick (R2) |
| 3 | Nenhum achado sintético novo em 24 h | `GET /main/Findings?$count=true&$filter=matrix_ID eq <Connectivity — ingestion silence> and detectedAt ge <deploy>` → **0**, com a fonte varrendo a cada 480 min | Se houver achado: ler `slotStart`/`silenceSince` no `explanation` do achado e comparar com a janela efetiva |
| 4 | Recusa na porta, no serviço deployado | `POST` push (`/ingest/em/<subdomain>/<sourceId>`) sem `time` → **422** síncrono com `error.code = ingest_event_time_missing` e **nenhum** job `INGEST` para a fonte; o mesmo CloudEvent com `time` → 202 e job `COMPLETED` com 1 linha em `Events` (os dois sentidos) | 202 sem `time` = a porta não recusa (§4.1b escapou); job `COMPLETED` sem `time` = um produtor escapou de §4.1 |
| 5 | SQL bruto: nenhum evento na época depois do deploy | `SELECT COUNT(*) FROM <tabela de Events> WHERE occurredAt < '1971-01-01'` no contêiner do tenant → **0** (o mesmo por OData: `Events?$count=true&$filter=occurredAt lt 1971-01-01T00:00:00Z`) | Se > 0: um produtor escapou de §4.1 |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Um produtor real (não o Audit Log) omite o instante em produção e a recusa descarta evento legítimo | Perda de evento em fonte de outro conector | P2 mediu o tenant inteiro (3790 eventos, três conectores ativos, zero na época). A recusa é tipada e logada com o conector: se acontecer, o log nomeia quem, e a resposta 422 volta ao remetente — nada some em silêncio |
| R2 | O cache do fator está vazio no primeiro tick depois de um boot, e o vigia usa fator 1 por um ciclo | Um alarme como o de hoje, uma vez | É o comportamento atual, não regressão; registrado no log do vigia. Se incomodar, a ordem das políticas em `srv/connectors/index.js` é ajuste de uma linha |
| R3 | Os ganchos `cds.db.before/on` do A39 dependem da ordem lookup → INSERT → releitura | Caso frágil a refatoração do fluxo | O caso afirma também que o `before` foi chamado exatamente uma vez e que o `on` só respondeu depois; refatoração que mude a ordem derruba o caso com mensagem nominal, que é o que se quer de um discriminador |
| R4 | Ampliar `RE_VERBO` acusa call site legítimo com `$top` que hoje passa | Guarda vermelha na cadeia do shell | O PROMPT roda a guarda antes e depois; call site acusado é defeito da classe que a guarda existe para pegar, e vira correção no mesmo ato (ou finding, se for do `ctx-rules`/`ctx-matrices`, que a E3b/E3c tocam) |
| R5 | Completar `time` nos 16 fixtures é lido como "inventar valor" | Diretiva 15 do PROMPT de packs | O valor é um instante ISO plausível e o teste afirma presença, nunca valor; a origem de cada recorte (`origem` no fixture) continua apontando o catálogo |

---

## 7. Checklist

- [ ] `grep -c "new Date(0).toISOString()" srv/connectors/normalize.js` → **0**; `grep -c "instanteOu422(" srv/connectors/normalize.js` → **4** (definição + três chamadas)
- [ ] `grep -c "ingest_event_time_missing" srv/lib/errors.js _i18n/messages.properties _i18n/messages_en.properties` → **1** em cada; `grep -c "ingestEventTimeMissing" srv/connectors/push.js` → **2** (import + uso em `validateCloudEvent`)
- [ ] `node -e "const {casos}=require('./test/fixtures/auditlog-payloads-referencia.json');console.log(casos.filter(c=>c.raw&&!c.raw.time).length)"` → **0** (o topo do JSON é `{_comentario, casos}`: varrer `Object.values` devolve 2 com o arquivo certo ou errado, e não mede nada)
- [ ] `grep -c "degradeFactorFor" srv/connectors/watchdog.js` → **≥ 2** (a dep e a chamada); `grep -n "function windowFor(source, nowMs, params, fator = 1)" srv/connectors/watchdog.js` → 1 linha
- [ ] `grep -c "defeito não tratado, relançado" srv/service.js` → **2**
- [ ] `grep -c "TC-INS-" test/lib/test-normalize.js test/lib/test-pack-areas.js test/lib/test-watchdog.js test/lib/test-push-port.js test/integration/test-admin-surface.js test/integration/test-ai-surface.js test/integration/test-ai-chat-surface.js` → soma **≥ 9**
- [ ] **(shell)** `grep -c "Backend.list" tools/check-paging-callsites.js` → **≥ 2** (regex + fixture); `node tools/check-paging-callsites.js` → `OK` sobre a árvore
- [ ] **(shell)** `grep -c "PISO_CASOS" tools/test-scope-filter.js` → **≥ 2**; `grep -c "coleta o retorno" docs/new-app-guide.md` → **1**
- [ ] `node --check` limpo em todo `.js` tocado; `npm run lint` e `npm run lint:docs` exit 0 no backend; `npm run lint` exit 0 no shell (`check-dist` acusa `DEFASADO` até o build do operador)
- [ ] `npm test` → `N suíte(s): P pass, 0 fail, S skip` com **P ≥ baseline** (medida na ETAPA 0 do PROMPT; na árvore fundida de 2026-09-21: `76 suíte(s): 75 pass, 0 fail, 1 skip`, 96 s)
- [ ] As 8 mutações de §5.1 executadas, cada uma derrubando o caso nomeado, revertidas por texto
- [ ] Registries: `grep -rn "DT-CTX-INSTANTE-AUSENTE-NA-PORTA-01\|DT-CTX-SCAN-CADENCIA-OBSERVADA-01\|DT-CTX-ERRO-NAO-TIPADO-INDISCRIMINAVEL-01\|DT-CTX-PAGING-GUARD-RECEPTOR-01\|DT-CTX-BANCADA-RETORNO-DESCARTADO-01" docs/debt/` → **0**; `DT-CTX-IA-TRES-CORRECOES-SEM-DISCRIMINADOR-01` reescrita ao resíduo A79 com `⚠️ PARCIAL`; as três contagens dos registries fechando entre si

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Re-validar premissas nos dois repositórios: greps de §1.1, `npm test` e `npm run lint` como linha de base, medição do DEV de P2 e P3 pela sessão autenticada | somente leitura |
| 1 | Recusa por instante ausente: erro tipado, os três produtores, a porta push síncrona, os 16 fixtures, `test-normalize` reescrito (§4.1, §4.1b, §4.2; TC-INS-1..3 e 11; M-INS-1, M-INS-8) | `srv/lib/errors.js`, `_i18n/*`, `srv/connectors/normalize.js`, `srv/connectors/push.js`, `test/fixtures/auditlog-payloads-referencia.json`, `test/lib/test-normalize.js`, `test/lib/test-pack-areas.js`, `test/lib/test-push-port.js` |
| 2 | Cadência efetiva no vigia (§4.3; TC-INS-4/5; M-INS-2) | `srv/connectors/watchdog.js`, `test/lib/test-watchdog.js` |
| 3 | Marcador de defeito relançado e o caso que o escuta (§4.4; TC-INS-6; M-INS-3) | `srv/service.js`, `test/integration/test-admin-surface.js` |
| 4 | A39 e A135 sem costura no produto (§4.5; TC-INS-7/8; M-INS-4/5) | `test/integration/test-ai-surface.js`, `test/integration/test-ai-chat-surface.js` |
| 5 | **(shell)** Guarda de paginação com os receptores reais e o autoteste ampliado (§4.6; TC-INS-9; M-INS-6) | `tools/check-paging-callsites.js` |
| 6 | **(shell)** Piso e nulo no eixo; a regra na norma (§4.7; TC-INS-10; M-INS-7) | `tools/test-scope-filter.js`, `docs/new-app-guide.md` |
| 7 | Docs da mudança: recusa por instante e cadência efetiva do vigia em `02_Ingestao_e_Fontes.md`; a degradação por crédito alcançando a janela de silêncio em `06_Credito_e_Consumo.md` e em `ENVIRONMENT_PARAMS.md` (`CREDIT_DEGRADE_FACTOR`) | `docs/api/02_Ingestao_e_Fontes.md`, `docs/api/06_Credito_e_Consumo.md`, `docs/runtime/ENVIRONMENT_PARAMS.md` |
| 8 | Deploy do backend no DEV e cadeia de observação §5.2 pela sessão autenticada; `DT-VALIDATION-RUNTIME-PENDING` só se algo exigir tela | execução |
| 9 | Revisão adversarial das próprias correções (a segunda onda acha o que a primeira introduziu) | tabela de findings |
| 10 | Registries: seis dívidas para a RESOLVIDA e fora dos ativos; a da IA reescrita ao resíduo A79; arquivamento do par | `docs/debt/*`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este par |

As etapas 1 a 6 são independentes entre si e podem correr em qualquer ordem; a 8 depende de 1 a 4; a 10 depende de tudo.

**Tamanho estimado:** ~420 linhas entre código e teste (recusa ~50 com a porta, vigia ~30, marcador ~4, casos de IA ~120, guarda ~50, bancada ~40, casos restantes ~125), dentro do alvo de 300–700 do PLAN_GUIDE §6; 11 cenários de teste, 8 mutações.

---

## 9. Frontend — app UI5

Não se aplica: as mudanças do shell são em ferramentas de guarda e bancada (`tools/`), não em app.
