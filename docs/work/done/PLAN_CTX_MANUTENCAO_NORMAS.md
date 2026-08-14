# PLAN — Manutenção de normas: sincronizar os documentos de processo com a prática

**TL;DR:** Seis correções documentais que alinham o texto das normas ao que o repositório já pratica: CHANGELOG da metodologia ganha as entradas 1.2.0/1.3.0 que este repo originou; `AGENTS.md` ganha o corolário do corpo inalterável; o README de ADRs — e a skill `/new-adr`, que é o seu call site executável — passam a declarar a varredura de `archived/`, o `mkdir -p` e o lint `[lint:adr-archived]`; ADR-0027 ganha adendo aditivo em Observações; `docs/features/` é populada com 5 docs funcionais das frentes já entregues; a `DT-CTX-SOURCE-UNIQUE-INERTE-01` é reescrita ao resíduo real. Zero código de produção — o diagnóstico é o health-check MCE×Sentinel de 2026-08-10/11 (`../temp/healthcheck-mce-vs-sentinel/`, docs 05 §3/§7 e 06 "Correções documentais menores"), **fora do repositório** (diretório irmão de `mav-context-engine/`), por isso citado sempre em code span e nunca como link — é a mesma norma que mantém o `lint-doc-links` verde (P1); cada arquivo:linha foi re-verificado no working tree em 2026-08-11.
**Status:** Executado em 2026-08-14 *(autorizado pelo operador na mesma data, ao investigar a `DT-CTX-SOURCE-UNIQUE-INERTE-01`; par arquivado — PROMPT com o relatório de execução e findings)*
**Dependências:** Nenhuma de PLAN/ADR para poder executar. **Executar ANTES de [PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md)**, que fecha pelo rito a `DT-CTX-SOURCE-UNIQUE-INERTE-01` reescrita ao resíduo aqui (§3.3/§4.6): na ordem inversa, o guard TC-DOC-5 desta entrega falha por construção.
**Escopo:** Docs (processo, ADR, registries de DT, docs funcionais). Sem Schema, sem Service, sem Worker, sem App UI5.
**Arquivos afetados:**
- [docs/process/CHANGELOG.md](../../process/CHANGELOG.md) — + entradas `## 1.3.0` e `## 1.2.0` no topo (adaptadas ao MCE, não copiadas do template)
- [AGENTS.md](../../../AGENTS.md) — invariante 12 ganha o corolário 1.2.0 (corpo de ADR aceito inalterável; adendo em `## Observações`)
- [docs/architecture/adr/README.md](../../architecture/adr/README.md) — §3 declara varredura incluindo `archived/`; §4 passo 2 ganha `mkdir -p`; §4 anuncia o lint `[lint:adr-archived]`
- `.claude/skills/new-adr/SKILL.md` — passo 2 do arquivamento (`:20`) ganha o mesmo `mkdir -p`: é o **call site executável** da norma; corrigir só o README recriaria, invertido, o defeito que o §1.1(a) denuncia (norma e ferramenta discordando)
- [docs/architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md](../../architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md) — + 1 entrada datada na seção `## Observações` existente (nada movido, nada apagado)
- [docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md) e [docs/debt/DIVIDAS_PENDENTES.md](../../debt/DIVIDAS_PENDENTES.md) — entrada e linha da `DT-CTX-SOURCE-UNIQUE-INERTE-01` reescritas ao resíduo (`⚠️ PARCIAL`), sem fechar
- `docs/features/01..05_*.md` — **NOVOS**: 5 docs funcionais das capacidades já entregues (F2/F4/F5/F6), no contrato do [guide.md](../../features/guide.md)
- `docs/INDEX.md` — regenerado (`npm run gen:index`) por causa dos `.md` novos

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Harvest seletivo = cópia adaptada, nunca import/link cross-repo** ([PLAN_CTX_MASTER §1.5](../PLAN_CTX_MASTER.md)) | Redações de referência do `mav-cap-template` (CHANGELOG ~9-29, `AGENTS.md:17`, ADR README §3/§4) entram **adaptadas** ao MCE; nenhum link markdown aponta para fora do repo (o `lint-doc-links` valida todos) |
| P2 | **Corpo de ADR aceito é inalterável** (metodologia 1.2.0; [README de ADRs §4](../../architecture/adr/README.md), invariante 12 do AGENTS) | Toda correção ao ADR-0027 é **aditiva**: entrada datada em `## Observações`; a nota original dentro do Status **permanece intacta** |
| P3 | **Esta entrega NÃO fecha a `DT-CTX-SOURCE-UNIQUE-INERTE-01`** — fechar exige teste discriminador + DoD de 3 portas ([DT_GUIDE §4.2, §7](../../process/DT_GUIDE.md)); o fecho pertence ao item C4 de [PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md), que executa **depois** desta entrega | Aqui só a **reescrita reduzida ao resíduo** (DT_GUIDE §4.3), marcada `⚠️ PARCIAL`; **nenhuma** entrada na RESOLVIDA agora (nada foi *provado* fechado — regras 1 e 2 do DT_GUIDE §7) |
| P4 | **Doc funcional descreve o comportamento IMPLEMENTADO, nunca o planejado** ([features/guide.md §3.1 e §4](../../features/guide.md)) | Cada doc novo é confirmado no código pelo executor; PLANs de `done/` são contexto do delta, não fonte de estado atual |
| P5 | **Escopo multitenant-only** ([ADR-0029](../../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md)) | O doc de ingestão (item 5) usa a linguagem vigente: S/4 só via Event Mesh (F4b, futura), Cloud Connector proibido — nada de `S4_PRIVATE` como capacidade |
| P6 | **Operações git nunca são etapa** (PLAN_GUIDE §5.4; invariante 4) | Ordem de execução e checklist referenciam só arquivos e comandos de lint/suíte |
| P7 | **`docs/INDEX.md` é gerado** (invariante 1) | Os 5 `.md` novos exigem `npm run gen:index` na mesma janela; INDEX nunca editado à mão |

### 0.1 Correção de premissa herdada

Duas imprecisões do diagnóstico, corrigidas pela leitura do working tree em 2026-08-11:

1. O item 4 do doc 06 sugere "criar seção `## Observações`" no ADR-0027 — **a seção já existe** (`docs/architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md:67`, com 2 entradas de 2026-08-10; `grep -c "^## Observações"` → 1). A edição correta é **apendar uma entrada datada** à seção existente, nunca criar segunda seção.
2. A missão cita a anotação removida em `db/schema.cds:152-155`; no tree o comentário-lápide ocupa `db/schema.cds:152-153` e o campo `destinationName` está na `:154` (`grep -n "assert.unique" db/schema.cds` → nenhuma forma de elemento; restam as 4 formas de **entidade**, citadas nominalmente porque outros PLANs da onda inserem linhas acima delas: `RuleMatrices.name`, `MatrixNotificationTargets.addressInMatrix`, `Events.idempotency`, `Findings.eventRuleMatrix` — hoje `:224`, `:325`, `:400`, `:469`).

---

## 1. Contexto

### 1.1 Estado atual

- **CHANGELOG parado em 1.1.0:** [docs/process/CHANGELOG.md](../../process/CHANGELOG.md):9 é a entrada mais recente (`## 1.1.0 (2026-08-08)`). O arquivo `TEMPLATE_VERSION` na raiz declara `1.3.0 (2026-08-10)` e afirma que as metodologias 1.2.0 e 1.3.0 foram "ORIGINADAS neste produto e retropropagadas ao template em 2026-08-10" — o CHANGELOG, que a própria norma do arquivo (linha 3: "cada entrada espelha o valor do arquivo `TEMPLATE_VERSION` na raiz") obriga a espelhar, não as registra. Os mecanismos existem e rodam: `checkArchivedAdrs()` em `scripts/lint-doc-links.js:103` (tag `[lint:adr-archived]` nas linhas 175/179/184), 3 ADRs em `archived/` (0003, 0015, 0019), `## Observações` praticada em ADR-0017:49, ADR-0023:64 e ADR-0027:67.
- **AGENTS.md sem o corolário 1.2.0:** a invariante 12 ([AGENTS.md](../../../AGENTS.md):23) cobre o arquivamento (1.3.0) e cita `checkArchivedAdrs()`, mas não declara o corolário "corpo de ADR aceito é inalterável — adendo datado vai em `## Observações`". No template a mesma invariante (lá numerada 7, `mav-cap-template/AGENTS.md:17`) traz o corolário explícito.
- **README de ADRs com redação-rascunho:** (a) §3 item 3 ([README](../../architecture/adr/README.md):19) diz "próximo número livre" sem declarar que a varredura **inclui `archived/`** — a skill `/new-adr` já varre os dois diretórios (passo 1 da skill, comando com `dirs=['docs/architecture/adr','docs/architecture/adr/archived']`): norma e ferramenta discordam; (b) §4 passo 2 (`:41`) manda `mv` direto sem `mkdir -p` (no primeiro arquivamento de um projeto instanciado o diretório não existe) — e a **mesma receita sem `mkdir -p`** está no call site executável da norma, `.claude/skills/new-adr/SKILL.md:20`, de modo que corrigir só o README recriaria a divergência do item (a) com os papéis trocados; (c) §4 não anuncia o lint executável que o protege — quem lê a norma não descobre que o passo do `mv` é verificado por `[lint:adr-archived]` e derruba `npm run lint:docs`.
- **ADR-0027 com nota no lugar errado:** a "Nota de correção de Status" vive dentro da seção Status ([ADR-0027](../../architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md):65) — legítima à época (anterior à metodologia 1.2.0, quando trocar a linha de Status era a única mudança permitida), mas hoje o lugar canônico de adendo é `## Observações` (`:67`, que o próprio arquivo já tem).
- **`docs/features/` prometida e vazia:** [AGENTS.md](../../../AGENTS.md):31 lista a frente "Documentação funcional (capacidades)" com doc principal [features/guide.md](../../features/guide.md) — único arquivo da pasta. O próprio guide §4 (regra de destilação) manda o doc nascer "no fecho da frente que entrega o comportamento"; as frentes F2, F4, F5 e F6 fecharam (pares em `done/`) sem criar nenhum. O mapa do guide §5 projeta 7 docs; 5 têm capacidade já entregue.
- **`docs/operations/runbooks/`:** [AGENTS.md](../../../AGENTS.md):35 aponta o [README](../../operations/runbooks/README.md); a pasta tem o README + 1 runbook real ([RUNBOOK_DEV_HANA_FREE](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md), citado pela invariante 7b).
- **DT desatualizada vs working tree:** a entrada da `DT-CTX-SOURCE-UNIQUE-INERTE-01` ([CONSOLIDADA](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md):127-134) afirma "`@assert.unique` solta sobre `destinationName` (`db/schema.cds:152`); **ausência de contrapartida** em `srv/service.js`"; a linha da [PENDENTES](../../debt/DIVIDAS_PENDENTES.md):25 repete "não há guarda em código". O working tree desmente os dois: a anotação inerte foi **removida** (comentário-lápide em `db/schema.cds:152-153`) e a guarda existe com call site — `recusaDestinationRepetida` em `srv/service.js:353-380`, chamada na primeira linha do `before(['CREATE','UPDATE'], Sources)` em `srv/service.js:394` (handler em `:383`), rejeitando com `sourceDestinationTaken` (`:364,:371,:378`).

### 1.2 Problema

Num repo cuja força é justamente "norma executável" (health-check doc 05: guards verdes, 832 links válidos, CI de 4 portões), o **texto** de 6 pontos ficou atrás da **prática**: o CHANGELOG não prova o que o TEMPLATE_VERSION afirma; a norma de ADR não descreve o lint e a varredura que já a protegem; um registro de DT descreve código que não existe mais (custo: o tempo de quem lê acreditando no texto — DT_GUIDE §7 regra 7); e uma frente listada no contrato de agente aponta para pasta sem conteúdo, contrariando a regra de destilação do próprio guide.

### 1.3 Objetivo (verificável)

Ao final, todos os greps abaixo passam (são o checklist §7 em resumo):

1. `grep -n "^## 1.3.0\|^## 1.2.0" docs/process/CHANGELOG.md` → 2 hits, acima de `## 1.1.0`.
2. `grep -n "Observações" AGENTS.md` → hit dentro da invariante 12 (corolário).
3. `grep -n "varredura inclui .archived" docs/architecture/adr/README.md` → 1 hit no §3; `grep -c "mkdir -p" …/README.md` → 1; `grep -c "lint:adr-archived" …/README.md` → ≥1.
4. ADR-0027: `grep -c "^## Observações"` → **1** (nenhuma seção duplicada); `grep -c "Nota de correção de Status"` → **1** (original intacta); `grep -n "2026-08-11"` → a entrada nova.
5. `ls docs/features/*.md` → 6 arquivos (guide + 5 docs `01..05`), cada um com `## Status` e "Dívida técnica e planos".
6. `grep -n "PARCIAL" docs/debt/DIVIDAS_PENDENTES.md docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → hits na linha/entrada da DT; `grep -rn "ausência de contrapartida" docs/debt/` → 0.
7. `npm run gen:index` sem diff pendente e `npm run lint:docs` → exit 0.

---

## 2. Modelo de dados

**Sem schema change.** As entidades abaixo são citadas apenas como contexto da DT (item 6) — nada nelas muda.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Systems` | **Existente** | `db/schema.cds`, `entity Systems` (`grep -n "^entity Systems" db/schema.cds` — hoje `:133`) |
| `Sources` | **Existente** | `db/schema.cds`, `entity Sources` (hoje `:151`); campo `destinationName` (hoje `:154`), sem `@assert.unique` de elemento |
| `docs/features/01..05_*.md` | **NOVOS (criados neste PLAN)** | `docs/features/` (hoje só `guide.md`) |

> **Âncoras de `db/schema.cds` e `srv/service.js`:** a âncora canônica desta entrega é **nominal** (`entity <Nome>`, `annotate <Entidade> with @assert.unique.<nome>`, `recusaDestinationRepetida`); os números de linha são a foto de 2026-08-11 e envelhecem — [PLAN_CTX_RETENCAO_DADOS](../PLAN_CTX_RETENCAO_DADOS.md) (enum `JobKind`, `Notifications`) e [PLAN_CTX_GUARDRAILS_CUD](../PLAN_CTX_GUARDRAILS_CUD.md) inserem linhas acima delas na mesma onda. A etapa 5 do §8 re-valida antes de escrever o registro de DT.

---

## 3. Arquitetura — decisões

**Nenhuma decisão estrutural nova — não requer ADR.** Todos os itens aplicam normas já decididas (metodologias 1.2.0/1.3.0, DT_GUIDE, guide de features); o que segue são as escolhas locais de execução.

### 3.1 Decisão central — toda correção é ADITIVA e adaptada; nada se move, nada se apaga do histórico

| Critério | **A — aditiva/adaptada (escolhida)** | B — "arrumar de vez" (mover/reescrever) |
|---|---|---|
| ADR-0027 | apendar entrada datada na `## Observações` existente, apontando que a nota do Status é histórica | mover a nota do Status para Observações |
| CHANGELOG | redigir entradas do ponto de vista do MCE (invariante **12**, lint em `scripts/lint-doc-links.js:103`, 3 arquivamentos reais) | copiar as entradas do template |
| Registro de DT | reescrever ao resíduo, sem fechar | fechar a DT ("o código já está lá") |

**Opção B rejeitada** (1 frase por linha): mover texto de ADR aceito **edita o corpo** — viola README §4/invariante 12; copiar o CHANGELOG do template importa referências falsas (lá o corolário é "invariante 7", aqui é a 12; lá `archived/` nasce vazio, aqui nasceu com 3 ADRs); fechar a DT sem teste discriminador nem porta de runtime viola DT_GUIDE §4.2/§7 — guarda existir não é guarda provada.
**Opção A escolhida:** cada correção respeita o invariante que protege o próprio documento corrigido; a prova de coerência é o conjunto de greps do §1.3, todos executáveis no fim da janela.

### 3.2 Features × runbooks — popular ou rebaixar a promessa do AGENTS.md

- **Opção (b) — rebaixar a promessa** (remover/reescrever as linhas 31/35 do AGENTS.md até haver conteúdo): **rejeitada.** Para features, o conteúdo é *devido*, não futuro — a regra de destilação (guide §4) diz que os docs deveriam ter nascido no fecho de F2/F4/F5/F6; rebaixar a promessa normalizaria o atraso e os docs continuariam devidos. Para runbooks, não há o que rebaixar: a linha 35 aponta um README real e um runbook real.
- **Opção (a) — popular o mínimo agora: ← Escolhida para features.** Lista exata (numeração do mapa §5 do guide; fonte = código confirmado + par de `done/` como delta decidido):

| Doc novo | Capacidade | Entregue por (fonte do delta) |
|---|---|---|
| `docs/features/01_Regras_Versoes_Matrizes.md` | catálogo de regras, versões imutáveis, matriz como unidade de ativação | [done/PLAN_CTX_MODELO_MOTOR](PLAN_CTX_MODELO_MOTOR.md) + [done/PLAN_CTX_MATRIZES](PLAN_CTX_MATRIZES.md) |
| `docs/features/02_Content_Packs.md` | pack built-in imutável, sync, instalação como matriz gerenciada inativa | [done/PLAN_CTX_CORRECAO_ARQUITETURA](PLAN_CTX_CORRECAO_ARQUITETURA.md) + MATRIZES (P4) |
| `docs/features/03_Ingestao_e_Normalizacao.md` | varredura por cadência, janela/watermark, orçamento por fonte, vocabulário canônico | [done/PLAN_CTX_INGESTAO](PLAN_CTX_INGESTAO.md) (linguagem ADR-0029 — P5) |
| `docs/features/04_Notificacao_e_Digest.md` | digest por matriz, cadência, prova de entrega, cooldown, template MANAGED/CUSTOM | [done/PLAN_CTX_CLASSIFY_NOTIFY](PLAN_CTX_CLASSIFY_NOTIFY.md) + [done/PLAN_CTX_DIGEST_CADENCIA](PLAN_CTX_DIGEST_CADENCIA.md) |
| `docs/features/05_Extracao_de_Evidencia.md` | pedido → planilha + NDJSON → download auditado; quotas e retenção por tier | [done/PLAN_CTX_EVIDENCIA](PLAN_CTX_EVIDENCIA.md) |

  Ficam **fora** (com motivo, guide §5): `06_Ciclo_de_Vida_do_Tenant` — a metade F7 (onboarding/wizard) está em execução (par [PLAN_CTX_UI_WORKZONE](PLAN_CTX_UI_WORKZONE.md)/[PROMPT_CTX_UI_WORKZONE](PROMPT_CTX_UI_WORKZONE.md) aberto em `docs/work/`), doc nasceria descrevendo entrega não arquivada; `07_Copiloto_e_Agentes` — IA-F1 não iniciada.
- **Runbooks — nenhuma ação:** o contrato próprio ([runbooks/README §1](../../operations/runbooks/README.md)) manda runbook nascer de incidente resolvido ou operação arriscada — popular "no atacado" produziria exatamente o esqueleto especulativo que o guide de features proíbe na pasta vizinha. A moldura atual (README + 1 runbook real) cumpre o contrato.

### 3.3 DT-CTX-SOURCE-UNIQUE-INERTE-01 — reescrita ao resíduo, sem entrada na RESOLVIDA

O DT_GUIDE §4.3 exige, para registrar algo na RESOLVIDA, "a mesma prova exigida de um fechamento total" — teste discriminador provado por mutação + runtime. A guarda existe (`srv/service.js:353-380` + call site `:394`) mas **não tem teste discriminador nem prova em runtime**; portanto nada é declarado fechado: a entrada é reescrita porque o **texto** envelheceu (§7 regra 4 — re-medir ao registrar), reduzida ao resíduo e marcada `⚠️ PARCIAL`. Severidade proposta: **🟠 Média** (rebaixada de 🔴 — o furo de produção está coberto por mecanismo com call site; o que falta é prova e trava de regressão). *Rebaixa sujeita à confirmação do operador na revisão deste PLAN.*

Resíduo real (3 itens, detalhados no §4.6): teste discriminador da guarda; varredura anti-inerte (proibir `@assert.unique` de elemento no schema — hoje 0 ocorrências, o teste trava regressão); fecho pelo rito (RESOLVIDA com guarda E call site + 3 portas), no item C4 de [PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md) — que executa **depois** desta entrega e fecha a DT na forma reescrita aqui.

### 3.4 Tabela de corrida — não se aplica

Nenhum caminho de runtime novo: mudança 100% documental.

---

## 4. Implementação

### 4.1 `docs/process/CHANGELOG.md` — entradas 1.3.0 e 1.2.0 (novas, no topo, acima de `## 1.1.0`)

Redação a inserir (adaptada do `mav-cap-template/docs/process/CHANGELOG.md:9-29` — P1; datas = as da origem real, 2026-08-10):

```markdown
## 1.3.0 (2026-08-10)

**ADR substituída sai do diretório ativo (`archived/`), com lint como call site** — mecanismo ORIGINADO
neste repositório e retropropagado ao `mav-cap-template` na mesma data. O que passou a valer aqui:
1. `checkArchivedAdrs()` em [scripts/lint-doc-links.js](../../../scripts/lint-doc-links.js) (tag
   `[lint:adr-archived]`): ADR no diretório ativo cuja seção Status diga `Substituída por` derruba
   `npm run lint:docs`, com arquivo:linha e o ponteiro para os 4 atos do
   [README de ADRs §4](../../architecture/adr/README.md).
2. [AGENTS.md](../../../AGENTS.md) — invariante 12: marcar Status e mover para `archived/` são o MESMO ato;
   relink dos documentos ativos para o sucessor.
3. Praticado nos 3 arquivamentos reais deste repo: ADR-0003→0014, ADR-0015→0024, ADR-0019→0023
   (tabela Arquivadas do índice §5).
Motivação: sem lint, o passo do `mv` dependia de disciplina — decisão morta convivendo com decisão viva
obriga cada leitor a conferir Status arquivo por arquivo.

## 1.2.0 (2026-08-10)

**ADR aceito: corpo inalterável + seção `## Observações` apendável** — regra revisada pelo operador em
2026-08-10 ("essa regra de nunca modificar ADR está prejudicando o projeto"), na revisão de escopo em que o
[ADR-0029](../../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) restringiu a leitura
de ADRs aceitos. O corpo (Contexto, Decisão, Alternativas, Consequências) segue inalterável; adendos entram
como entradas **aditivas e datadas** (`- **AAAA-MM-DD** — texto`) na seção final `## Observações`, para três
usos: adendo de regra, correção factual descoberta depois, esclarecimento de leitura — observação **nunca**
muda a Decisão. Codificada no [README de ADRs §4](../../architecture/adr/README.md); praticada em
ADR-0017, ADR-0023 e ADR-0027. Originada neste repositório e retropropagada ao `mav-cap-template`.
```

### 4.2 `AGENTS.md` — invariante 12, corolário 1.2.0

Acrescentar ao **final** do texto da invariante 12 (linha 23), adaptando a redação de referência (`mav-cap-template/AGENTS.md:17` — P1):

```markdown
Corolário (metodologia 1.2.0): o **corpo** de ADR aceito é inalterável — adendo datado vai na seção
`## Observações` ao final (formato `- **AAAA-MM-DD** — texto`); mudança de decisão exige ADR novo +
arquivamento do antigo.
```

### 4.3 `docs/architecture/adr/README.md` — 3 pontos

1. **§3 item 3 (linha 19), varredura inclui `archived/`** — ANTES: `…é sempre **o próximo número livre** da sequência. Um número nunca é reutilizado…`; DEPOIS: `…é sempre **o próximo número livre** da sequência — a varredura inclui `archived/`, porque número de ADR arquivada continua ocupado para sempre (a skill /new-adr já varre os dois diretórios). Um número nunca é reutilizado…`
2. **§4 passo 2 (linha 41), `mkdir -p`** — ANTES: `` `mv docs/architecture/adr/ADR-MMMM-<slug>.md docs/architecture/adr/archived/` ``; DEPOIS: `` `mkdir -p docs/architecture/adr/archived && mv docs/architecture/adr/ADR-MMMM-<slug>.md docs/architecture/adr/archived/` `` (restante da frase inalterado).
3. **§4, anunciar o lint (parágrafo da linha 45)** — apendar ao parágrafo "O sucessor resume no Contexto…": `O passo 2 é verificado por lint: npm run lint:docs **quebra o build** se um ADR com Status "Substituída por" continuar no diretório ativo (checkArchivedAdrs() em scripts/lint-doc-links.js, tag [lint:adr-archived]).`
4. **`.claude/skills/new-adr/SKILL.md` passo 2 (linha 20), o MESMO `mkdir -p`** — ANTES: `` `mv docs/architecture/adr/ADR-MMMM-<slug>.md docs/architecture/adr/archived/` ``; DEPOIS: `` `mkdir -p docs/architecture/adr/archived && mv docs/architecture/adr/ADR-MMMM-<slug>.md docs/architecture/adr/archived/` `` (restante da frase — links do arquivo movido ganhando um nível — inalterado). Norma e ferramenta mudam **na mesma janela**: a skill é o call site que os agentes executam; deixá-la para trás reproduziria, invertido, o defeito do §1.1(a).

### 4.4 `ADR-0027` — adendo aditivo na `## Observações` existente (linha 67)

Apendar como **terceira** entrada (nada movido, nada apagado — P2):

```markdown
- **2026-08-11** — Esclarecimento de leitura (manutenção de normas): a "Nota de correção de Status" que
  vive dentro da seção Status (acima) é **histórica** — foi escrita antes da metodologia 1.2.0, quando
  trocar a linha de Status era a única mudança permitida em ADR aceito e não existia lugar canônico para
  adendos. Desde a 1.2.0, adendo/correção/esclarecimento entram **aqui**, em `## Observações` (README §4).
  A nota permanece onde está: movê-la seria editar o corpo de ADR aceito.
```

### 4.5 `docs/features/01..05` — 5 docs novos (curtos, ~60–90 linhas cada)

Cada doc segue a estrutura obrigatória do [guide.md §6](../../features/guide.md) (Status → o que é/para quem → conceitos → caminho feliz → estados/transições → regras/limites/defaults → ponte técnica → interações → dívida técnica), com as regras do §3: linguagem funcional no corpo, valores reais confirmados **no código** (cadências, quotas, cooldowns, retenção por tier), nomes técnicos só na seção-ponte (links para `docs/api/` e `docs/runtime/`). Escopo por doc conforme a tabela do §3.2; a seção "Dívida técnica e planos" referencia as DTs abertas da capacidade (ex.: 04 cita `DT-CTX-SETTINGS-CREATE-TRAIL-01`; 03 cita `DT-CTX-SOURCE-UNIQUE-INERTE-01` e `DT-CTX-GUARD-BATCH-01`). O prompt base do guide §11 é o roteiro de redação do executor; o doc 03 usa a linguagem do ADR-0029 (P5).

**Fatos a confirmar por doc (onde conferir) — sem isso o PROMPT derivado inventa número e cai no anti-padrão nº 1 do guide.** Âncoras nominais: a linha é a foto de 2026-08-11.

| Doc | Fatos a confirmar (mínimo) | Onde conferir |
|---|---|---|
| `01_Regras_Versoes_Matrizes` | versão publicada é imutável e matriz sem `publishedVersion` é dormente (não avalia nem em draft); unicidade de nome de matriz; achado é por (evento, regra, **matriz**) | `db/schema.cds` — comentário e `@assert.unique: { name: [name] }` de `entity RuleMatrices`; `annotate Findings with @assert.unique.eventRuleMatrix` |
| `02_Content_Packs` | `ruleKey` é a identidade da regra no pack (rename ≠ remove+create); sync NUNCA toca `enabled/notify/cooldownMinutes` do cliente; matriz gerenciada nasce **inativa**; cooldown default da regra instalada = **60** min | `srv/lib/content-packs.js` (`assertValid`, dedup de `ruleKey`); `srv/lib/pack-sync.js` (header do módulo e `cooldownMinutes: rule.cooldownMinutes ?? 60`, hoje `:460`) |
| `03_Ingestao_e_Normalizacao` | piso de cadência **15** min e teto **1440** min; janela/watermark por fonte; idempotência do evento por (fonte, `nativeEventId`, `payloadHash`) | `srv/service.js` — `SCAN_FLOOR_MINUTES = 15` e `SCAN_CEILING_MINUTES = 1440` (hoje `:56`/`:58`); `annotate Events with @assert.unique.idempotency` em `db/schema.cds` |
| `04_Notificacao_e_Digest` | `digestEveryMinutes` na faixa **[15, 1440]** validada no service; cooldown por regra; template MANAGED × CUSTOM; prova de entrega | `db/schema.cds`, `entity RuleMatrices` → `digestEveryMinutes` e o comentário da faixa (hoje `:258-259`); [ADR-0025](../../architecture/adr/ADR-0025-template-de-notificacao-gerenciado.md) e [ADR-0026](../../architecture/adr/ADR-0026-cadencia-de-digest-por-matriz.md) |
| `05_Extracao_de_Evidencia` | teto de janela do pedido = env `EXPORT_MAX_WINDOW_DAYS`, **default 90 dias**; quota diária de execuções (`quotaExceeded('exportRuns', cap)`); marca de truncamento `…[TRUNCADO]`; retenção do artefato por tier | `srv/service.js` — `maxWindowDays()` (hoje `:164`, consumido em `:1458`) e o `cap` de `exportRuns` (hoje `:1495-1501`); `srv/lib/extract/excel.js` — `TRUNCATE_MARK` (hoje `:45`); [ADR-0009](../../architecture/adr/ADR-0009-artefato-dual-e-retencao-por-tier.md) |

Valor que o executor não conseguir confirmar no código **não entra no doc**: vira nota na seção "Dívida técnica e planos" do próprio doc (R1/R5).

### 4.6 Registro da DT — reescrita ao resíduo

**CONSOLIDADA** (substitui integralmente a entrada em `:127-134`; mesmo ID, título novo):

O título é **uma linha física** (quebrá-lo produz `###` + parágrafo solto e o `gen-index.js` extrai título/resumo errados):

```markdown
### [F7] DT-CTX-SOURCE-UNIQUE-INERTE-01 — ⚠️ PARCIAL — guarda de unicidade de `Sources.destinationName` implementada; falta a prova pelo rito

- **ID:** DT-CTX-SOURCE-UNIQUE-INERTE-01
- **Tipo:** Guarda inerte (origem); resíduo = prova por teste discriminador + trava anti-inerte
- **Severidade:** 🟠 Média
- **O que JÁ existe (mecanismo, ainda não provado):** a anotação `@assert.unique` de elemento foi
  REMOVIDA (comentário-lápide logo acima de `destinationName`, em `entity Sources` — hoje
  `db/schema.cds:152-153`) e a guarda existe com call site — `recusaDestinationRepetida` em
  `srv/service.js:353-380`, chamada na primeira linha do `before(['CREATE','UPDATE'], Sources)` em
  `srv/service.js:394`, rejeitando com `sourceDestinationTaken`. Mesmo limite TOCTOU da guarda de
  `Systems`, registrado no código.
- **Resíduo (o que fecha a DT, e só ele):** (1) teste discriminador — dois CREATE com a mesma
  destination ⇒ 2º recusado; provado por mutação (falha com a guarda removida); (2) varredura
  anti-inerte — teste que proíba `@assert.unique` na forma de ELEMENTO no schema (hoje 0 formas de
  elemento; as de ENTIDADE são as de `RuleMatrices.name`, `MatrixNotificationTargets.addressInMatrix`,
  `Events.idempotency` e `Findings.eventRuleMatrix` — âncora nominal, porque a linha muda; a trava
  impede regressão); (3) fecho pelo rito — DoD de 3 portas + entrada na RESOLVIDA citando guarda E
  call site.
- **Onde fecha:** item C4 de [PLAN_CTX_GUARDS_COBERTURA](../../work/PLAN_CTX_GUARDS_COBERTURA.md), que
  executa depois desta reescrita (link relativo a partir de `docs/debt/`).
- **Data:** 2026-08-10 (origem) · reescrita ao resíduo em 2026-08-11
```

**PENDENTES** (substitui a linha em `:25`). **Posição preservada:** a reordenação da tabela §1 — hoje já fora de ordem, com 🟢 em `:29` antes de 🔴 em `:30` — **não é escopo deste PLAN**; a linha rebaixada fica onde está e o desalinhamento pré-existente segue registrado aqui. Linha de tabela markdown é **uma linha física**, e a coluna `§` usa o mesmo link das demais:

```markdown
| DT-CTX-SOURCE-UNIQUE-INERTE-01 ⚠️ PARCIAL | 🟠 Média | [§8](DIVIDA_TECNICA_CONSOLIDADA.md#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) | Modelo / Ingestão | **Guarda de unicidade de `Sources.destinationName` implementada (anotação inerte removida; `srv/service.js:353-380` + call site `:394`) mas NÃO provada:** faltam teste discriminador, trava anti-`@assert.unique`-de-elemento e o fecho pelo rito (item C4 de [PLAN_CTX_GUARDS_COBERTURA](../../work/PLAN_CTX_GUARDS_COBERTURA.md)) |
```

**Se o operador mantiver 🔴 Alta** (a rebaixa do §3.3 está sujeita à confirmação dele): trocar as duas ocorrências de `🟠 Média` acima por `🔴 Alta` — nada mais muda, aqui nem no §7.

---

## 5. Testes

### 5.1 Cenários (verificações grepáveis — não há suíte nova; a "suíte" desta entrega é o lint de docs)

| # | Cenário | Comando | Esperado |
|---|---|---|---|
| TC-DOC-1 (happy) | CHANGELOG espelha o TEMPLATE_VERSION | `grep -n "^## 1.3.0\|^## 1.2.0" docs/process/CHANGELOG.md` | 2 hits, acima de `## 1.1.0` |
| TC-DOC-2 (happy) | Corolário na invariante 12 | `grep -n "Observações" AGENTS.md` | ≥1 hit no bloco da invariante 12 |
| TC-DOC-3 (happy) | README de ADRs: os 3 pontos | `grep -c "mkdir -p" docs/architecture/adr/README.md` → 1; `grep -c "lint:adr-archived"` → ≥1; `grep -c "varredura inclui"` → 1 | conforme |
| TC-DOC-4 (guard) | ADR-0027: correção foi ADITIVA | `grep -c "^## Observações" docs/architecture/adr/ADR-0027-*.md` → **1**; `grep -c "Nota de correção de Status"` → **1** | seção única; nota original intacta |
| TC-DOC-5 (guard **proibitivo** — passa hoje; só falha se a execução errar) | DT não foi fechada indevidamente **nesta janela** | `grep -c "DT-CTX-SOURCE-UNIQUE-INERTE-01" docs/debt/DIVIDAS_PENDENTES.md docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 1 em cada; `grep -c` do ID em `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → **0** | segue aberta, `⚠️ PARCIAL`. Vale **até** [PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md) executar (item C4): é ele que move o ID para a RESOLVIDA, e por isso ele roda **depois** desta entrega |
| TC-DOC-6 (guard) | Texto envelhecido removido | `grep -rn "ausência de contrapartida\|não há guarda em código" docs/debt/` | 0 hits |
| TC-DOC-7 (happy) | Features populadas conforme lista, com a estrutura obrigatória | `ls docs/features/*.md` → `guide.md` + `01..05`; `grep -L "^## Status" docs/features/0*.md` → **vazio**; `grep -L "Dívida técnica e planos" docs/features/0*.md` → **vazio** | 6 arquivos; nenhum arquivo listado pelos dois `grep -L` |
| TC-DOC-8 (retrocompat) | Nada além do escopo mudou | `npm run gen:index` (INDEX regenerado) e `npm run lint:docs` → exit 0; `npm test` sem regressão vs baseline | verdes |
| TC-DOC-9 (happy) | Doc funcional descreve o **implementado** e aponta para o técnico (P4/§4.5) | por arquivo: `grep -c "srv/\|docs/api/\|docs/runtime/" docs/features/0*.md` → **≥1** em cada (seção-ponte); o `lint-doc-links` já garante que os links resolvem | 5 arquivos com ponte; 0 sem |
| TC-DOC-10 (happy — discrimina: **0 hoje**, 1 depois) | `mkdir -p` chegou também ao call site executável da norma | `grep -c "mkdir -p" .claude/skills/new-adr/SKILL.md` → **1** | norma (README §4) e ferramenta (`/new-adr`) com a mesma receita |

**Poder discriminador (medido no working tree em 2026-08-11, ANTES do fix):** TC-DOC-1/2/3/6/7/9/10 **falham hoje e passam depois** — `mkdir -p`, `lint:adr-archived` e `varredura inclui` → 0 hits no README de ADRs (e `mkdir -p` → 0 na skill); `Corolário`/`Observações` → 0 em `AGENTS.md`; `ausência de contrapartida` → 1 na CONSOLIDADA e `não há guarda em código` → 1 na PENDENTES; `docs/features/0*.md` → inexistentes. TC-DOC-4, TC-DOC-5 e o guard do R2 (`grep "invariante 7"` → 0) **já passam hoje**: são guardas **proibitivas** legítimas (PLAN_GUIDE §3.7) — protegem contra o erro da execução e não contam como cobertura nova.

### 5.2 Cadeia de observação — não se aplica

Entrega de documentação pura, sem efeito em runtime nem persistência (PLAN_GUIDE §3.8, "quando não aplicar"); a verificação é integralmente estática (tabela acima).

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Doc funcional descrever comportamento planejado como atual (anti-padrão nº 1 do guide) | leitor age sobre o que não existe | P4: executor confirma cada valor no código; checklist §10 do guide aplicado doc a doc; divergência achada vira DT, não texto |
| R2 | Entradas do CHANGELOG copiadas cegamente do template (invariante "7", `archived/` "vazio") | rastreabilidade falsa | §4.1 já traz a redação adaptada; guard **proibitivo** (passa hoje — só falha se a execução copiar do template): `grep -n "invariante 7" docs/process/CHANGELOG.md` → 0 |
| R3 | Adendo do ADR-0027 lido como licença para mover/editar a nota original | corpo de ADR aceito editado | P2 + TC-DOC-4 (nota original intacta, seção única) |
| R4 | Reescrita da DT apagar contexto que o fecho futuro precisará | fecho C4 sem rastro | a entrada nova (§4.6) carrega guarda+call site com arquivo:linha e os 3 itens do resíduo — autossuficiente |
| R5 | Os 5 docs de features incharem a entrega além do alvo | janela estoura | teto de ~90 linhas/doc; se algum exigir mais, entra mínimo viável e o excedente vira nota na seção "Dívida técnica e planos" do próprio doc |
| R6 | `06_Ciclo_de_Vida_do_Tenant` "de carona" com F7 aberta | doc de comportamento não arquivado | fora de escopo declarado (§3.2); nasce no fecho do par `UI_WORKZONE` |

---

## 7. Checklist

- [ ] `grep -c "^## 1.3.0" docs/process/CHANGELOG.md` → 1 · `grep -c "^## 1.2.0"` → 1 · `grep -n "invariante 7"` → 0
- [ ] `grep -n "Corolário" AGENTS.md` → 1 hit, dentro da invariante 12 (linha ~23)
- [ ] `grep -c "mkdir -p" docs/architecture/adr/README.md` → 1 · `grep -c "lint:adr-archived"` → ≥1 · `grep -c "varredura inclui"` → 1
- [ ] Norma **E** call site executável: `grep -c "mkdir -p" .claude/skills/new-adr/SKILL.md` → 1 (a skill `/new-adr` é quem os agentes executam; README corrigido sozinho recria a divergência do §1.1)
- [ ] `grep -c "^## Observações" docs/architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md` → 1 · `grep -c "Nota de correção de Status"` → 1 · `grep -c "2026-08-11"` → ≥1
- [ ] `ls docs/features/*.md` → 6 arquivos · `grep -L "^## Status" docs/features/0*.md` → vazio · `grep -L "Dívida técnica e planos" docs/features/0*.md` → vazio · seção-ponte em cada um: `grep -c "srv/\|docs/api/\|docs/runtime/" docs/features/0*.md` → ≥1 por arquivo (TC-DOC-9)
- [ ] DT: `grep -n "⚠️ PARCIAL" docs/debt/DIVIDAS_PENDENTES.md` → linha da DT · entrada da CONSOLIDADA cita guarda `srv/service.js:353-380` **E** call site `srv/service.js:394` · ID ausente da RESOLVIDA (`grep -c` → 0) · `grep -rn "ausência de contrapartida" docs/debt/` → 0
- [ ] Âncoras do registro **re-medidas no ato da escrita** (as linhas envelhecem — §2): `grep -n "recusaDestinationRepetida" srv/service.js` → 2 hits (definição, hoje `:353`, e call site, hoje `:394`) · `grep -n "assert.unique" db/schema.cds` → só as formas de **entidade** (`RuleMatrices.name`, `MatrixNotificationTargets.addressInMatrix`, `Events.idempotency`, `Findings.eventRuleMatrix` — hoje `:224,:325,:400,:469`) + o comentário-lápide; **nenhuma** forma de elemento
- [ ] `npm run gen:index` → INDEX em dia (inclui os 5 docs novos) · `npm run lint:docs` → exit 0 · `npm test` → sem regressão vs baseline

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 1 | Entradas 1.3.0 e 1.2.0 (§4.1) | `docs/process/CHANGELOG.md` |
| 2 | Corolário na invariante 12 (§4.2) | `AGENTS.md` |
| 3 | Os **4** pontos do §4.3: os 3 do README de ADRs **e** o `mkdir -p` da skill, na mesma janela | `docs/architecture/adr/README.md`, `.claude/skills/new-adr/SKILL.md` |
| 4 | Adendo aditivo em Observações (§4.4) | `docs/architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md` |
| 5 | **Re-medir as âncoras** (`recusaDestinationRepetida`, formas de `@assert.unique`) e então reescrever a DT ao resíduo (§4.6), com título e linha de tabela em 1 linha física cada | `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md` |
| 6 | Docs funcionais 01..05 (§4.5 — código como fonte, pares de `done/` como delta) | `docs/features/01..05_*.md` |
| 7 | Regenerar INDEX; rodar lints e suíte; comparar com baseline (§7) | `docs/INDEX.md` + validação |

Estimativa: **~430–560 linhas de documentação** (≈40 CHANGELOG + ≈4 AGENTS + ≈5 README ADR + ≈1 skill `/new-adr` + ≈6 ADR-0027 + ≈20 registries de DT + ≈300–450 nos 5 docs de features) — dentro do alvo do PLAN_GUIDE §6 (aqui medido em linhas de doc: a entrega não tem código). Se os docs de features estourarem o teto do R5, corta-se ao mínimo viável por doc; nada além dos 6 itens entra nesta janela.

---

**§9 Frontend — não se aplica:** sem app UI5 — mudança exclusivamente de documentação (`docs/` e registries).
