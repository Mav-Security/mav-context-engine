'use strict';

/**
 * rule-evaluator.js — compilação e avaliação de regra, nos DOIS modos do
 * produto (ADR-0033).
 *
 * CONTRATO CENTRAL (ADR-0024, decisões 2 e 8): o avaliador recebe SEMPRE o
 * snapshot de uma `RuleVersion` publicada — nunca a linha mutável de `Rules`.
 * Editar a regra não muda o que o sistema detecta; publicar, sim.
 *
 * ══ OS DOIS MODOS (ADR-0033) ══
 *
 *   • MODO V1 — condição única `{field, operator, value}`: registry fechado de
 *     6 operadores CAIXA_ALTA, coerção `String(v).trim().toLowerCase()` e a
 *     regra transversal "campo ausente nunca casa". CONGELADO: é o formato de
 *     todo snapshot publicado antes da árvore existir, e continua sendo o das
 *     regras simples para sempre.
 *
 *   • MODO ÁRVORE — `{when: <nó>}`: dialeto por CÓPIA ADAPTADA do avaliador do
 *     Sentinel (harvest §1.5/P1 do master — cópia, nunca import). Nós `all`
 *     (AND) / `any` (OR) / `not`, folha `{field, op, value|valueField}` com
 *     `op` minúsculo, 15 operadores, comparação campo-a-campo, `(?i)` para
 *     regex ignore-case. Semântica de coerção e ausência É a da origem
 *     (case-sensitive; negativos casam ausência; presença explícita = `exists`)
 *     com as ÚNICAS correções da ADR-0033 r.3, marcadas inline.
 *
 * A validação ESTRUTURAL (assertShape) roda na ESCRITA e recusa com o caminho
 * do nó na mensagem — árvore malformada nunca chega a snapshot. Na LEITURA o
 * comportamento é o da origem: fail-soft por regra (quem consome trata o
 * throw de compile() como regra inválida individual, nunca derruba o lote).
 *
 * Este módulo depende SOMENTE de `./aggregate-matcher` (que por sua vez só
 * carrega `node:crypto`) — nada de @sap/cds, normalizador, catálogo de sistemas,
 * persistência ou rede: roda com `require` direto em unit, e é o mesmo código
 * que a varredura usa no worker. `TC-CTD-2` lê o `require.cache` depois de um
 * `require` deste arquivo e é a SEDE desta afirmação: prosa que declara
 * dependência é verificável, e esta é verificada.
 */

/** Erro tipado; `code` segue o contrato snake_case (docs/api/00_Contrato_de_Erro.md). */
function invalidDefinition(detail, reason, params, nodePath) {
  const err = new Error(`definição de regra inválida: ${detail}`);
  err.code = 'rule_definition_invalid';
  // O `detail` literal CONTINUA sendo a string de sempre: `content-packs`, o
  // gerador do manifesto e os casos do DSL a leem como texto, e trocá-la por
  // um objeto quebraria os três sem nada ficar vermelho aqui.
  err.detail = detail;
  // O que é NOVO: a razão como chave de bundle, os valores que ela interpola
  // e o caminho do nó em campo próprio. Quem traduz é a camada que conhece o
  // locale — este módulo não importa nada (TC-CTD-2 lê o require.cache e é a
  // sede dessa afirmação).
  if (reason) { err.reason = reason; }
  if (params) { err.params = params; }
  if (nodePath) { err.nodePath = nodePath; }
  return err;
}

// ═══════════════════════════════════════════════════════════════════════════
// MODO V1 — condição única (CONGELADO)
// ═══════════════════════════════════════════════════════════════════════════

/** Comparação textual canônica do modo v1: string, trim, case-insensitive. */
function norm(v) {
  return String(v).trim().toLowerCase();
}

/**
 * REGISTRY FECHADO de operadores (v1).
 *
 * REGRA TRANSVERSAL — **campo ausente nunca casa**: se o evento não traz o
 * campo (ou traz vazio), a regra não dispara, qualquer que seja o operador.
 * Vale inclusive para NE/NOT_CONTAINS. Quem quer testar presença usa `IS_SET`.
 * (No MODO ÁRVORE a semântica é outra — a da origem da cópia; ver abaixo.)
 *
 * Cada entrada: needsValue (o operador exige `value`?) e test(actual, spec).
 */
const OPERATORS = {
  EQ:           { needsValue: true,  test: (a, s) => norm(a) === s.text },
  NE:           { needsValue: true,  test: (a, s) => norm(a) !== s.text },
  CONTAINS:     { needsValue: true,  test: (a, s) => norm(a).includes(s.text) },
  NOT_CONTAINS: { needsValue: true,  test: (a, s) => !norm(a).includes(s.text) },
  IN_LIST:      { needsValue: true,  test: (a, s) => s.list.includes(norm(a)) },
  IS_SET:       { needsValue: false, test: () => true },  // presença já foi verificada
};

/** Nomes válidos do v1 — a guarda que o service e os packs consultam. */
const OPERATOR_NAMES = Object.keys(OPERATORS);

/** Normaliza `value` de IN_LIST: array direto ou JSON de array. */
function parseList(value) {
  const raw = Array.isArray(value) ? value : (() => {
    try { return JSON.parse(String(value)); }
    catch { throw invalidDefinition(`IN_LIST espera array ou JSON de array, recebido '${String(value).slice(0, 40)}'`, 'detail_in_list_not_array', { received: String(value).slice(0, 40) }); }
  })();
  if (!Array.isArray(raw) || raw.length === 0) {
    throw invalidDefinition('IN_LIST espera array não-vazio', 'detail_in_list_empty');
  }
  return raw.map(norm);
}

// ═══════════════════════════════════════════════════════════════════════════
// MODO ÁRVORE — cópia adaptada (fonte: sentinel/srv/lib/rule-evaluator.js).
// Diretiva do PROMPT: cópia, não reescrita — os únicos diffs de semântica são
// os marcados `CORREÇÃO (ADR-0033 r.3)`.
// ═══════════════════════════════════════════════════════════════════════════

const MAX_REGEX_LEN = 500;
const MAX_FIELD_NAME_LEN = 200;
const MAX_WHEN_DEPTH = 8;      // só do MCE: a origem não limita profundidade
const MAX_WHEN_NODES = 100;    // idem: o limite que governa (árvore rasa e larga)

// Operadores folha do dialeto (grafia da origem, minúscula).
const WHEN_OPS = new Set([
  'eq', 'neq', 'in', 'notIn', 'contains', 'notContains',
  'regex', 'notRegex', 'startsWith', 'endsWith', 'exists',
  'gt', 'gte', 'lt', 'lte',
]);

// Operadores que aceitam `valueField` (comparação campo-a-campo) — origem :40.
const VALUE_FIELD_SUPPORTED_OPS = new Set(['eq', 'neq', 'gt', 'gte', 'lt', 'lte']);

/**
 * FORMA DO VALOR por operador — o que cada um exige do campo "valor".
 *
 * Existem porque a projeção dizia QUAIS operadores há, e não o que cada um
 * pede. Sem isso, um construtor que esconde o valor em `exists`, pede lista em
 * `in` e teclado numérico em `gt` precisaria de uma lista própria — a terceira
 * sede que o ADR-0039 r.2 existe para impedir.
 *
 * As DUAS primeiras são consultadas pela validação, logo abaixo. `NUMERIC_OPS`
 * não é: ela DECLARA a forma que o `switch` de `evaluateLeaf` já impõe ao
 * comparar com `Number()`. Por isso ela é a que mais precisa de prova — e
 * `TC-CTD-7` a obtém pelo veredito, não pela recusa: com `value` '9', só os
 * declarados numéricos dizem que '10' é maior.
 *
 * Quem não está em nenhuma das três exige um valor de texto — **salvo** os de
 * `VALUE_FIELD_SUPPORTED_OPS`, que aceitam `valueField` no lugar do `value` e
 * compilam sem nenhum dos dois ser texto.
 */
const NO_VALUE_OPS = new Set(['exists']);
const LIST_VALUE_OPS = new Set(['in', 'notIn']);
const NUMERIC_OPS = new Set(['gt', 'gte', 'lt', 'lte']);

/**
 * Coage qualquer valor para string nas comparações textuais — origem :51-53.
 * `undefined` -> `'undefined'`, `null` -> `'null'` (as folhas de igualdade têm
 * guarda própria de ausência; ver CORREÇÃO abaixo).
 */
function coerceStr(v) {
  return String(v);
}

/**
 * Warning de avaliação — origem :219-227. Adaptação ao MCE: o destino é o
 * logger do ctx (nunca console — invariante de lint de srv/**); sem logger,
 * o registro fica só em ctx.warnings, que é o contrato que os testes leem.
 */
function _warn(ctx, msg) {
  const prefix = ctx?.ruleId ? `[rule:${ctx.ruleId}] ` : '';
  const full = `${prefix}${msg}`;
  if (ctx?.warnings && Array.isArray(ctx.warnings)) ctx.warnings.push(full);
  ctx?.logger?.warn?.(`[rule-evaluator] WARNING: ${full}`);
}

/**
 * Avalia um nó `when` do dialeto contra um objeto plano — CÓPIA da origem
 * (:69-214). O evento normalizado do MCE já é plano (12 chaves), então o
 * `flat` da origem é o próprio evento.
 *
 * @param {Object|null} node — nó ({ all | any | not | field/op/value[Field] })
 * @param {Object} flat — evento normalizado (chaves planas)
 * @param {Object} [ctx] — { ruleId?, warnings?, logger? }
 * @returns {boolean}
 */
function evaluateWhen(node, flat, ctx) {
  if (!node) return true;

  // ── Composto: all (AND) ──
  if (Array.isArray(node.all)) {
    return node.all.every(c => evaluateWhen(c, flat, ctx));
  }
  // ── Composto: any (OR) ──
  if (Array.isArray(node.any)) {
    return node.any.some(c => evaluateWhen(c, flat, ctx));
  }
  // ── Composto: not (negação) ──
  if (node.not) {
    return !evaluateWhen(node.not, flat, ctx);
  }

  return evaluateLeaf(node, flat, ctx);
}

/**
 * Avalia UMA folha `{field, op, value|valueField}` — as guardas de `field`/`op`/
 * `valueField` e o switch dos 15 operadores, que viviam DENTRO de
 * `evaluateWhen` e foram MOVIDOS para cá sem alteração de semântica.
 *
 * Existe para que `explain()` componha a MESMA folha em vez de copiar o switch:
 * um segundo comparador desgarraria na primeira correção esquecida, e o
 * diagnóstico passaria a mentir sobre o veredito (PLAN E1 §3.1). A igualdade é
 * guardada por dois casos: `TC-DSL-5` (paridade com a suíte da origem) e
 * `TC-CTD-9` (paridade `explain` × `evaluateWhen` sobre 12 definições × 6
 * eventos).
 *
 * @param {Object} node — folha ({ field, op, value } ou { field, op, valueField })
 * @param {Object} flat — evento normalizado (chaves planas)
 * @param {Object} [ctx] — { ruleId?, warnings?, logger? }
 * @returns {boolean}
 */
function evaluateLeaf(node, flat, ctx) {
  const field = node.field;
  const op = node.op;
  const value = node.value;

  // Guarda: sem field/op, retorna false (folha precisa dos dois)
  if (!field || !op) {
    _warn(ctx, `missing field or op in node: ${JSON.stringify(node).slice(0, 200)}`);
    return false;
  }

  // Guarda: tamanho do field name
  if (field.length > MAX_FIELD_NAME_LEN) {
    _warn(ctx, `field name too long (${field.length} > ${MAX_FIELD_NAME_LEN}): ${field.slice(0, 50)}...`);
    return false;
  }

  const v = flat[field];

  // ── Resolução de `valueField` (comparação campo-a-campo) ──
  const valueField = node.valueField;
  const usesValueField = valueField !== undefined && valueField !== null;
  let cmpValue = value;
  if (usesValueField) {
    if (typeof valueField !== 'string' || valueField.length === 0) {
      _warn(ctx, `valueField must be a non-empty string: ${JSON.stringify(valueField).slice(0, 50)}`);
      return false;
    }
    if (valueField.length > MAX_FIELD_NAME_LEN) {
      _warn(ctx, `valueField name too long (${valueField.length} > ${MAX_FIELD_NAME_LEN}): ${valueField.slice(0, 50)}...`);
      return false;
    }
    if (!VALUE_FIELD_SUPPORTED_OPS.has(op)) {
      _warn(ctx, `operator '${op}' does not support 'valueField' (allowed: ${[...VALUE_FIELD_SUPPORTED_OPS].join(', ')})`);
      return false;
    }
    cmpValue = flat[valueField];
  }

  switch (op) {
    case 'eq':
      // CORREÇÃO (ADR-0033 r.3): campo ausente não casa em igualdade — na
      // origem, coerceStr(undefined) === 'undefined' fazia value:"undefined"
      // casar campo ausente (defeito nº 5 do levantamento). A guarda de
      // valueField da origem (:126) fica coberta pelo mesmo predicado.
      if (v == null || cmpValue == null) return false;
      return coerceStr(v) === coerceStr(cmpValue);

    case 'neq':
      // CORREÇÃO (ADR-0033 r.3): idem — desigualdade com campo ausente não casa.
      if (v == null || cmpValue == null) return false;
      return coerceStr(v) !== coerceStr(cmpValue);

    case 'in':
      if (!Array.isArray(value)) {
        _warn(ctx, `'in' operator requires array value, got ${typeof value}`);
        return false;
      }
      return value.some(item => coerceStr(item) === coerceStr(v));

    case 'notIn':
      if (!Array.isArray(value)) return true;
      return !value.some(item => coerceStr(item) === coerceStr(v));

    case 'contains':
      return v != null && coerceStr(v).includes(coerceStr(value));

    case 'notContains':
      return v == null || !coerceStr(v).includes(coerceStr(value));

    case 'regex': {
      let pattern = coerceStr(value);
      if (pattern.length > MAX_REGEX_LEN) {
        _warn(ctx, `regex pattern too long (${pattern.length} > ${MAX_REGEX_LEN})`);
        return false;
      }
      let flags = '';
      if (pattern.startsWith('(?i)')) {
        flags = 'i';
        pattern = pattern.slice(4);
      }
      try {
        return new RegExp(pattern, flags).test(coerceStr(v == null ? '' : v));
      } catch (e) {
        _warn(ctx, `invalid regex '${pattern}': ${e.message}`);
        return false;
      }
    }

    case 'notRegex': {
      let pattern = coerceStr(value);
      if (pattern.length > MAX_REGEX_LEN) {
        _warn(ctx, `regex pattern too long (${pattern.length} > ${MAX_REGEX_LEN})`);
        return false;
      }
      let flags = '';
      if (pattern.startsWith('(?i)')) {
        flags = 'i';
        pattern = pattern.slice(4);
      }
      try {
        return !new RegExp(pattern, flags).test(coerceStr(v == null ? '' : v));
      } catch (e) {
        _warn(ctx, `invalid regex '${pattern}': ${e.message}`);
        return false;
      }
    }

    case 'startsWith':
      return v != null && coerceStr(v).startsWith(coerceStr(value));

    case 'endsWith':
      return v != null && coerceStr(v).endsWith(coerceStr(value));

    case 'exists':
      // true quando existe, não é nulo e não é vazio (após trim)
      return v !== undefined && v !== null && String(v).trim() !== '';

    case 'gt':
      return Number(v) > Number(cmpValue);

    case 'gte':
      return Number(v) >= Number(cmpValue);

    case 'lt':
      return Number(v) < Number(cmpValue);

    case 'lte':
      return Number(v) <= Number(cmpValue);

    default:
      _warn(ctx, `unknown operator '${op}'`);
      return false;
  }
}

/**
 * Validação ESTRUTURAL da árvore — só do MCE (ADR-0033 r.3): roda na ESCRITA,
 * antes de qualquer folha ser avaliada, e recusa nomeando o caminho do nó.
 * O que ela recusa é exatamente o que a origem aceitaria em silêncio (nó
 * inerte, ambiguidade de composição, operador desconhecido, regex quebrada,
 * árvore sem limite); o veredito de árvore VÁLIDA não muda.
 *
 * @param {*} node    nó a validar
 * @param {string} path   caminho legível (ex.: 'when.all[1].not')
 * @param {number} depth  profundidade corrente (raiz = 1)
 * @param {{nodes: number, knownKeys?: Set<string>}} state  contador compartilhado
 *   da árvore + vocabulário (opcional, mesma dependência-invertida do
 *   `assertAggregateShape`: quem tem o catálogo em mãos passa a lista)
 */
/**
 * `opts.knownKeys` → `Set`, ou `null` quando não foi passado. Lista vazia conta
 * como ausência: um catálogo que ainda não carregou não pode reprovar tudo.
 */
function vocabularioDe(opts) {
  return (Array.isArray(opts?.knownKeys) && opts.knownKeys.length) ? new Set(opts.knownKeys) : null;
}

function assertShape(node, path, depth, state) {
  state.nodes += 1;
  if (state.nodes > MAX_WHEN_NODES) {
    throw invalidDefinition(`${path}: árvore excede MAX_WHEN_NODES (${MAX_WHEN_NODES})`, 'detail_when_nodes_exceeded', { max: MAX_WHEN_NODES }, path);
  }
  if (depth > MAX_WHEN_DEPTH) {
    throw invalidDefinition(`${path}: profundidade excede MAX_WHEN_DEPTH (${MAX_WHEN_DEPTH})`, 'detail_when_depth_exceeded', { max: MAX_WHEN_DEPTH }, path);
  }
  if (node === null || node === undefined) {
    throw invalidDefinition(`${path}: nó nulo`, 'detail_when_node_null', {}, path);
  }
  if (typeof node !== 'object' || Array.isArray(node)) {
    throw invalidDefinition(`${path}: esperado objeto`, 'detail_when_node_not_object', {}, path);
  }

  const composicoes = ['all', 'any', 'not'].filter((k) => node[k] !== undefined);
  const ehFolha = node.field !== undefined || node.op !== undefined;

  if (composicoes.length > 1) {
    throw invalidDefinition(`${path}: exatamente uma composição por nó (encontradas: ${composicoes.join('+')})`, 'detail_when_multiple_compositions', { found: composicoes.join('+') }, path);
  }
  if (composicoes.length === 1 && ehFolha) {
    throw invalidDefinition(`${path}: composição e folha no mesmo nó`, 'detail_when_composition_and_leaf', {}, path);
  }
  if (composicoes.length === 0 && !ehFolha) {
    throw invalidDefinition(`${path}: nem composição (all/any/not) nem folha (field/op)`, 'detail_when_neither_composition_nor_leaf', {}, path);
  }

  if (composicoes.length === 1) {
    const k = composicoes[0];
    if (k === 'not') {
      assertShape(node.not, `${path}.not`, depth + 1, state);
      return;
    }
    if (!Array.isArray(node[k])) {
      throw invalidDefinition(`${path}.${k}: espera array`, 'detail_when_composition_not_array', {}, `${path}.${k}`);
    }
    if (node[k].length === 0) {
      throw invalidDefinition(`${path}.${k}: array vazio`, 'detail_when_composition_empty', {}, `${path}.${k}`);
    }
    node[k].forEach((filho, i) => assertShape(filho, `${path}.${k}[${i}]`, depth + 1, state));
    return;
  }

  // ── Folha ──
  const { field, op, value, valueField } = node;
  if (typeof field !== 'string' || !field.trim()) {
    throw invalidDefinition(`${path}: 'field' é obrigatório`, 'detail_when_field_required', {}, path);
  }
  if (field.length > MAX_FIELD_NAME_LEN) {
    throw invalidDefinition(`${path}: 'field' excede ${MAX_FIELD_NAME_LEN} caracteres`, 'detail_when_field_too_long', { max: MAX_FIELD_NAME_LEN }, path);
  }
  // PERTENCIMENTO AO VOCABULÁRIO (ADR-0034), na FOLHA — não só no `groupBy`.
  // `field` é resolvido por lookup PLANO no evento normalizado: chave que não
  // existe no vocabulário nunca casa nada, em nenhum evento. Sem esta recusa a
  // regra é aceita, publicada, avaliada a cada evento e **cala para sempre** —
  // um alarme que nunca toca, que é o modo de falha mais caro de um produto de
  // detecção. Vale sobretudo para regra PORTADA de outro motor, onde um `field`
  // do vocabulário de origem esquecido na tradução tem exatamente esse desfecho.
  if (state.knownKeys && !state.knownKeys.has(field)) {
    throw invalidDefinition(`${path}: '${field}' não existe no vocabulário avaliável`, 'detail_field_not_in_vocabulary', { field: field }, path);
  }
  if (typeof op !== 'string' || !WHEN_OPS.has(op)) {
    throw invalidDefinition(`${path}: operador '${op}' fora do dialeto (aceitos: ${[...WHEN_OPS].join(', ')})`, 'detail_when_operator_unknown', { op: op, accepted: [...WHEN_OPS].join(', ') }, path);
  }
  const temValue = value !== undefined && value !== null;
  const temValueField = valueField !== undefined && valueField !== null;
  if (temValue && temValueField) {
    throw invalidDefinition(`${path}: 'value' e 'valueField' no mesmo nó — escolha um`, 'detail_definition_value_and_value_field', {}, path);
  }
  if (temValueField) {
    if (typeof valueField !== 'string' || !valueField.trim()) {
      throw invalidDefinition(`${path}: 'valueField' deve ser string não-vazia`, 'detail_definition_value_field_not_string', {}, path);
    }
    if (valueField.length > MAX_FIELD_NAME_LEN) {
      throw invalidDefinition(`${path}: 'valueField' excede ${MAX_FIELD_NAME_LEN} caracteres`, 'detail_definition_value_field_too_long', { max: MAX_FIELD_NAME_LEN }, path);
    }
    if (!VALUE_FIELD_SUPPORTED_OPS.has(op)) {
      throw invalidDefinition(`${path}: operador '${op}' não suporta 'valueField' (aceitos: ${[...VALUE_FIELD_SUPPORTED_OPS].join(', ')})`, 'detail_definition_value_field_operator_unsupported', { op: op, accepted: [...VALUE_FIELD_SUPPORTED_OPS].join(', ') }, path);
    }
    // O OUTRO lado da comparação campo-a-campo também é uma chave do evento:
    // esquecê-lo no gate deixaria metade da folha sem vocabulário conferido, e
    // `campo == inexistente` nunca casa — a mesma falha silenciosa.
    if (state.knownKeys && !state.knownKeys.has(valueField)) {
      throw invalidDefinition(`${path}: 'valueField' '${valueField}' não existe no vocabulário avaliável`, 'detail_definition_value_field_unknown', { field: valueField }, path);
    }
  } else if (!NO_VALUE_OPS.has(op) && !temValue) {
    throw invalidDefinition(`${path}: operador '${op}' exige 'value' (ou 'valueField', quando suportado)`, 'detail_definition_value_required', { op: op }, path);
  }
  if (LIST_VALUE_OPS.has(op)) {
    if (!Array.isArray(value) || value.length === 0) {
      throw invalidDefinition(`${path}: operador '${op}' exige 'value' como array não-vazio`, 'detail_definition_value_not_array', { op: op }, path);
    }
  }
  if (op === 'regex' || op === 'notRegex') {
    let pattern = coerceStr(value);
    if (pattern.length > MAX_REGEX_LEN) {
      throw invalidDefinition(`${path}: padrão regex excede ${MAX_REGEX_LEN} caracteres`, 'detail_definition_regex_too_long', { max: MAX_REGEX_LEN }, path);
    }
    let flags = '';
    if (pattern.startsWith('(?i)')) { flags = 'i'; pattern = pattern.slice(4); }
    try { new RegExp(pattern, flags); }
    catch (e) { throw invalidDefinition(`${path}: regex inválida (${e.message})`, 'detail_definition_regex_invalid', { reason: e.message }, path); }
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// MODO AGREGAÇÃO — validação estrutural do bloco (ADR-0035)
// ═══════════════════════════════════════════════════════════════════════════

const {
  parseWindow, MAX_WINDOW_MINUTES, THRESHOLD_OPS, AGGREGATE_METRICS,
} = require('./aggregate-matcher');

/**
 * Validação ESTRUTURAL do bloco `aggregate`, na ESCRITA (ADR-0035 r.2).
 *
 * Recusa nomeando o campo — e recusa é a única saída: o que a origem fazia era
 * corrigir em silêncio (operador de limiar desconhecido virava `gte`), que
 * transforma "exatamente N" em "N ou mais" sem ninguém saber. Bloco que chega
 * aqui errado nunca vira snapshot publicado.
 *
 * `opts.knownKeys` (lista de chaves do vocabulário catalogado) é OPCIONAL por
 * dependência: este módulo não pode importar o catálogo (o catálogo depende do
 * normalizador, que não depende do motor — inverter criaria ciclo). Quem tem o
 * catálogo em mãos passa a lista e ganha a validação de pertencimento; sem ela,
 * a validação estrutural roda igual e o pertencimento é conferido no call site.
 *
 * @param {object} def   definição já parseada, com `def.aggregate`
 * @param {{knownKeys?: string[]}} [opts]
 */
function assertAggregateShape(def, opts = {}) {
  const agg = def.aggregate;
  if (!agg || typeof agg !== 'object' || Array.isArray(agg)) {
    throw invalidDefinition("'aggregate' esperado objeto", 'detail_aggregate_not_object');
  }
  // Regra de agregação SEM `when` nunca conta nada — na origem isso era silêncio
  // total (a regra existia, publicava e jamais disparava). Aqui é recusa.
  if (def.when === undefined) {
    throw invalidDefinition("regra de agregação exige 'when' — sem ele nenhum evento é contado", 'detail_aggregate_when_required');
  }
  if (def.field !== undefined || def.operator !== undefined) {
    throw invalidDefinition("'aggregate' e 'field'/'operator' no mesmo snapshot — um modo por definição", 'detail_aggregate_mode_conflict');
  }

  if (parseWindow(agg.window) === null) {
    throw invalidDefinition(`aggregate.window: esperado '<n>m' ou '<n>h' com teto de ${MAX_WINDOW_MINUTES} minutos, recebido ${JSON.stringify(agg.window)}`, 'detail_aggregate_window_invalid', { max: MAX_WINDOW_MINUTES, received: JSON.stringify(agg.window) }, 'aggregate.window');
  }

  if (!Array.isArray(agg.groupBy) || agg.groupBy.length === 0) {
    throw invalidDefinition("aggregate.groupBy: esperado array não-vazio de chaves do vocabulário", 'detail_aggregate_group_by_not_array', {}, 'aggregate.groupBy');
  }
  const conhecidas = vocabularioDe(opts);
  agg.groupBy.forEach((chave, i) => {
    if (typeof chave !== 'string' || !chave.trim()) {
      throw invalidDefinition(`aggregate.groupBy[${i}]: esperado chave não-vazia`, 'detail_aggregate_group_by_key_empty', {}, `aggregate.groupBy[${i}]`);
    }
    if (chave.includes('.')) {
      throw invalidDefinition(`aggregate.groupBy[${i}]: '${chave}' tem ponto — o vocabulário é de chaves planas`, 'detail_aggregate_key_dotted', { field: chave }, `aggregate.groupBy[${i}]`);
    }
    if (conhecidas && !conhecidas.has(chave)) {
      throw invalidDefinition(`aggregate.groupBy[${i}]: '${chave}' não existe no vocabulário avaliável`, 'detail_field_not_in_vocabulary', { field: chave }, `aggregate.groupBy[${i}]`);
    }
  });

  const metric = agg.metric ?? 'count';
  if (!AGGREGATE_METRICS.includes(metric)) {
    throw invalidDefinition(`aggregate.metric: '${metric}' fora do conjunto (aceitos: ${AGGREGATE_METRICS.join(', ')})`, 'detail_aggregate_metric_unknown', { metric: metric, accepted: AGGREGATE_METRICS.join(', ') }, 'aggregate.metric');
  }
  if (metric === 'distinctCount') {
    const campo = agg.distinctField;
    if (typeof campo !== 'string' || !campo.trim()) {
      throw invalidDefinition("aggregate.distinctField: obrigatório quando metric é 'distinctCount'", 'detail_aggregate_distinct_field_required', {}, 'aggregate.distinctField');
    }
    if (agg.groupBy.includes(campo)) {
      throw invalidDefinition(`aggregate.distinctField: '${campo}' também está no groupBy — contar distintos do que já agrupa dá sempre 1`, 'detail_aggregate_distinct_field_in_group_by', { field: campo }, 'aggregate.distinctField');
    }
    if (conhecidas && !conhecidas.has(campo)) {
      throw invalidDefinition(`aggregate.distinctField: '${campo}' não existe no vocabulário avaliável`, 'detail_field_not_in_vocabulary', { field: campo }, 'aggregate.distinctField');
    }
  } else if (agg.distinctField !== undefined) {
    throw invalidDefinition("aggregate.distinctField: só faz sentido com metric 'distinctCount'", 'detail_aggregate_distinct_field_not_applicable', {}, 'aggregate.distinctField');
  }

  const th = agg.threshold;
  if (!th || typeof th !== 'object' || Array.isArray(th)) {
    throw invalidDefinition("aggregate.threshold: esperado objeto { op, value }", 'detail_aggregate_threshold_not_object', {}, 'aggregate.threshold');
  }
  if (!THRESHOLD_OPS.includes(th.op)) {
    throw invalidDefinition(`aggregate.threshold.op: '${th.op}' fora do conjunto (aceitos: ${THRESHOLD_OPS.join(', ')})`, 'detail_aggregate_threshold_op_unknown', { op: th.op, accepted: THRESHOLD_OPS.join(', ') }, 'aggregate.threshold.op');
  }
  if (!Number.isInteger(th.value) || th.value <= 0) {
    throw invalidDefinition(`aggregate.threshold.value: esperado inteiro positivo, recebido ${JSON.stringify(th.value)}`, 'detail_aggregate_threshold_value_invalid', { received: JSON.stringify(th.value) }, 'aggregate.threshold.value');
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// COMPILAÇÃO — um ponto de entrada, três modos
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Compila um snapshot em um predicado reutilizável.
 * Falha ALTO (throw) em definição inválida — nunca avalia "meio certo".
 *
 * Modo v1 (`{field, operator, value}`): caminho congelado, idêntico desde a F2.
 * Modo árvore (`{when: <nó>}`): assertShape + evaluateWhen da cópia; `field`/
 * `operator` do predicado saem `null` (consumidores tratam — R7 do PLAN).
 * Modo agregação (`{when, aggregate}`, ADR-0035): o `test` responde "este
 * evento é MATERIAL para a contagem?" — quem conta e quem dispara é o
 * classificador, com estado persistido e arbitragem no banco.
 *
 * `kind` no retorno distingue os modos para o chamador (`'event'|'aggregate'`).
 *
 * O modo v1 continua congelado na SEMÂNTICA — nenhum operador novo, nenhuma
 * composição — e ganhou a mesma conferência de vocabulário dos outros dois: uma
 * chave fora do vocabulário avaliável nunca casa nada, e recusá-la só na árvore
 * deixava a regra discreta instalar muda.
 *
 * @param {object|string} definition  snapshot (objeto ou JSON)
 * @param {{knownKeys?: string[]}} [opts]  vocabulário avaliável; quando vem,
 *   recusa chave desconhecida nos TRÊS modos — a folha da árvore, o `groupBy`/
 *   `distinctField` da agregação e o `field` do v1
 * @returns {{ kind: string, test: (event: object) => boolean, field: string|null, operator: string|null, aggregate?: object }}
 */
function compile(definition, opts = {}) {
  let def = definition;
  if (typeof def === 'string') {
    try { def = JSON.parse(def); }
    catch { throw invalidDefinition('JSON malformado', 'detail_definition_json_malformed'); }
  }
  if (!def || typeof def !== 'object' || Array.isArray(def)) {
    throw invalidDefinition('esperado objeto', 'detail_definition_not_object');
  }

  // ── MODO AGREGAÇÃO (ADR-0035) ──
  // ANTES do modo árvore, de propósito: uma definição com `aggregate` TEM `when`
  // também, e cair no branch da árvore faria o bloco ser ignorado em silêncio —
  // a regra de "10 em 10 minutos" alarmaria a cada evento.
  if (def.aggregate !== undefined) {
    assertAggregateShape(def, opts);
    assertShape(def.when, 'when', 1, { nodes: 0, knownKeys: vocabularioDe(opts) });
    const when = def.when;
    const aggregate = {
      window: def.aggregate.window,
      groupBy: [...def.aggregate.groupBy],
      metric: def.aggregate.metric ?? 'count',
      threshold: { op: def.aggregate.threshold.op, value: def.aggregate.threshold.value },
      ...(def.aggregate.distinctField ? { distinctField: def.aggregate.distinctField } : {}),
    };
    return {
      kind: 'aggregate',
      field: null,
      operator: null,
      aggregate,
      // "Material" para a contagem — NÃO é o veredito de disparo.
      test(event) {
        if (!event || typeof event !== 'object') return false;
        return evaluateWhen(when, event);
      },
    };
  }

  // ── MODO ÁRVORE (ADR-0033) ──
  if (def.when !== undefined) {
    if (def.field !== undefined || def.operator !== undefined) {
      throw invalidDefinition("'when' e 'field'/'operator' no mesmo snapshot — um modo por definição", 'detail_definition_when_with_field_operator');
    }
    assertShape(def.when, 'when', 1, { nodes: 0, knownKeys: vocabularioDe(opts) });
    const when = def.when;
    return {
      kind: 'event',
      field: null,
      operator: null,
      test(event) {
        if (!event || typeof event !== 'object') return false;
        return evaluateWhen(when, event);
      },
    };
  }

  // ── MODO V1 (congelado) ──
  const { field, operator, value } = def;
  if (!field || typeof field !== 'string' || !field.trim()) {
    throw invalidDefinition("'field' é obrigatório", 'detail_definition_field_required');
  }
  // A MESMA recusa da folha da árvore (`assertShape`): chave que não existe no
  // vocabulário nunca casa, e a regra v1 instalaria muda. Só com `knownKeys` —
  // a classificação compila o snapshot sem vocabulário, e não muda.
  const conhecidasV1 = vocabularioDe(opts);
  if (conhecidasV1 && !conhecidasV1.has(field)) {
    throw invalidDefinition(`'${field}' não existe no vocabulário avaliável`, 'detail_field_not_in_vocabulary', { field: field });
  }
  if (!Object.prototype.hasOwnProperty.call(OPERATORS, operator)) {
    throw invalidDefinition(`operador '${operator}' fora do registry (aceitos: ${OPERATOR_NAMES.join(', ')})`, 'detail_definition_operator_unknown', { op: String(operator), accepted: OPERATOR_NAMES.join(', ') });
  }

  const op = OPERATORS[operator];
  const spec = {};
  if (op.needsValue) {
    if (value === undefined || value === null || String(value).trim() === '') {
      throw invalidDefinition(`operador '${operator}' exige 'value'`, 'detail_definition_operator_needs_value', { op: operator });
    }
    if (operator === 'IN_LIST') spec.list = parseList(value);
    else spec.text = norm(value);
  }

  const key = field.trim();
  return {
    kind: "event",
    field: key,
    operator,
    test(event) {
      if (!event || typeof event !== 'object') return false;
      const actual = event[key];
      // Campo ausente/vazio nunca casa (regra transversal do v1).
      if (actual === undefined || actual === null || String(actual).trim() === '') return false;
      return op.test(actual, spec);
    },
  };
}

/**
 * Avalia um snapshot contra uma coleção de eventos normalizados.
 * Função PURA: não persiste nada (o dry-run do serviço depende disso).
 *
 * @param {object|string} definition
 * @param {Array<object>} events        eventos normalizados (objetos planos)
 * @param {{maxSample?: number}} [opts]
 * @returns {{ evaluated: number, matched: number, sample: Array<object> }}
 */
function evaluate(definition, events, opts) {
  const { maxSample = 20 } = opts || {};
  const predicate = compile(definition);
  const list = Array.isArray(events) ? events : [];
  const sample = [];
  let matched = 0;

  for (const event of list) {
    if (!predicate.test(event)) continue;
    matched++;
    if (sample.length < maxSample) sample.push(event);
  }

  return { evaluated: list.length, matched, sample };
}

// ═══════════════════════════════════════════════════════════════════════════
// CONTRATO SERVIDO — diagnóstico por nó e capacidades da linguagem (E1)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Diagnóstico por nó: percorre a árvore com a MESMA folha do avaliador
 * (`evaluateLeaf`) e devolve, por nó, o caminho, o tipo, a presença das chaves
 * lidas e o resultado parcial. O `result` da raiz é, por construção, o de
 * `evaluateWhen` — TC-CTD-9 prova sobre 12 definições × 6 eventos.
 *
 * NUNCA devolve valores do evento. Nem `value`, nem `actual`, nem o conteúdo de
 * `flat[...]`: o catálogo declara quais chaves são dado pessoal (ADR-0034), e
 * quem decide mostrar um valor é a aplicação, com essa declaração em mãos. Um
 * diagnóstico que vaza valor por padrão transforma a tela de autoria numa
 * janela para o dado do tenant.
 *
 * Percorre TODOS os filhos, sem o curto-circuito de `every`/`some`: o ramo que
 * a avaliação pularia é justamente o que o autor precisa ver para entender por
 * que a regra não casou. A álgebra não muda — `every`/`some` sobre a lista
 * completa dá o mesmo resultado na raiz.
 *
 * Os nós saem em pós-ordem (filhos antes do pai), então o ÚLTIMO é a raiz
 * `when`. Quem quiser a ordem de leitura inverte; quem quiser o veredito lê
 * `result` no retorno.
 *
 * @param {object|string} definition  snapshot em modo árvore ou agregação
 * @param {object} event  evento normalizado (chaves planas)
 * @param {{knownKeys?: string[]}} [opts]  o mesmo `opts` de `compile`
 * @returns {{ kind: string, result: boolean, nodes: Array<object> }}
 *   nó = { path, nodeType: 'all'|'any'|'not'|'leaf', result,
 *          field?, op?, present?, valueField?, valueFieldPresent? }
 */
function explain(definition, event, opts = {}) {
  // Compila ANTES de caminhar: definição inválida é recusada nomeando o nó,
  // com a mesma mensagem das portas de escrita — nunca um diagnóstico parcial
  // sobre uma árvore que o motor recusaria.
  const predicate = compile(definition, opts);
  if (predicate.field !== null) {
    throw invalidDefinition("explain: só o modo árvore/agregação tem nós — regra simples é condição única", 'detail_explain_simple_rule_no_nodes');
  }

  let def = definition;
  if (typeof def === 'string') def = JSON.parse(def);   // compile já provou que parseia

  const flat = event && typeof event === 'object' ? event : {};
  const presente = (k) => flat[k] !== undefined && flat[k] !== null;
  const nodes = [];

  const walk = (node, path) => {
    if (Array.isArray(node.all)) {
      const filhos = node.all.map((c, i) => walk(c, `${path}.all[${i}]`));
      const result = filhos.every(Boolean);
      nodes.push({ path, nodeType: 'all', result });
      return result;
    }
    if (Array.isArray(node.any)) {
      const filhos = node.any.map((c, i) => walk(c, `${path}.any[${i}]`));
      const result = filhos.some(Boolean);
      nodes.push({ path, nodeType: 'any', result });
      return result;
    }
    if (node.not) {
      const result = !walk(node.not, `${path}.not`);
      nodes.push({ path, nodeType: 'not', result });
      return result;
    }
    // `ctx` vazio de propósito: o diagnóstico não polui o `warnings` de quem
    // chamou, e a folha malformada já foi recusada por `compile`.
    const result = evaluateLeaf(node, flat, {});
    const entry = {
      path, nodeType: 'leaf', field: node.field, op: node.op,
      present: presente(node.field), result,
    };
    if (node.valueField !== undefined && node.valueField !== null) {
      entry.valueField = node.valueField;
      entry.valueFieldPresent = presente(node.valueField);
    }
    nodes.push(entry);
    return result;
  };

  const result = walk(def.when, 'when');
  return { kind: predicate.kind, result, nodes };
}

/**
 * Projeção das capacidades da linguagem — a SEDE é este módulo (e o
 * `aggregate-matcher`, para a agregação): o serviço serve, a tela consome,
 * ninguém mantém cópia. Um app com lista própria de operadores desgarra na
 * primeira entrega que acrescenta um (ADR-0039 r.2); `TC-CTD-7` confere campo a
 * campo contra as constantes, e `M-CTD-2` prova que a conferência discrimina.
 *
 * Plano de propósito — listas e inteiros, sem aninhamento: vira `type` OData
 * simples, sem `$expand` e sem estrutura que a tela teria de percorrer.
 *
 * @returns {{v1Operators: string[], treeOperators: string[], valueFieldOperators: string[],
 *   noValueOperators: string[], listValueOperators: string[], numericOperators: string[],
 *   maxDepth: number, maxNodes: number, maxRegexLength: number, maxFieldNameLength: number,
 *   regexIgnoreCasePrefix: string, aggregateMetrics: string[], thresholdOperators: string[],
 *   windowUnits: string[], maxWindowMinutes: number}}
 */
function dslCapabilities() {
  return {
    v1Operators: [...OPERATOR_NAMES],
    treeOperators: [...WHEN_OPS],
    valueFieldOperators: [...VALUE_FIELD_SUPPORTED_OPS],
    // Forma do valor, nos DOIS dialetos. O v1 declara a exigência por operador
    // (`needsValue`), a árvore pelas sedes acima — e a projeção junta os dois,
    // porque a tela oferece um campo só e não conhece dialeto.
    noValueOperators: [...OPERATOR_NAMES.filter((n) => !OPERATORS[n].needsValue), ...NO_VALUE_OPS],
    // `IN_LIST` é a sede v1 da lista: o único operador do registry cujo `test`
    // consome `s.list`. Operador de lista novo no v1 entra NESTA linha.
    listValueOperators: ['IN_LIST', ...LIST_VALUE_OPS],
    numericOperators: [...NUMERIC_OPS],
    maxDepth: MAX_WHEN_DEPTH,
    maxNodes: MAX_WHEN_NODES,
    maxRegexLength: MAX_REGEX_LEN,
    maxFieldNameLength: MAX_FIELD_NAME_LEN,
    regexIgnoreCasePrefix: '(?i)',
    aggregateMetrics: [...AGGREGATE_METRICS],
    thresholdOperators: [...THRESHOLD_OPS],
    windowUnits: ['m', 'h'],
    maxWindowMinutes: MAX_WINDOW_MINUTES,
  };
}

module.exports = { OPERATOR_NAMES, compile, evaluate, invalidDefinition,
  // Modo árvore (ADR-0033) — consumidores: testes de paridade e catálogo.
  evaluateWhen, WHEN_OPS, VALUE_FIELD_SUPPORTED_OPS,
  MAX_WHEN_DEPTH, MAX_WHEN_NODES,
  // Contrato servido (E1) — consumidor: srv/service.js.
  // `evaluateLeaf` NÃO é exportada: é detalhe interno da composição, e quem
  // precisa de uma folha usa `compile().test` ou `explain`.
  explain, dslCapabilities,
};
