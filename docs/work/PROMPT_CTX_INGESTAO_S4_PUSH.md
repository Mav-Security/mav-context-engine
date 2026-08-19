# PROMPT — Porta push Event Mesh (F4b): webhook CloudEvents, executor `INGEST` e o tipo `S4HANA` no catálogo

**Ref:** [PLAN_CTX_INGESTAO_S4_PUSH.md](PLAN_CTX_INGESTAO_S4_PUSH.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); implementação de referência do pipeline pull: `srv/connectors/scan.js` (executor + dedupe por UNIQUE em `:187-200`), `srv/connectors/normalize.js` (registry `MAPPERS` em `:219`), `srv/connectors/check.js` (registry `PROBES` em `:107`), `srv/lib/classifier.js:248` (`classifyPending`), `srv/lib/job-queue.js` (enqueue/claim); [ADR-0017](../architecture/adr/ADR-0017-porta-de-eventos-event-mesh.md), [ADR-0029](../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md), [ADR-0023](../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md); [docs/api/02_Ingestao_e_Fontes.md](../api/02_Ingestao_e_Fontes.md); [docs/api/00_Contrato_de_Erro.md](../api/00_Contrato_de_Erro.md).
**Pré-requisito:** F4 executada e integrada ([PLAN_CTX_INGESTAO](done/PLAN_CTX_INGESTAO.md)); registry de leitores do [PROMPT_CTX_OCP_MOTOR](done/PROMPT_CTX_OCP_MOTOR.md) integrado (a união `READERS ∪ PUSH_TYPES` da ETAPA 5 depende dele). **GATILHO EXTERNO BLOQUEADOR** (ETAPA 0.0): instância de Event Mesh na subaccount do assinante (entitlements `enterprise-messaging` + `enterprise-messaging-hub`) e um emissor capaz de publicar CloudEvents. Sem isso a porta 3 do DoD não fecha e o PROMPT **não** inicia.
**Resultado:** `POST /ingest/em/<subdomain>/<sourceId>` com CloudEvent válido e segredo correto devolve `202` e cria job `INGEST`; após o tick, 1 linha em `Events` com `nativeEventId = ce.id`, classificada, e `Finding` quando a regra ativa casar. Replay do mesmo evento → `202` e **zero** linha nova. Segredo errado/fonte inexistente/`disabled` → recusa tipada (401/404/409) **sem** job criado; CloudEvent malformado → `422`; corpo acima do teto → `413`; `OPTIONS` de handshake → `200` com `WebHook-Allowed-Origin` ecoado. `git diff --stat` da entrega **não toca** `scan.js`, `digest.js` nem `loop.js`.

**Status (2026-08-19):** parcial — ETAPAs 0.1–9 concluídas e as **3 portas do DoD atravessadas**: 43 suítes 0 fail; `npm run lint` e `npm run lint:docs` exit 0; 11 casos TC-S4P com **7 mutações discriminadoras**; e a cadeia observada no DEV com o **artefato deployado** e o **worker real** — `202` → job `INGEST` → `Events` (`nativeEventId=ce-dev-0001`) → `Finding NEW/HIGH` → replay dedupado (`inserted=0 deduped=1`), com o tenant devolvido ao estado anterior. **Falta a ETAPA 0.0**: medir handshake, header de credencial, modo de lote e política de reentrega contra uma instância REAL de Event Mesh, que não existe no DEV — a conexão S/4HANA do assinante não está ativa, e a DT foi REPRESADA em 2026-08-19 com gatilho conferível (`DT-CTX-EM-CONTRACT-01`, DIVIDAS_REPRESADAS). **Move para done/ após** o operador provisionar a instância e a ETAPA 0.0 confirmar (ou corrigir) os três pontos marcados `MEDIR:` em `srv/connectors/push.js`.

Entrega altera **persistência, worker, contrato entre serviços e superfície HTTP autenticada por segredo próprio** — categoria **CRÍTICO**; a seção `ATALHO DE VALIDAÇÃO PROFUNDA` ao final permanece.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; as referências estruturais são `srv/connectors/scan.js:137-228` (executor: deps injetáveis, INSERT com `isUniqueViolation`, `classifyPending` no fecho) e `srv/connectors/readers.js:22-25` (registry FECHADO `Object.freeze`).
2. **Zero breaking changes** — Fonte pull existente continua idêntica: `destinationName` deixa de ser `not null` no schema, mas o guard de service passa a **exigi-la** no regime pull (a obrigatoriedade muda de camada, não some). Nenhuma env nova altera comportamento padrão.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em 2026-08-19; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, tabela, módulo `require()`ado, env var ou recurso citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — API de framework (CAP/OData/UI5) prescrita fora do padrão já provado no repo exige smoke descartável ou link de evidência antes de entrar em caminho de produção. **Nesta entrega isso é bloqueante em dois pontos**: (a) `srv/server.js` com `cds.on('bootstrap', app => …)` **não existe** no repo — o primeiro uso é aqui, e a ETAPA 0.3 exige um smoke que prove que a rota sobe **sem** quebrar o `@path: '/main'` do OData; (b) o shape real do que o Event Mesh entrega no webhook (headers de auth, `OPTIONS` de handshake, modo batch) é premissa de PLATAFORMA — **mede-se contra a instância real na ETAPA 0.0, nunca se herda de documentação**. Esta é a lição nº 2 do fecho de [PLAN_CTX_CONSOLIDACAO_FRONT](done/PLAN_CTX_CONSOLIDACAO_FRONT.md): premissa sobre o que a plataforma devolve não se herda.
7. **Contrato de retorno de lib externa** — O dedupe de `Events` (pull e push) é controlado pelo shape do erro do DRIVER, discriminado por `isUniqueViolation` (`srv/lib/errors.js:241-247`, ancorado em código numérico, nunca em texto):

   ```js
   function isUniqueViolation(err) {
     if (!err) return false;
     const sqliteCodes = [1555, 2067];       // PRIMARYKEY, UNIQUE
     if (sqliteCodes.includes(Number(err.errcode))) return true;
     if (Number(err.code) === 301) return true;  // HANA
     return false;
   }
   ```

   Usar **esta** função (require de `../lib/errors`) — nunca reimplementar o discriminador nem casar mensagem.

8. **Comparação de segredo é `timingSafeEqual`, sobre HASH, nunca `===` sobre o claro** — e o segredo em claro não é logado, não é gravado e não volta em nenhum READ. Violação silenciosa aqui é vazamento de credencial, não bug de estilo.
9. **O handler HTTP não processa evento** — ele valida, enfileira e responde. Qualquer `normalize`/`INSERT into Events` dentro da rota quebra a convergência do ADR-0017 (§P2 do PLAN) e tira o trabalho do controle de fila (claim, lease, backoff, teto de runtime).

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

O pipeline pull da F4 está fechado e provado; o `JobKind.INGEST` existe desde a F3 **sem executor**, com uma allowlist estrutural apontando esta frente como dona (`test/lib/test-registry-coverage.js:55`). Esta entrega materializa a porta push do ADR-0017 — a **única** integração S/4 do produto desde o ADR-0029 — e vence aquela allowlist. Toda decisão de desenho (webhook × AMQP, segredo por fonte × OAuth do XSUAA, regime push em `Sources`, derivação canônica do `ce.type`) está no PLAN; aqui elas viram passos.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Média — bloqueador)

**Arquivos:** somente leitura + 2 smokes descartáveis.

PLAN e PROMPT redigidos em 2026-08-19. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.0 GATILHO — a instância real do Event Mesh (bloqueia a entrega inteira)

```bash
cf services | grep -i "enterprise-messaging"     # instância na subaccount do assinante
cf service <instância-em> | grep -i "status"
```

- Sem instância: **ABORTAR** e registrar no ROTEIRO §4.5b que o gatilho não disparou. Não escrever código — a frente inteira existe para ser provada contra o broker real, e implementar contra documentação é o anti-padrão que o PLAN §6/R2 nomeia.
- Com instância: **medir**, antes de qualquer decisão de handler (Diretiva 6-b), criando uma subscription de webhook apontando para um receptor descartável (pode ser um `cf app` temporário ou um túnel) e registrando **verbatim**:
  1. o método e os headers do **handshake** (`OPTIONS`? `WebHook-Request-Origin`? outro?);
  2. como o broker envia a credencial configurada (header `Authorization`? Basic? query?);
  3. o `content-type` e o **shape do corpo** de um evento real (structured JSON? binary mode? lote?);
  4. o comportamento em **falha**: qual status faz o broker reentregar, e quantas vezes.
- Cada item medido vira uma linha da tabela de findings. **Divergência do §3.1/§3.4 do PLAN → PARE** (§10.2: contrato real difere do assumido) e devolva ao operador com a medição.

### 0.1 Pré-requisitos integrados

```bash
grep -n "const READERS" srv/connectors/readers.js && git log --oneline -1 -- srv/connectors/readers.js
git diff HEAD -- srv/connectors/readers.js | grep -q . && echo "WORKING TREE DIVERGE DE HEAD"
grep -n "IMPLEMENTED_CONNECTOR_TYPES = Object.freeze(Object.keys(READERS))" srv/connectors/index.js
```

Grep sem hit ou trecho não commitado: **abortar** (premissa do PLAN §3.3 caiu) ou prosseguir com `DT-GIT-PREREQ-S4PUSH` (Alta) registrada.

### 0.2 Ancoragem no alvo

- [ ] `grep -n "INGEST    = 'INGEST'" db/schema.cds` → `:61`; `grep -n "INGEST:" test/lib/test-registry-coverage.js` → `:55` (allowlist a vencer)
- [ ] `grep -n "destinationName    : String(200) not null" db/schema.cds` → `:173`; `grep -n "@assert.unique: { destination:" db/schema.cds` → presente
- [ ] `grep -n "annotate Events with @assert.unique.idempotency" db/schema.cds` → presente (dedupe do replay)
- [ ] `ls srv/server.js srv/connectors/push.js srv/connectors/ingest.js 2>&1` → **3× inexistente** (todos novos)
- [ ] `grep -n "const PROBES" srv/connectors/check.js` → `:107`; `grep -n "const MAPPERS" srv/connectors/normalize.js` → `:219`
- [ ] `node -e "const c=require('./srv/catalog/system-types.v1.json');console.log(c.types.map(t=>t.type).join(','))"` → **sem `S4HANA`** (§0.1 do PLAN)
- [ ] `grep -rn "S4_EVENTS\|pushCredentialHash\|PUSH_TYPES\|mountEmWebhook" srv/ test/ db/` → **0** (símbolos novos)
- [ ] `grep -n "\"express\"" package.json` → dependência presente (o bootstrap usa o app express do CAP)
- [ ] `npm test 2>&1 | tail -3` → registrar o baseline (contagem de suítes/pass)

### 0.3 Smoke do bootstrap (Diretiva 6-a — o repo nunca teve `srv/server.js`)

Criar `srv/server.js` mínimo com `cds.on('bootstrap', app => app.get('/__smoke', (_, res) => res.send('ok')))`, subir `cds watch` e conferir **os dois lados**:

```bash
curl -s localhost:4004/__smoke                        # → ok
curl -s "localhost:4004/main/\$metadata" | head -3    # → o OData continua respondendo
```

Se o OData quebrar, **PARE**: o desenho do §3.1 do PLAN assume convivência. Apagar o `/__smoke` antes da ETAPA 3.

**Runtime:** o smoke acima **é** a validação runtime desta etapa (comando + output concretos); o resto é leitura.

---

## ETAPA 1 — Schema: regime push em `Sources` (Complexidade: Média)

**Arquivos:** `db/schema.cds`

### 1.1 Relaxar a obrigatoriedade e acrescentar as colunas

```cds
// ANTES (db/schema.cds:173)
  destinationName    : String(200) not null;
// DEPOIS
  // NULL ⇔ fonte PUSH (regime do ADR-0017/F4b): não há destination porque o
  // produto não conecta — o broker do assinante entrega. A obrigatoriedade do
  // regime PULL mudou de camada (guard XOR em srv/service.js), não sumiu.
  destinationName    : String(200);
  // Regime PUSH apenas: no pull o tipo vive na property `MAV.connectorType` da
  // destination (ADR-0023) e esta coluna fica NULL. Valores pela allowlist
  // `PUSH_TYPES` de srv/connectors/push.js.
  connectorType      : String(30);
  // Hash+salt do segredo do webhook. O segredo em claro NUNCA é persistido e
  // aparece UMA vez, na resposta da action que o gera.
  pushCredentialHash : String(128);
```

### 1.2 Conferir a UNIQUE de `destinationName` com NULLs

A anotação `@assert.unique: { destination: [destinationName] }` continua; **medir** se o dialeto trata múltiplos NULL como colisão (§6/R7 do PLAN): criar duas fontes push (ambas com `destinationName` NULL) no smoke da ETAPA 8. Se colidir, registrar finding e aplicar a alternativa já decidida no PLAN (UNIQUE parcial/filtrada em migration própria) — não improvisar outra.

### Validação da Etapa 1

**Estática:**

- [ ] `grep -n "connectorType      : String(30)\|pushCredentialHash : String(128)" db/schema.cds` → 2 linhas
- [ ] `npx cds compile db/ --to sql | grep -iE "destinationname|connectortype|pushcredentialhash"` → 3 colunas, `destinationName` **sem** `NOT NULL`

**Runtime:** n/a (only static) — o efeito observável do schema chega com os guards da ETAPA 2 e o deploy da ETAPA 8.

**Após concluir:** documentar findings.

---

## ETAPA 2 — Guards XOR de regime + action de credencial (Complexidade: Alta)

**Arquivos:** `srv/service.js`, `srv/service.cds`

### 2.1 Guard XOR (as duas direções)

No `before(['CREATE','UPDATE'], Sources)` existente (mesmo bloco dos guards de cadência):

- regime **pull** (`connectorType` ausente na linha): `destinationName` obrigatória — recusa tipada se faltar;
- regime **push** (`connectorType` presente): `connectorType ∈ PUSH_TYPES` (recusa `connector_not_available` se não) **e** `destinationName` proibida na mesma escrita;
- `pushCredentialHash` **nunca** aceito no payload (é escrito só pela action) — recusa com a chave de propriedade desconhecida já usada pelo guard de payload estrito.

Reutilizar chaves do contrato de erro existentes sempre que couberem; chave nova → catalogar em `docs/api/00_Contrato_de_Erro.md` **nesta mesma entrega** (ETAPA 7).

### 2.2 Action `regeneratePushCredential`

Em `srv/service.cds`, no padrão das actions existentes (`:189-229`): `action regeneratePushCredential(source : UUID) returns { secret : String(64) }`. No handler: gerar segredo forte (`crypto.randomBytes(32)` em base64url), gravar `pushCredentialHash = sha256(salt + segredo)` (salt por fonte, persistido junto no mesmo campo no formato `salt$hash`), devolver o claro **uma vez**. Rodar de novo **rotaciona** (o anterior morre).

### 2.3 O hash nunca sai

`pushCredentialHash` fora de qualquer projeção lida pelo cliente; se a entidade for exposta inteira, adicionar a exclusão explícita e um teste que faça `GET` e afirme a ausência do campo.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -n "regeneratePushCredential" srv/service.cds srv/service.js` → declaração + handler
- [ ] `grep -n "pushCredentialHash" srv/service.js` → escrita só no handler da action
- [ ] `node --check srv/service.js`; `npx cds compile srv/ >/dev/null` sem erro

**Runtime:**

- [ ] Comando: `node test/integration/test-cud-guardrails.js` (após estender com os casos de regime — pode ficar para a ETAPA 7 se a bateria nova cobrir)
  Output esperado: suíte termina `0 fail`, exit 0, com os guards antigos intactos.

**Após concluir:** documentar findings.

---

## ETAPA 3 — `push.js` (registry + webhook) e `server.js` (Complexidade: Alta)

**Arquivos:** `srv/connectors/push.js` (NOVO), `srv/server.js` (NOVO)

### 3.1 Registry FECHADO

```js
const PUSH_TYPES = Object.freeze({
  S4_EVENTS: Object.freeze({
    // valida `ce.source` contra o padrão declarado da fonte; teto de itens do lote
    sourcePattern: /…/,      // definir a partir da MEDIÇÃO da ETAPA 0.0
    maxBatch: 100,
  }),
});
```

Mesmo padrão de `readers.js`: congelado, uma entrada por tipo, sem `if` por tipo espalhado.

### 3.2 `mountEmWebhook(app)`

- `OPTIONS /ingest/em/:subdomain/:sourceId` → responde conforme **medido** na ETAPA 0.0 (ecoando a origem permitida).
- `POST` mesma rota, com `express.json({ limit })` **local à rota** (não global — não mudar o parsing do OData), na ordem: resolver tenant pelo `subdomain` → carregar a fonte → recusar se ausente/`disabled`/regime pull → comparar segredo (Diretiva 8) → validar CloudEvent (`specversion`,`id`,`source`,`type`; `ce.source` contra o padrão do registry) → `INSERT` job `INGEST` com `payload = { events: [...] }` → `202`.
- Toda recusa pelo envelope do contrato de erro (nunca stack, nunca texto solto).
- `generatePushCredential(sourceId)` exportada para o handler da action (ETAPA 2.2).

### 3.3 `server.js`

```js
'use strict';
const cds = require('@sap/cds');
const { mountEmWebhook } = require('./connectors/push');
cds.on('bootstrap', (app) => mountEmWebhook(app));
module.exports = cds.server;
```

### Validação da Etapa 3

**Estática:**

- [ ] `grep -n "PUSH_TYPES" srv/connectors/push.js` → registry congelado; `grep -n "mountEmWebhook" srv/server.js srv/connectors/push.js` → definição + montagem
- [ ] `grep -n "timingSafeEqual" srv/connectors/push.js` → 1 (Diretiva 8); `grep -c "normalize(\|INSERT.into(EVENTS" srv/connectors/push.js` → **0** (Diretiva 9: o handler não processa evento)
- [ ] `node --check srv/connectors/push.js srv/server.js`; `npx eslint srv/` exit 0

**Runtime:**

- [ ] Comando: `cds watch` + `curl -i -X OPTIONS localhost:4004/ingest/em/t/s` e `curl -i -X POST … -d '<CloudEvent válido>'`
  Output esperado: `200` com o header de handshake ecoado; `202` no POST com segredo correto e **1 linha** em `Jobs` com `kind='INGEST'`; `401` com segredo errado e **0** job novo.

**Após concluir:** documentar findings.

---

## ETAPA 4 — Mapper `S4_EVENTS` + probe (Complexidade: Média)

**Arquivos:** `srv/connectors/normalize.js`, `srv/connectors/check.js`

### 4.1 Mapper

Entrada em `MAPPERS` (`:219`) para `S4_EVENTS`, com a derivação determinística do §3.4 do PLAN: `ce.type` no padrão `sap.s4.beh.<entidade>.v1.<Entidade>.<Operação>.v1` → `<entidade-minúscula>.<operação-canônica>` (`Created→created`, `Changed→updated`, `Deleted→deleted`); fora do padrão → fallback **`s4.event`**, nunca tipo inventado. Retorno no mesmo shape do `mapAuditlog` (`nativeEventId = ce.id`, `occurredAt = ce.time`, `payloadHash = sha256(stableStringify(ce))`, `normalized` com o vocabulário canônico). Acrescentar os tipos emitidos ao `CANONICAL_TABLE` (é ele que a doc de API e o teste consomem).

### 4.2 Probe

Entrada em `PROBES` (`:107`) para `S4_EVENTS` que verifica **completude de configuração** (fonte tem `connectorType` e credencial emitida) e **não faz chamada externa nenhuma** — o produto não sonda o broker do cliente (P3/TC-CTX-23).

### Validação da Etapa 4

**Estática:**

- [ ] `grep -n "S4_EVENTS" srv/connectors/normalize.js srv/connectors/check.js` → mapper + probe
- [ ] `node test/lib/test-normalize.js && node test/lib/test-source-check.js` → `0 fail` (a paridade `PROBES`×implementados é verificada lá)

**Runtime:** coberto pela bateria da ETAPA 6 (o mapper não tem efeito observável isolado) — declarado para não duplicar harness.

**Após concluir:** documentar findings.

---

## ETAPA 5 — Executor `INGEST` + call sites + allowlist vencida (Complexidade: Alta)

**Arquivos:** `srv/connectors/ingest.js` (NOVO), `srv/connectors/index.js`, `test/lib/test-registry-coverage.js`

### 5.1 Executor

`async function executor(job, ctx, overrides)` no contrato do registry: lê `payload.events`, mapeia por `MAPPERS[source.connectorType]`, insere em `Events` linha a linha com `isUniqueViolation` contando `deduped` (não erro), e fecha com `classifyPending(db, { cds, sourceId, now, logger })`. **Sem watermark e sem `scheduleNext`** (o broker entrega — ADR-0017 §3). Teto de eventos por job por env, registrada na ETAPA 7.

### 5.2 Call sites

```js
// srv/connectors/index.js — dentro de registerAll()
executors.register('INGEST', (job, ctx) => ingest.executor(job, ctx));
```

E `IMPLEMENTED_CONNECTOR_TYPES` passa a ser a **união** `Object.keys(READERS) ∪ Object.keys(PUSH_TYPES)` (§3.3 do PLAN) — mantendo a derivação, nunca uma lista literal.

### 5.3 Vencer a allowlist

Remover a entrada `INGEST` da allowlist de `test/lib/test-registry-coverage.js:55`. Deixá-la faz a própria suíte acusar `allowlist vencida` — é o mecanismo funcionando.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -n "register('INGEST'" srv/connectors/index.js` → 1; `grep -n "INGEST" test/lib/test-registry-coverage.js` → só na lista de registrados, sem allowlist
- [ ] `grep -n "IMPLEMENTED_CONNECTOR_TYPES" srv/connectors/index.js` → união derivada dos dois registries
- [ ] `node test/lib/test-registry-coverage.js` → `0 fail`

**Runtime:**

- [ ] Comando: `node test/integration/test-scan-pipeline.js`
  Output esperado: `0 fail` — inclusive a asserção nominal de executores, que passa a listar `INGEST`.

**Após concluir:** documentar findings.

---

## ETAPA 6 — Bateria discriminadora TC-S4P (Complexidade: Alta)

**Arquivos:** `test/lib/test-push-port.js` (NOVO)

Harness: `cds.test(ROOT)` com sqlite em memória e o CSN real (padrão de `test/lib/test-watchdog.js`), contrato 0/42/FAIL. A UNIQUE de `Events` precisa existir de verdade — TC-S4P-2 depende dela, não de stub.

Casos (IDs estáveis — §5.1 do PLAN): **TC-S4P-1** happy path (202 → job → `Events` com `nativeEventId = ce.id` → Finding com regra ativa); **TC-S4P-2** replay → 202 e 0 linha nova, executor conta `deduped`; **TC-S4P-3** origem inválida (segredo errado / fonte inexistente / `disabled`) → recusa tipada e **nenhum job**; **TC-S4P-4** malformado/lote acima do teto/corpo gigante → `422`/`413`, nenhum job; **TC-S4P-5** handshake; **TC-S4P-6** derivação canônica (padrão + fora do padrão → `s4.event`); **TC-S4P-7** XOR de regime nas três formas; **TC-S4P-8** masking (`GET` não traz hash nem segredo); **TC-S4P-9** estrutural: `scan.js`/`digest.js`/`loop.js` sem diff, `IMPLEMENTED = READERS ∪ PUSH_TYPES`, paridade `PROBES`; **TC-S4P-10** TC-CTX-23 (grep estrutural: `push.js`/`ingest.js` não importam client HTTP nem `destinations`).

Prova por mutação (reverter após cada, conferindo restauração por `git hash-object` — a entrega ainda não está commitada, `git diff` não serve):

| # | Mutação | Caso que TEM de falhar |
|---|---|---|
| M1 | Trocar `timingSafeEqual` por `===` no compare do segredo | caso de timing/segredo do TC-S4P-3 (asserção sobre a função usada) |
| M2 | Remover o `isUniqueViolation` do executor (deixar lançar) | TC-S4P-2 |
| M3 | Comentar `executors.register('INGEST', …)` | TC-S4P-1 (job fica `QUEUED` sem dono) |
| M4 | Trocar o fallback `s4.event` por tipo inventado a partir do `ce.type` cru | TC-S4P-6 |
| M5 | Aceitar `connectorType` fora de `PUSH_TYPES` | TC-S4P-7 |
| M6 | Devolver o `pushCredentialHash` na projeção | TC-S4P-8 |

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c "TC-S4P-" test/lib/test-push-port.js` → ≥10

**Runtime:**

- [ ] Comando: `node test/lib/test-push-port.js` → `≥10 pass, 0 failed`, exit 0
- [ ] Cada mutação M1-M6 → exit 1 apontando o caso esperado; arquivo restaurado byte a byte após cada revert (hash conferido)

---

## ETAPA 7 — Catálogo, contrato de erro, docs de API, requests e parâmetros (Complexidade: Média)

**Arquivos:** `srv/catalog/system-types.v1.json`, `docs/api/00_Contrato_de_Erro.md`, `docs/api/02_Ingestao_e_Fontes.md`, `docs/api/requests/ingestao.http`, `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/ROTEIRO_IMPLEMENTACAO.md`

1. **Catálogo:** tipo `S4HANA` (pt+en em `name`/`description`/`captures` — contrato TC-F7-15) com a fonte `S4_EVENTS` **`available`** (o flip é nesta etapa, junto do conector — TC-F7-12) e, por variante (S/4 privado × cloud), o **pré-requisito de event enablement** — é o custo aceito do ADR-0029 documentado onde o cliente lê (charter §4.5b item 2).
2. **Contrato de erro:** catalogar toda chave nova emitida pelo webhook, na família certa (§6.3 do arquivo).
3. **Doc de API:** seção nova em `02_Ingestao_e_Fontes.md` — endpoint, contrato do CloudEvent, receita de configuração do webhook no Event Mesh do assinante, e o que o produto **não** faz (não assina tópico pelo cliente, não escreve no S/4).
4. **Coleção de requests** (`ingestao.http`): handshake, evento válido, replay, malformado, segredo errado, rotação de credencial — mesma janela, nunca dívida diferida (§6.3 do PROMPT_GUIDE).
5. **Parâmetros:** env nova (teto de eventos por job, limite de corpo) em `ENVIRONMENT_PARAMS.md` com consumidor `arquivo:linha` real.
6. **ROTEIRO §4.5b:** marcar entregue no fecho, com evidência de 1 linha.

### Validação da Etapa 7

**Estática:**

- [ ] `node -e "const c=require('./srv/catalog/system-types.v1.json');const t=c.types.find(x=>x.type==='S4HANA');console.log(JSON.stringify(t.sources))"` → `S4_EVENTS` com `availability: "available"`
- [ ] `node test/lib/test-system-types.js && node test/lib/test-error-contract-sync.js && node test/lib/test-env-registry.js` → `0 fail` nas três
- [ ] `grep -n "ingest/em" docs/api/02_Ingestao_e_Fontes.md docs/api/requests/ingestao.http` → endpoint + requests
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — catálogo, documentação e registro; o caminho de código correspondente já foi exercitado nas ETAPAs 3-6.

---

## ETAPA 8 — Validação consolidada + cadeia no DEV (Complexidade: Alta)

**Arquivos:** somente execução.

Registrar o baseline do HEAD **antes** de atribuir qualquer falha a esta entrega — só contam regressões introduzidas aqui.

**Runtime (obrigatória — porta 3):**

- [ ] `npm test` → sem regressão vs baseline da ETAPA 0; `npm run lint` → exit 0
- [ ] **Deploy DEV** (receitas provadas): conferir o HANA (`cf service mav-context-engine-hana-free`; religar com `cf update-service … -c '{"data":{"serviceStopped":false}}'` se parado), buildar de caminho **sem acento** (`subst Y: <repo>` e `mbt build` de `Y:`), `cf deploy`
- [ ] **Cadeia §5.2 do PLAN** com o broker real: publicar um evento de teste no tópico → `POST` do broker chega ao endpoint (log `202`) → `SELECT KIND,STATUS FROM …_JOBS WHERE KIND='INGEST'` → `QUEUED→COMPLETED` → `SELECT NATIVEEVENTID FROM …_EVENTS WHERE SOURCE_ID=<push>` → `ce.id` → `Notifications` `SENT` com `deliveryId` **real** (L1) → reenviar o mesmo evento e confirmar contagem **estável**. Probe no droplet com `cds.model` linkado **antes** do `connect` (armadilha conhecida); colar os outputs reais na tabela de findings.
- [ ] Duas fontes push no mesmo tenant (`destinationName` NULL nas duas) → conferir §1.2/R7; se o dialeto recusar, registrar finding e aplicar a alternativa do PLAN
- [ ] Ambiente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<NN>` (comando + output esperado + bloqueador); o par NÃO é arquivado com ela aberta

---

## ETAPA 9 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN associado.

> Última etapa, sempre. **Operações git (commit/branch/push/PR/merge) NUNCA são etapa** — são exclusivas do operador humano; o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 9.1 Dívidas resolvidas por este PROMPT

- [ ] Seção-marco própria na RESOLVIDA (o que entrou, contagens de teste, evidência runtime).
- [ ] `grep -in "S4\|push\|Event Mesh" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` — DT pré-existente que esta entrega resolva fecha pelo fluxo `/close-dt` (RESOLVIDA primeiro, depois **remoção** — nunca tachadura).

### 9.2 Dívidas novas residuais

- [ ] CONSOLIDADA (seção dedicada) + PENDENTES (faixa de severidade) no mesmo ato. A guarda de **troca de tipo sob fonte em uso** deixa de ser inerte quando existirem 2 tipos (R4 do [PLAN_CTX_OCP_MOTOR](done/PLAN_CTX_OCP_MOTOR.md)) — avaliar aqui: entra nesta entrega ou vira DT com gatilho explícito.

### 9.3 Arquivamento do par (só com as 3 portas e nenhuma `DT-VALIDATION-RUNTIME-PENDING-*` ativa)

- [ ] Nota de fecho no PLAN (`✅ EXECUTADO E VALIDADO EM RUNTIME` + o que a execução ensinou) e `Status: Executado`.
- [ ] `mv docs/work/PROMPT_CTX_INGESTAO_S4_PUSH.md docs/work/done/` e `mv docs/work/PLAN_CTX_INGESTAO_S4_PUSH.md docs/work/done/`, ajustando os links internos do par (`](../x/` → `](../../x/`; irmãos de `done/` viram diretos).
- [ ] `grep -rln "work/PLAN_CTX_INGESTAO_S4_PUSH\|work/PROMPT_CTX_INGESTAO_S4_PUSH" docs/ srv/ test/ | grep -v "/done/"` → trocar cada hit para `work/done/…`.
- [ ] DoD parcial → **NÃO mover**; nota `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`

### Validação da Etapa 9

- [ ] `ls docs/work/done/PROMPT_CTX_INGESTAO_S4_PUSH.md docs/work/done/PLAN_CTX_INGESTAO_S4_PUSH.md` → presentes; ausentes de `docs/work/`
- [ ] `grep -rln "work/PLAN_CTX_INGESTAO_S4_PUSH" docs/ | grep -v done` → 0
- [ ] Para cada DT nova: presente nos DOIS registries; para cada fechada: 0 ocorrências em `docs/debt/`
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Gatilho medido + re-validação de premissas + smoke do bootstrap (bloqueador) | Média | leitura + 2 smokes |
| 1 | Regime push em `Sources` | Média | `db/schema.cds` |
| 2 | Guards XOR + action de credencial | Alta | `srv/service.js`, `srv/service.cds` |
| 3 | `push.js` (registry + webhook) e `server.js` | Alta | `srv/connectors/push.js`, `srv/server.js` |
| 4 | Mapper `S4_EVENTS` + probe | Média | `srv/connectors/normalize.js`, `check.js` |
| 5 | Executor `INGEST` + call sites + allowlist vencida | Alta | `srv/connectors/ingest.js`, `index.js`, `test-registry-coverage.js` |
| 6 | Bateria TC-S4P-1..10 + mutações M1-M6 | Alta | `test/lib/test-push-port.js` |
| 7 | Catálogo, contrato de erro, docs, requests, params | Média | `srv/catalog/*`, `docs/*` |
| 8 | Validação consolidada + cadeia no DEV com o broker real | Alta | somente execução |
| 9 | Sync de registries de dívida + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9. (4 é independente de 2-3; 5 depende de 3+4; 6 depende de 1-5.)

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0.0 | 🔴 **Alta (bloqueadora, desvio autorizado)** | **O gatilho da frente NÃO disparou.** `cf services` não lista instância de Event Mesh no espaço do DEV (a oferta `enterprise-messaging` plano `default` **está** entitled no marketplace) e não existe S/4 emissor. O PROMPT manda abortar aqui e não escrever código | Sem broker real, o contrato de transporte (handshake, formato do header de credencial, modo de lote, política de reentrega) não pode ser medido — que é o anti-padrão que o §6/R2 do PLAN nomeia | **Desvio explicitamente autorizado pelo operador**, com o escopo declarado: entregue tudo o que não depende do broker; o contrato de transporte segue a especificação pública (Abstract WebHook + CloudEvents 1.0) isolada em **três pontos marcados `MEDIR:`** em `srv/connectors/push.js`; `DT-CTX-EM-CONTRACT-01` aberta com o gatilho de desbloqueio. O par **não** foi arquivado |
| F2 | 0.3 | Info | O smoke do bootstrap precisou de dois ajustes para dizer a verdade: `/main/$metadata` responde **401** sem credencial e **403** com o usuário mockado (falta de role) — nenhum dos dois é "rota perdida" | Uma asserção `=== 200` teria reprovado uma convivência que estava correta | O critério virou "não é 404": `200/401/403` provam que a rota resolve, autentica e autoriza; só `404` significaria que o bootstrap comeu o OData |
| F3 | 5 | 🟠 Média | `TC-OCP-3` exigia `READERS ≡ MAPPERS ≡ IMPLEMENTED` — uma invariante **cega a regime**. Com a porta push, `IMPLEMENTED` passa a ser a união, e a asserção obrigaria toda fonte push a ter um leitor que ela por definição não tem | O guard reprovaria a entrega correta e induziria a "solução" errada (um leitor falso para o push) | Reescrito **por regime**: `MAPPERS ≡ IMPLEMENTED` (todo tipo precisa de normalizador), `READERS ∪ PUSH_TYPES ≡ IMPLEMENTED`, e os dois conjuntos **disjuntos** (uma fonte não é dos dois regimes). `test/lib/test-source-check.js` |
| F4 | 5 | 🟠 Média | `TC-OCP-8` fixava a asserção final em `PLANNED_KINDS_WITHOUT_EXECUTOR.INGEST` — a chave que esta entrega **remove**. O guard morria no dia em que cumprisse o seu propósito | Allowlist esvaziada quebrava o próprio teste que a protege | Generalizado para iterar **toda** entrada (`for (const [kind, dono] of Object.entries(...))`): allowlist vazia satisfaz trivialmente, e entrada nova sem frente dona continua sendo acusada |
| F5 | 6 | 🔴 **Alta** | **Excluir a coluna da projeção também impede a ESCRITA por ela.** `entity Sources as projection on db.Sources excluding { pushCredentialHash }` deixou o `UPDATE(Sources).set({ pushCredentialHash })` da action **descartar o campo em silêncio** | A rotação de credencial respondia com um segredo novo e **não gravava nada**: o segredo antigo continuava valendo e o novo nunca funcionaria — vazamento com aparência de sucesso | A action passou a escrever na **entidade de banco** (`UPDATE('mav.context.Sources')`), com o porquê no comentário. Caso TC-S4P-8 (rotação invalida o anterior **e** o novo é aceito) + mutação M6 provam |
| F6 | 6 | 🟠 Média | **A bateria não exercitava o call site.** A mutação M3 (comentar `executors.register('INGEST', …)`) **não discriminou**: o TC-S4P-1 chamava `ingest.executor` direto, provando o mecanismo e não a ligação | Um `register` esquecido deixaria todo job `INGEST` `QUEUED` sem dono, com a suíte verde — exatamente o "guarda sem call site é gap aberto" do DT_GUIDE §7.1 | `rodarJob` passou a resolver o executor pelo **registry** (`executors.get('INGEST')` após `registerAll()`), como o worker faz. M3 passou a derrubar TC-S4P-1 e TC-S4P-2 |
| F7 | 7 | 🟠 Média | A regra do catálogo "toda fonte `available` tem guia **e receita de destination**" também é cega a regime: fonte push não tem destination a criar | O guard exigiria uma receita inventada — um cadastro que não existe neste regime | Reescrito por regime: push exige `destinationRecipe: null` (e as instruções de webhook vivem na doc de API, onde o segredo gerado cabe); pull segue exigindo receita com `MAV.connectorType` coerente |
| F8 | 7 | Info | O guard anti-túnel do catálogo (`ADR-0029 §5`) reprova **qualquer** menção a "Cloud Connector" no texto — inclusive a minha **negação** ("sem Cloud Connector"), que era argumento de venda | Falso positivo do guard, mas de um guard que é deliberadamente estrito | Texto do catálogo reescrito sem o termo ("sem túnel de rede e sem componente instalado na sua infraestrutura"), que é mais claro para quem não fala jargão SAP. O guard fica estrito — o custo de um falso positivo é menor que o de um falso negativo aqui |
| F9 | 8 | Info | O 500 do webhook nasceu como literal (`code: 'internal_error'`), e o guard de sincronia do contrato de erro acusou: chave documentada sem emissor no catálogo | Código de erro fora do catálogo não é traduzível nem estável para o cliente | Virou builder tipado `pushIngestFailed()` (`srv/lib/errors.js`) com as três traduções, e o contrato de erro ganhou a tabela de status **da porta push** (é o status que decide se o broker reentrega) |
| F10 ✅ **RESOLVIDO** | 8 | 🔴 **Alta** | **Coluna nova não chegava ao container do assinante.** Build, deploy e `cds-mtx upgrade` todos verdes; `SYS.TABLE_COLUMNS` do tenant sem as colunas e o webhook falhando com `invalid column name: $S.CONNECTORTYPE` | Valia para QUALQUER entrega futura que acrescentasse coluna — e nada acusava | **Causa achada nas palavras da própria ferramenta:** o `mbt build` emitia `[WARNING] resources.tgz was not created - tar may have silently failed. Run 'npm add -D tar' as a workaround`. Sem esse arquivo o sidecar não tem de onde tirar DDL (em produção o `getResources` procura **só** ele, e o caminho de compilar do CSN exige extensibilidade, que o produto não usa). `tar` virou devDependency e o `npm run build` passou a terminar em `scripts/check-build-resources.js`, que **derruba o build** nomeando o artefato, para que serve e como resolver. Provado: droplet do sidecar com `resources.tgz` (5869 bytes) e o container do assinante com as duas colunas |
| F11 | 8 | 🔴 **Alta** | **O `scan-recovery` enfileirava SCAN para a fonte PUSH.** A política varre toda fonte `enabled`, e fonte push não tem destination: o job falha para sempre com `Destination 'null' does not exist` | Job em retry eterno por fonte push e ruído permanente no log do worker. Contradiz a P6 do PLAN ("fonte nova não toca o pipeline") — o runtime mostrou que **regime** novo toca o agendador do outro, uma vez | Filtro de regime no `recovery` (`destinationName is not null`) e no hook de primeiro SCAN do service. Caso **TC-S4P-11** + mutação **M7** provam. O TC-S4P-9 deixou de proibir diff em `scan.js` e passou a **fixar a exceção** — `digest.js` e `loop.js` seguem intocados |
| F12 | 8 | Info | O job SCAN órfão criado ANTES da correção do F11 não some sozinho: esgota as tentativas e vira `FAILED` terminal | Duas linhas `SCAN/FAILED` na fonte push do probe — ruído, não defeito | Observado e registrado; a limpeza do probe as removeu. Fonte push criada DEPOIS da correção não gera SCAN nenhum (medido: `SCAN vivo para fonte push: 0`) |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-CTX-EM-CONTRACT-01 | 0.0 | Contrato de transporte do Event Mesh (handshake, header da credencial, modo de lote, política de reentrega) implementado pela especificação pública e **não medido** contra instância real — os 3 pontos estão marcados `MEDIR:` em `srv/connectors/push.js` | 🟠 Média | Gatilho não disparado: não há instância de Event Mesh no DEV, e provisioná-la é ato do operador (ROTEIRO §2). É a única pendência que impede o arquivamento do par |
| ~~DT-CTX-TENANT-DDL-UPGRADE-01~~ | 8 | **Fechada em 2026-08-19** — ver [RESOLVIDA §16](done/DIVIDA_TECNICA_RESOLVIDA.md) | — | Causa (empacotamento silencioso do `resources.tgz`) corrigida e coberta por guarda de build discriminadora |
| ~~DT-VALIDATION-RUNTIME-PENDING-05~~ | 8 | **Fechada em 2026-08-19** — ver [RESOLVIDA §16](done/DIVIDA_TECNICA_RESOLVIDA.md) | — | Cadeia observada no DEV ponta a ponta com o worker real, incluindo o dedupe do replay |

---|---|---|---|---|
| — | — | *(preencher durante a execução)* | — | — |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO (persistência, worker, contrato entre serviços e superfície HTTP com credencial própria)

### Resumo de mudanças (factual)

- `Sources` ganha regime push (`destinationName` nullable, `connectorType`, `pushCredentialHash`) com guard XOR no service e action de rotação de credencial.
- Rota HTTP nova fora do OData (`srv/server.js` + `srv/connectors/push.js`), autenticada por segredo por fonte.
- Executor `INGEST` registrado; `IMPLEMENTED_CONNECTOR_TYPES` passa a ser união de dois registries; allowlist de kinds vencida.
- Mapper e probe `S4_EVENTS`; tipo `S4HANA` `available` no catálogo.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Rota | `POST /ingest/em/:subdomain/:sourceId` | `202` com segredo válido; `401` sem | `curl -i` com e sem o header |
| Job | `Jobs.kind = 'INGEST'` | `QUEUED → COMPLETED` com `attempts = 1` | `SELECT KIND,STATUS,ATTEMPTS FROM <schema>_JOBS WHERE KIND='INGEST'` |
| Linha | `Events.nativeEventId = ce.id` | 1 por CloudEvent, replay não duplica | `SELECT NATIVEEVENTID, COUNT(*) FROM <schema>_EVENTS GROUP BY NATIVEEVENTID HAVING COUNT(*) > 1` → vazio |
| Coluna | `Sources.pushCredentialHash` | Nunca em resposta OData | `GET /main/Sources` e grep pelo nome do campo |
| Registry | `IMPLEMENTED_CONNECTOR_TYPES` | `['AUDITLOG','S4_EVENTS']` | `node -e "console.log(require('./srv/connectors/index.js').IMPLEMENTED_CONNECTOR_TYPES)"` |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| driver hana/sqlite (via cds) | `db.run(INSERT…)` em violação de UNIQUE | erro com `code: 301` (HANA) / `errcode: 1555\|2067` (sqlite) | `srv/lib/errors.js:241-247` |
| express (via `cds.on('bootstrap')`) | `app.post/options` + `express.json({limit})` | middleware local à rota; parsing do OData intocado | medido no smoke da ETAPA 0.3 |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| Broker reentrega o mesmo evento em loop | status de resposta fora do que o broker considera sucesso (medição 0.0 item 4) |
| `Events` duplicados com o mesmo `ce.id` | `isUniqueViolation` não discrimina no dialeto, ou `payloadHash` instável (ordenação do `stableStringify`) |
| Job `INGEST` eterno em `QUEUED` | executor não registrado (call site) ou worker sem o kind na allowlist |
| OData de repente 404 | `express.json` global no bootstrap comendo o corpo do `$batch` |
| `401` com o segredo certo | rotação executada e a subscription do broker não atualizada |

### Comandos de smoke profundo

```bash
# 1) chegada e enfileiramento
cf logs mav-ctx-srv --recent | grep -E "ingest/em|INGEST"
# 2) dedupe do replay (droplet, cds.model linkado antes do connect)
SELECT NATIVEEVENTID, COUNT(*) FROM <schema>_EVENTS GROUP BY NATIVEEVENTID HAVING COUNT(*) > 1;
# 3) nenhuma escrita a sistema conectado (TC-CTX-23)
grep -rnE "executeHttpRequest|axios|fetch\(" srv/connectors/push.js srv/connectors/ingest.js
```

### Cobertura runtime conhecida

- **Suíte default:** TC-S4P-1..10 (`test/lib/test-push-port.js`) cobre happy path, replay, recusas, handshake, derivação, XOR, masking e os invariantes estruturais.
- **Opt-in / E2E:** cadeia da ETAPA 8 com o broker real do assinante.
- **Smoke manual obrigatório:** rotação de credencial com a subscription ativa (o broker precisa ser reconfigurado — é o único passo que sai do produto).
