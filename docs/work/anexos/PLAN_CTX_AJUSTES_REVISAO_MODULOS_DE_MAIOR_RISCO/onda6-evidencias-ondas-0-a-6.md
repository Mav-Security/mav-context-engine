# Ondas 0–6 — navegação das evidências

Este índice liga a linha de base e as saídas integrais das ondas executadas aos vereditos observados, sem substituir os arquivos brutos ou antecipar o fecho consolidado da onda 6.

O [estado de partida](execucao-estado.txt) registra HEAD e working tree dos dois repositórios. O CSN original está em [JSON](csn-antes.json) e [SHA-256](csn-antes.sha256): `752870cb15cc08ead045896fd57b63bbb0bab6668a566a05c838d418ef15761f`. A comparação da [onda 5](onda5-final-csn.txt) e a [partida corrigida da onda 6](onda6-baseline-corrigido-csn.sha256) registram o mesmo hash. A comparação final será executada na etapa 11.

| Onda | Backend: `npm.cmd test` | Lint backend e docs | Shell: `npm.cmd run lint` | Mutação/evidência |
|---|---|---|---|---|
| 0 — partida | [67 suítes: 66 PASS, 0 FAIL, 1 SKIP; exit 0](linha-de-base-backend-test.txt) | [lint exit 0](linha-de-base-backend-lint.txt), [lint:docs exit 0](linha-de-base-backend-lint-docs.txt) | [lint exit 0, dist 9/9](linha-de-base-shell-lint.txt) | [fronteira e estado](execucao-estado.txt) |
| 1 — bancada | [67: 66/0/1; exit 0](onda1-backend-test.txt) | [lint](onda1-backend-lint.txt), [lint:docs](onda1-backend-lint-docs.txt), ambos exit 0 | [lint exit 0](onda1-shell-lint.txt) | cão de guarda, fecho de suíte e dublê FE na onda |
| 2 — concorrência | [67: 66/0/1; exit 0](onda2-backend-test.txt) | [lint](onda2-backend-lint.txt), [lint:docs](onda2-backend-lint-docs.txt), ambos exit 0 | [lint exit 0](onda2-shell-lint.txt) | [sondas antes](onda2-sondas-antes.txt), [mutações e desfechos](onda2-mutacoes.txt) |
| 3.1 — pipeline | [67: 66/0/1; exit 0](onda3-1-backend-test.txt) | [lint](onda3-1-backend-lint.txt), [lint:docs](onda3-1-backend-lint-docs.txt) | [lint](onda3-1-shell-lint.txt) | [sondas](onda3-1-sondas-antes.txt), [mutações](onda3-1-mutacoes.txt) |
| 3.2 — serviço | [67: 66/0/1; exit 0](onda3-2-backend-test.txt) | [lint](onda3-2-backend-lint.txt), [lint:docs](onda3-2-backend-lint-docs.txt) | [lint](onda3-2-shell-lint.txt) | [mutações](onda3-2-mutacoes.txt) |
| 3.3 — IA | [68: 67/0/1; exit 0](onda3-3-backend-test.txt) | [lint](onda3-3-backend-lint.txt), [lint:docs](onda3-3-backend-lint-docs.txt) | [lint](onda3-3-shell-lint.txt) | [mutações](onda3-3-mutacoes.txt) |
| 3.4 — shell matrizes | [68: 67/0/1](onda3-4-backend-test.txt) | [lint](onda3-4-backend-lint.txt), [lint:docs](onda3-4-backend-lint-docs.txt) | [lint](onda3-4-shell-lint.txt) | [sondas](onda3-4-sondas-antes.txt), [mutações](onda3-4-mutacoes.txt) |
| 3.5 — shell assistente | [68: 67/0/1](onda3-5-backend-test.txt) | [lint](onda3-5-backend-lint.txt), [lint:docs](onda3-5-backend-lint-docs.txt) | [lint](onda3-5-shell-lint.txt) | [sondas](onda3-5-sondas-antes.txt), [mutações](onda3-5-mutacoes.txt) |
| 3.6 — shell comum | [68: 67/0/1](onda3-6-backend-test.txt) | [lint](onda3-6-backend-lint.txt), [lint:docs](onda3-6-backend-lint-docs.txt) | [lint, dist 9/9](onda3-6-shell-lint.txt) | [mutações](onda3-6-mutacoes.txt) |
| 4 — texto | [68: 67/0/1](onda4-backend-test.txt) | [lint](onda4-backend-lint.txt), [lint:docs](onda4-backend-lint-docs.txt) | [lint](onda4-shell-lint.txt) | [sondas](onda4-sondas-antes.txt), [mutações](onda4-mutacoes.txt) |
| 5 — guardas | [69: 68/0/1; exit 0](onda5-final-backend-test.txt) | [lint exit 0](onda5-final-backend-lint.txt), [lint:docs exit 0](onda5-etapa11-lint-docs.txt) | [lint exit 0, dist 9/9](onda5-final-shell-lint.txt) | [vereditos JSON](onda5-final-vereditos.json), [mutações](onda5-mutacoes.txt), [complementos](onda5-complementos-mutacoes.txt), [revisão adversarial](onda5-revisao-adversarial.md) |
| 6 — norma e prosa, etapas 0–9 | [partida corrigida: 69: 68/0/1; exit 0](onda6-baseline-corrigido-backend-test.txt) | [baseline lint](onda6-baseline-corrigido-backend-lint.txt), [lint:docs](onda6-baseline-corrigido-backend-docs.txt) | [build etapa 8 exit 0](onda6-build-etapa8.log), [lint etapa 8 exit 0, 236 casos](onda6-shell-lint-etapa8.log) | [roster 20+72 e mutações](onda6-roster-execucao.md), [decisão N16](onda6-n16-ajuste-proposto.md) |

Nos registros de teste, o SKIP único é `test/integration/test-ai-e2e.js`, opt-in que exige `AI_E2E=1` e `AICORE_KEY`; cada saída integral acima nomeia essa pré-condição. As linhas das ondas 3.4–4 apresentam o sumário do runner e os logs de lint, sem acrescentar um código de saída que esses arquivos não registraram. A onda 5 e a partida corrigida da onda 6 o registram explicitamente.

A onda 6 tem [contratos divergentes decididos](onda6-etapa0-contrato-divergente.md), [normas](onda6-etapa6-normas.md), [declarações backend](onda6-etapa7-declaracoes.md), [declarações shell](onda6-etapa8-declaracoes.md) e [seis registros](onda6-etapa9-registros.md). As [provas backend](onda6-backend-provas.json) e [shell](onda6-shell-provas.json) incluem comando, exit e controle restaurado de cada mutação executada.

A [publicação da etapa 10](onda6-etapa10-publicacao.md) foi conferida pela [saída integral de lint documental](onda6-etapa10-lint-docs.txt), com `exit=0` após a atualização do índice.
