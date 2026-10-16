'use strict';

/**
 * figures.js — confere os NÚMEROS de um texto gerado contra os agregados do
 * contexto que o modelo recebeu. Confere, sinaliza e conta; nunca reescreve a
 * prosa (PLAN_CTX_IA_SNAPSHOT_S2 §3.1).
 *
 * O conjunto permitido é o dos inteiros que aparecem em `aggregates` (totais,
 * contagens de balde, `previousCount`, `delta.absolute`, `count` de regra), em
 * `examples.shown`/`examples.total` e nos `days` das janelas — pelo VALOR
 * ABSOLUTO, porque o texto escreve "queda de 6" e o `delta.absolute` é -6. Do
 * texto saem antes os NOMES e RÓTULOS que o contexto carrega (`name`/`label` em
 * qualquer profundidade: regras do top 5 e dos baldes, matriz/fonte/regra dos
 * exemplos, escopo — um nome de regra pode conter dígitos) e o ruído que não é
 * contagem: datas (ISO, dd/mm com e sem ano, "14 de outubro de 2026"), horas,
 * decimais, percentuais (que o prompt só permite copiados de `delta.percent`),
 * moeda, referências normativas ("Lei nº 13.709/2018", "art. 46", "NBC TA 500",
 * "638/2021") e ids `reg:<doc>#<n>`. O que sobra tem de pertencer ao conjunto; o
 * que não pertence é devolvido para o trace e para a bancada.
 *
 * Duas conferências: PERTENCIMENTO (`conferirNumeros`) e LIGAÇÃO número–regra–nível
 * (`conferirRotulos`, PLAN_CTX_IA_NARRATIVA_SNAPSHOT_S3 §3.4), juntas em
 * `conferirFiguras`; a bancada chama as mesmas funções. O que nenhuma régua
 * alcança — a referência por tema sem o nome da regra — é da amostra humana.
 */

const MESES = '(?:janeiro|fevereiro|mar[çc]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|january|february|march|april|may|june|july|august|september|october|november|december)';
const PREFIXO_NORMATIVO = '(?:lei|decreto(?:-lei)?|resolu[çc][ãa]o|circular|instru[çc][ãa]o(?:\\s+normativa)?|portaria|norma|nbc\\s+t[ag]|iso(?:\\/iec)?|art(?:igo|\\.)?|par[áa]grafo|§|inciso|al[íi]nea|n[ºo°]\\.?|no\\.|cmn|susep|bacen|bcb|cvm|anpd)';
const RUIDO = [
  /\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?/g,   // ISO
  /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g,                                              // dd/mm e dd/mm/aaaa
  new RegExp(`\\b\\d{1,2}\\s+(?:de\\s+)?${MESES}(?:\\s+(?:de\\s+)?\\d{4})?\\b`, 'gi'),  // 14 de outubro de 2026
  new RegExp(`\\b${MESES}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,\\s*\\d{4})?\\b`, 'gi'),       // October 14th, 2026
  /\b\d{1,2}:\d{2}(?::\d{2})?\b/g,                                                    // horas 14:30
  /\b\d{1,2}h(?:\d{2})?\b/gi,                                                          // horas 14h30
  /[+-]?\d+(?:[.,]\d+)?\s*%/g,                                                        // percentuais
  /\b\d+[.,]\d{1,2}\b/g,                                                              // decimais (1,5 · 37.5) — nunca contagem
  /(?:R\$|US\$|€|£)\s*[\d.,]+/g,                                                      // moeda
  new RegExp(`\\b${PREFIXO_NORMATIVO}\\s*(?:n[ºo°]\\.?\\s*)?[\\d.,]+(?:\\s*\\/\\s*\\d{2,4})?[º°ª]?`, 'gi'), // Lei nº 13.709/2018 · art. 46 · NBC TA 500 · ISO 27001
  /\b\d+\/\d{4}\b/g,                                                                   // 638/2021 — ato normativo numerado
  /\breg:[a-z0-9-]+#\d+\b/gi,                                                         // ids de citação
];

/**
 * O inteiro como token. Fronteira dos dois lados: "281" dentro de `agg:rule:281d845c`,
 * "1" dentro de `field_a1b2c3d4e5` e "2018" depois de "/" não são números do texto;
 * "3º" tampouco. Dois formatos: com separador de milhar ("1.284") ou corrido ("1284").
 */
const INTEIRO = /(?<![\p{L}\p{N}.,_:#/])(?:\d{1,3}(?:[.,]\d{3})+|\d+)(?![\p{L}\p{N}_/])/gu;
const inteiroDe = (s) => Number(String(s).replace(/[.,]/g, ''));

/** Fronteira de palavra Unicode — a mesma da bancada: letra ou dígito não pode encostar. */
const LETRA = '\\p{L}\\p{N}';
const INI = `(?<![${LETRA}])`;
const FIM = `(?![${LETRA}])`;

/** Os inteiros de um valor qualquer, recursivamente, pelo valor absoluto — só números JS inteiros e finitos. */
function inteirosDe(valor, out = new Set()) {
  if (typeof valor === 'number') { if (Number.isInteger(valor)) out.add(Math.abs(valor)); return out; }
  if (Array.isArray(valor)) { for (const v of valor) inteirosDe(v, out); return out; }
  if (valor && typeof valor === 'object') { for (const v of Object.values(valor)) inteirosDe(v, out); }
  return out;
}

/** O conjunto permitido: inteiros de `aggregates`, `examples.shown`/`total` e os `days` das duas janelas. */
function inteirosDoContexto(contexto) {
  const c = contexto || {};
  const out = inteirosDe(c.aggregates);
  const ex = c.examples || {};
  inteirosDe([ex.shown, ex.total], out);
  const s = c.series || {};
  inteirosDe([s.current && s.current.days, s.previous && s.previous.days], out);
  return out;
}

/** Todo valor string sob uma chave `name` ou `label`, em qualquer profundidade. */
function nomesDe(valor, out = []) {
  if (Array.isArray(valor)) { for (const v of valor) nomesDe(v, out); return out; }
  if (valor && typeof valor === 'object') {
    for (const [k, v] of Object.entries(valor)) {
      if ((k === 'name' || k === 'label') && typeof v === 'string') out.push(v);
      else nomesDe(v, out);
    }
  }
  return out;
}

/**
 * Os nomes e rótulos que o contexto carrega e que trazem dígitos: regras do
 * `topRules`, rótulos de `byDimension` (todas as faixas, até MAX_BUCKETS), nomes
 * de regra/matriz/fonte dos `examples.items`, e os do escopo (`context.scope`,
 * `{id, name}` ou string). Os mais longos saem primeiro, para que um nome contido
 * em outro não deixe sobra; a remoção ignora caixa, porque o modelo a muda.
 */
function nomesDoContexto(contexto) {
  const nomes = nomesDe(contexto);
  for (const v of Object.values((contexto && contexto.scope) || {})) if (typeof v === 'string') nomes.push(v);
  return [...new Set(nomes.filter((n) => n && /\d/.test(n)))].sort((a, b) => b.length - a.length);
}

/**
 * TODOS os nomes do contexto — regras, matriz, fonte, sistema, com ou sem dígito
 * (S3 §3.4, regra 1) —, MENOS os rótulos dos baldes de criticidade: `crítica` ou
 * `CRITICAL` é a palavra de nível que a ligação procura, não um nome a apagar. Da
 * dimensão de criticidade entram só os nomes de `byRule`, que são nomes de regra.
 */
function todosOsNomesDoContexto(contexto) {
  const ag = (contexto && contexto.aggregates) || {};
  const semNiveis = {
    ...contexto,
    aggregates: {
      ...ag,
      byDimension: (ag.byDimension || []).map((d) => (d && d.dimension === 'criticality'
        ? { byRule: (d.buckets || []).flatMap((b) => (b && b.byRule) || []) }
        : d)),
    },
  };
  const nomes = nomesDe(semNiveis);
  for (const v of Object.values((contexto && contexto.scope) || {})) if (typeof v === 'string') nomes.push(v);
  return [...new Set(nomes.filter((n) => typeof n === 'string' && n.trim()))].sort((a, b) => b.length - a.length);
}

const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * O texto com os nomes do contexto e o ruído apagados POSIÇÃO A POSIÇÃO (espaços
 * do mesmo tamanho): o trecho se corta no texto limpo e se lê no original, nas
 * mesmas posições. Cortar o original partiria "Lei nº 13.709/2018" e "1.284" no
 * ponto. Por padrão apaga os nomes com dígito (o critério de `conferirNumeros`);
 * com `todosOsNomes`, todo nome do contexto, com fronteira de palavra.
 */
function apagado(texto, contexto, { todosOsNomes = false } = {}) {
  const branco = (m) => ' '.repeat(m.length);
  let limpo = String(texto || '');
  if (todosOsNomes) {
    for (const nome of todosOsNomesDoContexto(contexto)) limpo = limpo.replace(new RegExp(`${INI}${escapar(nome)}${FIM}`, 'giu'), branco);
  } else {
    for (const nome of nomesDoContexto(contexto)) limpo = limpo.replace(new RegExp(escapar(nome), 'giu'), branco);
  }
  for (const re of RUIDO) limpo = limpo.replace(re, branco);
  return limpo;
}

/**
 * @returns {{ verified: boolean, unknown: number[] }} — `unknown` em ordem de aparição, sem repetição
 */
function conferirNumeros(texto, contexto) {
  let limpo = String(texto || '');
  for (const nome of nomesDoContexto(contexto)) limpo = limpo.replace(new RegExp(escapar(nome), 'gi'), ' ');
  for (const re of RUIDO) limpo = limpo.replace(re, ' ');
  const permitidos = inteirosDoContexto(contexto);
  const unknown = [];
  for (const m of limpo.matchAll(INTEIRO)) {
    const n = inteiroDe(m[0]);
    if (!permitidos.has(n) && !unknown.includes(n)) unknown.push(n);
  }
  return { verified: unknown.length === 0, unknown };
}

// ═══════════════════════════════════════════════════════════════════════════
// LIGAÇÃO número–regra–nível (S3 §3.4). As funções de nome de regra vieram da
// bancada (test/evals/support/ctx-ia.js) como estavam; `oracoes` virou `segmentos`.
// ═══════════════════════════════════════════════════════════════════════════

/**
 * As formas de uma palavra do nome da regra: singular ou plural, e a preposição com
 * as contrações dela ("acesso à tabela", "acesso às tabelas"). O levantamento das
 * transcrições reais (F36 do S2) mostrou o modelo flexionando as palavras do meio
 * — "acesso a tabelas com dados pessoais", "alterações de parâmetros de configuração" —
 * com o número certo da regra.
 *
 * `Map`, e não objeto literal: com o objeto, "constructor" no nome de uma regra
 * devolvia a função `Object` para dentro do padrão, e o `new RegExp` lançava DEPOIS
 * da chamada paga, sem linha de rastro (revisão do S3, F25).
 */
const PREPOSICAO = new Map([['a', '(?:a|à|ao|aos|as|às)'], ['de', '(?:de|da|do|das|dos)'], ['em', '(?:em|no|na|nos|nas)']]);
function formasDaPalavra(p) {
  const preposicao = PREPOSICAO.get(p.toLowerCase());
  if (preposicao) return preposicao;
  const formas = new Set([p, `${p}s`]);
  if (/ão$/iu.test(p)) formas.add(p.replace(/ão$/iu, 'ões'));
  if (/l$/iu.test(p)) formas.add(p.replace(/l$/iu, 'is'));
  if (/[rz]$/iu.test(p)) formas.add(`${p}es`);
  return `(?:${[...formas].map(escapar).join('|')})`;
}
/**
 * O nome-base da regra — sem o lote, sem caixa, cada palavra no singular ou no plural.
 * O sufixo `(lote n)` da bancada, quando vem logo depois do nome flexionado, é parte da
 * menção ("7 falhas de autenticação (lote 3)"): sem isso o 3 do lote vira número do
 * trecho (levantamento do S3, F22).
 */
function padraoDaRegra(nome) {
  const palavras = String(nome).replace(/\s*\(\s*lote\s+\d+\s*\)\s*$/iu, '').trim().split(/\s+/).filter(Boolean);
  if (!palavras.length) return null;
  return new RegExp(`${INI}${palavras.map(formasDaPalavra).join('\\s+')}(?:\\s*\\(\\s*lote\\s+\\d+\\s*\\))?${FIM}`, 'iu');
}

/** As palavras de nível, pela CHAVE do balde — o rótulo do contexto pode estar no idioma do pedido. */
const NIVEIS = Object.freeze({ CRITICAL: 'cr[íi]tic[oa]s?|critical', HIGH: 'alt[oa]s?|high', MEDIUM: 'm[ée]di[oa]s?|medium', LOW: 'baix[oa]s?|low' });
const SUBSTANTIVO_DE_CONTAGEM = '(?:ocorr[êe]ncias?|achados?|registros?|eventos?|casos?|descobertas?|constata[çc][õo]es|detec[çc][õo]es|notifica[çc][õo]es|alertas?|findings?|events?|occurrences?|records?|cases?|detections?|alerts?)';
// O token imediatamente antes da palavra de nível que a LIGA a uma contagem (S3 §3.4, regra 2).
// `critic(al)?idade`: o modelo também escreve "criticalidade" (levantamento do S3, F22).
const LIGADOR_ANTES = new RegExp(`^(?:\\p{N}+|${SUBSTANTIVO_DE_CONTAGEM}|de|d[ao]s?|deles|delas|dest[ae]s|dess[ae]s|s[ãa]o|sendo|foram|como|n[íi]ve(?:l|is)|critic(?:al)?idade|severidade|gravidade|classificad\\p{L}*|considerad\\p{L}*|categorizad\\p{L}*|as|of|at|levels?|criticality|severity|rated|classified|considered|deemed|["'“‘(])$`, 'iu');
const SUBSTANTIVO_DEPOIS = new RegExp(`^${SUBSTANTIVO_DE_CONTAGEM}`, 'iu');
// O nível em CONTRASTE ("além das ocorrências críticas", "besides", "exceto") se liga só
// DENTRO do próprio sintagma, até a vírgula que o fecha — `segmentos` corta ali —, e
// nunca ao que vem depois: "Além das ocorrências críticas, houve registros de X e Y" não
// diz que X e Y são críticas; "Além das 7 ocorrências críticas da Falha, …" diz que a
// Falha as teve. Sem a vírgula, o nível em contraste não se liga a nada (levantamento e
// revisão do S3, F22 e F29).
const CONTRASTE_ANTES = /(?:al[ée]m\s+d[aoe]s?|besides|apart\s+from|other\s+than|exceto|except)\s+(?:\S+\s+){0,2}$/iu;
const CONTRASTE = new RegExp(`${INI}(?:al[ée]m\\s+d[aoe]s?|besides|apart\\s+from|other\\s+than|exceto|except)${FIM}`, 'giu');
// O nível NEGADO não se liga: "não teve ocorrências críticas", "nenhuma delas crítica",
// "não foram registradas ocorrências críticas", "with no critical findings" — a negação
// até quatro tokens antes da palavra de nível, na mesma oração (sem vírgula). Não negam:
// "não só"/"não apenas"/"não menos" (o reforço e a comparação), "de zero para 7 críticas"
// (o ponto de partida da tendência) e a negação de uma oração coordenada antes ("não
// cresceu e teve ocorrências críticas") — revisão do S3, F32 e F39.
const NEGACAO_ANTES = new RegExp(`${INI}(n[ãa]o|nenhum[ao]?s?|sem|nem|nunca|jamais|zero|none|without|not|never|nor)${FIM}((?:\\s+[^\\s,;:]+){0,4})\\s*$`, 'iu');
const NAO_NEGA = new RegExp(`${INI}(?:apenas|s[óo]|somente|only|just|merely|menos|mais|less|more|e|mas|ou|and|but|or)${FIM}`, 'iu');
const PONTO_DE_PARTIDA = /(?<![\p{L}])(?:de|from|desde)\s{1,2}$/iu;   // colado: o nome apagado entre os dois não é "de zero"
const NO_ANTES = /(?<![\p{L}\p{N}])no\s+$/iu;   // "no critical findings" — só antes da palavra inglesa
const NIVEL_EM_INGLES = /^(?:critical|high|medium|low)$/iu;
function negado(ate, palavra) {
  // Cada negação candidata, da mais distante à mais próxima: a primeira que nega vale.
  for (let desloc = 0; ;) {
    const m = NEGACAO_ANTES.exec(ate.slice(desloc));
    if (!m) break;
    if (!NAO_NEGA.test(m[2] || '') && !PONTO_DE_PARTIDA.test(ate.slice(0, desloc + m.index))) return true;
    desloc += m.index + m[1].length;
  }
  return NIVEL_EM_INGLES.test(palavra) && NO_ANTES.test(ate);
}
// A regra apresentada como PARTE do balde: um marcador DEPOIS do primeiro número e ANTES
// da menção à regra — "5 críticos, sendo o mais relevante X", "sendo um deles X",
// "destacando o X", "9 médias, relacionadas principalmente a X", "5 críticas,
// especialmente da regra X". Depois da menção ele não apresenta a regra: "X registrou 5
// críticas, principalmente em horário noturno" segue com o balde preso à regra
// (levantamento e revisão do S3, F22 e F27). O "primeiro número" é o primeiro que não é da
// base: "Nos últimos 30 dias, especialmente a regra X gerou 5 críticas" segue presa (F39).
// E o quantificador partitivo diante do número do balde também apresenta a regra como
// parte: "X concentra a maioria das 5 ocorrências críticas" (F39).
const QUANTIFICADOR_PARTITIVO = new RegExp(`${INI}(?:a\\s+maioria|a\\s+maior\\s+parte|boa\\s+parte|parte|metade|most|the\\s+majority|part|half)\\s+(?:d[aoe]s?|of(?:\\s+the)?)\\s+(\\p{N}+)${FIM}`, 'giu');
const MARCADOR_DE_PARTE = new RegExp(`${INI}(?:sendo\\s+(?:o|a|um|uma)|destacando|principalmente|especialmente|sobretudo|particularmente|predominantemente|majoritariamente|em\\s+especial|com\\s+destaque\\s+para|em\\s+sua\\s+maioria|(?:a|na)\\s+maioria|em\\s+grande\\s+parte|incluindo|including|(?:dentre|entre)\\s+(?:eles|elas|os\\s+quais|as\\s+quais)|among\\s+(?:them|which)|mainly|mostly|notably|especially|particularly|primarily|predominantly|largely|chiefly|(?:the\\s+)?majority)${FIM}`, 'giu');
// O predicado no PLURAL LOGO depois da regra do lado direito (o número dela entre
// parênteses ou em aposto antes, se houver) é das regras coordenadas: "A Falha (7) e a
// Rajada (2) foram classificadas como críticas"; "e a Rajada teve 2, que foram críticas"
// tem predicado próprio (revisão do S3, F30 e F39).
const VERBO_PLURAL_NO_INICIO = new RegExp(`^(?:(?:tamb[ée]m|also)\\s+)?(?:foram|s[ãa]o|est[ãa]o|ficaram|tiveram|t[êe]m|somam|somaram|acumulam|acumularam|totalizam|totalizaram|apresentam|apresentaram|registram|registraram|geraram|ambas|ambos|were|are|both)${FIM}`, 'iu');
const NUMERO_DA_REGRA_A_DIREITA = /^\s*(?:\(\s*\p{N}+\s*\)|,\s*(?:com|with)\s+\p{N}+[^,]*,)?[\s,]*/u;
const RE_ANAFORA = new RegExp(`${INI}(?:est[ae]|ess[ae]|a|this|the)\\s+(?:regra|rule)${FIM}`, 'iu');
const RE_PALAVRA_REGRAS = new RegExp(`${INI}(?:regras?|rules?)${FIM}`, 'iu');
const RE_PALAVRA_NIVEIS = new RegExp(`${INI}(?:n[íi]ve(?:l|is)|levels?)${FIM}`, 'iu');
const ultimoToken = (s) => ((s.trimEnd().match(/(\S+)$/) || [])[1] || '').replace(/^[,;:]+/, '');
const primeiroToken = (s) => (s.trimStart().match(/^(\S+)/) || [])[1] || '';

/**
 * As regras do contexto, com `count`, os números próprios e a criticidade por nível —
 * de `topRules.items[].byCriticality` E de `buckets[].byRule` (todas as regras do
 * recorte, não só o top 5). `re` é global, para a resolução de menções. Do nome
 * mais longo ao mais curto: é a ordem em que `regrasNomeadas` resolve as menções.
 *
 * `Rules.name` não é único (toda cópia se chama "Cópia — <nome>"): duas regras de mesmo
 * nome são uma menção só, e cada fonte as SOMA — `count` e `porNivel[l]` do nome são a
 * soma das regras que o levam, e `parcelas[l]` guarda cada uma (revisão do S3, F33).
 * `porNivel` vem de `byRule` quando o balde a traz e, na falta, de `byCriticality`: as
 * duas fontes listam a mesma regra, e somá-las contaria cada uma duas vezes.
 */
function regrasDoContexto(ctx) {
  const porNome = new Map();
  const registro = (nome) => {
    if (typeof nome !== 'string' || !nome.trim()) return null;
    if (porNome.has(nome)) return porNome.get(nome);
    const re = padraoDaRegra(nome);
    if (!re) return null;
    const r = { nome, re: new RegExp(re.source, 'giu'), numeros: new Set(), contagem: { top: null, dim: null }, nivel: { top: {}, balde: {} }, parcelas: {} };
    porNome.set(nome, r);
    return r;
  };
  const somar = (alvo, k, n) => { alvo[k] = (alvo[k] || 0) + n; };
  const parcela = (r, k, n) => { if (!r.parcelas[k]) r.parcelas[k] = new Set(); r.parcelas[k].add(n); };
  const ag = (ctx && ctx.aggregates) || {};
  const doItem = (r, it, fonte) => {
    if (Number.isInteger(it.count)) { r.contagem[fonte] = (r.contagem[fonte] || 0) + it.count; r.numeros.add(it.count); }
    for (const n of [it.previousCount, it.delta && it.delta.absolute]) if (Number.isInteger(n)) r.numeros.add(Math.abs(n));
  };
  for (const it of (ag.topRules && ag.topRules.items) || []) {
    const r = registro(it && it.name);
    if (!r) continue;
    doItem(r, it, 'top');
    for (const [k, n] of Object.entries(it.byCriticality || {})) if (Number.isInteger(n)) { somar(r.nivel.top, k, n); parcela(r, k, n); }
  }
  for (const d of ag.byDimension || []) {
    if (!d) continue;
    if (d.dimension === 'rule') for (const b of d.buckets || []) { const r = registro(b && b.label); if (r) doItem(r, b, 'dim'); }
    if (d.dimension === 'criticality') {
      for (const b of d.buckets || []) {
        for (const x of (b && b.byRule) || []) {
          const r = registro(x && x.name);
          if (r && Number.isInteger(x.count)) { somar(r.nivel.balde, b.key, x.count); parcela(r, b.key, x.count); }
        }
      }
    }
  }
  return [...porNome.values()].map(({ contagem, nivel, parcelas, ...r }) => {
    const count = contagem.dim ?? contagem.top;
    if (Number.isInteger(count)) r.numeros.add(count);
    const porNivel = {};
    for (const k of new Set([...Object.keys(nivel.balde), ...Object.keys(nivel.top)])) {
      porNivel[k] = Object.prototype.hasOwnProperty.call(nivel.balde, k) ? nivel.balde[k] : nivel.top[k];
      parcela({ parcelas }, k, porNivel[k]);
    }
    return { ...r, count, porNivel, parcelas: Object.fromEntries(Object.entries(parcelas).map(([k, s]) => [k, [...s]])) };
  }).sort((a, b) => b.nome.length - a.nome.length);
}

/**
 * Os baldes de criticidade pela CHAVE (o rótulo pode estar no idioma do pedido), com os
 * números próprios e a composição por regra — `porRegra` é a LISTA das contagens de
 * `byRule`, uma por regra: duas regras de mesmo nome não se sobrepõem (F33).
 */
function baldesDeCriticidade(ctx) {
  const d = (((ctx || {}).aggregates || {}).byDimension || []).find((x) => x && x.dimension === 'criticality');
  return ((d && d.buckets) || []).filter((b) => b && Object.prototype.hasOwnProperty.call(NIVEIS, b.key)).map((b) => ({
    key: b.key,
    re: new RegExp(`${INI}(?:${NIVEIS[b.key]})${FIM}`, 'giu'),
    numeros: new Set([b.count, b.previousCount, b.delta && b.delta.absolute].filter(Number.isInteger).map((n) => Math.abs(n))),
    porRegra: ((b.byRule) || []).map((r) => r && r.count).filter(Number.isInteger),
  }));
}

/** Os totais de catálogo, cada um admitido só com a palavra que o nomeia (S3 §3.4, regra 5). Nunca `shown`. */
function baseDoContexto(ctx) {
  const ag = (ctx && ctx.aggregates) || {};
  const inteiros = (xs) => new Set(xs.filter(Number.isInteger).map((n) => Math.abs(n)));
  const dim = (nome) => (ag.byDimension || []).find((d) => d && d.dimension === nome) || {};
  return {
    sempre: inteiros([ag.total && ag.total.current, ctx && ctx.series && ctx.series.current && ctx.series.current.days]),
    regras: inteiros([ag.topRules && ag.topRules.total, dim('rule').total]),
    niveis: inteiros([dim('criticality').total]),
  };
}

/** As menções a regra no texto ORIGINAL: nome mais longo primeiro, sem sobreposição (S3 §3.4, regra 1). */
function regrasNomeadas(texto, regras) {
  let resto = String(texto || '');
  const mencoes = [];
  for (const r of regras) {
    for (const m of resto.matchAll(r.re)) mencoes.push({ regra: r, ini: m.index, fim: m.index + m[0].length });
    resto = resto.replace(r.re, (m) => ' '.repeat(m.length));
  }
  return mencoes;
}

/**
 * Os níveis LIGADOS num trecho já sem nomes (S3 §3.4, regra 2) — nem o NEGADO ("não
 * teve ocorrências críticas", F32), nem o em CONTRASTE que siga sem vírgula (F29). A
 * palavra de nível COORDENADA a outra já ligada também é ligada: "classificadas como
 * média e alta, respectivamente" (a sonda de 5 do S3, P-07 — F42).
 */
function niveisNomeados(trecho, baldes) {
  const ocorrencias = [];
  for (const b of baldes) for (const m of trecho.matchAll(b.re)) ocorrencias.push({ b, ini: m.index, fim: m.index + m[0].length, palavra: m[0] });
  ocorrencias.sort((x, y) => x.ini - y.ini);
  const ligadas = [];
  for (const o of ocorrencias) {
    const ate = trecho.slice(0, o.ini);
    if (CONTRASTE_ANTES.test(ate) && !trecho.slice(o.fim).includes(',')) continue;
    if (negado(ate, o.palavra)) continue;
    const antes = ultimoToken(ate);
    const depois = primeiroToken(trecho.slice(o.fim));
    const coordenada = ligadas.some((p) => /^\s*,?\s*(?:e|ou|and|or)\s+$/iu.test(trecho.slice(p.fim, o.ini)));
    if (LIGADOR_ANTES.test(antes) || SUBSTANTIVO_DEPOIS.test(depois) || coordenada) ligadas.push(o);
  }
  return baldes.filter((b) => ligadas.some((o) => o.b === b));
}

/**
 * Os intervalos [ini, fim) dos trechos (S3 §3.4, regra 3): corte em `.`, `;`, `:` fora
 * de número e quebra de linha. Sem `simples`, também: depois da vírgula que fecha um
 * sintagma em CONTRASTE ("Além das 7 ocorrências críticas da Falha," — F29); em vírgula
 * entre dois trechos com dígito, salvo o aposto da regra que `aposto(i)` reconhece ("X
 * (lote 1), com 3" — F31); em ", e"/", and" com dígito dos dois lados, e em ` e `/` and `
 * quando `coordenacao(esqIni, esqFim, dirIni, dirFim)` o autoriza — as duas, salvo
 * quando `juntos(…)` reconhece o predicado de nível compartilhado (F30). `tendenciaComBase`
 * usa `{ simples: true }`, de propósito: o corte por vírgula tiraria a direção da oração
 * de volume.
 */
function segmentos(limpo, { simples = false, coordenacao = () => false, juntos = () => false, aposto = () => false } = {}) {
  const cortes = new Set([0, limpo.length]);
  for (const m of limpo.matchAll(/[.;:](?!\d)|\n/g)) cortes.add(m.index + 1);
  if (!simples) {
    const temDigito = (s) => /\p{N}/u.test(s);
    const dentro = (i) => {
      const c = [...cortes].sort((a, b) => a - b);
      return [Math.max(...c.filter((x) => x <= i)), Math.min(...c.filter((x) => x > i))];
    };
    // A vírgula que FECHA o contraste: a do aposto da regra ("Além da Rajada, com 2
    // críticas, …") é de dentro dele (F39).
    for (const m of limpo.matchAll(CONTRASTE)) {
      const [, fim] = dentro(m.index);
      let virgula = limpo.indexOf(',', m.index + m[0].length);
      while (virgula >= 0 && virgula < fim && aposto(virgula)) virgula = limpo.indexOf(',', virgula + 1);
      if (virgula >= 0 && virgula < fim) cortes.add(virgula + 1);
    }
    // A vírgula seguida de " e "/" and " é da regra seguinte: o veto do predicado compartilhado
    // vale para ela (quando não há veto, a seguinte corta onde esta cortaria).
    for (const m of limpo.matchAll(/,(?!\s+(?:e|and)\s)/giu)) {
      const [ini, fim] = dentro(m.index);
      const esq = limpo.slice(ini, m.index);
      const dir = limpo.slice(m.index + 1, fim);
      if (temDigito(esq.slice(esq.lastIndexOf(',') + 1)) && temDigito(dir.split(',')[0]) && !aposto(m.index)) cortes.add(m.index + 1);
    }
    // A coordenada por ", e" / ", and" com dígito dos dois lados é outra oração: "às falhas
    // de autenticação, que somam 7, e ao acesso a dados pessoais, com 3" (F36 do S2 —
    // levantamento do S3, F22).
    for (const m of limpo.matchAll(/,(?=\s+(?:e|and)\s)/giu)) {
      const [ini, fim] = dentro(m.index);
      if (temDigito(limpo.slice(ini, m.index)) && temDigito(limpo.slice(m.index + 1, fim)) && !juntos(ini, m.index, m.index + 1, fim)) cortes.add(m.index + 1);
    }
    for (const m of limpo.matchAll(/\s(?:e|and)\s/giu)) {
      const [ini, fim] = dentro(m.index);
      if (coordenacao(ini, m.index, m.index + m[0].length, fim)) cortes.add(m.index + 1);
    }
  }
  const lista = [...cortes].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i + 1 < lista.length; i += 1) if (lista[i + 1] > lista[i]) out.push([lista[i], lista[i + 1]]);
  return out;
}

/**
 * Liga número a regra e a nível, trecho a trecho (S3 §3.4). `tituloDaSecao` resolve
 * a anáfora ("esta regra") das orações de uma seção do FULL.
 * @returns {{ verified: boolean, misbound: Array<{tipo: 'numero'|'nivel', numero?: number, nivel?: string, regra?: string, trecho: string}> }}
 */
function conferirRotulos(texto, contexto, { tituloDaSecao = null } = {}) {
  const original = String(texto || '');
  const regras = regrasDoContexto(contexto);
  const mencoes = regrasNomeadas(original, regras);
  // Tudo em branco, posição a posição: TODOS os nomes do contexto (não só os com dígito),
  // as menções a regra e o ruído — "Matriz de acessos críticos" não traz nível.
  let limpo = apagado(original, contexto, { todosOsNomes: true });
  for (const m of mencoes) limpo = `${limpo.slice(0, m.ini)}${' '.repeat(m.fim - m.ini)}${limpo.slice(m.fim)}`;
  const baldes = baldesDeCriticidade(contexto);
  const base = baseDoContexto(contexto);
  const doTitulo = tituloDaSecao ? [...new Set(regrasNomeadas(String(tituloDaSecao), regras).map((m) => m.regra))] : [];
  const mencoesEm = (ini, fim) => mencoes.filter((m) => m.ini < fim && m.fim > ini).sort((a, b) => a.ini - b.ini);
  const temNivel = (ini, fim) => niveisNomeados(limpo.slice(ini, fim), baldes).length > 0;
  const temRotulo = (ini, fim) => temNivel(ini, fim) || mencoesEm(ini, fim).length > 0;
  // O predicado de nível COMPARTILHADO não se corta (F30, F39): à esquerda, regra e nenhum
  // nível ligado; à direita, ou nenhuma regra, o lado direito começando por número e o da
  // esquerda terminando num número SOLTO — do texto, não do nome de uma regra, como o
  // "(lote 1)" ou o "SE16" ("acumulam 7 e 2 registros críticos") —, ou uma regra só, no
  // singular (sem número nem artigo plural antes dela), com o verbo no plural LOGO depois
  // dela e o nível ("e a Rajada (2) foram classificadas como críticas" — o plural só
  // concorda com as duas). "e 3 acessos à tabela…, que são críticos" e "e a Rajada teve 2,
  // que foram críticas" têm predicado próprio, e cortam.
  const juntos = (eIni, eFim, dIni, dFim) => {
    if (!mencoesEm(eIni, eFim).length || temNivel(eIni, eFim)) return false;
    const aDireita = mencoesEm(dIni, dFim);
    if (!aDireita.length) {
      const esq = original.slice(eIni, eFim).replace(/[\s)\]]+$/u, '');
      return /\p{N}$/u.test(esq) && /\p{N}/u.test(limpo[eIni + esq.length - 1] || '') && /^\s*\p{N}/u.test(limpo.slice(dIni, dFim));
    }
    if (aDireita.length > 1) return false;
    const antesDaRegra = limpo.slice(dIni, aDireita[0].ini);
    if (/\p{N}/u.test(antesDaRegra) || /(?<![\p{L}])(?:[ao]s|[àá]s|aos|d[ao]s|n[ao]s|est[ae]s|ess[ae]s|these|those)\s*$/iu.test(antesDaRegra)) return false;
    const depois = limpo.slice(aDireita[0].fim, dFim).replace(NUMERO_DA_REGRA_A_DIREITA, '');
    return niveisNomeados(depois, baldes).length > 0 && VERBO_PLURAL_NO_INICIO.test(depois);
  };
  const coordenacao = (eIni, eFim, dIni, dFim) => /\p{N}/u.test(limpo.slice(eIni, eFim)) && /\p{N}/u.test(limpo.slice(dIni, dFim))
    && temRotulo(dIni, dFim) && !juntos(eIni, eFim, dIni, dFim);
  // O aposto da regra fica com ela (F31): a vírgula logo depois de uma menção, seguida de
  // "com 3", "with 3", "que teve 3"… — "As 5 críticas se dividem entre X (lote 1), com 3, e
  // Y (lote 1), com 2" é uma partição, não "5 críticas da X".
  const aposto = (i) => mencoes.some((m) => m.fim <= i && /^[\s"'”’»)]*$/u.test(original.slice(m.fim, i)))
    && /^\s*(?:com|with|que|which|cuj[oa]s?|whose)(?![\p{L}])[^,]*\p{N}/iu.test(limpo.slice(i + 1));
  const misbound = [];
  let anterior = { fim: -1, R: [], L: [] };
  for (const [ini, fim] of segmentos(limpo, { coordenacao, juntos, aposto })) {
    const trechoLimpo = limpo.slice(ini, fim);
    const trecho = original.slice(ini, fim).trim().slice(0, 120);
    const doTrecho = mencoesEm(ini, fim);
    let R = [...new Set(doTrecho.map((m) => m.regra))];
    // Onde a regra entra no trecho: a primeira menção, ou o anafórico resolvido pelo título.
    let inicioDaRegra = doTrecho.length ? Math.max(0, doTrecho[0].ini - ini) : -1;
    if (!R.length && doTitulo.length) {
      const anafora = RE_ANAFORA.exec(original.slice(ini, fim));
      if (anafora) { R = doTitulo; inicioDaRegra = anafora.index; }
    }
    const L = niveisNomeados(trechoLimpo, baldes);
    // A elipse do sujeito na enumeração de níveis depois do corte em " e ": "a regra X teve
    // 4 críticas e 11 médias" — o "e 11 médias" é da X, não de qualquer regra (F39). Só com
    // nível dos dois lados: "7 registros da X e 5 ocorrências críticas no período" fala de
    // outra coisa à direita.
    if (!R.length && L.length && ini === anterior.fim && anterior.R.length && anterior.L.length && /^\s*(?:e|and)\s+\p{N}/iu.test(trechoLimpo)) R = anterior.R;
    anterior = { fim, R, L };
    if (!R.length && !L.length) continue;
    const numeros = [...trechoLimpo.matchAll(INTEIRO)].map((m) => inteiroDe(m[0]));
    const permitidos = new Set(base.sempre);
    if (RE_PALAVRA_REGRAS.test(trechoLimpo)) for (const n of base.regras) permitidos.add(n);
    if (RE_PALAVRA_NIVEIS.test(trechoLimpo)) for (const n of base.niveis) permitidos.add(n);
    const daBase = new Set(permitidos);
    if (!R.length) {
      for (const b of L) { for (const n of b.numeros) permitidos.add(n); for (const n of b.porRegra) permitidos.add(n); }
    } else if (!L.length) {
      for (const r of R) { for (const n of r.numeros) permitidos.add(n); for (const ns of Object.values(r.parcelas)) for (const n of ns) permitidos.add(n); }
      if (R.length > 1) permitidos.add(R.reduce((s, r) => s + (r.count || 0), 0));
    } else {
      // Com R e L: os números da regra (`count`, anterior, delta) e o `byCriticality` dos
      // níveis NOMEADOS no trecho — o 11 das médias não vale para "críticas" (F26).
      for (const r of R) { for (const n of r.numeros) permitidos.add(n); for (const b of L) for (const n of r.parcelas[b.key] || []) permitidos.add(n); }
      if (R.length > 1) permitidos.add(R.reduce((s, r) => s + (r.count || 0), 0));
      // O count do balde: na partitiva — dois ou mais inteiros DISTINTOS, diferentes de zero,
      // que não são da base ("30 dias", o total, o "de 0 para 5" e o "aumento de 5" não
      // partem o balde — F28, F39) —, com a regra como PARTE dele depois do primeiro número
      // próprio (F27, F39), ou diante do quantificador partitivo ("a maioria das 5").
      const proprio = (n) => n !== 0 && !daBase.has(n);
      const primeiroProprio = [...trechoLimpo.matchAll(INTEIRO)].find((m) => proprio(inteiroDe(m[0])));
      const primeiro = primeiroProprio ? primeiroProprio.index : -1;
      const comoParte = primeiro >= 0 && [...trechoLimpo.matchAll(MARCADOR_DE_PARTE)].some((p) => p.index > primeiro && p.index < inicioDaRegra);
      const proprios = new Set(numeros.filter(proprio)).size;
      const quantificados = new Set([...trechoLimpo.matchAll(QUANTIFICADOR_PARTITIVO)].map((q) => inteiroDe(q[1])));
      for (const b of L) {
        const porRegra = R.map((r) => r.porNivel[b.key]).filter(Number.isInteger);
        if (R.length > 1 && porRegra.length > 1) permitidos.add(porRegra.reduce((s, n) => s + n, 0));
        if (proprios >= 2 || comoParte) for (const n of b.numeros) permitidos.add(n);   // partitiva: "das 5 críticas, 3 são de X"
        for (const n of quantificados) if (b.numeros.has(n)) permitidos.add(n);
      }
      // Regra 6: cada regra nomeada tem achado em ALGUM nível nomeado do trecho.
      for (const r of R) {
        if (Object.keys(r.porNivel).length && !L.some((b) => Number.isInteger(r.porNivel[b.key]))) {
          misbound.push({ tipo: 'nivel', nivel: L.map((b) => b.key).join('+'), regra: r.nome, trecho });
        }
      }
    }
    for (const n of numeros) if (!permitidos.has(n)) misbound.push({ tipo: 'numero', numero: n, trecho });
  }
  return { verified: misbound.length === 0, misbound };
}

/**
 * Pertencimento E ligação, bloco a bloco (`[{titulo, texto}]`: o resumo e cada seção);
 * `total` conta cada número uma vez e cada nível sem base (regra × nível) uma vez (F39).
 */
function conferirFiguras(blocos, contexto) {
  const unknown = [];
  const misbound = [];
  const numeros = new Set();
  for (const b of blocos) {
    const n = conferirNumeros(`${b.titulo || ''} ${b.texto || ''}`, contexto);
    for (const x of n.unknown) { if (!unknown.includes(x)) unknown.push(x); numeros.add(x); }
    const r = conferirRotulos(b.texto, contexto, { tituloDaSecao: b.titulo || null });
    for (const m of r.misbound) { misbound.push(m); if (m.tipo === 'numero') numeros.add(m.numero); }
  }
  const niveis = new Set(misbound.filter((m) => m.tipo === 'nivel').map((m) => `${m.regra}@${m.nivel}`));
  return { verified: unknown.length === 0 && misbound.length === 0, unknown, misbound, total: numeros.size + niveis.size };
}

module.exports = {
  conferirNumeros, conferirRotulos, conferirFiguras,
  // As peças da régua — lidas pela bancada (test/evals/support/ctx-ia.js), pela
  // bateria do S3 e pelo levantamento das réguas (scripts/levantamento-reguas-s3.js).
  apagado, segmentos, regrasDoContexto, baldesDeCriticidade, baseDoContexto, regrasNomeadas, niveisNomeados, padraoDaRegra, INTEIRO,
  inteirosDe, inteirosDoContexto,
};
