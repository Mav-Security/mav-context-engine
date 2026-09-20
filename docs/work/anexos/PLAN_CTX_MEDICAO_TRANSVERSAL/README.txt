Anexos do PLAN_CTX_MEDICAO_TRANSVERSAL.

OBJETIVO DO PLAN: implementação. Materializa a ADR-0040 (apuração de consumo
nas fronteiras de execução): módulo único srv/lib/metering/, fronteiras de job,
política e canal, dimensão no contador, tarifa 2.0.0 por (métrica, dimensão),
ocupação amostrada e o extrato/ctx-admin com cobrado × incluído. A execução é
o PROMPT_CTX_MEDICAO_TRANSVERSAL; a especificação está no PLAN (§2–§5, §9).

O QUE ESTE DIRETÓRIO GUARDA: as duas medições de contrato da ETAPA 0 (P8), a
linha de base contra a qual a ETAPA 11 mede regressão, e a saída real de cada
bateria, mutação, deploy e elo de cadeia. Enquanto a execução corre os arquivos
são .txt (ignorados por gen-index e lint-doc-links); a última etapa os publica
como .md.

  README.txt                        este índice
  etapa0-system-user.txt            ETAPA 0.4 — probe-medicao-system-user.js no droplet do
                                    mav-ctx-srv (2 execuções: a 1ª com critério E3 estrito
                                    demais; a 2ª = OK: system-user derivado, $metadata 403
                                    = autenticado sem papel)
  etapa0-hdi-chave.txt              ETAPA 0.3 — probe-medicao-hdi-chave.js no droplet do
                                    mav-ctx-mtx contra o container descartável
                                    mav-ctx-probe-hdi (6 execuções; as 5 primeiras falharam
                                    no instrumento; a 6ª = OK: shadow table migration com
                                    dados, PK period,metric,dimension)
  baseline-backend-test.txt         ETAPA 0.5 — `NO_COLOR=1 npm test` + exit (30 suítes
                                    cds.test FAIL por Node 22.12 sem node:sqlite — F2)
  baseline-backend-lint.txt         `npm run lint` + exit (0)
  baseline-backend-lint-docs.txt    `npm run lint:docs` + exit (1: gen-openapi defasado — F4)
  baseline-shell-lint.txt           `npm run lint` do shell + exit (0, regravado depois de
                                    remover os node_modules por app — F3)
  etapa1-6-runtime-enfileirado.txt  as suítes cds.test das ETAPAs 1–6 rodadas depois do Node
                                    24.19 (retention/scan-pipeline/extraction ainda vermelhas
                                    aqui: F13/F14/F15, corrigidas na ETAPA 11)
  etapa5-sonda-succeeded.txt        sonda 5.2 — req.on('succeeded') num before('*') do
                                    MainService: succeeded=2, failed=1 (F16)
  etapa8-mutacoes.txt               ETAPA 8 — 14 mutações (M-MET-1..12, M-CRD-10a/b) pelo
                                    executor com backup e reversão por sha; 14 derrubaram
  etapa10-verbos-runtime.txt        ETAPA 10 — bancada do shell com o caso AV-MET (238 casos)
  etapa10-build.txt                 ETAPA 10 — `npm run build` do shell (check-mbt → mbt →
                                    check-dist), 2ª execução com Node 24 (a 1ª caiu no meio
                                    da troca de Node)
  final-backend-test.txt            ETAPA 11 — `npm test`: 76 suítes, 75 pass, 0 fail, 1 skip
  final-backend-lint.txt            ETAPA 11 — `npm run lint` + exit (0)
  final-backend-lint-docs.txt       ETAPA 11 — `npm run lint:docs` + exit (0)
  final-shell-lint.txt              ETAPA 11 — `npm run lint` do shell + exit (0)
  final-build-backend.txt           ETAPA 11 — `mbt build` do backend (.mtar gerado)
  final-deploy-shell.txt            ETAPA 11 — `cf deploy` do shell no DEV
  final-deploy-backend.txt          ETAPA 11 — `cf deploy` do backend no DEV (HDI do provider
                                    + hook upgrade-all dos tenants)
  final-cadeia.txt                  ETAPA 11 — probe-medicao-runtime.js no droplet do
                                    mav-ctx-srv: renomeação das linhas legadas e elos 1–5
                                    da cadeia §5.2 (E0–E6)
