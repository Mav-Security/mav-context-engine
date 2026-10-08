# Origem das cópias deste repositório

Registro de onde veio cada arquivo copiado de outro repositório e em que versão; serve para comparar a cópia com a origem quando se quiser atualizar (receita no README do template, `tpl:README.md`, "Como a metodologia evolui").

Entram os guias, templates de documento, skills, agentes, contratos, lints e scripts de ferramenta, com os seus testes, cuja contraparte está no template. Ficam fora o código de exemplo, a configuração, os registros e as decisões do próprio projeto (ADRs, CHANGELOG, registros de dívida, `docs/architecture/OVERVIEW.md`) e o que não tem contraparte no template, como `docs/process/REVIEW_GUIDE.md`.

A versão das cópias do template é a última que este repositório absorveu (`TEMPLATE_VERSION`). Várias têm adaptações locais, e algumas nasceram aqui e foram levadas ao template, que guarda a versão generalizada: `scripts/lint-regra-uma-sede.js` com o seu teste e a skill `sessao-dev`; a comparação mostra quais. As skills de `.agents/skills/` não copiam o procedimento: são invólucros que mandam ler o fluxo de `.claude/skills/` ou `.claude/agents/` e acompanham a skill ou o agente de mesmo nome no template. Cópia que recebeu só parte de uma versão posterior traz na coluna Versão a base e o que veio depois, como `1.7.0 + … da 1.9.0`; nenhuma diz uma versão que não recebeu inteira. Adaptação feita na absorção vem depois da versão, como `1.8.0; adaptação: …`. O acordo de entrega nunca se adapta.

| Arquivo local | Origem | Versão |
|---|---|---|
| `docs/process/ACORDO_DE_ENTREGA.md` | `tpl:docs/process/ACORDO_DE_ENTREGA.md` | 1.9.0 |
| `docs/process/DT_GUIDE.md` | `tpl:docs/process/DT_GUIDE.md` | 1.8.0 |
| `docs/process/PLAN_GUIDE.md` | `tpl:docs/process/PLAN_GUIDE.md` | 1.8.0 + acordo da 1.9.0 nos §1, §3.1, §4, §7 e §9 |
| `docs/process/PROMPT_GUIDE.md` | `tpl:docs/process/PROMPT_GUIDE.md` | 1.8.0 + acordo da 1.9.0 no §3 e no §7.2(c) |
| `docs/process/templates/TEMPLATE_FICHA_IA.md` | `tpl:docs/process/templates/TEMPLATE_FICHA_IA.md` | 1.8.0 |
| `docs/process/templates/TEMPLATE_GUIDE.md` | `tpl:docs/process/templates/TEMPLATE_GUIDE.md` | 1.8.0 |
| `docs/process/templates/TEMPLATE_PLAN.md` | `tpl:docs/process/templates/TEMPLATE_PLAN.md` | 1.8.0 + cabeçalho e *Contrato da frente* da 1.9.0 (seção 10 de IA e 11 de contrato, como na origem) |
| `docs/process/templates/TEMPLATE_PROMPT.md` | `tpl:docs/process/templates/TEMPLATE_PROMPT.md` | 1.8.0 + frente que recebe só o PROMPT no N+1.3 da 1.9.0 |
| `docs/standards/ai-capabilities.md` | `tpl:docs/standards/ai-capabilities.md` | 1.8.0; adaptação: cita o §7.8 das armadilhas, que é o §7.6 da origem |
| `docs/standards/cap-backend.md` | `tpl:docs/standards/cap-backend.md` | 1.8.0 |
| `docs/standards/pitfalls.md` | `tpl:docs/standards/pitfalls.md` | 1.8.0; adaptação: o §7.6 da origem é o §7.8 daqui |
| `docs/standards/testing.md` | `tpl:docs/standards/testing.md` | 1.8.0; adaptação: a regra 3 do §2 e o item 3 do §3 seguem o fecho de `scripts/lib/contrato-suite.js` |
| `docs/standards/ui5-frontend.md` | `tpl:docs/standards/ui5-frontend.md` | 1.8.0 |
| `docs/ai/README.md` | `tpl:docs/ai/README.md` | 1.8.0 |
| `docs/architecture/adr/README.md` | `tpl:docs/architecture/adr/README.md` | 1.8.0 |
| `docs/architecture/adr/TEMPLATE_ADR.md` | `tpl:docs/architecture/adr/TEMPLATE_ADR.md` | 1.8.0 |
| `docs/api/00_Contrato_de_Erro.md` | `tpl:docs/api/00_Contrato_de_Erro.md` | 1.8.0 |
| `docs/api/guide.md` | `tpl:docs/api/guide.md` | 1.8.0 |
| `docs/ONBOARDING.md` | `tpl:docs/ONBOARDING.md` | 1.8.0 |
| `docs/debt/README.md` | `tpl:docs/debt/README.md` | 1.8.0 |
| `docs/work/README.md` | `tpl:docs/work/README.md` | 1.8.0 + frente que recebe só o PROMPT nos §2 a §4 da 1.9.0 |
| `docs/runtime/guide.md` | `tpl:docs/runtime/guide.md` | 1.8.0 |
| `docs/operations/runbooks/README.md` | `tpl:docs/operations/runbooks/README.md` | 1.8.0 |
| `app/README.md` | `tpl:app/README.md` | 1.8.0 |
| `.github/PULL_REQUEST_TEMPLATE.md` | `tpl:.github/PULL_REQUEST_TEMPLATE.md` | 1.8.0 |
| `scripts/check-ai-capacidades.js` | `tpl:scripts/check-ai-capacidades.js` | 1.8.0; adaptação: autoprova (`selfTest()` com `--root` em subprocesso), piso `PISO_FICHAS_COM_CAMADA` e invariante 10c nas mensagens |
| `scripts/gen-index.js` | `tpl:scripts/gen-index.js` | 1.8.0 |
| `scripts/init-project.js` | `tpl:scripts/init-project.js` | 1.8.0 |
| `scripts/lint-adr-principle.js` | `tpl:scripts/lint-adr-principle.js` | 1.8.0 |
| `scripts/lint-doc-links.js` | `tpl:scripts/lint-doc-links.js` | 1.8.0 |
| `scripts/lint-regra-uma-sede.js` | `tpl:scripts/lint-regra-uma-sede.js` | 1.8.0 |
| `scripts/run-all-tests.js` | `tpl:scripts/run-all-tests.js` | 1.8.0; adaptação: decisão por fecho (`scripts/lib/contrato-suite.js`) |
| `test/evals/support/casos-exemplo.jsonl` | `tpl:test/evals/support/casos-exemplo.jsonl` | 1.8.0 |
| `test/evals/support/esqueleto-eval-suite.js` | `tpl:test/evals/support/esqueleto-eval-suite.js` | 1.8.0 |
| `test/evals/support/eval-harness.js` | `tpl:test/evals/support/eval-harness.js` | 1.8.0 |
| `test/lib/test-check-ai-capacidades.js` | `tpl:test/lib/test-check-ai-capacidades.js` | 1.8.0; adaptação: invariante 10c no comentário |
| `test/lib/test-eval-harness.js` | `tpl:test/lib/test-eval-harness.js` | 1.8.0 |
| `test/lib/test-lint-regra-uma-sede.js` | `tpl:test/lib/test-lint-regra-uma-sede.js` | 1.8.0 |
| `test/lib/test-runner-only.js` | `tpl:test/lib/test-runner-only.js` | 1.8.0 |
| `.claude/agents/revisor-adversarial.md` | `tpl:.claude/agents/revisor-adversarial.md` | 1.8.0; adaptação: a frente 5 é a avaliação arquitetural daqui e a de capacidade de IA é a 6 |
| `.claude/skills/close-dt/SKILL.md` | `tpl:.claude/skills/close-dt/SKILL.md` | 1.8.0 |
| `.claude/skills/new-adr/SKILL.md` | `tpl:.claude/skills/new-adr/SKILL.md` | 1.8.0 |
| `.claude/skills/new-ai-capability/SKILL.md` | `tpl:.claude/skills/new-ai-capability/SKILL.md` | 1.8.0; adaptação: invariante 10c |
| `.claude/skills/new-guide/SKILL.md` | `tpl:.claude/skills/new-guide/SKILL.md` | 1.8.0 |
| `.claude/skills/new-plan/SKILL.md` | `tpl:.claude/skills/new-plan/SKILL.md` | 1.8.0 + passo 2 e linhas do acordo na tabela de preenchimento da 1.9.0 |
| `.claude/skills/new-prompt/SKILL.md` | `tpl:.claude/skills/new-prompt/SKILL.md` | 1.8.0 + primeira linha e pré-condições 1 e 2 da 1.9.0 |
| `.claude/skills/run-evals/SKILL.md` | `tpl:.claude/skills/run-evals/SKILL.md` | 1.8.0 |
| `.claude/skills/run-prompt/SKILL.md` | `tpl:.claude/skills/run-prompt/SKILL.md` | 1.8.0 + FASE 1, item 2, da 1.9.0 |
| `.claude/skills/sessao-dev/SKILL.md` | `tpl:.claude/skills/sessao-dev/SKILL.md` | 1.8.0 |
| `.claude/skills/verify-docs/SKILL.md` | `tpl:.claude/skills/verify-docs/SKILL.md` | 1.8.0; adaptação: o passo 1 lista a cadeia do `lint:docs` daqui |
| `.agents/skills/close-dt/SKILL.md` | `tpl:.claude/skills/close-dt/SKILL.md` | 1.8.0 |
| `.agents/skills/new-adr/SKILL.md` | `tpl:.claude/skills/new-adr/SKILL.md` | 1.8.0 |
| `.agents/skills/new-ai-capability/SKILL.md` | `tpl:.claude/skills/new-ai-capability/SKILL.md` | 1.8.0 |
| `.agents/skills/new-guide/SKILL.md` | `tpl:.claude/skills/new-guide/SKILL.md` | 1.8.0 |
| `.agents/skills/new-plan/SKILL.md` | `tpl:.claude/skills/new-plan/SKILL.md` | 1.8.0 |
| `.agents/skills/new-prompt/SKILL.md` | `tpl:.claude/skills/new-prompt/SKILL.md` | 1.8.0 |
| `.agents/skills/run-evals/SKILL.md` | `tpl:.claude/skills/run-evals/SKILL.md` | 1.8.0 |
| `.agents/skills/run-prompt/SKILL.md` | `tpl:.claude/skills/run-prompt/SKILL.md` | 1.8.0 |
| `.agents/skills/verify-docs/SKILL.md` | `tpl:.claude/skills/verify-docs/SKILL.md` | 1.8.0 |
| `.agents/skills/revisor-adversarial/SKILL.md` | `tpl:.claude/agents/revisor-adversarial.md` | 1.8.0 |
