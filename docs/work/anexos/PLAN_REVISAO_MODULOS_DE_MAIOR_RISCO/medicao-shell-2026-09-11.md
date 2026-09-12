# Medição de risco — `mav-context-engine-shell` (apps, tools, approuter; churn desde 2026-07-01; 2026-09-11)

Comando: `node scripts/medir-risco-revisao.js ../mav-context-engine-shell apps tools approuter --since=2026-07-01` · HEAD `146810e` · working tree: 1 entrada(s) fora do HEAD.

Convenções: linhas = `wc -l`; suítes = as que exercitam o módulo, lido o código da suíte sem comentários (biblioteca: carregam por `require`/`import`; executável de `scripts/`/`tools/`: citam o caminho; front-end: caminho ou nome); promessas = linhas com um termo da lista `PROMESSA`; `catch` que engole = heurístico. Detalhes no cabeçalho do script.

## A. Código — top 999 por linhas

| arquivo | linhas | funcs | prof | catch total/engole | .then/.catch | env | marcadores | promessas (linhas) | suítes que o exercitam | churn | git |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `apps/ctx-copilot/webapp/controller/Copilot.controller.js` | 1944 | 120 | 7 | 12/1 | 22/11 | 0 | 2 | 38 | 1 | 7 |  |
| `apps/ctx-onboarding/webapp/controller/Wizard.controller.js` | 1431 | 128 | 7 | 3/3 | 35/2 | 0 | 0 | 14 | 1 | 6 |  |
| `tools/check-http-lang.js` | 1255 | 94 | 6 | 0/0 | 0/0 | 0 | 1 | 21 | 0 | 1 |  |
| `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` | 1138 | 178 | 7 | 22/1 | 54/22 | 0 | 0 | 2 | 0 | 3 |  |
| `apps/ctx-runs/webapp/annotations/annotations.xml` | 1103 | 0 | 9 | 0/0 | 0/0 | 0 | 0 | 3 | 0 | 1 |  |
| `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` | 878 | 65 | 8 | 10/2 | 17/8 | 0 | 0 | 17 | 1 | 3 |  |
| `apps/ctx-copilot/webapp/view/Copilot.view.xml` | 827 | 0 | 30 | 0/0 | 0/0 | 0 | 0 | 6 | 1 | 13 |  |
| `apps/ctx-matrices/webapp/view/MatrixObjectPage.view.xml` | 717 | 0 | 32 | 0/0 | 0/0 | 0 | 0 | 1 | 0 | 2 |  |
| `apps/ctx-onboarding/webapp/view/Wizard.view.xml` | 704 | 0 | 22 | 0/0 | 0/0 | 0 | 0 | 2 | 0 | 4 |  |
| `apps/shared/base-controller-core.js` | 649 | 53 | 6 | 4/2 | 7/2 | 0 | 1 | 14 | 3 | 3 |  |
| `tools/check-paging-callsites.js` | 626 | 47 | 4 | 0/0 | 12/0 | 0 | 0 | 4 | 0 | 2 |  |
| `tools/check-fe-routing.js` | 598 | 36 | 6 | 2/2 | 0/0 | 0 | 0 | 8 | 0 | 1 |  |
| `tools/check-urls.js` | 582 | 54 | 5 | 4/2 | 0/0 | 0 | 1 | 6 | 0 | 1 |  |
| `apps/ctx-admin/webapp/controller/Admin.controller.js` | 548 | 65 | 7 | 6/0 | 18/6 | 0 | 0 | 4 | 1 | 2 |  |
| `apps/ctx-rules/webapp/view/RuleObjectPage.view.xml` | 546 | 0 | 30 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 3 |  |
| `apps/ctx-notify/webapp/controller/Settings.controller.js` | 544 | 64 | 6 | 5/0 | 15/5 | 0 | 0 | 4 | 0 | 2 |  |
| `apps/ctx-rules/webapp/controller/RulesList.controller.js` | 515 | 50 | 6.5 | 3/0 | 6/3 | 0 | 0 | 4 | 0 | 3 |  |
| `tools/check-bootstrap.js` | 504 | 20 | 6 | 2/2 | 0/0 | 0 | 1 | 5 | 0 | 2 |  |
| `apps/shared/session-guard.js` | 477 | 32 | 5 | 2/2 | 1/0 | 0 | 0 | 10 | 1 | 1 |  |
| `apps/ctx-notify/webapp/view/Settings.view.xml` | 469 | 0 | 26 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 6 |  |
| `tools/check-verbos.js` | 466 | 25 | 6 | 1/1 | 0/0 | 0 | 0 | 8 | 1 | 1 |  |
| `apps/ctx-sources/webapp/ext/controller/SystemsListExt.js` | 458 | 52 | 11 | 8/4 | 7/6 | 0 | 0 | 6 | 1 | 1 |  |
| `tools/check-apps.js` | 453 | 22 | 4 | 0/0 | 0/0 | 0 | 2 | 4 | 0 | 1 |  |
| `tools/fe-extension-api-double.js` | 446 | 55 | 5 | 0/0 | 2/1 | 0 | 2 | 5 | 1 | 1 |  |
| `apps/ctx-copilot/webapp/service/Api.js` | 440 | 38 | 6 | 4/4 | 9/0 | 0 | 0 | 11 | 1 | 5 |  |
| `apps/ctx-admin/webapp/view/Admin.view.xml` | 391 | 0 | 30.5 | 0/0 | 0/0 | 0 | 0 | 4 | 0 | 5 |  |
| `apps/ctx-sources/webapp/annotations/annotations.xml` | 391 | 0 | 9 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 1 |  |
| `apps/ctx-sources/webapp/ext/controller/SourcesListExt.js` | 387 | 56 | 10 | 9/3 | 9/8 | 0 | 0 | 1 | 1 | 2 |  |
| `tools/check-view-integrity.js` | 384 | 10 | 5 | 0/0 | 0/0 | 0 | 0 | 8 | 0 | 2 |  |
| `apps/ctx-runs/webapp/ext/ExtractionActions.js` | 342 | 46 | 6 | 6/4 | 5/2 | 0 | 0 | 2 | 1 | 1 |  |
| `tools/check-shared.js` | 304 | 9 | 6 | 1/1 | 0/0 | 0 | 1 | 4 | 0 | 2 |  |
| `apps/ctx-matrices/webapp/controller/MatrixList.controller.js` | 297 | 44 | 6.5 | 4/0 | 9/4 | 0 | 0 | 2 | 0 | 2 |  |
| `tools/check-i18n.js` | 296 | 6 | 5 | 1/1 | 0/0 | 0 | 0 | 0 | 0 | 2 |  |
| `tools/check-dist.js` | 287 | 14 | 5 | 0/0 | 0/0 | 0 | 0 | 6 | 0 | 1 |  |
| `apps/ctx-rules/webapp/view/RulesList.view.xml` | 280 | 0 | 18.5 | 0/0 | 0/0 | 0 | 0 | 1 | 0 | 3 |  |
| `apps/ctx-onboarding/webapp/service/Api.js` | 272 | 34 | 5 | 4/4 | 10/0 | 0 | 0 | 4 | 1 | 1 |  |
| `apps/ctx-rules/webapp/model/backend.js` | 246 | 29 | 6 | 2/2 | 11/1 | 0 | 0 | 3 | 1 | 2 |  |
| `apps/ctx-sources/webapp/Component.js` | 242 | 22 | 6 | 3/1 | 5/1 | 0 | 0 | 3 | 0 | 1 |  |
| `apps/ctx-matrices/webapp/view/MatrixList.view.xml` | 240 | 0 | 20 | 0/0 | 0/0 | 0 | 0 | 1 | 0 | 2 |  |
| `apps/ctx-copilot/webapp/service/scope-filter.js` | 234 | 11 | 4 | 0/0 | 0/0 | 0 | 0 | 9 | 2 | 3 |  |
| `apps/ctx-matrices/webapp/service/Backend.js` | 233 | 27 | 5 | 2/1 | 6/1 | 0 | 0 | 5 | 0 | 1 |  |
| `apps/ctx-launchpad/webapp/view/Launchpad.view.xml` | 214 | 0 | 18 | 0/0 | 0/0 | 0 | 0 | 2 | 0 | 7 |  |
| `tools/check-workspaces.js` | 210 | 12 | 4 | 0/0 | 0/0 | 0 | 0 | 3 | 0 | 1 |  |
| `apps/shared/shell-home-link.js` | 209 | 15 | 3 | 0/0 | 0/0 | 0 | 0 | 9 | 2 | 1 |  |
| `apps/ctx-runs/webapp/Component.js` | 208 | 16 | 6 | 3/1 | 4/1 | 0 | 0 | 2 | 0 | 1 |  |
| `tools/check-ux.js` | 208 | 14 | 6 | 0/0 | 0/0 | 0 | 0 | 1 | 0 | 2 |  |
| `apps/ctx-rules/webapp/model/formatter.js` | 196 | 19 | 6 | 2/2 | 0/0 | 0 | 0 | 1 | 1 | 2 |  |
| `apps/ctx-sources/webapp/ext/lib/write.js` | 193 | 22 | 4 | 2/2 | 7/0 | 0 | 0 | 5 | 2 | 1 |  |
| `apps/ctx-onboarding/webapp/model/models.js` | 187 | 6 | 4 | 0/0 | 0/0 | 0 | 0 | 0 | 2 | 2 |  |
| `apps/ctx-runs/webapp/controller/App.controller.js` | 181 | 11 | 5 | 2/1 | 0/0 | 0 | 0 | 3 | 1 | 3 |  |
| `apps/ctx-sources/webapp/controller/App.controller.js` | 181 | 12 | 5 | 2/1 | 0/0 | 0 | 0 | 3 | 1 | 3 |  |
| `apps/ctx-rules/webapp/view/fragments/DryRunSection.fragment.xml` | 174 | 0 | 16 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 2 |  |
| `apps/ctx-admin/webapp/service/Api.js` | 172 | 21 | 4 | 4/4 | 7/0 | 0 | 0 | 4 | 1 | 1 |  |
| `apps/ctx-runs/webapp/ext/fragment/RequestExtractionDialog.fragment.xml` | 171 | 0 | 18 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 1 |  |
| `tools/check-mbt.js` | 170 | 7 | 3 | 1/1 | 0/0 | 1 | 0 | 2 | 0 | 1 |  |
| `tools/check-deps.js` | 168 | 4 | 5 | 2/1 | 0/0 | 0 | 0 | 0 | 0 | 1 |  |
| `apps/ctx-sources/webapp/ext/controller/EmptyStates.controller.js` | 164 | 14 | 5 | 4/3 | 0/0 | 0 | 0 | 2 | 0 | 1 |  |
| `approuter/url-normalizer.js` | 158 | 4 | 3 | 1/1 | 0/0 | 0 | 0 | 5 | 0 | 2 |  |
| `apps/ctx-launchpad/webapp/controller/Launchpad.controller.js` | 155 | 13 | 5 | 0/0 | 0/0 | 0 | 0 | 3 | 0 | 6 |  |
| `apps/ctx-sources/webapp/ext/lib/nav.js` | 154 | 15 | 6 | 3/2 | 3/2 | 0 | 0 | 4 | 3 | 1 |  |
| `apps/ctx-launchpad/webapp/Component.js` | 151 | 11 | 5 | 1/0 | 3/1 | 0 | 0 | 4 | 0 | 1 |  |
| `apps/ctx-matrices/webapp/Component.js` | 151 | 13 | 6 | 1/1 | 3/0 | 0 | 0 | 4 | 0 | 1 |  |
| `apps/ctx-runs/webapp/ext/EmptyStates.controller.js` | 149 | 14 | 5 | 4/3 | 0/0 | 0 | 0 | 1 | 0 | 1 |  |
| `apps/shared/api-error.js` | 147 | 9 | 5 | 0/0 | 0/0 | 0 | 0 | 5 | 3 | 1 |  |
| `apps/shared/odata-paging.js` | 142 | 8 | 4 | 0/0 | 1/0 | 0 | 0 | 8 | 2 | 1 |  |
| `apps/ctx-rules/webapp/view/fragments/CreateRuleDialog.fragment.xml` | 134 | 0 | 16 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 2 |  |
| `apps/ctx-matrices/webapp/view/fragments/EditBindingDialog.fragment.xml` | 127 | 0 | 16 | 0/0 | 0/0 | 0 | 0 | 2 | 0 | 2 |  |
| `apps/ctx-matrices/webapp/model/Lifecycle.js` | 105 | 5 | 6 | 0/0 | 0/0 | 0 | 0 | 2 | 0 | 1 |  |
| `apps/ctx-copilot/webapp/view/fragments/StatsDialog.fragment.xml` | 101 | 0 | 12 | 0/0 | 0/0 | 0 | 0 | 1 | 1 | 1 |  |
| `apps/ctx-onboarding/webapp/view/fragments/DestinationRecipe.fragment.xml` | 101 | 0 | 22 | 0/0 | 0/0 | 0 | 0 | 2 | 0 | 1 |  |
| `apps/ctx-notify/webapp/view/fragments/UploadTemplateDialog.fragment.xml` | 100 | 0 | 10 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 1 |  |
| `apps/ctx-rules/webapp/Component.js` | 97 | 7 | 5 | 0/0 | 2/0 | 0 | 0 | 4 | 0 | 1 |  |
| `apps/shared/app-url.js` | 93 | 6 | 3 | 0/0 | 0/0 | 0 | 0 | 5 | 4 | 1 |  |
| `apps/shared/user-scopes.js` | 93 | 12 | 6 | 2/1 | 4/2 | 0 | 0 | 3 | 2 | 1 |  |
| `apps/shared/http-lang.js` | 89 | 3 | 3 | 1/1 | 0/0 | 0 | 0 | 2 | 3 | 1 |  |
| `apps/ctx-sources/webapp/ext/fragment/SystemDialog.fragment.xml` | 87 | 0 | 10 | 0/0 | 0/0 | 0 | 0 | 3 | 1 | 1 |  |
| `apps/ctx-matrices/webapp/view/fragments/CreateMatrixDialog.fragment.xml` | 86 | 0 | 16 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 1 |  |
| `apps/ctx-admin/webapp/view/fragments/ArchiveModeDialog.fragment.xml` | 82 | 0 | 18 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 3 |  |
| `apps/ctx-onboarding/webapp/Component.js` | 81 | 7 | 4 | 0/0 | 1/0 | 0 | 0 | 2 | 0 | 1 |  |
| `apps/ctx-sources/webapp/ext/fragment/SourceAdvanced.fragment.xml` | 81 | 0 | 11.5 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 2 |  |
| `apps/shared/fragments/UserMenu.fragment.xml` | 79 | 0 | 10 | 0/0 | 0/0 | 0 | 0 | 2 | 0 | 1 |  |
| `apps/ctx-admin/webapp/Component.js` | 78 | 6 | 4 | 0/0 | 1/0 | 0 | 0 | 2 | 0 | 1 |  |
| `apps/ctx-notify/webapp/Component.js` | 77 | 6 | 4 | 0/0 | 1/0 | 0 | 0 | 2 | 0 | 1 |  |
| `apps/ctx-matrices/webapp/controller/App.controller.js` | 74 | 5 | 5 | 0/0 | 0/0 | 0 | 0 | 0 | 1 | 3 |  |
| `apps/ctx-notify/webapp/view/fragments/TemplatePreviewDialog.fragment.xml` | 72 | 0 | 16 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 1 |  |
| `apps/ctx-rules/webapp/controller/App.controller.js` | 72 | 5 | 5 | 0/0 | 0/0 | 0 | 0 | 0 | 1 | 3 |  |
| `apps/ctx-runs/webapp/ext/NavActions.js` | 72 | 10 | 3 | 1/1 | 0/1 | 0 | 1 | 2 | 2 | 1 |  |
| `apps/ctx-copilot/webapp/Component.js` | 71 | 6 | 4 | 0/0 | 1/0 | 0 | 0 | 2 | 0 | 1 |  |
| `apps/ctx-matrices/webapp/view/fragments/PublishMatrixDialog.fragment.xml` | 68 | 0 | 10 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 1 |  |
| `apps/ctx-runs/webapp/ext/fragment/DownloadArtifactDialog.fragment.xml` | 67 | 0 | 18 | 0/0 | 0/0 | 0 | 0 | 1 | 0 | 1 |  |
| `apps/ctx-matrices/webapp/view/fragments/RollbackMatrixDialog.fragment.xml` | 65 | 0 | 10 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 1 |  |
| `apps/ctx-notify/webapp/model/templateTokens.js` | 64 | 1 | 3 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 1 |  |
| `apps/shared/surface.js` | 64 | 3 | 4 | 1/0 | 0/0 | 0 | 0 | 1 | 1 | 1 |  |
| `apps/ctx-sources/webapp/ext/fragment/SourceSystemDialog.fragment.xml` | 60 | 0 | 9 | 0/0 | 0/0 | 0 | 0 | 1 | 0 | 2 |  |
| `tools/sync-shared.js` | 60 | 1 | 3 | 0/0 | 0/0 | 0 | 0 | 2 | 0 | 2 |  |
| `apps/ctx-rules/webapp/view/fragments/PublishRuleDialog.fragment.xml` | 59 | 0 | 12.5 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 1 |  |
| `apps/ctx-matrices/webapp/view/fragments/LinkRulesDialog.fragment.xml` | 58 | 0 | 10 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 1 |  |
| `apps/shared/fragments/ShellHeader.fragment.xml` | 57 | 0 | 14 | 0/0 | 0/0 | 0 | 0 | 1 | 1 | 1 |  |
| `apps/ctx-copilot/webapp/view/fragments/ConversationActionsSheet.fragment.xml` | 56 | 0 | 6 | 0/0 | 0/0 | 0 | 0 | 2 | 1 | 1 |  |
| `apps/ctx-sources/webapp/ext/fragment/SourceCadenceDialog.fragment.xml` | 56 | 0 | 10.5 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 2 |  |
| `apps/ctx-onboarding/webapp/view/fragments/AddTargetDialog.fragment.xml` | 54 | 0 | 10 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 1 |  |
| `tools/stage-cdm.js` | 54 | 1 | 1 | 1/0 | 0/0 | 0 | 0 | 0 | 0 | 1 |  |
| `apps/ctx-copilot/webapp/view/fragments/RenameConversationDialog.fragment.xml` | 49 | 0 | 10 | 0/0 | 0/0 | 0 | 0 | 2 | 0 | 1 |  |
| `apps/ctx-admin/webapp/controller/App.controller.js` | 48 | 2 | 4 | 0/0 | 0/0 | 0 | 0 | 1 | 1 | 3 |  |
| `apps/ctx-copilot/webapp/controller/App.controller.js` | 48 | 2 | 4 | 0/0 | 0/0 | 0 | 0 | 1 | 1 | 3 |  |
| `apps/ctx-notify/webapp/controller/App.controller.js` | 48 | 2 | 4 | 0/0 | 0/0 | 0 | 0 | 1 | 1 | 3 |  |
| `apps/ctx-admin/webapp/view/fragments/EditParameterDialog.fragment.xml` | 47 | 0 | 10 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 2 |  |
| `apps/ctx-matrices/webapp/view/fragments/LinkSourcesDialog.fragment.xml` | 43 | 0 | 10 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 1 |  |
| `apps/ctx-onboarding/webapp/view/fragments/TypeSources.fragment.xml` | 42 | 0 | 14 | 0/0 | 0/0 | 0 | 0 | 2 | 0 | 1 |  |
| `apps/ctx-matrices/webapp/view/fragments/AddTargetDialog.fragment.xml` | 40 | 0 | 10 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 1 |  |
| `apps/ctx-rules/webapp/controller/BaseController.js` | 40 | 4 | 3 | 0/0 | 0/0 | 0 | 0 | 1 | 1 | 1 |  |
| `apps/ctx-matrices/webapp/view/App.view.xml` | 33 | 0 | 8 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 3 |  |
| `apps/ctx-rules/webapp/view/App.view.xml` | 33 | 0 | 8 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 3 |  |
| `apps/ctx-sources/webapp/view/App.view.xml` | 31 | 0 | 3 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 2 |  |
| `apps/ctx-runs/webapp/view/App.view.xml` | 30 | 0 | 3 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 2 |  |
| `apps/shared/fragments/HelpPopover.fragment.xml` | 30 | 0 | 6.5 | 0/0 | 0/0 | 0 | 0 | 1 | 0 | 1 |  |
| `apps/ctx-onboarding/webapp/controller/App.controller.js` | 28 | 2 | 3 | 0/0 | 0/0 | 0 | 0 | 0 | 1 | 2 |  |
| `apps/ctx-admin/webapp/view/App.view.xml` | 26 | 0 | 8 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 3 |  |
| `apps/ctx-copilot/webapp/view/App.view.xml` | 26 | 0 | 8 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 3 |  |
| `apps/ctx-notify/webapp/view/App.view.xml` | 26 | 0 | 8 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 3 |  |
| `apps/ctx-onboarding/webapp/controller/BaseController.js` | 26 | 1 | 1 | 0/0 | 0/0 | 0 | 0 | 1 | 1 | 2 |  |
| `apps/ctx-runs/webapp/controller/BaseController.js` | 26 | 2 | 3 | 0/0 | 0/0 | 0 | 0 | 1 | 1 | 1 |  |
| `apps/ctx-sources/webapp/controller/BaseController.js` | 25 | 2 | 3 | 0/0 | 0/0 | 0 | 0 | 1 | 1 | 1 |  |
| `approuter/index.js` | 25 | 0 | 1 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 1 |  |
| `apps/ctx-copilot/webapp/controller/BaseController.js` | 18 | 1 | 1 | 0/0 | 0/0 | 0 | 0 | 1 | 1 | 1 |  |
| `apps/ctx-admin/webapp/controller/BaseController.js` | 16 | 1 | 1 | 0/0 | 0/0 | 0 | 0 | 1 | 1 | 1 |  |
| `apps/ctx-launchpad/webapp/controller/BaseController.js` | 16 | 1 | 1 | 0/0 | 0/0 | 0 | 0 | 1 | 1 | 1 |  |
| `apps/ctx-matrices/webapp/controller/BaseController.js` | 16 | 1 | 1 | 0/0 | 0/0 | 0 | 0 | 1 | 1 | 1 |  |
| `apps/ctx-notify/webapp/controller/BaseController.js` | 16 | 1 | 1 | 0/0 | 0/0 | 0 | 0 | 1 | 1 | 1 |  |
| `apps/ctx-launchpad/webapp/controller/App.controller.js` | 11 | 1 | 1.5 | 0/0 | 0/0 | 0 | 0 | 1 | 1 | 1 |  |
| `apps/ctx-launchpad/webapp/view/App.view.xml` | 8 | 0 | 2 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 1 |  |
| `apps/ctx-onboarding/webapp/view/App.view.xml` | 8 | 0 | 2 | 0/0 | 0/0 | 0 | 0 | 0 | 0 | 1 |  |

## B. Código sem NENHUMA suíte que o exercite (≥ 80 linhas; convenção da coluna de suítes)

- `tools/check-http-lang.js` (1255 linhas, churn 1)
- `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` (1138 linhas, churn 3)
- `apps/ctx-runs/webapp/annotations/annotations.xml` (1103 linhas, churn 1)
- `apps/ctx-matrices/webapp/view/MatrixObjectPage.view.xml` (717 linhas, churn 2)
- `apps/ctx-onboarding/webapp/view/Wizard.view.xml` (704 linhas, churn 4)
- `tools/check-paging-callsites.js` (626 linhas, churn 2)
- `tools/check-fe-routing.js` (598 linhas, churn 1)
- `tools/check-urls.js` (582 linhas, churn 1)
- `apps/ctx-rules/webapp/view/RuleObjectPage.view.xml` (546 linhas, churn 3)
- `apps/ctx-notify/webapp/controller/Settings.controller.js` (544 linhas, churn 2)
- `apps/ctx-rules/webapp/controller/RulesList.controller.js` (515 linhas, churn 3)
- `tools/check-bootstrap.js` (504 linhas, churn 2)
- `apps/ctx-notify/webapp/view/Settings.view.xml` (469 linhas, churn 6)
- `tools/check-apps.js` (453 linhas, churn 1)
- `apps/ctx-admin/webapp/view/Admin.view.xml` (391 linhas, churn 5)
- `apps/ctx-sources/webapp/annotations/annotations.xml` (391 linhas, churn 1)
- `tools/check-view-integrity.js` (384 linhas, churn 2)
- `tools/check-shared.js` (304 linhas, churn 2)
- `apps/ctx-matrices/webapp/controller/MatrixList.controller.js` (297 linhas, churn 2)
- `tools/check-i18n.js` (296 linhas, churn 2)
- `tools/check-dist.js` (287 linhas, churn 1)
- `apps/ctx-rules/webapp/view/RulesList.view.xml` (280 linhas, churn 3)
- `apps/ctx-sources/webapp/Component.js` (242 linhas, churn 1)
- `apps/ctx-matrices/webapp/view/MatrixList.view.xml` (240 linhas, churn 2)
- `apps/ctx-matrices/webapp/service/Backend.js` (233 linhas, churn 1)
- `apps/ctx-launchpad/webapp/view/Launchpad.view.xml` (214 linhas, churn 7)
- `tools/check-workspaces.js` (210 linhas, churn 1)
- `apps/ctx-runs/webapp/Component.js` (208 linhas, churn 1)
- `tools/check-ux.js` (208 linhas, churn 2)
- `apps/ctx-rules/webapp/view/fragments/DryRunSection.fragment.xml` (174 linhas, churn 2)
- `apps/ctx-runs/webapp/ext/fragment/RequestExtractionDialog.fragment.xml` (171 linhas, churn 1)
- `tools/check-mbt.js` (170 linhas, churn 1)
- `tools/check-deps.js` (168 linhas, churn 1)
- `apps/ctx-sources/webapp/ext/controller/EmptyStates.controller.js` (164 linhas, churn 1)
- `approuter/url-normalizer.js` (158 linhas, churn 2)
- `apps/ctx-launchpad/webapp/controller/Launchpad.controller.js` (155 linhas, churn 6)
- `apps/ctx-launchpad/webapp/Component.js` (151 linhas, churn 1)
- `apps/ctx-matrices/webapp/Component.js` (151 linhas, churn 1)
- `apps/ctx-runs/webapp/ext/EmptyStates.controller.js` (149 linhas, churn 1)
- `apps/ctx-rules/webapp/view/fragments/CreateRuleDialog.fragment.xml` (134 linhas, churn 2)
- `apps/ctx-matrices/webapp/view/fragments/EditBindingDialog.fragment.xml` (127 linhas, churn 2)
- `apps/ctx-matrices/webapp/model/Lifecycle.js` (105 linhas, churn 1)
- `apps/ctx-onboarding/webapp/view/fragments/DestinationRecipe.fragment.xml` (101 linhas, churn 1)
- `apps/ctx-notify/webapp/view/fragments/UploadTemplateDialog.fragment.xml` (100 linhas, churn 1)
- `apps/ctx-rules/webapp/Component.js` (97 linhas, churn 1)
- `apps/ctx-matrices/webapp/view/fragments/CreateMatrixDialog.fragment.xml` (86 linhas, churn 1)
- `apps/ctx-admin/webapp/view/fragments/ArchiveModeDialog.fragment.xml` (82 linhas, churn 3)
- `apps/ctx-onboarding/webapp/Component.js` (81 linhas, churn 1)
- `apps/ctx-sources/webapp/ext/fragment/SourceAdvanced.fragment.xml` (81 linhas, churn 2)

## C. `catch` que engole — arquivo, linha e as 2 primeiras linhas do corpo (classificar: intencional × silêncio)

- `tools/test-verbos-runtime.js` — 8 de 15
    - :296 `return false;`
    - :568 `erroSync = e;`
    - :570 `erroAsync = e;`
    - :1373 `e = err;`
    - :1394 `e = err;`
    - :1540 `e = err;`
    - :1584 `bRejeitou = true;`
    - :2263 `sValor = sPar.slice(iEq + 1);`
- `apps/ctx-admin/webapp/service/Api.js` — 4 de 4
    - :39 `return "";`
    - :54 `return { _raw: sText };`
    - :130 `sUri = null;`
    - :142 `_oBundle = null;`
- `apps/ctx-copilot/webapp/service/Api.js` — 4 de 4
    - :68 `return "";`
    - :83 `return { _raw: sText };`
    - :201 `oSources = null;`
    - :220 `_oBundle = null;`
- `apps/ctx-onboarding/webapp/service/Api.js` — 4 de 4
    - :71 `return "";`
    - :86 `return { _raw: sText };`
    - :171 `sUri = null;`
    - :186 `_oBundle = null;`
- `apps/ctx-runs/webapp/ext/ExtractionActions.js` — 4 de 6
    - :80 `/* cai no refresh do model */`
    - :83 `/* nada pendente para refrescar */`
    - :251 `/* opcional */`
    - :316 `/* opcional */`
- `apps/ctx-sources/webapp/ext/controller/SystemsListExt.js` — 4 de 8
    - :168 `return null;`
    - :169 `return Promise.resolve();`
    - :191 `// engolido de propósito — ver acima`
    - :274 `oScope[CACHE_DIALOGO] = null;`
- `apps/ctx-onboarding/webapp/controller/Wizard.controller.js` — 3 de 3
    - :512 `return [];`
    - :722 `oRaw = null;`
    - :830 `m.setProperty("/installDone", false); ⏎ m.setProperty("/installText", "");`
- `apps/ctx-runs/webapp/ext/EmptyStates.controller.js` — 3 de 4
    - :97 `/* versão sem agregação de controle: cai no texto */`
    - :103 `/* nem string: última tentativa abaixo */`
    - :107 `/* fica o texto padrão do framework */`
- `apps/ctx-sources/webapp/ext/controller/EmptyStates.controller.js` — 3 de 4
    - :112 `/* versão sem agregação de controle: cai no texto */`
    - :118 `/* nem string: última tentativa abaixo */`
    - :122 `/* fica a sobrescrita do bundle */`
- `apps/ctx-sources/webapp/ext/controller/SourcesListExt.js` — 3 de 9
    - :128 `return null;`
    - :129 `return Promise.resolve();`
    - :165 `oScope[sChave] = null;`
- `tools/test-write.js` — 3 de 4
    - :194 `capturado = e;`
    - :211 `e = err;`
    - :221 `e = err;`
- `apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` — 2 de 10
    - :334 `oPublishedDef = null;`
    - :532 `return false;`
- `apps/ctx-rules/webapp/model/backend.js` — 2 de 2
    - :65 `return { message: sText };`
    - :86 `return null;`
- `apps/ctx-rules/webapp/model/formatter.js` — 2 de 2
    - :148 `/* valor gravado fora do formato: mostra cru, sem mentir */`
    - :190 `return String(sDefinition);`
- `apps/ctx-sources/webapp/ext/lib/nav.js` — 2 de 3
    - :101 `return pelaHash(oErr.message);`
    - :137 `// Launchpad mais antigo: o serviço novo não existe. ⏎ return oContainer.getServiceAsync("CrossApplicationNavi`
- `apps/ctx-sources/webapp/ext/lib/write.js` — 2 de 2
    - :60 `return "";`
    - :75 `return { _raw: sText };`
- `apps/shared/base-controller-core.js` — 2 de 4
    - :377 `return null;`
    - :517 `// Ajuda que não abre não pode derrubar a tela: cai no diálogo simples. ⏎ MessageBox.information(that.t("help.`
- `apps/shared/session-guard.js` — 2 de 2
    - :76 `return "pt";`
    - :298 `return false;`
- `tools/check-bootstrap.js` — 2 de 2
    - :105 `libs = {};`
    - :110 `minUI5[app] = null;`
- `tools/check-fe-routing.js` — 2 de 2
    - :92 `return null;`
    - :135 `return null;`
- `tools/check-urls.js` — 2 de 4
    - :115 `return { rel: rel(p), rotas: [], erro: e.message };`
    - :250 `continue;`
- `apps/ctx-copilot/webapp/controller/Copilot.controller.js` — 1 de 12
    - :244 `return null;`
- `apps/ctx-matrices/webapp/Component.js` — 1 de 1
    - :120 `// Título da aba é enfeite: se o bundle não resolveu, fica o do HTML.`
- `apps/ctx-matrices/webapp/controller/MatrixObjectPage.controller.js` — 1 de 22
    - :103 `/* o erro real já apareceu */`
- `apps/ctx-matrices/webapp/service/Backend.js` — 1 de 2
    - :102 `return null;`
- `apps/ctx-runs/webapp/Component.js` — 1 de 3
    - :203 `// Título da aba é enfeite: se o bundle não resolveu, fica o do HTML.`
- `apps/ctx-runs/webapp/controller/App.controller.js` — 1 de 2
    - :175 `// Semente é conveniência: sem ela o 'routeMatched' seguinte resolve. ⏎ return "";`
- `apps/ctx-runs/webapp/ext/NavActions.js` — 1 de 1
    - :56 `fnFallback(); ⏎ return;`
- `apps/ctx-sources/webapp/Component.js` — 1 de 3
    - :237 `// Título da aba é enfeite: se o bundle não resolveu, fica o do HTML.`
- `apps/ctx-sources/webapp/controller/App.controller.js` — 1 de 2
    - :140 `// Semente é conveniência: sem ela o 'routeMatched' seguinte resolve. ⏎ return { nome: "", args: {} };`
- `apps/shared/http-lang.js` — 1 de 1
    - :54 `return "";`
- `apps/shared/user-scopes.js` — 1 de 2
    - :51 `return {};`
- `tools/check-deps.js` — 1 de 2
    - :91 `/* manifest inválido — a checagem 0 acusa */`
- `tools/check-i18n.js` — 1 de 1
    - :93 `modelos = [];`
- `tools/check-mbt.js` — 1 de 1
    - :63 `bArquivo = false;`
- `tools/check-shared.js` — 1 de 1
    - :175 `cssManifest = null;`
- `tools/check-verbos.js` — 1 de 1
    - :191 `manifest = null;`
- `approuter/url-normalizer.js` — 1 de 1
    - :116 `// URL que o parser recusa não é nossa para consertar — segue o fluxo e ⏎ // deixa o approuter responder o que`

Total: 80 bloco(s) — 58 em código de produção, 22 em suítes, `scripts/` e `tools/`.

## D. Dependências AMD declaradas e não usadas (`sap.ui.define`, corpo sem comentários)

- `apps/ctx-onboarding/webapp/controller/Wizard.controller.js`: JSONModel (sap/ui/model/json/JSONModel)
Total: 1.

## E. Exports sem consumidor externo (`srv/`, `mtx/`)

### E1. MORTOS — sem chamada em produção, teste ou no próprio módulo (0)

### E2. SÓ-TESTE — nenhum consumidor de produção; só suítes o chamam (0)

### E3. INTERNOS — exportados sem consumidor externo, usados só dentro do módulo (0)

### E4. Por arquivo — exports sem consumidor de produção (E1 + E2 + E3)

| arquivo | exports | sem consumidor de produção | mortos | só-teste | internos |
|---|---|---|---|---|---|

## F. Suítes — top 15 por linhas

- `tools/test-verbos-runtime.js`: 7268 linhas, 15 catch (8 engolem pelo heurístico), churn 8
- `tools/test-navegacao-fe.js`: 434 linhas, 1 catch (0 engolem pelo heurístico), churn 1
- `tools/test-shell-home-link.js`: 414 linhas, 1 catch (0 engolem pelo heurístico), churn 1
- `tools/test-write.js`: 298 linhas, 4 catch (3 engolem pelo heurístico), churn 1
- `tools/test-session-guard.js`: 286 linhas, 0 catch (0 engolem pelo heurístico), churn 1
- `tools/test-odata-paging.js`: 212 linhas, 1 catch (0 engolem pelo heurístico), churn 1
- `tools/test-user-scopes.js`: 202 linhas, 1 catch (0 engolem pelo heurístico), churn 1
- `tools/test-scope-filter.js`: 198 linhas, 1 catch (0 engolem pelo heurístico), churn 2
- `tools/test-nav.js`: 140 linhas, 1 catch (0 engolem pelo heurístico), churn 1
- `tools/test-app-url.js`: 137 linhas, 1 catch (0 engolem pelo heurístico), churn 1
- `tools/test-api-error.js`: 136 linhas, 1 catch (0 engolem pelo heurístico), churn 1
- `tools/test-models-onboarding.js`: 133 linhas, 1 catch (0 engolem pelo heurístico), churn 1

## G. Working tree — arquivos das pastas medidas fora do HEAD

