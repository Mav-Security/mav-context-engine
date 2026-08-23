# PLAN — Contagem exactly-once do motor de agregação: livro de contribuições + lease por fonte (ADR-0036)

**TL;DR:** Materializa a [ADR-0036](../../architecture/adr/ADR-0036-contagem-exactly-once-livro-de-contribuicoes.md) e fecha a `DT-CTX-CLASSIFY-EVENT-LEASE-01` (🔴): entidade nova `AggregateContributions` — o livro exactly-once com PK natural `(matrix, rule, event)` — com a decisão de limiar **derivada do livro por travessia** (`COUNT` ≥ ponto de travessia) enquanto a janela não disparou; a compensação de contagem inteira sai do classificador (fica só o desfazer da marca de disparo sem achado); o expurgo do fecho passa a apagar **livro e estado juntos**, com re-qualificação e varredura de órfãos; exclusão mútua por fonte entra como **otimização** (entidade `ClassifyLeases`, claim em `cds.tx` própria, skip-if-held); e a **migração** das janelas vivas no deploy é decidida aqui (§3.7). Resultado observável: duas execuções concorrentes sobre a mesma fonte produzem contagem exata e 1 achado; falha na gravação do achado é retomada mesmo com `eq` e mesmo com eventos intercalados; replay dentro da vida da janela não reconta, replay pós-expurgo recomeça do zero. Frente derivada da DT, na onda do motor (entre M3 e M4).
**Status:** Executado *(aprovado pelo operador em 2026-08-21, no mesmo ato em que aceitou a ADR-0036)*

> **✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-08-22.** Entregue como planejado: livro `AggregateContributions` com PK natural `(matriz, regra, evento)`, decisão por travessia sobre o total do livro, compensação de contagem removida, purga em 3 fases, lease por fonte condicionado ao dialeto e migração one-shot executada no DEV. Suíte **52/52**, `npm run lint` 0 erros, `npm run lint:docs` exit 0, **9 mutações M-EXA discriminadas** com revert por hash. `DT-CTX-CLASSIFY-EVENT-LEASE-01` fechada — pela **terceira via**, não por nenhuma das duas opções que a própria DT registrava.
>
> **O que a execução ensinou.**
>
> 1. **Os dois smokes bloqueadores da ETAPA 0 pagaram-se sozinhos.** O da forma do `count(*)` confirmou a premissa; o da transação própria **derrubou** o desenho ingênuo do lease: `cds.tx` própria dentro da transação do job **trava** em SQLite (timeout medido de 5 s, write-lock de banco inteiro). Sem essa medição feita ANTES de codar, o lease teria travado a suíte inteira — e o gate por dialeto que a decisão previa não teria sido acionado por evidência, mas por acidente.
> 2. **A prova por mutação estava cega, e isso era o defeito mais perigoso da entrega.** A suíte escreve no `fd 2` e sai com 0 quando passa; o script capturava só o `stdout` no caminho de sucesso, então **mutação sobrevivente era indistinguível de crash**. Corrigido o instrumento, três mutações apareceram vivas — e cada uma virou trabalho real: faltava caso para o contador materializado divergente (TC-EXA-2b), o caso da travessia media ordem de processamento em vez de travessia (TC-EXA-3b reescrito), e a fase 2 do fecho parecia redundante.
> 3. **A suíte reprovou uma simplificação minha na hora.** Removi a fase 2 do fecho por "redundância com a varredura de órfãos"; o TC-EXA-7b caiu imediatamente: com um evento tardio revivendo a chave, o livro da era anterior ressuscitaria junto com o estado e a contagem continuaria de onde parou — contrariando o "recomeça do zero" que a semântica de janela promete. `recordedAt` não era enfeite: é o separador de eras.
> 4. **Um elo de runtime media a coisa errada.** O ELO6 lia a linha de lease depois do fecho e observava o valor do *release*: provava visibilidade entre conexões, nunca o **skip**. Refeito com duas execuções paralelas, mostrou o que interessa — uma delas foi pulada (`skippedByLease=true`), com o lease vivo legível de outra conexão.
>
> A lição que atravessa as quatro: **o instrumento de prova precisa ser auditado como o produto**. Duas vezes nesta entrega o que estava errado não era o código — era o teste, a mutação ou o probe que diziam que ele estava certo.
**Dependências:** [ADR-0036](../../architecture/adr/ADR-0036-contagem-exactly-once-livro-de-contribuicoes.md) (**Aceita** em 2026-08-21) · [ADR-0035](../../architecture/adr/ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md) (semânticas de janela/gatilho/disparo único/expurgo preservadas; **adendo em `## Observações` registrado no ato da aceitação da 0036**) · [ADR-0016](../../architecture/adr/ADR-0016-job-orchestration-unica.md) (decisão 4: exclusão mútua é política do estágio, nunca unicidade na fila) · M3 executada ([done/PLAN_CTX_MOTOR_AGREGACAO.md](PLAN_CTX_MOTOR_AGREGACAO.md)).
**Escopo:** Schema (2 entidades NOVAS + 1 índice — **schema change: `resources.tgz`!**) | Service lib (`classifier.js` — ramo aggregate + fecho; `retention.js`; `referential-integrity.js`) | Testes | Docs de API + adendo ADR-0035. **Sem app UI5.** **Sem worker novo.** **Sem tocar o dry-run** (permanece efêmero — P4).
**Arquivos afetados:**
- `db/schema.cds` — **NOVAS** entidades `AggregateContributions` (PK `matrix, rule, event` + `recordedAt`) e `ClassifyLeases` (PK `source`)
- `db/src/idx-aggcontrib-window.hdbindex` — **NOVO** índice `(matrix_ID, rule_ID, windowStart, groupHash)` para a decisão por COUNT e a purga conjunta
- `srv/lib/classifier.js` — contabilização vira INSERT arbitrado + decisão por travessia sobre o COUNT; compensação de contagem removida; **bloco de comentário `:384-397` reescrito** (hoje declara a DT e a semântica antiga); fecho com purga conjunta re-qualificada + varredura de órfãos; lease por fonte
- `srv/lib/retention.js` — `AggregateContributions` e `ClassifyLeases` em `RETENTION_EXEMPT`; justificativa de `AggregateStates` atualizada (o fecho passa a apagar duas entidades); condição sobre `RETENTION_EVENTS_DAYS` declarada
- `srv/lib/referential-integrity.js` — arestas novas: contribuições (`rule_ID`, `matrix_ID` → LIMPA), lease (`source_ID` → LIMPA)
- `srv/connectors/{scan,ingest,archive,watchdog}.js` — os 4 call sites passam `opts.tenant` ao `classifyPending` (habilita o lease; ausência = sem lease, P6)
- `test/integration/test-aggregate-flow.js` — TC-AGG-17/19 reescritos; casos TC-EXA novos
- `test/lib/test-retention-coverage.js` — inventário de índices ganha o novo (contagem 3 → 4)
- `docs/api/01_Motor_de_Regras.md` — a limitação declarada (linha ~218) sai; entra o contrato exactly-once + evidência + nota da travessia do `eq`
- `docs/architecture/adr/ADR-0035-...md` — **adendo datado em `## Observações` já registrado** (no ato da aceitação da 0036, 2026-08-21): total da métrica de contagem passa a derivar do livro; contador do estado = leitura de conveniência + ponto de serialização; custo por evento do livro aceito — a execução apenas verifica presença
- Registries de dívida — fechamento da `DT-CTX-CLASSIFY-EVENT-LEASE-01` via `/close-dt` na execução; emendas no ROTEIRO (marcador M3 cita "compensação devolvendo a contagem real", que deixa de existir) e no master (§346) no fechamento

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | ADR-0036 fixa: livro com unicidade `(matriz, regra, evento)`; decisão derivada do livro **por travessia** (r.2); serialização por escrita comum ao estado ANTES da decisão (r.2); conjunto de distintos idempotente por valor; exclusão mútua é SÓ otimização; livro morre com o estado | Nenhuma dessas escolhas é re-decidida na execução |
| P2 | A topologia transacional fica INTACTA: `classifyPending` continua rodando dentro da transação de quem o chama, e o contrato do parâmetro `db` continua `.run`-only | Proíbe transação por evento (alternativa rejeitada na ADR); os 4 wrappers de teste `{ ...db, run }` continuam válidos sem mudança |
| P3 | Semânticas da ADR-0035 preservadas: janela ancorada na época sobre o instante do evento; gatilho = N-ésimo na ordem de processamento; fire-once por `UPDATE ... WHERE fired = false`; expurgo por inatividade | A doc de API (linhas 216/219) continua verdadeira sem edição nesses bullets |
| P4 | O dry-run permanece efêmero (comentário em `srv/service.js:1050-1051`: "nada de AggregateStates é lido ou escrito") | O livro NÃO entra na simulação; `DT-CTX-DRYRUN-SAMPLE-ORDER-01` continua da M4 — esta frente não a reivindica |
| P5 | A unicidade do livro nasce como **PK composta natural** (forma de entidade) — pitfall §2.8: `@assert.unique` em elemento é inerte | A prova é o DDL gerado (`PRIMARY KEY` com as 3 colunas); estilo da casa `CooldownStates`/`AggregateStates` |
| P6 | Lease nunca bloqueia correção: sem lease adquirível (claim falhou/estourou timeout, `cds.tx` indisponível, `opts.tenant` ausente) a classificação SEGUE sem lease | O caminho degradado é o comportamento atual — mais lento, nunca errado. Contrapartida: a degradação é silenciosa, então o checklist exige guarda E call site do lease (§7) |

### 0.1 Correção de premissa herdada

A DT registra como opção 1 "reservar o evento" com o custo "crash perde a contribuição em silêncio", tratando crash e erro como um caso só — **não se verifica**: em **crash**, a `cds.tx` do job desfaz TUDO (claim, eventos ingeridos, efeitos parciais — `srv/worker/index.js:61` define o `withTenant` que embrulha **o job inteiro daquele tenant**, aberto por chamada em `loop.js:196` e `:253`), então crash já é atômico hoje; em **erro**, a tx COMMITA os efeitos parciais deliberadamente (`srv/worker/loop.js:156-175`: o `queue.fail` precisa persistir; o watchdog engole por fonte e segue, `srv/connectors/watchdog.js:200`). Os únicos perigos reais são **erro-parcial commitado** e **concorrência** — exatamente o que o livro cobre. Verificável: `grep -n "queue.fail" srv/worker/loop.js` e `grep -n "withTenant" srv/worker/index.js`.

---

## 1. Contexto

### 1.1 Estado atual

- `srv/lib/classifier.js:387-397` — o comentário declara a própria DT: o SELECT de pendentes (`:407-411`, predicado `source_ID + classifiedAt IS NULL`, **sem ORDER BY**) não reserva o evento, e o contador não tem idempotência por evento. O mesmo bloco (`:384-386`) afirma a semântica que este PLAN substitui ("o valor que decide o limiar é SEMPRE o que está no banco DEPOIS do incremento") — **a reescrita do bloco é entrega desta frente** (§4.3).
- Contabilização atual: incremento `count += 1` + releitura (`:540-546`), CAS de distintos por token `count` (`:516-518`), disparo condicional (`:556-558`), Finding (`:580-589`), marca `classifiedAt` por evento (`:636`).
- Compensação manual (a aposentar): `desfazerContribuicao` (`:94-120` + `DISTINCT_CAS_RETRIES` em `:70`), arrays `contribuicoes`/`disparosPendentes` (`:429-430`), pops de consumação (`:590`, `:596`), catch do evento (`:637-657`).
- Os 4 chamadores — SCAN `srv/connectors/scan.js:232`, INGEST `ingest.js:115`, ARCHIVE-replay `archive.js:448-450`, WATCHDOG `watchdog.js:263` — rodam em timers independentes (`srv/worker/index.js:142-148`) sem exclusão mútua; N instâncias CF multiplicam a sobreposição. O dedupe do evento sintético do watchdog NÃO evita o classify concorrente.
- Em produção o `db` recebido é SEMPRE uma `cds.tx` gerenciada aberta cobrindo o job daquele tenant (`worker/index.js:61`, `loop.js:145/196/253`); os eventos recém-ingeridos são escrita **não-commitada** dessa mesma tx quando a classificação roda (`scan.js:196-217→232`, `ingest.js:87-105→115`).
- Replay re-insere com o **ID original** do evento (`archive.js:430-432`) e chama classify ao final; replay de evento vivo é no-op por UNIQUE (`archive.js:442-445`). Nenhum caminho reseta `classifiedAt` para NULL (grep em srv/ → 0).
- `replayArchive` (`srv/service.js:1144-1169`) enfileira 1 job por objeto — 2 objetos da mesma fonte = 2 jobs possivelmente paralelos = classify concorrente **disparado pelo próprio produto**.

### 1.2 Problema

Duas execuções sobrepostas na mesma fonte contam o mesmo evento duas vezes (reproduzido por 2 caminhos independentes na revisão adversarial da M3): com `gte` a matriz alarma com metade dos eventos reais; com `eq` o total salta o valor exato e a janela emudece para sempre. A mitigação atual (compensação por evento) só cobre o retry da MESMA execução — concorrência continua descoberta, e a doc de API declara a limitação. O total persistido — a evidência do alarme — é inflável.

### 1.3 Objetivo (verificável)

- Duas execuções concorrentes sobre os mesmos N eventos pendentes → `AggregateStates.count = N` real, livro com N linhas, **1** achado (SQL bruto na cadeia §5.3).
- Falha na gravação do achado → disparo desfeito; retentativa emite o achado **com `eq`**, mesmo que outro evento do grupo tenha sido processado entre a falha e a retomada (travessia).
- Replay de evento dentro da vida da janela → "já contado", total inalterado; replay pós-expurgo → recomeça do zero (semântica da doc L219 preservada).
- `grep -n "desfazerContribuicao" srv/` → **0** e `grep -rn "DT-CTX-CLASSIFY-EVENT-LEASE-01" srv/` → **0** (a limitação sai do código junto com a compensação).
- Achado de agregação tem evidência: `SELECT EVENT_ID FROM ..._AGGREGATECONTRIBUTIONS WHERE (matriz, regra, janela, grupo)` lista exatamente os eventos que compuseram o total.

---

## 2. Modelo de dados

```cds
/**
 * ADR-0036: o LIVRO exactly-once da contagem de agregação. Uma linha por
 * contribuição de evento a uma janela/grupo; a PK natural (matrix, rule, event)
 * é o árbitro — quem insere conta, violação significa "este evento já contou".
 * A decisão de limiar deriva DESTE livro (COUNT, semântica de travessia),
 * nunca do contador materializado em AggregateStates. Morre JUNTO com o estado
 * da janela (mesma passada do fecho — livro que sobrevive ao estado
 * responderia "já contou" para uma contagem que recomeçou).
 */
entity AggregateContributions {
  key matrix      : Association to RuleMatrices;
  key rule        : Association to Rules;
  key event       : Association to Events;
      // Correlação com o estado — decisão por COUNT e purga conjunta.
      // Tipos comparáveis (nunca LOB — pitfalls §3.1b).
      windowStart : Timestamp not null;
      groupHash   : String(64) not null;
      // Instante de PROCESSAMENTO da contribuição: re-qualifica a purga
      // conjunta (contribuição recém-gravada por um revive concorrente do
      // fecho não pode morrer com a era anterior da janela — §3.5).
      recordedAt  : Timestamp not null;
}

/**
 * Exclusão mútua POR FONTE do estágio de classificação — OTIMIZAÇÃO, nunca
 * correção (ADR-0036 r.3): a exatidão vem do livro. Claim/renovação/release em
 * cds.tx PRÓPRIA (a escrita na tx do job só ficaria visível no commit — tarde
 * demais para excluir alguém). Expira por leaseUntil; holder é o fencing.
 */
entity ClassifyLeases {
  key source     : Association to Sources;
      holder     : String(36)  not null;   // identidade da execução (uuid); fencing das renovações
      leaseUntil : Timestamp   not null;   // expirado = adquirível por outrem
}
```

*(Tabela de campos por coluna omitida: os blocos CDS acima têm 4 e 3 colunas com tipo, obrigatoriedade e semântica comentada campo a campo — cumprem o papel da tabela do PLAN_GUIDE §3.4.)*

Índice novo `db/src/idx-aggcontrib-window.hdbindex`: `(matrix_ID, rule_ID, windowStart, groupHash)` — serve a decisão por COUNT e a purga conjunta (pitfall §3.7: DELETE em massa sem índice de apoio é seq scan). Entra no INVENTARIO de `test/lib/test-retention-coverage.js:135-154` com o predicado, e a contagem exata da linha 153 vai de 3 → 4.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `AggregateStates` | **Existente** | `db/schema.cds:605` (PK `matrix, rule, windowStart, groupHash`) |
| `CooldownStates` | **Existente** (molde de estilo) | `db/schema.cds:571` |
| `Findings` UNIQUE `(event, rule, matrix)` | **Existente** (gêmeo semântico da unicidade do livro) | `db/schema.cds:536` |
| `AggregateContributions` | **NOVA (criada neste PLAN)** | `db/schema.cds`, após `AggregateStates` |
| `ClassifyLeases` | **NOVA (criada neste PLAN)** | `db/schema.cds`, após `AggregateContributions` |
| `idx-aggcontrib-window.hdbindex` | **NOVO (criado neste PLAN)** | `db/src/` |
| `isUniqueViolation` sobre PK dentro da tx aberta | **Existente** (precedente exato no próprio laço) | `srv/lib/classifier.js:466-478` |
| COUNT via CQN | **Existente** (precedente triplo no repo, inclusive com `.where()`) | ETAPA 0 do PROMPT confirma a forma nos 2 dialetos |
| `desfazerContribuicao` (a remover) | **Existente** | `srv/lib/classifier.js:94-120` |

---

## 3. Arquitetura — decisões

### 3.1 Decisão de limiar: derivada do livro × incremento + releitura (atual)

| Critério | **A — COUNT do livro, por travessia (escolhida)** | B — incremento + releitura (atual) |
|---|---|---|
| Exatidão sob concorrência | Exata: cada evento conta 0 ou 1 vez (PK arbitra) | Inflável: sem idempotência por evento |
| Exatidão sob erro-parcial commitado | Exata: contar é 1 INSERT — não existe "meio efeito" | Exige compensação em cadeia |
| Recuperação de disparo interrompido | Garantida: travessia (`COUNT ≥ alvo` p/ `gte`/`eq`, `> alvo` p/ `gt`) — evento intercalado antes da retomada não "salta" o valor | Janela queimada sem compensação do `fired` |
| Custo por apresentação | 1 INSERT + 1 COUNT indexado **enquanto `fired = false`** (grupo pré-disparo tem ≤ limiar + margem linhas; após o disparo, custo zero) | 1 UPDATE + 1 SELECT |
| Evidência | O livro lista os eventos exatos do total | "Confie no número" |

**Opção B rejeitada:** é o desenho atual — o que a DT existe para corrigir.
**Opção A escolhida:** o contador materializado `AggregateStates.count` vira **display** no valor, mas a sua **escrita continua obrigatória** — é o ponto de serialização do grupo (ADR-0036 r.2). A semântica de travessia substitui a igualdade instantânea: o livro só cresce 1 a 1, então `COUNT ≥ alvo` implica que o total PASSOU pelo valor exato; o fire-once continua no `fired` condicional. Invariantes protegidos por mutação: M-EXA-2 (decidir pelo materializado), M-EXA-6 (remover a escrita de serialização), M-EXA-7 (igualdade estrita no lugar da travessia).

### 3.2 Por que NÃO transação por evento (registrado como alternativa na ADR)

Três fatos medidos matam a opção "rollback como compensação": (1) a tx do job **commita mesmo quando o classificador lança** (`loop.js:156-175` — o FAILED do job precisa persistir; o watchdog engole por fonte e segue); (2) os eventos avaliados são **escrita não-commitada da mesma tx** (`scan.js:196→232`, `ingest.js:87→115`) — uma root-tx nova por evento não os enxergaria e o estágio avaliaria o vácuo; (3) o contrato do `db` é `.run`-only (`classifier.js:319+`), e os 4 wrappers instrumentados dos testes (`test-aggregate-flow.js:182/416/456/509`) só expõem `run`. O livro dá a garantia **sem** fronteira transacional própria — a ADR registra a rejeição pelo argumento de acoplamento; os fatos medidos vivem aqui.

### 3.3 Ordem das operações por evento material (a serialização importa)

```
1. garantir linha de AggregateStates            (INSERT-or-exists — como hoje, :466-478)
2. INSERT AggregateContributions (matrix, rule, event, windowStart, groupHash, recordedAt=agora)
   ├─ venceu  → segue ao passo 3
   └─ violação de unicidade → "já contou": PULA 3, mas ainda executa 4 se fired=false
        (é a RETOMADA do disparo interrompido — ADR-0036 r.2)
3. UPDATE AggregateStates count += 1 (display) + lastEventAt   ← PONTO DE SERIALIZAÇÃO
        (ADR-0036 r.2): o row-lock do estado força a tx concorrente a esperar o
        commit desta — sem ele, duas txs em read-committed não veriam as
        contribuições uma da outra e uma rajada partida 2+1 entre txs poderia
        não disparar nunca. A ESCRITA é obrigatória; só o VALOR é display.
4. se fired=false: total = COUNT(*) do livro para (matrix, rule, windowStart, groupHash)
        decisão por TRAVESSIA: gte/eq → total ≥ value; gt → total > value
        (igualdade estrita reintroduziria a janela muda: evento intercalado
        entre a falha do achado e a retomada faria o total "saltar" o alvo)
   distinctCount: merge do conjunto ANTES da contribuição (idempotente por valor);
        total = tamanho do conjunto; veredito "repetido" com fired=false NÃO faz
        continue — segue para a decisão (retomada vale para as DUAS métricas)
5. cruzou → UPDATE fired WHERE fired=false (árbitro, como hoje) → vencedor INSERT Finding
```

O desfazer do disparo sem achado (catch do evento) **fica** — reduzido a `UPDATE fired=false WHERE fired=true` (~10 linhas); `desfazerContribuicao`, os arrays e os pops **saem** (~90 linhas): contribuição nunca se desfaz — ela registra um fato verdadeiro (o evento contou), e a retentativa retoma o disparo pelos passos 2→4.

### 3.4 Lease por fonte — entidade própria, `cds.tx` separada, skip-if-held

- **Onde**: adquirido DENTRO do `classifyPending` (cobre os 4 chamadores de uma vez — o watchdog chama classify mesmo quando o sintético deduplicou, `watchdog.js:263`). Política no estágio, nunca unicidade na fila (ADR-0016 decisão 4).
- **Como**: `cds.tx` PRÓPRIA e curta para claim/renovação/release, porque escrita na tx do job só fica visível a outros processos no commit do job (`job-queue.js` renew roda na tx aberta — fato medido): um lease invisível não exclui ninguém. **Atenção ao precedente**: `service.js:2383` (bumpCounter) abre a tx própria DEPOIS de a tx da request commitar (`:2360-2363`) — aqui a tx própria convive com a tx do job ABERTA e suja. Em HANA é inofensivo (locks de linha; a tx do job nunca toca `ClassifyLeases` — sem ciclo de deadlock); em **SQLite o write-lock é do banco inteiro** e o claim pode dar busy/stall — a **ETAPA 0 do PROMPT mede** (R7): erro rápido → P6 cobre; stall → lease condicionado a dialeto (HANA-only) e teste com SKIP declarado.
- **Semântica**: claim = `UPDATE ... SET holder, leaseUntil WHERE source = ? AND leaseUntil < agora` (INSERT se não existe; violação → releitura); vencedor classifica e renova por lote; perdedor **pula a fonte** (não espera, não falha — o dono cobre os pendentes); release best-effort no fecho; expirado = adquirível (crash não trava a fonte). Fencing: renovação/release condicionais a `holder = meu` — detentor obsoleto falha a renovação e aborta o laço **sem** desfazer nada (o livro protege a contagem).
- **O tenant** viaja em `opts.tenant` (novo, **opcional** — P6); os 4 call sites o preenchem a partir do ctx do executor. Como a degradação é silenciosa por desenho, o §7 exige o grep da guarda E dos 4 call sites.

### 3.5 Ciclo de vida do livro — purga conjunta re-qualificada e replay

O fecho do `classifyPending` (hoje `DELETE AggregateStates WHERE lastEventAt < cutoff`, `:675-677`) vira **três fases na mesma passada**, todas re-qualificadas no próprio statement (um revive concorrente entre as fases não pode ser atropelado — corrida declarada na §3.6):

1. **Estado primeiro, re-qualificado por chave**: `DELETE AggregateStates WHERE (chave) AND lastEventAt < cutoff` — estado revivido por um classify concorrente (lastEventAt fresco) sobrevive; `linhasAfetadas` diz quais chaves morreram de fato.
2. **Livro das chaves mortas, re-qualificado por idade**: `DELETE AggregateContributions WHERE (chave) AND recordedAt < <instante de início do fecho>` — contribuição recém-gravada por um revive entre as fases (recordedAt = agora) sobrevive com o seu estado recriado.
3. **Varredura de órfãos (autocura)**: `DELETE AggregateContributions WHERE NOT EXISTS (estado da mesma chave)` — cobre qualquer assimetria deixada por crash entre as fases, nesta ou em qualquer execução anterior. Custo controlado: correlaciona pelo índice novo e o conjunto morto é pequeno.

- **Replay de evento vivo** (`archive.js:442-445`): no-op por UNIQUE de Events — nunca chega ao livro.
- **Replay de evento expurgado e re-inserido com o ID original** (`archive.js:430-432`): janela ainda VIVA (livro presente) → "já contou", total intacto — correto; janela morta (livro expurgado junto) → recomeça do zero — exatamente a semântica documentada (doc L219).
- **Retenção de Events × livro**: por default a retenção de Events está **DESLIGADA** (`RETENTION_EVENTS_DAYS` default 0 — `srv/lib/retention.js:96-108`; knob em DIAS, decisão do operador, antiJoin só para Findings). A vida máxima de uma contribuição é ≈ **janela + inatividade ≈ até ~49 h** (24 h de janela máxima + 25 h de inatividade — o `lastEventAt` renova a cada contabilização do grupo). Com o knob ligado em ≥ 3 dias, nenhum Events morre antes do livro; com knob agressivo (< 3 dias), a contagem NÃO é afetada (o livro não depende do Events), mas a **evidência vira best-effort** (o `EVENT_ID` listado pode apontar evento expurgado) — condição declarada na justificativa EXEMPT.
- **Exclusão de Rules/RuleMatrices**: arestas `rule_ID`/`matrix_ID` do livro classificadas **LIMPA**, espelhando `AggregateStates` (`referential-integrity.js:91/107`) — o livro morre com a regra/matriz, junto do estado. `ClassifyLeases.source_ID` → **LIMPA** sob Sources. A aresta `event` não é enumerada pelo mapa (Events não é pai coberto — `test-referential-map.js:43-48`); a decisão de vida é a deste parágrafo.

### 3.6 Tabela de corrida

| Caminho | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|
| SCAN (job) | por cadência da fonte | `classifiedAt IS NULL` da fonte | contribuição + display/serialização + fired + Finding + classifiedAt |
| INGEST (job) | por push | idem | idem |
| ARCHIVE-replay (job; 2 objetos = 2 jobs paralelos) | por replay | idem | idem |
| WATCHDOG (política) | `policyIntervalMs` | idem | idem |
| Fecho (purga conjunta) | fim de cada execução | `lastEventAt < cutoff` (fase 1) / chaves mortas + `recordedAt` (fase 2) / órfãos (fase 3) | remoção estado+livro |

Corridas e quem vence:

| Corrida | Árbitro | Perdedor faz |
|---|---|---|
| 2 execuções apresentam o MESMO evento | PK do livro no INSERT | pula o efeito; reavalia limiar se `fired=false` (retomada) |
| 2 execuções apresentam eventos DIFERENTES do mesmo grupo | row-lock da escrita de serialização no estado → a espera vai até o commit do job vizinho (custo declarado em R2) → o COUNT da segunda vê as contribuições commitadas da primeira | — (ambas contam; quem observa a travessia dispara) |
| 2 execuções cruzam o limiar | `UPDATE fired WHERE fired=false` (linhas afetadas) — inalterado | não emite achado |
| fecho × classify concorrente revivendo a janela | re-qualificação em-statement das 3 fases (§3.5): estado revivido sobrevive à fase 1; contribuição nova sobrevive à fase 2; órfão de crash é curado pela fase 3 | — |
| claim do lease | `UPDATE ... WHERE leaseUntil < agora` em `cds.tx` própria | pula a fonte |
| detentor obsoleto × novo detentor | renovação condicional a `holder` | aborta o laço; livro protege o que já escreveu |
| retomada sob duplicata concorrente (dois retries simultâneos do MESMO gatilho) | duplicatas não escrevem a serialização, então o COUNT de uma pode não ver contribuição não-commitada da outra; o `fired` condicional impede achado duplo | pior caso: retomada adiada para a próxima apresentação — divergência aceita (nunca alarme duplo, nunca inflação; a travessia garante que ela não expira) |

### 3.7 Migração — janelas vivas no instante do deploy

No upgrade, toda `AggregateStates` viva tem `count > 0` e livro **vazio**; os eventos que a formaram já têm `classifiedAt` preenchido e **nunca** serão reapresentados — pela decisão nova, a janela decidiria por `COUNT = só os eventos novos` e poderia emudecer (perda silenciosa). **Decisão**: passo único pós-upgrade, por tenant, ANTES de reativar o fluxo: `DELETE FROM AggregateStates WHERE fired = false` (a janela não-disparada recomeça do zero — a MESMA semântica documentada do recomeço pós-expurgo, custo limitado à vida restante de uma janela, uma vez, num deploy) **mantendo** as `fired = true` (continuam suprimindo re-alarme de janela já alarmada; o `count` delas fica como display histórico). Executado e evidenciado na etapa de deploy do PROMPT (SQL + contagem antes/depois por tenant). Risco residual declarado em R8.

---

## 4. Implementação

### 4.1 `srv/lib/classifier.js` — contabilização (ramo `count`)

```js
// ANTES (:540-546) — incremento + releitura; igualdade instantânea; compensação manual
await db.run(UPDATE(AGGREGATE_STATES)
  .set({ count: { '+=': 1 }, lastEventAt: cds_now }).where(pk));
contribuicoes.push({ tipo: 'count', pk });
const relida = await db.run(SELECT.one.from(AGGREGATE_STATES).columns('count').where(pk));
valorAtual = relida?.count ?? 0;
// ... cruzaThreshold(valorAtual, agg.threshold)

// DEPOIS — o livro arbitra; a travessia decide; o contador vira display (escrita obrigatória)
let contou = false;
try {
  await db.run(INSERT.into(AGGREGATE_CONTRIBUTIONS).entries({
    matrix_ID: matrix.matrixId, rule_ID: entry.rule_ID, event_ID: event.ID,
    windowStart: windowStartIso, groupHash, recordedAt: cds_now,
  }));
  contou = true;
} catch (e) {
  if (!isUniqueViolation(e)) throw e;   // "já contou": segue para a retomada
}
if (contou) {
  // Display no VALOR; obrigatória como ESCRITA: é o ponto de serialização do
  // grupo (ADR-0036 r.2) — o row-lock ordena as txs concorrentes do grupo.
  await db.run(UPDATE(AGGREGATE_STATES)
    .set({ count: { '+=': 1 }, lastEventAt: cds_now }).where(pk));
}
if (!linha.fired) {
  const total = await contarLivro(db, cds, {
    matrix_ID: matrix.matrixId, rule_ID: entry.rule_ID, windowStart: windowStartIso, groupHash,
  });
  // TRAVESSIA, nunca igualdade instantânea (ADR-0036 r.2): o livro cresce 1 a 1,
  // então total >= alvo implica que o valor exato FOI atingido — mesmo que a
  // retomada só o observe depois (evento intercalado não emudece a janela).
  const cruzou = agg.threshold.op === 'gt' ? total > alvo : total >= alvo;  // gte e eq
  ...
}
```

`contarLivro` = `SELECT count(*)` via CQN (precedente triplo no repo, inclusive com `.where()`; a ETAPA 0 do PROMPT confirma a forma exata nos DOIS dialetos — proibido o fallback de materializar o grupo com `.length`). `cruzaThreshold` do matcher **permanece intacto** para o dry-run (avaliação evento-a-evento, onde a igualdade instantânea é correta).

### 4.2 `srv/lib/classifier.js` — ramo `distinctCount`

Ordem inverte a do `count`: **merge do conjunto primeiro** (CAS por token `count`, mecânica inalterada — idempotente por valor), **contribuição depois** (evidência + dedupe de reapresentação; violação → segue). **Mudança obrigatória no veredito `repetido`** (`:513`→`:537` hoje faz `continue`): com `fired = false`, o veredito `repetido` NÃO pula o evento — segue para a decisão com `total = tamanho do conjunto` (a retomada da ADR-0036 r.2 vale para as DUAS métricas; sem isso, a reapresentação do gatilho de uma regra distinct jamais reavaliaria o limiar). Decisão também por travessia.

### 4.3 `srv/lib/classifier.js` — desmonte da compensação + reescrita do comentário

Sai: `desfazerContribuicao` (`:94-120`), arrays `contribuicoes`/`disparosPendentes` (`:429-430`), pops (`:590/:596`); `DISTINCT_CAS_RETRIES` fica (o CAS do merge continua). O catch do evento (`:637-657`) reduz a: desfazer disparos pendentes (`UPDATE fired=false WHERE fired=true`) + rethrow. **O bloco de comentário `:382-397` é reescrito**: descreve o mecanismo da ADR-0036 (livro arbitra; decisão por travessia sobre o COUNT enquanto `fired=false`; contador = display + serialização) no lugar da limitação revogada — `grep -rn "DT-CTX-CLASSIFY-EVENT-LEASE-01" srv/` → 0 ao final.

### 4.4 `srv/lib/classifier.js` — fecho (purga em 3 fases) e lease

As três fases re-qualificadas da §3.5 no lugar do DELETE único (`:675-677`); claim/renovação/release do lease da §3.4 no início/fim do `classifyPending` (helper local `adquirirLease(cds, tenant, sourceId)` → `{ ok, holder }` | `{ ok: false, motivo }`; qualquer exceção/timeout → prosseguir sem lease — P6).

### 4.5 `srv/lib/retention.js`, `srv/lib/referential-integrity.js` e call sites

EXEMPT novo (≥ 20 chars) para as 2 entidades — o do livro nomeia o fecho, o critério (`recordedAt`/chaves mortas/órfãos) e a condição sobre `RETENTION_EVENTS_DAYS` (§3.5); justificativa de `AggregateStates` (`:148`) atualizada para "o fecho apaga estado E livro na mesma passada"; arestas LIMPA da §3.5; os 4 connectors passam `opts.tenant`.

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Ação | Esperado |
|---|---|---|---|---|
| TC-EXA-1 | happy: rajada cruza e o livro é a evidência | 3 eventos mesmo grupo, `gte 3` | classificar | 1 achado; `count=3`; livro com exatamente os 3 `event_ID` |
| TC-EXA-2 | **concorrência**: 2 execuções × mesmos pendentes | 2 eventos; interleaving instrumentado (molde TC-AGG-9) | 2 `classifyPending` | `count=2` (não 4); 0 achados — regressão da reprodução da revisão da M3 |
| TC-EXA-3 | erro pós-`fired` sem Finding → retomada com `eq` | `eq 3`; wrapper falha o 1º INSERT de Finding | classificar; reclassificar | após falha: `fired=false`, `count=3` (contribuição preservada); retentativa emite 1 achado |
| TC-EXA-3b | **travessia**: evento intercalado entre a falha e a retomada | TC-EXA-3 + 4º evento do grupo processado ANTES da retomada | reclassificar | 1 achado mesmo com `COUNT=4 > 3` — igualdade estrita emudeceria (M-EXA-7) |
| TC-EXA-4 | duplicata ainda reavalia o limiar | livro com 3 contribuições, `fired=false`, gatilho pendente | reclassificar | achado emitido pela retomada (INSERT duplicado → decisão mesmo assim) |
| TC-EXA-4b | retomada em `distinctCount` | regra distinct `eq 3`; disparo desfeito; gatilho pendente (valor JÁ no conjunto → veredito `repetido`) | reclassificar | achado emitido — o `continue` do repetido não pode engolir a retomada (M-EXA-8) |
| TC-EXA-5 | replay vivo não infla | janela viva; evento reapresentado (fixture com `classifiedAt` NULL) | classificar | total inalterado; 0 achados novos |
| TC-EXA-6 | replay pós-expurgo recomeça do zero | estado+livro expurgados; evento re-inserido com ID original, pendente | classificar | livro novo com 1 linha; `count=1` — semântica L219 |
| TC-EXA-7 | purga conjunta: nada órfão | estado inativo com 5 contribuições; e 1 contribuição órfã pré-plantada (simula crash antigo) | classificar (fecho) | estado E livro da janela morta somem; órfã plantada some pela fase 3; janela viva intacta |
| TC-EXA-7b | fecho × revive: re-qualificação | interleaving: revive (contribuição nova + `lastEventAt` fresco) entre as fases do fecho | fecho + classify | estado revivido e contribuição nova SOBREVIVEM (M-EXA-9) |
| TC-EXA-8 | lease: skip, expiry e fencing | lease vivo de outro holder; expirado; renovação com holder errado | classificar ×3 | (a) fonte pulada; (b) claim vence e classifica; (c) renovação falha e laço aborta sem desfazer livro |
| TC-EXA-9 | distinct: valor-idempotente + evidência | mesmo evento apresentado 2×, `distinctCount` | classificar ×2 | conjunto inalterado na 2ª; livro com 1 linha por evento |
| TC-EXA-10 | migração: one-shot limpa só o não-disparado | 2 estados pré-plantados sem livro: `fired=false, count=2` e `fired=true, count=7` | SQL da §3.7 | o primeiro some; o segundo fica (suprime re-alarme); janela nova conta limpa do zero |
| TC-EXA-11 | guardas de modelo | — | suítes existentes | TC-GRD-13 verde com as 3 arestas novas; retention-coverage verde com 2 EXEMPT + índice no inventário (3→4) |

Mutações de prova (revert por hash): **M-EXA-1** decidir sem inserir contribuição → TC-EXA-1/2; **M-EXA-2** decidir pelo `count` materializado → TC-EXA-3; **M-EXA-3** purga só do estado (livro sobrevive) → TC-EXA-6; **M-EXA-4** duplicata NÃO reavalia (`continue` no "já contou") → TC-EXA-4; **M-EXA-5** lease sem expiry → TC-EXA-8b; **M-EXA-6** remover a escrita de serialização → TC-EXA-2 na variante "eventos diferentes, mesma janela" (rajada 2+1 entre txs); **M-EXA-7** igualdade estrita no lugar da travessia → TC-EXA-3b; **M-EXA-8** restaurar o `continue` do `repetido` → TC-EXA-4b; **M-EXA-9** fases do fecho sem re-qualificação → TC-EXA-7b.

### 5.2 Reescrita de casos da M3

TC-AGG-17/19 provam hoje a compensação de contagem — passam a provar a retomada (asserções mudam: após a falha, `count=3` e não 2 — o evento CONTOU; só o achado ficou pendente). TC-AGG-20 (CAS de distintos) permanece válido. As mutações M-AGG-9/11 com âncoras no código removido são substituídas — registrar a substituição na tabela de findings do PROMPT.

### 5.3 Cadeia de observação — contagem exata no DEV (HANA), runtime obrigatório

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | DDL da PK composta do livro | `npx cds compile db/ --to sql` → `PRIMARY KEY (..., MATRIX_ID, RULE_ID, EVENT_ID)`; `tar -tzf gen/mtx/sidecar/_main/resources.tgz` lista a tabela nova | pitfall §2.8 / build |
| 2 | INSERT perdedor em HANA NÃO envenena a tx | probe: 2 conexões, mesma contribuição — a perdedora recebe unique violation e **continua** operando na mesma tx | R1: redesenhar para check-then-insert |
| 3 | concorrência real: 2 `cds.tx` paralelas, 3 eventos repartidos | SQL bruto: `COUNT(*)` do livro = 3; `SELECT COUNT(*) FROM ..._FINDINGS WHERE RULE_ID=?` = 1 | tabela de corrida §3.6 |
| 4 | retomada com `eq` + evento intercalado | probe da falha de Finding + 4º evento antes da retomada → achado sai (travessia) | §4.1 |
| 5 | purga em 3 fases | SQL bruto: 0 órfãos nas duas direções após o fecho; órfã plantada some | §3.5 |
| 6 | lease visível ENTRE conexões | claim numa conexão; segunda conexão lê `leaseUntil` futuro ANTES do commit do job da primeira | §3.4 — se invisível, a `cds.tx` própria não está commitando |
| 7 | migração one-shot | SQL antes/depois: `fired=false` sem livro somem; `fired=true` ficam | §3.7 |
| 8 | evidência | `SELECT EVENT_ID FROM ..._AGGREGATECONTRIBUTIONS WHERE ...` lista os 3 eventos da rajada | ADR-0036 r.4 |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Violação de unicidade DENTRO da tx do job envenenar a transação em algum dialeto | O caminho "já contou" quebraria o job | Precedente em produção desde a M3: INSERT-or-exists de `AggregateStates` (`classifier.js:466-478`) na mesma condição; **elo 2 da cadeia re-prova**; plano B: `SELECT` prévio + UNIQUE de backstop |
| R2 | Espera no ponto de serialização vai até o **commit do job vizinho** (não do evento) — lote de até 500; com o teto de runtime da fila, espera longa vira job FAILED + retry | Degradação ruidosa sob sobreposição pesada | Correção não sofre (o livro garante; o retry cobre); é exatamente a espera que o **lease torna rara** (razão de eficiência do lease); declarado também na §3.6 |
| R3 | `opts.tenant` ausente desliga o lease em silêncio (P6) | Lease 100% inerte sem nenhuma suíte acusar | Checklist §7 exige guarda E os 4 call sites por grep; TC-EXA-8 prova o mecanismo |
| R4 | Volume do livro sob inundação real (DDoS) | Storage/IO proporcional a eventos materiais | Vida ≤ ~49 h por janela (§3.5); custo declarado na ADR; inundação extrema → pré-agregação em buckets é evolução futura FORA deste PLAN |
| R5 | Forma do `count(*)` em CQN divergir entre dialetos | Decisão errada ou erro de sintaxe | Precedente triplo no repo; ETAPA 0 mede nos DOIS bancos; proibido materializar o grupo |
| R6 | Crash entre as fases do fecho | Assimetria estado×livro | Fase 3 (varredura de órfãos) é autocura na execução seguinte; janela morta que reconte exige nova travessia — sem alarme falso |
| R7 | Claim do lease em `cds.tx` própria com a tx do job aberta: em SQLite o write-lock é do banco inteiro (busy/stall) | Teste local trava ou lease inútil fora do HANA | **ETAPA 0 mede**; erro rápido → P6; stall → lease por dialeto (HANA-only) com SKIP declarado no teste |
| R8 | Migração (§3.7): janela não-disparada em voo perde a contagem parcial | Detecção adiada em ≤ 1 vida de janela, uma vez, num deploy | Alternativa (manter estados) emudeceria a janela INTEIRA — pior; decisão registrada, evidência antes/depois no elo 7 |

---

## 7. Checklist

- [ ] `npx cds compile db/ --to sql | grep -A4 "AGGREGATECONTRIBUTIONS"` → `PRIMARY KEY` com `MATRIX_ID, RULE_ID, EVENT_ID`
- [ ] `grep -n "AGGREGATE_CONTRIBUTIONS" srv/lib/classifier.js` → INSERT arbitral (guarda) **e** COUNT da decisão (call site)
- [ ] `grep -n "total > alvo\|total >= alvo" srv/lib/classifier.js` → decisão por travessia presente; `grep -n "=== alvo" srv/lib/classifier.js` → 0 no caminho do livro
- [ ] `grep -n "desfazerContribuicao\|contribuicoes.push\|disparosPendentes" srv/lib/classifier.js` → **0**; `grep -rn "DT-CTX-CLASSIFY-EVENT-LEASE-01" srv/` → **0**
- [ ] `grep -n "fired: false" srv/lib/classifier.js` → o desfazer do disparo continua existindo (única reversão)
- [ ] `grep -n "adquirirLease" srv/lib/classifier.js` → definição E chamada; `grep -n "tenant" srv/connectors/scan.js srv/connectors/ingest.js srv/connectors/archive.js srv/connectors/watchdog.js` → 4 call sites passando `opts.tenant`
- [ ] `grep -n "AggregateContributions\|ClassifyLeases" srv/lib/retention.js srv/lib/referential-integrity.js` → 2 EXEMPT + 3 arestas LIMPA
- [ ] `ls db/src/idx-aggcontrib-window.hdbindex` + inventário do teste com contagem 4
- [ ] `grep -n "ainda não reserva" docs/api/01_Motor_de_Regras.md` → **0**; nota da travessia do `eq` presente
- [ ] `node test/integration/test-aggregate-flow.js` → 0 fail; `npm test` → 0 fail; mutações M-EXA-1..9 discriminam com revert por hash
- [ ] Cadeia §5.3 no DEV com os 8 elos e outputs reais

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 1 | Entidades novas + índice (§2) | `db/schema.cds`, `db/src/idx-aggcontrib-window.hdbindex` |
| 2 | Decisões de retenção e integridade (§4.5) | `srv/lib/retention.js`, `srv/lib/referential-integrity.js`, `test/lib/test-retention-coverage.js` |
| 3 | Livro + travessia nos ramos count/distinct (§4.1–4.2) + reescrita do bloco `:382-397` | `srv/lib/classifier.js` |
| 4 | Desmonte da compensação + retomada (§4.3) | `srv/lib/classifier.js` |
| 5 | Purga em 3 fases no fecho (§4.4) | `srv/lib/classifier.js` |
| 6 | Lease por fonte (§3.4/§4.4) + `opts.tenant` nos 4 call sites | `srv/lib/classifier.js`, `srv/connectors/{scan,ingest,archive,watchdog}.js` |
| 7 | TC-EXA-1..11 + reescrita TC-AGG-17/19 + mutações M-EXA-1..9 (§5.1–5.2) | `test/integration/test-aggregate-flow.js` |
| 8 | Doc de API (limitação → contrato exactly-once + evidência + travessia) | `docs/api/01_Motor_de_Regras.md` |
| 9 | Verificar o adendo ADR-0035 `## Observações` (registrado no ato da aceitação da ADR-0036, 2026-08-21) | `docs/architecture/adr/ADR-0035-...md` |
| 10 | Suítes/lints; build com guarda `resources.tgz`; deploy DEV; **migração §3.7 por tenant com evidência**; cadeia §5.3; fechamento da DT via `/close-dt`; emendas ROTEIRO/master | — |

**Sem seção 9 (frontend):** a mudança não inclui app UI5 — consumo visual da evidência do livro (listar os eventos de um achado) é candidata natural à M4.
