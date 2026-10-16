#!/usr/bin/env node
'use strict';

/**
 * check-exports-sem-consumidor.js — superfície declarada sem leitor reprova.
 *
 * ── O QUE ESTA GUARDA EXISTE PARA IMPEDIR ───────────────────────────────────
 * A invariante 11 do `AGENTS.md` ([cap-backend §4 r6](../docs/standards/cap-backend.md))
 * diz que nada sem consumidor entra ATIVO no artefato. Até aqui isso era
 * disciplina: a revisão dos módulos de maior risco encontrou 47 nomes
 * exportados sem nenhum leitor em 16 arquivos, um conjunto canônico reescrito
 * como literal noutro módulo, um arquivo de teste que o runner nunca descobre e
 * uma coluna de schema só escrita — cada um deles verde em toda a suíte.
 *
 * Código morto não é sujeira: é **afirmação falsa**. Quem lê `module.exports`
 * conclui que aquilo é usado, e a próxima entrega mantém vivo o que já morreu.
 *
 * ── AS SEIS REGRAS ──────────────────────────────────────────────────────────
 *   (a) nome exportado sem NENHUM consumidor fora do próprio módulo;
 *   (b) conjunto exportado reescrito como literal noutro arquivo (uma sede,
 *       um conjunto) — foi assim que `TERMINAL` divergiu entre a fila e a
 *       retenção sem nenhuma suíte ver;
 *   (c) arquivo em `test/` que o runner não descobre (`scripts/run-all-tests.js`
 *       só varre `test-*.js`) ou que não tem asserção — arquivo que não roda
 *       parece cobertura e não é;
 *   (d) coluna de `db/schema.cds` com escritor em `srv/`/`mtx/` e nenhum
 *       leitor — **leitor consome, escritor não** (foi assim que
 *       `AiConsumptionCounters.operationGroup` virou DT);
 *   (e) marcador `PENDENTE-CONSUMIDOR(<frente>)` cuja frente não existe, ou
 *       cujo par já está em `docs/work/done/` — o marcador morre com a frente;
 *   (f) `--diff <ref>` restringe o relatório ao que o diff tocou: é a triagem
 *       da última ETAPA de todo PROMPT (TEMPLATE_PROMPT N+1.0), e sai vazia na
 *       árvore limpa.
 *
 * Exceção declarada: símbolo COMENTADO ao lado de um marcador válido não é
 * erro em (a) nem em (d) — é exatamente o que a invariante 11 manda fazer.
 *
 * ── TOLERÂNCIAS DECLARADAS (o que esta guarda NÃO promete) ──────────────────
 * - Consumo por acesso dinâmico (`mod[nome]`) não é visto: a guarda acusa, e a
 *   saída é declarar o consumidor. Preferimos o falso positivo raro ao silêncio.
 * - Em (a) e (b) o corpus é lido MASCARADO (string e comentário não são
 *   código): citar o nome num comentário não o mantém vivo — foi o que
 *   inflou a medição de `medir-risco-revisao` antes da correção A104/A105.
 * - Em (d) o corpus é lido CRU, porque nome de coluna viaja dentro de string
 *   (`columns: ['x']`) e mascarar apagaria o leitor real.
 *
 * Uso:
 *   node scripts/check-exports-sem-consumidor.js [raiz]
 *   node scripts/check-exports-sem-consumidor.js [raiz] --diff HEAD
 */

const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { execFileSync } = require('node:child_process');
const { criarGuarda, problema, mascarar } = require('./lib/guarda');
const { delegaAoHarnessDeAvaliacao } = require('./lib/contrato-suite');

const PASTAS_JS = ['srv', 'mtx', 'db', 'scripts', 'test'];
const PODA = new Set(['node_modules', 'gen', 'dist', '.git', 'temp', 'coverage']);

/** Piso anti-vacuidade: menos que isto é árvore movida, não repositório limpo. */
const PISO_ARQUIVOS = 80;
const PISO_EXPORTS = 100;
const PISO_COLUNAS = 40;
const PISO_TESTES = 20;

/**
 * Afirmar é poder reprovar: `assert`, exceção, o contrato de saída do runner
 * (0 = PASS, ≠ 0 = FAIL), que várias suítes usam direto, ou a delegação ao harness
 * de avaliação de IA, que reprova com 1 (a mesma que `check-harness` aceita como fecho).
 */
function assercaoDe(cru, mascarado = mascarar(cru)) {
  return /\bassert\b|\bthrow new Error\b|process\.exitCode\s*=\s*[1-9]|process\.exit\(\s*[1-9]/.test(mascarado)
    || delegaAoHarnessDeAvaliacao(cru);
}

// ── Coleta (o único ponto de I/O) ────────────────────────────────────────────

function listarArquivos(raiz, pastas, extensoes) {
  const out = [];
  const walk = (dir) => {
    let entradas;
    try { entradas = fs.readdirSync(dir, { withFileTypes: true }); } catch (_e) { return; }
    for (const e of entradas.sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      if (PODA.has(e.name)) { continue; }
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) { walk(abs); continue; }
      if (extensoes.some((x) => e.name.endsWith(x))) {
        out.push(path.relative(raiz, abs).split(path.sep).join('/'));
      }
    }
  };
  for (const p of pastas) { walk(path.join(raiz, p)); }
  return out;
}

/** Nomes que o arquivo declara em `module.exports` / `exports.x`. */
function exportsReaisDe(fonte, carregar) {
  const arquivo = __filename + '.fixture';
  const modulo = new Module(arquivo);
  if (!carregar) modulo._compile(fonte, arquivo);
  return Object.keys(carregar ? carregar() : modulo.exports);
}

function exportsDe(mascarado) {
  const achados = [];
  const bloco = /module\.exports\s*=\s*\{([\s\S]*?)\}\s*;/g;
  let m;
  while ((m = bloco.exec(mascarado)) !== null) {
    const base = m.index + m[0].indexOf('{') + 1;
    // O `$` no lookahead não é zelo: sem ele o ÚLTIMO nome de um bloco de uma
    // linha só (`module.exports = { a, b, c };`) nunca era lido, e uma classe
    // inteira de exports ficava fora da medição.
    const re = /(^|[,{\s])([A-Za-z_$][A-Za-z0-9_$]*)\s*(?=[,:}\n]|$)/g;
    let n;
    while ((n = re.exec(m[1])) !== null) {
      achados.push({ nome: n[2], indice: base + n.index + n[1].length });
    }
  }
  const solto = /(?:^|[^.\w])(?:module\.)?exports\.([A-Za-z_$][A-Za-z0-9_$]*)\s*=/g;
  while ((m = solto.exec(mascarado)) !== null) {
    achados.push({ nome: m[1], indice: m.index });
  }
  return achados;
}

/**
 * O que o arquivo importa do próprio repositório.
 *
 * Duas formas contam, e a segunda custou caro: o literal relativo
 * (`require('./x')`) e o caminho MONTADO a partir da raiz
 * (`require(path.join(ROOT, 'srv/lib/x.js'))`), que é como toda a suíte deste
 * repositório importa o código medido. Ler só a primeira forma fez a guarda
 * declarar mortos 15 símbolos que a suíte exercita a cada execução — e a
 * poda derrubou seis suítes de uma vez.
 */
function requiresDe(raiz, rel, mascarado, cru) {
  const out = new Set();
  // O alvo do require é STRING — some no mascarado, então lê-se do cru; o
  // mascarado serve só para saber que a chamada não é comentário.
  const re = /require\(([^)]*)\)/g;
  let m;
  while ((m = re.exec(cru)) !== null) {
    if (mascarado.slice(Math.max(0, m.index - 2), m.index + 8).indexOf('require') === -1) { continue; }
    const base = path.dirname(path.join(raiz, rel));
    for (const literal of m[1].match(/'[^']+'|"[^"]+"/g) || []) {
      const alvo = literal.slice(1, -1);
      if (alvo.indexOf('/') === -1 && !alvo.endsWith('.js')) { continue; }
      let achou = false;
      for (const raizDeBusca of [base, path.join(raiz, path.dirname(rel)), raiz]) {
        for (const tentativa of [alvo, alvo + '.js', path.join(alvo, 'index.js')]) {
          const abs = path.resolve(raizDeBusca, tentativa);
          if (!abs.startsWith(path.resolve(raiz))) { continue; }
          if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
            out.add(path.relative(raiz, abs).split(path.sep).join('/'));
            achou = true;
            break;
          }
        }
        if (achou) { break; }
      }
    }
  }

  // Terceira forma, a da suíte: o caminho é MONTADO numa constante
  // (`const MOD = path.resolve(__dirname, '..', '..', 'srv', 'lib', 'x.js')`)
  // e só depois entregue ao `require`. Os segmentos são strings; juntá-los na
  // ordem e resolver contra a pasta do arquivo reencontra o alvo.
  const montado = /path\.(?:resolve|join)\(([^)]*)\)/g;
  while ((m = montado.exec(cru)) !== null) {
    const segmentos = (m[1].match(/'[^']*'|"[^"]*"/g) || []).map((x) => x.slice(1, -1));
    if (!segmentos.length) { continue; }
    const alvo = segmentos.join('/');
    if (!alvo.endsWith('.js')) { continue; }
    const base = path.dirname(path.join(raiz, rel));
    for (const raizDeBusca of [base, raiz]) {
      const abs = path.resolve(raizDeBusca, alvo);
      if (!abs.startsWith(path.resolve(raiz))) { continue; }
      if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
        out.add(path.relative(raiz, abs).split(path.sep).join('/'));
        break;
      }
    }
  }

  // Quarta forma, a do guard-do-guard do harness de avaliação (cópia literal
  // do template): o caminho passa por constantes ENCADEADAS
  // (`const ROOT = path.resolve(__dirname, '..', '..')` →
  // `const SUPORTE = path.join(ROOT, 'test', 'evals', 'support')` →
  // `const HARNESS = path.join(SUPORTE, 'eval-harness.js')`), e só a última
  // chega ao `require`. Sem esta forma, o harness ficava sem importador e os
  // nomes que a suíte dele cita eram dados por mortos. Cada chamada se resolve
  // na ordem do arquivo, ancorada em `__dirname` ou numa constante já
  // resolvida, com os demais argumentos literais; qualquer outro argumento a
  // deixa sem valor — e constante sem valor não importa nada.
  const constantes = new Map();
  const dirDoArquivo = path.dirname(path.join(raiz, rel));
  const encadeada = /(?:const\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*)?path\.(?:resolve|join)\(([^)]*)\)/g;
  while ((m = encadeada.exec(cru)) !== null) {
    // Comentário e string somem no mascarado: a chamada só conta se é código.
    if (mascarado.slice(m.index, m.index + 4) !== cru.slice(m.index, m.index + 4)) { continue; }
    const [ancora, ...resto] = m[2].split(',').map((a) => a.trim()).filter(Boolean);
    const base = ancora === '__dirname' ? dirDoArquivo : constantes.get(ancora);
    if (!base || !resto.every((a) => /^'[^']*'$|^"[^"]*"$/.test(a))) { continue; }
    const abs = path.resolve(base, ...resto.map((a) => a.slice(1, -1)));
    if (m[1]) { constantes.set(m[1], abs); }
    if (!abs.endsWith('.js') || !abs.startsWith(path.resolve(raiz))) { continue; }
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      out.add(path.relative(raiz, abs).split(path.sep).join('/'));
    }
  }
  return [...out];
}

/** Identificadores citados no arquivo (mascarado — comentário e string fora). */
function identificadoresDe(mascarado) {
  return [...new Set(mascarado.match(/[A-Za-z_$][A-Za-z0-9_$]*/g) || [])];
}

/** Membros mínimos de um conjunto para ele ter sede: dois já divergem. */
const MEMBROS_MINIMOS = 2;

/**
 * Todo array SÓ de strings com ≥2 membros, com o rótulo que o precede.
 *
 * O rótulo não é só cosmético: é por ele que a sede (`const TERMINAL = [...]`,
 * exportada) se distingue da cópia (`where: { status: { in: [...] } }`). A
 * divergência que a revisão mediu era exatamente entre essas duas formas — uma
 * com nome, a outra anônima dentro de um objeto.
 */
function conjuntosDe(cru) {
  const out = [];
  const re = /\[([^\][]*)\]/g;
  let m;
  while ((m = re.exec(cru)) !== null) {
    const dentro = m[1].trim();
    if (!dentro) { continue; }
    const membros = (dentro.match(/'[^']*'|"[^"]*"/g) || []).map((s) => s.slice(1, -1));
    if (membros.length < MEMBROS_MINIMOS) { continue; }
    // Só conta se o array é INTEIRAMENTE de strings: `[a, 'b']` é outra coisa.
    if (dentro.replace(/'[^']*'|"[^"]*"/g, '').replace(/[\s,]/g, '') !== '') { continue; }
    const antes = cru.slice(Math.max(0, m.index - 60), m.index);
    const rotulo = antes.match(/([A-Za-z_$][A-Za-z0-9_$]*)\s*[:=]\s*(?:Object\.freeze\(\s*)?(?:new\s+Set\(\s*)?$/);
    // Os membros ficam NA ORDEM em que aparecem: ordenar aqui faria
    // `CRIT_SEVERITY` (mais grave primeiro) e `CRIT_DISPLAY_ORDER` (mais
    // brando primeiro) virarem o mesmo conjunto — e a guarda mandaria fundir
    // duas constantes que o renderer mantém separadas de propósito.
    out.push({ nome: rotulo ? rotulo[1] : '(anônimo)', membros, indice: m.index });
  }
  return out;
}

/**
 * Marcadores da invariante 11, com a frente citada.
 *
 * Só conta marcador em COMENTÁRIO. O marcador nasce ao lado do símbolo
 * comentado; a mesma palavra dentro de string ou de regex é o código que FALA
 * sobre a gramática — foi o que esta guarda acusou de si mesma na primeira
 * varredura, nas duas linhas em que monta a própria mensagem.
 */
function marcadoresDe(cru) {
  const out = [];
  const re = /PENDENTE-CONSUMIDOR\(([^)]*)\)/g;
  let m;
  while ((m = re.exec(cru)) !== null) {
    const inicioDaLinha = cru.lastIndexOf('\n', m.index) + 1;
    const antes = cru.slice(inicioDaLinha, m.index);
    const emComentario = antes.indexOf('//') !== -1 || /^\s*(\*|\/\*)/.test(antes);
    if (!emComentario) { continue; }
    out.push({ frente: m[1].trim(), indice: m.index });
  }
  return out;
}

/** Ids de DT que EXISTEM no registry consolidado — DT inventada não isenta. */
function dtsRegistradas(raiz) {
  try {
    const texto = fs.readFileSync(path.join(raiz, 'docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md'), 'utf8');
    return [...new Set(texto.match(/DT-[A-Z0-9-]+/g) || [])];
  } catch (_e) { return []; }
}

/**
 * A DT citada na coluna ou no comentário logo acima dela.
 *
 * É a segunda exceção declarada de (d): coluna que JÁ tem dívida nomeada com
 * gatilho não precisa ser acusada de novo a cada varredura — mas a dívida tem
 * de existir no registry, senão a isenção seria uma string qualquer ao lado do
 * campo.
 */
function dtAoLado(linhas, linha, registradas) {
  for (let i = linha - 1; i >= 0 && i >= linha - 6; i -= 1) {
    const texto = linhas[i] || "";
    if (i !== linha - 1 && !/^\s*(\/\/|\*|\/\*)/.test(texto)) { break; }
    const m = texto.match(/DT-[A-Z0-9-]+/);
    if (m && registradas.includes(m[0])) { return m[0]; }
  }
  return null;
}

/**
 * O que cada serviço EXPÕE de cada entidade — porque projeção servida é
 * leitor.
 *
 * Sem isto, toda coluna de trilha (`changedBy`, `emittedAt`, `requestedBy`)
 * era acusada: o backend as escreve e nenhum código as lê, mas o cliente as
 * recebe pela projeção inteira. Guarda que acusa o correto é desligada.
 *
 * @returns {object} `{ Entidade: { tudo: boolean, excluindo: string[], colunas: string[] } }`
 */
function projecoesDe(textosCds) {
  const out = {};
  const re = /entity\s+\w+\s+as\s+(?:projection\s+on|select\s+from)\s+(?:[A-Za-z_][\w.]*\.)?([A-Za-z_]\w*)/g;
  for (const texto of textosCds) {
    let m;
    while ((m = re.exec(texto)) !== null) {
      const entidade = m[1];
      const alvo = out[entidade] || (out[entidade] = { tudo: false, excluindo: [], colunas: [] });
      let i = m.index + m[0].length;
      while (i < texto.length && /\s/.test(texto[i])) { i += 1; }
      if (texto.slice(i, i + 9) === "excluding") {
        alvo.tudo = true;
        const ini = texto.indexOf("{", i);
        const fim = texto.indexOf("}", ini);
        alvo.excluindo.push(...(texto.slice(ini + 1, fim).match(/[A-Za-z_]\w*/g) || []));
      } else if (texto[i] === "{") {
        let nivel = 0;
        let fim = i;
        for (; fim < texto.length; fim += 1) {
          if (texto[fim] === "{") { nivel += 1; }
          else if (texto[fim] === "}") { nivel -= 1; if (nivel === 0) { break; } }
        }
        const bloco = texto.slice(i + 1, fim);
        alvo.colunas.push(...(bloco.match(/[A-Za-z_]\w*/g) || []));
        // `{ *, alias … }` expõe TUDO: ler a lista de aliases como se fosse a
        // lista de colunas deixaria de fora justamente as colunas que o `*`
        // traz — foi assim que `AiTraces.promptId`, servido ao cliente, foi
        // acusado de não ter leitor.
        if (/(^|[\s,])\*(\s|,|$)/.test(bloco)) { alvo.tudo = true; }
        let j = fim + 1;
        while (j < texto.length && /\s/.test(texto[j])) { j += 1; }
        if (texto.slice(j, j + 9) === "excluding") {
          const ini = texto.indexOf("{", j);
          const cabo = texto.indexOf("}", ini);
          alvo.excluindo.push(...(texto.slice(ini + 1, cabo).match(/[A-Za-z_]\w*/g) || []));
        }
      } else {
        alvo.tudo = true;
      }
    }
  }
  return out;
}

/** Colunas declaradas por entidade em `db/schema.cds`. */
function colunasDe(cds) {
  const out = [];
  const entidade = /\bentity\s+([A-Za-z_][A-Za-z0-9_]*)\s*[^{]*\{/g;
  let m;
  while ((m = entidade.exec(cds)) !== null) {
    let i = cds.indexOf('{', m.index);
    let nivel = 0;
    let fim = i;
    for (; fim < cds.length; fim += 1) {
      if (cds[fim] === '{') { nivel += 1; }
      else if (cds[fim] === '}') { nivel -= 1; if (nivel === 0) { break; } }
    }
    const corpo = cds.slice(i + 1, fim);
    const campo = /(?:^|\n)\s*(?:key\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*:/g;
    let c;
    while ((c = campo.exec(corpo)) !== null) {
      out.push({ entidade: m[1], coluna: c[1], indice: i + 1 + c.index });
    }
  }
  return out;
}

/** Quantas vezes a coluna aparece como ESCRITA e como LEITURA fora do schema. */
function ocorrenciasDeColuna(coluna, textos) {
  let escrita = 0;
  let leitura = 0;
  const todas = new RegExp('(^|[^.\\w$])' + coluna + '(?![A-Za-z0-9_$])|\\.' + coluna + '(?![A-Za-z0-9_$])', 'g');
  const chave = new RegExp('(^|[^.\\w$])' + coluna + '\\s*:', '');
  const atribui = new RegExp('\\.' + coluna + '\\s*=(?!=)', '');
  for (const texto of textos) {
    let m;
    while ((m = todas.exec(texto)) !== null) {
      const trecho = texto.slice(m.index, m.index + coluna.length + 6);
      if (chave.test(trecho) || atribui.test(trecho)) { escrita += 1; } else { leitura += 1; }
    }
  }
  return { escrita, leitura };
}

/** Frentes conhecidas: nome de PLAN, id `F<n>`/`IA-F<n>` do master, seção do roteiro. */
function frentesDe(raiz) {
  const vivas = new Set();
  const arquivadas = new Set();
  const ler = (p) => { try { return fs.readFileSync(path.join(raiz, p), 'utf8'); } catch (_e) { return ''; } };
  const listar = (p) => { try { return fs.readdirSync(path.join(raiz, p)); } catch (_e) { return []; } };

  for (const f of listar('docs/work')) {
    if (/^PLAN_.*\.md$/.test(f)) { vivas.add(f.replace(/\.md$/, '')); }
  }
  for (const f of listar('docs/work/done')) {
    if (/^PLAN_.*\.md$/.test(f)) { arquivadas.add(f.replace(/\.md$/, '')); }
  }

  const master = ler('docs/work/PLAN_CTX_MASTER.md');
  const roteiro = ler('docs/ROTEIRO_IMPLEMENTACAO.md');
  // Id de frente na tabela do master (`| F5b | ...`) e na do trilho de IA.
  for (const m of master.matchAll(/^\|\s*((?:IA-)?F\d+[a-z]?)\s*\|\s*\[?`?(PLAN_[A-Z0-9_]+)?/gm)) {
    const id = m[1];
    const plano = m[2];
    if (plano && arquivadas.has(plano) && !vivas.has(plano)) { arquivadas.add(id); } else { vivas.add(id); }
  }
  for (const m of roteiro.matchAll(/^#+\s*[\d.]+[a-z]?\s+((?:IA-)?F\d+[a-z]?)\b/gm)) {
    if (!arquivadas.has(m[1])) { vivas.add(m[1]); }
  }
  return { vivas: [...vivas], arquivadas: [...arquivadas] };
}

/** Arquivos tocados por `git diff --name-only <ref>`; null quando sem `--diff`. */
function arquivosDoDiff(raiz, ref) {
  if (!ref) { return null; }
  let saida;
  try {
    saida = execFileSync('git', ['--no-optional-locks', 'diff', '--name-only', ref], {
      cwd: raiz, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
    });
  } catch (e) {
    // `execFileSync` lança em exit ≠ 0 e traz o stdout no erro: ref inexistente
    // devolve vazio, e vazio aqui não pode virar "nada a reportar".
    saida = (e && e.stdout) ? String(e.stdout) : '';
    if (!saida.trim()) {
      throw new Error(`--diff ${ref}: o git não devolveu lista de arquivos`, { cause: e });
    }
  }
  return saida.split('\n').map((s) => s.trim()).filter(Boolean);
}

function coletar(raiz) {
  const iDiff = process.argv.indexOf('--diff');
  const ref = iDiff !== -1 ? process.argv[iDiff + 1] : null;

  // A sede da gramática CITA a gramática: o corpus de marcadores exclui este
  // arquivo, cujo cabeçalho define o formato do marcador.
  const esteArquivo = 'scripts/check-exports-sem-consumidor.js';
  const arquivosJs = listarArquivos(raiz, PASTAS_JS, ['.js']);
  const fontes = new Map();
  for (const rel of arquivosJs) {
    const cru = fs.readFileSync(path.join(raiz, rel), 'utf8');
    fontes.set(rel, { cru, mascarado: mascarar(cru) });
  }

  const exportados = [];
  const requires = {};
  const usos = {};
  const conjuntos = [];
  const literais = [];
  const marcadores = [];
  const comentadosComMarcador = new Set();

  for (const rel of arquivosJs) {
    const { cru, mascarado } = fontes.get(rel);
    requires[rel] = requiresDe(raiz, rel, mascarado, cru);
    usos[rel] = identificadoresDe(mascarado);
    const declarados = exportsDe(mascarado);
    const reais = /^(srv|mtx)\//.test(rel)
      ? exportsReaisDe(cru, () => require(path.join(raiz, rel))).map(nome =>
        declarados.find(e => e.nome === nome) || { nome, indice: 0 })
      : declarados;
    for (const e of reais) {
      exportados.push({ rel, nome: e.nome, linha: linhaDoIndice(cru, e.indice) });
    }
    const nomesExportadosAqui = new Set(reais.map((e) => e.nome));
    for (const c of conjuntosDe(cru)) {
      const item = { rel, nome: c.nome, membros: c.membros, linha: linhaDoIndice(cru, c.indice) };
      // Conjunto com nome EXPORTADO é sede; os demais são candidatos a cópia.
      if (nomesExportadosAqui.has(c.nome)) { conjuntos.push(item); } else { literais.push(item); }
    }
    if (rel !== esteArquivo) {
      for (const mk of marcadoresDe(cru)) {
        marcadores.push({ rel, frente: mk.frente, linha: linhaDoIndice(cru, mk.indice) });
      }
    }
  }

  // Símbolo comentado ao lado de um marcador: a exceção declarada de (a)/(d).
  for (const mk of marcadores) {
    const { cru } = fontes.get(mk.rel) || { cru: '' };
    const linhas = cru.split('\n').slice(mk.linha - 1, mk.linha + 6);
    for (const l of linhas) {
      for (const n of l.match(/[A-Za-z_$][A-Za-z0-9_$]*/g) || []) { comentadosComMarcador.add(n); }
    }
  }

  // (c) testes — a descoberta é a do runner: `test/**/test-*.js`.
  // Quem é REQUERIDO por outro arquivo do corpus é módulo de apoio, não suíte
  // perdida: `test/_harness/boot.js` e `test/lib/support/csn.js` existem para
  // ser importados. O que a regra (c) persegue é o arquivo que ninguém roda e
  // ninguém importa — o que parece cobertura e não é.
  const requeridos = new Set();
  for (const alvos of Object.values(requires)) { for (const a of alvos) { requeridos.add(a); } }
  const arquivosDeTeste = listarArquivos(raiz, ['test'], ['.js']);
  // Texto de todas as suítes que o runner DESCOBRE — é nele que se procura a
  // citação do diretório de uma fixture.
  const textoDasSuites = arquivosDeTeste
    .filter((rel) => /^test-.*\.js$/.test(path.basename(rel)))
    .map((rel) => fs.readFileSync(path.join(raiz, rel), 'utf8'))
    .join('\n');
  const testes = arquivosDeTeste.map((rel) => {
    const cru = fs.readFileSync(path.join(raiz, rel), 'utf8');
    const mascarado = mascarar(cru);
    return {
      rel,
      descoberto: /^test-.*\.js$/.test(path.basename(rel)),
      importado: requeridos.has(rel),
      // Diretório da fixture citado por alguma suíte (ex.: 'adapters/<origem>').
      citado: textoDasSuites.includes(path.dirname(rel).replace(/^test\/fixtures\//, '')),
      temAssercao: assercaoDe(cru, mascarado),
    };
  });

  // (d) colunas — corpus CRU de srv/ e mtx/, mais os marcadores do schema.
  const schemaRel = 'db/schema.cds';
  let colunas = [];
  const schemaAbs = path.join(raiz, schemaRel);
  if (fs.existsSync(schemaAbs)) {
    const cds = fs.readFileSync(schemaAbs, 'utf8');
    for (const mk of marcadoresDe(cds)) {
      marcadores.push({ rel: schemaRel, frente: mk.frente, linha: linhaDoIndice(cds, mk.indice) });
      for (const l of cds.split('\n').slice(linhaDoIndice(cds, mk.indice) - 1, linhaDoIndice(cds, mk.indice) + 6)) {
        for (const n of l.match(/[A-Za-z_$][A-Za-z0-9_$]*/g) || []) { comentadosComMarcador.add(n); }
      }
    }
    const servidos = listarArquivos(raiz, ['srv', 'mtx'], ['.js', '.cds']);
    const textos = servidos.map((rel) => fs.readFileSync(path.join(raiz, rel), 'utf8'));
    const projecoes = projecoesDe(servidos
      .filter((rel) => rel.endsWith('.cds'))
      .map((rel) => fs.readFileSync(path.join(raiz, rel), 'utf8')));
    const registradas = dtsRegistradas(raiz);
    const linhasDoSchema = cds.split("\n");
    colunas = colunasDe(cds).map((c) => {
      const p = projecoes[c.entidade];
      const exposta = !!p && ((p.tudo && !p.excluindo.includes(c.coluna)) || p.colunas.includes(c.coluna));
      return {
        entidade: c.entidade,
        coluna: c.coluna,
        linha: linhaDoIndice(cds, c.indice),
        exposta,
        dt: dtAoLado(linhasDoSchema, linhaDoIndice(cds, c.indice), registradas),
        ...ocorrenciasDeColuna(c.coluna, textos),
      };
    });
  }

  return {
    rel: schemaRel,
    arquivos: arquivosJs,
    exportados,
    requires,
    usos,
    conjuntos,
    literais,
    testes,
    colunas,
    marcadores,
    isentos: [...comentadosComMarcador],
    frentes: frentesDe(raiz),
    somenteArquivos: arquivosDoDiff(raiz, ref),
  };
}

function linhaDoIndice(texto, indice) {
  return texto.slice(0, indice).split('\n').length;
}

// ── Julgamento (puro) ────────────────────────────────────────────────────────

/**
 * Artefatos de ADAPTADOR DE EVENTOS — a terceira exceção declarada de (a).
 *
 * Eles não são superfície importada nominalmente: a composição os descobre
 * pelo índice gerado e os carrega por caminho montado
 * (`require(path.join(dir, 'adapter.js'))`), que é justamente o consumo
 * dinâmico que esta guarda declara não enxergar. Acusá-los seria o falso
 * positivo que ensina a equipe a ignorar a guarda.
 *
 * O que substitui a conferência aqui é MAIS forte, não mais fraco: cada chave
 * do descritor é EXIGIDA pelo contrato (`srv/connectors/adapters/compose.js`),
 * e um artefato incompleto derruba a composição no boot, antes de qualquer
 * consumidor. Um artefato a mais no diretório também não passa em silêncio: o
 * índice o lista com hash, e `gen-adapters-index --check` reprova o build.
 */
const DESCOBERTO_POR_COMPOSICAO = /^srv\/connectors\/adapters\/[^/]+\//;

/**
 * As chaves que o CONTRATO do adaptador exige — e só elas.
 *
 * A isenção vale para estes nomes, não para o diretório inteiro: um símbolo
 * que um artefato de adaptador exporte FORA do contrato (um helper que virou
 * público, um resto de refatoração) continua tendo de ter leitor, como
 * qualquer outro. Cada nome daqui é exigido por `compose.js` e some no boot se
 * faltar — é isso que substitui a conferência textual, e não um passe livre.
 */
const CONTRATO_DO_ADAPTADOR = new Set([
  'identity', 'contract', 'since', 'regime', 'reader', 'probe', 'push', 'normalize',
  'map', 'fields', 'categories', 'readWindow', 'sourcePattern', 'maxBatch',
  // Entrou com a E4b: o texto que o assistente de onboarding mostra da origem.
  // O compositor o exige e o recusa incompleto, como qualquer outra chave — e
  // quem o lê é `srv/lib/system-types.js`, pelo mapa que a composição deriva,
  // que é exatamente o consumo dinâmico que esta guarda não enxerga.
  'onboarding',
]);

/**
 * Material de suíte — a exceção declarada de (a) e (c).
 *
 * Fixture não é módulo do produto nem suíte: é o que a suíte lê ou copia. O
 * adaptador sintético da entrega E4a é o primeiro em `.js` — código que só
 * roda depois de copiado para uma árvore temporária, onde quem valida a
 * completude dele é a composição, não esta guarda.
 */
const FIXTURE = /^test\/fixtures\//;

function verificar(m) {
  const problemas = [];
  const usos = m.usos || {};
  const requires = m.requires || {};
  const isentos = new Set(m.isentos || []);

  // (a) nome exportado sem consumidor fora do próprio módulo.
  for (const e of m.exportados || []) {
    if (isentos.has(e.nome)) { continue; }
    if (DESCOBERTO_POR_COMPOSICAO.test(e.rel) && CONTRATO_DO_ADAPTADOR.has(e.nome)) { continue; }
    if (FIXTURE.test(e.rel)) { continue; }
    let consumido = false;
    for (const outro of Object.keys(requires)) {
      if (outro === e.rel) { continue; }
      if (!(requires[outro] || []).includes(e.rel)) { continue; }
      if ((usos[outro] || []).includes(e.nome)) { consumido = true; break; }
    }
    if (!consumido) {
      problemas.push(problema(e.rel, e.linha, `'${e.nome}' é exportado e nenhum módulo que importa este arquivo o cita`,
        'tire do `module.exports` (a função continua interna) ou dê a ele o consumidor que justifica a superfície'));
    }
  }

  // (b) conjunto exportado reescrito como literal noutro arquivo.
  // A suíte REENUNCIA o conjunto de propósito: é assim que ela prova a sede,
  // em vez de comparar a constante consigo mesma. Acusar o teste empurraria
  // justamente para a asserção tautológica que esta onda existe para impedir.
  const producao = (rel) => !String(rel).startsWith('test/');
  for (const sede of m.conjuntos || []) {
    for (const copia of m.literais || []) {
      if (copia.rel === sede.rel) { continue; }
      if (!producao(copia.rel)) { continue; }
      if (copia.membros.length !== sede.membros.length) { continue; }
      if (copia.membros.join('') !== sede.membros.join('')) { continue; }
      // Importar a sede NÃO isenta: quem importa e mesmo assim reescreve o
      // conjunto tem duas sedes — foi assim que a retenção e a fila divergiram.
      problemas.push(problema(copia.rel, copia.linha,
        `'${copia.nome}' repete como literal o conjunto '${sede.nome}' de ${sede.rel}:${sede.linha}`,
        'importe a sede; duas cópias divergem em silêncio e nenhuma suíte vê'));
    }
  }

  // (c) arquivo de teste que o runner não descobre, ou sem asserção.
  for (const t of m.testes || []) {
    // `test/fixtures/` é MATERIAL, não suíte: a suíte o lê ou o copia, e
    // nenhum arquivo ali afirma coisa alguma. Era tudo `.json` até a entrega
    // E4a, que precisou de um adaptador sintético em `.js` — código que o
    // ensaio copia para uma árvore temporária e executa LÁ, com os `require`
    // relativos resolvendo só depois da cópia. Cobrar dele o contrato de suíte
    // seria falso positivo; quem o mantém vivo é a suíte que o nomeia.
    if (FIXTURE.test(t.rel)) {
      // A isenção não é passe livre: a fixture tem de ser CITADA por alguma
      // suíte. Sem isto, um `.js` esquecido sob `test/fixtures/` ficaria
      // invisível para sempre — o mesmo "parece cobertura e não é" que a regra
      // persegue, só que numa pasta diferente.
      if (!t.citado) {
        problemas.push(problema(t.rel, null, 'está em test/fixtures/ e nenhuma suíte cita o diretório dele',
          'faça a suíte que o usa nomear o caminho, ou apague a fixture — material que ninguém lê não é material'));
      }
      continue;
    }
    if (!t.descoberto && !t.importado) {
      problemas.push(problema(t.rel, null, 'está em test/, o runner não o descobre (só varre `test-*.js`) e nenhum arquivo o importa',
        'renomeie para `test-<assunto>.js`, faça alguma suíte importá-lo, ou tire-o de test/ — arquivo que não roda parece cobertura e não é'));
    } else if (t.descoberto && !t.temAssercao) {
      problemas.push(problema(t.rel, null, 'é descoberto pelo runner e não tem nenhuma asserção',
        'acrescente a asserção que o caso prova, ou remova o arquivo'));
    }
  }

  // (d) coluna com escritor e nenhum leitor.
  for (const c of m.colunas || []) {
    if (isentos.has(c.coluna)) { continue; }
    // Projeção servida É leitor: quem consome está do outro lado do OData.
    if (c.exposta) { continue; }
    // Dívida nomeada e registrada ao lado da coluna: a segunda exceção.
    if (c.dt) { continue; }
    if (c.escrita > 0 && c.leitura === 0) {
      problemas.push(problema(m.rel || 'db/schema.cds', c.linha,
        `${c.entidade}.${c.coluna} é escrita em ${c.escrita} ponto(s) e lida em nenhum`,
        'dê a ela o leitor (projeção servida, consulta ou relatório) ou registre a DT com gatilho — escritor não consome'));
    }
  }

  // (e) marcador cuja frente não existe ou já foi arquivada.
  for (const mk of m.marcadores || []) {
    const frente = String(mk.frente || '');
    const vivas = (m.frentes && m.frentes.vivas) || [];
    const arquivadas = (m.frentes && m.frentes.arquivadas) || [];
    const casa = (lista) => lista.some((f) => frente === f || frente.indexOf(f) !== -1);
    if (casa(vivas)) { continue; }
    if (casa(arquivadas)) {
      problemas.push(problema(mk.rel, mk.linha, `PENDENTE-CONSUMIDOR(${frente}) aponta para frente já ARQUIVADA`,
        'o marcador morre com a frente: consuma o símbolo, remova-o, ou aponte para a frente viva que o trará'));
      continue;
    }
    problemas.push(problema(mk.rel, mk.linha, `PENDENTE-CONSUMIDOR(${frente}) não nomeia nenhuma frente conhecida`,
      'use o id da frente do PLAN_CTX_MASTER ou do ROTEIRO; marcador sem frente é promessa sem dono'));
  }

  if (m.somenteArquivos) {
    const tocados = new Set(m.somenteArquivos);
    return problemas.filter((p) => tocados.has(String(p).split(':')[0]));
  }
  return problemas;
}

// ── Self-test: cada caso é a mutação que a regra existe para morder ──────────

const MODELO_LIMPO = {
  rel: 'db/schema.cds',
  arquivos: ['srv/a.js', 'srv/b.js'],
  exportados: [{ rel: 'srv/a.js', nome: 'vivo', linha: 10 }],
  requires: { 'srv/a.js': [], 'srv/b.js': ['srv/a.js'] },
  usos: { 'srv/a.js': ['vivo'], 'srv/b.js': ['vivo'] },
  conjuntos: [{ rel: 'srv/a.js', nome: 'TERMINAL', membros: ['x', 'y', 'z'], linha: 3 }],
  literais: [],
  testes: [{ rel: 'test/lib/test-a.js', descoberto: true, temAssercao: true }],
  colunas: [{ entidade: 'E', coluna: 'lida', linha: 5, escrita: 1, leitura: 2 }],
  marcadores: [{ rel: 'db/schema.cds', frente: 'F5b', linha: 9 }],
  isentos: [],
  frentes: { vivas: ['F5b'], arquivadas: ['F6'] },
  somenteArquivos: null,
};

// A quarta forma de `requiresDe` provada pela coleta de verdade: a fonte
// sintética finge morar em `test/lib/` e importa, por constantes encadeadas,
// um arquivo que existe na árvore (`scripts/lib/guarda.js`, que esta guarda
// também importa). Os usos vêm sempre da fonte encadeada, para que só a
// resolução do import decida o caso.
const RAIZ_DO_REPO = path.resolve(__dirname, '..');
const FONTE_ENCADEADA = [
  "const ROOT = path.resolve(__dirname, '..', '..');",
  "const LIB = path.join(ROOT, 'scripts', 'lib');",
  "const GUARDA = path.join(LIB, 'guarda.js');",
  'const { criarGuarda } = require(GUARDA);',
].join('\n');
const FONTE_SEM_ANCORA = FONTE_ENCADEADA.replace('__dirname', 'RAIZ_DESCONHECIDA');
const FONTE_COMENTADA = FONTE_ENCADEADA.split('\n').map((l) => `// ${l}`).join('\n');

function modeloDeImport(fonte) {
  const rel = 'test/lib/test-sintetica.js';
  return {
    ...MODELO_LIMPO,
    exportados: [{ rel: 'scripts/lib/guarda.js', nome: 'criarGuarda', linha: 1 }],
    requires: { 'scripts/lib/guarda.js': [], [rel]: requiresDe(RAIZ_DO_REPO, rel, mascarar(fonte), fonte) },
    usos: { 'scripts/lib/guarda.js': [], [rel]: identificadoresDe(mascarar(FONTE_ENCADEADA)) },
  };
}

const CASOS = [
  { nome: '(a) export calculado real sem leitor é acusado', espera: 'acusa', modelo: {
    ...MODELO_LIMPO, exportados: exportsReaisDe('const nome="morto"; module.exports={ [nome]: 1 };')
      .map(nome => ({ rel: 'srv/a.js', nome, linha: 1 }))
  } },
  { nome: 'controle: require real ignora export citado em comentário', espera: 'limpo', modelo: {
    ...MODELO_LIMPO, exportados: exportsReaisDe('// module.exports = { fantasma };\nmodule.exports={vivo:1};')
      .map(nome => ({ rel: 'srv/a.js', nome, linha: 2 }))
  } },
  { nome: 'controle: tudo com consumidor, nada é acusado', modelo: MODELO_LIMPO, espera: 'limpo' },
  {
    nome: '(a) export sem consumidor é acusado',
    espera: 'acusa',
    modelo: { ...MODELO_LIMPO, usos: { 'srv/a.js': ['vivo'], 'srv/b.js': ['outra'] } },
  },
  {
    nome: '(a) citação só em COMENTÁRIO não é consumidor',
    espera: 'acusa',
    // A fonte do fixture passa pelo mesmo mascarador da coleta.
    modelo: { ...MODELO_LIMPO, usos: { 'srv/a.js': ['vivo'], 'srv/b.js': identificadoresDe(mascarar('// vivo();\nconst doc="vivo";')) } },
  },
  {
    nome: '(a) símbolo comentado com marcador válido é a exceção declarada',
    espera: 'limpo',
    modelo: {
      ...MODELO_LIMPO,
      usos: { 'srv/a.js': ['vivo'], 'srv/b.js': [] },
      isentos: ['vivo'],
    },
  },
  {
    nome: '(a) artefato de adaptador é descoberto pela composição, não importado por nome',
    espera: 'limpo',
    modelo: {
      ...MODELO_LIMPO,
      exportados: [{ rel: 'srv/connectors/adapters/ALFA/normalize.js', nome: 'fields', linha: 1 }],
      usos: { 'srv/a.js': [], 'srv/b.js': [] },
    },
  },
  {
    // O texto de onboarding entrou no contrato com a E4b, e quem o lê é o
    // catálogo de tipos, pelo mapa que a composição deriva. Sem este caso,
    // tirar o nome da lista de chaves do contrato passaria pelo self-test.
    nome: '(a) o bloco de onboarding do descritor é chave do contrato, não superfície solta',
    espera: 'limpo',
    modelo: {
      ...MODELO_LIMPO,
      exportados: [{ rel: 'srv/connectors/adapters/ALFA/adapter.js', nome: 'onboarding', linha: 1 }],
      usos: { 'srv/a.js': [], 'srv/b.js': [] },
    },
  },
  {
    nome: '(a) fixture é material da suíte — a superfície dela não é cobrada aqui',
    espera: 'limpo',
    modelo: {
      ...MODELO_LIMPO,
      exportados: [{ rel: 'test/fixtures/adapters/UMA_ORIGEM/reader.js', nome: 'readWindow', linha: 1 }],
      usos: { 'srv/a.js': [], 'srv/b.js': [] },
    },
  },
  {
    nome: '(a) símbolo FORA do contrato do adaptador continua cobrado',
    espera: 'acusa',
    trecho: 'srv/connectors/adapters/ALFA/normalize.js',
    modelo: {
      ...MODELO_LIMPO,
      exportados: [{ rel: 'srv/connectors/adapters/ALFA/normalize.js', nome: 'helperEsquecido', linha: 1 }],
      usos: { 'srv/a.js': [], 'srv/b.js': [] },
    },
  },
  {
    nome: '(a) controle: o compositor e o kit continuam cobrados como qualquer módulo',
    espera: 'acusa',
    modelo: {
      ...MODELO_LIMPO,
      exportados: [{ rel: 'srv/connectors/adapters/compose.js', nome: 'orfao', linha: 1 }],
      usos: { 'srv/a.js': [], 'srv/b.js': [] },
    },
  },
  {
    nome: '(a) import por constantes encadeadas a partir de __dirname é visto',
    espera: 'limpo',
    modelo: modeloDeImport(FONTE_ENCADEADA),
  },
  {
    nome: '(a) controle: cadeia sem âncora conhecida não importa nada',
    espera: 'acusa',
    trecho: "'criarGuarda' é exportado",
    modelo: modeloDeImport(FONTE_SEM_ANCORA),
  },
  {
    nome: '(a) controle: cadeia dentro de comentário não importa nada',
    espera: 'acusa',
    trecho: "'criarGuarda' é exportado",
    modelo: modeloDeImport(FONTE_COMENTADA),
  },
  {
    nome: '(b) conjunto reescrito como literal noutro arquivo é acusado',
    espera: 'acusa',
    modelo: { ...MODELO_LIMPO, literais: [{ rel: 'srv/b.js', nome: 'TERMINAIS', membros: ['x', 'y', 'z'], linha: 7 }] },
  },
  {
    nome: '(b) mesmo conjunto em ORDEM diferente é outra constante, não cópia',
    espera: 'limpo',
    modelo: {
      ...MODELO_LIMPO,
      literais: [{ rel: 'srv/b.js', nome: 'INVERSO', membros: ['z', 'y', 'x'], linha: 7 }],
    },
  },
  {
    nome: '(b) a suíte que reenuncia o conjunto NÃO é acusada (é assim que ela prova a sede)',
    espera: 'limpo',
    modelo: {
      ...MODELO_LIMPO,
      literais: [{ rel: 'test/lib/test-a.js', nome: '(anônimo)', membros: ['x', 'y', 'z'], linha: 7 }],
    },
  },
  {
    nome: '(b) conjunto DIFERENTE noutro arquivo não é acusado (não é a mesma sede)',
    espera: 'limpo',
    modelo: {
      ...MODELO_LIMPO,
      literais: [{ rel: 'srv/b.js', nome: 'OUTRO', membros: ['x', 'y', 'w'], linha: 7 }],
    },
  },
  {
    nome: '(c) arquivo em test/ que ninguém roda nem importa é acusado',
    espera: 'acusa',
    modelo: { ...MODELO_LIMPO, testes: [{ rel: 'test/integration/zz-probe.js', descoberto: false, importado: false, temAssercao: true }] },
  },
  {
    nome: '(c) módulo de apoio IMPORTADO por suíte não é suíte perdida',
    espera: 'limpo',
    modelo: { ...MODELO_LIMPO, testes: [{ rel: 'test/_harness/boot.js', descoberto: false, importado: true, temAssercao: false }] },
  },
  {
    nome: '(c) fixture CITADA por uma suíte é material, não suíte perdida',
    espera: 'limpo',
    modelo: { ...MODELO_LIMPO, testes: [{ rel: 'test/fixtures/adapters/UMA_ORIGEM/normalize.js', descoberto: false, importado: false, temAssercao: false, citado: true }] },
  },
  {
    nome: '(c) fixture que NENHUMA suíte cita é acusada',
    espera: 'acusa',
    trecho: 'nenhuma suíte cita',
    modelo: { ...MODELO_LIMPO, testes: [{ rel: 'test/fixtures/adapters/ESQUECIDA/normalize.js', descoberto: false, importado: false, temAssercao: false, citado: false }] },
  },
  {
    nome: '(c) controle: fora de fixtures, o arquivo perdido continua acusado',
    espera: 'acusa',
    modelo: { ...MODELO_LIMPO, testes: [{ rel: 'test/lib/support/orfao.js', descoberto: false, importado: false, temAssercao: false }] },
  },
  {
    nome: '(c) suíte descoberta e SEM asserção é acusada',
    espera: 'acusa',
    modelo: { ...MODELO_LIMPO, testes: [{ rel: 'test/lib/test-a.js', descoberto: true, importado: false, temAssercao: false }] },
  },
  {
    nome: '(c) suíte de avaliação que delega o veredito ao harness afirma',
    espera: 'limpo',
    modelo: { ...MODELO_LIMPO, testes: [{ rel: 'test/evals/test-eval-x.js', descoberto: true, importado: false,
      temAssercao: assercaoDe("const { avaliar } = require('./support/eval-harness');\navaliar({ capacidade: 'X' });\n") }] },
  },
  {
    nome: '(c) controle: harness e avaliar só no comentário não são delegação',
    espera: 'acusa',
    modelo: { ...MODELO_LIMPO, testes: [{ rel: 'test/evals/test-eval-y.js', descoberto: true, importado: false,
      temAssercao: assercaoDe("// const { avaliar } = require('./support/eval-harness'); avaliar({});\nconsole.log('sem veredito');\n") }] },
  },
  {
    nome: '(c) o harness requerido sem chamar avaliar não é delegação',
    espera: 'acusa',
    modelo: { ...MODELO_LIMPO, testes: [{ rel: 'test/evals/test-eval-z.js', descoberto: true, importado: false,
      temAssercao: assercaoDe("const { avaliar } = require('./support/eval-harness');\nconsole.log('não chama');\n") }] },
  },
  {
    nome: '(c) um avaliar próprio, sem o do harness, não é delegação',
    espera: 'acusa',
    modelo: { ...MODELO_LIMPO, testes: [{ rel: 'test/evals/test-eval-w.js', descoberto: true, importado: false,
      temAssercao: assercaoDe("const { graders } = require('./support/eval-harness');\nconst avaliar = (s) => graders.contem(s, {});\navaliar('y');\n") }] },
  },
  {
    nome: '(d) coluna escrita e nunca lida é acusada',
    espera: 'acusa',
    modelo: { ...MODELO_LIMPO, colunas: [{ entidade: 'E', coluna: 'so_escrita', linha: 5, escrita: 2, leitura: 0 }] },
  },
  {
    nome: '(d) coluna com DT REGISTRADA ao lado não é acusada de novo',
    espera: 'limpo',
    modelo: { ...MODELO_LIMPO, colunas: [{ entidade: 'E', coluna: 'adiada', linha: 5, escrita: 1, leitura: 0, dt: 'DT-X-1' }] },
  },
  {
    nome: '(d) coluna EXPOSTA por projeção servida tem leitor: o cliente',
    espera: 'limpo',
    modelo: { ...MODELO_LIMPO, colunas: [{ entidade: 'E', coluna: 'trilha', linha: 5, escrita: 2, leitura: 0, exposta: true }] },
  },
  {
    nome: '(d) coluna sem escritor NENHUM não é desta regra',
    espera: 'limpo',
    modelo: { ...MODELO_LIMPO, colunas: [{ entidade: 'E', coluna: 'nem_escrita', linha: 5, escrita: 0, leitura: 0 }] },
  },
  {
    nome: '(e) marcador de frente ARQUIVADA é acusado',
    espera: 'acusa',
    modelo: { ...MODELO_LIMPO, marcadores: [{ rel: 'db/schema.cds', frente: 'F6', linha: 9 }] },
  },
  {
    nome: '(e) marcador de frente INEXISTENTE é acusado',
    espera: 'acusa',
    modelo: { ...MODELO_LIMPO, marcadores: [{ rel: 'srv/a.js', frente: 'frente que ninguém abriu', linha: 9 }] },
  },
  {
    nome: '(f) --diff restringe o relatório ao que o diff tocou',
    espera: 'limpo',
    modelo: {
      ...MODELO_LIMPO,
      usos: { 'srv/a.js': ['vivo'], 'srv/b.js': [] },
      somenteArquivos: ['srv/c.js'],
    },
  },
];

const guarda = criarGuarda({
  nome: 'check-exports-sem-consumidor',
  coletar,
  verificar,
  piso: (m) => {
    if ((m.arquivos || []).length < PISO_ARQUIVOS) {
      return `só ${(m.arquivos || []).length} arquivo(s) .js no corpus, piso ${PISO_ARQUIVOS}: a árvore mudou de lugar`;
    }
    if ((m.exportados || []).length < PISO_EXPORTS) {
      return `só ${(m.exportados || []).length} nome(s) exportado(s), piso ${PISO_EXPORTS}: o levantamento parou de ler exports`;
    }
    if ((m.colunas || []).length < PISO_COLUNAS) {
      return `só ${(m.colunas || []).length} coluna(s) lida(s) do schema, piso ${PISO_COLUNAS}: db/schema.cds mudou de forma`;
    }
    if ((m.testes || []).length < PISO_TESTES) {
      return `só ${(m.testes || []).length} arquivo(s) em test/, piso ${PISO_TESTES}: a suíte sumiu`;
    }
    return null;
  },
  sumario: (m) => `${m.arquivos.length} arquivo(s), ${m.exportados.length} export(s), ${m.colunas.length} coluna(s), ` +
    `${m.testes.length} arquivo(s) de teste, ${m.marcadores.length} marcador(es)` +
    (m.somenteArquivos ? ` — modo --diff, ${m.somenteArquivos.length} arquivo(s) tocado(s)` : ''),
  ok: 'toda superfície exportada tem leitor, e todo marcador tem frente viva',
  opcoesComValor: ['--diff'],
  casos: CASOS,
});

module.exports = { verificar, exportsDe, conjuntosDe, colunasDe, marcadoresDe, ocorrenciasDeColuna };

if (require.main === module) {
  if (process.argv.includes('--self-test')) {
    process.exit(guarda.selfTest() ? 0 : 1);
  }
  guarda.executar();
}
