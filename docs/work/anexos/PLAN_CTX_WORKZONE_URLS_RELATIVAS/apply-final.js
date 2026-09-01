"use strict";
// Aplica sobre audit/fixed-full (tree consertado do desenho original) as correções
// desta síntese: helper v2, session-guard por regex, check-deps com deps especiais,
// fixtures novos nos testes, prosa dos 12 comentários. NÃO toca o repositório.
const fs = require("fs");
const path = require("path");
const OUT = path.join(__dirname, "..", "fixed-full");
const r = (rel) => fs.readFileSync(path.join(OUT, rel), "utf8");
const w = (rel, txt) => fs.writeFileSync(path.join(OUT, rel), txt);
function edit(rel, pairs) {
  let t = r(rel);
  for (const [a, b] of pairs) {
    if (!t.includes(a)) { throw new Error("edit: trecho não encontrado em " + rel + ": " + a.slice(0, 70)); }
    t = t.replace(a, b);
  }
  w(rel, t);
}

// helper v2
fs.copyFileSync(path.join(__dirname, "app-url.js"), path.join(OUT, "apps/shared/app-url.js"));

// session-guard: casador por segmento
edit("apps/shared/session-guard.js", [
  ['  /** Caminhos que SEMPRE devolvem dados (JSON). HTML aqui só pode ser login. */\n  var ROTAS_DE_DADOS = ["/odata/", "/user-api/"];\n',
   `  /**
   * Rotas que SEMPRE devolvem dados (JSON) — casadas por SEGMENTO, em qualquer posição,
   * porque a URL crua do request tem três formas conforme o chamador e a superfície:
   *   "odata/v4/main/$batch"                            ODataModel V4 no standalone (uri RELATIVA do manifest, sem barra inicial)
   *   "/ctx-runs/odata/v4/main/…"                       gateways por fetch (base raiz-absoluta calculada por shared/app-url)
   *   "../<hostId>.mavctxengine.ctxruns/~t~/odata/…"    ODataModel V4 no Work Zone (relativa ao documento /cp.portal/)
   * O \`indexOf\` do prefixo COM barra inicial perdia a 1ª forma: sessão morta deixaria de abrir o diálogo
   * nos apps com ODataModel — exatamente no standalone. HTML aqui só pode ser login.
   */
  var RE_ROTA_DE_DADOS = /(^|\\/)(odata|user-api)\\//;
`],
  ['    var bRotaDeDados = false;\n    for (var i = 0; i < ROTAS_DE_DADOS.length; i++) {\n      if (sUrl.indexOf(ROTAS_DE_DADOS[i]) !== -1) { bRotaDeDados = true; break; }\n    }\n    if (!bRotaDeDados) { return false; }\n',
   '    if (!RE_ROTA_DE_DADOS.test(sUrl)) { return false; }\n']
]);

// prosa (C3): os 12 comentários que citam a forma raiz-absoluta entre aspas/crases
edit("apps/shared/odata-paging.js", [['(ex.: "/odata/v4/main/")', '(ex.: `AppUrl.odata()`, "/ctx-rules/odata/v4/main/" no standalone)']]);
edit("apps/shared/base-controller-core.js", [['Traduz o payload do `/user-api/currentUser` para', 'Traduz o payload do `AppUrl.userApi()` (user-api/currentUser, relativo ao componente) para']]);
edit("apps/shared/user-scopes.js", [['A resposta vem do `/user-api/currentUser` do approuter', 'A resposta vem do `AppUrl.userApi()` (user-api/currentUser da superfície corrente)']]);
edit("apps/ctx-launchpad/webapp/Component.js", [['Traduz o payload do `/user-api/currentUser` para', 'Traduz o payload do `AppUrl.userApi()` para']]);
edit("apps/ctx-sources/webapp/Component.js", [['só sobe quando o `/user-api/currentUser`', 'só sobe quando o `AppUrl.userApi()`']]);
edit("apps/ctx-sources/webapp/annotations/annotations.xml", [['no `$metadata` de `/odata/v4/main/`.', 'no `$metadata` do serviço `odata/v4/main/` (relativo ao componente).']]);
edit("apps/ctx-sources/webapp/ext/lib/write.js", [['escreve em `/odata/v4/main`.', 'escreve no serviço `odata/v4/main/` (base via shared/app-url).']]);
edit("apps/ctx-matrices/webapp/service/Backend.js", [['fala com `/odata/v4/main`.', 'fala com o serviço `odata/v4/main/` (base via shared/app-url).']]);
edit("apps/ctx-onboarding/webapp/service/Api.js", [['fala com `/odata/v4/main`.', 'fala com o serviço `odata/v4/main/` (base via shared/app-url).']]);
edit("apps/ctx-rules/webapp/model/backend.js", [['A rota `/odata/v4/main` do approuter', 'A rota de `odata/v4/main/` do approuter']]);
edit("apps/ctx-runs/webapp/Component.js", [['`/user-api/currentUser` do approuter.', '`AppUrl.userApi()` do approuter.']]);
edit("apps/ctx-runs/webapp/annotations/annotations.xml", [['o serviço `/odata/v4/main` é contrato', 'o serviço `odata/v4/main/` é contrato']]);

// check-deps: deps especiais do AMD
edit("tools/check-deps.js", [[
  '/** Prefixos de módulo servidos pelo runtime do UI5, não pelo app. */\nconst EXTERNOS = [/^sap\\//, /^jquery/];',
  '/**\n * Prefixos de módulo servidos pelo runtime do UI5, não pelo app — e as três dependências\n * ESPECIAIS do AMD (`require`, `exports`, `module`; ui5loader), que não são arquivos.\n */\nconst EXTERNOS = [/^sap\\//, /^jquery/, /^(require|exports|module)$/];'
]]);

// test-session-guard: fixtures das 3 formas + exclusão prefixada
edit("tools/test-session-guard.js", [
  ['  assert.strictEqual(guard._shouldTrigger(401, fnDesafio, "/ctx-sources/shared/session-guard.js"), false);\n',
   '  assert.strictEqual(guard._shouldTrigger(401, fnDesafio, "/ctx-sources/shared/session-guard.js"), false);\n' +
   '  assert.strictEqual(guard._shouldTrigger(401, fnDesafio, "/h.mavctxengine.ctxruns/~t~/resources/sap-ui-core.js"), false, "recurso sob o prefixo do Work Zone não fala pela sessão");\n'],
  ['  assert.strictEqual(guard._shouldTrigger(401, null, "/user-api/currentUser"), true);\n',
   '  assert.strictEqual(guard._shouldTrigger(401, null, "/user-api/currentUser"), true);\n' +
   '  // As TRÊS formas que a base do componente produz (ui5-frontend §5.6): relativa sem barra\n' +
   '  // (ODataModel no standalone), raiz-absoluta calculada (gateways), "../" (ODataModel no WZ).\n' +
   '  assert.strictEqual(guard._shouldTrigger(401, null, "odata/v4/main/$batch"), true, "URL relativa do ODataModel (standalone) ficou fora do escopo");\n' +
   '  assert.strictEqual(guard._shouldTrigger(401, null, "/h.mavctxengine.ctxruns/~t~/odata/v4/main/Rules"), true);\n' +
   '  assert.strictEqual(guard._shouldTrigger(401, null, "/h.mavctxengine.ctxruns/~t~/user-api/currentUser"), true);\n' +
   '  assert.strictEqual(guard._shouldTrigger(401, null, "../h.mavctxengine.ctxruns/~t~/odata/v4/main/$batch"), true);\n'],
  ['  assert.strictEqual(guard._shouldTrigger(200, html, "/user-api/currentUser"), true);\n',
   '  assert.strictEqual(guard._shouldTrigger(200, html, "/user-api/currentUser"), true);\n' +
   '  // REGRESSÃO do contrato de URL: com a uri RELATIVA no manifest, o ODataModel V4 abre\n' +
   '  // "odata/v4/main/$batch" (sem barra) no standalone e "../<host>/~t~/odata/…" no WZ.\n' +
   '  assert.strictEqual(guard._shouldTrigger(200, html, "odata/v4/main/$batch"), true, "sessão morta no ODataModel do standalone passou despercebida");\n' +
   '  assert.strictEqual(guard._shouldTrigger(200, html, "odata/v4/main/"), true, "HEAD do CSRF sem barra inicial");\n' +
   '  assert.strictEqual(guard._shouldTrigger(200, html, "../h.mavctxengine.ctxruns/~t~/odata/v4/main/$batch"), true);\n' +
   '  assert.strictEqual(guard._shouldTrigger(200, html, "/h.mavctxengine.ctxruns/~t~/user-api/currentUser"), true);\n' +
   '  assert.strictEqual(guard._shouldTrigger(200, html, "/foodata/x"), false, "casador de segmento não pode casar substring no meio de palavra");\n']
]);

// test-write: AppUrl injetado
edit("tools/test-write.js", [
  ['  const ApiError = oApiErrorStub || { handle: function () {}, ok: function () {} };\n  return { mod: capturado.factory(Localization, ApiError), chamadas: chamadas, deps: capturado.deps };',
   '  const ApiError = oApiErrorStub || { handle: function () {}, ok: function () {} };\n' +
   '  // Base INJETADA e prefixada como no Work Zone: prova que write.js não carrega literal.\n' +
   '  const AppUrl = { odata: () => BASE_STUB, base: () => PREFIXO_STUB + "/", userApi: () => PREFIXO_STUB + "/user-api/currentUser", resolve: (s) => PREFIXO_STUB + "/" + s };\n' +
   '  return { mod: capturado.factory(Localization, ApiError, AppUrl), chamadas: chamadas, deps: capturado.deps };'],
  ['function carregar(fnFetch, oApiErrorStub) {', 'const PREFIXO_STUB = "/h.mavctxengine.ctxsources/~t~";\nconst BASE_STUB = PREFIXO_STUB + "/odata/v4/main/";\n\nfunction carregar(fnFetch, oApiErrorStub) {'],
  ['    assert.strictEqual(p.url, "/odata/v4/main/Sources(abc)", "URL veio " + p.url);', '    assert.strictEqual(p.url, BASE_STUB + "Sources(abc)", "URL veio " + p.url + " — a base tem de ser a INJETADA (app-url), não literal");']
]);

// test-odata-paging: base prefixada do Work Zone
edit("tools/test-odata-paging.js", [
  ['const BASE = "/odata/v4/main/";\n', 'const BASE = "/odata/v4/main/";\nconst BASE_WZ = "/h.mavctxengine.ctxrules/~t~/odata/v4/main/";\n'],
  ['  await caso("uma página só (sem nextLink) devolve tudo, sem pedir a segunda", async function () {',
   '  await caso("base prefixada (Work Zone / standalone com base do componente): nextLink relativo fica sob o prefixo", async function () {\n' +
   '    assert.strictEqual(Paging._resolve("Rules?$skiptoken=1000", BASE_WZ), BASE_WZ + "Rules?$skiptoken=1000");\n' +
   '    const pedidas = [];\n' +
   '    await Paging.readAll("Rules", { base: BASE_WZ, fetch: fakeFetch([{ value: [1], "@odata.nextLink": "Rules?$skiptoken=1" }, { value: [2] }], pedidas) });\n' +
   '    assert.deepStrictEqual(pedidas, [BASE_WZ + "Rules", BASE_WZ + "Rules?$skiptoken=1"], "a 2ª página saiu do prefixo: " + JSON.stringify(pedidas));\n' +
   '  });\n\n' +
   '  await caso("uma página só (sem nextLink) devolve tudo, sem pedir a segunda", async function () {']
]);

// sync-shared (fonte → 7 cópias)
const apps = fs.readdirSync(path.join(OUT, "apps")).filter((d) => d.startsWith("ctx-"));
for (const f of fs.readdirSync(path.join(OUT, "apps", "shared")).filter((x) => x.endsWith(".js"))) {
  for (const app of apps) {
    fs.copyFileSync(path.join(OUT, "apps", "shared", f), path.join(OUT, "apps", app, "webapp", "shared", f));
  }
}
// check-urls e test-app-url finais no tools/ do tree
fs.copyFileSync(path.join(__dirname, "check-urls.js"), path.join(OUT, "tools/check-urls.js"));
fs.copyFileSync(path.join(__dirname, "test-app-url.js"), path.join(OUT, "tools/test-app-url.js"));
console.log("correções finais aplicadas em", OUT);
