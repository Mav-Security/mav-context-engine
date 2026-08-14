# Dívidas Pendentes — view de trabalho por criticidade

Índice priorizado das DTs em que dá para trabalhar, mais crítica no topo; o detalhe completo de cada uma vive na CONSOLIDADA.

**Fonte de verdade:** este arquivo é só um **índice** — a descrição completa de cada DT (arquivos, contexto, decisões) vive em [`DIVIDA_TECNICA_CONSOLIDADA.md`](./DIVIDA_TECNICA_CONSOLIDADA.md); a coluna `§` aponta para a seção de lá. Formatos, estados e transições: [`../process/DT_GUIDE.md`](../process/DT_GUIDE.md).

**Como manter este arquivo:**

1. **DT criada** → adicionar linha aqui (na prioridade correta) **E** entrada na CONSOLIDADA.
2. **DT concluída** → criar a entrada na [`DIVIDA_TECNICA_RESOLVIDA.md`](../work/done/DIVIDA_TECNICA_RESOLVIDA.md) **primeiro** e **REMOVER** a linha daqui **e** da CONSOLIDADA. **Não se tacha — remove-se.**
3. **DT concluída em parte** → permanece nos dois arquivos, **reescrita e reduzida ao resíduo real** (`⚠️ PARCIAL`).
4. **DT bloqueada por decisão** → move para a seção 2, com **o que precisa ser decidido e por quem**.
5. **DT bloqueada por evento externo** → sai daqui, entra em [`DIVIDAS_REPRESADAS.md`](./DIVIDAS_REPRESADAS.md) com gatilho conferível, e ganha `[⏸️ represada]` na CONSOLIDADA. Quando o gatilho disparar, faz o caminho de volta.

Severidades: `🔴 Alta` · `🟠 Média` · `🟢 Baixa` · `⚪ n/d`. Áreas entre colchetes indicam o módulo/subsistema.

---

## 1. ✅ Acionável agora — 7 DTs

> Estas são de quem chega: nenhuma depende de decisão de terceiro nem de evento futuro. Ordenar da mais crítica para a menos.

| DT | Sev | § | Área | Descrição |
|---|---|---|---|---|
| DT-CTX-DESTLIST-TOKEN-SPLIT-01 | 🔴 Alta | [§9](DIVIDA_TECNICA_CONSOLIDADA.md#9--listagem-de-destinations-achado-em-revisão-adversarial) | Isolamento / Destinations | **A guarda de tenant não vincula o token que a listagem usa:** `assertTenantToken` valida um token (servido pelo cache de 5 min do SDK) e `lookupAll` adquire **outro**, que cai no PROVIDER em silêncio quando a troca do assinante falha — o cliente recebe HTTP 200 com as destinations da MAV. Reproduzido ponta a ponta contra o SDK real. Fix: a guarda devolve o token provado e a listagem usa **esse** token |
| DT-CTX-SOURCE-UNIQUE-INERTE-01 ⚠️ PARCIAL | 🟠 Média | [§8](DIVIDA_TECNICA_CONSOLIDADA.md#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) | Modelo / Ingestão | **Guarda de unicidade de `Sources.destinationName` implementada (anotação inerte removida; `srv/service.js:353-380` + call site `:394`) mas NÃO provada:** faltam teste discriminador, trava anti-`@assert.unique`-de-elemento e o fecho pelo rito (item C4 de [PLAN_CTX_GUARDS_COBERTURA](../work/PLAN_CTX_GUARDS_COBERTURA.md)) |
| DT-CTX-UPSERT-PACK-GUARD-01 | 🟠 Média | [§8](DIVIDA_TECNICA_CONSOLIDADA.md#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) | Motor / Packs | **Imutabilidade do conteúdo gerenciado vale só no PATCH:** `UpsertSimpleRule` reescreve `CONTENT_FIELDS` de regra `origin=PACK` sem passar pelo guard. Extrair a checagem para função única chamada pelos dois caminhos |
| DT-CTX-GUARD-BATCH-01 | 🟠 Média | [§8](DIVIDA_TECNICA_CONSOLIDADA.md#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) | Service | **Guard de `Sources` recusa INSERT em lote:** lê `req.data.destinationName` quando o CAP entrega array. Fechado hoje por ausência de chamador; varrer os demais guards atrás do mesmo padrão |
| DT-CTX-I18N-BACKEND-01 | 🟠 Média | [§8](DIVIDA_TECNICA_CONSOLIDADA.md#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) | Transversal / API | **Texto do backend continua monolíngue:** 36 mensagens de `errors.js` + 16 `{detail}` de call site + 14 campos do content pack + notas do `pack-sync` chegam em português na tela de quem escolheu inglês. Os `_i18n/messages*.properties` que o contrato de erro §5 descreve **não existem**. Catálogo de tipos já resolvido; o helper (`srv/lib/i18n-content.js`) está pronto. Frente dos packs exige decisão de produto (o texto é **gravado** no tenant, não servido) |
| DT-CTX-SETTINGS-CREATE-TRAIL-01 | 🟢 Baixa | [§8](DIVIDA_TECNICA_CONSOLIDADA.md#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) | Notificação | **CREATE de `NotificationSettings` sem trilha:** desligar a notificação do tenant na primeira vez fica sem autor nem data. Aplicar ao CREATE o mesmo handler do UPDATE |
| DT-CTX-PURGE-SETTINGS-01 | 🔴 Alta | [§7](DIVIDA_TECNICA_CONSOLIDADA.md#7--ciclo-de-vida-de-tenant-achado-em-operação) | Ciclo de vida | **Expurgo não limpa `TenantSettings`:** reassinar um `tenantId` já purgado faz herdar overrides antigos em silêncio. Medido no DEV: `PURGE_GRACE_DAYS=0` sobrevivendo para um tenant `PURGED` — reassinatura nasceria sem carência de unsubscribe |

---

## 2. ⛔ Aguardando decisão — 2 DTs

> **Não comece nenhuma destas sem a decisão.** O fix é conhecido; falta alguém **escolher** (produto, arquitetura, custo) ou **autorizar** (acesso a ambiente). Trabalhar antes = risco de jogar fora.

| DT | Sev | § | Área | O que precisa ser decidido — e por quem |
|---|---|---|---|---|
| DT-CTX-CHECKDEST-RUNTIME-01 | 🟠 Média | [§8](DIVIDA_TECNICA_CONSOLIDADA.md#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) | UI / Wizard | **Três camadas de `checkSourceDestination` sem observação em runtime** (herdada da DT-VALIDATION-RUNTIME-PENDING-02, fechada em 2026-08-14). **Ato do operador:** sessão de usuário no navegador + destination de teste que possa ser adulterada e restaurada de propósito — a camada 3 (chamada de rede real) é a que dá valor à ação e nenhuma suíte a executa |
| DT-CTX-TIER-FLOOR-01 | 🟠 Média | [§3](DIVIDA_TECNICA_CONSOLIDADA.md#3--f2--modelo--motor-prompt_ctx_modelo_motor) | Motor / Tiers | **Piso de cadência por tier não aplicado** (só o piso absoluto de 15 min). Saiu de REPRESADAS em 2026-08-14: o gatilho disparou — `listTenantSettings` existe e é consumido pelo worker. **Falta uma DECISÃO, não código:** o guard vive no caminho de REQUEST, então o piso por tier exige leitura cross-container por requisição (com cache) e a escolha **fail-open × fail-closed** quando a plataforma oscilar. **Quem decide:** produto + arquitetura, junto com o enforcement de tier (nº de fontes, quotas) |


---

## 3. ⏸️ Represadas — em arquivo próprio

DTs que dependem de um evento do mundo (escala, carga, versão de terceiro, demanda de cliente) vivem em [`DIVIDAS_REPRESADAS.md`](./DIVIDAS_REPRESADAS.md), cada uma com a condição de disparo conferível. **Não são backlog.**
