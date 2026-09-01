/**
 * Prova o contrato de `apps/shared/app-url.js` sem browser: a base é a do COMPONENTE
 * (toUrl do namespace), nunca literal, nunca o documento; é caminho raiz-absoluto com
 * barra final (invariante dos idiomas `charAt(0) === "/"` em Api.js/write.js/odata-paging);
 * o namespace vem do id do módulo (inclusive multi-segmento); as três guardas LANÇAM
 * (id fora do padrão, namespace sem resource root, outra origem); `resolve` com barra
 * inicial ou esquema LANÇA.
 * Molde: tools/test-nav.js (carregarAmd com `sap`, `document` injetados).
 */
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const ROOT = process.argv[2] || path.join(__dirname, "..");
const HELPER = path.join(ROOT, "apps", "shared", "app-url.js");

let falhas = 0;
function caso(nome, fn) {
  try { fn(); console.log("    ok  " + nome); }
  catch (e) { falhas++; console.log("  FAIL  " + nome + ": " + e.message); }
}

/**
 * @param {string} sModuleId id que o loader entregaria em `module.id`
 * @param {string|function} vToUrl valor de `toUrl(<namespace>)`, ou função (nome → url).
 *   Como string, `toUrl("")` (prefixo padrão do UI5) devolve "/resources".
 * @param {string} sBaseURI `document.baseURI`
 * @returns {{deps: string[], mod: object, chamadas: string[]}}
 */
function carregar(sModuleId, vToUrl, sBaseURI) {
  const src = fs.readFileSync(HELPER, "utf8");
  const chamadas = [];
  const fnToUrl = typeof vToUrl === "function" ? vToUrl : (s) => (s === "" ? "/resources" : vToUrl);
  let capturado = null;
  const sap = { ui: {
    define: function (deps, factory) { capturado = { deps, factory }; },
    require: { toUrl: function (s) { chamadas.push(s); return fnToUrl(s); } }
  } };
  const document = { baseURI: sBaseURI };
  new Function("sap", "document", "URL", src)(sap, document, URL);
  if (!capturado) { throw new Error("app-url.js não chamou sap.ui.define"); }
  const mod = capturado.factory({ id: sModuleId });
  return { deps: capturado.deps, mod, chamadas };
}

const STANDALONE = "https://t-mav-ctx-shell.cfapps.example/ctx-runs/?sap-ui-language=en";
const WORKZONE = "https://cust.launchpad.cfapps.example/cp.portal/html5-ui5appruntime.html?fdcInfo=x";
const PREFIXO = "/1234abcd.mavctxengine.ctxruns/~20260828~";

console.log("\n── test-app-url ──");

caso("declara a dependência especial \"module\" e nada mais", function () {
  assert.deepStrictEqual(carregar("ctx-runs/shared/app-url", ".", STANDALONE).deps, ["module"]);
});

caso("não chama toUrl no carregamento (avaliação preguiçosa)", function () {
  assert.strictEqual(carregar("ctx-runs/shared/app-url", ".", STANDALONE).chamadas.length, 0);
});

caso("standalone: toUrl(ns) = \".\" → base /ctx-runs/ (sem a query do documento)", function () {
  const { mod } = carregar("ctx-runs/shared/app-url", ".", STANDALONE);
  assert.strictEqual(mod.base(), "/ctx-runs/");
  assert.strictEqual(mod.odata(), "/ctx-runs/odata/v4/main/");
  assert.strictEqual(mod.userApi(), "/ctx-runs/user-api/currentUser");
});

caso("Work Zone: toUrl(ns) = prefixo com ~token~ → o documento /cp.portal/ NÃO aparece", function () {
  const { mod } = carregar("ctx-runs/shared/app-url", PREFIXO, WORKZONE);
  assert.strictEqual(mod.base(), PREFIXO + "/");
  assert.strictEqual(mod.odata(), PREFIXO + "/odata/v4/main/");
  assert.strictEqual(mod.userApi(), PREFIXO + "/user-api/currentUser");
  assert.ok(mod.base().indexOf("cp.portal") === -1, "vazou o documento");
});

caso("toUrl com barra final ou como URL absoluta de MESMA origem → mesmo pathname", function () {
  assert.strictEqual(carregar("ctx-runs/shared/app-url", "./", STANDALONE).mod.base(), "/ctx-runs/");
  assert.strictEqual(carregar("ctx-runs/shared/app-url", "https://cust.launchpad.cfapps.example" + PREFIXO + "/", WORKZONE).mod.base(), PREFIXO + "/");
});

caso("namespace sai do id do módulo — inclusive o sem hífen (ctxonboarding)", function () {
  const r = carregar("ctxonboarding/shared/app-url", ".", "https://h/ctx-onboarding/");
  assert.strictEqual(r.mod.namespace, "ctxonboarding");
  r.mod.base();
  assert.deepStrictEqual(r.chamadas.filter((s) => s !== ""), ["ctxonboarding"], "toUrl deve receber exatamente o namespace");
  assert.strictEqual(r.mod.odata(), "/ctx-onboarding/odata/v4/main/");
});

caso("id pontuado (br.com.mav.x → br/com/mav/x/shared/app-url): namespace multi-segmento INTEIRO", function () {
  const r = carregar("br/com/mav/x/shared/app-url", "/apps/x/~t~", "https://h/cp.portal/html5-ui5appruntime.html");
  assert.strictEqual(r.mod.namespace, "br/com/mav/x");
  assert.strictEqual(r.mod.base(), "/apps/x/~t~/");
  assert.ok(r.chamadas.includes("br/com/mav/x"), "toUrl recebeu " + JSON.stringify(r.chamadas) + " — cortou o namespace no 1º segmento");
});

caso("GUARDA 1: id de módulo fora de <namespace>/shared/app-url LANÇA no carregamento", function () {
  assert.throws(() => carregar("ctx-runs/util/app-url", ".", STANDALONE), /id de módulo inesperado/);
  assert.throws(() => carregar("shared/app-url", ".", STANDALONE), /id de módulo inesperado/);
});

caso("GUARDA 2: namespace sem resource root (toUrl cai em /resources/<ns>) LANÇA em base()", function () {
  const semRegistro = (s) => (s === "" ? "/resources" : "/resources/" + s);
  const { mod } = carregar("br/com/mav/x/shared/app-url", semRegistro, STANDALONE);
  assert.throws(() => mod.base(), /sem resource root/);
  // prefixo padrão em CDN (Work Zone) — mesma detecção
  const cdn = (s) => (s === "" ? "https://ui5.sap.com/1.136.21/resources" : "https://ui5.sap.com/1.136.21/resources/" + s);
  assert.throws(() => carregar("ctx-runs/shared/app-url", cdn, WORKZONE).mod.base(), /sem resource root/);
});

caso("GUARDA 3: raiz do app em OUTRA origem LANÇA (pathname a descartaria em silêncio)", function () {
  const { mod } = carregar("ctx-runs/shared/app-url", "https://outra-origem.example" + PREFIXO, WORKZONE);
  assert.throws(() => mod.base(), /outra origem/);
});

caso("invariante: base começa e termina por \"/\" nas duas superfícies", function () {
  for (const [t, d] of [[".", STANDALONE], [PREFIXO, WORKZONE]]) {
    const b = carregar("ctx-rules/shared/app-url", t, d).mod.base();
    assert.ok(/^\/.*\/$/.test(b), "base inválida: " + b);
  }
});

caso("resolve(): relativo concatena; barra inicial e esquema LANÇAM", function () {
  const { mod } = carregar("ctx-runs/shared/app-url", ".", STANDALONE);
  assert.strictEqual(mod.resolve("odata/v4/main/"), "/ctx-runs/odata/v4/main/");
  assert.throws(() => mod.resolve("/odata/v4/main/"), /RELATIVO/);
  assert.throws(() => mod.resolve("https://x/odata/"), /RELATIVO/);
  assert.throws(() => mod.resolve(undefined), /RELATIVO/);
});

caso("DATA_SERVICE é a string que os manifests declaram (check-urls R2b lê a mesma constante)", function () {
  const { mod } = carregar("ctx-runs/shared/app-url", ".", STANDALONE);
  assert.strictEqual(mod.DATA_SERVICE, "odata/v4/main/");
  assert.strictEqual(mod.USER_API, "user-api/currentUser");
});

console.log(falhas ? "[test-app-url] FALHA — " + falhas + " caso(s)" : "[test-app-url] OK — 13 casos");
process.exit(falhas ? 1 : 0);
