# PROMPT — Contagem exactly-once: livro de contribuições, travessia e lease por fonte

**Ref:** [PLAN_CTX_MOTOR_CONTAGEM_EXATA.md](PLAN_CTX_MOTOR_CONTAGEM_EXATA.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); [ADR-0036](../../architecture/adr/ADR-0036-contagem-exactly-once-livro-de-contribuicoes.md) (Aceita 2026-08-21); implementação de referência: `srv/lib/classifier.js:466-478` (INSERT-or-exists arbitrado por `isUniqueViolation` dentro da tx aberta — o padrão que o livro replica); doc de API `docs/api/01_Motor_de_Regras.md`.
**Pré-requisito:** M3 executada (par em `docs/work/done/PLAN_CTX_MOTOR_AGREGACAO.md`) — verificar integração na ETAPA 0.
**Resultado:** duas execuções concorrentes de `classifyPending` sobre os mesmos eventos pendentes produzem `AggregateStates.count` igual ao número REAL de eventos, livro com uma linha por evento e **1** achado; falha na gravação do achado é retomada mesmo com `eq` e com evento intercalado (travessia); replay dentro da vida da janela não reconta; `grep -rn "DT-CTX-CLASSIFY-EVENT-LEASE-01" srv/` → 0 e a DT fechada nos registries.

**Categoria de criticidade:** CRÍTICO (persistência transacional + corrida de contagem/disparo) — a seção `ATALHO DE VALIDAÇÃO PROFUNDA` permanece.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; a referência estrutural é `srv/lib/classifier.js:466-478` (INSERT arbitrado) e `:556-563` (escrita condicional + `linhasAfetadas`).
2. **Zero breaking changes** — Assinatura `classifyPending(db, opts)` preservada; `opts.tenant` é NOVO e **opcional** (ausente = sem lease, comportamento atual); wrappers de teste `{ ...db, run }` continuam válidos; dry-run intocado.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. As linhas citadas foram medidas em 2026-08-21; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, tabela, módulo, env var ou recurso citado tem a existência verificada na ETAPA 0 **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — As DUAS premissas fora do padrão provado têm smoke na ETAPA 0 antes do caminho de produção: forma do `count(*)` em CQN nos 2 dialetos e `cds.tx` própria convivendo com a tx do job em SQLite (R5/R7 do PLAN).
7. **Contrato de retorno de lib externa** — decisor de linhas afetadas: `node_modules/@cap-js/sqlite/lib/SQLiteService.js:182-188` — `onSIMPLE` termina em `const { changes } = await ps.run(vals); return this._return_affected(changes)`: DML devolve `{changes}` (HANA: `{rowCount}`/número), **nunca rows**; o veredito de claim/disparo usa o compat `linhasAfetadas` já existente (`classifier.js:74-77`).
8. **A decisão NUNCA consulta o contador materializado** — o total que decide vem do `COUNT` do livro (métrica `count`) ou do tamanho do conjunto (métrica `distinctCount`), com semântica de **travessia** (`gte`/`eq` → `total >= value`; `gt` → `total > value`); igualdade estrita no caminho do livro é o defeito M-EXA-7.
9. **A escrita do display é OBRIGATÓRIA** — `UPDATE count += 1` no estado é o ponto de serialização do grupo (ADR-0036 r.2); removê-la faz a rajada repartida entre transações emudecer (M-EXA-6). Só o VALOR é display.
10. **Contribuição jamais se desfaz** — o livro só cresce e só morre com o estado; a única reversão do desenho é `UPDATE fired=false WHERE fired=true` no catch do evento.
11. **Lease nunca bloqueia correção** — qualquer falha do mecanismo (claim, tenant ausente, timeout) → classificar SEM lease, sem lançar (P6); a exatidão vem do livro, nunca do lease.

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

A M3 entregou a agregação com contagem por incremento + compensação manual; duas revisões adversariais provaram que a concorrência entre os 4 chamadores infla o contador (DT-CTX-CLASSIFY-EVENT-LEASE-01, 🔴). A ADR-0036 decide a correção: livro de contribuições com unicidade `(matriz, regra, evento)` arbitrada pelo banco, decisão por travessia derivada do livro, compensação de contagem abolida, lease por fonte como otimização. O PLAN fixa TODAS as decisões de desenho (§3.1–3.7) — inclusive migração (§3.7), purga em 3 fases re-qualificadas (§3.5) e a tabela de corrida (§3.6). Este PROMPT as executa.

---

## ETAPA 0 — Re-validação de premissas + 2 smokes de framework (Complexidade: Média — bloqueador)

**Arquivos:** somente leitura + scripts descartáveis no scratchpad.

PLAN e PROMPT redigidos em 2026-08-21. Execução >7 dias depois → re-validar todos os greps e abortar/atualizar em divergência.

### 0.1 Pré-requisito (M3) integrado

```bash
grep -n "AGGREGATE_STATES" srv/lib/classifier.js          # ≥ 5 hits (ramo aggregate existe)
git log --oneline -1 -- srv/lib/classifier.js
git diff HEAD -- srv/lib/classifier.js | grep -q . && echo "WORKING TREE DIVERGE DE HEAD"
```

- Working tree divergindo de HEAD (M3 ainda não commitada pelo operador) → **prosseguir com warning** se as âncoras de conteúdo de 0.2 casarem, registrando F1 (mesmo tratamento da M3).

### 0.2 Ancoragem no alvo

- [ ] `grep -n "entity AggregateStates" db/schema.cds` → `:605`± ; `grep -c "entity AggregateContributions\|entity ClassifyLeases" db/schema.cds` → **0** (novas).
- [ ] `grep -n "desfazerContribuicao" srv/lib/classifier.js` → definição presente (`:94`±) — é o que sai.
- [ ] `grep -n "classifiedAt: null" srv/lib/classifier.js` → SELECT de pendentes (`:409`±).
- [ ] `grep -n "veredito = 'repetido'" srv/lib/classifier.js` → presente (`:513`±) — ganha a retomada.
- [ ] `grep -n "DELETE.from(AGGREGATE_STATES)" srv/lib/classifier.js` → fecho atual (`:675`±).
- [ ] `grep -n "tenant" srv/connectors/scan.js srv/connectors/ingest.js srv/connectors/archive.js srv/connectors/watchdog.js | grep -c "classify"` → **0** (opts.tenant é novo nos call sites).
- [ ] `ls db/src/*.hdbindex | wc -l` → **3** (vira 4); `grep -n "strictEqual" test/lib/test-retention-coverage.js | grep 3` → a contagem exata que muda.
- [ ] `grep -n "Observações" docs/architecture/adr/ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md` → seção com o adendo da 0036 (registrado em 2026-08-21).
- [ ] `grep -n "ainda não reserva" docs/api/01_Motor_de_Regras.md` → a limitação que sai (`:218`±).

### 0.3 Smoke A — forma do `count(*)` em CQN nos 2 dialetos (R5)

Script descartável (molde `cds.test` + SQLite; depois o MESMO CQN no probe HANA da ETAPA 9): `SELECT.from('<entidade>').columns('count(*) as total').where({...})` → objeto `[{ total: <n> }]`. Se a forma divergir em qualquer dialeto, PARAR (contrato difere do assumido) e registrar a forma que funcionou nos DOIS antes de codar. **Proibido** o fallback de materializar o grupo (`.length`).

### 0.4 Smoke B — `cds.tx` própria com a tx do job aberta em SQLite (R7)

Script descartável: abrir `cds.tx` A, escrever nela (sem confirmar), e DENTRO dela abrir `cds.tx` B curta gravando noutra tabela. Medir: (a) B conclui rápido → lease vale nos 2 dialetos; (b) busy/stall/timeout → **decisão já tomada no PLAN §3.4**: lease condicionado a dialeto (ativo só em HANA), teste local com SKIP declarado (código 42) e registrar F-finding com a medição.

**Runtime:** os smokes 0.3/0.4 SÃO runtime desta etapa — outputs concretos: forma do CQN que devolve `[{total: 3}]` e veredito (a)/(b) do smoke B.

---

## ETAPA 1 — Schema: livro, lease e índice (Complexidade: Baixa)

**Arquivos:** `db/schema.cds`, `db/src/idx-aggcontrib-window.hdbindex`, `test/lib/test-retention-coverage.js`

Inserir as DUAS entidades do PLAN §2 (blocos CDS completos de lá, comentários incluídos) logo após `AggregateStates`; criar o índice `(MATRIX_ID, RULE_ID, WINDOWSTART, GROUPHASH)` no molde dos 3 `.hdbindex` existentes; inventário do teste ganha a entrada com o predicado e a contagem exata vai 3 → 4.

### Validação da Etapa 1

**Estática:**

- [ ] `npx cds compile db/ --to sql | grep -A4 "AGGREGATECONTRIBUTIONS"` → `PRIMARY KEY` contendo `MATRIX_ID, RULE_ID, EVENT_ID`
- [ ] `npx cds compile db/ --to sql | grep -c "CLASSIFYLEASES"` → ≥1; `ls db/src/idx-aggcontrib-window.hdbindex`
- [ ] `node test/lib/test-retention-coverage.js` → **FALHA nomeando as 2 entidades sem decisão de retenção** (prova de que a guarda enxerga as novas; a decisão entra na ETAPA 2)

**Runtime:** n/a (only static) — entidade sem consumidor ainda; o caminho observável nasce na ETAPA 3.

---

## ETAPA 2 — Decisões de retenção e integridade (Complexidade: Baixa)

**Arquivos:** `srv/lib/retention.js`, `srv/lib/referential-integrity.js`

`RETENTION_EXEMPT`: entrada do livro (nomeando o fecho, o critério das 3 fases — chaves mortas + `recordedAt` + varredura de órfãos — e a condição sobre `RETENTION_EVENTS_DAYS`, PLAN §3.5) e do lease (auto-gerido por `leaseUntil`); atualizar a justificativa de `AggregateStates` ("o fecho apaga estado E livro na mesma passada"). `CHILD_EDGES`: livro `rule_ID`/`matrix_ID` → LIMPA (espelho de `AggregateStates`, `:91/:107`); lease `source_ID` → LIMPA.

### Validação da Etapa 2

**Estática:** `grep -n "AggregateContributions\|ClassifyLeases" srv/lib/retention.js srv/lib/referential-integrity.js` → 2 EXEMPT + 3 arestas.

**Runtime:**

- [ ] `node test/lib/test-retention-coverage.js` → `OK — … nenhum falhou`, exit 0
- [ ] `node test/lib/test-referential-map.js` → exit 0 (arestas novas classificadas; TC-GRD-13d sem fantasma)

---

## ETAPA 3 — Classifier: livro + travessia + reescrita do comentário (Complexidade: Alta)

**Arquivos:** `srv/lib/classifier.js`

PLAN §4.1 (ramo `count`: INSERT arbitrado com `recordedAt` → display obrigatório → `contarLivro` → travessia) e §4.2 (ramo `distinctCount`: merge primeiro, contribuição depois; veredito `repetido` com `fired=false` **não** faz `continue` — segue à decisão). Constante nova `AGGREGATE_CONTRIBUTIONS`. Helper `contarLivro(db, cds, chave)` com a forma medida no smoke 0.3. **Reescrever o bloco `:382-397`** para descrever o mecanismo da ADR-0036 — a menção à DT sai do código.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -n "AGGREGATE_CONTRIBUTIONS" srv/lib/classifier.js` → constante + INSERT + COUNT (guarda E call site)
- [ ] `grep -n "total > alvo\|total >= alvo" srv/lib/classifier.js` → travessia; `grep -c "=== alvo" srv/lib/classifier.js` → 0
- [ ] `grep -rn "DT-CTX-CLASSIFY-EVENT-LEASE-01" srv/` → **0**; `node --check srv/lib/classifier.js`

**Runtime:**

- [ ] `node test/integration/test-aggregate-flow.js` → TC-AGG-7..16/18/20 verdes (17/19 podem quebrar aqui — reescritos na ETAPA 5; anotar o estado exato)

---

## ETAPA 4 — Desmonte da compensação (Complexidade: Média)

**Arquivos:** `srv/lib/classifier.js`

PLAN §4.3: sai `desfazerContribuicao`, arrays `contribuicoes`/`disparosPendentes`, pops `:590/:596`; o catch do evento reduz a desfazer `fired` + rethrow. `DISTINCT_CAS_RETRIES` fica (o CAS do merge continua).

### Validação da Etapa 4

**Estática:** `grep -n "desfazerContribuicao\|contribuicoes.push\|disparosPendentes" srv/lib/classifier.js` → **0**; `grep -n "fired: false" srv/lib/classifier.js` → o desfazer do disparo permanece.

**Runtime:** `node test/integration/test-aggregate-flow.js` → mesmas contagens da ETAPA 3 (o desmonte não muda comportamento verde).

---

## ETAPA 5 — Purga em 3 fases + testes TC-EXA (Complexidade: Alta)

**Arquivos:** `srv/lib/classifier.js`, `test/integration/test-aggregate-flow.js`

Fecho vira as 3 fases re-qualificadas do PLAN §3.5. Testes: TC-EXA-1..7b e 9..10 do PLAN §5.1 + reescrita de TC-AGG-17/19 (asserções da retomada: `count=3` após a falha, não 2) — TC-EXA-8 (lease) entra na ETAPA 6. Mutações M-EXA-1/2/3/4/6/7/8/9 provadas com revert por hash (M-EXA-5 na ETAPA 6).

| # | Mutação (reverter após cada) | Caso que TEM de falhar |
|---|---|---|
| M-EXA-1 | decidir sem inserir contribuição | TC-EXA-1/2 |
| M-EXA-2 | decidir pelo `count` materializado | TC-EXA-3 |
| M-EXA-3 | purga só do estado | TC-EXA-6 |
| M-EXA-4 | duplicata não reavalia (`continue`) | TC-EXA-4 |
| M-EXA-6 | remover a escrita de serialização | TC-EXA-2 (variante 2+1) |
| M-EXA-7 | igualdade estrita no lugar da travessia | TC-EXA-3b |
| M-EXA-8 | restaurar o `continue` do `repetido` | TC-EXA-4b |
| M-EXA-9 | fases do fecho sem re-qualificação | TC-EXA-7b |

### Validação da Etapa 5

**Estática:** `grep -c "TC-EXA-" test/integration/test-aggregate-flow.js` → ≥ 12 casos.

**Runtime:**

- [ ] `node test/integration/test-aggregate-flow.js` → `<N> ok, 0 fail`, exit 0 (anotar N)
- [ ] Cada mutação produz exit 1 apontando o caso esperado; hash do arquivo idêntico após cada revert

---

## ETAPA 6 — Lease por fonte + `opts.tenant` nos 4 call sites (Complexidade: Média)

**Arquivos:** `srv/lib/classifier.js`, `srv/connectors/{scan,ingest,archive,watchdog}.js`, `test/integration/test-aggregate-flow.js`

PLAN §3.4/§4.4: `adquirirLease` em `cds.tx` própria (ou condicionado a dialeto, conforme o smoke 0.4), skip-if-held, renovação por lote com fencing por `holder`, release best-effort; os 4 call sites passam `opts.tenant` do ctx do executor. TC-EXA-8 (a/b/c) + mutação M-EXA-5 (sem expiry → TC-EXA-8b).

### Validação da Etapa 6

**Estática:** `grep -n "adquirirLease" srv/lib/classifier.js` → definição E chamada; `grep -n "tenant" srv/connectors/scan.js srv/connectors/ingest.js srv/connectors/archive.js srv/connectors/watchdog.js` → 4 call sites no `classify`.

**Runtime:** `node test/integration/test-aggregate-flow.js` → TC-EXA-8 verde (ou SKIP 42 declarado se lease ficou HANA-only pelo smoke 0.4 — nunca FAIL); M-EXA-5 discrimina.

---

## ETAPA 7 — Doc de API (Complexidade: Baixa)

**Arquivos:** `docs/api/01_Motor_de_Regras.md`

A limitação declarada (`:218`±, "ainda não reserva…DT-CTX-CLASSIFY-EVENT-LEASE-01") sai; entra o contrato: contagem exactly-once por evento (livro com unicidade), decisão por travessia (nota do `eq`: o disparo ocorre quando o total ATINGE o valor; recuperações que encontrem o total além dele ainda disparam uma vez), e evidência (as contribuições listam os eventos exatos do total; best-effort se `RETENTION_EVENTS_DAYS` < 3 dias). Sem env var nova — sem etapa de registro de parâmetros.

### Validação da Etapa 7

**Estática:** `grep -n "ainda não reserva" docs/api/01_Motor_de_Regras.md` → 0; `grep -n "travessia\|exactly-once" docs/api/01_Motor_de_Regras.md` → ≥1; `npm run lint:docs` → exit 0.

**Runtime:** n/a (only static) — documentação.

---

## ETAPA 8 — Validação consolidada + DEV (Complexidade: Alta)

**Arquivos:** somente execução.

Registrar o baseline do HEAD antes de atribuir falhas a esta entrega.

**Runtime (obrigatória):**

- [ ] `npm test` → **0 fail** (baseline 52 suítes; anotar contagens); `npm run lint` → 0 erros
- [ ] **Build/deploy** — SCHEMA CHANGE: `npm run build` com `[check-build] OK`; `mbt build` do caminho sem acento **guardando o exit status ANTES de qualquer pipe** e `tar -tzf` do `resources.tgz` listando as 2 tabelas novas (pitfalls §4.14); `cf deploy`; conferir o marcador da correção no droplet (`grep -c "AGGREGATE_CONTRIBUTIONS" /home/vcap/app/srv/lib/classifier.js` → ≥1) antes de qualquer probe
- [ ] **Migração (PLAN §3.7)** — por tenant: `SELECT COUNT(*) … WHERE FIRED = false` antes; `DELETE … WHERE FIRED = false`; contagens antes/depois na tabela de findings (elo 7)
- [ ] **Cadeia §5.3 do PLAN no droplet** — os 8 elos com outputs reais: DDL da PK, perdedor não envenena a tx (HANA), concorrência real 2×`cds.tx` (livro=3, achados=1), retomada `eq` com intercalado, purga 3 fases sem órfãos, lease visível entre conexões, migração, evidência por SQL

---

## ETAPA 9 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/ROTEIRO_IMPLEMENTACAO.md`, `docs/work/PLAN_CTX_MASTER.md`, este PROMPT + PLAN.

> Operações git NUNCA são etapa — são exclusivas do operador humano.

### 9.1 Fechamento da `DT-CTX-CLASSIFY-EVENT-LEASE-01` (dança completa do DT_GUIDE §4.2)

- [ ] RESOLVIDA **primeiro**: seção dedicada — a resolução é a TERCEIRA via (livro, não as 2 opções registradas na DT); guarda E call site com `arquivo:linha`; teste discriminador (TC-EXA-2 + M-EXA-1) provado; runtime da cadeia com output real; registrar que a compensação manual citada como "mitigação em vigor" foi REMOVIDA (o texto da DT não pode sobreviver afirmando mecanismo inexistente).
- [ ] CONSOLIDADA e PENDENTES: **REMOVER** (nunca tachar); contagens e índices atualizados (§14 fica com 1 DT — a DRYRUN).
- [ ] Verificar o adendo da ADR-0035 presente (`grep -n "ADR-0036" docs/architecture/adr/ADR-0035-*.md` → ≥1 em Observações).

### 9.2 Emendas de roadmap

- [ ] ROTEIRO: blockquote da frente (após o da M3) — e o marcador M3 ganha nota de que a compensação ali citada foi substituída pelo livro (link para o par novo); master §346: a frente sai de "derivada da DT" para executada.

### 9.3 Arquivamento (somente com as 3 portas atravessadas e sem `DT-VALIDATION-RUNTIME-PENDING` ativa)

- [ ] `mv` do par para `docs/work/done/` + relink (`grep -rln "work/PROMPT_CTX_MOTOR_CONTAGEM_EXATA\|work/PLAN_CTX_MOTOR_CONTAGEM_EXATA" docs/ srv/ test/ | grep -v done` → 0) + nota de fecho no PLAN (`Status: Executado` + blockquote com o que a execução ensinou).
- [ ] `npm run gen:index` e `npm run lint:docs` → exit 0.

### Validação da Etapa 9

- [ ] `grep -r "DT-CTX-CLASSIFY-EVENT-LEASE-01" docs/debt/` → **0**; `grep -c "DT-CTX-CLASSIFY-EVENT-LEASE-01" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥1
- [ ] `ls docs/work/done/PROMPT_CTX_MOTOR_CONTAGEM_EXATA.md docs/work/done/PLAN_CTX_MOTOR_CONTAGEM_EXATA.md` → presentes; ausentes de `docs/work/`

**Runtime:** n/a (only static) — registries e arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação + smokes CQN-count e cds.tx/SQLite (bloqueador) | Média | leitura + scratchpad |
| 1 | Livro + lease + índice no schema | Baixa | `db/schema.cds`, `db/src/`, retention-coverage |
| 2 | Decisões de retenção e integridade | Baixa | `retention.js`, `referential-integrity.js` |
| 3 | Livro + travessia no classifier + comentário | Alta | `classifier.js` |
| 4 | Desmonte da compensação | Média | `classifier.js` |
| 5 | Purga 3 fases + TC-EXA + mutações | Alta | `classifier.js`, suíte |
| 6 | Lease + `opts.tenant` nos 4 call sites | Média | `classifier.js`, 4 connectors |
| 7 | Doc de API | Baixa | `docs/api/01_Motor_de_Regras.md` |
| 8 | Consolidada + deploy DEV + migração + cadeia §5.3 | Alta | somente execução |
| 9 | Sync de registries (fecha a DT) + emendas + arquivamento | Trivial | registries + roadmaps + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 (7 é independente de 5-6; 3-6 são sequenciais no mesmo arquivo).

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | Working tree diverge de HEAD — a M3 (e o par ADR-0036/PLAN/PROMPT) ainda não foram commitados pelo operador | Nenhum: todas as âncoras de conteúdo da ETAPA 0.2 casaram exatamente (`classifier.js:94` `desfazerContribuicao`, `:409` SELECT de pendentes, `:513` veredito `repetido`, `:537` o `continue`, `:676` DELETE do fecho; `db/schema.cds:605` `AggregateStates`; 3 `.hdbindex`) | Prosseguido com warning, conforme a regra da própria ETAPA 0.1 |
| F2 | 0 | **Alta** | **Smoke B (R7) deu veredito (b): `cds.tx` própria aberta DENTRO da tx do job (aberta e suja) TRAVA em SQLite** — medido: `TIMEOUT-5s (5011 ms)` inserindo em outra tabela. É o write-lock de banco inteiro do SQLite, não um erro rápido | Se o lease abrisse `cds.tx` própria incondicionalmente, **toda a suíte de integração travaria** (os testes rodam em SQLite) e o job de produção herdaria o risco em qualquer dialeto com lock global | Decisão do PLAN §3.4 aplicada ao resultado medido: **lease condicionado a dialeto** — ativo somente quando `cds.db.kind === 'hana'`; qualquer outro dialeto segue sem lease (P6 — degradação, nunca erro). Rede de segurança adicional: claim sob `Promise.race` com timeout curto → sem lease. TC-EXA-8 roda com SKIP declarado (código 42) fora do HANA |
| F3 | 0 | Info | Smoke A (R5): **as duas** formas de `count(*)` em CQN funcionam em SQLite — `columns('count(*) as total')` e a forma canônica `{func:'count',args:[{val:1}],as:'total'}`, ambas → `[{"total":3}]` | Nenhum — a premissa do PLAN §4.1 confere | Adotada a forma canônica `{func,args,as}` no helper `contarLivro` (menos sujeita a diferença de parser entre dialetos); confirmação em HANA no elo 3 da cadeia §5.3 |

| F4 | 5 | **Alta (de prova)** | **O script de prova por mutação estava CEGO.** A suíte escreve o sumário e as linhas `FAIL` no **fd 2** (porque `cds.test` captura o `console` — pitfall §6.5) e sai com código 0 quando passa; o script capturava só o `stdout` no caminho de sucesso. Resultado: mutação **sobrevivente** aparecia como `?` / `(nada)`, indistinguível de um crash | Três mutações (M-EXA-2, M-EXA-3, M-EXA-7) foram reportadas como "não discriminou" sem que se soubesse se tinham quebrado a suíte ou passado por ela. Uma prova por mutação que não enxerga o resultado **não prova nada** — é o próprio defeito que ela existe para achar, na ferramenta | `spawnSync` capturando `stdout` **e** `stderr` nos dois caminhos. Com a captura correta, as três apareceram como o que eram: **mutações sobreviventes** — e cada uma virou trabalho real (F5, F6, F7) |
| F5 | 5 | **Alta** | **M-EXA-2 sobreviveu: decidir pelo contador materializado passava em 24/24.** Com o livro arbitrando o incremento, o display e o livro concordam em todos os cenários que a bateria construía — nenhum caso exercitava um display **divergente** do livro, que é exatamente a situação que a ADR-0036 r.2 antecipa (linha legada, resíduo de migração, escritor futuro) | O invariante central da entrega — "a decisão nunca consulta o contador materializado" — estava **sem prova**: trocar `contarLivro` por uma leitura do display não quebrava nada | Caso novo **TC-EXA-2b**: estado plantado com `count: 5` e livro vazio; 1 evento real com `gte 3` → decidir pelo display daria alarme falso (5+1), decidir pelo livro dá 0 achados. M-EXA-2 agora cai nele |
| F6 | 5 | **Alta** | **M-EXA-7 sobreviveu: igualdade estrita passava no TC-EXA-3b original.** O caso semeava o 4º evento e reclassificava, mas o SELECT de pendentes devolve o gatilho antigo **antes** do 4º — a duplicata reavaliava com o total ainda em 3 e `3 === 3` disparava. O caso media a ordem de processamento, não a travessia | A regra de travessia (ADR-0036 r.2), que existe para impedir que uma janela emudeça quando o total passa do alvo, ficava sem discriminador | TC-EXA-3b reescrito **determinístico**: o total chega a 4 com a janela já disparada, o achado é perdido, `fired` é reposto e só então o último evento é reapresentado — `4 === 3` é falso e a igualdade estrita emudeceria a janela. M-EXA-7 agora cai nele |
| F7 | 5 | Média | **M-EXA-3 sobreviveu ao caso previsto (TC-EXA-6) — mas caiu no TC-EXA-7b**, revelando que a fase 2 do fecho não era redundante como a simplificação que tentei parecia mostrar: sem ela, um evento tardio que **revive** a chave ressuscita o livro da era anterior junto com o estado, e a contagem continua de onde parou em vez de recomeçar do zero (contrariando a semântica documentada da janela) | Cheguei a remover a fase 2 por "redundância com a varredura de órfãos" — a suíte reprovou a simplificação na hora, com o caso do revive | Fase 2 restaurada e o comentário do fecho passou a explicar as **três** fases pelo motivo de cada uma (era morta × era nova × resíduo de crash). `recordedAt` documentado no modelo como separador de eras, não só evidência. Mutações re-ancoradas: **M-EXA-3** → TC-EXA-7b; **M-EXA-10** (nova, remove a varredura de órfãos) → TC-EXA-7 |

| F8 | 8 | Média (de probe) | **O ELO6 da primeira passagem media a coisa errada.** Ele lia a linha de lease de outra conexão DEPOIS de a classificação terminar, então observava o valor do *release* (`leaseUntil` em 1970) e não um lease vivo — provava a visibilidade entre conexões, mas não o **skip**, que é a razão de o lease existir | Um elo que não mede o comportamento que justifica o mecanismo é elo decorativo: o lease poderia estar inerte em produção e o elo continuaria "verde" | Elo refeito como probe próprio: duas execuções **paralelas** com `tenant`, mais uma terceira conexão espiando durante a classificação. Resultado no DEV: `dialeto=hana`; execução A classificou e **B foi pulada** (`skippedByLease=true`) — exclusão mútua ATIVA; lease vivo lido de outra conexão com `leaseUntil=2026-08-22T09:56:43 (FUTURO)`; após o fecho, `leaseUntil` no passado (fonte liberada) |
| F9 | 8 | Info | **O ELO8 listou 9 eventos onde a leitura ingênua esperaria 3.** Todas as matrizes do probe ficam escopadas na MESMA fonte do tenant, então a regra do elo de concorrência seguiu contando os eventos semeados pelos elos seguintes do próprio probe | Nenhum — a evidência está correta (são de fato os eventos que compuseram o total daquela regra); o número só não é o da rajada isolada | Artefato de fixture registrado, não corrigido: isolar exigiria uma fonte por elo, e o que o elo prova (o livro devolve a lista exata dos eventos do total) já está provado. A contagem por rajada isolada é medida no ELO3 (`livro=3`) |

| F10 | pós-execução | **Alta** | **A fronteira de eras do expurgo cortava o lado errado.** `recordedAt` era o `cds_now` **congelado no início da execução**, não o instante da escrita; o fecho compara `recordedAt` com o `inicioDoFecho` dele. Execução que **começou antes** do purgador gravava contribuições com carimbo velho — mesmo escritas depois — e a fase 2 as apagava como "era velha", enquanto a fase 1 poupava o estado (com `lastEventAt` fresco) | **Estado vivo com livro VAZIO** — as duas violações que a entrega existe para eliminar, ao mesmo tempo: reproduzido pelo cético, 3 eventos reais com `gte 3` não alarmavam (livro=2, achados=0) e o evento reapresentado contava de novo (count 1→2). Exclusivo do caminho HANA: a sobreposição não é executável em SQLite | `recordedAt` passou a ser medido **no instante da escrita** (`srv/lib/classifier.js`, `registrarContribuicao`) — carimbo tardio + corte cedo é o par seguro. Caso novo **TC-EXA-7c** (revive por job que começou 60 s antes do purgador, com o classifier REAL) + mutação **M-EXA-11** (voltar ao carimbo congelado), que o derruba |
| F11 | pós-execução | Média | **Divergência PLAN×código: a renovação de lease não existia.** O PLAN §3.4 e a tabela de corrida prometiam "claim/renovação/release" com fencing por `holder`; a entrega tinha só claim e release. Execução mais longa que `LEASE_MS` (2 min) perdia a fonte no meio | Não afeta a contagem (a exatidão é do livro), mas devolve o trabalho duplicado que o lease existe para evitar — justamente no lote grande, quando ele mais importa | `renovarLease` implementada com fencing (`WHERE source_ID = ? AND holder = ?`) e chamada **por lote** no laço; perder a posse não aborta nada, só para de renovar |
| F12 | pós-execução | Média (de teste) | **O TC-EXA-7c nasceu tautológico e a mutação o denunciou.** A 1ª versão semeava o evento tardio ANTES do purgador — que o consumia no próprio laço e criava a contribuição com o carimbo DELE; o caso media a fronteira errada e M-EXA-11 passava com 27/27. A 2ª versão dava ao purgador um `now` futuro, cenário impossível no produto | Caso que não cai com o defeito reintroduzido não prova nada — o mesmo padrão que já havia derrubado a 1ª versão do TC-AGG-9 e do TC-EXA-3b | Fixture corrigida: o evento tardio é semeado **dentro do wrapper**, entre as fases do fecho, e quem o processa é o job "velho". Com isso M-EXA-11 derruba TC-EXA-7c (26 ok, 1 fail) e a reversão por hash confere |
| F13 | pós-execução | Info | **A revisão adversarial foi PARCIAL: 8 dos 15 agentes morreram com erro de API** (`ENOTFOUND`). Caiu a lente inteira de *corretude do ramo de contagem/decisão* e 6 dos 10 céticos | As 2 alegações que chegaram a julgamento foram confirmadas (F10, F11); **11 alegações de outras lentes ficaram sem verificação cética** — entre elas o custo O(grupos do tenant) da fase 3 por execução, a precisão das âncoras da RESOLVIDA §19 e a checagem de tautologia do TC-EXA-7b | Registrado como cobertura declarada, não como veredito limpo. Re-rodar a revisão é decisão do operador; a suíte, os lints e a cadeia de runtime seguem verdes |

| F14 | pós-execução (rodada 2) | **Alta** | **A fase 3 do fecho apagava o livro de janela VIVA.** As fases 1 e 2 re-qualificam dentro do statement; a fase 3 lia os estados **antes** do livro e deletava sem re-qualificar. Chave revivida entre as duas leituras era julgada por foto obsoleta e tinha o livro inteiro apagado — e as leituras não filtram por fonte, então o fecho de qualquer execução podia atropelar a contagem de outra | Reproduzido ponta a ponta pelo cético: `AggregateStates.count=3` (display) com livro=2 e **achados=0** — o operador vê o contador confirmando a rajada e nenhum alarme. Falso negativo silencioso, o pior modo de falha do motor | Ordem das leituras **invertida** (livro primeiro, estados depois: chave revivida no intervalo aparece em `vivas` e é poupada) **e** DELETE re-qualificado por `recordedAt < inicioDoFecho`. Caso novo **TC-EXA-7d** + mutação **M-EXA-12**. Honestidade da prova: cada metade da correção sozinha já fecha a janela testada — só o defeito **completo** derruba o caso; mantidas as duas como defesa em profundidade em caminho crítico |
| F15 | pós-execução (rodada 2) | **Alta** | **A fase 2 apagava o livro de quem SOBREVIVEU à fase 1.** O fecho lia a lista de chaves mortas, apagava os estados num DELETE por predicado e depois iterava **a lista** para apagar o livro. Quem revivesse a chave no intervalo sobrevivia à fase 1 (predicado re-qualificado) mas continuava na foto — e perdia o livro. O PLAN §3.5 prescrevia exatamente o contrário: "`linhasAfetadas` diz quais chaves morreram de fato" | Mesmo estado proibido do F14, por outra corrida: estado vivo com livro vazio ⇒ falso negativo **e** recontagem | Fases 1 e 2 passaram a andar **chave a chave**, com o DELETE do estado re-qualificado e o livro apagado somente quando `linhasAfetadas === 1` — o banco é quem diz o que morreu. Caso novo **TC-EXA-7e** + mutação **M-EXA-13** |
| F16 | pós-execução (rodada 2) | **Alta (de custo)** | **A varredura de órfãos custava O(livro inteiro) em toda execução — inclusive classificando zero eventos.** O PLAN declarava "custo controlado, correlaciona pelo índice", mas a implementação virou duas leituras sem filtro (`SELECT.distinct` do livro + todos os estados). Medido pelo cético: ~280 ms por execução com ~100 mil contribuições, pagos por todo job SCAN, INGEST, replay e por cada fonte silenciosa do watchdog | O custo declarado no PLAN era de outra implementação — o texto prometia o que o código não fazia | Varredura passou a rodar **só quando alguma janela morreu nesta execução** (`n > 0`), que é quando órfão pode nascer. Consequência declarada no ponto do código: órfão de crash é curado na próxima execução em que alguma janela morrer — garantia **eventual**, não imediata; ele não produz alarme falso nem emudece janela viva, só ocupa espaço. Os casos TC-EXA-7/7d ganharam o gatilho explícito |
| F17 | pós-execução (rodada 2) | Média | **A renovação de lote que entrou como correção do F11 estava DEPOIS do `break`** — no caso comum (menos de 500 pendentes) o laço saía antes e a renovação **nunca rodava**. Achado da própria revisão sobre a correção anterior | O lease expirava no meio da execução longa e o trabalho duplicado voltava justamente no volume alto — o oposto do que a correção pretendia | Renovação movida para **antes** do `break`, com o motivo escrito no ponto |
| F18 | pós-execução (rodada 2) | Média | **As âncoras `arquivo:linha` da §19 da RESOLVIDA estavam todas erradas** — o arquivo evoluiu com as correções F10/F11 e as citações ficaram apontando para outro código | Entrada de fechamento que "basta sozinha" deixa de bastar quando aponta para o lugar errado | 3 âncoras corrigidas (`:215`, `:255`, `:730`, `:851`) e **nota datada** acrescentada à §19 registrando as duas ondas de revisão posteriores ao fechamento |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | *(preencher durante a execução)* | — | — |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO (persistência transacional + corrida de contagem/disparo)

### Resumo de mudanças (factual)

- Entidade `AggregateContributions` (PK `matrix, rule, event` + `windowStart`, `groupHash`, `recordedAt`) — livro exactly-once; `ClassifyLeases` (PK `source`) — exclusão mútua por fonte.
- Decisão de limiar por travessia sobre `COUNT` do livro enquanto `fired=false`; contador do estado vira display com escrita obrigatória (serialização).
- Compensação de contagem removida; única reversão = `fired` sem achado.
- Fecho: purga em 3 fases re-qualificadas (estado → livro por `recordedAt` → varredura de órfãos).
- Migração one-shot: `DELETE AggregateStates WHERE fired=false` por tenant no deploy.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Tabela | `MAV_CONTEXT_AGGREGATECONTRIBUTIONS` | 1 linha por evento material contado; nunca 2 do mesmo (matrix, rule, event) | `SELECT MATRIX_ID, RULE_ID, EVENT_ID, COUNT(*) FROM … GROUP BY 1,2,3 HAVING COUNT(*) > 1` → 0 linhas |
| Decisão | travessia no `classifier.js` (`contarLivro` + `>=`/`>`) | achado nasce quando o COUNT do livro atinge o alvo, mesmo pós-falha | elos 3-4 da cadeia §5.3 |
| Coerência | `AggregateStates.count` × livro | display ≥ contribuições da janela nunca é exigido; a decisão ignora o display | `SELECT s.COUNT, (SELECT COUNT(*) FROM …CONTRIBUTIONS c WHERE c…=s…) FROM …STATES s` — divergência é tolerada, achado errado não |
| Purga | fecho 3 fases | 0 órfãos bidirecionais após qualquer fecho | `SELECT COUNT(*) FROM …CONTRIBUTIONS c WHERE NOT EXISTS (SELECT 1 FROM …STATES s WHERE …)` → 0 |
| Lease | `MAV_CONTEXT_CLASSIFYLEASES` | no máximo 1 holder vivo por fonte; `leaseUntil` avança durante execução | SELECT durante um scan longo |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| @cap-js/sqlite (e HANA equiv.) | `db.run(INSERT/UPDATE/DELETE)` | `{changes}` / `{rowCount}` ou número — **nunca rows**; violação de PK → erro capturado por `isUniqueViolation` | `node_modules/@cap-js/sqlite/lib/SQLiteService.js:182-188`; `srv/lib/errors.js` |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| Achado com menos eventos reais que o limiar | INSERT do livro não arbitrando (constraint ausente no DDL — pitfall §2.8) |
| Janela nunca alarma com rajada real repartida | escrita de serialização removida/condicionada (M-EXA-6) ou travessia regredida a igualdade (M-EXA-7) |
| `eq` mudo após falha de achado | retomada não reavalia na duplicata (M-EXA-4/8) |
| Livro crescendo sem teto | fases 2/3 do fecho não rodando (M-EXA-3/9) |
| Job FAILED por `runtime_cap` sob carga | espera no ponto de serialização (R2) — lease inativo? conferir `opts.tenant` nos call sites |

### Comandos de smoke profundo

```bash
# 1) unicidade do livro violada?
SELECT MATRIX_ID, RULE_ID, EVENT_ID, COUNT(*) FROM MAV_CONTEXT_AGGREGATECONTRIBUTIONS GROUP BY 1,2,3 HAVING COUNT(*) > 1;
# 2) órfãos bidirecionais pós-fecho
SELECT COUNT(*) FROM MAV_CONTEXT_AGGREGATECONTRIBUTIONS c WHERE NOT EXISTS (SELECT 1 FROM MAV_CONTEXT_AGGREGATESTATES s WHERE s.MATRIX_ID=c.MATRIX_ID AND s.RULE_ID=c.RULE_ID AND s.WINDOWSTART=c.WINDOWSTART AND s.GROUPHASH=c.GROUPHASH);
# 3) evidência de um achado de agregação
SELECT EVENT_ID FROM MAV_CONTEXT_AGGREGATECONTRIBUTIONS WHERE MATRIX_ID=? AND RULE_ID=? AND WINDOWSTART=? AND GROUPHASH=?;
```

### Cobertura runtime conhecida

- **Suíte default:** TC-EXA-1..10 (livro, travessia, retomada, purga, migração), TC-AGG-7..20 (semânticas da M3 preservadas).
- **Opt-in / E2E:** cadeia §5.3 no DEV (8 elos) — concorrência real com 2 conexões só lá.
- **Smoke manual obrigatório:** nenhum além da cadeia — o lease em produção multi-instância só é observável com 2+ instâncias CF (gap declarado; o livro cobre a correção).
