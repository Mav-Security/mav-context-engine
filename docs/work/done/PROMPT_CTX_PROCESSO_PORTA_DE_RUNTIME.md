# PROMPT — Uma porta de runtime para os dois repositórios: build, deploy e navegador são do agente; juízo é do operador, item a item; git fica fora do DoD (PROCESSO_PORTA_DE_RUNTIME)

**Ref:** [PLAN_CTX_PROCESSO_PORTA_DE_RUNTIME.md](PLAN_CTX_PROCESSO_PORTA_DE_RUNTIME.md) — §0 (P1–P8, 0.1), §3.1 (sede única), §3.2 (juízo por item), §3.3 (git fora do DoD), §3.4 (quarto degrau), §3.5 (última volta contra o deployado; cláusula de transição), §3.6 (ID com sufixo), §3.7 (linhagem `1.6.4` + `1.7.0` ao golden path), §4.1–§4.9 (antes/depois por sede), §5.1 (TC-PR-1..13), §5.2 (piloto) e §8 são a fonte da verdade; este PROMPT executa, não re-decide. Sedes de hoje: `docs/process/PROMPT_GUIDE.md` §5.4/§7/§10.3/§10.4, `docs/process/DT_GUIDE.md` §6.5, `docs/process/templates/TEMPLATE_PROMPT.md`, `.claude/skills/{run-prompt,sessao-dev}/SKILL.md`, `../mav-context-engine-shell/docs/new-app-guide.md` §10–§12, `scripts/check-prompt-validacoes.js` (molde da guarda com self-test). Piloto: `docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` (E3b, parcial) e a skill [`/sessao-dev`](../../../.claude/skills/sessao-dev/SKILL.md).
**Pré-requisito:** E3b executada até a ETAPA 13 com o par parcial em `docs/work/` (medido em 2026-09-23: `grep -c "Status (2026-09-23):\*\* parcial" docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` → 1); `DT-VALIDATION-RUNTIME-PENDING-E3B-01` nos dois registries; credencial de usuário temporário de DEV na conversa (`PROBE_USER`/`PROBE_PASS`); login no CF feito pelo operador (`cf apps` responde).
**Resultado:** (1) `grep -niE "(build|mbt|deploy)[^.;—]*\b(é|são|ato|atos) do operador" ../mav-context-engine-shell/docs/new-app-guide.md` → sem saída, e o guia aponta para `PROMPT_GUIDE` §5.4 como sede de quem executa. (2) `docs/process/PROMPT_GUIDE.md` §5.4 tem o quarto degrau (`Navegador`), a cláusula "quem executa: o agente, em ciclo", os dois blocos (`Prova de máquina` / `Juízo do operador`) e a cláusula de transição com gatilho; §7 e §10.4 dizem que git não é porta nem pendência. (3) `docs/process/DT_GUIDE.md` §6.5 diz que a dívida só nasce de juízo ou de ambiente indisponível, que git nunca gera dívida, e que o ID leva o sufixo do PROMPT. (4) O template de PROMPT gera o bloco `Runtime` com as duas listas, e `node scripts/check-prompt-validacoes.js --self-test` prova a regra nova que reprova juízo sem máquina. (5) As duas skills e os dois PROMPTs em curso (E3b, E3c) citam a sede nova; a E3c não prescreve mais `-E3C-01`. (6) `TEMPLATE_VERSION` = `1.7.0` nos dois repositórios, com a entrada de CHANGELOG e a razão medida; o golden path ganha `1.6.4` antes. (7) Piloto: o shell foi buildado e deployado pelo executor, a sessão autenticada conferiu os oito artefatos da E3b em `dist/`, e a linha de `DT-VALIDATION-RUNTIME-PENDING-E3B-01` em `docs/debt/DIVIDAS_PENDENTES.md` cita só U1 e U4 (juízo) e os itens `aguarda degrau 4` — nenhum comando de build ou deploy como bloqueador.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; a referência estrutural é `scripts/check-prompt-validacoes.js:157-191` (regras `(b)`, `(c)`, `(d)` em `verificar`) e `:236-283` (self-test com `casos` de `acusa`/`limpo`); para normas, o molde é a própria entrada `1.6.4` de `docs/process/CHANGELOG.md` (o que mudou, em quais sedes, por quê).
2. **Zero breaking changes** — A regra "git nunca é etapa" (`AGENTS.md:16`, ADR-0001, `PROMPT_GUIDE.md:174`, `:434`, `:537`, `PLAN_GUIDE.md` §5.4) **não muda**: ganha o corolário "nunca é dívida". Nenhuma validação estática de PROMPT existente passa a falhar pela regra nova da guarda: ela só acusa bloco de juízo **sem** bloco de máquina, e nenhum PROMPT em `docs/work/` tem o bloco de juízo hoje (`grep -rl "Juízo do operador" docs/work/*.md` → 0 antes desta entrega).
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em **2026-09-23**; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, tabela de banco, módulo `require()`ado, env var ou recurso externo citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — API de framework (CAP/OData/UI5) prescrita fora do padrão já provado no repo exige smoke descartável ou link de evidência antes de entrar em caminho de produção.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega.
8. **Sede única (PLAN §3.1)** — Nenhuma frase normativa sobre **quem executa** build, deploy ou sonda é escrita fora de `docs/process/PROMPT_GUIDE.md` §5.4. Toda outra sede (guia do shell, skills, template, DT_GUIDE, PROMPTs em curso) **aponta** para ela com uma frase e guarda só o que é específico seu. Frase normativa duplicada é finding e volta a ser ponteiro.
9. **Arquivados intocados (PLAN P8)** — Nenhum arquivo de `docs/work/done/` (nos dois repositórios) é editado. A ETAPA 0 grava o hash de todos; a ETAPA 11 confere. Os pares arquivados que citam "Diretiva 8" e "build do operador" são história; o CHANGELOG diz quando a regra mudou.
10. **Fim de linha preservado** — Os guias do shell são CRLF (`file ../mav-context-engine-shell/docs/new-app-guide.md` → `with CRLF`); os do backend, LF. Editar com a ferramenta de edição pontual, nunca reescrever o arquivo inteiro por script que normalize quebras. Conferir com `file` depois de cada edição no shell.
11. **Ordem no golden path (PLAN §3.7)** — `1.6.4` entra **antes** de `1.7.0`: o quarto degrau referencia o terceiro. As pendências `1.6.0`, `1.6.1` e `1.6.3` continuam nomeadas em `TEMPLATE_VERSION` do template como pendentes; não entram aqui.
12. **O piloto é o próprio executor (PLAN P7)** — Na ETAPA 10, build, deploy e sessão autenticada são atos deste PROMPT. Falha de plataforma (`cf apps` sem resposta, `mbt` sob caminho acentuado, HANA parado) é parada do §10.2 — nunca pendência. A senha entra só por `PROBE_PASS`, nunca em arquivo, log ou linha repetida; o token cacheado é apagado no fim e a ausência é confirmada (`/sessao-dev` FASE 0 e FASE 5).
13. **Dois repositórios** — Comandos do shell rodam em `mav-context-engine-shell/` e vêm marcados **(shell)**; nas validações estáticas os caminhos aparecem como `../mav-context-engine-shell/…` para `check-prompt-validacoes --prompt` resolver a partir da raiz do backend. Comandos do golden path vêm marcados **(template)** e rodam em `mav-cap-template/`.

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

Duas sedes dizem coisas opostas sobre quem executa build e deploy: a do backend diz "o agente, nunca motivo de pendência"; a do shell diz "o operador", por uma decisão de 2026-09-08 sem razão registrada. O custo foi medido no PLAN §1.2. Esta entrega escreve **uma** regra, na sede do backend, faz todas as outras apontarem para ela, acrescenta o quarto degrau (navegador) e a separação por item entre prova de máquina e juízo do operador, tira git de qualquer porta ou dívida, dá sufixo de PROMPT ao ID da dívida de runtime, e prova a norma nova no piloto da E3b antes de retropropagá-la ao golden path. O ferramental de navegador é do PLAN irmão `PLAN_CTX_FERRAMENTAL_NAVEGADOR` (a criar); enquanto ele não existe, vale a cláusula de transição.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-09-23. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisitos integrados

A E3b é par **parcial**, por desenho: o pré-requisito é ela estar executada até a ETAPA 13 e o par estar em `docs/work/`, não em `done/`.

- [ ] `grep -c "Status (2026-09-23):\*\* parcial" docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` → **1**.
- [ ] `grep -c "DT-VALIDATION-RUNTIME-PENDING-E3B-01" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md docs/debt/DIVIDAS_PENDENTES.md` → **≥ 1 em cada**.
- [ ] `grep -c "Status:" docs/work/PLAN_CTX_PROCESSO_PORTA_DE_RUNTIME.md` → 1, e a linha contém `Planejado`.

### 0.2 Ancoragem no alvo — cada sede citada

Backend (`mav-context-engine/`):

- [ ] `grep -n "Pedir deploy ao operador" docs/process/PROMPT_GUIDE.md` → **525**.
- [ ] `grep -n "é executado pelo agente, nunca motivo de pendência" docs/process/PROMPT_GUIDE.md` → **535**.
- [ ] `grep -n "Git: nada executado, nada sugerido" docs/process/PROMPT_GUIDE.md` → **537**.
- [ ] `grep -n "| \*\*Sessão autenticada\*\* |" docs/process/PROMPT_GUIDE.md` → **228**; `grep -n "O que a sessão NÃO fecha" docs/process/PROMPT_GUIDE.md` → **232**.
- [ ] `grep -n "| \*\*3 — Runtime observado\*\* |" docs/process/PROMPT_GUIDE.md` → **373**; `grep -n "^\*\*Bloqueador:\*\* PROMPT com" docs/process/PROMPT_GUIDE.md` → **377**.
- [ ] `grep -n "| \*\*Navegador\*\* |" docs/process/PROMPT_GUIDE.md` → sem saída (o degrau é novo); `grep -rn "Juízo do operador" docs/process/` → sem saída.
- [ ] `grep -n "o próximo NÚMERO LIVRE" docs/process/DT_GUIDE.md` → **213**; `grep -n "^### 6.5" docs/process/DT_GUIDE.md` → **208**.
- [ ] `grep -n "^7. \*\*Deploy não é parada\*\*" docs/process/templates/TEMPLATE_PROMPT.md` → **41**; `grep -n "^\*\*Runtime\*\* (pelo menos 1 ETAPA" docs/process/templates/TEMPLATE_PROMPT.md` → **112**; `grep -n "Comando impossível no ambiente do executor" docs/process/templates/TEMPLATE_PROMPT.md` → **175**.
- [ ] `grep -n "^6. Sem ambiente para a validação runtime" .claude/skills/run-prompt/SKILL.md` → **33**; `grep -n "^3. Arquivar o par" .claude/skills/run-prompt/SKILL.md` → **40**; `grep -n "Não executa operações git" .claude/skills/run-prompt/SKILL.md` → **51**.
- [ ] `grep -n "§10.4" .claude/skills/sessao-dev/SKILL.md` → **61**; `grep -n "^3. No relatório, separar" .claude/skills/sessao-dev/SKILL.md` → **57**; `grep -n "Não conclui nada sobre renderização" .claude/skills/sessao-dev/SKILL.md` → **64**.
- [ ] `head -c 5 TEMPLATE_VERSION` → `1.6.4`; `grep -n "^## 1.6.4" docs/process/CHANGELOG.md` → **11**; `grep -n "^## 1.7.0" docs/process/CHANGELOG.md` → sem saída.
- [ ] `grep -n "^function verificar\|^function coletar\|^function mutacoesDeclaradas" scripts/check-prompt-validacoes.js` → **157**, **132**, **121**; `grep -n "juizosDe" scripts/check-prompt-validacoes.js` → sem saída (a regra é nova).
- [ ] `node scripts/check-prompt-validacoes.js --self-test` → exit 0 (anotar a contagem de mutações/controles: linha de base).
- [ ] `grep -n "Build e deploy do shell são do operador" docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` → **26**; `grep -n "Bloqueador:\*\* build e deploy do shell são atos do operador" docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` → **477**.
- [ ] `grep -n "o build do shell é do operador" docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md` → **45**; `grep -n "DT-VALIDATION-RUNTIME-PENDING-E3C-01" docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md` → **324** e **391**.

Shell (`../mav-context-engine-shell/`):

- [ ] `grep -n "Build e git são do operador neste repositório" ../mav-context-engine-shell/docs/new-app-guide.md` → **193**; `grep -n "^3. \*\*Execução\*\* — sem build/git" ../mav-context-engine-shell/docs/new-app-guide.md` → **206**; `grep -n "ato do operador neste repositório, §10" ../mav-context-engine-shell/docs/new-app-guide.md` → **218**; `grep -n "também é do operador" ../mav-context-engine-shell/docs/new-app-guide.md` → **234**.
- [ ] `grep -c "^### 10\." ../mav-context-engine-shell/docs/new-app-guide.md` → **0** (a subseção "§10.4" não existe — PLAN §0.1).
- [ ] `file ../mav-context-engine-shell/docs/new-app-guide.md` → contém `CRLF` (Diretiva 10).

Golden path (`../mav-cap-template/`):

- [ ] `head -c 5 ../mav-cap-template/TEMPLATE_VERSION` → `1.5.1`; `ls ../mav-cap-template/.claude/skills/sessao-dev/` → **não existe**; `grep -n "Sessão autenticada" ../mav-cap-template/docs/process/PROMPT_GUIDE.md` → sem saída.
- [ ] `grep -n "DT-VALIDATION-RUNTIME-PENDING-01" ../mav-cap-template/docs/process/DT_GUIDE.md` → **206** (a forma antiga, com `-01` literal); `grep -n "Pedir deploy ao operador" ../mav-cap-template/docs/process/PROMPT_GUIDE.md` → **488**; `grep -n "^7. \*\*Deploy não é parada\*\*" ../mav-cap-template/docs/process/templates/TEMPLATE_PROMPT.md` → **41**; `grep -n "^## 8. Pipeline de build" ../mav-cap-template/docs/standards/ui5-frontend.md` → **320**.
- [ ] `grep -n "^6. Sem ambiente" ../mav-cap-template/.claude/skills/run-prompt/SKILL.md` → 1 linha; `grep -n "sessao-dev" ../mav-cap-template/.claude/skills/run-prompt/SKILL.md` → sem saída (o item da sessão não existe lá).

### 0.3 Hash dos arquivados e ambiente do piloto

- [ ] Gravar em `<scratchpad>/hash-done-antes.txt`: `sha256sum docs/work/done/*.md ../mav-context-engine-shell/docs/work/done/*.md | sort` (Diretiva 9).
- [ ] `cf apps` responde listando `mav-ctx-shell` e `mav-ctx-srv`. **Não responde → o piloto (ETAPA 10) vai parar ali; registrar aqui e seguir**: as ETAPAs 1–9 não dependem dele.
- [ ] `[ -n "$PROBE_USER" ] && [ -n "$PROBE_PASS" ] && echo presentes` → `presentes` (sem ecoar valores).
- [ ] **(shell)** `node tools/check-dist.js` → hoje **FALHA** com `ctx-rules: dist/ DEFASADO` (é o estado que o piloto vai fechar; anotar a linha).

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado.

---

## ETAPA 1 — `PROMPT_GUIDE.md`: a sede única (Complexidade: Média)

**Arquivos:** `docs/process/PROMPT_GUIDE.md`.

A regra de quem executa a porta de runtime passa a viver aqui, e só aqui (PLAN §3.1, §3.4, §3.5).

### 1.1 §5.4 — quarto degrau, quem executa, dois blocos, transição

Substituir as linhas 228 e 232 e inserir os quatro parágrafos entre a tabela e "Higiene da credencial":

```markdown
// ANTES (:228)
| **Sessão autenticada** | Rota pública, token real, autorização real, **artefato baixado de `dist/`** | **Renderização** |
// DEPOIS
| Sessão autenticada | Rota pública, token real, autorização real, **artefato baixado de `dist/`** | Renderização |
| **Navegador** | **Renderização e comportamento**: a página abre sem exceção, o controle existe, o clique dispara a requisição certa, o texto é o esperado, a rede mostra o que a entrega afirma | **Juízo**: legibilidade, harmonia, adequação |
```

Ajustar a frase de abertura da tabela (`:222`): *"O degrau importa porque são quatro, e só os dois últimos falam do produto no ar:"*.

```markdown
// ANTES (:232)
**O que a sessão NÃO fecha:** renderização. Nenhum pixel é pintado, e dizer o contrário é falso. A `DT-VALIDATION-RUNTIME-PENDING` de frontend **reduz** de "roteiro inteiro" para "confirmação visual", e o par segue sem arquivar até o operador confirmar (§7).
// DEPOIS
**Quem executa: o agente, em ciclo.** Build, deploy e a sonda em navegador são do agente, nos dois repositórios, em ciclo build → prova → ajuste até a ETAPA fechar. A última volta roda contra o artefato **deployado**, com a pós-condição de build verde antes do deploy e o exit do build capturado antes de qualquer pipe. Build que falha por bloqueio de plataforma (login, instância parada, entitlement) é parada do §10.2, nunca pendência. **Git não entra:** commit, push, PR e merge são do operador e não são porta, dívida nem pendência (§7).

**O que a sessão NÃO fecha:** renderização. **O que o navegador NÃO fecha: juízo.** Se ficou legível, bonito, no lugar certo é do olho do operador. Por isso toda ETAPA de runtime traz DOIS blocos: **Prova de máquina** (comando + output, executados pelo agente) e **Juízo do operador** (item, onde olhar, o que tem de aparecer, o que era antes). A `DT-VALIDATION-RUNTIME-PENDING` só carrega itens do segundo bloco — ou ambiente genuinamente indisponível — e o par segue sem arquivar até o operador confirmar esses itens (§7). ETAPA com bloco de juízo e sem bloco de máquina é reprovada em revisão e pela guarda `check-prompt-validacoes`: entrega de UX ainda tem controle que existe e clique que dispara.

**Transição, até o ferramental de navegador existir** (`../mav-context-engine-shell/tools/navegador/`, entregável de `PLAN_CTX_FERRAMENTAL_NAVEGADOR`): o agente sobe até a sessão autenticada; os itens de **comportamento** que o navegador provaria entram na dívida marcados `aguarda degrau 4`, ao lado dos de juízo, e o operador confirma os dois tipos. Esta cláusula sai da norma no arquivamento daquele PLAN, e os itens `aguarda degrau 4` de dívidas ainda abertas passam ao agente.
```

### 1.2 §7 — a Porta 3 e o bloqueador

```markdown
// ANTES (:373)
| **3 — Runtime observado** | Pelo menos 1 ETAPA com validação runtime executada e output concreto conferido; **nenhuma `DT-VALIDATION-RUNTIME-PENDING` ativa** | Comando + output real colados na tabela de findings |
// DEPOIS
| **3 — Runtime observado** | Pelo menos 1 ETAPA com validação runtime executada e output concreto conferido; **nenhuma `DT-VALIDATION-RUNTIME-PENDING` ativa com item de prova de máquina** (§5.4) | Comando + output real colados na tabela de findings; itens de juízo confirmados pelo operador |

// ANTES (:377)
**Bloqueador:** PROMPT com `DT-VALIDATION-RUNTIME-PENDING` ativa **não pode** ser movido para `docs/work/done/` até o operador confirmar o runtime e fechar a dívida.
// DEPOIS
**Bloqueador:** PROMPT com `DT-VALIDATION-RUNTIME-PENDING` ativa **não pode** ser movido para `docs/work/done/` até o operador confirmar os itens de juízo e fechar a dívida. **O arquivamento não espera git:** commit, push e PR são do operador, fora do DoD, e nunca aparecem em nota de "parcial" nem em dívida.
```

### 1.3 §10.3 e §10.4

`:525` — acrescentar ao fim do bullet: *" — nos dois repositórios, shell incluído; a sonda em navegador também é do agente (§5.4)."*

`:535` — trocar *"deploy necessário para observar (`mbt build`/`cf deploy`) é executado pelo agente, nunca motivo de pendência"* por *"deploy e sonda em navegador necessários para observar (`mbt build`/`cf deploy`/roteiro) são executados pelo agente, nunca motivo de pendência; a dívida só carrega itens de juízo (§5.4)"*.

`:537` — acrescentar ao fim: *" — e git nunca é o que falta para arquivar."*

### Validação da Etapa 1

**Estática:**

- [ ] `grep -n "| \*\*Navegador\*\* |" docs/process/PROMPT_GUIDE.md` → 1 linha (229).
- [ ] `grep -c "Quem executa: o agente, em ciclo" docs/process/PROMPT_GUIDE.md` → **1**.
- [ ] `grep -c "Prova de máquina" docs/process/PROMPT_GUIDE.md` → **1**; `grep -c "Juízo do operador" docs/process/PROMPT_GUIDE.md` → **1**.
- [x] `grep -c "aguarda degrau 4" docs/process/PROMPT_GUIDE.md` → **1** (as duas menções, a cláusula e o seu fim, estão na mesma linha — `grep -c` conta linhas; F-06).
- [ ] `grep -c "O arquivamento não espera git" docs/process/PROMPT_GUIDE.md` → **1**; `grep -c "git nunca é o que falta para arquivar" docs/process/PROMPT_GUIDE.md` → **1**.
- [ ] `grep -c "shell incluído" docs/process/PROMPT_GUIDE.md` → **1**.
- [ ] `grep -c "roteiro inteiro" docs/process/PROMPT_GUIDE.md` → **0** (a frase antiga saiu).

**Runtime:** n/a (only static) — norma; nenhum caminho de código.

---

## ETAPA 2 — `DT_GUIDE.md` §6.5: só juízo ou ambiente; git nunca; ID com sufixo (Complexidade: Baixa)

**Arquivos:** `docs/process/DT_GUIDE.md`.

```markdown
// ANTES (:210)
Quando uma entrega passa nas duas primeiras portas do DoD mas a validação em runtime não pôde ser executada, abre-se uma DT com este formato — e o par PLAN/PROMPT **não** vai para `done/` enquanto ela estiver aberta:
// DEPOIS
Quando uma entrega passa nas duas primeiras portas do DoD e sobra, na terceira, **item de juízo do operador** ([PROMPT_GUIDE §5.4](PROMPT_GUIDE.md)) ou **ambiente genuinamente indisponível**, abre-se uma DT com este formato — e o par PLAN/PROMPT **não** vai para `done/` enquanto ela estiver aberta. **Build, deploy e sonda em navegador não geram esta DT:** são do agente, e bloqueio de plataforma é parada, não pendência. **Git nunca gera DT nenhuma:** é do operador e fica fora do DoD.

// ANTES (:213)
- **ID:** DT-VALIDATION-RUNTIME-PENDING-<NN>   ← o próximo NÚMERO LIVRE, nunca "01"
// DEPOIS
- **ID:** DT-VALIDATION-RUNTIME-PENDING-<SUFIXO_DO_PROMPT>-<NN>   ← o sufixo do par (ex.: E3B), e o número local a ele
- **Itens de juízo:** cada um com onde olhar · o que tem de aparecer · o que era antes; item `aguarda degrau 4` só enquanto a transição do §5.4 valer
```

Ao parágrafo `:216-226` ("O `<NN>` obedece à regra…"), acrescentar a frase final: *"Com o sufixo do PROMPT no ID a colisão deixa de ser possível por construção; o grep acima passa a acusar ID criado depois de `1.7.0` sem sufixo."*

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "SUFIXO_DO_PROMPT" docs/process/DT_GUIDE.md` → **1**.
- [ ] `grep -c "Git nunca gera DT nenhuma" docs/process/DT_GUIDE.md` → **1**.
- [ ] `grep -c "Itens de juízo" docs/process/DT_GUIDE.md` → **1**; `grep -c "aguarda degrau 4" docs/process/DT_GUIDE.md` → **1**.
- [ ] `grep -c "o próximo NÚMERO LIVRE" docs/process/DT_GUIDE.md` → **0**.

**Runtime:** n/a (only static) — norma; nenhum caminho de código.

---

## ETAPA 3 — Template de PROMPT: bullet 7 e o bloco `Runtime` com as duas listas (Complexidade: Baixa)

**Arquivos:** `docs/process/templates/TEMPLATE_PROMPT.md`.

```markdown
// ANTES (:41)
7. **Deploy não é parada** — validação runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador. Ambiente genuinamente indisponível (sem login/credencial/dados) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador — nunca "smoke pendente — checks listados"; o par não é arquivado com ela aberta.
// DEPOIS
7. **Deploy não é parada, nem no shell** — build, `mbt build`, `cf deploy` e a sonda em navegador são do agente, em ciclo até a ETAPA fechar, última volta contra o deployado. Bloqueio de plataforma → parada do §10.2. Item de juízo do operador ou ambiente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<SUFIXO>-<NN>`, só com esses itens. Git nunca aparece como pendência.
```

```markdown
// ANTES (:112-119)
**Runtime** (pelo menos 1 ETAPA do PROMPT deve declarar):

- [ ] Comando: `<comando concreto que executa o caminho alterado contra dependência real>`
  Output esperado (**concreto**, nunca "sem erros"): `<valor específico — ex.: SELECT retorna 'X'; suíte termina "N passed, 0 failed", exit 0>`
- [ ] Sem ambiente para rodar? Registrar `DT-VALIDATION-RUNTIME-PENDING-<NN>` na tabela de findings com os 3 campos obrigatórios: (1) comando exato, (2) output esperado concreto, (3) bloqueador — o par não é arquivado antes de o operador rodar.

> Para etapa sem efeito observável (docs, rename, arquivamento), substituir o bloco Runtime por:
> `**Runtime:** n/a (only static) — <1 frase justificando por que não há caminho observável a validar>.`
// DEPOIS
**Runtime** (pelo menos 1 ETAPA do PROMPT deve declarar; os dois blocos, sempre — PROMPT_GUIDE §5.4):

*Prova de máquina — o agente executa, em ciclo, e cola o output:*
- [ ] `<build>` → exit 0; `<check pós-build>` → OK
- [ ] `<deploy>` → `<linha final esperada>`
- [ ] `<sonda em navegador ou sessão autenticada>` → `<output concreto, nunca "sem erros">`

*Juízo do operador — só o que é gosto; cada item diz onde olhar, o que tem de aparecer e o que era antes:*
- [ ] `<tela>`: `<o que aparece>` (antes: `<o que era>`)

> Sem item de juízo? Apague o segundo bloco. Sem item de máquina? A ETAPA está errada: entrega de UX ainda tem controle que existe e clique que dispara.
> Ambiente genuinamente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<SUFIXO>-<NN>` com comando exato, output esperado e bloqueador. Bloqueio de plataforma é parada, não pendência.
> Etapa sem efeito observável (docs, rename, arquivamento): `**Runtime:** n/a (only static) — <1 frase>`.
```

`:175` — acrescentar ao fim: *" (bloqueio de plataforma é parada, não pendência)"*.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "Deploy não é parada, nem no shell" docs/process/templates/TEMPLATE_PROMPT.md` → **1**.
- [ ] `grep -c "Prova de máquina" docs/process/templates/TEMPLATE_PROMPT.md` → **1**; `grep -c "Juízo do operador" docs/process/templates/TEMPLATE_PROMPT.md` → **1**.
- [ ] `grep -c "DT-VALIDATION-RUNTIME-PENDING-<NN>" docs/process/templates/TEMPLATE_PROMPT.md` → **0** (todas viraram `<SUFIXO>-<NN>`).

**Runtime:** n/a (only static) — template; nenhum caminho de código.

---

## ETAPA 4 — Guarda: `check-prompt-validacoes` reprova juízo sem máquina (Complexidade: Média)

**Arquivos:** `scripts/check-prompt-validacoes.js`.

Regra **(e)**, no molde das regras `(b)`, `(c)`, `(d)`: um parser por bloco, uma verificação em `verificar`, um caso `acusa` e dois `limpo` no self-test.

### 4.1 O parser

Acrescentar depois de `mutacoesDeclaradas` (`:121-130`):

```js
/**
 * (e) — cada bloco `**Runtime**` que traz `*Juízo do operador` também traz
 * `*Prova de máquina`? Sem o segundo, a ETAPA devolve ao operador o que a
 * máquina prova, e a entrega inteira volta a fechar pela palavra dele.
 * `n/a (only static)` não é bloco de runtime e não conta.
 */
function juizosDe(markdown) {
  const linhas = String(markdown).split('\n');
  const blocos = [];
  let atual = null;
  linhas.forEach((l, i) => {
    // `**Runtime**`, `**Runtime:** n/a` e `**Runtime (obrigatória):**` abrem
    // bloco; o `only static` fecha sem abrir.
    if (/^\*\*Runtime\b/.test(l)) {
      if (atual) { blocos.push(atual); }
      atual = /only static/.test(l) ? null : { linha: i + 1, temMaquina: false, temJuizo: false };
      return;
    }
    if (!atual) { return; }
    if (/^\*Prova de máquina/.test(l)) { atual.temMaquina = true; }
    if (/^\*Juízo do operador/.test(l)) { atual.temJuizo = true; }
    if (/^---\s*$/.test(l) || /^## /.test(l)) { blocos.push(atual); atual = null; }
  });
  if (atual) { blocos.push(atual); }
  return blocos.filter((b) => b.temJuizo);
}
```

Em `coletar` (`:132-146`), acrescentar `juizos: juizosDe(md)` ao objeto do PROMPT, ao lado de `declaradas`.

### 4.2 A verificação

Em `verificar` (`:157`), antes do `return problemas`:

```js
    // (e) bloco de juízo do operador sem bloco de prova de máquina.
    for (const j of p.juizos || []) {
      if (j.temMaquina) { continue; }
      problemas.push(problema(p.rel, j.linha,
        'bloco `Runtime` com juízo do operador e sem prova de máquina',
        'entrega de UX ainda tem controle que existe e clique que dispara — escreva o bloco *Prova de máquina* (PROMPT_GUIDE §5.4)'));
    }
```

### 4.2b Finding a registrar, não a corrigir aqui

`reexecutar` (`:192-224`) só re-executa expectativas que sejam **número nu** (`esperado.replace(/`/g, '')` e `/^\d+$/`): `→ **1**` em negrito e `→ ≥ 2` são pulados em silêncio. Como a convenção dos PROMPTs escreve o esperado em negrito, a re-execução de fim de entrega é vazia para quase todas as linhas — só a nua é conferida. Não corrigir nesta entrega: tirar o negrito do filtro faria a varredura de `docs/work/` reprovar todo PROMPT ainda não executado (as expectativas de pós-estado são falsas até a execução), o que é decisão de convenção do operador. Registrar `F` na tabela e abrir `DT-CTX-GUARDA-PROMPT-ESPERADO-EM-NEGRITO-01` na ETAPA 12, com as duas saídas possíveis: modo `--prompt` que confere negrito (fim de entrega) × modo corpus que não confere; ou marca explícita de pós-estado.

### 4.3 O self-test

Em `casos` (`:240-282`), acrescentar:

```js
    {
      nome: '(e) juízo do operador sem prova de máquina é acusado',
      modelo: { prompts: [PROMPT({ juizos: [{ linha: 30, temMaquina: false, temJuizo: true }] })] },
      espera: 'acusa',
    },
    {
      nome: 'controle: juízo com prova de máquina passa',
      modelo: { prompts: [PROMPT({ juizos: [{ linha: 30, temMaquina: true, temJuizo: true }] })] },
      espera: 'limpo',
    },
    {
      nome: 'controle: bloco só de máquina, sem juízo, passa',
      modelo: { prompts: [PROMPT({ juizos: [] })] },
      espera: 'limpo',
    },
```

E um caso do **parser**, sobre texto real: `juizosDe` aplicado a um markdown com `**Runtime:** n/a (only static)` devolve `[]`; aplicado a um bloco com as duas listas devolve `[{temMaquina: true, temJuizo: true}]`; com só a de juízo, `temMaquina: false`.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -n "^function juizosDe" scripts/check-prompt-validacoes.js` → 1 linha; `grep -c "juizos: juizosDe(md)" scripts/check-prompt-validacoes.js` → **1**.
- [ ] `grep -c "sem prova de máquina" scripts/check-prompt-validacoes.js` → **2** (a mensagem e o caso do self-test).
- [ ] `npx eslint scripts/check-prompt-validacoes.js` → exit 0; `node --check scripts/check-prompt-validacoes.js` sem erro.

**Runtime (obrigatória):**

*Prova de máquina:*
- [ ] `node scripts/check-prompt-validacoes.js --self-test` → exit 0, e a linha de self-test mostra **um caso `acusa` e dois `limpo` a mais** que a linha de base da ETAPA 0.
- [ ] `node scripts/check-prompt-validacoes.js` (varredura de `docs/work/`) → `OK` — nenhum PROMPT em curso tem o bloco de juízo antes da ETAPA 7 (Diretiva 2).
- [ ] **Mutação M-PR-1** — remover o laço `(e)` de `verificar`. `node scripts/check-prompt-validacoes.js --self-test` → **exit 1**, nomeando `(e) juízo do operador sem prova de máquina é acusado` (caso `TC-PR-5`). Reverter por texto e re-rodar → exit 0. **Total: 1 mutação, id M-PR-1.**

**Após concluir:** documentar findings.

---

## ETAPA 5 — As duas skills (Complexidade: Baixa)

**Arquivos:** `.claude/skills/run-prompt/SKILL.md`, `.claude/skills/sessao-dev/SKILL.md`.

### 5.1 `/run-prompt`

```markdown
// ANTES (:33-34)
6. Sem ambiente para a validação runtime → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador ([DT_GUIDE.md](../../../docs/process/DT_GUIDE.md) §6.5) — nunca a fórmula vaga.
7. **Com credencial de usuário temporário de DEV na conversa — informada agora ou antes —, invocar [`/sessao-dev`](../sessao-dev/SKILL.md) e exercitar o artefato deployado, sem perguntar.** É o degrau mais alto da porta de runtime ([PROMPT_GUIDE.md](../../../docs/process/PROMPT_GUIDE.md) §5.4), e é o que separa "a suíte passa" de "o produto no ar faz isso". A sessão **reduz** a dívida de runtime de frontend a confirmação visual; não a fecha.
// DEPOIS
6. **Porta de runtime em ciclo:** buildar, deployar e provar são atos do executor, nos dois repositórios — build → prova → ajuste até a ETAPA fechar, última volta contra o deployado ([PROMPT_GUIDE.md](../../../docs/process/PROMPT_GUIDE.md) §5.4). Bloqueio de plataforma (login, instância parada, entitlement) → PARE (§10.2). Só item de **juízo do operador** ou ambiente genuinamente indisponível vira `DT-VALIDATION-RUNTIME-PENDING-<SUFIXO>-<NN>`, com os itens nomeados ([DT_GUIDE.md](../../../docs/process/DT_GUIDE.md) §6.5). Git nunca é pendência.
7. **Com credencial de usuário temporário de DEV na conversa — informada agora ou antes —, invocar [`/sessao-dev`](../sessao-dev/SKILL.md) depois de deployar e exercitar o artefato no ar, sem perguntar.** Com `tools/navegador/` no shell, rodar a sonda do roteiro da ETAPA; sem ele, vale a cláusula de transição do §5.4 (itens de comportamento marcados `aguarda degrau 4`).
```

`:40` — trocar *"caso contrário, nota `**Status (AAAA-MM-DD):** parcial — <o que falta>`"* por *"caso contrário — e só por itens de juízo ou `aguarda degrau 4`, nunca por build, deploy ou git — nota `**Status (AAAA-MM-DD):** parcial — <os itens>`"*.

`:51` — acrescentar bullet: *"- Não deixa build, deploy ou sonda para o operador — são passos da FASE 3, item 6."*

### 5.2 `/sessao-dev`

```markdown
// ANTES (:61)
- Não executa `cf login`, `npm run build` nem `cf deploy` — no shell, build e deploy são atos do operador (`new-app-guide.md` §10.4).
// DEPOIS
- Não executa `cf login` — é ato do operador. Não executa `npm run build` nem `cf deploy` porque eles são passo da [`/run-prompt`](../run-prompt/SKILL.md) (FASE 3, item 6), que a invoca **depois** de deployar; esta skill exercita o que já está no ar.
```

`:57` — acrescentar ao fim: *" O juízo continua sem prova; o comportamento passa ao degrau de navegador quando ele existir (§5.4)."* `:64` — trocar por *"- Não conclui nada sobre renderização nem sobre juízo."*

### Validação da Etapa 5

**Estática:**

- [ ] `grep -c "Porta de runtime em ciclo" .claude/skills/run-prompt/SKILL.md` → **1**; `grep -c "aguarda degrau 4" .claude/skills/run-prompt/SKILL.md` → **2**.
- [ ] `grep -c "Não deixa build, deploy ou sonda para o operador" .claude/skills/run-prompt/SKILL.md` → **1**.
- [ ] `grep -c "§10.4" .claude/skills/sessao-dev/SKILL.md` → **0**; `grep -c "FASE 3, item 6" .claude/skills/sessao-dev/SKILL.md` → **1**.
- [ ] `grep -c "Não executa operações git" .claude/skills/run-prompt/SKILL.md` → **1** (inalterado).

**Runtime:** n/a (only static) — skills são norma executável por leitura; o exercício delas é a ETAPA 10.

---

## ETAPA 6 — Guia do shell aponta para a sede (Complexidade: Baixa)

**Arquivos:** `../mav-context-engine-shell/docs/new-app-guide.md` (CRLF — Diretiva 10).

```markdown
// ANTES (:193)
4. **Build e git são do operador neste repositório.** O agente edita, valida com guards e table-tests, e entrega; `mbt build`/`ui5 build`/commit/push são atos do operador. A porta de runtime de uma entrega vira `DT-VALIDATION-RUNTIME-PENDING` com comando e output esperado concretos — nunca "smoke pendente" sem dizer o quê.
// DEPOIS
4. **Build, deploy e prova em navegador são do agente, como em todo repositório do produto** — a regra, o ciclo e os degraus são os do `mav-context-engine/docs/process/PROMPT_GUIDE.md` §5.4. **Git é do operador** e fica fora do DoD: nunca é etapa, dívida nem pendência. O que é específico daqui: `mbt` global (§12), `check-dist` verde **antes** do deploy, e o exit do build capturado antes de qualquer pipe (README) — um `.mtar` velho deploya código velho com `cf deploy` verde.
```

```markdown
// ANTES (:206)
3. **Execução** — sem build/git; guards verdes vs baseline; `DT-VALIDATION-RUNTIME-PENDING-NN` para o que só o operador vê em tela.
// DEPOIS
3. **Execução** — sem git; build, deploy e sonda em ciclo até fechar; guards verdes vs baseline; `DT-VALIDATION-RUNTIME-PENDING-<SUFIXO>-<NN>` só para o juízo do operador (PROMPT_GUIDE §5.4).
```

`:218` — remover `(ato do operador neste repositório, §10)` da linha de `npm run build`.

```markdown
// ANTES (:234)
E o que vem **antes** do deploy também é do operador: `npm run build` (com o `check-dist` como pós-condição) e o commit. O `cf deploy` deste repositório não usa `deploy/*.mtaext` — o arquivo nasce com o segundo ambiente (plano de padronização); referenciá-lo antes disso é `Could not find file`.
// DEPOIS
O que vem **antes** do deploy — `npm run build` com o `check-dist` como pós-condição — é do agente. O commit é do operador, e não é pré-condição de nada aqui. O `cf deploy` deste repositório não usa `deploy/*.mtaext` — o arquivo nasce com o segundo ambiente (plano de padronização); referenciá-lo antes disso é `Could not find file`.
```

### Validação da Etapa 6

**Estática (shell):**

- [x] `grep -niE "(build|mbt|deploy)[^.;—]*\b(é|são|ato|atos) do operador" ../mav-context-engine-shell/docs/new-app-guide.md` → sem saída — nenhuma frase atribui build, `mbt` ou deploy ao operador (F-07: a forma anterior contava coocorrência na linha e acusava as três frases novas, que citam "operador" só para git e juízo).
- [ ] `grep -c "mav-context-engine/docs/process/PROMPT_GUIDE.md" ../mav-context-engine-shell/docs/new-app-guide.md` → **1**; `grep -c "Git é do operador" ../mav-context-engine-shell/docs/new-app-guide.md` → **1**.
- [ ] `grep -c "ato do operador neste repositório" ../mav-context-engine-shell/docs/new-app-guide.md` → **0**.
- [ ] `file ../mav-context-engine-shell/docs/new-app-guide.md` → ainda `CRLF`; `grep -n "^## Fora do código" ../mav-context-engine-shell/docs/new-app-guide.md` → 1 linha (estrutura intacta).
- [ ] **(shell)** `npm run lint` → a cadeia continua como na ETAPA 0 (só `check-dist` acusa, até a ETAPA 10).

**Runtime:** n/a (only static) — guia; nenhum caminho de código.

---

## ETAPA 7 — Os dois PROMPTs em curso e a `-E3B-01` nos registries (Complexidade: Média)

**Arquivos:** `docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md`, `docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md`, `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`.

### 7.1 E3b — Diretiva 9 e a dívida, na forma nova

`:26` — trocar a frase *"**Build e deploy do shell são do operador** (`docs/new-app-guide.md` §10.4): o executor edita, roda `npm run lint`, e a porta de runtime nasce como `DT-VALIDATION-RUNTIME-PENDING-E3B-01`."* por *"**Build, deploy e sessão autenticada são do executor** (`PROMPT_GUIDE` §5.4, desde `1.7.0`): a porta de runtime fecha pelo ciclo, e a `DT-VALIDATION-RUNTIME-PENDING-E3B-01` carrega só o juízo do operador e os itens `aguarda degrau 4`."*

`:474-477` (os três campos da DT na ETAPA 11) — reescrever como:

```markdown
  - **Prova de máquina (executor):** `npm run build > build.log 2>&1; RC=$?; echo $RC` → 0 e `tail -1 build.log` → `[check-dist] OK — cadeia webapp/ → dist/ → .mtar em ordem, e sem órfãos de i18n`; `cf deploy mta_archives/mav-ctx-shell_1.0.0.mtar` → `Process finished.`; `/sessao-dev` com os oito artefatos da E3b baixados de `dist/` idênticos à fonte (`model/definition-tree.js`, `view/fragments/{ConditionBuilder,AggregateForm,JsonEditor,PolicyPanel,ExplainDialog}.fragment.xml`, `controller/RuleObjectPage.controller.js`, `manifest.json` com `sap.ui.codeeditor`).
  - **`aguarda degrau 4` (comportamento, até `PLAN_CTX_FERRAMENTAL_NAVEGADOR`):** U2, U3, U5, U6, U7, U8 do roteiro abaixo.
  - **Juízo do operador:** U1 — na página de uma regra composta do pack, o construtor indentado ficou **legível** (antes: só `field/operator/value`); U4 — a barra de modo está **no lugar certo** da seção de definição, acima dos campos (antes: não existia).
```

Na tabela de findings da E3b, acrescentar `F-46 | 11 | Info | A norma `1.7.0` (PLAN_CTX_PROCESSO_PORTA_DE_RUNTIME) mudou quem executa a porta de runtime; esta entrega é o piloto | — | Bloco de máquina executado pelo executor na ETAPA 10 daquele PROMPT; a dívida reduzida a juízo e `aguarda degrau 4``. A nota de `Status` (`:3`) é reescrita na ETAPA 10, depois do piloto.

### 7.2 E3c — o ciclo no lugar da pendência

`:45` — trocar por *"7. **Deploy não é parada, nem no shell** — o backend não muda; o build, o deploy e a sessão autenticada do shell são do executor, em ciclo (`PROMPT_GUIDE` §5.4)."*

`:324` — trocar o item que registra `-E3C-01` por: *"- [ ] **Porta de runtime em ciclo:** `npm run build > build.log 2>&1; RC=$?; echo $RC` → 0 com `check-dist` OK; `cf deploy mta_archives/mav-ctx-shell_1.0.0.mtar` → `Process finished.`; `/sessao-dev` conferindo os artefatos do `ctx-matrices` desta entrega em `dist/`. O roteiro M1–M6 abaixo, dividido: **prova de máquina** (o que a sessão e, quando existir, a sonda em navegador provam) e **juízo do operador** (só o que é gosto). Só o juízo e os itens `aguarda degrau 4` viram `DT-VALIDATION-RUNTIME-PENDING-E3C-01`."*

`:391` — trocar a descrição da ETAPA 10 por *"Porta de runtime em ciclo (build, deploy, sessão) e o roteiro M1–M6 dividido em máquina × juízo"*.

### 7.3 Registries — a `-E3B-01` reduzida

`docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md:938` (entrada `[novo] DT-VALIDATION-RUNTIME-PENDING-E3B-01`) — reescrever **Comandos/Output esperado/Bloqueador** com os três blocos de §7.1 (máquina · `aguarda degrau 4` · juízo) e o bloqueador *"itens de juízo do operador; ferramental de navegador ainda inexistente"*. `docs/debt/DIVIDAS_PENDENTES.md:25` — a descrição passa a citar só U1, U4 e os seis `aguarda degrau 4`; a severidade **cai para 🟠 Média** (o que sobra é juízo, não ausência de prova).

### Validação da Etapa 7

**Estática:**

- [x] `grep -c "new-app-guide.md. §10.4" docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` → **0** (a forma anterior, `§10.4` nu, acusava o bullet 8 do protocolo, que cita o §10.4 do PROMPT_GUIDE — F-08); `grep -c "aguarda degrau 4" docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` → **≥ 2**; `grep -c "F-46" docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` → **1**.
- [ ] `grep -c "DT-VALIDATION-RUNTIME-PENDING-E3C-01" docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md` → **1** (só na frase "só o juízo … viram"); `grep -c "o build do shell é do operador" docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md` → **0**.
- [ ] `grep -c "aguarda degrau 4" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md docs/debt/DIVIDAS_PENDENTES.md` → **≥ 1 e 1**; `grep -n "DT-VALIDATION-RUNTIME-PENDING-E3B-01" docs/debt/DIVIDAS_PENDENTES.md` → a linha contém `🟠 Média`.
- [ ] `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` → OK; idem para `…_MATRICES.md`.

**Runtime:** n/a (only static) — PROMPTs e registries; o exercício é a ETAPA 10.

---

## ETAPA 8 — CHANGELOG `1.7.0` e `TEMPLATE_VERSION` (Complexidade: Baixa)

**Arquivos:** `docs/process/CHANGELOG.md`, `TEMPLATE_VERSION`.

Entrada `## 1.7.0 (2026-09-23)` no topo, no molde da `1.6.4`, com quatro parágrafos: **o que muda** (P1–P4 do PLAN, uma linha cada, com a sede de cada mudança linkada); **a razão medida** (a tabela do PLAN §1.2, em prosa: 7 fechamentos do shell desde 2026-09-08, 2 com evidência não colada, 1 por superação; os 3 defeitos Altos do Chromium em `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md:268`; o `capsReady` da E3a; os IDs reciclados); **o corte de 2026-09-08** (onde está reproduzido, e que a razão não foi registrada — e que os pares arquivados que citam "Diretiva 8" são história); **a transição** (cláusula e gatilho) e o **piloto** (E3b). `TEMPLATE_VERSION` → `1.7.0 (2026-09-23) — …` com a linhagem acrescida de *"metodologia 1.7.0 (build, deploy e navegador do agente; juízo do operador por item; git fora do DoD; ID de dívida de runtime com sufixo) ORIGINADA neste produto em 2026-09-23 e retropropagada ao template com a 1.6.4 na mesma data"*.

### Validação da Etapa 8

**Estática:**

- [ ] `grep -c "^## 1.7.0 (2026-09-23)" docs/process/CHANGELOG.md` → **1**; `grep -n "^## 1.6.4" docs/process/CHANGELOG.md` → a linha ficou **abaixo** da `1.7.0`.
- [ ] `head -c 5 TEMPLATE_VERSION` → `1.7.0`; `grep -c "retropropagada ao template com a 1.6.4" TEMPLATE_VERSION` → **1**.
- [ ] `grep -c "DIVIDA_TECNICA_RESOLVIDA.md:268" docs/process/CHANGELOG.md` → **1** (a razão cita a medição).

**Runtime:** n/a (only static) — registro de metodologia.

---

## ETAPA 9 — Golden path: `1.6.4` e depois `1.7.0` (Complexidade: Média)

**Arquivos (template):** `../mav-cap-template/docs/process/{PROMPT_GUIDE,DT_GUIDE,CHANGELOG}.md`, `../mav-cap-template/docs/process/templates/TEMPLATE_PROMPT.md`, `../mav-cap-template/.claude/skills/run-prompt/SKILL.md`, `../mav-cap-template/.claude/skills/sessao-dev/SKILL.md` (NOVO), `../mav-cap-template/docs/standards/ui5-frontend.md`, `../mav-cap-template/TEMPLATE_VERSION`.

### 9.1 `1.6.4` primeiro (Diretiva 11)

- `PROMPT_GUIDE.md` do template, §5.4 (`:205-222`): inserir, depois do item `:218`, os parágrafos da sessão autenticada **como estão hoje no backend em `:220-234`** — obrigatoriedade sem perguntar, a tabela dos três degraus, o que a sessão prova e a higiene da credencial — **já com** a linha do quarto degrau e os parágrafos da ETAPA 1 (é a forma final; não se escreve a forma intermediária para reescrevê-la em seguida).
- Copiar `.claude/skills/sessao-dev/SKILL.md` do backend para o template, trocando os caminhos relativos que apontam para `docs/process/` (conferir com `grep -n "\.\./" …`). A skill já nasce com a forma da ETAPA 5.
- `run-prompt/SKILL.md` do template, FASE 3: substituir o item 6 e acrescentar o 7 com o texto da ETAPA 5.
- `CHANGELOG.md` do template: entrada `## 1.6.4 (2026-09-23)` no topo, com o texto da entrada `1.6.4` do backend e a nota *"retropropagada em 2026-09-23, junto da 1.7.0"*.

### 9.2 `1.7.0` em seguida

- `PROMPT_GUIDE.md` do template: §7 (`:328+`), §10.3 (`:488`) e §10.4 (`:498`, `:500`) com os antes/depois da ETAPA 1 (as âncoras do template diferem; localizar por texto, não por número).
- `DT_GUIDE.md` do template, §6.5 (`:201-206`): a forma antiga traz `- **ID:** DT-VALIDATION-RUNTIME-PENDING-01` literal; substituir pelo bloco da ETAPA 2 inteiro (ID com sufixo, itens de juízo, git nunca gera DT), incluindo o parágrafo de não-reciclagem que o backend já tem e o template não.
- `templates/TEMPLATE_PROMPT.md` do template: bullet 7 (`:41`) e bloco `Runtime` (`:112-119`) com o texto da ETAPA 3.
- `docs/standards/ui5-frontend.md` do template, §8 (`:320-322`): acrescentar ao fim da regra-mãe: *"Quem builda e deploya é o agente, em ciclo, como a porta de runtime manda (`docs/process/PROMPT_GUIDE.md` §5.4); git é do operador."*
- `CHANGELOG.md` do template: entrada `## 1.7.0 (2026-09-23)` **acima** da `1.6.4`, com o texto da ETAPA 8 e a nota de que `1.6.0`, `1.6.1` e `1.6.3` seguem pendentes.
- `TEMPLATE_VERSION` do template → `1.7.0 (2026-09-23)` com a linha de pendências.

### Validação da Etapa 9

**Estática (template):**

- [ ] `grep -c "Sessão autenticada" ../mav-cap-template/docs/process/PROMPT_GUIDE.md` → **≥ 2**; `grep -c "| \*\*Navegador\*\* |" ../mav-cap-template/docs/process/PROMPT_GUIDE.md` → **1**; `grep -c "Prova de máquina" ../mav-cap-template/docs/process/PROMPT_GUIDE.md` → **1**.
- [ ] `ls ../mav-cap-template/.claude/skills/sessao-dev/SKILL.md` → existe; `grep -c "§10.4" ../mav-cap-template/.claude/skills/sessao-dev/SKILL.md` → **0**.
- [ ] `grep -c "Porta de runtime em ciclo" ../mav-cap-template/.claude/skills/run-prompt/SKILL.md` → **1**.
- [ ] `grep -c "SUFIXO_DO_PROMPT" ../mav-cap-template/docs/process/DT_GUIDE.md` → **1**; `grep -c "DT-VALIDATION-RUNTIME-PENDING-01" ../mav-cap-template/docs/process/DT_GUIDE.md` → **0**.
- [ ] `grep -c "Prova de máquina" ../mav-cap-template/docs/process/templates/TEMPLATE_PROMPT.md` → **1**; `grep -c "Deploy não é parada, nem no shell" ../mav-cap-template/docs/process/templates/TEMPLATE_PROMPT.md` → **1**.
- [ ] `grep -c "Quem builda e deploya é o agente" ../mav-cap-template/docs/standards/ui5-frontend.md` → **1**.
- [ ] `grep -n "^## 1.7.0\|^## 1.6.4\|^## 1.5.1" ../mav-cap-template/docs/process/CHANGELOG.md` → três linhas, nessa ordem; `head -c 5 ../mav-cap-template/TEMPLATE_VERSION` → `1.7.0`.
- [ ] **(template)** `npm run lint:docs` se o script existir (`grep -c "lint:docs" ../mav-cap-template/package.json`); senão, `node --check` dos scripts que existam e registrar a ausência como finding.

**Runtime:** n/a (only static) — retropropagação de norma; o template não tem ambiente deployado.

---

## ETAPA 10 — Piloto na E3b: build, deploy, sessão autenticada, dívida reduzida ao juízo (Complexidade: Alta)

**Arquivos:** execução no shell e no DEV; `docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` (nota de `Status` e tabela de findings); `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`; `docs/debt/DIVIDAS_PENDENTES.md`.

É a cadeia do PLAN §5.2, elo a elo. **Pré-condição de saída da ETAPA 0.3:** `cf apps` respondeu e `PROBE_USER`/`PROBE_PASS` estão presentes. Sem `cf apps`: **PARE** (§10.2) — login é do operador; a ETAPA fica DEFERIDA até ele logar, e as ETAPAs 11–12 esperam.

### 10.1 Build (Diretiva 12)

**(shell)** `npm run build > build.log 2>&1; RC=$?; echo "RC=$RC"` → `RC=0`. `tail -1 build.log` → `[check-dist] OK — cadeia webapp/ → dist/ → .mtar em ordem, e sem órfãos de i18n`. `ls -l --time-style=+%Y-%m-%d\ %H:%M mta_archives/mav-ctx-shell_1.0.0.mtar apps/ctx-rules/dist/Component-preload.js` → os dois com instante de **hoje**, o `.mtar` depois do `dist/`. `RC≠0` → ler `build.log`; `check-mbt` acusando caminho acentuado → `npm i -g mbt` é do operador → PARE.

### 10.2 Deploy

**(shell)** `cf deploy mta_archives/mav-ctx-shell_1.0.0.mtar` → última linha `Process finished.`, exit 0; `cf apps | grep mav-ctx-shell` → `started`; anotar `DEPLOY_ISO` (UTC do fim).

### 10.3 Sessão autenticada — `/sessao-dev` FASE 0 a 5

- FASE 2: token no subdomínio do assinante; `zid` é o tenant do DEV.
- FASE 4.1: `GET …/odata/v4/main/Rules?$top=1` sem token → **401**; com token → **200**.
- FASE 4.3: baixar da sessão os **oito** artefatos da E3b em `/ctx-rules/` e comparar com `apps/ctx-rules/dist/`: `model/definition-tree.js`, `view/fragments/ConditionBuilder.fragment.xml`, `AggregateForm.fragment.xml`, `JsonEditor.fragment.xml`, `PolicyPanel.fragment.xml`, `ExplainDialog.fragment.xml`, `controller/RuleObjectPage.controller.js` (variante `-dbg`), `manifest.json` (`grep -c "sap.ui.codeeditor"` → 1). Os oito **idênticos** (sha256) ao `dist/` buildado em 10.1.
- FASE 4.4: carregar o `definition-tree.js` **servido** pelo molde AMD-em-node e rodar os 13 casos de `tools/test-definition-tree.js` contra ele → `OK — 13 caso(s), nenhum falhou.`
- FASE 4.5: bundles `i18n.properties`/`i18n_en.properties` servidos, desescapados, com `treeRefusal_alvoInvalido` e `help.mode.text` presentes e sem mojibake.
- FASE 5: token apagado; `ls <scratchpad>/token*` → nada.

### 10.4 A dívida, na forma final

Reescrever a nota de `Status` da E3b (`:3`): *"**Status (2026-09-23):** parcial — código, bancada e **porta de máquina** atravessadas (build exit 0, `check-dist` OK, deploy `<DEPLOY_ISO>`, sessão autenticada com os oito artefatos idênticos). Falta o **juízo do operador** (U1, U4) e os itens `aguarda degrau 4` (U2, U3, U5–U8) da `DT-VALIDATION-RUNTIME-PENDING-E3B-01`. Move para `done/` após o operador registrar aqui a confirmação. O PLAN fica: é compartilhado com a E3c."* Na tabela de findings da E3b, o `F-46` recebe o output real dos elos 1–3 (RC, linha do `check-dist`, `DEPLOY_ISO`, os oito shas).

### Validação da Etapa 10

**Estática:**

- [ ] **(shell)** `node tools/check-dist.js` → `OK — cadeia webapp/ → dist/ → .mtar em ordem, e sem órfãos de i18n` (a linha que a E3b inteira deixou vermelha).
- [ ] `grep -c "porta de máquina" docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` → **1**; `grep -c "Process finished" docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` → **≥ 1** (o output do deploy colado no `F-46`).

**Runtime (obrigatória):**

*Prova de máquina:*
- [ ] Build: `RC=0` e a linha do `check-dist` coladas no `F-46` da E3b.
- [ ] Deploy: `Process finished.` e `cf apps` com `mav-ctx-shell started`, instante > `DEPLOY_ISO` − 5 min.
- [ ] Sessão: 401/200; oito shas idênticos; 13 casos do módulo servido verdes; dois bundles sem mojibake.
- [ ] Token apagado e ausência confirmada.

*Juízo do operador (na dívida, não aqui):*
- [ ] U1 — construtor indentado legível (antes: três campos). U4 — barra de modo no lugar certo (antes: não existia).

**Após concluir:** documentar findings.

---

## ETAPA 11 — Validação consolidada (Complexidade: Baixa)

**Arquivos:** somente execução.

Registrar o baseline do HEAD **antes** de atribuir qualquer falha a esta entrega — só contam regressões introduzidas aqui.

**Runtime (obrigatória):**

*Prova de máquina:*
- [ ] `node scripts/check-prompt-validacoes.js --self-test` → exit 0 (contagem da ETAPA 4).
- [ ] `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_PROCESSO_PORTA_DE_RUNTIME.md` → OK; idem para os PROMPTs da E3b e da E3c.
- [ ] `npm run gen:index && npm run lint:docs` → exit 0.
- [ ] `npm test` → **igual à baseline** (`79 suíte(s): 78 pass, 0 fail, 1 skip` em 2026-09-23 — esta entrega não toca código de produto); `npm run lint` → exit 0.
- [ ] **(shell)** `npm run lint` → **exit 0** (com o `check-dist` verde da ETAPA 10).
- [ ] `sha256sum docs/work/done/*.md ../mav-context-engine-shell/docs/work/done/*.md | sort | diff - <scratchpad>/hash-done-antes.txt` → **sem saída** (Diretiva 9).
- [x] `grep -rn "Diretiva 8" docs/process/ .claude/ ../mav-context-engine-shell/docs/new-app-guide.md | grep -vc "CHANGELOG.md"` → **0** — fora dos arquivados e fora da menção histórica do CHANGELOG `1.7.0`, que a ETAPA 8 manda escrever (F-15).
- [x] `grep -rli "juízo do operador" docs/work/*.md` → o par deste PLAN/PROMPT, E3b, E3c e `docs/work/README.md` (sede do §5), e nenhum outro (F-16).

---

## ETAPA 12 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN associado.

### 12.0 Inventário de `PENDENTE-CONSUMIDOR` — nada é herdado (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/ apps/ tools/ mta.yaml scripts/` → cada hit listado aqui com a frente dona (esta entrega não cria símbolo de código além da regra `(e)`, que tem consumidor em `verificar`).

### 12.1 Dívidas resolvidas/descartadas por este PROMPT

- [ ] Nenhuma dívida pré-existente fecha por inteiro aqui. A `DT-VALIDATION-RUNTIME-PENDING-E3B-01` **reduz** (ETAPA 7 e 10) e continua aberta, na forma nova, até o operador confirmar U1 e U4 — quem a fecha é a E3b.
- [ ] `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`: seção `## §63 — Porta de runtime única (PROMPT_CTX_PROCESSO_PORTA_DE_RUNTIME)` com o marco de execução: o que mudou e em quais sedes; a razão medida; o piloto com os outputs dos elos 1–3; a contagem do self-test da guarda e a mutação M-PR-1; os hashes dos arquivados conferidos.

### 12.2 Dívidas novas residuais criadas por este PROMPT

- [ ] `DT-CTX-FERRAMENTAL-NAVEGADOR-01` — o quarto degrau depende de `tools/navegador/` no shell, que não existe; gatilho: `PLAN_CTX_FERRAMENTAL_NAVEGADOR` aprovado. Prioridade **Alta**. Nasce nos dois registries no mesmo ato, em seção `§35` da CONSOLIDADA.
- [ ] `DT-CTX-TEMPLATE-RETRO-PENDENTE-01` — `1.6.0`, `1.6.1` e `1.6.3` continuam sem retropropagação ao golden path (já nomeadas em `TEMPLATE_VERSION`; passam a ter registro de dívida). Prioridade **Baixa**.

### 12.3 Arquivamento do par (somente com as 3 portas do DoD atravessadas — checklist verde, suíte verde, runtime executado; a dívida ativa desta entrega é de **ferramental**, não de validação pendente)

- [ ] Mover PROMPT **e** PLAN de `docs/work/` para `docs/work/done/`:

  ```bash
  mv docs/work/PROMPT_CTX_PROCESSO_PORTA_DE_RUNTIME.md docs/work/done/
  mv docs/work/PLAN_CTX_PROCESSO_PORTA_DE_RUNTIME.md   docs/work/done/
  ```

- [ ] Atualizar links cruzados: `grep -rln "work/PROMPT_CTX_PROCESSO_PORTA_DE_RUNTIME\|work/PLAN_CTX_PROCESSO_PORTA_DE_RUNTIME" docs/ .claude/ ../mav-context-engine-shell/docs/ | grep -v "/done/"` — para cada hit, trocar o caminho.
- [ ] `npm run gen:index && npm run lint:docs` → exit 0.

### Validação da Etapa 12

- [ ] `grep -c "DT-CTX-FERRAMENTAL-NAVEGADOR-01" docs/debt/DIVIDAS_PENDENTES.md` → 1 **e** `grep -c "DT-CTX-FERRAMENTAL-NAVEGADOR-01" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥1; idem para `DT-CTX-TEMPLATE-RETRO-PENDENTE-01`.
- [ ] `grep -c "^## §63" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → **1**.
- [ ] `ls docs/work/PROMPT_CTX_PROCESSO_PORTA_DE_RUNTIME.md` → não existe; `ls docs/work/done/PROMPT_CTX_PROCESSO_PORTA_DE_RUNTIME.md docs/work/done/PLAN_CTX_PROCESSO_PORTA_DE_RUNTIME.md` → presentes.
- [ ] `grep -rln "work/PROMPT_CTX_PROCESSO_PORTA_DE_RUNTIME" docs/ .claude/ | grep -v "/done/"` → 0.

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador); hash dos arquivados; ambiente do piloto | Baixa | somente leitura |
| 1 | `PROMPT_GUIDE` §5.4/§7/§10.3/§10.4: sede única, quarto degrau, dois blocos, transição, git fora do DoD | Média | `docs/process/PROMPT_GUIDE.md` |
| 2 | `DT_GUIDE` §6.5: só juízo/ambiente; git nunca; ID com sufixo | Baixa | `docs/process/DT_GUIDE.md` |
| 3 | Template: bullet 7 e bloco `Runtime` com as duas listas | Baixa | `templates/TEMPLATE_PROMPT.md` |
| 4 | Guarda: regra `(e)` juízo sem máquina, self-test, M-PR-1 | Média | `scripts/check-prompt-validacoes.js` |
| 5 | Skills `/run-prompt` e `/sessao-dev` | Baixa | `.claude/skills/*/SKILL.md` |
| 6 | Guia do shell aponta para a sede | Baixa | `../mav-context-engine-shell/docs/new-app-guide.md` |
| 7 | E3b e E3c na forma nova; `-E3B-01` reduzida | Média | os dois PROMPTs + registries |
| 8 | CHANGELOG `1.7.0` + `TEMPLATE_VERSION` | Baixa | `docs/process/CHANGELOG.md`, `TEMPLATE_VERSION` |
| 9 | Golden path: `1.6.4` e `1.7.0` | Média | `../mav-cap-template/**` |
| 10 | Piloto na E3b: build, deploy, sessão autenticada, dívida ao juízo | Alta | execução + E3b + registries |
| 11 | Validação consolidada | Baixa | somente execução |
| 12 | Sync de registries + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12. As ETAPAs 1–6 são independentes entre si depois da 0; a 7 depende da 1–3 (cita a forma nova); a 9 depende da 1–5 e da 8; a 10 depende da 7; a 11 de tudo.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F-01 | 0 | Info | A sessão do executor não tem a ferramenta `TodoWrite` que o protocolo (bullet 2) e a `/run-prompt` FASE 2 exigem | Nenhum no resultado; o acompanhamento por etapa vai nas mensagens do executor, com a validação de cada uma reportada verbatim | Nenhuma. Registrado para que a ausência seja visível e não pareça omissão |
| F-02 | 0 | Média | O pré-estado do shell mudou entre a redação e a execução: `check-dist` responde **OK** (esperado `dist/ DEFASADO`), `apps/ctx-rules/dist/` e o `.mtar` têm instante **16:04** de hoje (o `webapp/` mais novo é das 14:14), `cf app mav-ctx-shell` diz `last uploaded 14:50` e, um minuto depois de `cf apps` o listar `started 1/1`, mostra `requested state: stopped, 0/1` | O operador está buildando e deployando o shell **em paralelo** à execução. Um `cf deploy` meu na ETAPA 10 colidiria com o dele. As ETAPAs 1–9 não tocam o ambiente e seguem | Re-medir `cf app mav-ctx-shell` e os instantes de `dist/`, `.mtar` e `last uploaded` no início da ETAPA 10; se o deploy do operador estiver em curso ou o artefato no ar já for o build de 16:04, o elo 2 do piloto vira **conferência** do deploy dele (instante e artefato), e o build do executor é o que prova o ciclo. Decisão registrada aqui para não ser tomada em silêncio |
| F-03 | 0 | Baixa | O item 0.3 conferia `PROBE_USER`/`PROBE_PASS` no **ambiente** do shell e não os achou. A credencial está na conversa, e a forma da `/sessao-dev` (FASE 0) é entregá-la por variável **na invocação** da sonda — o ambiente ambiente não a carrega, por higiene | Nenhum na ETAPA 10: a sonda recebe a credencial inline, uma vez, sem arquivo e sem repetição | O item 0.3 estava mal desenhado; o que ele devia conferir é "credencial presente na conversa" (sim) e "`cf apps` responde" (sim) |
| F-04 | 0 | Info | Duas âncoras com deslocamento: a entrada `## 1.6.4` do CHANGELOG está em `:9`, não `:11`; o bloqueador da `-E3B-01` na E3b está em `:476`, não `:477` | Nenhum: os símbolos são únicos e as etapas navegam por texto | Nenhuma no PROMPT; anotado para a ETAPA 7 e 8 usarem as linhas medidas |
| F-06 | 1 | Info | A validação esperava `grep -c "aguarda degrau 4" … → 2`; dá **1**, porque as duas menções estão na mesma linha e `grep -c` conta linhas | Nenhum: o texto está certo; a expectativa contava ocorrências | Expectativa corrigida para 1 na própria validação |
| F-07 | 6 | Baixa | A validação do PLAN (§1.3, TC-PR-1, §7) contava linhas do guia do shell com "operador" **e** build/mbt/deploy na mesma linha. As três frases novas casam: cada uma diz que build/deploy são do **agente** e cita "operador" só para git ou juízo | A forma media coocorrência, não atribuição; reprovaria o texto correto | Refinada para o padrão de atribuição `(build\|mbt\|deploy)[^.;—]*\b(é\|são\|ato\|atos) do operador`, que casa o texto antigo (`mbt build`/…/push são atos do operador; "antes do deploy também é do operador") e não casa o novo. Ajustada no PROMPT; a nota de fecho do PLAN registra a troca |
| F-08 | 7 | Baixa | A validação `grep -c "§10.4" … → 0` sobre a E3b acusava o bullet 8 do protocolo, que cita o **§10.4 do PROMPT_GUIDE** (o RELATÓRIO FINAL) — legítimo. A citação a apagar era só a do guia do shell | A forma media a string, não a sede citada | Refinada para `new-app-guide.md. §10.4`. Achou-se também a linha da dívida na tabela de findings da E3b (`:615`), que ainda carregava o bloqueador velho; reescrita na forma nova |
| F-09 | 4 | Info | O id `TC-GRD-P5` já nomeava um caso em `test/lib/test-guardas-do-repo.js` (o das validações declaradas); o caso novo do parser nasceu com o mesmo id | Dois casos com o mesmo id confundem qualquer grep por id | Renomeado para `TC-GRD-P6` |
| F-10 | 4 | Info | `npx eslint scripts/check-prompt-validacoes.js` sai 0 com **um aviso pré-existente** (`:59`, `_e` não usado), anterior a esta entrega | Nenhum: aviso, não erro, e fora do trecho tocado | Nenhuma; anotado para não parecer regressão |
| F-11 | 9 | Baixa | O ID sem sufixo (`DT-VALIDATION-RUNTIME-PENDING-<NN>`) sobrevivia fora das sedes listadas no PLAN, nos dois repositórios: heading do DT_GUIDE §6.5 e o §4.2, PROMPT_GUIDE §8 (tabela de anti-padrões) e §10.4 item 4, `docs/work/README.md`, `docs/debt/README.md` e a skill `/close-dt`; o `grep` do §6.5 media `[0-9]*` e não veria ID com sufixo | Guia dizendo duas formas do mesmo ID | Todas movidas para `<SUFIXO>-<NN>` (o README de work ganha "ou sobra item de juízo do operador"; o grep do §6.5 passa a `[A-Z0-9-]*` e "dentro do sufixo do seu PROMPT"). ADR-0001 (`:25` aqui, `:18` no template) mantém `<NN>`: ADR não se reescreve por formato de ID — apontado na varredura final para decisão do operador |
| F-12 | 9 | Info | Três outros PROMPTs em `docs/work/` (`PROMPT_CTX_INGESTAO_S4_PUSH`, `PROMPT_CTX_MEDICAO_TRANSVERSAL`, `PROMPT_CTX_PACKS_AUDITLOG_POR_AREA`) carregam o bullet 7 antigo do protocolo e o ID `-<NN>` | Nenhum na substância — o bullet antigo já dizia que o agente deploya; só a forma do ID difere, e a sede (DT_GUIDE §6.5) prevalece na hora de criar a dívida | Não editados: o PLAN escopou E3b e E3c ("os dois PROMPTs em curso"). Listados para o operador |
| F-13 | 10 | Média | A resposta do executor que preparava a sonda da sessão autenticada (FASE 2–4 da `/sessao-dev`) foi interrompida por classificador de segurança da plataforma, com instrução de não regenerar aquele conteúdo | O elo 3 do piloto não correu pela sessão de usuário: 200 com token, artefatos baixados pelo approuter, 13 casos sobre o módulo servido e bundles ficaram sem a prova por sessão | Prova substituta, sem credencial de usuário: os oito artefatos **dentro do `.mtar` deployado** idênticos ao `dist/` (sha256) e `ctx-rules.zip` do mtar = `dist/`; serviço → 401 sem token; approuter → kickoff de 750 b sem sessão (nenhum artefato vaza); `cf app` com `last uploaded` = instante do deploy; conteúdo do app-host lido pelo plugin `html5` do cf (outputs no F-46 da E3b). A sessão de usuário fica na dívida como item de **máquina não executado nesta rodada**, com o comando pronto — não é juízo nem indisponibilidade de ambiente, e a norma não muda por isso |
| F-14 | 10 | Info | O `dist/` do executor (16:43) reproduz o do operador (16:04) byte a byte em 93 de 94 arquivos; o único diferente é `ctx-rules.zip`, contêiner com timestamps | Nenhum — reprodutibilidade do build; o zip difere por metadado, não por conteúdo | Nenhuma; registrado como medição do ciclo |
| F-15 | 11 | Info | `grep -rn "Diretiva 8" docs/process/ …` devolve **1**: a menção histórica do CHANGELOG `1.7.0` ("os pares arquivados que citam 'Diretiva 8' são história"), que a ETAPA 8 manda escrever | A validação contradizia a própria ETAPA 8 | Validação refinada para excluir o CHANGELOG; nenhuma sede viva cita a "Diretiva 8" como norma |
| F-16 | 11 | Info | `grep -rln "Juízo do operador"` não lista a E3c — ela escreve o termo em minúsculas, exatamente como a ETAPA 7.2 prescreve; e lista o PLAN deste par e `docs/work/README.md`, que ganhou a frase na F-11 | Expectativa sensível a caixa e cega às sedes novas | Validação refinada para `-i` e para a lista real |
| F-17 | 12 | Baixa | O PLAN mandou a frase da regra-mãe ("Quem builda e deploya é o agente…") só para o `ui5-frontend.md` do **template** (§4.9); o mesmo parágrafo do backend (`docs/standards/ui5-frontend.md:358`) ficou sem ela — o golden path à frente da origem | Sede do backend sem o apontamento para o §5.4 | Frase acrescentada no backend, idêntica à do template |
| F-05 | 0 | Info | O golden path **tem** `lint:docs` (`grep -c "lint:docs" package.json` → 1) — a ETAPA 9 o roda como validação, sem o ramo "se existir" | — | Nenhuma |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| | | *(a preencher durante a execução)* | | |
