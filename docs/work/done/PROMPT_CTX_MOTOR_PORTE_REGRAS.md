# PROMPT — M5: porte do corpus (32 regras) para content pack com afinidade por conector

**Ref:** [PLAN_CTX_MOTOR_PORTE_REGRAS.md](PLAN_CTX_MOTOR_PORTE_REGRAS.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); implementação de referência: `srv/packs/btp-audit-baseline.v1.json` (shape do pack), `srv/lib/pack-sync.js:236-307` (`ensureManagedMatrix`), `srv/lib/content-packs.js:126` (`assertValid`); corpus de origem: `sentinel/scripts/seed/rules-baseline.jsonl` (**cópia adaptada com fonte citada — NUNCA require cross-repo**).
**Pré-requisito:** M1/M2/M3/M-EXA executadas (pares em `docs/work/done/`) — verificar integração na ETAPA 0.
**Resultado:** `installContentPack('btp-auditlog-corpus')` cria **32** regras `origin:'PACK'` (28 evento + 4 agregação) e 1 matriz gerenciada **inativa** com `connectorType='AUDITLOG'`; com a matriz ativada e eventos semeados DEPOIS, rajada real produz achado de agregação no DEV; a matriz do pack **não** avalia fontes de outro conector; pack com chave fora do vocabulário é recusado na validação; `grep -rn "require.*sentinel" srv/ test/` → 0.

**Categoria de criticidade:** CRÍTICO (filtro de elegibilidade do classificador + caminho de install que pode instalar conteúdo inerte) — a seção `ATALHO DE VALIDAÇÃO PROFUNDA` permanece.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar padrões existentes; referências estruturais: `btp-audit-baseline.v1.json` (shape/textos), `pack-sync.js:236-307` (matriz gerenciada), o gate PACK×TABELA de `test/lib/test-normalize.js:160-175`.
2. **Zero breaking changes** — Packs existentes continuam instalando idênticos (TC-PORT-10); matriz com `connectorType` NULL avalia todas as fontes (comportamento atual); modo v1 discreto continua válido em pack.
3. **Leitura antes de escrita** — Ler o código antes de alterar. Linhas medidas em 2026-08-23; o arquivo evolui.
4. **Validação de premissas externas** — Todo recurso citado é verificado na ETAPA 0 antes da primeira linha de código.
5. **Findings** — Divergências e dívidas entram na tabela `FINDINGS E DÍVIDA TÉCNICA` durante a execução.
6. **Premissas de framework** — Nenhuma API nova de framework fora do padrão provado; a coluna nova segue o molde de `Sources.connectorType` (`db/schema.cds:186`).
7. **Contrato de retorno de lib externa** — decisor de linhas afetadas/violação de unicidade: `node_modules/@cap-js/sqlite/lib/SQLiteService.js:182-188` — DML devolve `{changes}` (HANA: `{rowCount}`/número), **nunca rows**; violações de unicidade chegam como erro mapeado por `srv/lib/errors.js` (`isUniqueViolation`) — é o que sustenta a idempotência do install.
8. **Tradução é RENAME, nunca reinterpretação** — a árvore portada preserva operadores, valores e composição; só `field`/`groupBy` mudam, pela tabela de `docs/api/01_Motor_de_Regras.md:151-164`. Campo sem equivalente = regra FORA (as 24), nunca adaptação silenciosa.
9. **Afinidade nunca cala detecção na dúvida** — o filtro só pula matriz quando **ambos** os lados são conhecidos e diferem; fonte com `connectorType` NULL é avaliada (PLAN §3.5). Falso negativo por filtro é o defeito M-PORT-5.
10. **Conteúdo inerte é o pior modo de falha** — regra instalada cuja `definition` se perdeu no caminho é alarme que nunca toca (ADR-0022, Contexto); toda etapa que toca install/validação prova o caminho com regra de AGREGAÇÃO, não só com regra de evento.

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

O motor (M1–M-EXA) está completo e sem consumidor de conteúdo. O PLAN fixa: 32 regras portáveis (todas do conector AUDITLOG), 1 pack = 1 matriz = 1 conector (P9), `baselineProtected:false` (P2), cooldown por criticidade (P3), textos curtos pt+en (P4), mapa P0–P3→CRITICAL..LOW (P7). A frente corrige de passagem os dois defeitos de contrato do caminho do pack (§0.1 do PLAN) e cria a afinidade por conector (coluna nova + filtro). Este PROMPT executa.

---

## ETAPA 0 — Re-validação de premissas + derivação das 32 (Complexidade: Média — bloqueador)

**Arquivos:** somente leitura + scripts descartáveis no scratchpad.

PLAN e PROMPT redigidos em 2026-08-23. Execução >7 dias depois → re-validar todos os greps e abortar/atualizar em divergência.

### 0.1 Pré-requisitos integrados

```bash
grep -n "AGGREGATE_CONTRIBUTIONS" srv/lib/classifier.js   # M-EXA presente (≥3)
git diff HEAD -- srv/lib/classifier.js | grep -q . && echo "WORKING TREE DIVERGE DE HEAD"
```

- Working tree divergindo (frentes anteriores não commitadas) → prosseguir com warning se as âncoras de 0.2 casarem, registrando F1.

### 0.2 Ancoragem no alvo

- [ ] `ls sentinel/scripts/seed/rules-baseline.jsonl` (a partir da pasta-mãe dos repos) → existe; `wc -l` → 56.
- [ ] `grep -n "compile(rule)" srv/lib/content-packs.js` → `:126`± (o defeito 1 — compila a regra crua).
- [ ] `grep -n "definition" srv/service.js | grep -n "124[0-9]\|125[0-9]\|126[0-9]\|127[0-9]\|128[0-9]"` → **0 no INSERT do install** (o defeito 2 — descarta).
- [ ] `grep -n "normalizeValue(rule.definition)" srv/lib/pack-sync.js` → `:453`± (o sync grava — a divergência install×sync).
- [ ] `grep -c "connectorType" db/schema.cds` → só em `Sources` (a coluna de `RuleMatrices` é nova); `grep -n '"connectorType": "AUDITLOG"' srv/catalog/system-types.v1.json` → presente (valor canônico).
- [ ] `grep -n "rule.field, 'eventType'" test/lib/test-watchdog.js` → TC-WDG-10 na forma atual (`:374`±).
- [ ] `grep -n "btp-audit-baseline" test/integration/test-error-locale.js` → TC-I18N-10 hardcoded (`:167`±).
- [ ] `ls srv/packs/` → 2 arquivos (o novo será o 3º).

### 0.3 Derivação das 32 (script — a lista NÃO existe em arquivo)

Script no scratchpad: para cada linha do `rules-baseline.jsonl`, extrair os `field` da árvore (`when` recursivo + `aggregate.groupBy`/`distinctField`) e cruzar com a tabela de tradução (`docs/api/01_Motor_de_Regras.md:151-164`). Portável = todos os campos têm equivalente. **Esperado: exatamente 32 (28 event + 4 aggregate)** — divergência é PARADA (premissa caiu). Gravar a lista derivada (ruleId → campos → traduções) no scratchpad: ela alimenta a ETAPA 5 e vira fixture do teste na ETAPA 7.

### 0.4 `valueField` nas 32 (R6 do PLAN)

O corpus tem 3 regras com `valueField`. Medir se alguma está entre as 32; se estiver, conferir que o operador é um dos 6 que o suportam no produto (`eq/neq/gt/gte/lt/lte` — `docs/api/01_Motor_de_Regras.md:181`). Fora do conjunto = PARADA (contrato divergente).

**Runtime:** o script de 0.3 É runtime desta etapa — output concreto: `32 portáveis (28 event + 4 aggregate)` + os 4 nomes das aggregate (`AUTH_CLIENT_AUTH_FAILED_BURST`, `MASS_ROLE_REVOKE`, `MASS_SUBACCOUNT_DELETE_PROD`, `MASS_USER_DELETE`, sufixo `_AUDITLOG`).

---

## ETAPA 1 — Coluna `RuleMatrices.connectorType` (Complexidade: Baixa)

**Arquivos:** `db/schema.cds`

Inserir a coluna do PLAN §2 (comentário incluído) em `RuleMatrices`, no molde de `Sources.connectorType` (`:186`).

### Validação da Etapa 1

**Estática:**

- [ ] `npx cds compile db/ --to sql | grep -A20 "CREATE TABLE mav_context_RuleMatrices" | grep -c connectorType` → 1
- [ ] `npm run build` → `[check-build] OK`; `tar -tzf gen/mtx/sidecar/_main/resources.tgz | grep -c RuleMatrices` → ≥1 (a migração viaja — R7)

**Runtime:** n/a (only static) — coluna sem consumidor até a ETAPA 4.

---

## ETAPA 2 — `assertValid`: árvore + vocabulário (Complexidade: Média)

**Arquivos:** `srv/lib/content-packs.js`, call sites de `assertValid`

PLAN §4.1: `compile(rule.definition ? rule.definition : rule, { knownKeys })`; `assertValid` ganha `knownKeys` como parâmetro (os call sites passam `chavesDoVocabulario()` — localizar todos por grep). Validar também `pack.connectorType` quando presente: valor tem de existir no catálogo de system-types (`srv/catalog/system-types.v1.json`) — recusa nomeando o valor.

### Validação da Etapa 2

**Estática:** `grep -n "knownKeys" srv/lib/content-packs.js` → assinatura E uso no compile; `grep -rn "assertValid(" srv/ | grep -v content-packs` → todos os call sites passando o vocabulário.

**Runtime:**

- [ ] Smoke descartável: pack fake com `definition` de agregação válida → aceito; com `groupBy: ['nao-existe']` → **recusado nomeando a chave**; com `when` no topo sem `field` → recusado (não silencioso).

---

## ETAPA 3 — `installContentPack` grava a árvore (Complexidade: Média)

**Arquivos:** `srv/service.js`

PLAN §4.2: `definition: packs.normalizeValue(rule.definition)` no INSERT de Rules; snapshot v1 de RuleVersions montado pelo **mesmo** `buildDefinition` do `publish` do pack-sync (caminho único — install e sync não podem voltar a divergir).

### Validação da Etapa 3

**Estática:** `grep -n "definition" srv/service.js` no bloco do install → presente no INSERT **e** no snapshot; `grep -n "buildDefinition" srv/service.js srv/lib/pack-sync.js` → o mesmo caminho.

**Runtime:**

- [ ] Smoke (cds.test): instalar pack fake com 1 regra de agregação → `Rules.definition` não-nulo E `RuleVersions.definition` contendo `"aggregate"` — **este é o smoke anti-inerte da Diretiva 10**.

---

## ETAPA 3b — `revertRule`: guarda de conteúdo gerenciado + espelhamento fiel (Complexidade: Média)

**Arquivos:** `srv/service.js`

Etapa **acrescentada em 2026-08-23**: a decisão que a `DT-CTX-REVERT-PACK-GUARD-01` esperava foi tomada pelo operador — **reverter regra PACK a uma versão anterior do próprio pack CONTA como customização** (numa matriz gerenciada só ativo/inativo é do cliente; a via de recuperação é copiar a regra para uma USER e reverter *nela*, já que as versões antigas continuam registradas). A etapa entra nesta entrega porque é ela que multiplica a exposição: 32 regras PACK **não-protegidas** (P2) em modo **árvore**.

Dois defeitos medidos com probe (`test/integration/_probe-revert.js`, descartável):

1. **Guarda ausente** — revert de regra `origin:'PACK'` não-protegida é **ACEITO** e reescreve `CONTENT_FIELDS` (`value` voltou de `x2` para `x1`). O `UPDATE(Rules)` interno do handler é programático: não passa pelo `before(UPDATE, Rules)` onde `recusaConteudoManaged` vive.
2. **Espelhamento infiel** — o `UPDATE` da linha grava `field/operator/value/criticality/cooldownMinutes/notify` e **não grava `definition`**: revertida uma regra de ÁRVORE, a v3 publicada carrega a árvore da v1 mas **a linha continua na v2** (medido). O próximo `publishMatrix` monta o snapshot por `buildDefinition(rule)`, que lê `Rules.definition` — a reversão se desfaz sozinha. Medido também: `UPDATE.set({campo: undefined})` grava **NULL** (não ignora), então o caminho inverso (reverter para versão v1-discreta uma linha que virou árvore) deixaria os DOIS modos na mesma linha, o que a ADR-0033 r.2 proíbe e o guard de modo não pega (programático).

Correção: recusar quando `rule.origin === 'PACK'` com o **mesmo** erro tipado do `recusaConteudoManaged` (`rulePackContentImmutable`) — mesma dimensão, mesma mensagem, nada de código de erro novo; e o espelhamento passa a gravar a definição **e** limpar o modo oposto, derivando os campos da própria `definition` revertida (um modo por linha).

### Validação da Etapa 3b

**Estática:** `grep -n "origin === 'PACK'" srv/service.js` → presente no handler de `revertRule` (guarda) **e** o call site é o próprio handler; `grep -n "definition" srv/service.js` no bloco do revert → o `UPDATE` da linha grava a árvore.

**Runtime:**

- [ ] `node test/integration/test-rule-motor.js` → 0 fail (TC-M-REV existente continua verde — regra USER v1 reverte como antes)
- [ ] TC-PORT-13/14 na ETAPA 7: revert de regra PACK → 403 `rule_pack_content_immutable`; revert de regra USER de ÁRVORE → `Rules.definition` volta à v1 (hoje **não volta** — o discriminador falha sem o fix)

---

## ETAPA 4 — Afinidade por conector (Complexidade: Média)

**Arquivos:** `srv/lib/pack-sync.js`, `srv/lib/classifier.js`

PLAN §4.4: `ensureManagedMatrix` grava `connectorType: pack.connectorType ?? null` (criação E migração); `loadEligibleMatrices` lê `Sources.connectorType` da fonte (1 SELECT por execução) e filtra com a semântica da Diretiva 9.

### Validação da Etapa 4

**Estática:** `grep -n "connectorType" srv/lib/pack-sync.js srv/lib/classifier.js` → escrita na matriz (guarda) E filtro no classifier (call site).

**Runtime:**

- [ ] `node test/integration/test-rule-motor.js` → 0 fail (matrizes existentes com NULL seguem avaliando — retrocompat antes dos casos novos).

---

## ETAPA 5 — O pack: 32 regras traduzidas (Complexidade: Alta)

**Arquivos:** `srv/packs/btp-auditlog-corpus.v1.json`

A partir da lista derivada na 0.3: cabeçalho (`packId: "btp-auditlog-corpus"`, `connectorType: "AUDITLOG"`, `baselineProtected: false` com a justificativa na `description`, ordem editorial do PLAN §3.3 — agregação primeiro, depois evento por família, criticidade decrescente); por regra: `ruleKey` kebab-case do `ruleId`, `name`/`description` pt+en (P4 — curtos, operacionais), `definition` com a árvore traduzida (Diretiva 8), `criticality` (P7), `cooldownMinutes` (P3), `notify` do corpus. Fonte citada por regra: campo `source` com `ruleId` + arquivo de origem? **Não** — comentário não existe em JSON: a citação vive num bloco `"_source"` por regra (`{"_source": "sentinel/scripts/seed/rules-baseline.jsonl ruleId=<ID>"}`) SE o `assertValid` tolerar campos extras (conferir na ETAPA 2; se não tolerar, a proveniência vai em `docs/api/01_Motor_de_Regras.md` numa tabela ruleKey→ruleId).

### Validação da Etapa 5

**Estática:**

- [ ] `node -e "const p=require('./srv/packs/btp-auditlog-corpus.v1.json'); console.log(p.rules.length)"` → 32
- [ ] `grep -c '"definition"' srv/packs/btp-auditlog-corpus.v1.json` → 32; `grep -c '"aggregate"' …` → 4
- [ ] `grep -rn "require.*sentinel" srv/ test/` → **0**

**Runtime:**

- [ ] Smoke (cds.test): `assertValid` do pack real → verde; `installContentPack` → 32 regras + matriz com `connectorType='AUDITLOG'`, 32 vínculos na ordem do arquivo, inativa.

---

## ETAPA 6 — Guardas de catálogo estendidas (Complexidade: Média)

**Arquivos:** `test/lib/test-watchdog.js`, `test/integration/test-error-locale.js`

TC-WDG-10: para regra com `definition`, compilar e validar as chaves do `when`/`groupBy` contra o vocabulário emitido (mantendo a checagem atual para as discretas). TC-I18N-10: iterar `packs.catalog()`.

### Validação da Etapa 6

**Runtime:** `node test/lib/test-watchdog.js` → 0 fail; `node test/integration/test-error-locale.js` → 0 fail (o pack novo agora É coberto pelos dois).

---

## ETAPA 7 — Bateria TC-PORT + mutações (Complexidade: Alta)

**Arquivos:** `test/lib/test-pack-corpus.js` (NOVO)

TC-PORT-1..12 do PLAN §5.1 (a derivação da 0.3 vira o TC-PORT-1; TC-PORT-11/12 provam a afinidade) **+ TC-PORT-13/14 da ETAPA 3b** (revert de regra PACK recusado; revert de regra USER de árvore restaura `Rules.definition`). Mutações com revert por hash:

| # | Mutação (reverter após cada) | Caso que TEM de falhar |
|---|---|---|
| M-PORT-1 | `assertValid` volta a compilar a regra crua | TC-PORT-2 |
| M-PORT-2 | install volta a descartar `definition` | TC-PORT-4 |
| M-PORT-3 | remover `knownKeys` da validação | TC-PORT-3 |
| M-PORT-4 | trocar uma chave traduzida pela de origem | TC-PORT-3/7 |
| M-PORT-5 | remover o filtro de afinidade | TC-PORT-11 |
| M-PORT-6 | remover a guarda de `origin PACK` do `revertRule` | TC-PORT-13 |
| M-PORT-7 | `revertRule` volta a não gravar `definition` na linha | TC-PORT-14 |
| M-PORT-8.0 | o pack: `plat-subaccount-create` volta a `isSystemUser eq ""` | TC-PORT-16 |
| M-PORT-8.1 | o pack: `int-iflow-deploy` volta ao literal com escape A MAIS | TC-PORT-16 |
| M-PORT-8.2 | o pack: `cred-dest-cert-upload` volta ao literal com escape A MENOS | TC-PORT-16 |
| M-PORT-9 | `scan.js` deixa de repassar `connectorType` à classificação | TC-PORT-15 |
| M-PORT-10 | `copyRule` volta a não copiar `definition` | TC-PORT-17 |
| M-PORT-11 | a guarda de procedência (`origin`/`baselineProtected`) vira no-op | TC-PORT-18 |
| M-PORT-12 | o `trim` de `connectorType` some do handler de `Sources` | TC-PORT-19 |
| M-PORT-13 | o espelhamento do revert deixa de limpar o modo oposto | TC-PORT-14 |

### Validação da Etapa 7

**Runtime:** `node test/lib/test-pack-corpus.js` → `<N> ok, 0 fail`; cada mutação exit 1 no caso esperado; hash idêntico após cada revert; `npm test` → 0 fail (baseline 52+1 suítes).

---

## ETAPA 8 — Docs de API + requests (Complexidade: Baixa)

**Arquivos:** `docs/api/01_Motor_de_Regras.md`, `docs/api/requests/01_motor_de_regras.http`

O pack novo (o que contém, a afinidade por conector e a semântica NULL da Diretiva 9), o caminho instalar→ativar, e a proveniência ruleKey→ruleId se não coube no JSON (ETAPA 5). Requests: `installContentPack` + `setMatrixActive` do corpus. Sem env var nova — sem registro de parâmetros.

### Validação da Etapa 8

**Estática:** `grep -n "btp-auditlog-corpus" docs/api/01_Motor_de_Regras.md docs/api/requests/01_motor_de_regras.http` → ≥1 em cada; `npm run lint:docs` → exit 0.

**Runtime:** n/a (only static) — documentação.

---

## ETAPA 9 — Validação consolidada + DEV (Complexidade: Alta)

**Arquivos:** somente execução.

Registrar o baseline do HEAD antes de atribuir falhas a esta entrega.

**Runtime (obrigatória):**

- [ ] `npm test` → 0 fail; `npm run lint` → 0 erros
- [ ] **Build/deploy** — SCHEMA CHANGE: `npm run build` com `[check-build] OK`; `mbt build` guardando o exit status ANTES de qualquer pipe; `tar -tzf` conferindo a coluna nova no DDL empacotado; `cf deploy`; **conferir o binário no droplet** (`grep -c connectorType /home/vcap/app/srv/lib/classifier.js` → ≥1) antes de qualquer probe (pitfalls §4.14 e as 3 variantes medidas em 2026-08-23: sessão expirada, rede no upload, start parcial — em todas o exit de superfície mentiu)
- [ ] **Cadeia §5.2 do PLAN no droplet** — 6 elos com outputs reais: pack no catálogo; 32 regras `ORIGIN='PACK'` por SQL; `RULEVERSIONS.DEFINITION LIKE '%aggregate%'` → **4** (inverte a R5 da M3); matriz com `CONNECTORTYPE='AUDITLOG'`, 32 vínculos, inativa; **ativar → semear rajada DEPOIS → 1 achado** com evento-gatilho; evidência pelo livro de contribuições
- [ ] **Elo de afinidade**: fonte de conector divergente (ou `connectorType` forjado numa fonte de teste) com evento idêntico → a matriz do corpus **não** avalia (0 achados, e o log do classifier não a lista para essa fonte)

---

## ETAPA 10 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/*`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/ROTEIRO_IMPLEMENTACAO.md`, `docs/work/PLAN_CTX_MASTER.md`, este PROMPT + PLAN.

> Operações git NUNCA são etapa — são exclusivas do operador humano.

### 10.1 Dívidas

- [ ] `DT-CTX-REVERT-PACK-GUARD-01`: **fechada nesta entrega** (a decisão do operador chegou em 2026-08-23 — revert de regra PACK conta como customização; a ETAPA 3b implementa). Fechar pelo protocolo do `/close-dt`: entrada na RESOLVIDA **primeiro** (guarda + call site, teste discriminador provado, prova em runtime), depois **remoção** da CONSOLIDADA e da PENDENTES — nunca tachadura — com a contagem `— N DTs` do heading atualizada.
- [ ] DTs novas de execução (se houver) nascem nos dois registries no mesmo ato.
- [ ] Se a `DT-VALIDATION-RUNTIME-PENDING-06` (M-EXA) ainda estiver aberta quando esta etapa rodar: **não** é desta entrega — permanece intocada.

### 10.2 Roadmaps + arquivamento

- [ ] ROTEIRO: blockquote da M5 executada (a onda do motor fica só com M4); master §346 idem.
- [ ] Mover o par para `docs/work/done/` (com nota de fecho no PLAN: `Status: Executado` + blockquote do que a execução ensinou), relink (`grep -rln "work/PROMPT_CTX_MOTOR_PORTE_REGRAS\|work/PLAN_CTX_MOTOR_PORTE_REGRAS" docs/ srv/ test/ | grep -v done` → 0), `npm run gen:index` e `npm run lint:docs` → exit 0.

### Validação da Etapa 10

- [ ] `ls docs/work/done/PROMPT_CTX_MOTOR_PORTE_REGRAS.md docs/work/done/PLAN_CTX_MOTOR_PORTE_REGRAS.md` → presentes; ausentes de `docs/work/`
- [ ] `grep -rn "DT-CTX-REVERT-PACK-GUARD-01" docs/debt/` → **0** (removida, não tachada); `grep -c "DT-CTX-REVERT-PACK-GUARD-01" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥1

**Runtime:** n/a (only static) — registries e arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação + derivação das 32 por script (bloqueador) | Média | leitura + scratchpad |
| 1 | Coluna `RuleMatrices.connectorType` | Baixa | `db/schema.cds` |
| 2 | `assertValid`: árvore + vocabulário | Média | `content-packs.js` |
| 3 | Install grava `definition` (caminho único com o sync) | Média | `service.js` |
| 3b | `revertRule`: guarda PACK + espelhamento fiel da árvore | Média | `service.js` |
| 4 | Afinidade: pack-sync + filtro no classifier | Média | `pack-sync.js`, `classifier.js` |
| 5 | O pack: 32 regras traduzidas + textos pt/en | Alta | `btp-auditlog-corpus.v1.json` |
| 6 | TC-WDG-10 estendido + TC-I18N-10 generalizado | Média | 2 suítes existentes |
| 7 | TC-PORT-1..12 + mutações M-PORT-1..5 | Alta | `test-pack-corpus.js` |
| 8 | Docs de API + requests | Baixa | `docs/api/` |
| 9 | Consolidada + deploy DEV + cadeia (ativar ANTES de semear) | Alta | somente execução |
| 10 | Registries + roadmaps + arquivamento | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 3b → 4 → 5 → 6 → 7 → 8 → 9 → 10 (2/3/3b/4 são independentes entre si após a 1; 5 depende de 0+2+3; 6-7 dependem de 5).

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Baixa | Working tree diverge do HEAD em 85 arquivos (M1/M2/M3/M-EXA entregues e ainda não commitadas pelo operador) | A verificação "pré-requisito INTEGRADO" não pode se apoiar em `git log`; as âncoras de 0.2 casaram uma a uma e sustentam a premissa | Prosseguido com warning, conforme a própria ETAPA 0.1 prevê |
| F2 | 3b | **Alta** | `revertRule` **não grava `definition`** na linha: revertida uma regra de ÁRVORE, a versão publicada carrega a v1 e `Rules.definition` continua na v2 (medido pelo probe, elos [3]/[5]/[6]) | O `publishMatrix` seguinte monta o snapshot por `buildDefinition(rule)`, que lê `Rules.definition` — **a reversão se desfaz sozinha**. Atinge em cheio a via de customização sancionada pelo operador (copiar a regra PACK para USER e reverter *nela*), que com as 32 regras de árvore vira o caminho normal | ETAPA 3b: o espelhamento grava a definição revertida e limpa o modo oposto; TC-PORT-14 + mutação M-PORT-7 |
| F3 | 3b | Média | `UPDATE.set({campo: undefined})` grava **NULL** (medido, elo [9]) — não é ignorado | Reverter para versão v1-discreta uma linha que virou árvore gravaria as discretas **sem** limpar `definition`: os dois modos na mesma linha, que a ADR-0033 r.2 proíbe e o guard de modo não pega (o `UPDATE` é programático e não passa pelo `before`) | Mesma correção da ETAPA 3b: um modo por linha, derivado da definição revertida |
| F4 | 2 | **Alta** | O gate de vocabulário da ADR-0034 **não cobria a folha do `when`** — só `aggregate.groupBy`/`distinctField`. Medido: `compile({when:{all:[{field:'nao-existe',…}]}}, {knownKeys: vocab})` era **ACEITO** | Vale em TODOS os call sites, inclusive os 5 de escrita do service que já passavam `knownKeys`. `field` é resolvido por lookup PLANO: chave inexistente nunca casa evento nenhum — a regra é aceita, publicada, avaliada a cada evento e **cala para sempre**. A mitigação R2 do PLAN ("gate de vocabulário no `assertValid`") seria **inerte** para o caso que o porte torna provável: um `field` do vocabulário de origem esquecido na tradução | `assertShape` passa a receber `knownKeys` pelo `state` e recusa `field` **e** `valueField` fora do vocabulário (`srv/lib/rule-evaluator.js`); `assertValid` ganha default REAL do vocabulário, não opcional. TC-PORT-3 cobre os três lugares; M-PORT-3/4 discriminam |
| F5 | 2 | Média | Regra de pack com `when`/`aggregate` **no TOPO** (fora de `definition`) era **aceita** pelo `assertValid` — e o install lê a árvore de `definition`, que fica vazia | É a armadilha da Opção B do PLAN §3.1 viva como shape de ENTRADA: passa na validação e instala a regra inerte, com a condição perdida em silêncio. Também não havia recusa para `definition` + `field/operator/value` na mesma regra (ADR-0033 r.2) | `assertValid` recusa nomeando: `'when' no topo — a árvore vive dentro de 'definition'` e `'definition' e field/operator/value na mesma regra` |
| F6 | 10 | Baixa | A `DT-CTX-REVERT-PACK-GUARD-01` estava ativa na CONSOLIDADA mas **nunca constou da DIVIDAS_PENDENTES** — o índice priorizado estava dessincronizado do registro canônico | Uma DT bloqueada por decisão invisível na view de trabalho: ninguém a veria para decidir. A auditoria das 12 DTs restantes não achou outra órfã | Fechada pela própria remoção; a auditoria (`DTs da CONSOLIDADA ausentes de PENDENTES e REPRESADAS` → **nenhuma**) fica como o comando que detecta a recorrência |
| F7 | 10 | Baixa | Tachadura pré-existente na CONSOLIDADA (linha 59, de 2026-08-08): o gatilho da DT de purge-sweep traz o texto antigo riscado + a explicação do que estava errado | Contraria a invariante 12b (procedimento se escreve na voz do que fazer, nunca na voz da correção). **Não é desta entrega** e mexer no texto de outra DT mudaria o sentido do gatilho — registrado, não corrigido | Decisão do operador: reescrever a linha mantendo só o gatilho novo, ou manter a arqueologia |
| F8 | 4 | **Alta** | **O filtro de afinidade nascia inerte no regime PULL.** `Sources.connectorType` é **push-only** por decisão da ADR-0023 (`db/schema.cds`: "Regime PUSH apenas… no PULL o tipo vive na property `MAV.connectorType` da destination e esta coluna fica NULL"); no PULL o tipo é resolvido **por varredura** em `srv/connectors/scan.js:164` e nunca persistido | Ler só a coluna deixava o mecanismo desligado exatamente no regime principal: a matriz `AUDITLOG` avaliaria fonte de qualquer conector. **Meus próprios testes passavam porque a fixture gravava a coluna direto** — estado que o produto nunca produz numa fonte pull. Achado pela revisão adversarial e confirmado por leitura do schema e do scan | O tipo passa a viajar pela cadeia: `classifyPending` aceita `connectorType` e `loadEligibleMatrices` usa `informado ?? coluna ?? null`; `scan.js` repassa o valor já resolvido — sem chamada de rede nova e sem segunda fonte de verdade. **TC-PORT-15** (novo, em `test-scan-pipeline.js`) é o teste do CALL SITE; TC-PORT-11 ganhou âncora anti-vácuo e TC-PORT-11b cobre o regime push |
| F9 | 5 | **Alta** | **Três regras nasciam permanentemente MUDAS** — `plat-subaccount-create` (`isSystemUser eq ""`, valor que o normalizador nunca emite), `int-iflow-deploy` (literal com uma barra invertida A MAIS) e `cred-dest-cert-upload` (uma A MENOS) | A Diretiva 8 mandava preservar `value` byte a byte, e isso está certo para o NOME do campo — mas `attributes`/`secData` entram como estrutura-em-string (ADR-0034 r.2) e o **encoding** difere do motor de origem: quando `attributes[].new` é texto simples as aspas ficam simples, quando é JSON aninhado ficam escapadas. Erra nos dois sentidos. A regra instala, publica, é avaliada a cada evento e **cala** | Corrigidas contra o payload REAL de cada regra, com o motivo registrado no gerador. **TC-PORT-16** (novo) passa 29 payloads de referência pelo normalizador do produto e exige o veredito esperado — 27 positivos e 2 negativos que o catálogo documenta como não-casos. Mutações **M-PORT-8.0/8.1/8.2** devolvem cada valor morto e o caso nomeia a regra |
| F11 | 8 | Média | A request nova da coleção filtrava `RuleVersions` por `contains(definition, 'aggregate')` — `definition` é `LargeString`/NCLOB, e o pitfall §3.1b do próprio repo proíbe predicado sobre LOB | Copiar essa request num tenant HANA daria erro de banco no primeiro uso. Achado pela revisão adversarial sobre a doc que **eu** acabara de escrever | Trocada por um filtro sobre `pack_packId` (String), com o motivo na própria request. Varredura confirmou que não há outro predicado sobre coluna LOB nas requests nem no código desta entrega |
| F12 | — | Baixa | O vocabulário glosa `onBehalfOf` como "delegação" (`docs/api/01_Motor_de_Regras.md`), mas no payload de Audit Log do BTP esse campo carrega o **UUID do principal que agiu** — é o que torna correta a comparação `onBehalfOf == targetUserId` das duas regras de autoatribuição | A regra está certa (o catálogo de origem mede contra snapshot real: linha self e a seguinte não-self). Quem confunde é a glosa de uma palavra, que pode levar um autor de regra futura a usar o campo errado | Não corrigido: a glosa é conteúdo da M2 (catálogo de atributos). Decisão do operador — vale um adendo em `listRuleAttributes` dizendo que na porta AUDITLOG este campo é o ator |
| F13 | 7 | Baixa | Três regras (`access-principal-grant-self`, `access-principal-revoke-self`, `int-keystore-backup`) **não têm payload de referência** no catálogo de origem, então o TC-PORT-16 não as prova ponta a ponta | São as únicas 3 cujos literais não estão ancorados em evento real. Mitigação parcial: os literais de `objectTypeNorm` que elas usam já são exercitados por regras irmãs com payload | Registrado. Quando um payload dessas aparecer no DEV, entra na fixture e o TC-PORT-16 passa a cobrir 32/32 |
| F14 | 3b | **Alta** | **`copyRule` não copiava `definition`.** Copiar qualquer regra do corpus (todas de árvore) produzia uma regra com os DOIS modos vazios — sem condição nenhuma — e ainda discordando do próprio snapshot v1, que é montado da regra ORIGINAL | Atinge exatamente a **via sancionada pela decisão do operador**: conteúdo de pack é imutável, e quem precisa customizar ou restaurar versão antiga copia e mexe na cópia. Uma cópia vazia transforma a única saída num beco. Era invisível enquanto todo pack era v1 discreto — o primeiro pack em modo árvore torna o defeito o caso NORMAL | `definition: rule.definition` no INSERT da cópia; **TC-PORT-17** exige a árvore E o bloco `aggregate` na cópia e a concordância linha↔snapshot; mutação **M-PORT-10** |
| F15 | 3b | **Alta** | **A guarda de conteúdo gerenciado era contornável por um PATCH de uma linha.** `origin` não está em `CONTENT_FIELDS`, então `PATCH Rules(id) {origin:'USER'}` era **ACEITO** numa regra do pack; a partir dali PATCH de conteúdo e `revertRule` passavam, com `pack_packId` ainda apontando para o pack (o sync passaria a brigar com a linha) | O discriminador da guarda era gravável por quem ela restringe. Vale para as TRÊS superfícies da família ADR-0022, não só a que esta entrega fechou — fechar a DT declarando "imutável" com esse bypass aberto seria declarar fechado o que não está | `origin`/`baselineProtected` recusados no UPDATE de `Rules`, mesmo tratamento que `RuleMatrices` já dá à procedência dela; **TC-PORT-18** prova a recusa **e** que o cliente não perdeu o kill-switch (`enabled` segue editável); mutação **M-PORT-11** |
| F16 | 4 | Média | `Sources.connectorType` era persistido **verbatim**: o guard de regime apara o valor só para consultar o registry e nunca reescreve a entrada — ao contrário de `destinationName`, aparado de propósito na mesma função | Reproduzido pela revisão: `POST /Sources {"connectorType":" S4_EVENTS "}` é aceito (201) e gravado com espaços; daí em diante o filtro de afinidade pula a matriz certa, a porta push devolve `connector_not_available` em toda entrega e a ingestão recusa o lote — com a fonte "criada com sucesso" | `trim` no mesmo laço do `destinationName`; **TC-PORT-19**; mutação **M-PORT-12** (a primeira tentativa falhou por fixture inválida — o XOR proíbe destination em fonte push — e foi refeita) |
| F17 | 7 | Média | **Duas asserções do meu próprio TC-PORT-14 eram tautológicas:** numa regra que sempre foi árvore, `field`/`value` já eram NULL, então exigi-los NULL passava com e sem o fix | A direção que importa — linha que MUDA de modo (v1 → árvore → revert para v1) — não tinha caso nenhum. E é justamente onde o pitfall §3.1c morde | Caso estendido com a transição de modo completa; mutação **M-PORT-13** (a primeira tentativa, trocar `null` por `undefined`, foi no-op **pelo próprio pitfall §3.1c** — refeita para omitir a chave do `SET`) |
| F10 | 0/5 | Média | O **seed** de onde a derivação parte e o **catálogo por regra** são duas fontes, e divergem: das 21 regras com definição canônica no catálogo, 20 batem e 1 (`plat-subaccount-create`) traz no seed um valor que o catálogo já corrigiu | Derivar só do seed importa conteúdo defasado sem sinal nenhum. A ETAPA 0 media portabilidade (campo × tabela), não atualidade | Diff catálogo × pack rodado na execução; a correção entrou no gerador. Para a próxima frente de porte, a derivação deve cruzar as DUAS fontes |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Desfecho |
|---|---|---|---|---|
| DT-CTX-REVERT-PACK-GUARD-01 | 3b | Pré-existente: `revertRule` era a terceira superfície de escrita de conteúdo gerenciado, sem guarda | 🟠 Média | **FECHADA** nesta entrega — a decisão que ela esperava (reverter regra de pack conta como customização) chegou do operador em 2026-08-23. [RESOLVIDA §20](DIVIDA_TECNICA_RESOLVIDA.md) |
| DT-CTX-PACK-SNAPSHOT-V1-SHAPE-01 | 3 | Install e sync publicavam `value` de `IN_LIST` em formas diferentes (array × string), e o `snapshotHash` da matriz passava a depender de COMO o tenant chegou ao conteúdo | 🟢 Baixa | **FECHADA** no mesmo dia — o operador decidiu alinhar o sync ao install (array é a forma canônica), única alternativa que converge; a forma é imutável na v1, então as outras congelariam a bifurcação por data de instalação. [RESOLVIDA §20](DIVIDA_TECNICA_RESOLVIDA.md) |
| DT-CTX-VOCAB-PORTA-UNICA-01 | 2 | O gate de vocabulário confere pertencimento à união das portas, não à porta declarada pelo pack | 🟢 Baixa | **DESCARTADA** por decisão do operador — endurecer o gate trataria como defeito de motor o que é entendimento de configuração na autoria da regra; o risco é consequência de um motor **agnóstico**, e recusar combinações improváveis embutiria política de conteúdo no núcleo. [RESOLVIDA §20](DIVIDA_TECNICA_RESOLVIDA.md) |
| `DT-VALIDATION-RUNTIME-PENDING-06` | — | Não é desta entrega (M-EXA): os elos F10/F11 seguem sem observação em HANA | 🟠 Média | **INTOCADA.** Tentada de novo em 2026-08-23 no ambiente recém-deployado — o caminho que a própria DT recomendava — e o probe travou 10 min pela terceira vez. Não foi declarada provada |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO (filtro de elegibilidade do classificador + install que pode gerar conteúdo inerte)

### Resumo de mudanças (factual)

- Coluna `RuleMatrices.connectorType` (NULL = todas as fontes); matriz gerenciada herda do pack; filtro em `loadEligibleMatrices`.
- `assertValid` compila `rule.definition` e valida chaves contra o vocabulário; `installContentPack` grava `definition` na regra e no snapshot (antes descartava).
- Pack novo `btp-auditlog-corpus` (32 regras: 28 evento + 4 agregação), `baselineProtected:false`, cooldown por criticidade.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Regras | `MAV_CONTEXT_RULES` do pack | 32 linhas, `DEFINITION` não-nulo em todas | `SELECT COUNT(*) FROM … WHERE PACK_PACKID='btp-auditlog-corpus' AND DEFINITION IS NOT NULL` → 32 |
| Snapshots | `MAV_CONTEXT_RULEVERSIONS` | 4 com bloco `aggregate` | `… WHERE DEFINITION LIKE '%aggregate%'` → 4 |
| Matriz | `MAV_CONTEXT_RULEMATRICES` | `CONNECTORTYPE='AUDITLOG'`, `ACTIVE=false` no install | SELECT direto |
| Filtro | `loadEligibleMatrices` | fonte de outro conector não recebe a matriz do corpus | elo de afinidade da cadeia |
| Detecção | rajada pós-ativação | 1 achado, gatilho correto, livro com a evidência | elo 5-6 da cadeia |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| @cap-js/sqlite (HANA equiv.) | `db.run(INSERT/UPDATE)` | `{changes}` / `{rowCount}`; violação de unicidade via `isUniqueViolation` | `node_modules/@cap-js/sqlite/lib/SQLiteService.js:182-188`; `srv/lib/errors.js` |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| Regra de agregação instalada e rajada sem achado | `definition` perdida no install (M-PORT-2) ou snapshot sem o bloco |
| Pack recusado com `'field' é obrigatório` | `assertValid` compilando a regra crua (M-PORT-1) |
| Regra portada nunca casa nada | chave sem tradução escapou do gate (M-PORT-3/4) — conferir contra a tabela |
| Fonte nova sem detecção do corpus | filtro de afinidade pulando com lado desconhecido (Diretiva 9 violada) |
| Achados de corpus em fonte de outro conector | filtro ausente/removido (M-PORT-5) |

### Comandos de smoke profundo

```bash
# 1) inércia: regra instalada sem árvore?
SELECT RULEKEY FROM MAV_CONTEXT_RULES WHERE PACK_PACKID='btp-auditlog-corpus' AND DEFINITION IS NULL;
# 2) snapshot da matriz carrega as 4 agregações?
SELECT COUNT(*) FROM MAV_CONTEXT_RULEVERSIONS WHERE DEFINITION LIKE '%aggregate%';
# 3) afinidade da matriz gerenciada
SELECT NAME, CONNECTORTYPE, ACTIVE FROM MAV_CONTEXT_RULEMATRICES WHERE ORIGIN='MAV';
```

### Cobertura runtime conhecida

- **Suíte default:** TC-PORT-1..12 (derivação, contratos do pack, afinidade, detecção via cds.test).
- **Opt-in / E2E:** cadeia §5.2 no DEV (6 elos + elo de afinidade).
- **Smoke manual obrigatório:** nenhum além da cadeia — ativação da matriz no DEV faz parte do elo 5.
