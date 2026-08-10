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
| [§6](#6--f6--evidência-prompt_ctx_evidencia) | F6 / Evidência (PROMPT_CTX_EVIDENCIA) | ativa | 1 |
| [§7](#7--ciclo-de-vida-de-tenant-achado-em-operação) | Ciclo de vida de tenant (achado em operação) | ativa | 1 |

## §2 — F1 / SaaS multitenant (PROMPT_CTX_SAAS_MTXS)

### [F1] DT-CTX-PURGE-QUEUE-01 — purge-sweep em `setInterval`; migrar para a fila única de jobs `[⏸️ represada]`

- **Tipo:** Estrutural com gatilho (dependência de entrega futura)
- **Arquivos afetados:** `mtx/sidecar/lib/lifecycle.js` (`startSweepTimer`/`purgeSweep`), `mtx/sidecar/server.js`
- **Contexto:** o expurgo pós-grace roda em `setInterval` in-process no sidecar (boot+90 s, depois 6/6 h; knobs em [docs/runtime/lifecycle.md](../runtime/lifecycle.md)). Idempotente e seguro com `instances: 1`, mas fora da fila única de jobs que o ADR-0016 prescreve — duplicar a lib de claim/lease/fencing agora, antes de a F3 entregá-la, violaria o próprio ADR.
- **Impacto / Risco:** aceitável em DEV e com sidecar de instância única; escalar o sidecar horizontalmente ANTES da migração criaria corrida de sweep (mitigada pela idempotência das transições, mas sem claim atômico).
- **Gatilho (conferível) — REESCRITO em 2026-08-08:** ~~`ls docs/work/done/PROMPT_CTX_FILA*.md`~~ (glob nunca casaria: o par da F3 chama-se `PROMPT_CTX_JOB_ORCHESTRATION`). Novo gatilho **VERIFICÁVEL**: existir mecânica de fila aplicável a operações de **provider** — hoje não existe. Concretamente: `grep -rn "job-queue" mtx/sidecar/` → ≥1 hit, **ou** decisão registrada de criar fila de provider.
- **Reavaliação na entrega da F3 (2026-08-08): o gatilho NÃO dispara.** A fila entregue é **por tenant** — `Jobs` vive no container de cada assinante e o worker a percorre com `cds.tx({tenant})`. O purge-sweep é operação de **provider**: roda no sidecar, lê `Tenants` do container do provider e chama `DeploymentService` para deletar containers — não há tenant onde enfileirar esse job, e criar fila de provider só para ele seria uma segunda mecânica (violaria o ADR-0016 tanto quanto duplicar a lib). A DT permanece represada, com o texto acima corrigido.
- **Origem:** [PROMPT_CTX_SAAS_MTXS](../work/done/PROMPT_CTX_SAAS_MTXS.md) ETAPA 3/8 (2026-08-07) · reavaliada em [PROMPT_CTX_JOB_ORCHESTRATION](../work/done/PROMPT_CTX_JOB_ORCHESTRATION.md) ETAPA 11 (2026-08-08)

## §3 — F2 / Modelo + motor (PROMPT_CTX_MODELO_MOTOR)

### [F2] DT-CTX-TIER-FLOOR-01 — piso de cadência por tier não aplicado (só o piso absoluto) `[⏸️ represada]`

- **Tipo:** Gap funcional com gatilho (dependência de infraestrutura de outra frente)
- **Arquivo afetado:** `srv/service.js` — guarda de cadência no `before CREATE/UPDATE Sources` (bloco `PENDENTE-CONSUMIDOR(F8)` no ponto exato onde o piso do tier entraria)
- **Contexto:** o PLAN §P6 previa `piso efetivo = max(15, MIN_SCAN_MINUTES do tier)`. Entregue: o **piso absoluto do produto (15 min)** + teto (1440) + `overlap ≤ intervalo`, todos com 400 tipado e provados por TC-CTX-3 e mutação M3. O piso **por tier** ficou de fora: `MIN_SCAN_MINUTES` vive em `TenantSettings` no container do PROVIDER, e o `srv` não tem leitor da plataforma — construí-lo agora seria infraestrutura sem consumidor além deste guard (invariante 11 do `AGENTS.md`).
- **Impacto / Risco:** um tenant de tier restrito (ex.: FREE com piso 60 min) pode configurar cadência de 15 min. Risco de custo/quota, não de correção nem de isolamento; o limite inferior absoluto do produto continua protegido.
- **Gatilho (conferível) — REESCRITO em 2026-08-08:** o texto anterior (`grep -rn "platform-conn\|TenantSettings" srv/` → ≥1 hit) era **defeituoso**: casava com `srv/lib/tenant-settings-registry.js`, que existe desde a F1 — ou seja, "disparava" desde antes de nascer. Novo gatilho **VERIFICÁVEL**: `grep -n "listTenantSettings\|MIN_SCAN_MINUTES" srv/lib/platform-reader.js` → ≥1 hit (o leitor passa a expor os **settings por tenant**, não só a lista de tenants).
- **Reavaliação na entrega da F3 (2026-08-08): dispara PARCIALMENTE — mantida represada, com o resíduo reduzido.** A F3 entregou metade da infraestrutura: `srv/lib/platform-reader.js` lê o container do provider a partir do `srv` e já traz `Tenants.plan` (o tier). Falta o outro lado, e ele **não é** linha de código solta:
  1. o piso do tier vem de `TenantSettings` (override por tenant), que o leitor ainda não consulta — hoje ele projeta `tenantId/subdomain/plan`;
  2. o guard vive no caminho de request (`before CREATE/UPDATE Sources`, `srv/service.js:111`), então aplicar o piso exige **leitura cross-container por requisição** — com cache e, sobretudo, uma decisão de **fail-open × fail-closed** quando a plataforma estiver indisponível (recusar a criação de fonte porque o provider oscilou é pior que aplicar só o piso absoluto). Essa decisão é o que a DT está segurando, e ela pertence à frente de tiers/quotas, com o resto do enforcement (nº de fontes, retenção, quotas).
- **Origem:** [PROMPT_CTX_MODELO_MOTOR](../work/done/PROMPT_CTX_MODELO_MOTOR.md) ETAPA 3 (2026-08-07) · reavaliada em [PROMPT_CTX_JOB_ORCHESTRATION](../work/done/PROMPT_CTX_JOB_ORCHESTRATION.md) ETAPA 11 (2026-08-08)

## §6 — F6 / Evidência (PROMPT_CTX_EVIDENCIA)

### [F6] DT-CTX-TRILHA-COMPOSITION-01 — a trilha de download é apagável em cascata

- **Tipo:** Endurecimento estrutural (o furo do caminho existente já está fechado; falta a defesa que sobrevive ao próximo autor)
- **Arquivo afetado:** `db/schema.cds` — `ObjectRegistry.accesses : Composition of many ObjectAccessLog`
- **Contexto:** `ObjectAccessLog` é a **única** resposta para "quem baixou a evidência" — o download não passa pelo CAP (URL assinada), então sem essa linha não há auditoria de acesso. Como `accesses` é **Composition**, o `@cap-js/db-service` faz *deep delete*: qualquer `DELETE` em `ObjectRegistry` (ou em `Extractions`, dois níveis acima) leva a trilha junto. Medido por probe no sqlite real da suíte durante a revisão adversarial (2026-08-09): `{reg:1, acc:1}` → `{reg:0, acc:0}`.
- **Impacto / Risco:** hoje **nenhum caminho de produção deleta** essas entidades (o `DELETE` de retomada do exporter foi removido no reparo, e o janitor só faz `UPDATE` de status) — o furo está fechado *por ausência de chamador*, não por estrutura. O próximo `DELETE` legítimo (expurgo de tenant, limpeza de histórico, F6b) reabre silenciosamente.
- **O que precisa ser feito:** trocar por `Association to many ObjectAccessLog on accesses.registry = $self` (a navegação continua idêntica; some o deep delete) e acrescentar um caso que prove que `DELETE` em `ObjectRegistry` **preserva** a trilha. É mudança de schema — exige onda que possa tocar `db/schema.cds` e um upgrade de frota (aditivo/compatível: só muda a semântica de cascata, não a tabela).
- **Origem:** [PROMPT_CTX_EVIDENCIA](../work/done/PROMPT_CTX_EVIDENCIA.md) — revisão adversarial (lente de isolamento), 2026-08-09

## §7 — Ciclo de vida de tenant (achado em operação)

### [OPS] DT-CTX-PURGE-SETTINGS-01 — o expurgo não limpa os `TenantSettings` do tenant

- **Tipo:** Defeito de produto (dado residual atravessa o ciclo de vida)
- **Arquivos afetados:** `mtx/sidecar/lib/platform.js` — `markPurged` (só faz `UPDATE ... status='PURGED'`); nenhum `DELETE` de settings existe em `platform.js` nem em `lifecycle.js`
- **Contexto:** o expurgo pós-grace apaga o container HDI do assinante e marca a linha de `Tenants` como `PURGED`, mas as linhas de `TenantSettings` daquele tenant **permanecem**. Como `upsertOnSubscribe` reusa a linha do tenant em vez de criar outra, uma reassinatura do mesmo `tenantId` **herda em silêncio** os overrides antigos.
- **Evidência medida (2026-08-09, container do provider):** `MAV_CONTEXT_PLATFORM_TENANTSETTINGS` tem uma linha viva para o tenant `bb8e6a70-…` (`STATUS=PURGED`) com `PARAMNAME=PURGE_GRACE_DAYS`, `PARAMVALUE=0`, `CREATEDBY=tc-ctx-8p` — resíduo de um caso de teste da F1. Se esse tenant for reassinado, ele nasce com **graça zero**: o próximo unsubscribe apaga o container na hora, sem carência.
- **Impacto / Risco:** perda de dado do assinante sem janela de recuperação, a partir de uma configuração que ninguém pediu e que não aparece em nenhuma tela. O raio cresce com o tempo: qualquer override de teste vira armadilha permanente para aquele `tenantId`.
- **O que precisa ser feito:** decidir a semântica — (a) `markPurged` apaga os settings do tenant (o expurgo devolve o tenant ao estado de fábrica), ou (b) `upsertOnSubscribe` ignora settings de um tenant que estava `PURGED`. Preferência: (a), porque mantém a limpeza no ato que já é destrutivo por natureza. Em qualquer caso, teste discriminador com o ciclo completo: subscribe → override → unsubscribe → purge → **re-subscribe** → o override não pode reaparecer.
- **Origem:** verificação adversarial do rename `mav-ctx-*` (2026-08-09) — achado fora do escopo do rename, em `TenantSettings` do container do provider
