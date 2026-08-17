# PROMPT — i18n do backend: bundles de erro pt/en + texto de pack resolvido na leitura

**Ref:** [`PLAN_CTX_I18N_BACKEND.md`](PLAN_CTX_I18N_BACKEND.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); [ADR-0031](../../architecture/adr/archived/ADR-0031-texto-de-conteudo-gerenciado-resolvido-na-leitura.md) (**Aceita** — banco grava pt, service serve `{pt, en}` do catálogo na leitura); spec: [contrato de erro §4–§5](../../api/00_Contrato_de_Erro.md); referências estruturais: `srv/lib/i18n-content.js` (`resolveLocale:72`, `pickText:100`, `translationViolations:135` — fonte ÚNICA de locale, P8), `srv/lib/system-types.js:85` (locale resolvido **uma vez** por request — o molde do swap), `test/lib/test-system-types.js:164-224` (molde da paridade `{pt,en}`), header de `srv/lib/errors.js:13-16` (o seam prometido que esta entrega materializa); lição de harvest (P1 — ler, NUNCA copiar): `sentinel/srv/lib/service-messages.js` (o bundle resolvido no require quebrou o harness de unit test deles — daí o lazy).
**Pré-requisito:** ordem da onda **satisfeita e verificada como integrada** na ETAPA 0.1 — [PLAN_CTX_GUARDRAILS_CUD](../done/PLAN_CTX_GUARDRAILS_CUD.md) e [PLAN_CTX_OCP_MOTOR](../done/PLAN_CTX_OCP_MOTOR.md) acrescentaram suas chaves a `MESSAGES` (38 → 42 na re-medição de 2026-08-15) e o par F7 ([PLAN_CTX_UI_WORKZONE](../done/PLAN_CTX_UI_WORKZONE.md)) entregou `i18n-content.js` + suítes. As âncoras de linha foram medidas em **2026-08-15**; `srv/service.js` deslocou muito na onda — toda âncora deste PROMPT é **nominal** (grep por conteúdo) e a ETAPA 0 fixa as linhas correntes.
**Resultado:** o mesmo request inválido com `Accept-Language: en` devolve `error.code` e status **idênticos** aos de hoje com `message` em inglês; com `pt-BR`, em português; com `ja-JP`, português (allowlist — nunca o default do framework). `GET /main/Rules` com `en` mostra regras `origin='PACK'` não renomeadas em inglês enquanto `SELECT name FROM MAV_CONTEXT_RULES` no container continua devolvendo pt; `GET /main/Rules?$select=name,description` também troca (o discriminador é garantido por baixo) e a resposta não vaza coluna extra. `ls _i18n/` → 3 arquivos com o MESMO conjunto de chaves (42 códigos medidos + 17 `detail_*`); suíte: baseline vigente + 2 novas, 0 FAIL; `DT-CTX-I18N-BACKEND-01` reescrita como `⚠️ PARCIAL` reduzida ao resíduo declarado (P7/R6).

> **Correção posterior — 2026-08-17 ([ADR-0032](../../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md), que substitui o ADR-0031).** Este PROMPT está preservado como foi **executado**. Antes do commit, o operador inverteu o idioma canônico: o padrão do produto e o texto gravado no banco passaram a ser **inglês**; o português continua suportado de primeira classe e é por ele que a resolução é validada. Onde o texto abaixo diz "banco grava pt", "fallback ao pt embutido" ou "`ja-JP` → português", leia **en** — e a condição do swap, que aqui exige o texto ser exatamente o **pt** do catálogo, passou a aceitar **qualquer** idioma registrado (`knownTexts`), que é o que migra sem script o tenant instalado sob o ADR-0031. O desenho — swap só de leitura, banco monolíngue, allowlist explícita — não mudou. Contrato vigente: [contrato de erro §4–§5](../../api/00_Contrato_de_Erro.md).

**Criticidade:** NÃO-CRÍTICO — sem persistência transacional, worker, máquina de estados ou predicado novo de tenant; a superfície pública muda só o TEXTO de `message` (`code`/status estáveis por P5) e a leitura de pack degrada para pt legível em toda falha (fallback provado byte a byte por TC-I18N-5). Seção `ATALHO DE VALIDAÇÃO PROFUNDA` removida conforme nota do template.

## Diretivas de Implementação

1. **Consistência de padrão** — O swap replica o handler do catálogo de tipos (`srv/lib/system-types.js:85`: `const lang = resolveLocale(req.locale)` UMA vez, depois `pickText(..., lang)`); a paridade `{pt,en}` replica `test/lib/test-system-types.js:164-224`; suítes unit no molde `test/lib/test-source-check.js:41-49`; integração no molde das suítes `cds.test` existentes (`say` via `fs.writeSync(2,…)`).
2. **Zero breaking changes** — `error.code` e status HTTP idênticos em qualquer locale (P5); sem locale/fora do CAP, TUDO sai byte a byte como hoje (pt do mapa embutido — TC-I18N-5); fixtures de teste com `name` string continuam válidas (`assertValid` aceita as DUAS formas — R7); nenhuma env var nova.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em **2026-08-15**; o arquivo evolve — âncoras são nominais.
4. **Validação de premissas externas** — Todo recurso citado é verificado na ETAPA 0 (`grep`/`ls`) antes da primeira linha de código; o GATE do §3.2 do PLAN (probe `cds.context.locale` ≟ `req.locale`) é **bloqueador**: divergiu → `currentLocale()` muda, o desenho não.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — Nenhuma API de framework nova: `cds.context` é API pública do CAP e a equivalência com `req.locale` é MEDIDA pela probe da ETAPA 0 antes de qualquer edição; `before/after('READ')` com manipulação de `req.query.SELECT.columns` segue o padrão já praticado no repo (handlers de `srv/service.js`).
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega. Os contratos que controlam fluxo são internos e MEDIDOS: `req.locale` normalizado (`pt-BR`→`pt`, `ja-JP`→`ja`, header ausente→`en` — registrado em `srv/lib/i18n-content.js:24-38`; onde o doc §4 diverge, corrige-se o DOC — P2); `pickText(value, locale)` **exige locale já resolvido** (`i18n-content.js:97` — passar `req.locale` cru fura a allowlist, P8); `resolveTemplate` devolve `undefined` na ausência (cai no mapa embutido) e `bundles()` devolve `null` sob falha de leitura (falha contida — §3.1 do PLAN).
8. **Lazy é lei (P3/P4)** — `require('srv/lib/errors.js')` e `require('srv/lib/messages.js')` NÃO tocam disco nem exigem CAP; `fs` só dentro de `resolveTemplate` na 1ª mensagem; `@sap/cds` só via require tardio em try/catch dentro de função. `grep -rn "cds.i18n\|bundle4"` nesses módulos → 0, sempre.
9. **Os 17 `detail_*` NÃO entram em `MESSAGES`** (§3.1 do PLAN): `Object.keys(MESSAGES)` é paridade reservada com a §6 do contrato ([PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md)); fragmento não é `error.code`. Consequência declarada: bundle ilegível → `{detail}` sai como chave crua (falha visível), mensagem-mãe sai pt (falha contida).
10. **O swap é SÓ leitura e SÓ texto intocado** (ADR-0031): nunca escrever en no banco (elo 2 da cadeia é o detector); texto divergente do pt do catálogo = renomeado pelo cliente = serve-se como está; cópia `origin: USER` nunca é tocada.
11. **Paridade bidirecional (P6)** — toda chave dos bundles tem consumidor (código de `MESSAGES` ou `msg('detail_*')` em call site ativo) e todo código/fragmento tem as 3 entradas; `messages.properties` (base) e `messages_pt.properties` carregam o texto pt **byte a byte igual** ao mapa embutido — o mapa continua sendo a fonte do pt.
12. **Harvest sem import (P1)** — `grep -rn "sentinel/" srv/` → 0 permanece verdade ao final.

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

O contrato de erro §4–§5 especifica bundles `_i18n/messages*.properties` que nunca foram construídos: hoje toda `message` sai do mapa pt-BR embutido de `errors.js` (42 templates), 16 call sites interpolam texto pt pronto no `{detail}` (anti-padrão §10 do contrato) e o texto do content pack chega em pt para quem escolheu inglês. O caminho certo já existe e está provado no catálogo de tipos (`{pt,en}` + `i18n-content.js` + resolução por `req.locale`). Esta entrega materializa o seam prometido no header do `errors.js` (bundle lazy com fallback ao mapa), converte os `{detail}` em chaves `detail_*` e aplica a decisão do ADR-0031 aos packs: banco continua pt, service troca na leitura. Detalhes de decisão: PLAN §3.1–3.4.

---

## ETAPA 0 — Re-validação de premissas + probe GATE do locale (Complexidade: Média — bloqueador)

**Arquivos:** somente leitura (a probe é descartável, no scratchpad).

PLAN atualizado e PROMPT redigido em 2026-08-15. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisitos integrados

```bash
git log --oneline -2                                    # HEAD contém a onda (GUARDRAILS/OCP/RET/OBS commitados)
grep -n "notify_unknown_channel\|entity_duplicate_key" srv/lib/errors.js | head -3   # chaves da onda PRESENTES no mapa
git diff HEAD -- srv/lib/errors.js srv/service.js | grep -q . && echo "WORKING TREE DIVERGE DE HEAD"
```

- Chaves da onda ausentes de `MESSAGES` → **ABORTAR** (a premissa "bundles nascem com o conjunto final" caiu).

### 0.2 Probe GATE — `cds.context.locale` ≟ `req.locale` (§3.2 do PLAN; bloqueador)

Script descartável no scratchpad, via `cds.test` (molde das suítes de integração): registrar um `srv.before('READ', '*')` temporário que grava `{ ctx: cds.context?.locale, req: req.locale }` e disparar 3 GETs autenticados com `Accept-Language: pt-BR`, `en` e **sem header**.

- [ ] Output esperado (contrato medido em `i18n-content.js:24-38`): `pt-BR` → ambos `pt`; `en` → ambos `en`; ausente → ambos `en`; e `cds.context.locale === req.locale` nos 3 casos.
- [ ] **Divergiu** → NÃO abortar: `currentLocale()` de `messages.js` passa a ler da fonte que a probe mediu (registrar o valor real na tabela de findings); o desenho não muda. `cds.context` indisponível nos 3 → PARE (contrato divergente, §10.2).

### 0.3 Ancoragem no alvo — cada recurso citado

- [ ] `ls _i18n 2>&1` → **inexistente** · `ls srv/lib/messages.js test/lib/test-messages.js test/integration/test-error-locale.js 2>&1` → nenhum existe (novos)
- [ ] **Contagem FINAL de códigos** (os bundles nascem com ela): `sed -n '32,120p' srv/lib/errors.js | grep -cE "^  [a-z_]+:"` → anotar (42 em 2026-08-15) **e** conferir o fim do mapa (`grep -n "^};" srv/lib/errors.js | head -1` — o `sed` precisa cobrir o mapa inteiro)
- [ ] `srv/lib/errors.js`: `grep -n "function buildError"` → ~`:145` com `const template = messageOverride || MESSAGES[code] || String(code)` no corpo · header `:13-16` com a promessa "camada OPCIONAL" · `grep -c "resolveTemplate\|msg("` → **0** (novos) · `grep -n "function interpolate"` → existe (o `msg` a reusa)
- [ ] **Os 16 call sites de `{detail}`** (13+3; linhas do PLAN §0.1 deslocaram — fixar as correntes): `grep -nE "(ruleDefinitionInvalid|matrixManagedComposition|templateInvalid|notificationTargetInvalid|extractionWindowInvalid)\(" srv/service.js` e `grep -nE "channelDestinationInvalid\(" srv/lib/notify/mail-channel.js` → mapear cada hit com literal pt para a chave da §3.3 do PLAN (17 chaves; o ternário de matriz carrega 2 textos). Contagem ≠ 16 → registrar finding com o mapa real e seguir (o conjunto de chaves acompanha a medição)
- [ ] `srv/service.js`: `grep -n "require('./lib/errors')"` → ~`:36` (destructuring — `msg` entra aqui) · `grep -n "this.on('listContentPacks'"` → ~`:1887` com assinatura `async () => {` (sem `req` — a etapa 5 corrige) · `grep -n "before('READ'\|after('READ'" srv/service.js | head` → anotar handlers existentes (o swap convive com eles)
- [ ] `srv/lib/i18n-content.js`: `grep -n "function resolveLocale\|function pickText\|function translationViolations"` → `:72`/`:100`/`:135` · nota do `pickText` exigindo locale resolvido (~`:97`) · contrato medido do `req.locale` (~`:24-38`)
- [ ] `srv/lib/content-packs.js`: `grep -n "'string'"` → os 2 pontos de `assertValid` que exigem string (name do pack e da regra) · `grep -n "names.has(rule.name)"` → `:73` (dedup por `Set`) · `grep -n "rule.name" srv/lib/content-packs.js | head` → as interpolações de mensagem (~`:78`/`:84`) · `grep -c "ptText\|localizedTextIndex"` → **0** (novos)
- [ ] `srv/lib/pack-sync.js`: `grep -n "name: rule.name, pack_packId"` → `:470` (o `where` do fallback de ID) · `grep -n "freeMatrixName\|name:.*description:" srv/lib/pack-sync.js | head -8` → os 4 pontos de escrita de texto (matriz ~`:279-280`, regra ~`:454-455`)
- [ ] `srv/packs/btp-audit-baseline.v1.json`: `grep -c '"name"\|"description"' srv/packs/btp-audit-baseline.v1.json` → **14** campos de texto, todos string monolíngue
- [ ] `db/schema.cds`: `grep -n "entity Rules \|entity RuleMatrices \|entity ContentPacks " db/schema.cds` → presentes (âncora nominal); `Rules` tem `ruleKey` e `origin`
- [ ] Registries de DT: `grep -n "DT-CTX-I18N-BACKEND-01" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md docs/debt/DIVIDAS_PENDENTES.md` → 1 hit em cada (a etapa 9 reescreve como PARCIAL)
- [ ] Baseline: `npm test` → anotar contagem vigente (0 FAIL) **antes** da primeira edição · `npm run lint` → exit 0

**Runtime:** a probe do 0.2 é o runtime desta etapa (comando + output concretos acima).

---

## ETAPA 1 — Bundles `_i18n/` + loader lazy + seam em `errors.js` (Complexidade: Média)

**Arquivos:** `_i18n/messages.properties`, `_i18n/messages_pt.properties`, `_i18n/messages_en.properties` (NOVOS), `srv/lib/messages.js` (NOVO), `srv/lib/errors.js`

1. **Bundles** — os 3 arquivos com o MESMO conjunto de chaves: todos os códigos de `MESSAGES` medidos na ETAPA 0.3 + as 17 chaves `detail_*` da §3.3 do PLAN. Conteúdo: `messages.properties` (base) e `messages_pt.properties` carregam o texto pt **copiado byte a byte** do mapa embutido (códigos) e dos literais dos call sites (fragmentos — o texto pt de cada call site migra literalmente); `messages_en.properties` carrega a tradução fiel em inglês, preservando os `{placeholders}` exatamente como no pt. Formato `chave=valor` em UTF-8, uma linha por chave, `#` comenta.
2. **`srv/lib/messages.js`** — criar **integralmente como no PLAN §4.1** (parser mínimo, `bundles()` lazy com falha→`null`, `currentLocale()` com require tardio de `@sap/cds`, `resolveTemplate(key, localeOverride)` com fallback ao base, `_resetForTests`). Se a probe 0.2 divergiu, `currentLocale()` lê da fonte medida.
3. **Seam em `errors.js`** (PLAN §4.2): `require('./messages')` no topo (barato — nada de disco no load, P4/P8); em `buildError` (~`:145`): `const template = messageOverride || resolveTemplate(code) || MESSAGES[code] || String(code);`; novo export `msg(key, params, localeOverride)` usando `interpolate` + `resolveTemplate(key, localeOverride) ?? MESSAGES[key] ?? String(key)`; atualizar o header `:13-16` ("a camada existe em `./messages.js`; o mapa abaixo é o fallback").

### Validação da Etapa 1

**Estática:**

- [ ] `ls _i18n/messages.properties _i18n/messages_pt.properties _i18n/messages_en.properties` → 3 arquivos · contagem de chaves idêntica nos 3: `for f in _i18n/*.properties; do grep -cE "^[a-z_]+=" $f; done` → 3× o mesmo número (= códigos medidos + 17)
- [ ] `grep -c "resolveTemplate" srv/lib/errors.js` → ≥2 (require + buildError) · `grep -n "function msg(" srv/lib/errors.js` → 1 + export · `grep -rn "cds.i18n\|bundle4" srv/lib/messages.js srv/lib/errors.js` → **0**
- [ ] `node --check srv/lib/messages.js srv/lib/errors.js` → sem erros

**Runtime:**

- [ ] Comando: `node -e "const {msg}=require('./srv/lib/errors');console.log(msg('extraction_window_invalid',{detail:'x'},'en'));console.log(msg('detail_window_from_missing',null,'en'));console.log(msg('detail_window_from_missing',null,'pt'))"` → 1ª linha em **inglês** com `x` interpolado; 2ª em inglês; 3ª com o texto pt do call site original — sem exceção e sem boot do CAP

---

## ETAPA 2 — Suíte unitária de mensagens + mutações M-I18N-2/3/3b (Complexidade: Média)

**Arquivos:** `test/lib/test-messages.js` (NOVO)

Molde `test/lib/test-source-check.js:41-49`. Casos:

1. **TC-I18N-3 (paridade tripla + anti-drift + anti-órfã):** mesmo conjunto de chaves nos 3 bundles; **toda** chave de `MESSAGES` presente nos 3 (contada na execução — nunca número fixo); para os códigos, texto de `messages.properties` **e** de `messages_pt.properties` ≡ `MESSAGES[code]` **byte a byte**; eixo anti-órfã: varrer `srv/**/*.js` atrás de `msg('detail_...')` — toda chave `detail_*` dos bundles tem call site e todo call site tem chave (FAIL nomeando a chave/uso órfão). Incluir ao menos 1 asserção com acento (R5 — utf8).
2. **TC-I18N-4 (lazy + falha contida):** monkey-patch em `fs.readFileSync` contando chamadas → `delete require.cache` + `require('srv/lib/errors.js')` → **0 leituras**; 1ª chamada de `msg` → leituras acontecem; depois `_resetForTests()` + patch que lança → `buildError('extraction_window_invalid', 400, {detail: 'x'})` devolve a mensagem-mãe **pt do mapa embutido** E `msg('detail_window_from_missing')` devolve a **chave crua** (falha visível, Diretiva 9) — nunca exceção.
3. **TC-I18N-5 (retrocompat):** sem CAP e sem locale, `buildError`/builders saem **byte a byte** iguais ao interpolado de `MESSAGES` (pt); placeholder sem param permanece literal (`{detail}` cru — contrato §5).
4. **Mutações (por edição; arquivos NOVOS → revert por edição + `git hash-object` conferido, nunca checkout):** **M-I18N-2** — remover o fallback `|| MESSAGES[code]` de `buildError` → TC-I18N-4 FALHA; **M-I18N-3** — apagar 1 chave de `messages_en.properties` → TC-I18N-3 FALHA nomeando; **M-I18N-3b** — alterar 1 caractere de um texto de `messages_pt.properties` → TC-I18N-3 FALHA (byte a byte). Reverter cada uma + hash idêntico.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "TC-I18N-" test/lib/test-messages.js` → ≥3 · `node --check test/lib/test-messages.js` → sem erros

**Runtime:**

- [ ] Comando: `node test/lib/test-messages.js` → `N passed, 0 failed`, exit 0
- [ ] M-I18N-2/3/3b aplicadas (uma por vez) → exit 1 no caso esperado; revertidas → hash idêntico + suíte verde

---

## ETAPA 3 — Call sites `{detail}` → `msg('detail_*')` (Complexidade: Média)

**Arquivos:** `srv/service.js`, `srv/lib/notify/mail-channel.js`

1. Converter os call sites mapeados na ETAPA 0.3 (13 em `service.js` — o ternário de matriz vira 2 chaves — e 3 em `mail-channel.js`) para `msg('detail_…', {params})`, chave a chave conforme a §3.3 do PLAN. Ex.: `extractionWindowInvalid('windowFrom ausente…')` → `extractionWindowInvalid(msg('detail_window_from_missing'))`; `channelDestinationInvalid(name, \`esperado Type MAIL…'${type}'\`)` → `channelDestinationInvalid(name, msg('detail_channel_type_not_mail', { type: type || '?' }))`.
2. `msg` entra no destructuring de `require('./lib/errors')` (`srv/service.js` ~`:36`) e no require de `mail-channel.js`.
3. As 3 linhas dinâmicas `e.detail || e.message` de `service.js` **ficam como estão** (resíduo declarado P7 — não inventar chave para elas).

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "msg('detail_" srv/service.js` → ≥14 · `grep -c "msg('detail_" srv/lib/notify/mail-channel.js` → 3
- [ ] **Proibitivo estrutural** (checklist §7 do PLAN): `` grep -nE "(extractionWindowInvalid|templateInvalid|ruleDefinitionInvalid)\((\`|')" srv/service.js `` → **0** · `` grep -nE "(matrixManagedComposition|notificationTargetInvalid|channelDestinationInvalid)\([^,]+, *(\`|')" srv/service.js srv/lib/notify/mail-channel.js `` → **0**
- [ ] `node --check srv/service.js srv/lib/notify/mail-channel.js` → sem erros

**Runtime:** par de janela curta 3→6 — TC-I18N-6 (nenhum literal restante + chaves presentes) e TC-I18N-1 exercitam estes call sites por request real na ETAPA 6; aqui, smoke mínimo: `npm test` NÃO pode regredir (os call sites continuam devolvendo os mesmos `code`/status — as suítes existentes já os cobrem em pt).

---

## ETAPA 4 — Pack `{pt, en}` + consumidores de `name` + gravação pt (Complexidade: Alta)

**Arquivos:** `srv/packs/btp-audit-baseline.v1.json`, `srv/lib/content-packs.js`, `srv/lib/pack-sync.js`

1. **JSON do pack:** os 14 campos de texto (`name`/`description` do pack + 6 regras × 2) viram `{ "pt": "<texto atual>", "en": "<tradução fiel>" }`. `field`/`operator`/`value`/`ruleKey` intactos.
2. **`content-packs.js`:** exportar `ptText(v)` (= `pickText(v, 'pt')` — require de `./i18n-content`); `assertValid` aceita string **ou** `{pt,en}` nos 2 pontos que exigem `'string'` (ETAPA 0.3); **os 4 consumidores que quebram com objeto passam por `ptText`** (PLAN §4.4 — sem isso a guarda vira inerte): dedup do `Set` (`:73-74` — `names.has(ptText(rule.name))`/`names.add(ptText(rule.name))`), as 2 interpolações de mensagem (~`:78`/`:84`); novo `localizedTextIndex()` → `Map(ruleKey → {name, description})` + texto do pack (o insumo do swap da etapa 5); `syncPlan` casa legacy por `ptText(wanted.name)`.
3. **`pack-sync.js`:** os 4 pontos de escrita de texto gravam pt via `ptText` (matriz ~`:279-280`, regra ~`:454-455`); o `where` do fallback de ID (`:470`) e os usos em log/`freeMatrixName` idem.

### Validação da Etapa 4

**Estática:**

- [ ] `node -e "JSON.parse(require('fs').readFileSync('srv/packs/btp-audit-baseline.v1.json','utf8'))" && echo OK` → OK · `grep -c '"pt"' srv/packs/btp-audit-baseline.v1.json` → 14
- [ ] `grep -c "ptText(" srv/lib/content-packs.js` → ≥4 · `grep -n "ptText(" srv/lib/pack-sync.js` → inclui a linha do `where` (`:470`) · `grep -n "localizedTextIndex" srv/lib/content-packs.js` → definição + export
- [ ] `node --check srv/lib/content-packs.js srv/lib/pack-sync.js` → sem erros

**Runtime:**

- [ ] Comando: `node test/lib/test-pack-sync.js` → 0 FAIL (fixtures string continuam válidas — R7; asserções de texto que quebrarem são ajustadas AQUI e anotadas na tabela de findings)
- [ ] Comando: `node -e "const cp=require('./srv/lib/content-packs');const idx=cp.localizedTextIndex();console.log(idx.size, JSON.stringify([...idx.values()][0]))"` → 6 entradas, primeira com `{name:{pt,en}, description:{pt,en}}`

---

## ETAPA 5 — Swap condicional na leitura + `listContentPacks(req)` (Complexidade: Alta)

**Arquivos:** `srv/service.js`

Implementar o §4.4 do PLAN (mecânica do ADR-0031), nos 3 blocos:

1. **`before('READ', [Rules, RuleMatrices])`:** quando `req.query.SELECT.columns` existe e não traz o discriminador (`origin`/`ruleKey` em Rules; `origin` em RuleMatrices), acrescentar as colunas faltantes e registrar em `req._i18nAdded` quais foram — sem isso, `?$select=name,description` esconde o discriminador e o swap morre em silêncio (TC-I18N-7b).
2. **`after('READ', [Rules, RuleMatrices])`:** `const lang = resolveLocale(req.locale);` UMA vez (molde `system-types.js:85`; `pickText` exige locale resolvido — Diretiva 7); para cada linha `origin='PACK'` (Rules, via `ruleKey` → `localizedTextIndex()`) ou `origin='MAV'` (matriz, casando o texto pt do pack), **se** o valor gravado === pt do catálogo → substituir por `pickText(entry, lang)`; só campo presente na linha; ao final **remover** de cada linha as colunas de `req._i18nAdded` — o `$select` do cliente sai intacto.
3. **`listContentPacks`:** assinatura `async () => {` → `async (req) => {`; `const lang = resolveLocale(req.locale);` e `name: pickText(p.name, lang)`.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -n "_i18nAdded" srv/service.js` → ≥2 (before registra, after remove) · `grep -n "localizedTextIndex" srv/service.js` → require + uso · `grep -n "pickText" srv/service.js` → inclui `listContentPacks` · `grep -n "this.on('listContentPacks', async (req)" srv/service.js` → 1
- [ ] `node --check srv/service.js` → sem erros · `npx cds compile srv` → exit 0

**Runtime:** par de janela curta 5→6 — TC-I18N-7a/7b/8/9 exercitam o swap por request real na ETAPA 6; aqui: `npm test` sem regressão (suítes existentes leem Rules/Matrices em pt e não podem mudar — o swap só dispara com locale ≠ pt E texto intocado de pack).

---

## ETAPA 6 — Integração `test-error-locale.js` + mutações M-I18N-1/4/5 (Complexidade: Alta)

**Arquivos:** `test/integration/test-error-locale.js` (NOVO), `test/lib/test-pack-sync.js` (ajustes residuais)

Molde `cds.test` das suítes de integração (requests reais com header `Accept-Language`; fixture de pack instalada via sync como em `test-pack-sync`/`test-notify-pipeline`). Casos (PLAN §5.1):

1. **TC-I18N-1:** mesma violação 2× (`pt-BR` e `en`) → `code` e status idênticos, `message` pt ≠ en, en sem caracteres exclusivos de pt (regex de acentuação).
2. **TC-I18N-2:** `Accept-Language: ja-JP` → `message` em **pt** (allowlist — nunca en do framework, nunca chave crua).
3. **TC-I18N-6:** as 17 chaves `detail_*` presentes nos 3 bundles E o grep proibitivo da ETAPA 3 verde (o caso roda o grep e falha se voltar literal).
4. **TC-I18N-7a:** pack instalado; `GET Rules` com `en` → PACK não renomeada em en; SQL direto (`cds.db`) → banco pt.
5. **TC-I18N-7b (o caso difícil):** `GET Rules?$select=name,description` com `en` → `name`/`description` em **en** E a resposta traz **apenas** as 2 colunas pedidas (nenhum vazamento de `origin`/`ruleKey`).
6. **TC-I18N-8:** regra PACK renomeada pelo cliente + regra USER → ambas servem o texto gravado, sem swap.
7. **TC-I18N-9:** `listContentPacks` com `en`/`pt` → `name` localizado; `packId`/`version` intactos.
8. **TC-I18N-10:** `translationViolations` sobre os 14 campos do JSON real → `[]`.
9. **TC-I18N-11:** `assertValid` com fixture de dois `name.pt` idênticos → recusa nomeando o duplicado (a guarda de dedup não virou inerte).
10. **Mutações (por edição; hash conferido):** **M-I18N-1** — `resolveLocale` devolvendo o tag cru → TC-I18N-2 FALHA; **M-I18N-4** — swap incondicional (sem comparar com o pt do catálogo) → TC-I18N-8 FALHA; **M-I18N-5** — remover `ptText` do dedup (`content-packs.js:73`) → TC-I18N-11 FALHA. Reverter cada uma + hash idêntico.

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c "TC-I18N-" test/integration/test-error-locale.js` → ≥9

**Runtime:**

- [ ] Comando: `node test/integration/test-error-locale.js` → `N passed, 0 failed`, exit 0 · `node test/lib/test-pack-sync.js` → 0 FAIL
- [ ] M-I18N-1/4/5 aplicadas (uma por vez) → exit 1 no caso esperado; revertidas → hash idêntico + suíte verde

---

## ETAPA 7 — Docs na mesma janela (Complexidade: Baixa)

**Arquivos:** `docs/api/00_Contrato_de_Erro.md`, `docs/api/03_Classificacao_e_Notificacao.md`

1. Contrato §4: corrigir a tabela para o **contrato medido** — header ausente → `en` (P2; citar que a medição vive em `i18n-content.js:24-38`).
2. Contrato §5: registrar a família `detail_*` (17 chaves, a lista da §3.3 do PLAN), a regra "fragmento não é `error.code`" e a degradação declarada (bundle ilegível → chave crua no `{detail}`, mensagem-mãe pt).
3. `docs/api/03`: nota curta — `listContentPacks` e o texto de regra/matriz gerenciada são servidos no locale do request (ADR-0031); SQL direto ao container continua pt.

### Validação da Etapa 7

**Estática:**

- [ ] `grep -n "detail_" docs/api/00_Contrato_de_Erro.md | head -3` → família presente · `grep -n "header ausente\|ausente → en\|ausente → \`en\`" docs/api/00_Contrato_de_Erro.md` → ≥1 · `grep -n "ADR-0031" docs/api/03_Classificacao_e_Notificacao.md` → ≥1
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação; nenhum caminho de código.

---

## ETAPA 8 — Validação consolidada + prova no DEV (Complexidade: Média)

**Arquivos:** somente execução.

Registrar o baseline do HEAD **antes** de atribuir qualquer falha a esta entrega — só contam regressões introduzidas aqui.

**Runtime (obrigatória):**

- [ ] `node --check` nos 6 JS tocados (`messages.js`, `errors.js`, `service.js`, `content-packs.js`, `pack-sync.js`, `mail-channel.js`) → sem erros
- [ ] `npm test` → **baseline da ETAPA 0 + 2 suítes novas, 0 FAIL** · `npm run lint` → exit 0 · `npm run lint:docs` → exit 0
- [ ] `grep -rn "cds.i18n\|bundle4" srv/lib/messages.js srv/lib/errors.js` → 0 · `grep -rn "sentinel/" srv/` → 0
- [ ] **DEV** (Protocolo item 7; lição F4 da entrega anterior: **conferir o banco ANTES do build** — `cf service mav-context-engine-hana-free` → `HanaService is ready`; parado → `cf update-service mav-context-engine-hana-free -c '{"data":{"serviceStopped":false}}'` e aguardar):
  1. `mbt build` (conferir `ls gen/srv/_i18n/ 2>/dev/null || unzip -l mta_archives/*.mtar | grep -c properties` → os 3 `.properties` EMPACOTADOS; ausentes → PARE: o build não carrega `_i18n/` e o caminho de cópia precisa entrar no build antes do deploy) + `cf deploy` (retomar com `-a retry` se necessário);
  2. **Bundle deployado resolve** — SSH volta desabilitado pós-deploy (runbook §3): `cf enable-ssh mav-ctx-srv && cf restart mav-ctx-srv`; probe in-droplet: `cf ssh mav-ctx-srv -c "cd /home/vcap/app && node -e \"const {msg}=require('./srv/lib/errors');console.log(msg('extraction_window_invalid',{detail:'x'},'en'))\""` → mensagem em **inglês** com `x` interpolado;
  3. **Elo 2 (banco continua pt)** — receita do runbook §4 (script `hdb` via `cf ssh mav-ctx-srv`, creds via service-manager): `SELECT NAME, DESCRIPTION FROM <schema>.MAV_CONTEXT_RULES WHERE ORIGIN='PACK'` → textos **pt** do pack (nenhum en gravado);
  4. **Elos 1/3 por request real**: cobertos por TC-I18N-1/7a/7b contra servidor HTTP real do `cds.test` (é a mitigação do R2 registrada no PLAN); a conferência visual na shell com o navegador em inglês (elo 4) fica registrada como **conferência do operador**, correlacionável com a probe do item 2 — anotar no relatório, não bloquear;
  5. Elo 5 (header do app escolhido ≠ navegador) — resíduo do shell (R4), fora deste repo: apenas re-declarar na tabela de findings.
- [ ] Ambiente DEV genuinamente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado + bloqueador; o par **não** é arquivado com ela aberta.

---

## ETAPA 9 — Sincronização de registries (DT → `⚠️ PARCIAL`) e arquivamento do par (Complexidade: Baixa)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + [`PLAN_CTX_I18N_BACKEND.md`](PLAN_CTX_I18N_BACKEND.md).

Operações git NUNCA são etapa — o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 9.1 DT-CTX-I18N-BACKEND-01 → fechamento PARCIAL (rito do DT_GUIDE §4.3)

- [ ] **RESOLVIDA primeiro**: seção dedicada a este PROMPT com **o que fechou** (frentes 1 e 3: erros + packs — com a mesma prova de um fechamento total: guarda E call site com `arquivo:linha`, testes discriminadores provados por mutação, runtime da ETAPA 8) + marco de execução com contagens.
- [ ] **Reescrever** (nunca tachar) a entrada na CONSOLIDADA e a linha na PENDENTES **reduzidas ao resíduo real**, marcadas `⚠️ PARCIAL`: digest/renderer (decisão de idioma do destinatário pendente — candidato `PLAN_CTX_I18N_NOTIFY`, não derivado), `Jobs.lastError`, marca `[TRUNCADO]` do Excel, notas de `RuleVersions`, `detail` dinâmicos (`e.detail || e.message`) — o texto antigo não fica (R6/P7).
- [ ] A DT **permanece** nos dois registries ativos (não é remoção); contagens dos headings intactas.

### 9.2 Dívidas novas residuais

- [ ] Registrar como DT **somente** o que a execução criar de novo e sem dono — nos dois registries no mesmo ato. O resíduo do shell (R4 — header do idioma escolhido no app) pertence ao repo `mav-context-engine-shell`: re-declarar no relatório, não abrir DT aqui.

### 9.3 Nota de fecho + arquivamento (somente com as 3 portas atravessadas e nenhuma `DT-VALIDATION-RUNTIME-PENDING` ativa)

- [ ] Nota de fecho no PLAN (blockquote `✅ EXECUTADO E VALIDADO EM RUNTIME` — o que a execução ensinou) + `Status: Executado`.
- [ ] `mv docs/work/PROMPT_CTX_I18N_BACKEND.md docs/work/done/` e `mv docs/work/PLAN_CTX_I18N_BACKEND.md docs/work/done/`.
- [ ] Links cruzados: `grep -rln "work/PROMPT_CTX_I18N_BACKEND\|work/PLAN_CTX_I18N_BACKEND\|](PLAN_CTX_I18N_BACKEND.md)" docs/ srv/ test/ | grep -v "/done/"` → corrigir cada hit; links internos do par movido ganham nível conforme o lint apontar.
- [ ] DoD parcial? **NÃO mover** — nota `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`
- [ ] `npm run gen:index && npm run lint:docs` → exit 0.

### Validação da Etapa 9

- [ ] `grep -c "DT-CTX-I18N-BACKEND-01" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥1 **e** `grep -n "PARCIAL" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md docs/debt/DIVIDAS_PENDENTES.md | grep -c I18N` → ≥2 (a DT continua ativa, reduzida)
- [ ] `ls docs/work/PROMPT_CTX_I18N_BACKEND.md` → não existe; par presente em `docs/work/done/` (ou nota `parcial` com gatilho)
- [ ] `grep -rln "work/PROMPT_CTX_I18N_BACKEND" docs/ | grep -v "/done/"` → 0 links quebrados

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas + probe GATE `cds.context.locale` ≟ `req.locale` | Média | somente leitura |
| 1 | Bundles ×3 + `messages.js` (lazy) + seam e `msg` em `errors.js` | Média | `_i18n/`, srv/lib |
| 2 | Unit TC-I18N-3/4/5 + M-I18N-2/3/3b | Média | test/lib/test-messages.js |
| 3 | 16 call sites `{detail}` → `msg('detail_*')` + grep proibitivo | Média | srv/service.js, mail-channel.js |
| 4 | Pack `{pt,en}` + `ptText`/índice + 4 consumidores + sync grava pt | Alta | srv/packs, content-packs, pack-sync |
| 5 | `before/after('READ')` com discriminador sob `$select` + `listContentPacks(req)` | Alta | srv/service.js |
| 6 | Integração TC-I18N-1/2/6/7a/7b/8/9/10/11 + M-I18N-1/4/5 | Alta | test/integration, test-pack-sync |
| 7 | Docs: contrato §4/§5 + nota na API 03 | Baixa | docs/api |
| 8 | Validação consolidada + deploy + probe/SQL no DEV | Média | somente execução |
| 9 | DT → `⚠️ PARCIAL` + nota de fecho + arquivamento do par | Baixa | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9. Pares de janela curta: 3→6 e 5→6 (a suíte de integração é o discriminador dos call sites e do swap); 4 precede 5 (o índice é insumo do swap); 7 pode correr em paralelo a 6.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F0 | 0 | Info | Baseline antes da primeira edição: **34 suítes, 34 pass, 0 fail**; `npm run lint` exit 0; HEAD `fa9a669`. GATE do §3.2 **atravessado**: probe HTTP real mediu `cds.context.locale === req.locale` nos 4 casos (`pt-BR`→`pt`, `en`→`en`, `ja-JP`→`ja`, header ausente→`en`) — o desenho de `currentLocale()` fica como o PLAN previu | — | — |
| F1 | 2 | Média | O eixo anti-órfã do TC-I18N-3d contava **menção em comentário** como call site: o exemplo `msg('detail_window_from_missing')` no JSDoc de `msg` (`srv/lib/errors.js`) mascarou a chave, que apareceu como "consumida" antes de qualquer conversão. Descoberto na 1ª execução da suíte, com 16 órfãs listadas em vez de 17 | O eixo que existe para provar "declarar é ligar" seria satisfeito por prosa — exatamente a classe de guarda decorativa que o repo proíbe; qualquer chave futura documentada em exemplo nasceria "coberta" | Scanner passou a remover comentários de linha e de bloco antes de varrer (`test/lib/test-messages.js`, helper `semComentarios`), com o motivo registrado no próprio comentário. Com o fix, as 17 órfãs apareceram e só sumiram após a ETAPA 3 converter os call sites |
| F2 | 5 | Alta | O caminho de **instalação** do pack (`installContentPack`, `srv/service.js`) tinha 4 escritas de texto próprias — `name`/`description` da regra, o `where` de recuperação do ID, a linha de `ContentPacks` e o nome da cópia (`copyRule`) — que o PLAN §4.4 não listou (ele mapeou só `pack-sync.js`). Com o catálogo bilíngue, todas gravariam `[object Object]` | Regressão real e silenciosa: a suíte `test-rule-motor` quebrou em 4 casos, e o efeito em produção seria pack instalado com nome `[object Object]` no tenant — irreversível sem migração de dados | Os 4 pontos passaram por `packs.ptText(...)` (`srv/service.js`, ação `installContentPack` e `copyRule`). O ripple nas suítes existentes (`test-pack-sync` 4 asserções, `test-rule-motor` 2) foi ajustado para comparar com o texto **pt**, que é o contrato do ADR-0031 — nenhuma asserção foi enfraquecida |
| F3 | 6 | Média | **A mutação M-I18N-1 não é discriminada pelo TC-I18N-2**, como o PLAN §5.1 previa: com `resolveLocale` devolvendo o tag cru, `b['pt-br']`/`b['ja-jp']` não existem e o bundle cai no arquivo **base** (que carrega o pt) — a mensagem sai idêntica e o caso passa. A allowlist e o fallback-ao-base convergem no caminho HTTP | Se a mutação fosse dada por "coberta pelo TC-I18N-2", a allowlist ficaria sem guarda no nível em que ela decide (`resolveLocale` puro) — e o PLAN registraria uma prova que não existe | Medido contra a bateria INTEIRA: a mutação **é** discriminada, por 3 casos da suíte pré-existente `test/lib/test-i18n-content.js` (normalização de variante regional, locale não suportado e locale lixo) — que é o nível certo para ela. O mapeamento correto (M-I18N-1 → `test-i18n-content`, não TC-I18N-2) fica registrado aqui; TC-I18N-2 continua valendo como guarda de ponta a ponta do comportamento observável |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
