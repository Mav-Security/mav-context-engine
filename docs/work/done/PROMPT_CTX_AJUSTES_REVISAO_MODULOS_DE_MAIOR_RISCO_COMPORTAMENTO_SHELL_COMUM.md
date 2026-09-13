# PROMPT — Ajustes da revisão, ONDA 3.6: corpo comum, `ctx-sources`/`ctx-runs` e a bancada

**Ref:** [PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md](../PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md) — a linha 3.6 da tabela de irmãos na §3.3, as subseções **§4.2.5 `ctx-sources` e `ctx-runs`** (S34–S38), **§4.2.6 corpo comum e `ctx-notify`** (S39–S42) e **§4.2.7 bancada** (S43–S47) da §4.2, os cenários da §5.1 que citam os mesmos ids, o §7 "ONDA 3" e a etapa 21 do §8 são a fonte da verdade; este PROMPT executa, não re-decide. [§4 da revisão](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — evidência de cada achado. Moldes a copiar: a porta de rede entregue na onda 3.4 (`apps/ctx-rules/webapp/model/backend.js` — `erro()`, `readBody()`, `check()`), o terceiro estado "não sei" das ondas 3.4/3.5, e o dublê estrito por `Proxy` de `montarWizard`/`montarChat` em `tools/test-verbos-runtime.js`.
**Pré-requisito:** ondas 0, 1, 2 e os irmãos 3.1 a 3.5 fechados — os oito PROMPTs em `docs/work/done/` e o PLAN com `3.5` registrado ao lado do Status (conferido na ETAPA 0). **A bancada do shell está em 205 casos; nenhum pode sumir.**
**Resultado:** `502 Bad Gateway` deixa de ser o texto da caixa; o transporte de escrita tem sede única e 2xx não-JSON vira quebra de contrato; o refresh que falha chega ao tratador nos três chamadores; a validação do diálogo de extração marca o campo em vez de abrir modal; o cache de fragmento guarda só o sucesso; a data tem um formatador só; o `ctx-notify` para de exibir a chave de i18n; e a bancada passa a medir o produto onde media a si mesma — com caso para os 5 verbos de lote e as 13 guardas locais que hoje nenhuma mutação derruba. **Fecha a ONDA 3.**

Categoria: **MEIO-TERMO** — a entrega muda o transporte de escrita de dois apps, o corpo comum de nove e a bancada inteira; não toca o backend. Sem seção de validação profunda.

## Diretivas de Implementação

1. **Consistência de padrão** — O transporte único segue a porta do `ctx-rules` entregue na onda 3.4 (`erro()`/`readBody()`/`check()`, mensagem do bundle e técnico em `details`); a validação em campo segue a norma §13 (`fieldError`/`valueState`); o cache que guarda só o sucesso segue o desenho do `_connectorTypesFilled` da onda 3.4. Nenhuma forma nova é inventada.
2. **Zero breaking changes** — Nenhuma rota, nome de fragmento, id de controle ou chave de i18n **existente** é removida ou renomeada; chave nova entra nos dois bundles que o `check-i18n` cobra. Caminho que hoje funciona e está correto continua byte a byte.
3. **Leitura antes de escrita** — Ler o trecho antes de editar, no mesmo turno; ancorar por **símbolo**, nunca por número de linha (norma N4). As âncoras da §4.2 são de 2026-09-11 e a bancada mudou nas ondas 3.4 e 3.5.
4. **Validação de premissas externas** — Todo arquivo, símbolo, id de controle e chave de i18n citado tem a existência conferida na ETAPA 0 antes da primeira edição.
5. **Findings** — Registrar na tabela `FINDINGS E DÍVIDA TÉCNICA` ao final de cada etapa, com a saída real.
6. **Premissas de framework** — Sobre UI5, nada além do que os apps já usam. Duas que importam e são medidas: `ODataModel#refresh()` falha de **duas** formas (exceção síncrona quando há mudanças pendentes, e promessa rejeitada), e `Fragment.load` devolve promessa — cacheá-la sem `catch` guarda a rejeição para sempre.
7. **Contrato de retorno de lib externa** — `fetch` **não rejeita** por status HTTP, e `oRes.statusText` é texto do PROTOCOLO, não do produto: `502 Bad Gateway` na caixa é o que acontece quando ele vira mensagem. O contrato a respeitar é o mesmo da onda 3.4: frase do bundle, técnico em `details`.
8. **O app roda do `dist/`, não do `webapp/`.** A ETAPA 9 faz o rebuild — **depois** da bateria de mutação, que reescreve os arquivos ao reverter e move o `mtime`.
9. **Toda correção que recusa ou esconde algo prova que não recusa o legítimo.** Cinco itens endurecem um caminho (S34, S37, S38, S46, S47). Cada caso traz o par: o que passa a ser barrado **e** o irmão legítimo que continua passando.
10. **A ordem das etapas é a prova.** Para S34–S42 as sondas nascem antes, rodam contra o código atual e a saída vai para o anexo. **S43–S47 são itens DE BANCADA**: neles o caso É a entrega, e a prova é a mutação da ETAPA 8 derrubando-o — a §4.2.7 nomeia, para cada um, a mutação que hoje **sobrevive**.
11. **Mutação conferida por TEXTO** contra backup independente, `maxBuffer` explícito, linha de base verde exigida, id de caso casado por **palavra**, mutação restaurando o código antigo **inteiro**, âncora convertida para o fim de linha do arquivo (o shell é CRLF).
12. **Guardas que se cobrem ficam as duas sem prova.** Onde duas camadas barram o mesmo caso, cada uma recebe a asserção que só ela alcança e a sua própria mutação.
13. **Uma bateria por vez**; nunca `npm test` do backend concorrendo com `npm run lint` do shell ou com `mbt build`.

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

Último dos seis irmãos da onda 3, e o único cujo perímetro é **transversal**: `apps/shared/` é lido pelos nove apps, e `tools/` é o instrumento que julga todos eles.

Os quatorze itens têm três naturezas.

**O transporte e a caixa (S34, S37).** `ext/lib/write.js` é a segunda cópia de um transporte que já existe em `ctx-onboarding/service/Api.js`, e as duas divergem no que importa: a caixa do `ctx-sources` mostra `502 Bad Gateway` — texto do protocolo, não do produto — e um 2xx com corpo não-JSON vira `{_raw: texto}`, que o consumidor lê como lista vazia. É o mesmo defeito que a onda 3.4 fechou no `ctx-rules`, nas duas cópias que sobraram.

**O que falha e não chega a ninguém (S35, S36, S38, S39, S40, S41, S42).** `refreshList` trata uma das duas formas de falha do `refresh`; o dublê da bancada não sabia produzir a outra — e sem o regime de falha não existe discriminador. O cache de `loadFragment` guarda a promessa **rejeitada**: uma falha de rede no primeiro clique condena o diálogo para o resto da sessão. Três formatações de data divergem no que fazem com entrada ilegível. E o `_t` local do `ctx-notify` devolve a **chave** enquanto o bundle não resolve.

**A bancada que media a si mesma (S43–S47).** Cinco itens em que o instrumento aprovava o que não exercitava: casos montados sem o `Proxy` estrito com `byId` devolvendo `null` (o ramo que eles afirmam medir nunca roda), um dublê com cópia textual do guard do corpo comum, um passo que assevera sobre o estado inicial, cinco verbos de lote com guarda e sem caso, e treze guardas locais que **nenhuma mutação derruba hoje**. Para estes, o caso é a entrega — e a §4.2.7 nomeia, item por item, a mutação que hoje sobrevive e que passa a cair.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

```bash
ls docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_{FRONTEIRA,BANCADA,CONCORRENCIA,COMPORTAMENTO_PIPELINE,COMPORTAMENTO_SERVICO,COMPORTAMENTO_IA,COMPORTAMENTO_SHELL_MATRIZES,COMPORTAMENTO_SHELL_ASSISTENTE}.md
grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md | head -1   # contém 3.5
( cd ../mav-context-engine-shell && node tools/test-verbos-runtime.js 2>&1 | tail -2 )              # 205 casos, OK
```

- Qualquer um vazio ou ≠ 0 → **ABORTAR**. A linha `= 205 caso(s).` é a **referência desta onda**: nenhum caso pode sumir.

### 0.1 Ancoragem por símbolo — produção

- [ ] `grep -n "statusText\|_raw\|function readBody" apps/ctx-sources/webapp/ext/lib/write.js` (S34, S37).
- [ ] `grep -n "refreshList\|refresh()" apps/ctx-runs/webapp/ext/ExtractionActions.js apps/ctx-sources/webapp/ext/controller/SystemsListExt.js apps/ctx-sources/webapp/ext/controller/SourcesListExt.js` (S35).
- [ ] `grep -n "MessageBox.warning" apps/ctx-runs/webapp/ext/ExtractionActions.js` (S38).
- [ ] `grep -n "_fragments\|_pFragments" apps/shared/base-controller-core.js apps/ctx-notify/webapp/controller/Settings.controller.js` (S39).
- [ ] `grep -n "fmtDate\|DateFormat\|toLocaleString" apps/ctx-matrices/webapp/model/Lifecycle.js apps/ctx-rules/webapp/model/formatter.js apps/ctx-notify/webapp/controller/Settings.controller.js` (S41).
- [ ] `grep -n "_t: function\|_oBundle" apps/ctx-notify/webapp/controller/Settings.controller.js` (S42).
- [ ] `grep -n "selecionouMaisDeUm\|msgSelectOne" apps/ctx-sources/webapp/ext/controller/SystemsListExt.js apps/ctx-sources/webapp/ext/controller/SourcesListExt.js` (S46).

### 0.2 Ancoragem por símbolo — bancada

- [ ] `grep -n "refresh\|bindContext" tools/fe-extension-api-double.js` (S35, S36).
- [ ] `grep -n "TC-RUL-AFN-3\|TC-RUL-AFN-4\|montarOnInit\|criarMessageBoxDouble" tools/test-verbos-runtime.js` (S43, S44, S46).
- [ ] `grep -n "TC-CEN-6\|_loadStats" tools/test-verbos-runtime.js apps/ctx-copilot/webapp/controller/Copilot.controller.js` (S40, S45).

### 0.3 As 13 guardas do S47 existem

- [ ] Cada uma das 13 âncoras da §4.2.7 conferida **por símbolo**; guarda que já tiver caso é declarada como ausência de item, não silenciada.

Divergência → **PARAR**.

**Runtime:** n/a (only static) — etapa de leitura/verificação.

---

## ETAPA 1 — As sondas de S34–S42 nascem antes (Complexidade: Alta)

**Arquivos:** `tools/test-verbos-runtime.js`, `tools/fe-extension-api-double.js` (só o regime de falha do S35).

Nenhuma linha de `apps/*/webapp/` é editada nesta etapa. A saída vai para `docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda3-6-sondas-antes.txt`.

Um caso por item, com o id `TC-AJ-SHC-<n>` (`<n>` = o número do item). Regras:

- **O regime de falha do refresh (S35) vem primeiro**: sem ele o discriminador dos três call sites não existe. O dublê sabe produzir as **duas** formas — exceção síncrona e promessa rejeitada.
- **Erro que chega ao usuário (S34, S37):** o caso afirma o que a caixa MOSTRA (texto do bundle) e o que fica em `details` — nunca o texto do protocolo.
- **Estado que sobrevive à falha (S39, S40):** o caso mede a SEGUNDA chamada. Uma só não distingue cache que guarda o sucesso de cache que guarda a rejeição.
- **S41 e S42** afirmam sobre a saída do formatador e sobre a CHAVE pedida ao bundle, nunca sobre o texto traduzido.

### Validação da Etapa 1

**Estática:** `git -C ../mav-context-engine-shell diff --name-only -- apps/` → sem saída; `node --check` nos arquivos tocados.

**Runtime:** `node tools/test-verbos-runtime.js` → os casos novos de S34–S42 **reprovam nomeadamente**, e os 205 existentes continuam passando. Saída no anexo.

---

## ETAPA 2 — Transporte com sede única e caixa que fala do produto (S34, S37) (Complexidade: Alta)

**Arquivos:** `apps/shared/` (sede nova do transporte), `apps/ctx-sources/webapp/ext/lib/write.js`, `apps/ctx-onboarding/webapp/service/Api.js`.

- **S34** — resposta não-OK sem corpo tipado deixa de virar `status + statusText` no texto da caixa: a frase vem do bundle e o técnico fica em `details`.
- **S37** — o transporte passa a ter **sede única** em `apps/shared/`, e 2xx com corpo não-JSON é quebra de contrato, não `{_raw: texto}`.

**Cuidado declarado:** a sede nova é lida por dois apps hoje e pelos nove amanhã. Depois de editar a FONTE, rodar `node tools/sync-shared.js`; `tools/check-shared.js` e `tools/test-write.js` fecham a cadeia. Consumidor que dependa de `{_raw}` é **finding**, não ajuste silencioso.

### Validação da Etapa 2

**Runtime:** `node tools/test-write.js`, `node tools/check-shared.js` e `node tools/test-verbos-runtime.js` (um por vez) → exit 0, com `TC-AJ-SHC-34` e `-37` verdes.

---

## ETAPA 3 — O refresh que falha chega ao tratador (S35, S36) (Complexidade: Alta)

**Arquivos:** `tools/fe-extension-api-double.js`, `apps/ctx-runs/webapp/ext/ExtractionActions.js`, `apps/ctx-sources/webapp/ext/controller/SourcesListExt.js`.

- **S35** — `refreshList` trata as **duas** formas (`Promise.resolve(oExtensionAPI.refresh()).catch(...)`, como `SystemsListExt.js` já faz), e o comentário que dizia "nada pendente para refrescar" passa a nomear a causa real que o `d.ts` do ODataModel V4 documenta. O PATCH bem-sucedido continua anunciado como sucesso com o refresh falhando.
- **S36** — o dublê ganha `bindContext` e o dublê de `api-error` ganha `onConflict`, e a bancada ganha casos que cliquem `requestExtraction` e `getDownloadUrl`, incluindo o 409.

### Validação da Etapa 3

**Runtime:** `node tools/test-verbos-runtime.js` → `TC-AJ-SHC-35` e `-36` verdes; `node tools/test-navegacao-fe.js` → exit 0.

---

## ETAPA 4 — Validação do diálogo de extração vai para o campo (S38) (Complexidade: Média)

**Arquivos:** `apps/ctx-runs/webapp/ext/ExtractionActions.js`, `apps/ctx-runs/webapp/ext/fragment/` (o diálogo), `i18n`.

Janela ausente, janela invertida e escolha inválida marcam `valueState` no campo, com o diálogo aberto, em vez de abrir `MessageBox.warning` (norma §13: modal não é canal de validação).

### Validação da Etapa 4

**Runtime:** `node tools/test-verbos-runtime.js` → os três casos verdes, com o dublê de `MessageBox` registrando **zero** chamadas; `node tools/check-ux.js` → exit 0.

---

## ETAPA 5 — Corpo comum: cache, data e tradutor (S39, S40, S41, S42) (Complexidade: Alta)

**Arquivos:** `apps/shared/base-controller-core.js`, `apps/ctx-notify/webapp/controller/Settings.controller.js`, `apps/ctx-matrices/webapp/model/Lifecycle.js`, `apps/ctx-rules/webapp/model/formatter.js`, `tools/test-verbos-runtime.js`.

- **S39 + S40 (mesma sede, uma passada só)** — o cache de `loadFragment` guarda **só o sucesso**: a promessa rejeitada sai de `_fragments`/`_pFragments`, e cada call site recebe a rejeição tratada. O dublê da bancada passa a cachear como o corpo comum, para o caso medir o core e não o dublê.
- **S41** — um formatador de data no corpo comum, com comportamento único para entrada ilegível e para ISO com microssegundos; os três call sites passam a usá-lo e nenhum usa `toLocaleString`.
- **S42** — o `ctx-notify` usa o `t()` do corpo comum no lugar do `_t` local, que devolvia a chave enquanto o bundle não resolvia.

### Validação da Etapa 5

**Runtime:** `node tools/check-shared.js`, `node tools/test-nav.js`, `node tools/test-shell-home-link.js` e `node tools/test-verbos-runtime.js` (um por vez) → exit 0.

---

## ETAPA 6 — A bancada passa a medir o produto (S43, S44, S45) (Complexidade: Média)

**Arquivos:** `tools/test-verbos-runtime.js`.

- **S43** — TC-RUL-AFN-3/4 remontados com o `Proxy` estrito e `byId` devolvendo o dublê do Select, de modo que o ramo `forceSelection` seja executado e asseverado.
- **S44** — `montarOnInit` passa a usar o `getOwnerModel`/`getBundle` REAIS do corpo comum, e o TC-CEN-12 ④ assevera contra eles.
- **S45** — o passo ⑦ é remontado com uma leitura anterior bem-sucedida e só então falha a segunda, asseverando que `/stats` voltou a `_emptyStats` e não ao agregado anterior.

### Validação da Etapa 6

**Runtime:** `node tools/test-verbos-runtime.js` → exit 0 com os casos remontados; as mutações `M-B-2`, `MP18` e `ML2` da ETAPA 8 são a prova.

---

## ETAPA 7 — Cobertura das guardas sem caso (S46, S47) (Complexidade: Alta)

**Arquivos:** `tools/test-verbos-runtime.js`.

- **S46** — um caso por verbo de lote sem cobertura (5), e capacidade nova no dublê de `MessageBox` para responder CANCEL / `!== DELETE` / `!== OK`.
- **S47** — um caso por guarda local (13), cada um nomeando a guarda e o efeito.

**Regra de honestidade desta etapa:** guarda que já tiver caso é declarada como **ausência de item** na tabela de findings, com o id do caso existente — nunca contada como entregue.

### Validação da Etapa 7

**Runtime:** `node tools/test-verbos-runtime.js` → exit 0; cada caso novo derrubado pela sua mutação na ETAPA 8.

---

## ETAPA 8 — As mutações da onda (Complexidade: Alta)

Uma por item (mais uma por guarda coberta em S46/S47, que é o que prova a cobertura). Sobre cópia com backup independente, linha de base verde exigida, `maxBuffer` de 64 MB e as três travas da Diretiva 11.

As mutações de S43–S47 são as que a §4.2.7 nomeia como **sobreviventes hoje** — `M-B-2`, `MP18`, `MP19`, `ML2`, `ML19`, `ML21a–e`, `ML25a/b`, `ML8a/b`, `ML9`, `ML10`, `ML12a/b`, `ML13a/b`, `ML14`, `ML15a/b/c`, `ML16`, `ML24a/b`. Cada uma tem de passar a **derrubar** o caso nomeado.

### Validação da Etapa 8

**Runtime (obrigatória):** tabela preenchida com a saída real em `.../onda3-6-mutacoes.txt`. Mutação que não derrubar o caso nomeado é **finding crítico**.

---

## ETAPA 9 — Rebuild do artefato servido (Complexidade: Baixa)

**Arquivos:** `apps/*/dist/` (gerado). **Depois** da ETAPA 8.

```bash
npm run build
node tools/check-dist.js
```

---

## ETAPA 10 — Validação consolidada (Complexidade: Baixa)

**Runtime (obrigatória):**

- [ ] `( cd ../mav-context-engine-shell && NO_COLOR=1 npm run lint )` → `exit=0`; gravado no anexo.
- [ ] `node tools/test-verbos-runtime.js` → `= <N> caso(s).` com N ≥ 205 + os casos novos, e `OK — nenhum caso falhou.`
- [ ] `( cd ../mav-context-engine && NO_COLOR=1 npm test )` → `0 fail`; `npm run lint` e `npm run lint:docs` em `exit=0`. **Esta onda não toca o backend** — a bateria roda para provar que não toca.
- [ ] `npx cds compile db/schema.cds --to csn | sha256sum` → idêntico ao `csn-antes.sha256`.
- [ ] `git status --porcelain` dos dois repositórios no anexo.

---

## ETAPA 11 — Sincronização de registries e arquivamento (Complexidade: Trivial)

**Arquivos:** `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` (cabeçalho), este PROMPT, `docs/INDEX.md` (gerado).

Última etapa, sempre. Operações git nunca são etapa.

### 11.0 Inventário de `PENDENTE-CONSUMIDOR` (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" ../mav-context-engine/db/ ../mav-context-engine/srv/ ../mav-context-engine/mtx/ apps/ tools/` → cada hit com a frente dona.
- [ ] Chave de i18n nova sem consumidor, ou id de controle sem uso: consumido, comentado com marcador e frente, ou apagado.

### 11.1 Dívidas resolvidas/descartadas

- [ ] Nenhuma prevista.

### 11.2 Dívidas novas residuais

- [ ] Mutação que sobreviver ao fim da ETAPA 8 vira DT com comando, output esperado e gatilho, nos dois registries no mesmo ato.

### 11.3 Marco na RESOLVIDA

- [ ] Nova seção `## §47 — Ajustes da revisão, onda 3.6: corpo comum, ctx-sources/ctx-runs e bancada (…_COMPORTAMENTO_SHELL_COMUM)` (ou a próxima livre), com o que entrou, os vereditos verbatim, a tabela de mutações e **o fecho da ONDA 3 inteira** (os seis irmãos, o que cada um levou, o que sobrou). Acrescentar a linha ao **índice**.

### 11.4 Onda registrada no PLAN, PROMPT arquivado, PLAN fica

- [ ] Status do PLAN → acrescentar `3.6 (COMPORTAMENTO_SHELL_COMUM, AAAA-MM-DD)` e registrar a **onda 3 como executada** (os seis irmãos fecharam).
- [ ] Com as três portas atravessadas: mover este PROMPT para `docs/work/done/`.
- [ ] Reescrever os links relativos **no arquivo já movido** e conferir com saída vazia:
      `grep -o "](\.\{0,2\}[^)#]*\.md)" docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_COMPORTAMENTO_SHELL_COMUM.md | sed 's/^](//; s/)$//' | sort -u | while read -r l; do [ -e "docs/work/done/$l" ] || echo "QUEBRADO $l"; done`
- [ ] `npm run gen:index`; `grep -rln --include="*.md" "work/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_COMPORTAMENTO_SHELL_COMUM" docs/ | grep -v "/done/"` → vazio.

### Validação da Etapa 11

- [ ] `ls docs/work/done/PROMPT_…_COMPORTAMENTO_SHELL_COMUM.md docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → 2 arquivos.
- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → contém `3.6 (COMPORTAMENTO_SHELL_COMUM`.
- [ ] `npm run gen:index && npm run lint:docs` → exit 0.

**Runtime:** n/a (only static).

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas, incluindo as 13 guardas do S47 | Baixa | somente leitura |
| 1 | As sondas de S34–S42 nascem antes; o regime de falha do refresh vem primeiro | Alta | `tools/` |
| 2 | Transporte com sede única e caixa que fala do produto (S34, S37) | Alta | `apps/shared/`, `write.js`, `Api.js` |
| 3 | O refresh que falha chega ao tratador (S35, S36) | Alta | dublê, `ExtractionActions.js`, `SourcesListExt.js` |
| 4 | Validação do diálogo de extração vai para o campo (S38) | Média | `ctx-runs` |
| 5 | Corpo comum: cache, data e tradutor (S39–S42) | Alta | `base-controller-core.js` + 3 call sites |
| 6 | A bancada passa a medir o produto (S43, S44, S45) | Média | `tools/test-verbos-runtime.js` |
| 7 | Cobertura das guardas sem caso (S46, S47) | Alta | `tools/test-verbos-runtime.js` |
| 8 | As mutações, uma por vez | Alta | somente execução + anexo |
| 9 | Rebuild do artefato servido, **depois** da bateria | Baixa | `apps/*/dist/` |
| 10 | Validação consolidada | Baixa | somente execução + anexo |
| 11 | Registries, marco com o FECHO DA ONDA 3, arquivamento | Trivial | RESOLVIDA, PLAN, este PROMPT |

**Ordem:** 0 → 1 → … → 11. A ETAPA 1 é pré-requisito de 2 a 5; a 3 depende do regime de falha criado na 1; a 9 vem depois da 8.

## FINDINGS E DÍVIDA TÉCNICA

Preenchida durante a execução, uma linha por finding.

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | O regime de falha de refresh do dublê (metade 1 do S35) **já existia**: foi entregue na onda 1 (BANCADA), depois de a §4.2.5 ter sido escrita | Nenhum — só a metade 2 (o `refreshList` do `ctx-runs`) restava | Declarado como já entregue; a etapa executou só o call site |
| F2 | 0 | Info | `SourcesListExt.recarregar` e `SystemsListExt` **já tratam** as duas formas de falha do refresh: são a forma de REFERÊNCIA que o item manda copiar, não alvo de correção | Nenhum | O item recaiu só sobre `ExtractionActions.refreshList` |
| F3 | 2 | Média | A guarda `check-http-lang` passou a acusar o CERTO: com o carimbo movido para o transporte compartilhado, o `fetch` injetado no paginador não escreve mais `comIdioma` | `npm run lint` vermelho por uma correção correta | A guarda aprendeu a reconhecer a DELEGAÇÃO ao transporte (que ela mesma cobra como cliente) — reconhecida, não afrouxada |
| F4 | 2 | Baixa | `makeError` saiu junto com o transporte local do `Api.js`, mas o `guid` ainda o chamava | `no-undef` no lint, e `guid` estouraria em runtime | O transporte passou a expor `erro()` como API pública, para quem recusa antes da requisição |
| F5 | 5 | Baixa | O `_num` do `ctx-notify` continua formatando NÚMERO pelo navegador (`toLocaleString`) — mesma classe do S41, item que a revisão não levantou | Formato de número muda com a máquina | **Não corrigido de carona**: registrado aqui, e a asserção do caso foi estreitada ao caminho da DATA |
| F6 | 7 | Info | As 13 guardas do S47 estão cobertas por **9 casos**: três casos cobrem duas guardas cada (sortOrder+cooldown, candidata+grupo, teto+token), e o par CSRF virou um caso só porque a sede agora é única | Nenhum — a cobertura é por guarda, não por caso | Mapeamento declarado aqui |
| F7 | 8 | **Alta** | Quatro mutações sobreviveram na 1ª passada, cada uma por uma sonda fraca: asserção de IGUALDADE (invariante sob a mutação), fixture barrado por uma segunda guarda, rejeição aceita sem conferir o MOTIVO, e recursão infinita que **matava a bancada** sem produzir linha de FAIL | Quatro itens sem discriminador | As quatro sondas foram endurecidas; a 2ª passada fechou em 27/27 |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | Nenhuma. As 27 mutações derrubaram o caso nomeado (as quatro que sobreviveram na 1ª passada caíram depois de a sonda ser endurecida) | — | — |
