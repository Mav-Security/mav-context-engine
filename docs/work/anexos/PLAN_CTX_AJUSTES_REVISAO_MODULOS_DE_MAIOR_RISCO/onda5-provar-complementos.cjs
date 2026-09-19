'use strict';
function progresso(msg) { process.stdout.write(msg + '\n'); }
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),os=require('node:os');
const backend=path.resolve(__dirname,'../../../..');
const tmp=fs.readFileSync(path.join(__dirname,'onda5-sondas-raiz.txt'),'utf8').trim();
if(!tmp.startsWith(os.tmpdir())||!fs.statSync(tmp).isDirectory())throw Error('Cópia temporária inválida');
const be=path.join(tmp,'backend'),fe=path.join(tmp,'shell');
let log='ETAPA 9 — complementos na cópia '+tmp+'\n';const resultados=[];
function rodar(raiz,check,args=[]){return cp.spawnSync(process.execPath,[path.join(raiz,check),...args],{cwd:raiz,encoding:'utf8',timeout:120000,maxBuffer:32*1024*1024});}
function salvar(id,base,mut,restaurado,ok){const r={id,baseline:base.status,mutante:mut.status,restaurado,passou:ok};resultados.push(r);log+='\n'+JSON.stringify(r)+'\nBASELINE\n'+base.stdout+base.stderr+'\nMUTANTE\n'+mut.stdout+mut.stderr;fs.writeFileSync(path.join(__dirname,'onda5-complementos-resultados.json'),JSON.stringify(resultados,null,2));fs.writeFileSync(path.join(__dirname,'onda5-complementos-mutacoes.txt'),log);progresso(id+' passou='+ok);if(!ok)throw Error(id+' não passou: '+mut.stdout+mut.stderr);}
function prova(id,raiz,check,rel,mutar,args=[],motivo){const p=path.join(raiz,rel),original=fs.readFileSync(p);const base=rodar(raiz,check,args);let mut;try{fs.writeFileSync(p,mutar(original.toString('utf8')));mut=rodar(raiz,check,args);}finally{fs.writeFileSync(p,original);}salvar(id,base,mut,fs.readFileSync(p).equals(original),base.status===0&&mut.status===1&&(!motivo||motivo.test(mut.stdout+mut.stderr)));}
prova('A81',be,'scripts/gen-openapi.js','srv/service.cds',s=>s.replace('entity Systems as projection on db.Systems;',"entity Systems as projection on db.Systems { *, cast('sonda' as String) as sondaOnda5 };"),['--check'],/desatualizado|diverge|regener|defasado/i);
prova('A134-422',be,'test/lib/test-error-contract-sync.js','srv/lib/errors.js',s=>s+'\nmodule.exports.aiContentFiltered = aiContentFiltered;\n',[],/ai_content_filtered.*422/);
const prompt='docs/work/PROMPT_SONDA_COMPLEMENTO.md';fs.writeFileSync(path.join(be,prompt),'# Sonda\nConfere execução.\n- [ ] `grep -c "NAO_EXISTE_SONDA" srv/ai-service.js` → 0\n');
try{prova('A83-execucao',be,'scripts/check-prompt-validacoes.js',prompt,s=>s.replace('srv/ai-service.js','srv/arquivo-inexistente-sonda.js'),['--prompt',prompt],/não foi possível executar/);}finally{fs.unlinkSync(path.join(be,prompt));}
for(const [id,citacao,alvo,simbolo,re]of [['B103-deslocamento','docs/qualidade-ui.md','apps/ctx-onboarding/webapp/view/Wizard.view.xml','IllustratedMessage',/<IllustratedMessage/],['B105-deslocamento','apps/ctx-onboarding/webapp/model/models.js','apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js','setSizeLimit',/\.setSizeLimit\(/]]){
 const c=path.join(fe,citacao),a=path.join(fe,alvo),origC=fs.readFileSync(c),origA=fs.readFileSync(a),linhas=origA.toString('utf8').split('\n'),i=linhas.findIndex(l=>re.test(l));if(i<0)throw Error('Símbolo não encontrado: '+simbolo);
 try{fs.appendFileSync(c,'\n'+(citacao.endsWith('.js')?'// ':'')+'`'+alvo+':'+(i+1)+'` ('+simbolo+')\n');prova(id,fe,'tools/check-ancoras.js',alvo,s=>{const ls=s.split('\n');ls.splice(i,0,'');return ls.join('\n');},[],/não confere o símbolo/);}finally{fs.writeFileSync(c,origC);fs.writeFileSync(a,origA);}
}
// Índice independente: o instrumento lê uma cópia real da árvore Git.
const gitDir=cp.execFileSync('git',['--no-optional-locks','rev-parse','--absolute-git-dir'],{cwd:backend,encoding:'utf8'}).trim();
function copiar(a,b){fs.mkdirSync(b,{recursive:true});for(const e of fs.readdirSync(a,{withFileTypes:true})){if(e.name==='objects')continue;const x=path.join(a,e.name),y=path.join(b,e.name);if(e.isDirectory())copiar(x,y);else if(e.isFile())fs.copyFileSync(x,y);}}
const destino=path.join(be,'.git');if(!fs.existsSync(destino)){copiar(gitDir,destino);fs.symlinkSync(path.join(gitDir,'objects'),path.join(destino,'objects'),'junction');}
const index=path.join(destino,'index'),indiceOriginal=fs.readFileSync(index);const stat=()=>{const s=fs.statSync(index);return {mtime:s.mtimeMs,ctime:s.ctimeMs};};
const medir=path.join(be,'scripts/medir-risco-revisao.js'),original=fs.readFileSync(medir),antes=stat();
const base=rodar(be,'scripts/medir-risco-revisao.js',[be,'srv','mtx','db','--top=2']),depois=stat();let mut,adulterado;
let bloqueado,controle;
try{const alterado=original.toString('utf8').replace("['--no-optional-locks', ...cmd.split(/\\s+/)]","[...cmd.split(/\\s+/)]");fs.writeFileSync(medir,alterado);mut=rodar(be,'scripts/medir-risco-revisao.js',[be,'srv','mtx','db','--top=2']);bloqueado=stat();fs.writeFileSync(medir,alterado.replace("const resultadoAutoprova = selfTest(!opt['self-test']);","const resultadoAutoprova = 0;"));controle=rodar(be,'scripts/medir-risco-revisao.js',[be,'srv','mtx','db','--top=2']);adulterado=stat();}finally{fs.writeFileSync(medir,original);fs.writeFileSync(index,indiceOriginal);}
const preservado=JSON.stringify(antes)===JSON.stringify(depois),protegeu=JSON.stringify(depois)===JSON.stringify(bloqueado),mudou=JSON.stringify(depois)!==JSON.stringify(adulterado);
log+='\nA149 carimbos: '+JSON.stringify({antes,depois,bloqueado,adulterado,preservado,protegeu,mudou,controle:controle.status})+'\n';
salvar('A149-indice',base,mut,fs.readFileSync(medir).equals(original)&&fs.readFileSync(index).equals(indiceOriginal),base.status===0&&mut.status===1&&preservado&&protegeu&&controle.status===0&&mudou);
fs.appendFileSync(path.join(__dirname,'onda5-mutacoes.txt'),'\n'+log);
