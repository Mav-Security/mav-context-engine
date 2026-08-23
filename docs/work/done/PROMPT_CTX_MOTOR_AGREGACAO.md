# PROMPT — Motor M3: agregação por janela com estado persistido (ADR-0035)

**Ref:** [PLAN_CTX_MOTOR_AGREGACAO.md](PLAN_CTX_MOTOR_AGREGACAO.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); [ADR-0035](../../architecture/adr/ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md) · [ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) r.4 · [ADR-0034](../../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md); implementação de referência: fonte da cópia `sentinel/srv/lib/aggregate-matcher.js` (123 linhas, leitura NUNCA require) + o padrão de flush `sentinel/srv/lib/aggregate-store.js:114-189`; molde de integração `test/integration/test-rule-motor.js`.
**Pré-requisito:** M1 e M2 executados e integrados ([done/PROMPT_CTX_MOTOR_DSL.md](PROMPT_CTX_MOTOR_DSL.md), [done/PROMPT_CTX_MOTOR_VOCABULARIO.md](PROMPT_CTX_MOTOR_VOCABULARIO.md)) — verificado na ETAPA 0.
**Resultado:** regra `{when, aggregate:{window:'10m', groupBy:['principalRef'], metric:'count', threshold:{op:'gte', value:3}}}` publicada em matriz ativa; 3+2 eventos semeados (2 grupos, mesma janela) → `classifyPending` real produz **1 Finding** apontando o evento-gatilho; **SQL bruto** mostra `count=3, fired=true` e `count=2, fired=false` em `MAV_CONTEXT_AGGREGATESTATES`; re-execução → **0 Findings novos**; escrita de bloco inválido → 400 nomeando o campo (`aggregate.threshold.op` etc.); `dryRunRule` simula sem persistir; `npm test` = baseline 49 + 2 novas, 0 fail; 5 mutações M-AGG discriminam com revert por hash.

**Criticidade:** entrega toca **persistência transacional + máquina de contagem com corrida** — a seção `ATALHO DE VALIDAÇÃO PROFUNDA` permanece ao final.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; referências estruturais: PK composta sem surrogate = `CooldownStates` (`db/schema.cds:571-582`); INSERT-or-UPDATE com UNIQUE engolida = `classifier.js:351-354`; escrita condicional com vencedor por linhas afetadas = claim da fila (`srv/lib/job-queue.js:106-108`).
2. **Zero breaking changes** — event-rules, cooldown, `firstMatchWins`, dedupe de Findings e o contrato do `dryRunRule` v1/árvore preservados; matriz sem regra aggregate não muda de comportamento em NADA (TC-AGG-11).
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em 2026-08-21; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, módulo `require()`ado ou recurso citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — API de framework (CAP/OData/UI5) prescrita fora do padrão já provado no repo exige smoke descartável ou link de evidência antes de entrar em caminho de produção.
7. **Contrato de retorno de lib externa** — o contrato de DML do repo: `db.run(UPDATE ...)` NÃO devolve linhas — devolve `{changes}` (SQLite) ou `{rowCount}`/número (HANA). O decisor do fire-once é `const afetadas = r?.changes ?? r?.rowCount ?? (typeof r === 'number' ? r : 0)` — **nunca** `RETURNING` (descartado pelo adapter; memória do repo `sentinel-raw-sql-return-contract`). Colunas de SQL cru voltam em MINÚSCULAS no HANA via tenant tx com modelo linkado, MAIÚSCULAS sem modelo — probes qualificam.
8. **Cópia adaptada com fonte citada, nunca import** — pertencimento de janela, chave de grupo, semântica de count/distinct e tetos de cardinalidade copiados de `sentinel/srv/lib/aggregate-matcher.js`; adaptações SÓ as do PLAN P3 (threshold.op estrito na escrita; `when` obrigatório; sem fallback de relógio; decisão de fire movida para o flush). `grep -rn "require.*sentinel" srv/ test/` → **0** permanece invariante.
9. **A decisão de disparo vive no BANCO** — nenhum caminho pode inserir Finding de agregação sem ter vencido o `UPDATE ... WHERE fired = false` (P5). Cache em memória é otimização de leitura do lote, jamais árbitro.
10. **`classifiedAt` só DEPOIS do flush** — o evento é marcado classificado somente após o estado da sua janela estar persistido (PLAN §3.1); inverter a ordem cria subcontagem permanente em falha (pior que a recontagem rara declarada em R2).

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada** — validação runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador. Ambiente genuinamente indisponível (sem login/credencial/dados) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador — nunca "smoke pendente — checks listados"; o par não é arquivado com ela aberta.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

O produto não tem agregação (`grep -i aggregate srv/` → 0) e o perigo é ativo: um snapshot `{when, aggregate}` publicado HOJE é aceito pelo `compile()` como árvore comum — o bloco é ignorado e a regra alarma POR EVENTO. O classificador é batch particionado (lotes de 500, 4 chamadores possíveis para a mesma fonte), exatamente o cenário em que o estado em memória da referência falha por desenho. Esta entrega materializa a ADR-0035: matcher puro por cópia adaptada, estado em `AggregateStates` (matriz na chave — P6), fire-once por escrita condicional, disparo virando Finding normal com gatilho, validação do bloco na escrita e dry-run efêmero. Desenho por arquivo, corrida e cadeia: PLAN §3–§5.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-08-21. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisitos M1+M2 integrados

```bash
grep -n "def.when !== undefined" srv/lib/rule-evaluator.js          # → :418 (branch de modos a estender)
grep -n "function catalogFields" srv/lib/rule-attributes.js          # → :40 (validação de groupBy)
grep -n "const DEFAULT_BATCH" srv/lib/classifier.js                  # → :49
git log --oneline -1 -- srv/lib/classifier.js
git diff HEAD -- srv/lib/rule-evaluator.js srv/lib/classifier.js | grep -q . && echo "WORKING TREE DIVERGE DE HEAD"
```

- (1) não casa → **ABORTAR**. Diverge de HEAD → warning + finding (fluxo do operador).

### 0.2 Ancoragem no alvo

- [ ] `grep -c "aggregate" srv/ -ri` → **0** (nada do modo existe); `grep -c "AggregateStates" db/ srv/ -r` → **0** (entidade nova).
- [ ] `grep -n "entity CooldownStates" db/schema.cds` → `:571` (molde de PK composta); `grep -n "RETENTION_EXEMPT" srv/lib/retention.js` → `:134` (mapa a editar).
- [ ] `grep -n "isUniqueViolation" srv/lib/classifier.js` → `:351` (padrão de UNIQUE engolida); `grep -n "classifiedAt: null" srv/lib/classifier.js` → `:326` e `:388` (pontos do laço).
- [ ] Fonte da cópia legível: `wc -l ../sentinel/srv/lib/aggregate-matcher.js` → 123; `sed -n '100,113p'` → decisão de threshold + `state.fired`; `sed -n '150,170p' ../sentinel/srv/lib/aggregate-store.js` → o UPSERT `WHERE fired = false` + vencedor por linhas afetadas.
- [ ] **Medição R5 (bloqueadora se ≠ 0):** nenhum snapshot publicado no repositório de conteúdo contém aggregate — `grep -rn "aggregate" srv/packs/*.json` → **0**; no DEV (probe SQL na ETAPA 8): `SELECT COUNT(*) FROM MAV_CONTEXT_RULEVERSIONS WHERE DEFINITION LIKE '%aggregate%'` → **0** esperado (≠ 0 → PARADA: existe conteúdo que muda de comportamento com a entrega).
- [ ] Re-medição P7: as 4 regras aggregate portáveis do corpus (`AUTH_CLIENT_AUTH_FAILED_BURST_AUDITLOG`, `MASS_ROLE_REVOKE_AUDITLOG`, `MASS_SUBACCOUNT_DELETE_PROD_AUDITLOG`, `MASS_USER_DELETE_AUDITLOG` em `../sentinel/scripts/seed/rules-baseline.jsonl`) usam SÓ campos com equivalente no catálogo M2 (`node -e` cruzando com `catalogFields()`).
- [ ] `npm test 2>&1 | tail -3` → baseline **49 suítes, 0 fail** anotado.

**Runtime:** n/a (only static) — etapa de leitura/verificação.

---

## ETAPA 1 — Entidade `AggregateStates` + retenção (Complexidade: Baixa)

**Arquivos:** `db/schema.cds`, `srv/lib/retention.js`

PLAN §2/§4.1: entidade após `CooldownStates`, com o doc-comment do PLAN; `RETENTION_EXEMPT` ganha a entrada com a justificativa (≥ 20 chars — o teste cobra). **Não expor em `srv/service.cds`.**

### Validação da Etapa 1

**Estática:** `npx cds compile db/ --to sql | grep -c "AGGREGATESTATES"` → ≥1 (DDL existe); `node test/lib/test-retention-coverage.js` → 0 fail (TC-RET-1a satisfeita pela entrada EXEMPT).
**Runtime:** n/a (only static) — o call site do expurgo chega na ETAPA 4; a entidade sem consumidor ainda não tem caminho observável.

---

## ETAPA 2 — `srv/lib/aggregate-matcher.js` (Complexidade: Média)

**Arquivos:** `srv/lib/aggregate-matcher.js` (NOVO)

PLAN §3.3/§4.2 — módulo PURO (sem `@sap/cds`), cópia adaptada com header citando a fonte e as adaptações do P3. Exports: `janelaDe(occurredAtMs, windowMs)` (= `Math.floor(ts/win)*win` — aritmética idêntica à origem), `parseWindow('10m'|'2h')` → ms com `WINDOW_RE = /^(\d+)(m|h)$/` e teto `MAX_WINDOW_MINUTES = 1440`, `chaveDoGrupo(normalized, groupBy)` (sha256 dos valores na ordem; ausente = `''`), `aplicar(estado, normalized, aggregate)` → muta o estado do grupo (`count`/`distinctSet` com `DISTINCT_WARN = 10_000` e `DISTINCT_HARD_CAP = 1_000_000`) e devolve `{ cruzou }` SEM decidir disparo, `cruzaThreshold(valor, {op, value})` (`gte|gt|eq` — SEM default de op).

### Validação da Etapa 2

**Estática:** `node --check srv/lib/aggregate-matcher.js`; `grep -rn "require.*sentinel" srv/` → 0; `grep -n "new Date()" srv/lib/aggregate-matcher.js` → **0** (sem relógio — P3).
**Runtime:** `node -e` — borda de janela (10:09:59.999 vs 10:10:00.000 em janela 10m → janelas distintas); `eq 3` cruza exatamente no 3º; distinct com 2 valores não cruza `gte 3`.

---

## ETAPA 3 — `assertAggregateShape` + terceiro modo no `compile()` (Complexidade: Média)

**Arquivos:** `srv/lib/rule-evaluator.js`, `srv/service.js`, `srv/lib/pack-sync.js`

PLAN §3.4/§4.3: novo branch `if (def.aggregate !== undefined)` **ANTES** do branch `when` em `compile()` (`:407-465`); `assertAggregateShape(def, opts)` com as 8 recusas do TC-AGG-3 nomeando o campo (`aggregate.window`, `aggregate.groupBy[i]`, `aggregate.metric`, `aggregate.distinctField`, `aggregate.threshold.op`, `aggregate.threshold.value`, aggregate-sem-when, aggregate+discretas); pertencimento de `groupBy`/`distinctField` ao catálogo via `opts.knownKeys` (call sites do service e do pack-sync passam `catalogFields().map(f=>f.key)`; sem `knownKeys`, só a validação estrutural roda — contrato documentado no JSDoc). Retorno: `{kind:'aggregate', field:null, operator:null, aggregate:normalizado, test:(ev)=>evaluateWhen(when,ev)}`; modos v1/árvore ganham `kind:'event'`.

### Validação da Etapa 3

**Estática:** `grep -n "assertAggregateShape" srv/lib/rule-evaluator.js srv/service.js srv/lib/pack-sync.js` → guarda + 2 call sites com `knownKeys`; `node test/lib/test-rule-evaluator.js && node test/lib/test-rule-dsl.js` → 0 fail SEM editar asserções.
**Runtime:** `node -e`: compile de bloco válido → `kind:'aggregate'` e `test()` respondendo material; os 8 inválidos → `rule_definition_invalid` nomeando o campo; `{when, aggregate}` **não é mais silenciosamente aceito como árvore**.

---

## ETAPA 4 — Integração no `classifyPending` (Complexidade: Alta)

**Arquivos:** `srv/lib/classifier.js`

PLAN §3.1/§3.2/§4.4, na ordem do fluxo: (a) carga dos estados vivos das regras aggregate da fonte (1 SELECT por execução); (b) ramo aggregate no laço (material → `aplicar` no cache; candidato a fire = 1ª travessia com `fired=false` no cache, gatilho anotado); (c) flush por lote ANTES do `classifiedAt`: `UPDATE count = count + :delta`/merge `distinctJson` (INSERT em UNIQUE → re-UPDATE), e por candidato `UPDATE ... SET fired=true WHERE <PK> AND fired=false` com `afetadas = r?.changes ?? r?.rowCount ?? ...` (Diretiva 7) — vencedor INSERT Finding (gatilho, versionNo, criticality efetiva, SUPPRESSED se cooldown; UNIQUE engolida; cooldown arma se notificável); (d) fecho: `DELETE FROM AggregateStates WHERE windowStart < now − 1440min − 60min` (call site do EXEMPT). `stats` ganha `aggregated`/`fires`.

### Validação da Etapa 4

**Estática:** `grep -n "fired = false\|fired: false" srv/lib/classifier.js` → o decisor único; `grep -n "classifiedAt" srv/lib/classifier.js` → a marca segue DEPOIS do flush (Diretiva 10).
**Runtime:** suíte de integração ainda não existe (ETAPA 6) — smoke descartável: `cds.test` mínimo com 1 matriz aggregate, 3 eventos, `classifyPending` → 1 Finding; segunda execução → 0 novos. Colar o output no fecho da etapa.

---

## ETAPA 5 — `dryRunRule` com estado efêmero (Complexidade: Baixa)

**Arquivos:** `srv/service.js`

PLAN §4.5: definition com `aggregate` → simular com Map da chamada (mesmos `janelaDe`/`chaveDoGrupo`/`aplicar`); `matched` = grupos que cruzariam, `sample` = gatilho de cada grupo; nada persiste.

### Validação da Etapa 5

**Estática:** `grep -n "aggregate" srv/service.js` → só no dryRun e na validação de escrita.
**Runtime:** via suíte da ETAPA 6 (TC-AGG-13) — o caminho é exercitado contra o serviço real lá.

---

## ETAPA 6 — Suítes TC-AGG-1..14 + mutações M-AGG-1..5 (Complexidade: Alta)

**Arquivos:** `test/lib/test-aggregate-matcher.js` (NOVO), `test/integration/test-aggregate-flow.js` (NOVO)

Cenários do PLAN §5.1 (contrato 0/42/FAIL; integração no molde `test-rule-motor.js` — `srv.tx` privilegiado, eventos semeados pela camada de banco). Pilares: **TC-AGG-7** (partição de lote SOMA — `batch:2` com 3 eventos), **TC-AGG-8/9** (fire-once atravessa execuções; corrida com exatamente 1 vencedor), **TC-AGG-14** (as 4 regras do corpus como fixtures traduzidas).

| # | Mutação (revert por `git hash-object` conferido) | Caso que TEM de falhar |
|---|---|---|
| M-AGG-1 | remover `AND fired = false` do UPDATE de disparo | TC-AGG-8/9 |
| M-AGG-2 | restaurar fallback silencioso de `threshold.op` → `gte` | TC-AGG-4 |
| M-AGG-3 | âncora da janela no relógio do processo (`Date.now()`) | TC-AGG-1 |
| M-AGG-4 | decidir fire pelo cache em memória (ignorar linhas afetadas) | TC-AGG-9 |
| M-AGG-5 | remover o expurgo do fecho | TC-AGG-12 |

### Validação da Etapa 6

**Estática:** `grep -c "TC-AGG-" test/` → ≥14.
**Runtime:** as 2 suítes novas → 0 fail; vizinhas SEM editar asserções (`test-rule-evaluator`, `test-rule-dsl`, `test-rule-vocabulario`, `test-rule-motor`, `test-retention-coverage`, `test-model-coverage`) → 0 fail; 5 mutações discriminaram (exit 1 no caso alvo) com revert por hash.

---

## ETAPA 7 — Docs de API e requests (Complexidade: Baixa)

**Arquivos:** `docs/api/01_Motor_de_Regras.md`, `docs/api/requests/01_motor_de_regras.http`

PLAN §4.6: seção do modo aggregate (bloco e semânticas; janela fixa com FN de borda DECLARADO; fire-once; interação com cooldown — R6 do PLAN vira nota de doc — e com `firstMatchWins`); `.http`: escrita válida, as 3 recusas mais ilustrativas, dryRun aggregate.

### Validação da Etapa 7

**Estática:** `grep -c "aggregate" docs/api/01_Motor_de_Regras.md` → ≥6; `npm run gen:index && npm run lint:docs` → exit 0.
**Runtime:** n/a (only static) — documentação.

---

## ETAPA 8 — Validação consolidada + DEV (Complexidade: Alta)

**Arquivos:** somente execução.

1. `npm test` → baseline 49 + 2 novas = **51 suítes, 0 fail**; `npm run lint` → 0 erros (baseline 5 warnings).
2. **Deploy DEV** — SCHEMA CHANGE: `mbt build` do caminho sem acento, conferir `resources.tgz` DENTRO do mtar (receita M1 — R1 do PLAN), `cf deploy`.
3. **Cadeia §5.2 do PLAN** no droplet (receita §4.1 do runbook: `.with(impl)` + `cds.emit('served')`), com a medição R5 primeiro (`RULEVERSIONS LIKE '%aggregate%'` → 0) e material limpo ao final: elos 1–6 com os outputs esperados concretos do PLAN.

---

## ETAPA 9 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/*`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN.

> Última etapa, sempre. **Operações git NUNCA são etapa** — exclusivas do operador humano.

- [ ] Varredura: `grep -in "agrega\|aggregate\|burst\|threshold" docs/debt/*.md` — DT pré-existente resolvida → `/close-dt`; DT nova residual → nasce nos DOIS registries no mesmo ato (candidata conhecida: R6 — cooldown por grupo — só se o operador a quiser rastreada).
- [ ] 3 portas + nenhuma `DT-VALIDATION-RUNTIME-PENDING-*` ativa → nota de fecho no PLAN (`Status: Executado`), par para `done/` com ajuste de links, master (estado M3) + ROTEIRO (blockquote da onda do motor) atualizados, `npm run gen:index && npm run lint:docs` → exit 0. Senão: nota de parcial com gatilho.
- [ ] **Se o operador tiver promovido a ADR-0035 a Aceita até aqui**, refletir o índice; se não, deixar Proposta e registrar no relatório — a promoção é ato do operador.
- [ ] RELATÓRIO FINAL (§10.4).

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas + medição R5 (bloqueador) | Baixa | somente leitura |
| 1 | `AggregateStates` + retenção | Baixa | `db/schema.cds`, `retention.js` |
| 2 | Matcher puro (cópia adaptada) | Média | `srv/lib/aggregate-matcher.js` |
| 3 | Validação na escrita + modo no compile | Média | `rule-evaluator.js` + call sites |
| 4 | Integração no classificador (flush + fire-once) | Alta | `srv/lib/classifier.js` |
| 5 | dryRun com estado efêmero | Baixa | `srv/service.js` |
| 6 | TC-AGG-1..14 + M-AGG-1..5 | Alta | 2 suítes novas |
| 7 | Docs de API + requests | Baixa | `docs/api/…` |
| 8 | Consolidada + deploy DEV (schema!) + cadeia §5.2 | Alta | somente execução |
| 9 | Sync de registries + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 (2 e 3 são independentes entre si; 4 depende de 1+2+3; 5 depende de 2+3).

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | Working tree diverge de HEAD (M1/M2 e o fix da DT ainda não commitados pelo operador); fonte da cópia tem 122 linhas, não 123 (contagem sem newline final) | Nenhum — âncoras de conteúdo conferem | Prosseguido com warning, conforme a regra da ETAPA 0.1 |
| F2 | 1 | Info | O `cds compile --to sql` local gera `mav_context_AggregateStates` (case preservado); o grep do PROMPT esperava a forma HANA em maiúsculas | Nenhum — é dialeto do comando, não do modelo | Conferido nos dois dialetos: SQLite e `--to hana` (`COLUMN TABLE mav_context_AggregateStates`), PK composta de 4 colunas |
| F3 | 4 | **Alta** | **O snapshot publicado DESCARTAVA o bloco `aggregate`**: `buildDefinition` (`srv/lib/rule-definition.js`) só propagava `when` da coluna `Rules.definition`. O PLAN não previu — assumiu que a definição chegava inteira ao snapshot | Sem isto a entrega inteira é inerte no caminho real: a regra publicada perde o que a torna de limiar e o classificador a trata como regra de evento — **alarme por evento** (medido no 1º smoke: 5 achados para 5 eventos, `AggregateStates` vazia) | `parseAggregate` novo + `buildDefinition` emite `aggregate` logo após `when`, **só quando existe** (árvore pura mantém o shape de 5 chaves — TC-DSL-12 verde). Smoke pós-fix: 1 achado, gatilho correto, estado com `count=3, fired=true` |
| F7 | 8 | Baixa | No DEV (HANA) o evento-gatilho do achado veio `probe-agg-0` e não `probe-agg-2` — e a **re-execução da cadeia após as correções devolveu `probe-agg-a-2`, o 3º cronológico**, com o mesmo código: a ordem é incidental, exatamente como o finding afirma. o SELECT de pendentes do classificador (`classifier.js:363-366`) **não tem ORDER BY**, então o "N-ésimo evento do grupo" é o N-ésimo na ordem de PROCESSAMENTO, não na cronológica (em SQLite coincidem por acaso da inserção; no HANA não) | Nenhum na detecção: a contagem, o limiar e o disparo único são idênticos — muda apenas QUAL evento da rajada o achado rotula como gatilho | Comportamento **declarado na doc de API** em vez de mudar o SELECT global (ordenar afetaria também as regras de evento e teria custo de índice, fora do escopo deste PLAN). Se a autoria (M4) quiser gatilho cronológico, é decisão dela |
| F6 | 8 | Média | Entidade nova exige decisão TAMBÉM no mapa de integridade referencial (`srv/lib/referential-integrity.js`), não só no de retenção: `TC-GRD-13` falhou nomeando as 2 arestas (`AggregateStates.matrix`, `AggregateStates.rule`). O PLAN previu só o mapa de retenção | Suíte vermelha até a decisão ser registrada — o guard existe justamente para forçá-la | Ambas classificadas como **LIMPA**, com o precedente exato do `CooldownStates`: contador de janela não é histórico, e bloquear a exclusão de uma regra porque ela "está contando" seria absurdo operacional. Suíte 51/51 |
| F5 | 6 | **Alta (de teste)** | **A primeira versão do TC-AGG-9 NÃO discriminava M-AGG-1 nem M-AGG-4** (mutação aplicada → suíte verde): o cache em memória (`antesFired`) barra o segundo disparo ANTES de o `UPDATE ... WHERE fired = false` ser exercitado, então nenhum caso provava que o **banco** é o árbitro — exatamente o invariante que a Diretiva 9 e a ADR-0035 r.5 protegem | Guard de corrida sem teste discriminador é guard não-provado: a proteção contra alarme duplicado entre processos concorrentes ficaria só na intenção | TC-AGG-9 reescrito como **corrida determinística**: um `db` instrumentado deixa a "outra execução" marcar `fired` no instante exato em que o classificador vai disparar, e o caso exige 0 achados (o perdedor não emite) + contagem somada mesmo assim. Com ele, M-AGG-1 e M-AGG-4 falham nominalmente |
| F4 | 4 | Média | O PLAN/PROMPT desenharam "flush por LOTE, antes do `classifiedAt`"; o código marca `classifiedAt` **por evento** (`classifier.js:388`), não por lote | Seguir o texto exigiria mudar a granularidade da marca — mudança de comportamento em event-rules, fora do escopo e mais arriscada | Flush por **evento material** (incremento + disparo condicional imediatos), preservando o invariante que a Diretiva 10 protege: o evento só é marcado depois de seu efeito estar persistido. Janela de recontagem de R2 fica menor (1 evento, não 1 lote) |
| F8 | 6 | **Alta** | **O limiar era decidido por uma parcela em memória.** A primeira versão carregava o contador da janela num `Map` no início da execução e decidia o disparo pelo valor local incrementado. Duas execuções que repartem a mesma janela (2 eventos + 1 evento) enxergavam 2 e 1 — nenhuma alcançava `gte 3`, apesar de o banco somar 3 | **Falso negativo silencioso** no caminho mais comum de produção: rajada repartida entre execuções do scan/ingest nunca alarma, e nada no log denuncia. Contradiz a ADR-0035 r.5 (o banco é o árbitro), que a entrega dizia implementar | Contabilização e decisão passam a ser do **banco**: `UPDATE ... count += 1` → re-`SELECT` do total → `cruzaThreshold(valorAtual, …)` (`srv/lib/classifier.js:541-553` (incremento → releitura → `cruzaThreshold`)). O cache em memória saiu inteiro. Provado por **TC-AGG-15** + mutação **M-AGG-6** |
| F9 | 6 | **Alta** | **O expurgo do fecho usava a idade da JANELA** (`windowStart < cutoff`, cutoff pelo relógio do processo). Evento atrasado — replay de arquivo, backlog de onboarding — cria estado de janela antiga e o **mesmo fecho que o criou o apagava** | O contador voltava a zero a cada execução: a mesma janela **realarma indefinidamente** (achado duplicado por execução) e a rajada nunca é contada por inteiro. Replay e backlog são caminho de primeira classe, não borda | Expurgo por **inatividade do estado** (`lastEventAt < cutoff`, `srv/lib/classifier.js:404` (cutoff) e `:672-678` (o DELETE do fecho)), com `lastEventAt` gravado no instante de **processamento**. Provado por **TC-AGG-16** + mutação **M-AGG-7**; TC-AGG-12 (janela morta some) continua verde, mostrando que o expurgo não foi só desligado. O critério errado veio do **texto da ADR-0035 r.6**, que contradizia a r.3 da própria ADR — corrigido por adendo datado em `## Observações` (o corpo de ADR aceita é inalterável), sem mudar a decisão: quem expurga continua sendo o estágio, muda o sinal de "janela encerrada" |
| F10 | 6 | Média | **`fired = true` era gravado antes de o achado existir, sem compensação.** A marca é necessária (é a arbitragem do disparo único), mas uma falha na inserção do achado deixava a janela marcada como alarmada sem nunca ter alarmado | Janela **queimada para sempre**: o `UPDATE ... WHERE fired = false` recusa toda tentativa futura, então nenhuma execução seguinte consegue emitir o achado daquela rajada. Perda silenciosa de detecção | Achado passa a entrar sob **compensação**: falha não-UNIQUE desfaz o disparo (`UPDATE ... SET fired = false WHERE {…pk, fired: true}`, `srv/lib/classifier.js:640-660` (o `catch` do EVENTO)) e repropaga o erro; violação de UNIQUE **não** compensa (o achado já existe). Provado por **TC-AGG-17** + mutação **M-AGG-8** |
| F11 | 6 | Média (de teste) | Dois defeitos na **fixture** da suíte de integração, ambos capazes de fabricar verde ou vermelho falso: (a) `cenario()` criava matriz **sem `MatrixSources`**, e matriz sem escopo vale para TODAS as fontes (ADR-0024) — as matrizes de um cenário avaliavam os eventos dos seguintes, inflando contagens; (b) o TC-AGG-16 ancorava os instantes em `Date.now()`, e o spread de 150 s ora cabia numa janela de 10 min, ora se partia em duas, conforme a hora em que a suíte rodasse | Contagens infladas (`aggregateFires` é da execução inteira) e um caso que passava ou falhava conforme o relógio — teste não determinístico não prova nada | (a) cada cenário escopa sua matriz na própria fonte (`test/integration/test-aggregate-flow.js:93-96`); (b) instante antigo **alinhado ao início da janela** (`Math.floor(t / 600_000) * 600_000`, `:381-384`); asserções sobre `aggregateFires` global relaxadas para `>= 1`, com o veredito exato vindo dos achados **da regra** |

| F12 | 8 | Média | **A simulação amostra uma fatia arbitrária da base.** `dryRunRule` corta com `limit` **sem `ORDER BY`** (`srv/service.js:1031`). Medido no DEV: base de 667 eventos, `maxEvents: 500` → `matched=0` para uma rajada que existia; a mesma regra sobre a base toda (`evaluated=667`) → `matched=1`; com `windowFrom`/`windowTo` estreitando (`evaluated=5`) → `matched=1` | Pré-existente, mas a agregação a torna **sistemática e sempre para menos**: o grupo precisa estar inteiro na amostra para cruzar o limiar. Quem simula a regra que acabou de escrever vê `matched=0` e culpa a regra. Foi o que deixou o ELO6 do primeiro probe inconclusivo | Fora do escopo do PLAN (mudar a ordenação exige medir o custo do sort em HANA — `Events` não tem índice por `occurredAt`). Registrada como `DT-CTX-DRYRUN-SAMPLE-ORDER-01` nos dois registries, com o número medido, e **declarada na doc de API** para não prometer o que a action não entrega |

| F13 | 6 | **Alta** | **A correção F8 não valia para `distinctCount`.** O ramo `count` incrementa dentro do banco (`+=`), mas o de distintos fazia *read-modify-write* em memória e regravava o **conjunto inteiro**: o que outra execução escreveu entre a leitura e a escrita era apagado (*lost update*), e a releitura que a própria F8 acrescentou media a **própria sobrescrita**. Nenhum teste de integração exercitava a persistência de distintos | Falso negativo silencioso no caminho que a F8 dizia ter fechado: 4 valores distintos contribuídos, 2 sobrevivem, `gte 3` nunca cruza. O contrato certo estava **escrito e não implementado** — `aggregate-matcher.js` prometia "duas execuções concorrentes somam, não sobrescrevem" num acumulador que nada lia | Escrita passa a ser **compare-and-swap** (`UPDATE … WHERE distinctJson = <valor lido>`, relê e refaz ao perder, teto de 5 tentativas — `srv/lib/classifier.js`). Provado por **TC-AGG-20** (execução vizinha grava entre a leitura e a escrita; os valores dela têm de sobreviver) + mutação **M-AGG-11**. O acumulador morto saiu do matcher e o JSDoc passou a descrever o que existe |
| F14 | 6 | **Alta** | **A compensação F10 desfazia o disparo, não a contagem.** O evento-gatilho continua **pendente** quando a gravação do achado falha (a marca de classificado só vem depois), então a retentativa contava o MESMO evento outra vez | Com `threshold.op: eq` — operador de primeira classe — o total pula o valor exato e a janela **nunca mais dispara**: falso negativo permanente **causado pelo próprio mecanismo de compensação**. Com `gte`, o contador fica inflado e a regra "N na janela" alarma com menos de N eventos reais. TC-AGG-17 era cego a isso: nunca olhava o contador | A compensação passa a ser **do evento inteiro** — um `try/catch` por evento desfaz todos os disparos pendentes **e** todas as contribuições já gravadas (`count -= 1`; para distintos, retirada por CAS). Provado por **TC-AGG-19** (regra com `eq 3`) + mutação **M-AGG-9**; TC-AGG-17 ganhou a asserção do contador que lhe faltava |
| F15 | 6 | Média | **O expurgo só alcançava matriz elegível para a fonte varrida** (`matrix_ID IN (…)` + `if (temAgregacao)`). Bastava desativar a matriz, despublicar, desabilitar a regra ou tirar a fonte do escopo para as linhas ficarem fora do alcance de qualquer execução | A entidade é `RETENTION_EXEMPT` — o housekeeper não a toca — então **ninguém** apagaria esse estado: crescimento monotônico sem responsável, exatamente o que a isenção existe para descartar. E `retention.js` + doc de API afirmavam o contrário | DELETE passa a ser só por **inatividade**, sem filtro de matriz e sem depender de a execução ter regra de agregação (`srv/lib/classifier.js`). Provado por **TC-AGG-18** (matriz desativada, varrida por execução de OUTRA fonte) + mutação **M-AGG-10**. Justificativa do `RETENTION_EXEMPT` reescrita para descrever o DELETE real |
| F16 | 6 | **Alta** | **Duas execuções concorrentes contam o MESMO evento duas vezes.** O SELECT de pendentes não reserva o evento e `classifiedAt` só é marcado no fim (decisão deliberada); regra de evento é protegida pela UNIQUE de `Findings`, mas o contador de agregação não tem idempotência por evento. Reproduzido por dois caminhos independentes na revisão | O total do banco — árbitro do limiar pela ADR-0035 r.5 — é **inflável**: com `gte` a matriz alarma com metade dos eventos reais; com `eq` nunca dispara | **NÃO corrigido nesta entrega, por decisão de fronteira:** as duas saídas (reservar o evento × idempotência por evento) têm custos opostos — a primeira inverte a ordem que protege contra perda silenciosa em crash, a segunda cria estado proporcional ao volume que a ADR recusa. Registrado como `DT-CTX-CLASSIFY-EVENT-LEASE-01` (🔴 Alta) com a reprodução e as duas opções; o comentário no código e a doc de API passaram a **declarar a limitação** em vez de prometer o contrário |
| F17 | 6 | Média (de teste) | Três fragilidades nas fixtures achadas pela 2ª revisão: (a) a matriz de TC-AGG-11 era montada à mão **sem `MatrixSources`** e vazava para todos os casos seguintes — as asserções `aggregateFires >= 1` de TC-AGG-15/16 podiam ser satisfeitas por ela; (b) o fixture de janela morta do TC-AGG-12 gravava `lastEventAt == windowStart`, então o caso passava com o critério certo **e** com o que F9 removeu; (c) `TC-AGG-14` foi reusado em duas suítes | Asserção satisfeita por matriz alheia não prova nada, e um caso indiferente ao critério não fixa a correção que diz fixar | (a) `MatrixSources` na matriz de TC-AGG-11; (b) fixture reescrito com **janela recente + estado inativo** (a direção oposta à do TC-AGG-16), e a mutação M-AGG-7 agora derruba TC-AGG-12 **e** TC-AGG-16; (c) caso novo renumerado para **TC-AGG-18** |

| F18 | 8 | **Crítica** | **O compare-and-swap do F13 funcionava em SQLite e quebrava em HANA.** `distinctJson` é `LargeString` → NCLOB, e NCLOB **não é comparável** em predicado: `WHERE distinctJson = <lido>` estoura com `general error: = Cannot compare NCLOB and NCLOB`. A suíte inteira (51/51) passava verde | Toda regra `distinctCount` morreria no **segundo** evento de um grupo em produção — a primeira escrita usa `IS NULL` (que não é comparação) e funciona, então o defeito só aparece com dado real, e sob a aparência de suíte verde. Achado pelo ELO9 da cadeia §5.2 no DEV, não por teste local | Token do CAS trocado de `distinctJson` para **`count`** (inteiro, comparável em qualquer dialeto, movido por todo escritor da linha — inclusive a compensação; para regra de distintos ele É o tamanho do conjunto). Armadilha registrada em `docs/standards/pitfalls.md §3.1b` (§7.5 manda: conhecimento novo vai para o catálogo, não para memória de agente) e **guarda executável nova** `test/lib/test-lob-predicate-guard.js` (**TC-GRD-15**): varre o CSN, junta toda coluna `LargeString` e reprova qualquer uma dentro de um `.where(...)` em `srv/`, nomeando `arquivo:linha`. Discriminação provada (**M-AGG-12**): com o CAS de volta ao LOB, a guarda acusa a linha exata do predicado sobre o LOB (`srv/lib/classifier.js`, dentro de `desfazerContribuicao`, hoje na linha 94) |

| F19 | 8 | Média (de processo) | **Deploy verde publicando código velho.** O `mbt build` falhou (`pre_build` Error 1 — `node_modules` corrompido: `@sap/cds-mtxs` sem `package.json`, `Required CDS models [@sap/cds-mtxs/srv/bootstrap] cannot be resolved`), mas o comando estava encadeado como `mbt build \| tail -N && cf deploy`: em pipeline o `$?` é o do `tail`, sempre 0, então o deploy rodou e publicou o **`.mtar` da build anterior** — `cf deploy` aceita artefato velho sem checar frescor | O DEV ficou com o código anterior ao fix do NCLOB, com deploy "bem-sucedido" ponta a ponta. Só a conferência do binário **no droplet** (`grep` do marcador da correção) revelou — nenhuma saída de build ou deploy denunciava | `npm install` restaurou o `node_modules`, o ciclo foi refeito guardando o exit status **antes** de qualquer pipe (`mbt build > log; MBT=$?`, deploy só com `MBT = 0`) e a conferência do marcador no droplet virou passo fixo antes de rodar a cadeia. Armadilha registrada em `pitfalls.md §4.14` |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-CTX-CLASSIFY-EVENT-LEASE-01 | 6 | O estágio não reserva o evento e o contador de agregação não tem idempotência por evento: duas execuções sobrepostas na mesma fonte contam o mesmo evento duas vezes (reproduzido por 2 caminhos independentes) | 🔴 Alta | As duas saídas conhecidas têm custos opostos e nenhuma é conservadora — reservar o evento inverte a ordem que hoje protege contra perda silenciosa em crash; idempotência por evento cria estado proporcional ao volume, que a ADR-0035 recusa ao fixar teto de cardinalidade. É decisão de arquitetura (provável ADR), não ajuste local: fora do que este PROMPT decide |
| DT-CTX-DRYRUN-SAMPLE-ORDER-01 | 8 | `dryRunRule` amostra sem `ORDER BY`: acima de `maxEvents` a fatia é arbitrária e fragmenta grupos de agregação (medido: 667 eventos, `maxEvents:500` → `matched=0`; base toda → `matched=1`) | 🟠 Média | Corrigir exige decidir a ordenação medindo o custo do sort em HANA sem índice por `occurredAt` — decisão de escopo com custo, não ajuste local. Mitigação já entregue: `windowFrom`/`windowTo` tornam a simulação exata, e a doc de API declara a limitação. Herdeira natural: frente M4 (autoria/simulação na UI) |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO (persistência transacional + corrida de disparo)

### Resumo de mudanças (factual)

- Entidade nova `AggregateStates` no container de cada tenant (PK `matrix, rule, windowStart, groupHash`).
- `compile()` ganhou terceiro modo (`aggregate`) com validação de escrita própria.
- `classifyPending` ganhou carga de estados, ramo de contagem, flush condicional e expurgo no fecho.
- `dryRunRule` simula agregação com estado efêmero.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Tabela | `MAV_CONTEXT_AGGREGATESTATES` | linha por (matriz, regra, janela, grupo) com `count`/`fired` coerentes | `SELECT MATRIX_ID, RULE_ID, WINDOWSTART, COUNT, FIRED FROM MAV_CONTEXT_AGGREGATESTATES ORDER BY WINDOWSTART DESC` |
| UPDATE condicional | fire-once (`classifier.js`, flush) | 1 vencedor por chave; perdedor sem Finding | TC-AGG-9; no DEV: re-executar classificação → Findings estável |
| Finding de agregação | `event_ID` = gatilho | aponta o evento que CRUZOU (não o 1º da janela) | elo 4 da cadeia §5.2 |
| Expurgo | fecho do classifyPending | estado sem atividade (`lastEventAt` < cutoff) some, **qualquer que seja a idade da janela e a matriz dona**; estado ativo fica, mesmo com janela de dias atrás | TC-AGG-12 (janela recente + estado inativo → some), TC-AGG-16 (janela antiga + estado ativo → fica), TC-AGG-18 (matriz desativada → some) + SELECT pós-execução |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| driver de DML (via cds) | `db.run(UPDATE ...)` | `{changes}` (sqlite) / `{rowCount}` ou número (HANA); **nunca rows; RETURNING descartado** | memória do repo `sentinel-raw-sql-return-contract`; conferir no probe com o driver real |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| 2 Findings da mesma janela/grupo | fire-once sem `WHERE fired=false`, ou decisor lendo cache (M-AGG-1/4) |
| threshold nunca cruza com eventos suficientes | partição de lote sem flush/recarga (estado não soma) ou janela ancorada no relógio (M-AGG-3) |
| alarme a cada evento de regra aggregate | branch do compile não interceptou o bloco (voltou ao comportamento pré-entrega) |
| `AggregateStates` crescendo sem teto | expurgo do fecho ausente (M-AGG-5) |
| Finding com gatilho errado (1º evento) | anotação do candidato no ramo do laço |

### Comandos de smoke profundo

```bash
# 1) estado da janela corrente por regra (droplet, tenant tx com modelo linkado)
SELECT COUNT, FIRED, LASTEVENTAT FROM MAV_CONTEXT_AGGREGATESTATES WHERE RULE_ID = '<id>' ORDER BY WINDOWSTART DESC
# 2) fire-once sob repetição: rodar classifyPending 2x e diff de COUNT(*) em FINDINGS
# 3) conteúdo publicado com aggregate (deve ser só o desta entrega)
SELECT RULE_ID, VERSIONNO FROM MAV_CONTEXT_RULEVERSIONS WHERE DEFINITION LIKE '%aggregate%'
```

### Cobertura runtime conhecida

- **Suíte default:** TC-AGG-7/8/9 cobrem partição, fire-once e corrida contra o serviço real (sqlite).
- **Opt-in / E2E:** nenhum — gap declarado: corrida REAL multi-processo só é aproximada (UPDATEs condicionais sequenciais); a arbitragem idêntica no HANA é validada pela cadeia §5.2 elo 5.
- **Smoke manual obrigatório:** cadeia §5.2 completa no DEV (schema change + fire-once entre execuções reais).
