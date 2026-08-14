# PROMPT — Retenção e housekeeping das tabelas do tenant (expurgo por janela via fila única)

**Ref:** [PLAN_CTX_RETENCAO_DADOS.md](PLAN_CTX_RETENCAO_DADOS.md) (par na mesma pasta; fonte da verdade das decisões — este PROMPT executa, não re-decide); [ADR-0016](../../architecture/adr/ADR-0016-job-orchestration-unica.md) (fila única — mecânica intocada); referências de harvest **para LEITURA e adaptação, nunca import** (P1): `../sentinel/srv/lib/retention-purge.js` (preâmbulo `:456`, `RETENTION_OWNED :473`, `RETENTION_EXEMPT :511`), `../sentinel/test/lib/test-retention-coverage.js` (molde CV-0..CV-5), `../sentinel/srv/lib/customer-param-registry.js:33-36` (lição do clamp de leitura); moldes internos: política idempotente `srv/lib/notify/digest.js:503` (`schedule`) + enqueue `:557`, executor com ctx `srv/worker/loop.js:103`, suíte node-puro `test/lib/test-job-queue.js`, suíte cds.test com saída fd 2 `test/lib/test-authz.js:24-39`, teste dirigido pelo CSN `test/lib/test-referential-map.js`; contrato de suítes [../standards/testing.md](../../standards/testing.md); deploy e SQL do DEV: [../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md) §3 (deploy) e §4 (script `hdb` via `cf ssh` — o caminho usado hoje na conferência de duplicatas).
**Pré-requisito:** F3/F5/F6 arquivadas em `done/` (verificadas na ETAPA 0). A entrega de hoje ([PROMPT_CTX_GUARDRAILS_CUD](PROMPT_CTX_GUARDRAILS_CUD.md)) está no working tree e **desloca âncoras que o PLAN cita** — as linhas deste PROMPT já são as de 2026-08-14, re-medidas.
**Resultado:** toda entidade `mav.context.*` do CSN classificada em exatamente um de dois mapas canônicos, com teste que FALHA nomeando entidade nova sem decisão. Job `RETENTION` na fila única (claim/lease/teto/backoff), enfileirado ≤ 1×/tenant/24 h por política idempotente; o executor expurga em lotes de 500 com `affectedRows` conferido: linhas terminais/classificadas **fora da janela** somem, linhas dentro da janela e não-terminais (`QUEUED`/`RUNNING`/`NEW`/`PENDING`/`classifiedAt NULL`/evento com Finding sobrevivente) **permanecem** — provado local (sqlite semeado) e no DEV (SQL bruto: `COUNT(*)` das vencidas → 0; `JobRuns` com `RETENTION COMPLETED`; índice novo em `M_INDEXES`). Overrides por tenant respeitados com clamp na leitura (`999999` vira teto com WARN; tier desconhecido vira `FREE` com WARN — nunca crash, nunca "retenção desligada de fato"). `RETENTION_EVENTS_DAYS` nasce **0 = desligado** (gate F6b).

Entrega **CRÍTICA** (o produto ganha seu primeiro apagador de tabelas — persistência transacional em lote, dentro do worker/fila): a seção `ATALHO DE VALIDAÇÃO PROFUNDA` ao final fica mantida e preenchida.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar o que o repo já prova: política que só enfileira, idempotente (`digest.schedule` `srv/lib/notify/digest.js:503`, enqueue `:557`); executor com assinatura `(job, ctx)` e ctx `{ tenant, subdomain, db, logger, signal }` (`srv/worker/loop.js:103`); leitura de plataforma com aliases quotados (`listActiveTenants`, `srv/lib/platform-reader.js:98-110`); registry fechado de knobs (`srv/lib/tenant-settings-registry.js`); suítes no contrato 0/42/FAIL com os moldes citados no **Ref**.
2. **Zero breaking changes** — Schema aditivo (enum + 1 campo + índices); `runJob`/`policyTick` ganham `plan` como acréscimo (nenhum contrato muda); nenhum knob existente muda de faixa; `registerAll` só ganha 2 registros novos.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. As linhas citadas foram medidas em **2026-08-14**, JÁ COM a entrega GUARDRAILS_CUD no working tree; o arquivo evolui.
4. **Validação de premissas externas** — Toda âncora, entidade, arquivo do harvest e ausência esperada é verificada na ETAPA 0; o empacotamento de `db/src/*.hdbindex` pelo build é **GATE** (ETAPA 1) antes de os índices serem escritos.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — `@cds.on.insert: $now` em campo novo de entidade `cuid` (sem `managed`) e a sintaxe `.hdbindex` são as duas prescrições fora do padrão já provado no repo: a primeira é validada por TC-RET-12 (a linha nova ganha `createdAt` de fato), a segunda pelo deploy DEV (elo 6 — `M_INDEXES`); erro de sintaxe HDI falha o deploy **nomeando o arquivo** (correção trivial no escopo da etapa, não parada).
7. **Contrato de retorno de lib externa** — contratos que controlam fluxo nesta entrega:
   - **`affectedRows`** (`srv/lib/job-queue.js:55-66`, contrato MEDIDO — reusar, nunca reimplementar): `number` finito → ele mesmo; `{ changes: n }` (**o shape do @cap-js/sqlite E do @cap-js/hana em DML**) → `n`; `{ rowCount: n }` → `n`; array → `length`; **qualquer outra coisa → `0` com WARN** — 0 é o lado seguro ("não venci"), o laço de lotes aborta em vez de reportar expurgo fantasma (P6).
   - **`hdb` no platform-reader**: colunas voltam na CAIXA do banco — todo SELECT usa alias quotado (`PARAMNAME AS "paramName"`), molde `platform-reader.js:104`; sem binding → `[]` com WARN, nunca throw.
   - **`cds.load('db')`/CSN** (teste de cobertura): `definitions` com `kind: 'entity'`; elementos com `type`/`target`; enums em `definitions['mav.context.JobStatus'].enum` — mesmo uso do `test/lib/test-referential-map.js` de hoje.
   - **`defaultsForTier` LANÇA para tier desconhecido** (`tenant-settings-registry.js:45-52`, medido: `throw new Error('Tier desconhecido: …')`) e a coluna `PLAN` da plataforma é `String(20)` livre (`db-platform/schema.cds:21`) — é exatamente por isso que `clampSetting` normaliza o tier ANTES de chamar (§3.4 do PLAN; TC-RET-7).
8. **Contrato de suíte (0/42/FAIL)** — exit `0`/`42`(SKIP com linha `SKIP: <motivo>`; SÓ ambiente — SKIP indevido é guarda inerte)/outro=FAIL. Suíte node-puro (coverage, registry) usa `console.log` (molde `test-job-queue.js`); suíte que sobe `cds.test` usa `say = fs.writeSync(2, …)` porque o cds.test captura console (molde `test-authz.js:24-31`); fecho `OK — N caso(s), nenhum falhou.` + `process.exit`.
9. **Harvest é leitura, nunca import (P1)** — ler os 3 arquivos do Sentinel citados no **Ref** antes das ETAPAs 3–5; `grep -rn "sentinel/" srv/ test/ --include=*.js` → **0** no fecho.
10. **Fronteiras de SQL e de mecânica (P2/P5)** — `srv/lib/retention.js` é 100% CQN (`grep -c "db.run(\`\|SELECT \* FROM" srv/lib/retention.js` → 0) e sem `setInterval`; SQL cru novo SOMENTE dentro de `srv/lib/platform-reader.js` (2º ponto único autorizado). O lint da entrega anterior está ativo: `console.*` em `srv/**` é ERRO — logging via `ctx.logger`/`cds.log`.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira. **A probe da ETAPA 1 é GATE:** build local que NÃO empacote `db/src/*.hdbindex` derruba a decisão §3.5 do PLAN → PARAR (as alternativas B/C foram rejeitadas lá; reabri-las é ato do PLAN, não da execução).
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada** — a validação DEV (ETAPA 11) exige `npm run build`/`mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador. Ambiente genuinamente indisponível (sem login/credencial) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador; o par não é arquivado com ela aberta.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

Nenhuma tabela do tenant tem expurgo — `Events`, `Findings`, `Jobs`, `Notifications` e `ConsumptionCounters` crescem para sempre em HANA por-tenant, e não existe sequer a decisão "quem apaga isso?" por entidade. A entrega: dois mapas canônicos onde **declarar é ligar** (o executor itera o mapa; entidade nova sem decisão quebra o teste de cobertura), um executor `RETENTION` na fila única, knobs por tenant com clamp na leitura, e 3 índices HDI para os predicados varridos em loop. Justificativas, alternativas rejeitadas e riscos: PLAN §§1–3 e 6. `RETENTION_EVENTS_DAYS` nasce **0 = desligado** — `Events.normalized` é hoje a única cópia do dado; quem liga é a F6b (archive-before-purge).

**DTs desta entrega (decidido no PLAN §3.6 — a ETAPA 12 só executa):** o gatilho da `DT-CTX-TIER-FLOOR-01` **dispara** (`listTenantSettings` passa a existir no platform-reader) → a DT sai de REPRESADAS para PENDENTES com o resíduo reduzido (settings no caminho de REQUEST + decisão fail-open×fail-closed — fora deste escopo, que só consome settings no worker). A `DT-CTX-PURGE-QUEUE-01` **não dispara** (nada de fila no sidecar) → reconferência datada na linha. Nenhuma DT é fechada por esta entrega.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN redigido em 2026-08-11; PROMPT em 2026-08-14 com âncoras **re-medidas após a entrega GUARDRAILS_CUD** (que deslocou o schema e o service). Se a execução ocorrer **>7 dias** depois de 2026-08-14, re-validar todos os greps e abortar/atualizar em divergência. Regra permanente: re-ancorar por **nome de entidade/símbolo**; número de linha é conveniência.

### 0.1 Pré-requisitos arquivados

- [ ] `ls docs/work/done/PLAN_CTX_JOB_ORCHESTRATION.md docs/work/done/PLAN_CTX_CLASSIFY_NOTIFY.md docs/work/done/PLAN_CTX_EVIDENCIA.md docs/work/done/PROMPT_CTX_GUARDRAILS_CUD.md` → os 4 existem.

### 0.2 Ancoragem no alvo (linhas de 2026-08-14)

`db/schema.cds` (por nome; linha de hoje entre parênteses):

- [ ] `grep -n "^type JobKind" db/schema.cds` → **:57** — enum com `SCAN/DIGEST/EXPORT/INGEST` e **sem** `RETENTION` (`grep -c "RETENTION" db/schema.cds` → **0**); `CANCELLED` segue **comentado** `PENDENTE-CONSUMIDOR(F6)` (`:70-72`) — tratar como desenho, não como estado real.
- [ ] Entidades: `Events :393` (`occurredAt`/`classifiedAt`/`normalized not null`) · `Jobs :423` (`modifiedAt` via managed; `NULL = job legado` `:427`) · `Findings :455` (`detectedAt`; `event … not null`) · `Notifications :488` (**sem `createdAt`**; `sentAt : Timestamp` nullable; `findings : Composition of many Findings` no corpo — deep-delete que a ordem canônica neutraliza) · `CooldownStates :508` · `Extractions :592` · `ObjectRegistry :633` · `ObjectAccessLog :657` · `ConsumptionCounters :669` (`period : String(7)`) · `RuleVersions :351` · `MatrixVersions :302`.
- [ ] `ls db/src/ 2>/dev/null` → vazio/inexistente (`grep -rn "hdbindex" db/` → 0 — os 3 índices são novos).

Fila, worker e wiring:

- [ ] `grep -n "function affectedRows" srv/lib/job-queue.js` → **:55**; claim `status = 'QUEUED' AND scheduledAt <= ?` em `:102`/`:108`.
- [ ] `srv/worker/loop.js`: ctx do executor `:103` (`{ tenant, subdomain, db, logger, signal }`); `runJob` `:55` (assinatura `runJob(db, tenantId, job, subdomain)`); call site `:148` (dentro do `for (const t of tenants)` de `:138` — `t` em escopo); `policyTick` `:184` com ctx da política em `:196`; `no_executor_for_kind` `:68`.
- [ ] `srv/connectors/index.js`: `registerAll` `:35-50` (3 executors + 4 políticas hoje; `grep -c "RETENTION\|retention" srv/connectors/index.js` → **0**).
- [ ] `srv/worker/index.js`: `registerAll()` no boot `:24`; `createPlatformReader` + `createLoop` `:52-58`.

Registry, plataforma e consumidores de referência:

- [ ] `srv/lib/tenant-settings-registry.js` (55 linhas): `REGISTRY` com **3** knobs (`PURGE_GRACE_DAYS`/`MAX_SOURCES`/`MIN_SCAN_MINUTES`); `TIER_DEFAULTS` `FREE/STANDARD`; `defaultsForTier` **lança** para tier desconhecido (`:45-52`); `grep -c "clampSetting\|RETENTION_" srv/lib/tenant-settings-registry.js` → **0**.
- [ ] `srv/lib/platform-reader.js`: `createPlatformReader :71`; `listActiveTenants :98` projetando `plan` (`:104`, aliases quotados); `grep -c "listTenantSettings" srv/lib/platform-reader.js` → **0**.
- [ ] `db-platform/schema.cds`: `plan : String(20) … default 'FREE'` `:21`; `entity TenantSettings :31`.
- [ ] Predicados que os índices servem: classifier `{ source_ID, classifiedAt: null }` `srv/lib/classifier.js:314` (**não** `:255` do PLAN — drift já anotado); digest `status: 'NEW', matrix_ID …` `srv/lib/notify/digest.js:327`; `FAILED` gravado **sem** `sentAt` `:348-355` (o caminho `:357-362` grava com); `schedule` idempotente `:503`, enqueue `:557`.
- [ ] `grep -rn "DELETE.from" srv/ --include=*.js` → **3 hits**: `srv/service.js:1260` e `srv/lib/pack-sync.js:508` (restaurações de matriz) **+ `srv/lib/referential-integrity.js:165`** (LIMPA do G4, entregue hoje — o PLAN §7 dizia 2; o critério correto agora é 3 e `retention.js` será o 4º e único apagador por janela).
- [ ] Ausências (novos): `ls srv/lib/retention.js test/lib/test-retention.js test/lib/test-retention-coverage.js` → nenhum existe.
- [ ] Harvest (P1): `ls ../sentinel/srv/lib/retention-purge.js ../sentinel/test/lib/test-retention-coverage.js ../sentinel/srv/lib/customer-param-registry.js` → os 3 existem; `grep -n "RETENTION_OWNED" ../sentinel/srv/lib/retention-purge.js` → `:473`.
- [ ] F6b travada no roteiro: `grep -n "4.7b" docs/ROTEIRO_IMPLEMENTACAO.md` → seção existe (linha ~268).

### 0.3 Baseline

- [ ] `npm test` → anotar o sumário (hoje: **28 suítes / 28 pass / 0 fail / 0 skip**) na tabela de findings.
- [ ] `npm run lint` → exit 0; `git log --oneline -1` → anotar o HEAD.

**Runtime:** n/a (only static) — leitura/verificação; o `npm test` de 0.3 apenas registra o estado pré-entrega.

---

## ETAPA 1 — Probe GATE: o build empacota `db/src/*.hdbindex`? (Complexidade: Baixa — bloqueador)

**Arquivos:** `db/src/probe-gate.hdbindex` (temporário — removido na própria etapa).

A decisão §3.5 do PLAN (índice como artefato nativo HDI) depende de `cds build --production` levar `db/src/` para `gen/db` — que é a FONTE do deploy por assinatura do sidecar (`mta.yaml:12-16`: "gen/db … é a FONTE dos artefatos que o sidecar deploya por assinatura"). Provar ANTES de escrever os 3 índices reais:

1. Criar `db/src/probe-gate.hdbindex` com uma linha de comentário (`-- probe`).
2. `npm run build` → exit 0.
3. `ls gen/db/src/probe-gate.hdbindex` → **existe** (o build copia `db/src/` para dentro de `gen/db`).
4. Remover `db/src/probe-gate.hdbindex`.

**GATE:** se o passo 3 falhar (o build ignora `db/src/`), a premissa da §3.5 caiu — **PARAR** e devolver ao PLAN (protocolo item 5).

### Validação da Etapa 1

**Estática:**

- [ ] `ls db/src/ 2>/dev/null | wc -l` → 0 (probe removida)

**Runtime:**

- [ ] Comando: `npm run build` + `ls gen/db/src/`
  Output esperado: build exit 0 **e** o arquivo-probe listado dentro de `gen/db/src/` (colar a linha do `ls` na tabela de findings antes de remover)

**Após concluir:** documentar findings (resultado do GATE).

---

## ETAPA 2 — Schema: `RETENTION` no enum + `Notifications.createdAt` (Complexidade: Baixa)

**Arquivos:** `db/schema.cds`

### 2.1 Enum (`:57-62`)

```cds
type JobKind : String(10) enum {
  SCAN      = 'SCAN';
  DIGEST    = 'DIGEST';
  EXPORT    = 'EXPORT';
  INGEST    = 'INGEST';
  RETENTION = 'RETENTION';   // expurgo por janela (PLAN_CTX_RETENCAO_DADOS); 9 chars, cabe no String(10)
}
```

### 2.2 `Notifications.createdAt` (entidade `:488`)

Acrescentar ao corpo da entidade (junto de `sentAt`):

```cds
  // Âncora temporal do expurgo (PLAN_CTX_RETENCAO_DADOS): `sentAt` fica NULO em
  // PENDING e no FAILED gravado por srv/lib/notify/digest.js:348-355 — sem esta
  // coluna, notificação que nunca saiu viveria para sempre. Só createdAt (sem o
  // aspecto managed completo): createdBy/modifiedAt não teriam consumidor (P4).
  createdAt : Timestamp @cds.on.insert: $now;
```

### Validação da Etapa 2

**Estática:**

- [ ] `grep -n "RETENTION = 'RETENTION'" db/schema.cds` → 1 hit dentro de `JobKind`
- [ ] `grep -n "createdAt : Timestamp @cds.on.insert" db/schema.cds` → 1 hit dentro de `Notifications`
- [ ] `npx cds compile srv` → exit 0

**Runtime:** n/a (only static) — o efeito (linha nova ganha `createdAt`; job `RETENTION` aceito pela fila) é provado por TC-RET-12 e pela suíte da ETAPA 8; nenhum caminho é exercitável antes de o executor existir.

**Após concluir:** documentar findings.

---

## ETAPA 3 — Registry: 4 knobs + `clampSetting` (clamp de LEITURA) (Complexidade: Média)

**Arquivos:** `srv/lib/tenant-settings-registry.js`, `test/lib/test-settings-registry.js`

Ler antes: `../sentinel/srv/lib/customer-param-registry.js:33-36` (a lição: validar só na escrita reabre o buraco do `paramValue='999999'` gravado por outro caminho).

### 3.1 `REGISTRY` — 4 entradas novas (faixas do PLAN §2.1/§4.2)

```js
  // Retenção (PLAN_CTX_RETENCAO_DADOS §2.1) — janelas em DIAS, por tenant.
  RETENTION_JOBS_DAYS:          { type: 'int', min: 7,  max: 365, default: 30 },
  RETENTION_FINDINGS_DAYS:      { type: 'int', min: 30, max: 730, default: 180 },
  RETENTION_NOTIFICATIONS_DAYS: { type: 'int', min: 30, max: 730, default: 180 },
  // 0 = DESLIGADO (gate F6b — archive-before-purge): Events.normalized é hoje a
  // única cópia do dado. Quando ligado (>0), o piso efetivo é floorWhenOn.
  RETENTION_EVENTS_DAYS:        { type: 'int', min: 0, max: 730, default: 0, zeroDisables: true, floorWhenOn: 30 },
```

E em `TIER_DEFAULTS`: `STANDARD` ganha `RETENTION_FINDINGS_DAYS: 365, RETENTION_NOTIFICATIONS_DAYS: 365` (mantendo os overrides existentes).

### 3.2 `clampSetting(name, raw, tier = 'FREE')` — função nova, exportada

```js
/**
 * Clamp de LEITURA — o espelho da validação de escrita, para valor que chegou
 * ao banco por qualquer caminho (hook antigo, SQL manual, bug). Lição paga na
 * referência de harvest: validar só na escrita deixa `'999999'` gravado
 * desligar a retenção DE FATO. Nunca lança: leitura de knob roda dentro do
 * worker e derrubar a política desligaria a retenção em silêncio — o pior
 * desfecho possível para um mecanismo de conformidade.
 *
 * @param {string} name  knob do REGISTRY (desconhecido → Error: é bug de call site, não de dado)
 * @param {any} raw      valor cru vindo de TenantSettings (string) ou undefined
 * @param {string} tier  plan do tenant; fora de TIER_DEFAULTS → 'FREE' com WARN (nunca throw)
 * @param {{warn?: Function}} [logger]
 * @returns {number}
 */
function clampSetting(name, raw, tier = 'FREE', logger) {
  const spec = REGISTRY[name];
  if (!spec) throw new Error(`clampSetting: knob '${name}' fora do registry fechado`);

  let effectiveTier = tier;
  if (!Object.prototype.hasOwnProperty.call(TIER_DEFAULTS, effectiveTier)) {
    logger?.warn?.(`[settings] tier desconhecido '${tier}' — usando defaults FREE`);
    effectiveTier = 'FREE';
  }
  const fallback = Number(defaultsForTier(effectiveTier)[name]);

  const n = Number(raw);
  if (raw === undefined || raw === null || raw === '' || !Number.isFinite(n)) return fallback;
  if (spec.zeroDisables && n === 0) return 0;
  const floor = spec.zeroDisables ? Math.max(spec.min, spec.floorWhenOn ?? spec.min) : spec.min;
  if (n < floor) { logger?.warn?.(`[settings] ${name}=${raw} abaixo do piso — clamp para ${floor}`); return floor; }
  if (n > spec.max) { logger?.warn?.(`[settings] ${name}=${raw} acima do teto — clamp para ${spec.max}`); return spec.max; }
  return Math.trunc(n);
}
```

Exportar `clampSetting` no `module.exports`.

### 3.3 Casos novos em `test/lib/test-settings-registry.js` (append, molde dos 6 existentes)

- knobs novos validados na escrita (faixa + default) e presentes em `defaultsForTier('FREE')`/`('STANDARD')` com os overrides de tier;
- `clampSetting`: `'999999'` → teto com WARN; `'abc'`/`undefined` → default do tier; tier `'TRIAL'` → default FREE com WARN, **sem throw**; `RETENTION_EVENTS_DAYS`: `0` → 0 (zeroDisables), `'5'` → 30 (floorWhenOn), `'45'` → 45; knob inventado → throw.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "RETENTION_" srv/lib/tenant-settings-registry.js` → ≥ 5 (4 no REGISTRY + TIER_DEFAULTS)
- [ ] `grep -n "function clampSetting" srv/lib/tenant-settings-registry.js` → 1; exportada
- [ ] `node --check` + `npx eslint srv/lib/tenant-settings-registry.js` → 0 erros

**Runtime:**

- [ ] Comando: `node test/lib/test-settings-registry.js`
  Output esperado: todos os casos `ok` (6 antigos + os novos), exit 0

**Após concluir:** documentar findings.

---

## ETAPA 4 — `listTenantSettings` no platform-reader (Complexidade: Baixa)

**Arquivos:** `srv/lib/platform-reader.js`

Método novo no objeto de `createPlatformReader` (molde exato de `listActiveTenants :98-110` — mesmo cliente, mesmos aliases quotados, mesmo fail-safe):

```js
    /**
     * Overrides de TenantSettings de UM tenant (consumidor: retention.schedule).
     * Sem binding de plataforma → [] com WARN: o clamp downstream cai nos
     * defaults do tier — fail-safe para janelas DEFAULT, nunca para "sem retenção".
     * @param {string} tenantId
     * @returns {Promise<Array<{paramName: string, paramValue: string}>>}
     */
    async listTenantSettings(tenantId) { … }
```

SQL (2º uso do ponto único autorizado — P5): `SELECT PARAMNAME AS "paramName", PARAMVALUE AS "paramValue" FROM <schema>.MAV_CONTEXT_PLATFORM_TENANTSETTINGS WHERE TENANT_TENANTID = ?` com o mesmo mecanismo de schema/binding que `listActiveTenants` usa.

**Consumo (decisão §4.3 do PLAN, não reabrir):** `retention.js` usa **reader lazy singleton** no módulo (criado na primeira chamada de `schedule`) — o `registerAll` roda no boot do worker (`srv/worker/index.js:24`) ANTES de o reader de `:52` existir; o lazy resolve a ordem sem inverter o wiring. Custo declarado no PLAN: 2ª conexão `hdb` por processo do worker.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -n "listTenantSettings" srv/lib/platform-reader.js` → definição no objeto do reader
- [ ] `grep -n 'AS "paramName"' srv/lib/platform-reader.js` → 1 (alias quotado — pitfall da caixa HANA)
- [ ] `node --check` + `npx eslint srv/lib/platform-reader.js` → 0 erros

**Runtime:** n/a (only static) — sem binding de plataforma no ambiente local o método devolve `[]` com WARN por desenho; o caminho real é provado no DEV (ETAPA 11, elo 1) e o comportamento fail-safe por TC-RET-7.

**Após concluir:** documentar findings.

---

## ETAPA 5 — `srv/lib/retention.js`: mapas + resolve + política + executor (Complexidade: Alta)

**Arquivos:** `srv/lib/retention.js` (**novo** — coração da entrega)

Ler antes: `../sentinel/srv/lib/retention-purge.js:456-556` (preâmbulo "declarar = ligar", OWNED, EXEMPT) e `srv/lib/notify/digest.js:503-560` (política idempotente + enqueue).

### 5.1 Mapas canônicos (§2.1 do PLAN — a ordem de declaração É a ordem de expurgo)

```js
// A ORDEM importa (PLAN §3.2): Findings antes de Notifications faz o deep-delete
// da Composition Notifications.findings atingir conjunto já vazio (com Wn>=Wf);
// Events atrás de Findings porque evento só sai sem Finding sobrevivente.
const RETENTION_OWNED = {
  'mav.context.Findings': {
    key: 'detectedAt', knob: 'RETENTION_FINDINGS_DAYS',
    where: { status: { in: ['NOTIFIED', 'SUPPRESSED'] } },          // NEW = trabalho pendente do digest
  },
  'mav.context.Notifications': {
    key: 'sentAt', fallbackKey: 'createdAt', knob: 'RETENTION_NOTIFICATIONS_DAYS',
    where: { status: { in: ['SENT', 'ACCEPTED_NO_ID', 'FAILED'] } }, // PENDING = em voo
  },
  'mav.context.Events': {
    key: 'occurredAt', knob: 'RETENTION_EVENTS_DAYS',                // 0 = OFF (gate F6b)
    where: { classifiedAt: { '!=': null } },
    antiJoin: { entity: 'mav.context.Findings', fk: 'event_ID' },    // evento com Finding sobrevivente fica
    cursor: true,                                                    // (occurredAt, ID) — lote 100% retido avança
  },
  'mav.context.Jobs': {
    key: 'modifiedAt', knob: 'RETENTION_JOBS_DAYS',
    where: { status: { in: ['COMPLETED', 'FAILED'] } },              // QUEUED/RUNNING nunca
  },
  'mav.context.ConsumptionCounters': {
    key: 'period', unit: 'months', env: 'RETENTION_COUNTERS_MONTHS', // knob de PLATAFORMA (billing F8)
  },
};

const RETENTION_EXEMPT = { /* 14 entradas — justificativa ≥ 20 chars cada (CV-5), §2.1 do PLAN: */
  // Systems, Sources, Rules, RuleMatrices, MatrixRules, MatrixSources,
  // MatrixNotificationTargets, ContentPacks, NotificationTemplates,
  // NotificationSettings  → cadastro/config: cardinalidade por ato administrativo
  // RuleVersions, MatrixVersions → append-only imutável; Findings.versionNo aponta p/ elas
  // CooldownStates → cardinalidade limitada; linha vencida é REUTILIZADA (classifier.js:368)
  // Extractions, ObjectRegistry, ObjectAccessLog → trilha de auditoria (ADR-0008);
  //   EXEMPT pelo CONTEÚDO, não pela forma do vínculo (vale com Composition ou Association)
};
```

(Transcrever as 14 justificativas por extenso do §2.1 — o teste CV-5 exige ≥ 20 chars por entrada. `ObjectAccessLog` e `JobRuns` não: `JobRuns` é projeção de `Jobs`, não entidade própria — o CSN só traz o que tem tabela.)

### 5.2 `resolveWindows(plan, overridesRows, logger)`

Overrides (`[{paramName, paramValue}]`) → mapa; para cada knob `RETENTION_*` do REGISTRY: `clampSetting(name, override, plan, logger)`. Depois o alinhamento estrutural: `RETENTION_NOTIFICATIONS_DAYS = max(Wn, Wf)` com WARN quando ajustar (§3.2). Devolve o objeto de janelas que a política grava no payload.

### 5.3 `schedule(db, ctx)` — política que SÓ enfileira (molde `digest.schedule`)

1. Kill-switch barato: `SELECT.one Jobs where kind='RETENTION' and status in ('QUEUED','RUNNING')` → existe? skip.
2. Último sweep: `SELECT.one Jobs where kind='RETENTION' and status='COMPLETED' orderBy modifiedAt desc`; se `modifiedAt > now − RETENTION_EVERY_HOURS` (env, default **24**) → skip.
3. Janelas: `listTenantSettings(ctx.tenant)` via reader lazy + `resolveWindows(ctx.plan, overrides, logger)`.
4. `queue.enqueue(db, { kind: 'RETENTION', payload: JSON.stringify(janelas), scheduledAt: Date.now(), runtimeCapSeconds: 600 })` — conferir a assinatura real de `enqueue` no molde do digest `:557` antes de escrever.

### 5.4 `executor(job, ctx)` — quem apaga (CQN puro; `affectedRows` em todo DELETE)

- Janelas: `payload` do job re-clampado (`clampSetting` de novo — defesa contra payload adulterado; o clamp vive num lugar só, chamado dos dois lados).
- Itera `Object.entries(RETENTION_OWNED)` **na ordem**; por entidade: knob 0/desligado → skip com log; senão `cutoff = now − dias`.
- Laço de lotes (BATCH = env `RETENTION_BATCH_SIZE`, default 500):
  `ids = SELECT ID … where(pred + key < cutoff) [orderBy key,ID] [limit BATCH]` → para `Events`, cursor `(occurredAt, ID)` e anti-join em 2 passos CQN (ids candidatos − ids com Finding) — o cursor avança para o fim do lote **mesmo quando tudo foi retido** (senão gira em vazio); demais entidades: lote sem cursor (o DELETE encolhe o conjunto).
  `del = await db.run(DELETE.from(E).where({ ID: { in: ids } }))`; `n = affectedRows(del, logger)`; `n !== ids.length` → WARN (corrida benigna: contar, nunca mentir); acumula por entidade.
  Para até `ids.length < BATCH` ou `ctx.signal?.aborted`.
- `ConsumptionCounters`: **lexicográfico** — `cutoffPeriod = 'YYYY-MM'` de (hoje − `RETENTION_COUNTERS_MONTHS` meses, env default **24**); predicado `period < cutoffPeriod` **e** `period != periodoCorrente` (guarda absoluta: o mês em curso nunca entra no lote, mesmo com env adulterada para 0).
- `Notifications`: predicado do fallback — `sentAt < cutoff OR (sentAt IS NULL AND createdAt < cutoff)`; linha antiga sem `createdAt` (pré-mudança) fica para trás **por desenho** (TC-RET-9).
- Fecho: log `[retention] tenant=… removed={Findings: n, …}` via `ctx.logger` e retorno do objeto de contagens.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -n "Object.entries(RETENTION_OWNED)" srv/lib/retention.js` → 1, no laço do executor (declarar = ligar — P4)
- [ ] `grep -n "require.*job-queue" srv/lib/retention.js` → 1 (`affectedRows` reusado, nunca reimplementado); `grep -c "affectedRows" srv/lib/retention.js` → ≥ 2 (import + laço)
- [ ] `grep -c "setInterval" srv/lib/retention.js` → **0**; `grep -c "console\." srv/lib/retention.js` → **0**
- [ ] `node --check` + `npx eslint srv/lib/retention.js` → 0 erros

**Runtime:** n/a (only static) nesta etapa — o executor ainda não tem wiring; TODO o comportamento é provado pelas suítes da ETAPA 8 (TC-RET-3..13) e pelo DEV (ETAPA 11). Justificativa: exercitá-lo aqui exigiria duplicar o harness da ETAPA 8.

**Após concluir:** documentar findings.

---

## ETAPA 6 — Wiring: registro + `plan` atravessando o ctx (Complexidade: Baixa)

**Arquivos:** `srv/connectors/index.js`, `srv/worker/loop.js`

### 6.1 `registerAll` (`:35-50`, molde dos vizinhos)

```js
  // Retenção (PLAN_CTX_RETENCAO_DADOS): a política decide QUANDO varrer (≤1
  // job/tenant/24h); o executor itera o mapa canônico sob lease da fila.
  executors.register('RETENTION', (job, ctx) => retention.executor(job, ctx));
  policies.register('retention-schedule', (db, ctx) => retention.schedule(db, ctx));
```

### 6.2 `plan` no ctx (aditivo — PLAN §4.4)

- Política (`:196`): o objeto de ctx ganha `plan: t?.plan` (o `t` já está em escopo).
- Executor: `runJob` (`:55`) ganha o 5º parâmetro `plan`; o call site (`:148`) passa `t?.plan`; o ctx (`:103`) ganha `plan`.

### Validação da Etapa 6

**Estática:**

- [ ] `grep -n "register('RETENTION'\|retention-schedule" srv/connectors/index.js` → **2 hits**
- [ ] `grep -c "plan" srv/worker/loop.js` → ≥ 3 (assinatura + call site + 2 ctx); `node --check` + eslint → 0 erros

**Runtime:**

- [ ] Comando: `node test/integration/test-worker-lifecycle.js`
  Output esperado: mesma contagem do baseline, exit 0 (o wiring aditivo não regride a fila; a política nova roda no tick e, sem dado vencido, não enfileira — qualquer throw dela aparece aqui como WARN de política)

**Após concluir:** documentar findings.

---

## ETAPA 7 — Índices HDI (Complexidade: Baixa)

**Arquivos:** `db/src/idx-events-classifiedat-source.hdbindex`, `db/src/idx-findings-status-matrix.hdbindex`, `db/src/idx-jobs-status-scheduledat.hdbindex` (**novos**)

Conteúdo (sintaxe HDI de artefato `.hdbindex`; colunas do DDL gerado — FKs achatadas em MAIÚSCULAS):

```sql
-- idx-events-classifiedat-source.hdbindex
-- Predicados: classifier {source_ID, classifiedAt: null} (classifier.js:314) e
-- expurgo classifiedAt IS NOT NULL AND occurredAt < cutoff — CLASSIFIEDAT lidera.
INDEX "IDX_MAV_CONTEXT_EVENTS_CLASSIFIEDAT_SOURCE" ON "MAV_CONTEXT_EVENTS" ("CLASSIFIEDAT", "SOURCE_ID")
```

```sql
-- idx-findings-status-matrix.hdbindex
INDEX "IDX_MAV_CONTEXT_FINDINGS_STATUS_MATRIX" ON "MAV_CONTEXT_FINDINGS" ("STATUS", "MATRIX_ID")
```

```sql
-- idx-jobs-status-scheduledat.hdbindex
INDEX "IDX_MAV_CONTEXT_JOBS_STATUS_SCHEDULEDAT" ON "MAV_CONTEXT_JOBS" ("STATUS", "SCHEDULEDAT")
```

A sintaxe fina do artefato é confirmada pelo deploy (Diretiva 6): erro de sintaxe → `hdi-deploy` falha nomeando o arquivo (corrigir e re-deployar, sem parada). O sqlite local ignora `db/src/` — inócuo.

### Validação da Etapa 7

**Estática:**

- [ ] `ls db/src/*.hdbindex | wc -l` → **3**

**Runtime:**

- [ ] Comando: `npm run build && ls gen/db/src/*.hdbindex | wc -l`
  Output esperado: **3** (empacotados — o GATE da ETAPA 1 garantiu o mecanismo; aqui se prova com os arquivos reais)

**Após concluir:** documentar findings.

---

## ETAPA 8 — Suítes: cobertura dirigida pelo CSN + comportamento do executor (Complexidade: Alta)

**Arquivos:** `test/lib/test-retention-coverage.js` (**novo**; node + `cds.load`, molde `test/lib/test-referential-map.js`), `test/lib/test-retention.js` (**novo**; `cds.test` + sqlite semeado via `db.run`, molde `test/integration/test-cud-guardrails.js` — saída fd 2)

### 8.1 `test-retention-coverage.js` (TC-RET-1/2/11 + estados)

- SKIP 42 só se `require('@sap/cds')` falhar.
- `cds.load('db')` → toda entidade `mav.context.*` com tabela própria (kind `entity`, sem `query`/`projection`) está em **exatamente um** dos mapas (OWNED ⊕ EXEMPT); anti-vacuidade ≥ 15 entidades; OWNED com `key` (e `fallbackKey`, se houver) existente nos `elements` da entidade; EXEMPT com justificativa string ≥ 20 chars.
- **Estados terminais**: todo valor de `JobStatus`/`FindingStatus`/`NotificationStatus` do CSN aparece no `where.status.in` da entidade OWNED **ou** na allowlist local `NAO_TERMINAL = { QUEUED, RUNNING, NEW, PENDING }` (com justificativa) — estado novo (ex.: `CANCELLED` descomentado um dia) quebra o teste nomeando-o.
- **TC-RET-11 (índices)**: inventário local `{ arquivo → predicado }` das 3 entradas da ETAPA 7 × `fs.readdirSync('db/src')` — arquivo sem predicado declarado OU entrada sem arquivo → FAIL nomeando; anti-vacuidade: exatamente 3.
- **TC-RET-2 (mutação em memória, molde TC-GRD-14)**: entidade fake injetada no CSN carregado → FAIL a acusa; entrada fantasma adicionada a uma CÓPIA do mapa → FAIL a acusa (os dois sentidos).

### 8.2 `test-retention.js` (TC-RET-3..10/12/13 — contra o modelo real em sqlite)

Boot `cds.test(ROOT)`; semear via `db.run(INSERT…)` com timestamps controlados (vencido = `now − janela − 10 d`; dentro = `now − 1 d`); executar `retention.executor({ ID: 'fake', payload: JSON.stringify(janelas) }, { db, logger, signal })` diretamente (o wiring da fila já é provado pela suíte de lifecycle; aqui o alvo é o comportamento). Casos, cada um com asserção SQL de contagem:

- **TC-RET-3** (happy): jobs terminais/findings NOTIFIED/notifications SENT vencidos somem; equivalentes dentro da janela ficam; contagens do retorno == removidos.
- **TC-RET-4** (proibitivos — as guardas): `Jobs QUEUED` antigo, `Findings NEW` antigo, `Notifications PENDING` antiga, `Events classifiedAt NULL` antigo, evento vencido classificado **com** Finding sobrevivente → **nenhum** expurgado.
- **TC-RET-5** (gate F6b): janelas com `RETENTION_EVENTS_DAYS: 0` → `Events` intacto; com `30` → expurga o elegível.
- **TC-RET-6** (lotes/cursor): > 2×BATCH vencidos (BATCH reduzido por env no teste) → exaustão em múltiplos lotes; lote de Events 100% retido → cursor avança (asserção: nº de iterações limitado, sem loop infinito).
- **TC-RET-7** (clamp/fallback): janelas resolvidas com override `'999999'` → teto; `'abc'`/ausente → default do tier; `plan='TRIAL'` → FREE com WARN sem throw; `Wn < Wf` → forçado a `Wf` com WARN. (Prova `resolveWindows` — a função pura; o WARN via logger stub.)
- **TC-RET-8** (idempotência da política): com job `RETENTION` QUEUED semeado, `schedule` não enfileira 2º (contar linhas antes/depois); com último sweep COMPLETED há < 24 h, idem.
- **TC-RET-9** (retrocompat): `Notifications FAILED` antiga com `sentAt NULL` **e `createdAt NULL`** (semeada por SQL direto simulando linha pré-mudança) → não expurgada, sem crash.
- **TC-RET-10** (ordem/deep-delete): notification vencida com findings vencidos compostos → pós-sweep, findings saíram pela regra de Findings e o deep-delete atingiu vazio; contagens por entidade batem.
- **TC-RET-12** (fallback `createdAt` — prova o campo novo): `FAILED` com `sentAt NULL` e `createdAt` fora da janela → **expurgada**; mesma forma com `createdAt` dentro → intacta.
- **TC-RET-13** (counters): `period='2023-01'` some; período dentro da janela e o corrente ficam; comparação lexicográfica.

### 8.3 Mutações de prova (edição + revert com `git hash-object` conferido)

| # | Mutação | Caso que TEM de falhar |
|---|---|---|
| M-RET-1 | Remover `status: { in: […] }` do `where` de `Jobs` no mapa (expurgaria QUEUED) | TC-RET-4 |
| M-RET-2 | `clampSetting` devolvendo `Number(raw)` cru (sem faixa) | TC-RET-7 |
| M-RET-3 | Remover a guarda do período corrente no ramo `ConsumptionCounters` | TC-RET-13 |

### Validação da Etapa 8

**Estática:**

- [ ] `grep -c "TC-RET-" test/lib/test-retention-coverage.js test/lib/test-retention.js` → cobre 1..13 (conferir presença de cada ID)
- [ ] `node --check` nos 2 arquivos; `npx eslint test/` → 0 erros

**Runtime:**

- [ ] Comando: `node test/lib/test-retention-coverage.js` → `OK — <N> caso(s), nenhum falhou.`, exit 0 (**PASS, não SKIP**)
- [ ] Comando: `node test/lib/test-retention.js` → `OK — <N> caso(s), nenhum falhou.`, exit 0
- [ ] Cada mutação M-RET-1..3 → o caso alvo FALHA (exit 1 nomeando) → revert → hash idêntico → suíte verde

**Após concluir:** documentar findings.

---

## ETAPA 9 — Runbook: seção de retenção (Complexidade: Baixa)

**Arquivos:** `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md`

Seção nova (após a §5.4, seguindo a numeração local — "5.5 Retenção (F-retenção)" ou equivalente):

1. **Envs do worker**: `RETENTION_EVERY_HOURS` (default 24), `RETENTION_BATCH_SIZE` (default 500), `RETENTION_COUNTERS_MONTHS` (default 24 — knob de plataforma, billing F8). Nota: o registro canônico `docs/runtime/ENVIRONMENT_PARAMS.md` é criado por [PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md) (último da onda) — até lá, esta seção é o registro (decisão do PLAN etapa 8).
2. **Knobs por tenant** (`TenantSettings`): os 4 `RETENTION_*_DAYS`, faixas, defaults por tier, semântica do `0` em EVENTS (gate F6b) e o clamp de leitura.
3. **SQL de conferência** (o molde do §4): job enfileirado/rodando, contagem de vencidas por tabela (elo 3 da cadeia), `M_INDEXES` (elo 6).
4. **Notas de risco**: R2 (expurgo de Events × janela de idempotência — piso 30 d ≫ lookback; re-ingestão tardia é reclassificada, comportamento correto), R6 (Notifications pré-mudança sem `createdAt` ficam — resíduo finito), R7 (counters: período corrente intocável; horizonte contábil ajusta a env sem código).

### Validação da Etapa 9

**Estática:**

- [ ] `grep -n "RETENTION_EVERY_HOURS\|RETENTION_BATCH_SIZE\|RETENTION_COUNTERS_MONTHS" docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` → 3 envs presentes
- [ ] `grep -c "RETENTION_EVENTS_DAYS" docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` → ≥ 1 (com a semântica do 0)

**Runtime:** n/a (only static) — documentação; os comandos que ela ensina são os executados na ETAPA 11.

**Após concluir:** documentar findings.

---

## ETAPA 10 — Validação consolidada local (Complexidade: Baixa)

**Arquivos:** somente execução.

Comparar contra o baseline da ETAPA 0.3 — só contam regressões introduzidas aqui.

**Runtime (obrigatória):**

- [ ] `npm run lint:docs` → exit 0
- [ ] `npm run lint` → exit 0
- [ ] `npm test` → baseline **+ 2 suítes novas** (`test-retention-coverage`, `test-retention`, ambas PASS), **0 FAIL**; anotar contagens
- [ ] `npx cds compile srv` → exit 0
- [ ] `grep -rn "DELETE.from" srv/ --include=*.js | grep -v retention.js | wc -l` → **3** (as 2 restaurações + o LIMPA do G4; `retention.js` é o único apagador por janela)
- [ ] `grep -rn "sentinel/" srv/ test/ --include=*.js` → **0** (P1)

---

## ETAPA 11 — Runtime DEV: sweep observado de ponta a ponta (Complexidade: Média)

**Arquivos:** somente execução (deploy + SQL via runbook).

O agente executa o deploy (protocolo item 7). **Nota honesta sobre o conteúdo:** o `mbt build` empacota o **working tree** — a entrega GUARDRAILS_CUD de hoje sobe junto se ainda não foi deployada; a única pré-condição de dados dela (0 duplicatas de `destinationName`) **já foi conferida hoje** (RESOLVIDA §7), então o upgrade do tenant passa.

1. **Build + deploy** (runbook §3): `npm run build` → `mbt build` → `cf deploy` do mtar. Assinatura existente é atualizada pelo próprio deploy (upgrade da frota de 1 tenant do DEV).
2. **Semear dado vencido** (runbook §4 — script `hdb` via `cf ssh`, credencial do container do TENANT pelo Service Manager; o mesmo caminho usado hoje na conferência de duplicatas): `INSERT` de 2 `Jobs` sintéticos `COMPLETED` com `MODIFIEDAT = ADD_DAYS(CURRENT_UTCTIMESTAMP, -60)` (molde do INSERT do runbook §4, acrescentando `MODIFIEDAT` explícito).
3. **Cadeia §5.2 do PLAN** (SQLs no schema do tenant):
   - elo 1 — política enfileira (≤ 600 s): `SELECT KIND, STATUS FROM …MAV_CONTEXT_JOBS WHERE KIND='RETENTION'` → 1 linha `QUEUED` (1º sweep: não há COMPLETED anterior — enfileira já no 1º tick da política);
   - elo 2 — claim ≤ 5 s: a linha vira `RUNNING`/`COMPLETED` com `LOCKEDBY`;
   - elo 3 — efeito: `SELECT COUNT(*) FROM …MAV_CONTEXT_JOBS WHERE STATUS IN ('COMPLETED','FAILED') AND MODIFIEDAT < ADD_DAYS(CURRENT_UTCTIMESTAMP, -30)` → **0** (os 2 sintéticos sumiram); conferências análogas de `FINDINGS`/`NOTIFICATIONS` → 0;
   - elo 4 — protegidas intactas: `SELECT COUNT(*) … STATUS='QUEUED'` inalterado antes/depois (excluindo o próprio job RETENTION);
   - elo 5 — fecho: linha `RETENTION` `COMPLETED` com `LASTERROR` nulo; log do worker (`cf logs mav-ctx-worker --recent`) com `[retention] … removed={…}`;
   - elo 6 — índices: `SELECT INDEX_NAME FROM M_INDEXES WHERE TABLE_NAME IN ('MAV_CONTEXT_EVENTS','MAV_CONTEXT_FINDINGS','MAV_CONTEXT_JOBS') AND INDEX_NAME LIKE 'IDX_MAV_CONTEXT_%'` → os 3 listados.

**Runtime (obrigatória):**

- [ ] Os 6 elos com output real colado na tabela de findings (elos 3 e 6 em SQL bruto).
- [ ] Credencial/ambiente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<NN>` (comando exato + output esperado + bloqueador); o par **não** é arquivado com ela aberta.

**Após concluir:** documentar findings.

---

## ETAPA 12 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDAS_REPRESADAS.md`, `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN associado.

Última etapa, sempre. **Operações git (commit/branch/push/PR/merge) NUNCA são etapa** — são exclusivas do operador humano.

### 12.1 `DT-CTX-TIER-FLOOR-01` — o gatilho DISPAROU (decisão §3.6; a DT **não** é fechada)

- [ ] Confirmar o gatilho: `grep -n "listTenantSettings" srv/lib/platform-reader.js` → ≥ 1 hit.
- [ ] REPRESADAS: **remover** a linha da tabela `## Registro — N DTs` (atualizar contagem) com nota de disparo datada.
- [ ] CONSOLIDADA (§3): remover o marcador `[⏸️ represada]` do título e **reescrever o resíduo** ao que falta de fato (o leitor agora expõe settings por tenant — consumidos no WORKER; o resíduo é o caminho de REQUEST: cache por requisição + decisão fail-open×fail-closed, da frente de tiers/quotas). Registrar a reavaliação datada (2026-08-14, esta entrega).
- [ ] PENDENTES: **adicionar** a linha na seção `## 2. ⛔ Aguardando decisão` (a decisão fail-open×fail-closed é o que falta — não é acionável sem ela), atualizando a contagem do heading.

### 12.2 `DT-CTX-PURGE-QUEUE-01` — reconferência datada (segue represada)

- [ ] `grep -rn "job-queue" mtx/sidecar/ --include=*.js` → **0**; acrescentar à linha dela na REPRESADAS: "Reconferido na entrega da retenção (2026-08-14): 0 hits — não dispara (a fila segue por tenant; nada de fila no provider)".

### 12.3 DTs novas desta execução

- [ ] Somente as que a execução criar (candidata típica: `DT-VALIDATION-RUNTIME-PENDING-<NN>` da ETAPA 11) — nos DOIS registries no mesmo ato.

### 12.4 Fecho do PLAN e arquivamento (somente com as 3 portas atravessadas e sem DT-VALIDATION pendente)

- [ ] Marco de execução na RESOLVIDA (seção nova deste PROMPT: sumário, contagens, mutações, DTs movidas).
- [ ] No PLAN: `**Status:**` → `Executado` + nota de fecho (PLAN_GUIDE §7 — o que a execução provou; o que ensinou; sucessores F6b/OBSERVABILIDADE).
- [ ] Mover PROMPT **e** PLAN para `docs/work/done/`; reapontar os links relativos do próprio par (`../debt/` → `../../debt/` etc.; irmãos em `work/` ganham `../`; pares já em `done/` perdem o `done/`).
- [ ] Links de terceiros pelo **nome puro** (lição F9): `grep -rn "PLAN_CTX_RETENCAO_DADOS\|PROMPT_CTX_RETENCAO_DADOS" docs/ srv/ test/ | grep -v "/done/"` — corrigir cada **link** markdown para `done/…` (menções em prosa/código ficam).
- [ ] `npm run gen:index` e `npm run lint:docs` → exit 0 (rede definitiva).
- [ ] DoD parcial? **NÃO mover** — nota `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`

### Validação da Etapa 12

- [ ] `grep -c "DT-CTX-TIER-FLOOR-01" docs/debt/DIVIDAS_REPRESADAS.md` → **0**; `grep -c "DT-CTX-TIER-FLOOR-01" docs/debt/DIVIDAS_PENDENTES.md` → **1** (seção ⛔); CONSOLIDADA sem `[⏸️ represada]` no título dela
- [ ] `grep -c "2026-08-14" docs/debt/DIVIDAS_REPRESADAS.md` → ≥ 1 (reconferência da PURGE-QUEUE)
- [ ] `ls docs/work/PROMPT_CTX_RETENCAO_DADOS.md` → não existe; par presente em `done/`; PLAN com `Status: Executado`
- [ ] `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — sincronização de registries e arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas + baseline (bloqueador) | Baixa | somente leitura |
| 1 | **Probe GATE**: build empacota `db/src/*.hdbindex`? | Baixa | probe temporária |
| 2 | Schema: `RETENTION` no enum + `Notifications.createdAt` | Baixa | `db/schema.cds` |
| 3 | Registry: 4 knobs + `clampSetting` + casos de teste | Média | registry + suíte existente |
| 4 | `listTenantSettings` no platform-reader | Baixa | `srv/lib/platform-reader.js` |
| 5 | `retention.js`: mapas + resolve + política + executor | Alta | `srv/lib/retention.js` |
| 6 | Wiring: registro + `plan` no ctx | Baixa | connectors + loop |
| 7 | 3 índices HDI | Baixa | `db/src/*.hdbindex` |
| 8 | Suítes TC-RET-1..13 + mutações M-RET-1..3 | Alta | 2 suítes novas |
| 9 | Runbook: envs, knobs, SQL, notas de risco | Baixa | runbook DEV |
| 10 | Validação consolidada local (4 portões + fronteiras) | Baixa | somente execução |
| 11 | Runtime DEV: deploy + semear vencidos + cadeia de 6 elos | Média | somente execução |
| 12 | TIER-FLOOR move + PURGE-QUEUE reconferência + arquivamento | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → … → 12. A 9 é independente de 6–8; a 8 exige 2–7; a 11 exige tudo antes dela.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 1 | Info | **GATE do build PASSOU.** `cds build --production` copia `db/src/` para dentro de `gen/db/src/`, ao lado do `gen/` gerado: a sonda `db/src/probe-gate.hdbindex` (86 bytes) apareceu em `gen/db/src/probe-gate.hdbindex` | Confirma a decisão §3.5 do PLAN (índice como artefato nativo HDI, empacotado no `gen/db` que o sidecar deploya por assinatura); a alternativa "DDL manual pós-deploy" segue rejeitada | Nenhuma — sonda removida na própria etapa; os 3 índices reais entram na ETAPA 7 |
| F2 | 5 | Baixa | **O lint da entrega anterior pegou o MESMO dead store que ela consertou.** Escrevi `let payload = {}` seguido de try/catch que atribui nos dois ramos, e `no-useless-assignment` acusou `srv/lib/retention.js:370` | Nenhum defeito de comportamento — mas é evidência de que o 4º portão do CI (entregue em `PROMPT_CTX_QUALIDADE_ESTATICA`) faz trabalho real: o idioma reaparece por hábito, e sem o portão entraria de novo | Corrigido para `let payload;` (mesma correção da F2 daquela entrega). `npx eslint srv/lib/retention.js` → 0 erros |
| F3 | 5 | Baixa | **Critério `grep -c "setInterval" srv/lib/retention.js → 0` do PROMPT é largo demais:** devolve 1 porque o cabeçalho do arquivo **cita** `setInterval` exatamente para dizer que ele não é usado (P2/ADR-0016) | O critério reprovaria um arquivo correto — e, pior, incentivaria apagar a explicação para satisfazer o grep | Critério trocado por `grep -cE "setInterval\s*\(" srv/lib/retention.js` → **0** (chamada, não menção). Terceira ocorrência desta classe nesta onda (F5/F9 do QUALIDADE_ESTATICA, F6 do GUARDRAILS): critério de grep escrito na redação não vale sem medição |
| F5 | 8 | **Média** | **`{ or: [...] }` do CQN, encadeado após outro `.where()`, gera SQL inválido.** O predicado do fallback de `Notifications` (`sentAt < cutoff` OU `sentAt IS NULL AND createdAt < cutoff`) produziu `... status in (?,?,?) and (or ? sentAt < ? and ? and ? sentAt is NULL and ? createdAt < ?)` e o sqlite recusou com `near "or": syntax error` — 8 dos 10 casos falharam de primeira | Sem isso, o expurgo de `Notifications` (e qualquer predicado disjuntivo futuro) quebraria em runtime, não em teste | **`or` eliminado do módulo.** O corte virou uma **lista de predicados** e o executor faz uma passagem por predicado; cada um usa só a forma de objeto, que é AND por construção (`{ sentAt: null, createdAt: { '<': cutoff } }`). Mais simples de ler que o `or` e sem depender de forma ambígua do CQN. O cursor de `Events` também perdeu o `or`: virou `key > último`, que pode reprocessar empates de timestamp mas **nunca pula** linha — e reprocessar é inofensivo (o DELETE é idempotente por predicado) |
| F6 | 8 | **Alta** | **A guarda do período corrente dos counters era INERTE, e o teste dela era tautológico.** `M-RET-3` (remover a guarda) passou verde: `num(v, d)` só aceita `> 0`, então `RETENTION_COUNTERS_MONTHS=0` virava 24 e o corte jamais alcançava o mês em curso. A guarda existia, o teste "provava", e nenhum dos dois fazia trabalho | Exatamente o padrão que o repo proíbe (guarda inerte + teste que passa com e sem o mecanismo). Se um dia a env chegasse adulterada de verdade, ninguém saberia se a proteção funcionava | Duas correções que se sustentam: (a) `monthsEnv` aceita **qualquer inteiro** (0 e negativo inclusive) — o valor adulterado precisa CHEGAR ao cálculo para a guarda ter o que impedir; (b) `TC-RET-13` passou a usar `-3`, o único valor que produz corte **no futuro** e portanto discrimina (com `0` o corte é o próprio mês corrente, que o `<` estrito já exclui — o caso anterior nunca poderia falhar). Re-teste: **M-RET-3 agora derruba TC-RET-13** com `com cutoff no FUTURO o período corrente sumiu` |
| F7 | 8 | Baixa | **`ConsumptionCounters` não tem chave surrogate** — a PK é composta (`period`, `metric`), então o padrão "seleciona IDs → apaga por ID" do executor não se aplicava (`"ID" not found in the elements of ...`) | 8 casos falhando; o desenho genérico do executor assumia `ID` em toda entidade | Entrada do mapa ganhou `bulk: true` e o executor faz **DELETE direto pelo predicado** nesse caso, com `affectedRows` conferido igual. Aceitável — e declarado no comentário — porque `bulk` só vale para entidade de cardinalidade limitada: (meses × métricas) é da ordem de dezenas de linhas, e paginar isso seria complexidade sem ganho |
| F8 | 11 | **Alta** | **O GATE da ETAPA 1 era insuficiente e deu falsa segurança: provou que o build COPIA `db/src/`, não que o HDI o DEPLOYA.** O primeiro `cf deploy` falhou no hook `upgrade-all` com `"src/idx-events-classifiedat-source.hdbindex": could not create a compile unit for the file` / **`Could not find a ".hdiconfig" file in "src" or in any parent folder`**. Causa medida: o `.hdiconfig` que o `cds build` gera fica em `gen/db/src/**gen**/.hdiconfig` — um nível ABAIXO de onde os arquivos de `db/src/` aterrissam (`gen/db/src/`) —, e o HDI só procura na pasta do arquivo ou nos **pais** | O upgrade do tenant falhou 4× (3 retries) e o deploy inteiro abortou. Sem diagnóstico, a leitura fácil seria "a sintaxe do `.hdbindex` está errada" — que era falso | `db/src/.hdiconfig` criado (cópia do mapa de `file_suffixes` que o CAP gera), passando a governar os 3 índices como pasta-pai. Processo abortado (`cf deploy -a abort`), rebuild, **deploy exit 0**. **Lição para o próximo GATE:** provar empacotamento não prova deployabilidade — para artefato nativo, o GATE honesto é o deploy de um artefato-sonda, não o `ls` no `gen/`. **Bônus da investigação:** o CAP já gera `.hdbindex` para os `@assert.unique` (inclusive `mav.context.Sources.destination.hdbindex`, da entrega de hoje) sob `src/gen/` — os índices declarativos e os nativos convivem sem colisão |
| F9 | 11 | Baixa | **`M_INDEXES` não é consultável pelo usuário do container** (`Could not find table/view M_INDEXES in schema <RT>` sem qualificação; e `SYS.M_INDEXES` também falha) | O elo 6 da cadeia, como o PROMPT/runbook o escreveram, não roda | Trocado por **`SYS.INDEXES`**, que funciona com o usuário de runtime do HDI e devolve `INDEX_NAME`/`TABLE_NAME` — os 3 índices confirmados no container do tenant. Runbook §5.5 corrigido |
| F10 | 10 | Info | **O guard de registro do `registerAll` acusou a política nova** (`test-scan-pipeline`): ele assere a lista EXATA de políticas do boot, e `retention-schedule` a alterou | Suíte vermelha (1 fail) na validação consolidada — exatamente o comportamento desejado do guard | Expectativa atualizada para as 5 políticas **e reforçada**: o caso passou a assertar também `executors.get('RETENTION')`, porque sem o executor todo job morre com `no_executor_for_kind` e sem a política nenhum sweep é enfileirado — nos dois casos, em silêncio |
| F4 | 5 | Info | **`RETENTION_EXEMPT` tem 16 entradas, não 14** como o PROMPT §5.1 estimava. Medido no CSN: 21 entidades `mav.context.*` com tabela própria = 5 OWNED + 16 EXEMPT | Nenhum — a estimativa era do texto do PROMPT, não do PLAN (cuja lista §2.1, contada, dá 16) | Mapas escritos com as 21 entidades reais; o teste de cobertura da ETAPA 8 é quem passa a garantir a exaustividade, tornando qualquer contagem manual dispensável |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|

---

## ATALHO DE VALIDAÇÃO PROFUNDA

Manter somente em entrega CRÍTICA. NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO — primeiro apagador de tabelas do produto (DELETE transacional em lote), rodando no worker sob a fila única; erro de predicado destrói histórico, erro de guarda destrói trabalho pendente.

### Resumo de mudanças (factual)

- Dois mapas canônicos em `srv/lib/retention.js` (5 OWNED com predicado/knob/guardas; 14 EXEMPT com justificativa); executor itera o OWNED — declarar é ligar.
- Job `RETENTION` novo na fila única; política `retention-schedule` enfileira ≤ 1×/tenant/24 h com janelas resolvidas (tier + overrides + clamp) no payload.
- `clampSetting` no registry (clamp de LEITURA, espelho da escrita); `listTenantSettings` no platform-reader (2º ponto único de SQL cru).
- `JobKind.RETENTION` + `Notifications.createdAt` no schema; 3 índices `.hdbindex` em `db/src/`.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Guardas de expurgo | `where`/anti-join do `RETENTION_OWNED` | `QUEUED`/`NEW`/`PENDING`/`classifiedAt NULL`/evento com Finding **nunca** somem | `node test/lib/test-retention.js` → TC-RET-4; DEV: elo 4 da ETAPA 11 |
| Clamp de leitura | `clampSetting` (registry) | `'999999'` → teto com WARN; tier `'TRIAL'` → FREE sem throw | TC-RET-7; log do worker sem stack de `Tier desconhecido` |
| Idempotência | `retention.schedule` | nunca 2 jobs `RETENTION` vivos no mesmo tenant | TC-RET-8; DEV: `SELECT COUNT(*) … KIND='RETENTION' AND STATUS IN ('QUEUED','RUNNING')` ≤ 1 |
| Lotes/cursor | laço do executor (`Events`) | lote 100% retido avança; `signal.aborted` interrompe limpo | TC-RET-6; DEV: job `COMPLETED` sem `lastError` |
| Counters | ramo lexicográfico | período corrente **jamais** no lote | TC-RET-13; M-RET-3 |
| Índices | `db/src/*.hdbindex` | presentes no container do tenant | `M_INDEXES` (elo 6) |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| `srv/lib/job-queue.js` | `affectedRows(del, logger)` | `{changes}`/`{rowCount}`/número → n; desconhecido → **0** com WARN (lado seguro) | `srv/lib/job-queue.js:55-66` (contrato medido, ADR-0020) |
| `hdb` (platform-reader) | SELECT com alias quotado | colunas na caixa do alias; sem binding → `[]` com WARN | `srv/lib/platform-reader.js:98-110` |
| `@sap/cds` | `cds.load('db')` | `definitions` kind/elements/enum | `test/lib/test-referential-map.js` (uso provado hoje) |
| `tenant-settings-registry` | `defaultsForTier(tier)` | **LANÇA** para tier desconhecido — por isso o clamp normaliza antes | `srv/lib/tenant-settings-registry.js:45-52` |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| Tabela continua crescendo com sweep `COMPLETED` | knob resolvido em 0/na janela errada — conferir payload do job e clamp (TC-RET-7) |
| `Findings NEW` sumindo / fila perdendo `QUEUED` | guarda do `where` removida do mapa — M-RET-1 deveria ter pego |
| Job `RETENTION` `FAILED` com `Tier desconhecido` | clamp fora do caminho — `plan` novo na plataforma sem normalização |
| Job re-tentando com `no_executor_for_kind` | wiring da ETAPA 6 ausente (registro) |
| Sweep nunca enfileira | política: binding de plataforma indisponível OU job COMPLETED recente — logs do worker |
| Full scan seguindo lento no DEV | índices não deployados — elo 6 (`M_INDEXES`) e probe do GATE |

### Comandos de smoke profundo

```bash
# 1) Cobertura do CSN e comportamento completo do executor
node test/lib/test-retention-coverage.js && node test/lib/test-retention.js
# 2) No DEV (runbook §4): estado da fila de retenção
# SELECT KIND, STATUS, LOCKEDBY, LASTERROR FROM <schema>.MAV_CONTEXT_JOBS WHERE KIND='RETENTION' ORDER BY MODIFIEDAT DESC
# 3) No DEV: vencidas por tabela (deve ser 0 pós-sweep)
# SELECT COUNT(*) FROM <schema>.MAV_CONTEXT_JOBS WHERE STATUS IN ('COMPLETED','FAILED') AND MODIFIEDAT < ADD_DAYS(CURRENT_UTCTIMESTAMP, -30)
# 4) No DEV: índices vivos
# SELECT INDEX_NAME FROM M_INDEXES WHERE TABLE_NAME LIKE 'MAV_CONTEXT_%' AND INDEX_NAME LIKE 'IDX_MAV_CONTEXT_%'
```

### Cobertura runtime conhecida

- **Suíte default:** TC-RET-1..13 (cobertura CSN + comportamento com sqlite semeado); `test-settings-registry` (knobs/clamp); `test-worker-lifecycle` (fila intacta).
- **Opt-in / E2E:** nenhum — o sweep contra HANA real é a ETAPA 11 (uma vez) + operação contínua observável por `JobRuns`/logs.
- **Smoke manual obrigatório:** primeiro sweep pós-deploy em tenant real (ETAPA 11) e reconferência após o próximo subscribe (tenant novo nasce com índices — elo 6 no container novo).
