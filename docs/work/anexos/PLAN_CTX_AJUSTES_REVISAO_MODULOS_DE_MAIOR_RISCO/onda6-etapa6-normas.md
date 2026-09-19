# ONDA 6 — ETAPA 6: normas UI

As sete normas UI têm sede no shell, exemplos coerentes com os símbolos atuais e validação estática e de artefato concluída.

| Norma | Sede viva no shell | Conferência |
|---|---|---|
| N11/B18 | `docs/qualidade-ui.md:149` | `Core.fail` delega a `ApiError.handle`; `onda6-shell-provas.json` |
| N15/B116 | `docs/qualidade-ui.md:235` | helpers de Sources/Systems em `ext/lib/list-helpers.js`; `check-shared` |
| N16/B121 | `docs/qualidade-ui.md:429` | [contrato observado e decisão](onda6-n16-ajuste-proposto.md), [prova local](onda6-n16-busy-prova.json) |
| N17/B122 | `docs/qualidade-ui.md:283` | `Core.toast` delega a `ApiError.ok`; `onda6-shell-provas.json` |
| N18/B126 | `docs/qualidade-ui.md:201` | `Core.applyContainsFilter` e `setFilterFunction`, regra documental |
| N19/B137 | `docs/qualidade-ui.md:95` | `check-shared`: 9 apps, sem fragmento local |
| N20/B140 | `docs/qualidade-ui.md:318` | thresholds 50/20 e `NeverOverflow` em views atuais |

`node tools/check-shared.js` saiu 0: 9 apps × 21 arquivos compartilhados e duas mutações detectadas. `node tools/check-ancoras.js` saiu 0: 179 fontes/normas, duas mutações detectadas e três controles negativos limpos. Links locais de `qualidade-ui.md` e `plano-padronizacao-ui.md` resolvem. Na verificação rápida de `ctx-onboarding`, nenhum texto XML literal nem `customTextOn/Off` foi encontrado; o único placeholder está no campo de busca (`Wizard.view.xml:99`); nenhuma ocorrência de `getView().getModel(` ou `PENDENTE-CONSUMIDOR`; PT/EN têm 194 chaves iguais.

O build local encontrou `make` já instalado no WinGet; o `PATH` foi ampliado só para o processo. O comando gerou `mta_archives/mav-ctx-shell_1.0.0.mtar` e executou `check-dist`, que saiu 0 (9 de 9 apps, cadeia `webapp/ → dist/ → .mtar` em ordem). `npm.cmd run lint` saiu 0 depois do build, incluindo a bancada de 236 casos. O primeiro lint acusou snapshots históricos de `docs/work/anexos` como JS ativo; `eslint.config.js` passou a ignorar `docs/**`, mantendo a varredura de apps, tools e approuter. A fixture de `test-shell-home-link.js` passou a refletir os seis argumentos AMD atuais e seus 14 casos saíram 0. Duas âncoras deslocadas da norma foram re-medidas e `check-ancoras` ficou verde.
