# PROMPT — F8a: medição completa, tier real no caminho de escrita e upgrade sem reprovisionar

**Ref:** [PLAN_CTX_GTM_STORE.md](PLAN_CTX_GTM_STORE.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); implementação de referência do padrão de leitura do provider: `srv/lib/platform-reader.js:123-137` (usada por `srv/lib/retention.js:262`); padrão de contador: `srv/lib/extract/exporter.js:418` e `srv/connectors/archive.js:375`; [ADR-0021](../../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md), [ADR-0018](../../architecture/adr/ADR-0018-auditoria-via-cap-audit-logging.md), [04_Extracao_e_Evidencia.md §10](../../api/04_Extracao_e_Evidencia.md).
**Pré-requisito:** F6b integrada ([PROMPT_CTX_ARQUIVO_RETENCAO](PROMPT_CTX_ARQUIVO_RETENCAO.md) — `bumpCounter` exportado e com 2º consumidor; `job-queue.js` normalizando `payload`). Verificar na ETAPA 0.
**Resultado:** um tenant `FREE` com 1 fonte recebe `409 tier_limit_exceeded` ao tentar a 2ª e passa a aceitá-la depois de `UPDATE ... SET plan='STANDARD'`, sem deploy, sem re-subscribe e sem tocar no container; `PATCH scanEveryMinutes=30` é recusado no `FREE` (piso 60) e aceito no `STANDARD` (piso 15); `SELECT period, metric, value FROM MAV_CONTEXT_CONSUMPTIONCOUNTERS` mostra **5** métricas com valor > 0 (`exportRuns`, `storageBytes`, `scanRuns`, `ingestedEvents`, `auditRecords`).
**Status (2026-08-19):** concluído — ETAPAs 0–10 + fechamento da `DT-VALIDATION-RUNTIME-PENDING-05` no mesmo dia (as 5 métricas com valor real em produção; ver FINDINGS F6/F7 e a RESOLVIDA §17).

> **Criticidade: CRÍTICO** (caminho de escrita com decisão por tenant + contadores que alimentam fatura + leitura cruzando a fronteira provider↔tenant). A seção `ATALHO DE VALIDAÇÃO PROFUNDA` ao final permanece.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; a referência estrutural do acesso ao provider é `srv/lib/platform-reader.js:123-137`, e a do contador é `srv/lib/extract/exporter.js:418`.
2. **Zero breaking changes** — Env vars, APIs e comportamento atual preservados como fallback; tenant sem linha em `Tenants` continua funcionando, com WARN e nunca em erro. *(Redação original dizia "cai em `FREE`" — **corrigido na execução**: cair no tier mais restritivo é fail-closed disfarçado e bloquearia cliente pagante. Plano desconhecido ⇒ nenhum limite comercial. Ver finding F3.)*
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em **2026-08-19**; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, tabela, módulo `require()`ado, env var ou recurso externo citado tem existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — API de framework prescrita fora do padrão já provado no repo exige smoke descartável antes de entrar em caminho de produção. Vale em cheio para o observador do `audit-log` (ETAPA 0.3).
7. **Contrato de retorno de lib externa** — O serviço de auditoria do `@cap-js/audit-logging` **é um `cds.Service` e já registra o próprio `before("*")`**, o que prova que a cadeia de handlers é composta (e é onde o tenant da emissão está disponível):

   ```js
   // node_modules/@cap-js/audit-logging/srv/service.js:3-13
   module.exports = class AuditLogService extends cds.Service {
     async init() {
       this.before("*", (req) => {
         const { tenant, user, timestamp } = cds.context;
         req.data.uuid ??= cds.utils.uuid();
         if (!("tenant" in req.data)) req.data.tenant = tenant;
   ```

   Consequências que controlam fluxo: (a) um `before('*')` registrado por nós **compõe** com o do plugin, não o substitui; (b) o serviço é **outboxed** (`await super.init()` chama o `OutboxService`), então o handler dispara no ato da **emissão** — que é exatamente o volume a medir; (c) `cds.context.tenant` é a fonte do tenant, nunca um parâmetro nosso.
8. **Fail-open é decisão, não defeito** — Falha ao resolver o plano **deixa a escrita passar** com WARN (PLAN §3.3). Nunca "corrigir" para recusar: bloquear cliente pagante por indisponibilidade do provider é o dano maior. `TC-GTM-6` é o guardião dessa decisão.
9. **Contador mede quantidade física, nunca preço** — `scanRuns`/`ingestedEvents`/`auditRecords` gravam o que aconteceu. Peso, conversão em crédito e teto são da F8b (ADR-0021); nenhuma aritmética comercial entra nesta entrega.
10. **Cache sempre com TTL e sempre com chave de tenant** — Cache global sem tenant vaza o tier de um cliente para outro (`TC-GTM-7`); cache sem expiração serve limite velho para sempre (`TC-GTM-8`). As duas coisas quebram em silêncio.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada** — validação runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador. Ambiente genuinamente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador; o par não é arquivado com ela aberta.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

O produto é vendido por tier e não cobra por isso: `MAX_SOURCES` e `MIN_SCAN_MINUTES` existem no registry fechado desde a F1 (`srv/lib/tenant-settings-registry.js:14-15`) e **nunca ganharam consumidor** — há até o marcador `PENDENTE-CONSUMIDOR(F8)` com a linha do call site já rascunhada em `srv/service.js:569-573`. O `plan` da assinatura é gravado literal `'FREE'` no subscribe (`mtx/sidecar/lib/platform.js:64-66`), nunca muda, e só o **worker** o lê (para a retenção). No caminho de escrita o tier simplesmente não existe.

Do lado da medição, `ConsumptionCounters` tem 2 das 5 métricas que o master §167 pede — faltam varreduras, eventos normalizados e o repasse do `AUDIT_TRAIL` (P15), que é item de fatura.

Esta entrega é a **fundação medida** do comercial. A camada de crédito da ADR-0021 (pesos versionados, saldo, teto, degradação) é a F8b e consome estes contadores — por isso aqui não entra nenhuma aritmética de preço. O que entra de limite é só o que a própria ADR autoriza: a **cota do tier gratuito** (o funil) e, em plano pago, um **trilho de segurança ajustável por tenant** — decisão do operador registrada no PLAN §3.2.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura (a 0.3 cria e apaga um probe descartável).

PLAN e PROMPT redigidos em **2026-08-19**. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisito F6b

```bash
grep -n "payload: candidate.payload == null ? null : String(candidate.payload)" srv/lib/job-queue.js
grep -n "bumpCounter" srv/lib/extract/exporter.js | tail -2
git diff HEAD -- srv/lib/job-queue.js | grep -q . && echo "WORKING TREE DIVERGE DE HEAD"
```

- (1) e (2) **precisam casar** — são o que a F6b deixou pronto. Não casando: **ABORTAR** (a premissa caiu).
- (3) divergir de HEAD é **esperado e não é motivo de abortar**: a F6b foi entregue e ainda não foi commitada (git é ato exclusivo do operador). Registrar `DT-GIT-PREREQ-F6B` (Alta) na tabela de findings **apenas se** a divergência incluir os trechos acima, e seguir.

### 0.2 Ancoragem no alvo

- [ ] `ls srv/lib/tenant-plan.js` → **não existe** (é criado na ETAPA 1).
- [ ] `grep -n "MAX_SOURCES\|MIN_SCAN_MINUTES" srv/lib/tenant-settings-registry.js` → linhas 14-15 e 38 (declaração + `TIER_DEFAULTS.STANDARD`).
- [ ] `grep -rn "MAX_SOURCES\|MIN_SCAN_MINUTES" srv/service.js srv/connectors/ mtx/` → **0** (confirma a ausência de consumidor que esta entrega fecha).
- [ ] `grep -n "PENDENTE-CONSUMIDOR(F8)" srv/service.js` → 1 linha (o marcador que morre na ETAPA 3).
- [ ] `grep -n "const floor = SCAN_FLOOR_MINUTES;" srv/service.js` → 1 linha (âncora do call site).
- [ ] `grep -n "'FREE', ?, 'ONBOARDING'" mtx/sidecar/lib/platform.js` → 1 linha (o literal que sai na ETAPA 6).
- [ ] `grep -c "tier_limit_exceeded" srv/lib/errors.js` → **0** (chave nova).
- [ ] `grep -c "scanRuns\|ingestedEvents\|auditRecords" srv/` → **0** (métricas novas).
- [ ] `grep -n "listActiveTenants" srv/lib/platform-reader.js` → função existente. A ETAPA 1 **acrescenta** `readTenant(tenantId)` ao mesmo módulo (finding F2) — **não** criar segundo caminho de acesso ao provider.
- [ ] `grep -n "audit-logging" package.json` → dependência presente.

### 0.3 Medição bloqueadora — o observador do `audit-log` compõe?

O PLAN §3.5 depende de um `before('*')` nosso disparar junto com o do plugin. **Medir, não supor** — probe descartável, local, sem deploy:

```bash
node -e "
const cds = require('@sap/cds');
(async () => {
  const audit = await cds.connect.to('audit-log');
  let n = 0;
  audit.before('*', () => { n++; });
  await audit.log('SensitiveDataRead', { data_subjects: [], attributes: [] });
  console.log('HANDLER_DISPAROU=' + n);
})().catch(e => console.log('PROBE_ERRO ' + e.message));
"
```

- `HANDLER_DISPAROU=1` → seguir com a ETAPA 5 como desenhada.
- `HANDLER_DISPAROU=0` ou erro → **a ETAPA 5 não é executada**: registrar `DT-CTX-AUDIT-METERING-01` (Média) nomeando o mecanismo que falta e o que foi medido, entregar as 4 métricas restantes e ajustar o `Resultado` deste PROMPT de 5 para 4 métricas. **Não estimar volume por aproximação** — número aproximado em fatura é pior que número ausente.

**Runtime:** a 0.3 É a validação runtime desta etapa; o restante é leitura. Apagar o probe ao final.

---

## ETAPA 1 — `srv/lib/tenant-plan.js` (Complexidade: Média)

**Arquivos:** `srv/lib/tenant-plan.js` (NOVO), `srv/lib/platform-reader.js` (acréscimo de `readTenant` — finding F2)

Resolver o tier do tenant a partir da **única** fonte de verdade (`Tenants.plan`, container do provider), com cache curto e fail-open.

### 1.1 Superfície pública mínima

Exportar **somente** `limitsFor` e `resolvePlan` (invariante 11 — nada sem call site nesta entrega) e, para os testes, um `__test` com `clearCache`/`setReader` no molde já usado no repo (`grep -n "__test" srv/lib/*.js` para copiar a convenção vigente).

### 1.2 Implementação

```js
// Cache POR TENANT, com TTL absoluto (Diretiva 10). Nunca invalidação por
// evento: não existe canal entre o sidecar e o srv, e inventar um seria
// mecanismo novo sem consumidor.
const TTL_MS = () => readPositiveIntEnv('TENANT_PLAN_TTL_SECONDS', 60) * 1000;
const cache = new Map();   // tenantId -> { plan, expiresAt }

async function resolvePlan(tenantId, { logger = console, now = Date.now() } = {}) {
  if (!tenantId) return 'FREE';
  const hit = cache.get(tenantId);
  if (hit && hit.expiresAt > now) return hit.plan;
  let plan = 'FREE';
  try {
    // `readTenant` é acrescentado ao leitor JÁ existente (finding F2 da ETAPA 0):
    // `listActiveTenants` filtra STATUS='ACTIVE' e varre a frota inteira — errado
    // nas duas pontas para uma consulta por chave no caminho de escrita.
    const linha = await platformReader().readTenant(tenantId);
    if (linha?.plan) plan = linha.plan;
    else logger.warn?.(`[tenant-plan] tenant ${tenantId} sem linha em Tenants — tratando como FREE`);
  } catch (e) {
    // FAIL-OPEN (PLAN §3.3, Diretiva 8): o guard não recusa por defeito de infra.
    logger.warn?.(`[tenant-plan] plano indisponível para ${tenantId} (${e.message}) — seguindo como FREE, escrita NÃO é bloqueada`);
  }
  cache.set(tenantId, { plan, expiresAt: now + TTL_MS() });
  return plan;
}

async function limitsFor(tenantId, ctx = {}) {
  const plan = await resolvePlan(tenantId, ctx);
  const d = defaultsForTier(plan in TIER_DEFAULTS ? plan : 'FREE');
  return {
    plan,
    maxSources:      clampSetting('MAX_SOURCES',      d.MAX_SOURCES,      plan, ctx.logger),
    minScanMinutes:  clampSetting('MIN_SCAN_MINUTES', d.MIN_SCAN_MINUTES, plan, ctx.logger),
  };
}
```

> `defaultsForTier` devolve **strings** (contrato do registry — o valor vira `TenantSettings.paramValue`); `clampSetting` já converte. Não reimplementar conversão aqui.
> Override por tenant (`TenantSettings`) entra pelo mesmo caminho da retenção — se `listTenantSettings` trouxer o knob, ele tem precedência sobre o default do tier, com o mesmo clamp. Reusar, não duplicar.

### Validação da Etapa 1

**Estática:**

- [ ] `node --check srv/lib/tenant-plan.js` sem erros
- [ ] `grep -c "module.exports" srv/lib/tenant-plan.js` → 1, exportando **só** `resolvePlan`, `limitsFor` e `__test`
- [ ] `grep -n "new Map()" srv/lib/tenant-plan.js` → cache presente; `grep -n "expiresAt" srv/lib/tenant-plan.js` → TTL presente

**Runtime:** n/a (only static) — o módulo só ganha caminho observável quando os call sites da ETAPA 3 o chamarem; a prova de comportamento é a bateria da ETAPA 7.

---

## ETAPA 2 — Chave de erro `tier_limit_exceeded` (Complexidade: Baixa)

**Arquivos:** `srv/lib/errors.js`, `_i18n/messages.properties`, `_i18n/messages_en.properties`, `_i18n/messages_pt.properties`, `docs/api/00_Contrato_de_Erro.md`

Os quatro arquivos mudam **na mesma etapa** — `test/lib/test-error-contract-sync.js` reprova qualquer um sozinho.

### 2.1 Catálogo

```js
// srv/lib/errors.js — no bloco de guard-rails de escrita
tier_limit_exceeded: "Your {plan} plan allows up to {limit} {resource}. Remove one, or upgrade the plan to add more.",
```

```js
function tierLimitExceeded(resource, limit, plan) {
  return buildError('tier_limit_exceeded', 409, { resource, limit, plan });
}
```

`409`, e **não** o `quota_exceeded` (429) existente: aquele diz *"Try again in the next cycle"*, verdade para execuções por dia e mentira para limite de cadastro — o próximo ciclo não libera nada. Mesmo critério que separou `source_check_timeout` de `source_check_read_failed`: a reação do cliente é outra.

### 2.2 i18n e contrato

- Os 3 bundles ganham a chave (inglês é o canônico — ADR-0032; `pt` traduz).
- `docs/api/00_Contrato_de_Erro.md` §6: linha na tabela com status e params `{plan}`, `{limit}`, `{resource}`.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "tier_limit_exceeded" srv/lib/errors.js _i18n/messages.properties _i18n/messages_en.properties _i18n/messages_pt.properties docs/api/00_Contrato_de_Erro.md` → ≥1 em **cada**
- [ ] `node test/lib/test-error-contract-sync.js` → `OK — nenhum caso falhou`
- [ ] `node test/lib/test-i18n-content.js && node test/lib/test-messages.js` → 0 fail

**Runtime:** n/a (only static) — a chave só é emitida com o call site da ETAPA 3; a emissão real é provada em TC-GTM-1.

---

## ETAPA 3 — Os dois call sites em `srv/service.js` (Complexidade: Média)

**Arquivos:** `srv/service.js`

### 3.1 Piso de cadência por tier

```js
// ANTES (srv/service.js:569-574)
    // PENDENTE-CONSUMIDOR(F8): piso por TIER (`MIN_SCAN_MINUTES` de TenantSettings, …)
    // const floor = Math.max(SCAN_FLOOR_MINUTES, await tierFloorFor(req.tenant));
    const floor = SCAN_FLOOR_MINUTES;
// DEPOIS
    // O piso ABSOLUTO do produto continua sendo o limite inferior de qualquer
    // tier: o plano pode ser mais restritivo, nunca mais permissivo (TC-GTM-5).
    const { minScanMinutes } = await limitsFor(req.tenant, { logger: LOG });
    const floor = Math.max(SCAN_FLOOR_MINUTES, minScanMinutes);
```

O marcador `PENDENTE-CONSUMIDOR(F8)` **sai** — a dívida que ele anotava está paga.

### 3.2 Cota de fontes

No `before('CREATE', Sources)` (`srv/service.js:488`), **depois** dos guards de forma e **antes** de qualquer escrita:

```js
const { plan, maxSources } = await limitsFor(req.tenant, { logger: LOG });
const [{ n }] = await cds.tx(req).run(SELECT.from(Sources).columns('count(*) as n'));
// Lote conta: CREATE em array cria N linhas numa transação — contar 1 deixaria o
// limite ser furado por payload em lote (mesma lição do TC-GRD-14c).
const entrando = Array.isArray(req.data) ? req.data.length : 1;
if (Number(n) + entrando > maxSources) {
  return req.reject(tierLimitExceeded('sources', maxSources, plan));
}
```

Aplica-se **só a `CREATE`** — `UPDATE` não muda a contagem, e recusar edição de fonte existente por causa de um limite de cadastro puniria o cliente por um estado que ele já tem.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "PENDENTE-CONSUMIDOR(F8)" srv/service.js` → **0**
- [ ] `grep -n "limitsFor" srv/service.js` → **2** call sites (cadência e cota)
- [ ] `grep -n "tierLimitExceeded" srv/service.js` → 1
- [ ] `node --check srv/service.js && npx cds compile srv/ --to sql > /dev/null` sem erros

**Runtime:**

- [ ] Comando: `node test/integration/test-cud-guardrails.js`
  Output esperado: `OK — 19 caso(s), nenhum falhou` (18 atuais + o caso que a ETAPA 7 acrescenta lá, se for o arquivo escolhido) **ou** a contagem atual sem regressão, com o erro tipado aparecendo em TC-GTM-1 na ETAPA 7.

---

## ETAPA 4 — Contadores de varredura e ingestão (Complexidade: Baixa)

**Arquivos:** `srv/connectors/scan.js`

Depois do `UPDATE` do watermark e **antes** do log de fecho (`srv/connectors/scan.js:232-241`):

```js
const periodo = new Date(nowMs).toISOString().slice(0, 7);
await bumpCounter(db, cds, { period: periodo, metric: 'scanRuns',       delta: 1,        logger });
await bumpCounter(db, cds, { period: periodo, metric: 'ingestedEvents', delta: inserted, logger });
```

`inserted`, **nunca** `total`: duplicata deduplicada não é evento ingerido, e cobrá-la seria cobrar pelo overlap que o próprio produto escolhe fazer (TC-GTM-9 é o discriminador).

Atualizar o comentário de `ConsumptionCounters` em `db/schema.cds` que enumera `'exportRuns' | 'storageBytes'` para as métricas vigentes — é documentação, **não** DDL (nenhuma migration nasce aqui).

### Validação da Etapa 4

**Estática:**

- [ ] `grep -n "scanRuns\|ingestedEvents" srv/connectors/scan.js` → 2 linhas
- [ ] `grep -n "delta: inserted" srv/connectors/scan.js` → 1 (não `total`)
- [ ] `node --check srv/connectors/scan.js`

**Runtime:**

- [ ] Comando: `node test/integration/test-scan-pipeline.js`
  Output esperado: suíte verde, sem regressão vs baseline.

---

## ETAPA 5 — Repasse do `AUDIT_TRAIL` (Complexidade: Média — condicionada à ETAPA 0.3)

**Arquivos:** `srv/service.js`

Só executar se a 0.3 devolveu `HANDLER_DISPAROU=1`.

```js
// No init do serviço, UMA vez (não por requisição):
const audit = await cds.connect.to('audit-log');
audit.before('*', () => {
  const ctx = cds.context;
  if (!ctx) return;                          // emissão fora de requisição: não é volume do cliente
  ctx._auditTally = (ctx._auditTally || 0) + 1;
});
this.on('*', async (req, next) => {
  const r = await next();
  // UMA escrita por requisição, não uma por registro (PLAN §3.5).
  const n = cds.context?._auditTally;
  if (n) await bumpCounter(cds.tx(req), cds, { period: new Date().toISOString().slice(0, 7), metric: 'auditRecords', delta: n, logger: LOG });
  return r;
});
```

> O ponto exato onde pendurar o fecho (`on('*')` × `req.on('succeeded')`) é decisão de implementação a **medir com o probe da 0.3 estendido**: o que não pode acontecer é (a) contar requisição que falhou, (b) contar duas vezes a mesma requisição, (c) `bumpCounter` fora do contexto de tenant. Escolher a forma que satisfaz as três e registrar em 1 linha de comentário qual foi medida.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -n "auditRecords" srv/service.js` → 1 emissor
- [ ] `grep -c "connect.to('audit-log')" srv/service.js` → 1 (uma vez, no init)

**Runtime:**

- [ ] Comando: `node test/lib/test-tenant-plan.js` (caso TC-GTM-10)
  Output esperado: `auditRecords` incrementado **uma** vez com o total da requisição; requisição que falha não incrementa.

---

## ETAPA 6 — Plano na assinatura e `setPlan` (Complexidade: Alta — contém medição em runtime)

**Arquivos:** `mtx/sidecar/lib/platform.js`, `mtx/sidecar/lib/lifecycle.js`

### 6.1 `setPlan` idempotente

```js
async function setPlan(db, tenantId, plan, now) {
  // Plano desconhecido é RECUSADO, não normalizado: normalizar em silêncio
  // esconderia um plano criado no cockpit e não refletido no produto.
  // Só escreve (e só registra trilha) quando o valor MUDA.
}
```

O `INSERT` de `upsertOnSubscribe` (`mtx/sidecar/lib/platform.js:61-67`) deixa de embutir `'FREE'`: o plano vira parâmetro com `'FREE'` como default do chamador.

### 6.2 Medir o campo do plano no callback (não supor)

O handler lê hoje só `subscribedTenantId`/`subscribedSubdomain`/`eventType` (`mtx/sidecar/lib/lifecycle.js:56-64`). Instrumentar **uma vez**:

```js
await platform.log(db, tenant, 'subscription-payload-keys', 'OK', JSON.stringify(Object.keys(req.data || {})).slice(0, 1000), now);
```

Depois: `mbt build` + `cf deploy`, disparar o `PATCH .../subscriptions` do [runbook §5.0a](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md) e **ler** a linha:

```sql
SELECT step, detail, at FROM "<schema-provider>".MAV_CONTEXT_PLATFORM_PROVISIONINGLOG
 WHERE step = 'subscription-payload-keys' ORDER BY at DESC;
```

- Campo de plano presente → ligar `setPlan` ao callback e provar o caminho (1) do PLAN §3.4.
- Ausente → **não inventar nome**: manter só o caminho (2) (ato do operador, documentado no runbook) e registrar `DT-CTX-PLAN-CALLBACK-01` (Média) com o gatilho conferível. A entrega **não** fica parcial por isso — o efeito (upgrade sem reprovisionar) está completo pelo caminho (2).

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c "'FREE', ?, 'ONBOARDING'" mtx/sidecar/lib/platform.js` → **0** (literal removido)
- [ ] `grep -n "function setPlan" mtx/sidecar/lib/platform.js` → 1
- [ ] `node --check mtx/sidecar/lib/platform.js mtx/sidecar/lib/lifecycle.js`

**Runtime:**

- [ ] Comando: o `SELECT` acima após o `PATCH` de assinatura
  Output esperado (**concreto**): uma linha `subscription-payload-keys` com a lista real de chaves do payload — e a decisão (1) ou (2) registrada na tabela de findings citando essa lista.

---

## ETAPA 7 — Bateria discriminadora + mutações (Complexidade: Alta)

**Arquivos:** `test/lib/test-tenant-plan.js` (NOVO), `test/integration/test-cud-guardrails.js` (casos de cota)

14 casos `TC-GTM-1..14` conforme o PLAN §5.1. O stub do leitor de plataforma é injetado por `__test.setReader` — **nunca** monkey-patch de `require`.

| # | Mutação (reverter após cada, conferindo por `git hash-object`) | Caso que TEM de falhar |
|---|---|---|
| M1 | Remover o `Math.max` do piso (`const floor = minScanMinutes`) | `TC-GTM-5` |
| M2 | Contar `1` em vez de `req.data.length` no lote | `TC-GTM-3` |
| M3 | Cache com chave fixa (sem tenant) | `TC-GTM-7` |
| M4 | `delta: total` em vez de `delta: inserted` | `TC-GTM-9` |
| M5 | `catch` do `resolvePlan` recusando (fail-closed) | `TC-GTM-6` |

### Validação da Etapa 7

**Estática:**

- [ ] `grep -c "TC-GTM-" test/lib/test-tenant-plan.js test/integration/test-cud-guardrails.js` → 14 casos no total

**Runtime:**

- [ ] Comando: `node test/lib/test-tenant-plan.js` → `OK — N caso(s), nenhum falhou`, exit 0
- [ ] Cada mutação M1–M5 produz exit 1 apontando **exatamente** o caso esperado; arquivo restaurado byte a byte após cada revert (conferir por `git hash-object`, não por `git diff` — a entrega ainda não foi commitada)

---

## ETAPA 8 — Parâmetros e documentação (Complexidade: Baixa)

**Arquivos:** `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/api/02_Ingestao_e_Fontes.md`, `docs/api/requests/ingestao.http`, `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md`, `docs/api/04_Extracao_e_Evidencia.md`

1. `TENANT_PLAN_TTL_SECONDS` (60 s) na tabela OWNED, com consumidor `arquivo:linha` real.
2. `02_Ingestao_e_Fontes.md`: seção "Limites por plano" — o que o tier decide (cota de fontes, piso de cadência), o que **não** decide (preço — F8b/ADR-0021), o comportamento em indisponibilidade (fail-open) e a janela do cache.
3. `ingestao.http`: bloco da recusa por cota (`409 tier_limit_exceeded`) e o mesmo request passando após upgrade.
4. Runbook: tabela de tiers atualizada com `MAX_SOURCES`/`MIN_SCAN_MINUTES` **com efeito**, e a **receita de upgrade** (SQL do caminho (2), ou o callback se a ETAPA 6 o provou).
5. `04_Extracao_e_Evidencia.md` §10: as 5 métricas de `ConsumptionCounters` (hoje o doc só descreve as 2 antigas).

### Validação da Etapa 8

**Estática:**

- [ ] `node test/lib/test-env-registry.js` → 0 fail
- [ ] `grep -n "tier_limit_exceeded" docs/api/requests/ingestao.http` → presente
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação e registro.

---

## ETAPA 9 — Validação consolidada + cadeia no DEV (Complexidade: Alta)

**Arquivos:** somente execução.

Registrar o baseline do HEAD **antes** de atribuir qualquer falha a esta entrega.

- [ ] `npm test` → sem regressão vs baseline (**44** suítes antes desta entrega; +1 com `test-tenant-plan.js`)
- [ ] `npm run lint` → 0 erros (baseline: 5 warnings)
- [ ] **Deploy DEV** e **cadeia §5.2 do PLAN**, com os 6 elos e output real: recusa por cota → `SELECT plan` no provider → upgrade → mesma requisição aceita → nenhum restage de container → 5 métricas em `ConsumptionCounters`.
- [ ] O tenant de DEV tem **1 fonte real** e `MAX_SOURCES` FREE = 1: o cenário de recusa é observável sem semear nada; o material que for semeado é **removido**, e o `plan` do tenant volta ao valor de origem ao final (R6 do PLAN).
- [ ] Impossível no ambiente → `DT-VALIDATION-RUNTIME-PENDING-<NN>` (comando + output esperado + bloqueador).

---

## ETAPA 10 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** registries de dívida + este par.

> Última etapa, sempre. **Operações git NUNCA são etapa** — exclusivas do operador humano.

- [ ] DT pré-existente resolvida por esta entrega → fluxo `/close-dt` (RESOLVIDA primeiro; remover, nunca tachar). Conferir: `grep -in "tier\|quota\|metering\|plan\b" docs/debt/*.md`.
- [ ] DTs novas (`DT-CTX-AUDIT-METERING-01`, `DT-CTX-PLAN-CALLBACK-01`, `DT-GIT-PREREQ-F6B` — as que a execução tiver aberto) → CONSOLIDADA + PENDENTES no mesmo ato.
- [ ] 3 portas + nenhuma `DT-VALIDATION-RUNTIME-PENDING-*` ativa → nota de fecho no PLAN (`Status: Executado`), `mv` do par para `done/` com ajuste de links (`](../../x/` → `](../../../x/`; irmão do par vira link local), links cruzados re-apontados, `npm run gen:index && npm run lint:docs` → exit 0. Senão: nota `**Status:** parcial — <falta>. Move após <gatilho>.`
- [ ] Atualizar o §8 do master: F8a passa a **executada**, com 1 linha de evidência; a linha da **F8b** (`PLAN_CTX_CREDITO_CONSUMO`) permanece como próxima frente.

**Runtime:** n/a (only static) — registries e arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas + medição do observador de auditoria (bloqueador) | Baixa | somente leitura |
| 1 | `tenant-plan.js`: resolução de tier com cache e fail-open | Média | `srv/lib/tenant-plan.js` |
| 2 | Chave `tier_limit_exceeded` + i18n + contrato de erro | Baixa | `srv/lib/errors.js`, `_i18n/*`, `docs/api/00_*` |
| 3 | Os dois call sites (cota e piso de cadência) | Média | `srv/service.js` |
| 4 | Contadores `scanRuns`/`ingestedEvents` | Baixa | `srv/connectors/scan.js` |
| 5 | Contador `auditRecords` (condicionada à 0.3) | Média | `srv/service.js` |
| 6 | `setPlan` + plano na assinatura (com medição em runtime) | Alta | `mtx/sidecar/lib/*` |
| 7 | Bateria TC-GTM-1..14 + mutações M1–M5 | Alta | `test/lib/test-tenant-plan.js`, `test/integration/*` |
| 8 | Parâmetros e documentação | Baixa | `docs/**` |
| 9 | Validação consolidada + cadeia no DEV | Alta | somente execução |
| 10 | Sync de registries de dívida + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10. As ETAPAs **4** e **6** são independentes entre si e das 1–3; a **5** depende só da 0.3; a **7** depende de 1–6.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0.1 | Info | O pré-requisito F6b **está integrado na main**: `git log --oneline -1 -- srv/lib/job-queue.js` → `02a52e1` (o operador commitou entre as duas frentes) e `git diff HEAD` do arquivo é vazio | Nenhum — `DT-GIT-PREREQ-F6B` **não** é aberta | Nada a fazer; a ressalva do PROMPT sobre working tree divergente ficou sem objeto |
| F2 | 0.2 | Média | **Âncora morta:** o PROMPT (ETAPA 1.2) prescrevia `platformReader().listTenants()`. A função não existe — a real é `listActiveTenants()` (`srv/lib/platform-reader.js:99`), que (a) **filtra `STATUS = 'ACTIVE'`** e (b) devolve a **frota inteira**, o que faria uma varredura completa por requisição de escrita | Tenant em grace (`INACTIVE`) cairia em FREE em silêncio; custo O(frota) por escrita | Acrescentar `readTenant(tenantId)` ao **mesmo** leitor (uma linha por chave, aliases quotados, sem filtro de status) e usá-lo no `resolvePlan` — nenhum segundo caminho de acesso ao provider nasce |
| F3 | 3 | **Alta** | O fallback desenhado no PLAN (§3.3) e neste PROMPT (Diretiva 2) era "plano indisponível ⇒ trata como `FREE`". Isso **é fail-closed disfarçado**: `FREE` tem `MAX_SOURCES = 1`, então provider fora (ou tenant sem linha) passaria a **recusar** a 2ª fonte de um cliente `STANDARD` — o dano exato que a decisão de fail-open proíbe. Medido pela queda de TC-GRD-12/14a/14b, que criam 2+ fontes num ambiente sem `platform-db` | Cliente pagante bloqueado por indisponibilidade do provider, com mensagem que culpa o plano dele | `resolvePlan` passa a devolver `null` para plano **desconhecido** (≠ gratuito) e `limitsFor` devolve `{conhecido:false, maxSources:null, minScanMinutes:0}` — sem cota e sem piso de tier, valendo só os invariantes absolutos do produto (`srv/lib/tenant-plan.js`, guarda no call site em `srv/service.js`). Efeito colateral bom: as suítes existentes voltaram a passar sem fixture nova (18/18), porque em teste não há plataforma |
| F4 | 7 | Média | No harness local (`cds.test`) `req.tenant` é `undefined` — medido com probe. Sem tenant não há assinatura, logo não há plano nem limite comercial: os casos de cota precisaram de `srv.tx({tenant})` para existirem | Sem isso os 6 casos de cota passavam vazios (nada era exercitado) | `asT` (tx com tenant `t-gtm`) nos casos F8a de `test/integration/test-cud-guardrails.js`; os demais casos da suíte seguem sem tenant e continuam provando o fail-open |
| F6 | 9→fecho da DT | **Alta** | **O desenho da ETAPA 5 nunca contaria em produção** — reproduzido em sqlite com o servidor completo: o `audit-log` do projeto é **outboxed** (`outbox: true` no `cds.requires`), então a emissão só atravessa os handlers no **flush pós-commit**; o `after('*')` do MainService (que roda antes do commit) lia o tally sempre em zero e o incremento caía num contexto que ninguém mais lê. O probe da ETAPA 0.3 não pegou porque rodou fora do projeto (sem outbox — `OUTBOXED=false`) | `auditRecords` eternamente zerado em produção, em silêncio — a métrica do repasse P15 nasceria morta | Gravação movida para o **próprio observador**, agregada por contexto via `setImmediate` (emissões da mesma requisição flusham juntas; uma escrita por requisição) com `cds.tx({tenant})` própria; `after('*')` removido. Provado por **TC-GTM-10b** (integração, servidor real: 3 emissões → +3 numa escrita; +1 na requisição seguinte; emissão sem tenant não conta), discriminado pela mutação **M6** (flush nunca agendado → só TC-GTM-10b cai, revert por hash `fec1cced`); TC-GTM-10 textual reescrito com guarda anti-regressão (auditRecords em `after('*')` reprova) |
| F7 | 9→fecho da DT | Média | A prova prescrita na DT-VALIDATION-RUNTIME-PENDING-05 (`GET /main/Events?$select=ID,actorId` → +1) partia de **duas premissas falsas**: (a) leitura de campo `IsPotentiallyPersonal` não emite nada — o plugin só loga leitura de `IsPotentiallySensitive`, e o único campo anotado do modelo é `actorId` (IsPotentiallyPersonal, entidade readonly); medido: `READ_EVENTS emitiu=[]`; (b) token client-credentials não carrega `Viewer` (o xs-security não concede authorities ao próprio client) → 403 antes de qualquer handler | A superfície atual **não produz nenhuma emissão de auditoria** — `auditRecords = 0` é o valor verdadeiro hoje, e nenhum GET/token mudaria isso | Prova redesenhada: cadeia completa no servidor real via TC-GTM-10b + emissão real ao ALS no droplet do DEV (mesmo binding RESTv2, mesmo HANA); documentado que o contador passa a mover quando a superfície ganhar operação pessoal/sensível |
| F5 | 7 | Info | O TC-GTM-5 original (tier `STANDARD` + cadência 5) **parecia** discriminar o `Math.max` do piso e não discriminava: os dois tiers reais têm `MIN_SCAN_MINUTES` ≥ 10, então `max(10, 15)` e `15` são o mesmo número e a mutação M1 era invisível | Teste que passa com e sem a guarda não prova nada | Caso reescrito para o cenário que de fato exercita o piso absoluto — **plano desconhecido** (piso de tier 0, fail-open) + cadência 5 → recusa por `cadence_below_floor` citando 10, e cadência 10 aceita. M1 passou a derrubar TC-GTM-5 (além de TC-GRD-2/14b, que também dependiam do piso) |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | *(preencher durante a execução)* | — | — |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO (decisão por tenant no caminho de escrita + contadores de fatura + leitura cruzando a fronteira provider↔tenant)

### Resumo de mudanças (factual)

- `srv/lib/tenant-plan.js` novo: tier por tenant lido do container do provider, cache com TTL, fail-open declarado.
- Dois call sites em `srv/service.js`: cota de fontes (`409 tier_limit_exceeded`) e piso de cadência por tier.
- Três contadores novos (`scanRuns`, `ingestedEvents`, `auditRecords`) somando-se aos dois existentes.
- Sidecar: `plan` deixa de ser literal; `setPlan` idempotente com trilha em `ProvisioningLog`.

### Objetos-chave a validar

- Cache: chave é o `tenantId`? TTL expira de fato? Duas instâncias de `srv` divergem por até o TTL — é o desenhado.
- Contagem de fontes: lote conta `length`? `UPDATE` não é afetado?
- Contadores: `ingestedEvents` usa `inserted` (não `total`)? `auditRecords` conta 1 vez por requisição (não por registro)?
- `setPlan`: idempotente? plano desconhecido recusado?

### Libs externas cujo contrato controla flow

- `@cap-js/audit-logging` (`srv/service.js:3-13` do pacote): serviço outboxed com `before("*")` próprio — o observador **compõe**; `cds.context.tenant` é a fonte do tenant.
- `hdb` via `platform-reader`: colunas com **alias quotado** (sem isso voltam em MAIÚSCULAS e `row.plan` é `undefined` sem erro nenhum).

### Sintomas esperados se quebrar (predictive)

- Todo mundo virou FREE → leitura do provider falhando em silêncio (procurar o WARN do fail-open) ou alias não quotado.
- Limite não aplica em lote → contagem usando 1 em vez de `length`.
- Tier de um cliente decidindo o de outro → cache sem chave de tenant.
- `ingestedEvents` maior que a realidade → contando `total` (com duplicatas do overlap).
- Fatura com `auditRecords` inflado → contando por registro, ou contando requisição que falhou.

### Comandos de smoke profundo

```bash
node test/lib/test-tenant-plan.js
node test/integration/test-cud-guardrails.js
# no droplet do srv (recipe do runbook §4.1):
#   SELECT tenantId, plan FROM MAV_CONTEXT_PLATFORM_TENANTS;
#   SELECT period, metric, value FROM MAV_CONTEXT_CONSUMPTIONCOUNTERS ORDER BY metric;
```

### Cobertura runtime conhecida

Cadeia §5.2 do PLAN observada no DEV na ETAPA 9 (6 elos). O que **não** é coberto: comportamento com 2+ instâncias de `srv` (divergência de cache entre instâncias é desenhada, não medida) e mudança de plano vinda do callback, se a ETAPA 6 tiver caído no caminho (2).
