# PROMPT — Apuração transversal de consumo: fronteiras do worker e dos canais, tarifa v2 por dimensão e ocupação amostrada

**Ref:** [PLAN_CTX_MEDICAO_TRANSVERSAL.md](PLAN_CTX_MEDICAO_TRANSVERSAL.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); [ADR-0040](../../architecture/adr/ADR-0040-apuracao-de-consumo-nas-fronteiras-de-execucao.md) (Aceita em 2026-09-19); implementação de referência do contador: `srv/lib/extract/exporter.js:412-434` (`bumpCounter`); do observador fora do caminho crítico: `srv/service.js:3442-3469`; da política registrada: `srv/connectors/index.js:88` (`credit-watch`); docs: [06_Credito_e_Consumo.md](../../api/06_Credito_e_Consumo.md), [02_Ingestao_e_Fontes.md §10.1](../../api/02_Ingestao_e_Fontes.md), [RUNBOOK_DEV_HANA_FREE.md §3/§4/§5.6](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md).
**Status (2026-09-21):** concluído — ETAPAs 0–12 executadas em 2026-09-19; o elo 6 (tela do `ctx-admin` no DEV) foi confirmado pelo operador em 2026-09-21 e a `DT-VALIDATION-RUNTIME-PENDING-16` fechou ([RESOLVIDA §57](DIVIDA_TECNICA_RESOLVIDA.md)). Par arquivado em `docs/work/done/`.
**Pré-requisito:** [PLAN_CTX_CREDITO_CONSUMO](PLAN_CTX_CREDITO_CONSUMO.md) (tarifa v1, `credit.js`, TC-CRD-10) e a porta push da F4b (`srv/connectors/push.js`, executor `INGEST`) integrados na main — conferidos na ETAPA 0.
**Resultado:** para um tenant que rodou 1 SCAN, 1 INGEST de 3 eventos novos, 1 DIGEST com 2 e-mails e 1 tick de políticas, `POST /main/getCreditStatement` devolve `lines[]` com `dimension`, `weight` e `per` por linha (`jobRuns/SCAN`, `jobMillis/SCAN`, `jobMillis/INGEST`, `ingestedEvents`, `notificationsSent`) e `included[]` com `jobRuns/INGEST`, `jobRuns/DIGEST` e `policyRuns/<cada política>`, conferíveis contra `SELECT period, metric, dimension, value FROM MAV_CONTEXT_CONSUMPTIONCOUNTERS`; `POST /ingest/em/<sub>/<src>` aceito soma `channelCalls/PUSH +1` e requisição OData com token client-credentials soma `channelCalls/API +1` (humano: nada); após o tick diário, `recordDays/<Entidade>` = `COUNT(*)` de cada entidade retida, uma vez por dia; `grep -rn "bumpCounter(" srv/ | grep -v srv/lib/metering/` → 0; TC-CRD-10 reprova nomeando kind/política/canal registrado sem entrada na tarifa e entrada sem classe; o `ctx-admin` rotula por (métrica, dimensão), mostra a coluna "Regra" e a seção "Incluído na assinatura".

Categoria: **CRÍTICO** — toca o worker (`runJob`/`policyTick`), persistência em transação própria por tenant, chave primária de entidade com linhas e o contrato `getCreditStatement` entre serviço e app. A seção `ATALHO DE VALIDAÇÃO PROFUNDA` fica ao final.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; a referência estrutural do contador é `srv/lib/extract/exporter.js:412-434` (SELECT → INSERT com catch de UNIQUE → UPDATE condicional por `value`); do emissor fora do caminho crítico, `srv/service.js:3452-3468` (`setImmediate` + `cds.tx({ tenant })` própria); da política, `srv/connectors/index.js:88`; do leitor estrito de env, `srv/lib/destinations.js:64` (`readPositiveIntEnv`); do teste com `withTenant` injetado, `test/integration/test-worker-lifecycle.js:194` (`createLoop({...})`).
2. **Zero breaking changes** — `getCreditStatement` continua devolvendo todos os campos de hoje; `lines` continua presente (ganha `dimension`, `weight`, `per`); `debitOf(metric, units)` sem terceiro argumento continua válido (dimensão `''`); `RETENTION_COUNTERS_MONTHS` e as métricas v1 `ingestedEvents`, `storageBytes`, `auditRecords`, `aiTokens` mantêm nome e peso. `scanRuns`/`exportRuns` deixam de existir na tarifa por decisão do PLAN §3.4 (linhas legadas são renomeadas por SQL na ETAPA 11 — nunca alias em código). Kill-switch: `METER_FLUSH_MS` não desliga a apuração; a fronteira que falha avisa e não derruba o trabalho (r.7).
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em 2026-09-19 sobre `ea86d45`; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, tabela de banco, módulo `require()`ado, env var ou recurso externo citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código. As duas medições de contrato da P8 (chave nova com linhas no HDI; `system-user` com token client-credentials real) são gates da ETAPA 0 e decidem entre o caminho principal e o fallback já fixado no PLAN (§2, R2).
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — `cds.on('served')` para instalar `before('*')` num serviço já servido e `res.on('finish')` do `http.ServerResponse` são padrões já provados no repo (`srv/service.js:3442`; `srv/connectors/push.js:184`). `req.on('succeeded', …)` do CAP **não** tem precedente neste repo: a ETAPA 5 faz o smoke descartável antes de entrar em `channel.odata`.
7. **Contrato de retorno de lib externa** — (a) `@sap/cds@10.0.5`, `node_modules/@sap/cds/lib/srv/middlewares/auth/jwt-auth.js:70-73`:
   ```js
   if (payload.grant_type in { client_credentials: 1, client_x509: 1 }) {
     id = 'system'
     roles['system-user'] = 1
     if (tokenInfo.getClientId() === credentials.clientid) roles['internal-user'] = 1
   ```
   É isso que `req.user.is('system-user')` lê na fronteira de canal — a ETAPA 0.4 confirma com token real. (b) `db.run(UPDATE…)` devolve o número de linhas afetadas por adaptador; o repo já o normaliza em `affectedRows` (`srv/lib/extract/exporter.js`, usado em `:430`) — `bumpCounter` movida mantém essa chamada, nunca `r?.changes` cru. (c) Violação de UNIQUE: SQLite `errcode` 1555/2067, HANA `code` 301 — `isUniqueViolation` (`srv/lib/errors.js:297-303`); o INSERT arbitral de `UsageSamples` usa só ela.
8. **`emit` é síncrono e sem I/O; o único escritor de `ConsumptionCounters` é `srv/lib/metering/`.** Nenhum executor, política ou handler chama `bumpCounter` nem faz `INSERT`/`UPDATE` em `ConsumptionCounters` (TC-MET-10 é proibitivo). A fronteira apura **só** `completed`, **depois** de `queue.complete` ter comitado, e nunca dentro de `withTenant` do trabalho apurado.
9. **Quantidade declarada viaja no retorno do executor** (`{ usage: {...} }`), nunca por chamada de contador. Chave fora da tarifa é WARN nominal e descarte — nunca preço inventado.
10. **Uma bateria por vez** — nunca `npm test` concorrendo com `npm run lint` do shell; a ETAPA 11 roda as baterias em sequência.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada** — validação runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador. Ambiente genuinamente indisponível (sem login/credencial/dados) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador — nunca "smoke pendente — checks listados"; o par não é arquivado com ela aberta.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

Hoje cinco call sites explícitos somam contador (`scan.js:296-298`, `exporter.js:681-682`, `archive.js:484`, `service.js:3458-3463`, `ai/metering.js:113-115`), todos via `bumpCounter`, que mora no exporter. O executor `INGEST` (`srv/connectors/ingest.js:83-124`) insere eventos e não soma nada. `runJob` (`srv/worker/loop.js:101-200`) já mede duração e só loga (`:173`); `policyTick` (`:265-285`) executa as 8 políticas sem contagem; o webhook push responde 202 (`push.js:251`) sem apurar a chamada. `ConsumptionCounters` tem chave `(period, metric)` (`db/schema.cds:939-951`); a tarifa é v1 com 6 métricas (`credit-weights.js:33-40`); o extrato monta `lines` por `Object.keys(WEIGHTS)` (`credit.js:180-183`); TC-CRD-10 faz scrape de `metric: '…'` em 4 arquivos (`test-credit.js:199-212`). O `ctx-admin` já lê `weight`/`per` quando existem (`Admin.controller.js:320-334`, coluna `colLineRule` escondida por `hasRules`) e rotula por `metric.<nome>` (`:645-647`).

A entrega leva a apuração para as três fronteiras (job, política, canal) com um módulo único `srv/lib/metering/`, acrescenta `dimension` ao contador, sobe a tarifa para 2.0.0 e faz o extrato e o app mostrarem cobrado × incluído. As especificações estão no PLAN §4 (código antes/depois), §5 (testes) e §9 (app).

---

## ETAPA 0 — Re-validação de premissas e medições de contrato (Complexidade: Média — bloqueador)

**Arquivos:** somente leitura, exceto os dois probes versionados (0.3, 0.4) e o anexo `docs/work/anexos/PLAN_CTX_MEDICAO_TRANSVERSAL/`.

PLAN e PROMPT redigidos em 2026-09-19. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisitos integrados na main

```bash
grep -n "async function bumpCounter" srv/lib/extract/exporter.js          # 412
git log --oneline -1 -- srv/lib/extract/exporter.js
git diff HEAD -- srv/lib/extract/exporter.js srv/lib/credit.js srv/lib/credit-weights.js srv/worker/loop.js srv/connectors/push.js | grep -q . && echo "WORKING TREE DIVERGE DE HEAD"
git blame -L412,434 srv/lib/extract/exporter.js | grep -c "00000000"        # 0
grep -n "kind: 'INGEST'" srv/connectors/push.js                              # 236
git blame -L184,258 srv/connectors/push.js | grep -c "00000000"              # 0
```

- Se (1) não casa: **ABORTAR** — a premissa do PLAN caiu.
- Working tree divergindo ou `00000000` em qualquer `blame`: pré-requisito ausente na main — prosseguir com warning e registrar `DT-GIT-PREREQ-MEDICAO` (Alta) na tabela de findings.

### 0.2 Ancoragem no alvo — cada recurso citado pelo PROMPT

- [ ] `ls srv/lib/metering` → **não existe** (é novo); `grep -rn "metering.emit\|require('./metering')\|lib/metering" srv/ | wc -l` → **0**.
- [ ] `grep -n "entity ConsumptionCounters" db/schema.cds` → 939; `grep -c "key dimension" db/schema.cds` → **0**; `grep -c "entity UsageSamples" db/schema.cds` → **0**.
- [ ] `grep -n "bumpCounter(" srv/connectors/scan.js srv/connectors/archive.js srv/lib/extract/exporter.js srv/lib/ai/metering.js srv/service.js` → 7 linhas (296, 298, 484, 412, 681, 682, 113, 3458 — a definição e 7 chamadas).
- [ ] `grep -n "async function runJob\|async function policyTick\|queue.complete\|outcome: 'completed'" srv/worker/loop.js` → 101, 265, 168, 174.
- [ ] `grep -n "function registeredKinds\|function all" srv/worker/executors.js srv/worker/policies.js` → `executors.js:46`, `policies.js:28`.
- [ ] `grep -n "const shutdown\|process.on('SIGTERM'" srv/worker/index.js` → 207, 228; `grep -n "cds.on('bootstrap'" srv/server.js` → 22, 26.
- [ ] `grep -n "function mountEmWebhook\|res.status(202)" srv/connectors/push.js` → 161, 251; `grep -c "res.locals" srv/connectors/push.js` → **0**.
- [ ] `grep -n "RETENTION_OWNED = \|'mav.context.ConsumptionCounters': {" srv/lib/retention.js` → 99, 253; `grep -c "UsageSamples" srv/lib/retention.js` → **0**.
- [ ] `grep -n "WEIGHTS_VERSION = '1.0.0'\|^function debitOf\|^function groupOf" srv/lib/credit-weights.js` → 25, 47, 56; `grep -c "byDimension" srv/lib/credit-weights.js` → **0**.
- [ ] `grep -n "^function monthlyDebitsFrom\|^async function statement\|const lines = Object.keys(WEIGHTS)" srv/lib/credit.js` → 145, 166, 180.
- [ ] `grep -n "type CreditLine\|type CreditStatement\|lines          : array of CreditLine" srv/service.cds` → 805, 818, 829; `grep -c "included\|dimension\|weight  :" srv/service.cds` → **0**.
- [ ] `grep -n "this.on('getCreditStatement'\|columns('period', 'metric', 'value')" srv/service.js` → 1788, 1792; `grep -n "cds.once('served'" srv/service.js` → 3442.
- [ ] `grep -n "^async function record\|metric: 'aiTokens'" srv/lib/ai/metering.js` → 66, 114.
- [ ] `grep -n "policies.register('credit-watch'" srv/connectors/index.js` → 88; `grep -c "usage-sampler" srv/connectors/index.js` → **0**.
- [ ] `grep -n "function readPositiveIntEnv" srv/lib/destinations.js` → 64; `grep -n "^function isUniqueViolation" srv/lib/errors.js` → 297.
- [ ] `grep -n "TC-CRD-10" test/lib/test-credit.js` → 199; `ls test/lib/test-metering.js` → **não existe**.
- [ ] `grep -n "METER_FLUSH_MS" docs/runtime/ENVIRONMENT_PARAMS.md srv/ -r` → **0**.
- [ ] `grep -n "^## 2\. Pesos v1\|^## 3\. O extrato" docs/api/06_Credito_e_Consumo.md` → 29, 44; `grep -n "^### 10.1" docs/api/02_Ingestao_e_Fontes.md` → 228; `grep -n "^### 2\. Conferência manual" docs/api/requests/credito.http` → 21.
- [ ] Shell: `grep -n "_ruleText: function\|_metricLabel: function\|hasRules: bHasRules" ../mav-context-engine-shell/apps/ctx-admin/webapp/controller/Admin.controller.js` → 320, 645, 310; `grep -n 'id="colLineRule"' ../mav-context-engine-shell/apps/ctx-admin/webapp/view/Admin.view.xml` → 321; `grep -c "^metric\.\|^dimension\.\|^section.included" ../mav-context-engine-shell/apps/ctx-admin/webapp/i18n/i18n.properties` → 6 (só as 6 `metric.*` de hoje).
- [ ] `node -p "require('@sap/cds/package.json').version"` → `10.0.5`; `sed -n '70,73p' node_modules/@sap/cds/lib/srv/middlewares/auth/jwt-auth.js` → o trecho da Diretiva 7(a).

### 0.3 Medição de contrato (P8-a): a chave nova em tabela com linhas — HDI

Container **descartável** no espaço do DEV, nunca o container do provider nem o de um tenant: mesmo plugin `hdbtable` e mesma versão de `@sap/hdi-deploy` que o `cds-mtx upgrade` usa (roda dentro do droplet do `mav-ctx-mtx`).

1. Versionar `scripts/probe-medicao-hdi-chave.js` (instrumento de prova é entrega, nunca rascunho — molde `scripts/probe-afinidade-runtime.js`): recebe em `PROBE_VCAP` um `VCAP_SERVICES` contendo **só** a service key do container descartável (recusa se `name` não contiver `probe`); faz deploy da tabela `mav_context_ConsumptionCounters` com a chave v1 (`period, metric`), insere 3 linhas, faz deploy da v2 (`period, metric, dimension NVARCHAR(40) NOT NULL DEFAULT ''` + `mav_context_UsageSamples`), lê `SYS.CONSTRAINTS` (PK antes/depois) e as linhas depois; testa que o 2º `INSERT` de `UsageSamples` do mesmo dia colide. Os dois `.hdbtable` são gerados por `npx cds compile <schema mínimo> --to hana` e embutidos no probe como string, com o `.hdiconfig` copiado de `db/src/.hdiconfig`.
2. Sequência no DEV (operador logado; `cf target` no espaço `mav-context-engine-dev`):
   ```bash
   cf create-service hana hdi-shared mav-ctx-probe-hdi && cf create-service-key mav-ctx-probe-hdi probe
   KEY=$(cf service-key mav-ctx-probe-hdi probe | sed '1,2d')
   VCAP=$(node -e "const k=JSON.parse(process.argv[1]);console.log(JSON.stringify({hana:[{name:'mav-ctx-probe-hdi',label:'hana',plan:'hdi-shared',tags:['hana'],credentials:k.credentials||k}]}))" "$KEY")
   cat scripts/probe-medicao-hdi-chave.js | cf ssh mav-ctx-mtx -c "cat > /tmp/probe.js && PROBE_VCAP='$VCAP' /home/vcap/deps/0/bin/node /tmp/probe.js"
   cf delete-service-key -f mav-ctx-probe-hdi probe && cf delete-service -f mav-ctx-probe-hdi
   ```
   Saída integral em `docs/work/anexos/PLAN_CTX_MEDICAO_TRANSVERSAL/etapa0-hdi-chave.txt` (+ `exit=<código>`); a service key nunca é gravada em disco.
3. **Decisão registrada aqui, lida pelas etapas seguintes** — *medido em 2026-09-19: `OK — o HDI migrou…` (shadow table migration com cópia dos dados) → **caminho principal**; detalhe em F6:*
   - `OK — o HDI migrou…` (PK depois = `period,metric,dimension`, 3 linhas com `dimension=''`) → **caminho principal**: ETAPA 1 altera `ConsumptionCounters` como no PLAN §2.
   - `FALHA — o HDI recusou…` → **fallback do PLAN §2**: a ETAPA 1 cria `UsageCounters` (mesmos campos, com `dimension`) e deixa `ConsumptionCounters` intocada; `counters.js` escreve em `UsageCounters`; `readCounters` (ETAPA 7) lê as duas por união (`ConsumptionCounters` com `dimension: ''`); `UsageCounters` entra em `RETENTION_OWNED` com a mesma entrada de `ConsumptionCounters`. O finding nomeia a mensagem exata do HDI.

### 0.4 Medição de contrato (P8-b): `req.user.is('system-user')` com token client-credentials real

1. Versionar `scripts/probe-medicao-system-user.js`: dentro do droplet do `mav-ctx-srv` (`CDS_ENV=production`), lê `cds.env.requires.auth.credentials`, cunha um token `grant_type=client_credentials` em `<url>/oauth/token` com o próprio clientid/clientsecret da instância vinculada, constrói o `securityContext` por `createSecurityContext` do `xssec` do CAP e passa pela **mesma** fábrica `jwt-auth.js#_get_user_factory(credentials, xsappname, kind)`; imprime `medida: user.id=… is('system-user')=… is('internal-user')=… grant_type=…` e o status de `GET http://localhost:8080/main/$metadata` com o token. Nada é gravado.
   ```bash
   cat scripts/probe-medicao-system-user.js | cf ssh mav-ctx-srv -c "cat > /tmp/probe.js && cd /home/vcap/app && CDS_ENV=production NODE_ENV=production /home/vcap/deps/0/bin/node /tmp/probe.js"
   ```
   Saída em `docs/work/anexos/PLAN_CTX_MEDICAO_TRANSVERSAL/etapa0-system-user.txt`.
2. **Decisão registrada aqui** — *medido em 2026-09-19: `is('system-user')=true`, `$metadata → 403` (autenticado, sem papel) → **caminho principal**; detalhe em F5:* `is('system-user')=true` e `$metadata` autenticado (≠ 401) → `channel.odata` usa `req.user.is('system-user')` (PLAN §3.6). Caso contrário → **fallback R2**: `channel.odata` decide por `req.user.authInfo?.token?.getGrantType?.() === 'client_credentials'` (o `authInfo` é o `securityContext` que a fábrica anexa — `jwt-auth.js:84`), e TC-MET-8 dubla esse caminho.

### 0.5 Linha de base das baterias

```bash
NO_COLOR=1 npm test > docs/work/anexos/PLAN_CTX_MEDICAO_TRANSVERSAL/baseline-backend-test.txt 2>&1; echo "exit=$?" >> docs/work/anexos/PLAN_CTX_MEDICAO_TRANSVERSAL/baseline-backend-test.txt
npm run lint > …/baseline-backend-lint.txt 2>&1; echo "exit=$?" >> …
npm run lint:docs > …/baseline-backend-lint-docs.txt 2>&1; echo "exit=$?" >> …
( cd ../mav-context-engine-shell && npm run lint > ../mav-context-engine/docs/work/anexos/PLAN_CTX_MEDICAO_TRANSVERSAL/baseline-shell-lint.txt 2>&1; echo "exit=$?" >> … )
```

`README.txt` do anexo abre pelo objetivo do PLAN (docs/work/README.md §5). Se `lint:docs` já estiver vermelho por `gen-openapi --check` em `ai-assist.v1.json`/`main.v1.json` (estado medido em 2026-09-19 sobre `ea86d45`): registrar como finding de linha de base, **não** corrigir aqui — a ETAPA 9 regenera os dois contratos.

Divergência em qualquer grep de 0.2 → **PARAR**.

**Runtime:** as medições 0.3 e 0.4 são runtime real (DEV) e registram saída verbatim; o restante é leitura.

---

## ETAPA 1 — Schema e retenção (Complexidade: Baixa)

**Arquivos:** `db/schema.cds`, `srv/lib/retention.js`.

### 1.1 `db/schema.cds:939-951` — `dimension` na chave (ou o fallback da 0.3)

```cds
// ANTES
entity ConsumptionCounters {
  key period : String(7);      // 'YYYY-MM'
  // … comentário das métricas vigentes …
  key metric : String(30);
      value  : Integer64 not null default 0;
}
// DEPOIS — bloco do PLAN §2 (comentário incluído): `dimension` como 3ª chave,
// `not null default ''`; o comentário das métricas vigentes passa a dizer que
// a classe (kind/política/canal/entidade) é DIMENSÃO e que o único escritor é
// `srv/lib/metering/`. Em seguida, a entidade `UsageSamples { key day : String(10); sampledAt : Timestamp not null; }`
// com o comentário do PLAN §2 (a UNIQUE arbitra a amostra diária).
```

Fallback (0.3 = FALHA): `ConsumptionCounters` intocada; `entity UsageCounters` com os 4 campos e o mesmo comentário; `UsageSamples` igual.

### 1.2 `srv/lib/retention.js:253-258` — `UsageSamples` (e `UsageCounters`, no fallback) em `RETENTION_OWNED`

Entrada logo após `'mav.context.AiConsumptionCounters'` (`:264-269`): `{ key: 'day', unit: 'months', env: 'RETENTION_COUNTERS_MONTHS', bulk: true }`, com o comentário do PLAN §2 sobre a comparação lexicográfica `'YYYY-MM-DD'` × cutoff `'YYYY-MM'`.

### Validação da Etapa 1

**Estática:**

- [ ] `grep -c "key dimension" db/schema.cds` → 1 (ou `grep -c "entity UsageCounters"` → 1 no fallback); `grep -c "entity UsageSamples" db/schema.cds` → 1
- [ ] `grep -n "mav.context.UsageSamples" srv/lib/retention.js` → 1 entrada com `key: 'day'`
- [ ] `npx cds compile db/schema.cds --to sql | grep -A6 "mav_context_ConsumptionCounters"` → `PRIMARY KEY(period, metric, dimension)`
- [ ] `node test/lib/test-referential-map.js` → exit 0 (entidade sem association não pede decisão)

**Runtime:** `node test/lib/test-retention.js` → `0 fail`, exit 0 (o executor itera `RETENTION_OWNED`; a entrada nova é exercitada na varredura em SQLite).

---

## ETAPA 2 — O módulo de apuração e a primitiva movida (Complexidade: Média)

**Arquivos:** `srv/lib/metering/index.js` (novo), `srv/lib/metering/counters.js` (novo), `srv/lib/extract/exporter.js`, `srv/connectors/scan.js`, `srv/connectors/archive.js`, `srv/lib/ai/metering.js`, `srv/service.js`.

### 2.1 `srv/lib/metering/counters.js` — `bumpCounter` movida de `exporter.js:412-434`

Mesma mecânica, três diferenças: chave `{ period, metric, dimension }` no `where` e no `entries` (com `dimension = ''` por default); constante `COUNTERS = 'mav.context.ConsumptionCounters'` (ou `UsageCounters` no fallback da 0.3) declarada aqui; prefixo de log `[metering]`. `affectedRows` e `isUniqueViolation` importados de onde já vivem.

### 2.2 `srv/lib/metering/index.js` — `emit`/`flush`/`start`/`stop`

Snippet completo no PLAN §4.1 — copiar integralmente, inclusive o cabeçalho. `FLUSH_MS = readPositiveIntEnv('METER_FLUSH_MS', 5000)` importado de `../destinations`. Os dois helpers `_reset`/`_pending` são "só para teste" e ganham chamador em `test/lib/test-metering.js` na ETAPA 8 (regra 6 do cap-backend §4).

### 2.3 O exporter deixa de ser dono da primitiva

- `srv/lib/extract/exporter.js`: remover a função `bumpCounter` (`:412-434`) e o nome do `module.exports` (`:716`); as chamadas de `:681-682` ficam **provisoriamente** com `const { bumpCounter } = require('../metering/counters')` — saem na ETAPA 4.
- `srv/connectors/scan.js:32`, `srv/connectors/archive.js:41`, `srv/lib/ai/metering.js:33`, `srv/service.js:42`: o `require` de `bumpCounter` passa a apontar para `./lib/metering/counters` (caminho relativo de cada um). As chamadas em si saem nas ETAPAs 4 e 7; nesta etapa a árvore só precisa continuar verde.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -n "async function bumpCounter" srv/lib/metering/counters.js` → 1; `grep -c "async function bumpCounter" srv/lib/extract/exporter.js` → 0
- [ ] `grep -rn "require(.*extract/exporter').*bumpCounter\|bumpCounter.*require(.*extract/exporter" srv/` → 0
- [ ] `grep -n "^function emit\|^async function flush\|^function start\|^async function stop" srv/lib/metering/index.js` → 4 linhas
- [ ] `node --check srv/lib/metering/index.js srv/lib/metering/counters.js`

**Runtime:** `node -e "const m=require('./srv/lib/metering');console.log(m.emit({tenant:'t1',metric:'jobRuns',dimension:'SCAN',units:1}), m.emit({metric:'x',units:1}), [...m._pending().entries()])"` → `true false [ [ '2026-09 t1 jobRuns SCAN', 1 ] ]` (o período é o mês corrente). `node test/lib/test-extract.js` (ou a suíte do exporter que o runner descobre — `ls test/lib | grep -i export`) → `0 fail`.

---

## ETAPA 3 — Fronteiras do worker e ciclo de vida do módulo (Complexidade: Alta)

**Arquivos:** `srv/worker/loop.js`, `srv/worker/executors.js`, `srv/worker/index.js`.

### 3.1 `srv/worker/loop.js:160-174` — a fronteira de job

Antes/depois exatos no PLAN §4.2: capturar o retorno do `Promise.race` em `resultado` e `execMs`; **depois** do `queue.complete` que devolveu `ok`, emitir `jobRuns/<kind> +1`, `jobMillis/<kind> +execMs` e cada `usage[k]` cuja chave exista em `WEIGHTS` (as outras → `logger.warn('[metering] executor <kind> declarou '<k>' sem tarifa — ignorado')`). Nada é emitido nos ramos `lost` e no `catch`. `metering` e `WEIGHTS` entram por `createLoop({ …, metering = require('../lib/metering'), weights = require('../lib/credit-weights').WEIGHTS })` — injetáveis, para que a suíte prove a fronteira sem banco.

### 3.2 `srv/worker/loop.js:273-282` — a fronteira de política

Cronometrar `fn(db, ctx)`; no sucesso, `metering.emit({ tenant: tenantId, metric: 'policyRuns', dimension: name, units: 1 })` e `policyMillis/<name> +ms`; no `catch`, nada além do WARN existente.

### 3.3 `srv/worker/executors.js:20-24` — contrato do executor

Comentário do registry: `async (job, ctx) => void | { usage?: Record<string, number> }` — lançar sinaliza falha; `usage` é quantidade física por métrica da tarifa, gravada só se o job concluir.

### 3.4 `srv/worker/index.js` — `start()` no boot, `stop()` no shutdown

`metering.start()` logo após `createLoop` (`:85-90`); em `shutdown` (`:207-226`), `await metering.stop()` **antes** de `health.close()` — o flush final é a última escrita do processo, em transação própria.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -n "metering.emit" srv/worker/loop.js` → ≥ 4 (jobRuns, jobMillis, usage, policyRuns/policyMillis)
- [ ] `grep -n "metering.start()\|await metering.stop()" srv/worker/index.js` → 2
- [ ] `grep -n "usage?: Record" srv/worker/executors.js` → 1
- [ ] `node --check srv/worker/loop.js srv/worker/index.js`

**Runtime:** `node test/lib/test-worker-health.js` e `node test/integration/test-worker-lifecycle.js` → `0 fail` (as suítes existentes constroem o loop sem `metering` explícito e o default real precisa ser inofensivo em SQLite). A prova discriminadora da fronteira é TC-MET-1/2/3/5 na ETAPA 8.

---

## ETAPA 4 — Executores declaram `usage`; ninguém soma contador (Complexidade: Média)

**Arquivos:** `srv/connectors/scan.js`, `srv/connectors/ingest.js`, `srv/connectors/archive.js`, `srv/lib/extract/exporter.js`, `srv/lib/notify/digest.js`.

Tabela antes/depois no PLAN §4.3. Regras: o bloco `try { bumpCounter… }` de `scan.js:294-302` some inteiro e o executor termina com `return { usage: { ingestedEvents: inserted } }` (a run é da fronteira); `ingest.js:124` idem; `exporter.js:680-682` vira `return { usage: { storageBytes: out.storageBytes } }` (a run `EXPORT` é da fronteira); `archive.js:484` vira retorno `{ usage: { storageBytes: meter.sizeBytes } }` do executor de arquivamento (localizar o `return` do executor que envolve `:481-498`); `digest.js:491-502`: `deliver` devolve o `verdict.outcome` (`:376`), o executor conta `DELIVERED.includes(outcome)` (`:65`) e termina com `return { usage: { notificationsSent: enviados } }` — o `throw firstError` continua antes do `return` (job falho não declara nada). Remover os `require` provisórios de `bumpCounter` da ETAPA 2.3 nestes arquivos.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -n "return { usage" srv/connectors/scan.js srv/connectors/ingest.js srv/connectors/archive.js srv/lib/extract/exporter.js srv/lib/notify/digest.js` → 5 hits
- [ ] `grep -rn "bumpCounter(" srv/connectors/ srv/lib/extract/ srv/lib/notify/` → 0
- [ ] `node --check` nos 5 arquivos

**Runtime:** `node test/integration/test-scan-pipeline.js` → `0 fail`; `node test/lib/test-push-port.js` → `0 fail`; `node test/lib/test-digest.js` (nome real: `ls test/lib | grep -i digest`) → `0 fail`. Discriminador de `INGEST` é TC-MET-4 (ETAPA 8).

---

## ETAPA 5 — Fronteira de canal (Complexidade: Alta)

**Arquivos:** `srv/lib/metering/channel.js` (novo), `srv/connectors/push.js`, `srv/server.js`.

### 5.1 `channel.js`

Snippet completo no PLAN §4.4 (`CHANNELS = ['PUSH', 'API']`, `express(channel)`, `odata(srv)`). Se a 0.4 mandou o fallback R2, o predicado de `odata` é o do grant type, com comentário citando o anexo `etapa0-system-user.txt`.

### 5.2 Smoke descartável de `req.on('succeeded')` (Diretiva 6)

Antes de ligar em produção: script no scratchpad com `cds.test` (molde `test/integration/test-cud-guardrails.js`) que instala `srv.before('*', (req) => req.on('succeeded', () => marcador.push(req.event)))` e faz um `GET` que sucede e um que falha (404); esperado: `marcador` recebe só o primeiro. Registrar as duas contagens no finding da etapa. Se `req.on('succeeded')` não disparar no CAP 10.0.5 para leituras, usar `srv.after('*', …)` com `req.errors` vazio como predicado — decisão anotada no finding, e `channel.odata` comentado com o motivo.

### 5.3 `srv/connectors/push.js`

- `:197` — logo antes de `const aceito = await deps.tx(...)`: `res.locals.tenant = tenant.tenantId;` (identidade, não contagem).
- `mountEmWebhook(app, overrides)` (`:161`): aceita `overrides.channel` (middleware) e o instala na rota `POST` **antes** de `express.json` (`:184`); default `require('../lib/metering/channel').express('PUSH')`.

### 5.4 `srv/server.js`

```js
// DEPOIS de `cds.on('bootstrap', () => packs.catalog());` (:26)
const metering = require('./lib/metering');
const channel = require('./lib/metering/channel');
cds.on('served', (services) => {
  for (const s of [services.MainService, services.AiAssistService]) if (s) channel.odata(s);
});
cds.on('listening', () => metering.start());
```

### Validação da Etapa 5

**Estática:**

- [ ] `grep -n "res.locals.tenant" srv/connectors/push.js` → 1; `grep -n "overrides.channel" srv/connectors/push.js` → 1
- [ ] `grep -n "channel.odata\|metering.start" srv/server.js` → 2
- [ ] `grep -n "CHANNELS = Object.freeze(\['PUSH', 'API'\])" srv/lib/metering/channel.js` → 1
- [ ] `node --check srv/lib/metering/channel.js srv/connectors/push.js srv/server.js`

**Runtime:** `node test/lib/test-push-port.js` → `0 fail` (a rota com o middleware novo continua respondendo 202/401/422 como antes); smoke da 5.2 com as duas contagens registradas. Discriminadores: TC-MET-7/8 (ETAPA 8) e o elo 4 da cadeia (ETAPA 11).

---

## ETAPA 6 — Ocupação amostrada (Complexidade: Média)

**Arquivos:** `srv/lib/metering/occupancy.js` (novo), `srv/connectors/index.js`.

`occupancy.js`: snippet completo no PLAN §4.5 (`sample(db, ctx, deps)` — INSERT arbitral em `UsageSamples`, `skipped` em UNIQUE, `SELECT count(*)` por entidade de `RETENTION_OWNED`, `emit recordDays/<entidade>`). `connectors/index.js:88` — logo após `credit-watch`: `policies.register('usage-sampler', (db, ctx) => require('../lib/metering/occupancy').sample(db, ctx));`. A leitura de `count(*)` usa a leitura defensiva de caixa (`row?.total ?? row?.TOTAL`) — pitfall §3.1.

### Validação da Etapa 6

**Estática:**

- [ ] `grep -n "usage-sampler" srv/connectors/index.js` → 1
- [ ] `grep -n "isUniqueViolation\|recordDays" srv/lib/metering/occupancy.js` → ≥ 2
- [ ] `node --check srv/lib/metering/occupancy.js`

**Runtime:** `node test/integration/test-worker-lifecycle.js` → `0 fail` (o `registerAll` real inclui a política nova e o tick roda em SQLite). Discriminador: TC-MET-9 (ETAPA 8).

---

## ETAPA 7 — Emissores do serviço, tarifa 2.0.0, extrato por dimensão com `weight`/`per` (Complexidade: Alta)

**Arquivos:** `srv/service.js`, `srv/lib/ai/metering.js`, `srv/lib/credit-weights.js`, `srv/lib/credit.js`, `srv/service.cds`.

### 7.1 Emissores (PLAN §4.6)

- `srv/service.js:3452-3468`: o corpo do `setImmediate` vira `metering.emit({ tenant, metric: 'auditRecords', units: n })` — sem `cds.tx`, sem `bumpCounter`; `setImmediate` e tally permanecem; o `require` provisório de `bumpCounter` sai; `const metering = require('./lib/metering')` no topo.
- `srv/lib/ai/metering.js:112-116`: espelho vira `metering.emit({ tenant, metric: 'aiTokens', units: delta.totalTokens })`; `record` passa a receber `tenant` no objeto de opções e o chamador (`grep -rn "metering.record(\|\.record(db, cds" srv/lib/ai/` para achá-lo) o repassa a partir do `ctx.tenant` que já tem. A linha rica (`AiConsumptionCounters`) não muda.

### 7.2 `srv/lib/credit-weights.js` — tarifa 2.0.0

Snippet completo no PLAN §4.7: `WEIGHTS_VERSION = '2.0.0'`, mapa com `jobRuns`, `jobMillis`, `policyRuns`, `policyMillis`, `channelCalls`, `ingestedEvents`, `storageBytes`, `auditRecords`, `notificationsSent`, `aiTokens`, `recordDays`; `weightOf(metric, dimension = '')`; `debitOf(metric, units, dimension = '')`; `groupOf` inalterado; exportar `weightOf`. O cabeçalho do arquivo ganha o parágrafo "dimensão: peso padrão por métrica, sobrescrita por classe; padrão 0 em `jobRuns` = apurado e não cobrado até a tarifa nomear (TC-CRD-10 obriga)".

### 7.3 `srv/lib/credit.js` — extrato (PLAN §4.8)

- `monthlyDebitsFrom` (`:145-158`): `debitOf(row.metric, row.value, row.dimension ?? '')`.
- `statement` (`:176-183`): acumular unidades por `(metric, dimension)`; `lines` = união de (métrica × dimensões explícitas em `byDimension` com peso > 0, zeradas quando sem contador) e (linhas observadas com peso > 0), cada uma `{ metric, dimension, group, units, credits, weight, per }` com `weight`/`per` de `weightOf(metric, dimension)`; `included` = linhas observadas com peso 0, `credits: 0`, `weight: 0`. Os três `return` (`:194`, `:201`, `:222-229`) passam `lines` **e** `included`.
- `readCounters` em `srv/service.js:1791-1793` e no `watch` (`grep -n "readCounters" srv/lib/credit.js`) projetam também `dimension` (no fallback da 0.3: união das duas entidades, `ConsumptionCounters` com `dimension: ''`).

### 7.4 `srv/service.cds:805-832`

`CreditLine` ganha `dimension : String(40)`, `weight : Decimal(9,4)` e `per : Integer64` (comentários do PLAN §4.8); `CreditStatement` ganha `included : array of CreditLine` após `lines`. Aditivo.

### Validação da Etapa 7

**Estática:**

- [ ] `grep -n "WEIGHTS_VERSION = '2.0.0'" srv/lib/credit-weights.js` → 1; `grep -c "byDimension" srv/lib/credit-weights.js` → ≥ 3; `grep -n "^function weightOf" srv/lib/credit-weights.js` → 1
- [ ] `grep -c "^    dimension : String(40)" srv/service.cds` → 1; `grep -c "^    weight    : Decimal(9,4)" srv/service.cds` → 1; `grep -c "^    per       : Integer64" srv/service.cds` → 1; `grep -n "included       : array of CreditLine" srv/service.cds` → 1
- [ ] `grep -n "included" srv/lib/credit.js` → nos três `return` de `statement`
- [ ] `grep -rn "bumpCounter(" srv/ | grep -v "srv/lib/metering/"` → **0**
- [ ] `npx cds compile srv/ --to json > /dev/null` sem erro; `node --check` nos 4 `.js`

**Runtime:** `node test/lib/test-credit.js` → TC-CRD-3/9/12 verdes com a tarifa v2 (os casos usam `scanRuns` → ajustar as fixtures para `jobRuns`/`SCAN` **sem afrouxar asserção**, registrando no finding); TC-CRD-10 **vermelho é esperado** aqui (a v2 chega na ETAPA 8). `node test/lib/test-ia-fundacao.js` → `0 fail` (espelho `aiTokens`).

---

## ETAPA 8 — Bateria discriminadora TC-MET-1..12, TC-CRD-10 v2 e mutações (Complexidade: Alta)

**Arquivos:** `test/lib/test-metering.js` (novo), `test/lib/test-credit.js`.

Os 12 cenários da tabela do PLAN §5.1, node puro, `withTenant` em memória (molde `test/lib/test-credit.js` para `check(...)` e `test/integration/test-worker-lifecycle.js:194` para `createLoop`). TC-MET-10 é proibitivo (scrape de `srv/` por `bumpCounter(` e `INSERT.into(COUNTERS|'mav.context.ConsumptionCounters'` fora de `srv/lib/metering/`) com autoprova: injetar a string num arquivo temporário de `srv/` reprova.

TC-CRD-10 v2 em `test/lib/test-credit.js:199-212`: (a) `connectors/index.registerAll()` sobre `executors._reset()`/`policies._reset()` → `deepStrictEqual(sorted(registeredKinds()), sorted(keys(WEIGHTS.jobRuns.byDimension)))` e idem para `jobMillis`; (b) `deepStrictEqual(sorted(CHANNELS), sorted(keys(WEIGHTS.channelCalls.byDimension)))`; (c) toda métrica emitida em `srv/` (`metric: '…'` **e** chaves de `usage: {…}`) tem peso; (d) **toda linha** de `lines`/`included` de um `statement()` sobre counters sintéticos traz `weight`/`per` numéricos iguais a `weightOf(metric, dimension)`; autoprova: kind fantasma registrado reprova nomeando-o. A linha de fecho da suíte permanece (guarda `check-harness`).

| # | Mutação (reverter após cada, conferir por hash) | Caso que TEM de falhar |
|---|---|---|
| M-MET-1 | remover o `emit` de `jobRuns` em `runJob` | TC-MET-1 |
| M-MET-2 | emitir `jobRuns` também no ramo `lost` (antes de `return { outcome: 'lost' }`) | TC-MET-2 |
| M-MET-3 | mover os `emit` para ANTES do `queue.complete` | TC-MET-3 (executor que declara e depois lança) |
| M-MET-4 | `ingest.js` devolve `{ usage: { ingestedEvents: events.length } }` (contar recebidos, não inseridos) | TC-MET-4 |
| M-MET-5 | `policyTick` emite também no `catch` | TC-MET-5 |
| M-MET-6 | `flush` não devolve as linhas ao acumulador quando `withTenant` lança | TC-MET-6 |
| M-MET-7 | `channel.express` ignora o status (emite em 4xx) | TC-MET-7 |
| M-MET-8 | `channel.odata` emite sem testar `system-user` | TC-MET-8 |
| M-MET-9 | `sample` engole qualquer erro do INSERT como `skipped` | TC-MET-9 (erro que não é UNIQUE tem de propagar) |
| M-MET-10 | plantar `bumpCounter(` em `srv/connectors/scan.js` | TC-MET-10 |
| M-MET-11 | `flush` abre UMA `withTenant` para todos os tenants | TC-MET-11 |
| M-MET-12 | `statement` põe linha de peso 0 em `lines` | TC-MET-12 |
| M-CRD-10a | remover `INGEST` de `WEIGHTS.jobRuns.byDimension` | TC-CRD-10 |
| M-CRD-10b | `statement` deixa de preencher `per` | TC-CRD-10 (d) |

### Validação da Etapa 8

**Estática:**

- [ ] `grep -c "TC-MET-" test/lib/test-metering.js` → ≥ 12; `grep -n "TC-CRD-10" test/lib/test-credit.js` → 1 caso com as 4 asserções
- [ ] `node scripts/check-harness.js` → OK (linha de fecho e cão de guarda na suíte nova)

**Runtime:**

- [ ] `node test/lib/test-metering.js` → `12 passed, 0 failed`, exit 0; `node test/lib/test-credit.js` → `0 fail`, exit 0
- [ ] Cada mutação da tabela → exit 1 apontando o caso nomeado; arquivo restaurado byte a byte (sha256 antes × depois); saída em `docs/work/anexos/PLAN_CTX_MEDICAO_TRANSVERSAL/etapa8-mutacoes.txt`. Mutação que sobreviver é finding crítico.

---

## ETAPA 9 — Docs de API, registro de parâmetros, coleção de requests, runbook, OpenAPI (Complexidade: Baixa)

**Arquivos:** `docs/api/06_Credito_e_Consumo.md`, `docs/api/02_Ingestao_e_Fontes.md`, `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/api/requests/credito.http`, `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md`, `docs/api/openapi/main.v1.json` (gerado).

- `06_Credito_e_Consumo.md`: §2 vira "Pesos v2 (versão `2.0.0`)" com a tabela do PLAN §3.4 (métrica, dimensão, peso, denominador, por quê) e a regra "dimensão desconhecida cai no padrão da métrica; métrica desconhecida nunca inventa preço"; §3 documenta `lines[]` = `{metric, dimension, group, units, credits, weight, per}` e `included[]` (peso zero, apurado); §1 ganha a linha "Apuração: nas fronteiras (job, política, canal) — ADR-0040"; §6 ganha `METER_FLUSH_MS`.
- `02_Ingestao_e_Fontes.md §10.1`: tabela com as métricas de fronteira (`jobRuns`, `jobMillis`, `policyRuns`, `policyMillis`, `channelCalls`, `notificationsSent`, `recordDays`) e "onde nasce" = a fronteira, não o módulo; `scanRuns`/`exportRuns` saem.
- `ENVIRONMENT_PARAMS.md`: `METER_FLUSH_MS` | `5000` | ms | `srv/lib/metering/index.js:<linha real>` — janela máxima de contagem perdida em crash | `06_Credito_e_Consumo.md §6`. `node scripts/check-env-params.js` confere âncora e leitura estrita.
- `credito.http`: bloco `### 2.` passa a selecionar `dimension`; bloco novo `### 2b. included[] — o que foi apurado e não cobrado` (`POST getCreditStatement` com a nota do que esperar); bloco `### 7. channelCalls/API — token client-credentials` (o `GET` com token técnico + o SQL que mostra `+1`).
- Runbook §5.6 "Consumo do período": SQL passa a listar `DIMENSION`; subseção nova "Renomear linhas legadas (`scanRuns`/`exportRuns` → `jobRuns`)" com o `UPDATE` do PLAN §3.4 e o `SELECT DISTINCT metric` de conferência.
- `npm run gen:openapi` → `docs/api/openapi/main.v1.json` (e `ai-assist.v1.json`, se a linha de base da 0.5 o acusou) regenerados.

### Validação da Etapa 9

**Estática:**

- [ ] `grep -n "METER_FLUSH_MS" docs/runtime/ENVIRONMENT_PARAMS.md srv/lib/metering/index.js` → declaração E call site; `node scripts/check-env-params.js` → OK
- [ ] `grep -n "2.0.0" docs/api/06_Credito_e_Consumo.md` → ≥ 1; `grep -c "scanRuns" docs/api/06_Credito_e_Consumo.md docs/api/02_Ingestao_e_Fontes.md` → só na receita de renomeação (runbook), 0 nos dois docs de API
- [ ] `grep -n "included" docs/api/requests/credito.http` → ≥ 1
- [ ] `node scripts/gen-openapi.js --check` → OK; `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação, registro e coleção; o comportamento é provado nas ETAPAs 8 e 11.

---

## ETAPA 10 — `ctx-admin`: rótulo por (métrica, dimensão), coluna "Regra" e "Incluído na assinatura" (Complexidade: Média)

**Arquivos (shell):** `apps/ctx-admin/webapp/controller/Admin.controller.js`, `apps/ctx-admin/webapp/view/Admin.view.xml`, `apps/ctx-admin/webapp/i18n/i18n.properties`, `apps/ctx-admin/webapp/i18n/i18n_en.properties`, `tools/test-verbos-runtime.js` (caso do admin), `apps/ctx-admin/dist/` (rebuild).

### 10.1 Controller

- `_lineLabel(oLine)` = `_metricLabel(metric)` + (`dimension` ? ` · ` + `_labelOrRaw("dimension." + dimension, dimension)` : ``); `metricLabel` das linhas passa a usá-lo (`:229`).
- `_ruleText` (`:320-334`): antes do `return ""`, se `Number(oLine.weight) === 0 && Number(oLine.per) > 0` → `this._t("ruleIncluded")` ("incluído na assinatura"); `hasRules` fica verdadeiro quando qualquer linha trouxe `per > 0`.
- `_applyStatement`: mapear `o.included || []` para `/statement/included` com a mesma forma das linhas; `/statement/hasIncluded = included.length > 0`. Somas por grupo continuam só sobre `lines`.

### 10.2 View

Abaixo da `linesTable` (`:309-342`), um `Panel` recolhível (`expandable="true" expanded="false"`, `headerText="{i18n>section.included}"`, `visible="{ui>/statement/hasIncluded}"`) com uma tabela irmã (`includedTable`, mesmas colunas menos Créditos, itens `{ui>/statement/included}`), sem `growing` (conjunto limitado pelo registry — norma §17, mesmo comentário da tabela de cima).

### 10.3 i18n (pt e en, paridade)

`metric.jobRuns`, `metric.jobMillis`, `metric.policyRuns`, `metric.policyMillis`, `metric.channelCalls`, `metric.notificationsSent`, `metric.recordDays`; `dimension.SCAN`, `dimension.INGEST`, `dimension.DIGEST`, `dimension.EXPORT`, `dimension.RETENTION`, `dimension.ARCHIVE`, `dimension.PUSH`, `dimension.API`; `unit.*`/`unitOne.*` para as 7 métricas novas (`jobMillis` em `ms`, `recordDays` em `registro-dia`); `section.included`, `ruleIncluded`. `metric.scanRuns`/`metric.exportRuns` e seus `unit.*` saem (a `check-i18n` acusa órfã). Escrever os bundles por script UTF-8 (diretiva herdada dos PROMPTs do shell).

### 10.4 Bancada e build

Caso novo em `tools/test-verbos-runtime.js` no bloco do `ctx-admin`: `_applyStatement` real com um extrato v2 sintético → `lines[0].metricLabel === "Execuções de job · Varredura"`, `ruleText` de uma linha `per=1, weight=1` = "1 cr por execução", de uma linha `weight=0` = "incluído na assinatura", `/statement/hasIncluded === true`; controle negativo sem `included` → `hasIncluded === false`. Em seguida `npm run build` do shell (cadeia `check-mbt` → `mbt build` → `check-dist`).

### Validação da Etapa 10

**Estática:**

- [ ] `grep -c "^metric\.\|^dimension\." apps/ctx-admin/webapp/i18n/i18n.properties` → 19 (11 `metric.*` + 8 `dimension.*` — F12); idem em `i18n_en.properties`
- [ ] `node tools/check-i18n.js && node tools/check-view-integrity.js && node tools/check-modelo-sem-leitor.js && node tools/check-ux.js` → exit 0
- [ ] `grep -nE '\{=.*\b(and|or|not)\b' apps/ctx-admin/webapp/view/Admin.view.xml` → 0

**Runtime:** `node tools/test-verbos-runtime.js` → `… = N caso(s)` com N ≥ 238 e `OK — nenhum caso falhou.`; `node tools/check-dist.js` → OK após o build. A tela em si é o elo 6 da cadeia (ETAPA 11).

---

## ETAPA 11 — Validação consolidada, deploy no DEV e cadeia de observação (Complexidade: Alta)

**Arquivos:** somente execução; saídas em `docs/work/anexos/PLAN_CTX_MEDICAO_TRANSVERSAL/`.

**Runtime (obrigatória, em sequência — Diretiva 10):**

- [ ] `NO_COLOR=1 npm test` → sem FAIL novo contra `baseline-backend-test.txt`; `npm run lint` → exit 0; `npm run lint:docs` → exit 0; `( cd ../mav-context-engine-shell && npm run lint )` → exit 0. Saídas em `final-*.txt` com `exit=`.
- [ ] Deploy (runbook §3): `mbt build && cf deploy mta_archives/mav-context-engine_1.0.0.mtar`; o hook `upgrade-all` roda `cds-mtx upgrade '*'` — capturar em `final-deploy.txt` a linha do upgrade do tenant de teste (é o upgrade REAL da chave, complementar à 0.3). Shell: receita do runbook §8 (`mbt build -p=cf` → `check-dist` → `cf deploy mta_archives/mav-ctx-shell_1.0.0.mtar -f`).
- [ ] Renomear as linhas legadas no container do tenant do DEV (runbook, subseção nova da ETAPA 9): `UPDATE … SET METRIC='jobRuns', DIMENSION='SCAN' WHERE METRIC='scanRuns'` (idem `exportRuns`→`EXPORT`); `SELECT DISTINCT METRIC FROM MAV_CONTEXT_CONSUMPTIONCOUNTERS` → sem `scanRuns`/`exportRuns`.
- [ ] Cadeia §5.2 do PLAN, elos 1–6, saída verbatim em `final-cadeia.txt`:
  1. `POST /ingest/em/<sub>/<src>` com 1 CloudEvent novo → `202 {accepted:1, job}` (receita e credencial: `docs/api/requests/ingestao.http` blocos 10–20).
  2. `cf logs mav-ctx-worker --recent | grep "(INGEST) concluído"` → 1 linha com `Nms`.
  3. `cf logs mav-ctx-worker --recent | grep "\[metering\]"` → sem WARN de flush.
  4. SQL no schema do tenant (runbook §4): `SELECT METRIC, DIMENSION, VALUE FROM MAV_CONTEXT_CONSUMPTIONCOUNTERS WHERE PERIOD='<YYYY-MM>' AND METRIC IN ('ingestedEvents','jobRuns','jobMillis','channelCalls')` → `ingestedEvents/''` +1, `jobRuns/INGEST` +1, `jobMillis/INGEST` +N, `channelCalls/PUSH` +1; e, após um tick de políticas (≤ `WORKER_POLICY_INTERVAL_MS`), `policyRuns/usage-sampler` = 1 e `recordDays/mav.context.Events` = `SELECT COUNT(*) FROM MAV_CONTEXT_EVENTS`.
  5. `POST /main/getCreditStatement` (token de usuário): `lines[]` contém `{metric:'ingestedEvents', units:+1, weight:1, per:100}`; `included[]` contém `jobRuns/INGEST` e `channelCalls/PUSH`. Com token client-credentials (service key temporária do `mav-ctx-auth`, apagada em seguida): `GET /main/Systems?$top=1` → 200 e, após o flush, `channelCalls/API` +1 no SQL do elo 4; a mesma leitura com token de usuário não mexe em `channelCalls`.
  6. UI: `ctx-admin` mostra "Eventos ingeridos" com as unidades e "1 cr a cada 100 eventos" na coluna Regra; a seção "Incluído na assinatura" lista "Execuções de job · Ingestão por push" e "Execuções de política · usage-sampler". Sessão autenticada pela skill `/sessao-dev` quando houver credencial de DEV na conversa (PROMPT_GUIDE §5.4); a renderização é confirmação visual do operador — pendência reduzida, não fórmula vaga.
- [ ] Ambiente indisponível para qualquer elo → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato, output esperado e bloqueador; o par não arquiva.

---

## ETAPA 12 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/debt/DIVIDAS_REPRESADAS.md` (se houver DT represada), `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN associado, `mav-context-engine-shell/docs/work/PLAN_BACKEND_CREDIT_LINE_REGRA.md`, `docs/INDEX.md` (gerado).

### 12.0 Inventário de `PENDENTE-CONSUMIDOR` — nada é herdado (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/ apps/ tools/ mta.yaml` → cada hit listado aqui com a frente dona (hoje: `db/schema.cds:79` IA-F5 e `db/schema.cds:110` F5b — nenhum desta frente).
- [ ] Símbolo novo desta entrega sem consumidor: `node scripts/check-exports-sem-consumidor.js --diff HEAD` → sem saída (`_reset`/`_pending` do metering têm chamador na suíte; `weightOf` tem chamador em `credit.js`).

### 12.1 Dívidas resolvidas/descartadas por este PROMPT

- [ ] `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`: seção `## §50 — Apuração transversal de consumo (PROMPT_CTX_MEDICAO_TRANSVERSAL)` com o marco (contagens de `npm test`, mutações, cadeia observada) e a nota de que o `PLAN_BACKEND_CREDIT_LINE_REGRA` do shell foi absorvido (`weight`/`per` por linha); índice atualizado.
- [ ] Nenhuma DT pré-existente é fechada por desenho (DT-CTX-EXTRATO-CUSTO-POR-OPERACAO-01 fica fora de escopo — PLAN §9.2). Se a execução fechar alguma, usar `/close-dt`.

### 12.2 Dívidas novas residuais criadas por este PROMPT

- [ ] Cada resíduo (ex.: linha de tarifa `MCP`/`A2A` que a paridade obrigará quando o adaptador nascer — **não** é DT, é o gatilho já escrito em `channel.js`) — só o que for dívida real entra nos dois registries no mesmo ato, com origem, arquivo, gatilho e prioridade.

### 12.3 Arquivamento do par (somente com as 3 portas do DoD atravessadas — checklist verde, suíte verde, runtime executado sem `DT-VALIDATION-RUNTIME-PENDING` ativa — e registries sincronizados)

- [ ] `mv docs/work/PROMPT_CTX_MEDICAO_TRANSVERSAL.md docs/work/done/ && mv docs/work/PLAN_CTX_MEDICAO_TRANSVERSAL.md docs/work/done/`; os links relativos do par movido passam a `../` (anexos em `../anexos/`).
- [ ] `grep -rln "work/PROMPT_CTX_MEDICAO_TRANSVERSAL\|work/PLAN_CTX_MEDICAO_TRANSVERSAL" docs/ srv/ test/ | grep -v "/done/"` → corrigir cada hit para `docs/work/done/…`.
- [ ] Shell: `PLAN_BACKEND_CREDIT_LINE_REGRA.md` → `docs/work/done/` do shell (Status já diz "Absorvido").
- [ ] DoD parcial? **NÃO mover** — nota no cabeçalho: `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`
- [ ] Anexos publicados como `.md` (título, parágrafo-resumo, regex entre crases; `README.txt` em dia); `npm run gen:index`.

### Validação da Etapa 12

- [ ] `grep -rn "PENDENTE-CONSUMIDOR(MEDICAO" db/ srv/ mtx/ apps/ tools/` → 0
- [ ] `grep -c "PROMPT_CTX_MEDICAO_TRANSVERSAL" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥ 1
- [ ] Para cada DT nova: `grep -c "DT-<ID>" docs/debt/DIVIDAS_PENDENTES.md` → 1 **e** `grep -c "DT-<ID>" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥ 1
- [ ] `ls docs/work/PROMPT_CTX_MEDICAO_TRANSVERSAL.md` → não existe; `ls docs/work/done/PROMPT_CTX_MEDICAO_TRANSVERSAL.md docs/work/done/PLAN_CTX_MEDICAO_TRANSVERSAL.md` → presentes
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas + medições P8 no DEV (HDI com linhas; `system-user`) + linha de base | Média | probes versionados, anexo |
| 1 | Schema (`dimension` na chave, `UsageSamples`) + retenção | Baixa | `db/schema.cds`, `srv/lib/retention.js` |
| 2 | Módulo `srv/lib/metering/` + `bumpCounter` movida | Média | `srv/lib/metering/*`, `exporter.js` e os 4 importadores |
| 3 | Fronteiras de job e política; start/stop no worker | Alta | `srv/worker/loop.js`, `executors.js`, `index.js` |
| 4 | Executores declaram `usage` | Média | `scan.js`, `ingest.js`, `archive.js`, `exporter.js`, `digest.js` |
| 5 | Fronteira de canal (PUSH/API) + bootstrap | Alta | `channel.js`, `push.js`, `server.js` |
| 6 | Ocupação amostrada (`usage-sampler`) | Média | `occupancy.js`, `connectors/index.js` |
| 7 | Emissores do `srv`; tarifa 2.0.0; extrato com `dimension`/`weight`/`per`/`included`; CDS | Alta | `service.js`, `ai/metering.js`, `credit-weights.js`, `credit.js`, `service.cds` |
| 8 | TC-MET-1..12, TC-CRD-10 v2, 14 mutações | Alta | `test/lib/test-metering.js`, `test-credit.js` |
| 9 | Docs de API, registro de env, coleção, runbook, OpenAPI | Baixa | `docs/` |
| 10 | `ctx-admin`: rótulo composto, Regra, Incluído na assinatura, bancada, build | Média | shell |
| 11 | Baterias, deploy DEV, renomeação legada, cadeia §5.2 | Alta | somente execução + anexo |
| 12 | Sync de registries + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12. A 10 (shell) depende só do contrato da 7 e pode correr antes da 8/9; 5 e 6 são independentes entre si; as demais são sequenciais (2 usa o schema da 1; 3 e 4 usam o módulo da 2; 7 fecha os emissores; 8 exercita 2–7).

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | O grep de 0.2 `grep -rn "metering.emit\|require('./metering')\|lib/metering" srv/` devolveu 1 hit: `srv/lib/ai/orchestration.js:42` (`require('./metering')` — o metering **da IA**, `srv/lib/ai/metering.js`). O padrão era largo; `srv/lib/metering/` não existe (`ls` confirma) | nenhum — e a linha é a âncora do chamador de `record` que a ETAPA 7.1 precisa | Grep reescrito na cabeça: `ls srv/lib/metering` + `grep -rn "lib/metering/" srv/` → 0 |
| F2 | 0 | **Alta** (ambiente) | `npm test` de linha de base: **75 suítes, 44 pass, 30 fail, 1 skip** — as 30 são todas as `cds.test` (integração), com `ERR_UNKNOWN_BUILTIN_MODULE: No such built-in module: node:sqlite` em `@cap-js/sqlite@3.0.2/lib/node-sqlite.js:1`. Node local `v22.12.0`; com `--experimental-sqlite` o módulo carrega mas `DatabaseSync.function` não existe (`dbc.function is not a function`, `SQLiteService.js:40`). O `package.json` declara `engines.node >=20`, mas o plugin exige `node:sqlite` completo (Node ≥ 22.13 / ≥ 23.4) | Sem SQLite não há porta 2 nesta máquina; a linha de base não serve de comparação até o Node ser atualizado (ou o driver `better-sqlite3` ser usado localmente) | Bloqueio de ambiente reportado ao operador; `engines.node` desalinhado com o plugin vira candidato a pitfall/DT na ETAPA 12 |
| F3 | 0 | Média (ambiente) | `npm run lint` do shell (linha de base) para em `check-workspaces`: 9 `apps/*/node_modules` **sombreiam** o `node_modules` da raiz (a própria guarda manda apagá-los e rodar `npm install` na raiz). `eslint .` passou antes disso | As guardas de `check:front` não rodaram; sem linha de base do shell | Reportado ao operador (apagar as 9 pastas é ato sobre a máquina dele) |
| F22 | 12 | Baixa | Os registries de DT já estavam **desalinhados antes desta entrega**: o índice da CONSOLIDADA parava em §26 e o total dizia 62 (`58 + 1 + 3`), mas o corpo tinha 67 cabeçalhos e o §1 da PENDENTES 63 linhas (as §27/§28 do motor agnóstico entraram sem índice nem total) | Uma DT some sem ser resolvida quando as contagens não fecham | §27/§28/§29 no índice; totais reescritos com as contagens reais (**70 = 66 + 1 + 3**), conferidas pelos quatro comandos do próprio arquivo |
| F21 | 11 | Info | **Cadeia §5.2 observada no DEV** (`final-cadeia.txt`): E0 renomeou `2026-08 scanRuns=75`, `2026-09 scanRuns=77`, `2026-09 exportRuns=2` → `jobRuns/SCAN|EXPORT`, `SELECT DISTINCT` sem legadas; E1 lote de 3 → `202 {accepted:3}` e replay `202`; E2 2 jobs `INGEST` `COMPLETED` (log do worker: `concluído em 232ms` e `91ms`), 3 eventos; E3 `ingestedEvents 2329 → 2332`, `jobRuns/INGEST +2`, `jobMillis/INGEST 323`, `channelCalls/PUSH +2`; E4 extrato `2.0.0`, 25 `lines` / 20 `included`, `ingestedEvents` com `weight 1 / per 100`; E5 `channelCalls/API +1` só para `system-user`; E6 o worker real já amostrara `2026-09-20` (`usage-sampler`, 11 entidades; `recordDays/mav.context.Events = 3761`) e a 2ª chamada saiu `skipped` com `sampledAt`. O probe limpou fonte, eventos e jobs | Porta 3 atravessada nos elos 1–5; o elo 6 é visual | `scripts/probe-medicao-runtime.js` versionado; DT-VALIDATION-RUNTIME-PENDING-16 para a tela |
| F20 | 11 | Baixa | `check-exports-sem-consumidor` (em `npm run lint`) acusou 3: `COUNTERS` e `SAMPLES` exportados sem leitor externo, e `UsageSamples.sampledAt` escrita e nunca lida (regra d — invariante 11) | Superfície sem consumidor | `COUNTERS`/`SAMPLES` saíram do `module.exports`; `sampledAt` ganhou o leitor de diagnóstico: quando o INSERT da amostra perde, `sample` devolve `{ skipped, sampledAt }` lendo a linha do dia (quando foi amostrado). Os 4 comentários do corte da retenção deslocaram de novo 2 âncoras de env (`RETENTION_BATCH_SIZE` → `:650`, `RETENTION_COUNTERS_MONTHS` → `:651`) — reancoradas; guarda verde |
| F19 | 11 | Média | **Defeito pré-existente do shell:** `tools/test-shell-home-link.js` (④ ×2) passava 7 argumentos posicionais à fábrica do `base-controller-core`, que tem **6** dependências desde `fe9d44f` (2026-09-14, `MessageToast` saiu do core) — `ShellHomeLink` recebia `{}` e `attach` não era função. A cadeia `check:front` do shell estava vermelha em HEAD por isso | Porta 2 do shell impossível de atravessar | Os dois `factory(...)` passaram a 6 argumentos (o `Link` na posição do `./shell-home-link`). Fora do escopo do PLAN, mas bloqueava a bateria; registrado como correção de instrumento |
| F18 | 11 | Média | **Portabilidade (checkout Windows, `core.autocrlf=true`):** os templates de `srv/ai/prompts/*.md` chegam com CRLF, o prompt renderizado carrega `\r`, e a moldura `CONTEXT:\n\nINHERITED CONTEXT:` deixa de casar — 12 casos de `test-ia-conversa` e 1 de `test-ai-chat-surface` vermelhos; o índice do git tem CRLF nesses arquivos (a normalização local via `sed` apareceu como modificação e foi desfeita) | Em produção o modelo receberia bytes de CR que ninguém escreveu, e o hash do contexto (cache) divergiria entre checkouts | `prompt-registry.js#load` normaliza `\r\n` → `\n` ao ler o template (1 linha, com o motivo). Fora do escopo do PLAN; sem ela a porta 2 não atravessa em máquina Windows |
| F17 | 11 | Média | `test/lib/test-ia-conversa.js` TC-IAC2-13 e `test/integration/test-cud-guardrails.js` TC-GTM-10b / TC-CRD-12 afirmavam o contrato antigo (espelho `aiTokens` e `auditRecords` gravados na tx do chamador; fixtures `scanRuns`/`exportRuns`; `lines.find(metric === 'scanRuns')`) | 3 casos vermelhos por decisão do PLAN | TC-IAC2-13 lê o acumulador da plataforma (uma chave por tenant/período, soma das três gerações) e afirma que o dublê de banco NÃO recebeu contador; TC-GTM-10b chama `metering.flush` no db da suíte (transação própria por tenant) e afirma `dimension: ''`; TC-CRD-12 semeia `jobRuns/SCAN`, `jobRuns/EXPORT` e afirma `weight`/`per` da linha e `included[]`. 82/82, 33/33 |
| F16 | 11 | Info | **Sonda 5.2 executada** (`etapa5-sonda-succeeded.txt`, depois do Node 24.19): `before('*')` no `MainService` com `req.on('succeeded')`/`req.on('failed')` → `READ` que conclui dispara `succeeded` (2 de 2), `CREATE` rejeitado por validação dispara só `failed` (1) — nenhum `succeeded:CREATE` | Confirma o predicado de fecho de `channel.odata` (F6b) sem fallback | Nenhuma mudança de código |
| F15 | 11 | Média | `test/integration/test-extraction-pipeline.js` (TC-CTX-14, TC-E5 ×2) afirmava `exportRuns`/`storageBytes` no contador depois de chamar o executor **direto** — o contador era escrito pelo executor. Com a fronteira, o executor só declara | 2 casos vermelhos por decisão do PLAN | `runExport` passou a emular o contrato de `loop.js#runJob` (fecho comitado → `emit` da run e do `usage` → `flush` no db da suíte), o helper `counter` ganhou `dimension`, os casos afirmam `jobRuns/EXPORT`, `storageBytes` = soma dos objetos, `exportRuns` = 0 e que o run atrasado **não declara** (`usage` indefinido). 26/26. Observação: um job `EXPORT` que conclui como no-op (extração já COMPLETED) é apurado como run pela fronteira — no worker real o run abandonado sai `lost` pelo fencing (TC-MET-2), e o 409 de extração ativa impede o job duplicado; não é caso de produto |
| F14 | 11 | Baixa | `test/integration/test-scan-pipeline.js` congela a lista nominal das políticas do boot (guarda E call site); `usage-sampler` não estava nela | 1 caso vermelho por desenho | Lista atualizada para 9 políticas, com o motivo escrito (sem `usage-sampler` nenhuma ocupação é amostrada). 23/23 |
| F13 | 11 | **Alta** | **Defeito real da ETAPA 1, só visível com SQLite:** `retention.js#cutoffPredicates` montava o corte de `unit: 'months'` com a coluna `period` **fixa** (`:484`), ignorando a `key` da entrada — `UsageSamples` (`key: 'day'`) derrubava a varredura inteira com `"period" not found in the elements of "mav.context.UsageSamples"` (13 casos de `test-retention` vermelhos, inclusive os que não tocam a entidade nova) | Toda a retenção do tenant pararia no primeiro tick depois do deploy | Predicado por `[spec.key]`, com o comentário da comparação lexicográfica `'YYYY-MM-DD'` × `'YYYY-MM'` (o dia do mês corrente nunca entra no lote). `test-retention` 16/16 |
| F12 | 10 | Info | O PROMPT previa `metric.*` = 12 chaves; o app ficou com **11** (6 v1 − `scanRuns`/`exportRuns` + 7 novas: `jobRuns`, `jobMillis`, `policyRuns`, `policyMillis`, `channelCalls`, `notificationsSent`, `recordDays`) + 8 `dimension.*` = 19, com paridade pt/en conferida por `check-i18n`. As chaves `unit.*`/`unitOne.*` das duas métricas legadas saíram (órfãs) | nenhum | Contagem da validação estática corrigida de 20 para 19 |
| F11 | 9 | Info | `docs/api/06_Credito_e_Consumo.md` cita `scanRuns`/`exportRuns` UMA vez, na frase que manda ao runbook renomear as linhas legadas (§2). A validação estática pedia 0 nos dois docs de API; `02_Ingestao_e_Fontes.md` ficou com 0 | nenhum — a menção existe para quem lê o WARN do extrato saber o que fazer | Mantida, como ponteiro para a receita; a tabela de métricas vigentes não a lista |
| F10 | 8 | Baixa | TC-GTM-10 (`test-tenant-plan.js`) recortava o observador por `indexOf("connect.to('audit-log')")` — que casa PRIMEIRO no handler de emissão (`srv/service.js:1895`), não no observador (`:3444`); com a asserção nova "nenhuma `cds.tx(` no observador" o recorte errado acusava a transação do outro handler | Falso positivo do próprio caso | Recorte ancorado no ÚLTIMO `connect.to('audit-log')` antes do log "observador do audit-log registrado"; asserções: declara por `metering.emit`, sem `cds.tx(`, sem `bumpCounter`. 9/9 |
| F9 | 7 | Média | `test/lib/test-tenant-plan.js` TC-GTM-9 e TC-GTM-14 raspam o FONTE dos emissores antigos (`metric: 'scanRuns'… delta: 1` em `scan.js`; "5 métricas documentadas = 5 emitidas" pelo comentário `'x' (F6)` de `db/schema.cds` × `metric: '…'` em 4 arquivos) — o contrato que esta entrega substitui | As duas asserções passam a reprovar por desenho, não por defeito | Reescritas na ETAPA 8 para o contrato novo, sem afrouxar: o SCAN DECLARA `usage.ingestedEvents = inserted` e não chama contador; as métricas documentadas no schema são exatamente as chaves da tarifa |
| F8 | 7 | Média | `test/lib/test-ai-fundacao.js` TC-IAF-4 afirmava o espelho `aiTokens` como `INSERT` em `ConsumptionCounters` na tx do chamador — exatamente o que o r.7 proíbe agora | O caso reprovava com o espelho correto | Reescrito: afirma que o db NÃO recebe `ConsumptionCounters` e que o acumulador da plataforma tem `aiTokens = 18` para o tenant; e que sem tenant nada é declarado (controle negativo). 12/12 |
| F7 | 7 | Baixa | `test/lib/test-credit.js` TC-CRD-4/5 e TC-ADM-7b usavam `metric: 'scanRuns'` nas fixtures — métrica que saiu da tarifa (PLAN §3.4), então o débito virava 0 e o status OK | 3 casos vermelhos por decisão do PLAN, não por defeito | Fixtures trocadas para `metric: 'jobRuns', dimension: 'SCAN'` (mesmo peso 1 por execução — a conta é idêntica); asserções intactas. Só o TC-CRD-10 segue vermelho até a ETAPA 8 |
| F6b | 5 | Baixa | A sonda 5.2 (`req.on('succeeded')` num serviço `cds.test`) exigia SQLite e caiu no bloqueio F2 na hora da etapa | `channel.odata` entrou com o padrão documentado do CAP (`cds.Request` emite `succeeded`/`failed`/`done` no fecho da transação) | **Executada depois da atualização do Node** — F16: `succeeded=2, failed=1`, caminho principal confirmado; TC-MET-8 dubla `req.on` e prova o predicado |
| F6 | 0.3 | Info | **Medição P8-a feita (`etapa0-hdi-chave.txt`, 6ª execução — as cinco anteriores morreram no instrumento, não no HDI: caminho `/tmp` traduzido pelo Git Bash, `HDI_DEPLOY_MODE` inválido, `require('hdb')` fora do app e nome de tabela entre aspas):** container descartável `mav-ctx-probe-hdi`, `hdi-deploy 5.7.0` do droplet do `mav-ctx-mtx`. v1 com 3 linhas → v2: `"MAV_CONTEXT_CONSUMPTIONCOUNTERS": the table cannot be altered; falling back to shadow table migration … the table contains data; recreating it and copying the data` → `Make succeeded (0 warnings)`; PK `PERIOD,METRIC` → `PERIOD,METRIC,DIMENSION`; 3 linhas preservadas com `DIMENSION=''`; `UsageSamples` criada e o 2º INSERT do dia colide (`code=301`). Container e chave apagados | **Decisão 0.3: caminho principal** — a ETAPA 1 altera `ConsumptionCounters` como no PLAN §2. Custo aceito: o upgrade do tenant RECRIA a tabela (cópia de dados, ordem de dezenas de linhas) | Probe versionado em `scripts/probe-medicao-hdi-chave.js` |
| F5 | 0.4 | Info | **Medição P8-b feita (`etapa0-system-user.txt`):** token `client_credentials` real da XSUAA vinculada (`mav-context-engine-dev!t692087`, scope só `uaa.resource`) → fábrica de usuário do CAP devolve `user.id=system`, `is('system-user')=true`, `is('internal-user')=true`, `getGrantType()=client_credentials`. `GET localhost:8080/main/$metadata` → **403** (autenticado, sem papel): o `MainService` exige papel de negócio e o token da instância não traz nenhum. O critério E3 do probe (`=== 200`) era mais estrito que o portão e foi corrigido para `≠ 401` na 2ª execução | **Decisão 0.4: caminho principal** — `channel.odata` decide por `req.user.is('system-user')`. Para o elo 5 da ETAPA 11 (`channelCalls/API +1` numa leitura OData), o cliente técnico precisa de papel: usar uma service key do `mav-ctx-auth` com `authorities` (ou o papel `Viewer` concedido ao client) — o 403 conta como requisição falha e NÃO apura, o que é o comportamento certo (r.1) | Probe versionado em `scripts/probe-medicao-system-user.js` |
| F4 | 0 | Baixa | `npm run lint:docs` de linha de base sai 1 só por `gen-openapi --check` (`ai-assist.v1.json` e `main.v1.json` defasados) — estado herdado de `ea86d45`, anterior a esta entrega | nenhum para o código | Regeneração prevista na ETAPA 9 (`npm run gen:openapi`) |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-VALIDATION-RUNTIME-PENDING-16 | 11 | Elo 6 da cadeia: a tela do `ctx-admin` com o extrato v2 (coluna Regra, rótulo por dimensão, painel "Incluído na assinatura"). **Fechada em 2026-09-21** pela confirmação visual do operador no DEV ([RESOLVIDA §57](DIVIDA_TECNICA_RESOLVIDA.md)); as outras duas seguem na [CONSOLIDADA §30](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md) | Média | Renderização exige navegador e credencial de DEV; elos 1–5 provados pelo probe |
| DT-CTX-CANAL-API-CLIENTE-TECNICO-01 | 11 | O cliente técnico não tem papel na rota HTTP (`$metadata → 403` com client-credentials; `xs-security.json` sem `authorities`); gatilho: primeiro integrador ou adaptador MCP/A2A | Média | Decisão de autorização é do operador; a apuração está pronta (E5 provado pelo handler real) |
| DT-CTX-ENGINES-NODE-SQLITE-01 | 0 | `engines.node >=20` aceita Node sem `node:sqlite` completo (plugin exige ≥ 22.13); gatilho: próximo bump do plugin ou do Node | Baixa | Configuração do repositório, fora do escopo do PLAN |
| — | — | `MCP`/`A2A` não são dívida: entram com o adaptador (IA-F7/F8), forçados pela paridade de TC-CRD-10 | — | — |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

**Categoria:** CRÍTICO — worker (fronteiras de `runJob`/`policyTick`), persistência em transação própria por tenant, chave primária alterada em entidade com linhas, contrato `getCreditStatement` entre serviço e app.

### Resumo de mudanças (factual)

- `ConsumptionCounters` ganha `dimension` na chave (ou `UsageCounters` ao lado — decisão da 0.3); `UsageSamples` nova, arbitral por UNIQUE.
- `srv/lib/metering/` é o único escritor de contador: `emit` em memória, `flush` por tenant em `cds.tx({tenant})` própria a cada `METER_FLUSH_MS`, `stop()` no SIGTERM.
- `runJob` apura `jobRuns`/`jobMillis`/`usage` só em `completed`, depois do commit do fecho; `policyTick` apura `policyRuns`/`policyMillis` só no sucesso.
- Webhook push e OData com `system-user` apuram `channelCalls/PUSH|API`; humano não.
- Tarifa 2.0.0 por (métrica, dimensão); extrato devolve `lines` (peso > 0, com `weight`/`per`) e `included` (peso 0).

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Coluna DB | `MAV_CONTEXT_CONSUMPTIONCOUNTERS.DIMENSION` (schema do tenant) | existe, `NOT NULL DEFAULT ''`, na PK | `SELECT COLUMN_NAME FROM SYS.CONSTRAINTS WHERE TABLE_NAME='MAV_CONTEXT_CONSUMPTIONCOUNTERS' AND IS_PRIMARY_KEY='TRUE' ORDER BY POSITION` → `PERIOD, METRIC, DIMENSION` |
| Tabela | `MAV_CONTEXT_USAGESAMPLES` | 1 linha por dia UTC com tick | `SELECT DAY, SAMPLEDAT FROM MAV_CONTEXT_USAGESAMPLES ORDER BY DAY DESC` |
| Função | `srv/lib/metering/index.js` `flush` | log `[metering]` sem WARN; contadores sobem ≤ 5 s após o job | `cf logs mav-ctx-worker --recent \| grep '\[metering\]'` |
| Fronteira | `srv/worker/loop.js` `runJob` | job `failed`/`lost` não soma `jobRuns` | forçar executor a lançar (fonte com destination inválida) → `jobRuns/SCAN` inalterado |
| Action | `POST /main/getCreditStatement` | `weightsVersion: '2.0.0'`, `lines[].dimension/weight/per`, `included[]` | `docs/api/requests/credito.http` blocos 1, 2b |
| Canal | `channelCalls/API` | +1 por requisição OData concluída com token client-credentials | `credito.http` bloco 7 + SQL do elo 4 |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| `@sap/cds@10.0.5` | `req.user.is('system-user')` | `true` só com `grant_type` `client_credentials`/`client_x509` no payload | `node_modules/@sap/cds/lib/srv/middlewares/auth/jwt-auth.js:70-73` |
| `@cap-js/sqlite` / `@cap-js/hana` | `db.run(UPDATE…)` | número de linhas afetadas, normalizado por `affectedRows` | `srv/lib/extract/exporter.js` (helper existente) |
| drivers | erro de UNIQUE | SQLite `errcode` 1555/2067; HANA `code` 301 | `srv/lib/errors.js:297-303` |
| `express`/`http` | `res.on('finish')` | dispara após a resposta ser enviada, com `res.statusCode` final | `srv/connectors/push.js` (padrão da rota) |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| `jobRuns/INGEST` sobe mas `ingestedEvents` não | `ingest.js` não devolve `usage` (ETAPA 4) ou a chave não está em `WEIGHTS` (WARN `sem tarifa`) |
| Contadores não sobem e o log tem `flush do tenant … falhou` | `counters.js` com a chave sem `dimension` / tabela sem a coluna no tenant (upgrade não rodou) |
| `channelCalls/API` nunca sobe | predicado de `channel.odata` (0.4 → fallback R2 não aplicado) ou `cds.on('served')` não instalou o `before('*')` |
| `channelCalls/PUSH` sobe em 4xx | `channel.express` sem o filtro de status |
| Dois `recordDays` no mesmo dia | INSERT arbitral de `UsageSamples` fora do caminho ou `isUniqueViolation` não reconhecendo o código |
| Extrato com WARN `métrica 'scanRuns' sem peso` | linhas legadas não renomeadas no container (ETAPA 11) |
| `ctx-admin` mostra `jobRuns` cru | chave i18n `metric.jobRuns` ausente do bundle do idioma |

### Comandos de smoke profundo

```bash
# 1) contadores do mês, por dimensão (schema do tenant — runbook §4)
SELECT METRIC, DIMENSION, VALUE FROM MAV_CONTEXT_CONSUMPTIONCOUNTERS WHERE PERIOD = TO_VARCHAR(CURRENT_UTCDATE,'YYYY-MM') ORDER BY METRIC, DIMENSION;
# 2) o flush está vivo?
cf logs mav-ctx-worker --recent | grep -c '\[metering\]'
# 3) extrato com token de usuário
POST /odata/v4/main/getCreditStatement   # credito.http bloco 1
# 4) paridade registry × tarifa, local
node test/lib/test-credit.js | grep TC-CRD-10
```

### Cobertura runtime conhecida

- **Suíte default:** TC-MET-1..12 (fronteiras, flush, canal, amostra, proibitivo, isolamento, extrato); TC-CRD-10 v2 (paridade e `weight`/`per`); TC-CRD-3/9/12 (retrocompatibilidade); `test-scan-pipeline`, `test-push-port`, `test-worker-lifecycle` (executores e políticas reais em SQLite).
- **Opt-in / E2E:** cadeia §5.2 no DEV (ETAPA 11) — único lugar em que o HANA, o upgrade real da chave e o token client-credentials são exercitados juntos.
- **Smoke manual obrigatório:** elo 6 (renderização do `ctx-admin`) — confirmação visual do operador.
