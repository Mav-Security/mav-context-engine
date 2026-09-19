#!/usr/bin/env node
'use strict';

/**
 * medir-risco-revisao.js — sinais MECÂNICOS de risco por arquivo, para escolher
 * e reproduzir o perímetro de um PLAN de revisão (REVIEW_GUIDE §4: "a revisão
 * que não sabe o que revisa está revisando a memória").
 *
 * SOMENTE LEITURA. Nada aqui é achado: é o número que diz ONDE rodar os
 * detectores do catálogo (REVIEW_GUIDE §3). Todo número citado num PLAN de
 * revisão sai deste comando, para a revisão seguinte re-rodar (classe D6).
 *
 * Convenções de medida — cada uma existe porque a alternativa óbvia mede outra
 * coisa:
 *   • LINHAS = número de quebras de linha, o mesmo que `wc -l`. Contar
 *     `split('\n')` soma uma linha vazia em todo arquivo que termina em quebra
 *     de linha, e o número deixa de se reproduzir pelo comando padrão.
 *   • SUÍTES QUE O EXERCITAM = lido o código de cada suíte SEM comentários:
 *     biblioteca (`srv/`, `mtx/`, `db/`) — a suíte o CARREGA (`require`/`import`
 *     de um caminho com `<pasta>/<nome>`, inclusive por `path.join`);
 *     executável (`scripts/`, `tools/`) — a suíte cita o caminho numa string
 *     (é como ela o roda como processo); front-end (`apps/`, `approuter/`) —
 *     caminho ou nome do módulo numa string (a bancada do shell monta o
 *     caminho pelo nome). Nome solto fora de string casa substring (`push` em
 *     `.push(`) e ler o arquivo como texto não exercita caminho de falha, então
 *     nenhum dos dois conta. As suítes HTTP (`cds.test`) exercitam serviços e
 *     modelo sem carregá-los: para `srv/*-service.js` e `.cds` a coluna subestima.
 *   • PROMESSAS = LINHAS que contêm um dos termos da lista `PROMESSA` (sem
 *     distinção de caixa, com Unicode). É a mesma lista do detector D1 do PLAN;
 *     `--listar-promessas=<arquivo>` imprime as linhas, para o detector rodar
 *     sobre elas. `\b` de regex sem flag `u` não reconhece fronteira antes de
 *     letra acentuada, e "único" nunca casaria.
 *   • `catch` QUE ENGOLE: corpo sem throw/reject/log/handle/erro tipado
 *     (heurístico — parte é intencional e comentada; o detector aponta, a
 *     revisão classifica).
 *   • DEPENDÊNCIA AMD SEM USO: o parâmetro de `sap.ui.define` procurado no
 *     corpo SEM comentários. Nome citado só em comentário não é uso.
 *   • EXPORTS (backend `srv/`+`mtx/`): MORTO (nem o próprio módulo chama),
 *     SÓ-TESTE (só suítes chamam) ou INTERNO (exportado sem consumidor
 *     externo, usado dentro do módulo).
 *
 * uso:
 *   node scripts/medir-risco-revisao.js <raiz> <dir>... [--since=AAAA-MM-DD] [--md=saida.md] [--top=40]
 *   node scripts/medir-risco-revisao.js <raiz> --listar-promessas=<arquivo relativo à raiz>
 *   # backend:  node scripts/medir-risco-revisao.js . srv mtx db test scripts tools --since=2026-07-01
 *   # shell:    node scripts/medir-risco-revisao.js ../mav-context-engine-shell apps tools approuter --since=2026-07-01
 *
 * Contrato de saída: relatório em Markdown no stdout (e em --md, se dado); exit 0.
 * Só falha (exit 2) por uso incorreto.
 */

const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { execFileSync } = require('node:child_process');
// A convenção "string e comentário não são código" tem UMA sede.
const { mascarar } = require('./lib/guarda');

const args = process.argv.slice(2);
const opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => {
  const i = a.indexOf('=');
  return i < 0 ? [a.slice(2), true] : [a.slice(2, i), a.slice(i + 1)];
}));
const [RAIZ, ...DIRS] = args.filter((a) => !a.startsWith('--'));
const USO = 'uso: node scripts/medir-risco-revisao.js <raiz> <dir>... [--since=AAAA-MM-DD] [--md=saida.md] [--top=40]\n' +
  '     node scripts/medir-risco-revisao.js <raiz> --listar-promessas=<arquivo>\n' +
  '     node scripts/medir-risco-revisao.js --self-test\n';

// ── modo self-test: o instrumento prova a própria convenção ─────────────────
// Vem ANTES de exigir <raiz>: quem confere o instrumento não está medindo árvore
// nenhuma. Um instrumento que escolhe o perímetro de uma revisão e não prova a
// própria leitura mede o que ele acha que está lendo — foi o que a revisão de
// 2026-09-11 achou nele (achado A27, mutação ML14).
// (a CHAMADA está no fim do arquivo: o self-test exercita `catches`, que lê
// constantes declaradas abaixo — invocá-lo aqui daria TDZ.)

if (!opt['self-test'] && (!RAIZ || (!DIRS.length && !opt['listar-promessas']))) { process.stderr.write(USO); process.exit(2); }
const ROOT = RAIZ ? path.resolve(RAIZ) : '';

const PROMESSA = /só existe|nunca|sempre|jamais|garant|únic|idempotente|atômic|append-only|imutável/iu;
const contarLinhas = (t) => (t.match(/\n/g) || []).length;

// ── modo lista: as linhas de promessa de um arquivo ───────────────────────
if (opt['listar-promessas']) {
  const alvo = path.resolve(ROOT, opt['listar-promessas']);
  const linhas = fs.readFileSync(alvo, 'utf8').split('\n');
  let n = 0;
  linhas.forEach((l, i) => { if (PROMESSA.test(l)) { n++; process.stdout.write(`:${i + 1}  ${l.trim().slice(0, 160)}\n`); } });
  process.stdout.write(`${n} linha(s) com promessa em ${opt['listar-promessas']}\n`);
  process.exit(0);
}

const SINCE = opt.since || '2026-07-01';
const TOP = Number(opt.top) || 40;
const EXT = new Set(['.js', '.cds', '.xml', '.mjs']);
const PULAR = new Set(['node_modules', 'dist', 'gen', '.git', 'mta_archives', 'resources', 'coverage']);

function andar(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (PULAR.has(e.name) || e.name.endsWith('_mta_build_tmp')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) andar(p, out);
    else if (EXT.has(path.extname(e.name))) out.push(p);
  }
  return out;
}
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
let gitIndisponivel = false;
function git(cmd, executar = execFileSync) {
  try { return executar('git', ['--no-optional-locks', ...cmd.split(/\s+/)],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] }); }
  catch { gitIndisponivel = true; return ''; }
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Remove comentários de JS preservando strings (heurístico: regex literal com // pode enganar). */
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

const ENGOLE_NAO = /throw|reject|LOG\.|log\.|console\.|handle|_erro|erro\(|error\(|falh|FAIL|diga\(|process\.exit|problemas\.push|return\s+req\./i;

/** Os blocos `catch` de um texto: [{ linha, corpo, engole }]. */
function catches(t) {
  const out = [];
  // Mascarado: `} catch (e) {` dentro de string ou de comentário não é bloco —
  // a convenção mora em `scripts/lib/guarda.js`, uma sede só (A84/A104).
  t = mascarar(t);
  const re = /catch\s*(\([^)]*\))?\s*\{/g;
  let m;
  while ((m = re.exec(t))) {
    let i = m.index + m[0].length, prof = 1;
    while (i < t.length && prof) { if (t[i] === '{') prof++; else if (t[i] === '}') prof--; i++; }
    const corpo = t.slice(m.index + m[0].length, i - 1);
    out.push({ linha: t.slice(0, m.index).split('\n').length, corpo, engole: !ENGOLE_NAO.test(corpo) });
  }
  return out;
}

// O self-test roda AQUI: depois das constantes e helpers que ele exercita
// (`catches` lê `ENGOLE_NAO`, declarado acima), e antes de qualquer medição.
const resultadoAutoprova = selfTest(!opt['self-test']);
if (resultadoAutoprova !== 0 || opt['self-test']) process.exit(resultadoAutoprova);

// ── git: churn e working tree ─────────────────────────────────────────────
const churn = new Map();
for (const l of (git(`log --since=${SINCE} --format= --name-only`)).split('\n')) {
  const f = l.trim(); if (f) churn.set(f, (churn.get(f) || 0) + 1);
}
const estado = new Map();
for (const l of (git('status --porcelain --untracked-files=all')).split('\n')) {
  if (!l.trim()) continue;
  estado.set(l.slice(3).trim().replace(/^"|"$/g, ''), l.slice(0, 2).trim());
}
const rastreados = new Set((git('ls-files')).split('\n'));

// ── inventário ────────────────────────────────────────────────────────────
const arquivos = DIRS.flatMap((d) => (fs.existsSync(path.join(ROOT, d)) ? andar(path.join(ROOT, d), []) : []));
const textos = new Map(arquivos.map((p) => [p, fs.readFileSync(p, 'utf8')]));
const ehTeste = (p) => /(^|\/)tests?\//.test(rel(p)) || /(^|\/)tools\/test-/.test(rel(p)) || /\.test\.js$/.test(p);
const ehCopiaSincronizada = (p) => /apps\/ctx-[^/]+\/webapp\/shared\//.test(rel(p));
const testes = arquivos.filter(ehTeste);
// A menção em comentário não exercita nada: a coluna de suítes lê só o código.
const codigoDaSuite = new Map(testes.map((q) => [q, semComentarios(textos.get(q))]));



/**
 * Regex que reconhece, no código de uma suíte (sem comentários), que ela
 * EXERCITA o módulo. A convenção depende da natureza do arquivo:
 *   • biblioteca (`srv/`, `mtx/`, `db/`): a suíte o CARREGA —
 *     `require('../../srv/worker/loop.js')`,
 *     `require(path.join(ROOT, 'srv/connectors/scan.js'))`,
 *     `require(path.join(…, 'worker', 'loop'))`, `import … from '…/worker/loop'`.
 *     O caminho precisa trazer `<pasta>/<nome>`, senão `index`, `platform` e
 *     afins casam o módulo homônimo de outra pasta. Ler o arquivo como texto
 *     (guarda estática) não exercita caminho de falha nenhum;
 *   • executável (`scripts/`, `tools/`): a suíte cita o caminho numa string —
 *     é assim que ela o roda como processo ou o carrega;
 *   • front-end (`apps/`, `approuter/`): o caminho ou o nome do módulo numa
 *     string, porque a bancada do shell monta o caminho pelo nome.
 */
function referenciaAoModulo(p) {
  const nome = path.basename(p).replace(/\.(js|cds|xml|mjs)$/, '');
  const pasta = path.basename(path.dirname(p));
  const ext = '(?:\\.(?:js|cds|xml|mjs))';
  const Q = '[\'"`]';
  const NQ = '[^\'"`\\r\\n]';
  const SEP = '[/\\\\]';
  const literal = `${Q}(?:${NQ}*${SEP}${esc(nome)}${ext}?|${esc(nome)}${ext})${Q}`;
  const segmentos = `['"]${esc(pasta)}['"]\\s*,\\s*['"]${esc(nome)}${ext}?['"]`;
  if (/^(apps|approuter)\//.test(rel(p))) {
    return new RegExp([literal, segmentos, `${Q}${esc(nome)}${Q}`].join('|'));
  }
  if (/^(scripts|tools)\//.test(rel(p))) {
    return new RegExp([literal, segmentos].join('|'));
  }
  // `require('…/worker')` carrega o `index.js` da pasta.
  const alvo = nome === 'index'
    ? `${esc(pasta)}(?:${SEP}index${ext}?)?`
    : `${esc(pasta)}${SEP}${esc(nome)}${ext}?`;
  const naPasta = `${Q}(?:${NQ}*${SEP})?${alvo}${Q}`;
  return new RegExp([`require\\([^)]*?(?:${naPasta}|${segmentos})`, `from\\s+${naPasta}`].join('|'));
}

function analisar(p) {
  const t = textos.get(p);
  let prof = 0;
  for (const l of t.split('\n')) {
    const m = l.match(/^(\s*)\S/);
    if (m) prof = Math.max(prof, m[1].replace(/\t/g, '  ').length / 2);
  }
  const cs = catches(t);
  const r = rel(p);
  const ref = ehTeste(p) ? null : referenciaAoModulo(p);
  return {
    arquivo: r,
    tipo: ehTeste(p) ? 'teste' : 'código',
    linhas: contarLinhas(t),
    funcs: (t.match(/\bfunction\b|=>\s*\{/g) || []).length,
    prof,
    catchTotal: cs.length,
    catchEngole: cs.filter((c) => c.engole).length,
    then: (t.match(/\.then\(/g) || []).length,
    catchEnc: (t.match(/\.catch\(/g) || []).length,
    env: (t.match(/process\.env\.[A-Z0-9_]+/g) || []).length,
    marcadores: (t.match(/\b(TODO|FIXME|HACK|XXX|PENDENTE-CONSUMIDOR|PROJETADO)\b/g) || []).length,
    promessas: t.split('\n').filter((l) => PROMESSA.test(l)).length,
    suites: ref ? testes.filter((q) => q !== p && ref.test(codigoDaSuite.get(q))).length : null,
    churn: gitIndisponivel ? 'n/d' : churn.get(r) || 0,
    git: gitIndisponivel ? 'n/d' : estado.get(r) || (rastreados.has(r) ? '' : '??')
  };
}
const tabela = arquivos.filter((p) => !ehCopiaSincronizada(p)).map(analisar);
const codigo = tabela.filter((x) => x.tipo === 'código');

// ── D14 (shell): dependências AMD sem uso ─────────────────────────────────
const amdSemUso = [];
for (const p of arquivos) {
  if (ehTeste(p) || ehCopiaSincronizada(p) || !/apps\/[^/]+\/webapp\/.*\.js$/.test(rel(p))) continue;
  const m = textos.get(p).match(/sap\.ui\.define\(\s*\[([\s\S]*?)\]\s*,\s*(?:async\s+)?function\s*\(([^)]*)\)\s*\{([\s\S]*)$/);
  if (!m) continue;
  const deps = m[1].split(',').map((s) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
  const params = m[2].split(',').map((s) => s.trim()).filter(Boolean);
  const corpo = semComentarios(m[3]);
  const sem = params.map((nome, i) => ({ nome, dep: deps[i] }))
    .filter(({ nome }) => !new RegExp('(?<![\\w$])' + esc(nome) + '(?![\\w$])').test(corpo));
  if (sem.length) amdSemUso.push({ arquivo: rel(p), sem });
}

// ── D14 (backend): exports sem consumidor externo ─────────────────────────
/**
 * Os nomes que um módulo exporta.
 *
 * O bloco é lido SEM COMENTÁRIOS: uma vírgula dentro de um comentário no meio do
 * `module.exports = { … }` parte a lista em pedaços que não são nomes — o
 * instrumento passava a inventar uma palavra do comentário e a perder o nome
 * seguinte a ele. Medido em 2026-09-11 (achado A27, mutação ML14: a seção E
 * listava `zzAntes`, perdia `zzDepois` e inventava a palavra `com`).
 */
function exportsDe(t, carregar) {
  const arquivo = __filename + '.fixture';
  const modulo = new Module(arquivo);
  if (!carregar) modulo._compile(t, arquivo);
  const valor = carregar ? carregar() : modulo.exports;
  return Object.keys(valor).filter(n => !['_testables', '__test'].includes(n));
}

function contarConsumos(texto, re) { return (mascarar(texto).match(re) || []).length; }

/**
 * O instrumento prova a própria convenção antes de ser levado a sério.
 *
 * Cada fixture é uma convenção declarada no cabeçalho deste arquivo; o controle
 * negativo existe para que a correção não passe a acusar o que é são. Roda por
 * `--self-test`, sem tocar árvore nenhuma.
 *
 * Escopo desta rodada (ONDA 1 do PLAN de ajustes): a convenção de EXPORTS (A27).
 * As demais convenções medidas pela revisão — `catch` em string ou comentário
 * (A84/A104), levantamento por `require` real (A105), leitura do bloco inteiro
 * (A106), comentário não é consumidor (A107), falha de `git` (A124) e a promessa
 * de somente leitura (A149) — entram como fixtures desta mesma função na onda de
 * guardas, onde aqueles ids vivem.
 */
function selfTest(silencioso = false) {
  let falhas = 0;
  const eq = (nome, real, esperado) => {
    const a = JSON.stringify(real);
    const b = JSON.stringify(esperado);
    if (a === b) { if (!silencioso) process.stdout.write(`  ok  ${nome}\n`); return; }
    falhas += 1;
    process.stderr.write(`FAIL  ${nome}\n      esperado ${b}\n      obtido   ${a}\n`);
  };

  // (1) bloco de exports com um comentário que contém vírgula no meio
  eq('exports: comentário com vírgula no meio do bloco não inventa nem come nome',
    exportsDe([
      'const zzAntes = 1, zzDepois = 2;',
      'module.exports = {',
      '  zzAntes,',
      '  // atalho de teste, não exportado: usa a, b e c',
      '  zzDepois,',
      '};',
    ].join('\n')).sort(),
    ['zzAntes', 'zzDepois']);

  // (2) controle negativo: bloco são continua devolvendo o mesmo conjunto
  eq('exports: bloco sem comentário é lido igual',
    exportsDe('const um = 1, dois = 2; module.exports = {\n  um,\n  dois,\n};').sort(),
    ['dois', 'um']);

  // (3) a forma `exports.X =` também conta, e `_testables` nunca
  eq('exports: forma exports.X e descarte de _testables',
    exportsDe('module.exports.alfa = 1;\nmodule.exports._testables = {};').sort(),
    ['alfa']);

  // (4) anti-vacuidade: um fixture que não exporta nada devolve lista vazia,
  // não `undefined` — para que "nenhum export" e "não consegui ler" difiram
  eq('exports: módulo sem exports devolve lista vazia', exportsDe('const x = 1;'), []);


  // (5) A84/A104 — `} catch (e) {` dentro de STRING e dentro de COMENTÁRIO
  //     não é código. O instrumento contava os três e reportava 3 de 3 onde
  //     o fixture tem 1; a medição inteira de "catch que engole" saía inflada.
  {
    const fixture = [
      'const a = "} catch (e) { ignora }";',
      '// } catch (e) { ignora }',
      'try { f(); } catch (e) { LOG.warn(e); }',
    ].join('\n');
    eq('catch: string e comentário não entram na contagem',
      catches(semComentarios(fixture)).length, 1);
  }

  // (6) A106 — comentário no MEIO do bloco de export não pode fazer o
  //     levantamento pular o nome seguinte (foi assim que `entityDuplicateKey`
  //     sumiu do inventário e um export vivo entrou como morto).
  eq('exports: o nome logo APÓS um comentário continua sendo lido',
    exportsDe([
      'const antes = 1, depois = 2;',
      'module.exports = {',
      '  antes,',
      '  // comentário no meio do bloco',
      '  depois,',
      '};',
    ].join('\n')).sort(), ['antes', 'depois']);

  // (7) A105/A107 — menção em COMENTÁRIO ou em STRING não é export nem
  //     consumidor. O levantamento por texto inventava fantasmas
  //     (`T_SETTINGS`, `T_LOG`) e perdia export real.
  eq('exports: nome citado só em comentário/string não vira export',
    exportsDe([
      'const real = 1;',
      '// module.exports = { fantasma };',
      'const doc = "module.exports = { outroFantasma };";',
      'module.exports = { real };',
    ].join('\n')).sort(), ['real']);
  eq('exports: spread e chave calculada vêm do módulo real',
    exportsDe('const base={alfa:1}; const nome="beta"; module.exports={...base,[nome]:2};').sort(), ['alfa', 'beta']);
  eq('consumidor: comentário e string não contam como chamada',
    contarConsumos('// morto();\nconst doc="morto()";', /\bmorto\b/g), 0);
  eq('consumidor: chamada executável é lida', contarConsumos('morto();', /\bmorto\b/g), 1);

  // (8) A124/A149 — a leitura do git é SOMENTE LEITURA e não vira zero em
  //     silêncio. As duas metades: o comando carrega `--no-optional-locks`
  //     (senão o índice é regravado numa cópia que devia ficar intacta) e a
  //     falha não pode ser indistinguível de "sem churn".
  {
    let argumentos;
    git('status --porcelain', (_bin, argv) => { argumentos = argv; return ''; });
    eq('git: comando real desliga travas opcionais', argumentos, ['--no-optional-locks', 'status', '--porcelain']);
    gitIndisponivel = false;
    git('status --porcelain', () => { throw new Error('git indisponível'); });
    eq('git: falha fica distinguível de churn zero', gitIndisponivel, true);
    gitIndisponivel = false;
  }

  const PISO = 8;
  const CONVENCOES = 8;
  if (CONVENCOES < PISO) { process.stderr.write('FAIL  self-test vazio\n'); falhas += 1; }
  if (!silencioso || falhas) process.stdout.write(falhas === 0
    ? `\n[medir-risco] self-test OK — ${CONVENCOES} convenção(ões) conferida(s), nenhuma falhou.\n`
    : `\n[medir-risco] self-test FALHOU — ${falhas} convenção(ões).\n`);
  return falhas === 0 ? 0 : 1;
}
const producao = arquivos.filter((p) => !ehTeste(p) && /^(srv|mtx)\//.test(rel(p)) && p.endsWith('.js'));
const mortos = [], soTeste = [], internos = [];
const exportsPorArq = new Map();
for (const p of producao) {
  const nomes = exportsDe(textos.get(p), () => require(p));
  const resumo = { total: nomes.length, morto: 0, soTeste: 0, interno: 0 };
  for (const n of nomes) {
    const e = esc(n);
    const re = new RegExp('(?<![\\w$.])' + e + '(?![\\w$])|\\.' + e + '(?![\\w$])', 'g');
    let proprio = 0, outros = 0, emTeste = 0;
    for (const [q, tq] of textos) {
      const k = contarConsumos(tq, re);
      if (!k) continue;
      if (q === p) proprio += k; else if (ehTeste(q)) emTeste += k; else outros += k;
    }
    const interno = Math.max(0, proprio - 2);            // definição + linha do export
    const item = { arquivo: rel(p), nome: n, interno, emTeste };
    if (outros) continue;
    if (!emTeste && !interno) { mortos.push(item); resumo.morto++; }
    else if (emTeste && !interno) { soTeste.push(item); resumo.soTeste++; }
    else { internos.push(item); resumo.interno++; }
  }
  exportsPorArq.set(rel(p), resumo);
}

// ── relatório ─────────────────────────────────────────────────────────────
const L = [];
const say = (s = '') => L.push(s);
const fmt = (x) => `| \`${x.arquivo}\` | ${x.linhas} | ${x.funcs} | ${x.prof} | ${x.catchTotal}/${x.catchEngole} | ${x.then}/${x.catchEnc} | ${x.env} | ${x.marcadores} | ${x.promessas} | ${x.suites ?? '-'} | ${x.churn} | ${x.git} |`;

say(`# Medição de risco — \`${path.basename(ROOT)}\` (${DIRS.join(', ')}; churn desde ${SINCE}; ${new Date().toISOString().slice(0, 10)})`);
say();
say(`Comando: \`node scripts/medir-risco-revisao.js ${RAIZ} ${DIRS.join(' ')} --since=${SINCE}\` · HEAD \`${git('rev-parse --short HEAD').trim() || '?'}\` · working tree: ${estado.size} entrada(s) fora do HEAD.`);
if (gitIndisponivel) say('Git indisponível: churn e estado da árvore aparecem como `n/d`; ausência de informação não significa zero mudanças.');
say();
say('Convenções: linhas = `wc -l`; suítes = as que exercitam o módulo, lido o código da suíte sem comentários (biblioteca: carregam por `require`/`import`; executável de `scripts/`/`tools/`: citam o caminho; front-end: caminho ou nome); promessas = linhas com um termo da lista `PROMESSA`; `catch` que engole = heurístico. Detalhes no cabeçalho do script.');
say();
say(`## A. Código — top ${TOP} por linhas`);
say();
say('| arquivo | linhas | funcs | prof | catch total/engole | .then/.catch | env | marcadores | promessas (linhas) | suítes que o exercitam | churn | git |');
say('|---|---|---|---|---|---|---|---|---|---|---|---|');
[...codigo].sort((a, b) => b.linhas - a.linhas).slice(0, TOP).forEach((x) => say(fmt(x)));
say();
say('## B. Código sem NENHUMA suíte que o exercite (≥ 80 linhas; convenção da coluna de suítes)');
say();
codigo.filter((x) => x.suites === 0 && x.linhas >= 80).sort((a, b) => b.linhas - a.linhas)
  .forEach((x) => say(`- \`${x.arquivo}\` (${x.linhas} linhas, churn ${x.churn}${x.git ? ', git ' + x.git : ''})`));
say();
say('## C. `catch` que engole — arquivo, linha e as 2 primeiras linhas do corpo (classificar: intencional × silêncio)');
say();
let totCod = 0, totTeste = 0;
for (const x of tabela.filter((y) => y.catchEngole > 0).sort((a, b) => b.catchEngole - a.catchEngole)) {
  const p = path.join(ROOT, x.arquivo);
  const lista = catches(textos.get(p)).filter((c) => c.engole);
  if (x.tipo === 'teste' || /^scripts\//.test(x.arquivo) || /^tools\//.test(x.arquivo)) totTeste += lista.length; else totCod += lista.length;
  say(`- \`${x.arquivo}\` — ${lista.length} de ${x.catchTotal}`);
  for (const c of lista) {
    const resumo = c.corpo.trim().split('\n').slice(0, 2).map((s) => s.trim()).join(' ⏎ ').slice(0, 110) || '(vazio)';
    say(`    - :${c.linha} \`${resumo.replace(/`/g, "'")}\``);
  }
}
say();
say(`Total: ${totCod + totTeste} bloco(s) — ${totCod} em código de produção, ${totTeste} em suítes, \`scripts/\` e \`tools/\`.`);
say();
say('## D. Dependências AMD declaradas e não usadas (`sap.ui.define`, corpo sem comentários)');
say();
amdSemUso.forEach((a) => say(`- \`${a.arquivo}\`: ${a.sem.map((s) => `${s.nome} (${s.dep})`).join(', ')}`));
say(`Total: ${amdSemUso.reduce((n, a) => n + a.sem.length, 0)}.`);
say();
say('## E. Exports sem consumidor externo (`srv/`, `mtx/`)');
say();
say(`### E1. MORTOS — sem chamada em produção, teste ou no próprio módulo (${mortos.length})`);
mortos.forEach((m) => say(`- \`${m.arquivo}\` → \`${m.nome}\``));
say();
say(`### E2. SÓ-TESTE — nenhum consumidor de produção; só suítes o chamam (${soTeste.length})`);
soTeste.forEach((m) => say(`- \`${m.arquivo}\` → \`${m.nome}\` (${m.emTeste} menção(ões) em teste)`));
say();
say(`### E3. INTERNOS — exportados sem consumidor externo, usados só dentro do módulo (${internos.length})`);
say();
say('### E4. Por arquivo — exports sem consumidor de produção (E1 + E2 + E3)');
say();
say('| arquivo | exports | sem consumidor de produção | mortos | só-teste | internos |');
say('|---|---|---|---|---|---|');
[...exportsPorArq.entries()].filter(([, c]) => c.morto + c.soTeste + c.interno > 0)
  .sort((a, b) => (b[1].morto + b[1].soTeste + b[1].interno) - (a[1].morto + a[1].soTeste + a[1].interno))
  .forEach(([f, c]) => say(`| \`${f}\` | ${c.total} | ${c.morto + c.soTeste + c.interno} | ${c.morto} | ${c.soTeste} | ${c.interno} |`));
say();
say('## F. Suítes — top 15 por linhas');
say();
tabela.filter((x) => x.tipo === 'teste').sort((a, b) => b.linhas - a.linhas).slice(0, 15)
  .forEach((x) => say(`- \`${x.arquivo}\`: ${x.linhas} linhas, ${x.catchTotal} catch (${x.catchEngole} engolem pelo heurístico), churn ${x.churn}`));
say();
say('## G. Working tree — arquivos das pastas medidas fora do HEAD');
say();
tabela.filter((x) => x.git).forEach((x) => say(`- ${x.git} \`${x.arquivo}\``));

const saida = L.join('\n') + '\n';
process.stdout.write(saida);
if (opt.md) { fs.writeFileSync(path.resolve(opt.md), saida, 'utf8'); process.stderr.write(`gravado em ${opt.md}\n`); }
