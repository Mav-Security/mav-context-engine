# PROMPT — Guard `check-apps` das 5 superfícies do shell + guia de wiring

**Ref:** [`PLAN_CTX_OCP_SHELL.md`](PLAN_CTX_OCP_SHELL.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide; esqueleto normativo do guard na §4.1, identidade por superfície na §3.2a, allowlist na §3.3, self-test na §3.4, escopo FAIL/WARN na §3.5); [ADR-0002](../../architecture/adr/ADR-0002-apps-ui5-em-shell-separado.md) (o trabalho é no repo `../mav-context-engine-shell`; o PLAN/PROMPT vivem aqui — precedente do par UI_WORKZONE); molde local: `../mav-context-engine-shell/tools/check-deps.js` (165 linhas — contrato de saída `[check-deps] FALHA — N problema(s)` + exit 1 no fecho, estilo de comentário em pt); norma vizinha: `../mav-context-engine-shell/docs/qualidade-ui.md` (a paridade i18n dos tiles é DELA, não deste guard).
**Pré-requisito:** o working tree do shell com as 5 superfícies íntegras — re-medido em **2026-08-18** (valores pinados na ETAPA 0). O shell **não tem histórico git** (nenhuma revisão): toda verificação de premissa lá é por **working tree** (grep/ls), e a prova de integração via histórico não se aplica — os reverts de mutação são conferidos por `git hash-object` (que não depende de histórico). **Ordem na onda:** este PROMPT executa **antes** de [PLAN_CTX_CONSOLIDACAO_FRONT](PLAN_CTX_CONSOLIDACAO_FRONT.md) (ainda em `docs/work/`, sem PROMPT) — os dois editam a MESMA linha do `lint`; aquele **concatena** `check:front` depois, nunca substitui.
**Resultado:** `npm run lint` no shell roda `eslint → check:deps → check:apps` e sai **0** no tree atual, imprimindo `[check-apps] self-test OK — N mutações detectadas` (N ≥ 11), o sumário `7 app(s) × 5 superfícies` e **nenhuma** linha de WARN de vizId (paridade 6/6). Remover qualquer entrada de qualquer superfície → exit 1 nomeando `app: superfície — o que falta` (provado pelo self-test em memória e por 1 mutação manual com outputs colados). Entrada fantasma ou allowlist órfã → exit 1. `../mav-context-engine-shell/docs/new-app-guide.md` existe com os pontos 0–9, termina em `npm run lint` como fecho executável e não contém nenhuma instrução de editar lógica de controller.

**Criticidade:** NÃO-CRÍTICO — lint estático em série na cadeia do `npm run lint` do shell; nenhum caminho de runtime, persistência, worker ou tenant. Seção `ATALHO DE VALIDAÇÃO PROFUNDA` removida conforme nota do template.

## Diretivas de Implementação

1. **Consistência de padrão** — O guard replica o molde local `tools/check-deps.js`: Node puro (`fs`+`path`), mensagens em português, contrato de saída `[check-apps] FALHA — N problema(s)` + `process.exit(1)` / `[check-apps] OK …` + exit 0, header de comentário explicando POR QUE o arquivo existe. O guia replica o tom da `docs/qualidade-ui.md`.
2. **Zero breaking changes** — Nenhum arquivo de app, approuter, mta ou cdm muda; o `package.json` do shell só **concatena** `&& npm run check:apps` à cadeia existente do `lint` e adiciona o script `check:apps`; zero dependência nova (P4 do PLAN — sem `js-yaml`, sem parser XML); `eslint.config.js` intocado (`:38` já cobre `tools/*.js`).
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As âncoras foram medidas em **2026-08-18**; o arquivo evolui — âncoras nominais, a ETAPA 0 fixa o estado corrente.
4. **Validação de premissas externas** — Todo recurso citado é verificado na ETAPA 0 (`grep`/`ls`/`node -e`) antes da primeira linha de código; os valores esperados são os pinados abaixo — divergência é parada do §10.2.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — Nenhuma API de framework: o guard usa só `fs`/`path`/`JSON.parse` do Node, padrão já provado pelos tools vizinhos.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega. Os contratos que controlam fluxo são as **formas dos arquivos do próprio shell**, extraídas por âncora (PLAN §3.2) e medidas em 2026-08-18: `xs-app.json`/`cdm.json`/`manifest.json` por `JSON.parse`; `mta.yaml` por `/-\s*name:\s*(ctx-[a-z-]+)\s*\n\s*type:\s*html5/` e `/artifacts:\s*\[\s*(ctx-[a-z-]+)\.zip\s*\]/`; `url-normalizer.js` pelo bloco `const APPS = [...]` (strings com aspas DUPLAS); `Launchpad.view.xml` por `/url="\/(ctx-[a-z-]+)\/"/`. A rede é a **anti-vacuidade R8**: superfície extraída vazia = FAIL estrutural próprio ("âncora não encontrada — a forma mudou, atualize o extrator"), nunca "0 problemas".
8. **Identidade por superfície (PLAN §3.2a)** — Superfícies 1/2/3/5 casam pelo **nome da pasta**; a superfície 4 (`cdm.json`) casa pelo **`sap.app.id` do manifest**, nunca pela pasta: no `ctx-onboarding` o id é `ctxonboarding` (≠ pasta, deliberado). Casar a 4 pela pasta acusaria falso-fantasma no onboarding.
9. **Allowlist explícita e comentada (PLAN §3.3)** — `EXCECOES` com motivo por entrada, citando a âncora (`mta.yaml:179`); entrada sem app no disco = FAIL (órfã). Nasce com **exatamente** a exceção do `ctx-launchpad` (cdm + tile), nenhuma outra.
10. **Self-test SEMPRE antes de julgar (PLAN §3.4)** — `selfTest(modelo)` roda em TODA execução, com mutações **em memória** sobre clones do modelo real; mutação não detectada → exit 1 `self-test FALHOU` antes do veredito do tree. `MUTACOES.length ≥ 11` (≥1 por regra R1..R8 e 1 por **mensagem** distinta: R1×2, R3×2, R6×2), conferido contra a lista de mensagens de `verificar()`; convenção no cabeçalho: regra ou mensagem nova entra com a mutação na mesma entrega. O caminho de WARN do R9 é provado à parte (TC-SHELL-13): mutar 1 `vizId` produz a linha de WARN, sem exit 1.
11. **R9 é WARN puro** — divergência vizId↔inbound **não** entra em `problemas[]` nem muda o exit code; imprime nomeando o par apenas quando divergir (hoje: 6/6 casam, execução limpa não menciona R9). Promoção a FAIL é decisão futura amarrada ao serving da federação (R4 do PLAN) — não desta entrega.
12. **Harvest sem import (P2)** — `grep -rn "sentinel" ../mav-context-engine-shell/tools/check-apps.js` → 0; no guia, **exatamente 1** menção nomeada a `sentinel-shell/docs/new-app-guide.md`, no bloco de anti-lição.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada** — validação runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador. Ambiente genuinamente indisponível (sem login/credencial/dados) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador — nunca "smoke pendente — checks listados"; o par não é arquivado com ela aberta. (Nesta entrega não há deploy: o runtime é o próprio lint do shell, local.)
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

Um app novo no shell exige ~10 edições em 7 arquivos, mantidas em sincronia **por comentário** — e esquecer o `cdm.json`, o tile ou o `sap.cloud.service` não quebra build: o app **some da superfície em silêncio**. Esta entrega transforma a disciplina em guard (`tools/check-apps.js`, amarrado no `npm run lint` do shell, com self-test por mutação em toda execução) e escreve o checklist de wiring que não existia (`docs/new-app-guide.md`). Todo o trabalho é no repo `../mav-context-engine-shell`; o par PLAN/PROMPT vive aqui (ADR-0002).

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura (repo shell + este repo).

PLAN atualizado e PROMPT redigidos em **2026-08-18**. Se a execução ocorrer >7 dias depois, re-rodar **todos** os checks e abortar/atualizar em divergência. O shell não tem histórico git (nenhuma revisão) — **toda** verificação abaixo é de working tree; a checagem de integração via histórico do template não se aplica, com esta justificativa registrada.

Rodar a partir de `../mav-context-engine-shell/`:

- [ ] `ls -d apps/*/` → **8** pastas: `ctx-launchpad ctx-matrices ctx-onboarding ctx-rules ctx-runs ctx-settings ctx-sources shared`
- [ ] Rotas: `node -e` sobre `approuter/xs-app.json` → **28** rotas de app (4 por app: grafias `ctx-x` e `ctxx` × formas `(|\?.*)$` e `(.*)$`) e o fallback `^/(.*)$` **por último** (medido 2026-08-18: índice 32 de 33)
- [ ] `grep -n "const APPS" approuter/url-normalizer.js` → `:43`; **7** entradas com aspas duplas até `:51`; comentário da sincronia manual em `:40-41`
- [ ] `mta.yaml`: `grep -cE '^\s+type:\s*html5'` → **7** · `grep -cE 'artifacts:.*\.zip'` → **7** (launchpad incluso) · `grep -n "solution-id:"` → `:39` = `mavctxengine` · exceção do launchpad comentada (`:179`, `:185`) · `grep -n "stage-cdm" mta.yaml` → `:60` (before-all)
- [ ] `workzone/cdm.json`: **5** entidades `_version 3.0.0` (2 `catalog`, 2 `group`, 1 `role` — por `identification.entityType`); role com **6** apps; `ctx-launchpad` fora; o onboarding aparece como **`ctxonboarding`**
- [ ] Manifests: 7/7 com `sap.cloud.service = mavctxengine`; `sap.app.id` = pasta em 6/7 e **`ctxonboarding`** no `ctx-onboarding`; paridade vizId↔inbound **6/6** (nenhuma divergência)
- [ ] Tiles: `grep -c "<GenericTile" apps/ctx-launchpad/webapp/view/Launchpad.view.xml` → **6**; `grep -cE '^tile' apps/ctx-launchpad/webapp/i18n/i18n.properties` → **18** (3 × 6); controller genérico lê `getUrl()` (`Launchpad.controller.js:36`) — nenhuma tabela de URLs nele
- [ ] Cadeia do lint: `grep -n '"lint"\|"check:' package.json` → `:9` `"lint": "eslint . && npm run check:deps"` e `:10` `"check:deps"`; `grep -n "tools" eslint.config.js` → `:38` cobre `tools/*.js`
- [ ] Símbolos NOVOS ainda ausentes: `ls tools/check-apps.js docs/new-app-guide.md` → **não existem**; `grep -rn "check:apps" package.json` → 0; `ls docs/` → só `qualidade-ui.md`
- [ ] Molde: `grep -c "" tools/check-deps.js` → **165**; contrato de saída no fecho (`[check-deps] FALHA` / `OK` / exit)
- [ ] Neste repo: `ls docs/work/PLAN_CTX_CONSOLIDACAO_FRONT.md` → existe **sem** PROMPT par (a ordem da onda está aberta para este executar primeiro)

**Runtime:** n/a (only static) — etapa de leitura/medição; nenhum caminho é exercitado.

---

## ETAPA 1 — `tools/check-apps.js`: coletar + verificar R1–R9 + EXCECOES (Complexidade: Alta)

**Arquivos:** `../mav-context-engine-shell/tools/check-apps.js` (NOVO)

Implementar conforme o esqueleto normativo do PLAN §4.1, com as decisões §3.2/§3.2a/§3.3/§3.5. Estrutura obrigatória: **todo I/O em `coletar()`**; `verificar(modelo)` **pura** devolvendo `problemas[]` com mensagens no formato `app: superfície — o que falta`; `EXCECOES` congelada com motivo por entrada.

### 1.1 `coletar()`

Devolve o modelo com: `disco` (pastas `apps/ctx-*` com `webapp/` — mesmo predicado do `sync-shared.js`), `rotas` (Map chave→Set das formas + índices de posição + índice do fallback), `apps` (bloco `const APPS = [...]`), `mtaModulos`, `mtaZips`, `solutionId`, `cdm` (viz `appId`+`vizId` de catálogos/grupos; `apps[].id` da role), `tiles`, `manifests` (Map **pasta** → `{ id, service, inbounds }` — o `id` é a chave de junção da superfície 4, Diretiva 8).

### 1.2 `verificar(m)` — as regras

- **R1** cada app do disco tem as 4 rotas (nomeia forma/grafia faltante) **e** toda rota de app vem ANTES do fallback (2 mensagens distintas);
- **R2** cada app do disco está na lista `APPS`;
- **R3** módulo html5 E artifact `.zip` no mta (mensagens distintas: "sem módulo html5" ≠ "fora do app-content");
- **R4** cada app (salvo `EXCECOES[app].cdm`) está em ≥1 catálogo, ≥1 grupo e na role — **casado pelo `manifests[pasta].id`** (Diretiva 8), nomeando qual das três entradas falta;
- **R5** cada app (salvo `EXCECOES[app].tile`) tem `GenericTile url="/app/"` na view;
- **R6** fantasmas: entrada em qualquer superfície sem app no disco (na superfície 4, id sem manifest correspondente) = FAIL; allowlist órfã = FAIL (2 mensagens distintas);
- **R7** `manifests[pasta].service === solutionId` para os 7;
- **R8** anti-vacuidade: qualquer superfície extraída vazia = FAIL estrutural "âncora não encontrada — a forma do arquivo mudou, atualize o extrator";
- **R9** WARN (fora de `problemas[]`): `vizId` do cdm ∉ `inbounds` do app dono — `console.log` nomeando o par, só quando divergir (Diretiva 11).

### Validação da Etapa 1

**Estática:**

- [ ] `node --check ../mav-context-engine-shell/tools/check-apps.js` → limpo
- [ ] `grep -n "function coletar\|function verificar" tools/check-apps.js` → 2 hits; `grep -n "EXCECOES" tools/check-apps.js` → bloco com motivo citando `mta.yaml:179`; `grep -c "require(" tools/check-apps.js` → só `fs`/`path` (zero dependência)
- [ ] `grep -rn "sentinel" tools/check-apps.js` → **0**

**Runtime:**

- [ ] Comando: `node tools/check-apps.js` (no shell)
  Output esperado: exit **0**; sumário `[check-apps] 7 app(s) × 5 superfícies`; `[check-apps] OK — toda superfície cita todo app (e nada além)`; **nenhuma** linha de WARN de vizId

**Após concluir:** documentar findings.

---

## ETAPA 2 — Self-test por mutação embutido (Complexidade: Média)

**Arquivos:** `../mav-context-engine-shell/tools/check-apps.js`

`selfTest(modelo)` executado **antes** de `verificar()` em toda invocação: clona o modelo (em memória), aplica cada linha de `MUTACOES` e exige que `verificar(clone)` produza mensagem casando `esperaSubstring` (app + superfície). Mutação não detectada → `[check-apps] self-test FALHOU — <nome>` + exit 1, antes de julgar o tree.

Cobertura mínima de `MUTACOES` (≥ **11**, Diretiva 10), mapeada aos cenários do PLAN §5.1:

| Mutação | Cenário | FAIL esperado |
|---|---|---|
| remove 1 das 4 formas de rota do `ctx-settings` | TC-SHELL-2 | app + `xs-app.json` + forma/grafia |
| move a rota de `ctx-rules` para depois do fallback | TC-SHELL-12 | `rota após o fallback estático` |
| remove `ctx-runs` de `apps` | TC-SHELL-3 | app + `url-normalizer.js` |
| remove o módulo html5 de 1 app | TC-SHELL-4a | `sem módulo html5` |
| remove o artifact `.zip` de 1 app | TC-SHELL-4b | `fora do app-content` |
| remove a viz do grupo de `ctx-sources` | TC-SHELL-5 | qual das 3 entradas do cdm falta |
| remove o tile do `ctx-rules` | TC-SHELL-6 | app + `Launchpad.view.xml` |
| injeta `ctx-fantasma` na lista `APPS` | TC-SHELL-7 | `entrada sem app no disco` |
| injeta `EXCECOES["ctx-morto"]` no clone | TC-SHELL-8 | `allowlist órfã` |
| muta `service` de 1 manifest | TC-SHELL-10 | app + valor esperado (`solution-id`) |
| esvazia a extração de 1 superfície | TC-SHELL-9 | `âncora não encontrada` (R8) |

Mais a prova do caminho de WARN (fora de `MUTACOES`, sem exit): mutar 1 `vizId` → a linha de WARN nomeando o par É produzida (TC-SHELL-13). E o TC-SHELL-8 (lado positivo): a ausência real do `ctx-launchpad` em cdm+tile **não** acusa (coberta pela exceção).

### Validação da Etapa 2

**Estática:**

- [ ] `MUTACOES.length` ≥ 11, conferido **contra a lista de mensagens distintas de `verificar()`** (R1×2, R3×2, R6×2 + R2/R4/R5/R7/R8); convenção declarada no cabeçalho do guard

**Runtime:**

- [ ] Comando: `node tools/check-apps.js` → exit **0**; output contém `[check-apps] self-test OK — N mutações detectadas` com **N ≥ 11**, e a asserção do caminho de WARN (TC-SHELL-13) passa

**Após concluir:** documentar findings.

---

## ETAPA 3 — Wiring do call site na cadeia do lint (Complexidade: Trivial)

**Arquivos:** `../mav-context-engine-shell/package.json`

```jsonc
// ANTES (package.json:9-10)
"lint": "eslint . && npm run check:deps",
"check:deps": "node tools/check-deps.js"
// DEPOIS
"lint": "eslint . && npm run check:deps && npm run check:apps",
"check:deps": "node tools/check-deps.js",
"check:apps": "node tools/check-apps.js"
```

Só concatenar — `eslint` e `check:deps` intocados (a cadeia final da onda, com `check:front` de [PLAN_CTX_CONSOLIDACAO_FRONT](PLAN_CTX_CONSOLIDACAO_FRONT.md), é responsabilidade daquele PLAN, que também não pode apagar o `check:apps`).

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "check:apps" ../mav-context-engine-shell/package.json` → **2** (definição + cadeia) — guarda E call site com arquivo:linha registrados

**Runtime:**

- [ ] Comando: `npm run lint` (no shell) → exit **0**; output encadeia eslint → `[check-deps] OK` → `[check-apps] self-test OK` → `[check-apps] OK`

**Após concluir:** documentar findings.

---

## ETAPA 4 — Mutação manual TC-SHELL-11 (prova fora de memória) (Complexidade: Baixa)

**Arquivos:** `../mav-context-engine-shell/approuter/url-normalizer.js` (mutado e revertido por edição)

O self-test prova as regras em memória; esta etapa prova o guard **de ponta a ponta no disco**: registrar `git hash-object` do arquivo, remover de verdade `"ctx-settings"` da lista `APPS`, rodar `npm run check:apps` (exit 1 esperado, nomeando `ctx-settings: url-normalizer.js`), **colar o output real**, restaurar por edição e conferir hash idêntico; rodar de novo (exit 0, output colado).

### Validação da Etapa 4

**Estática:**

- [ ] Hash do `url-normalizer.js` idêntico antes/depois do ciclo (`git hash-object` — funciona sem histórico)

**Runtime:**

- [ ] Os 2 outputs reais colados na entrega: FAIL nomeando app+superfície (exit 1) → OK restaurado (exit 0)

**Após concluir:** documentar findings.

---

## ETAPA 5 — `docs/new-app-guide.md` do shell (Complexidade: Média)

**Arquivos:** `../mav-context-engine-shell/docs/new-app-guide.md` (NOVO)

Checklist de wiring com a estrutura FIXA da tabela do PLAN §4.3 — pontos 0–9 numerados 1:1 com as regras do guard, para doc e código não derivarem:

- Ponto 0: nasce por cópia (`ctx-settings` freestyle / `ctx-sources` FE); ponto 1: `sap.app.id` = pasta **por padrão**, divergência só com decisão registrada (precedente `ctxonboarding`; o guard cruza o CDM pelo id do manifest) + `sap.cloud.service` = `solution-id`; pontos 2–6: as 5 superfícies (rotas ANTES do fallback; lista `APPS`; módulo+zip; as 3 inserções do CDM ou `EXCECOES` com motivo; tile + 3 chaves i18n × 2 bundles, **nenhuma edição no controller**); ponto 7: zero edição em `sync-shared.js`, `check-deps.js`, `stage-cdm.js`, `eslint.config.js`; ponto 8: cumprir a `qualidade-ui.md`; ponto 9: **fecho executável** `npm run lint` → depois `npm run build`.
- **Anti-lição declarada** (única menção, nomeada): o guia homólogo `sentinel-shell/docs/new-app-guide.md` mandava editar lógica no controller do FLP — aqui é proibido por desenho (P5: a view é a fonte única dos destinos). Passos de plataforma (role collection, federação) apontam para o runbook — não são etapas do guia de código.

### Validação da Etapa 5

**Estática:**

- [ ] `ls ../mav-context-engine-shell/docs/new-app-guide.md` → existe; pontos 0–9 presentes (`grep -cE "^\| [0-9]" ...` ≥ 10 ou heading por ponto)
- [ ] Ponto 9 referencia `npm run lint`; ponto 6 contém "nenhuma edição no controller"; `grep -c "sentinel-shell/docs/new-app-guide.md" docs/new-app-guide.md` → **1** (única menção, no bloco de anti-lição)

**Runtime:** n/a (only static) — documentação; o fecho executável do guia é provado pela ETAPA 6.

**Após concluir:** documentar findings.

---

## ETAPA 6 — Rodada final nos DOIS repos (Complexidade: Baixa)

**Arquivos:** somente execução.

**Runtime (obrigatória):**

- [ ] No shell: `npm run lint` → exit **0**, com `[check-apps] self-test OK — N mutações detectadas` (N ≥ 11) e sem WARN de vizId — output do bloco `check-apps` colado
- [ ] No shell: `npx eslint tools/check-apps.js` → 0 erros (cobertura de `tools/*.js` já existente; `eslint.config.js` intocado)
- [ ] Neste repo: `npm run gen:index && npm run lint:docs` → exit 0 (o PLAN/PROMPT entram no INDEX); `npm test` → baseline vigente sem regressão (nada deste repo foi tocado — conferência barata)

**Após concluir:** documentar findings.

---

## ETAPA 7 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/INDEX.md`, este PROMPT + PLAN associado.

Última etapa, sempre. **Operações git NUNCA são etapa** — são exclusivas do operador humano; o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 7.1 Dívidas

**Nenhuma DT pré-existente é fechada por esta entrega** (verificado em 2026-08-18: nenhum registro em `docs/debt/` cita OCP_SHELL/check-apps — os itens H5–H6 do health-check nunca viraram DT). DTs novas descobertas na execução nascem nos DOIS registries no mesmo ato; o resíduo R4 (promoção WARN→FAIL do R9) **não** vira DT — o dono declarado é o reteste da `DT-CTX-WZ-SERVING-01`, já registrada.

### 7.2 Marco na RESOLVIDA

Seção `## §13 — <título> (PROMPT_CTX_OCP_SHELL)` com o marco de execução (0 DTs, formato das seções-marco §6/§8/§9): o que entrou, contagens reais (mutações detectadas, exit codes), outputs-chave da TC-SHELL-11 e o que a execução ensinou; atualizar a tabela `## Índice`.

### 7.3 Arquivamento do par (somente com as 3 portas atravessadas)

Nota de fecho no PLAN (blockquote `✅ EXECUTADO E VALIDADO` + `Status` → `Executado`); mover PROMPT e PLAN para `docs/work/done/` com os links relativos ajustados (o move desce um nível: `../x/` → `../../x/`, `](PLAN_CTX_MASTER.md)` → `](../PLAN_CTX_MASTER.md)`, irmãos em `done/` viram irmãos diretos); corrigir links cruzados de fora (`grep -rln "work/PROMPT_CTX_OCP_SHELL\|work/PLAN_CTX_OCP_SHELL" docs/ | grep -v done` → 0, atenção ao [PLAN_CTX_CONSOLIDACAO_FRONT](PLAN_CTX_CONSOLIDACAO_FRONT.md) e ao [PLAN_CTX_MASTER](../PLAN_CTX_MASTER.md), que o citam como irmão); `npm run gen:index && npm run lint:docs` → exit 0.

### Validação da Etapa 7

- [ ] `grep -c "PROMPT_CTX_OCP_SHELL" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥1 (marco §13 + índice)
- [ ] `ls docs/work/PROMPT_CTX_OCP_SHELL.md` → não existe · par presente em `done/` · links antigos fora de `done/` → 0
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas no working tree do shell (bloqueador) | Baixa | somente leitura |
| 1 | Guard: `coletar()` + `verificar()` R1–R9 + `EXCECOES` | Alta | `tools/check-apps.js` (shell) |
| 2 | Self-test por mutação embutido (≥11 mutações + caminho de WARN) | Média | `tools/check-apps.js` (shell) |
| 3 | Wiring do call site na cadeia do `lint` | Trivial | `package.json` (shell) |
| 4 | Mutação manual TC-SHELL-11 com outputs reais colados | Baixa | mutação revertida por hash |
| 5 | Guia de wiring `new-app-guide.md`, pontos 0–9 + anti-lição | Média | `docs/new-app-guide.md` (shell) |
| 6 | Rodada final nos dois repos (lint do shell + lints deste repo) | Baixa | somente execução |
| 7 | Marco na RESOLVIDA + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7. A etapa 5 (guia) só depende da 1 (nomes das regras); 2–4 dependem da 1; 6 e 7 exigem tudo anterior.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 4 | **Alta** | A primeira versão do `selfTest()` afirmava em **absoluto**, não por delta, em dois pontos: (a) abortava com `self-test FALHOU` quando o modelo real já tinha qualquer problema; (b) a asserção do R9 exigia `problemas.length === 0` no clone. Com o tree genuinamente quebrado, o clone **herda** o problema pré-existente e as duas asserções disparavam por engano | **O guard ficava inútil exatamente quando era necessário.** Medido no TC-SHELL-11: removendo `ctx-settings` da lista `APPS`, o dev recebia `self-test FALHOU — o guard não prova o que promete` em vez do diagnóstico que resolve (`ctx-settings: url-normalizer.js — ausente da lista APPS`). Teria passado a entrega inteira escondido, porque o self-test em memória e o tree íntegro nunca produzem esse estado | Ambas as asserções passaram a comparar com a **linha de base** (`base = verificar(m)` antes das mutações): a mensagem esperada tem de aparecer DEPOIS e não estar ANTES; o R9 não pode introduzir problema **novo**. O caso de colisão exata (o tree já emitir a mesma mensagem que a mutação espera) ganhou falha própria (`este caso não discrimina no tree atual`). Re-provado: com R2 desligada, o self-test falha nos DOIS estados de tree (íntegro e quebrado), exit 1 |
| F3 | 7 | Info | A validação "nada tachado nos registries" acusa 1 ocorrência de `~~` em `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md:55` — **pré-existente (2026-08-08) e fora do caso que a regra proíbe**: risca um *gatilho* obsoleto (`ls docs/work/done/PROMPT_CTX_FILA*.md`, glob que nunca casaria) dentro de uma DT **aberta**, com a correção logo ao lado. A regra do DT_GUIDE existe contra tachar **DT fechada** em vez de removê-la | Nenhum: a entrada é ativa e a tachadura preserva o histórico da correção do gatilho | Nenhuma ação — esta entrega não fechou DT nenhuma nem tocou essa entrada. Registrado para o próximo `/close-dt` não confundir a ocorrência com resíduo próprio |
| F2 | 3 | Baixa | `FORMAS_DE_ROTA` ficou declarada e não usada (a R1 deriva os rótulos inline) — pega pelo `eslint` na primeira execução da cadeia do `lint` | Nenhum funcional; seria constante morta a envelhecer no arquivo | Constante removida; `npm run lint` do shell exit 0 |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | *nenhuma prevista; o único resíduo declarado (promoção WARN→FAIL do R9) tem dono na `DT-CTX-WZ-SERVING-01`* | — | — |
