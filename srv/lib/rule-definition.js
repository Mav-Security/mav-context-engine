'use strict';

/**
 * rule-definition.js — o PONTO ÚNICO de montagem do snapshot de regra.
 *
 * Existe porque `buildDefinition` vivia DUPLICADO, palavra por palavra, em
 * `srv/service.js` (publishRule/upsert) e `srv/lib/pack-sync.js` — e com a
 * árvore da ADR-0033 uma cópia atualizada e outra esquecida fariam a regra
 * publicada pelo pack perder o `when` em silêncio. Um corpo, dois consumidores.
 *
 * ══ CONTRATOS QUE ESTE ARQUIVO CARREGA ══
 *
 *   • MODO V1 — regra simples produz o JSON com ESTA ordem de chaves, byte a
 *     byte igual ao publicado desde a F2: {field, operator, value, criticality,
 *     cooldownMinutes, notify, connectorType?, sources}. Mudar a ordem mudaria
 *     a string do snapshot e, com ela, o `snapshotHash` de TODA matriz
 *     republicada — poluição de trilha sem mudança real (TC-DSL-12 e a mutação
 *     M-DSL-5 guardam isso).
 *
 *   • MODO ÁRVORE — `when` presente ⇒ as chaves planas NÃO são emitidas
 *     (ADR-0033 r.2: um modo por definição; snapshot com os dois é rejeitado
 *     pela compilação). O shape: {when, criticality, cooldownMinutes, notify,
 *     connectorType?, sources}.
 *
 *   • `connectorType` — a afinidade de conector da regra (de que tipo de fonte
 *     ela trata) é CONTEÚDO e por isso viaja na versão publicada. É emitida
 *     SOMENTE quando a regra tem valor: regra sem tipo produz a string que já
 *     produzia, byte a byte, e o hash de toda matriz republicada sem mudança
 *     real continua igual. Emitir `connectorType: null` quebraria isso.
 *
 *   • `suppressionKeyFields` — a chave de supressão por atributos (master E2)
 *     segue o MESMO regime: é conteúdo, viaja na versão e só é emitida quando a
 *     regra tem atributos escolhidos. Lista vazia é tratada como ausência AQUI
 *     de propósito — quem liga e desliga atributos por vínculo é o override em
 *     `MatrixRules`, não a versão publicada da regra.
 *
 *   • `sources` sai sempre vazio desde o ADR-0024: escopo por fonte é da
 *     MATRIZ (`MatrixSources`). O campo permanece porque `[]` já significava
 *     "todas as fontes" — mudar o shape invalidaria snapshots publicados.
 *
 * Sem @sap/cds: carregável por `require` direto em unit.
 */

const { parseKeyFields } = require('./suppression');

/**
 * Lê a coluna `Rules.definition` (string JSON ou objeto) e devolve o nó `when`,
 * ou `null` quando a coluna está vazia/sem `when`. NÃO valida a árvore — quem
 * valida é `compile()`/`assertShape` (rule-evaluator), nos call sites de
 * escrita e publicação.
 */
function parseWhen(definition) {
  if (definition === undefined || definition === null || definition === '') return null;
  let def = definition;
  if (typeof def === 'string') {
    try { def = JSON.parse(def); }
    catch { return null; }   // coluna ilegível ⇒ trata como sem árvore (a escrita valida antes)
  }
  if (!def || typeof def !== 'object' || Array.isArray(def)) return null;
  return def.when !== undefined ? def.when : null;
}

/**
 * Lê o bloco `aggregate` da coluna (ADR-0035), ou `null` quando a regra não é
 * de agregação. Sem ele no SNAPSHOT, a regra publicada perderia o que a torna
 * uma regra de limiar e passaria a alarmar POR EVENTO — o bloco tem de viajar
 * junto com o `when`.
 */
function parseAggregate(definition) {
  if (definition === undefined || definition === null || definition === '') return null;
  let def = definition;
  if (typeof def === 'string') {
    try { def = JSON.parse(def); }
    catch { return null; }
  }
  if (!def || typeof def !== 'object' || Array.isArray(def)) return null;
  return def.aggregate !== undefined ? def.aggregate : null;
}

/** Snapshot autossuficiente que o avaliador consome (ADR-0024/ADR-0033/ADR-0035). */
function buildDefinition(rule, sourceIds = []) {
  const when = parseWhen(rule.definition);
  const chave = parseKeyFields(rule.suppressionKeyFields);
  if (when !== null) {
    const aggregate = parseAggregate(rule.definition);
    return {
      when,
      // `aggregate` só aparece quando existe: regra de árvore pura mantém o
      // shape de 5 chaves que o snapshot publicado sempre teve.
      ...(aggregate !== null ? { aggregate } : {}),
      criticality: rule.criticality,
      cooldownMinutes: rule.cooldownMinutes,
      notify: rule.notify,
      // Afinidade de conector é CONTEÚDO e viaja na versão. Só quando presente:
      // regra sem tipo publica a MESMA string de sempre (TC-DSL-12 — o hash das
      // republicações sem mudança real não pode mudar por causa de uma chave nova).
      ...(rule.connectorType ? { connectorType: rule.connectorType } : {}),
      // Chave de supressão por atributos (E2) — mesma regra da linha acima:
      // condicional, para a regra sem atributos publicar os bytes de sempre.
      ...(chave?.length ? { suppressionKeyFields: chave } : {}),
      sources: sourceIds,
    };
  }
  return {
    field: rule.field,
    operator: rule.operator,
    value: valorDoSnapshot(rule),
    criticality: rule.criticality,
    cooldownMinutes: rule.cooldownMinutes,
    notify: rule.notify,
    // Idem à forma árvore: chave condicional, nunca `connectorType: null`.
    ...(rule.connectorType ? { connectorType: rule.connectorType } : {}),
    ...(chave?.length ? { suppressionKeyFields: chave } : {}),
    sources: sourceIds,
  };
}

/**
 * `value` do snapshot v1, na forma SEMÂNTICA — lista de `IN_LIST` sai como
 * ARRAY, venha ela do catálogo (onde já é array) ou da linha do banco (onde é
 * string, porque coluna não guarda lista).
 *
 * Existe porque os dois caminhos que publicam snapshot liam fontes diferentes e
 * emitiam formas diferentes para o MESMO conteúdo: o install monta do objeto do
 * catálogo, o `publish` do pack-sync monta da linha. O resultado era um
 * `snapshotHash` de matriz que dependia de COMO o tenant chegou àquele conteúdo
 * — instalando ou sincronizando —, e não do conteúdo em si: dois tenants com a
 * mesma regra ficavam incomparáveis, e a diferença era função da data de
 * instalação, porque a v1 é história imutável e nunca é reescrita.
 *
 * A forma canônica é o array: o `value` de um `IN_LIST` É uma lista, e a string
 * é artefato de armazenamento — JSON escapado dentro de JSON no contrato
 * publicado. Os demais operadores não são tocados: o snapshot v1 deles segue
 * byte a byte o que é desde a F2 (TC-DSL-12).
 */
function valorDoSnapshot(rule) {
  if (rule.operator !== 'IN_LIST' || typeof rule.value !== 'string') return rule.value;
  try {
    const lista = JSON.parse(rule.value);
    return Array.isArray(lista) ? lista : rule.value;
  } catch {
    // Coluna ilegível não vira exceção aqui: quem valida é a escrita. Emitir o
    // que está lá preserva o comportamento anterior no caso degenerado.
    return rule.value;
  }
}

module.exports = { buildDefinition, parseWhen,};
