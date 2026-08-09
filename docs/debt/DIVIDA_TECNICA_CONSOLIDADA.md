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
| [§5](#5--onda-de-correção-de-arquitetura-prompt_ctx_correcao_arquitetura) | Onda de correção de arquitetura (PROMPT_CTX_CORRECAO_ARQUITETURA) | ativa | 1 (aguardando decisão) |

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

## §5 — Onda de correção de arquitetura (PROMPT_CTX_CORRECAO_ARQUITETURA)

### [F-correção] DT-CTX-ATIVACAO-UNIDADE-01 — qual é a **unidade de ativação** do produto: a regra ou o conjunto?

> Reescrita em 2026-08-08 (era `DT-CTX-COPYRULE-ACTIVE-01`, que descrevia só o sintoma). O operador leu o sintoma e apontou a causa: *"as regras existem como definição de monitoramento; o que são ativas são as matrizes (que possuem conjuntos de regra, endereço de notificadores etc). Ou a DT está errada ou a arquitetura do módulo está errada."*

- **Tipo:** Decisão de arquitetura pendente (o sintoma é de produto; a causa é de modelo)
- **Arquivos que materializam o modelo atual:** `db/schema.cds` — `Rules` (`enabled`, `currentVersionNo`, `notify`, `cooldownMinutes`), `RuleSources` (N:N regra↔fonte, vazio = todas), `ContentPacks` (`enabled`/`origin`, desde esta onda), `NotificationTargets` (lista **plana por tenant**); `srv/lib/classifier.js` — `loadPublishedRules`, onde a elegibilidade é decidida
- **Como o produto funciona HOJE (medido, não suposto):** a unidade de ativação é a **regra**. Ela é avaliada se `enabled ∧ currentVersionNo ∧ (sem pack ∨ pack.enabled)`; vale para as fontes de `RuleSources` (ou todas, se vazio); e a notificação vai para a **lista global de destinatários do tenant**, não para destinatários do conjunto. Uma regra criada ou copiada avulsa (`pack_packId` nulo) **passa a detectar sozinha**, sem pertencer a conjunto nenhum.
- **De onde vem a divergência:** o [ADR-0015](../architecture/adr/archived/ADR-0015-modelo-de-dados-limpo.md) (vigente à época; arquivado em 2026-08-08 pelo [ADR-0024](../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md)) removeu deliberadamente a camada de matrizes do modelo da referência — decisão 3 ("a regra referencia fontes diretamente"), com invariante de checklist `grep -rniE "orgunit|matrix"` em `db/`+`srv/` → 0. E o próprio ADR previu este momento, no custo aceito: *"Sem camada de matrizes, 'conjuntos de regras' avançados (combinações nomeadas, publicação em bloco) ficam limitados ao que packs + versões oferecem — **reavaliação exigiria ADR novo**"*. Ou seja: nem a DT nem a arquitetura estão "erradas" — há uma decisão registrada, e ela chegou ao limite que ela mesma anunciou.
- **O que esta onda mudou (e por que a inconsistência ficou visível agora):** `ContentPacks.enabled` reintroduziu **meia** camada de conjunto — o pack passou a ser um conjunto nomeado que liga/desliga em bloco, mas **só para conteúdo da MAV**. Conteúdo do cliente ou vive numa cópia de pack (que ganhou o ciclo completo) ou fica solto e sempre ativo. É essa metade que o operador percebeu.
- **O que precisa ser decidido — e por quem (operador):**
  1. **Conjunto como unidade de ativação (converge com a referência e com o modelo mental do operador):** toda regra pertence a um conjunto; o conjunto é o que se ativa, versiona e publica, e é ele que carrega destinatários de notificação e vínculo com fontes. Exige ADR novo (revisando as decisões 3 e 5 do ADR-0015), migração das regras existentes para um conjunto default, e muda a linguagem da UI — **decidir ANTES da F7**, porque a tela é desenhada em cima disso.
  2. **Regra como unidade de ativação (mantém o ADR-0015):** assume-se que neste produto a regra é a unidade, e a consistência se faz do outro lado — cópia avulsa nasce inativa, e a UI nunca usa a palavra "matriz". Barato (≈1 linha + caso de teste), mas mantém "conjuntos nomeados" limitados a packs.
- **Enquanto não se decide:** nada está quebrado nem inseguro — o comportamento é o descrito acima e está coberto por teste. O risco é de **produto** (a UI da F7 nascer com um modelo que o operador não reconhece) e de **auditoria** (dois caminhos com trilhas diferentes para o mesmo efeito).
- **Origem:** [PROMPT_CTX_CORRECAO_ARQUITETURA](../work/done/PROMPT_CTX_CORRECAO_ARQUITETURA.md) ETAPA 6, finding F12 (2026-08-08) — a revisão adversarial da Frente B achou o sintoma com probe empírico (`copyRule → enabled=true, currentVersionNo=1, origin=USER`); o operador reformulou como questão de arquitetura na mesma data
