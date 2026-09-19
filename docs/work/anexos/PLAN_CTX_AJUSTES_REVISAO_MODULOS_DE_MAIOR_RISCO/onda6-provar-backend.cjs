'use strict';
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), crypto = require('node:crypto');
const raiz = path.resolve(__dirname, '../../../..');
const fixture = path.join(raiz, 'temp', 'onda6-backend-' + process.pid);
fs.mkdirSync(fixture, { recursive: true });
function copiar(origem, destino) {
  fs.mkdirSync(destino, { recursive: true });
  for (const e of fs.readdirSync(origem, { withFileTypes: true })) {
    const de = path.join(origem, e.name), para = path.join(destino, e.name);
    if (e.isDirectory()) copiar(de, para); else fs.writeFileSync(para, fs.readFileSync(de));
  }
}
copiar(path.join(raiz, 'srv'), path.join(fixture, 'srv'));
const suite = path.join(raiz, 'test/lib/test-norma-helpers.js');
const resultados = [];
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
function rodar(nome, args, esperado, casos = []) {
  const r = cp.spawnSync(process.execPath, args, { cwd: raiz, encoding: 'utf8', timeout: 60000, maxBuffer: 8 * 1024 * 1024 });
  const saida = r.stdout + r.stderr;
  fs.writeFileSync(path.join(__dirname, 'onda6-' + nome + '.txt'), saida + '\nPROCESS_EXIT=' + r.status + '\n');
  resultados.push({ nome, comando: [process.execPath, ...args], exit: r.status, casos });
  if (r.status !== esperado || casos.some(c => !saida.includes('FAIL: ' + c))) throw Error(nome + ': prova não discriminou: ' + saida);
  console.log(nome + ' EXIT=' + r.status);
}
rodar('n6-n7-controle', [suite], 0);
for (const [nome, rel, mutar, casos] of [
  ['M-N6-1', 'srv/service.js', s => s.replace("const { readPositiveIntEnv: positiveIntEnv } = require('./lib/destinations');", "function positiveIntEnv(name, fallback) { const value = Number(process.env[name]); return Number.isFinite(value) && value > 0 ? value : fallback; }"), ['TC-N6-UNICA', 'TC-N6-FRACAO-CONSUMIDOR']],
  ['M-N7-1', 'srv/lib/ai/json-response.js', s => s.replace("const j = semCerca.lastIndexOf('}');", 'const j = -1;'), ['TC-N7-CERCA-TEXTO']]
]) {
  const original = fs.readFileSync(path.join(raiz, rel));
  const p = path.join(fixture, rel);
  const antes = fs.readFileSync(p);
  const mutado = mutar(antes.toString('utf8'));
  if (mutado === antes.toString('utf8')) throw Error(nome + ': mutação não aplicada');
  try { fs.writeFileSync(p, mutado); rodar(nome, [suite, fixture], 1, casos); }
  finally { fs.writeFileSync(p, antes); }
  if (hash(fs.readFileSync(p)) !== hash(antes) || hash(fs.readFileSync(path.join(raiz, rel))) !== hash(original)) throw Error(nome + ': restauração divergiu');
  resultados.at(-1).restauradoSha256 = hash(antes);
  rodar(nome + '-restaurado', [suite, fixture], 0);
}
for (const rel of ['srv/service.js', 'srv/lib/extract/exporter.js', 'srv/ai-service.js', 'srv/lib/ai/analysis-planner.js', 'srv/lib/ai/json-response.js', 'test/lib/test-norma-helpers.js']) rodar('check-' + path.basename(rel), ['--check', rel], 0);
fs.writeFileSync(path.join(__dirname, 'onda6-backend-provas.json'), JSON.stringify(resultados, null, 2) + '\n');
if (path.dirname(path.resolve(fixture)) !== path.join(raiz, 'temp') || path.basename(fixture) !== 'onda6-backend-' + process.pid) throw Error('fixture fora do alvo de limpeza');
fs.rmSync(fixture, { recursive: true, force: true });
