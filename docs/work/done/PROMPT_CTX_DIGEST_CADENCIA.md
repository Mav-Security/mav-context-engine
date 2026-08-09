# PROMPT — Cadência de digest por matriz (ADR-0026)

**Ref:** [PLAN_CTX_DIGEST_CADENCIA.md](PLAN_CTX_DIGEST_CADENCIA.md) (fonte da verdade — executa, não re-decide); [ADR-0026](../../architecture/adr/ADR-0026-cadencia-de-digest-por-matriz.md).
**Pré-requisito:** onda de matrizes + cooldown por matriz integrados (verificar na ETAPA 0).
**Resultado:** matriz com `digestEveryMinutes=15` e achado novo é notificada na própria janela enquanto a matriz vizinha (default) permanece em `cadence_not_due`; o job `DIGEST` carrega `matrix_ID` e o executor entrega só aquela matriz; faixa [15,1440] validada com 400; job legado sem matriz continua funcionando; TC-M25..M28 verdes com M-M17..M-M19 discriminantes.

**Status (2026-08-09):** **concluído** — ETAPAS 0–6; 3 portas atravessadas (checklist, 17/17, cadeia de runtime com job por matriz + SENT real). Par arquivado.

**Criticidade:** MEIO-TERMO (política de agendamento; sem máquina de estados nova) — seção de validação profunda dispensada; a cadeia de runtime da ETAPA 5 cobre o caminho crítico.

## Diretivas de Implementação

1. **Consistência de padrão** — `Jobs.matrix` espelha `Jobs.source` (SCAN); a política segue o formato de retorno `{skipped:...}`/`{enqueued:...}` existente.
2. **Zero breaking changes** — exceto o DECIDIDO: `schedule` deixa de enfileirar job sem matriz. Executor mantém o caminho legado (P4). `everyMinutes()` continua exportada (vira o default herdável).
3. **Leitura antes de escrita** — linhas medidas em 2026-08-09.
4. **Validação de premissas externas** — ETAPA 0 bloqueadora (em especial o INSERT da fila — R1).
5. **Findings** — tabela ao final.
6. **Premissas de framework** — nenhuma API nova de framework; associação nullable em entidade existente é padrão provado (`Jobs.source`).
7. **Contrato de retorno de lib externa** — nenhum contrato de lib EXTERNA controla fluxo. Interno: `queue.enqueue` (`srv/lib/job-queue.js:180`) monta INSERT com lista EXPLÍCITA de colunas — conferir se `matrix_ID` precisa entrar (R1); `affectedRows` para linhas afetadas.

## Protocolo de execução

O padrão do PROMPT_GUIDE §10 (sequência com TodoWrite; paradas só pela lista fechada; deploy é do agente; git nunca; RELATÓRIO com as 3 portas).

## ETAPA 0 — Re-validação (bloqueador)

- [ ] `grep -c digestEveryMinutes db/ srv/ -r` → 0; `grep -n "source_ID" srv/lib/job-queue.js` → INSERT/claim atuais (anotar se a lista de colunas é explícita).
- [ ] `grep -n "async function schedule" srv/lib/notify/digest.js` → `:465`; `grep -n "claimableFindings(db, cds, limit)" srv/lib/notify/digest.js` → assinatura atual.
- [ ] `grep -n "cadenceBelowFloor\|cadenceAboveCeiling" srv/lib/errors.js srv/service.js` → erros existentes + guard de Sources como referência.

**Runtime:** n/a (only static).

## ETAPA 1 — Schema

`RuleMatrices.digestEveryMinutes : Integer` (comentário: cadência DESTA matriz; NULL herda o default — ADR-0026) e `Jobs.matrix : Association to RuleMatrices` (comentário espelhando o da `source`). Compile db+srv exit 0; `grep -c "PENDENTE-CONSUMIDOR" db/schema.cds` → 3.

## ETAPA 2 — Política/executor/guard

PLAN §4 na íntegra (schedule por matriz com skip barato global preservado; `claimableFindings(..., { matrixId })`; executor filtrado + caminho legado comentado e datado; guard de faixa no service via `targetsOf`). Se a fila tiver allowlist de colunas: acrescentar `matrix_ID` (R1).

**Validação:** `node --check` nos tocados; `npx cds compile srv --to json` exit 0.

## ETAPA 3 — Provas

TC-M25..M28 (tabela do PLAN §5) em `test-notify-pipeline.js` (25–27) e `test-rule-motor.js` (28); mutações M-M17..M-M19 uma a uma (exit 1 no caso alvo; revert por hash). TC-M25 afirma o `MATRIX_ID` **gravado no job** (R1).

**Validação:** as 2 suítes → 0 failed; `npm test` completo → 17 suítes 0 FAIL.

## ETAPA 4 — Docs

`01_Motor_de_Regras.md` (campo na linha de RuleMatrices + faixa), `03_Classificacao_e_Notificacao.md` §4 (política por matriz + exemplo do RH) e §7 (`DIGEST_EVERY_MINUTES` = default herdável), `.http` (PATCH do campo); master §9/nota + ROTEIRO §4.6 (1 linha cada). Sem env var nova (declarar). Lint verde.

## ETAPA 5 — Deploy + cadeia de runtime (porta 3)

`mbt build` + `cf deploy` (religar hana-free se preciso — runbook §2). Cadeia: (1) matriz de prova `digestEveryMinutes=15` com regra + destinatário + achado NEW; (2) política → SQL: job `DIGEST` com `MATRIX_ID` da prova e **nenhum** da gerenciada (skip `cadence_not_due`/sem achado — log); (3) e-mail SENT com deliveryId real SÓ da matriz de prova; (4) limpeza do resíduo.

## ETAPA 6 — Registries + arquivamento

Sem DT nova esperada; nota de fecho no PLAN + `mv` do par + relink + lint; memória.

## Resumo de Etapas

0 leitura → 1 schema → 2 código → 3 provas → 4 docs → 5 runtime → 6 arquivamento.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| — | — | — | — | — | — |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | — | — | — |
