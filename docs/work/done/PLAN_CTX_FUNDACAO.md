# PLAN — F0: Fundação do repositório (instanciação do template + adaptação HANA/mtxs)

**TL;DR:** Instanciar o `mav-cap-template` no repo `mav-context-engine` em **dois atos** (cópia com exclusão de colisão + `init-project.js` in place com namespace explícito `mav.context`), **adaptar o esqueleto de PostgreSQL para HANA Cloud + `cds-mtxs`**, materializar os **ADRs 0006–0018** (0014 marca o ADR-0003 como Substituído), versionar as **lições L1–L10** em `pitfalls.md`, adaptar os entrypoints (`AGENTS.md`/`README`/`ONBOARDING`) ao produto e registrar o **baseline** de suítes/lints — deixando o golden path operante dentro do produto para F1+.
**Status:** **Executado** *(aprovado pelo operador e executado em 2026-08-06 — ver nota de fecho)*

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-08-06 (nota de fecho)
>
> **Entregue e provado:** repositório instanciado (63 arquivos; robocopy exit 3 com 57 copiados e 1 skipped = a exclusão do OVERVIEW), init com namespace explícito (12 arquivos, 24+9 substituições), alvo HANA/mtxs configurado, 16 arquivos ADR (0006–0018 novos; 0003 → Substituída por ADR-0014), pitfalls com L1–L10 + 1 armadilha nova, entrypoints do produto. **Baseline (outputs reais):** `npm install` 119 pacotes/32 s (`@sap/cds` **10.0.5**); `npm test` = `2 pass, 0 fail, 0 skip` (pré-install: `1 pass, 1 SKIP-42` — contrato preservado); `npm run lint:docs` = `OK — 423 link(s) válidos em 59 arquivo(s)` + INDEX em dia (`45 documento(s) + 1 em work/done/`); `npx cds compile srv` exit 0; **TC-F0-1: hash dos 4 docs fundadores byte-idêntico do início ao fim**; guard do init (sem argumento) exit 1 sem modificação.
>
> **O que a execução ensinou sobre ESTE PLAN:** (F3) o gate de versões da ETAPA 0 funcionou como desenhado — `@cap-js/hana@3` exige `cds ^10` e o produto nasceu na major atual (conjunto no ADR-0014 §5); (F4) **o init substitui placeholders também dentro dos docs que os documentam** — 6 pontos deste par corromperam e foram restaurados; PLANs de instanciação futuros não devem citar os literais crus (pitfall novo registrado); (F5/F6) contagens e grafias de checklist só se provam executando — 18→16 ADRs e "Plano A/B"↛"Plano B" foram corrigidos com evidência.
>
> **Sucessor:** F1 — `PLAN_CTX_SAAS_MTXS` (ROTEIRO §4.2). Pendência externa entregue ao operador: entitlements do ROTEIRO §3 (nenhum verificável pelo agente — exigem cockpit).
**Dependências:** [`PLAN_CTX_MASTER.md`](../PLAN_CTX_MASTER.md) (Status: Planejado — P1..P16, §8-F0, checklist §7) · [`ROTEIRO_IMPLEMENTACAO.md`](../../ROTEIRO_IMPLEMENTACAO.md) §4.1 · ADR-0001/0002 do template (herdados); o **ADR-0014 nasce nesta frente**. *(Links relativos ao caminho arquivado em `docs/work/done/`.)*
**Escopo:** Estrutura de repo | Config CAP/MTA (PG→HANA/mtxs) | Docs (ADRs, pitfalls, entrypoints, INDEX) | CI/baseline. **Sem** modelo de negócio (F2) e **sem** deploy em CF (F1).
**Arquivos afetados:**
- `mav-context-engine/` (raiz) — recebe a árvore do template (58 arquivos, v1.0.0) com 1 exclusão de colisão
- `package.json` — deps/scripts/cds requires: PostgreSQL sai, HANA + mtxs entram (§4.3)
- `mta.yaml` — módulo deployer `gen/pg` → `gen/db` (HDI) + resource `hdi-shared` (§4.4)
- `db/schema.cds`, `srv/*` — apenas renomeação de namespace pelo init (modelo real é F2)
- `docs/architecture/adr/` — ADR-0006..0018 NOVOS + ADR-0003 marcado Substituído (§4.5)
- `docs/standards/pitfalls.md` — seção nova com L1–L10 (§4.6)
- `AGENTS.md`, `README.md`, `docs/ONBOARDING.md`, `docs/process/CHANGELOG.md`, `TEMPLATE_VERSION` — adaptação ao produto (§4.7)
- `docs/INDEX.md` — regenerado por script, passando a incluir os 4 docs pré-existentes (§4.8)

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Instanciação em dois atos** (ROTEIRO §4.1-1): o `init-project.js` do template **não copia entre repos** — só substitui placeholders in place a partir de `path.resolve(__dirname, '..')` (`mav-cap-template/scripts/init-project.js:33`). Ato 1 = cópia da árvore com exclusão; ato 2 = init **dentro** do produto | O PROMPT nunca roda `npm run init` no template (contaminaria o golden path); a cópia exclui `node_modules/`, `.git/` e a colisão do P3 |
| P2 | **Adaptação a HANA + mtxs conforme master P2/ADR-0014**, com fronteira F0×F1 fixada: **F0 entrega** deps (`@cap-js/hana`, `@sap/cds-mtxs`), perfil `hana` em produção e mta com HDI deployer; **F1 entrega** a ativação do sidecar mtxs, saas-registry e o primeiro deploy | `sqlite` permanece nos perfis `[development]`/`[test]` (o esqueleto continua rodando local sem HANA); nenhuma config `multitenancy` é ligada na F0 |
| P3 | **Os 4 docs pré-existentes são intocáveis**: `docs/POSICIONAMENTO_MERCADO.md`, `docs/architecture/OVERVIEW.md`, `docs/work/PLAN_CTX_MASTER.md`, `docs/ROTEIRO_IMPLEMENTACAO.md`. Colisão real de caminho com o template: **apenas** `docs/architecture/OVERVIEW.md` (os outros 3 nomes não existem no template) — o do produto prevalece | Exclusão de 1 arquivo na cópia + verificação por **hash dos 4** antes/depois da instanciação inteira (TC-F0-1) |
| P4 | **Namespace explícito no init**: `npm run init -- mav-context-engine mav.context`. A derivação automática produziria `mav.contextengine` (`init-project.js:49-52` remove hífens) — divergente do master P5 | O argumento de namespace é obrigatório no comando; grep de `mav.contextengine` → 0 vira item de checklist |
| P5 | **ADRs 0006–0018 nascem nesta frente**, todos como Proposta → **Aceitos antes de F2**; o ADR-0014 marca **somente o ADR-0003** como Substituído (único dos três que existe como arquivo — 0004/0005 pertencem ao baseline abandonado e são citados apenas no texto do 0014) | 13 ADRs novos via `/new-adr` + edição de status no 0003 + índice do `adr/README.md` atualizado |
| P6 | **DoD de runtime da F0 é local, não CF**: a porta de runtime são os comandos reais no repo (`npm ci`, `npx cds compile srv`, `npm test`, `npm run lint:docs`) — o primeiro deploy em CF é entrega da F1 | Nenhuma etapa de `cf deploy`/`mbt` no PROMPT da F0; o `mta.yaml` é validado por parse/estrutura, não por deploy |
| P7 | **CI**: o agente autoria/ajusta o workflow; **ativação no repositório remoto é ato do operador** (ROTEIRO §4.1-6) | O baseline oficial da F0 é registrado com os outputs **locais** dos 4 portões do `ci.yml` |

### 0.1 Correção de premissa herdada

O master contém três formulações divergentes sobre quais ADRs nascem na F0: P4 (*"ADRs novos numeram a partir de 0014"*), §8-F0 (*"ADRs 0013–0018"*) e o checklist §7 + OVERVIEW §7 (**0006–0018 completos**). Evidência: `grep -n "ADR-001" docs/work/PLAN_CTX_MASTER.md` e `grep -n "ADR-000" docs/architecture/OVERVIEW.md` mostram 0006..0012 exigidos como "a escrever" e o checklist do master cobrando-os todos Aceitos antes de F2. **Resolução (já registrada no ROTEIRO §4.1-3, prevalece aqui): o intervalo completo 0006–0018 nasce na F0.** P4 e §8-F0 do master registram só o recorte novo e são leituras parciais — não reabrir.

---

## 1. Contexto

### 1.1 Estado atual

- **Repo do produto**: `mav-context-engine/` contém **apenas 4 documentos + este PLAN** (`ls docs/` → `POSICIONAMENTO_MERCADO.md`, `ROTEIRO_IMPLEMENTACAO.md`, `architecture/OVERVIEW.md`, `work/PLAN_CTX_MASTER.md`). Sem `package.json`, sem `db/`, sem `srv/`, sem `.claude/`, sem CI.
- **Template**: `mav-cap-template/` v1.0.0 (58 arquivos) nasce **PostgreSQL** por decisão própria (ADR-0003): `package.json:10` (`@cap-js/postgres`), `:24` (`"deploy": "cds deploy --to postgres"`), `:32-41` (`cds.requires.db.kind: postgres`); `mta.yaml:57-74` (db-deployer com `path: gen/pg`) e `:84-87` (resource PostgreSQL `existing-service`). Perfis `[development]`/`[test]` já são `sqlite :memory:` (`package.json:43-63`). CI com 4 portões (`.github/workflows/ci.yml:39-46`). Skills em `.claude/skills/` (6), subagente `revisor-adversarial`, scripts Node puros (`gen-index`, `lint-doc-links`, `run-all-tests` com contrato 0/42, `init-project`). Esqueleto CDS: `entity Items` de exemplo (`db/schema.cds:34`), namespace de placeholder `mav.novoprojeto` (`db/schema.cds:6`) *(grafia restaurada — finding F4: o init substituiu este literal aqui dentro)*.
- **`init-project.js`**: substitui os literais de placeholder `mav-novo-projeto`/`mav.novoprojeto` *(grafia restaurada — F4)* em todos os arquivos de texto **do repo onde roda** (`init-project.js:30-31`, `:105-131`), pula `.git/node_modules/gen/dist/mta_archives` (`:37`), preserva a si mesmo (`:112`), falha com uso claro sem argumento (`:80-84`) e aceita namespace explícito como 2º argumento (`:94`).
- **Norma vigente**: master Planejado (P1..P16) e ROTEIRO §4.1 com os 7 passos da F0.

### 1.2 Problema

1. O golden path (metodologia, skills, CI, standards) ainda **não existe dentro do produto** — de F1 em diante o ciclo do ROTEIRO §1 pressupõe tudo isso no repo.
2. O template entrega o processo certo com o **banco errado para este produto**: PG (ADR-0003) contra a decisão HANA/mtxs do master (P2). Adaptar depois de F1/F2 seria retrabalho sobre config já consumida.
3. As **13 decisões estruturais do master ainda não têm ADR materializado** — e o checklist §7 do master exige todos Aceitos antes de F2.
4. As **lições L1–L10** (herança paga do Sentinel) ainda não estão versionadas no repo do produto — risco de redescoberta cara (master R1).

### 1.3 Objetivo (verificável)

Ao final da execução, na raiz de `mav-context-engine/`:

1. `Get-FileHash` dos 4 docs do P3 **idêntico** antes/depois da instanciação inteira (cópia + init + adaptações).
2. `npm ci` conclui sem erro; `npx cds compile srv` conclui sem erro; `npm test` → exit 0 (unit PASS, integração PASS pós-install); `npm run lint:docs` → exit 0 com `docs/INDEX.md` **incluindo os 4 docs pré-existentes**.
3. `grep -c "@sap/cds-mtxs" package.json` → 1; `grep -c "@cap-js/hana" package.json` → 1; `grep -ci "postgres" package.json mta.yaml` → **0**.
4. `grep -rn "mav-novo-projeto\|mav\.novoprojeto" .` (fora de `scripts/init-project.js`, `node_modules/` **e do par PLAN/PROMPT desta frente** — que documenta os placeholders como texto, finding F4) → 0; `grep -rn "mav\.contextengine" .` → 0 **com as mesmas exclusões** (o P4 deste PLAN menciona o token ao documentar a derivação errada).
5. `ls docs/architecture/adr/` → **16 arquivos ADR** (números 0001..0018, com 0004/0005 reservados ao baseline abandonado — nunca existiram como arquivo; finding F5) + README e TEMPLATE_ADR; `grep -n "Substituíd" docs/architecture/adr/ADR-0003-*.md` → 1 hit apontando o ADR-0014.
6. `grep -c "^### L" docs/standards/pitfalls.md` → 10 (L1–L10 presentes, cada uma com origem e requisito).
7. `AGENTS.md` do produto lista as invariantes do produto — `grep -n "Plano B" AGENTS.md` ≥ 1 (fronteira P12 declarada).
8. Baseline registrado: outputs reais dos 4 portões do CI colados na nota de fecho deste PLAN (referência do gate final — ROTEIRO §7.2).

---

## 2. Modelo de dados

**Sem schema change de negócio.** O `db/schema.cds` do template permanece como esqueleto de exemplo, apenas com o namespace renomeado pelo init (`mav.novoprojeto` → `mav.context`); o modelo real do produto (master §2) é entrega da **F2**.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `entity Items` (exemplo do template) | **Existente** | `mav-cap-template/db/schema.cds:34` — chega pela cópia; substituída na F2 |
| ADR-0006..0018 | **NOVOS (criados neste PLAN)** | `docs/architecture/adr/` (via `/new-adr`, §4.5) |
| Seção L1–L10 em pitfalls | **NOVA (criada neste PLAN)** | `docs/standards/pitfalls.md` (§4.6) |
| Nenhuma entidade CDS nova | — | — |

---

## 3. Arquitetura — decisões

### 3.1 Mecanismo de instanciação (decisão central da frente)

| Critério | **A — copiar com exclusão, depois init in place (escolhida)** | B — instanciar em staging e mover por cima | C — rodar init no template e copiar o resultado |
|---|---|---|---|
| Protege os 4 docs (P3) | Sim — 1 exclusão na cópia + hash-check | Sim, mas com 2 momentos de colisão (mover) | Sim na cópia, **não** no template |
| Preserva o golden path | Sim — template intocado | Sim | **Não** — o init renomearia o próprio template (irreversível sem git) |
| Simplicidade/auditabilidade | 1 cópia + 1 init + relatório do script | staging temporário + move + limpeza | — |

**C rejeitada** em 1 frase: contamina o template, que é o golden path de todos os projetos futuros da MAV. **B rejeitada:** mais passos e mais janelas de erro para o mesmo resultado. **A escolhida** — cópia com `robocopy /E /XD .git node_modules /XF OVERVIEW.md` (a única colisão de nome é `docs/architecture/OVERVIEW.md`; os demais docs do P3 não existem no template — o hash-check dos 4 cobre qualquer engano), seguida de `npm run init -- mav-context-engine mav.context` **dentro do produto** (P4).

**Fronteira F0×F1 do mtxs (decisão registrada):** a F0 **instala e aponta o alvo** (deps + perfil `hana` de produção + mta com HDI) sem ligar `multitenancy` — ligar o sidecar sem saas-registry/XSUAA provisionados (entitlements da F1) criaria um repo que não sobe nem local. O esqueleto continua executável em `sqlite` nos perfis dev/test, que é o que sustenta o contrato 0/42 do runner desde o dia zero.

### 3.2 Tabela de corrida

**Não se aplica** — a F0 não introduz caminho concorrente sobre estado com dono (nenhum job, worker ou fila; execução única e sequencial).

### 3.3 Diagrama (ASCII)

```
mav-cap-template (intocado)
   │ ① robocopy /E  /XD .git node_modules  /XF OVERVIEW.md
   ▼
mav-context-engine (4 docs preservados + árvore do template)
   │ ② npm run init -- mav-context-engine mav.context     (in place)
   │ ③ adaptação PG→HANA/mtxs (package.json, mta.yaml)    §4.3–§4.4
   │ ④ ADRs 0006–0018 + ADR-0003→Substituído              §4.5
   │ ⑤ pitfalls L1–L10 · entrypoints · CHANGELOG          §4.6–§4.7
   │ ⑥ npm ci → compile → test → lint:docs (INDEX regen)  §4.8
   ▼
baseline registrado (nota de fecho) → F1 destravada
```

---

## 4. Implementação

### 4.1 Ato 1 — cópia com exclusão

```powershell
robocopy "..\mav-cap-template" "." /E /XD .git node_modules /XF OVERVIEW.md
# antes: Get-FileHash dos 4 docs do P3 → guardar
# depois do §4.8: Get-FileHash de novo → comparar (TC-F0-1)
```

O template não tem `node_modules/` nem `.git/` hoje (nunca foi inicializado), mas as exclusões ficam no comando por segurança de re-execução. `OVERVIEW.md` é excluído **por nome** — existe um único arquivo com esse nome no template (`docs/architecture/OVERVIEW.md`), exatamente o que colide.

### 4.2 Ato 2 — init in place

```powershell
npm run init -- mav-context-engine mav.context
```

Namespace **explícito** (P4). O relatório do script (arquivo por arquivo + totais) é colado na validação da etapa. Os 4 docs do P3 não contêm os literais de placeholder — o init não os toca (o hash-check prova).

### 4.3 `package.json` — PG sai, HANA/mtxs entram

```jsonc
// ANTES (mav-cap-template/package.json:9-14, :20-29, :30-42)
"dependencies": { "@cap-js/postgres": "^2.1.2", "@sap/cds": "^9", "@sap/xssec": "^4", "express": "^4" },
"scripts": { ..., "deploy": "cds deploy --to postgres", ... },
"cds": { "requires": { "db": { "kind": "postgres", "impl": "@cap-js/postgres", "[production]": { "pool": {...} } }, ... } }

// DEPOIS
"dependencies": { "@cap-js/hana": "^2", "@sap/cds": "^9", "@sap/cds-mtxs": "^3", "@sap/xssec": "^4", "express": "^4" },
"scripts": { ... },              // script "deploy" REMOVIDO (deploy HANA é via HDI deployer/mtxs — F1)
"cds": { "requires": {
    "[production]":  { "db": { "kind": "hana", "impl": "@cap-js/hana" }, "auth": { "kind": "xsuaa" } },
    "[development]": { "db": { "kind": "sqlite", "impl": "@cap-js/sqlite", "credentials": { "url": ":memory:" } } },
    "[test]":        { "db": { "kind": "sqlite", "impl": "@cap-js/sqlite", "credentials": { "url": ":memory:" } }, "auth": { "kind": "mocked" } }
} }
// multitenancy: NÃO ligado na F0 (P2) — a F1 adiciona "[production]": { "multitenancy": true } + config do sidecar
```

As versões exatas de `@cap-js/hana`/`@sap/cds-mtxs` compatíveis com `@sap/cds ^9` são **fixadas na ETAPA 0 do PROMPT** (consulta ao registry npm no momento da execução — R1), nunca inventadas aqui.

### 4.4 `mta.yaml` — deployer HDI no lugar do deployer PG

```yaml
# ANTES (mta.yaml:57-74 + :84-87): db-deployer path gen/pg + resource PostgreSQL existing-service
# DEPOIS (esqueleto F0 — ativação real na F1):
modules:
  - name: mav-context-engine-db-deployer
    type: hdb
    path: gen/db
    requires: [ { name: mav-context-engine-hdi } ]
resources:
  - name: mav-context-engine-hdi
    type: com.sap.xs.hdi-container
    parameters: { service: hana, service-plan: hdi-shared }
# comentário no arquivo: com mtxs ativo (F1), o provisionamento POR TENANT é do sidecar via
# Service Manager; este container é a persistência do provider. XSUAA/Destination seguem
# comentados até F1. O cabeçalho do mta (que citava gen/pg) é atualizado para gen/db.
```

Validação da F0: parse YAML + estrutura — **sem deploy** (P6).

### 4.5 ADRs — materializar as decisões do master

Via `/new-adr` (skill disponível no repo após o ato 1), na ordem 0006→0018, cada um com Contexto/Decisão/Consequências extraídos da seção correspondente do master: 0006 (§3.4 canal) · 0007 (R6 operação sem `/internal`) · 0008 (§3.1 Object Store) · 0009 (P11 artefato dual/tiers) · 0010 (P12/§11.4 fronteira e governança) · 0011 (§11.3 consumo de IA) · 0012 (§11.5/§10 grounding×corpus) · 0013 (P16/§3.5 UI híbrida/Work Zone) · 0014 (§3.1 HANA+mtxs) · 0015 (P9/§2.2 modelo limpo) · 0016 (P10/§3.2 fila única) · 0017 (P8/§3.3 porta push) · 0018 (P15 auditoria via plugin). Status **Proposta** ao nascer; a promoção a **Aceita** é ato do operador na revisão desta frente (checklist do master: todos Aceitos antes de F2). `ADR-0003` recebe o bloco `Substituído pelo ADR-0014` (0004/0005 citados só no texto do 0014 — P5). `adr/README.md` ganha as 13 linhas de índice.

### 4.6 `pitfalls.md` — lições L1–L10

Nova seção ao final: `## Lições do produto (L1–L10) — herança da referência Sentinel`, com uma subseção `### L<N> — <título>` por lição, cada uma com **Sintoma → Causa → Requisito no produto** (texto do master §1.4) e a frente que a prova (suíte TC-CTX-11 no gate final). Nenhuma remoção do conteúdo genérico existente do template.

### 4.7 Entrypoints e metadados

- `AGENTS.md`: mantém as 6 invariantes do template e **acrescenta** as do produto — fronteira Plano A/B (P12, com a frase "somente leitura no nível da conexão"), modelo limpo (P9, com o grep proibitivo de `orgunit|matrix`), fila única (P10), consumo de IA só via Orchestration (§11.3 do master); a tabela de frentes ganha linha para os 4 docs fundadores.
- `README.md`: descrição do produto + tagline, links para os 4 docs, "como nasceu" (template v1.0.0 + este PLAN), como rodar (`npm ci`/`test`/`lint:docs`).
- `docs/ONBOARDING.md`: ordem de leitura passa a começar por POSICIONAMENTO → OVERVIEW → master → ROTEIRO.
- `docs/process/CHANGELOG.md`: entrada "instanciado do mav-cap-template v1.0.0 em 2026-08-06, adaptado a HANA/mtxs (ADR-0014)". `TEMPLATE_VERSION` preservado com sufixo de instanciação.
- `CLAUDE.md` do template (1 linha → AGENTS.md) chega pela cópia e permanece.

### 4.8 INDEX e validação local

`npm run gen:index` (o INDEX passa a listar os 4 docs pré-existentes + os ADRs novos) → `npm run lint:docs` → `npm test` → `npx cds compile srv`. Outputs reais registrados como **baseline** (P7, objetivo 1.3-8).

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Request/ação | Esperado |
|---|---|---|---|---|
| TC-F0-1 | Preservação dos 4 docs (happy path do P3) | Hash dos 4 docs antes do §4.1 | Instanciação completa (§4.1–§4.8) | `Get-FileHash` idêntico nos 4; `docs/architecture/OVERVIEW.md` segue sendo o do produto (`grep -c "greenfield" docs/architecture/OVERVIEW.md` ≥ 1) |
| TC-F0-2 | Init com namespace explícito | Ato 1 concluído | `npm run init -- mav-context-engine mav.context` | Relatório do script > 0 arquivos; greps do objetivo 1.3-4 zerados; `db/schema.cds` linha 6 = `namespace mav.context;` |
| TC-F0-3 | Guard do init sem argumento (proibitivo) | — | `node scripts/init-project.js` | Exit 1 com mensagem de uso; **zero** arquivos modificados (`init-project.js:80-84`) |
| TC-F0-4 | Compile no alvo HANA | §4.3 aplicado; `npm ci` ok | `npx cds compile srv` | Exit 0 (modelo compila com os novos requires) |
| TC-F0-5 | Contrato 0/42 preservado (fallback) | Antes de `npm ci` | `npm test` | Unit PASS + integração SKIP 42 com mensagem clara; após `npm ci`: 2 PASS, exit 0 |
| TC-F0-6 | Lint e INDEX gerado | §4.8 | `npm run lint:docs` | Exit 0; INDEX contém POSICIONAMENTO, ROTEIRO, OVERVIEW, master e os ADRs novos |
| TC-F0-7 | ADRs completos | §4.5 | `ls docs/architecture/adr/` + greps | 0001..0018 presentes; 0003 com "Substituído pelo ADR-0014"; README com índice atualizado |
| TC-F0-8 | Guard de resíduos (proibitivo) | Tudo aplicado | Greps do objetivo 1.3-3/4 | `postgres` → 0 em package.json/mta.yaml; placeholders → 0; `mav.contextengine` → 0 |

Retrocompatibilidade: **não se aplica** (primeiro código do repo — não há consumidor anterior). Fallback/default coberto por TC-F0-3 e TC-F0-5.

### 5.2 Cadeia de observação

**Não se aplica** — a F0 não tem efeito visível a usuário final (PLAN_GUIDE §3.8, "quando não aplicar"): é fundação de repositório. O equivalente operacional é o baseline do objetivo 1.3-8, com outputs reais colados na nota de fecho.

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Compatibilidade de versões `@cap-js/hana`/`@sap/cds-mtxs` × `@sap/cds ^9` (fixadas só na execução) | `npm ci`/compile falham | ETAPA 0 do PROMPT consulta as versões vigentes no registry npm e trava com `^`; TC-F0-4/5 são o smoke; incompatibilidade vira finding antes de tocar o resto |
| R2 | Cópia via OneDrive (locks/sync parcial) | Árvore incompleta | `robocopy` com conferência de contagem de arquivos ao final; re-execução do §4.1 é idempotente e segura |
| R3 | Alguma etapa posterior tocar um doc fundador | Doc fundador alterado sem intenção | O hash-check dos 4 (TC-F0-1) roda **depois de tudo** (§4.8), não só depois da cópia |
| R4 | Dep mtxs instalada sem ativação gerar warning/comportamento inesperado em `cds watch`/`cds-serve` local | Ruído no dev; suíte instável | P2 documenta a fronteira F0×F1; qualquer warning observado vira entrada em pitfalls; **nunca** ligar `multitenancy` na F0 para silenciar |
| R5 | CI autoriado mas não ativado (P7 — ato do operador) | Portões só locais até o push | Baseline local registrado na nota de fecho; ativação do CI listada no handoff da frente ao operador |

---

## 7. Checklist

- [ ] `Get-FileHash` dos 4 docs (P3): idêntico antes/depois — evidência colada no PROMPT (TC-F0-1)
- [ ] `grep -c "@sap/cds-mtxs" package.json` → 1 · `grep -c "@cap-js/hana" package.json` → 1 · `grep -ci "postgres" package.json mta.yaml` → 0
- [ ] `grep -rn "mav-novo-projeto\|mav\.novoprojeto" --exclude-dir=node_modules --exclude=init-project.js --exclude=PLAN_CTX_FUNDACAO.md --exclude=PROMPT_CTX_FUNDACAO.md .` → 0 · `grep -rn "mav\.contextengine" .` → 0 com as mesmas exclusões (P4)
- [ ] `grep -n "namespace mav.context;" db/schema.cds` → 1 hit
- [ ] `ls docs/architecture/adr/ | grep -c "ADR-00"` → **16** (0004/0005 reservados, nunca arquivos — F5) · `grep -n "Substituída por \[ADR-0014\]" docs/architecture/adr/ADR-0003-*.md` → 1
- [ ] `grep -c "^### L" docs/standards/pitfalls.md` → 10
- [ ] `grep -n "Plano B" AGENTS.md` → ≥ 1 (invariante da fronteira declarada no entrypoint)
- [ ] `npm test` → exit 0 · `npm run lint:docs` → exit 0 · `npx cds compile srv` → exit 0 (outputs no baseline da nota de fecho)
- [ ] `docs/INDEX.md` gerado contém os 4 docs fundadores (grep dos 4 títulos)
- [ ] `.claude/skills/` presente com as 6 skills (ROTEIRO §4.1-7): `ls .claude/skills | wc -l` → 6
- [ ] Entrega ao operador: lista de entitlements do ROTEIRO §3 com status verificado (existe/pendente + frente bloqueada)

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo/comando |
|---|---|---|
| 0 | Re-validação de premissas: versões vigentes HANA/mtxs (R1), hash dos 4 docs, template intocado | ETAPA 0 do PROMPT |
| 1 | Ato 1: cópia com exclusão (§4.1) + conferência de contagem | `robocopy` |
| 2 | Ato 2: init com namespace explícito (§4.2) + relatório colado | `npm run init -- mav-context-engine mav.context` |
| 3 | Adaptação HANA/mtxs (§4.3–§4.4) | `package.json`, `mta.yaml` |
| 4 | `npm ci` + smoke (TC-F0-4/5) | terminal |
| 5 | ADRs 0006–0018 + 0003 Substituído + índice (§4.5) | `docs/architecture/adr/*` |
| 6 | Pitfalls L1–L10 (§4.6) | `docs/standards/pitfalls.md` |
| 7 | Entrypoints e metadados (§4.7) | `AGENTS.md`, `README.md`, `docs/ONBOARDING.md`, `docs/process/CHANGELOG.md`, `TEMPLATE_VERSION` |
| 8 | INDEX + lints + suítes + compile; registrar **baseline** (§4.8, objetivo 1.3-8) | `npm run gen:index` · `npm run lint:docs` · `npm test` · `npx cds compile srv` |
| 9 | Rodada final: checklist §7 completo + hash final dos 4 docs + lista de entitlements entregue ao operador | — |

*(Sem seção de Frontend: a F0 não inclui app UI5 — o shell nasce na F7.)*
