# PROMPT — F8b: crédito como limitador — pesos versionados, ledger de concessões, extrato e degradação que nunca para a coleta

**Ref:** [PLAN_CTX_CREDITO_CONSUMO.md](PLAN_CTX_CREDITO_CONSUMO.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); referências estruturais: leitor do provider `srv/lib/platform-reader.js:90-137` (`readTenant`/`listTenantSettings`), política por tenant `srv/worker/loop.js:241-253`, registry de knobs `srv/lib/tenant-settings-registry.js`; [ADR-0021](../../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md), [ADR-0011](../../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md) §4.
**Pré-requisito:** F8a integrada ([PROMPT_CTX_GTM_STORE](PROMPT_CTX_GTM_STORE.md) — 5 métricas emitindo, `tenant-plan.js`, `readTenant`). Verificar na ETAPA 0 (a F8a pode ainda não estar commitada — git é ato do operador; o que importa é o working tree).
**Resultado:** `POST /main/getCreditStatement` num tenant pago com concessão devolve `{weightsVersion:'1.0.0', balance, monthlyCap, monthDebit, burn30d, projectionDays, lines[]}` com decomposição `PLATFORM`/`AI` conferível à mão (`Σ counters × pesos`); `INSERT` de `CreditGrants` no provider muda o saldo na leitura seguinte sem deploy; com saldo esgotado, o próximo SCAN é agendado com `scanEveryMinutes × 4` e **fonte `enabled`, push aceito e digest saindo** (provado); tenant `FREE` responde `mode:'QUOTA'`.

**Status (2026-08-19):** concluído — ETAPAs 0–10, cadeia §5.2 observada no DEV (inclusive o worker real aplicando o fator sozinho).

> **Criticidade: CRÍTICO** (schema do provider + política de worker + degradação tocando o agendamento de varredura + números que viram fatura). A seção `ATALHO DE VALIDAÇÃO PROFUNDA` ao final permanece.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; referências: leitor `srv/lib/platform-reader.js:90-137` (SQL cru parametrizado, aliases QUOTADOS), função pura testável como `computeBalance` segue o molde de `backoffSeconds` (`srv/lib/job-queue.js`), política como `retention.schedule`.
2. **Zero breaking changes** — Nenhum comportamento atual muda sem crédito no jogo: tenant sem grant e sem teto opera exatamente como hoje (fator 1, extrato com saldo derivado de zero concessões); `FREE` nem entra no `credit-watch`.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Linhas medidas em **2026-08-19**; o arquivo evolui.
4. **Validação de premissas externas** — Todo recurso citado verificado na ETAPA 0 antes da primeira linha de código.
5. **Findings** — Registrar divergências ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — API fora do padrão provado exige smoke descartável antes do caminho de produção. Vale para o build do `db-platform` (ETAPA 1: conferir que `cds build --production` regenera `gen/db-platform` com a entidade nova ANTES de confiar no deploy).
7. **Contrato de retorno de lib externa / DDL** — Dois contratos controlam fluxo nesta entrega:

   ```sql
   -- (a) CAP CDS → DDL do provider: `Association to Tenants` vira coluna
   --     `tenant_tenantId` (chave de Tenants é `tenantId`, não `ID`) — MEDIDO
   --     no código vivo: mtx/sidecar/lib/platform.js:58
   --         DELETE FROM ${T_SETTINGS} WHERE tenant_tenantId = ?
   ```

   ```js
   // (b) hdb devolve colunas na CAIXA DO SQL: alias não-quotado dobra para
   //     MAIÚSCULAS e `row.credits` vira undefined SEM erro (pitfall §3.1,
   //     pago 2× no repo). Todo SELECT novo em platform-reader.js quota TODOS
   //     os aliases — o teste TC-F3-1c de test-job-queue.js é o precedente.
   ```

8. **Saldo é DERIVADO, nunca gravado** — Nenhuma coluna/tabela de saldo, débito materializado ou snapshot nasce nesta entrega (PLAN §3.2). Se alguma etapa parecer pedir um, é sinal de desenho errado: PARE e releia o PLAN.
9. **Degradação espaça, nunca para** (ADR-0011 §4, PLAN P3) — Nenhum caminho desta entrega pode: desabilitar fonte, recusar push, suprimir digest/notificação, tocar retenção/arquivo. `TC-CRD-9` é proibitivo; qualquer "otimização" que viole isso é defeito.
10. **Fail-open na incerteza** — Plataforma indisponível ⇒ fator `1` e extrato com `balance: null` + WARN; nunca degradar nem bloquear por defeito de infra (mesma decisão provada na F8a).
11. **Arredondamento no TOTAL, uma vez** — O débito de um período é `round(Σ(unidades/per × weight), 0)` sobre a soma; arredondar por métrica acumula erro sistemático a favor de alguém (TC-CRD-3 discrimina).

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim; falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora inexistente; contrato real difere do assumido; falha não trivial; ambiguidade sem caminho conservador; invenção necessária; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar próximo passo, re-perguntar o que PLAN/PROMPT decidem, registrar finding não-crítico.
7. **Deploy não é parada** — `mbt build`/`cf deploy` o agente executa e valida. Ambiente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<NN>` completa; o par não é arquivado com ela aberta.
8. **RELATÓRIO FINAL** no formato do §10.4; git nunca (operador).

## Contexto

A F8a deixou as 5 métricas físicas movendo em produção e o tier decidindo limites — mas nada sabe o que é um **crédito**, que a ADR-0021 definiu como a unidade comercial única e o limitador de capacidade. Esta entrega materializa a mecânica: pesos versionados em código (§3.1 do PLAN), ledger de concessões no provider (`CreditGrants`), saldo/extrato **derivados** na leitura com FIFO por expiração (§3.2), action `getCreditStatement`, e a política `credit-watch` que degrada a **cadência** quando o saldo esgota — espaçando, nunca parando (§3.3). Valores em EUR, reporte à Store e IA ficam fora (P6/P7 do PLAN; IA-F0 bloqueada).

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em **2026-08-19**. Execução >7 dias depois: re-validar todos os greps e abortar/atualizar em divergência.

### 0.1 Pré-requisito F8a (working tree, não git)

- [ ] `grep -n "limitsFor" srv/lib/tenant-plan.js` → exportada; `grep -n "readTenant" srv/lib/platform-reader.js` → existente.
- [ ] `grep -c "scanRuns\|ingestedEvents\|auditRecords" srv/connectors/scan.js srv/service.js` → emissores presentes.
- [ ] `git log --oneline -1 -- srv/lib/tenant-plan.js` — anotar se a F8a já foi commitada (informativo; working tree divergente de HEAD **não** aborta: git é do operador).

### 0.2 Ancoragem no alvo

- [ ] `ls srv/lib/credit-weights.js srv/lib/credit.js test/lib/test-credit.js docs/api/06_Credito_e_Consumo.md` → **nenhum existe**.
- [ ] `grep -rn "credit\|crédito" srv/ db-platform/ --include=*.js --include=*.cds` → **0** (nada da frente existe).
- [ ] `grep -n "entity Tenants" db-platform/schema.cds` → âncora do alvo da associação.
- [ ] `grep -n "tenant_tenantId" mtx/sidecar/lib/platform.js` → ≥1 (o contrato (a) da Diretiva 7 está vivo).
- [ ] `grep -n "await scheduleNext(db, source, nowMs, deps, logger, job.ID)" srv/connectors/scan.js` → 1 (o call site do fecho — é ELE que ganha o fator; recovery e primeira-varredura agendam imediato e ficam como estão).
- [ ] `grep -n "policies.register" srv/connectors/index.js` → padrão de registro (a `credit-watch` entra ao lado).
- [ ] `grep -n "CREDIT_MONTHLY_CAP\|CREDIT_DEGRADE_FACTOR\|CREDIT_WARN_PCT" srv/ docs/runtime/ENVIRONMENT_PARAMS.md -r` → **0** (novos).
- [ ] `ls gen/db-platform/src/gen/ 2>/dev/null` → artefatos atuais do provider (baseline: 3 tabelas + outbox); a ETAPA 1 confere que a 4ª aparece no build.

**Runtime:** n/a (only static) — etapa de leitura/verificação.

---

## ETAPA 1 — `CreditGrants` no schema do PROVIDER (Complexidade: Média)

**Arquivos:** `db-platform/schema.cds`

Acrescentar a entidade do PLAN §2 (comentário incluído — a frase "o SALDO nunca é coluna" é contrato, não decoração). Depois, **provar o build** (Diretiva 6):

```bash
npx cds build --production 2>&1 | tail -3
ls gen/db-platform/src/gen/ | grep -i creditgrants
```

### Validação da Etapa 1

**Estática:**

- [ ] `grep -n "entity CreditGrants" db-platform/schema.cds` → 1
- [ ] `ls gen/db-platform/src/gen/mav.context.platform.CreditGrants.hdbtable` → existe (o deployer estático vai levá-la)
- [ ] `grep -ci "tenant_tenantid" gen/db-platform/src/gen/mav.context.platform.CreditGrants.hdbtable` → ≥1 (o contrato (a) confirmado no DDL gerado)

**Runtime:** n/a (only static) — o deploy real acontece na ETAPA 9; aqui se prova que o artefato de migração nasce.

---

## ETAPA 2 — Pesos versionados (Complexidade: Baixa)

**Arquivos:** `srv/lib/credit-weights.js` (NOVO)

Implementar o PLAN §4.1 tal e qual (valores aprovados pelo operador): `WEIGHTS_VERSION = '1.0.0'`, mapa fechado congelado, helper `debitOf(metric, units)` (proporcional, SEM arredondar — quem arredonda é o total, Diretiva 11) e `groupOf(metric)`. Exportar também `WEIGHTS` para o teste de sincronismo.

### Validação da Etapa 2

**Estática:**

- [ ] `node --check srv/lib/credit-weights.js`
- [ ] `node -e "const w=require('./srv/lib/credit-weights');console.log(w.WEIGHTS_VERSION, Object.keys(w.WEIGHTS).length)"` → `1.0.0 6`

**Runtime:** n/a (only static) — consumidores nascem nas etapas 3–5; o sincronismo peso×métrica é provado por TC-CRD-10.

---

## ETAPA 3 — `credit.js` + leitor do provider (Complexidade: Alta)

**Arquivos:** `srv/lib/credit.js` (NOVO), `srv/lib/platform-reader.js`

### 3.1 `readCreditGrants(tenantId)` no leitor existente

Mesmo molde do `readTenant`: sem binding → `null` com WARN; aliases quotados em TODAS as colunas; `WHERE tenant_tenantId = ?`; ordenado por `expiresAt` (o FIFO nasce no SQL, o JS confia mas não depende — reordena defensivamente na função pura).

### 3.2 `computeBalance(grants, monthlyDebits, nowMs)` — pura

FIFO por `expiresAt`: débitos mensais (ordem cronológica dos períodos) consomem a concessão que expira primeiro **enquanto ela estava vigente no período do débito**; concessão expirada leva o resíduo (`expired`); devolve `{balance, expired, byGrant}`. Grant com `credits <= 0` ou sem `expiresAt`: ignorada com WARN (TC-CRD-11). Sem estado, sem I/O, sem `Date.now()` interno (recebe `nowMs`).

### 3.3 `statement(deps, ctx)` e `watch(db, ctx)` e o cache

- `statement`: plano via `tenant-plan.limitsFor` (já resolve o tier) → `FREE` ⇒ `mode:'QUOTA'` com `lines` e `balance: null`; pago ⇒ grants + counters (todas as linhas de `ConsumptionCounters`, agregadas por período) × pesos → `{weightsVersion, mode:'CREDIT', balance, monthlyCap, monthDebit, burn30d, projectionDays, lines[]}`. `burn30d` = débito dos últimos 30 dias corridos aproximado pelos períodos (documentar a aproximação no JSDoc); `projectionDays = balance > 0 && burn > 0 ? round(balance/burnDiário) : null`.
- `watch`: pago? calcula status: `EXHAUSTED` (balance ≤ 0 **ou** `monthlyCap > 0 && monthDebit ≥ monthlyCap`), `WARN` (< `CREDIT_WARN_PCT`% do vigente), senão `OK`; publica `statusCache.set(tenant, {factor, expiresAt: now + CREDIT_STATUS_TTL_TICKS × WORKER_POLICY_INTERVAL_MS})`; loga nominal em WARN/EXHAUSTED. Erro de leitura ⇒ **remove do cache** (fator volta a 1 — Diretiva 10) e WARN.
- `degradeFactorFor(tenant, nowMs)`: cache hit vigente ⇒ fator; senão `1`.
- `_setPlatformReader`/`_clearCache` para teste (molde de `retention.js:227`).

### Validação da Etapa 3

**Estática:**

- [ ] `node --check srv/lib/credit.js srv/lib/platform-reader.js`
- [ ] `grep -n 'AS "' srv/lib/platform-reader.js | grep -i credit` → todos os aliases do SELECT novo quotados
- [ ] `grep -c "Date.now()" srv/lib/credit.js` → só fora de `computeBalance` (a função pura recebe `nowMs`)

**Runtime:**

- [ ] Comando: `node -e` com `computeBalance` sobre o cenário TC-CRD-1 (2 grants, débitos parciais)
  Output esperado: `balance` exato e `byGrant` mostrando a que expira primeiro zerada antes da outra tocada.

---

## ETAPA 4 — Action `getCreditStatement` (Complexidade: Média)

**Arquivos:** `srv/service.cds`, `srv/service.js`, `docs/api/00_Contrato_de_Erro.md` (se erro novo — não previsto)

- `service.cds`: action `getCreditStatement() returns CreditStatement` + tipos (`CreditStatement`, `CreditLine {metric, group, units, credits}`); `@restrict` Viewer como as demais leituras.
- `service.js`: handler fino — delega a `credit.statement({...deps}, {tenant: req.tenant, logger: LOG})`. Nenhum erro novo: FREE não é erro (`mode:'QUOTA'`), plataforma fora devolve `balance: null` (Diretiva 10).

### Validação da Etapa 4

**Estática:**

- [ ] `npx cds compile srv/ --to sql > /dev/null` sem erros
- [ ] `grep -n "getCreditStatement" srv/service.cds srv/service.js` → declaração + handler
- [ ] `node test/lib/test-error-contract-sync.js` → 0 fail (nenhuma chave nova órfã)

**Runtime:** coberto por TC-CRD-12 na ETAPA 7 (serviço real via `cds.test`).

---

## ETAPA 5 — Degradação no ponto único + política registrada (Complexidade: Média)

**Arquivos:** `srv/connectors/scan.js`, `srv/connectors/index.js`

### 5.1 `scheduleNext` ganha fator opcional

```js
// ANTES (srv/connectors/scan.js:279-283)
async function scheduleNext(db, source, nowMs, overrides, logger = console, currentJobId = undefined) {
  ...
  const scheduledAt = nowMs + Number(source.scanEveryMinutes ?? 60) * 60_000;
// DEPOIS — fator ≥ 1 vindo do chamador; default 1 preserva recovery e
// primeira-varredura intactos (eles agendam imediato/na cadência cheia).
async function scheduleNext(db, source, nowMs, overrides, logger = console, currentJobId = undefined, fator = 1) {
  ...
  const scheduledAt = nowMs + Number(source.scanEveryMinutes ?? 60) * 60_000 * Math.max(1, fator);
```

No **call site do fecho** (`scan.js:238`): `const fator = deps.degradeFactorFor?.(ctx.tenant, nowMs) ?? 1;` e passar adiante — `degradeFactorFor` entra nos `defaultDeps` do scan apontando para `credit.degradeFactorFor` (injetável nos testes como os demais deps). Logar nominal quando `fator > 1`: `[scan] cadência degradada por crédito (fator N) — fonte X`.

### 5.2 Política

`policies.register('credit-watch', (db, ctx) => credit.watch(db, ctx))` ao lado das existentes em `srv/connectors/index.js`; atualizar a lista nominal do caso de `registerAll` em `test/integration/test-scan-pipeline.js` (7 → 8 políticas).

### Validação da Etapa 5

**Estática:**

- [ ] `grep -n "degradeFactorFor" srv/connectors/scan.js srv/lib/credit.js` → guarda **e** call site
- [ ] `grep -n "credit-watch" srv/connectors/index.js` → registrada
- [ ] `node --check srv/connectors/scan.js srv/connectors/index.js`

**Runtime:**

- [ ] Comando: `node test/integration/test-scan-pipeline.js`
  Output esperado: suíte verde com a lista de 8 políticas.

---

## ETAPA 6 — Knob e envs (Complexidade: Baixa)

**Arquivos:** `srv/lib/tenant-settings-registry.js`, consumidores em `srv/lib/credit.js`

- Registry: `CREDIT_MONTHLY_CAP: { type:'int', min:0, max:1_000_000, default:0, zeroDisables:true }` — **sem** `TIER_DEFAULTS` (o teto é escolha do cliente, não do tier — D6a); comentário citando ADR-0021 d.5.
- Envs lidas via `readPositiveIntEnv`: `CREDIT_DEGRADE_FACTOR` (4), `CREDIT_WARN_PCT` (20), `CREDIT_STATUS_TTL_TICKS` (2).

### Validação da Etapa 6

**Estática:**

- [ ] `grep -n "CREDIT_MONTHLY_CAP" srv/lib/tenant-settings-registry.js srv/lib/credit.js` → declaração + consumidor (`clampSetting` na leitura, como a retenção)
- [ ] `node test/lib/test-settings-registry.js` → 0 fail

**Runtime:** coberto por TC-CRD-5 (teto) na ETAPA 7.

---

## ETAPA 7 — Bateria TC-CRD-1..12 + mutações (Complexidade: Alta)

**Arquivos:** `test/lib/test-credit.js` (NOVO — casos 1..8, 10, 11 sobre as funções puras/stubs), `test/integration/test-cud-guardrails.js` **ou** suíte de integração própria (casos 9 e 12, serviço real)

Cenários do PLAN §5.1. Atenção aos proibitivos:

- **TC-CRD-9** (nunca para): com `statusCache` em `EXHAUSTED` — (a) a fonte permanece `enabled` no banco; (b) `POST` do webhook push responde 2xx (ou o executor `INGEST` processa normalmente); (c) o digest do período fecha `COMPLETED`. Três asserts, três subsistemas.
- **TC-CRD-10** (sincronismo): compara `Object.keys(WEIGHTS)` com as métricas emitidas (grep nos emissores, molde do TC-GTM-14) — exceção nominal única: `aiTokens` (grupo `AI`, emissor IA-F0).

| # | Mutação (revert por `git hash-object`) | Caso que TEM de falhar |
|---|---|---|
| M1 | FIFO por `grantedAt` em vez de `expiresAt` | TC-CRD-1 |
| M2 | Grant expirada continua cobrindo débito | TC-CRD-2 |
| M3 | Arredondar por métrica (não no total) | TC-CRD-3 |
| M4 | Degradar desabilitando a fonte (`enabled=false` junto do fator) | TC-CRD-9 |
| M5 | Cache sem expiração | TC-CRD-7 |
| M6 | Teto mensal ignorado no status | TC-CRD-5 |

### Validação da Etapa 7

**Estática:**

- [ ] `grep -c "TC-CRD-" test/` → 12 casos

**Runtime:**

- [ ] `node test/lib/test-credit.js` → `OK — N caso(s), nenhum falhou`, exit 0; idem a suíte de integração
- [ ] Cada mutação produz exit 1 apontando exatamente o caso esperado; revert conferido por hash

---

## ETAPA 8 — Documentação e parâmetros (Complexidade: Baixa)

**Arquivos:** `docs/api/06_Credito_e_Consumo.md` (NOVO), `docs/api/requests/credito.http` (NOVO), `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md`

1. Doc da frente: o modelo (moeda única, decomposição), a tabela de pesos v1 **com a versão**, FIFO/expiração, retroatividade declarada (PLAN §3.4), teto, degradação (o que muda e o que NUNCA muda), FREE=QUOTA, troubleshooting (`balance: null` = plataforma indisponível; saldo mudou num deploy = release de pesos).
2. `credito.http`: `getCreditStatement` (pago com grant, FREE, sem grant) + leitura de `ConsumptionCounters` para conferência manual.
3. `ENVIRONMENT_PARAMS.md`: 3 envs novas com consumidor `arquivo:linha` real.
4. Runbook **§5.7**: receita de concessão (INSERT no provider com `tenant_tenantId`, kind/credits/expiresAt), conferência de saldo, e a recusa do que invalida (credits ≤ 0).

### Validação da Etapa 8

**Estática:**

- [ ] `node test/lib/test-env-registry.js` → 0 fail
- [ ] `grep -n "getCreditStatement" docs/api/requests/credito.http` → presente
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação/registro.

---

## ETAPA 9 — Validação consolidada + cadeia no DEV (Complexidade: Alta)

**Arquivos:** somente execução.

Baseline do HEAD antes de atribuir falha à entrega (45 suítes).

- [ ] `npm test` → sem regressão (+`test-credit` = 46); `npm run lint` → 0 erros
- [ ] **Deploy DEV**: build de `Y:` com `check-build-resources` verde **e** `gen/db-platform` contendo `CreditGrants` (schema do PROVIDER — conferir pós-deploy que a tabela existe no container do provider via probe §4 do runbook)
- [ ] **Cadeia §5.2 do PLAN** ponta a ponta: INSERT de grant (runbook §5.7) → `getCreditStatement` real com saldo/linhas conferidos à mão contra os counters → zerar grants → tick do `credit-watch` (reduzir `WORKER_POLICY_INTERVAL_MS`? NÃO — antecipar via probe chamando `credit.watch` no droplet, mesmo padrão das frentes anteriores) → job SCAN novo com `scheduledAt` espaçado pelo fator → **fonte `enabled`, push/digest intocados** → re-conceder → fator 1. Outputs reais na tabela de findings.
- [ ] **Limpeza**: grants de teste apagadas, jobs semeados removidos, plano/estado do tenant restaurado.
- [ ] Impossível no ambiente → `DT-VALIDATION-RUNTIME-PENDING-<NN>` (comando + output esperado + bloqueador).

---

## ETAPA 10 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** registries de dívida + este par.

> Última etapa, sempre. **Operações git NUNCA são etapa** — exclusivas do operador humano.

- [ ] DT pré-existente resolvida → fluxo `/close-dt`. Conferir: `grep -in "credit\|crédito\|consumo\|billing" docs/debt/*.md`.
- [ ] DTs novas → CONSOLIDADA + PENDENTES no mesmo ato.
- [ ] 3 portas atravessadas + nenhuma `DT-VALIDATION-RUNTIME-PENDING-*` ativa → nota de fecho no PLAN (`Status: Executado`), par para `done/` com ajuste de links, master (linha F8b) e ROTEIRO atualizados, `npm run gen:index && npm run lint:docs` → exit 0. Senão: nota `**Status:** parcial — <falta>. Move após <gatilho>.`

**Runtime:** n/a (only static) — registries e arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador) | Baixa | somente leitura |
| 1 | `CreditGrants` no provider + prova do build | Média | `db-platform/schema.cds` |
| 2 | Pesos versionados v1 | Baixa | `srv/lib/credit-weights.js` |
| 3 | `credit.js` (pura + statement + watch + cache) + leitor | Alta | `srv/lib/credit.js`, `platform-reader.js` |
| 4 | Action `getCreditStatement` | Média | `srv/service.cds`, `srv/service.js` |
| 5 | Fator no `scheduleNext` + política `credit-watch` | Média | `srv/connectors/*` |
| 6 | Knob `CREDIT_MONTHLY_CAP` + envs | Baixa | `tenant-settings-registry.js` |
| 7 | Bateria TC-CRD-1..12 + mutações M1–M6 | Alta | `test/**` |
| 8 | Doc da frente + `.http` + params + runbook §5.7 | Baixa | `docs/**` |
| 9 | Validação consolidada + cadeia no DEV | Alta | somente execução |
| 10 | Sync de registries + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10. As ETAPAs 1–2 são independentes entre si; 3 depende de 1–2; 4–6 dependem de 3; 7 de tudo.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 7 | Baixa | O cenário original do TC-CRD-1 tinha a ordem por **concessão** coincidindo com a por **expiração** — a mutação M1 (FIFO por `grantedAt`) passava despercebida | Teste que passa com e sem a guarda não prova nada | Cenário reescrito: a grant que expira primeiro foi concedida **depois** (as duas ordens divergem); M1 passou a derrubar exatamente TC-CRD-1, revert por hash verde |
| F2 | 9 | Info | O probe da cadeia passou `db` cru ao `watch` e o pool morreu (`Pool failed connecting to 'undefined'`) — o worker real entrega `db` **tenant-scoped** à política (`withTenant`, `srv/worker/loop.js:253`) | Nenhum no produto — lição de harness | Probe corrigido para `db.tx({tenant}, tx => watch(tx, …))`, replicando o wiring do worker |
| F3 | 9 | Média (do harness, com desfecho excelente) | O 1º probe de espaçamento usou a **fonte real**: o `scheduleNext` viu o job QUEUED legítimo da cadeia (anti-duplicação funcionando) e não criou o espaçado — e a "limpeza" do probe apagou o job real da fila | Cadeia real de SCAN do DEV momentaneamente sem job | Prova refeita com **fonte semeada** (60 min → **240 min**, fonte `enabled`); a cadeia real foi reposta pelo `scan-recovery` sozinho e — prova involuntária do caminho de produção INTEIRO — o **worker real** reagendou o SCAN com o fator 4 aplicado por ele mesmo (`scheduledAt` +480 min sobre cadência 120, durante a janela esgotada do teste). Com o crédito restaurado, o job foi antecipado para o ritmo normal |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | *(preencher durante a execução)* | — | — |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO (schema do provider + números de fatura + degradação tocando o agendamento)

### Resumo de mudanças (factual)

- `CreditGrants` no container do provider (deployer estático); saldo/extrato derivados na leitura, nunca materializados.
- Pesos versionados em código (`WEIGHTS_VERSION` no extrato); débito = Σ counters × pesos, arredondado no total.
- Política `credit-watch` → cache em memória → fator no `scheduleNext` (só o call site do fecho).
- Knob `CREDIT_MONTHLY_CAP` (cliente) + 3 envs de plataforma.

### Objetos-chave a validar

- FIFO por `expiresAt` (não `grantedAt`); expirada leva o resíduo.
- Fator: aplicado só no fecho do SCAN; recovery/primeira-varredura intactos; `Math.max(1, fator)`.
- Cache: chave tenant, TTL real, erro ⇒ remoção (fator 1).
- FREE: `mode:'QUOTA'`, watch pula.

### Libs externas cujo contrato controla flow

- CAP CDS→DDL: `Association to Tenants` ⇒ coluna `tenant_tenantId` (medido em `mtx/sidecar/lib/platform.js:58`).
- `hdb`: aliases não-quotados dobram para MAIÚSCULAS — `row.credits` undefined sem erro.

### Sintomas esperados se quebrar (predictive)

- Saldo "errado" após deploy → release mudou pesos (retroatividade declarada, conferir `WEIGHTS_VERSION`).
- Todo mundo fator 1 para sempre → cache nunca populado (watch não roda? tenant FREE? plataforma fora — procurar WARN `[credit]`).
- Fator eterno mesmo após recarga → cache sem TTL ou watch não re-executa.
- `balance: null` sempre → leitor do provider falhando (binding/aliases).
- Varredura parou de vez → REGRESSÃO da Diretiva 9 (nada nesta entrega pode parar coleta).

### Comandos de smoke profundo

```bash
node test/lib/test-credit.js
# droplet (runbook §4.1 — SEMPRE .with(impl) + cds.emit('served')):
#   SELECT ... FROM MAV_CONTEXT_PLATFORM_CREDITGRANTS WHERE tenant_tenantId='<zid>';
#   POST /main/getCreditStatement via main.tx(...)
#   SELECT ID, SCHEDULEDAT FROM MAV_CONTEXT_JOBS WHERE KIND='SCAN' AND STATUS='QUEUED';
```

### Cobertura runtime conhecida

Cadeia §5.2 no DEV na ETAPA 9. NÃO coberto: billing da Store (P9), IA (IA-F0), worker multi-instância (cache por instância — regime declarado).
