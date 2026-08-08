# Dívida Técnica — Registro de Resolvidas

Histórico append-only de DTs resolvidas ou descartadas, cada entrada com a prova do fechamento — mantido para rastreabilidade, nunca apagado.

**Status:** ativo — alimentado conforme DTs vão sendo fechadas. **Não apagar entradas.**
**DTs ativas** vivem em [`../../debt/DIVIDA_TECNICA_CONSOLIDADA.md`](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md) (registro canônico) e [`../../debt/DIVIDAS_PENDENTES.md`](../../debt/DIVIDAS_PENDENTES.md) (view priorizada).
**Regras do ciclo de vida:** [`../../process/DT_GUIDE.md`](../../process/DT_GUIDE.md) — formato da entrada de fechamento na §6.4, checklist na §8.

---

## Como registrar um fechamento

1. A entrada é criada **aqui primeiro**, antes de remover a DT dos registries ativos — e precisa **bastar sozinha**: quem a lê não deve precisar dos registros que foram removidos.
2. Conteúdo mínimo de cada entrada: **data**, **o que mudou**, **`arquivo:linha` da guarda E do call site**, **teste discriminador** (e que ele foi provado discriminador) e **a prova em runtime** (comando + output observado). Fechamento por decisão ou descarte registra a decisão, quem a tomou e a data.
3. Agrupar por origem (PLAN/PROMPT ou contexto) em seções `## §N — <Origem>`, adicionadas ao índice abaixo.
4. **DT resolvida é removida** de `docs/debt/` — este arquivo é o único lugar onde ela continua existindo. Nada daqui volta para os registries ativos.

Formato de linha (exemplo fictício em [`DT_GUIDE.md §6.4`](../../process/DT_GUIDE.md)):

```markdown
| # | DT | Status | Resolução |
|---|---|---|---|
```

---

## Índice

| Seção | Origem | DTs |
|---|---|---|
| [§1](#1--pós-f0--decisões-operacionais) | Pós-F0 / decisões operacionais | 1 |
| [§2](#2--f5--classificação--notificação-prompt_ctx_classify_notify) | F5 / Classificação + notificação (PROMPT_CTX_CLASSIFY_NOTIFY) | 1 |

## §1 — Pós-F0 / decisões operacionais

| # | DT | Status | Resolução |
|---|---|---|---|
| 1 | DT-CTX-OPS-CI-01 — CI não ativado no repositório remoto (DEV-only por decisão) | ✅ Resolvida em **2026-08-07** | **Contexto (basta sozinho):** na F0 o operador decidiu (2026-08-06) seguir DEV-only com portões locais; o workflow de CI ficou autorado mas inativo, com gatilho conferível: entrega da F1 com o primeiro teste proibitivo. **Gatilho disparou** na entrega da F1 (par `PROMPT_CTX_SAAS_MTXS` arquivado em 2026-08-07). **O que mudou:** operador fez `push` do repositório (com o workflow) para `github.com/Mav-Security/mav-context-engine` com GitHub Actions habilitado — a ativação era exatamente isso; nenhum código mudou. **Guarda:** `.github/workflows/ci.yml:17-19` (`on: push / pull_request`) com os 4 portões em sequência (`npm ci` → `npm run lint:docs` → `npm test` → `npx cds compile srv`; `ci.yml:36-46`). **Call site:** o repositório remoto com Actions ativo — provado por execução real: run "CI" no commit `b4f1a8b` (que contém `ci.yml`, `package-lock.json` e a suíte — conferido por `git ls-tree`). **Teste discriminador:** a suíte que o CI roda inclui `test/lib/test-sidecar-lifecycle.js`, cujos casos M1/M2 foram **provados discriminadores por mutação** na ETAPA 3 do PROMPT_CTX_SAAS_MTXS (mutação aplicada → caso FALHA → revertida → verde). **Prova em runtime:** run do workflow "CI" no commit `b4f1a8b` concluído **verde** — observado pelo operador na aba Actions em 2026-08-07 (repo privado; atestado do operador). Re-medição local no fechamento: `npm test` → `6 suíte(s): 6 pass, 0 fail, 0 skip`. |

## §2 — F5 / Classificação + notificação (PROMPT_CTX_CLASSIFY_NOTIFY)

| # | DT | Status | Resolução |
|---|---|---|---|
| 1 | DT-CTX-PACK-UPGRADE-01 — correção de content pack não alcançava o tenant que já havia instalado | ✅ Resolvida em **2026-08-08** | **Contexto (basta sozinho):** medindo o Audit Log real na F4, descobriu-se que a regra 6 do pack `btp-audit-baseline` casava um `eventType` que **nenhuma fonte emite** (`servicekey`; o BTP registra service keys como *service bindings* — 20 ocorrências reais no tenant DEV). O JSON do catálogo foi corrigido, mas a instalação era idempotente por `packId` e **não reprocessava conteúdo**: o tenant seguia com uma regra de baseline protegida e **inerte** (`matched=0/456`). O [ADR-0022](../../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) (Aceito em 2026-08-08) fixou o modelo — catálogo built-in permanente, conteúdo managed imutável no tenant, customização por cópia, sync automático — e a F5 o implementou como pré-etapa. **O que mudou:** (a) `syncPlan()` puro decide o diff **por dimensão**; (b) política `pack-sync` no worker aplica, publicando uma `RuleVersion` a cada mudança e **preservando** o estado operacional do cliente (`enabled`/`notify`/`cooldownMinutes`); (c) guard recusa alteração de conteúdo em regra `origin: PACK` (403 `rule_pack_content_immutable`); (d) actions `copyContentPack`/`copyRule` entregam a via de customização, com proveniência na nota da v1 da cópia; (e) trilha local em `ContentPacks` (`lastSyncAt`/`lastSyncOutcome`); (f) baseline bumpado para `1.0.1`. **Guarda:** `srv/lib/content-packs.js` — `CONTENT_FIELDS`/`contentOf`/`syncPlan` (fonte única da dimensão conteúdo) — e `srv/service.js`, guard `before ['UPDATE','DELETE'] Rules` resolvendo alvos por `targetsOf(req, …)`. **Call site:** `srv/connectors/index.js` → `policies.register('pack-sync', …)` → `srv/lib/pack-sync.js` `syncInstalledPacks()`, executado por `loop.policyTick()` do worker a cada `WORKER_POLICY_INTERVAL_MS`. **Testes discriminadores (provados por mutação, revert conferido por hash):** M4 — fazer `contentOf` carregar `enabled` → `TC-F5-4b` FALHA ("contentOf deixou passar campo que é do cliente"); M5 — esvaziar a lista de campos tocados no guard → `TC-F5-5` FALHA ("Missing expected rejection"). Cobertura: `test/lib/test-pack-sync.js` (10 casos) e `test/integration/test-notify-pipeline.js` (TC-F5-5/5b/5c/6). **Prova em runtime (us10-001, tenant `90ea880a-…9715`, 2026-08-08):** log do sync — `[pack-sync] regra 'Service key / binding emitido' criada (pack btp-audit-baseline v1.0.0 → v1.0.1)` e `[pack-sync] regra 'Service key emitida' desativada (saiu do catálogo)`; SQL pós-sync — `ContentPacks`: `version='1.0.1'`, `lastSyncAt='2026-08-08T21:15:17.801Z'`, `lastSyncOutcome='v1.0.1: 0 atualizada(s), 1 criada(s), 1 desativada(s)'`; `RuleVersions` com `publishedBy='pack-sync'` e nota `pack btp-audit-baseline v1.0.0 → v1.0.1 (regra nova)`; a regra ativa passou a casar `service-binding`. O defeito que originou a DT deixou de existir no tenant, **sem apagar nada** (a regra antiga ficou desativada e os achados históricos seguem referenciáveis). **Resíduo registrado à parte (não reabre esta DT):** o casamento do sync é por `name`, então renomear uma regra vira "removida + nova" e o estado operacional daquela regra volta ao default — `DT-CTX-PACK-RULEKEY-01`. |
