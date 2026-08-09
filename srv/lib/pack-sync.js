'use strict';

/**
 * pack-sync.js — aplica no tenant o ciclo de vida do conteúdo managed
 * (ADR-0022 regra 4). Consumido pela política `pack-sync` do worker.
 *
 * O que ele faz e, sobretudo, o que NÃO faz:
 *   - sobrescreve a dimensão CONTEÚDO das regras `origin: PACK` e publica uma
 *     `RuleVersion` nova a cada mudança (`publishedBy = 'pack-sync'`) — o
 *     snapshot local é requisito de auditoria: a história do tenant fica
 *     inteira, e a reversão em 1 passo da F2 vale também para um upgrade ruim;
 *   - NUNCA toca `enabled/notify/cooldownMinutes` de regra existente (estado
 *     operacional é do cliente) nem regra `origin: USER` (cópias), nem o
 *     `ContentPacks.enabled` (ativação é ato do cliente — P3/P4), nem sequer
 *     entra em pack `origin: USER`;
 *   - regra que saiu do catálogo é DESATIVADA com nota, nunca deletada —
 *     apagar destruiria o histórico de achados que a referenciam.
 *
 * A decisão do que muda é do `syncPlan` (função pura, em content-packs.js);
 * aqui mora só a aplicação transacional.
 */

const packs = require('./content-packs');

/** Snapshot que a `RuleVersion` congela — mesmo formato do publishRule. */
function buildDefinition(rule, sourceIds) {
  return {
    field: rule.field,
    operator: rule.operator,
    value: rule.value,
    criticality: rule.criticality,
    cooldownMinutes: rule.cooldownMinutes,
    notify: rule.notify,
    sources: sourceIds,
  };
}

const RULES = 'mav.context.Rules';
const RULE_VERSIONS = 'mav.context.RuleVersions';
const RULE_SOURCES = 'mav.context.RuleSources';
const CONTENT_PACKS = 'mav.context.ContentPacks';

/**
 * Publica versão nova da regra a partir do estado ATUAL dela no banco.
 * Devolve o `versionNo` publicado.
 */
async function publish(db, cds, ruleId, { publishedBy, note, now }) {
  const { SELECT, INSERT, UPDATE } = cds.ql;
  const rule = await db.run(SELECT.one.from(RULES).where({ ID: ruleId }));
  const links = await db.run(SELECT.from(RULE_SOURCES).columns('source_ID').where({ rule_ID: ruleId }));
  const last = await db.run(
    SELECT.one.from(RULE_VERSIONS).columns('versionNo').where({ rule_ID: ruleId }).orderBy('versionNo desc')
  );
  const versionNo = Number(last?.versionNo ?? 0) + 1;

  await db.run(INSERT.into(RULE_VERSIONS).entries({
    rule_ID: ruleId,
    versionNo,
    definition: JSON.stringify(buildDefinition(rule, links.map((l) => l.source_ID))),
    publishedAt: now,
    publishedBy,
    origin: rule.origin,
    note,
  }));
  await db.run(UPDATE(RULES).set({ currentVersionNo: versionNo }).where({ ID: ruleId }));
  return versionNo;
}

/**
 * Sincroniza TODOS os packs instalados do tenant com o catálogo built-in.
 *
 * @param {object} db     conexão já no contexto do tenant
 * @param {object} ctx    { cds, logger, now }
 * @returns {Promise<{packs:number, updated:number, created:number, deactivated:number, skipped:number}>}
 */
async function syncInstalledPacks(db, { cds, logger = console, now: nowIn } = {}) {
  const { SELECT, INSERT, UPDATE } = cds.ql;
  // O ctx das políticas entrega `now` em epoch ms (`loop.js:190`, mesmo contrato
  // de scan/digest), mas o valor é gravado DIRETO em colunas Timestamp
  // (`lastSyncAt`, `publishedAt not null`) — sem normalizar aqui, o sqlite
  // guarda o epoch cru e a data do último sync deixa de ser legível.
  const now = typeof nowIn === 'number'
    ? new Date(nowIn).toISOString()
    : (nowIn || new Date().toISOString());
  const total = { packs: 0, updated: 0, created: 0, deactivated: 0, skipped: 0 };

  // `origin` decide se o pack é alcançável pelo sync. `enabled` viaja junto e
  // NÃO é usado no corpo de propósito: é a ativação do cliente — o sync a lê e
  // nunca a reescreve (TC-B7 confere a linha depois de sincronizar).
  const installed = await db.run(
    SELECT.from(CONTENT_PACKS).columns('packId', 'version', 'origin', 'enabled')
  );
  for (const inst of installed) {
    // Pack do cliente (cópia, ADR-0022): conteúdo dele, não da MAV — o sync
    // nunca o alcança, nem para atualizar, nem para desativar.
    if (inst.origin === 'USER') { total.skipped++; continue; }
    const catalogPack = packs.byId(inst.packId);
    if (!catalogPack) { total.skipped++; continue; }              // pack saiu do produto — nada a fazer aqui
    if (String(inst.version) === String(catalogPack.version)) { total.skipped++; continue; }

    total.packs++;
    const rules = await db.run(
      SELECT.from(RULES)
        .columns('ID', 'name', 'ruleKey', 'origin', 'enabled', 'field', 'operator', 'value', 'criticality')
        .where({ pack_packId: inst.packId })
    );
    const plan = packs.syncPlan(catalogPack, rules, inst);
    const noteBase = `pack ${inst.packId} v${inst.version} → v${catalogPack.version}`;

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
        name: rule.name,
        description: rule.description,
        field: rule.field,
        operator: rule.operator,
        value: packs.normalizeValue(rule.value),
        criticality: rule.criticality || 'MEDIUM',
        cooldownMinutes: rule.cooldownMinutes ?? 60,
        notify: rule.notify !== false,
        enabled: true,
        origin: 'PACK',
        baselineProtected: catalogPack.baselineProtected === true,
        pack_packId: inst.packId,
        ruleKey: rule.ruleKey,
      }));
      const ruleId = created?.results?.[0]?.values?.[0] ?? created?.ID
        ?? (await db.run(SELECT.one.from(RULES).columns('ID')
          .where({ name: rule.name, pack_packId: inst.packId }).orderBy('createdAt desc')))?.ID;
      await publish(db, cds, ruleId, { publishedBy: 'pack-sync', note: `${noteBase} (regra nova)`, now });
      total.created++;
      logger.info?.(`[pack-sync] regra '${rule.name}' criada (${noteBase})`);
    }

    for (const gone of plan.toDeactivate) {
      // Desativa, nunca deleta: achados históricos apontam para esta regra.
      await db.run(UPDATE(RULES).set({ enabled: false }).where({ ID: gone.ID }));
      total.deactivated++;
      logger.info?.(`[pack-sync] regra '${gone.name}' desativada (saiu do catálogo — ${noteBase})`);
    }

    const outcome = `v${catalogPack.version}: ${plan.toUpdate.length} atualizada(s), `
      + `${plan.toCreate.length} criada(s), ${plan.toDeactivate.length} desativada(s)`;
    // `enabled` fica FORA do set: ativação é decisão do cliente (P3/P4) e o
    // sync é só conteúdo — um upgrade de pack nunca religa o que ele desligou.
    await db.run(UPDATE(CONTENT_PACKS).set({
      version: catalogPack.version,
      lastSyncAt: now,
      lastSyncOutcome: outcome,
    }).where({ packId: inst.packId }));
    logger.info?.(`[pack-sync] ${inst.packId} sincronizado — ${outcome}`);
  }

  return total;
}

module.exports = { syncInstalledPacks, buildDefinition, publish };
