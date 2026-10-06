# Origem das cópias deste repositório

Registro de onde veio cada arquivo copiado de outro repositório e em que versão; serve para comparar a cópia com a origem quando se quiser atualizar (receita no README do template, `tpl:README.md`, "Como a metodologia evolui").

Entram os guias, templates de documento, skills, agentes, contratos, lints e scripts de ferramenta, com os seus testes, cuja contraparte está no template. Ficam fora o código de exemplo, a configuração, os registros e as decisões do próprio projeto (ADRs, CHANGELOG, registros de dívida, `docs/architecture/OVERVIEW.md`) e o que não tem contraparte no template, como `docs/process/REVIEW_GUIDE.md`.

A versão das cópias do template é a última que este repositório absorveu (`TEMPLATE_VERSION`). Várias têm adaptações locais, e algumas nasceram aqui e foram levadas ao template, que guarda a versão generalizada: `scripts/lint-regra-uma-sede.js` com o seu teste e a skill `sessao-dev`; a comparação mostra quais. As skills de `.agents/skills/` não copiam o procedimento: são invólucros que mandam ler o fluxo de `.claude/skills/` ou `.claude/agents/` e acompanham a skill ou o agente de mesmo nome no template. Cópia que recebeu só parte de uma versão posterior traz na coluna Versão a base e o que veio depois, como `1.7.0 + … da 1.9.0`; nenhuma diz uma versão que não recebeu inteira. O acordo de entrega nunca se adapta.

| Arquivo local | Origem | Versão |
|---|---|---|
| `docs/process/ACORDO_DE_ENTREGA.md` | `tpl:docs/process/ACORDO_DE_ENTREGA.md` | 1.9.0 |
| `docs/process/DT_GUIDE.md` | `tpl:docs/process/DT_GUIDE.md` | 1.7.0 |
| `docs/process/PLAN_GUIDE.md` | `tpl:docs/process/PLAN_GUIDE.md` | 1.7.0 + acordo da 1.9.0 nos §1, §3.1, §4, §7 e §9 |
| `docs/process/PROMPT_GUIDE.md` | `tpl:docs/process/PROMPT_GUIDE.md` | 1.7.0 + acordo da 1.9.0 no §3 e no §7.2(c) |
| `docs/process/templates/TEMPLATE_GUIDE.md` | `tpl:docs/process/templates/TEMPLATE_GUIDE.md` | 1.7.0 |
| `docs/process/templates/TEMPLATE_PLAN.md` | `tpl:docs/process/templates/TEMPLATE_PLAN.md` | 1.7.0 + cabeçalho e *Contrato da frente* da 1.9.0 (seção 10 aqui, 11 na origem) |
| `docs/process/templates/TEMPLATE_PROMPT.md` | `tpl:docs/process/templates/TEMPLATE_PROMPT.md` | 1.7.0 + frente que recebe só o PROMPT no N+1.3 da 1.9.0 |
| `docs/standards/cap-backend.md` | `tpl:docs/standards/cap-backend.md` | 1.7.0 |
| `docs/standards/pitfalls.md` | `tpl:docs/standards/pitfalls.md` | 1.7.0 |
| `docs/standards/testing.md` | `tpl:docs/standards/testing.md` | 1.7.0 |
| `docs/standards/ui5-frontend.md` | `tpl:docs/standards/ui5-frontend.md` | 1.7.0 |
| `docs/architecture/adr/README.md` | `tpl:docs/architecture/adr/README.md` | 1.7.0 |
| `docs/architecture/adr/TEMPLATE_ADR.md` | `tpl:docs/architecture/adr/TEMPLATE_ADR.md` | 1.7.0 |
| `docs/api/00_Contrato_de_Erro.md` | `tpl:docs/api/00_Contrato_de_Erro.md` | 1.7.0 |
| `docs/api/guide.md` | `tpl:docs/api/guide.md` | 1.7.0 |
| `docs/ONBOARDING.md` | `tpl:docs/ONBOARDING.md` | 1.7.0 |
| `docs/debt/README.md` | `tpl:docs/debt/README.md` | 1.7.0 |
| `docs/work/README.md` | `tpl:docs/work/README.md` | 1.7.0 + frente que recebe só o PROMPT nos §2 a §4 da 1.9.0 |
| `docs/runtime/guide.md` | `tpl:docs/runtime/guide.md` | 1.7.0 |
| `docs/operations/runbooks/README.md` | `tpl:docs/operations/runbooks/README.md` | 1.7.0 |
| `app/README.md` | `tpl:app/README.md` | 1.7.0 |
| `.github/PULL_REQUEST_TEMPLATE.md` | `tpl:.github/PULL_REQUEST_TEMPLATE.md` | 1.7.0 |
| `scripts/gen-index.js` | `tpl:scripts/gen-index.js` | 1.7.0 |
| `scripts/init-project.js` | `tpl:scripts/init-project.js` | 1.7.0 |
| `scripts/lint-adr-principle.js` | `tpl:scripts/lint-adr-principle.js` | 1.7.0 |
| `scripts/lint-doc-links.js` | `tpl:scripts/lint-doc-links.js` | 1.7.0 |
| `scripts/lint-regra-uma-sede.js` | `tpl:scripts/lint-regra-uma-sede.js` | 1.7.0 |
| `scripts/run-all-tests.js` | `tpl:scripts/run-all-tests.js` | 1.7.0 |
| `test/lib/test-lint-regra-uma-sede.js` | `tpl:test/lib/test-lint-regra-uma-sede.js` | 1.7.0 |
| `.claude/agents/revisor-adversarial.md` | `tpl:.claude/agents/revisor-adversarial.md` | 1.7.0 |
| `.claude/skills/close-dt/SKILL.md` | `tpl:.claude/skills/close-dt/SKILL.md` | 1.7.0 |
| `.claude/skills/new-adr/SKILL.md` | `tpl:.claude/skills/new-adr/SKILL.md` | 1.7.0 |
| `.claude/skills/new-guide/SKILL.md` | `tpl:.claude/skills/new-guide/SKILL.md` | 1.7.0 |
| `.claude/skills/new-plan/SKILL.md` | `tpl:.claude/skills/new-plan/SKILL.md` | 1.7.0 + passo 2 e linhas do acordo na tabela de preenchimento da 1.9.0 |
| `.claude/skills/new-prompt/SKILL.md` | `tpl:.claude/skills/new-prompt/SKILL.md` | 1.7.0 + primeira linha e pré-condições 1 e 2 da 1.9.0 |
| `.claude/skills/run-prompt/SKILL.md` | `tpl:.claude/skills/run-prompt/SKILL.md` | 1.7.0 + FASE 1, item 2, da 1.9.0 |
| `.claude/skills/sessao-dev/SKILL.md` | `tpl:.claude/skills/sessao-dev/SKILL.md` | 1.7.0 |
| `.claude/skills/verify-docs/SKILL.md` | `tpl:.claude/skills/verify-docs/SKILL.md` | 1.7.0 |
| `.agents/skills/close-dt/SKILL.md` | `tpl:.claude/skills/close-dt/SKILL.md` | 1.7.0 |
| `.agents/skills/new-adr/SKILL.md` | `tpl:.claude/skills/new-adr/SKILL.md` | 1.7.0 |
| `.agents/skills/new-guide/SKILL.md` | `tpl:.claude/skills/new-guide/SKILL.md` | 1.7.0 |
| `.agents/skills/new-plan/SKILL.md` | `tpl:.claude/skills/new-plan/SKILL.md` | 1.7.0 |
| `.agents/skills/new-prompt/SKILL.md` | `tpl:.claude/skills/new-prompt/SKILL.md` | 1.7.0 |
| `.agents/skills/run-prompt/SKILL.md` | `tpl:.claude/skills/run-prompt/SKILL.md` | 1.7.0 |
| `.agents/skills/verify-docs/SKILL.md` | `tpl:.claude/skills/verify-docs/SKILL.md` | 1.7.0 |
| `.agents/skills/revisor-adversarial/SKILL.md` | `tpl:.claude/agents/revisor-adversarial.md` | 1.7.0 |
