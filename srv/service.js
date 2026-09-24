'use strict';

/**
 * service.js — implementação do MainService (srv/service.cds): motor de regras.
 *
 * Invariantes que este arquivo protege:
 *  1. **Avaliação só sobre snapshot publicado** (ADR-0024): `publishRule` congela
 *     a regra em `RuleVersions.definition`; editar `Rules` não muda detecção.
 *  2. **`RuleVersions` é imutável**: não existe handler de UPDATE/DELETE aqui, e
 *     a projeção é `@readonly`. Reverter = publicar versão nova com snapshot antigo.
 *  3. **Validação server-side de enum** — o runtime CAP NÃO valida enums
 *     (docs/standards/pitfalls.md); a lista vem do modelo compilado, nunca à mão.
 *  4. **Rejeição sempre pelo envelope padronizado** de srv/lib/errors.js
 *     (docs/api/00_Contrato_de_Erro.md) — nunca req.reject(500, 'texto solto').
 *  5. **A matriz é a unidade de ativação** (ADR-0024): publicar NUNCA ativa, e a
 *     publicação sai por um ponto único (`publishMatrixVersion`), compartilhado
 *     com o pack-sync — dois caminhos de publicação dariam dois snapshots
 *     possíveis para o mesmo estado.
 */

const cds = require('@sap/cds');
const {
  fieldRequired, fieldInvalidValue, entityNotFoundById,
  cadenceBelowFloor, cadenceAboveCeiling, overlapExceedsInterval,
  ruleDefinitionInvalid, ruleVersionConflict, ruleVersionNotFound,
  ruleNotPublished, ruleBaselineProtected, ruleConnectorMismatch,
  ruleSuppressionKeyInvalid, dryRunSampleInvalid,
  contentPackNotFound, contentPackInvalid, contentPackDeprecated, isUniqueViolation,
  rulePackContentImmutable, notificationTargetInvalid,
  matrixVersionNotFound, matrixNotPublished, matrixManagedComposition,
  templateManagedImmutable, templateInvalid,
  extractionActiveConflict, extractionWindowInvalid, quotaExceeded,
  artifactNotAvailable, artifactExpired,
  connectorNotAvailable, systemNameTaken, sourceDestinationTaken,
  entityDuplicateKey, entityLabelFromDbError, entityHasChildren,
  payloadPropertyUnknown, msg, tierLimitExceeded,
} = require('./lib/errors');
// A recusa do avaliador chega como CHAVE (ele não pode importar o bundle) e é
// traduzida aqui, na camada que conhece o locale do request.
const { detalheTraduzido } = require('./lib/rule-definition-detail');
// F8a — tier do assinante no caminho de escrita (cota do gratuito + piso de
// cadência). Fail-open por decisão: ver srv/lib/tenant-plan.js.
const { limitsFor } = require('./lib/tenant-plan');
// F8a — metering: mesmo incrementador do exporter/archive/scan (um só contador).
const metering = require('./lib/metering');
// G4 — mapa canônico de arestas pai→filha + helpers de bloqueio/limpeza.
const refIntegrity = require('./lib/referential-integrity');
// G3 — reconhecedor da recusa nativa de propriedade desconhecida.
const strictPayload = require('./lib/strict-payload');
// Catálogo built-in de tipos de sistema (ADR-0027) — conteúdo do produto.
const systemTypes = require('./lib/system-types');
// Catálogo de atributos avaliáveis pela DSL (ADR-0033) — derivado do normalizador.
const ruleAttributes = require('./lib/rule-attributes');

// Vocabulário avaliável — a lista que valida `groupBy`/`distinctField` de
// regra de agregação na ESCRITA (ADR-0035 r.2). Fica aqui e não no motor
// porque o motor não pode depender do catálogo (o catálogo depende do
// normalizador; a dependência inversa criaria ciclo).
const chavesDoVocabulario = () => ruleAttributes.catalogFields().map((f) => f.key);
// `explain` chega com ALIAS: `req.data.explain` é o booleano do parâmetro da
// action, e sem o alias o handler chamaria `true(...)`.
const {
  compile, evaluate, OPERATOR_NAMES,
  explain: explainDefinition, dslCapabilities,
} = require('./lib/rule-evaluator');
// Descrição servida da definição (E1): validade com o caminho do nó, resumo
// legível no idioma do request e atributos referenciados.
const { describe } = require('./lib/rule-describe');

/**
 * SEDE ÚNICA da validação de definição: compila com o vocabulário injetado e
 * recusa 400 `rule_definition_invalid` nomeando o nó.
 *
 * Existe porque o mesmo `try { compile(…, { knownKeys }) } catch { reject }`
 * vivia copiado em CINCO portas — e a SEXTA, `revertRule`, não tinha nenhuma:
 * republicava o snapshot lido sem conferir o vocabulário de hoje, de modo que
 * uma chave que saiu do catálogo voltava a valer como regra publicada e MUDA.
 * Com uma sede, a porta que nascer amanhã chama esta função ou aparece no diff.
 *
 * Devolve o predicado compilado, para quem já precisa dele (o dry-run compilava
 * duas vezes a mesma definição). `req.reject` LANÇA no CAP 10, então em caso de
 * recusa esta função não retorna.
 *
 * Não cobre `installContentPack`: lá o objeto validado é o PACK inteiro
 * (`packs.assertValid`), e a recusa nomeia pack e regra com `content_pack_invalid`.
 *
 * @param {object} req  a requisição CAP (para o reject tipado)
 * @param {object|string} definition  snapshot em qualquer um dos três modos
 * @returns {{kind: string, field: string|null, operator: string|null, test: Function}}
 */
const validarDefinicao = (req, definition) => {
  try {
    return compile(definition, { knownKeys: chavesDoVocabulario() });
  } catch (e) {
    return req.reject(ruleDefinitionInvalid(detalheTraduzido(e)));
  }
};

/**
 * Validação ÚNICA da chave de supressão (master E2): array JSON de chaves do
 * vocabulário, até 10, sem repetição. Devolve a string normalizada para gravar
 * (`null` quando ausente) ou recusa 400 nomeando o campo.
 *
 * Mesmo regime do helper acima, e pelo mesmo motivo: quatro portas escrevem uma
 * chave de supressão (CREATE/UPDATE de `Rules`, `UpsertSimpleRule`, o override
 * em `MatrixRules` e o pack), e a que esquecer a validação grava uma política
 * que o motor não sabe avaliar — uma regra que suprime por um atributo
 * inexistente silencia TUDO, porque a chave é sempre a mesma string vazia.
 *
 * `[]` é valor: volta `'[]'`, nunca `null` (Diretiva 10 do PROMPT).
 */
const FRAGMENTO_DA_CHAVE = {
  not_array: () => msg('detail_suppression_key_not_array'),
  too_many: (p) => msg('detail_suppression_key_too_many', p),
  unknown: (p) => msg('detail_suppression_key_unknown', p),
  duplicate: (p) => msg('detail_suppression_key_duplicate', p),
};

const validarChaveDeSupressao = (req, raw) => {
  try {
    const v = assertKeyFields(raw, chavesDoVocabulario());
    return v === null ? null : JSON.stringify(v);
  } catch (e) {
    if (e instanceof SuppressionKeyError) {
      // A razão do módulo puro vira fragmento de bundle AQUI, com o `msg(...)`
      // literal: é a camada que conhece i18n, e é o que deixa a guarda
      // anti-órfã de `test-messages.js` ver que cada fragmento tem emissor.
      const traduz = FRAGMENTO_DA_CHAVE[e.reason] ?? FRAGMENTO_DA_CHAVE.not_array;
      return req.reject(ruleSuppressionKeyInvalid(traduz(e.params)));
    }
    throw e;
  }
};

/**
 * Supressão SIMULADA (master E2) — quantas correspondências seriam avisadas e
 * quantas cairiam na janela, sob a política informada.
 *
 * Percorre em ordem CRONOLÓGICA com um livro efêmero e a mesma decisão do
 * classificador (`suppression.SuppressionLedger`): nada é lido ou escrito no
 * banco, e rodar a simulação dez vezes não muda o que a detecção real fará.
 *
 * Duas propriedades deliberadas:
 *  • regra que não avisa não arma nem suprime — supressão existe para não
 *    repetir AVISO, e quem não avisa não tem o que silenciar (é o mesmo
 *    critério do classificador, que só arma em achado notificável);
 *  • a janela é armada no instante do EVENTO, e não no da chamada. O motor arma
 *    no instante da CLASSIFICAÇÃO; os dois coincidem com fonte em dia e
 *    divergem em backlog. Divergência declarada na doc de API.
 *
 * @param {Array<{row: object, normalized: object}>} linhas correspondências
 * @param {object} policy  saída de `matrices.effectivePolicy`
 * @returns {{notified: number, suppressed: number}}
 */
function simularSupressao(linhas, policy, matrixId = 'dry-run', ruleId = 'dry-run') {
  let notified = 0;
  let suppressed = 0;
  if (!policy.notify) return { notified, suppressed };
  const ledger = new SuppressionLedger();
  const ordenadas = [...linhas].sort((a, b) => Date.parse(a.row.occurredAt) - Date.parse(b.row.occurredAt));
  for (const { row, normalized } of ordenadas) {
    const t = Date.parse(row.occurredAt);
    const hash = policy.suppressionKeyFields.length ? attributeHashOf(normalized, policy.suppressionKeyFields) : '';
    const key = ledgerKey(matrixId, ruleId, hash);
    if (ledger.isSuppressed(key, t)) { suppressed++; continue; }
    notified++;
    ledger.arm(key, t, policy.cooldownMinutes);
  }
  return { notified, suppressed };
}

/**
 * Um evento MATERIAL apresentado à janela de agregação simulada. Devolve `true`
 * quando ESTA apresentação fez o grupo cruzar o limiar pela primeira vez.
 *
 * O estado vive no `Map` que o chamador passa e morre com a chamada — a
 * simulação de agregação nunca tocou `AggregateStates`, e continua não tocando.
 *
 * @param {Map} estados  acumulador da chamada
 * @param {object} predicate  predicado compilado, modo `aggregate`
 * @returns {boolean}
 */
function simularAgregacao(estados, predicate, row, normalized) {
  const agg = predicate.aggregate;
  const windowMs = parseWindow(agg.window);
  let windowStart;
  try { windowStart = janelaDe(row.occurredAt, windowMs); } catch { return false; }
  const chave = `${windowStart}|${chaveDoGrupo(normalized, agg.groupBy)}`;
  let estado = estados.get(chave);
  if (!estado) { estado = { count: 0, fired: false }; estados.set(chave, estado); }
  const r = aplicar(estado, normalized, agg, { logger: LOG, ruleId: 'dry-run' });
  if (r.contabilizou && r.cruzou && !estado.fired) {
    estado.fired = true;
    return true;
  }
  return false;
}
// Aritmética da agregação (ADR-0035) — o dry-run simula com estado efêmero.
const { parseWindow, janelaDe, chaveDoGrupo, aplicar } = require('./lib/aggregate-matcher');
// Ponto ÚNICO do bucket (ADR-0008 decisão 2): o service só consome `presignGet`
// — nunca monta chave, nunca fala com o SDK do Object Store.
const storage = require('./lib/tenant-storage');
const queue = require('./lib/job-queue');
// Só o PREDICADO anti-duplicação (`hasLiveScanJob`) — o service não executa
// varredura; ele apenas agenda a primeira, com o mesmo critério do worker.
const scan = require('./connectors/scan');
// Registry da porta push (F4b): o guard XOR de `Sources` e a action de
// credencial leem daqui — a lista de tipos push tem UM dono, como o `READERS`
// do pull.
const { PUSH_TYPES, generatePushCredential, WEBHOOK_PATH } = require('./connectors/push');
// F6b — sonda do modo avançado do arquivamento (a impl vive no connector).
const archiveConn = require('./connectors/archive');
const packs = require('./lib/content-packs');
// ADR-0032 — o texto de conteúdo gerenciado é resolvido na LEITURA: o banco
// grava o CANÔNICO (en) e o service serve {pt,en} do catálogo built-in.
const { resolveLocale, pickText } = require('./lib/i18n-content');
const { CONTENT_FIELDS } = packs;
const { parseSnapshot, effectivePolicy, matchesOf } = require('./lib/matrices');
// Política de supressão (E2): a MESMA sede que o classificador usa para decidir
// chave, janela e arme. A simulação mantém o livro em memória; o classificador o
// espelha no banco — o código que decide é um só.
const { parseKeyFields, assertKeyFields, SuppressionKeyError, attributeHashOf, ledgerKey, SuppressionLedger } = require('./lib/suppression');
// Elegibilidade de matriz: `dryRunMatrix` simula pelo MESMO caminho que o motor
// usa para saber o que avaliaria (escopo por fonte, afinidade, liveness).
const { loadEligibleMatrices } = require('./lib/classifier');
// Publicação de matriz e criação da matriz gerenciada vivem no pack-sync: são
// as MESMAS operações que a política do worker executa sozinha, e duplicá-las
// aqui abriria a porta para os dois caminhos divergirem em silêncio.
const { ensureManagedMatrix, publishMatrixVersion, freeMatrixName } = require('./lib/pack-sync');

const LOG = cds.log('main-service');

// ── Limites de cadência (PLAN master P3) ────────────────────────────────────
/**
 * Piso absoluto da cadência de FONTE, em minutos: nenhuma fonte varre mais
 * rápido. Baixou de 15 para 10 na emenda de 2026-08-10 à P3 do master, para
 * que a detecção de silêncio de fonte (F4c) caiba em 10 min.
 */
const SCAN_FLOOR_MINUTES = 10;
/**
 * Piso da cadência de DIGEST (ADR-0026), em minutos. Constante PRÓPRIA de
 * propósito: até 2026-08-19 os dois pisos eram a MESMA constante, e baixar o
 * da fonte teria baixado de carona o do digest — permitindo e-mail a cada 10
 * min, que é decisão do ADR-0026, não da F4c (PLAN_CTX_WATCHDOG_SILENCIO
 * §3.6). NUNCA voltar a compartilhar constante com a fonte.
 */
const DIGEST_FLOOR_MINUTES = 15;
/** Teto: uma varredura por dia é o mínimo de cadência aceito. Único de
 *  propósito — nada distingue o teto entre os dois eixos. */
const SCAN_CEILING_MINUTES = 1440;
/** Teto duro de eventos por simulação (PLAN R7 — protege memória/tempo do srv). */
const DRY_RUN_MAX_EVENTS = 5000;
// Teto da amostra COLADA (E2): o corpo do pedido é do autor da regra, não da
// base do tenant, e cem eventos já cobrem qualquer rajada que alguém cole à mão.
const DRY_RUN_MAX_SAMPLE_EVENTS = 100;
// Quantos eventos voltam na amostra da resposta. Era literal em três pontos do
// dry-run; virou constante porque a simulação de matriz devolve amostra POR
// REGRA e as duas superfícies têm de cortar no mesmo número.
const DRY_RUN_SAMPLE_SIZE = 20;

/**
 * Subdomínio do ASSINANTE a partir do TOKEN da requisição (ADR-0023).
 *
 * Nunca de `req.data` nem de query param, e isso não é preciosismo: o
 * subdomínio vira o `iss` que decide de QUAL subaccount as destinations — e as
 * credenciais dentro delas — são lidas. O próprio SDK adverte que um `iss`
 * influenciável pelo cliente é acesso cross-tenant. Só o token serve.
 *
 * Três fontes, todas derivadas do token, na ordem em que são confiáveis:
 * o `authInfo` do XSSEC, o claim `ext_attr.zdn` e o subdomain do tokenInfo.
 * Sem nenhuma delas, devolve null — e o chamador RECUSA (não adivinha).
 */
/**
 * Token BRUTO da requisição — a credencial que o Destination Service honra.
 *
 * MEDIDO: `serviceToken('destination', { iss })` ignora o `iss` e devolve
 * token do provider; só com `jwt` o token sai no tenant do assinante. E o
 * token da requisição é inforjável aqui: a camada de autenticação do CAP já
 * o validou antes de qualquer handler rodar.
 */
/**
 * Bearer BRUTO do cabeçalho `Authorization`.
 *
 * É o ÚLTIMO recurso das duas leituras abaixo, e existe porque as anteriores
 * dependem da forma de `authInfo`/`tokenInfo`, que muda entre versões de
 * `@sap/xssec` — e, medido em runtime no DEV (2026-08-10), no par que está
 * deployado NENHUMA delas responde: `listSourceCandidates` recusava com
 * `destination_tenant_context_required` para um usuário legítimo, num tenant
 * cujo subdomínio o próprio log do CAP imprimia (`tenant_subdomain`).
 *
 * Ler o header aqui é seguro: quando um handler roda, a camada de autenticação
 * do CAP já validou a assinatura do token (e a action ainda exige `Admin`).
 * O que continua PROIBIDO é aceitar subdomínio de `req.data` ou de query param
 * — aí sim seria escolha do cliente sobre qual subaccount ler (ADR-0023).
 */
function bearerOf(req) {
  const auth = req?.http?.req?.headers?.authorization;
  if (typeof auth !== 'string') return null;
  const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
  return m ? m[1] : null;
}

/** Payload decodificado do bearer — leitura, não validação (já validado). */
function bearerPayload(req) {
  const jwt = bearerOf(req);
  const parte = jwt && jwt.split('.')[1];
  if (!parte) return null;
  try {
    return JSON.parse(Buffer.from(parte, 'base64url').toString('utf8'));
  } catch (e) {
    return null;   // token opaco ou malformado: quem chama trata como ausência
  }
}

function tokenOf(req) {
  const authInfo = req?.http?.req?.authInfo;
  const viaAuthInfo = typeof authInfo?.getAppToken === 'function' ? authInfo.getAppToken() : null;
  if (viaAuthInfo) return viaAuthInfo;
  const tokenInfo = req?.user?.tokenInfo;
  const viaTokenInfo = typeof tokenInfo?.getTokenValue === 'function' ? tokenInfo.getTokenValue() : null;
  return viaTokenInfo || bearerOf(req);
}

function subdomainOf(req) {
  const authInfo = req?.http?.req?.authInfo;
  const viaAuthInfo = typeof authInfo?.getSubdomain === 'function' ? authInfo.getSubdomain() : null;
  if (viaAuthInfo) return viaAuthInfo;

  const tokenInfo = req?.user?.tokenInfo;
  const payload = typeof tokenInfo?.getPayload === 'function' ? tokenInfo.getPayload() : null;
  const viaClaim = payload?.ext_attr?.zdn;
  if (viaClaim) return viaClaim;

  const viaTokenInfo = typeof tokenInfo?.getSubdomain === 'function' ? tokenInfo.getSubdomain() : null;
  if (viaTokenInfo) return viaTokenInfo;

  // Último recurso: o MESMO claim, lido do bearer validado. Ver `bearerOf`.
  return bearerPayload(req)?.ext_attr?.zdn || null;
}

// ── Knobs da extração de evidência (F6 — registrados em docs) ───────────────
// Sede do leitor estrito; o grafo via tenant-plan já carrega destinations.
const { readPositiveIntEnv: positiveIntEnv } = require('./lib/destinations');

// Lidas POR CHAMADA, não no boot: os knobs são de operação (e o teste os move
// entre casos sem reinstanciar o serviço).
/** Teto da janela pedida, em dias. */
const maxWindowDays = () => positiveIntEnv('EXPORT_MAX_WINDOW_DAYS', 90);
/** Execuções por dia a partir das quais a action recusa com 429 (P8). */
const maxRunsPerDay = () => positiveIntEnv('EXPORT_MAX_RUNS_PER_DAY', 20);
/** Validade da URL assinada, em segundos — curta por decisão (ADR-0008). */
const presignedTtlSeconds = () => positiveIntEnv('PRESIGNED_TTL_SECONDS', 300);

/**
 * Instante legível a partir do que chegou na action, ou `null`.
 * Timestamp inválido vira `null` (nunca `Invalid Date` seguindo adiante): a
 * validação da janela precisa distinguir "ausente/ilegível" de "fora da faixa".
 */
function toInstant(value) {
  if (value === undefined || value === null || value === '') return null;
  const t = new Date(value);
  return Number.isNaN(t.getTime()) ? null : t;
}

/**
 * Extrai os valores válidos de um `type ... enum` do modelo compilado.
 * Fonte única: db/schema.cds — a lista NUNCA é duplicada à mão no handler.
 */
function enumValues(typeFqn) {
  const def = cds.model && cds.model.definitions && cds.model.definitions[typeFqn];
  if (!def || !def.enum) {
    // Falha de boot VISÍVEL: modelo e handler divergiram.
    throw new Error(`enumValues: type '${typeFqn}' não encontrado (ou sem enum) no modelo CDS`);
  }
  return Object.entries(def.enum).map(([symbol, spec]) =>
    (spec && spec.val !== undefined) ? spec.val : symbol
  );
}

/**
 * Linhas que ESTA requisição de escrita realmente atinge.
 *
 * CONTRATO MEDIDO (2026-08-08, CAP 10 + sqlite/HANA — F5): `req.subject`
 * sozinho NÃO carrega o `.where()` de um UPDATE/DELETE programático — quando o
 * alvo é endereçado por where-clause, `SELECT.from(req.subject)` devolve a
 * ENTIDADE INTEIRA. Só quando o alvo vem por chave (o caminho do OData, e o
 * que os testes da F2 exercitavam) o subject já resolve a linha certa.
 *
 * O efeito é traiçoeiro nas duas direções: um guard que rejeita ao encontrar
 * linha protegida passa a recusar escrita legítima em OUTRA linha (falso
 * positivo), e um guard que valida estado lê o estado de linhas erradas.
 *
 * A cláusula fica em `req.query.UPDATE.where` / `req.query.DELETE.where` —
 * aplicá-la por cima do subject cobre as duas formas de endereçamento.
 */
function targetsOf(req, columns) {
  const where = req.query?.UPDATE?.where || req.query?.DELETE?.where;
  const q = SELECT.from(req.subject).columns(...columns);
  if (where) q.where(where);
  return q;
}

// Snapshot da regra: PONTO ÚNICO em srv/lib/rule-definition.js (ADR-0033) —
// a duplicação com o pack-sync foi eliminada junto com a chegada da árvore.
const { buildDefinition } = require('./lib/rule-definition');

module.exports = cds.service.impl(function () {
  const {
    Systems,
    Sources, Rules, RuleVersions, Events, ContentPacks,
    JobRuns,
    RuleMatrices, MatrixRules, MatrixVersions, MatrixSources, MatrixNotificationTargets,
    NotificationTemplates, NotificationSettings, ArchiveSettings,
    Extractions, ObjectRegistry, ObjectAccessLog,
  } = this.entities;

  // Resolvidos UMA vez no boot, direto do modelo compilado.
  const OPERATOR_VALUES = enumValues('mav.context.RuleOperator');
  const CRITICALITY_VALUES = enumValues('mav.context.Criticality');
  const ORIGIN_VALUES = enumValues('mav.context.RuleOrigin');
  const ARTIFACT_TYPES = enumValues('mav.context.ArtifactType');
  const CHANNEL_VALUES = enumValues('mav.context.ChannelType');

  // ── G1: violação de UNIQUE/PK do banco vira 409 tipado ───────────────
  // Sem este hook, TODA constraint do modelo devolve o erro cru do driver
  // (medido: `ERR_SQLITE_ERROR`, sem status → 500) em qualquer caminho que
  // não seja um dos dois try/catch específicos do repo.
  //
  // O `return` da primeira linha é a fronteira INTEIRA desta conversão, e ele
  // é mais importante do que parece: o `on('error')` do CAP é invocado também
  // para os `req.reject` TIPADOS dos handlers — medido na probe da ETAPA 1
  // (pitfalls §6.11), não só para exceções não capturadas. Quem protege
  // `cadence_below_floor`, `rule_version_conflict` e todos os outros é o
  // discriminador NUMÉRICO de `isUniqueViolation` (errors.js), que devolve
  // false para code textual — nunca a suposição de que erro tipado não chega
  // até aqui. TC-GRD-2/TC-GRD-3 guardam essa fronteira.
  this.on('error', (err) => {
    if (isUniqueViolation(err)) {
      const { label, key } = entityLabelFromDbError(err) ?? {};
      const conflict = entityDuplicateKey(label, key);
      err.sqlCode = err.code;           // preserva o código do driver p/ diagnóstico
      err.code = conflict.code;
      err.message = conflict.message;
      err.status = err.statusCode = 409;
      return;
    }

    // ── G3: a recusa NATIVA de propriedade desconhecida ganha o envelope
    // do produto. O CAP já detecta o campo extra (medido — ver o cabeçalho de
    // lib/strict-payload.js), mas devolve 400 SEM `code`, e o contrato manda o
    // cliente rotear por `code`. Aqui só se acrescenta a chave reservada e a
    // mensagem rica; a detecção continua sendo do framework.
    const desconhecida = strictPayload.parseUnknownProperty(err);
    if (desconhecida) {
      const tipado = payloadPropertyUnknown(desconhecida.entity, desconhecida.property);
      err.nativeMessage = err.message;  // o texto do CAP fica para diagnóstico
      err.code = tipado.code;
      err.message = tipado.message;
      err.status = err.statusCode = 400;
    }
  });

  // O modelo e o registry do avaliador precisam concordar: divergência aqui
  // significaria regra publicável que o avaliador não sabe executar.
  const modelOnly = OPERATOR_VALUES.filter((v) => !OPERATOR_NAMES.includes(v));
  const libOnly = OPERATOR_NAMES.filter((v) => !OPERATOR_VALUES.includes(v));
  if (modelOnly.length || libOnly.length) {
    throw new Error(
      `divergência de operadores entre db/schema.cds e rule-evaluator.js — ` +
      `só no modelo: [${modelOnly}], só na lib: [${libOnly}]`
    );
  }

  // ══ Guards de escrita ════════════════════════════════════════════════════

  /** Identidade do sistema como o USUÁRIO a enxerga: sem caixa, sem borda. */
  const normalizedSystemName = (v) => String(v ?? '').trim().toLowerCase();

  /**
   * Nome de sistema não se repete no tenant (TC-F7-13).
   *
   * O seletor do assistente identifica o sistema pelo NOME — dois "BTP do
   * cliente (prova F7)" na mesma lista são indistinguíveis para quem escolhe
   * (aconteceu na validação de runtime da F7). A escrita é o único lugar onde
   * isso se resolve: na leitura já não há como desempatar.
   *
   * A comparação é por nome NORMALIZADO (trim + minúsculas) e roda em JS, não
   * em SQL, de propósito: `LOWER()` do SQLite é ASCII-only e deixaria passar
   * "PRODUÇÃO" vs "produção"; `toLowerCase()` do JS é Unicode. O preço é ler a
   * tabela de sistemas do tenant — dezenas de linhas, não milhões.
   *
   * Escopo: o tenant JÁ é a fronteira (um container HDI por assinante —
   * ADR-0014), então o SELECT enxerga só os sistemas dele. Nenhum filtro de
   * tenant é acrescentado aqui, e não existe discriminador a acrescentar
   * (AGENTS.md invariante 8).
   *
   * O que esta guarda NÃO fecha: a janela TOCTOU entre o SELECT e o INSERT —
   * dois POSTs simultâneos com o mesmo nome passam os dois. Fechar de verdade
   * exige constraint no banco, e uma UNIQUE em `name` não cobriria a variação
   * de caixa/espaço que é justamente o caso do usuário: precisaria de coluna
   * normalizada persistida (mudança de modelo + `cds upgrade` de frota, com
   * limpeza prévia dos duplicados que já existem no DEV). Fica registrado como
   * limite conhecido, não como esquecimento.
   */
  this.before(['CREATE', 'UPDATE'], Systems, async (req) => {
    // INSERT em lote entrega `req.data` como ARRAY (DT-CTX-GUARD-BATCH-01, que
    // nasceu de um guard vizinho lendo `req.data.<campo>` direto).
    const entries = Array.isArray(req.data) ? req.data : [req.data];
    const pedidos = entries
      .map((e) => e && e.name)
      .filter((n) => n !== undefined && n !== null)
      .map((n) => ({ raw: String(n), norm: normalizedSystemName(n) }));
    if (!pedidos.length) return;   // UPDATE que não mexe no nome

    // Colisão DENTRO do próprio pedido — nenhum SELECT a pegaria.
    const porNome = new Map();
    for (const p of pedidos) {
      if (porNome.has(p.norm)) return req.reject(systemNameTaken(p.raw));
      porNome.set(p.norm, p.raw);
    }

    // No UPDATE as linhas-alvo não colidem consigo mesmas. `req.subject`
    // resolve o alvo em qualquer forma de endereçamento (chave na URL,
    // where-clause, lote) — a lição do `targetsOf`.
    let alvos = [];
    if (req.event === 'UPDATE') {
      alvos = (await targetsOf(req, ['ID'])).map((r) => r.ID);
      // Renomear 2+ sistemas para o MESMO nome é criar a duplicata por
      // construção: o SELECT abaixo não veria nada, porque o conflito ainda
      // não existe no banco.
      if (alvos.length > 1) return req.reject(systemNameTaken(pedidos[0].raw));
    }
    const proprios = new Set(alvos);

    for (const row of await SELECT.from(Systems).columns('ID', 'name')) {
      if (proprios.has(row.ID)) continue;
      const conflito = porNome.get(normalizedSystemName(row.name));
      if (conflito !== undefined) return req.reject(systemNameTaken(conflito));
    }
  });

  /**
   * G4 — GUARDA de integridade referencial no DELETE de pai gravável.
   *
   * Esta função é a guarda; os quatro `this.before('DELETE', …)` que a chamam
   * são os call sites (`Systems` e `Sources` logo abaixo; `Rules` e
   * `RuleMatrices` dentro dos guards de conteúdo que já existiam, DEPOIS deles
   * — a mensagem de baseline/managed é mais específica e deve vir primeiro).
   *
   * Ordem interna, que é o invariante: conta bloqueadores → se houver, recusa
   * com 409 SEM tocar em nada → só então limpa o operacional. Limpar antes de
   * saber se o DELETE vai passar destruiria estado de uma operação recusada.
   *
   * Tudo em `cds.tx(req)`: a limpeza vive na transação do request, então um
   * DELETE que falhe depois leva a limpeza junto no rollback (TC-GRD-8b).
   */
  async function protegeDelete(req, parentFqn, label) {
    const ids = (await targetsOf(req, ['ID'])).map((r) => r.ID).filter(Boolean);
    if (!ids.length) return;

    const tx = cds.tx(req);
    const bloqueadores = await refIntegrity.findBlockers(tx, parentFqn, ids);
    if (bloqueadores.length) {
      return req.reject(entityHasChildren(
        label,
        refIntegrity.formatBlockers(bloqueadores),
        refIntegrity.totalBlockers(bloqueadores),
      ));
    }
    await refIntegrity.cleanupOperationalRows(tx, parentFqn, ids);
  }

  /** G4 call site — `Systems` não tinha handler de DELETE nenhum. */
  this.before('DELETE', Systems, (req) => protegeDelete(req, 'mav.context.Systems', 'Systems'));

  /** G4 call site — `Sources` também não tinha. */
  this.before('DELETE', Sources, (req) => protegeDelete(req, 'mav.context.Sources', 'Sources'));

  /**
   * Uma destination, uma fonte (DT-CTX-SOURCE-UNIQUE-INERTE-01).
   *
   * O `db/schema.cds` anunciava isto com um `@assert.unique` sobre o elemento —
   * e essa forma é INERTE no CAP: só a forma de ENTIDADE
   * (`@assert.unique: { nome: [campos] }`) chega ao DDL. Medido em 2026-08-10:
   * `cds compile --to sql` emite quatro constraints, nenhuma em `Sources`. A
   * anotação foi removida junto com este handler — guarda que não guarda é pior
   * que guarda ausente, porque quem lê o modelo confia nela.
   *
   * O que estava aberto: duas fontes para a mesma destination fazem o produto
   * ler o mesmo sistema duas vezes. A unicidade de `Events` é
   * `(source, nativeEventId, payloadHash)`, e como o `source` difere o mesmo
   * registro entra duas vezes, vira dois `Findings` (a unicidade lá é
   * `(event, rule, matrix)`) e o cliente recebe o alerta em duplicidade.
   *
   * Comparação EXATA (só `trim`), ao contrário da de `Systems`: ver o porquê em
   * `sourceDestinationTaken` (errors.js). Mesmo limite TOCTOU da guarda de
   * `Systems`, e pelas mesmas razões registradas lá.
   */
  async function recusaDestinationRepetida(req) {
    const entries = Array.isArray(req.data) ? req.data : [req.data];
    const pedidos = entries
      .map((e) => e && e.destinationName)
      .filter((n) => n !== undefined && n !== null)
      .map((n) => String(n).trim())
      .filter((n) => n !== '');
    if (!pedidos.length) return;   // UPDATE que não mexe na destination

    const pedidosSet = new Set();
    for (const nome of pedidos) {
      if (pedidosSet.has(nome)) return req.reject(sourceDestinationTaken(nome));
      pedidosSet.add(nome);
    }

    let alvos = [];
    if (req.event === 'UPDATE') {
      alvos = (await targetsOf(req, ['ID'])).map((r) => r.ID);
      if (alvos.length > 1) return req.reject(sourceDestinationTaken(pedidos[0]));
    }
    const proprios = new Set(alvos);

    for (const row of await SELECT.from(Sources).columns('ID', 'destinationName')) {
      if (proprios.has(row.ID)) continue;
      const nome = String(row.destinationName ?? '').trim();
      if (pedidosSet.has(nome)) return req.reject(sourceDestinationTaken(nome));
    }
  }

  /** Cadência das fontes (TC-CTX-3). */
  this.before(['CREATE', 'UPDATE'], Sources, async (req) => {
    // Unicidade PRIMEIRO e no MESMO handler, as duas coisas por medição:
    //
    // • no mesmo handler porque, num `before` vizinho, a sequência "handler A
    //   lê a tabela → handler B recusa" trava o SQLite de teste sem devolver
    //   erro (test-rule-motor.js parava no primeiro caso, 3/3 execuções);
    // • primeiro porque a checagem de cadência abaixo ainda lê `req.data.<campo>`
    //   direto e, num INSERT em lote, o CAP entrega `req.data` como ARRAY — ela
    //   recusaria com `field_required` antes de qualquer coisa
    //   (DT-CTX-GUARD-BATCH-01, ainda aberta: um lote de fontes VÁLIDAS e
    //   distintas continua esbarrando nela, por outro motivo).
    const recusa = await recusaDestinationRepetida(req);
    if (recusa !== undefined) return recusa;

    // G2 (ADR-0030) — o valor GRAVADO passa a ser o normalizado. Até aqui o
    // `trim` vivia só na COMPARAÇÃO de unicidade: ' d1 ' era recusado como
    // repetido de 'd1' (certo) mas, quando entrava, entrava com os espaços —
    // duas linhas distintas para a constraint e a mesma destination para o
    // produto. Roda antes da desestruturação abaixo, para o resto do handler
    // enxergar o valor final.
    for (const entry of Array.isArray(req.data) ? req.data : [req.data]) {
      if (entry?.destinationName !== undefined && entry.destinationName !== null) {
        entry.destinationName = String(entry.destinationName).trim();
      }
      // `connectorType` pela MESMA razão, e o custo de não fazer foi medido: o
      // guard de regime abaixo apara o valor só para CONSULTAR o registry, então
      // ` S4_EVENTS ` passa na validação e é gravado com os espaços. A partir
      // daí tudo que compara o valor por igualdade falha em silêncio — o filtro
      // de afinidade de matriz pula a matriz certa, a porta push devolve
      // `connector_not_available` em toda entrega e a ingestão recusa o lote.
      // O cliente vê a fonte criada com sucesso e nada funciona nela.
      if (entry?.connectorType !== undefined && entry.connectorType !== null) {
        entry.connectorType = String(entry.connectorType).trim();
      }
    }

    // ── F8a: cota de fontes do plano (só CREATE) ──────────────────────────
    // NESTE handler, e não num `before` vizinho, pelo mesmo motivo medido lá em
    // cima: "handler A lê a tabela → handler B recusa" trava o SQLite de teste
    // sem devolver erro.
    //
    // `UPDATE` fica de fora de propósito: editar fonte existente não muda a
    // contagem, e recusá-la puniria o cliente por um estado que ele já tem.
    //
    // O lote conta pelo TAMANHO: um CREATE em array cria N linhas na mesma
    // transação, e contar 1 deixaria a cota ser furada por payload em lote (a
    // lição do TC-GRD-14c, do outro guard de lote).
    //
    // TOCTOU declarado: duas requisições simultâneas podem passar juntas e
    // estourar a cota em 1. É o mesmo trade-off já aceito na guarda de
    // unicidade acima — cota é limite comercial, não invariante de integridade,
    // e não existe constraint de "contar linhas por tenant".
    if (req.event === 'CREATE') {
      // `maxSources === null` = plano desconhecido (provider fora, tenant sem
      // linha): NÃO limita. Cair no tier gratuito aqui bloquearia cliente
      // pagante por defeito de infra — ver o bloco de `limitsFor`.
      const { plan, maxSources } = await limitsFor(req.tenant, { logger: LOG });
      if (maxSources !== null) {
        const atual = await SELECT.one.from(Sources).columns('count(*) as n');
        const entrando = Array.isArray(req.data) ? req.data.length : 1;
        if (Number(atual?.n ?? 0) + entrando > maxSources) {
          return req.reject(tierLimitExceeded('sources', maxSources, plan));
        }
      }
    }

    const entradas = entradasDe(req);
    for (const [i, entrada] of entradas.entries()) {
      const { destinationName, scanEveryMinutes, scanOverlapMinutes } = entrada;

      // ── REGIME DA FONTE: pull XOR push (ADR-0017/F4b) ──────────────────
      // As duas portas de ingestão se excluem NA LINHA: pull aponta para uma
      // destination do assinante (ADR-0023) e o tipo do conector vem de lá;
      // push não tem destination (o broker entrega) e por isso declara o tipo
      // na coluna. Aceitar os dois juntos criaria uma fonte com DUAS
      // identidades de conector e nenhum critério para decidir qual vale.
      //
      // Estado efetivo, não payload: no UPDATE parcial o campo omitido mantém
      // o gravado, senão um PATCH de cadência numa fonte push seria lido como
      // "virou pull sem destination" e recusado sem motivo.
      let tipo = entrada.connectorType;
      let destino = destinationName;
      const preencheu = (v) => v !== undefined && v !== null && String(v).trim() !== '';
      // O que o CLIENTE mandou, guardado ANTES da fusão com o estado efetivo:
      // é o payload que diz se ele está DECLARANDO um tipo, e é só isso que a
      // recusa de "os dois juntos" pode olhar (F4d — ver abaixo).
      const tipoNoPayload = preencheu(entrada.connectorType);
      if (req.event === 'UPDATE' && (tipo === undefined || destino === undefined)) {
        const [atual] = await targetsOf(req, ['connectorType', 'destinationName']);
        if (atual) {
          if (tipo === undefined) tipo = atual.connectorType;
          if (destino === undefined) destino = atual.destinationName;
        }
      }
      const temTipo = preencheu(tipo);
      const temDestino = preencheu(destino);
      // REGIME pelo DESTINO, não pela presença do tipo (F4d, 2026-09-01): desde
      // a guarda R4, o executor SCAN grava `connectorType` também em fonte PULL
      // — como VÍNCULO do tipo que resolveu da destination, não como declaração
      // do cliente. Ler a presença da coluna como "é push" passou a recusar todo
      // PATCH de fonte pull já varrida (`connector_not_available`), porque o
      // tipo pinado não está — nem deve estar — no `PUSH_TYPES`. O
      // discriminador certo é o mesmo que `scan.recovery` já usa: quem tem
      // destination é PULL.
      const ehPush = temTipo && !temDestino;

      if (ehPush && !PUSH_TYPES[String(tipo).trim()]) {
        return req.reject(connectorNotAvailable(String(tipo).trim()));
      }
      // As duas identidades continuam se excluindo NA ENTRADA: o cliente nunca
      // declara tipo para uma fonte com destination (lá o tipo vem da própria
      // destination — ADR-0023). Olha o PAYLOAD, não o estado: senão o vínculo
      // gravado pelo executor seria lido como declaração do cliente.
      if (tipoNoPayload && temDestino) {
        return req.reject(fieldInvalidValue(
          campoNaEntrada('destinationName', i, entradas.length), String(destino), 'vazio em fonte push'
        ));
      }
      if (!temTipo && req.event === 'CREATE' && !temDestino) {
        return req.reject(fieldRequired(campoNaEntrada('destinationName', i, entradas.length)));
      }

      // A35 — LIMPAR o tipo é recusa, não omissão. A guarda acima só olha tipo
      // PREENCHIDO; `null` e `''` passavam e apagavam o pin que o SCAN gravou
      // (`srv/connectors/scan.js` só regrava onde `connectorType` é nulo), e a
      // fonte push ficava sem regime: a porta passa a responder 404 e o
      // agendador do pull não a adota, porque ela não tem destination.
      if (req.event === 'UPDATE'
        && Object.prototype.hasOwnProperty.call(entrada, 'connectorType')
        && !preencheu(entrada.connectorType)) {
        return req.reject(fieldInvalidValue(
          campoNaEntrada('connectorType', i, entradas.length),
          String(entrada.connectorType ?? 'null'), 'um tipo conhecido (limpar o vínculo é ato do executor)'
        ));
      }

      // A36 — estado de EXECUTOR não entra por PATCH. Estas colunas são
      // escritas pelos executores sob anti-retrocesso no WHERE
      // (`archive.js`, `scan.js`); pelo CRUD elas entram sem guarda nenhuma, e
      // uma marca movida para trás refaz janela já arquivada, movida para
      // frente pula evento — em silêncio, nos dois casos.
      for (const campo of ['scanWatermarkTo', 'archiveWatermarkTo', 'apiBudgetTokens', 'apiBudgetRefillAt']) {
        if (Object.prototype.hasOwnProperty.call(entrada, campo)) {
          return req.reject(fieldInvalidValue(
            campoNaEntrada(campo, i, entradas.length), String(entrada[campo]),
            'somente leitura — estado escrito pelos executores'
          ));
        }
      }

    // O pedido MEXE na cadência? Se não mexe, não é ele que responde por um
    // valor gravado que hoje está fora da faixa.
    //
    // A checagem de estado efetivo abaixo continua correta e necessária — o que
    // não pode é cobrá-la de um UPDATE que só liga/desliga a fonte ou troca o
    // sistema. Cobrando, o registro CONGELA: numa fonte cuja cadência gravada
    // esteja abaixo do piso corrente, todo PATCH passa a ser recusado com
    // `cadence_below_floor` falando de um campo que o usuário não abriu — e o
    // próprio conserto (baixar a cadência) também é um PATCH, então não sobra
    // saída pela tela.
    //
    // O estado que dispara isso NÃO exige rebaixamento de plano: com o provider
    // indisponível, `limitsFor` devolve `minScanMinutes: 0` (só o piso ABSOLUTO
    // do produto se aplica) e a fonte nasce legitimamente com 10-59; quando o
    // plano volta a resolver, o piso sobe e a fonte trava.
    const mexeNaCadencia = scanEveryMinutes !== undefined || scanOverlapMinutes !== undefined;
    if (req.event === 'UPDATE' && !mexeNaCadencia) { continue; }

    // Estado efetivo: no UPDATE parcial, o campo omitido mantém o valor gravado.
    // `req.subject` resolve as linhas-alvo qualquer que seja a forma de endereçá-las
    // (chave na URL, where-clause, lote) — extrair ID de req.data/req.params
    // deixaria o UPDATE por where-clause escapar da checagem.
    let interval = scanEveryMinutes;
    let overlap = scanOverlapMinutes;
    if (req.event === 'UPDATE' && (interval === undefined || overlap === undefined)) {
      const [current] = await targetsOf(req, ['scanEveryMinutes', 'scanOverlapMinutes']);
      if (current) {
        if (interval === undefined) interval = current.scanEveryMinutes;
        if (overlap === undefined) overlap = current.scanOverlapMinutes;
      }
    }
    if (interval === undefined) interval = 60;   // default do modelo
    if (overlap === undefined) overlap = 5;

    // F8a — piso por TIER. O piso ABSOLUTO do produto continua sendo o limite
    // inferior de QUALQUER plano: o tier pode ser mais restritivo, nunca mais
    // permissivo (um override de `MIN_SCAN_MINUTES` abaixo de 10 não afrouxa
    // nada — TC-GTM-5). Provider indisponível ⇒ `limitsFor` devolve
    // `minScanMinutes: 0` com WARN — ou seja, NÃO o gratuito: só o piso
    // ABSOLUTO do produto se aplica, e a escrita segue. Quem recusa é a regra,
    // não a infra. Essa diferença importa: enquanto este comentário dizia
    // "o gratuito", ela escondia o caminho pelo qual uma fonte nasce com
    // cadência 10-59 e depois trava quando o plano volta a resolver.
    const { minScanMinutes } = await limitsFor(req.tenant, { logger: LOG });
    const floor = Math.max(SCAN_FLOOR_MINUTES, minScanMinutes);

    if (!Number.isInteger(interval) || interval < floor) {
      return req.reject(cadenceBelowFloor(interval, floor));
    }
    if (interval > SCAN_CEILING_MINUTES) {
      return req.reject(cadenceAboveCeiling(interval, SCAN_CEILING_MINUTES));
    }
    if (!Number.isInteger(overlap) || overlap < 0 || overlap > interval) {
        return req.reject(overlapExceedsInterval(overlap, interval));
      }
    }
  });

  /**
   * PRIMEIRA VARREDURA IMEDIATA (F7 / TC-CTX-21) — fonte nova e habilitada
   * ganha job `SCAN` para AGORA, no fecho da própria criação.
   *
   * Sem isto, a primeira varredura só nascia pela política `recovery`, cujo
   * tick é de ~10 min (`srv/connectors/scan.js`): o cliente terminaria o
   * wizard e ficaria olhando uma tela vazia sem saber se configurou errado ou
   * se é só espera. A promessa do produto é resumo em ≤ 60 s.
   *
   * O predicado anti-duplicação é o MESMO de `scheduleNext`/`recovery`
   * (`hasLiveScanJob`, importado — não reimplementado): os três caminhos
   * podem chegar em qualquer ordem e o resultado tem de ser um único job vivo.
   *
   * `after` e não `before`: só se agenda o que de fato foi criado. Falha aqui
   * NÃO derruba a criação da fonte — a fonte existe, e o `recovery` alcança a
   * varredura em até um tick; derrubar o CREATE seria trocar um atraso de 10
   * min por um erro na cara do cliente no primeiro minuto de uso.
   */
  this.after('CREATE', Sources, async (row, req) => {
    // Lote entrega array (o guard de cadência já recusa esse caminho hoje —
    // finding F12); tratar ambos evita que o hook seja o próximo a quebrar.
    const criadas = Array.isArray(row) ? row : [row];
    const db = cds.tx(req);
    for (const fonte of criadas) {
      if (!fonte?.ID) continue;
      try {
        // `enabled` NÃO vem garantido no row devolvido pelo CREATE (medido: vem
        // `undefined`, não `false`) — ler o estado gravado é a única leitura
        // honesta. Confiar no row agendaria varredura para fonte que o cliente
        // criou desligada.
        const persistida = await db.run(
          SELECT.one.from(Sources).columns('enabled', 'destinationName').where({ ID: fonte.ID })
        );
        if (!persistida || persistida.enabled === false) continue;
        // Fonte PUSH (F4b) não varre: não há destination a resolver, e o SCAN
        // imediato viraria job em retry eterno. Quem alimenta o regime push é
        // o webhook, quando o broker entregar.
        if (!persistida.destinationName) continue;
        if (await scan.hasLiveScanJob(db, fonte.ID)) continue;
        await queue.enqueue(db, { kind: 'SCAN', source: fonte.ID, scheduledAt: Date.now() });
        LOG.info(`[sources] fonte ${fonte.ID} criada habilitada — SCAN imediato enfileirado`);
      } catch (e) {
        LOG.warn(`[sources] não deu para agendar o SCAN imediato da fonte ${fonte.ID}: ${e.message} — o recovery alcança em até um tick`);
      }
    }
  });

  // ══════════════════════════════════════════════════════════════════════════
  // Texto de conteúdo gerenciado no idioma da tela (ADR-0032)
  // ══════════════════════════════════════════════════════════════════════════

  /**
   * Colunas que o swap precisa LER para decidir, por entidade. Não são dado de
   * produto: são o discriminador (quem é gerenciado) e a identidade no catálogo.
   */
  const I18N_DISCRIMINADOR = {
    // A identidade da regra no catálogo é (pack, ruleKey): a chave se repete entre packs.
    'MainService.Rules': ['origin', 'ruleKey', 'pack_packId', 'name', 'description'],
    'MainService.RuleMatrices': ['origin', 'name', 'description'],
  };

  /**
   * Garante o discriminador sob `$select`.
   *
   * Sem isto, `?$select=name,description` — a projeção que a UI usa — esconde
   * `origin`/`ruleKey`, o `after` não tem como saber se a linha é gerenciada e
   * o texto volta em pt: defeito que se lê como "a tradução não funciona".
   * O que foi acrescentado fica anotado em `req._i18nAdded` e o `after` remove
   * da resposta — o contrato do `$select` sai intacto para o cliente.
   */
  this.before('READ', [Rules, RuleMatrices], (req) => {
    const cols = req.query?.SELECT?.columns;
    if (!Array.isArray(cols) || !cols.length) return;   // SELECT * já traz tudo
    const alvo = I18N_DISCRIMINADOR[req.target?.name] || [];
    const nomeDe = (c) => (typeof c === 'string' ? c : c.ref?.[c.ref.length - 1]);
    const presentes = new Set(cols.map(nomeDe).filter(Boolean));
    if (cols.some((c) => c === '*' || nomeDe(c) === '*')) return;
    // `name` entra para as MATRIZES porque é ele que as identifica no catálogo
    // (`idx.get('matrix:' + linha.name)`), do mesmo jeito que `(pack, ruleKey)`
    // identifica a regra. Sem ele, `$select=description` sozinho chegava ao
    // `after` sem a chave de busca e a descrição voltava na língua do banco —
    // a mesma classe de defeito que o complemento existe para evitar (A62).
    const identidade = req.target?.name === 'MainService.RuleMatrices'
      ? ['origin', 'name']
      : ['origin', 'ruleKey', 'pack_packId'];
    const faltando = alvo.filter((f) => !presentes.has(f) && identidade.includes(f));
    if (!faltando.length) return;
    for (const f of faltando) cols.push({ ref: [f] });
    req._i18nAdded = faltando;
  });

  /**
   * Troca o texto gravado pelo do catálogo no locale da request — SÓ quando o
   * valor gravado é ALGUM texto que o catálogo conhece ([ADR-0032], decisão
   * 4): o canônico (en) ou um legado (pt, dos tenants instalados sob o
   * ADR-0031, que assim migram sem script — `name`/`description` não são
   * dimensão de sync, então nenhuma passada os converteria sozinha). Texto
   * divergente de TODOS os conhecidos = o cliente renomeou, e renomeação do
   * cliente nunca é sobrescrita. Cópia `origin: USER` jamais entra aqui.
   */
  this.after('READ', [Rules, RuleMatrices], (result, req) => {
    const linhas = Array.isArray(result) ? result : (result ? [result] : []);
    if (!linhas.length) return;
    const lang = resolveLocale(req.locale);   // uma vez por request (molde system-types.js:85)
    const idx = packs.localizedTextIndex();
    const ehMatriz = req.target?.name === 'MainService.RuleMatrices';

    for (const linha of linhas) {
      if (!linha || typeof linha !== 'object') continue;
      const gerenciada = ehMatriz ? linha.origin === 'MAV' : linha.origin === 'PACK';
      if (gerenciada) {
        // Regra casa por (pack, ruleKey) — a identidade estável no catálogo; a
        // `ruleKey` sozinha se repete entre packs e serviria o texto do pack
        // errado. Matriz não tem FK de pack, então casa pelo TEXTO gravado — e o
        // índice registra a matriz sob todos os idiomas conhecidos, para o legado
        // casar também.
        const entrada = ehMatriz ? idx.get(`matrix:${linha.name}`) : idx.get(`rule:${linha.pack_packId}/${linha.ruleKey}`);
        if (entrada) {
          for (const campo of ['name', 'description']) {
            if (linha[campo] === undefined || entrada[campo] === undefined) continue;
            if (!packs.knownTexts(entrada[campo]).includes(linha[campo])) continue;   // renomeado pelo cliente
            const traduzido = pickText(entrada[campo], lang);
            if (traduzido) linha[campo] = traduzido;
          }
        }
      }
      for (const extra of req._i18nAdded || []) delete linha[extra];
    }
  });

  /**
   * Entradas que ESTA escrita carrega (DT-CTX-GUARD-BATCH-01).
   *
   * O CAP entrega `req.data` como ARRAY num INSERT com várias entries e como
   * OBJETO quando é uma só. Guard que lê `req.data.<campo>` direto tem dois
   * desfechos ruins em lote, ambos medidos: recusa um lote VÁLIDO com
   * `field_required` (o campo está nas entradas, não no array) ou — pior —
   * fica INERTE e deixa passar o inválido, porque `req.data.address` é
   * `undefined` e o guard retorna cedo, GRAVANDO o que deveria recusar.
   *
   * Todo guard de CREATE/UPDATE valida **entrada a entrada** por aqui.
   */
  const entradasDe = (req) => (Array.isArray(req.data) ? req.data : [req.data]).filter(Boolean);

  /** Rótulo do campo com a posição — só quando o lote tem mais de uma entrada. */
  const campoNaEntrada = (campo, i, total) => (total > 1 ? `${campo} (entrada ${i + 1})` : campo);

  /**
   * Conteúdo gerenciado é imutável no tenant — ponto ÚNICO da checagem
   * (DT-CTX-UPSERT-PACK-GUARD-01).
   *
   * Existia só no `before('UPDATE', Rules)`, então a action `UpsertSimpleRule`
   * reescrevia `CONTENT_FIELDS` de regra `origin: PACK` sem passar por lugar
   * nenhum: o mesmo pedido era 403 pelo PATCH e 200 pela action. Guarda que vale
   * em um caminho e não no vizinho não é guarda — é sorte de roteamento.
   *
   * `req.reject` lança no CAP 10; o `return true` após ele é defesa inalcançável,
   * e não devolve o controle ao chamador.
   * @returns {boolean} false quando a guarda não se aplica
   */
  function recusaConteudoManaged(req, rule, payload) {
    if (!rule || rule.origin !== 'PACK') return false;
    const touched = CONTENT_FIELDS.filter((f) => payload[f] !== undefined);
    if (!touched.length) return false;
    req.reject(rulePackContentImmutable(rule.name, touched));
    return true;
  }

  /**
   * Um modo por linha (ADR-0033): árvore OU condições discretas, nunca as duas.
   *
   * Vive numa função porque DOIS caminhos escrevem em `Rules` — o `before` da
   * entidade e o corpo de `UpsertSimpleRule`, que grava direto em `cds.db` e
   * por isso não passa pelo `before` (A7). Enquanto a regra existia só num
   * deles, o estado que o PATCH recusava entrava pela action, e o mesmo pedido
   * respondia coisas diferentes conforme o caminho.
   */
  const MSG_MODO_MISTO = "'definition' (árvore) e 'field'/'operator'/'value' na mesma regra — um modo por linha (ADR-0033)";
  const modoMisto = (ef) => {
    const temArvore = ef.definition !== undefined && ef.definition !== null && String(ef.definition).trim() !== '';
    const temDiscretas = [ef.field, ef.operator, ef.value]
      .some((v) => v !== undefined && v !== null && String(v).trim() !== '');
    return temArvore && temDiscretas;
  };

  /** Enums e obrigatórios de `Rules` (L10 — o CAP não valida enum em runtime). */
  this.before(['CREATE', 'UPDATE'], Rules, async (req) => {
    const entradas = entradasDe(req);

    // Estado atual dos alvos — só quando um UPDATE toca o MODO da regra
    // (payload parcial: decidir por payload sozinho deixaria passar um
    // `definition` gravado por cima de uma linha v1 sem limpar as discretas).
    const tocaModo = (e) => ['field', 'operator', 'value', 'definition'].some((k) => e[k] !== undefined);
    const alvos = (req.event === 'UPDATE' && entradas.some(tocaModo))
      ? await targetsOf(req, ['ID', 'field', 'operator', 'value', 'definition'])
      : [];

    for (const [i, entrada] of entradas.entries()) {
      const { name, criticality, origin } = entrada;

      // ── Guard de MODO (ADR-0033 r.2): exatamente um por linha ──────────────
      // Efetivo = payload sobre o estado atual (UPDATE) ou o próprio payload
      // (CREATE). Regra em modo árvore deixa field/operator/value NULL; regra
      // v1 não carrega `definition`. Os dois juntos = ambiguidade recusada.
      const efetivos = req.event === 'UPDATE' && alvos.length
        ? alvos.map((a) => ({ ...a, ...entrada }))
        : [entrada];
      for (const ef of efetivos) {
        if (modoMisto(ef)) return req.reject(ruleDefinitionInvalid(MSG_MODO_MISTO));
        const temArvore = ef.definition !== undefined && ef.definition !== null && String(ef.definition).trim() !== '';
        if (req.event === 'CREATE') {
          if (name === undefined || name === null || String(name).trim() === '') {
            return req.reject(fieldRequired(campoNaEntrada('name', i, entradas.length)));
          }
          if (!temArvore) {
            for (const key of ['field', 'operator']) {
              const val = ef[key];
              if (val === undefined || val === null || String(val).trim() === '') {
                return req.reject(fieldRequired(campoNaEntrada(key, i, entradas.length)));
              }
            }
          }
        }
        // ── Validação da árvore NA ESCRITA (ADR-0033 r.3 — o defeito nº 1 da
        // origem não é herdado): compila; falha nomeia o caminho do nó. ──
        if (temArvore) {
          validarDefinicao(req, typeof ef.definition === 'string' ? ef.definition : JSON.stringify(ef.definition));
        }
      }

      // Chave de supressão (E2), na MESMA porta e com o mesmo regime: chave
      // fora do vocabulário nunca persiste. Normaliza o que fica gravado —
      // `'[]'` continua `'[]'`, ausente continua ausente.
      if (entrada.suppressionKeyFields !== undefined) {
        entrada.suppressionKeyFields = validarChaveDeSupressao(req, entrada.suppressionKeyFields);
      }

      const operator = entrada.operator;
      if (operator !== undefined && operator !== null && !OPERATOR_VALUES.includes(operator)) {
        return req.reject(fieldInvalidValue('operator', operator, OPERATOR_VALUES));
      }
      if (criticality !== undefined && !CRITICALITY_VALUES.includes(criticality)) {
        return req.reject(fieldInvalidValue('criticality', criticality, CRITICALITY_VALUES));
      }
      if (origin !== undefined && !ORIGIN_VALUES.includes(origin)) {
        return req.reject(fieldInvalidValue('origin', origin, ORIGIN_VALUES));
      }

      // ── Afinidade de conector: aparada, vazia vira NULL, valor conferido ──
      // O trim é a parte que não pode faltar: gravado com espaço de borda, o
      // valor deixa de casar por IGUALDADE em todo consumidor (o filtro do
      // classificador, o diff do pack-sync, a guarda de vínculo) e a regra fica
      // muda sem nenhum erro — o mesmo defeito que `Sources.connectorType` já
      // pagou (TC-PORT-19). `entradasDe` devolve as próprias entradas de
      // `req.data`, então o valor aparado é o que persiste.
      if (entrada.connectorType !== undefined) {
        const aparado = entrada.connectorType === null ? null : String(entrada.connectorType).trim();
        entrada.connectorType = aparado || null;
        if (entrada.connectorType !== null) {
          const conhecidos = systemTypes.knownConnectorTypes();
          if (!conhecidos.includes(entrada.connectorType)) {
            return req.reject(fieldInvalidValue('connectorType', entrada.connectorType, conhecidos));
          }
        }
      }
    }
  });

  /**
   * Baseline protegida (GUARDA CRÍTICA — mutação M2): regra herdada de content
   * pack não é removível nem desativável. Vale para humano e para agente
   * (§11.4 do master: baseline nunca operável por IA).
   */
  this.before(['UPDATE', 'DELETE'], Rules, async (req) => {
    // `req.subject` = as linhas que ESTA requisição atinge, endereçadas por
    // chave OU por where-clause OU em lote. Extrair o ID de req.data/req.params
    // cobriria só a forma com chave na URL: um `DELETE ... where(...)` passaria
    // direto pela guarda (defeito real, pego pelo TC-F2-4).
    const targets = await targetsOf(req, ['ID', 'name', 'baselineProtected', 'origin']);

    // GUARDA POR DIMENSÃO (ADR-0022): em regra `origin: PACK`, o CONTEÚDO é da
    // MAV e é imutável no tenant; o ESTADO operacional continua sendo do
    // cliente. Sem essa separação, "imutável" obrigaria o cliente a copiar o
    // pack inteiro só para silenciar uma regra barulhenta — pior UX, e ele
    // perderia os updates. Customização de conteúdo = cópia da regra (copyRule).
    // O DISCRIMINADOR DA GUARDA NÃO PODE SER GRAVÁVEL POR QUEM ELA RESTRINGE.
    // `origin` e `baselineProtected` são o que decidem se a regra é conteúdo
    // gerenciado; aceitá-los num PATCH deixa a família inteira de guardas do
    // ADR-0022 contornável por UMA linha de payload. Medido antes do fix:
    // `PATCH Rules(id) {origin:'USER'}` era ACEITO numa regra do pack e, a
    // partir dali, PATCH de conteúdo e `revertRule` passavam — com
    // `pack_packId` ainda apontando para o pack, de modo que o sync passaria a
    // brigar com a linha. É o mesmo tratamento que `RuleMatrices` já dá aos
    // seus campos de procedência: o servidor decide, o payload não opina.
    const procedencia = ['origin', 'baselineProtected'].filter((f) => entradasDe(req).some((e) => e[f] !== undefined));
    if (req.event === 'UPDATE' && procedencia.length) {
      const alvo = targets[0];
      return req.reject(rulePackContentImmutable(alvo?.name ?? '—', procedencia));
    }

    if (req.event === 'UPDATE' && recusaConteudoManaged(req, targets.find((r) => r.origin === 'PACK'), req.data)) return;

    const protectedRule = targets.find((r) => r.baselineProtected);
    if (protectedRule) {
      if (req.event === 'DELETE') return req.reject(ruleBaselineProtected(protectedRule.name));
      if (req.event === 'UPDATE' && req.data.enabled === false) {
        return req.reject(ruleBaselineProtected(protectedRule.name));
      }
    }

    // G4 call site — só depois do guard de baseline: uma regra protegida deve
    // ouvir "é baseline", não "tem 3 vínculos". Ordem provada por TC-GRD-9.
    if (req.event === 'DELETE') {
      return protegeDelete(req, 'mav.context.Rules', 'Rules');
    }
  });

  // ══ Actions ══════════════════════════════════════════════════════════════

  /** Cria/atualiza a regra. NÃO publica — o comportamento só muda em publishRule. */
  this.on('UpsertSimpleRule', async (req) => {
    const { ID, ...fields } = req.data;
    const payload = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined && v !== null));

    if (payload.operator && !OPERATOR_VALUES.includes(payload.operator)) {
      return req.reject(fieldInvalidValue('operator', payload.operator, OPERATOR_VALUES));
    }
    if (payload.criticality && !CRITICALITY_VALUES.includes(payload.criticality)) {
      return req.reject(fieldInvalidValue('criticality', payload.criticality, CRITICALITY_VALUES));
    }
    // Afinidade de conector — mesmo tratamento do `before` da entidade (aparar,
    // conferir contra o catálogo). O `payload` já descartou `null`, então esta
    // action NUNCA limpa o campo: quem limpa é `PATCH Rules {connectorType: null}`,
    // e é isso que a doc da action promete. String vazia é ausência de escolha,
    // não escolha de vazio — sai do payload em vez de virar NULL por um caminho
    // que não é o documentado.
    if (payload.connectorType !== undefined) {
      const aparado = String(payload.connectorType).trim();
      if (!aparado) {
        delete payload.connectorType;
      } else {
        const conhecidos = systemTypes.knownConnectorTypes();
        if (!conhecidos.includes(aparado)) {
          return req.reject(fieldInvalidValue('connectorType', aparado, conhecidos));
        }
        payload.connectorType = aparado;
      }
    }

    // Chave de supressão (E2): esta action grava direto em `cds.db` e não passa
    // pelo `before` da entidade (A7), então a validação precisa estar AQUI
    // também — a mesma sede, o mesmo erro. O `payload` já descartou `null`, e
    // `'[]'` sobrevive: é a forma de limpar a chave pela action.
    if (payload.suppressionKeyFields !== undefined) {
      payload.suppressionKeyFields = validarChaveDeSupressao(req, payload.suppressionKeyFields);
    }

    let ruleId = ID;
    if (ruleId) {
      const current = await SELECT.one.from(Rules).where({ ID: ruleId });
      if (!current) return req.reject(entityNotFoundById('Rule', ruleId));
      // Conteúdo antes de baseline — a MESMA ordem do `before UPDATE Rules`, senão o
      // mesmo pedido devolveria códigos diferentes por caminho.
      if (recusaConteudoManaged(req, current, payload)) return;
      if (current.baselineProtected) return req.reject(ruleBaselineProtected(current.name));
      // Um modo por linha, no ESTADO EFETIVO (A7) — a action grava em `cds.db`
      // e não passa pelo `before` da entidade. Vem DEPOIS de conteúdo e
      // baseline, na mesma ordem do PATCH: trocar a ordem faria o mesmo pedido
      // devolver códigos diferentes conforme o caminho, que é o defeito irmão.
      if (modoMisto({ ...current, ...payload })) return req.reject(ruleDefinitionInvalid(MSG_MODO_MISTO));
      if (Object.keys(payload).length) await UPDATE(Rules).set(payload).where({ ID: ruleId });
    } else {
      // Modo árvore (ADR-0033): `definition` dispensa as discretas — o guard de
      // modo e a compilação do fecho garantem o resto.
      if (modoMisto(payload)) return req.reject(ruleDefinitionInvalid(MSG_MODO_MISTO));
      const exige = payload.definition ? ['name'] : ['name', 'field', 'operator'];
      for (const key of exige) {
        if (!payload[key]) return req.reject(fieldRequired(key));
      }
      const created = await INSERT.into(Rules).entries({ ...payload, origin: 'USER' });
      ruleId = created?.results?.[0]?.values?.[0] ?? created?.ID
        ?? (await SELECT.one.from(Rules).columns('ID').where({ name: payload.name }).orderBy('createdAt desc'))?.ID;
    }

    // Falha ALTO se a regra resultante não é avaliável: melhor recusar aqui do
    // que aceitar uma regra que só quebraria no publish (ou pior, na varredura).
    const saved = await SELECT.one.from(Rules).where({ ID: ruleId });
    validarDefinicao(req, buildDefinition(saved, []));
    return saved;
  });

  /** Publica o estado atual da regra como versão nova e imutável. */
  this.on('publishRule', async (req) => {
    const { rule: ruleId, note } = req.data;
    if (!ruleId) return req.reject(fieldRequired('rule'));

    const rule = await SELECT.one.from(Rules).where({ ID: ruleId });
    if (!rule) return req.reject(entityNotFoundById('Rule', ruleId));

    const definition = buildDefinition(rule);
    validarDefinicao(req, definition);   // versão publicada é sempre avaliável

    return publishSnapshot(req, ruleId, definition, rule.origin, note);
  });

  /** `revertRule` republica o snapshot de uma versão anterior (nunca UPDATE). */
  this.on('revertRule', async (req) => {
    const { rule: ruleId, toVersionNo } = req.data;
    if (!ruleId) return req.reject(fieldRequired('rule'));
    if (toVersionNo === undefined || toVersionNo === null) return req.reject(fieldRequired('toVersionNo'));

    const rule = await SELECT.one.from(Rules).where({ ID: ruleId });
    if (!rule) return req.reject(entityNotFoundById('Rule', ruleId));
    if (rule.baselineProtected) return req.reject(ruleBaselineProtected(rule.name));

    // TERCEIRA superfície de escrita de conteúdo gerenciado (ADR-0022), fechada
    // aqui pela decisão do operador de 2026-08-23: reverter regra de pack a uma
    // versão anterior do PRÓPRIO pack **conta como customização** — numa matriz
    // gerenciada o que é do cliente é ativar/desativar, não o conteúdo. Quem
    // precisa da versão antiga usa a via sancionada: `copyRule` e reverte na
    // CÓPIA (as versões continuam registradas, nada se perde).
    //
    // A guarda vive aqui, e não no `before(UPDATE, Rules)` onde
    // `recusaConteudoManaged` mora, porque o `UPDATE` abaixo é PROGRAMÁTICO:
    // roda direto no banco e não passa por handler nenhum. Medido: sem esta
    // linha, o revert reescrevia `value` de uma regra PACK sem obstáculo.
    if (rule.origin === 'PACK') {
      return req.reject(rulePackContentImmutable(rule.name, CONTENT_FIELDS));
    }

    const target = await SELECT.one.from(RuleVersions).where({ rule_ID: ruleId, versionNo: toVersionNo });
    if (!target) return req.reject(ruleVersionNotFound(ruleId, toVersionNo));

    const definition = JSON.parse(target.definition);

    // O snapshot antigo vale HOJE? Esta porta era a única que republicava sem
    // perguntar: uma chave que saiu do vocabulário desde aquela publicação
    // voltava a valer como versão vigente — e uma regra que endereça chave
    // inexistente não casa nada, em nenhum evento. Publicada e MUDA é o pior
    // estado de uma vigilância, e é silencioso. Quem precisa do conteúdo antigo
    // usa `copyRule` e corrige a chave na cópia.
    validarDefinicao(req, definition);

    const result = await publishSnapshot(req, ruleId, definition, target.origin, `revert-to-${toVersionNo}`);
    if (result && result.versionNo) {
      // A regra volta a refletir a versão que passou a valer — INCLUSIVE o modo.
      //
      // O snapshot revertido está em UM dos dois modos (ADR-0033 r.2) e a linha
      // tem de ficar no MESMO: o modo oposto é zerado no mesmo UPDATE. Medido
      // antes do fix: `definition` ficava de fora do SET, então reverter uma
      // regra de ÁRVORE publicava a v1 e deixava a linha na v2 — e o
      // `publishMatrix` seguinte, que monta o snapshot lendo `Rules.definition`,
      // desfazia a reversão sozinho. Medido também: `set({campo: undefined})`
      // grava NULL, então o caminho inverso deixaria os dois modos na linha.
      const arvore = definition.when !== undefined
        ? { when: definition.when, ...(definition.aggregate !== undefined ? { aggregate: definition.aggregate } : {}) }
        : null;
      await UPDATE(Rules).set({
        field: arvore ? null : (definition.field ?? null),
        operator: arvore ? null : (definition.operator ?? null),
        value: arvore ? null : packs.normalizeValue(definition.value),
        definition: arvore ? packs.normalizeValue(arvore) : null,
        criticality: definition.criticality,
        cooldownMinutes: definition.cooldownMinutes,
        notify: definition.notify,
        // A afinidade de conector faz parte do CONTEÚDO revertido, e por isso
        // entra no MESMO espelhamento — pelo mesmo motivo que `definition`
        // entrou: a versão publicada diria um tipo e a LINHA outro, e o
        // `publishMatrix` seguinte, que monta o snapshot da matriz LENDO A
        // LINHA, desfaria a reversão sozinho, sem erro nenhum.
        // `?? null` é deliberado: reverter para uma versão anterior ao campo
        // (ou de uma regra que nunca teve tipo) LIMPA a coluna — é o conteúdo
        // daquela versão, e herdar o tipo atual seria inventar conteúdo que a
        // versão revertida não tem.
        connectorType: definition.connectorType ?? null,
      }).where({ ID: ruleId });
    }
    return result;
  });

  /**
   * INSERT da versão N+1 + atualização do ponteiro da regra.
   * Corrida entre dois publish/revert: a PK natural (rule, versionNo) recusa o
   * segundo INSERT — 409 tipado, o cliente re-tenta (PLAN §3.2). Nunca há
   * versão fantasma nem buraco na sequência.
   */
  async function publishSnapshot(req, ruleId, definition, origin, note) {
    const last = await SELECT.one.from(RuleVersions)
      .columns('versionNo').where({ rule_ID: ruleId }).orderBy('versionNo desc');
    const versionNo = (last?.versionNo ?? 0) + 1;
    const publishedAt = new Date().toISOString();

    try {
      await INSERT.into(RuleVersions).entries({
        rule_ID: ruleId,
        versionNo,
        definition: JSON.stringify(definition),
        publishedAt,
        publishedBy: req.user?.id || 'anonymous',
        origin: origin || 'USER',
        note: note || null,
      });
    } catch (e) {
      if (isUniqueViolation(e)) {
        LOG.warn('publicação concorrente na regra', ruleId, '— versão', versionNo, 'já existia');
        return req.reject(ruleVersionConflict(ruleId));
      }
      throw e;
    }

    await UPDATE(Rules).set({ currentVersionNo: versionNo }).where({ ID: ruleId });
    return { rule: ruleId, versionNo, publishedAt };
  }

  /**
   * Picker do dry-run: só fontes cujo histórico prova que uma execução chegou
   * a começar (`attempts > 0`). `QUEUED` com zero tentativas não é histórico
   * de execução; `COMPLETED` e `FAILED` entram igualmente, pois ambos provam
   * que a fonte já passou pelo motor.
   */
  this.on('listDryRunSources', async () => {
    const historico = await SELECT.from(JobRuns)
      .columns('source_ID')
      .where`attempts > 0 and source_ID is not null`
      .groupBy('source_ID');
    const sourceIds = historico.map((r) => r.source_ID).filter(Boolean);
    if (!sourceIds.length) return [];

    const sources = await SELECT.from(Sources)
      .columns('ID', 'destinationName', 'connectorType', 'system_ID')
      .where({ ID: { in: sourceIds } });
    const systemIds = [...new Set(sources.map((s) => s.system_ID).filter(Boolean))];
    const systems = systemIds.length
      ? await SELECT.from(Systems).columns('ID', 'name').where({ ID: { in: systemIds } })
      : [];
    const systemNameById = new Map(systems.map((s) => [s.ID, s.name]));

    return sources.map((source) => {
      const systemName = source.system_ID ? (systemNameById.get(source.system_ID) || null) : null;
      const sourceName = source.destinationName || source.connectorType || source.ID;
      return {
        source: source.ID,
        sourceName,
        system: source.system_ID || null,
        systemName,
        connectorType: source.connectorType || null,
        label: systemName ? `${systemName} — ${sourceName}` : sourceName,
      };
    }).sort((a, b) => a.label.localeCompare(b.label));
  });

  /**
   * Eventos já ingeridos de uma janela, prontos para simular — a consulta que os
   * DOIS contextos de simulação (regra e matriz) usam.
   *
   * `.limit()` SEM ordem entrega uma fatia arbitrária — o banco devolve o que
   * quiser. Para regra de AGREGAÇÃO isso subnotifica: o grupo precisa estar
   * inteiro na amostra para cruzar o limiar, e uma fatia aleatória o parte.
   * Medido no DEV: 667 eventos com `maxEvents:500` deram `matched=0`; a base
   * inteira deu `matched=1`. Ordenar por `occurredAt desc` troca a fatia
   * arbitrária pela JANELA MAIS RECENTE, que é reproduzível e é a que o usuário
   * tem em mente ao simular.
   *
   * @returns {Promise<{parsed: Array, truncated: boolean}>}
   */
  async function eventosDaJanela(sourceIds, windowFrom, windowTo, limit) {
    let query = sourceIds && sourceIds.length === 0 ? null : SELECT.from(Events)
      .columns('ID', 'occurredAt', 'actorId', 'normalized')
      .orderBy('occurredAt desc')
      .limit(limit);
    // `.where()` encadeado JÁ emite o `and` que junta as condições: o wrapper
    // `{ and: … }` por cima produzia `WHERE … and and …` e derrubava a action
    // com erro de sintaxe do banco sempre que as DUAS pontas da janela vinham
    // juntas (medido em 2026-08-09 — nenhum caso cobria a combinação).
    // Evento fora da janela de `occurredAt` é descartado na consulta; a
    // simulação segue com os eventos da janela, sem tratar o descarte como erro.
    if (query && sourceIds) query = query.where({ source_ID: { in: sourceIds } });
    if (query && windowFrom) query = query.where({ occurredAt: { '>=': windowFrom } });
    if (query && windowTo) query = query.where({ occurredAt: { '<=': windowTo } });

    const rows = query ? await query : [];
    const parsed = [];
    for (const row of rows) {
      let normalized;
      try { normalized = JSON.parse(row.normalized); } catch { continue; }  // evento corrompido não derruba a simulação
      parsed.push({ row, normalized });
    }
    // A base BATEU no teto? É AQUI que o sinal mais importa: um grupo só cruza o
    // limiar se estiver INTEIRO na amostra, então sobre base cortada
    // `matched: 0` é indistinguível de "a regra não casa nada" — e é essa a
    // leitura errada que o usuário faz.
    return { parsed, truncated: rows.length >= limit };
  }

  /** Simula uma definição contra eventos já ingeridos. NÃO persiste nada. */
  this.on('dryRunRule', async (req) => {
    const {
      rule: ruleId, definition: rawDefinition, source: sourceId,
      windowFrom, windowTo, maxEvents, explain: pedeExplicacao, sampleEvents,
    } = req.data;

    let definition;
    let ruleVersion = null;
    if (rawDefinition) {
      try {
        definition = JSON.parse(rawDefinition);
      } catch {
        return req.reject(ruleDefinitionInvalid(msg('detail_definition_json_malformed')));
      }
    } else if (ruleId) {
      const rule = await SELECT.one.from(Rules).columns('ID', 'currentVersionNo').where({ ID: ruleId });
      if (!rule) return req.reject(entityNotFoundById('Rule', ruleId));
      const version = await SELECT.one.from(RuleVersions)
        .where({ rule_ID: ruleId }).orderBy('versionNo desc');
      if (!version) return req.reject(ruleNotPublished(ruleId));
      definition = JSON.parse(version.definition);
      ruleVersion = version.versionNo ?? null;
    } else {
      return req.reject(fieldRequired('rule'));
    }

    // Compila UMA vez: o predicado é reusado abaixo (antes eram duas
    // compilações da mesma definição, a segunda logo após a seleção de fontes).
    const predicate = validarDefinicao(req, definition);

    const limit = Math.min(Number(maxEvents) > 0 ? Number(maxEvents) : DRY_RUN_MAX_EVENTS, DRY_RUN_MAX_EVENTS);

    // ── De onde vem a amostra: COLADA no pedido ou lida da fonte ───────
    // Com `sampleEvents`, nenhuma linha de `Events` é tocada — é o contexto que
    // permite ao autor experimentar uma regra antes de existir dado ingerido.
    let parsed;
    let truncated = false;
    let context;
    if (sampleEvents !== undefined && sampleEvents !== null && String(sampleEvents).trim() !== '') {
      let itens;
      try { itens = JSON.parse(sampleEvents); } catch { return req.reject(dryRunSampleInvalid(msg('detail_sample_not_array'))); }
      if (!Array.isArray(itens)) return req.reject(dryRunSampleInvalid(msg('detail_sample_not_array')));
      if (itens.length > DRY_RUN_MAX_SAMPLE_EVENTS) {
        return req.reject(dryRunSampleInvalid(msg('detail_sample_too_many', { max: DRY_RUN_MAX_SAMPLE_EVENTS })));
      }
      const base = Date.now();
      parsed = [];
      for (const [i, ev] of itens.entries()) {
        if (!ev || typeof ev !== 'object' || Array.isArray(ev)) {
          return req.reject(dryRunSampleInvalid(msg('detail_sample_item_not_object', { index: i })));
        }
        // Sem `occurredAt`, a ORDEM COLADA é a ordem simulada (agora + índice):
        // a supressão depende da sequência, e sem carimbo a lista do autor é a
        // única sequência que existe.
        const occurredAt = typeof ev.occurredAt === 'string' && !Number.isNaN(Date.parse(ev.occurredAt))
          ? ev.occurredAt
          : new Date(base + i).toISOString();
        parsed.push({ row: { ID: null, sampleIndex: i, occurredAt, actorId: ev.actorId ?? null }, normalized: ev });
      }
      context = {
        kind: 'sample', source: null, windowFrom: null, windowTo: null,
        ruleVersion, sampleSize: itens.length,
      };
    } else {
      // O dry-run espelha a afinidade do motor antes de compilar a condição.
      // Com fonte explícita, usa só ela; sem o parâmetro (clientes antigos),
      // considera fontes do tipo da definição e fontes ainda sem tipo, exatamente
      // como o classificador: só pula quando os dois lados são conhecidos e
      // diferentes. A seleção explícita é mais forte e torna a amostra auditável.
      let sourceIds = null;
      if (sourceId) {
        const selectedSource = await SELECT.one.from(Sources)
          .columns('ID', 'connectorType').where({ ID: sourceId });
        if (!selectedSource) return req.reject(entityNotFoundById('Source', sourceId));
        sourceIds = definition.connectorType && selectedSource.connectorType
          && definition.connectorType !== selectedSource.connectorType
          ? []
          : [selectedSource.ID];
      } else if (definition.connectorType) {
        const compatibles = await SELECT.from(Sources).columns('ID')
          .where`connectorType = ${definition.connectorType} or connectorType is null`;
        sourceIds = compatibles.map((s) => s.ID);
      }

      ({ parsed, truncated } = await eventosDaJanela(sourceIds, windowFrom, windowTo, limit));
      context = {
        kind: 'source', source: sourceId ?? null,
        windowFrom: windowFrom ?? null, windowTo: windowTo ?? null,
        ruleVersion, sampleSize: null,
      };
    }

    /**
     * Diagnóstico por nó, SÓ quando pedido e só para as linhas da amostra:
     * percorrer a base inteira custaria uma árvore por evento sem ninguém ler.
     * Regra simples (modo v1) não tem nós — `explain` recusaria —, então a
     * resposta dela sai com `explanations` vazio, como a de quem não pediu.
     *
     * O `normalized` vem do mapa montado acima, nunca de um segundo
     * `JSON.parse` da mesma linha: além do trabalho repetido, um segundo parse
     * seria um segundo lugar onde o contrato do evento é interpretado. Na
     * amostra colada o evento não tem ID, então a chave do mapa é a posição.
     */
    const explicar = pedeExplicacao === true && definition.when !== undefined;
    const chaveDaLinha = (r) => (r.ID ?? `#${r.sampleIndex}`);
    const normalizadoPorId = explicar ? new Map(parsed.map((p) => [chaveDaLinha(p.row), p.normalized])) : null;
    const explicacoes = (linhas) => (explicar
      ? linhas.map((r) => {
        const ex = explainDefinition(definition, normalizadoPorId.get(chaveDaLinha(r)), { knownKeys: chavesDoVocabulario() });
        return { event: r.ID, sampleIndex: r.sampleIndex ?? null, result: ex.result, nodes: ex.nodes };
      })
      : []);

    const amostra = (linhas) => linhas.map((r) => ({
      event: r.ID, sampleIndex: r.sampleIndex ?? null, occurredAt: r.occurredAt, actorId: r.actorId,
    }));

    // Política simulada: a MESMA projeção que a simulação de matriz devolve,
    // montada aqui a partir da definição (que é o que a chamada tem em mãos —
    // não há vínculo, logo não há override: a origem é `rule` ou `default`).
    const policy = effectivePolicy({
      criticality: definition.criticality,
      notify: definition.notify,
      cooldownMinutes: definition.cooldownMinutes,
      suppressionKeyFields: parseKeyFields(definition.suppressionKeyFields),
    });

    // ── Simulação de regra de AGREGAÇÃO (ADR-0035) ────────────────────
    // Estado EFÊMERO da chamada: a simulação continua uma função pura — nada
    // de `AggregateStates` é lido ou escrito, e rodar o dry-run dez vezes não
    // muda o que a detecção real fará. `matched` conta GRUPOS que cruzariam o
    // limiar (não eventos), e a amostra traz o evento-gatilho de cada um.
    if (predicate.kind === 'aggregate') {
      const estados = new Map();
      const disparos = [];
      for (const item of parsed) {
        if (!predicate.test(item.normalized)) continue;
        if (simularAgregacao(estados, predicate, item.row, item.normalized)) disparos.push(item);
      }
      return {
        evaluated: parsed.length,
        matched: [...estados.values()].filter((e) => e.fired).length,
        // Ordenar tornou o corte reproduzível; este campo o torna VISÍVEL.
        truncated,
        sample: amostra(disparos.slice(0, DRY_RUN_SAMPLE_SIZE).map((d) => d.row)),
        // Em agregação o diagnóstico explica a MATERIALIDADE (o `when` casou
        // neste evento?), não o cruzamento do limiar — que é propriedade do
        // grupo, não do evento.
        explanations: explicacoes(disparos.slice(0, DRY_RUN_SAMPLE_SIZE).map((d) => d.row)),
        // A supressão vê TODOS os disparos, não só os da amostra: o número que
        // interessa ao operador é quantos avisos a regra geraria de verdade.
        ...simularSupressao(disparos, policy),
        policy,
        context,
      };
    }

    const result = evaluate(definition, parsed.map((p) => p.normalized), { maxSample: DRY_RUN_SAMPLE_SIZE });
    const correspondencias = parsed.filter((p) => predicate.test(p.normalized));
    const matchedRows = correspondencias.slice(0, DRY_RUN_SAMPLE_SIZE).map((p) => p.row);

    return {
      evaluated: result.evaluated,
      matched: result.matched,
      truncated,                         // mesmo sinal do ramo de agregação
      sample: amostra(matchedRows),
      explanations: explicacoes(matchedRows),
      ...simularSupressao(correspondencias, policy),
      policy,
      context,
    };
  });

  /**
   * Simula a MATRIZ publicada numa fonte — o segundo contexto de simulação
   * (master E2). Estado efêmero: nada é gravado em lugar nenhum.
   */
  this.on('dryRunMatrix', async (req) => {
    const { matrix: matrixId, source: sourceId, windowFrom, windowTo, maxEvents, explain: pedeExplicacao } = req.data;
    if (!matrixId) return req.reject(fieldRequired('matrix'));
    if (!sourceId) return req.reject(fieldRequired('source'));

    const matrix = await SELECT.one.from(RuleMatrices).columns('ID', 'active', 'publishedVersion').where({ ID: matrixId });
    if (!matrix) return req.reject(entityNotFoundById('RuleMatrix', matrixId));
    // Matriz dormente não tem snapshot, e simular o rascunho seria mostrar o que
    // o motor NUNCA avaliaria — o oposto do que a simulação existe para dizer.
    if (matrix.publishedVersion === null || matrix.publishedVersion === undefined) {
      return req.reject(matrixNotPublished(matrixId));
    }
    const source = await SELECT.one.from(Sources).columns('ID', 'connectorType').where({ ID: sourceId });
    if (!source) return req.reject(entityNotFoundById('Source', sourceId));

    // A MESMA elegibilidade do motor, para ESTA matriz (ativa ou não) nesta
    // fonte: escopo por fonte, afinidade de conector, `enabled` do vínculo e da
    // regra, snapshot da versão publicada. Um SELECT próprio aqui seria a
    // segunda implementação de "o que o motor avaliaria" — e a que desgarra.
    const stats = {};
    const [carregada] = await loadEligibleMatrices(
      cds.tx(req), cds, sourceId, LOG, source.connectorType, stats, { matrixId },
    );

    const cabecalho = {
      matrix: matrixId,
      version: matrix.publishedVersion,
      active: matrix.active === true,
      firstMatchWins: carregada?.firstMatchWins ?? null,
      source: sourceId,
      inScope: Boolean(carregada),
      evaluated: 0,
      truncated: false,
      skippedEntries: stats.skippedByType ?? 0,
      rules: [],
    };
    // Fora do escopo (ou sem nenhuma entrada sobrevivente ao filtro): a resposta
    // honesta é a lista vazia com `inScope: false` — o motor também não
    // avaliaria nada aqui, e inventar regras seria mentir sobre a detecção.
    if (!carregada) return cabecalho;

    const limit = Math.min(Number(maxEvents) > 0 ? Number(maxEvents) : DRY_RUN_MAX_EVENTS, DRY_RUN_MAX_EVENTS);
    const { parsed, truncated } = await eventosDaJanela([sourceId], windowFrom, windowTo, limit);

    const porRegra = new Map(carregada.entries.map((e) => [e.rule_ID, {
      rule: e.rule_ID,
      ruleKey: e.ruleKey ?? null,
      name: e.name ?? null,
      versionNo: e.versionNo,
      sortOrder: e.sortOrder ?? 0,
      matched: 0,
      policy: effectivePolicy(e),
      sample: [],
      explanations: [],
      hits: [],
      entry: e,
    }]));

    const explicar = pedeExplicacao === true;
    const estados = new Map();
    // Ordem CRONOLÓGICA: a supressão depende da sequência, e o motor recebe os
    // eventos na ordem em que ocorreram.
    const ordenados = [...parsed].sort((a, b) => Date.parse(a.row.occurredAt) - Date.parse(b.row.occurredAt));
    for (const item of ordenados) {
      // A MESMA travessia do classificador, inclusive `firstMatchWins`: entrada
      // material de agregação consome a vez mesmo sem cruzar o limiar (A67).
      for (const entry of matchesOf(carregada.entries, carregada.firstMatchWins, item.normalized)) {
        if (entry.predicate.kind === 'aggregate'
          && !simularAgregacao(estados, entry.predicate, item.row, item.normalized)) continue;
        const r = porRegra.get(entry.rule_ID);
        if (!r) continue;
        r.matched++;
        r.hits.push(item);
        if (r.sample.length < DRY_RUN_SAMPLE_SIZE) {
          r.sample.push({
            event: item.row.ID, sampleIndex: null,
            occurredAt: item.row.occurredAt, actorId: item.row.actorId,
          });
          if (explicar && entry.predicate.field === null) {
            const ex = explainDefinition(JSON.parse(entry.definition), item.normalized, { knownKeys: chavesDoVocabulario() });
            r.explanations.push({ event: item.row.ID, sampleIndex: null, result: ex.result, nodes: ex.nodes });
          }
        }
      }
    }

    return {
      ...cabecalho,
      evaluated: parsed.length,
      truncated,
      rules: [...porRegra.values()].map(({ hits, entry, ...r }) => ({
        ...r,
        ...simularSupressao(hits, r.policy, carregada.matrixId, r.rule),
      })),
    };
  });

  // ── Arquivamento contínuo (F6b — master §4.6) ─────────────────────

  /**
   * Sonda do modo avançado: 3 camadas (destination → cliente → objeto-sonda no
   * bucket DO CLIENTE), veredito sem exceção para condição diagnóstica.
   * A implementação vive em `srv/connectors/archive.js` — perto do storage,
   * longe do SDK (que continua exclusivo do tenant-storage, TC-CTX-16).
   */
  this.on('checkArchiveDestination', async (req) => {
    const { destinationName } = req.data;
    if (!destinationName) return req.reject(fieldRequired('destinationName'));
    return archiveConn.probeDestination(String(destinationName).trim(), { subdomain: subdomainOf(req) });
  });

  /**
   * Muda o destino do arquivo — TENANT_DESTINATION só entra com a sonda verde
   * NA MESMA chamada: gravar um destino nunca provado apontaria o invariante
   * archive-before-purge para um bucket que talvez não exista.
   */
  this.on('setArchiveMode', async (req) => {
    const { mode, destinationName } = req.data;
    const modos = ['PROVIDER', 'TENANT_DESTINATION'];
    if (!modos.includes(mode)) return req.reject(fieldInvalidValue('mode', String(mode), modos));
    let destino = null;
    if (mode === 'TENANT_DESTINATION') {
      if (!destinationName) return req.reject(fieldRequired('destinationName'));
      destino = String(destinationName).trim();
      const sonda = await archiveConn.probeDestination(destino, { subdomain: subdomainOf(req) });
      if (!sonda.ok) {
        return req.reject({ code: sonda.code, status: 422, message: sonda.message });
      }
    }
    const nowIso = new Date().toISOString();
    const quem = req.user?.id || 'desconhecido';
    const existente = await SELECT.one.from(ArchiveSettings).where({ id: 'DEFAULT' });
    if (existente) {
      await UPDATE('mav.context.ArchiveSettings')
        .set({ mode, destinationName: destino, changedBy: quem, changedAt: nowIso })
        .where({ id: 'DEFAULT' });
    } else {
      await INSERT.into('mav.context.ArchiveSettings')
        .entries({ id: 'DEFAULT', mode, destinationName: destino, changedBy: quem, changedAt: nowIso });
    }
    return SELECT.one.from(ArchiveSettings).where({ id: 'DEFAULT' });
  });

  /**
   * Replay/backfill: 1 job ARCHIVE (`mode: 'replay'`) por objeto STORED que
   * cubra a janela pedida — o dedupe da UNIQUE de `Events` faz a reentrada
   * ser no-op contado, nunca duplicata.
   */
  this.on('replayArchive', async (req) => {
    const { source, windowFrom, windowTo } = req.data;
    if (!source) return req.reject(fieldRequired('source'));
    if (!windowFrom || !windowTo) return req.reject(fieldRequired('windowFrom/windowTo'));
    const fonte = await SELECT.one.from(Sources).columns('ID').where({ ID: source });
    if (!fonte) return req.reject(entityNotFoundById('Source', source));

    const objetos = await SELECT.from(ObjectRegistry)
      .columns('ID', 'objectKey', 'windowFrom', 'windowTo')
      .where`source_ID = ${source} and artifactType = ${'ARCHIVE_NDJSON'} and status = ${'STORED'}
             and windowFrom < ${windowTo} and windowTo > ${windowFrom}`;
    if (!objetos.length) {
      return req.reject(entityNotFoundById('ArchiveObject', `${source} [${windowFrom} … ${windowTo})`));
    }

    const jobs = [];
    for (const obj of objetos) {
      const { ID } = await queue.enqueue(cds.tx(req), {
        kind: 'ARCHIVE', source, scheduledAt: Date.now(),
        payload: { mode: 'replay', objectKey: obj.objectKey },
      });
      jobs.push(ID);
    }
    LOG.info(`[archive] replay pedido: fonte ${source}, ${objetos.length} objeto(s) → ${jobs.length} job(s)`);
    return { source, windowFrom, windowTo, objects: objetos.length, jobs };
  });

  /**
   * F8b — extrato de crédito. Handler FINO por desenho: a conta inteira vive
   * em `srv/lib/credit.js` (função pura + leitor do provider); aqui só se
   * fornece o leitor de counters do TENANT desta requisição. Nenhum erro
   * novo: FREE não é erro (`mode:'QUOTA'`) e plataforma fora responde
   * `balance: null` — a recusa por infra é exatamente o que o fail-open proíbe.
   */
  this.on('getCreditStatement', async (req) => {
    const credit = require('./lib/credit');
    return credit.statement({
      readCounters: async () => cds.tx(req).run(
        SELECT.from('mav.context.ConsumptionCounters').columns('period', 'metric', 'dimension', 'value')
      ),
    }, { tenant: req.tenant, logger: LOG });
  });

  // ── ADMIN_CONSUMO: parâmetros do tenant (registry fechado — lição L9) ─────
  // Leitor/escritor da plataforma: singleton preguiçoso (molde de credit.js) —
  // um cliente hdb por processo, nunca um por requisição.
  let _settingsReader = null;
  const settingsReader = () => {
    if (!_settingsReader) {
      const { createPlatformReader } = require('./lib/platform-reader');
      _settingsReader = createPlatformReader({ logger: LOG });
    }
    return _settingsReader;
  };

  /** Visão `TenantParameter` de UMA chave: registry + tier + override. */
  /**
   * O que `limitsFor` aplica quando o tier NÃO é reconhecido (A76): ausência de
   * limite comercial. Espelha `srv/lib/tenant-plan.js` — se um limite novo
   * nascer lá, ele entra aqui, e o teste que compara listagem × guarda acusa a
   * divergência antes do cliente.
   */
  const LIMITES_SEM_TIER = { MAX_SOURCES: null, MIN_SCAN_MINUTES: 0 };

  const tenantParameterOf = (name, plan, overrides) => {
    const { REGISTRY, TIER_DEFAULTS, clampSetting, isClientWritable } = require('./lib/tenant-settings-registry');
    const spec = REGISTRY[name];
    const raw = overrides.find((r) => r.paramName === name)?.paramValue ?? null;
    // Plano fora do catálogo NÃO é FREE (A76). `limitsFor` devolve
    // `{ conhecido: false, maxSources: null, minScanMinutes: 0 }` — ausência de
    // limite comercial — e a listagem que normalizava para FREE dizia o oposto
    // do que a guarda de escrita aplica: a tela mostrava "máximo 1 fonte" e o
    // CREATE aceitava a segunda. Sem tier reconhecido, a listagem cai no
    // DEFAULT do registry e diz isso no `source`, em vez de inventar um tier.
    const tierConhecido = Object.prototype.hasOwnProperty.call(TIER_DEFAULTS, plan);
    const tier = tierConhecido ? plan : 'FREE';
    const source = raw !== null ? 'OVERRIDE'
      : (tierConhecido && Object.prototype.hasOwnProperty.call(TIER_DEFAULTS[tier], name)) ? 'TIER' : 'DEFAULT';
    return {
      name, value: raw,
      // Sem tier reconhecido e sem override, o efetivo é o que `limitsFor`
      // aplica — e para as chaves de limite comercial isso é "sem limite"
      // (`maxSources: null`, `minScanMinutes: 0`), nunca o FREE, que é o mais
      // restritivo de todos. É a mesma fonte que a guarda de escrita lê.
      effective: (raw === null && !tierConhecido)
        ? (LIMITES_SEM_TIER[name] !== undefined ? LIMITES_SEM_TIER[name] : clampSetting(name, raw, tier, LOG))
        : clampSetting(name, raw, tier, LOG),
      source, min: spec.min, max: spec.max,
      clientWritable: isClientWritable(name),
    };
  };

  this.on('listTenantParameters', async (req) => {
    const { REGISTRY } = require('./lib/tenant-settings-registry');
    const { plan } = await limitsFor(req.tenant, { logger: LOG });
    // Fail-open DE VERDADE (achado da revisão adversarial): o reader só é
    // fail-open para binding AUSENTE — conexão viva que falha (HANA pausada)
    // lançaria e viraria 500 na leitura. Leitura nunca é barrada por infra:
    // erro ⇒ defaults do tier com WARN, como a promessa do registro diz.
    let overrides = [];
    try {
      overrides = await settingsReader().listTenantSettings(req.tenant);
    } catch (e) {
      LOG.warn(`[settings] overrides indisponíveis (${e.message}) — listando defaults do tier`);
    }
    // `plan` vai CRU: normalizar para FREE aqui era a origem do A76.
    return Object.keys(REGISTRY).map((name) => tenantParameterOf(name, plan, overrides));
  });

  this.on('setTenantParameter', async (req) => {
    const registry = require('./lib/tenant-settings-registry');
    const { unknownSetting, settingNotClientWritable, settingOutOfRange, platformUnavailable } = require('./lib/errors');
    const name = req.data.name;
    const value = req.data.value;

    // Ordem FIXA de guarda (PROMPT §3.2) — cada recusa nomeia a guarda exata.
    if (!registry.isKnownParam(name)) return req.reject(unknownSetting(String(name)));
    if (!registry.isClientWritable(name)) return req.reject(settingNotClientWritable(name));
    let normalizado;
    try {
      normalizado = registry.validateSetting(name, value);
    } catch {
      const spec = registry.REGISTRY[name];
      return req.reject(settingOutOfRange(name, String(value), spec.min, spec.max));
    }

    // O tenant vem SEMPRE do contexto (ADR-0007/P4) — payload não tem tenant,
    // e se um dia tiver, este handler o ignora por construção (TC-ADM-6/M4).
    try {
      await settingsReader().writeTenantSetting(req.tenant, name, normalizado);
    } catch (e) {
      if (e.code === 'platform_unavailable') return req.reject(platformUnavailable());
      throw e;
    }

    // Trilha (P15): evento de MODIFICAÇÃO DE CONFIGURAÇÃO no canal de
    // auditoria — evento nativo do plugin (`ConfigurationModified`, medido em
    // node_modules/@cap-js/audit-logging/srv/log2restv2.js:34). Outboxed: a
    // emissão só sobrevive com a transação; falha de conexão loga e não
    // derruba a escrita já aceita.
    try {
      const audit = await cds.connect.to('audit-log');
      await audit.log('ConfigurationModified', {
        dataObject: { type: 'mav.context.TenantSettings', id: [{ keyName: 'paramName', value: name }] },
        attributes: [{ name, new: normalizado }],
      });
    } catch (e) {
      LOG.warn('[settings] auditoria da escrita de knob não emitida:', e.message);
    }

    // Resposta = a linha RE-LIDA (nunca o eco do payload): prova que gravou.
    // Pós-commit é best-effort (achado da revisão adversarial): o UPSERT já
    // aconteceu no client hdb, FORA da transação CAP — um erro AQUI viraria
    // 500 com o override JÁ ATIVO e derrubaria junto a auditoria outboxed.
    // Falha de re-leitura ⇒ resposta com o valor validado + WARN.
    try {
      const { plan } = await limitsFor(req.tenant, { logger: LOG });
      const overrides = await settingsReader().listTenantSettings(req.tenant);
      return tenantParameterOf(name, plan, overrides);
    } catch (e) {
      LOG.warn(`[settings] re-leitura pós-escrita falhou (${e.message}) — respondendo com o valor gravado`);
      return tenantParameterOf(name, 'FREE', [{ paramName: name, paramValue: normalizado }]);
    }
  });

  /** Instala um content pack do catálogo. Idempotente por `packId`. */
  /**
   * F4b — gera/ROTACIONA o segredo do webhook de uma fonte push.
   *
   * O claro sai daqui e não volta a existir do lado do servidor: guarda-se
   * `salt$hash` (`srv/connectors/push.js`), a projeção exclui a coluna e
   * nenhum READ a devolve. Rotacionar invalida o anterior na hora — por isso é
   * ato explícito, nunca efeito colateral de um PATCH.
   */
  this.on('regeneratePushCredential', async (req) => {
    const { source } = req.data;
    if (!source) return req.reject(fieldRequired('source'));

    const fonte = await SELECT.one.from(Sources).columns('ID', 'connectorType').where({ ID: source });
    if (!fonte) return req.reject(entityNotFoundById('Source', source));
    // Credencial só existe no regime push: numa fonte pull ela não teria
    // consumidor nenhum e daria a impressão de que há uma porta aberta.
    if (!fonte.connectorType || !PUSH_TYPES[String(fonte.connectorType)]) {
      return req.reject(connectorNotAvailable(String(fonte.connectorType || '—')));
    }

    const { secret, stored } = generatePushCredential();
    // Escrita na ENTIDADE DE BANCO, não na projeção: `Sources` do serviço
    // exclui `pushCredentialHash` (o segredo não é superfície de API), e um
    // `UPDATE` pela projeção descartaria o campo **em silêncio** — a rotação
    // pareceria ter funcionado e o segredo antigo continuaria valendo.
    // Medido pelo TC-S4P-8 antes de virar defeito de produção.
    await UPDATE('mav.context.Sources').set({ pushCredentialHash: stored }).where({ ID: source });
    return {
      source,
      secret,
      rotatedAt: new Date().toISOString(),
      endpoint: WEBHOOK_PATH.replace(':subdomain', subdomainOf(req) || '<subdomain>').replace(':sourceId', source),
    };
  });

  this.on('installContentPack', async (req) => {
    const { packId } = req.data;
    if (!packId) return req.reject(fieldRequired('packId'));

    const pack = packs.byId(packId);
    if (!pack) return req.reject(contentPackNotFound(packId));

    try {
      packs.assertValid(pack, { knownKeys: chavesDoVocabulario() });
    } catch (e) {
      return req.reject(contentPackInvalid(packId, e.detail || e.message));
    }

    // Pack descontinuado não instala — instalado ou não: `skipped:true` entregaria
    // ao assistente uma matriz que o sync já esvaziou.
    if (pack.deprecated) return req.reject(contentPackDeprecated(packId, pack.deprecated.replacedBy));

    const already = await SELECT.one.from(ContentPacks).where({ packId });
    // Reinstalação devolve a matriz que já existe: o chamador precisa do mesmo
    // ponteiro nas duas passadas para saber o que ativar (a instalação é
    // idempotente, a resposta também).
    if (already) return { packId, rulesCreated: 0, skipped: true, matrixId: already.matrix_ID ?? null };

    const installedAt = new Date().toISOString();
    const installedBy = req.user?.id || 'anonymous';
    let rulesCreated = 0;

    // A variável do laço se chamava `definition` e colidia com a COLUNA
    // `definition` (a árvore da ADR-0033) — `definition.definition` seria o
    // nome de uma armadilha. Aqui ela é a regra do catálogo, e é isso que diz.
    for (const rule of pack.rules) {
      // Conteúdo da regra, normalizado igual nos dois caminhos (install e sync):
      // `normalizeValue` cobre array de IN_LIST e objeto de árvore, que no banco
      // são sempre string.
      const conteudo = {
        field: rule.field,
        operator: rule.operator,
        // `value` fica CRU aqui (array de IN_LIST continua array). O snapshot v1
        // é byte a byte congelado desde a F2 e é montado deste objeto: serializar
        // antes mudaria a string publicada e, com ela, o `snapshotHash` de toda
        // matriz republicada. Quem serializa para o BANCO é a linha, abaixo.
        value: rule.value,
        // A ÁRVORE ACOMPANHA. Sem esta linha, regra de árvore (e toda regra de
        // agregação) instalava com a coluna NULL: catálogo e tenant discordavam,
        // o snapshot saía em modo v1 vazio e o alarme nunca tocava — o pior modo
        // de falha da ADR-0022. O `toCreate` do pack-sync sempre gravou; era o
        // install que divergia.
        definition: rule.definition,
        criticality: rule.criticality || 'MEDIUM',
        // Afinidade EFETIVA (regra > cabeçalho do pack), pelo mesmo ponto único
        // que o sync usa. Está dentro de `conteudo` de propósito: é daqui que
        // sai TANTO a linha de `Rules` quanto o snapshot v1 da `RuleVersions` —
        // gravar num e esquecer no outro faria a regra e a própria versão dela
        // nascerem discordando.
        connectorType: packs.effectiveConnectorType(rule, pack),
        // A CHAVE DE SUPRESSÃO ACOMPANHA, pelo mesmo motivo que a árvore acima:
        // este bloco alimenta a linha de `Rules` E o `buildDefinition` da v1, e
        // esquecê-lo aqui faria a regra instalada nascer sem a política que o
        // catálogo declara — um aviso por regra onde o pack pediu um por ator.
        // O `toCreate` do pack-sync grava; o install é o caminho que já divergiu
        // antes (ver `definition`, acima), e é por isso que ele é listado no
        // teste de conteúdo do pack.
        suppressionKeyFields: rule.suppressionKeyFields,
        cooldownMinutes: rule.cooldownMinutes ?? 60,
        notify: rule.notify !== false,
      };

      const created = await INSERT.into(Rules).entries({
        // ADR-0032: o catálogo é bilíngue, o banco grava o canônico (en).
        name: packs.canonicalText(rule.name),
        description: packs.canonicalText(rule.description) ?? null,
        ...conteudo,
        // No BANCO, `value` e `definition` são sempre string — `normalizeValue`
        // é o mesmo conversor que o pack-sync usa nas duas colunas.
        value: typeof rule.value === 'string' ? rule.value : JSON.stringify(rule.value),
        definition: packs.normalizeValue(rule.definition),
        // Array no catálogo, string no banco — a mesma conversão das duas acima.
        suppressionKeyFields: packs.normalizeValue(rule.suppressionKeyFields) ?? null,
        enabled: true,
        origin: 'PACK',
        baselineProtected: pack.baselineProtected === true,
        pack_packId: packId,
        // Identidade estável do catálogo (P5): gravada na instalação, o sync
        // reencontra a regra por ela mesmo depois de um rename.
        ruleKey: rule.ruleKey,
      });
      const ruleId = created?.results?.[0]?.values?.[0] ?? created?.ID
        ?? (await SELECT.one.from(Rules).columns('ID').where({ name: packs.canonicalText(rule.name), origin: 'PACK' }).orderBy('createdAt desc'))?.ID;

      await INSERT.into(RuleVersions).entries({
        rule_ID: ruleId,
        versionNo: 1,
        // MESMO `buildDefinition` do `publish` do pack-sync — o montador é um só,
        // e é ele que garante que install e sync publiquem a MESMA string para o
        // mesmo conteúdo, seja a árvore da ADR-0033 ou a lista de um `IN_LIST`
        // (que sai sempre como array, venha do catálogo ou da linha). O snapshot
        // é função do CONTEÚDO, nunca do caminho que o escreveu: o
        // `snapshotHash` da matriz embute esta string, e um hash que dependesse
        // de "instalou ou sincronizou" tornaria dois tenants com a mesma regra
        // incomparáveis para sempre — a v1 é história imutável.
        definition: JSON.stringify(buildDefinition(conteudo)),
        publishedAt: installedAt,
        publishedBy: installedBy,
        origin: 'PACK',
        note: `pack ${packId} v${pack.version}`,
      });
      await UPDATE(Rules).set({ currentVersionNo: 1 }).where({ ID: ruleId });
      rulesCreated++;
    }

    await INSERT.into(ContentPacks).entries({
      packId,
      name: packs.canonicalText(pack.name),
      area: pack.area,
      version: pack.version,
      baselineProtected: pack.baselineProtected === true,
      installedAt,
      installedBy,
      rulesCreated,
    });

    // O pack VIRA uma matriz gerenciada (ADR-0024): é a matriz que se ativa,
    // não o pack. Mesma função que o pack-sync usa para migrar tenant instalado
    // antes deste modelo — caminho único, sem variante "de instalação".
    // `by` viaja como autoria da publicação da v1: a trilha precisa dizer que
    // quem publicou foi a instalação do pack, não o humano que apertou o botão.
    // `ensureManagedMatrix` é a sede do pack-sync para criar/publicar a matriz
    // gerenciada; este handler consome o mesmo contrato do worker.
    const { matrixId } = await ensureManagedMatrix(cds.tx(req), cds, pack, {
      now: installedAt, by: 'pack-install', logger: LOG,
    });

    LOG.info('content pack instalado', packId, `(${rulesCreated} regras; matriz ${matrixId} publicada e INATIVA)`);
    return { packId, rulesCreated, skipped: false, matrixId };
  });

  /**
   * Copia UMA regra como regra do cliente (ADR-0022).
   *
   * A cópia é a via de customização: `origin: USER`, sem proteção de baseline,
   * livre para editar — e, por consequência, **fora do alcance do `pack-sync`**
   * (não recebe updates). A proveniência (pack + versão de origem) fica na nota
   * da primeira versão publicada, sem custar coluna nova.
   *
   * A cópia nasce INERTE por construção desde o ADR-0024: ela é catálogo, e
   * catálogo não avalia nada — sem vínculo com uma matriz publicada e ativa,
   * copiar uma regra não liga vigilância nenhuma. É o cenário exato que o
   * cliente descreveu, e agora ele é consequência do modelo, não de um flag.
   */
  this.on('copyRule', async (req) => {
    const { rule: ruleId } = req.data;
    if (!ruleId) return req.reject(fieldRequired('rule'));

    const rule = await SELECT.one.from(Rules).where({ ID: ruleId });
    if (!rule) return req.reject(entityNotFoundById('Rule', ruleId));

    // A v1 da cópia é uma VERSÃO PUBLICADA, e versão publicada é sempre
    // avaliável — é o que `publishRule` garante compilando antes de gravar.
    // Aqui não se compilava: uma definição ilegível (o `IN_LIST` cujo `value`
    // não é lista, caso degenerado que `valorDoSnapshot` declara e repassa)
    // virava v1 e só caía no classificador, que a descarta com `warn`. A regra
    // ficava publicada e muda — o pior estado possível para uma vigilância (A74).
    validarDefinicao(req, buildDefinition(rule));

    const pack = rule.pack_packId ? await SELECT.one.from(ContentPacks).where({ packId: rule.pack_packId }) : null;
    const now = new Date().toISOString();
    const by = req.user?.id || 'anonymous';

    // ID gerado AQUI, nunca inferido do retorno do INSERT: o shape desse
    // retorno varia por adaptador, e um `undefined` faria o UPDATE de
    // `currentVersionNo` cair sem WHERE efetivo — atingindo todas as regras.
    const copyId = cds.utils.uuid();
    await INSERT.into(Rules).entries({
      ID: copyId,
      name: `Cópia — ${packs.canonicalText(rule.name)}`.slice(0, 100),
      description: rule.description,
      field: rule.field,
      operator: rule.operator,
      value: rule.value,
      // A ÁRVORE ACOMPANHA A CÓPIA. Sem esta linha, copiar uma regra em modo
      // árvore (ADR-0033) produz uma regra COM AS DUAS COLUNAS DE MODO VAZIAS —
      // isto é, sem condição nenhuma — enquanto o snapshot v1 abaixo, montado
      // da regra ORIGINAL, carrega a árvore: a linha e a própria versão dela
      // nascem discordando. Era invisível enquanto todo pack era v1 discreto;
      // o primeiro pack em modo árvore torna o defeito o caso NORMAL.
      //
      // Isto é a via sancionada: conteúdo de pack é imutável no tenant, e quem
      // precisa customizar (ou restaurar uma versão anterior) copia e mexe na
      // CÓPIA. Uma cópia vazia transformaria a única saída num beco.
      definition: rule.definition,
      criticality: rule.criticality,
      // A afinidade de conector ACOMPANHA a cópia: a condição copiada é a
      // mesma, escrita sobre o vocabulário do mesmo conector. Zerar aqui faria
      // a cópia ser avaliada em fontes que a original nunca avaliou — e ela
      // seria muda em todas elas, porque a condição não mudou.
      connectorType: rule.connectorType ?? null,
      cooldownMinutes: rule.cooldownMinutes,
      // A chave de supressão ACOMPANHA a cópia pelo mesmo motivo que a
      // afinidade: a condição copiada é a mesma, e a política que decide quem
      // é avisado faz parte do que se está copiando. Zerar aqui faria a cópia
      // silenciar públicos que a original avisava.
      suppressionKeyFields: rule.suppressionKeyFields ?? null,
      notify: rule.notify,
      enabled: rule.enabled,
      origin: 'USER',
      baselineProtected: false,       // cópia nunca herda a proteção
      // Regra SOLTA: é regra do cliente, não conteúdo de pack. O `pack_packId`
      // nulo é o que mantém a cópia fora do alcance do pack-sync.
      pack_packId: null,
      ruleKey: rule.ruleKey,          // rastreia a regra de catálogo que a originou
    });

    const origin = rule.pack_packId ? `pack ${rule.pack_packId} v${pack?.version ?? '?'}` : `regra ${rule.ID}`;
    await INSERT.into(RuleVersions).entries({
      rule_ID: copyId,
      versionNo: 1,
      definition: JSON.stringify(buildDefinition(rule)),
      publishedAt: now,
      publishedBy: by,
      origin: 'USER',
      note: `cópia de ${origin} — customização do cliente (ADR-0022)`,
    });
    await UPDATE(Rules).set({ currentVersionNo: 1 }).where({ ID: copyId });
    return await SELECT.one.from(Rules).where({ ID: copyId });
  });

  // ══ Matrizes de regras — ciclo de vida e guards (ADR-0024) ════════════════

  /** Campos do cabeçalho cuja edição invalida a publicação vigente. */
  const MATRIX_DRAFT_FIELDS = ['name', 'description', 'firstMatchWins'];
  /**
   * Composição chegando pelo cabeçalho (deep-update das composições). Entra nas
   * duas listas porque é a MESMA mudança que um CREATE/DELETE de vínculo — só
   * que por outro endereço: guardar apenas a entidade filha deixaria a via
   * aberta (a lição do `targetsOf`, agora na dimensão do payload).
   */
  const MATRIX_DEEP_FIELDS = ['bindings', 'scopes'];
  /**
   * O que a matriz gerenciada NÃO aceita reescrever pelo cabeçalho (P5).
   *
   * `origin` e `baselineProtected` entram porque são a PROCEDÊNCIA — e `origin`
   * é o próprio discriminador deste guard: sem eles, um PATCH de um campo
   * transformava a matriz do pack em matriz do cliente e liberava add/remove de
   * vínculo e o DELETE que as linhas abaixo recusam (medido em 2026-08-08).
   */
  // `connectorType` entra aqui pela mesma razão que `name`: numa matriz
  // gerenciada ele vem do catálogo do pack e o sync o restaura na passada
  // seguinte. Aceitá-lo no PATCH daria ao cliente uma edição que se desfaz
  // sozinha, sem erro e sem explicação. Em matriz USER (inclusive na cópia de
  // uma gerenciada) segue editável — lá a afinidade é decisão de quem opera.
  const MATRIX_MANAGED_FIELDS = ['name', 'firstMatchWins', 'bindings', 'origin', 'baselineProtected', 'connectorType'];
  /**
   * Campos que são PRODUTO das actions, nunca do payload: a máquina de estados
   * (draft → publicada → ativa), a procedência e as duas trilhas. Os valores são
   * os que o CREATE força — a mesma lista serve às duas escritas, porque é a
   * mesma decisão: o cliente não fabrica estado publicado nem assina a auditoria
   * no lugar do sistema (ADR-0024 decisão 3; docs/api/01_Motor_de_Regras.md).
   */
  const MATRIX_SYSTEM_FIELDS = {
    status: 'draft',
    active: false,
    publishedVersion: null,
    draftVersion: null,
    origin: 'USER',
    baselineProtected: false,
    publishedBy: null,
    publishedAt: null,
    activeChangedBy: null,
    activeChangedAt: null,
  };
  /**
   * IDs das matrizes que ESTA requisição atinge.
   *
   * No CREATE a matriz vem no payload; no UPDATE/DELETE ela é lida das linhas
   * ALVO — e essa leitura tem de acontecer no `before`, porque depois do DELETE
   * não há mais linha para dizer que matriz virou rascunho.
   */
  async function matricesTouchedBy(req) {
    if (req.event === 'CREATE') {
      const rows = Array.isArray(req.data) ? req.data : [req.data];
      return [...new Set(rows.map((r) => r?.matrix_ID ?? r?.matrix?.ID).filter(Boolean))];
    }
    const rows = await targetsOf(req, ['matrix_ID']);
    return [...new Set(rows.map((r) => r.matrix_ID).filter(Boolean))];
  }

  /**
   * Campos de LIVENESS das composições — os que o motor lê ao vivo e que
   * `matrices.js` mantém FORA do snapshot de propósito.
   *
   * Mexer neles não muda o conteúdo congelado, então não há o que republicar:
   * flipar para rascunho aqui cobrava do cliente uma publicação que não muda
   * snapshot nenhum, e acendia a tarja de "alterações não publicadas" para
   * quem só desligou um aviso barulhento — contra o que a própria tela promete
   * ("vale na hora, sem precisar publicar").
   */
  const MATRIX_RULE_LIVE_FIELDS = ['enabled'];
  const MATRIX_SOURCE_LIVE_FIELDS = ['active'];

  /**
   * O UPDATE mexeu SÓ em liveness (ou em nada)?
   *
   * As chaves saem da conta porque o CAP as repõe no `req.data` do UPDATE por
   * where-clause: contá-las faria todo update parecer mudança de conteúdo.
   *
   * @param {object} data payload do UPDATE
   * @param {string[]} vivos campos de liveness da entidade
   * @param {string[]} chaves campos de chave, que nunca são conteúdo
   * @returns {boolean} true quando NÃO há campo de conteúdo no payload
   */
  function soLiveness(data, vivos, chaves) {
    return Object.keys(data || {})
      .filter((f) => !chaves.includes(f))
      .every((f) => vivos.includes(f));
  }

  /** A primeira matriz gerenciada entre os IDs (ou null) — alvo do guard P5. */
  async function managedAmong(matrixIds) {
    if (!matrixIds || !matrixIds.length) return null;
    return await SELECT.one.from(RuleMatrices)
      .columns('ID', 'name').where({ ID: { in: matrixIds }, origin: 'MAV' });
  }

  /**
   * DRAFT-FLIP: mexer na composição de uma matriz PUBLICADA abre um rascunho.
   *
   * O motor continua avaliando a versão publicada — é isso que impede que uma
   * edição pela metade vaze para a detecção. `draftVersion` diz qual número a
   * publicação seguinte vai receber (a matriz nunca fica sem dizer onde está).
   */
  async function flipToDraft(matrixIds) {
    for (const id of new Set(matrixIds || [])) {
      const m = await SELECT.one.from(RuleMatrices)
        .columns('ID', 'status', 'publishedVersion').where({ ID: id });
      if (!m || m.status !== 'published') continue;
      await UPDATE(RuleMatrices)
        .set({ status: 'draft', draftVersion: (m.publishedVersion ?? 0) + 1 })
        .where({ ID: id });
    }
  }

  /**
   * Cliente não fabrica matriz gerenciada nem estado publicado: toda matriz
   * nasce `draft`, INATIVA e sem versão (ADR-0024 decisão 4). A trilha de
   * publicação/ativação é produto das actions — aceitar `publishedBy` do
   * payload seria deixar o cliente assinar a auditoria no lugar do sistema.
   */
  this.before('CREATE', RuleMatrices, async (req) => {
    const rows = Array.isArray(req.data) ? req.data : [req.data];
    for (const row of rows) {
      const bad = validateDigestCadence(row);
      if (bad) return req.reject(bad);
      const badChannel = validateNotificationChannel(row);
      if (badChannel) return req.reject(badChannel);
      const badType = normalizeMatrixConnectorType(row);
      if (badType) return req.reject(badType);
      // Depois do trim: a comparação da guarda é por IGUALDADE, e conferir
      // ` AUDITLOG ` recusaria a regra CERTA. A matriz ainda não tem linha, por
      // isso a guarda recebe a afinidade do próprio payload.
      if (await assertDeepBindingsCompatible(req, row, row.name, null)) return;
      Object.assign(row, MATRIX_SYSTEM_FIELDS);
    }
  });

  /**
   * Faixa da cadência de digest da matriz (ADR-0026): [piso 15, teto 1440] —
   * o TETO é o mesmo do scan; o PISO é próprio (`DIGEST_FLOOR_MINUTES`) desde
   * 2026-08-19, quando o piso da fonte caiu para 10. Os erros tipados são os
   * mesmos e carregam o número, então a mensagem continua correta sozinha.
   * `null` é legal e significa "herda o default do produto"; `undefined`
   * significa "não tocou no campo". Devolve o envelope de erro ou null.
   */
  function validateDigestCadence(row) {
    const v = row?.digestEveryMinutes;
    if (v === undefined || v === null) return null;
    const minutes = Number(v);
    if (!Number.isInteger(minutes) || minutes < DIGEST_FLOOR_MINUTES) {
      return cadenceBelowFloor(v, DIGEST_FLOOR_MINUTES);
    }
    if (minutes > SCAN_CEILING_MINUTES) {
      return cadenceAboveCeiling(v, SCAN_CEILING_MINUTES);
    }
    return null;
  }

  /**
   * G6 — `notificationChannel` dentro do enum `ChannelType`.
   *
   * O enum do CDS não valida em runtime (L10): sem esta guarda, um canal
   * inexistente é GRAVADO e só falha lá na frente, na hora de notificar — longe
   * de quem digitou e sem ninguém para culpar. `null`/`undefined` passam: o
   * campo tem default no schema e UPDATE que não o toca não deve ser recusado.
   * Devolve o envelope de erro ou null (mesmo contrato de validateDigestCadence).
   */
  function validateNotificationChannel(row) {
    const v = row?.notificationChannel;
    if (v === undefined || v === null) return null;
    if (CHANNEL_VALUES.includes(v)) return null;
    return fieldInvalidValue('notificationChannel', v, CHANNEL_VALUES);
  }

  /**
   * Afinidade de conector da MATRIZ — o escopo grosso opcional que compõe por E
   * com a afinidade da REGRA. Apara em `row` e devolve o envelope de erro ou
   * null (mesmo contrato das duas guardas acima).
   *
   * A matriz é o lado que faltava: `Rules.connectorType` e `Sources.connectorType`
   * já aparam e conferem contra o catálogo, e sem isto aqui a MESMA coluna aceita
   * ` AUDITLOG ` ou `XPTO` pela porta da matriz. O estrago é mudo, que é o pior
   * feitio: o filtro do classificador compara por IGUALDADE, então a matriz com
   * espaço de borda deixa de casar QUALQUER fonte e cala inteira sem um erro; e
   * um valor fora do catálogo cala do mesmo jeito, para sempre, porque nenhuma
   * fonte jamais terá aquele tipo. Vazio vira NULL — "qualquer fonte" é ausência
   * de escolha, e string vazia gravada não casaria nada.
   */
  function normalizeMatrixConnectorType(row) {
    if (!row || row.connectorType === undefined) return null;
    const aparado = row.connectorType === null ? null : String(row.connectorType).trim();
    row.connectorType = aparado || null;
    if (row.connectorType === null) return null;
    const conhecidos = systemTypes.knownConnectorTypes();
    if (!conhecidos.includes(row.connectorType)) {
      return fieldInvalidValue('connectorType', row.connectorType, conhecidos);
    }
    return null;
  }

  /**
   * Guard de composição da matriz gerenciada (P5) + draft-flip do cabeçalho.
   *
   * A divisão é a do ADR-0024: a MAV é dona de QUAIS regras a matriz contém
   * (composição e identidade); o cliente é dono de se ela vale e de como ela
   * pontua — ativar, ajustar override, editar destinatários e escopo por fonte
   * continuam permitidos, inclusive na baseline.
   */
  this.before('UPDATE', RuleMatrices, async (req) => {
    const badCadence = validateDigestCadence(req.data);
    if (badCadence) return req.reject(badCadence);

    for (const row of Array.isArray(req.data) ? req.data : [req.data]) {
      const badChannel = validateNotificationChannel(row);
      if (badChannel) return req.reject(badChannel);
      const badType = normalizeMatrixConnectorType(row);
      if (badType) return req.reject(badType);
    }

    const targets = await targetsOf(req, ['ID', 'name', 'origin', 'status', 'publishedVersion', 'connectorType']);

    const blocked = MATRIX_MANAGED_FIELDS.filter((f) => req.data[f] !== undefined);
    if (blocked.length) {
      const managed = targets.find((m) => m.origin === 'MAV');
      if (managed) {
        return req.reject(matrixManagedComposition(managed.name, msg('detail_matrix_fields_not_editable', { fields: blocked.join(', ') })));
      }
    }

    // O cabeçalho é CRUD do cliente, a MÁQUINA DE ESTADOS não: `active`,
    // `status`, os ponteiros de versão e as duas trilhas saem das actions, que é
    // onde `activeChangedBy/At` e `publishedBy/At` são escritos. Aceitá-los aqui
    // ligaria vigilância sem trilha, deixaria o cliente assinar a auditoria e —
    // pior — apontaria `publishedVersion` para uma versão REVOGADA sem rollback.
    // Mesma política do CREATE: o servidor FORÇA em vez de aceitar o payload;
    // o warn existe para o operador ver a tentativa (nunca silêncio).
    // Afinidade pelo endereço DEEP. Vem por alvo porque o UPDATE pode chegar por
    // where-clause ou em lote — `req.data.ID` nem sempre existe.
    for (const m of targets) {
      if (await assertDeepBindingsCompatible(req, req.data, m.name, m.connectorType)) return;
    }

    const forged = Object.keys(MATRIX_SYSTEM_FIELDS).filter((f) => req.data[f] !== undefined);
    if (forged.length) {
      for (const field of forged) delete req.data[field];
      LOG.warn('PATCH em RuleMatrices tentou escrever campo de sistema:', forged.join(', '),
        '— ignorado (estado e trilha só se movem pelas actions)');
    }

    if ([...MATRIX_DRAFT_FIELDS, ...MATRIX_DEEP_FIELDS].some((f) => req.data[f] !== undefined)) {
      req._matricesToFlip = targets.filter((m) => m.status === 'published').map((m) => m.ID);
    }
  });

  this.after('UPDATE', RuleMatrices, async (_result, req) => {
    await flipToDraft(req._matricesToFlip);
  });

  /** A matriz gerenciada não é removível: quem a criou (o pack) é quem a tira. */
  this.before('DELETE', RuleMatrices, async (req) => {
    const managed = (await targetsOf(req, ['ID', 'name', 'origin'])).find((m) => m.origin === 'MAV');
    if (managed) {
      return req.reject(matrixManagedComposition(managed.name, msg('detail_matrix_whole_pack_content')));
    }

    // G4 call site — depois do guard managed (mensagem mais específica) e
    // instalando o invariante do ADR-0024: matriz com histórico não se exclui,
    // desativa-se (`setMatrixActive(false)`), e a remediação vai na mensagem.
    return protegeDelete(req, 'mav.context.RuleMatrices', 'RuleMatrices');
  });

  /**
   * Afinidade de conector entre a REGRA e a MATRIZ (guarda de vínculo).
   *
   * A condição de uma regra é escrita sobre o vocabulário de UM conector
   * (ADR-0034). Vincular uma regra tipada a uma matriz restrita a outro tipo
   * produz uma regra publicada, avaliada a cada varredura e permanentemente
   * MUDA — e nenhuma suíte de comportamento pega isso, porque não existe evento
   * que a dispare. Recusar na escrita é o que transforma o silêncio em erro.
   *
   * Só a combinação IMPOSSÍVEL é recusada: matriz sem afinidade aceita qualquer
   * regra (é o caso normal — a matriz é a ÁREA e pode reunir variantes de vários
   * conectores), e regra sem tipo cabe em qualquer matriz.
   *
   * Segue o padrão de `recusaConteudoManaged`: rejeita e devolve `true` para o
   * chamador sair na hora.
   *
   * `req.reject` lança no CAP 10; o `return true` após a recusa é defesa
   * inalcançável, não um sinal recebido pelo chamador.
   * @returns {Promise<boolean>} false se não houve incompatibilidade
   */
  async function assertConnectorCompatible(req, matrixId, ruleIds) {
    if (!matrixId) return false;
    const matrix = await SELECT.one.from(RuleMatrices)
      .columns('ID', 'name', 'connectorType').where({ ID: matrixId });
    if (!matrix) return false;
    return rejectIfMismatch(req, matrix.connectorType, matrix.name, ruleIds);
  }

  /**
   * O núcleo da guarda acima, sem depender de a matriz já existir no banco: o
   * CREATE com `bindings` no corpo vincula regras a uma matriz que ainda não tem
   * linha, e um SELECT dela devolveria nada e liberaria a combinação impossível.
   * Recebe a afinidade EFETIVA — a que a matriz terá depois desta escrita.
   *
   * @returns {Promise<boolean>} true se REJEITOU
   */
  async function rejectIfMismatch(req, matrixConnectorType, matrixName, ruleIds) {
    if (!matrixConnectorType) return false;
    const ids = [...new Set((ruleIds || []).filter(Boolean))];
    if (!ids.length) return false;
    const rules = await SELECT.from(Rules)
      .columns('ID', 'name', 'connectorType').where({ ID: { in: ids } });
    const conflito = rules.find((r) => r.connectorType && r.connectorType !== matrixConnectorType);
    if (!conflito) return false;

    req.reject(ruleConnectorMismatch(
      conflito.name, conflito.connectorType, matrixName, matrixConnectorType,
    ));
    return true;
  }

  /**
   * A MESMA guarda pelo endereço DEEP — `bindings` no corpo da matriz, que é a
   * mesma mudança de composição por outra porta (a que `MATRIX_DEEP_FIELDS` já
   * reconhece). Guardar só a entidade filha deixaria a via aberta: medido, um
   * `PATCH RuleMatrices(M) {bindings:[…]}` gravava o vínculo impossível com 200 e
   * a matriz ficava travada em rascunho, porque só `publishMatrix` recusava —
   * e a doc de API promete recusa NA ESCRITA.
   *
   * @param {object} row payload da matriz (o CREATE traz o cabeçalho junto)
   * @param {string|null} tipoAtual afinidade já gravada, ou null no CREATE
   * @returns {Promise<boolean>} true se REJEITOU
   */
  async function assertDeepBindingsCompatible(req, row, nome, tipoAtual) {
    const bindings = row?.bindings;
    if (!Array.isArray(bindings) || !bindings.length) return false;
    // Afinidade EFETIVA, não a gravada: um PATCH único
    // `{connectorType:'AUDITLOG', bindings:[<regra CF>]}` numa matriz do cliente
    // seria conferido contra a afinidade VELHA (tipicamente null) e escaparia
    // inteiro — os dois campos chegam na mesma escrita.
    const efetivo = row.connectorType !== undefined ? row.connectorType : tipoAtual;
    return rejectIfMismatch(req, efetivo, row.name ?? nome, bindings.map((b) => b?.rule_ID));
  }

  /**
   * Vínculos: add/remove são COMPOSIÇÃO (proibidos na matriz gerenciada);
   * `enabled`, `sortOrder` e overrides são estado operacional do cliente e
   * passam mesmo na baseline.
   */
  this.before(['CREATE', 'UPDATE', 'DELETE'], MatrixRules, async (req) => {
    // Override da chave de supressão (E2), na mesma sede das outras três portas.
    // NÃO entra em `MATRIX_RULE_LIVE_FIELDS`: viaja no snapshot como os demais
    // overrides, então editá-lo abre rascunho na matriz — política de supressão
    // é conteúdo avaliado, não interruptor operacional.
    if (req.event !== 'DELETE') {
      for (const e of entradasDe(req)) {
        if (e.suppressionKeyFieldsOverride !== undefined) {
          e.suppressionKeyFieldsOverride = validarChaveDeSupressao(req, e.suppressionKeyFieldsOverride);
        }
      }
    }

    // add/remove de vínculo é COMPOSIÇÃO e sempre flipa; o UPDATE só flipa se
    // tocar campo que viaja no snapshot (`sortOrder` e os overrides).
    req._matricesToFlip = req.event === 'UPDATE'
      && soLiveness(req.data, MATRIX_RULE_LIVE_FIELDS, ['matrix_ID', 'rule_ID'])
      ? []
      : await matricesTouchedBy(req);
    if (req.event === 'UPDATE') return;

    const managed = await managedAmong(req._matricesToFlip);
    if (managed) {
      return req.reject(matrixManagedComposition(managed.name, req.event === 'CREATE'
        ? msg('detail_matrix_rule_add_pack_only')
        : msg('detail_matrix_rule_remove_pack_only')));
    }

    // Afinidade só no CREATE: remover vínculo nunca cria incompatibilidade, e
    // barrar o DELETE prenderia o cliente numa composição que ele quer desfazer.
    // Agrupado por matriz porque o CREATE pode vir em lote.
    if (req.event === 'CREATE') {
      const porMatriz = new Map();
      for (const e of entradasDe(req)) {
        if (!e.matrix_ID || !e.rule_ID) continue;
        if (!porMatriz.has(e.matrix_ID)) porMatriz.set(e.matrix_ID, []);
        porMatriz.get(e.matrix_ID).push(e.rule_ID);
      }
      for (const [mId, rIds] of porMatriz) {
        if (await assertConnectorCompatible(req, mId, rIds)) return;
      }
    }
  });

  this.after(['CREATE', 'UPDATE', 'DELETE'], MatrixRules, async (_result, req) => {
    await flipToDraft(req._matricesToFlip);
  });

  /**
   * Escopo por fonte é decisão OPERACIONAL (P5): vale também na matriz
   * gerenciada — aqui só resolvemos o alvo do draft-flip.
   */
  this.before(['CREATE', 'UPDATE', 'DELETE'], MatrixSources, async (req) => {
    req._matricesToFlip = req.event === 'UPDATE'
      && soLiveness(req.data, MATRIX_SOURCE_LIVE_FIELDS, ['matrix_ID', 'source_ID'])
      ? []
      : await matricesTouchedBy(req);
  });

  this.after(['CREATE', 'UPDATE', 'DELETE'], MatrixSources, async (_result, req) => {
    await flipToDraft(req._matricesToFlip);
  });

  /**
   * Publicação da matriz — ponto ÚNICO, o mesmo que o pack-sync executa.
   *
   * NUNCA toca `active`: publicar é dizer "este conteúdo passa a ser o oficial",
   * ativar é dizer "este conteúdo passa a vigiar". Fundir as duas ligaria
   * vigilância sem ninguém ter pedido — é a mutação M-M1.
   */
  async function publishVia(req, matrixId, comment) {
    // Afinidade (guarda de vínculo), aqui e não nos dois handlers: `publishVia`
    // é o ponto único de publicação do service — `publishMatrix` e
    // `rollbackMatrix` passam os dois por aqui. O rollback é o caso que exige a
    // checagem NESTE ponto: ele restaura os vínculos de uma versão antiga, que
    // podem ter virado incompatíveis depois que a matriz ganhou afinidade.
    // Congelar num snapshot um vínculo que o motor nunca avaliaria é publicar
    // silêncio com aparência de cobertura.
    const vinculos = await SELECT.from(MatrixRules).columns('rule_ID').where({ matrix_ID: matrixId });
    if (await assertConnectorCompatible(req, matrixId, vinculos.map((b) => b.rule_ID))) return undefined;

    const publishedBy = req.user?.id ?? 'anonymous';
    const publishedAt = new Date().toISOString();
    try {
      const { version, snapshotHash } = await publishMatrixVersion(cds.tx(req), cds, matrixId, {
        publishedBy, comment: comment ?? null, now: publishedAt,
      });
      return { matrix: matrixId, version, snapshotHash, publishedBy, publishedAt };
    } catch (e) {
      // A lib devolve o envelope tipado embrulhado em Error (409 de publicação
      // concorrente). Qualquer outro erro é defeito e sobe como 500 — mascarar
      // de 409 mandaria o cliente re-tentar para sempre.
      if (e && e.code && e.status) return req.reject({ code: e.code, status: e.status, message: e.message });
      throw e;
    }
  }

  this.on('publishMatrix', async (req) => {
    const { matrix: matrixId, comment } = req.data;
    if (!matrixId) return req.reject(fieldRequired('matrix'));

    const matrix = await SELECT.one.from(RuleMatrices).columns('ID').where({ ID: matrixId });
    if (!matrix) return req.reject(entityNotFoundById('RuleMatrix', matrixId));

    return await publishVia(req, matrixId, comment);
  });

  /**
   * Restaura os vínculos da matriz a partir de um snapshot publicado.
   *
   * `enabled` NÃO vem do snapshot de propósito: é liveness, estado operacional
   * do cliente, e o snapshot só congela CONTEÚDO. Restaurar o `enabled` gravado
   * ressuscitaria uma regra que o cliente desligou depois da publicação —
   * vigilância voltando sozinha. O valor atual do vínculo é preservado; vínculo
   * que não existe mais volta habilitado.
   */
  async function restoreBindings(matrixId, versionRow) {
    const entries = parseSnapshot(versionRow, LOG);
    const current = await SELECT.from(MatrixRules).columns('rule_ID', 'enabled').where({ matrix_ID: matrixId });
    const enabledByRule = new Map(current.map((b) => [b.rule_ID, b.enabled !== false]));

    // O snapshot NÃO é a verdade total da composição: regra sem publicação nunca
    // entra nele (srv/lib/matrices.js). Apagar tudo e recriar só o que está no
    // JSON destruiria — em silêncio — o vínculo de uma regra ainda não publicada,
    // com o `sortOrder` e os overrides que o cliente configurou: ele existia no
    // instante do publish e ninguém o descartou. Some só o vínculo que o
    // congelamento poderia ter carregado.
    const inSnapshot = new Set(entries.map((e) => e.rule_ID));
    const ruleIds = current.map((b) => b.rule_ID).filter(Boolean);
    const rules = ruleIds.length
      ? await SELECT.from(Rules).columns('ID', 'currentVersionNo').where({ ID: { in: ruleIds } })
      : [];
    const publishedRules = new Set(rules.filter((r) => r.currentVersionNo).map((r) => r.ID));
    const removable = ruleIds.filter((id) => publishedRules.has(id) || inSnapshot.has(id));

    if (removable.length) {
      await DELETE.from(MatrixRules).where({ matrix_ID: matrixId, rule_ID: { in: removable } });
    }
    for (const e of entries) {
      await INSERT.into(MatrixRules).entries({
        matrix_ID: matrixId,
        rule_ID: e.rule_ID,
        enabled: enabledByRule.has(e.rule_ID) ? enabledByRule.get(e.rule_ID) : true,
        sortOrder: e.sortOrder ?? 0,
        criticalityOverride: e.criticalityOverride ?? null,
        notifyOverride: e.notifyOverride ?? null,
        cooldownMinutesOverride: e.cooldownMinutesOverride ?? null,
        // O snapshot guarda ARRAY; a coluna guarda string. Ausente volta `null`
        // (herda a chave da regra) e `[]` volta `'[]'` (segue desligado).
        suppressionKeyFieldsOverride: Array.isArray(e.suppressionKeyFieldsOverride)
          ? JSON.stringify(e.suppressionKeyFieldsOverride)
          : null,
      });
    }
    return entries.length;
  }

  /**
   * Restaura o CABEÇALHO publicado (`name`, `description`, `firstMatchWins`) —
   * é para isso que `MatrixVersions` guarda esses três campos.
   *
   * Sem ele o descarte não descarta: a matriz volta a `published` declarando a
   * vN mas com o valor vivo do rascunho, e a publicação SEGUINTE congela na
   * v(N+1) exatamente a mudança que o operador acabou de jogar fora.
   *
   * `name` é `@assert.unique`: se outra matriz tomou o nome enquanto o rascunho
   * existia, o sufixo do `freeMatrixName` resolve — a action nunca estoura erro
   * de banco por causa de um nome.
   */
  async function restoreHeader(req, matrixId, versionRow) {
    if (!versionRow) return;
    const set = {
      description: versionRow.description ?? null,
      firstMatchWins: versionRow.firstMatchWins === true,
    };
    if (versionRow.name) {
      set.name = await freeMatrixName(cds.tx(req), cds, versionRow.name, { exceptId: matrixId });
    }
    await UPDATE(RuleMatrices).set(set).where({ ID: matrixId });
  }

  /**
   * Descarta o rascunho: a matriz volta a ser exatamente a versão publicada.
   *
   * Matriz que nunca publicou não tem para onde voltar — o rascunho É o estado
   * dela. Nesse caso a action é no-op TIPADO (devolve a matriz): descartar o
   * nada não é falha do cliente.
   */
  this.on('discardDraft', async (req) => {
    const { matrix: matrixId } = req.data;
    if (!matrixId) return req.reject(fieldRequired('matrix'));

    const matrix = await SELECT.one.from(RuleMatrices).where({ ID: matrixId });
    if (!matrix) return req.reject(entityNotFoundById('RuleMatrix', matrixId));
    if (matrix.publishedVersion === null || matrix.publishedVersion === undefined) return matrix;

    const version = await SELECT.one.from(MatrixVersions)
      .where({ matrix_ID: matrixId, version: matrix.publishedVersion });
    if (!version) return req.reject(matrixVersionNotFound(matrixId, matrix.publishedVersion));

    const restored = await restoreBindings(matrixId, version);
    await restoreHeader(req, matrixId, version);
    await UPDATE(RuleMatrices).set({ status: 'published', draftVersion: null }).where({ ID: matrixId });

    LOG.info('rascunho descartado na matriz', matrixId, `— ${restored} vínculo(s) restaurado(s) da v${matrix.publishedVersion}`);
    return await SELECT.one.from(RuleMatrices).where({ ID: matrixId });
  });

  /**
   * Volta a uma versão antiga publicando-a como versão NOVA (histórico DENSO:
   * 1, 2, 3 com o conteúdo de 1). Sobrescrever a versão vigente apagaria a
   * prova de que houve rollback — a auditoria precisa ver o movimento.
   */
  this.on('rollbackMatrix', async (req) => {
    const { matrix: matrixId, toVersion, comment } = req.data;
    if (!matrixId) return req.reject(fieldRequired('matrix'));
    if (toVersion === undefined || toVersion === null) return req.reject(fieldRequired('toVersion'));

    const matrix = await SELECT.one.from(RuleMatrices).columns('ID').where({ ID: matrixId });
    if (!matrix) return req.reject(entityNotFoundById('RuleMatrix', matrixId));

    const version = await SELECT.one.from(MatrixVersions)
      .where({ matrix_ID: matrixId, version: toVersion });
    if (!version) return req.reject(matrixVersionNotFound(matrixId, toVersion));

    // Cabeçalho ANTES do republish: a v(N+1) tem de congelar o cabeçalho da
    // versão para a qual se voltou, não o do estado que estava vivo.
    await restoreBindings(matrixId, version);
    await restoreHeader(req, matrixId, version);
    return await publishVia(req, matrixId, comment || `rollback para a versão ${toVersion}`);
  });

  /**
   * Liga/desliga a matriz — o ato que separa "o conteúdo existe e está
   * publicado" de "o conteúdo vigia".
   *
   * SEM guarda de baseline, deliberadamente (ADR-0024 decisão 4): quem opera
   * decide o que vigia, inclusive desligar a matriz do pack. O que a baseline
   * protege é CONTEÚDO e composição, nunca o estado operacional. A trilha é o
   * produto desta action: sem `activeChangedBy/At` a auditoria não responde
   * quem calou a vigilância.
   */
  this.on('setMatrixActive', async (req) => {
    const { matrix: matrixId, active } = req.data;
    if (!matrixId) return req.reject(fieldRequired('matrix'));
    if (active === undefined || active === null) return req.reject(fieldRequired('active'));

    const matrix = await SELECT.one.from(RuleMatrices).columns('ID', 'name', 'active').where({ ID: matrixId });
    if (!matrix) return req.reject(entityNotFoundById('RuleMatrix', matrixId));

    const by = req.user?.id ?? 'anonymous';
    // A AUTORIA é da TRANSIÇÃO, não da chamada (A118). O assistente do shell
    // envia `active: true` a cada visita do passo, e regravar sempre fazia o
    // autor da vigilância virar o último que passou pela tela — a pergunta
    // "quem pôs isto no ar?" deixava de ter resposta. Repetir o mesmo valor
    // continua respondendo 200 com a matriz; o que não acontece mais é a
    // reescrita do par autor/instante.
    const transicao = matrix.active !== active;
    await UPDATE(RuleMatrices).set(
      transicao
        ? { active, activeChangedBy: by, activeChangedAt: new Date().toISOString() }
        : { active }
    ).where({ ID: matrixId });

    LOG.info('matriz', matrix.name, active ? 'ATIVADA' : 'DESATIVADA', 'por', by);
    return await SELECT.one.from(RuleMatrices).where({ ID: matrixId });
  });

  /**
   * Duplica a matriz como matriz do CLIENTE, INERTE: draft, inativa e sem
   * versão publicada. Copiar não pode ligar vigilância — é o mesmo princípio da
   * cópia de regra, um nível acima.
   *
   * Vêm juntos os vínculos (com overrides), o escopo por fonte e os
   * DESTINATÁRIOS: uma cópia sem a lista sairia muda no primeiro digest, e o
   * cliente descobriria isso pelo e-mail que não chegou.
   */
  this.on('copyMatrix', async (req) => {
    const { matrix: matrixId } = req.data;
    if (!matrixId) return req.reject(fieldRequired('matrix'));

    const src = await SELECT.one.from(RuleMatrices).where({ ID: matrixId });
    if (!src) return req.reject(entityNotFoundById('RuleMatrix', matrixId));

    const copyId = cds.utils.uuid();   // ID gerado aqui — ver copyRule
    await INSERT.into(RuleMatrices).entries({
      ID: copyId,
      name: await freeMatrixName(cds.tx(req), cds, `Cópia — ${src.name}`),
      description: src.description,
      firstMatchWins: src.firstMatchWins,
      notificationChannel: src.notificationChannel,
      status: 'draft',
      active: false,
      publishedVersion: null,
      draftVersion: null,
      origin: 'USER',                  // cópia de matriz gerenciada NÃO é gerenciada
      baselineProtected: false,
      // A afinidade de conector ACOMPANHA a cópia: as regras copiadas são as
      // mesmas, e portanto continuam específicas do mesmo conector. Zerar aqui
      // faria a cópia avaliar fontes que a original nunca avaliou — mudança de
      // comportamento silenciosa a partir de um botão que se chama "copiar".
      connectorType: src.connectorType ?? null,
    });

    const bindings = await SELECT.from(MatrixRules).where({ matrix_ID: matrixId });
    if (bindings.length) {
      await INSERT.into(MatrixRules).entries(bindings.map((b) => ({
        matrix_ID: copyId,
        rule_ID: b.rule_ID,
        enabled: b.enabled,
        sortOrder: b.sortOrder,
        criticalityOverride: b.criticalityOverride,
        notifyOverride: b.notifyOverride,
        cooldownMinutesOverride: b.cooldownMinutesOverride,
        suppressionKeyFieldsOverride: b.suppressionKeyFieldsOverride,
      })));
    }

    const scopes = await SELECT.from(MatrixSources).where({ matrix_ID: matrixId });
    if (scopes.length) {
      await INSERT.into(MatrixSources).entries(scopes.map((s) => ({
        matrix_ID: copyId,
        source_ID: s.source_ID,
        active: s.active,
        processingOrder: s.processingOrder,
      })));
    }

    const targets = await SELECT.from(MatrixNotificationTargets).where({ matrix_ID: matrixId });
    if (targets.length) {
      await INSERT.into(MatrixNotificationTargets).entries(targets.map((t) => ({
        ID: cds.utils.uuid(),
        matrix_ID: copyId,
        address: t.address,
        enabled: t.enabled,
      })));
    }

    LOG.info('matriz copiada', src.name, '→', copyId, `(draft, inativa, ${bindings.length} vínculo(s))`);
    return await SELECT.one.from(RuleMatrices).where({ ID: copyId });
  });

  // ══ Template do digest (ADR-0025) ═════════════════════════════════════════

  /** Modos aceitos em `NotificationSettings.templateMode`. */
  const TEMPLATE_MODES = ['MANAGED', 'CUSTOM'];
  /** Teto de tamanho do template do cliente — protege render e corpo do e-mail. */
  const TEMPLATE_MAX_CHARS = 200000;
  /** Sem este token o template não tem onde colocar os achados: seria e-mail vazio. */
  const TEMPLATE_REQUIRED_TOKEN = '{{findingsRows}}';

  /**
   * A linha MANAGED é conteúdo da MAV, sincronizado do arquivo versionado no
   * produto: aceitar edição aqui faria o sync desfazer o trabalho do cliente no
   * tick seguinte — pior que recusar. Personalizar é enviar a linha CUSTOM.
   */
  this.before(['UPDATE', 'DELETE'], NotificationTemplates, async (req) => {
    const targets = await targetsOf(req, ['id']);
    if (targets.some((t) => t.id === 'MANAGED')) return req.reject(templateManagedImmutable());
  });

  this.on('uploadNotificationTemplate', async (req) => {
    const { html } = req.data;
    if (typeof html !== 'string' || !html.trim()) {
      return req.reject(templateInvalid(msg('detail_template_empty')));
    }
    if (html.length > TEMPLATE_MAX_CHARS) {
      return req.reject(templateInvalid(msg('detail_template_too_long', { length: html.length, max: TEMPLATE_MAX_CHARS })));
    }
    if (!html.includes(TEMPLATE_REQUIRED_TOKEN)) {
      return req.reject(templateInvalid(msg('detail_template_token_missing', { token: TEMPLATE_REQUIRED_TOKEN })));
    }

    // `version`/`lastSyncAt` ficam nulos: são a identidade do arquivo oficial e
    // preenchê-los na CUSTOM faria o sync confundir as duas linhas.
    const existing = await SELECT.one.from(NotificationTemplates).columns('id').where({ id: 'CUSTOM' });
    if (existing) await UPDATE(NotificationTemplates).set({ html }).where({ id: 'CUSTOM' });
    else await INSERT.into(NotificationTemplates).entries({ id: 'CUSTOM', html });

    LOG.info('template CUSTOM gravado por', req.user?.id ?? 'anonymous', `(${html.length} caracteres)`);
    return await SELECT.one.from(NotificationTemplates).where({ id: 'CUSTOM' });
  });

  this.on('setTemplateMode', async (req) => {
    const { mode } = req.data;
    if (mode === undefined || mode === null || String(mode).trim() === '') {
      return req.reject(fieldRequired('mode'));
    }
    if (!TEMPLATE_MODES.includes(mode)) return req.reject(fieldInvalidValue('mode', mode, TEMPLATE_MODES));

    const current = await SELECT.one.from(NotificationSettings).columns('id').where({ id: 'DEFAULT' });
    if (current) await UPDATE(NotificationSettings).set({ templateMode: mode }).where({ id: 'DEFAULT' });
    else await INSERT.into(NotificationSettings).entries({ id: 'DEFAULT', templateMode: mode });

    // Escolher CUSTOM sem ter enviado uma: o renderer cai para MANAGED com warn
    // (o e-mail nunca deixa de sair por template). O aviso sai já aqui para o
    // cliente não descobrir isso só no primeiro digest.
    if (mode === 'CUSTOM') {
      const custom = await SELECT.one.from(NotificationTemplates).columns('id').where({ id: 'CUSTOM' });
      if (!custom) LOG.warn('templateMode=CUSTOM sem template CUSTOM gravado — o digest usará o MANAGED');
    }
    return await SELECT.one.from(NotificationSettings).where({ id: 'DEFAULT' });
  });

  // ══ Notificação — destinatários e kill-switch (F5) ════════════════════════

  /**
   * Destinatário tipado (L9): formato validado no SERVICE, nunca só na UI (L10).
   * A lista é POR MATRIZ desde o ADR-0024 — cada matriz avisa quem lhe interessa.
   */
  this.before(['CREATE', 'UPDATE'], MatrixNotificationTargets, (req) => {
    // Entrada a entrada: em lote, `req.data.address` é `undefined` e este
    // guard ficava INERTE — gravava o endereço inválido em vez de recusar.
    for (const entrada of entradasDe(req)) {
      const { address } = entrada;
      if (address === undefined) continue;
      if (typeof address !== 'string' || !address.trim()) {
        return req.reject(notificationTargetInvalid(String(address), msg('detail_target_empty')));
      }
      // Validação deliberadamente simples e local: o que prova o endereço é a
      // entrega (o contrato anti-falso-SENT), não um regex elaborado.
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address.trim())) {
        return req.reject(notificationTargetInvalid(address, msg('detail_target_format')));
      }
      entrada.address = address.trim();
    }
  });

  /** Singleton: uma linha só, key fixa `DEFAULT` (P11). */
  this.before('CREATE', NotificationSettings, (req) => {
    for (const entrada of entradasDe(req)) entrada.id = 'DEFAULT';
  });

  /**
   * Trilha de quem desligou o envio — auditoria da decisão do cliente.
   *
   * `templateMode` é validado TAMBÉM aqui: a action não é o único caminho de
   * escrita, e um PATCH com valor fora do domínio deixaria o digest escolhendo
   * template por fallback silencioso em vez de recusar o valor errado.
   */
  this.before(['CREATE', 'UPDATE'], NotificationSettings, (req) => {
    for (const { templateMode } of entradasDe(req)) {
      if (templateMode !== undefined && !TEMPLATE_MODES.includes(templateMode)) {
        return req.reject(fieldInvalidValue('templateMode', templateMode, TEMPLATE_MODES));
      }
    }
  });

  /**
   * Trilha do kill-switch — vale no CREATE e no UPDATE
   * (DT-CTX-SETTINGS-CREATE-TRAIL-01).
   *
   * Valia só no UPDATE, e desligar a notificação do tenant na PRIMEIRA vez é
   * um CREATE: o ato mais consequente ficava sem autor nem data, e depois
   * ninguém sabia quem calou o produto para aquele cliente.
   *
   * `disabledBy`/`disabledAt` são campos de SISTEMA — sempre derivados, nunca
   * aceitos do payload (mesmo padrão dos campos de sistema da matriz). Sem o
   * ramo do `delete`, um PATCH que não toca o interruptor poderia forjá-los e
   * a trilha viraria decoração.
   */
  this.before(['CREATE', 'UPDATE'], NotificationSettings, (req) => {
    if (req.data.digestEnabled === false) {
      req.data.disabledBy = req.user?.id || 'anonymous';
      req.data.disabledAt = new Date().toISOString();
    } else if (req.data.digestEnabled === true || req.event === 'CREATE') {
      req.data.disabledBy = null;
      req.data.disabledAt = null;
    } else if (req.data.disabledBy !== undefined || req.data.disabledAt !== undefined) {
      LOG.warn('[notify] disabledBy/disabledAt vieram no payload sem tocar digestEnabled — descartados (campos de sistema)');
      delete req.data.disabledBy;
      delete req.data.disabledAt;
    }
  });

  // ══ Extração de evidência — Object Store (F6 / ADR-0008, ADR-0009) ════════

  /**
   * Estados em que a extração ainda OCUPA a fonte. Lista curta e literal de
   * propósito: é a definição de "ativa" da política 409 (P3), não o enum
   * inteiro — `COMPLETED`/`FAILED` liberam a fonte no mesmo instante.
   */
  const EXTRACTION_ACTIVE = ['QUEUED', 'RUNNING'];

  /**
   * Pede uma execução: valida, historia e enfileira. NÃO produz artefato — quem
   * materializa é o executor `EXPORT`; a action devolve a linha `QUEUED`.
   *
   * A extração é `@readonly` na superfície justamente para que este seja o
   * único nascedouro: um CREATE direto entraria na fila sem janela validada,
   * sem o 409 de fonte ocupada e sem quota.
   */
  this.on('requestExtraction', async (req) => {
    const { source, matrix, criticality, windowFrom, windowTo } = req.data;

    // ── Janela: obrigatória, ordenada e limitada ──────────────────────────
    const from = toInstant(windowFrom);
    const to = toInstant(windowTo);
    if (!from) return req.reject(extractionWindowInvalid(msg('detail_window_from_missing')));
    if (!to) return req.reject(extractionWindowInvalid(msg('detail_window_to_missing')));
    if (from.getTime() >= to.getTime()) {
      return req.reject(extractionWindowInvalid(msg('detail_window_inverted')));
    }
    const ceilingDays = maxWindowDays();
    const days = (to.getTime() - from.getTime()) / 86400000;
    if (days > ceilingDays) {
      return req.reject(extractionWindowInvalid(
        msg('detail_window_above_ceiling', { days: Math.ceil(days), ceiling: ceilingDays })
      ));
    }

    // O CAP não valida enum em runtime (L10) — e um filtro com valor fora do
    // domínio devolveria planilha vazia em vez de erro.
    if (criticality !== undefined && criticality !== null && !CRITICALITY_VALUES.includes(criticality)) {
      return req.reject(fieldInvalidValue('criticality', criticality, CRITICALITY_VALUES));
    }

    // Filtro apontando para linha inexistente produziria evidência vazia que
    // parece prova de que "não houve nada" — recusar é a resposta honesta.
    if (source) {
      const row = await SELECT.one.from(Sources).columns('ID').where({ ID: source });
      if (!row) return req.reject(entityNotFoundById('Source', source));
    }
    if (matrix) {
      const row = await SELECT.one.from(RuleMatrices).columns('ID').where({ ID: matrix });
      if (!row) return req.reject(entityNotFoundById('RuleMatrix', matrix));
    }

    // 409 (GUARDA — mutação M-E4): SELECT + reject, NUNCA constraint (P3/P10 do
    // master). Dois pedidos simultâneos escapam pela janela entre SELECT e
    // INSERT: é benigno e documentado (PLAN §3.3) — viram dois históricos, não
    // corrupção. Pedido SEM fonte tem bucket próprio (`null`): é a extração mais
    // cara do produto, e deixá-la fora da regra permitiria N varreduras do
    // tenant inteiro em paralelo.
    const active = await SELECT.one.from(Extractions).columns('ID')
      .where({ source_ID: source ?? null, status: { in: EXTRACTION_ACTIVE } });
    if (active) return req.reject(extractionActiveConflict());

    // 429: teto DIÁRIO, contado nas execuções do dia (UTC). Eixo diferente do
    // `ConsumptionCounters` mensal, que é do executor (P8) — por isso a contagem
    // sai daqui e não do contador. `.limit(cap)` lê só o que decide a resposta.
    const cap = maxRunsPerDay();
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);
    const runsToday = await SELECT.from(Extractions).columns('ID')
      .where({ createdAt: { '>=': startOfDay.toISOString() } }).limit(cap);
    if (runsToday.length >= cap) return req.reject(quotaExceeded('exportRuns', cap));

    // ID gerado AQUI, nunca inferido do retorno do INSERT (ver copyRule): o
    // payload do job precisa dele, e o shape desse retorno varia por adaptador.
    const ID = cds.utils.uuid();
    await INSERT.into(Extractions).entries({
      ID,
      source_ID: source ?? null,
      matrix_ID: matrix ?? null,
      criticality: criticality ?? null,
      windowFrom: from.toISOString(),
      windowTo: to.toISOString(),
      status: 'QUEUED',
      requestedBy: req.user?.id ?? 'anonymous',
    });

    // Enfileirado na MESMA transação do histórico: job sem extração seria
    // trabalho que ninguém sabe explicar, e extração sem job ficaria QUEUED
    // para sempre. `source` viaja na coluna do job (P3) e o ID da extração no
    // payload — é por ele que o executor retoma (padrão do digest).
    await queue.enqueue(cds.tx(req), {
      kind: 'EXPORT',
      source: source ?? null,
      payload: JSON.stringify({ extraction: ID }),
    });

    LOG.info('extração', ID, 'enfileirada por', req.user?.id ?? 'anonymous',
      source ? `(fonte ${source})` : '(todas as fontes)');
    return await SELECT.one.from(Extractions).where({ ID });
  });

  /**
   * Emite a URL assinada de UM artefato — o download nunca passa pelo CAP (P6).
   *
   * GUARDA (ADR-0008 decisão 3): o cliente endereça a EXTRAÇÃO, jamais a chave.
   * O objeto sai do `ObjectRegistry`, que é onde vive a chave montada pelo ponto
   * único com o prefixo do tenant — aceitar `objectKey` do payload devolveria a
   * fronteira de isolamento ao chamador.
   */
  this.on('getDownloadUrl', async (req) => {
    const { extraction, artifactType, part } = req.data;
    if (!extraction) return req.reject(fieldRequired('extraction'));
    if (!artifactType) return req.reject(fieldRequired('artifactType'));
    if (!ARTIFACT_TYPES.includes(artifactType)) {
      return req.reject(fieldInvalidValue('artifactType', artifactType, ARTIFACT_TYPES));
    }
    // Parte 1 é o default do modelo: artefato não particionado tem uma só.
    const wantedPart = part === undefined || part === null ? 1 : Number(part);
    if (!Number.isInteger(wantedPart) || wantedPart < 1) {
      return req.reject(fieldInvalidValue('part', part, 'inteiro >= 1'));
    }

    const head = await SELECT.one.from(Extractions).columns('ID', 'status').where({ ID: extraction });
    if (!head) return req.reject(entityNotFoundById('Extraction', extraction));

    // Só extração FECHADA entrega artefato. A rotação marca cada parte `STORED`
    // assim que ela fecha, então uma execução que morreu NO MEIO deixa partes
    // completas e assináveis de uma planilha TRUNCADA — o `catch` do executor só
    // aborta o que está em voo. Sem esta guarda o auditor baixaria 1/3 da
    // evidência de uma extração FAILED sem nenhum sinal disso.
    if (head.status !== 'COMPLETED') {
      return req.reject(artifactNotAvailable(extraction, artifactType, head.status));
    }

    const object = await SELECT.one.from(ObjectRegistry)
      .where({ extraction_ID: extraction, artifactType, part: wantedPart });

    // Sem registro o artefato ainda não nasceu (ou o job morreu antes): quem
    // explica qual dos dois é o status da EXTRAÇÃO, não o do objeto ausente.
    if (!object) return req.reject(artifactNotAvailable(extraction, artifactType, head.status));
    if (object.status === 'PENDING') {
      return req.reject(artifactNotAvailable(extraction, artifactType, object.status));
    }

    // `EXPIRED` com vencimento no FUTURO não é retenção vencida: é a
    // reconciliação (b) do janitor, que usa o mesmo estado para o `PENDING` de
    // job morto. Responder 410 ali afirmaria "existiu e morreu pela retenção" —
    // exatamente a distinção que justifica o 410 existir (errors.js) — sobre um
    // artefato que NUNCA existiu. A resposta honesta é 404.
    if (object.status === 'EXPIRED' && new Date(object.expiresAt).getTime() > Date.now()) {
      return req.reject(artifactNotAvailable(extraction, artifactType, object.status));
    }

    // AUTO-EXPIRED (harvest ③): vencido é vencido mesmo que o janitor ainda não
    // tenha passado. Sem esta marcação o registro seguiria anunciando bytes que
    // a retenção já condenou, e a URL assinada bateria num 404 do bucket.
    const expired = object.status === 'EXPIRED'
      || new Date(object.expiresAt).getTime() <= Date.now();
    if (expired) {
      if (object.status !== 'EXPIRED') {
        // A marcação só pode acontecer DEPOIS que a transação da requisição
        // terminar, e em transação própria — as duas coisas medidas em
        // 2026-08-09 (CAP 10 + sqlite):
        //   · na transação da requisição ela some, porque o `reject` abaixo faz
        //     rollback e o registro voltaria a anunciar STORED para sempre;
        //   · em transação paralela ABERTA AQUI, o sqlite `:memory:` entrega
        //     uma conexão nova — que é outra base, VAZIA — e ainda devolve essa
        //     conexão ao pool, quebrando as leituras seguintes do processo.
        // `done` é emitido após o fecho da transação, quando a conexão já foi
        // liberada. Falha aqui é WARN e não muda a resposta: o janitor continua
        // sendo o dono da expiração (P7).
        req.on('done', () => {
          cds.tx({ tenant: req.tenant, user: req.user }, (tx) =>
            tx.run(UPDATE(ObjectRegistry).set({ status: 'EXPIRED' }).where({ ID: object.ID })))
            .then(() => LOG.info('artefato', object.ID, 'marcado EXPIRED na emissão — vencido em', object.expiresAt))
            .catch((e) => LOG.warn('falha ao marcar EXPIRED o artefato', object.ID, '—', e.message));
        });
      }
      return req.reject(artifactExpired(extraction, artifactType, object.expiresAt));
    }

    // POSSE antes de assinar (ADR-0008 decisão 3). A guarda do ponto único
    // valida FORMATO — `t_<16 hex>/…` de QUALQUER tenant passa nela —, e este é
    // o único lugar do caminho de emissão que conhece o tenant do contexto.
    // Linha do `ObjectRegistry` com prefixo alheio só é alcançável por
    // corrupção/restore de container, e é exatamente aí que a recusa importa.
    // Sem tenant no ctx (execução single-tenant local) não há posse a conferir.
    if (req.tenant && !String(object.objectKey).startsWith(`${storage.tenantPrefix(req.tenant)}/`)) {
      LOG.warn('artefato', object.ID, 'com chave fora do prefixo do tenant', req.tenant, '— emissão recusada');
      return req.reject(artifactNotAvailable(extraction, artifactType, object.status));
    }

    const ttlSeconds = presignedTtlSeconds();
    let url;
    try {
      url = await storage.presignGet(object.objectKey, ttlSeconds);
    } catch (e) {
      // Falha tipada do ponto único (binding ausente) vira a rejeição dela
      // mesma; o resto é defeito e sobe como 500 — mascarar de "indisponível"
      // mandaria o cliente esperar por um artefato que já existe.
      if (e && e.code && e.status) return req.reject({ code: e.code, status: e.status, message: e.message });
      throw e;
    }

    // A trilha é a contrapartida de o download não passar pelo CAP: sem esta
    // linha ninguém responde quem baixou a evidência. APPEND-ONLY — não existe
    // handler de UPDATE/DELETE para `ObjectAccessLog` neste serviço.
    await INSERT.into(ObjectAccessLog).entries({
      ID: cds.utils.uuid(),
      registry_ID: object.ID,
      emittedAt: new Date().toISOString(),
      emittedBy: req.user?.id ?? 'anonymous',
      ttlSeconds,
    });

    return {
      url,
      expiresIn: ttlSeconds,
      artifactType: object.artifactType,
      part: object.part,
      sizeBytes: object.sizeBytes ?? null,
    };
  });

  /** Catálogo + estado de instalação neste tenant. */
  /**
   * Catálogo built-in de tipos de sistema (ADR-0027) — conteúdo do PRODUTO.
   * Não lê nada do tenant, então não há o que isolar aqui; o que ele carrega
   * de sensível é a promessa de disponibilidade, protegida pelo invariante
   * estrutural de `system-types.js` (TC-F7-12).
   *
   * O `req.locale` é o que faz o catálogo sair no idioma da TELA: este texto é
   * conteúdo do produto, a UI não tem como traduzi-lo pelos bundles dela, e
   * sem isto o assistente de onboarding em inglês exibia frases em português
   * (medido em 2026-08-10). Locale não suportado cai no padrão do projeto —
   * allowlist explícita em `srv/lib/i18n-content.js`, como manda o §4 do
   * contrato de erro.
   */
  this.on('listSystemTypes', (req) => systemTypes.listTypes(req.locale));

  /**
   * Papéis do produto no token que ESTE serviço recebeu (ADR-0013; norma
   * `ui5-frontend.md` §5.6). A lista é o espelho exato dos `role-templates` do
   * `xs-security.json` — papel novo lá entra aqui, senão a UI nunca o enxerga.
   *
   * Deriva do token, nunca de consulta a banco ou a serviço de plataforma: é o
   * que garante que a resposta reflita a autorização REAL da chamada seguinte,
   * na superfície em que ela está sendo feita.
   */
  // Papel novo aqui é obrigatório, não opcional: a UI decide o que MOSTRAR por
  // esta lista, então escopo ausente = feature inteira invisível em produção,
  // com o backend liberando e a tela escondendo (achado da revisão adversarial
  // da IA-F1 — o copiloto nasceria inerte).
  const PAPEIS_DO_PRODUTO = ['Viewer', 'Admin', 'TenantAdmin', 'AI.Read'];
  this.on('myScopes', (req) => PAPEIS_DO_PRODUTO.filter((papel) => req.user.is(papel)));

  /**
   * Catálogo de atributos avaliáveis pela DSL (ADR-0033) — derivado do
   * vocabulário canônico do normalizador em `srv/lib/rule-attributes.js`;
   * mesmo regime de idioma do listSystemTypes (conteúdo do servidor,
   * allowlist {pt, en}).
   */
  this.on('listRuleAttributes', (req) => ruleAttributes.listAttributes(req.locale));

  /**
   * Capacidades da linguagem, direto das constantes do avaliador — nenhuma
   * lista literal aqui: acrescentar um operador ao motor já o publica.
   */
  this.on('ruleDslCapabilities', () => dslCapabilities());

  /**
   * Descreve uma definição sem gravar nada: validade com o caminho do nó,
   * resumo legível no idioma do request e atributos referenciados.
   *
   * Recebe o vocabulário pelo mesmo caminho das portas de escrita, de modo que
   * "válida aqui" e "aceita no salvar" são a mesma pergunta — uma tela que
   * mostrasse verde e recebesse 400 no salvar seria pior que nenhuma validação.
   */
  this.on('describeRuleDefinition', (req) => {
    const { definition } = req.data;
    if (definition === undefined || definition === null || String(definition).trim() === '') {
      return req.reject(fieldRequired('definition'));
    }
    return describe(definition, { locale: req.locale, knownKeys: chavesDoVocabulario() });
  });

  /**
   * Picker do wizard: as destinations do ASSINANTE que servem como fonte.
   *
   * O subdomínio vem do token da requisição (`req.user.tokenInfo`) ou do
   * contexto do tenant — NUNCA de parâmetro do cliente: o `iss` decide de qual
   * subaccount as destinations (e as credenciais dentro delas) são lidas, e o
   * próprio SDK adverte que um `iss` influenciável é acesso cross-tenant.
   */
  this.on('listSourceCandidates', async (req) => {
    const subdomain = subdomainOf(req);
    if (!subdomain) {
      // Mesma guarda do caminho unitário (ADR-0023): sem contexto do assinante
      // NÃO se tenta resolver — tentar já seria a chance de cair no provider.
      //
      // O diagnóstico abaixo existe porque esta recusa JÁ aconteceu em runtime
      // para um usuário legítimo (DEV, 2026-08-10) e a mensagem sozinha não
      // dizia QUAL das fontes falhou — sem isso, cada rodada de investigação
      // custava um deploy. Só nomes de fontes; nenhum valor de token.
      const authInfo = req?.http?.req?.authInfo;
      const tokenInfo = req?.user?.tokenInfo;
      LOG.error('listSourceCandidates sem subdomínio — fontes disponíveis:', {
        temAuthInfo: !!authInfo,
        authInfoTemGetSubdomain: typeof authInfo?.getSubdomain === 'function',
        temTokenInfo: !!tokenInfo,
        tokenInfoTemGetPayload: typeof tokenInfo?.getPayload === 'function',
        temBearer: !!bearerOf(req),
        bearerTemZdn: !!bearerPayload(req)?.ext_attr?.zdn,
        claimsDoBearer: Object.keys(bearerPayload(req) || {}),
      });
      const { destinationTenantContextRequired } = require('./lib/errors');
      return req.reject(destinationTenantContextRequired('(listagem)'));
    }
    // `require` tardio: o SDK de conectividade entra na memória de quem abre o
    // wizard, não no boot de todo o serviço (ver nota em positiveIntEnv).
    const destinations = require('./lib/destinations');
    try {
      return await destinations.listSourceCandidates({
        subdomain,
        jwt: tokenOf(req),
        isAvailable: (t) => systemTypes.isAvailable(t),
      });
    } catch (e) {
      // Só o erro TIPADO vira rejeição (A145). `catch (e) { return req.reject(e) }`
      // convertia QUALQUER erro — inclusive um TypeError — em resposta de
      // negócio: o cliente via algo que parecia regra, o alerta não disparava e
      // o defeito de programação seguia vivo. Molde do irmão desta mesma classe
      // no arquivo: com `code` E `status` é contrato; sem eles, é defeito e sobe.
      if (e && e.code && e.status) return req.reject({ code: e.code, status: e.status, message: e.message });
      // O caminho que sobe como defeito deixa rastro PRÓPRIO: a resposta HTTP é
      // idêntica nos dois casos (medido), então é este marcador — e só ele —
      // que distingue relançar de converter. É o que TC-INS-6 escuta.
      LOG.error('listSourceCandidates: defeito não tratado, relançado', { message: e?.message, name: e?.name });
      throw e;
    }
  });

  /**
   * Verificação da destination escolhida no wizard, ANTES de criar a fonte.
   *
   * Escopo de tenant pelo MESMO caminho do picker: `subdomainOf(req)`, que
   * deriva do TOKEN — nunca de `req.data` (ADR-0023: o subdomínio vira o `iss`
   * que decide de qual subaccount a credencial é lida). O `tokenOf(req)` não
   * entra aqui, e a diferença é de mecanismo, não de rigor: a listagem precisa
   * dele porque o método de LISTAR do SDK não aceita `selectionStrategy` e cai
   * no provider em silêncio; o caminho UNITÁRIO usado por esta verificação é o
   * `resolveSourceDestination`, que já entra no acessor tenant-aware com
   * `alwaysSubscriber` e não tem por onde alcançar o provider. Passar um jwt
   * que ninguém consome seria parâmetro sem consumidor.
   *
   * `checkSourceDestination` usa `srv/connectors/check.js`; a sonda de arquivo
   * do modo avançado tem porta própria em `checkArchiveDestination` e sede em
   * `srv/connectors/archive.js`.
   * O que sobe como ERRO (e só isto): campo ausente, contexto de assinante
   * ausente, destination inexistente. Falha de verificação vem como resultado
   * `ok: false` — ver o cabeçalho de `srv/connectors/check.js`.
   */
  this.on('checkSourceDestination', async (req) => {
    const destinationName = String(req.data?.destinationName ?? '').trim();
    if (!destinationName) return req.reject(fieldRequired('destinationName'));

    const subdomain = subdomainOf(req);
    if (!subdomain) {
      // Mesma guarda do picker e do caminho unitário: sem contexto do
      // assinante NÃO se tenta resolver — tentar já seria a chance de cair no
      // provider e verificar a conexão de outro tenant.
      const { destinationTenantContextRequired } = require('./lib/errors');
      return req.reject(destinationTenantContextRequired(destinationName));
    }

    // `require` tardio, pelo mesmo motivo do picker: o SDK de conectividade e
    // o cliente HTTP entram na memória de quem abre o wizard, não no boot de
    // todo o serviço.
    const check = require('./connectors/check');
    try {
      return await check.checkSourceDestination(destinationName, { subdomain, logger: LOG });
    } catch (e) {
      // Só o erro TIPADO vira rejeição (A145). `catch (e) { return req.reject(e) }`
      // convertia QUALQUER erro — inclusive um TypeError — em resposta de
      // negócio: o cliente via algo que parecia regra, o alerta não disparava e
      // o defeito de programação seguia vivo. Molde do irmão desta mesma classe
      // no arquivo: com `code` E `status` é contrato; sem eles, é defeito e sobe.
      if (e && e.code && e.status) return req.reject({ code: e.code, status: e.status, message: e.message });
      // Mesmo marcador do irmão acima, com o nome desta ação: a resposta HTTP
      // não distingue relançar de converter, o log distingue.
      LOG.error('checkSourceDestination: defeito não tratado, relançado', { message: e?.message, name: e?.name });
      throw e;
    }
  });

  this.on('listContentPacks', async (req) => {
    const installed = await SELECT.from(ContentPacks).columns('packId');
    const installedIds = new Set(installed.map((p) => p.packId));
    // Mesmo padrão do catálogo de tipos: locale resolvido UMA vez (pickText
    // exige o locale já normalizado — `i18n-content.js`) e texto servido no
    // idioma da tela (ADR-0032).
    const lang = resolveLocale(req.locale);
    return packs.catalog()
      .filter((p) => !p.deprecated)   // some do catálogo oferecido (assistente); o instalado continua em ContentPacks
      .map((p) => ({
        packId: p.packId,
        name: pickText(p.name, lang),
        area: p.area,
        version: p.version,
        baselineProtected: p.baselineProtected === true,
        ruleCount: p.rules.length,
        installed: installedIds.has(p.packId),
      }));
  });

  // ══ F8a — repasse do AUDIT_TRAIL (P15) ══════════════════════════════════
  //
  // O plugin oficial (`@cap-js/audit-logging`, ADR-0018) é quem escreve no
  // Audit Log Service; aqui só se OBSERVA o volume, porque o custo por GB do
  // plano premium é item de fatura, não de margem. Nenhuma chamada à API do ALS
  // nasce daqui — isso seria regressão do ADR.
  //
  // ══ A TEMPORALIDADE DA OUTBOX É O CONTRATO (medido, não suposto) ══
  // O serviço `audit-log` do projeto é OUTBOXED (`outbox: true`): a emissão só
  // ATRAVESSA os handlers no flush da outbox, DEPOIS do commit da requisição.
  // O primeiro desenho desta frente gravava num `after('*')` do MainService —
  // que roda ANTES do commit — e por isso lia o tally sempre em zero: em
  // produção o contador ficaria eternamente vazio, em silêncio. Reproduzido em
  // sqlite com o servidor completo antes desta versão. Daí as três decisões:
  //
  //   • a GRAVAÇÃO vive no próprio observador, agregada por contexto: as
  //     emissões de uma mesma requisição flusham juntas no `succeeded`, e um
  //     `setImmediate` único (agendado na primeira) grava a soma DEPOIS de
  //     todas — uma escrita por requisição, não por registro;
  //   • a transação do bump é PRÓPRIA (`cds.tx({tenant})`): no flush, a tx da
  //     requisição já commitou e não pode mais carregar escrita nenhuma;
  //   • requisição que FALHA não conta de graça: a outbox só flusha no
  //     `succeeded`, então auditoria de operação revertida nunca chega aqui.
  //
  // Emissão sem tenant (boot, probe de plataforma) não é volume de cliente e
  // fica de fora — o repasse é por assinatura.
  cds.once('served', async () => {
    try {
      const audit = await cds.connect.to('audit-log');
      audit.before('*', () => {
        const ctx = cds.context;
        if (!ctx?.tenant) return;
        ctx._auditTally = (ctx._auditTally || 0) + 1;
        if (ctx._auditFlushAgendado) return;
        ctx._auditFlushAgendado = true;
        const tenant = ctx.tenant;
        setImmediate(() => {
          const n = ctx._auditTally;
          ctx._auditTally = 0;
          ctx._auditFlushAgendado = false;
          if (!n) return;
          // Quantidade DECLARADA (ADR-0040 r.2): em memória, sem transação
          // aqui — quem persiste é o flush do módulo de apuração. O
          // `setImmediate` e o tally por contexto continuam sendo o que
          // garante "requisição que falha não conta".
          metering.emit({ tenant, metric: 'auditRecords', units: n });
        });
      });
      LOG.info('[metering] observador do audit-log registrado — AUDIT_TRAIL medido');
    } catch (e) {
      LOG.warn('[metering] audit-log indisponível; AUDIT_TRAIL não será medido:', e.message);
    }
  });
});

/**
 * Superfície DE TESTE dos helpers de módulo — **não é API**.
 *
 * Nenhum código de produção pode importar daqui: o único consumidor legítimo é
 * `test/lib/test-service-unit.js`, e a fronteira é verificada por grep do nome
 * deste bloco em `srv/` — a definição abaixo tem de ser a ÚNICA ocorrência.
 * (Este comentário evita repetir o identificador de propósito: menção em prosa
 * poluiria a própria varredura que ele descreve.)
 *
 * POR QUE EXISTE: estes helpers são a camada onde mora a classe de defeito mais
 * cara de achar — ramo de erro de infraestrutura que nenhuma suíte de
 * integração exercita, porque o caminho feliz nunca passa por ele. O
 * `ReferenceError` do `iss` em `destinations.js` foi exatamente isso. Testá-los
 * de fora exigiria quebrar `service.js` em handler-modules (refactor de fôlego,
 * fora desta entrega); anexá-los ao export custa uma linha e não muda
 * comportamento nenhum — `cds.service.impl` já devolveu o objeto que o CAP usa.
 *
 * Precedente no repo: `srv/lib/destinations.js` exporta `readPositiveIntEnv`
 * para consumo cruzado.
 */
module.exports._testables = Object.freeze({
  bearerOf,
  bearerPayload,
  tokenOf,
  subdomainOf,
  positiveIntEnv,
  toInstant,
  enumValues,
  buildDefinition,
});
