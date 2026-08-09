'use strict';

/**
 * classifier.js — estágio de CLASSIFICAÇÃO: eventos normalizados × regras
 * publicadas → `Findings`.
 *
 * Desenho central (PLAN F5 §3.1): é um estágio **idempotente sobre
 * `Events.classifiedAt IS NULL`**, não um passo acoplado ao laço de inserção
 * da ingestão. A diferença importa: se o processo morre entre inserir e
 * classificar, o dedupe estrutural da F4 impediria a re-inserção do evento —
 * ele nunca mais seria classificado, e o buraco seria silencioso. Com o
 * predicado no banco, a execução seguinte simplesmente o pega.
 *
 * Outros invariantes:
 *  - avalia SEMPRE a `RuleVersion` publicada (ADR-0015) — editar a regra não
 *    muda o que já foi decidido, e o achado guarda `rule`+`versionNo` para
 *    continuar explicável mesmo que a regra mude ou suma;
 *  - cooldown por `(rule, source)` é a ÚNICA supressão automática (P3):
 *    dentro da janela, o achado nasce `SUPPRESSED` — visível, nunca silêncio;
 *  - `Findings` tem UNIQUE `(event, rule)`: reprocessar é seguro por
 *    construção (a violação é esperada e conta como já-classificado).
 */

const { compile } = require('./rule-evaluator');
const { isUniqueViolation } = require('./errors');

const EVENTS = 'mav.context.Events';
const RULES = 'mav.context.Rules';
const RULE_VERSIONS = 'mav.context.RuleVersions';
const RULE_SOURCES = 'mav.context.RuleSources';
const FINDINGS = 'mav.context.Findings';
const COOLDOWNS = 'mav.context.CooldownStates';
const CONTENT_PACKS = 'mav.context.ContentPacks';

/** Lote por volta do laço — janela grande não vira uma query gigante. */
const DEFAULT_BATCH = 500;

/**
 * Carrega os snapshots publicados UMA vez por execução: regra habilitada +
 * definição da versão corrente + fontes vinculadas. Regra sem publicação não
 * avalia nada (não existe "detectar pelo rascunho").
 */
async function loadPublishedRules(db, cds, sourceId) {
  const { SELECT } = cds.ql;
  const rules = await db.run(
    SELECT.from(RULES)
      .columns('ID', 'name', 'currentVersionNo', 'cooldownMinutes', 'criticality', 'pack_packId')
      .where({ enabled: true })
  );
  // Elegibilidade = rule.enabled ∧ currentVersionNo ∧ (sem pack ∨ pack.enabled)
  // (PLAN §3.3): desligar o pack é o controle GROSSO do cliente — 1 SELECT por
  // execução cala todas as regras dele sem tocar regra a regra.
  const disabledPacks = new Set(
    (await db.run(SELECT.from(CONTENT_PACKS).columns('packId').where({ enabled: false })))
      .map((p) => p.packId)
  );
  const out = [];
  for (const rule of rules) {
    if (!rule.currentVersionNo) continue;
    if (rule.pack_packId && disabledPacks.has(rule.pack_packId)) continue;
    const version = await db.run(
      SELECT.one.from(RULE_VERSIONS).columns('definition')
        .where({ rule_ID: rule.ID, versionNo: rule.currentVersionNo })
    );
    if (!version) continue;

    // Vínculo N:N vazio = a regra vale para TODAS as fontes (contrato da F2).
    const links = await db.run(SELECT.from(RULE_SOURCES).columns('source_ID').where({ rule_ID: rule.ID }));
    if (links.length && !links.some((l) => l.source_ID === sourceId)) continue;

    let definition;
    try {
      definition = JSON.parse(version.definition);
    } catch {
      continue;   // snapshot corrompido não derruba a varredura inteira
    }
    let predicate;
    try {
      predicate = compile(definition);
    } catch {
      continue;   // definição inválida: a regra não avalia (o publish já barra o caso normal)
    }
    out.push({
      ID: rule.ID,
      name: rule.name,
      versionNo: rule.currentVersionNo,
      criticality: definition.criticality || rule.criticality || 'MEDIUM',
      cooldownMinutes: Number(definition.cooldownMinutes ?? rule.cooldownMinutes ?? 60),
      notify: definition.notify !== false,
      predicate,
    });
  }
  return out;
}

/**
 * Classifica os eventos pendentes de uma fonte.
 *
 * @param {object} db conexão no contexto do tenant
 * @param {object} opts { cds, sourceId, batch, now, logger }
 * @returns {Promise<{scanned:number, matched:number, suppressed:number, rules:number}>}
 */
async function classifyPending(db, { cds, sourceId, batch = DEFAULT_BATCH, now = Date.now(), logger = console } = {}) {
  const { SELECT, INSERT, UPDATE, UPSERT } = cds.ql;
  const stats = { scanned: 0, matched: 0, suppressed: 0, rules: 0 };

  const rules = await loadPublishedRules(db, cds, sourceId);
  stats.rules = rules.length;

  // Cooldown vivo em memória durante a execução: dois eventos da mesma regra no
  // MESMO lote precisam respeitar a janela que o primeiro acabou de armar (o
  // banco só é lido no início).
  const cooldownUntil = new Map();
  const cds_now = new Date(now).toISOString();

  for (;;) {
    const pending = await db.run(
      SELECT.from(EVENTS).columns('ID', 'normalized', 'occurredAt')
        .where({ source_ID: sourceId, classifiedAt: null })
        .limit(batch)
    );
    if (!pending.length) break;

    for (const event of pending) {
      stats.scanned++;
      let normalized;
      try {
        normalized = JSON.parse(event.normalized);
      } catch {
        // Evento ilegível não trava o estágio nem volta amanhã: marca e segue.
        await db.run(UPDATE(EVENTS).set({ classifiedAt: cds_now }).where({ ID: event.ID, classifiedAt: null }));
        continue;
      }

      for (const rule of rules) {
        if (!rule.predicate.test(normalized)) continue;

        const key = rule.ID;
        let until = cooldownUntil.get(key);
        if (until === undefined) {
          const row = await db.run(
            SELECT.one.from(COOLDOWNS).columns('suppressUntil').where({ rule_ID: rule.ID, source_ID: sourceId })
          );
          until = row?.suppressUntil ? new Date(row.suppressUntil).getTime() : 0;
        }

        const suppressed = until > now;
        try {
          await db.run(INSERT.into(FINDINGS).entries({
            ID: cds.utils.uuid(),
            event_ID: event.ID,
            rule_ID: rule.ID,
            versionNo: rule.versionNo,
            criticality: rule.criticality,
            status: suppressed ? 'SUPPRESSED' : 'NEW',
            detectedAt: cds_now,
          }));
        } catch (e) {
          if (isUniqueViolation(e)) continue;   // já classificado por execução anterior
          throw e;
        }

        if (suppressed) {
          stats.suppressed++;
          continue;
        }
        stats.matched++;

        // Arma/renova a janela — só o achado NOTIFICÁVEL arma o cooldown.
        const nextUntil = now + rule.cooldownMinutes * 60_000;
        cooldownUntil.set(key, nextUntil);
        await db.run(UPSERT.into(COOLDOWNS).entries({
          rule_ID: rule.ID,
          source_ID: sourceId,
          suppressUntil: new Date(nextUntil).toISOString(),
        }));
      }

      // Marca DEPOIS dos achados: crash no meio deixa o evento pendente, e a
      // UNIQUE de `Findings` torna o reprocesso inofensivo.
      await db.run(UPDATE(EVENTS).set({ classifiedAt: cds_now }).where({ ID: event.ID, classifiedAt: null }));
    }

    if (pending.length < batch) break;
  }

  if (stats.scanned) {
    logger.info?.(
      `[classifier] source=${sourceId} rules=${stats.rules} classified=${stats.scanned} `
      + `matched=${stats.matched} suppressed=${stats.suppressed}`
    );
  }
  return stats;
}

module.exports = { classifyPending, loadPublishedRules, DEFAULT_BATCH };
