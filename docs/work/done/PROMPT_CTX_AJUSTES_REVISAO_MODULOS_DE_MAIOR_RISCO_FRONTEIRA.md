# PROMPT — Ajustes da revisão, ONDA 0: fronteira e linha de base

**Ref:** [PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md](../PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md) — §3.3 (onda 0), §7 "ONDA 0" e §8 etapas 1–4 são a fonte da verdade; este PROMPT executa, não re-decide. [§5 da revisão](PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md) — a linha "DT" traz os 54 ids que formam a fronteira. [DT_GUIDE §4.1](../../process/DT_GUIDE.md) — DT nasce nos dois registries no mesmo ato. Moldes: [execucao-estado.md](../anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/execucao-estado.md) (registro de estado de partida) e o primeiro bloco da §26 de `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` (bloco de DT `[rev]`).
**Pré-requisito:** o par da revisão em `docs/work/done/` com `Status: Executado` e a §26 nos registries (conferido na ETAPA 0). Esta é a primeira onda: nenhum PROMPT irmão anterior.
**Resultado:** existe `docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/` com um `README.txt` que abre pelo objetivo do PLAN, o estado de partida dos dois repositórios, a saída integral das baterias e dos lints dos dois repositórios com o código de saída de cada um, e o CSN de partida com hash. Os 54 achados de destino DT têm DT na CONSOLIDADA, as 15 DTs novas estão nos dois registries e os quatro contadores fecham entre si. `npm run lint:docs` sai 0. Este PROMPT está em `docs/work/done/`; o PLAN segue em `docs/work/` com a onda 0 registrada ao lado do Status.

Categoria: SIMPLES — a onda não toca código, teste, guarda nem build; toda escrita fica em `docs/`. Sem seção de validação profunda.

## Diretivas de Implementação

1. **Consistência de padrão** — O anexo segue o da revisão: `docs/work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/README.txt` (índice que abre pelo objetivo) e `execucao-estado.md:1-10` (estado de partida). Bloco de DT novo, se algum faltar, segue o primeiro bloco da §26 da CONSOLIDADA.
2. **Zero breaking changes** — Nenhum arquivo de código, teste, guarda ou build dos dois repositórios é alterado. O diff desta onda vive em `docs/` do backend e é vazio no shell; a ETAPA 4 prova isso comparando o `git status` de saída com o de partida.
3. **Leitura antes de escrita** — Ler o trecho antes de editar, no mesmo turno. As linhas citadas foram medidas em 2026-09-12; os registries mudam a cada entrega.
4. **Validação de premissas externas** — Todo arquivo, script, seção e contador citado tem a existência conferida na ETAPA 0 antes de qualquer escrita.
5. **Findings** — Registrar na tabela `FINDINGS E DÍVIDA TÉCNICA` ao final de cada etapa: o estado HEAD × working tree (F1), o veredito real de cada bateria (F2) e o que a fronteira exigiu escrever, se algo (F3).
6. **Premissas de framework** — Nenhuma API de framework é prescrita; `cds compile` é usado como o PLAN §2 já prescreve e como `scripts/gen-openapi.js` já usa.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega.
8. **Saída de bateria é gravada verbatim, nunca resumida.** A linha de base vale pelo que as baterias imprimiram, inclusive `FALHOU`, `SKIP` e timeout. Esta onda não corrige e não reexecuta "para ficar verde": um FAIL na partida é finding, e a onda seguinte é que decide o que fazer com ele. Cores desligadas com `NO_COLOR=1` (o runner já as desliga sem TTY, `scripts/run-all-tests.js:40`).
9. **Uma bateria por vez.** Nunca rodar `npm test` do backend concorrendo com `cds build`/`mbt build` no mesmo repositório, nem as duas baterias ao mesmo tempo: carga sobreposta derruba suíte por timeout e invalida os tempos. Sequencial; em Windows, suíte que depende de `SIGTERM` pode falhar ou pular — fica gravada como está e anotada em F2.
10. **Comandos desta entrega no Git Bash.** O `>` do PowerShell 5.1 grava BOM e `Get-Content | Set-Content` corrompe UTF-8; os arquivos do anexo nascem por redirecionamento no Bash e os `.md` são editados com ferramenta de edição, nunca por pipeline.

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

O PLAN corta 248 edições em sete ondas, uma por PROMPT. A onda 0 não escreve código: ela grava a linha de base contra a qual toda onda seguinte mede regressão (PLAN §8 etapa 2; risco R4) e confere que a fronteira — os 54 achados da §5 da revisão com destino DT — está nos dois registries antes de a primeira edição de código acontecer (P11). A ETAPA 10 da revisão ([PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO](PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO.md), 10.2) já escreveu as 15 DTs novas na §26 da CONSOLIDADA e reescreveu no lugar as existentes que a revisão redimensionou; o que esta onda faz é provar isso por comando e escrever só o que faltar.

Os arquivos do anexo são `.txt`/`.json` enquanto as ondas correm: `gen-index` e `lint-doc-links` os ignoram, e a saída bruta de uma bateria contém trechos que o lint leria como link. A última onda publica em `.md`, como a revisão fez na ETAPA 11 dela.

Estado medido em 2026-09-12, quando este PROMPT foi redigido: backend `aa93281` com 98 entradas na working tree (a revisão, os registries e as entregas em curso ainda não estão em HEAD); shell `146810e` com 3 entradas. A ETAPA 1 grava o estado do dia da execução, que pode ser outro.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-09-12. Se a execução ocorrer >7 dias depois, re-validar **todos** os comandos abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisito: PLAN aprovado, revisão arquivada, §26 presente

```bash
grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md      # 1 linha, contém "Planejado"
ls docs/work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md docs/work/done/PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO.md   # 2 arquivos
grep -n "^\*\*Status:\*\*" docs/work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md | head -1        # "4:**Status:** Executado (2026-09-11)"
grep -n "^## §26" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md                                          # 1 linha
git log --oneline -1 -- docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md
git diff HEAD --stat -- docs/debt/ docs/work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md | tail -1
```

- Sem `Planejado` na 1ª linha → **ABORTAR**: o PLAN não foi aprovado.
- Qualquer um dos três comandos seguintes vazio → **ABORTAR**: a revisão não está arquivada ou a §26 não existe; a premissa do PLAN caiu.
- Os dois últimos podem mostrar que a revisão e os registries vivem só na working tree (em 2026-09-12 era assim). **Prosseguir**: git é ato do operador, o estado de partida desta onda é HEAD + working tree (mesma convenção da P6 da revisão), e a ETAPA 1 o grava. Registrar em F1 se HEAD e working tree divergem. Não abrir DT por isso.

### 0.2 Ancoragem — cada recurso citado por este PROMPT

- [ ] `ls docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/` → não existe (o diretório nasce na ETAPA 1).
- [ ] `ls docs/work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/README.txt docs/work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/execucao-estado.md` → 2 arquivos (os moldes).
- [ ] `grep -c "^### " docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → `58`.
- [ ] `awk '/^## 1\./{f=1;next} /^## 2\./{f=0} f&&/^\| DT-/{n++} END{print n}' docs/debt/DIVIDAS_PENDENTES.md` → `54`.
- [ ] `awk '/^## 2\./{f=1;next} /^## 3\./{f=0} f&&/^\| DT-/{n++} END{print n}' docs/debt/DIVIDAS_PENDENTES.md` → `1`.
- [ ] `grep -c "^| DT-" docs/debt/DIVIDAS_REPRESADAS.md` → `3`.
- [ ] `sed -n '62p;71p' docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → a linha `**Total: 58 DTs ativas** …` e a linha `**54 + 1 + 3 = 58.** …`.
- [ ] `sed -n '65,68p' docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md | grep -o "# *[0-9]* —[^#]*" ` → `# 58 — o corpo`, `# 54 — acionáveis`, `#  1 — aguardando decisão`, `#  3 — represadas`.
- [ ] `sed -n '60p' docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md | grep -c "§26.*| ativa | 15 |"` → `1` (a §26 está no índice por origem, com 15).
- [ ] `grep -n "^## 1\." docs/debt/DIVIDAS_PENDENTES.md` → `19:## 1. ✅ Acionável agora — 54 DTs`.
- [ ] `awk '/^## 5\./,/^## 6\./' docs/work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md | grep "^| DT |" | cut -d'|' -f3 | tr -d ' ' | tr ',' '\n' | wc -l` → `54`.
- [ ] `awk '/^## §26/{f=1;next} f&&/^### /' docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md | grep -c "DT-"` → `15`.
- [ ] `ls scripts/run-all-tests.js scripts/lint-doc-links.js scripts/gen-index.js scripts/lint-regra-uma-sede.js db/schema.cds` → 5 arquivos.
- [ ] `ls ../mav-context-engine-shell/package.json ../mav-context-engine-shell/tools/test-verbos-runtime.js` → 2 arquivos.
- [ ] `grep -n "useColor" scripts/run-all-tests.js | head -1` → `:40` (`process.stdout.isTTY && !process.env.NO_COLOR`).
- [ ] `grep -n "OK — nenhuma suíte falhou" scripts/run-all-tests.js` → 1 linha (`:167`).
- [ ] `grep -c "OK — nenhum caso falhou" ../mav-context-engine-shell/tools/test-verbos-runtime.js` → `1`.
- [ ] `node -e "console.log(process.version)"` → `v18` ou superior; `npx cds --version | grep -c "@sap/cds"` → `1`.
- [ ] `grep -c "A146\|B154" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → `4` (só as linhas que declaram a refutação: P5, a linha `Refutado` da tabela da §1.1, R13 e o item do §7 que confere isto); este PROMPT não os cita como item.

Divergência em qualquer linha → **PARAR** (protocolo, item 5): a premissa caiu ou a linha se moveu; devolver ao PLAN.

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado.

---

## ETAPA 1 — Anexo desta onda e estado de partida (Complexidade: Baixa)

**Arquivos:** `docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/README.txt` (novo), `docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/execucao-estado.txt` (novo).

Criar o diretório do anexo com o índice que abre pelo objetivo do PLAN e gravar o estado dos dois repositórios antes de qualquer bateria.

### 1.1 README.txt — a primeira coisa que ele diz é para que serve o PLAN

Criar o arquivo com este conteúdo, literalmente (é o índice do diretório; `.txt` porque não é indexado nem link-conferido):

```text
Anexos do PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.

OBJETIVO DO PLAN: implementação. Executa os destinos fechados pela revisão
dos módulos de maior risco (docs/work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md,
§5): 94 correções, 62 guardas, 20 normas, 72 declarações e a conferência das
54 DTs, em sete ondas, cada uma com o próprio PROMPT
(PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_<ONDA>). A especificação
de cada item está no PLAN (§4); a revisão é só a fonte da evidência.

O QUE ESTE DIRETÓRIO GUARDA: a linha de base contra a qual cada onda mede
regressão, e a saída real de cada bateria e mutação que as ondas rodarem.
Enquanto as ondas correm os arquivos são .txt/.json (ignorados por gen-index
e lint-doc-links); a última onda os publica como .md.

  README.txt                           este índice
  execucao-estado.txt                  HEAD e `git status --porcelain` dos dois
                                       repositórios no início da onda 0
  linha-de-base-backend-test.txt       saída integral de `NO_COLOR=1 npm test`
                                       (scripts/run-all-tests.js) + `exit=<código>`
  linha-de-base-backend-lint.txt       `npm run lint` do backend + exit
  linha-de-base-backend-lint-docs.txt  `npm run lint:docs` do backend + exit
  linha-de-base-shell-lint.txt         `npm run lint` do shell (eslint, check:ws,
                                       check:deps, check:apps e check:front, que
                                       inclui tools/test-verbos-runtime.js) + exit
  csn-antes.json / csn-antes.sha256    `npx cds compile db/schema.cds --to csn`
                                       antes da primeira edição: a §2 do PLAN
                                       declara "sem schema change" e a última
                                       onda compara byte a byte
```

### 1.2 execucao-estado.txt — HEAD e working tree dos dois repositórios

```bash
A=docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO
mkdir -p "$A"
{
  echo "Estado de partida — PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_FRONTEIRA (onda 0)"
  echo "registrado em: $(date +%Y-%m-%dT%H:%M:%S%z)"
  echo
  echo "## backend (mav-context-engine)"
  echo "HEAD $(git rev-parse --short HEAD)"
  git status --porcelain
  echo
  echo "## shell (mav-context-engine-shell)"
  echo "HEAD $(git -C ../mav-context-engine-shell rev-parse --short HEAD)"
  git -C ../mav-context-engine-shell status --porcelain
} > "$A/execucao-estado.txt"
```

### Validação da Etapa 1

**Estática:**

- [ ] `ls docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/` → `README.txt`, `execucao-estado.txt` (2 arquivos).
- [ ] `head -3 docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/README.txt | grep -c "OBJETIVO DO PLAN"` → `1`.
- [ ] `grep -c "^HEAD " docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/execucao-estado.txt` → `2`.
- [ ] `grep -c "^## " docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/execucao-estado.txt` → `2`.

**Runtime:** n/a (only static) — registro de estado; nenhum caminho de código é exercitado.

**Após concluir:** preencher F1 (HEAD × working tree: quantas entradas em cada repositório, e se a revisão e os registries estão fora de HEAD).

---

## ETAPA 2 — Linha de base das baterias, dos lints e do CSN (Complexidade: Média)

**Arquivos:** os seis arquivos de linha de base do anexo (novos). Nenhum arquivo dos repositórios é alterado.

Gravar, uma por vez e verbatim, a saída de cada bateria e lint dos dois repositórios, e o CSN de partida com hash. É a única etapa desta onda com validação em runtime: as baterias rodam de verdade.

### 2.1 Backend — três comandos, sequenciais, no Git Bash

```bash
A=docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO
NO_COLOR=1 npm test          > "$A/linha-de-base-backend-test.txt"      2>&1; echo "exit=$?" >> "$A/linha-de-base-backend-test.txt"
NO_COLOR=1 npm run lint      > "$A/linha-de-base-backend-lint.txt"      2>&1; echo "exit=$?" >> "$A/linha-de-base-backend-lint.txt"
NO_COLOR=1 npm run lint:docs > "$A/linha-de-base-backend-lint-docs.txt" 2>&1; echo "exit=$?" >> "$A/linha-de-base-backend-lint-docs.txt"
```

`npm test` leva vários minutos (66 suítes em 2026-09-11): rodar com timeout de pelo menos 10 minutos, ou em segundo plano esperando o término, nunca em paralelo com o próximo comando (Diretiva 9).

### 2.2 Shell — um comando, depois de o backend terminar

```bash
A=docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO
( cd ../mav-context-engine-shell && NO_COLOR=1 npm run lint ) > "$A/linha-de-base-shell-lint.txt" 2>&1; echo "exit=$?" >> "$A/linha-de-base-shell-lint.txt"
```

A cadeia `lint` do shell é `eslint . && check:ws && check:deps && check:apps && check:front`, e `check:front` termina em `tools/test-verbos-runtime.js`, `tools/check-fe-routing.js` e `tools/check-dist.js` (`../mav-context-engine-shell/package.json`). Se ela parar num check, o arquivo mostra qual: fica gravado assim, e F2 diz onde parou.

### 2.3 CSN de partida com hash

```bash
A=docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO
npx cds compile db/schema.cds --to csn > "$A/csn-antes.json"
sha256sum "$A/csn-antes.json" > "$A/csn-antes.sha256"
```

### Validação da Etapa 2

**Estática:**

- [ ] `ls docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/ | wc -l` → `8` (README, execução-estado, 4 linhas de base, csn e hash).
- [ ] `for f in docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/linha-de-base-*.txt; do echo "$f $(grep -c '^exit=' "$f")"; done` → 4 linhas, cada uma terminando em `1`.
- [ ] `node -e "JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));console.log('csn ok')" docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/csn-antes.json` → `csn ok`.
- [ ] `sha256sum -c docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/csn-antes.sha256` → `…csn-antes.json: OK`.
- [ ] `grep -c $'\x1b\[' docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/linha-de-base-backend-test.txt` → `0` (sem código de cor gravado).

**Runtime** (esta é a etapa runtime do PROMPT):

- [ ] Comando: `tail -3 docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/linha-de-base-backend-test.txt`
  Output esperado: a linha `  OK — nenhuma suíte falhou.` seguida de `exit=0`. Se em vez disso houver `  FALHOU — N suíte(s):` com a lista, o arquivo fica como está e F2 registra N e os nomes — a linha de base é o que a bateria imprimiu (Diretiva 8).
- [ ] Comando: `grep -E "^  [0-9]+ suíte\(s\): " docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/linha-de-base-backend-test.txt`
  Output esperado: a linha de sumário do runner (`scripts/run-all-tests.js:151-157`), `<N> suíte(s): <P> pass, <F> fail, <S> skip  <tempo>`, copiada para F2 (em 2026-09-11 a revisão registrou `66 suíte(s): 65 pass, 0 fail, 1 skip`; o valor de hoje é o que vale).
- [ ] Comando: `tail -1 docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/linha-de-base-backend-lint.txt; tail -1 docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/linha-de-base-backend-lint-docs.txt`
  Output esperado: `exit=0` duas vezes.
- [ ] Comando: `grep -E "= [0-9]+ caso\(s\)\.|OK — nenhum caso falhou\." docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/linha-de-base-shell-lint.txt; tail -1 docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/linha-de-base-shell-lint.txt`
  Output esperado: a linha de contagem `… = N caso(s).`, a linha `OK — nenhum caso falhou.` e `exit=0`. N copiado para F2.
- [ ] Sem ambiente para rodar alguma bateria (sem `node_modules`, sem `cds`)? Registrar `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato, output esperado concreto e bloqueador; o PROMPT não é arquivado antes de a linha de base existir.

**Após concluir:** preencher F2 com os vereditos verbatim e as contagens dos dois repositórios.

---

## ETAPA 3 — Fronteira: os 54 achados de destino DT nos dois registries (Complexidade: Baixa)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/debt/DIVIDAS_REPRESADAS.md` (só se uma DT faltante for represada). Leitura nos passos 3.1–3.4; escrita só no 3.5, e só se algo faltar.

Provar por comando que cada achado da linha "DT" da §5 da revisão tem DT registrada, que as 15 novas estão nos dois registries, que as existentes foram reescritas sem gêmea e que os contadores fecham. Escrever o que faltar, no mesmo ato nos dois registries.

### 3.1 Cada um dos 54 ids tem DT na CONSOLIDADA

```bash
P=docs/work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md
for id in $(awk '/^## 5\./,/^## 6\./' "$P" | grep "^| DT |" | cut -d'|' -f3 | tr -d ' ' | tr ',' '\n'); do
  [ "$(grep -cw "$id" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md)" = 0 ] && echo "SEM DT: $id"
done; echo "fim: 54 ids conferidos"
```

Esperado: nenhuma linha `SEM DT:` (medido vazio em 2026-09-12). Cada `SEM DT:` é um achado que a ETAPA 10 da revisão deixou sem registro → vai para o 3.5.

**O `grep -cw` acima aceita menção homônima**, e a numeração dos achados colide com a dos itens da auditoria de front-end (`A1`–`A7`, `B1`–`B28`, `C1`–`C9`): nos 54 ids, `B7`, `B16`, `B17` e `B25` existem nas duas numerações, e a `DT-CTX-AUDITORIA-FRONT-RESIDUO-01` cita vários deles como **itens da auditoria**. O teste que de fato prova o vínculo exige a menção na linha de Origem do bloco, que é onde a revisão o registra — rodado em 2026-09-12 com saída vazia:

```bash
for id in $(awk '/^## 5\./,/^## 6\./' "$P" | grep "^| DT |" | cut -d'|' -f3 | tr -d ' ' | tr ',' '\n'); do
  [ "$(grep '^- \*\*Origem:\*\*' docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md | grep -cw "$id")" = 0 ] && echo "SEM VINCULO NA ORIGEM: $id"
done; echo "fim do teste estrito"
```

### 3.2 As 15 DTs novas estão nos dois registries

```bash
for id in $(awk '/^## §26/{f=1;next} f&&/^### /' docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md | grep -o "DT-[A-Za-z0-9_-]*"); do
  echo "$id $(grep -rl "$id" docs/debt/ | wc -l)"
done
```

Esperado: 15 linhas, todas terminando em `2` (CONSOLIDADA + PENDENTES, ou CONSOLIDADA + REPRESADAS). Linha com `1` → a DT está num registry só → 3.5.

### 3.3 Nenhuma gêmea e nenhum tachado — todo cabeçalho da CONSOLIDADA, não uma lista à mão

```bash
for id in $(grep "^### " docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md | grep -o "DT-[A-Za-z0-9_-]*" | sed 's/-$//' | sort -u); do
  echo "$id cabecalhos=$(grep -c "^### .*\b$id\b" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md) views=$(grep -lw "$id" docs/debt/DIVIDAS_PENDENTES.md docs/debt/DIVIDAS_REPRESADAS.md | wc -l)"
done | tee /tmp/fronteira-33.txt | grep -vc "cabecalhos=1 views=1"
wc -l < /tmp/fronteira-33.txt
grep -c "~~DT-" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md docs/debt/DIVIDAS_PENDENTES.md docs/debt/DIVIDAS_REPRESADAS.md
awk '/^## §26/{exit} /^### /{h=$0} /PLAN_REVISAO_MODULOS/ && h {print h}' docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md | sort -u | wc -l
```

Esperado em 2026-09-12: `0` desvios sobre `58` linhas (o padrão aceita ids com minúsculas e `_` — `[A-Z0-9-]` perderia 7 cabeçalhos), `0` tachados em cada um dos três arquivos, e `23` blocos fora da §26 cuja Origem cita a revisão — as DTs existentes que os 39 achados de destino DT redimensionam. `cabecalhos=2` é gêmea; `views=0` é DT em registry só; `views=2` é DT em duas views ao mesmo tempo → 3.5. O `grep -vc` conta as linhas que NÃO são `cabecalhos=1 views=1`: imprime `0` e sai com código 1, e é o `0` impresso que vale.

### 3.4 Os quatro contadores fecham com o total

```bash
grep -c "^### " docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md
awk '/^## 1\./{f=1;next} /^## 2\./{f=0} f&&/^\| DT-/{n++} END{print n}' docs/debt/DIVIDAS_PENDENTES.md
awk '/^## 2\./{f=1;next} /^## 3\./{f=0} f&&/^\| DT-/{n++} END{print n}' docs/debt/DIVIDAS_PENDENTES.md
grep -c "^| DT-" docs/debt/DIVIDAS_REPRESADAS.md
sed -n '62p;71p' docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md
```

Esperado em 2026-09-12: `58`, `54`, `1`, `3`, e as duas linhas de total dizendo `58` e `54 + 1 + 3 = 58`. Os comentários do bloco `:65-68` dizem os mesmos quatro números.

### 3.5 Só se 3.1–3.4 acusaram lacuna

- DT faltante: bloco `### [rev] DT-<ID> — <título>` na §26 da CONSOLIDADA no molde do primeiro bloco da seção (Tipo, O que acontece, O que a revisão mediu, Por que não foi corrigido aqui, Critério de aceite ou Gatilho, Prioridade, Origem com o id do achado), **e** a linha na PENDENTES na faixa de severidade certa com `[§26](DIVIDA_TECNICA_CONSOLIDADA.md#26--revisão-de-módulos-de-maior-risco-plan_revisao_modulos_de_maior_risco)` — no mesmo ato ([DT_GUIDE §4.1](../../process/DT_GUIDE.md)). Depois: a contagem da linha `§26` no índice por origem (`docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md:60`), o total em `:62` e `:71`, os comentários em `:65-68` e o título `## 1. ✅ Acionável agora — N DTs` da PENDENTES (`:19`) reescritos para os números que o 3.4 passa a devolver.
- Gêmea: fundir no bloco original e apagar a cópia; DT em registry só: escrever a metade que falta.
- Cada escrita entra em F3 com o id e o comando do 3.1–3.4 que a acusou. Sem lacuna, F3 diz "fronteira conferida; nada escrito".

### Validação da Etapa 3

**Estática:**

- [ ] O laço do 3.1 devolve só `fim: 54 ids conferidos`.
- [ ] O laço do 3.2 devolve 15 linhas terminando em `2`.
- [ ] O 3.3 devolve `0` desvios sobre `58` linhas, três `0` de tachado e `23` blocos citando a revisão.
- [ ] Os quatro comandos do 3.4 fecham com as duas linhas de total, e `sed -n '65,68p' docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` mostra os mesmos quatro números nos comentários.
- [ ] `sed -n '60p' docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md | grep -c "§26.*| ativa | 15 |"` → `1` (ou o número que o 3.5 reescreveu, se escreveu DT nova na §26).
- [ ] Se o 3.5 escreveu: `git diff --stat -- docs/debt/` mostra só os registries; F3 lista cada id.

**Runtime:** n/a (only static) — registries de documentação; nenhum caminho de código.

---

## ETAPA 4 — Validação consolidada (Complexidade: Baixa)

**Arquivos:** somente execução; `docs/INDEX.md` (gerado).

Provar que a onda não tocou código e que a documentação passa nos lints.

**Estática:**

- [ ] Nenhum arquivo fora de `docs/` mudou no backend desde a ETAPA 1 (o conjunto de entradas de `git status` fora de `docs/` é o mesmo do estado de partida):
      `A=docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO; diff <(awk '/^## backend/{f=1;next} /^## shell/{f=0} f && /^.. /' "$A/execucao-estado.txt" | grep -v " docs/") <(git status --porcelain | grep -v " docs/")` → sem saída.
- [ ] O shell não mudou: `diff <(awk '/^## shell/{f=1;next} f && /^.. /' "$A/execucao-estado.txt") <(git -C ../mav-context-engine-shell status --porcelain)` → sem saída.
- [ ] `npm run gen:index` → exit 0; `grep -c "anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/" docs/INDEX.md` → `0` (o anexo só tem `.txt`/`.json`; nada dele é indexado).

**Runtime (obrigatória):**

- [ ] Comando: `npm run lint:docs; echo "exit=$?"`
  Output esperado: cada lint imprime a própria linha de OK (`lint-doc-links`, `lint-adr-principle`, `lint-regra-uma-sede`, `gen-index --check`, `gen-openapi --check`) e a última linha é `exit=0`.

---

## ETAPA 5 — Sincronização de registries de dívida e arquivamento deste PROMPT (Complexidade: Trivial)

**Arquivos:** `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` (cabeçalho), este PROMPT, `docs/INDEX.md` (gerado).

Última etapa, sempre. Operações git nunca são etapa: o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 5.1 Dívidas resolvidas/descartadas por este PROMPT

Nenhuma prevista. Se a ETAPA 3 fundiu uma gêmea, a fusão não é fecho de dívida: entra só em F3.

### 5.2 Dívidas novas residuais criadas por este PROMPT

Nenhuma prevista. Uma `DT-VALIDATION-RUNTIME-PENDING-<NN>` da ETAPA 2 (bateria sem ambiente) entra nos dois registries no mesmo ato e impede o arquivamento (5.4).

### 5.3 Marco de execução na RESOLVIDA

- [ ] `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`: nova seção ao final, `## §39 — Ajustes da revisão, onda 0: fronteira e linha de base (PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_FRONTEIRA)`, com o marco em 2–4 linhas: data, os oito arquivos do anexo, o veredito de cada bateria verbatim (de F2), e o que a fronteira exigiu escrever (de F3), com link relativo ao PROMPT já em `done/` (`PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_FRONTEIRA.md`) e ao PLAN em `work/` (`../PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md`). Se o número da última seção não for §38, usar o próximo livre.

### 5.4 Onda registrada no PLAN, PROMPT arquivado, PLAN fica

- [ ] No cabeçalho do PLAN, a linha de Status passa a `**Status:** Planejado (aprovado em 2026-09-12) — ondas executadas: 0 (FRONTEIRA, AAAA-MM-DD)`. O PLAN **permanece** em `docs/work/`: cobre seis PROMPTs irmãos ainda por nascer ([PROMPT_GUIDE §7.2](../../process/PROMPT_GUIDE.md)).
- [ ] Somente com as três portas atravessadas (checklist das ETAPAs 0–4 verde; `npm run lint:docs` exit 0; a linha de base observada na ETAPA 2, sem `DT-VALIDATION-RUNTIME-PENDING` aberta): mover este PROMPT.

  ```bash
  mv docs/work/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_FRONTEIRA.md docs/work/done/
  ```

- [ ] Reescrever os links relativos deste PROMPT para a nova profundidade, no arquivo já movido — os quatro pares reais: `](done/` → `](` ; `](PLAN_CTX_AJUSTES_` → `](../PLAN_CTX_AJUSTES_` ; `](../process/` → `](../../process/` ; `](anexos/` → `](../anexos/`. **A substituição não pode alcançar esta própria linha**: em 2026-09-12 o `sed` a reescreveu junto com os links e deixou os quatro pares com os dois lados idênticos, apagando o registro do que mudou (F5). Aplicar com padrão ancorado, ou reescrever esta linha depois.
- [ ] Conferir que todo link resolve do novo lugar — **saída vazia**: `grep -o "](\.\{0,2\}[^)#]*\.md)" docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_FRONTEIRA.md | sed 's/^](//; s/)$//' | sort -u | while read -r l; do [ -e "docs/work/done/$l" ] || echo "QUEBRADO $l"; done`
- [ ] `npm run gen:index` — o `docs/INDEX.md` é gerado e passa a apontar para `done/`; sem isso o grep seguinte acusa o próprio índice.
- [ ] `grep -rln "work/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_FRONTEIRA" docs/ | grep -v "/done/"` → vazio.
- [ ] DoD parcial (bateria sem ambiente, lint vermelho por causa fora do escopo)? **NÃO mover** — nota no cabeçalho: `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`

### Validação da Etapa 5

- [ ] `ls docs/work/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_FRONTEIRA.md` → não existe; `ls docs/work/done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_FRONTEIRA.md docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → 2 arquivos.
- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → contém `ondas executadas: 0`.
- [ ] `grep -c "PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_FRONTEIRA" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥1.
- [ ] `npm run gen:index && npm run lint:docs` → exit 0 (os links reescritos resolvem a partir de `done/`).

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador) | Baixa | somente leitura |
| 1 | Anexo desta onda: `README.txt` que abre pelo objetivo + estado de partida dos dois repositórios | Baixa | `docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/` (novo) |
| 2 | Linha de base: baterias e lints dos dois repositórios, CSN com hash (runtime) | Média | o mesmo anexo |
| 3 | Fronteira: 54 ids, 15 DTs novas, existentes sem gêmea, contadores; escrever só o que faltar | Baixa | `docs/debt/*` |
| 4 | Validação consolidada: nada fora de `docs/` mudou; `gen:index` e `lint:docs` verdes | Baixa | somente execução |
| 5 | Marco na RESOLVIDA, onda registrada no PLAN, este PROMPT em `done/` | Trivial | RESOLVIDA, PLAN, este PROMPT |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5, estritamente sequencial: a ETAPA 3 pode escrever em `docs/debt/`, e a linha de base do `lint:docs` (ETAPA 2) tem de estar gravada antes disso.

## FINDINGS E DÍVIDA TÉCNICA

Preenchida durante a execução, uma linha por finding; F1–F3 são as linhas que as etapas já pedem.

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 1 | Info | Estado de partida em 2026-09-12T02:31: backend `aa93281` com **99** entradas na working tree (52 fora de `docs/`), shell `146810e` com **3**. A revisão, os registries e as entregas em curso estão fora de HEAD — `git diff HEAD --stat -- docs/debt/ docs/work/done/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.md` → `3 files changed, 578 insertions(+), 180 deletions(-)` | A linha de base é do estado HEAD + working tree, como a P6 da revisão | Nenhuma: git é do operador |
| F2 | 2 | Info | Vereditos verbatim. Backend: `OK — nenhuma suíte falhou.`, `67 suíte(s): 66 pass, 0 fail, 1 skip  76.7s`, `exit=0` — o único SKIP é `test/integration/test-ai-e2e.js` (exige `AI_E2E=1` + `AICORE_KEY`, service key do `mav-ctx-aicore`); `npm run lint` `exit=0`; `npm run lint:docs` `exit=0`. Shell: `… = 166 caso(s).`, `OK — nenhum caso falhou.`, `exit=0`, com a cadeia inteira de `eslint` a `check-dist` | É contra estes números que as ondas 1–6 medem regressão | Nenhuma nesta onda: a partida é verde nos dois repositórios |
| F3 | 3 | Info | Fronteira **conferida; nada escrito**. 3.1 sem nenhum `SEM DT:` nos 54 ids; 3.2 com 15 linhas terminando em `2`; 3.3 com `0` desvios sobre `58` cabeçalhos, `0` tachados nos três registries e `23` blocos fora da §26 citando a revisão; 3.4 com `58`/`54`/`1`/`3` e as duas linhas de total | Os 54 achados de destino DT têm registro conferível por `grep`; a ETAPA 10 da revisão não deixou lacuna | Nenhuma: o 3.5 não foi acionado |
| F4 | 2 | Média | **A primeira medição da linha de base mediu ambiente ausente, não o produto.** O `node_modules` do backend tinha **3 pacotes e nenhum binário**: a bateria saiu `67 suíte(s): 19 pass, 38 fail, 10 skip  7.5s` com `exit=1`, os 38 FAIL todos por `Cannot find module` (`@sap/cds`, `@sap-cloud-sdk/http-client`), e `npm run lint` saiu `exit=127` (`eslint: command not found`). O `npx cds` da ETAPA 0 respondeu pelo `@sap/cds-dk` **global** 9.9.4, não pelo do projeto, e gerou um CSN de 83235 bytes | Linha de base falsa: as ondas 1–6 mediriam regressão contra 38 falhas fantasma, e o CSN do cds global não é o que a última onda compara byte a byte | `npm ci` imprimiu `added 445 packages` e deixou **332 entradas de primeiro nível** em `node_modules/` (388 pacotes com os escopos expandidos) e **25 binários distintos** em `.bin` (75 arquivos, por causa dos shims `.cmd`/`.ps1` do Windows), sem tocar o `package-lock.json` (`git status --porcelain package-lock.json` vazio; `node_modules/` está no `.gitignore:4`), e a re-medição é a que ficou gravada. O CSN foi regerado pelo `@sap/cds-dk` **local** 10.0.6 → 83203 bytes. Sem DT: o ambiente é restaurável pelo próprio agente, e o caminho conservador do [PROMPT_GUIDE §10.2](../../process/PROMPT_GUIDE.md) manda tomá-lo sem parar |
| F5 | 5 | Info | O check `grep -rln "work/PROMPT_…_FRONTEIRA" docs/ \| grep -v "/done/"` **não sai vazio**: devolve `docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/execucao-estado.txt:77`, que é a linha `?? docs/work/PROMPT_…_FRONTEIRA.md` do `git status --porcelain` fotografado na ETAPA 1, quando o PROMPT ainda estava em `work/`. E o `docs/INDEX.md` não lista o PROMPT arquivado: `done/` é resumido numa linha só (`:171`), e o contador subiu de 91 para **92** | Nenhum. Não é link nem referência cruzada, é registro de estado, e `.txt` não é indexado nem link-conferido (`grep -c "execucao-estado.txt" docs/INDEX.md` → `0`) | Restrito ao que o check quer dizer — `--include="*.md"` — a saída **é vazia**, e o `lint:doc-links` fecha sem nenhum link quebrado — a contagem sobe a cada documento escrito (2860 na linha de base da ETAPA 2, 2866 depois das escritas da ETAPA 5), então ela só vale colada do comando, como o anexo a registra. O registro de estado não se reescreve: falsificá-lo tiraria da linha de base o valor que ela tem |
| F6 | 4 | Baixa | `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md.antes-do-fecho.bak` está dentro de `docs/` — resíduo do fecho da revisão em 2026-09-11, visível no `git status` do estado de partida (`execucao-estado.txt:82`) | [work/README.md §5](../README.md) diz que backup não fica dentro de `docs/`: o lugar é fora do repositório. Nenhum lint o acusa, porque não é `.md` e o `gen-index` só varre `.md` | Registrado, não removido: apagar é destrutivo e está fora do escopo desta onda, que não toca nada além do anexo, dos registries e do par. Cabe ao operador, ou à onda que voltar a editar a RESOLVIDA |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | **Nenhuma aberta.** As quatro baterias rodaram com ambiente restaurado (F4) e a linha de base existe, então o caso de `DT-VALIDATION-RUNTIME-PENDING-<NN>` — bateria sem ambiente — não se aplicou | — | — |
