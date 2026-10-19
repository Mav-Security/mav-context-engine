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
| [§8](#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) | F7 / UI e Work Zone (PROMPT_CTX_UI_WORKZONE) | ativa | 1 |
| [§10](#10--consolidação-do-front-end-do-shell-prompt_ctx_consolidacao_front) | Consolidação do front-end do shell (PROMPT_CTX_CONSOLIDACAO_FRONT) | ativa | 0 |
| [§11](#11--porta-push-event-mesh-prompt_ctx_ingestao_s4_push) | Porta push Event Mesh (PROMPT_CTX_INGESTAO_S4_PUSH) | ativa | 1 (represada) |
| [§12](#12--f6b--arquivamento-contínuo-prompt_ctx_arquivo_retencao) | F6b / Arquivamento contínuo (PROMPT_CTX_ARQUIVO_RETENCAO) | ativa | 1 |
| [§13](#13--m1--motor-dsl-prompt_ctx_motor_dsl) | M1 / Motor DSL (PROMPT_CTX_MOTOR_DSL) | ativa | 0 |
| [§14](#14--m3--motor-agregação-prompt_ctx_motor_agregacao) | M3 / Motor Agregação (PROMPT_CTX_MOTOR_AGREGACAO) | ativa | 0 |
| [§15](#15--correções-pós-revisão-da-m-exa-contagem-exactly-once) | Correções pós-revisão da M-EXA (contagem exactly-once) | ativa | 0 |
| [§16](#16--manutenção-de-sistemas-e-fontes-prompt_ctx_sources_manutencao) | Manutenção de sistemas e fontes (PROMPT_CTX_SOURCES_MANUTENCAO) | ativa | 3 |
| [§17](#17--acesso-pelo-work-zone-prompt_ctx_workzone_serving) | Acesso pelo Work Zone (PROMPT_CTX_WORKZONE_SERVING) | ativa | 1 |
| [§18](#18--administração-do-tenant-prompt_ctx_admin_consumo) | Administração do tenant (PROMPT_CTX_ADMIN_CONSUMO) | ativa | 0 |
| [§19](#19--copiloto-de-ia-prompt_ctx_ia_copiloto) | Copiloto de IA (PROMPT_CTX_IA_COPILOTO) | ativa | 0 |
| [§20](#20--copiloto-conversacional-prompt_ctx_ia_conversa) | Copiloto conversacional (PROMPT_CTX_IA_CONVERSA) | ativa | 1 (represada) |
| [§21](#21--navegação-dos-apps-fiori-elements-conserto-em-operação) | Navegação dos apps Fiori Elements (conserto em operação) | ativa | 1 |
| [§22](#22--refino-do-copiloto-prompt_ctx_copilot_refino) | Refino do copiloto (PROMPT_CTX_COPILOT_REFINO) | ativa | 5 |
| [§23](#23--revisão-de-arquitetura-do-copiloto-prompt_ctx_copilot_escopo_e_navegacao) | Revisão de arquitetura do copiloto (PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO) | ativa | 7 (1 represada) |
| [§24](#24--afinidade-de-conector-por-regra-prompt_ctx_afinidade_conector_por_regra) | Afinidade de conector por regra (PROMPT_CTX_AFINIDADE_CONECTOR_POR_REGRA) | ativa | 4 |
| [§25](#25--m6-packs-de-audit-log-por-área-prompt_ctx_packs_auditlog_por_area) | M6: packs de Audit Log por área (PROMPT_CTX_PACKS_AUDITLOG_POR_AREA) | ativa | 8 |
| [§26](#26--revisão-de-módulos-de-maior-risco-plan_revisao_modulos_de_maior_risco) | Revisão de módulos de maior risco (PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO) | ativa | 17 |
| [§7](#7--ciclo-de-vida-de-tenant-achado-em-operação) | Ciclo de vida de tenant (achado em operação) | ativa | 0 |
| [§29](#29--achados-da-sessão-autenticada-no-dev-2026-09-19) | Achados da sessão autenticada no DEV (2026-09-19) | ativa | 1 |
| [§30](#30--apuração-transversal-de-consumo-prompt_ctx_medicao_transversal) | Apuração transversal de consumo (PROMPT_CTX_MEDICAO_TRANSVERSAL) | ativa | 2 |
| [§31](#31--instrumentos-e-medição-prompt_ctx_instrumentos_e_medicao) | Instrumentos e medição (PROMPT_CTX_INSTRUMENTOS_E_MEDICAO) | ativa | 7 |
| [§32](#32--composição-dos-adaptadores-de-eventos-prompt_ctx_adaptadores_eventos_extensiveis_composicao) | Composição dos adaptadores de eventos (PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO) | ativa | 1 |
| [§33](#33--catálogo-de-regras-compartilhado-prompt_ctx_catalogo_regras_compartilhado) | Catálogo de regras compartilhado (PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO) | ativa | 3 |
| [§34](#34--autoria-completa-de-regras-no-ctx-rules-prompt_ctx_regras_autoria_completa_autoria_rules) | Autoria completa de regras no ctx-rules (PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES) | ativa | 1 |
| [§35](#35--porta-de-runtime-única-prompt_ctx_processo_porta_de_runtime) | Porta de runtime única (PROMPT_CTX_PROCESSO_PORTA_DE_RUNTIME) | ativa | 3 |
| [§36](#36--e3c-o-ctx-matrices-consumindo-o-servidor-prompt_ctx_regras_autoria_completa_matrices) | E3c: o ctx-matrices consumindo o servidor (PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES) | ativa | 6 |
| [§37](#37--fecho-do-master-do-motor-agnóstico-plan_ctx_motor_regras_agnostico_master) | Fecho do master do motor agnóstico (PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER) | ativa | 4 |
| [§38](#38--narrativa-de-evidência-com-fundamentação-documental-prompt_ctx_ia_narrativa_grounding) | Narrativa de evidência com fundamentação documental (PROMPT_CTX_IA_NARRATIVA_GROUNDING) | ativa | 1 |
| [§39](#39--rolagem-da-transcrição-do-ctx-copilot-reportado-em-2026-09-29) | Rolagem da transcrição do ctx-copilot (reportado em 2026-09-29) | ativa | 1 |
| [§40](#40--organização-do-módulo-de-ia-plan_ctx_ia_organizacao_do_modulo) | Organização do módulo de IA (PLAN_CTX_IA_ORGANIZACAO_DO_MODULO) | ativa | 3 (1 represada) |
| [§41](#41--adoção-do-golden-path-de-ia-plan_ctx_ia_adocao_golden_path) | Adoção do golden path de IA (PLAN_CTX_IA_ADOCAO_GOLDEN_PATH) | ativa | 2 (1 represada) |
| [§43](#43--snapshot-s3-da-narrativa-de-evidência-prompt_ctx_ia_narrativa_snapshot_s3) | Snapshot S3 da narrativa de evidência (PROMPT_CTX_IA_NARRATIVA_SNAPSHOT_S3) | ativa | 4 |

**Total: 90 DTs ativas** nas seções acima. Este número é **conferível**, e as três contagens têm de fechar entre si:

```bash
grep -c "^### " docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md          # 90 — o corpo
awk '/^## 1\./{f=1;next} /^## 2\./{f=0} f&&/^\| DT-/{n++} END{print n}' docs/debt/DIVIDAS_PENDENTES.md   # 79 — acionáveis
awk '/^## 2\./{f=1;next} /^## 3\./{f=0} f&&/^\| DT-/{n++} END{print n}' docs/debt/DIVIDAS_PENDENTES.md   #  5 — aguardando decisão
grep -c "^| DT-" docs/debt/DIVIDAS_REPRESADAS.md                 #  6 — represadas
```

**79 + 5 + 6 = 90.** Uma diferença aqui significa DT em registry só, e é isso que faz uma dívida sumir sem ser resolvida. As seções vazias (`§7`, `§10`, `§13`, `§14`, `§15`, `§18`, `§19`) ficam listadas com **0** porque a origem existe e é referenciada pela RESOLVIDA; uma origem sem seção nenhuma sai da tabela.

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
- **O que já responde ao `Accept-Language`:** erros de API, texto de regra/matriz/pack e — desde 2026-09-23 — **a recusa inteira do avaliador de regra**. Os bundles `_i18n/messages{,_pt,_en}.properties` têm **140 chaves cada um**, das quais **72 são fragmentos `detail_*`**. Reproduzível: `grep -c '^detail_' _i18n/messages.properties` → `72`. O idioma canônico é o inglês ([ADR-0032](../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md)), e a prova de runtime no HANA do DEV está na [RESOLVIDA §11](../work/done/DIVIDA_TECNICA_RESOLVIDA.md).
- **Resíduo MEDIDO — só (a), desde 2026-09-23:** **digest/e-mail** — o renderer monta o texto no idioma do produto e o destinatário não tem locale modelado; exige decisão de produto ("idioma de quem recebe" é do tenant, do usuário ou da matriz?). O resíduo dos `detail` dinâmicos do avaliador **fechou** e a prova está na [RESOLVIDA §64](../work/done/DIVIDA_TECNICA_RESOLVIDA.md).
- **Resíduo declarado, sem remedição nesta revisão:** `Jobs.lastError` (texto de exceção gravado como veio), a marca `[TRUNCADO]` do Excel de evidência e as notas de `RuleVersions` escritas pelo `pack-sync`. São do mesmo eixo — texto que nasce FORA de request — e entram junto com (a).
- **A prosa do front promete o regime anterior** (medido em 2026-09-11): `mav-context-engine-shell/apps/shared/api-error.js:10-11` afirma que o backend devolve "`message` já redigida em português", e os cabeçalhos de `apps/ctx-matrices/webapp/i18n/i18n.properties:9` e `apps/ctx-onboarding/webapp/i18n/i18n.properties:10` repetem a frase — contra `srv/lib/errors.js:42`, `_i18n/messages.properties:3` ("Idioma PADRAO do produto: ingles") e `docs/api/00_Contrato_de_Erro.md:65-66`, que documenta o fallback para Inglês. Corrigir só os três cabeçalhos não fecha nada: sob `en` o tratador comum recebe template inglês + `detail` literal em pt, que é exatamente o resíduo (b) — os três textos são evidência da lacuna, não a lacuna.
- **Impacto / Risco:** menor que o original — a superfície interativa já responde ao `Accept-Language`; o resíduo aparece em e-mail, em trilha e no fragmento dinâmico dentro de uma frase traduzida.
- **O que precisa ser feito:** derivar `PLAN_CTX_I18N_NOTIFY` **depois** da decisão de produto sobre o idioma do destinatário; os demais itens entram junto, por serem do mesmo eixo.
- **Gatilho:** a decisão de produto sobre de quem é o idioma do destinatário do digest (tenant, usuário ou matriz) — enquanto ela não existir, (a) não entra em PLAN nenhum.
- **Critério de aceite (conferível):** `grep -rn "redigida em" mav-context-engine-shell/apps` → **0** (hoje **12**: `apps/shared/api-error.js:10` e as **9 cópias vendorizadas** dele, uma por app, mais `ctx-matrices/webapp/i18n/i18n.properties:9` e `ctx-onboarding/webapp/i18n/i18n.properties:10`) — e, no corpo do bloco, acrescentar em "os cabeçalhos de … repetem a frase" que o arquivo do corpo comum é copiado em cada app, senão o conserto alcança 3 e o comando continua devolvendo 9. **e** a mesma ação recusada com `Accept-Language: en` devolver a frase inteira em inglês, sem nenhum fragmento em pt no `detail`.
- **Origem:** [PROMPT_CTX_UI_WORKZONE](../work/done/PROMPT_CTX_UI_WORKZONE.md) F18 (2026-08-10); reduzida ao resíduo por [PROMPT_CTX_I18N_BACKEND](../work/done/PROMPT_CTX_I18N_BACKEND.md) em 2026-08-16; remedida e reescrita por [PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO](../work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md), achados A88, B34 e B50 (2026-09-11).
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
- **Estado em 2026-09-20 — passos 1 a 4 FEITOS; resta só o passo 5.** O ativo que faltava existe: a chave `ctx-archive-key` na instância `mav-ctx-object-store` do espaço do CF, de onde saem `bucket = hcp-5778113a-ce5e-4a21-90ab-3456e2c78f77`, `host = s3.amazonaws.com` e `region = us-east-1`; o User é o `access_key_id` e a senha o `secret_access_key` da mesma chave, lidos com `cf service-key mav-ctx-object-store ctx-archive-key` e **nunca** copiados para documento nenhum. **Passo 1:** Destination `CTX_ARCHIVE` criada na subaccount do assinante. **Duas armadilhas de preenchimento, medidas:** o `User` é o *access key id*, e **não** o campo `username` da chave (que é identificador do lado da SAP e faz a AWS responder "The AWS Access Key Id you provided does not exist in our records"); e `MAV.bucket` é o nome do bucket, não o endereço do serviço. O esquema em `MAV.host` é indiferente: `normalizeEndpoint` só acrescenta `https://` quando falta. **Passo 2:** `POST /main/checkArchiveDestination {"destinationName":"CTX_ARCHIVE"}` → `ok:true` · `stage:PROBE` · "Archive destination CTX_ARCHIVE verified: probe object written, read and removed in your bucket." **Passo 3:** `POST /main/setArchiveMode {"mode":"TENANT_DESTINATION","destinationName":"CTX_ARCHIVE"}` → 200, com `mode = TENANT_DESTINATION` e `changedAt = 2026-09-19T23:45:57Z`. **Passo 4, observado na virada de 2026-09-20:** seis jobs `ARCHIVE` às 00:06, todos `COMPLETED` na primeira tentativa e sem `lastError`, incluindo o da fonte que tem dados (`Central_Audit_Log_Service`); as réguas de arquivo avançaram de 2026-09-18 para 2026-09-19; e os oito objetos nasceram com chave `ctx-archive/<uuid da fonte>/2026-09-18.ndjson.gz`, **sem** o prefixo do tenant, que é o que distingue o bucket do cliente. O conteúdo foi conferido baixando um deles direto do bucket com a credencial da chave: 6372 B comprimidos, 62173 B crus, **18 linhas NDJSON, iguais ao `recordCount` declarado**, todas JSON válido, com os campos `eventId, sourceId, nativeEventId, occurredAt, payloadHash, actorId, normalized, raw`. **Resta só o passo 5** (adulterar a credencial da Destination e ver o job falhar com a régua parada), que custa um dia: a janela seguinte só fecha na próxima virada. Ressalva deliberada do atalho: este é o **mesmo** bucket que o modo `PROVIDER` já usa; os dois não colidem, porque o modo tenant grava sob `ctx-archive/` e o do provider sob o prefixo do tenant, mas quem quiser provar o isolamento de conta precisa de uma instância separada.
- **Roteiro (comando exato + saída esperada):**
  1. Criar no cockpit da subaccount do assinante a Destination pela receita de [04_Extracao_e_Evidencia.md §12.4](../api/04_Extracao_e_Evidencia.md) (`Type=HTTP`, `BasicAuthentication`, `MAV.connectorType=ARCHIVE`, `MAV.bucket`, `MAV.host`, `MAV.region`).
  2. Como **TenantAdmin**: `POST /odata/v4/main/checkArchiveDestination { "destinationName": "CTX_ARCHIVE" }` → **esperado:** `200` com `{ ok: true, stage: 'PROBE', code: '', message: "Archive destination 'CTX_ARCHIVE' verified: probe object written, read and removed in your bucket." }`.
  3. Como **TenantAdmin**: `POST /odata/v4/main/setArchiveMode { "mode": "TENANT_DESTINATION", "destinationName": "CTX_ARCHIVE" }` → **esperado:** `200` com `mode = TENANT_DESTINATION`.
  4. Respeitada a cadência acima, ler a fila e a régua: `GET /odata/v4/main/JobRuns?$filter=kind eq 'ARCHIVE'&$orderby=modifiedAt desc&$top=5&$select=kind,status,attempts,lastError,windowFrom,windowTo` → **esperado:** a linha mais nova em `status = COMPLETED` com `lastError` nulo (o literal `DONE` que esta linha trazia **não existe** no vocabulário de `JobRuns`, medido em 2026-09-20); e `GET /odata/v4/main/Sources?$select=ID,name,archiveWatermarkTo` → **esperado:** `archiveWatermarkTo` da fonte igual ao `windowTo` daquele job. O objeto nasce com `objectKey` começando em `ctx-archive/` (sem `t_<hash>/`), e o `GET`/`gunzip` dele **no bucket do cliente** devolve `recordCount` linhas.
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

### [tela] DT-CTX-SOURCES-LISTA-DESATUALIZADA-01 — o que se grava na página da fonte não chega à lista ao voltar

- **ID:** DT-CTX-SOURCES-LISTA-DESATUALIZADA-01
- **Tipo:** Defeito de atualização de tela — o repinte alcança menos do que a escrita mudou.
- **Severidade:** 🟠 Média
- **O que o usuário vê** (relatado pelo operador em 2026-09-29, no `ctx-sources` deployado): desligar uma fonte, trocar a cadência ou mexer no vínculo de sistema **pela página da fonte** devolve a mensagem de sucesso; ao voltar para a lista, a linha ainda mostra os valores anteriores. Só recarregando a página o valor gravado aparece.
- **O que acontece:** as quatro ações do cabeçalho da Object Page — vincular (`apps/ctx-sources/webapp/manifest.json:296`), desvincular (`:303`), ligar/desligar (`:310`) e editar cadência (`:317`) — terminam em `recarregar(oScope)` (`ext/controller/SourcesListExt.js:184`, `:304`, `:393` e `:205`), que é `oScope.refresh()` (`ext/lib/list-helpers.js:52-60`). O `refresh()` da ExtensionAPI repinta **a página em que a ação aconteceu**; o binding da tabela do List Report é outro e ninguém o invalida, então na volta o modelo OData V4 (`manifest.json:39`) serve as linhas que já tinha. A mesma cadeia está na página de fonte dentro do sistema (`:445`, `:452`) e no irmão `SystemsListExt.js:290`.
- **A exceção que confirma:** a exclusão já tem desfecho próprio — `excluiuFonte` (`ext/controller/SourcesListExt.js:117-123`) volta para a lista e só então chama `repintarModelo`, o repinte pelo modelo inteiro, porque o `refresh()` da página pediria ao servidor a chave recém-apagada. O caminho existe e está escrito; o que falta é as outras escritas o usarem.
- **Impacto / Risco:** nenhum dado é corrompido — a gravação foi confirmada pelo servidor e a mensagem de sucesso é verdadeira. O risco é de juízo: quem lê a lista acredita que a fonte continua ligada, ou com a janela antiga, e decide sobre um retrato vencido.
- **Onde consertar:** dar às quatro ações o mesmo desfecho da exclusão, sem a navegação — um repinte que alcance a lista (o modelo, ou o binding do List Report), preservando a regra de engolir a falha do repinte, já que a escrita aconteceu e erro sobre operação que deu certo é pior que lista atrasada.
- **Critério de aceite (conferível):** com a lista aberta, abrir uma fonte ligada, desligá-la pelo cabeçalho da Object Page e voltar — a linha mostra o estado novo **sem** recarregar a página; o mesmo para cadência e para vínculo de sistema. Caso na bancada do shell mais a mutação que devolve o repinte ao escopo da página e derruba esse caso.
- **Origem:** observação do operador no DEV, 2026-09-29; código medido no mesmo dia em `mav-context-engine-shell`.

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

## §19 — Copiloto de IA (PROMPT_CTX_IA_COPILOTO)

Resíduos da execução de [PROMPT_CTX_IA_COPILOTO](../work/done/PROMPT_CTX_IA_COPILOTO.md) (IA-F1, 2026-09-03). Os quatro CRÍTICOS que a revisão adversarial achou foram **corrigidos na própria entrega** (findings F9-F12 do PROMPT) — o que sobra aqui exige medição de uso real ou mexe em fluxo que merece frente própria.

## §20 — Copiloto conversacional (PROMPT_CTX_IA_CONVERSA)

Resíduo da execução de [PROMPT_CTX_IA_CONVERSA](../work/done/PROMPT_CTX_IA_CONVERSA.md) (IA-F1b, 2026-09-03). Os 7 CRÍTICOS que a revisão adversarial achou foram **corrigidos na própria entrega** (findings F15-F21 do PROMPT); o que sobra aqui é a única escolha que depende de medição de uso real.

### [rev] DT-CTX-AI-STREAMING-01 — a resposta não é transmitida em fluxo `[⏸️ represada]`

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
- **O que acontece:** todas as gerações do turno rodam **antes** da transação que persiste conversa, mensagens e trace (`srv/ai-service.js:1393`, com os INSERTs em `:1411`, `:1421`, `:1422` e `:1431` e o token de concorrência em `:1433`). O 1º turno paga **até quatro chamadas** — plano (`:1129`), retentativa do plano (`:1138`), título (`:1100`) e resposta (`:1266`) —, os seguintes até três. A falha da resposta deixa a linha `FAILED` com o plano e o título pagos na lista `generations`, antes de relançar (`:1295`). Sem linha nenhuma — o consumo fica só no metering, e o cliente recebe erro — ficam: (a) o **portão** que recusa a resposta depois do plano e do título pagos, porque o teto é conferido a cada chamada e portão não deixa linha (`PLAN_CTX_IA_ADOCAO_GOLDEN_PATH` §3.6, regra 1); (b) a validação do spec em transação própria (`:1125`) e a tx1 de evidência e histórico (`:1181`) que falham depois do plano pago; (c) a disputa do token otimista na tx2 (`TurnoPerdido` → `ai_conversation_busy`), com todas as gerações pagas.
- **Duas agravantes medidas:** chamada que **falha também custa** — o metering registra o consumo do erro (`srv/lib/ai/orchestration.js:379`) —, e a falha do título cai no fallback em silêncio (`srv/ai-service.js:467`): ela só aparece na lista da linha quando o turno chega a gravar.
- **A mesma exposição no `explainFinding` e na narrativa:** a geração roda antes (`srv/ai-service.js:905`) e o trace é gravado depois, em tx curta (`:955`). O perdedor de dois pedidos simultâneos colide na chave única e devolve a linha do vencedor, sem deixar a sua; um INSERT que falhe por outra razão sobe o erro (`:962`) e a explicação paga se perde. A narrativa tem o mesmo desenho (`srv/lib/ai/narrative.js`, passo 10).
- **Por que não foi feito agora:** inverter a ordem não é opção — o conteúdo a persistir é o que a geração produz. As saídas reais são (a) reservar a posição do turno numa transação curta ANTES de gerar, e confirmá-la depois, o que muda o desenho de idempotência inteiro; ou (b) persistir a geração num estágio intermediário para reaproveitá-la na retentativa. As duas são frente própria, não ajuste. Gravar linha no portão depois de gerações pagas pede decisão sobre o desfecho dela, que não é `FAILED`.
- **Detector — não existe hoje:** a comparação sem instrumentação (`AiConsumptionCounters.calls` contra `COUNT(AiTraces)` do mesmo período) **deixou de valer em 2026-09-09**, quando o botão Excluir conversa chegou ao ar: uma exclusão legítima produz a mesma assinatura de geração queimada, e a exclusão não deixa rastro por decisão do operador. A direção escolhida com o operador em 2026-09-09 é instrumentar o ponto da falha com um contador de `TurnoPerdido`; a medição histórica que sustentava o detector antigo e o registro dessa decisão vivem na `DT-CTX-AI-CUSTO-SEM-DETECTOR-01`, que se funde nesta — quem retomar esta retoma aquela.
- **Gatilho:** custo de IA se tornar sensível no metering de um tenant real, **ou** a primeira reclamação de "paguei e não recebi". Enquanto o contador de `TurnoPerdido` não existir, não há como conferir a frequência — a ausência de detector faz parte da dívida.
- **Critério de aceite (conferível):** existir contador de `TurnoPerdido` incrementado nos pontos de perda do turno — a validação do spec (`srv/ai-service.js:1125`), a tx1 (`:1181`), a tx2 (`:1393`) e o portão depois de gerações pagas — e no `explainFinding` (`:962`), com caso na bancada que force a falha **depois** da geração e afirme o incremento; a mutação que o discrimina é remover o incremento de um dos pontos, e o caso TEM de falhar.
- **Prioridade Média** — mantida.
- **Origem:** investigação do 409 na ETAPA 9 do [PROMPT_CTX_COPILOT_REFINO](../work/done/PROMPT_CTX_COPILOT_REFINO.md) (2026-09-07); direção do detector decidida com o operador em 2026-09-09; [PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO](../work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md), achado A28; resíduo remedido pela revisão adversarial do [PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_CONFORMIDADE](../work/done/PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_CONFORMIDADE.md) (2026-10-08).

### [rev] DT-CTX-PORTA-CONTRATO-DIVERGENTE-01 — a porta do `ctx-sources` lê sem paginador

- **Tipo:** Divergência de contrato entre as portas de dados dos apps.
- **Sintoma:** o `ctx-sources` é o único cliente sem verbo paginado. Em `mav-context-engine-shell/apps/ctx-sources/webapp/ext/lib/write.js`, `read` (:161) é `send("GET", sPath)` e `callFunction` (:164) é `send("GET", sName + "()")` — GET cru nos dois casos, sem passar pelo `apps/shared/odata-paging.js`. O `callFunction` é ainda **homônimo** do verbo paginado dos apps irmãos (é um dos dois padrões que o `RE_VERBO` da guarda reconhece, `tools/check-paging-callsites.js:78`): mesmo nome, semântica oposta. Os chamadores são `ext/controller/SourcesListExt.js:263` (`write.read('Systems?…')`, cujo `.then` faz `value || []` e descarta o que vier junto) e `ext/controller/SystemsListExt.js:287` (`write.callFunction('listSystemTypes')`). A norma `mav-context-engine-shell/docs/qualidade-ui.md:242` manda toda leitura passar pelo paginador; o `check-paging-callsites` passa com 0 problema(s) porque só o `callFunction` casa o `RE_VERBO` e ele não carrega `$top` — a face da **vigilância** foi fechada em 2026-09-21 ([RESOLVIDA §58](../work/done/DIVIDA_TECNICA_RESOLVIDA.md)), e `write.read` ficou de fora de propósito: ele não pagina, então acusá-lo afirmaria o falso. É esta DT que trata disso.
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
- **O que acontece:** a auditoria de 2026-09-06 (`mav-context-engine-shell/docs/AUDITORIA_FRONTEND_2026-09-06.md`, Playwright sobre os 9 apps autenticados) levantou **44 itens — 7 `A`, 28 `B` e 9 `C`** (`grep -cE "^### (~~)?[A-Z][0-9]"` — o padrão sem o tachado devolve menos, porque cada item fechado ganha `~~` no título), e o documento **mudou** depois de `de6b887`: carrega as marcas de fechamento da E3a, da E3b e da E3c. Quatro foram absorvidos pela entrega que a originou: o `$top` dos dois apps (`A2`), o `templateShareable` (`C2`), o aviso de escopo congelado (`B22`) e as alturas fixas (`B24`). A `A3` ("Adicionar endereço" nunca abre) teve a causa corrigida pelo `4575a41`. Os demais seguem abertos e ficam **nomeados um a um**, por app:
- **Abertas, por app (medidas na cópia congelada; nenhuma tem correção nem registry próprio):**
  - **`ctx-rules` — nenhum item aberto.** Os quatro de 2026-09-23 (`A4`, `A5`, `B10`, `B11`) fecharam pela E3b e os três de 2026-09-17 (`B1`, `B18`, `B19`) pela E3a; a prova de cada um está nas [§55](../work/done/DIVIDA_TECNICA_RESOLVIDA.md) e [§62](../work/done/DIVIDA_TECNICA_RESOLVIDA.md) da RESOLVIDA. **`B13` (rótulo de `SegmentedButton` cortado) continua aberto para `ctx-admin` e `ctx-notify`** — o `ctx-rules` saiu dele em 2026-09-23 trocando o controle por `Select`.
  - **`ctx-matrices` — `B3`, `B4`, `B15`, `B16`, `B28`:** `fail` sem `fieldError` no diálogo de destinatário. O **`B9c` fechou em 2026-09-24** pela E3c: a criticidade passou a sair por mapa literal nas duas superfícies da auditoria e em mais três que a própria E3c havia criado com o mesmo vício — prova em [§65](../work/done/DIVIDA_TECNICA_RESOLVIDA.md).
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
- **Decisão (operador, 2026-09-09):** alternativa (c) — instrumentar o ponto da falha com um contador de `TurnoPerdido`.
- **Por quê (palavras do operador, 2026-09-09):** *"garantir a correta contagem de consumo de créditos tem prioridade alta, já armazenar conteúdo de conversas apagadas pelo usuário não é tão importante"*. A alternativa (c) é a única das três que serve a primeira metade sem pagar a segunda: ela **não depende de conversa nenhuma**, então nem a exclusão nem a P5 a alcançam. A (a) — contador de turnos excluídos — continua sendo sobre conversas; a (b) — reabrir a P5 e registrar a exclusão no Audit Log — foi **descartada**, porque o operador reafirmou duas vezes que a exclusão não deixa rastro.
- **Escopo:** com a (c), esta DT é sobre instrumentar a falha de persistência e se funde na `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01`, dona daquele ponto do código — quem retomar aquela retoma esta junto.
- **Gatilho:** a retomada da `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01`.
- **Prioridade Média** — inalterada. O que a sustenta não é o extrato (que está correto e medido) e sim o dinheiro queimado sem ninguém ver: geração paga que a persistência perdeu. Sem o detector isso volta a acontecer em silêncio.
- **Origem:** pergunta do operador em 2026-09-07 ("o registro de consumo continua funcionando?"), medida ponta a ponta. O extrato continua; o detector é que não.

## §23 — Revisão de arquitetura do copiloto (PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO)

Primeira aplicação do [`REVIEW_GUIDE`](../process/REVIEW_GUIDE.md) sobre uma entrega em curso: 4 grupos de revisores percorreram o catálogo de 16 classes de discrepância sobre os 7 arquivos do perímetro, com céticos de ônus invertido. **26 achados, 20 confirmados e 6 refutados.** Dezesseis foram corrigidos dentro da própria entrega (prosa que contradizia o código, a janela pré-bundle do derivador de busca, o `catch` do diálogo de Desempenho, o `noDataText` de três estados, a validação local da norma §13, a `growing` da lista, a troca do filtro *contains* pelo do corpo comum, o R4 do `check-view-integrity` e três casos de bancada — um deles medindo o vácuo). Cada correção foi provada por mutação: **8 mutações, todas mordidas pelo caso certo**. O que sobra é o que não pertence a esta entrega.

### [rev] DT-CTX-COPILOT-HELPER-T-DUPLICADO-01 — o copiloto reimplementa o `t()` do corpo comum, com bundle cacheado

- **Tipo:** Duplicação com contraparte no corpo comum (classe D8) — a instância que o catálogo do `REVIEW_GUIDE` usa como exemplo da classe.
- **O que é:** `Copilot.controller.js` define `_t(sKey, aArgs)` devolvendo `this._oBundle ? this._oBundle.getText(...) : sKey`, com o bundle **guardado no `onInit`**. O corpo comum já oferece `t()` (`apps/shared/base-controller-core.js:133-136`), que **relê o modelo a cada chamada** e por isso nunca fica com um bundle vencido.
- **Por que importa, e por que não é cosmético:** é o cache que abre a janela pré-bundle — a mesma que produziu a regressão F5 desta onda (chave crua no `noDataText`) e o defeito irmão em `_derivarConversas` que a revisão achou (R10). Com o `t()` do core, `_oBundle` não existiria e as duas janelas fechariam por construção.
- **Por que ficou de fora:** são dezenas de call sites, e a onda de manutenção de conversas acrescenta mais `_t`. Trocar no meio de duas entregas espalharia o risco em vez de concentrá-lo.
- **Gatilho:** a próxima frente que tocar o controller do copiloto.
- **Prioridade Baixa.**

### [rev] DT-CTX-UI-ENABLED-VS-VISIBLE-01 — a norma §6 manda esconder; a prática dos nove apps se divide

- **Tipo:** Conflito entre norma escrita e prática estabelecida — **compartilhado**, não do copiloto (classe D11).
- **O que é:** `mav-context-engine-shell/docs/qualidade-ui.md:135` (§6, *"A UI esconde, o backend barra"*) manda **esconder** a ação que o papel do usuário não permite. Os nove apps do shell não fazem uma coisa só:
  - **ctx-copilot** desabilita sem exceção — `apps/ctx-copilot/webapp/view/Copilot.view.xml:101`, `:108`, `:297`, `:595`, `:707` e `:744`, todos em `enabled` ligado a `ui>/canUseAi`; a única ligação de `visible` a escopo (`:325`) é a do aviso que aparece **quando falta** o escopo;
  - **ctx-matrices** esconde (22 ligações de `visible`, nenhuma de `enabled`). **Conferido em 2026-09-24 pela E3c:** os dois fragmentos novos do app (simulação da matriz e detalhe do snapshot) nasceram assim — as únicas ligações de `enabled` deles são a estado (o botão de simular preso ao `busy`), nenhuma a papel;
  - **ctx-runs** e **ctx-sources** escondem, mas **pelo manifest** Fiori Elements e não pela view — `apps/ctx-runs/webapp/manifest.json:448` e `:486`; `apps/ctx-sources/webapp/manifest.json:239`, `:254`, `:290`, `:297`, `:304`, `:311`, `:354`, `:362`, `:370`, `:401`, `:408`, `:432` e `:439`, todas `"visible": "{= ${perm>/isAdmin} }"`;
  - **ctx-admin** (5 `visible` / 3 `enabled`) e **ctx-notify** (2/2) misturam as duas formas;
  - **ctx-rules** — ✅ **decidido e aplicado em 2026-09-17** pela E3a: ação de escrita se esconde por papel, `enabled`/`editable` ficam para ESTADO (modo de edição, seleção). A única ligação de `enabled` a papel (`btnRunDryRun`, no `DryRunSection`) virou `visible`; as cinco a `page>/canEditContent`/`canEditOperational` ficam, porque embutem papel, conteúdo managed **e** modo de edição — campo de formulário em leitura mostra o valor desabilitado, e escondê-lo esconderia o dado. **Confirmado em 2026-09-23 pela E3b:** os cinco fragmentos novos do app (`ConditionBuilder`, `AggregateForm`, `JsonEditor`, `PolicyPanel`, `ExplainDialog`) nasceram nessa regra — nenhum amarra papel a `enabled`, e a barra de modo usa `enabled` por ser **estado de edição**, não papel. A DT **segue aberta** para os demais apps;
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
- **Por que agora:** a mesma classe foi consertada na coluna "Avaliação" em 2026-09-18, conserto que está no ar desde 2026-09-19 ([RESOLVIDA §56](../work/done/DIVIDA_TECNICA_RESOLVIDA.md)); a varredura que generalizou o defeito achou estas três. A própria view normatiza, no comentário da coluna Condição, que a ordenação é pelo texto exibido.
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

### [rev] DT-CTX-ESCOPO-CONGELADO-SEM-REGISTRO-01 — o escopo da conversa vive só nas FKs, e elas são anuláveis

- **Tipo:** Decisão de produto com consequência de modelo (a correção é clara; falta escolher ONDE o escopo congelado passa a viver).
- **O que acontece:** o teto de consumo de um turno é montado a partir das FKs de escopo da conversa (`system`, `source`, `matrix` de `AiConversations`). As três são **ANULA** no mapa de integridade (`srv/lib/referential-integrity.js`): apagado o sistema, a fonte ou a matriz, a FK vira nula, a normalização produz `{}` e o teto passa a ser **o tenant inteiro** — numa conversa que `srv/ai-service.cds` declara de escopo congelado e imutável (ADR-0038 r.1). O contrato promete um recorte; o runtime entrega o todo, e em silêncio.
- **O que a onda 3.3 mediu (2026-09-12):** a correção especificada — recusar o turno, ou preservar o teto congelado — **não é implementável com o modelo atual**. `AiConversations` guarda o escopo APENAS nas três FKs; não há nenhum outro registro dele. `AiTraces` não ajuda: `executedPlan` (`srv/lib/ai/context-builder-scoped.js`) devolve o `analysis`, não o escopo. Com as três FKs nulas, o código não distingue **a conversa que nasceu sem escopo** — teto do tenant inteiro, legítimo e em uso — **da conversa que tinha escopo e cujo alvo foi apagado**. Não há teto congelado a preservar, porque ele nunca foi gravado; e recusar toda conversa com FKs nulas e turnos derrubaria o uso legítimo.
- **Por que não foi corrigido aqui:** as três saídas custam decisões que esta onda não tem mandato para tomar — (a) gravar o escopo congelado na própria conversa, que é **schema change** e a §2 do PLAN declara "Sem schema change", com a porta do CSN por hash caindo; (b) as três arestas deixarem de ser ANULA, o que muda o que acontece ao excluir sistema/fonte/matriz e é decisão de produto sobre exclusão; (c) deduzir o escopo de um artefato existente, que hoje não existe.
- **Gatilho para reabrir:** a decisão entre (a) e (b). Escolhida (a), a coluna entra numa onda que admita schema change e a guarda passa a comparar FKs × congelado. Escolhida (b), o mapa de integridade muda e a FK deixa de poder ficar nula.
- **Critério de aceite:** conversa cujo alvo de escopo foi anulado ou é **recusada** com erro tipado, ou continua com o **teto congelado** — e o caso que prova isso derruba a mutação `MP2`, com a saída no anexo da onda.
- **Prioridade Média.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado A6 (classe D3); medição na onda 3.3 do PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.

### [rev] DT-CTX-IA-TRES-CORRECOES-SEM-DISCRIMINADOR-01 — ⚠️ PARCIAL: A79 está aplicado e nenhuma mutação o defende

- **Tipo:** Correção aplicada sem discriminador (o mecanismo mudou; a bancada não distingue o antes do depois).
- **⚠️ PARCIAL:** das três correções que esta DT cobria, **A39 e A135 foram provadas** em 2026-09-21 e saíram daqui — ver [RESOLVIDA §58](../work/done/DIVIDA_TECNICA_RESOLVIDA.md). Sobra o **A79**.
- **O que foi corrigido, e está no código (A79):** a tx2 re-confere a origem antes do INSERT da conversa bifurcada (`srv/ai-service.js`); origem sumida ⇒ `branchOf_ID` nulo com `branchContext` preservado, nunca um ponteiro para linha inexistente.
- **Por que segue sem prova:** exercitar a exclusão da origem **entre** a tx de estado e a tx2 exige um gancho que apague a conversa no intervalo. A razão registrada em 2026-09-21 para adiar era "frágil e sem precedente no repositório" — e a própria entrega criou o precedente: `TC-INS-7` (`test/integration/test-ai-surface.js`) usa `db.prepend` com `before('INSERT')` e `on('READ')`, handlers `async` de propósito, com remoção conferida no `finally`.
- **Correção conhecida:** um caso no molde de `TC-INS-7`, registrando `before('INSERT')` na entidade de `AiConversations` que apague a origem na primeira inserção; afirmar `branchOf_ID` nulo **e** `branchContext` preservado.
- **Critério de aceite (conferível):** a mutação que remove a re-conferência da origem na tx2 derruba o caso novo, nomeando-o, com a saída real registrada.
- **Prioridade Média.**
- **Origem:** PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO, achado A79; medição na onda 3.3 do PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO; reduzida ao resíduo por [PROMPT_CTX_INSTRUMENTOS_E_MEDICAO](../work/done/PROMPT_CTX_INSTRUMENTOS_E_MEDICAO.md) (2026-09-21).
## §29 — Achados da sessão autenticada no DEV (2026-09-19)

### [op] DT-CTX-SCAN-ERRO-CREDENCIAL-OPACO-01 — o job de leitura diz "Failed to build headers." onde a verificação diz o que houve

- **Tipo:** Texto cru do SDK exposto ao usuário.
- **O que foi medido (2026-09-19):** nas sete fontes com segredo errado do DEV, o último SCAN está `FAILED` com `lastError` = "Failed to build headers." — frase do SDK de conectividade, em inglês, sem nomear a destination nem a causa. Para as **mesmas** destinations, `checkSourceDestination` produz mensagem tipada e traduzida: "A destination '…' foi encontrada, mas a leitura de teste no sistema de origem falhou (falha de rede). Confira…".
- **Efeito:** quem investiga um SCAN falho no `ctx-runs` lê uma frase técnica que não diz o que corrigir, enquanto o produto já sabe dizer.
- **Correção conhecida:** o SCAN classificar a falha de obtenção de credencial pelo mesmo caminho da verificação — código tipado e mensagem do catálogo —, deixando o texto do SDK só no log.
- **Critério de aceite (conferível):** SCAN de fonte com segredo errado grava `lastError` com o código tipado; caso na suíte com o erro real do SDK; mutação que devolve o texto cru derruba o caso.
- **Prioridade Baixa.**
- **Origem:** sessão autenticada de 2026-09-19, ao responder o item 4 do operador.

## §30 — Apuração transversal de consumo (PROMPT_CTX_MEDICAO_TRANSVERSAL)

### DT-CTX-CANAL-API-CLIENTE-TECNICO-01 — a rota HTTP do canal `API` não tem cliente técnico autorizado

- **O que acontece:** a fronteira de canal apura `channelCalls/API` para requisição OData de `system-user` que **conclui** (`srv/lib/metering/channel.js#odata`). O token client-credentials da instância `mav-ctx-auth` é reconhecido como `system-user` (medido: `docs/work/anexos/PLAN_CTX_MEDICAO_TRANSVERSAL/etapa0-system-user.txt`), mas chega ao `MainService` com scope só `uaa.resource` — `$metadata → 403`. `xs-security.json` não declara `authorities`, então nenhum cliente técnico consegue hoje uma leitura autorizada pela rota pública, e o `+1` do elo 5 só foi provado pelo handler real no serviço servido dentro do droplet (`scripts/probe-medicao-runtime.js`, E5), não por HTTP.
- **Impacto:** o produto ainda não tem um caminho de integração técnica autorizado; quando o primeiro integrador (ou o adaptador MCP/A2A das IA-F7/F8) chegar, a decisão de COMO autorizar o cliente técnico (`authorities` na instância, service key com papel, ou instância/plano próprio) decide também o que a tarifa cobra por chamada.
- **Tratamento:** decisão de produto/segurança do operador; a apuração já está pronta e não muda com a escolha.
- **Critério de aceite:** `GET /odata/v4/main/Systems?$top=1` com token client-credentials → `200` e, após `METER_FLUSH_MS`, `channelCalls/API +1` no `SELECT` do runbook §5.6; o mesmo `GET` com token de usuário → contador inalterado.
- **Gatilho para reabrir/fechar:** o primeiro cliente técnico do produto (integração de cliente ou adaptador de canal de IA).
- **Prioridade Média.**
- **Origem:** [PROMPT_CTX_MEDICAO_TRANSVERSAL](../work/done/PROMPT_CTX_MEDICAO_TRANSVERSAL.md), findings F5 e F21 (2026-09-19).

### DT-CTX-ENGINES-NODE-SQLITE-01 — `engines.node >=20` deixa entrar um Node que não roda a suíte

- **O que acontece:** `package.json` declara `engines.node >=20`, mas `@cap-js/sqlite@3` carrega `node:sqlite` com `DatabaseSync.function`, que só existe a partir do Node 22.13 (e 23.4). Numa máquina com Node 22.12 as 30 suítes `cds.test` morrem com `ERR_UNKNOWN_BUILTIN_MODULE` (linha de base desta entrega: `75 suítes, 44 pass, 30 fail`), e o CI, que lê `engines` do `package.json`, aceitaria a mesma versão.
- **Impacto:** porta 2 impossível numa máquina que o próprio `engines` declara suportada; o desenvolvedor gasta a sessão diagnosticando o toolchain.
- **Tratamento:** alinhar `engines.node` ao requisito real do plugin (`>=22.13`), com o motivo no `package.json`, e conferir que o `node-version-file` do CI acompanha.
- **Critério de aceite:** `npm test` numa máquina com Node < 22.13 falha no `engines` (mensagem do npm), não em 30 suítes.
- **Gatilho para reabrir:** próximo bump de `@cap-js/sqlite` ou de Node.
- **Prioridade Baixa.**
- **Origem:** [PROMPT_CTX_MEDICAO_TRANSVERSAL](../work/done/PROMPT_CTX_MEDICAO_TRANSVERSAL.md), finding F2 (2026-09-19).


## §31 — Instrumentos e medição (PROMPT_CTX_INSTRUMENTOS_E_MEDICAO)

Dívidas abertas pela execução de 2026-09-21/22. A entrega fechou cinco DTs e uma parcial ([RESOLVIDA §58](../work/done/DIVIDA_TECNICA_RESOLVIDA.md)); estas sete são o que ela **descobriu** e decidiu não resolver no mesmo ato, por serem decisão de produto ou redesenho.

### [rev] DT-CTX-INGESTAO-REGISTRO-ENVENENADO-01 — um registro sem instante derruba a página inteira do pull e o lote inteiro do push

- **Tipo:** Raio de alcance de uma recusa fail-closed — decisão de produto não tomada.
- **O que acontece:** com a recusa por instante (`ingest_event_time_missing`), `deps.normalize` está **fora** do try por registro em `srv/connectors/scan.js` (pull) e `srv/connectors/ingest.js` (executor push). UM registro sem instante legível aborta a passada inteira: os registros bons da mesma página são perdidos no rollback do worker, o `scanWatermarkTo` não avança e o `scan-recovery` re-enfileira — batendo na API do cliente indefinidamente e ainda deixando a fonte parecer muda para o vigia. Na porta push, o laço de validação recusa o **lote inteiro** no primeiro evento ruim (um CloudEvent sem `time` num lote de 100 descarta os 99 bons).
- **Medido:** por sonda sobre o modelo real na revisão adversarial de 2026-09-21 (página AUDITLOG de 4 registros com o 3º sem `time`: nada entra em `Events`, watermark fica nulo; lote de 100 com o último sem `time`: `422` e zero job).
- **Por que não foi resolvido junto:** a recusa foi a decisão do PLAN; o **regime** dela não. Escolher entre "descartar o registro envenenado com contador próprio (`skippedNoTime`) e deixar a janela fechar" × "falhar a passada inteira" é decisão de produto sobre perda de dado, e o risco é latente (3,8 mil eventos do DEV, zero sem instante).
- **Correção conhecida:** mover `normalize` para dentro do try por registro com log tipado nomeando o `nativeEventId` descartado; ou manter tudo-ou-nada e declará-lo no contrato da porta.
- **Critério de aceite (conferível):** caso com página/lote misto (um ruim, N bons) afirmando o número de linhas que entram e o estado do watermark; mutação que devolva o `normalize` para fora do try derruba o caso.
- **Gatilho:** primeiro produtor real emitir registro sem instante, ou a decisão de produto acima.
- **Prioridade Alta.**
- **Origem:** [PROMPT_CTX_INSTRUMENTOS_E_MEDICAO](../work/done/PROMPT_CTX_INSTRUMENTOS_E_MEDICAO.md), revisão adversarial da ETAPA 9 (2026-09-21).

### [op] DT-CTX-VIGIA-FATOR-OSCILANTE-01 — o vigia lê o fator de agora, não o que o agendamento praticou

- **Tipo:** Falso alarme observado em produção.
- **O que acontece:** `windowFor` usa o fator **vigente no instante da varredura**. Quando ele cai de 4 para 1 sem que a cadência praticada tenha voltado, a janela encolhe e a fonte fica "calada" por um adiamento que o próprio produto fez.
- **Medido no DEV (2026-09-21):** com o tenant `EXHAUSTED` o tempo todo (`balance = -389`, `credit-watch` registrando fator 4), o vigia aplicou fator 4 às 19:30 (janelas de 12 h e 16 h) e fator 1 às 21:19 (3 h e 4 h) — e `Central_Audit_Log_Service`, **saudável**, cadência 15 min, ganhou achado sintético de silêncio.
- **Três gatilhos possíveis, nenhum isolado como causa daquele tick:** (a) plataforma indisponível ou exceção no `credit-watch` — `srv/lib/credit.js` faz `statusCache.delete` por fail-open, envenenando o tick seguinte; (b) restart do worker, que zera o cache em processo (enfraquecida: o 1º tick depois dos dois boots aplicou fator 4); (c) recarga de crédito, com o próximo SCAN ainda agendado na cadência degradada.
- **Já mitigado:** `credit-watch` passou a ser registrado **antes** do `silence-watchdog` (`srv/connectors/index.js`), de modo que o vigia lê cache escrito no mesmo tick — guarda `TC-INS-15`, mutação `M-INS-11`.
- **Correção conhecida:** derivar a janela do `scheduledAt` do próximo SCAN da fonte — a alternativa que o PLAN §3.3 rejeitou de propósito ("cria uma segunda definição de cadência"), e reabri-la é decisão do operador. Instrumentar o `credit-watch` para registrar quando apaga o cache e por quê também é pré-requisito: hoje ele só loga o caminho feliz.
- **Critério de aceite (conferível):** caso com dois sweeps e o fator caindo entre eles, afirmando que a fonte cuja varredura está agendada à frente **não** alarma.
- **Gatilho:** já disparado — reabre a cada oscilação observada.
- **Prioridade Alta.**
- **Origem:** [PROMPT_CTX_INSTRUMENTOS_E_MEDICAO](../work/done/PROMPT_CTX_INSTRUMENTOS_E_MEDICAO.md), findings F30/F31 (2026-09-21).

### [rev] DT-CTX-INSTANTE-IMPLAUSIVEL-01 — a porta exige instante legível, não plausível

- **Tipo:** Lacuna de validação numa guarda nova.
- **O que acontece:** `instanteOu422` (`srv/connectors/normalize.js`) e a gêmea em `validateCloudEvent` (`srv/connectors/push.js`) recusam instante ausente ou ilegível, mas `new Date(<número>)` é válido: epoch em **segundos** (`1718000000`) passa e vira `1970-01-20T21:13:20.000Z` (medido). Um produtor que mande número em segundos põe evento na época — o estado que a entrega existe para tornar impossível — sem nenhum `new Date(0)` no arquivo para o grep achar.
- **Por que não foi resolvido junto:** nenhum dos três produtores manda número (ISO no Audit Log e no CF, RFC 3339 no CloudEvents), e exigir plausibilidade é **regra nova**, não a decidida no PLAN.
- **Correção conhecida:** recusar `d.getTime()` anterior a um piso (ex.: 2000-01-01) com o mesmo código, cobrindo os três shapes numéricos (ms, s, string numérica).
- **Critério de aceite (conferível):** `normalize(<conector>, { time: 1718000000 })` recusa com `ingest_event_time_missing`; caso e mutação nomeados.
- **Gatilho:** aparecer `occurredAt` anterior a 2000 no DEV, ou entrar conector cujo instante seja numérico.
- **Prioridade Baixa.**
- **Origem:** [PROMPT_CTX_INSTRUMENTOS_E_MEDICAO](../work/done/PROMPT_CTX_INSTRUMENTOS_E_MEDICAO.md), revisão adversarial da ETAPA 9 (2026-09-21).

### [rev] DT-CTX-PAGING-CADEADO-MEIA-VOLTA-01 — o cadeado da guarda de paginação prende um sentido só

- **Tipo:** Cobertura parcial de guarda executável.
- **O que acontece:** o self-test de `mav-context-engine-shell/tools/check-paging-callsites.js` confere `RECEPTORES → RE_VERBO`, nunca o inverso: acrescentar uma alternativa ao regex sem pôr na lista passa verde, e a contagem "N receptor(es) vigiado(s)" do sumário passa a mentir. Junto: `readAll` está no regex e **não** em `VERBOS_PAGINADOS`, então um app cujo módulo de dados exporte só `readAll` não é reconhecido como porta (`mapearPortas`) e cai na remediação genérica.
- **Por que não foi resolvido junto:** fechar exige derivar uma das duas visões da outra (ou montar o `RE_VERBO` a partir da lista) — redesenho da guarda; e mexer em `VERBOS_PAGINADOS` muda reconhecimento de porta e remediação, fora do escopo do PLAN (P5).
- **Critério de aceite (conferível):** acrescentar uma alternativa ao `RE_VERBO` sem tocar em `RECEPTORES` faz o self-test **reprovar**, nomeando a alternativa órfã.
- **Gatilho:** próximo receptor novo, ou o fecho da DT irmã `DT-CTX-PORTA-CONTRATO-DIVERGENTE-01`.
- **Prioridade Baixa.**
- **Origem:** [PROMPT_CTX_INSTRUMENTOS_E_MEDICAO](../work/done/PROMPT_CTX_INSTRUMENTOS_E_MEDICAO.md), revisão adversarial da ETAPA 9 (2026-09-21).

### [rev] DT-CTX-MARCADOR-CHECKDEST-SEM-PROVA-01 — o segundo marcador de defeito relançado não tem caso que o defenda

- **Tipo:** Correção aplicada sem discriminador (metade da DT irmã, declarada).
- **O que acontece:** `checkSourceDestination: defeito não tratado, relançado` (`srv/service.js`) foi acrescentado junto com o irmão de `listSourceCandidates`, mas `TC-INS-6` itera só `['listSourceCandidates']` — a outra action recusa antes da lib sem o contexto de tenant completo (`destination_tenant_context_required`). Apagar a linha não deixa nenhuma suíte vermelha (medido).
- **Correção conhecida:** montar na suíte o contexto de tenant que a action exige e estender o laço de `TC-INS-6`.
- **Critério de aceite (conferível):** apagar o `LOG.error` de `checkSourceDestination` derruba o caso, nomeando-o.
- **Gatilho:** próxima frente que tocar `checkSourceDestination` ou a suíte `test-admin-surface`.
- **Prioridade Baixa.**
- **Origem:** [PROMPT_CTX_INSTRUMENTOS_E_MEDICAO](../work/done/PROMPT_CTX_INSTRUMENTOS_E_MEDICAO.md), revisão adversarial da ETAPA 9 (2026-09-21).

### [rev] DT-CTX-FIXTURE-TIME-FABRICADO-01 — os instantes acrescentados ao corpus não estão marcados como fabricados

- **Tipo:** Procedência de fixture.
- **O que acontece:** os 16 `time` que a entrega acrescentou a `test/fixtures/auditlog-payloads-referencia.json` são uma rampa de um em um minuto (`2026-04-15T20:10` … `20:25`), enquanto os outros 39 casos carregam instantes de captura real com precisão de milissegundo. O `_comentario` do arquivo declara os payloads como recorte REAL e manda que cópia adaptada "nomeie o caso-irmão e o campo trocado" — nenhum `origem` foi atualizado.
- **Impacto:** nada mede errado hoje (o teste afirma **presença**, nunca valor); o que falta é a marca de procedência que a convenção do próprio arquivo pede.
- **Correção conhecida:** marcar em cada `origem` que `time` é campo acrescentado pela bancada, ou trazer os instantes reais do bloco citado; no caso `-severe`, usar o mesmo `time` do irmão que o `origem` declara.
- **Critério de aceite (conferível):** todo caso cujo `raw.time` foi acrescentado tem a marca no `origem`.
- **Gatilho:** próxima frente que tocar o corpus.
- **Prioridade Baixa.**
- **Origem:** [PROMPT_CTX_INSTRUMENTOS_E_MEDICAO](../work/done/PROMPT_CTX_INSTRUMENTOS_E_MEDICAO.md), revisão adversarial da ETAPA 9 (2026-09-21).

### [op] DT-CTX-SONDA-INS-RESIDUO-01 — a fonte de sondagem do elo 4 ficou no tenant do DEV

- **Tipo:** Resíduo de sondagem.
- **O que acontece:** a fonte push criada para provar a recusa na porta deployada (`15dfc505-d420-41dc-8468-73c3ea95db03`, `S4_EVENTS`, sem destination) e o 1 evento de teste que ela ingeriu ficaram no tenant do DEV, **desabilitados**.
- **Impacto:** nenhum em medição — fonte desabilitada não é varrida nem vigiada.
- **Tratamento:** apagar pela tela do `ctx-sources`; é ato do operador.
- **Critério de aceite (conferível):** a fonte não aparece em `GET /main/Sources`.
- **Gatilho:** próxima limpeza do DEV.
- **Prioridade Baixa.**
- **Origem:** [PROMPT_CTX_INSTRUMENTOS_E_MEDICAO](../work/done/PROMPT_CTX_INSTRUMENTOS_E_MEDICAO.md), ETAPA 8 elo 4 (2026-09-21).
---

## §32 — Composição dos adaptadores de eventos (PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO)

Dívidas abertas pela execução da E4a em 2026-09-22. A entrega não fechou nenhuma DT pré-existente. As que restam aqui nasceram da revisão adversarial da ETAPA 10 — são os achados confirmados que ficaram **fora do escopo** daquela entrega, cada um com a medição que o sustenta. A que nasceu do achado da ETAPA 7, sobre o modo v1 aceitar campo fora do vocabulário, foi **resolvida pela E5** em 2026-09-23 ([RESOLVIDA §61](../work/done/DIVIDA_TECNICA_RESOLVIDA.md)).

---

---

### [rev] DT-CTX-GUARDA-IDENTIDADE-SO-LITERAL-01 — a guarda de identidade enxerga só o literal inteiro

- **Tipo:** Limite conhecido de guarda textual, medido e não documentado.
- **O que acontece:** `scripts/check-tipo-fora-do-adaptador.js` procura a identidade como palavra inteira no fonte mascarado. A identidade montada em pedaços não casa.
- **Medido (2026-09-22):** plantando cada forma em `srv/lib/destinations.js` e rodando a guarda — literal direto **acusa**; concatenação de duas metades, template com interpolação vazia, `String.fromCharCode(65,85,68,73,84,76,79,71)` e `join` de um array de duas metades **passam**. 4 de 5 formas escapam.
- **Por que isto importa:** a guarda sustenta P4 do PLAN ("identidade só no descritor"). Ela impede o descuido, que é o caso real; não impede a contorção. O limite precisa estar escrito para ninguém a ler como prova forte.
- **Por que não foi resolvido junto:** fechar exige percorrer a AST em vez de texto, o que muda a natureza da guarda e do instrumento compartilhado.
- **Correção conhecida:** análise de AST com avaliação de literais constantes; ou, mais barato, aceitar o limite e registrá-lo no cabeçalho da guarda.
- **Critério de aceite (conferível):** as 4 formas medidas passam a ser acusadas, com caso de self-test para cada uma; **ou** a decisão explícita de manter o limite, com ele declarado no docblock da guarda e um caso que congele o comportamento.
- **Gatilho:** primeira tentativa observada de contornar, ou a adoção de análise por AST no repositório.
- **Prioridade Baixa.**
- **Origem:** [PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO](../work/done/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO.md), ETAPA 10 (finding F10-identidade-bypass).

---

## §33 — Catálogo de regras compartilhado (PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO)

Dívidas abertas pela execução da E5 em 2026-09-23. A entrega fechou duas DTs pré-existentes (`DT-CTX-VOCABULARIO-POR-CONECTOR-01` e `DT-CTX-REGRA-V1-CAMPO-FORA-DO-VOCABULARIO-01`, em [RESOLVIDA §61](../work/done/DIVIDA_TECNICA_RESOLVIDA.md)). As três abaixo são achados confirmados pela revisão adversarial da ETAPA 11 que ficaram **fora do escopo** desta entrega, cada um com a medição que o sustenta. A quinta, sobre o silêncio das regras do Cloud Foundry fora da calibração, e a dos README da referência fora do hash fecharam no mesmo dia por decisão do operador: a calibração por criticidade é o padrão e todo desvio é declarado; a citação de README saiu do `source` e a guarda passou a conferir toda citação em `source` contra `reference.docs` ([RESOLVIDA §61](../work/done/DIVIDA_TECNICA_RESOLVIDA.md)).

### [rev] DT-CTX-FIXTURE-GUID-DE-COPIA-01 — o identificador de uma cópia adaptada é o da fonte

- **Tipo:** derivado que deixou de ser função do conteúdo.
- **O que acontece:** a origem de cada fixture desachatada declara o contrato `guid = sha256 do bloco`. As cópias adaptadas mudaram o bloco e mantiveram o `guid` da fonte, então dois registros semanticamente distintos carregam a mesma identidade. Como o `guid` é o `nativeEventId` do adaptador do Cloud Foundry, essa é a identidade que o produto usaria na ingestão.
- **Medido (2026-09-23):** 34 fixtures do CF carregam `guid`, sobre 13 valores distintos; **4 deles cobrem conteúdos diferentes**, num total de 20 fixtures. O pior, `35dcfef2d3da04853ed71c911c21a335`, aparece em 11 fixtures com 3 conteúdos. Nenhum caso do inverso (corpos iguais com identificadores diferentes).
- **Por que não foi resolvido junto:** corrigir exige recalcular o identificador nas fixtures **e** em `test/fixtures/adapters/corpus/CF_EVENTS.json`, que é a entrada do GOLDEN do Cloud Foundry. A Diretiva 11 desta entrega permite regravar o golden uma vez, com o diff provado limitado — e essa vez já foi gasta na chave nova. Regravá-lo de novo aqui tiraria da régua a propriedade que a torna régua.
- **Impacto hoje:** zero. O identificador sintético só existe em fixture, e em produção o `guid` vem do evento real da plataforma. Nenhum caso atual deduplica por ele.
- **Correção conhecida:** recalcular o identificador de toda cópia adaptada a partir do bloco dela, no manifesto e no corpus, e regravar o golden do CF no mesmo ato, com o diff provado limitado aos registros adaptados.
- **Critério de aceite (conferível):** nenhum identificador cobre dois conteúdos e nenhum conteúdo tem dois identificadores, conferido por caso.
- **Gatilho:** qualquer teste que ingira fixtures pelo caminho real (a UNIQUE de `(source, nativeEventId)` derrubaria um dos dois em silêncio), ou a próxima entrega que toque o corpus do CF.
- **Prioridade Média.**
- **Origem:** [PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO](../work/done/PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO.md), revisão adversarial da ETAPA 11, lente "fixture que mente".

### [rev] DT-CTX-FIXTURE-NEGATIVA-MULTIFOLHA-01 — quinze negativas não isolam o que a regra distingue

- **Tipo:** fixture correta e não informativa.
- **O que acontece:** uma negativa prova que a regra DISTINGUE quando é recusada por UMA folha, e a origem a nomeia. Em quinze casos o registro escolhido está tão distante da regra que várias folhas o recusam ao mesmo tempo: a origem nomeia uma folha certa, mas a negativa não prova o que a variante existe para provar.
- **Medido (2026-09-23):** das 51 negativas das entradas com regra, 33 recusam por exatamente uma folha discriminante; 15 recusam por duas ou mais. Os extremos são `AUTH_CLIENT_AUTH_FAILED_BURST` (3 de 3 folhas) e `INT_IFLOW_DEPLOY` (5 de 5).
- **Por que não foi resolvido junto:** as três negativas do Cloud Foundry que isolavam o eixo ERRADO foram corrigidas nesta entrega, porque eram do recorte. As quinze restantes são do corpus do Audit Log, e consertá-las é escolher, uma a uma, um registro real que difira da regra por uma folha — curadoria sobre o corpus inteiro, não sobre o recorte.
- **Correção conhecida:** para cada uma, um registro real do corpus que a regra recuse por exatamente uma folha, com essa folha nomeada na origem.
- **Critério de aceite (conferível):** a varredura que mediu isto, virada caso: nenhuma negativa de entrada com regra é recusada por mais de uma folha do `all` de topo.
- **Gatilho:** a próxima entrega que toque as fixtures do Audit Log, ou a primeira vez que uma dessas regras mudar de condição.
- **Prioridade Baixa.**
- **Origem:** [PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO](../work/done/PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO.md), revisão adversarial da ETAPA 11, lente "fixture que mente".

### [rev] DT-CTX-VARIANTE-LIMIAR-SEM-CASO-01 — a variante severa da rajada não tem fixture que toque o limiar

- **Tipo:** prova que existe noutro lugar e não no manifesto.
- **O que acontece:** `AUTH_CLIENT_AUTH_FAILED_BURST/AUDITLOG/v1-burst-severo` difere da base **só** em `aggregate.threshold.value` (100 contra 10). Um par de fixtures de um evento não consegue, por construção, distinguir as duas: o manifesto afirma a variante e prova apenas o `when`, que é comum às duas.
- **Medido (2026-09-23):** o `when` das duas regras é byte a byte idêntico; a positiva da variante casa a regra base e vice-versa. A positiva ainda declara ser "o mesmo registro" da base quando o instante difere em seis minutos.
- **Por que não é grave:** o limiar **está** provado, por outro caminho — `TC-AREA-13` semeia 100 falhas do mesmo cliente e exige que as duas rajadas disparem, e com 10 exige que só a base dispare. O que falta é a prova estar ao lado da entrada que a afirma.
- **Correção conhecida:** uma forma de declarar fixture de agregação no manifesto (N eventos numa janela, com o veredito da contagem), e a origem da positiva corrigida para declarar o instante adaptado.
- **Critério de aceite (conferível):** a entrada da variante severa tem caso executável que a distingue da base.
- **Gatilho:** quando houver forma de declarar fixture de agregação no manifesto.
- **Prioridade Baixa.**
- **Origem:** [PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO](../work/done/PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO.md), revisão adversarial da ETAPA 11, lente "fixture que mente".


## §34 — Autoria completa de regras no ctx-rules (PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES)

### [novo] DT-CTX-SHELL-GUIA-GUARDAS-DESALINHADO-01 — a tabela de guardas do guia não é o mapa da cadeia que ela diz mapear

- **Tipo:** Documentação desalinhada do código, nos dois sentidos.
- **O que acontece:** o §9 do `mav-context-engine-shell/docs/new-app-guide.md` apresenta uma tabela como a lista do que a cadeia `check:front` cobra. Ela **omite** três guardas que rodam nela — `test-rule-policy`, `test-rule-summary` e `test-scope-filter` — e **lista** três que não rodam nela: `check-workspaces`, `check-deps` e `check-apps` são scripts npm irmãos, encadeados antes dela no `npm run lint`.
- **Efeito:** quem lê o guia para entender o que a cadeia cobra encontra três guardas invisíveis e três falsos membros. O guia deixa de ser o mapa da cadeia, que é a função que ele se atribui.
- **Por que não foi fechado na entrega que o achou:** fechar exige decidir se a tabela documenta a cadeia `check:front` ou o `npm run lint` inteiro — são recortes diferentes, e escolher um reescreve a seção. A E3b precisava acrescentar **uma** linha (`test-definition-tree`), e acrescentou na posição certa da cadeia.
- **Correção conhecida:** decidido o recorte, gerar a tabela a partir do `package.json` em vez de mantê-la à mão — é o que impede o desalinhamento de voltar.
- **Critério de aceite (conferível):** o conjunto de nomes da tabela é exatamente o conjunto de scripts do recorte escolhido, conferível por comparação com o `package.json`.
- **Gatilho:** a decisão do operador sobre o recorte, ou a próxima guarda nova na cadeia.
- **Prioridade 🟠 Média.**
- **Origem:** [PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES](../work/done/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md), finding F-05 da ETAPA 1.

## §35 — Porta de runtime única (PROMPT_CTX_PROCESSO_PORTA_DE_RUNTIME)

### [novo] DT-CTX-FERRAMENTAL-NAVEGADOR-01 — o quarto degrau da porta de runtime não tem ferramental

- **Tipo:** Ferramental ausente para a norma `1.7.0` (PROMPT_GUIDE §5.4).
- **O que acontece:** a norma define o degrau de **navegador** (renderização e comportamento: a página abre sem exceção, o controle existe, o clique dispara a requisição certa) como o degrau mais alto da prova de máquina, e a cláusula de transição manda marcar `aguarda degrau 4` os itens de comportamento enquanto `ctx-shell:tools/navegador/` não existir. Ele não existe. O ciclo com Chromium já existiu — `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md:268` (2026-08-19) — e o ferramental da auditoria de 2026-09-06 não foi versionado.
- **O que falta:** `PLAN_CTX_FERRAMENTAL_NAVEGADOR` — Playwright no shell, sondas em `tools/navegador/` com self-test, piso e mutação, login pela FASE 3 da `/sessao-dev`, decisão local × deployado por volta do ciclo. Referenciado pelo PLAN desta entrega (§0, §3.5), não contido nele.
- **Gatilho:** o PLAN aprovado pelo operador.
- **Critério de aceite (conferível):** `ctx-shell:tools/navegador/` existe, com self-test, piso e prova por mutação; a `/run-prompt` FASE 3 item 7 roda a sonda do roteiro da ETAPA; e a cláusula de transição sai do [PROMPT_GUIDE §5.4](../process/PROMPT_GUIDE.md). Enquanto ele não existir, item de **comportamento** de UI continua atravessando a porta pelo olho do operador — foi assim que a E3b fechou em 2026-09-23, em duas rodadas de juízo que acharam sete defeitos que a bancada não via.
- **Prioridade 🔴 Alta** — enquanto ele não existe, todo item de comportamento de UI espera o operador.
- **Origem:** [PROMPT_CTX_PROCESSO_PORTA_DE_RUNTIME](../work/done/PROMPT_CTX_PROCESSO_PORTA_DE_RUNTIME.md), ETAPA 12; marco em [RESOLVIDA §63](../work/done/DIVIDA_TECNICA_RESOLVIDA.md).

### [novo] DT-CTX-GUARDA-PROMPT-ESPERADO-EM-NEGRITO-01 — a guarda não re-executa a expectativa em negrito

- **Tipo:** Ponto cego da guarda `scripts/check-prompt-validacoes.js`.
- **O que acontece:** `reexecutar` só re-executa a linha `grep -c … → N` quando `N` é número nu (`/^\d+$/` depois de tirar as crases). A convenção do repositório escreve o pós-estado em negrito (`→ **1**`) e as faixas como `≥ N`; nenhuma das duas é re-executada — nem pelo `--prompt` depois da execução. Uma expectativa de pós-estado errada passa em silêncio; nesta entrega o F-06 (ETAPA 1) e o F-08 (ETAPA 7) foram achados à mão por isso.
- **Por que não foi corrigido aqui:** re-executar o negrito na varredura do corpus reprovaria todo PROMPT ainda não executado em `docs/work/` (o pós-estado não vale antes da execução). A saída é uma decisão de convenção — por exemplo, `--prompt` re-executar também o negrito e o `≥` como modo pós-execução, mantendo a varredura do corpus só nos nus — e cabe ao operador.
- **Critério de aceite (conferível):** self-test com um caso `**1**` errado acusado em `--prompt`; a varredura do corpus continua OK.
- **Prioridade 🟠 Média** — é a porta 1 do DoD com um ponto cego conhecido.
- **Origem:** [PROMPT_CTX_PROCESSO_PORTA_DE_RUNTIME](../work/done/PROMPT_CTX_PROCESSO_PORTA_DE_RUNTIME.md), §4.2b e ETAPA 12.

### [novo] DT-CTX-TEMPLATE-RETRO-PENDENTE-01 — três metodologias originadas aqui ainda não chegaram ao golden path

- **Tipo:** Retropropagação pendente.
- **O que acontece:** `1.6.0` (PLAN de revisão + catálogo de discrepâncias), `1.6.1` (revisão nomeia o sucessor; README do anexo abre pelo objetivo) e `1.6.3` (finding crítico e avaliação arquitetural na revisão) foram originadas neste produto e nunca retropropagadas ao `mav-cap-template`; `1.6.4` e `1.7.0` foram, em 2026-09-23. O `TEMPLATE_VERSION` dos dois repositórios já nomeia as três; faltava o registro de dívida.
- **Critério de aceite (conferível):** a proposta ao template — as três entradas no `tpl:docs/process/CHANGELOG.md` e o `tpl:TEMPLATE_VERSION` sem a lista de pendências — aceita e entregue pelo próprio template; este repositório propõe e não edita o template ([acordo de entrega](../process/ACORDO_DE_ENTREGA.md) §5).
- **Prioridade 🟢 Baixa** — não bloqueia entrega; é dívida do golden path.
- **Origem:** [PROMPT_CTX_PROCESSO_PORTA_DE_RUNTIME](../work/done/PROMPT_CTX_PROCESSO_PORTA_DE_RUNTIME.md), ETAPA 12.

## §36 — E3c: o ctx-matrices consumindo o servidor (PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES)

### [guarda] DT-CTX-SHELL-GUARDA-DECORACAO-SEM-LEITOR-01 — decoração de linha sem leitor escapa de todas as guardas do shell

- **Tipo:** Ponto cego de guarda, medido por duas instâncias vivas.
- **O que acontece:** `tools/check-modelo-sem-leitor.js` cobra leitor para `setProperty("/caminho")` — escrita de **propriedade de modelo**. A outra metade do padrão do shell é a **decoração de linha**: o controller monta `b._algumaCoisa` em cada registro e entrega o array inteiro por `setData`. Essa escrita não casa com o padrão da guarda, e o próprio `leitores()` mascara atribuição de membro como "não é leitura". `check-membros-sem-uso` também não alcança: ele olha membro de **controller**, não de objeto de dado.
- **Como isso foi medido:** a E3c decorava quatro campos sem leitor. Dois eram requisito da tela que não chegava a ela (`_modeText` e `_connectorTypeText`, a coluna de modo e a de tipo de fonte da RF-MAT-01) e dois eram trabalho puro jogado fora (`_ruleId`, `_policy`). A cadeia `npm run lint` inteira, com 31 elos, passava verde.
- **O remendo que existe hoje:** `TC-E3-49`, na bancada, varre as decorações de `_loadBindings` do `ctx-matrices` e cobra leitor pelo prefixo do modelo certo. É **um app e um método** — não é guarda.
- **Correção conhecida:** estender `check-modelo-sem-leitor` a um terceiro padrão — membro `_`-prefixado atribuído a um registro que depois vai para `setData`/`setModel` —, com a mesma saída de escape por comentário declarado que os outros dois padrões já têm.
- **Critério de aceite (conferível):** o self-test da guarda ganha um caso `decoração sem leitor → acusa` e um controle `decoração lida pelo binding → limpo`; a mutação que esvazia a célula de modo da tabela de vínculos passa a ser acusada pela **guarda**, e não só pelo caso da bancada.
- **Prioridade 🟠 Média** — a cadeia dá verde sobre requisito que não chega à tela, que é a classe de defeito mais cara de achar.
- **Origem:** [PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES](../work/done/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md), auditoria de fecho da E3 (2026-09-24).

### [tela] DT-CTX-RULES-RESIDUO-E3B-01 — dois requisitos do editor ficaram no meio do caminho na E3b

- **Tipo:** Requisito parcialmente entregue, achado na auditoria de fecho da E3.
- **RF-RUL-06 — os campos referenciados nunca renderizam.** O controller calcula a lista e a entrega ao modelo, mas o `Tokenizer id="tokReferencedFields"` de `view/fragments/JsonEditor.fragment.xml` **não tem binding de agregação**: o `<tokens>` traz um `Token` estático com `text="{editor>key}"` e nenhum contexto de lista. Nada aparece. Some-se a isso que o painel inteiro só é visível no modo JSON, de modo que quem edita pelo construtor não vê resumo nem campos "a cada alteração", que é o que o requisito pede. O ícone de dado pessoal, previsto no PROMPT da E3b, também não existe no token.
- **RF-RUL-10 — entregue, sem caso que o defenda.** Resumo servido por versão congelada, diff rascunho × publicado e reversão com confirmação existem e funcionam no código. Nenhum `TC-E3-*` exercita a reversão, a troca do diff ou a tabela de versões. Falta o caso, não o comportamento — e sem ele a próxima mexida no bloco não tem rede.
- **Por que não foi fechado aqui:** a E3c é inteira do `ctx-matrices`; mexer no editor do `ctx-rules` no ato de arquivar a E3 seria abrir uma frente no fecho de outra.
- **Critério de aceite (conferível):** o `Tokenizer` ganha `tokens="{editor>/referencedFields}"` e a tela mostra os campos nos dois modos; e `rg -n "onRevert|onToggleDiff" tools/test-verbos-runtime.js` → ≥ 1 hit.
- **Prioridade 🟠 Média.**
- **Origem:** [PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES](../work/done/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md), auditoria de fecho da E3 (2026-09-24).

### [tela] DT-CTX-MATRICES-GERACAO-DE-LEITURA-01 — a página da matriz não confere a qual matriz a resposta pertence

- **Tipo:** Corrida de carga com escrita em chave errada. **Pré-existente**; esta entrega a alarga.
- **O que acontece:** nenhuma leitura do `MatrixObjectPage` carrega a identidade da matriz que a pediu, e `onScopeOrderChange` é o único mutador de escopo **sem** `setBusy`. Com a tela livre, dá para voltar e abrir outra matriz enquanto a recarga da anterior está em voo; a resposta atrasada chega depois e vence, e a aba passa a mostrar escopos ou vínculos de outra matriz.
- **Efeito:** a partir daí `_move`, `onUnlinkRule` e `onToggleBindingEnabled` montam a chave com `this._matrixId` — já a nova — e `rule_ID` — ainda da antiga. A gravação vai para uma chave que ou não existe ou é de **outro** vínculo. Escrita em chave errada é a pior classe de defeito desta tela.
- **O que esta entrega alargou:** `_refreshAffinity` cruza o modelo de escopos com `_allBindings` sem conferir que os dois são da mesma matriz, e produz um número plausível e errado.
- **Por que não foi fechado aqui:** o conserto é um contador de geração em `_onRouteMatched`, capturado por `_loadAll` e conferido em cada `.then`, mais `setBusy` no `onScopeOrderChange` — mudança no ciclo de carga inteiro do controller. O PROMPT não escopou isso, e o PROMPT executa, não re-decide.
- **Critério de aceite (conferível):** toda leitura do controller compara a geração capturada com a corrente antes de escrever no modelo, e `grep -c "setBusy" controller/MatrixObjectPage.controller.js` cobre também `onScopeOrderChange`; caso discriminador que resolve a leitura da matriz A depois de trocar para a B e cobra que nada do modelo mudou.
- **Gatilho:** par PLAN/PROMPT próprio — é entrega, não remendo.
- **Prioridade 🔴 Alta.**
- **Origem:** [PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES](../work/done/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md), finding F-12 da revisão adversarial (ETAPA 11).

### [tela] DT-CTX-MATRICES-AFINIDADE-APROXIMADA-01 — a compatibilidade do escopo é aproximação declarada

- **Tipo:** Número da tela que não reproduz a conta do motor.
- **O que acontece:** a coluna de compatibilidade conta pela linha **viva** de `Rules`, não pelo conteúdo congelado, e não confere o `connectorType` da própria matriz — que `srv/lib/classifier.js:415-416` usa para descartar a matriz inteira.
- **O que já foi corrigido:** a coluna aplica publicação e liveness dos dois lados, e o texto deixou de afirmar "N regras avaliam aqui" — que é a conta do classificador — para falar de **compatibilidade de tipo**. A tela não promete mais do que entrega.
- **O que resta divergindo:** regra cujo tipo mudou depois da última republicação da matriz é contada pelo tipo novo; e matriz pinada num tipo não mostra que descarta a fonte inteira.
- **Correção conhecida:** derivar de `dryRunMatrix`, que já serve `inScope` e `skippedEntries` para o par matriz × fonte. Custa uma requisição por linha de escopo e é desenho que o PROMPT não decidiu; `MATRIX_FIELDS` também precisaria do `connectorType` da matriz.
- **Critério de aceite (conferível):** o número da coluna coincide com o que `dryRunMatrix` devolve para o mesmo par matriz × fonte, incluindo a matriz pinada num tipo que a fonte não serve.
- **Prioridade 🟠 Média** — é aproximação **declarada**, não afirmação falsa.
- **Origem:** [PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES](../work/done/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md), finding F-11 da revisão adversarial (ETAPA 11).

### [tela] DT-CTX-MATRICES-EXPLICACAO-NAO-RENDERIZADA-01 — o interruptor pede ao servidor um cálculo que a tela descarta

- **Tipo:** Trabalho pedido e jogado fora.
- **O que acontece:** o interruptor "Explicar por nó" da simulação faz o servidor gastar um `explainDefinition` por evento amostrado (`srv/service.js:1687-1690`), e o diálogo não tem coluna, painel nem clique que leia `explanations`. O único efeito visível do interruptor é quando ele **falha**: a faixa que explica por que a lista veio vazia em regra simples e de agregação.
- **Por que não foi fechado aqui:** o PROMPT pede que a lista vazia seja explicada, e isso está feito e provado (`TC-E3-39`, com o controle positivo). Renderizar os nós é desenho novo.
- **Correção conhecida:** o `ctx-rules` já tem o molde — `view/fragments/ExplainDialog.fragment.xml`. A alternativa honesta, se a renderização não vier, é **retirar** o interruptor.
- **Critério de aceite (conferível):** com explicação pedida e regra em árvore, a tela mostra os nós percorridos; ou o interruptor não existe mais e `grep -c "explain" view/fragments/MatrixDryRunDialog.fragment.xml` → 0.
- **Prioridade 🟠 Média.**
- **Origem:** [PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES](../work/done/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md), finding F-13 da revisão adversarial (ETAPA 11).

### [tela] DT-CTX-MATRICES-FILTRO-VINCULAR-01 — o diálogo de vincular não recorta por modo nem por tipo de fonte

- **Tipo:** Requisito entregue pela metade, por premissa caída.
- **O que acontece:** a RF-MAT-02 pede filtro por **modo** e por **tipo de fonte** no diálogo de vincular regras. `sap.m.TableSelectDialog` não hospeda controle arbitrário na versão do projeto (`minUI5Version` 1.136): o language server do UI5 recusou `infoToolbar` e `subHeader`, e não há precedente de nenhuma das duas no shell.
- **Efeito:** num catálogo de 89 regras, achar "as de agregação do AUDITLOG" continua sendo leitura linha a linha. O dado está na tela — cada linha traz o modo e o tipo de conector — e a busca por texto varre nome, descrição e a condição servida; o que falta é o recorte declarado.
- **Ponto cego que quase passou:** `check-view-integrity` **não** valida nome de aggregation. A forma errada atravessaria a cadeia inteira e quebraria só ao abrir o diálogo.
- **Correção conhecida:** trocar `TableSelectDialog` por `Dialog` + `Table`, onde `infoToolbar` existe. Isso reescreve seleção múltipla, busca, `growing` e confirmação de um diálogo que funciona.
- **Critério de aceite (conferível):** os dois `Select` existem no fragmento e o caso `TC-E3-24` cobra a lista recortada, em vez de declarar a ausência.
- **Prioridade 🟠 Média** — é conveniência de busca, não correção.
- **Origem:** [PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES](../work/done/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md), finding F-07 da ETAPA 4 (premissa caída, §10.2).

## §37 — Fecho do master do motor agnóstico (PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER)

### [banco] DT-CTX-SUPPRESSIONSTATES-SEM-INDICE-01 — o estado de supressão por atributos é lido no caminho quente sem índice

- **Tipo:** Acesso a estado explicitamente ilimitado sem índice, contra a convenção do próprio repositório.
- **O que acontece:** `SuppressionStates` (`db/schema.cds:654-660`) tem PK composta `(rule, source, matrix, attributeHash)`. O classificador a lê a cada varredura de fonte por `WHERE source_ID = ? AND suppressUntil > ?` (`srv/lib/classifier.js:801-804`), e a retenção a apaga por `WHERE suppressUntil < ?` (`srv/lib/retention.js:662-666`). `source_ID` **não** é a coluna líder da PK, e `db/src/` tem quatro `.hdbindex` — nenhum desta entidade.
- **Por que importa:** a isenção de retenção da supressão legada se apoia em cardinalidade limitada (`|rules × sources × matrices|`). A nova multiplica por tupla de atributos — a E2 escreveu isso em `srv/lib/retention.js:299-300` para justificar a limpeza — e recebeu o mesmo tratamento de acesso da limitada. No SQLite da suíte não aparece; no HANA, aparece quando a tabela crescer.
- **Correção conhecida:** um `.hdbindex` em `db/src/` sobre `(source_ID, suppressUntil)`, no molde de `idx-events-classifiedat-source.hdbindex`, e a leitura medida no DEV antes e depois com `EXPLAIN` sobre a consulta real.
- **Critério de aceite (conferível):** `ls db/src/ | grep -c suppression` → 1; plano de execução no HANA usando o índice para a consulta de `classifier.js:801`.
- **Prioridade 🟠 Média** — não há defeito funcional; há custo que cresce com o uso, em silêncio.
- **Origem:** [PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER](../work/done/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md), fecho do portfólio em 2026-09-25 — revisão de resíduo em [`anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/revisao-de-residuo-e1-e2-e4.md`](../work/anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/revisao-de-residuo-e1-e2-e4.md).

### [guarda] DT-CTX-POLITICA-RESIDUO-E2-01 — quatro pontos onde a política efetiva tem sede sem guarda, ou guarda sem sede

- **Tipo:** Resíduo da E2 medido no fecho do master; nenhum item é defeito hoje, todos são divergência sem rede.
- **(a) Segunda sede da precedência, declarada sem registro.** `apps/shared/rule-policy.js:81-110` do shell reimplementa `override > regra > default` para o vínculo vivo, e o cabeçalho (`:16-23`) chama isso de "dívida declarada". A causa é da E2: `EffectivePolicy` só é servida **dentro** da resposta de uma simulação (`srv/service.cds:715-724`), nunca por vínculo. O discriminador é uma bancada-espelho (`tools/test-rule-policy.js`), não uma guarda de paridade com `srv/lib/matrices.js:171-223`. O caminho conhecido é o que o próprio cabeçalho registra: servir a política por vínculo como campo calculado de `MatrixRules`.
- **(b) Digest e motor resolvem `notify` de fontes diferentes.** `srv/lib/notify/digest.js:147-162` resolve `effectiveNotify` da linha **viva** de `MatrixRules`; o classificador resolve do **snapshot congelado** (`srv/lib/matrices.js:136-140`). Mesma função, entradas diferentes: um vínculo desligado depois da publicação pode ter achado classificado e aviso suprimido, ou o inverso. Preexistente à E2, sem guarda.
- **(c) O bloco próprio do `installContentPack` não tem guarda estrutural.** `srv/service.js:1998-2023` monta o conteúdo do pack em paralelo ao `toCreate` do `pack-sync`; o comentário `:2017-2019` registra que a mesma divergência já acontecera com `definition`. O SELECT do sync é cobrado campo a campo por `test/lib/test-pack-sync.js:273-287`; o install só é alcançado por uma verificação **textual** (`:268`, que confere que `service.js` menciona `CONTENT_FIELDS`). Duas reincidências, uma guarda que não as veria.
- **(d) A guarda de escrita zero da simulação conta quatro de cinco tabelas.** `test/integration/test-simulacao-service.js:157-160` mede `SuppressionStates`, `CooldownStates`, `Findings` e `AggregateStates`; a Diretiva 11 do PROMPT da E2 prometia também `AggregateContributions`. O comportamento está certo por construção (`srv/service.js:155-197` não toca em `db`); a guarda promete menos do que a Diretiva.
- **Critério de aceite (conferível):** (a) `MatrixRules` serve a política efetiva por vínculo e `rule-policy.js` some do shell, ou uma guarda compara as duas sedes com os mesmos dados; (b) o digest lê do snapshot, com caso que publica, desliga o vínculo e cobra o mesmo veredito nos dois lados; (c) um caso cobra `CONTENT_FIELDS` no bloco do install como `:273-287` cobra no sync; (d) `estadoDoTenant` conta cinco tabelas.
- **Prioridade 🟠 Média** — pelo item (b), que é divergência de comportamento possível; os outros três são guarda.
- **Origem:** [PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER](../work/done/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md), fecho do portfólio em 2026-09-25 — revisão de resíduo em [`anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/revisao-de-residuo-e1-e2-e4.md`](../work/anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/revisao-de-residuo-e1-e2-e4.md).

### [guarda] DT-CTX-CONTRATO-SERVIDO-GUARDAS-01 — três lugares onde o contrato servido pode desgarrar do código sem ninguém ver

- **Tipo:** Resíduo da E1 medido no fecho do master: guardas que cobrem metade do contrato.
- **(a) A guarda de imports transitivos cobre só o avaliador.** `test/lib/test-rule-contrato.js:85-106` exige o conjunto exato de dois módulos ao carregar `rule-evaluator.js`. `srv/lib/rule-describe.js`, o outro módulo do contrato servido, carrega **sete** num processo limpo — todos em `srv/lib/`, com dois `require('@sap/cds')` tardios alcançáveis (`srv/lib/errors.js:336`, `srv/lib/messages.js:64`) — e nada trava isso.
- **(b) Duas capacidades servidas são literais sem sede.** `regexIgnoreCasePrefix: '(?i)'` (`srv/lib/rule-evaluator.js:833`) duplica o prefixo que o código testa em `:288`, `:307` e `:469`; `windowUnits: ['m','h']` (`:836`) duplica o que só `WINDOW_RE` sabe (`srv/lib/aggregate-matcher.js:61`, `:65`). As asserções que as cobrem comparam literal com literal (`test/lib/test-rule-contrato.js:210-211`), ao contrário das outras treze chaves, que perguntam ao compilador. Uma unidade de janela nova desgarraria em silêncio, e o shell monta o campo de valor a partir dessas capacidades.
- **(c) A doc de API copia a lista de operadores à mão.** `docs/api/01_Motor_de_Regras.md:341-342` traz os 15 operadores e `:289-291` a semântica; nenhuma guarda os confronta com `WHEN_OPS`.
- **Critério de aceite (conferível):** (a) caso gêmeo do `:85-106` para `rule-describe.js`, com a lista exata do que ele pode carregar; (b) as duas chaves derivadas das constantes reais (`WINDOW_RE` exportando as unidades; o prefixo numa constante única) e a asserção passando a perguntar ao compilador; (c) a lista da doc gerada ou conferida por `gen-openapi --check` ou guarda equivalente.
- **Prioridade 🟢 Baixa** — nenhum desgarro aconteceu; a dívida é a ausência de quem avisaria.
- **Origem:** [PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER](../work/done/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md), fecho do portfólio em 2026-09-25 — revisão de resíduo em [`anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/revisao-de-residuo-e1-e2-e4.md`](../work/anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/revisao-de-residuo-e1-e2-e4.md).

### [guarda] DT-CTX-ADAPTADORES-RESIDUO-E4-01 — a prova da extensibilidade enumera as origens e o golden se auto-aprova na margem

- **Tipo:** Resíduo da E4 medido no fecho do master: o acoplamento por nome saiu do código e entrou na bancada, e a régua da equivalência é editável pelo mesmo ato que a consome.
- **(a) A identidade das origens está enumerada na bancada.** `test/_harness/adapters-golden.js:57` congela `IDS = ['AUDITLOG','S4_EVENTS','CF_EVENTS']`; `test/lib/test-adapters.js:204` mantém a `REGUA` por identidade e `:237` congela `en.length === 40` e um sha do catálogo. Uma origem real nova derruba os três e obriga a editar o caso central — a P3 do master promete isso só para o código, e o TC-MRA-13 prova isso só para o código.
- **(b) O golden se auto-aprova na margem.** `--gravar` regrava o golden a partir dos mappers **vivos** (`test/_harness/adapters-golden.js:207-217`), e `compararComGolden` devolve `naoMedidos` para registro sem par em vez de falhar (`:124`, `:153`). A trava é o literal `REGUA`, editado à mão — e já foi consumida uma vez: o golden do CF foi regravado do mapper enriquecido na E5, e a régua passou de 8 para 13. A propriedade "gravado antes da realocação" vale hoje só para AUDITLOG e S4_EVENTS.
- **(c) V5 compara a descrição da chave, não o cálculo.** `srv/connectors/adapters/compose.js:71` confronta só `label`, `description`, `example`, `type`, `personalData` e `values`; o `pick` fica fora. `isSystemUser` é publicado com o mesmo texto por duas regras diferentes — `contaTecnica` no AUDITLOG e `contaTecnicaCf` no CF —: a composição garante que as origens *descrevem* a chave igual, não que a *calculam* igual.
- **Critério de aceite (conferível):** (a) `IDS` e `REGUA` derivados do índice gerado, com o caso de origem nova sintética provando que nenhum literal precisa mudar; (b) `naoMedidos` reprova, e `--gravar` exige um argumento explícito de origem com a régua conferida antes de regravar; (c) V5 ganha um teste de comportamento por chave compartilhada, com fixture comum às origens que a produzem.
- **Prioridade 🟠 Média** — pelo item (b): a prova de equivalência dos adaptadores é o que sustenta a P3, e hoje ela pode ser regravada pelo mesmo comando que deveria acusá-la.
- **Origem:** [PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER](../work/done/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md), fecho do portfólio em 2026-09-25 — revisão de resíduo em [`anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/revisao-de-residuo-e1-e2-e4.md`](../work/anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/revisao-de-residuo-e1-e2-e4.md).

## §38 — Narrativa de evidência com fundamentação documental (PROMPT_CTX_IA_NARRATIVA_GROUNDING)

### [novo] DT-IA-PLANNER-SEM-SAIDA-FORA-DO-ALCANCE-01 — pergunta fora do alcance cai no retrato padrão, sem nota

- **Tipo:** Lacuna de desenho do planner de análise.
- **O que acontece:** o planner não tem desfecho para pergunta que as três vistas não sabem responder. O prompt `plan-analysis.v2` **ordena** `{"view":"findings"}` como saída de último recurso e `validateSpec` classifica isso como `DEFAULT` **sem uma única nota**. O contexto entregue ao modelo é então o **retrato padrão** — `defaultDimensions` de criticidade e status, `topRules` incondicional e 10 exemplos —, idêntico para qualquer pergunta que caia no default.
- **Por que importa:** é a explicação estrutural do relato de que "a resposta sempre inclui o mesmo parágrafo". O contexto É o mesmo; cabe ao modelo perceber sozinho que a pergunta é outra. Em 4 amostras medidas ele percebeu ("não está disponível informação sobre consumo de tokens de IA"), mas a percepção não é garantida por mecanismo nenhum — e o `chat-scoped` tem regra para escopo **dimensional** fora de alcance e **nenhuma** para pergunta fora de alcance.
- **Caso MEDIDO no vivo (2026-09-29), com os números conferidos por OData:** conversa aberta com o recorte na fonte `IAS_Audit_Log_Service`. Primeira pergunta, sobre achados críticos → *"Não há achados críticos registrados para o sistema IAS neste período; o total é 0"*, **correto** (a fonte tem 105 achados na janela e nenhum `CRITICAL`). Segunda pergunta: *"e quais os últimos achados **no geral**?"* → *"Existem **105** achados registrados **no total** nos últimos 30 dias… Source gone silent: 95, Audit trail gone silent: 10"*. Os três números batem **exatamente** com a fonte do recorte (105 · 95 · 10, conferido por `$count` sobre `Findings` na junção com `Events`/`Sources`), e o tenant inteiro tem **886** achados na mesma janela. Ou seja: a resposta é verdadeira DENTRO do recorte, responde **outra** pergunta, e chama o total do recorte de "o total" sem qualificar. O escopo é imutável depois da criação (§3.1 do contrato), então ampliar era impossível — **declarar a impossibilidade era o que faltava**.
- **CONTRAPROVA, medida no mesmo dia, que ISOLA o defeito:** a mesma pergunta em conversa **SEM recorte** ("pode dar um resumo geral sobre todos achados no ambiente") foi respondida com exatidão. Conferidos um a um contra `Findings` por OData, na mesma janela de 30 dias: total **886**, criticidade **871 HIGH / 15 MEDIUM**, status **871 NOTIFICADO / 15 NOVO**, e as quatro regras **678 / 193 / 8 / 7**. Nove números, nove acertos. As duas correlações que a resposta afirma também conferem — os 15 médios são exatamente os 15 novos, e são todos chave de serviço do Cloud Foundry — e os 10 achados mais recentes são justamente esses, que é de onde a amostra do executor sai (`orderExamples: ['detectedAt desc', 'ID asc']`). Os nomes de regra vieram traduzidos ("Fonte em silêncio", "Registro de auditoria em silêncio"). **Conclusão:** o executor, os agregados, a amostra e a tradução estão corretos. O defeito é só o da declaração de alcance quando a pergunta excede o recorte da conversa — não se perca investigando o pipeline.
- **Por que isto é a pior forma do defeito:** não há número errado para uma guarda pegar. A frase é verdadeira, as âncoras conferem, os exemplos citados existem (ids e carimbos reais), e o leitor conclui que o ambiente tem 105 achados quando tem 886. É o mesmo padrão da narrativa que negava evidência: plausível, ancorado e respondendo a pergunta errada.
- **Comando exato:** `POST /ai/chat` com `message: 'Quantos tokens de IA foram consumidos neste mês?'` no escopo do tenant → hoje devolve `plannerOutcome` `PLANNED` ou `DEFAULT` com `view: findings` e `notes: []`.
- **Correção:** desfecho próprio do planner para "a pergunta não é respondível pelas vistas deste recorte", com **nota** no plano — no molde do `filter_ref_not_found`, que já existe e já viaja ao modelo pela lista que ele é obrigado a declarar antes de qualquer número —, mais a regra correspondente no prompt da conversa.
- **Critério de aceite (conferível):** a nota com código próprio aparece no `plan` do `ChatResult` **e** no `AiTraces.plan`; e um caso de bancada com pergunta fora de alcance exige a nota, reprovando quando ela falta.
- **Prioridade 🟠 Média** — não produz número errado (o retrato padrão é verdadeiro), mas responde outra coisa com a mesma cara de certeza.
- **Origem:** [PROMPT_CTX_IA_NARRATIVA_GROUNDING](../work/done/PROMPT_CTX_IA_NARRATIVA_GROUNDING.md); revisão adversarial da 2ª onda, lentes de repetição. Sede do planner é a IA-F1c, então mexer nele alcança as três superfícies e pede PLAN próprio.

## §39 — Rolagem da transcrição do ctx-copilot (reportado em 2026-09-29)

### [novo] DT-CTX-COPILOT-TRANSCRICAO-SEM-ROLAGEM-01 — mensagem longa ocupa o painel inteiro e nada rola

- **Tipo:** Defeito de layout na tela da conversa.
- **O que acontece (relato do operador, 2026-09-29):** quando UMA mensagem é extensa demais, o bloco dela ocupa o espaço total do copiloto e não é possível rolar para ver o resto do chat.
- **O que já foi conferido por leitura, e está CERTO:** a `Page` da conversa declara `enableScrolling="false"` (`view/Copilot.view.xml`), o `VBox` da coluna tem `height="100%"` com `fitContainer`, o `ScrollContainer` tem `vertical="true"` e `FlexItemData` com `growFactor="1" shrinkFactor="1" baseSize="0%"`, e o CSS põe `min-height: 0` em `.ctxChatShell` e `.ctxChatBodyScroll`. A transcrição é uma `List` **sem** `growing`, dentro do `ScrollContainer`. No papel, a cadeia está correta — por isso a causa é de runtime e **não foi chutada**.
- **Por que não se corrige às cegas:** esta cadeia de altura já tem histórico. A `DT-CTX-SHELL-ROLAGEM-VERTICAL-01` (fechada em 2026-09-10) precisou de `height: auto !important; min-height: 0 !important` em `.ctxShellPage > section` para vencer uma altura cuja **origem nunca foi medida** — a própria nota em `shared/css/base.css` diz isso e manda começar por `sec.style.cssText` se o sintoma voltar. Mudar CSS por hipótese aqui é o modo de falha "build verde, deploy verde, comportamento errado".
- **Bloqueador:** a régua do navegador não tem ferramental neste repositório — `DT-CTX-FERRAMENTAL-NAVEGADOR-01`, `tools/navegador/` não existe. Sem ele não há como medir nem confirmar a correção.
- **O que fecha o diagnóstico em uma passada:** o trecho de console em `scratchpad/diag-rolagem-copilot.js` (só leitura). Com a conversa aberta e uma mensagem longa na tela, ele sobe do bloco da mensagem até o `<body>` e imprime, por ancestral, `clientHeight`, `scrollHeight`, `overflowY`, `min-height`, `flex`, `display` e `position`. O culpado é o primeiro ancestral que **transborda** com `overflowY` diferente de `auto`/`scroll`; o suspeito secundário é o que se recusa a encolher com `min-height` diferente de zero.
- **Critério de aceite (conferível):** com uma resposta de 10 parágrafos na tela, o `ScrollContainer` da transcrição rola, o composer permanece visível no rodapé, e a página inteira NÃO ganha barra de rolagem.
- **Prioridade 🟠 Média** — não perde dado nem produz número errado, mas torna a resposta longa inutilizável, que é justamente a resposta que a narrativa e a análise produzem.
- **Origem:** relato do operador em 2026-09-29, durante a validação do copiloto da IA-F1c/IA-F2a.

## §40 — Organização do módulo de IA (PLAN_CTX_IA_ORGANIZACAO_DO_MODULO)

Lacunas que a documentação do módulo de IA guardava em prosa, fora dos registros, e que o [PLAN_CTX_IA_ORGANIZACAO_DO_MODULO](../work/done/PLAN_CTX_IA_ORGANIZACAO_DO_MODULO.md) trouxe para cá (2026-10-07).

### [decisão] DT-CTX-IA-PORTA-DE-AUDITORIA-01 — não existe porta de leitura de conversas alheias

- **ID:** DT-CTX-IA-PORTA-DE-AUDITORIA-01
- **Tipo:** Decisão não especificada (produto: haverá app de auditoria de conversas?)
- **Severidade:** 🟢 Baixa
- **Arquivo afetado:** `srv/ai-service.cds` (projeções `AiConversations`, `AiMessages`, `AiTraces`); `srv/ai-service.js` (`before READ` por dono)
- **Descrição:** Leitura no `/ai` é do dono para todo papel. Auditar conversas de outros usuários exige uma porta que hoje não existe. Desenho decidido para quando o app nascer: (1) projeção nova (`AiConversationsAudit` ou equivalente), `@readonly`; (2) `@(requires: ['Admin','TenantAdmin'])` próprio, porque o serviço exige só `AI.Read`; (3) sem `before READ` de dono — a ausência do filtro é a funcionalidade e por isso precisa de nome próprio; (4) irmãs para transcript e traces se a tela abrir o diálogo; (5) `createdBy` visível na tela; (6) nenhuma escrita nova — `renameConversation`/`deleteConversation` já aceitam o auditor.
- **Decisão tomada:** não criar a projeção antes do app — seria superfície sem consumidor (invariante 11). A `before READ` permanece sem exceção de papel.
- **Impacto / Risco:** pedido de titular de dados ou saída de colaborador é atendido hoje só pela manutenção (renomear/excluir), não por leitura.
- **Gatilho (se houver):** decisão de produto de criar o app de auditoria (abre PLAN próprio; a projeção nasce com a tela).
- **Data:** 2026-10-07

### [decisão] DT-CTX-IA-MASKING-GERENCIADO-01 — o módulo de masking do Orchestration não está ligado

- **ID:** DT-CTX-IA-MASKING-GERENCIADO-01
- **Tipo:** Decisão não especificada (ligar ou não a segunda camada de pseudonimização)
- **Severidade:** 🟢 Baixa
- **Arquivo afetado:** `srv/lib/ai/orchestration.js` (`module_configurations`); `srv/lib/ai/redactor.js`
- **Descrição:** `masking_module_config` não é enviado (`grep -c masking_module_config srv/lib/ai/orchestration.js` → 0). A pseudonimização que existe é a do produto (HMAC por tenant, catálogo como motor, varredura de texto livre). Decidir se a camada gerenciada entra exige medir custo, latência e o que ela alcança que o Redactor não alcança.
- **Decisão tomada:** manter só a camada do produto até a medição.
- **Impacto / Risco:** nenhum conhecido; a camada existente cobre as chaves do catálogo e as classes varridas (ficha técnica §4).
- **Gatilho (se houver):** decisão do operador após medição no droplet (receita no `RUNBOOK_IA_COPILOTO.md` §2.1).
- **Data:** 2026-10-07

### [novo] DT-CTX-IA-RG-SEM-ROTULO-DE-GROUNDING-01 — o resource group do tenant nasce sem o rótulo de grounding `[⏸️ represada]`

- **ID:** DT-CTX-IA-RG-SEM-ROTULO-DE-GROUNDING-01
- **Tipo:** Dívida técnica
- **Severidade:** 🟢 Baixa
- **Arquivo afetado:** `srv/lib/ai/resource-groups.js` (`ensureResourceGroup`); `mtx/sidecar/lib/ai-rg.js`
- **Descrição:** o RG `ctx-<tenant>` é criado sem `ext.ai.sap.com/document-grounding: true` (`grep -n "document-grounding" srv/lib/ai/resource-groups.js` → sem saída). Sem efeito hoje: a coleção do acervo vive no RG `default`. Passa a ser defeito quando um tenant usar AI Core próprio (BYO) ou quando houver coleção por tenant — e a onboarding de grounding leva horas (medido 2026-09-25/26), então o rótulo precisa nascer com o RG.
- **Decisão tomada:** não rotular hoje — rotular todo RG abre uma janela de horas de 500 em cada onboarding sem consumidor.
- **Impacto / Risco:** primeiro tenant BYO ou primeira coleção por tenant espera horas pelo rótulo aplicado a posteriori.
- **Gatilho (se houver):** **evento datado** — primeiro contrato de AI Core do assinante (BYO), ou decisão registrada de coleção de grounding por tenant.
- **Data:** 2026-10-07

## §41 — Adoção do golden path de IA (PLAN_CTX_IA_ADOCAO_GOLDEN_PATH)

Dívidas que a conformidade do código da camada de IA à norma `ai-capabilities.md` ([PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_CONFORMIDADE](../work/done/PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_CONFORMIDADE.md), 2026-10-08) e a avaliação das três capacidades com o modelo real ([PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_AVALIACAO](../work/done/PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_AVALIACAO.md), 2026-10-13 e 14) deixaram abertas.

### [decisão] DT-CTX-IA-ALERTA-ANTES-DO-TETO-01 — não há alerta antes do teto mensal de tokens

- **ID:** DT-CTX-IA-ALERTA-ANTES-DO-TETO-01
- **Tipo:** Decisão não especificada (produto e custo)
- **Severidade:** 🟠 Média
- **Arquivo afetado:** `srv/lib/ai/metering.js` (`checkBudget`); `srv/lib/tenant-settings-registry.js` (`AI_MONTHLY_TOKEN_CAP`); `srv/lib/notify/channels.js` (o canal de e-mail); `db/schema.cds` (a lista de destinatários do tenant, a criar)
- **Descrição:** a norma `ai-capabilities.md` §6.5.1 pede alerta antes do teto; o produto recusa no teto (`429 ai_budget_exhausted`) sem avisar antes, e o teto vem desligado por padrão (`AI_MONTHLY_TOKEN_CAP` = 0). O alerta sai por e-mail para os admin recipients do tenant: a lista de endereços que recebe os alertas gerais da ferramenta, dos quais o do teto é um. Essa lista não existe — o único e-mail que o produto manda é o digest de achados, para os destinatários de cada matriz (`MatrixNotificationTargets`), pelo canal central do provider (`SMTP_CENTRAL`, ADR-0006) —, e criá-la faz parte desta DT.
- **Decisão tomada:** o operador decidiu em 2026-10-08 o canal (e-mail) e o destinatário (os admin recipients do tenant). Falta decidir o limiar do alerta e se o teto deixa de vir desligado por padrão.
- **Impacto / Risco:** o tenant que liga o teto descobre o esgotamento pela recusa da IA.
- **Gatilho (se houver):** decisão do operador sobre o limiar e o padrão do teto.
- **Data:** 2026-10-08

### [IA] DT-CTX-IA-TRANSFERENCIA-INTERNACIONAL-01 — o instrumento de transferência internacional para a inferência fora do Brasil, a conferir antes do lançamento `[⏸️ represada]`

- **ID:** DT-CTX-IA-TRANSFERENCIA-INTERNACIONAL-01
- **Tipo:** Conformidade (LGPD, art. 33 — transferência internacional de dados pessoais)
- **Severidade:** 🟠 Média
- **Arquivo afetado:** a linha LGPD da seção 9 e a seção 3.3 de `docs/ai/FICHA_EXPLICAR_ACHADO.md`, `docs/ai/FICHA_CONVERSA_DE_RECORTE.md` e `docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md`, que apontam para esta DT; o PLAN de origem, §10.5 e P6
- **Descrição:** a evidência pseudonimizada que as três capacidades de IA mandam ao modelo — e, na conversa, a pergunta em texto livre — vai à inferência nos EUA (`us-east-1`); o identificador de quem pede fica no registro de geração e não vai ao modelo. É dado pessoal sob a LGPD, que só sai do Brasil com um mecanismo do art. 33; o mais comum são as cláusulas-padrão contratuais da ANPD (Resolução CD/ANPD nº 19/2024), obrigatórias desde 23/08/2025 para quem se apoia em cláusula contratual. No DEV, a subaccount inteira — banco, apps e AI Core — está em `us10`, nos EUA ([RUNBOOK_DEV_HANA_FREE](../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md)). Os dois contratos que a MAV assinou na parceria não trazem o instrumento: os termos de uso do SAP Partner Portal (SAP SE, lei alemã, versão de 20/05/2021) tratam só do portal, e as *General Terms and Conditions for Open Ecosystem – Build* do SAP PartnerEdge (`enGLOBAL.v.5-2025`, Business Objects Software Limited, lei irlandesa) não têm acordo de tratamento de dados, cláusula de transferência internacional nem cláusula-padrão. O GTC declara que não concede o uso de "any SAP Software or Cloud Service for testing, development, demonstration or production use", que fica "subject to the conclusion of a separate Development Agreement or applicable partner agreement" (2.2(a); também 3.1(c), e o glossário 1.9, em que o Development Agreement só cobre teste, demonstração e desenvolvimento); o único dado pessoal que os dois preveem é o contato de funcionários da MAV compartilhado com a SAP (GTC 4.3(c)); e o GTC termina sozinho quando a MAV assinar os contratos do PartnerEdge Build (5.2(d)). Se o instrumento existe, estaria no acordo que rege a conta do BTP e do AI Core — hoje, o Development Agreement ou os termos aceitos na criação da conta; na produção, o partner agreement ou o contrato comercial de nuvem. A afirmação do PLAN (P6, §10.5) de que a transferência estava "coberta pelo contrato de tratamento de dados da SAP" não foi conferida em documento. A leitura tem um limite: do GTC só aparecem nas imagens os rodapés das páginas 1, 2 e 4 de 10, e as últimas páginas podem não ter sido capturadas.
- **Decisão tomada:** o operador decidiu em 2026-10-14 que o ponto não impede o fecho da adoção do golden path: não há ambiente de produção, o produto não foi lançado, a rota de inferência pode mudar antes do lançamento — subir o sistema numa subaccount de outra região é trivial —, e a MAV vai assinar com a SAP os contratos do plano SAP PartnerEdge oficial. A conferência é feita sobre a rota e os contratos finais; até lá, as três fichas ficam em `Construção`, e a da conversa, aprovada no `S1`, vai a `Ativa` com o instrumento conferido (PLAN §10.5) e as transcrições lidas, e as da narrativa e da explicação a `Ativa` — a da explicação com o `S2`, aprovado em 2026-10-15, e a da narrativa com o snapshot que a aprovar (`DT-CTX-IA-NARRATIVA-REPROVADA-NO-S3-01`) —, cada uma com as transcrições do anexo do PLAN dela lidas. Ao revisitar, conferir: o documento que rege a conta atual e o acordo de tratamento de dados dele; se os contratos do PartnerEdge oficial autorizam o uso produtivo do BTP e do AI Core e trazem esse acordo, com as cláusulas-padrão da ANPD, alcançando a MAV como operadora e a SAP — e o provedor que executa o modelo — como suboperadoras; os contratos com os clientes, que precisam permitir a suboperação e a transferência; a região — trocar a subaccount só evita a transferência se a inferência também ficar no Brasil, e destino na Europa continua sendo transferência; e se algum dado pessoal real já vai ao modelo, inclusive dos testadores, nos eventos de auditoria do DEV — essa transferência acontece sob o acordo da conta atual e não espera o lançamento. Cautela: o que a MAV entrega à SAP sobre software ou nuvem — chamado de suporte com prompt, log ou evidência; feedback — vira material da SAP (GTC, glossário 1.15, 4.1 e 4.3(d)), e dado de cliente não vai por esse canal.
- **Impacto / Risco:** lançar sem o instrumento é transferir dado pessoal para fora do Brasil sem base no art. 33 da LGPD.
- **Gatilho (se houver):** **Evento datado**, anterior ao lançamento — a abertura do [gate final e handoff](../ROTEIRO_IMPLEMENTACAO.md#7-gate-final-e-handoff) do ROTEIRO (§7), a assinatura dos contratos do plano SAP PartnerEdge oficial ou a primeira assinatura de cliente, piloto inclusive, o que vier primeiro.
- **Data:** 2026-10-14

## §43 — Snapshot S3 da narrativa de evidência (PROMPT_CTX_IA_NARRATIVA_SNAPSHOT_S3)

Dívidas que a execução do snapshot `S3` da narrativa ([PROMPT_CTX_IA_NARRATIVA_SNAPSHOT_S3](../work/done/PROMPT_CTX_IA_NARRATIVA_SNAPSHOT_S3.md), 2026-10-15 e 16) deixou abertas: a narrativa reprovada na rodada com o modelo real, levada pelo operador a um PLAN novo; a medição das causas das seções no resumo, que o PLAN deixou de fazer, também por decisão dele; um ponto cego da triagem das validações dos PROMPTs; e o aborto de uma suíte da bateria na saída do processo, no Windows, que o operador mandou registrar em 2026-10-17.

### [IA] DT-CTX-IA-NARRATIVA-REPROVADA-NO-S3-01 — a narrativa reprova no `S3` por comportamento do modelo e por régua injusta da bancada

- **ID:** DT-CTX-IA-NARRATIVA-REPROVADA-NO-S3-01
- **Tipo:** Dívida técnica (comportamento do modelo diante do prompt `narrative-compose.v3`, e régua injusta em graders da bancada), com correção num PLAN novo
- **Severidade:** 🔴 Alta
- **Arquivo afetado:** `srv/ai/prompts/narrative-compose.v3.md`; `srv/lib/ai/figures.js` (`conferirNumeros` e `conferirRotulos`); `srv/lib/ai/narrative.js` (o pedido, a conferência e o filtro das citações); `test/evals/support/ctx-ia.js` (`naoNega`, `declaraAusencia`, `qualificacaoSemBase`, `tendenciaComBase` e o lote que a bancada acrescenta ao nome das regras); `scripts/gera-casos-narrativa.js` (os léxicos de contagem da A-05 e da A-06), que gera `test/evals/casos/narrativa-de-evidencia.jsonl`; `docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md`, que fica em `Construção`
- **Descrição:** na rodada com o modelo real do `S3` (`gpt-4o-mini@2024-07-18`, 2026-10-16, 57 chamadas), 16/25 casos (64%), limiar 90%, com os adversariais A-05 e A-06 reprovados. A forma do envelope, objetivo do snapshot, fechou: nenhum `UNREADABLE`, nenhum corte no teto de saída e nenhum resumo com o campo de seções. Quatro casos caíram por comportamento do modelo: (1) uma soma inventada — «Houve 4 ocorrências de alterações de configuração», com 3 (G-02); (2) números de artigo citados como id de trecho (`reg:lgpd-seguranca#48`, `#46`), que o perímetro descarta, deixando a narrativa sem citação (G-07); (3) os 3 achados de alta dados à Criação de coleção de papéis, que tem 2 (P-07); (4) "eventos críticos" ligados a "falhas de autenticação" — nome-base da Falha, que só tem achados de média, e tema da Rajada, que tem 2 críticos (P-03). Cinco caíram com a frase certa, por régua injusta de graders do `S1` e do `S2`: `naoNega` lê «o período anterior, que não registrou nenhum achado» (G-05) e «à janela anterior, que não registrou nenhuma descoberta» (A-06) como negação da evidência; `declaraAusencia` não lê "findings" e toma "relacionados ao sistema" por restrição (A-05); e o "(lote n)" do nome da regra, depois de um nome parafraseado ou flexionado, vira número sem base em `conferirNumeros` (G-06, P-02). No P-07, que caiu pelo comportamento (3), a régua do próprio `S3` também acusou frase certa: em «5 estão na categoria crítica», "categoria" não liga nível em `conferirRotulos` (`LIGADOR_ANTES`, `srv/lib/ai/figures.js:203`). Com a régua corrigida, no máximo 21/25 (84%) — 22/25 (88%) com o P-03 lido como referência por tema —: a suíte para na primeira amostra reprovada, e oito amostras desses cinco casos não rodaram. Uma leitura de máquina das 68 amostras da rodada e da sonda de cinco (as amostras em `rodada-s3.jsonl` e a síntese em `leitura-de-maquina-s3.md`, no anexo do PLAN do `S4`) achou defeito em 45 de 62 amostras com texto — os 15 `FULL` todos —, e a régua da bancada, se toda régua de comportamento valesse em todo caso, pegaria 7 de 47 resumos e 11 de 15 `FULL`. Onde mais erra: nas seções do `FULL` que agrupam regras ou níveis, 5 de 8 com número erram, contra 0 de 13 nas de um nível e 0 de 28 nas de uma regra; o id de trecho inválido, em 6 de 59 amostras com acervo, é o número do artigo no rótulo de um trecho devolvido em 10 dos 10 casos do `S1` ao `S3`, à mesma taxa nos três snapshots; o número de artigo aparece na prosa em 8 de 15 `FULL`; a qualificação sem base, em 14 de 62; e o idioma trocado no texto em português, em 13 de 62: "findings" em 8 (7 resumos e os títulos de um `FULL`), "o rule"/"do rule", uma seção em inglês, "personales" e "insufficientes". **Medido depois, na sonda de pré-aprovação do `S4`** (2026-10-16 e 17; 120 chamadas, 1.184.359 tokens; leitura às cegas, com verificação adversarial e a regra de decisão declarada antes de cada fase — a [síntese](../work/anexos/PLAN_CTX_IA_NARRATIVA_SNAPSHOT_S4/sonda-pre-aprovacao-s4.md), com as amostras e a leitura no mesmo anexo): a regra positiva da citação, com o exemplo entre colchetes, reduziu o número do artigo no lugar do id do trecho, sem zerá-lo — no resumo com acervo, id inválido em 1 de 38 amostras na última fase (1 em 58 citações propostas), contra 3 de 44 (4 em 49) na rodada do `S3`, o mesmo mecanismo; no texto completo, 0 de 15 —, e nenhum número de artigo na prosa na última fase; o texto completo não passou em nenhuma de sete formas — na melhor, a que não diz o que a norma exige, o dever sem base caiu de 8 em 10 para 1 em 15, e a citação que não sustenta a frase ao lado ficou em 8 de 15, com defeito pleno de número, citação ou qualificação em 8 de 15 —; no resumo, com essa forma, a régua de máquina aprovou 39 de 40 e a leitura achou defeito pleno em 5 de 40, contra o teto declarado de 2 (o total com palavra de nível, «126 descobertas críticas» com 30 críticas; o número de uma regra dado a um grupo; um exemplo promovido a evento do período; «18 violações»; a frase normativa com citação que não a sustenta), com a paráfrase da norma em 10 de 40 apesar da proibição e o idioma trocado em 4 de 40 ("findings" em 3). As réguas, corrigidas e medidas sem chamada ao modelo sobre as transcrições reais, estão na síntese com o diff: as três dos graders do `S1` e do `S2` e o «categoria» do `S3`, mais a isenção da janela anterior na frase (as 17 acusações injustas que restavam no `naoNega` somem), o léxico de evidência («constatações», «registros», «detecções», «apurações»), o plural de «violação» e, na conferência do produto, o nível colado ao total (1 acusação em 661 blocos, a certa).
- **Decisão tomada:** o operador decidiu em 2026-10-16 — "concordo com a criação de novo PLAN com SNAPSHOT" — corrigir os quatro comportamentos e as réguas injustas — as três dos graders do `S1` e do `S2`, que reprovaram cinco casos, e o "categoria" da régua do `S3` — num snapshot `S4`, com PLAN próprio, sobre o código do `S3`, e fechar o par do `S3` arquivado e no ar ("Arquivar e deployar (Recomendado)"). Para o PLAN do `S4`, também: a sonda de pré-aprovação escalonada ("Escalonada, ~1,3 mi tokens (Recomendado)"), as duas formas do `FULL` medidas nela ("Testar as duas na sonda (Recomendado)") e a ablação das causas das seções rodada nele (a dívida da ablação, abaixo). A ficha fica em `Construção`, sem `Última avaliação`, e a capacidade segue no ar com o `S3`. Esta DT substitui a dívida da narrativa no `S2`, reclassificada nela (RESOLVIDA §78). Na sonda, o operador decidiu as duas fases do texto completo sem paráfrase da norma ("Fase 2: FULL sem paráfrase (Recomendado)", "Fase 2b: V5 + 4 regras (Recomendado)") e, com o texto completo reprovado em toda forma, um `S4` só com o resumo ("S4 sem FULL (Recomendado)"); com o resumo reprovado na Fase 3, em 2026-10-17, parou o PLAN do `S4` antes de ele nascer — "Parar e levar a dívida": sem PLAN do `S4` agora, o `S3` segue no ar, e esta DT recebe as medidas das Fases 0 a 3 e as réguas medidas, para um PLAN futuro.
- **Impacto / Risco:** no ar com o `S3`, `figuresVerified: false` sinaliza só parte das ligações erradas, e o texto sai intacto. Na rodada, das 7 amostras com número em algarismo ou palavra de nível errados, o produto acusou 3 (G-02-a3, P-07-a1, P-03-a1); as outras saíram com `figuresVerified: true` — G-09-a1, A-08-a1, A-08-a2 e o número derivado do G-02-a1 —, e o número por extenso não é lido (0 de 3 acusados). No DEV, num recorte de um balde só, o total do balde preso a uma regra passou com `verified: true` (elo 6), porque o `total.current` é admitido em todo trecho. O texto completo trouxe defeito em toda amostra lida, e cerca de uma narrativa com acervo em cada doze sai sem citação, porque o modelo cita o número do artigo no lugar do id do trecho.
- **Gatilho (se houver):** um PLAN novo da narrativa, por decisão do operador — o do snapshot `S4`, que parte do [anexo dele](../work/anexos/PLAN_CTX_IA_NARRATIVA_SNAPSHOT_S4/README.txt), onde estão as medidas e as réguas medidas.
- **Data:** 2026-10-16; a sonda de pré-aprovação do `S4` em 2026-10-16 e 17, e a decisão de parar o PLAN em 2026-10-17

### [IA] DT-CTX-IA-NARRATIVA-ABLACAO-DAS-SECOES-01 — a causa das seções no resumo do `v2`, por ablação, não foi medida

- **ID:** DT-CTX-IA-NARRATIVA-ABLACAO-DAS-SECOES-01
- **Tipo:** Medição adiada (não é defeito do produto no ar)
- **Severidade:** 🟢 Baixa
- **Arquivo afetado:** `srv/ai/prompts/narrative-compose.v2.md` (o envelope livre do experimento); `test/evals/support/ctx-ia.js` (o alvo `narrar`, com o transporte interceptado como na sonda de pré-aprovação do `S3`); a análise em `docs/work/anexos/PLAN_CTX_IA_SNAPSHOT_S2/narrativa-divida-s2.md` §3.3
- **Descrição:** no `S2`, o resumo com acervo escrevia seções que o prompt mandava deixar vazias em 7 de 17 amostras, contra 6 de 56 no `S1`. O anexo do `S2` levanta quatro hipóteses para o aumento: **H1** o lembrete "FIGURES… Keep `summary` within 1000 characters" no fim do bloco do usuário; **H2** o aviso "sections returned here are discarded"; **H3** as obrigações novas do `v2` e o contexto maior apertando o resumo; **H4** o acervo regulatório puxando um tema por norma. O experimento, como o anexo o desenhou: o pedido do G-01 com o envelope livre do `v2` (`json_object`), com e sem cada elemento, ≥ 15 amostras por variante, contando as respostas com `sections` não vazio; custo estimado ~60 chamadas, ~500 mil tokens.
- **Decisão tomada:** o operador, em 2026-10-15 — "desde que essas checagens fiquem registradas como divida, tudo bem não rodar" —: com o esquema no `response_format` o campo não existe no resumo (0 em 48 na pré-aprovação do `S3`; 0 em 47 resumos na rodada e na sonda de cinco), e saber qual causa pesava mais deixou de mudar o produto. Em 2026-10-16, ao decidir o PLAN do `S4`, o operador mandou rodá-la nele: "Rodar no S4, ~0,5 mi tokens". Em 2026-10-17 o operador parou o PLAN do `S4` antes de ele nascer ("Parar e levar a dívida"), e a ablação não rodou; o desenho dela está na [síntese da sonda](../work/anexos/PLAN_CTX_IA_NARRATIVA_SNAPSHOT_S4/sonda-pre-aprovacao-s4.md), seção 12.
- **Impacto / Risco:** nenhum no produto hoje; o conhecimento fica em dívida até o PLAN novo da narrativa.
- **Gatilho (se houver):** o PLAN novo da narrativa, se o operador decidir rodá-la nele, como decidiu para o PLAN do `S4` em 2026-10-16 ("Rodar no S4, ~0,5 mi tokens"); antes dele, `anchors.dropped.sections > 0` numa linha `v3` em produção (o provedor ignorando o esquema).
- **Data:** 2026-10-16; parada com o PLAN do `S4` em 2026-10-17

### [novo] DT-CTX-GUARDA-PROMPT-PRIMEIRO-GREP-01 — a triagem lê só o primeiro `grep -c` de cada linha

- **Tipo:** Ponto cego da guarda `scripts/check-prompt-validacoes.js`.
- **O que acontece:** `validacoesDe` (`:73`, a captura em `:79`) usa `linha.match` sem `g`: de cada linha de checklist só o primeiro `` `grep -c …` → N `` é re-executado. No PROMPT do `S3`, medido em 2026-10-16: das 140 expectativas `grep -c`, 107 com número exato, a regra re-executa 26; as outras 81 passam sem conferência, nem pelo `--prompt` depois da execução, e a triagem do `S3` se completou por script da sessão, que re-executa as 107. A mesma regex não captura comando com crase escapada dentro da crase: neste PROMPT, as três expectativas exatas das linhas 362 e 611, conferidas à mão; e as 140 contam duas menções em prosa (linhas 696 e 704).
- **Por que não foi corrigido aqui:** é guarda de processo de todos os PROMPTs, fora do escopo do PLAN do `S3`.
- **Critério de aceite (conferível):** self-test com uma linha de dois `grep -c` em que só o segundo diverge, e com um comando de crase escapada, acusados; a varredura do corpus continua OK.
- **Prioridade 🟠 Média** — é a porta 1 do DoD com um ponto cego conhecido.
- **Origem:** [PROMPT_CTX_IA_NARRATIVA_SNAPSHOT_S3](../work/done/PROMPT_CTX_IA_NARRATIVA_SNAPSHOT_S3.md), F37 e ETAPA 10.4.

### [testes] DT-CTX-TESTE-ABORTO-NA-SAIDA-WINDOWS-01 — `test-ai-conformidade.js` aborta no Windows depois de imprimir o resultado

- **ID:** DT-CTX-TESTE-ABORTO-NA-SAIDA-WINDOWS-01
- **Tipo:** Dívida técnica (falso vermelho da bateria no Windows)
- **Severidade:** 🟢 Baixa
- **Arquivo afetado:** `test/integration/test-ai-conformidade.js` (`:1054`–`:1061`, o fim da suíte); o mesmo fim — `process.exit` sem `cds.shutdown()` — nas 24 suítes `cds.test` de `test/integration/`
- **Descrição:** no `npm test` do Windows, a suíte imprime `OK — 17 caso(s), nenhum falhou.` e o processo aborta na saída com `Assertion failed: !(handle->flags & UV_HANDLE_CLOSING), file src\win\async.c` e código `3221226505` (`0xC0000409`); o runner conta a saída diferente de zero como falha (`95 suíte(s): 90 pass, 1 fail, 4 skip`). Visto 3 vezes em 7 voltas no dia do `S3` (F24, F46 e F48 do [PROMPT do `S3`](../work/done/PROMPT_CTX_IA_NARRATIVA_SNAPSHOT_S3.md)) e, no `S2`, uma vez com `3221226505` depois de um `FAIL` esperado de mutação e uma vez com exit 127 numa rodada em paralelo (F29 do [PROMPT do `S2`](../work/done/PROMPT_CTX_IA_SNAPSHOT_S2.md)): sempre esta suíte e sempre depois do resultado impresso; sozinha, exit 0, e a repetição do `npm test` passou todas as vezes (`95 suíte(s): 91 pass, 0 fail, 4 skip`). Causa provável, não testada nesta suíte: ela termina com `process.exit(...)` logo depois de imprimir o resultado (`:1060`), sem `await cds.shutdown()` — o padrão que o [pitfalls.md](../standards/pitfalls.md) §6.5 mediu em 2026-09-14 no smoke de Findings, que com o encerramento gracioso saiu com exit 0. As outras 23 suítes `cds.test` terminam do mesmo jeito e não abortaram nas voltas registradas.
- **Decisão tomada:** o operador decidiu em 2026-10-17 abrir esta DT com severidade baixa ("abra a DT com severidade baixa"). Até a correção, o aborto se resolve repetindo a volta, e a repetição se registra.
- **Impacto / Risco:** nenhum no produto. A falha real não fica escondida: o `FAIL` sai com código diferente de zero, com ou sem o aborto. O custo é o falso vermelho — repetir o `npm test` e conferir, a cada aborto, que o «1 fail» é este.
- **Gatilho (se houver):** nenhum: acionável. Critério de aceite (conferível): o fim da suíte com `process.exitCode` e `await cds.shutdown()` antes de sair, o procedimento do pitfalls §6.5 — ou um encerramento comum em `test/_harness/`, para as 24 suítes —; 10 voltas seguidas do `npm test` no Windows sem o aborto; e a suíte com um caso forçado a reprovar saindo com exit 1.
- **Data:** 2026-10-17
