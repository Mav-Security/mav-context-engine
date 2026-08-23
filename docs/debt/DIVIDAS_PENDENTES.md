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

## 1. ✅ Acionável agora — 9 DTs

> Estas são de quem chega: nenhuma depende de decisão de terceiro nem de evento futuro. Ordenar da mais crítica para a menos.

| DT | Sev | § | Área | Descrição |
|---|---|---|---|---|
| DT-VALIDATION-RUNTIME-PENDING-06 | 🟠 Média | [§15](DIVIDA_TECNICA_CONSOLIDADA.md#15--correções-pós-revisão-da-m-exa-contagem-exactly-once) | Backend / Motor | Correções F10 (carimbo `recordedAt` no instante da escrita) e F11 (renovação de lease) provadas localmente — 52/52 + mutação `M-EXA-11` — mas **sem observação em HANA**, e o F10 é defeito exclusivo desse caminho. O `.mtar` já está construído. **Bloqueador (atualizado):** instabilidade do ambiente DEV pós-religamento do HANA (pool intermitente/hang); as 6 correções JÁ estão no droplet, conferidas por grep; rodar os elos junto do deploy da ETAPA 9 da M5 |
| DT-CTX-I18N-BACKEND-01 ⚠️ PARCIAL | 🟢 Baixa | [§8](DIVIDA_TECNICA_CONSOLIDADA.md#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) | Transversal / API | **Só o resíduo:** erros de API e texto de regra/matriz/pack já respondem ao `Accept-Language` (bundles, `msg('detail_*')` e resolução na leitura entregues em 2026-08-16). Sobram o **digest/e-mail** (exige decidir de quem é o idioma do destinatário), `Jobs.lastError`, a marca `[TRUNCADO]` do Excel, notas de `RuleVersions` e os `detail` dinâmicos — todos texto que nasce FORA de request |
| DT-VALIDATION-RUNTIME-PENDING-04 ⚠️ PARCIAL | 🟠 Média | [§10](DIVIDA_TECNICA_CONSOLIDADA.md#10--consolidação-do-front-end-do-shell-prompt_ctx_consolidacao_front) | Frontend / Shell | **Só o elo 5:** a cadeia de sessão foi observada em navegador (guard carregado, sessão morta → diálogo, sem caixa dupla, banners, idioma) nos 7 apps. Falta o discriminador do 403 de NEGÓCIO — com usuário só-`Viewer`, a mutação deve dar "Sem permissão" **sem** diálogo de sessão. **Bloqueador:** não existe usuário sem permissão de escrita no tenant de teste |
| DT-CTX-ARCHIVE-TENANT-BUCKET-01 | 🟠 Média | [§12](DIVIDA_TECNICA_CONSOLIDADA.md#12--f6b--arquivamento-contínuo-prompt_ctx_arquivo_retencao) | Arquivo / Object Store | **Modo avançado (bucket do PRÓPRIO cliente) sem observação em runtime:** o `PROVIDER` foi provado ponta a ponta no DEV, mas nenhuma Destination `MAV.connectorType=ARCHIVE` real existe no tenant de teste. **Ato do operador:** criar a destination pela receita da doc §12.4 e rodar `checkArchiveDestination` → `setArchiveMode`. Falha aqui é **fechada** (o arquivo continua no provider e o expurgo segue guardado), nunca silenciosa |
| DT-CTX-RULES-DOTPATH-HELP-01 | 🟠 Média | [§13](DIVIDA_TECNICA_CONSOLIDADA.md#13--m1--motor-dsl-prompt_ctx_motor_dsl) | Frontend / Regras | **A ajuda do formulário de regra ensina `usuario.email` (dot-path)** — o avaliador resolve `field` por lookup PLANO: regra criada pela ajuda é aceita e nunca casa nada. O vocabulário real já é servido por `listRuleAttributes` (30 chaves sem ponto, pt/en — ampliado pelo M2); o texto/formulário é da frente M4 (`PLAN_CTX_MOTOR_UI_AUTORIA`) |
| DT-CTX-DRYRUN-SAMPLE-ORDER-01 | 🟠 Média | [§14](DIVIDA_TECNICA_CONSOLIDADA.md#14--m3--motor-agregação-prompt_ctx_motor_agregacao) | Backend / Motor | `dryRunRule` corta a base com `limit` **sem `ORDER BY`** (`srv/service.js:1031`): acima de `maxEvents` a amostra é fatia arbitrária. Para regra de **agregação** isso subnotifica sempre — o grupo precisa estar inteiro na amostra. Medido no DEV: 667 eventos, `maxEvents:500` → `matched=0`; base toda → `matched=1` |
| DT-CTX-VOCAB-PORTA-UNICA-01 | 🟢 Baixa | [§16](DIVIDA_TECNICA_CONSOLIDADA.md#16--m5--porte-do-corpus-de-audit-log-prompt_ctx_motor_porte_regras) | Backend / Motor | O gate de vocabulário confere pertencimento à **união** das portas (30 chaves = 26 do AUDITLOG + 4 exclusivas do PUSH). Desde que o pack declara `connectorType`, existe alvo mais estreito: regra de pack `AUDITLOG` que enderece `ceType` é **aceita** e nunca casa nada. Exige o catálogo de atributos carregar a **porta** de cada chave (território da M2) |
| DT-CTX-PACK-SNAPSHOT-V1-SHAPE-01 | 🟢 Baixa | [§16](DIVIDA_TECNICA_CONSOLIDADA.md#16--m5--porte-do-corpus-de-audit-log-prompt_ctx_motor_porte_regras) | Backend / Motor | No modo v1, `installContentPack` publica `value` de `IN_LIST` como **array** (monta do catálogo) e o `pack-sync` como **string** (monta da linha). Sem efeito no veredito — medido que `compile` aceita as duas —, mas o `snapshotHash` difere sem mudança de conteúdo. Uniformizar mexe no snapshot congelado desde a F2 (`TC-DSL-12`/`M-DSL-5`): pede decisão de qual lado manda |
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
