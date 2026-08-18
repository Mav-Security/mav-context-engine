# PLAN — Motor de regras M1: fundação da DSL profunda (árvore booleana, operadores, campo-a-campo, validação e catálogo gerado)

**TL;DR:** Trocar a condição única `{field, operator, value}` do avaliador (`srv/lib/rule-evaluator.js:84-124`) por uma **árvore booleana `all`/`any`/`not` recursiva com limites explícitos e semântica fechada** (o motor de referência não tem limite de profundidade nem borda definida), expandir o registry fechado de 6 para os operadores que o corpus real exercita, habilitar **comparação campo-a-campo** (`valueField` — é ela que detecta auto-concessão de privilégio), **validar `when` no backend** com erro tipado que nomeia o nó (fechando o defeito nº 1 da referência: definição quebrada aceita, publicada e silenciosamente inerte) e servir um **catálogo de atributos GERADO** do vocabulário canônico do normalizador — em vez do catálogo manual que drifta. Tudo **aditivo**: as 6 regras do pack baseline, as regras de cliente em colunas discretas e todo snapshot já publicado continuam compilando pelo mesmo caminho. Origem: levantamento de paridade do motor (`../temp/healthcheck-mce-vs-sentinel/08_MOTOR_DE_REGRAS_PARIDADE.md`, fora do repositório) — este PLAN é o **M1** da decomposição de 5 PLANs proposta lá.
**Status:** Planejamento
**Dependências:** **Executar DEPOIS de [PLAN_CTX_GUARDRAILS_CUD](done/PLAN_CTX_GUARDRAILS_CUD.md)** — os dois editam os handlers de `Rules` em `srv/service.js` (o payload estrito registrado dinamicamente decide se `definition` é campo conhecido; os guards de enum vivem no mesmo `before`). **Executar ANTES de [PLAN_CTX_I18N_BACKEND](done/PLAN_CTX_I18N_BACKEND.md)** (os bundles precisam nascer com o conjunto final de `MESSAGES` e de fragmentos `detail_*` — este PLAN acrescenta fragmentos de detalhe da árvore) **e de [PLAN_CTX_GUARDS_COBERTURA](done/PLAN_CTX_GUARDS_COBERTURA.md)** (último da trilha; cada asserção sua é uma foto do repositório, e o registry expandido muda a foto). **Requer ADR novo (decisão D-B — formato de armazenamento da definição: §3.3) antes de `Status: Planejado`**; o número é o **próximo livre no ato da criação — a varredura inclui `archived/`** (há outros ADRs da mesma onda disputando o número, ver [PLAN_CTX_GUARDRAILS_CUD](done/PLAN_CTX_GUARDRAILS_CUD.md) §3.2 e [PLAN_CTX_I18N_BACKEND](done/PLAN_CTX_I18N_BACKEND.md)); slug sugerido `representacao-da-definicao-de-regra-colunas-x-arvore`. Referências normativas: [ADR-0024](../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) (matriz é a unidade de ativação; snapshot-only), [ADR-0022](../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) (conteúdo managed × estado do cliente), [ADR-0020](../architecture/adr/ADR-0020-validacao-em-duas-camadas-sem-qas.md) (contrato medido), [PLAN_CTX_MASTER](PLAN_CTX_MASTER.md) §1.5/P1 (harvest = cópia adaptada, nunca import cross-repo).
**Escopo:** Service (`srv/lib/`, `srv/service.js`, `srv/service.cds`) | Schema (1 coluna nova + relaxamento condicionado ao ADR) | Conectores (`srv/connectors/normalize.js` — vocabulário exportado) | Testes | Docs de API. **Sem worker novo. Sem app UI5** (o construtor visual é `PLAN_CTX_MOTOR_UI_AUTORIA`).
**Arquivos afetados:**
- `srv/lib/rule-evaluator.js` — compilador de árvore (`all`/`any`/`not`), lógica de três valores, limites `MAX_WHEN_DEPTH`/`MAX_WHEN_NODES`, `valueField`, operador `STARTS_WITH`; leitura retrocompatível da forma plana v1
- `srv/lib/rule-definition.js` — **NOVO**: ponto único de montagem do snapshot (hoje há **duas cópias** de `buildDefinition` — `srv/service.js:227-237` e `srv/lib/pack-sync.js:36-46`, §0.1)
- `srv/lib/rule-attributes.js` — **NOVO**: catálogo de atributos avaliáveis **derivado** de `normalize.js` + `OPERATORS`
- `srv/connectors/normalize.js` — `NORMALIZED_FIELDS` exportado e **consumido pelo próprio mapper** (`:177-190`), para catálogo e mapper não poderem divergir
- `srv/service.js` — validação de `definition` no `before ['CREATE','UPDATE'] Rules` (`:481-500`), parâmetro novo em `UpsertSimpleRule` (`:539-574`), handler de `listRuleAttributes`
- `srv/service.cds` — parâmetro `definition` em `UpsertSimpleRule` (`:174-185`), `function listRuleAttributes()` + `type RuleAttribute`
- `db/schema.cds` — `Rules.definition : LargeString` (**NOVA**, nullable) em `:185-206`; relaxamento de `field`/`operator` condicionado ao ADR (§3.3)
- `srv/lib/content-packs.js` — `CONTENT_FIELDS` (`:102`) ganha `definition`; `normalizeValue` (`:105-108`) aceita objeto
- `srv/lib/pack-sync.js` — passa a consumir `rule-definition.js` (elimina a cópia `:36-46`)
- `test/lib/test-rule-evaluator.js` — **atualizado**: a asserção "exatamente os 6 operadores da v1" (`:25-30`) e a lista de recusados (`:33`) são contrato explícito e mudam com o registry
- `test/lib/test-rule-dsl.js`, `test/integration/test-rule-dsl-service.js` — **NOVOS**: TC-DSL-1..15
- `docs/api/01_Motor_de_Regras.md`, `docs/api/00_Contrato_de_Erro.md`, `docs/api/requests/01_motor_de_regras.http` — forma da regra, operadores, `listRuleAttributes` e a linha de `rule_definition_invalid` no §6 (§1.1)
- `docs/debt/DIVIDAS_PENDENTES.md` + `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` — DT nova do texto de ajuda do app de regras (§4.6)

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **O avaliador não ganha nenhuma dependência** — nem `@sap/cds` (`srv/lib/rule-evaluator.js:10-11`) | Sem engine de regex externa, sem parser de terceiro, sem worker thread; a árvore é compilada com JS puro e o módulo continua carregável por `require` direto em unit |
| P2 | **Registry de operadores FECHADO — sem `eval`, sem função dinâmica** (`:13-15`) | Operador novo é entrada literal em `OPERATORS` **e** no enum `RuleOperator` (`db/schema.cds:28-35`); nada resolvido por string em runtime |
| P3 | **Campo ausente NUNCA casa, inclusive em negativos** (`:45-49`, executado em `:119-120`) | A árvore preserva a regra **através do `not`** — é a decisão central §3.1; a única exceção é `IS_SET`, que é o operador de presença |
| P4 | **O avaliador recebe SEMPRE snapshot publicado, nunca a linha viva** ([ADR-0024](../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) decisão 2 e 8; ver §0.1 sobre o ADR-0015) | A árvore viaja dentro de `RuleVersions.definition` (`db/schema.cds:344`) e de `MatrixVersions.snapshotRules` (`:298`); a coluna nova em `Rules` é **fonte de autoria**, nunca fonte de avaliação |
| P5 | **A MATRIZ é a unidade de ativação; publicar ≠ ativar** ([ADR-0024](../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md)) | Nenhuma regra composta detecta nada por existir: continua exigindo versão publicada + vínculo + matriz publicada **e** ativa. Este PLAN não toca o ciclo editorial |
| P6 | **Guard de boot modelo × evaluator continua valendo** (`srv/service.js:254-263`) | Toda entrada nova do registry entra **nos dois lados**; entrada `PENDENTE-CONSUMIDOR` fica comentada **nos dois lados**, senão o boot quebra — a simetria é autoexecutável |
| P7 | **Invariante 11 (`AGENTS.md`)**: nada sem consumidor entra ativo | Só entram ATIVOS os operadores que o corpus medido exercita (§3.2); os demais entram comentados com `PENDENTE-CONSUMIDOR(<frente>)` e **não** aparecem em §5 nem em §7 como entrega |
| P8 | **Harvest = cópia adaptada, nunca import cross-repo** ([PLAN_CTX_MASTER](PLAN_CTX_MASTER.md) §1.5/P1) | `sentinel/srv/lib/rule-evaluator.js` e `sentinel/srv/lib/aggregate-matcher.js` são **leitura obrigatória** da execução; nada deles é requerido — o grep de import cross-repo continua 0 |
| P9 | **Decisão estrutural não se decide em PLAN** ([PLAN_GUIDE §2](../process/PLAN_GUIDE.md)) | D-B (formato de armazenamento) tem análise e recomendação aqui e **decisão no ADR**; D-C (regex) é **fechada como NÃO** nesta frente, e sua reabertura futura exige ADR próprio (§3.4) |

### 0.1 Correção de premissa herdada — cinco âncoras do levantamento que a leitura do código desmente

O levantamento foi medido no working tree e é fiel no essencial, mas cinco referências não se verificam como escritas. Um PROMPT derivado delas editaria a linha errada:

1. **`ADR-0015` está ARQUIVADO, não é contrato vivo.** O levantamento (e o próprio código, em três lugares — `srv/lib/rule-evaluator.js:6`, `srv/service.js:7`, `srv/service.js:220`) cita "CONTRATO CENTRAL (ADR-0015)". Verificação: `ls docs/architecture/adr/ADR-0015*` → **não existe**; o arquivo vive em [`archived/`](../architecture/adr/archived/ADR-0015-modelo-de-dados-limpo.md) e o índice registra a substituição (`docs/architecture/adr/README.md:85`). O sucessor é o [ADR-0024](../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md), cuja decisão 8 **re-afirma** o que sobrevive (`RuleVersions` imutáveis; avaliação sobre snapshot). Pelo invariante 12 do `AGENTS.md`, documento ativo que a citava passa a citar o sucessor — as 3 citações em código são corrigidas nesta entrega (custo: 3 linhas de comentário, nos arquivos que o PLAN já abre).
2. **Proibição de `regex`: `:12-15` → `:13-15`, e são TRÊS âncoras, não uma.** Além do comentário do módulo, a proibição é **executável** (`test/lib/test-rule-evaluator.js:33` recusa explicitamente `'REGEX'`) e **pública** (`docs/api/01_Motor_de_Regras.md:141`: *"sem regex do usuário (`REGEX` fora do registry v1 por risco de ReDoS)"*). Adotar regex não é editar um comentário — é reverter um contrato publicado (§3.4).
3. **"Campo ausente nunca casa" — `:45-50` é o COMENTÁRIO; a execução está em `:119-120`.** É a linha `if (actual === undefined || actual === null || String(actual).trim() === '') return false;` que a árvore precisa preservar através do `not` (§3.1).
4. **Guard de boot: `:249-263` mistura duas coisas.** `:249-252` resolve os 4 enums do modelo; o guard modelo × registry é `:254-263`. O item que este PLAN precisa manter verde é o segundo.
5. **`buildDefinition` está DUPLICADO e o levantamento cita só uma cópia.** `srv/service.js:227-237` e `srv/lib/pack-sync.js:36-46` são o mesmo corpo, palavra por palavra. Acrescentar a árvore em um só faria a regra publicada pela action carregar a árvore e a publicada pelo `pack-sync` perdê-la — em silêncio. Daí o `srv/lib/rule-definition.js` da §4.2.

---

## 1. Contexto

### 1.1 Estado atual

- **A regra é uma tupla única.** O compilador desestrutura exatamente `{field, operator, value}` (`srv/lib/rule-evaluator.js:94`) e o lookup é plano (`event[key]`, `:118`). Não há composição booleana: `grep -rnE "'(all|any|not)'|\"(all|any|not)\"" srv/lib/` → **0**; `grep -rn "valueField" srv/ db/` → **0**; `grep -rn "MAX_DEPTH\|maxDepth" srv/` → **0**.
- **6 operadores** (`:53-60`) com coerção única e textual (`String(v).trim().toLowerCase()`, `:38-40`): `EQ`, `NE`, `CONTAINS`, `NOT_CONTAINS`, `IN_LIST`, `IS_SET`. O enum espelho está em `db/schema.cds:28-35` e o guard de boot os amarra (`srv/service.js:254-263`).
- **A definição vive em três lugares:** colunas discretas na linha viva (`db/schema.cds:188-190`), JSON congelado em `RuleVersions.definition` (`:344`) e o mesmo JSON embutido nas entradas de `MatrixVersions.snapshotRules` (`:298`, montado por `srv/lib/matrices.js:60-69`).
- **A compilação já é chamada nos 5 pontos certos** — `UpsertSimpleRule` (`srv/service.js:569`), `publishRule` (`:587`), `dryRunRule` (`:681`), `content-packs.assertValid` (`srv/lib/content-packs.js:82`) e, tolerante, `classifier.compilePinned` (`srv/lib/classifier.js:62-73`). O que falta **não** é o call site: é o compilador saber recusar uma árvore.
- **Não há catálogo de atributos.** O vocabulário canônico existe e é bom (`srv/connectors/normalize.js`: `CANONICAL_TABLE:86-113` com os tipos por categoria, e as 12 chaves achatadas montadas em `:177-190`), mas nada o expõe: `grep -rn "listRuleAttributes\|RuleAttribute" srv/ docs/` → **0**.
- **O texto de ajuda do app de regras ensina sintaxe que o motor não executa** — `mav-context-engine-shell/apps/ctx-rules/webapp/i18n/i18n.properties:242` (*"Escreva o caminho do dado usando pontos, como em `usuario.email`"*) e `:127` (`ttFieldExample=Exemplo: usuario.email`). Não existe resolução por ponto e `usuario.email` não pertence ao vocabulário: quem segue a instrução escreve regra que **compila, publica e nunca casa**. Sem DT registrada hoje (`grep -rn "dot-path\|usuario.email" docs/debt/` → 0).
- **`rule_definition_invalid` não está no §6 do contrato de erro.** Está implementado (`srv/lib/errors.js:214-216`) e documentado no domínio (`docs/api/01_Motor_de_Regras.md:191`), mas ausente das tabelas de [`00_Contrato_de_Erro.md`](../api/00_Contrato_de_Erro.md) §6 — a paridade bidirecional que [PLAN_CTX_GUARDS_COBERTURA](done/PLAN_CTX_GUARDS_COBERTURA.md) (C3) vai medir acusaria isso.
- **A suíte fixa o número de operadores.** `test/lib/test-rule-evaluator.js:25-30` afirma *"registry fechado tem exatamente os 6 operadores da v1"* e `:33` recusa `'REGEX'`. É contrato deliberado — mexer no registry **tem** de mexer nele, e a suíte é o alarme.

### 1.2 Problema

Uma regra real de segurança quase nunca é uma condição. *"Alteração de role collection **que não seja** feita pela conta de serviço"*, *"o ator concedeu privilégio **a si mesmo**"* e *"criação de service key **fora** do espaço de produção"* são, respectivamente, `all` + `not`, comparação campo-a-campo e `all` de duas folhas — **nenhuma delas é expressável hoje**. A medição do corpus real (56 linhas de regra do produto de referência, 44 regras lógicas) mostra que a superfície necessária é modesta e conhecida: 8 operadores de 15, `all` e `any`, `valueField` em 3 regras. O que trava não é volume — é a forma.

Do lado de quem escreve, o produto hoje **aceita o erro em silêncio**: uma definição semanticamente inerte passa por `UpsertSimpleRule`, é publicada, entra no snapshot e só desaparece em runtime como `warn` do classificador (`srv/lib/classifier.js:69`) — o defeito nº 1 catalogado na referência, que este PLAN não pode herdar ao ampliar a DSL. E a única ajuda que a UI oferece aponta para um vocabulário que não existe.

### 1.3 Objetivo (verificável)

1. `POST /main/dryRunRule` com `definition = {"when":{"all":[{"field":"eventType","operator":"CONTAINS","value":"rolecollection"},{"not":{"field":"actorId","operator":"EQ","value":"sb-mav"}}]}}` → **200** com `evaluated > 0` e `matched` coerente com o SQL da mesma janela.
2. `POST /main/dryRunRule` com `{"when":{"any":[]}}`, com `{"when":{"all":[],"any":[]}}` ou com aninhamento de profundidade 9 → **400** `rule_definition_invalid`, com a `message` **nomeando o caminho do nó** (ex.: `when.all[1].any: array vazio`).
3. `POST /main/Rules {definition:'…json inválido…'}` (escrita OData direta, sem action) → **400** — hoje a coluna nem existe e o caminho aceitaria qualquer texto.
4. Regra com `valueField`: evento com `actorId === targetId` casa; evento em que **qualquer** dos dois lados está ausente **não** casa (guarda anti-falso-positivo).
5. `GET /main/listRuleAttributes()` → lista com as **12 chaves** do evento normalizado, cada uma com rótulo, exemplo e (quando aplicável) os valores canônicos de `eventType`; nenhuma chave com ponto.
6. **Retrocompatibilidade:** `SELECT definition FROM MAV_CONTEXT_RULEVERSIONS` de qualquer versão publicada antes da entrega continua compilando e produzindo o mesmo veredito; `installContentPack('btp-audit-baseline')` instala as 6 regras sem nenhuma mudança no arquivo do pack.

---

## 2. Modelo de dados

Uma coluna nova, nullable e aditiva — mais o relaxamento de `not null` condicionado ao ADR (§3.3):

```cds
entity Rules : cuid, managed {
  // … campos existentes (db/schema.cds:185-206): field/operator/value em :188-190 …

  // NOVA · `LargeString` · default NULL — árvore booleana (`{"when": <nó>}`) quando a
  // regra não cabe em UMA condição. Compilada na escrita, na publicação e na instalação
  // de pack. AUTORIDADE quando presente; NULL = regra de condição única, e as colunas
  // discretas acima seguem sendo a definição (estado de 100% das regras hoje).
  definition : LargeString;
}
```

**Sem DDL de migração de dados:** coluna nullable acrescentada é `ALTER TABLE ADD` no upgrade do container; nenhuma linha existente muda. `RuleVersions.definition` (`db/schema.cds:344`) e `MatrixVersions.snapshotRules` (`:298`) **não mudam de tipo nem de shape** — a árvore viaja como uma chave a mais dentro do JSON que eles já guardam (§3.3).

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Rules` | **Existente** | `db/schema.cds:185` |
| `Rules.definition` | **NOVA (criada neste PLAN)** | `db/schema.cds` §2 |
| `RuleVersions` / `MatrixVersions` | **Existentes** (shape inalterado) | `db/schema.cds:341` / `:292` |
| `RuleOperator` (+1 valor: `STARTS_WITH`) | **Existente** (valor **NOVO** neste PLAN) | `db/schema.cds:28-35` |
| `ENDS_WITH`, `NOT_IN_LIST`, `GT/GTE/LT/LTE` | **PROJETADOS (comentados — `PENDENTE-CONSUMIDOR`)** | `db/schema.cds:28-35` **e** `srv/lib/rule-evaluator.js` (nos dois, por P6) |
| `rule-definition.js`, `rule-attributes.js` | **NOVOS (criados neste PLAN)** | `srv/lib/` |
| `NORMALIZED_FIELDS` | **NOVO (criado neste PLAN)** | `srv/connectors/normalize.js` |
| `listRuleAttributes` / `RuleAttribute` | **NOVOS (criados neste PLAN)** | `srv/service.cds` |
| `rule_definition_invalid` | **Existente** (ganha linha no §6 do contrato) | `srv/lib/errors.js:214-216` |

---

## 3. Arquitetura — decisões

### 3.1 Decisão central — semântica da árvore: lógica de TRÊS valores, colapsada na raiz

O motor de referência avalia a árvore em lógica booleana de dois valores e deixa quatro bordas soltas: nó `null` avalia **`true`**, `{"all":[]}` → `true`, `{"any":[]}` → `false`, e nó com `all` **e** `any` avalia só o `all` sem reclamar. Nenhuma dessas é aceitável num motor de detecção: as três primeiras produzem regra que **casa com tudo** ou que **nunca casa**, sem sinal ao autor. Pior: com dois valores, `not(folha com campo ausente)` = `not(false)` = **`true`** — o `not` ressuscitaria exatamente o "casar por ausência" que o P3 proíbe.

| Critério | **A — 3 valores (`true`/`false`/`UNKNOWN`), colapso na raiz (escolhida)** | B — 2 valores + guarda de presença por nó `not` | C — 2 valores, cópia fiel da referência |
|---|---|---|---|
| Preserva P3 através do `not` | Sim, por construção: `not(UNKNOWN) = UNKNOWN` | Sim, mas só onde alguém lembrou de aplicar a guarda | **Não** — `not` casa por ausência |
| Preserva o comportamento atual de 1 folha | Sim: `UNKNOWN` colapsa em `false` na raiz — idêntico a `:119-120` | Sim | Sim |
| Composição (`all` com uma folha indecidível) | `false` se alguma filha é `false`; senão `UNKNOWN`; senão `true` — a folha indecidível não vira alarme | Ambíguo: exige regra extra por operador | Alarme falso |
| Custo | ~15 linhas no avaliador | ~10, mas com regra por call site | 0 |

**C rejeitada:** viola o P3, que é invariante do produto e está asserido em teste (`test/lib/test-rule-evaluator.js:79-87`). **B rejeitada:** resolve o `not` sem resolver a composição — `all` com uma folha indecidível continuaria sem semântica definida. **A escolhida.** Contrato fechado:

| Nó | Regra |
|---|---|
| folha (`{field, operator, …}`) | `UNKNOWN` se o campo está ausente/nulo/vazio; senão o veredito do operador. **`IS_SET` é o único total**: devolve sempre `true`/`false` — é o operador de presença, e é ele que torna `{"not":{"operator":"IS_SET",…}}` (= "campo ausente") expressável de propósito |
| `all` | `false` se **alguma** filha é `false`; senão `UNKNOWN` se **alguma** é `UNKNOWN`; senão `true` |
| `any` | `true` se **alguma** filha é `true`; senão `UNKNOWN` se **alguma** é `UNKNOWN`; senão `false` |
| `not` | `not(true)=false`, `not(false)=true`, `not(UNKNOWN)=UNKNOWN` |
| raiz | `UNKNOWN` → **`false`** (nunca casa) — é a linha `:119-120` de hoje, promovida a regra da árvore |

**Bordas fechadas na COMPILAÇÃO** (falha alto, nunca em runtime — regra inerte não chega a existir):

| Caso de borda | Referência (medido) | **MCE — decidido aqui** |
|---|---|---|
| nó `null`/ausente | avalia `true` | **rejeitado**: `when.<caminho>: nó nulo` |
| `{"all":[]}` / `{"any":[]}` | `true` / `false` | **rejeitados**: `array vazio` — nó inerte é sempre erro de autoria, nunca default |
| nó com `all` **e** `any` (ou `not`) | avalia só `all`, sem validar | **rejeitado**: exatamente **uma** chave de composição por nó |
| nó sem `all`/`any`/`not` e sem `field` | folha com `field` undefined → nunca casa | **rejeitado**: `nem composição nem folha` |
| profundidade / tamanho | **sem limite** (defeito nº 2) | `MAX_WHEN_DEPTH = 8` e `MAX_WHEN_NODES = 100` |

**Por que 8 e 100.** A profundidade máxima observada no corpus real de 56 regras é **2** (`all` contendo `any`); 8 é 4× a máxima observada, com folga para autoria, e ainda cabe numa tela. Profundidade sozinha não limita trabalho — uma árvore rasa e larga é o vetor real —, por isso o limite que de fato governa é o **número de nós**: 100 folhas contra os ≤ 12 campos do evento normalizado é ordens de grandeza acima de qualquer regra plausível. O caminho inline já tem um teto medido (`dryRunRule.definition : String(4000)`, `srv/service.cds:202`); a coluna `Rules.definition` é `LargeString` e **não tem** teto — é ali que `MAX_WHEN_NODES` é a única barreira. Os dois são conferidos **antes** de compilar qualquer folha (varredura de estrutura primeiro), para que uma árvore hostil não pague nem a compilação.

### 3.2 Quais operadores entram — dirigido pelo corpus medido, não pela paridade numérica

O corpus real exercita **8 dos 15** operadores da referência: `eq`, `neq`, `in`, `contains`, `notContains`, `regex`, `startsWith`, `exists`. Seis já existem no MCE com nome próprio (`EQ`, `NE`, `IN_LIST`, `CONTAINS`, `NOT_CONTAINS`, `IS_SET`). Restam dois: `startsWith` e `regex`.

| Operador | Exercitado pelo corpus | Decisão nesta frente | Justificativa |
|---|---|---|---|
| `STARTS_WITH` | **sim** | **ATIVO** | Prefixo é comparação total, linear e sem backtracking; cobre a família de regras por prefixo de tipo de evento sem abrir a porta do regex |
| `REGEX` / `NOT_REGEX` | sim | **FORA** (§3.4) | Contrato público e testado de proibição; adoção exige ADR |
| `ENDS_WITH` | não | **PROJETADO** — comentado, `PENDENTE-CONSUMIDOR(PLAN_CTX_MOTOR_PACK_BASELINE)` | Par natural de `STARTS_WITH`, mas sem consumidor medido (invariante 11) |
| `NOT_IN_LIST` | não | **PROJETADO** — idem | O corpus nunca usa `notIn`; a referência ainda o entrega **assimétrico** (defeito nº 4) — entrar sem consumidor seria herdar a decisão errada de graça |
| `GT/GTE/LT/LTE` | não | **PROJETADOS** — `PENDENTE-CONSUMIDOR(PLAN_CTX_MOTOR_AGREGACAO)` | Exigem coerção numérica (hoje a coerção é única e textual, `:38-40`); o consumidor real é o `threshold` da agregação — M3 |

**Nomenclatura: CAIXA_ALTA mantida.** `RuleOperator` é enum CDS (`db/schema.cds:28-35`) amarrado ao registry pelo guard de boot (`srv/service.js:254-263`); os nomes já viajam dentro de **todo** snapshot publicado (`RuleVersions.definition`), dentro do arquivo de pack (`srv/packs/btp-audit-baseline.v1.json`) e dentro da tabela pública de operadores (`docs/api/01_Motor_de_Regras.md:131-136`). Renomear para camelCase exigiria migração de dados imutáveis por decisão puramente cosmética. Mantido — e o comentário `db/schema.cds:25-26` (que já explica por que `IN`/`EXISTS` viraram `IN_LIST`/`IS_SET`) permanece verdadeiro.

**`valueField` — comparação campo-a-campo.** Suportado por `EQ` e `NE` (os únicos operadores de igualdade do registry ativo), com precedência sobre `value` e a **guarda anti-falso-positivo da referência**: se **qualquer** dos dois lados for ausente/nulo/vazio, o nó resolve `UNKNOWN` (não `false`) — sem ela, dois campos ausentes casariam como iguais, e é justamente esse padrão que detecta **auto-concessão de privilégio** (`{"field":"actorId","operator":"EQ","valueField":"targetId"}`). Definição com `value` **e** `valueField` no mesmo nó é **rejeitada na compilação** (a referência deixa `valueField` prevalecer em silêncio).

### 3.3 D-B — onde a árvore é armazenada — **requer ADR novo antes de `Status: Planejado`**

Contrato de dados duradouro: decide o shape de uma coluna que alimenta histórico imutável. O PLAN analisa e recomenda; o ADR decide.

| Critério | **A — coluna `definition` autoritativa; `field`/`operator` relaxadas para nullable (recomendada)** | B — coluna `definition` autoritativa; discretas mantidas `not null` como RESUMO derivado | C — só JSON (discretas removidas) |
|---|---|---|---|
| Regra composta na linha viva | Honesta: as discretas ficam `NULL` e o guard de service exige **exatamente um** dos dois modos | Discretas carregam a 1ª folha — a listagem exibe meia condição como se fosse a regra | Honesta |
| Migração | Aditiva + `ALTER … NULL` (não destrutivo, sem perda) | Puramente aditiva | **Destrutiva** — reescreve 100% das regras e quebra o diff do `pack-sync` |
| `CONTENT_FIELDS` do pack (`srv/lib/content-packs.js:102`) | `+ 'definition'`; diff e imutabilidade de pack passam a cobrir a árvore de graça | idem, mais a derivação a manter em sincronia | reescrita da lista |
| Risco de duas verdades | Nenhum: 1 modo por linha, exigido por guard | **Alto**: derivação a manter a cada escrita, nos 2 caminhos (action e `pack-sync`) | Nenhum |
| UI existente (`ctx-rules`, formulário de 1 condição) | Continua funcionando: regra simples não muda | idem | **Quebra** |

**C rejeitada em 1 frase:** migração destrutiva de dado vivo por ganho estético, contra o princípio de schema aditivo do repositório. **Recomendação ao ADR: A**, com **B como fallback já decidido** caso o ADR recuse relaxar `not null` — nesse caso a derivação sai de **um** ponto único (`srv/lib/rule-definition.js`, §4.2) e ganha teste dedicado. **Escolha comum às duas, e é ela que garante a retrocompatibilidade:**

- **O compilador aceita as DUAS formas, para sempre.** `{field, operator, value, …}` (forma plana v1) é lida como **açúcar sintático de uma folha**: internamente vira `{when: {field, operator, value}}`. É por isso que todo `RuleVersions.definition` já publicado e todo `MatrixVersions.snapshotRules` já congelado continuam compilando **sem reescrita** — e eles são imutáveis por contrato ([ADR-0024](../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) decisão 2), então reescrevê-los nunca foi opção.
- **O snapshot novo é aditivo:** `buildDefinition` passa a incluir `when` **apenas quando `Rules.definition` existe**. Regra simples continua produzindo o JSON idêntico ao de hoje — byte a byte —, o que preserva o `snapshotHash` de matriz (`srv/lib/matrices.js:77-79`) e evita que a entrega gere republicação em massa no primeiro `pack-sync`.
- **`when` e as chaves planas nunca coexistem** no mesmo snapshot: presente `when`, as planas não são emitidas. Snapshot com os dois é **rejeitado na compilação** — a ambiguidade de precedência é justamente o defeito que não se herda.

### 3.4 D-C — `regex` fica FORA desta frente (e de qualquer frente sem ADR)

O MCE proibiu regex do usuário deliberadamente, e a proibição é **tri-ancorada** (§0.1 item 2): comentário do módulo (`srv/lib/rule-evaluator.js:13-15`), teste que recusa `'REGEX'` (`test/lib/test-rule-evaluator.js:33`) e contrato público (`docs/api/01_Motor_de_Regras.md:141`).

| Opção | Veredito |
|---|---|
| A — **manter fora nesta frente** | **Escolhida.** Nada do M1 depende de regex; a decisão fica onde deve ficar (§3.2 entrega `STARTS_WITH`, que cobre o caso de prefixo) |
| B — `RegExp` nativo + teto de tamanho (≤ 500 chars, como a referência) | **Rejeitada.** É exatamente o defeito nº 3 catalogado: tamanho **não** limita backtracking — `(a+)+$` cabe em 8 caracteres. Sem timeout, o ReDoS trava o event loop do processo inteiro (service **e** worker) |
| C — timeout por avaliação | **Rejeitada.** Regex nativo é síncrono e não interrompível; timeout real exigiria `worker_threads` ou subprocesso — violaria P1 (avaliador sem dependências, carregável por `require` em unit) e mudaria o contrato síncrono de `predicate.test()`, consumido em laço pelo classificador |
| D — engine linear-time (RE2) | **Rejeitada nesta frente.** Resolve o ReDoS de verdade, mas é dependência nativa: viola P1 e acrescenta binário à imagem por um ganho que o corpus não exige agora |
| E — subconjunto sintático seguro (curinga `*`/`?` ancorado, compilado sem backtracking) | **Candidato registrado** para `PLAN_CTX_MOTOR_PACK_BASELINE`, onde as regras a portar dirão quantas de fato precisam disso |

**Se alguma frente futura precisar de regex, o pedido é: ADR novo** que (a) escolha entre D e E, (b) fixe a mitigação concreta e mensurável, (c) reverta explicitamente as três âncoras acima — incluindo a linha do documento de API, que hoje é promessa ao cliente.

### 3.5 Catálogo de atributos: GERADO, nunca mantido à mão

A referência mantém um catálogo manual de 713 linhas que **já drifta** do próprio validador (defeito nº 10). O MCE não repete: `srv/lib/rule-attributes.js` **deriva** de três fontes que já existem e já são únicas.

| Fonte | O que fornece |
|---|---|
| `NORMALIZED_FIELDS` (**novo**, `srv/connectors/normalize.js`) | as 12 chaves avaliáveis + rótulo/exemplo. **O próprio `mapAuditlog` passa a montar `normalized` iterando esta lista** (`:177-190`) — chave que o mapper produz sem estar catalogada deixa de ser possível |
| `CANONICAL_TABLE` (`srv/connectors/normalize.js:86-113`) | valores canônicos de `eventType` por categoria, para a UI oferecer lista em vez de texto livre |
| `OPERATORS` (`srv/lib/rule-evaluator.js:53-60`) | os operadores **realmente ativos** — o dropdown nunca oferece um operador que o motor recusaria |

**Opção rejeitada em 1 frase:** arquivo JSON de metadados mantido à mão — é o defeito nº 10 da referência, copiado com o nome trocado. O texto humano sai no locale do request pelo helper que o catálogo de tipos de sistema já usa (`srv/lib/i18n-content.js`, precedente `listSystemTypes` em `srv/service.js:1669`), com allowlist `{pt, en}` e fallback explícito para pt.

### 3.6 Tabela de corrida — validação estrita na escrita × tolerância no classificador

Os dois caminhos alcançam as **mesmas definições**, com estados terminais **diferentes** — a §3.9 do [PLAN_GUIDE](../process/PLAN_GUIDE.md) exige declarar qual chega primeiro.

| Caminho | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|
| `compile()` na escrita (existente; **passa a validar a árvore**) | síncrono, **0 s** — no próprio request | toda definição que entra por `UpsertSimpleRule`, `publishRule`, `dryRunRule`, `assertValid` de pack e (novo) `before CREATE/UPDATE Rules` | **400** `rule_definition_invalid`, nada persistido |
| `compilePinned()` no classificador (existente, `srv/lib/classifier.js:62-73`) | por job SCAN — `Sources.scanEveryMinutes` ∈ **[15, 1440] min** | definições **já congeladas** em `MatrixVersions.snapshotRules` | entrada pulada + `warn`; varredura segue |

**Quem chega primeiro:** o caminho de escrita, sempre, por 15 minutos no melhor caso da outra ponta — e por construção, não por sorte: uma definição só entra num snapshot depois de passar por `publishRule`/`publishMatrix`. **Divergência de estado terminal aceita e declarada:** ela particiona por **classe de causa**, não por quem percebeu primeiro. Rejeitar na escrita é erro de **autoria** (há alguém para avisar, e a remediação é editar). Pular no runtime é **snapshot legado** — congelado antes desta entrega, imutável por contrato, e cujo endurecimento transformaria uma regra velha em falha de varredura de todas as outras matrizes. Depois do M1, a tolerância do classificador vira **rede de segurança para o passado**, e o `warn` é o observável de que ela foi acionada.

### 3.7 Diagrama (ASCII)

```
AUTORIA (síncrona)                             AVALIAÇÃO (worker, snapshot)
  POST Rules · UpsertSimpleRule · dryRunRule     MatrixVersions.snapshotRules
        │ definition (JSON)                            │ entry.definition (string)
        ▼                                              ▼
  compile() ── forma plana v1? ─ sim ─► {when:{folha}} (açúcar, para sempre)
        │ não                                          │
        ├─► ESTRUTURA primeiro: prof. ≤ 8 · nós ≤ 100 · 1 chave de composição
        │   por nó · array não-vazio · nó não-nulo                │
        │   └─ 400 rule_definition_invalid, nomeando when.all[1].any
        ▼                                              ▼
  folhas do registry FECHADO (EQ NE CONTAINS    predicate.test(event) → 3 valores
  NOT_CONTAINS IN_LIST IS_SET STARTS_WITH        all/any/not · raiz: UNKNOWN→false
  + valueField em EQ/NE)                                │
        └─► publishRule → RuleVersions.definition ──► publishMatrix → snapshot
```

---

## 4. Implementação

### 4.1 `srv/lib/rule-evaluator.js` — o compilador de árvore

```js
// ANTES (:84-124) — compile() desestrutura {field, operator, value} e devolve
// { field, operator, test(event) }.
// DEPOIS — compile() delega: forma plana vira {when:{folha}}; a árvore é
// compilada por compileNode(), que devolve um nó com test3(event) ∈ TRUE|FALSE|UNKNOWN.

const TRUE = 1, FALSE = 0, UNKNOWN = -1;    // 3 valores (§3.1)
const MAX_WHEN_DEPTH = 8;                    // 4× a profundidade real medida
const MAX_WHEN_NODES = 100;                  // o limite que de fato governa (árvore larga)

/** ESTRUTURA antes de compilar folha alguma: árvore hostil não paga compilação. */
function assertShape(node, path, depth, counter) { /* profundidade, contagem, nó nulo,
   array vazio, 0 ou 2+ chaves de composição, nem composição nem folha → invalidDefinition(
   `${path}: <motivo>`) — o `path` é o que o operador lê na mensagem (objetivo §1.3.2) */ }

/** Nó já validado → { test3(event) }. all/any em 3 valores; not inverte e propaga UNKNOWN. */
function compileNode(node, path) { /* … → compileLeaf() na folha */ }

/** Folha: registry fechado + valueField. `IS_SET` é o ÚNICO operador total (§3.1). */
function compileLeaf(def, path) { /* actual = event[field]; ausente → UNKNOWN (exceto
   IS_SET → FALSE); valueField: qualquer lado ausente → UNKNOWN; `value` E `valueField`
   no mesmo nó → invalidDefinition */ }

// compile() mantém assinatura e retorno { field, operator, test(event) } — `field`/
// `operator` seguem preenchidos na forma plana (classificador e dry-run os leem) e saem
// `null` na árvore. test(event) = compileNode(…).test3(event) === TRUE ← colapso da raiz.
```

`OPERATORS` (`:53-60`) ganha `STARTS_WITH: { needsValue: true, test: (a, s) => norm(a).startsWith(s.text) }` e, **comentados**, `ENDS_WITH`/`NOT_IN_LIST`/`GT`/`GTE`/`LT`/`LTE` com `PENDENTE-CONSUMIDOR(<frente>)` — espelhando exatamente o que fica comentado em `db/schema.cds:28-35` (P6). O bloco de cabeçalho `:3-27` é reescrito para descrever a forma nova **e** a forma plana v1 como aceita para sempre, e a citação `ADR-0015` de `:6` passa a `ADR-0024` (§0.1 item 1).

### 4.2 `srv/lib/rule-definition.js` (NOVO) — ponto único do snapshot

```js
// Substitui as DUAS cópias idênticas de buildDefinition (srv/service.js:227-237 e
// srv/lib/pack-sync.js:36-46 — §0.1 item 5). Sem @sap/cds: unit puro.
function buildDefinition(rule, sourceIds = []) {
  const base = { criticality: rule.criticality, cooldownMinutes: rule.cooldownMinutes,
                 notify: rule.notify, sources: sourceIds };
  // `when` só aparece quando a regra é composta: regra simples produz JSON IDÊNTICO ao
  // de hoje, byte a byte — é o que preserva o snapshotHash das matrizes já publicadas
  // (srv/lib/matrices.js:77-79) e evita republicação em massa no 1º pack-sync (§3.3).
  const when = parseWhen(rule.definition);          // null quando a coluna é NULL
  return when ? { when, ...base }
              : { field: rule.field, operator: rule.operator, value: rule.value, ...base };
}
```

### 4.3 `srv/service.js` e `srv/service.cds`

- **`before ['CREATE','UPDATE'] Rules`** (`srv/service.js:481-500`, logo após os guards de enum): `definition` presente → `compile(buildDefinition({...req.data}))`; falha → `req.reject(ruleDefinitionInvalid(e.detail))`. É **este** o call site que fecha o defeito nº 1 no caminho OData direto — hoje inexistente. Batch-aware (`req.data` pode ser array — lição `DT-CTX-GUARD-BATCH-01`, [`docs/debt/DIVIDAS_PENDENTES.md`](../debt/DIVIDAS_PENDENTES.md)).
- **`UpsertSimpleRule`** (`:539-574` e `srv/service.cds:174-185`): parâmetro `definition : LargeString`. A compilação de fecho que já existe (`:567-572`) passa a exercitar a árvore sem mudança de estrutura.
- **`listRuleAttributes`** — `function listRuleAttributes() returns many RuleAttribute;` com `@(requires: ['Viewer'])` (mesmo nível de `listSystemTypes`, `srv/service.cds:290-291`); handler de 1 linha delegando a `rule-attributes.js`, no molde de `srv/service.js:1669`.

```cds
type RuleAttribute {
  key         : String(60);      // chave plana avaliável (ex.: 'eventType')
  label       : String(100);
  description : String(500);
  example     : String(200);
  values      : many String(100); // vocabulário canônico quando fechado; vazio quando livre
}
```

### 4.4 `srv/connectors/normalize.js` — vocabulário exportado e consumido

`NORMALIZED_FIELDS` (novo, exportado) descreve as 12 chaves com `key`/`label`/`example`/`pick(raw, derived, msg)`; `mapAuditlog` (`:177-190`) passa a montar `normalized` **iterando essa lista** em vez de escrever o objeto literal. É o mecanismo que torna o drift catálogo × mapper estruturalmente impossível (§3.5) — e a razão de o catálogo não precisar de manutenção paralela.

### 4.5 `srv/lib/content-packs.js` e `srv/lib/pack-sync.js`

`CONTENT_FIELDS` (`:102`) passa a `['field','operator','value','criticality','definition']`. Efeito colateral **desejado e gratuito**: o diff do `syncPlan` (`:174`) e o guard de imutabilidade de conteúdo de pack (`srv/service.js:520-524`, que itera `CONTENT_FIELDS`) passam a cobrir a árvore sem uma linha a mais. `normalizeValue` (`:105-108`) ganha o caso objeto → `JSON.stringify`. `pack-sync.js` importa `rule-definition.js` e **apaga** `:36-46`.

### 4.6 Docs e registries

`docs/api/01_Motor_de_Regras.md`: seção "Forma da regra e operadores" (`:116-142`) reescrita com a árvore, a tabela de 3 valores, os limites, `valueField` e `STARTS_WITH`; `listRuleAttributes` entra na tabela de actions/functions (`:100-114`); a frase sobre `REGEX` (`:141`) permanece **e ganha o ponteiro para a §3.4 deste PLAN**. `docs/api/00_Contrato_de_Erro.md` §6 ganha a linha de `rule_definition_invalid` (400, `{detail}`) — **código existente sendo documentado**, não código novo (§1.1). Coleção `docs/api/requests/01_motor_de_regras.http` ganha os casos de árvore válida, árvore rejeitada e `listRuleAttributes`. **DT nova** (`DT-CTX-RULES-DOTPATH-HELP-01`, 🟠) em [`DIVIDAS_PENDENTES.md`](../debt/DIVIDAS_PENDENTES.md) + [`CONSOLIDADA`](../debt/DIVIDA_TECNICA_CONSOLIDADA.md): o texto de ajuda do app de regras ensina dot-path inexistente (`mav-context-engine-shell/apps/ctx-rules/webapp/i18n/i18n.properties:242` e `:127`); **o mecanismo do fecho é entregue aqui** (o catálogo dá à UI a lista real de campos), **o texto é corrigido por `PLAN_CTX_MOTOR_UI_AUTORIA`**, que é quem consome o catálogo — o repositório do shell não é tocado por este PLAN.

---

## 5. Testes

### 5.1 Cenários

`test/lib/test-rule-dsl.js` (unit, node puro — contrato 0/42/FAIL de [testing.md](../standards/testing.md)) salvo onde indicado.

| # | Cenário | Setup | Request | Esperado |
|---|---|---|---|---|
| TC-DSL-1 | happy: `all` com 2 folhas | evento normalizado de fixture | `compile({when:{all:[…]}}).test(ev)` | `true`; troca de 1 folha → `false` |
| TC-DSL-2 | happy: `any` + `not` aninhados (profundidade 3) | idem | `compile(…).test(ev)` | veredito conforme tabela §3.1 |
| TC-DSL-3 (**guard**) | as 4 bordas da referência | — | `{when:null}`, `{when:{all:[]}}`, `{when:{any:[]}}`, `{when:{all:[…],any:[…]}}` | `throw` `rule_definition_invalid` nos 4, com o **caminho do nó** na mensagem |
| TC-DSL-4 (**guard**) | limites | árvore de profundidade 9 · árvore de 101 nós | `compile(…)` | `throw` nos dois, nomeando `MAX_WHEN_DEPTH`/`MAX_WHEN_NODES`; profundidade 8 e 100 nós **passam** (o limite é inclusivo e testado nas duas bordas) |
| TC-DSL-5 (**proibitivo — P3**) | `not` NÃO casa por ausência | evento **sem** o campo | `{when:{not:{field:'x',operator:'EQ',value:'a'}}}` | **`false`** (a referência devolveria `true`) |
| TC-DSL-6 | `IS_SET` é o único total | evento sem o campo | `{when:{not:{field:'x',operator:'IS_SET'}}}` | **`true`** — "campo ausente" é expressável de propósito |
| TC-DSL-7 | 3 valores na composição | evento com folha A `false` e folha B indecidível | `all` / `any` dos dois | `all` → `false`; `any` → `false` (UNKNOWN colapsa na raiz) |
| TC-DSL-8 | `valueField` — auto-concessão | `{actorId:'u1', targetId:'u1'}` e `{actorId:'u1', targetId:'u2'}` | `{field:'actorId',operator:'EQ',valueField:'targetId'}` | `true` / `false` |
| TC-DSL-9 (**guard**) | `valueField` anti-falso-positivo | evento **sem** `targetId`; e evento sem os dois | idem | **`false`** nos dois; e `value` + `valueField` juntos → `throw` |
| TC-DSL-10 | `STARTS_WITH` | `eventType:'service-binding.created'` | `STARTS_WITH 'service-binding'` | `true`; `'binding'` → `false`; case-insensitive com trim |
| TC-DSL-11 (**retrocompat**) | forma plana v1 compila igual | as 6 definições **literais** de `srv/packs/btp-audit-baseline.v1.json` | `compile(def)` | veredito idêntico ao da suíte atual; `predicate.field`/`.operator` preenchidos |
| TC-DSL-12 (**retrocompat**) | snapshot congelado | string JSON de `RuleVersions.definition` no shape v1 (sem `when`) | `compile(str)` | compila e casa; `buildDefinition` de regra simples produz **a mesma string** de hoje (`assert.strictEqual`) |
| TC-DSL-13 | registry × modelo | — | `OPERATOR_NAMES` vs enum `RuleOperator` do CSN | conjuntos idênticos, **inclusive** com os comentados de fora dos dois (P6) |
| TC-DSL-14 | catálogo gerado | fixtures de `audit.configuration` **e** `audit.security-events` | `listRuleAttributes()` × chaves que `mapAuditlog` produz | catálogo ⊇ chaves produzidas; toda chave sem ponto; `eventType.values` ⊇ `CANONICAL_TABLE` |
| TC-DSL-15 (**serviço**) | validação na escrita OData | — | `POST /main/Rules {definition:'{"when":{"any":[]}}'}`; e `POST` com árvore válida | **400** `rule_definition_invalid` nomeando o nó / **201** — `test/integration/test-rule-dsl-service.js` |

**Mutações de prova** (exit 1 no caso alvo; aplicadas e revertidas **por edição, com hash do arquivo conferido**): **M-DSL-1** trocar o colapso da raiz de `=== TRUE` para `!== FALSE` → TC-DSL-5/7 falham; **M-DSL-2** remover `assertShape` → TC-DSL-3/4 falham; **M-DSL-3** remover a guarda de lado ausente do `valueField` → TC-DSL-9 falha; **M-DSL-4** acrescentar chave em `normalized` sem entrada em `NORMALIZED_FIELDS` → TC-DSL-14 falha; **M-DSL-5** emitir `when` também em regra simples → TC-DSL-12 falha (é a mutação que protege o `snapshotHash`).

**Suíte existente atualizada, não substituída:** `test/lib/test-rule-evaluator.js:25-30` (*"exatamente os 6 operadores da v1"*) passa a afirmar o conjunto novo, e `:33` mantém `'REGEX'`, `'LIKE'`, `'eq'`, `'constructor'`, `'__proto__'` na lista de recusados — a proibição de regex continua **asserida** (§3.4).

### 5.2 Cadeia de observação — regra composta, do editor ao veredito

| # | Elo | Fonte de verdade (SQL, OData, log, UI) | Ação se quebrar |
|---|---|---|---|
| 1 | Autor simula a árvore antes de salvar | `POST /main/dryRunRule {definition:'{"when":{"all":[…]}}'}` → **200** `{evaluated>0, matched, sample[]}` | 400 → `compile` recusou; ler o `path` na `message`. 500 → `compile` lançou fora do envelope |
| 2 | Definição inválida é recusada **na escrita** | `POST /main/Rules {definition:'{"when":{"any":[]}}'}` → **400** `rule_definition_invalid`, `message` citando `when.any` | 201 → o `before` da §4.3 não foi registrado (call site ausente) |
| 3 | **SQL bruto** — a árvore chegou ao histórico imutável | `SELECT DEFINITION FROM MAV_CONTEXT_RULEVERSIONS WHERE RULE_ID='<id>' ORDER BY VERSIONNO DESC` → JSON com chave `"when"` e **sem** `"field"` de topo | sem `when` → `buildDefinition` velho ainda em uso em um dos 2 caminhos (§0.1 item 5) |
| 4 | **SQL bruto** — regra simples NÃO regrediu | `SELECT SNAPSHOTHASH FROM MAV_CONTEXT_MATRIXVERSIONS WHERE MATRIX_ID='<baseline>'` antes e depois de um `pack-sync` → **mesmo hash** | hash mudou → `when` está sendo emitido em regra simples (M-DSL-5) |
| 5 | Matriz ativa produz achado pela árvore | log do worker `[classifier] matrices=1 rules=N classified=… matched=≥1` + `SELECT COUNT(*) FROM MAV_CONTEXT_FINDINGS WHERE RULE_ID='<id>'` → ≥ 1 | `matched=0` com evento casável → colapso da raiz invertido, ou snapshot sem a árvore |
| 6 | UI oferece o vocabulário real | `GET /main/listRuleAttributes()` → 12 entradas, nenhuma com ponto; inspeção do app `ctx-rules`: o texto de ajuda **ainda** ensina `usuario.email` | elo **conhecidamente quebrado** — é a `DT-CTX-RULES-DOTPATH-HELP-01` (§4.6), cujo fecho é de `PLAN_CTX_MOTOR_UI_AUTORIA` |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Emitir `when` também em regra simples muda o JSON do snapshot e **muda o `snapshotHash`** de toda matriz publicada | `pack-sync` republica tudo no 1º tick; trilha de auditoria poluída sem mudança real | Decisão §3.3: `when` só quando `Rules.definition` existe; TC-DSL-12 compara a string byte a byte; **M-DSL-5** prova que o teste discrimina; elo 4 da §5.2 confere em runtime |
| R2 | Duas cópias de `buildDefinition` (§0.1 item 5) — acrescentar `when` só numa | Regra publicada pelo `pack-sync` perde a árvore **em silêncio** | `rule-definition.js` como ponto único (§4.2); checklist exige `grep` provando **0** definições locais restantes |
| R3 | Lógica de 3 valores muda o veredito de alguma regra existente | Falso negativo em produção, invisível | Para 1 folha, `UNKNOWN` colapsa em `false` — **idêntico** a `:119-120`; TC-DSL-11/12 rodam as 6 definições reais do pack; a suíte vigente inteira verde é critério |
| R4 | Registry expandido derruba o boot por dessincronia com o enum CDS (`srv/service.js:254-263`) | Serviço não sobe | É a proteção funcionando, não o risco: TC-DSL-13 acusa antes do deploy; comentar operador projetado nos **dois** lados é item de checklist |
| R5 | O ADR do D-B (§3.3) atrasa e a frente inteira represa (o M2–M5 dependem do M1) | Fila da onda do motor parada | A opção **B** (discretas `not null` mantidas) já está decidida como fallback: se o ADR recusar o relaxamento, a execução segue com B **sem redesenho**. Só a escolha entre A e B depende do ADR — a coluna `definition` e todo o resto não |
| R6 | `MAX_WHEN_NODES = 100` estreito demais para alguma regra real do corpus | Regra do M5 não porta | Profundidade real medida = 2 e ≤ 12 campos avaliáveis: 100 nós é ordens de grandeza acima. Se o M5 encontrar contraexemplo, o limite é constante única, alterável com teste — e o contraexemplo entra como caso de TC-DSL-4 |
| R7 | `rule_definition_invalid` ausente do §6 do contrato de erro faz a paridade bidirecional de [PLAN_CTX_GUARDS_COBERTURA](done/PLAN_CTX_GUARDS_COBERTURA.md) nascer vermelha | Suíte do PLAN seguinte falha por dívida herdada | Este PLAN acrescenta a linha (§4.6) — 1 linha, na janela em que já reescreve a doc do domínio |
| R8 | Escopo escorregar para agregação/vocabulário durante a execução | Estouro do alvo de 300–700 linhas | §1 e §3 declaram os 4 donos por nome; nenhum campo de `aggregate`/`window`/`groupBy` entra no schema nesta frente (`grep -rniE "aggregate\|groupBy\|threshold" srv/ db/` deve permanecer **0** — é item de checklist) |

**Fora de escopo, com dono nomeado:** agregação/threshold/janela → `PLAN_CTX_MOTOR_AGREGACAO` (M3); retenção/expansão do payload e enriquecimento por categoria → `PLAN_CTX_MOTOR_VOCABULARIO` (M2 — **é ele que destrava 59% das regras do corpus**, e nenhuma ampliação de DSL as traz junto sem ele); construtor visual, editor JSON e validador client-side → `PLAN_CTX_MOTOR_UI_AUTORIA` (M4, no shell); tradução das 44 regras lógicas em packs → `PLAN_CTX_MOTOR_PACK_BASELINE` (M5). Os quatro **ainda não existem como arquivo**. **Resíduos ainda sem dono (candidatos — não inflar aqui):** `ENDS_WITH`/`NOT_IN_LIST`/numéricos ativados quando houver consumidor; subconjunto seguro de curinga em lugar de regex (§3.4, opção E → M5); traço por condição no `dryRunRule` (qual nó casou — pedido natural da UI, dono M4); i18n dos rótulos do catálogo além de `{pt, en}`.

---

## 7. Checklist

- [ ] Árvore — guarda **E** call site: `grep -n "MAX_WHEN_DEPTH\|MAX_WHEN_NODES\|assertShape" srv/lib/rule-evaluator.js` → definição dos 3; `grep -n "compileNode\|test3" srv/lib/rule-evaluator.js` → compilador **e** uso dentro de `compile()`; TC-DSL-1..7 verdes e M-DSL-1/M-DSL-2 provadas
- [ ] Validação na escrita — guarda **E** call site: `grep -n "ruleDefinitionInvalid" srv/service.js` → hit **dentro do `before ['CREATE','UPDATE'] Rules`** (`:481-500`), além dos 3 já existentes nas actions; TC-DSL-15 verde
- [ ] `valueField`: `grep -c "valueField" srv/lib/rule-evaluator.js` → ≥ 1; TC-DSL-8/9 verdes; M-DSL-3 provada
- [ ] Ponto único do snapshot: `grep -rn "function buildDefinition" srv/` → **1 hit**, em `srv/lib/rule-definition.js`; `grep -n "rule-definition" srv/service.js srv/lib/pack-sync.js` → 2 hits (os dois consumidores)
- [ ] Registry × modelo: `grep -c "STARTS_WITH" db/schema.cds srv/lib/rule-evaluator.js` → ≥ 1 em cada; `grep -c "PENDENTE-CONSUMIDOR" db/schema.cds srv/lib/rule-evaluator.js` → mesma contagem nos dois arquivos (P6); TC-DSL-13 verde
- [ ] Catálogo gerado: `grep -n "NORMALIZED_FIELDS" srv/connectors/normalize.js srv/lib/rule-attributes.js` → definição + consumo; `grep -c "normalized\[" srv/connectors/normalize.js` → o objeto literal de `:177-190` **não** sobreviveu; `grep -n "listRuleAttributes" srv/service.cds srv/service.js` → declaração + handler; TC-DSL-14 verde e M-DSL-4 provada
- [ ] Retrocompatibilidade: TC-DSL-11/12 verdes; `installContentPack('btp-audit-baseline')` sem diff em `srv/packs/btp-audit-baseline.v1.json`; **hash de `MatrixVersions.snapshotRules` da baseline inalterado** (elo 4 da §5.2)
- [ ] Escopo: `grep -rniE "aggregate|groupBy|threshold|window" srv/ db/` → **0**; `grep -rn "regex\|RegExp" srv/lib/rule-evaluator.js` → **0** fora do comentário de proibição
- [ ] ADR-0015: `grep -rn "ADR-0015" srv/` → **0** (as 3 citações passaram a ADR-0024 — §0.1 item 1)
- [ ] D-B: relaxamento `not null` de `Rules.field`/`operator` presente **somente se** o ADR estiver Aceito na opção A; sem ADR, opção B entregue e a pendência referenciada no §3.3
- [ ] `node --check` sem erro nos 6 arquivos JS tocados/criados; `npx cds compile db --to sql` exit 0 com a única diferença de DDL sendo `RULES.DEFINITION` (+ o `NULL` das duas colunas, se opção A)
- [ ] `npm test` → baseline vigente + 2 suítes novas, **0 FAIL**, sem regressão; M-DSL-1..M-DSL-5 provadas
- [ ] Docs na mesma janela: `docs/api/01_Motor_de_Regras.md` com árvore/limites/`valueField`/`STARTS_WITH`/`listRuleAttributes`; `grep -c "rule_definition_invalid" docs/api/00_Contrato_de_Erro.md` → ≥ 1; coleção `docs/api/requests/01_motor_de_regras.http` com os 3 casos novos
- [ ] `DT-CTX-RULES-DOTPATH-HELP-01` registrada em [`DIVIDAS_PENDENTES.md`](../debt/DIVIDAS_PENDENTES.md) **e** na [`CONSOLIDADA`](../debt/DIVIDA_TECNICA_CONSOLIDADA.md), com o dono do fecho nomeado (`PLAN_CTX_MOTOR_UI_AUTORIA`)

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | **Probes e âncoras, antes de qualquer edição:** (a) re-validar por **nome de entidade/elemento** as âncoras de `db/schema.cds` e `srv/service.js` citadas aqui — [PLAN_CTX_GUARDRAILS_CUD](done/PLAN_CTX_GUARDRAILS_CUD.md) roda antes e desloca linhas; (b) capturar o `snapshotHash` da matriz baseline no DEV (linha de base do elo 4 da §5.2); (c) leitura obrigatória do avaliador e do matcher de agregação da referência (harvest — P8, sem import) | scratchpad |
| 1 | Compilador de árvore: 3 valores, `assertShape`, limites, `valueField`, `STARTS_WITH` + projetados comentados; cabeçalho reescrito e citação ADR corrigida (§4.1) | `srv/lib/rule-evaluator.js` |
| 2 | Ponto único do snapshot e remoção das 2 cópias (§4.2) | `srv/lib/rule-definition.js`, `srv/service.js`, `srv/lib/pack-sync.js` |
| 3 | Coluna `definition` (+ relaxamento se o ADR aceitar A) e enum com o valor novo + projetados comentados | `db/schema.cds` |
| 4 | Validação de `definition` no `before` de `Rules`, parâmetro de `UpsertSimpleRule`, `listRuleAttributes` + `RuleAttribute` (§4.3) | `srv/service.js`, `srv/service.cds` |
| 5 | `NORMALIZED_FIELDS` exportado e consumido pelo mapper; catálogo derivado (§4.4/§3.5) | `srv/connectors/normalize.js`, `srv/lib/rule-attributes.js` |
| 6 | `CONTENT_FIELDS` + `normalizeValue` (§4.5) | `srv/lib/content-packs.js` |
| 7 | Suítes novas TC-DSL-1..15 + atualização da asserção de 6 operadores; mutações M-DSL-1..5 | `test/lib/test-rule-dsl.js`, `test/integration/test-rule-dsl-service.js`, `test/lib/test-rule-evaluator.js` |
| 8 | Docs de API, contrato de erro (§6) e coleção de requests — mesma janela ([PLAN_GUIDE §5.2](../process/PLAN_GUIDE.md)) | `docs/api/01_Motor_de_Regras.md`, `docs/api/00_Contrato_de_Erro.md`, `docs/api/requests/01_motor_de_regras.http` |
| 9 | Registrar a `DT-CTX-RULES-DOTPATH-HELP-01` nos dois registries (§4.6) | `docs/debt/DIVIDAS_PENDENTES.md`, `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` |
| 10 | Rodar suítes e lints; comparar com baseline (§7) | — |

**Estimativa:** ~470 linhas de implementação (avaliador ~+200, `rule-attributes.js` ~90, `normalize.js` ~+45, `service.js` ~+55, `rule-definition.js` ~45, `service.cds`/`schema.cds`/packs ~35) + ~300 de teste — dentro do alvo de 300–700 do [PLAN_GUIDE §6](../process/PLAN_GUIDE.md).

---

**§9 Frontend — não se aplica:** nenhuma mudança de app UI5 nesta frente. O construtor visual, o editor JSON e o validador client-side são de `PLAN_CTX_MOTOR_UI_AUTORIA`, no repositório do shell; o elo 6 da §5.2 é inspeção de um app existente e documenta um defeito de texto já registrado como DT (§4.6).
