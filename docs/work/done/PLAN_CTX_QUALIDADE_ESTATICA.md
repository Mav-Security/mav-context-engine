# PLAN — Qualidade estática: ESLint como portão do CI + correção do caminho de destinations

**TL;DR:** Corrige o único bug latente reproduzido do backend — `ReferenceError: iss is not defined` no ramo de token vazio de `srv/lib/destinations.js:330`, que transforma uma recusa de segurança em 500 opaco — e fecha a classe inteira dele adotando ESLint com a config oficial CAP (`cds.recommended`) como 4º portão do CI. Na mesma janela: logging unificado em `cds.log` com guarda executável `no-console` em `srv/` e `engines` alinhado entre raiz e sidecar. Resultado observável: token de assinante vazio → 403 `destination_listing_tenant_unresolved`; `npm run lint` verde no repo e vermelho com `no-undef` plantado.
**Status:** Executado
**Dependências:** Nenhuma. Origem do diagnóstico: health-check MCE×Sentinel de 2026-08-10/11 (`../temp/healthcheck-mce-vs-sentinel/` — fora do repositório), item A da matriz de gaps (A1–A4), derivado **neste** PLAN.
**Escopo:** Service (lib `destinations` + handler de `Sources`) | Tooling/CI | Testes | Docs

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-08-14 (nota de fecho)
>
> **Entregue e provado:** os 4 itens A1–A4. O `ReferenceError` do ramo de token vazio virou a recusa tipada 403 (`srv/lib/destinations.js:337`), provada por **TC-F7-7c4** (`''`/`null`/`undefined`, com asserção de que a listagem **não** roda); ESLint entrou como 4º portão; `grep -rn "console\." srv/ mtx/sidecar/ --include=*.js` → **0**; `engines` unificado em `>=20` (no `package.json` **e** no `package-lock.json` do sidecar — ver adiante). Bateria: 26 suítes, **26 pass, 0 fail, 0 skip** (baseline do HEAD `48e9e9d`: 25 pass); `npm run lint` exit 0; `lint:docs` exit 0; `cds compile` exit 0. Mutações: `M-QE-1` derruba TC-F7-7c4 **e** o lint (`337:62 error 'iss' is not defined no-undef`) — a dupla guarda do §5.1 se confirmou nos dois lados; `M-QE-2`/`M-QE-3` derrubam só o caso previsto; `M-QE-4`/`M-QE-5` (novas, ver abaixo) derrubam o guard **com o portão ainda verde**. Todos os reverts conferidos por hash.
>
> **O que a execução ensinou sobre ESTE PLAN:**
> 1. **O PLAN acertou o diagnóstico e a decomposição.** O bug era exatamente o descrito, o fix por `subdomain` era o certo (remontar o issuer chamaria `uaaDomain()`, que lança sem binding), e a rejeição da opção C (`cds lint` por dep transitiva) se mostrou barata de sustentar.
> 2. **A versão da devDependency foi prescrita sem conferir a árvore.** `eslint@^9` é irreconciliável: `@sap/cds@10` traz `@eslint/js@10`, que exige `eslint@^10`; com `npm ci` no CI, o portão nasceria quebrando o build. **Regra que fica:** versão de dep nova em PLAN/PROMPT é premissa a validar na ETAPA 0 (`npm view <pkg> peerDependencies` ou o lock), não literal a copiar.
> 3. **O §4.8 prescreveu uma resolução de módulo que não existe.** `require.resolve('eslint/bin/eslint.js')` dá `ERR_PACKAGE_PATH_NOT_EXPORTED` no eslint@10 — e o desenho do SKIP-42 transformou isso em **falso SKIP**: a primeira execução saiu 42 com os 4 casos não exercitados. Como SKIP não derruba build, o portão teria ido para o CI **sem prova nenhuma**. **Regra que fica:** todo caminho de SKIP precisa de um caso que prove que ele NÃO disparou no ambiente onde deveria rodar — SKIP silencioso é a forma mais barata de guarda inerte (é a mesma lição do invariante "gap fechado exige guarda E call site", aplicada ao teste em vez de ao código).
> 4. **Guarda escrita com fixture única prova menos do que parece.** O TC-QE-4a original só exercitava `console.log` em `srv/lib/`: afrouxar a regra para `allow:['warn','error']` (a forma canônica) devolveria a legalidade dos 5 `console.warn` que esta entrega removeu, e estreitar o glob para `srv/lib/**` deixaria `srv/service.js` e o sidecar de fora — **nos dois casos com `npm run lint` exit 0 e a suíte verde**. O caso virou varredura método × caminho, assertando a palavra `error` (pega a degradação `error→warning`). **Regra que fica:** para regra de lint, o discriminador varre o **eixo inteiro** que a regra cobre (todos os métodos, todas as metades do glob), não um representante.
> 5. **`engines` mora em dois arquivos.** A ETAPA 7 mudou o `package.json` do sidecar e deixou o `package-lock.json` dele com `"^24"` — a mesma classe de "meia mudança" que o PLAN combate. **Regra que fica:** alterar `engines`/deps de um módulo com lock próprio exige conferir o lock no mesmo ato.
> 6. **O alvo de tamanho (R6) estava certo em ser aceito.** A entrega ficou pequena de propósito e destravou a classe estática; o custo real não foi o tamanho, foram os 3 defeitos de *prescrição* acima — que só apareceram por executar de fato.
>
> **Sucessor:** `DT-CTX-DESTLIST-TOKEN-SPLIT-01` (🔴 Alta, [CONSOLIDADA §9](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md)) — achado **pré-existente** revelado pela revisão adversarial desta entrega: `assertTenantToken` valida um token e `lookupAll` usa **outro**, caindo no provider em silêncio quando a troca do assinante falha. Fora do escopo fechado A1–A4 (P2) e anterior a este PLAN; pede PLAN próprio, com dependência nova e validação contra o BTP.
**Arquivos afetados:**
- `srv/lib/destinations.js` — fix do `iss` fora de escopo (:330) + migração dos 5 `console.warn` para `cds.log` (:237, :241, :326, :330, :343)
- `srv/service.js` — `console.log`/`console.warn` (:473, :475) → `LOG.info`/`LOG.warn` (logger já existe em :53)
- `eslint.config.mjs` — **NOVO**: config oficial CAP + camada `no-console` para `srv/**` e `mtx/sidecar/**`
- `package.json` — devDependency `eslint` + script `lint` (engines `>=20` da raiz **não muda**)
- `mtx/sidecar/package.json` — `engines.node` `^24` → `>=20` (alinhado à raiz)
- `.github/workflows/ci.yml` — 4º portão `npm run lint` + cabeçalho-comentário atualizado
- `test/lib/test-authz.js` — caso novo TC-F7-7c4 (ramo token vazio, discriminador do fix; `7c3` já está ocupado em `:355`)
- `test/lib/test-lint-guard.js` — **NOVO**: guard-do-guard (mutação `no-undef`/`no-console` via stdin)
- `docs/standards/cap-backend.md`, `docs/ONBOARDING.md` — norma de logging + comando `npm run lint`

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Harvest seletivo = cópia adaptada, nunca import cross-repo** (PLAN_CTX_MASTER §1.5/P1) | A referência `sentinel/eslint.config.mjs` (2 linhas: só `cds.recommended`) entra **reescrita e comentada** na nossa árvore; `grep -rn "sentinel/" eslint.config.mjs` → 0 |
| P2 | **Escopo fechado nos itens A1–A4 do health-check** | Hook global de erro ([PLAN_CTX_GUARDRAILS_CUD](../PLAN_CTX_GUARDRAILS_CUD.md)), retenção ([PLAN_CTX_RETENCAO_DADOS](../PLAN_CTX_RETENCAO_DADOS.md)), guards de cobertura ([PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md)) etc. NÃO entram aqui — cada um já tem PLAN próprio nesta pasta |
| P3 | **Portões do CI são aditivos** — os 3 existentes (`lint:docs`, `npm test`, `cds compile`) não mudam de semântica | O lint entra como passo novo entre `lint:docs` e `npm test` (falha barata primeiro); nenhum passo existente é editado além do cabeçalho-comentário |
| P4 | **Invariante 11 do `AGENTS.md`: nada sem consumidor** | A allowlist de `console.*` nasce **VAZIA** — nenhum `eslint-disable` preventivo; exceção futura exige justificativa inline no ato de quem a introduz |
| P5 | **O fix preserva o contrato do erro tipado** — `destination_listing_tenant_unresolved`, 403, ponto único em `srv/lib/errors.js:412-414` | Nenhum código de erro novo; o ramo consertado lança exatamente o erro que o ramo vizinho (:327) já lança |
| P6 | **Git/deploy são atos do operador** (`AGENTS.md` invariante 4) | O portão passa a valer no repositório remoto quando o operador levar a mudança — descrição de contexto, nunca etapa deste PLAN |

---

## 1. Contexto

### 1.1 Estado atual

- **O bug (A1, reproduzido no health-check):** `assertTenantToken` (`srv/lib/destinations.js:321-348`) é a guarda que impede a listagem de destinations de cair no provider. Ela tem 3 ramos de recusa: `serviceTokenFor` **lança** (:325-328), token **vazio/falsy** (:329-332) e token de **outro tenant** (:340-347). O ramo do meio interpola `iss` na mensagem de log (:330) — mas `iss` só existe como `const` local de `resolveSourceDestination` (:226), outra função. Token vazio ⇒ `ReferenceError: iss is not defined` antes do `throw` tipado: a recusa de segurança vira 500 opaco em vez de 403 `destination_listing_tenant_unresolved` (`srv/lib/errors.js:412-414`). Cobertura atual: `test/lib/test-authz.js:310` (TC-F7-7c) exercita só o ramo que lança; o ramo vazio não tem teste.
- **Sem lint estático (A2):** nenhuma config ESLint e nenhuma dep no repo (verificado: só hits em lockfiles). O CI (`.github/workflows/ci.yml:39-46`) tem 3 portões: `npm run lint:docs`, `npm test`, `npx cds compile srv`. A referência do Sentinel usa exatamente a config oficial CAP e nada mais (`sentinel/eslint.config.mjs`, 2 linhas).
- **Logging misto (A3):** o padrão do repo é `cds.log` (`srv/service.js:53`, `srv/worker/index.js:26`, ~30 call sites `LOG.*`), mas 7 chamadas cruas sobrevivem: `console.log`/`console.warn` em `srv/service.js:473,475` e `console.warn` em `srv/lib/destinations.js:237,241,326,330,343`. Não há regra que impeça a próxima. O sidecar já nasceu limpo (`grep -rn "console\." mtx/sidecar --include=*.js` → 0; usa `cds.log` em `mtx/sidecar/server.js:16`) — por isso a camada o cobre preventivamente, sem custo de migração.
- **Engines divergentes (A4):** raiz `>=20` (`package.json:6-8`, fonte do Node do CI via `node-version-file`) × sidecar `^24` (`mtx/sidecar/package.json:12-14`, fonte do Node do app `mav-ctx-mtx` no buildpack CF — deployado de `gen/mtx/sidecar`, `mta.yaml:110-112`).

### 1.2 Problema

O único defeito confirmado por reprodução no backend é exatamente da classe que `no-undef` pega em milissegundos — e o repo não tem lint nenhum. Enquanto o portão não existe: (a) a recusa de segurança do picker de fontes responde 500 ilegível em vez do 403 tipado que o wizard já sabe tratar; (b) qualquer próximo typo de identificador só aparece quando o ramo executa em produção; (c) `console.*` cru segue entrando sem resistência; (d) o sidecar pode subir num major de Node que a raiz e o CI nunca exercitaram.

### 1.3 Objetivo (verificável)

- `listSourceCandidates` com token de assinante **vazio** → erro com `code='destination_listing_tenant_unresolved'` (403) e a listagem **não chamada** — provado por TC-F7-7c4, que **falha sem o fix** (hoje: `ReferenceError`).
- `npm run lint` → exit 0 no repo; com `no-undef` plantado → exit ≠ 0 nomeando a regra (provado por mutação em `test/lib/test-lint-guard.js`).
- `.github/workflows/ci.yml` com 4 portões; `grep -rn "console\." srv/ mtx/sidecar/ --include=*.js` → **0** (allowlist vazia); `grep '">=20"' mtx/sidecar/package.json` → 1 hit.

---

## 2. Modelo de dados

**Sem schema change.** Nenhuma entidade é citada ou tocada — a mudança vive em lib de service, tooling e CI (`grep -n "entity " db/schema.cds` não é referenciado por este PLAN).

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `assertTenantToken` | **Existente** | `srv/lib/destinations.js:321` |
| `resolveSourceDestination` (dona do `iss`) | **Existente** | `srv/lib/destinations.js:216` (const `iss` em :226) |
| `listSourceCandidates` (lib + exposição) | **Existente** | `srv/lib/destinations.js:370` · `srv/service.cds:302` · handler `srv/service.js:1679` |
| `destinationListingTenantUnresolved` (403) | **Existente** | `srv/lib/errors.js:412-414` |
| `LOG` (`cds.log`) no service e no worker | **Existente** | `srv/service.js:53` · `srv/worker/index.js:26` |
| `eslint.config.mjs` | **NOVA (criada neste PLAN)** | raiz do repo |
| script `"lint"` + devDep `eslint` | **NOVA (criada neste PLAN)** | `package.json` (scripts em :29-37 hoje não têm `lint`) |
| `test/lib/test-lint-guard.js` | **NOVA (criada neste PLAN)** | `test/lib/` (descoberta automática pelo runner `scripts/run-all-tests.js`) |
| logger `cds.log('destinations')` | **NOVA (criada neste PLAN)** | `srv/lib/destinations.js` (topo, junto aos requires :46-56) |

---

## 3. Arquitetura — decisões

**Sem ADR novo** — nenhuma decisão aqui é estrutural: adotar a config oficial do próprio framework como portão de CI, migrar `console.*` para o `cds.log` que já é o padrão do repo e alinhar `engines` a `>=20` são escolhas de tooling reversíveis por edição, sem contrato de banco, de API nem de topologia. A norma que resulta delas fica em `docs/standards/cap-backend.md` §2.4 (§4.9), que é o lugar certo para regra de código.

### 3.1 Decisão central: config oficial CAP, e nada além dela + `no-console` escopado

| Critério | **A — `cds.recommended` + camada `no-console` em `srv/**` (escolhida)** | B — preset genérico (airbnb/standard) | C — `cds lint` via `@sap/cds-dk` |
|---|---|---|---|
| Globals CQL (`SELECT`, `INSERT`, `UPDATE`, `DELETE`, `cds`) | Declarados pela config oficial — `no-undef` funciona | Não conhece: ou centenas de falsos positivos, ou `no-undef` desligado (a regra que pega o bug A1) | Idem A |
| Dependência declarada | `eslint` explícito em devDependencies | idem | binário resolvido por dep transitiva do cds-dk — não declarada, quebra silenciosa em bump |
| Acompanha o framework | Sim — a config vem de `@sap/cds` (mesma major do runtime) | Não | Sim |
| Paridade com a referência provada | `sentinel/eslint.config.mjs` roda há meses só com isso | — | — |

**Opção B rejeitada:** desligaria ou poluiria exatamente o `no-undef`. **Opção C rejeitada:** dependência de resolução implícita viola o princípio de deps explícitas do template. **Opção A escolhida:** flat config importando `@sap/cds/eslint.config.mjs` + um bloco de camada com `files: ['srv/**/*.js']` e `'no-console': 'error'` — a "allowlist justificada" do DoD vira mecanismo executável (`eslint-disable-next-line no-console` + motivo), não grep manual. Invariante que a protege: TC-QE-3/4 no guard-do-guard.

### 3.2 O fix do `iss`: usar `subdomain`, não remontar o issuer

A mensagem do ramo vazio passa a interpolar `subdomain` — o parâmetro **em escopo** de `assertTenantToken` e o identificador que o operador conhece. **Opção rejeitada** (remontar `iss = https://${subdomain}.${uaaDomain()}` dentro do ramo): `uaaDomain()` **lança** quando não há binding XSUAA (`srv/lib/destinations.js:182-186`) — um log de erro que pode lançar substituiria a recusa tipada por outro 500, a mesma classe do bug que se está consertando.

### 3.3 Logging: `cds.log` por módulo, prefixo textual mantido

`destinations.js` ganha `const LOG = cds.log('destinations')` e os 5 `console.warn` viram `LOG.warn`; `service.js:473/475` usam o `LOG` que já existe (:53). O prefixo `[destinations]`/`[sources]` nas mensagens é **mantido** (mesma convenção do worker, `srv/worker/index.js:88` — minimiza o diff e preserva greps de runbook). **Opção rejeitada** (remover os prefixos porque `cds.log` já nomeia o logger): tocaria contrato de log que ninguém pediu; fica como está no restante do repo.

### 3.4 Engines: unificar em `>=20`

Sidecar passa de `^24` para `>=20`, igual à raiz — uma única política de Node para CI (via `node-version-file`) e para os 4 módulos CF (que já resolvem `>=20` em `mav-ctx-srv`/`-worker`). **Opção rejeitada** (pinar `^24` nos dois): mudaria o Node do CI e dos apps já deployados como efeito colateral de um PLAN de lint — pinagem de major, se desejada um dia, é decisão própria com validação de deploy própria. Divergência atual não tem justificativa registrada em lugar nenhum (verificado no health-check) — é acidente, não decisão.

### 3.5 Tabela de corrida

Não se aplica — nenhum caminho novo alcança linhas/estados que um caminho existente também grava (lint roda em CI/dev; o fix troca o desfecho de um ramo que hoje só lança `ReferenceError`).

### 3.6 Diagrama — portões do CI antes/depois

```
ANTES (ci.yml:39-46)                DEPOIS
1. npm run lint:docs                1. npm run lint:docs
                                    2. npm run lint        ← NOVO (ESLint, cds.recommended)
2. npm test                         3. npm test
3. npx cds compile srv              4. npx cds compile srv
```

---

## 4. Implementação

### 4.1 `srv/lib/destinations.js` — fix A1 + logger

Topo do arquivo (junto aos requires, após :56):

```javascript
// DEPOIS (novo, após os requires existentes)
const cds = require('@sap/cds');
const LOG = cds.log('destinations');
```

Ramo do token vazio (:329-332):

```javascript
// ANTES (srv/lib/destinations.js:329-332)
  if (!token) {
    console.warn(`[destinations] token do assinante vazio (iss=${iss}) — listagem RECUSADA`);
    throw asError(destinationListingTenantUnresolved());
  }
// DEPOIS
  if (!token) {
    // `subdomain`, não o issuer: é o identificador EM ESCOPO (o `iss` daqui era
    // const de resolveSourceDestination — ReferenceError reproduzido no
    // health-check de 2026-08-10). Remontar o issuer chamaria uaaDomain(), que
    // pode LANÇAR sem binding XSUAA e mascararia a recusa tipada.
    LOG.warn(`[destinations] token do assinante vazio (subdomain=${subdomain}) — listagem RECUSADA`);
    throw asError(destinationListingTenantUnresolved());
  }
```

Demais migrações mecânicas no mesmo arquivo — `console.warn` → `LOG.warn`, mensagem inalterada: :237, :241, :326 e :343-345.

### 4.2 `srv/service.js` — 2 chamadas do hook de `Sources`

```javascript
// ANTES (srv/service.js:473 e :475)
        console.log(`[sources] fonte ${fonte.ID} criada habilitada — SCAN imediato enfileirado`);
        console.warn(`[sources] não deu para agendar o SCAN imediato da fonte ${fonte.ID}: ${e.message} — o recovery alcança em até um tick`);
// DEPOIS (LOG já existe em :53 — cds.log('main-service'))
        LOG.info(`[sources] fonte ${fonte.ID} criada habilitada — SCAN imediato enfileirado`);
        LOG.warn(`[sources] não deu para agendar o SCAN imediato da fonte ${fonte.ID}: ${e.message} — o recovery alcança em até um tick`);
```

### 4.3 `eslint.config.mjs` — NOVO (raiz do repo)

```javascript
// eslint.config.mjs — lint estático do backend (PLAN_CTX_QUALIDADE_ESTATICA).
//
// Config oficial CAP (padrão já provado no repo de referência do harvest — §1.5
// do MASTER, cópia adaptada, nunca import): `cds.recommended` traz
// eslint:recommended + os globals do CAP (cds, SELECT, INSERT, UPDATE, DELETE…).
// Sem eles todo handler CQL viraria falso positivo de `no-undef` — e `no-undef`
// é exatamente a regra que pega a classe do bug do `iss` (destinations.js:330,
// health-check 2026-08-10: recusa de segurança virando 500 opaco).
import cds from '@sap/cds/eslint.config.mjs';

export default [
  // gen/ é artefato de `cds build` — nunca lintado (fonte é srv/, db/, mtx/).
  { ignores: ['gen/**'] },
  ...cds.recommended,
  // Logging de runtime é SEMPRE cds.log (docs/standards/cap-backend.md §2.4).
  // console.* em runtime é ERRO; exceção exige `eslint-disable-next-line
  // no-console` com justificativa na linha — allowlist executável, nasce vazia
  // (invariante 11: nenhum disable preventivo). scripts/ e test/ ficam fora:
  // lá console é o canal de saída do contrato 0/42/FAIL.
  // mtx/sidecar/** entra junto: é runtime em CF (app `mav-ctx-mtx`, mta.yaml:110-112)
  // e a extensão é gratuita — 0 hits de console.* hoje e já usa cds.log
  // (mtx/sidecar/server.js:16). Deixá-lo fora seria criar um canto sem portão.
  {
    files: ['srv/**/*.js', 'mtx/sidecar/**/*.js'],
    rules: { 'no-console': 'error' },
  },
];
```

### 4.4 `package.json` — dep + script

```jsonc
// devDependencies: + "eslint": "^9"
// scripts:         + "lint": "eslint ."
```

### 4.5 `.github/workflows/ci.yml` — 4º portão

Passo novo entre "Lint de documentação" e "Testes" (P3), + cabeçalho-comentário (:3-7) renumerado para 4 portões:

```yaml
      - name: Lint estático (ESLint, config oficial CAP)
        run: npm run lint
```

### 4.6 `mtx/sidecar/package.json`

```jsonc
// ANTES (:12-14)   "engines": { "node": "^24" }
// DEPOIS           "engines": { "node": ">=20" }
```

### 4.7 `test/lib/test-authz.js` — TC-F7-7c4 (após o TC-F7-7c de :310)

O sufixo é **`7c4`**, não `7c3`: os IDs `7c` (:310), `7c2` (:329) e `7c3` (:355) já estão ocupados no bloco F7-7 do arquivo — reusar `7c3` daria dois `check()` homônimos e tornaria o item do §7 não-discriminador.

```javascript
await check('TC-F7-7c4: token do assinante VAZIO → recusa tipada, nunca ReferenceError (fix A1)', async () => {
  // Health-check 2026-08-10: serviceToken pode resolver com valor FALSY sem
  // lançar. Antes do fix, o log do ramo referenciava `iss` (const de OUTRA
  // função) e a recusa de segurança virava ReferenceError/500 opaco.
  for (const vazio of ['', null, undefined]) {
    destinations._setServiceToken(async () => vazio);
    let listagemChamada = false;
    destinations._setListLookup(async () => { listagemChamada = true; return []; });
    try {
      await destinations.listSourceCandidates({ jwt: tokenValido('x'), subdomain: 'customer-consumer-subaccount', isAvailable });
      assert.fail(`a listagem foi ACEITA com token ${JSON.stringify(vazio)}`);
    } catch (e) {
      assert.ok(!/iss is not defined/.test(e.message), `ReferenceError vazou: ${e.message}`);
      const code = e.code ?? e.error?.code;
      assert.strictEqual(String(code), 'destination_listing_tenant_unresolved',
        `token ${JSON.stringify(vazio)}: esperava recusa tipada, veio '${code}' (${e.message})`);
      assert.strictEqual(listagemChamada, false, 'a listagem rodou mesmo com token vazio');
    } finally { restaurar(); }
  }
});
```

### 4.8 `test/lib/test-lint-guard.js` — NOVO (guard-do-guard, contrato 0/42/FAIL)

Suíte `node` puro no molde do repo (harness `check`, saída `Resultado: N passed, M failed`). Estrutura obrigatória:

1. **Resolução com SKIP de ambiente:** `require.resolve('eslint/bin/eslint.js')` num `try`; ausente → imprime `SKIP: eslint não instalado (npm install)` e `process.exit(42)`.
2. **Execução via stdin** — nenhum fixture é gravado em `srv/`: `spawnSync(process.execPath, [eslintBin, '--stdin', '--stdin-filename', '<caminho virtual>'], { cwd: ROOT, input, encoding: 'utf8' })`. O `--stdin-filename` faz a flat config aplicar as camadas como se o arquivo existisse naquele caminho.
3. **Cenários:**
   - TC-QE-3: input `'use strict';\n(function () { return iss; })();\n` com filename `srv/lib/__fixture__.js` → exit ≠ 0 **e** stdout contém `no-undef` (a mutação que reproduz a classe do bug A1);
   - TC-QE-4a: input `'use strict';\nconsole.log('x');\n` com filename `srv/lib/__fixture__.js` → exit ≠ 0 e stdout contém `no-console`;
   - TC-QE-4b: o MESMO input com filename `scripts/__fixture__.js` → `no-console` NÃO acusa (prova que o escopo é `srv/**`, não o repo);
   - TC-QE-6: `spawnSync` de `eslint .` na raiz → exit 0 (repo limpo; roda por último, é o caso mais lento).

### 4.9 Docs

- `docs/standards/cap-backend.md`: nova subseção **§2.4 Logging** — título literal `### 2.4 Logging`, que é o que o §7 confere (3–6 linhas: `cds.log('<módulo>')` obrigatório em `srv/` e `mtx/sidecar/`; `console.*` é erro de lint; exceção só com `eslint-disable-next-line no-console` + justificativa) + 1 linha na tabela de anti-padrões (§11) + 1 item no checklist de conformidade (§12).
- `docs/ONBOARDING.md`: linha do `npm run lint` no bloco de comandos (:17-18).
- Nenhum `.md` novo em `docs/` → `docs/INDEX.md` não muda (gerado; conferido por `lint:docs` na validação final).

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Request/Comando | Esperado |
|---|---|---|---|---|
| TC-QE-1 (happy do fix) | Token vazio → recusa tipada | `_setServiceToken(async () => '')` (e `null`, `undefined`); spy na listagem | `listSourceCandidates({jwt, subdomain})` | erro `code='destination_listing_tenant_unresolved'`; sem `iss is not defined`; listagem NÃO chamada — **falha sem o fix** (TC-F7-7c4) |
| TC-QE-2 (retrocompat) | Ramo throw continua igual | TC-F7-7c e TC-F7-7c2 existentes (`test/lib/test-authz.js:310,329`) | suíte `test-authz` | verdes sem alteração — o fix não toca os ramos vizinhos |
| TC-QE-3 (guard/mutação) | `no-undef` plantado | fixture via stdin com identificador fora de escopo | `eslint --stdin --stdin-filename srv/lib/__fixture__.js` | exit ≠ 0 nomeando `no-undef` |
| TC-QE-4 (guard/escopo) | `console.log` plantado em `srv/**` vs `scripts/**` | fixtures via stdin, dois filenames | idem | `srv/**` → `no-console` acusa; `scripts/**` → não acusa |
| TC-QE-5 (fallback/ambiente) | eslint não instalado | `require.resolve` falha | `node test/lib/test-lint-guard.js` | exit 42 + `SKIP: eslint não instalado…` (contrato do runner) |
| TC-QE-6 (repo limpo) | árvore atual pós-migração | — | `npm run lint` | exit 0 |
| TC-QE-7 (retrocompat geral) | — | — | `npm test` | baseline vigente + 1 suíte nova (`test-lint-guard`), 0 FAIL |

**Mutações de prova (aplicadas e revertidas por edição durante a execução, com hash do arquivo conferido — nunca via git):** M-QE-1 — reintroduzir `iss` na mensagem de `assertTenantToken` → TC-F7-7c4 FAIL **e** `npm run lint` FAIL (dupla guarda); M-QE-2 — remover o bloco `no-console` da config → TC-QE-4a FAIL; M-QE-3 — remover `...cds.recommended` → TC-QE-3 FAIL (o guard não é vácuo).

### 5.2 Cadeia de observação — recusa tipada no picker de fontes

Sem persistência neste fluxo — nenhum elo SQL se aplica (PLAN_GUIDE §3.8); a cadeia vai do request à superfície do erro.

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Cliente chama a function exposta | `GET /main/listSourceCandidates()` (exposição `srv/service.cds:302`, handler `srv/service.js:1679`) com contexto cujo `serviceToken` resolve vazio | 500 → o fix não chegou ao ramo; conferir `srv/lib/destinations.js` função `assertTenantToken` |
| 2 | Recusa tipada no envelope de erro | HTTP 403, body `error.code='destination_listing_tenant_unresolved'` (contrato `srv/lib/errors.js:412-414`) | code ausente → `asError` não propagou; conferir handler :1679 |
| 3 | Log de diagnóstico | linha `[destinations] token do assinante vazio (subdomain=<x>) — listagem RECUSADA` via logger `destinations` | linha sem subdomain → mensagem regrediu; grep §7 |
| 4 | UI do wizard mostra o erro tratado | app de onboarding do shell (`ctx-onboarding`, repo `mav-context-engine-shell`) já renderiza 403 tipado como mensagem de permissão — inspeção manual | diálogo genérico de erro → tratamento do 403 no app, fora do escopo deste PLAN (registrar achado) |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Primeiro `eslint .` sobre a árvore revela erros além do `iss` (regra `recommended` nunca rodou aqui) | portão nasce vermelho | Etapa de baseline no PROMPT antes de ligar o CI: erro real trivial (≤ ~20 linhas) corrige-se nesta entrega; achado maior é neutralizado **no ponto** com `eslint-disable-next-line <regra>` + justificativa na linha e DT registrada — a regra continua ligada globalmente e o portão fica verde. Volume que torne isso inviável interrompe e devolve ao PLAN: o portão nunca entra desligado |
| R2 | `cds.recommended` muda em bump de `@sap/cds` (^10 flutuante) e o lint quebra no futuro | CI vermelho pós-update | Aceito e desejado: a config oficial acompanha o framework; `package-lock.json` trava o dia a dia e o bump é ato deliberado |
| R3 | Glob `srv/**` da camada `no-console` vs separador de caminho no Windows | guard inerte no dev Windows | ESLint normaliza paths em flat config; TC-QE-4a/4b provam no ambiente real das duas plataformas (CI ubuntu + dev Windows) |
| R4 | `>=20` no sidecar muda o Node do app `mav-ctx-mtx` no próximo deploy (buildpack resolve o mais novo disponível) | major de Node novo no sidecar | Mesma política que `mav-ctx-srv`/`-worker` já usam desde a F1 — o sidecar deixa de ser a exceção; deploy e observação são ato do operador (P6) |
| R5 | `cds.test` captura `console.*` (pitfall conhecido do repo) e a migração para `cds.log` muda o canal das mensagens em teste | suíte assertando em log quebraria | Nenhuma suíte do repo asserta em texto de log (verificado na baseline vigente); TC-F7-7c4 asserta em `code`, nunca em log |
| R6 | Escopo total abaixo do alvo de 300–700 linhas (§6 do PLAN_GUIDE: ~200–250) | overhead de entrega vs valor | Aceito e registrado: a decomposição vem da matriz do health-check (item A primeiro, pequeno de propósito, destrava a classe estática antes de [PLAN_CTX_GUARDRAILS_CUD](../PLAN_CTX_GUARDRAILS_CUD.md), [PLAN_CTX_RETENCAO_DADOS](../PLAN_CTX_RETENCAO_DADOS.md) e [PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md)); inflar com escopo vizinho violaria P2 |

---

## 7. Checklist

- [ ] Fix A1 — guarda **E** call site: `grep -n "token do assinante vazio (subdomain=" srv/lib/destinations.js` → 1 hit (a guarda) **e** `grep -c "TC-F7-7c4" test/lib/test-authz.js` → **1** (o discriminador; `7c3` continua com 1 hit, o teste pré-existente de `:355`); `grep -c "iss is not defined" test/lib/test-authz.js` → ≥1 (asserção anti-regressão)
- [ ] Logging: `grep -rn "console\." srv/ mtx/sidecar/ --include=*.js` → **0 hits**; `grep -n "cds.log('destinations')" srv/lib/destinations.js` → 1
- [ ] Lint — guarda **E** call sites: `grep -n "'no-console': 'error'" eslint.config.mjs` → 1 (guarda; o termo cru `no-console` também aparece no comentário) **e** `grep -n '"lint": "eslint' package.json` → 1 **e** `grep -n "npm run lint$" .github/workflows/ci.yml` → 1 (portão)
- [ ] `grep -c "\.\.\.cds\.recommended" eslint.config.mjs` → 1 (o literal `cds.recommended` aparece também no comentário-cabeçalho); `grep -rn "sentinel/" eslint.config.mjs` → 0 (P1 — cópia, não import)
- [ ] Engines: `grep -n '">=20"' package.json mtx/sidecar/package.json` → 1 hit em cada; `grep -c '\^24' mtx/sidecar/package.json` → 0
- [ ] `node --check` sem erro em `srv/lib/destinations.js`, `srv/service.js`, `test/lib/test-authz.js`, `test/lib/test-lint-guard.js`
- [ ] `npm run lint` → exit 0; mutação M-QE-1 aplicada → exit ≠ 0 com `no-undef` (e revertida)
- [ ] `npm test` → baseline vigente + 1 suíte nova, 0 FAIL, sem regressão vs baseline · `npm run lint:docs` → exit 0
- [ ] Docs: `grep -n "^### 2.4 Logging" docs/standards/cap-backend.md` → **1** (subseção de logging presente); `grep -n "npm run lint" docs/ONBOARDING.md` → 1 hit

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 1 | Fix do ramo token vazio + logger do módulo (§4.1) | `srv/lib/destinations.js` |
| 2 | TC-F7-7c4 — provar que falharia sem a etapa 1 (mutação M-QE-1 aplicada/revertida) (§4.7) | `test/lib/test-authz.js` |
| 3 | Migração das 2 chamadas do hook de Sources (§4.2) | `srv/service.js` |
| 4 | Config ESLint + dep + script; rodada de baseline `eslint .` (R1: corrigir trivial ou registrar DT) (§4.3–4.4) | `eslint.config.mjs`, `package.json` |
| 5 | Guard-do-guard com mutações M-QE-2/M-QE-3 (§4.8) | `test/lib/test-lint-guard.js` |
| 6 | 4º portão + cabeçalho-comentário (§4.5) | `.github/workflows/ci.yml` |
| 7 | Engines do sidecar (§4.6) | `mtx/sidecar/package.json` |
| 8 | Norma de logging + comando de lint na doc, na mesma janela (§4.9) | `docs/standards/cap-backend.md`, `docs/ONBOARDING.md` |
| 9 | Validação consolidada vs baseline: `npm run lint`, `npm test`, `npm run lint:docs` (§7) | — |

---

**§9 Frontend — não se aplica:** sem app UI5 — mudança de lib de service, tooling e CI; o elo 4 da cadeia (§5.2) apenas observa comportamento já existente do shell.
