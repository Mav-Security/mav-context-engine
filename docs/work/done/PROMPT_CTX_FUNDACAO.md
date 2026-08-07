# PROMPT — F0: Fundação do repositório (instanciação + adaptação HANA/mtxs)

**Ref:** [`PLAN_CTX_FUNDACAO.md`](PLAN_CTX_FUNDACAO.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); [`PLAN_CTX_MASTER.md`](../PLAN_CTX_MASTER.md) §8-F0/§7; [`ROTEIRO_IMPLEMENTACAO.md`](../../ROTEIRO_IMPLEMENTACAO.md) §4.1; implementação de referência: `mav-cap-template/scripts/init-project.js:30-131`. *(Links relativos ao caminho arquivado em `docs/work/done/`.)*
**Pré-requisito:** Nenhum (primeira execução do produto). *Bootstrap: o repo não tem git inicializado — as verificações `git log`/`git blame` do template não se aplicam (registrado como F1 na tabela de findings).*
**Resultado:** `mav-context-engine/` com a árvore do template instanciada (nome `mav-context-engine`, namespace `mav.context`), alvo HANA/mtxs configurado sem `multitenancy` ligado, ADR-0006..0018 presentes (0003 marcado Substituído), pitfalls com L1–L10, entrypoints do produto, `npm test`/`npm run lint:docs`/`npx cds compile srv` com exit 0 e baseline registrado na nota de fecho do PLAN — os 4 docs fundadores byte-idênticos ao início.

Entrega de fundação (sem persistência transacional, workers, máquina de estados ou contrato entre serviços) — seção ATALHO DE VALIDAÇÃO PROFUNDA removida conforme nota do template.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar os padrões do próprio template; a referência estrutural dos ADRs é `docs/architecture/adr/TEMPLATE_ADR.md` + `ADR-0001..0003` existentes.
2. **Zero breaking changes** — Os 4 docs fundadores são intocáveis (PLAN P3); o conteúdo genérico de `pitfalls.md` e as 6 invariantes do `AGENTS.md` do template são preservados (acrescenta-se, não se remove).
3. **Leitura antes de escrita** — Ler cada arquivo copiado antes de editá-lo. Linhas citadas medidas em 2026-08-06.
4. **Validação de premissas externas** — Versões `@cap-js/hana`/`@sap/cds-mtxs`, disponibilidade do `robocopy` e integridade do template verificadas na ETAPA 0 antes de qualquer escrita.
5. **Findings** — Registrar divergências ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — O perfil `hana`/mtxs proposto no PLAN §4.3 segue o padrão documentado do CAP; qualquer comportamento divergente no `npm install`/`cds compile` vira finding antes de workaround.
7. **Contrato de retorno de lib externa** — `robocopy` (ferramenta externa cujo exit code controla fluxo): **0** = nada a copiar, **1** = arquivos copiados com sucesso, **2/3** = extras/mismatch benignos, **≥8** = falha. Em PowerShell, exit 1 **não é erro** — o passo 1.2 trata `$LASTEXITCODE -lt 8` como sucesso. Fonte: contrato documentado da ferramenta (Microsoft), conferido no output real da execução.
8. **(Específica)** `init-project.js` roda **somente** no repo do produto — nunca no template (PLAN §3.1-C rejeitada); namespace sempre explícito `mav.context` (PLAN P4).

## Contexto

O repo do produto contém apenas os 4 docs fundadores + o par desta frente; o template `mav-cap-template` v1.0.0 (PostgreSQL por ADR-0003) fornece a árvore. Esta execução materializa o PLAN aprovado: instanciar em dois atos, apontar o alvo HANA/mtxs (fronteira F0×F1 do PLAN §3.1), materializar ADRs/pitfalls/entrypoints e registrar o baseline. Detalhes e justificativas: PLAN §1–§4.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-08-06. Execução no mesmo dia — re-validação integral mesmo assim (bootstrap).

### 0.1 Pré-requisitos integrados

Sem entrega anterior e sem git no repo — item adaptado (finding F1): a "integração" verificável é o estado dos arquivos-fonte no disco.

### 0.2 Ancoragem no alvo — cada recurso citado

- [ ] `ls ../mav-cap-template/package.json ../mav-cap-template/mta.yaml ../mav-cap-template/scripts/init-project.js` — template presente e intocado: `grep -c "mav-novo-projeto" ../mav-cap-template/package.json` → ≥1 (placeholders ainda lá; grafia restaurada — F4).
- [ ] `Get-FileHash` dos 4 docs fundadores (P3) — valores guardados para o comparativo final (TC-F0-1).
- [ ] `npm view @cap-js/hana version` e `npm view @sap/cds-mtxs version` → versões vigentes; conferir `peerDependencies` de ambas contra `@sap/cds ^9` — divergência → **ABORTAR** e registrar (PLAN R1).
- [ ] `robocopy /?` disponível (Windows) — exit contract da Diretiva 7.
- [ ] `node --version` → ≥ 20 (engines do template).
- [ ] `ls docs/work/` → apenas `PLAN_CTX_MASTER.md`, `PLAN_CTX_FUNDACAO.md`, este PROMPT (nada a colidir com a cópia).

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado.

---

## ETAPA 1 — Ato 1: cópia com exclusão (Complexidade: Baixa)

**Arquivos:** raiz de `mav-context-engine/` (recebe a árvore do template).

### 1.1 Hashes de proteção

`Get-FileHash` de `docs/POSICIONAMENTO_MERCADO.md`, `docs/ROTEIRO_IMPLEMENTACAO.md`, `docs/architecture/OVERVIEW.md`, `docs/work/PLAN_CTX_MASTER.md` — colar os 4 SHA256 na validação.

### 1.2 Cópia

```powershell
robocopy "..\mav-cap-template" "." /E /XD .git node_modules /XF OVERVIEW.md
# sucesso: $LASTEXITCODE -lt 8 (Diretiva 7)
```

### Validação da Etapa 1

**Estática:**

- [ ] Contagem: 57 arquivos copiados (58 do template − 1 `OVERVIEW.md` excluído); `ls package.json db/schema.cds .claude/skills` presentes.
- [ ] `grep -c "greenfield" docs/architecture/OVERVIEW.md` → ≥1 (o OVERVIEW do **produto** sobreviveu).
- [ ] Re-hash dos 4 docs → idêntico ao 1.1.

**Runtime:** n/a (only static) — cópia de arquivos; o comportamento é provado pelas etapas 4/8.

---

## ETAPA 2 — Ato 2: init in place (Complexidade: Baixa)

**Arquivos:** todos os arquivos de texto copiados (substituição de placeholders).

### 2.1 Executar

```powershell
node scripts/init-project.js mav-context-engine mav.context
```

Namespace **explícito** (Diretiva 8/PLAN P4). Colar o relatório do script (arquivos + totais).

### Validação da Etapa 2

**Estática:**

- [ ] `grep -rn "mav-novo-projeto\|mav\.novoprojeto" .` (excluindo `scripts/init-project.js`, `node_modules` **e o par PLAN/PROMPT desta frente** — F4) → 0
- [ ] `grep -rn "mav\.contextengine" .` → 0 (TC-F0-2)
- [ ] `grep -n "namespace mav.context;" db/schema.cds` → 1 hit
- [ ] Re-hash dos 4 docs → idêntico (o init não os tocou)

**Runtime:**

- [ ] Comando (guard TC-F0-3): `node scripts/init-project.js` (sem argumento)
  Output esperado: `ERRO: informe o nome do novo projeto.` + uso, exit 1, **zero arquivos modificados**.

---

## ETAPA 3 — Adaptação HANA/mtxs (Complexidade: Média)

**Arquivos:** `package.json`, `mta.yaml`.

### 3.1 `package.json` — aplicar o DEPOIS do PLAN §4.3

Deps: `@cap-js/postgres` sai; `@cap-js/hana` e `@sap/cds-mtxs` entram (versões da ETAPA 0). Script `deploy` removido. Bloco `cds.requires` reescrito com `[production]` = hana+xsuaa, `[development]`/`[test]` = sqlite `:memory:` — **sem** `multitenancy` (PLAN P2).

### 3.2 `mta.yaml` — aplicar o DEPOIS do PLAN §4.4

Módulo db-deployer `gen/pg` → `hdb`/`gen/db`; resource PostgreSQL → `com.sap.xs.hdi-container` (`hana`/`hdi-shared`); cabeçalho do arquivo atualizado (`gen/pg` → `gen/db`; menções PG → HANA); comentário da fronteira F0×F1 (sidecar mtxs na F1).

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "@sap/cds-mtxs" package.json` → 1 · `grep -c "@cap-js/hana" package.json` → 1 · `grep -ci "postgres" package.json mta.yaml` → 0
- [ ] `node -e "JSON.parse(require('fs').readFileSync('package.json'))"` → sem erro
- [ ] `grep -n "hdi-shared" mta.yaml` → 1 hit

**Runtime:** coberto pela ETAPA 4 (install + compile + suítes exercitam a config real).

---

## ETAPA 4 — Install + smoke (Complexidade: Média)

**Arquivos:** `package-lock.json` (regenerado).

O `package-lock.json` copiado do template referencia `@cap-js/postgres` — com o `package.json` editado, `npm ci` falharia por divergência de lock. **Primeira instalação é `npm install`** (regenera o lock, que fica versionado); `npm ci` volta a valer do próximo install em diante (registrar como finding F2, com o objetivo 1.3-2 do PLAN lido nesses termos).

### Validação da Etapa 4

**Runtime (obrigatória):**

- [ ] `npm test` **antes** do install → unit PASS + integração **SKIP 42** com mensagem clara, exit 0 (TC-F0-5, fallback)
- [ ] `npm install --no-audit --no-fund` → conclui sem erro; `package-lock.json` sem `postgres` (`grep -ci "cap-js/postgres" package-lock.json` → 0)
- [ ] `npx cds compile srv` → exit 0 (TC-F0-4)
- [ ] `npm test` **depois** do install → `2 PASS, 0 FAIL, 0 SKIP`, exit 0

---

## ETAPA 5 — ADRs 0006–0018 + supersede do 0003 (Complexidade: Média)

**Arquivos:** `docs/architecture/adr/ADR-0006..0018-*.md` (13 NOVOS), `ADR-0003-*.md` (bloco de status), `docs/architecture/adr/README.md` (índice).

Cada ADR segue `TEMPLATE_ADR.md`, com Contexto/Decisão/Consequências destilados da seção do master indicada no PLAN §4.5. Status: **Aceita** (dupla proveniência: master Planejado 2026-08-05 + PLAN desta frente aprovado 2026-08-06 — o ato do operador previsto no PLAN §4.5 ocorreu na aprovação da frente). `ADR-0003` recebe `Substituído pelo ADR-0014` (0004/0005 do baseline antigo citados só no texto do 0014).

### Validação da Etapa 5

**Estática:**

- [ ] `ls docs/architecture/adr/ | grep -c "^ADR-00"` → 18
- [ ] `grep -n "Substituído pelo ADR-0014" docs/architecture/adr/ADR-0003-*.md` → 1 hit
- [ ] `grep -c "ADR-00" docs/architecture/adr/README.md` → ≥18 (índice completo)

**Runtime:** n/a (only static) — documentação; nenhum caminho de código.

---

## ETAPA 6 — Pitfalls L1–L10 (Complexidade: Baixa)

**Arquivos:** `docs/standards/pitfalls.md` (append).

Seção `## Lições do produto (L1–L10) — herança da referência Sentinel`, uma subseção `### L<N> — <título>` por lição (Sintoma → Causa → Requisito no produto, do master §1.4), sem remover conteúdo existente.

### Validação da Etapa 6

**Estática:** `grep -c "^### L" docs/standards/pitfalls.md` → 10.

**Runtime:** n/a (only static) — documentação.

---

## ETAPA 7 — Entrypoints e metadados (Complexidade: Baixa)

**Arquivos:** `AGENTS.md`, `README.md`, `docs/ONBOARDING.md`, `docs/process/CHANGELOG.md`, `TEMPLATE_VERSION`.

Aplicar PLAN §4.7: invariantes do produto no `AGENTS.md` (fronteira Plano A/B, modelo limpo com grep proibitivo, fila única, IA só via Orchestration), README do produto com tagline e os 4 docs, ONBOARDING com a ordem de leitura nova, CHANGELOG com a entrada de instanciação, TEMPLATE_VERSION com sufixo.

### Validação da Etapa 7

**Estática:**

- [ ] `grep -n "Plano B" AGENTS.md` → ≥1 · `grep -n "orgunit|matrix" AGENTS.md` → 1 (grep proibitivo declarado)
- [ ] `grep -n "Context Engine" README.md` → ≥1 · `grep -n "instanciado" docs/process/CHANGELOG.md` → ≥1

**Runtime:** n/a (only static) — documentação.

---

## ETAPA 8 — Validação consolidada + baseline (Complexidade: Baixa)

**Arquivos:** `docs/INDEX.md` (regenerado); somente execução no resto.

Baseline do repo recém-nascido — não há HEAD anterior; o baseline desta etapa é a referência do gate final (ROTEIRO §7.2).

**Runtime (obrigatória):**

- [ ] `npm run gen:index` → INDEX regenerado **contendo os 4 docs fundadores** (grep dos 4 títulos)
- [ ] `npm run lint:docs` → exit 0
- [ ] `npm test` → `2 PASS, 0 FAIL`, exit 0
- [ ] `npx cds compile srv` → exit 0
- [ ] Checklist §7 do PLAN percorrido item a item (colar os outputs)
- [ ] Re-hash final dos 4 docs → idêntico à ETAPA 1.1 (TC-F0-1 fecha aqui)
- [ ] Lista de entitlements do ROTEIRO §3 com status (existe/pendente) entregue ao operador no relatório final

---

## ETAPA 9 — Sincronização de registries e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/*`, `docs/work/done/`, este PROMPT + PLAN associado.

Última etapa, sempre. **Operações git nunca são etapa** — o PROMPT termina com registries sincronizados e checklist verde.

### 9.1 Dívidas resolvidas por este PROMPT

Nenhuma DT pré-existente (registries nascem vazios nesta própria execução) — sem entradas a mover para a RESOLVIDA.

### 9.2 Dívidas novas residuais

Registrar na CONSOLIDADA **e** na PENDENTES qualquer DT aberta pelos findings (mesmo ato, dois registries).

### 9.3 Arquivamento do par (somente com as 3 portas do DoD)

- [ ] `mv docs/work/PROMPT_CTX_FUNDACAO.md docs/work/done/` e `mv docs/work/PLAN_CTX_FUNDACAO.md docs/work/done/` — o `PLAN_CTX_MASTER.md` **permanece** em `docs/work/` (PLAN-pai do portfólio até a última frente).
- [ ] Nota de fecho no PLAN da F0 (baseline + o que a execução ensinou) e atualização de links cruzados (`grep -rln "work/PLAN_CTX_FUNDACAO\|work/PROMPT_CTX_FUNDACAO" docs/ | grep -v done`) → 0 links quebrados.

### Validação da Etapa 9

- [ ] `ls docs/work/` → apenas `PLAN_CTX_MASTER.md`; `ls docs/work/done/` → o par presente
- [ ] Para cada DT nova: presente na PENDENTES **e** na CONSOLIDADA
- [ ] `npm run lint:docs` → exit 0 após os moves

**Runtime:** n/a (only static) — sincronização e arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador) | Baixa | somente leitura |
| 1 | Ato 1: cópia com exclusão + hashes | Baixa | raiz |
| 2 | Ato 2: init com namespace explícito | Baixa | árvore copiada |
| 3 | Adaptação HANA/mtxs | Média | package.json, mta.yaml |
| 4 | Install + smoke (lock regenerado) | Média | package-lock.json |
| 5 | ADRs 0006–0018 + supersede 0003 | Média | docs/architecture/adr/* |
| 6 | Pitfalls L1–L10 | Baixa | docs/standards/pitfalls.md |
| 7 | Entrypoints e metadados | Baixa | AGENTS/README/ONBOARDING/CHANGELOG/TEMPLATE_VERSION |
| 8 | Validação consolidada + baseline | Baixa | INDEX + execução |
| 9 | Sync de registries + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → (5 ∥ 6 ∥ 7) → 8 → 9. *(Sem bateria de mutação: a F0 não introduz guarda de código nova — o único guard, TC-F0-3, é comportamento pré-existente do script, validado na ETAPA 2.)*

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | Repo sem git inicializado — verificações `git log/blame` do template não se aplicam (bootstrap) | Nenhum | Registrado; git é ato do operador |
| F2 | 4 | Baixa | `package-lock.json` do template referencia PG; `npm ci` falharia após a edição de deps | Objetivo 1.3-2 do PLAN | Primeira instalação via `npm install` (lock regenerado e versionado, 119 pacotes/32 s); `npm ci` vale do próximo install em diante |
| F3 | 0 | **Alta (decidida na ETAPA 0)** | `@cap-js/hana@3` (vigente) exige `@sap/cds ^10` — o `^9` herdado do template é incompatível (exatamente o R1 do PLAN) | Sem decisão, `npm ci`/compile falhariam | **Produto greenfield nasce na major atual**: conjunto travado `@sap/cds ^10` (10.0.5), `@cap-js/hana ^3`, `@sap/cds-mtxs ^4` (peer `>=9` ✓), `@cap-js/sqlite ^3`, `@cap-js/cds-test ^1`, `@sap/cds-dk ^10`; suíte e compile provaram o conjunto; registrado no ADR-0014 §Decisão-5 |
| F4 | 2 | Média | O init substituiu os placeholders **dentro do PLAN/PROMPT desta frente** (6 pontos corrompidos, incl. greps de validação que passariam a casar com o nome novo); tokens escapados em regex sobreviveram, os crus não | Validações da frente ficariam sem sentido | Pontos restaurados com marca "(grafia restaurada — F4)"; greps de validação ganharam exclusão explícita do par; armadilha registrada como pitfall novo do produto (`pitfalls.md`, seção Instanciação) |
| F5 | 5 | Baixa | Checklist do PLAN esperava 18 arquivos ADR, mas 0004/0005 são números reservados do baseline abandonado — nunca existiram como arquivo | Item de checklist nasceria vermelho | Corrigido no PLAN (→ **16 arquivos**, números 0001..0018); nota de numeração registrada no `adr/README.md` |
| F6 | 8 | Info | Grep "Plano B" do checklist não casava com a grafia "Plano A/B" da invariante nova do AGENTS | Item de checklist vermelho por grafia | Invariante reescrita com "Plano B" literal |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | *(preencher na execução; nenhuma prevista)* | — | — |
