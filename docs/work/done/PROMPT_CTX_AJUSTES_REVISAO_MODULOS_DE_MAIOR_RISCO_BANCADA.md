# PROMPT — Ajustes da revisão, ONDA 1: bancada

**Ref:** [PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md](../PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md) — a linha da onda 1 na §3.3, o bloco **Bancada** da §4.1 (A18), as §§4.3.1 e 4.3.3 (A3, A38, A27), o S35 da §4.2.5 (B85), o §7 "ONDA 1" e as etapas 5–10 do §8 são a fonte da verdade; este PROMPT executa, não re-decide. [§4 da revisão](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md#4-achados) — evidência de cada achado. Moldes a copiar: `test/lib/test-credit.js:230-240` (linha de fecho com piso), `test/lib/test-ia-conversa.js` (cão de guarda com `clearTimeout`), `mav-context-engine-shell/tools/check-view-integrity.js` (contrato de guarda), `apps/ctx-sources/webapp/ext/controller/SystemsListExt.js:165-182` (as duas formas de falha de refresh, já tratadas).
**Pré-requisito:** a ONDA 0 fechada — [PROMPT_…_FRONTEIRA](PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_FRONTEIRA.md) em `docs/work/done/` e a linha de base em `anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/` (conferido na ETAPA 0). Nenhuma onda posterior começou.
**Resultado:** uma suíte que não imprime a linha de fecho, ou que sai 0 com o boot quebrado, passa a **reprovar** — `npm test` deixa de decidir só por `r.status === 0`. Todo boot `cds.test` arma cão de guarda que **segura o processo**, e não um timer `.unref()` que o deixa sair 0 com promessa pendente. O dublê de `cds` do copiloto recusa CQN sobre entidade ou coluna fora do CSN. O instrumento de medição prova a própria convenção de exports por `--self-test`. O dublê do Fiori Elements ganha regime de falha de refresh, e as mutações `M-B-9a`–`c`, que hoje sobrevivem, passam a derrubar um caso nomeado.

Categoria: SIMPLES — a onda toca bancada, dublês e um script de medição; nenhum caminho de produção do backend ou do shell muda. Sem seção de validação profunda.

## Diretivas de Implementação

1. **Consistência de padrão** — A linha de fecho é a que 43 das 67 suítes já imprimem (`test/lib/test-credit.js:239`): `OK — N caso(s), nenhum falhou.` ou `N caso(s) falharam.`. A guarda nova segue o contrato das seis marcas do [PLAN §4.3](../PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md), molde `mav-context-engine-shell/tools/check-view-integrity.js`.
2. **Zero breaking changes** — Nenhum arquivo de `srv/`, `mtx/`, `db/` ou `apps/*/webapp/` é alterado. O diff vive em `test/`, `scripts/`, `package.json`, `tools/` do shell e `docs/`. Suíte que hoje passa continua passando: o fecho é acrescentado, nunca troca asserção.
3. **Leitura antes de escrita** — Ler o trecho antes de editar, no mesmo turno. As linhas citadas foram medidas em 2026-09-12 e a ETAPA 0 as reconfere.
4. **Validação de premissas externas** — Todo arquivo, linha e contagem citado tem a existência conferida na ETAPA 0 antes da primeira edição.
5. **Findings** — Registrar na tabela `FINDINGS E DÍVIDA TÉCNICA` ao final de cada etapa, com a saída real.
6. **Premissas de framework** — `cds.test` e o contrato de saída 0/42/FAIL estão provados no repo (`docs/standards/testing.md §2`, `scripts/run-all-tests.js:10-18`). Nada além disso é prescrito.
7. **Contrato de retorno de lib externa** — O regime do dublê FE existe porque `ODataModel#refresh()` do UI5 falha de **duas formas**, e o repositório já trata as duas no molde bom (`apps/ctx-sources/webapp/ext/controller/SystemsListExt.js:165-172`):

   ```js
   function recarregar(oScope) {
     if (typeof oScope.refresh !== "function") { return Promise.resolve(); }
     try {
       return Promise.resolve(oScope.refresh()).catch(function () { return null; });
     } catch (oErr) { return Promise.resolve(); }
   }
   ```

   Exceção síncrona **e** promessa rejeitada. O dublê tem de saber produzir as duas, senão nenhum caso distingue quem trata de quem engole. A ETAPA 0 confere se há tipos do UI5 no repo; havendo, colar a linha do `d.ts`; não havendo, esta é a evidência.
8. **Cada etapa fecha com a sua bateria, e a bateria é uma por vez.** Nunca rodar `npm test` do backend concorrendo com a bancada do shell (Diretiva 9 da onda 0). Suíte de boot `cds.test` leva dezenas de segundos; a bateria inteira leva ~77 s medidos na linha de base.
9. **Ambiente antes de bateria.** `ls node_modules | wc -l` no backend antes do primeiro `npm test`: poucas entradas ou `.bin` vazio ⇒ `npm ci` antes, nunca `npm install`. Bateria que termina rápido demais mede o vácuo (F4 da onda 0).
10. **Comandos no Git Bash.** Os `.md` e os `.js` são editados com ferramenta de edição, nunca por pipeline do PowerShell.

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

Esta é a primeira onda que escreve código, e ela existe por uma razão de ordem: **a bancada mede o que as ondas 2 a 6 vão entregar, e hoje ela deixa passar duas classes de vácuo**. Um boot de `cds.test` que lança sai `0` com `ℹ tests 0`, sem SKIP e sem o erro no log, porque o cão de guarda é `.unref()` e o runner decide só pelo código de saída (`scripts/run-all-tests.js:131`); a mutação `M-A-1`/`MP23` foi plantada em quatro suítes e as quatro saíram `0` em 0,23 s. E uma promessa que nunca assenta sai `0` sem imprimir nada: a `MP24` provou isso em `test-ai-fundacao`. Enquanto isso valer, qualquer discriminador escrito nas ondas seguintes pode nascer verde por vácuo (risco R7 do PLAN).

As outras três peças são pré-requisitos do mesmo tipo. O dublê de `cds` do copiloto aceita entidade e coluna que não existem, então o CQN de `renameConversation`/`deleteConversation` — que só roda sob esse dublê — está sem prova real (A18). O instrumento que escolhe o perímetro da próxima revisão não prova a própria convenção (A27). E o dublê do Fiori Elements não sabe falhar um refresh, sem o que o discriminador de `B58+B67+B85`, da onda 3, não existe (S35 do PLAN: "o regime do dublê vem primeiro").

Medições de 2026-09-12, que a ETAPA 0 reconfere: **67 suítes**, das quais **24 não imprimem linha de fecho**; **20** arquivos em `test/integration/`, **19** com `cds.test` e **18** com `.unref()` no timer de boot; **16** de 67 com piso anti-vacuidade; `test/lib/test-ia-conversa.js` é a única suíte `test/lib` com cão de guarda. A §4.3.1 do PLAN fala em "24 suítes `cds.test`" — número da revisão de 2026-09-11, hoje 19; a ETAPA 0 registra a divergência e vale o medido.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-09-12. Se a execução ocorrer >7 dias depois, re-validar **todos** os comandos abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisito: onda 0 fechada e linha de base disponível

```bash
ls docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_FRONTEIRA.md
grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md | head -1   # "ondas executadas: 0 (FRONTEIRA, …)"
ls docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/ | wc -l                        # 8
grep -E "^  [0-9]+ suíte\(s\): " docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/linha-de-base-backend-test.txt
```

- Qualquer um vazio → **ABORTAR**: a onda 0 não fechou e não há linha de base contra a qual medir regressão.
- A linha de sumário é a **referência desta onda**: nenhuma suíte pode passar de PASS a FAIL sem estar declarada aqui. Ela dá o número de suítes da partida (67) e o veredito (`66 pass, 0 fail, 1 skip`).

### 0.2 Ambiente (Diretiva 9)

```bash
ls node_modules | wc -l          # centenas; poucas entradas ⇒ `npm ci` antes de qualquer bateria
ls node_modules/.bin | wc -l     # ≠ 0
ls -d node_modules/@sap/cds      # existe — senão `npx cds` cai no cds-dk global
```

### 0.3 Ancoragem — cada recurso citado por este PROMPT

- [ ] `find test -name "test-*.js" | wc -l` → `67`.
- [ ] Suítes sem linha de fecho — a lista que a ETAPA 1 percorre, **24** arquivos:
      `for f in $(find test -name "test-*.js" | sort); do grep -q "caso(s), nenhum falhou\|caso(s) falharam\|nenhum caso falhou" "$f" || echo "$f"; done | wc -l`
- [ ] `ls test/integration/test-*.js | wc -l` → `20`; `grep -ln "cds.test" test/integration/test-*.js | wc -l` → `19`; `grep -ln "unref()" test/integration/test-*.js | wc -l` → `18`.
- [ ] `grep -n "r.verdict = r.status === 0" scripts/run-all-tests.js` → `:131`.
- [ ] `grep -n "SKIP_EXIT_CODE = 42" scripts/run-all-tests.js` → `:31`; `grep -n "function discoverSuites" scripts/run-all-tests.js` → `:54`.
- [ ] `sed -n '239p' test/lib/test-credit.js` → a linha de fecho no formato `OK — ${passed} caso(s), nenhum falhou.`
- [ ] `grep -c "CAO_DE_GUARDA" test/lib/test-ia-conversa.js` → ≥ 2 (declaração e `clearTimeout`).
- [ ] `grep -n "associação não declarada no dublê" test/lib/test-ia-conversa.js` → 1 linha (o dublê já lança para associação, e é a forma a estender para entidade e coluna).
- [ ] `grep -n "ALIAS_DE_PROJECAO\|function valorDe\|function rodarSelect" test/lib/test-ia-conversa.js` → as três âncoras do dublê.
- [ ] `ls scripts/medir-risco-revisao.js` e `grep -c "self-test\|selfTest" scripts/medir-risco-revisao.js` → **0** (confirma que é novo).
- [ ] `grep -n "function exportsDe" scripts/medir-risco-revisao.js` → a função que o A27 corrige.
- [ ] `grep -n "alvo.refresh = function" ../mav-context-engine-shell/tools/fe-extension-api-double.js` → `:357`; `grep -n "refresh: function" ../mav-context-engine-shell/tools/fe-extension-api-double.js` → `:218` (o do modelo).
- [ ] `sed -n '165,172p' ../mav-context-engine-shell/apps/ctx-sources/webapp/ext/controller/SystemsListExt.js` → o `recarregar` com `Promise.resolve(...).catch(...)` **e** `try/catch` (o molde da Diretiva 7).
- [ ] `grep -n "function repintarModelo" ../mav-context-engine-shell/apps/ctx-sources/webapp/ext/controller/SystemsListExt.js` e `grep -n "recarregar\|repintarModelo" ../mav-context-engine-shell/apps/ctx-sources/webapp/ext/controller/SourcesListExt.js` → os call sites que as mutações `M-B-9*` atacam.
- [ ] `node -e "const p=require('./package.json');console.log(p.scripts.lint, '|', p.scripts.test)"` → `eslint .` e `node scripts/run-all-tests.js`; `grep -c "lint:guardas" package.json` → **0**.
- [ ] Tipos do UI5 no shell (Diretiva 7): `ls ../mav-context-engine-shell/node_modules/@sapui5 2>/dev/null | head -3` — havendo `d.ts` de `ODataModel`, colar a linha do contrato de `refresh` na Diretiva 7; não havendo, registrar em F que a evidência é o call site do `ctx-sources`.

Divergência em qualquer linha → **PARAR** (protocolo, item 5). Exceção já prevista e **não bloqueadora**: a contagem de suítes `cds.test` (PLAN diz 24, medido 19) e a de `.unref()` (18) — registrar em F1 e usar o medido.

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado.

---

## ETAPA 1 — Linha de fecho em toda suíte (Complexidade: Média)

**Arquivos:** as **24** suítes que a ETAPA 0 listou, em `test/integration/` e `test/lib/`.

Toda suíte passa a imprimir, como última linha antes do `process.exit`, o fecho com o total executado. É o que torna "a suíte não rodou" distinguível de "a suíte passou".

### 1.1 Forma única, copiada do molde

Para cada arquivo da lista, acrescentar antes do `process.exit` final, no molde de `test/lib/test-credit.js:236-240`:

```js
console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
process.exit(failures === 0 ? 0 : 1);
```

- O nome das variáveis de contagem **varia por suíte** (`passed`/`failures`, `ok`/`erros`, contadores locais). Ler cada arquivo e usar as que ele já tem; se a suíte não contar casos, criar os dois contadores no molde do arquivo vizinho da mesma pasta. **Não** trocar asserção nem alterar a lógica de nenhum caso.
- Suíte que sai `42` (SKIP) imprime `SKIP: <motivo>` e **não** precisa de fecho — o caminho de skip é anterior.
- Suíte que já imprime um fecho equivalente com outra redação passa a usar a forma acima, para que a guarda tenha um só padrão a reconhecer.

### 1.2 O runner deixa de decidir só pelo código de saída

Em `scripts/run-all-tests.js`, o veredito de `:131` passa a exigir o fecho para `PASS`:

```js
// ANTES
r.verdict = r.status === 0 ? 'PASS' : (r.status === SKIP_EXIT_CODE ? 'SKIP' : 'FAIL');
// DEPOIS
const FECHO_RE = /caso\(s\), nenhum falhou\.|caso\(s\) falharam\.|nenhum caso falhou\./;
const fechou = FECHO_RE.test(`${r.stdout}\n${r.stderr}`);
r.verdict = r.status === SKIP_EXIT_CODE ? 'SKIP'
  : r.status !== 0 ? 'FAIL'
  : fechou ? 'PASS'
  : 'FAIL';
r.semFecho = r.status === 0 && !fechou;
```

E o sumário nomeia a causa: onde hoje imprime a lista de falhas (`:173`), a suíte sem fecho sai com o motivo `(exit 0 sem linha de fecho — a suíte não chegou ao fim)`.

### Validação da Etapa 1

**Estática:**

- [ ] `for f in $(find test -name "test-*.js" | sort); do grep -q "caso(s), nenhum falhou\|caso(s) falharam\|nenhum caso falhou" "$f" || echo "SEM FECHO: $f"; done` → **sem saída**.
- [ ] `grep -n "FECHO_RE\|semFecho" scripts/run-all-tests.js` → a constante, o teste e o uso no sumário.
- [ ] `node --check scripts/run-all-tests.js` e `for f in $(find test -name "test-*.js"); do node --check "$f" || echo "SINTAXE: $f"; done` → sem saída.

**Runtime:**

- [ ] Comando: `NO_COLOR=1 npm test 2>&1 | grep -E "^  [0-9]+ suíte\(s\): |OK — nenhuma suíte falhou"`
  Output esperado: `67 suíte(s): 66 pass, 0 fail, 1 skip` e `OK — nenhuma suíte falhou.` — **o mesmo veredito da linha de base**. Qualquer suíte que passe a FAIL aqui é regressão desta etapa e volta ao 1.1.
- [ ] Comando (discriminador do próprio mecanismo): numa **cópia temporária**, comentar a linha de fecho de `test/lib/test-credit.js` e rodar `node scripts/run-all-tests.js 2>&1 | grep -c "test-credit"`.
  Output esperado: a suíte aparece como `FAIL` com o motivo `exit 0 sem linha de fecho`; sem a mudança de `:131` ela sairia `PASS`.

---

## ETAPA 2 — Cão de guarda que segura o processo (Complexidade: Média)

**Arquivos:** as **18** suítes de `test/integration/` com `.unref()` no timer de boot.

Um timer `.unref()` não impede o Node de sair com código 0 enquanto uma promessa continua pendente: é por isso que o boot quebrado sai `0` com `tests 0`.

### 2.1 Trocar a forma em cada suíte

```js
// ANTES (molde de test/integration/test-cud-guardrails.js:60-67)
await Promise.race([
  cds.test(ROOT),
  new Promise((_, rej) => setTimeout(() => rej(new Error('timeout de boot (90s)')), 90000).unref()),
]);
// DEPOIS
let CAO_BOOT;
try {
  await Promise.race([
    cds.test(ROOT),
    new Promise((_, rej) => { CAO_BOOT = setTimeout(() => rej(new Error('timeout de boot (90s)')), 90000); }),
  ]);
} finally {
  clearTimeout(CAO_BOOT);
}
```

- O `finally` é obrigatório: sem ele o timer sem `unref` segura o processo por 90 s **mesmo no caminho de sucesso**.
- O `try/catch` externo que hoje converte a falha em `SKIP: … process.exit(42)` **permanece como está**: pré-condição de ambiente ausente continua sendo SKIP. O que muda é que a promessa pendente deixa de poder sair 0 em silêncio.
- Onde a suíte já usa `clearTimeout` (`test/lib/test-ia-conversa.js`), nada muda.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -rn "unref()" test/integration/test-*.js test/lib/test-*.js` → **sem saída**.
- [ ] `grep -rln "clearTimeout(CAO_BOOT)" test/integration/test-*.js | wc -l` → `18`.
- [ ] `for f in $(find test -name "test-*.js"); do node --check "$f" || echo "SINTAXE: $f"; done` → sem saída.

**Runtime:**

- [ ] Comando: `NO_COLOR=1 npm test 2>&1 | grep -E "^  [0-9]+ suíte\(s\): "`
  Output esperado: `67 suíte(s): 66 pass, 0 fail, 1 skip`, e a duração total **sem** crescimento de ~90 s (prova de que o `clearTimeout` está no lugar).
- [ ] Comando (a mutação que a onda existe para morder — `M-A-1`/`MP23`): numa **cópia temporária**, plantar `throw new Error('MP23')` como primeira instrução do `cds.service.impl` de `test-cud-guardrails`, `test-rule-motor`, `test-authz` e `test-systems`, e rodar `node scripts/run-all-tests.js` em cada uma.
  Output esperado: as quatro saem **FAIL**. Hoje as quatro saem `0` em ~0,23 s. Reverter a cópia e conferir por `sha256sum` antes e depois.

---

## ETAPA 3 — `scripts/check-harness.js` e a cadeia `lint:guardas` (Complexidade: Média)

**Arquivos:** `scripts/check-harness.js` (novo), `package.json`.

A guarda torna as duas regras acima permanentes: ela reprova a suíte nova que nascer sem fecho ou com cão de guarda `.unref()`, antes de a bateria rodar.

### 3.1 A guarda, com as seis marcas do contrato

`scripts/check-harness.js`, no molde de `mav-context-engine-shell/tools/check-view-integrity.js`:

- **Raiz por parâmetro:** `const ROOT = process.argv[2] || path.resolve(__dirname, '..')` — toda mutação roda em cópia temporária.
- **`coletar()` faz I/O, `verificar()` é puro:** `coletar` devolve `[{ rel, src }]` de `test/**/test-*.js`; `verificar(itens)` devolve a lista de violações.
- **Decide duas regras:** (a) o fonte contém a linha de fecho (mesmo `FECHO_RE` do runner, declarado uma vez e exportado, para que runner e guarda não divirjam); (b) suíte que chama `cds.test(` não contém `.unref()` e contém `clearTimeout`.
- **`selfTest()` no início do `main()`**, com corpus **em memória** de três suítes sintéticas — uma que fecha e limpa o timer (limpa), uma sem fecho, uma com `.unref()` — mais um controle negativo: um arquivo que menciona `unref()` **dentro de string ou comentário** não é acusado. A guarda mede o código sem comentários (`replace` de blocos e de linha), como a §6.7 do PROMPT_GUIDE exige.
- **Piso anti-vacuidade:** menos de 40 suítes coletadas é saída ≠ 0 com a mensagem `corpus vazio ou incompleto`, nunca "OK".
- **Mensagem** no formato `arquivo:linha: o quê — o que fazer`.

### 3.2 Cadeia

```json
"lint:guardas": "node scripts/check-harness.js",
"lint": "eslint . && npm run lint:guardas"
```

### Validação da Etapa 3

**Estática:**

- [ ] `grep -n "process.argv\[2\]\|function coletar\|function verificar\|function selfTest\|PISO" scripts/check-harness.js` → as cinco marcas.
- [ ] `node -e "const p=require('./package.json');console.log(p.scripts['lint:guardas']||'AUSENTE');console.log(p.scripts.lint)"` → o script novo e `lint` chamando-o.
- [ ] `node --check scripts/check-harness.js`.

**Runtime:**

- [ ] Comando: `node scripts/check-harness.js; echo "exit=$?"`
  Output esperado: a linha de self-test OK, a contagem de suítes conferidas (`67`) e `exit=0`.
- [ ] Comando (discriminador): numa **cópia temporária**, restaurar `.unref()` numa suíte e apagar o fecho de outra, e rodar `node scripts/check-harness.js <cópia>; echo "exit=$?"`
  Output esperado: as duas violações nomeadas com `arquivo:linha` e `exit=1`.
- [ ] Comando (mutação no próprio check): aceitar `unref()` como cão de guarda (inverter a regra b) → o `selfTest()` sai ≠ 0 e a guarda recusa rodar. Reverter.
- [ ] Comando: `npm run lint; echo "exit=$?"` → `exit=0`, com o `eslint` e a guarda na mesma cadeia.

---

## ETAPA 4 — O dublê de `cds` recusa o que o CSN não tem (A18) (Complexidade: Média)

**Arquivos:** `test/lib/test-ia-conversa.js`.

O dublê já lança para **associação** não declarada (`valorDe`); passa a lançar também para **entidade** fora do modelo e **coluna** inexistente — como o CAP faz em produção.

### 4.1 Fonte da verdade do dublê

Declarar no topo do dublê o conjunto de entidades e, por entidade, o conjunto de colunas aceitas, derivado das constantes `ENT.*` e de `ALIAS_DE_PROJECAO` que a suíte já mantém. Toda leitura de campo (`valorDe`) e todo `rodarSelect`/`UPDATE`/`DELETE` passam por essa conferência:

- entidade que não está no conjunto → `throw new Error('entidade fora do CSN do dublê: <nome>')`;
- coluna que não existe na entidade (depois de resolver o alias de projeção) → `throw new Error('coluna fora do CSN do dublê: <entidade>.<coluna>')`.

### 4.2 Casos que provam o regime

Acrescentar à suíte, na seção do dublê:

- CQN sobre entidade fora do CSN **lança**;
- CQN sobre coluna inexistente **lança** (hoje devolve `undefined`, `:252`);
- entidade não semeada, mas declarada, continua devolvendo `[]` (`:306`) — o regime novo não pode transformar "tabela vazia" em erro;
- `renameConversation` e `deleteConversation` exercitados **sob o dublê estrito**, provando que os CQN deles resolvem contra o modelo.

O piso de casos da suíte (`ESPERADOS`) sobe pelo número de casos acrescentados.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -n "fora do CSN do dublê" test/lib/test-ia-conversa.js` → as duas mensagens.
- [ ] `grep -n "ESPERADOS" test/lib/test-ia-conversa.js` → o piso atualizado.

**Runtime:**

- [ ] Comando: `node test/lib/test-ia-conversa.js 2>&1 | tail -3`
  Output esperado: `OK — <N> caso(s), nenhum falhou.` com `N` = 79 + os casos novos, e exit 0.
- [ ] Comando (mutação que TEM de falhar): trocar o nome da entidade no CQN de `renameConversation`/`deleteConversation` (`srv/ai-service.js:1535-1536` — conferir a âncora, o trecho medido hoje está em `resolverParaManutencao`) por um inexistente e rodar a suíte.
  Output esperado: **FAIL** nomeando o caso. Hoje a suíte sai verde com a troca. Reverter `srv/ai-service.js` e conferir por `sha256sum` — **nenhum arquivo de produção fica alterado por esta onda**.

---

## ETAPA 5 — O instrumento prova a própria convenção (A27) (Complexidade: Baixa)

**Arquivos:** `scripts/medir-risco-revisao.js`.

O instrumento que escolhe o perímetro de uma revisão ganha `--self-test`, e a convenção que ele declara passa a ser conferida por fixture.

### 5.1 `--self-test` antes de qualquer medição

No topo do script, depois do parse de `opt`: se `--self-test` estiver presente, rodar `selfTest()` e sair com o código dele, **sem** exigir `<raiz>` nem varrer árvore.

### 5.2 O fixture do A27 e a correção que ele cobra

Fixture em memória com um módulo cujo bloco `module.exports = { … }` contém **uma linha de comentário com vírgula** no meio e dois nomes reais em volta. Esperado: `exportsDe` devolve exatamente os nomes reais, sem inventar palavra do comentário e sem perder o nome seguinte a ele.

`exportsDe` passa a ler o bloco **sem comentários** (a função `semComentarios` já existe em `:102-123` e hoje não é usada nesse caminho). Controle negativo: um módulo sem comentário nenhum continua devolvendo o mesmo conjunto de antes.

Escopo: esta etapa entrega **o mecanismo de self-test e o fixture de exports (A27)**. As demais convenções da §4.3.3 do PLAN (A84, A104–A107, A124, A149) são da onda 5 e entram como fixtures adicionais no mesmo `selfTest()` — não abrir agora.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -n "self-test\|function selfTest" scripts/medir-risco-revisao.js` → o modo e a função.
- [ ] `grep -n "semComentarios" scripts/medir-risco-revisao.js` → usada também em `exportsDe`.

**Runtime:**

- [ ] Comando: `node scripts/medir-risco-revisao.js --self-test; echo "exit=$?"`
  Output esperado: uma linha por fixture com `OK`, o total, e `exit=0`.
- [ ] Comando (mutação `ML14`, que hoje sobrevive): devolver `exportsDe` à leitura com comentários e rodar `--self-test`.
  Output esperado: o fixture acusa o nome inventado e o perdido, e o comando sai `exit=1`. Reverter.
- [ ] Comando: `node scripts/medir-risco-revisao.js . srv --top=5 | head -5` → a medição normal continua funcionando (o modo self-test não quebrou o caminho de uso).

---

## ETAPA 6 — Regime de falha de refresh no dublê do Fiori Elements (B85) (Complexidade: Média)

**Arquivos:** `mav-context-engine-shell/tools/fe-extension-api-double.js`, `mav-context-engine-shell/tools/test-verbos-runtime.js`.

Sem um dublê que saiba falhar um refresh, nenhum caso distingue quem trata a falha de quem a engole — e o discriminador de `B58+B67+B85`, da onda 3, não existe.

### 6.1 As duas formas de falha, no dublê

- `criarExtensionAPI({ refreshRejeita: '<motivo>' })` → `alvo.refresh()` (`:357-361`) devolve `Promise.reject(new Error(motivo))`, contando a chamada como hoje.
- `criarExtensionAPI({ refreshLanca: '<motivo>' })` → `alvo.refresh()` **lança** síncrono.
- `criarModelo(..., { refreshLanca: '<motivo>' })` → `modelo.refresh()` (`:218-221`) lança, que é o caso real do `ODataModel#refresh()` com mudanças pendentes.
- As três formas registram na `linhaDoTempo`, para que o caso possa afirmar **que o refresh foi tentado** e não apenas que nada quebrou.

### 6.2 Casos na bancada, sobre o molde que já trata

Casos novos em `tools/test-verbos-runtime.js` sobre `recarregar` e `repintarModelo` do `ctx-sources` (`SystemsListExt.js:165-182` e a gêmea em `SourcesListExt.js`):

- refresh que **rejeita**: o verbo conclui, o sucesso continua anunciado e não há rejeição solta;
- refresh que **lança**: idem;
- `getModel().refresh()` que lança: o erro não fica mudo e o fluxo termina.

Os call sites do `ctx-runs` (`ExtractionActions.js`) **não** são tocados aqui: eles são o item `B58+B67+B85` da onda 3, e é contra os casos desta etapa que a correção de lá será medida.

### Validação da Etapa 6

**Estática:**

- [ ] `grep -n "refreshRejeita\|refreshLanca" tools/fe-extension-api-double.js` → as três formas.
- [ ] `grep -c "refreshRejeita\|refreshLanca" tools/test-verbos-runtime.js` → ≥ 3 (os casos novos).

**Runtime:**

- [ ] Comando: `cd ../mav-context-engine-shell && node tools/test-verbos-runtime.js 2>&1 | tail -3`
  Output esperado: `… = <N> caso(s).` com `N` ≥ 166 + os casos novos, e `OK — nenhum caso falhou.`
- [ ] Comando (mutações `M-B-9a`, `M-B-9b`, `M-B-9c`, que **sobrevivem hoje**): numa **cópia temporária** do shell, remover uma por vez o `.catch` de `recarregar`, o `try/catch` síncrono e o `catch` de `repintarModelo`, e rodar `node tools/test-verbos-runtime.js`.
  Output esperado: cada mutação derruba **exatamente** o caso nomeado, com `exit ≠ 0`. Reverter cada uma com `sha256sum` conferido antes e depois.
- [ ] Comando: `cd ../mav-context-engine-shell && npm run lint; echo "exit=$?"` → `exit=0` (a cadeia `check:front` inteira continua verde).

---

## ETAPA 7 — Validação consolidada (Complexidade: Baixa)

**Arquivos:** somente execução; o anexo da onda.

Registrar o baseline **antes** de atribuir qualquer falha a esta entrega: só contam regressões introduzidas aqui.

**Runtime (obrigatória):**

- [ ] `NO_COLOR=1 npm test > docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda1-backend-test.txt 2>&1; echo "exit=$?" >> …` → `OK — nenhuma suíte falhou.` e a linha de sumário com **67 suítes** e `0 fail`; comparar com `linha-de-base-backend-test.txt` e declarar a diferença de contagem de casos.
- [ ] `NO_COLOR=1 npm run lint` e `NO_COLOR=1 npm run lint:docs` → `exit=0` os dois, gravados no anexo.
- [ ] `( cd ../mav-context-engine-shell && NO_COLOR=1 npm run lint )` → `exit=0`, gravado no anexo.
- [ ] Tabela das mutações da onda, com a saída real de cada uma: `M-A-1`/`MP23` (4 suítes), `MP24`, a do fecho (ETAPA 1), a do `unref` no self-test (ETAPA 3), a de `ai-service` (ETAPA 4), `ML14` (ETAPA 5) e `M-B-9a`–`c` (ETAPA 6). Cada linha diz: mutação, caso que TEM de falhar, resultado observado. Mutação que **não** derrubar o caso nomeado é finding crítico — a correção não está provada.
- [ ] `npx cds compile db/schema.cds --to csn | sha256sum` → idêntico ao `csn-antes.sha256` da onda 0 (a §2 do PLAN declara **sem schema change**).
- [ ] `git status --porcelain` dos dois repositórios: nenhum arquivo de `srv/`, `mtx/`, `db/`, `apps/*/webapp/` alterado por esta onda.

---

## ETAPA 8 — Sincronização de registries de dívida e arquivamento deste PROMPT (Complexidade: Trivial)

**Arquivos:** `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` (cabeçalho), este PROMPT, `docs/INDEX.md` (gerado).

Última etapa, sempre. Operações git nunca são etapa.

### 8.0 Inventário de `PENDENTE-CONSUMIDOR` — nada é herdado (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/ ../mav-context-engine-shell/apps/ ../mav-context-engine-shell/tools/` → cada hit listado com a frente dona. Os três de 2026-09-12 (`schema.cds:79`, `:109`, `readers.js:15`) pertencem a frentes que a **onda 5** decide; ficam listados, não herdados em silêncio.
- [ ] Símbolo novo desta onda sem consumidor (export de `check-harness.js`, opção do dublê): call site citado, ou comentado com marcador e frente, ou apagado.

### 8.1 Dívidas resolvidas/descartadas

Nenhuma prevista. A onda não fecha DT: ela entrega bancada.

### 8.2 Dívidas novas residuais

Nenhuma prevista. Mutação que sobreviver ao fim da ETAPA 7 vira DT com comando, output esperado e gatilho, nos dois registries no mesmo ato.

### 8.3 Marco na RESOLVIDA

- [ ] Nova seção `## §40 — Ajustes da revisão, onda 1: bancada (PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_BANCADA)` (ou o próximo número livre), com: o que entrou, os vereditos verbatim das duas baterias, a tabela de mutações com o resultado real, e o que ficou para as ondas seguintes. Acrescentar a linha correspondente ao **índice** do arquivo.

### 8.4 Onda registrada no PLAN, PROMPT arquivado, PLAN fica

- [ ] Status do PLAN → `… — ondas executadas: 0 (FRONTEIRA, 2026-09-12), 1 (BANCADA, AAAA-MM-DD)`.
- [ ] Com as três portas atravessadas: `mv docs/work/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_BANCADA.md docs/work/done/`.
- [x] Reescrever os links relativos deste PROMPT para a nova profundidade, no arquivo já movido. Em cada **alvo de link**, quatro trocas de prefixo: `done/X` vira `X` (o par da revisão passa a ser irmão); `PLAN_CTX_AJUSTES_…` ganha `../` (o PLAN ficou um nível acima); `../process/` e `../standards/` viram `../../…`; `anexos/` vira `../anexos/`.
      **Os padrões estão descritos em palavras de propósito.** Escrevê-los na forma literal faz a própria substituição alcançar esta linha e deixá-la com os dois lados idênticos — aconteceu na onda 0, e aconteceu **de novo** na onda 1, apesar do aviso em prosa que estava aqui. Aviso não protege; o que protege é o padrão não existir no texto, ou a substituição ser ancorada só em linhas que não começam por `- [`. Conferir depois, com saída vazia:
      `grep -o "](\.\{0,2\}[^)#]*\.md)" docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_BANCADA.md | sed 's/^](//; s/)$//' | sort -u | while read -r l; do [ -e "docs/work/done/$l" ] || echo "QUEBRADO $l"; done`
- [ ] `npm run gen:index` antes do grep de caminho antigo; `grep -rln --include="*.md" "work/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_BANCADA" docs/ | grep -v "/done/"` → vazio.

### Validação da Etapa 8

- [ ] `ls docs/work/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_BANCADA.md` → não existe; `ls docs/work/done/PROMPT_…_BANCADA.md docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → 2 arquivos.
- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → contém `1 (BANCADA`.
- [ ] `grep -c "BANCADA" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥1, e o índice do arquivo tem a linha da seção nova.
- [ ] `npm run gen:index && npm run lint:docs` → exit 0.

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador) | Baixa | somente leitura |
| 1 | Linha de fecho nas 24 suítes + veredito do runner deixa de sair só do código de saída (A38) | Média | `test/**/test-*.js`, `scripts/run-all-tests.js` |
| 2 | Cão de guarda não-`unref` nas 18 suítes `cds.test` (A3) | Média | `test/integration/test-*.js` |
| 3 | `scripts/check-harness.js` com self-test + cadeia `lint:guardas` (A3, A38) | Média | `scripts/check-harness.js` (novo), `package.json` |
| 4 | Dublê de `cds` estrito contra o CSN (A18) | Média | `test/lib/test-ia-conversa.js` |
| 5 | `--self-test` no instrumento de medição (A27) | Baixa | `scripts/medir-risco-revisao.js` |
| 6 | Regime de falha de refresh no dublê FE + casos (B85) | Média | `tools/fe-extension-api-double.js`, `tools/test-verbos-runtime.js` (shell) |
| 7 | Validação consolidada: duas baterias, lints e a tabela de mutações | Baixa | somente execução + anexo |
| 8 | Inventário de marcadores, marco na RESOLVIDA, onda no PLAN, este PROMPT em `done/` | Trivial | RESOLVIDA, PLAN, este PROMPT |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8, com backend antes do shell (§3.3 do PLAN). As ETAPAs 4 e 5 são independentes entre si e das 1–3; a 6 depende só da 0.

## FINDINGS E DÍVIDA TÉCNICA

Preenchida durante a execução, uma linha por finding.

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | Divergência de âncora prevista: a §4.3.1 do PLAN fala em "24 suítes `cds.test`"; medido em 2026-09-12 são 20 arquivos em `test/integration/`, 19 com `cds.test` e 18 com `.unref()` | Nenhum: o conjunto é o mesmo, a contagem da revisão envelheceu | Vale o medido; a contagem entra no §7 da onda como número reproduzível |
| F2 | 2 | **Alta** | **O cão de guarda sozinho não faz a mutação morder.** Com `M-A-1`/`MP23` plantada, `test-cud-guardrails`, `test-rule-motor` e `test-systems` saíram **42**, não FAIL: o `catch` do boot convertia **qualquer** falha em `SKIP: MainService não bootável localmente`, e SKIP não derruba a bateria. São **25** suítes com esse `catch`, contra o contrato de [testing.md §2](../../standards/testing.md), que reserva o 42 para ambiente ausente e diz que ele nunca vale para defeito | A correção do A3 estaria declarada e não provada: o boot quebrado continuaria invisível, por outro caminho | `test/_harness/boot.js` (novo) com `falhaDeBoot()`: driver `@cap-js/sqlite` ausente → SKIP 42; qualquer outra falha → FAIL 1 com o erro no log. As 25 suítes migradas; `test-pack-areas`, que já discriminava, passou a importar o detector em vez de manter cópia. Re-medido: a mesma mutação passa a sair `exit=1` com fecho impresso |
| F3 | 2 | Info | O alcance do `.unref()` no timer de boot é maior que o medido na ETAPA 0: além das 18 de `test/integration/`, há 7 em `test/lib/` e uma `zz-*` — **26** no total. E dois `.unref()` **não** são de boot (`test-worker-lifecycle.js:225`, `test-worker-observability.js:348`): são esperas deliberadas dentro de um caso, onde o timer não deve mesmo segurar o processo | Uma guarda que proibisse `.unref()` por arquivo acusaria os dois e seria desligada por ruído | A guarda mede a **janela de 6 linhas em torno do `cds.test(`**, não o arquivo; os dois timers de caso ficam intocados e o self-test tem um fixture só para eles |
| F4 | 2 | **Alta** | **A mutação `MP23` ficou no repositório e o script declarou reversão.** O `sha256` conferido era lido **pela própria execução**: como a execução anterior deixara o `throw` em `srv/service.js:267`, ele comparou o resíduo consigo mesmo e disse "IGUAL (revertido)". O serviço parou de subir, nove suítes deram timeout de boot de 90 s e o `eslint` acusou **52** `no-unreachable` | Arquivo de produção alterado por uma onda que declara não tocar produção; e a bateria seguinte mediria um repositório quebrado | Linha removida cirurgicamente (nunca `git checkout`: o arquivo tem trabalho não commitado do operador); `sha256` de volta a `f01ae0cbb6c9`, o da medição original, e a suíte que dava timeout fecha em 2 s. O script ganhou duas travas: **recusa mutar** arquivo que já contenha o marcador, e confere a reversão por `grep` do marcador, não só por hash |
| F5 | 7 | Info | `test/lib/test-lint-guard.js` (TC-QE-6) reprovou enquanto o resíduo do F4 estava na árvore, porque espelha `eslint .` e via os 52 erros. Não é defeito dele: é o detector funcionando | Nenhum depois do F4 corrigido | Nenhuma. Os 8 avisos `no-unused-vars` que restam são pré-existentes e não derrubam o lint |
| F6 | 6 | Média | **A prova por mutação quase se auto-aprovou.** O script que roda a bancada do shell usava `execFileSync` com o `maxBuffer` padrão de 1 MB; a saída de 172 casos estoura isso, e o erro de buffer chega como `exit ≠ 0`. As três mutações "derrubaram" o caso — e a linha de base também teria, se eu não a tivesse medido | Qualquer mutação pareceria morder, e o item fecharia com prova falsa — exatamente o que a §6.7 do PROMPT_GUIDE chama de validação com o sinal errado | `maxBuffer: 64 MB` e, sobretudo, uma **trava de linha de base**: o script aborta se a bancada já falhar **sem** mutação. Re-medido: base `exit=0` com 172 casos, e cada mutação derruba **o caso nomeado** (`V3c-R1`, `V3c-R2`, `V3-R3`) |
| F7 | 7 | Info | O `check-dist` do shell reprovou acusando `SystemsListExt.js` mais novo que o `dist/`. O arquivo **não** foi alterado: `git status` o mostra limpo e idêntico ao commit `2e8377c`. Quem mudou foi a **data**, porque a prova por mutação o reescreve e reverte três vezes, e o `check-dist` compara `mtime`, não conteúdo | Uma onda que não toca `webapp/` pareceria exigir rebuild do app | `touch -r` do artefato de `dist/` no arquivo, desfazendo o efeito colateral da medição — legítimo porque o conteúdo é bit a bit o mesmo, conferido por `git diff --quiet`. Depois: `npm run lint` do shell em `exit=0`. Para as ondas que **de fato** editarem `webapp/`, o rebuild continua obrigatório (risco R9 do PLAN) |
| F9 | 8 | Média | **A reescrita de links alcançou a própria linha de instrução — de novo.** A onda 0 registrou esse defeito e esta onda escreveu, na mesma linha, o aviso de que não podia acontecer. Aconteceu igual: os quatro pares literais no texto casaram a substituição e ficaram com os dois lados idênticos | O passo deixa de ser reexecutável pelo irmão seguinte, que copia este molde — e o registro do que mudou de caminho se perde | Os pares passam a ser descritos **em palavras**, sem a forma literal, de modo que não exista padrão a casar. Lição registrada no texto: aviso em prosa não protege um passo mecânico; o que protege é o padrão não existir, ou a substituição ser ancorada fora das linhas de checklist. Os links em si sempre estiveram certos — os 5 resolvem de `done/` e o `lint:doc-links` fecha em exit 0 |
| F8 | 7 | Info | O operador commitou durante a execução (`2e8377c feat: packs por area, afinidade por regra, copiloto e revisao de risco`). O estado de partida da onda 0 era `aa93281` + 99 entradas na working tree; o conteúdo é o mesmo, agora com a base fixada | Nenhum: a linha de base vale pelo conteúdo, não pelo ponteiro. As 47 entradas restantes são o trabalho desta onda | Nenhuma. Registrado para que a próxima onda saiba contra qual base a linha de base foi tirada |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | Nenhuma prevista. Mutação que sobreviver ao fim da ETAPA 7 vira DT com comando exato, output esperado e gatilho — correção não provada não fecha item | — | — |
