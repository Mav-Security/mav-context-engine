# RUNBOOK — ambiente DEV em HANA Cloud free tier (us10-001)

> Operação do ambiente de DEV do MAV Context Engine: religamento diário do HANA,
> deploy, diagnóstico no container do provider, ciclo de assinatura SaaS e medições
> reais da F1. Origem: execução do [PROMPT_CTX_SAAS_MTXS](../../work/done/PROMPT_CTX_SAAS_MTXS.md) (2026-08-07).

## 1. Ambiente

| Item | Valor |
|---|---|
| CF API | `https://api.cf.us10-001.hana.ondemand.com` |
| Org / Space | `MAV-context-engine-cf-dev` / `mav-context-engine-dev` |
| HANA | `mav-context-engine-hana-free` (hana-cloud/**hana-free**, criada NO space ⇒ sem Instance Mapping) |
| Apps | `mav-ctx-srv` (backend), `mav-ctx-mtx` (sidecar mtxs), `mav-ctx-worker` (fila única — sem rota, health por processo), `mav-ctx-db-platform-deployer` (task, fica `stopped`) |
| Serviços managed | `-auth` (xsuaa/application, xsappname **`mav-context-engine-dev`**), `-db` (service-manager/container), `-hdi` (hana/hdi-shared — container do PROVIDER), `-registry` (saas-registry/application, appName **`mav-context-engine-dev`**), `-auditlog` (auditlog/**premium** — trilha oficial, ADR-0018; plano listado como *free* nesta subaccount) |
| Consumer de teste | subaccount `customer-consumer-subaccount`, tenant `90ea880a-45db-4c36-a2c9-59634e2e9715` |

O provider-como-consumer (tenant `bb8e6a70-14b6-41ce-acb9-e3808073b6a0`) foi usado no
teste de grace da F1 e terminou `PURGED` — assinável de novo quando precisar de 2º tenant.

## 2. HANA free tier — limites e religamento

- **Para toda noite** (visto às 00:05 local em 2026-08-09). Religar de manhã, por
  qualquer um dos dois caminhos:
  - **CF** (não precisa de cockpit, e é o que o agente usa):
    `cf update-service mav-context-engine-hana-free -c '{"data":{"serviceStopped":false}}'`
    — leva ~2,5 min; acompanhar com `cf service mav-context-engine-hana-free`
    (`update in progress` → `update succeeded`; a mensagem intermediária
    *"Not all Hana Replicas are ready"* é normal).
  - **Cockpit:** subaccount → SAP HANA Cloud → HANA Cloud Central → instância → **Start**.
  Apps CAP se recuperam sozinhos (pool reconecta); se o sidecar logar erro
  persistente, `cf restart mav-ctx-mtx`.
- **Sintoma quando esquecido:** `cf deploy` falha nas tasks do deployer HDI e do
  `upgrade-all` com `Detection of server version failed; root cause: HANA Database
  instance is stopped` (visível em `cf dmol -i <operation-id>`). Não é defeito do
  MTA — religar e repetir o deploy resolve.
- **30 dias sem restart = instância deletada** pela SAP. Qualquer deploy/restart zera o relógio.
- **16 GB de memória**, sem SLA — DEV only; a virada a PRD usa `hana-td` (ROTEIRO §3).
- **Allowlist de IP: só IPs do BTP.** Cliente SQL de fora do CF cai com
  `socket disconnected before secure TLS connection` — não é defeito, é a allowlist.
  Todo diagnóstico SQL roda de DENTRO do CF (§4).

## 3. Deploy

```bash
npm test                                    # 6 suítes — 0 FAIL antes de buildar
mbt build                                   # exige mtx/sidecar/package-lock.json (F10)
cf deploy mta_archives/mav-context-engine_1.0.0.mtar
```

- O hook `upgrade-all` do módulo mtx roda `cds-mtx upgrade '*'` em TODO deploy —
  os containers de tenant são atualizados sem ação extra.
- `cf undeploy mav-context-engine --delete-services --delete-service-keys -f` só em
  reset total do DEV (a instância HANA não faz parte do MTA e sobrevive).
- Pós-`undeploy`+`deploy`, o SSH do srv volta desabilitado: `cf enable-ssh
  mav-ctx-srv && cf restart mav-ctx-srv` antes de diagnosticar.

## 4. Diagnóstico no container do PROVIDER (plataforma)

Sem hdbsql local (allowlist, §2). Caminho canônico — script `hdb` via stdin do `cf ssh`,
usando o binding do VCAP e o driver do próprio droplet:

```bash
cf ssh mav-ctx-srv -c "cat > /tmp/diag.js; /home/vcap/deps/0/bin/node /tmp/diag.js" < diag.js
```

O script conecta com `VCAP_SERVICES.hana[name=mav-ctx-hdi].credentials`
(`useTLS: true`) e **qualifica as tabelas com `credentials.schema`** — o schema default
do usuário RT não é o do container. Tabelas: `MAV_CONTEXT_PLATFORM_TENANTS`,
`…_TENANTSETTINGS`, `…_PROVISIONINGLOG` (SELECT com alias quotado fixa a caixa).
Credenciais de containers de TENANT: API do Service Manager com o binding `-db`
(`GET /v1/service_instances` — label `tenant_id` — e `/v1/service_bindings`).

### 4.1 Exercitar o SERVICE deployado (handler real, não só SQL)

Para provar comportamento que vive em handler (`before`/`after`, swap de i18n,
guardas), SQL não basta: sobe-se o **próprio service deployado** em processo
dentro do droplet, sem passar por HTTP nem por approuter.

```js
process.chdir('/home/vcap/app');
process.env.NODE_ENV = 'production';           // sem isto, cds cai no @cap-js/sqlite
process.env.CDS_ROOT  = '/home/vcap/app';
const cds = require('/home/vcap/app/node_modules/@sap/cds');   // caminho ABSOLUTO
// ORDEM OBRIGATÓRIA: linkar o modelo ANTES do connect.
cds.model = cds.linked(cds.compile.for.nodejs(require('/home/vcap/app/srv/csn.json')));
await cds.connect.to('db');
// `.with(impl)` é OBRIGATÓRIO (medido em 2026-08-19, F8a): sem ele o serviço
// sobe SEM os handlers do produto — guard nenhum roda, e o probe "prova" que
// uma escrita inválida passa quando na verdade só está medindo um serviço oco
// (cadência de 1 min aceita, destinationName gravado sem trim). Se o probe
// exercita comportamento registrado em `cds.once('served')` (ex.: o observador
// de metering), emitir o evento como o bootstrap real faz.
const main = await cds.serve('MainService').from('/home/vcap/app/srv').with('/home/vcap/app/srv/service.js').in(cds.app);
await cds.emit('served', cds.services);   // dispara os cds.once('served') do produto
const rows = await main.tx(
  { tenant: '<tenantId>', locale: 'en', user: new cds.User({ id: 'probe', roles: ['Viewer','Admin','TenantAdmin'] }) },
  (tx) => tx.run(cds.ql.SELECT.from(main.entities.Rules)));
```

Três armadilhas medidas (2026-08-17), todas silenciosas:

1. **`cds.model` depois do `connect` não vale.** O db-service guarda o modelo no
   instante em que nasce; linkado tarde, o CQN não infere e a query morre com
   `Query was not inferred and includes '*' in the columns`.
2. **Sem modelo linkado, as colunas voltam em MAIÚSCULAS** (`NAME`, `RULEKEY`) —
   `row.name` é `undefined` e um filtro por `origin` devolve 0 linhas sem erro
   nenhum. Com o modelo linkado vêm em minúsculas. Um probe que compare as duas
   formas na mesma execução precisa normalizar a caixa, ou mede vácuo.
3. **`SELECT.from('MainService.Rules')` (string) não infere** — use
   `main.entities.<Entidade>`, que carrega a definição.

Apagar os `/tmp/*.js` ao final: `cf ssh mav-ctx-srv -c "rm -f /tmp/<script>.js"`.

**Tabelas do TENANT** (mesmo caminho, com as credenciais do container do tenant —
modelo da F2/F3): `MAV_CONTEXT_SOURCES`, `MAV_CONTEXT_RULES`, `MAV_CONTEXT_RULESOURCES`,
`MAV_CONTEXT_RULEVERSIONS`, `MAV_CONTEXT_CONTENTPACKS`, `MAV_CONTEXT_EVENTS`,
`MAV_CONTEXT_JOBS`.
Consultas mais úteis no diagnóstico do motor:

```sql
-- histórico de uma regra (sequência densa, sem buraco)
SELECT VERSIONNO, PUBLISHEDBY, NOTE FROM "<schema>".MAV_CONTEXT_RULEVERSIONS
 WHERE RULE_ID = '<id>' ORDER BY VERSIONNO;
-- baseline instalada por content pack
SELECT NAME, CRITICALITY, BASELINEPROTECTED FROM "<schema>".MAV_CONTEXT_RULES WHERE ORIGIN = 'PACK';
-- estado da fila (F3): quem está executando o quê, e o que ficou para trás
SELECT ID, KIND, STATUS, LOCKEDBY, ATTEMPTS, MAXATTEMPTS, LEASEUNTIL, SCHEDULEDAT, LASTERROR
  FROM "<schema>".MAV_CONTEXT_JOBS ORDER BY MODIFIEDAT DESC;
-- enfileirar um job de teste (a fila é por tenant)
INSERT INTO "<schema>".MAV_CONTEXT_JOBS
  (ID, CREATEDAT, MODIFIEDAT, KIND, STATUS, SCHEDULEDAT, ATTEMPTS, MAXATTEMPTS, RUNTIMECAPSECONDS)
VALUES (SYSUUID, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'SCAN', 'QUEUED', CURRENT_TIMESTAMP, 0, 2, 300);
```

## 5. Ciclo de assinatura (comportamento verificado)

| Evento | O que acontece | Medição real (2026-08-07) |
|---|---|---|
| Subscribe (cockpit consumer) | sidecar cria container HDI via service-manager, deploya o modelo de TENANT, hook anota `ONBOARDING→ACTIVE` + trilha | clique→`ACTIVE` ≈ **16 s** (`subscription-received` 18:28:26 → `container-deployed` 18:28:42) |
| Callback repetido | trilha idempotente — 1 linha por passo (3 repetições testadas) | TC-CTX-2 |
| Unsubscribe | override segura a deleção: `INACTIVE` + `unsubscribedAt` + pacote de encerramento; **container sobrevive** (grace); callback ao registry sai ~5 s após a resposta (F17) | resposta do DELETE < 1 s pós-fix |
| Purge | sweep (boot+90 s, depois 6/6 h) deleta via DeploymentService quando a grace vence → `PURGED` + trilha | grace 0 → purgado no 1º sweep |
| Upgrade da frota | `cds-mtx upgrade '*'` (hook de deploy) | ≈ **2,8 s/tenant** (campo novo, `skipResources: true`; frota de 1) |

- **Forçar o sweep agora:** `cf restart mav-ctx-mtx` (dispara em boot+90 s).
- **Grace por tenant:** override `PURGE_GRACE_DAYS` em `TenantSettings` (INSERT via §4
  até a F6 expor API). Precedência: override > `PURGE_GRACE_DAYS_DEFAULT` > 30 dias.
- Knobs do sweep: [docs/runtime/lifecycle.md §2](../../runtime/lifecycle.md).
- Unsubscribe "Couldn't unsubscribe" no cockpit com `INACTIVE` já gravado: reexecutar o
  unsubscribe — o handler é idempotente (visto no F17; a repetição confirma limpo).

### 5.0a Dependências da assinatura — quando (e como) atualizar

O SaaS registry **congela a lista de dependências no momento da assinatura**: ele chama
`getDependencies` uma vez e provisiona aqueles serviços na subaccount do assinante. Deploy
**não** revisita assinatura existente — publica o app novo e pronto.

**Só é preciso atualizar quando a LISTA de dependências muda** (serviço reuse novo entra ou
sai — ex.: o Destination Service em 2026-08-08). Não é ato de rotina de deploy: código,
schema e upgrade de modelo não mexem nessa lista. Assinante **novo** já nasce com a lista
corrente; assinante **antigo** fica com a lista velha até ser atualizado — um por um, ou
todos de uma vez.

**Sintoma de dependência faltando** (medido em 2026-08-08): o recurso do assinante fica
inalcançável e o log do SDK diz `Failed to fetch subscriber service token`. Teste que
separa a causa em uma linha — `client_credentials` contra
`https://<subdomain-do-assinante>.<uaadomain>/oauth/token`: com as credenciais do **XSUAA do
app** dá `200` (assinatura sã) e com as do **serviço reuse** dá `401 invalid_client`
(dependência faltando).

**Caminho no cockpit** (é o do PROVIDER, e não fica na lista de assinaturas — por isso não
se acha "no olho"): *Services* → *Instances and Subscriptions* → instância do
`saas-registry` com plano `application` → menu da instância → **View Dashboard**. Abre o
**Subscription Management Dashboard**, onde se veem as dependências e o estado de cada
assinatura e existe a ação de **atualizar as dependências** — com opção de aplicar a
assinaturas selecionadas ou a todas. Exige a role **Subscription Management Dashboard
Administrator** atribuída ao usuário (sem ela o dashboard abre só como leitura).

**Alternativa por API** (foi a usada em 2026-08-08, com a service key do `saas-registry`):
`PATCH {saas_registry_url}/saas-manager/v1/application/tenants/{tenantId}/subscriptions`
com Bearer de `client_credentials` → **202** e um job. Conferir depois em
`GET /saas-manager/v1/application/subscriptions`: o campo `dependencies` sai de `[]` para a
lista real. Não é destrutivo — nenhum dado do tenant é tocado.

## 5.1 Worker da fila (F3)

| O quê | Como |
|---|---|
| Ver o worker trabalhando | `cf logs mav-ctx-worker --recent \| grep -iE "ciclo\|claim\|reaper\|configuração"` |
| Configuração efetiva | primeira linha do boot: `[worker] configuração efetiva: {...}` (env + owner + binding + executores) |
| Desligar sem undeploy | `cf set-env mav-ctx-worker WORKER_ENABLED false && cf restart mav-ctx-worker` |
| Forçar um ciclo agora | `cf restart mav-ctx-worker` (primeiro ciclo em ~1 s após o boot) |
| Enfileirar job de teste | INSERT da §4 no container do tenant; observar `STATUS`/`LOCKEDBY`/`ATTEMPTS` mudarem |

**Desde a F4 o registry tem o executor `SCAN`** (log de boot: `executoresRegistrados: ['SCAN']`).
Job de kind ainda sem executor (`DIGEST`/`EXPORT`/`INGEST`) segue terminando `FAILED` com
`LASTERROR = 'no_executor_for_kind'` — desenho, não defeito ([runtime/job-queue.md](../../runtime/job-queue.md) §1).
Knobs do worker: mesma página, §2.

## 5.2 Ingestão AUDITLOG (F4) — ativos de plataforma e diagnóstico

**Ativos (ato do operador, uma vez por subaccount CONSUMER):** a fonte é do cliente — instância, key e
destination vivem na subaccount que **assina** o produto ([ADR-0023](../../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md)).
O produto resolve com `selectionStrategy: alwaysSubscriber`: destination criada na subaccount do provider
**não é encontrada** e o SCAN falha `destination_not_found` em retry, com o cockpit mostrando a destination.

1. Instância `auditlog-management` plano `default` na subaccount **DO CONSUMER** — `mav-ctx-auditlog-mgmt`
   (key de leitura: `probe-key`; re-extrair com `cf service-key mav-ctx-auditlog-mgmt probe-key`).
2. **Destination no cockpit da subaccount DO CONSUMER** (Connectivity → Destinations) — com estes valores:
   - Name: **`mav-ctx-auditlog-mgmt`** (livre — o que importa é ser idêntico ao `Sources.destinationName`)
   - Type `HTTP` · ProxyType `Internet` · URL: campo `url` da service key (`https://auditlog-management.cfapps.us10.hana.ondemand.com`)
   - Authentication: `OAuth2ClientCredentials` — Client ID/Secret: `uaa.clientid`/`uaa.clientsecret` da key
   - **Token Service URL: `uaa.url` + `/oauth/token`** — o `uaa.url` sai da service key do CONSUMER, logo o subdomínio é o dele: `https://<subdomain-do-consumer>.authentication.us10.hana.ondemand.com/oauth/token` (`tokenServiceURLType: Dedicated`)
   - **Additional Property: `MAV.connectorType` = `AUDITLOG`** (sem ela o produto recusa com `destination_missing_contract`)

   > **Pegadinha medida (2026-08-08):** sem o sufixo `/oauth/token` o SDK posta na RAIZ do domínio de autenticação, que responde **200 com uma página de erro de CSRF** — não um token. O sintoma no worker é `Failed to build headers` com a causa aninhada *"tried to provide authorization tokens but failed in all cases"*, e nenhum indício de qual campo está errado. Diagnóstico de 1 min: `POST <tokenServiceUrl>` e `POST <tokenServiceUrl>/oauth/token` com `grant_type=client_credentials` — só o segundo devolve `access_token`.
3. Criar a `Source` via OData apontando para esse nome ([requests/ingestao.http](../../api/requests/ingestao.http)).

> **Não pode existir destination homônima na subaccount do provider.** Uma `mav-ctx-auditlog-mgmt` no provider
> mascara erro de configuração no DEV: com ela no ar, um SCAN mal configurado ainda lê um audit log — o errado.
> Remova-a ao final da cadeia de observação; a leitura só é confiável depois disso ([ADR-0023](../../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md)).

**Diagnóstico do SCAN (SQL no container do TENANT — túnel da §4):**

```sql
-- fila e janelas
SELECT KIND, STATUS, ATTEMPTS, SCHEDULEDAT, WINDOWFROM, WINDOWTO, LASTERROR
  FROM <schema>.MAV_CONTEXT_JOBS ORDER BY MODIFIEDAT DESC LIMIT 10;
-- eventos ingeridos (eventType vive dentro de NORMALIZED)
SELECT ACTORID, OCCURREDAT, SUBSTRING(NORMALIZED,1,120) AS N
  FROM <schema>.MAV_CONTEXT_EVENTS ORDER BY OCCURREDAT DESC LIMIT 10;
-- watermark/orçamento por fonte
SELECT DESTINATIONNAME, ENABLED, SCANWATERMARKTO, APIBUDGETTOKENS, APIBUDGETREFILLAT
  FROM <schema>.MAV_CONTEXT_SOURCES;
```

Log do worker por scan: `scan source=<id> window=[…] pages=N records=M inserted=I deduped=K budget=B`.
Erros tipados e causas: [02_Ingestao_e_Fontes.md](../../api/02_Ingestao_e_Fontes.md) §7.

## 5.3 Notificação (F5) — canal, ativos e diagnóstico

**Ativos (ato do operador, uma vez por subaccount):**

1. **Mail Destination `SMTP_MAIL`** no cockpit do provider — **criada em 2026-08-08**: Type `MAIL`, `mail.smtp.host=live.smtp.mailtrap.io`, `mail.smtp.port=587`, `mail.user=api`, `mail.smtp.auth=true`, `mail.smtp.starttls.required=true`, `BasicAuthentication`.
2. **Remetente**: a destination NÃO carrega `mail.smtp.from` — quem define é o env `NOTIFY_MAIL_FROM`, default **`no-reply@mavhub.com`** (único domínio verificado no servidor; medido).
3. **Destinatário** no tenant, **por matriz**: `POST /main/MatrixNotificationTargets {"matrix_ID": "<id da matriz>", "address": "..."}` — o digest envia um e-mail por matriz, à lista dela; matriz sem target habilitado não envia (e devolve os achados a `NEW`).

> **Pegadinha medida (2026-08-08):** o `sendMail` **resolve normalmente quando o SMTP recusa a mensagem**. Remetente de domínio não verificado → `550 5.7.1 Sending from domain … is not allowed`; domínio demo → `554 … Demo domains can only be used to send emails to account owner` — nos dois casos **sem exceção** e sem `messageId`. Por isso o produto exige três sinais para gravar `SENT` (id real + nada rejeitado + resposta 2xx). Diagnóstico rápido: `Notifications.status`/`reason` contam o que o servidor respondeu.

**Diagnóstico (SQL no container do TENANT — túnel da §4):**

```sql
-- pipeline de detecção
SELECT STATUS, COUNT(*) FROM <schema>.MAV_CONTEXT_FINDINGS GROUP BY STATUS;
SELECT COUNT(*) FROM <schema>.MAV_CONTEXT_EVENTS WHERE CLASSIFIEDAT IS NULL;   -- backlog de classificação
-- entregas (a prova do anti-falso-SENT)
SELECT STATUS, DELIVERYID, FINDINGCOUNT, RECIPIENTS, REASON, SENTAT
  FROM <schema>.MAV_CONTEXT_NOTIFICATIONS ORDER BY SENTAT DESC LIMIT 5;
-- kill-switch e destinatários
SELECT * FROM <schema>.MAV_CONTEXT_NOTIFICATIONSETTINGS;
SELECT ADDRESS, ENABLED FROM <schema>.MAV_CONTEXT_NOTIFICATIONTARGETS;
-- ciclo de vida do pack (ADR-0022)
SELECT PACKID, VERSION, LASTSYNCAT, LASTSYNCOUTCOME FROM <schema>.MAV_CONTEXT_CONTENTPACKS;
SELECT VERSIONNO, PUBLISHEDBY, NOTE FROM <schema>.MAV_CONTEXT_RULEVERSIONS ORDER BY PUBLISHEDAT DESC LIMIT 5;
```

Logs do worker: `[classifier] … classified=N matched=M suppressed=K`, `[pack-sync] …`, `[digest] notification=… outcome=…`, `[mail-channel] destino=N veredito=…`.
Erros tipados e causas: [03_Classificacao_e_Notificacao.md](../../api/03_Classificacao_e_Notificacao.md) §8.

## 5.4 Extração de evidência (F6) — Object Store, janitor e diagnóstico

**Ativos (ato do operador, uma vez por subaccount do PROVIDER — o bucket é único e
fica FORA dos containers de tenant, [ADR-0008](../../architecture/adr/ADR-0008-isolamento-object-store-por-prefixo.md)):**

1. Entitlement `objectstore` na subaccount; plano disponível: `cf marketplace | grep -i objectstore`.
2. Instância **`mav-ctx-object-store`**: `cf create-service objectstore <plano> mav-ctx-object-store`.
   O nome é o que o `mta.yaml` referencia — o recurso é `existing-service`, então o **MTA
   não cria nem apaga a instância**: um `--delete-services` futuro levaria junto a evidência
   de todos os tenants (§7.1).
3. Deploy: o binding chega ao `srv` **e** ao `worker` (o executor `EXPORT` e o janitor rodam lá).
   Conferir sem abrir o cockpit:
   `cf env mav-ctx-worker | grep -A6 '"objectstore"'` → `credentials` com
   `bucket`, `host`, `access_key_id`, `secret_access_key`.

> **Sem binding o produto falha ALTO, não pela metade:** `getDownloadUrl` responde
> `objectstore_binding_missing` (500) e o job `EXPORT` termina `FAILED`. É desenho — evidência
> gravada "em lugar nenhum" (ou no bucket errado) é pior que erro visível.

**Chave e prefixo.** Toda chave é `t_<16 hex>/extractions/<extração>/…` (`evidence-part-<n>.xlsx`
ou `corpus.ndjson.gz`). O prefixo é determinístico e não depende de banco:

```bash
node -e "console.log('t_'+require('crypto').createHash('sha256').update('90ea880a-45db-4c36-a2c9-59634e2e9715').digest('hex').slice(0,16))"
```

**Diagnóstico (SQL no container do TENANT — túnel da §4):**

```sql
-- execuções: histórico real, uma linha por pedido (nada sobrescreve nada)
SELECT ID, STATUS, WINDOWFROM, WINDOWTO, EVENTCOUNT, FINDINGCOUNT, XLSXPARTS, XLSXOMITTEDREASON, ERROR
  FROM <schema>.MAV_CONTEXT_EXTRACTIONS ORDER BY CREATEDAT DESC LIMIT 10;
-- objetos da execução (registry-first: PENDING existe ANTES do primeiro byte)
SELECT ARTIFACTTYPE, PART, STATUS, SIZEBYTES, SHA256, EXPIRESAT, OBJECTKEY
  FROM <schema>.MAV_CONTEXT_OBJECTREGISTRY WHERE EXTRACTION_ID = '<id>' ORDER BY ARTIFACTTYPE, PART;
-- prova de isolamento: nenhuma chave sem o prefixo do tenant
SELECT COUNT(*) FROM <schema>.MAV_CONTEXT_OBJECTREGISTRY WHERE OBJECTKEY NOT LIKE 't\_%' ESCAPE '\';
-- trilha de download (append-only) — quem baixou a evidência, e quando
SELECT REGISTRY_ID, EMITTEDAT, EMITTEDBY, TTLSECONDS
  FROM <schema>.MAV_CONTEXT_OBJECTACCESSLOG ORDER BY EMITTEDAT DESC LIMIT 10;
-- consumo do mês (alimentado pelo executor no fecho)
SELECT PERIOD, METRIC, VALUE FROM <schema>.MAV_CONTEXT_CONSUMPTIONCOUNTERS ORDER BY PERIOD DESC;
-- o job por trás da execução (o ID da extração viaja no PAYLOAD)
SELECT ID, STATUS, ATTEMPTS, MAXATTEMPTS, LEASEUNTIL, LASTERROR, PAYLOAD
  FROM <schema>.MAV_CONTEXT_JOBS WHERE KIND = 'EXPORT' ORDER BY MODIFIEDAT DESC LIMIT 5;
```

**Forçar o janitor agora:** `cf restart mav-ctx-worker` — a política `storage-janitor`
roda no primeiro `policyTick` (~5 s após o boot) e depois a cada `WORKER_POLICY_INTERVAL_MS`.
Log: `[janitor] retenção: N/M objeto(s) vencido(s) removido(s)`, `[janitor] reconciliação: …`,
`[janitor] órfão sem registro removido: …`, `[janitor] N extração(ões) sem job vivo marcada(s) FAILED`.

**Extração parada em `RUNNING` bloqueando a fonte** (409 em todo pedido novo daquela fonte):
é job `EXPORT` que morreu por fora do executor — reaper por lease vencida, crash, recycle da
instância. Nada de `UPDATE` à mão: a varredura (d) do janitor marca `FAILED` no primeiro tick
depois de `JANITOR_GRACE_MINUTES` e libera a fonte. Conferir com o SQL de `EXTRACTIONS` acima
(o `ERROR` da linha diz que veio da reconciliação) e com o de `JOBS` (nenhum `EXPORT` vivo).

**Ensaiar a expiração** (é assim que a cadeia B fecha o elo de retenção): encurtar o
`EXPIRESAT` de UM objeto de teste no container do tenant e reiniciar o worker.

```sql
UPDATE <schema>.MAV_CONTEXT_OBJECTREGISTRY
   SET EXPIRESAT = ADD_SECONDS(CURRENT_TIMESTAMP, -60)
 WHERE ID = '<id-do-objeto>';
```

Esperado: `STATUS` = `EXPIRED`, objeto fora do bucket e `getDownloadUrl` respondendo
`410 artifact_expired`. **Nunca apague objeto à mão** — o janitor é o único apagador (L6);
delete manual cria justamente o descompasso registro×bucket que ele existe para não deixar.

**Conferir um objeto no bucket** (não há CLI de S3 no droplet; o SDK já está no `gen/srv`).
Mesmo caminho da §4 — script por stdin do `cf ssh`, rodando no app que tem o binding:

```js
// bucket.js — lista o que existe sob o prefixo de UM tenant e confere um objeto
const { S3Client, ListObjectsV2Command, HeadObjectCommand } = require('@aws-sdk/client-s3');
const c = JSON.parse(process.env.VCAP_SERVICES).objectstore[0].credentials;
const s3 = new S3Client({ region: c.region || 'us-east-1', endpoint: 'https://' + c.host,
  credentials: { accessKeyId: c.access_key_id, secretAccessKey: c.secret_access_key } });
const prefix = process.argv[2];                       // 't_<16 hex>/' — do comando acima
(async () => {
  const out = await s3.send(new ListObjectsV2Command({ Bucket: c.bucket, Prefix: prefix }));
  console.log('KeyCount', out.KeyCount);
  for (const o of out.Contents || []) console.log(o.Size, o.Key);
  if (process.argv[3]) console.log(await s3.send(new HeadObjectCommand({ Bucket: c.bucket, Key: process.argv[3] })));
})().catch((e) => { console.error(e.name, e.$metadata?.httpStatusCode, e.message); process.exit(1); });
```

```bash
cf ssh mav-ctx-worker -c "cat > /home/vcap/app/bucket.js; /home/vcap/deps/0/bin/node /home/vcap/app/bucket.js t_<hash>/" < bucket.js
```

O script vai para `/home/vcap/app/` (e não para `/tmp`, como o `diag.js` da §4) porque o
`require` resolve `node_modules` a partir do diretório do **script**: um `/tmp/bucket.js` não
acharia o `@aws-sdk`. O arquivo morre no próximo restart — o droplet é efêmero.

Leituras: `KeyCount 0` para o prefixo de OUTRO tenant é o comportamento correto (isolamento);
objeto ausente responde `NotFound` / `404`; chave sob o prefixo **sem** linha `PENDING`/`STORED`
no `ObjectRegistry` é órfã e some no sweep seguinte. Contrato completo, erros tipados e knobs
(`EVIDENCE_RETENTION_DAYS`, `XLSX_MAX_ROWS_*`, `EXPORT_*`, `PRESIGNED_TTL_SECONDS`,
`JANITOR_GRACE_MINUTES`): [04_Extracao_e_Evidencia.md](../../api/04_Extracao_e_Evidencia.md) §10/§11.

## 5.5 Retenção das tabelas do tenant — expurgo por janela

O produto tem **dois apagadores, com escopos distintos**: o `storage-janitor` (§5.4) expira os
BYTES no Object Store; a retenção descrita aqui expurga as LINHAS das tabelas do tenant. Ela é
job `RETENTION` da fila única (ADR-0016), nunca `setInterval`: tem claim, lease, teto de runtime,
backoff e linha em `JobRuns`.

**Como funciona:** a política `retention-schedule` roda a cada tick de políticas (600 s por
tenant), enfileira **no máximo 1 sweep por tenant a cada `RETENTION_EVERY_HOURS`** e grava as
janelas resolvidas no `payload` do job. O executor itera o mapa canônico
(`srv/lib/retention.js`, `RETENTION_OWNED`) **nesta ordem, que é invariante**:
`Findings → Notifications → Events → Jobs → ConsumptionCounters`.

### Envs do worker (plataforma)

| Env | Default | O que faz |
|---|---|---|
| `RETENTION_EVERY_HOURS` | `24` | cadência mínima entre sweeps do mesmo tenant |
| `RETENTION_BATCH_SIZE` | `500` | linhas por lote (SELECT + DELETE); o laço repete até esgotar |
| `RETENTION_COUNTERS_MONTHS` | `24` | janela de `ConsumptionCounters` — **knob de plataforma**, não do tenant (é insumo de billing, F8) |

> O registro canônico de parâmetros (`docs/runtime/ENVIRONMENT_PARAMS.md`) é criado por
> `PLAN_CTX_GUARDS_COBERTURA`, que executa por último na onda e mede o conjunto vigente. Até lá,
> **esta seção é o registro** dessas três envs.

### Knobs por tenant (`TenantSettings`)

| Knob | Faixa | Default FREE | Default STANDARD |
|---|---|---|---|
| `RETENTION_JOBS_DAYS` | 7–365 | 30 | 30 |
| `RETENTION_FINDINGS_DAYS` | 30–730 | 180 | 365 |
| `RETENTION_NOTIFICATIONS_DAYS` | 30–730 | 180 | 365 |
| `RETENTION_EVENTS_DAYS` | 0 ou 30–730 | **0 (desligado)** | **0 (desligado)** |
| `ARCHIVE_RETENTION_DAYS` | 30–3650 | **90** | 365 |

Quatro comportamentos que valem conhecer antes de mexer:

- **`RETENTION_EVENTS_DAYS = 0` significa DESLIGADO, e continua sendo o default de propósito.**
  Ligá-lo é seguro desde a F6b, que arquiva o payload cru continuamente e impõe o
  **archive-before-purge fail-closed**: o corte efetivo de cada fonte é
  `min(cutoff do knob, Sources.archiveWatermarkTo)`, e fonte sem arquivo confirmado **não perde
  linha nenhuma** (o sweep avisa no log). Ligado manualmente, o piso efetivo é **30 dias** — folga
  de ~29 dias sobre o fecho do arquivo, que acontece em ~D+1
  ([04_Extracao_e_Evidencia.md §12](../../api/04_Extracao_e_Evidencia.md)).
- **`ARCHIVE_RETENTION_DAYS` é o tier de conformidade** — vida do `ARCHIVE_NDJSON`, item de
  pricing (FREE cai para 90 d). **Nunca é `0`/desligável**: `expiresAt` é obrigatório em todo
  objeto (ADR-0009). O valor vale para objetos **futuros**; mudar o knob não move objeto já gravado.
- **Clamp na LEITURA.** Todo valor lido de `TenantSettings` passa por `clampSetting`: fora da faixa
  vira o limite com WARN, ausente/não-numérico vira o default do tier, tier desconhecido vira
  `FREE` com WARN. Um `999999` gravado por fora **não** desliga a retenção.
- **`Wn >= Wf` é forçado.** Se a janela de Notifications ficar menor que a de Findings, ela é
  elevada com WARN: `Notifications.findings` é Composition, e o deep-delete alcançaria achados que
  ainda deveriam viver.

### SQL de conferência (schema do TENANT — §4 para obter as credenciais)

```sql
-- 1. Estado da fila de retenção
SELECT KIND, STATUS, LOCKEDBY, LASTERROR, MODIFIEDAT
  FROM "<schema>".MAV_CONTEXT_JOBS WHERE KIND = 'RETENTION' ORDER BY MODIFIEDAT DESC;

-- 2. Sobrou alguma linha VENCIDA? (deve ser 0 após o sweep)
SELECT COUNT(*) FROM "<schema>".MAV_CONTEXT_JOBS
 WHERE STATUS IN ('COMPLETED','FAILED') AND MODIFIEDAT < ADD_DAYS(CURRENT_UTCTIMESTAMP, -30);
SELECT COUNT(*) FROM "<schema>".MAV_CONTEXT_FINDINGS
 WHERE STATUS IN ('NOTIFIED','SUPPRESSED') AND DETECTEDAT < ADD_DAYS(CURRENT_UTCTIMESTAMP, -180);

-- 3. As linhas PROTEGIDAS continuam lá? (não pode mudar antes/depois)
SELECT COUNT(*) FROM "<schema>".MAV_CONTEXT_JOBS WHERE STATUS = 'QUEUED';

-- 4. Índices vivos no container (esperado: os 3 IDX_MAV_CONTEXT_*)
SELECT INDEX_NAME, TABLE_NAME FROM SYS.INDEXES
-- SYS.INDEXES (e não M_INDEXES: o usuário de runtime do container não a enxerga)
 WHERE SCHEMA_NAME = CURRENT_SCHEMA AND INDEX_NAME LIKE 'IDX_MAV_CONTEXT_%';

-- 5. F6b — até onde cada fonte está COBERTA por arquivo confirmado.
--    NULL = nenhuma janela arquivada ⇒ Events daquela fonte NÃO é expurgado.
SELECT ID, DESTINATIONNAME, ARCHIVEWATERMARKTO FROM "<schema>".MAV_CONTEXT_SOURCES;

-- 6. F6b — staging preso (o RAW esperando janela fechar).
--    Cresce sem parar = o job ARCHIVE não está fechando; ver Jobs KIND='ARCHIVE'.
SELECT SOURCE_ID, COUNT(*) AS LINHAS, MIN(OCCURREDAT) AS MAIS_ANTIGO
  FROM "<schema>".MAV_CONTEXT_RAWSTAGING GROUP BY SOURCE_ID;

-- 7. F6b — os objetos de arquivo no ledger (extraction NULO é o que os separa).
SELECT OBJECTKEY, STATUS, WINDOWFROM, RECORDCOUNT, SIZEBYTES, EXPIRESAT
  FROM "<schema>".MAV_CONTEXT_OBJECTREGISTRY
 WHERE ARTIFACTTYPE = 'ARCHIVE_NDJSON' ORDER BY WINDOWFROM DESC;
```

Log do fecho, no `cf logs mav-ctx-worker`:
`[retention] tenant=<id> removidas N linha(s): {"mav.context.Findings":n, …}`.

### Notas de risco (declaradas, não surpresas)

- **Expurgo de `Events` × janela de idempotência.** `Events` tem unique `(source, nativeEventId,
  payloadHash)`. Um evento expurgado que a fonte re-entregue depois é re-ingerido e nasce com
  `classifiedAt NULL` — ou seja, é **reclassificado**, que é o comportamento correto. O piso de
  30 dias é muitíssimo maior que o lookback do scan (1440 min) + overlap, então o caso é raro por
  construção.
- **`Notifications` anteriores a esta entrega** não têm `createdAt` e, se também não tiverem
  `sentAt`, **nunca são expurgadas**. Resíduo finito, pequeno e declarado — não é defeito.
- **`ConsumptionCounters`**: o período **corrente** nunca entra no lote, mesmo com a env
  adulterada (inclusive negativa, que produziria corte no futuro). Quando a F8 fixar o horizonte
  contábil, ajusta-se `RETENTION_COUNTERS_MONTHS` — sem tocar em código.
- **Um DELETE de pai (`Systems`/`Sources`/`Rules`/`RuleMatrices`) renova `Jobs.modifiedAt`** dos
  jobs terminais que ele anula (guard-rails de CUD). Como `modifiedAt` é a chave temporal de
  `RETENTION_JOBS_DAYS`, aquelas linhas atrasam **no máximo uma janela** para sair. Benigno e
  documentado; o sweep seguinte as alcança.

## 5.6 Tier da assinatura e consumo (F8a)

O plano vive **no container do provider** (`MAV_CONTEXT_PLATFORM_TENANTS.PLAN`), nunca no do assinante — e é ele que decide a cota de fontes e o piso de cadência ([02_Ingestao_e_Fontes.md §10](../../api/02_Ingestao_e_Fontes.md)).

### Conferir o plano vigente

```sql
-- container do PROVIDER (§4 para as credenciais)
SELECT TENANTID, SUBDOMAIN, PLAN, STATUS FROM MAV_CONTEXT_PLATFORM_TENANTS ORDER BY TENANTID;
```

### Upgrade / downgrade — sem reprovisionar

Dois caminhos, mesmo efeito; o código depende só da coluna:

1. **Callback do SaaS Registry** — quando a assinatura muda de plano, o hook do sidecar chama `setPlan`. O campo que carrega o plano é lido por `planoDoCallback` (`mtx/sidecar/lib/lifecycle.js`), que aceita só tiers do catálogo e **nunca inventa** nome; o passo `subscription-payload-keys` do `ProvisioningLog` registra as chaves reais de cada entrega — é ele que confirma se esta landscape manda o plano.
2. **Ato do operador** — `UPDATE` direto, para quando a landscape não oferece múltiplos planos de assinatura:

```sql
UPDATE MAV_CONTEXT_PLATFORM_TENANTS
   SET PLAN = 'STANDARD', MODIFIEDAT = CURRENT_UTCTIMESTAMP, MODIFIEDBY = 'operador'
 WHERE TENANTID = '<zid>';
```

**Nenhum dos dois toca o container do assinante**: sem deploy, sem re-subscribe, sem migração. A mudança passa a valer em até `TENANT_PLAN_TTL_SECONDS` (60 s) — o cache do tier no `srv`. Tiers válidos: `FREE`, `STANDARD` (o código **recusa** qualquer outro em vez de normalizar em silêncio).

### O que conferir quando os limites "não parecem valer"

```sql
-- 1. A assinatura tem linha? (sem linha ⇒ plano DESCONHECIDO ⇒ nenhum limite comercial)
SELECT COUNT(*) FROM MAV_CONTEXT_PLATFORM_TENANTS WHERE TENANTID = '<zid>';

-- 2. Trilha das mudanças de plano
SELECT STEP, DETAIL, "AT" FROM MAV_CONTEXT_PLATFORM_PROVISIONINGLOG
 WHERE TENANT = '<zid>' AND STEP IN ('plan-changed','subscription-payload-keys')
 ORDER BY "AT" DESC;
```

No log do `srv`, o WARN `[tenant-plan] …` diz por que o plano não foi resolvido. **Isso é fail-open deliberado**: plano desconhecido não vira tier gratuito, porque bloquear cliente pagante por indisponibilidade do provider é pior que deixar passar — e o consumo segue medido.

### Consumo do período (schema do TENANT)

```sql
SELECT PERIOD, METRIC, DIMENSION, VALUE FROM "<schema>".MAV_CONTEXT_CONSUMPTIONCOUNTERS
 ORDER BY PERIOD DESC, METRIC, DIMENSION;
-- esperado: jobRuns/<kind>, jobMillis/<kind>, policyRuns/<política>, policyMillis/<política>,
--           channelCalls/PUSH|API, ingestedEvents, storageBytes, auditRecords,
--           notificationsSent, aiTokens, recordDays/<entidade>
```

A **dimensão** é a classe do trabalho (kind do job, nome da política, canal, entidade retida; `''` para métrica sem classe). Quem grava é o flush do módulo `srv/lib/metering/` (a cada `METER_FLUSH_MS`, transação própria por tenant): as fronteiras do worker e dos canais apuram, os executores só **declaram** quantidade. `ingestedEvents` conta evento **novo** (duplicata do overlap não entra) e `auditRecords` conta **uma vez por requisição**, não por registro emitido. São quantidades físicas: peso e conversão em crédito são da tarifa ([06_Credito_e_Consumo.md §2](../../api/06_Credito_e_Consumo.md); [ADR-0021](../../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md), [ADR-0040](../../architecture/adr/ADR-0040-apuracao-de-consumo-nas-fronteiras-de-execucao.md)).

### Renomear linhas legadas (`scanRuns`/`exportRuns` → `jobRuns/<kind>`)

A tarifa 2.0.0 não conhece `scanRuns` nem `exportRuns` (são `jobRuns/SCAN` e `jobRuns/EXPORT`), e não há alias em código: linha legada no container produz WARN `[credit] métrica 'scanRuns' sem peso` a cada extrato e some do débito histórico. Ato do operador, uma vez por container que tinha consumo antes da tarifa v2:

```sql
UPDATE "<schema>".MAV_CONTEXT_CONSUMPTIONCOUNTERS SET METRIC = 'jobRuns', DIMENSION = 'SCAN'   WHERE METRIC = 'scanRuns';
UPDATE "<schema>".MAV_CONTEXT_CONSUMPTIONCOUNTERS SET METRIC = 'jobRuns', DIMENSION = 'EXPORT' WHERE METRIC = 'exportRuns';
SELECT DISTINCT METRIC FROM "<schema>".MAV_CONTEXT_CONSUMPTIONCOUNTERS;   -- sem scanRuns/exportRuns
```

Se já existir a linha `jobRuns/SCAN` do mesmo período (a fronteira já apurou depois do deploy), some antes de renomear: `UPDATE … SET VALUE = VALUE + (SELECT VALUE FROM … WHERE METRIC='scanRuns' AND PERIOD=…) …` e apague a legada — a chave é `(PERIOD, METRIC, DIMENSION)` e o `UPDATE` cego colidiria.

## 5.7 Crédito (F8b) — conceder, conferir e degradação

O crédito vive em dois lugares e **nenhum deles é um saldo gravado**: as concessões em `MAV_CONTEXT_PLATFORM_CREDITGRANTS` (container do **provider**) e o consumo em `ConsumptionCounters` (container do tenant). O saldo é derivado a cada leitura — [06_Credito_e_Consumo.md](../../api/06_Credito_e_Consumo.md).

### Conceder crédito (ato do operador; na F8c, do billing da Store)

```sql
-- container do PROVIDER (§4 para as credenciais). `credits` SEMPRE > 0:
-- correção é concessão nova (BONUS), nunca UPDATE nem valor negativo.
INSERT INTO MAV_CONTEXT_PLATFORM_CREDITGRANTS
  (ID, CREATEDAT, CREATEDBY, MODIFIEDAT, MODIFIEDBY,
   TENANT_TENANTID, KIND, CREDITS, GRANTEDAT, EXPIRESAT, NOTE)
VALUES
  (SYSUUID, CURRENT_UTCTIMESTAMP, 'operador', CURRENT_UTCTIMESTAMP, 'operador',
   '<zid>', 'PACKAGE', 500, CURRENT_UTCTIMESTAMP,
   ADD_MONTHS(CURRENT_UTCTIMESTAMP, 12),          -- pacote vale 12 meses (ADR-0021 d.6)
   'pacote de teste');
-- SUBSCRIPTION usa o fim do ciclo como EXPIRESAT; BONUS a critério.
```

### Conferir

```sql
-- as concessões do tenant (FIFO por expiração é a ordem de consumo)
SELECT ID, KIND, CREDITS, GRANTEDAT, EXPIRESAT, NOTE
  FROM MAV_CONTEXT_PLATFORM_CREDITGRANTS WHERE TENANT_TENANTID = '<zid>' ORDER BY EXPIRESAT;
```

O extrato (`POST /main/getCreditStatement`, ou probe §4.1 — **sempre** `.with(impl)` + `cds.emit('served')`) reflete o INSERT na leitura seguinte, sem deploy. A conta é conferível: `Σ ConsumptionCounters × pesos v1` ([06 §2](../../api/06_Credito_e_Consumo.md)).

### Degradação (e o que ela nunca faz)

> **Paridade srv × worker é por ENV, não por código** (achado da revisão
> adversarial de 2026-09-02): a regra é a MESMA função (`deriveStatus`), mas
> `CREDIT_WARN_PCT`/`CREDIT_DEGRADE_FACTOR` são lidas do ambiente de CADA app
> CF. Hoje nenhuma delas está no `mta.yaml` (defaults compilados valem nos
> dois). **Se um dia forem setadas, setar nos DOIS módulos com o MESMO valor**
> — senão o banner do extrato mente sobre a cadência real.

Saldo ≤ 0 ou `CREDIT_MONTHLY_CAP` do mês atingido ⇒ no tick seguinte do `credit-watch` a **próxima** varredura sai com `scanEveryMinutes × CREDIT_DEGRADE_FACTOR`:

```sql
-- schema do TENANT: o espaçamento aparece no scheduledAt do job QUEUED
SELECT ID, KIND, STATUS, SCHEDULEDAT FROM "<schema>".MAV_CONTEXT_JOBS
 WHERE KIND = 'SCAN' AND STATUS = 'QUEUED' ORDER BY SCHEDULEDAT;
```

**Fonte continua `enabled`, push continua aceito, digest continua saindo** — degradação que "parou" alguma coisa é regressão (TC-CRD-9). Re-conceder volta o fator a 1 no tick seguinte; o fator também **expira sozinho** (TTL de 2 ticks) se o watch parar de rodar.

## 6. Verificação R6 — serviços críticos na região us10 (2026-08-07)

- **Audit Log premium**: plano premium disponível em CF-EU10, CF-EU11 e **CF-US10**
  ([SAP Community/roadmap](https://community.sap.com/t5/technology-q-a/sap-audit-log-service-premium-plan-what-is-the-roadmap-for-dcs/qaq-p/12798748),
  [KBA 3756716](https://userapps.support.sap.com/sap/support/knowledge/en/3756716)).
- **AI Core `extended`** (plano com foundation models — obrigatório para a IA-F*): US East
  entre as regiões de maior disponibilidade de modelos
  ([setup extended plan — SAP-samples](https://github.com/SAP-samples/btp-gen-ai-hub-sdk-samples/blob/main/docs/setup-ai-core-genaihub/1-setup-aicore-extended-service-plan.md),
  [SAP AI Core help](https://help.sap.com/doc/c31b38b32a5d4e07a4488cb0f8bb55d9/CLOUD/en-US/f17fa8568d0448c685f2a0301061a6ee.pdf)).
- **Conferência definitiva (ato do operador, 1 min):** cockpit → Entitlements → procurar
  "Audit Log" (plano `premium`) e "SAP AI Core" (plano `extended`) na lista de planos
  atribuíveis ao subaccount us10-001; registrar o print na virada da IA-F0.
- **A virada da IA-F0 aconteceu em 2026-09-02** — registro melhor que print, tudo medido
  no CLI: o operador atribuiu o entitlement e `cf marketplace` passou a listar `aicore`
  plano `extended` ("features from Generative AI Hub"); instância **`mav-ctx-aicore`** e
  key **`mav-ctx-aicore-key`** criadas (provisionamento em ~40 s; `AI_API_URL =
  https://api.ai.prod.us-east-1.aws.ml.hana.ondemand.com`, auth pela XSUAA da
  subaccount). Probe ponta a ponta na sequência: RG `default` `PROVISIONED`; cenários
  `foundation-models, orchestration, genai-evaluations, genai-optimizations,
  agent-evaluation`; **um deployment de `orchestration` já nasce `RUNNING`** no RG
  default (não foi criado por nós — veio com o plano); `POST {deploymentUrl}/completion`
  com `gpt-4o-mini` → **200, resposta "OK", `usage {prompt 16, completion 2, total 18}`**
  — o shape que o `AiConsumptionCounters` da IA-F0 vai medir. Catálogo com **62 modelos**
  (Anthropic Claude 4.x, GPT-5.x, Gemini 3.x). Charter e desenho:
  [PLAN_CTX_IA_FUNDACAO](../../work/done/PLAN_CTX_IA_FUNDACAO.md).
- **Operação da fundação (IA-F0 entregue):**
  - **Destination `mav-ctx-aicore`** (subaccount do provider, OAuth2ClientCredentials
    com a key `mav-ctx-aicore-key`; URL e tokenServiceURL saem da MESMA key —
    a armadilha de landscape do pitfalls §4.16 é impossível por construção).
    Rotação de credencial: recriar a service key e atualizar a destination —
    sem redeploy.
  - **Resource group por tenant** `ctx-<tenantId>`: nasce best-effort no
    subscribe (log `[ai-rg]` no sidecar) e com garantia na 1ª chamada de IA
    (`[ai] resource group … garantido` no srv); sai no purge do unsubscribe.
    **Marco de cota (ADR-0011 r.3): no tenant nº 35, abrir pedido de aumento
    à SAP (teto padrão 50 RGs)** — conferir com `GET /v2/admin/resourceGroups`.
    RG órfão (purge falhou): remover manualmente pelo mesmo endpoint.
  - **Teto por tenant**: knob `AI_MONTHLY_TOKEN_CAP` (0 = sem teto); estourado
    → `ai_budget_exhausted` 429 sem nenhuma chamada paga. Diagnóstico de
    chamada: `ai_call_failed` carrega o corpo do Orchestration truncado; toda
    chamada boa loga `[ai] operation=… model=… tokens=…`.
  - **E2E opt-in**: `AI_E2E=1 AICORE_KEY="$(cf service-key … )" node
    test/integration/test-ai-e2e.js` — 1 chamada real de poucas dezenas de
    tokens (`copilot.title`, gpt-4o-mini) pela cadeia do produto.

## 7. Segurança operacional

- Service keys de diagnóstico (`ck-*`): apagar após o uso (`cf delete-service-key`); os
  arquivos locais de credencial vivem só no scratchpad da sessão e morrem com ela.
- A systempassword do HANA nunca vai para arquivo/repo; rotação recomendada registrada.
- `cf enable-ssh` fica ligado em DEV por conveniência de diagnóstico; desligar na virada a PRD.

### 7.1 Nomes de recurso do MTA — como a frota foi renomeada (2026-08-09)

**Convenção (decisão do operador):** todo recurso usa o prefixo `mav-ctx-*`. A frota inteira
foi renomeada em 2026-08-09, **in place**, sem recriar nem reprovisionar nada.

**A alavanca:** `cf rename-service` e `cf rename` trocam o nome preservando o GUID. O
deploy service do MTA rastreia por GUID/label, não por nome — **medido**: renomeada a
instância `-auditlog`, o `cf mta mav-context-engine` seguiu listando-a (sob o nome novo,
ainda bindada ao `srv`). Renomear **não** é `delete` + `create`.

Sequência executada (9 objetos, todos com `OK` e reversíveis pelo comando inverso):

```bash
for p in auth db hdi registry destination auditlog; do
  cf rename-service "mav-context-engine-$p" "mav-ctx-$p"; done
for a in srv mtx worker db-platform-deployer; do
  cf rename "mav-context-engine-$a" "mav-ctx-$a"; done
```

Depois: sincronizar o `mta.yaml` (nomes de módulo, `resources` e **todas** as referências em
`requires`, incluindo o `deployed-after`), os dois bindings por nome (`package.json` e
`mtx/sidecar/package.json` → `vcap.name: mav-ctx-hdi`) e só então `mbt build` + `cf deploy`.

**Quatro nomes NÃO seguem a convenção — por impedimento medido, não por esquecimento:**

| Nome | Por que fica |
|---|---|
| `mav-context-engine-hana-free` | O broker `hana-cloud` **recusa** o rename: `Renaming or Updating instance name is not allowed`. Só mudaria por recriação, que destrói todos os containers HDI (provider e tenants). **Efeito colateral da tentativa recusada:** a instância ficou com `last operation = update failed` carregando essa mensagem. Não é falha de start e não tranca nada — o próximo `cf update-service` de religamento (§2) a sobrescreve. Ao ler o semáforo do §2, é `message`/`status` **da operação corrente** que valem, não este resíduo |
| `ID: mav-context-engine` no `mta.yaml` | Não é recurso CF — é a identidade do deployment. Mantê-lo foi o que transformou o rename num **update** do MTA existente; alterá-lo faz o próximo `cf deploy` criar um deployment novo e deixar os 4 apps e as 6 instâncias atuais órfãos. Também governa o nome do `.mtar` e o argumento de `cf undeploy` |
| `MAV-context-engine-cf-dev` / `mav-context-engine-dev` (org / space) | Fora do escopo do produto; o nome do space é o 2º segmento do host das rotas, então mexer nele muda todas as URLs |
| `mav-context-engine-dev` (`xsappname` / `appName`) | O `xsappname` é **imutável** no XSUAA: trocá-lo exige recriar a instância, o que invalida as role collections atribuídas e a identidade da assinatura. É eixo próprio, decidido à parte |

**Cuidado que sobrevive a esta operação:** `mav-ctx-object-store` é `existing-service` de
propósito — o MTA não o cria nem o apaga, e um `cf undeploy --delete-services` não leva
junto a evidência de todos os tenants.

---

## 8. Shell de UI — deploy e federação no Work Zone (F7)

O shell vive em repositório próprio (`mav-context-engine-shell`, [ADR-0002](../../architecture/adr/ADR-0002-apps-ui5-em-shell-separado.md)) e tem ciclo de deploy independente do backend.

### 8.1 Deploy do shell

Build padrão, no próprio repositório. O caminho tem acento (`…\OneDrive - MAV Soluções\…`) e isso derruba o `make` que o `mbt` invoca **quando o `mbt` chamado é o LOCAL** (`node_modules/.bin`, que está sob o caminho acentuado). O `mbt` do **PATH** vive em `AppData/Roaming/npm` — ASCII — e passa direto, sem junção (medido 2026-09-06 e 2026-09-08; `.mtar` de 8,5 MB com os 9 apps). Por isso o comando abaixo é `mbt` cru e **nunca** `npm run build`/`npx mbt`, que resolvem o binário local: [pitfalls §4.15 e §4.15b](../../standards/pitfalls.md). Confirme com `where mbt` se um build falhar em ~1 s com `Error 127`.

```bash
cd "…/mav-context-engine-shell"            # o repositório, direto
mbt build -p=cf > build.log 2>&1; MBT=$?   # exit ANTES de qualquer pipe (pitfalls §4.14)
node tools/check-dist.js; CHK=$?
unzip -p mta_archives/mav-ctx-shell_1.0.0.mtar META-INF/mtad.yaml | grep -c "HTML5Runtime_enabled:"   # ≥1
[ "$MBT" = 0 ] && [ "$CHK" = 0 ] && cf deploy mta_archives/mav-ctx-shell_1.0.0.mtar -f
```

O `.mtar` é persistente: build quebrada deixa o anterior no disco e o `cf deploy` o aceita — confira o timestamp do arquivo **e** o `grep` do descritor antes de deployar.

O build roda `tools/sync-shared.js` antes de tudo: `apps/shared/` é a fonte única dos módulos compartilhados e é copiada para dentro de cada app, porque o `ui5 build` só empacota `webapp/` e os apps ficam isolados no HTML5 Application Repository. As cópias em `apps/*/webapp/shared/` são artefato — não se editam.

**Se o `mbt build` falhar com `artifact not found`:** o `archiveName` do `ui5-deploy.yaml` de algum app não bate com o nome declarado em `build-parameters.requires` do `mta.yaml`. Os dois têm de ser idênticos ao nome do módulo.

### 8.2 Rota por assinante (standalone)

O approuter é multitenant por `TENANT_HOST_PATTERN`, mas a **rota de cada assinante é mapeada à mão em DEV** — não há automação (é decisão registrada: automatizar só com volume que justifique).

```bash
cf map-route mav-ctx-shell cfapps.us10-001.hana.ondemand.com \
  --hostname customer-consumer-subaccount-mav-ctx-shell
```

**A URL SEMPRE carrega o subdomínio do assinante.** Não existe entrada de UI "do provider": o `TENANT_HOST_PATTERN` extrai o subdomínio do host, e sem ele o approuter monta o authorize contra um endereço de XSUAA sem subaccount — o IdP responde *"OpenID provider cannot process the request due to configuration issues"*, que não aponta para a causa. Por isso a rota sem prefixo foi removida do `mta.yaml`: hoje o engano dá 404, que é legível.

Confira com um `curl`: a URL do assinante deve responder **302/303** (redirect de login), nunca 404.

```bash
curl -s -o /dev/null -w '%{http_code}\n' \
  https://customer-consumer-subaccount-mav-ctx-shell.cfapps.us10-001.hana.ondemand.com/
```

### 8.3 Federação no Work Zone do assinante

> **Estado (2026-08-28):** o serving pelo Work Zone **funciona** — o tile abre e o app renderiza no site do assinante. A causa do 404 na forma federada era o **portão `HTML5Runtime_enabled`** do approuter gerenciado (subseção abaixo), fechado com uma linha no `mta.yaml` do shell. O que resta é outro defeito: as chamadas de **dados** dos apps usam caminhos raiz-absolutos (`/odata/…`, `/user-api/…`) e batem na raiz do launchpad — `DT-CTX-WZ-URLS-ABSOLUTAS-01`, frente própria. Dossiê em [incidents/2026-08-14-workzone-federation.md](../incidents/2026-08-14-workzone-federation.md). **A entrada oficial do produto é o approuter customizado (§8.2)**; o Work Zone é conveniência.

#### Destinations de subaccount — duas são geradas, uma é manual

A integração exige **três** destinations, e só duas nascem do deploy:

| Destination | Papel | Origem |
|---|---|---|
| `mav-ctx-cdm` | design-time — de onde o canal lê o `cdm.json` | `mta.yaml` do shell |
| `mavctxengine` (`${solution-id}`) | business service — é o que faz a rota `/<solução>.<app>/…` existir **e** resolver o conteúdo | `mta.yaml` do shell |
| `mav-ctx-runtime-local` | runtime que o Channel Manager referencia | **manual, no cockpit** |

A terceira é manual porque o módulo `com.sap.application.content` só gerencia destination ligada a uma instância de serviço: declará-la ali faz o deploy falhar com `Missing destination property [ServiceInstanceName]`. Criar pelo cockpit (*Connectivity* → *Destinations*):

```
Name             mav-ctx-runtime-local
Type             HTTP
URL              https://<subdomínio-da-subaccount>.launchpad.cfapps.<região>.hana.ondemand.com
ProxyType        Internet
Authentication   NoAuthentication
Additional Properties:
  CEP.HTML5ContentProvider   true
  HTML5.DynamicDestination   true
  HTML5.ForwardAuthToken     true
```

A business service exige **as duas** propriedades, e cada uma falha de um jeito distinto — a diferença é o que identifica o defeito:

| Falta | Sintoma |
|---|---|
| `sap.cloud.service` | **404** — a rota nem existe (o valor é a chave de registro dela) |
| `html5-apps-repo.app_host_id` | **500** `Invalid VCAP credentials for business service: html5-apps-repo part is missing` — a rota existe e falha ao resolver o conteúdo |

**Conferir que o serving está de pé:**

```bash
cf html5-list -d            # tem de listar os 7 apps; tabela vazia = falta uma das duas propriedades
L=https://<subdomínio>.launchpad.cfapps.<região>.hana.ondemand.com
curl -s -o /dev/null -w '%{http_code}\n' $L/mavctxengine.ctxonboarding/manifest.json                          # forma canônica
curl -s -o /dev/null -w '%{http_code}\n' $L/280457e6-869d-4192-9d1c-3b0fb3b26aeb.mavctxengine.ctxonboarding/manifest.json   # forma FEDERADA (a que o FLP usa)
# 200 = a rota RESOLVE (sem sessão o corpo é a página de login, ~840 bytes text/html — não é o manifest)
# 404 na federada = portão HTML5Runtime_enabled fechado (subseção abaixo) · 500 = ver a tabela acima
```

**`curl` sem sessão nunca prova entrega de conteúdo** — toda rota que resolve termina em gate `xsuaa`. O 200 é discriminador de *resolução de rota*; o app abrindo só se prova no navegador (pitfalls §7.0: em 2026-08-23 esse 200 foi lido como "serving ok" e a conclusão saiu invertida).

Mudança em destination leva **minutos** para valer no caminho de resolução de conteúdo (a invalidação da rota é bem mais rápida): medir 500 logo após um deploy não é conclusivo — repetir depois de alguns minutos antes de investigar.

O produto chega ao Work Zone do assinante como **business solution assinada**: o Channel Manager cria um content provider **Local** com *Fetching Type* **Subscribed**, auto-detecta a assinatura e resolve conteúdo e runtime por ela — sem destination, sem export/import e sem Work Zone no provider. Fonte: [HTML5 Business Solutions as Content Providers](https://help.sap.com/docs/cloud-portal-service/sap-cloud-portal-service-on-cloud-foundry/developing-html5-apps-for-cross-subaccount-consumption). O fluxo *Remote* (destinations DT/RT **copiadas** para a subaccount do assinante) é o desenho da SAP para consumo **sem** assinatura; **medido em 2026-08-28: também funciona aqui**, desde que as cópias no assinante estejam certas — a `mav-ctx-runtime-local` com a URL do launchpad **do assinante** (com o subdomínio do provider o iframe cai no XSUAA errado: "refused to connect") e a `mavctxengine` com **as duas** propriedades de business service (só `sap.cloud.service` → 500 na forma canônica). O Channel Manager lê as destinations da **própria** subaccount do assinante, nunca as do provider. Nos dois fluxos o serving do componente depende do portão abaixo.

#### O portão do approuter gerenciado — `HTML5Runtime_enabled`

O FLP carrega o componente pela forma **federada** `/<appHostId>.<solução>.<app>/~<deployId>~/…`. O approuter gerenciado só emite e resolve essa forma para apps que passam num portão (`@sap/approuter`, `lib/utils/html5-repo-utils.js:364-372`): a metadata do app no repositório precisa trazer **`configuration.HTML5Runtime_enabled: true`** ou credenciais `xsuaa`/`identity` embutidas. Sem isso os 7 apps davam **404** nessa forma enquanto o app técnico `fdcCache_*` (isento por `applicationType: technical`) resolvia — o par 404×200 que confundiu a investigação por duas semanas.

A flag vive no **`config` do módulo `mav-ctx-app-content`** do `mta.yaml` do shell (tudo em `config` vira `configuration.<chave>` na metadata). A SAP a documenta na instância do destination service ([sample oficial](https://github.com/SAP-samples/multi-cloud-html5-apps-samples/blob/main/managed-html5-runtime-basic-mta/mta.yaml)) — lá funciona porque instância e apps estão no **mesmo MTA**; aqui a instância é do engine (ADR-0002) e o deployer só estampa o `config` do próprio módulo. Medido: `cf update-service mav-ctx-destination -c '{"HTML5Runtime_enabled": true}'` ficou **inerte** por 9 min (revertido); a flag no app-content abriu o portão **1 min** após o upload, nos dois launchpads.

Conferir depois de qualquer redeploy do conteúdo (a metadata é estampada no upload):

```bash
# com token client_credentials da service key do app-runtime (credentials.uaa) — nunca gravar em disco
GET https://html5-apps-repo-rt.cfapps.<região>.hana.ondemand.com/applications/metadata/?sapCloudService=mavctxengine
# cada app: "configuration": {"HTML5Runtime_enabled": true, …}   · ausente = o build descartou o config
```

#### Pré-requisitos

| Requisito | Onde |
|---|---|
| Trust OIDC com o tenant IAS, campo **Domain** preenchido (`<tenant>.accounts.ondemand.com`), nas duas subaccounts | *Security* → *Trust Configuration* |
| Consumer assinado ao **SAP Build Work Zone, standard edition** — plano de **aplicação** (`standard (Application)`; o plano homônimo de serviço não tem *Create Site*) — com um site criado e marcado **Set as Default** | consumer → *Site Directory* |
| Consumer **assinado** à app SaaS **MAV Context Engine** | consumer → *Instances and Subscriptions* |
| A assinatura carrega as **três** dependências: `destination`, `html5-apps-repo` **app-host** e **app-runtime** | comando abaixo |
| Tenant IAS com a URL do launchpad do consumer nos **Trusted Domains** do próprio IAS (sem ela o login do iframe termina em `…/ui/error/clickjacking`) | console do IAS → *Tenant Settings* |

O campo `Domain` vazio na trust quebra o login de runtime e do Site Manager (`https://default/oauth2/authorize` → `DNS_PROBE_FINISHED_NXDOMAIN`) e derruba a assinatura do Work Zone com `422 "OIDC trust missing"`. Conferir: `btp get security/trust sap.custom --subaccount <id>`; corrigir: `btp update security/trust sap.custom --subaccount <id> --domain <tenant>.accounts.ondemand.com`.

#### Passo 1 — dependências da assinatura

Os presets vivem no `mtx/sidecar/package.json` (`destinations`, `html5-host`, `html5-runtime`) com as instâncias ligadas ao `mav-ctx-mtx` no `mta.yaml`. Conferir o que o provider declara e o que o assinante recebeu:

```bash
# callback do sidecar — esperado: TRÊS xsappnames (destination, app-host, app-runtime)
curl -s -H "Authorization: Bearer $TOKEN" \
  "https://<rota-do-mav-ctx-mtx>/-/cds/saas-provisioning/dependencies"

# prova no tenant do assinante: a credencial do binding emite token no subdomínio dele
# (401 invalid_client = dependência não propagada)
curl -s -X POST "https://<subdomain-do-assinante>.authentication.us10.hana.ondemand.com/oauth/token" \
  -u "<clientid>:<clientsecret da service key do mav-ctx-html5-runtime>" \
  -d grant_type=client_credentials
```

Assinatura defasada → `PATCH {saas_registry_url}/saas-manager/v1/application/tenants/{tenantId}/subscriptions` com body `{}` (service key temporária do `mav-ctx-registry`; job de segundos, não destrutivo — §5.0a). **Nunca desassinar para atualizar dependências** — o unsubscribe leva o container HDI do tenant junto.

#### Passo 2 — canal no Work Zone do assinante

*Site Manager* → **Channel Manager** → **+ New** → **Content Provider**:

| Campo | Valor |
|---|---|
| Content Provider Source | **Local** |
| Title | `MAV Context Engine` |
| ID | `mavctxengine` — conferir: o campo se autopreenche pelo título |
| Fetching Type | **Subscribed** |
| Business Solution | `mav-context-engine-dev` (auto-detectada da assinatura; a lista carrega async — "No solutions available" = fechar e reabrir o diálogo) |
| Runtime Destination | `mav-context-engine-dev` — a **entrada da assinatura**, primeira da lista; não é destination da subaccount |
| Demais campos | defaults |

**Save** e aguardar *Created*. O *Report* do canal deve validar **7/7 apps, 2/2 catálogos, 2/2 grupos, 1/1 papel**.

#### Passo 3 — papéis

Consumer → *Security* → *Role Collections*: atribuir `~mavctxengine_mavctxengine.role.viewer` aos usuários (a role collection é recriada a cada recriação do canal; a atribuição por usuário persiste pelo nome) e, aos mesmos usuários, as role collections do backend (`Viewer`/`Admin`/`TenantAdmin`) — o papel do Work Zone decide o que aparece no launchpad, as do backend decidem o que o produto permite fazer.

#### Passo 4 — atribuir o canal ao site

**Sem este passo o launchpad fica vazio e o intent não resolve, mesmo com o canal validado e o papel atribuído ao usuário.** O conteúdo do site deriva dos papéis atribuídos **ao site**:

*Site Directory* → site → **Role Assignments** → aba **Content Channels** → **Edit** → ligar o toggle do canal `MAV Context Engine` → **Save** (confirmar o diálogo — a operação roda em background). Atribuir o **canal** (e não papéis avulsos) resiste melhor a recriações do canal. Conferir: a aba deve mostrar *Assigned Channels (1)*.

A recriação do canal **derruba esta atribuição** — refazê-la é parte de qualquer recriação.

#### Propagação

Mudança de canal e de dependência leva até ~1 h para refletir no runtime — o managed approuter e o conteúdo do site têm caches próprios do lado SAP, sem invalidação manual. Validar em janela nova, com sessão anônima, antes de concluir regressão.

#### Diagnóstico — Error Log do Site Manager

*Site Manager* → *Settings* → **Error Log** → **Download** (CSV). A ingestão atrasa ~1 h, e o *Correlation ID* de cada linha é o que o suporte SAP pede. Mensagens conhecidas:

| Mensagem no log | Causa |
|---|---|
| `Invalid VCAP credentials for business service: html5-apps-repo` | Assinatura sem a dependência **app-runtime** (Passo 1). Corrigida a dependência, o approuter ainda serve o erro do **cache** por um período — validar em janela nova |
| `Cannot GET /<appHostId>.<solução>.<app>/…` ou 404 em `manifest.json`/`Component-preload.js` com o app técnico `fdcCache_*` respondendo | **Portão `HTML5Runtime_enabled` fechado** (subseção acima): a metadata dos apps não traz a flag. Não é rota ausente — a forma é roteável, o app é que não passa no portão. Conferir na metadata do repositório após o deploy |
| App renderiza e `…launchpad…/user-api/currentUser` e `…launchpad…/odata/v4/main/…` dão **404** | Caminhos **raiz-absolutos** no artefato batem na raiz do launchpad; no Work Zone o app vive sob `/<appHostId>.<solução>.<app>/~token~/` e só caminhos sob esse prefixo passam pelo `xs-app.json` do app. A regra e a verificação executável estão em [ui5-frontend.md §5.6](../../standards/ui5-frontend.md): base do componente via `shared/app-url.js`, `dataSources.uri` relativa e rotas genéricas no `xs-app.json` central; `node tools/check-urls.js` acusa a regressão |

O iframe do app é `<RT>/cp.portal/html5-ui5appruntime.html?fdcInfo=…`. Se o Runtime Destination do canal resolver para o **serviço** `html5-apps-repo-rt`, o iframe morre em **401** (o serviço é só-Bearer; browser não envia token). O RT precisa resolver para um host com **sessão de browser** — na prática, uma destination `NoAuthentication` apontando para `https://<subdomain-do-consumer>.launchpad.cfapps.us10.hana.ondemand.com`.


#### A troca de token do Work Zone — por que o CAP aceita o usuário do assinante

O approuter **gerenciado** não fala com o CAP com o token de login do launchpad: esse token tem a audiência do xsapp do *launchpad* e o `xssec` do backend o recusa (**401**, e o `session-guard` traduz isso em *"Sessão expirada"* — mensagem enganosa: a sessão está viva). O que faz o CAP aceitar é uma **troca de token** (grant jwt-bearer), e ela só acontece quando **três** coisas valem ao mesmo tempo:

1. **`mav-ctx-srv` NÃO pode estar em `config.destinations` do `mav-ctx-app-content`.** A resolução do nome tem 4 níveis (`@sap/approuter lib/middleware/path-rewriter.js:106-109`): env do approuter → endpoints de app-host → `configuration.destinations` da metadata → *placeholder*. **Só o 4º dispara o fluxo SVC**, que é o único que consulta o destination service e troca o token; os três primeiros caem em `ENV_DESTINATION_FLOW` e repassam o token cru.
2. **A metadata do app precisa carregar as service keys** do `mav-ctx-destination` e do `mav-ctx-auth` — elas entram por `mav-ctx-app-content.requires` e viram `configuration['com.sap.service-credentials']`. Sem elas, o lookup do nível 4 é assinado por `getDestinationServiceCredentials()` (`destination-token-handler.js:175-192`), que é a instância de destination **da própria SAP** — e ela nunca enxerga a nossa. Sintoma: 401 que não muda com nenhum tempo de espera.
3. **A destination `mav-ctx-srv` de instância**, declarada em `mav-ctx-destination-content.content.instance`, com `Authentication: OAuth2UserTokenExchange`. Ela viaja para todo assinante pela dependência `destinations` da assinatura.

**Armadilhas do deployer** (medidas em 2026-09-01, uma por deploy): ele recusa `ProxyType`, `Type` e `tokenServiceURLType` com `Property [X] is not editable` — o schema dele é mais estreito que o do destination service (a API aceita os três). Declare só `Name`, `Description`, `URL`, `Authentication`, `ServiceInstanceName`, `ServiceKeyName`. **Nunca** acrescente `HTML5.ForwardAuthToken` junto com autenticação ≠ `NoAuthentication`: `lib/configuration/validators.js:212-215` lança e derruba o request. A `URL` é a **raiz** do srv, sem sufixo — o approuter concatena e a rota já reescreve `/odata/v4/main/X` → `/main/X`.

**A prova de que a role collection é a do CONSUMER** (exigência do produto) não é declarativa — `tokenServiceURLType` sequer é declarável. A troca usa o `ext_attr.zdn`/`app_tid` do token de login (`token-utils.js:201-207`), e isso se **mede**:

```bash
cf logs mav-ctx-srv --recent   # durante uma chamada pelo Work Zone
# esperado: "tenant_subdomain":"<subdomínio do ASSINANTE>"  — nunca o do provider
```

Complemento: o `/user-api/currentUser` **continua** devolvendo os escopos da sessão do launchpad (sem os papéis do produto). Por isso a UI lê papéis do backend, pela function `myScopes()` — o mesmo caminho nas duas superfícies. Conferir: `GET <base>/odata/v4/main/myScopes()` → `{"value":["Viewer","Admin",…]}`.

### 8.4 Diagnóstico rápido

| Sintoma | Onde olhar |
|---|---|
| 404 na URL do assinante | Rota não mapeada — §8.2 |
| App abre em branco | Bootstrap do UI5: o `index.html` usa caminho absoluto `/resources/…`; relativo cairia em `/ctx-*/resources/…` e daria 404 |
| App abre sem dados, 401 no console | No **standalone**: rota `/odata/v4/main` do `xs-app.json` ou XSUAA não compartilhado. No **Work Zone**, 401 com o app já renderizado é o *elo 7* — ver a subseção abaixo |
| Work Zone: app renderiza, dados dão 401 e a tela mostra **"Sessão expirada"** | A sessão está viva; o que falha é a **audiência do token**. Ver *A troca de token do Work Zone*, abaixo |
| Tiles não aparecem no Work Zone | Canal não criado, papel não atribuído, ou cache de propagação (~1 h) — §8.3 passos 2 e 3 e *Propagação* |
| App federado dá 403/404 ao abrir | `"public": true` ausente em algum `manifest.json`, ou `sap.cloud.service` divergente entre apps |
| 404/500 em `manifest.json`/`Component.js` ao abrir o app | Baixar o **Error Log** (§8.3 *Diagnóstico*) e mapear a mensagem — dependência `app-runtime` ausente ou canal *Remote* órfão |
| Intent não resolve (`Failed to resolve navigation target`), sem request de rede | Conteúdo do canal ainda não propagado ao runtime (~1 h), ou papel `~mavctxengine_…` não atribuído ao usuário |
| Login roteia para `https://default/oauth2/authorize` (`DNS_PROBE_FINISHED_NXDOMAIN`) | Campo *Domain* vazio na Trust Configuration da subaccount; afeta runtime e Site Manager por igual |
| Login do iframe termina em `…/ui/error/clickjacking` | URL do launchpad do consumer ausente dos **Trusted Domains do IAS** — §8.3 pré-requisitos |
| Menu *HTML5 Applications* acusa `multiple subaccount level destinations with same sap.cloud.service` | Mais de uma destination de subaccount com o mesmo `sap.cloud.service` — remanescente do fluxo *Remote*; deixar o valor em no máximo uma |
| Botão de ação sumiu para quem deveria vê-lo | `/user-api/currentUser` falhou; o app assume somente leitura por padrão (fail-closed). Não é permissão — quem barra é o backend |
