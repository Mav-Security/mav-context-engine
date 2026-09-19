'use strict';
function progresso(msg) { process.stdout.write(msg + '\n'); }
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const backend=path.resolve(__dirname,'../../../..'),shell=path.resolve(backend,'../mav-context-engine-shell');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ctx-onda5-sondas-'));
const be=path.join(tmp,'backend'),fe=path.join(tmp,'shell');
function copiar(a,b){fs.mkdirSync(b,{recursive:true});for(const e of fs.readdirSync(a,{withFileTypes:true})){if(['node_modules','.git','dist','gen','mta_archives','resources'].includes(e.name))continue;const x=path.join(a,e.name),y=path.join(b,e.name);if(e.isDirectory())copiar(x,y);else if(e.isFile())fs.copyFileSync(x,y);}}
for(const [repo,raiz,pastas] of [[backend,be,['db','srv','mtx','test','scripts','docs','.agents','.claude','.github','app']],[shell,fe,['apps','tools','docs']]]){fs.mkdirSync(raiz,{recursive:true});for(const p of pastas)copiar(path.join(repo,p),path.join(raiz,p));for(const e of fs.readdirSync(repo,{withFileTypes:true}))if(e.isFile())fs.copyFileSync(path.join(repo,e.name),path.join(raiz,e.name));if(fs.existsSync(path.join(repo,'node_modules')))fs.symlinkSync(path.join(repo,'node_modules'),path.join(raiz,'node_modules'),'junction');}
let log='ETAPA 9 — sondas por ID, cópias '+tmp+'\n';const resultados=[];const baselines=new Map();
function rodar(raiz,rel,args=[]){return cp.spawnSync(process.execPath,[path.join(raiz,rel),...args],{cwd:raiz,encoding:'utf8',timeout:120000,maxBuffer:32*1024*1024});}
function trocar(s,a,b){if(s.split(a).length!==2)throw Error('Âncora não única: '+a);return s.replace(a,b);}
function prova(id,raiz,check,alteracoes,args=[],controles=[],motivo){
 const chave=raiz+check+JSON.stringify(args);if(!baselines.has(chave)){const r=rodar(raiz,check,args);if(r.status!==0)throw Error(id+' baseline: '+r.stdout+r.stderr);baselines.set(chave,r.status);}
 const salvos=new Map();function aplicar(lista){for(const [rel,fn]of lista){const p=path.join(raiz,rel);if(!salvos.has(rel))salvos.set(rel,fs.existsSync(p)?fs.readFileSync(p):null);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,fn(fs.existsSync(p)?fs.readFileSync(p,'utf8'):''));}}
 let r,c;try{aplicar(alteracoes);r=rodar(raiz,check,args);if(controles.length){aplicar(controles);c=rodar(raiz,check,args);}}finally{for(const [rel,b]of salvos){const p=path.join(raiz,rel);if(b===null)fs.unlinkSync(p);else fs.writeFileSync(p,b);}}
 const restaurado=[...salvos].every(([rel,b])=>b===null?!fs.existsSync(path.join(raiz,rel)):fs.readFileSync(path.join(raiz,rel)).equals(b));
 const passou=r.status===1&&(!motivo||motivo.test(r.stdout+r.stderr))&&(!c||c.status===0)&&restaurado;
 const linha={id,check,baseline:0,mutante:r.status,controle:c?c.status:null,restaurado,passou};resultados.push(linha);log+='\n'+JSON.stringify(linha)+'\n'+r.stdout+r.stderr+(c?'\nCONTROLE\n'+c.stdout+c.stderr:'');
 fs.writeFileSync(path.join(__dirname,'onda5-sondas-resultados.json'),JSON.stringify(resultados,null,2));fs.writeFileSync(path.join(__dirname,'onda5-sondas-mutacoes.txt'),log);progresso(id+' mutante='+r.status+' controle='+(c?c.status:'—')+' passou='+passou);if(!passou)throw Error(id+' não passou: '+r.stdout+r.stderr+(c?c.stdout+c.stderr:''));
}
const script=(nome)=>'scripts/'+nome+'.js', tool=(nome)=>'tools/'+nome+'.js';
for(const nome of ['lint-adr-principle','lint-doc-links'])prova('A26-'+nome,be,script(nome),[[script(nome),s=>s.replaceAll('/^ADR-\\d{4}-.*\\.md$/','/^ADR-IMPOSSIVEL-.*\\.md$/')]],[],[],/piso|self-test|SELF-TEST/i);
const medir=script('medir-risco-revisao');
prova('A104',be,medir,[[medir,s=>trocar(s,'  t = mascarar(t);','  t = t;')]],['--self-test'],[],/catch/);
const regexExports='function exportsDe(t, carregar) { return [...t.matchAll(/(?:module\\.)?exports\\.([A-Za-z_$][\\w$]*)\\s*=/g)].map(m=>m[1]);';
prova('A105',be,medir,[[medir,s=>trocar(s,'function exportsDe(t, carregar) {',regexExports)]],['--self-test'],[],/exports/);
prova('A106',be,medir,[[medir,s=>trocar(s,'function exportsDe(t, carregar) {','function exportsDe(t, carregar) { t=t.split("\\n").filter((l,i,ls)=>!(i>0&&ls[i-1].trim().startsWith("//"))).join("\\n");')]],['--self-test'],[],/APÓS|zzDepois|exports/);
prova('A107',be,medir,[[medir,s=>trocar(s,'(mascarar(texto).match(re) || []).length','(texto.match(re) || []).length')]],['--self-test'],[],/consumidor/);
prova('A124-autoprova',be,medir,[[medir,s=>trocar(s,"catch { gitIndisponivel = true; return ''; }","catch { return ''; }")]],['--self-test'],[],/git/);
const semGit=rodar(be,medir,[be,'srv','mtx','db','--top=2']);fs.writeFileSync(path.join(__dirname,'onda5-a124-sem-git.txt'),semGit.stdout+semGit.stderr);if(semGit.status!==0||!semGit.stdout.includes('Git indisponível')||!semGit.stdout.includes('n/d'))throw Error('A124 sem Git não distingue indisponível');
prova('A149-autoprova',be,medir,[[medir,s=>trocar(s,"['--no-optional-locks', ...cmd.split(/\\s+/)]","[...cmd.split(/\\s+/)]")]],['--self-test'],[],/git/);
prova('A134-status',be,'test/lib/test-error-contract-sync.js', [['srv/lib/errors.js',s=>trocar(s,"buildError('connector_not_available', 422, { connectorType })","buildError('connector_not_available', 421, { connectorType })")]],[],[],/connector_not_available.*421/);
prova('A134-filtrado',be,'test/lib/test-error-contract-sync.js',[['srv/ai-service.js',s=>trocar(s,"code: filtrado ? 'ai_content_filtered' : null","code: filtrado ? 'ai_call_failed' : null")]],[],[],/desfecho deve ser 200/);
for(const [id,rel,adendo]of [['A136','mtx/sidecar/lib/ai-rg.js','module.exports._destinationServiceCredentials = function() {};'],['A137','mtx/sidecar/lib/platform.js','module.exports._tables = {};'],['A138','srv/connectors/archive.js','module.exports.markStoredSonda = function() {};']])prova(id,be,script('check-exports-sem-consumidor'),[[rel,s=>s+'\n'+adendo+'\n']],[],[],/nenhum.*consum|sem consumidor|nenhum arquivo/i);
prova('A139',be,'test/integration/test-aggregate-flow.js',[['srv/lib/classifier.js',s=>trocar(s,'valorAtual = await contarLivro(db, cds, pk);','valorAtual = (linha.count ?? 0) + 1;')]],[],[],/TC-EXA-2b|TC-AGG/);
prova('A140',be,'test/lib/test-retention.js',[['srv/lib/retention.js',s=>trocar(s,'in: queue.TERMINAL',"in: ['COMPLETED', 'FAILED']")]],[],[],/TC-AJ-RET-TERMINAL/);
const envDoc='docs/runtime/ENVIRONMENT_PARAMS.md';
prova('A70',be,script('check-env-params'),[[envDoc,s=>s+'\n| `SONDA_ENV_70` | sonda | `srv/lib/sonda-env70.js:1` |\n'],['srv/lib/sonda-env70.js',()=> 'const valor = Number(process.env.SONDA_ENV_70);\n']],[],[['srv/lib/sonda-env70.js',()=>"const valor = readPositiveIntEnv('SONDA_ENV_70', 1);\n"]],/SONDA_ENV_70/);
const originalEnv=fs.readFileSync(path.join(be,envDoc),'utf8'),anchor=/`([\w./-]+\.js):(\d+)`/.exec(originalEnv);
prova('A97',be,script('check-env-params'),[[anchor[1],s=>{const ls=s.split('\n');ls.splice(Number(anchor[2])-1,0,'');return ls.join('\n');}]],[],[],/âncora|linha/i);
prova('A98',be,script('check-env-params'),[[envDoc,s=>s.replace(anchor[0],'`'+anchor[1]+':1`')]],[],[],/âncora|linha/i);
const prompt='docs/work/PROMPT_SONDA_ONDA5.md';
const contagem=fs.readFileSync(path.join(be,'srv/ai-service.js'),'utf8').split('\n').filter(l=>l.includes('ai_content_filtered')).length;
fs.writeFileSync(path.join(be,prompt),'# Sonda\nValida a guarda.\n- [ ] `grep -c "ai_content_filtered" srv/ai-service.js` → '+contagem+'\n');
prova('A83',be,script('check-prompt-validacoes'),[[prompt,s=>s.replace('→ '+contagem,'→ 99999')]],['--prompt',prompt],[],/esperado|99999/);fs.unlinkSync(path.join(be,prompt));
for(const id of ['A94','A95'])prova(id,be,script('check-prompt-validacoes'),[[prompt,()=> '# Sonda\nValida contagem.\n4 mutações: M-SONDA-1, M-SONDA-2.\n']],[],[[prompt,()=> '# Sonda\nValida contagem.\n2 mutações: M-SONDA-1, M-SONDA-2.\n']],/4.*2|declara 4/);
prova('A119',be,script('check-console-logger'),[['srv/lib/sonda119.js',()=> 'const logger = console; aceitar(console);\n']],[],[],/console/);
prova('A48',be,script('check-tx-fronteira'),[['srv/ai-service.js',s=>s+'\nthis.before("READ", "Sources", async req => { const db=cds.db; await db.run(SELECT.from("Sources")); });\n']],[],[],/fronteira|transação|cds\.tx/i);
prova('A60',be,script('check-testables'),[['srv/service.js',s=>s+'\nmodule.exports._testables = {};\n']],[],[],/_testables/);
prova('A19',be,script('check-alias-quotado'),[['mtx/sidecar/lib/platform.js',s=>s.replace('AS "n"','AS n')]],[],[],/alias/i);
prova('A131',be,script('check-escrita-em-conector'),[['srv/connectors/sonda131.js',()=> 'async function sonda(destino) { await destino.putStream("objeto", dados); }\n']],[],[],/putStream/);
for(const [id,app,key]of [['B145','ctx-matrices','chaveOrfaSonda145'],['B146','ctx-rules','helpTitle']]){const base='apps/'+app+'/webapp/';prova(id,fe,tool('check-i18n'),[['i18n/i18n.properties','i18n/i18n_en.properties'].map(rel=>[base+rel,s=>s+'\n'+key+'=x\n'])].flat(),[],id==='B145'?[[base+'view/MatrixList.view.xml',s=>s+'\n<Text text="{i18n>'+key+'}"/>\n']]:[],new RegExp(key));}
prova('B62',fe,tool('check-verbos'),[['tools/lib/chaves-properties.js',s=>trocar(s,'if (continuando) {            // esta linha é VALOR da chave anterior','if (false && continuando) {            // esta linha é VALOR da chave anterior')]],[],[],/self-test|SELF-TEST/i);
// MatrixList usa hoje modelo JSON. O fixture conserva a tabela e simula binding de serviço;
// remover crescimento deve falhar somente no caso OData cobrado pela norma.
const lista='apps/ctx-matrices/webapp/view/MatrixList.view.xml';const listaOriginal=fs.readFileSync(path.join(fe,lista),'utf8');fs.writeFileSync(path.join(fe,lista),listaOriginal.replace('items="{matrices>/}"','items="{/RuleMatrices}"'));baselines.delete(fe+tool('check-view-integrity')+'[]');
prova('B134',fe,tool('check-view-integrity'),[[lista,s=>s.replace('growing="true"','').replace('growingThreshold="50"','')]],[],[[lista,s=>s.replace('<Table','<!-- OVERRIDE-INTENCIONAL: sonda com coleção limitada -->\n                <Table')]],/growing/);fs.writeFileSync(path.join(fe,lista),listaOriginal);
prova('B136',fe,tool('check-view-integrity'),[['apps/ctx-rules/webapp/view/RuleObjectPage.view.xml',s=>s.replace('busyIndicatorDelay="0"','')]],[],[],/busyIndicatorDelay/);
prova('B139',fe,tool('check-ux'),[['apps/ctx-runs/webapp/ext/ExtractionActions.js',s=>s+'\nMessageToast.show("sonda");\n']],[],[],/MessageToast/);
const antigas=JSON.parse(fs.readFileSync(path.join(__dirname,'onda5-etapa8-sondas.json'),'utf8'));
for(const p of antigas){const controles=[];let alteracoes=[[p.rel,s=>s+p.text]];
 if(p.id==='B128')controles.push(['apps/ctx-onboarding/webapp/view/Wizard.view.xml',s=>s+'\n<Text text="{wiz>/naoLido128}"/>']);
 if(p.id==='B130')controles.push(['apps/ctx-rules/webapp/view/RulesList.view.xml',s=>s+'\n<Text text="{list>/totalSonda130}"/><Text text="{list>/shownSonda130}"/>']);
 if(p.id==='B144')controles.push([p.rel,()=> 'sap.ui.define([],function(){return {};});\n']);
 if(p.id==='B147')controles.push([p.rel,s=>s+'require("node:assert").strictEqual(registro.campoSemLeitor147.length,1);\n']);
 if(p.id==='B148')controles.push([p.rel,s=>s+'console.log(oDlg.fragmentoSonda148);\n']);
 if(p.id==='B151')controles.push(['tools/sonda151.js',()=> 'Api._resetTokenSonda151();\n']);
 if(p.id==='B152')controles.push([p.rel,s=>s+'console.log(nLinhasSonda152);\n']);
 prova(p.id,fe,tool(p.guard),alteracoes,[],controles);
}
fs.appendFileSync(path.join(__dirname,'onda5-mutacoes.txt'),'\n'+log);progresso('TOTAL '+resultados.length+' provas verdes; cópia '+tmp);fs.writeFileSync(path.join(__dirname,'onda5-sondas-raiz.txt'),tmp+'\n');
