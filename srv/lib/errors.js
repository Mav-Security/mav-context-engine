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
 * Este módulo NÃO tem dependências (nem @sap/cds): é carregável com
 * `require` direto em teste unitário, sem `npm install`. A resolução i18n
 * das mensagens (bundle _i18n/messages*.properties via CAP) é camada
 * OPCIONAL por cima deste builder — ver docs/standards/cap-backend.md.
 *
 * Uso típico em handler:
 *   const { fieldRequired } = require('./lib/errors');
 *   if (!req.data.name) return req.reject(fieldRequired('name'));
 */

/** Status HTTP usado quando o chamador não informa um. */
const DEFAULT_STATUS = 400;

/**
 * Templates default (pt-BR) por chave de erro.
 * Placeholders no formato {nome} — resolvidos por interpolate().
 * Chave nova aqui exige entrada correspondente na tabela de famílias de
 * chave do contrato (docs/api/00_Contrato_de_Erro.md).
 */
const MESSAGES = {
  field_required: "O campo '{field}' é obrigatório.",
  field_invalid_value: "Valor '{value}' inválido para o campo '{field}'. Valores aceitos: {accepted}.",
  entity_not_found_by_id: "{entity} '{id}' não encontrado(a).",

  // ── Fontes: cadência de varredura ────────────────────────────────
  cadence_below_floor: "Intervalo de {value} min abaixo do piso de {floor} min permitido pelo plano.",
  cadence_above_ceiling: "Intervalo de {value} min acima do teto de {ceiling} min (1 dia).",
  overlap_exceeds_interval: "Sobreposição de {overlap} min não pode exceder o intervalo de {interval} min.",

  // ── Regras e versões ─────────────────────────────────────────────
  rule_definition_invalid: "Definição de regra inválida: {detail}",
  rule_version_conflict: "Outra publicação da regra '{rule}' ocorreu ao mesmo tempo. Tente novamente.",
  rule_version_not_found: "Versão {versionNo} da regra '{rule}' não encontrada.",
  rule_baseline_protected: "A regra '{name}' pertence a uma baseline protegida e não pode ser alterada nem removida.",
  rule_not_published: "A regra '{rule}' ainda não tem versão publicada.",

  // ── Content packs ────────────────────────────────────────────────
  content_pack_not_found: "Content pack '{packId}' não existe no catálogo.",
  content_pack_invalid: "Content pack '{packId}' inválido: {detail}",

  // ── Conteúdo managed: packs e canal (F5 / ADR-0022, ADR-0006) ────
  rule_pack_content_immutable: "A regra '{name}' é conteúdo gerenciado pela MAV: {fields} não podem ser alterados. Faça uma cópia do pack para customizar.",
  channel_destination_invalid: "Destination '{name}' não serve como canal de e-mail: {detail}",
  notification_target_invalid: "Destinatário '{address}' inválido: {detail}",

  // ── Ingestão: destinations (ADR-0023) e conectores (F4) ──────────
  destination_not_found: "Destination '{name}' não existe na subaccount (ou o binding do Destination Service está ausente).",
  destination_missing_contract: "Destination '{name}' não tem a Additional Property 'MAV.connectorType' (contrato ADR-0023).",
  destination_tenant_context_required: "Destination de sistema-fonte '{name}' exige contexto do assinante (subdomínio): fontes vivem na subaccount do TENANT e nunca são resolvidas na do provider (ADR-0023).",

  // ── Matrizes de regras (ADR-0024) ───────────────────────────────
  matrix_version_not_found: "Versão {version} da matriz '{matrix}' não encontrada.",
  matrix_version_conflict: "Outra publicação da matriz '{matrix}' ocorreu ao mesmo tempo. Tente novamente.",
  matrix_managed_composition: "A matriz '{name}' é gerenciada pela MAV: {detail}. O estado operacional (ativação, destinatários, ajustes de vínculo) continua seu — para mudar a composição, faça uma cópia.",

  // ── Extração de evidência (F6 / ADR-0008, ADR-0009) ─────────────
  extraction_active_conflict: "Já existe uma extração em andamento para esta fonte. Aguarde a conclusão ou consulte o histórico.",
  extraction_window_invalid: "Janela de extração inválida: {detail}",
  quota_exceeded: "Limite de {metric} atingido para o período ({limit}). Tente novamente no próximo ciclo.",
  artifact_not_available: "Artefato {artifactType} da extração {extraction} não está disponível ({status}).",
  artifact_expired: "Artefato {artifactType} da extração {extraction} expirou em {expiresAt} e foi removido conforme a retenção.",

  // ── Template de notificação (ADR-0025) ──────────────────────────
  template_managed_immutable: "O template oficial da MAV é atualizado automaticamente e não pode ser editado. Envie uma versão própria (CUSTOM) para personalizar.",
  template_invalid: "Template inválido: {detail}",
  destination_wrong_connector: "Destination '{name}' é do tipo '{actual}', mas a fonte exige '{expected}'.",
  source_budget_exhausted: "Orçamento de páginas da fonte esgotado ({consumed} consumida(s)); a janela re-executa após o refill.",
  ingest_unknown_connector: "Sem normalizador para o connectorType '{connectorType}' — ingestão recusada (nunca 'meio certa').",

  // ── Sistemas e catálogo de tipos (ADR-0027) ──────────────────────
  connector_not_available: "O conector '{connectorType}' ainda não está disponível neste produto — a fonte não pode ser criada. Consulte o catálogo de tipos de sistema para ver o que já é suportado.",
  system_name_taken: "Já existe um sistema chamado '{name}'. Escolha um nome que o diferencie do outro (ex.: 'IAS Produção' e 'IAS Sandbox') — a comparação ignora maiúsculas/minúsculas e espaços nas pontas.",
  source_destination_taken: "A destination '{destinationName}' já está cadastrada como fonte. Duas fontes para a mesma destination fariam o produto ler o mesmo sistema duas vezes — e você receberia cada alerta em duplicidade.",
  destination_listing_tenant_unresolved: "Não foi possível obter o contexto do assinante para listar as destinations. A listagem foi recusada em vez de devolver as destinations do provedor (ADR-0023).",

  // ── Verificação de destination de fonte (F7 — DIAGNÓSTICO, não rejeição) ──
  // Estes dois códigos viajam no `code`/`message` do `SourceCheckResult` da
  // action `checkSourceDestination`, nunca num envelope de erro HTTP: falha de
  // verificação é desfecho normal do assistente (o wizard a mostra inline) e
  // lançá-la abriria caixa de erro para um resultado esperado. Ficam aqui
  // porque este é o catálogo de mensagens do produto — texto que o usuário lê
  // não nasce solto no módulo que o emite.
  source_check_read_failed: "A destination '{name}' foi encontrada, mas a leitura de teste no sistema de origem falhou ({detail}). Confira no cockpit da sua subaccount a URL, a credencial e a permissão do cliente OAuth — o produto lê o sistema de origem, nunca o altera.",
  source_check_timeout: "A destination '{name}' foi encontrada, mas o sistema de origem não respondeu à leitura de teste em {timeoutMs} ms. Pode ser indisponibilidade momentânea: verifique novamente antes de concluir que o cadastro está errado.",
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
 * Resolução da mensagem: `messageOverride` (se informado) > template de
 * MESSAGES[code] > a própria chave crua. A chave crua na tela é falha
 * VISÍVEL (código sem template registrado) — política deliberada: falha
 * aparente, nunca texto plausível errado.
 *
 * @param {string} code               chave semântica snake_case (estável)
 * @param {number} [status]           HTTP status; default 400
 * @param {object} [params]           valores para os {placeholders}
 * @param {string} [messageOverride]  template alternativo (ex.: já localizado)
 * @returns {{ code: string, status: number, message: string }}
 */
function buildError(code, status, params, messageOverride) {
  const template = messageOverride || MESSAGES[code] || String(code);
  return {
    code: String(code),
    status: Number(status) || DEFAULT_STATUS,
    message: interpolate(template, params),
  };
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

/**
 * 403 — tentativa de alterar a dimensão CONTEÚDO de uma regra managed
 * (ADR-0022): field/operator/value/criticality são da MAV. O estado
 * operacional (enabled/notify/cooldown) continua sendo do cliente.
 */
function rulePackContentImmutable(name, fields) {
  const list = Array.isArray(fields) ? fields.join(', ') : String(fields);
  return buildError('rule_pack_content_immutable', 403, { name, fields: list });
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
 * 500 — tentativa de resolver destination de FONTE sem contexto de assinante.
 *
 * Não é erro do usuário: é defeito de programação/topologia (chamador que não
 * propagou o subdomínio do tenant). Falhar TIPADO e alto é o ponto — o ADR-0023
 * proíbe cair na subaccount do provider, que devolveria dados de outro tenant.
 */
function destinationTenantContextRequired(name) {
  return buildError('destination_tenant_context_required', 500, { name });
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

/** 422 — o catálogo anuncia o tipo como `planned`; conector ainda não existe (ADR-0027). */
function connectorNotAvailable(connectorType) {
  return buildError('connector_not_available', 422, { connectorType });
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
 * Converte o envelope { code, status, message } num Error lançável — para os
 * caminhos SEM `req` (worker/conectores), onde não existe `req.reject`. O
 * `code` vai junto: quem trata (fila → `lastError`, testes) discrimina por ele.
 * @param {{code: string, status: number, message: string}} envelope
 * @returns {Error & {code: string, status: number}}
 */
function asError(envelope) {
  const e = new Error(envelope.message);
  e.code = envelope.code;
  e.status = envelope.status;
  return e;
}

module.exports = {
  DEFAULT_STATUS,
  MESSAGES,
  interpolate,
  buildError,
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
  contentPackNotFound,
  contentPackInvalid,
  rulePackContentImmutable,
  channelDestinationInvalid,
  notificationTargetInvalid,
  destinationNotFound,
  destinationMissingContract,
  destinationTenantContextRequired,
  destinationWrongConnector,
  matrixVersionNotFound,
  matrixVersionConflict,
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
  connectorNotAvailable,
  systemNameTaken,
  sourceDestinationTaken,
  destinationListingTenantUnresolved,
  sourceCheckReadFailed,
  sourceCheckTimeout,
  asError,
};
