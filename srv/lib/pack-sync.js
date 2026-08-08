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
 *     operacional é do cliente) nem regra `origin: USER` (cópias);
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
async function syncInstalledPacks(db, { cds, logger = console, now = new Date().toISOString() } = {}) {
  const { SELECT, INSERT, UPDATE } = cds.ql;
  const total = { packs: 0, updated: 0, created: 0, deactivated: 0, skipped: 0 };

  const installed = await db.run(SELECT.from(CONTENT_PACKS));
  for (const inst of installed) {
    const catalogPack = packs.byId(inst.packId);
    if (!catalogPack) { total.skipped++; continue; }              // pack saiu do produto — nada a fazer aqui
    if (String(inst.version) === String(catalogPack.version)) { total.skipped++; continue; }

    total.packs++;
    const rules = await db.run(
      SELECT.from(RULES)
        .columns('ID', 'name', 'origin', 'enabled', 'field', 'operator', 'value', 'criticality')
        .where({ pack_packId: inst.packId })
    );
    const plan = packs.syncPlan(catalogPack, rules);
    const noteBase = `pack ${inst.packId} v${inst.version} → v${catalogPack.version}`;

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
