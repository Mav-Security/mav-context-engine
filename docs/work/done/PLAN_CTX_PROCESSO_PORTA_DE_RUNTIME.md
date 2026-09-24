# PLAN — Uma porta de runtime para os dois repositórios: build, deploy e navegador são do agente; juízo é do operador, item a item; git fica fora do DoD

**TL;DR:** Hoje duas normas se contradizem sobre quem executa build e deploy — a do backend diz que é o agente e que isso "nunca é motivo de pendência"; a do shell diz que é o operador, por uma decisão de 2026-09-08 cuja razão ninguém registrou. Este PLAN escreve **uma** regra, com a razão, nas sedes dos dois repositórios, nas skills, no template e no golden path: build, deploy e prova em navegador são do agente, em ciclo build → prova → ajuste até fechar os requisitos; a ETAPA de runtime separa, item a item, o que a máquina prova do que só o olho do operador julga, e só o juízo espera confirmação; git é exclusivamente do operador e **nunca** vira etapa, dívida ou pendência. O resultado observável: nenhuma sede diz mais que build é do operador, o template gera o bloco de runtime com as duas listas, e a dívida de runtime da E3b é fechada pelo caminho novo, restando ao operador só os itens de juízo.
**Status:** Executado (2026-09-23)
**Dependências:** [ADR-0001](../../architecture/adr/ADR-0001-metodologia-plan-prompt-dt.md) (a metodologia PLAN → PROMPT → DT; a regra "git nunca é etapa" já vive lá e não muda). Nenhum PLAN anterior. **Irmão a criar:** `PLAN_CTX_FERRAMENTAL_NAVEGADOR` (Playwright no shell, sondas em `tools/`, login pela sessão autenticada) — referenciado, não contido.
**Escopo:** Docs de processo dos dois repositórios · Skills (`/run-prompt`, `/sessao-dev`) · Template de PROMPT · Dois PROMPTs em curso (E3b, E3c) · Golden path `mav-cap-template`. **Nenhum código de produto.**
**Arquivos afetados:**
- `docs/process/PROMPT_GUIDE.md` — §5.4 ganha o quarto degrau (navegador) e a separação "prova de máquina × juízo do operador"; §7 e §10.4 dizem que git não é porta nem pendência; §10.3 estende "não pedir deploy" ao shell
- `docs/process/DT_GUIDE.md` — §6.5: a dívida de runtime só nasce de item de juízo ou de ambiente indisponível, nunca de build/deploy; o ID leva o sufixo do PROMPT, nunca número nu
- `docs/process/templates/TEMPLATE_PROMPT.md` — bullet 7 do protocolo e o bloco `Runtime` com as duas listas
- `docs/process/CHANGELOG.md` + `TEMPLATE_VERSION` — entrada `1.7.0` com a razão; versão
- `.claude/skills/run-prompt/SKILL.md` — FASE 3 ganha o ciclo; FASE 4 deixa de esperar o operador para build/deploy
- `.claude/skills/sessao-dev/SKILL.md` — "O que NÃO faz" deixa de dizer que build é do operador; cita a sede certa
- `../mav-context-engine-shell/docs/new-app-guide.md` — §10 item 4, §11 item 3, §12 e "Fora do código": build e deploy passam ao agente; git fica; a seção passa a **apontar** para a norma do backend em vez de repeti-la
- `docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` (E3b, parcial) — Diretiva 9 e o bloqueador da `DT-VALIDATION-RUNTIME-PENDING-E3B-01` reescritos: é o piloto
- `docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md` (E3c, não iniciado) — bullet 7 do protocolo e a dívida prescrita na ETAPA 10
- `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` + `docs/debt/DIVIDAS_PENDENTES.md` — a entrada da `-E3B-01` reduzida ao juízo
- `../mav-cap-template/docs/process/{PROMPT_GUIDE,DT_GUIDE,CHANGELOG}.md`, `templates/TEMPLATE_PROMPT.md`, `.claude/skills/run-prompt/SKILL.md`, `TEMPLATE_VERSION` — retropropagação de `1.6.4` (pré-requisito) e `1.7.0`

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Build e deploy são do agente, nos dois repositórios** (decisão do operador, 2026-09-23). | Nenhuma sede pode dizer "build é do operador". Build que falha por bloqueio de plataforma (login, HANA parado, entitlement) é parada do §10.2, não pendência. |
| P2 | **O caminho normal de uma entrega é o ciclo** build → prova em navegador → ajustes → build… até fechar os requisitos. | A ETAPA de runtime é iterativa por natureza; o PROMPT declara o ciclo, não uma passagem única. A última volta é sempre contra o artefato **deployado**. |
| P3 | **Confirmação do operador só para o que é juízo** — estética, "beleza", UX — e **por item** da ETAPA de runtime, nunca por entrega. | Toda ETAPA de runtime lista dois blocos: *prova de máquina* (o agente executa e cola o output) e *juízo do operador* (o agente descreve o que o operador vai olhar). Entrega "de UX" continua tendo bloco de máquina. |
| P4 | **Git é exclusivamente do operador e nunca vira etapa, dívida ou pendência.** Palavras do operador: *"isso nunca deveria virar dívida, é independente do projeto e o operador sabe o status, necessidade de atualizar ou não o repositório"*. | Nenhuma porta do DoD, nenhuma `DT-VALIDATION-RUNTIME-PENDING` e nenhuma nota de "parcial" pode citar commit, push, PR ou merge como o que falta. O arquivamento do par não espera git. |
| P5 | **O ferramental de navegador é PLAN irmão**, não parte deste. | Este PLAN escreve a norma e a cláusula de transição; `PLAN_CTX_FERRAMENTAL_NAVEGADOR` entrega Playwright, sondas em `tools/` e login. Até ele fechar, o quarto degrau é cumprido pelo terceiro mais os itens de juízo (§3.5). |
| P6 | **É norma de processo, não ADR.** | A decisão vive em `PROMPT_GUIDE`/`DT_GUIDE`/guia do shell, com a razão no `CHANGELOG` do processo — como as entradas `1.6.x`. Nada de banco, topologia ou contrato duradouro de serviço muda. |
| P7 | **A E3b é o piloto.** | A `DT-VALIDATION-RUNTIME-PENDING-E3B-01` é fechada pelo agente pelo caminho novo, e o que sobra ao operador são só os itens de juízo do roteiro U1–U8. É a prova de que a norma funciona antes de ela ser retropropagada. |
| P8 | **PROMPTs arquivados não são reescritos.** | Os pares em `done/` que citam a "Diretiva 8" e "build do operador" são história; o CHANGELOG diz que a regra mudou e a partir de quando. Só os dois PROMPTs **em curso** (E3b, E3c) são corrigidos. |

### 0.1 Correção de premissa herdada

**"`docs/new-app-guide.md` §10.4" — não existe.** Três documentos citam essa subseção como a sede da regra do operador: o PROMPT da E3b (`docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md:26` e `:476`), a skill `/sessao-dev` (`.claude/skills/sessao-dev/SKILL.md:61`) e o próprio guia (`../mav-context-engine-shell/docs/new-app-guide.md:218`). A §10 do guia é uma lista numerada sem subseções: `grep -n "^### 10\." ../mav-context-engine-shell/docs/new-app-guide.md` → **0 linhas**. A regra está no **item 4** da lista (`:193`). A substância confere; a âncora não. Este PLAN corrige as três citações e, ao mover a sede da regra para o backend, faz a âncora do shell deixar de ser necessária.

**"Diretiva 8" — citada como norma, sem sede.** Os PROMPTs do shell arquivados invocam "Diretiva 8" como se fosse numerada numa lista canônica (`../mav-context-engine-shell/docs/work/done/PROMPT_CTX_ONBOARDING_EDICAO_FONTES.md:22` e `:37`). Não existe lista que a defina: `grep -rn "Diretiva 8" docs/process/` → **0**. Ela só existe reproduzida nos cabeçalhos, a partir da decisão de 2026-09-08. Este PLAN não a numera nem a recria: a regra que ela carregava é a que sai.

---

## 1. Contexto

### 1.1 Estado atual

**Duas sedes, duas leis, contradição literal.**

A norma do backend diz que deploy é do agente, três vezes:

- `docs/process/PROMPT_GUIDE.md:525` (§10.3, "NÃO PARE PARA"): *"**Pedir deploy ao operador** — validação runtime exigindo buildar/deployar (`mbt build`, `cf deploy`): o agente executa o deploy e valida; parada só se o próprio deploy falhar por bloqueio externo"*.
- `docs/process/PROMPT_GUIDE.md:535` (§10.4, Porta 3): *"deploy necessário para observar (`mbt build`/`cf deploy`) é executado pelo agente, nunca motivo de pendência"*.
- `docs/process/templates/TEMPLATE_PROMPT.md:41` (bullet 7 do protocolo): *"**Deploy não é parada** — validação runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador"*.

A norma do shell diz o oposto, quatro vezes:

- `../mav-context-engine-shell/docs/new-app-guide.md:193` (§10 item 4): *"**Build e git são do operador neste repositório.** O agente edita, valida com guards e table-tests, e entrega; `mbt build`/`ui5 build`/commit/push são atos do operador. A porta de runtime de uma entrega vira `DT-VALIDATION-RUNTIME-PENDING`"*.
- `:206` (§11 item 3): *"**Execução** — sem build/git; guards verdes vs baseline; `DT-VALIDATION-RUNTIME-PENDING-NN` para o que só o operador vê em tela"*.
- `:218` (§12): `npm run build    # … (ato do operador neste repositório, §10)`.
- `:234` ("Fora do código"): *"E o que vem **antes** do deploy também é do operador: `npm run build` (com o `check-dist` como pós-condição) e o commit"*.

E a norma transversal de UI5 do backend concorda com o agente: `docs/standards/ui5-frontend.md:358` (§8, regra-mãe): *"Editar `webapp/` exige rebuild do `dist/` da app para ter efeito. Um 'fix' aplicado só no fonte, sem rebuild + redeploy do módulo, é um fix inerte"*; e `docs/process/PLAN_GUIDE.md` §4.7: *"se os apps do shell são servidos de artefato buildado (`dist/`), a entrega inclui o rebuild"*.

**A skill de sessão autenticada herdou a lei do shell.** `.claude/skills/sessao-dev/SKILL.md:61`: *"Não executa `cf login`, `npm run build` nem `cf deploy` — no shell, build e deploy são atos do operador (`new-app-guide.md` §10.4)"*. E a `/run-prompt` (`.claude/skills/run-prompt/SKILL.md:33`) manda abrir a dívida *"sem ambiente para a validação runtime"*, sem distinguir ambiente indisponível de "é do operador".

**Os três degraus de hoje param antes da renderização.** `docs/process/PROMPT_GUIDE.md:224-228` nomeia bancada com dublês, sonda no contêiner e sessão autenticada; `:232` fecha: *"**O que a sessão NÃO fecha:** renderização. Nenhum pixel é pintado, e dizer o contrário é falso. A `DT-VALIDATION-RUNTIME-PENDING` de frontend **reduz** de 'roteiro inteiro' para 'confirmação visual', e o par segue sem arquivar até o operador confirmar"*. Não há degrau de navegador, e "confirmação visual" engloba comportamento verificável e gosto na mesma frase.

**A dívida de runtime tem ID que se recicla.** `docs/process/DT_GUIDE.md:213` pede *"o próximo NÚMERO LIVRE, nunca '01'"* e `:222` dá o grep; ainda assim `-01` nomeia três dívidas distintas e `-03` duas, e o próprio guia registra a série reciclada. Os sufixos por PROMPT que já apareceram (`-E3A-01`, `-E3B-01`, `-E3C-01`) são a forma que não colide.

**Os dois PROMPTs em curso carregam a lei velha.** E3b: `docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md:26` (Diretiva 9: *"Build e deploy do shell são do operador"*) e `:476` (bloqueador da `-E3B-01`). E3c: `docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md:45` (*"o build do shell é do operador"*) e `:324` (prescreve `-E3C-01` com os comandos do operador).

**O golden path está atrás.** `../mav-cap-template/TEMPLATE_VERSION` = `1.5.1 (2026-09-12)`; o backend está em `1.6.4`. O `PROMPT_GUIDE` do template já traz a regra do agente (`:488`, `:498`) e **não** traz a sessão autenticada (`grep -c "Sessão autenticada" ../mav-cap-template/docs/process/PROMPT_GUIDE.md` → 0) nem a skill `/sessao-dev` (`ls ../mav-cap-template/.claude/skills/` não a lista). O quarto degrau não pode ser retropropagado sem o terceiro.

**Origem datada do corte.** A decisão está reproduzida em `../mav-context-engine-shell/docs/work/done/PROMPT_CTX_ONBOARDING_EDICAO_FONTES.md:22`: *"Build e git são do operador NESTE repositório (decisão do operador, 2026-09-08: sem `mbt build`/`ui5 build`/commit pelo agente)"*. A razão não está em lugar nenhum — nem no CHANGELOG do processo, nem em ADR, nem no guia.

### 1.2 Problema

**O custo do corte foi medido em 2026-09-23** (levantamento sobre `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` e os pares arquivados do shell):

| Medição | Valor |
|---|---|
| Fechamentos de porta de runtime do shell desde 2026-09-08 | 7 |
| Desses, com ressalva escrita de evidência não colada | 2 |
| Desses, nunca confirmado e encerrado por superação | 1 |
| Defeitos Altos que o Chromium achou na era anterior e a suíte não via (`docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md:268`) | 3 |
| Defeito da E3a achado só na sessão autenticada, depois de suíte verde e roteiro conferido (`RESOLVIDA` §56) | 1 |
| Identificadores de dívida de runtime que nomeiam mais de uma dívida | 2 (`-01` ×3, `-03` ×2) |

Quanto mais longe do navegador, mais defeito sobrevive. E o ciclo que este PLAN escreve **já existiu e já foi do agente** — o registro de 2026-08-19 (`docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md:268`) diz, literalmente: *"subiu-se um Chromium headless (Playwright) com sessão real de usuário e varreram-se os 7 apps, em **3 rodadas de correção + build + deploy**. A varredura achou **3 defeitos Altos que nenhum teste em node pegaria** — e um deles derrubava uma premissa do PLAN."* Não é desenho novo: é o caminho que funcionou, tirado do agente vinte dias depois sem razão escrita.

A regra que o tirou juntou, numa frase só, duas coisas de natureza diferente: **build/deploy** (reproduzível, verificável, parte da entrega) e **git** (decisão de gestão do repositório, do operador, independente da entrega). Desamarrar as duas é o que permite devolver a primeira ao agente sem tocar na segunda.

**Por que agora:** a E3b está parada exatamente nessa porta, com 266 casos de bancada verdes e nenhum byte servido a um navegador; a E3c, não iniciada, já prescreve a mesma pendência; e a credencial de DEV está disponível. Cada entrega do shell que fechar antes desta norma repete o custo medido.

### 1.3 Objetivo (verificável)

- `grep -rn "são do operador\|é do operador\|ato do operador\|atos do operador" ../mav-context-engine-shell/docs/new-app-guide.md` → **0 linhas** que mencionem `build`, `mbt`, `ui5 build` ou `deploy`; as que mencionam commit/push/PR/merge continuam.
- `grep -c "§10.4" .claude/skills/sessao-dev/SKILL.md` → **0**; `grep -c "Navegador" docs/process/PROMPT_GUIDE.md` → **≥ 2** (a linha do quarto degrau e a cláusula de transição).
- `grep -n "juízo" docs/process/PROMPT_GUIDE.md docs/process/templates/TEMPLATE_PROMPT.md .claude/skills/run-prompt/SKILL.md` → **≥ 1 em cada**.
- `grep -n "nunca vira dívida\|nunca é dívida" docs/process/DT_GUIDE.md docs/process/PROMPT_GUIDE.md` → **≥ 1 em cada**.
- `head -1 TEMPLATE_VERSION` começa com `1.7.0`; `grep -c "^## 1.7.0" docs/process/CHANGELOG.md` → **1**; `head -1 ../mav-cap-template/TEMPLATE_VERSION` começa com `1.7.0`.
- `grep -c "DT-VALIDATION-RUNTIME-PENDING-E3C-01" docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md` → **0** (a E3c deixa de prescrever a pendência; a ETAPA 10 dela passa a prescrever o ciclo).
- `docs/debt/DIVIDAS_PENDENTES.md`: a linha de `DT-VALIDATION-RUNTIME-PENDING-E3B-01` cita **só** itens de juízo, com o que o operador olha em cada um; `npm run lint:docs` → exit 0 nos dois repositórios que o têm.

---

## 2. Modelo de dados

**Sem schema change.** O PLAN não toca `db/`, `srv/` nem `apps/`.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| Regra "deploy é do agente" | **Existente** | `docs/process/PROMPT_GUIDE.md:525`, `:535`; `docs/process/templates/TEMPLATE_PROMPT.md:41` |
| Regra "build é do operador" (shell) | **Existente — a remover** | `../mav-context-engine-shell/docs/new-app-guide.md:193`, `:206`, `:218`, `:234` |
| Tabela dos degraus de runtime | **Existente — a estender** | `docs/process/PROMPT_GUIDE.md:224-228` |
| Cláusula "o que a sessão NÃO fecha" | **Existente — a reescrever** | `docs/process/PROMPT_GUIDE.md:232` |
| Formato da `DT-VALIDATION-RUNTIME-PENDING` | **Existente — a estender** | `docs/process/DT_GUIDE.md:208-226` |
| Bloco `Runtime` do template de PROMPT | **Existente — a estender** | `docs/process/templates/TEMPLATE_PROMPT.md:112-119` |
| Regra "git nunca é etapa" | **Existente — inalterada, ganha o corolário "nunca é dívida"** | `AGENTS.md:16`; `docs/process/PROMPT_GUIDE.md:174`, `:434`, `:537`; `docs/process/PLAN_GUIDE.md` §5.4 |
| Skill `/sessao-dev` no golden path | **NOVA (criada neste PLAN)** — cópia da do backend, na retropropagação de `1.6.4` | `../mav-cap-template/.claude/skills/sessao-dev/SKILL.md` |
| Entrada `1.7.0` do CHANGELOG | **NOVA (criada neste PLAN)** | `docs/process/CHANGELOG.md` (topo) e `../mav-cap-template/docs/process/CHANGELOG.md` |
| `PLAN_CTX_FERRAMENTAL_NAVEGADOR` | **PENDENTE — PLAN irmão, a criar depois deste** | `docs/work/` |

---

## 3. Arquitetura — decisões

### 3.1 Decisão central — a regra tem UMA sede, e o guia do shell aponta para ela

A contradição nasceu de duas sedes redigidas em separado. A correção que só reescrevesse as duas para dizerem a mesma coisa nasceria com o mesmo defeito: a próxima mudança alcança uma e não a outra.

| Critério | **A — sede única no backend, guia do shell referencia** | B — mesma frase nas duas sedes | C — cada repositório com a sua regra |
|---|---|---|---|
| Drift futuro | Impossível por construção: há um texto só | Certo: foi assim que a contradição nasceu | É a contradição de hoje |
| Onde o executor lê | `PROMPT_GUIDE` §5.4/§10, que ele já lê para todo PROMPT | Dois lugares, e o PROMPT decide qual vale | Depende do repositório-alvo, decidido caso a caso por "Diretiva 8" |
| O que o guia do shell conserva | O que é **específico** do shell: `mbt` global, `check-dist` como pós-condição, capturar o exit antes do pipe, `.mtar` velho que deploya código velho | Tudo, duplicado | Tudo, contraditório |

**Opção B rejeitada:** duplicar texto normativo é o mecanismo que produziu o problema.
**Opção C rejeitada:** é o estado atual, medido como defeituoso em §1.2.
**Opção A escolhida:** `docs/process/PROMPT_GUIDE.md` §5.4 é a sede de **quem executa o quê** na porta de runtime, nos dois repositórios. O guia do shell mantém só as armadilhas de ambiente do build (§12 e README) e passa a dizer, no item 4 da §10: *"Build, deploy e prova em navegador são do agente, como em todo repositório do produto — a regra é a do `PROMPT_GUIDE` §5.4. Git é do operador."* Invariante que protege: o item da §1.3 que exige zero menção a build como ato do operador no guia do shell.

### 3.2 Juízo por item, nunca por entrega

| Critério | **A — dois blocos por ETAPA de runtime** | B — marca "entrega visual" no cabeçalho do PROMPT |
|---|---|---|
| O que o operador recebe | Uma lista curta do que olhar, com o que era antes e o que tem de aparecer | "Confirme a entrega" — e volta a ser a palavra dele sobre tudo |
| O que a máquina prova numa entrega de UX | O botão existe, o clique dispara uma requisição, a lista tem N linhas, o texto é X | Nada: a marca suspende a prova de máquina da entrega inteira |
| Risco de abuso | Baixo: item de juízo tem de nomear **o que se olha**; ETAPA sem nenhum item de máquina é reprovada em revisão | Alto: toda entrega vira "visual" para escapar do ciclo |

**Opção B rejeitada:** reabre a porta pela qual o custo do §1.2 entrou.
**Opção A escolhida:** o bloco `Runtime` do template passa a ter duas listas — **Prova de máquina** (comando + output colado, executados pelo agente, em ciclo) e **Juízo do operador** (item, onde olhar, o que tem de aparecer, o que era antes). A `DT-VALIDATION-RUNTIME-PENDING` só pode carregar itens da segunda lista, ou ambiente genuinamente indisponível. Invariante: `check-prompt-validacoes` reprova ETAPA de runtime cujo bloco de juízo exista sem bloco de máquina (regra nova da guarda, §4.2).

### 3.3 Git fora do DoD — o corolário que faltava

A regra "git nunca é etapa" já existe (`AGENTS.md:16`, ADR-0001, `PROMPT_GUIDE.md:174`/`:434`/`:537`, `PLAN_GUIDE.md` §5.4). O que faltava é o corolário sobre **pendência**: uma nota de "parcial" ou uma dívida que diga "falta o operador commitar" transforma um ato de gestão do repositório em porta da entrega. Passa a estar escrito, no §7 do `PROMPT_GUIDE` e no §6.5 do `DT_GUIDE`: **git não é porta, não é dívida, não é pendência de arquivamento; o par vai para `done/` com as três portas atravessadas, com ou sem commit.** É o que desamarra a frase de 2026-09-08.

### 3.4 O quarto degrau — navegador — e o que ele prova

A tabela do `PROMPT_GUIDE.md:224-228` ganha a quarta linha:

| Degrau | O que exercita | O que ainda não prova |
|---|---|---|
| Bancada com dublês | O código do working tree | Que o deployado é esse código; que o servidor concorda |
| Sonda no contêiner | O servidor deployado, autenticação simulada | Autorização real; o artefato servido; o caminho do usuário |
| Sessão autenticada | Rota pública, token real, artefato baixado de `dist/` | Renderização |
| **Navegador** | **Renderização e comportamento**: a página abre sem exceção, o controle existe, o clique dispara a requisição certa, o texto é o esperado, a rede mostra **uma** requisição | **Gosto**: se ficou legível, bonito, no lugar certo |

A cláusula de `:232` é reescrita: *"O que o navegador NÃO fecha: juízo. Legibilidade, harmonia e adequação são do olho do operador, e é para isso — e só para isso — que a `DT-VALIDATION-RUNTIME-PENDING` de frontend existe."*

**A sonda é roteiro escrito, não varredura.** A auditoria de 2026-09-06 deixou a medição (`../mav-context-engine-shell/docs/AUDITORIA_FRONTEND_2026-09-06.md:5`): a varredura genérica deu zero achados em cinco dos nove apps, e todos os doze achados críticos vieram de sondas escritas à mão. A norma exige que o roteiro da ETAPA de runtime (o formato U1–U8 da E3b, M1–M6 da E3c) seja o que a sonda executa, passo a passo, e que a sonda viva em `tools/` do shell com self-test, piso e mutação — como a bancada. O **como** é do PLAN irmão.

### 3.5 Contra o que cada volta do ciclo roda — e a cláusula de transição

**Última volta sempre contra o deployado.** A auditoria achou defeitos que só existiam no bundle deployado (`Component-preload.js`), e o README do shell (`:49`) registra o modo falho: build que falha deixa o `.mtar` anterior no disco, pronto para um `cf deploy` verde publicar código velho. Por isso a norma fixa: as voltas intermediárias podem rodar contra `dist/` servido localmente **quando o ferramental o permitir**; a volta que fecha a ETAPA roda contra o artefato deployado, com `check-dist` verde **antes** do deploy e o exit do build capturado antes de qualquer pipe.

**Cláusula de transição, com gatilho.** Enquanto `../mav-context-engine-shell/tools/navegador/` não existir (entregável do PLAN irmão), o quarto degrau é cumprido assim: o agente builda, deploya e sobe até o terceiro degrau; os itens de **comportamento** que o navegador provaria entram na dívida **junto** dos itens de juízo, marcados `aguarda degrau 4`; o operador confirma os dois tipos. Quando o PLAN irmão for arquivado, a cláusula sai da norma no mesmo ato, e os itens `aguarda degrau 4` de dívidas ainda abertas passam ao agente. Gatilho conferível: `ls ../mav-context-engine-shell/tools/navegador/` responder.

### 3.6 O ID da dívida de runtime leva o sufixo do PROMPT

O `DT_GUIDE.md:213` já proíbe reciclar, e a série reciclou mesmo assim, porque "próximo número livre" exige medir quatro registries antes de escolher. Os IDs com sufixo (`-E3A-01`, `-E3B-01`) não colidiram. Passa a valer: `DT-VALIDATION-RUNTIME-PENDING-<SUFIXO_DO_PROMPT>-<NN>`, com `<NN>` local ao PROMPT. Invariante: o grep de `:222` passa a acusar qualquer ID sem sufixo criado depois de `1.7.0`.

### 3.7 Retropropagação ao golden path: a linhagem da porta de runtime inteira, e só ela

O template está em `1.5.1`; o backend em `1.6.4`, com quatro entradas de retropropagação pendentes (`1.6.0`, `1.6.1`, `1.6.3`, `1.6.4`, segundo `TEMPLATE_VERSION`). Retropropagar `1.7.0` sozinha é incoerente: o quarto degrau referencia o terceiro, que o template não tem. Retropropagar tudo é escopo de outro PLAN.

**Decisão:** este PLAN leva ao template **`1.6.4` e `1.7.0`** — a linhagem da porta de runtime — e deixa `1.6.0`, `1.6.1` e `1.6.3` (revisão e finding crítico) como estão, já registradas como pendentes em `TEMPLATE_VERSION`. O template salta de `1.5.1` para `1.7.0` com o CHANGELOG dizendo exatamente o que entrou e o que continua pendente.

### 3.8 Número da versão: `1.7.0`

As entradas `1.6.x` acrescentaram degraus e regras sem mudar quem faz o quê. Esta muda a atribuição de responsabilidade e a forma do bloco de runtime em todo PROMPT novo: é mudança de menor, não de patch.

### 3.9 Tabela de corrida

Não se aplica: nenhum caminho de código novo alcança linhas de caminho existente. A mudança é de norma.

### 3.10 Diagrama — o ciclo que a norma descreve

```
 ETAPA de runtime (PROMPT)
 ┌──────────────────────────────────────────────────────────────────────┐
 │ Prova de máquina (agente)                 Juízo do operador          │
 │                                           (só o que é gosto)         │
 │  build ──► check-dist ──► deploy                                     │
 │    ▲                        │              U3 "o construtor ficou    │
 │    │                        ▼                  legível?"             │
 │  ajustes ◄── falhou ◄── sonda em navegador  U5 "a barra de modo está │
 │                             │                  no lugar certo?"      │
 │                        passou                                        │
 │                             │              ──► DT-…-<PROMPT>-01      │
 │                             ▼                  (só estes itens)      │
 │                    output colado no PROMPT                           │
 └──────────────────────────────────────────────────────────────────────┘
                     git: fora da caixa, do operador, nunca dívida
```

---

## 4. Implementação

### 4.1 `docs/process/PROMPT_GUIDE.md`

**§5.4 — tabela dos degraus (`:224-228`) e cláusula de fecho (`:232`).**

```markdown
// ANTES (:228, :232)
| **Sessão autenticada** | Rota pública, token real, autorização real, **artefato baixado de `dist/`** | **Renderização** |

**O que a sessão NÃO fecha:** renderização. Nenhum pixel é pintado, e dizer o contrário é falso. A `DT-VALIDATION-RUNTIME-PENDING` de frontend **reduz** de "roteiro inteiro" para "confirmação visual", e o par segue sem arquivar até o operador confirmar (§7).

// DEPOIS
| Sessão autenticada | Rota pública, token real, autorização real, **artefato baixado de `dist/`** | Renderização |
| **Navegador** | **Renderização e comportamento**: a página abre sem exceção, o controle existe, o clique dispara a requisição certa, o texto é o esperado, a rede mostra o que a entrega afirma | **Juízo**: legibilidade, harmonia, adequação |

**Quem executa: o agente, em ciclo.** Build, deploy e a sonda em navegador são do agente, nos dois repositórios, em ciclo build → prova → ajuste até a ETAPA fechar. A última volta roda contra o artefato deployado. Build que falha por bloqueio de plataforma (login, instância parada, entitlement) é parada do §10.2, nunca pendência. **Git não entra:** commit, push, PR e merge são do operador e não são porta, dívida nem pendência (§7).

**O que o navegador NÃO fecha: juízo.** Se ficou legível, bonito, no lugar certo é do olho do operador. Por isso toda ETAPA de runtime traz DOIS blocos: **Prova de máquina** (comando + output, executados pelo agente) e **Juízo do operador** (item, onde olhar, o que tem de aparecer, o que era antes). A `DT-VALIDATION-RUNTIME-PENDING` só carrega itens do segundo bloco — ou ambiente genuinamente indisponível — e o par segue sem arquivar até o operador confirmar esses itens (§7). ETAPA com bloco de juízo e sem bloco de máquina é reprovada em revisão: entrega de UX ainda tem botão que existe e clique que dispara.

**Transição, até o ferramental de navegador existir** (`../mav-context-engine-shell/tools/navegador/`, entregável de `PLAN_CTX_FERRAMENTAL_NAVEGADOR`): o agente sobe até a sessão autenticada; os itens de comportamento que o navegador provaria entram na dívida marcados `aguarda degrau 4`, ao lado dos de juízo. Esta cláusula sai da norma no arquivamento daquele PLAN.
```

**§7 — tabela das portas (`:373`) e bloqueador (`:377`).** A linha da Porta 3 passa a dizer *"nenhuma `DT-VALIDATION-RUNTIME-PENDING` ativa com item de máquina"*; o bloqueador ganha a frase: *"O arquivamento não espera git: commit, push e PR são do operador, fora do DoD, e nunca aparecem em nota de 'parcial' nem em dívida."*

**§10.3 (`:525`).** O bullet "Pedir deploy ao operador" ganha *"— nos dois repositórios, shell incluído; a sonda em navegador também é do agente"*.

**§10.4 (`:535`, `:537`).** Item 4: *"deploy e sonda em navegador necessários para observar são executados pelo agente"*. Item 6 mantém-se e ganha *"e git nunca é o que falta para arquivar"*.

### 4.2 `docs/process/DT_GUIDE.md` §6.5 (`:208-226`)

```markdown
// ANTES (:210, :213)
Quando uma entrega passa nas duas primeiras portas do DoD mas a validação em runtime não pôde ser executada, abre-se uma DT com este formato …
- **ID:** DT-VALIDATION-RUNTIME-PENDING-<NN>   ← o próximo NÚMERO LIVRE, nunca "01"

// DEPOIS
Quando uma entrega passa nas duas primeiras portas do DoD e sobra, na terceira, **item de juízo do operador** (PROMPT_GUIDE §5.4) ou **ambiente genuinamente indisponível**, abre-se uma DT com este formato … **Build, deploy e sonda em navegador não geram esta DT:** são do agente. **Git nunca gera DT nenhuma:** é do operador e fica fora do DoD.
- **ID:** DT-VALIDATION-RUNTIME-PENDING-<SUFIXO_DO_PROMPT>-<NN>   ← o sufixo do par, e o número local a ele
- **Itens:** cada item de juízo com: onde olhar · o que tem de aparecer · o que era antes; item `aguarda degrau 4` só enquanto a transição do §5.4 valer
```

O parágrafo de `:216-226` sobre reciclagem fica, com a frase final: *"Com o sufixo do PROMPT no ID, a colisão deixa de ser possível por construção; o grep acima passa a acusar ID sem sufixo."*

### 4.3 `docs/process/templates/TEMPLATE_PROMPT.md`

**Bullet 7 do protocolo (`:41`)** — depois: *"**Deploy não é parada, nem no shell** — build, `mbt build`, `cf deploy` e a sonda em navegador são do agente, em ciclo até a ETAPA fechar. Bloqueio de plataforma → parada do §10.2. Item de juízo do operador ou ambiente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<SUFIXO>-<NN>`, só com esses itens. Git nunca aparece como pendência."*

**Bloco `Runtime` (`:112-119`)** — depois:

```markdown
**Runtime** (pelo menos 1 ETAPA do PROMPT deve declarar; os dois blocos, sempre):

*Prova de máquina — o agente executa, em ciclo, e cola o output:*
- [ ] `<build>` → exit 0; `<check pós-build>` → OK
- [ ] `<deploy>` → `<linha final esperada>`
- [ ] `<sonda em navegador ou sessão autenticada>` → `<output concreto>`

*Juízo do operador — só o que é gosto; cada item diz onde olhar, o que tem de aparecer e o que era antes:*
- [ ] `<tela>`: `<o que aparece>` (antes: `<o que era>`)

> Sem item de juízo? Apague o segundo bloco. Sem item de máquina? A ETAPA está errada: entrega de UX ainda tem controle que existe e clique que dispara.
> Etapa sem efeito observável: `**Runtime:** n/a (only static) — <1 frase>`.
```

**`:175`** — *"Comando impossível no ambiente do executor"* mantém; acrescenta *"(bloqueio de plataforma é parada, não pendência)"*.

### 4.4 `docs/process/CHANGELOG.md` e `TEMPLATE_VERSION`

Entrada `## 1.7.0 (AAAA-MM-DD)` no topo, com: o que muda (P1–P4), **a razão medida** (a tabela do §1.2), a origem do corte de 2026-09-08 e o fato de a razão dele não ter sido registrada, a cláusula de transição e seu gatilho, e a nota de que os pares arquivados que citam "Diretiva 8" são história. `TEMPLATE_VERSION` passa a `1.7.0 (AAAA-MM-DD)` com a linhagem atualizada.

### 4.5 `.claude/skills/run-prompt/SKILL.md`

**FASE 3, itens 6 e 7 (`:33-34`)** — depois:

```markdown
6. **Porta de runtime em ciclo:** buildar, deployar e provar são atos do executor, nos dois repositórios — build → prova → ajuste até a ETAPA fechar, última volta contra o deployado. Bloqueio de plataforma (login, instância parada, entitlement) → PARE (§10.2). Só item de **juízo do operador** ou ambiente genuinamente indisponível vira `DT-VALIDATION-RUNTIME-PENDING-<SUFIXO>-<NN>`, com os itens nomeados (DT_GUIDE §6.5). Git nunca é pendência.
7. **Com credencial de usuário temporário de DEV na conversa**, invocar `/sessao-dev` e exercitar o artefato deployado, sem perguntar. Com `tools/navegador/` no shell, rodar a sonda do roteiro da ETAPA; sem ele, vale a cláusula de transição do PROMPT_GUIDE §5.4.
```

**FASE 4, item 3 (`:40`)** — a nota de "parcial" passa a citar só itens de juízo (ou `aguarda degrau 4`); **"O que esta skill NÃO faz" (`:51`)** mantém git e ganha: *"Não deixa build, deploy ou sonda para o operador."*

### 4.6 `.claude/skills/sessao-dev/SKILL.md`

**`:61`** — antes: *"Não executa `cf login`, `npm run build` nem `cf deploy` — no shell, build e deploy são atos do operador (`new-app-guide.md` §10.4)."* Depois: *"Não executa `cf login` — é ato do operador. Não executa `npm run build` nem `cf deploy` porque eles são passo da `/run-prompt` (FASE 3, item 6), que a invoca depois de deployar; esta skill exercita o que já está no ar."* **`:57` e `:64`** ganham *"o juízo continua sem prova; o comportamento passa ao degrau de navegador quando ele existir"*.

### 4.7 `../mav-context-engine-shell/docs/new-app-guide.md`

**§10 item 4 (`:193`)** — depois: *"**Build, deploy e prova em navegador são do agente, como em todo repositório do produto** — a regra, o ciclo e os degraus são os do `mav-context-engine/docs/process/PROMPT_GUIDE.md` §5.4. **Git é do operador** e fica fora do DoD. O que é específico daqui: `mbt` global (§12), `check-dist` verde **antes** do deploy, e o exit do build capturado antes de qualquer pipe (README) — um `.mtar` velho deploya código velho com `cf deploy` verde."*

**§11 item 3 (`:206`)** — *"**Execução** — sem git; build, deploy e sonda em ciclo até fechar; guards verdes vs baseline; `DT-VALIDATION-RUNTIME-PENDING-<SUFIXO>-<NN>` só para o juízo do operador."*

**§12 (`:218`)** — o comentário `(ato do operador neste repositório, §10)` sai. **"Fora do código" (`:230-234`)** — o parágrafo de `:234` passa a: *"O que vem antes do deploy — `npm run build` com o `check-dist` como pós-condição — é do agente. O commit é do operador, e não é pré-condição de nada aqui."*

### 4.8 Os dois PROMPTs em curso

**E3b (`docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md`)** — Diretiva 9 (`:26`) reescrita: build, deploy e sessão autenticada são do executor; a nota de status e o bloqueador da `-E3B-01` (`:476`) reescritos para a forma nova: bloco de máquina executado pelo agente (build exit 0, `check-dist` OK, deploy, sessão autenticada com os oito artefatos conferidos, e `aguarda degrau 4` nos itens de comportamento de U1–U8); bloco de juízo com **dois** itens: U1 "o construtor indentado ficou legível" e U4 "a barra de modo está no lugar certo". A entrada em `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` §34 e a linha em `DIVIDAS_PENDENTES.md` reduzidas a isso.

**E3c (`docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md`)** — bullet 7 (`:45`) passa ao texto do §4.3; a ETAPA 10 (`:324`, `:391`) deixa de prescrever `-E3C-01` e passa a prescrever o ciclo, com o roteiro M1–M6 dividido nos dois blocos.

### 4.9 Golden path `../mav-cap-template`

Na ordem: (1) retropropagar `1.6.4` — §5.4 da sessão autenticada no `PROMPT_GUIDE`, a skill `/sessao-dev` copiada, o passo na `/run-prompt`, a entrada do CHANGELOG; (2) aplicar `1.7.0` — os mesmos antes/depois de §4.1–§4.5 sobre os espelhos; (3) `TEMPLATE_VERSION` = `1.7.0`, com a nota de que `1.6.0`, `1.6.1` e `1.6.3` seguem pendentes. O template não tem guia de shell; a regra de quem executa fica só no `PROMPT_GUIDE`, e o `docs/standards/ui5-frontend.md` §8 do template ganha uma frase apontando para ela.

---

## 5. Testes

Sem código, a prova é grep + lint + a execução-piloto.

### 5.1 Cenários

| # | Cenário | Setup | Request | Esperado |
|---|---|---|---|---|
| TC-PR-1 | Sede única: o guia do shell não atribui build ao operador | edições de §4.7 | `grep -nE "operador" ../mav-context-engine-shell/docs/new-app-guide.md \| grep -iE "build\|mbt\|deploy"` | 0 linhas |
| TC-PR-2 | Git segue do operador em todas as sedes | — | `grep -c "do operador" ../mav-context-engine-shell/docs/new-app-guide.md`; `grep -n "Git: nada executado" docs/process/PROMPT_GUIDE.md` | ≥ 2; 1 linha |
| TC-PR-3 | Quarto degrau escrito | §4.1 | `grep -n "Navegador" docs/process/PROMPT_GUIDE.md` | ≥ 2 (tabela + transição) |
| TC-PR-4 | Dois blocos no template | §4.3 | `grep -n "Prova de máquina\|Juízo do operador" docs/process/templates/TEMPLATE_PROMPT.md` | 2 linhas |
| TC-PR-5 | Guarda: ETAPA com juízo sem máquina é reprovada | mutação num PROMPT de fixture | `node scripts/check-prompt-validacoes.js --prompt <fixture>` | exit 1 nomeando a ETAPA; com o bloco de máquina, exit 0 |
| TC-PR-6 | Git nunca vira dívida — escrito nas duas sedes | §4.1, §4.2 | `grep -n "nunca" docs/process/DT_GUIDE.md docs/process/PROMPT_GUIDE.md \| grep -i "git"` | ≥ 1 em cada arquivo |
| TC-PR-7 | ID com sufixo | §4.2 | `grep -n "SUFIXO_DO_PROMPT" docs/process/DT_GUIDE.md` | ≥ 1 |
| TC-PR-8 | Âncora morta corrigida | §0.1 | `grep -c "§10.4" .claude/skills/sessao-dev/SKILL.md docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` | 0 e 0 |
| TC-PR-9 | E3c deixa de prescrever a pendência | §4.8 | `grep -c "DT-VALIDATION-RUNTIME-PENDING-E3C-01" docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md` | 0 |
| TC-PR-10 | Versão e CHANGELOG nos dois lados | §4.4, §4.9 | `head -c 5 TEMPLATE_VERSION ../mav-cap-template/TEMPLATE_VERSION`; `grep -c "^## 1.7.0" docs/process/CHANGELOG.md ../mav-cap-template/docs/process/CHANGELOG.md` | `1.7.0` nos dois; 1 e 1 |
| TC-PR-11 | Retrocompat: pares arquivados intocados | hash antes/depois | `sha256` de `docs/work/done/*.md` e `../mav-context-engine-shell/docs/work/done/*.md` | idênticos |
| TC-PR-12 | Lints de docs | — | `npm run lint:docs` (backend); `npm run lint:docs` no template se existir | exit 0 |
| TC-PR-13 | Piloto: a `-E3B-01` reduzida ao juízo | §4.8 + execução | linha da DT em `docs/debt/DIVIDAS_PENDENTES.md` | cita só U1 e U4 (juízo) e os itens `aguarda degrau 4`; nenhum comando de build/deploy |

### 5.2 Cadeia de observação — o piloto na E3b

Sem persistência: nenhum elo em SQL. A cadeia vai até a confirmação do operador, que é o efeito visível.

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Build do shell pelo agente | `npm run build > build.log 2>&1; RC=$?` → `0`; `tail -1 build.log` contém `[check-dist] OK — cadeia webapp/ → dist/ → .mtar em ordem` | `check-mbt` acusa `mbt` sob caminho acentuado → instalar o global (README §Build) |
| 2 | Deploy pelo agente | `cf deploy mta_archives/mav-ctx-shell_1.0.0.mtar` → `Process finished`, exit 0; `cf apps` mostra `mav-ctx-shell started` com instante > início | `cf apps` sem resposta → PARE: login é do operador (§10.2) |
| 3 | Sessão autenticada | `/sessao-dev` FASE 4: serviço 401 sem token / 200 com; os oito artefatos novos da E3b baixados de `dist/` idênticos à fonte (`definition-tree.js`, cinco fragments, controller, `manifest.json` com `sap.ui.codeeditor`) | artefato divergente → `dist/` velho: voltar ao elo 1 |
| 4 | Comportamento (transição) | itens U2, U3, U5, U6, U7, U8 marcados `aguarda degrau 4` na dívida | — |
| 5 | Juízo do operador | U1 e U4 confirmados por ele, com a frase colada na dívida | reprovado → volta ao ciclo; o veredito é decisão fechada (guia do shell §10 item 7) |
| 6 | Arquivamento | par E3b em `docs/work/done/`; `grep -rn "DT-VALIDATION-RUNTIME-PENDING-E3B-01" docs/debt/` → 0 | — |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | A norma volta a divergir entre os repositórios na próxima edição | Contradição de novo | Sede única (§3.1); o guia do shell **aponta**, não repete; TC-PR-1 no `lint:docs` como guarda |
| R2 | O agente deploya um `.mtar` velho depois de um build que falhou | Código velho no ar com deploy verde | `check-dist` verde é pré-condição do deploy; exit capturado antes do pipe; o elo 1 da cadeia é reprovado se o `.mtar` for mais velho que `dist/` |
| R3 | "Juízo" vira válvula para adiar tudo | Volta ao estado de hoje | Item de juízo tem de nomear o que se olha; ETAPA sem bloco de máquina é reprovada pela guarda (TC-PR-5) |
| R4 | Retropropagar `1.7.0` sem `1.6.4` deixa o template incoerente | Quarto degrau sem o terceiro | §3.7: a linhagem inteira vai junto; as demais pendências ficam nomeadas em `TEMPLATE_VERSION` |
| R5 | O degrau de navegador é exigido antes de existir ferramental | Norma impossível de cumprir | Cláusula de transição com gatilho conferível (§3.5); sai no arquivamento do PLAN irmão |
| R6 | A E3c começa a executar com a regra velha | Mais uma dívida na forma antiga | §4.8 corrige a E3c **neste** PLAN, antes de ela iniciar |
| R7 | Pares arquivados continuam citando "Diretiva 8" | Leitor futuro acha uma norma que não existe | P8: história não se reescreve; o CHANGELOG `1.7.0` diz que a regra existiu, quando, e que saiu |
| R8 | Bloqueio de plataforma na hora do deploy (token expirado, HANA free-tier parado) | Ciclo trava | É parada do §10.2, não pendência; o histórico mostra que o operador resolve em minutos (`-03` ×2, F9, F11) |

---

## 7. Checklist

- [ ] `grep -nE "operador" ../mav-context-engine-shell/docs/new-app-guide.md | grep -icE "build|mbt|deploy"` → **0**
- [ ] `grep -n "^### 10\." ../mav-context-engine-shell/docs/new-app-guide.md` → 0 (a âncora "§10.4" não é criada para salvar as citações; as citações é que mudam)
- [ ] `grep -c "§10.4" .claude/skills/sessao-dev/SKILL.md` → **0**
- [ ] `grep -n "Navegador" docs/process/PROMPT_GUIDE.md` → ≥ 2; `grep -n "aguarda degrau 4" docs/process/PROMPT_GUIDE.md docs/process/DT_GUIDE.md` → ≥ 1 em cada
- [ ] `grep -n "Prova de máquina" docs/process/templates/TEMPLATE_PROMPT.md .claude/skills/run-prompt/SKILL.md` → ≥ 1 em cada
- [ ] `grep -n "SUFIXO_DO_PROMPT" docs/process/DT_GUIDE.md` → ≥ 1
- [ ] `grep -n "nunca" docs/process/PROMPT_GUIDE.md docs/process/DT_GUIDE.md | grep -ic "git"` → ≥ 2
- [ ] `scripts/check-prompt-validacoes.js`: regra nova com self-test — mutação (juízo sem máquina) detectada, controle (os dois blocos) limpo; `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` → OK
- [ ] `grep -c "DT-VALIDATION-RUNTIME-PENDING-E3C-01" docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md` → **0**
- [ ] `grep -c "^## 1.7.0" docs/process/CHANGELOG.md ../mav-cap-template/docs/process/CHANGELOG.md` → 1 e 1; `head -c 5 TEMPLATE_VERSION` e `head -c 5 ../mav-cap-template/TEMPLATE_VERSION` → `1.7.0`
- [ ] `ls ../mav-cap-template/.claude/skills/sessao-dev/SKILL.md` → existe; `grep -c "Sessão autenticada" ../mav-cap-template/docs/process/PROMPT_GUIDE.md` → ≥ 1
- [ ] Hash de todo `docs/work/done/*.md` dos dois repositórios idêntico antes e depois
- [ ] `npm run gen:index && npm run lint:docs` → exit 0 (backend)
- [ ] Piloto: `docs/debt/DIVIDAS_PENDENTES.md` — a linha da `-E3B-01` cita só U1, U4 e os `aguarda degrau 4`; nenhuma menção a `npm run build` ou `cf deploy` como bloqueador

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Re-validar as âncoras de §1.1 (todas com `grep -n`); hash dos pares arquivados dos dois repositórios | somente leitura |
| 1 | Sede única: §5.4 (quarto degrau, dois blocos, quem executa, transição), §7, §10.3, §10.4 (§4.1) | `docs/process/PROMPT_GUIDE.md` |
| 2 | Dívida de runtime: só juízo/ambiente; git nunca; ID com sufixo (§4.2) | `docs/process/DT_GUIDE.md` |
| 3 | Template: bullet 7 e o bloco `Runtime` com as duas listas (§4.3) | `docs/process/templates/TEMPLATE_PROMPT.md` |
| 4 | Guarda: `check-prompt-validacoes` reprova juízo sem máquina, com self-test (TC-PR-5) | `scripts/check-prompt-validacoes.js` |
| 5 | Skills (§4.5, §4.6) | `.claude/skills/run-prompt/SKILL.md`, `.claude/skills/sessao-dev/SKILL.md` |
| 6 | Guia do shell aponta para a sede (§4.7) | `../mav-context-engine-shell/docs/new-app-guide.md` |
| 7 | Os dois PROMPTs em curso (§4.8) e a `-E3B-01` nos registries | `docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_{AUTORIA_RULES,MATRICES}.md`, `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md` |
| 8 | CHANGELOG `1.7.0` com a razão medida + `TEMPLATE_VERSION` (§4.4) | `docs/process/CHANGELOG.md`, `TEMPLATE_VERSION` |
| 9 | Golden path: `1.6.4` depois `1.7.0` (§4.9) | `../mav-cap-template/docs/process/*`, `templates/TEMPLATE_PROMPT.md`, `.claude/skills/{run-prompt,sessao-dev}/SKILL.md`, `TEMPLATE_VERSION`, `docs/standards/ui5-frontend.md` |
| 10 | Piloto na E3b: build, deploy, sessão autenticada, dívida reduzida ao juízo (§5.2, elos 1–4) | execução + `docs/work/PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md` |
| 11 | Validação: checklist do §7, `gen:index`, `lint:docs`, hashes dos arquivados | — |

---

## 9. Frontend — app UI5

Sem app UI5: a mudança é de norma. O piloto (§5.2) exercita um app já entregue pela E3b, sem alterá-lo.

---

## Nota de fecho — 2026-09-23

Executado por `PROMPT_CTX_PROCESSO_PORTA_DE_RUNTIME` (ETAPAs 0–12; findings F-01–F-17 na tabela do PROMPT; 3 DTs novas, nenhuma resolvida). O que a execução ensinou sobre o PLAN:

- **Validação que media coocorrência, não atribuição (§1.3, TC-PR-1, §7 item 1).** `grep -nE "operador" … | grep -icE "build|mbt|deploy"` conta linhas com as duas palavras e reprova o texto certo: as três frases novas do guia do shell dizem que build e deploy são do **agente** e citam "operador" só para git ou juízo. A forma que mede atribuição é `grep -niE "(build|mbt|deploy)[^.;—]*\b(é|são|ato|atos) do operador"` → sem saída — casa o texto antigo (controle positivo: 2 hits no par arquivado `PROMPT_CTX_ONBOARDING_EDICAO_FONTES`) e não casa o novo. Sob locale C o `—` dentro de `[^…]` vira bytes e dá falso negativo em linha com `–`; conferir também a olho o `grep -n "do operador"`.
- **`-E3C-01` continua citada uma vez (§7 esperava 0):** a E3c mantém o ID na frase "só o juízo e os itens `aguarda degrau 4` viram `DT-VALIDATION-RUNTIME-PENDING-E3C-01`" — o ID nasce na execução dela, já na forma nova; o que saiu foi o bloqueador.
- **Sedes a mais (F-11):** o ID sem sufixo sobrevivia no §4.2 e no heading do §6.5 do DT_GUIDE, no §8 e no §10.4 do PROMPT_GUIDE, nos READMEs de `work/` e `debt/` e na skill `/close-dt` — nos dois repositórios. Corrigidas. O ADR-0001 mantém `<NN>`: formato de ID não reescreve ADR; fica para o operador.
- **Piloto (§5.2):** elos 1–2 e a paridade do artefato provados pelo executor — build `RC=0` + `check-dist` OK, deploy `2026-09-23T19:48:42Z`, os oito artefatos da E3b no app-host e no `.mtar` idênticos ao `dist/`, 13 casos verdes sobre o módulo publicado, bundles iguais à fonte, 401 sem token. O elo 3 pela **sessão de usuário** não correu: a preparação da sonda foi interrompida por classificador de segurança da plataforma (F-13); ficou na `-E3B-01` como item de máquina por executar, ao lado do juízo (U1, U4) e dos `aguarda degrau 4`. A norma não muda por isso.
- **Ferramenta que a norma exige e a sessão não tem:** `TodoWrite` (PROMPT_GUIDE §10, TEMPLATE_PROMPT bullet 2, `/run-prompt` FASE 2) — o acompanhamento foi por mensagem (F-01). Apontado na varredura de contradições do fecho.
- **Ordem 11 → 12:** as expectativas da ETAPA 12 são re-executadas pela guarda (`--prompt`), então os registries (12.1/12.2) foram escritos antes do `--prompt` da ETAPA 11 e o arquivamento (12.3) depois; o hash dos arquivados foi conferido antes do marco na RESOLVIDA — único acréscimo em `done/`, e por append.
