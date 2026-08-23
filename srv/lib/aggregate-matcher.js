'use strict';

/**
 * aggregate-matcher.js — a aritmética da agregação por janela (ADR-0035).
 *
 * CÓPIA ADAPTADA de `sentinel/srv/lib/aggregate-matcher.js` (+ o
 * `truncateToWindow` de `record-preprocess.js`) — cópia, NUNCA import
 * cross-repo. O que a origem já pagou e este arquivo preserva: a âncora da
 * janela, a composição da chave do grupo, o tratamento de valor ausente em
 * `distinctCount`, os tetos de cardinalidade e a comparação de limiar.
 *
 * ══ O QUE MUDA NA ADAPTAÇÃO (tudo declarado) ══
 *
 *   • **A decisão de disparo NÃO vive aqui.** Na origem, `state.fired` em
 *     memória era o guard do caminho batch — e é justamente o que falha quando
 *     a janela se reparte entre lotes ou processos. Aqui o módulo só CONTA e
 *     responde "cruzou agora?"; quem decide o disparo é o classificador, por
 *     escrita condicional no banco (ADR-0035 r.5).
 *   • **Sem relógio de parede.** A origem cai em `new Date()` quando o
 *     registro não traz timestamp; aqui `occurredAt` é obrigatório por modelo,
 *     e evento sem instante é erro do chamador, não janela do agora.
 *   • **`threshold.op` sem default.** Operador desconhecido é recusado na
 *     ESCRITA (rule-evaluator); aqui `cruzaThreshold` só conhece os três — a
 *     origem caía em `gte` silencioso (defeito nº 6 do levantamento), que
 *     transforma "exatamente N" em "N ou mais" sem ninguém perceber.
 *   • **Chaves planas.** `groupBy`/`distinctField` endereçam o vocabulário
 *     catalogado (ADR-0034), não caminhos pontilhados do achatamento.
 *
 * Módulo PURO: sem `@sap/cds`, sem I/O, estado sempre por parâmetro — é o que
 * permite testá-lo com `node` direto e reusá-lo no dry-run com estado efêmero.
 */

const crypto = require('node:crypto');

/** Janela aceita: minutos ou horas. Teto de 1440 min (ADR-0035 r.1). */
const WINDOW_RE = /^(\d+)(m|h)$/;
const MAX_WINDOW_MINUTES = 1440;

/**
 * Cardinalidade de `distinctCount` — herdados da origem.
 * O aviso denuncia regra mal desenhada (campo de alta cardinalidade no
 * `distinctField`); o teto duro protege a linha: acima dele valores novos são
 * DESCARTADOS com aviso, nunca uma falha do lote.
 */
const DISTINCT_WARN = 10_000;
const DISTINCT_HARD_CAP = 1_000_000;

/** Operadores de limiar — registry fechado, sem default (ver cabeçalho). */
const THRESHOLD_OPS = Object.freeze(['gte', 'gt', 'eq']);

/** Métricas suportadas — soma/média/percentil ficam fora por ADR. */
const AGGREGATE_METRICS = Object.freeze(['count', 'distinctCount']);

/**
 * `'10m'` / `'2h'` → milissegundos. Devolve `null` para forma inválida ou
 * acima do teto — quem valida escrita transforma isso em recusa nomeada.
 * @param {string} window
 * @returns {number|null}
 */
function parseWindow(window) {
  const m = WINDOW_RE.exec(String(window ?? ''));
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isInteger(n) || n <= 0) return null;
  const minutos = m[2] === 'h' ? n * 60 : n;
  if (minutos > MAX_WINDOW_MINUTES) return null;
  return minutos * 60_000;
}

/**
 * Início da janela a que o instante pertence: `floor(ts / janela) * janela`.
 *
 * É uma função PURA do instante do evento — a mesma conta em qualquer máquina,
 * a qualquer hora que o evento seja processado (ADR-0035 r.3). Ancorada na
 * época, não em meia-noite: o alinhamento com 00:00 UTC é acidental, e só
 * acontece quando a janela divide o dia.
 *
 * @param {number|string|Date} occurredAt
 * @param {number} windowMs
 * @returns {number} epoch ms do início da janela
 */
function janelaDe(occurredAt, windowMs) {
  const ts = occurredAt instanceof Date ? occurredAt.getTime()
    : typeof occurredAt === 'number' ? occurredAt
      : new Date(occurredAt).getTime();
  if (!Number.isFinite(ts)) {
    const err = new Error(`instante do evento inválido: ${JSON.stringify(occurredAt)}`);
    err.code = 'aggregate_event_time_invalid';
    throw err;
  }
  return Math.floor(ts / windowMs) * windowMs;
}

/**
 * Chave do grupo: sha256 dos valores do `groupBy`, NA ORDEM declarada.
 * Campo ausente vira string vazia (semântica da origem) — o grupo "sem valor"
 * existe e é distinto de qualquer valor presente.
 *
 * @param {object} normalized  evento normalizado (chaves planas)
 * @param {string[]} groupBy
 * @returns {string} hex de 64 chars
 */
function chaveDoGrupo(normalized, groupBy) {
  const partes = (Array.isArray(groupBy) ? groupBy : [])
    .map((f) => (normalized?.[f] != null ? String(normalized[f]) : ''));
  return crypto.createHash('sha256').update(partes.join('|')).digest('hex');
}

/**
 * Limiar atingido? Registry fechado — operador fora dos três é erro do
 * chamador (a escrita já recusou), nunca um default silencioso.
 *
 * @param {number} valor
 * @param {{op: string, value: number}} threshold
 * @returns {boolean}
 */
function cruzaThreshold(valor, threshold) {
  const alvo = Number(threshold?.value);
  switch (threshold?.op) {
    case 'gte': return valor >= alvo;
    case 'gt': return valor > alvo;
    case 'eq': return valor === alvo;
    default: {
      const err = new Error(`operador de limiar desconhecido: ${JSON.stringify(threshold?.op)}`);
      err.code = 'aggregate_threshold_op_unknown';
      throw err;
    }
  }
}

/**
 * Contabiliza UM evento no estado do seu grupo e diz se o limiar foi cruzado
 * AGORA (nesta contabilização) — sem decidir disparo: o árbitro é o banco.
 *
 * O estado é mutado no lugar (o chamador é dono dele): `{count, distintos:Set,
 * avisouTeto}`.
 *
 * **Quem usa isto é a SIMULAÇÃO**, não a detecção: o `dryRunRule` monta um
 * estado efêmero em memória e o descarta. O classificador NÃO passa por aqui —
 * ele contabiliza direto no banco, evento a evento (`+=` para `count`,
 * compare-and-swap para o conjunto de distintos), porque é o valor persistido
 * que arbitra o limiar (ADR-0035 r.5). Não existe "flush de lote".
 *
 * @param {object} estado   estado do grupo (mutado)
 * @param {object} normalized  evento normalizado
 * @param {{metric?: string, distinctField?: string, threshold: object}} aggregate
 * @param {{logger?: object, ruleId?: string}} [ctx]
 * @returns {{contabilizou: boolean, valor: number, cruzou: boolean}}
 */
function aplicar(estado, normalized, aggregate, ctx = {}) {
  const metric = aggregate?.metric || 'count';
  const avisa = (msg) => (ctx.logger?.warn ?? (() => {}))(`[aggregate] ${msg}`);

  if (metric === 'distinctCount') {
    if (!estado.distintos) estado.distintos = new Set();
    const bruto = normalized?.[aggregate.distinctField];
    // Valor ausente/vazio NÃO conta (semântica da origem): distinguir por um
    // campo que o evento não tem não é uma distinção.
    if (bruto == null || bruto === '') {
      return { contabilizou: false, valor: estado.distintos.size, cruzou: false };
    }
    // JSON.stringify e não String(): objetos aninhados colapsariam todos em
    // '[object Object]' — um único "distinto" para realidades diferentes.
    const valorSerializado = JSON.stringify(bruto);
    if (estado.distintos.has(valorSerializado)) {
      return { contabilizou: false, valor: estado.distintos.size, cruzou: false };
    }
    if (estado.distintos.size >= DISTINCT_HARD_CAP) {
      if (!estado.avisouTeto) {
        avisa(`regra ${ctx.ruleId ?? '?'}: conjunto de distintos atingiu o teto de ${DISTINCT_HARD_CAP} — valores novos serão descartados`);
        estado.avisouTeto = true;
      }
      return { contabilizou: false, valor: estado.distintos.size, cruzou: false };
    }
    estado.distintos.add(valorSerializado);
    if (estado.distintos.size === DISTINCT_WARN + 1) {
      avisa(`regra ${ctx.ruleId ?? '?'}: mais de ${DISTINCT_WARN} valores distintos no mesmo grupo — provável campo de alta cardinalidade em distinctField`);
    }
    const valor = estado.distintos.size;
    return { contabilizou: true, valor, cruzou: cruzaThreshold(valor, aggregate.threshold) };
  }

  // metric === 'count'
  estado.count = (estado.count || 0) + 1;
  const valor = estado.count;
  return { contabilizou: true, valor, cruzou: cruzaThreshold(valor, aggregate.threshold) };
}

module.exports = {
  parseWindow,
  janelaDe,
  chaveDoGrupo,
  cruzaThreshold,
  aplicar,
  WINDOW_RE,
  MAX_WINDOW_MINUTES,
  DISTINCT_WARN,
  DISTINCT_HARD_CAP,
  THRESHOLD_OPS,
  AGGREGATE_METRICS,
};
