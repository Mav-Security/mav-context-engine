# PROMPT — Qualidade estática: ESLint como portão do CI + correção do caminho de destinations

**Ref:** [PLAN_CTX_QUALIDADE_ESTATICA.md](PLAN_CTX_QUALIDADE_ESTATICA.md) (par na mesma pasta; fonte da verdade das decisões — este PROMPT executa, não re-decide); harness de suíte de referência `test/lib/test-authz.js:36-39` (função `check`, saída final e exit); config oficial CAP `node_modules/@sap/cds/eslint.config.mjs` (source lido em 2026-08-14 — ver Diretiva 7); contrato de suítes [../standards/testing.md](../../standards/testing.md); norma de backend [../standards/cap-backend.md](../../standards/cap-backend.md).
**Pré-requisito:** Nenhum.
**Resultado:** `listSourceCandidates` com token de assinante vazio responde 403 tipado `destination_listing_tenant_unresolved` (nunca `ReferenceError`), provado por TC-F7-7c4 que falha sem o fix. `npm run lint` existe, sai 0 na árvore atual e sai ≠0 nomeando `no-undef`/`no-console` quando mutado (provado por `test/lib/test-lint-guard.js`). O CI tem 4 portões, `grep -rn "console\." srv/ mtx/sidecar/ --include=*.js` → 0 hits e os `engines` da raiz e do sidecar dizem `>=20`.

Entrega **CRÍTICA** (toca a guarda de isolamento de tenant `assertTenantToken`): a seção `ATALHO DE VALIDAÇÃO PROFUNDA` ao final fica mantida e preenchida.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; referências estruturais: harness de suíte `test/lib/test-authz.js:36-39` (função `check` + contadores + exit), logger nomeado `srv/service.js:53` (`cds.log('main-service')`) e `srv/worker/index.js:26` (`cds.log('worker')`).
2. **Zero breaking changes** — Nenhum código de erro novo (P5 do PLAN): o ramo consertado lança exatamente o erro que o ramo vizinho já lança. Os 3 portões existentes do CI não mudam de semântica (P3); prefixos textuais `[destinations]`/`[sources]` das mensagens de log são mantidos.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em **2026-08-14**; o arquivo evolui.
4. **Validação de premissas externas** — Toda função, âncora `arquivo:linha`, arquivo novo e recurso citado tem a existência (ou ausência esperada) verificada na ETAPA 0 **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — O import da config oficial (`@sap/cds/eslint.config.mjs`) só é considerado provado após o smoke da ETAPA 4.3 (o arquivo importa `@eslint/js`, que chega ao repo junto com a devDependency `eslint` — antes do `npm install` o import falha, e isso é esperado).
7. **Contrato de retorno de lib externa** — dois contratos controlam fluxo nesta entrega, ambos lidos no source em 2026-08-14:
   - `node_modules/@sap/cds/eslint.config.mjs`: o default export é um **array com propriedades anexadas** — `export default Object.assign([ ...recommended, … ], { recommended, defaults, browser, tests, ignores })` — logo `import cds from '@sap/cds/eslint.config.mjs'` + `...cds.recommended` funciona. O bloco `defaults` dentro de `recommended` traz `rules: { 'no-unused-vars': 'warn', 'no-console': 'warn' }` — **`no-console` já nasce `warn` GLOBAL**, e é por isso que a config da ETAPA 4 desliga a regra em `scripts/`/`test/` (precedente da própria config oficial, que faz `{ files: ['bin/*.js'], rules: { 'no-console': 'off' } }` no export default). `no-undef: error` vem de `eslint.recommended` (primeiro item de `recommended`).
   - ESLint CLI: exit **1** = problemas de lint; exit **2** = erro fatal/de config. Toda asserção do guard-do-guard exige `status ≠ 0` **E** o nome da regra no stdout — exit ≠ 0 sozinho não distingue lint real de config quebrada. Conferir pós-install em `node_modules/eslint/README.md` ou `lib/cli.js` se houver dúvida.
8. **Contrato de suíte (0/42/FAIL)** — `scripts/run-all-tests.js` descobre `test/**/test-*.js` e executa cada arquivo como `node <arquivo>`; exit `0` = PASS, `42` = SKIP (só pré-condição de AMBIENTE, nunca defeito — e a suíte imprime a linha `SKIP: <motivo>`), qualquer outro = FAIL. O molde de saída do repo é o de `test/lib/test-authz.js` (final `OK — N caso(s), nenhum falhou.` e `process.exit`), não "N passed, M failed".
9. **Caminhos virtuais do ESLint via stdin** — `--stdin-filename` sempre com **forward slashes** (`srv/lib/__fixture__.js`), relativo ao root do repo: funciona idêntico no dev Windows e no CI ubuntu (risco R3 do PLAN).

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada** — validação runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador. Ambiente genuinamente indisponível (sem login/credencial/dados) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador — nunca "smoke pendente — checks listados"; o par não é arquivado com ela aberta.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

O ramo de token vazio de `assertTenantToken` (`srv/lib/destinations.js:329-332`) interpola `iss`, que é `const` de **outra** função — token vazio hoje vira `ReferenceError`/500 opaco em vez do 403 tipado. Esta entrega conserta o ramo, migra os 7 `console.*` remanescentes de `srv/` para `cds.log`, adota ESLint com a config oficial CAP como 4º portão do CI (a regra `no-undef` fecha a classe inteira do bug) e alinha `engines` do sidecar à raiz. Justificativas, alternativas rejeitadas e riscos: PLAN §§1, 3 e 6.

**Absorção de DT verificada na redação (2026-08-14): nenhuma DT ativa entra nesta entrega.** As DTs de guardas têm dono próprio ([PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md) — item C4 fecha `DT-CTX-SOURCE-UNIQUE-INERTE-01`; `DT-CTX-UPSERT-PACK-GUARD-01` e `DT-CTX-GUARD-BATCH-01` são da mesma família), i18n de backend tem PLAN próprio ([PLAN_CTX_I18N_BACKEND](../PLAN_CTX_I18N_BACKEND.md) — mensagem de **log** não é superfície de i18n; o contrato de erro fica intocado por P5), e `DT-CTX-CHECKDEST-RUNTIME-01` aguarda ato do operador (seção ⛔ da [PENDENTES](../../debt/DIVIDAS_PENDENTES.md)). A ETAPA 10 portanto **não fecha** DT existente — só registra as novas que a execução criar.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN redigido em 2026-08-11; PROMPT em 2026-08-14 (linhas re-medidas nesta data). Se a execução ocorrer **>7 dias** depois de 2026-08-14, re-validar todos os greps abaixo e abortar/atualizar em divergência.

### 0.1 Ancoragem no alvo — cada recurso citado por este PROMPT

Alvo do fix e migrações:

- [ ] `grep -n "const iss" srv/lib/destinations.js` → 1 hit, linha **226** (dentro de `resolveSourceDestination`, que começa em :216).
- [ ] `grep -n "async function assertTenantToken" srv/lib/destinations.js` → linha **321**.
- [ ] `grep -n "console\." srv/lib/destinations.js` → exatamente 5 hits: **:237, :241, :326, :330, :343**; o de :330 contém `iss=${iss}`.
- [ ] `grep -n "async function listSourceCandidates" srv/lib/destinations.js` → linha **370**.
- [ ] `grep -n "_setServiceToken\|_setListLookup" srv/lib/destinations.js` → definições em **:117** e **:124** + exports no rodapé.
- [ ] `grep -c "require('@sap/cds')" srv/lib/destinations.js` → **0** (o require do logger é novo) e `grep -c "cds.log('destinations')" srv/lib/destinations.js` → **0**.
- [ ] `grep -n "cds.log('main-service')" srv/service.js` → linha **53**; `grep -n "console\." srv/service.js` → exatamente 2 hits: **:473** (`console.log`) e **:475** (`console.warn`).
- [ ] `grep -n "this.on('listSourceCandidates'" srv/service.js` → linha **1679**; `grep -n "listSourceCandidates" srv/service.cds` → linha **302**.
- [ ] `grep -n "function destinationListingTenantUnresolved" srv/lib/errors.js` → linha **412**; o corpo usa `403`.

Testes e runner:

- [ ] `grep -n "TC-F7-7c" test/lib/test-authz.js` → `7c` em **:310**, `7c2` em **:329**, `7c3` em **:355**; `grep -c "TC-F7-7c4" test/lib/test-authz.js` → **0** (o caso é novo).
- [ ] `grep -n "tokenValido\s*=" test/lib/test-authz.js` → **:277**; `grep -n "restaurar = " test/lib/test-authz.js` → **:278**; `grep -n "isAvailable = " test/lib/test-authz.js` → **:281** (helpers que o TC-F7-7c4 reusa).
- [ ] `grep -n "SKIP_EXIT_CODE = 42" scripts/run-all-tests.js` → 1 hit; `grep -n "test-.*\\\\.js" scripts/run-all-tests.js` → padrão de descoberta `test-*.js` presente.
- [ ] `ls test/lib/test-lint-guard.js` → **não existe** (arquivo novo desta entrega).

Lint e tooling (ausências esperadas + source da config oficial):

- [ ] `ls eslint.config.mjs` → **não existe**; `grep -c '"eslint"' package.json` → **0**; `grep -c '"lint"' package.json` → **0**.
- [ ] `ls node_modules/@sap/cds/eslint.config.mjs` → existe; `grep -n "export const recommended" node_modules/@sap/cds/eslint.config.mjs` → 1 hit; `grep -n "'no-console': 'warn'" node_modules/@sap/cds/eslint.config.mjs` → 1 hit (a premissa da camada `off` da ETAPA 4 — se este grep divergir, o desenho da config muda: **PARAR**).
- [ ] `grep -rn "console\." mtx/sidecar --include=*.js` → **0 hits**; `grep -n "cds.log('lifecycle')" mtx/sidecar/server.js` → linha **16**.
- [ ] `grep -n '"node"' package.json mtx/sidecar/package.json` → raiz `">=20"`, sidecar `"^24"`.
- [ ] `grep -n "npm run lint:docs\|npm test\|cds compile" .github/workflows/ci.yml` → os 3 portões nos steps (:39-46); `grep -c "run: npm run lint$" .github/workflows/ci.yml` → **0**.
- [ ] `grep -n "mav-ctx-mtx" mta.yaml` → ≥1 hit (o sidecar é app CF deployado — justifica a camada `no-console` cobri-lo).

Docs:

- [ ] `grep -n "^### 2\." docs/standards/cap-backend.md` → 2.1 (:20), 2.2 (:24), 2.3 (:53) e **nenhum 2.4**; `grep -n "^## 11\.\|^## 12\." docs/standards/cap-backend.md` → :237 e :256.
- [ ] `grep -n "npm run lint:docs" docs/ONBOARDING.md` → 1 hit no bloco de comandos (§2, linhas ~17-18); `grep -c "ESLint com a config oficial" docs/ONBOARDING.md` → **0**.

### 0.2 Baseline da suíte e do repositório

- [ ] `npm test` → anotar na tabela de findings o sumário completo do runner (quais suítes PASS/SKIP e contagens) — este é o **baseline**; só regressões vs ele contam contra esta entrega.
- [ ] `git log --oneline -1` → anotar o HEAD em que a execução começa.

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado (o `npm test` de 0.2 apenas registra o estado pré-entrega).

---

## ETAPA 1 — Fix do ramo de token vazio + logger do módulo (Complexidade: Baixa)

**Arquivos:** `srv/lib/destinations.js`

Consertar o `ReferenceError` do ramo de token vazio e dar ao módulo o logger `cds.log` que as migrações desta etapa usam.

### 1.1 Logger do módulo

Adicionar junto ao bloco de requires do topo (após o require de `./errors`, hoje `:53-56`):

```javascript
const cds = require('@sap/cds');
const LOG = cds.log('destinations');
```

### 1.2 Ramo de token vazio — `subdomain`, nunca `iss` (fix A1)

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

### 1.3 Migrações mecânicas no mesmo arquivo

Trocar `console.warn` → `LOG.warn` **com a mensagem inalterada** nos 4 sites restantes: `:237`, `:241`, `:326` e `:343-345` (este último é multi-linha — a chamada inteira vira `LOG.warn(...)`).

### Validação da Etapa 1

**Estática:**

- [ ] `grep -c "console\." srv/lib/destinations.js` → **0**
- [ ] `grep -n "cds.log('destinations')" srv/lib/destinations.js` → 1 hit no topo
- [ ] `grep -n "token do assinante vazio (subdomain=" srv/lib/destinations.js` → 1 hit
- [ ] `grep -c "LOG.warn" srv/lib/destinations.js` → **5**
- [ ] `node --check srv/lib/destinations.js` → sem erro

**Runtime:**

- [ ] Comando: `node test/lib/test-authz.js`
  Output esperado: mesma contagem do baseline da ETAPA 0.2 (`OK — <N> caso(s), nenhum falhou.`), exit 0 — os ramos vizinhos TC-F7-7c/7c2/7c3 não regridem.

**Após concluir:** documentar findings.

---

## ETAPA 2 — TC-F7-7c4: teste discriminador do fix + mutação M-QE-1 (Complexidade: Média)

**Arquivos:** `test/lib/test-authz.js`

O sufixo é **`7c4`** (os IDs `7c`, `7c2` e `7c3` já estão ocupados — ETAPA 0). Inserir o caso novo **imediatamente após o fechamento do bloco `TC-F7-7c3`** (hoje `:355-366`), mantendo o bloco 7c contíguo:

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

Prova por mutação (reverter após, hash conferido — nunca via git checkout):

| # | Mutação | Caso que TEM de falhar |
|---|---|---|
| M-QE-1 | Em `srv/lib/destinations.js`, trocar `subdomain=${subdomain}` de volta por `iss=${iss}` na mensagem do ramo vazio | TC-F7-7c4 |

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "TC-F7-7c4" test/lib/test-authz.js` → **1**; `grep -c "TC-F7-7c3" test/lib/test-authz.js` → **1** (o pré-existente segue único)
- [ ] `grep -c "iss is not defined" test/lib/test-authz.js` → **1** (asserção anti-regressão)
- [ ] `node --check test/lib/test-authz.js` → sem erro

**Runtime:**

- [ ] Comando: `node test/lib/test-authz.js` → `OK — <N+1> caso(s), nenhum falhou.` (baseline + 1), exit 0
- [ ] Mutação M-QE-1: anotar `git hash-object srv/lib/destinations.js` (H0) → aplicar a mutação → `node test/lib/test-authz.js` → exit 1, `FAIL` nomeando `TC-F7-7c4` → reverter → `git hash-object` devolve H0 → re-rodar → exit 0

**Após concluir:** documentar findings.

---

## ETAPA 3 — Migração das 2 chamadas do hook de `Sources` (Complexidade: Trivial)

**Arquivos:** `srv/service.js`

```javascript
// ANTES (srv/service.js:473 e :475)
        console.log(`[sources] fonte ${fonte.ID} criada habilitada — SCAN imediato enfileirado`);
        console.warn(`[sources] não deu para agendar o SCAN imediato da fonte ${fonte.ID}: ${e.message} — o recovery alcança em até um tick`);
// DEPOIS (LOG já existe em :53 — cds.log('main-service'))
        LOG.info(`[sources] fonte ${fonte.ID} criada habilitada — SCAN imediato enfileirado`);
        LOG.warn(`[sources] não deu para agendar o SCAN imediato da fonte ${fonte.ID}: ${e.message} — o recovery alcança em até um tick`);
```

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "console\." srv/service.js` → **0**
- [ ] `grep -n "SCAN imediato enfileirado" srv/service.js` → 1 hit, linha começando com `LOG.info`
- [ ] `node --check srv/service.js` → sem erro

**Runtime:** n/a (only static) — troca mecânica de chamada usando logger já declarado em `srv/service.js:53`; nenhuma suíte asserta texto de log (PLAN R5) e o load do módulo é exercitado pela suíte completa na ETAPA 9.

**Após concluir:** documentar findings.

---

## ETAPA 4 — Config ESLint + devDependency + script + baseline R1 (Complexidade: Média)

**Arquivos:** `eslint.config.mjs` (**novo**, raiz), `package.json`, `package-lock.json` (via npm)

### 4.1 `package.json`

- Em `devDependencies`, adicionar `"eslint": "^10"` (ordem alfabética: após `"@sap/cds-dk"`). **Corrigido na execução (finding F1):** o `^9` redigido aqui é irreconciliável — `@sap/cds@10.0.5` traz `@eslint/js@10.0.1` como peer, que exige `eslint@^10`; `^9` só instalaria com `--legacy-peer-deps` e derrubaria o `npm ci` do CI.
- Em `scripts`, adicionar `"lint": "eslint ."` imediatamente **antes** de `"lint:docs"`.

### 4.2 Instalar

`npm install` — atualiza `package-lock.json` (o CI usa `npm ci`; o lock atualizado faz parte da entrega).

### 4.3 Smoke do import da config oficial (Diretiva 6)

```bash
node -e "import('@sap/cds/eslint.config.mjs').then(m => console.log(Array.isArray(m.default), Array.isArray(m.default.recommended)))"
```

Output esperado: `true true`. Qualquer outra coisa = contrato divergente → **PARAR** (§10.2).

### 4.4 Criar `eslint.config.mjs` na raiz

Conteúdo completo (cópia adaptada — P1: `grep -rn "sentinel/" eslint.config.mjs` → 0):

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
  // (invariante 11: nenhum disable preventivo). mtx/sidecar/** entra junto: é
  // runtime em CF (app `mav-ctx-mtx` do mta.yaml) e a extensão é gratuita —
  // 0 hits de console.* hoje e já usa cds.log (mtx/sidecar/server.js).
  {
    files: ['srv/**/*.js', 'mtx/sidecar/**/*.js'],
    rules: { 'no-console': 'error' },
  },
  // Em scripts/ e test/ o console É o canal de saída do contrato 0/42/FAIL
  // (docs/standards/testing.md) — e o bloco `defaults` da config oficial traz
  // no-console em 'warn' GLOBAL, que encheria o portão de ruído fora de
  // runtime. Desligar aqui segue o precedente da própria config oficial, que
  // faz o mesmo para os bin/*.js dela.
  {
    files: ['scripts/**/*.js', 'test/**/*.js'],
    rules: { 'no-console': 'off' },
  },
];
```

### 4.5 Baseline da árvore (risco R1 do PLAN — decidir no ponto, sem reabrir o PLAN)

Rodar `npm run lint` e tratar o resultado assim:

- **Exit 0:** seguir adiante (warnings não falham o portão; se houver, anotar a contagem como finding Info).
- **Erros triviais além do `iss`** (typo, unused óbvio, ≤ ~20 linhas de diff no total): corrigir nesta etapa e listar cada correção na tabela de findings.
- **Achado maior** (corrigir re-decidiria desenho): neutralizar **no ponto** com `// eslint-disable-next-line <regra> -- <justificativa>` e registrar DT correspondente na tabela — a regra continua ligada globalmente e o portão fica verde.
- **Volume que torne o caso a caso inviável:** **PARAR** e devolver ao PLAN (§10.2, falha não trivial) — o portão nunca entra desligado.

Nota: o erro `no-undef` do `iss` **não deve aparecer** — a ETAPA 1 já o consertou; se aparecer, a ETAPA 1 regrediu.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -n "'no-console': 'error'" eslint.config.mjs` → **1** hit; `grep -c "'no-console': 'off'" eslint.config.mjs` → **1**
- [ ] `grep -c "\.\.\.cds\.recommended" eslint.config.mjs` → **1**; `grep -rn "sentinel/" eslint.config.mjs` → **0**
- [ ] `grep -n '"lint": "eslint' package.json` → 1 hit; `grep -n '"eslint": "\^10"' package.json` → 1 hit (**corrigido de `^9` na execução — finding F1**)
- [ ] `git diff --name-only` inclui `package-lock.json`

**Runtime:**

- [ ] Comando: `npm run lint`
  Output esperado: exit **0** na árvore atual (após o tratamento de 4.5), sem nenhum erro; anotar na tabela de findings o resultado verbatim da primeira rodada (quantos erros/warnings a baseline revelou).

**Após concluir:** documentar findings (obrigatório aqui: o resultado da baseline R1).

---

## ETAPA 5 — Guard-do-guard: `test/lib/test-lint-guard.js` + mutações (Complexidade: Média)

**Arquivos:** `test/lib/test-lint-guard.js` (**novo**)

Suíte `node` puro no contrato 0/42/FAIL (Diretiva 8), harness no molde de `test/lib/test-authz.js:36-39`. Nenhum fixture é gravado em `srv/` — os inputs mutados entram por **stdin** com caminho virtual (Diretiva 9). Conteúdo completo:

```javascript
#!/usr/bin/env node
'use strict';

// TC-QE-3/4/6 — guard-do-guard do lint (PROMPT_CTX_QUALIDADE_ESTATICA).
//
// Prova por mutação que o portão `npm run lint` NÃO é vácuo: um `no-undef`
// plantado (a classe do bug do `iss`) e um `console.*` plantado em srv/ têm de
// derrubar o ESLint — e o MESMO console em scripts//test/ não pode acusar,
// senão o lint viraria ruído no canal de saída do contrato 0/42/FAIL.
// Fixtures via --stdin/--stdin-filename: caminho VIRTUAL com forward slashes;
// nada é gravado na árvore. Exit 1 do ESLint = lint; exit 2 = config quebrada
// — por isso toda asserção exige status != 0 E o NOME da regra no stdout.

const { spawnSync } = require('node:child_process');
const path = require('node:path');
const assert = require('node:assert');

const ROOT = path.resolve(__dirname, '../..');

// SKIP de AMBIENTE (nunca defeito): sem a devDependency instalada não há o que
// provar — contrato do runner (scripts/run-all-tests.js): exit 42 + linha SKIP.
let eslintBin;
try {
  eslintBin = require.resolve('eslint/bin/eslint.js', { paths: [ROOT] });
} catch {
  console.log('SKIP: eslint não instalado (npm install)');
  process.exit(42);
}

let failures = 0;
let passed = 0;
async function check(name, fn) {
  try { await fn(); passed++; console.log(`  ok  ${name}`); }
  catch (e) { failures++; console.log(`FAIL  ${name}: ${e.message}`); }
}

function lintStdin(input, virtualFilename) {
  return spawnSync(process.execPath, [eslintBin, '--stdin', '--stdin-filename', virtualFilename, '--no-color'],
    { cwd: ROOT, input, encoding: 'utf8' });
}

(async () => {
  await check('TC-QE-3: no-undef plantado em srv/** derruba o lint (classe do bug do iss)', async () => {
    const r = lintStdin(`'use strict';\n(function () { return iss; })();\n`, 'srv/lib/__fixture__.js');
    assert.notStrictEqual(r.status, 0, `esperava exit != 0, veio ${r.status}\n${r.stdout}`);
    assert.ok(/no-undef/.test(r.stdout), `saída não nomeia no-undef:\n${r.stdout}\n${r.stderr}`);
  });

  await check('TC-QE-4a: console.log plantado em srv/** é ERRO no-console', async () => {
    const r = lintStdin(`'use strict';\nconsole.log('x');\n`, 'srv/lib/__fixture__.js');
    assert.notStrictEqual(r.status, 0, `esperava exit != 0, veio ${r.status}\n${r.stdout}`);
    assert.ok(/no-console/.test(r.stdout), `saída não nomeia no-console:\n${r.stdout}\n${r.stderr}`);
  });

  await check('TC-QE-4b: o MESMO console em scripts/ e test/ NÃO acusa (nem warning)', async () => {
    for (const virtual of ['scripts/__fixture__.js', 'test/lib/__fixture__.js']) {
      const r = lintStdin(`'use strict';\nconsole.log('x');\n`, virtual);
      assert.strictEqual(r.status, 0, `${virtual}: esperava exit 0, veio ${r.status}\n${r.stdout}`);
      assert.ok(!/no-console/.test(r.stdout), `${virtual}: no-console vazou (a camada off não pegou):\n${r.stdout}`);
    }
  });

  await check('TC-QE-6: a árvore atual passa limpa (npm run lint espelhado)', async () => {
    const r = spawnSync(process.execPath, [eslintBin, '.'], { cwd: ROOT, encoding: 'utf8' });
    assert.strictEqual(r.status, 0, `eslint . saiu ${r.status}:\n${r.stdout}\n${r.stderr}`);
  });

  console.log(failures === 0 ? `\nOK — ${passed} caso(s), nenhum falhou.\n` : `\n${failures} caso(s) falharam.\n`);
  process.exit(failures === 0 ? 0 : 1);
})().catch((e) => { console.log(`ERRO FATAL: ${e.stack || e.message}`); process.exit(1); });
```

Prova por mutação (cada uma aplicada e revertida por **edição**, hash conferido com `git hash-object` antes/depois — nunca `git checkout`):

| # | Mutação (reverter após cada) | Caso/comando que TEM de falhar |
|---|---|---|
| M-QE-2 | Remover o bloco `{ files: ['srv/**/*.js', …], rules: { 'no-console': 'error' } }` de `eslint.config.mjs` | TC-QE-4a (via `node test/lib/test-lint-guard.js`) |
| M-QE-3 | Remover a linha `...cds.recommended,` de `eslint.config.mjs` | TC-QE-3 |
| M-QE-1-lint | Em `srv/lib/destinations.js`, trocar `subdomain=${subdomain}` por `iss=${iss}` na mensagem do ramo vazio | `npx eslint srv/lib/destinations.js` → exit ≠ 0 nomeando `no-undef` (a dupla guarda do PLAN §5.1: teste **e** lint pegam a mesma regressão) |

### Validação da Etapa 5

**Estática:**

- [ ] `grep -c "await check('TC-QE-" test/lib/test-lint-guard.js` → **4** (3/4a/4b/6). O grep cru `TC-QE-` devolve **5**: o cabeçalho do arquivo cita `TC-QE-3/4/6` (finding F5)
- [ ] `grep -n "process.exit(42)" test/lib/test-lint-guard.js` → 1 hit precedido da linha `SKIP:`
- [ ] `node --check test/lib/test-lint-guard.js` → sem erro

**Runtime:**

- [ ] Comando: `node test/lib/test-lint-guard.js` → `OK — 4 caso(s), nenhum falhou.`, exit 0
- [ ] M-QE-2 aplicada → suíte sai exit 1 com `FAIL` em TC-QE-4a → revertida (hash igual) → suíte verde
- [ ] M-QE-3 aplicada → suíte sai exit 1 com `FAIL` em TC-QE-3 → revertida (hash igual) → suíte verde
- [ ] M-QE-1-lint aplicada → `npx eslint srv/lib/destinations.js` → exit ≠ 0, stdout nomeia `no-undef` → revertida (hash igual) → `npm run lint` exit 0

**Após concluir:** documentar findings.

---

## ETAPA 6 — 4º portão no CI (Complexidade: Trivial)

**Arquivos:** `.github/workflows/ci.yml`

### 6.1 Passo novo

Inserir **entre** os steps `Lint de documentação (links + INDEX gerado)` e `Testes` (P3 — falha barata primeiro; nenhum passo existente muda):

```yaml
      - name: Lint estático (ESLint, config oficial CAP)
        run: npm run lint
```

### 6.2 Cabeçalho-comentário renumerado (hoje :3-7)

```yaml
# ANTES
# Roda em todo push e pull request. Portões, na ordem:
#   1. npm run lint:docs    → links relativos válidos (scripts/lint-doc-links.js)
#                             + docs/INDEX.md em dia (scripts/gen-index.js --check)
#   2. npm test             → suíte agregada (scripts/run-all-tests.js)
#   3. npx cds compile srv  → o modelo CDS compila; erro de modelo quebra o build
# DEPOIS
# Roda em todo push e pull request. Portões, na ordem:
#   1. npm run lint:docs    → links relativos válidos (scripts/lint-doc-links.js)
#                             + docs/INDEX.md em dia (scripts/gen-index.js --check)
#   2. npm run lint         → ESLint, config oficial CAP (eslint.config.mjs)
#   3. npm test             → suíte agregada (scripts/run-all-tests.js)
#   4. npx cds compile srv  → o modelo CDS compila; erro de modelo quebra o build
```

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c "run: npm run lint$" .github/workflows/ci.yml` → **1**
- [ ] `grep -n "npm run lint" .github/workflows/ci.yml` → o passo novo aparece DEPOIS de `lint:docs` e ANTES de `run: npm test`
- [ ] `grep -c "4. npx cds compile" .github/workflows/ci.yml` → **1** (cabeçalho renumerado)

**Runtime:** n/a (only static) — o job só executa no runner do GitHub quando o operador levar a mudança (P6); o comando que o passo invoca (`npm run lint`) é provado nas ETAPAs 4/5 e re-provado na ETAPA 9.

**Após concluir:** documentar findings.

---

## ETAPA 7 — Engines do sidecar alinhados à raiz (Complexidade: Trivial)

**Arquivos:** `mtx/sidecar/package.json`

```jsonc
// ANTES (:12-14)
  "engines": {
    "node": "^24"
  },
// DEPOIS
  "engines": {
    "node": ">=20"
  },
```

### Validação da Etapa 7

**Estática:**

- [ ] `grep -n '">=20"' package.json mtx/sidecar/package.json` → 1 hit em **cada** arquivo
- [ ] `grep -c '\^24' mtx/sidecar/package.json` → **0**

**Runtime:** n/a (only static) — metadado de buildpack; o efeito só se observa em deploy CF, que é ato do operador (P6/R4 do PLAN — mesma política que `mav-ctx-srv`/`-worker` já usam).

**Após concluir:** documentar findings.

---

## ETAPA 8 — Norma de logging + comando de lint nas docs (Complexidade: Baixa)

**Arquivos:** `docs/standards/cap-backend.md`, `docs/ONBOARDING.md`

### 8.1 `docs/standards/cap-backend.md`

1. Nova subseção com título **literal** `### 2.4 Logging`, inserida após o fim da §2.3 (antes de `## 3.`), com 3-6 linhas cobrindo: `cds.log('<módulo>')` obrigatório em `srv/` e `mtx/sidecar/` (padrão existente em `srv/service.js`, `srv/worker/index.js`), prefixo textual `[modulo]` mantido nas mensagens; `console.*` nesses diretórios é **erro de lint** (`no-console` em `eslint.config.mjs`); exceção só com `eslint-disable-next-line no-console` + justificativa na linha (allowlist nasce vazia); `scripts/` e `test/` ficam fora — lá o console é o canal do contrato 0/42/FAIL ([testing.md](../../standards/testing.md) — usar o link relativo correto a partir de `docs/standards/`).
2. Tabela de anti-padrões (§11): **1 linha nova** no formato das existentes — anti-padrão: `console.*` em código de runtime (`srv/`, `mtx/sidecar/`); correção: `cds.log('<módulo>')` — regra `no-console` do lint (§2.4).
3. Checklist de conformidade (§12): **1 item novo** — `npm run lint` verde (sem `console.*` em runtime, sem identificador fora de escopo).

### 8.2 `docs/ONBOARDING.md`

No bloco de comandos do §2 (entre a linha do `npm test` e a do `npm run lint:docs`), adicionar:

```markdown
- `npm run lint` — ESLint com a config oficial CAP (`eslint.config.mjs`); `console.*` em `srv/`/`mtx/sidecar/` e identificador fora de escopo são erro.
```

### Validação da Etapa 8

**Estática:**

- [ ] `grep -n "^### 2.4 Logging" docs/standards/cap-backend.md` → **1** hit
- [ ] `grep -c "no-console" docs/standards/cap-backend.md` → **≥2** (§2.4 + §11)
- [ ] `grep -c "npm run lint" docs/standards/cap-backend.md` → **≥1** (item do §12)
- [ ] `grep -c "ESLint com a config oficial" docs/ONBOARDING.md` → **1**

**Runtime:** n/a (only static) — documentação; nenhum caminho de código. (`npm run lint:docs` roda na ETAPA 9 e valida links/INDEX.)

**Após concluir:** documentar findings.

---

## ETAPA 9 — Validação consolidada (Complexidade: Baixa)

**Arquivos:** somente execução.

Comparar contra o baseline registrado na ETAPA 0.2 — só contam regressões introduzidas aqui. Rodar os 4 portões na ordem do CI novo:

**Runtime (obrigatória):**

- [ ] `npm run lint:docs` → exit 0
- [ ] `npm run lint` → exit 0
- [ ] `npm test` → baseline da ETAPA 0.2 **+ 1 suíte nova** (`test/lib/test-lint-guard.js` PASS; em ambiente sem eslint instalado ela apareceria como SKIP — aqui tem de ser PASS), **0 FAIL**; anotar contagens na tabela de findings
- [ ] `npx cds compile srv` → sem erro (nenhum `.cds` foi tocado; é o portão 4 do CI espelhado)
- [ ] `node --check` sem erro nos 4 JS tocados: `srv/lib/destinations.js`, `srv/service.js`, `test/lib/test-authz.js`, `test/lib/test-lint-guard.js`
- [ ] Comando impossível no ambiente do executor → `DT-VALIDATION-RUNTIME-PENDING-<NN>` (comando + output esperado + bloqueador de arquivamento)

**Após concluir:** documentar findings.

---

## ETAPA 10 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/INDEX.md` (gerado), este PROMPT + PLAN associado.

Última etapa, sempre. **Operações git (commit/branch/push/PR/merge) NUNCA são etapa** — são exclusivas do operador humano; o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 10.1 Dívidas resolvidas/descartadas por este PROMPT

Nenhuma DT ativa pertence a esta entrega (ver Contexto — verificação de 2026-08-14). Se nenhuma foi fechada na execução, registrar apenas o **marco de execução** em `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` (seção dedicada a este PROMPT: sumário de 1-2 linhas + contagens de teste + dívidas criadas).

### 10.2 Dívidas novas residuais criadas por este PROMPT

Para cada DT aberta durante a execução (candidatas típicas: achado maior da baseline R1 da ETAPA 4.5 neutralizado com disable pontual; `DT-VALIDATION-RUNTIME-PENDING-<NN>` se algum comando não pôde rodar):

- [ ] Adicionar em `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, em seção dedicada, com: PROMPT de origem, arquivo afetado, gatilho para reabrir, prioridade.
- [ ] Adicionar a linha correspondente em `docs/debt/DIVIDAS_PENDENTES.md`, na faixa de severidade correta — DT nasce nos dois registries no mesmo ato.

### 10.3 Fecho do PLAN e arquivamento do par (somente com as 3 portas do DoD atravessadas — checklist verde, suíte verde, runtime executado sem `DT-VALIDATION-RUNTIME-PENDING` ativa — e registries sincronizados)

- [ ] No PLAN: atualizar `**Status:** Planejado` → `**Status:** Executado` e acrescentar a **nota de fecho** retroativa (o que a execução revelou — resultado da baseline R1, contagens, findings relevantes).
- [ ] Mover PROMPT **e** PLAN de `docs/work/` para `docs/work/done/`:

  ```bash
  mv docs/work/PROMPT_CTX_QUALIDADE_ESTATICA.md docs/work/done/
  mv docs/work/PLAN_CTX_QUALIDADE_ESTATICA.md   docs/work/done/
  ```

- [ ] **Reapontar os links relativos DO PRÓPRIO PAR movido:** o PLAN referencia irmãos que continuam em `docs/work/` — `PLAN_CTX_GUARDRAILS_CUD.md`, `PLAN_CTX_RETENCAO_DADOS.md`, `PLAN_CTX_GUARDS_COBERTURA.md` (em P2 e R6) — e este PROMPT referencia os mesmos + `PLAN_CTX_I18N_BACKEND.md` + `../debt/DIVIDAS_PENDENTES.md`; de dentro de `done/`, cada um vira `../<arquivo>.md` (e `../../debt/...`). Ajustar também `**Ref:**` e links de `../standards/` deste PROMPT (viram `../../standards/`).
- [ ] Atualizar links cruzados de terceiros: `grep -rln "work/PROMPT_CTX_QUALIDADE_ESTATICA\|work/PLAN_CTX_QUALIDADE_ESTATICA" docs/ srv/ test/ | grep -v "/done/"` — para cada hit, trocar o caminho antigo por `docs/work/done/<arquivo>.md`.
- [ ] `npm run gen:index` (o INDEX gerado reflete a saída do par de `work/`) e `npm run lint:docs` → exit 0 (prova que nenhum link quebrou na mudança).
- [ ] DoD parcial? **NÃO mover** — nota no cabeçalho: `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`

### Validação da Etapa 10

- [ ] Para cada DT nova: `grep -c "DT-<ID>" docs/debt/DIVIDAS_PENDENTES.md` → 1 **e** `grep -c "DT-<ID>" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥1
- [ ] `grep -c "PROMPT_CTX_QUALIDADE_ESTATICA" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥1 (marco registrado)
- [ ] `ls docs/work/PROMPT_CTX_QUALIDADE_ESTATICA.md` → não existe; `ls docs/work/done/PROMPT_CTX_QUALIDADE_ESTATICA.md docs/work/done/PLAN_CTX_QUALIDADE_ESTATICA.md` → presentes
- [ ] `grep -n "Status:" docs/work/done/PLAN_CTX_QUALIDADE_ESTATICA.md` → `Executado`
- [ ] `npm run lint:docs` → exit 0 (nenhum link quebrado após o reaponte)

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas + baseline (bloqueador) | Baixa | somente leitura |
| 1 | Fix A1 (ramo token vazio) + logger `cds.log('destinations')` | Baixa | `srv/lib/destinations.js` |
| 2 | TC-F7-7c4 discriminador + mutação M-QE-1 | Média | `test/lib/test-authz.js` |
| 3 | Migração dos 2 `console.*` do hook de `Sources` | Trivial | `srv/service.js` |
| 4 | Config ESLint + devDep + script + baseline R1 | Média | `eslint.config.mjs`, `package.json` |
| 5 | Guard-do-guard + mutações M-QE-2/3 e M-QE-1-lint | Média | `test/lib/test-lint-guard.js` |
| 6 | 4º portão no CI + cabeçalho renumerado | Trivial | `.github/workflows/ci.yml` |
| 7 | Engines do sidecar `^24` → `>=20` | Trivial | `mtx/sidecar/package.json` |
| 8 | Norma §2.4 Logging + anti-padrão §11 + checklist §12 + ONBOARDING | Baixa | `docs/standards/cap-backend.md`, `docs/ONBOARDING.md` |
| 9 | Validação consolidada (4 portões espelhados + `node --check`) | Baixa | somente execução |
| 10 | Sync de registries + fecho do PLAN + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10. As etapas 6, 7 e 8 são independentes entre si (mas todas dependem da 4 para o vocabulário do lint existir); a 2 depende da 1; a 5 depende da 4.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 4 | Média | **`eslint@^9` do PROMPT é irreconciliável com a árvore.** `npm install` falhou com ERESOLVE: `@sap/cds@10.0.5` declara `peer @eslint/js@"^9 \|\| ^10"` e o lock já resolveu `@eslint/js@10.0.1`, que por sua vez exige `peerOptional eslint@"^10.0.0"` | `^9` só instalaria com `--legacy-peer-deps`/`--force` — e o CI roda `npm ci` puro, então o 4º portão nasceria quebrando o build | Trocado para `"eslint": "^10"` (instalou `eslint@10.8.1`, exit 0, sem flags). É o caminho conservador do §10.3 e reforça o critério do PLAN §3.1 ("a config acompanha o framework"): o linter passa a ser da mesma major que `@sap/cds` já resolve. PROMPT §4.1 e validação atualizados |
| F2 | 4 | Baixa | **Baseline R1 revelou 4 erros `no-useless-assignment`** (regra nova da `recommended`, nunca rodou aqui): `srv/lib/extract/exporter.js:491` (`corpusBytes`), `srv/lib/extract/janitor.js:95` e `srv/lib/notify/digest.js:386` (`payload`), `srv/lib/notify/renderer.js:149` (`n`) | Portão nasceria vermelho | **Nenhum é bug** — verificado lendo cada sítio: os 3 `payload`/`n` são `let x = {}` seguido de try/catch que atribui **nos dois ramos**; em `exporter.js` o `catch` relança (`:579`), então a leitura de `:603` só é alcançável após a atribuição de `:572`. Corrigidos removendo o inicializador morto (diff de 4 linhas, dentro do limite trivial do §4.5); 1 comentário em `exporter.js` explica a assimetria com o `xlsxBytes = 0` vizinho (que precisa do 0 por causa do `+=`). Suítes `test-extract` (15), `test-extraction-pipeline` (25) e `test-notify-pipeline` verdes após a mudança |
| F4 | 5 | **Alta** | **O guard-do-guard nasceu inerte: SKIP falso.** `require.resolve('eslint/bin/eslint.js')` — prescrito no §4.8 do PROMPT — falha com `ERR_PACKAGE_PATH_NOT_EXPORTED` **mesmo com o eslint instalado**: o `exports` do `eslint@10` publica só `.`, `./config`, `./package.json`, `./rules` e `./universal`. A primeira execução saiu **42 (SKIP)** com os 4 casos não exercitados | Grave se não pego: a suíte apareceria como SKIP no CI (o runner não derruba build por SKIP), o portão de lint ficaria **sem prova nenhuma** e a regressão do `iss` passaria pelas duas guardas — exatamente o padrão "guarda inerte" que este PROMPT existe para impedir | Resolução do bin passa a vir do **manifesto do próprio pacote**: `require.resolve('eslint/package.json')` (subpath exportado) → `require(pkg).bin.eslint` → `path.resolve(dirname, binRel)` + `fs.existsSync`. Motivo documentado em comentário no arquivo. Conferido que o SKIP legítimo continua funcionando (pacote inexistente → `MODULE_NOT_FOUND` → exit 42) |
| F5 | 5 | Info | `grep -c "TC-QE-"` devolve **5**, não 4: o cabeçalho do arquivo cita `TC-QE-3/4/6` | Critério de validação do PROMPT não discriminaria um caso removido | Critério trocado por `grep -c "await check('TC-QE-"` → 4 (mesma classe da nota do PLAN §7 sobre `no-console` aparecer em comentário) |
| F6 | 5 | **Alta** | **O guard-do-guard nasceu fraco: TC-QE-4a só provava `console.log` em `srv/lib/`.** Revisão adversarial (2026-08-14, 20 agentes / 16 alegações / 3 sobreviventes) mediu duas regressões silenciosas que ele deixava passar: (a) afrouxar a regra para `['error', { allow: ['warn','error'] }]` — a forma canônica de suavizar `no-console` — devolveria a legalidade dos **5 `console.warn` que esta entrega removeu de `destinations.js`**; (b) estreitar o glob para `srv/lib/**` (ou remover `mtx/sidecar/**`) deixaria `srv/service.js` e o sidecar inteiro fora da regra, com `no-console` caindo para o `warn` GLOBAL do bloco `defaults` do `cds.recommended` | Em ambos os casos `npm run lint` continua **exit 0** e a suíte continua verde: a meia-regra sumiria sem nenhum sinal, e o portão viraria teatro | TC-QE-4a reescrito como varredura **método × caminho** (6 métodos × 3 caminhos = 18 combinações), assertando a string `error Unexpected console statement` — não só o nome da regra —, o que também pega a degradação `error→warning`. Provado discriminador por 2 mutações novas: **M-QE-4** (allow warn/error) → `FAIL … console.warn: esperava exit != 0, veio 0` **com `npm run lint` saindo 0**; **M-QE-5** (glob estreitado) → `FAIL … srv/__fixture__.js console.log`. Revert por hash conferido nas duas |
| F7 | 7 | Média | **ETAPA 7 estava pela metade: `mtx/sidecar/package-lock.json:18` seguia com `"node": "^24"`** após o `package.json` ir para `>=20` — duas declarações contraditórias da mesma política (o achado foi levantado pela revisão e **refutado** por um cético; conferi na fonte e a refutação estava errada — o arquivo existe e continha `^24`) | Não quebra build (`npm ci --dry-run` no sidecar sai 0; o buildpack CF lê o `package.json`), mas é drift garantido: o próximo `npm install` no sidecar reescreveria o lock e o diff apareceria fora de contexto | Corrigido cirurgicamente no `packages[""].engines` do lock (1 linha, sem re-resolver as 104 dependências). `grep '"node"'` devolve `>=20` nos **dois** arquivos |
| F8 | 5 | Info | **`eslint@10` exige `node ^20.19 \|\| ^22.13 \|\| >=24`, enquanto o repo declara `>=20`** | Teórico no CI (o `setup-node` com `>=20` resolve para a mais nova disponível, hoje 24.x) e no dev (Node 24.14.1 em uso); só morderia quem fixasse Node 20.0–20.18 | Não alterado — apertar `engines` da raiz mudaria a política de Node do CI e dos 4 módulos CF como efeito colateral de um PLAN de lint (mesma razão pela qual o PLAN §3.4 rejeitou pinar `^24`). Registrado para quem um dia revisar a política |
| F9 | 10 | Baixa | **O critério de link cruzado do §10.3 é estreito demais.** Ele grepa `work/PROMPT_<NOME>\|work/PLAN_<NOME>`, mas PLANs irmãos referenciam o par pelo **nome puro** (link de irmão na mesma pasta): `docs/work/PLAN_CTX_GUARDRAILS_CUD.md:5` apontava para `PLAN_CTX_QUALIDADE_ESTATICA.md` e o grep prescrito devolveu **0 hits** | O par foi movido com um link de terceiro quebrado; só o `lint:docs` pegou (`FAIL — 1 link quebrado`), depois do `mv` | Link corrigido para `done/PLAN_CTX_QUALIDADE_ESTATICA.md` (e a nota atualizada para registrar que o portão já está no CI). **Critério que deveria estar no template:** `grep -rn "PLAN_<NOME>\|PROMPT_<NOME>" docs/ srv/ test/ \| grep -v "/done/"` — sem o prefixo `work/`. Na prática, rodar `lint:docs` **depois** do `mv` já é a rede definitiva |
| F3 | 4 | Info | **6 warnings `no-unused-vars` remanescentes** (não bloqueiam o portão — `eslint .` sai 0): `scripts/gen-index.js:193`, `scripts/lint-doc-links.js:150`, `srv/lib/extract/exporter.js:452` (`now`), `srv/service.js:33` (`connectorNotAvailable`) e `:112`, `test/lib/test-pack-sync.js:165` | Ruído visível, zero efeito funcional | Deixados como estão — a severidade `warn` é calibração da **própria config oficial CAP** (`defaults.rules`), e mexer neles ampliaria o escopo da etapa. Dois merecem nota: `connectorNotAvailable` é import morto em `srv/service.js` (o erro É usado, mas em `srv/connectors/check.js:260`), e `now` (`exporter.js:452`) é variável morta — o arquivo usa `iso(Date.now())` inline em `:588`/`:674`. Nenhum é defeito; nenhum vira DT (limpeza cabe em qualquer passada futura, sem gatilho) |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-CTX-DESTLIST-TOKEN-SPLIT-01 | 9 (revisão adversarial) | **A guarda de tenant de `listSourceCandidates` não vincula o token que a listagem usa.** `assertTenantToken` valida um token servido pelo cache de 5 min do SDK e `lookupAll({useCache:false})` adquire **outro**; quando a troca do assinante falha, o SDK engole com `logger.warn` e cai no token do **PROVIDER** — o cliente recebe HTTP 200 com as destinations da MAV. Reproduzido ponta a ponta contra o SDK real (só a resposta do XSUAA foi falseada). Gatilho realista: o circuit breaker do SDK é **por tenant**, então o do assinante abre por 30 s enquanto o do provider segue fechado. **Gatilho para reabrir:** é acionável agora — entrada completa (evidência, gatilho corrigido pela refutação, fix proposto e teste discriminador que ele torna possível) na [CONSOLIDADA §9](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md) | **Alta** | **Fora do escopo desta entrega e anterior a ela:** as linhas `:399-401` são o desenho original da F7; este PROMPT só trocou a mensagem de log do ramo vizinho, dentro do escopo fechado A1–A4 (premissa P2). O fix exige dependência nova (`@sap-cloud-sdk/connectivity/internal`), redesenho de `lookupAll` e validação de runtime própria contra o BTP — PLAN próprio, não emenda num PLAN de lint. Registrada nos dois registries no mesmo ato |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

Manter somente em entrega CRÍTICA. NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO — a mudança vive dentro de `assertTenantToken`, a guarda que impede a listagem de destinations de cair no provider (isolamento de tenant); o predicado e o `throw` são preservados, mas regressão aqui tem raio de dano cross-tenant.

### Resumo de mudanças (factual)

- Ramo de token vazio de `assertTenantToken` deixa de referenciar `iss` (fora de escopo) e loga `subdomain` via `cds.log('destinations')`; o `throw asError(destinationListingTenantUnresolved())` é idêntico ao anterior.
- 7 chamadas `console.*` de `srv/` migradas para `LOG.warn`/`LOG.info` (5 em `destinations.js`, 2 em `service.js`); mensagens e prefixos `[destinations]`/`[sources]` inalterados.
- ESLint (config oficial CAP + camada `no-console`) como 4º portão do CI; devDependency `eslint@^9` + script `lint`.
- `engines.node` do sidecar: `^24` → `>=20`.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Ramo de guarda | `assertTenantToken`, ramo `if (!token)` em `srv/lib/destinations.js` | recusa tipada 403, nunca `ReferenceError` | `node test/lib/test-authz.js` → TC-F7-7c4 `ok`; ou request real: `GET /main/listSourceCandidates()` num contexto cujo serviceToken resolva vazio → HTTP 403, body `error.code='destination_listing_tenant_unresolved'` |
| Contrato de erro | `destinationListingTenantUnresolved` (`srv/lib/errors.js:412`) | `code` estável, 403 | `grep -n "destination_listing_tenant_unresolved" srv/lib/errors.js` → 1 definição; TC-F7-7c/7c2/7c4 verdes |
| Portão de lint | `npm run lint` | exit 0 na árvore; exit ≠ 0 nomeando a regra sob mutação | `node test/lib/test-lint-guard.js` → `OK — 4 caso(s)` |
| Log de diagnóstico | logger `destinations` | linha `[destinations] token do assinante vazio (subdomain=<x>) — listagem RECUSADA` no stderr/stdout do srv | provocar o ramo (token vazio) e inspecionar o log do app |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| `@sap/cds` (config ESLint) | `import cds from '@sap/cds/eslint.config.mjs'` | default export = array com `.recommended`/`.defaults` anexados via `Object.assign`; `defaults.rules` inclui `'no-console': 'warn'` global | `node_modules/@sap/cds/eslint.config.mjs` (rodapé: `export default Object.assign([...recommended, …], { recommended, … })`) |
| ESLint CLI | `spawnSync(node, [eslint.js, …])` | exit 1 = lint com erro; exit 2 = erro fatal/config; relatório no stdout | `node_modules/eslint/lib/cli.js` (conferido pós-install na ETAPA 4) |
| `node:child_process` | `spawnSync(…, { input, encoding: 'utf8' })` | `{ status, stdout, stderr }` — `status` é o exit code do filho | core do Node (mesmo uso de `scripts/run-all-tests.js`) |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| 500 com `iss is not defined` no picker de fontes | fix da ETAPA 1 regrediu — `srv/lib/destinations.js`, ramo `if (!token)` |
| Wizard mostra diálogo genérico em vez de mensagem de permissão para o 403 | elo 4 da cadeia (app `ctx-onboarding` do shell — fora do escopo; registrar achado) |
| `npm run lint` verde com `console.log` plantado em `srv/` | camada `files` da config não casa o path — rodar TC-QE-4a; conferir separadores (R3) |
| Passo de CI novo falha com exit 2 / erro de config | import da config oficial quebrou (bump de `@sap/cds`) — risco R2, ato deliberado de update |

### Comandos de smoke profundo

```bash
# 1) A guarda inteira (4 casos 7c*) contra o serviço real da suíte
node test/lib/test-authz.js
# 2) O portão e o guard-do-guard
npm run lint && node test/lib/test-lint-guard.js
# 3) A classe do bug plantada de volta (stdin, nada gravado)
printf "'use strict';\n(function () { return iss; })();\n" | npx eslint --stdin --stdin-filename srv/lib/__fixture__.js
```

### Cobertura runtime conhecida

- **Suíte default:** `test/lib/test-authz.js` TC-F7-7c/7c2/7c3/7c4 cobrem os 3 ramos de recusa + o caminho feliz da guarda; `test/lib/test-lint-guard.js` TC-QE-3/4a/4b/6 cobrem o portão.
- **Opt-in / E2E:** nenhum — a listagem real contra o Destination Service só existe em DEV (gap conhecido; é o elo 1-2 da cadeia §5.2 do PLAN).
- **Smoke manual obrigatório:** picker de fontes no wizard com tenant cujo token não resolve — só reproduzível contra o serviço real de destinations (BTP), pós-deploy do operador.
