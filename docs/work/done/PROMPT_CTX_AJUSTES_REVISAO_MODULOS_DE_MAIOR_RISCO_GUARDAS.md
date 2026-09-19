# PROMPT — Ajustes da revisão, ONDA 5: as guardas executáveis

**Ref:** [PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md](PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md) — a linha 5 da tabela de ondas na §3.3, as frentes **F5** (48) e **F7** (16) da §3.2, a **§4.3 inteira** (as 24 guardas, com sede, o que decide, self-test, cadeia e a tabela de ids), o §7 "ONDA 5 — guardas" e as etapas 26–28 do §8 são a fonte da verdade; este PROMPT executa, não re-decide. [§4 da revisão](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — evidência de cada achado.
**Pré-requisito:** ondas 0, 1, 2, 3 (os seis irmãos) e 4 fechadas — os dez PROMPTs em `docs/work/done/` e o PLAN com `onda 4 (TEXTO…)` ao lado do Status (conferido na ETAPA 0).
**Resultado:** 62 achados que hoje são afirmação em comentário, em norma ou em Status de PROMPT passam a ser decididos por **24 guardas executáveis** — cada uma com raiz por parâmetro, `coletar()`/`verificar()` separados, `selfTest()` no `main()`, piso anti-vacuidade, mensagem `arquivo:linha:` e entrada numa cadeia que o `lint` roda. A próxima entrega que quebrar qualquer uma delas reprova antes de chegar ao operador.

**Status (2026-09-14):** executado — ETAPAs 0–11 concluídas e validadas. Arquivado após checklist, suíte e runtime verdes; marco em DIVIDA_TECNICA_RESOLVIDA §49.

Categoria: **INSTRUMENTO**, com ampliação autorizada pelo operador em 2026-09-13 para F-G32/F-G33: corrigir a seleção de matrizes por ID no Wizard, descartar respostas atrasadas e adaptar a bancada ao contrato atual, reprovando execução incompleta. Correção instrumental de F-G39 aprovada pelo operador em 2026-09-14: autoprova da verificação de contagem antes da bateria. F-G40 e correções instrumentais dentro do escopo autorizados em 2026-09-14. Critério do operador: finding crítico exige decisão sua, reavaliação do PLAN/PROMPT ou geração de dívida técnica; defeito corrigível dentro do escopo é tratado e a execução segue. Contrato divergente mantém parada obrigatória. As guardas e suas provas continuam sendo o restante do escopo.

## Escopo medido (2026-09-13)

A §4.3 descreve 24 guardas. Três já existem e passam; onze existem e precisam de ampliação; dez nascem nesta onda.

| § | Guarda | Estado medido | O que esta onda faz |
|---|---|---|---|
| 4.3.1 | `scripts/check-harness.js` | **existe** (onda 1), em `lint:guardas` | nada |
| 4.3.2 | `scripts/check-autoprova.js` | não existe | **nova** |
| 4.3.3 | `scripts/medir-risco-revisao.js --self-test` | existe, 4 convenções | **amplia** para as 8 da tabela |
| 4.3.4 | `scripts/check-exports-sem-consumidor.js` | não existe | **nova** (regras a–f) |
| 4.3.5 | `scripts/check-env-params.js` | não existe | **nova** |
| 4.3.6 | `scripts/check-prompt-validacoes.js` | não existe | **nova** |
| 4.3.7 | `scripts/check-console-logger.js` | não existe | **nova** |
| 4.3.8 | `scripts/check-tx-fronteira.js` | não existe | **nova** |
| 4.3.9 | `scripts/check-testables.js` | não existe | **nova** |
| 4.3.10 | `scripts/gen-openapi.js --check` | **existe**, em `lint:docs` | **amplia** para todo `srv/*.cds` |
| 4.3.11 | `scripts/check-alias-quotado.js` | não existe | **nova** |
| 4.3.12 | `scripts/check-escrita-em-conector.js` | não existe | **nova** |
| 4.3.13 | `tools/check-i18n.js` | existe | **amplia** (a–d) |
| 4.3.14 | `tools/lib/chaves-properties.js` | não existe | **nova** (sede da gramática) |
| 4.3.15 | `tools/check-deps.js` | existe | **amplia** (a–d) |
| 4.3.16 | `tools/check-shared.js` | existe | **amplia** (coleta em todo controller) |
| 4.3.17 | `tools/check-verbos.js` | existe | **amplia** (todo `press` do manifest) |
| 4.3.18 | `tools/test-verbos-runtime.js` | existe | **amplia** (piso executável) |
| 4.3.19 | `tools/check-view-integrity.js` | existe | **amplia** (a–c) |
| 4.3.20 | `tools/check-ancoras.js` | não existe | **nova** |
| 4.3.21 | `tools/check-modelo-sem-leitor.js` | não existe | **nova** |
| 4.3.22 | `tools/check-ux.js` | existe | **amplia** (toast cru) |
| 4.3.23 | `tools/check-amd-unused.js` | não existe | **nova** |
| 4.3.24 | `tools/check-membros-sem-uso.js` | não existe | **nova** |

`lint:guardas` **já existe** no backend (`package.json:39`, chamando `check-harness.js`) e `lint` já o chama — as guardas novas entram nessa linha. No shell, `check:front` já é a cadeia.

## Diretivas de Implementação

1. **Contrato de guarda, as seis marcas** (molde `mav-context-engine-shell/tools/check-view-integrity.js`): raiz em `process.argv[2]`, `coletar()` com I/O e `verificar()` puro, `selfTest()` no `main()` **antes** da varredura, piso anti-vacuidade com saída ≠ 0, mensagem `arquivo:linha: o quê — o que fazer`, e entrada numa cadeia executada. Guarda sem as seis não está pronta.
2. **O `selfTest()` tem caso positivo E controle negativo.** O positivo é a mutação que a guarda existe para morder; o negativo é o falso positivo que a derrubaria por ruído. Guarda que só tem positivo passa a acusar o certo na primeira entrega legítima.
3. **Zero breaking changes** — nenhuma guarda nova pode reprovar a árvore limpa. Guarda que nasce vermelha só entra com a correção que a torna verde **no mesmo ato**, ou com a exceção declarada (comentário ao lado, não lista no script).
4. **Leitura antes de escrita** — ler o trecho antes de editar, no mesmo turno; ancorar por **símbolo**. As âncoras da §4.3 são de 2026-09-11 e os dois repositórios receberam quatro ondas desde então.
5. **Findings** — registrar na tabela `FINDINGS E DÍVIDA TÉCNICA` ao final de cada etapa, com a saída real. **Achado que a guarda nova encontrar na árvore é finding, não ajuste silencioso.**
6. **Premissas de framework** — nenhuma. As guardas são Node puro, sem CAP e sem UI5: é o que as torna executáveis em qualquer cópia.
7. **Contrato de retorno de lib externa** — `execFileSync` lança em exit ≠ 0 e o `stdout` vem no erro; guarda que chama processo externo trata as duas formas.
8. **A ordem é a prova.** Nas linhas `[sonda a criar]` da §4.3, a mutação **nunca rodou**: escrever a sonda e registrar a saída de hoje vem antes de escrever a guarda. Guarda cuja mutação ninguém rodou é promessa, não prova.
9. **Mutação no PRÓPRIO check.** Cada guarda declara, no seu `selfTest()`, a mutação que a desliga — e a ETAPA de mutações a executa de fora, como nas ondas anteriores.
10. **Mutação conferida por TEXTO** contra backup independente, `maxBuffer` explícito, linha de base verde exigida, id casado por palavra, âncora convertida para o fim de linha do arquivo.
11. **Uma bateria por vez**; nunca `npm test` do backend concorrendo com `npm run lint` do shell.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA; `completed` só com a validação verde.
3. **Read antes de Edit, no MESMO turno.**
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte o resultado-chave verbatim.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para** confirmar etapa verde, anunciar o próximo passo ou registrar finding não-crítico.
7. **Deploy não é parada** — ambiente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando, output esperado e bloqueador.
8. **RELATÓRIO FINAL** no formato do §10.4; git nunca (operador).

## Contexto

As quatro ondas anteriores corrigiram 100 e poucos defeitos. Esta escreve o que impede os próximos.

A diferença entre as duas coisas é o que a revisão mediu: **62 dos 304 achados eram regra afirmada e não executada** — um comentário que promete uma fronteira de transação, uma norma que diz "leitura estrita, sempre", um Status de PROMPT que declara 18 mutações e enumera 14. Nada disso reprova nada. A entrega seguinte quebra a regra sem que ninguém veja, e o defeito volta com outro nome.

Três armadilhas do instrumento aparecem repetidamente nas ondas 3 e 4, e as 24 guardas nascem sabendo delas:

**Vacuidade.** `check-deps` saía `OK` com zero referências verificadas (medido: `MP22`). Guarda sem piso aprova o vazio — e o vazio é exatamente o que acontece quando alguém move um diretório.

**Auto-aprovação.** Uma guarda que se mede pela própria cópia da regra não mede nada (foi o `montarOnInit` da onda 3.6, com a cópia textual do null-guard). Por isso o `selfTest()` roda **antes** da varredura, com corpus em memória.

**Redundância cega.** Duas camadas que barram o mesmo caso deixam as duas sem prova (F8 da onda 3.4, e de novo na 3.6). Onde a guarda nova cobre o que outra já cobria, o caso que discrimina tem de alcançar só uma delas.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

```bash
ls docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_*.md | wc -l    # 10
grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md | head -1   # onda 4 (TEXTO
grep -n '"lint:guardas"' package.json                                               # existe, chamada por lint
( cd ../mav-context-engine-shell && node tools/test-verbos-runtime.js 2>&1 | tail -2 )   # 236 casos, OK
```

### 0.1 A tabela de escopo é RE-MEDIDA

- [x] Para cada linha: `ls <sede>` → existe ou não, conforme a coluna. Divergência corrige a tabela **antes** de qualquer edição.

### 0.2 O estado de partida das guardas que nascem acusando

- [x] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/` → os três marcadores da §4.3.4 (regra e). Cada um é **decidido nesta onda** — consumido, removido ou registrado como DT com gatilho —, nunca herdado para a onda 6.

Divergência → **PARAR**.

**Runtime:** n/a (only static) — etapa de leitura/verificação.

---

## ETAPA 1 — O esqueleto comum das guardas (Complexidade: Média)

**Arquivos:** `scripts/lib/guarda.js` (novo), `mav-context-engine-shell/tools/lib/guarda.js` (novo).

As seis marcas da Diretiva 1 são as mesmas nas 24. O que varia é `coletar()` e `verificar()`; o resto — parsing de `--self-test`, piso, formato da mensagem, código de saída, sumário — é repetido. Uma sede por repositório, e as guardas a consomem.

**Cuidado declarado:** o esqueleto **não** pode esconder o piso. Guarda que herda `piso: 0` por omissão é guarda sem piso; o parâmetro é obrigatório e o esqueleto recusa a construção sem ele.

### Validação da Etapa 1

**Runtime:** `node scripts/lib/guarda.js --self-test` → exit 0, com o caso da construção sem piso reprovando.

---

## ETAPA 2 — Backend: as guardas de INSTRUMENTO (§4.3.2, §4.3.3) (Complexidade: Alta)

**Arquivos:** `scripts/check-autoprova.js` (nova), `scripts/medir-risco-revisao.js` (ampliação).

- **§4.3.2** — todo artefato que decide por outro código declara `selfTest()` **e** piso, e prova a chave pelo símbolo real. Os seis scripts que hoje não têm (`gen-index`, `gen-openapi`, `check-build-resources`, `lint-adr-principle`, `lint-doc-links`, `lint-regra-uma-sede`) são o corpus de partida: a guarda nasce acusando, e a etapa os dota **no mesmo ato** ou declara a exceção.
- **§4.3.3** — o `--self-test` do `medir-risco-revisao.js` passa de 4 para as 8 convenções da tabela (A27, A84, A104, A105, A106, A107, A124, A149).

### Validação da Etapa 2

**Runtime:** `node scripts/check-autoprova.js` → exit 0; `node scripts/medir-risco-revisao.js --self-test` → `8 convenção(ões)`.

---

## ETAPA 3 — Backend: símbolo morto e superfície sem leitor (§4.3.4) (Complexidade: Alta)

**Arquivos:** `scripts/check-exports-sem-consumidor.js` (nova), mais os arquivos que ela acusar.

As seis regras (a–f) da §4.3.4, com a convenção presa: levantamento por `require` real; comentário e string **não** contam como consumidor. É esta guarda que fecha a frente **F7** (16 símbolos mortos: A134–A140, B144–B152) e a invariante 11.

**Os três `PENDENTE-CONSUMIDOR` são decididos aqui** (regra e), cada um com o desfecho escrito:

| Marcador | Frente citada | Desfecho |
|---|---|---|
| `db/schema.cds:79` — `JobStatus.CANCELLED` | F6 (`PLAN_CTX_EVIDENCIA`, em `done/` desde 2026-08-09) | **Reapontado para IA-F5**, onde "cancelar job em execução" tem dono: ação MODIFICADORA do catálogo tipado (PLAN_CTX_MASTER §11.6 e Revisão 11). O símbolo segue comentado, agora com frente viva |
| `db/schema.cds:109` — `ChannelType.ANS`/`TENANT_SMTP` | F5b (`PLAN_CTX_NOTIFY_CANAIS_AVANCADOS`) | **Mantido**: a frente existe no PLAN_CTX_MASTER §8 e no ROTEIRO §4.6b, cujo item 1 manda ativar exatamente estes dois valores. A guarda o aceita sem ajuste |
| `srv/connectors/readers.js:15` — contrato de leitor de ESTADO | "frente ADR-0028" — não é frente, e o ADR está em Proposta | **Removido**: ali não havia símbolo comentado esperando consumidor, só a regra reenunciada. A sede da decisão e do gatilho é o ADR-0028 + ROTEIRO §4.5c, e o comentário passou a apontar para ela |

### Validação da Etapa 3

**Runtime:** `node scripts/check-exports-sem-consumidor.js` → exit 0 na árvore limpa; `node scripts/check-exports-sem-consumidor.js --diff HEAD` → vazio.

---

## ETAPA 4 — Backend: as guardas de CÓDIGO (§4.3.5, §4.3.7, §4.3.8, §4.3.9, §4.3.11, §4.3.12) (Complexidade: Alta)

**Arquivos:** `scripts/check-env-params.js`, `check-console-logger.js`, `check-tx-fronteira.js`, `check-testables.js`, `check-alias-quotado.js`, `check-escrita-em-conector.js` (todas novas).

Seis guardas, cada uma com a especificação da sua subseção. Todas entram em `lint:guardas` no mesmo ato em que nascem.

### Validação da Etapa 4

**Runtime:** `npm run lint:guardas` → exit 0, com as seis no encadeamento e cada uma imprimindo o próprio sumário.

---

## ETAPA 5 — Backend: as guardas de DOCUMENTO (§4.3.6, §4.3.10) (Complexidade: Média)

**Arquivos:** `scripts/check-prompt-validacoes.js` (nova), `scripts/gen-openapi.js` (ampliação).

- **§4.3.6** — as quatro regras sobre PROMPTs; corpus `docs/work/**/PROMPT_*.md`. Entra em `lint:docs`, depois de `lint-doc-links.js`.
- **§4.3.10** — `FONTE` deixa de ser um `.cds` e passa a ser todo `srv/*.cds`, um contrato por serviço.

**Cuidado declarado:** a §4.3.6 varre **também os PROMPTs desta frente**. Os quatro achados medidos (A83, A94, A95, A108, A148) estão em PROMPTs **arquivados**: corrigir documento em `done/` é reescrever história, e a decisão é da etapa — ou a guarda ignora `done/` (e a regra vale para o que vier), ou os PROMPTs arquivados ganham uma nota de correção datada. O que **não** pode é a guarda nascer vermelha e ser desligada.

### Validação da Etapa 5

**Runtime:** `npm run lint:docs` → exit 0.

---

## ETAPA 6 — Shell: a gramática de `.properties` e as ampliações de i18n (§4.3.13, §4.3.14) (Complexidade: Média)

**Arquivos:** `tools/lib/chaves-properties.js` (nova), `tools/check-i18n.js`, `tools/check-verbos.js`.

Uma gramática, dois consumidores: as duas guardas passam a responder o mesmo sobre o mesmo arquivo.

### Validação da Etapa 6

**Runtime:** `node tools/check-i18n.js` e `node tools/check-verbos.js` → exit 0, cada um com o próprio self-test verde.

---

## ETAPA 7 — Shell: as ampliações das guardas existentes (§4.3.15–§4.3.19, §4.3.22) (Complexidade: Alta)

**Arquivos:** `tools/check-deps.js`, `check-shared.js`, `check-verbos.js`, `test-verbos-runtime.js`, `check-view-integrity.js`, `check-ux.js`.

Seis ampliações, cada uma com a regra da sua subseção. O piso executável da bancada (§4.3.18) é o que torna a contagem de casos uma **afirmação**, e não um número impresso.

### Validação da Etapa 7

**Runtime:** `npm run lint` (shell) → exit 0; a bancada imprime `= N caso(s).` e o piso confere com a soma das parcelas.

---

## ETAPA 8 — Shell: as guardas novas (§4.3.20, §4.3.21, §4.3.23, §4.3.24) (Complexidade: Alta)

**Arquivos:** `tools/check-ancoras.js`, `check-modelo-sem-leitor.js`, `check-amd-unused.js`, `check-membros-sem-uso.js` (todas novas), `package.json` (`check:front`).

**Cuidado declarado:** estas quatro varrem código que quatro ondas acabaram de mexer. O que elas acusarem é **finding**, e cada acusação tem um desfecho escrito nesta etapa — corrigido, isentado com comentário ao lado, ou DT com gatilho.

### Validação da Etapa 8

**Runtime:** `npm run lint` (shell) → exit 0 com as quatro em `check:front`.

---

## ETAPA 9 — As mutações da onda (Complexidade: Alta)

Uma por guarda: a mutação **no próprio check** que a §4.3 declara, executada de fora, sobre cópia com backup independente. Cada uma tem de derrubar o `selfTest()` da guarda que ela desliga.

Mais as mutações `[sonda a criar]` da §4.3 que medem o PRODUTO (e não o instrumento), uma por id listado nas tabelas.

### Validação da Etapa 9

**Runtime (obrigatória):** tabela preenchida com a saída real em `.../onda5-mutacoes.txt`. Mutação sobrevivente é finding a corrigir e repetir dentro do escopo. Conforme autorização do operador em 2026-09-14, parar se exigir decisão sua, reavaliação do PLAN/PROMPT ou dívida técnica; contrato divergente mantém parada.

---

## ETAPA 10 — Validação consolidada (Complexidade: Baixa)

- [x] `npm test` (backend) → `0 fail`; `npm run lint` e `npm run lint:docs` → exit 0.
- [x] `( cd ../mav-context-engine-shell && npm run lint )` → exit 0.
- [x] Inventário nominal em `onda5-instrumentos-resultados.json` → 24 arquivos, 24 baselines verdes e 24 mutantes detectados; grep da palavra inclui auxiliares e comentários.
- [x] `npx cds compile db/schema.cds --to csn | sha256sum` → idêntico ao `csn-antes.sha256`.
- [x] `git status --porcelain` dos dois repositórios no anexo.

---

## ETAPA 11 — Sincronização de registries e arquivamento (Complexidade: Trivial)

**Arquivos:** `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` (cabeçalho), este PROMPT, `docs/INDEX.md` (gerado).

### 11.0 Inventário de `PENDENTE-CONSUMIDOR`

- [x] Os três marcadores da ETAPA 3 estão decididos; `grep -rn "PENDENTE-CONSUMIDOR"` devolve só frentes abertas.

### 11.1 Dívidas resolvidas/descartadas

- [x] O que a guarda de exports fechar sai dos registries no mesmo ato.

### 11.2 Dívidas novas residuais

- [x] Acusação de guarda nova sem desfecho vira DT com comando, output esperado e gatilho, nos dois registries.

### 11.3 Marco na RESOLVIDA

- [x] Nova seção `## §49 — Ajustes da revisão, onda 5: as guardas executáveis (…_GUARDAS)`, com a tabela das 24 (sede, o que decide, cadeia), os vereditos verbatim e a tabela de mutações. Acrescentar a linha ao índice.

### 11.4 Onda registrada no PLAN, PROMPT arquivado, PLAN fica

- [x] Status do PLAN → acrescentar `5 (GUARDAS, AAAA-MM-DD)`.
- [x] Mover este PROMPT para `docs/work/done/` e reescrever os links relativos no arquivo já movido; conferir com saída vazia.
- [x] `npm run gen:index`; nenhuma referência a `work/PROMPT_…_GUARDAS` fora de `done/`.

### Validação da Etapa 11

- [x] `npm run gen:index && npm run lint:docs` → exit 0.

**Runtime:** n/a (only static).

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas e da tabela de escopo | Baixa | somente leitura |
| 1 | O esqueleto comum das guardas, um por repositório | Média | `scripts/lib/guarda.js`, `tools/lib/guarda.js` |
| 2 | Backend: guardas de INSTRUMENTO (§4.3.2, §4.3.3) | Alta | `scripts/` |
| 3 | Backend: símbolo morto e superfície sem leitor (§4.3.4) — fecha a F7 | Alta | `scripts/`, mais o que ela acusar |
| 4 | Backend: guardas de CÓDIGO (seis) | Alta | `scripts/` |
| 5 | Backend: guardas de DOCUMENTO (§4.3.6, §4.3.10) | Média | `scripts/`, `docs/api/openapi/` |
| 6 | Shell: gramática de `.properties` e i18n (§4.3.13, §4.3.14) | Média | `tools/lib/`, `tools/` |
| 7 | Shell: ampliações das guardas existentes (seis) | Alta | `tools/` |
| 8 | Shell: guardas novas (quatro) | Alta | `tools/`, `package.json` |
| 9 | As mutações, uma por guarda — concluída | Alta | somente execução + anexo |
| 10 | Validação consolidada — concluída | Baixa | somente execução + anexo |
| 11 | Registries, marco, arquivamento — concluída | Trivial | RESOLVIDA, PLAN, este PROMPT |

**Ordem:** 0 → 1 → … → 11. A ETAPA 1 é pré-requisito de 2 a 8; a 9 vem depois de todas as guardas existirem.

## FINDINGS E DÍVIDA TÉCNICA

Preenchida durante a execução, uma linha por finding.

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F-G51 | 11 | Baixa | Runners de prova no anexo adicionavam seis avisos de console ao lint | Output dos runners usava console.log fora da convenção do backend | Corrigido para stdout direto; lint mantém os 25 avisos anteriores e zero erros |
| F-G50 | 10 (revisão) | Média | Detector de autoprova aceitava só chamada sem argumento | SelfTest legítimo com modo silencioso era acusado como inerte | Corrigido: chamada com argumento é reconhecida, declaração com argumento não conta como chamada. Autoprova e mutação 02 verdes |
| F-G49 | 10 (revisão) | Média | Medição executava autoprova apenas no modo --self-test | Modo completo não provava o instrumento antes de ler o Git | Corrigido: autoprova roda nos dois modos antes do Git/inventário; modo silencioso mantém relatório Markdown limpo. A149 reprovado antes de tocar o índice; controle sem as duas proteções regrava a cópia |
| F-G48 | 9 | Média | B62: a gramática tinha autoprova própria, mas os dois consumidores não a chamavam | Mudar o parser ainda mantinha check-verbos verde | Corrigido: i18n e verbos executam a autoprova compartilhada antes da varredura; B62 reprova por continuação fantasma |
| F-G47 | 9 | Média | A48 com await db.run(SELECT...) não era lido pelo scanner que só reconhecia await SELECT | Consultas novas por db.run passavam sem fronteira | Corrigido: ambas as formas são lidas; helpers recebem db apenas de chamadores sob cds.tx e do parâmetro do callback. Baseline: 28 consultas, zero violações; A48 reprova. Controles distinguem chamador fora da transação e db alheio ao callback |
| F-G46 | 9 | Média | A83 no Windows: bash fora do PATH gerava output vazio, tratado como zero; validação declarada zero poderia aprovar comando não executado | Falha de execução confundida com contagem legítima | Corrigido: Git Bash instalado é resolvido no Windows; apenas exit 1 com contagem recebe tratamento de zero acertos; erro de execução e saída não numérica reprovam. Prova externa A83 no anexo |
| F-G45 | 9 | Média | A105: levantamento textual ainda não cobria exports calculados e spread | Inventário incompleto de superfície exportada | Corrigido: medição e guarda carregam os módulos de produção; fixtures compilados em memória usam exports reais. Baseline da guarda: 169 arquivos, 467 exports, zero violações; mutação A105 reprova |
| F-G44 | 9 | Média | TC-GC-3 não conferia status e a retenção não tinha caso que acrescentasse estado à sede da fila | Dois testes discriminadores exigidos por A134/A140 faltavam | Corrigido: status por coluna de tabela e contexto do contrato, fábricas reais e resultado FILTERED; estado novo em queue.TERMINAL é expurgado em SQLite. Mutação de status e cópia literal dos estados reprovam |
| F-G43 | 9 | Média | A26: filtro de ADRs de lint-doc-links quebrado aprovava zero ADRs no mapa | Piso dos documentos não cobria o corpus de ADRs | Corrigido: piso 20 para ADRs ativas, antes da leitura do mapa. Filtro quebrado agora reprova com zero ADRs; lint-adr-principle também reprova |
| F-G42 | 9 | Média | i18n/shared não exercitavam suas regras em autoprova; deps varria disco antes da autoprova | Regressão do check poderia produzir resultado verde ou erro de coleta antes de provar a regra | Corrigido: fixtures puros em memória para i18n e redeclarações compartilhadas; deps roda selfTest antes da varredura. Mutações 13/15/16 reprovam por autoprova |
| F-G41 | 9 | Média | Fixtures de console, alias, transação e SDK usavam classificações prontas; autoprova podia perder o parser e continuar verde | Parser real não estava exercitado pelo discriminador | Corrigido: fontes cruas passam pelos mesmos leitores da coleta; motivos independentes evitam mascaramento entre regras. Mutações 02/07/08/11/12 reprovam por autoprova |
| F-G40 | 9 | Média (critério do operador, 2026-09-14) | Mutação externa da guarda 01, §4.3.1: `if (iBoot >= 0)` passa a `if (false && iBoot >= 0)`, desligando somente a recusa de `.unref()`. Baseline real: 69 suítes, exit 0. Controle sintético: 40 suítes com fecho, exit 0. Suíte com boot `.unref()` e `clearTimeout` preservado: guarda intacta exit 1; guarda mutante exit 0, com `self-test OK`. O fixture `test-unref.js` da autoprova também omite `clearTimeout`, e a regra que cobra a limpeza produz a mesma classificação esperada quando a recusa de `.unref()` é desligada | A autoprova não distingue duas violações diferentes, permitindo perder a proteção contra encerramento prematuro e ainda declarar cobertura verde. A mutação exigida pelo PLAN sobreviveu | **Corrigido e provado em 2026-09-14.** Cópia restaurada por backup independente, igualdade textual e fonte viva intacta conferidas. Provas: `onda5-mutacao01-harness.txt` e `onda5-mutacoes.txt` no anexo. Fixture de `.unref()` com `clearTimeout` presente e caso separado de limpeza ausente sem `.unref()`, conferindo o motivo específico de cada reprovação. Mutação 01 repetida: baseline 0, mutante 1 por autoprova. Os 24 instrumentos foram provados externamente; ETAPA 9 segue nas sondas por ID. ETAPAs 10–11 ainda não iniciadas |
| F-G39 | 9 | Crítica | Mutação externa exigida pela §4.3.18: desligar o laço `CASOS_DIALOGO` e substituir a expressão de `somaDasParcelas` por `casos`. Baseline: 236 casos, exit 0. Controle com o laço desligado e guarda intacta: 214 casos, exit 1, anuncia 236. Comparação adulterada com o mesmo laço desligado: 214 casos, exit 0, `OK — nenhum caso falhou (214 = soma das parcelas, piso 200).` Nenhuma autoprova detectou a adulteração da comparação | A bancada pode perder 22 casos e declarar cobertura completa; o piso absoluto de 200 não detecta essa perda. A guarda não resiste à mutação prevista no PLAN | **Corrigido com autorização do operador em 2026-09-14.** `verificarContagem` puro é usado pelo self-test antes da bateria e pelo fecho real; comparação tautológica e piso absoluto desligado reprovam exit 1 pelo controle correspondente. Laço real de 22 diálogos desligado executa 214 e reprova anunciando 236. Baseline: 236 casos sem falhas, lint completo exit 0. Cópias restauradas, backups independentes e fonte viva intacta. Provas: `onda5-fg39-mutacao-corrigida.txt` e `onda5-fg39-shell-lint-corrigido.txt` no anexo; ETAPA 9 retomada |
| F-G38 | 8 | Média | Guarda de membros acusa 36 ocorrências após os controles de ruído: sete resets sem chamador, registros sem asserção de leitura, export de versão sem consumidor e métodos de dublê sem chamada no produto | Superfícies instrumentais e resets ativos sem consumidor declaram cobertura que não existe | Corrigido: sete resets sem consumidor e dados instrumentais sem leitor removidos; `nLinhasBase` consumido no sumário. Métodos dublados preservam seus resultados. Baseline da guarda exit 0, sondas B147/B148/B150/B151/B152 detectadas; runtime 236 casos sem falhas e lint completo exit 0. Evidências: `onda5-etapa8-membros-primeira.txt`, `onda5-etapa8-sondas-depois.txt` e `onda5-etapa8-shell-lint.txt` |
| F-G37 | 8 | Média | A primeira análise de membros confundia declaração de função com chamada, marcador dentro de string com comentário, template com texto morto e divisão após `)` com início de regex. Falsos positivos caíram de 44 para 26 antes de restringir campos de registro | Ruído do instrumento acusava variáveis efetivamente lidas e escondia o código após uma divisão | Corrigido no mascaramento do shell e no leitor lexical: autoprova do esqueleto com 11 casos; membros com quatro mutações e cinco controles, incluindo template e marcador em string. Nenhum finding crítico ou contrato divergente foi dispensado |
| F-G36 | 8 | Média | Primeira execução de `check-modelo-sem-leitor`: 22 ocorrências. Ao restringir a projeção ao registro entregue ao modelo, quatro campos adicionais de `_resolveMatrix` foram acusados (`description`, `status`, `publishedVersion`, `origin`), total 26. Um `status` lido de outro registro fazia a primeira regra considerar usado o `status` da matriz | Escritas sem leitor e projeções sem uso sobrevivem; homônimos de outros registros ocultam B129 | Corrigido: escritas e defaults sem leitor removidos, projeções reduzidas aos campos consumidos. Autoprova distingue registros diferentes. Baseline exit 0, sondas B128–B131 detectadas e lint completo exit 0. Evidências: `onda5-etapa8-modelo-primeira.txt`, `onda5-etapa8-sondas-depois.txt` e `onda5-etapa8-shell-lint.txt` |
| F-G35 | 8 | Média | `check-ancoras`: 16 citações numéricas sem símbolo explícito em comentários e duas normas vivas, incluindo B103/B105 e referência à fonte externa de Routing. `check-amd-unused`: 66 fontes JS canônicas, zero ocorrências | Referências numéricas envelhecem sem prova do conteúdo; fonte externa não faz parte do corpus local | Corrigido: referências por arquivo e símbolo, preservando o conteúdo técnico; baseline das duas guardas exit 0 e sondas B103/B105/B144 detectadas (`onda5-etapa8-sondas-depois.txt`); a guarda mantém o erro para citação numérica sem símbolo. Sondas B103/B105 escritas antes da guarda; baseline e cópia com 12 defeitos passam nos checks antigos de dependências e comportamento, registrados em `onda5-etapa8-probe-base.txt`, `onda5-etapa8-probe-mutante.txt` e `onda5-etapa8-sondas-antes.txt` |
| F-G34 | 7 (retomada autorizada) | Média | Depois de completar a bancada, TC-AJ-SHC-47h chamava `_ensureSource` para conferir a seleção obrigatória de grupo; o fluxo atual conecta a fonte no passo 0 e valida o grupo no passo 1 | O caso reprovava o fluxo correto e não exercitava a validação do campo do grupo | **Corrigido.** O caso agora coloca o passo 1, chama `_validarPassoCorrente` e exige retorno false e marcação de `systemSelect`; a recusa de candidata ausente continua exercitada. Bancada: **236 = soma das parcelas, piso 200**, zero falhas, exit 0 |
| F-G33 | 7 (reconferência da retomada) | Crítica | Execução isolada de `node tools/test-verbos-runtime.js`: **PROCESS_EXIT=0; FAILs=3; fecho=false**. TC-ONB-1, TC-ONB-2 e TC-ONB-3 chamam `onPackSelect`, ausente no controller atual. O processo encerra antes da linha final de contagem e do piso; a cadeia continua em `check-fe-routing` e `check-dist`. Evidência: `onda5-retomada-verbos-runtime.txt`, no diretório de anexos deste PLAN | Exit 0 aprova uma execução incompleta com falhas explícitas. O piso existente não é alcançado, portanto não prova a quantidade executada | **Corrigido com autorização do operador.** `beforeExit` reprova a ausência de fecho; cada caso reprovado já fixa exit 1; o erro da função assíncrona é tratado. Bancada completa: 236 casos, zero falhas, exit 0. Sondas externas: promessa pendente, caso reprovado e erro assíncrono saem 1; baseline da cópia sai 0. Backup independente e restauração conferidos por texto. Evidência: `onda5-retomada-fecho-mutacoes.txt` |
| F-G32 | 7 (reconferência da retomada) | Alta | `Wizard.view.xml` liga a lista `{wiz>/matrizes}` a `.onSelecionarMatriz`; `_carregarMatrizes` produz linhas com `ID`, sem `packId`. O handler ainda lê `oPack.packId` e grava `/selectedPackId`, sem chamar `_selecionarMatriz`. Sonda em Node/VM invocando o **controller real** com `{ID:'MATRIZ-NOVA'}`: nenhuma chamada de `_selecionarMatriz`, `/matrix` fica null, `/matrizSelecionadaId` mantém `MATRIZ-ANTERIOR` e `/selectedPackId` recebe undefined. Evidência: `onda5-retomada-selecao-matriz.txt` | O clique da lista não resolve a matriz selecionada; os destinatários podem deixar de carregar ou permanecer associados à escolha anterior. A atualização da branch mudou o contrato assumido pela bancada | **Corrigido com ampliação autorizada pelo operador.** Handler extrai ID e delega a `_selecionarMatriz`; a limpeza para o polling e descarta os dados anteriores. Geração da seleção protege matriz e destinatários de respostas atrasadas, inclusive A → B → A. Repetição da mesma matriz resolvida mantém estado. TC-ONB-1 a TC-ONB-7 passaram no controller real; incluem erro de leitura e digest default. Evidência: `onda5-retomada-verbos-corrigido.txt` |
| F-G31b | 7 (reconferência da retomada) | Média | Após resolver o ESLint, `check-shared` acusou 18 cópias defasadas; após o primeiro rebuild, `check-i18n` acusou `actionBack`, `busy.loadingPacks` e `err.pickPack` sem leitor, além de `pack.alreadyInstalled` ausente | A cadeia não fechava sobre a árvore atual; o estado de conteúdo já instalado mostraria uma chave crua | **Corrigido.** Removidas as três chaves sem leitor nos dois idiomas; adicionada a tradução de `pack.alreadyInstalled` nos dois bundles. `check-i18n`: **1252 chave(s)** e **OK**. Rebuild completo: **9 de 9 app(s)** e **1 pacote(s)**, `check-dist` **OK**, exit 0. GNU Make existente usado via PATH da sessão; nenhum deployment. Evidência: `onda5-retomada-build.txt` |
| F-G31 | 7 (reconferência da retomada) | Alta | `npm.cmd run lint`, na raiz de `mav-context-engine-shell`, saiu **1**, com **57 erros, 0 warnings**: 9 `no-undef` em `Wizard.controller.js:435–458` (`bOk`, `STEP_TARGETS`, `STEP_REVIEW`), 2 em `SourcesListExt.js:407,412` (`MessageToast`), 1 função sem uso em `tools/check-i18n.js:63` (`leiaSeExistir`) e 45 globals de Node ausentes em `tools/lib/chaves-properties.js` e `tools/lib/guarda.js`. `eslint.config.js` configura Node apenas para `tools/*.js`. A escrita de `/canContinue` no Wizard não tem leitor em seu `webapp/`, medido por `rg -n 'canContinue' apps/ctx-onboarding/webapp -g '*.xml' -g '*.js'` | A última etapa declarada verde deixou de satisfazer sua validação; `_recompute` alcança identificadores indefinidos. Sem linha de base verde, não há prova de regressão nem habilitação para as mutações | **Corrigido com autorização do operador nesta retomada.** Removido o cálculo sem leitor de `canContinue`, preservada a validação no clique, usada `ApiError.ok` nas duas chamadas, removida `leiaSeExistir` e incluído `tools/**/*.js` no escopo Node do ESLint. `npx.cmd eslint .` saiu **0**; `test-models-onboarding` passou nos sete casos. A reconferência completa permanece pendente por F-G32/F-G33 |
| F-G30 | 7 | Alta | `check-deps` verificava 208 referências e **pulava três formas inteiras**: `loadFragment('Curto')` do corpo comum (40 chamadas), `Fragment.load({ name: CONSTANTE })` (4) e `viewName` curto de alvo de rota (7) — todas por não começarem pelo `sap.app.id`. Medido: `MP21` (typo `MatrixObjectPge`) e `MP22` (raiz sem `webapp/`, 0 referências e OK) **sobreviviam** | Um `viewName` com typo derruba a rota em runtime com build e lint verdes; e "nada verificado" era indistinguível de "tudo resolve" | As três formas resolvidas (208 → **265** referências), mais `selfTest()` (5 mutações, 2 controles) e piso de 50. `MP21` e `MP22` agora **morrem**, com reversão conferida por texto |
| F-G29 | 7 | Alta | `semRuido` do `check-view-integrity` **apagava** o comentário em vez de branqueá-lo, deslocando todo número de linha depois dele: a primeira execução das regras novas acusou em `:31` um controle que está em `:64` | Mensagem com linha errada manda o leitor para outro ponto do arquivo — pior que mensagem sem linha, porque parece precisa. O defeito alcançava também as regras de id que já existiam | O trecho vira espaço preservando `\n`; as linhas voltaram a bater (`:64`, `:25`, `:109`, `:145`) |
| F-G28 | 7 | Alta | Três regras novas no `check-view-integrity`: (a) `fieldError("id")` sem id correspondente nas views do MESMO app; (b) lista ligada ao serviço sem `growing`; (c) controle que liga `busy` sem `busyIndicatorDelay="0"` | O core só marca o campo quando `byId` resolve e **não tem `else`**: id errado não marca nada e não loga nada. Sem `growing`, a lista pede a coleção inteira; sem o atraso zero, a tela parece travada por 1 s | 6 pontos corrigidos (5 `busyIndicatorDelay="0"` + 1 exceção declarada na tabela de artefatos de UMA extração). `ML18` (id inexistente) morre. Self-test 4+2 → **8 mutações + 5 controles** |
| F-G27 | 7 | Média | A regra (b) acusou 18 listas na 1ª medição — 17 delas ligadas a modelo JSON **local** (`{ui>/linhas}`, e a forma objeto `{ path: 'wiz>rows' }`), onde `growing` não significa nada | Ruído desliga guarda; e a forma objeto passava por binding de serviço nas duas leituras | A regra vale só para o modelo PADRÃO (o serviço OData), nas duas formas de binding. 18 → 2 acusações reais |
| F-G26 | 7 | Alta | `check-shared` procurava redeclaração de método do core **só no `BaseController.js`**, e a regra que o próprio cabeçalho ② enuncia é "qualquer controller". Quatro apps redeclaram `onNavBack` num controller de página, sem marcador | Redeclaração calada exatamente onde ela faz estrago: a correção seguinte no core não alcança o app | A coleta varre `controller/` e `ext/` inteiros; os quatro `onNavBack` ganharam `OVERRIDE-INTENCIONAL` com o motivo (confirmação de descarte em 2, volta hierárquica por rota em 2). Overrides declarados: 4 → 10 |
| F-G25 | 7 | Alta | `check-verbos` conferia **7** `press` (a lista fixa do `ctx-sources`); os manifests declaram **29**. O FE resolve o handler NO CLIQUE: método renomeado deixa o botão mudo, sem erro de build, sem console, sem falha de suíte | 22 botões sem ninguém conferindo se o handler existe | Regra R6: todo `press` de qualquer manifest resolve em módulo + método existentes, com piso de 10. Três mutações novas no self-test (10 → 13) |
| F-G24 | 7 | Média | A bancada `test-verbos-runtime` imprimia a contagem de casos e **nunca a comparava** com nada: o `OK` olhava só falhas, e um bloco inteiro desligado por um `return` cedo passaria verde medindo metade | Bancada que anuncia 236 e roda 100 é a forma mais silenciosa de cobertura falsa | O número executado passou a ser comparado com a SOMA DAS PARCELAS que a própria bancada imprime, mais piso absoluto de 200 (ela nasceu com 172 e cresceu a cada onda). Saída: `236 = soma das parcelas, piso 200` |
| F-G23 | 6 | Alta | A regra (b) — "chave sem leitor" — acusou **487 chaves vivas** na primeira medição. Este shell lê texto por sete formas, e enumerá-las uma a uma não funciona: `{@i18n>x}` nas anotações, `{{x}}` no manifest, `this._t("x")`, `this.i18n("x")`, `text(oBundle,"x")`, montagem por prefixo (`"metric." + m`) e por sufixo (`sBase + ".title"`), e o binding de EXPRESSÃO com `>` escapado (`${i18n&gt;x}`) | Guarda que acusa o correto é desligada; e apagar as chaves acusadas deixaria texto cru em produção (4 no `ctx-notify` só pelo binding escapado) | O teste de leitor passou a ser largo — "o NOME da chave aparece como literal no código do app", com comentário fora — mais prefixo e sufixo montados. 487 → **9 acusações**, todas reais, incluindo as 4 que a revisão já nomeara (B145/B146) |
| F-G22 | 6 | Alta | `apps/shared/i18n/shared.properties` — a fonte canônica das chaves do core — **não tem `appTitle` nem `appSubTitle`**, e o `ShellHeader.fragment.xml` + `base-controller-core.js:244` as pedem em todo app | App que não declarar o par mostra a CHAVE CRUA no alto da tela. Era o que a `MP6` media: apagar as duas dos dois bundles de um app saía 0 nas duas rodadas | As duas entraram no bundle canônico como **fallback do produto**, com o motivo escrito (o texto é por app, e cada app o sobrescreve). 7 chaves sem leitor saíram dos bundles (14 linhas, pt+en) |
| F-G21 | 6 | Média | `CHAVES_DO_CORE` era lista literal — uma segunda sede que envelheceu em silêncio; e `session-guard.js` tem dicionário PRÓPRIO embutido (para funcionar com a sessão morta), cujo `_t()` não é leitura de bundle | Varrer o compartilhado inteiro sem distinguir os dois casos cobrava de todos os 9 apps cinco chaves que nenhum bundle deve ter | A lista virou varredura de `apps/shared/`, e o critério é estrutural: arquivo com `function _t(` + `_texts` tem dicionário próprio. Nada de lista por nome |
| F-G20 | 6 | Média | Duas gramáticas de `.properties`: `check-i18n` aceitava `chave : valor` e `check-verbos` não — o mesmo bundle saía 0 numa e 1 na outra (`ML28`). E o cabeçalho do `check-i18n` prometia tratar linha de continuação sem tratá-la | Duas respostas para a mesma pergunta sobre o mesmo arquivo; e a continuação viraria chave fantasma no primeiro bundle que a usasse | Sede única `tools/lib/chaves-properties.js` com self-test próprio (5 formas + continuação sem fantasma + linha correta); as duas guardas a consomem |
| F-G19 | 5 | Alta | `M-A-12d` **re-executada no repositório vivo** antes de escrever a ampliação (Diretiva 8): elemento novo em `Systems` de `srv/service.cds` → `gen-openapi --check` saiu **0**. O gerador olhava um `.cds` só (`ai-service.cds`), e o contrato do serviço principal **não existia** | Todo o `MainService` fora do contrato publicado: mudança de superfície do produto sem nada acusar | `FONTE` virou todo `srv/*.cds` que declara serviço; `docs/api/openapi/main.v1.json` (427 KB) passou a existir. A mesma mutação agora **sai 1**, com reversão conferida por texto |
| F-G18 | 5 | Alta | `gen-openapi.js` tinha um `selfTest()` completo e **nunca o chamava** — o eslint dizia "defined but never used", o `check-autoprova` dizia OK | Autoprova inerte é pior que nenhuma: ela aparece no arquivo e cala a pergunta. E a guarda que deveria cobrar isso aceitava a DECLARAÇÃO | `check-autoprova` passou a exigir a CHAMADA (`chamaSelfTest`), com lookbehind separando-a da declaração — sem ele, `function selfTest() {` casa com qualquer regex ingênua de chamada, que foi o 1º resultado falso. `gen-openapi` agora roda o self-test antes de compilar. Caso TC-GRD-A5 |
| F-G17 | 5 | Média | A regra (b) ingênua (qualquer "N mutações" × todos os ids `M-*` do arquivo) acusou 53 linhas, quase todas em PROMPTs **arquivados**; e a notação de FAIXA (`M-AREA-1..12`) contava 3 ids onde há 12 | Ruído sobre documento histórico, e acusação de quem enumerou certo | A comparação passou a ser dentro da MESMA linha, a faixa é expandida, e o corpus é só `docs/work/` — o par arquivado é o registro do que foi medido, e editá-lo para satisfazer guarda escrita depois falsificaria a medição. Casos TC-GRD-P1 a P3 |
| F-G16 | 5 | Média | A regra (a) — re-executar os `grep -c` declarados — **não pode** rodar na cadeia: PROMPT ainda não executado descreve, de propósito, um estado que não existe, e o `- [x]` de checklist não é usado neste repositório (0 caixas marcadas em 4 PROMPTs abertos e no TEXTO arquivado) | Colocá-la na cadeia deixaria `lint:docs` permanentemente vermelho | (a) virou modo OPT-IN (`--prompt <caminho>`), que é a triagem da última ETAPA de todo PROMPT (TEMPLATE_PROMPT N+1.0); (b) (c) (d) ficam na cadeia. O caso TC-GRD-P4 roda (a) contra o PROMPT desta onda |
| F-G15 | 4 | Alta | `console` como **valor** em 57 sítios de 31 arquivos de runtime (`logger = console`, `{ logger: console }`, `f(creds, console)`). O `no-console` do ESLint só inspeciona acesso membro, então os 57 passavam verdes | Log fora do transporte do CAP: sem nível, sem área, sem o formato que o runbook procura no `cf logs` | Todos trocados por `cds.log('<módulo>')` declarado no topo (cap-backend §2.4). Seis arquivos ganharam `const cds` duplicado no caminho — a detecção de "já importa cds" rodava sobre o código MASCARADO, onde o alvo do `require` é string e some; corrigido e o eslint voltou a 0 erro |
| F-G14 | 4 | Alta | A guarda de escrita em conector nasceu do `TC-CTX-23a`, cuja regex procurava `method:` literal — e **nenhuma escrita real deste repositório usa `method:`**: são chamadas de SDK (`putStream`, `deleteObject`) | Cobertura falsa na forma mais silenciosa: o caso passava por não haver o que procurar | A guarda vê as duas formas; as 4 escritas de `srv/connectors/archive.js` (artefato de arquivo + sonda de conectividade) entraram com isenção nominal e o motivo escrito ao lado |
| F-G13 | 4 | Alta | Levantamento de env cego às duas formas que a própria norma prescreve: nome como **argumento string** do leitor estrito (`readPositiveIntEnv('X', …)`, e `positiveIntEnv(env, 'X', …)` no sidecar) e apelido `env.X` | 29 dos 60 knobs apareciam como "nenhuma leitura nesse arquivo". A MESMA cegueira estava em `test/lib/test-env-registry.js` (E2 não previa o argumento do sidecar), e trocar `Number(env.X)` pelo leitor estrito fez 3 knobs virarem "fantasma" | As três formas entraram na guarda e a E2 da suíte passou a aceitar `(env, 'X')`. Casos TC-GRD-V1/V2 |
| F-G12 | 4 | Alta | 44 âncoras `arquivo.js:NN` do registro de env apontavam para linha errada — **e 31 delas foram deslocadas pela própria troca de logger desta onda**, que inseriu 2 linhas no topo de cada arquivo | Quem for ajustar um knob lê a linha errada; a âncora envelhece a cada inserção acima dela | Todas reancoradas nas linhas reais. O deslocamento auto-infligido é a demonstração de por que a guarda precisa existir: a onda que escreve a regra foi a primeira a quebrá-la |
| F-G11 | 4 | Média | `_testables` de `srv/ai-service.js` declarava 28 chaves; **18 não eram citadas por nenhuma suíte** | Superfície de teste morta afirma cobertura que não existe — a mesma afirmação falsa da F7, agora na fronteira que existe SÓ para o teste | Bloco reduzido a 10 chaves, todas exercitadas; as funções seguem internas. `test-ia-conversa` (82) e `test-ia-copiloto` (23) seguem verdes |
| F-G10 | 4 | Média | A guarda de alias lia o código CRU e acusou **12 trechos de prosa em português** como alias de SQL: o apóstrofo de "as conversas dos colegas" dentro de um comentário abria uma string fantasma e dessincronizava a varredura | Guarda que acusa o correto é desligada em uma semana | O esqueleto ganhou o modo `semComentarios` (apaga comentário e regex, preserva string e comprimento), espelhado nos dois repositórios. Acusações: 12 → 0, com 94 literais de SQL medidos. Caso TC-GRD-Q3 |
| F-G9 | 4 | Média | Dois knobs do digest e três do sidecar liam número por `Number(process.env.X)` / `Number(env.X)`, contra a regra "Leitura estrita, sempre" do próprio registro | `Number('12e5')` devolve 1200000: um typo no manifest vira intervalo silenciosamente errado, e um sweep a cada 12 s não falha — só consome o banco | `digest.js` passou a usar `readPositiveIntEnv`; o sidecar ganhou a sede própria `mtx/sidecar/lib/env.js` (outro pacote, sem import do `srv/`) com `positiveIntEnv`/`nonNegativeIntEnv`/`intEnvEntre` |
| F-G8 | 3 | Alta | A guarda nasceu acusando **145 nomes exportados sem nenhum leitor** em 44 arquivos — a frente F7 medida de novo e maior que os 47 de A138. Nenhum aparecia em outro `.js` do corpus (conferido por oráculo independente de `grep` por palavra, 0 suspeitos) | Superfície que afirma uso e não tem: quem lê `module.exports` conclui que aquilo é consumido | 134 nomes tirados do `module.exports` em 51 arquivos (a função continua interna); `npm test` → `69 suíte(s): 68 pass, 0 fail, 1 skip` |
| F-G7 | 3 | Alta | Levantamento de consumidor só via literal relativo (`require('./x')`). **Toda a suíte deste repositório importa por caminho montado** (`require(path.join(ROOT, 'srv/lib/x.js'))` e `const P = path.resolve(__dirname,'..','..','x.js')`) | A 1ª poda, feita com o levantamento incompleto, derrubou **6 suítes** (`test-credit`, `test-exemplo-unit`, `test-referential-map`, `test-retention`, `test-cud-guardrails`, `test-lint-guard`) | As três formas passaram a contar; os 44 arquivos foram restaurados do backup independente do scratchpad e a poda refeita — 145 → 25 acusações. TC-GRD-S2 e a nota em `requiresDe` guardam a lição |
| F-G6 | 3 | Alta | `exportsDe` nunca lia o **último nome** de um bloco de uma linha (`module.exports = { a, b, c };`): o lookahead exigia `,`/`:`/`}`/nova-linha e o fim da string não casava | Classe inteira de exports fora da medição — `declaraPiso`, `ocorrenciasDeColuna` e 13 outros não eram nem avaliados | `(?=[,:}\n]\|$)`; 428 → 442 exports lidos, 11 acusações novas. Caso TC-GRD-S1 |
| F-G5 | 3 | Alta | Comparar conjuntos com os membros **ordenados** fazia `CRIT_SEVERITY` (`CRITICAL→LOW`) e `CRIT_DISPLAY_ORDER` (`LOW→CRITICAL`) virarem o mesmo conjunto | A guarda mandaria fundir duas constantes que o renderer mantém separadas de propósito — e fundi-las inverte a tabela do e-mail ou anuncia o achado mais brando como manchete | Os membros ficam na ordem em que aparecem. Caso TC-GRD-S3 |
| F-G4 | 3 | Média | Regra (d) acusou 9 colunas, 7 delas de trilha (`changedBy`, `emittedAt`, `requestedBy`…) de entidades servidas por projeção INTEIRA — inclusive `{ *, alias } excluding { … }` | Guarda que acusa o correto é desligada em uma semana | **Projeção servida é leitor**: o cliente está do outro lado do OData. Sobraram as 2 reais — `AiTraces.promptId` (exposta pelo `*`, saiu) e `AiConsumptionCounters.operationGroup`, que ganhou a DT nomeada ao lado (`DT-CTX-EXTRATO-CUSTO-POR-OPERACAO-01`), 2ª exceção declarada |
| F-G3 | 3 | Média | Regra (b) acusou 26 sítios, 23 deles **suítes** que reenunciam o conjunto esperado | Acusar o teste empurraria para a asserção tautológica — a auto-aprovação que esta onda existe para impedir | (b) passou a valer só para código de produção. Restaram 3 sítios reais |
| F-G2 | 3 | Média | `raizPadrao()` tomava `process.argv[2]` cru: com `--diff HEAD` a raiz medida virava `--diff`, e pular só a opção faria virar `HEAD` | Varredura de pasta inexistente saindo `OK` por vacuidade — o modo de falha que o piso fecha, entrando pela porta da frente | A guarda DECLARA as opções com valor (`opcoesComValor: ['--diff']`); espelhado no esqueleto do shell. Caso TC-GRD-E3 |
| F-G1 | 2 | Média | Piso anti-vacuidade constante colide com a suíte guard-do-guard: `test/lib/test-lint-regra-uma-sede.js` roda o lint sobre fixtures de 0 e 2 documentos, e um piso de 20 reprovava os próprios casos que provam a guarda (`FAIL — só 2 documento(s) normativo(s), piso 20`) | 1 suíte vermelha (`68 suíte(s): 66 pass, 1 fail`); a guarda ficaria provada só na raiz real, sem controle negativo | O piso passou a valer **só na raiz padrão** (`!RAIZ_EXPLICITA && arquivos.length < PISO_NORMATIVOS`); com `--root <fixture>` quem chama escolheu o corpus, e o `OK — corpus vazio` volta a existir lá. `scripts/lint-regra-uma-sede.js:233-245,285-295` |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | Nenhuma prevista. Acusação de guarda nova sem desfecho, e mutação que sobreviver ao fim da ETAPA 9, viram DT com comando exato, output esperado e gatilho | — | — |

## Resultado da execução — 2026-09-14

Checklist completo; backend 69 suítes (68 pass, 0 fail, 1 skip condicionado a AI_E2E/AICORE_KEY); shell 236 casos e cadeia de lint completa em exit 0. Lint de backend e documentação em exit 0; CSN idêntico ao baseline.

24 instrumentos provados por mutação externa; 44 sondas + 6 complementos, 43 IDs; cópias restauradas. Nenhuma dívida técnica nova ou decisão residual do operador. Revisão adversarial realizada no agente executor, sem revisão independente por subagente.

Provas e tabela integral das guardas em [RESOLVIDA §49](DIVIDA_TECNICA_RESOLVIDA.md#49--ajustes-da-revisão-onda-5-as-guardas-executáveis-prompt_ctx_ajustes_revisao_modulos_de_maior_risco_guardas). O PLAN permanece ativo para a onda 6.
