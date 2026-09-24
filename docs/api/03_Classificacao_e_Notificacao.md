# Classificação e Notificação (F5)

Contrato do que acontece **depois** do evento ingerido: classificação contra regras publicadas, cooldown, digest por e-mail com prova real de entrega — e o ciclo de vida do conteúdo gerenciado pela MAV (ADR-0022).

## Status

| Campo | Valor |
|---|---|
| Serviço | `MainService` (`/main`, OData V4) |
| Entidades novas | `Findings`, `Notifications` (leitura), `MatrixNotificationTargets`, `NotificationSettings`, `NotificationTemplates` (escrita do cliente) |
| Executor | `DIGEST` (worker da fila única) · políticas `pack-sync` e `digest-schedule` |
| Fontes JS | [`srv/lib/classifier.js`](../../srv/lib/classifier.js) · [`srv/lib/notify/`](../../srv/lib/notify/) · [`srv/lib/pack-sync.js`](../../srv/lib/pack-sync.js) |
| Requests | [`requests/notificacao.http`](requests/notificacao.http) |
| Decisões | [ADR-0006](../architecture/adr/ADR-0006-canal-de-notificacao.md) (canal) · [ADR-0022](../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) (packs) · [ADR-0016](../architecture/adr/ADR-0016-job-orchestration-unica.md) (fila) |

## 1. Classificação

Estágio no fecho de cada varredura, **antes** do watermark: eventos com `classifiedAt IS NULL` são avaliados contra as **matrizes publicadas e ativas** (ADR-0024) — o conteúdo vem do snapshot da versão publicada da matriz, nunca da regra ao vivo.

| Regra | Comportamento |
|---|---|
| Snapshot | Avalia o `snapshotRules` da `publishedVersion` da matriz; o achado guarda `rule` + `matrix` + `versionNo` e continua explicável mesmo se a regra mudar depois. Editar/publicar a REGRA não muda a avaliação até a MATRIZ ser republicada |
| Escopo | Matriz com vínculo `MatrixSources` só avalia as fontes vinculadas e ativas; sem nenhum vínculo, vale para todas |
| Idempotência | UNIQUE `(event, rule, matrix)` — reprocessar é seguro; evento inserido e não classificado é pego na execução seguinte (crash-safety). A mesma regra em duas matrizes gera dois achados, um por matriz |
| Regra inválida | Rascunho (sem publicação), desabilitada ou com snapshot ilegível **não avalia** — nunca "detecta pelo rascunho" |
| Matriz dormente ou inativa | Matriz sem `publishedVersion` (nunca publicada) ou com `active = false` **não avalia nada** — nem em draft, nem com as regras habilitadas |
| Interruptores ao vivo | `RuleMatrices.active`, `MatrixRules.enabled`, `Rules.enabled` e `MatrixSources.active` valem na varredura seguinte, **sem republicar** — só o conteúdo é congelado |
| `firstMatchWins` | Ligado na matriz, ela para no primeiro vínculo (por `sortOrder`) que casar; as demais matrizes seguem normalmente |

Elegibilidade, na íntegra: **matriz** `active ∧ publishedVersion ≠ null ∧ (sem MatrixSources ∨ vínculo ativo com a fonte)` **e** entrada do snapshot com `MatrixRules.enabled ∧ Rules.enabled`. A criticidade e o cooldown efetivos saem do override do vínculo, quando houver.

## 2. Supressão (cooldown por regra e por atributos)

A supressão automática do produto tem **duas chaves**, e a política efetiva da regra decide qual delas vale. A janela em si é a mesma nos dois casos: `cooldownMinutesOverride ?? cooldownMinutes`, armada no **primeiro** match notificável; enquanto vale, os matches seguintes viram `Findings.status = SUPPRESSED` — visíveis na base, sem gerar notificação.

**Chave por regra** (padrão, `CooldownStates`): `(rule, source, matrix)` — **a matriz faz parte da chave**. Cooldown vencido volta a notificar; a janela de uma fonte não afeta outra, **e a de uma matriz não afeta outra**.

**Por que a matriz entra na chave:** cada matriz tem seu público. A mesma regra vinculada à matriz de *Gestão de acessos* e à de *Compras* avisa dois times diferentes — se a primeira a classificar armasse a janela das duas, o segundo time nunca seria avisado de um evento que lhe diz respeito, e o relatório dele mostraria um achado suprimido que ninguém suprimiu. Repetir o aviso, aqui, é o comportamento correto.

**Chave por atributos** (`SuppressionStates`): quando a regra declara `suppressionKeyFields` — por exemplo `["actorId"]` — a chave passa a ser `(rule, source, matrix, combinação de valores)`. Dois atores diferentes disparando a mesma regra na mesma hora geram **dois** avisos; cada um é silenciado apenas na própria repetição. É a diferença entre "já avisamos desta regra" e "já avisamos deste ator".

O que a tabela guarda é um **hash SHA-256 dos valores canonizados** (a mesma canonização do `groupBy` da agregação), nunca os valores: o catálogo declara quais atributos são dado pessoal, e estado de supressão não é lugar para eles. Campo ausente conta como vazio e é distinto de qualquer valor presente.

**Vigência e limpeza.** A linha de `SuppressionStates` vale enquanto `suppressUntil` for futuro. Vencida, é indistinguível de ausente para quem lê (o classificador só carrega as vigentes), e sai na varredura diária de retenção, com corte "agora" — sem parâmetro, porque não há decisão de negócio em manter estado vencido. `CooldownStates` continua isenta de varredura, e a assimetria tem motivo: ela tem uma linha por regra/fonte/matriz, reutilizada pelo rearme, enquanto a irmã cresce com o número de combinações distintas.

**Mudança de política.** Trocar `suppressionKeyFields` (republicando regra e matriz) muda o **hash**: a linha antiga deixa de ser consultada, vence e sai pela varredura; o primeiro achado sob a política nova avisa. Não há migração de estado, e não é preciso haver — a janela antiga descrevia uma chave que não existe mais.

O override do vínculo (`MatrixRules.suppressionKeyFieldsOverride`) ajusta a chave por matriz: ausente herda a da regra, `[]` explícito volta à chave por regra **naquele vínculo**, e uma lista substitui. Detalhes de contrato em [01_Motor_de_Regras.md](01_Motor_de_Regras.md).

## 3. Estados

**`Findings`:** `NEW` → `NOTIFIED` (entrou num digest) · `SUPPRESSED` (cooldown ativo no momento da detecção — estado terminal).

**`Notifications`** (registro de entrega, não fila — a fila é o job `DIGEST`):

| Estado | Significado | `deliveryId` |
|---|---|---|
| `PENDING` | Notificação criada, envio ainda não concluído | — |
| `SENT` | **Entrega comprovada**: identificador real do canal + nada rejeitado + resposta 2xx | messageId do SMTP |
| `ACCEPTED_NO_ID` | Canal aceitou **sem** devolver identificador — não é sucesso comprovado (lição L1) | `null`, com `reason` |
| `FAILED` | Canal recusou (4xx/5xx) ou rejeitou destinatários; o job re-tenta | `null`, com `reason` |

> **Por que três estados e não dois:** medido contra o SMTP real (2026-08-08), `sendMail` **resolve normalmente quando o servidor recusa a mensagem** — 3 de 4 envios de teste voltaram com `550`/`554` sem lançar exceção. Um veredito baseado em "não deu erro" produziria entrega fantasma. `deliveryId` recebe **exclusivamente** identificador vindo do canal; identificador interno ali seria mentira de auditoria.

## 3.1 Leitura analítica de achados

`MainService.Findings` expõe seis propriedades calculadas pela projeção em tempo de leitura. Elas podem ser selecionadas diretamente com `$select` e usadas como dimensões em `$apply=groupby(...)`, sem `$expand` e sem novas colunas na tabela persistente Findings.

| Propriedade | Tipo OData | Origem / valores |
|---|---|---|
| `matrixName` | Edm.String, máximo 200 | `matrix.name`; NULL para achado histórico sem matriz |
| `ruleName` | Edm.String, máximo 100 | `rule.name` |
| `sourceName` | Edm.String, máximo 200 | `event.source.destinationName`; NULL em fonte PUSH sem destination |
| `actorId` | Edm.String, máximo 255 | `event.actorId`; admite NULL quando o evento não identifica ator |
| `statusText` | Edm.String, máximo 12 | NEW → New; NOTIFIED → Notified; SUPPRESSED → Suppressed |
| `criticalityText` | Edm.String, máximo 10 | CRITICAL → Critical; HIGH → High; MEDIUM → Medium; LOW → Low |

Os nomes são lidos dos registros atuais de matriz, regra e fonte; não constituem snapshots do momento da detecção. `sourceName` identifica a destination, não o nome de Systems. Os rótulos de status e criticidade são CASEs fixos em inglês, inclusive quando o cliente solicita pt-BR. Os CASEs retornam NULL para um código que não esteja nos valores listados; o cliente deve preservar esse grupo ao somar contagens.

A leitura mantém a chave ID, os códigos `status`/`criticality`, as associações e o acesso somente leitura para Viewer. A tabela pode continuar usando `$expand`; execute essa consulta separadamente da agregação. Agrupar por nomes reúne os achados que compartilham o mesmo texto, inclusive nomes de regras iguais e valores NULL.

Exemplos completos estão nos itens 13–17 da [coleção de requests](requests/notificacao.http). No backend direto, use `/main/`; no approuter do shell, `/odata/v4/main/` é reescrito para `/main/`. Compare a soma das contagens com o `$count` do mesmo tenant e filtro, percorrendo `@odata.nextLink` quando existir. Dimensões derivadas de dia/mês/ano e a configuração visual do shell pertencem a entregas posteriores.

## 4. Digest

Job `DIGEST` enfileirado pela política `digest-schedule`, **um por matriz** (ADR-0026). Condições, nesta ordem: (1) `NotificationSettings.digestEnabled` — kill-switch do cliente, global; (2) existir regra notificável no tenant (atalho barato); e então, **por matriz**: (3) nenhum job `DIGEST` vivo **daquela matriz** — a entrega lenta de uma não represa as outras; (4) existir `Findings NEW` entregável **dela**; (5) a última entrega **dela** ser mais antiga que a cadência efetiva (`RuleMatrices.digestEveryMinutes ?? DIGEST_EVERY_MINUTES`, piso 15).

**Cadência por matriz na prática:** a matriz *RH — acessos críticos* com `digestEveryMinutes: 60` avisa o time de RH a cada hora, enquanto as demais seguem no resumo diário (`1440`) — sem interferência. Para "esta regra de hora em hora", ponha a regra numa matriz própria com a cadência desejada (a mesma regra pode continuar na matriz geral: cooldown e cadência são por matriz).

O executor reivindica os achados com guard de estado (`status='NEW'`), respeita o teto `DIGEST_MAX_FINDINGS` (o excedente flui no ciclo seguinte, declarado como "e mais N" no corpo), **agrupa por matriz** e envia **um e-mail por matriz**, para a lista de destinatários daquela matriz (ADR-0024). O assunto cita o nome da matriz. **Matriz sem destinatário habilitado**: os achados dela voltam a `NEW` (com aviso no log) e os das demais matrizes seguem — nada fica `NOTIFIED` sem entrega, e nada se perde enquanto a lista não é configurada. Em falha, o retry reusa a **mesma** notificação (o ID viaja no payload do job): uma falha de SMTP não vira dois e-mails. Achados anteriores ao modelo de matrizes (sem matriz) não entram nos digests novos.

**O digest nunca anexa artefato** (ADR-0006 §4) — lista os achados no corpo; o link autenticado para a evidência chega com a UI (F7).

## 5. Destinatários e kill-switch

| Entidade | Uso |
|---|---|
| `MatrixNotificationTargets` | Destinatários **tipados** (L9) **de cada matriz** (ADR-0024): `address` validado no service (L10) e `enabled`, únicos por `(matrix, address)`. É aqui que se decide quem recebe o quê — a matriz de acessos avisa o time de segurança, a de compras avisa o time de compras. Matriz sem destinatário habilitado não envia (e os achados dela esperam) |
| `RuleMatrices.notificationChannel` | Canal de saída daquela matriz. Hoje só `SMTP_CENTRAL` (ADR-0006); SMTP do tenant e ANS entram na F5b, no mesmo ponto |
| `NotificationTemplates` | Template do e-mail (ADR-0025): linha `MANAGED` (oficial da MAV, em inglês, sincronizada automaticamente e somente-leitura) e linha `CUSTOM` (sua, via `uploadNotificationTemplate`). `NotificationSettings.templateMode` escolhe qual vale; `CUSTOM` ausente ou inválido cai para `MANAGED` |
| `NotificationSettings` | Singleton `DEFAULT` com `digestEnabled` (default **true** — linha ausente significa habilitado, sem seed). Desligar registra `disabledBy`/`disabledAt` |

Desligar o envio **não** desliga a detecção: `Findings` continuam sendo gravados e ficam disponíveis por SQL/OData (e na UI, a partir da F7). Para parar de **detectar** um conjunto, o caminho é outro — desative a matriz (`setMatrixActive`), o que é permitido inclusive na baseline.

## 6. Ciclo de vida do conteúdo gerenciado (ADR-0022)

| Dimensão | Dono | Regra |
|---|---|---|
| **Conteúdo** — `field`, `operator`, `value`, `criticality` | MAV | Imutável no tenant para regras `origin: PACK` → `rule_pack_content_immutable` (403). Atualizado automaticamente pela política `pack-sync` |
| **Estado operacional** — `enabled`, `notify`, `cooldownMinutes` | Cliente | Livre (exceto `enabled` em regra `baselineProtected`); o sync **preserva** |
| **Customização** | Cliente | `copyMatrix(matrix)` / `copyRule(rule)` → cópias `origin: USER`, sem proteção, desvinculadas do sync (não recebem updates); proveniência na nota da v1 |
| **Composição** — quais regras a matriz contém | MAV (nas matrizes `origin: MAV`) | Add/remove de vínculo e DELETE da matriz gerenciada → `matrix_managed_composition` (403). Para mudar o conjunto, copie a matriz |
| **Notificação por vínculo** — `notifyOverride` | Cliente | Vale na **entrega**, não só no cooldown: com `notifyOverride = false`, os achados daquela regra **naquela matriz** não entram no digest (e o inverso liga a entrega de uma regra com `notify = false`) |
| **Ativação** — `RuleMatrices.active` | Cliente | `setMatrixActive(matrix, active)` liga/desliga com trilha (§6.1), **inclusive na baseline**; o sync **preserva** o valor |

Cada atualização do sync **publica uma `RuleVersion` nova** (`publishedBy = 'pack-sync'`) — o histórico local do tenant é o registro de auditoria, e a reversão em 1 passo vale também para um upgrade ruim. Regra que sai do catálogo é **desativada com nota**, nunca apagada (achados históricos a referenciam). `ContentPacks` guarda a trilha do conteúdo (`version`, `lastSyncAt`, `lastSyncOutcome`) e aponta a matriz gerenciada; a trilha de ativação vive na matriz (`activeChangedBy`, `activeChangedAt`).

**Idioma do texto gerenciado ([ADR-0032](../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md)).** `name` e `description` das regras `origin: PACK`, da matriz `origin: MAV` e do catálogo (`listContentPacks`) são servidos **no locale do request**: o catálogo built-in carrega `{pt, en}` e o service troca na LEITURA. O banco continua **monolingue, e o canônico é o inglês** — é ele que sustenta unicidade, casamento do sync e log —, então `SELECT name FROM MAV_CONTEXT_RULES` mostra inglês mesmo quando a tela está em português, e isso é o comportamento correto, não defeito. A troca só acontece quando o texto gravado é **exatamente** um dos textos do catálogo, em **qualquer** idioma registrado: assim o tenant instalado antes do ADR-0032 (texto em pt) continua sendo traduzido sem script de migração, enquanto a regra que o cliente renomeou — e qualquer cópia `origin: USER` — serve sempre o texto gravado. Idioma novo = editar o JSON do pack; nenhum dado de tenant migra.

**De onde vem o conteúdo gerenciado.** Cada regra viva de pack aponta, em `catalog`, para uma entrada do manifesto importado do catálogo de referência — e a entrada carrega o status dessa regra perante a referência (é o que ela publica, ou difere e como), o motivo por extenso, e os casos executáveis que a provam. Regra que não vem do catálogo declara `catalog: null` com `source` dizendo de onde veio; nenhuma fica sem proveniência. A paridade entre o que o manifesto afirma e o que o pack faz é conferida pelo lint a cada passada, e o mecanismo inteiro está em [catalogo-de-regras-compartilhado.md](../architecture/catalogo-de-regras-compartilhado.md). Nada disso muda o contrato servido: `installContentPack` e `listContentPacks` continuam iguais, e `catalog` não viaja na dimensão de conteúdo do sync.

**Casamento por `ruleKey`, não por `name`.** Cada regra do catálogo carrega um slug estável (`ruleKey`) que o sync usa para reencontrar a instalada; o `name` é rótulo e pode ser renomeado pela MAV sem que o tenant perca o estado operacional que escolheu (`enabled`, `notify`, `cooldownMinutes`). Instalação anterior sem `ruleKey` casa por nome **uma única vez** e ganha a chave na mesma passada — a partir daí, só a chave vale. Cópias herdam o `ruleKey` da origem (proveniência), sem voltar a receber updates.

### 6.1 Ciclo de ativação (ADR-0024)

| Ato | Efeito |
|---|---|
| `installContentPack(packId)` | Cria as regras do catálogo **e** a matriz gerenciada (`origin: MAV`), publicada na v1 e **inativa**. Se o nome do pack já estiver em uso por outra matriz, a gerenciada nasce com sufixo (`… (2)`) em vez de falhar. Pack descontinuado → 409 `content_pack_deprecated`, sem criar nada |
| `setMatrixActive(matrix, true)` | Liga a matriz; grava `activeChangedBy`/`activeChangedAt`. É o ato que faz a detecção começar |
| `copyMatrix(matrix)` | Cria matriz `origin: USER` em `draft` e **inativa**, com vínculos, escopo e destinatários copiados |
| `copyRule(rule)` | Cria regra `origin: USER` no catálogo — **inerte** até ser vinculada a uma matriz publicada e ativa |

**Nada nasce detectando, por desenho.** Nem a matriz do pack, nem a cópia, nem a regra nova. Instalar conteúdo é uma coisa; decidir que ele vale para a sua operação é outra, e essa decisão fica registrada com quem e quando. Em ambiente produtivo isso evita que uma instalação encha a caixa de e-mail antes de alguém revisar o que foi instalado; nos ambientes de teste, a ativação é parte do setup.

**Desativar a baseline é permitido.** `baselineProtected` protege o **conteúdo** e a **composição** da matriz gerenciada — não o direito de operá-la. Quem assina decide o que roda: `setMatrixActive(baseline, false)` é aceito e registrado. (Para apenas parar os e-mails mantendo a detecção, o caminho continua sendo o kill-switch de notificação da §5.)

> **Correção de conteúdo vale para eventos futuros.** Achados já classificados não são recalculados quando uma regra muda — reprocesso histórico é operação explícita, fora da v1.

## 7. Parâmetros (env)

| Env | Default | Efeito |
|---|---|---|
| `DIGEST_EVERY_MINUTES` | 60 (piso 15) | **Default herdável** (ADR-0026): vale para matriz com `digestEveryMinutes` nulo; piso 15 min |
| `DIGEST_MAX_FINDINGS` | 50 | Teto de achados por e-mail |
| `NOTIFY_MAIL_DESTINATION` | `SMTP_MAIL` | Mail Destination do provider (Type `MAIL`) |
| `NOTIFY_MAIL_FROM` | `no-reply@mavhub.com` | Remetente fixo — **obrigatório**: a destination não carrega `mail.smtp.from`, e sem ele o servidor recusa |
| `NOTIFY_MAIL_TIMEOUT_MS` | 30000 | Teto por envio |
| `WORKER_POLICY_INTERVAL_MS` | 600000 | Tick das políticas (`scan-recovery`, `pack-sync`, `digest-schedule`) |

## 8. Erros e troubleshooting

| Sintoma | Causa provável | Ação |
|---|---|---|
| `rule_pack_content_immutable` (403) | Tentativa de editar conteúdo de regra gerenciada | Use `copyMatrix`/`copyRule` e edite a cópia |
| `matrix_managed_composition` (403) | Tentativa de mudar a COMPOSIÇÃO de uma matriz gerenciada (add/remove de regra, DELETE) | Ativação, destinatários e overrides continuam seus; para mudar o conjunto, `copyMatrix` |
| `matrix_version_conflict` (409) | Duas publicações simultâneas da mesma matriz | Repita a publicação |
| `matrix_version_not_found` (404) | `rollbackMatrix` para versão inexistente | Liste `MatrixVersions` da matriz |
| `template_managed_immutable` (403) | Tentativa de editar a linha `MANAGED` | Envie a sua versão com `uploadNotificationTemplate` |
| `template_invalid` (422) | Template sem `{{findingsRows}}`, vazio ou grande demais | Corrija o HTML e reenvie |
| Matriz "não detecta nada" | **Comportamento correto** quando ela nasceu agora: matriz nova/copiada/instalada nasce inativa e em draft (§6.1) | `GET /main/RuleMatrices?$select=name,status,active,publishedVersion` → publique (se `publishedVersion` for nulo) e `setMatrixActive(<matrix>, true)` |
| `channel_destination_invalid` (422) | Destination ausente, de tipo ≠ `MAIL`, ou sem destinatário válido | Runbook §5.3 |
| `notification_target_invalid` (400) | Endereço fora do formato | Corrigir o destinatário |
| `Notifications` em `ACCEPTED_NO_ID` | Canal aceitou sem identificador — **não** é falha, mas não há prova de entrega | Conferir o canal; se recorrente, investigar o servidor SMTP |
| `Notifications FAILED` com `550`/`554` | Remetente não autorizado no servidor, ou destinatário recusado | Ajustar `NOTIFY_MAIL_FROM` / domínio verificado (runbook §5.3) |
| Digest nunca dispara com achados `NEW` | Kill-switch desligado, cadência não vencida, ou nenhuma regra com `notify=true` | `SELECT` em `NotificationSettings` + log da política |
| Achados param em `NOTIFIED` sem e-mail | Não deve ocorrer (há devolução a `NEW` sem destinatário) — se ocorrer, é defeito | Abrir issue com o ID da notificação |
