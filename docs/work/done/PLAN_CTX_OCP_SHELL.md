# PLAN — Extensibilidade de app novo no shell: guard `check-apps` das 5 superfícies + guia de wiring

**TL;DR:** Fechar o único ponto não-OCP do shell apontado pelo health-check MCE×Sentinel de 2026-08-10/11 (`../temp/healthcheck-mce-vs-sentinel/`, fora do repositório, itens H5–H6): um app novo exige ~10 edições em 7 arquivos mantidas em sincronia **por comentário** (5 superfícies paralelas — rotas do approuter, lista `APPS`, `mta.yaml`, `cdm.json`, tiles do launchpad), e esquecer as duas últimas não quebra build — o app **some da superfície em silêncio**. Entram no repo `mav-context-engine-shell`: (1) `tools/check-apps.js`, guard Node zero-dependência no molde do `check-deps.js` existente, que cruza as 5 superfícies contra `apps/ctx-*` no disco, com allowlist explícita para exceções deliberadas e **self-test por mutação embutido**; amarrado no `npm run lint`; (2) `docs/new-app-guide.md`, o checklist de wiring passo-a-passo que hoje não existe. Resultado observável: remover qualquer entrada de qualquer superfície → `npm run lint` **FAIL nomeando app + superfície + o que falta**; tree atual íntegro → exit 0.
**Status:** Executado *(aprovado pelo operador em 2026-08-18, após re-medição integral das premissas contra o working tree do shell — desenho confirmado; a "foto" foi atualizada aos 4 fatos novos da mesma data: paridade vizId corrigida 6/6, `sap.app.id` compacto do `ctx-onboarding`, `tools/stage-cdm.js` e shell sem histórico git)*

> ## ✅ EXECUTADO E VALIDADO — 2026-08-18 (nota de fecho)
>
> **Entregue e provado:** `tools/check-apps.js` (~440 linhas, só `fs`/`path`) cruza as 5 superfícies contra o disco com as regras R1–R9, amarrado na cadeia do `lint` (`package.json:9` + `:11`), e `docs/new-app-guide.md` (~9 KB) com os pontos 0–9 mapeados 1:1 às regras R1–R7/R9. `npm run lint` no shell: `eslint` limpo → `[check-deps] 87 referência(s) OK` → `[check-apps] self-test OK — 15 mutações detectadas` → `7 app(s) × 5 superfícies` → `OK`, exit 0, **sem aviso de vizId** (paridade 6/6, como o §0.1 item 2 previa). Cobertura do self-test conferida por contagem: **13 pushes de mensagem em `verificar()` ↔ 13 entradas em `MUTACOES`** (1:1 por mensagem, acima do piso de 11), mais 2 asserções extras. TC-SHELL-11 no disco: `ctx-settings` fora da lista `APPS` → `FALHA — 1 problema(s): ctx-settings: url-normalizer.js — ausente da lista APPS`, exit 1; restaurado (hash idêntico) → exit 0. Detalhe e outputs na [RESOLVIDA §13](DIVIDA_TECNICA_RESOLVIDA.md).
>
> **O que a execução ensinou sobre ESTE PLAN:**
> 1. **A §3.4 prescreveu o self-test sem dizer contra o quê asserir, e o "óbvio" estava errado.** A primeira versão afirmava em ABSOLUTO — abortava se o modelo real já tivesse problema, e exigia `problemas.length === 0` na asserção do R9. Com o tree quebrado de verdade, o dev recebia `self-test FALHOU` em vez do diagnóstico dele: o guard ficava inútil exatamente quando era necessário. Corrigido para **delta** (aparece depois, não estava antes). **Regra que fica:** asserção de self-test é sobre a MUDANÇA que a mutação causa, nunca sobre o estado absoluto do mundo.
> 2. **Foi a mutação no DISCO que expôs o defeito acima — nenhuma execução em memória o produziria.** O PLAN pôs o TC-SHELL-11 em cenário próprio por desconfiança do self-test; a desconfiança se pagou na primeira execução. Guard que se auto-testa ainda precisa de um caso fora do seu próprio universo.
> 3. **A decisão de identidade (§3.2a) valeu mais que a foto que a motivou.** Ela nasceu de um fato pontual (`ctxonboarding` sem hífen) e virou uma mutação que prova a regra: trocar o id compacto pelo nome da pasta faz o app sumir das 3 entradas do cdm. Sem a decisão, o guard acusaria falso-fantasma; sem a mutação, a decisão poderia ser desfeita sem nada reclamar.
> 4. **A anti-vacuidade (R8) não é paranoia — é o que separa diagnóstico de acusação errada.** Medido na meta-prova: com a R8 desligada, uma extração vazia gera **7 mensagens culpando os apps** em vez de uma acusando o extrator. Quem lesse o output iria mexer nos arquivos certos pelo motivo errado.
**Dependências:** Nenhuma — o repo `mav-context-engine-shell` e as 5 superfícies já existem no working tree (F7 em execução; contexto em [PLAN_CTX_UI_WORKZONE](PLAN_CTX_UI_WORKZONE.md)); este PLAN não bloqueia nem é bloqueado por aquela frente. **Ordem na onda:** executa **antes** de [PLAN_CTX_CONSOLIDACAO_FRONT](PLAN_CTX_CONSOLIDACAO_FRONT.md) — os dois editam a MESMA linha do `lint` no `package.json` do shell; a cadeia final está fixada em §4.2 e aquele PLAN **concatena**, nunca substitui
**Escopo:** Tooling do shell (`tools/`) + Docs do shell (`docs/`) + wiring no `package.json` do shell. **Backend, schema e apps UI5 intocados.**
**Arquivos afetados:**
- `../mav-context-engine-shell/tools/check-apps.js` — **NOVO**: guard de consistência das 5 superfícies, com self-test por mutação
- `../mav-context-engine-shell/package.json` — script `check:apps` novo + entrada na cadeia do `lint` (`:9-10`)
- `../mav-context-engine-shell/docs/new-app-guide.md` — **NOVO**: checklist de wiring para app novo (~10 pontos em 7 arquivos)

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **O trabalho é no repo shell; o PLAN vive aqui** (precedente: [PLAN_CTX_UI_WORKZONE](PLAN_CTX_UI_WORKZONE.md), mesmo formato de referência `../mav-context-engine-shell/**`) | Nenhum arquivo do repo CAP muda; o contrato entre repos continua sendo exclusivamente a API ([ADR-0002](../../architecture/adr/ADR-0002-apps-ui5-em-shell-separado.md)) |
| P2 | **Harvest = cópia adaptada, nunca import** ([PLAN_CTX_MASTER](../PLAN_CTX_MASTER.md) §1.5/P1) | O guard não copia nada do Sentinel (é código novo no molde do `check-deps.js` local); o guia cita o `sentinel-shell/docs/new-app-guide.md` só como **anti-lição** (§4.3) — menção **única e nomeada**, verificada por contagem no §7, e `grep -rn "sentinel"` no `check-apps.js` segue 0 |
| P3 | **Nada sem consumidor entra ativo** (AGENTS.md invariante 11) | `check-apps.js` nasce com o call site na mesma entrega: a cadeia do `npm run lint` (`package.json` do shell). Guarda E chamador com arquivo:linha no checklist (§7) |
| P4 | **Zero dependência nova no shell** (padrão dos tools existentes: `check-deps.js` e `sync-shared.js` são Node puro, `fs`+`path`) | Sem `js-yaml`/parser: extração por âncora com **anti-vacuidade** (§3.2); o `eslint.config.js:38` já cobre `tools/*.js` — nenhuma config muda |
| P5 | **A view do launchpad é a fonte única dos destinos; o controller é genérico e não se edita** (`Launchpad.controller.js:9-14` registra o abandono da cadeia de ifs do produto anterior; `:53-58` só lê `getUrl()`) | O guard confere **a view** (`Launchpad.view.xml`), nunca o controller; o guia proíbe explicitamente edição de lógica de controller (anti-lição do guia do Sentinel) |
| P6 | **Exceção deliberada só por allowlist explícita e comentada** — `ctx-launchpad` não vai ao Work Zone (comentário em `mta.yaml:161-164`): fica fora do `cdm.json` e não tem tile para si mesmo | `EXCECOES` no guard com **motivo por entrada**; exceção sem motivo ou órfã (app inexistente) = FAIL, não tolerância silenciosa |

### 0.1 Correção de premissa herdada + fatos novos da re-medição de 2026-08-18

1. O doc 06 do health-check dimensiona o molde como "`check-deps.js` existente (~40 linhas)" — **não se verifica**: hoje são **165 linhas** (era 160 na concepção; cresceu na janela da federação). Os "~40" eram a estimativa do guard novo, otimista: cruzar 5 superfícies + allowlist + self-test por mutação, no estilo de comentário do repo, fica em **~220–280 linhas** (§6.2 do PLAN_GUIDE avaliado em §6/nota final).
2. **A divergência vizId↔inbound foi CORRIGIDA depois da concepção.** A frente de federação (dossiê de 2026-08-14) igualou os pares durante o debugging: medido em 2026-08-18, **6/6 apps casam** (`CtxSource-manage`, `CtxMatrix-manage`, `CtxRule-manage`, `CtxSettings-manage`, `CtxOnboarding-start`, `ctx-runs-display`). O "achado" do §1.1 descreve o estado da concepção; a R9 continua como paridade WARN (o contrato do content provider segue não provado — `DT-CTX-WZ-SERVING-01` represada), mas hoje ela imprime **zero** divergências, e o caminho de WARN é provado por mutação em memória no self-test.
3. **`ctx-onboarding` tem `sap.app.id = ctxonboarding`** (≠ nome da pasta) — resquício deliberado do experimento anti-hífen do mesmo dossiê, mantido. O `cdm.json` cita o app **pelo `sap.app.id`** (viz `appId` e `role.apps[].id` trazem `ctxonboarding`): a identidade da superfície 4 é o **id do manifest**, nunca a pasta (§3.2a). As demais superfícies casam pela pasta (as rotas cobrem as duas grafias para todos os apps, por desenho).
4. **Nasceu `tools/stage-cdm.js`** (cópia Windows-safe `workzone/cdm.json → resources/` no `before-all` do `mta.yaml:60`, com validação de JSON) — **não é superfície por app**: não se edita para app novo; a fonte de verdade do CDM continua `workzone/cdm.json`. Entra no ponto 7 do guia (lista de arquivos que NÃO se editam).
5. **O shell não tem histórico git** (`.git` sem nenhum commit): a verificação "pré-requisito integrado via `git log`/`git blame`" não se aplica lá — toda prova de premissa do shell é por **working tree** (grep/ls), declarado na ETAPA 0 do PROMPT.

---

## 1. Contexto

### 1.1 Estado atual

O shell tem 7 apps no disco (`apps/ctx-launchpad|matrices|onboarding|rules|runs|settings|sources` + `apps/shared/`) e **5 superfícies paralelas** que precisam citar cada app, todas verificadas no working tree:

1. **Rotas do approuter** — `approuter/xs-app.json:34-200`: exatamente **4 rotas por app** (2 grafias × 2 formas: `^/ctx-x/(|\?.*)$` reescreve para `index.html`, `^/ctx-x/(.*)$` serve assets; idem na grafia compacta `ctxx` que o HTML5 Repo publica), **antes** do fallback estático `^/(.*)$` (`:201-205`) — posição importa; rota faltante cai no fallback 404, barulhento por desenho (`approuter/README.md:54`).
2. **Lista `APPS`** — `approuter/url-normalizer.js:43-51` (7 entradas); os redirecionamentos 302 derivam 100% dela. O comentário `:40-41` **admite a sincronia manual**: "É a MESMA lista do `xs-app.json` e do `mta.yaml`; app novo precisa entrar nos três".
3. **`mta.yaml`** — módulos `type: html5` (`:107-172`, 7 módulos) **e** `requires`/`artifacts` do `mav-ctx-app-content` (`:189-209`, 7 zips). `archiveName`/zip divergente quebra o mbt (barulhento); `sap.cloud.service` divergente do `solution-id` **falha em silêncio** — admitido no próprio arquivo (`mta.yaml:36-38`).
4. **`workzone/cdm.json`** — 5 entradas: 2 catálogos (`:2-23`, `:24-41`), 2 grupos (`:42-63`, `:64-81`) e 1 role com a lista `apps` (`:82-112`, apps em `:90-97`). 6 apps presentes; `ctx-launchpad` deliberadamente fora (`mta.yaml:161-164`). Esquecer uma inserção **não quebra nada** — o app só não aparece no Work Zone.
5. **Tiles do launchpad standalone** — `apps/ctx-launchpad/webapp/view/Launchpad.view.xml:42-135`: 6 `GenericTile` com `url="/ctx-x/"`, em 2 blocos que espelham o `cdm.json` (comentário `:7-20`); 3 chaves i18n por tile × 2 bundles (`i18n/i18n.properties:21-40` + `i18n_en.properties`).

Guardas existentes **não cruzam nada disso**: `tools/check-deps.js` (160 l) confere referências **internas** de cada app (AMD, manifest, fragmentos — loop por `apps/` em `:82`); `tools/sync-shared.js:22-24` e o `eslint.config.js` varrem `apps/ctx-*` sozinhos (zero edição para app novo). O `npm run lint` (`package.json:9-10`) = `eslint . && check:deps`. E `docs/` do shell só tem `qualidade-ui.md` (218 l) — **norma de qualidade de UX/i18n, não checklist de wiring**; app novo nasce por cópia de app existente, sem guia.

**Achado desta análise (não estava no health-check) — RESOLVIDO depois da concepção:** os `vizId` do `cdm.json` divergiam da chave de inbound do `manifest.json` em **5 dos 6 apps** na concepção deste PLAN. A frente de federação os igualou durante o debugging do incidente WZ (dossiê 2026-08-14); re-medido em 2026-08-18: **6/6 casam**. A paridade continua valendo como regra R9 (WARN) — é ela que impede a divergência de voltar sem ninguém ver — e o §0.1 item 2 registra o histórico. Junto veio um segundo fato de identidade: o `cdm.json` cita cada app pelo **`sap.app.id`** do manifest, e no `ctx-onboarding` esse id é `ctxonboarding` (≠ pasta) — ver §3.2a.

### 1.2 Problema

O trace completo do health-check (doc 07 §4) mediu: app novo = **~10 pontos de edição em 7 arquivos + 1 pasta**, zero lógica — o shell **REDUZIU** o custo frente ao produto anterior (normalizer derivado de lista única, tools que varrem sozinhos, controller genérico) **mas não eliminou**: restam 5 verdades paralelas mantidas por disciplina e comentário, **sem guard automatizado** e **sem guia**. A classe de falha é a pior: silenciosa (cdm/tile/`sap.cloud.service` não quebram build — o app some da superfície). O `check-deps.js` já provou o valor do molde no próprio repo: seu cabeçalho registra o caso real da ação "Conectar um sistema" invisível por referência quebrada que build e lint não viam.

### 1.3 Objetivo (verificável)

- `npm run lint` no shell executa `check-apps.js` e sai **0** no tree atual, imprimindo o sumário (`7 app(s) × 5 superfícies`).
- **Mutação em qualquer superfície** (remover 1 rota, 1 entrada de `APPS`, 1 módulo/artifact do mta, 1 viz/app do cdm, 1 tile) → exit 1 **nomeando app + superfície + o que falta** — provado pelo self-test embutido (roda a cada execução) e por uma mutação manual documentada (§7).
- **Entrada fantasma** (superfície cita app sem pasta no disco) → exit 1.
- `ls ../mav-context-engine-shell/docs/new-app-guide.md` → existe, com os ~10 pontos numerados do trace, terminando em "rode `npm run lint`" como verificação executável — e **sem** nenhuma instrução de editar lógica de controller.

---

## 2. Modelo de dados

**Sem schema change.** Nenhuma entidade CDS é citada ou tocada (backend fora do escopo) — o grep validador de `entity` em `db/schema.cds` não se aplica (0 entidades citadas). Recursos de código citados, todos verificados no working tree:

| Recurso | Estado | Localização verificável (re-medida em 2026-08-18) |
|---|---|---|
| `tools/check-apps.js` | **NOVO (criado neste PLAN)** | `../mav-context-engine-shell/tools/` |
| `docs/new-app-guide.md` (shell) | **NOVO (criado neste PLAN)** | `../mav-context-engine-shell/docs/` (hoje só `qualidade-ui.md`) |
| `tools/check-deps.js` (molde) | **Existente** | `../mav-context-engine-shell/tools/check-deps.js` — **165 linhas**; loop por app e contrato de saída/exit no fecho (âncoras nominais) |
| `tools/stage-cdm.js` (não-superfície) | **Existente (pós-concepção)** | copia `workzone/cdm.json → resources/` no `before-all` (`mta.yaml:60`); não se edita para app novo |
| Rotas por app + fallback | **Existentes** | `approuter/xs-app.json` — 28 rotas de app (4 por app: 2 grafias × 2 formas) + fallback `^/(.*)$` **por último** (medido: índice 32 de 33) |
| Lista `APPS` | **Existente** | `approuter/url-normalizer.js:43-51` (7 entradas; comentário `:40-41`) |
| Módulos html5 / artifacts | **Existentes** | `mta.yaml:122-199` (7 módulos) / `:228-246` (7 zips, launchpad incluso); `solution-id` `:39` = `mavctxengine`; exceção launchpad comentada `:179` e `:185` |
| Entradas do CDM | **Existentes** | `workzone/cdm.json` — 5 entidades `_version 3.0.0` (2 catálogos, 2 grupos, 1 role); ids por `identification.id`/`entityType`; apps citados pelo **`sap.app.id`** |
| Manifests (id + service + inbounds) | **Existentes** | `apps/<app>/webapp/manifest.json` — 7/7 com `sap.cloud.service = mavctxengine`; `sap.app.id` = pasta em 6/7, **`ctxonboarding`** no `ctx-onboarding` |
| Tiles do launchpad | **Existentes** | `apps/ctx-launchpad/webapp/view/Launchpad.view.xml` — 6 `<GenericTile` com `url="/ctx-x/"`; 18 chaves de tile × 2 bundles; controller genérico lê `getUrl()` (`:36`, `:49`) |
| Cadeia do lint | **Existente** | `package.json:9-10` do shell; `eslint.config.js:38` já lint a `tools/*.js` |

---

## 3. Arquitetura — decisões

**Sem ADR novo** — nenhuma decisão estrutural duradoura: tudo é tooling e doc locais do shell, sem contrato de banco, topologia ou API pública. **Sem tabela de corrida** — nenhum caminho de runtime novo: `check-apps` é lint estático que roda em série na cadeia do `npm run lint`, sem interseção de predicado com nada. (É esta a omissão declarada da **Tabela de corrida** que o TEMPLATE numera como §3.2; a §3.2 abaixo é a decisão de extração, não a tabela.)

### 3.1 Decisão central: guard dedicado, Node zero-dep, modelo coletado + verificação pura

| Critério | **A — `tools/check-apps.js` dedicado (escolhida)** | B — estender `check-deps.js` | C — shell script (molde `lint-entity-guards` do Sentinel) |
|---|---|---|---|
| Coesão | 1 preocupação: consistência **entre** superfícies | mistura com referências **internas** de app; FAIL ambíguo | — |
| Molde local | mesmo contrato de saída do `check-deps` (`[check-apps] FALHA — N problema(s)` + exit 1) | — | bash em repo cujos tools são todos Node; dev em Windows |
| Testabilidade | `coletar()` (I/O) separado de `verificar(modelo)` (pura) → self-test barato (§3.4) | acoplado ao walk de arquivos | difícil de auto-testar |

**Opção B rejeitada:** `check-deps.js` tem propósito único claro há 160 linhas — inflá-lo mistura duas classes de defeito e polui o diagnóstico. **Opção C rejeitada:** quebra o padrão do repo (tools Node) e o fluxo de dev local em Windows. **Opção A escolhida** — invariante que a protege: `verificar(modelo)` é **função pura sobre um objeto coletado**; todo acesso a disco vive em `coletar()`. É isso que torna o self-test por mutação (§3.4) trivial e sem fixtures.

### 3.2a Identidade por superfície: pasta OU `sap.app.id` — decisão fixada

A chave de junção **não é a mesma em todas as superfícies** (fato medido em 2026-08-18, §0.1 itens 2–3):

- **Superfícies 1, 2, 3 e 5** (rotas, `APPS`, `mta.yaml`, tiles) casam pelo **nome da pasta** (`ctx-onboarding`), que é também o nome de módulo/zip e o caminho de URL. As rotas cobrem as duas grafias (com e sem hífen) para todos os apps, por desenho do approuter.
- **Superfície 4** (`cdm.json`) casa pelo **`sap.app.id` do manifest** — é ele que o Work Zone usa (`viz[].appId`, `role.apps[].id`). No `ctx-onboarding` o id é `ctxonboarding` (≠ pasta), resquício deliberado do experimento da federação. `coletar()` lê o `sap.app.id` de cada manifest e a R4/R6 cruzam o cdm por ele, **nunca** pela pasta — casar pela pasta acusaria falso-fantasma no onboarding e deixaria passar um cdm que citasse a pasta por engano.

### 3.2 Extração por âncora com anti-vacuidade (sem parser YAML)

`xs-app.json`, `cdm.json` e os `manifest.json` são JSON → `JSON.parse`. `mta.yaml`, `url-normalizer.js` e `Launchpad.view.xml` são extraídos por **regex ancorada** na forma que o próprio repo mantém (`- name: (ctx-…)\n type: html5`; `artifacts: \[(ctx-…)\.zip\]`; bloco `const APPS = [...]`; `url="/(ctx-…)/"`). **Alternativa rejeitada** (dependência `js-yaml`/parser XML): viola P4 por um ganho nulo — o arquivo é nosso e tem forma estável. O risco real (a forma mudar e a regex passar a extrair **nada**) é fechado pela regra de **anti-vacuidade**: superfície com extração vazia = FAIL estrutural próprio ("âncora não encontrada — a forma do arquivo mudou, atualize o extrator"), nunca "0 problemas". Drift do extrator vira FAIL barulhento, não guard cego.

### 3.3 Allowlist explícita e comentada

```js
/** Exceções DELIBERADAS, uma a uma, com motivo. Entrada aqui sem app no
 *  disco = FAIL (allowlist órfã). Exceção nova só com motivo + referência. */
const EXCECOES = {
  "ctx-launchpad": {
    cdm:  "launchpad da superfície standalone; no Work Zone o launchpad é o próprio Work Zone (mta.yaml:161-164)",
    tile: "não aponta tile para si mesmo"
  }
};
```

### 3.4 Self-test por mutação embutido — decisão do mecanismo de teste

O shell **não tem suíte de testes própria** (`package.json`: só `build`, `lint`, `check:deps`). Opções para provar o guard pela doutrina do health-check ("remover uma entrada → FAIL nomeando o que falta"):

| Critério | **A — self-test embutido, roda SEMPRE antes da verificação real (escolhida)** | B — arquivo de teste separado em `tools/` |
|---|---|---|
| Infra nova | zero — mutações **em memória** sobre o modelo real coletado | precisa de runner/wiring novo num repo sem suíte |
| Vacuidade do guard | impossível passar despercebida: toda execução do lint prova primeiro que as N mutações são detectadas | teste separado pode ser esquecido fora da cadeia |
| Custo por execução | < 1 s (N clones rasos de um objeto pequeno) | igual, mas com 2 entry points a manter |

**Opção B rejeitada:** num repo sem suíte, teste fora da cadeia do lint é teste que apodrece. **Opção A escolhida:** `check-apps.js` executa `selfTest(modeloReal)` **em toda execução** — clona o modelo, aplica as mutações da tabela `MUTACOES` e exige que `verificar()` acuse o problema esperado (match por substring nomeando app+superfície); mutação não detectada → exit 1 `self-test FALHOU` antes de julgar o tree. Invariante protegida por checklist: **≥1 linha por regra R1..R8 e 1 por mensagem distinta** — R1 tem duas (rota faltante × rota depois do fallback), R3 duas ("sem módulo html5" × "fora do app-content") e R6 duas (entrada fantasma × allowlist órfã), logo `MUTACOES.length` ≥ **11**, conferido contra a lista de mensagens de `verificar()` (§7).

### 3.5 Escopo das paridades: o que é FAIL, o que é WARN

- **FAIL** (contrato 100% local e inequívoco): as 5 superfícies × disco (R1–R6 em §4.1) **e** `sap.cloud.service` de cada manifest == `solution-id` do `mta.yaml:39` (R7) — a classe "falha em silêncio" admitida em `mta.yaml:36-38`; hoje os 7 manifests estão íntegros (verificado).
- **WARN, não-gate** (R9): paridade `vizId` do cdm ↔ chave de inbound do manifest. Na concepção divergiam 5/6; a federação **igualou os pares** durante o incidente WZ e hoje **6/6 casam** (§0.1 item 2) — mas o contrato exato do content provider segue **externo e não provado** (`DT-CTX-WZ-SERVING-01` represada; a mecânica é o elo 7 da cadeia de [PLAN_CTX_UI_WORKZONE](PLAN_CTX_UI_WORKZONE.md) §5.2). **Decisão mantida:** o guard **imprime** divergências quando existirem (hoje: nenhuma — execução limpa não menciona R9); o caminho de WARN é provado por mutação em memória no self-test, para a regra não virar decoração enquanto o tree está íntegro. A promoção WARN→FAIL é decidida quando o serving da federação for provado — registrado como R4.
- **Fora do guard** (com dono declarado): paridade de chaves i18n dos tiles → já é norma verificável da `docs/qualidade-ui.md` do shell (item 1); rota/`welcomeFile` internos de cada app → `check-deps.js` e dynamic routing do approuter.

### 3.6 Diagrama (ASCII)

```
                     npm run lint (package.json do shell)
        eslint .  ──►  check:deps  ──►  check:apps (NOVO)
                                          │
                       ┌─ coletar() ──────┴───────────────┐
   apps/ctx-*  xs-app.json  url-normalizer  mta.yaml  cdm.json  Launchpad.view.xml
   (disco=ref)  4 rotas/app   lista APPS    html5+zip  viz/apps      tiles
                       └────────► modelo (objeto puro) ◄────────┘
                                          │
                        selfTest(modelo)  │  MUTACOES: 1 por regra → FAIL esperado
                                          ▼
                            verificar(modelo) → R1..R9
                        exit 0 ─ ou ─ FAIL nomeando app+superfície+falta
```

---

## 4. Implementação

### 4.1 `tools/check-apps.js` — NOVO (esqueleto normativo; estilo e contrato de saída do `check-deps.js:154-160`)

```js
/** Cruza as 5 superfícies onde cada app do shell precisa existir contra a
 *  fonte de referência (pastas apps/ctx-* com webapp/). Motivo: a sincronia
 *  era mantida por comentário (url-normalizer.js:40-41) e esquecer cdm/tile
 *  não quebra build — o app some da superfície em silêncio (doc do PLAN). */
"use strict";
const fs = require("fs"); const path = require("path");
const ROOT = process.argv[2] || path.join(__dirname, "..");
const EXCECOES = { /* §3.3 — motivo por entrada */ };

function coletar() {            // TODO I/O aqui, e SÓ aqui
  return {
    disco,        // apps/ctx-* com webapp/ (mesmo predicado do sync-shared.js:22-24)
    rotas,        // Map app→Set das 4 formas presentes em xs-app.json (JSON.parse);
                  //   + índice do fallback ^/(.*)$ e das rotas de app (ordem)
    apps,         // strings do bloco /const APPS = \[([\s\S]*?)\]/ do url-normalizer
    mtaModulos,   // /-\s*name:\s*(ctx-[a-z-]+)\s*\n\s*type:\s*html5/g no mta.yaml
    mtaZips,      // /artifacts:\s*\[\s*(ctx-[a-z-]+)\.zip\s*\]/g no mta.yaml
    solutionId,   // /solution-id:\s*(\S+)/ no mta.yaml
    cdm,          // JSON.parse: catálogos/grupos → payload.viz[].appId+vizId; role → payload.apps[].id
                  //   (ids do cdm são sap.app.id — cruzar via manifests.id, §3.2a)
    tiles,        // /url="\/(ctx-[a-z-]+)\/"/g na Launchpad.view.xml
    manifests     // Map pasta→{ id: sap.app.id, service: sap.cloud.service, inbounds: [chaves] }
  };
}

function verificar(m) {         // pura; devolve problemas[] com mensagens nomeadas
  // R1  cada app do disco tem as 4 rotas (nomeia a forma/grafia faltante) e
  //     toda rota de app vem ANTES do fallback estático (posição importa)
  // R2  cada app do disco está na lista APPS do url-normalizer
  // R3  cada app do disco tem módulo html5 E artifact .zip no mta.yaml
  //     (mensagens distintas: "sem módulo html5" ≠ "fora do app-content")
  // R4  cada app (salvo EXCECOES[app].cdm) está em ≥1 catálogo, ≥1 grupo e na
  //     lista apps da role do cdm.json — casado pelo SAP.APP.ID do manifest
  //     (§3.2a: no ctx-onboarding o id é `ctxonboarding` ≠ pasta); nomeia qual
  //     das três entradas falta
  // R5  cada app (salvo EXCECOES[app].tile) tem GenericTile url="/app/" na view
  // R6  FANTASMAS: entrada em qualquer superfície sem app no disco = FAIL;
  //     inclui allowlist órfã (chave de EXCECOES sem pasta)
  // R7  sap.cloud.service de cada manifest === solutionId (mta.yaml:36-38)
  // R8  ANTI-VACUIDADE: qualquer superfície extraída vazia = FAIL estrutural
  // R9  WARN (não entra em problemas[]): vizId do cdm ∉ inbounds do manifest
  //     → console.log nomeando o par divergente (§3.5)
}

const MUTACOES = [ /* 1 por regra R1..R8: {nome, mutar(clone), esperaSubstring} */ ];
function selfTest(m) { /* clona, muta, exige o FAIL esperado; senão exit 1 */ }

const modelo = coletar();
selfTest(modelo);               // toda execução prova o guard antes de julgar
const problemas = verificar(modelo);
console.log(`[check-apps] ${modelo.disco.length} app(s) × 5 superfícies`);
if (problemas.length) { /* lista e process.exit(1) — contrato do check-deps */ }
console.log("[check-apps] OK — toda superfície cita todo app (e nada além)");
```

Mensagem de FAIL sempre no formato `app: superfície — o que falta` (ex.: `ctx-reports: xs-app.json — faltam 2 de 4 rotas (grafia compacta "ctxreports")`; `ctx-reports: cdm.json — presente no catálogo, ausente do grupo e da role`).

### 4.2 `package.json` do shell — wiring (guarda E call site)

```jsonc
// ANTES (package.json:9-10)
"lint": "eslint . && npm run check:deps",
"check:deps": "node tools/check-deps.js"
// DEPOIS
"lint": "eslint . && npm run check:deps && npm run check:apps",
"check:deps": "node tools/check-deps.js",
"check:apps": "node tools/check-apps.js"
```

**Cadeia final da onda (ordem fechada, não reabrir na execução):** `eslint . && npm run check:deps && npm run check:apps && npm run check:front`. Este PLAN executa **primeiro** e acrescenta o `check:apps`; [PLAN_CTX_CONSOLIDACAO_FRONT](PLAN_CTX_CONSOLIDACAO_FRONT.md) executa depois e **concatena** o `check:front` à cadeia existente — o `check:apps` não pode ser apagado nesse segundo passo (o call site é o item "guarda E call site" dos dois PLANs).

### 4.3 `docs/new-app-guide.md` do shell — NOVO (checklist de wiring)

Estrutura fixa — os pontos numerados espelham o trace do health-check (doc 07 §4) e as regras do guard, para que doc e código não derivem:

| # | Ponto do guia | Arquivo | Regra que verifica |
|---|---|---|---|
| 0 | Nasce por cópia do app de referência (freestyle → `ctx-settings`, o menor; FE → `ctx-sources`); renomear ids/namespace | `apps/ctx-<nome>/` | `check-deps` (referências internas) |
| 1 | `manifest.json`: `sap.app.id` = nome da pasta **por padrão** (divergir só com decisão registrada — precedente: `ctx-onboarding` usa `ctxonboarding`, resquício do experimento da federação; o guard cruza o CDM pelo `sap.app.id`, então o que importa é manter manifest e cdm iguais); `sap.cloud.service` **idêntico** ao `solution-id` (`mta.yaml:36-39` — divergir some do CDM sem erro); inbound com `semanticObject` + ícone | `apps/<app>/webapp/manifest.json` | R7 |
| 2 | +4 rotas no approuter (2 grafias × 2 formas), **antes** do fallback — posição importa | `approuter/xs-app.json` | R1 |
| 3 | +1 linha na lista `APPS` (`:43-51`) — os redirects derivam dela | `approuter/url-normalizer.js` | R2 |
| 4 | +1 módulo `type: html5` **e** +1 bloco `artifacts: [<app>.zip]` no `mav-ctx-app-content` | `mta.yaml` | R3 |
| 5 | +3 inserções no CDM: viz no catálogo, viz no grupo, app na role (ou entrada em `EXCECOES` com motivo, se standalone-only como o `ctx-launchpad`) | `workzone/cdm.json` | R4/R6 |
| 6 | +1 `GenericTile` na view (url `/app/`) + 3 chaves i18n × 2 bundles; **nenhuma edição no controller** — ele é genérico (`Launchpad.controller.js:53-58`) e assim permanece | `apps/ctx-launchpad/webapp/...` | R5 |
| 7 | Zero edição em `sync-shared.js`, `check-deps.js`, `stage-cdm.js`, `eslint.config.js` — varrem `apps/ctx-*` (ou copiam o cdm inteiro) sozinhos | — | — |
| 8 | Qualidade: cumprir a `docs/qualidade-ui.md` (i18n, a11y, erros) | — | norma própria |
| 9 | **Fecho executável:** `npm run lint` → check-apps confirma as 5 superfícies; depois `npm run build` | — | R1–R8 |

**Anti-lição declarada no guia:** o guia homólogo do produto anterior (`sentinel-shell/docs/new-app-guide.md`) mandava **editar lógica no controller do FLP** (cadeia de ifs) — aqui isso é proibido por desenho (P5); a view é a única fonte dos destinos. Passos de plataforma (role collection no consumer, federação) são atos do operador e apontam para o runbook — não viram etapa do guia de código.

---

## 5. Testes

Sem suíte no shell: os cenários rodam pelo **self-test embutido** (§3.4 — mutações em memória, executadas em toda invocação do lint) + 1 mutação manual documentada. Isolamento de tenant não se aplica (lint estático, sem dado de runtime).

### 5.1 Cenários

| # | Cenário | Setup (mutação sobre o modelo real) | Execução | Esperado |
|---|---|---|---|---|
| TC-SHELL-1 | Happy: tree atual íntegro | nenhuma | `npm run lint` no shell | exit 0; sumário `7 app(s) × 5 superfícies`; **nenhuma** linha de WARN de vizId (paridade 6/6 desde a federação — §0.1 item 2); `[check-apps] self-test OK` presente |
| TC-SHELL-2 | Rota faltante | remove 1 das 4 formas do `ctx-settings` | self-test | FAIL nomeando app + `xs-app.json` + forma/grafia faltante |
| TC-SHELL-3 | Fora da lista `APPS` | remove `ctx-runs` de `apps` | self-test | FAIL nomeando app + `url-normalizer.js` |
| TC-SHELL-4 | Fora do mta | (a) remove módulo html5; (b) remove artifact `.zip` | self-test | 2 FAILs distintos ("sem módulo html5" ≠ "fora do app-content") |
| TC-SHELL-5 | Fora do CDM | remove viz do grupo de `ctx-sources` | self-test | FAIL nomeando qual das 3 entradas (catálogo/grupo/role) falta — **uma mutação basta**: as 3 sub-entradas de R4 são varridas pelo MESMO laço e a mensagem só nomeia a que falta |
| TC-SHELL-6 | Sem tile | remove tile do `ctx-rules` | self-test | FAIL nomeando app + `Launchpad.view.xml` |
| TC-SHELL-7 | Fantasma | injeta `ctx-fantasma` na lista `APPS` (sem pasta) | self-test | FAIL "entrada sem app no disco" |
| TC-SHELL-8 | Fallback/allowlist | `ctx-launchpad` ausente de cdm+tile (estado real) · allowlist órfã (`EXCECOES["ctx-morto"]`) | self-test | ausência coberta por exceção **não** acusa; allowlist órfã **acusa** |
| TC-SHELL-9 | Anti-vacuidade | âncora `const APPS = [` descaracterizada → extração vazia | self-test | FAIL estrutural "âncora não encontrada", nunca exit 0 |
| TC-SHELL-10 | `sap.cloud.service` divergente | muta o service de 1 manifest no modelo | self-test | FAIL nomeando app + valor esperado (`solution-id`) |
| TC-SHELL-11 | Retrocompat/mutação manual | remover de verdade `ctx-settings` da lista `APPS`; rodar; restaurar | `npm run check:apps` ×2 | exit 1 nomeando → exit 0 restaurado (output real colado na entrega) |
| TC-SHELL-12 | Rota depois do fallback | move no modelo o índice da rota de `ctx-rules` para depois do índice de `^/(.*)$` | self-test | FAIL `ctx-rules: xs-app.json — rota após o fallback estático` |
| TC-SHELL-13 | Caminho de WARN do R9 | muta 1 `vizId` no modelo para divergir do inbound | self-test | a linha de WARN nomeando o par É produzida (sem exit 1 — R9 não entra em `problemas[]`); prova que a paridade não virou decoração com o tree íntegro |

### 5.2 Cadeia de observação — FAIL do lint até o dev

Sem persistência — **sem elo SQL (declarado)**: o efeito visível é a saída do lint no terminal.

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Dev roda `npm run lint` no shell | eslint → check:deps → check:apps encadeados (`package.json`) | cadeia do `lint` sem `check:apps` → wiring §4.2 |
| 2 | Guard prova a si mesmo | linha `[check-apps] self-test OK — N mutações detectadas` | self-test FALHOU → regra ou mutação defasada (§3.4) |
| 3 | Veredito do tree | `[check-apps] OK …` exit 0 · ou lista `app: superfície — falta` exit 1 | FAIL não nomeia app+superfície → formato de mensagem (§4.1) |
| 4 | Guia aponta o fecho | `new-app-guide.md` ponto 9 manda rodar o lint | guia sem o fecho → R3 de riscos (drift doc↔guard) |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Regex de extração defasa quando a forma de `mta.yaml`/`url-normalizer`/view mudar | Guard cego (extrai nada) | Anti-vacuidade R8: extração vazia = FAIL estrutural barulhento (§3.2) — o drift se anuncia |
| R2 | `EXCECOES` vira lixão de exceções | Guard corroído por dentro | Motivo + referência obrigatórios por entrada; allowlist órfã = FAIL (TC-SHELL-8); guia trata exceção como decisão, não atalho |
| R3 | Guia envelhece descolado do guard | Doc mente | Pontos do guia numerados 1:1 com as regras R1..R7 (tabela §4.3); fecho executável é o próprio lint |
| R4 | Paridade vizId↔inbound regride sem ninguém ver (a divergência 5/6 da concepção foi igualada pela federação em 2026-08-14; o contrato do content provider segue não provado — `DT-CTX-WZ-SERVING-01` represada) | Tile pode não aparecer no Work Zone | R9 imprime WARN nomeando o par sempre que divergir (hoje: 0), com o caminho de WARN provado por mutação (TC-SHELL-13); quando o serving da federação for provado (reteste da DT represada / elo 7 de [PLAN_CTX_UI_WORKZONE](PLAN_CTX_UI_WORKZONE.md) §5.2), promover R9 a FAIL |
| R5 | Regra nova sem mutação correspondente → self-test dá falsa confiança | Vacuidade parcial | Checklist §7 exige `MUTACOES.length` ≥ 11 conferido contra a lista de **mensagens** de `verificar()` (não contra o nº de regras — R1/R3/R6 emitem duas cada); convenção declarada no cabeçalho do guard: regra **ou mensagem** nova entra com a mutação na mesma entrega |

**Nota de portfólio (PLAN_GUIDE §6):** ~220–280 linhas de código + guia (~150 l de doc) — abaixo do alvo de 300–700, aceito deliberadamente: H5+H6 são um par coeso (guard + doc que o referencia) e o health-check já os agrupou; absorvê-los numa frente maior (ex.: [PLAN_CTX_CONSOLIDACAO_FRONT](PLAN_CTX_CONSOLIDACAO_FRONT.md), a consolidação D do doc 06) diluiria a janela e atrasaria um guard barato que protege as entregas de app da própria F7. Sem resíduo para outro PLAN além do R4, cujo dono já é [PLAN_CTX_UI_WORKZONE](PLAN_CTX_UI_WORKZONE.md) (elo 7 da cadeia §5.2).

---

## 7. Checklist

- [ ] `node --check ../mav-context-engine-shell/tools/check-apps.js` sem erro
- [ ] Guarda E call site: `grep -n "function verificar" ../mav-context-engine-shell/tools/check-apps.js` → 1 hit **e** `grep -c "check:apps" ../mav-context-engine-shell/package.json` → 2 (definição + cadeia do `lint`) — arquivo:linha dos dois lados registrado na entrega
- [ ] `npm run lint` no shell → exit 0 no tree atual (TC-SHELL-1), com `[check-apps] self-test OK` no output
- [ ] `MUTACOES.length` ≥ **11** (≥1 por regra R1..R8 **e** 1 por mensagem distinta: R1×2, R3×2, R6×2), conferido **contra a lista de mensagens de `verificar()`** (inspeção pontual + comentário-convenção no cabeçalho)
- [ ] Mutação manual TC-SHELL-11 executada com os 2 outputs reais (FAIL nomeando → OK restaurado) colados na entrega
- [ ] Paridade vizId: execução limpa **sem** linha de WARN (6/6 casam — §0.1 item 2) **e** TC-SHELL-13 prova que a mutação de 1 vizId produz a linha de WARN nomeando o par
- [ ] `ls ../mav-context-engine-shell/docs/new-app-guide.md` → existe; pontos 0–9 presentes; ponto 9 referencia `npm run lint`
- [ ] Guia sem edição de lógica de controller: inspeção do ponto 6 — instrução explícita "nenhuma edição no controller" presente
- [ ] `grep -rn "sentinel" ../mav-context-engine-shell/tools/check-apps.js` → 0 **e** `grep -c "sentinel-shell/docs/new-app-guide.md" ../mav-context-engine-shell/docs/new-app-guide.md` → 1 (única menção, no bloco de anti-lição) (P2)
- [ ] `grep -n "EXCECOES" ../mav-context-engine-shell/tools/check-apps.js` → bloco com motivo por entrada citando `mta.yaml:161-164`
- [ ] `eslint` verde sem tocar `eslint.config.js` (cobertura de `tools/*.js` já existe em `:38`)
- [ ] Neste repo: `npm run gen:index && npm run lint:docs` → exit 0 (o PLAN entra no INDEX gerado)

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 1 | Guard: `coletar()` + `verificar()` R1–R9 + `EXCECOES` (§4.1, §3.2–§3.5) | `../mav-context-engine-shell/tools/check-apps.js` |
| 2 | Self-test: tabela `MUTACOES` (1 por regra) + execução sempre-antes (§3.4) | `../mav-context-engine-shell/tools/check-apps.js` |
| 3 | Wiring do call site (§4.2) | `../mav-context-engine-shell/package.json` |
| 4 | Validação por mutação manual TC-SHELL-11 com outputs colados (§5.1) | — |
| 5 | Guia de wiring, pontos 0–9 + anti-lição (§4.3) | `../mav-context-engine-shell/docs/new-app-guide.md` |
| 6 | Rodada final: `npm run lint` no shell (baseline: exit 0 + self-test OK) e lints de docs deste repo (§7) | — |

---

## 9. Frontend — app UI5 — não se aplica

A mudança é tooling (`tools/check-apps.js`) e documentação (`docs/new-app-guide.md`) do repo shell; nenhum app UI5 é criado ou alterado, nenhuma tela muda.
