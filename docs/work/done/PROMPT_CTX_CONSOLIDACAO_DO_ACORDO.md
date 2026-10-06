# PROMPT — O CTX completa a adoção do acordo de entrega

**Ref:** `pf:docs/work/PLAN_PF_CONSOLIDACAO_CAMADA_DE_TRABALHO.md`, §3.2, que é o PLAN desta frente: ela recebe só o PROMPT (acordo de entrega §4), e a citação vai sem versão porque `pf` ainda não tem versionamento (P7 do PLAN). É a fonte da verdade das decisões D1 a D5 e das premissas P1 a P9; este PROMPT executa, não re-decide. Origem do que se absorve, no estado em que a frente `tpl` deixou o template (D3): `tpl:docs/process/templates/TEMPLATE_PLAN.md`, `tpl:docs/process/PLAN_GUIDE.md`, `tpl:.claude/skills/new-plan/SKILL.md`, `tpl:.claude/skills/new-prompt/SKILL.md`, `tpl:.claude/skills/run-prompt/SKILL.md`, `tpl:docs/process/PROMPT_GUIDE.md`, `tpl:docs/process/templates/TEMPLATE_PROMPT.md` e `tpl:docs/work/README.md`. Precedente de forma: `docs/work/done/PROMPT_CTX_ADOCAO_DO_ACORDO.md`.
**Pré-requisito:** frente `tpl` executada (D2), conferida na ETAPA 0 pela presença em `done/` e pelo conteúdo, nunca por git (P7): `tpl:docs/work/done/PLAN_PF_CAMADA_DE_TRABALHO.md` com Status `Executado` e `tpl:docs/work/done/PROMPT_TPL_FECHO_CAMADA_DE_TRABALHO.md`. O PLAN de coordenação está `Planejado`; a frente recebe só o PROMPT, sem nova parada de aprovação (P6).
**Resultado:** O template de PLAN, o PLAN_GUIDE e a skill `new-plan` deste repositório produzem o cabeçalho com `Responsável` e `Coordenação` e a seção *Contrato da frente*; as skills `new-prompt` e `run-prompt`, o PROMPT_GUIDE §7.2(c), o TEMPLATE_PROMPT e o `docs/work/README.md` tratam a frente que recebe só o PROMPT; o `AGENTS.md` aplica o acordo a todo PLAN e o `ORIGEM.md` declara a absorção parcial da 1.9.0. A dívida fecha a conta com os mesmos IDs da linha de base — 86 no corpo, 83 acionáveis, 0 aguardando decisão, 3 represadas, total declarado 86 — com o índice da CONSOLIDADA em 31 linhas para 31 seções e nenhum `../mav-` em `docs/debt/`. O `PLAN_CTX_IA_NARRATIVA` registra o IA-F2c como frente do `ctx-shell`, com dependências reais e gatilho. `npm run lint:docs` com exit 0 e `npm test` com `81 suíte(s): 80 pass, 0 fail, 1 skip` ou melhor.

> **Categoria:** SIMPLES — documentação de processo, registros de dívida e um PLAN vivo, sem código, persistência ou contrato entre serviços. Sem `ATALHO DE VALIDAÇÃO PROFUNDA`.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; a referência estrutural é o texto da origem no template, nas âncoras `tpl:` medidas na ETAPA 0.4, adaptado só onde a árvore local difere (numeração de seção, link sem destino local); a forma deste PROMPT segue `docs/work/done/PROMPT_CTX_ADOCAO_DO_ACORDO.md`.
2. **Zero breaking changes** — Env vars, APIs e comportamento atual preservados como fallback; sem kill-switch: nenhum código, teste, script, contrato ou `package.json` muda — só documentos de processo, skills, registros de dívida e um PLAN vivo.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em 2026-10-04; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, tabela de banco, módulo `require()`ado, env var ou recurso externo citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — API de framework (CAP/OData/UI5) prescrita fora do padrão já provado no repo exige smoke descartável ou link de evidência antes de entrar em caminho de produção.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega.
8. **Só este repositório** — A execução lê `tpl` e `pf` em `$TPL` e `$PF`, as pastas desses repositórios ao lado deste, pelo manifesto `pf:repos.json`; defina as duas variáveis uma vez na sessão. Grava só neste repositório e no rascunho da sessão, `$RASCUNHO`, fora de qualquer repositório. Git só em leitura (`status`, `diff`, `log`): nada de `reset`, `clean`, `stash`, `checkout` ou `restore`.
9. **Diff pendente preservado (P9)** — Os arquivos que a ETAPA 0.2 lista com alteração não versionada de outras entregas recebem só a edição pontual prescrita, sobre o texto atual; o resto do diff deles fica como está. Nenhum outro `docs/work/PLAN_*` ou `docs/work/PROMPT_*` vivo muda além do `PLAN_CTX_IA_NARRATIVA`, só nos pontos da ETAPA 5; em `docs/work/done/`, só a RESOLVIDA ganha o marco, e este PROMPT chega no arquivamento.
10. **Dívida preservada (R2)** — Nenhuma DT é eliminada, resolvida, criada ou reclassificada para fechar a conta; descrição, prioridade e estado ficam como estão. A conta se confere por conjunto de IDs, contra a linha de base, e não só por contagem.
11. **Validação conferível e medição sem escrita** — Pré-estado se confere com `grep -n … → sem saída` ou com `grep -c … = N hoje`, sem seta; `grep -c` com seta só para estado final, um símbolo por grep, um arquivo por linha, número exato e padrão sem barra vertical (regras de `scripts/check-prompt-validacoes.js`). Texto prescrito com link vai em bloco cercado, porque o link resolve a partir do arquivo de destino. `node scripts/gen-index.js` só regenera depois de criar e de arquivar este PROMPT; nas validações, `--check` (D5). Em cada arquivo, as edições vão de baixo para cima, para que as linhas medidas na ETAPA 0 continuem valendo.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada, nem no shell** — build, `mbt build`, `cf deploy` e a sonda em navegador são do agente, em ciclo até a ETAPA fechar, última volta contra o deployado. Bloqueio de plataforma → parada do §10.2. Item de juízo do operador ou ambiente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<SUFIXO>-<NN>`, só com esses itens. Git nunca aparece como pendência.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

A adoção anterior (`docs/work/done/PROMPT_CTX_ADOCAO_DO_ACORDO.md`) copiou o acordo, registrou a origem das cópias e trouxe da 1.9.0 o PROMPT_GUIDE §3 e a frase do PLAN_GUIDE §4. Falta o resto do mínimo comum: o cabeçalho `Responsável` e `Coordenação` e a seção *Contrato da frente* nos geradores de PLAN, e a frente que recebe só o PROMPT nas skills `new-prompt` e `run-prompt`, no PROMPT_GUIDE §7.2(c), no TEMPLATE_PROMPT e no `docs/work/README.md`. Nos registros de dívida, corpo, acionáveis e represadas fecham entre si, mas o total declarado, os números do bloco conferível, o título da seção acionável e o índice da CONSOLIDADA ficaram para trás, e três linhas citam outro repositório por caminho relativo. O IA-F2c, terceira entrega do `PLAN_CTX_IA_NARRATIVA`, é a tela no shell; o operador decidiu que ela é executada lá (P2), como exceção registrada só nesse PLAN.

Esta frente não tem PLAN par neste repositório: o PLAN dela é o de coordenação, e a nota de fecho é de quem coordena, depois da última frente; o que a execução revelar fica nos findings deste PROMPT. As skills locais `new-prompt` e `run-prompt` ainda estão na 1.7.0 e parariam sem PLAN par; para derivar e executar este PROMPT valem as regras do template (D1), que a ETAPA 2 absorve.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura; o rascunho da sessão recebe a linha de base e a ferramenta de leitura (0.5).

PROMPT redigido em 2026-10-04 sobre o PLAN medido em 2026-10-01. A ETAPA re-mede tudo o que o §1 do PLAN dá para esta frente, e o que já estiver corrigido sai da frente. Execução mais de 7 dias depois da redação: re-validar todos os itens e abortar ou atualizar em divergência.

`LISTA`, usada nas ETAPAs 0.2, 0.5 e 6, são os 16 arquivos que a frente toca ou confere: `AGENTS.md docs/INDEX.md docs/process/templates/TEMPLATE_PLAN.md docs/process/PLAN_GUIDE.md .claude/skills/new-plan/SKILL.md .claude/skills/new-prompt/SKILL.md .claude/skills/run-prompt/SKILL.md docs/process/PROMPT_GUIDE.md docs/process/templates/TEMPLATE_PROMPT.md docs/work/README.md docs/process/ORIGEM.md docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md docs/debt/DIVIDAS_PENDENTES.md docs/debt/DIVIDAS_REPRESADAS.md docs/work/PLAN_CTX_IA_NARRATIVA.md docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`.

### 0.1 Habilitação e pré-requisito (D1, P6, P7)

Nada desta camada está versionado (P7): o pré-requisito se confere pela presença em `done/` e pelo conteúdo, e nenhum hash de arquivo vale como commit. A conferência por `git log`/`git blame` do PROMPT_GUIDE §5.3 não se aplica, e não nasce `DT-GIT-PREREQ`.

- [ ] `grep -n "^\*\*Status:\*\*" "$PF/docs/work/PLAN_PF_CONSOLIDACAO_CAMADA_DE_TRABALHO.md"` → linha 4, `Planejado`
- [ ] `ls "$TPL/docs/work/done/PLAN_PF_CAMADA_DE_TRABALHO.md" "$TPL/docs/work/done/PROMPT_TPL_FECHO_CAMADA_DE_TRABALHO.md"` → 2 arquivos; `ls "$TPL/docs/work/PLAN_PF_CAMADA_DE_TRABALHO.md"` → inexistente
- [ ] `grep -n "^\*\*Status:\*\* Executado" "$TPL/docs/work/done/PLAN_PF_CAMADA_DE_TRABALHO.md"` → linha 4
- [ ] `head -c 5 "$TPL/TEMPLATE_VERSION"` → `1.9.0`; `head -c 5 TEMPLATE_VERSION` → `1.7.0`
- [ ] `ls docs/work/done/PROMPT_CTX_CONSOLIDACAO_DO_ACORDO.md` → inexistente
- [ ] `ls node_modules/@sap/cds/package.json` → existe; sem ele a suíte mede o vácuo

### 0.2 Alterações preexistentes nos arquivos que a frente toca (P9)

- [ ] `pwd` → termina em `/mav-context-engine`
- [ ] `git status --short -- $LISTA` → exatamente nove linhas: ` M` em `AGENTS.md`, `docs/INDEX.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/process/PLAN_GUIDE.md`, `docs/process/PROMPT_GUIDE.md` e `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`; `??` em `docs/process/ORIGEM.md` e `docs/work/PLAN_CTX_IA_NARRATIVA.md`. A lista vai para os findings; arquivo a mais nela é outra entrega mexendo nele: PARE.
- [ ] `git status --short | wc -l` = 79 hoje: 78 entradas de outras entregas e este PROMPT

### 0.3 Estado do §1 do PLAN para esta frente

Geradores, skills e origem das cópias:

- [ ] `grep -c "1.7.0 .$" docs/process/ORIGEM.md` = 45 hoje; `grep -n "1.9.0 .$" docs/process/ORIGEM.md` → linha 11, a do acordo
- [ ] `grep -n "ACORDO_DE_ENTREGA" docs/process/PROMPT_GUIDE.md` → linhas 71 e 72; `grep -n "ACORDO_DE_ENTREGA" docs/process/PLAN_GUIDE.md` → linha 218 — o que já veio da 1.9.0
- [ ] `grep -n "Coordenação:" docs/process/templates/TEMPLATE_PLAN.md docs/process/PLAN_GUIDE.md .claude/skills/new-plan/SKILL.md` → sem saída, e o mesmo com `"Responsável"` e com `"Contrato da frente"`; `grep -n "ACORDO_DE_ENTREGA" .claude/skills/new-plan/SKILL.md` → sem saída; `grep -n "Onde mora" docs/process/PLAN_GUIDE.md` → sem saída
- [ ] `grep -n "só o PROMPT" .claude/skills/new-prompt/SKILL.md .claude/skills/run-prompt/SKILL.md docs/process/templates/TEMPLATE_PROMPT.md docs/work/README.md` → sem saída; `grep -n "move-se só o PROMPT" docs/process/PROMPT_GUIDE.md` → sem saída

Dívida:

- [ ] Ferramenta da 0.5 sobre a árvore → `corpo=86 acionaveis=83 decisao=0 represadas=3 soma=86 | Total declarado=82 titulo da secao 1=82`, `duplicados=[] corpo-uniao=[] uniao-corpo=[]` e `secoes=31 linhas do indice=29 soma do indice=82 | sem linha=[§38 §39] contagem divergente=[§11 §16]`. Os conjuntos já fecham; faltam o declarado e o índice.
- [ ] `grep -n '\.\./mav-' docs/debt/*.md` → três linhas, todas da CONSOLIDADA: 959 e 962 (`DT-CTX-FERRAMENTAL-NAVEGADOR-01`) e 979 (`DT-CTX-TEMPLATE-RETRO-PENDENTE-01`)
- [ ] `grep -n "Total: 82 DTs ativas" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 72; `grep -n "# 82 — o corpo" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 75; `grep -n "# 79 — acionáveis" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 76; `grep -n "79 + 0 + 3 = 82" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 81; `grep -n "Acionável agora — 82 DTs" docs/debt/DIVIDAS_PENDENTES.md` → 19
- [ ] `grep -n "PROMPT_CTX_INGESTAO_S4_PUSH) . ativa . 1 .$" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 45, sem a marca de represada, embora a única DT da §11 esteja represada; `grep -n "PROMPT_CTX_SOURCES_MANUTENCAO) . ativa . 2 .$" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 50, e a §16 tem três entradas; `grep -n "PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER) . ativa . 4 .$" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 70, a última linha do índice; `grep -n "^## §3[89] " docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 1093 e 1119
- [ ] `grep -n "Prioridade .* Baixa\*\* — não bloqueia entrega" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 980; `grep -n "DT-CTX-TEMPLATE-RETRO-PENDENTE-01" docs/debt/DIVIDAS_PENDENTES.md` → 40, com `🟢 Baixa`

IA-F2c:

- [ ] `grep -n "IA-F2c" docs/work/PLAN_CTX_IA_NARRATIVA.md` → 603 e 687; `grep -n "EXECUTADA e ARQUIVADA em 2026-09-29" docs/work/PLAN_CTX_IA_NARRATIVA.md` → 601; `grep -n "sinal de over-decomposition, §6.2" docs/work/PLAN_CTX_IA_NARRATIVA.md` → 605; `grep -n "apps/ctx-copilot/\*" docs/work/PLAN_CTX_IA_NARRATIVA.md` → 618; `grep -n "rodada de validação nos dois repositórios" docs/work/PLAN_CTX_IA_NARRATIVA.md` → 619; `grep -n "^## 9\. Frontend — app UI5" docs/work/PLAN_CTX_IA_NARRATIVA.md` → 623; `grep -n "ctx-shell" docs/work/PLAN_CTX_IA_NARRATIVA.md` → sem saída
- [ ] `ls docs/work/done/PROMPT_CTX_IA_NARRATIVA_GROUNDING.md` → existe (IA-F2a arquivado); `ls docs/work/PROMPT_CTX_IA_NARRATIVA_RELATORIO.md docs/work/done/PROMPT_CTX_IA_NARRATIVA_RELATORIO.md` → inexistentes (IA-F2b não derivado)
- [ ] `grep -n "action composeNarrative" srv/ai-service.cds` → 230; `grep -n "function aiFactsheet" srv/ai-service.cds` → 267; `grep -n "^## 12\. .composeNarrative" docs/api/07_IA_Copiloto.md` → 339; `grep -n "^## 13\. .aiFactsheet" docs/api/07_IA_Copiloto.md` → 426; `grep -n "requestReport" srv/ai-service.cds docs/api/07_IA_Copiloto.md docs/api/openapi/ai-assist.v1.json` → sem saída, e o mesmo com `getReportDownloadUrl` e com `AiReports`

Âncoras das edições, no estado de antes:

- [ ] `docs/process/templates/TEMPLATE_PLAN.md`: `grep -n "^\*\*Status:\*\* Planejamento" docs/process/templates/TEMPLATE_PLAN.md` → 19; `grep -n "<funcional: fluxo de usuário ponta-a-ponta>" docs/process/templates/TEMPLATE_PLAN.md` → 238, a última linha
- [ ] `docs/process/PLAN_GUIDE.md`: `grep -n "^- Par com sufixo idêntico" docs/process/PLAN_GUIDE.md` → 15; `grep -n "^- O esqueleto copiável" docs/process/PLAN_GUIDE.md` → 17; `grep -n "^\*\*Status:\*\* Planejamento . Planejado . Executado" docs/process/PLAN_GUIDE.md` → 47; `grep -n "^Todos os campos são obrigatórios" docs/process/PLAN_GUIDE.md` → 54; `grep -n "o par PLAN/PROMPT é movido para" docs/process/PLAN_GUIDE.md` → 369; `grep -n "Cabeçalho completo (Status, Dependências" docs/process/PLAN_GUIDE.md` → 407; `grep -n "Mudança inclui app UI5 → seções do §4" docs/process/PLAN_GUIDE.md` → 417
- [ ] `.claude/skills/new-plan/SKILL.md`: `grep -n "^[0-9]\. \*\*" .claude/skills/new-plan/SKILL.md` → passos 1 a 9 nas linhas 19, 20, 28, 29, 30, 47, 48, 49 e 54; `grep -n "^   . Cabeçalho (" .claude/skills/new-plan/SKILL.md` → 34; `grep -n "## 9\. Frontend — app UI5" .claude/skills/new-plan/SKILL.md` → 44
- [ ] `.claude/skills/new-prompt/SKILL.md`: `grep -n "(mesmo sufixo do PLAN) transformando" .claude/skills/new-prompt/SKILL.md` → 8; `grep -n "^1\. O PLAN de origem existe" .claude/skills/new-prompt/SKILL.md` → 12; `grep -n "^2\. O PLAN está aprovado" .claude/skills/new-prompt/SKILL.md` → 13
- [ ] `.claude/skills/run-prompt/SKILL.md`: `grep -n "PLAN ausente do par → perguntar ao operador" .claude/skills/run-prompt/SKILL.md` → 17
- [ ] `docs/process/PROMPT_GUIDE.md`: `grep -n "^  > \*\*PLAN compartilhado:\*\*" docs/process/PROMPT_GUIDE.md` → 426
- [ ] `docs/process/templates/TEMPLATE_PROMPT.md`: `grep -n "^  > \*\*PLAN compartilhado:\*\*" docs/process/templates/TEMPLATE_PROMPT.md` → 216; `grep -n "→ presentes$" docs/process/templates/TEMPLATE_PROMPT.md` → 226
- [ ] `docs/work/README.md`: `grep -n "^- O sufixo" docs/work/README.md` → 30; `grep -n "^5\. \*\*Arquivamento:\*\*" docs/work/README.md` → 44; `grep -n "Nota de fecho registrada no PLAN" docs/work/README.md` → 63; `grep -n "PLAN e PROMPT movidos juntos" docs/work/README.md` → 66
- [ ] `AGENTS.md`: `grep -n "^Trabalho que toca outro repositório segue o" AGENTS.md` → 52
- [ ] `docs/process/ORIGEM.md`: `grep -n "Da 1.9.0 vieram" docs/process/ORIGEM.md` → 7; `grep -n " 1.7.0 .$" docs/process/ORIGEM.md` → 45 linhas, entre elas 13, 14, 16, 17, 28, 44, 45 e 46, as que esta frente toca
- [ ] `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`: `grep -n "^| \[§70\]" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → 100, a última linha do índice; `grep -n "^## §70 " docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → 1649, a última seção

### 0.4 Origem no template (D3)

- [ ] `grep -n "^\*\*Responsável:\*\*" "$TPL/docs/process/templates/TEMPLATE_PLAN.md"` → 20; `grep -n "^\*\*Coordenação:\*\*" "$TPL/docs/process/templates/TEMPLATE_PLAN.md"` → 21; `grep -n "^## 11\. Contrato da frente" "$TPL/docs/process/templates/TEMPLATE_PLAN.md"` → 292, com os cinco itens até a 300
- [ ] `grep -n "recebe só o PROMPT" "$TPL/docs/process/PLAN_GUIDE.md"` → 15 e 406; `grep -n "^- Onde mora" "$TPL/docs/process/PLAN_GUIDE.md"` → 18; `grep -n "^\*\*Responsável:\*\*" "$TPL/docs/process/PLAN_GUIDE.md"` → 49; `grep -n "vêm do \[ACORDO_DE_ENTREGA.md\]" "$TPL/docs/process/PLAN_GUIDE.md"` → 57; `grep -n "Cabeçalho completo" "$TPL/docs/process/PLAN_GUIDE.md"` → 446; `grep -n "Contrato da frente. presente" "$TPL/docs/process/PLAN_GUIDE.md"` → 457
- [ ] `grep -n "Decidir onde o PLAN mora" "$TPL/.claude/skills/new-plan/SKILL.md"` → 20; `grep -n "^   . Cabeçalho (" "$TPL/.claude/skills/new-plan/SKILL.md"` → 35; `grep -n "## 11\. Contrato da frente" "$TPL/.claude/skills/new-plan/SKILL.md"` → 47
- [ ] `grep -n "só o PROMPT" "$TPL/.claude/skills/new-prompt/SKILL.md"` → 8, 12 e 13; `grep -n "só o PROMPT" "$TPL/.claude/skills/run-prompt/SKILL.md"` → 17; `grep -n "move-se só o PROMPT" "$TPL/docs/process/PROMPT_GUIDE.md"` → 442; `grep -n "só o PROMPT" "$TPL/docs/process/templates/TEMPLATE_PROMPT.md"` → 13, 263 e 273; `grep -n "recebe só o PROMPT" "$TPL/docs/work/README.md"` → 30; `grep -n "exceção do §2" "$TPL/docs/work/README.md"` → 44, 63 e 66

### 0.5 Linha de base e ferramenta de leitura

- [ ] Antes de qualquer edição: `for f in $LISTA; do mkdir -p "$RASCUNHO/linha-de-base/$(dirname "$f")"; cp "$f" "$RASCUNHO/linha-de-base/$f"; done` e `sha256sum $(ls docs/work/PLAN_*.md docs/work/PROMPT_*.md | grep -v CONSOLIDACAO_DO_ACORDO) > "$RASCUNHO/vivos.sha256"`. É contra elas que as ETAPAs 4 e 6 comparam.
- [ ] Grave em `$RASCUNHO/conjuntos-divida.js` a ferramenta abaixo. Ela só lê e monta os conjuntos pelo critério de contagem documentado na CONSOLIDADA: `^### ` no corpo, `^| DT-` nas seções 1 e 2 da PENDENTES e na REPRESADAS; e confere o índice contra as seções `## §`.

```js
// Conjuntos de IDs ativos dos registros de divida, pelo criterio de contagem da CONSOLIDADA.
// Uso: node conjuntos-divida.js <raiz> [<raiz-da-linha-de-base>] — so le.
'use strict';
const fs = require('fs');
const path = require('path');
const RE_ID = /DT-[A-Za-z0-9][A-Za-z0-9_-]*[A-Za-z0-9]/;
const id = (l) => (l.match(RE_ID) || [null])[0];
const menos = (a, b) => a.filter((x) => !b.includes(x));
const dup = (a) => a.filter((x, i) => a.indexOf(x) !== i);
const secDe = (cel) => cel.match(/\[(§[^\]]+)\]/)[1];
function entre(txt, ini, fim) {
  const out = [];
  let f = false;
  for (const l of txt.split('\n')) {
    if (ini.test(l)) { f = true; continue; }
    if (fim.test(l)) { f = false; }
    if (f) { out.push(l); }
  }
  return out;
}
function medir(raiz) {
  const ler = (rel) => fs.readFileSync(path.join(raiz, rel), 'utf8').replace(/\r\n/g, '\n');
  const c = ler('docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md');
  const p = ler('docs/debt/DIVIDAS_PENDENTES.md');
  const r = ler('docs/debt/DIVIDAS_REPRESADAS.md');
  const linhas = c.split('\n');
  const m = {
    corpo: linhas.filter((l) => /^### /.test(l)).map(id),
    acion: entre(p, /^## 1\./, /^## 2\./).filter((l) => /^\| DT-/.test(l)).map(id),
    decisao: entre(p, /^## 2\./, /^## 3\./).filter((l) => /^\| DT-/.test(l)).map(id),
    repres: r.split('\n').filter((l) => /^\| DT-/.test(l)).map(id),
    total: (c.match(/\*\*Total: (\d+) DTs ativas\*\*/) || [])[1],
    titulo: (p.match(/^## 1\.[^\n]*?(\d+) DTs/m) || [])[1],
    secoes: linhas.filter((l) => /^## §/.test(l)).map((l) => l.split(' ')[1]),
    indice: entre(c, /^## .ndice por origem/, /^## §/).filter((l) => /^\| \[§/.test(l)).map((l) => l.split('|').map((s) => s.trim())),
    porSecao: {},
  };
  let s = null;
  for (const l of linhas) {
    if (/^## §/.test(l)) { s = l.split(' ')[1]; m.porSecao[s] = []; } else if (/^## /.test(l)) { s = null; } else if (s && /^### /.test(l)) { m.porSecao[s].push(id(l)); }
  }
  return m;
}
function relatar(rotulo, m) {
  const uniao = [...m.acion, ...m.decisao, ...m.repres];
  const soma = m.indice.reduce((n, cel) => n + parseInt(cel[4], 10), 0);
  const divergente = m.indice.filter((cel) => {
    const real = m.porSecao[secDe(cel[1])] || [];
    const comRepresada = real.some((x) => m.repres.includes(x));
    return parseInt(cel[4], 10) !== real.length || comRepresada !== /represada/.test(cel[4]);
  }).map((cel) => secDe(cel[1]));
  console.log(`== ${rotulo}`);
  console.log(`corpo=${m.corpo.length} acionaveis=${m.acion.length} decisao=${m.decisao.length} represadas=${m.repres.length} soma=${uniao.length} | Total declarado=${m.total} titulo da secao 1=${m.titulo}`);
  console.log(`duplicados=[${dup(m.corpo).concat(dup(uniao)).join(' ')}] corpo-uniao=[${menos(m.corpo, uniao).join(' ')}] uniao-corpo=[${menos(uniao, m.corpo).join(' ')}]`);
  console.log(`secoes=${m.secoes.length} linhas do indice=${m.indice.length} soma do indice=${soma} | sem linha=[${menos(m.secoes, m.indice.map((cel) => secDe(cel[1]))).join(' ')}] contagem divergente=[${divergente.join(' ')}]`);
}
const atual = medir(process.argv[2]);
relatar('arvore', atual);
if (process.argv[3]) {
  const base = medir(process.argv[3]);
  relatar('linha de base', base);
  for (const k of ['corpo', 'acion', 'decisao', 'repres']) {
    console.log(`${k}: so na arvore=[${menos(atual[k], base[k]).join(' ')}] so na base=[${menos(base[k], atual[k]).join(' ')}]`);
  }
}
```

- [ ] `node "$RASCUNHO/conjuntos-divida.js" . "$RASCUNHO/linha-de-base"` → para a árvore e para a linha de base, as três linhas descritas na 0.3; nas quatro linhas de comparação, `so na arvore=[] so na base=[]`.
- [ ] Linha de base medida na derivação deste PROMPT (passo 5 da `new-prompt`): `npm run lint:docs` com exit 0, `[lint:regra-uma-sede] OK — 1133 regra(s) em 52 documento(s)` e `[gen-index] OK — docs/INDEX.md em dia (135 documento(s) + 126 em work/done/)`, este PROMPT já indexado; `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/ app/ mta.yaml | wc -l` = 2 hoje.

**Runtime:** n/a (only static) — etapa de leitura; a linha de base e a ferramenta ficam fora do repositório.

---

## ETAPA 1 — Geradores de PLAN com o cabeçalho e o contrato da frente (Complexidade: Baixa)

**Arquivos:** `docs/process/templates/TEMPLATE_PLAN.md`, `docs/process/PLAN_GUIDE.md` (alteração preexistente: Diretiva 9), `.claude/skills/new-plan/SKILL.md`

Absorver do template o mínimo comum do acordo §2 e §3 (P3), com a numeração local (R1): a seção *Contrato da frente* é a 10 aqui, porque a seção 10 da origem, de capacidade de IA, é da 1.8.0 e não foi absorvida. O invólucro `.agents/skills/new-plan/SKILL.md` não muda: só aponta para a skill.

### 1.1 `docs/process/templates/TEMPLATE_PLAN.md` (origem: `tpl:docs/process/templates/TEMPLATE_PLAN.md:20-21` e `:292-300`)

1. Depois da linha 238, a última, acrescente uma linha em branco e o bloco:

   ```text
   ---

   ## 10. Contrato da frente (apague a seção inteira se o PLAN não tem coordenação nem executor de fora do time interno)

   <!-- Regra: docs/process/ACORDO_DE_ENTREGA.md §3. São os cinco itens que quem executa recebe para trabalhar sem acesso ao resto do planejamento. -->

   - **Escopo e fora de escopo:** <o que a frente entrega; o que fica com outra frente ou para depois, e onde>
   - **Contratos:** <nome@versão de cada interface de que a frente depende ou que altera>
   - **Dependências:** <o que precisa estar pronto antes, e em qual repositório>
   - **Aceite:** <comandos ou testes que rodam no CI do repositório e decidem se a entrega está pronta>
   - **Acesso:** <instância DEV, dados de teste, credenciais de quem>
   ```

2. Entre a linha 19 (`**Status:** Planejamento`) e a 20 (`**Dependências:** …`), acrescente:

   ```text
   **Responsável:** <pessoa ou equipe que responde pela frente>
   **Coordenação:** <PLAN de coordenação como PLAN_PF_SLUG@sha7, ou "nenhuma">
   ```

### 1.2 `docs/process/PLAN_GUIDE.md` (origem: `tpl:docs/process/PLAN_GUIDE.md:15`, `:18`, `:49-50`, `:57`, `:406`, `:446` e `:457`)

De baixo para cima:

1. Depois da linha 417, o item `Mudança inclui app UI5 → …` do §9, acrescente:

   ```text
   - [ ] Coordenação ou executor de fora do time interno → seção 10 *Contrato da frente* presente ([ACORDO_DE_ENTREGA.md](ACORDO_DE_ENTREGA.md) §3)
   ```

2. Linha 407, no §9: `Cabeçalho completo (Status, Dependências, Escopo, Arquivos afetados)` passa a `Cabeçalho completo (Status, Responsável, Coordenação, Dependências, Escopo, Arquivos afetados)`. O PLAN pede "o item do §9"; a origem muda as duas linhas do §9 que tratam do acordo, e esta acompanha o bloco de cabeçalho do §3.1, cujos campos são todos obrigatórios.
3. Linha 369, no §7: ao fim do parágrafo, depois de ``movido para `docs/work/done/`.``, acrescente, com um espaço antes:

   ```text
   Na frente que recebe só o PROMPT, a nota de fecho é de quem coordena, no PLAN de coordenação, depois da última frente; a frente deixa o que a execução revelou nos findings do PROMPT ([ACORDO_DE_ENTREGA.md](ACORDO_DE_ENTREGA.md) §4).
   ```

4. Linha 54, no §3.1: ao fim do parágrafo `Todos os campos são obrigatórios. …`, acrescente, com um espaço antes:

   ```text
   `Responsável` e `Coordenação` vêm do [ACORDO_DE_ENTREGA.md](ACORDO_DE_ENTREGA.md) §2; com coordenação ou executor de fora do time interno, o PLAN preenche também a seção condicional *Contrato da frente* (acordo §3).
   ```

5. No bloco de cabeçalho do §3.1, entre a linha 47 (`**Status:** Planejamento | Planejado | Executado`) e a 48, acrescente:

   ```text
   **Responsável:** pessoa ou equipe que responde pela frente
   **Coordenação:** PLAN de coordenação com a versão, ou "nenhuma"
   ```

6. Depois da linha 17, no §1, acrescente o item "Onde mora". A origem liga para a própria cópia do esqueleto de coordenação, que não existe aqui; a referência passa a ser a do repositório de planejamento:

   ```text
   - Onde mora: o PLAN da frente vive no repositório onde ela é executada; o que coordena mais de uma frente vive no repositório de planejamento, com o esqueleto `pf:docs/process/templates/TEMPLATE_PLAN_COORDENACAO.md` ([ACORDO_DE_ENTREGA.md](ACORDO_DE_ENTREGA.md) §1 e §4).
   ```

7. Linha 15, no §1: ao fim do item `Par com sufixo idêntico: …`, acrescente, com um espaço antes:

   ```text
   Frente de uma coordenação que recebe só o PROMPT não tem PLAN par: o PLAN dela é o de coordenação ([ACORDO_DE_ENTREGA.md](ACORDO_DE_ENTREGA.md) §4).
   ```

Ficam de fora, por não estarem no escopo do PLAN: o §2, o §4b e as linhas de capacidade de IA (1.8.0); o mapeamento do §3, a frase do §5.3 e as fontes do §10 (1.9.0).

### 1.3 `.claude/skills/new-plan/SKILL.md` (origem: `tpl:.claude/skills/new-plan/SKILL.md:20`, `:35` e `:47`)

De baixo para cima:

1. Linhas 54, 49, 48 e 47: os passos 9, 8, 7 e 6 passam a 10, 9, 8 e 7.
2. Depois da linha 44, a linha `## 9. Frontend — app UI5` da tabela de preenchimento, acrescente:

   ```text
      | `## 10. Contrato da frente` | Acordo §3 — manter só com coordenação ou executor de fora do time interno; senão apagar a seção inteira |
   ```

3. Linha 34, a do cabeçalho na tabela, passa a:

   ```text
      | Cabeçalho (`TL;DR`, `Status`, `Responsável`, `Coordenação`, `Dependências`, `Escopo`, `Arquivos afetados`) | §3.1 — todos os campos obrigatórios; nasce com `Status: Planejamento`; `Responsável` e `Coordenação` pelo acordo §2 |
   ```

4. Linhas 30, 29 e 28: os passos 5, 4 e 3 passam a 6, 5 e 4. O passo da cópia do template mantém a frase do PLAN de revisão, que é adaptação local.
5. Na linha 20, antes de `2. **Verificar colisão de nome:**`, que passa a 3, insira o passo:

   ```text
   2. **Decidir onde o PLAN mora** — pelo [acordo de entrega](../../../docs/process/ACORDO_DE_ENTREGA.md) §1: trabalho de uma frente fica neste repositório, com `TEMPLATE_PLAN.md`; trabalho com mais de uma frente vira PLAN de coordenação no repositório de planejamento, com `TEMPLATE_PLAN_COORDENACAO.md`, e cada frente recebe o seu PLAN ou só o PROMPT (acordo §4).
   ```

### Validação da Etapa 1

**Estática:**

- [ ] `grep -c "Responsável:" docs/process/templates/TEMPLATE_PLAN.md` → 1
- [ ] `grep -c "^## 10. Contrato da frente" docs/process/templates/TEMPLATE_PLAN.md` → 1
- [ ] `grep -c "^## " docs/process/templates/TEMPLATE_PLAN.md` → 11
- [ ] `grep -c "Coordenação:" docs/process/PLAN_GUIDE.md` → 1
- [ ] `grep -c "Onde mora" docs/process/PLAN_GUIDE.md` → 1
- [ ] `grep -c "recebe só o PROMPT" docs/process/PLAN_GUIDE.md` → 2
- [ ] `grep -c "Contrato da frente" docs/process/PLAN_GUIDE.md` → 2
- [ ] `grep -c "ACORDO_DE_ENTREGA" docs/process/PLAN_GUIDE.md` → 6
- [ ] `grep -c "Decidir onde o PLAN mora" .claude/skills/new-plan/SKILL.md` → 1
- [ ] `grep -c "## 10. Contrato da frente" .claude/skills/new-plan/SKILL.md` → 1
- [ ] `grep -c "^[0-9]*\. \*\*" .claude/skills/new-plan/SKILL.md` → 10
- [ ] Aceite do PLAN: `grep -c "Coordenação:" docs/process/templates/TEMPLATE_PLAN.md` → 1
- [ ] Aceite do PLAN: `grep -c "Contrato da frente" docs/process/templates/TEMPLATE_PLAN.md` → ≥ 1
- [ ] Aceite do PLAN: `grep -c "ACORDO_DE_ENTREGA" .claude/skills/new-plan/SKILL.md` → ≥ 1
- [ ] `node scripts/lint-doc-links.js` → `[lint:doc-links] OK`

**Runtime:** n/a (only static) — esqueleto, guia e skill; a prova de máquina roda na ETAPA 6.

---

## ETAPA 2 — A frente que recebe só o PROMPT nas skills, no guia, no template e no README (Complexidade: Baixa)

**Arquivos:** `.claude/skills/new-prompt/SKILL.md`, `.claude/skills/run-prompt/SKILL.md`, `docs/process/PROMPT_GUIDE.md` (alteração preexistente: Diretiva 9), `docs/process/templates/TEMPLATE_PROMPT.md`, `docs/work/README.md`

Absorver só os pontos do item 2 do escopo do PLAN, verbatim da origem. Ficam de fora a nota da **Ref** do TEMPLATE_PROMPT e o item de caminhos da `new-prompt` — a regra já está no PROMPT_GUIDE, linhas 71 e 72 — e tudo o que é da 1.8.0.

### 2.1 `.claude/skills/new-prompt/SKILL.md` (origem: `tpl:.claude/skills/new-prompt/SKILL.md:8`, `:12` e `:13`)

De baixo para cima, as três linhas passam às da origem:

- Linha 13:

  ```text
  2. O PLAN está aprovado: `grep -n "Status:" docs/work/PLAN_<DOMINIO>_<SLUG>.md` → `Planejado`; na frente que recebe só o PROMPT, o Status é o do PLAN de coordenação. PLAN em `Planejamento` não gera PROMPT (PLAN_GUIDE §7); em dúvida, devolver ao operador.
  ```

- Linha 12:

  ```text
  1. O PLAN de origem existe: `ls docs/work/PLAN_<DOMINIO>_<SLUG>.md`. Frente de uma coordenação que recebe só o PROMPT tem como PLAN o de coordenação, lido no repositório de planejamento e citado na **Ref** por `<id>:caminho` com a versão ([acordo de entrega](../../../docs/process/ACORDO_DE_ENTREGA.md) §4); o sufixo do PROMPT é o da frente.
  ```

- Linha 8:

  ```text
  Cria `docs/work/PROMPT_<DOMINIO>_<SLUG>.md` (mesmo sufixo do PLAN; na frente que recebe só o PROMPT, o sufixo da frente — pré-condição 1) transformando as decisões do PLAN em instruções executáveis, conforme o [PROMPT_GUIDE.md](../../../docs/process/PROMPT_GUIDE.md) — o PROMPT executa, não re-decide.
  ```

### 2.2 `.claude/skills/run-prompt/SKILL.md` (origem: `tpl:.claude/skills/run-prompt/SKILL.md:17`)

A linha 17 passa a:

```text
2. PLAN par aprovado: `grep -n "Status:" docs/work/PLAN_<NOME>.md` → `Planejado`. `Planejamento` → abortar (não aprovado — [PLAN_GUIDE.md](../../../docs/process/PLAN_GUIDE.md) §7); `Executado` → abortar (entrega já fechada). PLAN ausente do par: se a **Ref** cita um PLAN de coordenação, a frente recebe só o PROMPT ([acordo de entrega](../../../docs/process/ACORDO_DE_ENTREGA.md) §4) e o Status é lido nele, com a mesma regra; senão, perguntar ao operador.
```

### 2.3 `docs/process/PROMPT_GUIDE.md`, §7.2(c) (origem: `tpl:docs/process/PROMPT_GUIDE.md:442`)

Depois da linha 426, a nota `  > **PLAN compartilhado:** …`, acrescente:

```text
  > Frente que recebe só o PROMPT: não há PLAN par neste repositório; move-se só o PROMPT, e o PLAN de coordenação fica com quem coordena ([ACORDO_DE_ENTREGA.md](ACORDO_DE_ENTREGA.md) §4).
```

### 2.4 `docs/process/templates/TEMPLATE_PROMPT.md`, N+1.3 (origem: `tpl:docs/process/templates/TEMPLATE_PROMPT.md:262-263` e `:273`)

De baixo para cima:

1. Linha 226: ao fim, depois de `→ presentes`, acrescente ` (só o PROMPT, na frente que recebe só o PROMPT)`.
2. Depois da linha 216, a nota `  > **PLAN compartilhado:** …`, acrescente:

   ```text
     >
     > Frente que recebe só o PROMPT: não há PLAN par neste repositório; move-se só o PROMPT, e o PLAN de coordenação fica com quem coordena (acordo de entrega §4).
   ```

### 2.5 `docs/work/README.md` (origem: `tpl:docs/work/README.md:30`, `:44`, `:63` e `:66`)

O README local segue o do template nos §1 a §4 (o §5, de anexos, é local), então a exceção entra. A origem aplica a exceção do §2 também no item 5 do §3, e ele entra junto, para o §3 não contradizer o §2. De baixo para cima:

1. Linha 66: `nomes intactos.` passa a `nomes intactos (na exceção do §2, só o PROMPT).`
2. Linha 63: ao fim, acrescente ` Na exceção do §2, a nota é de quem coordena, no PLAN de coordenação, e a frente deixa o que a execução revelou nos findings do PROMPT.`
3. Linha 44: `com os nomes intactos.` passa a `com os nomes intactos; na exceção do §2, só o PROMPT.`
4. Depois da linha 30, acrescente:

   ```text
   - Exceção: a frente de uma coordenação que recebe só o PROMPT não tem PLAN par neste repositório; o PLAN dela é o de coordenação, e só o PROMPT segue o fluxo abaixo ([`../process/ACORDO_DE_ENTREGA.md`](../process/ACORDO_DE_ENTREGA.md) §4).
   ```

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "só o PROMPT" .claude/skills/new-prompt/SKILL.md` → 3
- [ ] `grep -c "só o PROMPT" .claude/skills/run-prompt/SKILL.md` → 1
- [ ] `grep -c "move-se só o PROMPT" docs/process/PROMPT_GUIDE.md` → 1
- [ ] `grep -c "ACORDO_DE_ENTREGA" docs/process/PROMPT_GUIDE.md` → 3
- [ ] `grep -c "move-se só o PROMPT" docs/process/templates/TEMPLATE_PROMPT.md` → 1
- [ ] `grep -c "na frente que recebe só o PROMPT)" docs/process/templates/TEMPLATE_PROMPT.md` → 1
- [ ] `grep -c "recebe só o PROMPT" docs/work/README.md` → 1
- [ ] `grep -c "exceção do §2" docs/work/README.md` → 3
- [ ] Verbatim da origem: `for n in 8 12 13; do diff <(sed -n ${n}p .claude/skills/new-prompt/SKILL.md) <(sed -n ${n}p "$TPL/.claude/skills/new-prompt/SKILL.md"); done` → sem saída; `diff <(sed -n 17p .claude/skills/run-prompt/SKILL.md) <(sed -n 17p "$TPL/.claude/skills/run-prompt/SKILL.md")` → sem saída
- [ ] Aceite do PLAN: `grep -ci "só o PROMPT" .claude/skills/new-prompt/SKILL.md .claude/skills/run-prompt/SKILL.md` → ≥ 1 em cada
- [ ] `node scripts/lint-doc-links.js` → `[lint:doc-links] OK`

**Runtime:** n/a (only static) — skills, guia e template; a prova de máquina roda na ETAPA 6.

---

## ETAPA 3 — `AGENTS.md` e `ORIGEM.md` (Complexidade: Baixa)

**Arquivos:** `AGENTS.md` e `docs/process/ORIGEM.md`, os dois com alteração preexistente (Diretiva 9)

### 3.1 `AGENTS.md`, seção "Antes de editar", linha 52

O parágrafo do acordo passa a valer para todo PLAN e mantém a frase da transição. A linha 52 passa a:

```text
Todo PLAN segue o [acordo de entrega](docs/process/ACORDO_DE_ENTREGA.md): o cabeçalho com `Responsável` e `Coordenação` (§2) vale sempre, e trabalho que toca outro repositório segue também os §4 e §5 — cada PROMPT edita só o repositório em que roda, com cwd na raiz dele, e o que coordena mais de uma frente vive no repositório de planejamento. Os PLANs e PROMPTs que já estavam vivos terminam na regra em que nasceram.
```

A exceção do IA-F2c não entra aqui: ela vive só no `PLAN_CTX_IA_NARRATIVA` (P2, R7).

### 3.2 `docs/process/ORIGEM.md` (D3)

1. Nas oito linhas da tabela que esta frente toca, a coluna Versão passa de `1.7.0` para o texto abaixo, sem as crases:

   | Linha | Arquivo local | Versão |
   |---|---|---|
   | 46 | `.claude/skills/run-prompt/SKILL.md` | `1.7.0 + FASE 1, item 2, da 1.9.0` |
   | 45 | `.claude/skills/new-prompt/SKILL.md` | `1.7.0 + primeira linha e pré-condições 1 e 2 da 1.9.0` |
   | 44 | `.claude/skills/new-plan/SKILL.md` | `1.7.0 + passo 2 e linhas do acordo na tabela de preenchimento da 1.9.0` |
   | 28 | `docs/work/README.md` | `1.7.0 + frente que recebe só o PROMPT nos §2 a §4 da 1.9.0` |
   | 17 | `docs/process/templates/TEMPLATE_PROMPT.md` | `1.7.0 + frente que recebe só o PROMPT no N+1.3 da 1.9.0` |
   | 16 | `docs/process/templates/TEMPLATE_PLAN.md` | `1.7.0 + cabeçalho e *Contrato da frente* da 1.9.0 (seção 10 aqui, 11 na origem)` |
   | 14 | `docs/process/PROMPT_GUIDE.md` | `1.7.0 + acordo da 1.9.0 no §3 e no §7.2(c)` |
   | 13 | `docs/process/PLAN_GUIDE.md` | `1.7.0 + acordo da 1.9.0 nos §1, §3.1, §4, §7 e §9` |

2. Na linha 7, a frase `Da 1.9.0 vieram, além do acordo, as linhas 71 e 72 do PROMPT_GUIDE e a frase do PLAN_GUIDE §4 sobre backend e frontend em repositórios separados.` passa a:

   ```text
   Cópia que recebeu só parte de uma versão posterior traz na coluna Versão a base e o que veio depois, como `1.7.0 + … da 1.9.0`; nenhuma diz uma versão que não recebeu inteira.
   ```

O `TEMPLATE_VERSION` continua `1.7.0`: a absorção é parcial (D3).

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "ACORDO_DE_ENTREGA" AGENTS.md` → 1
- [ ] `grep -c "Todo PLAN segue o" AGENTS.md` → 1
- [ ] `grep -c "terminam na regra em que nasceram" AGENTS.md` → 1
- [ ] `grep -c "1.7.0 + " docs/process/ORIGEM.md` → 9
- [ ] `grep -c "1.7.0 .$" docs/process/ORIGEM.md` → 37
- [ ] `grep -c "linhas 71 e 72" docs/process/ORIGEM.md` → 0
- [ ] `head -c 5 TEMPLATE_VERSION` → `1.7.0`

**Runtime:** n/a (only static) — instrução de agente e registro de origem.

---

## ETAPA 4 — Os registros de dívida fecham a conta (Complexidade: Baixa)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` e `docs/debt/DIVIDAS_PENDENTES.md`, os dois com alteração preexistente (Diretiva 9); `docs/debt/DIVIDAS_REPRESADAS.md` só lido

A ETAPA 0 mostrou os conjuntos fechando: 86 IDs no corpo, iguais à união sem repetição de 83 acionáveis, 0 aguardando decisão e 3 represadas. Corrigem-se só o declarado e o índice, e nenhuma entrada de DT muda além das três linhas com `../mav-` (Diretiva 10). De baixo para cima:

### 4.1 Referência a outro repositório (acordo §5): CONSOLIDADA, linhas 979, 962 e 959

1. Linha 979, `DT-CTX-TEMPLATE-RETRO-PENDENTE-01`: o critério de aceite vira proposta ao template, e a dívida continua aberta, com a prioridade `🟢 Baixa` da linha 980 e o resto da entrada como estão. A linha passa a:

   ```text
   - **Critério de aceite (conferível):** a proposta ao template — as três entradas no `tpl:docs/process/CHANGELOG.md` e o `tpl:TEMPLATE_VERSION` sem a lista de pendências — aceita e entregue pelo próprio template; este repositório propõe e não edita o template ([acordo de entrega](../process/ACORDO_DE_ENTREGA.md) §5).
   ```

2. Linhas 962 e 959, `DT-CTX-FERRAMENTAL-NAVEGADOR-01`; o resto de cada linha fica:

   ```text
   962 ANTES:  - **Critério de aceite (conferível):** `ls ../mav-context-engine-shell/tools/navegador/` → existe, com self-test, …
   962 DEPOIS: - **Critério de aceite (conferível):** `ctx-shell:tools/navegador/` existe, com self-test, …
   959 ANTES:  … enquanto `../mav-context-engine-shell/tools/navegador/` não existir. …
   959 DEPOIS: … enquanto `ctx-shell:tools/navegador/` não existir. …
   ```

### 4.2 Totais declarados: CONSOLIDADA, linhas 81, 76, 75 e 72; PENDENTES, linha 19

O comando de cada contagem no bloco conferível não muda; mudam os números:

```text
CONSOLIDADA 81:  **79 + 0 + 3 = 82.**             →  **83 + 0 + 3 = 86.**
CONSOLIDADA 76:  # 79 — acionáveis                 →  # 83 — acionáveis
CONSOLIDADA 75:  # 82 — o corpo                    →  # 86 — o corpo
CONSOLIDADA 72:  **Total: 82 DTs ativas**          →  **Total: 86 DTs ativas**
PENDENTES 19:    ## 1. ✅ Acionável agora — 82 DTs  →  ## 1. ✅ Acionável agora — 83 DTs
```

### 4.3 Índice da CONSOLIDADA: linhas 70, 50 e 45

1. Depois da linha 70 (§37), acrescente:

   ```text
   | [§38](#38--narrativa-de-evidência-com-fundamentação-documental-prompt_ctx_ia_narrativa_grounding) | Narrativa de evidência com fundamentação documental (PROMPT_CTX_IA_NARRATIVA_GROUNDING) | ativa | 2 |
   | [§39](#39--rolagem-da-transcrição-do-ctx-copilot-reportado-em-2026-09-29) | Rolagem da transcrição do ctx-copilot (reportado em 2026-09-29) | ativa | 1 |
   ```

2. Linha 50 (§16): a última célula, `2`, passa a `3` — a seção tem três entradas.
3. Linha 45 (§11): a última célula, `1`, passa a `1 (represada)` — a única entrada da seção está represada, como a da §2.

### Validação da Etapa 4

**Estática:**

- [ ] Aceite do PLAN: `grep -n '\.\./mav-' docs/debt/*.md` → sem saída
- [ ] `grep -c "ctx-shell:tools/navegador/" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 2
- [ ] `grep -c "tpl:docs/process/CHANGELOG.md" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 1
- [ ] `grep -n "Prioridade .* Baixa\*\* — não bloqueia entrega" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 982, a 980 de antes depois das duas linhas novas do índice; `grep -n "DT-CTX-TEMPLATE-RETRO-PENDENTE-01" docs/debt/DIVIDAS_PENDENTES.md` → 40, com `🟢 Baixa`
- [ ] `grep -c "Total: 86 DTs ativas" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 1
- [ ] `grep -c "83 + 0 + 3 = 86" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 1
- [ ] `grep -c "Acionável agora — 83 DTs" docs/debt/DIVIDAS_PENDENTES.md` → 1
- [ ] `grep -c "^### " docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 86
- [ ] `grep -c "^. DT-" docs/debt/DIVIDAS_PENDENTES.md` → 83
- [ ] `grep -c "^. DT-" docs/debt/DIVIDAS_REPRESADAS.md` → 3
- [ ] `grep -c "^## §" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 31
- [ ] `grep -c "^. \[§" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 31
- [ ] `grep -c "ativa . 1 (represada)" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 2
- [ ] Aceite do PLAN — as contagens do bloco conferível fechando com o total declarado, uma linha de índice por seção `## §` e os conjuntos iguais aos da linha de base: `node "$RASCUNHO/conjuntos-divida.js" . "$RASCUNHO/linha-de-base"` → para a árvore,

  ```text
  == arvore
  corpo=86 acionaveis=83 decisao=0 represadas=3 soma=86 | Total declarado=86 titulo da secao 1=83
  duplicados=[] corpo-uniao=[] uniao-corpo=[]
  secoes=31 linhas do indice=31 soma do indice=86 | sem linha=[] contagem divergente=[]
  ```

  e `so na arvore=[] so na base=[]` nas quatro linhas de comparação: nenhuma DT entrou nem saiu.
- [ ] `diff "$RASCUNHO/linha-de-base/docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → só as linhas 45, 50, 72, 75, 76, 81, 959, 962 e 979 da linha de base mudam, e duas entram depois da 70; o mesmo `diff` na PENDENTES → só a linha 19; `cmp "$RASCUNHO/linha-de-base/docs/debt/DIVIDAS_REPRESADAS.md" docs/debt/DIVIDAS_REPRESADAS.md` → sem saída

**Runtime:** n/a (only static) — registros de dívida; a conferência de conjuntos é leitura.

---

## ETAPA 5 — Encaminhamento do IA-F2c (Complexidade: Baixa)

**Arquivos:** `docs/work/PLAN_CTX_IA_NARRATIVA.md`, PLAN vivo ainda não versionado (Diretiva 9)

A exceção da P2 entra só neste PLAN e só para o IA-F2c (R7). Nada de IA se implementa, nenhum PROMPT do IA-F2c é derivado, e o cabeçalho, as seções 0 a 7 e as linhas do IA-F2a e do IA-F2b ficam como estão. De baixo para cima, com as âncoras da ETAPA 0.3:

### 5.1 §9: nota de destino, depois da linha 623 (`## 9. Frontend — app UI5`)

Entre a linha 623 e a `### 9.1 Posicionamento`, acrescente o bloco, com uma linha em branco antes e outra depois:

```text
> **Destino — executado no `ctx-shell`.** O IA-F2c é executado no `ctx-shell`, por um PLAN de coordenação em `pf` e um PLAN da frente no shell (exceção do §8). O PLAN da frente basta para executar sem ler o código deste repositório e reaproveita a especificação funcional desta seção (§9.1 a §9.8), sem transcrevê-la inteira.
>
> **Dependências reais.** Do IA-F2a, já entregues: `composeNarrative` e `aiFactsheet`, documentados no [07_IA_Copiloto.md](../api/07_IA_Copiloto.md) §12 e §13. Do IA-F2b, ainda inexistentes no serviço e no documento: `requestReport`, `getReportDownloadUrl` e `AiReports`.
>
> **Gatilho para abrir a coordenação do IA-F2c.** `ls docs/work/done/PROMPT_CTX_IA_NARRATIVA_RELATORIO.md` existe, e os cinco contratos — `composeNarrative`, `aiFactsheet`, `requestReport`, `getReportDownloadUrl` e `AiReports` — estão no [07_IA_Copiloto.md](../api/07_IA_Copiloto.md) e no `docs/api/openapi/ai-assist.v1.json`.
```

### 5.2 §8: ETAPAs 10 e 9 da ordem de execução, linhas 619 e 618

- Linha 619 (ETAPA 10, que passa a validar só este repositório):

  ```text
  | 10 | Registries de DT (o que sobrar, nos dois no mesmo ato) e rodada de validação deste repositório vs baseline; a validação do shell é da frente do shell | `docs/debt/*` |
  ```

- Linha 618 (ETAPA 9):

  ```text
  | 9 | IA-F2c, frente do `ctx-shell` (exceção acima): app (§9), bancada, rebuild de `dist/` e porta de runtime, executados lá; nenhuma execução deste repositório edita o shell | `ctx-shell:apps/ctx-copilot/*`, `ctx-shell:tools/test-verbos-runtime.js` |
  ```

### 5.3 §8: a exceção, depois da linha 605 (o parágrafo "Por que esta decomposição")

Acrescente uma linha em branco e o parágrafo:

```text
**Exceção de transição — o IA-F2c é frente do `ctx-shell`.** Por decisão do operador, registrada como premissa P2 do PLAN de coordenação `pf:docs/work/PLAN_PF_CONSOLIDACAO_CAMADA_DE_TRABALHO.md`, o IA-F2c é exceção à regra de transição que deixa os PLANs e PROMPTs vivos terminarem na regra em que nasceram: este repositório entrega os contratos, e a implementação de frontend é executada no `ctx-shell`. A exceção vale só para o IA-F2c; o IA-F2a e o IA-F2b continuam neste repositório como estão, e nenhuma execução deste repositório edita o shell. Destino, dependências reais e gatilho: §9.
```

### 5.4 §8: a linha do IA-F2c, 603

A linha passa a:

```text
| **IA-F2c** — frente do `ctx-shell` (exceção abaixo) | `ctx-copilot`: aba Narrativa, lista Relatórios, diálogo Sobre a IA, verbos, i18n, bancada, rebuild; porta de runtime com roteiro máquina × juízo — executado no `ctx-shell`, e nenhuma execução deste repositório edita o shell | IA-F2a + IA-F2b | ~450 |
```

O nome do PROMPT do IA-F2c sai da linha: ele não é derivado neste repositório, e o nome da frente do shell é da coordenação que o abrir.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -c "ctx-shell" docs/work/PLAN_CTX_IA_NARRATIVA.md` → 4
- [ ] Aceite do PLAN: `grep -c "ctx-shell" docs/work/PLAN_CTX_IA_NARRATIVA.md` → ≥ 1
- [ ] `grep -c "PLAN_PF_CONSOLIDACAO_CAMADA_DE_TRABALHO" docs/work/PLAN_CTX_IA_NARRATIVA.md` → 1
- [ ] `grep -c "nenhuma execução deste repositório edita o shell" docs/work/PLAN_CTX_IA_NARRATIVA.md` → 3
- [ ] `grep -c "PROMPT_CTX_IA_NARRATIVA_COPILOTO" docs/work/PLAN_CTX_IA_NARRATIVA.md` → 0
- [ ] `grep -c "rodada de validação deste repositório" docs/work/PLAN_CTX_IA_NARRATIVA.md` → 1
- [ ] `grep -c "PROMPT_CTX_IA_NARRATIVA_RELATORIO.md" docs/work/PLAN_CTX_IA_NARRATIVA.md` → 1
- [ ] `grep -c "Dependências reais" docs/work/PLAN_CTX_IA_NARRATIVA.md` → 1
- [ ] `grep -c "EXECUTADA e ARQUIVADA em 2026-09-29" docs/work/PLAN_CTX_IA_NARRATIVA.md` → 1
- [ ] `grep -c "^\*\*Status:\*\* Planejado" docs/work/PLAN_CTX_IA_NARRATIVA.md` → 1
- [ ] `diff <(sed -n '1,602p' "$RASCUNHO/linha-de-base/docs/work/PLAN_CTX_IA_NARRATIVA.md") <(sed -n '1,602p' docs/work/PLAN_CTX_IA_NARRATIVA.md)` → sem saída: cabeçalho, seções 0 a 7 e as linhas do IA-F2a e do IA-F2b intactos
- [ ] `node scripts/lint-doc-links.js` → `[lint:doc-links] OK`

**Runtime:** n/a (only static) — PLAN vivo; nada do IA-F2c se executa aqui.

---

## ETAPA 6 — Validação consolidada e revisão do próprio diff (Complexidade: Baixa)

**Arquivos:** somente execução e leitura.

Lints e suíte uma vez, no fim (P5). A linha de base é a da ETAPA 0; só contam regressões introduzidas aqui. Nada de build, deploy ou instância (P8): a entrega não tem código.

**Runtime (obrigatória) — prova de máquina:**

- [ ] `node scripts/gen-index.js --check` → `[gen-index] OK — docs/INDEX.md em dia (135 documento(s) + 126 em work/done/)`: nenhuma ETAPA criou nem moveu documento
- [ ] Aceite do PLAN: `npm run lint:docs` → exit 0, com o `check-prompt-validacoes`: `[lint:doc-links] OK`, `[check-prompt-validacoes] 4 PROMPT(s)` (os três vivos e este), `[lint:regra-uma-sede] OK — 1133 regra(s) em 52 documento(s)` e `[gen-index] OK`
- [ ] `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_CONSOLIDACAO_DO_ACORDO.md` → `OK — as validações de docs/work/PROMPT_CTX_CONSOLIDACAO_DO_ACORDO.md conferem com a árvore de hoje.`: todo `grep -c` com seta deste PROMPT, ETAPA 0 incluída, confere com a árvore transformada
- [ ] Aceite do PLAN: `npm test` → exit 0 e `81 suíte(s): 80 pass, 0 fail, 1 skip` ou melhor, uma vez; `Cannot find module` é falha de ambiente, não resultado
- [ ] `node "$RASCUNHO/conjuntos-divida.js" . "$RASCUNHO/linha-de-base"` → a saída da Validação da Etapa 4
- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/ app/ mta.yaml | wc -l` → 2, igual à linha de base: a entrega não toca código

**Revisão do próprio diff (P5), contra a linha de base da ETAPA 0.5:**

- [ ] `for f in $LISTA; do diff -u "$RASCUNHO/linha-de-base/$f" "$f"; done` → só os trechos prescritos nas ETAPAs 1 a 5; `docs/INDEX.md`, `docs/debt/DIVIDAS_REPRESADAS.md` e a RESOLVIDA sem diferença
- [ ] `sha256sum -c "$RASCUNHO/vivos.sha256"` → `FAILED` só em `docs/work/PLAN_CTX_IA_NARRATIVA.md`: nenhum outro PLAN ou PROMPT vivo mudou
- [ ] `git status --short -- $LISTA` → as nove linhas da ETAPA 0.2 e mais ` M` em `.claude/skills/new-plan/SKILL.md`, `.claude/skills/new-prompt/SKILL.md`, `.claude/skills/run-prompt/SKILL.md`, `docs/process/templates/TEMPLATE_PLAN.md`, `docs/process/templates/TEMPLATE_PROMPT.md` e `docs/work/README.md`; `git status --short | wc -l` → 85, as 79 da ETAPA 0.2 e estes seis
- [ ] Varredura de caractere invisível (U+200B a U+200F, U+FEFF) e de mojibake (UTF-8 relido como Latin-1, como o de `ç`, `ã`, `é` e do travessão) nos arquivos tocados e neste PROMPT, com o padrão escrito em escapes: `LC_ALL=C.UTF-8 grep -nP '[\x{200B}-\x{200F}\x{FEFF}]|\x{00C3}[\x{00A3}\x{00A7}\x{00A9}]|\x{00E2}\x{20AC}' $LISTA docs/work/PROMPT_CTX_CONSOLIDACAO_DO_ACORDO.md` → sem saída

**Após concluir:** registrar nos findings as linhas de saída.

---

## ETAPA 7 — Sincronização de registries de dívida e arquivamento do PROMPT (Complexidade: Trivial)

**Arquivos:** `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` (alteração preexistente: Diretiva 9), este PROMPT, `docs/INDEX.md` (gerado)

> Última etapa, sempre. **Operações git (commit/branch/push/PR/merge) NUNCA são etapa** — são exclusivas do operador humano; o PROMPT termina aqui, com registries sincronizados e checklist verde. Frente que recebe só o PROMPT: não há PLAN par neste repositório; só este PROMPT vai para `done/`, e o PLAN de coordenação e a nota de fecho ficam com quem coordena (D1).

### 7.0 Inventário de `PENDENTE-CONSUMIDOR` — nada é herdado (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/ app/ mta.yaml` → as duas linhas da linha de base, `db/schema.cds:79` (`IA-F5`) e `db/schema.cds:110` (`F5b`), de outras frentes; esta entrega não cria símbolo nem marcador.

### 7.1 Dívidas

- [ ] Esta entrega não resolve, não abre e não reclassifica dívida (Diretiva 10): N+1.1 e N+1.2 do template não se aplicam. Dívida nova que a execução revelar entra nos dois registros no mesmo ato, nos findings, e as contagens da ETAPA 4 se refazem com ela.

### 7.2 Marco de execução na RESOLVIDA

1. Ao fim do arquivo, depois da §70, acrescente uma linha em branco e a seção, com a data da execução e as contagens da ETAPA 6:

   ```text
   ## §71 — Consolidação do acordo de entrega (PROMPT_CTX_CONSOLIDACAO_DO_ACORDO)

   **Marco de execução — <AAAA-MM-DD>.** Nenhuma dívida fechou nem abriu. <Uma a duas frases: o que a frente mudou.> ETAPA 6: <linhas de saída do `npm run lint:docs`, do `check-prompt-validacoes --prompt` e do `npm test`>.
   ```

2. No índice, depois da linha 100 (§70), acrescente:

   ```text
   | [§71](#71--consolidação-do-acordo-de-entrega-prompt_ctx_consolidacao_do_acordo) | Consolidação do acordo de entrega (PROMPT_CTX_CONSOLIDACAO_DO_ACORDO) | 0 (marco) |
   ```

### 7.3 Arquivamento do PROMPT (somente com as 3 portas do DoD atravessadas — checklist verde, suíte verde, runtime executado sem `DT-VALIDATION-RUNTIME-PENDING` ativa — e registries sincronizados)

- [ ] `mv docs/work/PROMPT_CTX_CONSOLIDACAO_DO_ACORDO.md docs/work/done/`
- [ ] `node scripts/gen-index.js` — regenera o índice com o PROMPT em `done/`
- [ ] Links cruzados: este PROMPT cita caminhos só em crase, e nenhum documento liga para ele: `grep -rln "work/PROMPT_CTX_CONSOLIDACAO_DO_ACORDO" docs/ srv/ test/ | grep -v "/done/"` → sem saída
- [ ] Triagem da última ETAPA: `node scripts/check-prompt-validacoes.js --prompt docs/work/done/PROMPT_CTX_CONSOLIDACAO_DO_ACORDO.md` → `OK — as validações de docs/work/done/PROMPT_CTX_CONSOLIDACAO_DO_ACORDO.md conferem com a árvore de hoje.`
- [ ] DoD parcial? **NÃO mover** — nota no cabeçalho: `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`

### Validação da Etapa 7

- [ ] `ls docs/work/PROMPT_CTX_CONSOLIDACAO_DO_ACORDO.md` → inexistente; `ls docs/work/done/PROMPT_CTX_CONSOLIDACAO_DO_ACORDO.md` → existe
- [ ] `grep -n "^## §71 — Consolidação do acordo de entrega" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → uma linha; `grep -n "^| \[§71\]" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → 101
- [ ] `node scripts/gen-index.js --check` → `[gen-index] OK — docs/INDEX.md em dia (134 documento(s) + 127 em work/done/)`
- [ ] `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas, linha de base e ferramenta de leitura (bloqueador) | Baixa | somente leitura; rascunho da sessão |
| 1 | Geradores de PLAN com o cabeçalho e o contrato da frente | Baixa | `docs/process/templates/TEMPLATE_PLAN.md`, `docs/process/PLAN_GUIDE.md`, `.claude/skills/new-plan/SKILL.md` |
| 2 | A frente que recebe só o PROMPT | Baixa | `.claude/skills/new-prompt/SKILL.md`, `.claude/skills/run-prompt/SKILL.md`, `docs/process/PROMPT_GUIDE.md`, `docs/process/templates/TEMPLATE_PROMPT.md`, `docs/work/README.md` |
| 3 | `AGENTS.md` e `ORIGEM.md` | Baixa | `AGENTS.md`, `docs/process/ORIGEM.md` |
| 4 | Os registros de dívida fecham a conta | Baixa | `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md` |
| 5 | Encaminhamento do IA-F2c | Baixa | `docs/work/PLAN_CTX_IA_NARRATIVA.md` |
| 6 | Validação consolidada e revisão do próprio diff | Baixa | somente execução |
| 7 | Sync de registries de dívida + arquivamento do PROMPT | Trivial | RESOLVIDA, este PROMPT, `docs/INDEX.md` |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7. As ETAPAs 1 a 5 não dependem entre si; a 6 e a 7 dependem de todas.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | Habilitação pela D1. O PLAN de coordenação está `Planejado` (`pf:docs/work/PLAN_PF_CONSOLIDACAO_CAMADA_DE_TRABALHO.md:4`), e a frente `tpl` está executada: `tpl:docs/work/done/PLAN_PF_CAMADA_DE_TRABALHO.md`, com Status `Executado` na linha 4, e `tpl:docs/work/done/PROMPT_TPL_FECHO_CAMADA_DE_TRABALHO.md`. O template está em 1.9.0, e este repositório, em 1.7.0. As skills locais `new-prompt` e `run-prompt` parariam sem PLAN par, então a derivação e a execução seguiram as do template: pré-condições 1 e 2 da `new-prompt` e FASE 1, item 2, da `run-prompt`. | Nenhum. | Sem versionamento (P7), não houve conferência por git nem `DT-GIT-PREREQ`. |
| F2 | 0 | Info | P9: dos 16 arquivos da `LISTA`, nove têm alteração de outras entregas. Com ` M`: `AGENTS.md`, `docs/INDEX.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/process/PLAN_GUIDE.md`, `docs/process/PROMPT_GUIDE.md` e `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`. Com `??`: `docs/process/ORIGEM.md` e `docs/work/PLAN_CTX_IA_NARRATIVA.md`. `git status --short \| wc -l` dá 79. O `docs/INDEX.md` difere da linha de base da sessão só pela linha deste PROMPT, gravada pelo `gen:index` da derivação (passo 5 da `new-prompt`). | As edições desta frente são pontuais, sobre o diff pendente. | Linha de base própria em `$RASCUNHO/linha-de-base/`, com os 16 arquivos, e `vivos.sha256` dos 8 PLANs e PROMPTs vivos. |
| F3 | 0 | Info | O §1 do PLAN foi re-medido e confirmado por inteiro; nada sai da frente. Medido além do PLAN: os conjuntos de dívida já fecham. São 86 IDs no corpo, iguais à união de 83 acionáveis, 0 aguardando decisão e 3 represadas, sem repetição e sem ID em dois registros. A divergência está só no declarado: total 82, comentários 82 e 79, título 82 e soma `79 + 0 + 3 = 82`. Está também no índice: faltam a §38 e a §39, a §16 diz 2 para três entradas, e a §11 não marca a sua única DT como represada. | Nenhuma DT precisa mudar de registro para a conta fechar. | ETAPA 4: só o declarado e o índice. |
| F4 | 0 | Info | Decisões de derivação, todas pelo caminho conservador. (a) Do "item do §9" do PLAN_GUIDE entram as duas linhas do acordo no §9 da origem: o item de cabeçalho completo contradiria o bloco do §3.1 se ficasse sem os campos novos. (b) No `docs/work/README.md`, a exceção entra também no item 5 do §3, onde a origem a aplica, para o §3 não contradizer o §2. (c) Ficam fora, por não estarem em "só estes pontos": a nota da **Ref** do TEMPLATE_PROMPT e o item de caminhos da `new-prompt`, cuja regra já está no PROMPT_GUIDE, linhas 71 e 72; o mapeamento do §3, a frase do §5.3 e as fontes do §10 do PLAN_GUIDE; e tudo da 1.8.0. (d) A seção *Contrato da frente* é a 10 aqui, e a 11 na origem. (e) O "Onde mora" da origem liga para a cópia local do esqueleto de coordenação, que não existe aqui; a referência passa a `pf:docs/process/templates/TEMPLATE_PLAN_COORDENACAO.md`. | O `ORIGEM.md` declara o que veio e o que não veio (D3). | Nenhuma. |
| F5 | 0 | Info | Linha de base da derivação: `npm run lint:docs` com exit 0, `[lint:doc-links] OK — 3831 link(s) relativo(s) válidos em 306 arquivo(s) .md`, `[check-prompt-validacoes] 4 PROMPT(s), 87 validação(ões)`, `[lint:regra-uma-sede] OK — 1133 regra(s) em 52 documento(s)` e `[gen-index] OK — docs/INDEX.md em dia (135 documento(s) + 126 em work/done/)`. `PENDENTE-CONSUMIDOR`: 2 linhas. A derivação simulou as ETAPAs 1 a 5, em ordem, numa cópia da árvore fora do repositório. `check-prompt-validacoes --prompt` deu OK na árvore simulada, e `lint-doc-links`, `lint-regra-uma-sede` e `gen-index --check` passaram nela. | Nenhum. | Nenhuma. |
| F6 | 0 | Baixa | Na retomada, a ETAPA 0 foi re-rodada por inteiro, e houve uma única divergência fora dos três arquivos da ETAPA 1: `grep -n "IA-F2c" docs/work/PLAN_CTX_IA_NARRATIVA.md` devolve só a linha 603, e a 0.3 registra 603 e 687. A linha 687 cita `DT-VALIDATION-RUNTIME-PENDING-IA-F2C-01`, com C maiúsculo, e só casa com `grep -in`. O arquivo é idêntico, byte a byte, à linha de base desta sessão e à cópia da árvore feita antes da coordenação; o estado é o mesmo da derivação, e o que diverge é a transcrição do esperado, não uma premissa. | Nenhum: nenhuma edição usa a linha 687 como âncora, nenhuma validação conta `IA-F2c`, e as âncoras da ETAPA 5 (601, 603, 605, 618, 619 e 623) conferem. | A execução seguiu; o texto da 0.3 fica como foi redigido. |
| F7 | 1 | Info | Interrupção e retomada. A sessão anterior fechou a ETAPA 0 e, na ETAPA 1, aplicou inteiras a 1.1 e a 1.2. No `.claude/skills/new-plan/SKILL.md`, das dez gravações da 1.3 o operador aprovou três e recusou sete sem querer: entraram só as renumerações 7→8, 8→9 e 9→10, e a lista de passos ficou pulando do 6 para o 8. Ficaram de fora o passo 2, as renumerações 2→3 a 6→7 e as duas linhas da tabela de preenchimento. Na retomada, os três arquivos diferiam da linha de base exatamente pela parte aplicada, os outros treze da `LISTA` eram iguais a ela, e `git status --short` dava onze linhas na `LISTA` e 81 no total: as da 0.2 e ` M` nos dois arquivos que a ETAPA 1 tocou sem diff pendente. | A skill ficou incompleta só entre as duas sessões. | A versão final da skill foi montada no rascunho a partir da linha de base, com o texto extraído dos blocos deste PROMPT, conferida com a simulação da derivação e com a Validação da ETAPA 1 e gravada inteira numa chamada só. `TEMPLATE_PLAN.md` e `PLAN_GUIDE.md` conferem com a versão montada. Validação da ETAPA 1 verde, com `[lint:doc-links] OK — 3837 link(s) relativo(s) válidos em 306 arquivo(s) .md`. |
| F8 | 6 | Info | Validação consolidada, uma vez (P5). `node scripts/gen-index.js --check`: `[gen-index] OK — docs/INDEX.md em dia (135 documento(s) + 126 em work/done/)`. `npm run lint:docs` com exit 0: `[lint:doc-links] OK — 3844 link(s) relativo(s) válidos em 306 arquivo(s) .md`, `[check-prompt-validacoes] 4 PROMPT(s), 87 validação(ões) estática(s) declarada(s)`, `[lint:regra-uma-sede] OK — 1133 regra(s) em 52 documento(s)` e `[gen-index] OK`. `check-prompt-validacoes --prompt`: `OK — as validações de docs/work/PROMPT_CTX_CONSOLIDACAO_DO_ACORDO.md conferem com a árvore de hoje.` `npm test` com exit 0 e `81 suíte(s): 80 pass, 0 fail, 1 skip`, igual à linha de base; o skip é o E2E de IA, sem `AI_E2E=1` e `AICORE_KEY`. Conjuntos de dívida iguais aos da linha de base desta sessão e aos da cópia da árvore de antes da coordenação; `PENDENTE-CONSUMIDOR` com 2 linhas. Revisão do próprio diff: os 13 arquivos que mudaram são, byte a byte, a versão montada a partir da linha de base com os blocos deste PROMPT; `docs/INDEX.md`, a REPRESADAS e a RESOLVIDA sem diferença; `sha256sum -c` com `FAILED` só no `PLAN_CTX_IA_NARRATIVA`; `git status --short` com 15 linhas na `LISTA` e 85 no total; a varredura de caractere invisível e de mojibake não acusou nada, e um controle positivo no rascunho confirmou que ela acusa os três padrões. | Sem regressão. | Nenhuma. |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | Nenhuma dívida aberta. | — | — |
