# PROMPT — Ajustes da revisão, ONDA 3.1: comportamento do pipeline

**Ref:** [PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md](../PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md) — a linha 3.1 da tabela de irmãos na §3.3, os blocos **Arquivamento e expurgo**, **Portas de ingestão**, **Classificação e agregação** e **Bancada** da §4.1, os cenários TC-AJ-ARC-1/3, TC-AJ-PSH-1/3/5 e os da §5.1.5 da §5.1, o §7 "ONDA 3" e a etapa 16 do §8 são a fonte da verdade; este PROMPT executa, não re-decide. [§4 da revisão](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — evidência de cada achado. Moldes a copiar: `srv/lib/retention.js` na entrada de `AiConversations` (anti-join já escrito), `srv/lib/classifier.js` nos vizinhos que usam `break` em vez de `continue`, e os quatro singletons de módulo já existentes (`metering.js`, `credit.js`, `tenant-plan.js`, `retention.js`) para o leitor de plataforma.
**Pré-requisito:** as ONDAs 0, 1 e 2 fechadas — os três PROMPTs em `docs/work/done/` e o PLAN com `ondas executadas: 0, 1, 2` (conferido na ETAPA 0). A onda 2 tocou `srv/connectors/archive.js` e `srv/connectors/push.js`, então **as âncoras da §4 estão deslocadas** nesses dois arquivos e a ETAPA 0 as re-mede por símbolo.
**Resultado:** o watermark do arquivo atravessa um dia UTC sem evento em vez de travar para sempre; falha ao ler os overrides do tenant deixa de gravar `expiresAt` derivado do default do tier; o expurgo não deixa trace de IA órfão do achado que ele explica; o estado de agregação de um tenant sem matriz ativa passa a ter apagador; evento consumido como material encerra a ordem em matriz `firstMatchWins`; conjunto de distintos ilegível reinicia **com aviso** e grava `count` igual ao tamanho do conjunto; evento sem instante utilizável é recusado na porta em vez de entrar na época de 1970; fonte push sem credencial tem caso negativo; o leitor da plataforma é um por processo, não um por requisição e por job; e o mapa de mutações da suíte de agregação nomeia o caso que de fato falha.

Categoria: **CRÍTICO** — a entrega muda predicado de expurgo, régua de watermark e decisão de classificação, todos com efeito durável e nenhum deles reversível por releitura. A seção `ATALHO DE VALIDAÇÃO PROFUNDA` fica ao final.

## Diretivas de Implementação

1. **Consistência de padrão** — Anti-join de retenção segue a entrada de `AiConversations` de `srv/lib/retention.js`, que já o tem escrito. Encerramento de ordem em matriz segue os vizinhos de `srv/lib/classifier.js` que usam `break`. Singleton de módulo segue `srv/lib/tenant-plan.js`. Nenhuma forma nova é inventada.
2. **Zero breaking changes** — Nenhuma env var nasce ou muda de default; nenhuma coluna, entidade ou anotação de `db/schema.cds` é tocada (a §2 do PLAN declara **Sem schema change**, e a ETAPA 8 confere o CSN por hash). Evento que hoje é aceito **com** instante continua aceito exatamente como hoje.
3. **Leitura antes de escrita** — Ler o trecho antes de editar, no mesmo turno. As âncoras da §4 são de 2026-09-11 e a onda 2 moveu `archive.js` e `push.js`: vale sempre o **símbolo**, nunca o número de linha (norma N4).
4. **Validação de premissas externas** — Todo arquivo, símbolo e contagem citado tem a existência conferida na ETAPA 0 antes da primeira edição.
5. **Findings** — Registrar na tabela `FINDINGS E DÍVIDA TÉCNICA` ao final de cada etapa, com a saída real.
6. **Premissas de framework** — Nada de CAP é prescrito além do que o repositório já usa: CQN com `.where` de subconsulta (o anti-join existente), `cds.ql` e o contrato de saída 0/42/FAIL das suítes.
7. **Contrato de retorno de lib externa** — O veredito de "quantas linhas o UPDATE alcançou" nunca vem de um número cru: `srv/lib/classifier.js` lê por `linhasAfetadas(...)` e os conectores por `affectedRows(...)`, porque o driver devolve `{ changes }` no SQLite e outra forma no HANA. Toda decisão nova que dependa de "o UPDATE pegou a linha" usa o helper do próprio arquivo.
8. **A ordem das etapas é a prova.** Os casos da ETAPA 1 nascem **antes** de qualquer correção e são rodados contra o código atual, com a saída gravada. Caso que já passa verde antes da correção não é discriminador: ou mede outra coisa, ou o defeito não está onde se pensa — isso é finding, não detalhe.
9. **Mutação em arquivo de produção é curta, uma por vez e conferida por TEXTO** contra um backup independente, com `grep` do marcador **e** `sha256sum`; `maxBuffer` explícito em qualquer `execFileSync`; linha de base verde exigida antes da bateria; `npx eslint .` depois dela. Nunca `git checkout` para desfazer: os arquivos têm trabalho não commitado do operador.
10. **Uma bateria por vez.** Nunca rodar `npm test` do backend concorrendo com `mbt build`/`cds build` ou com a bancada do shell. A bateria inteira leva ~65 s.
11. **Ambiente antes de bateria.** `ls node_modules | wc -l` antes do primeiro `npm test`: poucas entradas ou `.bin` vazio ⇒ `npm ci`, nunca `npm install`.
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

Este é o primeiro dos seis irmãos da onda 3, e ele leva o **pipeline**: o que acontece entre o evento chegar e o achado nascer, mais o expurgo que limpa atrás. São onze itens, e quatro deles (A11, A63, A67, A75) **nunca tiveram mutação executada** — a revisão os mediu por leitura e registrou que a sonda não existia. Para esses quatro, a ordem é inegociável: o caso nasce primeiro, roda contra o código atual, e a saída de hoje é gravada; só então a correção.

O item mais caro em consequência é o A1. O schedule de arquivamento pula o dia UTC sem evento, e o executor só avança a marca quando ela alcança `windowFrom`: a sequência trava no primeiro dia vazio e **não retoma nunca**. Atrás da marca ficam presos o expurgo de `Events` (que só sai sob `min(cutoff, watermark)`), o arquivamento seguinte e o alerta fail-closed — três caminhos rodando 144 vezes por dia sem alcançar nada. O A11 mora no mesmo executor: quando a leitura de overrides do tenant falha, o `catch` deixa `clampSetting` receber `raw` indefinido e o default do tier é **persistido** no `expiresAt` do objeto, que o janitor lê dez minutos depois para apagar bytes.

No expurgo, a entrada de `AiTraces` e a de `Findings` usam chaves de data diferentes com o mesmo knob e sem anti-join, então o trace sobrevive ao achado que ele explica — e o próprio comentário do arquivo admite que o trace é mais novo. No classificador, cinco ramos de evento material saem por `continue` e deixam a regra seguinte da matriz avaliar o mesmo evento, contra o invariante que o próprio arquivo declara e que os vizinhos cumprem com `break`; o ramo deferido (tenant sem matriz ativa) retorna antes do fecho por inatividade, deixando `AggregateStates` e `AggregateContributions` sem apagador; e o `catch` do conjunto de distintos reinicia mudo e grava `count` incoerente com o tamanho do conjunto.

Na porta, três produtores carimbam `new Date(0)` quando falta o instante — o evento entra em 1970 e nenhum consumidor declara o efeito —, e fonte push sem credencial não tem caso negativo: a mutação que remove as duas guardas sobrevive à suíte inteira. Por fim, o leitor da plataforma é construído **por requisição** e **por job**, contra a regra que o próprio `srv/service.js` enuncia, e o mapa de mutações da suíte de agregação nomeia um caso que não falha.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-09-12. Se a execução ocorrer >7 dias depois, re-validar **todos** os comandos abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisito: ondas 0, 1 e 2 fechadas

```bash
ls docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_{FRONTEIRA,BANCADA,CONCORRENCIA}.md
grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md | head -1   # 0, 1 e 2
node scripts/check-harness.js; echo "exit=$?"                                                      # exit=0
grep -E "^  [0-9]+ suíte\(s\): " docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda2-backend-test.txt
```

- Qualquer um vazio ou ≠ 0 → **ABORTAR**: sem a onda 1 um caso novo pode nascer verde por vácuo, e sem a onda 2 as âncoras deste PROMPT não valem.
- A linha de sumário da onda 2 é a **referência**: nenhuma suíte pode passar de PASS a FAIL sem estar declarada aqui.

### 0.2 Ambiente (Diretiva 11)

```bash
ls node_modules | wc -l ; ls node_modules/.bin | wc -l ; ls -d node_modules/@sap/cds
```

### 0.3 Ancoragem por símbolo — cada recurso citado

- [ ] `grep -n "const marca = source.archiveWatermarkTo" srv/connectors/archive.js` e `grep -n "1 job por fonte por tick" srv/connectors/archive.js` → o schedule (A1).
- [ ] `grep -n "const marcaOk" srv/connectors/archive.js` e `grep -n "archiveWatermarkTo: windowTo" srv/connectors/archive.js` → dentro de `fecharJanela` (a função que a onda 2 extraiu — **a §4 do PLAN ainda cita as linhas soltas**).
- [ ] `grep -n "async function retentionDays" srv/connectors/archive.js` e `grep -n "overrides do tenant indisponíveis" srv/connectors/archive.js` → o `catch` do A11; `grep -n "const expiresAt = iso(now" srv/connectors/archive.js` → o único escritor.
- [ ] `grep -n "'mav.context.AiTraces'" srv/lib/retention.js` e `grep -n "'mav.context.Findings'" srv/lib/retention.js` → as duas entradas do A63; `grep -n "'mav.context.AiConversations'" srv/lib/retention.js` → a entrada que **já tem** o anti-join (o molde).
- [ ] `grep -n "^const num = " srv/lib/retention.js srv/worker/index.js` → as duas cópias idênticas do A116.
- [ ] `grep -c "continue;" srv/lib/classifier.js` e `grep -n "kind === 'aggregate'" srv/lib/classifier.js` → o bloco do A67; `grep -n "stats.deferred = true" srv/lib/classifier.js` → o ramo do A68.
- [ ] `grep -n "conteúdo ilegível reinicia" srv/lib/classifier.js` e `grep -n "count: vistoCount + 1" srv/lib/classifier.js` → os dois pontos do A75.
- [ ] `grep -c "new Date(0).toISOString()" srv/connectors/normalize.js` → **3** (A14).
- [ ] `grep -n "function credentialMatches" srv/connectors/push.js` e `grep -n "source.pushCredentialHash" srv/connectors/push.js` → as duas guardas do A82.
- [ ] `grep -rn "createPlatformReader(" srv/ | grep -v "platform-reader.js"` → os call sites do A8, incluindo `push.js` (dentro do resolvedor de tenants) e `archive.js` (dentro de `defaultDeps`).
- [ ] `grep -n "M-EXA-2" test/integration/test-aggregate-flow.js` → a linha do mapa (A147); `grep -n "TC-EXA-2b\|TC-EXA-3" test/integration/test-aggregate-flow.js` → os dois casos.
- [ ] `npx cds compile db/schema.cds --to csn | sha256sum` → começa por `752870cb15cc`.

Divergência em qualquer linha → **PARAR** (protocolo, item 5). Divergência **não bloqueadora** já prevista: número de linha da §4 do PLAN deslocado pela onda 2 em `archive.js` e `push.js` — registrar em F e usar o símbolo.

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado.

---

## ETAPA 1 — As sondas nascem antes (Complexidade: Alta)

**Arquivos:** `test/lib/test-archive.js`, `test/lib/test-retention.js`, `test/lib/test-push-port.js`, `test/lib/test-watchdog.js`, `test/lib/test-aggregate-matcher.js`, `test/integration/test-classifier.js`, `test/integration/test-aggregate-flow.js`.

Nenhuma linha de `srv/` é editada nesta etapa. Cada caso é rodado contra o código atual e a saída gravada em `docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda3-1-sondas-antes.txt` — **é ela que prova que o defeito existe**.

| Caso | Achado | Onde nasce | O que planta | Estado esperado HOJE |
|---|---|---|---|---|
| `TC-AJ-ARC-1` | A1 | `test/lib/test-archive.js` | schedule atravessando um dia UTC sem evento, chamando o **schedule** (não `rodarJanela` direto) | watermark para no 1º dia; o caso reprova |
| `TC-AJ-ARC-3` ⚑ | A11 | `test/lib/test-archive.js` | `listTenantSettings` lançando, num tenant FREE (90 d) com knob de 365 | `expiresAt` sai com o default do tier; o caso reprova |
| `TC-AJ-RET-1` ⚑ | A63 | `test/lib/test-retention.js` | `Finding` fora da janela + `AiTrace` dentro dela apontando para ele | o trace sobrevive órfão; o caso reprova |
| `TC-AJ-RET-2` | A116 | `test/lib/test-retention.js` | `RETENTION_BATCH_SIZE` em `'12e5'`, `'1.5'` e `'0x10'` | os três são aceitos como número; o caso reprova |
| `TC-AJ-CLS-1` ⚑ | A67 | `test/integration/test-classifier.js` | matriz `firstMatchWins` com [agregação material abaixo do limiar, regra simples que dispararia] | a 2ª regra dispara; o caso reprova |
| `TC-AJ-CLS-2` | A68 | `test/integration/test-classifier.js` | `AggregateStates`/`Contributions` além do corte num tenant SEM matriz ativa | as linhas sobrevivem; o caso reprova |
| `TC-AJ-CLS-3` ⚑ | A75 | `test/lib/test-aggregate-matcher.js` | `distinctJson` ilegível semeado, seguido de valor novo | reinício mudo e `count` = anterior+1; o caso reprova |
| `TC-AJ-PSH-3` | A14 | `test/lib/test-watchdog.js` | fonte cujos eventos chegam sem instante | a fonte é declarada muda (evento em 1970); o caso reprova |
| `TC-AJ-PSH-5` | A82 | `test/lib/test-push-port.js` | fonte push SEM `pushCredentialHash` + POST no webhook | passa hoje (as guardas existem) — **este é o caso que falta**, não o defeito: ele só vira discriminador sob a mutação da ETAPA 7 |
| `TC-AJ-PSH-1` | A8 | `test/lib/test-push-port.js` | N POSTs + N jobs ARCHIVE com dublê que conta `create`/`close` do leitor | conta N clientes; o caso reprova |

Regras desta etapa:

- O `TC-AJ-PSH-5` é o único que **passa hoje** e isso está declarado acima: o achado A82 é ausência de caso, não defeito de código. Ele fecha pela mutação (ETAPA 7), não por reprovar agora.
- `TC-AJ-CLS-3` precisa **alcançar** o caminho do `catch`, que nenhum escritor de hoje produz: semear `distinctJson` com conteúdo ilegível direto na tabela é a injeção legítima (a §5.3 do PLAN diz isso na letra sobre a S8).
- Todo caso novo entra na contagem da suíte onde nasce; suíte com piso (`ESPERADOS`) tem o piso subido no mesmo ato.

### Validação da Etapa 1

**Estática:**

- [ ] `grep -l "TC-AJ-ARC-1\|TC-AJ-ARC-3\|TC-AJ-RET-1\|TC-AJ-RET-2\|TC-AJ-CLS-1\|TC-AJ-CLS-2\|TC-AJ-CLS-3\|TC-AJ-PSH-1\|TC-AJ-PSH-3\|TC-AJ-PSH-5" test/lib/*.js test/integration/*.js` → os sete arquivos.
- [ ] `git diff --name-only -- srv/ db/ mtx/` → **sem saída**.
- [ ] `for f in $(git diff --name-only -- test/); do node --check "$f" || echo "SINTAXE: $f"; done` → sem saída.

**Runtime:**

- [ ] Comando: rodar as sete suítes, uma por vez, e gravar a saída no anexo.
  Output esperado: **nove casos reprovam** nomeadamente e o `TC-AJ-PSH-5` passa. Caso ⚑ que passar aqui → **PARAR** e registrar finding: a sonda não mede o defeito.
- [ ] Comando: `NO_COLOR=1 npm test 2>&1 | grep -E "^  [0-9]+ suíte\(s\): "`
  Output esperado: `67 suíte(s): 60 pass, 6 fail, 1 skip` — as seis suítes com sonda vermelha, e nenhuma outra.

---

## ETAPA 2 — Arquivo: o watermark atravessa o dia vazio, e o `expiresAt` não vem de default desconhecido (Complexidade: Média)

**Arquivos:** `srv/connectors/archive.js`.

### 2.1 A1 — o dia UTC sem evento entra na sequência

Dois pontos, e os dois precisam mudar juntos:

- **No schedule:** a janela mais antiga não coberta é derivada do primeiro evento **a partir da marca**; quando não há evento nenhum na marca mas a marca está atrás de um dia já fechado, o schedule enfileira a janela do próprio dia da marca em vez de não enfileirar nada. O `continue` de "1 job por fonte por tick" permanece — ele não é o defeito.
- **No executor:** `marcaOk` continua recusando buraco, mas passa a aceitar a janela **imediatamente seguinte** à marca, que é o que o dia vazio produz.

Resultado observável: com eventos em D0 e D2 e nada em D1, o watermark chega ao fim de D2. Hoje para no fim de D0.

### 2.2 A11 — falha ao ler overrides é fail-closed

Em `retentionDays`, o `catch` que hoje emite `warn` e segue com `overrides = []` passa a **relançar tipado**: o job ARCHIVE falha e a fila decide retry × terminal. Nenhum objeto é materializado com `expiresAt` derivado de um default de tier que talvez não seja o do tenant.

Os três comentários que declaram o fallback seguro (no `catch` e ao lado do `expiresAt`) passam a descrever o que o código faz.

**O que NÃO muda:** a retenção de **tabelas** (`srv/lib/retention.js`) continua com o fallback dela — o achado é sobre o arquivo, cujo `expiresAt` é gravado uma vez e nunca recalculado.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -n "const marcaOk" srv/connectors/archive.js` → a régua nova, com o comentário que diz o que ela aceita.
- [ ] `grep -n "overrides do tenant indisponíveis" srv/connectors/archive.js` → a mensagem agora acompanha um `throw`, não um `warn` isolado.
- [ ] `node --check srv/connectors/archive.js`.

**Runtime:**

- [ ] Comando: `node test/lib/test-archive.js 2>&1 | tail -4`
  Output esperado: `OK — <N> caso(s), nenhum falhou.`, com `TC-AJ-ARC-1` e `TC-AJ-ARC-3` verdes **e** `TC-ARC-1` a `TC-ARC-12` todos verdes — em especial `TC-ARC-5` (buraco de janela não avança watermark), que é o caso que impede a correção do A1 de virar "a marca pula buraco".

---

## ETAPA 3 — Expurgo: trace não sobrevive ao achado, e o leitor de env é estrito (Complexidade: Média)

**Arquivos:** `srv/lib/retention.js`, `srv/worker/index.js`.

### 3.1 A63 — anti-join na entrada de `AiTraces`

A entrada de `AiTraces` ganha o anti-join contra `Findings`, no molde que a entrada de `AiConversations` já tem no mesmo arquivo: o trace só sai quando o achado que ele explica já saiu (ou nunca existiu). A ordem declarada no cabeçalho (`cada DELETE encontra vazio o conjunto que o referenciava`) passa a valer para o par.

### 3.2 A116 — `num` estrito nas duas cópias

`const num = (v, d) => ...` em `srv/lib/retention.js` e em `srv/worker/index.js` passa a exigir **inteiro**, conforme `docs/api/ENVIRONMENT_PARAMS.md`: `'12e5'`, `'1.5'` e `'0x10'` caem no default declarado. As duas cópias mudam no mesmo ato — deixá-las divergir é pior que o defeito.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -n "Findings" srv/lib/retention.js | head` → o anti-join na entrada de `AiTraces`.
- [ ] `grep -n "^const num = " srv/lib/retention.js srv/worker/index.js` → as duas cópias idênticas entre si e estritas.
- [ ] `node --check srv/lib/retention.js srv/worker/index.js` (um por vez).

**Runtime:**

- [ ] Comando: `node test/lib/test-retention.js 2>&1 | tail -4` → `OK — <N> caso(s), nenhum falhou.` com `TC-AJ-RET-1` e `TC-AJ-RET-2` verdes.
- [ ] Comando: `node test/lib/test-retention-coverage.js && node test/lib/test-env-registry.js` → exit 0 os dois: a cobertura de retenção e o registro de parâmetros continuam fechando.

---

## ETAPA 4 — Classificação: ordem, fecho e livro de distintos (Complexidade: Alta)

**Arquivos:** `srv/lib/classifier.js`.

### 4.1 A67 — evento material encerra a ordem em `firstMatchWins`

Os cinco ramos que hoje saem por `continue` dentro do bloco de agregação passam a respeitar `firstMatchWins` como os vizinhos: o evento consumido como material **conta como match para a ordem**, que é o invariante declarado no próprio arquivo. Onde a matriz não é `firstMatchWins`, nada muda — a regra seguinte continua avaliando.

Os cinco ramos são: janela inválida, instante inutilizável, linha sumida sob expurgo concorrente, valor de `distinctField` vazio, e veredito que não conta nem decide.

### 4.2 A68 — o ramo deferido passa pelo fecho

`classifyPending` deixa de retornar antes do fecho por inatividade quando o tenant não tem matriz ativa. `stats.deferred` continua `true` — o que muda é que `AggregateStates` e `AggregateContributions` ganham apagador justamente no caso que o critério de inatividade diz alcançar.

### 4.3 A75 — reinício do conjunto é audível, e `count` é o tamanho

No `catch` que reinicia o conjunto de distintos: emitir `warn` nomeando regra e grupo, e o CAS passa a gravar `count: distintos.size` em vez de `vistoCount + 1`. Para regra de distintos, `count` **é** o tamanho do conjunto — é o que os invariantes do arquivo declaram, e é o que o CAS precisa que seja para continuar sendo token comparável.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -n "firstMatchWins" srv/lib/classifier.js` → o encerramento nos cinco ramos.
- [ ] `grep -n "stats.deferred = true" srv/lib/classifier.js` → sem `return stats` antes do fecho.
- [ ] `grep -n "count: distintos.size" srv/lib/classifier.js` → o CAS coerente; `grep -n "conteúdo ilegível reinicia" srv/lib/classifier.js` → com `warn`.
- [ ] `node --check srv/lib/classifier.js`.

**Runtime:**

- [ ] Comando: `node test/integration/test-classifier.js 2>&1 | tail -4` → `OK — <N> caso(s), nenhum falhou.` com `TC-AJ-CLS-1` e `TC-AJ-CLS-2` verdes.
- [ ] Comando: `node test/lib/test-aggregate-matcher.js && node test/integration/test-aggregate-flow.js` (um por vez) → exit 0 os dois, com `TC-AJ-CLS-3` verde e **todos** os `TC-AGG-*` e `TC-EXA-*` preservados: é neles que mora a arbitragem pelo livro, que esta etapa não pode afrouxar.

---

## ETAPA 5 — Porta e plataforma: instante, credencial e um leitor por processo (Complexidade: Alta)

**Arquivos:** `srv/connectors/normalize.js`, `srv/connectors/push.js`, `srv/connectors/archive.js`, `srv/lib/platform-reader.js`.

### 5.1 A14 — evento sem instante é recusado, nunca carimbado em 1970

Os três produtores de `normalize.js` deixam de cair em `new Date(0)`: evento sem instante utilizável é recusado com erro tipado na porta. **Carimbar o relógio de agora continua proibido** pelo motivo já escrito no arquivo — o mesmo evento reentregue mudaria de `payloadHash` e a dedupe pela UNIQUE deixaria de funcionar.

### 5.2 A82 — a fonte push sem credencial ganha quem a acuse

Nada muda em `push.js`: as duas guardas permanecem. O que entra é o caso da ETAPA 1, e é a mutação da ETAPA 7 que o torna discriminador.

### 5.3 A8 — um leitor de plataforma por processo

`createPlatformReader` deixa de ser chamado dentro do handler da porta push e dentro do job de arquivamento. Os dois passam a usar um leitor de módulo, no molde dos quatro singletons já existentes (`metering.js`, `credit.js`, `tenant-plan.js`, `retention.js`). O único `close()` do processo continua onde está, no shutdown do worker.

Cuidado declarado: o leitor guarda o cliente `hdb` no closure e é preguiçoso; transformá-lo em singleton **não** pode fazer o `require` do módulo abrir conexão. O dublê que as suítes injetam (`_setPlatformReader`, `listTenants`) continua valendo — se alguma suíte passar a ver um leitor compartilhado entre casos, isso é finding, não ajuste silencioso do teste.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -c "new Date(0).toISOString()" srv/connectors/normalize.js` → **0**.
- [ ] `grep -rn "createPlatformReader(" srv/ | grep -v "platform-reader.js"` → só o ponto único por processo.
- [ ] `node --check srv/connectors/normalize.js srv/connectors/push.js srv/connectors/archive.js` (um por vez).

**Runtime:**

- [ ] Comando: `node test/lib/test-push-port.js && node test/lib/test-watchdog.js && node test/lib/test-normalize.js` (um por vez) → exit 0 os três, com `TC-AJ-PSH-1`, `TC-AJ-PSH-3` e `TC-AJ-PSH-5` verdes.
- [ ] Comando: `node test/integration/test-aggregate-flow.js 2>&1 | tail -3` → `TC-AGG-SONDA-H10` verde (o grupo não agrega na janela de 1970).
- [ ] Comando: `node test/integration/test-scan-pipeline.js && node test/integration/test-admin-surface.js` (um por vez) → exit 0: são as suítes que trocam o módulo do leitor no `require.cache`.

---

## ETAPA 6 — O mapa de mutações nomeia o caso que falha (A147) (Complexidade: Trivial)

**Arquivos:** `test/integration/test-aggregate-flow.js`.

A linha do cabeçalho que mapeia `M-EXA-2` passa a nomear o caso que de fato reprova sob essa mutação. Rodar a forma da `M-EXA-2` **antes** de reescrever a linha: o nome que entra é o medido, nunca o previsto.

### Validação da Etapa 6

**Estática:**

- [ ] `grep -n "M-EXA-2" test/integration/test-aggregate-flow.js` → a linha corrigida.

**Runtime:**

- [ ] Comando: aplicar a `M-EXA-2` (decidir pelo contador materializado) numa cópia temporária e rodar a suíte.
  Output esperado: `exit 1` com FAIL **no caso agora nomeado**, e o caso antes nomeado verde. Reverter com conferência por texto.

---

## ETAPA 7 — As mutações da onda, uma por vez (Complexidade: Média)

**Arquivos:** somente execução, sobre a árvore real com backup independente; o anexo.

Linha de base verde exigida antes de qualquer mutação (Diretiva 9).

| # | Mutação (reverter após cada) | Caso que TEM de falhar | Estado registrado na revisão |
|---|---|---|---|
| M1 | `MP6` — restaurar o avanço condicionado da marca | `TC-AJ-ARC-1` | medida |
| M2 | voltar `clampSetting` a receber `raw` indefinido no caminho do `catch` | `TC-AJ-ARC-3` | ⚑ nunca rodou |
| M3 | remover o anti-join de `Findings` da entrada de `AiTraces` | `TC-AJ-RET-1` | ⚑ nunca rodou |
| M4 | restaurar o `num` com `Number()` em `retention.js` | `TC-AJ-RET-2` | — |
| M5 | devolver `continue` no lugar do encerramento em **um** dos cinco ramos | `TC-AJ-CLS-1` | ⚑ nunca rodou |
| M6 | devolver o `return stats` do ramo deferido para antes do fecho | `TC-AJ-CLS-2` | — |
| M7 | `ML4` — voltar o `catch` ao reinício mudo com `count: vistoCount + 1` | `TC-AJ-CLS-3` | ⚑ nomeada e nunca executada |
| M8 | `MP8a`/`MP8b` — restaurar `new Date(0)` nos três produtores | `TC-AJ-PSH-3` | medidas |
| M9 | `M-A-9` — remover as duas guardas de credencial de `push.js` | `TC-AJ-PSH-5` | medida — **sobreviveu** à suíte inteira |
| M10 | voltar a chamar `createPlatformReader` por requisição e por job | `TC-AJ-PSH-1` | — |

### Validação da Etapa 7

**Runtime (obrigatória):**

- [ ] Tabela preenchida com a **saída real** de cada mutação, em `docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda3-1-mutacoes.txt`. Mutação que não derrubar o caso nomeado é **finding crítico**.
- [ ] Mutação que derrubar **mais** casos que o nomeado também é finding: ou o vizinho está acoplado, ou a mutação é maior do que se pensa.
- [ ] `npx eslint .; echo "exit=$?"` → `exit=0`, sem `no-unreachable`.
- [ ] `git status --porcelain -- srv/ db/ mtx/` → só os arquivos desta etapa; nenhum resíduo de marcador.

---

## ETAPA 8 — Validação consolidada (Complexidade: Baixa)

**Arquivos:** somente execução; o anexo.

**Runtime (obrigatória):**

- [ ] `NO_COLOR=1 npm test > docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda3-1-backend-test.txt 2>&1; echo "exit=$?" >> …` → `OK — nenhuma suíte falhou.` com **67 suítes** e `0 fail`; comparar com `onda2-backend-test.txt` e declarar a diferença de contagem de casos.
- [ ] `NO_COLOR=1 npm run lint` e `NO_COLOR=1 npm run lint:docs` → `exit=0` os dois, gravados no anexo.
- [ ] `( cd ../mav-context-engine-shell && NO_COLOR=1 npm run lint )` → `exit=0` (este irmão não edita o shell; o comando prova que nada foi arrastado).
- [ ] `npx cds compile db/schema.cds --to csn | sha256sum` → idêntico ao `csn-antes.sha256`.
- [ ] `git status --porcelain` dos dois repositórios, gravado no anexo: nenhum arquivo de `apps/*/webapp/`, `mtx/` ou `db/` alterado.

---

## ETAPA 9 — Sincronização de registries de dívida e arquivamento deste PROMPT (Complexidade: Trivial)

**Arquivos:** `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` (cabeçalho), este PROMPT, `docs/INDEX.md` (gerado).

Última etapa, sempre. Operações git nunca são etapa.

### 9.0 Inventário de `PENDENTE-CONSUMIDOR` — nada é herdado (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/ ../mav-context-engine-shell/apps/ ../mav-context-engine-shell/tools/` → cada hit listado com a frente dona; os de 2026-09-12 pertencem a frentes que a **onda 5** decide.
- [ ] Símbolo novo deste irmão sem consumidor: call site citado com `arquivo:linha`, ou comentado com marcador e frente, ou apagado.

### 9.1 Dívidas resolvidas/descartadas

- [ ] Nenhuma prevista. O que este irmão **não** alcança (HANA real, volume de produção no expurgo) permanece na §4.3 da revisão como resíduo nomeado.

### 9.2 Dívidas novas residuais

- [ ] Mutação que sobreviver ao fim da ETAPA 7 vira DT com comando exato, output esperado e gatilho, nos dois registries no mesmo ato.

### 9.3 Marco na RESOLVIDA

- [ ] Nova seção `## §42 — Ajustes da revisão, onda 3.1: comportamento do pipeline (PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_COMPORTAMENTO_PIPELINE)` (ou o próximo número livre), com: o que entrou, os vereditos verbatim, a tabela de mutações com o resultado real, e o que fica para os irmãos 3.2 a 3.6. Acrescentar a linha ao **índice** do arquivo.

### 9.4 Irmão registrado no PLAN, PROMPT arquivado, PLAN fica

- [ ] Status do PLAN → `… — ondas executadas: 0 (FRONTEIRA), 1 (BANCADA), 2 (CONCORRENCIA), 3.1 (COMPORTAMENTO_PIPELINE, AAAA-MM-DD)`. A onda 3 só entra como executada quando os seis irmãos fecharem.
- [ ] Com as três portas atravessadas: mover este PROMPT para `docs/work/done/`.
- [ ] Reescrever os links relativos deste PROMPT para a nova profundidade, **no arquivo já movido**: o par da revisão, hoje alcançado pela subpasta de arquivados, passa a ser irmão; o PLAN, hoje irmão, passa a ficar um nível acima; as pastas de processo e de normas ganham um nível a mais; e a pasta de anexos também.
      **Os padrões estão descritos em palavras de propósito** — escrevê-los na forma literal faz a própria substituição alcançar esta linha, o que aconteceu nas ondas 0 e 1. Fazer a troca por script, fora do documento. Conferir depois, com saída vazia:
      `grep -o "](\.\{0,2\}[^)#]*\.md)" docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_COMPORTAMENTO_PIPELINE.md | sed 's/^](//; s/)$//' | sort -u | while read -r l; do [ -e "docs/work/done/$l" ] || echo "QUEBRADO $l"; done`
- [ ] `npm run gen:index`; `grep -rln --include="*.md" "work/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_COMPORTAMENTO_PIPELINE" docs/ | grep -v "/done/"` → vazio.

### Validação da Etapa 9

- [ ] `ls docs/work/done/PROMPT_…_COMPORTAMENTO_PIPELINE.md docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → 2 arquivos, e o PROMPT não está mais em `docs/work/`.
- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → contém `3.1 (COMPORTAMENTO_PIPELINE`.
- [ ] `npm run gen:index && npm run lint:docs` → exit 0.

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas, com re-ancoragem por símbolo do que a onda 2 moveu | Baixa | somente leitura |
| 1 | As dez sondas nascem antes, e a saída de hoje é gravada | Alta | 7 suítes de `test/` |
| 2 | Arquivo: watermark atravessa o dia vazio (A1); overrides indisponíveis é fail-closed (A11) | Média | `srv/connectors/archive.js` |
| 3 | Expurgo: anti-join em `AiTraces` (A63); leitor de env estrito nas duas cópias (A116) | Média | `srv/lib/retention.js`, `srv/worker/index.js` |
| 4 | Classificação: ordem em `firstMatchWins` (A67), fecho no ramo deferido (A68), livro de distintos (A75) | Alta | `srv/lib/classifier.js` |
| 5 | Porta e plataforma: instante recusado (A14), caso da credencial (A82), leitor por processo (A8) | Alta | `srv/connectors/normalize.js`, `push.js`, `archive.js` |
| 6 | O mapa de mutações nomeia o caso que falha (A147) | Trivial | `test/integration/test-aggregate-flow.js` |
| 7 | As dez mutações, uma por vez, com a saída real registrada | Média | somente execução + anexo |
| 8 | Validação consolidada: bateria, lints dos dois repositórios, CSN por hash | Baixa | somente execução + anexo |
| 9 | Inventário de marcadores, marco na RESOLVIDA, irmão no PLAN, este PROMPT em `done/` | Trivial | RESOLVIDA, PLAN, este PROMPT |

**Ordem:** 0 → 1 → 2 → … → 9. A ETAPA 1 é pré-requisito de todas as demais. As ETAPAs 2, 3, 4, 5 e 6 são independentes entre si.

## FINDINGS E DÍVIDA TÉCNICA

Preenchida durante a execução, uma linha por finding.

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | Âncoras da §4 do PLAN deslocadas em `srv/connectors/archive.js` e `push.js`: a onda 2 extraiu `fecharJanela()` e moveu a resposta 202 | Nenhum: a norma N4 manda ancorar por símbolo | Vale o símbolo; os números da §4 ficam como registro histórico da medição de 2026-09-11 |
| F2 | 5 | **Alta** | **A correção do A14 descartaria evento real, e a medida é do próprio repositório.** Recusar o evento sem instante na porta foi implementado e **revertido**: dos **55** payloads de referência do audit log (`test/fixtures/auditlog-payloads-referencia.json`, recortados cerca a cerca do catálogo real), **16 não trazem `time`** — 29%. Com a recusa aplicada, `test-pack-areas` e `test-rule-vocabulario` reprovaram com `The 'time' field is required.` | Descarte de evento de auditoria é irreversível, e não há como saber, pelo fixture, se o instante falta no payload REAL do BTP ou se o recorte do catálogo o perdeu | Produção revertida ao estado original (`git diff` limpo em `normalize.js`). Aberta a `DT-CTX-INSTANTE-AUSENTE-NA-PORTA-01` (Média) nos dois registries, com a pergunta que decide — o Audit Log do BTP emite `time` sempre? — e o gatilho: uma janela de 24 h do DEV contando registros sem instante. O caso `TC-AJ-PSH-3` passou a **proteger a convenção vigente** e a declarar o custo dela |
| F3 | 1 | **Alta** | **A sonda do A14 passou por motivo errado.** Ela chamava `normalize(raw, connectorType)` com os argumentos invertidos; a função lançou `ingest_unknown_connector` e o caso deu por provada uma recusa que não existia | Auto-aprovação clássica: o caso ficaria verde depois da correção e verde antes dela, sem nunca medir o defeito | A asserção passou a exigir a recusa **certa** (`code === 'field_required'` e o campo do instante nomeado), não qualquer exceção. Foi ela que pegou o erro na re-medição |
| F4 | 3 | **Média** | **O anti-join sozinho INVERTE o A63 em vez de corrigi-lo.** Com `paiVivo` na entrada de `AiTraces`, o trace passa a esperar o achado — mas o achado sai **depois** dele no mesmo sweep, e o trace fica órfão até o sweep seguinte | A correção declarada estaria aplicada e o defeito continuaria, uma janela atrasado | Entrou também `cascade` na entrada de `Findings`: o acessório sai **no mesmo ato** que o principal. Os dois juntos são o conserto, e é isso que a ordem declarada no cabeçalho do mapa promete |
| F5 | 1 | Média | **O cenário que o PLAN descreve para o A67 não alcança o defeito.** "Agregação material abaixo do limiar" é o caminho FELIZ da agregação, que já encerra a ordem corretamente; o `continue` mora nos cinco ramos de **exceção** (janela inválida, instante inutilizável, linha sumida, valor vazio, veredito que não conta) | A sonda escrita ao pé da letra passava verde e o item fecharia sem prova | `TC-AJ-CLS-1` passou a usar `distinctCount` com o campo vazio, que cai num dos cinco ramos. Medido: reprova antes, passa depois, e a mutação M5 o derruba |
| F6 | 1 | Info | O fixture do `TC-AJ-CLS-2` semeava `lastEventAt` a 400 min, dentro do corte de inatividade (`MAX_WINDOW_MINUTES` 1440 + 1 h de folga = 25 h): a linha nem era candidata | A sonda reprovava por motivo errado | Fixture a 48 h. A prova do item passou a ser a mutação M6, que o derruba |
| F7 | 1 | Info | As sondas `TC-WDG-4c` e `TC-AGG-SONDA-H10`, que a §4.1 do PLAN dá como "já saem vermelhas hoje", **não existem** no repositório — eram instrumentos da revisão, que rodaram fora dele | Nenhum, uma vez percebido: a §5.1 do PLAN já avisa que instrumento da revisão ≠ caso do repositório | O caso do A14 nasceu em `test/lib/test-normalize.js`, medindo o produtor direto em vez da cadeia inteira |
| F8 | 6 | Média | **O mapa de mutações do A147 estava mais errado do que o achado dizia.** Medida a `M-EXA-2` (decidir pelo contador materializado), ela derruba `TC-AGG-7`, `-8`, `-9`, `-10` e `-15`; o `TC-EXA-3`, que o mapa nomeava, fica **verde** | Quem for verificar a mutação pelo mapa mede o caso errado e conclui que a guarda sumiu | A linha passou a nomear `TC-AGG-15`, com a medição e a data na própria linha, e o `TC-EXA-3` declarado como verde sob ela |
| F9 | 1 | Info | A §5.3 do PLAN nomeia `test/lib/test-aggregate-matcher.js` para a sonda do A75, mas essa suíte é **node puro, sem banco**, e o caso precisa de `AggregateStates` semeado | Nenhum | O caso nasceu em `test/integration/test-aggregate-flow.js`, que tem `cds.test`. A injeção de `distinctJson` ilegível direto na linha é a que a própria §5.3 prevê |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-CTX-INSTANTE-AUSENTE-NA-PORTA-01 | 5 | Evento sem instante entra na época (1970) e nenhum consumidor declara o efeito. A recusa na porta (A14) foi implementada e revertida: 16 dos 55 payloads de referência do audit log não trazem `time`. **Gatilho:** colher 24 h do Audit Log do DEV e contar registros sem instante — zero ⇒ aplicar a recusa e completar os fixtures; mais que zero ⇒ decidir a representação do instante desconhecido (provavelmente schema). **Aceite:** `grep -c "new Date(0).toISOString()" srv/connectors/normalize.js` → 0, nenhuma suíte reprovando por instante ausente, e a decisão registrada com o número medido | Média | A pergunta que decide é externa ao repositório, e errar para o lado de recusar apaga quase um terço dos eventos de auditoria do cliente — irreversível |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> Entrega CRÍTICA (expurgo, watermark, decisão de classificação). **NÃO executar durante a entrega original** — consumir apenas se o comportamento em runtime divergir do previsto e a divergência não estiver explicada pelas dívidas declaradas.

**Categoria:** CRÍTICO

### Resumo de mudanças

- O schedule e o executor de arquivamento passam a atravessar o dia UTC sem evento.
- Falha ao ler overrides do tenant derruba o job ARCHIVE em vez de persistir `expiresAt` do default do tier.
- A entrada de `AiTraces` no expurgo ganha anti-join contra `Findings`.
- O leitor de env exige inteiro, nas duas cópias.
- Evento material encerra a ordem em matriz `firstMatchWins`; o ramo deferido passa pelo fecho; o reinício do conjunto de distintos é audível e grava `count` coerente.
- Evento sem instante é recusado na porta; o leitor de plataforma é um por processo.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Coluna DB | `mav_context_Sources.archiveWatermarkTo` | Avança através de um dia sem evento | `SELECT ID, archiveWatermarkTo FROM mav_context_Sources` |
| Coluna DB | `mav_context_ObjectRegistry.expiresAt` | Nunca derivado de default de tier com a plataforma fora | `SELECT status, expiresAt FROM mav_context_ObjectRegistry` |
| Consulta | traces órfãos | 0 linhas | `SELECT t.ID FROM mav_context_AiTraces t LEFT JOIN mav_context_Findings f ON f.ID = t.finding_ID WHERE t.finding_ID IS NOT NULL AND f.ID IS NULL` |
| Coluna DB | `mav_context_AggregateStates.count` | Igual ao tamanho do conjunto em regra de distintos | `SELECT count, LENGTH(distinctJson) FROM mav_context_AggregateStates` |
| Log | clientes `hdb` | 1 por processo | log do worker no boot e no shutdown |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno verificado | Source de verdade |
|---|---|---|---|
| driver de banco | `db.run(UPDATE …)` | `{ changes }` no SQLite, outra forma no HANA — sempre por `linhasAfetadas`/`affectedRows` | `srv/lib/classifier.js`, `srv/lib/job-queue.js` |
| `hdb` | cliente do platform-reader | exigido lazy dentro da fábrica; `require` do módulo não abre conexão | `srv/lib/platform-reader.js` |

### Sintomas esperados se quebrar

| Sintoma observável | Provável elo quebrado |
|---|---|
| Watermark pulando buraco real de janela | régua de `marcaOk` afrouxada além do dia seguinte |
| Job ARCHIVE em retry eterno | fail-closed do A11 alcançando caminho que a plataforma nunca responde |
| Achado que deixa de nascer | encerramento do A67 aplicado a matriz que não é `firstMatchWins` |
| `count` divergindo do conjunto | CAS gravando tamanho sem o token comparável |
| Evento legítimo recusado na porta | produtor recusando instante que existe em outro campo |

### Comandos de smoke profundo

```bash
# 1) watermark e expurgo no DEV (receita do runbook, container do tenant)
# 2) conexões do platform-reader no boot do worker
cf logs mav-ctx-worker --recent | grep -i "platform"
```

### Cobertura runtime conhecida

- **Suíte default:** `TC-AJ-ARC-1/3`, `TC-AJ-RET-1/2`, `TC-AJ-CLS-1/2/3`, `TC-AJ-PSH-1/3/5`, mais os `TC-ARC-*`, `TC-AGG-*` e `TC-EXA-*` que já protegiam o pipeline.
- **Opt-in / E2E:** nenhum cobre o expurgo sob volume de produção nem o watermark atravessando semanas.
- **Smoke manual obrigatório:** comportamento do `expiresAt` com a plataforma intermitente. Permanece na §4.3 da revisão como resíduo nomeado.
