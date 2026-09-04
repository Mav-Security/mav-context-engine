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

## 1. ✅ Acionável agora — 8 DTs

> Estas são de quem chega: nenhuma depende de decisão de terceiro nem de evento futuro. Ordenar da mais crítica para a menos.

| DT | Sev | § | Área | Descrição |
|---|---|---|---|---|
| DT-CTX-AI-STREAMING-01 | 🟠 Média | [§20](DIVIDA_TECNICA_CONSOLIDADA.md#20--copiloto-conversacional-prompt_ctx_ia_conversa) | IA / UX | Resposta do chat não é transmitida em fluxo; action CAP não fala SSE. Gatilho: feedback de latência da validação, ou média de turno > 6-8 s (a aba Desempenho já mede) |
| DT-CTX-AI-OUTCOME-FAILED-01 | 🟢 Baixa | [§19](DIVIDA_TECNICA_CONSOLIDADA.md#19--copiloto-de-ia-prompt_ctx_ia_copiloto) | IA / contrato | outcome FAILED documentado sem emissor: falha de geração não deixa trace e some da régua |
| DT-GIT-PREREQ-ADMIN_CONSUMO | 🔴 Alta | [§18](DIVIDA_TECNICA_CONSOLIDADA.md#18--administração-do-tenant-prompt_ctx_admin_consumo) | Processo / git | Working tree com as entregas de 2026-09-01/02 sem registro em git; a onda IA-F0+ADMIN executou por cima. Ato do operador: commit/branch/PR |
| DT-CTX-WZ-403-SEM-PAPEL-01 | 🟢 Baixa | [§17](DIVIDA_TECNICA_CONSOLIDADA.md#17--acesso-pelo-work-zone-prompt_ctx_workzone_serving) | Work Zone / autorização | Falta observar na tela o usuário **sem** role collection do produto: esperado **403** (não 401), UI somente-leitura e **sem** diálogo "Sessão expirada". Mecanismo já coberto por `@requires` do serviço, `TC-TOK-c` e `TUS-3`; falta um 2º usuário de teste no DEV |
| DT-CTX-409-NOMES-TECNICOS-01 | 🟢 Baixa | [§16](DIVIDA_TECNICA_CONSOLIDADA.md#16--manutenção-de-sistemas-e-fontes-prompt_ctx_sources_manutencao) | Backend / Texto | A recusa por dependentes mostra **nomes internos de entidade, em inglês**, dentro de frase em português: *"Não é possível excluir **Systems**: 1 **Sources** (1 registro(s) no total)…"*. Observado no app deployado em 2026-08-28. A tela exibe verbatim e está certa nisso — quem redige é `srv/lib/referential-integrity.js`, que usa `label: 'Sources'` literal e o nome da entidade pai recebido em `srv/service.js:432`. Mesma família da `DT-CTX-I18N-BACKEND-01` (texto que nasce fora de request) |
| DT-CTX-I18N-BACKEND-01 ⚠️ PARCIAL | 🟢 Baixa | [§8](DIVIDA_TECNICA_CONSOLIDADA.md#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) | Transversal / API | **Só o resíduo:** erros de API e texto de regra/matriz/pack já respondem ao `Accept-Language` (bundles, `msg('detail_*')` e resolução na leitura entregues em 2026-08-16). Sobram o **digest/e-mail** (exige decidir de quem é o idioma do destinatário), `Jobs.lastError`, a marca `[TRUNCADO]` do Excel, notas de `RuleVersions` e os `detail` dinâmicos — todos texto que nasce FORA de request |
| DT-CTX-PUSH-SOURCE-UI-01 | 🟠 Média | [§16](DIVIDA_TECNICA_CONSOLIDADA.md#16--manutenção-de-sistemas-e-fontes-prompt_ctx_sources_manutencao) | Frontend / Wizard | O catálogo anuncia `S4HANA`/`S4_EVENTS` como **disponível** e o backend está pronto (`regeneratePushCredential`, guard XOR pull×push), mas **nenhum app chama a action** e o passo 1 do assistente só oferece destinations — que fonte push não tem. Cliente com eventos S/4 habilitados vê o tipo e não consegue criar a fonte por tela nenhuma. **Gatilho:** primeiro cliente com S/4, ou tirar `S4HANA` de `available` até haver tela |
| DT-CTX-ARCHIVE-TENANT-BUCKET-01 | 🟠 Média | [§12](DIVIDA_TECNICA_CONSOLIDADA.md#12--f6b--arquivamento-contínuo-prompt_ctx_arquivo_retencao) | Arquivo / Object Store | **Modo avançado (bucket do PRÓPRIO cliente) sem observação em runtime:** o `PROVIDER` foi provado ponta a ponta no DEV, mas nenhuma Destination `MAV.connectorType=ARCHIVE` real existe no tenant de teste. **Ato do operador:** criar a destination pela receita da doc §12.4 e rodar `checkArchiveDestination` → `setArchiveMode`. Falha aqui é **fechada** (o arquivo continua no provider e o expurgo segue guardado), nunca silenciosa |

---

## 2. ⛔ Aguardando decisão — 1 DT

> **Não comece nenhuma destas sem a decisão.** O fix é conhecido; falta alguém **escolher** (produto, arquitetura, custo) ou **autorizar** (acesso a ambiente). Trabalhar antes = risco de jogar fora.

| DT | Sev | § | Área | O que precisa ser decidido — e por quem |
|---|---|---|---|---|
| DT-CTX-CHECKDEST-RUNTIME-01 ⚠️ PARCIAL | 🟠 Média | [§8](DIVIDA_TECNICA_CONSOLIDADA.md#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) | UI / Wizard | **Três camadas de `checkSourceDestination` sem observação em runtime** (herdada da DT-VALIDATION-RUNTIME-PENDING-02, fechada em 2026-08-14). **Ato do operador:** sessão de usuário no navegador + destination de teste que possa ser adulterada e restaurada de propósito — a camada 3 (chamada de rede real) é a que dá valor à ação e nenhuma suíte a executa |


---

## 3. ⏸️ Represadas — em arquivo próprio

DTs que dependem de um evento do mundo (escala, carga, versão de terceiro, demanda de cliente) vivem em [`DIVIDAS_REPRESADAS.md`](./DIVIDAS_REPRESADAS.md), cada uma com a condição de disparo conferível. **Não são backlog.**
