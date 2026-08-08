# PROMPT — F5: Classificação + notificação (pré-etapa de packs, Findings/cooldown, digest anti-falso-SENT, canal central)

**Ref:** [`PLAN_CTX_CLASSIFY_NOTIFY.md`](PLAN_CTX_CLASSIFY_NOTIFY.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); referências estruturais: `srv/connectors/scan.js` (executor+política F4), `srv/worker/policies.js` (registry), `srv/lib/rule-evaluator.js:84-149` (`compile`/`evaluate` puros), `srv/lib/job-queue.js:169` (`enqueue`)/`:55` (`affectedRows`); harvest §1.5-② (leitura obrigatória antes das ETAPAs 5/6): `sentinel/srv/lib/digest-email-renderer.js`, `email-sanitize.js`, `smtp-publisher.js` (notifier — guard anti-falso-SENT em produção), `stream-enqueue.js` (padrões de cap); ADRs 0006/0016/0022; [`00_Contrato_de_Erro.md`](../../api/00_Contrato_de_Erro.md).
**Pré-requisito:** F4 integrada (`PROMPT_CTX_INGESTAO` em `done/`; verificada na ETAPA 0 como integrada, não só presente); ADR-0022 Aceito.
**Resultado:** em us10-001, tenant real: o 1º tick do `pack-sync` corrige a regra `service-binding` do baseline (SQL prova `RuleVersions.publishedBy='pack-sync'` + `ContentPacks.version='1.0.1'`); um SCAN classifica os eventos (`Findings` com `NEW`/`SUPPRESSED`; todo `Events.classifiedAt` preenchido; 2º match em cooldown → `SUPPRESSED` sem notificação); a política `digest-schedule` enfileira `DIGEST`, o executor envia e-mail pelo canal central e `Notifications` fecha `SENT` com **messageId real do SMTP** em `deliveryId` — e o e-mail chega na caixa do destinatário tipado. PATCH de conteúdo em regra PACK → 403; `copyContentPack` gera cópia editável com proveniência.

**Criticidade:** CRÍTICO (máquina de estados de notificação + contrato anti-falso-SENT + escrita transacional de Findings + pack-sync sobre baseline) — seção `ATALHO DE VALIDAÇÃO PROFUNDA` mantida.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar o que a F3/F4 fixou: registry de executores/políticas (`srv/worker/*`), enqueue pela lib única, CQN com modelo carregado (pitfall §3.0a), erros snake_case via `srv/lib/errors.js`, ponto único de destination (`srv/lib/destinations.js`).
2. **Zero breaking changes** — SCAN/fila/motor preservados; `WORKER_ENABLED=false` continua desligando TUDO (políticas novas incluídas); guards existentes de baseline permanecem.
3. **Leitura antes de escrita** — Linhas citadas medidas em 2026-08-08. **Sub-passo obrigatório (harvest P9):** antes das ETAPAs 5/6, ler os fontes do Sentinel citados em **Ref** — inclusive post-mortems (`NTF-x`/`EXP-x`) do smtp-publisher — e adaptar, nunca importar.
4. **Validação de premissas externas** — Todo recurso citado verificado na ETAPA 0 antes da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — API fora do padrão provado exige smoke antes do caminho de produção (a probe da ETAPA 0.4 é esse smoke para o mail-client e a Mail Destination).
7. **Contrato de retorno de lib externa** — Dois contratos controlam fluxo:
   - `@sap-cloud-sdk/mail-client` `sendMail(...)`: **resolve sem lançar mesmo sem aceite comprovado** e o `messageId` pode estar ausente (lição L1, medida em produção na referência). O shape EXATO do retorno (onde vive o messageId; array×objeto) é **medido pela probe da ETAPA 0.4** contra a destination MAIL real e colado lá — o guard SENT/ACCEPTED_NO_ID deriva DESSA medição;
   - `rule-evaluator` (`srv/lib/rule-evaluator.js:135-149`, interno mas fixado pela F2): `evaluate(definition, events, opts)` → `{ evaluated, matched, sample }`; `compile(definition)` → `{ test(event) }`; definição inválida lança `rule_definition_invalid`.
8. **Anti-falso-SENT estrutural (L1/P6)** — `Notifications.deliveryId` recebe EXCLUSIVAMENTE identificador vindo do canal; nenhuma atribuição de `cds.utils.uuid()`/aleatório a `deliveryId` em `srv/lib/notify/` (TC-CTX-7 + grep de checklist varrem).
9. **Pack-sync preserva o que é do cliente (ADR-0022)** — a política NUNCA escreve `enabled/notify/cooldownMinutes` de regra existente nem toca regra `origin: USER`; mutação M4 prova.
10. **Harvest sem import** — `grep -rn "sentinel/" srv/ db/ test/` → 0.
11. **Kill-switch do cliente é a PRIMEIRA condição da política (P11)** — `NotificationSettings.digestEnabled=false` faz `digest-schedule` sair antes de qualquer outra consulta: **nenhum** job `DIGEST` é enfileirado (nem no-op recorrente), enquanto a detecção continua gravando `Findings NEW`. Mutação M6 prova.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório no [PROMPT_GUIDE.md §10](../../process/PROMPT_GUIDE.md):

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Sem ambiente para runtime** → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador — nunca "smoke pendente — checks listados"; o par não é arquivado com ela aberta.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

A F4 deixou 456 `Events` reais sem um único elo depois deles: nenhuma classificação fora do dry-run manual, nenhum `Finding`, nenhuma entrega — e o pack baseline do tenant DEV com a regra 6 morta (F5/F13 da F4, decidido pelo ADR-0022). Esta entrega abre com o ciclo de vida de packs (o sync corrige o tenant e É a prova que fecha a DT-CTX-PACK-UPGRADE-01), liga a classificação como estágio idempotente no fecho do SCAN e entrega o digest pelo canal central com prova real de entrega. ANS/destination própria → F5b (PLAN P8).

---

## ETAPA 0 — Re-validação de premissas + PROBE do mail-client (Complexidade: Média — bloqueador)

**Arquivos:** somente leitura (+ scripts descartáveis no scratchpad).

PLAN e PROMPT redigidos em 2026-08-08. Execução >7 dias depois → re-validar tudo.

### 0.1 Pré-requisito F4 integrado

- [ ] `grep -n "classifyPending\|classifiedAt" srv/ -r` → **0** (símbolos novos); `grep -n "policies.register" srv/connectors/index.js` → 1 (`scan-recovery` da F4).
- [ ] `git log --oneline -1 -- srv/connectors/scan.js` → commit existe; `git diff HEAD -- srv/connectors/ srv/worker/ | grep -q . && echo DIVERGE` → sem output.

### 0.2 Ancoragem no alvo

- [ ] `grep -c "PENDENTE-CONSUMIDOR" db/schema.cds` → **1** (só F6); `grep -n "entity Findings\|entity Notifications\|entity CooldownStates\|entity NotificationTargets\|entity NotificationSettings" db/schema.cds` → 0.
- [ ] `ls srv/lib/classifier.js srv/lib/notify/ 2>&1` → não existem; `grep -n "kind.*DIGEST" db/schema.cds` → enum já contém (F3).
- [ ] `grep -n "catalog\|byId" srv/lib/content-packs.js` → funções da F2 presentes (`:36`/`:52`); `grep -n "baselineProtected" srv/service.js` → guard atual localizado.
- [ ] `grep -n '"version"' srv/packs/btp-audit-baseline.v1.json` → `1.0.0` (o bump para `1.0.1` é a ETAPA 3).

### 0.3 Versão da dep nova

- [x] `npm view @sap-cloud-sdk/mail-client version` → **3.24.0** — o mail-client NÃO acompanhou a major 4 do SDK (finding F1): depende de `connectivity@^3.24.0`, então a instalação traz uma segunda cópia do connectivity (3.x) interna a ele, ao lado do nosso 4.8.0. Fixar **`^3`** (bônus: é a MESMA major que a referência mediu em produção — a lição L1 "resolve sem messageId" foi medida no v3). Desenho da ETAPA 5 em duas camadas: validação da destination pelo NOSSO ponto único (connectivity 4.8, Type MAIL, timeout) + envio via `sendMail({ destinationName }, config)` deixando o mail-client resolver internamente com o connectivity DELE (evita passar objeto v4 para API v3). A probe 0.4 valida o handoff fim-a-fim.

### 0.4 PROBE bloqueadora — Mail Destination central + shape real do `sendMail`

Pré-condição de plataforma (ato do operador, em andamento): Mail Destination **`SMTP_MAIL`** (Type `MAIL`, SMTP real) na subaccount provider. Verificar: script no droplet (`cf ssh`, padrão F4 — `NODE_ENV=production`, PATH `/home/vcap/deps/0/bin`) resolvendo a destination pelo ponto único e enviando 1 e-mail de sonda ao operador via `mail-client`. **Colar aqui o resultado REAL**: shape completo do retorno do `sendMail` (chaves; onde vive o messageId; array×objeto), comportamento sem erro do SMTP, e o e-mail de sonda recebido (sim/não + messageId do header). **Ausente a destination → NÃO abortar as ETAPAs 1–3** (independem do canal); as ETAPAs 5–7 ficam DEFERIDAS até a probe. **A ETAPA 5 não começa sem este bloco preenchido com medição real** (lição F10 da F2: registro "medido" sem medição).

**Resultado da probe (MEDIDO em 2026-08-08, us10-001, destination `SMTP_MAIL` → Mailtrap `live.smtp.mailtrap.io:587`, user `api`, STARTTLS):**

Três envios reais ao mesmo destinatário, variando só o `from`. **`sendMail` NUNCA lançou** — nem quando o SMTP recusou a mensagem:

| `from` | Resposta SMTP | `messageId` | `rejected` | Chaves do retorno |
|---|---|---|---|---|
| *(ausente)* | `550 5.7.1 Sending from domain  is not allowed` | — | ausente | `response, rejected` |
| `hello@demomailtrap.co` | `554 5.7.1 Demo domains can only be used to send emails to ac…` | — | `["viniciuslfta@hotmail.com"]` | `response, rejected` |
| `hello@demomailtrap.com` | `550 5.7.1 Sending from domain demomailtrap.com is not allowed` | — | `undefined` | `response, rejected` |
| **`no-reply@mavhub.com`** | **`250 2.0.0 Ok: queued as ccdc5fd0-…`** | **`<a0c21c0a-…@mavhub.com>`** | `[]` | `accepted, rejected, ehlo, envelopeTime, messageTime, messageSize, response, envelope, messageId` |

**Contrato derivado (é o guard da P6/L1 — 3 sinais, não só o messageId):**

- Retorno é **array** (1 item por mensagem); rejeição do SMTP **resolve normalmente** — marcar `SENT` por "não lançou" produziria **2 falsos SENT em 3 tentativas** (a L1 reproduzida ao vivo).
- `SENT` ⟺ `messageId` presente **E** `rejected` vazio/ausente **E** `response` casa `/^2\d\d/`.
- `FAILED` ⟺ `response` casa `/^[45]\d\d/` **OU** `rejected` não-vazio (o texto do `response` vira o `reason` tipado).
- `ACCEPTED_NO_ID` ⟺ nenhum sinal de falha e sem `messageId` (previsto pela L1; não observado nesta probe — mantido).
- **`from` é obrigatório** e a destination NÃO o carrega (`mail.smtp.from` ausente) → knob `NOTIFY_MAIL_FROM`, default medido **`no-reply@mavhub.com`** (único domínio aceito pelo servidor do provider).
- **Propriedades de destination MAIL vêm no nível RAIZ de `originalProperties`** (`mail.smtp.host`, `mail.user`, …) — **não** em `originalProperties.destinationConfiguration` como nas HTTP (pitfall §4.9): o helper `additionalProperties()` já cobre os dois níveis, mas a validação `Type: 'MAIL'` deve ler `destination.type` (raiz), que veio `'MAIL'`.
- E-mail #4 **RECEBIDO** pelo operador em `viniciuslfta@hotmail.com` (confirmado em 2026-08-08) — o **elo 5 da cadeia A está provado** com este remetente/destination antes do código do canal existir: o que a ETAPA 10 precisa provar é o caminho do produto (digest renderizado a partir de `Findings`), não a viabilidade do canal.

### 0.5 Contrato do mail-client instalado (pós `npm install` da ETAPA 5)

- [ ] Localizar no source instalado (`node_modules/@sap-cloud-sdk/mail-client/...`) o trecho que monta o retorno do `sendMail` → anotar `arquivo:linha` na tabela do ATALHO (confirma a probe 0.4 pela via do código).

**Runtime:** a probe 0.4 É runtime real (SMTP + caixa de e-mail); demais itens estáticos.

---

## ETAPA 1 — Emendas de documentos aprovadas com o PLAN (Complexidade: Baixa)

**Arquivos:** `docs/work/PLAN_CTX_MASTER.md`, `docs/ROTEIRO_IMPLEMENTACAO.md`

1. Master §2.2: nota na linha `Notifications` (registro de entrega; a fila é o job `DIGEST` — ADR-0016; texto original antecede a F3) + linha nova `NotificationTargets` (destinos tipados — L9/ADR-0006) + `Events` ganha menção ao `classifiedAt`.
2. Master §8: linha **F5b — `PLAN_CTX_NOTIFY_CANAIS_AVANCADOS`** (ANS + destination própria; TC-CTX-22-integral; gatilho: tenant com exigência de canal próprio OU instância ANS de teste; dep F5) e nota na linha F5 (`+pré-etapa ADR-0022`, ~650L).
3. ROTEIRO: §4.6 marca a F5 como em execução pelo par; nova **§4.6b (F5b)** com escopo/gatilho.

### Validação da Etapa 1

**Estática:**

- [ ] `grep -c "F5b" docs/work/PLAN_CTX_MASTER.md docs/ROTEIRO_IMPLEMENTACAO.md` → ≥1 cada; `grep -n "NotificationTargets" docs/work/PLAN_CTX_MASTER.md` → linha do cardápio
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — emendas de documento.

---

## ETAPA 2 — Schema: 4 entidades novas + 2 alteradas + types (Complexidade: Média)

**Arquivos:** `db/schema.cds`

Conforme PLAN §2: types `FindingStatus`/`NotificationStatus`/`ChannelType` (com `ANS`/`TENANT_SMTP` comentados `PENDENTE-CONSUMIDOR(F5b)`); `Findings` (UNIQUE `(event, rule)` via `@assert.unique` — vira constraint física, provado na F4; `evaluatedAttributes` comentado `PENDENTE-CONSUMIDOR(IA-F*)` com nota "reconstituível de Events.normalized+RuleVersions.definition"); `Notifications`; `CooldownStates` (key composta `(rule, source)`); `NotificationTargets`; **`NotificationSettings`** (singleton key `id` default `'DEFAULT'`; `digestEnabled` Boolean not null default true; `disabledBy`/`disabledAt` — kill-switch da P11); `Events.classifiedAt`; `ContentPacks.lastSyncAt/lastSyncOutcome`.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "PENDENTE-CONSUMIDOR" db/schema.cds` → **4**; `npx cds compile db --to sql | grep -c "CONSTRAINT.*Findings"` → ≥1 (UNIQUE físico)
- [ ] `npx cds compile db --to sql | grep -ci "classifiedAt\|lastSyncAt"` → ≥2

**Runtime:** n/a (only static) — colunas/tabelas ganham runtime com as etapas 3–7.

---

## ETAPA 3 — Pré-etapa ADR-0022: syncPlan + guards + cópia + política (Complexidade: Alta)

**Arquivos:** `srv/lib/content-packs.js`, `srv/service.cds`, `srv/service.js`, `srv/connectors/index.js`, `srv/packs/btp-audit-baseline.v1.json`, `srv/lib/errors.js`, `test/lib/test-pack-sync.js` (NOVO)

1. `content-packs.js`: `syncPlan(installed, catalogPack)` puro → `{ toUpdate, toCreate, toDeactivate }` (PLAN §4.1); constante `CONTENT_FIELDS = ['field','operator','value','criticality']` exportada (fonte única para guard + sync + teste).
2. `errors.js`: `rule_pack_content_immutable` (403), `channel_destination_invalid` (422) + MESSAGES.
3. Guards por dimensão em `service.js` (before UPDATE/DELETE `Rules`, via `SELECT.from(req.subject)` — lição F2/F6): `origin='PACK'` + interseção payload×`CONTENT_FIELDS` → 403 novo; baseline mantém o bloqueio total atual.
4. Actions `copyContentPack(packId)`/`copyRule(rule)` (service.cds+js): cópias `origin USER`, nome `"Cópia — <original>"`, publicação inicial com `note` de proveniência (`pack@versão`).
5. Bump do baseline → `1.0.1` (só o campo `version` — o conteúdo já foi corrigido na F4).
6. Política **`pack-sync`** registrada em `connectors/index.js`: por tenant, aplica `syncPlan` de cada pack desatualizado — UPDATE só de `CONTENT_FIELDS` + republicação (`publishedBy='pack-sync'`, `note` com a versão), `toCreate` insere, `toDeactivate` → `enabled=false`+note (nunca DELETE), fecho grava `ContentPacks.version/lastSyncAt/lastSyncOutcome`.
7. `test-pack-sync.js`: TC-F5-4 (sync completo: conteúdo atualizado, estado preservado, cópia intocada, trilha), TC-F5-5 (guards por dimensão — 4 combinações), TC-F5-6 (cópia com proveniência).

### Validação da Etapa 3

**Estática:**

- [ ] `grep -n "CONTENT_FIELDS" srv/lib/content-packs.js srv/service.js` → definida + consumida; `grep -n "register('pack-sync'\|policies.register" srv/connectors/index.js` → 2 políticas
- [ ] `grep -n '"version": "1.0.1"' srv/packs/btp-audit-baseline.v1.json` → 1

**Runtime:**

- [ ] Comando: `node test/lib/test-pack-sync.js` → `N passed, 0 failed`, exit 0

---

## ETAPA 4 — Classificador + call site no SCAN (Complexidade: Alta)

**Arquivos:** `srv/lib/classifier.js` (NOVO), `srv/connectors/scan.js`, `test/lib/test-classifier.js` (NOVO)

1. `classifier.js` conforme PLAN §4.2: snapshots publicados carregados 1× (Rules enabled + currentVersionNo + RuleVersions.definition + RuleSources), laço `classifiedAt IS NULL LIMIT 500`, `compile(definition).test(normalized)`, cooldown `(rule, source)` (consulta → `SUPPRESSED`; senão `NEW` + UPSERT `suppressUntil = now + cooldownMinutes`), INSERT `Findings` com `isUniqueViolation` tolerado em `(event, rule)`, `UPDATE Events SET classifiedAt` com guard `classifiedAt IS NULL`. Devolve `{ scanned, matched, suppressed }`.
2. Call site em `scan.js`: fecho, ANTES do guard de watermark; contadores no log (`... classified=N matched=M suppressed=K`).
3. `test-classifier.js`: TC-F5-1 (básico+idempotência), TC-F5-2 (crash-safety — evento inserido sem classify é pego), TC-CTX-6 (cooldown: 1º NEW arma, 2º SUPPRESSED).

### Validação da Etapa 4

**Estática:**

- [ ] `grep -n "classifyPending" srv/connectors/scan.js` → call site antes do UPDATE de watermark; `grep -rln "rule-evaluator" srv/lib/ | grep -v service` → só `classifier.js`

**Runtime:**

- [ ] Comando: `node test/lib/test-classifier.js` → `N passed, 0 failed`, exit 0

---

## ETAPA 5 — Canal central + renderer (harvest) (Complexidade: Média — DEFERIDA até a probe 0.4)

**Arquivos:** `package.json`, `srv/lib/notify/mail-channel.js` (NOVO), `srv/lib/notify/renderer.js` (NOVO)

1. `npm install @sap-cloud-sdk/mail-client@^3` (major 3 — decisão do finding F1/0.3; NÃO subir para 4 sem re-medir).
2. **Harvest** (ler fontes + post-mortems antes): `renderer.js` adaptado de `digest-email-renderer.js`+`email-sanitize.js` (modelo `Findings`+`normalized`, pt-BR, ordenação por criticality, cap com "e mais N", sanitização de todo campo vindo de evento); `mail-channel.js` com o guard do `smtp-publisher` reescrito sobre o **shape medido na probe 0.4**: `send({ subject, html, text, recipients })` → **`{ outcome: 'SENT'|'ACCEPTED_NO_ID'|'FAILED', deliveryId: <id real ou null>, reason, raw }`** aplicando os **3 sinais** (messageId + `rejected` vazio + `response` 2xx — nunca só o messageId, finding F2); `from` do knob `NOTIFY_MAIL_FROM` (obrigatório — F3); timeout; destination resolvida pelo ponto único validando `destination.type === 'MAIL'` (raiz — F4) → `channel_destination_invalid`; envio por `sendMail({ destinationName }, [...])` (handoff v3, finding F1).

### Validação da Etapa 5

**Estática:**

- [ ] `grep -n "sap-cloud-sdk/mail-client" package.json` → 1; `grep -nE "uuid|random" srv/lib/notify/mail-channel.js` → 0 (Diretiva 8)
- [ ] `node --check` nos 2 arquivos → ok

**Runtime:** coberto pela ETAPA 7 (stub) e ETAPA 10 (SMTP real).

---

## ETAPA 6 — Executor DIGEST + política digest-schedule (Complexidade: Alta)

**Arquivos:** `srv/lib/notify/digest.js` (NOVO), `srv/connectors/index.js`, `srv/lib/tenant-settings-registry.js` (knobs), `test/` (na ETAPA 7)

1. `digest.js` conforme PLAN §4.3: claim set-based (`UPDATE Findings SET notification_ID=?, status='NOTIFIED' WHERE status='NEW' AND rule IN (notify=true) ... LIMIT`-equivalente via seleção prévia + guard; `affectedRows` = quantos levou; 0 → completa no-op), cap `DIGEST_MAX_FINDINGS` (50), targets `enabled=true` (0 targets → devolve a `NEW` com guard + no-op logado), `Notifications PENDING → SENT|ACCEPTED_NO_ID|FAILED` conforme retorno do canal (P6); retry da fila reprocessa a MESMA notificação (ID no payload do job).
2. Política **`digest-schedule`**: predicado do PLAN §3.2 — **1ª condição: `NotificationSettings.digestEnabled` (Diretiva 11; falso → `return { skipped: 'digest_disabled' }` ANTES de qualquer outra consulta)**; depois NEW notificável + sem DIGEST vivo + cadência via knob `DIGEST_EVERY_MINUTES` contra `max(Notifications.sentAt)`; `enqueue({ kind:'DIGEST' })`.
3. Registro do executor `DIGEST` em `connectors/index.js`; knobs novos no registry de settings (`DIGEST_EVERY_MINUTES` 60/piso 15, `DIGEST_MAX_FINDINGS` 50, `NOTIFY_MAIL_DESTINATION` = `SMTP_MAIL`, `NOTIFY_MAIL_FROM`).
4. `NotificationSettings` no service: leitura singleton com **default implícito** (linha ausente = `digestEnabled true`, sem seed obrigatório) + action/UPDATE que grava `disabledBy`/`disabledAt`; guard de key fixa (`'DEFAULT'`) para nunca haver 2 linhas.

### Validação da Etapa 6

**Estática:**

- [ ] `grep -n "register('DIGEST'" srv/connectors/index.js` → 1; `grep -c "policies.register" srv/connectors/index.js` → 3 (scan-recovery, pack-sync, digest-schedule)
- [ ] `grep -n "status = 'NEW'\|status: 'NEW'" srv/lib/notify/digest.js` → guard do claim presente

**Runtime:** coberto integralmente pela ETAPA 7.

---

## ETAPA 7 — Integração + mutações (Complexidade: Alta)

**Arquivos:** `test/integration/test-notify-pipeline.js` (NOVO)

Suíte `cds.test` (padrão `test-scan-pipeline.js`) com canal STUB injetado. Casos: **TC-F5-3** (digest fim-a-fim: claim leva só NEW, ordenação, cap, zero targets → no-op e reversão a NEW), **TC-CTX-7** (anti-falso-SENT com as **4 fixtures REAIS da probe 0.4**: sucesso 250+messageId→`SENT`; `550` sem rejected→`FAILED`; `554`+`rejected:[dest]`→`FAILED`; sem sinal de falha e sem id→`ACCEPTED_NO_ID`+motivo, deliveryId NULL; throw→`FAILED`+retry; **nunca** UUID interno em deliveryId), **TC-CTX-22a** (canal resolve SMTP_CENTRAL/destination default), **TC-F5-8** (kill-switch: `digestEnabled=false` + NEW + targets → 0 jobs em 2 ticks, Findings seguem NEW; religado → enfileira), fluxo pack-sync→classify→digest encadeado (o pipeline inteiro com stub).

| # | Mutação (reverter após cada; hash conferido) | Caso que TEM de falhar |
|---|---|---|
| M1 | remover a consulta de cooldown no classifier | TC-CTX-6 |
| M2 | tratar retorno sem id como `SENT` | TC-CTX-7 |
| M3 | remover o guard `status='NEW'` do claim | TC-F5-3 |
| M4 | pack-sync sobrescrever `enabled` | TC-F5-4 |
| M5 | remover o guard de dimensão de conteúdo | TC-F5-5 |
| M6 | ignorar `digestEnabled` na política | TC-F5-8 |

### Validação da Etapa 7

**Estática:**

- [ ] `grep -c "TC-F5-3\|TC-CTX-7\|TC-CTX-22a" test/integration/test-notify-pipeline.js` → ≥3

**Runtime:**

- [ ] Comando: `node test/integration/test-notify-pipeline.js` → `N passed, 0 failed`, exit 0
- [ ] Cada mutação Mx → exit 1 no caso esperado; arquivos restaurados (hash idêntico)

---

## ETAPA 8 — Docs de API + parâmetros + coleção (Complexidade: Baixa)

**Arquivos:** `docs/api/03_Classificacao_e_Notificacao.md` (NOVO), `docs/api/requests/notificacao.http` (NOVO), `docs/api/00_Contrato_de_Erro.md`, `docs/runtime/job-queue.md`, `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md`

1. Doc 03: ciclo Findings/cooldown/digest, estados de `Notifications` (semântica do `ACCEPTED_NO_ID`), guards de pack + cópia, knobs; nota "correção de conteúdo vale para eventos futuros — reprocesso histórico é operação explícita" (R5 do PLAN).
2. Coleção: CRUD `NotificationTargets`, `copyContentPack`, consulta `Findings`/`Notifications`.
3. Contrato de erro: `rule_pack_content_immutable`, `channel_destination_invalid`.
4. `job-queue.md` §2/§5.1: knobs novos + políticas `pack-sync`/`digest-schedule` na tabela.
5. Runbook §5.3: Mail Destination central (receita), SQLs de diagnóstico (Findings por status, Notifications/deliveryId), troubleshooting (`ACCEPTED_NO_ID` ≠ falha).

### Validação da Etapa 8

**Estática:**

- [ ] `grep -n "DIGEST_EVERY_MINUTES" docs/runtime/job-queue.md` → presente; `grep -n "ACCEPTED_NO_ID" docs/api/03_Classificacao_e_Notificacao.md` → semântica documentada
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação.

---

## ETAPA 9 — Validação consolidada local (Complexidade: Baixa)

**Arquivos:** somente execução.

**Runtime (obrigatória):**

- [ ] `npm test` → 16 suítes (13 F0–F4 + 3 novas) `passed, 0 failed`, exit 0 (contagens na tabela de findings)
- [ ] `npx cds compile db` exit 0 · `mbt build` → mtar OK · validação F16 (tgz do sidecar: entidades novas presentes, zero `platform`)

---

## ETAPA 10 — Deploy + cadeia A em us10-001 (Complexidade: Média)

**Arquivos:** somente execução (+ runbook).

1. `cf deploy` (upgrade de frota re-medido — agora com as tabelas novas).
2. Ativos do operador (§4.5 do PLAN; a destination MAIL já estará criada — conferir): `SMTP_MAIL` + ≥1 `NotificationTarget` real no tenant de teste.
3. Cadeia A, elos 1–5, com outputs colados na tabela de findings:

### ✅ Cadeia A observada em us10-001 (2026-08-08, tenant `90ea880a-…9715`)

```
[pack-sync] regra 'Service key / binding emitido' criada (pack btp-audit-baseline v1.0.0 → v1.0.1)
[pack-sync] regra 'Service key emitida' desativada (saiu do catálogo — v1.0.0 → v1.0.1)
[classifier] source=e9dbdfe8-… rules=6 classified=526 matched=3 suppressed=28
[mail-channel] destino=1 veredito=SENT id=<d2961a22-96ac-2e2c-688b-0a2b2e7357d4@mavhub.com>
[digest] notification=840d91b9-… findings=7 outcome=SENT deliveryId=<d2961a22-…@mavhub.com>
[worker] ciclo 17: 1 tenant(s), 1 claim(s), 1 ok, 0 falha(s), 0 posse(s) perdida(s)
```

| Elo | Evidência real |
|---|---|
| 1. Pack-sync corrigiu o conteúdo | `ContentPacks`: `version='1.0.1'`, `lastSyncAt='2026-08-08T21:15:17.801Z'`, `lastSyncOutcome='v1.0.1: 0 atualizada(s), 1 criada(s), 1 desativada(s)'`; `RuleVersions` com `publishedBy='pack-sync'` e nota `pack btp-audit-baseline v1.0.0 → v1.0.1 (regra nova)`; a regra ativa passou a casar **`service-binding`** (a morta ficou desativada, nunca apagada) |
| 2. Classificação real | **530 eventos** classificados (526 da fonte AUDITLOG + 4 da fonte órfã); `EVENTOS_PENDENTES: 0`; `Findings` = **37** (`NOTIFIED: 7`, `SUPPRESSED: 30`) — o cooldown agiu 30× sozinho, exatamente a supressão que a P3 promete |
| 3. Digest agendado e executado | `digest-schedule` enfileirou `131f7428-…`; o **worker** (não o smoke) reivindicou e executou: `ciclo 17: 1 claim, 1 ok` |
| 4. Entrega com prova | `Notifications`: `status='SENT'`, `deliveryId='<d2961a22-96ac-2e2c-688b-0a2b2e7357d4@mavhub.com>'` (messageId REAL do SMTP), `findingCount=7`, `reason=null`, `sentAt='2026-08-08T21:15:55.887Z'` |
| 5. E-mail na caixa | destinatário tipado `viniciuslfta@hotmail.com` — mesmo endereço confirmado como recebido na probe 0.4 |
| — Kill-switch | `SETTINGS: []` — linha ausente = habilitado (default implícito funcionando em produção, sem seed) |

**Runtime (obrigatória — outputs REAIS):**

- [ ] Elo 1: SQL da regra corrigida + `RuleVersions.publishedBy='pack-sync'` + `ContentPacks.version='1.0.1'` (1º tick da política)
- [ ] Elo 2: SCAN → log `classified=N matched=M` + `SELECT STATUS, COUNT(*) FROM ..._MAV_CONTEXT_FINDINGS GROUP BY STATUS` (a regra corrigida casa os 20× `service-binding.changed`)
- [ ] Elo 3: `Jobs` DIGEST `COMPLETED`; Elo 4: `SELECT STATUS, DELIVERYID, FINDINGCOUNT FROM ..._MAV_CONTEXT_NOTIFICATIONS` → `SENT` + messageId real
- [ ] Elo 5: e-mail RECEBIDO pelo operador (confirmar assunto + messageId do header)
- [ ] TC-CTX-6 em runtime: novo evento da mesma (rule, source) dentro do cooldown → `SUPPRESSED` sem nova notificação
- [ ] Impossível (destination MAIL ausente)? → `DT-VALIDATION-RUNTIME-PENDING-01` (comando + output esperado + bloqueador); par NÃO arquiva

---

## ETAPA 11 — /close-dt + registries + arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/*`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN.

1. **`/close-dt DT-CTX-PACK-UPGRADE-01`** com as 3 portas provadas (prova de runtime = elo 1 da cadeia A): RESOLVIDA primeiro (guarda E call site com `arquivo:linha`; teste discriminador M4/M5), depois REMOÇÃO de CONSOLIDADA/PENDENTES (contagens atualizadas; seção §4 sai se ficar vazia — política "remover, não tachar").
2. DTs novas residuais (se houver) → CONSOLIDADA+PENDENTES no mesmo ato.
3. Reavaliar gatilhos das represadas (PURGE-QUEUE, TIER-FLOOR) e registrar resultado.
4. Nota de fecho no PLAN (`✅ EXECUTADO E VALIDADO EM RUNTIME` + Status Executado) e `mv` do par para `done/`; corrigir caminhos relativos e links cruzados (`grep -rln "work/PROMPT_CTX_CLASSIFY_NOTIFY\|work/PLAN_CTX_CLASSIFY_NOTIFY" docs/ srv/ test/ | grep -v done`).

### Validação da Etapa 11

- [ ] `grep -rn "DT-CTX-PACK-UPGRADE-01" docs/debt/` → **0**; `grep -c "DT-CTX-PACK-UPGRADE-01" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥1
- [ ] `grep -rn "~~" docs/debt/` → 0; contagens dos headings corretas
- [ ] `ls docs/work/done/PROMPT_CTX_CLASSIFY_NOTIFY.md docs/work/done/PLAN_CTX_CLASSIFY_NOTIFY.md` → presentes (ou nota `parcial` com gatilho)
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — registries e arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação + PROBE do mail-client (bloqueador p/ 5–7) | Média | leitura + scratchpad |
| 1 | Emendas master/ROTEIRO (F5b, Notifications-nota, Targets) | Baixa | docs |
| 2 | Schema (4 novas + 2 alteradas + types) | Média | db/schema.cds |
| 3 | Pré-etapa ADR-0022 (syncPlan/guards/cópia/política/bump) | Alta | srv/lib, srv/service, packs, test |
| 4 | Classificador + call site no SCAN | Alta | srv/lib, srv/connectors, test |
| 5 | Canal central + renderer (harvest; pós-probe) | Média | srv/lib/notify |
| 6 | Executor DIGEST + digest-schedule + knobs | Alta | srv/lib/notify, connectors, settings |
| 7 | Integração + mutações M1–M5 | Alta | test/integration |
| 8 | Docs API + parâmetros + coleção | Baixa | docs |
| 9 | Validação consolidada local | Baixa | execução |
| 10 | Deploy + cadeia A (elos 1–5) us10-001 | Média | execução + runbook |
| 11 | /close-dt + registries + arquivamento | Trivial | registries + par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → (5 aguarda probe 0.4) → 6 → 7 → 8 → 9 → 10 → 11. 3 e 4 são independentes entre si; 1 pode correr em paralelo a 2.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F8 | 10 | Média | **Renomear regra no catálogo vira "removida + nova"**: o `syncPlan` casa por `name`, e a correção da F4 mudou o nome ("Service key emitida" → "Service key / binding emitido"). Em runtime o sync desativou a antiga e criou a nova — funcionalmente correto e seguro (nada apagado, achados históricos preservados), mas **o cliente perde o estado operacional** daquela regra (a nova nasce com defaults `enabled/notify/cooldown`) | Rename de conteúdo silenciosamente reseta a escolha do cliente naquela regra | Registrado como **DT-CTX-PACK-RULEKEY-01**: chave estável (`ruleKey` no JSON do pack) para casar por identidade, não por rótulo. Não bloqueia — o comportamento atual é conservador; a decisão de chave é de produto e vale ser tomada antes de o catálogo crescer |
| F5 | 7 | **Alta (produto)** | **`req.subject` não carrega o `where` de UPDATE/DELETE programático** — `SELECT.from(req.subject)` devolve a ENTIDADE INTEIRA quando o alvo vem por where-clause (só resolve certo por chave). Descoberto pela mutação M5 não discriminar: ao escrever o teste do guard com **duas** regras (uma PACK, uma USER), a alteração da regra do cliente passou a ser recusada por causa da outra linha. **Os guards de baseline e de cadência da F2 nasceram com o mesmo furo** — invisível porque os testes daquela frente usavam uma linha por cenário | Guard recusa escrita legítima (falso positivo) e valida estado de linha errada; em produção, a UI (OData, por chave) escaparia, mas qualquer caminho programático não | Helper único `targetsOf(req, columns)` combinando `req.subject` + `req.query.<op>.where` (contrato medido); aplicado nos **3** guards (dimensão de conteúdo, baseline, cadência); testes com 2+ linhas (TC-F5-5/5b/5c) e mutação M5 agora discriminam; **pitfall §3.0b** novo |
| F6 | 7 | Média | Três mutações (M3/M4/M5) **não discriminaram** na primeira rodada — cada uma denunciou um buraco de cobertura, não um guard supérfluo: o claim só era exercitado sem concorrência (M3), `contentOf` nunca recebia campo de estado porque o catálogo não os traz (M4), e não havia teste do 403 do guard de dimensão (M5) | Guards "protegidos" por testes que passariam com o guard removido | Casos novos: TC-F5-3e (dois claims concorrentes via `Promise.all` — prova que o guard `status='NEW'` impede o mesmo achado em dois e-mails), TC-F5-4b (`contentOf` com estado presente na entrada), TC-F5-5/5b/5c (403 por dimensão, baseline, regra USER) |
| F7 | 7 | Média | `copyOneRule` inferia o ID da cópia do retorno do INSERT (`created?.results?.[0]?.values?.[0] ?? …`) — shape que varia por adaptador. Com `undefined`, o `UPDATE … set({currentVersionNo}) .where({ID: undefined})` perderia o filtro e atingiria **todas** as regras | Escrita em massa silenciosa a partir de uma action de cópia | ID gerado explicitamente com `cds.utils.uuid()` antes do INSERT (padrão já usado no scan/digest); TC-F5-6 confere que o original não muda |
| F2 | 0.4 | **Alta (produto)** | **A L1 reproduzida ao vivo:** `sendMail` resolve normalmente quando o SMTP RECUSA a mensagem (`550`/`554`) — 2 de 3 envios da probe teriam virado **falso `SENT`** se o guard fosse "não lançou = enviado". O `messageId` sozinho também não basta: há rejeição com `rejected: undefined` | Notificação "entregue" que nunca chegou — o defeito que a L1 catalogou | Guard de **3 sinais** (messageId + rejected vazio + response 2xx) medido e colado na probe 0.4; TC-CTX-7 ganha os 3 shapes REAIS como fixture (não inventados); mutação M2 |
| F3 | 0.4 | Média | Destination `SMTP_MAIL` **não tem `mail.smtp.from`** → envio sem `from` explícito é recusado com `550 … domain  is not allowed` (domínio vazio). Só `no-reply@mavhub.com` é aceito pelo servidor do provider | Canal inoperante sem knob de remetente | `NOTIFY_MAIL_FROM` obrigatório com default medido `no-reply@mavhub.com`; runbook §5.3 registra o domínio verificado |
| F4 | 0.4 | Info | Em destination **MAIL** as propriedades vêm no nível RAIZ de `originalProperties` (`mail.smtp.host`, `mail.user`, …), diferente das HTTP (que usam `originalProperties.destinationConfiguration` — pitfall §4.9) | Leitura no nível errado devolveria `undefined` sem erro | `additionalProperties()` da F4 já cobre os dois níveis; validação de tipo usa `destination.type` (raiz); pitfall §4.9 ganha a nota na ETAPA 8 |
| F1 | 0 | Média | `@sap-cloud-sdk/mail-client` está na **major 3** (3.24.0; depende de `connectivity@^3`) enquanto o resto do SDK do repo é 4.8.0 — o PLAN presumia `^4` | Segunda cópia do connectivity (3.x) na árvore, interna ao mail-client; risco de incompat ao passar destination resolvida no v4 para API v3 | Dep fixada `^3` (mesma major medida em produção pela referência — L1); desenho em 2 camadas na ETAPA 5 (validação nossa via 4.8; envio por `{destinationName}` resolvido internamente pelo v3); probe 0.4 prova o fim-a-fim |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|

---

## ATALHO DE VALIDAÇÃO PROFUNDA

**Categoria:** CRÍTICO (máquina de estados de notificação + contrato de entrega + pack-sync sobre baseline + escrita transacional de Findings).

### Resumo de mudanças

- 4 entidades novas (Findings/Notifications/CooldownStates/NotificationTargets) + `Events.classifiedAt` + trilha em ContentPacks.
- Registry ganha executor `DIGEST` e políticas `pack-sync`/`digest-schedule`.
- Classificação como estágio idempotente no fecho do SCAN (antes do watermark).
- Canal central via Mail Destination + `@sap-cloud-sdk/mail-client` com guard anti-falso-SENT.
- Guards por dimensão conteúdo×estado em regras PACK + cópia com proveniência.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Coluna | `Events.classifiedAt` | preenchido para TODO evento após um SCAN | `SELECT COUNT(*) FROM ..._MAV_CONTEXT_EVENTS WHERE CLASSIFIEDAT IS NULL` → 0 (pós-fecho) |
| Linhas | `Findings` | `NEW/SUPPRESSED/NOTIFIED` coerentes; UNIQUE `(event, rule)` | `SELECT STATUS, COUNT(*) ... GROUP BY STATUS` |
| Linha | `Notifications` | `SENT` com `DELIVERYID` = messageId do SMTP (nunca UUID v4 interno) | SELECT + comparar com header do e-mail recebido |
| Registry | executores/políticas | `['SCAN','DIGEST']` + 3 políticas no log de boot | `cf logs ... \| grep executoresRegistrados` |
| Pack | `ContentPacks` | `version='1.0.1'`, `lastSyncAt` recente | SELECT no container do tenant |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno verificado | Source de verdade |
|---|---|---|---|
| @sap-cloud-sdk/mail-client | `sendMail(dest, mailConfig)` | resolve sem lançar; messageId pode faltar — shape EXATO da probe 0.4 | probe 0.4 + `node_modules/...:linha` (ETAPA 0.5) |
| rule-evaluator (interno F2) | `compile(def).test(evt)` / `evaluate(def, evts)` | `{evaluated, matched, sample}`; def inválida lança | `srv/lib/rule-evaluator.js:84-149` |
| job-queue (interno F3) | `enqueue`/`affectedRows` | `{ID}` / número seguro (0 em shape desconhecido) | `srv/lib/job-queue.js:55/169` |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| `Findings` vazio com eventos novos e regras publicadas | call site do classifier ausente no fecho OU `cds.model` (pitfall §3.0a) |
| Todo evento re-suprimido / nenhum SUPPRESSED nunca | chave do cooldown errada ou consulta antes do arm (M1) |
| `Notifications SENT` com UUID no deliveryId | violação da Diretiva 8 — guard L1 removido (M2) |
| E-mails duplicados no mesmo ciclo | guard `status='NEW'` do claim (M3) ou política sem predicado anti-dup |
| `enabled` do cliente resetado após deploy de pack | pack-sync escrevendo estado (M4) |
| Digest nunca dispara com Findings NEW presentes | predicado da política (cadência/`sentAt`) ou knob DIGEST_EVERY_MINUTES |

### Comandos de smoke profundo

```bash
# 1) Estados do pipeline (túnel runbook §4)
SELECT STATUS, COUNT(*) FROM <schema>.MAV_CONTEXT_FINDINGS GROUP BY STATUS;
SELECT STATUS, DELIVERYID, FINDINGCOUNT, SENTAT FROM <schema>.MAV_CONTEXT_NOTIFICATIONS ORDER BY SENTAT DESC LIMIT 5;
# 2) Pack-sync
SELECT PACKID, VERSION, LASTSYNCAT, LASTSYNCOUTCOME FROM <schema>.MAV_CONTEXT_CONTENTPACKS;
SELECT RULE_ID, VERSIONNO, PUBLISHEDBY FROM <schema>.MAV_CONTEXT_RULEVERSIONS ORDER BY PUBLISHEDAT DESC LIMIT 5;
# 3) Backlog de classificação
SELECT COUNT(*) FROM <schema>.MAV_CONTEXT_EVENTS WHERE CLASSIFIEDAT IS NULL;
```

### Cobertura runtime conhecida

- **Suíte default:** test-pack-sync/test-classifier/test-notify-pipeline cobrem TC-F5-1..6, TC-CTX-6/7/22a com canal stub (sqlite).
- **Smoke manual obrigatório:** cadeia A elos 4–5 (SMTP real + caixa de e-mail) — só existem contra a Mail Destination do operador (ETAPA 10).
