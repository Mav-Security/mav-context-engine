# PROMPT — O CTX adota o acordo de entrega

**Ref:** `tpl:docs/work/PLAN_PF_CAMADA_DE_TRABALHO.md`, frente #4, que é o PLAN desta frente (§3.3 acordo; §4.5 linha 71; §4.6 `ORIGEM.md`; §8.5 trabalho vivo; P6 aceite do operador) — fonte da verdade; este PROMPT executa, não re-decide. `tpl:docs/process/ACORDO_DE_ENTREGA.md` — o acordo que este repositório copia.
**Pré-requisito:** frente #1 executada (template em 1.9.0) e **aceite do operador** a este PROMPT antes da execução: nada se aplica a este repositório sem revisão dele.
**Resultado:** O CTX tem `docs/process/ACORDO_DE_ENTREGA.md` idêntico ao do template e `docs/process/ORIGEM.md` com a origem das 27 cópias do template; o PROMPT_GUIDE não admite mais caminho absoluto entre repositórios; o `AGENTS.md` aponta o acordo; os PROMPTs vivos seguem como estão; `npm run lint:docs` verde e `npm test` sem regressão.

> **Categoria:** SIMPLES — documentação de processo, sem código, persistência ou contrato entre serviços. Sem `ATALHO DE VALIDAÇÃO PROFUNDA`.

## Diretivas de Implementação

1. **Consistência de padrão** — A linha nova do PROMPT_GUIDE é a mesma do template; o parágrafo do `AGENTS.md` segue a forma dos dois da seção "Antes de editar".
2. **Zero breaking changes** — Nenhum código, teste, script ou registro de dívida muda. Só entram dois documentos e mudam uma linha do PROMPT_GUIDE e um parágrafo do `AGENTS.md`.
3. **Leitura antes de escrita** — Ler o trecho alvo antes de editar. As linhas citadas foram medidas em 2026-10-01.
4. **Validação de premissas externas** — A ETAPA 0 confirma o acordo publicado no template e cada âncora deste repositório.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — Nenhuma API de framework entra nesta entrega.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega.
8. **Só este repositório** — A execução lê `tpl` para copiar o acordo e grava só neste repositório. `TPL` é a pasta do repositório `tpl` ao lado deste (manifesto `pf:repos.json`, PLAN §4.2); defina a variável uma vez na sessão.
9. **Trabalho vivo intocado** — Nenhum `docs/work/PLAN_*` ou `docs/work/PROMPT_*` vivo muda, inclusive os dois PROMPTs vivos que citam caminhos do shell: eles terminam na regra em que nasceram. Nada em `docs/work/done/` muda.
10. **Validação conferível** — Estado anterior se confere com `grep -n`; estado final, com `grep -c` e número exato, um símbolo por grep (regras de `scripts/check-prompt-validacoes.js`).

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

O PLAN de coordenação manteve backend e shell em repositórios separados e trata o trabalho que atravessa os dois com um PLAN de coordenação e um PROMPT por repositório. Este repositório precisa de três coisas para seguir essa regra: a cópia do acordo, o registro de onde vieram as cópias do template e a correção da instrução do PROMPT_GUIDE que autorizava caminho absoluto entre repositórios. O `AGENTS.md` passa a apontar o acordo. Este PROMPT não tem PLAN par neste repositório: o PLAN dele é o de coordenação, no template (acordo de entrega, §4).

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PROMPT redigido em 2026-10-01. Se a execução ocorrer mais de 7 dias depois, re-validar todos os itens.

- [ ] Aceite do operador a este PROMPT registrado na conversa; sem ele, PARE.
- [ ] `pwd` → termina em `/mav-context-engine`; `git status --short -- docs/process/PROMPT_GUIDE.md AGENTS.md` → sem saída. Se algum dos dois estiver alterado, PARE: outra entrega está mexendo nele.
- [ ] `head -c 5 "$TPL/TEMPLATE_VERSION"` → `1.9.0`; `ls "$TPL/docs/process/ACORDO_DE_ENTREGA.md"` → existe
- [ ] `grep -n "absolutos quando o PROMPT cruza repositórios" docs/process/PROMPT_GUIDE.md` → linha 71
- [ ] `grep -n "ACORDO_DE_ENTREGA" AGENTS.md` → sem saída; `grep -n "lista fechada de paradas e RELATÓRIO FINAL" AGENTS.md` → linha 50
- [ ] `ls docs/process/ACORDO_DE_ENTREGA.md docs/process/ORIGEM.md` → inexistentes
- [ ] As 27 cópias listadas na ETAPA 1 existem: `ls docs/process/DT_GUIDE.md docs/process/PLAN_GUIDE.md docs/process/PROMPT_GUIDE.md docs/process/templates/TEMPLATE_GUIDE.md docs/process/templates/TEMPLATE_PLAN.md docs/process/templates/TEMPLATE_PROMPT.md scripts/gen-index.js scripts/init-project.js scripts/lint-adr-principle.js scripts/lint-doc-links.js scripts/lint-regra-uma-sede.js scripts/run-all-tests.js` → 12 arquivos; `ls .claude/skills/*/SKILL.md` → inclui as 8 da tabela; `ls .agents/skills/*/SKILL.md` → inclui as 7 da tabela
- [ ] `head -c 5 TEMPLATE_VERSION` → `1.7.0`
- [ ] `ls node_modules/@sap/cds/package.json` → existe; sem ele a suíte mede o vácuo
- [ ] Linha de base: `npm run lint:docs` → exit 0, com `[lint:regra-uma-sede] OK — … em 50 documento(s)` e `[check-prompt-validacoes] 4 PROMPT(s)` (os 3 vivos e este); `npm test` → anotar as contagens na tabela de findings

**Runtime:** n/a (only static) — etapa de leitura.

---

## ETAPA 1 — Acordo e origem das cópias (Complexidade: Baixa)

**Arquivos:** `docs/process/ACORDO_DE_ENTREGA.md`, `docs/process/ORIGEM.md`, ambos NOVOS

### 1.1 Cópia do acordo

```bash
cp "$TPL/docs/process/ACORDO_DE_ENTREGA.md" docs/process/
```

### 1.2 `docs/process/ORIGEM.md`

```markdown
# Origem das cópias deste repositório

Registro de onde veio cada arquivo copiado de outro repositório e em que versão; serve para comparar a cópia com a origem quando se quiser atualizar (receita no README do template, `tpl:README.md`, "Como a metodologia evolui").

A versão das cópias do template é a última que este repositório absorveu (`TEMPLATE_VERSION`). Várias têm adaptações locais e melhorias que nasceram aqui; a comparação mostra quais. As skills de `.agents/skills/` são adaptações ao Codex das de `.claude/skills/` do template. Arquivo que nasceu neste repositório, como `docs/process/REVIEW_GUIDE.md`, não aparece aqui. O acordo de entrega nunca se adapta.

| Arquivo local | Origem | Versão |
|---|---|---|
| `docs/process/ACORDO_DE_ENTREGA.md` | `tpl:docs/process/ACORDO_DE_ENTREGA.md` | 1.9.0 |
| `docs/process/DT_GUIDE.md` | `tpl:docs/process/DT_GUIDE.md` | 1.7.0 |
| `docs/process/PLAN_GUIDE.md` | `tpl:docs/process/PLAN_GUIDE.md` | 1.7.0 |
| `docs/process/PROMPT_GUIDE.md` | `tpl:docs/process/PROMPT_GUIDE.md` | 1.7.0 |
| `docs/process/templates/TEMPLATE_GUIDE.md` | `tpl:docs/process/templates/TEMPLATE_GUIDE.md` | 1.7.0 |
| `docs/process/templates/TEMPLATE_PLAN.md` | `tpl:docs/process/templates/TEMPLATE_PLAN.md` | 1.7.0 |
| `docs/process/templates/TEMPLATE_PROMPT.md` | `tpl:docs/process/templates/TEMPLATE_PROMPT.md` | 1.7.0 |
| `scripts/gen-index.js` | `tpl:scripts/gen-index.js` | 1.7.0 |
| `scripts/init-project.js` | `tpl:scripts/init-project.js` | 1.7.0 |
| `scripts/lint-adr-principle.js` | `tpl:scripts/lint-adr-principle.js` | 1.7.0 |
| `scripts/lint-doc-links.js` | `tpl:scripts/lint-doc-links.js` | 1.7.0 |
| `scripts/lint-regra-uma-sede.js` | `tpl:scripts/lint-regra-uma-sede.js` | 1.7.0 |
| `scripts/run-all-tests.js` | `tpl:scripts/run-all-tests.js` | 1.7.0 |
| `.claude/skills/close-dt/SKILL.md` | `tpl:.claude/skills/close-dt/SKILL.md` | 1.7.0 |
| `.claude/skills/new-adr/SKILL.md` | `tpl:.claude/skills/new-adr/SKILL.md` | 1.7.0 |
| `.claude/skills/new-guide/SKILL.md` | `tpl:.claude/skills/new-guide/SKILL.md` | 1.7.0 |
| `.claude/skills/new-plan/SKILL.md` | `tpl:.claude/skills/new-plan/SKILL.md` | 1.7.0 |
| `.claude/skills/new-prompt/SKILL.md` | `tpl:.claude/skills/new-prompt/SKILL.md` | 1.7.0 |
| `.claude/skills/run-prompt/SKILL.md` | `tpl:.claude/skills/run-prompt/SKILL.md` | 1.7.0 |
| `.claude/skills/sessao-dev/SKILL.md` | `tpl:.claude/skills/sessao-dev/SKILL.md` | 1.7.0 |
| `.claude/skills/verify-docs/SKILL.md` | `tpl:.claude/skills/verify-docs/SKILL.md` | 1.7.0 |
| `.agents/skills/close-dt/SKILL.md` | `tpl:.claude/skills/close-dt/SKILL.md` | 1.7.0 |
| `.agents/skills/new-adr/SKILL.md` | `tpl:.claude/skills/new-adr/SKILL.md` | 1.7.0 |
| `.agents/skills/new-guide/SKILL.md` | `tpl:.claude/skills/new-guide/SKILL.md` | 1.7.0 |
| `.agents/skills/new-plan/SKILL.md` | `tpl:.claude/skills/new-plan/SKILL.md` | 1.7.0 |
| `.agents/skills/new-prompt/SKILL.md` | `tpl:.claude/skills/new-prompt/SKILL.md` | 1.7.0 |
| `.agents/skills/run-prompt/SKILL.md` | `tpl:.claude/skills/run-prompt/SKILL.md` | 1.7.0 |
| `.agents/skills/verify-docs/SKILL.md` | `tpl:.claude/skills/verify-docs/SKILL.md` | 1.7.0 |
```

### Validação da Etapa 1

**Estática:**

- [ ] `cmp docs/process/ACORDO_DE_ENTREGA.md "$TPL/docs/process/ACORDO_DE_ENTREGA.md"` → sem saída
- [ ] `grep -c "^## " docs/process/ACORDO_DE_ENTREGA.md` → 8
- [ ] `grep -c " 1.7.0 " docs/process/ORIGEM.md` → 27
- [ ] `grep -c " 1.9.0 " docs/process/ORIGEM.md` → 1

**Runtime:** n/a (only static) — cópia e registro.

---

## ETAPA 2 — PROMPT_GUIDE e AGENTS apontam o acordo (Complexidade: Baixa)

**Arquivos:** `docs/process/PROMPT_GUIDE.md`, `AGENTS.md`

### 2.1 PROMPT_GUIDE.md, linha 71

```text
ANTES:
- Caminhos **sempre resolvíveis a partir do arquivo** (relativos) ou absolutos quando o PROMPT cruza repositórios — o executor não conhece a estrutura do projeto.

DEPOIS:
- Caminhos relativos à raiz do repositório onde o PROMPT vive, que é o cwd de toda ETAPA, inclusive quando a sessão abre numa pasta acima dele — o executor não conhece a estrutura do projeto. Outro repositório nunca é editado: quando precisa ser lido, é citado por `<id>:caminho`, e a mudança que ele exigir vira entrega coordenada ([ACORDO_DE_ENTREGA.md](ACORDO_DE_ENTREGA.md) §5).
- Frente de uma coordenação que recebe só o PROMPT: a **Ref** cita o PLAN de coordenação por `<id>:caminho` com a versão ([ACORDO_DE_ENTREGA.md](ACORDO_DE_ENTREGA.md) §4).
```

### 2.2 AGENTS.md, seção "Antes de editar"

Depois da linha 50 (o parágrafo que termina em "a skill `/run-prompt` o aplica."), acrescente uma linha em branco e o parágrafo:

```text
Trabalho que toca outro repositório segue o [acordo de entrega](docs/process/ACORDO_DE_ENTREGA.md): cada PROMPT edita só o repositório em que roda, com cwd na raiz dele, e o que coordena mais de uma frente vive no repositório de planejamento. Os PROMPTs que já estavam vivos terminam na regra em que nasceram.
```

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "absolutos quando o PROMPT cruza repositórios" docs/process/PROMPT_GUIDE.md` → 0
- [ ] `grep -c "ACORDO_DE_ENTREGA.md" docs/process/PROMPT_GUIDE.md` → 2
- [ ] `grep -c "ACORDO_DE_ENTREGA.md" AGENTS.md` → 1
- [ ] `node scripts/lint-doc-links.js` → `[lint:doc-links] OK`

**Runtime:** n/a (only static) — texto normativo; a prova roda na ETAPA 3.

---

## ETAPA 3 — Índice e validação consolidada (Complexidade: Baixa)

**Arquivos:** `docs/INDEX.md` (gerado); o resto, somente execução.

- [ ] `node scripts/gen-index.js`
- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ app/ mta.yaml` → mesmo resultado da linha de base; esta entrega não cria código.

**Runtime — prova de máquina:**

- [ ] `npm run lint:docs` → exit 0, com `[lint:regra-uma-sede] OK — … em 52 documento(s)`: o acordo e o `ORIGEM.md` entram no corpus da regra única sem reenunciar regra de outro documento
- [ ] `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_ADOCAO_DO_ACORDO.md` → exit 0: toda validação `grep -c` declarada neste PROMPT confere com a árvore transformada
- [ ] `npm test` → mesmas contagens da linha de base, sem regressão

**Após concluir:** documentar findings, com as linhas de saída.

---

## ETAPA 4 — Registries e arquivamento do PROMPT (Complexidade: Trivial)

**Arquivos:** `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT; `docs/debt/*` só se a execução abrir dívida.

> Git nunca é etapa: o PROMPT termina aqui.

- [ ] Esta entrega não resolve dívida. Dívida nova aberta na execução entra em `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` e `docs/debt/DIVIDAS_PENDENTES.md` no mesmo ato.
- [ ] `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`: marco de execução em seção dedicada a este PROMPT, com 1 a 2 linhas e as contagens da ETAPA 3.
- [ ] `mv docs/work/PROMPT_CTX_ADOCAO_DO_ACORDO.md docs/work/done/`; `node scripts/gen-index.js`; `npm run lint:docs` → exit 0

### Validação da Etapa 4

- [ ] `ls docs/work/PROMPT_CTX_ADOCAO_DO_ACORDO.md` → inexistente; `ls docs/work/done/PROMPT_CTX_ADOCAO_DO_ACORDO.md` → existe

**Runtime:** n/a (only static) — arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas e aceite (bloqueador) | Baixa | somente leitura |
| 1 | Acordo e origem das cópias | Baixa | `docs/process/ACORDO_DE_ENTREGA.md`, `docs/process/ORIGEM.md` |
| 2 | PROMPT_GUIDE e AGENTS apontam o acordo | Baixa | `docs/process/PROMPT_GUIDE.md`, `AGENTS.md` |
| 3 | Índice e validação consolidada | Baixa | `docs/INDEX.md` |
| 4 | Registries e arquivamento | Trivial | RESOLVIDA, este PROMPT |

**Ordem:** 0 → 1 → 2 → 3 → 4.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | Aceite: em 2026-10-01, depois do relatório da frente #1 dizer que esta frente aguardava o aceite do operador, o operador escreveu "prossiga com a execução dos proximos prompts". A execução tomou essa mensagem como o aceite. Nada foi versionado; a revisão do diff antes do commit continua do operador. | Se a leitura estiver errada, a reversão é apagar os dois arquivos novos e desfazer uma linha, um parágrafo e o marco. | Nenhuma. |
| F2 | 0 | Info | Linha de base: `npm run lint:docs` com exit 0, `[lint:regra-uma-sede] OK — 1131 regra(s) em 50 documento(s)` e `[check-prompt-validacoes] 4 PROMPT(s), 43 validação(ões)`; `npm test` com `81 suíte(s): 80 pass, 0 fail, 1 skip`, o skip por `AI_E2E=1 + AICORE_KEY` ausentes; `PENDENTE-CONSUMIDOR` com 2 linhas. | Nenhum. | Nenhuma. |
| F3 | 3 | Info | Depois: `[lint:regra-uma-sede] OK — 1133 regra(s) em 52 documento(s)`; `check-prompt-validacoes --prompt` com exit 0 e `as validações ... conferem com a árvore de hoje`; `npm test` com `81 suíte(s): 80 pass, 0 fail, 1 skip`; `PENDENTE-CONSUMIDOR` idêntico à linha de base. | Sem regressão. | Nenhuma. |
| F4 | 4 | Baixa | O índice da RESOLVIDA parava na §65, embora as §66 a §69 existissem, e o link da §57 não casava com o título, que ganhou "ADR-0040". As duas falhas vinham de antes desta entrega. | Quem navegava pelo índice não achava cinco seções. | Quatro linhas acrescentadas e a âncora da §57 corrigida, só no índice; o corpo das seções não mudou. Conferido por script: 70 âncoras resolvem para 70 títulos. |
| R1 | revisão | Média | Revisão consolidada de 2026-10-01: o `ORIGEM.md` da ETAPA 1.2 omitia cópias do template, como o agente `revisor-adversarial`, os quatro standards, o README e o template de ADR, o contrato de erro e os guias de pasta. Além disso, dizia que tudo o que não estava na lista tinha nascido aqui. | A atualização guiada pelo `ORIGEM.md` não alcançaria essas cópias; a 1.8.0 do template já mudou três delas. | Tabela refeita: 45 cópias do template em 1.7.0, mais o acordo em 1.9.0, cada uma conferida contra o arquivo local e a origem. Na verificação das correções entraram o teste do `lint-regra-uma-sede` e o invólucro `.agents/skills/revisor-adversarial`. O critério de entrada está escrito, e a nota diz quais cópias nasceram aqui e que as skills de `.agents/` são invólucros. |
| R2 | revisão | Média | O PROMPT_GUIDE §5.4 (linha 238) citava o shell por `../mav-context-engine-shell/`, e o PLAN_GUIDE §4 ainda permitia um PLAN de backend e frontend juntos com o shell em repositório separado. | Norma viva contradizendo o acordo recém-adotado. | Linha 238 com `ctx-shell:tools/navegador/`; o PLAN_GUIDE §4 recebeu a frase do template 1.9.0. A frase do §4 está anotada no `ORIGEM.md`; a linha 238 é adaptação local, que a comparação com a origem mostra. |
| R3 | revisão | Média | O `AGENTS.md` isentava só os PROMPTs vivos, e o PLAN de coordenação (§8.5) isenta PLANs e PROMPTs. | Regra de transição mais estreita que a da sede. | Texto alinhado: "Os PLANs e PROMPTs que já estavam vivos". Fica para o operador o caso do `PROMPT_CTX_IA_NARRATIVA_COPILOTO` (IA-F2c), ainda não derivado do `PLAN_CTX_IA_NARRATIVA` vivo, cuja ETAPA 9 edita o shell. |
| R4 | revisão | Info | O template de PLAN, o PLAN_GUIDE e a skill `new-plan` deste repositório não trazem o cabeçalho `Responsável` e `Coordenação` nem a seção *Contrato da frente* do acordo §2 e §3. O PLAN de coordenação deixou a absorção por escolha. | O próximo PLAN da frente coordenado nasceria sem os campos. | Não absorvido aqui: mudança de metodologia neste repositório depende do aceite do operador (P6). Não virou DT porque os registros de dívida já estão fora de conta antes desta entrega: o corpo tem 86 entradas e o total declarado é 82. |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | Nenhuma dívida aberta. | — | — |
