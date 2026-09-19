'use strict';
function progresso(msg) { process.stdout.write(msg + '\n'); }
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const backend=path.resolve(__dirname,'../../../..'),shell=path.resolve(backend,'../mav-context-engine-shell');
const resultados=[];
for(const [nome,cwd,comando]of [['backend-test',backend,'npm.cmd test'],['backend-lint',backend,'npm.cmd run lint'],['shell-lint',shell,'npm.cmd run lint']]){
 progresso('INÍCIO '+nome);
 const r=cp.spawnSync('cmd.exe',['/d','/s','/c',comando],{cwd,encoding:'utf8',timeout:360000,maxBuffer:32*1024*1024});
 fs.writeFileSync(path.join(__dirname,'onda5-final-'+nome+'.txt'),r.stdout+r.stderr+'\nPROCESS_EXIT='+r.status+'\n');
 resultados.push({nome,comando,exit:r.status});fs.writeFileSync(path.join(__dirname,'onda5-final-vereditos.json'),JSON.stringify(resultados,null,2));
 progresso(nome+' EXIT='+r.status);if(r.status!==0){process.exitCode=1;break;}
}
