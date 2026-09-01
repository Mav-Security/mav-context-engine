"use strict";
// Simula o casamento de rotas do @sap/approuter (path-rewriter.js:31-39 e 80-84):
// primeira rota cuja `source` (RegExp) casa a URL COMPLETA (com query) vence;
// `path = url.replace(route.source, route.target)`.
const fs = require("fs");
const path = require("path");
const SHELL = "C:/Users/Vinicius/OneDrive - MAV Soluções/Projetos GIT - MAV/mav-context-engine-shell";
const safeRegex = require(path.join(SHELL, "approuter/node_modules/safe-regex"));

const antes = JSON.parse(fs.readFileSync(path.join(SHELL, "approuter/xs-app.json"), "utf8")).routes;

const NOVAS = [
  {
    source: "^/ctx[a-z-]*/odata/v4/main/(.*)$",
    target: "/main/$1",
    destination: "mav-ctx-srv",
    authenticationType: "xsuaa",
    csrfProtection: true
  },
  {
    source: "^/ctx[a-z-]*/user-api/(.*)$",
    target: "/$1",
    service: "sap-approuter-userapi",
    authenticationType: "xsuaa"
  }
];
// Variante perguntada na tarefa (genérica), só para provar equivalência/diferença.
const GENERICAS = [
  { source: "^/[^/]+/odata/v4/main/(.*)$", target: "/main/$1", destination: "mav-ctx-srv" },
  { source: "^/[^/]+/user-api/(.*)$", target: "/$1", service: "sap-approuter-userapi" }
];

console.log("safe-regex:");
for (const r of NOVAS.concat(GENERICAS)) { console.log("  ", r.source, "=>", safeRegex(new RegExp(r.source))); }

// Posição de inserção: depois da última rota "de infraestrutura" (resources, test-resources,
// user-api, odata) e antes da primeira rota por app (^/ctx-sources/...).
const idxPrimeiraApp = antes.findIndex((r) => /^\^\/ctx/.test(r.source));
const depois = antes.slice(0, idxPrimeiraApp).concat(NOVAS, antes.slice(idxPrimeiraApp));
const comGenerica = antes.slice(0, idxPrimeiraApp).concat(GENERICAS, antes.slice(idxPrimeiraApp));
console.log("\ninserção no índice", idxPrimeiraApp, "(antes de", antes[idxPrimeiraApp].source + ")");

function casar(rotas, url) {
  for (let i = 0; i < rotas.length; i++) {
    const re = new RegExp(rotas[i].source);
    if (!re.test(url)) { continue; }
    const r = rotas[i];
    const alvo = r.destination ? "dest:" + r.destination : r.service ? "svc:" + r.service : "localDir:" + r.localDir;
    const pathOut = r.target ? url.replace(re, r.target) : url;
    return { i, src: r.source, alvo, pathOut };
  }
  return null;
}

const URLS = [
  "/", "/?sap-ui-language=en",
  "/ctx-launchpad/", "/ctx-launchpad/?sap-ui-language=en", "/ctx-launchpad", "/ctx-launchpad/index.html",
  "/ctx-runs/", "/ctx-runs", "/ctx-runs/Component-preload.js", "/ctx-runs/manifest.json",
  "/ctx-runs/annotations/annotations.xml", "/ctx-runs/shared/session-guard.js", "/ctx-runs/favicon.ico",
  "/ctxruns/", "/ctxruns/Component-preload.js",
  "/odata/v4/main/$metadata", "/odata/v4/main/JobRuns?$top=10&$skip=0", "/odata/v4/main/$batch",
  "/user-api/currentUser", "/user-api/attributes",
  "/resources/sap-ui-core.js", "/test-resources/x.js",
  "/do/logout", "/login/callback?code=abc", "/favicon.ico", "/flp/home", "/qualquer/coisa",
  // ── os caminhos NOVOS (relativos ao app) ──
  "/ctx-runs/odata/v4/main/", "/ctx-runs/odata/v4/main/$metadata", "/ctx-runs/odata/v4/main/$batch",
  "/ctx-runs/odata/v4/main/JobRuns?$top=10&$skip=0", "/ctx-runs/odata/v4/main/listSystemTypes()",
  "/ctx-runs/user-api/currentUser", "/ctx-launchpad/user-api/currentUser",
  "/ctx-onboarding/odata/v4/main/Systems", "/ctx-settings/user-api/currentUser",
  "/ctxruns/odata/v4/main/$metadata", "/ctxruns/user-api/currentUser", "/ctxonboarding/odata/v4/main/Systems",
  // ── armadilhas ──
  "/ctx-runs/odata/v4/main", "/user-api/odata/v4/main/x", "/resources/odata/v4/main/x",
  "/odata/v4/main/odata/v4/main/x", "/foo/odata/v4/main/x", "/ctx-runs/user-api/", "/ctx-runs/odata/v4/other/x"
];

const linhas = [];
for (const u of URLS) {
  const a = casar(antes, u), d = casar(depois, u), g = casar(comGenerica, u);
  const mudou = !a || !d || a.alvo !== d.alvo || a.pathOut !== d.pathOut;
  linhas.push({ url: u, antes: a ? `#${a.i} ${a.alvo} -> ${a.pathOut}` : "nenhuma", depois: d ? `#${d.i} ${d.alvo} -> ${d.pathOut}` : "nenhuma", mudou: mudou ? "MUDOU" : "=", generica: g ? `#${g.i} ${g.alvo} -> ${g.pathOut}` : "nenhuma" });
}
console.log("\n| URL | ANTES | DEPOIS (ctx[a-z-]*) | Δ | com [^/]+ |");
console.log("|---|---|---|---|---|");
for (const l of linhas) { console.log(`| ${l.url} | ${l.antes} | ${l.depois} | ${l.mudou} | ${l.generica} |`); }

// Validação do formato do target como o approuter faz (validators.js:392-397).
const URI = require(path.join(SHELL, "approuter/node_modules/urijs"));
for (const r of NOVAS) {
  const c = URI.parse(r.target);
  console.log("\nrelative-uri ok para", r.target, "=>", !(c.protocol || c.hostname));
}
