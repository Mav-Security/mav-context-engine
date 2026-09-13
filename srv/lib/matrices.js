'use strict';

/**
 * matrices.js — o **snapshot** de uma matriz publicada (ADR-0024).
 *
 * Lib PURA: sem banco, sem cds, sem rede. Recebe vínculos + regras + versões
 * já carregados e devolve o JSON que `MatrixVersions.snapshotRules` guarda.
 *
 * Por que snapshot e não ponteiro vivo (semântica da referência, provada em
 * produção): o motor precisa de conteúdo ESTÁVEL. Se ele seguisse
 * `Rules→RuleVersions` ao vivo, editar e publicar uma regra mudaria a detecção
 * de todas as matrizes que a usam, sem ninguém ter publicado matriz nenhuma —
 * e a versão da matriz deixaria de significar alguma coisa na auditoria.
 *
 * O que NÃO entra no snapshot, de propósito: os flags de liveness
 * (`RuleMatrices.active`, `MatrixRules.enabled`, `Rules.enabled`,
 * `MatrixSources.active`). Eles são estado OPERACIONAL do cliente e valem na
 * hora — desligar uma regra não pode exigir republicação da matriz (divergência
 * deliberada da referência, registrada no ADR-0024 §3.1 do PLAN).
 */

const crypto = require('node:crypto');

const cds = require('@sap/cds');
const LOG = cds.log('matrices');

/** Campos do vínculo que viajam no snapshot (overrides por matriz). */
const BINDING_FIELDS = ['sortOrder', 'criticalityOverride', 'notifyOverride', 'cooldownMinutesOverride'];

/**
 * Ordena vínculos: `sortOrder` asc; empate resolvido por chave estável
 * (`ruleKey` ?? `name` ?? ID) para o snapshot ser DETERMINÍSTICO — dois
 * publishes do mesmo estado precisam gerar o mesmo hash.
 */
function compareBindings(a, b) {
  const so = Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0);
  if (so !== 0) return so;
  const ka = String(a.ruleKey ?? a.name ?? a.rule_ID ?? '');
  const kb = String(b.ruleKey ?? b.name ?? b.rule_ID ?? '');
  return ka < kb ? -1 : ka > kb ? 1 : 0;
}

/**
 * Afinidade de conector CONGELADA — a que a versão publicada da regra carrega
 * (`rule-definition.js` a grava na `definition`), e não a da linha viva.
 *
 * A distinção decide detecção. A `definition` da entrada já vem congelada; ler
 * o tipo da linha viva ao lado dela poria, na MESMA entrada, uma condição de
 * uma versão e um tipo de outra. Bastaria alguém republicar a MATRIZ — por
 * qualquer motivo, um `sortOrder` que mudou — para um rascunho de regra nunca
 * publicado passar a valer e calar a regra na fonte em que ela detectava.
 *
 * `try/catch` não é enfeite: `buildSnapshot` não fazia parse nenhum da
 * `definition`, e uma linha ilegível viraria exceção que derruba a publicação
 * inteira (no pack-sync, a passada inteira da política).
 */
function frozenConnectorType(definition) {
  try {
    const d = typeof definition === 'string' ? JSON.parse(definition) : definition;
    return d && typeof d === 'object' && d.connectorType ? d.connectorType : null;
  } catch {
    return null;
  }
}

/**
 * Monta o snapshot de uma matriz.
 *
 * @param {Array<object>} bindings  linhas de MatrixRules (com `rule_ID`)
 * @param {Map<string,object>} rulesById       regra por ID (name/ruleKey/criticality/
 *                                             cooldownMinutes/notify/currentVersionNo)
 * @param {Map<string,string>} definitionByRuleId  definition da versão CORRENTE de cada regra
 * @returns {Array<object>} entradas ordenadas, prontas para o motor
 */
function buildSnapshot(bindings = [], rulesById = new Map(), definitionByRuleId = new Map()) {
  const out = [];
  for (const b of bindings) {
    const ruleId = b.rule_ID ?? b.rule?.ID ?? b.rule;
    const rule = rulesById.get(ruleId);
    // Regra sem publicação NÃO entra: "não existe detectar pelo rascunho".
    // Sem isso, a matriz publicaria um vínculo que o motor não sabe avaliar.
    if (!rule || !rule.currentVersionNo) continue;
    const definition = definitionByRuleId.get(ruleId);
    if (!definition) continue;
    const connectorType = frozenConnectorType(definition);

    const entry = {
      rule_ID: ruleId,
      ruleKey: rule.ruleKey ?? null,
      name: rule.name ?? null,
      versionNo: rule.currentVersionNo,
      definition,                                   // JSON string, como está em RuleVersions
      criticality: rule.criticality ?? 'MEDIUM',
      notify: rule.notify !== false,
      cooldownMinutes: Number(rule.cooldownMinutes ?? 60),
      // Afinidade de conector da REGRA — de que tipo de fonte ela trata. É o que
      // o motor lê para pular a entrada numa fonte de outro conector, e por isso
      // vive no SNAPSHOT: mudar o tipo de uma regra só vale depois de republicar,
      // como qualquer edição de condição. Vem da MESMA `definition` congelada da
      // linha acima, nunca da linha viva — ver `frozenConnectorType`. Só quando
      // presente: entrada de regra sem tipo é byte a byte a de hoje (o
      // `snapshotHash` de republicação sem mudança real não pode mexer por causa
      // de uma chave nova).
      ...(connectorType ? { connectorType } : {}),
    };
    for (const f of BINDING_FIELDS) entry[f] = b[f] ?? null;
    out.push(entry);
  }
  return out.sort(compareBindings);
}

/** SHA-256 hex do JSON do snapshot — âncora de integridade e de comparação. */
function snapshotHash(json) {
  return crypto.createHash('sha256').update(String(json), 'utf8').digest('hex');
}

/**
 * Lê `MatrixVersions.snapshotRules` com tolerância: snapshot corrompido devolve
 * `[]` e um aviso, em vez de derrubar a varredura inteira das outras matrizes
 * (mesma política do classifier para `definition` inválida).
 */
function parseSnapshot(row, logger = LOG) {
  if (!row?.snapshotRules) return [];
  try {
    const parsed = JSON.parse(row.snapshotRules);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    logger.warn?.(`[matrices] snapshot inválido na versão ${row.version} da matriz ${row.matrix_ID ?? '?'} — 0 regras carregadas`);
    return [];
  }
}

/** Criticidade efetiva de uma entrada (override do vínculo vence a da regra). */
function effectiveCriticality(entry) {
  return entry.criticalityOverride ?? entry.criticality ?? 'MEDIUM';
}

/** `notify` efetivo (override do vínculo vence; `false` explícito conta). */
function effectiveNotify(entry) {
  return entry.notifyOverride === null || entry.notifyOverride === undefined
    ? entry.notify !== false
    : entry.notifyOverride !== false;
}

/** Minutos de cooldown efetivos (override do vínculo vence; 0 é valor válido). */
function effectiveCooldownMinutes(entry) {
  const o = entry.cooldownMinutesOverride;
  return o === null || o === undefined ? Number(entry.cooldownMinutes ?? 60) : Number(o);
}

module.exports = {
  BINDING_FIELDS,
  buildSnapshot,
  snapshotHash,
  parseSnapshot,
  compareBindings,
  effectiveCriticality,
  effectiveNotify,
  effectiveCooldownMinutes,
};
