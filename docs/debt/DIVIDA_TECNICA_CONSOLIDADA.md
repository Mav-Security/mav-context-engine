# Dívida Técnica — Registro Consolidado

Registro canônico e fonte de verdade de todas as DTs ativas do projeto: descrição completa, arquivos, decisões e histórico de cada uma.

**Status:** ativo — alimentado conforme PROMPTs e tarefas avulsas vão completando.
**View de trabalho priorizada:** [`DIVIDAS_PENDENTES.md`](./DIVIDAS_PENDENTES.md) (índice por criticidade; aponta para as seções daqui).
**Regras completas do ciclo de vida:** [`../process/DT_GUIDE.md`](../process/DT_GUIDE.md) — em especial os formatos de entrada (§6) e o checklist de fechamento (§8).

---

## Propósito

Centralizar as **DTs ativas** (findings em monitoramento + resíduos de PROMPTs executados que não foram resolvidos durante a entrega) num único ponto de leitura.

**Não é uma lista de bugs.** Bug ativo vai para incidente/issue. Aqui ficam: findings de execução, DTs estruturais (refactor não-trivial), DTs dependentes de gatilho, DTs bloqueadas por decisão, DTs de calibração/UX, DTs operacionais e DTs de documentação.

## Política de inclusão e ciclo de vida

Quando um PROMPT é concluído (par movido para [`../work/done/`](../work/README.md)):

1. Extrair a tabela FINDINGS E DÍVIDA TÉCNICA final do PROMPT.
2. Para cada resíduo: confirmar que **não** foi resolvido durante a execução; criar a entrada na seção de origem correspondente **e** a linha em [`DIVIDAS_PENDENTES.md`](./DIVIDAS_PENDENTES.md); se houver gatilho objetivo, documentá-lo de forma conferível.
3. Manter referência cruzada ao PROMPT de origem. Não duplicar entre seções — DT de origem dupla referencia ambas.

Quando uma DT é **resolvida**:

1. **Criar a entrada em [`DIVIDA_TECNICA_RESOLVIDA.md`](../work/done/DIVIDA_TECNICA_RESOLVIDA.md) primeiro** — data, o que mudou, `arquivo:linha` da guarda **e** do call site, teste discriminador. A entrada precisa **bastar sozinha**.
2. **Só então REMOVER** a entrada daqui **e** de `DIVIDAS_PENDENTES.md`. **Não se tacha — remove-se.** Nada de resolvido deve voltar para este documento — e nada de resolvido deve **ficar** neste documento.
3. Se fechou **em parte**: registrar o fechamento lá **e** manter aqui uma entrada **reescrita, reduzida ao resíduo real**, marcada `⚠️ PARCIAL`.
4. Antes de remover, **confirmar por `grep` do ID** que existe contrapartida na RESOLVIDA; depois de remover, o `grep` em `docs/debt/` devolve 0 ocorrências.

**Marcador `[⏸️ represada]`:** DT que só aciona sob gatilho externo continua **aqui, aberta e com o texto intacto** (este é o registro canônico), ganha o marcador na linha e sai da view de trabalho — a condição de disparo conferível fica em [`DIVIDAS_REPRESADAS.md`](./DIVIDAS_REPRESADAS.md).

**IDs:** `DT-<DOMINIO>-<N>` ou `DT-<DOMINIO>-<SLUG>` — imutáveis; ver [`DT_GUIDE.md §3.3`](../process/DT_GUIDE.md).

---

## Índice por origem

| Seção | Origem | Status | DTs ativas |
|---|---|---|---|
| [§1](#1--pós-f0--decisões-operacionais) | Pós-F0 / decisões operacionais | ativa | 1 (aguardando ato do operador) |
| [§2](#2--f1--saas-multitenant-prompt_ctx_saas_mtxs) | F1 / SaaS multitenant (PROMPT_CTX_SAAS_MTXS) | ativa | 1 (represada) |

## §1 — Pós-F0 / decisões operacionais

### [Pós-F0] DT-CTX-OPS-CI-01 — CI não ativado no repositório remoto (DEV-only por decisão)

- **Tipo:** Decisão operacional com gatilho
- **Arquivo afetado:** `.github/workflows/ci.yml` (autoriado e versionado na F0; **não ativo** — sem execução em push/PR)
- **Decisão tomada:** operador (2026-08-06) optou por seguir somente com ambiente DEV e portões locais (`npm test`, `npm run lint:docs`, `npx cds compile srv` — executados a cada etapa pelo agente; baseline na nota de fecho da F0). Ativação do CI adiada.
- **Impacto / Risco:** aceitável enquanto os portões forem apenas de regressão local; **deixa de ser aceitável quando o primeiro teste proibitivo existir** — TC-CTX-4 (isolamento por container, F1) é desenhado para "quebrar o build", e teste proibitivo que só roda quando alguém lembra é fronteira disciplinar, não estrutural (crítica do próprio PLAN master §1.2).
- **Gatilho (conferível):** entrega da F1 — `ls docs/work/done/PROMPT_CTX_SAAS_MTXS.md` existe **E** a suíte contém o caso TC-CTX-4. Nesse ato, o operador ativa o CI (push/PR) antes de a F2 iniciar.
- **⚡ GATILHO DISPARADO em 2026-08-07** (entrega da F1): par arquivado em `done/`; TC-CTX-4 provado em runtime real (par sucesso/recusa por credencial colado no PROMPT §ETAPA 6) e o proibitivo local da grace vive na suíte (`test-sidecar-lifecycle` M1/M2 + `test-provisioning-hooks`). Saiu de REPRESADAS → PENDENTES §2: **ativar o CI é ato do operador antes de a F2 iniciar**.
- **Data:** 2026-08-06 (registro) · 2026-08-07 (gatilho)

## §2 — F1 / SaaS multitenant (PROMPT_CTX_SAAS_MTXS)

### [F1] DT-CTX-PURGE-QUEUE-01 — purge-sweep em `setInterval`; migrar para a fila única de jobs `[⏸️ represada]`

- **Tipo:** Estrutural com gatilho (dependência de entrega futura)
- **Arquivos afetados:** `mtx/sidecar/lib/lifecycle.js` (`startSweepTimer`/`purgeSweep`), `mtx/sidecar/server.js`
- **Contexto:** o expurgo pós-grace roda em `setInterval` in-process no sidecar (boot+90 s, depois 6/6 h; knobs em [docs/runtime/lifecycle.md](../runtime/lifecycle.md)). Idempotente e seguro com `instances: 1`, mas fora da fila única de jobs que o ADR-0016 prescreve — duplicar a lib de claim/lease/fencing agora, antes de a F3 entregá-la, violaria o próprio ADR.
- **Impacto / Risco:** aceitável em DEV e com sidecar de instância única; escalar o sidecar horizontalmente ANTES da migração criaria corrida de sweep (mitigada pela idempotência das transições, mas sem claim atômico).
- **Gatilho (conferível):** **VERIFICÁVEL** — F3 entregue: `ls docs/work/done/PROMPT_CTX_FILA*.md` existe (lib única de claim/lease/fencing disponível). Ao disparar, migrar o sweep para job `kind: PURGE` na fila única.
- **Origem:** [PROMPT_CTX_SAAS_MTXS](../work/done/PROMPT_CTX_SAAS_MTXS.md) ETAPA 3/8 (2026-08-07)
