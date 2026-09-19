'use strict';
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), crypto = require('node:crypto');
const backend = path.resolve(__dirname, '../../../..');
const shell = path.resolve(backend, '../mav-context-engine-shell');
const fase = process.env.ONDA6_FASE || 'baseline';
const resultados = process.env.ONDA6_RESUMIR === '1'
  ? JSON.parse(fs.readFileSync(path.join(__dirname, `onda6-${fase}-vereditos.json`), 'utf8')) : [];
for (const [nome, cwd] of [['backend', backend], ['shell', shell]]) {
  const args = ['--no-optional-locks', '-c', `safe.directory=${cwd.replace(/\\/g, '/')}`, 'status', '--porcelain'];
  const r = cp.spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  fs.writeFileSync(path.join(__dirname, `onda6-${fase}-git-${nome}.txt`), r.stdout + r.stderr + '\nPROCESS_EXIT=' + r.status);
  if (r.status !== 0) throw Error(`git ${nome}: ${r.status}`);
}
for (const [nome, cwd, comando] of [
  ['csn', backend, 'npx.cmd cds compile db/schema.cds --to csn'],
  ['backend-test', backend, 'npm.cmd test'],
  ['backend-lint', backend, 'npm.cmd run lint'],
  ['backend-docs', backend, 'npm.cmd run lint:docs'],
  ['shell-lint', shell, 'npm.cmd run lint']
]) {
  if (process.env.ONDA6_RESUMIR === '1' && ['csn', 'backend-test'].includes(nome)) continue;
  process.stdout.write('INICIO ' + fase + ' ' + nome + '\n');
  const r = cp.spawnSync('cmd.exe', ['/d', '/s', '/c', comando], { cwd, encoding: 'utf8', timeout: 360000, maxBuffer: 32 * 1024 * 1024 });
  fs.writeFileSync(path.join(__dirname, `onda6-${fase}-${nome}.txt`), r.stdout + r.stderr + '\nPROCESS_EXIT=' + r.status + '\n');
  resultados.push({ nome, comando, exit: r.status });
  fs.writeFileSync(path.join(__dirname, `onda6-${fase}-vereditos.json`), JSON.stringify(resultados, null, 2) + '\n');
  if (r.status !== 0) throw Error(`${nome}: ${r.status}`);
  if (nome === 'csn') {
    const hash = crypto.createHash('sha256').update(r.stdout).digest('hex');
    const original = fs.readFileSync(path.join(__dirname, 'csn-antes.sha256'), 'utf8').trim().split(/\s+/)[0];
    if (hash !== original) throw Error(`CSN divergente: ${hash}`);
    fs.writeFileSync(path.join(__dirname, `onda6-${fase}-csn.sha256`), hash + '\n');
  }
  process.stdout.write(nome + ' EXIT=' + r.status + '\n');
}
