'use strict';
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), crypto = require('node:crypto');
const backend = path.resolve(__dirname, '../../../..'), raiz = path.resolve(backend, '../mav-context-engine-shell');
const fixture = path.join(backend, 'temp', 'onda6-shell-' + process.pid);
function copiar(de, para) {
  fs.mkdirSync(para, { recursive: true });
  for (const e of fs.readdirSync(de, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.git'].includes(e.name)) continue;
    const a = path.join(de, e.name), b = path.join(para, e.name);
    if (e.isDirectory()) copiar(a, b); else fs.writeFileSync(b, fs.readFileSync(a));
  }
}
copiar(path.join(raiz, 'apps'), path.join(fixture, 'apps'));
const resultados = [], hash = b => crypto.createHash('sha256').update(b).digest('hex');
function rodar(nome, ferramenta, root, esperado, caso, diagnostico) {
  const args = [path.join(raiz, 'tools', ferramenta), root];
  const r = cp.spawnSync(process.execPath, args, { cwd: raiz, encoding: 'utf8', timeout: 120000, maxBuffer: 16 * 1024 * 1024 });
  const saida = r.stdout + r.stderr;
  fs.writeFileSync(path.join(__dirname, 'onda6-' + nome + '.txt'), saida + '\nPROCESS_EXIT=' + r.status + '\n');
  resultados.push({ nome, comando: [process.execPath, ...args], caso, diagnostico, exit: r.status });
  if (r.status !== esperado || (diagnostico && !saida.includes(diagnostico))) throw Error(nome + ': resultado não discriminou, consulte saída integral');
  console.log(nome + ' EXIT=' + r.status);
}
function mutacao(nome, ferramenta, rel, transform, caso, diagnostico) {
  const p = path.join(fixture, rel), prod = path.join(raiz, rel);
  const antes = fs.existsSync(p) ? fs.readFileSync(p) : null;
  const original = fs.existsSync(prod) ? hash(fs.readFileSync(prod)) : null;
  const mudado = transform(antes ? antes.toString('utf8') : '');
  if (antes && mudado === antes.toString('utf8')) throw Error(nome + ': mutação não aplicada');
  fs.mkdirSync(path.dirname(p), { recursive: true });
  try { fs.writeFileSync(p, mudado); rodar(nome, ferramenta, fixture, 1, caso, diagnostico); }
  finally { if (antes) fs.writeFileSync(p, antes); else fs.unlinkSync(p); }
  if ((antes && hash(fs.readFileSync(p)) !== hash(antes)) || (fs.existsSync(prod) ? hash(fs.readFileSync(prod)) : null) !== original) throw Error(nome + ': restauração divergente');
  resultados.at(-1).restauradoSha256 = antes ? hash(antes) : 'arquivo removido; origem ausente';
  rodar(nome + '-restaurado', ferramenta, fixture, 0, caso);
}
rodar('shell-api-controle', 'test-api-error.js', raiz, 0);
rodar('shell-shared-controle', 'check-shared.js', raiz, 0);
rodar('shell-verbos-controle', 'test-verbos-runtime.js', raiz, 0);
mutacao('M-N11-1', 'test-api-error.js', 'apps/shared/api-error.js', s => s.replace('var sServer = e.status ? (e.message || "") : "";', 'var sServer = e.message || "";'), 'TC-N11-REDE', 'FAIL  TC-N11-REDE');
mutacao('M-N11-2', 'test-api-error.js', 'apps/shared/api-error.js', s => s.replace('var sDetails = e.code || (e.status ? "" : e.message) || undefined;', 'var sDetails = (e.status ? "" : e.message) || undefined;'), 'TC-N11-DETAILS', 'FAIL  TC-N11-DETAILS');
mutacao('M-N11-3', 'test-api-error.js', 'apps/shared/api-error.js', s => s.replace('if (typeof o.onConflict === "function") { o.onConflict(); }', 'void o.onConflict;'), 'TC-N11-CONFLICT', 'FAIL  TC-N11-CONFLICT');
mutacao('M-N17-1', 'test-api-error.js', 'apps/shared/base-controller-core.js', s => s.replace('  "sap/ui/core/Fragment",', '  "sap/m/MessageToast",\n  "sap/ui/core/Fragment",').replace('function (Fragment, JSONModel', 'function (MessageToast, Fragment, JSONModel').replace('ApiError.ok(sMsg);', 'MessageToast.show(sMsg);'), 'TC-N17-TOAST-DELEGADO', 'FAIL  TC-N17-TOAST-DELEGADO');
const copilot = 'apps/ctx-copilot/webapp/controller/Copilot.controller.js';
function noHandler(s, nome, de, para) { const i = s.indexOf('    ' + nome + ': function'); if (i < 0) throw Error(nome); return s.slice(0, i) + s.slice(i).replace(de, para); }
mutacao('M-B-8b', 'test-verbos-runtime.js', copilot, s => noHandler(s, 'onOpenStats', 'if (!this._oUi.getProperty("/chat/conversationId")) { return undefined; }', 'if (!this._oUi.getProperty("/chat/conversationId")) { throw new Error("M-B-8b sem conversa"); }'), 'TC-CEN-6 ④', 'FAIL  TC-CEN-6');
mutacao('M-B-8c', 'test-verbos-runtime.js', copilot, s => noHandler(s, 'onSend', 'if (this._oUi.getProperty("/chat/sending")) { return undefined; }', 'if (this._oUi.getProperty("/chat/sending")) { throw new Error("M-B-8c envio em voo"); }'), 'CP11', 'FAIL  CP11');
const a = path.join(fixture, 'apps/ctx-sources/webapp/ext/controller/N15A.js');
const helper = 'function recarregar(oScope) { return Promise.resolve(oScope.refresh()); }';
fs.writeFileSync(a, helper);
try { mutacao('M-N15-1', 'check-shared.js', 'apps/ctx-sources/webapp/ext/controller/N15B.js', () => helper, 'TC-N15-DUPLICATA', "helper 'recarregar'"); }
finally { fs.unlinkSync(a); }
mutacao('M-N19-1', 'check-shared.js', 'apps/ctx-sources/webapp/view/fragments/ShellHeader.fragment.xml', () => '<core:FragmentDefinition xmlns:core="sap.ui.core" />', 'TC-N19-FRAGMENTO-LOCAL', 'view/fragments/ShellHeader.fragment.xml — homônimo');
fs.writeFileSync(path.join(__dirname, 'onda6-shell-provas.json'), JSON.stringify(resultados, null, 2) + '\n');
if (path.dirname(path.resolve(fixture)) !== path.join(backend, 'temp') || path.basename(fixture) !== 'onda6-shell-' + process.pid) throw Error('fixture fora do alvo de limpeza');
fs.rmSync(fixture, { recursive: true, force: true });
