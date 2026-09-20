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
| [§8](#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) | F7 / UI e Work Zone (PROMPT_CTX_UI_WORKZONE) | ativa | 2 |
| [§10](#10--consolidação-do-front-end-do-shell-prompt_ctx_consolidacao_front) | Consolidação do front-end do shell (PROMPT_CTX_CONSOLIDACAO_FRONT) | ativa | 0 |
| [§11](#11--porta-push-event-mesh-prompt_ctx_ingestao_s4_push) | Porta push Event Mesh (PROMPT_CTX_INGESTAO_S4_PUSH) | ativa | 1 |
| [§12](#12--f6b--arquivamento-contínuo-prompt_ctx_arquivo_retencao) | F6b / Arquivamento contínuo (PROMPT_CTX_ARQUIVO_RETENCAO) | ativa | 1 |
| [§13](#13--m1--motor-dsl-prompt_ctx_motor_dsl) | M1 / Motor DSL (PROMPT_CTX_MOTOR_DSL) | ativa | 0 |
| [§14](#14--m3--motor-agregação-prompt_ctx_motor_agregacao) | M3 / Motor Agregação (PROMPT_CTX_MOTOR_AGREGACAO) | ativa | 0 |
| [§15](#15--correções-pós-revisão-da-m-exa-contagem-exactly-once) | Correções pós-revisão da M-EXA (contagem exactly-once) | ativa | 0 |
| [§16](#16--manutenção-de-sistemas-e-fontes-prompt_ctx_sources_manutencao) | Manutenção de sistemas e fontes (PROMPT_CTX_SOURCES_MANUTENCAO) | ativa | 2 |
| [§17](#17--acesso-pelo-work-zone-prompt_ctx_workzone_serving) | Acesso pelo Work Zone (PROMPT_CTX_WORKZONE_SERVING) | ativa | 1 |
| [§18](#18--administração-do-tenant-prompt_ctx_admin_consumo) | Administração do tenant (PROMPT_CTX_ADMIN_CONSUMO) | ativa | 1 |
| [§19](#19--copiloto-de-ia-prompt_ctx_ia_copiloto) | Copiloto de IA (PROMPT_CTX_IA_COPILOTO) | ativa | 1 |
| [§20](#20--copiloto-conversacional-prompt_ctx_ia_conversa) | Copiloto conversacional (PROMPT_CTX_IA_CONVERSA) | ativa | 1 |
| [§21](#21--navegação-dos-apps-fiori-elements-conserto-em-operação) | Navegação dos apps Fiori Elements (conserto em operação) | ativa | 2 |
| [§22](#22--refino-do-copiloto-prompt_ctx_copilot_refino) | Refino do copiloto (PROMPT_CTX_COPILOT_REFINO) | ativa | 8 |
| [§23](#23--revisão-de-arquitetura-do-copiloto-prompt_ctx_copilot_escopo_e_navegacao) | Revisão de arquitetura do copiloto (PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO) | ativa | 9 (1 represada) |
| [§24](#24--afinidade-de-conector-por-regra-prompt_ctx_afinidade_conector_por_regra) | Afinidade de conector por regra (PROMPT_CTX_AFINIDADE_CONECTOR_POR_REGRA) | ativa | 4 |
| [§25](#25--m6-packs-de-audit-log-por-área-prompt_ctx_packs_auditlog_por_area) | M6: packs de Audit Log por área (PROMPT_CTX_PACKS_AUDITLOG_POR_AREA) | ativa | 9 |
| [§26](#26--revisão-de-módulos-de-maior-risco-plan_revisao_modulos_de_maior_risco) | Revisão de módulos de maior risco (PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO) | ativa | 15 |

| [§27](#27--compatibilidade-do-catálogo-sentinel) | Compatibilidade do catálogo SENTINEL | ativa | 1 |
| [§28](#28--integração-das-entregas-do-motor-agnóstico) | Integração das entregas do motor agnóstico | ativa | 1 |
| [§29](#29--apuração-transversal-de-consumo-prompt_ctx_medicao_transversal) | Apuração transversal de consumo (PROMPT_CTX_MEDICAO_TRANSVERSAL) | ativa | 3 |

**Total: 70 DTs ativas** nas seções acima. Este número é **conferível**, e as três contagens têm de fechar entre si:

```bash
grep -c "^### " docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md          # 70 — o corpo
awk '/^## 1\./{f=1;next} /^## 2\./{f=0} f&&/^\| DT-/{n++} END{print n}' docs/debt/DIVIDAS_PENDENTES.md   # 66 — acionáveis
awk '/^## 2\./{f=1;next} /^## 3\./{f=0} f&&/^\| DT-/{n++} END{print n}' docs/debt/DIVIDAS_PENDENTES.md   #  1 — aguardando decisão
grep -c "^| DT-" docs/debt/DIVIDAS_REPRESADAS.md                 #  3 — represadas
```

**66 + 1 + 3 = 70.** Uma diferença aqui significa DT em registry só, e é isso que faz uma dívida sumir sem ser resolvida. As seções vazias (`§7`, `§10`, `§13`, `§14`, `§15`) ficam listadas com **0** porque a origem existe e é referenciada pela RESOLVIDA; uma origem sem seção nenhuma sai da tabela.

## §2 — F1 / SaaS multitenant (PROMPT_CTX_SAAS_MTXS)

### [F1] DT-CTX-PURGE-QUEUE-01 — purge-sweep em `setInterval`; migrar para a fila única de jobs `[⏸️ represada]`

- **Tipo:** Estrutural com gatilho (dependência de entrega futura)
- **Arquivos afetados:** `mtx/sidecar/lib/lifecycle.js` (`startSweepTimer`/`purgeSweep`), `mtx/sidecar/server.js`
- **Contexto:** o expurgo pós-grace roda em `setInterval` in-process no sidecar (boot+90 s, depois 6/6 h; knobs em [docs/runtime/lifecycle.md](../runtime/lifecycle.md)). Idempotente e seguro com `instances: 1`, mas fora da fila única de jobs que o ADR-0016 prescreve — duplicar a lib de claim/lease/fencing agora, antes de a F3 entregá-la, violaria o próprio ADR.
- **Impacto / Risco:** aceitável em DEV e com sidecar de instância única; escalar o sidecar horizontalmente ANTES da migração criaria corrida de sweep (mitigada pela idempotência das transições, mas sem claim atômico).
- **Gatilho (conferível) — REESCRITO em 2026-08-08:** `ls docs/work/done/PROMPT_CTX_FILA*.md` (glob nunca casaria: o par da F3 chama-se `PROMPT_CTX_JOB_ORCHESTRATION`). Novo gatilho **VERIFICÁVEL**: existir mecânica de fila aplicável a operações de **provider** — hoje não existe. Concretamente: `grep -rn "job-queue" mtx/sidecar/` → ≥1 hit, **ou** decisão registrada de criar fila de provider.
- **Reavaliação na entrega da F3 (2026-08-08): o gatilho NÃO dispara.** A fila entregue é **por tenant** — `Jobs` vive no container de cada assinante e o worker a percorre com `cds.tx({tenant})`. O purge-sweep é operação de **provider**: roda no sidecar, lê `Tenants` do container do provider e chama `DeploymentService` para deletar containers — não há tenant onde enfileirar esse job, e criar fila de provider só para ele seria uma segunda mecânica (violaria o ADR-0016 tanto quanto duplicar a lib). A DT permanece represada, com o texto acima corrigido.
- **Origem:** [PROMPT_CTX_SAAS_MTXS](../work/done/PROMPT_CTX_SAAS_MTXS.md) ETAPA 3/8 (2026-08-07) · reavaliada em [PROMPT_CTX_JOB_ORCHESTRATION](../work/done/PROMPT_CTX_JOB_ORCHESTRATION.md) ETAPA 11 (2026-08-08)

## §7 — Ciclo de vida de tenant (achado em operação)

*Sem DT ativa — as desta origem estão em [`../work/done/DIVIDA_TECNICA_RESOLVIDA.md`](../work/done/DIVIDA_TECNICA_RESOLVIDA.md).*

## §8 — F7 / UI e Work Zone (PROMPT_CTX_UI_WORKZONE)

### [F7] DT-CTX-I18N-BACKEND-01 ⚠️ PARCIAL — resíduo de i18n do backend (notificação, trilha, detalhes dinâmicos)

- **Tipo:** Cobertura incompleta de idioma (o grosso está entregue).
- **O que já responde ao `Accept-Language`:** erros de API e texto de regra/matriz/pack. Os bundles `_i18n/messages{,_pt,_en}.properties` têm **81 chaves cada um**, das quais **17 são fragmentos `detail_*`**, consumidos por **19 call sites** `msg('detail_…')` em `srv/` (`srv/service.js` 14, `srv/lib/errors.js` 2, `srv/lib/notify/mail-channel.js` 3). Números de 2026-09-11, reproduzíveis: `grep -c '^[A-Za-z0-9_]\+=' _i18n/messages*.properties` → `81/81/81`; `grep -c '^detail_' _i18n/messages.properties` → `17`; `grep -rn "msg('detail_" srv | wc -l` → `19`. O idioma canônico é o inglês ([ADR-0032](../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md)): `srv/lib/errors.js:42` declara "Templates default (INGLÊS — idioma padrão do produto)" e a prova de runtime no HANA do DEV está na [RESOLVIDA §11](../work/done/DIVIDA_TECNICA_RESOLVIDA.md).
- **Resíduo MEDIDO:** (a) **digest/e-mail** — o renderer monta o texto no idioma do produto e o destinatário não tem locale modelado; exige decisão de produto ("idioma de quem recebe" é do tenant, do usuário ou da matriz?). (b) **os `detail` dinâmicos** — medidos ao vivo em 2026-09-01, no app deployado, com a mesma ação nos dois idiomas: a recusa `rule_definition_invalid` devolveu *"Definição de regra inválida: when.any: array vazio"* em pt e *"Invalid rule definition: when.any: array vazio"* em en — **o prefixo traduz e o `detail` não**. O `Accept-Language` chega ao servidor (as 3 requisições do `ctx-rules` levam `pt`): o que falta é do lado de quem REDIGE o detalhe, não de quem o transporta.
- **Resíduo declarado, sem remedição nesta revisão:** `Jobs.lastError` (texto de exceção gravado como veio), a marca `[TRUNCADO]` do Excel de evidência e as notas de `RuleVersions` escritas pelo `pack-sync`. São do mesmo eixo — texto que nasce FORA de request — e entram junto com (a).
- **A prosa do front promete o regime anterior** (medido em 2026-09-11): `mav-context-engine-shell/apps/shared/api-error.js:10-11` afirma que o backend devolve "`message` já redigida em português", e os cabeçalhos de `apps/ctx-matrices/webapp/i18n/i18n.properties:9` e `apps/ctx-onboarding/webapp/i18n/i18n.properties:10` repetem a frase — contra `srv/lib/errors.js:42`, `_i18n/messages.properties:3` ("Idioma PADRAO do produto: ingles") e `docs/api/00_Contrato_de_Erro.md:65-66`, que documenta o fallback para Inglês. Corrigir só os três cabeçalhos não fecha nada: sob `en` o tratador comum recebe template inglês + `detail` literal em pt, que é exatamente o resíduo (b) — os três textos são evidência da lacuna, não a lacuna.
- **Impacto / Risco:** menor que o original — a superfície interativa já responde ao `Accept-Language`; o resíduo aparece em e-mail, em trilha e no fragmento dinâmico dentro de uma frase traduzida.
- **O que precisa ser feito:** derivar `PLAN_CTX_I18N_NOTIFY` **depois** da decisão de produto sobre o idioma do destinatário; os demais itens entram junto, por serem do mesmo eixo.
- **Gatilho:** a decisão de produto sobre de quem é o idioma do destinatário do digest (tenant, usuário ou matriz) — enquanto ela não existir, (a) não entra em PLAN nenhum.
- **Critério de aceite (conferível):** `grep -rn "redigida em" mav-context-engine-shell/apps` → **0** (hoje **12**: `apps/shared/api-error.js:10` e as **9 cópias vendorizadas** dele, uma por app, mais `ctx-matrices/webapp/i18n/i18n.properties:9` e `ctx-onboarding/webapp/i18n/i18n.properties:10`) — e, no corpo do bloco, acrescentar em "os cabeçalhos de … repetem a frase" que o arquivo do corpo comum é copiado em cada app, senão o conserto alcança 3 e o comando continua devolvendo 9. **e** a mesma ação recusada com `Accept-Language: en` devolver a frase inteira em inglês, sem nenhum fragmento em pt no `detail`.
- **Origem:** [PROMPT_CTX_UI_WORKZONE](../work/done/PROMPT_CTX_UI_WORKZONE.md) F18 (2026-08-10); reduzida ao resíduo por [PROMPT_CTX_I18N_BACKEND](../work/done/PROMPT_CTX_I18N_BACKEND.md) em 2026-08-16; remedida e reescrita por [PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO](../work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md), achados A88, B34 e B50 (2026-09-11).
### [F7] DT-CTX-CHECKDEST-RUNTIME-01 ⚠️ PARCIAL — falta observar a ponta da credencial adulterada

- **Tipo:** Validação de runtime pendente (herdada da DT-VALIDATION-RUNTIME-PENDING-02; ato do operador).
- **O que falta observar:** `POST /odata/v4/main/checkSourceDestination {"destinationName":"CTX_CHECKDEST_BROKEN"}`, com token de **usuário Admin** do assinante e o `clientSecret` da destination **adulterado** → esperado `{"ok":false,"stage":"CREDENTIAL","code":"source_check_read_failed"}`, exibido inline no passo Fonte do wizard com "testar de novo". A camada 3 é a única chamada de rede real, e é ela que dá valor à ação. A ponta sadia (`{"ok":true,"stage":"CREDENTIAL","connectorType":"AUDITLOG"}`, HTTP 200) e a destination inexistente (404 `destination_not_found`) já foram observadas em navegador com sessão real em 2026-09-01 — o resíduo é só a credencial quebrada.
- **A saída esperada NÃO traz `HTTP 401`:** em `OAuth2ClientCredentials` o token recusado chega ao produto como `Error` **sem** `response.status`, e `detailOf` só redige `HTTP <n>` quando há status — sem ele o texto é `falha de rede` (`srv/connectors/check.js:238-245`, com `httpStatusOf` percorrendo a cadeia `cause` em `:209-217`). Medido com a cadeia `cause` real do SDK 4.8.0 (mutação ML26). **O desfecho em TELA continua não observado.**
- **Papel exigido, e o que significa não ver veredito:** a action é `@(requires: ['Admin'])` (`srv/service.cds:470`) e o assistente **pula** a verificação quando `/isAdmin` é falso (`apps/ctx-onboarding/webapp/controller/Wizard.controller.js:628`, racional declarado em `:624-627` — quem não é Admin já viu o aviso do topo e será recusado na gravação). Ausência de veredito em tela, para usuário sem Admin, é o comportamento desenhado, não falha da sonda: o roteiro precisa rodar com usuário Admin.
- **Por que não foi corrigido aqui — bloqueador MEDIDO (2026-09-01):** a resolução de destination do `checkSourceDestination` é **escopada ao ASSINANTE**, não agregada com o provider. Uma destination de teste `CTX_CHECKDEST_BROKEN` criada na subaccount do PROVIDER (`POST /destination-configuration/v1/subaccountDestinations` → 201) não alterou a resposta: a action seguiu devolvendo 404 `destination_not_found`, inclusive após 45 s de espera para descartar cache; a `Central_Audit_Log_Service`, que a action resolve, não aparece na listagem do provider. A destination de teste foi apagada. Logo, a ponta adulterada exige criar a destination **na subaccount do assinante**, cujo cockpit o agente não acessa — **autorização do operador**.
- **Como criar sem risco:** destination de TESTE com segredo errado (`CTX_CHECKDEST_BROKEN`, `Type=HTTP`, `OAuth2ClientCredentials`, `MAV.connectorType=AUDITLOG`), apagada ao fim. **Nunca** quebrar a `Central_Audit_Log_Service`, que é a fonte viva do cliente.
- **Critério de aceite (conferível):** a chamada acima devolvendo `ok:false` / `stage:CREDENTIAL` / `code:source_check_read_failed` com `falha de rede` na `message`, a mensagem aparecendo inline no passo Fonte com o botão "testar de novo", e a destination de teste apagada depois (nova chamada → 404 `destination_not_found`).
- **Nota de arquitetura (achado colateral):** o escopo estrito ao assinante é **isolamento correto**, e contrasta com a armadilha conhecida do `getDestination` agregador, cujo default `subscriberFirst` cai no provider. Este caminho não cai.
- **Origem:** resíduo da DT-VALIDATION-RUNTIME-PENDING-02, decisão do operador em 2026-08-14; reduzida ao resíduo e roteiro corrigido (papel e saída real do SDK) por PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achados B17 e B108.

## §10 — Consolidação do front-end do shell (PROMPT_CTX_CONSOLIDACAO_FRONT)

## §11 — Porta push Event Mesh (PROMPT_CTX_INGESTAO_S4_PUSH)

### [F4b] DT-CTX-EM-CONTRACT-01 — contrato de transporte do Event Mesh não medido `[⏸️ represada]`

- **ID:** DT-CTX-EM-CONTRACT-01
- **Tipo:** Premissa de plataforma herdada de documentação (não medida)
- **Severidade:** 🟠 Média
- **Sintoma:** o webhook da porta push implementa o handshake e a autenticação segundo a especificação pública que o Event Mesh diz seguir (Abstract WebHook + CloudEvents 1.0 structured), **sem** confronto com uma instância real — o gatilho da frente (instância de Event Mesh na subaccount do assinante) não disparou até 2026-08-19: `cf services` não lista nenhuma, embora a oferta `enterprise-messaging` plano `default` esteja entitled.
- **Impacto / Risco:** três pontos podem divergir do broker real e estão marcados com `MEDIR:` em `srv/connectors/push.js` — (1) o handshake (método/headers), (2) o formato em que o broker apresenta a credencial configurada, (3) o modo de lote. Divergência em (2) faz TODA entrega tomar 401; em (1), a subscription nem ativa. Nada além desses três pontos depende do broker: identidade, dedupe, executor, mapper e guards estão provados.
- **O que precisa ser feito:** rodar a **ETAPA 0.0** do PROMPT (medir handshake, header de credencial, shape do corpo e política de reentrega contra a instância real) e ajustar os três pontos — cada um é uma linha isolada, de propósito.
- **Gatilho (conferível — represada em 2026-08-19 por decisão do operador):** a conexão S/4HANA do assinante **não está ativa** (declaração do operador, 2026-08-19), então nem o subscribe do Event Mesh nem um emissor de teste existem hoje — o bloqueio é evento do mundo, não decisão pendente. Dispara quando: (1) `cf services | grep enterprise-messaging` listar uma instância na subaccount do assinante **E** (2) houver S/4 com event enablement apto a publicar (ou emissor de teste equivalente conectado ao broker). Ao disparar: volta para a seção 1 de PENDENTES e roda-se a ETAPA 0.0 do PROMPT.
- **Origem:** ETAPA 0.0 do [PROMPT_CTX_INGESTAO_S4_PUSH](../work/PROMPT_CTX_INGESTAO_S4_PUSH.md), 2026-08-19.
## §12 — F6b / Arquivamento contínuo (PROMPT_CTX_ARQUIVO_RETENCAO)

### [F6b] DT-CTX-ARCHIVE-TENANT-BUCKET-01 — modo avançado (bucket do cliente) sem observação em runtime

- **ID:** DT-CTX-ARCHIVE-TENANT-BUCKET-01
- **Tipo:** Validação de runtime pendente (ato do operador — ativo de plataforma inexistente)
- **Severidade:** 🟠 Média
- **Arquivos afetados:** `srv/connectors/archive.js` (`probeDestination`, `storageTarget`, `schedule`), `srv/lib/tenant-storage.js` (`clientFromDestination`), `srv/service.js` (`checkArchiveDestination`/`setArchiveMode`)
- **O que acontece:** o modo `PROVIDER` foi provado ponta a ponta no DEV (8 janelas arquivadas, bytes conferidos no bucket, expurgo e replay reais) e o modo `TENANT_DESTINATION` **nunca tocou um Object Store de cliente**: não existe, no tenant de teste, uma Destination `MAV.connectorType=ARCHIVE` apontando para bucket S3 com credencial válida. O caminho está coberto por teste (TC-ARC-3/9/10/11, com stub de storage que consome streams reais) — o que falta é a rede.
- **Impacto / Risco:** três pontos só a chamada real decide — (1) o endpoint do provedor aceita o `endpoint`/`region` como `clientFromDestination` os monta; (2) a credencial `BasicAuthentication` (User=access key, Password=secret) chega no formato que o SDK espera; (3) a sonda (PUT → HEAD → DELETE de `ctx-archive/__probe/<uuid>`) passa com a permissão mínima documentada. Divergência em (1) ou (2) faz `setArchiveMode` recusar sempre — falha **fechada**, nunca silenciosa: o arquivo continua indo para o bucket do provider e o expurgo segue guardado pelo watermark.
- **Por que não foi corrigido aqui:** não existe bucket de cliente nem Destination `ARCHIVE` na subaccount de teste, e criar uma exige acesso ao cockpit **e** uma conta de Object Store fora do provider — credencial que o produto deliberadamente não custodia.
- **Papel exigido:** `checkArchiveDestination` e `setArchiveMode` são `@(requires: ['TenantAdmin'])` (`srv/service.cds:288` e `:292`); as duas leituras de conferência do passo 4 exigem `Viewer` (`JobRuns` é `@readonly` com `READ` para `Viewer` em `srv/service.cds:200-202` e preserva `lastError`; `Sources` é a projeção de `:68`). Quem chamar sem o papel não recebe veredito de sonda nenhum — ausência de veredito aqui é falta de papel, não falha do bucket.
- **Cadência (o "próximo objeto arquivado" não é imediato):** o `archive-schedule` roda no tick de políticas do worker — `WORKER_POLICY_INTERVAL_MS`, default **600000 ms = 10 min** (`srv/worker/index.js:35`; registro da política em `srv/connectors/index.js:84`) — e a janela de um dia UTC `D` só fica elegível quando `now ≥ fim(D) + ARCHIVE_GRACE_HOURS`, default **24 h** (`srv/connectors/archive.js:17` e `:64`). Um evento gravado hoje vira objeto **até ~48 h depois**: quem esperar o objeto em minutos conclui falha onde só há espera.
- **Roteiro (comando exato + saída esperada):**
  1. Criar no cockpit da subaccount do assinante a Destination pela receita de [04_Extracao_e_Evidencia.md §12.4](../api/04_Extracao_e_Evidencia.md) (`Type=HTTP`, `BasicAuthentication`, `MAV.connectorType=ARCHIVE`, `MAV.bucket`, `MAV.host`, `MAV.region`).
  2. Como **TenantAdmin**: `POST /odata/v4/main/checkArchiveDestination { "destinationName": "CTX_ARCHIVE" }` → **esperado:** `200` com `{ ok: true, stage: 'PROBE', code: '', message: "Archive destination 'CTX_ARCHIVE' verified: probe object written, read and removed in your bucket." }`.
  3. Como **TenantAdmin**: `POST /odata/v4/main/setArchiveMode { "mode": "TENANT_DESTINATION", "destinationName": "CTX_ARCHIVE" }` → **esperado:** `200` com `mode = TENANT_DESTINATION`.
  4. Respeitada a cadência acima, ler a fila e a régua: `GET /odata/v4/main/JobRuns?$filter=kind eq 'ARCHIVE'&$orderby=modifiedAt desc&$top=5&$select=kind,status,attempts,lastError,windowFrom,windowTo` → **esperado:** a linha mais nova em `status = DONE` com `lastError` nulo; e `GET /odata/v4/main/Sources?$select=ID,name,archiveWatermarkTo` → **esperado:** `archiveWatermarkTo` da fonte igual ao `windowTo` daquele job. O objeto nasce com `objectKey` começando em `ctx-archive/` (sem `t_<hash>/`), e o `GET`/`gunzip` dele **no bucket do cliente** devolve `recordCount` linhas.
  5. Adulterar a credencial da Destination e repetir o passo 4 → **esperado:** job `ARCHIVE` em `status = FAILED` com `lastError` tipado, `archiveWatermarkTo` **não** avança e a fonte para de perder linha na retenção (fail-closed, provado no `PROVIDER`; aqui é a repetição no canal do cliente).
- **Critério de aceite (conferível):** passos 2, 3 e 4 observados com as saídas acima e o passo 5 com `FAILED` + watermark parado. Enquanto o `GET` de `JobRuns` com `kind eq 'ARCHIVE'` não devolver linha alguma no tenant de teste, nada do roteiro rodou.
- **Prioridade 🟠 Média** — inalterada.
- **Origem:** ETAPA 8 do [PROMPT_CTX_ARQUIVO_RETENCAO](../work/done/PROMPT_CTX_ARQUIVO_RETENCAO.md), 2026-08-19; papel, cadência e comandos de conferência acrescentados por PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado A110.

## §13 — M1 / Motor DSL (PROMPT_CTX_MOTOR_DSL)

## §14 — M3 / Motor Agregação (PROMPT_CTX_MOTOR_AGREGACAO)

## §15 — Correções pós-revisão da M-EXA (contagem exactly-once)

## §16 — Manutenção de sistemas e fontes (PROMPT_CTX_SOURCES_MANUTENCAO)

### [MS] DT-CTX-PUSH-SOURCE-UI-01 — fonte no regime PUSH não é criável por tela nenhuma

- **ID:** DT-CTX-PUSH-SOURCE-UI-01
- **Tipo:** Lacuna de superfície (anunciado no catálogo, sem caminho de tela)
- **Severidade:** 🟠 Média
- **O defeito:** o catálogo `srv/catalog/system-types.v1.json` anuncia o tipo `S4HANA` (:329) com o conector `S4_EVENTS` (:340) em `"availability": "available"` (:341), e o backend está pronto — `srv/connectors/push.js`, o guard XOR pull×push em `srv/service.js` e a action `regeneratePushCredential` em `srv/service.cds:274`. Mas **nenhum app do shell chama a action** (`grep -rn regeneratePushCredential mav-context-engine-shell/apps` → **0**, em 2026-09-11), e o passo 1 do assistente oferece apenas destinations via `listSourceCandidates` — que fonte push, por definição, não tem. Um cliente que habilite eventos no S/4 vê o tipo anunciado e não consegue criar a fonte por tela nenhuma.
- **Por que não entrou no par de origem:** o [PLAN_CTX_SOURCES_MANUTENCAO](../work/done/PLAN_CTX_SOURCES_MANUTENCAO.md) §9.2 declara criar fonte fora de escopo — a fonte nasce no assistente, e o assistente é de outra frente. Corrigir ali seria mudar o fluxo de nascimento por dentro de um PLAN de manutenção.
- **Arquivos afetados:** `mav-context-engine-shell/apps/ctx-onboarding/webapp/controller/Wizard.controller.js` (passo 1) e `srv/catalog/system-types.v1.json`.
- **Gatilho:** primeiro cliente com eventos S/4 habilitados (evento conferível: uma instância de Event Mesh aparecer em `cf services` na subaccount do assinante), **ou** a decisão de tirar `S4HANA` de `available` enquanto não houver tela — conferível por `grep -n '"availability"' srv/catalog/system-types.v1.json` na entrada do `S4_EVENTS` (hoje :341, `available`).
- **Critério de aceite (conferível):** `grep -rn regeneratePushCredential mav-context-engine-shell/apps` deixar de sair **0**, com o passo 1 do assistente oferecendo o caminho push (sem destination) para o tipo `S4HANA`.
- **Origem:** [PROMPT_CTX_SOURCES_MANUTENCAO](../work/done/PROMPT_CTX_SOURCES_MANUTENCAO.md), ETAPA 7 (2026-08-26); levantada na revisão de arquitetura que originou o PLAN; re-ancorada por [PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO](../work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md), achado A89 (2026-09-11).

### [MS] DT-CTX-409-NOMES-TECNICOS-01 — a recusa por dependentes mostra nomes internos de entidade, em inglês

- **ID:** DT-CTX-409-NOMES-TECNICOS-01
- **Tipo:** Texto ao usuário — vocabulário interno nos placeholders de uma mensagem já traduzida.
- **Severidade:** 🟢 Baixa
- **O que o usuário lê** (observado no app deployado em 2026-08-28, em sessão `sap-language=pt` com usuário **Admin** — `DELETE` em `Systems` exige Admin, `srv/service.cds:36-37` — ao excluir pelo `ctx-sources` um sistema com fonte anexada):
  > Não é possível excluir **Systems**: 1 **Sources** (1 registro(s) no total). Exclua ou desvincule os dependentes primeiro — ou desative em vez de excluir.
- **O que acontece:** a **moldura** da frase está correta e traduzida — `entity_has_children` é resolvida no locale da própria request (`srv/lib/messages.js:72-76`, por `cds.context.locale`) e o texto em português vem de `_i18n/messages_pt.properties:58`. O que vaza são os dois **placeholders**: `{entity}` recebe o nome técnico do pai, passado literal nos quatro call sites (`srv/service.js:432`, `:435`, `:955`, `:1921`), e `{children}` é montado por `formatBlockers` (`srv/lib/referential-integrity.js:231-233`) a partir do `label` literal declarado no mapa de arestas (`label: 'Sources'`, `:67`). Nenhum dos dois tem chave de i18n. A tela exibe a mensagem verbatim e está certa em fazê-lo (`<shell>/docs/qualidade-ui.md` §7) — quem precisa mudar é quem a **redige**.
- **Onde consertar:** dar às arestas e ao rótulo do pai um nome **traduzível** em vez de literal, resolvido pelo mesmo bundle que já entrega a moldura no idioma da sessão.
- **O que NÃO é:** não é a família da [`DT-CTX-I18N-BACKEND-01`](#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) (texto que nasce **fora** de request). Medido: esta mensagem nasce dentro da request e já sai no idioma da sessão — só os rótulos são literais. As duas não devem sair juntas: a I18N está travada por uma decisão de produto (de quem é o idioma do destinatário do digest) e esta não depende de nada.
- **Critério de aceite:** em sessão `sap-language=pt`, `DELETE /odata/v4/main/Systems(<id-de-sistema-com-fonte>)` devolve **409** `entity_has_children` com `{entity}` e `{children}` no vocabulário do produto e em português (ex.: *"Não é possível excluir **o sistema**: 1 **fonte**…"*), sem as palavras `Systems` e `Sources` no texto; a mesma chamada com `sap-language=en` devolve os mesmos rótulos em inglês. Caso na bancada mais a mutação que devolve o literal ao mapa de arestas e derruba o caso.
- **Por que é baixa:** a mensagem é compreensível e a ação a tomar está correta e em português; o que vaza é vocabulário interno, não a orientação.
- **Origem:** validação em navegador do [PROMPT_CTX_SOURCES_MANUTENCAO](../work/done/PROMPT_CTX_SOURCES_MANUTENCAO.md), passo 4 dos 8 registrado em [`DIVIDA_TECNICA_RESOLVIDA.md`](../work/done/DIVIDA_TECNICA_RESOLVIDA.md):462 (entrada `DT-CTX-VERBOS-INERTES-01`, 2026-08-28); [PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO](../work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md), achado A113.

## §17 — Acesso pelo Work Zone (PROMPT_CTX_WORKZONE_SERVING)

Resíduos da execução de [PROMPT_CTX_WORKZONE_SERVING](../work/done/PROMPT_CTX_WORKZONE_SERVING.md) (2026-08-28), que resolveu a dívida do serving do componente pela forma federada do Work Zone (fechada na [RESOLVIDA §22](../work/done/DIVIDA_TECNICA_RESOLVIDA.md)).

### [F23] DT-CTX-WZ-403-SEM-PAPEL-01 — o 403 do usuário sem papel de backend não foi observado na tela

- **Tipo:** Cobertura de teste — o mecanismo está provado por leitura e por teste; falta a confirmação na superfície.
- **Contexto:** a troca de token do Work Zone está entregue ([RESOLVIDA §28](../work/done/DIVIDA_TECNICA_RESOLVIDA.md)); todo o material medido usou o **mesmo** usuário de teste, que tem as três role collections de backend do produto no consumer.
- **Precondição — a atribuição exata:** um 2º usuário no consumer **com** a role collection do Work Zone `~mavctxengine_mavctxengine.role.viewer` (é ela que faz o tile aparecer — `mav-context-engine-shell/workzone/cdm.json:89` e o Passo 3 do RUNBOOK §8.3, `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md:825`) e **sem** `Viewer`, `Admin` e `TenantAdmin` (são elas que o serviço exige). Sem a primeira não há tile; com as segundas não há 403.
- **O que abrir, e por quê dois apps:** pelo tile, (a) `ctx-rules`, que amarra ação a papel **na view**, e (b) `ctx-runs`, que amarra **no manifest** Fiori Elements (`apps/ctx-runs/webapp/manifest.json:448` e `:486`, `"visible": "{= ${perm>/isAdmin} }"`) — são as duas formas em uso no shell, e só a segunda depende do modelo `perm>` estar carregado.
- **Output esperado:** as leituras de dados respondem **403** (não 401) na aba Rede; a tela abre o diálogo **"Sem permissão"** (`apps/shared/api-error.js:112-116` e `apps/shared/base-controller-core.js:446-451`, ambos `MessageBox.warning` com `errNoPermissionTitle`); o diálogo **"Sessão expirada" não** aparece (`apps/shared/session-guard.js:258` — só 401 conta como sessão); e a UI fica somente-leitura pelo fail-closed de `apps/shared/user-scopes.js`.
- **Por que não foi medido:** não existe 2º usuário de teste no ambiente DEV, e criar/alterar atribuição de role collection no assinante é ato do operador.
- **O que já cobre o mecanismo:** `@requires: ['Viewer']` em `srv/service.cds:29` barra qualquer endpoint antes do handler; `TC-TOK-c` (`test/lib/test-authz.js:462`) prova o 403 para usuário sem papel; `TUS-3` (`tools/test-user-scopes.js:117`, no shell) prova que a UI cai em fail-closed mesmo com o `user-api` da superfície devolvendo **200 com `scopes: ['Admin']`** — é a superfície afirmando Admin que torna o caso prova.
- **Gatilho:** no consumer, *Security → Role Collections* listar um usuário com `~mavctxengine_mavctxengine.role.viewer` e **sem** `Viewer`/`Admin`/`TenantAdmin` — a conferência é a própria tela de atribuições. Reteste barato: abrir os dois apps pelo tile e conferir os quatro sinais do output esperado.
- **Prioridade Baixa.**
- **Origem:** [PROMPT_CTX_WORKZONE_TOKEN_EXCHANGE](../work/done/PROMPT_CTX_WORKZONE_TOKEN_EXCHANGE.md) F23 (2026-09-01); roteiro tornado executável por `PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO`, achado B114.

## §18 — Administração do tenant (PROMPT_CTX_ADMIN_CONSUMO)

Resíduos da execução de [PROMPT_CTX_ADMIN_CONSUMO](../work/done/PROMPT_CTX_ADMIN_CONSUMO.md) (2026-09-02) — split `ctx-settings` → `ctx-notify`/`ctx-admin`, extrato/parametrização na tela.

### [F1] DT-GIT-PREREQ-ADMIN_CONSUMO — entregas na working tree sem registro em git

- **Tipo:** Processo — pré-requisito de integração.
- **Sintoma:** a ETAPA 0.1 mediu working tree com dezenas de arquivos modificados/não commitados (entregas de 2026-09-01/02, incluindo o `myScopes` do token exchange); a onda IA-F0 + ADMIN_CONSUMO executou por cima.
- **O que precisa ser feito:** o operador registrar em git as entregas acumuladas (commit/branch/PR são atos exclusivos dele) — os pares em `done/` descrevem cada onda.
- **Gatilho:** próximo ato de git do operador. **Bloqueia** a leitura de `git blame`/histórico como fonte de verdade até lá.
- **Prioridade Alta.**
- **Origem:** [PROMPT_CTX_ADMIN_CONSUMO](../work/done/PROMPT_CTX_ADMIN_CONSUMO.md) ETAPA 0.1 (2026-09-02).

## §19 — Copiloto de IA (PROMPT_CTX_IA_COPILOTO)

Resíduos da execução de [PROMPT_CTX_IA_COPILOTO](../work/done/PROMPT_CTX_IA_COPILOTO.md) (IA-F1, 2026-09-03). Os quatro CRÍTICOS que a revisão adversarial achou foram **corrigidos na própria entrega** (findings F9-F12 do PROMPT) — o que sobra aqui exige medição de uso real ou mexe em fluxo que merece frente própria.

### [rev] DT-CTX-AI-OUTCOME-FAILED-01 — `FAILED` é contrato sem emissor

- **Tipo:** Contrato morto.
- **Sintoma:** `AiTraces.outcome` documenta `OK | FILTERED | FAILED`, mas nenhum caminho grava `FAILED`: quando a geração falha (transporte, teto, shape), o erro sobe e não fica trace — a régua de performance perde sistematicamente as chamadas que falharam.
- **O que fazer:** decidir com dado de uso — ou passa a gravar o trace de falha (e a régua fica completa), ou o valor sai do contrato. Não inventar o meio-termo antes de saber a frequência real de falha.
- **Gatilho:** fim do período de validação da IA-F1 (mesma medição que alimenta a decisão de morada do copiloto, PLAN §3.5).
- **Prioridade Baixa.**
- **Origem:** revisão adversarial da IA-F1 (2026-09-03).

## §20 — Copiloto conversacional (PROMPT_CTX_IA_CONVERSA)

Resíduo da execução de [PROMPT_CTX_IA_CONVERSA](../work/done/PROMPT_CTX_IA_CONVERSA.md) (IA-F1b, 2026-09-03). Os 7 CRÍTICOS que a revisão adversarial achou foram **corrigidos na própria entrega** (findings F15-F21 do PROMPT); o que sobra aqui é a única escolha que depende de medição de uso real.

### [rev] DT-CTX-AI-STREAMING-01 — a resposta não é transmitida em fluxo

- **Tipo:** UX / latência percebida.
- **O que acontece:** o turno de conversa devolve o texto de uma vez, ao final, e nesse intervalo a tela mostra apenas um indicador de digitação com o envio travado. A espera é a soma das gerações do turno, não a de uma: o 1º turno paga **até quatro** — plano (`srv/ai-service.js:1147`), retentativa do plano (`:1156`), título (`:1120`) e resposta (`:1235`) — e os seguintes **até três**, porque só o título é exclusivo do 1º. (O comentário `:1327` diz "TRÊS gerações somadas no 1º turno" e também deixa a retentativa de fora.) Copilotos de referência transmitem o texto token a token, e a diferença de percepção é grande mesmo com a mesma latência total.
- **Latência medida** (DEV, 2026-09-10, registro em `DT-CTX-AI-TITULO-LATENCIA-AB-01`): 1ºs turnos da vista `inventory` entre **2.526 e 4.776 ms**, e **8.075 ms** no 1º turno de conversa bifurcada, que soma bloco herdado no prompt e resposta mais longa.
- **Por que não foi feito agora:** action CAP responde uma vez — não fala SSE. O caminho é uma rota expressa dedicada ao lado do serviço (side-channel de streaming), e deformar a action para isso seria pior que a espera. Além disso, a mitigação atual pode bastar: sem uso real, "melhorar a percepção" é palpite.
- **Gatilho:** feedback de latência do período de validação — reclamação humana, **ou** latência média de turno acima de 6-8 s de forma regular. **Conferência sem instrumentação nova:** `AiTraces.durationMs` guarda o turno inteiro e a aba Desempenho publica a média por conversa.
- **Prioridade Média** — mantida.
- **Origem:** PLAN_CTX_IA_CONVERSA §3.7 e §6-R6 (decisão registrada no desenho, não descoberta na execução); [PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO](../work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md), achado A86.

## §22 — Refino do copiloto (PROMPT_CTX_COPILOT_REFINO)

Resíduo da execução de [PROMPT_CTX_COPILOT_REFINO](../work/done/PROMPT_CTX_COPILOT_REFINO.md) (2026-09-06/07). A revisão adversarial (8 dimensões × 3 céticos por achado) confirmou 9 e refutou 41; os 8 corrigíveis foram **fechados na própria entrega**. O que sobra aqui é o que a entrega descobriu ao lado do seu escopo — cada item com a frente dona nomeada.

### [rev] DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01 — a geração acontece antes da persistência, então falha ao gravar queima o custo

- **Tipo:** Custo / desenho do turno.
- **O que acontece:** todas as gerações do turno rodam **antes** da transação que persiste conversa, mensagens e trace (`srv/ai-service.js:1359`, com os INSERTs em `:1365`, `:1375`, `:1376` e `:1385`). O 1º turno paga **até quatro chamadas** — plano (`:1147`), retentativa do plano (`:1156`), título (`:1120`) e resposta (`:1235`) —, os seguintes até três. Entre a primeira delas e essa transação há **três pontos de perda**, e cada um lança com tudo já pago: a validação do spec em transação própria (`:1143`), a tx1 de evidência e histórico (`:1199`) e a falha não filtrada da resposta (`:1243`). Qualquer um deles reverte o turno, o cliente recebe erro, e nada do que foi gerado fica.
- **Duas agravantes medidas:** chamada que **falha também custa** — o metering registra o consumo do erro (`srv/lib/ai/orchestration.js:266-286`) —, e a falha do título é **silenciosa**, porque `gerarTitulo` engole toda exceção (`:453-456`): o custo dele some sem sinal nenhum.
- **A mesma exposição no `explainFinding`:** a geração roda em `:951` e o trace só é gravado depois, em tx curta (`:987`); se o INSERT falhar por algo que não seja violação de UNIQUE, o erro sobe (`:993`) e a explicação paga se perde.
- **Por que não foi feito agora:** inverter a ordem não é opção — o conteúdo a persistir é o que a geração produz. As saídas reais são (a) reservar a posição do turno numa transação curta ANTES de gerar, e confirmá-la depois, o que muda o desenho de idempotência inteiro; ou (b) persistir a geração num estágio intermediário para reaproveitá-la na retentativa. As duas são frente própria, não ajuste.
- **Detector — não existe hoje:** a comparação sem instrumentação (`AiConsumptionCounters.calls` contra `COUNT(AiTraces)` do mesmo período) **deixou de valer em 2026-09-09**, quando o botão Excluir conversa chegou ao ar: uma exclusão legítima produz a mesma assinatura de geração queimada, e a exclusão não deixa rastro por decisão do operador. A direção escolhida com o operador em 2026-09-09 é instrumentar o ponto da falha com um contador de `TurnoPerdido`; a medição histórica que sustentava o detector antigo e o registro dessa decisão vivem na `DT-CTX-AI-CUSTO-SEM-DETECTOR-01`, que se funde nesta — quem retomar esta retoma aquela.
- **Gatilho:** custo de IA se tornar sensível no metering de um tenant real, **ou** a primeira reclamação de "paguei e não recebi". Enquanto o contador de `TurnoPerdido` não existir, não há como conferir a frequência — a ausência de detector faz parte da dívida.
- **Critério de aceite (conferível):** existir contador de `TurnoPerdido` incrementado nos três pontos de perda do turno (`srv/ai-service.js:1143`, `:1199`, `:1243`) e no `explainFinding` (`:993`), com caso na bancada que force a falha **depois** da geração e afirme o incremento; a mutação que o discrimina é remover o incremento de um dos pontos, e o caso TEM de falhar.
- **Prioridade Média** — mantida.
- **Origem:** investigação do 409 na ETAPA 9 do [PROMPT_CTX_COPILOT_REFINO](../work/done/PROMPT_CTX_COPILOT_REFINO.md) (2026-09-07); direção do detector decidida com o operador em 2026-09-09; [PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO](../work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md), achado A28.

### [rev] DT-CTX-AI-TRACE-PROMPT-DO-PLANNER-01 — o trace não registra a versão do prompt que produziu o PLANO

- **Tipo:** Lacuna de auditoria / governança de modelo.
- **O que acontece:** um turno analítico paga duas gerações de texto distintas — `copilot.plan` e `copilot.chat` — e o trace do turno tem **um único par** `promptId`/`promptVersion` (`db/schema.cds:977-978`, entidade `AiTraces` em `:951`). O que ele grava ali é o prompt da **RESPOSTA**: `promptId: CHAT_PROMPT_ID, promptVersion: CHAT_PROMPT_VERSION` (`srv/ai-service.js:1293`, dentro do `traceDoTurno` aberto em `:1289`). A versão do prompt do PLANNER (`PLAN_PROMPT_VERSION`, `srv/lib/ai/analysis-planner.js:59`) não vai para lugar nenhum do registro — e o JSON de `plan` (`srv/ai-service.js:1308-1321`) guarda a análise executada, `asOf` e `plannerModel`, isto é, o **modelo**, nunca o prompt. Quem auditar "qual prompt produziu este plano?" lê a versão do chat.
- **Por que o sintoma não se reproduz hoje:** os dois prompts estão em `v2` (`srv/ai-service.js:110` e `srv/lib/ai/analysis-planner.js:59`), então o número gravado coincide por acaso com o do planner e a ambiguidade fica invisível. Ela reaparece no primeiro versionamento que separe os dois — foi exatamente o que se mediu em 2026-09-07, quando o planner estava em `v2` e o chat em `v1`, e um turno de inventário com `plan.view: inventory` gravou `promptVersion: v1`. **O defeito é estrutural — uma coluna para duas gerações — e independe da coincidência.**
- **Por que não foi feito agora:** acrescentar coluna a `AiTraces` é schema change, e a entrega que o descobriu era explicitamente sem schema. A alternativa sem migração — embutir a versão no JSON do `plan` — mistura o registro do que foi EXECUTADO com o de como ele foi PRODUZIDO, e essa separação é o que torna o `plan` derivável do CQN.
- **Gatilho:** a próxima entrega que tocar o schema de IA, **ou** o primeiro versionamento que deixe `CHAT_PROMPT_VERSION` (`srv/ai-service.js:110`) diferente de `PLAN_PROMPT_VERSION` (`srv/lib/ai/analysis-planner.js:59`) — conferível por `grep` nos dois arquivos, e é o instante em que o trace volta a afirmar a versão errada. Enquanto os dois forem iguais, a correspondência é recuperável pela data do turno contra o git.
- **Prioridade Média** — mantida. O que a sustenta é a lacuna estrutural, não o sintoma de 2026-09-07, que hoje não se reproduz.
- **Origem:** medição em runtime da ETAPA 9 do [PROMPT_CTX_COPILOT_REFINO](../work/done/PROMPT_CTX_COPILOT_REFINO.md) (2026-09-07); [PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO](../work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md), achado A29.

### [rev] DT-CTX-PAGING-GUARD-RECEPTOR-01 — a guarda não alcança os verbos de leitura com nome próprio

- **Tipo:** Cobertura parcial de guarda executável.
- **Sintoma:** `mav-context-engine-shell/tools/check-paging-callsites.js` fecha a classe "URL com `$top` entregue a verbo que passa pelo paginador" só para os dois padrões do `RE_VERBO` (:78): `Api.listAi(` / `Api.list(` e `.callFunction(` — este último casa QUALQUER receptor. Ficam fora da varredura os verbos de leitura batizados de outro jeito: as **7** chamadas `Backend.list(` do `ctx-matrices` (`webapp/controller/MatrixObjectPage.controller.js` 6, `webapp/controller/MatrixList.controller.js` 1), a **1** `backend.readAll(` do `ctx-rules` (`webapp/controller/RulesList.controller.js`) e o `write.read(` do `ctx-sources` (`webapp/ext/lib/write.js:161`, chamado em `ext/controller/SourcesListExt.js:263`). Contagens de 2026-09-11 por `grep -rn` em `apps/`.
- **Medido por mutação:** `ML27a` — `$top` na URL do `backend.readAll` do `ctx-rules` → a guarda sai **0**, sem acusar nada; controle `ML27b` — o mesmo defeito no `Api.list` do `ctx-onboarding` → sai **1**, nomeando o call site. A linha de sumário (:618-619, hoje "16 chamada(s) a verbo paginado · 0 problema(s)") conta só o que o `RE_VERBO` enxerga: ela não distingue call site varrido de call site invisível, então o zero de problemas é lido como cobertura.
- **Por que não foi feito antes:** generalizar o receptor exige decidir o que É uma porta de dados (hoje é convenção, não contrato); ampliar a regex sem esse critério faria a guarda acusar qualquer objeto com método `list`.
- **Correção conhecida:** ampliar o `RE_VERBO` aos receptores reais (`Backend.list(`, `backend.readAll(`, `write.read(`) e **ampliar o `selfTest()` que a guarda já tem** (`tools/check-paging-callsites.js:471`, chamado em `:614`) com um fixture por receptor lendo sem paginação. — e, no critério de aceite, trocar "e o `selfTest()` reprova cada um dos quatro fixtures de receptor" por "e o `selfTest()` **ampliado** reprova cada um dos quatro fixtures de receptor".
- **Critério de aceite (conferível):** `ML27a` passa a sair **1** nomeando o call site do `backend.readAll`, o controle `ML27b` continua saindo **1**, e o `selfTest()` reprova cada um dos quatro fixtures de receptor.
- **Gatilho:** a próxima frente que tocar `tools/check-paging-callsites.js` ou qualquer uma das portas com nome próprio (`Backend.js`, `backend.js`, `ext/lib/write.js`). Fechar junto com a DT irmã `DT-CTX-PORTA-CONTRATO-DIVERGENTE-01`, que é o outro lado do mesmo buraco: aqui falta a vigilância, lá existe a leitura sem paginador.
- **Prioridade Baixa** — mantida: o que esta DT registra é ponto cego de vigilância, e a leitura que já ocorre sem paginador está registrada na DT irmã.
- **Origem:** finding do agente que fechou o achado A-06 da revisão adversarial (2026-09-07); perímetro remedido e texto reescrito por [PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO](../work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md), achado B109 (2026-09-11).

### [rev] DT-CTX-PORTA-CONTRATO-DIVERGENTE-01 — a porta do `ctx-sources` lê sem paginador

- **Tipo:** Divergência de contrato entre as portas de dados dos apps.
- **Sintoma:** o `ctx-sources` é o único cliente sem verbo paginado. Em `mav-context-engine-shell/apps/ctx-sources/webapp/ext/lib/write.js`, `read` (:161) é `send("GET", sPath)` e `callFunction` (:164) é `send("GET", sName + "()")` — GET cru nos dois casos, sem passar pelo `apps/shared/odata-paging.js`. O `callFunction` é ainda **homônimo** do verbo paginado dos apps irmãos (é um dos dois padrões que o `RE_VERBO` da guarda reconhece, `tools/check-paging-callsites.js:78`): mesmo nome, semântica oposta. Os chamadores são `ext/controller/SourcesListExt.js:263` (`write.read('Systems?…')`, cujo `.then` faz `value || []` e descarta o que vier junto) e `ext/controller/SystemsListExt.js:287` (`write.callFunction('listSystemTypes')`). A norma `mav-context-engine-shell/docs/qualidade-ui.md:242` manda toda leitura passar pelo paginador; o `check-paging-callsites` passa com 0 problema(s) porque só o `callFunction` casa o `RE_VERBO` e ele não carrega `$top` — essa face é a DT irmã `DT-CTX-PAGING-GUARD-RECEPTOR-01`.
- **O que NÃO é divergência:** o retorno das portas não é uniforme, mas a divisão é de desenho e não tem defeito medido — `ctx-matrices/webapp/service/Backend.js:196`, `ctx-onboarding/webapp/service/Api.js:214` e `ctx-rules/webapp/service/backend.js:153` devolvem `oResult.rows`, enquanto `ctx-admin/webapp/service/Api.js:157-158` e `ctx-copilot/webapp/service/Api.js:183-184` devolvem o resultado do paginador com `{rows, truncated}`.
- **Não medido:** que a leitura pare na primeira página decorre da ausência de paginador e do descarte do `@odata.nextLink` no call site; **quantas linhas cabem nessa página é inferido** (o corte de 1000 do CAP), não medido contra o serviço nesta revisão.
- **Por que não foi feito agora:** é padronização de superfície num app que a entrega concorrente não toca, e fechar sem medir o corte real deixaria o critério de aceite sem número.
- **Correção conhecida:** fazer `write.read` e `write.callFunction` passarem pelo `apps/shared/odata-paging.js`, ou o call site seguir o `@odata.nextLink`.
- **Critério de aceite (conferível):** um caso de bancada em que a resposta de `Systems` traz `@odata.nextLink` e a lista renderizada contém as linhas da 2ª página — hoje `SourcesListExt.js:263` as perde no `value || []`; a mutação que discrimina é devolver o `send("GET")` cru ao `write.read`, e o caso TEM de falhar.
- **Gatilho:** a frente que padronizar as portas de dados do shell, **ou** o primeiro tenant em que `GET /odata/v4/main/Systems?$count=true` responda com `@odata.nextLink` presente — a partir daí a tela de sistemas passa a esconder linhas em silêncio.
- **Prioridade Baixa** — mantida.
- **Origem:** finding do agente do achado A-06 (2026-09-07); remedida e reescrita por [PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO](../work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md), achados B110 e B124 (2026-09-11).

### [rev] DT-CTX-COPILOT-CASCATA-FIM-DE-TURNO-01 — a cascata não é re-derivada no congelamento do 1º turno

- **Tipo:** Inconsistência de estado sem efeito observável hoje.
- **Sintoma:** `_derivarCascata()` roda em `_loadScopeLists`, `onNewConversation` e `onSelectConversation`, mas **não** no congelamento que acontece ao fim do primeiro turno (dentro do fluxo de `onSend`). Depois desse turno as listas visíveis continuam sendo as FILTRADAS, em vez das completas que a regra do escopo congelado pede.
- **Por que não é defeito hoje:** os seletores já estão desabilitados e a seleção que congelou é, por construção, válida dentro das listas filtradas daquele instante; ao reabrir a conversa pela lista lateral, as completas voltam.
- **Gatilho:** se a validação em tela achar a diferença incômoda — a correção é uma linha (`_derivarCascata()` após o `setProperty('/scopeFrozen', true)`), mas exige o caso que compare o tamanho da lista antes e depois do turno, senão entra sem detector.
- **Prioridade Baixa.**
- **Origem:** finding do agente da ETAPA 3 (2026-09-06).

### [rev] DT-CTX-AUDITORIA-FRONT-RESIDUO-01 — os achados da auditoria de front-end que esta entrega não absorveu

- **Tipo:** Backlog de qualidade de front-end, medido em navegador.
- **O que acontece:** a auditoria de 2026-09-06 (`mav-context-engine-shell/docs/AUDITORIA_FRONTEND_2026-09-06.md`, Playwright sobre os 9 apps autenticados) levantou **44 itens — 7 `A`, 28 `B` e 9 `C`** (`grep -c "^### [A-Z][0-9]"`), e o documento não muda desde `de6b887`. Quatro foram absorvidos pela entrega que a originou: o `$top` dos dois apps (`A2`), o `templateShareable` (`C2`), o aviso de escopo congelado (`B22`) e as alturas fixas (`B24`). A `A3` ("Adicionar endereço" nunca abre) teve a causa corrigida pelo `4575a41`. Os demais seguem abertos e ficam **nomeados um a um**, por app:
- **Abertas, por app (medidas na cópia congelada; nenhuma tem correção nem registry próprio):**
  - **`ctx-rules` — `A4`, `A5`, `B10`, `B11`:** o app ainda não EDITA nem SIMULA regra em árvore — `controller/RuleObjectPage.controller.js` exige `field`/`operator` no salvar sem olhar o modo e monta o rascunho da simulação só com as discretas; o veredito da simulação ignora `truncated`. Fecham na **E3b** (`PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES`), que traz o construtor, o editor JSON e a gravação em uma operação. *(O lado servidor da `B11` — `UpsertSimpleRule` sem o guard de modo — é o achado A7, com destino de **correção** e caso/mutação próprios; não é resíduo desta DT.)*
    **`B1`, `B18` e `B19` fechados em 2026-09-17** pela E3a (`PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_FUNDACAO`, [§55 da RESOLVIDA](../work/done/DIVIDA_TECNICA_RESOLVIDA.md)): a condição legível dos três modos passou a ser servida por `describeRuleDefinition` e aplicada por `apps/shared/rule-summary.js`; a busca varre `_searchText`, que inclui a condição e os atributos referenciados; e `formatter.publishSummary` só emite o separador quando há os dois lados.
  - **`ctx-matrices` — `B3`, `B4`, `B9c`, `B15`, `B16`, `B28`:** criticidade crua montada em `controller/MatrixObjectPage.controller.js:352` e `fail` sem `fieldError` em `:998`.
  - **`ctx-onboarding` — `B17` e a parte da `C8`:** teto fixo de `1440` no controle de `overlap` (`controller/Wizard.controller.js:1145`) contra a guarda `overlap <= interval` do backend, os dois PATCH em `Promise.all` sem rollback (`:1167`) e o comentário que afirma faixa igual à do backend.
  - **`ctx-notify` — `B21` e `C7`:** `controller/Settings.controller.js:173-174` cria dois `bindList` a cada `_loadAll` e nunca descarta os antigos.
  - **Corpo comum — `B7`, `C6` e a parte da `C8`:** `getLanguage` não consulta o idioma que o UI5 resolveu (carimba `?sap-ui-language=pt` na 1ª visita em inglês); `tools/check-shared.js` compara só `controller/BaseController.js` (`:111`, `:241`, `:247`) e por isso não vê a cópia do modelo `user` no `Component.js` do `ctx-launchpad`; e os números de app envelhecidos ("7 apps" × "nove").
  - **Transversal — `C1`:** `.then()` de fragmento sem `.catch` com o cache guardando a **promessa rejeitada** (`apps/shared/base-controller-core.js:546-561`), com call sites medidos em 4 apps.
  - **Já nomeadas antes e ainda abertas — `B23`, `A6`, `B20`** (âncoras de agregação sem fonte conferível no `ctx-copilot`; o Switch de digest do `ctx-notify` cujo `.catch` é inalcançável porque `ODataListBinding#create()` não rejeita em falha repetível; a leitura de `Systems` sem `@odata.nextLink`). **Não re-medidas nesta revisão** — vêm do texto da própria auditoria.
- **Por que não foi corrigido aqui:** cada uma é de um app diferente, com causa própria; agrupá-las numa entrega seria trocar frentes coesas por um mutirão sem critério de aceite.
- **Gatilho e critério de aceite (conferível):** a próxima frente que tocar `ctx-rules`, `ctx-matrices`, `ctx-notify`, `ctx-onboarding` ou `apps/shared/` absorve os itens do seu app e os risca desta lista. A DT fecha quando **cada código nomeado acima** estiver ou com fechamento na RESOLVIDA (com `arquivo:linha`) ou com descarte datado do operador; enquanto a lista tiver código sem um dos dois destinos, a DT continua aberta. **Fora desta lista**, e por isso fora desta DT, ficam os itens que a revisão não re-mediu por estarem fora do perímetro — `A1`, `A7`, `B2`, `B5`, `B6`, `B8`, `B9` (partes a/b), `B12`, `B13`, `B14`, `B25`, `B26`, `B27`, `C3`, `C4`, `C5` e `C9` —, que seguem descritos no documento da auditoria.
- **Prioridade 🟠 Média** — inalterada.
- **Origem:** auditoria de front-end de 2026-09-06, absorvida em parte pelo [PROMPT_CTX_COPILOT_REFINO](../work/done/PROMPT_CTX_COPILOT_REFINO.md) (premissa P9); contagem corrigida e resíduos nomeados por PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achados B25 e B104.

### [novo] DT-CTX-AI-CUSTO-SEM-DETECTOR-01 — excluir conversa apaga o trace, e com ele o único detector de geração queimada

- **Tipo:** Observabilidade de custo — consequência da interseção de duas decisões, que nenhuma delas isolada tornava visível.
- **O que NÃO é:** não é defeito de faturamento. Medido ponta a ponta em 2026-09-07: o consumo de IA é gravado no **fecho de cada chamada** por `srv/lib/ai/metering.js` em duas linhas — a rica em `AiConsumptionCounters` (period, operation, model) e o espelho mensal `aiTokens` em `ConsumptionCounters` —, e o extrato lê o espelho (`srv/lib/credit.js:282` percorre `ConsumptionCounters`; o peso `1/1000` do grupo `AI` está em `credit-weights.js:39`; a tela de Administração chama `getCreditStatement`). **`AiTraces` não participa de nenhum desses caminhos.** Apagar conversas não altera um número do extrato, e não invalida o cache de explicação: o trace do `explainFinding` grava `finding_ID` e **não** grava `conversation_ID`, então a exclusão por conversa nunca o alcança; o trace do chat grava `cacheKey` único por turno e nunca foi entrada de cache.
- **O que É:** `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01` (geração paga e perdida quando a persistência falha) declara como gatilho uma comparação sem instrumentação: `AiConsumptionCounters.calls` contra `COUNT(AiTraces)` do mesmo período — foi assim que se mediu "18 chamadas contra 16 traces em 2026-09". Com a conversa excluível pelo usuário, **uma exclusão legítima produz exatamente a mesma assinatura** de uma geração queimada. E a premissa **P5 do [PLAN_CTX_COPILOT_MANUTENCAO_CONVERSAS](../work/done/PLAN_CTX_COPILOT_MANUTENCAO_CONVERSAS.md)** — a onda que traz o botão Excluir — decide, por diretriz do operador, **não registrar a exclusão**; então não há de onde subtrair. O detector não fica impreciso: fica **inutilizável**, e em silêncio.
- **Alternativas quando isto for retomado:** (a) contador de turnos excluídos por período (uma métrica, não uma trilha — mais barato que auditoria e suficiente para o cálculo); (b) reabrir a P5 e registrar a exclusão no Audit Log (ADR-0018), que resolve isto de lambuja e é frente própria; (c) aceitar a perda e trocar o detector por instrumentação no ponto da falha (contador de `TurnoPerdido`), que é o mais direto e não depende de conversas.
- **Gatilho:** a execução da onda de **manutenção de conversas** (o botão Excluir chegar ao ar) **ou** a retomada da `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01` — o que vier primeiro. Enquanto o botão não existir, o detector antigo continua válido.
- **Gatilho DISPARADO em 2026-09-09** (o botão Excluir chegou ao ar) e a prioridade reavaliada com o operador, como a ETAPA 10 daquela onda exigia. **Direção escolhida: a alternativa (c)** — instrumentar o ponto da falha com um contador de `TurnoPerdido`.
- **Por quê (palavras do operador, 2026-09-09):** *"garantir a correta contagem de consumo de créditos tem prioridade alta, já armazenar conteúdo de conversas apagadas pelo usuário não é tão importante"*. A alternativa (c) é a única das três que serve a primeira metade sem pagar a segunda: ela **não depende de conversa nenhuma**, então nem a exclusão nem a P5 a alcançam. A (a) — contador de turnos excluídos — continua sendo sobre conversas; a (b) — reabrir a P5 e registrar a exclusão no Audit Log — foi **descartada**, porque o operador reafirmou duas vezes que a exclusão não deixa rastro.
- **Consequência de escopo:** com a (c), esta DT deixa de ser sobre o botão Excluir e passa a ser sobre instrumentar a falha de persistência — ou seja, ela se funde na `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01`, que é dona daquele ponto do código. Quem retomar aquela retoma esta junto.
- **Prioridade Média** — inalterada. O que a sustenta não é o extrato (que está correto e medido) e sim o dinheiro queimado sem ninguém ver: geração paga que a persistência perdeu. Sem o detector isso volta a acontecer em silêncio.
- **Origem:** pergunta do operador em 2026-09-07 ("o registro de consumo continua funcionando?"), medida ponta a ponta. O extrato continua; o detector é que não.

### [novo] ⚠️ PARCIAL DT-CTX-ONBOARDING-SEGUNDA-VISITA-01 — falta observar em tela a 2ª visita do assistente

- **Tipo:** Validação em tela pendente (o mecanismo está entregue e provado por leitura, bancada e artefato).
- **Resíduo:** ver, em navegador, o assistente numa segunda visita de um tenant já configurado — o passo 1 adotando a fonte existente sem `POST Sources`, o passo 2 com a área instalada pré-selecionada, a troca de área instalando a nova, e o passo 5 com o polling da primeira varredura emitindo `GET …/JobRuns?$top=1&…` a cada 5 s.
- **O que já está entregue:** a adoção da fonte existente e o casamento das candidatas (commit `4575a41`: `_loadCandidates`, `_ensureSource`, `_restoreInstalledContent`) e, na M6, o `onPackSelect` que descarta a matriz da área anterior, zera `/activated` e para o polling, com os casos TC-ONB-1 a TC-ONB-7 na bancada do shell e o `dist/` reconstruído e deployado.
- **Critério de aceite:** o roteiro e os outputs esperados estão em `DT-VALIDATION-RUNTIME-PENDING-14` (§25). Fechando aquela, esta fecha junto.
- **Prioridade Média** — o beco sem saída que a criou não existe mais; o que resta é a observação.
- **Origem:** investigação adversarial de 2026-09-07; mecanismo entregue em 2026-09-07 (`4575a41`) e completado pela M6 em 2026-09-11.

## §23 — Revisão de arquitetura do copiloto (PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO)

Primeira aplicação do [`REVIEW_GUIDE`](../process/REVIEW_GUIDE.md) sobre uma entrega em curso: 4 grupos de revisores percorreram o catálogo de 16 classes de discrepância sobre os 7 arquivos do perímetro, com céticos de ônus invertido. **26 achados, 20 confirmados e 6 refutados.** Dezesseis foram corrigidos dentro da própria entrega (prosa que contradizia o código, a janela pré-bundle do derivador de busca, o `catch` do diálogo de Desempenho, o `noDataText` de três estados, a validação local da norma §13, a `growing` da lista, a troca do filtro *contains* pelo do corpo comum, o R4 do `check-view-integrity` e três casos de bancada — um deles medindo o vácuo). Cada correção foi provada por mutação: **8 mutações, todas mordidas pelo caso certo**. O que sobra é o que não pertence a esta entrega.

### [rev] DT-CTX-COPILOT-HELPER-T-DUPLICADO-01 — o copiloto reimplementa o `t()` do corpo comum, com bundle cacheado

- **Tipo:** Duplicação com contraparte no corpo comum (classe D8) — a instância que o catálogo do `REVIEW_GUIDE` usa como exemplo da classe.
- **O que é:** `Copilot.controller.js` define `_t(sKey, aArgs)` devolvendo `this._oBundle ? this._oBundle.getText(...) : sKey`, com o bundle **guardado no `onInit`**. O corpo comum já oferece `t()` (`apps/shared/base-controller-core.js:133-136`), que **relê o modelo a cada chamada** e por isso nunca fica com um bundle vencido.
- **Por que importa, e por que não é cosmético:** é o cache que abre a janela pré-bundle — a mesma que produziu a regressão F5 desta onda (chave crua no `noDataText`) e o defeito irmão em `_derivarConversas` que a revisão achou (R10). Com o `t()` do core, `_oBundle` não existiria e as duas janelas fechariam por construção.
- **Por que ficou de fora:** são dezenas de call sites, e a onda de manutenção de conversas acrescenta mais `_t`. Trocar no meio de duas entregas espalharia o risco em vez de concentrá-lo.
- **Gatilho:** a ETAPA 0 da onda de manutenção de conversas pergunta ao operador se a migração entra ali (é a Diretiva 14 daquele PROMPT); senão, a próxima frente que tocar o controller.
- **Prioridade Baixa.**

### [rev] DT-CTX-UI-ENABLED-VS-VISIBLE-01 — a norma §6 manda esconder; a prática dos nove apps se divide

- **Tipo:** Conflito entre norma escrita e prática estabelecida — **compartilhado**, não do copiloto (classe D11).
- **O que é:** `mav-context-engine-shell/docs/qualidade-ui.md:135` (§6, *"A UI esconde, o backend barra"*) manda **esconder** a ação que o papel do usuário não permite. Os nove apps do shell não fazem uma coisa só:
  - **ctx-copilot** desabilita sem exceção — `apps/ctx-copilot/webapp/view/Copilot.view.xml:101`, `:108`, `:297`, `:595`, `:707` e `:744`, todos em `enabled` ligado a `ui>/canUseAi`; a única ligação de `visible` a escopo (`:325`) é a do aviso que aparece **quando falta** o escopo;
  - **ctx-matrices** esconde (22 ligações de `visible`, nenhuma de `enabled`);
  - **ctx-runs** e **ctx-sources** escondem, mas **pelo manifest** Fiori Elements e não pela view — `apps/ctx-runs/webapp/manifest.json:448` e `:486`; `apps/ctx-sources/webapp/manifest.json:239`, `:254`, `:290`, `:297`, `:304`, `:311`, `:354`, `:362`, `:370`, `:401`, `:408`, `:432` e `:439`, todas `"visible": "{= ${perm>/isAdmin} }"`;
  - **ctx-admin** (5 `visible` / 3 `enabled`) e **ctx-notify** (2/2) misturam as duas formas;
  - **ctx-rules** — ✅ **decidido e aplicado em 2026-09-17** pela E3a: ação de escrita se esconde por papel, `enabled`/`editable` ficam para ESTADO (modo de edição, seleção). A única ligação de `enabled` a papel (`btnRunDryRun`, no `DryRunSection`) virou `visible`; as cinco a `page>/canEditContent`/`canEditOperational` ficam, porque embutem papel, conteúdo managed **e** modo de edição — campo de formulário em leitura mostra o valor desabilitado, e escondê-lo esconderia o dado. A DT **segue aberta** para os demais apps;
  - **ctx-launchpad** e **ctx-onboarding** não amarram controle nenhum a papel.
  
  Os pares são a contagem, por app, das ligações presas a **papel/escopo** (laço do achado B100). Contar **todas** as ligações `visible`/`enabled` das views dá outros números (medido em 2026-09-11: matrices 42/14, onboarding 39/4, rules 24/8, admin 16/4, copilot 16/8, notify 14/8) — os dois critérios não se misturam.
- **A instância isolada do ctx-rules:** `Simular` é a única ação do app presa a papel por `enabled` — `apps/ctx-rules/webapp/view/fragments/DryRunSection.fragment.xml:104` (botão `btnRunDryRun`, aberto em `:99`), sem comentário que declare a exceção —, enquanto as outras nove ações do mesmo app usam `visible` (`RuleObjectPage.view.xml:44`, `:62`, `:68`, `:77`, `:146`, `:488`, `:520`; `RulesList.view.xml:174`, `:191`).
- **Por que não se corrige num app só:** alinhar só um app o deixa diferente dos oito irmãos e a norma continua desobedecida em toda parte. É decisão do operador: **alinhar os apps à norma, ou a norma à prática.** O que não vale é corrigir em silêncio o app mais novo.
- **Argumento que a decisão precisa pesar:** esconder some com a pista de que a ação existe (quem não tem o papel não sabe o que pedir); desabilitar mostra a ação e não explica por quê. A saída que os dois lados admitem é desabilitar **com tooltip dizendo qual papel falta**.
- **Gatilho:** a decisão do operador registrada nesta entrada, **ou** o primeiro commit que toque a norma — `git -C mav-context-engine-shell log --since=2026-09-11 --oneline -- docs/qualidade-ui.md` devolver linha.
- **Conferência da foto, em minutos:** `grep -rn "canUseAi" apps/ctx-copilot/webapp/view` (**8** linhas: 6 `enabled` — :101, :108, :297, :595, :707, :744 —, 1 `visible` em :325 e 1 `type=` em :794) e `grep -rn "perm>/isAdmin" apps/ctx-runs/webapp/manifest.json apps/ctx-sources/webapp/manifest.json` (2 e 13), no `mav-context-engine-shell`.
- **Prioridade Baixa** — inalterada: nenhuma ação fica acessível a quem não tem o papel (o serviço barra em `srv/service.cds:29`); o que está em jogo é a consistência da norma com o código.
- **Origem:** revisão de arquitetura do copiloto (§23, `PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO`); foto por app medida em `PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO`, achados B100 e B133.

### [medição] DT-CTX-AI-TITULO-LATENCIA-AB-01 — a latência do 1º turno com título gerado nunca foi comparada à MESMA pergunta sem título `[⏸️ represada]`

- **Tipo:** Medição de runtime adiada por decisão do operador em 2026-09-10. **Não** é validação pendente de entrega e **não** bloqueia arquivamento: o título gerado e a bifurcação foram observados em tela e no banco do DEV, e a validação de runtime das duas entregas fechou ([RESOLVIDA §36](../work/done/DIVIDA_TECNICA_RESOLVIDA.md)). O que falta é a prova **estrita** de que a geração do título ficou fora do caminho crítico do turno, a Diretiva 8 do [PROMPT_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO](../work/done/PROMPT_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO.md).
- **O que foi medido, e por que não basta:** a fase `depois` da sonda `scripts/probe-copilot-titulo-runtime.js` (2026-09-10) reprovou o **E7 pelo proxy**. O 1º turno da conversa bifurcada levou **8.075 ms**; o proxy aceita até o máximo (4.776 ms) ou 1,5× a mediana (6.005 ms) dos quatro 1ºs turnos anteriores ao título na mesma vista `inventory`. Um diagnóstico somente-leitura no droplet, logo em seguida, leu o 1º turno de cada conversa do tenant (`AiMessages.seq = 2` e o trace dele) e explica a reprovação sem provar a ausência de regressão:
  - **O proxy agrupa pela vista do planner, e a latência acompanha o tamanho da resposta.** A bifurcada gerou **304** tokens de saída; o maior do grupo `inventory` gerou 203. Em milissegundos por token de saída ela dá **26,6**, dentro da faixa das respostas de 200 tokens ou mais da amostra (13,2 a 28,6).
  - **O controle natural que o tenant tem ficou dentro da faixa.** A conversa criada às 04:57Z pagou geração de título, não é bifurcada e é da mesma vista: **4.258 ms** para 90 tokens de saída, contra 2.526–4.776 ms dos 1ºs turnos `inventory` anteriores ao título.
  - **A bifurcada soma dois custos que o grupo não tem:** o bloco herdado no prompt (4.970 tokens de entrada, contra 4.237–4.383 no grupo) e a resposta mais longa.
- **Por que não se fez agora:** o A/B estrito exige desligar `AI_CHAT_TITLE_GENERATED`, reiniciar o `mav-ctx-srv`, repetir a mesma pergunta no mesmo sistema e religar a flag. Com uma pergunta de cada lado, o resultado ainda seria ruído de LLM. Decisão do operador, 2026-09-10: *"aparentemente tudo está funcionando, esse teste tem esforço alto e terá que ser refeito de qualquer forma no fim do desenvolvimento do sistema"*.
- **Receita para quando o gatilho disparar:** o passo A6 do roteiro em `docs/work/anexos/PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO/roteiro-sessao-de-tela.md`, com a sonda recebendo `PROBE_CONV_CONTROLE`. Duas mudanças em relação ao roteiro de hoje: **pelo menos cinco perguntas de cada lado**, e comparação por **milissegundos por token de saída**, não por `durationMs` cru. O mesmo passo observa em tela o fallback que o PLAN §9.8 pedia: com a flag desligada, o título da conversa é a própria pergunta truncada. O proxy por vista da sonda precisa da mesma normalização antes de voltar a ser critério; do jeito que está, ele reprova toda resposta longa.
- **Gatilho:** **evento datado** — abertura do [gate final e handoff](../ROTEIRO_IMPLEMENTACAO.md#7-gate-final-e-handoff) do ROTEIRO (§7), que é o "fim do desenvolvimento" da decisão do operador. Conferência: o estado de execução registrado no ROTEIRO §7.
- **Prioridade Baixa** — os dois sinais de runtime disponíveis apontam para fora do caminho crítico, e o que falta é a comparação controlada.
- **Origem:** passo A6 do roteiro da sessão de tela de 2026-09-10, o elo 7 estrito da cadeia do [PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO](../work/done/PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO.md) §5.2.

### [novo] DT-CTX-AI-ORFAS-PREEXISTENTES-01 — o tenant DEV tem 6 mensagens/traces órfãos do defeito `LIMPA`, e cada um envenena a UNIQUE global

- **Tipo:** Resíduo de dado, deixado por um defeito **já corrigido**. Não é regressão: é o que o defeito produziu enquanto vigorou.
- **Medido em 2026-09-08** (probe somente-leitura no droplet `mav-ctx-srv`, tenant `90ea880a-45db-4c36-a2c9-59634e2e9715`): `conversas=13 · mensagens=46 (órfãs: 4) · traces=25 (órfãs: 2)`. Órfã = `conversation_ID` apontando para uma conversa que não existe mais.
- **Re-medido em 2026-09-09**, depois de o operador **excluir uma conversa de verdade** pela tela nova: `conversas=13 · mensagens=48 (órfãs: 4) · traces=26 (órfãs: 2)`. Os totais subiram (conversa nova, turnos novos); as **órfãs não se mexeram**. É a prova de campo, e não só de suíte, de que a exclusão atômica não vaza filho — e a razão de este resíduo ser um número fechado, que só uma varredura reduz.
- **Como nasceram:** as três arestas de escopo de `AiConversations` estavam classificadas como `LIMPA`, e `LIMPA` **apaga** o filho. Excluir um Sistema, Conector ou Matriz apagava as conversas daquele escopo e deixava as mensagens e os traces delas pendurados. A onda de manutenção de conversas trocou as três para o modo `ANULA`: **o produto não produz mais órfãs** (provado por `TC-MAN-6` mais a mutação que devolve a aresta para `LIMPA`), e a exclusão nova é atômica (`TC-MAN-3/4`).
- **Por que não é cosmético — o que o reenvio custa:** a UNIQUE de `clientTurnId` é **global no tenant**, sem `conversation` na chave (`db/schema.cds:1136`, `@assert.unique.turno: [ clientTurnId ]`). Com a conversa apagada e a mensagem órfã de pé, `arbitrarClientTurnId` acha a mensagem e **não** acha a conversa, e devolve `estado: 'novo'` (`srv/ai-service.js:829`): o turno roda inteiro. Sendo a 1ª pergunta, ele nasce como conversa nova e paga **até quatro gerações** — plano (`:1147`), retentativa do plano (`:1156`), título (`:1120`) e resposta (`:1235`) — e só então colide no INSERT da tx2. A colisão não é das modeladas (nem `turno` nem `ordem` estão tomadas), então o servidor loga e relança: **500** (`:1459-1463`). O usuário é cobrado por até quatro gerações para receber um erro.
- **Correção:** varredura de limpeza, na ordem `AiMessages → AiTraces`, apagando as linhas cujo `conversation_ID` não existe em `AiConversations`. **Não** precisa de janela de manutenção (nada as lê), mas precisa rodar por tenant. O probe usado na medição serve de instrumento — ele já enumera as órfãs.
- **Antes de limpar, medir de novo:** o número pode ter mudado, e a contagem faz parte do registro de fechamento.
- **Gatilho:** a próxima frente que tocar retenção ou a camada de IA; ou um relato de 500 em reenvio. **Conferência:** o probe somente-leitura conta, por tenant, as linhas de `AiMessages` e `AiTraces` cujo `conversation_ID` não tem correspondente em `AiConversations` — a DT fecha quando ele devolver 0 nas duas.
- **Prioridade Média** — mantida. O dano é raro (exige reenvio com o `clientTurnId` exato de uma mensagem órfã) e é caro quando acontece: até quatro gerações pagas e um 500 que o usuário não tem como diagnosticar.
- **Origem:** elo 3 da cadeia de observação do `PROMPT_CTX_COPILOT_MANUTENCAO_CONVERSAS`, medido contra o DEV real em vez de deduzido do código; [PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO](../work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md), achado A87.

### [rev] DT-CTX-FRONT-FORMATADORES-SEM-DONO-01 — formatador de número e de data sem dono no corpo comum, contado por PAPEL

- **Tipo:** Duplicação app↔app de formatador sem dono no corpo comum.
- **O critério é o PAPEL, não o nome** — contar por nome esconde as cópias que fazem a mesma coisa com outro nome, e "apagar as três" deixaria divergência viva.
- **Medido (2026-09-11, `apps/*/webapp` sem `shared/` e `dist/`):**
  - **Número (3):** `_num` em `ctx-admin/controller/Admin.controller.js:536`, `ctx-copilot/controller/Copilot.controller.js:1926` e `ctx-notify/controller/Settings.controller.js:534`. Os dois primeiros devolvem `"–"` para `null`/`undefined`/`""`; o do `ctx-notify` é `Number(iValue).toLocaleString()` cru — devolve **`"0"` para `null`** e **`"NaN"` para `undefined`**. A divergência que a classe prevê já aconteceu: a sentinela alcançou dois dos três.
  - **Data/hora (3):** `_dateTime` em `Admin.controller.js:542`, `Copilot.controller.js:1938` e `Settings.controller.js:538`.
  - **Data, mesmo papel e outro nome (3):** `fmtDate` em `ctx-matrices/webapp/model/Lifecycle.js:29-33` (via `DateFormat` de `:27`), `dateTime` em `ctx-rules/webapp/model/formatter.js:122-129` (normaliza milissegundos em `:126`) e `_date` em `Copilot.controller.js:1932-1936`. Divergem entre si no caso ilegível — `String(valor)`, `""` e `String(valor)` — e no renderizador (`DateFormat` medium × `toLocaleDateString`).
- **O que NÃO é:** não é o caso do `_t` (4 cópias). Esse tem contraparte no corpo comum (`t()`), está catalogado, e a diferença é deliberada — o `_t` local cacheia o bundle, o `t()` do core relê o modelo a cada chamada; quem trata disso é a `DT-CTX-COPILOT-HELPER-T-DUPLICADO-01`.
- **Correção:** promover `num` e `dateTime` ao `apps/shared/base-controller-core.js` pela **união das defesas**, como manda o cabeçalho do próprio corpo comum — hoje o core não tem formatador nenhum (`grep "toLocaleString\|DateFormat" apps/shared/base-controller-core.js` → 0) — e apagar as cópias **pelo papel**, as três de data com outro nome incluídas. O `tools/check-shared.js` compara só `controller/BaseController.js` (`:111`, `:241`, `:247`) e por isso não vê nenhuma delas.
- **Gatilho e critério de aceite (conferível):** a próxima frente que tocar `ctx-notify`, `ctx-admin`, `ctx-matrices` ou `ctx-rules`; ou um relato de número exibido como `"NaN"`. Fecha quando `grep -rn "_num: function\|_dateTime: function\|fmtDate\|dateTime: function\|_date: function" apps --include=*.js` (sem `shared/` e `dist/`) devolver **0** — o comando tem de casar também os três de data com outro nome, que são o ponto desta DT — e `num`/`dateTime` existirem em `apps/shared/base-controller-core.js`.
- **Prioridade 🟢 Baixa** — inalterada: a divergência só aparece em valor ausente, e não há relato de `"NaN"` em tela.
- **Origem:** revisão de arquitetura do copiloto ([PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO](../work/done/PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md), 2026-09-07); critério trocado de nome para papel por PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado B101.

### [rev] DT-CTX-COPILOT-NORMAS-UI-RESIDUO-01 — quatro desvios de `qualidade-ui` no copiloto que mudam layout

- **Tipo:** Conformidade de norma com efeito visual — decisão de layout, não defeito de comportamento.
- **Itens medidos (2026-09-07):** (a) **§16** — a barra de escopo monta dois pares rótulo-campo em `VBox` (`Copilot.view.xml:262-296`), e a norma exige `SimpleForm`, nomeando o próprio copiloto como o caso que a originou; (b) **§18** — chaves fora do vocabulário de prefixos (`scopeSystem`, `scopeSource`, `conversationsNoMatch`, `statsTurns`…`statsTruncated`); (c) **§19** — recuo horizontal por bloco (`stripConversationsTruncated` com `sapUiTinyMargin`) numa coluna cuja lista não tem recuo; (d) o botão de criar é `Transparent` onde a referência (`sentinel-shell`) e o vizinho `ctx-matrices` usam `Emphasized`, sem decisão declarada. Some-se a falta de `OverflowToolbarLayoutData` na `statsBar` do `StatsDialog` (a `masterBar` ganhou a sua nesta entrega).
- **Por que não fechou com a onda:** o operador observou os **seis elos de tela** em 2026-09-07 e aprovou todos, mas eles medem COMPORTAMENTO — dois seletores, cascata, escopo congelado, `+`/busca sem rede, Desempenho lendo uma vez. Um layout fora da norma passa por todos eles sem tocar em nada. Mexer nos quatro é mudança de floorplan, e a norma §20 do próprio shell exige smoke renderizado **da mudança**, não da tela que já está no ar.
- **Gatilho:** a próxima frente que mexer no layout do copiloto — não vale ajustar os quatro sem observar o resultado.
- **Prioridade Baixa.**

### [rev] DT-CTX-FRONT-PREMISSAS-DE-FRAMEWORK-SEM-ANCORA-01 — sete premissas sobre o UI5 sem âncora no repositório nem na referência

- **Tipo:** Premissa de framework usada como argumento de desenho (classe D2 do `REVIEW_GUIDE`).
- **As sete (medidas em 2026-09-11 no `mav-context-engine-shell`), cada uma com a fonte que NÃO a decide:**
  1. **`nextStep()` anda a partir do passo visível** — `apps/ctx-onboarding/webapp/controller/Wizard.controller.js:236-255`: `_advance` mede o avanço por `getProgressStep()` (:239, :248) enquanto `_syncStepIndex` (:197-209, :218-221) registra que o passo corrente fica ATRÁS do progresso; o próprio comentário de :243 diz "em algumas versões `nextStep()` só anda se…". O `sap.m.d.ts` 1.120.43 (:162886) só diz "moves one step further", não há fonte do `sap.m.Wizard` na cópia (nem `node_modules`, nem cache `~/.ui5`) e a bancada não chama `_advance`.
  2. **"Com o teto igual ao tamanho exato, o UI5 perde o último item"** — `apps/ctx-onboarding/webapp/model/models.js:151-152`, aplicada em :175, e repetida em `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js:432` e `:794` (`setSizeLimit(Math.max(available.length, 100) + 1)`). O `sap.ui.core.d.ts:56765-56773` diz o contrário ao pé da letra ("maximum number of entries which are used for list bindings"). O `+1` é inofensivo: não há correção de código pendente.
  3. **Com `forceSelection="false"`, `setSelectedKey("")` "não procura item nenhum"** — por isso o código usa `setSelectedItem(oVazio)` em `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js:211-220`, com as gêmeas em `controller/RulesList.controller.js:373-382` e `view/fragments/CreateRuleDialog.fragment.xml:84-88`. O `sap.m.d.ts:104566-104572` só declara "Sets property selectedKey", e a bancada nunca roda o ramo (H31).
  4. **O Fiori Elements resolve o `press` no clique** (`FPMHelper-dbg.js:34`, `:53-75`) — sustenta a emulação de clique de `tools/test-verbos-runtime.js:18-28` e o caso "botão mudo com suíte verde" (H28), com âncora apenas no runtime servido, fora do repositório (`apps/ctx-sources/webapp/ext/controller/SystemsListExt.js:25`).
  5. **O Fiori Elements só renderiza ação em três galhos do manifest** — `tools/check-verbos.js:31-33` (:151-169). Esta premissa está DENTRO de uma guarda: se o FE renderizar noutro galho, ela reprova o certo; se deixar de renderizar num dos três, aprova botão ausente. `controlConfiguration` não aparece em nenhum `.d.ts` do `sap.fe`.
  6. **"A semântica REAL de `setSelectedKey` nos TRÊS ramos"** — o dublê de ComboBox de `tools/test-verbos-runtime.js:2438-2476` (e `:4974-4976`), de onde dependem CP20-22 e a sentinela; `apps/ctx-runs/webapp/ext/ExtractionActions.js:119-122` usa a mesma premissa. Se o UI5 servido divergir, o CP22 mede o dublê.
  7. **`invoke()` substituiu `execute()` nas versões novas** — `apps/ctx-runs/webapp/ext/ExtractionActions.js:56`, com a escolha feita em runtime em :67 (`typeof oOperation.invoke === "function" ? invoke() : execute()`), enquanto `apps/ctx-notify/webapp/controller/Settings.controller.js:507` chama `execute()` sempre. O `.d.ts` da referência só declara `execute` no `ODataContextBinding` V4, e as duas mutações sobrevivem — ML5a (só `execute()`) e ML5b (só `invoke()`) —, porque nenhum caso da bancada exercita qualquer um dos ramos.
- **A raiz comum:** a versão de UI5 servida não é fixada em lugar nenhum — o `index.html` carrega `/resources/sap-ui-core.js`, o `ui5.yaml` não declara `framework` e os manifestos pedem `minUI5Version 1.136.0`, enquanto o único `.d.ts` disponível na cópia é o `@sapui5/types 1.120.43` do `sentinel-shell`. Nenhuma das sete se decide por leitura: todas exigem o runtime.
- **Consequência já observável, sem decidir premissa nenhuma:** os dois únicos invocadores de action unbound V4 divergem no que mandam ao backend — o do `ctx-runs` omite parâmetro vazio/nulo (`ExtractionActions.js:59-72`) e prefere `invoke()`; o do `ctx-notify` manda todo parâmetro e chama `execute()` (`Settings.controller.js:502-511`). Unificá-los num invocador único do corpo comum depende de saber qual ramo é o certo, que é a premissa 7.
- **Como fechar (uma olhada por premissa, não um roteiro):** abrir os apps com o UI5 efetivamente servido e decidir cada uma; o desfecho preferível, onde couber, é trocar a premissa por declaração explícita — foi o que já se fez com a ordem de recolhimento da `OverflowToolbar`, resolvida por `OverflowToolbarLayoutData priority="NeverOverflow"`.
- **Critério de aceite (conferível):** cada premissa sai deste registro quando o comentário que a carrega passar a **citar a versão e o arquivo do UI5 servido** que a decidiram, **ou** quando o desenho mudar. (Medido em 2026-09-11: o rótulo `HIPÓTESE` existe em um único ponto do shell — `apps/ctx-copilot/webapp/view/fragments/StatsDialog.fragment.xml:36` — e nenhuma das sete o carrega; por isso a prova é a citação da versão, não a perda do rótulo.) Para as que viraram asserção de bancada ou de guarda (4, 5, 6 e 7), a prova é executável: hoje `ML5a` e `ML5b` sobrevivem em `tools/test-verbos-runtime.js`; depois de fechado, pelo menos uma das duas TEM de reprovar.
- **Gatilho:** a próxima sessão de navegador em qualquer um dos apps citados; e, para a premissa 5, qualquer frente que endureça `tools/check-verbos.js` — endurecer antes de medir cimenta o erro nos dois sentidos.
- **Prioridade Baixa** — mantida: a revisão classificou seis das sete como Baixa e só a premissa 1 (`_advance`) como Média, por ter porta em tela; isso não muda o custo de fechar, que é uma olhada por premissa.
- **Origem:** §23 — revisão de arquitetura do copiloto (`PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO`); perímetro remedido e texto reescrito por [PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO](../work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md), achados B7, B69, B70, B71, B72, B73, B74 e B123 (2026-09-11).

### [rev] DT-CTX-BANCADA-RETORNO-DESCARTADO-01 — nove pontos da bancada onde um verbo renomeado passaria calado

- **Tipo:** Ponto cego de bancada, da mesma classe do defeito **já corrigido** na entrega que a originou (o CP16 invocava `onStatsExpand`, handler que o redesenho apagou, e descartava o relato de ausência — a guarda de `canUseAi` do `onOpenStats` ficava com cobertura zero, com a suíte verde).
- **Medido (2026-09-11):** `clicarChat` devolve `["o módulo não expõe '<nome>'"]` quando o handler falta, e **9 dos 78** `await clicarChat(` de `tools/test-verbos-runtime.js` descartam esse retorno — linhas **3351, 3416, 3494, 3505, 3571, 3592, 3812, 3826 e 3903** (`grep -c "await clicarChat("` → 78; `grep -c "^[[:space:]]*await clicarChat("` → 9). Cada uma é um lugar onde renomear um verbo do controller não acusa nada.
- **Junto, também medido:** nenhum dos dois runners tem **contador anti-vacuidade** comparado com piso — `tools/test-scope-filter.js:196` imprime só `"OK — nenhum caso falhou"` e o `test-verbos-runtime` imprime a tabulação sem compará-la —, então um caso inteiro pode desaparecer sem sinal.
- **Não re-medido:** se algum caso exercita a tolerância a `null`/`undefined` do `texto()` (`apps/ctx-copilot/webapp/service/scope-filter.js:83-85`), que o cabeçalho do módulo declara como a defesa central. O que se sabe é que `tools/test-verbos-runtime.js` **carrega** o módulo (`require` em `:2113`, injetado no mapa de módulos em `:2666`) e que `tools/test-scope-filter.js:37` também o carrega e exercita o contrato exportado — o que não foi medido é se **algum caso** passa `null`/`undefined` pelo eixo.
- **Correção:** varrer os **nove** call sites decidindo caso a caso se o descarte é intencional; piso de casos nos dois runners; um caso que passe `null`/`undefined` pelo eixo, para cobrir `texto()`. E a regra em `standards/testing.md`: todo `clicar*` COLETA o retorno, porque é ele que denuncia handler renomeado.
- **Gatilho e critério de aceite (conferível):** a próxima frente que tocar `tools/test-verbos-runtime.js`. Fecha quando `grep -c "^[[:space:]]*await clicarChat(" tools/test-verbos-runtime.js` devolver **0** e cada runner falhar ao perder um caso (piso).
- **Prioridade 🟠 Média** — inalterada: é o mecanismo que já deixou um caso medir o vácuo por uma entrega inteira.
- **Origem:** revisão de arquitetura do copiloto ([PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO](../work/done/PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md), 2026-09-07); contagem re-medida por PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado B97.

### [rev] DT-CTX-COPILOT-CAMPOS-SEM-LEITOR-01 — dois campos do modelo escritos e nunca lidos

- **Tipo:** Estado sem consumidor (classe D9).
- **Medido (2026-09-11, `apps/ctx-copilot/webapp/`):**
  - **A `key` de cada bolha** — `proximaChave()` (`controller/Copilot.controller.js:139`) preenche `key` nos quatro construtores de turno (`:1293`, `:1318`, `:1343`, `:1392`), e nenhum binding da view lê essa propriedade: os únicos `key` de `view/Copilot.view.xml` são de `core:Item` e `core:CustomData` (`:306`, `:434`, `:655`, `:657`, `:677`, `:679`), que são outros controles.
  - **`matrixId` na linha mapeada de conversa** (`:842`) — o único leitor de `matrixId` é `_escopoTexto` (`:1840`), e ele recebe a linha **crua do servidor** (`:843` passa o argumento do `map`), não a mapeada. O campo copiado para o modelo não tem consumidor.
- **Por que importa:** estado que ninguém lê é convite a alguém ler errado depois — e um dos dois é um `id` sem nome ao lado de campos que a tela de fato consome.
- **Correção:** remover os dois.
- **Gatilho e critério de aceite (conferível):** a próxima frente no copiloto. Fecha quando `grep -n "key: proximaChave()" apps/ctx-copilot/webapp/controller/Copilot.controller.js` devolver **0** e `grep -n "matrixId" apps/ctx-copilot/webapp/controller/Copilot.controller.js` devolver só a linha de leitura de `_escopoTexto`.
- **Prioridade 🟢 Baixa** — inalterada.
- **Origem:** revisão de arquitetura do copiloto ([PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO](../work/done/PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md), 2026-09-08); reduzida aos dois campos que se reproduzem por PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achados B98 e B99.

## §21 — Navegação dos apps Fiori Elements (conserto em operação)

Resíduo do conserto de 2026-09-04 no `mav-context-engine-shell`: as três visões secundárias do `ctx-runs` (Achados, Notificações, Extrações) levavam a uma página de erro sem saída (`Invalid resource path "MainService.achados"`, 404), e a Object Page não tinha volta para a lista. As duas causas foram corrigidas — `bindingContextPattern: ""` nos alvos de List Report dos dois apps Fiori Elements e seta de voltar por rota-pai na moldura —, com duas guardas novas (`tools/check-fe-routing.js`, `tools/test-navegacao-fe.js`) na cadeia do `npm run lint`. Sobram estes dois itens.

### [conserto] DT-VALIDATION-RUNTIME-PENDING-10 — o conserto da navegação do ctx-runs não foi observado em navegador

- **Tipo:** Validação de runtime pendente (ato do operador).
- **Precondições:**
  1. **Papel:** usuário com `Viewer` no backend — as três listas são `@(restrict: [{ grant: 'READ', to: 'Viewer' }])` em `srv/service.cds:124` (Findings), `:129` (Notifications) e `:164` (Extractions).
  2. **Dados:** pelo menos **um achado, uma notificação e uma extração** no tenant. Conferir antes, na mesma sessão: `GET /odata/v4/main/Findings?$top=1`, `.../Notifications?$top=1` e `.../Extractions?$top=1` devolverem `value` com uma linha. **Sem essa conferência, lista vazia não se distingue de defeito** — que é justamente o que esta DT quer observar.
  3. **Superfícies:** o approuter por assinante (RUNBOOK §8.2, `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md:695`) e o Work Zone do assinante com o canal atribuído ao site e o papel `~mavctxengine_mavctxengine.role.viewer` (RUNBOOK §8.3, `:713`, Passos 3 e 4).
- **Comando exato:** abrir `https://<host-do-approuter>/ctx-runs/index.html`, clicar em **Achados**, **Notificações** e **Extrações** (`apps/ctx-runs/webapp/i18n/i18n.properties:23-25`); depois abrir um item de cada lista e clicar na seta de voltar do cabeçalho; por fim colar direto a URL de um item (`.../ctx-runs/index.html#Findings(ID=<uuid>)`) numa aba nova. Repetir o mesmo roteiro pela superfície Work Zone (tile do launchpad do assinante).
- **Output esperado:** as três listas ABREM (nada de página de erro) e trazem ao menos a linha da precondição 2; na aba Rede **não** existe `GET .../odata/v4/main/achados|notificacoes|extracoes` — `achados` e os irmãos são apelido de rota (`apps/ctx-runs/webapp/manifest.json:217`, com o alvo real em `:222` e a ação de navegação em `:272`), não entity set; a seta aparece na Object Page, não aparece nas listas, e leva à lista **da mesma família** (achado → Achados); no link direto a seta já nasce acesa. No Work Zone, a barra do app **não** é a nossa (uma barra só) e o voltar é o do launchpad.
- **Bloqueador:** o conserto foi provado por leitura da fonte do UI5 1.136.21, pelas guardas executáveis (`tools/check-fe-routing.js`, `tools/test-navegacao-fe.js`) e pelo artefato buildado (`dist/Component-preload.js` e `.mtar` contêm a chave e a seta) — mas nenhuma das duas superfícies foi aberta em navegador, e a superfície federada segue sem observação de runtime desde o início do produto.
- **Nota de ID:** o sufixo `-03` nomeia duas dívidas já fechadas na RESOLVIDA; o `grep` de conferência do fechamento (`DT_GUIDE` §8) só vale com o ID inteiro, `DT-VALIDATION-RUNTIME-PENDING-10`.
- **Prioridade Média.**
- **Origem:** conserto do `ctx-runs` em 2026-09-04 (404 nas visões secundárias e ausência de volta na Object Page); precondições acrescentadas por `PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO`, achado A112.

### [conserto] DT-CTX-SOURCES-HASH-SYSTEMS-01 — no ctx-sources o voltar do NAVEGADOR não retorna à lista de Sistemas

- **Tipo:** Defeito de navegação (desenho de rota), com conserto conhecido e call sites a acompanhar.
- **Sintoma:** no `ctx-sources`, abrir um sistema e apertar o **voltar do navegador** não devolve à lista de Sistemas. A seta da moldura (entregue no mesmo conserto) funciona; o botão do navegador, não.
- **Causa (medida no `RouterProxy` real do UI5 1.136.21):** o padrão da rota da lista é `Systems:?query:` — o MESMO nome do entity set da Object Page (`Systems({key}):?query:`). O `extractEntitySetsFromHash` corta no `(` e devolve a chave `Systems` para os dois hashes; o `_pushNewState` então trata a ida lista→objeto como troca lateral e **substitui** a entrada em vez de empilhar. Medido: `Systems` → `replace`; o apelido do `ctx-runs` (`achados` → `Findings(...)`) → `append`.
- **Impacto / Risco:** baixo e local à navegação do app; nenhum dado é afetado. O `bindingContextPattern: ""` acrescentado no mesmo conserto já matou o efeito colateral mais caro (a página pedia a coleção `/Systems` inteira como se fosse um objeto).
- **O que precisa ser feito:** trocar `"Systems:?query:"` por um apelido que não colida (por exemplo `"sistemas:?query:"`) em `apps/ctx-sources/webapp/manifest.json`, **junto** com os quatro lugares que cravam o hash antigo — `webapp/ext/controller/SystemsListExt.js`, `webapp/ext/controller/SourcesListExt.js`, `tools/test-nav.js` e `tools/test-verbos-runtime.js`. Ficou de fora do conserto de 2026-09-04 por ser mudança de desenho num app que não era o do defeito relatado.
- **Prioridade Baixa.**
- **Origem:** achado da revisão adversarial do conserto do `ctx-runs`, 2026-09-04. Regra em [standards/pitfalls.md §5.7](../standards/pitfalls.md).

---

## §24 — Afinidade de conector por regra (PROMPT_CTX_AFINIDADE_CONECTOR_POR_REGRA)

Entrega de 2026-09-10: `Rules.connectorType` passou a ser a sede canônica da afinidade de conector (a matriz é a área), com filtro por entrada no classificador, guarda de vínculo `rule_connector_mismatch`, `connectorType` por regra no catálogo de packs e o campo "Fonte de dados" no app `ctx-rules`. Em 2026-09-16, o operador confirmou B1–B8; o contrato HTTP 403 foi observado e o dry-run passou a selecionar sistema/fonte com histórico e janela, espelhando a afinidade do motor. O fechamento e as provas estão no histórico resolvido §52.

### [IA] DT-COPILOT-AFINIDADE-POR-REGRA-1 — a nota de incompatibilidade do copiloto só enxerga o nível da matriz

- **Tipo:** Ponto cego de contexto (o mecanismo existe e está certo; falta o segundo nível).
- **O que acontece:** `inventory_scope_axes_incompatible` só é emitida quando o tipo da FONTE e o tipo da MATRIZ do recorte são ambos conhecidos e diferem — a condição literal é `tipoDaFonte && tipoDaMatriz && tipoDaFonte !== tipoDaMatriz` (`srv/lib/ai/context-builder-scoped.js:981`, nota montada em `:983`). Uma matriz **sem tipo próprio** que contenha só regras de um conector é igualmente muda numa fonte de outro tipo, e nesse caso nenhuma nota é emitida: o contexto entrega as duas listas como se o par fosse operante, e o modelo responde com convicção sobre um recorte que jamais produz achado.
- **Por que não foi corrigido aqui:** a decisão é do dono do copiloto, não da frente de afinidade — acrescentar um nível muda o que o modelo recebe no prompt de chat (`chat-scoped`, hoje `v2`, `srv/ai-service.js:110`). E o cálculo não é o mesmo: exige ler o snapshot publicado da matriz e verificar se **alguma** entrada é compatível com o tipo da fonte, com a mesma tolerância a NULL dos dois lados que o motor aplica.
- **Sintoma que o denunciaria:** o usuário pergunta "por que esta matriz não acha nada nesta fonte?" e recebe uma resposta sobre o cadastro, não sobre a afinidade.
- **Critério de aceite:** com fonte de um tipo e matriz **sem** `connectorType` cujas regras são todas de outro conector, `buildScopedContext` emite `inventory_scope_axes_incompatible` — caso próprio na bancada do copiloto mais a mutação que remove o segundo nível e derruba esse caso. Saem junto as **cinco** citações de `chat-scoped.v1` no mesmo arquivo — `srv/lib/ai/context-builder-scoped.js:63`, `:124`, `:978`, `:1144` e `:1375` —, que precisam nomear a versão vigente.
- **Prioridade Baixa** — mantida.
- **Origem:** revisão adversarial multi-lente de 2026-09-09 (lente `contrato-snapshot`; sobreviveu a 1 de 2 verificadores — registrada como dívida em vez de corrigida por isso, e por ser de outro subsistema); [PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO](../work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md), achado A85.

### [tela] DT-CTX-RULES-CAPSREADY-RESET-01 — navegar entre regras trava os campos de conteúdo em leitura

- **Tipo:** Regressão de estado de tela (uma flag de **view** é zerada pelo estado da **regra**).
- **O que acontece:** na página de uma regra, `capsReady` tem um único escritor de `true` — o callback de `backend.capabilities()` dentro do `onInit` (`ctx-rules/webapp/controller/RuleObjectPage.controller.js:68`). O `_emptyPageState()` traz `capsReady: false` (`:112`), e `_onRouteMatched` (`:263`) chama `setData(this._emptyPageState())` a cada navegação. O alvo de rota tem id fixo no `manifest.json`, então a view é reaproveitada e o `onInit` **não** roda de novo. Da segunda regra aberta em diante a flag fica `false` para sempre, `_recomputeEditability` (`:745`) derruba `canEditContent`, e os **oito** campos de conteúdo que a view liga a ele ficam travados em leitura — sem mensagem nenhuma. O mesmo vale para `capsFailed` (`:72`/`:113`): a faixa que explica a indisponibilidade some da segunda regra em diante, deixando o usuário bloqueado **e** sem explicação.
- **Como foi achado:** sessão autenticada no DEV em 2026-09-17, com os 41 artefatos baixados do `dist/` no ar e cruzamento view × controller. Reproduzido sobre o artefato **servido**, não sobre o working tree: `onInit` → `capsReady true` → `canEditContent true`; `_onRouteMatched` → `capsReady false` → `canEditContent false`.
- **Por que a suíte não pega:** a bancada exercita verbos isolados; nenhum caso encadeia `onInit` → `_onRouteMatched` → `_recomputeEditability`, que é a sequência real de "abrir uma regra, voltar, abrir outra".
- **Correção APLICADA na fonte em 2026-09-18, aguardando build e deploy do operador.** As duas marcas saíram de `_emptyPageState()` e ganharam sede própria em `_publishCapsState()`, que as escreve a partir de `this._caps` e `this._capsError`; o método é chamado na criação do modelo, nos dois callbacks das capacidades e logo depois do `setData` da navegação. Resposta **vazia** passou a ir pelo caminho de falha: antes ela chegava pelo ramo de resolução e teria produzido o estado mudo — conteúdo travado **sem** a faixa que explica.
- **Guardas:** `TC-E3-41` (a marca sobrevive à navegação **e** governa o portão — a direção *fail-closed* é afirmada) e `TC-E3-43` (a marca de falha sobrevive, e corpo vazio não é tomado por sucesso). Cinco mutações discriminam: tirar a reaplicação, reconstruir o defeito inteiro, tirar o dialeto do portão, parar de publicar a marca de falha, e tomar resposta vazia por sucesso.
- **Por que não está fechada:** o artefato servido (`dist/`) ainda é o anterior. "Consertado na fonte" e "em pé para o usuário" são afirmações diferentes, e só o build e o deploy do operador as unem. Fecha via `/close-dt` quando o operador rodar e confirmar.
- **Prioridade Alta** — o caminho é o de uso normal, e o sintoma é a tela recusar edição sem dizer por quê.
- **Origem:** E3a (`PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_FUNDACAO`), findings F9-capsready e F10-capsfailed, 2026-09-17.

### [tela] DT-CTX-RULES-ORDEM-AVALIACAO-01 — a coluna "Avaliação" ordena por um número que ela não mostra

- **Tipo:** Incoerência entre o que a coluna exibe e a chave por que ela ordena.
- **O que acontece:** na lista de regras, a coluna "Avaliação" exibe `_evaluationText` e declara `sortKey = _activeMatrixCount` (`ctx-rules/webapp/view/RulesList.view.xml`, `<core:CustomData>` da coluna). Os ramos que escrevem "Fonte desligada" e "Não avalia nada" não zeram a contagem, que já foi calculada antes da cadeia de diagnóstico. Ordenar por "Avaliação" em ordem decrescente — que é como se pergunta "o que está mesmo avaliando?" — põe uma linha "Fonte desligada" com contagem 3 **acima** de uma "Avaliando em 1".
- **Norma que isto viola:** a própria view, no comentário da coluna Condição, normatiza que a ordenação é pelo texto exibido. "Avaliação" é a única coluna que foge.
- **Correção APLICADA na fonte em 2026-09-18, aguardando build e deploy do operador.** Ao fim da cadeia de diagnóstico, quem não avalia — e quem não se sabe — passa a contar zero. A contagem significa agora o que o nome promete: matrizes em que a regra avalia de fato.
- **Guardas:** `TC-E3-42`, com os três estados (avalia, não avalia, não se sabe). Duas mutações discriminam: deixar a contagem sobreviver, e zerá-la só para quem não avalia, esquecendo o "não sei".
- **O que a correção NÃO entrega, dito para não prometer demais:** os quatro textos de "não avalia" empatam em zero entre si, então ordenar pela coluna não os distingue. O que está garantido é o sentido — nenhum deles sobe acima de quem avalia. Desempatá-los é outra decisão, de UX.
- **Por que não está fechada:** o artefato servido ainda é o anterior; fecha com o build e o deploy do operador.
- **Prioridade Média** — a coluna informa certo; só a ordenação mentia.
- **Origem:** E3a, finding F11-ordem-avaliacao, 2026-09-17.

### [tela] DT-CTX-RULES-CARGA-CONCORRENTE-01 — publicar ou excluir pode agir sobre OUTRA regra

- **Tipo:** Corrida entre cargas de rota, sem token de geração.
- **O que acontece:** na página de uma regra, `_onRouteMatched` grava `this._ruleId` e dispara `_load()`, que não carrega marca de geração. Navegar de A para B com a rede lenta deixa **duas** cargas em voo, e a que chega por último vence — podendo ser a de A. Os verbos de escrita leem o estado depois disso: a confirmação de excluir nomeia o que está no modelo e a chamada usa `_ruleId`.
- **Efeito:** a tela pergunta "excluir a regra A?", o operador confirma, e o servidor apaga a **B**. Perda de dado com uma confirmação que nomeia outra coisa. No caminho de publicar, publica-se B com o resumo de A na tela.
- **Correção conhecida:** token de geração por navegação — `_load` guarda o valor corrente e descarta a resposta cuja geração não é a última; os verbos de escrita conferem o token antes de chamar.
- **Critério de aceite (conferível):** caso na bancada com duas cargas em voo, a primeira resolvendo **depois** da segunda, afirmando que o modelo fica com a regra da segunda; mutação: remover o descarte, e o caso TEM de falhar.
- **Prioridade Alta** — é perda de dado, ainda que exija rede lenta e navegação rápida.
- **Origem:** revisão adversarial do próprio conserto da E3a, 2026-09-18. **Pré-existente**, não introduzida pelos consertos.

### [tela] DT-CTX-RULES-COERENCIA-COLUNA-ORDEM-FILTRO-01 — colunas que ordenam por uma chave e mostram outra, e um filtro binário sobre três estados

- **Tipo:** Incoerência entre o que a lista exibe e as chaves por que ela ordena e filtra.
- **O que acontece:** (a) a coluna "Criticidade" exibe o texto traduzido e ordena pelo código cru — crescente devolve *Crítica, Alta, Baixa, Média*, que não é nem a ordem alfabética do que está escrito nem a escala de severidade, e decrescente joga as críticas para o fim; (b) a coluna "Estado" ordena pelo booleano, e crescente começa por *Inativa*; (c) o filtro de "Avaliação" tem só sim e não, enquanto o diagnóstico tem **três** estados — quem filtra por qualquer um dos dois não vê as regras de "não verificado", que somem dos dois recortes sem nada dizer.
- **Por que agora:** a mesma classe foi consertada na coluna "Avaliação" (`DT-CTX-RULES-ORDEM-AVALIACAO-01`); a varredura que generalizou o defeito achou estas três. A própria view normatiza, no comentário da coluna Condição, que a ordenação é pelo texto exibido.
- **Correção conhecida:** para (a) e (b), publicar um campo de ordenação derivado do texto ou da escala pretendida e apontar `sortKey` para ele — a escolha entre alfabética e escala de severidade é decisão de UX do operador; para (c), o filtro ganha o terceiro estado.
- **Critério de aceite (conferível):** caso por coluna, com pelo menos três linhas, afirmando a ordem resultante; para o filtro, caso que afirma que nenhuma linha some dos três recortes somados.
- **Prioridade Média** — a informação exibida está certa; erram a ordem e o recorte.
- **Origem:** revisão adversarial do próprio conserto da E3a, 2026-09-18. **Pré-existentes.**

### [tela] DT-CTX-RULES-CAPS-SEM-RETENTATIVA-01 — falha transitória do dialeto trava o conteúdo pelo resto da sessão

- **Tipo:** Pedido feito uma vez, sem caminho de recuperação.
- **O que acontece:** as capacidades da linguagem são pedidas uma única vez, no `onInit` da página, e a porta do backend memoriza a promessa por sessão. Um 503 isolado no arranque deixa os oito campos de conteúdo em leitura em **todas** as regras até o usuário recarregar a página inteira. A faixa explica o porquê — desde o conserto de 2026-09-18 ela também sobrevive à navegação —, mas não há como tentar de novo sem F5.
- **Correção conhecida:** não memorizar a **falha** na porta (o sucesso continua memorizado) e reoferecer o pedido: um botão na faixa, ou nova tentativa na navegação seguinte.
- **Critério de aceite (conferível):** caso em que a primeira chamada rejeita e a segunda resolve, afirmando que o conteúdo destrava sem recarregar; mutação: voltar a memorizar a falha, e o caso TEM de falhar.
- **Prioridade Média** — exige uma falha transitória para acontecer, mas o usuário fica sem saída dentro da sessão.
- **Origem:** revisão adversarial do próprio conserto da E3a, 2026-09-18. **Pré-existente**; o conserto tornou o estado explicado, não permanente.

### [tela] DT-CTX-RULES-EVAL-FONTE-DESLIGADA-01 — "Avaliando" com a única fonte do tipo desligada

- **Tipo:** Limitação de diagnóstico (a tela olha o TIPO da fonte, não o interruptor dela).
- **O que acontece:** o diagnóstico de "Avaliação" do `ctx-rules` considera o tipo de fonte da regra (findings F19, F23 e F24 do PROMPT de afinidade) e ignora `Sources.enabled` de propósito. Uma regra marcada `CF_EVENTS` num tenant cuja única fonte CF está **desligada** mostra "Avaliando": a varredura não abre fonte desligada, então a regra não avalia nada. Medido no DEV em 2026-09-10 (`CFEvents_CTX_Provider`, `enabled=false`). Vale também para regra sem tipo num tenant com todas as fontes desligadas.
- **O material já é calculado e descartado:** a aba de escopos do `ctx-matrices` decide o mesmo dado e o joga fora — `mav-context-engine-shell/apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js:744` escreve `s._sourceEnabled = src.enabled !== false` e nenhum consumidor lê o campo (medido em 2026-09-11), de modo que a aba nunca marca fonte desligada. Apagar o campo destruiria exatamente o material de que a correção precisa.
- **Por que ficou assim:** antes da frente de afinidade a tela nunca olhou fontes, e "fonte desligada" é uma dimensão nova, que vale para toda regra, tipada ou não. É um diagnóstico próprio, com mensagem própria ("a única fonte deste tipo está desligada" / "todas as fontes estão desligadas"), e não um caso do diagnóstico de tipo.
- **Correção conhecida:** (a) ✅ **FEITA em 2026-09-17** pela E3a — no `ctx-rules`, na cadeia da lista (`RulesList.controller.js`, `_enrich`) e da página (`RuleObjectPage.controller.js`, `_applyEvaluationSummary` e o laço de efeito por matriz), depois do teste de tipo: "existe fonte compatível, e nenhuma **ligada**" → estado próprio `evalNoEnabledSource`, sem contar a regra como viva; a leitura de `Sources` passou a trazer `enabled`. Caso `TC-E3-18a` na bancada, com controle negativo e o caso da regra sem tipo; mutação `M-E3A-8` (degrau removido) derruba-o. (b) ⬜ **aberta** — no `ctx-matrices`, dar leitor a `_sourceEnabled` (`MatrixObjectPage.controller.js`, em `_loadScopes`) para a aba de escopos marcar a fonte desligada. É da **E3c** (`PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES`).
- **Critério de aceite (conferível):** caso na bancada (`tools/test-verbos-runtime.js`, bloco `ctx-rules`) com regra tipada num tenant cuja única fonte do tipo tem `enabled=false` → o texto tem de ser o aviso próprio, nunca "Avaliando"; mutação que o discrimina: devolver o diagnóstico ao teste só de tipo, e o caso TEM de falhar. Para a aba de escopos: caso que renderiza um escopo com `enabled=false` e afirma a marca na linha; mutação: remover a escrita de `_sourceEnabled` (:744), e o caso TEM de falhar — hoje removê-la não muda nada, porque ninguém lê o campo.
- **Prioridade Baixa** — mantida: a tela já aponta o tipo, e ligar a fonte está a um clique no `ctx-sources`.
- **Origem:** redação do roteiro de tela de 2026-09-10, ao medir as fontes do DEV; ampliada por [PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO](../work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md), achado B132 (2026-09-11).

## §25 — M6: packs de Audit Log por área (PROMPT_CTX_PACKS_AUDITLOG_POR_AREA)

### [conteúdo] DT-CTX-PACK-REGRA-SEM-EVIDENCIA-service-binding-created — a regra ficou fora do pack de SECURITY por falta de registro real

- **Tipo:** Conteúdo não evidenciado (a detecção existe no catálogo de referência; falta o payload do conector).
- **O que acontece:** a linha não entra em `srv/packs/btp-auditlog-security.v1.json`, e nenhum tenant recebe essa detecção. Provocável (criar e apagar uma service key numa instância do DEV), mas sem nenhum evento na janela de 30 dias.
- **O que a sonda mediu (2026-09-11, tenant do DEV):** contagem 0 na janela; a regra `service-binding-emitted` da baseline descontinuada fica sem sucessora nas áreas.
- **Por que não entrou assim mesmo:** a P5 do PLAN proíbe regra sem payload real positivo — alarme mudo instalado é o pior modo de falha (ADR-0022).
- **Gatilho para reabrir:** a sonda medir ≥ 1 evento do portão com registro cru: `cat scripts/probe-areas-runtime.js | cf ssh mav-ctx-srv -c "cat > /tmp/probe-areas.js && cd /home/vcap/app && CDS_ENV=production NODE_ENV=production PROBE_TENANT=<tenant> /home/vcap/deps/0/bin/node /tmp/probe-areas.js --gates"` → a linha de `service-binding-created` com decisão diferente de `fechado` e um bloco `RAW`.
- **Prioridade Média.**
- **Origem:** ETAPA 0.4 do [PROMPT_CTX_PACKS_AUDITLOG_POR_AREA](../work/PROMPT_CTX_PACKS_AUDITLOG_POR_AREA.md) (portões declarados no PLAN §4.1.5).

### [conteúdo] DT-CTX-PACK-REGRA-SEM-EVIDENCIA-service-binding-deleted — a regra ficou fora do pack de SECURITY por falta de registro real

- **Tipo:** Conteúdo não evidenciado (a detecção existe no catálogo de referência; falta o payload do conector).
- **O que acontece:** a linha não entra em `srv/packs/btp-auditlog-security.v1.json`, e nenhum tenant recebe essa detecção. Idem — provocável, sem evento na janela.
- **O que a sonda mediu (2026-09-11, tenant do DEV):** contagem 0 na janela.
- **Por que não entrou assim mesmo:** a P5 do PLAN proíbe regra sem payload real positivo — alarme mudo instalado é o pior modo de falha (ADR-0022).
- **Gatilho para reabrir:** a sonda medir ≥ 1 evento do portão com registro cru: `cat scripts/probe-areas-runtime.js | cf ssh mav-ctx-srv -c "cat > /tmp/probe-areas.js && cd /home/vcap/app && CDS_ENV=production NODE_ENV=production PROBE_TENANT=<tenant> /home/vcap/deps/0/bin/node /tmp/probe-areas.js --gates"` → a linha de `service-binding-deleted` com decisão diferente de `fechado` e um bloco `RAW`.
- **Prioridade Média.**
- **Origem:** ETAPA 0.4 do [PROMPT_CTX_PACKS_AUDITLOG_POR_AREA](../work/PROMPT_CTX_PACKS_AUDITLOG_POR_AREA.md) (portões declarados no PLAN §4.1.5).

### [conteúdo] DT-CTX-PACK-REGRA-SEM-EVIDENCIA-plat-saas-subscription-created — a regra ficou fora do pack de BASIS por falta de registro real

- **Tipo:** Conteúdo não evidenciado (a detecção existe no catálogo de referência; falta o payload do conector).
- **O que acontece:** a linha não entra em `srv/packs/btp-auditlog-platform.v1.json`, e nenhum tenant recebe essa detecção. Assinar app SaaS é ato do operador; a execução não provoca.
- **O que a sonda mediu (2026-09-11, tenant do DEV):** contagem 0 na janela.
- **Por que não entrou assim mesmo:** a P5 do PLAN proíbe regra sem payload real positivo — alarme mudo instalado é o pior modo de falha (ADR-0022).
- **Gatilho para reabrir:** a sonda medir ≥ 1 evento do portão com registro cru: `cat scripts/probe-areas-runtime.js | cf ssh mav-ctx-srv -c "cat > /tmp/probe-areas.js && cd /home/vcap/app && CDS_ENV=production NODE_ENV=production PROBE_TENANT=<tenant> /home/vcap/deps/0/bin/node /tmp/probe-areas.js --gates"` → a linha de `plat-saas-subscription-created` com decisão diferente de `fechado` e um bloco `RAW`.
- **Prioridade Média.**
- **Origem:** ETAPA 0.4 do [PROMPT_CTX_PACKS_AUDITLOG_POR_AREA](../work/PROMPT_CTX_PACKS_AUDITLOG_POR_AREA.md) (portões declarados no PLAN §4.1.5).

### [conteúdo] DT-CTX-PACK-REGRA-SEM-EVIDENCIA-plat-saas-unsubscribed — a regra ficou fora do pack de BASIS por falta de registro real

- **Tipo:** Conteúdo não evidenciado (a detecção existe no catálogo de referência; falta o payload do conector).
- **O que acontece:** a linha não entra em `srv/packs/btp-auditlog-platform.v1.json`, e nenhum tenant recebe essa detecção. Idem.
- **O que a sonda mediu (2026-09-11, tenant do DEV):** contagem 0 na janela.
- **Por que não entrou assim mesmo:** a P5 do PLAN proíbe regra sem payload real positivo — alarme mudo instalado é o pior modo de falha (ADR-0022).
- **Gatilho para reabrir:** a sonda medir ≥ 1 evento do portão com registro cru: `cat scripts/probe-areas-runtime.js | cf ssh mav-ctx-srv -c "cat > /tmp/probe-areas.js && cd /home/vcap/app && CDS_ENV=production NODE_ENV=production PROBE_TENANT=<tenant> /home/vcap/deps/0/bin/node /tmp/probe-areas.js --gates"` → a linha de `plat-saas-unsubscribed` com decisão diferente de `fechado` e um bloco `RAW`.
- **Prioridade Média.**
- **Origem:** ETAPA 0.4 do [PROMPT_CTX_PACKS_AUDITLOG_POR_AREA](../work/PROMPT_CTX_PACKS_AUDITLOG_POR_AREA.md) (portões declarados no PLAN §4.1.5).

### [conteúdo] DT-CTX-PACK-REGRA-SEM-EVIDENCIA-personal-data-read-burst — a regra ficou fora do pack de COMPLIANCE por falta de registro real

- **Tipo:** Conteúdo não evidenciado (a detecção existe no catálogo de referência; falta o payload do conector).
- **O que acontece:** a linha não entra em `srv/packs/btp-auditlog-compliance.v1.json`, e nenhum tenant recebe essa detecção. Leitura de dado pessoal é ato de terceiro; a regra exige ator humano.
- **O que a sonda mediu (2026-09-11, tenant do DEV):** eventos na janela só de ator técnico (`RAW-NEGATIVO` na sonda).
- **Por que não entrou assim mesmo:** a P5 do PLAN proíbe regra sem payload real positivo — alarme mudo instalado é o pior modo de falha (ADR-0022).
- **Gatilho para reabrir:** a sonda medir ≥ 1 evento do portão com registro cru: `cat scripts/probe-areas-runtime.js | cf ssh mav-ctx-srv -c "cat > /tmp/probe-areas.js && cd /home/vcap/app && CDS_ENV=production NODE_ENV=production PROBE_TENANT=<tenant> /home/vcap/deps/0/bin/node /tmp/probe-areas.js --gates"` → a linha de `personal-data-read-burst` com decisão diferente de `fechado` e um bloco `RAW`.
- **Prioridade Média.**
- **Origem:** ETAPA 0.4 do [PROMPT_CTX_PACKS_AUDITLOG_POR_AREA](../work/PROMPT_CTX_PACKS_AUDITLOG_POR_AREA.md) (portões declarados no PLAN §4.1.5).

### [conteúdo] DT-CTX-PACK-REGRA-SEM-EVIDENCIA-personal-data-modified — a regra ficou fora do pack de COMPLIANCE por falta de registro real

- **Tipo:** Conteúdo não evidenciado (a detecção existe no catálogo de referência; falta o payload do conector).
- **O que acontece:** a linha não entra em `srv/packs/btp-auditlog-compliance.v1.json`, e nenhum tenant recebe essa detecção. Idem.
- **O que a sonda mediu (2026-09-11, tenant do DEV):** contagem 0 na janela.
- **Por que não entrou assim mesmo:** a P5 do PLAN proíbe regra sem payload real positivo — alarme mudo instalado é o pior modo de falha (ADR-0022).
- **Gatilho para reabrir:** a sonda medir ≥ 1 evento do portão com registro cru: `cat scripts/probe-areas-runtime.js | cf ssh mav-ctx-srv -c "cat > /tmp/probe-areas.js && cd /home/vcap/app && CDS_ENV=production NODE_ENV=production PROBE_TENANT=<tenant> /home/vcap/deps/0/bin/node /tmp/probe-areas.js --gates"` → a linha de `personal-data-modified` com decisão diferente de `fechado` e um bloco `RAW`.
- **Prioridade Média.**
- **Origem:** ETAPA 0.4 do [PROMPT_CTX_PACKS_AUDITLOG_POR_AREA](../work/PROMPT_CTX_PACKS_AUDITLOG_POR_AREA.md) (portões declarados no PLAN §4.1.5).

### [teste] DT-CTX-PACK-FOLHA-SEM-NEGATIVO-01 — cinco folhas sem payload que as discrimine

- **Tipo:** Cobertura de conteúdo (a regra tem positivo real; folhas específicas não têm negativo de 1 diferença).
- **O que acontece:** trocar o literal de uma dessas folhas não derruba o TC-AREA-8. São as 4 folhas de `audit-service-metering-empty` (`connections`, `"new":"[]"`, `objectType`, `objectIdType`) e as folhas da `auth-client-auth-failed-burst-severe`, hoje guardada pela amarra ao `burst` (TC-AREA-2), que fixa a condição inteira mas não dá payload por folha.
- **Por que ficou assim:** o catálogo de referência publica um registro só para cada uma dessas famílias, e a Diretiva 15 proíbe inventar valor — um negativo aqui exigiria payload que nenhum arquivo publica.
- **Gatilho:** registro novo dessas famílias no DEV ou no catálogo (a sonda `--gates` o mostra).
- **Prioridade Baixa.**
- **Origem:** ETAPA 10 do PROMPT (lente "conteúdo × payload", findings F36 em diante).

### [conteúdo] DT-CTX-PACK-TEXTO-INSTALADO-DEFASADO-01 — a correção de texto não chega ao tenant que já instalou

- **Tipo:** Limite conhecido do sync (não é defeito: `name` e `description` não são dimensão de sincronização).
- **O que acontece:** as regras já instaladas no DEV (`user-created`, `user-deleted`, `auth-client-auth-failed-burst-severe`) e a descrição da matriz gerenciada da conformidade ficam com o texto anterior à ETAPA 10; o swap de leitura por idioma só substitui texto que o catálogo conhece.
- **Por que ficou assim:** `CONTENT_FIELDS` do `pack-sync` não inclui `name` nem `description` (ADR-0022: o sync atualiza condição, criticidade sugerida e `notify`), e os packs de área seguem em `1.0.0`.
- **Correção conhecida:** UPDATE pontual das linhas de `Rules` do tenant, ou incluir o texto numa dimensão de sync — decisão de produto, não desta frente.
- **Gatilho:** primeiro tenant de cliente com os packs instalados.
- **Prioridade Baixa.**
- **Origem:** ETAPA 10 do PROMPT (verificação independente, rodadas 2 e 3).

### [validação] DT-VALIDATION-RUNTIME-PENDING-14 — a 2ª visita do assistente e o digest da matriz de área não foram observados

- **Tipo:** Validação de runtime pendente (ato do operador — exige sessão de usuário no navegador e um achado real numa matriz de área ativa).
- **Comando exato:** no Work Zone do assinante, tile do assistente, numa mesma carga da página, com a aba Rede filtrada por `Sources|JobRuns|installContentPack|listContentPacks`: (1) o passo 1 lista a destination já conectada com o selo de "já conectada" e continua **sem** `POST Sources`; (2) o passo 2 lista 5 packs, com a área instalada pré-selecionada e o selo `installed`; (3) escolher **outra** área → o botão troca para instalar → `installContentPack` responde `skipped:false` e o passo 3 configura a matriz **dessa** área; (4) o passo 5 ativa **essa** matriz pelo botão do rodapé **"Ativar monitoramento"** (`apps/ctx-onboarding/webapp/i18n/i18n.properties:38`; o `en` correspondente é *Turn on monitoring*; `webapp/view/Wizard.view.xml:690`) e o polling emite `GET …/JobRuns?$top=1&…`; (5) com o JWT da mesma sessão, `POST /odata/v4/main/installContentPack {"packId":"btp-audit-baseline"}` → 409; (6) com a matriz do passo 4 ativa e um destinatário cadastrado, esperar um evento real e a cadência do digest, e ler a última linha de `Notifications` dessa matriz no contêiner do `mav-ctx-srv`.
- **Precondição do passo (4) — ler o último SCAN antes de apertar:** `GET /odata/v4/main/JobRuns?$top=1&$orderby=createdAt desc&$filter=source_ID eq <guid da fonte> and kind eq 'SCAN'` (é a mesma leitura do laço, `apps/ctx-onboarding/webapp/controller/Wizard.controller.js:1289-1291`). O desfecho do polling depende dela, e **só um deles observa a cadência**:
  - **SCAN aberto** (nem `COMPLETED` nem `FAILED`): a tela repete o `GET` a cada **5 s** (`POLL_INTERVAL_MS`, `:22`) até o teto de 5 min (`SCAN_WAIT_MAX_MS`, `:29`) — é o único desfecho em que "a cada 5 s" é observável;
  - **último SCAN já `COMPLETED` e com achado na matriz**: `_finishRun` no 1º ciclo (`:1315`, `:1330-1333`) — **um** `GET` e o laço para; é o resultado correto, não defeito;
  - **último SCAN `FAILED`**: o laço para no 1º ciclo (`:1304-1312`) e a tela mostra o `lastError`;
  - **`COMPLETED` sem achado**: a tela fica em "classificando" e o laço dura no máximo os **60 s** de graça (`CLASSIFY_GRACE_MS`, `:35`; orçamento em `:1255-1258`).
- **Não medido:** o estado do último SCAN da fonte adotada no DEV não foi medido — por isso o roteiro manda **ler** antes de apertar, em vez de afirmar qual desfecho vem.
- **Output esperado:** (1) nenhum `POST Sources`; (2) exatamente 5 entradas, sem `btp-audit-baseline` nem `btp-auditlog-corpus`; (3) `skipped:false` e a matriz da área nova; (4) `setMatrixActive` sobre o ID dessa matriz e o desfecho que a precondição previu — o `GET` repetido a cada 5 s só é exigível com o SCAN aberto; (5) HTTP 409 com `code: content_pack_deprecated` e os 4 ids das áreas na `message`; (6) linha entregue com `deliveryId` de provedor.
- **Bloqueador:** o JWT de usuário só sai de login interativo (o `xs-security.json` não concede Admin a token `client_credentials`), nenhuma superfície foi aberta em navegador, e o digest só entrega para matriz ativa com destinatário e achado real — que a sonda apaga de propósito no `finally`.
- **Ordem:** rodar **depois** dos elos 4–6 da cadeia: o assistente ativa uma área no passo 4 e pode republicá-la no passo 3, e a `E4a` da sonda exige as 4 matrizes de área inativas em v1.
- **Prioridade Média.**
- **Origem:** ETAPA 9 do PROMPT (elos 3, 7 e 8 da cadeia de observação do PLAN §5.2); é o critério de aceite da `DT-CTX-ONBOARDING-SEGUNDA-VISITA-01`. Desfechos do polling declarados por `PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO`, achado B16.

## §26 — Revisão de módulos de maior risco (PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO)

### [rev] DT-CTX-COPILOT-BIFURCADA-SEM-AVISO-01 — a bifurcada de origem excluída reabre sem cartão e sem aviso

- **Tipo:** Decisão de produto (o mecanismo existe e é intencional; falta escolher entre avisar e não prometer).
- **O que acontece:** a prosa de `srv/ai-service.cds:296-298` e `db/schema.cds:1074-1076` promete que, excluída a origem, a tela diz "(conversa de origem excluída)" por texto herdado presente somado a ponteiro nulo. Exclusão e expurgo anulam `branchOf_ID` (`srv/ai-service.js:1676-1677`, `srv/lib/retention.js:175`, com o TC-BRC-8 exigindo `null`), a projeção expõe a própria FK como `branchOfId` e o app só monta o cartão quando o ponteiro é verdadeiro (`Copilot.controller.js:992`). Pelo caminho que a prosa descreve, a bifurcada reabre **sem** cartão e **sem** aviso, enquanto o `branchContext` herdado continua indo ao modelo. O aviso só apareceria com ponteiro pendurado — origem excluída entre a validação na tx de estado e o INSERT da tx2, que o DDL não impede por não haver FK.
- **O que a revisão mediu (2026-09-11):** `cds.compile.to.sql` devolve `AiConversations_0.branchOf_ID AS branchOfId`; `test/lib/test-ia-conversa.js:3988` exige `null`; `Copilot.controller.js:992` condiciona o cartão a `oRow.branchOfId`.
- **Por que não foi corrigido aqui:** as duas saídas são legítimas e a escolha é do operador — (a) a projeção passa a expor um sinal próprio de origem excluída, e a tela avisa; (b) a prosa deixa de prometer o aviso, e o comportamento silencioso fica declarado.
- **Critério de aceite:** com uma bifurcada cuja origem foi excluída, ou a tela mostra o aviso (saída a), ou `grep -n "origem excluída" srv/ai-service.cds db/schema.cds` devolve vazio (saída b).
- **Prioridade Média.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado A17 (classe D3).

### [rev] DT-CTX-EXTRATO-CUSTO-POR-OPERACAO-01 — `operationGroup` é gravado e nunca lido, e o extrato não separa custo por operação

- **Tipo:** Coluna sem consumidor (decisão entre dar leitor ou remover).
- **O que acontece:** `AiConsumptionCounters.operationGroup` é gravada em `srv/lib/ai/metering.js:79` e não tem nenhum leitor. O único leitor da linha rica em `srv/` soma `totalTokens` para o gate (`metering.js:118`), e o extrato de crédito lê apenas `ConsumptionCounters` (`srv/service.js:1338-1341`; `srv/lib/credit.js:282`). Não há projeção em `srv/*.cds` nem uso no shell. A prosa que promete custo separável por operação fica sem cumprimento, e a coluna não carrega marca `PENDENTE-CONSUMIDOR`.
- **O que a revisão mediu (2026-09-11):** fora do produto, só `scripts/probe-copilot-titulo-runtime.js:151-153` e as suítes leem a linha por operação, e nenhum deles lê `operationGroup`.
- **Por que não foi corrigido aqui:** dar leitor é entrega de produto (extrato por operação na tela ou na API); remover a coluna é mudança de schema. As duas passam por decisão.
- **Critério de aceite:** `grep -rn "operationGroup" srv mtx db app` mostra ao menos um leitor de produto, **ou** a coluna sai do schema e do `metering.js`.
- **Prioridade Média.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado A34 (classe D9, faceta D1).

### [rev] DT-CTX-CREDENCIAL-ESCOPO-DE-ESCRITA-01 — a recusa de credencial com escopo de escrita não existe no código

- **Tipo:** Garantia vendida sem implementação (dependente de dado externo para fechar).
- **O que acontece:** o ADR-0010 r.2 apresenta como verificável por teste a recusa de credencial de fonte com escopo de escrita. `checkSourceDestination` não tem nenhuma lógica de escopo (`srv/connectors/check.js:284`), o TC-CTX-23a mede só a metade GET-only, e o adiamento é circular entre `docs/work/done/PLAN_CTX_INGESTAO.md:56` e `docs/work/PLAN_CTX_INGESTAO_S4_PUSH.md:214`.
- **O que a revisão mediu (2026-09-11):** `grep -n -i 'scope|escrita|write' srv/connectors/check.js` só encontra orçamento; nenhuma DT registrava a lacuna.
- **Por que não foi corrigido aqui:** recusar exige saber o que o Destination Service expõe sobre os escopos da credencial, e isso só se observa na subaccount do assinante (a §4.3 da revisão registra o item como não medido).
- **Gatilho para reabrir:** ler o payload de `getDestination` de uma destination de credencial de escrita na subaccount do assinante e registrar se os escopos vêm no retorno — vindo, a recusa é implementável e esta DT vira entrega.
- **Prioridade Média.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado A41 (classe D13).

### [rev] DT-CTX-DEGRADACAO-IA-SEM-CREDITO-01 — com crédito esgotado a IA continua gastando; só a varredura degrada

- **Tipo:** Divergência entre decisão de arquitetura e implementação.
- **O que acontece:** o ADR-0021 r.5 fixa a ordem de degradação "a IA cai primeiro, depois a cadência de varredura", invocando o ADR-0011 §4, que exige teto de token por assinatura. O único gate de IA é `checkBudget` (chamado em `srv/lib/ai/orchestration.js:228`), que lê apenas `AI_MONTHLY_TOKEN_CAP`, cujo default é `0` — ou seja, sem teto (`srv/lib/tenant-settings-registry.js:52`). O crédito `EXHAUSTED` degrada somente a cadência do SCAN (`srv/lib/credit.js:296`, `:310`; `srv/connectors/scan.js:281`). Com o saldo esgotado, a IA segue consumindo.
- **O que a revisão mediu (2026-09-11):** `srv/lib/ai/metering.js:127-139` não consulta saldo; nenhum caminho de IA lê o estado de crédito.
- **Por que não foi corrigido aqui:** ligar o gate de IA ao saldo é decisão de produto com efeito comercial direto (quem paga por token e quando o serviço para), e o ADR-0011 §4 pede um teto por assinatura que hoje não existe.
- **Critério de aceite:** com um tenant em `EXHAUSTED`, uma chamada de `explainFinding` ou de chat é recusada com erro tipado, e `AiConsumptionCounters` não sobe.
- **Prioridade Média.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado A42 (classe D13).

### [rev] DT-CTX-LIMITE-POR-TENANT-SEM-CODIGO-01 — o "ajustável por tenant" que justifica os tetos não tem código

- **Tipo:** Justificativa declarada sem mecanismo.
- **O que acontece:** a ADR-0021 d.1 diz que não há gate artificial de "X regras" ou "N jobs". O teto de 10 fontes do STANDARD (409 `tier_limit_exceeded` na 11ª, `srv/service.js:539-551`) e o teto diário de 20 extrações (`:209`, `:2509-2514`) são divergências declaradas como trilho de segurança em `docs/work/done/PLAN_CTX_GTM_STORE.md:135`, `:138`, reafirmadas em `done/PLAN_CTX_CREDITO_CONSUMO.md:43` e em `docs/api/02_Ingestao_e_Fontes.md:219`. A declaração se apoia em "ajustável por tenant via TenantSettings", e nenhum código cumpre isso: `limitsFor` lê só `defaultsForTier(plan)` e nunca `listTenantSettings` (`srv/lib/tenant-plan.js:147-151`).
- **O que a revisão mediu (2026-09-11):** `grep -n 'listTenantSettings' srv/lib/tenant-plan.js` → vazio; não existe tier acima do STANDARD.
- **Por que não foi corrigido aqui:** ou o código passa a ler o override por tenant, ou a justificativa muda — e a segunda é decisão comercial.
- **Critério de aceite:** gravar `MAX_SOURCES` em `TenantSettings` de um tenant e criar a 11ª fonte sem 409, **ou** os três documentos deixarem de alegar ajuste por tenant.
- **Prioridade Média.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado A44 (classe D13, faceta D15).

### [rev] DT-CTX-SCAN-JOB-UNICO-SEM-UNIQUE-01 — "um único job vivo" depende da tx do request, sem UNIQUE no banco

- **Tipo:** Estrutural (garantia de unicidade sem arbitragem de banco).
- **O que acontece:** a garantia de um único job de SCAN vivo por fonte é sustentada por ler e inserir dentro da tx do request (`hasLiveScanJob` seguido de `enqueue`, `srv/service.js:676-678`, `:705-706`). `Jobs` não tem UNIQUE, e `recovery` e `scheduleNext` rodam em outras transações, que não enxergam o job ainda não comitado.
- **O que a revisão mediu (2026-09-11):** `db/schema.cds` tem 8 `@assert.unique`, nenhuma em `Jobs` (a 9ª ocorrência do grep é citação em comentário, `:1132`) — contagem idêntica na cópia congelada.
- **Por que não foi corrigido aqui:** a correção é uma restrição de banco com efeito em migração e no caminho de recuperação; não cabe junto dos ajustes de texto e guarda desta onda.
- **Critério de aceite:** `grep -c "@assert.unique" db/schema.cds` acusa a anotação em `Jobs`, e um caso com dois enqueues concorrentes na mesma fonte deixa exatamente um job vivo.
- **Prioridade Baixa.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado A61 (classe D1).

### [rev] DT-CTX-EXPORT-PAGINACAO-OFFSET-01 — a lista de quando o offset repete ou pula evento está incompleta

- **Tipo:** Custo aceito com premissa curta.
- **O que acontece:** o cabeçalho de `srv/lib/extract/exporter.js:40-44` declara que a paginação por offset só repete ou pula evento quando um SCAN insere na sobreposição de janela. A revisão encontrou outros três caminhos que produzem o mesmo efeito: o replay do arquivo insere com `occurredAt` antigo (`srv/connectors/archive.js:430-440`), a porta push aceita `time` arbitrário, e a retenção apaga durante o export (`srv/lib/retention.js:599-600`), com jobs concorrentes em `srv/worker/index.js:142`.
- **O que a revisão mediu (2026-09-11):** as três âncoras acima reproduzem; o custo do offset continua aceito, mas a lista de gatilhos no comentário está curta.
- **Por que não foi corrigido aqui:** trocar offset por cursor estável é mudança de desenho da exportação; declarar os três caminhos no cabeçalho é paliativo e entra como ajuste de texto no par sucessor.
- **Critério de aceite:** ou a exportação passa a paginar por chave estável, ou um caso prova o comportamento em cada um dos três caminhos e o cabeçalho os nomeia.
- **Prioridade Baixa.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado A69 (classe D1).

### [rev] DT-CTX-HANDLERS-SEM-APPLY-01 — dois serviços com toda a lógica nos `*-service.js`, contra a norma, sem exceção declarada

- **Tipo:** Estrutural (refactor não-trivial).
- **O que acontece:** `docs/standards/cap-backend.md` §2.1-2.2 manda, a partir do 2º serviço, que a lógica viva em `srv/lib/apply-<dominio>-service-handlers.js`, com prefixo `_` nas pastas sem CDS. O MCE tem dois serviços com tudo nos arquivos de serviço (`srv/service.js:1-2905`, `srv/ai-service.js:1-1708`), nenhum `srv/lib/apply-*`, `srv/worker/` e `srv/connectors/` sem `.cds`, e nenhum documento declara a exceção — o checklist §12 da própria norma reprova por construção.
- **O que a revisão mediu (2026-09-11):** `ls srv/lib/apply-*` → não existe; `grep apply- docs` → só `cap-backend.md`.
- **Por que não foi corrigido aqui:** partir 4.600 linhas em módulos de handlers é refactor de porte próprio, com risco alto e nenhum ganho funcional imediato.
- **Critério de aceite:** ou `srv/lib/apply-main-service-handlers.js` e `apply-ai-service-handlers.js` existem e os `*-service.js` só registram, ou a norma ganha a exceção declarada com o motivo.
- **Prioridade Baixa.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado A123 (classe D11).

### [rev] DT-CTX-RULEVERSIONS-GARANTIA-TRIGGER-01 — o schema atribui a uma frente que trata de outra entidade

- **Tipo:** Promessa de schema sem dono.
- **O que acontece:** `db/schema.cds:425-426` diz que a garantia estrutural de `RuleVersions` por trigger HDI é entrega da IA-F4, com o caso TC-CTX-24c. Pelo ROTEIRO (`docs/ROTEIRO_IMPLEMENTACAO.md:141`, `:355`) a IA-F4 trata do trigger de `AiRuleChangeLog`; não existe trigger, não existe TC-CTX-24c, e nenhuma frente planeja um para `RuleVersions`.
- **O que a revisão mediu (2026-09-11):** `grep -rn TC-CTX-24c test` → 0; `find db db-platform -iname '*trigger*'` → vazio.
- **Por que não foi corrigido aqui:** ou alguém assume o trigger (entrega nova), ou o comentário do schema para de prometê-lo; a escolha é de roadmap.
- **Critério de aceite:** `find db db-platform -iname '*trigger*'` acha o artefato e `grep -rn TC-CTX-24c test` acha o caso, **ou** `db/schema.cds` não cita mais a IA-F4 nesse ponto.
- **Prioridade Baixa.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado A127 (classe D13).

### [rev] DT-CTX-PLANNER-NAO-RECUSA-ADR0012-01 — o planner corrige a consulta em vez de recusar

- **Tipo:** Divergência entre ADR e implementação.
- **O que acontece:** o ADR-0012 r.5 manda que falha de validação na consulta em linguagem natural gere recusa, nunca correção automática. O planner nunca recusa: degrada para FALLBACK e clampa período e limite (`srv/lib/ai/analysis-planner.js:35-41`, `:429`, `:887`), e nenhum PLAN do copiloto cita a ADR-0012.
- **O que a revisão mediu (2026-09-11):** `sed -n 35,41p srv/lib/ai/analysis-planner.js` traz "NUNCA é bloqueada" e o FALLBACK; os marcadores de clamp (`period_clamped`) estão nas âncoras citadas.
- **Por que não foi corrigido aqui:** recusar muda o comportamento que o usuário vê no copiloto e conflita com a experiência que as entregas anteriores desenharam; é decisão de produto sobre qual das duas regras vale.
- **Critério de aceite:** consulta com validação falha devolve recusa tipada, **ou** o ADR-0012 r.5 é revisado com a decisão registrada.
- **Prioridade Baixa.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado A130 (classe D13).

### [rev] DT-CTX-PROVISIONAMENTO-SEM-SEED-01 — tenant novo nasce sem conteúdo de detecção

- **Tipo:** Lacuna entre ADR e hooks de provisionamento.
- **O que acontece:** o ADR-0007 r.2 inclui "seed" e "content pack" nos hooks do provisionamento automático (`docs/architecture/adr/ADR-0007-operacao-provider-sem-servico-interno.md:14`). O sidecar não tem seed (nenhum CSV em `db/` ou `db-platform/`) e não instala content pack — `installContentPack` só existe como action chamada pelo assistente (`srv/service.js:1478`). O tenant assinado nasce sem nenhuma regra de detecção até alguém abrir o assistente.
- **O que a revisão mediu (2026-09-11):** `mtx/sidecar/lib/lifecycle.js:68-194` tem `upsertOnSubscribe` (`:90`), `setPlan` (`:93`), `aiRg` (`:115`) e `subscribe` (`:119`), e nenhum seed ou pack; `find db db-platform -name '*.csv'` → vazio.
- **Por que não foi corrigido aqui:** instalar pack no subscribe muda a decisão de ativação (ADR-0022/ADR-0024: publicar não é ativar) e precisa do aval do operador sobre o que um tenant novo recebe sem pedir.
- **Critério de aceite:** num tenant recém-assinado, antes de abrir o assistente, `SELECT count(*)` de `ContentPacks`, `Rules` e `RuleMatrices` no container devolve valores maiores que zero — **ou** o ADR-0007 r.2 deixa de incluir seed e pack.
- **Prioridade Baixa.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado A132 (classe D13).

### [rev] DT-CTX-KNOBS-SEM-SCRIPT-VERSIONADO-01 — knob por tenant se edita por script local que não existe no repositório

- **Tipo:** Operação sem artefato versionado.
- **O que acontece:** o ADR-0007 r.3 define operação por runbooks e scripts versionados, com knobs por tenant "editados por script" (`ADR-0007-operacao-provider-sem-servico-interno.md:15`). Nenhum arquivo versionado edita `TenantSettings`: o único que a toca é `scripts/probe-admin-upsert.js`, que sonda e limpa a linha (`:5`, `:14`). O `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md:147-148` manda fazer INSERT por um `diag.js` local, "até a F6 expor API".
- **O que a revisão mediu (2026-09-11):** `grep -rln TenantSettings scripts` → só `probe-admin-upsert.js`; `find diag*.js` → vazio.
- **Por que não foi corrigido aqui:** o script de operação precisa de decisão sobre quem o executa e com que credencial, e a alternativa (expor API) é entrega de produto.
- **Critério de aceite:** existe em `scripts/` um arquivo versionado que grava e lê `TenantSettings` por tenant, citado pelo runbook no lugar do `diag.js` local.
- **Prioridade Baixa.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado A133 (classe D13).

### [rev] DT-CTX-LINT-DIVERGE-TEMPLATE-01 — duas guardas do `lint:docs` divergem do template sem registro

- **Tipo:** Divergência de golden path não retropropagada.
- **O que acontece:** duas guardas do `lint:docs` existem no MCE e não no `mav-cap-template` 1.5.0: o mapa de roteamento de ADRs (`scripts/lint-adr-principle.js:92-101`, `:103`) e a regra de âncora numerada externa com MVP (`scripts/lint-doc-links.js:122-140`, `:202-209`), ambas nascidas em `544025b`. O `TEMPLATE_VERSION` só declara pendente a metodologia 1.6.0, e nenhuma DT registrava a diferença.
- **O que a revisão mediu (2026-09-11):** `diff` template × MCE acusa `+checkAdrRoutingMap` e `+ancora-numerada-externa`; `git log -S` aponta `544025b` nas duas; `grep retropropag docs/debt` → vazio.
- **Por que não foi corrigido aqui:** retropropagar para o template é trabalho em outro repositório, fora do perímetro desta revisão.
- **Gatilho para reabrir:** a próxima versão do `mav-cap-template` — ou as duas guardas sobem para o template e o `TEMPLATE_VERSION` passa a declará-las, ou o MCE registra a divergência como intencional.
- **Prioridade Baixa.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado A142 (classe D15).

### [rev] DT-CTX-NAV-USHELL-SEM-GARANTIA-01 — a degradação da navegação por intenção não é garantida no Work Zone

- **Tipo:** Premissa de plataforma sem medida (depende de sessão no launchpad).
- **O que acontece:** `toApp` conta com duas rejeições que o `sap.ushell.d.ts` não garante — `getServiceAsync` rejeitar para serviço inexistente e a navegação rejeitar quando falha, documentada como "might never reject or resolve" (`:1139`, `:6127`, `:4405`). A degradação para a URL direta, prometida em `apps/ctx-sources/webapp/ext/lib/nav.js:30-32` e implementada em `:133-147`, portanto não é garantida no Work Zone; `tools/test-nav.js:68-81` cobre só a superfície sem launchpad.
- **O que a revisão mediu (2026-09-11):** o ramo "Launchpad mais antigo" (`nav.js:137-141`) só se exercita num FLP abaixo de 1.120, que o `minUI5Version` 1.136.0 exclui.
- **Por que não foi corrigido aqui:** saber o que acontece exige um tenant com o `ctx-sources` no Work Zone e um usuário sem o app de destino atribuído — ato do operador, registrado na §4.3 da revisão.
- **Gatilho para reabrir:** abrir o `ctx-sources` no Work Zone com um Admin sem o `ctx-onboarding` atribuído, clicar "Conectar um sistema" e registrar se aparece o warning e a ida para `/ctx-onboarding/`, ou se a promessa fica pendente.
- **Prioridade Baixa.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado B75 (classe D2).

### [rev] DT-CTX-NOTIFY-BINDINGS-SEM-DESTROY-01 — bindings do `ctx-notify` criados a cada leitura e nunca destruídos

- **Tipo:** Consumo de recurso sem medida (a permanência no modelo é inferida).
- **O que acontece:** cada `_loadAll` cria dois `bindList` e cada action um `bindContext`, sem nenhum `destroy` — seis chamadores (`apps/ctx-notify/webapp/controller/Settings.controller.js:165-192`, em especial `:173-174`; `:269-301`; `:502-511`, em especial `:503`). O único `destroy` do arquivo (`:96`) é de fragmentos. Além disso, `_loadAll` troca `_oSettingsList` na hora, mas `_oSettingsCtx` só quando a leitura resolve: se a releitura falha, `_setDigest` continua usando o contexto da lista abandonada.
- **O que a revisão mediu (2026-09-11):** `grep` de `bindList|bindContext|destroy(` devolve `:173`, `:174`, `:503` e o único `destroy` em `:96`; `_loadAll` é chamado em `:79`, `:275`, `:280`, `:315`, `:320` e `:398`. A permanência dos bindings no `ODataModel` V4 **não foi medida** — é o que decide o tamanho do problema.
- **Por que não foi corrigido aqui:** sem a medida de permanência não se sabe se é vazamento ou ruído; e o defeito do contexto abandonado tem correção própria, registrada como item do par sucessor.
- **Gatilho para reabrir:** contar bindings do modelo (ou tirar um heap snapshot) depois de N alternâncias do Switch no `ctx-notify` — crescendo com N, a DT vira correção.
- **Prioridade Baixa.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado B84 (classe D3).

### [rev] DT-CTX-INSTANTE-AUSENTE-NA-PORTA-01 — evento sem instante entra na época, e recusá-lo descartaria evento real

- **Tipo:** Decisão de produto com medição faltando (a correção está especificada; o que falta é saber se ela descarta dado legítimo).
- **O que acontece:** os três produtores de `srv/connectors/normalize.js` carimbam `new Date(0)` quando o registro não traz instante (`raw.time`, `ce.time`, `raw.created_at`). O evento entra em 1970 e **nenhum consumidor declara o efeito**: o watchdog dá a fonte por muda (`srv/connectors/watchdog.js`), a agregação junta tudo na janela da época e o arquivamento o manda para uma janela que ninguém vai buscar. Carimbar o relógio de agora é proibido pelo motivo já escrito no arquivo — o mesmo evento reentregue mudaria de `payloadHash` e a dedupe pela UNIQUE deixaria de funcionar.
- **O que a onda 3.1 mediu (2026-09-12):** a correção do A14 — recusar o evento na porta com erro tipado — foi **implementada e revertida**. Dos **55** payloads de referência do audit log (`test/fixtures/auditlog-payloads-referencia.json`, recortados cerca a cerca do catálogo real, com a linha de origem em cada caso), **16 não trazem `time`** — 29%. Com a recusa aplicada, `test-pack-areas` e `test-rule-vocabulario` reprovaram com `The 'time' field is required.` Descarte de evento é irreversível, e não há como distinguir, pelo fixture, se o instante falta no payload REAL do BTP ou se o recorte do catálogo o perdeu.
- **Por que não foi corrigido aqui:** a pergunta que decide é externa ao repositório — **o Audit Log do BTP emite `time` em todo registro?** Se emite, a recusa é segura e os 16 fixtures precisam do campo; se não emite, recusar apaga quase um terço dos eventos de auditoria do cliente, e a saída é outra (marcar o instante como desconhecido sem descartar, o que hoje exigiria schema change).
- **Gatilho para reabrir:** colher uma janela de 24 h do Audit Log do DEV e contar registros sem `time` (`SELECT` no container do tenant ou probe do conector). Zero registros sem instante ⇒ aplicar a recusa e completar os fixtures. Registros sem instante ⇒ decidir a representação do instante desconhecido, que é decisão de produto e provavelmente de schema.
- **Critério de aceite:** `grep -c "new Date(0).toISOString()" srv/connectors/normalize.js` → 0 **e** nenhuma suíte reprovando por instante ausente **e** a decisão registrada com o número medido no DEV.
- **Prioridade Média.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado A14 (classe D3); medição na onda 3.1 do PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.

### [rev] DT-CTX-ERRO-NAO-TIPADO-INDISCRIMINAVEL-01 — a correção do A145 está aplicada e NÃO é provável pela bancada

- **Tipo:** Correção aplicada sem discriminador (o mecanismo mudou; o efeito não é observável por onde a suíte olha).
- **O que foi corrigido:** os dois `catch` de `listSourceCandidates` e `checkSourceDestination` (`srv/service.js`) deixaram de converter **qualquer** erro em rejeição tipada. Agora só o que tem `code` **e** `status` vira resposta de negócio; o resto é relançado, no molde do irmão da mesma classe no próprio arquivo (`publishMatrix`).
- **O que a onda 3.2 mediu (2026-09-12):** a mutação que desfaz a correção (`ML8a`/`ML8b` — voltar a `catch (e) { return req.reject(e) }`) **NÃO derruba** o caso `TC-AJ-SVC-9`: com um `TypeError` forçado dentro da lib, `req.reject(e)` e `throw e` produzem a **mesma resposta** — mesmo status e a mesma mensagem propagada pelo CAP. O que de fato muda fica fora do alcance da suíte: relançado, o erro sobe como defeito não tratado e é o log/alerta que o vê.
- **Por que fica como dívida:** o item está no estado que este PLAN chama de "declarado, não provado". A correção é o molde certo e não regride nada — mas nenhuma mutação a defende, e por isso ela pode ser desfeita por acidente sem que a bateria acuse.
- **Gatilho para reabrir:** quando houver como observar o caminho de erro **fora da resposta HTTP** — um coletor de `error` do serviço na bancada, ou a asserção sobre o que o logger recebeu. Aí o caso passa a discriminar e a DT fecha com a mutação derrubando-o.
- **Critério de aceite:** a mutação `ML8a`/`ML8b` derruba `TC-AJ-SVC-9`, registrado no anexo da onda com a saída real.
- **Prioridade Baixa.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado A145; medição na onda 3.2 do PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.

### [rev] DT-CTX-ESCOPO-CONGELADO-SEM-REGISTRO-01 — o escopo da conversa vive só nas FKs, e elas são anuláveis

- **Tipo:** Decisão de produto com consequência de modelo (a correção é clara; falta escolher ONDE o escopo congelado passa a viver).
- **O que acontece:** o teto de consumo de um turno é montado a partir das FKs de escopo da conversa (`system`, `source`, `matrix` de `AiConversations`). As três são **ANULA** no mapa de integridade (`srv/lib/referential-integrity.js`): apagado o sistema, a fonte ou a matriz, a FK vira nula, a normalização produz `{}` e o teto passa a ser **o tenant inteiro** — numa conversa que `srv/ai-service.cds` declara de escopo congelado e imutável (ADR-0038 r.1). O contrato promete um recorte; o runtime entrega o todo, e em silêncio.
- **O que a onda 3.3 mediu (2026-09-12):** a correção especificada — recusar o turno, ou preservar o teto congelado — **não é implementável com o modelo atual**. `AiConversations` guarda o escopo APENAS nas três FKs; não há nenhum outro registro dele. `AiTraces` não ajuda: `executedPlan` (`srv/lib/ai/context-builder-scoped.js`) devolve o `analysis`, não o escopo. Com as três FKs nulas, o código não distingue **a conversa que nasceu sem escopo** — teto do tenant inteiro, legítimo e em uso — **da conversa que tinha escopo e cujo alvo foi apagado**. Não há teto congelado a preservar, porque ele nunca foi gravado; e recusar toda conversa com FKs nulas e turnos derrubaria o uso legítimo.
- **Por que não foi corrigido aqui:** as três saídas custam decisões que esta onda não tem mandato para tomar — (a) gravar o escopo congelado na própria conversa, que é **schema change** e a §2 do PLAN declara "Sem schema change", com a porta do CSN por hash caindo; (b) as três arestas deixarem de ser ANULA, o que muda o que acontece ao excluir sistema/fonte/matriz e é decisão de produto sobre exclusão; (c) deduzir o escopo de um artefato existente, que hoje não existe.
- **Gatilho para reabrir:** a decisão entre (a) e (b). Escolhida (a), a coluna entra numa onda que admita schema change e a guarda passa a comparar FKs × congelado. Escolhida (b), o mapa de integridade muda e a FK deixa de poder ficar nula.
- **Critério de aceite:** conversa cujo alvo de escopo foi anulado ou é **recusada** com erro tipado, ou continua com o **teto congelado** — e o caso que prova isso derruba a mutação `MP2`, com a saída no anexo da onda.
- **Prioridade Média.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado A6 (classe D3); medição na onda 3.3 do PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.

### [rev] DT-CTX-IA-TRES-CORRECOES-SEM-DISCRIMINADOR-01 — A79, A135 e A39 estão aplicados e nenhuma mutação os defende

- **Tipo:** Correções aplicadas sem discriminador (o mecanismo mudou; a bancada não distingue o antes do depois).
- **O que foi corrigido, e está no código:** (a) **A79** — a tx2 re-confere a origem antes do INSERT da conversa bifurcada (`srv/ai-service.js`); origem sumida ⇒ `branchOf_ID` nulo com `branchContext` preservado, nunca um ponteiro para linha inexistente. (b) **A135** — o plano gravado passa pela fronteira nomeada `executedPlan(context)` em vez de espalhar `context.analysis`, de modo que `analysisFallback` chega ao `AiTraces.plan` e ao `ChatResult.plan`. (c) **A39** — `TC-IAC-21` deixou de aferir texto do fonte e passou a **executar** `usageDeErro` nas três formas em que o provedor entrega o uso junto do erro, e `TC-IAC-7` virou `TC-AJ-IAC-1`, que roda a corrida de dois cliques contra o serviço.
- **O que a onda 3.3 mediu (2026-09-12):** as três mutações correspondentes **não derrubam caso nenhum**. Para A79 e A135, o motivo é direto: os casos que os discriminariam **não foram escritos** — exercitar a exclusão da origem *entre duas transações* e forçar o fallback de análise *ponta a ponta* exige injeção em ponto que a bancada não expõe hoje. Para A39, a mutação que remove o `catch` da UNIQUE deixa `TC-AJ-IAC-1` **verde**: com `Promise.all` de duas chamadas ao mesmo achado, o sqlite serializa e a segunda vira cache hit — a colisão nunca acontece, e o `catch` não é alcançado. É o mesmo limite de driver que a onda 2 encontrou no observador externo.
- **Por que fica como dívida:** as três correções são o molde certo e nenhuma regride (a bateria fecha em `68 suíte(s): 67 pass, 0 fail, 1 skip`), mas estão no estado que este PLAN chama de "declarado, não provado": podem ser desfeitas por acidente sem que a bateria acuse.
- **Gatilho para reabrir:** (a) A79 — um gancho que apague a conversa de origem entre a tx de estado e a tx2 (o ponto existe: o `preparo` e o INSERT são transações distintas); (b) A135 — um caminho que force `analysisFallback` no builder e leia o plano gravado no trace; (c) A39 — um dublê de banco que **produza** a violação de UNIQUE em vez de esperar a corrida acontecer no sqlite.
- **Critério de aceite:** as três mutações derrubam o caso nomeado, com a saída real no anexo da onda.
- **Prioridade Média.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achados A79, A135 e A39; medição na onda 3.3 do PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.

---

## §27 — Compatibilidade do catálogo SENTINEL

### DT-CTX-VOCABULARIO-POR-CONECTOR-01 — conformidade do produtor e diagnóstico de dados para regras importadas

- **Tipo:** lacuna de enriquecimento/conformidade do adaptador e de diagnóstico de conteúdo, identificada na análise de 2026-09-16. O ID é preservado; sua resolução não exige tornar o motor dependente da fonte.
- **Evidência:** `srv/lib/rule-attributes.js` gera a união de `FIELD_LISTS`; `srv/service.js` passa as chaves dessa união para `compile`. O campo `isSystemUser` pertence a AUDITLOG, mas não a `CF_FIELDS` em `srv/connectors/normalize.js`. A regra `ACCESS_PRINCIPAL_GRANT/CF_EVENTS` do SENTINEL compila com esse catálogo e retorna `false` para a concessão humana sintética que retorna `true` após o enriquecimento do SENTINEL.
- **Reprodução:** `node docs/work/anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/medir.cjs`; [sondas.json](../work/anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/sondas.json), objeto `cf`: `compiledByCTX="ok"`, `ctxHasIsSystemUser=false`, `sentinelMatch=true`, `ctxMatch=false`. Amostra sintética, sem tenant; não demonstra regra instalada nem incidente em produção.
- **Impacto:** compilação válida não prova cobertura de uma detecção pelos dados produzidos. O `false` da sonda é compatível com a semântica do avaliador diante de atributo ausente; a equivalência pretendida depende do enriquecimento que o adaptador fornece.
- **Tratamento proposto:** contrato declarado do produtor, fixtures de normalização/derivados e diagnóstico contextual na simulação/importação. A definição permanece validada pela linguagem e pelo vocabulário global injetado. Particularidades de CF/IAS/etc. não entram no compilador, e a ausência legítima em ramo opcional ou `not exists` não torna uma regra inválida.
- **Critério de aceite:** casos positivos/negativos do enriquecimento comprovam a intenção da variante; importação não afirma equivalência sem essa evidência; simulação explica a ausência relevante sem bloquear genericamente campos por origem. Provar que adicionar o adaptador não altera o avaliador ou seus consumidores. A dívida permanece aberta: a proposta documental não é correção funcional.
- **Prioridade Média.**
- **Parte já entregue (E2, 2026-09-16):** a **simulação contextual** que o tratamento proposto pedia chegou — `dryRunRule` aceita amostra colada (`sampleEvents`) e `dryRunMatrix` simula a matriz publicada numa fonte com a política efetiva de cada vínculo, os dois devolvendo `notified`/`suppressed` e a origem de cada campo. Quem investiga uma detecção que não saiu já consegue reproduzi-la sobre um evento colado, sem depender de dado ingerido (par em `docs/work/done/PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md`). **A DT permanece ABERTA pelo mesmo motivo de sempre:** simular explica o que o dado diz, não produz o dado que falta.
- **Parte já entregue (E1, 2026-09-16):** o lado do **diagnóstico** foi atendido — `dryRunRule` com `explain: true` devolve, por evento da amostra, a condição avaliada nó a nó com `present` e `result`, que é o que distingue "o atributo não veio deste produtor" de "veio e não casou"; e `listRuleAttributes` passou a publicar `personalData`, para que a tela decida o que mostrar. Observado no HANA do tenant (par em `docs/work/done/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md`). **A DT permanece ABERTA**: o que falta é o outro lado, o **enriquecimento do produtor** — `isSystemUser` e demais derivados no adaptador CF, com fixtures positivas e negativas —, que é trabalho de E4/E5. Nenhuma linha de diagnóstico substitui o dado que o mapper não produz.
- **Origem e esforço:** [análise de compatibilidade](../work/anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/analise.md); encaminhamento no [master do motor agnóstico](../work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md), entregas E1 (diagnóstico, feita) / E2 (simulação contextual, feita) / E4 / E5.

---

## §28 — Integração das entregas do motor agnóstico

### DT-GIT-PREREQ-MOTOR-E1 — E1 e E2 estão no working tree, não na main

- **Tipo:** dívida de **integração**, não de código. Nenhuma linha de produto está errada; o que falta é o ato do operador.
- **Evidência (2026-09-16, ETAPA 0.1 do PROMPT da E2):** `git blame -L1282,1282 srv/service.js` → `00000000 (Not Committed Yet)`; `git status --short` lista `srv/lib/rule-describe.js`, `test/lib/test-rule-contrato.js`, `test/integration/test-rule-contrato-service.js` e `scripts/probe-contrato-runtime.js` como untracked. O último commit que tocou `srv/service.js` é `2b533ef` (ondas 1-5 da revisão).
- **Impacto:** as duas entregas do motor agnóstico (E1 e E2) editam os **mesmos blocos** de `srv/service.js` e `srv/service.cds`. Enquanto vivem só no working tree, qualquer `git checkout`/`stash` mal calibrado leva as duas juntas, e o DEV já está deployado com elas — o que torna a árvore de trabalho a única cópia do que está em produção no ambiente de desenvolvimento.
- **Tratamento:** o operador integra as duas entregas na main, na mesma janela. Operações git são exclusivas dele ([PROMPT_GUIDE §7.2](../process/PROMPT_GUIDE.md)), e por isso a execução registrou a dívida em vez de commitar.
- **Critério de aceite:** `git blame` da linha do helper `validarDefinicao` em `srv/service.js` sem `00000000`, e `git status --short` sem os quatro arquivos untracked da E1.
- **Gatilho para reabrir:** não se aplica — fecha quando a integração acontecer.
- **Prioridade Alta** (não pelo risco técnico, mas porque cresce a cada entrega que empilha no mesmo working tree).
- **Origem:** execução do `PROMPT_CTX_MOTOR_POLITICAS_E_SIMULACAO`, finding `F0-git`.

## §29 — Apuração transversal de consumo (PROMPT_CTX_MEDICAO_TRANSVERSAL)

### DT-CTX-CANAL-API-CLIENTE-TECNICO-01 — a rota HTTP do canal `API` não tem cliente técnico autorizado

- **O que acontece:** a fronteira de canal apura `channelCalls/API` para requisição OData de `system-user` que **conclui** (`srv/lib/metering/channel.js#odata`). O token client-credentials da instância `mav-ctx-auth` é reconhecido como `system-user` (medido: `docs/work/anexos/PLAN_CTX_MEDICAO_TRANSVERSAL/etapa0-system-user.txt`), mas chega ao `MainService` com scope só `uaa.resource` — `$metadata → 403`. `xs-security.json` não declara `authorities`, então nenhum cliente técnico consegue hoje uma leitura autorizada pela rota pública, e o `+1` do elo 5 só foi provado pelo handler real no serviço servido dentro do droplet (`scripts/probe-medicao-runtime.js`, E5), não por HTTP.
- **Impacto:** o produto ainda não tem um caminho de integração técnica autorizado; quando o primeiro integrador (ou o adaptador MCP/A2A das IA-F7/F8) chegar, a decisão de COMO autorizar o cliente técnico (`authorities` na instância, service key com papel, ou instância/plano próprio) decide também o que a tarifa cobra por chamada.
- **Tratamento:** decisão de produto/segurança do operador; a apuração já está pronta e não muda com a escolha.
- **Critério de aceite:** `GET /odata/v4/main/Systems?$top=1` com token client-credentials → `200` e, após `METER_FLUSH_MS`, `channelCalls/API +1` no `SELECT` do runbook §5.6; o mesmo `GET` com token de usuário → contador inalterado.
- **Gatilho para reabrir/fechar:** o primeiro cliente técnico do produto (integração de cliente ou adaptador de canal de IA).
- **Prioridade Média.**
- **Origem:** [PROMPT_CTX_MEDICAO_TRANSVERSAL](../work/PROMPT_CTX_MEDICAO_TRANSVERSAL.md), findings F5 e F21 (2026-09-19).

### DT-CTX-ENGINES-NODE-SQLITE-01 — `engines.node >=20` deixa entrar um Node que não roda a suíte

- **O que acontece:** `package.json` declara `engines.node >=20`, mas `@cap-js/sqlite@3` carrega `node:sqlite` com `DatabaseSync.function`, que só existe a partir do Node 22.13 (e 23.4). Numa máquina com Node 22.12 as 30 suítes `cds.test` morrem com `ERR_UNKNOWN_BUILTIN_MODULE` (linha de base desta entrega: `75 suítes, 44 pass, 30 fail`), e o CI, que lê `engines` do `package.json`, aceitaria a mesma versão.
- **Impacto:** porta 2 impossível numa máquina que o próprio `engines` declara suportada; o desenvolvedor gasta a sessão diagnosticando o toolchain.
- **Tratamento:** alinhar `engines.node` ao requisito real do plugin (`>=22.13`), com o motivo no `package.json`, e conferir que o `node-version-file` do CI acompanha.
- **Critério de aceite:** `npm test` numa máquina com Node < 22.13 falha no `engines` (mensagem do npm), não em 30 suítes.
- **Gatilho para reabrir:** próximo bump de `@cap-js/sqlite` ou de Node.
- **Prioridade Baixa.**
- **Origem:** [PROMPT_CTX_MEDICAO_TRANSVERSAL](../work/PROMPT_CTX_MEDICAO_TRANSVERSAL.md), finding F2 (2026-09-19).

### DT-VALIDATION-RUNTIME-PENDING-16 — elo 6 da cadeia: a tela do `ctx-admin` com o extrato v2

- **Comando exato:** abrir o `ctx-admin` do tenant do DEV (`customer-consumer-subaccount`) num navegador com usuário `Viewer`/`Admin`, seção *Consumo e crédito*, depois do deploy de 2026-09-19 (shell `mav-ctx-shell_1.0.0.mtar`, operação `5357d0a6-…`).
- **Output esperado (concreto):** (1) a tabela mostra a linha **"Eventos ingeridos"** com unidades ≥ 2332 e a coluna **Regra** visível com "1 cr a cada 100 eventos"; (2) linhas **"Execuções de job · Varredura"** (regra "1 cr por execução") e **"Execuções de job · Extração de relatório"**; (3) o painel recolhido **"Incluído na assinatura (apurado, sem débito)"** abre e lista "Execuções de job · Ingestão por push", "Execuções de política · usage-sampler" (e as demais políticas), "Chamadas de canal · Entrega por push", cada uma com a regra "incluído na assinatura"; (4) o cabeçalho diz `pesos v2.0.0`; (5) nenhuma chave crua (`jobRuns`, `dimension.SCAN`) aparece na tela.
- **Bloqueador:** renderização exige navegador e credencial de usuário do DEV, ausentes na sessão de execução. Os elos 1 a 5 estão provados por `scripts/probe-medicao-runtime.js` (`final-cadeia.txt` do anexo); o contrato que a tela consome está provado pela bancada do shell (`AV-MET`, 238 casos).
- **Origem:** [PROMPT_CTX_MEDICAO_TRANSVERSAL](../work/PROMPT_CTX_MEDICAO_TRANSVERSAL.md), ETAPA 11 (2026-09-19). O par não sai de `docs/work/` antes desta confirmação.
