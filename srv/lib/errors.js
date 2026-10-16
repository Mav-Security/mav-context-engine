'use strict';

/**
 * errors.js — builder do envelope de erro padronizado.
 *
 * Contrato completo em docs/api/00_Contrato_de_Erro.md. Resumo:
 *  - `code`    → chave semântica em snake_case. ESTÁVEL — clientes roteiam
 *                lógica por ela (nunca pelo texto da mensagem).
 *  - `status`  → HTTP status (400/403/404/409/422/500) conforme a condição.
 *  - `message` → texto para leitura humana. NÃO estável — pode ser reescrito
 *                ou traduzido sem aviso.
 *
 * Este módulo NÃO tem dependências duras (nem @sap/cds): é carregável com
 * `require` direto em teste unitário, sem `npm install`. A resolução i18n
 * **existe** em `./messages.js` (bundle `_i18n/messages*.properties`, lido de
 * forma lazy na primeira mensagem) e o mapa abaixo é o **fallback**: bundle
 * ilegível → a mensagem sai em INGLÊS daqui, sem exceção.
 *
 * O idioma padrão do produto é `en` ([ADR-0032]) — inglês é universal, e
 * português é o idioma que só a MAV usa. Locale fora da allowlist também cai
 * em inglês; o português é idioma suportado de primeira classe e sai pelo
 * bundle quando o request o pede. Ver docs/api/00_Contrato_de_Erro.md §4-§5.
 *
 * Uso típico em handler:
 *   const { fieldRequired } = require('./lib/errors');
 *   if (!req.data.name) return req.reject(fieldRequired('name'));
 *
 * Texto de DETALHE (o {detail} das mensagens compostas) nunca é literal no
 * call site — é chave de fragmento resolvida por `msg('detail_…')`, para que o
 * idioma seja decidido na cadeia inteira e não congelado no handler (§10 do
 * contrato).
 */

// Camada de bundle. O require é BARATO de propósito: `messages.js` não toca
// disco nem CAP no load — só na primeira resolução (P4).
const { resolveTemplate } = require('./messages');

/** Status HTTP usado quando o chamador não informa um. */
const DEFAULT_STATUS = 400;

/**
 * Templates default (INGLÊS — idioma padrão do produto, [ADR-0032]) por chave de erro.
 * Placeholders no formato {nome} — resolvidos por interpolate().
 * Chave nova aqui exige entrada correspondente na tabela de famílias de
 * chave do contrato (docs/api/00_Contrato_de_Erro.md).
 */
const MESSAGES = {
  field_required: "The '{field}' field is required.",
  field_invalid_value: "Invalid value '{value}' for field '{field}'. Accepted values: {accepted}.",
  entity_not_found_by_id: "{entity} '{id}' not found.",

  // ── Fontes: cadência de varredura ────────────────────────────────
  cadence_below_floor: "Interval of {value} min is below the {floor} min floor allowed by the plan.",
  cadence_above_ceiling: "Interval of {value} min is above the {ceiling} min ceiling (1 day).",
  overlap_exceeds_interval: "Overlap of {overlap} min cannot exceed the interval of {interval} min.",

  // ── Regras e versões ─────────────────────────────────────────────
  rule_definition_invalid: "Invalid rule definition: {detail}",
  rule_version_conflict: "Another publication of rule '{rule}' happened at the same time. Try again.",
  rule_version_not_found: "Version {versionNo} of rule '{rule}' not found.",
  rule_baseline_protected: "Rule '{name}' belongs to a protected baseline and cannot be changed or removed.",
  rule_not_published: "Rule '{rule}' has no published version yet.",
  rule_connector_mismatch: "Rule '{name}' is written for connector '{ruleType}' but matrix '{matrix}' is scoped to '{matrixType}': it would never be evaluated there.",
  rule_suppression_key_invalid: "Invalid suppression key: {detail}",
  dry_run_sample_invalid: "Invalid sample for the simulation: {detail}",

  // ── Content packs ────────────────────────────────────────────────
  content_pack_not_found: "Content pack '{packId}' does not exist in the catalog.",
  content_pack_invalid: "Content pack '{packId}' is invalid: {detail}",
  content_pack_deprecated: "Content pack '{packId}' is deprecated and replaced by {replacedBy}; install the replacing packs instead.",

  // ── Conteúdo managed: packs e canal (F5 / ADR-0022, ADR-0006) ────
  rule_pack_content_immutable: "Rule '{name}' is content managed by MAV: {fields} cannot be changed. Make a copy of the pack to customize it.",
  channel_destination_invalid: "Destination '{name}' cannot serve as an e-mail channel: {detail}",
  notification_target_invalid: "Recipient '{address}' is invalid: {detail}",

  // ── Ingestão: destinations (ADR-0023) e conectores (F4) ──────────
  destination_not_found: "Destination '{name}' does not exist in the subaccount (or the Destination Service binding is missing).",
  destination_missing_contract: "Destination '{name}' does not have the Additional Property 'MAV.connectorType' (ADR-0023 contract).",
  push_ingest_failed: 'Ingestion of the delivered event failed on our side; the broker should redeliver.',
  destination_tenant_context_required: 'The source-system destination could not be resolved in the context of this request.',

  // ── Matrizes de regras (ADR-0024) ───────────────────────────────
  matrix_version_not_found: "Version {version} of matrix '{matrix}' not found.",
  matrix_version_conflict: "Another publication of matrix '{matrix}' happened at the same time. Try again.",
  matrix_not_published: "Matrix '{matrix}' has no published version yet.",
  matrix_managed_composition: "Matrix '{name}' is managed by MAV: {detail}. The operational state (activation, recipients, binding overrides) remains yours — to change the composition, make a copy.",

  // ── Extração de evidência (F6 / ADR-0008, ADR-0009) ─────────────
  extraction_active_conflict: "An extraction is already running for this source. Wait for it to finish or check the history.",
  extraction_window_invalid: "Invalid extraction window: {detail}",
  quota_exceeded: "{metric} limit reached for the period ({limit}). Try again in the next cycle.",
  artifact_not_available: "Artifact {artifactType} of extraction {extraction} is not available ({status}).",
  artifact_expired: "Artifact {artifactType} of extraction {extraction} expired on {expiresAt} and was removed under the retention policy.",

  // ── Template de notificação (ADR-0025) ──────────────────────────
  template_managed_immutable: "The official MAV template is updated automatically and cannot be edited. Upload your own version (CUSTOM) to customize it.",
  template_invalid: "Invalid template: {detail}",
  destination_wrong_connector: "Destination '{name}' is of type '{actual}', but the source requires '{expected}'.",
  source_budget_exhausted: "Source page budget exhausted ({consumed} consumed); the window re-runs after the refill.",
  ingest_unknown_connector: "No normalizer for connectorType '{connectorType}' — ingestion refused (never 'half right').",
  ingest_event_time_missing: "Record for connectorType '{connectorType}' has no timestamp — ingestion refused (an event without an instant has no window to live in).",
  notify_unknown_channel: "No channel registered for '{channel}' — delivery refused (never a silent default).",

  // ── Sistemas e catálogo de tipos (ADR-0027) ──────────────────────
  connector_not_available: "Connector '{connectorType}' is not available in this product yet — the source cannot be created. Check the system type catalog to see what is already supported.",
  connector_type_changed: "Source '{sourceId}' is bound to connector '{pinned}', but its destination now declares '{resolved}'. Reading on would apply the cursor of one API to another and skip events without warning. Create a new source for the changed destination, or restore MAV.connectorType to '{pinned}'.",
  destination_missing_property: "Destination '{name}' does not have the Additional Property '{property}' ({hint}).",
  system_name_taken: "A system named '{name}' already exists. Choose a name that tells it apart from the other one (e.g. 'IAS Production' and 'IAS Sandbox') — the comparison ignores case and leading/trailing spaces.",
  source_destination_taken: "Destination '{destinationName}' is already registered as a source. Two sources for the same destination would make the product read the same system twice — and you would get every alert twice.",
  destination_listing_tenant_unresolved: "Could not obtain the subscriber context to list the destinations. The listing was refused instead of returning the provider's destinations (ADR-0023).",

  // ── Verificação de destination de fonte (F7 — DIAGNÓSTICO, não rejeição) ──
  // Estes dois códigos viajam no `code`/`message` do `SourceCheckResult` da
  // action `checkSourceDestination`, nunca num envelope de erro HTTP: falha de
  // verificação é desfecho normal do assistente (o wizard a mostra inline) e
  // lançá-la abriria caixa de erro para um resultado esperado. Ficam aqui
  // porque este é o catálogo de mensagens do produto — texto que o usuário lê
  // não nasce solto no módulo que o emite.
  source_check_read_failed: "Destination '{name}' was found, but the test read on the source system failed ({detail}). Check the URL, the credential and the OAuth client permission in your subaccount cockpit — the product reads the source system, it never changes it.",
  source_check_timeout: "Destination '{name}' was found, but the source system did not answer the test read within {timeoutMs} ms. This may be a momentary outage: check again before concluding that the registration is wrong.",

  // ── Verificação de destination de ARQUIVO (F6b — mesmo molde diagnóstico) ──
  // Viaja no `code`/`message` do `ArchiveCheckResult` de `checkArchiveDestination`
  // e no reject de `setArchiveMode` quando a sonda reprova. Um único código para
  // as três camadas — o campo `stage` (DESTINATION/CLIENT/PROBE) do resultado
  // discrimina onde parou; `{detail}` vem de mensagem tipada do produto ou do
  // erro do SDK S3, nunca do corpo de resposta do sistema do cliente.
  archive_probe_failed: "Archive destination '{name}' failed verification ({detail}). Check the MAV.bucket, MAV.host and MAV.region properties and the credential (User/Password) in your subaccount cockpit — the product only writes archive objects under ctx-archive/ in your bucket.",

  // ── Guard-rails transversais de escrita (PLAN_CTX_GUARDRAILS_CUD) ──
  // As três chaves abaixo JÁ eram reservadas em docs/api/00_Contrato_de_Erro.md
  // §6 com estes nomes e estes placeholders — aqui elas passam de reservadas a
  // implementadas. Sem ICU: `interpolate` só casa /\{(\w+)\}/, então nada de
  // `{x, select, …}` (sairia literal para o cliente) e os builders SEMPRE
  // preenchem todos os placeholders.
  entity_duplicate_key: "{entity} with {key} already exists. Reload the list — another user may have created the record moments ago.",
  entity_has_children: "Cannot delete {entity}: {children} ({count} record(s) in total). Delete or unlink the dependents first — or deactivate instead of deleting.",
  // A frase NÃO diz "o servidor descartaria em silêncio" (redação original do
  // PLAN): a probe da ETAPA 5 mediu que o CAP recusa a operação inteira — dizer
  // o contrário mandaria o usuário procurar dado meio-gravado que não existe.
  payload_property_unknown: "Property(ies) that do not exist in the {entity} model: {property}. Check the spelling — the operation was refused in full and nothing was written.",

  // ── Limites do plano (F8a) ────────────────────────────────────────────────
  // Chave PRÓPRIA, e não o `quota_exceeded` acima: aquele diz "try again in the
  // next cycle", verdade para execuções por dia e mentira para um limite de
  // cadastro — o ciclo seguinte não libera vaga nenhuma. Mesmo critério que
  // separou `source_check_timeout` de `source_check_read_failed`: o que muda é
  // a REAÇÃO do cliente (aqui: remover algo, ou mudar de plano).
  tier_limit_exceeded: "Your {plan} plan allows up to {limit} {resource}. Remove one, or upgrade the plan to add more.",

  // ── Fundação de IA (IA-F0, ADR-0011) ─────────────────────────────────────
  // A frase de `ai_budget_exhausted` REPETE a promessa do r.4: a aplicação
  // nunca falha por inteiro — só o grupo de IA recusa. `ai_call_failed` NÃO leva
  // o detalhe do Orchestration na frase: ele viaja em `detail`, para o log.
  ai_budget_exhausted: "The monthly AI token cap of this tenant is exhausted ({used} of {cap} tokens, group {group}). Detection, collection and notification are NOT affected — raise or clear the AI_MONTHLY_TOKEN_CAP parameter to resume AI features this month.",
  ai_call_failed: "The AI call for operation '{operation}' failed. Detection keeps running — AI is never on the critical path.",
  ai_capability_disabled: "The AI capability {capability} is disabled in this environment.",
  ai_content_filtered: "The AI content filter blocked the explanation of finding '{finding}'. The evidence of this finding contains material that the safety filter refuses to process. The finding itself, its evidence and its notification are unaffected — only this explanation was not produced.",

  // ── Conversa do copiloto (IA-F1c, ADR-0038) ──────────────────────────────
  // Cada frase diz o que NÃO aconteceu, porque é isso que o usuário precisa
  // saber para agir: escopo inválido e conversa ausente/alheia são recusados
  // antes de gerar; disputa de turno ou id pode surgir depois da geração, mas
  // nada desse turno é gravado. Recusa do filtro viaja no RESULTADO com 200:
  // a conversa continua viva e a próxima pergunta funciona.
  ai_scope_not_found: "The conversation scope points to a {dimension} that does not exist in this tenant ('{id}'). The scope is checked before any AI call, so nothing was generated and nothing was charged. Reload the selectors and open the conversation again.",
  ai_conversation_not_found: "Conversation '{conversation}' does not exist in this tenant. It may have been removed by the retention housekeeper — start a new conversation with the same scope.",
  ai_conversation_forbidden: "Conversation '{conversation}' belongs to another user. Only the owner reads and continues it — start your own conversation with the same scope.",
  ai_conversation_busy: "Conversation '{conversation}' moved on: another turn was recorded while this one was being produced. Nothing of this turn was written — reload the conversation and ask again.",
  ai_client_turn_id_in_use: "Turn id '{clientTurnId}' is already registered to another user's conversation. Turn ids are generated by the client and have to be unique: nothing of this turn was recorded, and resending it with the same id never records anything. Generate a new turn id and send the question again.",
  ai_client_turn_id_reused: "Turn id '{clientTurnId}' is already registered to a DIFFERENT question of yours. Turn ids are generated by the client, one per send: reusing one would return the earlier answer instead of answering the new question, and the unique key of the turn makes recording a second one impossible. Nothing of this send was recorded — generate a new turn id and send the question again.",
  ai_branch_context_too_long: "The inherited context has {length} characters and the limit is {max}. Nothing was sent to the model — branch the conversation again to get a summary within the limit.",
  ai_input_too_long: "The question has {length} characters and the limit is {max} (AI_CHAT_INPUT_MAX_CHARS). Nothing was sent to the model — shorten the question or split it in two.",
  ai_chat_content_filtered: "The AI content filter blocked the answer of this turn of conversation '{conversation}'. The question, or the evidence of this scope, contains material that the safety filter refuses to process. The conversation is intact and the next question works normally — only this turn produced no answer.",
  ai_narrative_depth_invalid: "Narrative depth '{depth}' does not exist. Use 'SUMMARY' for the executive paragraph or 'FULL' for the paragraph plus the sections by theme. Nothing was sent to the model.",
  ai_narrative_period_invalid: "The narrative window is invalid: '{windowTo}' has to be after '{windowFrom}', and the span cannot exceed {max} days. Nothing was sent to the model — pick a window inside the limit and ask again.",
  // Desfechos da narrativa sem texto (PLAN_CTX_IA_SNAPSHOT_S2 §4.5): viajam no
  // RESULTADO com 200, como o filtro da conversa — chave própria por superfície,
  // porque a frase do filtro da explicação fala de um achado.
  ai_narrative_unreadable: "The narrative could not be read (the model's envelope was cut or malformed); request it again.",
  ai_narrative_content_filtered: "The AI content filter blocked the narrative of this slice. The evidence of the slice contains material that the safety filter refuses to process. The findings, their evidence and their notifications are unaffected — only this narrative was not produced.",

  // ── Parametrização governada (ADMIN_CONSUMO) ─────────────────────────────
  // A escrita de knob é a ÚNICA superfície em que o cliente altera a própria
  // plataforma: cada recusa diz exatamente qual guarda barrou (registry,
  // allowlist, faixa, binding) — nunca um 400 genérico.
  unknown_setting: "Unknown parameter '{name}' — it is not in the product's settings registry.",
  setting_not_client_writable: "Parameter '{name}' cannot be changed by the tenant. It is governed by the operator or by the plan tier.",
  setting_out_of_range: "Value '{value}' for parameter '{name}' is out of range ({min}–{max}).",
  platform_unavailable: "The platform database is unavailable right now — the setting was NOT written. Try again in a few minutes.",
};

/**
 * Interpola {placeholders} do template com os valores de params.
 *
 * Placeholder SEM valor correspondente permanece literal ("{field}") de
 * propósito: denuncia o defeito no call site em vez de virar a string
 * "undefined" no meio da frase, que passaria por texto legítimo.
 *
 * @param {string} template  texto com {placeholders}
 * @param {object} [params]  valores por nome de placeholder
 * @returns {string}
 */
function interpolate(template, params) {
  if (!params) return String(template);
  return String(template).replace(/\{(\w+)\}/g, (whole, key) =>
    (params[key] !== undefined && params[key] !== null) ? String(params[key]) : whole
  );
}

/**
 * Monta o envelope de erro { code, status, message }.
 *
 * Resolução da mensagem: `messageOverride` (se informado) > template do
 * BUNDLE no locale da request > template de MESSAGES[code] (inglês) > a
 * própria chave crua. A chave crua na tela é falha VISÍVEL (código sem
 * template registrado) — política deliberada: falha aparente, nunca texto
 * plausível errado. O bundle entra ANTES do mapa porque é ele que carrega o
 * idioma; sem bundle legível, o fallback sai em inglês daqui (ADR-0032).
 *
 * @param {string} code               chave semântica snake_case (estável)
 * @param {number} [status]           HTTP status; default 400
 * @param {object} [params]           valores para os {placeholders}
 * @param {string} [messageOverride]  template alternativo (ex.: já localizado)
 * @returns {{ code: string, status: number, message: string }}
 */
function buildError(code, status, params, messageOverride) {
  const template = messageOverride || resolveTemplate(code) || MESSAGES[code] || String(code);
  return {
    code: String(code),
    status: Number(status) || DEFAULT_STATUS,
    message: interpolate(template, params),
  };
}

/**
 * Texto localizado avulso — o helper do §5 do contrato, usado para os
 * fragmentos `detail_*` que entram no {detail} das mensagens compostas.
 *
 * Resolve no MESMO locale da mensagem-mãe (mesma request), então
 * `extractionWindowInvalid(msg('detail_window_from_missing'))` sai coerente em
 * qualquer idioma. Sem bundle legível, cai no mapa embutido e, na ausência
 * dele — o caso dos fragmentos —, devolve a **chave crua**: falha visível,
 * decidida no §3.1 do PLAN (o fragmento não é `error.code` e por isso não
 * entra em MESSAGES, que tem paridade própria com a §6 do contrato).
 *
 * @param {string} key               chave do bundle (ex.: 'detail_target_empty')
 * @param {object} [params]          valores para os {placeholders}
 * @param {string} [localeOverride]  força um locale (testes/uso fora de request)
 * @returns {string}
 */
function msg(key, params, localeOverride) {
  return interpolate(resolveTemplate(key, localeOverride) ?? MESSAGES[key] ?? String(key), params);
}

/**
 * 400 — campo obrigatório ausente.
 * @param {string} field
 */
function fieldRequired(field) {
  return buildError('field_required', 400, { field });
}

/**
 * 400 — valor fora do domínio aceito (ex.: enum inválido).
 * @param {string} field
 * @param {*} value
 * @param {string[]|string} accepted  lista de valores válidos
 */
function fieldInvalidValue(field, value, accepted) {
  const acceptedText = Array.isArray(accepted) ? accepted.join(', ') : String(accepted);
  return buildError('field_invalid_value', 400, { field, value, accepted: acceptedText });
}

/**
 * 404 — entidade não encontrada pelo identificador.
 * @param {string} entity  nome legível da entidade (ex.: 'Item')
 * @param {*} id
 */
function entityNotFoundById(entity, id) {
  return buildError('entity_not_found_by_id', 404, { entity, id });
}

/**
 * Violação de UNIQUE/PK do banco — discriminador do 409 de publicação
 * concorrente de `RuleVersions` (PLAN §3.2).
 *
 * CONTRATO MEDIDO (NÃO alterar sem re-medir; ADR-0020 norma 3):
 *   @cap-js/sqlite → { code: 'ERR_SQLITE_ERROR', errcode: 1555|2067, errstr: 'constraint failed' }
 *                    `code` é GENÉRICO (vale para qualquer erro sqlite): o
 *                    discriminador é `errcode` — 1555 = CONSTRAINT_PRIMARYKEY,
 *                    2067 = CONSTRAINT_UNIQUE. (probe F2/ETAPA 0.4, 2026-08-07)
 *   @cap-js/hana   → { code: 301, sqlState: '23000', message: 'unique constraint violated: …' }
 *                    Medido contra o HANA real em 2026-08-07 (revisão do ADR-0020),
 *                    nas DUAS camadas — driver `hdb` cru e `@cap-js/hana` — com
 *                    shape idêntico. Bônus da mesma probe: DML via @cap-js/hana
 *                    devolve `{ changes: N }` também no HANA.
 *
 * Ancorado em chave numérica, nunca no texto da mensagem (pitfalls.md §2.4):
 * texto muda com idioma e versão do driver. Qualquer outro erro NÃO é
 * conflito — deixar propagar como 500, jamais mascarar de 409.
 *
 * @param {any} err
 * @returns {boolean}
 */
function isUniqueViolation(err) {
  if (!err) return false;
  const sqliteCodes = [1555, 2067];       // PRIMARYKEY, UNIQUE
  if (sqliteCodes.includes(Number(err.errcode))) return true;
  if (Number(err.code) === 301) return true;  // HANA
  return false;
}

/**
 * Rótulo LÓGICO da entidade a partir do erro do driver — best-effort.
 *
 * SHAPE MEDIDO (probe da ETAPA 1 do PROMPT_CTX_GUARDRAILS_CUD, cds 10.0.5,
 * 2026-08-14; mesma disciplina do contrato acima — não alterar sem re-medir):
 *   @cap-js/sqlite → message: "UNIQUE constraint failed: mav_context_RuleMatrices.name"
 *                    (nome físico = namespace com "_" + Entidade preservando a caixa)
 *   @cap-js/hana   → message: "unique constraint violated: ..." (code 301; o texto
 *                    do HANA NÃO foi re-medido nesta execução — token do CF
 *                    expirado, DT-VALIDATION-RUNTIME-PENDING-03). Por isso o
 *                    parse é defensivo: não casou, devolve null.
 *
 * Devolver `null` é o caminho seguro e frequente — o builder cai no texto
 * neutro. O nome FÍSICO da tabela nunca vai ao cliente: ou se resolve o rótulo
 * lógico pelo modelo, ou não se diz nada (regra de segurança do PLAN §3.1).
 *
 * @param {any} err
 * @returns {{label: string, key: string}|null}
 */
let _physicalToLogical = null;   // mapa lazy nome_físico → nome lógico da entidade
function entityLabelFromDbError(err) {
  const message = String(err?.message ?? '');
  const m = /UNIQUE constraint failed:\s*([^.\s]+)\.(\w+)/i.exec(message);
  if (!m) return null;
  const [, physical, column] = m;

  if (!_physicalToLogical) {
    _physicalToLogical = new Map();
    try {
      // Só entidades com tabela própria: view/projection não gera constraint.
      const defs = require('@sap/cds').model?.definitions ?? {};
      for (const [fqn, def] of Object.entries(defs)) {
        if (def.kind !== 'entity' || def.query || def.projection) continue;
        _physicalToLogical.set(fqn.replace(/\./g, '_').toLowerCase(), fqn.split('.').pop());
      }
    } catch { /* sem modelo carregado: mapa vazio, cai no fallback neutro */ }
  }

  const label = _physicalToLogical.get(physical.toLowerCase());
  return label ? { label, key: column } : null;
}

/** 400 — cadência abaixo do piso do plano. */
function cadenceBelowFloor(value, floor) {
  return buildError('cadence_below_floor', 400, { value, floor });
}

/** 400 — cadência acima do teto (1 dia). */
function cadenceAboveCeiling(value, ceiling) {
  return buildError('cadence_above_ceiling', 400, { value, ceiling });
}

/** 400 — sobreposição maior que o intervalo. */
function overlapExceedsInterval(overlap, interval) {
  return buildError('overlap_exceeds_interval', 400, { overlap, interval });
}

/** 400 — snapshot de regra inválido (erro vindo do rule-evaluator). */
function ruleDefinitionInvalid(detail) {
  return buildError('rule_definition_invalid', 400, { detail });
}

/** 409 — duas publicações disputaram o mesmo `versionNo`. */
function ruleVersionConflict(rule) {
  return buildError('rule_version_conflict', 409, { rule });
}

/** 404 — versão pedida não existe. */
function ruleVersionNotFound(rule, versionNo) {
  return buildError('rule_version_not_found', 404, { rule, versionNo });
}

/** 409 — regra ainda sem publicação (não há snapshot a avaliar/reverter). */
function ruleNotPublished(rule) {
  return buildError('rule_not_published', 409, { rule });
}

/** 400 — chave de supressão fora do contrato (o `{detail}` é fragmento, §5.1). */
function ruleSuppressionKeyInvalid(detail) {
  return buildError('rule_suppression_key_invalid', 400, { detail });
}

/** 409 — matriz ainda sem publicação: não há snapshot a simular. */
function matrixNotPublished(matrix) {
  return buildError('matrix_not_published', 409, { matrix });
}

/** 400 — amostra colada da simulação fora do contrato (o `{detail}` é fragmento). */
function dryRunSampleInvalid(detail) {
  return buildError('dry_run_sample_invalid', 400, { detail });
}

/** 403 — regra de baseline protegida por content pack. */
function ruleBaselineProtected(name) {
  return buildError('rule_baseline_protected', 403, { name });
}

/** 404 — pack inexistente no catálogo. */
function contentPackNotFound(packId) {
  return buildError('content_pack_not_found', 404, { packId });
}

/** 400 — pack presente no catálogo mas com conteúdo inválido. */
function contentPackInvalid(packId, detail) {
  return buildError('content_pack_invalid', 400, { packId, detail });
}

/** 409 — pack descontinuado: continua no catálogo (fixture histórica, texto das matrizes instaladas e esta recusa, que nomeia os substitutos), não instala, e o sync esvazia o que houver instalado. */
function contentPackDeprecated(packId, replacedBy) {
  const list = Array.isArray(replacedBy) ? replacedBy.join(', ') : String(replacedBy);
  return buildError('content_pack_deprecated', 409, { packId, replacedBy: list });
}

/**
 * 403 — tentativa de alterar a dimensão CONTEÚDO de uma regra managed
 * (ADR-0022): field/operator/value/criticality são da MAV. O estado
 * operacional (enabled/notify/cooldown) continua sendo do cliente.
 */
function rulePackContentImmutable(name, fields) {
  const list = Array.isArray(fields) ? fields.join(', ') : String(fields);
  return buildError('rule_pack_content_immutable', 403, { name, fields: list });
}

/**
 * 400 — regra tipada vinculada (ou publicada) numa matriz de OUTRO conector.
 *
 * A condição de uma regra é escrita sobre o vocabulário de um conector
 * ([ADR-0034]): a folha que casa um evento de Audit Log jamais casa um
 * changelog de IAS. Vincular a regra a uma matriz de outro tipo produz uma
 * regra publicada, avaliada a cada varredura e permanentemente MUDA — o modo
 * de falha que nenhuma suíte de comportamento pega, porque não há evento que
 * a dispare. Recusar na escrita é o que o transforma em erro visível.
 *
 * Só a combinação impossível é recusada: regra sem tipo cabe em qualquer
 * matriz, e matriz sem tipo aceita qualquer regra.
 */
function ruleConnectorMismatch(name, ruleType, matrix, matrixType) {
  return buildError('rule_connector_mismatch', 400, { name, ruleType, matrix, matrixType });
}

/** 422 — destination existe mas não serve como canal de e-mail (tipo/props). */
function channelDestinationInvalid(name, detail) {
  return buildError('channel_destination_invalid', 422, { name, detail });
}

/** 400 — endereço de destinatário fora do formato aceito (L9/L10). */
function notificationTargetInvalid(address, detail) {
  return buildError('notification_target_invalid', 400, { address, detail });
}

/** 404 — destination inexistente (getDestination devolveu null — contrato medido). */
function destinationNotFound(name) {
  return buildError('destination_not_found', 404, { name });
}

/** 422 — destination existe mas não cumpre o contrato MAV.* (ADR-0023). */
function destinationMissingContract(name) {
  return buildError('destination_missing_contract', 422, { name });
}

/**
 * O detalhe de infraestrutura de um 5xx — o corpo da resposta do provedor, o nome
 * de uma destination — vive em `detail`, campo próprio do envelope e do Error,
 * nunca na mensagem pública (DT-CTX-ERRO-5XX-HIGIENIZADO-01). Truncado: serve ao
 * log e ao classificador do filtro de conteúdo, não à reprodução da resposta.
 */
const DETALHE_MAX = 300;
const detalhe = (v) => (v == null ? null : String(v).slice(0, DETALHE_MAX));

/**
 * Torna campos do envelope ou do Error NÃO enumeráveis — continuam legíveis por
 * quem trata (log, `foiFiltrado`, a linha de falha), e é a não enumerabilidade que
 * os mantém fora da resposta HTTP. Medido em 2026-10-15 (cds 10.0.5): o adaptador
 * serializa toda propriedade enumerável que sobra no erro (`cleansed` em
 * `@sap/cds/lib/srv/protocols/http.js`: `{ message, ...etc }`), e `req.reject` de
 * um objeto simples o copia com `Object.assign`, que só leva as enumeráveis. Com a
 * marca de mensagem pública, em produção, `detail` chegaria ao cliente.
 */
function semSerializar(alvo, ...chaves) {
  for (const k of chaves) {
    if (Object.prototype.hasOwnProperty.call(alvo, k)) Object.defineProperty(alvo, k, { enumerable: false });
  }
  return alvo;
}

/**
 * 500 — tentativa de resolver destination de FONTE sem contexto de assinante.
 *
 * Não é erro do usuário: é defeito de programação/topologia (chamador que não
 * propagou o subdomínio do tenant). Falhar TIPADO e alto é o ponto — o ADR-0023
 * proíbe cair na subaccount do provider, que devolveria dados de outro tenant.
 * A mensagem é escrita para quem usa e leva a marca que atravessa a
 * higienização do CAP em produção, como `aiCapabilityDisabled`.
 */
function destinationTenantContextRequired(name) {
  // O nome da destination é detalhe de infraestrutura (decisão de 2026-10-08): sai da
  // mensagem e vai em `detail`, para o log do call site.
  return semSerializar({ ...buildError('destination_tenant_context_required', 500, {}), $sanitize: false, detail: detalhe(name) }, 'detail');
}

/**
 * 500 — falha NOSSA ao aceitar uma entrega da porta push (banco, fila).
 *
 * O status é deliberado: é o 500 que faz o broker REENTREGAR. Devolver 2xx
 * aqui perderia o evento em silêncio, e devolver 4xx faria o broker desistir
 * de um evento que nós é que não conseguimos guardar. A reentrega é segura
 * porque o dedupe é estrutural (a UNIQUE de `Events`). A marca de mensagem
 * pública vem pela paridade com os outros 5xx; a resposta da porta push sai pelo
 * Express, onde nunca houve higienização.
 */
function pushIngestFailed() {
  return { ...buildError('push_ingest_failed', 500, {}), $sanitize: false };
}

/** 404 — versão de matriz inexistente (rollback/consulta). */
function matrixVersionNotFound(matrix, version) {
  return buildError('matrix_version_not_found', 404, { matrix, version });
}

/** 409 — duas publicações da mesma matriz colidiram no número de versão. */
function matrixVersionConflict(matrix) {
  return buildError('matrix_version_conflict', 409, { matrix });
}

/**
 * 403 — tentativa de mudar a COMPOSIÇÃO de uma matriz gerenciada pela MAV.
 *
 * Não confundir com ativação: ligar/desligar a matriz, editar destinatários e
 * ajustar overrides de vínculo são do cliente, inclusive na baseline (ADR-0024
 * decisão 4). O que é imutável aqui é quais regras a matriz contém.
 */
function matrixManagedComposition(name, detail) {
  return buildError('matrix_managed_composition', 403, { name, detail });
}

/** 403 — a linha MANAGED do template é conteúdo da MAV (ADR-0025). */
function templateManagedImmutable() {
  return buildError('template_managed_immutable', 403, {});
}

/** 422 — template enviado pelo cliente não cumpre o contrato de tokens. */
function templateInvalid(detail) {
  return buildError('template_invalid', 422, { detail });
}

/**
 * 409 — já existe extração em andamento para a fonte.
 *
 * É POLÍTICA de negócio, não integridade: por isso vive no service e não vira
 * constraint (P10 do master — regra de negócio na chave primária foi o
 * acoplamento que a arquitetura de origem pagou caro).
 */
function extractionActiveConflict() {
  return buildError('extraction_active_conflict', 409, {});
}

/** 400 — janela do pedido inválida (ausente, invertida ou larga demais). */
function extractionWindowInvalid(detail) {
  return buildError('extraction_window_invalid', 400, { detail });
}

/** 429 — teto de consumo do período atingido (P8). */
function quotaExceeded(metric, limit) {
  return buildError('quota_exceeded', 429, { metric, limit });
}

/** 404 — artefato pedido não está disponível (ainda PENDING, ou job falhou). */
function artifactNotAvailable(extraction, artifactType, status) {
  return buildError('artifact_not_available', 404, { extraction, artifactType, status });
}

/**
 * 410 — artefato existiu e expirou pela retenção (ADR-0009).
 *
 * 410 e não 404 de propósito: "existiu e morreu" é informação diferente de
 * "nunca existiu", e é a que explica ao auditor por que o link de ontem não
 * abre hoje.
 */
function artifactExpired(extraction, artifactType, expiresAt) {
  return buildError('artifact_expired', 410, { extraction, artifactType, expiresAt });
}

/** 422 — destination de outro connectorType que o exigido pela fonte. */
function destinationWrongConnector(name, actual, expected) {
  return buildError('destination_wrong_connector', 422, { name, actual, expected });
}

/** 429 — token bucket da fonte esgotou no meio da janela (job re-tenta pós-refill). */
function sourceBudgetExhausted(consumed) {
  return buildError('source_budget_exhausted', 429, { consumed });
}

/** 422 — connectorType sem mapper no registry do Normalize. */
function ingestUnknownConnector(connectorType) {
  return buildError('ingest_unknown_connector', 422, { connectorType });
}

/** 422 — registro sem instante; o evento não tem onde existir no tempo. Fail-closed, como o resto da porta. */
function ingestEventTimeMissing(connectorType) {
  return buildError('ingest_event_time_missing', 422, { connectorType });
}

/** 422 — o catálogo anuncia o tipo como `planned`; conector ainda não existe (ADR-0027). */
function connectorNotAvailable(connectorType) {
  return buildError('connector_not_available', 422, { connectorType });
}

/**
 * 422 — a destination da fonte mudou de `MAV.connectorType` depois que a fonte
 * já ingeriu por outro tipo.
 *
 * O tipo que escreveu o watermark é o único que pode continuar escrevendo:
 * aplicar o cursor de uma API à outra leria a janela errada em silêncio. Com
 * um leitor só a troca já caía em `connector_not_available`; com dois, ela
 * passaria a despachar outro leitor sem avisar ninguém — por isso esta guarda
 * é pré-condição registrada do 2º leitor (ROTEIRO §4.5c).
 */
function connectorTypeChanged(sourceId, pinned, resolved) {
  return buildError('connector_type_changed', 422, { sourceId, pinned, resolved });
}

/**
 * 422 — falta na destination uma Additional Property `MAV.*` que NÃO é o
 * `MAV.connectorType`.
 *
 * Existe separada de `destinationMissingContract` porque aquela nomeia o
 * `MAV.connectorType` no texto: usá-la para outra property produzia uma
 * mensagem que acusa a property ERRADA e manda o cliente conferir o campo que
 * está certo (achado da revisão adversarial da F4d).
 */
function destinationMissingProperty(name, property, hint) {
  return buildError('destination_missing_property', 422, { name, property, hint });
}

/**
 * 429 — o teto mensal de tokens de IA do tenant (`AI_MONTHLY_TOKEN_CAP`)
 * esgotou. O gate roda ANTES de qualquer chamada ao Orchestration (contagem
 * de chamadas HTTP = 0 quando recusa — M-IAF-2). Recusa TIPADA por grupo:
 * na IA-F0 os dois grupos recusam igual; a degradação diferenciada do r.4
 * (GENERATION → cache) chega com a IA-F1, que é quem tem cache.
 */
function aiBudgetExhausted(group, cap, used) {
  return buildError('ai_budget_exhausted', 429, { group, cap, used });
}

/**
 * 502 — a chamada via Orchestration falhou (transporte, deployment ausente,
 * shape inesperado, content filter). A mensagem é escrita para quem usa e leva a
 * marca que atravessa a higienização do CAP em produção, como em
 * `aiCapabilityDisabled`; o detalhe da resposta do provedor NÃO se perde: vai em
 * `detail` (truncado em 300), que `asError` copia — é dele que o log e
 * `foiFiltrado` leem. Nunca derruba nada além da própria operação de IA (P5:
 * caminho crítico de detecção não conhece IA).
 */
function aiCallFailed(operation, detail) {
  return semSerializar({ ...buildError('ai_call_failed', 502, { operation }), $sanitize: false, detail: detalhe(detail) }, 'detail');
}

/**
 * 503 — a capacidade de IA está desligada por `AI_DISABLED_CAPABILITIES`, o ato
 * de emergência sem deploy (ai-capabilities §8.4). Desligada, ela não serve nem
 * o cache; o resto do produto segue respondendo.
 *
 * `$sanitize: false`: em produção, o CAP troca o código e a mensagem de todo erro
 * com status ≥ 500 pelo texto do protocolo na resposta HTTP — `{"code":"503",
 * "message":"Service Unavailable"}` —, a não ser que o erro declare a marca. É a
 * proteção certa para falha interna não prevista, cuja mensagem pode levar detalhe
 * de infraestrutura, e apagava esta recusa, que é deliberada e redigida para
 * quem usa: medido no DEV em 2026-10-08, a tela do copiloto recebia o 503 sem o
 * código e sem a frase. Código 5xx só ganha a marca com a mensagem escrita para o
 * usuário, sem detalhe de infraestrutura (00_Contrato_de_Erro.md).
 */
function aiCapabilityDisabled(capability) {
  return { ...buildError('ai_capability_disabled', 503, { capability }), $sanitize: false };
}

/**
 * 422 — o content filter do Orchestration bloqueou a geração (ADR-0011 r.5:
 * "content-filter hit é tratado no app — nunca presumir fallback de modelo").
 *
 * É DESFECHO PREVISTO, não falha de sistema: o produto ingere log de terceiros
 * por construção, e uma evidência pode carregar texto que o filtro recusa. Por
 * isso 422 (regra de negócio) e não 502, e por isso a mensagem afirma o que
 * continua valendo — o achado, a evidência e a notificação seguem intactos. O
 * registro do bloqueio fica no Trace Store com `outcome: 'FILTERED'`.
 */
function aiContentFiltered(finding) {
  return buildError('ai_content_filtered', 422, { finding });
}

/**
 * 404 — o escopo declarado da conversa aponta para um `Systems`/`Sources`/
 * `RuleMatrices` que não existe NESTE tenant (ADR-0038 r.1).
 *
 * Recusa ANTES de qualquer geração, de propósito: sem esta guarda, um id de
 * outro tenant (ou de um cadastro apagado) produziria evidência VAZIA e o
 * copiloto responderia "não há achados" com convicção — a resposta mais cara e
 * mais errada que este produto pode dar. `{dimension}` nomeia qual das três
 * falhou para a UI saber qual seletor recarregar.
 */
function aiScopeNotFound(dimension, id) {
  return buildError('ai_scope_not_found', 404, { dimension, id });
}

/** 404 — conversa inexistente no tenant (ou já expurgada pela retenção). */
function aiConversationNotFound(conversation) {
  return buildError('ai_conversation_not_found', 404, { conversation });
}

/**
 * 403 — a conversa é de OUTRO dono (PLAN §3.6).
 *
 * Ler e CONTINUAR são portas diferentes, e as DUAS são só do dono: os três
 * `before READ` de `/ai` filtram por `createdBy` para todo papel, sem exceção
 * para `Admin`/`TenantAdmin`. Este 403 fecha a de continuar — um turno de
 * terceiro entraria no transcript como se fosse do dono.
 *
 */
function aiConversationForbidden(conversation) {
  return buildError('ai_conversation_forbidden', 403, { conversation });
}

/**
 * 409 — token otimista do turno: outro turno da MESMA conversa concluiu entre
 * a montagem da evidência e a persistência (`turns` mudou, ou a UNIQUE
 * `[conversation, seq]` arbitrou a janela residual).
 *
 * Nada fica meio-gravado (a fase de persistência é uma transação atômica). A
 * geração já foi paga: até quatro chamadas no primeiro turno (planner com uma
 * retentativa, resposta e título), até três nos seguintes. É o custo raro de
 * dois envios simultâneos, e
 * a UI evita o caso desabilitando o envio em voo: o erro é o cinto, não o fluxo.
 */
function aiConversationBusy(conversation) {
  return buildError('ai_conversation_busy', 409, { conversation });
}

/**
 * 409 — o `clientTurnId` recebido já está gravado numa conversa de OUTRO dono.
 *
 * Chave PRÓPRIA, e não `ai_conversation_busy`, porque a REAÇÃO do cliente é
 * oposta: "recarregue e pergunte de novo" é instrução correta para a disputa de
 * turno e vira LAÇO INFINITO aqui. O id de turno é gerado pelo cliente e a
 * UNIQUE que o guarda é global no tenant (é o que faz o retry do PRIMEIRO turno
 * casar sem `conversationId`), então uma colisão entre dois usuários é possível
 * — e é TERMINAL: enquanto o id não mudar, toda tentativa morre na mesma chave,
 * `tx0` recusa a chave alheia antes de qualquer geração; uma colisão residual
 * na persistência pode aparecer depois de pagar até quatro gerações no primeiro
 * turno ou três nos seguintes. A conversa nova só é depositada se a tx inteira
 * concluir. Por isso a frase
 * manda gerar um id novo, que é a única saída que existe.
 *
 * O `clientTurnId` no texto é dado do próprio pedido (o cliente o gerou e o
 * mandou): devolvê-lo não revela nada da conversa alheia — nem id, nem dono,
 * nem conteúdo.
 */
function aiClientTurnIdInUse(clientTurnId) {
  return buildError('ai_client_turn_id_in_use', 409, { clientTurnId });
}

/**
 * A chave de turno é do PRÓPRIO dono, mas de outra pergunta.
 *
 * Irmão do erro acima, e separado dele de propósito: ali a chave é de outra
 * pessoa e a recusa protege a conversa alheia; aqui a chave é da própria pessoa
 * e a recusa protege a RESPOSTA. Sem ela, o contrato de idempotência devolve o
 * turno anterior para a pergunta nova — `replayed: true`, `seq` inalterado,
 * custo zero — e quem perguntou lê uma resposta plausível para a pergunta
 * errada, sem nada no envelope que denuncie (medido em 2026-09-28).
 *
 * Não existe "seguir adiante": a UNIQUE global `[clientTurnId]` do tenant
 * impede gravar um segundo turno com a mesma chave. A frase manda gerar um id
 * novo porque é a única saída, e diz que nada foi gravado porque nada foi.
 *
 * Mesmo raciocínio de vazamento do irmão: o `clientTurnId` é dado do próprio
 * pedido, e a pergunta anterior NÃO entra no texto — devolvê-la contaria ao
 * cliente o que ele já sabe, mas colocaria transcript em mensagem de erro.
 */
function aiClientTurnIdReused(clientTurnId) {
  return buildError('ai_client_turn_id_reused', 409, { clientTurnId });
}

/**
 * 400 — pergunta acima de `AI_CHAT_INPUT_MAX_CHARS`. Recusada ANTES da
 * chamada: o teto existe para o custo por turno não ser escolhido pelo tamanho
 * do texto colado, e recusar depois de gerar cobraria por uma resposta que o
 * usuário não recebe. A mensagem carrega os dois números para o `TextArea`
 * espelhar o limite.
 */
function aiInputTooLong(length, max) {
  return buildError('ai_input_too_long', 400, { length, max });
}

/**
 * 400 — o contexto herdado de uma bifurcação acima do teto (2.000 chars).
 * O texto vem do cliente ("o que você viu é o que foi enviado"), então é
 * entrada do usuário como a pergunta: recusada ANTES de qualquer geração, pelo
 * mesmo motivo de `ai_input_too_long`. A saída é bifurcar de novo — o preparo
 * já devolve o resumo dentro do teto; só um cliente adulterado passa dele.
 */
function aiBranchContextTooLong(length, max) {
  return buildError('ai_branch_context_too_long', 400, { length, max });
}

/**
 * 400 — profundidade de narrativa fora das duas que existem.
 *
 * Recusada ANTES de qualquer geração, e por isso não há default silencioso: cair
 * no resumo quando o cliente pediu o texto completo entregaria menos do que ele
 * pediu com a mesma cara de sucesso — e o contrário cobraria o teto maior por um
 * pedido que não o fez. O parâmetro é `String` e não enum porque enum em
 * parâmetro de action não sobrevive ao gerador de OpenAPI sem perder o `enum`;
 * a validação mora aqui, onde o cliente a lê.
 */
function aiNarrativeDepthInvalid(depth) {
  return buildError('ai_narrative_depth_invalid', 400, { depth });
}

/**
 * 400 — janela de narrativa vazia, invertida ou acima do teto de dias.
 *
 * Um só código para os três casos porque a reação do cliente é a mesma — escolher
 * outra janela —, e a mensagem carrega as duas pontas mais o teto para a tela
 * mostrar o que foi recusado sem adivinhar. Recusada antes da geração: a janela
 * decide quanta evidência entra no prompt, ou seja, decide o custo.
 */
function aiNarrativePeriodInvalid(windowFrom, windowTo, max) {
  return buildError('ai_narrative_period_invalid', 400, { windowFrom, windowTo, max });
}

/** 400 — chave fora do registry fechado de knobs (`setTenantParameter`). */
function unknownSetting(name) {
  return buildError('unknown_setting', 400, { name });
}

/**
 * 403 — a chave existe mas não é `clientWritable` (allowlist: os dois tetos
 * do cliente — CREDIT_MONTHLY_CAP e AI_MONTHLY_TOKEN_CAP; coerência A×B da
 * revisão adversarial de 2026-09-02). Abrir uma chave é decisão de PRODUTO no
 * registry, nunca mudança de mecânica.
 */
function settingNotClientWritable(name) {
  return buildError('setting_not_client_writable', 403, { name });
}

/** 400 — valor fora da faixa do registry; a mensagem carrega a faixa. */
function settingOutOfRange(name, value, min, max) {
  return buildError('setting_out_of_range', 400, { name, value, min, max });
}

/**
 * 503 — binding da plataforma indisponível na ESCRITA de knob. Fail-closed
 * deliberado (divergência dos readers, que são fail-open): aceitar um teto e
 * não gravá-lo seria mentir para o cliente. A mensagem é escrita para quem usa,
 * sem detalhe de infraestrutura, e leva a marca que atravessa a higienização.
 */
function platformUnavailable() {
  return { ...buildError('platform_unavailable', 503, {}), $sanitize: false };
}

/**
 * 422 — a Notification pede um canal que não está no registry de canais.
 *
 * Acontece com linha anterior ao guard de escrita (G6) ou corrompida. Recusar é
 * a única resposta correta: entregar por OUTRO canal seria mandar o resumo por
 * uma via que o cliente não escolheu, e cair num default silencioso esconderia
 * a divergência para sempre. Erro de caminho de WORKER — chega ao usuário como
 * `Notifications.status='FAILED'` com este motivo, não como resposta HTTP.
 */
function notifyUnknownChannel(channel) {
  return buildError('notify_unknown_channel', 422, { channel });
}

/**
 * 409 — outro sistema do tenant já usa esse nome (comparação sem caixa e sem
 * espaços de borda).
 *
 * É POLÍTICA de service, não integridade de banco: o nome é rótulo do cliente,
 * a chave continua sendo o `ID`. O 409 diz "conflito com o estado atual" — o
 * pedido é bem formado, só disputa um nome já ocupado.
 */
function systemNameTaken(name) {
  return buildError('system_name_taken', 409, { name });
}

/**
 * 409 — já existe uma fonte apontando para essa destination.
 *
 * Diferente de `systemNameTaken`, a comparação aqui é EXATA (só `trim`): o
 * `destinationName` não é rótulo humano, é o identificador com que o SDK
 * procura a destination na subaccount do assinante. Tratar "Foo" e "foo" como
 * o mesmo nome recusaria duas destinations que o cliente pode legitimamente
 * ter — o produto não tem como afirmar que o Destination Service as considera
 * iguais, e recusar por suposição é pior do que aceitar.
 */
function sourceDestinationTaken(destinationName) {
  return buildError('source_destination_taken', 409, { destinationName });
}

/**
 * 409 — violação de UNIQUE/PK do banco, convertida pelo hook global (G1).
 *
 * Genérica de propósito: o hook cobre TODA constraint do modelo, inclusive as
 * que ainda não existem. Onde há remediação específica (publicação concorrente,
 * destination repetida), o erro tipado do próprio caminho continua vindo antes
 * — este é o piso, não o teto.
 *
 * `label`/`key` são best-effort (`entityLabelFromDbError`): sem eles a frase
 * ainda faz sentido. NUNCA receber nome físico de tabela aqui.
 *
 * Os DOIS fragmentos saem do catálogo, como qualquer outro `detail_*`: eles
 * eram literais em português dentro de um template declarado em inglês, e em
 * `en` — o idioma padrão, e o fallback de quem pede um locale fora da
 * allowlist — a frase saía misturada ("um registro em 'Rules' with 'name'
 * repetido already exists…"). O idioma se decide na cadeia (§ do cabeçalho),
 * e nenhum call site escreve texto.
 */
function entityDuplicateKey(label, key) {
  return buildError('entity_duplicate_key', 409, {
    entity: label
      ? msg('detail_duplicate_entity', { label })
      : msg('detail_duplicate_entity_unknown'),
    key: key
      ? msg('detail_duplicate_key', { key })
      : msg('detail_duplicate_key_unknown'),
  });
}

/**
 * 409 — DELETE recusado porque existem dependentes que o produto preserva (G4).
 *
 * A contagem vai na mensagem porque "não dá para excluir" sem dizer o quê nem
 * quanto obriga o usuário a descobrir por tentativa. A remediação embutida
 * ("desative em vez de excluir") é o invariante do ADR-0024 para matrizes com
 * histórico, e vale igual para fontes com eventos.
 *
 * @param {string} entity    rótulo lógico do PAI ("Sources")
 * @param {string} children  "2 Sources, 12 Events" (formatBlockers)
 * @param {number} count     soma dos dependentes
 */
function entityHasChildren(entity, children, count) {
  return buildError('entity_has_children', 409, { entity, children, count });
}

/**
 * 400 — propriedade inexistente no modelo da entidade (G3).
 *
 * O CAP descarta campo desconhecido em SILÊNCIO no CRUD de entidade (o
 * contrário de actions, onde ele mesmo recusa — pitfalls §6.12): sem este erro,
 * um typo da UI vira dado não gravado sem ninguém saber.
 *
 * @param {string} entity    nome curto da entidade
 * @param {string} property  "descrption" ou "a, b"
 */
function payloadPropertyUnknown(entity, property) {
  return buildError('payload_property_unknown', 400, { entity, property });
}

/**
 * 403 — não deu para provar o contexto do assinante antes de listar destinations.
 *
 * Existe porque `getAllDestinationsFromDestinationService` faz FALLBACK
 * SILENCIOSO para o provider quando o token do subscriber falha (medido:
 * `iss` inexistente e JWT forjado devolvem as destinations da MAV sem lançar).
 * Recusar é a única resposta correta: devolver a lista do provider seria
 * mostrar ao cliente conexões que não são dele.
 */
function destinationListingTenantUnresolved() {
  return buildError('destination_listing_tenant_unresolved', 403, {});
}

/**
 * 422 — a destination resolve e o produto tem conector, mas a leitura MÍNIMA
 * contra o sistema de origem falhou (credencial recusada, URL sem a API,
 * cliente OAuth sem permissão).
 *
 * NÃO é rejeição: o envelope é consumido como DIAGNÓSTICO no
 * `SourceCheckResult` de `checkSourceDestination` (docs/api/05 §4). O status
 * está preenchido para o dia em que algum caminho precise lançá-lo — 422
 * porque o pedido é sintaticamente válido e o que falha é a regra "a conexão
 * tem de funcionar".
 *
 * `{detail}` é derivado só de status HTTP e código de rede — NUNCA do corpo da
 * resposta, que pode ecoar token do cliente.
 */
function sourceCheckReadFailed(name, detail) {
  return buildError('source_check_read_failed', 422, { name, detail });
}

/**
 * 422 — a leitura mínima da verificação não respondeu dentro do teto.
 *
 * Código próprio (e não `source_check_read_failed`) porque a reação do cliente
 * é outra: timeout costuma ser indisponibilidade momentânea, e a tela oferece
 * "verificar de novo" em vez de mandar o usuário mexer no cockpit. Mesmo
 * status e mesma natureza de diagnóstico do irmão acima.
 */
function sourceCheckTimeout(name, timeoutMs) {
  return buildError('source_check_timeout', 422, { name, timeoutMs });
}

/**
 * 422 — a Destination `ARCHIVE` do assinante reprovou na sonda de 3 camadas
 * (resolução, cliente S3 ou objeto-sonda). Mesma natureza diagnóstica dos
 * `source_check_*`: consumido no `ArchiveCheckResult` e lançado pelo
 * `setArchiveMode`, que recusa o modo avançado sem sonda verde. `{detail}`
 * sai de mensagem tipada do produto ou do erro do SDK — nunca do corpo de
 * resposta do bucket do cliente.
 */
function archiveProbeFailed(name, detail) {
  return buildError('archive_probe_failed', 422, { name, detail });
}

/**
 * 409 — a assinatura já usa toda a cota do plano para aquele recurso.
 *
 * `409` (e não `429`) porque o conflito é com o **estado atual da assinatura**,
 * não com uma janela de tempo: esperar não resolve; o cliente remove um item ou
 * muda de plano. `{resource}` sai de uma lista fechada do produto (nunca do
 * payload do cliente) e `{limit}`/`{plan}` vêm do registry de knobs.
 */
function tierLimitExceeded(resource, limit, plan) {
  return buildError('tier_limit_exceeded', 409, { resource, limit, plan });
}

/**
 * Converte o envelope { code, status, message } num Error lançável — para os
 * caminhos SEM `req` (worker/conectores), onde não existe `req.reject`. O
 * Em handler com `req`, passe o envelope diretamente a `req.reject`.
 * `code` vai junto: quem trata (fila → `lastError`, testes) discrimina por ele.
 * A marca `$sanitize: false` também — sem ela, a mensagem pública de um 5xx
 * (`aiCapabilityDisabled`) volta a sair higienizada em produção. E `detail`, o
 * detalhe de infraestrutura que saiu da mensagem: quem trata (log, `foiFiltrado`)
 * o lê, e por ser NÃO enumerável o adaptador do CAP não o serializa (`semSerializar`).
 * @param {{code: string, status: number, message: string, $sanitize?: false, detail?: (string|null)}} envelope
 * @returns {Error & {code: string, status: number}}
 */
function asError(envelope) {
  const e = new Error(envelope.message);
  e.code = envelope.code;
  e.status = envelope.status;
  if (envelope.$sanitize === false) e.$sanitize = false;
  if (envelope.detail !== undefined) e.detail = envelope.detail;
  return semSerializar(e, 'detail');
}

module.exports = {
  DEFAULT_STATUS,
  MESSAGES,
  interpolate,
  buildError,
  semSerializar,
  msg,
  fieldRequired,
  fieldInvalidValue,
  entityNotFoundById,
  isUniqueViolation,
  cadenceBelowFloor,
  cadenceAboveCeiling,
  overlapExceedsInterval,
  ruleDefinitionInvalid,
  ruleVersionConflict,
  ruleVersionNotFound,
  ruleNotPublished,
  ruleBaselineProtected,
  ruleConnectorMismatch,
  ruleSuppressionKeyInvalid,
  dryRunSampleInvalid,
  contentPackNotFound,
  contentPackInvalid,
  contentPackDeprecated,
  rulePackContentImmutable,
  channelDestinationInvalid,
  notificationTargetInvalid,
  destinationNotFound,
  destinationMissingContract,
  destinationTenantContextRequired,
  pushIngestFailed,
  destinationWrongConnector,
  matrixVersionNotFound,
  matrixVersionConflict,
  matrixNotPublished,
  matrixManagedComposition,
  templateManagedImmutable,
  templateInvalid,
  extractionActiveConflict,
  extractionWindowInvalid,
  quotaExceeded,
  artifactNotAvailable,
  artifactExpired,
  sourceBudgetExhausted,
  ingestUnknownConnector,
  ingestEventTimeMissing,
  connectorNotAvailable,
  connectorTypeChanged,
  destinationMissingProperty,
  aiBudgetExhausted,
  aiCallFailed,
  aiCapabilityDisabled,
  aiScopeNotFound,
  aiConversationNotFound,
  aiConversationForbidden,
  aiConversationBusy,
  aiClientTurnIdInUse,
  aiClientTurnIdReused,
  aiInputTooLong,
  aiBranchContextTooLong,
  aiNarrativeDepthInvalid,
  aiNarrativePeriodInvalid,
  unknownSetting,
  settingNotClientWritable,
  settingOutOfRange,
  platformUnavailable,
  notifyUnknownChannel,
  systemNameTaken,
  sourceDestinationTaken,
  destinationListingTenantUnresolved,
  sourceCheckReadFailed,
  sourceCheckTimeout,
  archiveProbeFailed,
  tierLimitExceeded,
  // Guard-rails transversais de escrita (PLAN_CTX_GUARDRAILS_CUD)
  entityDuplicateKey,
  entityHasChildren,
  payloadPropertyUnknown,
  entityLabelFromDbError,
  asError,
};
