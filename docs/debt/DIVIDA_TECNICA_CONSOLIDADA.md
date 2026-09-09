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
| [§23](#23--revisão-de-arquitetura-do-copiloto-prompt_ctx_copilot_escopo_e_navegacao) | Revisão de arquitetura do copiloto (PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO) | ativa | 10 |

**Total: 30 DTs ativas** nas seções acima. Este número é **conferível**, e as três contagens têm de fechar entre si:

```bash
grep -c "^### " docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md          # 30 — o corpo
awk '/^## 1\./{f=1;next} /^## 2\./{f=0} f&&/^\| DT-/{n++} END{print n}' docs/debt/DIVIDAS_PENDENTES.md   # 27 — acionáveis
awk '/^## 2\./{f=1;next} /^## 3\./{f=0} f&&/^\| DT-/{n++} END{print n}' docs/debt/DIVIDAS_PENDENTES.md   #  1 — aguardando decisão
grep -c "^| DT-" docs/debt/DIVIDAS_REPRESADAS.md                 #  2 — represadas
```

**27 + 1 + 2 = 30.** Uma diferença aqui significa DT em registry só, e é isso que faz uma dívida sumir sem ser resolvida. As seções vazias (`§7`, `§10`, `§13`, `§14`, `§15`) ficam listadas com **0** porque a origem existe e é referenciada pela RESOLVIDA; uma origem sem seção nenhuma sai da tabela.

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

## §22 — Refino do copiloto (PROMPT_CTX_COPILOT_REFINO)

Resíduo da execução de [PROMPT_CTX_COPILOT_REFINO](../work/done/PROMPT_CTX_COPILOT_REFINO.md) (2026-09-06/07). A revisão adversarial (8 dimensões × 3 céticos por achado) confirmou 9 e refutou 41; os 8 corrigíveis foram **fechados na própria entrega**. O que sobra aqui é o que a entrega descobriu ao lado do seu escopo — cada item com a frente dona nomeada.

### [rev] DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01 — a geração acontece antes da persistência, então falha ao gravar queima o custo

- **Tipo:** Custo / desenho do turno.
- **Sintoma:** o turno chama `copilot.plan` e `copilot.chat` **antes** de abrir a transação que persiste conversa, mensagens e trace. Qualquer falha na gravação reverte tudo e o cliente recebe erro — mas as duas gerações já foram pagas. **Medido em 2026-09-07:** `AiConsumptionCounters` de 2026-09 registrava 18 chamadas de cada operação contra 16 traces persistidos; a diferença são exatamente dois turnos que falharam no INSERT (≈4.600 tokens perdidos por turno).
- **Agravante já corrigido, que não elimina a dívida:** enquanto a colisão da UNIQUE de cache existia (Frente F deste PROMPT), o cliente ainda por cima nunca guardava o `conversationId` numa falha, então cada retentativa nascia como conversa nova e pagava tudo de novo — laço pago. A causa daquele laço foi fechada; **a exposição estrutural permanece**: qualquer outra falha de gravação (corrida de turno legítima, indisponibilidade do banco) continua queimando a geração.
- **Por que não foi feito agora:** inverter a ordem não é opção — o conteúdo a persistir é o que a geração produz. As saídas reais são (a) reservar a posição do turno numa transação curta ANTES de gerar, e confirmá-la depois, o que muda o desenho de idempotência inteiro; ou (b) persistir a geração num estágio intermediário para reaproveitá-la na retentativa. As duas são frente própria, não ajuste.
- **Gatilho:** custo de IA se tornar sensível no metering de um tenant real, **ou** a primeira reclamação de "paguei e não recebi".
- **⚠️ O detector desta DT tem prazo de validade.** A observação sem instrumentação nova — `AiConsumptionCounters` contra a contagem de `AiTraces` do mesmo período — vale **enquanto o trace só desaparecer por retenção**. A frente E de [PLAN_CTX_COPILOT_ESCOPO_E_NAVEGACAO](../work/done/PLAN_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md) torna a conversa excluível pelo usuário, e uma exclusão legítima produz a MESMA assinatura de uma geração queimada: menos traces que chamadas. Ver `DT-CTX-AI-CUSTO-SEM-DETECTOR-01`.
- **Prioridade Média.**
- **Origem:** investigação do 409 na ETAPA 9 deste PROMPT (2026-09-07).

### [rev] DT-CTX-AI-TRACE-PROMPT-DO-PLANNER-01 — o trace não registra a versão do prompt que produziu o PLANO

- **Tipo:** Lacuna de auditoria / governança de modelo.
- **Sintoma:** um turno analítico paga DUAS gerações — `copilot.plan` e `copilot.chat` — e `AiTraces` grava um único `promptId`/`promptVersion`, o da RESPOSTA (`chat-scoped`/`v1`, `srv/ai-service.js:972`). A versão do prompt do PLANNER (`PLAN_PROMPT_VERSION`, hoje `v2`) não vai para lugar nenhum do registro. **Medido em runtime (2026-09-07):** turno de inventário com `plannerOutcome: PLANNED` e `plan.view: inventory` gravou `promptVersion: v1` — quem auditar conclui que o plano nasceu do `plan-analysis.v1`, que é outro texto.
- **Por que só apareceu agora:** enquanto os dois prompts estavam em `v1`, o número coincidia e a ambiguidade era invisível. O bump do planner para `v2` nesta entrega a expôs — o defeito é anterior, o sintoma é novo.
- **Por que não foi feito agora:** acrescentar coluna a `AiTraces` é schema change, e esta entrega é explicitamente sem schema (`PLAN §2`). A alternativa sem migração — embutir a versão no JSON do `plan` — mistura o registro do que foi EXECUTADO com o de como ele foi PRODUZIDO, e essa separação é o que torna o `plan` derivável do CQN.
- **Gatilho:** a próxima entrega que tocar o schema de IA, **ou** a primeira vez que um achado for contestado e a pergunta "qual prompt produziu este plano?" precisar de resposta. Enquanto isso, a correspondência é recuperável pela data do turno contra o git.
- **Prioridade Média.**
- **Origem:** medição em runtime da ETAPA 9 deste PROMPT (2026-09-07).

### [rev] DT-CTX-PAGING-GUARD-RECEPTOR-01 — a guarda de call site só reconhece o receptor literal `Api`

- **Tipo:** Cobertura parcial de guarda executável.
- **Sintoma:** `tools/check-paging-callsites.js` fecha a classe do defeito "URL com `$top` entregue a verbo que passa pelo paginador" nos apps cuja porta se chama `Api`. No `ctx-matrices` a porta chama-se `Backend` (`webapp/service/Backend.js`), e o `RE_VERBO` não a alcança: aquele app fica de fora da varredura, com a guarda declarando "9 app(s)".
- **Por que não foi feito agora:** generalizar o receptor exige decidir o que É uma porta de dados (hoje é convenção, não contrato), e o `ctx-matrices` não tem call site com `$top` — a correção seria mecanismo sem defeito para fechar. Ampliar a regex sem esse critério faria a guarda acusar qualquer objeto com método `list`.
- **Gatilho:** a próxima frente que tocar `ctx-matrices/webapp/service/Backend.js`, **ou** o aparecimento de uma terceira porta com nome próprio. Fechar junto com a DT irmã abaixo, que é a mesma família.
- **Prioridade Baixa.**
- **Origem:** finding do agente que fechou o achado A-06 da revisão adversarial (2026-09-07).

### [rev] DT-CTX-PORTA-CONTRATO-DIVERGENTE-01 — duas portas divergem do contrato dos irmãos

- **Tipo:** Divergência de contrato entre apps.
- **Sintoma:** `ctx-sources/webapp/ext/lib/write.js` exporta um `callFunction` que faz GET cru (`send("GET", sName + "()")`) **sem** passar pelo paginador, enquanto o `callFunction` dos outros apps é paginado — mesmo nome, semântica oposta. E `Backend.list` do `ctx-matrices` diverge dos irmãos também no retorno (array direto onde os outros devolvem `{rows, truncated}`).
- **Por que não foi feito agora:** é padronização de superfície em apps que esta entrega não toca; mexer neles sem defeito observado é expandir escopo por conta própria.
- **Gatilho:** a frente que padronizar as portas de dados do shell, ou a primeira leitura truncada em silêncio num desses dois caminhos.
- **Prioridade Baixa.**
- **Origem:** finding do agente do achado A-06 (2026-09-07).

### [rev] DT-CTX-COPILOT-CASCATA-FIM-DE-TURNO-01 — a cascata não é re-derivada no congelamento do 1º turno

- **Tipo:** Inconsistência de estado sem efeito observável hoje.
- **Sintoma:** `_derivarCascata()` roda em `_loadScopeLists`, `onNewConversation` e `onSelectConversation`, mas **não** no congelamento que acontece ao fim do primeiro turno (dentro do fluxo de `onSend`). Depois desse turno as listas visíveis continuam sendo as FILTRADAS, em vez das completas que a regra do escopo congelado pede.
- **Por que não é defeito hoje:** os seletores já estão desabilitados e a seleção que congelou é, por construção, válida dentro das listas filtradas daquele instante; ao reabrir a conversa pela lista lateral, as completas voltam.
- **Gatilho:** se a validação em tela achar a diferença incômoda — a correção é uma linha (`_derivarCascata()` após o `setProperty('/scopeFrozen', true)`), mas exige o caso que compare o tamanho da lista antes e depois do turno, senão entra sem detector.
- **Prioridade Baixa.**
- **Origem:** finding do agente da ETAPA 3 (2026-09-06).

### [rev] DT-CTX-AUDITORIA-FRONT-RESIDUO-01 — os achados da auditoria de front-end fora do escopo desta entrega

- **Tipo:** Backlog de qualidade de front-end, medido em navegador.
- **Sintoma:** a auditoria de 2026-09-06 (`mav-context-engine-shell/docs/AUDITORIA_FRONTEND_2026-09-06.md`, Playwright sobre os 9 apps autenticados) levantou 46 itens. Esta entrega absorveu os que tocam as suas linhas — o `$top` dos dois apps, o `templateShareable`, o aviso de escopo congelado e as alturas fixas. **Ficam abertos** os demais, entre eles: âncoras de agregação que não nomeiam fonte conferível no `ctx-copilot` (decisão do operador entre o servidor mandar `label` ou a tela esconder o bloco), o Switch de digest do `ctx-notify` cujo `.catch` é inalcançável porque `ODataListBinding#create()` não rejeita em falha repetível, e a paginação do `ctx-sources`.
- **Por que não foi feito agora:** cada um é de um app diferente, com causa própria; agrupá-los nesta entrega seria trocar uma frente coesa por um mutirão sem critério de aceite.
- **Gatilho:** priorização do operador sobre a lista da auditoria — ela já traz a ordem sugerida e o custo de cada item.
- **Prioridade Média.**
- **Origem:** auditoria de front-end de 2026-09-06, absorvida em parte por este PROMPT (premissa P9).

### [novo] DT-CTX-AI-CUSTO-SEM-DETECTOR-01 — excluir conversa apaga o trace, e com ele o único detector de geração queimada

- **Tipo:** Observabilidade de custo — consequência da interseção de duas decisões, que nenhuma delas isolada tornava visível.
- **O que NÃO é:** não é defeito de faturamento. Medido ponta a ponta em 2026-09-07: o consumo de IA é gravado no **fecho de cada chamada** por `srv/lib/ai/metering.js` em duas linhas — a rica em `AiConsumptionCounters` (period, operation, model) e o espelho mensal `aiTokens` em `ConsumptionCounters` —, e o extrato lê o espelho (`srv/lib/credit.js:282` percorre `ConsumptionCounters`; o peso `1/1000` do grupo `AI` está em `credit-weights.js:39`; a tela de Administração chama `getCreditStatement`). **`AiTraces` não participa de nenhum desses caminhos.** Apagar conversas não altera um número do extrato, e não invalida o cache de explicação: o trace do `explainFinding` grava `finding_ID` e **não** grava `conversation_ID`, então a exclusão por conversa nunca o alcança; o trace do chat grava `cacheKey` único por turno e nunca foi entrada de cache.
- **O que É:** `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01` (geração paga e perdida quando a persistência falha) declara como gatilho uma comparação sem instrumentação: `AiConsumptionCounters.calls` contra `COUNT(AiTraces)` do mesmo período — foi assim que se mediu "18 chamadas contra 16 traces em 2026-09". Com a conversa excluível pelo usuário, **uma exclusão legítima produz exatamente a mesma assinatura** de uma geração queimada. E a premissa **P5 do [PLAN_CTX_COPILOT_MANUTENCAO_CONVERSAS](../work/PLAN_CTX_COPILOT_MANUTENCAO_CONVERSAS.md)** — a onda que traz o botão Excluir — decide, por diretriz do operador, **não registrar a exclusão**; então não há de onde subtrair. O detector não fica impreciso: fica **inutilizável**, e em silêncio.
- **Alternativas quando isto for retomado:** (a) contador de turnos excluídos por período (uma métrica, não uma trilha — mais barato que auditoria e suficiente para o cálculo); (b) reabrir a P5 e registrar a exclusão no Audit Log (ADR-0018), que resolve isto de lambuja e é frente própria; (c) aceitar a perda e trocar o detector por instrumentação no ponto da falha (contador de `TurnoPerdido`), que é o mais direto e não depende de conversas.
- **Gatilho:** a execução da onda de **manutenção de conversas** (o botão Excluir chegar ao ar) **ou** a retomada da `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01` — o que vier primeiro. Enquanto o botão não existir, o detector antigo continua válido.
- **Prioridade Média.**
- **Origem:** pergunta do operador em 2026-09-07 ("o registro de consumo continua funcionando?"), medida ponta a ponta. O extrato continua; o detector é que não.

### [novo] DT-CTX-ONBOARDING-SEGUNDA-VISITA-01 — o assistente de primeiros passos não sobrevive à segunda visita

- **Tipo:** Defeito de produto, medido por leitura de código (investigação de 2026-09-07).
- **Sintoma:** num tenant **já configurado**, reabrir o `ctx-onboarding` leva a um beco sem saída no passo 1. O modelo `wiz` é de sessão e não hidrata (`Component.js:41` cria de `models.initialState()`, com `source: null` e `matrix: null`; o `onInit` do Wizard só carrega o catálogo de tipos e a lista de `Systems`), então o assistente trata o tenant como virgem. `_ensureSource` (`Wizard.controller.js:743-756`) **sempre cria** — a idempotência dele é contra `d.source` do próprio modelo em memória, que acabou de nascer nulo. E `listSourceCandidates` **não filtra as destinations já usadas**: a destination que já é fonte continua aparecendo como candidata verde e selecionável, a verificação de conexão passa (ela funciona!), e o "Conectar a fonte e continuar" devolve um MessageBox de 409 `source_destination_taken` sem caminho de recuperação — `_createSourceAndAdvance` não passa `onConflict` e sai por `if (!oResult.ok) { return; }`.
- **Alcance exato:** o passo 1 é intransponível quando **não sobra** ao tenant nenhuma outra destination com `MAV.connectorType` livre. Sobrando uma, o assistente conclui — mas criando uma **segunda** fonte para um sistema que já tinha uma, que é um desfecho ruim distinto (duplicação silenciosa), não o mesmo defeito.
- **Consequência:** o passo 5 fica inatingível numa segunda visita, e com ele o `onActivate` — a única raiz do polling da primeira varredura. Foi isto que fez o polling parecer quebrado na validação de 2026-09-07: o comportamento observado ("nenhuma requisição") é o correto para o código como está escrito.
- **Correção mínima e cirúrgica:** em `_continueFromSource`, passar um `onConflict` que **ADOTA** a fonte existente — ler `Sources?$filter=destinationName eq <nome>`, gravar em `/source` e chamar `_createSourceAndAdvance` de novo, que aí cai no `if (d.source)` e só avança. Correção maior (fora do mínimo): hidratar `/source` e `/matrix` no `onInit`, ou filtrar as candidatas já usadas em `listSourceCandidates`.
- **Critério de aceite** (herdado do item 5 da `DT-VALIDATION-RUNTIME-PENDING-08` quando ela fechou — ver [RESOLVIDA](../work/done/DIVIDA_TECNICA_RESOLVIDA.md))**:** corrigido o beco sem saída, o assistente tem de chegar ao passo 5 numa segunda visita, e ali o polling da primeira varredura tem de **emitir** `GET …/JobRuns?$top=1&…` a cada 5 s na aba Rede. O mecanismo do polling já está provado (fonte, `dist/` e o `.mtar` deployado conferidos em 2026-09-07); o que faltava era poder chegar até ele. Roteiro: DevTools na aba Rede com filtro `JobRuns`; percorrer os passos 0→5 **na mesma carga da página** (o modelo é de sessão e não hidrata); apertar **"Ligar o monitoramento"** no rodapé do passo 5 — não a ativação da matriz no `ctx-matrices`, que ativa igual e não faz polling; teto de 5 min enquanto o SCAN não fecha, 60 s de graça depois.
- **Gatilho:** a próxima frente que tocar o `ctx-onboarding`; ou um relato de operador/cliente que não consegue reabrir o assistente.
- **Prioridade Alta.**
- **Origem:** investigação adversarial de 2026-09-07 sobre o relato "não vejo nenhum `JobRuns?$top=1`" — o polling estava correto; o beco sem saída é que não estava.

## §23 — Revisão de arquitetura do copiloto (PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO)

Primeira aplicação do [`REVIEW_GUIDE`](../process/REVIEW_GUIDE.md) sobre uma entrega em curso: 4 grupos de revisores percorreram o catálogo de 16 classes de discrepância sobre os 7 arquivos do perímetro, com céticos de ônus invertido. **26 achados, 20 confirmados e 6 refutados.** Dezesseis foram corrigidos dentro da própria entrega (prosa que contradizia o código, a janela pré-bundle do derivador de busca, o `catch` do diálogo de Desempenho, o `noDataText` de três estados, a validação local da norma §13, a `growing` da lista, a troca do filtro *contains* pelo do corpo comum, o R4 do `check-view-integrity` e três casos de bancada — um deles medindo o vácuo). Cada correção foi provada por mutação: **8 mutações, todas mordidas pelo caso certo**. O que sobra é o que não pertence a esta entrega.

### [rev] DT-CTX-COPILOT-HELPER-T-DUPLICADO-01 — o copiloto reimplementa o `t()` do corpo comum, com bundle cacheado

- **Tipo:** Duplicação com contraparte no corpo comum (classe D8) — a instância que o catálogo do `REVIEW_GUIDE` usa como exemplo da classe.
- **O que é:** `Copilot.controller.js` define `_t(sKey, aArgs)` devolvendo `this._oBundle ? this._oBundle.getText(...) : sKey`, com o bundle **guardado no `onInit`**. O corpo comum já oferece `t()` (`apps/shared/base-controller-core.js:133-136`), que **relê o modelo a cada chamada** e por isso nunca fica com um bundle vencido.
- **Por que importa, e por que não é cosmético:** é o cache que abre a janela pré-bundle — a mesma que produziu a regressão F5 desta onda (chave crua no `noDataText`) e o defeito irmão em `_derivarConversas` que a revisão achou (R10). Com o `t()` do core, `_oBundle` não existiria e as duas janelas fechariam por construção.
- **Por que ficou de fora:** são dezenas de call sites, e a onda de manutenção de conversas acrescenta mais `_t`. Trocar no meio de duas entregas espalharia o risco em vez de concentrá-lo.
- **Gatilho:** a ETAPA 0 da onda de manutenção de conversas pergunta ao operador se a migração entra ali (é a Diretiva 14 daquele PROMPT); senão, a próxima frente que tocar o controller.
- **Prioridade Baixa.**

### [rev] DT-CTX-UI-ENABLED-VS-VISIBLE-01 — a norma §6 diz "esconder"; os nove apps do shell "desabilitam"

- **Tipo:** Conflito entre norma escrita e prática estabelecida — **compartilhado**, não do copiloto (classe D11).
- **O que é:** `docs/qualidade-ui.md` §6 manda **esconder** a ação que o papel do usuário não permite. Os apps do shell **desabilitam** (`enabled="{ui>/canUseAi}"` e equivalentes) — inclusive os dois botões da `masterBar` do copiloto, que a onda 1 reescreveu seguindo os vizinhos. A revisão mediu: **não** é desvio de um app só; é a prática dos nove.
- **Por que não se corrige no app novo:** alinhar só o código recém-escrito deixaria o copiloto diferente dos oito irmãos e a norma continuaria desobedecida em toda parte — a pior das três saídas. É decisão do operador: **alinhar os apps à norma, ou a norma à prática.** O que não vale é corrigir em silêncio o mais novo.
- **Argumento que a decisão precisa pesar:** esconder some com a pista de que a ação existe (quem não tem o papel não sabe o que pedir); desabilitar mostra a ação e não explica por quê. A saída que os dois lados admitem é desabilitar **com tooltip dizendo qual papel falta**.
- **Gatilho:** decisão do operador; ou a próxima frente que toque a norma §6.
- **Prioridade Baixa.**

### [conserto] DT-VALIDATION-RUNTIME-PENDING-11 ⚠️ PARCIAL — sobraram três observações de tela

- **Tipo:** Validação de runtime pendente (ato do operador). **Reduzida ao resíduo real em 2026-09-09**, depois da sessão de navegador do operador.
- **O que a sessão de navegador FECHOU:**
  - **A lista é do dono** — *"agora somente as conversas iniciadas pelo meu usuário estão aparecendo"*. Confirmado também contra o serviço no ar: o mesmo pedido sob `AI.Read` e sob `TenantAdmin` devolve **as mesmas 5** conversas, num tenant com 13 e dois donos — a asserção tinha com o que falhar.
  - **Renomear, excluir e conversa nova** pela tela, pelo segundo alvo do item — o que responde **metade da PORTA §3.6**: o glifo foi encontrado e usado sem instrução, logo comunica.
  - **O teto de escopo em produção:** conversa limitada a um sistema, pergunta sobre outro, a IA não respondeu (ADR-0038 r.6).
  - **A exclusão não deixa órfã** — medido dos dois lados de uma exclusão real: `mensagens órfãs: 4 · traces órfãos: 2` **antes e depois**, número inalterado. As 6 são resíduo pré-existente do defeito `LIMPA` (`DT-CTX-AI-ORFAS-PREEXISTENTES-01`); a exclusão nova não somou nenhuma.
  - **Cancelar não apaga.** Operador, 2026-09-09: a confirmação de excluir foi aberta e cancelada, e a conversa continuou na lista — a metade da confirmação que uma confirmação decorativa deixaria passar.
  - **A PORTA §3.6 foi ABERTA e REPROVOU.** O operador viu em tela o que a biblioteca dá no `DetailAndActive`: um **lápis**, tooltip **"Editar (Ctrl+E)"**, e o `Ctrl+E` sem efeito. Confirmado na fonte (`ListItemBase.getDetailControl`: ícone `edit`, nome `LIST_ITEM_EDIT`, `ShortcutHintsMixin` com `Ctrl+E`). Entrou a saída registrada no PLAN — `CustomListItem` com botão `overflow` e `tooltip` próprio. **A porta deixou de estar pendente: ela foi medida e decidida.**
- **O que falta — UMA sessão de tela sobre o que foi deployado em 2026-09-09 15:15 UTC:**
  1. **O composer, 3ª forma.** Com o campo em 3 linhas e crescido a 6, o Enviar **não cobre** texto e o contador continua legível — inclusive em janela estreita. A 1ª forma (botão absoluto com deslocamento) e a 2ª (absoluto com faixa reservada) foram reprovadas em tela; a 3ª tirou o botão do posicionamento absoluto de vez. A correção da 3ª forma teve ela própria um defeito (campo minúsculo à esquerda), consertado no mesmo dia — por isso vale olhar de novo.
  2. **O item da lista remontado.** `CustomListItem` reconstrói em markup o que o `ObjectListItem` dava pronto: título, "N turno(s)", escopo e data. Conferir que **a aparência continua aceitável** e que o **⋮ abre as ações sem abrir a conversa** (o comportamento está provado por caso e por fonte da biblioteca; o que falta é o olho).
- **Prioridade Baixa** — o comportamento está coberto por 64 casos no backend, 145 no shell, 26 mutações e probe contra o serviço deployado; o que falta é confirmação visual.
- **Origem:** ETAPAs 5 e 10 do `PROMPT_CTX_COPILOT_MANUTENCAO_CONVERSAS`.

### [novo] DT-CTX-AI-ORFAS-PREEXISTENTES-01 — o tenant DEV tem 6 mensagens/traces órfãos do defeito `LIMPA`, e cada um envenena a UNIQUE global

- **Tipo:** Resíduo de dado, deixado por um defeito **já corrigido**. Não é regressão: é o que o defeito produziu enquanto vigorou.
- **Medido em 2026-09-08** (probe somente-leitura no droplet `mav-ctx-srv`, tenant `90ea880a-45db-4c36-a2c9-59634e2e9715`): `conversas=13 · mensagens=46 (órfãs: 4) · traces=25 (órfãs: 2)`. Órfã = `conversation_ID` apontando para uma conversa que não existe mais.
- **Re-medido em 2026-09-09**, depois de o operador **excluir uma conversa de verdade** pela tela nova: `conversas=13 · mensagens=48 (órfãs: 4) · traces=26 (órfãs: 2)`. Os totais subiram (conversa nova, turnos novos); as **órfãs não se mexeram**. É a prova de campo, e não só de suíte, de que a exclusão atômica não vaza filho — e a razão de este resíduo ser um número fechado, que só uma varredura reduz.
- **Como nasceram:** as três arestas de escopo de `AiConversations` estavam classificadas como `LIMPA`, e `LIMPA` **apaga** o filho. Excluir um Sistema, Conector ou Matriz apagava as conversas daquele escopo e deixava as mensagens e os traces delas pendurados — contra o que o schema e o comentário da própria linha prometiam. A onda de manutenção de conversas trocou as três para o modo `ANULA`: **o produto não produz mais órfãs** (provado por `TC-MAN-6` + a mutação que devolve a aresta para `LIMPA`), e a exclusão nova é atômica (`TC-MAN-3/4`).
- **Por que não é cosmético:** a UNIQUE de `clientTurnId` é **global no tenant**, sem `conversation` na chave. Uma mensagem órfã continua ocupando aquele id: um reenvio com o mesmo `clientTurnId` passa pelo fast-path como turno novo, **paga planner e resposta**, colide no INSERT e devolve 500. O usuário é cobrado por duas gerações para receber um erro.
- **Correção:** varredura de limpeza, na ordem `AiMessages → AiTraces`, apagando as linhas cujo `conversation_ID` não existe em `AiConversations`. **Não** precisa de janela de manutenção (nada as lê), mas precisa rodar por tenant. O probe usado na medição serve de instrumento — ele já enumera as órfãs.
- **Antes de limpar, medir de novo:** o número pode ter mudado, e a contagem faz parte do registro de fechamento.
- **Gatilho:** a próxima frente que tocar retenção ou a camada de IA; ou um relato de 500 em reenvio.
- **Prioridade Média** — o dano é raro (exige reenvio com o `clientTurnId` exato de uma mensagem órfã), mas é caro quando acontece e o usuário não tem como diagnosticá-lo.
- **Origem:** elo 3 da cadeia de observação do `PROMPT_CTX_COPILOT_MANUTENCAO_CONVERSAS`, medido contra o DEV real em vez de deduzido do código.

### [rev] DT-CTX-FRONT-FORMATADORES-SEM-DONO-01 — `_num`/`_dateTime` são 3 cópias entre apps, e uma delas já divergiu

- **Tipo:** Duplicação app↔app de formatador sem dono no corpo comum.
- **Medido (2026-09-07):** `grep -rn "_num: function\|_dateTime: function\|_t: function" apps/*/webapp --include=*.js` (sem `/shared/`) → 4 cópias de `_t`, 3 de `_num`, 3 de `_dateTime`. `_num` do `ctx-copilot` e do `ctx-admin` devolvem `"–"` para `null`/`undefined`/`""`; o do `ctx-notify` (`Settings.controller.js:530-542`) é `Number(v).toLocaleString()` cru — devolve **`"0"` para null** e **`"NaN"` para undefined**. A divergência que a classe prevê já aconteceu: a correção da sentinela alcançou dois dos três.
- **O que NÃO é:** não é o caso do `_t`. Esse tem contraparte no corpo comum (`t()`), está catalogado, e a diferença é deliberada (o `_t` local cacheia o bundle; o `t()` do core relê o modelo a cada chamada).
- **Correção:** promover `num`/`dateTime` ao `apps/shared/base-controller-core.js` pela **união das defesas**, como manda o cabeçalho do próprio corpo comum, e apagar as três cópias. O `check-shared` casa nomes idênticos dentro do `BaseController.js` e por isso não vê nenhuma delas.
- **Gatilho:** a próxima frente que tocar `ctx-notify` ou `ctx-admin`; ou um relato de número exibido como `"NaN"`.
- **Prioridade Baixa** — o `ctx-notify` só formata contadores que o servidor sempre preenche.

### [rev] DT-CTX-COPILOT-NORMAS-UI-RESIDUO-01 — quatro desvios de `qualidade-ui` no copiloto que mudam layout

- **Tipo:** Conformidade de norma com efeito visual — decisão de layout, não defeito de comportamento.
- **Itens medidos (2026-09-07):** (a) **§16** — a barra de escopo monta dois pares rótulo-campo em `VBox` (`Copilot.view.xml:262-296`), e a norma exige `SimpleForm`, nomeando o próprio copiloto como o caso que a originou; (b) **§18** — chaves fora do vocabulário de prefixos (`scopeSystem`, `scopeSource`, `conversationsNoMatch`, `statsTurns`…`statsTruncated`); (c) **§19** — recuo horizontal por bloco (`stripConversationsTruncated` com `sapUiTinyMargin`) numa coluna cuja lista não tem recuo; (d) o botão de criar é `Transparent` onde a referência (`sentinel-shell`) e o vizinho `ctx-matrices` usam `Emphasized`, sem decisão declarada. Some-se a falta de `OverflowToolbarLayoutData` na `statsBar` do `StatsDialog` (a `masterBar` ganhou a sua nesta entrega).
- **Por que não fechou com a onda:** o operador observou os **seis elos de tela** em 2026-09-07 e aprovou todos, mas eles medem COMPORTAMENTO — dois seletores, cascata, escopo congelado, `+`/busca sem rede, Desempenho lendo uma vez. Um layout fora da norma passa por todos eles sem tocar em nada. Mexer nos quatro é mudança de floorplan, e a norma §20 do próprio shell exige smoke renderizado **da mudança**, não da tela que já está no ar.
- **Gatilho:** a próxima frente que mexer no layout do copiloto — não vale ajustar os quatro sem observar o resultado.
- **Prioridade Baixa.**

### [rev] DT-CTX-FRONT-PREMISSAS-DE-FRAMEWORK-SEM-ANCORA-01 — três afirmações sobre o UI5 sem âncora em nenhum dos dois shells

- **Tipo:** Premissa de framework usada como argumento de desenho (classe D2 do `REVIEW_GUIDE`).
- **As três:** `Dialog` com `customHeader` ignora a propriedade `title`; `ariaLabelledBy` numa `List` chega ao DOM como `aria-labelledby`; `press` em `CustomListItem` dispara. Nenhuma tem precedente em `mav-context-engine-shell` nem em `sentinel-shell`, e as três seguem marcadas como HIPÓTESE no comentário que as usa. (Uma quarta — a ordem de recolhimento da `OverflowToolbar` — **deixou de ser premissa** na entrega: o campo de busca ganhou `OverflowToolbarLayoutData priority="NeverOverflow"`, que é declaração e não inferência. É o desfecho preferível para as três que sobram, onde couber: trocar a premissa por uma declaração explícita custa menos que prová-la.)
- **O que a observação dos seis elos NÃO decidiu:** o elo 6 exercitou o diálogo do Desempenho ponta a ponta e passou — mas um diálogo com título duplicado abriria, leria e fecharia exatamente igual. Nenhum dos seis toca `aria-labelledby` nem o card de sugestão.
- **Como fechar:** um smoke renderizado curto — abrir o Desempenho (título único?), inspecionar a `transcriptList` (`aria-labelledby` presente?) e clicar num card de sugestão (o campo é preenchido, sem enviar?). Não há correção de código pendente: ou a premissa se confirma e o comentário perde o rótulo, ou ela cai e o desenho muda.
- **Gatilho:** a próxima sessão de navegador no copiloto — as três são três olhadas, não um roteiro.
- **Prioridade Baixa.**

### [rev] DT-CTX-BANCADA-RETORNO-DESCARTADO-01 — a bancada tem onze pontos onde um verbo renomeado passaria calado

- **Tipo:** Ponto cego de bancada, da mesma classe do defeito **já corrigido** nesta entrega (o CP16 invocava `onStatsExpand`, handler que o redesenho apagou, e descartava o relato de ausência — a guarda de `canUseAi` do `onOpenStats` ficava com cobertura zero, com a suíte verde).
- **Medido (2026-09-07):** `clicarChat` devolve `["o módulo não expõe '<nome>'"]` quando o handler falta, e há **onze** `await clicarChat(` em `tools/test-verbos-runtime.js` sem `for (const x of …) { problemas.push(x); }`. Cada um é um lugar onde renomear um verbo do controller não acusa nada. Junto: nenhuma das duas suítes tem **contador anti-vacuidade** comparado com piso (o `test-scope-filter` imprime só "OK", e o `test-verbos-runtime` imprime a tabulação sem compará-la), então um caso inteiro pode desaparecer sem sinal; e o `texto()` do `service/scope-filter.js:83-85` — a tolerância a `null`/`undefined` que o cabeçalho declara como a defesa central — não é medido por nenhuma delas.
- **Correção:** varrer os onze call sites decidindo caso a caso se o descarte é intencional; piso de casos nos dois runners; um caso para `texto()`. E a regra em `standards/testing.md`: todo `clicar*` COLETA o retorno, porque é ele que denuncia handler renomeado.
- **Gatilho:** a próxima frente que tocar `tools/test-verbos-runtime.js`.
- **Prioridade Média** — é o mecanismo que já deixou passar um caso medindo o vácuo.

### [rev] DT-CTX-COPILOT-CAMPOS-SEM-LEITOR-01 — três caminhos do modelo escritos e nunca lidos

- **Tipo:** Estado sem consumidor (classe D9). Dois dos originais foram fechados nesta entrega — `/conversations/loaded` ganhou leitor (é ele que separa "não há conversa" de "não sei" no texto da lista vazia) e `/conversations/count` foi removido.
- **O que sobra** (medido em `apps/ctx-copilot/webapp/`, 2026-09-08): `/chat/title` — preenchido ao abrir a conversa e sem nenhum leitor; a coluna do meio mostra o título estático `{i18n>chatTitle}` (`Copilot.view.xml:188`). A `key` de cada bolha (`proximaChave`, escrita nos 4 construtores de turno). `matrixId` e `createdBy` na linha mapeada de conversa.
- **Por que importa:** estado que ninguém lê é convite a alguém ler errado depois — foi exatamente o que aconteceu com `loaded`, que era a peça de um mecanismo de segurança deixado pela metade.
- **Correção:** para `/chat/title`, decidir entre exibi-lo no título da coluna do meio (é o que o usuário esperaria) ou removê-lo; os demais, remover.
- **Gatilho:** a próxima frente no copiloto.
- **Prioridade Baixa.**
- **Nota de medição:** a primeira redação desta DT afirmava que o `fail()` do corpo comum tinha "zero call sites nos nove apps". **É falso** — `grep -rn "\.fail(" apps/*/webapp --include=*.js` (sem `shared/` e `dist/`) devolve **25**, e eles são o caminho de erro do `ctx-matrices` inteiro. A afirmação veio de um relatório de revisão e foi transcrita sem remedição; o mesmo descuido pôs `:170` no lugar de `:188` (as linhas da view mudaram na própria entrega). **Âncora copiada de relatório se remede antes de virar registro.**

## §21 — Navegação dos apps Fiori Elements (conserto em operação)

Resíduo do conserto de 2026-09-04 no `mav-context-engine-shell`: as três visões secundárias do `ctx-runs` (Achados, Notificações, Extrações) levavam a uma página de erro sem saída (`Invalid resource path "MainService.achados"`, 404), e a Object Page não tinha volta para a lista. As duas causas foram corrigidas — `bindingContextPattern: ""` nos alvos de List Report dos dois apps Fiori Elements e seta de voltar por rota-pai na moldura —, com duas guardas novas (`tools/check-fe-routing.js`, `tools/test-navegacao-fe.js`) na cadeia do `npm run lint`. Sobram estes dois itens.

### [conserto] DT-VALIDATION-RUNTIME-PENDING-10 — o conserto da navegação do ctx-runs não foi observado em navegador

- **Tipo:** Validação de runtime pendente (ato do operador).
- **Renumerada em 2026-09-08 (era `-03`):** o número `-03` já nomeava **duas** dívidas fechadas na RESOLVIDA (a constraint de `Sources.destinationName`, 2026-08-14, e a cadeia de i18n/expurgo, 2026-08-16). O passo de conferência do fechamento (§8 do `DT_GUIDE`) manda confirmar por `grep` do ID que existe contrapartida na RESOLVIDA — e para `-03` esse grep devolvia dois `✅ Resolvida` de outras dívidas: **falso positivo que removeria esta DT dos registries sem ela jamais ter sido fechada.** O ID é imutável (§6.1) e por isso não se recicla; o modelo do §6.5, que trazia `-01` literal, foi corrigido no mesmo ato.
- **Comando exato:** abrir `https://<host-do-approuter>/ctx-runs/index.html`, clicar em **Achados**, **Notificações** e **Extrações**; depois abrir um item de cada lista e clicar na seta de voltar do cabeçalho; por fim colar direto a URL de um item (`.../ctx-runs/index.html#Findings(ID=<uuid>)`) numa aba nova. Repetir o mesmo roteiro pela superfície Work Zone (tile do launchpad do assinante).
- **Output esperado:** as três listas ABREM (nada de página de erro), e na aba Rede **não** existe `GET .../odata/v4/main/achados|notificacoes|extracoes`; a seta aparece na Object Page, não aparece nas listas, e leva à lista **da mesma família** (achado → Achados); no link direto a seta já nasce acesa. No Work Zone, a barra do app **não** é a nossa (uma barra só) e o voltar é o do launchpad.
- **Bloqueador:** o conserto foi provado por leitura da fonte do UI5 1.136.21, pelas guardas executáveis e pelo artefato buildado (`dist/Component-preload.js` e `.mtar` contêm a chave e a seta) — mas nenhuma das duas superfícies foi aberta em navegador nesta entrega, e a superfície federada continua sem observação de runtime desde o início do produto.
- **Origem:** conserto do `ctx-runs` em 2026-09-04 (defeitos relatados pelo operador: 404 nas visões secundárias e ausência de volta na Object Page).

### [conserto] DT-CTX-SOURCES-HASH-SYSTEMS-01 — no ctx-sources o voltar do NAVEGADOR não retorna à lista de Sistemas

- **Tipo:** Defeito de navegação (desenho de rota), com conserto conhecido e call sites a acompanhar.
- **Sintoma:** no `ctx-sources`, abrir um sistema e apertar o **voltar do navegador** não devolve à lista de Sistemas. A seta da moldura (entregue no mesmo conserto) funciona; o botão do navegador, não.
- **Causa (medida no `RouterProxy` real do UI5 1.136.21):** o padrão da rota da lista é `Systems:?query:` — o MESMO nome do entity set da Object Page (`Systems({key}):?query:`). O `extractEntitySetsFromHash` corta no `(` e devolve a chave `Systems` para os dois hashes; o `_pushNewState` então trata a ida lista→objeto como troca lateral e **substitui** a entrada em vez de empilhar. Medido: `Systems` → `replace`; o apelido do `ctx-runs` (`achados` → `Findings(...)`) → `append`.
- **Impacto / Risco:** baixo e local à navegação do app; nenhum dado é afetado. O `bindingContextPattern: ""` acrescentado no mesmo conserto já matou o efeito colateral mais caro (a página pedia a coleção `/Systems` inteira como se fosse um objeto).
- **O que precisa ser feito:** trocar `"Systems:?query:"` por um apelido que não colida (por exemplo `"sistemas:?query:"`) em `apps/ctx-sources/webapp/manifest.json`, **junto** com os quatro lugares que cravam o hash antigo — `webapp/ext/controller/SystemsListExt.js`, `webapp/ext/controller/SourcesListExt.js`, `tools/test-nav.js` e `tools/test-verbos-runtime.js`. Ficou de fora do conserto de 2026-09-04 por ser mudança de desenho num app que não era o do defeito relatado.
- **Prioridade Baixa.**
- **Origem:** achado da revisão adversarial do conserto do `ctx-runs`, 2026-09-04. Regra em [standards/pitfalls.md §5.7](../standards/pitfalls.md).
