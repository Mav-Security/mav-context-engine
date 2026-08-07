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

## §1 — Pós-F0 / decisões operacionais

| # | DT | Status | Resolução |
|---|---|---|---|
| 1 | DT-CTX-OPS-CI-01 — CI não ativado no repositório remoto (DEV-only por decisão) | ✅ Resolvida em **2026-08-07** | **Contexto (basta sozinho):** na F0 o operador decidiu (2026-08-06) seguir DEV-only com portões locais; o workflow de CI ficou autorado mas inativo, com gatilho conferível: entrega da F1 com o primeiro teste proibitivo. **Gatilho disparou** na entrega da F1 (par `PROMPT_CTX_SAAS_MTXS` arquivado em 2026-08-07). **O que mudou:** operador fez `push` do repositório (com o workflow) para `github.com/Mav-Security/mav-context-engine` com GitHub Actions habilitado — a ativação era exatamente isso; nenhum código mudou. **Guarda:** `.github/workflows/ci.yml:17-19` (`on: push / pull_request`) com os 4 portões em sequência (`npm ci` → `npm run lint:docs` → `npm test` → `npx cds compile srv`; `ci.yml:36-46`). **Call site:** o repositório remoto com Actions ativo — provado por execução real: run "CI" no commit `b4f1a8b` (que contém `ci.yml`, `package-lock.json` e a suíte — conferido por `git ls-tree`). **Teste discriminador:** a suíte que o CI roda inclui `test/lib/test-sidecar-lifecycle.js`, cujos casos M1/M2 foram **provados discriminadores por mutação** na ETAPA 3 do PROMPT_CTX_SAAS_MTXS (mutação aplicada → caso FALHA → revertida → verde). **Prova em runtime:** run do workflow "CI" no commit `b4f1a8b` concluído **verde** — observado pelo operador na aba Actions em 2026-08-07 (repo privado; atestado do operador). Re-medição local no fechamento: `npm test` → `6 suíte(s): 6 pass, 0 fail, 0 skip`. |
