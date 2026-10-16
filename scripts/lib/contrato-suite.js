'use strict';

/**
 * contrato-suite.js — o contrato de saída de uma suíte, em UMA sede.
 *
 * Quem lê daqui: `scripts/run-all-tests.js` (decide o veredito em runtime),
 * `scripts/check-harness.js` (decide o mecanismo no fonte, antes de a bateria
 * rodar) e `scripts/check-exports-sem-consumidor.js` (a suíte que delega ao
 * harness de avaliação afirma). Duas cópias do mesmo regex divergiriam na primeira correção que
 * alcançasse só uma delas — é a classe D8 do catálogo de revisão, medida neste
 * repositório em `srv/lib/job-queue.js` × `srv/lib/retention.js` (achado A140).
 *
 * A LINHA DE FECHO
 * ----------------
 * Toda suíte imprime, ao chegar ao fim, o total executado:
 *
 *     OK — <N> caso(s), nenhum falhou.        |        <N> caso(s) falharam.
 *
 * ou, nas suítes que vêm do template — o harness de avaliação de IA e as guardas
 * dele —, a forma de lá, que traz o mesmo total:
 *
 *     Resultado: <N> passed, <M> failed
 *
 * Ela existe porque código de saída 0 não distingue "passou" de "não rodou":
 * boot que lança sob `cds.test` sai 0 com `tests 0`, e promessa que nunca
 * assenta sai 0 em silêncio (achados A3 e A38). O total é parte do contrato —
 * sem ele, uma suíte que executa zero casos ainda diria "nenhum falhou".
 */

/**
 * Casa a linha de fecho em qualquer uma das quatro formas em uso no repositório.
 * A quarta casa a saída impressa (`Resultado: 3 passed, 0 failed`) e o fonte que a
 * monta com `${…}` — a guarda do harness lê o fonte, o runner lê a saída.
 */
const FECHO_RE = /caso\(s\), nenhum falhou\.|caso\(s\) falharam\.|nenhum caso falhou\.|Resultado: (?:\d+|\$\{[^}]+\}) passed, (?:\d+|\$\{[^}]+\}) failed/;

/**
 * Remove comentários de JS **preservando** o conteúdo das strings.
 * Use quando o que se procura vive numa string — a própria linha de fecho.
 * (Mesma semântica de `scripts/medir-risco-revisao.js`.)
 */
function semComentarios(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') { const j = src.indexOf('*/', i + 2); i = j < 0 ? n : j + 2; continue; }
    if (c === '"' || c === "'" || c === '`') {
      out += c; i++;
      while (i < n && src[i] !== c) {
        if (src[i] === '\\' && i + 1 < n) { out += src[i] + src[i + 1]; i += 2; continue; }
        out += src[i]; i++;
      }
      if (i < n) { out += src[i]; i++; }
      continue;
    }
    out += c; i++;
  }
  return out;
}

/**
 * Remove comentários **e esvazia** o conteúdo das strings, preservando as aspas
 * e as quebras de linha (para que o número da linha continue verdadeiro).
 * Use quando o que se procura é uma CHAMADA: `.unref()` dentro de uma string é
 * texto, não código, e acusá-lo é o falso positivo que derruba uma guarda por
 * ruído (PROMPT_GUIDE §6.7).
 */
function codigoNu(src) {
  const semCom = semComentarios(src);
  let out = '';
  let i = 0;
  const n = semCom.length;
  while (i < n) {
    const c = semCom[i];
    if (c === '"' || c === "'" || c === '`') {
      out += c; i++;
      while (i < n && semCom[i] !== c) {
        if (semCom[i] === '\\' && i + 1 < n) { i += 2; continue; }
        if (semCom[i] === '\n') out += '\n';          // a contagem de linhas não pode mudar
        i++;
      }
      if (i < n) { out += semCom[i]; i++; }
      continue;
    }
    out += c; i++;
  }
  return out;
}

/**
 * A suíte que DELEGA o veredito ao harness de avaliação de IA
 * (`test/evals/support/eval-harness.js`): chama o `avaliar(…)` DELE — tirado do
 * `require` do harness por desestruturação, ou chamado no módulo que o `require`
 * devolveu —, que imprime o fecho e encerra com 0 ou 1. Um `avaliar` próprio, ou
 * o harness requerido sem a chamada, não delega nada. É o fecho da suíte para
 * `check-harness` (regra a) e a asserção dela para `check-exports-sem-consumidor`
 * (regra c). O caminho do `require` vive numa string — procurado com as strings
 * preservadas —, e a chamada não pode ser texto — procurada com elas esvaziadas.
 */
function delegaAoHarnessDeAvaliacao(src) {
  const comTexto = semComentarios(src);
  const codigo = codigoNu(src);
  const REQUIRE = String.raw`require\(\s*['"\x60][^'"\x60]*support\/eval-harness(?:\.js)?['"\x60]\s*\)`;
  const desestruturado = new RegExp(String.raw`\{[^}]*\bavaliar\b[^}]*\}\s*=\s*` + REQUIRE).test(comTexto)
    && !/\b(?:function\s+avaliar|(?:const|let|var)\s+avaliar)\b/.test(codigo)
    && /\bavaliar\s*\(/.test(codigo);
  const modulo = comTexto.match(new RegExp(String.raw`\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*` + REQUIRE));
  const pelaVariavel = !!modulo && new RegExp(String.raw`\b${modulo[1]}\.avaliar\s*\(`).test(codigo);
  return desestruturado || pelaVariavel;
}

module.exports = { FECHO_RE, semComentarios, codigoNu, delegaAoHarnessDeAvaliacao };
