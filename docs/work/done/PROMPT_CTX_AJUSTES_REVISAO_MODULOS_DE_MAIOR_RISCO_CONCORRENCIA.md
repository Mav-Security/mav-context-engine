# PROMPT — Ajustes da revisão, ONDA 2: concorrência

**Ref:** [PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md](../PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md) — a linha da onda 2 na §3.3, os blocos **Worker, fila e extração** e **Portas de ingestão** da §4.1 (A2+A4+A16, A37, A10, A13+A20), os cenários TC-AJ-WRK-1/2/3, TC-AJ-PSH-2, TC-AJ-ARC-2 e TC-AJ-EXT-1 da §5.1, o §7 "ONDA 2" e as etapas 11–15 do §8 são a fonte da verdade; este PROMPT executa, não re-decide. [§4 da revisão](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — evidência de cada achado. Moldes a copiar: `srv/lib/extract/exporter.js:678` e `srv/lib/extract/janitor.js:260` (predicado que repete o estado esperado), `srv/connectors/archive.js:217` (o `supplement: true` que o schedule emite), `test/integration/test-worker-lifecycle.js:248-270` (TC-F3-4, o caso onde a MP29 morreu por timeout).
**Pré-requisito:** as ONDAs 0 e 1 fechadas — [PROMPT_…_FRONTEIRA](PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_FRONTEIRA.md) e [PROMPT_…_BANCADA](PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_BANCADA.md) em `docs/work/done/`, com o fecho de suíte e o cão de guarda já exigidos pelo runner (conferido na ETAPA 0). Sem eles, todo caso escrito aqui pode nascer verde por vácuo (risco R7 do PLAN).
**Resultado:** o claim de um job (`RUNNING`, `lockedBy`, `attempts+1`) fica **visível a outro observador enquanto o job corre**, porque comita antes do executor; um tick sobreposto ao anterior devolve sem abrir transação e sem reivindicar; `/health` responde 200 com job de 300 s em voo e continua 503 com o laço pendurado; o broker recebe **202 só depois do commit**, e commit que rejeita vira 5xx com nenhum job `INGEST` sobrevivente; a reexecução de um job ARCHIVE que já fechou o objeto reconhece o registro `STORED` e avança o watermark em vez de abrir suplemento; e o `catch` do exporter deixa de sobrescrever o `COMPLETED` do próprio run.

Categoria: **CRÍTICO** — a onda muda fronteira de transação, visibilidade de commit, posse/lease e reentrância do laço, nos três caminhos que escrevem estado durável (fila, porta de ingestão, arquivo). A seção `ATALHO DE VALIDAÇÃO PROFUNDA` fica ao final.

## Diretivas de Implementação

1. **Consistência de padrão** — Predicado que repete o estado esperado segue `srv/lib/extract/exporter.js:678` (`status != 'COMPLETED'`) e `srv/lib/extract/janitor.js:260` (`status in ('QUEUED','RUNNING')`). Transação por unidade de trabalho segue o que `srv/worker/index.js:63` já injeta (`cds.tx({ tenant }, fn)`); nenhuma API de transação nova entra.
2. **Zero breaking changes** — Nenhuma env var nasce, muda de nome ou de default. O payload do `/health` ganha **um** campo, e ganha por decisão declarada aqui (o contrato de chaves é asserção viva em `test/lib/test-worker-health.js:132-136`). Nenhuma coluna, entidade ou anotação de `db/schema.cds` é tocada: a §2 do PLAN declara **Sem schema change** e a ETAPA 6 confere o CSN por hash.
3. **Leitura antes de escrita** — Ler o trecho antes de editar, no mesmo turno. As linhas citadas foram medidas em 2026-09-12 e a ETAPA 0 as reconfere.
4. **Validação de premissas externas** — Todo arquivo, linha, símbolo e contagem citado tem a existência conferida na ETAPA 0 antes da primeira edição.
5. **Findings** — Registrar na tabela `FINDINGS E DÍVIDA TÉCNICA` ao final de cada etapa, com a saída real.
6. **Premissas de framework** — `cds.tx({ tenant }, fn)` comita ao fim do callback e faz rollback quando o callback lança: é o que `srv/worker/index.js:63` já usa em produção e o que a ETAPA 1 passa a exercitar na bancada. Nada além disso é prescrito sobre o CAP.
7. **Contrato de retorno de lib externa** — O veredito de "quantas linhas o UPDATE alcançou" **não** vem de um número cru: `srv/lib/job-queue.js` e os conectores leem por `affectedRows(res, logger)`, porque o driver devolve `{ changes }` no SQLite e outra forma no HANA (memória `db.run(raw SQL)`). Toda guarda nova desta onda que dependa de "o UPDATE pegou a linha" usa `affectedRows`, nunca `res.changes` direto nem verdade/falsidade do retorno.
8. **A ordem das etapas é a prova.** Os casos da ETAPA 1 nascem **antes** de qualquer correção e são rodados contra o código atual, com a saída gravada. Caso que já passa verde antes da correção não é discriminador: ou está medindo outra coisa, ou o defeito não está onde se pensa — isso é finding, não detalhe.
9. **Mutação em arquivo de produção é curta, uma por vez e conferida por TEXTO.** A ONDA 1 deixou `throw` em `srv/service.js` porque conferia a reversão por um hash lido pela própria execução. Aqui: recusar mutar arquivo que já contenha o marcador, conferir a reversão por `grep` do marcador **e** por `sha256sum`, e rodar `npx eslint .` depois da bateria de mutações (`no-unreachable` em massa é a assinatura de um `throw` esquecido). Nunca `git checkout` para desfazer: os arquivos têm trabalho não commitado do operador.
10. **Cada etapa fecha com a sua bateria, e a bateria é uma por vez.** Nunca rodar `npm test` do backend concorrendo com `mbt build`/`cds build` ou com a bancada do shell. A bateria inteira leva ~65 s medidos na onda 1.
11. **Ambiente antes de bateria.** `ls node_modules | wc -l` no backend antes do primeiro `npm test`: poucas entradas ou `.bin` vazio ⇒ `npm ci` antes, nunca `npm install`. Bateria que termina rápido demais mede o vácuo.
12. **Comandos no Git Bash.** Os `.md` e os `.js` são editados com ferramenta de edição, nunca por pipeline do PowerShell.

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

Esta é a primeira onda que toca caminho de produção, e ela vem antes das demais por uma razão de dependência: **enquanto o claim, o executor e o fecho correrem na mesma transação, nenhum caso consegue observar o estado intermediário que o defeito produz**. O `tick()` de `srv/worker/loop.js:196-204` abre uma root tx por tenant e só comita quando o job fecha; um observador externo não vê `RUNNING`/`lockedBy`/`attempts+1` durante a execução, e a renovação de lease escrita lá dentro também não é visível ao reaper de outro processo. A bancada não acusa porque as três suítes que exercitam o laço injetam `withTenant: async (_t, fn) => fn(db)` — autocommit, sem transação nenhuma. Foi ao trocar esse dublê pela transação de produção que a mutação MP29 terminou em `exit 124` na revisão: o caso travou em vez de falhar, e um timeout não é medida.

Do mesmo tronco saem os outros dois achados do worker. O heartbeat que o `/health` publica é carimbado no `finally` do `runTick` (`srv/worker/index.js:119`), então um job de 300 s deixa `lastTickAt` velho e o CF reinicia um worker que está trabalhando — com `health-check-type: http` no `mta.yaml`, 503 persistente **reinicia o processo**. E `setInterval(runTick, 5000)` (`:144`) dispara tick novo sobre a linha já reivindicada, sem nada que impeça a sobreposição.

Os três achados restantes são da mesma família, cada um num caminho diferente: a porta push responde 202 de dentro do callback da transação (`srv/connectors/push.js:232`), antes do commit — um commit que rejeita encontra `headersSent` e o broker nunca reentrega, e a bancada não consegue acusar porque o dublê `tx: (_tenant, fn) => fn(db)` (`test/lib/test-push-port.js:101`) não tem commit que possa falhar; a reexecução de um job ARCHIVE que já fechou o objeto deriva `isSupplement = part > 1` do estado (`srv/connectors/archive.js:281`) e vira suplemento, que por desenho não avança o watermark — a janela fica presa para sempre, e com ela o expurgo; e o `catch` do exporter grava `RUNNING`/`FAILED` com `where({ ID: extractionId })` (`srv/lib/extract/exporter.js:704`), sem repetir o estado esperado, apesar de o fecho logo acima (`:678`) e o janitor (`janitor.js:260`) já fazerem exatamente isso.

Medições de 2026-09-12, que a ETAPA 0 reconfere: **67 suítes**, veredito `66 pass, 0 fail, 1 skip`; **9** ocorrências de `withTenant` em `test/`, sendo **8** o dublê de autocommit em 3 suítes; CSN com hash `752870cb15cc…`; `2e8377c` como base do repositório.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-09-12. Se a execução ocorrer >7 dias depois, re-validar **todos** os comandos abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisito: ondas 0 e 1 fechadas, com a bancada já capaz de reprovar

```bash
ls docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_FRONTEIRA.md docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_BANCADA.md
grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md | head -1   # "ondas executadas: 0 (FRONTEIRA, …), 1 (BANCADA, …)"
grep -n "FECHO_RE\|semFecho" scripts/run-all-tests.js                                              # o veredito não sai só do código de saída
ls scripts/check-harness.js test/_harness/boot.js                                                  # a guarda e o detector de SKIP × FAIL
node scripts/check-harness.js; echo "exit=$?"                                                      # exit=0
```

- Qualquer um vazio ou ≠ 0 → **ABORTAR**: sem a onda 1, um caso novo pode nascer verde sem ter rodado, e a mutação não morde (risco R7).
- `grep -E "^  [0-9]+ suíte\(s\): " docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda1-backend-test.txt` → a **referência desta onda**: nenhuma suíte pode passar de PASS a FAIL sem estar declarada aqui.

### 0.2 Ambiente (Diretiva 11)

```bash
ls node_modules | wc -l          # centenas; poucas entradas ⇒ `npm ci` antes de qualquer bateria
ls node_modules/.bin | wc -l     # ≠ 0
ls -d node_modules/@sap/cds      # existe — senão `npx cds` cai no cds-dk global e gera CSN diferente
```

### 0.3 Ancoragem — cada recurso citado por este PROMPT

- [ ] `grep -n "withTenant: (tenantId, fn) => cds.tx" srv/worker/index.js` → `:63` (a transação de produção que a bancada vai passar a usar).
- [ ] `grep -n "state.lastTickAt = Date.now()" srv/worker/index.js` → `:119`, dentro do `finally` do `runTick`; `grep -n "pollTimer = setInterval(runTick" srv/worker/index.js` → `:144`.
- [ ] `grep -n "const runTick = async" srv/worker/index.js` → `:102`; `grep -c "criarTickGuardado" srv/worker/index.js` → **0** (confirma que é novo).
- [ ] `grep -n "await queue.claim(db" srv/worker/loop.js` → `:197`; `grep -n "await runJob(db, tenantId, job" srv/worker/loop.js` → `:200`; `grep -n "async function runJob" srv/worker/loop.js` → `:87`.
- [ ] `grep -rn "loop.runJob\|\.runJob(" test/ srv/ scripts/ | grep -v "srv/worker/loop.js"` → **sem saída** (o export não tem call site externo; a assinatura pode mudar).
- [ ] `grep -n "const stallMs" srv/worker/health.js` → `:29`; `grep -n "status === 'stalled' ? 503" srv/worker/health.js` → `:41`.
- [ ] `grep -n "'cycle', 'enabled', 'inFlight'" test/lib/test-worker-health.js` → `:133-136`, a asserção que fixa o conjunto de chaves do `/health`.
- [ ] `grep -rn "withTenant: async (_t, fn) => fn(db)" test/ | wc -l` → **8**, em `test/integration/test-worker-lifecycle.js` (5), `test-scan-pipeline.js` (2) e `test-worker-observability.js` (1).
- [ ] `grep -n "TC-F3-4" test/integration/test-worker-lifecycle.js` → `:248-249` (o caso da MP29).
- [ ] `grep -n "res.status(202)" srv/connectors/push.js` → `:232`; `grep -n "await deps.tx(tenant.tenantId" srv/connectors/push.js` → `:184`; `grep -n "headersSent" srv/connectors/push.js` → `:238`.
- [ ] `grep -n "tx: (_tenant, fn) => fn(db)" test/lib/test-push-port.js` → `:101`; `grep -n "TC-S4P-1\|TC-S4P-2\|TC-S4P-8" test/lib/test-push-port.js` → os três casos que hoje recebem 202 com a MP32 plantada.
- [ ] `grep -n "const isSupplement = part > 1" srv/connectors/archive.js` → `:281`; `grep -n "supplement: true" srv/connectors/archive.js` → `:217` (o único emissor do sinal); `grep -n "await markArchiveStored(db, registryId" srv/connectors/archive.js` → `:372`; `grep -n "const marcaOk" srv/connectors/archive.js` → `:388`.
- [ ] `grep -n "TC-ARC-3\|TC-ARC-4" test/lib/test-archive.js` → `:241` e `:260`; `grep -n "const rodarJanela" test/lib/test-archive.js` → `:137`.
- [ ] `grep -n "where({ ID: extractionId })" srv/lib/extract/exporter.js` → `:704`; `grep -n "status: { '!=': 'COMPLETED' }" srv/lib/extract/exporter.js` → `:678`; `grep -n "status: { in: \['QUEUED', 'RUNNING'\] }" srv/lib/extract/janitor.js` → `:260`.
- [ ] `grep -n "TC-E5" test/integration/test-extraction-pipeline.js` → `:1202` e `:1234`.
- [ ] `grep -n "function affectedRows" srv/lib/*.js srv/connectors/*.js | head -3` → o helper da Diretiva 7, com a sede de onde importá-lo.
- [ ] `npx cds compile db/schema.cds --to csn | sha256sum` → começa por `752870cb15cc` (o mesmo das ondas 0 e 1).

Divergência em qualquer linha → **PARAR** (protocolo, item 5). Divergência **não bloqueadora** já prevista: número de linha deslocado em ±3 com o símbolo intacto — registrar em F e usar o medido, porque a norma N4 manda ancorar por símbolo, não por linha.

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado.

---

## ETAPA 1 — Os casos nascem antes, com a transação de produção (Complexidade: Alta)

**Arquivos:** `test/integration/test-worker-lifecycle.js`, `test/lib/test-worker-health.js`, `test/lib/test-push-port.js`, `test/lib/test-archive.js`, `test/integration/test-extraction-pipeline.js`.

Nenhuma linha de `srv/` é editada nesta etapa. Os seis casos são escritos, rodados contra o código atual e a saída de cada um é gravada — **é essa saída que prova que o defeito existe**. Caso que já passar verde aqui é finding (Diretiva 8).

### 1.1 TC-AJ-WRK-2 — o claim é visível durante a execução (A4)

Em `test/integration/test-worker-lifecycle.js`, ao lado do TC-F3-4. O ponto do caso é **não** usar o dublê de autocommit:

```js
// a transação de produção, a mesma de srv/worker/index.js:63
const txProd = (tenantId, fn) => cds.tx({ tenant: tenantId }, (tx) => fn(tx));
```

- Executor `SCAN` que segura num gate (molde do TC-F3-4, `:255-258`).
- Enquanto o job corre, um **observador externo** lê a linha com `db` direto (fora da transação do tick) e afirma `status === 'RUNNING'`, `lockedBy === <owner>` e `attempts === 1`.
- Depois do gate, o job fecha `COMPLETED`.
- Segundo cenário no mesmo caso: executor que lança (crash simulado) — o `attempts+1` **sobrevive**, isto é, a linha fica com `attempts === 1` e não volta a zero.
- A leitura do observador tem prazo próprio (`Promise.race` com timeout de 5 s) e, ao estourar, **falha o caso com a mensagem `observador bloqueado — o claim não comitou`**. Nunca deixar o caso pendurar: foi assim que a MP29 morreu em `exit 124` e não mediu nada.

### 1.2 TC-AJ-WRK-3 — tick sobreposto não reivindica (A16)

Mesma suíte. Importar `criarTickGuardado` de `srv/worker/index.js` — **o símbolo nasce na ETAPA 2**, então nesta etapa o caso é escrito e fica com a linha de `require` comentada e o corpo marcado como pendente; ele entra em execução ao fim da ETAPA 2. Registrar isso na tabela de findings como a única sonda que não roda na ETAPA 1, com o motivo.

Forma do caso: um job semeado, executor que segura num gate, `g = criarTickGuardado(() => loop.tick())`; disparar `g()` duas vezes sem esperar a primeira; liberar o gate; afirmar **1 claim** (a linha do banco tem `attempts === 1`) e que a segunda chamada devolveu sem executar.

### 1.3 TC-AJ-WRK-1 — `/health` com job longo em voo (A2)

Em `test/lib/test-worker-health.js` (node puro, sem banco): estado com `lastTickAt` além da régua **e** `inFlight: 1` → 200. O par negativo já existe (TC-OBS-4, `lastTickAt` além da régua com `inFlight: 0` → 503) e **permanece intocado**: é ele que impede a correção de virar "nunca mais 503".

Hoje o primeiro cenário devolve 503 — grave essa saída.

### 1.4 TC-AJ-PSH-2 — 202 só depois do commit (A13+A20)

Em `test/lib/test-push-port.js`, um caso com transação **real**, cujo commit rejeita depois do callback:

```js
tx: (_tenant, fn) => cds.tx(async (tx) => { const r = await fn(tx); throw new Error('commit rejeitado'); }),
```

Afirmar: resposta **5xx** (nunca 202) e **zero** job `INGEST` na fila depois da chamada — o rollback da transação real é o que torna a segunda asserção possível.

### 1.5 TC-AJ-ARC-2 — reexecução reconhece o `STORED` (A10)

Em `test/lib/test-archive.js`, no molde do TC-ARC-3 (`:241`):

- Janela com evento; 1ª execução falha **depois** do `markArchiveStored` — injetar a falha no passo seguinte, pelo `deps` do executor (o `bumpCounter` é o primeiro após `:372`); afirmar registro `STORED` presente e watermark ainda nulo.
- 2ª execução do **mesmo** job (payload sem `supplement`): o watermark avança para o fim da janela.
- Hoje a 2ª execução abre `part 2` e o watermark fica nulo — grave essa saída.

### 1.6 TC-AJ-EXT-1 — o catch não sobrescreve o `COMPLETED` (A37)

Em `test/integration/test-extraction-pipeline.js`, ao lado do TC-E5 de `:1234`: extração fechada `COMPLETED` por um run autoritativo; o run abandonado chega atrasado e **lança**, caindo no `catch` de `:695-705`; afirmar que a linha continua `COMPLETED`, com `error` nulo.

### Validação da Etapa 1

**Estática:**

- [ ] `grep -c "TC-AJ-WRK-1\|TC-AJ-WRK-2\|TC-AJ-WRK-3\|TC-AJ-PSH-2\|TC-AJ-ARC-2\|TC-AJ-EXT-1" test/integration/test-worker-lifecycle.js test/lib/test-worker-health.js test/lib/test-push-port.js test/lib/test-archive.js test/integration/test-extraction-pipeline.js` → os seis ids presentes.
- [ ] `git diff --name-only -- srv/ db/ mtx/` → **sem saída** (nenhuma linha de produção nesta etapa).
- [ ] `for f in $(git diff --name-only -- test/); do node --check "$f" || echo "SINTAXE: $f"; done` → sem saída.

**Runtime:**

- [ ] Comando: `for f in test/integration/test-worker-lifecycle.js test/lib/test-worker-health.js test/lib/test-push-port.js test/lib/test-archive.js test/integration/test-extraction-pipeline.js; do echo "== $f"; node "$f" 2>&1 | tail -4; done`
  Output esperado: **os cinco arquivos reprovam nomeando exatamente os casos novos**, e nenhum caso pré-existente falha. Saída gravada em `docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda2-sondas-antes.txt`. Caso novo que passar aqui → **PARAR** e registrar finding: a sonda não mede o defeito.
- [ ] Comando: `NO_COLOR=1 npm test 2>&1 | grep -E "^  [0-9]+ suíte\(s\): "`
  Output esperado: `67 suíte(s): 61 pass, 5 fail, 1 skip` (as cinco suítes com sonda vermelha) — o número de FAIL é o de suítes tocadas, e nenhuma outra.

---

## ETAPA 2 — Claim, heartbeat e reentrância no worker (A2 + A4 + A16) (Complexidade: Alta)

**Arquivos:** `srv/worker/loop.js`, `srv/worker/index.js`, `srv/worker/health.js`, `test/lib/test-worker-health.js`.

Os três achados partem da mesma raiz e entregam juntos (P10 do PLAN). A ordem interna é A4 → A2 → A16: a fronteira de transação é pré-requisito das outras duas.

### 2.1 A4 — o claim comita antes do executor

Em `srv/worker/loop.js`, o `tick()` (`:184-211`) deixa de envolver claim e execução no mesmo `withTenant`:

```js
// ANTES (:195-207)
await withTenant(tenantId, async (db) => {
  const job = await queue.claim(db, { owner, leaseSeconds: cfg.leaseSeconds, logger });
  if (!job) return;
  summary.claimed++;
  const { outcome } = await runJob(db, tenantId, job, subdomain, t?.plan);
  ...
});
// DEPOIS
// (1) claim em transação PRÓPRIA: comita antes de o executor começar, e é isso
//     que torna `RUNNING`/`lockedBy`/`attempts+1` visível a outro observador.
const job = await withTenant(tenantId, (db) => queue.claim(db, { owner, leaseSeconds: cfg.leaseSeconds, logger }));
if (!job) continue;
summary.claimed++;
// (2) executor e fecho em transações próprias (runJob abre as suas)
const { outcome } = await runJob(tenantId, job, subdomain, t?.plan);
...
```

`runJob` passa a receber `(tenantId, job, subdomain, plan)` — sem `db` — e abre uma transação por unidade de trabalho, usando o mesmo `withTenant` injetado:

- **renovação de lease** (`:120-130`): cada renovação em transação própria e curta. É o ponto do achado: renovação presa numa transação longa não é visível ao reaper de outro processo, que requeuearia o job vivo.
- **executor** (`:144-147`): uma transação, que envolve tudo o que o executor escreve. Falha do executor faz rollback do que ele escreveu — e **só** disso.
- **fecho** (`complete` em `:149`, `fail` em `:100` e `:157`): transação própria, depois do rollback do executor. É o que faz `attempts+1` e `lastError` sobreviverem ao crash.

Atualizar o comentário de bloco de `runJob` (`:74-86`) para descrever a fronteira nova; atualizar o cabeçalho de `createLoop` (`:45-52`) onde ele descreve `withTenant`.

### 2.2 A2 — batimento próprio, independente do fecho do tick

Em `srv/worker/index.js`:

- `state` (`:94-100`) ganha `lastBeatAt: Date.now()`.
- Um timer próprio carimba o batimento, com cadência `Math.min(CONFIG.pollIntervalMs, 5000)`, registrado ao lado dos demais (`:144-147`) e limpo no `shutdown` (`:172-175`). O batimento **não** chama o loop: ele prova que o event loop do processo está vivo, e é por isso que sobrevive a um job de 300 s.
- `state.lastTickAt` continua carimbado no `finally` do `runTick` (`:119`) — o que muda é que ele deixa de ser a régua de vivacidade e passa a ser o dado de diagnóstico "quando o último ciclo fechou". O comentário de `:115-118` é reescrito para dizer isso.
- `getState()` (`:158-165`) publica o campo novo.

Em `srv/worker/health.js`, a régua passa a ler os dois carimbos e o `inFlight`:

```js
// DEPOIS — `stalled` quando o PROCESSO parou, ou quando o laço parou SEM job em voo
const beatAgeMs = s.lastBeatAt ? Date.now() - s.lastBeatAt : null;
const lastTickAgeMs = s.lastTickAt ? Date.now() - s.lastTickAt : null;
const limite = stallMs(s.pollIntervalMs);
const parado = (beatAgeMs != null && beatAgeMs > limite)
  || (!s.inFlight && (lastTickAgeMs == null || lastTickAgeMs > limite));
const status = !s.enabled ? 'paused' : (parado ? 'stalled' : 'ok');
```

O corpo publica `lastBeatAgeMs` ao lado de `lastTickAgeMs`. A ordem de precedência de `paused` **não muda**: kill-switch continua 200 mesmo com o laço parado há horas (TC-OBS-5).

### 2.3 O contrato de chaves do `/health`, atualizado por decisão

`test/lib/test-worker-health.js:132-136` fixa o conjunto de chaves de propósito ("campo novo entra por decisão, não por acidente"). Acrescentar `lastBeatAgeMs` à lista, **mantendo a ordem alfabética** e sem afrouxar a asserção para `ok(keys.includes(...))`: a força do caso está em ser igualdade.

### 2.4 A16 — guarda de reentrância, com call site no agendador

Em `srv/worker/index.js`, antes de `main()`, uma função exportada e testável isoladamente:

```js
/**
 * Envolve um tick para que um disparo sobreposto ao anterior devolva sem
 * executar. Sem isto, `setInterval(runTick, 5000)` abre tick novo sobre a
 * linha já reivindicada — e o segundo tick tenta claim de novo.
 */
function criarTickGuardado(fn, { logger = console, nome = 'tick' } = {}) {
  let emVoo = false;
  return async (...args) => {
    if (emVoo) { logger.warn?.(`[worker] ${nome} sobreposto ignorado (anterior ainda em voo)`); return { skipped: true }; }
    emVoo = true;
    try { return await fn(...args); } finally { emVoo = false; }
  };
}
```

Call site: `runTick` (`:102`) passa a ser construído com `criarTickGuardado(...)`, e `setInterval` (`:144`) continua recebendo `runTick` — a guarda fica entre os dois. Exportar `criarTickGuardado` em `module.exports` (`:206`).

Aplicar a guarda **também** a `runReaper`, `runPolicies` e `runTelemetry`: o motivo é o mesmo e o custo é uma linha. Declarar isso aqui para não parecer escopo furtivo.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -n "await withTenant(tenantId, (db) => queue.claim" srv/worker/loop.js` → 1 linha; `grep -n "async function runJob(tenantId, job" srv/worker/loop.js` → a assinatura nova.
- [ ] `grep -c "runJob(db," srv/worker/loop.js` → **0**.
- [ ] `grep -n "lastBeatAt" srv/worker/index.js srv/worker/health.js` → o carimbo, o timer, o `getState` e os dois leitores.
- [ ] `grep -n "criarTickGuardado" srv/worker/index.js` → a definição, os quatro call sites e o export.
- [ ] `node --check srv/worker/loop.js srv/worker/index.js srv/worker/health.js` (um por vez) e `npx eslint srv/worker/` → exit 0.

**Runtime:**

- [ ] Comando: `node test/integration/test-worker-lifecycle.js 2>&1 | tail -5`
  Output esperado: `OK — <N> caso(s), nenhum falhou.` com TC-AJ-WRK-2 e TC-AJ-WRK-3 verdes, e **TC-F3-3/4/5/6 e TC-CTX-13a/b continuam verdes** — a fronteira nova não pode quebrar o fencing existente.
- [ ] Comando: `node test/lib/test-worker-health.js 2>&1 | tail -3` → `OK — <N> caso(s), nenhum falhou.`, com TC-OBS-4 (503 sem job em voo) **ainda** verde.
- [ ] Comando: `node test/integration/test-worker-observability.js && node test/integration/test-scan-pipeline.js` (um por vez) → os dois exit 0: são as outras duas suítes que injetam `withTenant`.
- [ ] Comando (MP29, a mutação que terminou em `exit 124` na revisão): trocar o dublê `withTenant: async (_t, fn) => fn(db)` do TC-F3-4 pela transação de produção, numa **cópia temporária**, e rodar `node test/integration/test-worker-lifecycle.js`.
  Output esperado: o caso **fecha** (passa ou falha) **sem timeout** — a medida passa a existir. `exit 124` de novo é finding crítico.

---

## ETAPA 3 — A porta push responde depois do commit (A13 + A20) (Complexidade: Média)

**Arquivos:** `srv/connectors/push.js`, `test/lib/test-push-port.js`.

Um conserto só: o código e o caso que lhe dá dente saem juntos, e a mutação é a mesma (MP32).

### 3.1 O 202 sai de fora do callback

```js
// ANTES (:184 … :232)
await deps.tx(tenant.tenantId, async (tx) => {
  ...
  res.status(202).json({ accepted: events.length, job: ID });
});
// DEPOIS
const aceito = await deps.tx(tenant.tenantId, async (tx) => {
  ...
  return { accepted: events.length, job: ID };   // a resposta é escrita depois do commit
});
if (aceito) res.status(202).json(aceito);
```

- Os `return reject(res, 4xx, ...)` de dentro do callback **permanecem como estão**: recusa não grava nada, e o callback devolve `undefined` — por isso a resposta 202 é condicionada ao valor de retorno, nunca a `headersSent`.
- O `catch` externo (`:234-238`) não muda: commit que rejeita cai nele e vira 500, que é o que faz o broker reentregar (a UNIQUE de `Events` deduplica).
- O comentário de `:219-221` ganha a frase que declara a ordem nova: enfileira, comita, **então** responde.

### 3.2 O dublê da bancada passa a ter commit que pode falhar

Em `test/lib/test-push-port.js`, o dublê de `:101` ganha uma forma que rejeita **depois** do callback (a do 1.4). Os casos existentes continuam com o dublê de hoje: TC-S4P-1, -2 e -8 não mudam de resultado.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -n "res.status(202)" srv/connectors/push.js` → **fora** do bloco de `deps.tx` (a linha vem depois do fecho do callback).
- [ ] `grep -c "headersSent" srv/connectors/push.js` → 1 (só o do catch).
- [ ] `node --check srv/connectors/push.js test/lib/test-push-port.js`.

**Runtime:**

- [ ] Comando: `node test/lib/test-push-port.js 2>&1 | tail -3`
  Output esperado: `OK — <N> caso(s), nenhum falhou.`, com TC-AJ-PSH-2 verde e TC-S4P-1/-2/-8 inalterados.
- [ ] Comando (mutação MP32): numa **cópia temporária**, devolver o `res.status(202)` para dentro do callback de `deps.tx` e rodar a suíte.
  Output esperado: **TC-AJ-PSH-2 falha** nomeando "esperava 5xx, veio 202". Hoje a MP32 sai `exit 0` com os três TC-S4P recebendo 202. Reverter e conferir por `grep` do marcador **e** `sha256sum`.

---

## ETAPA 4 — Arquivo e extração: reexecução e fecho com estado (A10, A37) (Complexidade: Média)

**Arquivos:** `srv/connectors/archive.js`, `srv/lib/extract/exporter.js`, `test/lib/test-archive.js`.

### 4.1 A10 — suplemento é o que o schedule pediu, não o que o estado sugere

Em `srv/connectors/archive.js`:

```js
// ANTES (:281)
const isSupplement = part > 1;
// DEPOIS — o schedule é o único emissor do sinal (:217); derivar do estado
// fazia a REEXECUÇÃO do mesmo job virar suplemento, e suplemento por desenho
// não avança o watermark: a janela ficava presa para sempre.
const isSupplement = payload.supplement === true;
```

E, logo acima do `beginArchiveObject` (`:303`), o reconhecimento do objeto já fechado:

```js
const storedDaJanela = parts.find((p) => p.status === 'STORED' && p.part === 1);
if (!isSupplement && !pendente && storedDaJanela) {
  // Reexecução depois de o objeto ter fechado: o arquivo existe e está íntegro;
  // o que faltou foi o pós-fecho. Segue direto para ele, sem reescrever.
  → apagar o staging da janela (o DELETE de `:378-381`)
  → avançar o watermark pelo mesmo guard de `:384-397`
  → log dizendo "retomada: objeto já STORED na janela" e `return`
}
```

Extrair o par DELETE-de-staging + avanço-de-watermark (`:377-398`) para uma função local chamada pelos dois caminhos — o de retomada e o normal —, para que não existam duas cópias da regra do watermark.

**Ajuste de caso exigido pela correção:** o TC-ARC-3 (`:241`) hoje simula o retardatário rodando `rodarJanela` uma segunda vez com o payload **sem** `supplement`, que não é o que a produção emite (`:217` sempre marca `supplement: true`). Passar o payload de suplemento na segunda execução, mantendo a asserção de `part 1` e `part 2`. O TC-ARC-4 já usa o payload correto e não muda.

### 4.2 A37 — o catch repete o estado esperado

Em `srv/lib/extract/exporter.js:700-704`, no molde do fecho de `:678` e do janitor (`janitor.js:260`):

```js
// ANTES
}).where({ ID: extractionId }));
// DEPOIS
}).where({ ID: extractionId, status: { in: ['QUEUED', 'RUNNING'] } }));
```

Acrescentar, ao lado, a linha de comentário que diz o porquê: um run abandonado que chega atrasado não pode sobrescrever o `COMPLETED` do run autoritativo — a mesma razão já escrita em `:662-666`.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -n "const isSupplement" srv/connectors/archive.js` → lê o payload, não o `part`.
- [ ] `grep -n "where({ ID: extractionId" srv/lib/extract/exporter.js` → **nenhuma** ocorrência sem estado no predicado.
- [ ] `node --check srv/connectors/archive.js srv/lib/extract/exporter.js test/lib/test-archive.js`.

**Runtime:**

- [ ] Comando: `node test/lib/test-archive.js 2>&1 | tail -4`
  Output esperado: `OK — <N> caso(s), nenhum falhou.`, com TC-AJ-ARC-2 verde e TC-ARC-1 a TC-ARC-12 **todos** verdes — em especial o TC-ARC-4, que é o caso que impede a correção de virar "suplemento passa a mexer no watermark".
- [ ] Comando: `node test/integration/test-extraction-pipeline.js 2>&1 | tail -4` → `OK — <N> caso(s), nenhum falhou.`, com TC-AJ-EXT-1 e os dois TC-E5 verdes.

---

## ETAPA 5 — As mutações da onda, uma por vez (Complexidade: Média)

**Arquivos:** somente execução, sobre **cópia temporária**; o anexo da onda.

Cada correção fecha quando a mutação derruba **exatamente** o caso nomeado. Antes de qualquer mutação, rodar a bateria **sem** mutação e confirmar que a linha de base está verde: base vermelha faz qualquer mutação parecer que morde (F6 da onda 1).

| # | Mutação (reverter após cada) | Caso que TEM de falhar | Estado registrado na revisão |
|---|---|---|---|
| M1 | `ML10` — devolver o carimbo de vivacidade para o `finally` do `runTick` (remover o batimento) | TC-AJ-WRK-1 | sobrevivia a 3 suítes e ao `npm test` |
| M2 | devolver claim e `runJob` ao mesmo `cds.tx` (`loop.js`) | TC-AJ-WRK-2 | — |
| M3 | remover a guarda de reentrância do `runTick` | TC-AJ-WRK-3 | sem sonda |
| M4 | `MP29` — trocar o dublê do TC-F3-4 pela transação de produção | TC-F3-4 **fecha sem timeout** | terminou em `exit 124` |
| M5 | `MP32` — devolver o `res.status(202)` para dentro do callback de `deps.tx` | TC-AJ-PSH-2 | saía `exit 0` com 202 em TC-S4P-1, -2 e -8 |
| M6 | `MP7` — restaurar `isSupplement = part > 1` | TC-AJ-ARC-2 | — |
| M7 | `MP48` — voltar `.where({ ID: extractionId })` no catch do exporter | TC-AJ-EXT-1 | já saía vermelha contra a sonda |

Regras da bateria (Diretiva 9): a raiz vai por `process.argv[2]` e é resolvida com `path.resolve`; o script **recusa** mutar arquivo que já contenha o marcador; a reversão é conferida por `grep` do marcador **e** por `sha256sum`; `maxBuffer` explícito de 64 MB em qualquer `execFileSync`; e ao fim de tudo, `npx eslint .` na árvore real.

### Validação da Etapa 5

**Runtime (obrigatória):**

- [ ] Tabela acima preenchida com a **saída real** de cada mutação, gravada em `docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda2-mutacoes.txt`. Mutação que não derrubar o caso nomeado é **finding crítico**: a correção não está provada.
- [ ] Mutação que derrubar **mais** casos que o nomeado também é finding: ou o caso vizinho está acoplado, ou a mutação é maior do que se pensa.
- [ ] `git status --porcelain -- srv/ db/ mtx/ | grep -v "^ M srv/worker/\|^ M srv/connectors/push.js\|^ M srv/connectors/archive.js\|^ M srv/lib/extract/exporter.js"` → **sem saída**: nenhum arquivo de produção fora do escopo desta onda ficou alterado.
- [ ] `npx eslint .; echo "exit=$?"` → `exit=0`, sem `no-unreachable`.

---

## ETAPA 6 — Validação consolidada (Complexidade: Baixa)

**Arquivos:** somente execução; o anexo da onda.

Registrar o baseline **antes** de atribuir qualquer falha a esta entrega: só contam regressões introduzidas aqui.

**Runtime (obrigatória):**

- [ ] `NO_COLOR=1 npm test > docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda2-backend-test.txt 2>&1; echo "exit=$?" >> …` → `OK — nenhuma suíte falhou.` e a linha de sumário com **67 suítes** e `0 fail`; comparar com `onda1-backend-test.txt` e declarar a diferença de contagem de casos.
- [ ] `NO_COLOR=1 npm run lint` e `NO_COLOR=1 npm run lint:docs` → `exit=0` os dois, gravados no anexo. O `lint` inclui `lint:guardas` desde a onda 1.
- [ ] `( cd ../mav-context-engine-shell && NO_COLOR=1 npm run lint )` → `exit=0`, gravado no anexo. Esta onda não edita o shell; o comando prova que nada foi arrastado.
- [ ] `npx cds compile db/schema.cds --to csn | sha256sum` → idêntico ao `csn-antes.sha256` da onda 0 (a §2 do PLAN declara **sem schema change**).
- [ ] `git status --porcelain` dos dois repositórios, gravado no anexo: nenhum arquivo de `apps/*/webapp/`, `mtx/` ou `db/` alterado por esta onda.

---

## ETAPA 7 — Sincronização de registries de dívida e arquivamento deste PROMPT (Complexidade: Trivial)

**Arquivos:** `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` (cabeçalho), este PROMPT, `docs/INDEX.md` (gerado).

Última etapa, sempre. Operações git nunca são etapa.

### 7.0 Inventário de `PENDENTE-CONSUMIDOR` — nada é herdado (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/ ../mav-context-engine-shell/apps/ ../mav-context-engine-shell/tools/` → cada hit listado com a frente dona. Os marcadores de 2026-09-12 pertencem a frentes que a **onda 5** decide; ficam listados, não herdados em silêncio.
- [ ] Símbolo novo desta onda sem consumidor (`criarTickGuardado`, `lastBeatAt`, a função local do pós-fecho do archive): call site citado com `arquivo:linha`, ou comentado com marcador e frente, ou apagado. `node scripts/check-exports-sem-consumidor.js --diff HEAD` quando disponível → sem saída.

### 7.1 Dívidas resolvidas/descartadas

- [ ] Nenhuma prevista. A onda corrige defeito medido; o que ela **não** alcança (HANA real, duas instâncias do worker, visibilidade do commit sob o driver do HANA) permanece na §4.3 da revisão como resíduo nomeado — nunca como item fechado (risco R8 do PLAN).

### 7.2 Dívidas novas residuais

- [ ] Mutação que sobreviver ao fim da ETAPA 5 vira DT com comando exato, output esperado e gatilho, nos dois registries no mesmo ato.
- [ ] Se a ETAPA 2 revelar que a transação de produção não é observável no driver da suíte (sqlite), a lacuna vira `DT-VALIDATION-RUNTIME-PENDING-<NN>` com o comando contra o DEV — nunca uma asserção afrouxada para caber no dublê.

### 7.3 Marco na RESOLVIDA

- [ ] Nova seção `## §41 — Ajustes da revisão, onda 2: concorrência (PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_CONCORRENCIA)` (ou o próximo número livre), com: o que entrou, os vereditos verbatim das baterias, a tabela de mutações com o resultado real, e o que ficou para as ondas seguintes. Acrescentar a linha correspondente ao **índice** do arquivo.

### 7.4 Onda registrada no PLAN, PROMPT arquivado, PLAN fica

- [ ] Status do PLAN → `… — ondas executadas: 0 (FRONTEIRA, 2026-09-12), 1 (BANCADA, 2026-09-12), 2 (CONCORRENCIA, AAAA-MM-DD)`.
- [ ] Com as três portas atravessadas: `mv docs/work/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_CONCORRENCIA.md docs/work/done/`.
- [ ] Reescrever os links relativos deste PROMPT para a nova profundidade, **no arquivo já movido**. Em cada alvo de link, quatro trocas de prefixo: o par da revisão, hoje alcançado pela subpasta de arquivados, passa a ser irmão; o PLAN, hoje irmão, passa a ficar um nível acima; as pastas de processo e de normas ganham um nível a mais; e a pasta de anexos também.
      **Os padrões estão descritos em palavras de propósito.** Escrevê-los na forma literal faz a própria substituição alcançar esta linha e deixá-la com os dois lados idênticos — aconteceu na onda 0 e de novo na onda 1, apesar do aviso em prosa. O que protege é o padrão não existir no texto, ou a substituição ser ancorada fora das linhas de checklist. Conferir depois, com saída vazia:
      `grep -o "](\.\{0,2\}[^)#]*\.md)" docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_CONCORRENCIA.md | sed 's/^](//; s/)$//' | sort -u | while read -r l; do [ -e "docs/work/done/$l" ] || echo "QUEBRADO $l"; done`
- [ ] `npm run gen:index` antes do grep de caminho antigo; `grep -rln --include="*.md" "work/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_CONCORRENCIA" docs/ | grep -v "/done/"` → vazio.

### Validação da Etapa 7

- [ ] `ls docs/work/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_CONCORRENCIA.md` → não existe; `ls docs/work/done/PROMPT_…_CONCORRENCIA.md docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → 2 arquivos.
- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → contém `2 (CONCORRENCIA`.
- [ ] `grep -c "CONCORRENCIA" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥1, e o índice do arquivo tem a linha da seção nova.
- [ ] `npm run gen:index && npm run lint:docs` → exit 0.

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador) | Baixa | somente leitura |
| 1 | Os seis casos nascem antes, com a transação de produção, e a saída de hoje é gravada | Alta | `test/integration/test-worker-lifecycle.js`, `test/lib/test-worker-health.js`, `test/lib/test-push-port.js`, `test/lib/test-archive.js`, `test/integration/test-extraction-pipeline.js` |
| 2 | Claim comitado antes do executor, batimento próprio e guarda de reentrância (A2+A4+A16) | Alta | `srv/worker/loop.js`, `srv/worker/index.js`, `srv/worker/health.js`, `test/lib/test-worker-health.js` |
| 3 | 202 só depois do commit, com o dublê que sabe rejeitar (A13+A20) | Média | `srv/connectors/push.js`, `test/lib/test-push-port.js` |
| 4 | Reexecução reconhece o `STORED`; catch do exporter repete o estado (A10, A37) | Média | `srv/connectors/archive.js`, `srv/lib/extract/exporter.js`, `test/lib/test-archive.js` |
| 5 | As sete mutações, uma por vez, com a saída real registrada | Média | somente execução + anexo |
| 6 | Validação consolidada: bateria do backend, lints dos dois repositórios, CSN por hash | Baixa | somente execução + anexo |
| 7 | Inventário de marcadores, marco na RESOLVIDA, onda no PLAN, este PROMPT em `done/` | Trivial | RESOLVIDA, PLAN, este PROMPT |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7. A ETAPA 1 é pré-requisito de todas as demais (é ela que prova que os defeitos existem). As ETAPAs 3 e 4 são independentes entre si e da 2; a única dependência interna é o TC-AJ-WRK-3, cujo símbolo nasce na ETAPA 2.

## FINDINGS E DÍVIDA TÉCNICA

Preenchida durante a execução, uma linha por finding.

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 2 | Info | Divergência de nome prevista: o §7 do PLAN pede "carimbo de `lastTickAt` fora do `finally`"; a execução mantém `lastTickAt` como o fim do ciclo (dado de diagnóstico) e cria `lastBeatAt` para a régua de vivacidade | Nenhum: o que sai do `finally` é o carimbo que o `/health` usa para decidir, que é o que o achado A2 pede. Separar os dois nomes impede que "processo vivo" e "ciclo fechou" virem o mesmo número | Registrar o par de campos no §7 da onda como número reproduzível |
| F2 | 3 | **Média** | **Uma guarda media o estado errado, e ninguém notara.** `TC-S4P-9` (`test/lib/test-push-port.js`) afirmava "a porta push não tocou `srv/worker/loop.js`" lendo `git diff --name-only HEAD`. Esse diff carrega **toda** entrega não commitada do repositório, não a entrega que a suíte mede: a fronteira de transação do worker (A4) a derrubou sem ter relação nenhuma com o push | A guarda reprova entregas inocentes e, pior, seria desligada por ruído — a classe de defeito que a §4.3 da revisão chama de guarda com o sinal errado | A asserção passou a medir **acoplamento**: `push.js` e `ingest.js` não podem depender de `worker/loop` nem de `notify/digest`. É o que o título dela promete, é permanente, e não envelhece com a working tree. "Quem edita o arquivo" não é mensurável; "quem depende dele" é |
| F3 | 5 | **Média** | **A mutação que desfaz o A4 pendurava a suíte em vez de derrubar o caso.** Com claim e execução na mesma transação, o fecho abre transação aninhada e o driver `node:sqlite` (síncrono) trava: o `TC-AJ-WRK-2` não imprimia nada e o processo morria por prazo — o mesmo `exit 124` que matou a MP29 na revisão | Uma mutação que pendura não prova: ela não distingue "a correção está certa" de "o ambiente engasgou", e o item fecharia com prova ausente disfarçada de prova vermelha | Duas medidas no caso: a **linha do tempo das transações** é conferida antes da leitura bloqueante (falha rápido e nomeia a causa), e o fecho do tick espera com **prazo** no `finally`. Re-medido: a mutação passa a derrubar `TC-AJ-WRK-2` com a mensagem `nenhuma transação comitou antes de o executor começar (tx.abriu → tx.abriu → executor.entrou)` |
| F4 | 2 | Info | `test/integration/test-worker-observability.js` (TC-OBS-9) montava um `state` sem `lastBeatAt` e passou a receber 503 | Nenhum depois de corrigido: é a régua nova funcionando sobre um fixture que não acompanhava o `getState()` real | `lastBeatAt` acrescentado ao fixture. O contrato de chaves do `/health` (TC-OBS-5b) foi atualizado no mesmo ato, deliberadamente e sem afrouxar a igualdade |
| F5 | 3 | Info | Divergência de contagem na validação estática desta etapa: `grep -c "headersSent" srv/connectors/push.js` devolve **3**, não 1 — dois são menções em comentário e só `:247` é uso real, no `catch` | Nenhum | Vale o medido; a asserção que importa (`res.status(202)` fora do callback da transação) está verde |
| F6 | 1 | Info | `TC-AJ-WRK-2b` (o fecho de falha sobrevive ao crash do executor) **já passava** antes da correção: com o fecho rodando no `catch` dentro da mesma transação, o callback retornava normalmente e o commit levava `attempts+1` junto | Não é discriminador do A4, e está declarado como contraprova de não-regressão no próprio caso — nunca como prova da correção | Mantido com o papel declarado no comentário. O discriminador do A4 é o `TC-AJ-WRK-2` |
| F7 | 4 | Baixa | `TC-ARC-3` simulava o retardatário rodando a janela uma segunda vez com payload **sem** `supplement`, que é um payload que a produção nunca emite (`archive.js:217` sempre marca) | Com `isSupplement` lido do payload, o caso passaria a exercitar o caminho de reexecução e não o de suplemento — mediria outra coisa sem avisar | A segunda execução passou a usar o payload de suplemento, como o schedule emite. As asserções (`part 1` e `part 2`) não mudaram |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | Nenhuma prevista. Mutação que sobreviver ao fim da ETAPA 5 vira DT com comando exato, output esperado e gatilho — correção não provada não fecha item | — | — |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> Entrega CRÍTICA (persistência transacional, fila, máquina de estados). **NÃO executar durante a entrega original** — consumir apenas se o comportamento em runtime divergir do previsto e a divergência não estiver explicada pelas dívidas declaradas.

**Categoria:** CRÍTICO

### Resumo de mudanças

- O claim de job passa a comitar em transação própria, antes do executor; renovação de lease, execução e fecho abrem transações próprias.
- O `/health` do worker ganha um carimbo de batimento independente do fecho do tick, e a régua de stall passa a considerar `inFlight`.
- Tick sobreposto devolve sem executar, por uma guarda entre o `setInterval` e o corpo do tick.
- A porta push responde 202 depois do commit; commit que rejeita vira 500.
- `isSupplement` passa a ser o sinal que o schedule emite, e a reexecução reconhece o objeto já `STORED`.
- O `catch` do exporter repete o estado esperado no predicado do UPDATE.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Coluna DB | `mav_context_Jobs.status`, `.lockedBy`, `.attempts` | Visíveis como `RUNNING`/`<owner>`/`n+1` **enquanto** o job corre | `SELECT ID, status, lockedBy, attempts, leaseUntil FROM mav_context_Jobs WHERE status = 'RUNNING'` durante um job longo |
| Endpoint | `GET /health` do `mav-ctx-worker` | 200 com job em voo; 503 com o laço parado e `inFlight: 0` | `cf ssh mav-ctx-worker -c "curl -s localhost:8080/health"` |
| Coluna DB | `mav_context_Sources.archiveWatermarkTo` | Avança depois de uma reexecução de job ARCHIVE que já fechara o objeto | `SELECT ID, archiveWatermarkTo FROM mav_context_Sources WHERE ID = '<s>'` |
| Coluna DB | `mav_context_Extractions.status` | `COMPLETED` não regride para `RUNNING`/`FAILED` | `SELECT ID, status, error FROM mav_context_Extractions WHERE ID = '<e>'` |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno verificado | Source de verdade |
|---|---|---|---|
| `@sap/cds` | `cds.tx({ tenant }, fn)` | Comita ao fim do callback; rollback quando o callback lança | `srv/worker/index.js:63` (uso de produção) |
| driver de banco | `db.run(UPDATE …)` | `{ changes }` no SQLite; outra forma no HANA — sempre lido por `affectedRows` | `srv/lib/job-queue.js` (helper e call sites) |

### Sintomas esperados se quebrar

| Sintoma observável | Provável elo quebrado |
|---|---|
| Worker reiniciando em laço no CF | régua de `srv/worker/health.js` — `stalled` decidido sem olhar `inFlight` |
| Job preso em `RUNNING` com lease vencida e reaper inerte | renovação de lease presa na transação do executor |
| `attempts` voltando a zero depois de um crash | fecho na mesma transação do executor (rollback levou o `fail` junto) |
| Broker reentregando em laço | 500 devolvido onde o commit **passou** — resposta escrita fora da condição de retorno |
| Watermark parado com objetos `STORED` na janela | caminho de retomada do `archive.js` não alcançado (sinal de suplemento lido errado) |

### Comandos de smoke profundo

```bash
# 1) claim visível durante a execução, no banco do DEV
cf ssh mav-ctx-srv -c "curl -s localhost:8080/health"
# 2) o laço parado ainda derruba o check
cf ssh mav-ctx-worker -c "curl -s -o /dev/null -w '%{http_code}' localhost:8080/health"
# 3) fila sem job preso em RUNNING com lease vencida
#    (SELECT no container do tenant — receita em docs/runbook)
```

### Cobertura runtime conhecida

- **Suíte default:** TC-AJ-WRK-1/2/3 (`test-worker-lifecycle`, `test-worker-health`), TC-AJ-PSH-2 (`test-push-port`), TC-AJ-ARC-2 (`test-archive`), TC-AJ-EXT-1 (`test-extraction-pipeline`), mais os TC-F3-3..7 e TC-CTX-13a/b que já protegiam o fencing.
- **Opt-in / E2E:** nenhum cobre duas instâncias do worker concorrendo pela mesma linha — o fencing é medido por owner, não por processo.
- **Smoke manual obrigatório:** visibilidade do commit sob o driver do HANA e comportamento com duas instâncias. Permanece na §4.3 da revisão como resíduo nomeado (risco R8 do PLAN), não como item fechado por esta onda.
