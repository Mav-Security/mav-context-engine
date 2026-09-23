'use strict';

/**
 * guarda.js — o esqueleto comum das guardas executáveis deste repositório.
 *
 * ── O QUE ELE EXISTE PARA IMPEDIR ───────────────────────────────────────────
 * As seis marcas do contrato de guarda (PLAN §4.3) são iguais nas 24; o que
 * varia é `coletar()` e `verificar()`. Repetir o resto em cada arquivo produz
 * o que a revisão mediu: guardas que saem `OK` com zero itens verificados
 * (`MP22` em `check-deps`), guardas sem `selfTest()` (seis scripts deste
 * repositório) e mensagens que não levam ao ponto.
 *
 * ── AS SEIS MARCAS, E QUAL DELAS O ESQUELETO GARANTE ────────────────────────
 *
 *   1. **Raiz por parâmetro** — `raizPadrao()` devolve `process.argv[2] ||
 *      <raiz do repo>`, para que toda mutação rode numa cópia temporária e
 *      nunca na árvore medida. (esqueleto)
 *   2. **`coletar()` faz I/O, `verificar()` é puro** — a construção exige as
 *      duas funções separadas, e o self-test chama só `verificar()`. (esqueleto)
 *   3. **`selfTest()` antes da varredura** — `executar()` roda o self-test
 *      primeiro e ABORTA se ele falhar: guarda que não se prova não julga
 *      ninguém. (esqueleto)
 *   4. **Anti-vacuidade** — `piso` é OBRIGATÓRIO e o esqueleto recusa a
 *      construção sem ele. Um default (`piso: 0`) seria guarda sem piso com
 *      aparência de guarda com piso — exatamente o modo de falha que esta
 *      linha existe para fechar. (esqueleto)
 *   5. **Mensagem `arquivo:linha: o quê — o que fazer`** — `problema()` monta,
 *      e `verificar()` devolve as strings prontas. (guarda, com ajuda daqui)
 *   6. **Entrada numa cadeia executada** — `lint:guardas` no `package.json`.
 *      Não é código: é o call site, e é da guarda que entra. (guarda)
 *
 * ── POR QUE O SELF-TEST É POR MUTAÇÃO ───────────────────────────────────────
 * Cada caso positivo é a mutação que a guarda existe para morder; cada
 * controle negativo é o falso positivo que a derrubaria por ruído. Guarda só
 * com positivo passa a acusar o certo na primeira entrega legítima — e uma
 * guarda que acusa o certo é desligada pela equipe em uma semana.
 */

const path = require('node:path');

/**
 * Raiz medida: o primeiro argumento que NÃO é opção (cópia temporária), senão
 * o repositório.
 *
 * O filtro de `--opção` não é detalhe: guarda que aceita modo (`--diff HEAD`)
 * receberia `--diff` como raiz, varreria uma pasta inexistente e sairia `OK`
 * por vacuidade — o modo de falha que o piso existe para fechar, entrando pela
 * porta da frente. E pular só a opção não basta: `HEAD` também não é raiz, por
 * isso quem tem opção com valor a DECLARA — o esqueleto não adivinha.
 *
 * @param {string[]} [args] argumentos (padrão: `process.argv.slice(2)`)
 * @param {string[]} [opcoesComValor] opções cujo próximo argumento é valor
 */
function raizPadrao(args, opcoesComValor) {
  const lista = Array.isArray(args) ? args : process.argv.slice(2);
  const comValor = new Set(opcoesComValor || []);
  for (let i = 0; i < lista.length; i += 1) {
    const a = String(lista[i]);
    if (!a.startsWith('-')) { return a; }
    if (comValor.has(a)) { i += 1; }
  }
  return path.resolve(__dirname, '..', '..');
}

/**
 * Mensagem no formato do contrato: `arquivo:linha: o quê — o que fazer`.
 *
 * @param {string} arquivo caminho relativo à raiz medida
 * @param {number|null} linha 1-indexada, ou null quando a regra é do arquivo
 * @param {string} oQue o que está errado
 * @param {string} oQueFazer a saída — sem isto a mensagem vira acusação sem rumo
 * @returns {string}
 */
function problema(arquivo, linha, oQue, oQueFazer) {
  const onde = linha === null || linha === undefined ? String(arquivo) : `${arquivo}:${linha}`;
  return `${onde}: ${oQue} — ${oQueFazer}`;
}

/** Número da linha (1-indexada) de um índice de caractere. */
function linhaDe(texto, indice) {
  return texto.slice(0, indice).split('\n').length;
}

/**
 * Mascara strings e comentários preservando o comprimento.
 *
 * É a convenção que a revisão mediu duas vezes (A84, A104): `} catch (e) {`
 * dentro de string e dentro de comentário eram contados como código, e a
 * medição saía 3 onde o fixture tinha 1. Preservar o comprimento é o que
 * mantém os índices — e portanto os números de linha — válidos.
 *
 * O modo `manterStrings` apaga só comentário e regex, e preserva o conteúdo
 * das strings: é o que uma guarda de SQL cru precisa, porque ali a string É o
 * objeto de estudo — e um apóstrofo de prosa dentro de comentário, ou uma aspa
 * dentro de literal de regex, dessincronizava qualquer varredura ingênua.
 *
 * O template literal é tratado como o que ele é: TEXTO com buracos de CÓDIGO.
 * Tratá-lo como aspa comum — ler do primeiro ` até o próximo ` — inverte a
 * paridade assim que uma interpolação traz outro template dentro (`${x ? `a` :
 * b}`), e a partir dali o mascarador lê código como string e string como
 * código. O efeito não é erro: é CEGUEIRA. A varredura continua saindo `OK`
 * medindo um arquivo que ela deixou de enxergar do meio para o fim — foi assim
 * que `check-autoprova` acusou um script de não ter `selfTest()` tendo o
 * símbolo no arquivo, 30 linhas depois do primeiro template aninhado.
 *
 * @param {string} src código-fonte
 * @param {{manterStrings?: boolean}} [opcoes]
 * @returns {string} mesmo comprimento, com o que foi apagado virado em espaço
 */
function mascarar(src, opcoes) {
  const manterStrings = !!(opcoes && opcoes.manterStrings);
  let out = '';
  let i = 0;
  /**
   * Templates abertos, do mais externo ao mais interno.
   *
   * `null` = estamos no TEXTO daquele template; um número = estamos na
   * interpolação `${…}` dele, e o número é quantas chaves internas ainda faltam
   * fechar antes de o `}` seguinte devolver ao texto.
   */
  const templates = [];
  const noTexto = () => templates.length > 0 && templates[templates.length - 1] === null;
  /**
   * Palavras-chave depois das quais `/` só pode abrir REGEX, nunca dividir.
   *
   * Elas terminam em letra, e sem esta lista `return /x/` seria lido como
   * divisão — o erro simétrico ao que a lista de operadores evita.
   */
  const ESPERAM_EXPRESSAO = new Set([
    'return', 'typeof', 'instanceof', 'in', 'of', 'case', 'delete', 'void',
    'do', 'else', 'yield', 'await', 'new', 'throw',
  ]);

  /**
   * O `/` seguinte abre REGEX ou é divisão?
   *
   * Sem esta distinção, um literal como `/['"]/` — comuníssimo em guarda —
   * fazia o mascarador entrar em modo string na aspa de dentro e engolir o
   * resto do arquivo: `medir-risco-revisao.js` perdia o próprio `selfTest()`,
   * e a guarda que o media acusava um script que tinha a marca. Falso positivo
   * de guarda é o que faz a equipe desligá-la.
   *
   * A decisão é pelo último caractere significativo JÁ EMITIDO, e o que ele
   * pode ser se divide em três: operador (o `/` abre expressão, logo regex);
   * fim de valor — `)`, `]` ou identificador — (o `/` só pode dividir); e o
   * resto, onde abrir regex é o palpite conservador, porque um literal lido por
   * engano some por inteiro e um `/` de divisão lido como literal come a linha.
   * Tratar `)` como início de expressão era o segundo defeito desta função:
   * `(a.get(id) / 1000)` virava literal e apagava o resto da linha — e, dentro
   * de uma interpolação, o resto do arquivo.
   */
  function abreRegex() {
    let k = out.length - 1;
    while (k >= 0 && (out[k] === ' ' || out[k] === '\n' || out[k] === '\t' || out[k] === '\r')) { k -= 1; }
    if (k < 0) { return true; }
    const ch = out[k];
    if ('=(,:[!&|?{};+-*%<>~^'.indexOf(ch) !== -1) { return true; }
    if (ch === ')' || ch === ']') { return false; }
    if (/[A-Za-z0-9_$]/.test(ch)) {
      const palavra = (out.slice(0, k + 1).match(/[A-Za-z_$][A-Za-z0-9_$]*$/) || [''])[0];
      return ESPERAM_EXPRESSAO.has(palavra);
    }
    return true;
  }
  while (i < src.length) {
    const c = src[i];
    const d = src[i + 1];
    // ── Texto de template: só a crase fecha e só `${` abre código ───────────
    if (noTexto()) {
      if (c === '\\') { out += manterStrings ? src.slice(i, i + 2) : '  '; i += 2; continue; }
      if (c === '`') { out += manterStrings ? c : ' '; i += 1; templates.pop(); continue; }
      if (c === '$' && d === '{') {
        out += manterStrings ? '${' : '  '; i += 2;
        templates[templates.length - 1] = 0;   // daqui até o `}` par é CÓDIGO
        continue;
      }
      out += manterStrings ? c : (c === '\n' ? '\n' : ' ');
      i += 1;
      continue;
    }
    if (c === '/' && d !== '/' && d !== '*' && abreRegex()) {
      // Literal de regex: some inteiro, inclusive as aspas de dentro.
      out += ' '; i += 1;
      let emClasse = false;
      while (i < src.length && (emClasse || src[i] !== '/') && src[i] !== '\n') {
        if (src[i] === '\\') { out += '  '; i += 2; continue; }
        if (src[i] === '[') { emClasse = true; }
        if (src[i] === ']') { emClasse = false; }
        out += ' '; i += 1;
      }
      if (src[i] === '/') { out += ' '; i += 1; }
      // As flags fazem parte do literal: deixá-las visíveis punha um `g`, um `i`
      // ou um `m` solto no meio do código mascarado.
      while (i < src.length && /[dgimsuvy]/.test(src[i])) { out += ' '; i += 1; }
      continue;
    }
    if (c === '/' && d === '/') {
      while (i < src.length && src[i] !== '\n') { out += ' '; i += 1; }
      continue;
    }
    if (c === '/' && d === '*') {
      out += '  '; i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) {
        out += src[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      out += '  '; i += 2;
      continue;
    }
    // A crase ABRE um template; quem o lê é o ramo do texto, acima.
    if (c === '`') {
      out += manterStrings ? c : ' '; i += 1;
      templates.push(null);
      continue;
    }
    if (c === '"' || c === "'") {
      const aspas = c;
      out += manterStrings ? c : ' '; i += 1;
      while (i < src.length && src[i] !== aspas) {
        if (src[i] === '\\') { out += manterStrings ? src.slice(i, i + 2) : '  '; i += 2; continue; }
        out += manterStrings ? src[i] : (src[i] === '\n' ? '\n' : ' ');
        i += 1;
      }
      out += manterStrings ? (src[i] === undefined ? ' ' : src[i]) : ' '; i += 1;
      continue;
    }
    // Dentro de uma interpolação, a chave par devolve ao texto do template.
    if (templates.length > 0) {
      const topo = templates.length - 1;
      if (c === '{') { templates[topo] += 1; }
      else if (c === '}') {
        if (templates[topo] === 0) { out += manterStrings ? c : ' '; i += 1; templates[topo] = null; continue; }
        templates[topo] -= 1;
      }
    }
    out += c; i += 1;
  }
  return out;
}

/**
 * Monta uma guarda com as marcas do contrato.
 *
 * @param {object} spec
 * @param {string} spec.nome usado no prefixo das mensagens (`[nome] …`)
 * @param {function} spec.coletar `(raiz) => modelo` — o ÚNICO ponto de I/O
 * @param {function} spec.verificar `(modelo) => string[]` — puro, testável
 * @param {function} spec.piso `(modelo) => string|null` — OBRIGATÓRIO; devolve
 *   a frase da vacuidade quando o corpus não dá para medir, ou null
 * @param {function} spec.sumario `(modelo) => string` — o que foi medido
 * @param {string[]} [spec.opcoesComValor] opções cujo próximo argumento é valor
 *   (`['--diff']`) — o que impede o valor da opção de virar a raiz medida
 * @param {Array} spec.casos casos do self-test: `{ nome, modelo, espera }`,
 *   onde `espera` é `'acusa'` ou `'limpo'`
 * @returns {{executar: function, verificar: function, selfTest: function}}
 */
function criarGuarda(spec) {
  const s = spec || {};
  for (const campo of ['nome', 'coletar', 'verificar', 'piso', 'sumario']) {
    if (!s[campo]) {
      throw new Error(`criarGuarda: '${campo}' é obrigatório — guarda sem ${campo} não cumpre o contrato §4.3`);
    }
  }
  if (typeof s.piso !== 'function') {
    throw new Error("criarGuarda: 'piso' tem de ser função — um piso constante não vê o corpus vazio");
  }
  if (!Array.isArray(s.casos) || s.casos.length < 2) {
    throw new Error(
      "criarGuarda: 'casos' precisa de pelo menos DOIS — um positivo (a mutação que a guarda morde) " +
      'e um controle negativo (o falso positivo que a derrubaria por ruído)'
    );
  }
  const temPositivo = s.casos.some((c) => c.espera === 'acusa');
  const temNegativo = s.casos.some((c) => c.espera === 'limpo');
  if (!temPositivo || !temNegativo) {
    throw new Error("criarGuarda: o self-test precisa de caso 'acusa' E caso 'limpo'");
  }

  function selfTest() {
    let falhas = 0;
    for (const caso of s.casos) {
      const problemas = s.verificar(caso.modelo);
      const acusou = problemas.length > 0;
      const esperado = caso.espera === 'acusa';
      if (acusou !== esperado || (caso.trecho && !problemas.some((p) => String(p).includes(caso.trecho)))) {
        falhas += 1;
        process.stderr.write(
          `[${s.nome}] self-test FALHOU em '${caso.nome}': esperado ${caso.espera}, ` +
          `obtido ${acusou ? 'acusa' : 'limpo'}${acusou ? ` (${problemas[0]})` : ''}\n`
        );
      }
    }
    if (falhas) {
      process.stderr.write(`[${s.nome}] self-test FALHOU — ${falhas} caso(s); a guarda não julga ninguém sem se provar.\n`);
      return false;
    }
    const iPos = s.casos.filter((c) => c.espera === 'acusa').length;
    const iNeg = s.casos.length - iPos;
    console.log(`[${s.nome}] self-test OK — ${iPos} mutação(ões) detectada(s), ${iNeg} controle(s) negativo(s) limpo(s)`);
    return true;
  }

  function executar() {
    // O self-test vem ANTES da varredura: guarda que não se prova não julga.
    if (!selfTest()) { process.exit(1); }

    // A guarda DECLARA as opções com valor (`--diff HEAD`); sem isso o valor
    // da opção viraria a raiz medida e a varredura mediria uma pasta vazia.
    const raiz = raizPadrao(undefined, s.opcoesComValor);
    const modelo = s.coletar(raiz);
    console.log(`[${s.nome}] ${s.sumario(modelo)}`);

    const vacuidade = s.piso(modelo);
    if (vacuidade) {
      console.log(`[${s.nome}] FALHA — ${vacuidade}`);
      process.exit(1);
    }

    const problemas = s.verificar(modelo);
    if (problemas.length) {
      console.log(`[${s.nome}] FALHA — ${problemas.length} problema(s):`);
      for (const p of problemas) { console.log('    ' + p); }
      process.exit(1);
    }
    console.log(`[${s.nome}] OK — ${s.ok || 'nenhum problema'}`);
    process.exit(0);
  }

  return { executar, selfTest, verificar: s.verificar, coletar: s.coletar };
}

/** O self-test DO ESQUELETO — rodado por `node scripts/lib/guarda.js --self-test`. */
function selfTestDoEsqueleto() {
  let falhas = 0;
  const casosOk = [
    { nome: 'positivo', modelo: { x: 1 }, espera: 'acusa' },
    { nome: 'negativo', modelo: { x: 0 }, espera: 'limpo' },
  ];
  const base = {
    nome: 'fixture',
    coletar: () => ({ x: 0 }),
    verificar: (m) => (m.x ? ['problema'] : []),
    piso: () => null,
    sumario: () => 'fixture',
    casos: casosOk,
  };

  function recusa(nome, patch, trechoEsperado) {
    try {
      criarGuarda({ ...base, ...patch });
      falhas += 1;
      process.stderr.write(`FAIL  ${nome}: a construção foi ACEITA e devia ter sido recusada\n`);
    } catch (e) {
      if (String(e.message).indexOf(trechoEsperado) === -1) {
        falhas += 1;
        process.stderr.write(`FAIL  ${nome}: recusou por outro motivo — ${e.message}\n`);
      } else {
        console.log(`  ok  ${nome}`);
      }
    }
  }

  // O caso que dá nome a esta linha: piso não tem default.
  recusa('construção SEM piso é recusada', { piso: undefined }, "'piso' é obrigatório");
  recusa('piso constante é recusado (não vê corpus vazio)', { piso: 0 }, "'piso' é obrigatório");
  recusa('self-test só com positivo é recusado', { casos: [casosOk[0], { ...casosOk[0], nome: 'outro' }] }, "'limpo'");
  recusa('self-test só com negativo é recusado', { casos: [casosOk[1], { ...casosOk[1], nome: 'outro' }] }, "'acusa'");
  recusa('self-test com um caso só é recusado', { casos: [casosOk[0]] }, 'pelo menos DOIS');

  // Controle negativo: a construção completa passa.
  try {
    const g = criarGuarda(base);
    if (typeof g.executar !== 'function') { throw new Error('sem executar()'); }
    console.log('  ok  controle: construção completa é aceita');
  } catch (e) {
    falhas += 1;
    process.stderr.write(`FAIL  controle: a construção completa foi recusada — ${e.message}\n`);
  }

  // A raiz por parâmetro não pode confundir MODO com RAIZ: `--diff HEAD` como
  // raiz apontaria para uma pasta inexistente, e a guarda sairia limpa por
  // vacuidade em vez de medir o repositório.
  if (raizPadrao(['--diff', 'HEAD'], ['--diff']) !== path.resolve(__dirname, '..', '..')) {
    falhas += 1;
    process.stderr.write('FAIL  raizPadrao: tomou a opção --diff (ou o valor dela) como raiz medida\n');
  } else if (raizPadrao(['/tmp/copia', '--diff', 'HEAD'], ['--diff']) !== '/tmp/copia') {
    falhas += 1;
    process.stderr.write('FAIL  raizPadrao: ignorou a raiz explícita passada antes da opção\n');
  } else {
    console.log('  ok  raizPadrao: opção com valor não vira raiz, e a raiz explícita continua valendo');
  }

  // O mascarador: literal de REGEX com aspas dentro não pode virar string
  // aberta — foi assim que `medir-risco-revisao.js` perdeu o próprio
  // `selfTest()` na varredura e a guarda acusou um script que tinha a marca.
  const comRegex = ['const re = /[\'"]/;', 'function selfTest() {}'].join('\n');
  if (!/function\s+selfTest\s*\(/.test(mascarar(comRegex))) {
    falhas += 1;
    process.stderr.write('FAIL  mascarar: literal de regex com aspas engoliu o código seguinte\n');
  } else {
    console.log("  ok  mascarar: literal de regex com aspas dentro não abre string");
  }

  // O modo `manterStrings`: o comentário some, a string fica. Sem ele, uma
  // guarda de SQL cru que lê literais se perde no primeiro apóstrofo de prosa
  // dentro de comentário — e passa a acusar texto em português como alias.
  {
    const fonte = "// as conversas dos colegas\nconst q = 'SELECT x AS n FROM t';";
    const visto = semComentarios(fonte);
    if (visto.length !== fonte.length) {
      falhas += 1;
      process.stderr.write('FAIL  semComentarios: comprimento mudou\n');
    } else if (/conversas/.test(visto) || !/SELECT x AS n FROM t/.test(visto)) {
      falhas += 1;
      process.stderr.write('FAIL  semComentarios: apagou a string ou manteve o comentário\n');
    } else {
      console.log('  ok  semComentarios: comentário some, string fica, comprimento se mantém');
    }
  }

  // O mascarador: string e comentário não são código (A84/A104).
  const src = 'const a = "} catch (e) {"; // } catch (e) {\n} catch (e) {';
  const mascarado = mascarar(src);
  const conta = (s2) => (s2.match(/\}\s*catch\s*\(/g) || []).length;
  if (mascarado.length !== src.length) {
    falhas += 1;
    process.stderr.write(`FAIL  mascarar: comprimento mudou (${src.length} → ${mascarado.length}), os números de linha ficariam errados\n`);
  } else if (conta(mascarado) !== 1) {
    falhas += 1;
    process.stderr.write(`FAIL  mascarar: contou ${conta(mascarado)} blocos, esperado 1 (string e comentário não são código)\n`);
  } else {
    console.log('  ok  mascarar: string e comentário saem da conta, e o comprimento se mantém');
  }

  if (falhas) {
    process.stderr.write(`\n[guarda] self-test FALHOU — ${falhas} caso(s).\n`);
    return 1;
  }
  console.log('\n[guarda] self-test OK — 10 caso(s), nenhum falhou.\n');
  return 0;
}

/** Só comentário e regex somem; a string fica inteira. */
function semComentarios(src) { return mascarar(src, { manterStrings: true }); }

module.exports = { criarGuarda, raizPadrao, problema, linhaDe, mascarar, semComentarios, selfTestDoEsqueleto };

if (require.main === module) {
  process.exit(selfTestDoEsqueleto());
}
