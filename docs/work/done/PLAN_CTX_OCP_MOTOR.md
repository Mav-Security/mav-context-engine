# PLAN — OCP do motor: registry de leitores no SCAN, dispatcher de canais no notify e guards de paridade

**TL;DR:** Fecha os dois pontos do backend onde estender ainda exige editar código antigo — o despacho literal `'AUDITLOG'` do executor SCAN (`srv/connectors/scan.js:150`) vira registry `connectorType → leitor` (`readers.js`, prometido em `srv/connectors/index.js:28-31`), e o sender único do notify (`srv/lib/notify/digest.js:568`) vira dispatcher `channel → {render, send}` que honra o `channel` da linha — e trava os quatro registries com testes estruturais bidirecionais (MAPPERS×IMPLEMENTED, ChannelType×CHANNELS, JobKind×executors com allowlist explícita). Resultado observável: registrar um leitor/canal FAKE em teste faz o pipeline despachar **sem editar** scan/digest; remover uma entrada de registry quebra a suíte nomeando o que falta. Origem: health-check MCE×Sentinel de 2026-08-10/11 (`../temp/healthcheck-mce-vs-sentinel/`, fora do repositório), doc 06 "Candidato a PLAN H" itens H1–H4 e doc 07 §3 (vereditos C1 PARCIAL, C2 BOM, C3 RUIM, C4 BOM).
**Status:** Executado *(aprovado pelo operador em 2026-08-14, ao autorizar a execução do PROMPT derivado — que havia sido redigido em outra sessão sem a promoção do PLAN; sem trava de ADR: o §3.4 registra que esta entrega NÃO materializa o ADR-0028, que segue Proposta por decisão própria)*
**Dependências:** [ADR-0016](../../architecture/adr/ADR-0016-job-orchestration-unica.md) (fila/worker agnósticos de kind — Aceito) · [ADR-0006](../../architecture/adr/ADR-0006-canal-de-notificacao.md) (canal central) · [ADR-0023](../../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) (tipo do conector vive na destination) · [ADR-0028](../../architecture/adr/ADR-0028-conectores-de-estado-transicao-e-heartbeat.md) (**Proposta** — restrição de compatibilidade, ver §3.4) · [PLAN_CTX_GUARDRAILS_CUD](../done/PLAN_CTX_GUARDRAILS_CUD.md) — **dependência BLOQUEANTE**: o dispatcher só pode honrar o `channel` da linha se a ESCRITA já validar o enum `notificationChannel` (item G6), senão o produto passa a recusar entrega por um valor que ele próprio deixou entrar. Consequência assumida: este PLAN herda a espera pelo ADR de unicidade que trava a aprovação daquele PLAN (ver P6 e R3)
**Escopo:** Service (connectors + notify) | Worker (nenhuma mudança em loop/fila) | Testes | Docs (ROTEIRO §4.5c). **Fora de escopo (declarado):** leitor de Event Mesh (F4b), canais `ANS`/`TENANT_SMTP` (F5b), watchdog de silêncio (F4c), validação de escrita G6 ([PLAN_CTX_GUARDRAILS_CUD](../done/PLAN_CTX_GUARDRAILS_CUD.md)), separação do `service.js` em handler-modules (H7 — sem PLAN derivado, resíduo declarado no §6/R5).

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-08-14 (nota de fecho)
>
> **Entregue e provado:** os dois pontos de extensão viraram registries congelados — `READERS` (`connectorType → {readWindow}`) e `CHANNELS` (`ChannelType → {render, send}`). O executor SCAN não tem mais tipo literal (`grep -n "'AUDITLOG'" srv/connectors/scan.js` → 0) e `IMPLEMENTED_CONNECTOR_TYPES` **deriva** do registry; o `deliver` do digest resolve pelo `channel` da linha e recusa canal sem entrada com `notify_unknown_channel` (422, catalogado no contrato de erro na mesma janela). Bateria TC-OCP-1..9, suíte **31/31 pass, 0 fail** (baseline 30), 4 mutações discriminadoras com revert conferido por hash. **Runtime no DEV:** `[scan] … connector=AUDITLOG window=[…] pages=1 records=4 inserted=4`, job SCAN `COMPLETED`, job DIGEST `COMPLETED` e `Notification` `SENT`/`SMTP_CENTRAL`/`<552f4557-…@mavhub.com>` (id real — L1), com o corpo do e-mail conferido no artefato deployado (registry com `["SMTP_CENTRAL"]`, assunto e HTML completos, sem token órfão).
>
> **O que a execução ensinou sobre ESTE PLAN:**
> 1. **O §4.6 pediu o erro tipado e esqueceu o rastro.** A guarda gravava só a prosa da mensagem em `Notifications.reason`; como o caminho é job de fundo — sem resposta HTTP —, a linha é o único vestígio e não trazia o **código**. O `reason` passou a ser `código: mensagem`. **Regra que fica:** erro que nasce fora de request precisa do código NA LINHA, senão o catálogo de erros não alcança quem opera.
> 2. **O §4.7 dimensionou a suíte de cobertura pelo lado certo.** A allowlist de kinds planejados foi a decisão que mais rendeu: sem ela, `INGEST` (F4b) obrigaria a suíte a ser frouxa; com ela — e com TC-OCP-8 verificando a própria allowlist — o único jeito de calar a cobertura é declarar a frente dona. Vale replicar em todo registry que conviva com valor planejado.
> 3. **A cadeia §5.2 não tinha material no DEV, e isso é informação sobre o produto.** O tenant não tem matriz ativa, então o classificador adia tudo: 427 eventos, 0 findings, `Notifications` vazia. A prova exigiu semear 1 finding a partir de evento e regra REAIS — sem ativar matriz nem alterar configuração do cliente. **Regra que fica:** cadeia de observação que depende de estado do cliente precisa declarar, no PLAN, de onde virá o material.
> 4. **Elo de e-mail se prova sem caixa postal.** Rodar o `render` do registry DENTRO do droplet deployado entrega o que o elo 4 realmente protege (o corpo saiu do `CHANNELS`, não de chamada direta, e está completo) sem depender de acesso a mailbox — a caixa continua sendo confirmação do operador, correlacionável pelo message-id.
> 5. **Documento ativo envelhece no mesmo dia.** ROTEIRO §4.5c e o PLAN ativo da F4c afirmavam `scan.js:150` com o literal — medição verdadeira na redação e falsa depois da ETAPA 1. Ambos corrigidos aqui, junto com a migração do critério "registry provado com 2 fontes ativas" para a frente que trouxer o 2º leitor (com 1 leitor ele é improvável por construção).


**Arquivos afetados:**
- `srv/connectors/readers.js` — **NOVO**: registry fechado `connectorType → leitor` (contrato do `auditlog.js`)
- `srv/connectors/scan.js` — despacho por registry (substitui o literal `:150` e o `readWindow` fixo `:51`); log do fecho ganha `connector=`
- `srv/connectors/index.js` — `IMPLEMENTED_CONNECTOR_TYPES` passa a **derivar** de `Object.keys(READERS)` (cumpre a promessa do comentário `:28-31`)
- `srv/lib/notify/channels.js` — **NOVO**: registry fechado `ChannelType → {render, send}`, só `SMTP_CENTRAL`
- `srv/lib/notify/digest.js` — `deliver` lê `notification.channel` e despacha; `defaultDeps.send` → `defaultDeps.channels`
- `srv/lib/errors.js` — erro tipado novo `notify_unknown_channel`
- `test/lib/test-source-check.js` — paridade MAPPERS×IMPLEMENTED (H2, molde do TC-F7-13a `:109-115`)
- `test/lib/test-registry-coverage.js` — **NOVO**: JobKind×executors com allowlist explícita (H4) + ChannelType×CHANNELS anti-órfãs (H3)
- `test/integration/test-scan-pipeline.js` — overrides `readWindow:` (`:127`, `:369`) migram para `readers:`; + extensão de mentira e guard (TC-OCP-1/2)
- `test/integration/test-notify-pipeline.js` — overrides `send:` (`:209`, `:586`, `:628`) migram para `channels:`; + extensão de mentira e guard (TC-OCP-4/5)
- `docs/ROTEIRO_IMPLEMENTACAO.md` — §4.5c: registrar que o item 1 (registry de leitores) é entregue por este PLAN; a F4c retém watchdog, piso de cadência e pack CONNECTIVITY
- `docs/api/00_Contrato_de_Erro.md` — §6, famílias de notificação (F5): linha nova `notify_unknown_channel` (código estável nasce catalogado — precedente direto: `ingest_unknown_connector` `:130` e `connector_not_available` `:160`, ambos lançados fora de request)

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Harvest seletivo = cópia adaptada, nunca import cross-repo** ([PLAN_CTX_MASTER](../PLAN_CTX_MASTER.md) §1.5/P1) | Moldes do Sentinel (`sentinel/srv/stream/publishers/publisher-registry.js:18-35`, `sentinel/test/integration/digest-channel-selection.test.js:73-93`, `sentinel/scripts/lint-entity-guards.sh:35-37`) entram como padrão adaptado; `grep -rn "sentinel/" srv/ test/` → 0 permanece item de checklist |
| P2 | **Multitenant-only, sem túnel** ([ADR-0029](../../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md)) | Este PLAN não cria conexão nem fonte nova — só o ponto de extensão; nada aqui reabre `S4_PRIVATE`/`SCC_MONITOR` |
| P3 | **Invariante 11 do `AGENTS.md:22`** — nada sem consumidor entra ativo | O dispatcher nasce com **SÓ** `SMTP_CENTRAL` registrado; `ANS`/`TENANT_SMTP` continuam comentados no enum (`db/schema.cds:102-103`; a nota `PENDENTE-CONSUMIDOR(F5b)` está logo acima, `:100-101`) e entram no registry **na F5b, junto** com o descomentar — o teste anti-órfãs (TC-OCP-6) trava os dois lados. O registry de leitores nasce com SÓ `AUDITLOG` |
| P4 | **Fila e worker continuam agnósticos** (ADR-0016 §4) | Zero mudança em `srv/lib/job-queue.js`, `srv/worker/loop.js`, `srv/worker/executors.js`; o comportamento defensivo `no_executor_for_kind` (`loop.js:62-74`) permanece como está |
| P5 | **Este PLAN entrega a metade "registry de leitores" da F4c reescopada** (master Revisão 9; `docs/ROTEIRO_IMPLEMENTACAO.md` §4.5c item 1, incluindo o DoD `grep -n "'AUDITLOG'" srv/connectors/scan.js` → 0) | Watchdog de silêncio, piso de cadência 15→10 e pack `CONNECTIVITY` **ficam na F4c**; a guarda de troca de tipo *entre dois tipos implementados* entra com o 2º leitor (ver §3.1) |
| P6 | **G6 (validar `notificationChannel` na escrita) pertence ao `PLAN_CTX_GUARDRAILS_CUD`** — hoje o campo não é validado (grep em `srv/service.js` → só a cópia `:1273`) | Este PLAN não implementa a validação de escrita; o dispatcher ganha guard defensivo próprio (`notify_unknown_channel`, TC-OCP-5) que protege inclusive linhas antigas — as duas guardas são complementares, não redundantes. A dependência do cabeçalho é de **ordem e é bloqueante**: sem G6, passar a honrar o `channel` faria o produto recusar entrega de uma linha que ele próprio aceitou gravar (guard defensivo cobre o legado, não legitima escrita nova inválida) |
| P7 | **Contrato de veredito e estados de entrega não mudam** | `{outcome, deliveryId, reason}` (`srv/lib/notify/mail-channel.js:61-85`) e `SENT/ACCEPTED_NO_ID/FAILED` (`db/schema.cds:90-95`) já são agnósticos de canal — o dispatcher os adota como contrato do `send` de TODO canal |

---

## 1. Contexto

### 1.1 Estado atual

O produto pratica o padrão OCP certo — registries congelados com teste estrutural bidirecional — mas de forma desigual (health-check doc 07 §3):

- **Onde funciona:** executores e políticas do worker são registries puros (`srv/worker/executors.js:26-38`, registrados em `srv/connectors/index.js:35-50`, call site do boot `srv/worker/index.js:24`); operadores de regra têm guard de boot bidirecional que derruba o service nomeando `modelOnly`/`libOnly` (`srv/service.js:249-263`); o trio do catálogo de onboarding tem 3 testes estruturais, incluindo a paridade PROBES×IMPLEMENTED nos dois sentidos (`test/lib/test-source-check.js:109-115`).
- **C1 (fonte) — PARCIAL:** o despacho do executor SCAN é literal — `srv/connectors/scan.js:150` passa `'AUDITLOG'` fixo ao resolvedor e `:51` amarra `readWindow` ao `auditlogClient`. Fonte de tipo novo exige **editar o executor**. A dívida é declarada no próprio código: `srv/connectors/index.js:28-31` promete o registry `connectorType → leitor` em `readers.js`.
- **H2 — paridade sem teste:** `MAPPERS` (`srv/connectors/normalize.js:205`) só falha em runtime (`ingest_unknown_connector`, `:214-217`); `grep -rn "MAPPERS" test/` → **0**.
- **C3 (canal) — RUIM:** sender único hardcoded (`digest.js:568`, `defaultDeps.send = mailChannel.send`); `deliver` (`:315-375`) chama `deps.send` incondicional — o `channel` gravado na Notification (`:450`, vindo de `matrix.notificationChannel`) **nunca é lido para escolher transporte**; a renderização é mail-shaped acoplada (`renderDigest` direto em `:331-339`, de `renderer.js:180`). Um 2º canal custaria ≥3 edições no miolo — contra 1 entrada de mapa no molde Sentinel.
- **H4 — órfão indistinguível:** `INGEST` está no enum `JobKind` (`db/schema.cds:61`) sem executor registrado — órfão *planejado* (F4b), mas nenhum teste o distingue de *esquecimento* (o `enqueue` só exige kind truthy, `srv/lib/job-queue.js:174`).

### 1.2 Problema

Extensão que deveria ser aditiva volta a ser edição de função com falha só em runtime — exatamente nos dois pontos que as próximas frentes vão estender (F4b registra leitor novo, F5b registra canais novos). Sem os guards de paridade, o esquecimento de uma entrada não quebra build nem suíte: vira `no_executor_for_kind` em produção, promessa falsa no wizard ou e-mail saindo pelo canal errado. Por que agora: fechar os pontos não-OCP **antes** das frentes que os estendem (ordem sugerida do doc 06) custa uma janela; depois delas, custa retrabalho nas duas.

### 1.3 Objetivo (verificável)

- `grep -n "'AUDITLOG'" srv/connectors/scan.js` → **0** (DoD do ROTEIRO §4.5c item 1); a varredura despacha pelo registry (TC-OCP-1 prova com leitor FAKE injetado, sem editar `scan.js`).
- `deliver` escolhe `{render, send}` pelo `notification.channel` (TC-OCP-4 prova com canal FAKE injetado, sem editar `digest.js`); canal sem registro → `FAILED` com reason tipado (TC-OCP-5).
- Remover qualquer entrada de registry (leitor, mapper, canal, executor) quebra a suíte **nomeando** o que falta (TC-OCP-3/6/7); a allowlist de kinds planejados nunca passa em silêncio (TC-OCP-8).
- Runtime DEV inalterado para o que já existe: SCAN completa e DIGEST entrega com `channel='SMTP_CENTRAL'` e `deliveryId` real (cadeia §5.2).

---

## 2. Modelo de dados

**Sem schema change.** Enums, entidades e colunas citados já existem e não são alterados; os recursos novos são módulos de código.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `JobKind` (INGEST `:61`) | **Existente** | `db/schema.cds:57-62` |
| `NotificationStatus` | **Existente** | `db/schema.cds:90-95` |
| `ChannelType` (ANS/TENANT_SMTP comentados) | **Existente** | `db/schema.cds:97-104` |
| `entity Sources` | **Existente** | `db/schema.cds:151` |
| `RuleMatrices.notificationChannel` | **Existente** | `db/schema.cds:253` |
| `entity Jobs` | **Existente** | `db/schema.cds:413` |
| `entity Notifications` (campo `channel`) | **Existente** | `db/schema.cds:478` |
| `READERS` | **NOVA (criada neste PLAN)** | `srv/connectors/readers.js` |
| `CHANNELS` | **NOVA (criada neste PLAN)** | `srv/lib/notify/channels.js` |
| `notify_unknown_channel` | **NOVA (criada neste PLAN)** | `srv/lib/errors.js` + catálogo `docs/api/00_Contrato_de_Erro.md` §6 (§4.6) |
| `PLANNED_KINDS_WITHOUT_EXECUTOR` | **NOVA (criada neste PLAN)** | `test/lib/test-registry-coverage.js` |

---

## 3. Arquitetura — decisões

### 3.1 H1 — despacho do SCAN: registry fechado com tipo vindo da destination (decisão central)

| Critério | **A — registry fechado + tipo da destination (escolhida)** | B — coluna `Sources.connectorType` pinada | C — Map mutável com `register()` no boot |
|---|---|---|---|
| Mudança para fonte nova | 1 entrada em `READERS` + mapper + probe (tudo aditivo) | idem + migration de schema | idem + ordem de boot passa a importar |
| Guard de tipo | membership no registry (`connector_not_available`) | `expectedType` do banco (`destination_wrong_connector`) | membership |
| Schema change | nenhum | coluna nova **sem cenário que a exija hoje** (1 só leitor) | nenhum |
| Testes estruturais | `require` direto, sem boot (como MAPPERS/PROBES) | idem | exige boot/reset do registry |

**Opção B rejeitada:** pinar o tipo na fonte é a "guarda de troca de tipo sob fonte em uso" do ROTEIRO §4.5c — mas com **um único leitor** ela é inerte: qualquer troca de tipo hoje cai em "tipo ∉ registry" e falha alto do mesmo jeito (`connector_not_available`, 422 — TC-OCP-2). Materializá-la sem o 2º leitor viola o invariante 11; ela entra com o 2º leitor (F4b/F4c), e essa pendência fica registrada no §6 (R4).
**Opção C rejeitada:** tipos de conector são conhecidos em build — cada frente adiciona módulo + entrada; objeto congelado segue o padrão dos registries irmãos (`MAPPERS`, `PROBES`) e permite `IMPLEMENTED_CONNECTOR_TYPES` derivar estaticamente.
**Opção A escolhida:** `scan.js` resolve a destination **sem** `expectedType` (o `validate` de `srv/lib/destinations.js:413-421` já trata `expectedType` ausente e devolve o `connectorType` real da propriedade `MAV.connectorType` — ADR-0023) e despacha `deps.readers[connectorType]`; ausência → `connector_not_available` (já tipado, `srv/lib/errors.js:83,374`). Invariante que protege: `IMPLEMENTED_CONNECTOR_TYPES = Object.keys(READERS)` — **uma** fonte de verdade, e as paridades PROBES× (TC-F7-13a existente) e MAPPERS× (TC-OCP-3 novo) passam a apontar todas para o registry.

### 3.2 H3 — dispatcher de canais: `channel → {render, send}` resolvido por linha

**Opção A — registry fechado em `channels.js`, `deliver` resolve por `notification.channel`:** ← Escolhida. `render` entra no mapa porque o shape do payload é **do canal** (o SMTP consome `{subject, html, text}`; um ANS consumirá outro shape) — deixar `renderDigest` fixo no `deliver` obrigaria todo canal futuro a fingir ser e-mail. O contrato do `send` é o veredito já provado (P7). Canal sem entrada → `notify_unknown_channel` + `Notifications.status='FAILED'` com reason (mesma via do catch de envio, `digest.js:348-355`) — **nunca** default silencioso: o default certo (`SMTP_CENTRAL`) já foi aplicado na escrita (`:450`).
**Opção B — manter `deps.send` único e ramificar por `if (channel === …)` dentro dele:** Rejeitada em 1 frase — é o anti-padrão que este PLAN existe para remover (modificativo a cada canal).
**Opção C — registry mutável com `register()`:** Rejeitada — mesmo racional da C do §3.1; canal novo chega por frente dona em código, e o teste anti-órfãs compara enum ativo × chaves do objeto congelado.
**Costura de DI:** `defaultDeps.send` é **removido**; `defaultDeps.channels = CHANNELS` vira a costura de teste (override parcial já é o uso normal — `digest.js:381`). Os 3 call sites de teste que hoje sobrescrevem `send:` (`test/integration/test-notify-pipeline.js:209,586,628`) migram para `channels: { SMTP_CENTRAL: { render, send } }` mantendo as mesmas asserções.

### 3.3 H2/H4 — guards de paridade: teste estrutural, não lint novo

Molde interno já exemplar: `test/lib/test-source-check.js:109-115` (deepStrictEqual de chaves ordenadas = bidirecional de graça). H2 entra **na mesma suíte** (ela já importa `IMPLEMENTED_CONNECTOR_TYPES`). H4 ganha suíte própria (`test-registry-coverage.js`) porque lê o **CSN compilado** (`cds.load('db')` + o mesmo acesso a enum do guard de boot `srv/service.js:185-194`) e chama `registerAll()` real — a verificação é uma **função pura** `coverageViolations({enumKinds, registered, allowlist})` testada também com entradas mutadas (TC-OCP-8), para que a regra "allowlist nunca passa em silêncio" (adaptação da convenção `UNCHECKED_ALLOWLIST` de `sentinel/scripts/lint-entity-guards.sh:35-37`) seja ela própria provada, não prometida.

### 3.4 Relação com o ADR-0028 — alinhamento sem materialização

O comentário `srv/connectors/index.js:28-31` associa `readers.js` à frente do ADR-0028. **Este PLAN não materializa o que o ADR-0028 propõe** (conector de estado: transição + heartbeat + estado anterior persistido) — ele entrega apenas a costura de despacho que aquela frente usará. O contrato do leitor registrado é o contrato **existente** do `auditlog.js` (`readWindow` paginado por janela, header `srv/connectors/auditlog.js:61-86`); a extensão para leitor de estado (passar/receber estado anterior — regra 2 do ADR) entra **com o primeiro leitor de estado**, nunca antes (invariante 11), e fica anotada `PENDENTE-CONSUMIDOR` no header de `readers.js`. Por isso a aceitação do ADR-0028 **não** precede o `Status: Planejado` deste PLAN — o próprio ADR declara que permanece Proposta até existir fonte de estado sem túnel. Nenhuma decisão deste PLAN é estrutural nova exigindo ADR: registry fechado + teste bidirecional é o padrão já decidido e praticado (ADR-0016 §4; `MAPPERS`/`PROBES`/operadores). *(Se o revisor discordar e quiser elevar o contrato do leitor a ADR, isso deve acontecer antes do Status: Planejado.)*

### 3.5 Tabela de corrida

Não se aplica — nenhum caminho periódico novo: o despacho substitui chamadas inline **dentro dos mesmos jobs** (SCAN/DIGEST); nenhum caminho novo alcança linhas que outro caminho também grava.

### 3.6 Diagrama (ASCII)

```
ANTES                                      DEPOIS
scan.executor ── 'AUDITLOG' literal        scan.executor ─ resolve(name, null) → connectorType
   └─ auditlogClient.readWindow fixo          └─ READERS[connectorType].readWindow   (∉ → connector_not_available)
digest.deliver ── renderDigest fixo        digest.deliver ─ CHANNELS[notification.channel]
   └─ deps.send = mailChannel.send fixo       └─ impl.render(...) → impl.send(...)   (∉ → notify_unknown_channel)

Guards (suíte):  PROBES ⟷ IMPLEMENTED(=keys READERS) ⟷ MAPPERS      TC-F7-13a · TC-OCP-3
                 ChannelType(CSN, ativos) ⟷ CHANNELS                 TC-OCP-6
                 JobKind(CSN) ⟷ executors.registeredKinds()          TC-OCP-7  (allowlist: INGEST→F4b, TC-OCP-8)
```

---

## 4. Implementação

### 4.1 `srv/connectors/readers.js` — NOVO (completo)

```js
'use strict';

/**
 * readers.js — registry FECHADO `connectorType → leitor` da varredura pull.
 * Cumpre a promessa registrada em connectors/index.js desde a F4 e entrega o
 * item 1 da F4c reescopada (ROTEIRO §4.5c): fonte nova = entrada aqui + mapper
 * no normalize + probe no check — o executor SCAN não é mais editado.
 *
 * Contrato do leitor (o MESMO do auditlog.js — fonte nova IMPLEMENTA o
 * contrato, nunca o altera):
 *   async readWindow({ destination, windowFrom, windowTo, budget, maxPages?,
 *                      onPage?, timeoutMs?, logger }) → { records, pages, total, truncated }
 *   — orçamento consumido ANTES de cada página (L7); com onPage, streaming.
 *
 * PENDENTE-CONSUMIDOR(frente ADR-0028): leitor de ESTADO (transição+heartbeat)
 * exigirá passar/receber o estado anterior do ciclo — a extensão do contrato
 * entra com o primeiro leitor de estado, nunca antes (invariante 11).
 */

const auditlogClient = require('./auditlog');

const READERS = Object.freeze({
  AUDITLOG: Object.freeze({ readWindow: (opts) => auditlogClient.readWindow(opts) }),
});

module.exports = { READERS };
```

### 4.2 `srv/connectors/scan.js` — despacho por registry

```js
// ANTES (scan.js:27 e :51)
const auditlogClient = require('./auditlog');
  ...
  readWindow: (opts) => auditlogClient.readWindow(opts),
// DEPOIS — defaultDeps troca o leitor fixo pelo registry (require de ./readers substitui o de ./auditlog)
const { READERS } = require('./readers');
  ...
  readers: READERS,
```

```js
// ANTES (scan.js:150)
  const { connectorType, destination } = await deps.resolve(source.destinationName, 'AUDITLOG', ctx);
// DEPOIS — o tipo vem da destination (MAV.connectorType, ADR-0023); a guarda é
// pertencer ao registry. `connectorNotAvailable` entra no destructure de
// ../lib/errors (linha 30).
  const { connectorType, destination } = await deps.resolve(source.destinationName, null, ctx);
  const reader = deps.readers[connectorType];
  if (!reader) throw asError(connectorNotAvailable(connectorType));
```

```js
// ANTES (scan.js:168)
  const { pages, total } = await deps.readWindow({
// DEPOIS
  const { pages, total } = await reader.readWindow({
```

O log do fecho (`:216-218`) ganha `connector=${connectorType}` — evidência em runtime de que o despacho veio do registry (elo 1 da cadeia §5.2). `deps.readWindow` deixa de existir (os overrides de teste migram — §5.1 TC-OCP-9 / §8 etapas 2 e 5).

### 4.3 `srv/connectors/index.js` — fonte única derivada

```js
// ANTES (:33)
const IMPLEMENTED_CONNECTOR_TYPES = Object.freeze(['AUDITLOG']);
// DEPOIS — a promessa do comentário :28-31, cumprida: a lista DERIVA do
// registry, e não convive com ele. O comentário é reescrito dizendo isso.
const { READERS } = require('./readers');
const IMPLEMENTED_CONNECTOR_TYPES = Object.freeze(Object.keys(READERS));
```

### 4.4 `srv/lib/notify/channels.js` — NOVO (completo)

```js
'use strict';

/**
 * channels.js — registry FECHADO `ChannelType → { render, send }` do notify.
 * Canal novo = 1 entrada aqui + módulo próprio + valor descomentado no enum
 * (db/schema.cds:97-104) — NA MESMA entrega (anti-órfãs TC-OCP-6); o pipeline
 * do digest não é editado.
 *
 * Contrato:
 *   render({ findings, totalPending, matrixName, periodFrom, periodTo,
 *            template, logger }) → payload no shape que o send DESTE canal consome
 *   send(payload + { recipients }, { logger })
 *     → { outcome: 'SENT'|'ACCEPTED_NO_ID'|'FAILED', deliveryId, reason }
 *   (veredito agnóstico já provado — mail-channel.js:61-85 / schema.cds:90-95)
 *
 * INVARIANTE 11: nasce com SÓ SMTP_CENTRAL. ANS/TENANT_SMTP entram AQUI na
 * F5b, junto com o descomentar do enum.
 */

const { renderDigest } = require('./renderer');
const mailChannel = require('./mail-channel');

const CHANNELS = Object.freeze({
  SMTP_CENTRAL: Object.freeze({
    render: (input) => renderDigest(input),
    send: (payload, opts) => mailChannel.send(payload, opts),
  }),
});

module.exports = { CHANNELS };
```

### 4.5 `srv/lib/notify/digest.js` — `deliver` honra o channel

```js
// ANTES (digest.js:331-347, resumo)
  const rendered = renderDigest({ findings, totalPending: …, template, logger });
  …
  verdict = await deps.send({ subject: …, html: …, text: …, recipients }, { logger });
// DEPOIS — resolução do canal ANTES do render; shape do payload é do canal
  const impl = deps.channels[notification.channel];
  if (!impl) {
    // Linha pré-G6 ou corrompida: falha TIPADA e visível — nunca cair num
    // default silencioso (o default certo já foi decidido na ESCRITA, :450).
    const err = asError(notifyUnknownChannel(String(notification.channel)));
    await db.run(UPDATE(NOTIFICATIONS).set({
      status: 'FAILED',
      reason: String(err.message).slice(0, 500),
    }).where({ ID: notificationId }));
    throw err;
  }
  const rendered = impl.render({
    findings,
    totalPending: findings.length + stillPending.length,
    matrixName: matrix?.name,
    periodFrom: period.from,
    periodTo: period.to,
    template,
    logger,
  });
  const recipients = recipientsOf(notification);
  let verdict;
  try {
    verdict = await impl.send({ ...rendered, recipients }, { logger });
  } catch (e) { /* bloco :348-355 inalterado */ }
```

`defaultDeps` (`:566-577`): remove `send: (mail, opts) => mailChannel.send(mail, opts)`, adiciona `channels: CHANNELS` (require de `./channels`); os requires de `renderer`/`mail-channel` saem de `digest.js` (`:40` e o do mailChannel) — só `channels.js` os conhece. **No MESMO ato**, `digest.js` passa a requerer `const { asError, notifyUnknownChannel } = require('../errors');` junto do bloco de requires `:37-42` — hoje `errors` não está lá, e sem esse require o `asError`/`notifyUnknownChannel` do guard acima é inalcançável. O caminho pós-veredito (`:357-374`), estados e retomada não mudam.

### 4.6 `srv/lib/errors.js` — erro tipado novo

```js
// Na tabela de mensagens (junto de ingest_unknown_connector, :80):
  notify_unknown_channel: "Sem canal registrado para '{channel}' — entrega recusada (nunca default silencioso).",
// Builder (junto de connectorNotAvailable, :373) + export:
function notifyUnknownChannel(channel) {
  return buildError('notify_unknown_channel', 422, { channel });
}
```

**Código estável nasce catalogado** (mesma janela, §8 etapa 7): o `docs/api/00_Contrato_de_Erro.md` já cataloga erros lançados **fora de request** no caminho do worker — `ingest_unknown_connector` (`:130`) e `connector_not_available` (`:160`) —, então a chave nova entra na tabela de famílias de **notificação** (F5) do §6 com a linha `notify_unknown_channel` | canal da Notification sem entrada no registry — entrega recusada | 422 | `{channel}`. Não é doc opcional: o teste de paridade `MESSAGES` ↔ §6 de [PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md) reprova chave implementada e não documentada.

### 4.7 Testes — função pura de cobertura (núcleo do H4, vive na suíte nova)

```js
/** Allowlist de kinds PLANEJADOS sem executor — nunca silenciosa (TC-OCP-8). */
const PLANNED_KINDS_WITHOUT_EXECUTOR = Object.freeze({
  INGEST: 'F4b — porta push Event Mesh (ROTEIRO §4.5b); o executor chega com a frente',
});

function coverageViolations({ enumKinds, registered, allowlist }) {
  const v = [];
  for (const k of enumKinds) {
    if (!registered.includes(k) && !(k in allowlist)) {
      v.push(`kind '${k}' no enum sem executor e fora da allowlist — registre ou declare a frente dona`);
    }
  }
  for (const k of registered) {
    if (!enumKinds.includes(k)) v.push(`executor '${k}' registrado sem valor no enum JobKind`);
  }
  for (const k of Object.keys(allowlist)) {
    if (!enumKinds.includes(k)) v.push(`allowlist órfã: '${k}' não existe no enum`);
    if (registered.includes(k)) v.push(`allowlist vencida: '${k}' JÁ tem executor — remova a entrada`);
  }
  return v;
}
```

Suíte: `cds.load` do `db/` para os enums (mesmo acesso do guard de boot `srv/service.js:185-194`), `executors._reset()` + `registerAll()` reais para `registered`; a paridade ChannelType×CHANNELS usa os valores **ativos** do CSN (comentados não aparecem) contra `Object.keys(CHANNELS)`, sem allowlist.

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Ação | Esperado |
|---|---|---|---|---|
| TC-OCP-1 | Extensão de mentira — leitor (happy) | `deps = { resolve → destination tipo 'FAKE', readers: {FAKE:{readWindow: stub 1 página}}, normalize: fake }` | `scan.executor(job, ctx, deps)` | varredura completa (eventos inseridos, watermark avança) **sem editar** `scan.js` |
| TC-OCP-2 | Guard — tipo fora do registry | destination com `MAV.connectorType='NAO_EXISTE'`, `readers` default | `scan.executor` | lança `connector_not_available`; leitor **nunca** chamado (spy = 0) |
| TC-OCP-3 | Paridade MAPPERS (H2) | `require` de `normalize.js` e `connectors/index.js` | deepStrictEqual das chaves ordenadas | `Object.keys(MAPPERS)` ≡ `IMPLEMENTED_CONNECTOR_TYPES` nos dois sentidos; e `Object.keys(READERS)` ≡ chaves do registry realmente consumido por `scan.defaultDeps.readers` (prova que o executor despacha por ESTE objeto, não por uma cópia) |
| TC-OCP-4 | Extensão de mentira — canal (happy) | Notification com `channel='FAKE'`; `deps.channels={FAKE:{render: stub shape próprio, send: → {outcome:'SENT', deliveryId:'fake-1'}}}` | `deliver(...)` | Notification `SENT` com `deliveryId='fake-1'`; render do FAKE recebeu os achados; **sem editar** `digest.js` |
| TC-OCP-5 | Guard — canal sem registro | Notification com `channel='XPTO'`, `channels` default | `deliver(...)` | UPDATE `status='FAILED'` + `reason` com `notify_unknown_channel`; `deliver` lança (job falha) |
| TC-OCP-6 | Anti-órfãs de canal (H3) | CSN de `ChannelType` + `CHANNELS` | paridade bidirecional | valor ativo do enum sem entrada → FAIL nomeando; entrada sem valor no enum → FAIL nomeando |
| TC-OCP-7 | Enum JobKind ↔ executors (H4) | CSN de `JobKind` + `registerAll()` real + allowlist | `coverageViolations` com dados reais | **0 violações** no estado vigente (SCAN/DIGEST/EXPORT registrados — e `RETENTION` como 4º kind registrado se [PLAN_CTX_RETENCAO_DADOS](../done/PLAN_CTX_RETENCAO_DADOS.md) já tiver executado, que é a ordem prevista; INGEST na allowlist) |
| TC-OCP-8 | Allowlist nunca silenciosa (H4) | entradas **mutadas** na função pura | 3 mutações: kind novo sem executor; allowlist com kind registrado; allowlist órfã | cada uma produz violação nomeando o kind e a ação |
| TC-OCP-9 | Retrocompatibilidade | suítes `test-scan-pipeline`/`test-notify-pipeline` com overrides migrados (`readers:`/`channels:`) | rodar as suítes | mesmas asserções de antes verdes (default `AUDITLOG`/`SMTP_CENTRAL` intactos) |

Mutações mínimas (prova de que os guards mordem): M-OCP-1 remover `AUDITLOG` de `READERS` → TC-OCP-3 **e** TC-F7-13a FAIL; M-OCP-2 `deliver` voltar a chamar `mailChannel.send` direto ignorando `channel` → TC-OCP-4 FAIL; M-OCP-3 remover `SMTP_CENTRAL` de `CHANNELS` → TC-OCP-6 FAIL; M-OCP-4 dar executor a `INGEST` mantendo a allowlist → TC-OCP-8/7 FAIL.

### 5.2 Cadeia de observação — pipeline inalterado em runtime (retrocompat)

| # | Elo | Fonte de verdade (SQL, OData, log, UI) | Ação se quebrar |
|---|---|---|---|
| 1 | SCAN despacha pelo registry | log do worker: `[scan] source=… connector=AUDITLOG window=[…] pages=…` | sem `connector=` → despacho não veio do executor novo; `connector_not_available` → destination sem `MAV.connectorType` válido |
| 2 | **SQL bruto** — job completou | `SELECT STATUS, KIND FROM MAV_CONTEXT_JOBS WHERE KIND='SCAN' ORDER BY MODIFIEDAT DESC LIMIT 1` → `COMPLETED` | `FAILED` → ler `LASTERROR`; se `connector_not_available`, elo 1 |
| 3 | **SQL bruto** — entrega honrou o canal | `SELECT STATUS, CHANNEL, DELIVERYID FROM MAV_CONTEXT_NOTIFICATIONS ORDER BY SENTAT DESC LIMIT 1` → (`SENT` ou `ACCEPTED_NO_ID`, `SMTP_CENTRAL`, id real quando `SENT`) | `FAILED` com `notify_unknown_channel` → linha com channel fora do registry (pré-G6); outro reason → canal SMTP (contrato L1 inalterado) |
| 4 | E-mail chega como antes | caixa do destinatário de teste: digest com o mesmo layout (render veio de `CHANNELS`, não de chamada direta) | não chega com veredito `SENT` → investigar destination `SMTP_MAIL` (fora do escopo deste PLAN) |

Sem elo de UI — a mudança não altera nenhuma tela; o efeito observável é operacional (pipeline).

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Contrato do leitor não comporta o futuro leitor de estado (ADR-0028) e sofre drift quando ele chegar | frente futura reescreve o registry | Contrato documentado no header de `readers.js` com `PENDENTE-CONSUMIDOR(frente ADR-0028)`; a extensão é da frente dona (§3.4) — aceito |
| R2 | Testes existentes acoplados a `deps.send`/`deps.readWindow` quebram | suíte vermelha por bit-rot de stub | os 5 call sites verificados (`test-scan-pipeline.js:127,369`; `test-notify-pipeline.js:209,586,628`) migram **na mesma etapa** da mudança de produção (checklist §7) |
| R3 | Linha antiga de `Notifications` com channel inválido (pré-G6) passa a falhar tipada | notificação individual FAILED até esgotar retry | comportamento desejado (falha visível > entrega pelo canal errado); G6 ([PLAN_CTX_GUARDRAILS_CUD](../done/PLAN_CTX_GUARDRAILS_CUD.md)) impede linhas novas; reason aponta a causa. **Resíduo declarado (pré-existente, não introduzido aqui):** numa entrega falha os `Findings` do grupo ficam `NOTIFIED` apontando para uma Notification `FAILED` — o `releaseFindings` só devolve a `NEW` quando não há destinatário (`digest.js:435-445`) — exatamente como já acontece numa falha de SMTP; a visibilidade dessa classe é de [PLAN_CTX_OBSERVABILIDADE_WORKER](../PLAN_CTX_OBSERVABILIDADE_WORKER.md) (E1), e a reciclagem dos achados segue sem dono declarado |
| R4 | Remoção do `expectedType='AUDITLOG'` tira o guard `destination_wrong_connector` do caminho SCAN | troca de tipo da destination sob fonte em uso despacharia outro leitor | com **1** leitor a troca cai em `connector_not_available` (equivalente em sonoridade — TC-OCP-2); a guarda de troca **entre dois tipos implementados** é pré-condição registrada para o 2º leitor (F4b/F4c — §3.1/P5) |
| R5 | Escopo crescer para os vizinhos do health-check | estouro do alvo de linhas | H7 (separar `service.js` em handler-modules) fica **registrado como resíduo sem PLAN derivado** — não executar aqui; H5/H6 são do shell e já têm dono: [PLAN_CTX_OCP_SHELL](../PLAN_CTX_OCP_SHELL.md) (e o transversal dos apps, [PLAN_CTX_CONSOLIDACAO_FRONT](../PLAN_CTX_CONSOLIDACAO_FRONT.md)); G6 é de [PLAN_CTX_GUARDRAILS_CUD](../done/PLAN_CTX_GUARDRAILS_CUD.md) |

---

## 7. Checklist

- [ ] `grep -n "'AUDITLOG'" srv/connectors/scan.js` → 0 · `grep -n "deps.readers\[" srv/connectors/scan.js` → 1 (call site) · `grep -n "AUDITLOG" srv/connectors/readers.js` → 1 (guarda/registry)
- [ ] `grep -n "Object.keys(READERS)" srv/connectors/index.js` → 1 (IMPLEMENTED derivado — promessa `:28-31` cumprida e comentário atualizado)
- [ ] `grep -n "mailChannel.send\|renderDigest" srv/lib/notify/digest.js` → 0 · `grep -n "deps.channels\[" srv/lib/notify/digest.js` → 1 (call site) · `grep -n "SMTP_CENTRAL" srv/lib/notify/channels.js` → ≥1 (guarda/registry)
- [ ] `grep -n "notify_unknown_channel" srv/lib/errors.js` → 2 (mensagem + builder) **e** `grep -n "notifyUnknownChannel" srv/lib/notify/digest.js` → ≥1 (call site) **e** `grep -n "require('../errors')" srv/lib/notify/digest.js` → 1 (o require novo, sem o qual o call site não resolve)
- [ ] `grep -n "notify_unknown_channel" docs/api/00_Contrato_de_Erro.md` → 1 (chave estável catalogada — paridade `MESSAGES` ↔ §6)
- [ ] `grep -rn "MAPPERS" test/` → ≥1 (era 0) · `grep -n "PLANNED_KINDS_WITHOUT_EXECUTOR" test/lib/test-registry-coverage.js` → ≥1 com justificativa `F4b`
- [ ] `grep -rn "sentinel/" srv/ test/` → 0 (P1) · overrides migrados: `grep -c "readers:" test/integration/test-scan-pipeline.js` → ≥ 2 (os 2 migrados) · `grep -c "channels:" test/integration/test-notify-pipeline.js` → 3 (os 3 migrados) · `grep -rn "deps\.readWindow\|deps\.send\b" srv/ test/` → **0** (a costura antiga não sobrevive em lugar nenhum)
- [ ] `node --check` sem erro em `readers.js`, `scan.js`, `index.js`, `channels.js`, `digest.js`, `errors.js`
- [ ] `npm test` → **baseline vigente + 1 suíte nova, 0 FAIL** (a nova entra pelo runner `scripts/run-all-tests.js`), sem regressão vs baseline; mutações M-OCP-1..4 verificadas manualmente uma vez (aplicar → FAIL nomeando → reverter)
- [ ] `docs/ROTEIRO_IMPLEMENTACAO.md` §4.5c atualizado: item 1 entregue por este PLAN; F4c retém watchdog/piso/pack e a guarda de troca de tipo com o 2º leitor

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | **Re-validar as âncoras de `db/schema.cds` antes de ler/citar** (enum `JobKind`, enum `ChannelType`, `entity Notifications`): PLANs da mesma onda inserem valores nesses blocos e deslocam todos os números abaixo — conferir por NOME, não por linha | `db/schema.cds` |
| 1 | Registry de leitores + despacho no executor + derivação do IMPLEMENTED (§4.1–4.3) | `srv/connectors/readers.js`, `srv/connectors/scan.js`, `srv/connectors/index.js` |
| 2 | Migrar overrides `readWindow:` e adicionar TC-OCP-1/2 (§5.1) | `test/integration/test-scan-pipeline.js` |
| 3 | Paridade MAPPERS×IMPLEMENTED×READERS — TC-OCP-3 (§3.3) | `test/lib/test-source-check.js` |
| 4 | Registry de canais + erro tipado + `deliver` despachando (§4.4–4.6) | `srv/lib/notify/channels.js`, `srv/lib/errors.js`, `srv/lib/notify/digest.js` |
| 5 | Migrar overrides `send:` e adicionar TC-OCP-4/5 (§5.1) | `test/integration/test-notify-pipeline.js` |
| 6 | Suíte de cobertura de registries — TC-OCP-6/7/8 (§4.7) | `test/lib/test-registry-coverage.js` |
| 7 | Docs da mudança na mesma janela, **2 arquivos**: (a) nota no ROTEIRO §4.5c (item 1 entregue; resíduos da F4c); (b) linha nova `notify_unknown_channel` na tabela de famílias de notificação (F5) do §6 do contrato de erro — sem endpoint/action/entidade novos, mas **código de erro estável é doc obrigatória** (§4.6) | `docs/ROTEIRO_IMPLEMENTACAO.md`, `docs/api/00_Contrato_de_Erro.md` |
| 8 | Rodar suítes e lints; comparar com baseline; cadeia §5.2 no DEV (§7) | — |

Estimativa: ~400–450 linhas (≈120 produção + ≈280 teste + docs) — dentro do alvo de 300–700. A produção abaixo de ~150 linhas é o sinal de over-decomposition do PLAN_GUIDE §6.2 e está **justificada, não ignorada**: os 4 registries atacados (READERS, MAPPERS×IMPLEMENTED, CHANNELS, JobKind×executors) são a MESMA região de risco — o ponto de extensão do motor — e a entrega traz 9 cenários + 4 mutações; quebrá-la em dois PLANs duplicaria as suítes e deixaria metade do motor não-OCP entre as janelas.

---

**§9 Frontend — não se aplica:** sem app UI5 — mudança de camada de service/worker e testes; nenhuma tela ou rota é tocada.
