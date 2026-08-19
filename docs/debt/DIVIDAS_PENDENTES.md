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

## 1. ✅ Acionável agora — 6 DTs

> Estas são de quem chega: nenhuma depende de decisão de terceiro nem de evento futuro. Ordenar da mais crítica para a menos.

| DT | Sev | § | Área | Descrição |
|---|---|---|---|---|
| DT-CTX-TENANT-DDL-UPGRADE-01 | 🔴 Alta | [§11](DIVIDA_TECNICA_CONSOLIDADA.md#11--porta-push-event-mesh-prompt_ctx_ingestao_s4_push) | Deploy / Multitenant | **Coluna nova não chega ao container do assinante:** `cf deploy` + `cds-mtx upgrade '*'` reportam sucesso e o `SYS.TABLE_COLUMNS` do tenant continua sem as colunas — o upgrade roda com `skipResources: true` e reaproveita os artefatos HDI já presentes. Vale para QUALQUER entrega futura que acrescente coluna; hoje nada acusa |
| DT-VALIDATION-RUNTIME-PENDING-05 | 🟠 Média | [§11](DIVIDA_TECNICA_CONSOLIDADA.md#11--porta-push-event-mesh-prompt_ctx_ingestao_s4_push) | Ingestão / Porta push | Cadeia da porta push no DEV: o webhook já responde no artefato deployado (handshake `200` com eco da origem), falta CloudEvent → job `INGEST` → `Events` → replay sem duplicar. **Bloqueada pela DT-CTX-TENANT-DDL-UPGRADE-01** |
| DT-CTX-DESTLIST-TOKEN-SPLIT-01 | 🔴 Alta | [§9](DIVIDA_TECNICA_CONSOLIDADA.md#9--listagem-de-destinations-achado-em-revisão-adversarial) | Isolamento / Destinations | **A guarda de tenant não vincula o token que a listagem usa:** `assertTenantToken` valida um token (servido pelo cache de 5 min do SDK) e `lookupAll` adquire **outro**, que cai no PROVIDER em silêncio quando a troca do assinante falha — o cliente recebe HTTP 200 com as destinations da MAV. Reproduzido ponta a ponta contra o SDK real. Fix: a guarda devolve o token provado e a listagem usa **esse** token |
| DT-CTX-I18N-BACKEND-01 ⚠️ PARCIAL | 🟢 Baixa | [§8](DIVIDA_TECNICA_CONSOLIDADA.md#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) | Transversal / API | **Só o resíduo:** erros de API e texto de regra/matriz/pack já respondem ao `Accept-Language` (bundles, `msg('detail_*')` e resolução na leitura entregues em 2026-08-16). Sobram o **digest/e-mail** (exige decidir de quem é o idioma do destinatário), `Jobs.lastError`, a marca `[TRUNCADO]` do Excel, notas de `RuleVersions` e os `detail` dinâmicos — todos texto que nasce FORA de request |
| DT-VALIDATION-RUNTIME-PENDING-04 ⚠️ PARCIAL | 🟠 Média | [§10](DIVIDA_TECNICA_CONSOLIDADA.md#10--consolidação-do-front-end-do-shell-prompt_ctx_consolidacao_front) | Frontend / Shell | **Só o elo 5:** a cadeia de sessão foi observada em navegador (guard carregado, sessão morta → diálogo, sem caixa dupla, banners, idioma) nos 7 apps. Falta o discriminador do 403 de NEGÓCIO — com usuário só-`Viewer`, a mutação deve dar "Sem permissão" **sem** diálogo de sessão. **Bloqueador:** não existe usuário sem permissão de escrita no tenant de teste |
| DT-CTX-UI5-TEMPLATE-SHAREABLE-01 | 🟡 Baixa | [§10](DIVIDA_TECNICA_CONSOLIDADA.md#10--consolidação-do-front-end-do-shell-prompt_ctx_consolidacao_front) | Frontend / Shell | `ctx-onboarding` emite `[FUTURE FATAL]` de `templateShareable` no boot: binding de agregação com template sem a marcação que o UI5 passará a exigir. Não quebra hoje; derruba o app numa versão futura. Pré-existente — achado pela varredura de navegador |

---

## 2. ⛔ Aguardando decisão — 3 DTs

> **Não comece nenhuma destas sem a decisão.** O fix é conhecido; falta alguém **escolher** (produto, arquitetura, custo) ou **autorizar** (acesso a ambiente). Trabalhar antes = risco de jogar fora.

| DT | Sev | § | Área | O que precisa ser decidido — e por quem |
|---|---|---|---|---|
| DT-CTX-EM-CONTRACT-01 | 🟠 Média | [§11](DIVIDA_TECNICA_CONSOLIDADA.md#11--porta-push-event-mesh-prompt_ctx_ingestao_s4_push) | Ingestão / Porta push | Contrato de transporte do Event Mesh (handshake, header da credencial, modo de lote) implementado pela especificação pública e **não medido** contra instância real — os 3 pontos estão marcados `MEDIR:` em `srv/connectors/push.js`. **Gatilho:** operador provisiona a instância de Event Mesh no assinante |
| DT-CTX-CHECKDEST-RUNTIME-01 | 🟠 Média | [§8](DIVIDA_TECNICA_CONSOLIDADA.md#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) | UI / Wizard | **Três camadas de `checkSourceDestination` sem observação em runtime** (herdada da DT-VALIDATION-RUNTIME-PENDING-02, fechada em 2026-08-14). **Ato do operador:** sessão de usuário no navegador + destination de teste que possa ser adulterada e restaurada de propósito — a camada 3 (chamada de rede real) é a que dá valor à ação e nenhuma suíte a executa |
| DT-CTX-TIER-FLOOR-01 | 🟠 Média | [§3](DIVIDA_TECNICA_CONSOLIDADA.md#3--f2--modelo--motor-prompt_ctx_modelo_motor) | Motor / Tiers | **Piso de cadência por tier não aplicado** (só o piso absoluto de 15 min). Saiu de REPRESADAS em 2026-08-14: o gatilho disparou — `listTenantSettings` existe e é consumido pelo worker. **Falta uma DECISÃO, não código:** o guard vive no caminho de REQUEST, então o piso por tier exige leitura cross-container por requisição (com cache) e a escolha **fail-open × fail-closed** quando a plataforma oscilar. **Quem decide:** produto + arquitetura, junto com o enforcement de tier (nº de fontes, quotas) |


---

## 3. ⏸️ Represadas — em arquivo próprio

DTs que dependem de um evento do mundo (escala, carga, versão de terceiro, demanda de cliente) vivem em [`DIVIDAS_REPRESADAS.md`](./DIVIDAS_REPRESADAS.md), cada uma com a condição de disparo conferível. **Não são backlog.**
