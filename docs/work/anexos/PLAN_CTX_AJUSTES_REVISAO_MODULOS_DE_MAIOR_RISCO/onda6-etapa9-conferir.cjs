'use strict';
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const root = path.resolve(__dirname, '../../../..');
const shell = path.resolve(root, '../mav-context-engine-shell');
const P = 'docs/work/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_NORMA_E_PROSA.md';
const L = 'docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md';
const H = 'docs/work/done/PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO.md';
const I = 'docs/work/done/PROMPT_CTX_IA_CONVERSA.md';
const S = (rel, needle) => ['shell/' + rel, needle];
const B = (rel, needle) => ['backend/' + rel, needle];
const alvos = {
  A22: [B(P, '| F-NP-09 | 9 — A22 |'), B(L, 'A22 aponta'), B(H, '| M-A-2 |'), B('test/lib/test-lob-predicate-guard.js', "check('TC-GRD-15b:")],
  A24: [B(P, '| F-NP-10 | 9 — A24 |'), B(L, 'A24 aponta'), B(H, '| M-A-8 |'), B('test/integration/test-extraction-pipeline.js', "check('TC-E1: acima"), B('test/integration/test-extraction-pipeline.js', "check('TC-E5 (abort):")],
  A25: [B(P, '| F-NP-11 | 9 — A25 |'), B(L, 'A25 aponta'), B(H, '| M-A-13 |'), B('test/integration/test-aggregate-flow.js', "check('TC-AGG-9:")],
  A96: [B(P, '| F-NP-12 | 9 — A96 |'), B(L, 'A96 aponta'), B(I, '| F9 |'), B('srv/ai-service.js', 'async function arbitrarClientTurnId')],
  B68: [B(P, '| F-NP-13 | 9 — B68 |'), B(L, 'B68 aponta'), S('apps/ctx-onboarding/webapp/controller/Wizard.controller.js', 'm.setProperty("/selectedPackId"'), S('apps/ctx-onboarding/webapp/view/Wizard.view.xml', 'wiz>/matrix')],
  B107: [B(P, '| F-NP-14 | 9 — B107 |'), B(L, 'B107 aponta'), B('scripts/medir-risco-revisao.js', 'engole: !ENGOLE_NAO.test(corpo)')]
};
const rosterPath = path.join(__dirname, 'onda6-declaracoes-roster.json');
const roster = JSON.parse(fs.readFileSync(rosterPath, 'utf8'));
const esperado = roster.slice(66).map(x => x.id);
if (roster.length !== 72 || esperado.length !== 6 || esperado.some(id => !alvos[id]) || Object.keys(alvos).length !== 6) throw Error('inventário de registro diverge de 6/72 IDs');
const localizar = ([rel, needle]) => {
  const [repo, ...parts] = rel.split('/');
  const linhas = fs.readFileSync(path.join(repo === 'shell' ? shell : root, ...parts), 'utf8').split(/\r?\n/);
  const pos = linhas.findIndex(l => l.includes(needle));
  if (pos < 0) throw Error('âncora ausente ' + rel + ' :: ' + needle);
  return { arquivo: rel, linha: pos + 1, trecho: linhas[pos].trim(), comando: 'rg -n -F ' + JSON.stringify(needle) + ' ' + rel };
};
const prova = esperado.map(id => ({ id, alvos: alvos[id].map(localizar) }));
const plano = fs.readFileSync(path.join(root, L), 'utf8');
if (!plano.includes('| F4 | Prosa de desenvolvedor') || !plano.includes('72 (66 em arquivo, 6 em registro)') || !plano.includes('F6 (20) + F4 (72)')) throw Error('F4/onda 6 não foi corrigida para 72');
const prompt = fs.readFileSync(path.join(root, P), 'utf8');
if (!prompt.includes('72 ids únicos: 66 com edição/conferência de arquivo e 6 somente de registro')) throw Error('PROMPT não registra a enumeração verificada');
const testExtraction = fs.readFileSync(path.join(root, 'test/integration/test-extraction-pipeline.js'), 'utf8');
if (testExtraction.indexOf("check('TC-E1: acima") >= testExtraction.indexOf("check('TC-E5 (abort):")) throw Error('A24: ordem TC-E1/TC-E5 mudou');
const oldAI = cp.execFileSync('git', ['--no-optional-locks', '-c', 'safe.directory=C:/Users/Vinicius/OneDrive - MAV Soluções/Projetos GIT - MAV/mav-context-engine', 'show', 'a9b1e5c:srv/ai-service.js'], { cwd: root, encoding: 'utf8' });
if (oldAI.includes('turnoPersistido') || !oldAI.includes('async function arbitrarClientTurnId')) throw Error('A96: símbolo histórico mudou');
prova.find(x => x.id === 'A96').historico = { commit: 'a9b1e5c', simbolo: 'arbitrarClientTurnId', comando: 'git show a9b1e5c:srv/ai-service.js | rg -n arbitrarClientTurnId' };
const norma = JSON.parse(fs.readFileSync(path.join(__dirname, 'onda6-normas-roster.json'), 'utf8'));
const concluido = norma.find(x => x.id === 'N1').estado;
for (const item of prova) {
  const r = roster.find(x => x.id === item.id);
  r.estado = concluido;
  r.sede = item.alvos[0].arquivo + ':' + item.alvos[0].linha;
  r.trecho = item.alvos[0].trecho;
  r.prova = 'onda6-etapa9-registros.json';
  r.alvos = item.alvos.map(x => x.arquivo + ':' + x.linha);
  r.comando = 'node docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa9-conferir.cjs';
}
fs.writeFileSync(path.join(__dirname, 'onda6-etapa9-registros.json'), JSON.stringify(prova, null, 2) + '\n', 'utf8');
fs.writeFileSync(rosterPath, JSON.stringify(roster, null, 2) + '\n', 'utf8');
console.log('ETAPA 9: 6 registros, ' + prova.reduce((n, x) => n + x.alvos.length, 0) + ' âncoras; declarações 72/72; F4=72');
