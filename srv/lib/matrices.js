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

const { parseKeyFields } = require('./suppression');

/** Campos do vínculo que viajam no snapshot (overrides por matriz). */
const BINDING_FIELDS = ['sortOrder', 'criticalityOverride', 'notifyOverride', 'cooldownMinutesOverride'];

/**
 * Campos do vínculo que só entram no snapshot QUANDO PRESENTES (master E2): a
 * entrada sem eles é byte a byte a de antes, e o `snapshotHash` de uma
 * republicação sem mudança real não muda por causa de chave nova — o mesmo
 * regime do `connectorType` (abaixo). `BINDING_FIELDS` continua sendo a lista
 * fechada do que é SEMPRE emitido.
 */
const OPTIONAL_BINDING_FIELDS = ['suppressionKeyFieldsOverride'];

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
 * Chave de supressão CONGELADA — pelo mesmo motivo e com a mesma tolerância da
 * afinidade acima: a política que decide quem é avisado sai da versão publicada
 * da regra, nunca da linha viva. Sem chave (ou definição ilegível) devolve `[]`,
 * que é como o resto do módulo lê "supressão sem atributos".
 */
function frozenSuppressionKeyFields(definition) {
  try {
    const d = typeof definition === 'string' ? JSON.parse(definition) : definition;
    return parseKeyFields(d && typeof d === 'object' ? d.suppressionKeyFields : null) ?? [];
  } catch {
    return [];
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
    const suppressionKeyFields = frozenSuppressionKeyFields(definition);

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
      // Chave de supressão da REGRA — conteúdo congelado na mesma `definition`
      // (E2), só quando há atributos: regra sem chave publica a entrada de sempre.
      ...(suppressionKeyFields.length ? { suppressionKeyFields } : {}),
    };
    for (const f of BINDING_FIELDS) entry[f] = b[f] ?? null;
    for (const f of OPTIONAL_BINDING_FIELDS) {
      // `'[]'` explícito vira `[]` e ENTRA (é decisão do cliente: "sem
      // atributos neste vínculo"); ausente ou ilegível fica FORA, e é isso que
      // preserva o hash das matrizes publicadas antes desta entrega.
      const v = parseKeyFields(b[f]);
      if (v !== null) entry[f] = v;
    }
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

/**
 * Chave de supressão efetiva (master E2): override do vínculo vence; `[]`
 * explícito é VALOR — significa "sem atributos neste vínculo", e não "herdar".
 * Lista vazia é o que faz o classificador usar a chave legada (`CooldownStates`).
 */
function effectiveSuppressionKeyFields(entry) {
  const o = entry.suppressionKeyFieldsOverride;
  if (Array.isArray(o)) return o;
  return Array.isArray(entry.suppressionKeyFields) ? entry.suppressionKeyFields : [];
}

/**
 * Política efetiva COM A ORIGEM de cada campo (`override` | `rule` | `default`)
 * — a única projeção que as simulações devolvem e que a tela nomeia (RF-RUL-11,
 * RF-MAT-03/04). Os valores saem das funções acima; este objeto não decide nada
 * sozinho. TC-POL-9 exige que o tipo OData `EffectivePolicy` tenha exatamente
 * estas chaves: campo de política novo entra aqui E lá, ou cai nominalmente.
 */
function effectivePolicy(entry) {
  const definido = (v) => v !== null && v !== undefined;
  const origem = (override, own) => (definido(override) ? 'override' : (definido(own) ? 'rule' : 'default'));
  return {
    criticality: effectiveCriticality(entry),
    criticalitySource: origem(entry.criticalityOverride, entry.criticality),
    notify: effectiveNotify(entry),
    notifySource: origem(entry.notifyOverride, entry.notify),
    cooldownMinutes: effectiveCooldownMinutes(entry),
    cooldownMinutesSource: origem(entry.cooldownMinutesOverride, entry.cooldownMinutes),
    suppressionKeyFields: effectiveSuppressionKeyFields(entry),
    // `Array.isArray` e não `definido`: a lista vazia do override é presença, e
    // a origem tem de dizer "override" para a tela poder mostrar "ajustado aqui".
    suppressionKeyFieldsSource: Array.isArray(entry.suppressionKeyFieldsOverride)
      ? 'override'
      : (Array.isArray(entry.suppressionKeyFields) ? 'rule' : 'default'),
  };
}

/**
 * Entradas da matriz que CASAM o evento, na ordem do snapshot — a travessia do
 * classificador (`classifyPending`) e do `dryRunMatrix`, numa sede só. Com
 * `firstMatchWins`, para na primeira entrada MATERIAL: em agregação, casar o
 * `when` consome a vez mesmo sem cruzar o limiar (A67).
 */
function matchesOf(entries, firstMatchWins, normalized) {
  const hits = [];
  for (const entry of entries) {
    if (!entry.predicate.test(normalized)) continue;
    hits.push(entry);
    if (firstMatchWins) break;
  }
  return hits;
}

module.exports = {
  BINDING_FIELDS,
  OPTIONAL_BINDING_FIELDS,
  buildSnapshot,
  snapshotHash,
  parseSnapshot,
  compareBindings,
  effectiveCriticality,
  effectiveNotify,
  effectiveCooldownMinutes,
  effectiveSuppressionKeyFields,
  effectivePolicy,
  matchesOf,
};
