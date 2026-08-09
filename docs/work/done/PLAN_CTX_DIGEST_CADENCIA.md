# PLAN — Cadência de digest por matriz (implementação do ADR-0026)

**TL;DR:** Cada matriz ganha a própria cadência de envio (`digestEveryMinutes`, herdando o default do produto quando nula) e o job `DIGEST` passa a ser POR MATRIZ — a política avalia cada matriz separadamente (job vivo, achados pendentes e cadência **dela**) e uma matriz na janela não bloqueia nem atrasa as outras. Realiza o caso do operador: matriz *RH — acessos críticos* avisando de hora em hora enquanto o resto segue no resumo diário.
**Status:** Executado
> ✅ **EXECUTADO E VALIDADO EM RUNTIME — 2026-08-09** (par: [PROMPT_CTX_DIGEST_CADENCIA](PROMPT_CTX_DIGEST_CADENCIA.md))
>
> **Entregue:** `RuleMatrices.digestEveryMinutes` (faixa [15,1440] validada, NULL herda o default) + job `DIGEST` por matriz (`Jobs.matrix`) com guard de job vivo, achados e cadência POR matriz; executor restrito à matriz do job (caminho legado preservado até a fila drenar). TC-M25..M28 verdes, M-M17..M-M19 discriminantes, 17/17 suítes. **Runtime (us10-001):** o cenário do requisito ao vivo — *RH — acessos críticos* (15 min) e a baseline (default 60), ambas entregues há 30 min e ambas com achado novo → a política enfileirou SÓ para a urgente (`skipped: cadence_not_due` na baseline) e o worker entregou o e-mail real (`outcome=SENT deliveryId=<638b00dd-…@mavhub.com>`).
>
> **Incidente de execução que virou lição:** ao reverter a mutação M-M17 usei `git checkout --` num arquivo com trabalho NÃO commitado — o `digest.js` voltou ao HEAD (pré-matrizes) e corrompeu o working tree; reconstruído por inteiro a partir do contexto e provado por 17/17. Regra registrada: **mutação se reverte por CÓPIA (`cp` + `sha1sum -c`), nunca por git, quando a onda ainda não foi commitada.**

**Dependências:** ADR-0026 (Aceita — a lei deste PLAN) · [ADR-0024](../../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) (notificação por matriz — executado) · [ADR-0016](../../architecture/adr/ADR-0016-job-orchestration-unica.md) (fila única — inalterado) · onda de matrizes arquivada (`done/PROMPT_CTX_MATRIZES.md`).
**Escopo:** Schema (2 campos aditivos) | Política + executor do digest | Guard de validação no service | Testes | Docs de API | Runtime DEV. **Sem** UI (F7 herda com a diretriz de progressividade) e **sem** cadência por regra (rejeitada no ADR).
**Arquivos afetados:**
- `db/schema.cds` — `RuleMatrices.digestEveryMinutes` (Integer, nullable) e `Jobs.matrix` (Association, nullable — padrão da `source` do SCAN); **aditivos** (sem risco de migração HDI — pitfall §4.12 não se aplica)
- `srv/lib/notify/digest.js` — `schedule` por matriz (guard de job vivo POR matriz; cadência efetiva `digestEveryMinutes ?? default`, piso 15; enfileira com `matrix`); `claimableFindings` com filtro opcional de matriz; `executor` processa só a matriz do job (caminho legado sem `matrix` mantido até a fila drenar)
- `srv/service.js` — validação do campo em CREATE/UPDATE de `RuleMatrices` (400 `cadence_below_floor`/`cadence_above_ceiling`; `NULL` aceito); o campo NÃO entra em `MATRIX_SYSTEM_FIELDS` nem no guard de composição (estado operacional do cliente)
- `test/integration/test-notify-pipeline.js`, `test/integration/test-rule-motor.js` — TC-M25..M28 + mutações
- `docs/api/01_Motor_de_Regras.md`, `03_Classificacao_e_Notificacao.md` (§4/§7), `requests/notificacao.http`

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | ADR-0026 é a lei: cadência POR MATRIZ com herança do default; job POR MATRIZ; guard de job vivo POR MATRIZ; kill-switch global do cliente continua a 1ª condição; cadência por regra NÃO existe (composição de matrizes resolve) | `schedule` deixa de ter caminho "tenant inteiro"; `everyMinutes()` vira o DEFAULT herdável |
| P2 | Faixa [15, 1440] com 400 tipado — os MESMOS códigos da cadência de varredura (`cadence_below_floor`/`cadence_above_ceiling`); `NULL` = herda | Guard no service; erro novo NENHUM |
| P3 | Campo é estado operacional do cliente: editável na matriz MAV, preservado pelo sync, fora dos campos de sistema; matriz nasce com `NULL` (default sugerido — progressividade do master §9 na F7) | `pack-sync`/`ensureManagedMatrix` não tocam no campo |
| P4 | Compatibilidade: job `DIGEST` sem `matrix` (em voo no upgrade) mantém o comportamento anterior (agrupa todas); a política nova nunca cria jobs assim — código legado removível quando a frota drenar | Branch datado no executor, com comentário |
| P5 | A cadência é medida pela última `Notification` **entregue** (`SENT`/`ACCEPTED_NO_ID`) **daquela matriz** (`Notifications.matrix_ID` já existe desde o ADR-0024) | Sem coluna nova de "última execução" |

## 1. Contexto

`digest-schedule` hoje (`srv/lib/notify/digest.js:465-507`): kill-switch → job vivo GLOBAL → regra notificável → achado claimable → cadência GLOBAL (última Notification de qualquer matriz) → 1 job por tenant. O executor agrupa por matriz na entrega (ADR-0024), mas o relógio é um só: a matriz urgente espera o resumo diário do resto. **Objetivo verificável:** matriz A com `digestEveryMinutes=15` e matriz B herdando o default — achado novo em A dentro da janela de B → job enfileirado SÓ para A, e-mail entregue SÓ para A, B intacta (skip `cadence_not_due` POR matriz); validação de faixa provada por 400; job legado sem `matrix` continua funcionando.

## 2. Modelo de dados

| Recurso | Estado | Verificação |
|---|---|---|
| `RuleMatrices.digestEveryMinutes` (Integer, nullable) | **NOVO (criado neste PLAN)** | `grep -c digestEveryMinutes db/schema.cds` → 0 hoje |
| `Jobs.matrix` (Association to RuleMatrices, nullable) | **NOVO (criado neste PLAN)** | `grep -n "entity Jobs" -A6 db/schema.cds` → só `source` hoje |
| `Notifications.matrix`, fila F3, demais | **Existentes — intocados** | — |

Ambos aditivos e nullable — upgrade de frota sem migração de dados (pitfall §4.12 não se aplica).

## 3. Arquitetura — decisões

Fechadas no ADR-0026 (dois pontos de reforço): **(a)** o skip barato de "nenhuma regra notificável" continua GLOBAL (1 consulta) antes do laço por matriz — tenant sem nada notificável não paga N consultas; **(b)** o `enqueue` por matriz reusa a fila única sem tocar na lib (`Jobs.matrix` viaja no INSERT como `source` já viaja para o SCAN). **Tabela de corrida — sem corrida nova:** o guard de job vivo por matriz tem a mesma janela benigna do global (política single-flight por tenant no `policyTick`; duas políticas concorrentes não existem — `instances: 1` do worker); o claim set-based continua o mesmo.

## 4. Implementação

- `digest.js`: `effectiveEveryMinutes(matrix)` = `max(15, matrix.digestEveryMinutes ?? everyMinutes())`; `schedule`: kill-switch → skip barato global → para cada matriz com regra notificável: job vivo dela? → achado claimable dela (`claimableFindings(db, cds, 1, { matrixId })`)? → última entrega dela × cadência efetiva → `enqueue({ kind:'DIGEST', matrix: m.ID, scheduledAt })`; retorno `{ enqueued: [...], skipped: {...} }` (a política loga por matriz). `claimableFindings(db, cds, limit, { matrixId? })` — com `matrixId`, só aquela; sem, comportamento atual (usado pelo executor legado). `executor`: `job.matrix_ID` presente → candidatos SÓ da matriz (1 grupo); ausente → caminho atual (P4).
- `service.js`: validação de faixa em CREATE/UPDATE (o `targetsOf` já resolve os alvos do UPDATE); demais guards inalterados.
- `queue.enqueue`: conferir que aceita/persiste `matrix` (mesma via do `source`) — se a lib fizer allowlist de colunas, acrescentar `matrix_ID` ao INSERT (`job-queue.js:180`).

## 5. Testes

| # | Cenário | Esperado |
|---|---|---|
| TC-M25 | Cadência independente (o caso do operador) | A (`15`) com achado novo + B (default) recém-entregue → `schedule` enfileira SÓ para A (job com `matrix_ID=A`); B skip `cadence_not_due` |
| TC-M26 | Guard de job vivo POR matriz | job DIGEST vivo de A → A skip `digest_job_alive`, B enfileira normalmente |
| TC-M27 | Executor por matriz + legado | job com `matrix_ID=A` entrega SÓ A (achados de B seguem NEW); job SEM matriz entrega A e B (compat P4) |
| TC-M28 | Validação da faixa | `digestEveryMinutes: 10` → 400 `cadence_below_floor`; `2000` → 400 `cadence_above_ceiling`; `NULL`/ausente → aceito; `60` → aceito |

Mutações: M-M17 (política ignorar `digestEveryMinutes` e usar só o global) → TC-M25; M-M18 (guard de job vivo voltar a ser global) → TC-M26; M-M19 (executor com matriz reivindicar de todas) → TC-M27. **Cadeia de runtime (porta 3, DEV us10-001):** matriz gerenciada (default) + matriz de prova `digestEveryMinutes=15`; SQL prova job com `MATRIX_ID`, e-mail SENT com deliveryId real só da matriz na janela, e o log da política com o skip da outra.

## 6. Riscos

| # | Risco | Mitigação |
|---|---|---|
| R1 | `queue.enqueue` não persistir a coluna nova → job nasce sem matriz e cai no caminho legado silenciosamente | ETAPA 0 verifica o INSERT da lib; TC-M25 afirma `matrix_ID` NO JOB gravado |
| R2 | Matriz de cadência curta com SMTP degradado acumular retries | Mecânica de retry/backoff da fila é a mesma; o guard por matriz impede empilhamento (1 job vivo por matriz) |

## 7. Checklist

- [ ] `grep -n digestEveryMinutes db/schema.cds srv/lib/notify/digest.js srv/service.js` → campo + cadência efetiva + guard · `npx cds compile db --to sql` exit 0
- [ ] Guarda E call site (mutações provadas): cadência por matriz `digest.js:<linha>` E TC-M25; guard por matriz `digest.js:<linha>` E TC-M26; executor filtrado `digest.js:<linha>` E TC-M27; faixa `service.js:<linha>` E TC-M28
- [ ] `npm test` → 17 suítes 0 FAIL · lint verde · docs de API + `.http` emendados · runtime us10-001 com outputs colados

## 8. Ordem de execução

| Etapa | Tarefa |
|---|---|
| 0 | Re-validação (âncoras + INSERT da fila) |
| 1 | Schema (2 campos) + compile |
| 2 | `digest.js` (schedule/claimable/executor) + guard no `service.js` |
| 3 | TC-M25..M28 + mutações M-M17..M-M19 |
| 4 | Docs de API + `.http` + master/ROTEIRO (1 linha cada) |
| 5 | Suíte + build + deploy + cadeia de runtime |
| 6 | Registries + arquivamento do par |

Estimativa: ~250–350 linhas (código+teste) — dentro do alvo.

**§9 Frontend — não se aplica:** sem app UI5; a F7 expõe o campo sob a diretriz de progressividade (master §9).
