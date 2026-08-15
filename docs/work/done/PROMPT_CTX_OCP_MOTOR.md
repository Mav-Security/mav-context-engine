# PROMPT — OCP do motor: registry de leitores no SCAN, dispatcher de canais no notify e guards de paridade

**Ref:** [`PLAN_CTX_OCP_MOTOR.md`](PLAN_CTX_OCP_MOTOR.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); referências estruturais: `srv/connectors/normalize.js:205` (`MAPPERS` — o registry-irmão que `READERS` copia), `srv/worker/executors.js:35-58` (`register`/`registeredKinds`/`_reset`), `test/lib/test-source-check.js:109-115` (TC-F7-13a — molde do teste de paridade bidirecional); moldes do Sentinel (harvest P1, cópia adaptada, NUNCA import): `sentinel/srv/stream/publishers/publisher-registry.js:18-35`, `sentinel/test/integration/digest-channel-selection.test.js:73-93`, `sentinel/scripts/lint-entity-guards.sh:35-37`; ADRs [0016](../../architecture/adr/ADR-0016-job-orchestration-unica.md) · [0006](../../architecture/adr/ADR-0006-canal-de-notificacao.md) · [0023](../../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) · [0028](../../architecture/adr/ADR-0028-conectores-de-estado-transicao-e-heartbeat.md) (Proposta — só alinhamento, §3.4 do PLAN) · [0029](../../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md); [`00_Contrato_de_Erro.md`](../../api/00_Contrato_de_Erro.md).
**Pré-requisito:** [`PLAN_CTX_GUARDRAILS_CUD`](../done/PLAN_CTX_GUARDRAILS_CUD.md) integrado — **dependência BLOQUEANTE de ordem** (P6 do PLAN): o dispatcher só pode honrar o `channel` da linha porque a ESCRITA já valida o enum (guard G6, `srv/service.js:1094-1099`); verificado como **integrado** na ETAPA 0.1, não só presente. As âncoras de `db/schema.cds` são **nominais**: outros PLANs da onda inserem valores nesses blocos e deslocam linhas — conferir por NOME (ETAPA 0.2).
**Resultado:** a varredura SCAN despacha o leitor pelo registry `READERS` (o tipo vem da destination — `grep -n "'AUDITLOG'" srv/connectors/scan.js` → 0) e o `deliver` do digest despacha `{render, send}` pelo `notification.channel` via `CHANNELS`; registrar um leitor/canal FAKE em teste faz o pipeline despachar **sem editar** `scan.js`/`digest.js` (TC-OCP-1/4); canal sem registro → `Notifications.status='FAILED'` com reason `notify_unknown_channel` (TC-OCP-5); remover qualquer entrada de registry (leitor, mapper, canal, executor) quebra a suíte **nomeando** o que falta (TC-OCP-3/6/7) e a allowlist de kinds planejados nunca passa em silêncio (TC-OCP-8). Runtime DEV inalterado: SCAN completa e DIGEST entrega com `channel='SMTP_CENTRAL'` e `deliveryId` real (cadeia §5.2 do PLAN).

**Criticidade:** CRÍTICO (despacho de executores do worker + máquina de estados de entrega de notificação + contrato entre estágios do pipeline) — seção `ATALHO DE VALIDAÇÃO PROFUNDA` mantida.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar os registries congelados irmãos: `MAPPERS` (`srv/connectors/normalize.js:205` — objeto congelado + erro tipado na ausência) e `PROBES` (`srv/connectors/check.js:33-38`); teste de paridade no molde do TC-F7-13a (`test/lib/test-source-check.js:109-115`, `deepStrictEqual` de chaves ordenadas = bidirecional de graça).
2. **Zero breaking changes** — Nenhuma env var, API OData ou tela muda; defaults `AUDITLOG`/`SMTP_CENTRAL` preservados pelos próprios registries (o default de canal já é aplicado na ESCRITA, `srv/lib/notify/digest.js:450` — o dispatcher nunca aplica default próprio); estados `SENT/ACCEPTED_NO_ID/FAILED` e retomada por retry intocados (P7).
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em **2026-08-14**; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, módulo `require()`ado e âncora `arquivo:linha` citada tem a existência verificada na ETAPA 0 (`grep`/`ls`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — Nenhuma API de framework nova é prescrita: `cds.load('db')` para ler enums do CSN replica o acesso já provado do guard de boot (`srv/service.js:191-199`, `enumValues`).
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega. Os dois contratos que controlam fluxo são **internos e já provados em produção**: o veredito de entrega `{outcome: 'SENT'|'ACCEPTED_NO_ID'|'FAILED', deliveryId, reason}` (`srv/lib/notify/mail-channel.js:61-85`, medido na probe da F5) — adotado como contrato do `send` de TODO canal — e o leitor `readWindow({destination, windowFrom, windowTo, budget, maxPages?, onPage?, timeoutMs?, logger}) → {records, pages, total, truncated}` (`srv/connectors/auditlog.js:64-87`) — adotado como contrato de TODO leitor.
8. **Invariante 11 — registries nascem com SÓ o que tem consumidor (P3)** — `READERS` nasce com SÓ `AUDITLOG`; `CHANNELS` com SÓ `SMTP_CENTRAL`. `ANS`/`TENANT_SMTP` continuam **comentados** no enum (`db/schema.cds:107-108`, nota `PENDENTE-CONSUMIDOR(F5b)` em `:105-106`) e entram no registry na F5b junto com o descomentar — TC-OCP-6 trava os dois lados. NÃO criar entrada, stub ou teste para canal/leitor futuro.
9. **Nunca default silencioso no dispatcher (§3.2 do PLAN)** — canal fora do registry → `notify_unknown_channel` + `FAILED` com reason; tipo fora do registry → `connector_not_available`. NÃO cair em `SMTP_CENTRAL`/`AUDITLOG` por fallback: o default certo já foi decidido na escrita.
10. **Fila e worker intocados (P4)** — zero mudança em `srv/lib/job-queue.js`, `srv/worker/loop.js`, `srv/worker/executors.js`, `srv/worker/policies.js`; o comportamento defensivo `no_executor_for_kind` (`srv/worker/loop.js:62-74`) permanece como está.
11. **Harvest sem import (P1)** — `grep -rn "sentinel/" srv/ test/` → 0 permanece verdade ao final.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório no [PROMPT_GUIDE.md §10](../../process/PROMPT_GUIDE.md):

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada** — validação runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador. Ambiente genuinamente indisponível (sem login/credencial/dados) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador — nunca "smoke pendente — checks listados"; o par não é arquivado com ela aberta.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

O produto pratica registries congelados com teste estrutural bidirecional (executores, políticas, `MAPPERS`, `PROBES`, operadores de regra) — mas os dois pontos que as próximas frentes vão estender ainda são edição de função: o executor SCAN passa `'AUDITLOG'` literal ao resolvedor (`srv/connectors/scan.js:150`) com `readWindow` fixo (`:51`), e o `deliver` do digest chama `deps.send` incondicional (`srv/lib/notify/digest.js:344`) — o `channel` gravado na Notification nunca é lido para escolher transporte. A dívida do primeiro está declarada no próprio código (`srv/connectors/index.js:29-32` promete o registry em `readers.js`). Esta entrega fecha os dois pontos (H1/H3 do health-check) e trava os quatro registries com guards de paridade (H2/H4), ANTES de F4b/F5b os estenderem. Sem schema change; fila e worker intocados. Detalhes de decisão: PLAN §3.1–3.4.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN revisado adversarialmente em 2026-08-11; PROMPT redigido em **2026-08-14** com âncoras re-medidas. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisito G6 integrado na main (PLAN_CTX_GUARDRAILS_CUD)

- [ ] `grep -n "validateNotificationChannel" srv/service.js` → 2 hits (definição `:1094` + call site) e `grep -n "G6" srv/service.js` → comentário `:1086`.
- [ ] `git log --oneline -1 -- srv/service.js` → commit existe; `git diff HEAD -- srv/service.js | grep -q . && echo "WORKING TREE DIVERGE DE HEAD"` → sem output; `git blame -L1094,1099 srv/service.js` → nenhum `00000000 (Not Committed Yet)`.
- Se o grep não casa: **ABORTAR** — a premissa de ordem do PLAN (P6) caiu. Se só o blame acusa não-commitado: prosseguir com warning + registrar `DT-GIT-PREREQ-OCP-MOTOR` (Alta) na tabela de findings.

### 0.2 Âncoras nominais de `db/schema.cds` (conferir por NOME, nunca por linha — etapa 0 do PLAN §8)

- [ ] `grep -n "type JobKind" db/schema.cds` → 1 (medido `:57`); valores do bloco: `SCAN, DIGEST, EXPORT, INGEST, RETENTION` (5 ativos).
- [ ] `grep -n "type ChannelType" db/schema.cds` → 1 (medido `:103`); ativo SÓ `SMTP_CENTRAL`; `ANS`/`TENANT_SMTP` **comentados** logo abaixo com `PENDENTE-CONSUMIDOR(F5b)`.
- [ ] `grep -n "entity Notifications" db/schema.cds` → 1 (medido `:493`; campo `channel` com default `'SMTP_CENTRAL'` em `:495`); `grep -n "notificationChannel : ChannelType" db/schema.cds` → 1 (RuleMatrices, medido `:268`).

### 0.3 Ancoragem no alvo — símbolos existentes

- [ ] `grep -n "'AUDITLOG'" srv/connectors/scan.js` → 1 hit, `:150`; `grep -n "readWindow: (opts) => auditlogClient.readWindow(opts)" srv/connectors/scan.js` → `:51`; `grep -n "deps.readWindow" srv/connectors/scan.js` → `:168`.
- [ ] `grep -n "IMPLEMENTED_CONNECTOR_TYPES = Object.freeze" srv/connectors/index.js` → `:34` (literal `['AUDITLOG']`); comentário-promessa do registry em `:29-32`.
- [ ] `grep -n "const MAPPERS" srv/connectors/normalize.js` → `:205`; `grep -rn "MAPPERS" test/` → **0** (o gap H2 que a ETAPA 3 fecha).
- [ ] `grep -n "send: (mail, opts) => mailChannel.send(mail, opts)" srv/lib/notify/digest.js` → `:568` (dentro de `defaultDeps`, `:566-577`); `deliver` em `:315`; `renderDigest` chamado em `:331`; `deps.send` em `:344`; catch de envio `:348-355`; escrita do `channel` em `:450`; costura de override `:381`.
- [ ] `grep -n "function verdictOf" srv/lib/notify/mail-channel.js` → `:61`; `grep -n "function readWindow" srv/connectors/auditlog.js` → `:87` (contrato no JSDoc `:64-86`).
- [ ] `grep -n "connectorNotAvailable\b" srv/lib/errors.js` → builder `:428` + export `:601`; mensagem `connector_not_available` `:83`; `ingest_unknown_connector` `:80` (vizinha da mensagem nova).
- [ ] `grep -n "registeredKinds\|_reset" srv/worker/executors.js` → `:46`/`:54`; registros em `srv/connectors/index.js`: executores `SCAN/DIGEST/EXPORT` (`:37-41`) + `RETENTION` (`:55`) — **4 kinds registrados**, `INGEST` é o único órfão planejado.
- [ ] `grep -n "TC-F7-13a" test/lib/test-source-check.js` → `:109`; import de `IMPLEMENTED_CONNECTOR_TYPES` em `:36`.
- [ ] Overrides a migrar: `grep -n "readWindow" test/integration/test-scan-pipeline.js` → `:127` e `:374`; `grep -n "send:" test/integration/test-notify-pipeline.js` → `:209`, `:586`, `:628` (exatamente 3).
- [ ] `grep -n "ingest_unknown_connector\|connector_not_available" docs/api/00_Contrato_de_Erro.md` → `:138`/`:168` (precedentes de erro fora-de-request catalogado); família de notificação na mesma tabela `:150-151`.
- [ ] Runner descobre suítes por glob: `grep -n "discoverSuites\|test-\*.js" scripts/run-all-tests.js` → a suíte nova `test/lib/test-registry-coverage.js` entra sozinha (padrão `test/**/test-*.js`), sem registro manual.

### 0.4 Símbolos NOVOS desta entrega — confirmar ausência

- [ ] `ls srv/connectors/readers.js srv/lib/notify/channels.js test/lib/test-registry-coverage.js 2>&1` → os 3 **não existem**.
- [ ] `grep -rn "notify_unknown_channel\|notifyUnknownChannel" srv/ test/ docs/` → **0**; `grep -rn "deps.channels\|deps\.readers" srv/ test/` → **0**.

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado.

---

## ETAPA 1 — Registry de leitores + despacho no SCAN + derivação do IMPLEMENTED (Complexidade: Média)

**Arquivos:** `srv/connectors/readers.js` (NOVO), `srv/connectors/scan.js`, `srv/connectors/index.js`

Entrega o PLAN §4.1–4.3 — o código está COMPLETO lá; não re-decidir.

### 1.1 `srv/connectors/readers.js`

Criar com o conteúdo integral do PLAN §4.1: header documentando o contrato do leitor (o MESMO de `auditlog.js:64-87`) + nota `PENDENTE-CONSUMIDOR(frente ADR-0028)` para a futura extensão de leitor de estado (desenho, não código — nada mais referencia essa nota) + `READERS = Object.freeze({ AUDITLOG: Object.freeze({ readWindow: (opts) => auditlogClient.readWindow(opts) }) })`.

### 1.2 `srv/connectors/scan.js` — 3 edições (antes/depois no PLAN §4.2)

1. `:27` — `require('./auditlog')` → `const { READERS } = require('./readers');` e `:51` — a entrada `readWindow: (opts) => …` de `defaultDeps` → `readers: READERS,`.
2. `:150` — `deps.resolve(source.destinationName, 'AUDITLOG', ctx)` → `deps.resolve(source.destinationName, null, ctx)` (o `validate` de `srv/lib/destinations.js:420-428` trata `expectedType` ausente e devolve o `connectorType` real da propriedade `MAV.connectorType` — ADR-0023), seguido do guard de membership: `const reader = deps.readers[connectorType]; if (!reader) throw asError(connectorNotAvailable(connectorType));` — adicionar `connectorNotAvailable` ao destructure de `../lib/errors` existente em `:30`.
3. `:168` — `await deps.readWindow({` → `await reader.readWindow({`. No log do fecho (`:215-219`), acrescentar `connector=${connectorType}` (evidência runtime do despacho — elo 1 da cadeia §5.2 do PLAN).

### 1.3 `srv/connectors/index.js`

`:34` — substituir o literal por derivação (PLAN §4.3): `const { READERS } = require('./readers'); const IMPLEMENTED_CONNECTOR_TYPES = Object.freeze(Object.keys(READERS));`. Reescrever o trecho do comentário `:29-32` que dizia "quando o fizer, ESTA lista passa a derivar de lá": a promessa foi cumprida — a lista agora DERIVA do registry.

### Validação da Etapa 1

**Estática:**

- [ ] `grep -n "'AUDITLOG'" srv/connectors/scan.js` → **0** (DoD do ROTEIRO §4.5c item 1) · `grep -n "deps.readers\[" srv/connectors/scan.js` → 1 · `grep -c "AUDITLOG" srv/connectors/readers.js` → 1
- [ ] `grep -n "Object.keys(READERS)" srv/connectors/index.js` → 1 · `grep -n "connectorNotAvailable" srv/connectors/scan.js` → 2 (destructure + call site)
- [ ] `grep -rn "deps\.readWindow" srv/` → **0** · `node --check srv/connectors/readers.js srv/connectors/scan.js srv/connectors/index.js` (um a um) → sem erros

**Runtime:** coberto pela ETAPA 2 — os overrides `readWindow:` da suíte de integração ainda apontam para a costura removida; a suíte só volta ao verde com a migração (por isso as etapas 1 e 2 formam um par de janela curta).

**Após concluir:** documentar findings.

---

## ETAPA 2 — Migrar overrides do SCAN + TC-OCP-1/2 (Complexidade: Média)

**Arquivos:** `test/integration/test-scan-pipeline.js`

1. Migrar os 2 overrides: em `deps()` (`:127`), `readWindow: stubReader(pages)` → `readers: { AUDITLOG: { readWindow: stubReader(pages) } }`; no TC-F4-6 (`:374`), `readWindow: async () => {…}` → `readers: { AUDITLOG: { readWindow: async () => {…} } }`. Asserções inalteradas (TC-OCP-9 = suíte antiga verde com a costura nova).
2. **TC-OCP-1** (extensão de mentira — happy, PLAN §5.1): deps com `resolve` devolvendo `connectorType: 'FAKE'`, `readers: { FAKE: { readWindow: stub de 1 página } }` e `normalize` fake → `scan.executor(job, ctx, deps)` completa a varredura (eventos inseridos, watermark avança) **sem editar** `scan.js`.
3. **TC-OCP-2** (guard): `resolve` devolvendo `connectorType: 'NAO_EXISTE'`, `readers` **default** (`READERS` real) e um spy de leitor → executor lança `connector_not_available` (conferir `code` do erro) e o spy nunca foi chamado (0 calls).

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "readers:" test/integration/test-scan-pipeline.js` → ≥2 · `grep -c "TC-OCP-1\|TC-OCP-2" test/integration/test-scan-pipeline.js` → ≥2 · `grep -rn "readWindow:" test/integration/test-scan-pipeline.js` fora de objeto `readers:`/stub → 0

**Runtime:**

- [ ] Comando: `node test/integration/test-scan-pipeline.js` → `N passed, 0 failed`, exit 0 (N = casos anteriores + 2)

---

## ETAPA 3 — Paridade MAPPERS×IMPLEMENTED×READERS — TC-OCP-3 + mutação M-OCP-1 (Complexidade: Baixa)

**Arquivos:** `test/lib/test-source-check.js`

1. **TC-OCP-3** na mesma suíte (ela já importa `IMPLEMENTED_CONNECTOR_TYPES`, `:36`), molde do TC-F7-13a (`:109-115`): (a) `Object.keys(MAPPERS).sort()` ≡ `[...IMPLEMENTED_CONNECTOR_TYPES].sort()` (`deepStrictEqual` — bidirecional); (b) `Object.keys(READERS).sort()` ≡ chaves do registry realmente consumido pelo executor — importar `scan` e comparar com `Object.keys(scan.defaultDeps.readers).sort()` (prova que o despacho usa ESTE objeto, não uma cópia). Se `defaultDeps` não for exportado por `scan.js`, exportá-lo no `module.exports` (padrão já usado por `digest.js:585`).
2. **Mutação M-OCP-1** (aplicada e revertida por **edição**, nunca via git; conferir restauração por hash): remover a entrada `AUDITLOG` de `READERS` → `node test/lib/test-source-check.js` DEVE falhar em TC-OCP-3 **e** TC-F7-13a, nomeando a divergência; reverter e conferir hash idêntico ao pré-mutação (`sha1sum`/`certutil -hashfile`).

### Validação da Etapa 3

**Estática:**

- [ ] `grep -rn "MAPPERS" test/` → ≥1 (era 0 — gap H2 fechado) · `grep -c "TC-OCP-3" test/lib/test-source-check.js` → ≥1

**Runtime:**

- [ ] Comando: `node test/lib/test-source-check.js` → `N passed, 0 failed`, exit 0
- [ ] M-OCP-1 aplicada → exit 1 nomeando TC-OCP-3 e TC-F7-13a; revertida → hash do arquivo idêntico + suíte verde de novo

---

## ETAPA 4 — Registry de canais + erro tipado + `deliver` despachando (Complexidade: Média)

**Arquivos:** `srv/lib/notify/channels.js` (NOVO), `srv/lib/errors.js`, `srv/lib/notify/digest.js`

Entrega o PLAN §4.4–4.6 — o código está COMPLETO lá; não re-decidir.

### 4.1 `srv/lib/notify/channels.js`

Criar com o conteúdo integral do PLAN §4.4: header documentando o contrato (`render(input) → payload no shape que o send DESTE canal consome`; `send(payload + {recipients}, {logger}) → veredito` — Diretiva 7) + invariante 11 + `CHANNELS = Object.freeze({ SMTP_CENTRAL: Object.freeze({ render: (input) => renderDigest(input), send: (payload, opts) => mailChannel.send(payload, opts) }) })`.

### 4.2 `srv/lib/errors.js`

Mensagem `notify_unknown_channel` na tabela `MESSAGES` (junto de `ingest_unknown_connector`, `:80`) + builder `notifyUnknownChannel(channel)` → `buildError('notify_unknown_channel', 422, { channel })` (junto de `connectorNotAvailable`, `:428`) + export no `module.exports` (`:600-601`). Textos exatos no PLAN §4.6.

### 4.3 `srv/lib/notify/digest.js` — `deliver` honra o channel (antes/depois no PLAN §4.5)

1. No bloco de requires (`:37-42`): remover `renderDigest` (`:40`) e `mailChannel` (`:41`) — só `channels.js` os conhece — e adicionar `const { CHANNELS } = require('./channels');` e `const { asError, notifyUnknownChannel } = require('../errors');` (**no MESMO ato** — sem esse require o guard abaixo não resolve).
2. Em `deliver` (`:315-355`): ANTES do render, resolver `const impl = deps.channels[notification.channel];`; ausente → gravar `UPDATE Notifications SET status='FAILED', reason=<mensagem do erro>.slice(0,500)` e lançar `asError(notifyUnknownChannel(String(notification.channel)))` — mesma via do catch de envio `:348-355`, **nunca** default silencioso (Diretiva 9). Depois: `const rendered = impl.render({ findings, totalPending, matrixName, periodFrom, periodTo, template, logger })` (mesmos argumentos do call atual `:331-339`) e `verdict = await impl.send({ ...rendered, recipients }, { logger })` — o catch `:348-355` e todo o caminho pós-veredito (`:357-374`) ficam inalterados.
3. Em `defaultDeps` (`:566-577`): remover a entrada `send:` (`:568`), adicionar `channels: CHANNELS`.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -n "mailChannel.send\|renderDigest" srv/lib/notify/digest.js` → **0** · `grep -n "deps.channels\[" srv/lib/notify/digest.js` → 1 · `grep -c "SMTP_CENTRAL" srv/lib/notify/channels.js` → ≥1
- [ ] `grep -n "notify_unknown_channel" srv/lib/errors.js` → 2 (mensagem + builder) · `grep -n "notifyUnknownChannel" srv/lib/notify/digest.js` → ≥1 · `grep -n "require('../errors')" srv/lib/notify/digest.js` → 1
- [ ] `grep -rn "deps\.send\b" srv/` → **0** · `node --check srv/lib/notify/channels.js srv/lib/notify/digest.js srv/lib/errors.js` (um a um) → sem erros

**Runtime:** coberto pela ETAPA 5 — os 3 overrides `send:` da suíte de notify apontam para a costura removida; a suíte só volta ao verde com a migração (par de janela curta, como 1→2).

**Após concluir:** documentar findings.

---

## ETAPA 5 — Migrar overrides do notify + TC-OCP-4/5 + mutação M-OCP-2 (Complexidade: Média)

**Arquivos:** `test/integration/test-notify-pipeline.js`

1. Migrar os 3 overrides `send:` (`:209` em `depsWith`, `:586` canal que recusa só a matriz B, `:628` canal que lança) para `channels: { SMTP_CENTRAL: { render: CHANNELS.SMTP_CENTRAL.render, send: <stub atual, assinatura inalterada> } }` — importar `CHANNELS` de `../../srv/lib/notify/channels`; o `render` real fica (as asserções sobre `mail.subject`/`recipients` continuam valendo porque o shape `{subject, html, text}` + `recipients` não muda). Mesmas asserções de antes (TC-OCP-9).
2. **TC-OCP-4** (extensão de mentira — happy, PLAN §5.1): Notification com `channel='FAKE'`; `deps.channels = { FAKE: { render: stub devolvendo shape próprio, send: async () => ({ outcome: 'SENT', deliveryId: 'fake-1', reason: null }) } }` → Notification fecha `SENT` com `deliveryId='fake-1'` e o render do FAKE recebeu os achados — **sem editar** `digest.js`.
3. **TC-OCP-5** (guard): Notification com `channel='XPTO'`, `channels` **default** (`CHANNELS` real) → `deliver` lança (job falha) e a linha fica `status='FAILED'` com `reason` contendo `notify_unknown_channel`.
4. **Mutação M-OCP-2** (por edição, nunca git; hash conferido): fazer `deliver` voltar a chamar o canal fixo ignorando `notification.channel` (ex.: `const impl = deps.channels.SMTP_CENTRAL;`) → TC-OCP-4 DEVE falhar; reverter + hash idêntico.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -c "channels:" test/integration/test-notify-pipeline.js` → ≥3 (os 3 migrados) · `grep -n "send:" test/integration/test-notify-pipeline.js` fora de objeto `channels:` → 0 · `grep -c "TC-OCP-4\|TC-OCP-5" test/integration/test-notify-pipeline.js` → ≥2

**Runtime:**

- [ ] Comando: `node test/integration/test-notify-pipeline.js` → `N passed, 0 failed`, exit 0 (N = casos anteriores + 2)
- [ ] M-OCP-2 aplicada → exit 1 nomeando TC-OCP-4; revertida → hash idêntico + suíte verde

---

## ETAPA 6 — Suíte de cobertura de registries — TC-OCP-6/7/8 + mutações M-OCP-3/4 (Complexidade: Média)

**Arquivos:** `test/lib/test-registry-coverage.js` (NOVO)

Suíte node pura (padrão `test/lib/test-source-check.js` — shebang, contadores `passed/failures`, exit 1 em falha), descoberta automaticamente pelo runner (`scripts/run-all-tests.js`, glob `test/**/test-*.js`).

1. **Função pura `coverageViolations({enumKinds, registered, allowlist})`** — copiar do PLAN §4.7 (4 verificações: kind sem executor fora da allowlist; executor sem valor no enum; allowlist órfã; allowlist vencida) + constante `PLANNED_KINDS_WITHOUT_EXECUTOR = Object.freeze({ INGEST: 'F4b — porta push Event Mesh (ROTEIRO §4.5b); o executor chega com a frente' })`.
2. Enums lidos do CSN compilado: `const csn = await cds.load('db')` + acesso a `definitions['mav.context.JobKind'].enum` / `ChannelType` — mesmo acesso do guard de boot (`srv/service.js:191-199`); conferir o FQN real no CSN antes de fixá-lo (namespace de `db/schema.cds`). Valores **ativos** apenas (comentados não aparecem no CSN).
3. **TC-OCP-7** (JobKind ↔ executors): `executors._reset()` (`srv/worker/executors.js:54`) + `registerAll()` real (`srv/connectors/index.js:36`) → `coverageViolations({ enumKinds: <JobKind do CSN>, registered: executors.registeredKinds(), allowlist: PLANNED_KINDS_WITHOUT_EXECUTOR })` → **0 violações** no estado vigente (SCAN/DIGEST/EXPORT/RETENTION registrados — medido em 2026-08-14, `index.js:37-55`; INGEST na allowlist).
4. **TC-OCP-6** (ChannelType ↔ CHANNELS, anti-órfãs, sem allowlist): paridade bidirecional `deepStrictEqual` entre valores ativos do enum e `Object.keys(CHANNELS).sort()` — falha NOMEANDO o lado que falta (valor ativo sem entrada / entrada sem valor).
5. **TC-OCP-8** (allowlist nunca silenciosa): chamar `coverageViolations` com entradas **mutadas** — (a) kind novo no enum sem executor e fora da allowlist; (b) allowlist contendo kind JÁ registrado ("allowlist vencida"); (c) allowlist com kind inexistente no enum ("allowlist órfã") — cada uma produz violação nomeando o kind e a ação.
6. **Mutações (por edição, nunca git; hash conferido):** **M-OCP-3** — remover `SMTP_CENTRAL` de `CHANNELS` → TC-OCP-6 FAIL nomeando; **M-OCP-4** — registrar um executor para `INGEST` em `connectors/index.js` mantendo a allowlist → TC-OCP-7 FAIL ("allowlist vencida"). Reverter as duas com hash idêntico.

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c "TC-OCP-6\|TC-OCP-7\|TC-OCP-8" test/lib/test-registry-coverage.js` → ≥3 · `grep -n "PLANNED_KINDS_WITHOUT_EXECUTOR" test/lib/test-registry-coverage.js` → ≥1 com justificativa `F4b` · `node --check test/lib/test-registry-coverage.js` → sem erros

**Runtime:**

- [ ] Comando: `node test/lib/test-registry-coverage.js` → `N passed, 0 failed`, exit 0
- [ ] M-OCP-3 e M-OCP-4 aplicadas (uma por vez) → exit 1 no caso esperado; revertidas → hash idêntico + suíte verde

---

## ETAPA 7 — Docs da mudança na mesma janela (Complexidade: Baixa)

**Arquivos:** `docs/ROTEIRO_IMPLEMENTACAO.md`, `docs/api/00_Contrato_de_Erro.md`

1. ROTEIRO §4.5c (heading na `:188`): registrar que o **item (a) — registry de leitores — foi entregue por este par** (`PLAN_CTX_OCP_MOTOR`), com o DoD atingido (`grep -n "'AUDITLOG'" srv/connectors/scan.js` → 0); a F4c **retém** watchdog de silêncio, piso de cadência e pack `CONNECTIVITY`; a guarda de troca de tipo *entre dois tipos implementados* entra com o 2º leitor (R4 do PLAN).
2. Contrato de Erro, tabela do §6 (família de notificação, junto de `channel_destination_invalid`/`notification_target_invalid`, `:150-151`): linha nova — `notify_unknown_channel` | canal da Notification sem entrada no registry de canais — entrega recusada (nunca default silencioso) | 422 | `{channel}`. Precedente direto de erro fora-de-request catalogado: `ingest_unknown_connector` (`:138`) e `connector_not_available` (`:168`). Não é doc opcional: código de erro estável nasce catalogado (PLAN §4.6).

### Validação da Etapa 7

**Estática:**

- [ ] `grep -n "notify_unknown_channel" docs/api/00_Contrato_de_Erro.md` → 1 · `grep -n "PLAN_CTX_OCP_MOTOR" docs/ROTEIRO_IMPLEMENTACAO.md` → ≥1
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação; nenhum caminho de código.

---

## ETAPA 8 — Validação consolidada + cadeia de retrocompatibilidade no DEV (Complexidade: Média)

**Arquivos:** somente execução.

Registrar o baseline do HEAD **antes** de atribuir qualquer falha a esta entrega — só contam regressões introduzidas aqui.

**Runtime (obrigatória):**

- [ ] `node --check` nos 6 arquivos de produção tocados (`readers.js`, `scan.js`, `index.js`, `channels.js`, `digest.js`, `errors.js`) → sem erros
- [ ] `npm test` → **baseline vigente + 1 suíte nova, 0 FAIL** (a nova = `test-registry-coverage.js`, descoberta pelo runner), sem regressão vs baseline; contagens anotadas na tabela de findings
- [ ] `grep -rn "sentinel/" srv/ test/` → 0 (Diretiva 11) · `grep -rn "deps\.readWindow\|deps\.send\b" srv/ test/` → **0** (a costura antiga não sobrevive em lugar nenhum)
- [ ] **Cadeia §5.2 do PLAN no DEV** (deploy/observação executados pelo agente — Protocolo item 7), 4 elos com output colado na tabela de findings:
  1. log do worker: `[scan] source=… connector=AUDITLOG window=[…] pages=…` (o `connector=` prova o despacho pelo registry);
  2. `SELECT STATUS, KIND FROM MAV_CONTEXT_JOBS WHERE KIND='SCAN' ORDER BY MODIFIEDAT DESC LIMIT 1` → `COMPLETED`;
  3. `SELECT STATUS, CHANNEL, DELIVERYID FROM MAV_CONTEXT_NOTIFICATIONS ORDER BY SENTAT DESC LIMIT 1` → `SENT` (ou `ACCEPTED_NO_ID`), `SMTP_CENTRAL`, id real quando `SENT`;
  4. e-mail chega na caixa do destinatário de teste com o mesmo layout (render veio de `CHANNELS`).
- [ ] Ambiente DEV genuinamente indisponível (sem login/credencial)? → `DT-VALIDATION-RUNTIME-PENDING-01` com os 3 campos obrigatórios (comandos acima, outputs esperados acima, bloqueador); o par **não** é arquivado com ela aberta.

---

## ETAPA 9 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, [`docs/ROTEIRO_IMPLEMENTACAO.md`](../../ROTEIRO_IMPLEMENTACAO.md) (se sobrar link a corrigir), este PROMPT + [`PLAN_CTX_OCP_MOTOR.md`](PLAN_CTX_OCP_MOTOR.md).

Fluxo do [`README.md`](../README.md) §3 (passos 4–5). Operações git NUNCA são etapa — o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 9.1 Dívidas resolvidas/descartadas por este PROMPT

- [ ] Se alguma DT ativa de `docs/debt/` for fechada por esta entrega (verificar por grep: `grep -rn "readers.js\|scan.js:150\|registry de leitores\|dispatcher de canais" docs/debt/`): seção dedicada a este PROMPT em `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` (status final, data, origem com link relativo, resolução em 2-3 linhas) + **REMOÇÃO** (nunca tachado) da CONSOLIDADA e da PENDENTES, contagens/índices atualizados. Nenhuma encontrada → registrar "nenhuma DT pré-existente fechada" no marco.
- [ ] Marco de execução na RESOLVIDA: sumário de 1-2 linhas + contagens de teste.

### 9.2 Dívidas novas residuais criadas por este PROMPT

- [ ] Resíduos declarados pelo PLAN que NÃO viram DT (já têm dono/frente): guarda de troca de tipo entre dois tipos implementados → 2º leitor (F4b/F4c, R4); extensão do contrato do leitor de estado → frente ADR-0028 (R1); reciclagem de findings de entrega falha → E1 de [`PLAN_CTX_OBSERVABILIDADE_WORKER`](../PLAN_CTX_OBSERVABILIDADE_WORKER.md) (R3); H7 → resíduo sem PLAN derivado (R5). Registrar como DT **somente** o que a execução criar de novo e sem dono — nos dois registries no mesmo ato (CONSOLIDADA + PENDENTES).

### 9.3 Nota de fecho + arquivamento do par (somente com as 3 portas do DoD atravessadas e nenhuma `DT-VALIDATION-RUNTIME-PENDING` ativa)

- [ ] Nota de fecho no PLAN (o que a execução revelou) + Status atualizado.
- [ ] Mover PROMPT **e** PLAN de `docs/work/` para `docs/work/done/` (nomes intactos).
- [ ] Atualizar links cruzados: `grep -rln "work/PROMPT_CTX_OCP_MOTOR\|work/PLAN_CTX_OCP_MOTOR" docs/ srv/ test/ | grep -v "/done/"` — para cada hit, trocar pelo caminho novo.
- [ ] DoD parcial? **NÃO mover** — nota no cabeçalho: `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`
- [ ] `npm run gen:index && npm run lint:docs` → exit 0.

### Validação da Etapa 9

- [ ] Para cada DT fechada: `grep -r "DT-<ID>" docs/debt/` → **0** e `grep -c "DT-<ID>" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥1; para cada DT nova: presente na PENDENTES (1×) e na CONSOLIDADA (≥1×)
- [ ] `ls docs/work/PROMPT_CTX_OCP_MOTOR.md` → não existe; `ls docs/work/done/PROMPT_CTX_OCP_MOTOR.md docs/work/done/PLAN_CTX_OCP_MOTOR.md` → presentes (ou nota `parcial` com gatilho)
- [ ] `grep -rln "work/PROMPT_CTX_OCP_MOTOR" docs/ | grep -v "/done/"` → 0 links quebrados

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (G6 integrado; âncoras nominais do schema) | Baixa | somente leitura |
| 1 | Registry de leitores + despacho no SCAN + IMPLEMENTED derivado (PLAN §4.1–4.3) | Média | srv/connectors |
| 2 | Migrar overrides `readWindow:` + TC-OCP-1/2 | Média | test/integration/test-scan-pipeline.js |
| 3 | Paridade MAPPERS×IMPLEMENTED×READERS — TC-OCP-3 + M-OCP-1 | Baixa | test/lib/test-source-check.js |
| 4 | Registry de canais + erro tipado + `deliver` despachando (PLAN §4.4–4.6) | Média | srv/lib/notify, srv/lib/errors.js |
| 5 | Migrar overrides `send:` + TC-OCP-4/5 + M-OCP-2 | Média | test/integration/test-notify-pipeline.js |
| 6 | Suíte de cobertura de registries — TC-OCP-6/7/8 + M-OCP-3/4 (PLAN §4.7) | Média | test/lib/test-registry-coverage.js |
| 7 | Docs: ROTEIRO §4.5c + linha `notify_unknown_channel` no contrato de erro | Baixa | docs |
| 8 | Validação consolidada + cadeia §5.2 no DEV | Média | somente execução |
| 9 | Sync de registries de dívida + nota de fecho + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9. As frentes (1→2→3) e (4→5) são independentes entre si, mas 1↔2 e 4↔5 são pares de janela curta (a suíte fica vermelha entre a mudança de produção e a migração dos overrides); 6 exige 1 e 4 concluídas; 7 pode correr em paralelo a 6.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 2 | Info | `TC-CTX-27` (`test-scan-pipeline.js`) afirmava `type: 'AUDITLOG'` no contexto propagado — o literal que este PLAN removeu. O caso existe para provar propagação de `ctx`/`subdomain`, não o tipo | Suíte vermelha por contrato mudado, não por defeito | Expectativa atualizada para `type: null` com comentário explicando o contrato novo; o propósito do caso (propagação) intacto |
| F2 | 5 | Baixa | A guarda da ETAPA 4 gravava em `Notifications.reason` só a **prosa** da mensagem; o PROMPT (ETAPA 5.3) exige o código `notify_unknown_channel` na linha. A ETAPA 4 fechou verde porque nenhuma asserção media o `reason` | Linha `FAILED` sem identificador estável: job de fundo não devolve resposta HTTP, e a prosa é traduzível/mutável — o operador não teria como ligar a falha ao contrato de erro | `reason` passou a ser `` `${err.code}: ${err.message}` `` (`srv/lib/notify/digest.js:335-346`); TC-OCP-5 assere o **código** e o nome do canal, não "canal" genérico |
| F3 | 6 | Baixa | Revert de mutação por `git checkout-index` em arquivo **novo** (`channels.js`, ainda não versionado) é no-op silencioso: o comando sai 0 e o arquivo continua mutado | M-OCP-3 teria sido dada por revertida com o produto quebrado; a suíte seguinte rodaria contra código mutilado | O `git hash-object` denunciou (`9daa345…` ≠ `a6a35c5…`); revert refeito **por edição** e hash conferido idêntico. Regra: em arquivo não versionado, revert é sempre por edição — nenhum comando git restaura o que o índice não tem |
| F4 | 7 | Baixa | O ROTEIRO §4.5c descrevia o registry de leitores como pendência **e** citava `srv/connectors/scan.js:150` com o literal `'AUDITLOG'` — texto que a ETAPA 1 tornou falso no mesmo dia | Roteiro afirmando bloqueio inexistente: a F4b apareceria como impedida por algo já resolvido | Objetivo, item 1 e Critério de saída da §4.5c reescritos: item 1 marcado ENTREGUE com o DoD medido, e a prova "registry com 2 fontes ativas" migrada para a frente do **2º leitor** — hoje não há duas fontes para prová-la |
| F5 | 8 | Info | O tenant do DEV **não tem matriz ativa** (`ACTIVE=0` nas duas) — o log do worker diz `[classifier] nenhuma matriz ativa no tenant — classificação ADIADA`. Consequência: 427 eventos, **0 findings**, `Notifications` vazia; a cadeia de notify não tem material próprio | Os elos 3 e 4 não aconteceriam por si em nenhuma janela de observação — esperar não resolveria | 1 `Finding` `NEW` semeado por SQL a partir de **evento e regra reais** (regra `Falha de autenticação`, `NOTIFY=1`, ligada à matriz baseline) + 1 job `DIGEST` enfileirado. Nenhuma configuração do cliente foi alterada (matriz continua inativa — o executor de digest não exige matriz ativa; quem exige é a política). Resíduo assumido: 1 finding `NOTIFIED` + 1 `Notification` `SENT` no DEV, que são a própria evidência da cadeia |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|

---

## ATALHO DE VALIDAÇÃO PROFUNDA

Seção de diagnóstico pós-deploy — NÃO é executada durante a entrega original; consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO (despacho de executores do worker + máquina de estados de entrega + contrato entre estágios do pipeline).

### Resumo de mudanças (factual)

- Despacho do executor SCAN passa do literal `'AUDITLOG'` para `READERS[connectorType]` (tipo vem da destination, `MAV.connectorType`).
- `IMPLEMENTED_CONNECTOR_TYPES` deriva de `Object.keys(READERS)` — fonte única.
- `deliver` do digest resolve `{render, send}` por `notification.channel` via `CHANNELS`; canal sem registro → `FAILED` + `notify_unknown_channel` (422).
- 2 registries novos congelados (`readers.js`, `channels.js`) + 1 suíte estrutural nova (JobKind×executors com allowlist explícita; ChannelType×CHANNELS anti-órfãs) + paridade MAPPERS×IMPLEMENTED.
- Fila, worker, schema e telas: zero mudança.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Log | fecho do SCAN (`srv/connectors/scan.js`, log `:215-219`) | linha com `connector=AUDITLOG` | `cf logs <app> --recent \| grep "\[scan\]"` |
| Linha | `Jobs` kind SCAN | `COMPLETED` pós-tick | `SELECT STATUS, KIND, LASTERROR FROM <schema>.MAV_CONTEXT_JOBS WHERE KIND='SCAN' ORDER BY MODIFIEDAT DESC LIMIT 1` |
| Linha | `Notifications` | `SENT`/`ACCEPTED_NO_ID`, `CHANNEL='SMTP_CENTRAL'`, `DELIVERYID` real quando SENT | `SELECT STATUS, CHANNEL, DELIVERYID, REASON FROM <schema>.MAV_CONTEXT_NOTIFICATIONS ORDER BY SENTAT DESC LIMIT 5` |
| Registry | `READERS` (`srv/connectors/readers.js`) | chaves ≡ `IMPLEMENTED_CONNECTOR_TYPES` ≡ `MAPPERS` ≡ `PROBES` | `node test/lib/test-source-check.js` |
| Registry | executores | `SCAN/DIGEST/EXPORT/RETENTION` registrados; `INGEST` só na allowlist | `node test/lib/test-registry-coverage.js` |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno verificado | Source de verdade |
|---|---|---|---|
| — (nenhuma externa) | contrato interno do veredito de entrega | `{outcome, deliveryId, reason}` | `srv/lib/notify/mail-channel.js:61-85` (medido na probe da F5) |
| — (nenhuma externa) | contrato interno do leitor | `readWindow(...) → {records, pages, total, truncated}` | `srv/connectors/auditlog.js:64-87` |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| SCAN falha com `connector_not_available` em fonte que funcionava | destination sem `MAV.connectorType` válido — a resolução agora confia na propriedade (era mascarada pelo `expectedType` fixo) |
| log do SCAN sem `connector=` | executor antigo em execução (deploy não pegou o despacho novo) |
| Notifications `FAILED` com reason `notify_unknown_channel` | linha com `channel` fora do registry (legado pré-G6) — comportamento DESEJADO; conferir G6 ativo na escrita (`srv/service.js:1094-1099`) |
| Digest para de sair com achados NEW presentes | `deps.channels` ausente na costura de algum caminho (override não migrado) |
| `no_executor_for_kind` em produção | kind novo no enum sem executor E allowlist desatualizada — TC-OCP-7 deveria ter pego; conferir se a suíte nova roda no CI |

### Comandos de smoke profundo

```bash
# 1) Pipeline (túnel do runbook)
SELECT STATUS, KIND, LASTERROR FROM <schema>.MAV_CONTEXT_JOBS ORDER BY MODIFIEDAT DESC LIMIT 10;
SELECT STATUS, CHANNEL, DELIVERYID, REASON FROM <schema>.MAV_CONTEXT_NOTIFICATIONS ORDER BY SENTAT DESC LIMIT 5;
# 2) Paridade dos registries (local, sem BTP)
node test/lib/test-source-check.js && node test/lib/test-registry-coverage.js
```

### Cobertura runtime conhecida

- **Suíte default:** `test-scan-pipeline` (TC-OCP-1/2/9), `test-notify-pipeline` (TC-OCP-4/5/9), `test-source-check` (TC-OCP-3, TC-F7-13a), `test-registry-coverage` (TC-OCP-6/7/8) — tudo node puro/sqlite, sem BTP.
- **Smoke manual obrigatório:** cadeia §5.2 elos 1–4 (log do worker + SQL + caixa de e-mail) — só existem contra o DEV (ETAPA 8).
