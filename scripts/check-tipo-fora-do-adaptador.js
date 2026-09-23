#!/usr/bin/env node
'use strict';

/**
 * check-tipo-fora-do-adaptador.js — identidade de origem em código, fora do
 * diretório dela, só com isenção declarada.
 *
 * ── O QUE ESTA GUARDA EXISTE PARA IMPEDIR ───────────────────────────────────
 * A entrega E4a fez cada origem de eventos viver num diretório próprio e os
 * registries virarem projeções. O ensaio de conformidade prova que uma origem
 * NOVA entra só com arquivos novos — mas não pega o movimento inverso, que é o
 * que acontece na prática: a correção rápida que escreve
 * `if (connectorType === 'AUDITLOG')` num consumidor.
 *
 * Um literal desses não quebra teste nenhum. Ele volta a espalhar o
 * conhecimento de origem pelos módulos centrais, e a próxima origem passa a
 * exigir edição coordenada de novo — o custo recorrente que a entrega pagou
 * para fechar. Esta guarda é o que impede a volta.
 *
 * ── O QUE É VIOLAÇÃO ────────────────────────────────────────────────────────
 * Ocorrência de uma identidade do índice (`AUDITLOG`, `CF_EVENTS`, …) em
 * CÓDIGO de `srv/`, fora de `srv/connectors/adapters/<ESSA identidade>/`.
 * Inclui um adaptador que nomeie OUTRO: adaptador não conhece adaptador.
 *
 * Comentário não conta — a identidade aparece legitimamente em prosa que
 * explica o mecanismo. Strings CONTAM: é justamente como o literal viaja
 * (`'AUDITLOG'`, `connectorType === "CF_EVENTS"`, `{ AUDITLOG: … }`).
 *
 * ── A ISENÇÃO ───────────────────────────────────────────────────────────────
 * `// tipo-literal-ok -- <motivo>` na linha ou no comentário colado acima,
 * mesmo formato de `check-escrita-em-conector`. O motivo é obrigatório: ele é
 * a diferença entre uma costura deliberada e um literal esquecido. Isenção sem
 * motivo é violação própria.
 *
 * Hoje há UMA no produto, e ela é a costura de custo único que o PLAN E4 (P4)
 * declarou: a injeção de leitura em `check.js`, que só a prova de uma origem lê.
 */

const fs = require('node:fs');
const path = require('node:path');
const { criarGuarda, problema, mascarar } = require('./lib/guarda');

const PASTA = 'srv';
const DIR_ADAPTERS = 'srv/connectors/adapters';
const INDICE = `${DIR_ADAPTERS}/index.json`;
const MARCA = /tipo-literal-ok\s*--\s*(\S.*)?$/;

/**
 * Pisos anti-vacuidade.
 *
 * O de identidades é DERIVADO do índice, não um número fixo: com `≥ 1`, perder
 * duas das três origens na leitura passaria verde, e a guarda diria "limpo"
 * procurando um terço do que devia. O de arquivos é o corpus real de `srv/`
 * com folga para crescer, e alto o bastante para acusar uma varredura que
 * pare no primeiro nível.
 */
const PISO_ARQUIVOS = 60;

/** Todo `.js` sob `srv/`, recursivo. */
function listar(raiz, rel = PASTA) {
  let entradas;
  try { entradas = fs.readdirSync(path.join(raiz, rel), { withFileTypes: true }); } catch (_e) { return []; }
  return entradas.flatMap((e) => {
    const filho = `${rel}/${e.name}`;
    if (e.isDirectory()) return listar(raiz, filho);
    return e.isFile() && e.name.endsWith('.js') ? [filho] : [];
  }).sort();
}

/**
 * As identidades vivas — lidas do índice gerado, nunca de uma lista própria.
 * Devolve também quantas entradas o índice tem, para o piso poder exigir que
 * a leitura não tenha perdido nenhuma.
 */
function identidadesDe(raiz) {
  try {
    const indice = JSON.parse(fs.readFileSync(path.join(raiz, INDICE), 'utf8'));
    const entradas = indice.adapters || [];
    return { identidades: entradas.map((a) => a.identity).filter(Boolean), noIndice: entradas.length };
  } catch (_e) { return { identidades: [], noIndice: 0 }; }
}

/** A isenção, com motivo, na linha ou no comentário colado acima. */
function isencaoDe(linhas, linha) {
  const olhar = (texto) => {
    const m = MARCA.exec(texto || '');
    if (!m) return null;
    return { declarada: true, motivo: (m[1] || '').trim() };
  };
  const naLinha = olhar(linhas[linha - 1]);
  if (naLinha) return naLinha;
  for (let i = linha - 2; i >= 0; i -= 1) {
    const texto = linhas[i] || '';
    if (!/^\s*(\/\/|\*|\/\*)/.test(texto)) return null;
    const acima = olhar(texto);
    if (acima) return acima;
  }
  return null;
}

/** O diretório do adaptador de uma identidade, como prefixo relativo. */
const casaDe = (identity) => `${DIR_ADAPTERS}/${identity}/`;

function coletar(raiz) {
  const { identidades, noIndice } = identidadesDe(raiz);
  const arquivos = listar(raiz);
  const itens = [];
  for (const rel of arquivos) {
    const cru = fs.readFileSync(path.join(raiz, rel), 'utf8');
    // Comentários mascarados, STRINGS preservadas: a identidade viaja como
    // literal de string, e é esse o alvo.
    // `\r?\n`: checkout Windows (`core.autocrlf`) entrega CRLF, e a MARCA da
    // isenção ancora em `$` — com o `\r` sobrando no fim da linha ela nunca
    // casa, e a guarda acusa uma isenção que está escrita (medido em 2026-09-23).
    const codigo = mascarar(cru, { manterStrings: true }).split(/\r?\n/);
    const linhas = cru.split(/\r?\n/);
    for (const identity of identidades) {
      if (rel.startsWith(casaDe(identity))) continue;
      // Sem sensibilidade a caixa: `'auditlog'.toUpperCase()` é a mesma
      // decisão por origem, escrita de outro jeito. As fronteiras `\b`
      // impedem que um prefixo de identificador (`auditlogClient`) case.
      const re = new RegExp(`\\b${identity}\\b`, 'i');
      codigo.forEach((texto, i) => {
        if (!re.test(texto)) return;
        const isencao = isencaoDe(linhas, i + 1);
        itens.push({ rel, linha: i + 1, identity, isento: !!isencao, motivo: isencao ? isencao.motivo : '' });
      });
    }
  }
  return { identidades, noIndice, arquivos, itens };
}

function verificar(m) {
  const problemas = [];
  for (const item of m.itens || []) {
    if (item.isento && item.motivo) continue;
    if (item.isento && !item.motivo) {
      problemas.push(problema(item.rel, item.linha,
        `isenção de identidade declarada SEM motivo (\`${item.identity}\`)`,
        'escreva o motivo depois de `--`: sem ele não há como distinguir costura deliberada de literal esquecido'));
      continue;
    }
    problemas.push(problema(item.rel, item.linha,
      `identidade de adaptador em código fora do diretório dela (\`${item.identity}\`)`,
      'mova a decisão para o adaptador, ou declare `// tipo-literal-ok -- <motivo>` na linha ou no comentário acima'));
  }
  return problemas;
}

const ITEM = (extra) => ({ rel: 'srv/lib/x.js', linha: 1, identity: 'AUDITLOG', isento: false, motivo: '', ...extra });
const MODELO = (itens) => ({ identidades: ['AUDITLOG', 'CF_EVENTS'], noIndice: 2, arquivos: new Array(PISO_ARQUIVOS).fill('srv/x.js'), itens });

const guarda = criarGuarda({
  nome: 'check-tipo-fora-do-adaptador',
  coletar,
  verificar,
  piso: (m) => {
    const lidas = (m.identidades || []).length;
    if (!lidas) return `nenhuma identidade lida de ${INDICE}: sem o índice a varredura não procura nada`;
    if (lidas !== m.noIndice) return `${lidas} identidade(s) lida(s) para ${m.noIndice} entrada(s) em ${INDICE}: a leitura perdeu origem`;
    if ((m.arquivos || []).length < PISO_ARQUIVOS) return `só ${(m.arquivos || []).length} arquivo(s) lidos de ${PASTA}/, piso ${PISO_ARQUIVOS}: a varredura perdeu o alvo`;
    return null;
  },
  sumario: (m) => {
    const isentos = (m.itens || []).filter((i) => i.isento && i.motivo).length;
    return `${m.identidades.length} identidade(s) · ${m.arquivos.length} arquivo(s) varrido(s) · ${isentos} isenção(ões) declarada(s)`;
  },
  ok: 'nenhuma identidade de adaptador em código fora do diretório dela',
  casos: [
    { nome: 'literal plantado num consumidor é acusado', modelo: MODELO([ITEM({})]), espera: 'acusa', trecho: 'srv/lib/x.js' },
    { nome: 'isenção SEM motivo é acusada', modelo: MODELO([ITEM({ isento: true, motivo: '' })]), espera: 'acusa', trecho: 'SEM motivo' },
    {
      nome: 'adaptador que nomeia OUTRO adaptador é acusado',
      modelo: MODELO([ITEM({ rel: 'srv/connectors/adapters/CF_EVENTS/normalize.js', identity: 'AUDITLOG' })]),
      espera: 'acusa',
    },
    { nome: 'controle: a MESMA linha com isenção e motivo passa', modelo: MODELO([ITEM({ isento: true, motivo: 'costura de custo único' })]), espera: 'limpo' },
    { nome: 'controle: nenhuma ocorrência é nenhum problema', modelo: MODELO([]), espera: 'limpo' },
  ],
});

// A guarda é rodada pela linha de comando; a superfície declarada é a que o
// esqueleto de guardas exercita no self-test.
module.exports = { coletar, verificar };

if (require.main === module) {
  if (process.argv.includes('--self-test')) { process.exit(guarda.selfTest() ? 0 : 1); }
  // `executar` resolve a raiz pelo argv (`raizPadrao`): a suíte a aponta para
  // uma cópia temporária passando o caminho como primeiro argumento.
  guarda.executar();
}
