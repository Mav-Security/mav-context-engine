'use strict';

/**
 * rule-definition-detail.js — traduz a recusa do avaliador de regra.
 *
 * POR QUE ESTE MÓDULO EXISTE. `srv/lib/rule-evaluator.js` é declaradamente
 * SEM dependências (o JSDoc dele afirma isso e `TC-CTD-2` lê o `require.cache`
 * depois de um `require` direto para cobrar a afirmação). Ele não pode importar
 * o bundle. Então ele lança a razão como CHAVE — `err.reason` — com os valores
 * em `err.params` e o caminho do nó em `err.nodePath`, e a tradução acontece
 * aqui, na camada que conhece o locale da requisição.
 *
 * É o mesmo molde que `srv/service.js` já usa para a chave de supressão
 * (`FRAGMENTO_DA_CHAVE`), e pelo mesmo motivo: o `msg('<chave>')` **literal** é
 * o que deixa a guarda anti-órfã de `test/lib/test-messages.js` (TC-I18N-3d)
 * enxergar um emissor para cada fragmento do bundle. Um `msg(err.reason)`
 * genérico faria as 45 chaves parecerem órfãs e a suíte ficaria vermelha por um
 * motivo que não é o verdadeiro.
 *
 * O CAMINHO DO NÓ é recomposto aqui, e é obrigatório: `TC-CTD-3` cobra
 * `errorDetail.startsWith(caminho)`, `pathOf()` em `rule-describe.js` deriva o
 * `errorPath` dessa mesma string, e a ADR-0033 r.3 exige que a recusa nomeie o
 * nó. Sites sem caminho (o modo v1 e o `parseList`) saem sem prefixo — nunca
 * com um `': '` solto na frente.
 *
 * O `err.detail` em português CONTINUA existindo e não é tocado: `content-packs`
 * o reconcatena, `scripts/gen-rules-manifest.js` o grava no manifesto e os casos
 * do DSL o leem como texto. Este módulo é uma camada a MAIS, não uma troca.
 */

const { msg } = require('./errors');

/** Uma entrada por razão que o avaliador lança. A chave é literal de propósito. */
const FRAGMENTO = {
  detail_aggregate_distinct_field_in_group_by: (p, l) => msg('detail_aggregate_distinct_field_in_group_by', p, l),
  detail_aggregate_distinct_field_not_applicable: (p, l) => msg('detail_aggregate_distinct_field_not_applicable', p, l),
  detail_aggregate_distinct_field_required: (p, l) => msg('detail_aggregate_distinct_field_required', p, l),
  detail_aggregate_group_by_key_empty: (p, l) => msg('detail_aggregate_group_by_key_empty', p, l),
  detail_aggregate_group_by_not_array: (p, l) => msg('detail_aggregate_group_by_not_array', p, l),
  detail_aggregate_key_dotted: (p, l) => msg('detail_aggregate_key_dotted', p, l),
  detail_aggregate_metric_unknown: (p, l) => msg('detail_aggregate_metric_unknown', p, l),
  detail_aggregate_mode_conflict: (p, l) => msg('detail_aggregate_mode_conflict', p, l),
  detail_aggregate_not_object: (p, l) => msg('detail_aggregate_not_object', p, l),
  detail_aggregate_threshold_not_object: (p, l) => msg('detail_aggregate_threshold_not_object', p, l),
  detail_aggregate_threshold_op_unknown: (p, l) => msg('detail_aggregate_threshold_op_unknown', p, l),
  detail_aggregate_threshold_value_invalid: (p, l) => msg('detail_aggregate_threshold_value_invalid', p, l),
  detail_aggregate_when_required: (p, l) => msg('detail_aggregate_when_required', p, l),
  detail_aggregate_window_invalid: (p, l) => msg('detail_aggregate_window_invalid', p, l),
  detail_definition_field_required: (p, l) => msg('detail_definition_field_required', p, l),
  detail_definition_json_malformed: (p, l) => msg('detail_definition_json_malformed', p, l),
  detail_definition_not_object: (p, l) => msg('detail_definition_not_object', p, l),
  detail_definition_operator_needs_value: (p, l) => msg('detail_definition_operator_needs_value', p, l),
  detail_definition_operator_unknown: (p, l) => msg('detail_definition_operator_unknown', p, l),
  detail_definition_regex_invalid: (p, l) => msg('detail_definition_regex_invalid', p, l),
  detail_definition_regex_too_long: (p, l) => msg('detail_definition_regex_too_long', p, l),
  detail_definition_value_and_value_field: (p, l) => msg('detail_definition_value_and_value_field', p, l),
  detail_definition_value_field_not_string: (p, l) => msg('detail_definition_value_field_not_string', p, l),
  detail_definition_value_field_operator_unsupported: (p, l) => msg('detail_definition_value_field_operator_unsupported', p, l),
  detail_definition_value_field_too_long: (p, l) => msg('detail_definition_value_field_too_long', p, l),
  detail_definition_value_field_unknown: (p, l) => msg('detail_definition_value_field_unknown', p, l),
  detail_definition_value_not_array: (p, l) => msg('detail_definition_value_not_array', p, l),
  detail_definition_value_required: (p, l) => msg('detail_definition_value_required', p, l),
  detail_definition_when_with_field_operator: (p, l) => msg('detail_definition_when_with_field_operator', p, l),
  detail_explain_simple_rule_no_nodes: (p, l) => msg('detail_explain_simple_rule_no_nodes', p, l),
  detail_field_not_in_vocabulary: (p, l) => msg('detail_field_not_in_vocabulary', p, l),
  detail_in_list_empty: (p, l) => msg('detail_in_list_empty', p, l),
  detail_in_list_not_array: (p, l) => msg('detail_in_list_not_array', p, l),
  detail_when_composition_and_leaf: (p, l) => msg('detail_when_composition_and_leaf', p, l),
  detail_when_composition_empty: (p, l) => msg('detail_when_composition_empty', p, l),
  detail_when_composition_not_array: (p, l) => msg('detail_when_composition_not_array', p, l),
  detail_when_depth_exceeded: (p, l) => msg('detail_when_depth_exceeded', p, l),
  detail_when_field_required: (p, l) => msg('detail_when_field_required', p, l),
  detail_when_field_too_long: (p, l) => msg('detail_when_field_too_long', p, l),
  detail_when_multiple_compositions: (p, l) => msg('detail_when_multiple_compositions', p, l),
  detail_when_neither_composition_nor_leaf: (p, l) => msg('detail_when_neither_composition_nor_leaf', p, l),
  detail_when_node_not_object: (p, l) => msg('detail_when_node_not_object', p, l),
  detail_when_node_null: (p, l) => msg('detail_when_node_null', p, l),
  detail_when_nodes_exceeded: (p, l) => msg('detail_when_nodes_exceeded', p, l),
  detail_when_operator_unknown: (p, l) => msg('detail_when_operator_unknown', p, l),
};

/**
 * O `detail` da recusa no idioma do pedido, com o caminho do nó na frente.
 *
 * Erro sem razão conhecida cai no `detail` literal: é o que acontece com
 * qualquer `throw` que ainda não carregue chave, e o fallback mantém a recusa
 * informativa em vez de virar string vazia.
 *
 * @param {Error} err            o erro de `invalidDefinition`
 * @param {string} [locale]      locale explícito (o `describe` já o resolveu)
 * @returns {string}
 */
function detalheTraduzido(err, locale) {
  if (!err) { return ''; }
  const fazer = err.reason && FRAGMENTO[err.reason];
  if (!fazer) { return err.detail || err.message || ''; }
  const texto = fazer(err.params || {}, locale);
  return err.nodePath ? `${err.nodePath}: ${texto}` : texto;
}

/**
 * O fragmento de "JSON malformado" no idioma do pedido.
 *
 * O `describe` recusa o texto ANTES de chamar o avaliador, então ali não há
 * erro com razão — mas a frase é a mesma, e ter dois textos para ela era como
 * o português entrava naquele caminho.
 *
 * @param {string} [locale]
 * @returns {string}
 */
function detalheJsonMalformado(locale) {
  return msg('detail_definition_json_malformed', {}, locale);
}

module.exports = { detalheTraduzido, detalheJsonMalformado };
