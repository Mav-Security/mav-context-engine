#!/usr/bin/env node
'use strict';

// TC-GC-6 — todo knob de ambiente do produto está no registro central, e o
// registro não promete knob que não existe.
//
// O buraco que isto fecha: até 2026-08-17 a resposta para "quais são os
// parâmetros do produto?" exigia ler o código. Havia três tabelas parciais e
// nenhuma canônica; `SOURCE_CHECK_TIMEOUT_MS` não aparecia em tabela nenhuma —
// só em prosa. Quem opera o produto precisava adivinhar.
//
// TRÊS ESTRATÉGIAS DE EXTRAÇÃO, porque NENHUMA sozinha vê todas (medido neste
// corpus, 2026-08-17):
//   E1 `process.env.X`      — não vê as lidas por helper (`SOURCE_CHECK_TIMEOUT_MS`,
//                             `CONNECTOR_*`, `SOURCE_BUDGET_PAGES_PER_HOUR`, …)
//   E2 helper estrito       — não vê as diretas (`JANITOR_GRACE_MINUTES`,
//                             `DIGEST_*`, `NOTIFY_MAIL_*`, `WORKER_*`)
//   E3 `env.X`              — é a ÚNICA que vê as do sidecar, que recebe
//                             `env = process.env` como parâmetro (`PURGE_*`)
// Um espelho com uma estratégia só nasceria com a metade do corpus invisível —
// e um registro que não vê a env também não a cobra.
//
// AS REGEXES RODAM SOBRE O CONTEÚDO DO ARQUIVO, NUNCA LINHA A LINHA:
// `CONNECTOR_DESTINATION_TIMEOUT_MS` é lida em chamada quebrada em duas linhas
// (em `srv/lib/destinations.js`, o nome vem na linha seguinte a `readPositiveIntEnv(`)
// e só o `\s*` atravessando o `\n` a enxerga.
// Varredura por linha a perderia — e o eixo inverso então a acusaria como
// fantasma, mandando remover do doc uma env que o código usa de verdade.

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const REGISTRO = path.join(ROOT, 'docs/runtime/ENVIRONMENT_PARAMS.md');

const E1 = /process\.env\.([A-Z][A-Z0-9_]+)/g;
// `readBoolEnv` entra aqui pelo mesmo motivo que `readPositiveIntEnv`: env lida
// por helper é INVISÍVEL a E1 (`process.env.X` não aparece no call site), e uma
// env que o espelho não vê é uma env que o registro não cobra — ela poderia
// sumir do doc sem nada acusar. O helper nasceu com `AI_CHAT_TITLE_GENERATED`.
// O `(?:env,\s*)?` cobre a chamada do SIDECAR, que passa o objeto de ambiente
// antes do nome (`positiveIntEnv(env, 'PURGE_SWEEP_INTERVAL_MS', 6 * …)`) — ele
// é outro pacote e não tem `process.env` implícito no helper. Sem essa metade,
// trocar `Number(env.X)` pelo leitor estrito fazia o knob virar "fantasma".
const E2 = /(?:readPositiveIntEnv|positiveIntEnv|nonNegativeIntEnv|intEnvEntre|readBoolEnv)\(\s*(?:env\s*,\s*)?'([A-Z][A-Z0-9_]+)'/g;
// O lookbehind é o que separa E3 de E1: sem ele, `\benv\.` casa DENTRO de
// `process.env.X` (o \b bate entre o ponto e o `e`), E3 vira superconjunto de
// E1 e a promessa de "três estratégias, cada uma vendo o que as outras não
// veem" fica decorativa — medido em 2026-08-17: E3 solto via 21 das 34, E1
// virava redundante e podia ser removida sem ninguém notar. Com o lookbehind,
// E3 vê exatamente o que só ela vê: as 4 do sidecar, que recebe
// `env = process.env` como PARÂMETRO. A união das três é a mesma (34).
const E3 = /(?<!process\.)\benv\.([A-Z][A-Z0-9_]+)/g;

/** Infra da plataforma: lida pelo código, mas não é knob do produto. */
const EXEMPT_INFRA = Object.freeze({
  VCAP_SERVICES: 'binding BTP — credenciais de serviço, não ajuste de comportamento',
  VCAP_APPLICATION: 'metadados da aplicação injetados pelo runtime CF',
  CF_INSTANCE_INDEX: 'índice da instância, injetado pelo runtime CF',
  PORT: 'porta injetada pelo runtime CF — lida pelo health endpoint; fixá-la quebra o roteamento',
});

let failures = 0;
function check(name, fn) {
  try { fn(); console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.error(`FAIL  ${name}: ${e.message}`); }
}

function jsFiles(...dirs) {
  const out = [];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    (function walk(d) {
      for (const f of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, f.name);
        if (f.isDirectory()) { if (!/node_modules/.test(p)) walk(p); }
        else if (f.isFile() && p.endsWith('.js')) out.push(p);
      }
    })(dir);
  }
  return out;
}

/**
 * Envs lidas pelo código, por arquivo:linha.
 *
 * @param {string[]} files
 * @returns {Map<string, string[]>} env → ['arquivo:linha', …]
 */
function scanEnvs(files) {
  const mapa = new Map();
  for (const abs of files) {
    const conteudo = fs.readFileSync(abs, 'utf8');       // CONTEÚDO, não linhas
    const rel = path.relative(ROOT, abs).split(path.sep).join('/');
    for (const re of [E1, E2, E3]) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(conteudo))) {
        const nome = m[1];
        const linha = conteudo.slice(0, m.index).split('\n').length;
        if (!mapa.has(nome)) mapa.set(nome, []);
        const loc = `${rel}:${linha}`;
        if (!mapa.get(nome).includes(loc)) mapa.get(nome).push(loc);
      }
    }
  }
  return mapa;
}

/** Envs listadas na tabela OWNED do registro (1ª coluna, antes da seção EXEMPT). */
function registryEnvs(md) {
  const corte = md.search(/^## Injetadas pela plataforma/m);
  const owned = corte > 0 ? md.slice(0, corte) : md;
  const out = new Set();
  for (const linha of owned.split(/\r?\n/)) {
    const m = /^\|\s*`([A-Z][A-Z0-9_]+)`\s*\|/.exec(linha);
    if (m) out.add(m[1]);
  }
  return out;
}

console.log('\n── TC-GC-6: envs do código × registro central ──');

const arquivos = jsFiles(path.join(ROOT, 'srv'), path.join(ROOT, 'mtx', 'sidecar', 'lib'));
const lidas = scanEnvs(arquivos);
const owned = [...lidas.keys()].filter((k) => !(k in EXEMPT_INFRA)).sort();
const registradas = registryEnvs(fs.readFileSync(REGISTRO, 'utf8'));

console.log(`     ${arquivos.length} arquivos varridos · ${owned.length} envs OWNED no código · ${registradas.size} no registro`);

check('anti-vacuidade: a varredura e o registro não vieram vazios', () => {
  assert.ok(arquivos.length >= 20, `só ${arquivos.length} arquivos varridos — o walk leu o nada`);
  assert.ok(owned.length >= 20, `${owned.length} envs OWNED — piso 20; as regexes pararam de casar?`);
  assert.ok(registradas.size >= 20, `${registradas.size} linhas no registro — piso 20`);
});

check('toda env lida pelo código está no registro', () => {
  const ausentes = owned.filter((k) => !registradas.has(k));
  assert.deepStrictEqual(ausentes, [],
    'envs lidas em runtime e fora do registro — registre em docs/runtime/ENVIRONMENT_PARAMS.md '
    + 'com default, unidade e consumidor:\n  - '
    + ausentes.map((k) => `${k} (lida em ${lidas.get(k).join(', ')})`).join('\n  - '));
});

check('toda linha do registro corresponde a env realmente lida (sem fantasma)', () => {
  const fantasmas = [...registradas].filter((k) => !lidas.has(k)).sort();
  assert.deepStrictEqual(fantasmas, [],
    'o registro promete knobs que o código não lê — o parâmetro sumiu e o doc ficou:\n  - ' + fantasmas.join('\n  - '));
});

check('as EXEMPT são de fato lidas (a lista não virou allowlist morta)', () => {
  // Exceção que deixa de existir vira convite a esconder env nova sob um nome
  // exempto. Se a plataforma parar de ser lida aqui, a linha tem de sair.
  const mortas = Object.keys(EXEMPT_INFRA).filter((k) => !lidas.has(k));
  assert.deepStrictEqual(mortas, [], `entradas de EXEMPT_INFRA que ninguém lê:\n  - ${mortas.join('\n  - ')}`);
});

check('as três estratégias são todas necessárias (nenhuma sozinha vê o corpus)', () => {
  // O que justifica manter três regexes: cada uma vê um conjunto que as outras
  // não veem. Se uma virar subconjunto das outras, ela pode sair — e este caso
  // é quem avisa.
  const porEstrategia = [E1, E2, E3].map((re) => {
    const s = new Set();
    for (const abs of arquivos) {
      const c = fs.readFileSync(abs, 'utf8');
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(c))) if (!(m[1] in EXEMPT_INFRA)) s.add(m[1]);
    }
    return s;
  });
  porEstrategia.forEach((s, i) => {
    const outras = new Set(porEstrategia.filter((_, j) => j !== i).flatMap((x) => [...x]));
    const exclusivas = [...s].filter((k) => !outras.has(k));
    assert.ok(exclusivas.length >= 1,
      `a estratégia E${i + 1} não vê nada que as outras não vejam — ou o corpus mudou, ou ela pode sair`);
  });
});

// ── DISCRIMINADORES ──────────────────────────────────────────────────────────

check('DISCRIMINADOR: env nova não registrada é acusada nominalmente', () => {
  const tmp = path.join(ROOT, 'test', 'lib', '.tmp-env-probe');
  fs.mkdirSync(tmp, { recursive: true });
  try {
    fs.writeFileSync(path.join(tmp, 'loop.js'), 'const x = process.env.FAKE_KNOB_X;\n', 'utf8');
    const m = scanEnvs(jsFiles(tmp));
    const novas = [...m.keys()].filter((k) => !(k in EXEMPT_INFRA) && !registradas.has(k));
    assert.deepStrictEqual(novas, ['FAKE_KNOB_X'], `não acusou a env fora do registro: ${[...m.keys()]}`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

check('DISCRIMINADOR: linha órfã no registro é acusada como fantasma', () => {
  const sintetico = ['| Env | Default |', '|---|---|', '| `KNOB_QUE_SUMIU` | 1 |',
    '## Injetadas pela plataforma', '| `PORT` | CF |'].join('\n');
  const r = registryEnvs(sintetico);
  assert.ok(r.has('KNOB_QUE_SUMIU'), 'não leu a linha OWNED');
  assert.ok(!r.has('PORT'), 'leu a tabela EXEMPT como se fosse OWNED');
  const fantasmas = [...r].filter((k) => !lidas.has(k));
  assert.deepStrictEqual(fantasmas, ['KNOB_QUE_SUMIU'], 'o eixo inverso não acusaria o fantasma');
});

check('DISCRIMINADOR: chamada quebrada em DUAS linhas é vista (regex sobre conteúdo)', () => {
  const tmp = path.join(ROOT, 'test', 'lib', '.tmp-env-multiline');
  fs.mkdirSync(tmp, { recursive: true });
  try {
    fs.writeFileSync(path.join(tmp, 'd.js'),
      "const T = readPositiveIntEnv(\n  'KNOB_MULTILINHA',\n  30000\n);\n", 'utf8');
    const m = scanEnvs(jsFiles(tmp));
    assert.ok(m.has('KNOB_MULTILINHA'),
      'a env lida em chamada quebrada em duas linhas passou despercebida — a varredura voltou a ser por linha');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

console.log(failures === 0 ? '\nOK — nenhum caso falhou.\n' : `\n${failures} caso(s) falharam.\n`);
process.exit(failures === 0 ? 0 : 1);
