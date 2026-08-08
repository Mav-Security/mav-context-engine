# PLAN — F5: Classificação + notificação (pré-etapa de packs ADR-0022, Findings/cooldown, digest anti-falso-SENT, canal central)

**TL;DR:** Fechar o ciclo de valor do produto: os `Events` reais da F4 passam a ser **classificados** contra `RuleVersions` publicadas (→ `Findings`, com cooldown na origem) e **notificados** por digest via canal central do provider (Mail Destination `SMTP_MAIL`, ADR-0006; o cliente pode desligar o envio — P11) com o contrato **anti-falso-SENT** (L1) — a cadeia de observação A provada em us10-001 até o elo de e-mail com id real de entrega. Abre com a **pré-etapa do ADR-0022** (ciclo de vida de content packs: guards conteúdo×estado, cópia com proveniência, política `pack-sync`, trilha local, bump do baseline para `1.0.1`) — classificar contra conteúdo desatualizado contaminaria a primeira cadeia real, e o 1º sync corrige a regra morta do tenant DEV (finding F5/F13 da F4).
**Status:** **Executado** *(aprovado e executado em 2026-08-08)*

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME (2026-08-08)
>
> **Entregue:** o ciclo de valor do produto fechou em us10-001. O `pack-sync` trouxe o tenant para o catálogo `1.0.1` (a regra morta da F4 saiu de cena e a corrigida passou a casar `service-binding`), **530 eventos reais foram classificados** (`EVENTOS_PENDENTES: 0`), o cooldown suprimiu **30** achados sozinho, e o **worker** — não o smoke — reivindicou o job `DIGEST` e entregou o e-mail: `Notifications.status='SENT'` com `deliveryId='<d2961a22-…@mavhub.com>'`, o **messageId real do SMTP**. Suíte 16/16; mutações M1–M6 provadas com reversão conferida por hash.
>
> **O que a execução ensinou (três defeitos que a suíte verde não mostrava):**
> 1. **`req.subject` não carrega o `where`** de UPDATE/DELETE programático — `SELECT.from(req.subject)` devolve a entidade inteira quando o alvo vem por where-clause. Descoberto porque a mutação M5 *não* derrubava nada: ao escrever o teste do 403 com **duas** regras (uma PACK, uma do cliente), a escrita legítima passou a ser recusada por causa da outra linha. **Os guards de baseline e de cadência da F2 nasceram com o mesmo furo**, invisível porque aqueles testes usavam uma linha por cenário. → helper único `targetsOf()`, aplicado nos 3 guards; **pitfall §3.0b**.
> 2. **Três mutações não discriminaram na primeira rodada** (M3/M4/M5) — cada uma denunciou cobertura ausente, não guard supérfluo: claim sem concorrência, `contentOf` que nunca recebia campo de estado, e o 403 sem teste. → TC-F5-3e (dois claims em `Promise.all`), TC-F5-4b, TC-F5-5/5b/5c.
> 3. **`copyOneRule` inferia o ID do retorno do INSERT** — shape que varia por adaptador; com `undefined`, o UPDATE seguinte perderia o filtro e atingiria todas as regras. → ID gerado explicitamente.
>
> **O que a probe do canal pagou (ETAPA 0.4):** 4 envios reais pelo SMTP do provider, **3 recusados** (`550`/`554`) **sem o cliente lançar exceção**. Um veredito por "não deu erro" produziria 3 entregas fantasma — a lição L1 reproduzida ao vivo. O guard nasceu com **três sinais** (id real + nada rejeitado + resposta 2xx), e os 4 shapes viraram fixtures do TC-CTX-7 (inclusive o `550` com `rejected: undefined`, que derrubaria um guard de dois sinais).
>
> **Divergências do plano, todas registradas:** o `mail-client` está na major **3** (não acompanhou o SDK 4) — fixado `^3`, que é a mesma major onde a referência mediu a L1; o `from` é **obrigatório** (a destination não carrega `mail.smtp.from`); e em destination MAIL as propriedades vêm no nível raiz de `originalProperties`, diferente das HTTP.
>
> **DT fechada:** `DT-CTX-PACK-UPGRADE-01` (prova de runtime = elo 1 desta cadeia). **DT aberta:** `DT-CTX-PACK-RULEKEY-01` — o sync casa regras por `name`, então renomear vira "removida + nova" e reseta o estado operacional daquela regra; decisão de contrato do catálogo, melhor tomada antes de o catálogo crescer.
**Dependências:** [`PLAN_CTX_MASTER.md`](../PLAN_CTX_MASTER.md) §4.2/§8-F5 · [`ROTEIRO_IMPLEMENTACAO.md`](../../ROTEIRO_IMPLEMENTACAO.md) §4.6 (inclui o item 0 — pré-etapa) · F4 executada ([`done/PLAN_CTX_INGESTAO.md`](PLAN_CTX_INGESTAO.md)) · ADRs [0006](../../architecture/adr/ADR-0006-canal-de-notificacao.md) (canal central default; anti-falso-SENT; sem anexo), [0016](../../architecture/adr/ADR-0016-job-orchestration-unica.md) (mecânica única de fila), [0022](../../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) (packs built-in + sync + cópia), [0020](../../architecture/adr/ADR-0020-validacao-em-duas-camadas-sem-qas.md) (probe de contrato) · Lições **L1** (falso SENT), **L9** (destinos tipados), **L10** (validação no service) · Harvest: [master §1.5-②](../PLAN_CTX_MASTER.md) · DT que esta frente fecha: [DT-CTX-PACK-UPGRADE-01](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md).
**Escopo:** Schema (5 entidades novas + 2 alteradas) | Service (guards de pack, actions de cópia, targets) | Worker (executor `DIGEST`, políticas `pack-sync` e `digest-schedule`, estágio de classificação no SCAN) | MTA (sem resource novo — reusa `-destination`) | Testes | Docs/API. **Sem** ANS e **sem** destination própria do tenant (→ F5b, §0.1), **sem** UI (F7).
**Arquivos afetados:**
- `db/schema.cds` — entidades `Findings`, `Notifications`, `CooldownStates`, `NotificationTargets`, `NotificationSettings` (NOVAS); `Events.classifiedAt` e trilha de sync em `ContentPacks` (alteradas); types `FindingStatus`/`NotificationStatus`/`ChannelType`
- `srv/service.js` — guards por dimensão conteúdo×estado em `Rules`; actions `copyContentPack`/`copyRule`; CRUD de `NotificationTargets` (validação de e-mail — L10)
- `srv/service.cds` — projeções/actions novas
- `srv/lib/content-packs.js` — diff catálogo×instalado (`syncPlan`) para a política `pack-sync`
- `srv/lib/classifier.js` — **NOVA**: estágio de classificação (eventos `classifiedAt IS NULL` → avaliador F2 → `Findings` + cooldown)
- `srv/lib/notify/digest.js` — **NOVA**: executor `DIGEST` (claim set-based de Findings, renderização, envio, anti-falso-SENT)
- `srv/lib/notify/mail-channel.js` — **NOVA**: canal central (Mail Destination do provider via ponto único de destinations; `@sap-cloud-sdk/mail-client`)
- `srv/lib/notify/renderer.js` — **NOVA** (harvest §1.5-②): digest HTML/texto adaptado do renderer do Sentinel + sanitize
- `srv/connectors/scan.js` — call site do estágio de classificação no fecho (antes do watermark)
- `srv/connectors/index.js` — registra executor `DIGEST` + políticas `pack-sync` e `digest-schedule`
- `srv/packs/btp-audit-baseline.v1.json` — bump `1.0.1` (propaga a correção `service-binding` da F4)
- `package.json` — dep nova `@sap-cloud-sdk/mail-client` **^3** (major 3 — o mail-client não acompanhou a 4; medido na ETAPA 0)
- `test/lib/test-classifier.js`, `test/lib/test-pack-sync.js`, `test/integration/test-notify-pipeline.js` — **NOVOS**
- `docs/api/03_Classificacao_e_Notificacao.md` + `docs/api/requests/notificacao.http` — **NOVOS**; `00_Contrato_de_Erro.md`, `docs/runtime/job-queue.md`, runbook §5.3 — atualizados

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Pré-etapa de packs é a abertura da frente** (decisão do operador, 2026-08-08; ADR-0022 Aceito): guards por dimensão (conteúdo da MAV imutável em `origin: PACK`; estado operacional do cliente preservado; baseline não-desativável), cópia com proveniência, política `pack-sync` publicando `RuleVersion` local a cada update (snapshot de auditoria por tenant), trilha em `ContentPacks`, bump do baseline para `1.0.1` | O 1º sync real corrige a regra `servicekey` morta do tenant DEV — e É a prova de runtime que fecha a [DT-CTX-PACK-UPGRADE-01](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md); nenhuma classificação roda antes do sync na cadeia A |
| P2 | **Classificação vive no executor SCAN** (master §4.2 fixa o pipeline ler→normalizar→persistir→classificar; a F4 §3.1 reservou exatamente este call site) — como estágio idempotente sobre `Events.classifiedAt IS NULL`, nunca acoplado ao laço de inserção | Crash-safe por construção: evento inserido e não classificado é pego na execução seguinte (o dedupe da UNIQUE não re-insere, mas o estágio não depende de inserção — TC-F5-2); a porta push da F4b herda a classificação de graça (INGEST insere, o estágio varre) |
| P3 | **Cooldown na origem** (master P3/TC-CTX-6): chave v1 = `(rule, source)`; match dentro do cooldown → `Findings.status = SUPPRESSED` e **nenhum** efeito de notificação; cooldown arma no PRIMEIRO match notificável (`Rules.cooldownMinutes`) | Única supressão automática do produto; supressão é dado visível (Finding existe), nunca silêncio |
| P4 | **Digest = job `DIGEST` na fila única** (kind já existe no enum da F3); agendamento pela política `digest-schedule` do worker (mesma mecânica de `scan-recovery`): enfileira quando há `Findings NEW` notificáveis E não há job `DIGEST` vivo E o último envio ≥ cadência (knob `DIGEST_EVERY_MINUTES` no registry de settings, default 60, piso 15) | Nenhum timer novo; retry/lease/fencing herdados da lib única (ADR-0016); tenant sem achados não gera job |
| P5 | **`Notifications` é REGISTRO de entrega, não segunda fila** — a fila é o job `DIGEST` (mecânica única, ADR-0016). O texto do master §2.2 ("estados com lease/fencing") antecede a F3 e será **emendado na execução** (nota na linha da entidade) | Uma linha por envio tentado/efetivado; estados `PENDING → SENT \| ACCEPTED_NO_ID \| FAILED`; sem claim/lease próprios |
| P6 | **Anti-falso-SENT** (L1/ADR-0006 §3, TC-CTX-7): `SENT` só com identificador **real** do canal (`messageId` do SMTP); aceito-sem-id → `ACCEPTED_NO_ID` com motivo tipado; UUID interno **nunca** ocupa `deliveryId`. O contrato real do `@sap-cloud-sdk/mail-client` (resolve sem lançar; shape do retorno) é **medido por probe na ETAPA 0 do PROMPT** (ADR-0020 n3) — a referência provou em produção que ele resolve sem `messageId` | Guard + teste discriminador + mutação; a probe cola o shape antes do código do canal |
| P7 | **Canal v1 = central do provider** (ADR-0006 §1 — reconfirmado pelo operador em 2026-08-08: SMTP/ANS do cliente é fallback de cliente avançado, F5b): Mail Destination **do provider** — nome via env `NOTIFY_MAIL_DESTINATION`, default **`SMTP_MAIL`** (destination real já criada no subaccount provider) —, resolvida pelo ponto único `srv/lib/destinations.js` (sem exigência de `MAV.connectorType` — contrato ADR-0019 é de FONTE; canal valida `Type: MAIL`). Destinatários **tipados** (L9): entidade `NotificationTargets` por tenant, validada no service (L10) | Zero-config para o tenant (destino é do provider); remetente fixo; digest **nunca anexa** artefato (ADR-0006 §4) — v1 lista os achados no corpo; link autenticado chega com a F7 |
| P8 | **Split F5/F5b**: ANS e destination própria do tenant (modos avançados do ADR-0006 §2) → **F5b `PLAN_CTX_NOTIFY_CANAIS_AVANCADOS`**, gatilho conferível: primeiro tenant com exigência contratual de canal próprio OU instância ANS disponível para teste. Aqui entra a ARQUITETURA de canal tipado (registry `ChannelType`, só `SMTP_CENTRAL` ativo) + TC-CTX-22a (fallback default); o TC-CTX-22 integral fecha na F5b. Master §8 e ROTEIRO §4.6 emendados na ETAPA 0 da execução | Mesma lógica do split F4/F4b aprovado: porta 3 exige sistemas que não existem hoje; a arquitetura nasce pronta para eles |
| P9 | **Harvest §1.5-② como base** (regras da §1.5 do master): `digest-email-renderer.js`, `email-sanitize.js`, `smtp-publisher.js` (anti-falso-SENT já implementado — referência do guard), padrões de `stream-enqueue.js` (cap por lote). Leitura dos fontes + post-mortems é sub-passo obrigatório (Diretiva 3) das ETAPAs que os adaptam; **import cross-repo proibido** (grep → 0) | Renderer/sanitize entram adaptados (pt-BR default v1); `event-builder`/`lang-resolver`/i18n multi-idioma ficam para quando houver consumidor de idioma por tenant |
| P11 | **O cliente pode DESLIGAR o envio de notificação** *(requisito do operador, 2026-08-08)*: kill-switch por tenant em entidade singleton `NotificationSettings.digestEnabled` (default `true`), no container do TENANT — é decisão operacional do cliente, não knob de plano (fica fora de `TenantSettings`, que vive no provider, e portanto **não** aciona o gatilho da DT-CTX-TIER-FLOOR-01). Desligado: a política `digest-schedule` **não enfileira** (nenhum job no-op recorrente) e a detecção continua — `Findings` seguem sendo gravados como `NEW` e visíveis (SQL hoje, UI na F7) | Sem isso, um tenant com baseline instalada **não teria como parar os e-mails**: `Rules.notify` é estado operacional editável, mas o ADR-0022 mantém baseline bloqueada — o desligamento granular por regra não alcança o caso. Guard na política + teste (TC-F5-8) + mutação M6 |
| P10 | **Minimalismo (invariante 11)**: `Findings.evaluatedAttributes` NÃO nasce ativo — é **reconstituível** (`Finding → Events.normalized + RuleVersions.definition`, ambos imutáveis/persistidos), logo entra COMENTADO `PENDENTE-CONSUMIDOR(IA-F*)`; `ChannelType.ANS`/`TENANT_SMTP` comentados `PENDENTE-CONSUMIDOR(F5b)` | `grep -c "PENDENTE-CONSUMIDOR" db/schema.cds` sobe de 1 para 4 (F6 + IA + 2×F5b), todos com serventia declarada |

*Sem correção de premissa herdada — §0.1 omitida (as premissas do ROTEIRO §4.6 conferem com o código: SCAN/watermark já entregues pela F4; itens 1 do roteiro reduzem-se ao estágio de classificação).*

---

## 1. Contexto

### 1.1 Estado atual

- F4 viva em us10-001: 456 `Events` reais no tenant DEV (`db/schema.cds:179` — sem `classifiedAt`); executor SCAN (`srv/connectors/scan.js`) fecha em `Events` **por desenho** (F4 §3.1: `grep -rn "rule-evaluator" srv/connectors/` → 0).
- Motor F2 pronto e provado contra dado real: `evaluate(definition, events)` puro (`srv/lib/rule-evaluator.js:135`) devolve `{evaluated, matched, sample}`; `dryRunRule` casou `trust.created` 1/456 e `rolecollection.created` 10/456 (runtime da F4).
- Fila única com registry de executores (`SCAN` registrado; `DIGEST` falha limpo `no_executor_for_kind`) e registry de **políticas** (`scan-recovery`) — `srv/worker/policies.js`, `loop.policyTick`.
- Packs: catálogo em `srv/packs/` (`content-packs.js:36` `catalog()`); instalação idempotente **sem sync** — o tenant DEV tem a regra 6 morta (`CONTAINS 'servicekey'`, matched=0/456 contra 20× `service-binding.changed` reais) — finding F5/F13 da F4, decidido pelo ADR-0022.
- Canal: resource `-destination` bindado a srv e worker (F4); nenhum canal de e-mail, nenhuma entidade de notificação.

### 1.2 Problema

O produto detecta… e engole: eventos reais são ingeridos e **nenhuma regra roda sobre eles fora do dry-run manual**; não existem `Findings`, cooldown, nem qualquer entrega. E a primeira classificação real rodaria sobre um pack com regra morta — por isso a pré-etapa do ADR-0022 abre a frente. A cadeia A do master (§5) — subscribe → SCAN → `Findings`/`Notifications` → e-mail com id real — não tem nenhum elo após `Events`.

### 1.3 Objetivo (verificável)

1. **Pack-sync provado com dados reais** (fecha DT-CTX-PACK-UPGRADE-01): após o deploy com baseline `1.0.1`, o 1º tick da política atualiza o tenant DEV — SQL mostra a regra 6 com `value='service-binding'`, `RuleVersions` ganhou versão nova com `publishedBy='pack-sync'`, `ContentPacks.version='1.0.1'` — e a regra passa a casar os 20 eventos reais.
2. **Classificação real**: após um SCAN, SQL em `MAV_CONTEXT_FINDINGS` mostra achados com `rule`+`versionNo` publicados e `status IN (NEW, SUPPRESSED)`; todo evento do tenant tem `classifiedAt` preenchido; 2º match da mesma `(rule, source)` dentro do cooldown → `SUPPRESSED` sem nova notificação (TC-CTX-6).
3. **Digest com prova real** (TC-CTX-7): job `DIGEST` envia e-mail pelo canal central; `Notifications` tem `status='SENT'` com `deliveryId` = **messageId real do SMTP** (nunca UUID interno); os `Findings` incluídos migram `NEW → NOTIFIED` com FK da notificação; e-mail chega na caixa do destinatário tipado.
4. **Guards de pack**: PATCH em campo de CONTEÚDO de regra `origin: PACK` → 403 tipado; PATCH em `enabled` de regra PACK não-baseline → 200; em baseline → 403; `copyContentPack` gera cópia `origin: USER` editável com proveniência.
5. **Cadeia A observada em DEV até o elo de e-mail** (corte declarado: elo de UI é F7, fechado no gate final — ROTEIRO §4.6 item 6).

---

## 2. Modelo de dados

Novos types: `FindingStatus` (`NEW|SUPPRESSED|NOTIFIED`), `NotificationStatus` (`PENDING|SENT|ACCEPTED_NO_ID|FAILED`), `ChannelType` (`SMTP_CENTRAL`; `ANS`/`TENANT_SMTP` comentados F5b).

| Entidade | Campos-chave | Notas |
|---|---|---|
| `Findings` **NOVA** | cuid; `event` (assoc `Events`, not null), `rule` (assoc `Rules`, not null), `versionNo` (Integer not null — junto com `rule` aponta a `RuleVersion` avaliada), `criticality` (cópia do snapshot — o digest ordena sem join), `status` (`FindingStatus`, default `NEW`), `detectedAt`, `notification` (assoc `Notifications`, nullable) | UNIQUE `(event, rule)` — o mesmo evento não gera 2 achados da mesma regra (re-classificação idempotente); `evaluatedAttributes` COMENTADO (P10) |
| `Notifications` **NOVA** | cuid; `status`, `channel` (`ChannelType`), `recipients` (String(1000) — snapshot dos targets no envio, para auditoria), `deliveryId` (String(255) — **só id real do canal**), `reason` (String(500) — motivo tipado do `ACCEPTED_NO_ID`/`FAILED`), `findingCount`, `sentAt` | Registro de entrega (P5), não fila |
| `CooldownStates` **NOVA** | key `(rule, source)`; `suppressUntil` (Timestamp not null) | Única supressão automática (P3) |
| `NotificationTargets` **NOVA** | cuid; `address` (String(255), validado no service — L10), `channel` (default `SMTP_CENTRAL`), `enabled` (default true) | Destinos tipados (L9/ADR-0006); CRUD exposto no MainService; **emenda ao master §2.2 na execução** (entidade nova no cardápio) |
| `NotificationSettings` **NOVA** | key `id` (String(10), singleton `'DEFAULT'`); `digestEnabled` (Boolean not null default true), `disabledBy`/`disabledAt` (trilha de quem desligou) | Kill-switch do cliente (P11): lido pela política `digest-schedule` ANTES de enfileirar; `@assert` de key fixa no service (nunca 2 linhas); toggle vira UI na F7 |
| `Events` **ALTERADA** | + `classifiedAt` (Timestamp, nullable) | Consumidor: estágio de classificação (P2) — `NULL` = pendente |
| `ContentPacks` **ALTERADA** | + `lastSyncAt` (Timestamp), + `lastSyncOutcome` (String(500)) | Trilha local do ADR-0022 regra 5 |

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Findings`, `Notifications`, `CooldownStates`, `NotificationTargets`, `NotificationSettings` | **NOVAS (criadas neste PLAN)** | `grep -n "entity Findings" db/schema.cds` → 0 hoje |
| `Events`, `Rules`, `RuleVersions`, `ContentPacks`, `Jobs` | **Existentes** | `db/schema.cds:179/114/148/163/203` |
| `classifier.js`, `notify/*` | **NOVAS (criadas neste PLAN)** | `srv/lib/` |
| `JobKind.DIGEST` | **Existente** (enum F3) | `db/schema.cds:60` |

Upgrade de frota aditivo (colunas/tabelas novas; `cds upgrade` medido a ~3 s/tenant nas frentes anteriores).

---

## 3. Arquitetura — decisões

### 3.1 Classificação: estágio idempotente por `classifiedAt` (decisão central)

| Critério | **A — estágio sobre `classifiedAt IS NULL` (escolhida)** | B — classificar no laço de inserção (por página) |
|---|---|---|
| Crash-safety | Evento inserido e não classificado é pego na próxima execução — nenhuma janela re-executada perde achado | Crash entre INSERT e classify: o dedupe impede re-inserção e o evento **nunca** é classificado (gap permanente e silencioso) |
| F4b (push) | INGEST herda a classificação de graça (mesmo estágio) | Push precisaria duplicar o laço |
| Custo | 1 coluna + 1 SELECT indexável por fonte | Zero coluna, mas correção impossível sem reprocesso manual |

**B rejeitada:** cria exatamente a classe de gap silencioso que a F4 pagou para aprender a evitar. **A escolhida** — invariantes: o estágio roda no FECHO do SCAN **antes** do watermark (janela só "fecha" com classificação em dia) e o SCAN continua sem importar o avaliador diretamente (`scan.js` chama `classifier.js`; quem importa `rule-evaluator` é o classifier — o grep do checklist F4 é atualizado para refletir o call site único).

### 3.2 Tabela de corrida — caminhos novos sobre `Findings`/`Jobs` (por tenant)

| Caminho | Periodicidade | Predicado de seleção | Estado que grava |
|---|---|---|---|
| estágio de classificação (fecho do SCAN) | evento, pós-inserção | `Events.classifiedAt IS NULL AND source = ?` (single-flight por fonte: claim da fila garante 1 SCAN por fonte) | `Findings NEW\|SUPPRESSED` + `Events.classifiedAt` |
| `digest-schedule` (política, tick 10 min) | 10 min × tenant | **`NotificationSettings.digestEnabled = true` (P11 — 1ª condição, curto-circuito)** E existe `Findings NEW` de regra `notify=true` E sem job `DIGEST` `QUEUED\|RUNNING` E último `Notifications.sentAt` ≥ cadência | INSERT `Jobs DIGEST QUEUED` — linha nova |
| executor `DIGEST` — claim de achados | no job | `UPDATE Findings SET notification=?, status='NOTIFIED' WHERE status='NEW' AND ...` (**set-based com guard de estado** — `affectedRows` diz quantos levou) | `NOTIFIED` + FK |
| cooldown (dentro do classifier) | no estágio | `CooldownStates(rule,source).suppressUntil > now` → SUPPRESSED; senão grava/renova `suppressUntil` | linha de cooldown (UPSERT) |

**Leitura mecânica.** Classificação não disputa com ninguém (single-flight por fonte via claim da F3). `digest-schedule` × executor DIGEST: janela check-then-insert (~ms) num tick de 10 min — pior caso 2 jobs `QUEUED`; o segundo encontra 0 `Findings NEW` (o claim set-based do primeiro já os levou) e completa como no-op logado. **Divergência aceita**: custo = 1 job vazio raro; unicidade estrutural exigiria UNIQUE parcial não-portável (mesma decisão da F4 §3.2). Cooldown não tem corrida real em v1 (só o classifier escreve, single-flight por fonte); a chave composta já protege o dia em que houver segundo escritor.

### 3.3 Diagrama (ASCII)

```
POLÍTICAS (worker, 10 min)                 FILA ÚNICA (F3)
 pack-sync ──diff catálogo×instalado──▶ RuleVersions novas (publishedBy=pack-sync)
 digest-schedule ──há NEW+cadência?──▶ Jobs DIGEST QUEUED ─┐
                                                           ▼
SCAN (F4) ─▶ Events ─▶ [classifier.js: classifiedAt IS NULL]        [digest.js]
                    evaluate(RuleVersion publicada, normalized)      claim set-based NEW→NOTIFIED
                    match? ─ cooldown(rule,source) ativo? ─ sim ─▶ Findings SUPPRESSED
                    │                                    └ não ─▶ Findings NEW + arma cooldown
                    └ sem match ─▶ só Events.classifiedAt            ▼
                                                        renderer (harvest) ─▶ mail-channel
                                                        Mail Destination central (provider)
                                                        messageId real ─▶ Notifications SENT
                                                        sem id ─▶ ACCEPTED_NO_ID + motivo (L1)
```

---

## 4. Implementação

### 4.1 Pré-etapa ADR-0022 (`content-packs.js`, `service.js`, política `pack-sync`)

- `content-packs.js` ganha `syncPlan(installedPack, catalogPack)` → `{ toUpdate: [{rule, contentFields}], toCreate: [...], toDeactivate: [...] }` — diff puro, testável sem banco.
- Guards por dimensão em `service.js` (before UPDATE/DELETE `Rules`): `origin='PACK'` + campo de CONTEÚDO (`field/operator/value/criticality`) no payload → 403 `rule_pack_content_immutable` (código novo); baseline → 403 também para estado (comportamento atual preservado). Guard via `SELECT.from(req.subject)` (lição F2/F6 — cobre where-clause).
- Actions `copyContentPack(packId)` / `copyRule(rule)`: criam `origin: USER`, `baselineProtected: false`, nome prefixado `"Cópia — "`, campos de proveniência `copiedFromPack`/`copiedFromVersion` (colunas novas em `Rules`? **Não** — proveniência vai no `note` da 1ª `RuleVersion` publicada da cópia + campos `pack`/`currentVersionNo` já existentes referenciam a origem; zero coluna nova).
- Política `pack-sync` (registrada em `connectors/index.js`): por tenant, para cada pack instalado com `version < catalog.version` → aplica o `syncPlan` (UPDATE conteúdo + `publishRule` interno gerando `RuleVersion` com `publishedBy='pack-sync'` e `note` citando a versão do pack; **preserva** `enabled/notify/cooldownMinutes` correntes; `toDeactivate` → `enabled=false` + note, nunca DELETE) → atualiza `ContentPacks.version/lastSyncAt/lastSyncOutcome`.

### 4.2 `srv/lib/classifier.js` (NOVA)

`classifyPending(db, { sourceId, batch = 500, now, logger })`:
1. Carrega snapshots publicados uma vez: `Rules` `enabled=true` com `currentVersionNo` + `RuleVersions.definition` (+ `RuleSources` — regra com vínculo restringe à fonte; sem vínculo vale para todas).
2. `SELECT` eventos `source_ID = ? AND classifiedAt IS NULL LIMIT batch` (laço até esgotar).
3. Por evento: `compile(definition).test(JSON.parse(normalized))` (API pura da F2); match → consulta/arma cooldown `(rule, source)` → INSERT `Findings` (`NEW` ou `SUPPRESSED`; `isUniqueViolation` em `(event, rule)` → ignora, re-execução idempotente) — depois `UPDATE Events SET classifiedAt = now WHERE ID = ? AND classifiedAt IS NULL`.
4. Devolve `{ scanned, matched, suppressed }` para o log do fecho do SCAN.

Call site em `scan.js` (fecho, ANTES do guard de watermark): `await classifier.classifyPending(db, { sourceId: source.ID, ... })`.

### 4.3 `srv/lib/notify/` — digest, canal e renderer

- `digest.js` — executor `DIGEST`: claim set-based (§3.2) com cap `DIGEST_MAX_FINDINGS` (default 50; excedente fica `NEW` para o próximo ciclo, e o corpo declara "e mais N"); carrega targets `enabled=true` (nenhum → completa no-op logado, devolve os Findings a `NEW` — UPDATE reverso com guard); renderiza (renderer harvest, pt-BR v1, ordenado por criticality); envia por `mail-channel`; grava `Notifications` conforme resultado (P6). Falha de envio → `Notifications FAILED` + throw (retry da fila; Findings já `NOTIFIED` com FK → **não** re-enviados em duplicidade: o retry reprocessa a MESMA notificação `PENDING/FAILED` — id do payload do job).
- `mail-channel.js`: resolve a Mail Destination central (`destinations.js`, valida `Type: 'MAIL'` → erro tipado `channel_destination_invalid`); envia via `@sap-cloud-sdk/mail-client` (`sendMail`) com timeout; devolve `{ deliveryId | null, raw }` — o **shape medido pela probe da ETAPA 0** decide onde o messageId vive.
- `renderer.js`: harvest de `digest-email-renderer.js` + `email-sanitize.js` do Sentinel (adaptado: modelo `Findings`+`normalized`, pt-BR, sem orgUnits); saída `{ subject, html, text }`.

### 4.4 Knobs (registry de settings, defaults em código)

`DIGEST_EVERY_MINUTES` (60, piso 15), `DIGEST_MAX_FINDINGS` (50), `NOTIFY_MAIL_DESTINATION` (**`SMTP_MAIL`**), `NOTIFY_MAIL_FROM` (**`no-reply@mavhub.com`** — medido na probe: único domínio aceito pelo SMTP do provider). Envs documentadas em `docs/runtime/job-queue.md` §2 na mesma janela. *(O kill-switch da P11 é DADO do tenant — `NotificationSettings`, editável pelo cliente —, nunca env.)*

### 4.5 Ativos de plataforma (ato do operador, guiado na etapa de runtime)

Mail Destination **`SMTP_MAIL`** (Type `MAIL`, SMTP real do provider) no subaccount provider — **já criada em 2026-08-08**; ≥1 `NotificationTarget` no tenant de teste (e-mail real do operador) — a porta 3 exige e-mail **recebido** com messageId real.

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Ação | Esperado |
|---|---|---|---|---|
| TC-F5-1 (unit) | Classificação básica | 3 eventos (1 casa), snapshot publicado | `classifyPending` | 1 `Finding NEW` com `versionNo` correto; 3 `classifiedAt` preenchidos; re-execução → 0 novos (idempotente) |
| TC-F5-2 (unit) | Crash-safety do estágio (P2) | evento inserido SEM classify (simula crash) | próxima execução | evento classificado — `classifiedAt IS NULL` foi pego |
| TC-CTX-6 (integr.) | Cooldown na origem | regra cooldown=60; 2 matches na janela | classifier 2× | 1º `NEW` (arma cooldown), 2º `SUPPRESSED`; digest inclui só o 1º |
| TC-F5-3 (integr.) | Digest fim-a-fim (stub de canal) | 3 NEW + 1 SUPPRESSED + targets | executor DIGEST | claim leva só os 3 NEW→`NOTIFIED`+FK; corpo ordenado por criticality; cap respeitado; zero targets → no-op e Findings de volta a NEW |
| TC-CTX-7 (integr.) | **Anti-falso-SENT (L1)** | stub do canal devolve: id real / null / throw | executor 3× | `SENT`+deliveryId real / `ACCEPTED_NO_ID`+motivo (deliveryId NULL) / `FAILED`+retry; **nunca** UUID interno em deliveryId |
| TC-F5-4 (integr.) | Pack-sync (ADR-0022) | pack instalado v1.0.0 (regra editada em `enabled`), catálogo v1.0.1 | política | conteúdo sobrescrito + `RuleVersion` nova `publishedBy='pack-sync'`; `enabled` local preservado; cópia `origin USER` intocada; `ContentPacks` 1.0.1+trilha |
| TC-F5-5 (unit) | Guards por dimensão | regra PACK não-baseline e baseline | PATCHes | conteúdo→403 `rule_pack_content_immutable`; estado não-baseline→200; estado baseline→403; regra USER→tudo 200 |
| TC-F5-6 (unit) | Cópia com proveniência | pack instalado | `copyContentPack` | regras `origin USER` editáveis; note da v1 cita pack+versão; original intocado |
| TC-CTX-22a (integr.) | Fallback de canal | sem config avançada | digest | canal resolve `SMTP_CENTRAL`/destination default (integral na F5b) |
| TC-F5-7 (unit) | Targets validados (L9/L10) | CREATE com e-mail inválido | service | 400 tipado; enum de channel fechado |
| TC-F5-8 (integr.) | **Kill-switch do cliente (P11)** | `digestEnabled=false` + Findings NEW + targets válidos | política `digest-schedule` 2× | **zero** jobs `DIGEST` enfileirados (nem no-op recorrente); `Findings` seguem `NEW` (detecção continua); religando o switch → job enfileirado no tick seguinte |

Mutações (PROMPT §6.7): M1 — remover consulta de cooldown → TC-CTX-6; M2 — aceitar sem id como `SENT` → TC-CTX-7; M3 — remover guard `status='NEW'` do claim → TC-F5-3; M4 — pack-sync sobrescrever `enabled` → TC-F5-4; M5 — remover guard de dimensão → TC-F5-5; **M6 — ignorar `digestEnabled` na política → TC-F5-8**.

### 5.2 Cadeia de observação A — auditoria vira e-mail (até o elo de e-mail; UI = F7)

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Pack-sync corrigiu o conteúdo | **SQL**: `SELECT VALUE FROM ..._MAV_CONTEXT_RULES WHERE NAME LIKE 'Service key%'` → `service-binding`; `RuleVersions` com `PUBLISHEDBY='pack-sync'` | política/`syncPlan` |
| 2 | SCAN classifica | log `[scan] ... classified=N matched=M suppressed=K`; **SQL**: `SELECT STATUS, COUNT(*) FROM ..._MAV_CONTEXT_FINDINGS GROUP BY STATUS` | classifier |
| 3 | Digest agendado e executado | `Jobs` kind DIGEST `COMPLETED`; log do executor | política `digest-schedule` |
| 4 | Entrega com prova | **SQL**: `SELECT STATUS, DELIVERYID, FINDINGCOUNT FROM ..._MAV_CONTEXT_NOTIFICATIONS` → `SENT` + messageId real | mail-channel/probe |
| 5 | E-mail na caixa | inspeção do e-mail recebido (destinatário = operador) — assunto, achados, criticality | renderer/destination MAIL |
| 6 | Renderização final | **F7** — corte declarado (ROTEIRO §4.6 item 6) | — |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | SMTP real do provider não existe ainda em DEV (Mail Destination exige credencial de e-mail) | Porta 3 do elo 4/5 bloqueada | Ativo do operador declarado (§4.5) ANTES da etapa de runtime; sem ele → `DT-VALIDATION-RUNTIME-PENDING` e o par não arquiva (regra do DoD) |
| R2 | Contrato do `mail-client` divergir do presumido (onde vive o messageId; resolve-sem-lançar) | Guard L1 nasce errado | Probe bloqueadora na ETAPA 0 do PROMPT contra a destination MAIL real; shape colado antes do código (padrão F4) |
| R3 | Digest gigante (1º ciclo pode ter centenas de NEW) | E-mail intragável/recusado | Cap `DIGEST_MAX_FINDINGS` (50) + "e mais N"; excedente flui nos ciclos seguintes |
| R4 | Classificação de backlog grande no 1º fecho (456+ eventos) | SCAN estoura `runtimeCapSeconds` | Batch 500 por laço + o estágio continua no PRÓXIMO fecho (idempotente por `classifiedAt`); se estourar, o retry da fila retoma sem perda |
| R5 | Regra de pack recém-corrigida re-classifica eventos antigos? **Não** — eventos já têm `classifiedAt` | Falso "não detectou" histórico | Comportamento DECLARADO: correção de conteúdo vale para eventos futuros; reprocesso histórico é operação explícita (fora da v1, anotar na doc de API) |
| R6 | Duplo digest na corrida política×executor | E-mail duplicado | Claim set-based com guard `status='NEW'` (M3): o 2º job encontra 0 e completa no-op (§3.2) |
| R7 | Reputação do remetente central (R4 do master) | Spam | Remetente fixo, conteúdo restrito ao tenant, sem anexo (ADR-0006 §4) |

---

## 7. Checklist

- [ ] `grep -c "PENDENTE-CONSUMIDOR" db/schema.cds` → **4** (CANCELLED/F6 + evaluatedAttributes/IA + ANS/F5b + TENANT_SMTP/F5b) · `npx cds compile db` exit 0
- [ ] Guarda E call site (mutações M1–M6 provadas): cooldown `classifier.js:<linha>` E `scan.js:<linha>`; anti-falso-SENT `digest.js:<linha>` E stub TC-CTX-7; claim NEW `digest.js:<linha>`; dimensão `service.js:<linha>` E TC-F5-5; preserva-estado `content-packs.js:<linha>` E TC-F5-4; **kill-switch `digest.js`/política `<linha>` E TC-F5-8**
- [ ] Registry: `grep -n "register('DIGEST'" srv/connectors/index.js` → 1; `grep -cE "register\('(EXPORT|INGEST)'" srv/` → 0; políticas `pack-sync` e `digest-schedule` registradas
- [ ] Avaliador com call site único: `grep -rln "rule-evaluator" srv/ | grep -v service.js` → somente `srv/lib/classifier.js` (atualiza o item herdado da F4)
- [ ] SQL em STRING segue nos 2 pontos únicos: `grep -rnE "db\.run\((\`|')" srv/ | grep -vE "lib/job-queue.js|lib/platform-reader.js"` → 0
- [ ] Anti-falso-SENT estrutural: `grep -n "deliveryId" srv/lib/notify/digest.js` → nenhuma atribuição de `cds.utils.uuid`/aleatório; probe do mail-client colada no PROMPT (item grepável "shape medido em <data>")
- [ ] Harvest sem import: `grep -rn "sentinel/" srv/ db/ test/` → 0
- [ ] `npm test` → 0 FAIL (13 suítes F0–F4 sem regressão + 3 novas) · `npm run lint:docs` exit 0 · master §2.2/§8 e ROTEIRO §4.6 emendados (F5b + Notifications-nota + NotificationTargets)
- [ ] Runtime us10-001: objetivos 1.3-1..5 com outputs colados; DT-CTX-PACK-UPGRADE-01 fechada via `/close-dt` (RESOLVIDA primeiro; prova = elo 1 da cadeia A)

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Emendas aprovadas junto com o PLAN (master §2.2 nota Notifications + NotificationTargets + §8 linha F5b; ROTEIRO §4.6b) | docs |
| 1 | Schema (4 entidades + 2 alteradas + types) + compile + fronteiras | `db/schema.cds` |
| 2 | Pré-etapa packs: `syncPlan` + guards dimensão + copy actions + política + bump 1.0.1 + TC-F5-4/5/6 | `srv/lib/content-packs.js`, `srv/service.*`, `srv/packs/`, `test/lib/test-pack-sync.js` |
| 3 | `classifier.js` + call site no scan + TC-F5-1/2 + TC-CTX-6 | `srv/lib/classifier.js`, `srv/connectors/scan.js`, `test/lib/test-classifier.js` |
| 4 | PROBE do mail-client (ETAPA 0 do PROMPT executa antes; aqui o canal) + `mail-channel.js` + dep | `srv/lib/notify/mail-channel.js`, `package.json` |
| 5 | `renderer.js` (harvest) + `digest.js` + política `digest-schedule` + registro DIGEST | `srv/lib/notify/*`, `srv/connectors/index.js` |
| 6 | Integração TC-F5-3, TC-CTX-7, TC-CTX-22a + mutações M1–M5 | `test/integration/test-notify-pipeline.js` |
| 7 | Docs de API + coleção + envs + runbook §5.3 | `docs/api/03_*`, `docs/api/requests/notificacao.http`, `docs/runtime/job-queue.md`, runbook |
| 8 | Validação consolidada local (suítes + mbt build) | — |
| 9 | Deploy + ativos do operador (§4.5) + cadeia A (elos 1–5) + upgrade de frota re-medido | execução |
| 10 | `/close-dt` DT-CTX-PACK-UPGRADE-01 + registries + arquivamento do par | registries + par |

Estimativa: ~650 linhas de código+teste (teto do alvo 300–700; o split F5b — P8 — é o que a mantém dentro). Master §8 (F5 ~500) emendado na ETAPA 0 com a nota "+pré-etapa ADR-0022".

---

**§9 Frontend — não se aplica:** a F5 termina no e-mail entregue e no SQL; toda UI (runs, achados, targets) nasce na F7.
