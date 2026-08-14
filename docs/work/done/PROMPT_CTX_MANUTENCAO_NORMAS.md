# PROMPT — Manutenção de normas: sincronizar os documentos de processo com a prática

> **Executado em 2026-08-14.** ETAPAs 0–8 verdes; `npm run lint:docs` exit 0 e `npm test` 25/25 sem regressão vs baseline. Nenhuma DT fechada (P3): a `DT-CTX-SOURCE-UNIQUE-INERTE-01` segue aberta, reescrita ao resíduo `⚠️ PARCIAL`. Findings na tabela ao final.

**Ref:** [PLAN_CTX_MANUTENCAO_NORMAS.md](PLAN_CTX_MANUTENCAO_NORMAS.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide; as redações literais a inserir vivem nos §§4.1–4.6 do PLAN); estrutura obrigatória dos docs funcionais: [docs/features/guide.md](../../features/guide.md) §6 (roteiro de redação: §11; checklist: §10).
**Pré-requisito:** Nenhum (o PLAN declara "Nenhuma de PLAN/ADR para poder executar"; a única ordem é executar ANTES de PLAN_CTX_GUARDS_COBERTURA).
**Resultado:** os 7 greps do PLAN §1.3 passam; `docs/features/` tem 6 arquivos (guide + 01..05) com estrutura do guide §6 e valores confirmados no código; a `DT-CTX-SOURCE-UNIQUE-INERTE-01` está reescrita ao resíduo (`⚠️ PARCIAL`) nos dois registries **sem** entrada na RESOLVIDA; `npm run lint:docs` e `npm test` verdes sem regressão.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar o formato dos documentos vizinhos: entradas do CHANGELOG seguem o molde de `## 1.1.0` (docs/process/CHANGELOG.md:9); entrada de DT segue as vizinhas da CONSOLIDADA §8; docs de features seguem o contrato do guide §6.
2. **Zero breaking changes** — Nenhum código de produção; nada é movido ou apagado de documento histórico (correções são aditivas — PLAN §3.1).
3. **Leitura antes de escrita** — Ler cada arquivo antes de editar. As linhas citadas foram medidas em 2026-08-11; o arquivo evolui (a campanha de 2026-08-12→14 tocou registries e AGENTS.md).
4. **Validação de premissas externas** — Todo recurso citado é verificado na ETAPA 0 (`grep`/`ls`) antes da primeira edição.
5. **Findings** — Registrar divergências na tabela `FINDINGS E DÍVIDA TÉCNICA` ao final de cada etapa.
6. **Premissas de framework** — Não se aplica código; para os docs de features, valor não confirmável no código NÃO entra no doc — vira nota na seção "Dívida técnica e planos" do próprio doc (PLAN §4.5, R1/R5).
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega.
8. **Esta entrega NÃO fecha a DT** (PLAN P3) — a `DT-CTX-SOURCE-UNIQUE-INERTE-01` é reescrita ao resíduo e permanece ABERTA nos dois registries; nenhuma entrada na RESOLVIDA (TC-DOC-5 é o guard proibitivo disso).

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada** — não há deploy nesta entrega; a validação runtime é a suíte local.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

Seis correções documentais alinham o texto das normas ao que o repositório já pratica (diagnóstico: health-check MCE×Sentinel 2026-08-10/11, fora do repo). Zero código de produção. O detalhamento por item — estado atual, redações prontas e riscos — está no PLAN §§1, 3 e 4; este PROMPT sequencia a execução e as validações.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN redigido em 2026-08-11; PROMPT derivado e executado em 2026-08-14 (<7 dias — ainda assim re-validar: a campanha Work Zone de 12→14 tocou AGENTS.md e os registries de DT).

### 0.1 Ancoragem no alvo

- [ ] `grep -n "^## 1.1.0" docs/process/CHANGELOG.md` → hit (topo atual); `grep -c "^## 1.3.0\|^## 1.2.0"` → **0** (confirma que são novas).
- [ ] `cat TEMPLATE_VERSION` → declara `1.3.0 (2026-08-10)`.
- [ ] `grep -n "^12\." AGENTS.md` → invariante 12 presente; `grep -c "Corolário" AGENTS.md` → **0**.
- [ ] `grep -c "mkdir -p" docs/architecture/adr/README.md` → **0**; `grep -c "lint:adr-archived" docs/architecture/adr/README.md` → **0**; `grep -c "mkdir -p" .claude/skills/new-adr/SKILL.md` → **0**.
- [ ] `grep -c "^## Observações" docs/architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md` → **1**; `grep -c "Nota de correção de Status"` → **1**.
- [ ] `ls docs/features/` → só `guide.md`.
- [ ] Âncoras da DT: `grep -n "recusaDestinationRepetida" srv/service.js` → 2 hits (definição + call site); `grep -n "assert.unique" db/schema.cds` → só formas de entidade + comentário-lápide.
- [ ] Registries: `grep -n "DT-CTX-SOURCE-UNIQUE-INERTE-01" docs/debt/DIVIDAS_PENDENTES.md docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 1 linha + 1 entrada; anotar as linhas REAIS (as `:25`/`:127-134` do PLAN envelheceram com as edições de 2026-08-14).
- [ ] Baseline da suíte: `npm test` → anotar contagens (esperado: 25 suítes, 0 fail).

**Runtime:** n/a (only static) — etapa de leitura/verificação.

---

## ETAPA 1 — CHANGELOG: entradas 1.3.0 e 1.2.0 (Complexidade: Baixa)

**Arquivos:** `docs/process/CHANGELOG.md`

Inserir as duas entradas do PLAN §4.1 **verbatim**, no topo, acima de `## 1.1.0` (abaixo do preâmbulo do arquivo).

### Validação da Etapa 1

**Estática:**

- [ ] `grep -n "^## 1.3.0\|^## 1.2.0\|^## 1.1.0" docs/process/CHANGELOG.md` → 3 hits, nesta ordem.
- [ ] `grep -n "invariante 7" docs/process/CHANGELOG.md` → **0** (guard R2 — não copiou do template).

**Runtime:** n/a (only static) — documento de processo.

---

## ETAPA 2 — AGENTS.md: corolário 1.2.0 na invariante 12 (Complexidade: Baixa)

**Arquivos:** `AGENTS.md`

Apendar ao final do texto da invariante 12 o corolário do PLAN §4.2 **verbatim** (mesma linha/parágrafo da invariante, não uma invariante nova).

### Validação da Etapa 2

**Estática:**

- [ ] `grep -n "Corolário (metodologia 1.2.0)" AGENTS.md` → 1 hit, dentro do bloco da invariante 12.

**Runtime:** n/a (only static) — contrato de agente.

---

## ETAPA 3 — README de ADRs (3 pontos) + skill `/new-adr` (Complexidade: Baixa)

**Arquivos:** `docs/architecture/adr/README.md`, `.claude/skills/new-adr/SKILL.md`

Aplicar os 4 pontos do PLAN §4.3, com os ANTES/DEPOIS de lá: (1) §3 item 3 — varredura inclui `archived/`; (2) §4 passo 2 — `mkdir -p … && mv …`; (3) §4 — anunciar o lint `[lint:adr-archived]`; (4) o MESMO `mkdir -p` no passo 2 da skill (norma e ferramenta na mesma janela).

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "mkdir -p" docs/architecture/adr/README.md` → 1; `grep -c "lint:adr-archived" docs/architecture/adr/README.md` → ≥1; `grep -c "varredura inclui" docs/architecture/adr/README.md` → 1.
- [ ] `grep -c "mkdir -p" .claude/skills/new-adr/SKILL.md` → 1 (TC-DOC-10).

**Runtime:** n/a (only static) — norma + skill.

---

## ETAPA 4 — ADR-0027: adendo aditivo em Observações (Complexidade: Trivial)

**Arquivos:** `docs/architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md`

Apendar a entrada do PLAN §4.4 **verbatim** como terceira entrada da `## Observações` existente. Nada movido, nada apagado (P2).

### Validação da Etapa 4

**Estática:**

- [ ] `grep -c "^## Observações" docs/architecture/adr/ADR-0027-*.md` → **1**; `grep -c "Nota de correção de Status"` → **1**; `grep -c "2026-08-11"` → ≥1 (TC-DOC-4).

**Runtime:** n/a (only static) — adendo documental.

---

## ETAPA 5 — DT-CTX-SOURCE-UNIQUE-INERTE-01: reescrita ao resíduo (Complexidade: Baixa)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`

1. **Re-medir as âncoras** (obrigatório antes de escrever): `grep -n "recusaDestinationRepetida" srv/service.js` e `grep -n "assert.unique" db/schema.cds`; se as linhas divergirem das citadas no PLAN §4.6, usar as medidas AGORA no texto.
2. CONSOLIDADA: substituir integralmente a entrada atual pela redação do PLAN §4.6 (título em 1 linha física), com as linhas re-medidas.
3. PENDENTES: substituir a linha atual pela linha do PLAN §4.6 (1 linha física). Severidade 🟠 Média (autorizada pelo operador ao aprovar o PLAN em 2026-08-14 — PLAN §3.3/§4.6). Posição na tabela preservada.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -n "⚠️ PARCIAL" docs/debt/DIVIDAS_PENDENTES.md docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 1 hit em cada, na DT.
- [ ] `grep -rn "ausência de contrapartida\|não há guarda em código" docs/debt/` → **0** (TC-DOC-6).
- [ ] `grep -c "DT-CTX-SOURCE-UNIQUE-INERTE-01" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → **0** (TC-DOC-5 — não fechou).
- [ ] Entrada da CONSOLIDADA cita guarda E call site com `arquivo:linha` re-medidos.

**Runtime:** n/a (only static) — registro de dívida.

---

## ETAPA 6 — docs/features 01..05 (Complexidade: Média — o grosso da entrega)

**Arquivos:** `docs/features/01_Regras_Versoes_Matrizes.md`, `02_Content_Packs.md`, `03_Ingestao_e_Normalizacao.md`, `04_Notificacao_e_Digest.md`, `05_Extracao_de_Evidencia.md` — **NOVOS**

Para cada doc, na ordem 01→05:

1. **Confirmar no código os fatos da tabela do PLAN §4.5** (coluna "Onde conferir") — valor não confirmado NÃO entra; vira nota em "Dívida técnica e planos".
2. Redigir com a estrutura do guide §6 (Status → o que é/para quem → conceitos → caminho feliz → estados → regras/limites/defaults → ponte técnica → interações → dívida técnica), linguagem funcional, ~60–90 linhas, nomes técnicos só na ponte.
3. Escopo por doc e fontes de delta: tabela do PLAN §3.2. O doc 03 usa a linguagem do ADR-0029 (P5). A seção "Dívida técnica e planos" referencia as DTs abertas da capacidade (04 → `DT-CTX-SETTINGS-CREATE-TRAIL-01`; 03 → `DT-CTX-SOURCE-UNIQUE-INERTE-01` e `DT-CTX-GUARD-BATCH-01`).
4. **Não criar** `06_Ciclo_de_Vida_do_Tenant` nem `07_Copiloto_e_Agentes` (fora de escopo — PLAN §3.2).

### Validação da Etapa 6

**Estática:**

- [ ] `ls docs/features/*.md` → 6 arquivos (guide + 01..05).
- [ ] `grep -L "^## Status" docs/features/0*.md` → vazio; `grep -L "Dívida técnica e planos" docs/features/0*.md` → vazio (TC-DOC-7).
- [ ] Por arquivo: `grep -c "srv/\|docs/api/\|docs/runtime/" docs/features/0*.md` → ≥1 (TC-DOC-9 — seção-ponte).

**Runtime:** n/a (only static) — documentação funcional; os valores citados são conferidos por leitura de código na própria etapa.

---

## ETAPA 7 — Validação consolidada (Complexidade: Baixa)

**Arquivos:** somente execução (+ `docs/INDEX.md` regenerado).

**Runtime (obrigatória):**

- [ ] `npm run gen:index` → INDEX regenerado com os 5 docs novos, sem diff pendente.
- [ ] `npm run lint:docs` → exit 0 (`[lint:doc-links] OK`, `[lint:adr-archived] OK`, `[gen-index] OK`).
- [ ] `npm test` → sem regressão vs baseline da ETAPA 0 (esperado: 25 suítes, 0 fail).
- [ ] Passada final dos greps do PLAN §1.3 (itens 1–7) → todos conforme.

---

## ETAPA 8 — Sincronização de registries e arquivamento do par (Complexidade: Trivial)

**Arquivos:** este PROMPT + PLAN associado (registries já sincronizados na ETAPA 5 — nenhuma DT fechada, nenhuma criada).

1. Nenhuma entrada na RESOLVIDA (P3; TC-DOC-5 re-conferido).
2. Nota de fecho no PLAN (`Status: Executado` + data) e neste PROMPT.
3. Mover o par para `done/`:

   ```bash
   mv docs/work/PROMPT_CTX_MANUTENCAO_NORMAS.md docs/work/done/
   mv docs/work/PLAN_CTX_MANUTENCAO_NORMAS.md   docs/work/done/
   ```

4. Relink: `grep -rln "work/PROMPT_CTX_MANUTENCAO_NORMAS\|work/PLAN_CTX_MANUTENCAO_NORMAS" docs/ | grep -v "/done/"` → corrigir cada hit; re-rodar `npm run gen:index` e `npm run lint:docs`.

### Validação da Etapa 8

- [ ] `ls docs/work/PROMPT_CTX_MANUTENCAO_NORMAS.md` → não existe; `ls docs/work/done/PROMPT_CTX_MANUTENCAO_NORMAS.md docs/work/done/PLAN_CTX_MANUTENCAO_NORMAS.md` → presentes.
- [ ] `grep -c "DT-CTX-SOURCE-UNIQUE-INERTE-01" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → **0**.
- [ ] `npm run lint:docs` → exit 0 após o move.

**Runtime:** n/a (only static) — arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador) | Baixa | somente leitura |
| 1 | CHANGELOG 1.3.0 + 1.2.0 | Baixa | docs/process/CHANGELOG.md |
| 2 | Corolário na invariante 12 | Baixa | AGENTS.md |
| 3 | README de ADRs (3 pontos) + skill new-adr | Baixa | README + SKILL.md |
| 4 | Adendo aditivo no ADR-0027 | Trivial | ADR-0027 |
| 5 | DT reescrita ao resíduo (âncoras re-medidas) | Baixa | CONSOLIDADA + PENDENTES |
| 6 | Docs funcionais 01..05 | Média | docs/features/ |
| 7 | Validação consolidada | Baixa | somente execução |
| 8 | Fecho + arquivamento do par | Trivial | este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 (1–6 são independentes entre si; a ordem dada evita conflito de âncora).

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 4 | Baixa | O guard TC-DOC-4 (`grep -c "Nota de correção de Status"` → 1) conflita com a redação do PLAN §4.4, que cita a frase literalmente — aplicá-la verbatim leva a contagem a 2 | Guard falharia com a redação do próprio PLAN | A entrada nova cita "a nota de correção datada de 2026-08-10" (sem a frase literal); sentido preservado, guard verde |
| F2 | 6 | Baixa | "Retenção por tier" (ADR-0009) não está diferenciada por tier no código: o implementado é valor único por ambiente (`EVIDENCE_RETENTION_DAYS`, default 30 dias) | Doc afirmando tier inventaria comportamento | Tratado por R1: o doc 05 declara o implementado e registra a divergência na seção "Dívida técnica e planos" |
| F3 | 0 | Info | A skill `/new-adr` já tinha a varredura de `archived/` no passo 1 (PLAN previa corrigir 4 pontos; na skill só faltava o `mkdir -p` do passo 2 do arquivamento) | Nenhum — escopo menor que o previsto | Aplicado só o que faltava |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | Nenhuma DT nova; a `DT-CTX-SOURCE-UNIQUE-INERTE-01` foi reescrita ao resíduo (⚠️ PARCIAL, 🟠 Média) e permanece aberta | — | P3: o fecho pertence ao item C4 de PLAN_CTX_GUARDS_COBERTURA |
