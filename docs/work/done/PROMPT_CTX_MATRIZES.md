# PROMPT — Matrizes de regras como unidade de ativação (ADR-0024)

**Ref:** [PLAN_CTX_MATRIZES.md](PLAN_CTX_MATRIZES.md) (fonte da verdade — este PROMPT executa, não re-decide); [ADR-0024](../../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md); referência de implementação (leitura obrigatória, nunca import): `sentinel/db/schema.cds:44-160,346-385`, `sentinel/srv/lib/apply-rules-service-handlers.js:1583-1900`, `sentinel/srv/lib/matrix-resolver.js`, `sentinel/srv/lib/rule-snapshot-loader.js`.
**Pré-requisito:** onda de correção de arquitetura integrada (par em `done/`; working tree limpo — verificar na ETAPA 0).
**Resultado:** matriz publicada+ativa avalia pelo snapshot; dormente/inativa não avalia; publicar nunca ativa; **toda matriz nasce INATIVA — inclusive a gerenciada do pack** (ativar é sempre ato do cliente, sem guarda de baseline no estado operacional); pack instala como matriz MAV e o pack instalado ANTES ganha matriz automaticamente no 1º pack-sync (provado por SQL no DEV); cópias (matriz e regra) nascem inertes; **notificação POR MATRIZ** (um e-mail por matriz, à lista dela) com **template MANAGED/CUSTOM** (ADR-0025); `RuleSources`/`NotificationTargets`/`setPackEnabled`/`copyContentPack` deixam de existir; suíte completa verde com TC-M1..M23 e mutações M-M1..M-M8 discriminantes.

**Status (2026-08-09):** **concluído** — ETAPAS 0–10 executadas; 3 portas do DoD atravessadas (checklist, `npm test` 17/17, cadeia de runtime no DEV com os 5 elos colados na RESOLVIDA §4). Par arquivado.

**Criticidade:** CRÍTICA — máquina de estados (draft/publish/active) + motor de avaliação. Seção `ATALHO DE VALIDAÇÃO PROFUNDA` mantida.

## Diretivas de Implementação

1. **Consistência de padrão** — referência estrutural: o próprio Sentinel (arquivos do Ref) para semântica; `srv/service.js` (guards com `targetsOf`, erros tipados) e `srv/lib/classifier.js` atuais para estilo.
2. **Zero breaking changes** — exceto os DECIDIDOS no PLAN (§0 P4/P7/P10): morrem `RuleSources`, `copyContentPack`, `setPackEnabled`, `ContentPacks.enabled/origin/trilha` e `NotificationTargets` (a lista vira POR matriz); o digest muda para 1 e-mail por matriz com template. Preservados: fila F3, ingestão, mecânica de claim/release do digest, contrato de erro, `copyRule`, anti-falso-SENT L1.
3. **Leitura antes de escrita** — linhas medidas em 2026-08-08.
4. **Validação de premissas externas** — ETAPA 0 bloqueadora.
5. **Findings** — tabela ao final de cada etapa.
6. **Premissas de framework** — composição CDS com chave composta por associação (`key matrix : Association`) já é padrão provado no repo (`RuleSources`); `@assert.unique` com coluna nullable (Findings.matrix) é validado no compile da ETAPA 1 e provado no upgrade DEV (R2 do PLAN).
7. **Contrato de retorno de lib externa** — nenhum contrato de lib EXTERNA nova controla fluxo nesta entrega (crypto/sha256 é node core). Contratos internos que controlam fluxo: `db.run(INSERT/UPDATE)` devolve `{changes}` no sqlite (usar `changes ?? rowCount` onde linhas afetadas decidem); `isUniqueViolation(e)` de `srv/lib/errors.js` é o discriminador do dedup e do publish concorrente.
8. **Snapshot é a fonte de CONTEÚDO; flags são vivos** — nenhuma leitura de `RuleVersions`/`Rules.field/operator/value` no caminho de avaliação; nenhuma leitura de snapshot para `enabled/active`. Violação disso é o defeito que TC-M3/TC-M4 existem para pegar.

## Protocolo de execução (obrigatório para o agente executor)

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1; não peça permissão.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA; `completed` só com validação verde.
3. **Read antes de Edit, no MESMO turno.**
4. **Ao fechar cada etapa** — rodar o bloco de validação e reportar 1-2 linhas verbatim.
5. **PARE somente se** (lista fechada do PROMPT_GUIDE §10.2): grep da ETAPA 0 diverge; âncora inexistente; shape real difere; validação falha não-trivial; ambiguidade sem caminho conservador; inventar nome/shape; finding crítico.
6. **NÃO pare para** confirmar etapa verde ou re-perguntar o que PLAN/ADR já decidem.
7. **Deploy não é parada** — runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida. Ambiente genuinamente indisponível (sem login/credencial/dados) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` (comando + output esperado + bloqueador).
8. **RELATÓRIO FINAL** no formato §10.4; git nunca (operador) — exceto `cf deploy`, autorizado ao agente (P8).

## Contexto

O ADR-0024 (Aceito 2026-08-08, revisado pelo operador antes da execução) reintroduz a camada de matrizes do Sentinel: matriz = unidade de ativação/publicação/relatório; regra = definição de catálogo. Decisões fechadas no PLAN §0 (P1–P11): snapshot-only para conteúdo, liveness ao vivo, publicar ≠ ativar, TODA matriz nasce inativa (inclusive a do pack), pack como matriz gerenciada com migração automática via pack-sync, `RuleSources` morre ("sem vínculo = todas" migra para `MatrixSources`), dedup `(event, rule, matrix)`, notificação POR MATRIZ (`MatrixNotificationTargets` + e-mail por matriz; `NotificationTargets` morre), template gerenciado MANAGED/CUSTOM (ADR-0025).

---

## ETAPA 0 — Re-validação de premissas + captura do estado DEV (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura (+ scratchpad).

### 0.1 Pré-requisitos integrados

```bash
git log --oneline -1        # HEAD deve conter a onda de correção (ou commit posterior)
git status --porcelain      # limpo além dos docs desta onda (ADR-0024/PLAN/PROMPT/README/AGENTS/OVERVIEW)
grep -c "resolveSourceDestination" srv/lib/destinations.js   # ≥1 (onda anterior presente)
```

### 0.2 Ancoragem no alvo

- [ ] `grep -n "entity RuleMatrices\|entity MatrixRules\|entity MatrixVersions\|entity MatrixSources" db/schema.cds` → **0** (novas).
- [ ] `grep -n "entity RuleSources" db/schema.cds` → 1 (a remover); `grep -rln "RuleSources" srv/ test/` → consumidores conhecidos (classifier, service, pack-sync?, testes) — anotar a lista real.
- [ ] `grep -n "setPackEnabled\|copyContentPack" srv/service.cds` → linhas atuais (a remover); `grep -n "enabled\|origin" db/schema.cds | grep -A0 "20[0-9]"` → campos de ContentPacks a remover.
- [ ] `grep -n "loadPublishedRules" srv/lib/classifier.js` → assinatura atual; `grep -n "claimFindings\|TARGETS" srv/lib/notify/digest.js` → pontos que a P10 reescreve (claim por matriz; lista da matriz no lugar de `NotificationTargets`); `grep -n "entity NotificationTargets" db/schema.cds` → 1 (a remover).
- [ ] `ls srv/lib/matrices.js` → **falha** (novo).
- [ ] Sentinel (referência): `grep -n "snapshotRules" sentinel/srv/lib/apply-rules-service-handlers.js | head -3` → presente (leitura obrigatória feita).

### 0.3 Captura do estado DEV (ANTES do deploy que dropa `RULESOURCES` — risco R1)

Via `cf ssh mav-context-engine-srv` (receita runbook §4), no container do tenant `90ea880a-…`:

- [ ] `SELECT COUNT(*) FROM MAV_CONTEXT_RULESOURCES` + listagem (se >0, anotar pares rule↔source — viram `MatrixSources` na migração; esperado: 0 para regras de pack).
- [ ] `SELECT PACKID, VERSION FROM MAV_CONTEXT_CONTENTPACKS` e contagem de `RULES origin='PACK'` ativas (baseline da migração TC-M14 em runtime).
- [ ] `SELECT COUNT(*) FROM MAV_CONTEXT_FINDINGS` (linhas antigas ficam com `MATRIX_ID` NULL — R2).

**Runtime:** o da 0.3 (SQL real colado); 0.1/0.2 estáticos.

---

## ETAPA 1 — Schema (Complexidade: Média)

**Arquivos:** `db/schema.cds`

Conforme PLAN §2 (shapes fechados; espelho Sentinel com os nomes decididos): + `RuleMatrices` (com `@assert.unique {name}`, `notificationChannel : ChannelType default 'SMTP_CENTRAL'`), `MatrixRules`, `MatrixVersions` (PK `(matrix, version)`), `MatrixSources`, `MatrixNotificationTargets` (cuid; `matrix` not null + `address` + `enabled`; `@assert.unique (matrix, address)`), `NotificationTemplates` (key `id : String(10)` `MANAGED|CUSTOM`; `html : LargeString`; `version`; `updatedBy/At`; `lastSyncAt`); `Findings` + `matrix : Association to RuleMatrices` + `@assert.unique` `(event, rule, matrix)`; `Notifications` + `matrix` (nullable — legado); `NotificationSettings` + `templateMode : String(10) default 'MANAGED'`; `ContentPacks` − `enabled/origin/enabledChangedBy/enabledChangedAt` + `matrix : Association to RuleMatrices`; − `entity RuleSources` (e a composição `Rules.sources`) e − `entity NotificationTargets`. **Não tocar** os 3 `PENDENTE-CONSUMIDOR`. Comentários citam ADR-0024/0025 (e trocam menções ADR-0015 nos blocos tocados).

### Validação da Etapa 1

**Estática:** `npx cds compile db --to sql | grep -cE "RULEMATRICES|MATRIXRULES|MATRIXVERSIONS|MATRIXSOURCES"` → ≥4; `... | grep -c RULESOURCES` → 0; `grep -c "PENDENTE-CONSUMIDOR" db/schema.cds` → 3.
**Runtime:** n/a (only static) — comportamento nas ETAPAs 3–6.

---

## ETAPA 2 — `matrices.js` + erros (Complexidade: Baixa)

**Arquivos:** `srv/lib/matrices.js` (novo), `srv/lib/errors.js`

`buildSnapshot`/`snapshotHash`/`parseSnapshot` puros (PLAN §4.1; shape do snapshot do PLAN §2). Erros novos: `matrix_version_not_found` (404), `matrix_version_conflict` (409), `template_managed_immutable` (403), `template_invalid` (422 — tamanho/token obrigatório); matriz inexistente → `entityNotFoundById` existente. **NÃO existe `matrix_baseline_protected`** (P3: desativar baseline é permitido).

### Validação da Etapa 2

**Estática:** `node --check` nos 2; `node -e "const m=require('./srv/lib/matrices');console.log(typeof m.buildSnapshot, m.snapshotHash('x').length)"` → `function 64`.
**Runtime:** coberto pela suíte nova (ETAPA 6).

---

## ETAPA 3 — Service: ciclo de vida + guards (Complexidade: Alta)

**Arquivos:** `srv/service.cds`, `srv/service.js`

PLAN §4.2 na íntegra: exposição das entidades (Versions read-only; `MatrixNotificationTargets` CRUD com a validação L9/L10 herdada da entidade antiga; `NotificationTemplates` read-only + guard 403 `template_managed_immutable` em UPDATE/DELETE da linha MANAGED), actions `publishMatrix/discardDraft/rollbackMatrix/setMatrixActive/copyMatrix` + `uploadNotificationTemplate(html)` (valida e grava CUSTOM) + `setTemplateMode(mode)`; `before CREATE RuleMatrices` forçando draft/inativa; draft-flip; guard MAV só na COMPOSIÇÃO (P5 — **sem** guarda de baseline no `setMatrixActive`); `copyMatrix` copia vínculos + `MatrixSources` + **destinatários**; remoção de `copyContentPack`/`setPackEnabled` (+ tipos órfãos); `copyRule` intocado (sem vínculos — `RuleSources` morreu). Publish concorrente → `isUniqueViolation` → 409 `matrix_version_conflict`.

### Validação da Etapa 3

**Estática:** `npx cds compile srv --to json > /dev/null`; `grep -c "publishMatrix\|setMatrixActive\|copyMatrix\|rollbackMatrix\|discardDraft\|uploadNotificationTemplate\|setTemplateMode" srv/service.cds` → 7; `grep -c "setPackEnabled\|copyContentPack\|matrix_baseline_protected" srv/service.cds srv/service.js` → 0.
**Runtime:** `node test/integration/test-rule-motor.js` (após ETAPA 6) — nesta etapa, smoke mínimo: subir `cds.serve` em memória num script descartável e exercitar create→publish→activate com outputs colados.

---

## ETAPA 4 — Classifier por matrizes (Complexidade: Alta)

**Arquivos:** `srv/lib/classifier.js`

PLAN §4.3: `loadEligibleMatrices` + avaliação por snapshot com flags vivos, `firstMatchWins`, overrides, Finding com `matrix_ID`, cooldown com minutos efetivos, dedup `(event, rule, matrix)` via `isUniqueViolation`. Diretiva 8 vale aqui integralmente.

### Validação da Etapa 4

**Estática:** `grep -n "RuleVersions" srv/lib/classifier.js` → **0** no caminho de avaliação (snapshot embute definition); `grep -c "firstMatchWins\|criticalityOverride\|cooldownMinutesOverride" srv/lib/classifier.js` → ≥3.
**Runtime:** `node test/integration/test-classifier.js` (ETAPA 6).

---

## ETAPA 5 — Pack como matriz + migração automática (Complexidade: Alta)

**Arquivos:** `srv/lib/pack-sync.js`, `srv/lib/content-packs.js`, `srv/service.js` (installContentPack)

PLAN §4.4 + P10/P11: `ensureManagedMatrix` único (install E migração TC-M14) — cria a matriz gerenciada **INATIVA** (P3), publica v1 e NÃO ativa; sync de composição + republish preservando estado do cliente (`active`, `enabled`/overrides de vínculo, **destinatários**); `syncPlan` de conteúdo intocado (TC-B5/B6 continuam provando ruleKey). **Template**: arquivo `srv/templates/digest-email.v1.0.0.html` (inglês, tokens do ADR-0025) + política de sync na MESMA passada do pack-sync — upsert da linha `NotificationTemplates MANAGED` por comparação de `version`; NUNCA toca a CUSTOM.

### 5.b Digest por matriz + renderer com template

**Arquivos:** `srv/lib/notify/digest.js`, `srv/lib/notify/renderer.js`

P10: claim continua set-based com guard `status='NEW'`, agora `WHERE matrix_ID IS NOT NULL`; agrupamento POR matriz → 1 `Notification` (com `matrix`) e 1 e-mail POR matriz, à lista `MatrixNotificationTargets(enabled)` da matriz (assunto ganha o nome da matriz); matriz sem destinatário habilitado → `releaseFindings` daquele grupo + warn (achados voltam a NEW). Renderer: monta as partes dinâmicas (linhas da tabela, escapadas como hoje) e preenche o template selecionado (`templateMode`; CUSTOM ausente/inválido → MANAGED + warn).

### Validação da Etapa 5

**Estática:** `grep -c "ensureManagedMatrix" srv/lib/pack-sync.js srv/service.js` → ≥2; `grep -n "matrix" srv/lib/notify/digest.js | head -3` → agrupamento presente; `ls srv/templates/digest-email.v1.0.0.html` → existe; `grep -c "{{findingsRows}}" srv/templates/digest-email.v1.0.0.html srv/lib/notify/renderer.js` → ≥2.
**Runtime:** `node test/lib/test-pack-sync.js` e `node test/integration/test-notify-pipeline.js` (ETAPA 6).

---

## ETAPA 6 — Bateria: TC-M1..M17 + reescrita dirigida + mutações (Complexidade: Alta)

**Arquivos:** `test/lib/test-matrices.js` (novo — snapshot puro), `test/integration/test-rule-motor.js`, `test/integration/test-classifier.js`, `test/integration/test-notify-pipeline.js`, `test/lib/test-pack-sync.js`

Tabela TC do PLAN §5.1 é o contrato (TC-M1..M23; atenção: TC-M11 agora prova que desativar a BASELINE é PERMITIDO, e TC-M13/M14 provam a gerenciada nascendo INATIVA). Reescrita dirigida: casos antigos que assumem regra-avalia-sozinha são REESCRITOS para o modelo de matrizes (não deletados às cegas — cada um vira o equivalente com matriz, ou é removido com justificativa de 1 linha em comentário no próprio arquivo de teste). Mutações M-M1..M-M8 aplicadas uma a uma, exit 1 no caso alvo, revert por hash (`sha1sum`).

### Validação da Etapa 6

**Runtime:** as 5 suítes tocadas → `0 failed`; mutações provadas; `npm test` completo → 17 suítes 0 FAIL (baseline: 16 antes desta onda).

---

## ETAPA 7 — Docs de API + coleções (Complexidade: Baixa)

**Arquivos:** `docs/api/01_Motor_de_Regras.md`, `docs/api/03_Classificacao_e_Notificacao.md`, `docs/api/requests/01_motor_de_regras.http`, `docs/work/PLAN_CTX_MASTER.md`, `docs/ROTEIRO_IMPLEMENTACAO.md`

Ciclo completo documentado (create→bind→publish→activate; discard/rollback/copy; guards e erros novos); seções de `setPackEnabled`/`copyContentPack` REMOVIDAS (política de documentos vivos); `.http` com os requests novos; master/ROTEIRO: linguagem de matrizes nas frentes F5b/F7 (1–2 linhas cada). Sem env var nova → registro de parâmetros n/a (declarar).

### Validação da Etapa 7

**Estática:** `grep -rn "setPackEnabled\|copyContentPack" docs/api/` → 0; `grep -c "publishMatrix" docs/api/requests/01_motor_de_regras.http` → ≥1; `npm run gen:index && npm run lint:docs` → exit 0.
**Runtime:** n/a (only static) — documentação.

---

## ETAPA 8 — Validação consolidada local (Complexidade: Baixa)

**Runtime (obrigatória):** `npm test` → 17 suítes, 0 FAIL (contagens anotadas); `npx cds compile db --to sql`/`srv --to json` → 0; `npm run lint:docs` → 0; `mbt build` → exit 0 (`.mtar` novo).

---

## ETAPA 9 — Deploy (agente) + migração + cadeia de runtime (Complexidade: Alta — porta 3)

**Arquivos:** scratchpad (scripts); `cf deploy` executado PELO AGENTE (P8).

1. `cf deploy mta_archives/mav-context-engine_1.0.0.mtar -f` (retry se hana-free desligado — R5); upgrade de frota re-medido.
2. Elo 1 — migração automática: aguardar/forçar 1 ciclo de `pack-sync`; SQL: `RULEMATRICES` (matriz MAV **INATIVA** v1 — P3), `MATRIXRULES` (n = regras ativas do pack), `MATRIXVERSIONS` v1, linha `NOTIFICATIONTEMPLATES MANAGED` semeada.
3. Elo 2 — dormência + ativação: varredura com matriz inativa → 0 Findings novos; semear destinatário capturado na ETAPA 0 (`MatrixNotificationTargets`) + `setMatrixActive(true)` → Findings novos com `MATRIX_ID` (SQL `GROUP BY`); trilha `ACTIVECHANGEDBY/AT`.
4. Elo 3 — digest por matriz: e-mail REAL entregue à lista da matriz (deliveryId verdadeiro — anti-falso-SENT L1); `NOTIFICATIONS.MATRIX_ID` preenchida; corpo rendido do template MANAGED.
5. Elo 4 — cópias inertes: `copyMatrix` (com destinatários copiados) + `copyRule` → 0 avaliações (SQL).
6. Elo 5 — `SNAPSHOTHASH` confere com sha256 recalculado (script).
7. Higiene: resíduos de teste removidos; credenciais só no scratchpad, apagadas.

### Validação da Etapa 9

**Runtime (é a etapa):** outputs reais dos 5 elos colados no RELATÓRIO FINAL.

---

## ETAPA 10 — Sincronização de registries e arquivamento do par (Complexidade: Trivial)

**Arquivos:** registries de dívida, RESOLVIDA, este par, memória.

- [ ] `/close-dt` DT-CTX-ATIVACAO-UNIDADE-01 (RESOLVIDA §, com guarda+call site+TC+runtime; remover de CONSOLIDADA §5 e PENDENTES §2 — atualizar contagens).
- [ ] DTs novas residuais (se houver) nos dois registries no mesmo ato.
- [ ] Nota de fecho no PLAN (`Status: Executado` + blockquote) e `mv` do par para `done/` (relink).
- [ ] `npm run gen:index && npm run lint:docs` → exit 0. Git (commit/push) — NUNCA (operador).

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade |
|---|---|---|
| 0 | Re-validação + captura DEV (RULESOURCES/packs/findings) | Baixa |
| 1 | Schema: 4 novas, Findings/ContentPacks alteradas, RuleSources removida | Média |
| 2 | matrices.js (snapshot puro) + erros | Baixa |
| 3 | Service: ciclo draft/publish/discard/rollback/active/copy + guards | Alta |
| 4 | Classifier por matrizes (snapshot + liveness) | Alta |
| 5 | Pack como matriz + migração automática | Alta |
| 6 | TC-M1..M17 + reescrita dirigida + M-M1..M-M6 | Alta |
| 7 | Docs de API + coleções + master/ROTEIRO | Baixa |
| 8 | Validação consolidada local | Baixa |
| 9 | Deploy (agente) + cadeia elos 1–5 | Alta |
| 10 | /close-dt + registries + arquivamento | Trivial |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 (7 pode rodar após 6, antes de 8).

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| — | — | — | — | — | — |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | — | — | — |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO — máquina de estados (draft/publish/active) + motor de avaliação por snapshot.

### Resumo de mudanças

- Matriz = unidade de ativação (ADR-0024); classifier avalia snapshot de matrizes ativas+publicadas; flags vivos.
- Pack instala como matriz MAV; pack-sync migra pack pré-existente automaticamente.
- Mortos: `RuleSources`, `copyContentPack`, `setPackEnabled`, `ContentPacks.enabled/origin/trilha`.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Tabela | `MAV_CONTEXT_RULEMATRICES` | matriz do pack: MAV/ativa/v1 | `SELECT NAME, ORIGIN, ACTIVE, STATUS, PUBLISHEDVERSION FROM …` |
| Snapshot | `MATRIXVERSIONS.SNAPSHOTRULES/HASH` | hash = sha256(snapshot) | script de recomputo |
| Coluna | `FINDINGS.MATRIX_ID` | preenchida nos novos; NULL nos antigos | `GROUP BY MATRIX_ID` |
| Guard | publish não ativa | `ACTIVE` inalterado por publish | trilha + TC-M1 |
| Migração | `ensureManagedMatrix` | 1º sync cria; 2º não duplica | TC-M14 + SQL |

### Sintomas esperados se quebrar (predictive)

| Sintoma | Provável elo |
|---|---|
| 0 Findings após deploy com matriz ativa | snapshot vazio (regras sem currentVersionNo excluídas) ou flags vivos lidos errado — conferir `SNAPSHOTRULES` e `MATRIXRULES.ENABLED` |
| Findings duplicados por evento | dedup sem matrix na chave (M-M5 regrediu) |
| Edição de regra valendo sem republicar matriz | classifier lendo conteúdo vivo (M-M2) |
| Pack sem matriz após deploy | pack-sync não rodou (worker/política) — logs do worker; forçar ciclo |
| Upgrade falha em `FINDINGS` | unique novo × histórico — ver R2 do PLAN (fallback: unique lógico via guard) |

### Comandos de smoke profundo

```bash
# estado das matrizes
SELECT NAME, ORIGIN, ACTIVE, STATUS, PUBLISHEDVERSION, PUBLISHEDBY FROM <schema>.MAV_CONTEXT_RULEMATRICES;
# composição + estado do cliente
SELECT MATRIX_ID, RULE_ID, ENABLED, SORTORDER FROM <schema>.MAV_CONTEXT_MATRIXRULES ORDER BY MATRIX_ID, SORTORDER;
# detecção por matriz
SELECT MATRIX_ID, COUNT(*) FROM <schema>.MAV_CONTEXT_FINDINGS GROUP BY MATRIX_ID;
```

### Cobertura runtime conhecida

- **Suíte default:** TC-M1..M17 (`npm test`).
- **Smoke manual obrigatório:** elos 1–5 da ETAPA 9 (migração real, ciclo em runtime, hash).
