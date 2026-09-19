'use strict';

/**
 * pack-sync.js — aplica no tenant o ciclo de vida do conteúdo managed
 * (ADR-0022 regra 4) e da MATRIZ GERENCIADA que o pack instala (ADR-0024).
 * Consumido pela política `pack-sync` do worker.
 *
 * O que ele faz e, sobretudo, o que NÃO faz:
 *   - sobrescreve a dimensão CONTEÚDO das regras `origin: PACK` e publica uma
 *     `RuleVersion` nova a cada mudança (`publishedBy = 'pack-sync'`) — o
 *     snapshot local é requisito de auditoria: a história do tenant fica
 *     inteira, e a reversão em 1 passo da F2 vale também para um upgrade ruim;
 *   - é dono da COMPOSIÇÃO da matriz gerenciada (quais regras ela contém) e a
 *     REPUBLICA quando o catálogo muda — sem republicar, conteúdo novo de regra
 *     não chega ao motor, que lê o snapshot da matriz, nunca a regra viva;
 *   - NUNCA toca `enabled/notify/cooldownMinutes` de regra existente, nem
 *     `RuleMatrices.active`, nem os overrides de vínculo, nem os destinatários
 *     da matriz (estado operacional é do cliente — ADR-0024 decisão 4), nem
 *     regra `origin: USER` (cópias);
 *   - regra que saiu do catálogo é DESATIVADA com nota e tem o VÍNCULO removido,
 *     nunca deletada — apagar destruiria o histórico de achados que a referenciam.
 *
 * A decisão do que muda é do `syncPlan` (função pura, em content-packs.js);
 * aqui mora só a aplicação transacional.
 */

const fs = require('node:fs');
const path = require('node:path');

const packs = require('./content-packs');
const { buildSnapshot, snapshotHash } = require('./matrices');
const { affectedRows } = require('./job-queue');
const { asError, isUniqueViolation, matrixVersionConflict, entityNotFoundById } = require('./errors');

// Snapshot da regra: PONTO ÚNICO em rule-definition.js (ADR-0033) — mesmo
// formato do publishRule por construção, não por disciplina de cópia.
const { buildDefinition } = require('./rule-definition');

const cds = require('@sap/cds');
const LOG = cds.log('pack-sync');

const RULES = 'mav.context.Rules';
const RULE_VERSIONS = 'mav.context.RuleVersions';
const CONTENT_PACKS = 'mav.context.ContentPacks';
const RULE_MATRICES = 'mav.context.RuleMatrices';
const MATRIX_RULES = 'mav.context.MatrixRules';
const MATRIX_VERSIONS = 'mav.context.MatrixVersions';
const NOTIFICATION_TEMPLATES = 'mav.context.NotificationTemplates';

/** Template oficial versionado no produto (ADR-0025 decisão 1). */
const TEMPLATES_DIR = path.join(__dirname, '..', 'templates');
const TEMPLATE_FILE_RE = /^digest-email\.v(\d+(?:\.\d+)*)\.html$/;

/**
 * O ctx das políticas entrega `now` em epoch ms (`loop.js:190`, mesmo contrato
 * de scan/digest), mas o valor é gravado DIRETO em colunas Timestamp
 * (`lastSyncAt`, `publishedAt not null`) — sem normalizar aqui, o sqlite guarda
 * o epoch cru e a data do último sync deixa de ser legível.
 */
function isoTime(value) {
  if (typeof value === 'number') return new Date(value).toISOString();
  if (value instanceof Date) return value.toISOString();
  return value || new Date().toISOString();
}

/**
 * Publica versão nova da regra a partir do estado ATUAL dela no banco.
 * Devolve o `versionNo` publicado.
 */
async function publish(db, cds, ruleId, { publishedBy, note, now }) {
  const { SELECT, INSERT, UPDATE } = cds.ql;
  const rule = await db.run(SELECT.one.from(RULES).where({ ID: ruleId }));
  const last = await db.run(
    SELECT.one.from(RULE_VERSIONS).columns('versionNo').where({ rule_ID: ruleId }).orderBy('versionNo desc')
  );
  const versionNo = Number(last?.versionNo ?? 0) + 1;

  await db.run(INSERT.into(RULE_VERSIONS).entries({
    rule_ID: ruleId,
    versionNo,
    // `sources` sai vazio desde o ADR-0024: o escopo por fonte é da MATRIZ
    // (`MatrixSources`) e o vínculo regra↔fonte deixou de existir. Vazio no
    // snapshot continua significando "todas as fontes" para o avaliador.
    definition: JSON.stringify(buildDefinition(rule, [])),
    publishedAt: now,
    publishedBy,
    origin: rule.origin,
    note,
  }));
  await db.run(UPDATE(RULES).set({ currentVersionNo: versionNo }).where({ ID: ruleId }));
  return versionNo;
}

// ══════════════════════════════════════════════════════════════════════════
// Matriz gerenciada (ADR-0024)
// ══════════════════════════════════════════════════════════════════════════

/** `String(200)` do modelo — o nome é truncado por ele ANTES do sufixo. */
const MATRIX_NAME_MAX = 200;

/**
 * Devolve um nome que a UNIQUE de `RuleMatrices.name` aceita.
 *
 * Sem isto o INSERT estoura o erro CRU do driver: no `installContentPack` o
 * cliente receberia um 500 fora do envelope de erro do produto (invariante 4 do
 * service) e, na MIGRAÇÃO automática, a exceção subiria pelo `syncInstalledPacks`
 * e derrubaria a passada inteira da política — os packs seguintes nunca
 * sincronizariam e o job re-tentaria para sempre.
 *
 * Ponto ÚNICO da disputa pelo nome: `copyMatrix`, o descarte de rascunho e o
 * install/sync do pack colidem na mesma unique — duas implementações
 * divergiriam no primeiro sufixo.
 *
 * @param {object} opts { exceptId } — dono legítimo do nome (a própria matriz
 *   que o está restaurando), que não conta como colisão.
 */
async function freeMatrixName(db, cds, base, { exceptId = null } = {}) {
  const { SELECT } = cds.ql;
  const head = String(base ?? '').slice(0, MATRIX_NAME_MAX);
  let candidate = head;
  for (let n = 2; ; n++) {
    const taken = await db.run(SELECT.one.from(RULE_MATRICES).columns('ID').where({ name: candidate }));
    if (!taken || (exceptId && taken.ID === exceptId)) return candidate;
    const suffix = ` (${n})`;
    candidate = head.slice(0, MATRIX_NAME_MAX - suffix.length) + suffix;
  }
}

/**
 * Publica uma versão nova da matriz: congela o snapshot dos vínculos ATUAIS e
 * passa a matriz para `published`.
 *
 * PONTO ÚNICO de publicação — o action `publishMatrix` do service importa esta
 * mesma função. Duas implementações do congelamento divergiriam no primeiro
 * campo novo do snapshot, e o motor lê justamente o snapshot.
 *
 * **Nunca toca `active`**: publicar não ativa (ADR-0024 decisão 3). Quem ativa
 * é o cliente, por `setMatrixActive`.
 *
 * @param {object} db
 * @param {object} cds
 * @param {string} matrixId
 * @param {object} opts { publishedBy, comment, now }
 * @returns {Promise<{version:number, snapshotHash:string}>}
 */
async function publishMatrixVersion(db, cds, matrixId, { publishedBy = 'pack-sync', comment = null, now } = {}) {
  const { SELECT, INSERT, UPDATE } = cds.ql;
  const nowIso = isoTime(now);

  const matrix = await db.run(
    SELECT.one.from(RULE_MATRICES)
      .columns('ID', 'name', 'description', 'firstMatchWins', 'publishedVersion')
      .where({ ID: matrixId })
  );
  if (!matrix) throw asError(entityNotFoundById('Matriz', matrixId));

  // `enabled` do vínculo fica FORA do SELECT de propósito: é liveness, lida ao
  // vivo pelo motor (matrices.js). Só os overrides de CONTEÚDO viajam.
  const bindings = await db.run(
    SELECT.from(MATRIX_RULES)
      .columns('rule_ID', 'sortOrder', 'criticalityOverride', 'notifyOverride', 'cooldownMinutesOverride',
        'suppressionKeyFieldsOverride')
      .where({ matrix_ID: matrixId })
  );

  const rulesById = new Map();
  const definitionByRuleId = new Map();
  const ruleIds = bindings.map((b) => b.rule_ID).filter(Boolean);
  if (ruleIds.length) {
    const rules = await db.run(
      SELECT.from(RULES)
        // SEM `connectorType`: a afinidade da entrada sai da `definition`
        // congelada abaixo, não da linha viva (`matrices.frozenConnectorType`).
        // Trazê-la aqui só voltaria a oferecer ao snapshot um valor que pode
        // discordar da condição gravada ao lado dele.
        .columns('ID', 'name', 'ruleKey', 'criticality', 'cooldownMinutes', 'notify', 'currentVersionNo')
        .where({ ID: { in: ruleIds } })
    );
    for (const rule of rules) {
      rulesById.set(rule.ID, rule);
      // Sem publicação não há conteúdo a congelar — `buildSnapshot` descarta a
      // entrada de qualquer jeito; poupar o SELECT é só consequência.
      if (!rule.currentVersionNo) continue;
      const version = await db.run(
        SELECT.one.from(RULE_VERSIONS).columns('definition')
          .where({ rule_ID: rule.ID, versionNo: rule.currentVersionNo })
      );
      if (version?.definition) definitionByRuleId.set(rule.ID, version.definition);
    }
  }

  const snapshot = buildSnapshot(bindings, rulesById, definitionByRuleId);
  const snapshotRules = JSON.stringify(snapshot);
  const hash = snapshotHash(snapshotRules);
  const version = Number(matrix.publishedVersion ?? 0) + 1;

  try {
    await db.run(INSERT.into(MATRIX_VERSIONS).entries({
      matrix_ID: matrixId,
      version,
      name: matrix.name,
      description: matrix.description,
      firstMatchWins: matrix.firstMatchWins === true,
      snapshotRules,
      snapshotHash: hash,
      publishedBy,
      publishedAt: nowIso,
      comment: comment ? String(comment).slice(0, 1000) : null,
    }));
  } catch (e) {
    // PK `(matrix, version)`: duas publicações disputaram o mesmo número. É
    // conflito de concorrência (409), nunca erro interno — mesmo discriminador
    // do publish de regra (PLAN §3.2).
    if (isUniqueViolation(e)) throw asError(matrixVersionConflict(matrixId));
    throw e;
  }

  await db.run(UPDATE(RULE_MATRICES).set({
    status: 'published',
    publishedVersion: version,
    draftVersion: null,
    publishedBy,
    publishedAt: nowIso,
  }).where({ ID: matrixId }));

  return { version, snapshotHash: hash };
}

/**
 * Garante que o pack instalado tenha a matriz gerenciada dele (ADR-0024
 * decisão 4). Caminho ÚNICO do install e da migração automática do pack
 * instalado ANTES do modelo de matrizes — daí ser idempotente.
 *
 * A matriz nasce **INATIVA** e publicada v1: o conteúdo existe, está congelado
 * e é deliberadamente inerte até o cliente ativar. Ativar é sempre ato dele,
 * inclusive na baseline (não existe guarda de baseline no estado operacional).
 *
 * @param {object} db
 * @param {object} cds
 * @param {object} pack  linha de `ContentPacks` (ou o pack do catálogo, no install)
 * @param {object} opts { now, by, logger }
 * @returns {Promise<{matrixId:string|null, created:boolean}>} `matrixId` nulo só
 *   para pack descontinuado sem matriz
 */
async function ensureManagedMatrix(db, cds, pack, { now, by, logger = LOG } = {}) {
  const { SELECT, INSERT, UPDATE } = cds.ql;
  const packId = pack?.packId;
  const catalogPack = packs.byId(packId);

  // Pack descontinuado sem matriz (tenant pré-ADR-0024 que nunca sincronizou):
  // não há o que criar — criar seria ressuscitar o conteúdo que o sync está
  // aposentando. Com matriz, o caminho normal do `syncInstalledPacks` remove os
  // vínculos das regras desativadas e republica — a matriz fica vazia e o
  // `active` intocado.
  if (catalogPack?.deprecated && !pack?.matrix_ID) return { created: false, matrixId: null };

  if (pack?.matrix_ID) {
    // MIGRAÇÃO — a matriz gerenciada já existe (tenant instalado antes de o
    // pack declarar afinidade). Ela ganha o `connectorType` do catálogo na
    // primeira passada após o deploy, sem republicar nada: a afinidade é filtro
    // de AVALIAÇÃO, não conteúdo do snapshot.
    //
    // Só ESCREVE quando o catálogo declara um valor e a matriz está diferente.
    // Nunca LIMPA: pack que não declara afinidade deixa a matriz como está —
    // apagar um valor por omissão do catálogo alargaria a avaliação em silêncio.
    if (catalogPack?.connectorType) {
      const atual = await db.run(
        SELECT.one.from(RULE_MATRICES).columns('connectorType').where({ ID: pack.matrix_ID })
      );
      if (atual && atual.connectorType !== catalogPack.connectorType) {
        await db.run(UPDATE(RULE_MATRICES)
          .set({ connectorType: catalogPack.connectorType })
          .where({ ID: pack.matrix_ID }));
        logger.info?.(`[pack-sync] matriz ${pack.matrix_ID} do pack '${packId}' migrada para connectorType '${catalogPack.connectorType}'`);
      }
    }
    return { matrixId: pack.matrix_ID, created: false };
  }

  // O banco é monolíngue no CANÔNICO (en — ADR-0032); o catálogo traz {pt,en}.
  const name = packs.canonicalText(pack?.name) || packs.canonicalText(catalogPack?.name) || packId;
  const nowIso = isoTime(now);

  const rules = await db.run(
    SELECT.from(RULES).columns('ID', 'name', 'ruleKey').where({ pack_packId: packId, origin: 'PACK' })
  );
  // Ordem do catálogo manda no `sortOrder`; quem não estiver nele (pack fora do
  // produto, regra renomeada antes da migração de chave) cai para o fim, em
  // ordem alfabética — determinístico, nunca a ordem de leitura do banco.
  const order = packs.catalogOrder(catalogPack ?? pack);
  const ordered = [...rules].sort((a, b) => {
    const ia = order.has(a.ruleKey) ? order.get(a.ruleKey) : Number.MAX_SAFE_INTEGER;
    const ib = order.has(b.ruleKey) ? order.get(b.ruleKey) : Number.MAX_SAFE_INTEGER;
    if (ia !== ib) return ia - ib;
    return String(a.ruleKey ?? a.name ?? '').localeCompare(String(b.ruleKey ?? b.name ?? ''));
  });

  // O nome do pack pode já estar tomado por uma matriz do cliente: renomear é a
  // única saída que mantém install e migração convergindo (recusar deixaria o
  // pack permanentemente não instalável enquanto o nome existisse).
  const matrixName = await freeMatrixName(db, cds, name);
  if (matrixName !== name) {
    logger.warn?.(`[pack-sync] nome '${name}' já pertence a outra matriz — a matriz gerenciada do pack '${packId}' nasce como '${matrixName}'`);
  }

  const matrixId = cds.utils.uuid();
  await db.run(INSERT.into(RULE_MATRICES).entries({
    ID: matrixId,
    name: matrixName,
    description: packs.canonicalText(catalogPack?.description) ?? null,
    active: false,               // P3 — a ativação é do cliente, sem exceção
    status: 'draft',             // vira 'published' no publishMatrixVersion abaixo
    origin: 'MAV',
    baselineProtected: pack?.baselineProtected === true,
    // 1 pack = 1 matriz = 1 tipo de conector: a matriz herda a afinidade
    // declarada no catálogo. Pack sem afinidade → NULL → avalia todas as fontes.
    connectorType: catalogPack?.connectorType ?? null,
  }));

  if (ordered.length) {
    await db.run(INSERT.into(MATRIX_RULES).entries(
      ordered.map((rule, i) => ({ matrix_ID: matrixId, rule_ID: rule.ID, sortOrder: i }))
    ));
  }

  // Liga o registro de instalação à matriz ANTES de publicar: se o processo cair
  // no meio, a passada seguinte reencontra a matriz pelo vínculo em vez de tentar
  // criar outra com o mesmo `name` (unique) e travar o sync do pack para sempre.
  const linked = await db.run(UPDATE(CONTENT_PACKS).set({ matrix_ID: matrixId }).where({ packId }));
  if (!affectedRows(linked)) {
    // Chamado antes de a linha de `ContentPacks` existir: a matriz ficaria órfã
    // e a passada seguinte tentaria criar outra com o mesmo nome. Falha VISÍVEL
    // em vez de um pack que nunca converge.
    logger.warn?.(`[pack-sync] pack '${packId}' sem linha em ContentPacks — matriz ${matrixId} criada sem vínculo`);
  }

  const { version } = await publishMatrixVersion(db, cds, matrixId, {
    publishedBy: by || 'pack-install',
    comment: `matriz gerenciada do pack ${packId}`,
    now: nowIso,
  });

  logger.info?.(
    `[pack-sync] matriz gerenciada '${matrixName}' criada INATIVA `
    + `(v${version}, ${ordered.length} regra(s)) — ativação é ato do cliente`
  );
  return { matrixId, created: true };
}

// ══════════════════════════════════════════════════════════════════════════
// Template oficial do digest (ADR-0025)
// ══════════════════════════════════════════════════════════════════════════

/** Compara versões por segmento numérico — `1.10.0` > `1.9.0` (texto não). */
function compareVersions(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff) return diff;
  }
  return 0;
}

/**
 * Template oficial de MAIOR versão em `srv/templates/`. A versão vem do NOME do
 * arquivo (`digest-email.v1.0.0.html`) — é o que o sync compara com a coluna
 * `version` da linha MANAGED para decidir se há novidade.
 * @returns {{version:string, html:string}|null}
 */
function latestManagedTemplate() {
  if (!fs.existsSync(TEMPLATES_DIR)) return null;
  const candidates = fs.readdirSync(TEMPLATES_DIR)
    .map((file) => ({ file, match: TEMPLATE_FILE_RE.exec(file) }))
    .filter((c) => c.match)
    .map((c) => ({ file: c.file, version: c.match[1] }))
    .sort((a, b) => compareVersions(a.version, b.version));
  const latest = candidates[candidates.length - 1];
  if (!latest) return null;
  return { version: latest.version, html: fs.readFileSync(path.join(TEMPLATES_DIR, latest.file), 'utf8') };
}

/**
 * Alinha a linha `NotificationTemplates(MANAGED)` do tenant com o arquivo do
 * produto (ADR-0025 decisão 3) — conteúdo gerenciado pela MAV, como as regras
 * de pack.
 *
 * O `where { id: 'MANAGED' }` é o guard: a linha CUSTOM é do cliente e o sync
 * NUNCA a alcança, nem para "consertar".
 */
async function syncManagedTemplate(db, cds, { now, logger = LOG } = {}) {
  const { SELECT, INSERT, UPDATE } = cds.ql;
  const file = latestManagedTemplate();
  if (!file) {
    logger.warn?.('[pack-sync] nenhum template oficial em srv/templates — linha MANAGED não sincronizada');
    return { synced: false, version: null };
  }
  const nowIso = isoTime(now);

  const row = await db.run(
    SELECT.one.from(NOTIFICATION_TEMPLATES).columns('id', 'version').where({ id: 'MANAGED' })
  );
  if (!row) {
    await db.run(INSERT.into(NOTIFICATION_TEMPLATES).entries({
      id: 'MANAGED', html: file.html, version: file.version, lastSyncAt: nowIso,
    }));
    logger.info?.(`[pack-sync] template MANAGED semeado (v${file.version})`);
    return { synced: true, version: file.version };
  }
  if (String(row.version ?? '') === String(file.version)) return { synced: false, version: file.version };

  await db.run(UPDATE(NOTIFICATION_TEMPLATES).set({
    html: file.html, version: file.version, lastSyncAt: nowIso,
  }).where({ id: 'MANAGED' }));
  logger.info?.(`[pack-sync] template MANAGED atualizado (v${row.version ?? '—'} → v${file.version})`);
  return { synced: true, version: file.version };
}

// ══════════════════════════════════════════════════════════════════════════
// Passada de sincronização
// ══════════════════════════════════════════════════════════════════════════

/**
 * Sincroniza TODOS os packs instalados do tenant com o catálogo built-in.
 *
 * @param {object} db     conexão já no contexto do tenant
 * @param {object} ctx    { cds, logger, now }
 * @returns {Promise<{packs:number, updated:number, created:number, deactivated:number,
 *                    skipped:number, matrices:number, republished:number, templateSynced:boolean}>}
 */
async function syncInstalledPacks(db, { cds, logger = LOG, now: nowIn } = {}) {
  const { SELECT, INSERT, UPDATE, DELETE } = cds.ql;
  const now = isoTime(nowIn);
  const total = {
    packs: 0, updated: 0, created: 0, deactivated: 0, skipped: 0,
    matrices: 0, republished: 0, templateSynced: false,
  };

  // O template oficial viaja na MESMA passada (ADR-0025 decisão 3) e ANTES dos
  // packs: ele é do tenant, não do pack — tenant sem pack instalado também
  // precisa da linha MANAGED semeada para o digest ter moldura.
  total.templateSynced = (await syncManagedTemplate(db, cds, { now, logger })).synced;

  const installed = await db.run(
    SELECT.from(CONTENT_PACKS).columns('packId', 'name', 'version', 'baselineProtected', 'matrix_ID')
  );
  for (const inst of installed) {
    const catalogPack = packs.byId(inst.packId);
    if (!catalogPack) { total.skipped++; continue; }              // pack saiu do produto — nada a fazer aqui

    if (String(inst.version) === String(catalogPack.version)) {
      // Conteúdo em dia — mas a MATRIZ pode faltar: pack instalado antes do
      // ADR-0024 ganha a dele aqui, sem SQL manual (migração automática). Por
      // isso a checagem de versão não pode mais abortar a iteração antes dela.
      total.skipped++;
      const ensured = await ensureManagedMatrix(db, cds, inst, { now, by: 'pack-sync-migration', logger });
      if (ensured.created) total.matrices++;
      continue;
    }

    total.packs++;
    const rules = await db.run(
      SELECT.from(RULES)
        // ESTE SELECT TEM DE TRAZER TODA `CONTENT_FIELDS`. O diff do `syncPlan`
        // compara campo a campo contra o catálogo; coluna ausente aqui chega
        // como `undefined` e o campo aparece como "mudado" em TODA passada — o
        // sync republicaria as mesmas regras a cada bump, poluindo a trilha com
        // versões idênticas. Medido: sem `definition`, as 32 regras de árvore do
        // corpus entravam em `toUpdate` mesmo com conteúdo igual.
        .columns('ID', 'name', 'ruleKey', 'origin', 'enabled', 'field', 'operator', 'value', 'criticality', 'definition', 'connectorType', 'suppressionKeyFields')
        .where({ pack_packId: inst.packId })
    );
    const plan = packs.syncPlan(catalogPack, rules, inst);
    const noteBase = `pack ${inst.packId} v${inst.version} → v${catalogPack.version}`;
    const createdRules = [];

    for (const mig of plan.toKey) {
      // Migração única (P5): grava a identidade estável na regra instalada antes
      // do campo existir. Sem publicar versão — chave não é conteúdo avaliável.
      await db.run(UPDATE(RULES).set({ ruleKey: mig.ruleKey }).where({ ID: mig.ID }));
    }

    for (const upd of plan.toUpdate) {
      // SÓ conteúdo: enabled/notify/cooldownMinutes ficam como o cliente deixou.
      await db.run(UPDATE(RULES).set(upd.content).where({ ID: upd.ID }));
      await publish(db, cds, upd.ID, { publishedBy: 'pack-sync', note: `${noteBase} (conteúdo atualizado)`, now });
      total.updated++;
      logger.info?.(`[pack-sync] regra '${upd.name}' atualizada (${noteBase})`);
    }

    for (const rule of plan.toCreate) {
      const created = await db.run(INSERT.into(RULES).entries({
        name: packs.canonicalText(rule.name),
        description: packs.canonicalText(rule.description) ?? null,
        field: rule.field,
        operator: rule.operator,
        value: packs.normalizeValue(rule.value),
        // Árvore (ADR-0033): objeto no catálogo → string no banco; regra
        // simples fica com null aqui — um modo por linha.
        definition: packs.normalizeValue(rule.definition),
        criticality: rule.criticality || 'MEDIUM',
        // Efetiva: a da regra manda, o cabeçalho do pack é o default (mesmo
        // ponto único que o diff e o install usam).
        connectorType: packs.effectiveConnectorType(rule, catalogPack),
        cooldownMinutes: rule.cooldownMinutes ?? 60,
        // Conteúdo (E2): array no catálogo, string no banco — a mesma
        // normalização de `value`/`definition`.
        suppressionKeyFields: packs.normalizeValue(rule.suppressionKeyFields) ?? null,
        notify: rule.notify !== false,
        enabled: true,
        origin: 'PACK',
        baselineProtected: catalogPack.baselineProtected === true,
        pack_packId: inst.packId,
        ruleKey: rule.ruleKey,
      }));
      const ruleId = created?.results?.[0]?.values?.[0] ?? created?.ID
        ?? (await db.run(SELECT.one.from(RULES).columns('ID')
          .where({ name: packs.canonicalText(rule.name), pack_packId: inst.packId }).orderBy('createdAt desc')))?.ID;
      await publish(db, cds, ruleId, { publishedBy: 'pack-sync', note: `${noteBase} (regra nova)`, now });
      createdRules.push({ ID: ruleId, ruleKey: rule.ruleKey });
      total.created++;
      logger.info?.(`[pack-sync] regra '${packs.canonicalText(rule.name)}' criada (${noteBase})`);
    }

    for (const gone of plan.toDeactivate) {
      // Desativa, nunca deleta: achados históricos apontam para esta regra.
      await db.run(UPDATE(RULES).set({ enabled: false }).where({ ID: gone.ID }));
      total.deactivated++;
      logger.info?.(`[pack-sync] regra '${gone.name}' desativada (${catalogPack.deprecated ? 'pack descontinuado' : 'saiu do catálogo'} — ${noteBase})`);
    }

    // Descontinuado: o prefixo diz para ONDE o conteúdo foi (cabe em String(500)).
    const prefixo = catalogPack.deprecated ? `descontinuado → ${catalogPack.deprecated.replacedBy.join(', ')}: ` : '';
    const outcome = `${prefixo}v${catalogPack.version}: ${plan.toUpdate.length} atualizada(s), `
      + `${plan.toCreate.length} criada(s), ${plan.toDeactivate.length} desativada(s)`;

    // A matriz gerenciada acompanha o catálogo: criada agora (já nasce com as
    // regras deste upgrade — nada a republicar) ou sincronizada na composição.
    const ensured = await ensureManagedMatrix(db, cds, inst, { now, by: 'pack-sync-migration', logger });
    if (ensured.created) {
      total.matrices++;
    } else if (ensured.matrixId) {
      // Sem matrixId (descontinuado sem matriz) não há composição: nenhum
      // vínculo a remover e nenhuma matriz a republicar. A guarda deixa isso
      // explícito — sem ela o bloco rodaria em vão (o DELETE com `matrix_ID`
      // nulo não afeta linha, `touched` fica false e nada é publicado).
      //
      // Conteúdo de regra republicado NÃO chega ao motor sozinho: ele lê o
      // snapshot da matriz. Republicar é o que fecha o elo.
      let touched = plan.toUpdate.length > 0;
      const order = packs.catalogOrder(catalogPack);

      for (const rule of createdRules) {
        await db.run(INSERT.into(MATRIX_RULES).entries({
          matrix_ID: ensured.matrixId,
          rule_ID: rule.ID,
          sortOrder: order.has(rule.ruleKey) ? order.get(rule.ruleKey) : 0,
        }));
        touched = true;
      }
      for (const gone of plan.toDeactivate) {
        const res = await db.run(
          DELETE.from(MATRIX_RULES).where({ matrix_ID: ensured.matrixId, rule_ID: gone.ID })
        );
        if (affectedRows(res)) touched = true;
      }

      if (touched) {
        // Republicar lê os vínculos VIVOS: os overrides que o cliente ajustou e
        // o `active` da matriz atravessam o upgrade intactos (ADR-0022).
        const { version } = await publishMatrixVersion(db, cds, ensured.matrixId, {
          publishedBy: 'pack-sync', comment: outcome, now,
        });
        total.republished++;
        logger.info?.(`[pack-sync] matriz do pack ${inst.packId} republicada (v${version} — ${noteBase})`);
      }
    }

    await db.run(UPDATE(CONTENT_PACKS).set({
      version: catalogPack.version,
      lastSyncAt: now,
      lastSyncOutcome: outcome,
    }).where({ packId: inst.packId }));
    logger.info?.(`[pack-sync] ${inst.packId} sincronizado — ${outcome}`);
  }

  return total;
}

module.exports = {
  syncInstalledPacks, buildDefinition, publish,
  publishMatrixVersion, ensureManagedMatrix, freeMatrixName,
  syncManagedTemplate, latestManagedTemplate,
};
