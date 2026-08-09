# Classificação e Notificação (F5)

Contrato do que acontece **depois** do evento ingerido: classificação contra regras publicadas, cooldown, digest por e-mail com prova real de entrega — e o ciclo de vida do conteúdo gerenciado pela MAV (ADR-0022).

## Status

| Campo | Valor |
|---|---|
| Serviço | `MainService` (`/main`, OData V4) |
| Entidades novas | `Findings`, `Notifications` (leitura), `NotificationTargets`, `NotificationSettings` (escrita do cliente) |
| Executor | `DIGEST` (worker da fila única) · políticas `pack-sync` e `digest-schedule` |
| Fontes JS | [`srv/lib/classifier.js`](../../srv/lib/classifier.js) · [`srv/lib/notify/`](../../srv/lib/notify/) · [`srv/lib/pack-sync.js`](../../srv/lib/pack-sync.js) |
| Requests | [`requests/notificacao.http`](requests/notificacao.http) |
| Decisões | [ADR-0006](../architecture/adr/ADR-0006-canal-de-notificacao.md) (canal) · [ADR-0022](../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) (packs) · [ADR-0016](../architecture/adr/ADR-0016-job-orchestration-unica.md) (fila) |

## 1. Classificação

Estágio no fecho de cada varredura, **antes** do watermark: eventos com `classifiedAt IS NULL` são avaliados contra as `RuleVersions` **publicadas** das regras habilitadas.

| Regra | Comportamento |
|---|---|
| Snapshot | Avalia sempre a versão publicada (`Rules.currentVersionNo`); o achado guarda `rule` + `versionNo` e continua explicável mesmo se a regra mudar depois |
| Escopo | Regra com vínculo `RuleSources` só avalia as fontes vinculadas; sem vínculo, vale para todas |
| Idempotência | UNIQUE `(event, rule)` — reprocessar é seguro; evento inserido e não classificado é pego na execução seguinte (crash-safety) |
| Regra inválida | Rascunho (sem publicação), desabilitada ou com snapshot ilegível **não avalia** — nunca "detecta pelo rascunho" |
| Pack desabilitado | Regra cujo pack está `enabled = false` **não avalia**, mesmo publicada e habilitada (§6.1) |

Elegibilidade de uma regra, na íntegra: `rule.enabled ∧ rule.currentVersionNo ∧ (sem pack ∨ pack.enabled)`.

## 2. Cooldown (única supressão automática)

Chave `(rule, source)`. O **primeiro** match notificável arma a janela (`Rules.cooldownMinutes`); enquanto ela vale, matches seguintes viram `Findings.status = SUPPRESSED` — visíveis na base, sem gerar notificação. Cooldown vencido volta a notificar; a janela de uma fonte não afeta outra.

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

## 4. Digest

Job `DIGEST` enfileirado pela política `digest-schedule`, que exige, **nesta ordem**: (1) `NotificationSettings.digestEnabled` — kill-switch do cliente; (2) nenhum job `DIGEST` vivo; (3) existir regra com `notify=true`; (4) existir `Findings NEW` dela; (5) cadência desde o último envio (`DIGEST_EVERY_MINUTES`).

O executor reivindica os achados com guard de estado (`status='NEW'`), respeita o teto `DIGEST_MAX_FINDINGS` (o excedente flui no ciclo seguinte, declarado como "e mais N" no corpo), renderiza e envia. **Sem destinatário habilitado**, os achados voltam a `NEW` — nunca ficam `NOTIFIED` sem entrega. Em falha, o retry reusa a **mesma** notificação (o ID viaja no payload do job): uma falha de SMTP não vira dois e-mails.

**O digest nunca anexa artefato** (ADR-0006 §4) — lista os achados no corpo; o link autenticado para a evidência chega com a UI (F7).

## 5. Destinatários e kill-switch

| Entidade | Uso |
|---|---|
| `NotificationTargets` | Destinatários **tipados** (L9): `address` validado no service (L10), `enabled`, `channel`. Zero targets habilitados = nada é enviado |
| `NotificationSettings` | Singleton `DEFAULT` com `digestEnabled` (default **true** — linha ausente significa habilitado, sem seed). Desligar registra `disabledBy`/`disabledAt` |

Desligar o envio **não** desliga a detecção: `Findings` continuam sendo gravados e ficam disponíveis por SQL/OData (e na UI, a partir da F7). É a única forma de silenciar um pack de baseline, cujas regras são protegidas.

## 6. Ciclo de vida do conteúdo gerenciado (ADR-0022)

| Dimensão | Dono | Regra |
|---|---|---|
| **Conteúdo** — `field`, `operator`, `value`, `criticality` | MAV | Imutável no tenant para regras `origin: PACK` → `rule_pack_content_immutable` (403). Atualizado automaticamente pela política `pack-sync` |
| **Estado operacional** — `enabled`, `notify`, `cooldownMinutes` | Cliente | Livre (exceto `enabled` em regra `baselineProtected`); o sync **preserva** |
| **Customização** | Cliente | `copyContentPack(packId)` / `copyRule(rule)` → cópias `origin: USER`, sem proteção, desvinculadas do sync (não recebem updates); proveniência na nota da v1 |
| **Ativação** — `ContentPacks.enabled` | Cliente | `setPackEnabled(packId, enabled)` liga/desliga o pack inteiro com trilha (§6.1); o sync **preserva** o valor |

Cada atualização do sync **publica uma `RuleVersion` nova** (`publishedBy = 'pack-sync'`) — o histórico local do tenant é o registro de auditoria, e a reversão em 1 passo vale também para um upgrade ruim. Regra que sai do catálogo é **desativada com nota**, nunca apagada (achados históricos a referenciam). `ContentPacks` guarda a trilha: `version`, `lastSyncAt`, `lastSyncOutcome`, `enabledChangedBy`, `enabledChangedAt`.

**Casamento por `ruleKey`, não por `name`.** Cada regra do catálogo carrega um slug estável (`ruleKey`) que o sync usa para reencontrar a instalada; o `name` é rótulo e pode ser renomeado pela MAV sem que o tenant perca o estado operacional que escolheu (`enabled`, `notify`, `cooldownMinutes`). Instalação anterior sem `ruleKey` casa por nome **uma única vez** e ganha a chave na mesma passada — a partir daí, só a chave vale. Cópias herdam o `ruleKey` da origem (proveniência), sem voltar a receber updates.

### 6.1 Ciclo de ativação do pack

| Ato | Efeito |
|---|---|
| `installContentPack(packId)` | Pack MAV instalado `origin: MAV`, `enabled = true` — detecta a partir da instalação |
| `copyContentPack(packId)` | Cria um pack NOVO `origin: USER` com **`enabled = false`** e devolve `{packId, rulesCopied, newPackId}`; as cópias nascem dentro dele |
| `setPackEnabled(packId, enabled)` | Liga/desliga o pack; grava `enabledChangedBy`/`enabledChangedAt`; devolve a linha de `ContentPacks` |

**A cópia nasce INATIVA, por desenho.** Copiar é o começo de uma edição, não a decisão de detectar: um pack copiado que já avaliasse dobraria os achados do baseline no instante do clique, com regras que o cliente ainda não revisou. O cliente edita as cópias e só então chama `setPackEnabled(newPackId, true)` — a ativação é ato explícito e auditável, e o `enabledChangedBy` responde "quem ligou isto".

`setPackEnabled(baseline, false)` é recusado com `pack_baseline_protected` (403): silenciar a baseline é ato de **notificação** (`NotificationSettings.digestEnabled`, §5), nunca de desligar a detecção — a base de achados continua completa para auditoria.

> **Correção de conteúdo vale para eventos futuros.** Achados já classificados não são recalculados quando uma regra muda — reprocesso histórico é operação explícita, fora da v1.

## 7. Parâmetros (env)

| Env | Default | Efeito |
|---|---|---|
| `DIGEST_EVERY_MINUTES` | 60 (piso 15) | Cadência mínima entre digests |
| `DIGEST_MAX_FINDINGS` | 50 | Teto de achados por e-mail |
| `NOTIFY_MAIL_DESTINATION` | `SMTP_MAIL` | Mail Destination do provider (Type `MAIL`) |
| `NOTIFY_MAIL_FROM` | `no-reply@mavhub.com` | Remetente fixo — **obrigatório**: a destination não carrega `mail.smtp.from`, e sem ele o servidor recusa |
| `NOTIFY_MAIL_TIMEOUT_MS` | 30000 | Teto por envio |
| `WORKER_POLICY_INTERVAL_MS` | 600000 | Tick das políticas (`scan-recovery`, `pack-sync`, `digest-schedule`) |

## 8. Erros e troubleshooting

| Sintoma | Causa provável | Ação |
|---|---|---|
| `rule_pack_content_immutable` (403) | Tentativa de editar conteúdo de regra gerenciada | Use `copyContentPack`/`copyRule` e edite a cópia |
| `pack_baseline_protected` (403) | `setPackEnabled(baseline, false)` — a baseline não se desliga | Para parar os e-mails, use o kill-switch de notificação (§5); a detecção segue |
| Cópia do pack "não detecta nada" | **Comportamento correto**: a cópia nasce `enabled = false` (§6.1) | `GET /main/ContentPacks?$select=packId,origin,enabled` → `setPackEnabled(<newPackId>, true)` |
| `channel_destination_invalid` (422) | Destination ausente, de tipo ≠ `MAIL`, ou sem destinatário válido | Runbook §5.3 |
| `notification_target_invalid` (400) | Endereço fora do formato | Corrigir o destinatário |
| `Notifications` em `ACCEPTED_NO_ID` | Canal aceitou sem identificador — **não** é falha, mas não há prova de entrega | Conferir o canal; se recorrente, investigar o servidor SMTP |
| `Notifications FAILED` com `550`/`554` | Remetente não autorizado no servidor, ou destinatário recusado | Ajustar `NOTIFY_MAIL_FROM` / domínio verificado (runbook §5.3) |
| Digest nunca dispara com achados `NEW` | Kill-switch desligado, cadência não vencida, ou nenhuma regra com `notify=true` | `SELECT` em `NotificationSettings` + log da política |
| Achados param em `NOTIFIED` sem e-mail | Não deve ocorrer (há devolução a `NEW` sem destinatário) — se ocorrer, é defeito | Abrir issue com o ID da notificação |
