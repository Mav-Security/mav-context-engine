# Medição de risco — `mav-context-engine` (srv, mtx, db, test, scripts, tools; churn desde 2026-07-01; 2026-09-11)

Comando: `node scripts/medir-risco-revisao.js . srv mtx db test scripts tools --since=2026-07-01` · HEAD `aa93281` · working tree: 73 entrada(s) fora do HEAD.

Convenções: linhas = `wc -l`; suítes = as que exercitam o módulo, lido o código da suíte sem comentários (biblioteca: carregam por `require`/`import`; executável de `scripts/`/`tools/`: citam o caminho; front-end: caminho ou nome); promessas = linhas com um termo da lista `PROMESSA`; `catch` que engole = heurístico. Detalhes no cabeçalho do script.

## A. Código — top 999 por linhas

| arquivo | linhas | funcs | prof | catch total/engole | .then/.catch | env | marcadores | promessas (linhas) | suítes que o exercitam | churn | git |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `srv/service.js` | 2896 | 84 | 8 | 22/3 | 1/1 | 0 | 0 | 108 | 1 | 19 | M |
| `srv/ai-service.js` | 1708 | 43 | 6 | 8/2 | 0/0 | 0 | 1 | 55 | 2 | 3 | M |
| `srv/lib/ai/context-builder-scoped.js` | 1423 | 50 | 5 | 1/1 | 0/0 | 0 | 1 | 38 | 1 | 2 | M |
| `db/schema.cds` | 1133 | 0 | 3 | 0/0 | 0/0 | 0 | 3 | 82 | 0 | 20 | M |
| `srv/lib/classifier.js` | 1110 | 12 | 12 | 13/5 | 0/0 | 0 | 0 | 53 | 7 | 7 | M |
| `srv/connectors/normalize.js` | 1024 | 13 | 3 | 1/1 | 0/0 | 0 | 0 | 22 | 10 | 5 |  |
| `srv/lib/errors.js` | 966 | 68 | 4 | 1/1 | 0/0 | 0 | 0 | 31 | 7 | 17 | M |
| `srv/lib/ai/analysis-planner.js` | 946 | 32 | 4 | 3/1 | 0/0 | 0 | 0 | 30 | 1 | 2 |  |
| `srv/lib/extract/exporter.js` | 741 | 28 | 7 | 9/5 | 0/1 | 0 | 1 | 18 | 1 | 2 |  |
| `srv/service.cds` | 686 | 6 | 2.5 | 0/0 | 0/0 | 0 | 0 | 19 | 1 | 14 | M |
| `srv/lib/rule-evaluator.js` | 649 | 13 | 4 | 5/2 | 0/0 | 0 | 0 | 24 | 6 | 2 |  |
| `srv/lib/retention.js` | 633 | 9 | 7 | 2/1 | 0/0 | 3 | 0 | 39 | 5 | 5 | M |
| `srv/lib/notify/digest.js` | 602 | 18 | 5 | 3/1 | 0/0 | 2 | 0 | 16 | 2 | 4 |  |
| `srv/lib/pack-sync.js` | 572 | 10 | 5 | 1/0 | 0/0 | 0 | 0 | 23 | 6 | 5 | M |
| `srv/connectors/archive.js` | 527 | 12 | 6 | 10/5 | 0/1 | 0 | 0 | 6 | 1 | 2 |  |
| `srv/lib/destinations.js` | 498 | 27 | 6 | 3/1 | 0/0 | 1 | 0 | 15 | 9 | 5 | M |
| `srv/lib/tenant-storage.js` | 429 | 19 | 4 | 3/0 | 0/0 | 1 | 0 | 15 | 3 | 2 |  |
| `scripts/probe-copilot-titulo-runtime.js` | 412 | 6 | 4 | 4/2 | 0/1 | 11 | 0 | 2 | 0 | 0 | ?? |
| `srv/lib/content-packs.js` | 411 | 17 | 4 | 2/0 | 0/0 | 0 | 1 | 20 | 7 | 6 | M |
| `srv/connectors/scan.js` | 371 | 8 | 6 | 2/1 | 0/0 | 0 | 0 | 19 | 6 | 10 | M |
| `srv/connectors/check.js` | 357 | 9 | 4 | 4/0 | 0/0 | 0 | 0 | 8 | 3 | 3 |  |
| `scripts/medir-risco-revisao.js` | 353 | 10 | 4 | 1/1 | 0/0 | 0 | 6 | 2 | 0 | 0 | ?? |
| `srv/lib/ai/orchestration.js` | 348 | 12 | 6 | 6/1 | 0/0 | 0 | 0 | 20 | 5 | 2 |  |
| `srv/lib/job-queue.js` | 341 | 10 | 11 | 0/0 | 0/0 | 0 | 0 | 9 | 8 | 3 |  |
| `scripts/probe-afinidade-runtime.js` | 330 | 9 | 6 | 6/3 | 0/1 | 2 | 0 | 2 | 0 | 0 | ?? |
| `srv/lib/extract/janitor.js` | 328 | 6 | 5 | 5/3 | 0/0 | 1 | 0 | 15 | 2 | 3 |  |
| `srv/worker/loop.js` | 325 | 16 | 6 | 7/0 | 0/0 | 2 | 0 | 4 | 3 | 5 |  |
| `srv/lib/credit.js` | 320 | 13 | 4 | 2/1 | 0/0 | 0 | 0 | 11 | 3 | 2 |  |
| `srv/ai-service.cds` | 319 | 1 | 7 | 0/0 | 0/0 | 0 | 2 | 10 | 2 | 2 | M |
| `srv/connectors/watchdog.js` | 299 | 7 | 5 | 2/0 | 0/0 | 0 | 0 | 8 | 1 | 2 | M |
| `srv/lib/referential-integrity.js` | 289 | 5 | 4 | 0/0 | 0/0 | 0 | 0 | 7 | 2 | 5 | M |
| `srv/lib/notify/renderer.js` | 273 | 8 | 3 | 1/1 | 0/0 | 0 | 0 | 3 | 1 | 3 |  |
| `scripts/lint-regra-uma-sede.js` | 265 | 9 | 4 | 0/0 | 0/0 | 0 | 0 | 6 | 1 | 1 |  |
| `srv/lib/platform-reader.js` | 255 | 5 | 8 | 4/2 | 0/0 | 0 | 0 | 6 | 0 | 5 |  |
| `srv/connectors/push.js` | 254 | 11 | 6 | 1/0 | 0/0 | 1 | 0 | 4 | 3 | 1 |  |
| `scripts/probe-exa-runtime.js` | 230 | 5 | 4 | 3/0 | 0/1 | 2 | 0 | 5 | 0 | 1 |  |
| `mtx/sidecar/lib/lifecycle.js` | 217 | 14 | 5 | 4/1 | 0/1 | 0 | 0 | 9 | 2 | 3 |  |
| `scripts/lint-doc-links.js` | 215 | 9 | 4 | 1/1 | 0/0 | 0 | 0 | 2 | 0 | 3 |  |
| `srv/lib/system-types.js` | 211 | 9 | 4 | 0/0 | 0/0 | 0 | 0 | 6 | 2 | 1 |  |
| `scripts/gen-index.js` | 208 | 9 | 4 | 1/1 | 0/0 | 0 | 0 | 3 | 0 | 1 |  |
| `scripts/probe-aitraces-cache-null.js` | 207 | 6 | 4 | 1/1 | 0/1 | 2 | 0 | 5 | 0 | 1 |  |
| `mtx/sidecar/lib/platform.js` | 206 | 9 | 7 | 0/0 | 0/0 | 0 | 0 | 7 | 3 | 3 |  |
| `srv/worker/index.js` | 204 | 7 | 4 | 5/0 | 0/1 | 10 | 1 | 3 | 0 | 4 |  |
| `srv/lib/i18n-content.js` | 202 | 5 | 3 | 0/0 | 0/0 | 0 | 0 | 5 | 4 | 2 |  |
| `srv/lib/aggregate-matcher.js` | 201 | 6 | 4 | 0/0 | 0/0 | 0 | 0 | 5 | 2 | 1 |  |
| `srv/connectors/cf-events.js` | 195 | 7 | 3 | 1/0 | 0/0 | 0 | 0 | 7 | 1 | 1 |  |
| `srv/lib/ai/context-builder.js` | 187 | 6 | 3 | 2/2 | 0/0 | 0 | 0 | 5 | 1 | 1 |  |
| `srv/lib/ai/redactor.js` | 184 | 8 | 3 | 0/0 | 0/0 | 0 | 0 | 3 | 2 | 1 |  |
| `scripts/run-all-tests.js` | 181 | 8 | 3 | 0/0 | 0/0 | 1 | 0 | 4 | 0 | 1 |  |
| `srv/lib/ai/model-policy.js` | 161 | 1 | 3 | 0/0 | 0/0 | 0 | 0 | 5 | 3 | 2 | M |
| `scripts/lint-adr-principle.js` | 160 | 2 | 5 | 0/0 | 0/0 | 0 | 1 | 6 | 0 | 2 |  |
| `scripts/init-project.js` | 158 | 6 | 3 | 0/0 | 0/0 | 0 | 0 | 1 | 0 | 1 |  |
| `srv/lib/matrices.js` | 157 | 8 | 3 | 2/2 | 0/0 | 0 | 0 | 2 | 2 | 1 | M |
| `srv/connectors/auditlog.js` | 156 | 5 | 4 | 0/0 | 0/0 | 0 | 0 | 7 | 0 | 2 |  |
| `srv/lib/notify/mail-channel.js` | 156 | 4 | 3 | 1/0 | 0/0 | 2 | 0 | 2 | 3 | 3 |  |
| `srv/lib/tenant-plan.js` | 155 | 5 | 3 | 1/0 | 0/0 | 0 | 0 | 6 | 2 | 1 |  |
| `srv/lib/tenant-settings-registry.js` | 153 | 5 | 3 | 0/0 | 0/0 | 0 | 0 | 6 | 6 | 5 |  |
| `srv/lib/extract/excel.js` | 152 | 6 | 3 | 1/1 | 1/1 | 0 | 0 | 5 | 2 | 1 |  |
| `srv/lib/ai/metering.js` | 148 | 6 | 5 | 2/1 | 0/0 | 0 | 0 | 2 | 5 | 1 |  |
| `srv/lib/rule-definition.js` | 135 | 4 | 3 | 3/3 | 0/0 | 0 | 0 | 6 | 2 | 2 | M |
| `srv/connectors/ingest.js` | 124 | 1 | 4 | 2/1 | 0/0 | 0 | 0 | 1 | 2 | 3 |  |
| `mtx/sidecar/lib/ai-rg.js` | 119 | 6 | 3 | 4/2 | 0/0 | 0 | 0 | 3 | 1 | 1 |  |
| `srv/lib/rule-attributes.js` | 98 | 5 | 2 | 0/0 | 0/0 | 0 | 0 | 4 | 7 | 2 |  |
| `srv/lib/extract/ndjson.js` | 95 | 5 | 4 | 0/0 | 1/1 | 0 | 0 | 3 | 1 | 1 |  |
| `srv/connectors/index.js` | 91 | 1 | 1 | 0/0 | 0/0 | 0 | 0 | 8 | 7 | 9 |  |
| `scripts/gen-openapi.js` | 88 | 3 | 3 | 0/0 | 0/0 | 2 | 0 | 1 | 0 | 1 |  |
| `srv/lib/messages.js` | 83 | 5 | 4 | 2/2 | 0/0 | 0 | 0 | 1 | 1 | 1 |  |
| `srv/lib/ai/prompt-registry.js` | 79 | 3 | 2 | 1/0 | 0/0 | 0 | 0 | 4 | 1 | 1 |  |
| `srv/worker/telemetry.js` | 77 | 2 | 3 | 0/0 | 0/0 | 0 | 0 | 3 | 2 | 1 |  |
| `srv/worker/health.js` | 72 | 5 | 3 | 0/0 | 0/0 | 0 | 0 | 2 | 2 | 1 |  |
| `srv/lib/strict-payload.js` | 70 | 1 | 1 | 0/0 | 0/0 | 0 | 0 | 3 | 0 | 1 |  |
| `srv/lib/ai/resource-groups.js` | 67 | 3 | 3 | 1/0 | 0/0 | 0 | 0 | 9 | 1 | 1 |  |
| `scripts/probe-admin-upsert.js` | 65 | 1 | 4 | 2/0 | 0/0 | 0 | 0 | 4 | 0 | 1 |  |
| `scripts/check-build-resources.js` | 64 | 0 | 2 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 1 |  |
| `srv/lib/credit-weights.js` | 60 | 2 | 1 | 0/0 | 0/0 | 0 | 0 | 0 | 1 | 1 |  |
| `srv/lib/notify/sanitize.js` | 59 | 3 | 2 | 0/0 | 0/0 | 0 | 0 | 0 | 2 | 2 |  |
| `srv/worker/executors.js` | 58 | 5 | 1 | 0/0 | 0/0 | 0 | 0 | 2 | 6 | 1 |  |
| `mtx/sidecar/lib/platform-conn.js` | 55 | 4 | 6 | 1/0 | 0/0 | 0 | 0 | 2 | 0 | 1 |  |
| `mtx/sidecar/server.js` | 46 | 1 | 3 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 2 |  |
| `db/data-privacy.cds` | 44 | 0 | 1 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 2 |  |
| `srv/worker/policies.js` | 37 | 4 | 1 | 0/0 | 0/0 | 0 | 0 | 0 | 3 | 1 |  |
| `srv/lib/tenant-identifiers.js` | 33 | 2 | 2 | 0/0 | 0/0 | 0 | 0 | 1 | 3 | 1 |  |
| `srv/lib/notify/channels.js` | 30 | 0 | 2 | 0/0 | 0/0 | 0 | 0 | 0 | 2 | 1 |  |
| `srv/connectors/readers.js` | 28 | 0 | 1 | 0/0 | 0/0 | 0 | 1 | 2 | 3 | 2 |  |
| `srv/server.js` | 23 | 0 | 0.5 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 1 |  |

## B. Código sem NENHUMA suíte que o exercite (≥ 80 linhas; convenção da coluna de suítes)

- `db/schema.cds` (1133 linhas, churn 20, git M)
- `scripts/probe-copilot-titulo-runtime.js` (412 linhas, churn 0, git ??)
- `scripts/medir-risco-revisao.js` (353 linhas, churn 0, git ??)
- `scripts/probe-afinidade-runtime.js` (330 linhas, churn 0, git ??)
- `srv/lib/platform-reader.js` (255 linhas, churn 5)
- `scripts/probe-exa-runtime.js` (230 linhas, churn 1)
- `scripts/lint-doc-links.js` (215 linhas, churn 3)
- `scripts/gen-index.js` (208 linhas, churn 1)
- `scripts/probe-aitraces-cache-null.js` (207 linhas, churn 1)
- `srv/worker/index.js` (204 linhas, churn 4)
- `scripts/run-all-tests.js` (181 linhas, churn 1)
- `scripts/lint-adr-principle.js` (160 linhas, churn 2)
- `scripts/init-project.js` (158 linhas, churn 1)
- `srv/connectors/auditlog.js` (156 linhas, churn 2)
- `scripts/gen-openapi.js` (88 linhas, churn 1)

## C. `catch` que engole — arquivo, linha e as 2 primeiras linhas do corpo (classificar: intencional × silêncio)

- `test/lib/test-authz.js` — 7 de 11
    - :45 `const status = e.code === 403 || e.code === 401 ? e.code : (e.status ?? e.statusCode ?? e.code); ⏎ assert.ok(`
    - :193 `const status = String(e.status ?? e.code); ⏎ assert.ok(status !== '403' && status !== '401',`
    - :236 `/* esperado */`
    - :320 `const code = e.code ?? e.error?.code; ⏎ assert.strictEqual(String(code), 'destination_listing_tenant_unresolve`
    - :348 `assert.strictEqual(String(e.code ?? e.error?.code), 'destination_listing_tenant_unresolved', ⏎ 'esperava recus`
    - :379 `assert.ok(!/iss is not defined/.test(e.message), 'ReferenceError vazou: ${e.message}'); ⏎ const code = e.code `
    - :395 `assert.strictEqual(String(e.code ?? e.error?.code), 'destination_tenant_context_required'); ⏎ assert.strictEqu`
- `test/integration/test-rule-motor.js` — 6 de 8
    - :54 `const code = e.code ?? e.error?.code ?? e.reason?.code; ⏎ assert.strictEqual(String(code), expectedCode, 'espe`
    - :222 `updateBlocked = true;`
    - :229 `deleteBlocked = true;`
    - :269 `real = e;`
    - :527 `return false;`
    - :992 `blocked = true;`
- `srv/connectors/archive.js` — 5 de 10
    - :97 `// Igual à retenção de tabelas: plataforma indisponível ⇒ defaults do tier ⏎ // (janela PADRÃO), com aviso — n`
    - :259 `payload = {};`
    - :368 `/* abort do multipart é o efeito desejado */`
    - :484 `const v = env(e); ⏎ return out(false, 'DESTINATION', v.code, v.message);`
    - :492 `const v = env(e); ⏎ return out(false, 'CLIENT', v.code, v.message);`
- `srv/lib/classifier.js` — 5 de 13
    - :195 `// Lease não liberado expira sozinho: perde-se eficiência, nunca correção. ⏎ logger.debug?.('[classifier] sour`
    - :291 `logger.warn?.('[classifier] definição inválida no snapshot (${label}) — entrada ignorada: ${e.message}');`
    - :695 `// Evento ilegível não trava o estágio nem volta amanhã: marca e segue. ⏎ await db.run(UPDATE(EVENTS).set({ cl`
    - :726 `logger.warn?.('[classifier] evento ${event.ID} sem instante utilizável para agregação: ${e.message}'); ⏎ conti`
    - :791 `distintos = new Set();`
- `srv/lib/extract/exporter.js` — 5 de 9
    - :134 `return {};`
    - :137 `return {};`
    - :266 `/* o abort do multipart é o efeito desejado */`
    - :388 `return null;`
    - :614 `logger.warn?.('[export] aborto de ${part.objectKey}: ${e.message}');`
- `test/lib/test-push-port.js` — 4 de 6
    - :112 `/* corpo vazio */`
    - :283 `e1 = e;`
    - :291 `e2 = e;`
    - :297 `e3 = e;`
- `srv/lib/extract/janitor.js` — 3 de 5
    - :96 `payload = {};`
    - :120 `payload = {};`
    - :314 `// Bucket inacessível (binding ausente, rede) não pode anular a expiração já ⏎ // feita em (a)/(b) — o tick se`
- `srv/lib/rule-definition.js` — 3 de 3
    - :49 `return null;`
    - :66 `return null;`
    - :128 `// Coluna ilegível não vira exceção aqui: quem valida é a escrita. Emitir o ⏎ // que está lá preserva o compor`
- `srv/service.js` — 3 de 22
    - :155 `return null;   // token opaco ou malformado: quem chama trata como ausência`
    - :1190 `continue;`
    - :1209 `continue;`
- `test/integration/test-cf-second-reader.js` — 3 de 5
    - :166 `erro = e;`
    - :326 `erroDelete = e;`
    - :342 `erro = e;`
- `scripts/probe-afinidade-runtime.js` — 3 de 6
    - :261 `code = e.code ?? e.error?.code ?? e.reason?.code ?? null;`
    - :276 `codeDeep = e.code ?? e.error?.code ?? e.reason?.code ?? null;`
    - :315 `/* snapshot ilegível cai como null e o conferir acusa */`
- `srv/ai-service.js` — 2 de 8
    - :261 `/* âncora malformada é ausência de âncora, não erro */`
    - :555 `return degradado;`
- `srv/lib/ai/context-builder.js` — 2 de 2
    - :79 `return null;`
    - :127 `norm = null;`
- `srv/lib/matrices.js` — 2 de 2
    - :58 `return null;`
    - :124 `logger.warn?.('[matrices] snapshot inválido na versão ${row.version} da matriz ${row.matrix_ID ?? '?'} — 0 reg`
- `srv/lib/messages.js` — 2 de 2
    - :56 `_bundles = null;`
    - :64 `_cds = null;`
- `srv/lib/platform-reader.js` — 2 de 4
    - :70 `/* já caiu */`
    - :89 `/* fora de um app CAP */`
- `srv/lib/rule-evaluator.js` — 2 de 5
    - :237 `_warn(ctx, 'invalid regex '${pattern}': ${e.message}'); ⏎ return false;`
    - :256 `_warn(ctx, 'invalid regex '${pattern}': ${e.message}'); ⏎ return false;`
- `mtx/sidecar/lib/ai-rg.js` — 2 de 4
    - :33 `return null;`
    - :40 `dados = texto.slice(0, 200);`
- `test/integration/test-cud-guardrails.js` — 2 de 4
    - :48 `return e;`
    - :381 `erroDoDriver = err;`
- `test/lib/test-source-check.js` — 2 de 2
    - :360 `assert.strictEqual(e.code, 'destination_tenant_context_required', ⏎ 'esperava recusa tipada, veio '${e.code}' `
    - :378 `assert.strictEqual(e.code, 'destination_not_found'); ⏎ assert.strictEqual(e.status, 404);`
- `test/lib/test-watchdog.js` — 2 de 4
    - :335 `err = e;`
    - :349 `err2 = e;`
- `scripts/probe-copilot-titulo-runtime.js` — 2 de 4
    - :133 `return null;`
    - :225 `baseline = null;`
- `srv/connectors/ingest.js` — 1 de 2
    - :68 `payload = {};`
- `srv/connectors/normalize.js` — 1 de 1
    - :177 `return null;`
- `srv/connectors/scan.js` — 1 de 2
    - :298 `logger.warn?.('[scan] contadores de consumo não atualizados (${e.message}) — a varredura foi concluída');`
- `srv/lib/ai/analysis-planner.js` — 1 de 3
    - :328 `return null;`
- `srv/lib/ai/context-builder-scoped.js` — 1 de 1
    - :697 `norm = null;`
- `srv/lib/ai/metering.js` — 1 de 2
    - :132 `logger.warn?.('[ai] teto do tenant indisponível (${e.message}) — usando default do registry');`
- `srv/lib/ai/orchestration.js` — 1 de 6
    - :71 `return String(v).slice(0, n);`
- `srv/lib/credit.js` — 1 de 2
    - :231 `logger?.warn?.('[credit] teto do tenant indisponível (${e.message}) — sem teto adicional');`
- `srv/lib/destinations.js` — 1 de 3
    - :365 `return null;`
- `srv/lib/errors.js` — 1 de 1
    - :335 `/* sem modelo carregado: mapa vazio, cai no fallback neutro */`
- `srv/lib/extract/excel.js` — 1 de 1
    - :71 `text = String(value);`
- `srv/lib/notify/digest.js` — 1 de 3
    - :404 `payload = {};`
- `srv/lib/notify/renderer.js` — 1 de 1
    - :150 `n = {};`
- `srv/lib/retention.js` — 1 de 2
    - :542 `payload = {};`
- `mtx/sidecar/lib/lifecycle.js` — 1 de 4
    - :189 `/* log é anotação — nunca derruba a varredura */`
- `test/integration/test-admin-surface.js` — 1 de 3
    - :93 `return e;`
- `test/integration/test-ai-chat-surface.js` — 1 de 4
    - :229 `return e;`
- `test/integration/test-ai-surface.js` — 1 de 3
    - :91 `return e;`
- `test/integration/test-error-locale.js` — 1 de 4
    - :86 `await new Promise((r) => setTimeout(r, 300));`
- `test/integration/test-extraction-pipeline.js` — 1 de 5
    - :89 `const code = e.code ?? e.error?.code ?? e.reason?.code; ⏎ assert.strictEqual(String(code), expectedCode, 'espe`
- `test/integration/test-rule-affinity.js` — 1 de 3
    - :74 `const code = e.code ?? e.error?.code ?? e.reason?.code; ⏎ assert.strictEqual(String(code), expectedCode, 'espe`
- `test/integration/test-rule-dsl-service.js` — 1 de 3
    - :40 `const code = e.code ?? e.error?.code ?? e.reason?.code; ⏎ assert.strictEqual(String(code), expectedCode, 'espe`
- `test/integration/test-scan-pipeline.js` — 1 de 3
    - :492 `erro = e;`
- `test/integration/test-systems.js` — 1 de 3
    - :41 `const code = e.code ?? e.error?.code ?? e.reason?.code; ⏎ assert.strictEqual(String(code), expectedCode, 'espe`
- `test/lib/support/csn.js` — 1 de 1
    - :31 `return null;`
- `test/lib/test-extract.js` — 1 de 3
    - :333 `/* temp do SO */`
- `test/lib/test-ia-conversa.js` — 1 de 3
    - :843 `return e;`
- `test/lib/test-ia-copiloto.js` — 1 de 1
    - :372 `', posPost)); ⏎ assert.ok(catchGeracao.slice(0, 900).includes('metering.record'),`
- `test/lib/test-licoes.js` — 1 de 2
    - :393 `erro = e;`
- `test/lib/test-lint-regra-uma-sede.js` — 1 de 2
    - :50 `/* temp */`
- `test/lib/test-pack-corpus.js` — 1 de 3
    - :83 `const code = e.code ?? e.error?.code ?? e.reason?.code; ⏎ assert.strictEqual(String(code), expectedCode, 'espe`
- `scripts/gen-index.js` — 1 de 1
    - :193 `/* ausente */`
- `scripts/lint-doc-links.js` — 1 de 1
    - :169 `/* usa cru */`
- `scripts/medir-risco-revisao.js` — 1 de 1
    - :97 `return '';`
- `scripts/probe-aitraces-cache-null.js` — 1 de 1
    - :134 `if (e === SENTINELA) return { aceito: true, erro: null }; ⏎ return { aceito: false, erro: e };`

Total: 104 bloco(s) — 53 em código de produção, 51 em suítes, `scripts/` e `tools/`.

## D. Dependências AMD declaradas e não usadas (`sap.ui.define`, corpo sem comentários)

Total: 0.

## E. Exports sem consumidor externo (`srv/`, `mtx/`)

### E1. MORTOS — sem chamada em produção, teste ou no próprio módulo (3)
- `srv/lib/errors.js` → `aiContentFiltered`
- `mtx/sidecar/lib/ai-rg.js` → `_destinationServiceCredentials`
- `mtx/sidecar/lib/platform.js` → `_tables`

### E2. SÓ-TESTE — nenhum consumidor de produção; só suítes o chamam (7)
- `srv/lib/ai/orchestration.js` → `_clearDeploymentCache` (4 menção(ões) em teste)
- `srv/lib/ai/resource-groups.js` → `_clearConfirmed` (3 menção(ões) em teste)
- `srv/lib/destinations.js` → `_setListLookup` (9 menção(ões) em teste)
- `srv/lib/destinations.js` → `_setServiceToken` (10 menção(ões) em teste)
- `srv/lib/job-queue.js` → `getById` (4 menção(ões) em teste)
- `srv/lib/messages.js` → `_resetForTests` (1 menção(ões) em teste)
- `srv/lib/referential-integrity.js` → `COMPOSITION_KEPT` (4 menção(ões) em teste)

### E3. INTERNOS — exportados sem consumidor externo, usados só dentro do módulo (189)

### E4. Por arquivo — exports sem consumidor de produção (E1 + E2 + E3)

| arquivo | exports | sem consumidor de produção | mortos | só-teste | internos |
|---|---|---|---|---|---|
| `srv/lib/extract/exporter.js` | 22 | 15 | 0 | 0 | 15 |
| `srv/lib/notify/digest.js` | 19 | 13 | 0 | 0 | 13 |
| `srv/lib/ai/analysis-planner.js` | 24 | 12 | 0 | 0 | 12 |
| `srv/connectors/normalize.js` | 16 | 10 | 0 | 0 | 10 |
| `srv/lib/ai/context-builder-scoped.js` | 20 | 10 | 0 | 0 | 10 |
| `srv/lib/notify/renderer.js` | 11 | 9 | 0 | 0 | 9 |
| `srv/connectors/watchdog.js` | 9 | 8 | 0 | 0 | 8 |
| `srv/lib/rule-evaluator.js` | 13 | 8 | 0 | 0 | 8 |
| `srv/lib/destinations.js` | 15 | 5 | 0 | 2 | 3 |
| `srv/lib/messages.js` | 6 | 5 | 0 | 1 | 4 |
| `srv/lib/referential-integrity.js` | 11 | 5 | 0 | 1 | 4 |
| `mtx/sidecar/lib/lifecycle.js` | 7 | 5 | 0 | 0 | 5 |
| `srv/connectors/archive.js` | 9 | 4 | 0 | 0 | 4 |
| `srv/connectors/auditlog.js` | 5 | 4 | 0 | 0 | 4 |
| `srv/connectors/push.js` | 8 | 4 | 0 | 0 | 4 |
| `srv/connectors/scan.js` | 9 | 4 | 0 | 0 | 4 |
| `srv/lib/extract/janitor.js` | 6 | 4 | 0 | 0 | 4 |
| `srv/lib/i18n-content.js` | 7 | 4 | 0 | 0 | 4 |
| `srv/lib/notify/mail-channel.js` | 6 | 4 | 0 | 0 | 4 |
| `srv/lib/pack-sync.js` | 10 | 4 | 0 | 0 | 4 |
| `mtx/sidecar/lib/platform.js` | 14 | 4 | 1 | 0 | 3 |
| `srv/connectors/cf-events.js` | 6 | 3 | 0 | 0 | 3 |
| `srv/connectors/check.js` | 4 | 3 | 0 | 0 | 3 |
| `srv/lib/ai/metering.js` | 6 | 3 | 0 | 0 | 3 |
| `srv/lib/ai/orchestration.js` | 8 | 3 | 0 | 1 | 2 |
| `srv/lib/content-packs.js` | 15 | 3 | 0 | 0 | 3 |
| `srv/lib/errors.js` | 69 | 3 | 1 | 0 | 2 |
| `srv/lib/job-queue.js` | 13 | 3 | 0 | 1 | 2 |
| `srv/lib/retention.js` | 8 | 3 | 0 | 0 | 3 |
| `srv/lib/system-types.js` | 9 | 3 | 0 | 0 | 3 |
| `srv/lib/tenant-storage.js` | 13 | 3 | 0 | 0 | 3 |
| `srv/lib/ai/context-builder.js` | 6 | 2 | 0 | 0 | 2 |
| `srv/lib/ai/resource-groups.js` | 3 | 2 | 0 | 1 | 1 |
| `srv/lib/extract/excel.js` | 4 | 2 | 0 | 0 | 2 |
| `srv/lib/rule-attributes.js` | 4 | 2 | 0 | 0 | 2 |
| `srv/lib/rule-definition.js` | 3 | 2 | 0 | 0 | 2 |
| `mtx/sidecar/lib/ai-rg.js` | 4 | 2 | 1 | 0 | 1 |
| `srv/connectors/ingest.js` | 3 | 1 | 0 | 0 | 1 |
| `srv/lib/aggregate-matcher.js` | 11 | 1 | 0 | 0 | 1 |
| `srv/lib/ai/model-policy.js` | 2 | 1 | 0 | 0 | 1 |
| `srv/lib/ai/prompt-registry.js` | 4 | 1 | 0 | 0 | 1 |
| `srv/lib/ai/redactor.js` | 7 | 1 | 0 | 0 | 1 |
| `srv/lib/classifier.js` | 4 | 1 | 0 | 0 | 1 |
| `srv/lib/credit.js` | 8 | 1 | 0 | 0 | 1 |
| `srv/lib/matrices.js` | 8 | 1 | 0 | 0 | 1 |
| `srv/lib/notify/sanitize.js` | 5 | 1 | 0 | 0 | 1 |
| `srv/lib/platform-reader.js` | 5 | 1 | 0 | 0 | 1 |
| `srv/lib/strict-payload.js` | 2 | 1 | 0 | 0 | 1 |
| `srv/lib/tenant-identifiers.js` | 3 | 1 | 0 | 0 | 1 |
| `srv/lib/tenant-plan.js` | 4 | 1 | 0 | 0 | 1 |
| `srv/worker/health.js` | 2 | 1 | 0 | 0 | 1 |
| `srv/worker/index.js` | 2 | 1 | 0 | 0 | 1 |
| `srv/worker/loop.js` | 2 | 1 | 0 | 0 | 1 |

## F. Suítes — top 15 por linhas

- `test/lib/test-ia-conversa.js`: 4029 linhas, 3 catch (1 engolem pelo heurístico), churn 3
- `test/integration/test-notify-pipeline.js`: 1298 linhas, 2 catch (0 engolem pelo heurístico), churn 5
- `test/integration/test-extraction-pipeline.js`: 1291 linhas, 5 catch (1 engolem pelo heurístico), churn 1
- `test/integration/test-aggregate-flow.js`: 1097 linhas, 2 catch (0 engolem pelo heurístico), churn 2
- `test/integration/test-ai-chat-surface.js`: 1034 linhas, 4 catch (1 engolem pelo heurístico), churn 2
- `test/integration/test-rule-motor.js`: 1022 linhas, 8 catch (6 engolem pelo heurístico), churn 6
- `test/integration/test-cud-guardrails.js`: 854 linhas, 4 catch (2 engolem pelo heurístico), churn 6
- `test/integration/test-classifier.js`: 775 linhas, 2 catch (0 engolem pelo heurístico), churn 4
- `test/lib/test-pack-sync.js`: 726 linhas, 2 catch (0 engolem pelo heurístico), churn 5
- `test/integration/test-rule-affinity.js`: 684 linhas, 3 catch (1 engolem pelo heurístico), churn 0
- `test/integration/test-scan-pipeline.js`: 659 linhas, 3 catch (1 engolem pelo heurístico), churn 12
- `test/lib/test-pack-corpus.js`: 638 linhas, 3 catch (1 engolem pelo heurístico), churn 1
- `test/lib/test-rule-dsl.js`: 527 linhas, 1 catch (0 engolem pelo heurístico), churn 2
- `test/lib/test-authz.js`: 490 linhas, 11 catch (7 engolem pelo heurístico), churn 4
- `test/lib/test-cf-events.js`: 487 linhas, 0 catch (0 engolem pelo heurístico), churn 1

## G. Working tree — arquivos das pastas medidas fora do HEAD

- M `srv/ai-service.cds`
- M `srv/ai-service.js`
- M `srv/connectors/scan.js`
- M `srv/connectors/watchdog.js`
- M `srv/lib/ai/context-builder-scoped.js`
- M `srv/lib/ai/model-policy.js`
- M `srv/lib/classifier.js`
- M `srv/lib/content-packs.js`
- M `srv/lib/destinations.js`
- M `srv/lib/errors.js`
- M `srv/lib/matrices.js`
- M `srv/lib/pack-sync.js`
- M `srv/lib/referential-integrity.js`
- M `srv/lib/retention.js`
- M `srv/lib/rule-definition.js`
- M `srv/service.cds`
- M `srv/service.js`
- M `db/schema.cds`
- M `test/integration/test-ai-chat-surface.js`
- ?? `test/integration/test-rule-affinity.js`
- M `test/lib/test-env-registry.js`
- M `test/lib/test-ia-conversa.js`
- M `test/lib/test-matrices.js`
- M `test/lib/test-pack-sync.js`
- M `test/lib/test-retention-coverage.js`
- M `test/lib/test-retention.js`
- M `test/lib/test-rule-dsl.js`
- ?? `scripts/medir-risco-revisao.js`
- ?? `scripts/probe-afinidade-runtime.js`
- ?? `scripts/probe-copilot-titulo-runtime.js`
