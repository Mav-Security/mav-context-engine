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

## 1. ✅ Acionável agora — 10 DTs

> Estas são de quem chega: nenhuma depende de decisão de terceiro nem de evento futuro. Ordenar da mais crítica para a menos.

| DT | Sev | § | Área | Descrição |
|---|---|---|---|---|
| DT-CTX-WZ-URLS-ABSOLUTAS-01 | 🔴 Alta | [§17](DIVIDA_TECNICA_CONSOLIDADA.md#17--acesso-pelo-work-zone-prompt_ctx_workzone_serving) | UI / Work Zone | Com o app **renderizado** pelo tile do Work Zone (serving resolvido em 2026-08-28), as chamadas de dados `/user-api/currentUser` e `/odata/v4/main/…` batem na **raiz do launchpad** e dão 404: o artefato usa caminhos raiz-absolutos (6 manifests, `apps/shared/`, 1–2 arquivos por app), que servem o standalone e não o Work Zone. Contrato de URL entre as duas superfícies (ADR-0013) — frente `PLAN_CTX_WORKZONE_URLS_RELATIVAS`: URLs relativas ao **componente** + rotas genéricas no `xs-app.json` central + norma + check executável |
| DT-CTX-SHELL-ROTA-ORFA-01 | 🟠 Média | [§17](DIVIDA_TECNICA_CONSOLIDADA.md#17--acesso-pelo-work-zone-prompt_ctx_workzone_serving) | Shell / approuter | Rota `mav-ctx-shell.cfapps…` (sem prefixo de tenant) viva no runtime por `keep-existing-routes: true`, embora o `mta.yaml` a declare removida de propósito (tenant vazio → OAuth indecifrável). Decidir `cf unmap-route` ou documentar como intencional, e alinhar o descriptor. Gatilho: qualquer trabalho de roteamento/onboarding no shell |
| DT-CTX-409-NOMES-TECNICOS-01 | 🟢 Baixa | [§16](DIVIDA_TECNICA_CONSOLIDADA.md#16--manutenção-de-sistemas-e-fontes-prompt_ctx_sources_manutencao) | Backend / Texto | A recusa por dependentes mostra **nomes internos de entidade, em inglês**, dentro de frase em português: *"Não é possível excluir **Systems**: 1 **Sources** (1 registro(s) no total)…"*. Observado no app deployado em 2026-08-28. A tela exibe verbatim e está certa nisso — quem redige é `srv/lib/referential-integrity.js`, que usa `label: 'Sources'` literal e o nome da entidade pai recebido em `srv/service.js:432`. Mesma família da `DT-CTX-I18N-BACKEND-01` (texto que nasce fora de request) |
| DT-CTX-SHELL-ACCEPT-LANGUAGE-01 | 🟠 Média | [§8](DIVIDA_TECNICA_CONSOLIDADA.md#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) | Frontend / Shell | **Dois dos quatro clientes HTTP do shell nunca mandam `Accept-Language`**: `ctx-rules/webapp/model/backend.js` (0) e `ctx-matrices/webapp/service/Backend.js` (0), contra 3 e 2 ocorrências nos outros dois. O backend responde ao header desde 2026-08-16 — guarda de um lado só. O `ctx-rules` é o caso grave: **não declara modelo OData no manifest**, então 100% do tráfego dele passa por esse cliente e o usuário que escolheu pt lê tudo em inglês. Causa-raiz: o helper de idioma está **copiado** em 2 apps em vez de morar em `apps/shared/` — o próximo app nasce sem header de novo. Conserto fecha com **guard executável**, senão repete |
| DT-CTX-I18N-BACKEND-01 ⚠️ PARCIAL | 🟢 Baixa | [§8](DIVIDA_TECNICA_CONSOLIDADA.md#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) | Transversal / API | **Só o resíduo:** erros de API e texto de regra/matriz/pack já respondem ao `Accept-Language` (bundles, `msg('detail_*')` e resolução na leitura entregues em 2026-08-16). Sobram o **digest/e-mail** (exige decidir de quem é o idioma do destinatário), `Jobs.lastError`, a marca `[TRUNCADO]` do Excel, notas de `RuleVersions` e os `detail` dinâmicos — todos texto que nasce FORA de request |
| DT-VALIDATION-RUNTIME-PENDING-04 ⚠️ PARCIAL | 🟠 Média | [§10](DIVIDA_TECNICA_CONSOLIDADA.md#10--consolidação-do-front-end-do-shell-prompt_ctx_consolidacao_front) | Frontend / Shell | **Só o elo 5:** a cadeia de sessão foi observada em navegador (guard carregado, sessão morta → diálogo, sem caixa dupla, banners, idioma) nos 7 apps. Falta o discriminador do 403 de NEGÓCIO — com usuário só-`Viewer`, a mutação deve dar "Sem permissão" **sem** diálogo de sessão. **Bloqueador:** não existe usuário sem permissão de escrita no tenant de teste |
| DT-CTX-PUSH-SOURCE-UI-01 | 🟠 Média | [§16](DIVIDA_TECNICA_CONSOLIDADA.md#16--manutenção-de-sistemas-e-fontes-prompt_ctx_sources_manutencao) | Frontend / Wizard | O catálogo anuncia `S4HANA`/`S4_EVENTS` como **disponível** e o backend está pronto (`regeneratePushCredential`, guard XOR pull×push), mas **nenhum app chama a action** e o passo 1 do assistente só oferece destinations — que fonte push não tem. Cliente com eventos S/4 habilitados vê o tipo e não consegue criar a fonte por tela nenhuma. **Gatilho:** primeiro cliente com S/4, ou tirar `S4HANA` de `available` até haver tela |
| DT-CTX-ARCHIVE-TENANT-BUCKET-01 | 🟠 Média | [§12](DIVIDA_TECNICA_CONSOLIDADA.md#12--f6b--arquivamento-contínuo-prompt_ctx_arquivo_retencao) | Arquivo / Object Store | **Modo avançado (bucket do PRÓPRIO cliente) sem observação em runtime:** o `PROVIDER` foi provado ponta a ponta no DEV, mas nenhuma Destination `MAV.connectorType=ARCHIVE` real existe no tenant de teste. **Ato do operador:** criar a destination pela receita da doc §12.4 e rodar `checkArchiveDestination` → `setArchiveMode`. Falha aqui é **fechada** (o arquivo continua no provider e o expurgo segue guardado), nunca silenciosa |
| DT-CTX-RULES-DOTPATH-HELP-01 | 🟠 Média | [§13](DIVIDA_TECNICA_CONSOLIDADA.md#13--m1--motor-dsl-prompt_ctx_motor_dsl) | Frontend / Regras | **A ajuda do formulário de regra ensina `usuario.email` (dot-path)** — o avaliador resolve `field` por lookup PLANO: regra criada pela ajuda é aceita e nunca casa nada. O vocabulário real já é servido por `listRuleAttributes` (30 chaves sem ponto, pt/en — ampliado pelo M2); o texto/formulário é da frente M4 (`PLAN_CTX_MOTOR_UI_AUTORIA`) |
| DT-CTX-UI5-TEMPLATE-SHAREABLE-01 | 🟡 Baixa | [§10](DIVIDA_TECNICA_CONSOLIDADA.md#10--consolidação-do-front-end-do-shell-prompt_ctx_consolidacao_front) | Frontend / Shell | `ctx-onboarding` emite `[FUTURE FATAL]` de `templateShareable` no boot: binding de agregação com template sem a marcação que o UI5 passará a exigir. Não quebra hoje; derruba o app numa versão futura. Pré-existente — achado pela varredura de navegador |

---

## 2. ⛔ Aguardando decisão — 1 DT

> **Não comece nenhuma destas sem a decisão.** O fix é conhecido; falta alguém **escolher** (produto, arquitetura, custo) ou **autorizar** (acesso a ambiente). Trabalhar antes = risco de jogar fora.

| DT | Sev | § | Área | O que precisa ser decidido — e por quem |
|---|---|---|---|---|
| DT-CTX-CHECKDEST-RUNTIME-01 | 🟠 Média | [§8](DIVIDA_TECNICA_CONSOLIDADA.md#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) | UI / Wizard | **Três camadas de `checkSourceDestination` sem observação em runtime** (herdada da DT-VALIDATION-RUNTIME-PENDING-02, fechada em 2026-08-14). **Ato do operador:** sessão de usuário no navegador + destination de teste que possa ser adulterada e restaurada de propósito — a camada 3 (chamada de rede real) é a que dá valor à ação e nenhuma suíte a executa |


---

## 3. ⏸️ Represadas — em arquivo próprio

DTs que dependem de um evento do mundo (escala, carga, versão de terceiro, demanda de cliente) vivem em [`DIVIDAS_REPRESADAS.md`](./DIVIDAS_REPRESADAS.md), cada uma com a condição de disparo conferível. **Não são backlog.**
