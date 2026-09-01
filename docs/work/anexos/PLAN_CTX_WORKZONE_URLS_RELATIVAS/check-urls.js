/**
 * Prova que nenhuma URL de DADOS do artefato é raiz-absoluta — e que as duas
 * superfícies roteiam a forma que sobra quando a base é a do componente.
 *
 * ── O DEFEITO ──────────────────────────────────────────────────────────────
 * O mesmo zip do HTML5 Repo é servido por DUAS superfícies (ADR-0013):
 *   standalone  https://<tenant>-mav-ctx-shell…/ctx-runs/              (nosso approuter)
 *   Work Zone   https://<launchpad>/<appHostId>.mavctxengine.ctxruns/~<token>~/
 *               dentro do documento /cp.portal/html5-ui5appruntime.html
 * "/odata/v4/main/" resolve na raiz do HOST: no standalone a rota existe; no Work
 * Zone o host é o launchpad do cliente — 404 com o app renderizado. O UI5 não ajuda:
 * Manifest#resolveUri devolve INTACTA a URI que começa por "/". Relativo ao DOCUMENTO
 * também erra (/cp.portal/…). Só a base do COMPONENTE (shared/app-url.js) acerta.
 *
 * Regras (todas com mutação no self-test):
 *   R0  anti-vacuidade
 *   R1  nenhum literal "/odata/…"/"/user-api/…" em .js/.json/.xml de apps/shared e
 *       apps/<app>/webapp (comentários NÃO contam; webapp/shared, dist e xs-app.json fora)
 *   R2  sap.app.dataSources.*.uri do manifest nunca começa por "/" nem tem esquema
 *   R2b apps/shared/app-url.js expõe DATA_SERVICE === "odata/v4/main/" e todo
 *       mainService.uri relativo é ESSA string (senão ODataModel e gateways divergem)
 *   R3  o approuter CENTRAL roteia /<app>/odata/v4/main/… e /<app>/user-api/… para
 *       backend/user-api ANTES das rotas do repositório (standalone, chave com hífen)
 *   R4  o xs-app.json DE CADA APP roteia /odata/v4/main/… e /user-api/… (Work Zone),
 *       com authenticationType "xsuaa" (paridade entre os 7)
 *   R5  allowlist órfã é FAIL
 *   R6  corrida CONGELADA do central: o que funciona hoje continua no mesmo alvo com
 *       o mesmo path reescrito (o standalone é o caminho padrão do produto)
 *   R7  o ARTEFATO BUILDADO (apps/<app>/dist/Component-preload.js, quando existe) não
 *       carrega literal raiz-absoluto — é o dist/ que se deploya, e um dist/ velho
 *       embarca o defeito com todas as guardas de fonte verdes
 *
 * Molde: tools/check-apps.js (coletar() faz I/O, verificar() é pura, self-test por
 * DELTA contra a linha de base) + tools/check-bootstrap.js (parse como o consumidor).
 * Rode direto (`node tools/check-urls.js [raiz]`) ou pela cadeia do `npm run lint`.
 */
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = process.argv[2] || path.join(__dirname, "..");

const PREFIXOS_DE_DADOS = Object.freeze(["/odata/", "/user-api/"]);
const EXTENSOES = Object.freeze([".js", ".json", ".xml"]);
const EXCLUIR_DIR = Object.freeze(["dist", "node_modules"]);
const EXCLUIR_ARQ = Object.freeze(["xs-app.json"]);
const HELPER = "apps/shared/app-url.js";
const DATA_SERVICE = "odata/v4/main/";

/**
 * Exceções DELIBERADAS: arquivo → literal EXATO → motivo. Órfã = FAIL (R5).
 * Vazia hoje: o session-guard casa rota de dados por REGEX de segmento
 * (`/(^|\/)(odata|user-api)\//`), que o scanner ignora — não há literal a isentar.
 * Uma entrada aqui só se justifica para casador de substring, nunca para destino.
 */
const EXCECOES = Object.freeze({});

/**
 * Corrida congelada do approuter central: [caminho, alvo, path reescrito | null].
 * Inclui o que NÃO pode mudar (retrocompat) e o que a base do componente passa a pedir.
 * A linha "/ctxruns/…" (grafia compacta) congela só o FALLBACK: no runtime esse caminho
 * passa pelo dynamic routing (xs-app.json do app) e só chega ao central se o repo der 503.
 */
const CORRIDA = Object.freeze([
  ["/resources/sap-ui-core.js", "destination:ui5", "/resources/sap-ui-core.js"],
  ["/test-resources/x.js", "destination:ui5", "/test-resources/x.js"],
  ["/user-api/currentUser", "service:sap-approuter-userapi", "/currentUser"],
  ["/odata/v4/main/$batch", "destination:mav-ctx-srv", "/main/$batch"],
  ["/odata/v4/main/JobRuns?$top=10", "destination:mav-ctx-srv", "/main/JobRuns?$top=10"],
  ["/ctx-runs/", "service:html5-apps-repo-rt", "/ctxruns/index.html"],
  ["/ctx-runs/?sap-ui-language=en", "service:html5-apps-repo-rt", "/ctxruns/index.html?sap-ui-language=en"],
  ["/ctx-runs/Component-preload.js", "service:html5-apps-repo-rt", "/ctxruns/Component-preload.js"],
  ["/ctx-runs/shared/session-guard.js", "service:html5-apps-repo-rt", "/ctxruns/shared/session-guard.js"],
  ["/ctx-launchpad/", "service:html5-apps-repo-rt", "/ctxlaunchpad/index.html"],
  ["/ctx-runs/odata/v4/main/", "destination:mav-ctx-srv", "/main/"],
  ["/ctx-runs/odata/v4/main/$metadata", "destination:mav-ctx-srv", "/main/$metadata"],
  ["/ctx-runs/odata/v4/main/JobRuns?$top=10&$skip=0", "destination:mav-ctx-srv", "/main/JobRuns?$top=10&$skip=0"],
  ["/ctx-runs/user-api/currentUser", "service:sap-approuter-userapi", "/currentUser"],
  ["/ctx-launchpad/user-api/currentUser", "service:sap-approuter-userapi", "/currentUser"],
  ["/ctx-onboarding/odata/v4/main/listSystemTypes()", "destination:mav-ctx-srv", "/main/listSystemTypes()"],
  ["/ctxruns/odata/v4/main/$metadata", "destination:mav-ctx-srv", "/main/$metadata"], // fallback 503 do compacto
  ["/ctx-runs/odata/v4/other/x", "service:html5-apps-repo-rt", "/ctxruns/odata/v4/other/x"],
  ["/foo/odata/v4/main/x", "localDir:static", null],
  ["/favicon.ico", "localDir:static", null],
  ["/do/logout", "localDir:static", null]
]);

// ── Coleta: TODO o I/O vive aqui ────────────────────────────────────────────

function rel(p) { return path.relative(ROOT, p).split(path.sep).join("/"); }

function listar(dir, out) {
  if (!fs.existsSync(dir)) { return out; }
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (EXCLUIR_DIR.includes(e.name)) { continue; }
      if (e.name === "shared" && path.basename(dir) === "webapp") { continue; } // cópia; a fonte entra por apps/shared
      listar(p, out);
      continue;
    }
    const ext = path.extname(e.name).toLowerCase();
    if (!EXTENSOES.includes(ext) || EXCLUIR_ARQ.includes(e.name)) { continue; }
    out.push({ rel: rel(p), tipo: ext.slice(1), texto: fs.readFileSync(p, "utf8") });
  }
  return out;
}

function lerRotas(p) {
  if (!fs.existsSync(p)) { return null; }
  try {
    const j = JSON.parse(fs.readFileSync(p, "utf8"));
    return { rel: rel(p), rotas: Array.isArray(j.routes) ? j.routes : [] };
  } catch (e) {
    return { rel: rel(p), rotas: [], erro: e.message };
  }
}

function coletar() {
  const apps = fs.existsSync(path.join(ROOT, "apps"))
    ? fs.readdirSync(path.join(ROOT, "apps"))
      .filter((d) => d.startsWith("ctx-"))
      .filter((d) => fs.existsSync(path.join(ROOT, "apps", d, "webapp")))
      .sort()
    : [];
  const arquivos = listar(path.join(ROOT, "apps", "shared"), []);
  for (const app of apps) { listar(path.join(ROOT, "apps", app, "webapp"), arquivos); }
  const central = lerRotas(path.join(ROOT, "approuter", "xs-app.json"));
  const appRouters = {};
  const preloads = {};
  for (const app of apps) {
    appRouters[app] = lerRotas(path.join(ROOT, "apps", app, "webapp", "xs-app.json"));
    const p = path.join(ROOT, "apps", app, "dist", "Component-preload.js");
    if (fs.existsSync(p)) { preloads[app] = { rel: rel(p), texto: fs.readFileSync(p, "utf8") }; }
  }
  return { apps, arquivos, central, appRouters, preloads, excecoes: EXCECOES };
}

// ── Parsing puro ────────────────────────────────────────────────────────────

function linhaDe(s, i) {
  let n = 1;
  for (let k = 0; k < i && k < s.length; k++) { if (s[k] === "\n") { n++; } }
  return n;
}

function apagar(trecho) { return trecho.replace(/[^\n]/g, " "); }

/** Remove comentários de JS preservando strings, templates e literais de regex. */
function semComentariosJs(src) {
  let out = "";
  let i = 0;
  let ultimo = "";
  const n = src.length;
  const abreRegex = /[(,=:[!&|?{};+\-*%<>~^]/;
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (c === "/" && d === "/") {
      while (i < n && src[i] !== "\n") { out += " "; i++; }
      continue;
    }
    if (c === "/" && d === "*") {
      const f = src.indexOf("*/", i + 2);
      const fim = f === -1 ? n : f + 2;
      out += apagar(src.slice(i, fim));
      i = fim;
      continue;
    }
    if (c === "\"" || c === "'" || c === "`") {
      const q = c;
      out += c; i++;
      while (i < n && src[i] !== q) {
        if (src[i] === "\\") { out += src[i]; i++; }
        if (i < n) { out += src[i]; i++; }
      }
      if (i < n) { out += src[i]; i++; }
      ultimo = q;
      continue;
    }
    if (c === "/" && (ultimo === "" || abreRegex.test(ultimo))) {
      out += c; i++;
      let classe = false;
      while (i < n && src[i] !== "\n") {
        if (src[i] === "\\") { out += src[i]; i++; if (i < n) { out += src[i]; i++; } continue; }
        if (src[i] === "[") { classe = true; } else if (src[i] === "]") { classe = false; } else if (src[i] === "/" && !classe) { break; }
        out += src[i]; i++;
      }
      if (i < n && src[i] === "/") { out += "/"; i++; }
      ultimo = "/";
      continue;
    }
    out += c;
    if (!/\s/.test(c)) { ultimo = c; }
    i++;
  }
  return out;
}

function semComentariosXml(src) { return src.replace(/<!--[\s\S]*?-->/g, apagar); }

/** Literais de string que COMEÇAM por um prefixo de dados, num texto já sem comentários. */
function literais(texto) {
  const achados = [];
  const alt = PREFIXOS_DE_DADOS.map((p) => p.replace(/[/]/g, "\\/")).join("|");
  const re = new RegExp("[\"'`](" + "(?:" + alt + ")" + "[^\"'`\\r\\n]*)", "g");
  let m;
  while ((m = re.exec(texto)) !== null) { achados.push({ linha: linhaDe(texto, m.index), literal: m[1] }); }
  return achados;
}

/** Valores de string de um JSON que começam por prefixo de dados; `_comment*` é prosa; `pular` cede subárvore a outra regra. */
function valoresJson(texto, pular) {
  const achados = [];
  const raiz = JSON.parse(texto);
  const visitar = (v, caminho) => {
    if (typeof v === "string") {
      if (PREFIXOS_DE_DADOS.some((p) => v.startsWith(p))) {
        const idx = texto.indexOf(JSON.stringify(v));
        achados.push({ linha: idx === -1 ? 0 : linhaDe(texto, idx), literal: v, caminho });
      }
      return;
    }
    if (Array.isArray(v)) { v.forEach((x, i) => visitar(x, caminho + "[" + i + "]")); return; }
    if (v && typeof v === "object") {
      for (const k of Object.keys(v)) {
        if (k.startsWith("_comment")) { continue; }
        const c = caminho ? caminho + "." + k : k;
        if (pular && pular(c)) { continue; }
        visitar(v[k], c);
      }
    }
  };
  visitar(raiz, "");
  return achados;
}

function ocorrencias(a) {
  if (a.tipo === "js") { return literais(semComentariosJs(a.texto)); }
  if (a.tipo === "xml") { return literais(semComentariosXml(a.texto)); }
  const ehManifest = a.rel.endsWith("/webapp/manifest.json");
  return valoresJson(a.texto, (c) => ehManifest && c.startsWith("sap.app.dataSources"));
}

/** Primeira rota cujo `source` casa o caminho — a mesma decisão do approuter. */
function rotear(rotas, caminho) {
  for (let i = 0; i < rotas.length; i++) {
    let re;
    try { re = new RegExp(String(rotas[i].source || "")); } catch (e) { continue; }
    if (re.test(caminho)) { return { indice: i, rota: rotas[i] }; }
  }
  return null;
}

function alvoDe(r) {
  if (!r) { return "NENHUMA"; }
  const x = r.rota;
  return x.destination ? "destination:" + x.destination
    : x.service ? "service:" + x.service
      : x.localDir ? "localDir:" + x.localDir : "?";
}

function descreve(r) {
  if (!r) { return "NENHUMA rota"; }
  return "rota #" + r.indice + " \"" + r.rota.source + "\" → " + alvoDe(r).replace(":", " ");
}

const ehRotaDeBackend = (r) => !!(r && r.rota.destination && r.rota.service !== "html5-apps-repo-rt");
const ehRotaDeUserApi = (r) => !!(r && r.rota.service === "sap-approuter-userapi");

// ── Verificação: função PURA sobre o modelo ─────────────────────────────────

function verificar(m) {
  const problemas = [];
  const ex = m.excecoes || {};

  // R0 — anti-vacuidade
  if (!m.apps.length) { problemas.push("apps/: nenhum app ctx-* com webapp/ — o extrator está lendo o diretório errado"); }
  if (!m.arquivos.length) { problemas.push("apps/: nenhum .js/.json/.xml varrido — extração vazia, o guard não provaria nada"); }
  if (!m.arquivos.some((a) => a.rel.endsWith("/webapp/manifest.json"))) { problemas.push("apps/*/webapp/manifest.json: nenhum manifest varrido — atualize o extrator em coletar()"); }
  if (!m.central || !m.central.rotas.length) { problemas.push("approuter/xs-app.json: nenhuma rota lida — âncora não encontrada" + (m.central && m.central.erro ? " (" + m.central.erro + ")" : "")); }
  if (problemas.length) { return problemas; }

  const manifests = {};
  for (const app of m.apps) {
    const a = m.arquivos.find((x) => x.rel === "apps/" + app + "/webapp/manifest.json");
    if (!a) { problemas.push(app + ": webapp/manifest.json — ausente"); continue; }
    try { manifests[app] = JSON.parse(a.texto); } catch (e) { problemas.push(a.rel + " — JSON inválido: " + e.message); }
  }
  const dataSources = (app) => ((manifests[app] || {})["sap.app"] || {}).dataSources || {};
  const pedeOData = (app) => Object.values(dataSources(app)).some((d) => d && d.type === "OData");
  const ehAbsoluta = (uri) => uri.startsWith("/") || /^[a-z][a-z0-9+.-]*:\/\//i.test(uri);

  // R1 — literal raiz-absoluta fora da allowlist
  const vistas = {};
  for (const a of m.arquivos) {
    let lista;
    try { lista = ocorrencias(a); } catch (e) { problemas.push(a.rel + " — JSON inválido: " + e.message); continue; }
    vistas[a.rel] = new Set(lista.map((o) => o.literal));
    for (const o of lista) {
      if (ex[a.rel] && Object.prototype.hasOwnProperty.call(ex[a.rel], o.literal)) { continue; }
      problemas.push(a.rel + ":" + o.linha + " — URL raiz-absoluta \"" + o.literal + "\"" + (o.caminho ? " (em " + o.caminho + ")" : "") +
        " — resolve na raiz do HOST, não do componente: no Work Zone vira 404 na raiz do launchpad. " +
        "Use shared/app-url.js; se for casador de substring, declare em EXCECOES com motivo");
    }
  }

  // R2 — dataSources.uri relativa, sempre
  for (const app of Object.keys(manifests)) {
    for (const [nome, ds] of Object.entries(dataSources(app))) {
      const uri = ds && ds.uri;
      if (typeof uri !== "string") { continue; }
      if (ehAbsoluta(uri)) {
        problemas.push("apps/" + app + "/webapp/manifest.json — sap.app.dataSources." + nome + ".uri \"" + uri + "\" é raiz-absoluta — " +
          "Manifest#resolveUri devolve intacta a URI que começa por \"/\"; só a relativa é resolvida contra a base do componente (ex.: \"" + DATA_SERVICE + "\")");
      }
    }
  }

  // R2b — helper e manifests falam da MESMA raiz de serviço
  const helper = m.arquivos.find((a) => a.rel === HELPER);
  const mConst = helper && /\bDATA_SERVICE\s*=\s*"([^"]*)"/.exec(semComentariosJs(helper.texto));
  const sLido = mConst ? mConst[1] : null;
  if (sLido !== DATA_SERVICE) {
    problemas.push(HELPER + " — DATA_SERVICE lido: " + (sLido === null ? "AUSENTE" : "\"" + sLido + "\"") + "; esperado \"" + DATA_SERVICE + "\" — é a fonte única da base de dados (ui5-frontend §5.6)");
  }
  for (const app of Object.keys(manifests)) {
    const ds = dataSources(app).mainService;
    const uri = ds && ds.uri;
    if (typeof uri === "string" && !ehAbsoluta(uri) && uri !== DATA_SERVICE) {
      problemas.push("apps/" + app + "/webapp/manifest.json — sap.app.dataSources.mainService.uri \"" + uri + "\" difere de DATA_SERVICE \"" + DATA_SERVICE + "\" do helper — o ODataModel do manifest e os gateways por fetch iriam a serviços diferentes");
    }
  }

  // R3 — o CENTRAL roteia a forma do standalone (/<app>/odata/…, /<app>/user-api/…)
  for (const app of m.apps) {
    const casos = [["/" + app + "/user-api/currentUser", ehRotaDeUserApi, "user-api"]];
    if (pedeOData(app)) { casos.unshift(["/" + app + "/odata/v4/main/$metadata", ehRotaDeBackend, "backend"]); }
    for (const [caminho, ok, alvo] of casos) {
      const r = rotear(m.central.rotas, caminho);
      if (!ok(r)) {
        problemas.push(app + ": " + m.central.rel + " — \"" + caminho + "\" cai em " + descreve(r) + ", não numa rota de " + alvo +
          " — no standalone a URL relativa ao componente vira /" + app + "/…; a rota de dados precisa existir ANTES das rotas do repositório");
      }
    }
  }

  // R4 — o xs-app.json DO APP roteia a forma do Work Zone (sem prefixo), com xsuaa explícito
  for (const app of m.apps) {
    const ar = m.appRouters[app];
    if (!ar) { problemas.push(app + ": webapp/xs-app.json — ausente (é o roteador que o approuter gerenciado do Work Zone aplica)"); continue; }
    if (ar.erro) { problemas.push(app + ": " + ar.rel + " — JSON inválido: " + ar.erro); continue; }
    const casos = [["/user-api/currentUser", ehRotaDeUserApi, "user-api"]];
    if (pedeOData(app)) { casos.unshift(["/odata/v4/main/$metadata", ehRotaDeBackend, "backend"]); }
    for (const [caminho, ok, alvo] of casos) {
      const r = rotear(ar.rotas, caminho);
      if (!ok(r)) {
        problemas.push(app + ": " + ar.rel + " — \"" + caminho + "\" cai em " + descreve(r) + ", não numa rota de " + alvo +
          " — no Work Zone o approuter gerenciado aplica ESTE arquivo depois de remover o prefixo e o ~token~");
        continue;
      }
      if (r.rota.authenticationType !== "xsuaa") {
        problemas.push(app + ": " + ar.rel + " — rota " + alvo + " \"" + r.rota.source + "\" sem authenticationType \"xsuaa\" — paridade entre os 7 apps (no gerenciado o zoneInfo prevalece; no standalone é o fallback de path-util)");
      }
    }
  }

  // R5 — allowlist órfã
  for (const [arq, mapa] of Object.entries(ex)) {
    if (!vistas[arq]) { problemas.push(arq + ": EXCECOES — allowlist órfã, o arquivo não foi varrido (não existe ou está excluído); remova a exceção"); continue; }
    for (const lit of Object.keys(mapa)) {
      if (!vistas[arq].has(lit)) { problemas.push(arq + ": EXCECOES — allowlist órfã, o literal \"" + lit + "\" não ocorre mais no arquivo; remova a exceção"); }
    }
  }

  // R6 — corrida congelada do central
  for (const [caminho, alvo, sPath] of CORRIDA) {
    const r = rotear(m.central.rotas, caminho);
    if (alvoDe(r) !== alvo) {
      problemas.push("corrida: \"" + caminho + "\" → " + descreve(r) + ", esperado " + alvo + " — algo que funciona hoje mudou de alvo (ordem ou source de rota no approuter central)");
      continue;
    }
    if (sPath !== null && typeof r.rota.target === "string") {
      const p = caminho.replace(new RegExp(r.rota.source), r.rota.target);
      if (p !== sPath) { problemas.push("corrida: \"" + caminho + "\" reescrita como \"" + p + "\", esperado \"" + sPath + "\" — target da " + descreve(r)); }
    }
  }

  // R7 — o artefato buildado (o que se deploya) não carrega o literal
  for (const app of Object.keys(m.preloads || {})) {
    const pre = m.preloads[app];
    for (const o of literais(semComentariosJs(pre.texto))) {
      problemas.push(pre.rel + ":" + o.linha + " — URL raiz-absoluta \"" + o.literal + "\" no ARTEFATO BUILDADO — dist/ velho ou fonte não corrigida; " +
        "os apps são servidos de dist/, rode 'npm run build' no app e confira a fonte");
    }
  }

  return problemas;
}

// ── Self-test por mutação (delta contra a linha de base) ────────────────────

function clonar(m) {
  return {
    apps: [...m.apps],
    arquivos: m.arquivos.map((a) => ({ ...a })),
    central: m.central ? { rel: m.central.rel, rotas: m.central.rotas.map((r) => ({ ...r })), erro: m.central.erro } : null,
    appRouters: Object.fromEntries(Object.entries(m.appRouters).map(([k, v]) => [k, v ? { rel: v.rel, rotas: v.rotas.map((r) => ({ ...r })), erro: v.erro } : null])),
    preloads: Object.fromEntries(Object.entries(m.preloads || {}).map(([k, v]) => [k, { ...v }])),
    excecoes: Object.fromEntries(Object.entries(m.excecoes).map(([k, v]) => [k, { ...v }]))
  };
}

/** App sintético com dataSource OData e roteador clonado do 1º app real com rotas. */
function plantarApp(c, nome) {
  const manifest = { "sap.app": { id: nome, dataSources: { mainService: { uri: DATA_SERVICE, type: "OData" } } } };
  c.apps.push(nome);
  c.arquivos.push({ rel: "apps/" + nome + "/webapp/manifest.json", tipo: "json", texto: JSON.stringify(manifest) });
  const doador = c.apps.map((a) => c.appRouters[a]).find((r) => r && r.rotas.length);
  c.appRouters[nome] = { rel: "apps/" + nome + "/webapp/xs-app.json", rotas: doador ? doador.rotas.map((r) => ({ ...r })) : [] };
}

const SINTETICO_JS = "apps/shared/__mutacao__.js";
const SINTETICO_JSON = "apps/shared/__mutacao__.json";
const SINTETICO_XML = "apps/shared/__mutacao__.xml";
const SINTETICO_PRELOAD = "apps/ctx-mutacao/dist/Component-preload.js";
const manifestComDs = (c) => c.arquivos.find((x) => x.rel.endsWith("/webapp/manifest.json") && /"mainService"/.test(x.texto));

const MUTACOES = [
  { nome: "R1 fetch raiz-absoluto em JS (o defeito original)",
    mutar: (c) => { c.arquivos.push({ rel: SINTETICO_JS, tipo: "js", texto: "var x = 1;\nfetch(\"/user-api/currentUser\", {});\n" }); },
    espera: SINTETICO_JS + ":2 — URL raiz-absoluta \"/user-api/currentUser\"" },
  { nome: "R1 literal com aspas simples e concatenação",
    mutar: (c) => { c.arquivos.push({ rel: SINTETICO_JS, tipo: "js", texto: "var BASE = '/odata/v4/main/' + x;\n" }); },
    espera: SINTETICO_JS + ":1 — URL raiz-absoluta \"/odata/v4/main/\"" },
  { nome: "R1 divisão e regex não enganam o removedor de comentários",
    mutar: (c) => { c.arquivos.push({ rel: SINTETICO_JS, tipo: "js", texto: "var a = 4 / 2, re = /\\/x\\//;\nvar u = `/odata/v4/main/Regex`;\n" }); },
    espera: SINTETICO_JS + ":2 — URL raiz-absoluta \"/odata/v4/main/Regex\"" },
  { nome: "R1 a lista antiga do session-guard (ROTAS_DE_DADOS com literais) volta a ser acusada",
    mutar: (c) => { c.arquivos.push({ rel: SINTETICO_JS, tipo: "js", texto: "var ROTAS_DE_DADOS = [\"/odata/\", \"/user-api/\"];\n" }); },
    espera: SINTETICO_JS + ":1 — URL raiz-absoluta \"/odata/\"" },
  { nome: "R1 valor de JSON",
    mutar: (c) => { c.arquivos.push({ rel: SINTETICO_JSON, tipo: "json", texto: "{\n  \"api\": { \"url\": \"/user-api/currentUser\" }\n}\n" }); },
    espera: SINTETICO_JSON + ":2 — URL raiz-absoluta \"/user-api/currentUser\" (em api.url)" },
  { nome: "R1 atributo de XML",
    mutar: (c) => { c.arquivos.push({ rel: SINTETICO_XML, tipo: "xml", texto: "<edmx:Edmx>\n  <edmx:Reference Uri=\"/odata/v4/main/$metadata\"/>\n</edmx:Edmx>\n" }); },
    espera: SINTETICO_XML + ":2 — URL raiz-absoluta \"/odata/v4/main/$metadata\"" },
  { nome: "R2 dataSources.uri raiz-absoluta no manifest",
    mutar: (c) => { const a = manifestComDs(c); const j = JSON.parse(a.texto); j["sap.app"].dataSources.__mutacao__ = { uri: "/api/plantada/", type: "OData" }; a.texto = JSON.stringify(j); },
    espera: "sap.app.dataSources.__mutacao__.uri \"/api/plantada/\" é raiz-absoluta" },
  { nome: "R2 dataSources.uri com esquema",
    mutar: (c) => { const a = manifestComDs(c); const j = JSON.parse(a.texto); j["sap.app"].dataSources.__mutacao__ = { uri: "https://outro.host/odata/", type: "OData" }; a.texto = JSON.stringify(j); },
    espera: "sap.app.dataSources.__mutacao__.uri \"https://outro.host/odata/\" é raiz-absoluta" },
  { nome: "R2b helper com DATA_SERVICE divergente",
    mutar: (c) => { c.arquivos = c.arquivos.filter((a) => a.rel !== HELPER); c.arquivos.push({ rel: HELPER, tipo: "js", texto: "sap.ui.define([\"module\"], function () {\n  var DATA_SERVICE = \"odata/v4/other/\";\n  return { DATA_SERVICE: DATA_SERVICE };\n});\n" }); },
    espera: HELPER + " — DATA_SERVICE lido: \"odata/v4/other/\"; esperado \"" + DATA_SERVICE + "\"" },
  { nome: "R2b manifest relativo mas diferente do helper",
    mutar: (c) => { const a = manifestComDs(c); const j = JSON.parse(a.texto); j["sap.app"].dataSources.mainService.uri = "odata/v4/other/"; a.texto = JSON.stringify(j); },
    espera: "sap.app.dataSources.mainService.uri \"odata/v4/other/\" difere de DATA_SERVICE" },
  { nome: "R3 catch-all na frente engole a rota de dados do standalone",
    mutar: (c) => { plantarApp(c, "ctx-mutacao"); const i = c.central.rotas.findIndex((r) => r.source === "^/(.*)$"); const [catchAll] = c.central.rotas.splice(i, 1); c.central.rotas.unshift(catchAll); },
    espera: "ctx-mutacao: approuter/xs-app.json — \"/ctx-mutacao/odata/v4/main/$metadata\" cai em rota #0 \"^/(.*)$\" → localDir" },
  { nome: "R3 rota do repositório ANTES da rota de dados (ordem importa)",
    mutar: (c) => { plantarApp(c, "ctx-mutacao"); c.central.rotas.unshift({ source: "^/ctx-mutacao/(.*)$", target: "/ctxmutacao/$1", service: "html5-apps-repo-rt", authenticationType: "xsuaa" }); },
    espera: "ctx-mutacao: approuter/xs-app.json — \"/ctx-mutacao/odata/v4/main/$metadata\" cai em rota #0 \"^/ctx-mutacao/(.*)$\" → service html5-apps-repo-rt" },
  { nome: "R3 sem rota de user-api para o app",
    mutar: (c) => { plantarApp(c, "ctx-mutacao"); c.central.rotas = c.central.rotas.filter((r) => r.service !== "sap-approuter-userapi"); },
    espera: "ctx-mutacao: approuter/xs-app.json — \"/ctx-mutacao/user-api/currentUser\" cai em" },
  { nome: "R4 xs-app.json do app sem rota de user-api",
    mutar: (c) => { plantarApp(c, "ctx-mutacao"); c.appRouters["ctx-mutacao"].rotas = c.appRouters["ctx-mutacao"].rotas.filter((r) => r.service !== "sap-approuter-userapi"); },
    espera: "ctx-mutacao: apps/ctx-mutacao/webapp/xs-app.json — \"/user-api/currentUser\" cai em" },
  { nome: "R4 xs-app.json do app sem rota de backend",
    mutar: (c) => { plantarApp(c, "ctx-mutacao"); c.appRouters["ctx-mutacao"].rotas = c.appRouters["ctx-mutacao"].rotas.filter((r) => !r.destination); },
    espera: "ctx-mutacao: apps/ctx-mutacao/webapp/xs-app.json — \"/odata/v4/main/$metadata\" cai em" },
  { nome: "R4 xs-app.json do app ausente",
    mutar: (c) => { plantarApp(c, "ctx-mutacao"); c.appRouters["ctx-mutacao"] = null; },
    espera: "ctx-mutacao: webapp/xs-app.json — ausente" },
  { nome: "R4 rota user-api do app sem authenticationType",
    mutar: (c) => { plantarApp(c, "ctx-mutacao"); const r = c.appRouters["ctx-mutacao"].rotas.find((x) => x.service === "sap-approuter-userapi"); delete r.authenticationType; },
    espera: "ctx-mutacao: apps/ctx-mutacao/webapp/xs-app.json — rota user-api \"^/user-api/(.*)$\" sem authenticationType" },
  { nome: "R5 allowlist órfã (arquivo)",
    mutar: (c) => { c.excecoes["apps/shared/nao-existe.js"] = { "/odata/": "motivo qualquer" }; },
    espera: "apps/shared/nao-existe.js: EXCECOES — allowlist órfã, o arquivo não foi varrido" },
  { nome: "R5 allowlist órfã (literal)",
    mutar: (c) => { c.excecoes["apps/shared/session-guard.js"] = { ...(c.excecoes["apps/shared/session-guard.js"] || {}), "/odata/nunca/": "motivo qualquer" }; },
    espera: "apps/shared/session-guard.js: EXCECOES — allowlist órfã, o literal \"/odata/nunca/\" não ocorre mais" },
  { nome: "R6 target da rota raiz de odata reescrito errado",
    mutar: (c) => { const r = c.central.rotas.find((x) => x.source === "^/odata/v4/main/(.*)$"); r.target = "/$1"; },
    espera: "corrida: \"/odata/v4/main/$batch\" reescrita como \"/$batch\", esperado \"/main/$batch\"" },
  { nome: "R6 rota genérica larga ([^/]+) manda /foo/odata/… ao backend",
    mutar: (c) => { c.central.rotas.unshift({ source: "^/[^/]+/odata/v4/main/(.*)$", target: "/main/$1", destination: "mav-ctx-srv", authenticationType: "xsuaa", csrfProtection: true }); },
    espera: "corrida: \"/foo/odata/v4/main/x\" → rota #0 \"^/[^/]+/odata/v4/main/(.*)$\" → destination mav-ctx-srv, esperado localDir:static" },
  { nome: "R6 localDir na frente engole /resources",
    mutar: (c) => { c.central.rotas.unshift({ source: "^/resources/(.*)$", localDir: "static", authenticationType: "none" }); },
    espera: "corrida: \"/resources/sap-ui-core.js\" → rota #0 \"^/resources/(.*)$\" → localDir static, esperado destination:ui5" },
  { nome: "R7 preload buildado com o literal (dist/ velho)",
    mutar: (c) => { c.preloads["ctx-mutacao"] = { rel: SINTETICO_PRELOAD, texto: "sap.ui.predefine(\"ctx-mutacao/x\",[],function(){\"use strict\";var u=\"/odata/v4/main/\";return u;});\n" }; },
    espera: SINTETICO_PRELOAD + ":1 — URL raiz-absoluta \"/odata/v4/main/\" no ARTEFATO BUILDADO" },
  { nome: "R0 anti-vacuidade (nenhum arquivo)",
    mutar: (c) => { c.arquivos = []; },
    espera: "nenhum .js/.json/.xml varrido" },
  { nome: "R0 anti-vacuidade (approuter sem rotas)",
    mutar: (c) => { c.central.rotas = []; },
    espera: "approuter/xs-app.json: nenhuma rota lida" }
];

/** Casos NEGATIVOS: a mutação NÃO pode acrescentar problema (prosa não é URL; a forma certa passa). */
const NAO_ACUSA = [
  { nome: "comentário de JS citando a rota (linha, bloco, crase de markdown)",
    mutar: (c) => { c.arquivos.push({ rel: SINTETICO_JS, tipo: "js", texto:
      "// fala com /odata/v4/main e lê o `/user-api/currentUser`\n/* base: \"/odata/v4/main/\" */\nvar url = \"http://x/y\"; // '/user-api/' aqui também é prosa\nvar re = /^\\/odata\\//;\n" }); } },
  { nome: "regex de segmento do session-guard (o casador atual) não é literal",
    mutar: (c) => { c.arquivos.push({ rel: SINTETICO_JS, tipo: "js", texto: "var RE_ROTA_DE_DADOS = /(^|\\/)(odata|user-api)\\//;\nif (!RE_ROTA_DE_DADOS.test(sUrl)) { return false; }\n" }); } },
  { nome: "chave _comment de JSON",
    mutar: (c) => { c.arquivos.push({ rel: SINTETICO_JSON, tipo: "json", texto: "{ \"_comment\": [\"fala com /odata/v4/main/\"], \"_commentX\": \"/user-api/x\" }" }); } },
  { nome: "comentário de XML",
    mutar: (c) => { c.arquivos.push({ rel: SINTETICO_XML, tipo: "xml", texto: "<a>\n<!-- o serviço /odata/v4/main/ publica -->\n</a>" }); } },
  { nome: "URL relativa ao componente (a forma certa)",
    mutar: (c) => { c.arquivos.push({ rel: SINTETICO_JS, tipo: "js", texto: "var u = AppUrl.base() + \"odata/v4/main/\"; fetch(AppUrl.userApi());\n" }); } },
  { nome: "literal COBERTO por exceção declarada não é acusado (a allowlist segura)",
    mutar: (c) => { c.arquivos.push({ rel: SINTETICO_JS, tipo: "js", texto: "var CASADOR = \"/odata/\";\n" }); c.excecoes[SINTETICO_JS] = { "/odata/": "casador de substring sintético" }; } },
  { nome: "preload buildado só com comentário citando a rota",
    mutar: (c) => { c.preloads["ctx-mutacao"] = { rel: SINTETICO_PRELOAD, texto: "/* fala de \"/odata/v4/main/\" */\nsap.ui.predefine(\"ctx-mutacao/x\",[],function(){return 1;});\n" }; } }
];

function selfTest(m) {
  const falhas = [];
  const base = verificar(m);
  for (const mut of MUTACOES) {
    const clone = clonar(m);
    mut.mutar(clone);
    const problemas = verificar(clone);
    const apareceu = problemas.some((p) => p.includes(mut.espera));
    const jaEstava = base.some((p) => p.includes(mut.espera));
    if (!apareceu) {
      falhas.push(mut.nome + ": esperava mensagem contendo \"" + mut.espera + "\", veio [" + (problemas.filter((p) => !base.includes(p)).join(" | ") || "nenhum problema novo") + "]");
    } else if (jaEstava) {
      falhas.push(mut.nome + ": a mensagem \"" + mut.espera + "\" já existia ANTES da mutação — este caso não discrimina no tree atual");
    }
  }
  for (const neg of NAO_ACUSA) {
    const clone = clonar(m);
    neg.mutar(clone);
    const novos = verificar(clone).filter((p) => !base.includes(p));
    if (novos.length) { falhas.push("falso positivo — " + neg.nome + ": " + novos.length + " problema(s) novo(s) [" + novos.join(" | ") + "]"); }
  }
  // A allowlist tem de SEGURAR: sem cada exceção, o literal dela é acusado.
  for (const [arq, mapa] of Object.entries(m.excecoes)) {
    for (const lit of Object.keys(mapa)) {
      const clone = clonar(m);
      delete clone.excecoes[arq][lit];
      const acusou = verificar(clone).some((p) => p.startsWith(arq + ":") && p.includes("URL raiz-absoluta \"" + lit + "\""));
      if (!acusou) { falhas.push("exceção " + arq + " \"" + lit + "\": sem a allowlist o literal deveria ser acusado — a exceção cobre o que não precisa"); }
    }
  }
  const total = MUTACOES.length + NAO_ACUSA.length + Object.values(m.excecoes).reduce((n, v) => n + Object.keys(v).length, 0);
  return { ok: falhas.length === 0, falhas, total };
}

// ── Execução ────────────────────────────────────────────────────────────────

const modelo = coletar();
const st = selfTest(modelo);
if (!st.ok) {
  console.log("[check-urls] self-test FALHOU — o guard não prova o que promete:");
  for (const f of st.falhas) { console.log("    " + f); }
  process.exit(1);
}
console.log("[check-urls] self-test OK — " + st.total + " casos (mutações detectadas, falsos positivos ausentes, allowlist cobrindo)");

const problemas = verificar(modelo);
console.log("[check-urls] " + modelo.arquivos.length + " arquivo(s) em apps/shared + " + modelo.apps.length + " app(s) · " +
  (modelo.central ? modelo.central.rotas.length : 0) + " rota(s) no approuter central · " + CORRIDA.length + " linha(s) de corrida congelada · " +
  Object.keys(modelo.preloads).length + " preload(s) em dist/ · " +
  Object.values(modelo.excecoes).reduce((n, v) => n + Object.keys(v).length, 0) + " exceção(ões)");
if (problemas.length) {
  console.log("[check-urls] FALHA — " + problemas.length + " problema(s):");
  for (const p of problemas) { console.log("    " + p); }
  process.exit(1);
}
console.log("[check-urls] OK — nenhuma URL de dados raiz-absoluta (fonte e dist/); as duas superfícies roteiam a forma relativa; corrida do standalone inalterada");
