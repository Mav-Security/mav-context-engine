# PLAN — Extensibilidade de app novo no shell: guard `check-apps` das 5 superfícies + guia de wiring

**TL;DR:** Fechar o único ponto não-OCP do shell apontado pelo health-check MCE×Sentinel de 2026-08-10/11 (`../temp/healthcheck-mce-vs-sentinel/`, fora do repositório, itens H5–H6): um app novo exige ~10 edições em 7 arquivos mantidas em sincronia **por comentário** (5 superfícies paralelas — rotas do approuter, lista `APPS`, `mta.yaml`, `cdm.json`, tiles do launchpad), e esquecer as duas últimas não quebra build — o app **some da superfície em silêncio**. Entram no repo `mav-context-engine-shell`: (1) `tools/check-apps.js`, guard Node zero-dependência no molde do `check-deps.js` existente, que cruza as 5 superfícies contra `apps/ctx-*` no disco, com allowlist explícita para exceções deliberadas e **self-test por mutação embutido**; amarrado no `npm run lint`; (2) `docs/new-app-guide.md`, o checklist de wiring passo-a-passo que hoje não existe. Resultado observável: remover qualquer entrada de qualquer superfície → `npm run lint` **FAIL nomeando app + superfície + o que falta**; tree atual íntegro → exit 0.
**Status:** Planejamento
**Dependências:** Nenhuma — o repo `mav-context-engine-shell` e as 5 superfícies já existem no working tree (F7 em execução; contexto em [PLAN_CTX_UI_WORKZONE](done/PLAN_CTX_UI_WORKZONE.md)); este PLAN não bloqueia nem é bloqueado por aquela frente. **Ordem na onda:** executa **antes** de [PLAN_CTX_CONSOLIDACAO_FRONT](PLAN_CTX_CONSOLIDACAO_FRONT.md) — os dois editam a MESMA linha do `lint` no `package.json` do shell; a cadeia final está fixada em §4.2 e aquele PLAN **concatena**, nunca substitui
**Escopo:** Tooling do shell (`tools/`) + Docs do shell (`docs/`) + wiring no `package.json` do shell. **Backend, schema e apps UI5 intocados.**
**Arquivos afetados:**
- `../mav-context-engine-shell/tools/check-apps.js` — **NOVO**: guard de consistência das 5 superfícies, com self-test por mutação
- `../mav-context-engine-shell/package.json` — script `check:apps` novo + entrada na cadeia do `lint` (`:9-10`)
- `../mav-context-engine-shell/docs/new-app-guide.md` — **NOVO**: checklist de wiring para app novo (~10 pontos em 7 arquivos)

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **O trabalho é no repo shell; o PLAN vive aqui** (precedente: [PLAN_CTX_UI_WORKZONE](done/PLAN_CTX_UI_WORKZONE.md), mesmo formato de referência `../mav-context-engine-shell/**`) | Nenhum arquivo do repo CAP muda; o contrato entre repos continua sendo exclusivamente a API ([ADR-0002](../architecture/adr/ADR-0002-apps-ui5-em-shell-separado.md)) |
| P2 | **Harvest = cópia adaptada, nunca import** ([PLAN_CTX_MASTER](PLAN_CTX_MASTER.md) §1.5/P1) | O guard não copia nada do Sentinel (é código novo no molde do `check-deps.js` local); o guia cita o `sentinel-shell/docs/new-app-guide.md` só como **anti-lição** (§4.3) — menção **única e nomeada**, verificada por contagem no §7, e `grep -rn "sentinel"` no `check-apps.js` segue 0 |
| P3 | **Nada sem consumidor entra ativo** (AGENTS.md invariante 11) | `check-apps.js` nasce com o call site na mesma entrega: a cadeia do `npm run lint` (`package.json` do shell). Guarda E chamador com arquivo:linha no checklist (§7) |
| P4 | **Zero dependência nova no shell** (padrão dos tools existentes: `check-deps.js` e `sync-shared.js` são Node puro, `fs`+`path`) | Sem `js-yaml`/parser: extração por âncora com **anti-vacuidade** (§3.2); o `eslint.config.js:38` já cobre `tools/*.js` — nenhuma config muda |
| P5 | **A view do launchpad é a fonte única dos destinos; o controller é genérico e não se edita** (`Launchpad.controller.js:9-14` registra o abandono da cadeia de ifs do produto anterior; `:53-58` só lê `getUrl()`) | O guard confere **a view** (`Launchpad.view.xml`), nunca o controller; o guia proíbe explicitamente edição de lógica de controller (anti-lição do guia do Sentinel) |
| P6 | **Exceção deliberada só por allowlist explícita e comentada** — `ctx-launchpad` não vai ao Work Zone (comentário em `mta.yaml:161-164`): fica fora do `cdm.json` e não tem tile para si mesmo | `EXCECOES` no guard com **motivo por entrada**; exceção sem motivo ou órfã (app inexistente) = FAIL, não tolerância silenciosa |

### 0.1 Correção de premissa herdada

O doc 06 do health-check dimensiona o molde como "`check-deps.js` existente (~40 linhas)" — **não se verifica**: `grep -c "" ../mav-context-engine-shell/tools/check-deps.js` → **160 linhas** (medido; a `:160` é a última, `console.log("[check-deps] OK …")`). Os "~40" eram a estimativa do guard novo, otimista: cruzar 5 superfícies + allowlist + self-test por mutação, no estilo de comentário do repo, fica em **~220–280 linhas** (§6.2 do PLAN_GUIDE avaliado em §6/nota final).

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

**Achado desta análise (não estava no health-check):** os `vizId` do `cdm.json` divergem da chave de inbound do `manifest.json` em **5 dos 6 apps** (`ctx-sources-manage` × `CtxSource-manage`, `ctx-matrices-manage` × `CtxMatrix-manage`, `ctx-rules-manage` × `CtxRule-manage`, `ctx-settings-manage` × `CtxSettings-manage`, `ctx-onboarding-start` × `CtxOnboarding-start`; só `ctx-runs-display` coincide). Se o contrato do content provider exigir igualdade, é defeito latente de federação — tratado em §3.5 e R4.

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

| Recurso | Estado | Localização verificável |
|---|---|---|
| `tools/check-apps.js` | **NOVO (criado neste PLAN)** | `../mav-context-engine-shell/tools/` |
| `docs/new-app-guide.md` (shell) | **NOVO (criado neste PLAN)** | `../mav-context-engine-shell/docs/` (hoje só `qualidade-ui.md`) |
| `tools/check-deps.js` (molde) | **Existente** | `../mav-context-engine-shell/tools/check-deps.js:82` (loop por app), `:154-160` (contrato de saída/exit) |
| Rotas por app + fallback | **Existentes** | `approuter/xs-app.json:34-200` + `:201-205` |
| Lista `APPS` | **Existente** | `approuter/url-normalizer.js:43-51` (comentário `:40-41`) |
| Módulos html5 / artifacts | **Existentes** | `mta.yaml:107-172` / `:189-209`; `solution-id` `:39`; exceção launchpad `:161-164` |
| Entradas do CDM | **Existentes** | `workzone/cdm.json` (catálogos `:2-41`, grupos `:42-81`, role `:82-112`) |
| Tiles do launchpad | **Existentes** | `apps/ctx-launchpad/webapp/view/Launchpad.view.xml:42-135` |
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
- **WARN, não-gate** (R9): paridade `vizId` do cdm ↔ chave de inbound do manifest. A divergência existe **hoje em 5/6 apps** (§1.1), mas o contrato exato do content provider é **externo e não medido** (a mecânica da federação é probe da frente F7 — [PLAN_CTX_UI_WORKZONE](done/PLAN_CTX_UI_WORKZONE.md) §3.7 e cadeia §5.2 elo 7). Fazer o guard exigir igualdade hoje forçaria uma "correção" que pode quebrar uma federação já medida como boa. **Decisão:** o guard **imprime** a divergência nomeando os pares; a promoção WARN→FAIL (ou a correção do cdm) é decidida quando o elo 7 daquela cadeia rodar — registrado como R4.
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
    tiles,        // /url="\/(ctx-[a-z-]+)\/"/g na Launchpad.view.xml
    manifests     // Map app→{ service: sap.cloud.service, inbounds: [chaves] }
  };
}

function verificar(m) {         // pura; devolve problemas[] com mensagens nomeadas
  // R1  cada app do disco tem as 4 rotas (nomeia a forma/grafia faltante) e
  //     toda rota de app vem ANTES do fallback estático (posição importa)
  // R2  cada app do disco está na lista APPS do url-normalizer
  // R3  cada app do disco tem módulo html5 E artifact .zip no mta.yaml
  //     (mensagens distintas: "sem módulo html5" ≠ "fora do app-content")
  // R4  cada app (salvo EXCECOES[app].cdm) está em ≥1 catálogo, ≥1 grupo e na
  //     lista apps da role do cdm.json (nomeia qual das três entradas falta)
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
| 1 | `manifest.json`: `sap.app.id` = nome da pasta; `sap.cloud.service` **idêntico** ao `solution-id` (`mta.yaml:36-39` — divergir some do CDM sem erro); inbound com `semanticObject` + ícone | `apps/<app>/webapp/manifest.json` | R7 |
| 2 | +4 rotas no approuter (2 grafias × 2 formas), **antes** do fallback — posição importa | `approuter/xs-app.json` | R1 |
| 3 | +1 linha na lista `APPS` (`:43-51`) — os redirects derivam dela | `approuter/url-normalizer.js` | R2 |
| 4 | +1 módulo `type: html5` **e** +1 bloco `artifacts: [<app>.zip]` no `mav-ctx-app-content` | `mta.yaml` | R3 |
| 5 | +3 inserções no CDM: viz no catálogo, viz no grupo, app na role (ou entrada em `EXCECOES` com motivo, se standalone-only como o `ctx-launchpad`) | `workzone/cdm.json` | R4/R6 |
| 6 | +1 `GenericTile` na view (url `/app/`) + 3 chaves i18n × 2 bundles; **nenhuma edição no controller** — ele é genérico (`Launchpad.controller.js:53-58`) e assim permanece | `apps/ctx-launchpad/webapp/...` | R5 |
| 7 | Zero edição em `sync-shared.js`, `check-deps.js`, `eslint.config.js` — varrem `apps/ctx-*` sozinhos | — | — |
| 8 | Qualidade: cumprir a `docs/qualidade-ui.md` (i18n, a11y, erros) | — | norma própria |
| 9 | **Fecho executável:** `npm run lint` → check-apps confirma as 5 superfícies; depois `npm run build` | — | R1–R8 |

**Anti-lição declarada no guia:** o guia homólogo do produto anterior (`sentinel-shell/docs/new-app-guide.md`) mandava **editar lógica no controller do FLP** (cadeia de ifs) — aqui isso é proibido por desenho (P5); a view é a única fonte dos destinos. Passos de plataforma (role collection no consumer, federação) são atos do operador e apontam para o runbook — não viram etapa do guia de código.

---

## 5. Testes

Sem suíte no shell: os cenários rodam pelo **self-test embutido** (§3.4 — mutações em memória, executadas em toda invocação do lint) + 1 mutação manual documentada. Isolamento de tenant não se aplica (lint estático, sem dado de runtime).

### 5.1 Cenários

| # | Cenário | Setup (mutação sobre o modelo real) | Execução | Esperado |
|---|---|---|---|---|
| TC-SHELL-1 | Happy: tree atual íntegro | nenhuma | `npm run lint` no shell | exit 0; sumário `7 app(s) × 5 superfícies`; WARN de vizId listando os 5 pares atuais (§3.5) |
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
| TC-SHELL-12 | Rota depois do fallback | move no modelo o índice da rota de `ctx-rules` para depois do índice de `^/(.*)$` | self-test | FAIL `ctx-rules: xs-app.json — rota após o fallback estático (:201-205)` |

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
| R4 | Divergência vizId↔inbound (real hoje, 5/6) é defeito latente de federação | Tile pode não aparecer no Work Zone | WARN nomeando os pares em toda execução (§3.5); resolução amarrada ao elo 7 da cadeia do [PLAN_CTX_UI_WORKZONE](done/PLAN_CTX_UI_WORKZONE.md) §5.2 — se a probe provar igualdade obrigatória, promover R9 a FAIL e corrigir o cdm (mudança de ~6 linhas) |
| R5 | Regra nova sem mutação correspondente → self-test dá falsa confiança | Vacuidade parcial | Checklist §7 exige `MUTACOES.length` ≥ 11 conferido contra a lista de **mensagens** de `verificar()` (não contra o nº de regras — R1/R3/R6 emitem duas cada); convenção declarada no cabeçalho do guard: regra **ou mensagem** nova entra com a mutação na mesma entrega |

**Nota de portfólio (PLAN_GUIDE §6):** ~220–280 linhas de código + guia (~150 l de doc) — abaixo do alvo de 300–700, aceito deliberadamente: H5+H6 são um par coeso (guard + doc que o referencia) e o health-check já os agrupou; absorvê-los numa frente maior (ex.: [PLAN_CTX_CONSOLIDACAO_FRONT](PLAN_CTX_CONSOLIDACAO_FRONT.md), a consolidação D do doc 06) diluiria a janela e atrasaria um guard barato que protege as entregas de app da própria F7. Sem resíduo para outro PLAN além do R4, cujo dono já é [PLAN_CTX_UI_WORKZONE](done/PLAN_CTX_UI_WORKZONE.md) (elo 7 da cadeia §5.2).

---

## 7. Checklist

- [ ] `node --check ../mav-context-engine-shell/tools/check-apps.js` sem erro
- [ ] Guarda E call site: `grep -n "function verificar" ../mav-context-engine-shell/tools/check-apps.js` → 1 hit **e** `grep -c "check:apps" ../mav-context-engine-shell/package.json` → 2 (definição + cadeia do `lint`) — arquivo:linha dos dois lados registrado na entrega
- [ ] `npm run lint` no shell → exit 0 no tree atual (TC-SHELL-1), com `[check-apps] self-test OK` no output
- [ ] `MUTACOES.length` ≥ **11** (≥1 por regra R1..R8 **e** 1 por mensagem distinta: R1×2, R3×2, R6×2), conferido **contra a lista de mensagens de `verificar()`** (inspeção pontual + comentário-convenção no cabeçalho)
- [ ] Mutação manual TC-SHELL-11 executada com os 2 outputs reais (FAIL nomeando → OK restaurado) colados na entrega
- [ ] WARN de vizId presente no output nomeando os 5 pares divergentes atuais (§3.5)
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
