# PROMPT — Motor M1: a árvore `when` do Sentinel por cópia adaptada

**Ref:** [PLAN_CTX_MOTOR_DSL.md](PLAN_CTX_MOTOR_DSL.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); [ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) (dialeto + armazenamento); fonte da cópia: `sentinel/srv/lib/rule-evaluator.js` (repo irmão, leitura — nunca import); paridade: `sentinel/test/test-rule-evaluator.js`; [ADR-0024](../../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md).
**Pré-requisito:** F8a/F8b integradas (working tree); handlers de `Rules`, bundles i18n e guards de cobertura existentes (GUARDRAILS_CUD, I18N_BACKEND, GUARDS_COBERTURA em `done/`). Verificar na ETAPA 0.
**Resultado:** `dryRunRule` com `{"when":{"all":[{"field":"eventType","op":"contains","value":"rolecollection"},{"not":{"field":"actorId","op":"eq","value":"sb-mav"}}]}}` responde 200 com `matched` coerente; `{"when":{"any":[]}}` responde **400 `rule_definition_invalid`** nomeando `when.any`; os casos da suíte do Sentinel reproduzidos sobre a cópia dão **os mesmos vereditos** (exceções = só as correções da ADR r.3, nomeadas); `listRuleAttributes()` devolve as 12 chaves sem ponto; `snapshotHash` da matriz baseline **inalterado** após a entrega; a ADR-0033 termina **reescrita na forma atemporal e `Status: Aceita`**.

> **Criticidade: CRÍTICO** (motor de detecção — funcionalidade core; contrato de dados duradouro em histórico imutável; validação que decide o que entra no snapshot). A seção `ATALHO DE VALIDAÇÃO PROFUNDA` ao final permanece.

## Diretivas de Implementação

1. **Consistência de padrão** — Referências estruturais: o caminho v1 de `srv/lib/rule-evaluator.js` (permanece intacto), o registro de guards em `srv/service.js` (molde dos `before` existentes de `Rules`), `listSystemTypes` (`srv/service.js:1669`) para o handler de catálogo.
2. **Zero breaking changes** — Modo v1 congelado: enum `RuleOperator` sem diff, coerção lowercase intacta, `test/lib/test-rule-evaluator.js` verde **sem editar asserções v1**; todo snapshot publicado compila com veredito idêntico; `buildDefinition` de regra simples produz a **mesma string** de hoje.
3. **Leitura antes de escrita** — Ler o código antes de alterar. Linhas medidas em **2026-08-21**; o arquivo evolui.
4. **Validação de premissas externas** — Todo recurso citado verificado na ETAPA 0 antes da primeira linha de código.
5. **Findings** — Registrar divergências ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — API fora do padrão provado exige smoke antes do caminho de produção. Vale para o `ALTER … NULL` do relaxamento de `not null` no upgrade de tenant (ETAPA 3 confere o DDL gerado).
7. **Contrato da fonte da cópia** — O comportamento a preservar É o deste código (a "lib externa" desta entrega é o dialeto do Sentinel):

   ```js
   // sentinel/srv/lib/rule-evaluator.js:73-83 — composição
   if (Array.isArray(node.all)) return node.all.every(c => evaluateWhen(c, flat, ctx));
   if (Array.isArray(node.any)) return node.any.some(c => evaluateWhen(c, flat, ctx));
   if (node.not) return !evaluateWhen(node.not, flat, ctx);
   // :40 — valueField só em eq,neq,gt,gte,lt,lte; :126/:130 — lado ausente nunca casa
   // :36-37 — MAX_REGEX_LEN=500, MAX_FIELD_NAME_LEN=200; :157-159 — prefixo '(?i)' → flag 'i'
   // :144-148 — contains exige v != null; notContains casa v == null (ausência)
   // :194-196 — exists = v !== undefined && v !== null && String(v).trim() !== ''
   ```

   Consequências que controlam fluxo: a cópia preserva TUDO isso literalmente; os únicos diffs permitidos são a lista fechada da ADR r.3 (guarda de ausência em `eq`/`neq`; rejeições movidas para a ESCRITA) e a adequação de fronteira (logger, sem `aggregate`/`parseWindow`).
8. **Cópia, não reescrita** — Não renomear símbolos, não "melhorar" estrutura, não reorganizar o switch. Cada divergência da fonte fora da lista da ADR r.3 é defeito (TC-DSL-5/M-DSL-6 é a paridade executável que o prova).
9. **`snapshotHash` é sagrado** — Nenhuma matriz publicada pode mudar de hash por esta entrega (TC-DSL-12 byte a byte + elo 4 da cadeia). Se algum passo "precisar" mudar o JSON de regra simples, o passo está errado.
10. **ADR cravado na pedra** (AGENTS.md 12c) — A ETAPA 9 reescreve a ADR-0033 com Decisão autossuficiente e atemporal: sem narrativa comparativa, sem ancoragem em fotografia de cenário; fatos datados só no Contexto/Alternativas. Teste do 12c antes de promover o Status.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA; `completed` só com validação verde.
3. **Read antes de Edit, no MESMO turno.**
4. **Ao fechar cada etapa** — rodar o bloco de validação e reportar 1-2 linhas verbatim; falha trivial: corrigir e re-rodar sem consultar.
5. **PARE somente se** (lista fechada §10.2): grep da ETAPA 0 diverge; âncora inexistente; contrato real difere; falha não trivial; ambiguidade sem caminho conservador; invenção necessária; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar próximo passo, re-perguntar o que PLAN/PROMPT decidem.
7. **Deploy não é parada**; ambiente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<NN>` completa (o par não arquiva com ela aberta).
8. **RELATÓRIO FINAL** no formato §10.4; git nunca (operador).

## Contexto

O MCE avalia uma condição por regra; o Sentinel avalia uma árvore com 15 operadores validada por 56 regras de produção. A [ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) decidiu: dialeto idêntico por **cópia adaptada**, JSON autoritativo em `Rules.definition`, modo v1 preservado, validação estrutural na escrita (o defeito nº 1 da origem não é herdado). Este PROMPT executa o M1 e fecha promovendo a própria ADR — reescrita na forma atemporal — a Aceita, por autorização do operador (2026-08-21).

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em **2026-08-21**. Execução >7 dias depois: re-validar tudo e abortar/atualizar em divergência.

### 0.1 Âncoras do MCE

- [ ] `grep -n "OPERATORS\|const norm" srv/lib/rule-evaluator.js | head -5` → registry v1 nas linhas ~38-60; `grep -n "compile" srv/lib/rule-evaluator.js | head -3` → `compile()` existente.
- [ ] `grep -n "field.*String(60)\|operator.*RuleOperator\|not null" db/schema.cds | sed -n '1,6p'` → `field`/`operator` hoje `not null` (âncora do relaxamento).
- [ ] `grep -c "definition" db/schema.cds` → só `RuleVersions.definition`/`dryRun` (a coluna de `Rules` NÃO existe).
- [ ] `grep -n "function buildDefinition" srv/service.js srv/lib/pack-sync.js` → **2 hits** (a duplicação que a ETAPA 2 mata).
- [ ] `grep -n "before(\['CREATE', 'UPDATE'\], Rules" srv/service.js` → o handler onde o guard entra.
- [ ] `grep -n "CONTENT_FIELDS" srv/lib/content-packs.js` → a lista atual.
- [ ] `grep -rn "\.field\b" srv/lib/classifier.js srv/lib/matrices.js | head -8` → consumidores de `.field`/`.operator` (R7 do PLAN — anotar cada um; nenhum pode quebrar com `null`).
- [ ] `grep -rn "listRuleAttributes\|NORMALIZED_FIELDS\|rule-definition\|rule-attributes" srv/ docs/api/ | grep -v work/` → **0** (novos).
- [ ] `grep -rn "ADR-0015" srv/` → **3 hits** (as citações que morrem).

### 0.2 A fonte da cópia (repo irmão — leitura, nunca import)

- [ ] `wc -l ../sentinel/srv/lib/rule-evaluator.js` → ~444; ler INTEIRO antes da ETAPA 1.
- [ ] `grep -n "VALUE_FIELD_SUPPORTED_OPS\|MAX_REGEX_LEN\|(?i)" ../sentinel/srv/lib/rule-evaluator.js` → as constantes do contrato (Diretiva 7).
- [ ] `ls ../sentinel/test/test-rule-evaluator.js` → a suíte de paridade; ler os casos de operadores/árvore/valueField.
- [ ] `grep -rn "require.*sentinel" srv/ test/` → **0** agora e ao final (P8).

### 0.3 Linha de base no DEV (para o elo 4 da cadeia)

- [ ] Capturar `SELECT MATRIX_ID, VERSION, SNAPSHOTHASH FROM "<schema>".MAV_CONTEXT_MATRIXVERSIONS ORDER BY VERSION DESC` (probe do runbook §4.1 — **`.with(impl)` + `cds.emit('served')`**) e anotar o hash da baseline na tabela de findings.

**Runtime:** a 0.3 é a única medição; o resto é leitura.

---

## ETAPA 1 — A cópia adaptada + `assertShape` + wrapper (Complexidade: Alta)

**Arquivos:** `srv/lib/rule-evaluator.js`

1. **Copiar** `evaluateWhen` + `coerceStr` + constantes (`MAX_REGEX_LEN`, `MAX_FIELD_NAME_LEN`, `VALUE_FIELD_SUPPORTED_OPS`) da fonte, literal, com DOIS diffs e só eles: (a) `eq`/`neq` sem `valueField` ganham `if (v == null) return false;` (ADR r.3, comentado com a referência); (b) `_warn` alimenta o logger recebido no ctx (adequação de fronteira). Os ramos de `aggregate` NÃO entram.
2. **`assertShape(node, path, depth, counter)`** — novo, do MCE (PLAN §3.2): estrutura antes de folha; recusa com `invalidDefinition(\`${path}: <motivo>\`)` os casos da tabela (nó nulo, arrays vazios, 2+ composições, folha incompleta, operador fora do dialeto, `in` não-array, `value`+`valueField`, regex inválida/longa, profundidade > 8, nós > 100).
3. **`compile()`**: modo v1 → caminho atual intacto; árvore → `assertShape` + `{ field: null, operator: null, test: (ev) => evaluateWhen(def.when, ev, ctx) }`. Cabeçalho do módulo reescrito (dois modos; ADR-0033/0024; a citação ADR-0015 morre).

### Validação da Etapa 1

**Estática:** `node --check`; `grep -n "evaluateWhen\|assertShape" srv/lib/rule-evaluator.js` → definição + uso em `compile()`; `grep -c "ADR-0015" srv/lib/rule-evaluator.js` → 0.
**Runtime:** `node -e` com 3 árvores (all válida → true; `{"any":[]}` → throw com `when.any`; `valueField` ausente → false). Output esperado concreto nos 3.

---

## ETAPA 2 — Ponto único do snapshot (Complexidade: Média)

**Arquivos:** `srv/lib/rule-definition.js` (NOVO), `srv/service.js`, `srv/lib/pack-sync.js`

`buildDefinition` do PLAN §4.2; os dois consumidores importam; as duas cópias locais morrem.

### Validação da Etapa 2

**Estática:** `grep -rn "function buildDefinition" srv/` → **1 hit**; `grep -n "rule-definition" srv/service.js srv/lib/pack-sync.js` → 2 hits.
**Runtime:** `node -e`: `buildDefinition` de regra simples → `assert.strictEqual` com a string atual (capturada ANTES da mudança — é o guardião do snapshotHash); regra com `definition` → JSON com `when` e sem `field` de topo.

---

## ETAPA 3 — Schema (Complexidade: Média)

**Arquivos:** `db/schema.cds`

Coluna `definition : LargeString` + relaxamento `not null` de `field`/`operator` (PLAN §2, comentários incluídos — o guard de modo é citado no comentário).

### Validação da Etapa 3

**Estática:** `npx cds compile db --to sql | grep -i "RULES"` → `DEFINITION NCLOB` presente e `FIELD`/`OPERATOR` **sem** `NOT NULL`; `npm run build` com `[check-build] OK` (o resources.tgz leva o DDL aos tenants — schema change!).
**Runtime:** coberto pelo deploy da ETAPA 10.

---

## ETAPA 4 — Service: guard de modo, validação na escrita, action e catálogo (Complexidade: Alta)

**Arquivos:** `srv/service.js`, `srv/service.cds`

PLAN §4.3: guard de modo (exatamente um; batch-aware) + `compile()` no `before ['CREATE','UPDATE'] Rules` → `ruleDefinitionInvalid(detail)`; parâmetro `definition` em `UpsertSimpleRule`; `listRuleAttributes` + `type RuleAttribute`; as 2 citações ADR-0015 de `srv/service.js` morrem.

### Validação da Etapa 4

**Estática:** `npx cds compile srv/ --to sql > /dev/null`; `grep -n "ruleDefinitionInvalid" srv/service.js` → hit no `before`; `grep -rn "ADR-0015" srv/` → **0**; `node test/lib/test-error-contract-sync.js` → 0 fail.
**Runtime:** coberto por TC-DSL-15 (ETAPA 7).

---

## ETAPA 5 — Vocabulário exportado + catálogo derivado (Complexidade: Média)

**Arquivos:** `srv/connectors/normalize.js`, `srv/lib/rule-attributes.js` (NOVO)

`NORMALIZED_FIELDS` exportado e **consumido pelo mapper** (o objeto literal de `:177-190` vira iteração); catálogo derivado com i18n `{pt, en}` pelo helper existente.

### Validação da Etapa 5

**Estática:** `grep -n "NORMALIZED_FIELDS" srv/connectors/normalize.js srv/lib/rule-attributes.js` → definição + consumo.
**Runtime:** `node test/lib/test-normalize.js` (ou suíte equivalente existente) → 0 fail — o mapper iterando a lista produz o MESMO `normalized` de antes (comparação de fixture).

---

## ETAPA 6 — Packs (Complexidade: Baixa)

**Arquivos:** `srv/lib/content-packs.js`

`CONTENT_FIELDS` += `definition`; `normalizeValue` aceita objeto (`JSON.stringify`).

### Validação da Etapa 6

**Estática:** `grep -n "definition" srv/lib/content-packs.js` → na lista.
**Runtime:** `node test/lib/test-pack-sync.js` → 0 fail; `installContentPack` das 6 regras da baseline sem diff (TC-DSL-11 fecha na ETAPA 7).

---

## ETAPA 7 — Suítes TC-DSL-1..15 + mutações M-DSL-1..6 (Complexidade: Alta)

**Arquivos:** `test/lib/test-rule-dsl.js` (NOVO), `test/integration/test-rule-dsl-service.js` (NOVO)

Cenários do PLAN §5.1 — atenção aos três pilares: **TC-DSL-5** (paridade executável: reproduzir os casos da suíte da fonte, mesmos vereditos), **TC-DSL-6** (as únicas divergências deliberadas — ADR r.3 — nomeadas), **TC-DSL-12** (string do snapshot byte a byte). Mutações com revert por `git hash-object`; cada uma derruba exatamente o caso alvo (M-DSL-1..6 do PLAN).

### Validação da Etapa 7

**Estática:** `grep -c "TC-DSL-" test/` → 15.
**Runtime:** as 2 suítes novas + `test/lib/test-rule-evaluator.js` (sem edição de asserções v1) → 0 fail; 6 mutações DISCRIMINARAM com revert OK.

---

## ETAPA 8 — Docs de API (Complexidade: Baixa)

**Arquivos:** `docs/api/01_Motor_de_Regras.md`, `docs/api/00_Contrato_de_Erro.md`, `docs/api/requests/01_motor_de_regras.http`

Os DOIS modos com a tabela de semântica de ausência por operador; regime de `regex` por modo; `listRuleAttributes`; linha de `rule_definition_invalid` no §6 do contrato; `.http` com árvore válida, rejeitada e catálogo.

### Validação da Etapa 8

**Estática:** `grep -c "rule_definition_invalid" docs/api/00_Contrato_de_Erro.md` → ≥1; `node test/lib/test-error-contract-sync.js` → 0 fail; `npm run gen:index && npm run lint:docs` → exit 0.
**Runtime:** n/a (only static) — documentação.

---

## ETAPA 9 — ADR-0033: reescrita atemporal + Aceita (Complexidade: Média)

**Arquivos:** `docs/architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md`, `docs/architecture/adr/README.md`

Reescrever a ADR pelo invariante **AGENTS.md 12c** (autorização do operador, 2026-08-21):

1. **Decisão** autossuficiente: as 4 regras declaradas como norma do produto (dialeto com os 15 operadores nomeados e suas semânticas; armazenamento; validações de escrita; fronteiras) — **sem** "o Sentinel faz…", **sem** "antes X, agora Y", sem depender de arquivo externo para nenhuma frase valer. Teste do 12c: remover toda referência externa da Decisão não derruba frase alguma.
2. Fatos datados, medições e a proveniência (motor de origem, corpus, healthcheck) permanecem **só** no Contexto e nas Alternativas.
3. Consequências como propriedades da decisão (não comparações).
4. `Status: Aceita — 2026-08-21` + linha do índice do README atualizada (`Proposta` → `Aceita`).

### Validação da Etapa 9

**Estática:** `grep -n "Status" docs/architecture/adr/ADR-0033-*.md | tail -1` → Aceita; `grep -c "Aceita" docs/architecture/adr/README.md` (linha 0033); autorrevisão pelo checklist §6 do README (incluindo o item do 12c); `grep -niE "antes .*agora|hoje faz|o sentinel (faz|usa|tem)" docs/architecture/adr/ADR-0033-*.md` restrito à seção `## Decisão` → **0**; `npm run lint:docs` → exit 0.
**Runtime:** n/a (only static) — documento.

---

## ETAPA 10 — DT nova + validação consolidada + DEV (Complexidade: Alta)

**Arquivos:** registries de dívida; execução.

1. `DT-CTX-RULES-DOTPATH-HELP-01` (🟠) na CONSOLIDADA + PENDENTES (texto de ajuda do `ctx-rules` ensina dot-path inexistente; mecanismo entregue aqui, texto é do M4).
2. `npm test` → baseline (46) + 2 suítes, 0 fail; `npm run lint` → 0 erros.
3. **Deploy DEV** (schema change — `check-build-resources` verde!) e **cadeia §5.2 do PLAN**: dryRun de árvore real (elo 1), 400 nomeando nó (elo 2), publicação → `RuleVersions` com `when` (elo 3, SQL), **`snapshotHash` da baseline idêntico ao capturado na ETAPA 0.3** (elo 4, SQL), matriz ativa casando por árvore com achado real (elo 5), `listRuleAttributes` (elo 6). Limpar todo material semeado (regra/matriz de teste).
4. Impossível no ambiente → `DT-VALIDATION-RUNTIME-PENDING-<NN>` completa.

---

## ETAPA 11 — Sincronização de registries e arquivamento do par (Complexidade: Trivial)

> Última etapa, sempre. **Operações git NUNCA são etapa** — exclusivas do operador humano.

- [ ] DT pré-existente resolvida → `/close-dt`. Conferir: `grep -in "dsl\|motor\|rule.*defini\|dot-path" docs/debt/*.md`.
- [ ] 3 portas + nenhuma `DT-VALIDATION-RUNTIME-PENDING-*` ativa → nota de fecho no PLAN (`Status: Executado`), par para `done/` com ajuste de links, master (linha M1) e ROTEIRO atualizados, `npm run gen:index && npm run lint:docs` → exit 0. Senão: nota de parcial com gatilho.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Âncoras + leitura da fonte + baseline do hash (bloqueador) | Baixa | leitura |
| 1 | Cópia adaptada + `assertShape` + wrapper | Alta | `rule-evaluator.js` |
| 2 | Ponto único do snapshot | Média | `rule-definition.js` + 2 consumidores |
| 3 | Schema: `definition` + nullable | Média | `db/schema.cds` |
| 4 | Guard de modo + validação na escrita + action + catálogo (service) | Alta | `service.js`/`service.cds` |
| 5 | `NORMALIZED_FIELDS` + catálogo derivado | Média | `normalize.js`, `rule-attributes.js` |
| 6 | Packs | Baixa | `content-packs.js` |
| 7 | TC-DSL-1..15 + M-DSL-1..6 | Alta | `test/**` |
| 8 | Docs de API + contrato + `.http` | Baixa | `docs/api/**` |
| 9 | **ADR-0033 atemporal + Aceita** | Média | `docs/architecture/adr/**` |
| 10 | DT nova + consolidada + cadeia no DEV | Alta | registries, execução |
| 11 | Sync de registries + arquivamento | Trivial | registries + par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11. As ETAPAs 5–6 são independentes entre si; 7 depende de 1–6.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Baixa | Drift de âncoras do PLAN: `buildDefinition` em `service.js:260` (não `:227`), `before Rules` em `:780` (não `:481`), `CONTENT_FIELDS` em `content-packs.js:146` (não `:102`), `Rules.field` é `String(100)` (não `String(60)`) | Nenhum — âncoras reais localizadas por grep | Executado com as âncoras reais; nenhuma premissa caiu |
| F2 | 4 | Baixa | A citação ADR-0015 do cabeçalho de `service.js:7` sustentava o invariante 1 (snapshot publicado), que continua válido — a ADR-0015 está arquivada, substituída pela ADR-0024 | Citação morta apontaria para ADR arquivada | Invariante mantido, citação trocada por ADR-0024 |
| F3 | 6 | Baixa | `TC-F5-5` (test-pack-sync) congelava a lista antiga de `CONTENT_FIELDS` por `deepStrictEqual` | FAIL esperado ao somar `definition` (mudança decidida no PLAN §4.5) | Asserção atualizada para a lista nova de 5 campos |
| F4 | 6 | Média | `pack-sync.js` (toCreate) não gravava `definition` — o campo entraria no diff (`CONTENT_FIELDS`) mas nunca na criação de regra de pack (guarda sem call site) | Pack futuro com regra-árvore instalaria a regra SEM a árvore, em silêncio | `definition: packs.normalizeValue(rule.definition)` no INSERT do toCreate (`pack-sync.js:455`) |
| F5 | 7 | Baixa | M-DSL-2 e M-DSL-3 recaem na MESMA guarda: a correção ADR r.3 unifica a guarda de ausência do eq/neq com o anti-null de `valueField` da origem (`:126`) — documentado no comentário da cópia | Nenhum — cada remoção segue discriminada | M-DSL-2 = guarda do `eq` (mata TC-DSL-6 + TC-DSL-9); M-DSL-3 = guarda do `neq` (mata TC-DSL-6 + TC-DSL-5/valueField) |
| F6 | 7 | Baixa | O exemplo do PLAN para M-DSL-6 (`contains` sem `v != null`) NÃO discrimina: `coerceStr(undefined).includes('x')` já devolve `false` no caso testado | Mutação de exemplo daria falso conforto | M-DSL-6 executada como troca real de operador (`startsWith`→`endsWith`) — mata TC-DSL-2 e TC-DSL-5 |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | *(preencher durante a execução)* | — | — |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO (motor de detecção; contrato de dados imutável; validação de escrita)

### Resumo de mudanças (factual)

- Árvore `when` (dialeto Sentinel, cópia adaptada) em `Rules.definition`; modo v1 congelado.
- Validação estrutural na escrita com caminho do nó; limites 8/100; fail-soft na leitura.
- Ponto único de snapshot; `CONTENT_FIELDS` + `definition`; catálogo gerado do normalizador.
- ADR-0033 reescrita atemporal e Aceita.

### Objetos-chave a validar

- Paridade: mesmos vereditos da suíte de origem, exceto ADR r.3.
- `snapshotHash` de matrizes publicadas: inalterado.
- Guard de modo: exatamente um por linha; batch.
- Consumidores de `.field`/`.operator` com `null` (R7).

### Libs externas cujo contrato controla flow

- A fonte da cópia (`sentinel/srv/lib/rule-evaluator.js`) — Diretiva 7 deste PROMPT; nunca `require`da.

### Sintomas esperados se quebrar (predictive)

- `pack-sync` republicando tudo no 1º tick → `when` vazando em regra simples (M-DSL-5).
- Regra composta que "não casa nunca" → wrapper colapsando errado ou snapshot sem `when` (buildDefinition velho vivo).
- 500 em vez de 400 na escrita → `compile` lançando fora do envelope tipado.
- Boot quebrado → enum v1 tocado (não deveria — P3/P6).

### Comandos de smoke profundo

```bash
node test/lib/test-rule-dsl.js
node test/lib/test-rule-evaluator.js
# DEV (runbook §4.1 — SEMPRE .with(impl) + cds.emit('served')):
#   POST /main/dryRunRule com árvore real; SELECT DEFINITION FROM MAV_CONTEXT_RULEVERSIONS...;
#   SELECT SNAPSHOTHASH FROM MAV_CONTEXT_MATRIXVERSIONS (comparar com a linha de base)
```

### Cobertura runtime conhecida

Cadeia §5.2 no DEV na ETAPA 10. NÃO coberto: agregação (M3), vocabulário expandido (M2), UI (M4), porte das 44 regras (M5).
