# PROMPT — Ajustes da revisão, ONDA 4: o texto que o usuário lê

**Ref:** [PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md](../PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md) — a linha 4 da tabela de ondas na §3.3, a frente **F3** da §3.2 (16 ids), o §7 "ONDA 4 — texto (janela única)" e as etapas 23–25 do §8 são a fonte da verdade; este PROMPT executa, não re-decide. [§4 da revisão](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — evidência de cada achado.
**Pré-requisito:** ondas 0, 1, 2 e a onda 3 inteira (os seis irmãos) fechadas — os nove PROMPTs em `docs/work/done/` e o PLAN com `ONDA 3 FECHADA` ao lado do Status (conferido na ETAPA 0).
**Resultado:** a mensagem do 403 de conversa alheia deixa de prometer uma leitura de auditoria que o serviço não faz; o 409 genérico para de misturar português dentro da frase em inglês; a coleção de requests de IA deixa de trazer uma "prova" que não pode falhar e chaves de turno que só funcionam na primeira execução; e o contrato OpenAPI fica em dia com o CDS.

Categoria: **TEXTO** — a entrega muda o que o usuário lê (catálogo de erros, bundles, doc de API e coleção de requests). Nenhuma linha de comportamento muda, e a bateria roda para provar que não muda. Sem seção de validação profunda.

## Escopo medido: 12 dos 16 itens da F3 já foram entregues

A frente F3 lista 16 ids. Doze deles são a **metade TEXTO** de itens que a onda 3 executou, e foram entregues na mesma janela da correção de comportamento — é o que a norma manda (PLAN_GUIDE §5.2: texto e código do mesmo defeito não se separam em janelas). A conferência, medida em 2026-09-13:

| id da F3 | item da onda 3 | irmão | o que já entrou |
|---|---|---|---|
| B2 | S10 | 3.5 | `run.resultUnknown`, `run.unknownCount` nos dois bundles |
| B3 | S11 | 3.5 | `step1.adopted`, `step1.adoptedCadence`, `step5.introAdopted`, `run.promiseAdopted`, `step1.check.confirmAdopted`, `busy.adoptingSource` |
| B4 | S12 | 3.5 | `help.scanEvery.text` reescrita + `cad.floorNote` |
| B5 | S4 | 3.4 | `contentDraftExplain` nomeando a causa |
| B24 | S15 | 3.5 | `run.promiseAdopted` (o texto condicionado ao caminho) |
| B27 | S3 | 3.4 | `msgSavedLive` |
| B39 | S6 | 3.4 | `emptyMatchTitle`, `noMatchMatrices`, `noMatchBindings`, `noMatchRules`, `noMatchSources` |
| B19 | S23 | 3.4 | erro de rede embrulhado: a frase vem do bundle |
| B41 | S25 | 3.4 | o `HTTP 500` saiu de `err.message` |
| B42 | S34 | 3.6 | o `502 Bad Gateway` saiu da caixa |
| B115 | S37 | 3.6 | 2xx não-JSON vira quebra de contrato |
| B138 | S38 | 3.6 | validação no campo, com a frase ao lado dele |
| B142 | S46 | 3.6 | `msgSelectOne` medido nos cinco verbos |

**Restam quatro:** `A5`, `A9` (catálogo de erros do backend e os três bundles) e `A30`, `A31` (doc de API e coleção de requests). São eles o escopo desta onda. A ETAPA 0 re-mede a tabela acima antes de qualquer edição — item dado por entregue sem medida é o modo mais barato de fechar uma onda sem fazê-la.

## Diretivas de Implementação

1. **Consistência de padrão** — Mensagem de erro segue `srv/lib/errors.js`: template no catálogo, interpolação por chave nomeada, **idioma resolvido na cadeia**. Fragmento literal no call site é o defeito do A9, não a solução dele.
2. **Zero breaking changes** — Nenhum `code` de erro muda. O contrato é o `code` snake_case, e é por ele que os clientes roteiam (`docs/api/00_Contrato_de_Erro.md` §1.1); o texto muda, o código nunca.
3. **Leitura antes de escrita** — Ler o trecho antes de editar, no mesmo turno; ancorar por **símbolo**. As âncoras da §4 da revisão são de 2026-09-11 e o catálogo recebeu entrega concorrente desde então (`content_pack_deprecated` deslocou as linhas em +1).
4. **Validação de premissas externas** — Toda chave citada tem a existência conferida nos **três** bundles na ETAPA 0.
5. **Findings** — Registrar na tabela `FINDINGS E DÍVIDA TÉCNICA` ao final de cada etapa, com a saída real.
6. **Premissas de framework** — Sobre o CAP, nada além do que o produto já usa. Uma que importa: `messages.properties` é o bundle **default**, e o fallback de locale fora da allowlist cai nele — por isso uma frase misturada ali aparece para quem não pediu idioma nenhum.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega.
8. **Texto que promete comportamento é afirmação verificável.** Toda frase que esta onda escreve tem de corresponder ao que o código faz — e o caso que a mede afirma sobre a frase e sobre o comportamento, nunca só sobre a frase.
9. **A ordem das etapas é a prova.** A sonda nasce antes, roda contra o texto atual e a saída vai para o anexo.
10. **Mutação conferida por TEXTO** contra backup independente, `maxBuffer` explícito, linha de base verde exigida, id de caso casado por palavra.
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

Esta é a onda mais curta do PLAN, e a que tem o maior risco de ser dada por feita sem ser feita: doze dos dezesseis itens já foram entregues como a metade texto das correções da onda 3, e o que resta são quatro frases — duas no catálogo de erros do backend e duas numa coleção de requests.

As quatro têm a mesma assinatura das outras ondas: **o texto afirma mais do que o código faz.**

`ai_conversation_forbidden` diz ao usuário que "administradores leem todas as conversas do tenant para auditoria". Os três `before READ` do `/ai` filtram por dono **para todo papel**, sem exceção para Admin — a promessa foi escrita quando havia um caminho de auditoria que o serviço não tem mais.

`entityDuplicateKey` injeta fragmentos em português dentro de templates declarados em inglês: em `en` — o idioma default e o fallback de quem pede um locale fora da allowlist — o 409 do hook G1 sai como *"um registro em 'Rules' with 'name' repetido already exists…"*.

Na coleção `ia.http`, o request 17 se apresenta como "prova de que a exclusão não deixou órfã" e **não consegue falhar**: o `before READ` de `AiMessages` restringe a leitura às conversas existentes do usuário, então o GET volta vazio com ou sem órfã. E os `clientTurnId` literais só funcionam na primeira execução: a chave é global no tenant, e a segunda rodada devolve `replayed=true` (mesmo usuário) ou `409 ai_client_turn_id_in_use` (outro usuário) — um código que nem a NOTA da coleção nem o `07_*` listam.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

```bash
ls docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_*.md | wc -l    # 9
grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md | head -1   # ONDA 3 FECHADA
( cd ../mav-context-engine-shell && node tools/test-verbos-runtime.js 2>&1 | tail -2 )   # 236 casos, OK
```

### 0.1 Os 12 itens dados por entregues são RE-MEDIDOS

- [ ] Para cada linha da tabela de escopo acima: `grep -c "<chave>" apps/<app>/webapp/i18n/i18n.properties` → 1, e o mesmo no `_en`. Chave ausente → o item **volta** ao escopo desta onda, e a tabela é corrigida.

### 0.2 Ancoragem por símbolo — os quatro itens restantes

- [ ] `grep -n "^ai_conversation_forbidden" _i18n/messages.properties _i18n/messages_en.properties _i18n/messages_pt.properties` → 1 em cada; `grep -n "ai_conversation_forbidden" srv/lib/errors.js` (A5).
- [ ] `grep -n "this.before('READ', 'Ai" srv/ai-service.js` → os três, e nenhum com exceção de papel (A5 — a premissa do texto).
- [ ] `grep -n "function entityDuplicateKey" -A 8 srv/lib/errors.js` e `grep -n "^entity_duplicate_key" _i18n/messages*.properties` (A9).
- [ ] `grep -n "clientTurnId" docs/api/requests/ia.http | head` e o request 17 (A30, A31).
- [ ] `grep -c "ai_client_turn_id_in_use" docs/api/07_*.md docs/api/requests/ia.http` → o estado de hoje (A31).

Divergência → **PARAR**.

**Runtime:** n/a (only static) — etapa de leitura/verificação.

---

## ETAPA 1 — As sondas nascem antes (Complexidade: Média)

**Arquivos:** `test/lib/test-errors-catalog.js` (novo ou existente), `test/integration/` conforme a âncora.

A saída vai para `docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda4-sondas-antes.txt`.

- **A5** — o caso afirma as DUAS metades: a mensagem não promete leitura de admin **e** o `before READ` filtra por dono para papel de Admin (é a promessa que a frase faz; se um dia o produto a cumprir, é o caso que muda primeiro).
- **A9** — o caso renderiza `entityDuplicateKey` nos **dois** locales e afirma que nenhuma palavra do outro idioma aparece na frase. `pt` sai coerente hoje: o caso tem de reprovar só o `en`.

### Validação da Etapa 1

**Runtime:** `node test/lib/test-errors-catalog.js` → os casos novos **reprovam nomeadamente**; `npm test` sem suíte nova quebrada. Saída no anexo.

---

## ETAPA 2 — O catálogo de erros diz o que o código faz (A5, A9) (Complexidade: Média)

**Arquivos:** `srv/lib/errors.js`, `_i18n/messages.properties`, `_i18n/messages_en.properties`, `_i18n/messages_pt.properties`.

- **A5** — a frase do 403 para de prometer a leitura de auditoria; o que ela diz é o que os três `before READ` fazem. A chave é a mesma nos três bundles (`grep -c` → 1 em cada).
- **A9** — os fragmentos de `entityDuplicateKey` saem do call site e passam a vir do catálogo, resolvidos no idioma da cadeia. O JSDoc de `buildError` que ainda chama o mapa de "pt embutido" é alinhado no mesmo ato.

### Validação da Etapa 2

**Estática:** `grep -c "<chave>" _i18n/messages.properties _i18n/messages_en.properties _i18n/messages_pt.properties` → 1 em cada.

**Runtime:** `node test/lib/test-errors-catalog.js` → verde nos dois locales; `npm test` → `0 fail`.

---

## ETAPA 3 — A coleção de requests prova o que promete (A30, A31) (Complexidade: Média)

**Arquivos:** `docs/api/requests/ia.http`, `docs/api/00_Contrato_de_Erro.md`, `docs/api/07_*.md`.

- **A30** — o request 17 deixa de se apresentar como prova de ausência de órfã, ou passa a ser uma prova que **pode falhar**. A medição que fecha de verdade está fora do serviço (é a de `CONSOLIDADA:352-353`), e o texto passa a dizer isso.
- **A31** — a precondição de trocar os `clientTurnId` a cada execução fica **escrita** onde o leitor a encontra (antes do primeiro request que os usa), e o `ai_client_turn_id_in_use` entra no `07_*` com a frase que o `§3.5` hoje contradiz.

### Validação da Etapa 3

**Estática:** `grep -c "ai_client_turn_id_in_use" docs/api/07_*.md docs/api/requests/ia.http` → ≥ 1 em cada; `npm run lint:docs` → exit 0.

**Runtime:** n/a (only static) — a coleção é executada por quem tem o ambiente; a prova aqui é o texto conferido contra o código citado.

---

## ETAPA 4 — O contrato OpenAPI em dia (Complexidade: Trivial)

**Arquivos:** `docs/api/openapi/` (gerado).

```bash
npm run gen:openapi
node scripts/gen-openapi.js --check
```

A onda 3.3 mexeu em `srv/ai-service.cds` (os 6 `@requires` por operação). O `--check` prova que o contrato publicado corresponde ao CDS de hoje.

### Validação da Etapa 4

**Runtime:** `node scripts/gen-openapi.js --check` → OK.

---

## ETAPA 5 — As mutações da onda (Complexidade: Baixa)

Uma por item com discriminador executável (A5, A9). A30 e A31 são texto de documento sem execução: a validação deles é estática, e isso fica **declarado** na tabela em vez de simulado por uma mutação que não mede nada.

### Validação da Etapa 5

**Runtime (obrigatória):** tabela preenchida com a saída real em `.../onda4-mutacoes.txt`.

---

## ETAPA 6 — Validação consolidada (Complexidade: Baixa)

- [ ] `npm test` → `0 fail`; `npm run lint` e `npm run lint:docs` → exit 0.
- [ ] `( cd ../mav-context-engine-shell && npm run lint )` → exit 0 (esta onda não toca o shell; a bateria roda para provar).
- [ ] `npx cds compile db/schema.cds --to csn | sha256sum` → idêntico ao `csn-antes.sha256`.
- [ ] `git status --porcelain` dos dois repositórios no anexo.

---

## ETAPA 7 — Sincronização de registries e arquivamento (Complexidade: Trivial)

**Arquivos:** `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` (cabeçalho), este PROMPT, `docs/INDEX.md` (gerado).

### 7.1 Dívidas resolvidas/descartadas

- [ ] Nenhuma prevista.

### 7.2 Dívidas novas residuais

- [ ] Mutação que sobreviver ao fim da ETAPA 5 vira DT com comando, output esperado e gatilho, nos dois registries no mesmo ato.

### 7.3 Marco na RESOLVIDA

- [ ] Nova seção `## §48 — Ajustes da revisão, onda 4: texto (…_TEXTO)` (ou a próxima livre), com o que entrou, **a tabela dos 12 itens já entregues com a onda em que entraram**, os vereditos verbatim e a tabela de mutações. Acrescentar a linha ao índice.

### 7.4 Onda registrada no PLAN, PROMPT arquivado, PLAN fica

- [ ] Status do PLAN → acrescentar `4 (TEXTO, AAAA-MM-DD)`.
- [ ] Mover este PROMPT para `docs/work/done/` e reescrever os links relativos no arquivo já movido; conferir com saída vazia.
- [ ] `npm run gen:index`; nenhuma referência a `work/PROMPT_…_TEXTO` fora de `done/`.

### Validação da Etapa 7

- [ ] `ls docs/work/done/PROMPT_…_TEXTO.md docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → 2 arquivos.
- [ ] `npm run gen:index && npm run lint:docs` → exit 0.

**Runtime:** n/a (only static).

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas, **incluindo re-medir os 12 itens dados por entregues** | Baixa | somente leitura |
| 1 | As sondas de A5 e A9 nascem antes | Média | `test/lib/` |
| 2 | O catálogo de erros diz o que o código faz (A5, A9) | Média | `srv/lib/errors.js`, os três bundles |
| 3 | A coleção de requests prova o que promete (A30, A31) | Média | `docs/api/` |
| 4 | O contrato OpenAPI em dia | Trivial | `docs/api/openapi/` |
| 5 | As mutações da onda | Baixa | somente execução + anexo |
| 6 | Validação consolidada | Baixa | somente execução + anexo |
| 7 | Registries, marco, arquivamento | Trivial | RESOLVIDA, PLAN, este PROMPT |

**Ordem:** 0 → 1 → … → 7. A ETAPA 1 é pré-requisito da 2.

## FINDINGS E DÍVIDA TÉCNICA

Preenchida durante a execução, uma linha por finding.

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | Os 12 itens dados por entregues foram re-medidos chave por chave nos dois bundles de cada app: as 16 chaves existem em `pt` e em `en` | Nenhum — a tabela de escopo do PROMPT está correta | Declarado; nenhum item voltou ao escopo |
| F2 | 2 | Média | A mesma promessa falsa do A5 vivia em **cinco** lugares: mapa embutido de `errors.js`, os três bundles, JSDoc do builder, tabela do `00_Contrato_de_Erro.md` e §3.7 do `07_IA_Copiloto.md` | Corrigir só o bundle deixaria quatro fontes mentindo | Todas alinhadas; a mutação `M1b` (promessa só no bundle) existe para provar que a segunda fonte não escapa |
| F3 | 3 | Média | A §3.5 do `07_IA_Copiloto.md` dizia o **oposto** do handler: "linha de outro dono não casa — segue como turno novo", quando o código responde `409 ai_client_turn_id_in_use` | O leitor do doc planejava um retry que o servidor recusa | §3.5 corrigida e o código acrescentado à tabela da §3.7 |
| F4 | 4 | Info | `gen:openapi --check` já estava OK: a mudança de `srv/ai-service.cds` da onda 3.3 fora regerada na própria janela | Nenhum | Regerado e conferido; nenhum diff |
| F5 | 5 | Info | A30 e A31 são texto de documento **sem execução**: não têm mutação, e a validação é estática (grep do código citado × frase escrita) | Nenhum — declarado em vez de simulado | Registrado na tabela de mutações e no relatório |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | Nenhuma. As 3 mutações derrubaram o caso nomeado; A30 e A31 fecham por validação estática, declarada | — | — |
