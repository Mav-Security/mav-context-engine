# PROMPT — Watchdog de silêncio de fonte: política `silence-watchdog`, pisos 10/15 desacoplados e pack CONNECTIVITY

**Ref:** [PLAN_CTX_WATCHDOG_SILENCIO.md](PLAN_CTX_WATCHDOG_SILENCIO.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); implementação de referência de política: `srv/lib/retention.js:233` (`schedule(db, ctx)`) e `srv/connectors/scan.js:257` (`recovery`); pipeline de classificação: `srv/lib/classifier.js:248` (`classifyPending`); [docs/api/02_Ingestao_e_Fontes.md](../../api/02_Ingestao_e_Fontes.md); [docs/runtime/ENVIRONMENT_PARAMS.md](../../runtime/ENVIRONMENT_PARAMS.md).
**Pré-requisito:** [PROMPT_CTX_OCP_MOTOR](PROMPT_CTX_OCP_MOTOR.md) integrado (registry `READERS` — verificado na ETAPA 0; o watchdog NÃO o estende: P5 do PLAN).
**Resultado:** fonte `enabled` sem evento não-sintético dentro da janela de silêncio ganha **exatamente 1** linha em `Events` (`nativeEventId = ctx.silence:<sourceID>:<windowStartISO>`) por janela e **exatamente 1** `Finding` quando a regra `source-silent` do pack `connectivity-baseline` está ativa numa matriz — idempotente sob N execuções da política e sob instâncias concorrentes; `Sources.scanEveryMinutes: 10` aceito e `9` recusado, `digestEveryMinutes: 14` recusado e `15` aceito (pisos desacoplados); suíte completa sem regressão vs baseline **41 pass / 0 fail**; cadeia observada no DEV até `Notification` `SENT` com `messageId` real.

Entrega altera **worker (política nova) + persistência de eventos** — categoria **CRÍTICO**; a seção `ATALHO DE VALIDAÇÃO PROFUNDA` ao final permanece.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; a referência estrutural é `srv/lib/retention.js:233-248` (política que lê `ctx.now ?? Date.now()`, `ctx.logger || console`, `cds.ql` via require) e `srv/connectors/scan.js:40-56` (env via `destinations.readPositiveIntEnv`, deps injetáveis para teste).
2. **Zero breaking changes** — Nenhum caminho existente muda de comportamento: o piso da fonte **alarga** o aceito (15→10), o do digest permanece 15, e o watchdog só **adiciona** eventos sintéticos. Sem kill-switch dedicado (decisão do PLAN §3.2/P3): o desligamento do ALARME é do cliente (regra na matriz); o evento sintético é registro factual e continua nascendo.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em 2026-08-19; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, tabela, módulo `require()`ado, env var ou recurso citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — API de framework (CAP/OData/UI5) prescrita fora do padrão já provado no repo exige smoke descartável ou link de evidência antes de entrar em caminho de produção. Em particular: o predicado CQN "NOT LIKE" da ETAPA 4 — se o CQN do CAP 10 não expressar `not like` diretamente, usar a forma tagged-template `` .where`nativeEventId not like ${SYNTH_PREFIX + '%'}` `` já provada no repo (`scan.js:217-218` usa tagged-template em UPDATE) e smoke-testar contra sqlite antes de seguir.
7. **Contrato de retorno de lib externa** — O branch "duplicata = já feito nesta janela" do INSERT sintético é controlado pelo shape do erro do DRIVER, discriminado por `isUniqueViolation` (`srv/lib/errors.js:241-247`, ancorado em código numérico, nunca em texto):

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

8. **Relógio injetado, nunca lido** — `windowFor`/`sweep` usam SOMENTE `ctx.now` (o `policyTick` já injeta `now: Date.now()` — `srv/worker/loop.js:253`); `occurredAt` do sintético = fim da janela, jamais `new Date()` (regra DT-A4 herdada, PLAN §3.3). Violação quebra o determinismo da idempotência.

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

F4/F5 entregaram o pipeline pull completo; fonte silenciosa é invisível hoje nas duas causas (origem muda avança watermark com 0 registros; cadeia quebrada só aparece em `lastError`). A F4c reescopada (ADR-0029) fecha isso **sem conexão nova**: política por tenant que sintetiza `source.silent` direto em `Events` e deixa o pipeline normal (classify → digest) fazer o resto. Decisões todas no PLAN; o que este PROMPT faz é: 1 tipo alargado no schema, 2 constantes no service, 1 módulo novo + 1 linha de registro, 1 entrada de vocabulário, 1 pack, 1 bateria, docs.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-08-19. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisito integrado (OCP_MOTOR — registry de leitores)

```bash
grep -n "const READERS" srv/connectors/readers.js        # → :23
git log --oneline -1 -- srv/connectors/readers.js
git diff HEAD -- srv/connectors/readers.js | grep -q . && echo "WORKING TREE DIVERGE DE HEAD"
```

- Se o grep não casa: **ABORTAR** — a premissa P4 do PLAN caiu.
- Se diverge de HEAD: prosseguir com warning + registrar `DT-GIT-PREREQ-WATCHDOG` (Alta) na tabela de findings.

### 0.2 Ancoragem no alvo

- [ ] `grep -n "const SCAN_FLOOR_MINUTES = 15" srv/service.js` → `:66`; `grep -n "const SCAN_CEILING_MINUTES" srv/service.js` → `:68`
- [ ] `sed -n '523,527p' srv/service.js` → guard da fonte com `const floor = SCAN_FLOOR_MINUTES;` (e `tierFloorFor` comentado ao lado — NÃO tocar)
- [ ] `sed -n '1187,1195p' srv/service.js` → `validateDigestCadence` usando `SCAN_FLOOR_MINUTES` 2× 
- [ ] `grep -c "DIGEST_FLOOR_MINUTES" srv/service.js` → **0** (símbolo novo)
- [ ] `grep -n "type PackArea : String(10)" db/schema.cds` → `:112`; `grep -c "CONNECTIVITY" db/schema.cds` → **0**
- [ ] `grep -n "assert.unique.idempotency" db/schema.cds` → `:415`; `grep -n "assert.unique.eventRuleMatrix" db/schema.cds` → `:484`
- [ ] `grep -n "entity Sources : cuid, managed" db/schema.cds` → `:157`; `grep -n "scanWatermarkTo     : Timestamp" db/schema.cds` → presente
- [ ] `grep -n "policies.register" srv/connectors/index.js` → 5 hits entre `:46-60`; `grep -c "silence-watchdog" srv/` -r → **0**
- [ ] `ls srv/connectors/watchdog.js srv/packs/connectivity-baseline.v1.json test/lib/test-watchdog.js 2>&1` → **3× inexistente**
- [ ] `grep -n "async function classifyPending" srv/lib/classifier.js` → `:248`; assinatura `(db, { cds, sourceId, batch, now, logger })`
- [ ] `grep -n "function isUniqueViolation" srv/lib/errors.js` → `:241`
- [ ] `grep -n "readPositiveIntEnv" srv/lib/destinations.js srv/connectors/scan.js` → helper existe e é o padrão de consumo (`scan.js:43`)
- [ ] `grep -n "now: Date.now()" srv/worker/loop.js` → `:253` (ctx da política carrega `now`)
- [ ] `grep -rn "WATCHDOG_SILENCE_CYCLES\|WATCHDOG_MIN_WINDOW_MINUTES" srv/ docs/` → **0** (params novos)
- [ ] `grep -rn "source.silent" srv/ test/` → **0** (eventType novo)
- [ ] **Medir os literais de cadência dos testes existentes** (decide o ajuste da ETAPA 2): `grep -rn -B3 "cadence_below_floor" test/integration/test-cud-guardrails.js test/integration/test-rule-motor.js | grep -n "scanEveryMinutes\|digestEveryMinutes\|Minutes"` — anotar quais casos usam valor na faixa **10-14 para FONTE** (esses passam a ser aceitos e precisam de literal novo <10) e quais são de DIGEST (ficam em <15, intactos).
- [ ] `npm test 2>&1 | tail -3` → registrar baseline (esperado: `41 pass / 0 fail` ou o vigente no HEAD)

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado.

---

## ETAPA 1 — Schema: `PackArea String(20)` + `CONNECTIVITY` (Complexidade: Baixa)

**Arquivos:** `db/schema.cds`

### 1.1 Alargar o tipo e acrescentar a área

```cds
// ANTES (db/schema.cds:112)
type PackArea : String(10) enum {
  SECURITY = 'SECURITY';
  BASIS    = 'BASIS';
  IDENTITY = 'IDENTITY';
  S4       = 'S4';
}
// DEPOIS
type PackArea : String(20) enum {
  SECURITY     = 'SECURITY';
  BASIS        = 'BASIS';
  IDENTITY     = 'IDENTITY';
  S4           = 'S4';
  CONNECTIVITY = 'CONNECTIVITY';  // F4c — silêncio/atraso de ingestão (PLAN_CTX_WATCHDOG_SILENCIO §2); recebe CALM/CPI_MPL depois (ROTEIRO §4.5d)
}
```

### Validação da Etapa 1

**Estática:**

- [ ] `grep -n "String(20)" db/schema.cds` → linha do `PackArea`; `grep -c "CONNECTIVITY" db/schema.cds` → 1
- [ ] `npx cds compile db/ --to sql | grep -i "packarea\|area" | head -3` → coluna `NVARCHAR(20)` no DDL gerado

**Runtime:** n/a (only static) — widening de tipo sem consumidor novo até a ETAPA 5; o deploy real é validado na ETAPA 8.

**Após concluir:** documentar findings.

---

## ETAPA 2 — Pisos desacoplados no service (Complexidade: Baixa)

**Arquivos:** `srv/service.js`, testes medidos na ETAPA 0 (faixa 10-14 de fonte)

### 2.1 Constantes

```js
// ANTES (srv/service.js:66-68)
const SCAN_FLOOR_MINUTES = 15;
…
const SCAN_CEILING_MINUTES = 1440;
// DEPOIS
const SCAN_FLOOR_MINUTES = 10;    // FONTE — P3 do master (emenda 2026-08-10); PLAN_CTX_WATCHDOG_SILENCIO §3.6
const DIGEST_FLOOR_MINUTES = 15;  // DIGEST — ADR-0026; NUNCA voltar a compartilhar constante com a fonte
…
const SCAN_CEILING_MINUTES = 1440; // teto único, deliberado (linhagem §0.2)
```

### 2.2 `validateDigestCadence` (`:1187-1195`)

Trocar as **duas** ocorrências de `SCAN_FLOOR_MINUTES` por `DIGEST_FLOOR_MINUTES` (o envelope `cadenceBelowFloor(v, floor)` já carrega o número — zero mudança de i18n). O guard da fonte (`:523-527`) **não muda de texto**.

### 2.3 Ajustar os testes medidos na ETAPA 0

Somente os casos de FONTE com literal na faixa 10-14: baixar para um valor <10 (ex.: `5`), preservando a intenção do caso. Casos de DIGEST ficam intactos (seguem <15) — eles são o discriminador vivo do desacoplamento.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -n "SCAN_FLOOR_MINUTES = 10" srv/service.js` → 1; `grep -n "DIGEST_FLOOR_MINUTES = 15" srv/service.js` → 1
- [ ] `grep -c "DIGEST_FLOOR_MINUTES" srv/service.js` → 3 (const + 2 usos); `grep -n "SCAN_FLOOR_MINUTES" srv/service.js` → só const + guard de fonte (nenhum uso em digest)
- [ ] `node --check srv/service.js` sem erro

**Runtime:**

- [ ] Comando: `node test/integration/test-cud-guardrails.js && node test/integration/test-rule-motor.js`
  Output esperado: as duas suítes terminam `0 fail`, exit 0 — com os casos de digest ainda recusando <15 (prova de que o desacoplamento não abriu o digest).

**Após concluir:** documentar findings.

---

## ETAPA 3 — Vocabulário: `source.silent` (Complexidade: Baixa)

**Arquivos:** `srv/connectors/normalize.js`

### 3.1 Entrada sintética exportada

Ler o bloco do vocabulário (`CANONICAL_TABLE`, `:86`; exports `:220-228`). Acrescentar, ao lado da tabela — **sem tocar `MAPPERS` nem os mappers** — a lista de tipos sintéticos, com comentário apontando o produtor:

```js
// ── Tipos SINTÉTICOS (produzidos pelo produto, nunca por mapper) ────
// Registry FECHADO como o resto do vocabulário: entrada nova SÓ com decisão
// de produto. Produtor: srv/connectors/watchdog.js (PLAN_CTX_WATCHDOG_SILENCIO §3.4).
const SYNTHETIC_EVENT_TYPES = Object.freeze(['source.silent']);
```

E exportá-la (`module.exports` ganha `SYNTHETIC_EVENT_TYPES`).

### Validação da Etapa 3

**Estática:**

- [ ] `grep -n "SYNTHETIC_EVENT_TYPES" srv/connectors/normalize.js` → const + export (2 hits)
- [ ] `node --check srv/connectors/normalize.js`; `node test/lib/test-normalize.js` → `0 fail` (TC-F4-1 intacto — o vocabulário só cresceu)

**Runtime:** n/a (only static) — a entrada ganha consumidor nas ETAPAs 4-6; sem caminho observável isolado aqui.

**Após concluir:** documentar findings.

---

## ETAPA 4 — `watchdog.js` + call site (Complexidade: Alta)

**Arquivos:** `srv/connectors/watchdog.js` (NOVO), `srv/connectors/index.js`

### 4.1 O módulo (contrato completo — implementar fielmente)

```js
'use strict';
/**
 * silence-watchdog — política por tenant (ADR-0016): fonte `enabled` sem evento
 * NÃO-sintético dentro da janela de silêncio ganha 1 evento canônico
 * `source.silent` por janela, direto em `Events`, e classificação imediata.
 * Idempotência ESTRUTURAL pela UNIQUE de Events (id determinístico em grade
 * fixa — PLAN §3.3). NÃO é leitor: readers.js intacto (ADR-0028 Proposta).
 */
const crypto = require('node:crypto');
const classifier = require('../lib/classifier');
const { isUniqueViolation } = require('../lib/errors');
const { stableStringify } = require('./normalize');
const destinations = require('../lib/destinations');

const SYNTH_PREFIX = 'ctx.silence:';
const CYCLES = () => destinations.readPositiveIntEnv('WATCHDOG_SILENCE_CYCLES', 3);
const MIN_WINDOW_MIN = () => destinations.readPositiveIntEnv('WATCHDOG_MIN_WINDOW_MINUTES', 30);
```

Funções (mesma disciplina de deps injetáveis do `scan.js:47-56` — `overrides` com `classify` para o teste):

- `windowFor(source, nowMs, { cycles, minWindowMinutes })` → `winMs = max(cycles * source.scanEveryMinutes, minWindowMinutes) * 60000`; `startMs = Math.floor(nowMs / winMs) * winMs`; devolve `{ startMs, endMs: startMs + winMs, winMs }`. **Grade fixa: nunca ancorar em `nowMs` cru.**
- `sweep(db, ctx, overrides)`:
  1. `now = ctx.now` (Diretiva 8 — sem fallback para `Date.now()` no caminho de produção; `?? Date.now()` só como default de assinatura, espelhando `retention.js:238`).
  2. `SELECT` de `Sources` `enabled = true` com colunas `ID, scanEveryMinutes, scanWatermarkTo, createdAt`.
  3. Por fonte, `try/catch` individual (falha de uma não derruba as demais — padrão do `policyTick`, `loop.js:249-258`):
     - Grace: `new Date(source.createdAt).getTime() > now − winMs` → pular.
     - Atividade: `SELECT.one` de `Events` com `source_ID = source.ID`, `occurredAt >= new Date(startMs).toISOString()` e `` nativeEventId not like ${SYNTH_PREFIX + '%'} `` (Diretiva 6). Achou → fonte ativa, pular.
     - Síntese: payload normalizado `{ eventType: 'source.silent', objectType: 'source', windowStart, windowEnd, lastEventAt: null|ISO, expectedEveryMinutes: source.scanEveryMinutes, cycles, scanWatermarkTo: source.scanWatermarkTo ?? null }` (todos determinísticos — nada de `now` dentro); `INSERT` em `Events` com `nativeEventId = SYNTH_PREFIX + source.ID + ':' + new Date(startMs).toISOString()`, `payloadHash = sha256(stableStringify(payload))`, `occurredAt = new Date(endMs).toISOString()`, `actorId = null`, `normalized = JSON.stringify(payload)`.
     - `catch (e)` do INSERT: `isUniqueViolation(e)` → contar `deduped`, seguir (já feito nesta janela); senão relançar para o catch da fonte.
     - **SEMPRE** que houve síntese (ou dedupe): `await (overrides?.classify ?? ((d, o) => classifier.classifyPending(d, o)))(db, { cds: require('@sap/cds'), sourceId: source.ID, now, logger })` — PLAN §3.5: no cenário cadeia-quebrada o SCAN não roda, e sem esta chamada o sintético fica órfão.
  4. Log 1 linha por síntese: `[watchdog] tenant=<ctx.tenant> source=<ID> window=[<startISO>..<endISO>] synth=1 classified=<stats.matched>`; devolver `{ evaluated, silent, deduped, failures }`.
- `module.exports = { sweep, windowFor, SYNTH_PREFIX };`

Resolver o nome CSN de `Events`/`Sources` como os vizinhos fazem (ler como `scan.js` referencia `EVENTS`/`SOURCES` e replicar — Diretiva 1; não inventar string).

### 4.2 Call site

```js
// srv/connectors/index.js — dentro de registerAll(), após a linha :46 (scan-recovery)
// F4c — silêncio de fonte vira evento sintético no pipeline normal
// (PLAN_CTX_WATCHDOG_SILENCIO §3): detecção por ausência de eventos, síntese
// idempotente pela UNIQUE de Events, classificação imediata pelo próprio watchdog.
policies.register('silence-watchdog', (db, ctx) => watchdog.sweep(db, ctx));
```

(+ `const watchdog = require('./watchdog');` junto dos requires irmãos.)

### Validação da Etapa 4

**Estática:**

- [ ] `node --check srv/connectors/watchdog.js` sem erro
- [ ] Guarda E call site: `grep -n "silence-watchdog" srv/connectors/index.js` → 1 registro; `grep -n "function sweep" srv/connectors/watchdog.js` → 1
- [ ] `grep -n "ctx.silence:" srv/connectors/watchdog.js` → SYNTH_PREFIX; `grep -n "not like" srv/connectors/watchdog.js` → filtro anti-autoalimentação presente
- [ ] `grep -n "Date.now()" srv/connectors/watchdog.js` → **somente** em default de assinatura (`?? Date.now()`), nunca no cálculo de janela/payload (Diretiva 8)
- [ ] `grep -n "isUniqueViolation" srv/connectors/watchdog.js` → require + uso no catch

**Runtime:** coberto integralmente pela bateria da ETAPA 6 (o módulo não tem efeito observável sem harness de banco); a validação runtime desta etapa é deliberadamente a suíte da ETAPA 6 — declarado para não duplicar harness.

**Após concluir:** documentar findings.

---

## ETAPA 5 — Pack `connectivity-baseline` (Complexidade: Baixa)

**Arquivos:** `srv/packs/connectivity-baseline.v1.json` (NOVO)

### 5.1 O pack (conteúdo integral — pt+en obrigatórios, TC-F7-15)

```json
{
  "packId": "connectivity-baseline",
  "name": { "pt": "Conectividade — silêncio de ingestão", "en": "Connectivity — ingestion silence" },
  "area": "CONNECTIVITY",
  "version": "1.0.0",
  "baselineProtected": false,
  "description": {
    "pt": "Vigilância da própria ingestão: alerta quando uma fonte habilitada deixa de produzir eventos dentro da janela esperada. Desativável — silêncio pode ser esperado em ambientes de teste.",
    "en": "Watches the ingestion itself: alerts when an enabled source stops producing events within the expected window. Can be deactivated — silence may be expected in test landscapes."
  },
  "rules": [{
    "ruleKey": "source-silent",
    "name": { "pt": "Fonte sem ingestão", "en": "Source gone silent" },
    "description": {
      "pt": "Fonte habilitada não produziu nenhum evento dentro da janela esperada — auditoria desligada na origem ou cadeia de varredura quebrada.",
      "en": "An enabled source produced no events within the expected window — auditing disabled at the origin or a broken scan chain."
    },
    "field": "eventType", "operator": "EQ", "value": "source.silent",
    "criticality": "HIGH", "cooldownMinutes": 0, "notify": true
  }]
}
```

Antes de gravar: ler `srv/packs/btp-audit-baseline.v1.json` inteiro e `srv/lib/pack-sync.js:341` (descoberta por `readdirSync` — gravar o arquivo JÁ o registra) e conferir se o shape acima cobre todos os campos obrigatórios do pack existente; divergência de shape → adequar ao real (Diretiva 3), nunca ao snippet.

### Validação da Etapa 5

**Estática:**

- [ ] `node -e "const p=require('./srv/packs/connectivity-baseline.v1.json');console.log(p.packId,p.area,p.rules.length)"` → `connectivity-baseline CONNECTIVITY 1`
- [ ] `node test/lib/test-pack-sync.js` → `0 fail` (pack novo não quebra o sync do existente)
- [ ] `node test/lib/test-i18n-content.js 2>/dev/null || true` + suíte que valida pt/en de packs (medir qual é na hora — `grep -rln "btp-audit-baseline" test/lib/`) → verde

**Runtime:** distribuição real pelo `pack-sync` validada na ETAPA 8 (DEV); aqui a política não roda.

**Após concluir:** documentar findings.

---

## ETAPA 6 — Bateria discriminadora TC-WDG (Complexidade: Média)

**Arquivos:** `test/lib/test-watchdog.js` (NOVO)

Harness: mesmo padrão da suíte de política mais próxima (`test/lib/test-retention.js` — ler antes; runner `node`, contrato de saída `N pass / 0 fail` de `docs/standards/testing.md` §2). Banco: sqlite in-memory com o CSN real (`cds.deploy`) — a UNIQUE de `Events` PRECISA existir de verdade (TC-WDG-2 depende dela, não de stub).

Casos (IDs estáveis — PLAN §5.1): **TC-WDG-1** silêncio → 1 evento+1 finding (matriz com a regra ativa semeada no setup); **TC-WDG-2** `sweep()` 3× mesma janela → continua 1/1; **TC-WDG-3** `now` avançado para a janela seguinte → 2º evento; **TC-WDG-4** evento real dentro da janela → 0 sintéticos; **TC-WDG-5** grace (fonte nova) → 0; vencida a grace sem nenhuma varredura → alarma; **TC-WDG-6** só o sintético da janela anterior como "atividade" → alarma de novo; **TC-WDG-7** fonte `disabled` → 0; **TC-WDG-8** cenário cadeia-quebrada (sem SCAN algum) → finding existe (classify chamado pelo watchdog — usar `overrides.classify` espião E o caminho real); **TC-WDG-9** pisos: fonte 10 aceito / 9 recusado, digest 15 aceito / 14 recusado (contra os guards reais do service — reutilizar o harness de service da suíte existente que já exercita `cadence_below_floor`); **TC-WDG-10** estrutural: todo `value` de regra do pack ∈ `SYNTHETIC_EVENT_TYPES ∪ vocabulário` e `CONNECTIVITY` ∈ enum `PackArea` do CSN compilado; **TC-WDG-11** 2 fontes, 1ª com erro injetado → 2ª avaliada, `failures: 1`.

Prova por mutação (reverter após cada, conferindo restauração por `git hash-object` — a entrega ainda não está commitada, `git diff` não serve):

| # | Mutação (reverter após cada) | Caso que TEM de falhar |
|---|---|---|
| M1 | Remover o predicado `not like ${SYNTH_PREFIX}` da consulta de atividade | TC-WDG-6 |
| M2 | Comentar a linha `policies.register('silence-watchdog', …)` em `index.js` | caso de registro (asserção de `policies.all()` conter o nome — incluir no TC-WDG-1 setup ou caso próprio) |
| M3 | Trocar `DIGEST_FLOOR_MINUTES` por `SCAN_FLOOR_MINUTES` em `validateDigestCadence` | TC-WDG-9 (digest 14 passaria) |
| M4 | Trocar a grade fixa por `startMs = nowMs − winMs` | TC-WDG-2 (ids diferentes por chamada → duplicata) |
| M5 | Remover a chamada `classifyPending` do `sweep` | TC-WDG-8 |

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c "TC-WDG-" test/lib/test-watchdog.js` → ≥11

**Runtime:**

- [ ] Comando: `node test/lib/test-watchdog.js` → `≥11 pass, 0 fail`, exit 0
- [ ] Cada mutação M1-M5 → exit 1 apontando o caso esperado; arquivo restaurado byte a byte após cada revert (hash conferido)

**Após concluir:** documentar findings.

---

## ETAPA 7 — Registro de parâmetros + docs + ROTEIRO (Complexidade: Baixa)

**Arquivos:** `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/api/02_Ingestao_e_Fontes.md`, `docs/ROTEIRO_IMPLEMENTACAO.md`

### 7.1 `ENVIRONMENT_PARAMS.md` — 2 linhas novas na tabela (formato das existentes)

| Env | Default | Unidade | Consumidor | Doc de domínio |
|---|---|---|---|---|
| `WATCHDOG_SILENCE_CYCLES` | `3` | ciclos | `srv/connectors/watchdog.js:<linha>` — janela de silêncio = max(ciclos × cadência da fonte, mínimo) | `02_Ingestao_e_Fontes.md` |
| `WATCHDOG_MIN_WINDOW_MINUTES` | `30` | min | `srv/connectors/watchdog.js:<linha>` — piso anti-ruído da janela | `02_Ingestao_e_Fontes.md` |

(Preencher `<linha>` com a linha REAL medida após a ETAPA 4.)

### 7.2 `02_Ingestao_e_Fontes.md` — seção nova "Watchdog de silêncio"

Semântica (2 causas, janela, grade, idempotência), o evento `source.silent` (shape do payload normalizado), governança (regra do pack na matriz — desativável), pisos 10/15 e os 2 params. Sem endpoint novo → sem coleção de requests (guards e watchdog não expõem API; a regra §6.3 do PROMPT_GUIDE não é acionada — declarado).

### 7.3 ROTEIRO §4.5c — marcar o entregue

Itens 2-4 da lista ganham o marcador de entrega (mesmo estilo do item 1: `~~…~~ — **ENTREGUE em <data>** pelo par [PLAN_CTX_WATCHDOG_SILENCIO](work/PLAN_CTX_WATCHDOG_SILENCIO.md)/[PROMPT_CTX_WATCHDOG_SILENCIO](work/PROMPT_CTX_WATCHDOG_SILENCIO.md) + evidência de 1 linha`); item 5 (doc) idem. Ajustar os caminhos para `work/done/` na ETAPA N+1 quando o par for arquivado.

### Validação da Etapa 7

**Estática:**

- [ ] `grep -n "WATCHDOG_SILENCE_CYCLES\|WATCHDOG_MIN_WINDOW_MINUTES" docs/runtime/ENVIRONMENT_PARAMS.md` → 2 linhas com `arquivo:linha` real
- [ ] `node test/lib/test-env-registry.js` → `0 fail` (o guard de registro reconhece os params novos)
- [ ] `grep -n "source.silent" docs/api/02_Ingestao_e_Fontes.md` → ≥1
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação/registro; nenhum caminho de código.

**Após concluir:** documentar findings.

---

## ETAPA 8 — Validação consolidada + cadeia no DEV (Complexidade: Alta)

**Arquivos:** somente execução.

Registrar o baseline do HEAD **antes** de atribuir qualquer falha a esta entrega — só contam regressões introduzidas aqui.

**Runtime (obrigatória — porta 3):**

- [ ] `npm test` → sem regressão vs baseline da ETAPA 0 (+ os TC-WDG novos); anotar contagens na tabela de findings
- [ ] `npm run lint` → exit 0
- [ ] **Deploy DEV** (receitas provadas da CONSOLIDACAO_FRONT/OCP_MOTOR): conferir HANA (`cf service mav-context-engine-hana-free` — se `serviceStopped`, religar via `cf update-service … -c '{"data":{"serviceStopped":false}}'`); build de caminho sem acento (`subst X: <repo>`; `mbt build` de `X:`); `cf deploy` do MTA
- [ ] **Cadeia §5.2 do PLAN** no tenant de teste:
  1. Semear matriz com a regra `source-silent` ativa (via API, sem tocar config de cliente real — receita da nota de fecho OCP_MOTOR).
  2. Silenciar a fonte (revogar credencial da destination OU desligar auditoria na origem).
  3. Após 1 janela: probe no droplet (**`cds.model` linkado ANTES do `connect`** — armadilha conhecida) → `SELECT` de `Events` com `nativeEventId LIKE 'ctx.silence:%'` → **1 linha**; `Findings` da regra → **1**; segunda execução do tick → contagens **inalteradas**.
  4. Digest: `Notifications` `SENT` com `messageId` real (`<…@…>` — UUID puro = falso-SENT, L1).
  5. Religar a fonte → janela seguinte sem sintético novo.
  Colar os outputs reais (SQL + log `[watchdog]`) na tabela de findings.
- [ ] Ambiente genuinamente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<NN>` (comando + output esperado + bloqueador); o par NÃO é arquivado com ela aberta.

---

## ETAPA 9 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN associado.

> Última etapa, sempre. **Operações git (commit/branch/push/PR/merge) NUNCA são etapa** — são exclusivas do operador humano; o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 9.1 Dívidas resolvidas por este PROMPT

Nenhuma DT pré-existente é fechada por esta entrega (conferir com `grep -n "watchdog\|silêncio\|CONNECTIVITY" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → se aparecer alguma pertinente, fechar via fluxo `/close-dt`). Registrar na RESOLVIDA a seção-marco da entrega (contagens de teste + evidência runtime da ETAPA 8).

### 9.2 Dívidas novas residuais criadas por este PROMPT

- [ ] Se a ETAPA 8 deixou `DT-VALIDATION-RUNTIME-PENDING-*`: registrar nos DOIS registries e **não arquivar**.
- [ ] Qualquer DT nova da execução: CONSOLIDADA (seção própria) + PENDENTES (faixa de severidade) no mesmo ato.

### 9.3 Arquivamento do par (somente com as 3 portas atravessadas e nenhuma `DT-VALIDATION-RUNTIME-PENDING-*` ativa)

- [ ] Nota de fecho no PLAN (blockquote `✅ EXECUTADO E VALIDADO EM RUNTIME` + o que a execução ensinou) e `Status: Executado`.
- [ ] `mv docs/work/PROMPT_CTX_WATCHDOG_SILENCIO.md docs/work/done/` e `mv docs/work/PLAN_CTX_WATCHDOG_SILENCIO.md docs/work/done/` — ajustando os links internos do par (padrão das moções anteriores: `](../x/` → `](../../x/`, irmãos de `work/` ganham `../`, irmãos de `done/` viram diretos).
- [ ] Links cruzados: `grep -rln "work/PLAN_CTX_WATCHDOG_SILENCIO\|work/PROMPT_CTX_WATCHDOG_SILENCIO" docs/ srv/ test/ | grep -v "/done/"` → trocar cada hit para `work/done/…` (inclui ROTEIRO §4.5c/§"reescopo", ADR-0027:65, ADR-0028:74).
- [ ] DoD parcial → **NÃO mover**; nota `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`

### Validação da Etapa 9

- [ ] `grep -rn "DT-VALIDATION-RUNTIME-PENDING" docs/debt/ | grep -i watchdog` → 0 (ou par não movido)
- [ ] `ls docs/work/done/PROMPT_CTX_WATCHDOG_SILENCIO.md docs/work/done/PLAN_CTX_WATCHDOG_SILENCIO.md` → presentes (se arquivado); ausentes de `docs/work/`
- [ ] `grep -rln "work/PLAN_CTX_WATCHDOG_SILENCIO" docs/ | grep -v done` → 0
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador) | Baixa | somente leitura |
| 1 | `PackArea String(20)` + `CONNECTIVITY` | Baixa | `db/schema.cds` |
| 2 | Pisos 10/15 desacoplados + ajuste de testes | Baixa | `srv/service.js`, testes medidos |
| 3 | Vocabulário `source.silent` | Baixa | `srv/connectors/normalize.js` |
| 4 | `watchdog.js` + call site | Alta | `srv/connectors/watchdog.js`, `index.js` |
| 5 | Pack `connectivity-baseline` | Baixa | `srv/packs/connectivity-baseline.v1.json` |
| 6 | Bateria TC-WDG-1..11 + mutações M1-M5 | Média | `test/lib/test-watchdog.js` |
| 7 | Params + docs + ROTEIRO §4.5c | Baixa | `docs/runtime/*`, `docs/api/*`, ROTEIRO |
| 8 | Validação consolidada + cadeia no DEV | Alta | somente execução |
| 9 | Sync de registries de dívida + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9. (2 e 3 são independentes entre si; 4 depende de 3; 5 depende de 1; 6 depende de 2+4+5.)

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | `const READERS` está em `srv/connectors/readers.js:22`, não `:23` como o PROMPT anotou | Nenhum — âncora viva e pré-requisito integrado (`git log` → `e0c2ac8`, working tree == HEAD) | Medição registrada; nada a corrigir no código |
| F2 | 3 | 🟠 Média | O guard `PACK×TABELA` (`test/lib/test-normalize.js:160-161`) é **hard-wired** ao `btp-audit-baseline`: `require`-a pelo nome e só varre as regras dela. O 2º pack do produto nasceria **sem nenhuma cobertura** de vocabulário | Regra de pack novo com `value` que nenhum mapper emite passaria verde e nunca casaria evento — falha silenciosa de conteúdo | **TC-WDG-10 generalizado**: varre `packs.catalog()` inteiro (todo pack, toda regra) contra `CANONICAL_TABLE ∪ SYNTHETIC_EVENT_TYPES` e confere a `area` contra o enum do CSN. O guard antigo fica onde está (não regrediu) |
| F3 | 4 | 🔴 **Alta** | O payload hasheado especificado no PROMPT §4.1 (e no PLAN §3.4) inclui `scanWatermarkTo` e `lastEventAt` — **os dois mudam dentro da janela**. Como a UNIQUE é `(source, nativeEventId, payloadHash)`, hash diferente com o mesmo `nativeEventId` **não colide** | Duplicata de evento sintético por janela **no cenário principal**: com a origem muda, os scans seguem verdes e o watermark avança a cada ciclo — até 3 sintéticos por janela com o default, e 1 finding para cada | Separação **identidade × diagnóstico**: `payloadHash` cobre só `{eventType, sourceId, windowStart, windowEnd, expectedEveryMinutes, cycles}`; `scanWatermarkTo`/`lastEventAt` seguem em `normalized`, fora do hash (`srv/connectors/watchdog.js:158-181`). Caso **TC-WDG-2b** (watermark avançando entre sweeps) + mutação **M6** provam — e M6 derruba **só** esse caso, isto é, sem ele o defeito passaria verde |
| F4 | 8 | 🟠 Média | Duas suítes existentes amarravam **contagem exata** ao estado do produto: `test-scan-pipeline` fixava as "5 políticas" e `test-rule-motor` (TC-F2-4b) fixava `list.length === 1` com `list[0]` | O artefato novo (6ª política, 2º pack) derruba suítes que não são sobre ele — e a versão por posição esconderia a regressão real de quem importa | Política: lista atualizada para 6 **mantendo a asserção nominal** (é ela que prova guarda E call site). Catálogo: asserções migradas de posição/contagem para `find(packId)` + piso `>= 2`, e ganhou a asserção nova de que o pack opt-in **não** nasce instalado |
| F5 | 6 | Info | Fixture do TC-WDG-5 ancorava `createdAt` em `Date.now()` enquanto o sweep recebe o relógio **injetado** (`T0`) | Caso passaria ou falharia conforme a hora em que a suíte rodasse (flakiness que só aparece semanas depois) | `createdAt` ancorado em `T0` (`test/lib/test-watchdog.js`, `seedSource`), com o porquê no comentário |
| F6 | 8 | Info | Sem **nenhuma** matriz ativa no tenant, o classificador adia a classificação inteira ("classificação ADIADA") — o sintético fica `classifiedAt` NULL até a primeira ativação | Comportamento pré-existente da F5, idêntico para evento de fonte e sintético; **não** é o gap que a M5 protege (esse é "o watchdog não chama classify") | Nada a corrigir. Medido no DEV: com matriz ativa, o mesmo sintético foi classificado (`classified=490 matched=1` na 1ª ativação; `classified=1 matched=1` no probe do digest) |
| F7 | 2/7 | Info | Documento ativo defasado pela própria entrega: `test-rule-motor.js:97` dizia "Piso: 5 min < 15" e `ENVIRONMENT_PARAMS.md` listava só `scan-recovery` como consumidora do `WORKER_POLICY_INTERVAL_MS` | Leitor seria induzido ao piso velho e à lista velha de políticas | Ambos corrigidos na mesma janela |
| F8 | 8 (revisão adversarial) | 🔴 **Alta** | **A janela de MEDIÇÃO era a grade, não uma janela real.** `hasRealActivity` recebia o início do slot, então o look-back efetivo era `now − slotStart` — de ~0 a `winMs`. O PLAN §3.7 e o PROMPT §4.1 especificavam exatamente isso | **Falso positivo em fonte SAUDÁVEL a cada virada da grade.** Reproduzido por mim antes de corrigir: fonte de cadência 60 com evento às 11:55, tick às 12:04 → `silent=1`, com o próprio payload se autodenunciando (`lastEventAt=11:55` num alarme que afirma 180 min de silêncio). Como o 1º tick após cada fronteira cai 0–10 min dentro do slot novo, seria ~8 alarmes falsos HIGH por dia por fonte (48 no piso de 10 min) — o produto avisando errado é pior do que não avisar | **Duas janelas separadas**: o slot da grade fica **só** para a identidade (`nativeEventId`), e a medição passa a ser **deslizante** `[now − winMs, now]` (`srv/connectors/watchdog.js:105-111` + `:158-160`), a mesma disciplina que a grace já usava. `occurredAt` passou a ser o **instante da detecção** (o fim do slot está no futuro — evento datado à frente do relógio desordena retenção, extração e leitura humana). Caso **TC-WDG-4b** + mutação **M7** provam |
| F9 | 8 (revisão adversarial) | 🟠 Média | O fix do F3 foi **incompleto**: `expectedEveryMinutes` e `windowEnd` continuavam dentro do hash, e a cadência é editável pelo cliente. As grades **aninham** (toda fronteira de 180 min também é de 60/30), então um `PATCH` de cadência mantém o slot e muda o hash | Reproduzido por mim: `PATCH scanEveryMinutes 60→20` no mesmo slot gravava um **2º sintético com `nativeEventId` idêntico** → 2 findings → 2 linhas no mesmo digest | `payloadHash = identityHash(sourceId, slotStart)` — função **exata** do que o id codifica (`srv/connectors/watchdog.js:113-126`); cadência, ciclos e slotEnd desceram para o diagnóstico. Caso **TC-WDG-2c** + mutação **M8** provam |
| F10 | 8 (revisão adversarial) | 🟠 Média | Contratos publicados continuavam dizendo **piso 15** depois da mudança: `db/schema.cds:174`, `docs/api/01_Motor_de_Regras.md:148` e `:177`, `docs/features/03_Ingestao_e_Normalizacao.md:47`, `docs/ROTEIRO_IMPLEMENTACAO.md:144` | Integrador que lê a doc de API programaria `12` como recusa — e o backend aceita. Doc de API é contrato do produto | Os 5 pontos corrigidos para 10, sempre dizendo explicitamente que **o piso de digest permanece 15**; a tabela da doc de API ganhou a linha do `DIGEST_FLOOR_MINUTES` |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | **Nenhuma DT nova.** As 3 portas do DoD foram atravessadas com evidência real (suíte 42/42, 6 mutações discriminadoras, cadeia §5.2 completa no HANA do DEV incluindo o digest com `deliveryId` real) — não há `DT-VALIDATION-RUNTIME-PENDING` a registrar | — | — |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO (worker + persistência de eventos)

### Resumo de mudanças (factual)

- Política nova `silence-watchdog` no registry do worker (tick por tenant) que INSERE em `Events` e chama `classifyPending`.
- `SCAN_FLOOR_MINUTES` 15→10; `DIGEST_FLOOR_MINUTES = 15` nova, usada em `validateDigestCadence`.
- `PackArea` `String(10)`→`String(20)` + valor `CONNECTIVITY`; pack novo `connectivity-baseline.v1.json` (auto-registrado por `readdirSync`).
- Vocabulário: `SYNTHETIC_EVENT_TYPES = ['source.silent']` exportado por `normalize.js`.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Linha de `Events` | `nativeEventId` com prefixo `ctx.silence:` (`watchdog.js`) | 1 por (fonte silenciosa × janela), `occurredAt` = fim da janela | `SELECT NATIVEEVENTID, OCCURREDAT FROM <schema>_EVENTS WHERE NATIVEEVENTID LIKE 'ctx.silence:%'` |
| Política registrada | `silence-watchdog` (`srv/connectors/index.js`) | presente em `policies.all()`; linha `[watchdog]` no log do worker a cada tick com fonte silenciosa | `cf logs mav-ctx-worker --recent \| grep watchdog` |
| Guard de digest | `DIGEST_FLOOR_MINUTES` (`srv/service.js`) | `digestEveryMinutes: 14` → 422 `cadence_below_floor` citando 15 | request PATCH de matriz |
| Guard de fonte | `SCAN_FLOOR_MINUTES` (`srv/service.js:66`) | `scanEveryMinutes: 10` → 201/200 | request POST/PATCH de fonte |
| Coluna `AREA` | `PackArea` no DDL | `NVARCHAR(20)`; linha do pack com `CONNECTIVITY` | `SELECT AREA FROM <schema>_…PACKS…` (nome físico conforme deploy) |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| driver hana/sqlite (via cds) | `db.run(INSERT…)` em violação de UNIQUE | lança erro com `code: 301` (HANA) / `errcode: 1555\|2067` (sqlite) | `srv/lib/errors.js:241-247` (`isUniqueViolation`, medido no PROMPT_CTX_GUARDRAILS_CUD) |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| Fonte muda janela após janela sem 2º finding | filtro anti-autoalimentação removido/invertido (`watchdog.js`, predicado `not like`) |
| Sintéticos duplicados na mesma janela | grade fixa quebrada (`windowFor` ancorado em `now`) ou UNIQUE ausente no deploy |
| `Events` sintético com `classifiedAt` NULL perpétuo | chamada `classifyPending` removida do `sweep` (cenário cadeia-quebrada) |
| E-mail a cada 10 min de digest | `validateDigestCadence` regrediu para `SCAN_FLOOR_MINUTES` |
| Pack invisível no tenant | `pack-sync` não descobriu o JSON (nome fora do padrão `*.v1.json` / shape divergente) |

### Comandos de smoke profundo

```bash
# 1) sintéticos e idempotência (droplet, cds.model linkado antes do connect)
SELECT NATIVEEVENTID, OCCURREDAT, CLASSIFIEDAT FROM <schema>_EVENTS WHERE NATIVEEVENTID LIKE 'ctx.silence:%' ORDER BY OCCURREDAT DESC;
# 2) findings da regra
SELECT COUNT(*) FROM <schema>_FINDINGS F JOIN <schema>_RULES R ON F.RULE_ID=R.ID WHERE R.RULEKEY='source-silent';
# 3) política viva
cf logs mav-ctx-worker --recent | grep -E "watchdog|política"
```

### Cobertura runtime conhecida

- **Suíte default:** TC-WDG-1..11 (`test/lib/test-watchdog.js`) cobre detecção, idempotência, grace, anti-autoalimentação, classify e pisos.
- **Opt-in / E2E:** cadeia da ETAPA 8 no DEV (silenciar fonte real → digest com messageId).
- **Smoke manual obrigatório:** religar a fonte silenciada e confirmar que a janela seguinte não sintetiza (TC-WDG-4 em produção).
