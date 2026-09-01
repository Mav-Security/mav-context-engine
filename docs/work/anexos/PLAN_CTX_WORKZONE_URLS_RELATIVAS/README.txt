Anexos do PLAN_CTX_WORKZONE_URLS_RELATIVAS (2026-08-28) — artefatos VERIFICADOS pela investigação
(5 agentes + 3 lentes adversariais; medidos contra o UI5 1.136.21 e o @sap/approuter 20.10.0).

  app-url.js        helper único apps/shared/app-url.js — test-app-url 13/13
  check-urls.js     tools/check-urls.js, regras R0–R7, self-test 32 casos — 79 problemas no tree atual, 0 no tree consertado
  test-app-url.js   tools/test-app-url.js — 13 casos
  apply-final.js    script que aplica o inventário §4.1 sobre uma cópia do shell (referência do executor, não é etapa)
  medir.js          roda os checks sobre uma cópia
  desenho-verificado.txt  o desenho completo (§3–§6) de onde o PLAN foi condensado

O executor copia app-url.js / check-urls.js / test-app-url.js VERBATIM para o shell (PROMPT, ETAPAs 2 e 5).
Arquivos .js/.txt aqui são ignorados por gen-index e lint-doc-links (só .md).
