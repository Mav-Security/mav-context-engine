'use strict';
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const backend = path.resolve(__dirname, '../../../..');
const shell = path.resolve(backend, '../mav-context-engine-shell');
const S = (rel, needle) => ['shell/' + rel, needle];
const B = (rel, needle) => ['backend/' + rel, needle];
const alvos = {
  B26: [S('apps/ctx-onboarding/webapp/view/fragments/TypeSources.fragment.xml', 'A lista de tipos é informativa e não selecionável'), B('srv/service.js', 'if (ehPush && !PUSH_TYPES[String(tipo).trim()])')],
  B32: [S('apps/ctx-onboarding/webapp/service/Api.js', '`UserScopes.load` é exceção'), S('apps/ctx-matrices/webapp/service/Backend.js', 'UserScopes.load'), S('apps/ctx-rules/webapp/model/backend.js', 'manifest dele não declara modelo OData nenhum'), S('apps/shared/user-scopes.js', 'fetch(AppUrl.odata() + "myScopes()"')],
  B35: [S('apps/ctx-onboarding/webapp/service/Api.js', 'para em 20 páginas'), S('apps/ctx-matrices/webapp/service/Backend.js', 'teto de 20'), S('apps/ctx-rules/webapp/model/backend.js', 'oResult.truncated'), S('apps/shared/odata-paging.js', 'truncated: true')],
  B37: [S('apps/ctx-onboarding/webapp/view/fragments/AddTargetDialog.fragment.xml', '19 outros Dialog do shell, 16 usam')],
  B38: [S('apps/ctx-onboarding/webapp/model/models.js', '/modeExisting'), S('apps/ctx-onboarding/webapp/controller/Wizard.controller.js', 'm.setProperty("/modeExisting"'), S('apps/ctx-onboarding/webapp/controller/Wizard.controller.js', 'm.setProperty("/hasAvailable"')],
  B61: [S('apps/ctx-onboarding/webapp/view/Wizard.view.xml', 'identidade como `{}`'), S('apps/shared/user-scopes.js', 'var pPapeis = fetch')],
  B96: [S('apps/ctx-onboarding/webapp/controller/Wizard.controller.js', 'this.loadFragment("AddTargetDialog")'), S('apps/ctx-onboarding/webapp/controller/Wizard.controller.js', 'usa diretamente a implementação compartilhada do core')],
  B111: [S('apps/ctx-onboarding/webapp/service/Api.js', '`Transporte.criar` de `apps/shared/odata-transport.js`'), S('apps/shared/odata-transport.js', 'criar:')],
  B118: [S('apps/ctx-onboarding/webapp/controller/Wizard.controller.js', 'CANCEL é a saída segura'), S('apps/ctx-notify/webapp/controller/Settings.controller.js', 'CANCEL é enfatizado'), S('apps/shared/base-controller-core.js', 'emphasizedAction: o.confirmText || MessageBox.Action.OK')],
  B31: [S('apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js', 'Sequencial de propósito'), S('apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js', 'fail(aFailed[0].err)')],
  B33: [S('apps/ctx-matrices/webapp/i18n/i18n.properties', 'apps/shared/i18n/shared.properties'), S('apps/ctx-onboarding/webapp/i18n/i18n.properties', 'apps/shared/i18n/shared.properties'), S('apps/shared/i18n/shared.properties', 'errGenericText=')],
  B36: [S('apps/ctx-matrices/webapp/service/Backend.js', 'rebaixa a `details`'), S('apps/ctx-matrices/webapp/service/Backend.js', 'throw new Error("Identificador inválido')],
  B135: [S('apps/ctx-matrices/webapp/view/MatrixObjectPage.view.xml', 'não reduzir para 50 em revisão editorial'), S('apps/ctx-matrices/webapp/view/MatrixObjectPage.view.xml', 'growingThreshold="100"')],
  B43: [S('apps/ctx-rules/webapp/controller/RulesList.controller.js', 'preserva o terceiro estado'), S('apps/ctx-rules/webapp/controller/RulesList.controller.js', 'bAnyUntypedSource'), S('apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js', 'TRÊS respostas, não duas')],
  B44: [S('apps/ctx-rules/webapp/controller/RulesList.controller.js', 'três requisições a mais'), S('apps/ctx-rules/webapp/controller/RulesList.controller.js', 'Sources?$select=ID,connectorType')],
  B45: [S('apps/ctx-rules/webapp/model/backend.js', 'São CINCO pontos de header'), S('apps/ctx-rules/webapp/model/backend.js', 'HttpLang.comIdioma')],
  B46: [S('apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js', 'Há duas mutações diretas delimitadas'), S('apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js', 'backend.patch("Rules("'), S('apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js', 'backend.remove("Rules("'), B('srv/service.js', "this.before(['UPDATE', 'DELETE'], Rules")],
  B47: [S('apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js', 'tipo não vazio desconhecido'), B('srv/service.js', 'delete payload.connectorType'), B('srv/service.js', "fieldInvalidValue('connectorType', aparado")],
  B49: [S('apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js', 'atual omite `connectorType`'), S('apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js', 'backend.call("dryRunRule"')],
  B65: [S('apps/ctx-rules/webapp/view/RuleObjectPage.view.xml', 'sap.m.Select` tem `editable`'), S('apps/ctx-rules/webapp/view/RuleObjectPage.view.xml', 'DT-CTX-UI-ENABLED-VS-VISIBLE-01'), S('apps/ctx-rules/webapp/view/RuleObjectPage.view.xml', 'enabled="{page>/canEditContent}"')],
  B51: [S('apps/ctx-notify/webapp/controller/Settings.controller.js', 'CREATE/UPDATE do serviço'), S('apps/ctx-notify/webapp/controller/Settings.controller.js', 'mesmo um CREATE'), B('srv/service.js', "this.before(['CREATE', 'UPDATE'], NotificationSettings")],
  B119: [S('apps/ctx-notify/webapp/controller/Settings.controller.js', 'OVERRIDE-INTENCIONAL: cache próprio'), S('apps/ctx-notify/webapp/controller/Settings.controller.js', 'mFragments[sName].then(function (oControl) { oControl.destroy(); }')],
  B59: [S('apps/ctx-runs/webapp/ext/ExtractionActions.js', 'antes do UPDATE assíncrono'), B('srv/service.js', "req.on('done', () =>"), B('srv/service.js', 'return req.reject(artifactExpired(')],
  B56: [S('apps/ctx-sources/webapp/ext/lib/nav.js', 'fallback do `HashChanger` é redundância'), S('apps/ctx-runs/webapp/ext/NavActions.js', 'ExtensionAPI expõe `routing`'), S('tools/test-verbos-runtime.js', 'routing` e `getRouting()` existem'), S('tools/fe-extension-api-double.js', 'routing` **EXISTE**')],
  B57: [S('apps/ctx-sources/webapp/ext/lib/nav.js', 'carimbo vem de `Core.withLanguage`'), S('apps/ctx-sources/webapp/ext/lib/nav.js', 'Core.withLanguage(sFallbackUrl)')],
  B55: [S('apps/shared/base-controller-core.js', 'BaseControllers dos 9 apps')],
  B52: [S('tools/check-i18n.js', 'Hoje os apps usam o método do core'), S('tools/check-i18n.js', 'controllersComOnHelpProprio')],
  B54: [S('tools/check-shared.js', 'em qualquer linha do bloco de comentário imediatamente acima'), S('tools/check-shared.js', 'if (/OVERRIDE-INTENCIONAL')],
  B60: [S('tools/check-verbos.js', 'sete verbos já estão entregues'), S('tools/check-verbos.js', 'const VERBOS = [')],
  B64: [S('tools/test-verbos-runtime.js', 'O `_tick` captura essa'), S('apps/ctx-onboarding/webapp/controller/Wizard.controller.js', 'encerra o laço e mostra o erro')],
  B149: [S('tools/test-verbos-runtime.js', 'União dos dublês usados pelos apps deste bloco'), S('tools/test-verbos-runtime.js', 'amd.deps.map')]
};
const rosterPath = path.join(__dirname, 'onda6-declaracoes-roster.json');
const roster = JSON.parse(fs.readFileSync(rosterPath, 'utf8'));
const esperado = roster.slice(35, 66).map(x => x.id);
if (esperado.length !== 31 || esperado.some(id => !alvos[id]) || Object.keys(alvos).length !== 31) throw Error('inventário shell diverge de 31 IDs');
const encontrar = ([rel, needle]) => {
  const [repo, ...parts] = rel.split('/');
  const abs = path.join(repo === 'shell' ? shell : backend, ...parts);
  const linhas = fs.readFileSync(abs, 'utf8').split(/\r?\n/);
  const pos = linhas.findIndex(l => l.includes(needle));
  if (pos < 0) throw Error('âncora ausente ' + rel + ' :: ' + needle);
  return { arquivo: rel, linha: pos + 1, trecho: linhas[pos].trim(), comando: 'rg -n -F ' + JSON.stringify(needle) + ' ' + rel };
};
const faltantes = [];
const prova = esperado.map(id => ({ id, alvos: alvos[id].map(alvo => {
  try { return encontrar(alvo); }
  catch (e) { faltantes.push(id + ': ' + e.message); return null; }
}) }));
if (faltantes.length) throw Error(faltantes.join('\n'));
const rulesBackend = fs.readFileSync(path.join(shell, 'apps/ctx-rules/webapp/model/backend.js'), 'utf8');
if ((rulesBackend.match(/HttpLang\.comIdioma\(/g) || []).length !== 5) throw Error('B45: carimbo de idioma não tem 5 pontos');
const dialogs = [];
const percorrer = (dir, visit) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) percorrer(abs, visit);
    else visit(abs);
  }
};
for (const e of fs.readdirSync(path.join(shell, 'apps'), { withFileTypes: true })) {
  if (!e.isDirectory()) continue;
  const webapp = path.join(shell, 'apps', e.name, 'webapp');
  if (!fs.existsSync(webapp)) continue;
  percorrer(webapp, abs => {
    if (!abs.endsWith('.xml')) return;
    const txt = fs.readFileSync(abs, 'utf8');
    if (/<Dialog\b/.test(txt)) dialogs.push({ arquivo: path.relative(shell, abs).replaceAll('\\', '/'), margin: txt.includes('sapUiSmallMargin') });
  });
}
const outros = dialogs.filter(x => x.arquivo !== 'apps/ctx-onboarding/webapp/view/fragments/AddTargetDialog.fragment.xml');
if (dialogs.length !== 20 || outros.length !== 19 || outros.filter(x => x.margin).length !== 16 || outros.filter(x => !x.margin).length !== 3) throw Error('B37: medição de Dialog mudou');
prova.find(x => x.id === 'B37').medicao = { total: dialogs.length, outros: outros.length, comMargem: 16, semMargem: outros.filter(x => !x.margin).map(x => x.arquivo) };
const rulesPage = fs.readFileSync(path.join(shell, 'apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js'), 'utf8');
const draft = rulesPage.slice(rulesPage.indexOf('mParams.definition = JSON.stringify({'), rulesPage.indexOf('});', rulesPage.indexOf('mParams.definition = JSON.stringify({')));
if (draft.includes('connectorType')) throw Error('B49: rascunho agora contém connectorType; declaração precisa revisão');
const wizard = fs.readFileSync(path.join(shell, 'apps/ctx-onboarding/webapp/controller/Wizard.controller.js'), 'utf8');
const models = fs.readFileSync(path.join(shell, 'apps/ctx-onboarding/webapp/model/models.js'), 'utf8');
if (/setProperty\(["']\/canContinue/.test(wizard) || /canContinue\s*:/.test(models)) throw Error('B38: /canContinue reapareceu');
const i18n = fs.readFileSync(path.join(shell, 'tools/check-i18n.js'), 'utf8');
if (!i18n.includes('controllersComOnHelpProprio')) throw Error('B52: isenção por controller ausente');
const onHelpProprio = [];
for (const e of fs.readdirSync(path.join(shell, 'apps'), { withFileTypes: true })) {
  if (!e.isDirectory()) continue;
  const webapp = path.join(shell, 'apps', e.name, 'webapp');
  if (!fs.existsSync(webapp)) continue;
  percorrer(webapp, abs => {
    if (!abs.endsWith('.js') || abs.includes(path.sep + 'shared' + path.sep)) return;
    if (/\bonHelp\s*:\s*function/.test(fs.readFileSync(abs, 'utf8'))) onHelpProprio.push(path.relative(shell, abs).replaceAll('\\', '/'));
  });
}
if (onHelpProprio.length) throw Error('B52: onHelp próprio reapareceu: ' + onHelpProprio.join(', '));
prova.find(x => x.id === 'B52').medicao = { onHelpProprio: 0, amostra: 'apps/*/webapp/**/*.js, excluindo shared/ gerado' };
const commit = cp.execFileSync('git', ['--no-optional-locks', '-c', 'safe.directory=C:/Users/Vinicius/OneDrive - MAV Soluções/Projetos GIT - MAV/mav-context-engine-shell', 'show', '--format=%aI', '--no-patch', '4575a41'], { cwd: shell, encoding: 'utf8' }).trim();
if (!commit.startsWith('2026-09-07')) throw Error('B96: data histórica não confere com commit 4575a41');
prova.find(x => x.id === 'B96').historico = { commit: '4575a41', data: commit, comando: 'git show --format=%aI --no-patch 4575a41' };
const norma = JSON.parse(fs.readFileSync(path.join(__dirname, 'onda6-normas-roster.json'), 'utf8'));
const concluido = norma.find(x => x.id === 'N1').estado;
for (const item of prova) {
  const r = roster.find(x => x.id === item.id);
  r.estado = concluido;
  r.sede = item.alvos[0].arquivo + ':' + item.alvos[0].linha;
  r.trecho = item.alvos[0].trecho;
  r.prova = 'onda6-etapa8-declaracoes.json';
  r.alvos = item.alvos.map(x => x.arquivo + ':' + x.linha);
  r.comando = 'node docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa8-conferir.cjs';
}
fs.writeFileSync(path.join(__dirname, 'onda6-etapa8-declaracoes.json'), JSON.stringify(prova, null, 2) + '\n', 'utf8');
fs.writeFileSync(rosterPath, JSON.stringify(roster, null, 2) + '\n', 'utf8');
console.log('ETAPA 8: ' + prova.length + ' IDs, ' + prova.reduce((n, x) => n + x.alvos.length, 0) + ' âncoras conferidas; B45=5; B96=' + commit);
