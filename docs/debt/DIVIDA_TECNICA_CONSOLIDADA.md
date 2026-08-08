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
| [§2](#2--f1--saas-multitenant-prompt_ctx_saas_mtxs) | F1 / SaaS multitenant (PROMPT_CTX_SAAS_MTXS) | ativa | 1 (represada) |
| [§3](#3--f2--modelo--motor-prompt_ctx_modelo_motor) | F2 / Modelo + motor (PROMPT_CTX_MODELO_MOTOR) | ativa | 1 (represada) |

## §2 — F1 / SaaS multitenant (PROMPT_CTX_SAAS_MTXS)

### [F1] DT-CTX-PURGE-QUEUE-01 — purge-sweep em `setInterval`; migrar para a fila única de jobs `[⏸️ represada]`

- **Tipo:** Estrutural com gatilho (dependência de entrega futura)
- **Arquivos afetados:** `mtx/sidecar/lib/lifecycle.js` (`startSweepTimer`/`purgeSweep`), `mtx/sidecar/server.js`
- **Contexto:** o expurgo pós-grace roda em `setInterval` in-process no sidecar (boot+90 s, depois 6/6 h; knobs em [docs/runtime/lifecycle.md](../runtime/lifecycle.md)). Idempotente e seguro com `instances: 1`, mas fora da fila única de jobs que o ADR-0016 prescreve — duplicar a lib de claim/lease/fencing agora, antes de a F3 entregá-la, violaria o próprio ADR.
- **Impacto / Risco:** aceitável em DEV e com sidecar de instância única; escalar o sidecar horizontalmente ANTES da migração criaria corrida de sweep (mitigada pela idempotência das transições, mas sem claim atômico).
- **Gatilho (conferível):** **VERIFICÁVEL** — F3 entregue: `ls docs/work/done/PROMPT_CTX_FILA*.md` existe (lib única de claim/lease/fencing disponível). Ao disparar, migrar o sweep para job `kind: PURGE` na fila única.
- **Origem:** [PROMPT_CTX_SAAS_MTXS](../work/done/PROMPT_CTX_SAAS_MTXS.md) ETAPA 3/8 (2026-08-07)

## §3 — F2 / Modelo + motor (PROMPT_CTX_MODELO_MOTOR)

### [F2] DT-CTX-TIER-FLOOR-01 — piso de cadência por tier não aplicado (só o piso absoluto) `[⏸️ represada]`

- **Tipo:** Gap funcional com gatilho (dependência de infraestrutura de outra frente)
- **Arquivo afetado:** `srv/service.js` — guarda de cadência no `before CREATE/UPDATE Sources` (bloco `PENDENTE-CONSUMIDOR(F8)` no ponto exato onde o piso do tier entraria)
- **Contexto:** o PLAN §P6 previa `piso efetivo = max(15, MIN_SCAN_MINUTES do tier)`. Entregue: o **piso absoluto do produto (15 min)** + teto (1440) + `overlap ≤ intervalo`, todos com 400 tipado e provados por TC-CTX-3 e mutação M3. O piso **por tier** ficou de fora: `MIN_SCAN_MINUTES` vive em `TenantSettings` no container do PROVIDER, e o `srv` não tem leitor da plataforma — construí-lo agora seria infraestrutura sem consumidor além deste guard (invariante 11 do `AGENTS.md`).
- **Impacto / Risco:** um tenant de tier restrito (ex.: FREE com piso 60 min) pode configurar cadência de 15 min. Risco de custo/quota, não de correção nem de isolamento; o limite inferior absoluto do produto continua protegido.
- **Gatilho (conferível):** **VERIFICÁVEL** — existir leitor do container do provider no `srv` (`grep -rn "platform-conn\|TenantSettings" srv/` → ≥1 hit fora de comentário), o que a frente de tiers/quotas traz. Ao disparar: descomentar o bloco `PENDENTE-CONSUMIDOR(F8)`, aplicar `max(15, tierFloor)` e estender TC-CTX-3 com um caso por tier.
- **Origem:** [PROMPT_CTX_MODELO_MOTOR](../work/done/PROMPT_CTX_MODELO_MOTOR.md) ETAPA 3 (2026-08-07)
