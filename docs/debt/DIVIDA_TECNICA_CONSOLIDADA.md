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
| [§8](#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) | F7 / UI e Work Zone (PROMPT_CTX_UI_WORKZONE) | ativa | 3 |
| [§10](#10--consolidação-do-front-end-do-shell-prompt_ctx_consolidacao_front) | Consolidação do front-end do shell (PROMPT_CTX_CONSOLIDACAO_FRONT) | ativa | 2 |
| [§11](#11--porta-push-event-mesh-prompt_ctx_ingestao_s4_push) | Porta push Event Mesh (PROMPT_CTX_INGESTAO_S4_PUSH) | ativa | 1 |
| [§12](#12--f6b--arquivamento-contínuo-prompt_ctx_arquivo_retencao) | F6b / Arquivamento contínuo (PROMPT_CTX_ARQUIVO_RETENCAO) | ativa | 1 |
| [§13](#13--m1--motor-dsl-prompt_ctx_motor_dsl) | M1 / Motor DSL (PROMPT_CTX_MOTOR_DSL) | ativa | 1 |
| [§14](#14--m3--motor-agregação-prompt_ctx_motor_agregacao) | M3 / Motor Agregação (PROMPT_CTX_MOTOR_AGREGACAO) | ativa | 1 |
| [§15](#15--correções-pós-revisão-da-m-exa-contagem-exactly-once) | Correções pós-revisão da M-EXA (contagem exactly-once) | ativa | 1 |
| [§16](#16--manutenção-de-sistemas-e-fontes-prompt_ctx_sources_manutencao) | Manutenção de sistemas e fontes (PROMPT_CTX_SOURCES_MANUTENCAO) | ativa | 4 |
| [§17](#17--acesso-pelo-work-zone-prompt_ctx_workzone_serving) | Acesso pelo Work Zone (PROMPT_CTX_WORKZONE_SERVING) | ativa | 1 |
| [§18](#18--administração-do-tenant-prompt_ctx_admin_consumo) | Administração do tenant (PROMPT_CTX_ADMIN_CONSUMO) | ativa | 1 |
| [§19](#19--copiloto-de-ia-prompt_ctx_ia_copiloto) | Copiloto de IA (PROMPT_CTX_IA_COPILOTO) | ativa | 1 |
| [§20](#20--copiloto-conversacional-prompt_ctx_ia_conversa) | Copiloto conversacional (PROMPT_CTX_IA_CONVERSA) | ativa | 1 |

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

- **Resíduo MEDIDO ao vivo (2026-09-01, app deployado, mesma ação nos dois idiomas):** a mesma recusa `rule_definition_invalid` devolveu `"Definição de regra inválida: when.any: array vazio"` em pt e `"Invalid rule definition: when.any: array vazio"` em en — o **prefixo traduz e o `detail` NÃO**. É exatamente a metade que esta DT registra como pendente, agora com evidência de tela em vez de leitura de código. O `Accept-Language` chega ao servidor (as 3 requisições do `ctx-rules` levam `pt`), então o que falta é do lado de quem REDIGE o detalhe, não de quem o transporta.
### [F7] DT-CTX-CHECKDEST-RUNTIME-01 ⚠️ PARCIAL — camada 3 observada na ponta SADIA; falta a credencial adulterada

- **Tipo:** Validação de runtime pendente (herdada da DT-VALIDATION-RUNTIME-PENDING-02; ato do operador).
- **O que falta observar:** `POST /main/checkSourceDestination` com `{"destinationName":"Central_Audit_Log_Service"}` e token do assinante — uma vez com a destination sadia (`{"ok":true,"stage":"CREDENTIAL","connectorType":"AUDITLOG"}`) e outra com o `clientSecret` adulterado no cockpit do consumer (`{"ok":false,"stage":"CREDENTIAL","code":"source_check_read_failed"}` com `HTTP 401` na message), exibida inline no passo Fonte do wizard com "testar de novo". A camada 3 é uma chamada de rede que nenhuma suíte executa — é ela que dá valor à ação.
- **METADE OBSERVADA (2026-09-01, navegador com sessão real do usuário de teste):** o bloqueio "exige sessão de usuário no navegador" **caiu** — há harness de navegador. `POST /odata/v4/main/checkSourceDestination {"destinationName":"Central_Audit_Log_Service"}` devolveu **HTTP 200** com `{"ok":true,"stage":"CREDENTIAL","connectorType":"AUDITLOG"}` e a mensagem *"Conexão verificada: a destination ... respondeu e o produto sabe ler o tipo AUDITLOG."* — **a camada 3 fez a chamada de rede real**, que era o que nenhuma suíte executava. A outra ponta do contrato também foi vista: destination inexistente devolve **404** `destination_not_found` com mensagem tipada.
- **Resíduo (é só isto):** a ponta da credencial ADULTERADA — `{"ok":false,"stage":"CREDENTIAL","code":"source_check_read_failed"}` com `HTTP 401` na message. Exige uma destination que se possa quebrar; quebrar a `Central_Audit_Log_Service` do cliente não é caminho — o certo é **criar uma destination de teste com segredo errado** e apagá-la depois.
- **Bloqueador — agora MEDIDO, não suposto (2026-09-01):** a resolução de destination do `checkSourceDestination` é **escopada ao ASSINANTE**, não agregada com o provider. Prova: uma destination de teste `CTX_CHECKDEST_BROKEN` foi criada na subaccount do PROVIDER (`POST /destination-configuration/v1/subaccountDestinations` → **201**) e a action seguiu devolvendo **404 `destination_not_found`**, inclusive após 45 s de espera para descartar cache; a `Central_Audit_Log_Service`, que a action resolve, **não** aparece na listagem do provider — ela vive na subaccount do consumer. A destination de teste foi apagada e a listagem do provider voltou às 5 originais.
- **Consequência prática:** a ponta adulterada exige criar a destination **na subaccount do assinante** — o agente tem `cf` no espaço do provider, não acesso ao cockpit do consumer. **Ato do operador.** O caminho recomendado é criar uma destination de TESTE com segredo errado (nome sugerido `CTX_CHECKDEST_BROKEN`, `Type=HTTP`, `OAuth2ClientCredentials`, `MAV.connectorType=AUDITLOG`) e apagá-la depois — nunca quebrar a `Central_Audit_Log_Service`, que é a fonte viva do cliente.
- **Nota de arquitetura (achado colateral):** o escopo estrito ao assinante é **isolamento correto**, e contrasta com a armadilha conhecida do `getDestination` agregador, cujo default `subscriberFirst` cai no provider. Vale registrar que ESTE caminho não cai.
- **Origem:** resíduo da DT-VALIDATION-RUNTIME-PENDING-02, decisão do operador em 2026-08-14.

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

## §14 — M3 / Motor Agregação (PROMPT_CTX_MOTOR_AGREGACAO)

## §15 — Correções pós-revisão da M-EXA (contagem exactly-once)

## §16 — Manutenção de sistemas e fontes (PROMPT_CTX_SOURCES_MANUTENCAO)

### [MS] DT-CTX-PUSH-SOURCE-UI-01 — fonte no regime PUSH não é criável por tela nenhuma

- **ID:** DT-CTX-PUSH-SOURCE-UI-01
- **Tipo:** Lacuna de superfície (anunciado no catálogo, sem caminho de tela)
- **Severidade:** 🟠 Média
- **O defeito:** o catálogo de tipos anuncia `S4HANA` com o conector `S4_EVENTS` como **disponível**, e o backend está pronto (`srv/connectors/push.js`, guard XOR pull×push em `srv/service.js`, action `regeneratePushCredential` em `srv/service.cds:271`). Mas **nenhum app do shell chama `regeneratePushCredential`**, e o passo 1 do assistente oferece apenas destinations via `listSourceCandidates` — que fonte push, por definição, não tem. Um cliente que habilite eventos no S/4 vê o tipo anunciado e não consegue criar a fonte por tela nenhuma.
- **Por que não entrou neste par:** o [PLAN_CTX_SOURCES_MANUTENCAO](../work/done/PLAN_CTX_SOURCES_MANUTENCAO.md) §9.2 declara criar fonte fora de escopo — a fonte nasce no assistente, e o assistente é de outra frente. Corrigir aqui seria mudar o fluxo de nascimento por dentro de um PLAN de manutenção.
- **Arquivo afetado:** `mav-context-engine-shell/apps/ctx-onboarding/webapp/controller/Wizard.controller.js` (passo 1) e o catálogo `srv/catalog/system-types.v1.json`.
- **Gatilho para reabrir:** primeiro cliente com eventos S/4 habilitados, ou a decisão de tirar `S4HANA` de `available` no catálogo enquanto não houver tela.
- **Origem:** [PROMPT_CTX_SOURCES_MANUTENCAO](../work/done/PROMPT_CTX_SOURCES_MANUTENCAO.md), ETAPA 7 (2026-08-26); levantada na revisão de arquitetura que originou o PLAN.

### [MS] DT-CTX-409-NOMES-TECNICOS-01 — a recusa por dependentes mostra nomes internos de entidade, em inglês

- **ID:** DT-CTX-409-NOMES-TECNICOS-01
- **Tipo:** Texto ao usuário — mistura de idioma e vocabulário interno
- **Severidade:** 🟢 Baixa
- **O que o usuário lê hoje** (observado no app deployado, em 2026-08-28, ao tentar excluir um sistema com fonte anexada):
  > Não é possível excluir **Systems**: 1 **Sources** (1 registro(s) no total). Exclua ou desvincule os dependentes primeiro — ou desative em vez de excluir.
- **Os dois defeitos na mesma frase:** (a) `Systems` e `Sources` são os nomes **técnicos das entidades**, não os rótulos do produto ("sistema", "fontes") — o cliente não tem por que conhecê-los; (b) estão em **inglês** dentro de uma frase em português, numa sessão com `sap-language=pt`. A tela mostra a mensagem verbatim, e está certa em fazê-lo (`<shell>/docs/qualidade-ui.md` §7) — quem precisa mudar é quem **redige** a mensagem.
- **Onde nasce:** `srv/lib/referential-integrity.js` monta o texto a partir do `label` declarado no mapa de arestas (hoje `label: 'Sources'`) e do nome da entidade pai recebido por parâmetro (`'Systems'`, de `srv/service.js:432`).
- **Onde consertar:** dar às arestas um rótulo **traduzível** em vez de literal — o mesmo caminho que o resto do serviço já usa para responder ao `Accept-Language`. É a mesma **família** da [`DT-CTX-I18N-BACKEND-01`](#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) (texto que nasce fora de request), mas **não deve sair junto com ela**: a I18N está travada por uma decisão de produto (de quem é o idioma do destinatário do digest) e esta aqui não depende de nada. Casar as duas seria herdar um bloqueio que esta não tem.
- **Por que é baixa:** a mensagem é compreensível e a ação a tomar está correta e em português; o que vaza é vocabulário interno, não a orientação.
- **Origem:** validação em navegador do [PROMPT_CTX_SOURCES_MANUTENCAO](../work/done/PROMPT_CTX_SOURCES_MANUTENCAO.md), passo 4 dos 8 (2026-08-28).

## §17 — Acesso pelo Work Zone (PROMPT_CTX_WORKZONE_SERVING)

Resíduos da execução de [PROMPT_CTX_WORKZONE_SERVING](../work/done/PROMPT_CTX_WORKZONE_SERVING.md) (2026-08-28), que resolveu a dívida do serving do componente pela forma federada do Work Zone (fechada na [RESOLVIDA §22](../work/done/DIVIDA_TECNICA_RESOLVIDA.md)).

### [F23] DT-CTX-WZ-403-SEM-PAPEL-01 — o 403 do usuário sem role collection não foi observado na tela

- **Tipo:** Cobertura de teste — o mecanismo está provado por leitura e por teste; falta a confirmação na superfície.
- **Contexto:** a troca de token do Work Zone foi entregue em 2026-09-01 (fechada na [RESOLVIDA §28](../work/done/DIVIDA_TECNICA_RESOLVIDA.md)). Todo o material medido usou o **mesmo** usuário de teste, que tem as três role collections do produto no consumer.
- **O que falta observar:** um usuário **sem** role collection do produto abrindo um app pelo tile do Work Zone. Esperado: dados respondem **403** (não 401), a UI fica somente-leitura pelo fail-closed do `apps/shared/user-scopes.js`, e o diálogo *"Sessão expirada"* **não** aparece — o `session-guard` dispara em 401, não em 403.
- **Por que não foi medido:** não existe 2º usuário de teste no ambiente DEV, e criar/alterar atribuição de role collection no assinante é ato do operador.
- **O que já cobre o mecanismo:** `@requires: ['Viewer']` no serviço (`srv/service.cds:29`) barra qualquer endpoint antes do handler; o caso `TC-TOK-c` de `test/lib/test-authz.js` prova o 403 para usuário sem papel; o caso `TUS-3` de `tools/test-user-scopes.js` (shell) prova que a UI cai em fail-closed mesmo quando o `user-api` da superfície devolve `Admin`.
- **Gatilho:** existir um 2º usuário de teste sem role collection do produto no consumer. Reteste barato: abrir um app pelo tile e conferir 403 no Network + ausência do diálogo.
- **Prioridade Baixa.**
- **Origem:** [PROMPT_CTX_WORKZONE_TOKEN_EXCHANGE](../work/done/PROMPT_CTX_WORKZONE_TOKEN_EXCHANGE.md) F23 (2026-09-01).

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
- **Sintoma:** o turno de conversa devolve o texto de uma vez, ao final. A geração leva alguns segundos (na IA-F1, 2,5–4,8 s por explicação; o turno analítico paga DUAS gerações, plano e resposta), e nesse intervalo a tela mostra apenas um indicador de digitação com o envio travado. Copilotos de referência transmitem o texto token a token, e a diferença de percepção é grande mesmo com a mesma latência total.
- **Por que não foi feito agora:** action CAP responde uma vez — não fala SSE. O caminho é uma rota expressa dedicada ao lado do serviço (side-channel de streaming), e deformar a action para isso seria pior que a espera. Além disso, a mitigação atual pode bastar: sem uso real, "melhorar a percepção" é palpite.
- **Gatilho:** feedback de latência do período de validação da IA-F1b — reclamação humana, **ou** latência média de turno acima de ~6-8 s de forma regular (a aba Desempenho já publica esse número por conversa, e `AiTraces.durationMs` o guarda por turno; nenhuma instrumentação nova é necessária para decidir).
- **Prioridade Média.**
- **Origem:** PLAN_CTX_IA_CONVERSA §3.7 e §6-R6 (decisão registrada no desenho, não descoberta na execução).
