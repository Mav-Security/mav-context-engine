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
| [§8](#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) | F7 / UI e Work Zone (PROMPT_CTX_UI_WORKZONE) | ativa | 4 (1 represada) |
| [§10](#10--consolidação-do-front-end-do-shell-prompt_ctx_consolidacao_front) | Consolidação do front-end do shell (PROMPT_CTX_CONSOLIDACAO_FRONT) | ativa | 2 |
| [§11](#11--porta-push-event-mesh-prompt_ctx_ingestao_s4_push) | Porta push Event Mesh (PROMPT_CTX_INGESTAO_S4_PUSH) | ativa | 1 |
| [§12](#12--f6b--arquivamento-contínuo-prompt_ctx_arquivo_retencao) | F6b / Arquivamento contínuo (PROMPT_CTX_ARQUIVO_RETENCAO) | ativa | 1 |
| [§13](#13--m1--motor-dsl-prompt_ctx_motor_dsl) | M1 / Motor DSL (PROMPT_CTX_MOTOR_DSL) | ativa | 1 |
| [§14](#14--m3--motor-agregação-prompt_ctx_motor_agregacao) | M3 / Motor Agregação (PROMPT_CTX_MOTOR_AGREGACAO) | ativa | 1 |
| [§15](#15--correções-pós-revisão-da-m-exa-contagem-exactly-once) | Correções pós-revisão da M-EXA (contagem exactly-once) | ativa | 1 |
| [§16](#16--m5--porte-do-corpus-de-audit-log-prompt_ctx_motor_porte_regras) | M5 / Porte do corpus de Audit Log (PROMPT_CTX_MOTOR_PORTE_REGRAS) | ativa | 2 |

## §2 — F1 / SaaS multitenant (PROMPT_CTX_SAAS_MTXS)

### [F1] DT-CTX-PURGE-QUEUE-01 — purge-sweep em `setInterval`; migrar para a fila única de jobs `[⏸️ represada]`

- **Tipo:** Estrutural com gatilho (dependência de entrega futura)
- **Arquivos afetados:** `mtx/sidecar/lib/lifecycle.js` (`startSweepTimer`/`purgeSweep`), `mtx/sidecar/server.js`
- **Contexto:** o expurgo pós-grace roda em `setInterval` in-process no sidecar (boot+90 s, depois 6/6 h; knobs em [docs/runtime/lifecycle.md](../runtime/lifecycle.md)). Idempotente e seguro com `instances: 1`, mas fora da fila única de jobs que o ADR-0016 prescreve — duplicar a lib de claim/lease/fencing agora, antes de a F3 entregá-la, violaria o próprio ADR.
- **Impacto / Risco:** aceitável em DEV e com sidecar de instância única; escalar o sidecar horizontalmente ANTES da migração criaria corrida de sweep (mitigada pela idempotência das transições, mas sem claim atômico).
- **Gatilho (conferível) — REESCRITO em 2026-08-08:** ~~`ls docs/work/done/PROMPT_CTX_FILA*.md`~~ (glob nunca casaria: o par da F3 chama-se `PROMPT_CTX_JOB_ORCHESTRATION`). Novo gatilho **VERIFICÁVEL**: existir mecânica de fila aplicável a operações de **provider** — hoje não existe. Concretamente: `grep -rn "job-queue" mtx/sidecar/` → ≥1 hit, **ou** decisão registrada de criar fila de provider.
- **Reavaliação na entrega da F3 (2026-08-08): o gatilho NÃO dispara.** A fila entregue é **por tenant** — `Jobs` vive no container de cada assinante e o worker a percorre com `cds.tx({tenant})`. O purge-sweep é operação de **provider**: roda no sidecar, lê `Tenants` do container do provider e chama `DeploymentService` para deletar containers — não há tenant onde enfileirar esse job, e criar fila de provider só para ele seria uma segunda mecânica (violaria o ADR-0016 tanto quanto duplicar a lib). A DT permanece represada, com o texto acima corrigido.
- **Origem:** [PROMPT_CTX_SAAS_MTXS](../work/done/PROMPT_CTX_SAAS_MTXS.md) ETAPA 3/8 (2026-08-07) · reavaliada em [PROMPT_CTX_JOB_ORCHESTRATION](../work/done/PROMPT_CTX_JOB_ORCHESTRATION.md) ETAPA 11 (2026-08-08)

## §7 — Ciclo de vida de tenant (achado em operação)

*Sem DT ativa — as desta origem estão em [`../work/done/DIVIDA_TECNICA_RESOLVIDA.md`](../work/done/DIVIDA_TECNICA_RESOLVIDA.md).*

## §8 — F7 / UI e Work Zone (PROMPT_CTX_UI_WORKZONE)

### [F7] DT-CTX-I18N-BACKEND-01 ⚠️ PARCIAL — resíduo de i18n do backend (notificação, trilha, detalhes dinâmicos)

- **Tipo:** Cobertura incompleta de idioma (o grosso foi entregue)
- **Estado (2026-08-17):** as frentes 1 e 3 foram **entregues e validadas em runtime no DEV** por [PROMPT_CTX_I18N_BACKEND](../work/done/PROMPT_CTX_I18N_BACKEND.md): os bundles `_i18n/messages{,_pt,_en}.properties` existem com 59 chaves (42 códigos + 17 fragmentos `detail_*`), `buildError` resolve pelo bundle com fallback ao mapa embutido, os 16 call sites de `{detail}` viraram `msg('detail_*')` e o texto de content pack é servido no locale do request. Em 2026-08-17 o idioma canônico passou de pt para **inglês** ([ADR-0032](../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md), que substitui o ADR-0031): o padrão do produto e o gravado no banco são `en`, o português segue de primeira classe e é por ele que a resolução é exercitada. Observado no DEV com o código deployado e o HANA real: o tenant tem o texto gravado em pt (legado do ADR-0031) e o `after('READ')` serve **6/6 regras em inglês** sob `en`, o pt gravado sob `pt-BR` e inglês sob `ja-JP`, sem alterar nenhuma linha do banco. Detalhe, mutações e a prova de runtime na [RESOLVIDA §11](../work/done/DIVIDA_TECNICA_RESOLVIDA.md).
- **Resíduo REAL (é só isto que sobra):** (a) **digest/e-mail** — o renderer monta o texto no idioma do produto e o destinatário não tem locale modelado; exige decisão de produto ("idioma de quem recebe" é do tenant, do usuário ou da matriz?) e por isso não entrou; (b) `Jobs.lastError` — texto de exceção gravado como veio; (c) a marca `[TRUNCADO]` do Excel de evidência; (d) notas de `RuleVersions` escritas pelo `pack-sync`; (e) os `detail` **dinâmicos** de `rule-evaluator.js`/`content-packs.js`, que nascem de mensagem de exceção e não de chave.
- **Impacto / Risco:** menor que o original — a superfície que o cliente vê na tela (erros de API e texto de regra/matriz/pack) já responde ao `Accept-Language`. O resíduo aparece em e-mail e em trilha, não no fluxo interativo.
- **O que precisa ser feito:** derivar `PLAN_CTX_I18N_NOTIFY` **depois** da decisão de produto sobre idioma do destinatário; os itens (b)–(e) entram junto, por serem do mesmo eixo (texto que nasce fora de request).
- **Origem:** [PROMPT_CTX_UI_WORKZONE](../work/done/PROMPT_CTX_UI_WORKZONE.md) F18 (2026-08-10); reduzida ao resíduo por [PROMPT_CTX_I18N_BACKEND](../work/done/PROMPT_CTX_I18N_BACKEND.md) em 2026-08-16

### [F7] DT-CTX-WZ-SERVING-01 — serving da federação Work Zone bloqueado no managed approuter [⏸️ represada]

- **Tipo:** Dependência de terceiro (SAP) — configuração nossa completa e conforme os guias.
- **Sintoma:** no Work Zone do assinante os tiles aparecem, o intent resolve e o iframe autentica via IAS, mas o carregamento dos arquivos do app falha — `404` em `/<app-host-guid>.mavctxengine.<app>/~<deployId>~/Component.js` (rota inexistente no managed approuter) e `500 Invalid VCAP credentials for business service: html5-apps-repo part is missing` na rota `/<solução>.<app>/` (Error Log do Site Manager).
- **O que está comprovadamente correto** (matriz completa no [dossiê do incidente](../operations/incidents/2026-08-14-workzone-federation.md)): apps publicados no app-host com `sap.cloud.service`/`public`; CDM íntegro (endpoint 200, 12 entidades); assinatura com as 3 dependências e clones provados por token no tenant do assinante; canal validando 7/7; trust OIDC com Domain nas duas subaccounts; trusted domains no BTP e no IAS; instance destinations e CSP conforme o cenário de referência (partner-reference-application). Experimentos controlados descartaram id com hífen (rename com grupo de controle) e `sap.cloud` fora do root.
- **Hipóteses em aberto:** defeito/limitação no elo canal→serving do Work Zone para business solutions, instabilidade da plataforma, ou restrição da global account tipo BUILD.
- **Caminho:** chamado SAP ou tópico no SAP Community (texto pronto no fecho do dossiê); reteste barato: `curl https://mav-context-engine-dev.launchpad.cfapps.us10.hana.ondemand.com/mavctxengine.ctxonboarding/manifest.json` — deixar de responder 404/500 é o gatilho.
- **Não impeditiva:** o acesso oficial ao produto é o approuter customizado (fallback standalone do ADR-0013, runbook §8.2), funcionando de ponta a ponta. O ambiente de federação (canais, destinations, sites nas duas subaccounts) fica montado para reteste.
- **Origem:** decisão do operador em 2026-08-14 ao fechar a DT-VALIDATION-RUNTIME-PENDING-02 (registro na [RESOLVIDA §5](../work/done/DIVIDA_TECNICA_RESOLVIDA.md)).

### [F7] DT-CTX-CHECKDEST-RUNTIME-01 — três camadas de checkSourceDestination sem observação em runtime

- **Tipo:** Validação de runtime pendente (herdada da DT-VALIDATION-RUNTIME-PENDING-02; ato do operador).
- **O que falta observar:** `POST /main/checkSourceDestination` com `{"destinationName":"Central_Audit_Log_Service"}` e token do assinante — uma vez com a destination sadia (`{"ok":true,"stage":"CREDENTIAL","connectorType":"AUDITLOG"}`) e outra com o `clientSecret` adulterado no cockpit do consumer (`{"ok":false,"stage":"CREDENTIAL","code":"source_check_read_failed"}` com `HTTP 401` na message), exibida inline no passo Fonte do wizard com "testar de novo". A camada 3 é uma chamada de rede que nenhuma suíte executa — é ela que dá valor à ação.
- **Bloqueador:** exige sessão de usuário no navegador (o approuter recusa `client_credentials`) e uma destination de teste que possa ser quebrada e restaurada de propósito — atos do operador.
- **Origem:** resíduo da DT-VALIDATION-RUNTIME-PENDING-02, decisão do operador em 2026-08-14.

## §10 — Consolidação do front-end do shell (PROMPT_CTX_CONSOLIDACAO_FRONT)

### [CF] DT-VALIDATION-RUNTIME-PENDING-04 ⚠️ PARCIAL — falta só o discriminador do 403 de negócio (exige usuário Viewer)

- **ID:** DT-VALIDATION-RUNTIME-PENDING-04
- **Tipo:** Validação de runtime pendente, **reduzida ao resíduo** ([DT_GUIDE §4.3](../process/DT_GUIDE.md))
- **Severidade:** 🟠 Média
- **O que JÁ foi observado (2026-08-19, Chromium headless com sessão real, em 3 rodadas de correção + deploy):** a cadeia §5.2 do PLAN foi percorrida em navegador nos 7 apps. **Elo 2** — `window["ctx-session-guard"]` definido nos 7. **Elo 3** — cookies de sessão apagados e leitura disparada → overlay com título "Sessão expirada" e botão "Atualizar aplicação". **Elo 6** — nenhum MessageBox de negócio por trás do diálogo (contagem 0). **Elo 7** — banner "Conexão de rede perdida…" aparece ao ficar offline e some ao voltar. **Elo 8** — com `ctxUserLang=pt` o diálogo sai em português; com `en`, "Session expired" / "Reload application". Estado final por app: `ctx-launchpad`, `ctx-matrices` e `ctx-rules` sem nenhum erro; `ctx-sources` e `ctx-runs` só com ruído de infraestrutura do launchpad (`/sap/bc/lrep/*` 404 e telemetria do FLP 403 — pré-existentes, e o próprio UI5 registra "Application startup continues without data from this storage"); `ctx-settings` com o 403 do handshake de CSRF, que é o fluxo normal do `ODataModel` V4 e conclui com dados (`200 $metadata` → `403 $batch` → `200 HEAD` → `200 $batch`).
- **Resíduo (é só isto):** **elo 5 — o discriminador do 403 de NEGÓCIO.** Com um usuário só-`Viewer`, disparar uma mutação e confirmar MessageBox "Sem permissão" **sem** diálogo de sessão por cima.
- **Passos exatos:** criar (ou receber) um usuário com apenas a role collection de `Viewer` no tenant `customer-consumer-subaccount`; abrir `https://customer-consumer-subaccount-mav-ctx-shell.cfapps.us10-001.hana.ondemand.com/ctx-matrices/?sap-ui-language=pt` com ele; tentar publicar ou alterar uma matriz.
- **Output esperado concreto:** `MessageBox` com título "Sem permissão" trazendo a mensagem do backend; `document.getElementById("ctx-session-expired-overlay")` → `null`; `window["ctx-session-guard"].isExpired()` → `false`.
- **Bloqueador:** não existe usuário sem permissão de escrita no tenant de teste — com `admin@test.com` toda mutação é autorizada e o 403 de negócio não chega a acontecer. **Gatilho:** existir esse usuário.
- **Por que não bloqueou o arquivamento do par (decisão do operador, 2026-08-19):** o lado do CÓDIGO está provado por teste discriminador — `tools/test-session-guard.js` prova que 403 **nunca** dispara o diálogo (em nenhuma forma, nem com desafio de CSRF) e `tools/test-api-error.js` prova que o 403 mostra "Sem permissão" com e sem o guard carregado. O que falta é a confirmação em tela de um caminho já coberto por mecanismo.
- **Origem:** [PROMPT_CTX_CONSOLIDACAO_FRONT](../work/done/PROMPT_CTX_CONSOLIDACAO_FRONT.md), ETAPA 7 (2026-08-18); reduzida ao resíduo em 2026-08-19, após a varredura de navegador.

### [CF] DT-CTX-UI5-TEMPLATE-SHAREABLE-01 — `[FUTURE FATAL]` de `templateShareable` no ctx-onboarding

- **ID:** DT-CTX-UI5-TEMPLATE-SHAREABLE-01
- **Tipo:** Dívida de compatibilidade com versão futura do framework
- **Severidade:** 🟡 Baixa
- **Sintoma:** no boot do `ctx-onboarding`, o UI5 loga `[FUTURE FATAL] During a clone operation, a template was found that neither was marked with 'templateShareable' (true or false) nor has a parent's aggregation name`. É um binding de agregação numa view usando template sem a marcação explícita.
- **Impacto / Risco:** nenhum hoje — a tela funciona e o wizard opera. Mas o próprio UI5 classifica como `FUTURE FATAL`: numa versão futura deixa de ser aviso e passa a derrubar o app.
- **O que precisa ser feito:** localizar o `template` da agregação nas views do `ctx-onboarding` e marcar `templateShareable="false"` (ou `"true"`, se o template for reaproveitado entre clones — a escolha errada troca um defeito por outro).
- **Fora do escopo de onde foi achada:** o [PROMPT_CTX_CONSOLIDACAO_FRONT](../work/done/PROMPT_CTX_CONSOLIDACAO_FRONT.md) não tocou nenhuma view — o aviso é pré-existente e só ficou visível porque a varredura de navegador passou a ler o console do browser.
- **Origem:** varredura de navegador do [PROMPT_CTX_CONSOLIDACAO_FRONT](../work/done/PROMPT_CTX_CONSOLIDACAO_FRONT.md), 2026-08-19.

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
- **Arquivos afetados:** `srv/connectors/archive.js` (`probeDestination`, `storageTarget`), `srv/lib/tenant-storage.js` (`clientFromDestination`), `srv/service.js` (`checkArchiveDestination`/`setArchiveMode`)
- **Sintoma:** o modo `PROVIDER` foi provado ponta a ponta no DEV (8 janelas arquivadas, bytes conferidos no bucket, expurgo e replay reais), mas o modo `TENANT_DESTINATION` **nunca tocou um Object Store de cliente**: não existe hoje, no tenant de teste, uma Destination `MAV.connectorType=ARCHIVE` apontando para bucket S3 com credencial válida. O caminho está coberto por teste (TC-ARC-3/9/10/11 com stub de storage que consome streams reais) — o que falta é a rede.
- **Impacto / Risco:** três pontos só a chamada real decide — (1) o endpoint do provedor aceita o `endpoint`/`region` como `clientFromDestination` os monta; (2) a credencial `BasicAuthentication` (User=access key, Password=secret) chega no formato que o SDK espera; (3) a sonda (PUT → HEAD → DELETE de `ctx-archive/__probe/<uuid>`) passa com a permissão mínima documentada. Divergência em (1) ou (2) faz `setArchiveMode` recusar sempre — falha **fechada**, nunca silenciosa: o arquivo continua indo para o bucket do provider e o expurgo segue guardado pelo watermark.
- **O que precisa ser feito (comando exato + output esperado):**
  1. Criar no cockpit da subaccount do assinante a Destination pela receita de [04_Extracao_e_Evidencia.md §12.4](../api/04_Extracao_e_Evidencia.md) (`Type=HTTP`, `BasicAuthentication`, `MAV.connectorType=ARCHIVE`, `MAV.bucket`, `MAV.host`, `MAV.region`).
  2. `POST /main/checkArchiveDestination { "destinationName": "CTX_ARCHIVE" }` → **esperado:** `200` com `{ ok: true, stage: 'PROBE', code: '', message: "Archive destination 'CTX_ARCHIVE' verified: probe object written, read and removed in your bucket." }`.
  3. `POST /main/setArchiveMode { "mode": "TENANT_DESTINATION", "destinationName": "CTX_ARCHIVE" }` → **esperado:** `200` com `mode = TENANT_DESTINATION`; o próximo objeto arquivado nasce com `objectKey` começando em `ctx-archive/` (sem `t_<hash>/`) e o `GET`/`gunzip` do objeto **no bucket do cliente** devolve `recordCount` linhas.
  4. Adulterar a credencial da Destination → o job `ARCHIVE` seguinte termina `FAILED` com `lastError` tipado, `archiveWatermarkTo` **não** avança e a fonte para de perder linha na retenção (fail-closed, provado no `PROVIDER` — aqui é a repetição no canal do cliente).
- **Bloqueador:** não existe bucket de cliente nem Destination `ARCHIVE` na subaccount de teste, e criar uma exige acesso ao cockpit **e** uma conta de Object Store fora do provider (ato do operador, com credencial que o produto deliberadamente não custodia).
- **Origem:** ETAPA 8 do [PROMPT_CTX_ARQUIVO_RETENCAO](../work/done/PROMPT_CTX_ARQUIVO_RETENCAO.md), 2026-08-19.

## §13 — M1 / Motor DSL (PROMPT_CTX_MOTOR_DSL)

### [M1] DT-CTX-RULES-DOTPATH-HELP-01 — texto de ajuda do `ctx-rules` ensina dot-path que o motor não executa

- **ID:** DT-CTX-RULES-DOTPATH-HELP-01
- **Tipo:** Defeito de conteúdo de UI (texto), com o mecanismo do fecho já entregue
- **Severidade:** 🟠 Média
- **Arquivos afetados:** `mav-context-engine-shell/apps/ctx-rules/webapp/i18n/i18n.properties:127` (`ttFieldExample=Exemplo: usuario.email`) e `:242` (`help_field=… Escreva o caminho do dado usando pontos, como em usuario.email …`), mais os equivalentes no bundle `i18n_en.properties`
- **Sintoma:** a ajuda do formulário de regra ensina o operador a escrever `usuario.email` (dot-path). O avaliador — nos DOIS modos (ADR-0033) — resolve `field` por **lookup plano** no evento normalizado: não existe dot-path, e o campo real é `actorId`. Quem segue a ajuda escreve uma regra sintaticamente aceita que **nunca casa nada**.
- **Impacto / Risco:** regra silenciosamente inerte criada de boa-fé — exatamente a classe de falha silenciosa que o produto caça. Mitigação existente: o dry-run mostra 0 matches, e desde o M1 o vocabulário REAL é servido por `GET /main/listRuleAttributes()` (30 chaves sem ponto, com rótulo/descrição/exemplo em pt/en, geradas do normalizador — `srv/lib/rule-attributes.js`).
- **O que precisa ser feito:** reescrever `help_field`/`ttFieldExample` (pt e en) para chaves planas com exemplos do catálogo real (ex.: `actorId`, `eventType`), preferencialmente consumindo `listRuleAttributes` no próprio formulário (ComboBox de campo em vez de Input livre). É entrega de UI da frente **M4** (`PLAN_CTX_MOTOR_UI_AUTORIA` — construtor de regra), que já vai reescrever esse formulário; corrigir só o texto antes disso é aceitável como quick-fix se o M4 atrasar.
- **Bloqueador:** nenhum técnico — aguarda a frente M4 (dona do formulário) para não editar duas vezes o mesmo texto.
- **Origem:** ETAPA 10 do [PROMPT_CTX_MOTOR_DSL](../work/done/PROMPT_CTX_MOTOR_DSL.md), 2026-08-21 (finding do PLAN §0.1, medido no levantamento de paridade).

## §14 — M3 / Motor Agregação (PROMPT_CTX_MOTOR_AGREGACAO)

### [M3] DT-CTX-DRYRUN-SAMPLE-ORDER-01 — a simulação amostra uma fatia arbitrária da base, e para agregação isso subnotifica

- **ID:** DT-CTX-DRYRUN-SAMPLE-ORDER-01
- **Tipo:** Defeito de contrato de simulação (amostragem sem ordem definida)
- **Severidade:** 🟠 Média
- **Arquivos afetados:** `srv/service.js:1031` (`SELECT.from(Events).columns(…).limit(limit)` — sem `ORDER BY`), teto em `srv/service.js:104` (`DRY_RUN_MAX_EVENTS = 5000`)
- **Sintoma:** quando a base do tenant tem mais eventos que `maxEvents`, o `limit` sem `ORDER BY` devolve uma fatia **arbitrária** — não "os mais recentes", como o nome do parâmetro sugere. **Medido no DEV em 2026-08-21:** base com 667 eventos; `dryRunRule` com `maxEvents: 500` sobre uma regra de agregação (janela 10m, `gte 3`) devolveu `matched=0`; a mesma regra com `maxEvents: 5000` (`evaluated=667`) devolveu `matched=1`. O grupo existia nas duas vezes — a fatia de 500 o partiu.
- **Impacto / Risco:** para regra de **agregação** o erro é sistemático e sempre para menos: o grupo precisa estar **inteiro** na amostra para cruzar o limiar, e uma fatia arbitrária o fragmenta. O operador simula a regra que acabou de escrever, vê `matched=0` e conclui que a regra está errada — quando o que falhou foi a amostra. Para regra de evento o efeito é diluído (a taxa de casamento na amostra ainda é indicativa). Mitigação existente: `windowFrom`/`windowTo` estreitam o conjunto e tornam a simulação exata (provado no mesmo probe: `evaluated=5, matched=1`), e a limitação está declarada na doc de API.
- **O que precisa ser feito:** decidir a ordenação da amostra (`.orderBy('occurredAt desc')` é o candidato óbvio) **medindo o custo do sort em HANA**: não há índice declarado por `occurredAt` em `Events` (`db/schema.cds:436` — a única anotação é a UNIQUE de idempotência em `:449`), então ordenar a base inteira antes de cortar pode ser caro no tenant grande. Alternativa mais barata: derivar `windowFrom` padrão a partir da maior janela da definição quando o total excede o teto. Discriminador exigido: caso que semeia um grupo além do teto e exige `matched=1`.
- **Bloqueador:** nenhum técnico — é decisão de escopo com custo a medir. Herdeira natural é a frente **M4** (autoria/simulação na UI), dona da experiência de quem lê o resultado do dry-run.
- **Origem:** ETAPA 8 do [PROMPT_CTX_MOTOR_AGREGACAO](../work/done/PROMPT_CTX_MOTOR_AGREGACAO.md), 2026-08-21 (ELO6 da cadeia §5.2 — o elo inconclusivo foi o que revelou a amostragem).

## §15 — Correções pós-revisão da M-EXA (contagem exactly-once)

### [M-EXA] DT-VALIDATION-RUNTIME-PENDING-06 — correções F10/F11 sem observação em runtime (sessão CF expirada)

- **ID:** DT-VALIDATION-RUNTIME-PENDING-06
- **Tipo:** Validação de runtime pendente (DT_GUIDE §6.5)
- **Severidade:** 🟠 Média
- **Arquivos afetados:** `srv/lib/classifier.js` — `registrarContribuicao` (carimbo `recordedAt` medido no instante da ESCRITA — correção do F10) e `renovarLease` + a chamada por lote (correção do F11)
- **Sintoma:** as duas correções nasceram de revisão adversarial **posterior** ao arquivamento do par. O F10 foi reproduzido por script do cético — a fronteira de eras do expurgo cortava o lado errado e deixava **estado vivo com livro vazio**, produzindo falso negativo e recontagem ao mesmo tempo. Estão provadas localmente (suíte 52/52, caso novo `TC-EXA-7c`, mutação `M-EXA-11` derrubando-o com reversão por hash), mas **não observadas em HANA**: o DEV segue com o binário anterior. O F10 é **exclusivo do caminho HANA** — a sobreposição entre execuções não é executável em SQLite —, então é exatamente lá que a prova falta.
- **Impacto / Risco:** o DEV mantém o comportamento defeituoso até o redeploy; medição feita nele sobre a fronteira de eras mede o código antigo. O `.mtar` novo **já está construído** (`MBT exit=0`, artefato conferido carregando as duas correções) — falta só publicar.
- **(1) Comando exato:** `cf login` (ato do operador); depois, do caminho sem acento, `mbt build > /tmp/mbt.log 2>&1; MBT=$?` e `[ "$MBT" -eq 0 ] && cf deploy mta_archives/mav-context-engine_1.0.0.mtar -f`; conferir o binário no droplet com `cf ssh mav-ctx-srv -c "grep -c renovarLease /home/vcap/app/srv/lib/classifier.js"`; então rodar o probe dos elos F10/F11 (preparado em `scratchpad/probe-exa-f10.js`).
- **(2) Output esperado concreto:** o `grep` no droplet devolve **2**; o elo F10 devolve `revive de job antigo → livro=1, estado=1` (a contribuição sobreviveu) e **nunca** `livro=0`; o elo F11 mostra `leaseUntil` avançando entre lotes com o **mesmo** `holder`.
- **(3) Bloqueador (atualizado em 2026-08-23, tarde):** o bloqueio original (sessão CF expirada) foi resolvido pelo operador e **as 6 correções estão publicadas no droplet** — conferidas por `grep` uma a uma, incluindo F14/F15/F16/F17 da segunda rodada de revisão. O que impede a prova agora é **instabilidade do ambiente DEV após o religamento do HANA free tier**: o probe falha de forma intermitente em pontos diferentes (`Pool resource could not be acquired within 1s`, `Pool failed connecting to 'undefined'`, `could not get valid credentials from Service Manager`) e, na última tentativa, travou 10 minutos sem erro. O produto em si está saudável (worker processando o tenant normalmente). Mitigações já entregues: **pool configurado** nos dois `package.json` (raiz e sidecar, pitfall §2.2 — vale a partir do próximo deploy) e o probe (`scratchpad/probe-exa-f10.js`) ganhou warm-up com retry, pré-limpeza própria e wrappers corrigidos para tx de tenant (`db.run` cru resolvia tenant `undefined` em HANA — bug do instrumento, corrigido). **Caminho recomendado:** rodar os elos desta DT logo após o deploy da ETAPA 9 da M5, na mesma sessão — ambiente recém-deployado e aquecido, já com o pool novo valendo.
- **Origem:** revisão adversarial pós-execução do par [PROMPT_CTX_MOTOR_CONTAGEM_EXATA](../work/done/PROMPT_CTX_MOTOR_CONTAGEM_EXATA.md), findings F10–F13, 2026-08-23.
## §16 — M5 / Porte do corpus de Audit Log (PROMPT_CTX_MOTOR_PORTE_REGRAS)

### [M5] DT-CTX-PACK-SNAPSHOT-V1-SHAPE-01 — install e sync publicam `value` de `IN_LIST` em formas diferentes

- **ID:** DT-CTX-PACK-SNAPSHOT-V1-SHAPE-01
- **Tipo:** Divergência de forma entre dois caminhos que deveriam convergir
- **Severidade:** 🟢 Baixa
- **Arquivos afetados:** `srv/service.js` (`installContentPack`, montagem do snapshot v1) e `srv/lib/pack-sync.js` (`publish`)
- **Contexto:** os dois usam o MESMO `buildDefinition` (`srv/lib/rule-definition.js`), e é ele que faz a árvore da ADR-0033 viajar nos dois caminhos. No modo **v1 discreto**, porém, o install monta do objeto do CATÁLOGO — onde `value` de `IN_LIST` é **array** — e o sync monta da LINHA do banco, onde a mesma informação já é **string JSON**. Medido: `{"value":["a","b"]}` no install contra `{"value":"[\"a\",\"b\"]"}` no sync, para a mesma regra.
- **Impacto / Risco:** **nenhum no veredito** — medido que `compile` aceita as duas formas e produz o mesmo resultado (`casa evento? true` nas duas). O custo é de trilha: a mesma regra publicada pelo install e depois republicada pelo sync gera `snapshotHash` diferente sem nenhuma mudança de conteúdo, e uma comparação byte a byte entre versões acusaria diferença falsa.
- **Por que não foi corrigida aqui:** uniformizar exige mudar a string publicada de **um dos dois lados**, e o snapshot v1 é congelado byte a byte desde a F2 — `TC-DSL-12` e a mutação `M-DSL-5` guardam exatamente isso. Mexer nele sem decisão poluiria a trilha de toda matriz republicada, que é o dano que a regra do congelamento existe para evitar.
- **O que precisa ser decidido:** qual lado passa a mandar. Alternativas: (a) o sync desserializa `value` antes de montar (alinha ao install, muda a trilha das republicações existentes); (b) o install serializa (alinha ao sync, muda a trilha das instalações novas); (c) aceitar a divergência e comparar versões pelo conteúdo compilado, nunca pela string.
- **Origem:** revisão adversarial da entrega [PROMPT_CTX_MOTOR_PORTE_REGRAS](../work/done/PROMPT_CTX_MOTOR_PORTE_REGRAS.md), 2026-08-23.

### [M5] DT-CTX-VOCAB-PORTA-UNICA-01 — o gate de vocabulário valida contra a UNIÃO das portas, não contra a porta do pack

- **ID:** DT-CTX-VOCAB-PORTA-UNICA-01
- **Tipo:** Gate largo demais (aceita o que nunca vai casar)
- **Severidade:** 🟢 Baixa
- **Arquivos afetados:** `srv/lib/rule-attributes.js` (`catalogFields`), consumido por `srv/lib/content-packs.js` (`assertValid`) e pelos call sites de escrita do service
- **Contexto:** `catalogFields()` devolve as **30** chaves do produto, que são a união da porta AUDITLOG (26) com as 4 exclusivas da porta PUSH (`ceType`, `ceSource`, `ceSubject`, `objectKey`). O gate confere pertencimento a essa união. Desde que o pack passou a declarar `connectorType` (esta entrega), existe um alvo mais estreito que o gate não usa: uma regra de um pack `AUDITLOG` que enderece `ceType` é **aceita** e nunca casa evento nenhum.
- **Impacto / Risco:** baixo hoje — nenhuma regra do catálogo real cai nesse caso (medido: as 32 do corpus usam 18 chaves, todas da porta AUDITLOG), e o `TC-PORT-16` pegaria o sintoma em qualquer regra que tenha payload de referência. O risco é de conteúdo futuro escrito à mão.
- **O que precisa ser feito:** o catálogo de atributos precisa **carregar a porta** de cada chave — hoje a informação existe só na prosa da doc e no nome do campo. Com ela, `assertValid` filtra o vocabulário pelo `connectorType` do pack antes de compilar. É mudança no catálogo (território da M2), não no caminho do pack.
- **Origem:** revisão adversarial da entrega [PROMPT_CTX_MOTOR_PORTE_REGRAS](../work/done/PROMPT_CTX_MOTOR_PORTE_REGRAS.md), 2026-08-23.
