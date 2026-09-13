#!/usr/bin/env node
'use strict';

/**
 * check-env-params.js — a âncora do registro de env aponta para a leitura, e a
 * leitura é estrita.
 *
 * ── O QUE ESTA GUARDA EXISTE PARA IMPEDIR ───────────────────────────────────
 * `docs/runtime/ENVIRONMENT_PARAMS.md` é o registro canônico dos knobs, e
 * `test/lib/test-env-registry.js` (TC-GC-6) já garante que nenhum knob existe
 * sem linha e nenhuma linha existe sem knob. Ninguém conferia as DUAS
 * afirmações que a linha faz além do nome:
 *
 *   (a) a âncora `arquivo.js:NN` da coluna Consumidor aponta para a linha que
 *       REALMENTE lê aquela env — âncora deslocada por uma inserção acima vira
 *       ponteiro para código sem relação, e quem for ajustar o knob lê a linha
 *       errada;
 *   (b) o knob numérico é lido por leitor ESTRITO. O próprio registro declara
 *       "Leitura estrita, sempre", com a razão: `parseInt('120000abc')` devolve
 *       `120000` e `parseInt('12e5')` devolve `12` — um typo no manifest vira
 *       timeout silenciosamente errado.
 *
 * ── EXCEÇÃO DECLARADA ───────────────────────────────────────────────────────
 * Leitura permissiva deliberada se declara na PRÓPRIA LINHA do registro, com
 * as palavras `leitura permissiva` e o motivo. Não há lista dentro do script:
 * a isenção mora onde o leitor do registro a encontra.
 */

const fs = require('node:fs');
const path = require('node:path');
const { criarGuarda, problema, semComentarios } = require('./lib/guarda');

const REGISTRO = 'docs/runtime/ENVIRONMENT_PARAMS.md';
const PASTAS = ['srv', 'mtx'];
const PODA = new Set(['node_modules', 'gen', 'dist', '.git', 'temp']);

/** Leitores estritos do repositório: só dígitos puros, ≤ 0 cai no default. */
const ESTRITOS = /\b(readPositiveIntEnv|positiveIntEnv|numeroEstrito)\s*\(/;
/** Leitores permissivos: engolem sufixo e notação científica. */
const PERMISSIVOS = /\b(Number|parseInt|parseFloat)\s*\(\s*(?:process\.env|env)\b/;

/** Piso anti-vacuidade: registro com poucos knobs é arquivo movido. */
const PISO_KNOBS = 20;

function listar(raiz) {
  const out = [];
  const walk = (dir) => {
    let entradas;
    try { entradas = fs.readdirSync(dir, { withFileTypes: true }); } catch (_e) { return; }
    for (const e of entradas.sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      if (PODA.has(e.name)) { continue; }
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) { walk(abs); continue; }
      if (e.name.endsWith('.js')) { out.push(path.relative(raiz, abs).split(path.sep).join('/')); }
    }
  };
  for (const p of PASTAS) { walk(path.join(raiz, p)); }
  return out;
}

/** Linhas do registro: nome da env, âncoras citadas e a declaração de permissiva. */
function knobsDe(markdown) {
  const out = [];
  const linhas = markdown.split('\n');
  for (let i = 0; i < linhas.length; i += 1) {
    const linha = linhas[i];
    const m = linha.match(/^\|\s*`([A-Z][A-Z0-9_]+)`\s*\|/);
    if (!m) { continue; }
    const ancoras = [...linha.matchAll(/`([\w./-]+\.js):(\d+)`/g)].map((a) => ({ rel: a[1], linha: Number(a[2]) }));
    out.push({
      env: m[1],
      linhaDoRegistro: i + 1,
      ancoras,
      permissivaDeclarada: /leitura permissiva/i.test(linha),
    });
  }
  return out;
}

/**
 * Onde cada env é lida, e como.
 *
 * Duas formas, e a segunda é a que a própria norma prescreve: o acesso direto
 * (`process.env.X`) e o NOME PASSADO COMO STRING ao leitor estrito
 * (`readPositiveIntEnv('X', 30000)`). Ler só a primeira faria a guarda declarar
 * "nenhuma leitura nesse arquivo" para 29 dos 60 knobs — justamente os que
 * seguem a regra.
 *
 * A forma por string só conta quando o nome É um knob do registro: `f('ALGO')`
 * com um nome qualquer em maiúsculas não é leitura de ambiente.
 */
function leiturasDe(codigoPorArquivo, nomesConhecidos) {
  const out = new Map();
  const conhecidos = new Set(nomesConhecidos || []);
  const registra = (env, dados) => {
    if (!out.has(env)) { out.set(env, []); }
    out.get(env).push(dados);
  };
  for (const [rel, codigo] of codigoPorArquivo) {
    const direto = /process\.env\.([A-Z][A-Z0-9_]*)|process\.env\[\s*'([A-Z][A-Z0-9_]*)'\s*\]/g;
    let m;
    while ((m = direto.exec(codigo)) !== null) {
      const env = m[1] || m[2];
      const inicio = codigo.lastIndexOf('\n', m.index) + 1;
      const contexto = codigo.slice(Math.max(inicio, m.index - 120), m.index + 120);
      registra(env, {
        rel,
        linha: codigo.slice(0, m.index).split('\n').length,
        estrita: ESTRITOS.test(contexto),
        permissiva: PERMISSIVOS.test(contexto),
      });
    }
    // Terceira forma: o módulo guarda `process.env` num apelido
    // (`const { env } = process;`) e lê `env.NOME` — é o que o sidecar faz.
    const porApelido = /\benv\.([A-Z][A-Z0-9_]{2,})/g;
    while ((m = porApelido.exec(codigo)) !== null) {
      if (!conhecidos.has(m[1])) { continue; }
      const inicio = codigo.lastIndexOf('\n', m.index) + 1;
      const contexto = codigo.slice(Math.max(inicio, m.index - 120), m.index + 120);
      registra(m[1], {
        rel,
        linha: codigo.slice(0, m.index).split('\n').length,
        estrita: ESTRITOS.test(contexto),
        permissiva: PERMISSIVOS.test(contexto),
      });
    }
    // O nome pode ser o 1º argumento (`readPositiveIntEnv('X', 30000)`) ou vir
    // depois do objeto de ambiente (`positiveIntEnv(env, 'X', 30000)`), que é
    // como o sidecar chama — ele não tem `process.env` implícito no helper.
    const porNome = /([A-Za-z_$][A-Za-z0-9_$]*)\s*\(([^)]{0,60}?)['"]([A-Z][A-Z0-9_]{2,})['"]/g;
    while ((m = porNome.exec(codigo)) !== null) {
      const helper = m[1];
      const env = m[3];
      if (!conhecidos.has(env)) { continue; }
      registra(env, {
        rel,
        linha: codigo.slice(0, m.index).split('\n').length,
        estrita: ESTRITOS.test(`${helper}(`),
        permissiva: PERMISSIVOS.test(`${helper}(process.env`),
      });
    }
  }
  return [...out].map(([env, sitios]) => ({ env, sitios }));
}

function coletar(raiz) {
  const md = fs.existsSync(path.join(raiz, REGISTRO))
    ? fs.readFileSync(path.join(raiz, REGISTRO), 'utf8')
    : '';
  const codigo = new Map();
  for (const rel of listar(raiz)) {
    codigo.set(rel, semComentarios(fs.readFileSync(path.join(raiz, rel), 'utf8')));
  }
  const knobs = knobsDe(md);
  return { knobs, leituras: leiturasDe(codigo, knobs.map((k) => k.env)) };
}

function verificar(m) {
  const problemas = [];
  const porEnv = new Map((m.leituras || []).map((l) => [l.env, l.sitios]));

  for (const knob of m.knobs || []) {
    const sitios = porEnv.get(knob.env) || [];

    // (a) âncora que não aponta para a leitura.
    for (const ancora of knob.ancoras || []) {
      const casa = sitios.some((s) => s.rel === ancora.rel && s.linha === ancora.linha);
      if (casa) { continue; }
      const real = sitios.filter((s) => s.rel === ancora.rel).map((s) => s.linha);
      problemas.push(problema(REGISTRO, knob.linhaDoRegistro,
        `\`${knob.env}\` aponta para ${ancora.rel}:${ancora.linha}, e a leitura não está lá`,
        real.length
          ? `a leitura está em ${ancora.rel}:${real.join(', :')} — corrija a âncora`
          : `nenhuma leitura de \`${knob.env}\` em ${ancora.rel} — a âncora aponta para outro arquivo`));
    }

    // (b) leitura permissiva sem declaração na linha do registro.
    if (knob.permissivaDeclarada) { continue; }
    for (const s of sitios) {
      if (!s.permissiva || s.estrita) { continue; }
      problemas.push(problema(s.rel, s.linha,
        `\`${knob.env}\` é lida por conversão permissiva`,
        "use `readPositiveIntEnv`/`positiveIntEnv` — `parseInt('12e5')` devolve 12 e um typo no manifest vira valor silenciosamente errado — ou escreva `leitura permissiva` com o motivo na linha do registro"));
    }
  }
  return problemas;
}

const KNOB = (extra) => ({ env: 'X_MS', linhaDoRegistro: 7, ancoras: [{ rel: 'srv/a.js', linha: 10 }], permissivaDeclarada: false, ...extra });
const SITIO = (extra) => ({ rel: 'srv/a.js', linha: 10, estrita: true, permissiva: false, ...extra });

const guarda = criarGuarda({
  nome: 'check-env-params',
  coletar,
  verificar,
  piso: (m) => ((m.knobs || []).length < PISO_KNOBS
    ? `só ${(m.knobs || []).length} knob(s) lidos de ${REGISTRO}, piso ${PISO_KNOBS}: o registro mudou de forma e a varredura mede o vácuo`
    : null),
  sumario: (m) => `${m.knobs.length} knob(s) no registro, ${m.leituras.length} env(s) lida(s) no código`,
  ok: 'toda âncora aponta para a leitura, e toda leitura numérica é estrita',
  casos: [
    {
      nome: 'âncora deslocada é acusada',
      modelo: { knobs: [KNOB({})], leituras: [{ env: 'X_MS', sitios: [SITIO({ linha: 42 })] }] },
      espera: 'acusa',
    },
    {
      nome: 'âncora que aponta para outro arquivo é acusada',
      modelo: { knobs: [KNOB({})], leituras: [{ env: 'X_MS', sitios: [SITIO({ rel: 'srv/b.js' })] }] },
      espera: 'acusa',
    },
    {
      nome: 'leitura permissiva sem declaração é acusada',
      modelo: { knobs: [KNOB({})], leituras: [{ env: 'X_MS', sitios: [SITIO({ estrita: false, permissiva: true })] }] },
      espera: 'acusa',
    },
    {
      nome: 'controle: âncora certa e leitor estrito',
      modelo: { knobs: [KNOB({})], leituras: [{ env: 'X_MS', sitios: [SITIO({})] }] },
      espera: 'limpo',
    },
    {
      nome: 'controle: permissiva DECLARADA na linha do registro passa',
      modelo: {
        knobs: [KNOB({ permissivaDeclarada: true })],
        leituras: [{ env: 'X_MS', sitios: [SITIO({ estrita: false, permissiva: true })] }],
      },
      espera: 'limpo',
    },
  ],
});

module.exports = { verificar, knobsDe, leiturasDe, coletar };

if (require.main === module) {
  if (process.argv.includes('--self-test')) { process.exit(guarda.selfTest() ? 0 : 1); }
  guarda.executar();
}
