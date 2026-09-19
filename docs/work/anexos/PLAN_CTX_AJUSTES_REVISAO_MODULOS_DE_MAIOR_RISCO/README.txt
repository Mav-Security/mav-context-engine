Anexos do PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.

OBJETIVO DO PLAN: implementação. Executa os destinos fechados pela revisão
dos módulos de maior risco (docs/work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md,
§5): 94 correções, 62 guardas, 20 normas, 72 declarações e a conferência das
54 DTs, em sete ondas, cada uma com o próprio PROMPT
(PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_<ONDA>). A especificação
de cada item está no PLAN (§4); a revisão é só a fonte da evidência.

O QUE ESTE DIRETÓRIO GUARDA: a linha de base contra a qual cada onda mede
regressão, e a saída real de cada bateria e mutação que as ondas rodarem.
As saídas brutas .txt/.json/.log continuam integrais. A onda 6 publicou
navegação, roster, revisão adversarial e fecho consolidado das ETAPAs 0–12.

  README.txt                           este índice
  onda6-evidencias-ondas-0-a-6.md      navegação por onda, comandos, saídas,
                                       vereditos e comparação de CSN
  onda6-roster-execucao.md             20 normas, 72 declarações e desfecho
                                       das 10 mutações executadas
  onda6-etapa10-publicacao.md          fecho da publicação, armadilha comprovada
                                       e validação documental
  onda6-revisao-adversarial.md         revisão adversarial, conjuntos, CSN e
                                       baterias finais da etapa 11
  onda6-etapa12-fecho.md               inventário de consumidores, registries
                                       e autorização objetiva do arquivamento
  onda6-etapa12-lint-docs.txt          saída final do lint documental após o
                                       arquivamento do PLAN e do PROMPT
  onda6-etapa6-normas.md               sede das normas UI e provas da etapa
  onda6-etapa7-declaracoes.md          35 declarações backend/84 âncoras
  onda6-etapa8-declaracoes.md          31 declarações shell/76 âncoras
  onda6-etapa9-registros.md            6 registros da revisão/24 âncoras
  execucao-estado.txt                  HEAD e `git status --porcelain` dos dois
                                       repositórios no início da onda 0
  linha-de-base-backend-test.txt       saída integral de `NO_COLOR=1 npm test`
                                       (scripts/run-all-tests.js) + `exit=<código>`
  linha-de-base-backend-lint.txt       `npm run lint` do backend + exit
  linha-de-base-backend-lint-docs.txt  `npm run lint:docs` do backend + exit
  linha-de-base-shell-lint.txt         `npm run lint` do shell (eslint, check:ws,
                                       check:deps, check:apps e check:front, que
                                       inclui tools/test-verbos-runtime.js) + exit
  csn-antes.json / csn-antes.sha256    `npx cds compile db/schema.cds --to csn`
                                       antes da primeira edição: a §2 do PLAN
                                       declara "sem schema change" e a última
                                       onda compara byte a byte
