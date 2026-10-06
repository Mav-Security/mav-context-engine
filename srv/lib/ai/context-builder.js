'use strict';

/**
 * context-builder.js — achado → CONTEXTO TIPADO (master §11.1: "Context
 * Builder, determinístico, SEM IA").
 *
 * Três propriedades que o resto da camada de IA depende:
 *
 *   1. **Determinismo.** Mesmo achado + mesma evidência ⇒ MESMO objeto e MESMO
 *      `contextHash`, sempre. É o hash que faz o cache do ADR-0011 r.6 ser
 *      auto-invalidante: evidência mudou ⇒ hash muda ⇒ miss natural, sem TTL
 *      nem flag. Por isso a serialização é canônica (chaves ordenadas
 *      recursivamente) e nada de `Date.now()`/aleatório entra no objeto.
 *
 *   2. **Allowlist estrutural.** Do payload normalizado entram SÓ as chaves do
 *      catálogo de vocabulário (`rule-attributes.catalogFields()`, derivado do
 *      registry de mappers). Campo que a porta de ingestão traga e o catálogo
 *      não declare NUNCA chega ao modelo — proteção que não depende de alguém
 *      lembrar de listar o campo novo numa blocklist.
 *
 *   3. **Teto explícito.** No máximo `CONTEXT_MAX_ATTRIBUTES` atributos, corte
 *      ALFABÉTICO (determinístico — corte por ordem de chegada mudaria o hash
 *      entre execuções) e `truncated: true` no objeto, para o modelo e o trace
 *      saberem que a foto está incompleta.
 *
 * O que este módulo NÃO faz: pseudonimizar (é o `redactor.js`, chamado DEPOIS
 * do hash — o cache não pode depender do salt do tenant) e chamar IA.
 */

const crypto = require('node:crypto');
const { catalogFields } = require('../rule-attributes');
const { readPositiveIntEnv } = require('../destinations');

/** Teto de atributos do evento no contexto (env registrada). */
const CONTEXT_MAX_ATTRIBUTES = readPositiveIntEnv('CONTEXT_MAX_ATTRIBUTES', 40);
/** Janela do histórico correlato — fixa: entra no hash, não pode variar. */
const HISTORY_DAYS = 30;

/** Chaves do vocabulário (allowlist). Derivada do registry, nunca à mão. */
let _allowlist = null;
function allowlist() {
  if (!_allowlist) _allowlist = new Set(catalogFields().map((f) => f.key));
  return _allowlist;
}

/**
 * Serialização CANÔNICA: chaves ordenadas em todo nível. `JSON.stringify` puro
 * preserva ordem de inserção — dois objetos com as mesmas entradas em ordens
 * diferentes dariam hashes diferentes, e o cache erraria o alvo sem ninguém ver.
 */
function canonical(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  const chaves = Object.keys(v).sort();
  return `{${chaves.map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
}

function hashOf(contexto) {
  return crypto.createHash('sha256').update(canonical(contexto), 'utf8').digest('hex');
}

/**
 * Frequência da regra como FAIXA — nunca contagem exata (ver o bloco do
 * histórico em `buildContext`). Faixas largas e estáveis: o texto gerado
 * ("dispara com frequência") continua verdadeiro depois de mais alguns
 * achados, e o cache sobrevive.
 */
function faixaDeFrequencia(n) {
  if (n <= 1) return 'first';        // este achado é o único da regra na janela
  if (n <= 5) return 'occasional';
  if (n <= 20) return 'frequent';
  return 'very-frequent';
}

/** Resumo legível da regra a partir da definição publicada (JSON da versão). */
function resumoDaDefinicao(definicaoJson) {
  if (!definicaoJson) return null;
  let d;
  try { d = JSON.parse(definicaoJson); } catch { return null; }
  if (d && d.when) return { mode: 'tree', when: d.when, aggregate: d.aggregate ?? null };
  if (d && d.field) {
    return {
      mode: 'simple',
      field: d.field, operator: d.operator ?? null, value: d.value ?? null,
      aggregate: d.aggregate ?? null,
    };
  }
  return null;
}

/**
 * Monta o contexto do achado.
 *
 * @param {object} db   handle JÁ tenant-scoped (cds.tx(req)) — este módulo não resolve tenant
 * @param {object} cds
 * @param {{findingId: string, nowMs?: number, maxAttributes?: number}} opts
 *   `maxAttributes` existe para o teste exercitar o corte sem depender do
 *   tamanho do catálogo (hoje o default e o catálogo têm o MESMO tamanho: o
 *   teto só passa a cortar quando o vocabulário crescer — e é para esse dia
 *   que ele existe).
 * @returns {Promise<{context: object, contextHash: string}|null>} null = achado inexistente
 */
async function buildContext(db, cds, { findingId, nowMs = Date.now(), maxAttributes = CONTEXT_MAX_ATTRIBUTES }) {
  if (!findingId) return null;
  const { SELECT } = cds.ql;

  const f = await db.run(SELECT.one.from('mav.context.Findings')
    .columns('ID', 'criticality', 'status', 'detectedAt', 'versionNo', 'event_ID', 'rule_ID', 'matrix_ID')
    .where({ ID: findingId }));
  if (!f) return null;

  const [regra, versao, evento, matriz] = await Promise.all([
    db.run(SELECT.one.from('mav.context.Rules').columns('ID', 'name', 'description', 'criticality').where({ ID: f.rule_ID })),
    db.run(SELECT.one.from('mav.context.RuleVersions').columns('definition', 'publishedAt')
      .where({ rule_ID: f.rule_ID, versionNo: f.versionNo })),
    db.run(SELECT.one.from('mav.context.Events').columns('ID', 'occurredAt', 'normalized', 'source_ID').where({ ID: f.event_ID })),
    f.matrix_ID
      ? db.run(SELECT.one.from('mav.context.RuleMatrices').columns('name').where({ ID: f.matrix_ID }))
      : Promise.resolve(null),
  ]);

  // Evento: allowlist do catálogo + ordem alfabética + teto determinístico.
  let atributos = {};
  let truncated = false;
  if (evento && evento.normalized) {
    let norm;
    try { norm = JSON.parse(evento.normalized); } catch { norm = null; }
    if (norm && typeof norm === 'object') {
      const permitidas = allowlist();
      const chaves = Object.keys(norm).filter((k) => permitidas.has(k) && norm[k] != null).sort();
      const usadas = chaves.slice(0, maxAttributes);
      truncated = chaves.length > usadas.length;
      for (const k of usadas) atributos[k] = norm[k];
    }
  }

  // Histórico correlato: com que FREQUÊNCIA esta regra tem disparado.
  //
  // Duas decisões que a revisão adversarial forçou, e as duas mudam o custo:
  //
  //  1. FAIXA, não contagem exata, e janela ancorada no DIA (não no instante).
  //     A contagem exata com janela deslizante em milissegundos mudava a cada
  //     achado novo da regra E com a mera passagem do tempo — e como o
  //     histórico entrava no contexto, o cache de TODOS os achados daquela
  //     regra morria junto (medido). A faixa muda raramente e envelhece bem
  //     no texto ("dispara com frequência" continua verdade amanhã).
  //  2. COUNT no banco, não `.length` de linhas materializadas: contar
  //     carregando todos os IDs da janela custa memória proporcional ao
  //     volume da regra, e isso roda ANTES do cache, em toda chamada.
  const inicioDoDia = Date.UTC(new Date(nowMs).getUTCFullYear(), new Date(nowMs).getUTCMonth(), new Date(nowMs).getUTCDate());
  const desde = new Date(inicioDoDia - HISTORY_DAYS * 24 * 3600e3).toISOString();
  const [{ n = 0 } = {}] = await db.run(SELECT.from('mav.context.Findings')
    .columns('count(1) as n').where({ rule_ID: f.rule_ID, detectedAt: { '>=': desde } })) || [];
  const quantos = Number(n) || 0;

  const context = {
    finding: {
      criticality: f.criticality,
      status: f.status,
      detectedAt: f.detectedAt,
    },
    rule: {
      name: regra ? regra.name : null,
      description: regra ? regra.description : null,
      versionNo: f.versionNo,
      definition: resumoDaDefinicao(versao ? versao.definition : null),
    },
    matrix: { name: matriz ? matriz.name : null },
    event: {
      occurredAt: evento ? evento.occurredAt : null,
      attributes: atributos,
      truncated,
    },
    history: {
      windowDays: HISTORY_DAYS,
      sameRuleFrequency: faixaDeFrequencia(quantos),
    },
  };

  // Hash ANTES da redação: o cache é da EVIDÊNCIA, não do pseudônimo.
  return { context, contextHash: hashOf(context) };
}

module.exports = {
  buildContext, canonical, hashOf,
  // Tetos do contexto de UM achado, para a ficha técnica de IA publicá-los sem
  // uma segunda cópia do número.
  CONTEXT_MAX_ATTRIBUTES, HISTORY_DAYS,
};
