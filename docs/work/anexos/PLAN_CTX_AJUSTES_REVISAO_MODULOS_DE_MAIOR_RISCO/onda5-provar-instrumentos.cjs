'use strict';
function progresso(msg) { process.stdout.write(msg + '\n'); }
// Executado de fora: cada mutante usa cópia e backup independente.
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process'), os = require('node:os');
const backend = path.resolve(__dirname, '../../../..'), shell = path.resolve(backend, '../mav-context-engine-shell');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ctx-onda5-instrumentos-'));
const backup = fs.mkdtempSync(path.join(os.tmpdir(), 'ctx-onda5-backup-instrumentos-'));
function copiar(a,b) { fs.mkdirSync(b,{recursive:true}); for(const e of fs.readdirSync(a,{withFileTypes:true})){ const x=path.join(a,e.name),y=path.join(b,e.name); if(e.isDirectory())copiar(x,y);else if(e.isFile())fs.copyFileSync(x,y); } }
for (const [repo, pasta] of [[backend, 'scripts'], [shell, 'tools']]) {
  copiar(path.join(repo, pasta), path.join(tmp, pasta));
  copiar(path.join(repo, pasta), path.join(backup, pasta));
}
function trocar(src, antes, depois) {
  if (src.split(antes).length !== 2) throw Error('Âncora não única: ' + antes);
  return src.replace(antes, depois);
}
const specs = [
  ['01','scripts/check-harness.js','recusa de unref', s=>trocar(s,'if (iBoot >= 0) {','if (false && iBoot >= 0) {')],
  ['02','scripts/check-autoprova.js','declaração aceita sem símbolo',s=>trocar(s,'function declaraSelfTest(codigoMascarado) {','function declaraSelfTest(codigoMascarado) { return true;')],
  ['03','scripts/medir-risco-revisao.js','catch em comentário/string',s=>trocar(s,'  t = mascarar(t);','  t = t;'), '--self-test'],
  ['04','scripts/check-exports-sem-consumidor.js','comentário conta como consumidor',s=>s, null,'scripts/lib/guarda.js',s=>trocar(s,'function mascarar(src, opcoes) {','function mascarar(src, opcoes) { return src;')],
  ['05','scripts/check-env-params.js','ignorar linha da âncora',s=>trocar(s,'s.rel === ancora.rel && s.linha === ancora.linha','s.rel === ancora.rel')],
  ['06','scripts/check-prompt-validacoes.js','aceitar total divergente',s=>trocar(s,'if (e.total === e.ids.length) { continue; }','if (true) { continue; }')],
  ['07','scripts/check-console-logger.js','ignorar console como argumento',s=>trocar(s,"else if (/[(,]\\s*$/.test(antes)) { forma = 'argumento'; }","else if (/[(,]\\s*$/.test(antes)) { continue; }")],
  ['08','scripts/check-tx-fronteira.js','aceitar cds.db como fronteira',s=>trocar(s,'function sobTransacao(mascarado, indice) {','function sobTransacao(mascarado, indice) { if (/cds\\.db/.test(mascarado)) return true;')],
  ['09','scripts/check-testables.js','reduzir a uma declaração por arquivo',s=>trocar(s,'const decls = s.declaracoes || [];','const decls = (s.declaracoes || []).slice(0, 1);')],
  ['10','scripts/gen-openapi.js','achatar contratos diferentes',s=>trocar(s,'function canonical(v) {','function canonical(v) { return {};'), '--check'],
  ['11','scripts/check-alias-quotado.js','ignorar alias não quotado',s=>trocar(s,'function aliasesNusDe(literal) {','function aliasesNusDe(literal) { return [];')],
  ['12','scripts/check-escrita-em-conector.js','somente method literal',s=>trocar(s,"[[VERBOS, 'verbo HTTP'], [SDK, 'chamada de SDK']]","[[VERBOS, 'verbo HTTP']]")],
  ['13','tools/check-i18n.js','core volta a lista literal',s=>trocar(s,'function chavesDoCore(fontes) {','function chavesDoCore(fontes) { return ["legado"];')],
  ['14','tools/lib/chaves-properties.js','ignorar continuação',s=>trocar(s,'if (continuando) {            // esta linha é VALOR da chave anterior','if (false && continuando) {            // esta linha é VALOR da chave anterior')],
  ['15','tools/check-deps.js','não resolver fragmento curto',s=>trocar(s,'function nomeDoFragmentoCurto(app, curto, ehCompartilhado) {','function nomeDoFragmentoCurto(app, curto, ehCompartilhado) { return null;')],
  ['16','tools/check-shared.js','coleta só BaseController',s=>trocar(s,'function redeclaracoesDe(controllers) {','function redeclaracoesDe(controllers) { controllers = controllers.filter(c => c.rel === "controller/BaseController.js");')],
  ['17','tools/check-verbos.js','ignorar press fora da lista fixa',s=>trocar(s,'for (const p of m.pressDosManifests || []) {','for (const p of []) {')],
  ['18','tools/test-verbos-runtime.js','comparação tautológica',s=>trocar(s,'const somaDasParcelas = parcelas.reduce(function (soma, parcela) { return soma + parcela; }, 0);','const somaDasParcelas = executados;'), '--self-test'],
  ['19','tools/check-view-integrity.js','aceitar id que só existe em outro app',s=>trocar(s,'const ids = idsPorApp.get(mk.app) || new Set();','const ids = new Set([...idsPorApp.values()].flatMap(ids => [...ids]));')],
  ['20','tools/check-ancoras.js','comparar apenas arquivo',s=>s.replace(/const correta = [^\n]+;/,'const correta = Boolean(alvo);')],
  ['21','tools/check-modelo-sem-leitor.js','escrita conta como leitura',s=>trocar(s,'function temLeitor(arquivos, caminho, registro) {','function temLeitor(arquivos, caminho, registro) { return true;')],
  ['22','tools/check-ux.js','ignorar toast cru em extensão FE',s=>{const i=s.indexOf('// R5 §14');return s.slice(0,i)+trocar(s.slice(i),'for (const f of info.js) {','for (const f of info.js.filter(f => f.rel.startsWith("controller/"))) {');}],
  ['23','tools/check-amd-unused.js','comentário conta como uso',s=>trocar(s,'const corpo = codigo.slice(modulo.inicio + 1, modulo.fim);','const corpo = a.txt.slice(modulo.inicio + 1, modulo.fim);')],
  ['24','tools/check-membros-sem-uso.js','aceitar membros sem leitor',s=>trocar(s,'function verificar(m) {','function verificar(m) { return [];')]
];
let log = '\n\nETAPA 9 — prova externa dos 24 instrumentos, após correções autorizadas.\nCópia: '+tmp+'\nBackup: '+backup+'\n';
const resultados=[];
function executar(rel, raiz, flag) {
  return cp.spawnSync(process.execPath,[path.join(tmp,rel),raiz,...(flag?[flag]:[])],{cwd:raiz,encoding:'utf8',maxBuffer:32*1024*1024,timeout:120000});
}
for (const [id, rel, nome, alterar, flag, helper, alterarHelper] of specs) {
  const raiz=rel.startsWith('tools/')?shell:backend;
  const alvo=path.join(tmp,rel), original=fs.readFileSync(path.join(backup,rel),'utf8');
  const base=executar(rel,raiz,flag);
  if(base.status!==0) throw Error(id+' baseline falhou: '+base.stdout+base.stderr);
  let r;
  try {
    fs.writeFileSync(alvo,alterar(original));
    if(helper)fs.writeFileSync(path.join(tmp,helper),alterarHelper(fs.readFileSync(path.join(backup,helper),'utf8')));
    r=executar(rel,raiz,flag);
  } finally {
    fs.copyFileSync(path.join(backup,rel),alvo);
    if(helper)fs.copyFileSync(path.join(backup,helper),path.join(tmp,helper));
  }
  const restaurado=fs.readFileSync(alvo,'utf8')===original, intacto=fs.readFileSync(path.join(raiz,rel),'utf8')===original;
  const detectado=r.status===1 && /self-test|SELF-TEST/i.test(r.stdout+r.stderr) && /FALH/i.test(r.stdout+r.stderr);
  log+='\n'+id+' | '+rel+' | '+nome+' | baseline '+base.status+' | mutante '+r.status+' | autoprova '+detectado+' | restaurado '+restaurado+' | fonte intacta '+intacto+'\n'+r.stdout+r.stderr;
  resultados.push({id,rel,nome,baseline:base.status,mutante:r.status,detectado,restaurado,intacto});
  fs.writeFileSync(path.join(__dirname,'onda5-instrumentos-resultados.json'),JSON.stringify(resultados,null,2));
  fs.writeFileSync(path.join(__dirname,'onda5-instrumentos-mutacoes.txt'),log);
  progresso(id+' '+rel+' baseline=0 mutante='+r.status+' autoprova='+detectado);
}
fs.appendFileSync(path.join(__dirname,'onda5-mutacoes.txt'),log);
if(resultados.some(r=>!r.detectado||!r.restaurado||!r.intacto))process.exitCode=1;
