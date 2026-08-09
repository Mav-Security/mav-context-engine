# PROMPT — F2: Modelo de negócio do tenant + motor de regras com versões

**Ref:** [`PLAN_CTX_MODELO_MOTOR.md`](PLAN_CTX_MODELO_MOTOR.md) (fonte da verdade — este PROMPT executa, não re-decide); ADRs 0015/0018/[0019](../../architecture/adr/archived/ADR-0019-fontes-via-btp-destinations.md); padrão L10 de validação de enum em `srv/service.js:50-56`; caminhos de diagnóstico/JWT da F1 em [`RUNBOOK_DEV_HANA_FREE.md`](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md) §4 e [`done/PROMPT_CTX_SAAS_MTXS.md`](PROMPT_CTX_SAAS_MTXS.md) (ETAPAs 5-6: token na zona do consumer, SM API p/ creds de container).
**Pré-requisito:** F1 integrada (par em `done/`, verificado na ETAPA 0); ALS premium atribuído pelo operador (2026-08-07).
**Resultado:** As 6 entidades do motor no container de CADA tenant (upgrade de frota medido); `POST /main/Sources` com cadência inválida → **400 tipado i18n**; `UpsertSimpleRule → publishRule → dryRunRule → revertRule` funcionando em **runtime real** com versão visível por SQL bruto no container do tenant (`versionNo` 1,2,3) e simulação retornando `matched ≥ 1` sobre fixture; `installContentPack('btp-audit-baseline')` idempotente criando regras `PACK` com baseline protegida (DELETE → 403); suíte local 0 FAIL com mutações M1-M3 provadas.

**Criticidade: CRÍTICO** (máquina de versões imutável que a F5 consumirá; contrato entre serviços) — seção `ATALHO DE VALIDAÇÃO PROFUNDA` mantida.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar padrões do repo: enum server-side `srv/service.js:50-56`; units node-puro 0/42/FAIL (`test/lib/test-settings-registry.js`); integração com `cds.test` + log em fd 2 (`test/integration/test-provisioning-hooks.js`).
2. **Zero breaking changes** — Exceção ÚNICA e deliberada (PLAN §2): remoção de `Items`/`ItemStatus`/`MainService.Items` — nada mais os consome (smoke da F1 substituído nesta entrega). Todo o resto da F1 (hooks, sidecar, plataforma) intocado.
3. **Leitura antes de escrita** — Linhas citadas medidas em 2026-08-07; ler cada arquivo antes de editar.
4. **Validação de premissas externas** — Tudo que este PROMPT cita é verificado na ETAPA 0 antes de qualquer código.
5. **Findings** — Divergências na tabela `FINDINGS E DÍVIDA TÉCNICA` ao fim de cada etapa.
6. **Premissas de framework** — `@assert.unique` composto, `@readonly`, `@PersonalData`+plugin e FK para chave composta são padrão CAP documentado; comportamento divergente no compile/runtime vira finding antes de workaround.
7. **Contrato de retorno de lib externa** — O **erro de violação de UNIQUE/PK** do driver controla o 409 de `publishRule`/`revertRule` (PLAN §3.2). **Shape REAL medido na probe 0.4** (`@cap-js/sqlite` 3.x, INSERT cru e via CQN — mesmo shape):

   ```js
   { name: 'Error', code: 'ERR_SQLITE_ERROR', errcode: 1555, errstr: 'constraint failed',
     message: 'UNIQUE constraint failed: probe_versions.rule_ID, probe_versions.versionNo' }
   // err.code é GENÉRICO (qualquer erro sqlite) — a chave discriminadora é `errcode`:
   //   1555 = SQLITE_CONSTRAINT_PRIMARYKEY (caso de RuleVersions, PK natural)
   //   2067 = SQLITE_CONSTRAINT_UNIQUE     (caso de índice UNIQUE, ex.: Sources.destinationName)
   // status/statusCode: ausentes.
   ```

   Classificar por **chave numérica**, nunca por texto (pitfall §2.4): `errcode ∈ {1555, 2067}` (sqlite) ou `code === 301` (HANA). Qualquer outro erro → 500. Um classificador único (`isUniqueViolation`) em `srv/lib/errors.js`, com unit próprio.
   **[Adendo 2026-08-07 — finding F10]** O shape HANA acima ficou **presumido** na entrega: a probe da ETAPA 8.2 não foi executada e ninguém notou — gap descoberto pela revisão adversarial do ADR-0020, no mesmo dia. Medido a posteriori contra o HANA real do DEV, nas duas camadas (`hdb` cru **e** `@cap-js/hana`), shape idêntico: `{ code: 301, sqlState: '23000', message: 'unique constraint violated: …' }`. A mesma probe mediu o retorno de DML do `@cap-js/hana` no HANA: `{ changes: 1 }`.
8. **(Específica — minimalismo P1 / invariante 11)** Nenhuma entidade ou campo **ativo** além dos listados no PLAN §2. Item que a implementação enxergar para frente futura entra **comentado** no lugar exato, com `PENDENTE-CONSUMIDOR(<frente>)` + 1 linha de serventia ([PROMPT_GUIDE §6.10](../../process/PROMPT_GUIDE.md)); código comentado **não** aparece em teste, doc de API, coleção ou checklist. Campo ativo que a implementação "pedir" sem consumidor → **parar e registrar finding**, nunca adicionar em silêncio.
9. **(Específica — fronteiras da F1)** Após QUALQUER mudança de schema, re-validar as 3 fronteiras: modelo de plataforma fora do tenant (`cds compile db --to json | grep -c '"Tenants"'` → 0), tenant fora do provider (`gen/db-platform` só com `mav.context.platform.*`) e pacote do sidecar por NOMES (`tar -tzf … resources.tgz`: novas tabelas do tenant presentes, `platform` → 0).

## Contexto

F1 entregou o SaaS multitenant (containers por assinatura, upgrade de frota ~2,8 s/tenant); o container do tenant ainda carrega o exemplo `Items`. Esta frente instala o coração de domínio: as 6 entidades do motor (P1 — minimalismo; `Sources` como ponteiro para BTP Destination — ADR-0019/P10) e o ciclo regra→versão→avaliação→reversão (P3), com packs e auditoria oficial. Emendas do operador (minimalismo + destinations) **já aplicadas** no master §2, ROTEIRO §4.3/§4.4 e ADR-0019 — a ETAPA 0 as verifica, não as refaz.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura (+ probe descartável em scratchpad).

PLAN e PROMPT redigidos em 2026-08-07. Execução >7 dias depois → re-validar tudo e abortar em divergência.

### 0.1 Pré-requisito F1 integrado

```bash
ls docs/work/done/PROMPT_CTX_SAAS_MTXS.md docs/work/done/PLAN_CTX_SAAS_MTXS.md   # par arquivado
git log --oneline -1 -- mtx/sidecar/lib/lifecycle.js                              # commitado
git diff HEAD --stat | head                                                        # working tree ~limpo (só este par)
npm test                                                                           # baseline: 6 pass, 0 fail, 0 skip
```

Baseline ≠ 6 pass → **ABORTAR** e investigar antes de tocar schema.

### 0.2 Emendas da aprovação presentes (verificar, não refazer)

- [ ] `grep -n "Nota de minimalismo" docs/work/PLAN_CTX_MASTER.md` → 1 hit (§2)
- [ ] `grep -c "Emenda de minimalismo" docs/ROTEIRO_IMPLEMENTACAO.md` → 2 (§4.3-1 e §4.4)
- [ ] `ls docs/architecture/adr/ADR-0019-fontes-via-btp-destinations.md` + `grep -c "0019" docs/architecture/adr/README.md` → ≥1

### 0.3 Ancoragem no alvo

- [ ] `grep -n "entity Items" db/schema.cds` → `:34` · `grep -n "ItemStatus" db/schema.cds` → `:18` (o que sai)
- [ ] `grep -n "@path: '/main'" srv/service.cds` → `:12` · `grep -n "before(\['CREATE', 'UPDATE'\]" srv/service.js` → `:50` (padrão L10)
- [ ] `grep -n "MIN_SCAN_MINUTES" srv/lib/tenant-settings-registry.js` → presente (piso por tier, P6)
- [ ] `grep -c "rule-evaluator\|RuleVersions\|ContentPacks" srv/ db/ -r` → **0** (símbolos novos)
- [ ] `ls db/data 2>&1` → vazio/inexistente (R5) · `ls srv/packs 2>&1` → inexistente (novo)
- [ ] `ls srv/_i18n 2>&1` → anotar se existe (formato de mensagens: conferir `docs/api/00_Contrato_de_Erro.md` e o guide de API para o padrão de códigos)
- [ ] `cf target` → org/space da F1 · `cf marketplace -e auditlog 2>&1 | grep -i premium` → plano listado (**bloqueador da ETAPA 5/8**; ausente → registrar F-finding e DEFERIR a auditoria até o operador corrigir o entitlement)
- [ ] `npm view @cap-js/audit-logging version` → anotar major (travar no `package.json`)

### 0.4 Probe do contrato de UNIQUE (Diretiva 7)

Script descartável no scratchpad (nunca no repo): com `@cap-js/sqlite`, criar tabela com UNIQUE composto, inserir duplicata via `db.run(INSERT…)` e imprimir `err.code`/`err.message`. Repetir contra HANA **na ETAPA 8** (mesmo probe via `cf ssh`, driver `hdb` → esperado `code: 301`). Colar os dois shapes na Diretiva 7.

**Runtime:** n/a (only static) — leitura/verificação + probe descartável fora do caminho de produção.

---

## ETAPA 1 — Schema do núcleo (6 entidades) (Complexidade: Média)

**Arquivos:** `db/schema.cds`.

Substituição integral conforme PLAN §2: remover `ItemStatus`/`Items`; criar os types `RuleOperator { EQ; NE; CONTAINS; NOT_CONTAINS; IN_; EXISTS }` (atenção: `IN` é palavra reservada em CDS — usar `IN_` com valor literal `'IN'` OU validar que `IN` compila; divergência = finding), `Criticality`, `RuleOrigin`, `PackArea`; criar `Sources`, `Rules`, `RuleSources`, `RuleVersions`, `ContentPacks`, `Events` **exatamente com os campos/chaves/defaults do PLAN §2** (nada além — Diretiva 8). Anotações: `@assert.unique` (destinationName; idempotência de Events), `@assert.range` nos enums (padrão F1), `@PersonalData` fica para a ETAPA 5.

### Validação da Etapa 1

**Estática:**
- [ ] `npx cds compile db` → exit 0 · `grep -c "^entity " db/schema.cds` → **6** · `grep -cE "Items|ItemStatus|connectorType|entity Jobs|entity Findings" db/schema.cds` → **0**
- [ ] `grep -rniE "orgunit|matrix|RuleMatrices" db/ srv/` → **0**
- [ ] Diretiva 9 completa após `npx cds build --production` (colar os 3 outputs)

**Runtime:** n/a (only static) — schema sem serviço ainda; o runtime chega nas ETAPAs 6/8.

---

## ETAPA 2 — Avaliador (lib pura) + units discriminadores (Complexidade: Média)

**Arquivos:** `srv/lib/rule-evaluator.js`, `test/lib/test-rule-evaluator.js`.

2.1 Implementar `compile(definition)` e `evaluate(definition, events, {maxSample=20})` conforme PLAN §4.2: registry fechado P9 como **const exportada** (guarda), lookup plano de campo, comparações case-insensitive, `IN` com array, `EXISTS` não-vazio; definition inválida/operador desconhecido → `throw` tipado (`code: 'INVALID_DEFINITION'`).
2.2 Unit node-puro (contrato 0/42/FAIL): matriz de verdade dos 6 operadores (happy+negativo), definition corrompida, `EXISTS` com vazio, `evaluate` com `sample ≤ maxSample`, **paridade**: snapshot de exemplo do pack (ETAPA 4) compila sem erro.

**Prova por mutação (guarda crítica §6.7):**

| # | Mutação (reverter após cada; conferir restauração por hash `sha1sum`) | Caso que TEM de falhar |
|---|---|---|
| M1 | Remover a validação de operador contra o registry no `compile` | TC-F2-1 (operador fora do registry aceito) |

### Validação da Etapa 2

**Estática:**
- [ ] `node --check` nos 2 arquivos · `grep -n "OPERATORS" srv/lib/rule-evaluator.js` → registry na guarda (anotar linha)

**Runtime:**
- [ ] `node test/lib/test-rule-evaluator.js` → `N ok / 0 FAIL`, exit 0; M1 aplicada → exit 1 apontando TC-F2-1; revertida → exit 0

---

## ETAPA 3 — Serviço: projeções, guards, actions (Complexidade: Alta)

**Arquivos:** `srv/service.cds`, `srv/service.js`, `srv/_i18n/messages.properties` (ou formato vigente conferido na 0.3).

3.1 `service.cds`: projeções `Sources`/`Rules` (CRUD) e `RuleVersions`/`Events`/`ContentPacks` (`@readonly`); actions/functions com os tipos do PLAN §4.3 (`UpsertSimpleRule`, `publishRule`, `revertRule`, `dryRunRule`, `installContentPack`, `listContentPacks`).
3.2 Guards P6 em `before CREATE/UPDATE Sources`: piso `max(15, MIN_SCAN_MINUTES)` / teto 1440 / `overlap ≤ intervalo` → `req.reject(400, 'CADENCE_FLOOR'|'CADENCE_CEILING'|'OVERLAP_GT_INTERVAL')` com textos no bundle i18n.
3.3 Validação de enum L10 em `Rules` (operator/criticality/origin) — reusar o padrão de `service.js:50`, agora dirigido pelo registry do evaluator (call site da guarda — anotar linha).
3.4 `publishRule`/`revertRule`: snapshot completo (PLAN §3.1) → `INSERT RuleVersions(rule, N+1)`; capturar violação de UNIQUE (Diretiva 7) → `req.reject(409, 'VERSION_CONFLICT')`; atualizar `Rules.currentVersionNo`. `revertRule` valida `toVersionNo` existente e re-publica o snapshot antigo (origin preservada, `note` automática `revert-to-N`).
3.5 `dryRunRule`: resolve definition (inline OU última versão publicada do `ruleId` — nunca a `Rules` mutável), janela obrigatória, `maxEvents` teto 5000, chama `evaluate` — **sem nenhuma escrita**.
3.6 Guard de baseline: `before DELETE Rules` + `before UPDATE` que ligue `enabled=false` com `baselineProtected` → `req.reject(403, 'BASELINE_PROTECTED')` (anotar linha — guarda; TC-F2-4 é o call site da prova).
3.7 `RuleVersions`: ZERO handlers de escrita (imutabilidade por contrato).

### Validação da Etapa 3

**Estática:**
- [ ] `npx cds compile srv` → exit 0 · `grep -n "VERSION_CONFLICT\|BASELINE_PROTECTED\|CADENCE_FLOOR" srv/service.js srv/_i18n/*` → guardas + textos presentes
- [ ] `grep -nE "UPDATE.*RuleVersions|DELETE.*RuleVersions" srv/` → 0 fora de comentário

**Runtime:** coberto pela ETAPA 6 (integração) — nenhum boot isolado aqui.

---

## ETAPA 4 — Content packs: estrutura + 1º pack (Complexidade: Média)

**Arquivos:** `srv/packs/btp-audit-baseline.v1.json`, `srv/lib/content-packs.js`, `srv/service.js`.

4.1 `content-packs.js`: `catalog()` (lê `srv/packs/*.json`, valida shape) e `install(db, packId, user)` — **tudo-ou-nada**: cada regra do pack compilada pelo evaluator ANTES de qualquer INSERT; cria `Rules` (origin `PACK`, `baselineProtected` herdada, `pack` preenchido) + `RuleVersions` v1 + linha `ContentPacks`; idempotência: pack já instalado → `{rulesCreated: 0, skipped: true}` sem tocar nada.
4.2 O pack `btp-audit-baseline` v1 (PLAN §4.4): área `SECURITY`, `baselineProtected: true`, ~6 regras sobre `normalized` de eventos AUDITLOG BTP (login-failures, destination-changed, role-collection-changed, trust-changed, user-created, service-key-created) — campos/valores realistas do formato de audit log do BTP.

### Validação da Etapa 4

**Estática:**
- [ ] `node -e "JSON.parse(require('fs').readFileSync('srv/packs/btp-audit-baseline.v1.json'))"` → exit 0 · `grep -c '"rules"' srv/packs/*.json` → 1 · `ls db/data 2>&1` → segue vazio (R5)
- [ ] Guarda E call site da validação de pack: `content-packs.js:<linha do compile>` E `service.js:<linha do installContentPack>`

**Runtime:** coberto pela ETAPA 6 (TC-F2-4).

---

## ETAPA 5 — Auditoria oficial (Complexidade: Baixa)

**Arquivos:** `db/schema.cds`, `package.json`, `mta.yaml`.

5.1 `@PersonalData` conforme PLAN §4.5: `Events` com `@PersonalData.EntitySemantics: 'Other'` e `actorId` com `@PersonalData.IsPotentiallyPersonal` (formato exato do plugin — conferir README do `@cap-js/audit-logging` instalado; divergência = finding).
5.2 `package.json`: dep `@cap-js/audit-logging` na major anotada na 0.3.
5.3 `mta.yaml`: resource `mav-context-engine-auditlog` (`org.cloudfoundry.managed-service`, service `auditlog`, plan `premium`) + require no módulo `srv`.

### Validação da Etapa 5

**Estática:**
- [ ] `grep -c "@PersonalData" db/schema.cds` → ≥2 · `grep -n "audit-logging" package.json` → 1 · `grep -n "auditlog" mta.yaml` → resource+require
- [ ] `npm install` → lockfile atualizado; `npx cds compile srv` → exit 0 com o plugin carregado

**Runtime:** binding/escrita real validados na ETAPA 8 (dependem do deploy).

---

## ETAPA 6 — Integração local + mutações M2/M3 (Complexidade: Alta)

**Arquivos:** `test/integration/test-rule-motor.js`.

Boot do SRV via `cds.test` (perfil test sqlite/mocked da raiz; log via `fs.writeSync(2,…)` — pitfall §6.5). Fixture: 1 `Sources` válida + `Events` sintéticos inseridos via serviço privilegiado. Casos (0/42/FAIL): **TC-CTX-3** (3 rejeições 400 com código certo + 1 criação 201), **TC-CTX-12** (upsert→publish v1→dryRun→edit+publish v2→dryRun distinto→revert→dryRun igual v1; `versionNo` 1,2,3), **TC-F2-3** (2 publish concorrentes → um 200 + um 409 `VERSION_CONFLICT`), **TC-F2-4** (install ×2 idempotente; DELETE baseline → 403), **TC-F2-5** (dryRun não altera COUNTs de `RuleVersions`/`Events`), **TC-F2-6** (operator `LIKE` → 400, nada persistido), **TC-F2-7** (PATCH/DELETE em `RuleVersions` → rejeitado pelo `@readonly`).

**Prova por mutação (reverter + conferir hash após cada):**

| # | Mutação | Caso que TEM de falhar |
|---|---|---|
| M2 | Comentar o guard `BASELINE_PROTECTED` (3.6) | TC-F2-4 |
| M3 | Comentar o guard de piso de cadência (3.2) | TC-CTX-3 |

### Validação da Etapa 6

**Estática:**
- [ ] `grep -c "TC-" test/integration/test-rule-motor.js` → ≥7 casos nomeados

**Runtime:**
- [ ] `node test/integration/test-rule-motor.js` → `N ok / 0 FAIL`, exit 0 (ou SKIP 42 com motivo de ambiente — investigar antes de aceitar)
- [ ] `npm test` → **8 suítes: 8 pass, 0 fail** (6 da baseline + 2 novas) — colar sumário
- [ ] M2 e M3 aplicadas → exit 1 no caso esperado; hash restaurado após revert

---

## ETAPA 7 — Doc de API + coleção + runbook (Complexidade: Baixa)

**Arquivos:** `docs/api/` (novo doc do motor + coleção no formato do guide, conferido na 0.3), `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md`.

7.1 Doc das actions/entidades novas: payloads com exemplos, códigos de erro (`CADENCE_*`, `VERSION_CONFLICT`, `BASELINE_PROTECTED`, `INVALID_DEFINITION` — alinhados ao `00_Contrato_de_Erro.md`), **key predicate composto** de `RuleVersions` com URL completa (R6/pitfall §6.6) e o **contrato `MAV.*` das destinations** (ADR-0019: chaves v1, exemplo de destination completa).
7.2 Coleção de requests executável (mesma janela — §6.3).
7.3 Runbook: §5 ganha a linha de re-medição do upgrade (preencher com o número real da ETAPA 8) e §4 as tabelas novas consultáveis.
7.4 Registro de parâmetros: **nenhuma env var nova nesta entrega** — declarar na doc do motor.

### Validação da Etapa 7

**Estática:**
- [ ] `npm run gen:index && npm run lint:docs` → exit 0 · códigos de erro do doc = os do `service.js` (grep cruzado)

**Runtime:** n/a (only static) — documentação; a coleção é exercitada na ETAPA 8.

---

## ETAPA 8 — Deploy + upgrade de frota + smoke runtime real (Complexidade: Média)

**Arquivos:** somente execução (build/deploy/probes via runbook §3-§4).

8.1 `npm test` verde → `mbt build` → `cf deploy` (background); **medir upgrade-all** pelos timestamps dos logs do mtx (padrão F1 7.4) e preencher o runbook (7.3).
8.2 Probe HANA da Diretiva 7 (0.4) via `cf ssh` → colar `err.code` real. **[Não executada na entrega — gap F10; medida a posteriori em 2026-08-07: `code=301`, `sqlState='23000'` nas duas camadas — ver Adendo da Diretiva 7]**
8.3 Smoke com JWT do tenant consumer (client_credentials na zona `customer-consumer-subaccount` — padrão F1):
  - `POST /main/Sources` `{scanEveryMinutes: 5…}` → **400** `CADENCE_FLOOR`; payload válido → **201**;
  - `UpsertSimpleRule` → `publishRule` → **SQL bruto** no container do TENANT (creds via SM API, padrão da F1/ETAPA 6): `SELECT VERSIONNO, PUBLISHEDBY FROM MAV_CONTEXT_RULEVERSIONS …` → `1`;
  - fixture: INSERT de 2-3 `Events` no container do tenant (mesmo canal SQL) → `dryRunRule` → `matched ≥ 1`;
  - `publishRule` v2 + `revertRule` → SQL mostra `versionNo` 1,2,3; dryRun volta ao comportamento v1;
  - `installContentPack` → regras `PACK` no SQL; repetir → `rulesCreated: 0`;
  - auditoria: `cf logs mav-context-engine-srv --recent | grep -i audit` → envio sem erro (a conferência do viewer do ALS no cockpit é do operador — registrar como observação).
8.4 TC-CTX-9: `GET /main/$metadata` do tenant lista as entidades novas; tenant da F1 continua respondendo.

### Validação da Etapa 8

**Runtime (obrigatória):** todos os outputs de 8.1-8.4 **colados** (valores concretos); serviços `cf services` com `-auditlog create succeeded`; upgrade medido registrado no runbook.

**Executada em 2026-08-07 — outputs reais:**
- [x] 8.1 `mbt build` + `cf deploy` → exit 0; `mav-context-engine-auditlog | auditlog | premium | mav-context-engine-srv | create succeeded`; `VCAP_SERVICES` do srv = `hana,auditlog,service-manager,xsuaa`. **Upgrade de frota: 3,69 s/tenant** (`upgrading {tenants:[90ea880a…]}` 18:46:50.86 → `successfully deployed` 18:46:54.55) — runbook §5 atualizado
- [x] 8.3 guards (JWT `client_credentials` da zona do consumer): `5min → 400 cadence_below_floor` · `1500 → 400 cadence_above_ceiling` · `overlap 45>30 → 400 overlap_exceeds_interval` · `15min → 201`
- [x] 8.3 ciclo completo: `UpsertSimpleRule → 200 (currentVersionNo=null — não publica)` · `publishRule → versionNo=1` · `publishRule v2 → 2` · `revertRule(1) → 3`; **SQL bruto no container do TENANT** (SM creds, via `cf ssh`): `[{versionNo:1,note:"smoke v1"},{2,"smoke v2"},{3,"revert-to-1"}]` + 6 versões `pack btp-audit-baseline v1.0.0`; contagens: SOURCES 1, RULES 7, RULEVERSIONS 9, CONTENTPACKS 1, EVENTS 4
- [x] 8.3 avaliação sobre eventos REAIS (4 inseridos por SQL no container do tenant): versão vigente (snapshot v1, `EQ authentication.failed`) → **matched=2** (`alice@mav`, `bob@mav`); inline `CONTAINS destination` → 1; `IS_SET` → 4; **`NE` em campo ausente → 0** (regra transversal do avaliador provada em produção)
- [x] 8.3 pack: `rulesCreated=6 skipped=false` → repetição `rulesCreated=0 skipped=true`; 6 regras com `baselineProtected=true` e `currentVersionNo=1`; `DELETE → 403 rule_baseline_protected`; `PATCH enabled=false → 403`; `listContentPacks` com `installed=true`
- [x] 8.3 auditoria: aviso `Skipping data-subject enrichment` presente às **18:50:11** (semântica `Other`) e **ausente** no `GET /main/Events` das **18:55:38**, após o redeploy das 18:55:01 com a semântica corrigida (finding F8)
- [x] 8.4 `GET /main/$metadata` → 200 com `Sources, Rules, RuleSources, RuleVersions, ContentPacks, Events`; tenant da F1 segue respondendo

---

## ETAPA 9 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/*`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN.

Conforme o padrão do repo: DTs novas (se restarem) nascem em CONSOLIDADA **e** PENDENTES no mesmo ato; nenhuma DT é fechada por esta frente (a represada PURGE-QUEUE segue aguardando F3). Com as 3 portas do DoD atravessadas (checklist do PLAN §7 verde, suíte verde, runtime da ETAPA 8 executado sem `DT-VALIDATION-RUNTIME-PENDING`): mover PROMPT **e** PLAN para `docs/work/done/`, corrigir links cruzados (`grep -rln "work/PLAN_CTX_MODELO_MOTOR\|work/PROMPT_CTX_MODELO_MOTOR" docs/ | grep -v done`), `npm run gen:index` + `npm run lint:docs` → exit 0. **Operações git nunca são etapa** — o fecho é do operador.

### Validação da Etapa 9

- [ ] `ls docs/work/done/PROMPT_CTX_MODELO_MOTOR.md docs/work/done/PLAN_CTX_MODELO_MOTOR.md` → presentes; ausentes de `docs/work/`
- [ ] Links cruzados → 0 quebrados; INDEX/lint verdes

**Runtime:** n/a (only static) — arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação (F1 integrada, emendas, âncoras, marketplace auditlog, probe UNIQUE) | Baixa | leitura |
| 1 | Schema do núcleo — 6 entidades | Média | `db/schema.cds` |
| 2 | Avaliador + units + M1 | Média | `srv/lib/rule-evaluator.js`, `test/lib/…` |
| 3 | Serviço: guards P6/L10, actions, 409/403, i18n | Alta | `srv/service.cds`, `srv/service.js`, i18n |
| 4 | Packs: lib + 1º pack | Média | `srv/packs/…`, `srv/lib/content-packs.js` |
| 5 | Auditoria (@PersonalData, plugin, mta) | Baixa | schema, `package.json`, `mta.yaml` |
| 6 | Integração local + M2/M3 | Alta | `test/integration/test-rule-motor.js` |
| 7 | Doc de API + coleção + runbook + contrato MAV.* | Baixa | `docs/api/*`, runbook |
| 8 | Deploy + upgrade medido + smoke real | Média | execução |
| 9 | Sync de registries + arquivamento | Trivial | registries + par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 (2 é independente de 3-5; 7 pode andar em paralelo a 6).

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0.3 | **Média** | O PROMPT prescreveu `srv/_i18n/messages.properties` com códigos `UPPER_SNAKE` (`CADENCE_FLOOR`), mas o repo **já tem contrato próprio**: códigos **snake_case** montados pelo builder central `srv/lib/errors.js` (docs/api/00_Contrato_de_Erro.md §2/§1); **nenhum** bundle `.properties` existe no projeto (i18n é camada opcional por cima do builder) | Seguir o PROMPT criaria um segundo padrão de erro no mesmo serviço | Diretiva 1 prevalece: códigos novos em snake_case como funções do `errors.js` — `cadence_below_floor`, `cadence_above_ceiling`, `overlap_exceeds_interval`, `rule_version_conflict`, `rule_baseline_protected`, `rule_definition_invalid`, `content_pack_not_found`, `rule_version_not_found`. ETAPA 3 escreve em `srv/lib/errors.js`, não em `_i18n/` |
| F2 | 0.3 | Info | `cf marketplace -e auditlog` → plano **premium disponível e `free`** ("Premium plan… supports extending the retention period"; coluna free-or-paid = **free**) | Risco R1 do PLAN reduzido; custo por GB não incide neste plano no subaccount atual | Prosseguir com `premium` no mta; registrar no runbook que o plano está listado como gratuito nesta subaccount (custo pode mudar por volume/contrato — não é promessa) |
| F3 | 0.3 | Info | `@cap-js/audit-logging` versão corrente **1.2.2** | — | Travar como `^1` no `package.json` (ETAPA 5) |
| F4 | 0.4 | **Alta** | Shape do erro de UNIQUE **diferente do previsto**: `code` é genérico (`ERR_SQLITE_ERROR`, vale para qualquer erro sqlite) — a chave discriminadora é **`errcode` numérico** (1555 PK / 2067 UNIQUE) | Classificar por `code` mapearia **qualquer** erro de banco para 409 `rule_version_conflict` — corrida virando "conflito" falso | Diretiva 7 atualizada com o shape medido; classificador único `isUniqueViolation(err)` em `srv/lib/errors.js` ancorado em `errcode`/`code` numérico, com unit próprio (ETAPA 2) |
| F5 | 1 | Baixa | `IN` **e** `EXISTS` são palavras reservadas em CDS (o PLAN P9 previa só o problema de `IN`); usá-las como símbolo de enum exigiria escape `![...]` em todo lugar | Operadores do contrato público mudam de nome | Renomeados para `IN_LIST` e `IS_SET` (símbolo **e** valor de wire), documentados na tabela de operadores do doc de API |
| F6 | 6 | **Alta** | **Defeito real de produto, pego pelo TC-F2-4:** a guarda de baseline extraía o ID de `req.data`/`req.params` — um `DELETE …where(…)` (ou UPDATE em lote) **não passa** o ID por esse caminho e escapava da guarda por completo | Regra de baseline protegida podia ser removida por where-clause; a guarda parecia funcionar porque o teste inicial usava chave na URL | Guardas de `Rules` e `Sources` passaram a resolver as linhas-alvo com `SELECT.from(req.subject)` — cobre chave, where-clause e lote. Mutação M2 prova (`srv/service.js:181` guarda; TC-F2-4 call site) |
| F7 | 6 | Média | Teste de integração dava **falso verde** ao usar `cds.tx().run(...)`: essa transação executa direto no banco e **passa por cima dos handlers** do serviço — todos os casos de rejeição "passavam" sem exercitar guarda alguma | Suíte verde com guardas inertes (o pior modo de falha de um teste) | Passou a usar `srv.tx(...)`; comentário no arquivo explicando a armadilha. Registrado em `pitfalls.md` §6.9 |
| F8 | 8 | **Alta** | Auditoria com `EntitySemantics: 'Other'` **descartava o titular** em runtime: `"Skipping data-subject enrichment"` — `Other` pressupõe associação navegável a uma entidade `DataSubject`, que o produto não tem (não há cadastro de pessoas) | Trilha registrando o acesso mas sem dizer de quem era o dado — ADR-0018 é load-bearing; trilha fraca é pior que ausente porque parece cumprida | `Events` anotada como portadora do titular (`DataSubjectRole: 'Actor'`, `actorId` = `DataSubjectID`); aviso eliminado (medido local e em CF). **TC-F2-10** + mutação **M4** impedem regressão silenciosa |
| F9 | 8 | Info | Upgrade de frota com o modelo de 6 tabelas: **3,69 s/tenant** (18:46:50.86 → 18:46:54.55), contra 2,8 s com 1 tabela na F1 | — | Registrado no runbook §5 |
| F10 | pós-fecho | **Alta** | **A ETAPA 8.2 (probe HANA do shape de UNIQUE) não foi executada na entrega** — o par foi arquivado com o ramo HANA de `isUniqueViolation` presumido e placeholders "colar aqui" intactos; nenhum finding nem `DT-VALIDATION-RUNTIME-PENDING` registrou o pulo. Descoberto pela revisão adversarial do ADR-0020 (2026-08-07, mesmo dia) | O 409 de publicação concorrente rodava em produção sobre contrato não-medido; pior: o registro dizia "MEDIDO" | Probe executada a posteriori contra o HANA real (duas camadas, shape idêntico `{code:301, sqlState:'23000'}`); `errors.js`, Diretiva 7 e ATALHO corrigidos com o valor medido; a lição virou reforço do checklist do ADR-0020 (probe é item grepável, não prosa) |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-CTX-TIER-FLOOR-01 | 3 | Piso de cadência **por tier** não aplicado — vale só o piso absoluto de 15 min. `MIN_SCAN_MINUTES` existe no registry da F1 mas exige leitura do container do provider a partir do `srv` (gatilho: frente que trouxer esse leitor / tiers) | Média | Construir o leitor de plataforma no srv agora seria infraestrutura sem consumidor além deste guard (invariante 11); o piso absoluto já protege o limite inferior de qualquer tier. Marcado `PENDENTE-CONSUMIDOR(F8)` em `srv/service.js` |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

**Categoria:** CRÍTICO (máquina de versões imutável `Rules→RuleVersions` que a F5 consumirá; contrato de erro entre serviços). NÃO executar durante a entrega — consumir só se o smoke pós-deploy revelar comportamento não explicado.

### Resumo de mudanças

- 6 entidades novas no modelo de TENANT; `Items` removido.
- Motor: publish/revert por INSERT versionado (nunca UPDATE); dry-run sem escrita.
- Packs instaláveis idempotentes; guards de cadência e baseline; auditoria via plugin.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Tabela | `MAV_CONTEXT_RULEVERSIONS` (container do tenant) | `versionNo` denso 1..N por rule; nunca UPDATE | SQL bruto via SM creds (runbook §4) |
| Action | `publishRule` (`srv/service.js:<linha>`) | corrida → um 200 + um 409 | TC-F2-3 / 2 curls simultâneos |
| Guarda | `BASELINE_PROTECTED` (`srv/service.js:<linha>`) | DELETE de regra de pack → 403 | TC-F2-4 / curl |
| Guarda | cadência (`srv/service.js:<linha>`) | `scanEveryMinutes<15` → 400 `CADENCE_FLOOR` | TC-CTX-3 / curl |
| Lib | registry `OPERATORS` (`rule-evaluator.js:<linha>`) | operador fora → `INVALID_DEFINITION` | TC-F2-1 |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape verificado | Source de verdade |
|---|---|---|---|
| driver DB (`@cap-js/sqlite`/`hana`) | INSERT com UNIQUE violado | sqlite `{code:'ERR_SQLITE_ERROR', errcode:1555\|2067}` (probe 0.4) · HANA `{code:301, sqlState:'23000'}` (probe 2026-08-07, duas camadas — Adendo F10) | probe + `node_modules/@cap-js/*` |
| `@cap-js/audit-logging` | escrita automática via `@PersonalData` | log de envio sem erro | README do plugin instalado |

### Sintomas esperados se quebrar

| Sintoma | Provável elo |
|---|---|
| 409 nunca acontece e versões duplicam | mapeamento do erro UNIQUE (Diretiva 7) errado |
| dryRun muda comportamento sem publish | avaliação lendo `Rules` em vez de snapshot (P3 violado) |
| Regra de pack deletável | guard 3.6 sem call site |
| 400 de cadência vira 500 | código i18n ausente no bundle |
| Tenant sem as tabelas novas | resources do sidecar (F16) — validar tgz por nomes |

### Comandos de smoke profundo

```bash
cf logs mav-context-engine-srv --recent | grep -iE "error|audit"
# SQL bruto no container do tenant (SM creds — runbook §4): versões densas por rule
# SELECT RULE_ID, COUNT(*), MAX(VERSIONNO) FROM MAV_CONTEXT_RULEVERSIONS GROUP BY RULE_ID
```

### Cobertura runtime conhecida

- **Suíte default:** units do evaluator + integração do motor (sqlite) — não cobre HANA/ALS.
- **E2E real:** ETAPA 8 (JWT do tenant, SQL bruto, pack, auditoria) — smoke manual obrigatório com outputs colados.
