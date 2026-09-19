# Revisão adversarial — ONDA 5, GUARDAS

Confere as quatro frentes de revisão no código atual e liga as 24 guardas às cadeias e às provas externas registradas.

Revisão realizada no agente executor, sem revisão independente por subagente. Aplicação de [.agents/skills/revisor-adversarial/SKILL.md](../../../../.agents/skills/revisor-adversarial/SKILL.md) e do roteiro compartilhado. Data: 2026-09-14.

| # | Severidade | Categoria | Arquivo | Defeito e cenário | Evidência | Desfecho |
|---|---|---|---|---|---|---|
| F-G49 | Média | outro | scripts/medir-risco-revisao.js | A autoprova só rodava com --self-test; no modo completo uma comparação adulterada chegava ao Git antes de provar o instrumento | Complemento A149: retirar --no-optional-locks agora sai 1 antes de tocar no índice; retirar também a autoprova permite regravar a cópia | Corrigido e repetido dentro do escopo autorizado |
| F-G50 | Média | outro | scripts/check-autoprova.js | Chamada de selfTest com argumento era classificada como inerte | Fixture de chamada com argumento é limpo; declaração com argumento sem chamada é acusada; mutação 02 reprova | Corrigido e repetido dentro do escopo autorizado |

As correções instrumentais ocorreram na execução do PROMPT após o diagnóstico. Não há finding residual que exija decisão, reavaliação do PLAN/PROMPT ou nova dívida técnica. Contrato divergente mantém parada obrigatória.

| Gap | Guarda | Call site | Discriminador externo | Veredito |
|---|---|---|---|---|
| 01 | `scripts/check-harness.js:75` | `scripts/check-harness.js:182`; lint:guardas → lint | mutação 01 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 02 | `scripts/check-autoprova.js:22` | `scripts/check-autoprova.js:87`; lint:guardas → lint | mutação 02 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 03 | `scripts/medir-risco-revisao.js:304` | `scripts/medir-risco-revisao.js:161`; lint:guardas → lint | mutação 03 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 04 | `scripts/check-exports-sem-consumidor.js:537` | `scripts/check-exports-sem-consumidor.js:791`; lint:guardas → lint | mutação 04 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 05 | `scripts/check-env-params.js:158` | `scripts/check-env-params.js:237`; lint:guardas → lint | mutação 05 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 06 | `scripts/check-prompt-validacoes.js:157` | `scripts/check-prompt-validacoes.js:306`; lint:docs | mutação 06 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 07 | `scripts/check-console-logger.js:104` | `scripts/check-console-logger.js:140`; lint:guardas → lint | mutação 07 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 08 | `scripts/check-tx-fronteira.js:151` | `scripts/check-tx-fronteira.js:205`; lint:guardas → lint | mutação 08 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 09 | `scripts/check-testables.js:91` | `scripts/check-testables.js:151`; lint:guardas → lint | mutação 09 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 10 | `scripts/gen-openapi.js:58` | `scripts/gen-openapi.js:143`; lint:docs | mutação 10 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 11 | `scripts/check-alias-quotado.js:130` | `scripts/check-alias-quotado.js:173`; lint:guardas → lint | mutação 11 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 12 | `scripts/check-escrita-em-conector.js:88` | `scripts/check-escrita-em-conector.js:131`; lint:guardas → lint | mutação 12 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 13 | `tools/check-i18n.js:316` | `tools/check-i18n.js:494`; check:front → lint | mutação 13 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 14 | `tools/lib/chaves-properties.js:83` | `tools/lib/chaves-properties.js:131`; check-i18n + check-verbos → check:front | mutação 14 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 15 | `tools/check-deps.js:251` | `tools/check-deps.js:127`; check:deps → lint | mutação 15 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 16 | `tools/check-shared.js:220` | `tools/check-shared.js:334`; check:front → lint | mutação 16 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 17 | `tools/check-verbos.js:251` | `tools/check-verbos.js:124`; check:front → lint | mutação 17 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 18 | `tools/test-verbos-runtime.js:175` | `tools/test-verbos-runtime.js:1559`; check:front → lint | mutação 18 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 19 | `tools/check-view-integrity.js:197` | `tools/check-view-integrity.js:0`; check:front → lint | mutação 19 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 20 | `tools/check-ancoras.js:20` | `tools/check-ancoras.js:55`; check:front → lint | mutação 20 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 21 | `tools/check-modelo-sem-leitor.js:28` | `tools/check-modelo-sem-leitor.js:77`; check:front → lint | mutação 21 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 22 | `tools/check-ux.js:82` | `tools/check-ux.js:277`; check:front → lint | mutação 22 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 23 | `tools/check-amd-unused.js:7` | `tools/check-amd-unused.js:42`; check:front → lint | mutação 23 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |
| 24 | `tools/check-membros-sem-uso.js:15` | `tools/check-membros-sem-uso.js:97`; check:front → lint | mutação 24 em `onda5-instrumentos-mutacoes.txt`: baseline 0, mutante 1 | FECHADO |

Call site ausente: rechecados package.json dos dois repositórios, callbacks de main e chamadas da gramática compartilhada. As 24 guardas estão ligadas; nenhuma proteção do inventário ficou sem cadeia. A contagem é por inventário nominal, pois grep da palavra selfTest também encontra auxiliares e comentários.

Hang assíncrono: rechecados o fecho do runner, a autoprova de unref e clearTimeout com motivos independentes, o beforeExit da bancada e a fixação de exitCode ao reprovar caso. As sondas de promessa pendente, caso reprovado e erro assíncrono saem 1; o controle completo executa 236 casos. Nenhum hang residual observado.

Starvation/corrida: rechecado o descarte por versão da seleção do Wizard, incluindo A/B/A; o caso de livro de contribuições foi executado em suíte descoberta. A139 reprova ao decidir pelo contador materializado. Nenhuma alteração de worker ou fila foi introduzida por estas correções instrumentais. A140 altera TERMINAL apenas na suíte e restaura em finally. Nenhuma corrida residual observada no perímetro.

Contrato: as sondas exercitam os leitores reais, exports calculados/spread, status do §6 por coluna e contexto, retorno numérico do comando, SDK sem method literal, id exclusivo de outro app e toast em extensão FE. Todas as mutações externas reprovam e as cópias são restauradas. O índice Git e o CSN são medidos por valores concretos.

B134 usa a MatrixList em cópia com binding de serviço: a fonte atual usa JSON local. A prova distingue o caso OData cobrado pela regra do binding local, e confirma a exceção declarada. B130 representa os escritores sem leitor após a remoção dos caminhos derivados mortos. B103/B105 têm complementos com referência numérica inicialmente correta e deslocamento real de uma linha.

Provas: [inventário](onda5-instrumentos-resultados.json), [mutações dos instrumentos](onda5-instrumentos-mutacoes.txt), [sondas por ID](onda5-sondas-resultados.json), [complementos](onda5-complementos-resultados.json) e [vereditos finais](onda5-final-vereditos.json).

Conferência final de anexos: F-G51 (baixo) corrigiu stdout dos runners, removendo seis avisos novos de console; o lint final mantém 25 avisos anteriores, zero erros e exit 0. Nenhum bloqueador residual.
