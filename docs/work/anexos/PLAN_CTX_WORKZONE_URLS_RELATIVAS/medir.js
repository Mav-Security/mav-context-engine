"use strict";
// Mede o que faltava: literais nos preloads buildados, ui5.yaml com server:, ids dos manifests.
const fs = require("fs");
const path = require("path");
const SHELL = "C:\\Users\\Vinicius\\OneDrive - MAV Soluções\\Projetos GIT - MAV\\mav-context-engine-shell";
const apps = fs.readdirSync(path.join(SHELL, "apps")).filter((d) => d.startsWith("ctx-"));
for (const app of apps) {
  const p = path.join(SHELL, "apps", app, "dist", "Component-preload.js");
  if (!fs.existsSync(p)) { console.log(app + ": sem dist/Component-preload.js"); continue; }
  const t = fs.readFileSync(p, "utf8");
  const n1 = (t.match(/"\/odata\/v4\/main\/"/g) || []).length;
  const n2 = (t.match(/"\/user-api\/currentUser"/g) || []).length;
  const linhas = t.split("\n").length;
  console.log(`${app}: preload ${t.length} chars, ${linhas} linhas, "/odata/v4/main/"×${n1}, "/user-api/currentUser"×${n2}, tem comentário /*: ${t.includes("/*")}`);
  const y = fs.readFileSync(path.join(SHELL, "apps", app, "ui5.yaml"), "utf8");
  console.log(`   ui5.yaml server:/customMiddleware: ${/^\s*server:/m.test(y)}/${/customMiddleware/.test(y)}`);
  const m = JSON.parse(fs.readFileSync(path.join(SHELL, "apps", app, "webapp", "manifest.json"), "utf8"));
  console.log(`   sap.app.id=${m["sap.app"].id} uri=${m["sap.app"].dataSources && m["sap.app"].dataSources.mainService && m["sap.app"].dataSources.mainService.uri}`);
}
