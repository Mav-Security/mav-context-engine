# Parâmetros de ambiente (env)

Registro canônico dos knobs do produto: toda variável de ambiente lida por `srv/` ou pelo sidecar, com default, unidade e quem a consome.

## Por que este arquivo existe, e o que o mantém honesto

Antes dele a resposta para "quais são os knobs do produto?" exigia ler o código: havia três tabelas parciais ([job-queue.md](job-queue.md), [lifecycle.md](lifecycle.md), [04_Extracao_e_Evidencia.md](../api/04_Extracao_e_Evidencia.md) §10), nenhuma se declarando canônica, mais envs que só existiam em prosa. Um registro espalhado é um registro que ninguém consegue conferir.

**Este registro é verificado por teste, não por revisão.** `test/lib/test-env-registry.js` varre `srv/**/*.js` e `mtx/sidecar/lib/**/*.js` com três estratégias de extração e compara com a tabela abaixo, nos dois sentidos:

- env lida no código e **ausente** aqui → FAIL, com o nome e a instrução de registro;
- linha aqui **sem** ocorrência no código → FAIL por env fantasma (o knob foi removido e o doc ficou prometendo).

Ou seja: linha nova aqui sem código, ou env nova sem linha aqui, quebram a suíte. As tabelas de domínio continuam explicando **como usar** cada parâmetro; este arquivo é o índice que garante que nenhuma fique fora.

**Leitura estrita, sempre.** `parseInt('120000abc')` devolve `120000` e `parseInt('12e5')` devolve `12` — um typo no manifest viraria timeout silenciosamente errado. Por isso os knobs numéricos passam por `readPositiveIntEnv`/`positiveIntEnv` (só dígitos puros, valor ≤ 0 cai no default) em vez de `parseInt` direto. Env nova numérica deve reusar esses helpers ([cap-backend.md](../standards/cap-backend.md)).

## Parâmetros do produto (OWNED)

| Env | Default | Unidade | Consumidor | Doc de domínio |
|---|---|---|---|---|
| `CONTEXT_MAX_ATTRIBUTES` | `40` | atributos | `srv/lib/ai/context-builder.js` — teto de atributos do evento no contexto do copiloto (IA-F1); corte **alfabético e determinístico** (corte por ordem de chegada mudaria o hash do contexto entre execuções e quebraria o cache), com `truncated` marcado no objeto. Hoje o default tem o MESMO tamanho do catálogo de vocabulário: o teto passa a cortar quando o vocabulário crescer | [07_IA_Copiloto.md](../api/07_IA_Copiloto.md) |
| `AI_HTTP_TIMEOUT_MS` | `60000` | ms | `srv/lib/ai/orchestration.js` — teto POR REQUISIÇÃO das chamadas via Orchestration (IA-F0); chamada de LLM é mais lenta que conector, daí a env própria. `timeout: 0` do SDK significaria SEM teto — todo request de IA passa este valor explícito | [06_Credito_e_Consumo.md](../api/06_Credito_e_Consumo.md) |
| `AI_CHAT_HISTORY_MAX_TURNS` | `8` | turnos | `srv/ai-service.js` — quantos turnos anteriores da conversa são reapresentados ao modelo a cada geração do `chat`. **Diálogo não é cacheável** (a janela de histórico muda a cada turno), então esta janela é o mecanismo que segura o custo por turno: o histórico inteiro é reenviado toda vez e o prompt cresce linearmente com ela. 8 turnos (16 mensagens, cada uma capada em 2000 chars) cobrem a investigação encadeada típica — "como está?" → "e os críticos?" → "compare com a semana anterior" — sem que o histórico passe a pesar mais que a evidência do turno | [07_IA_Copiloto.md](../api/07_IA_Copiloto.md) |
| `AI_CHAT_CONTEXT_MAX_FINDINGS` | `10` | linhas | `srv/lib/ai/context-builder-scoped.js` — teto de linhas de **exemplo** (`examples`) na evidência do turno; ordenação determinística `detectedAt desc, ID asc`. Não é teto de análise: todo número da resposta vem de consulta **agregada** no banco, e estas linhas só ilustram e permitem drill-down. Por isso 10 já é generoso — subir o valor não torna nenhuma contagem mais correta, só engorda o prompt. A lista declara o universo de onde saiu ("10 de 1.284") justamente para que amostra nunca seja lida como total | [07_IA_Copiloto.md](../api/07_IA_Copiloto.md) |
| `AI_CHAT_FINDING_ATTRS` | `8` | atributos | `srv/lib/ai/context-builder-scoped.js` — atributos do catálogo de vocabulário em cada linha de exemplo, com corte **alfabético** (corte por ordem de chegada mudaria o hash do contexto entre execuções — mesma razão de `CONTEXT_MAX_ATTRIBUTES`). 8 é o que identifica um achado numa linha compacta (quem, onde, quando, o quê); a foto completa de UM achado é a `explainFinding`, que roda com o teto de 40 | [07_IA_Copiloto.md](../api/07_IA_Copiloto.md) |
| `AI_CHAT_INPUT_MAX_CHARS` | `4000` | caracteres | `srv/ai-service.js` — teto do `message` de um turno; acima disso a chamada é recusada com `ai_input_too_long` (400) **antes** de qualquer geração, inclusive a do planner. Pergunta é pergunta, não colagem de log: 4000 chars cobrem com folga texto digitado por gente e barram o despejo que estouraria a janela do modelo pagando tokens por isso. O `maxLength` do campo na UI espelha o knob — o erro é o cinto, não o fluxo | [07_IA_Copiloto.md](../api/07_IA_Copiloto.md) |
| `AI_CHAT_TITLE_GENERATED` | `true` | booleano | `srv/ai-service.js` — liga a geração do TÍTULO da conversa por IA no 1º turno (operação `copilot.title`, teto de saída 40 tokens). A chamada corre em **paralelo** ao planner e à resposta, então não acrescenta latência ao turno; ela custa **uma geração pequena por conversa NOVA**, nunca por turno, e aparece separada no extrato como linha rica própria em `AiConsumptionCounters`. Desligado (`false`), o título volta a ser a 1ª pergunta truncada em 120 — o comportamento anterior, byte a byte — e nenhuma chamada sai. É a válvula de custo: desligar não exige deploy de código, e o mesmo fallback já cobre falha, filtro de conteúdo e título imprestável | [07_IA_Copiloto.md](../api/07_IA_Copiloto.md) |
| `AI_CHAT_BRANCH_SUMMARY_GENERATED` | `true` | booleano | `srv/ai-service.js` — liga a geração por IA do RESUMO herdado ao **bifurcar** uma conversa (`prepareBranch`; operação `copilot.branch`, teto de saída 200 tokens). Custa uma geração pequena **por bifurcação**, no preparo, fora de turno — aparece como linha rica própria em `AiConsumptionCounters`, sem trace. Desligado (`false`), o resumo é o trecho literal das últimas mensagens da origem (`generated: false`) e nenhuma chamada sai; o mesmo fallback cobre falha e resposta imprestável. Válvula de custo sem deploy | [07_IA_Copiloto.md](../api/07_IA_Copiloto.md) |
| `AI_CHAT_BRANCH_TURNS` | `6` | turnos | `srv/ai-service.js` — quantos turnos finais da conversa de origem entram no resumo da bifurcação (gerado ou literal): 6 turnos = 12 mensagens, cada uma cortada em 400 caracteres antes de ir ao modelo, o que mantém o prompt do resumo em ~1.200 tokens. Mais turnos = resumo mais fiel em conversas longas, e prompt maior | [07_IA_Copiloto.md](../api/07_IA_Copiloto.md) |
| `AI_CHAT_SPEC_MAX_DAYS` | `90` | dias | `srv/lib/ai/analysis-planner.js` + `srv/lib/ai/context-builder-scoped.js` (o mesmo teto vale na validação do plano E na execução dele) — período máximo que um `AnalysisSpec` pode pedir. Período maior é **clampado**, nunca recusado (a resposta jamais é bloqueada pelo planner), e o trace grava o plano APLICADO, não o pedido. O teto é duro porque o plano vem de um modelo: "desde sempre" numa pergunta viraria varredura de tabela inteira sob demanda de usuário. 90 dias é o mesmo horizonte de evidência que o produto já se compromete a servir em extração (`EXPORT_MAX_WINDOW_DAYS`) | [07_IA_Copiloto.md](../api/07_IA_Copiloto.md) |
| `AI_CHAT_SPEC_MAX_ROWS` | `50` | linhas | `srv/lib/ai/analysis-planner.js` + `srv/lib/ai/context-builder-scoped.js` — teto do `limit` de cada consulta do spec validado (clamp, como o de dias). Separado de `AI_CHAT_CONTEXT_MAX_FINDINGS` porque governa outra coisa: aquele limita o que vai ao PROMPT, este limita o que a consulta traz do BANCO — um ranking de 50 fontes é agregado e resumido no perímetro sem que as 50 linhas viajem ao modelo | [07_IA_Copiloto.md](../api/07_IA_Copiloto.md) |
| `CONNECTOR_HTTP_TIMEOUT_MS` | `120000` | ms | `srv/lib/destinations.js:97` — teto de toda chamada HTTP a sistema de origem | [02_Ingestao_e_Fontes.md](../api/02_Ingestao_e_Fontes.md) |
| `CONNECTOR_DESTINATION_TIMEOUT_MS` | `min(30000, CONNECTOR_HTTP_TIMEOUT_MS)` | ms | `srv/lib/destinations.js:100` — teto do lookup de destination (menor que o HTTP: resolver destination é metadado, não leitura de dado) | [02_Ingestao_e_Fontes.md](../api/02_Ingestao_e_Fontes.md) |
| `SOURCE_CHECK_TIMEOUT_MS` | `15000` | ms | `srv/connectors/check.js:69` — teto da leitura mínima do `checkSourceDestination`; estourar vira `source_check_timeout` | [05_Autorizacao_e_Onboarding.md](../api/05_Autorizacao_e_Onboarding.md) §4 |
| `SOURCE_BUDGET_PAGES_PER_HOUR` | `120` | páginas/h | `srv/connectors/scan.js:51` — capacidade do token bucket por fonte; esgotar devolve `source_budget_exhausted` | [02_Ingestao_e_Fontes.md](../api/02_Ingestao_e_Fontes.md) |
| `WATCHDOG_SILENCE_CYCLES` | `3` | ciclos | `srv/connectors/watchdog.js:94` — quantos ciclos de cadência da fonte a janela de silêncio cobre (`janela = max(ciclos × scanEveryMinutes × fator, mínimo)`, com o `fator` de `CREDIT_DEGRADE_FACTOR` só na medição e só em fonte de pull; a grade de identidade do alarme usa `max(ciclos × scanEveryMinutes, mínimo)`); 3 tolera 1 falha transitória + o recovery sem alarmar | [02_Ingestao_e_Fontes.md](../api/02_Ingestao_e_Fontes.md) §9 |
| `WATCHDOG_MIN_WINDOW_MINUTES` | `30` | min | `srv/connectors/watchdog.js:96` — piso anti-ruído da janela de silêncio: em cadência de 10 min a janela não desce de 30 por default. Baixar para `10` com `WATCHDOG_SILENCE_CYCLES=1` é o ajuste de "qualquer silêncio é anômalo" | [02_Ingestao_e_Fontes.md](../api/02_Ingestao_e_Fontes.md) §9 |
| `PUSH_MAX_BODY_BYTES` | `256kb` | tamanho (sintaxe do `express.json`) | `srv/connectors/push.js:55` — teto do corpo aceito no webhook da porta push; acima disso o broker recebe 413 | [02_Ingestao_e_Fontes.md](../api/02_Ingestao_e_Fontes.md) §8 |
| `PUSH_MAX_EVENTS_PER_JOB` | `500` | eventos | `srv/connectors/ingest.js:42` — teto de itens processados por job `INGEST`; acima disso o job FALHA (nunca trunca em silêncio) | [02_Ingestao_e_Fontes.md](../api/02_Ingestao_e_Fontes.md) §8 |
| `JANITOR_GRACE_MINUTES` | `30` | min | `srv/lib/extract/janitor.js:71` — idade mínima de um `PENDING` para o janitor reconciliá-lo | [04_Extracao_e_Evidencia.md](../api/04_Extracao_e_Evidencia.md) §10 |
| `DIGEST_MAX_FINDINGS` | `50` | achados | `srv/lib/notify/digest.js:69` — teto de achados por digest | [04_Notificacao_e_Digest.md](../features/04_Notificacao_e_Digest.md) |
| `DIGEST_EVERY_MINUTES` | `60` | min | `srv/lib/notify/digest.js:74` — cadência do digest | [04_Notificacao_e_Digest.md](../features/04_Notificacao_e_Digest.md) |
| `NOTIFY_MAIL_DESTINATION` | `SMTP_MAIL` | nome de destination | `srv/lib/notify/mail-channel.js:40` — destination usada como canal de e-mail | [04_Notificacao_e_Digest.md](../features/04_Notificacao_e_Digest.md) |
| `NOTIFY_MAIL_FROM` | `no-reply@mavhub.com` | endereço | `srv/lib/notify/mail-channel.js:47` — remetente do digest | [04_Notificacao_e_Digest.md](../features/04_Notificacao_e_Digest.md) |
| `NOTIFY_MAIL_TIMEOUT_MS` | `30000` | ms | `srv/lib/notify/mail-channel.js:50` — teto do envio SMTP | [04_Notificacao_e_Digest.md](../features/04_Notificacao_e_Digest.md) |
| `WORKER_ENABLED` | `true` | booleano (`'false'` desliga) | `srv/worker/index.js:38` — mata o loop inteiro; é o kill-switch do worker | [job-queue.md](job-queue.md) |
| `WORKER_POLL_INTERVAL_MS` | `5000` | ms | `srv/worker/index.js:39` — intervalo entre varreduras da fila | [job-queue.md](job-queue.md) |
| `WORKER_REAPER_INTERVAL_MS` | `60000` | ms | `srv/worker/index.js:40` — cadência do reaper de leases vencidos | [job-queue.md](job-queue.md) |
| `WORKER_POLICY_INTERVAL_MS` | `600000` | ms (10 min) | `srv/worker/index.js:41` — cadência das políticas de fundo (scan-recovery, silence-watchdog, pack-sync, digest-schedule, storage-janitor, retention-schedule) | [job-queue.md](job-queue.md) |
| `WORKER_LEASE_SECONDS` | `60` | s | `srv/worker/index.js:42` — validade do lease de um job em execução | [job-queue.md](job-queue.md) |
| `WORKER_BACKOFF_BASE_SECONDS` | `30` | s | `srv/worker/index.js:43` — base do backoff exponencial de retentativa | [job-queue.md](job-queue.md) |
| `WORKER_TELEMETRY_INTERVAL_MS` | `300000` | ms (5 min) | `srv/worker/index.js:44` — cadência do snapshot de telemetria do worker | [job-queue.md](job-queue.md) |
| `WORKER_BACKLOG_WARN_SECONDS` | `1800` | s (30 min) | `srv/worker/index.js:45` — idade do job mais velho a partir da qual o worker avisa | [job-queue.md](job-queue.md) |
| `WORKER_BACKLOG_WARN_COOLDOWN_SECONDS` | `3600` | s (1 h) | `srv/worker/index.js:46` — silêncio entre dois avisos de backlog (evita inundar o log) | [job-queue.md](job-queue.md) |
| `RETENTION_EVERY_HOURS` | `24` | h | `srv/lib/retention.js:431` — cadência do housekeeping de retenção | [job-queue.md](job-queue.md) |
| `RETENTION_BATCH_SIZE` | `500` | linhas | `srv/lib/retention.js:650` — tamanho do lote de exclusão por passada | [job-queue.md](job-queue.md) |
| `RETENTION_COUNTERS_MONTHS` | `24` | meses | `srv/lib/retention.js:651` — janela de contadores mantida | [job-queue.md](job-queue.md) |
| `METER_FLUSH_MS` | `5000` | ms | `srv/lib/metering/index.js:29` — cadência do flush do acumulador de apuração (ADR-0040 r.7): as fronteiras emitem em memória e o flush grava em transação própria por tenant; é a janela máxima de contagem perdida num crash (a favor do cliente); o shutdown do worker faz o flush final | [06_Credito_e_Consumo.md](../api/06_Credito_e_Consumo.md) §6 |
| `EXPORT_MAX_WINDOW_DAYS` | `90` | dias | `srv/service.js:348` — teto da janela pedida numa extração | [04_Extracao_e_Evidencia.md](../api/04_Extracao_e_Evidencia.md) §10 |
| `EXPORT_MAX_RUNS_PER_DAY` | `20` | execuções/dia | `srv/service.js:350` — cota diária; estourar devolve `quota_exceeded` (429) | [04_Extracao_e_Evidencia.md](../api/04_Extracao_e_Evidencia.md) §10 |
| `PRESIGNED_TTL_SECONDS` | `300` | s | `srv/service.js:352` — validade da URL assinada; curta por decisão ([ADR-0008](../architecture/adr/ADR-0008-isolamento-object-store-por-prefixo.md)) | [04_Extracao_e_Evidencia.md](../api/04_Extracao_e_Evidencia.md) §10 |
| `EXPORT_PAGE_SIZE` | `2000` | linhas | `srv/lib/extract/exporter.js:80` — paginação da leitura durante a exportação | [04_Extracao_e_Evidencia.md](../api/04_Extracao_e_Evidencia.md) §10 |
| `XLSX_MAX_ROWS_PER_FILE` | `100000` | linhas | `srv/lib/extract/exporter.js:81` — corte por arquivo antes de abrir o próximo | [04_Extracao_e_Evidencia.md](../api/04_Extracao_e_Evidencia.md) §10 |
| `XLSX_MAX_ROWS_ABS` | `1000000` | linhas | `srv/lib/extract/exporter.js:82` — teto absoluto da exportação (marca `[TRUNCADO]`) | [04_Extracao_e_Evidencia.md](../api/04_Extracao_e_Evidencia.md) §10 |
| `EVIDENCE_RETENTION_DAYS` | `30` | dias | `srv/lib/extract/exporter.js:83` — retenção dos artefatos de evidência no bucket | [04_Extracao_e_Evidencia.md](../api/04_Extracao_e_Evidencia.md) §10 |
| `CORPUS_RETENTION_DAYS` | `= EVIDENCE_RETENTION_DAYS` | dias | `srv/lib/extract/exporter.js:90` — retenção do corpus bruto; herda a da evidência quando não definida | [04_Extracao_e_Evidencia.md](../api/04_Extracao_e_Evidencia.md) §10 |
| `ARCHIVE_GRACE_HOURS` | `24` | h | `srv/connectors/archive.js:66` — carência após o fim do dia UTC antes de fechar a janela de arquivo (precisa cobrir o lookback do SCAN) | [04_Extracao_e_Evidencia.md](../api/04_Extracao_e_Evidencia.md) §12 |
| `ARCHIVE_MAX_STAGING_AGE_HOURS` | `72` | h | `srv/connectors/archive.js:67` — idade de staging sem fecho a partir da qual a política alerta fail-closed (purge bloqueado) | [04_Extracao_e_Evidencia.md](../api/04_Extracao_e_Evidencia.md) §12 |
| `ARCHIVE_BATCH_ROWS` | `5000` | linhas | `srv/connectors/archive.js:68` — lote de leitura do staging/legado durante a consolidação NDJSON | [04_Extracao_e_Evidencia.md](../api/04_Extracao_e_Evidencia.md) §12 |
| `TENANT_PLAN_TTL_SECONDS` | `60` | s | `srv/lib/tenant-plan.js:45` — validade do cache do tier por tenant; é a janela em que um upgrade ainda não vale (e em que duas instâncias de `srv` podem divergir) | [02_Ingestao_e_Fontes.md](../api/02_Ingestao_e_Fontes.md) |
| `CREDIT_DEGRADE_FACTOR` | `4` | multiplicador | `srv/lib/credit.js:36` — fator sobre `scanEveryMinutes` no agendamento da próxima varredura **e na janela de silêncio do vigia** (`srv/connectors/watchdog.js`, `windowFor`) sob saldo esgotado; espaça, nunca para | [06_Credito_e_Consumo.md](../api/06_Credito_e_Consumo.md) §4 |
| `CREDIT_WARN_PCT` | `20` | % | `srv/lib/credit.js:37` — fração do concedido vigente abaixo da qual o `credit-watch` loga WARN | [06_Credito_e_Consumo.md](../api/06_Credito_e_Consumo.md) §4 |
| `CREDIT_STATUS_TTL_TICKS` | `2` | ticks de política | `srv/lib/credit.js:38` — vida do fator de degradação no cache do worker; entrada vencida vale fator 1 (fail-open) | [06_Credito_e_Consumo.md](../api/06_Credito_e_Consumo.md) §4 |
| `PURGE_GRACE_DAYS_DEFAULT` | — (sem default no código; o override por tenant em `TenantSettings` tem precedência) | dias | `mtx/sidecar/lib/lifecycle.js:34` — carência entre o unsubscribe e o expurgo do container | [lifecycle.md](lifecycle.md) |
| `PURGE_SWEEP_ENABLED` | `true` | booleano (`'false'` desliga) | `mtx/sidecar/lib/lifecycle.js:210` — kill-switch da varredura de expurgo | [lifecycle.md](lifecycle.md) |
| `PURGE_SWEEP_INTERVAL_MS` | `21600000` (6 h) | ms | `mtx/sidecar/lib/lifecycle.js:214` — cadência da varredura de expurgo | [lifecycle.md](lifecycle.md) |
| `PURGE_SWEEP_INITIAL_DELAY_MS` | `90000` (90 s) | ms | `mtx/sidecar/lib/lifecycle.js:215` — espera antes da primeira varredura após o boot | [lifecycle.md](lifecycle.md) |

## Injetadas pela plataforma (EXEMPT)

Lidas pelo código, mas **não são knobs do produto**: o Cloud Foundry as injeta e ninguém as configura para mudar comportamento nosso. Ficam fora da tabela acima por decisão, e a lista é explícita no teste (`EXEMPT_INFRA`) — nunca um filtro implícito.

| Env | Quem injeta | Por que não é knob |
|---|---|---|
| `VCAP_SERVICES` | Cloud Foundry | Credenciais dos bindings (HANA, XSUAA, Object Store, destination). Mudar o valor não ajusta comportamento: troca o serviço |
| `VCAP_APPLICATION` | Cloud Foundry | Metadados da aplicação (nome, espaço, URIs) |
| `CF_INSTANCE_INDEX` | Cloud Foundry | Índice da instância — usado para decidir quem executa tarefa singleton |
| `PORT` | Cloud Foundry | Porta do listener HTTP, inclusive a do health endpoint. Fixá-la à mão quebra o roteamento da plataforma |

## Como adicionar uma env nova

1. Ler com helper estrito (`readPositiveIntEnv`/`positiveIntEnv`) se for numérica; nunca `parseInt` cru.
2. Acrescentar a linha na tabela OWNED com default, unidade, `arquivo:linha` do consumidor e o doc de domínio que a explica.
3. Rodar `node test/lib/test-env-registry.js` — sem a linha, ele falha nomeando a env.

Env de infraestrutura de plataforma vai para a tabela EXEMPT **e** para a constante `EXEMPT_INFRA` do teste, com a justificativa.
