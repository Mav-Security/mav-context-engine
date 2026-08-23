# PLAN — Motor de regras M1: a árvore `when` do Sentinel por cópia adaptada (dialeto, validação na escrita e catálogo gerado)

> **✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-08-21** (PROMPT_CTX_MOTOR_DSL, ETAPAs 0–11).
> **Entregue e provado:** os DOIS modos da ADR-0033 operando no DEV — árvore `when` por cópia adaptada (15 operadores, `valueField`, `(?i)`, `all`/`any`/`not`) em `Rules.definition` com validação estrutural na ESCRITA nomeando o nó (`when.any: array vazio` observado em 400 real); modo v1 congelado com **snapshotHash da matriz baseline idêntico por SQL antes/depois do deploy+upgrade** (`fc3eccf2…`); snapshot de árvore no histórico imutável com `when` e SEM chaves planas (SQL bruto); **achado real produzido por matriz ativa casando por árvore** (classifier matched=1 → 1 Finding com rule/matrix/criticality corretos); `listRuleAttributes` devolvendo as 12 chaves sem ponto em pt; paridade executável contra a suíte do Sentinel (TC-DSL-5) com as 2 únicas divergências de veredito nomeadas (ADR r.3); 6 mutações M-DSL-1..6 discriminaram com revert por hash; 48/48 suítes, lint 0 erros; ADR-0033 reescrita atemporal (invariante 12c) e **Aceita**.
> **O que a execução ensinou:** (1) a correção ADR r.3 UNIFICA a guarda de ausência de `eq`/`neq` com o anti-null de `valueField` da origem — M-DSL-2/3 recaem no mesmo predicado, cada lado discriminado por caso distinto; (2) o exemplo de mutação do PLAN para M-DSL-6 (`contains` sem guarda) NÃO discrimina (`coerceStr(undefined)` já devolve false no caso testado) — executada como troca real de operador; (3) `pack-sync` (toCreate) precisava do call site de `definition` que o `CONTENT_FIELDS` sozinho não dá; (4) o `console.warn` de fallback da cópia viola o no-console de `srv/**` — adaptado ao regime de logger; (5) plano FREE (1 fonte) obriga o probe DEV a reutilizar a fonte real do tenant, com limpeza por `nativeEventId`/`event_ID`.

**TL;DR:** Materializa a [ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md): o MCE ganha a árvore booleana `when` do Sentinel — **cópia adaptada** do avaliador (`sentinel/srv/lib/rule-evaluator.js`), dialeto idêntico (`all`/`any`/`not`, folha `{field, op, value|valueField}`, **15 operadores** incluindo `regex` com teto 500, `(?i)` para ignore-case) — armazenada como JSON autoritativo na coluna nova `Rules.definition`, com o modo v1 (`field`/`operator`/`value` em colunas) preservado para sempre como compatibilidade. O que o MCE acrescenta à cópia é o que a ADR exige: **validação estrutural na escrita** com erro nomeando o caminho do nó (`rule_definition_invalid`), limites `MAX_WHEN_DEPTH`/`MAX_WHEN_NODES`, guarda de ausência em `eq`/`neq` e rejeição das ambiguidades que o Sentinel aceita em silêncio — sem mudar o veredito de nenhuma árvore válida. Completam a entrega o catálogo de atributos **gerado** do vocabulário do normalizador (`listRuleAttributes`) e o ponto único de montagem do snapshot. Origem da decomposição M1..M5: levantamento de paridade do motor (`../temp/healthcheck-mce-vs-sentinel/08_MOTOR_DE_REGRAS_PARIDADE.md`, fora do repositório).
**Status:** Executado *(2026-08-21; aprovado e autorizado a derivar+executar pelo operador no mesmo ato da revisão para a ADR-0033, com a diretriz de aderência máxima ao motor do Sentinel)*
**Dependências:** [ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) (dialeto + armazenamento — este PLAN materializa, não re-decide; a promoção do ADR a Aceita, com reescrita atemporal, é etapa da execução por decisão do operador) · [ADR-0024](../../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) (matriz é a unidade de ativação; snapshot-only) · [ADR-0022](../../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) (conteúdo managed × estado do cliente) · [PLAN_CTX_MASTER](../PLAN_CTX_MASTER.md) §1.5/P1 (harvest = cópia adaptada, nunca import cross-repo) · [PLAN_CTX_GUARDRAILS_CUD](PLAN_CTX_GUARDRAILS_CUD.md), [PLAN_CTX_I18N_BACKEND](PLAN_CTX_I18N_BACKEND.md) e [PLAN_CTX_GUARDS_COBERTURA](PLAN_CTX_GUARDS_COBERTURA.md) executados — os handlers de `Rules`, os bundles i18n e os guards de cobertura **já existem**: esta entrega edita o que está lá (fragmentos `detail_*` novos entram nos 3 bundles; asserções de cobertura que fotografam o repositório são atualizadas na mesma janela).
**Escopo:** Service (`srv/lib/`, `srv/service.js`, `srv/service.cds`) | Schema (1 coluna nova + relaxamento de `not null` conforme ADR-0033) | Conectores (`srv/connectors/normalize.js` — vocabulário exportado) | Testes | Docs de API | ADR (reescrita atemporal + Status). **Sem worker novo. Sem app UI5** (o construtor visual é `PLAN_CTX_MOTOR_UI_AUTORIA`/M4). **Agregação fica fora** (`type:'aggregate'` — M3; o dialeto já a comporta, a compilação do M1 aceita só `event`).
**Arquivos afetados:**
- `srv/lib/rule-evaluator.js` — **cópia adaptada** do `evaluateWhen` do Sentinel (15 operadores, `valueField`, `(?i)`, tetos 500/200) + `assertShape` (validação estrutural com caminho do nó) + `compile()` preservando a assinatura v1; o registry v1 (6 operadores CAIXA_ALTA) congela intacto
- `srv/lib/rule-definition.js` — **NOVO**: ponto único de montagem do snapshot (hoje há **duas cópias** de `buildDefinition` — `srv/service.js:227-237` e `srv/lib/pack-sync.js:36-46`, §0.1)
- `srv/lib/rule-attributes.js` — **NOVO**: catálogo de atributos avaliáveis **derivado** de `normalize.js` + dos operadores do dialeto
- `srv/connectors/normalize.js` — `NORMALIZED_FIELDS` exportado e **consumido pelo próprio mapper** (`:177-190`)
- `srv/service.js` — validação de `definition` no `before ['CREATE','UPDATE'] Rules`, parâmetro novo em `UpsertSimpleRule`, handler de `listRuleAttributes`
- `srv/service.cds` — parâmetro `definition` em `UpsertSimpleRule`, `function listRuleAttributes()` + `type RuleAttribute`
- `db/schema.cds` — `Rules.definition : LargeString` (**NOVA**, nullable); `field`/`operator` relaxadas para nullable (ADR-0033, regra 2)
- `srv/lib/content-packs.js` — `CONTENT_FIELDS` ganha `definition`; `normalizeValue` aceita objeto
- `srv/lib/pack-sync.js` — passa a consumir `rule-definition.js` (elimina a cópia)
- `test/lib/test-rule-dsl.js`, `test/integration/test-rule-dsl-service.js` — **NOVOS**: TC-DSL-1..15 (inclui paridade literal com casos do Sentinel)
- `test/lib/test-rule-evaluator.js` — atualizado: o registry v1 permanece 6 operadores (asserção intacta); a lista de recusados do **enum v1** mantém `'REGEX'` (a árvore traz `regex` pelo dialeto, fora do enum)
- `docs/api/01_Motor_de_Regras.md`, `docs/api/00_Contrato_de_Erro.md`, `docs/api/requests/01_motor_de_regras.http` — dialeto, operadores, `listRuleAttributes`, linha de `rule_definition_invalid` no §6
- `docs/architecture/adr/ADR-0033-*.md` — reescrita na forma atemporal (AGENTS.md 12c) + `Status: Aceita` (autorizado pelo operador em 2026-08-21)
- `docs/debt/DIVIDAS_PENDENTES.md` + `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` — DT nova do texto de ajuda do app de regras (§4.6)

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **O avaliador não ganha nenhuma dependência** — nem `@sap/cds` (`srv/lib/rule-evaluator.js:10-11`); o do Sentinel também é JS puro | Sem engine de regex externa, sem parser de terceiro, sem worker thread; o módulo continua carregável por `require` direto em unit |
| P2 | **Dialeto da árvore = o do Sentinel, na grafia do Sentinel** ([ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) regra 1) | `op` minúsculo (`eq`, `contains`, `regex`…), nós `all`/`any`/`not`, `valueField` em `eq,neq,gt,gte,lt,lte`, tetos `MAX_REGEX_LEN=500`/`MAX_FIELD_NAME_LEN=200`, `(?i)` para ignore-case. **Nada de tradutor de dialeto**: regra do Sentinel porta como blob |
| P3 | **O modo v1 congela com a própria semântica** — colunas `field`/`operator`/`value`, 6 operadores CAIXA_ALTA, coerção lowercase, "campo ausente nunca casa" (`srv/lib/rule-evaluator.js:119-120`, asserido em `test/lib/test-rule-evaluator.js:79-87`) | Retrocompatibilidade é **veredito idêntico**: todo snapshot publicado e toda regra viva de 1 condição continuam avaliando pelo caminho v1, byte a byte. O enum CDS `RuleOperator` **não ganha valor nenhum** — a árvore não passa pelo enum |
| P4 | **O avaliador recebe SEMPRE snapshot publicado, nunca a linha viva** ([ADR-0024](../../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) decisões 2 e 8) | A árvore viaja dentro de `RuleVersions.definition` (`db/schema.cds:344`) e de `MatrixVersions.snapshotRules` (`:298`); a coluna nova em `Rules` é **fonte de autoria**, nunca fonte de avaliação |
| P5 | **A MATRIZ é a unidade de ativação; publicar ≠ ativar** ([ADR-0024](../../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md)) | Nenhuma regra composta detecta nada por existir; este PLAN não toca o ciclo editorial |
| P6 | **Guard de boot modelo × evaluator continua valendo — para o v1** (`srv/service.js:254-263`) | O enum v1 e o registry v1 permanecem amarrados e intactos; o registry do dialeto é fechado por código copiado + teste de paridade, não pelo enum |
| P7 | **Semântica do Sentinel prevalece na árvore; correções são as da ADR e SÓ elas** ([ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) regra 3) | Negativos do dialeto casam ausência como no Sentinel (`notContains` com campo ausente → `true`; presença explícita é `exists`); as correções da cópia: guarda de ausência em `eq`/`neq` sem `valueField`, e as rejeições **na escrita** (§3.2). Nenhuma "melhoria" extra de semântica |
| P8 | **Harvest = cópia adaptada, nunca import cross-repo** ([PLAN_CTX_MASTER](../PLAN_CTX_MASTER.md) §1.5/P1) | `sentinel/srv/lib/rule-evaluator.js` é leitura obrigatória e fonte da cópia; nada dele é `require`do — o grep de import cross-repo continua 0 |
| P9 | **ADR se escreve cravado na pedra** (AGENTS.md 12c, diretriz do operador 2026-08-21) | A execução reescreve a ADR-0033 na forma atemporal (Decisão autossuficiente, sem narrativa comparativa) e promove `Status: Aceita` — autorização dada; é a última etapa antes da validação consolidada |

### 0.1 Correção de premissa herdada — âncoras do levantamento que a leitura do código desmente

O levantamento foi medido no working tree e é fiel no essencial, mas as referências abaixo não se verificam como escritas. Um PROMPT derivado delas editaria a linha errada:

1. **`ADR-0015` está ARQUIVADO, não é contrato vivo.** O código o cita em três lugares (`srv/lib/rule-evaluator.js:6`, `srv/service.js:7`, `srv/service.js:220`) como "CONTRATO CENTRAL". O sucessor é o [ADR-0024](../../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md), cuja decisão 8 re-afirma o que sobrevive. As 3 citações são corrigidas nesta entrega (3 linhas de comentário, nos arquivos que o PLAN já abre).
2. **"Campo ausente nunca casa" (v1) — `:45-50` é o COMENTÁRIO; a execução está em `:119-120`.** É a linha que o modo v1 preserva intacta (P3).
3. **Guard de boot: `:249-263` mistura duas coisas.** `:249-252` resolve os 4 enums do modelo; o guard modelo × registry é `:254-263` — o item a manter verde.
4. **`buildDefinition` está DUPLICADO.** `srv/service.js:227-237` e `srv/lib/pack-sync.js:36-46` são o mesmo corpo. Acrescentar a árvore em um só faria a regra publicada pela action carregar `when` e a publicada pelo `pack-sync` perdê-lo — em silêncio. Daí o `srv/lib/rule-definition.js` (§4.2).
5. **A proibição de `regex` era do REGISTRY V1 e assim permanece** — comentário do módulo (`srv/lib/rule-evaluator.js:13-15`), teste que recusa `'REGEX'` no enum (`test/lib/test-rule-evaluator.js:33`) e doc pública (`docs/api/01_Motor_de_Regras.md:141`). A ADR-0033 traz `regex` **pelo dialeto da árvore**, fora do enum: o teste do enum v1 continua recusando `'REGEX'` (correto — o enum não ganha o valor); o comentário do módulo e a doc pública são reescritos para descrever os dois modos.

---

## 1. Contexto

### 1.1 Estado atual

- **A regra é uma tupla única.** O compilador desestrutura exatamente `{field, operator, value}` (`srv/lib/rule-evaluator.js:94`) e o lookup é plano (`event[key]`, `:118`). Não há composição booleana: `grep -rnE "'(all|any|not)'" srv/lib/` → **0**; `grep -rn "valueField" srv/ db/` → **0**.
- **6 operadores** (`:53-60`) com coerção única e textual (`String(v).trim().toLowerCase()`, `:38-40`): `EQ`, `NE`, `CONTAINS`, `NOT_CONTAINS`, `IN_LIST`, `IS_SET`. Enum espelho em `db/schema.cds:28-35`, amarrado pelo guard de boot.
- **A definição vive em três lugares:** colunas discretas na linha viva (`db/schema.cds:188-190`), JSON congelado em `RuleVersions.definition` (`:344`) e o mesmo JSON embutido em `MatrixVersions.snapshotRules` (`:298`, montado por `srv/lib/matrices.js:60-69`).
- **A compilação já é chamada nos 5 pontos certos** — `UpsertSimpleRule` (`srv/service.js:569`), `publishRule` (`:587`), `dryRunRule` (`:681`), `content-packs.assertValid` (`srv/lib/content-packs.js:82`) e, tolerante, `classifier.compilePinned` (`srv/lib/classifier.js:62-73`). O que falta não é o call site: é o compilador conhecer a árvore e saber recusá-la quando malformada.
- **O motor de origem da cópia** (`sentinel/srv/lib/rule-evaluator.js`, 444 linhas): `evaluateWhen` recursivo com `all`/`any`/`not` e folha `{field, op, value|valueField}` (`:69-214`); 15 operadores; `valueField` restrito a 6 com guarda anti-null (`:126,130`); `(?i)` (`:157-159`); tetos 500/200 (`:36-37`); fail-soft por regra na leitura (`compileRules` → `invalidRules`, `:284-396`). Na escrita, o Sentinel só valida JSON-parse e o bloco `aggregate` — a árvore `when` entra sem validação nenhuma (`sentinel/srv/lib/apply-rules-service-handlers.js:302-316`), e é esse o defeito nº 1 que a cópia não herda.
- **Não há catálogo de atributos.** O vocabulário canônico existe (`srv/connectors/normalize.js`: `CANONICAL_TABLE:86-113`, 12 chaves montadas em `:177-190`), mas nada o expõe: `grep -rn "listRuleAttributes" srv/ docs/` → **0**.
- **O texto de ajuda do app de regras ensina sintaxe que o motor não executa** — `mav-context-engine-shell/apps/ctx-rules/webapp/i18n/i18n.properties:242` e `:127` (`usuario.email`, dot-path inexistente). Sem DT registrada.
- **`rule_definition_invalid` não está no §6 do contrato de erro.** Implementado (`srv/lib/errors.js:214-216`) e documentado no domínio (`docs/api/01_Motor_de_Regras.md:191`), ausente das tabelas de [`00_Contrato_de_Erro.md`](../../api/00_Contrato_de_Erro.md).
- **A suíte fixa o registry v1.** `test/lib/test-rule-evaluator.js:25-30` afirma "exatamente os 6 operadores da v1" e `:33` recusa `'REGEX'` — as duas asserções **permanecem verdadeiras** nesta entrega (P3/P6).

### 1.2 Problema

Uma regra real de segurança quase nunca é uma condição. *"Alteração de role collection **que não seja** feita pela conta de serviço"*, *"o ator concedeu privilégio **a si mesmo**"* e *"criação de service key **fora** do espaço de produção"* são, respectivamente, `all` + `not`, comparação campo-a-campo e `all` de duas folhas — **nenhuma é expressável hoje**. O corpus real (56 regras do Sentinel, 44 lógicas) exercita 8 operadores, `all`/`any` e `valueField` — superfície conhecida e validada, que a [ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) decidiu adotar por cópia, não reinventar. Do lado de quem escreve, o produto hoje aceita o erro em silêncio: definição inerte passa por `UpsertSimpleRule`, é publicada, entra no snapshot e só desaparece como `warn` do classificador (`srv/lib/classifier.js:69`).

### 1.3 Objetivo (verificável)

1. `POST /main/dryRunRule` com `definition = {"when":{"all":[{"field":"eventType","op":"contains","value":"rolecollection"},{"not":{"field":"actorId","op":"eq","value":"sb-mav"}}]}}` → **200** com `evaluated > 0` e `matched` coerente com o SQL da mesma janela.
2. `POST /main/dryRunRule` com `{"when":{"any":[]}}`, com `{"when":{"all":[],"any":[]}}` ou com aninhamento de profundidade 9 → **400** `rule_definition_invalid`, com a `message` **nomeando o caminho do nó** (ex.: `when.all[1].any: array vazio`).
3. `POST /main/Rules {definition:'…json inválido…'}` (escrita OData direta, sem action) → **400** — hoje a coluna nem existe e o caminho aceitaria qualquer texto.
4. Regra com `valueField`: evento com `actorId === targetId` casa; evento em que **qualquer** dos dois lados está ausente **não** casa (guarda do Sentinel, preservada na cópia).
5. **Paridade de dialeto:** os casos de avaliação da suíte do Sentinel (`sentinel/test/test-rule-evaluator.js` — operadores, árvore composta, `valueField`, `ACCESS_PRINCIPAL_GRANT_SELF`) reproduzidos sobre a cópia produzem **os mesmos vereditos** — exceto os cobertos pelas correções da ADR regra 3, cada exceção nomeada no teste.
6. `GET /main/listRuleAttributes()` → as **12 chaves** do evento normalizado com rótulo, exemplo e (quando aplicável) valores canônicos; nenhuma chave com ponto.
7. **Retrocompatibilidade:** `SELECT definition FROM MAV_CONTEXT_RULEVERSIONS` de qualquer versão publicada antes da entrega continua compilando e produzindo o mesmo veredito; `installContentPack('btp-audit-baseline')` instala as 6 regras sem nenhuma mudança no arquivo do pack; `buildDefinition` de regra simples produz a **mesma string** de hoje (preserva `snapshotHash`).

---

## 2. Modelo de dados

Conforme a [ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) regra 2 — uma coluna nova + relaxamento de `not null`, tudo aditivo:

```cds
entity Rules : cuid, managed {
  // … campos existentes (db/schema.cds:185-206) …

  // `field`/`operator` passam a NULLABLE: regra em modo árvore os deixa NULL.
  // O guard de service exige EXATAMENTE UM modo por linha (ADR-0033 r.2).
  field    : String(60);          // era not null
  operator : RuleOperator;        // era not null

  // NOVA · autoritativa quando presente · dialeto do Sentinel: {"when": <nó>}
  // com nós all/any/not e folha {field, op, value|valueField} — op minúsculo.
  // Compilada na escrita, na publicação e na instalação de pack.
  definition : LargeString;
}
```

**Sem DDL de migração de dados:** coluna nullable acrescentada + `ALTER … NULL` no upgrade do container; nenhuma linha existente muda. `RuleVersions.definition` e `MatrixVersions.snapshotRules` **não mudam de tipo nem de shape** — a árvore viaja como a chave `when` dentro do JSON que eles já guardam.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Rules` | **Existente** | `db/schema.cds:185` |
| `Rules.definition` | **NOVA (criada neste PLAN)** | `db/schema.cds` §2 |
| `Rules.field`/`operator` nullable | **Alteradas (neste PLAN, ADR-0033 r.2)** | `db/schema.cds:188-189` |
| `RuleVersions` / `MatrixVersions` | **Existentes** (shape inalterado) | `db/schema.cds:341` / `:292` |
| `RuleOperator` (enum v1) | **Existente — INALTERADO** (P3/P6) | `db/schema.cds:28-35` |
| `rule-definition.js`, `rule-attributes.js` | **NOVOS (criados neste PLAN)** | `srv/lib/` |
| `NORMALIZED_FIELDS` | **NOVO (criado neste PLAN)** | `srv/connectors/normalize.js` |
| `listRuleAttributes` / `RuleAttribute` | **NOVOS (criados neste PLAN)** | `srv/service.cds` |
| `rule_definition_invalid` | **Existente** (ganha linha no §6 do contrato) | `srv/lib/errors.js:214-216` |

---

## 3. Arquitetura — decisões

### 3.1 O avaliador da árvore é a CÓPIA, não um desenho novo

A [ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) fecha a decisão central: o valor do motor de origem é o **comportamento validado**, e a cópia adaptada o preserva. Consequências de desenho que este PLAN só executa:

- **`evaluateWhen` entra por cópia** com a estrutura, os operadores, as coerções (`String()`/`Number()`, case-sensitive), as guardas de ausência dos operadores textuais (`contains`/`startsWith`/`endsWith` exigem valor presente; `notContains` casa ausência; `exists` = não-nulo e não-branco; `regex` trata ausente como `''`), o `valueField` com anti-null, o `(?i)` e os tetos 500/200. A adequação é de fronteira, não de semântica: o `flat` do Sentinel é o `normalized` do MCE (12 chaves planas), o `_warn` alimenta o logger do MCE, e os ramos de `aggregate`/`parseWindow` **não entram** (M3).
- **Duas semânticas convivem por modo, cada uma congelada:** o modo v1 mantém coerção lowercase e "ausente nunca casa" (P3); a árvore usa a semântica da cópia (case-sensitive; negativos casam ausência; presença explícita é `exists`). A diferença é **documentada na doc do motor** como propriedade de cada modo — nunca "corrigida" de um lado para o outro.
- **Correções da cópia = ADR regra 3, fechadas em lista:** (a) guarda de ausência em `eq`/`neq` sem `valueField` (campo ausente não casa — elimina o quirk `value:"undefined"`); (b) todo o resto é **rejeição na escrita** (§3.2) — o runtime de árvore válida é o da cópia, byte a byte de veredito.

### 3.2 Validação estrutural NA ESCRITA — o que o MCE acrescenta à cópia

O `assertShape` roda **antes** de compilar qualquer folha (árvore hostil não paga compilação) e recusa com `rule_definition_invalid` nomeando o caminho:

| Caso recusado na escrita | Mensagem nomeia |
|---|---|
| nó nulo/ausente; `{"all":[]}`/`{"any":[]}`; nó com 2+ chaves de composição (`all`+`any`…); nó sem composição e sem `field`/`op` | `when.<caminho>: <motivo>` |
| operador fora do dialeto; `in`/`notIn` com `value` não-array; `value` E `valueField` no mesmo nó; `valueField` com operador não suportado | idem |
| `regex` que não compila; padrão > `MAX_REGEX_LEN` | idem |
| profundidade > `MAX_WHEN_DEPTH = 8`; nós > `MAX_WHEN_NODES = 100` | o limite estourado |

**Por que 8 e 100:** a profundidade máxima no corpus real de 56 regras é **2**; 8 é 4× com folga de autoria. Profundidade sozinha não limita trabalho (árvore rasa e larga é o vetor real) — o limite que governa é o de nós: 100 contra ≤ 12 campos avaliáveis é ordens de grandeza acima de regra plausível. Conferidos antes de compilar folha alguma.

**Na leitura (snapshot), a tolerância é a da cópia:** definição corrompida invalida a regra individual com `warn` nominal e a varredura segue — o endurecimento vive na porta de entrada, nunca no worker (§3.5).

### 3.3 Armazenamento — decidido pela ADR-0033 (regra 2); aqui só a mecânica

- **O compilador aceita as DUAS formas, para sempre.** `{field, operator, value}` (modo v1) é lido pelo caminho v1 intacto; a árvore (`{when: …}`) pelo caminho novo. Todo `RuleVersions.definition` e todo `MatrixVersions.snapshotRules` já publicados continuam compilando **sem reescrita** (imutáveis por contrato — ADR-0024 d.2).
- **O snapshot novo é aditivo:** `buildDefinition` inclui `when` **apenas quando `Rules.definition` existe**. Regra simples produz JSON idêntico ao atual — byte a byte —, preservando o `snapshotHash` de matriz (`srv/lib/matrices.js:77-79`) e evitando republicação em massa no primeiro `pack-sync`.
- **`when` e as chaves planas nunca coexistem** no mesmo snapshot; snapshot com os dois é rejeitado na compilação.
- **Guard de modo na linha viva:** exatamente um de {colunas discretas, `definition`} preenchido — `rule_definition_invalid` nomeando o conflito.

### 3.4 `regex` no dialeto — regime decidido pela ADR-0033 (regra 1); aqui as três âncoras

`regex`/`notRegex` chegam **pela árvore**, com o regime da cópia (teto 500, `(?i)`, compilação validada na escrita). O enum v1 **não ganha** `REGEX` — as três âncoras existentes se resolvem assim: o teste do enum v1 (`test/lib/test-rule-evaluator.js:33`) continua recusando `'REGEX'` e continua correto; o comentário do módulo (`:13-15`) e a doc pública (`docs/api/01_Motor_de_Regras.md:141`) são **reescritos** para descrever o regime por modo (v1 sem regex; árvore com regex sob teto + validação). Custo ReDoS residual: aceito e declarado na ADR; mitigação futura (engine linear-time) não muda dialeto.

### 3.5 Catálogo de atributos: GERADO, nunca mantido à mão

`srv/lib/rule-attributes.js` **deriva** de fontes que já são únicas:

| Fonte | O que fornece |
|---|---|
| `NORMALIZED_FIELDS` (**novo**, `srv/connectors/normalize.js`) | as 12 chaves avaliáveis + rótulo/exemplo. **O próprio `mapAuditlog` monta `normalized` iterando esta lista** (`:177-190`) — chave produzida sem catálogo deixa de ser possível |
| `CANONICAL_TABLE` (`normalize.js:86-113`) | valores canônicos de `eventType` por categoria |
| os operadores do dialeto (cópia) + registry v1 | o dropdown nunca oferece operador que o motor recusaria, em nenhum dos modos |

Texto humano no locale do request pelo helper existente (`srv/lib/i18n-content.js`, precedente `listSystemTypes` em `srv/service.js:1669`), allowlist `{pt, en}`.

### 3.6 Tabela de corrida — validação estrita na escrita × tolerância no classificador

| Caminho | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|
| `compile()` na escrita (existente; **passa a validar a árvore**) | síncrono, **0 s** — no próprio request | toda definição que entra por `UpsertSimpleRule`, `publishRule`, `dryRunRule`, `assertValid` de pack e (novo) `before CREATE/UPDATE Rules` | **400** `rule_definition_invalid`, nada persistido |
| `compilePinned()` no classificador (existente, `srv/lib/classifier.js:62-73`) | por job SCAN — `Sources.scanEveryMinutes` ∈ [10, 1440] min | definições **já congeladas** em `MatrixVersions.snapshotRules` | entrada pulada + `warn`; varredura segue |

**Quem chega primeiro:** a escrita, sempre — por construção (definição só entra em snapshot depois de `publishRule`/`publishMatrix`). Divergência de estado terminal aceita: rejeitar na escrita é erro de **autoria** (há quem avisar); pular no runtime é **snapshot legado** — a tolerância é rede de segurança para o passado, e o `warn` é o observável.

### 3.7 Diagrama (ASCII)

```
AUTORIA (síncrona)                                AVALIAÇÃO (worker, snapshot)
POST Rules · UpsertSimpleRule · dryRunRule        MatrixVersions.snapshotRules
      │ definition (JSON, dialeto Sentinel)             │ entry.definition (string)
      ▼                                                 ▼
compile() ── modo v1? ── sim ─► caminho v1 INTACTO (6 ops, lowercase, P3)
      │ não (árvore)                                    │
      ├─► assertShape: prof ≤ 8 · nós ≤ 100 · 1 composição/nó · arrays não
      │   vazios · operador do dialeto · in:array · regex compila ·
      │   value XOR valueField  ──→ 400 rule_definition_invalid (when.all[1].…)
      ▼                                                 ▼
evaluateWhen (CÓPIA do Sentinel: 15 ops,          test(event) → boolean
(?i), valueField anti-null, tetos 500/200,        fail-soft por regra (invalidRules)
+ guarda de ausência em eq/neq)                         │
      └─► publishRule → RuleVersions.definition ──► publishMatrix → snapshot
```

---

## 4. Implementação

### 4.1 `srv/lib/rule-evaluator.js` — a cópia adaptada + o wrapper

```js
// O caminho v1 (compile de {field, operator, value}) permanece INTACTO — :84-124.
// ACRESCENTA-SE:
//   evaluateWhen(node, flat, ctx)  ← CÓPIA de sentinel/srv/lib/rule-evaluator.js:69-214,
//     com UMA correção de semântica (ADR-0033 r.3): eq/neq sem valueField ganham
//     `if (v == null) return false;` — o restante é literal, inclusive _warn/ctx.
//   assertShape(node, path, depth, counter)   ← NOVO (só do MCE): §3.2, roda na escrita.
//   MAX_WHEN_DEPTH = 8, MAX_WHEN_NODES = 100, MAX_REGEX_LEN = 500, MAX_FIELD_NAME_LEN = 200.
//
// compile() mantém assinatura e retorno { field, operator, test(event) }:
//   • modo v1 → exatamente o de hoje;
//   • árvore  → assertShape() + { field: null, operator: null,
//               test: (ev) => evaluateWhen(def.when, ev, ctx) }.
// O cabeçalho :3-27 é reescrito: descreve os DOIS modos e cita ADR-0033/ADR-0024
// (a citação ADR-0015 de :6 morre — §0.1 item 1).
```

### 4.2 `srv/lib/rule-definition.js` (NOVO) — ponto único do snapshot

```js
// Substitui as DUAS cópias idênticas de buildDefinition (srv/service.js:227-237 e
// srv/lib/pack-sync.js:36-46 — §0.1 item 4). Sem @sap/cds: unit puro.
function buildDefinition(rule, sourceIds = []) {
  const base = { criticality: rule.criticality, cooldownMinutes: rule.cooldownMinutes,
                 notify: rule.notify, sources: sourceIds };
  // `when` só quando a regra é de árvore: regra simples produz JSON IDÊNTICO ao
  // de hoje, byte a byte — preserva o snapshotHash (srv/lib/matrices.js:77-79).
  const when = parseWhen(rule.definition);          // null quando a coluna é NULL
  return when ? { when, ...base }
              : { field: rule.field, operator: rule.operator, value: rule.value, ...base };
}
```

### 4.3 `srv/service.js` e `srv/service.cds`

- **`before ['CREATE','UPDATE'] Rules`** (logo após os guards de enum): guard de modo (exatamente um) + `definition` presente → `compile(...)`; falha → `req.reject(ruleDefinitionInvalid(e.detail))`. Batch-aware (`req.data` pode ser array — lição TC-GRD-14).
- **`UpsertSimpleRule`**: parâmetro `definition : LargeString`; a compilação de fecho existente passa a exercitar a árvore.
- **`listRuleAttributes`** — `function listRuleAttributes() returns many RuleAttribute;` com `@(requires: ['Viewer'])`; handler de 1 linha delegando a `rule-attributes.js`.

```cds
type RuleAttribute {
  key         : String(60);
  label       : String(100);
  description : String(500);
  example     : String(200);
  values      : many String(100);
}
```

### 4.4 `srv/connectors/normalize.js` — vocabulário exportado e consumido

`NORMALIZED_FIELDS` (novo, exportado) descreve as 12 chaves com `key`/`label`/`example`/`pick(...)`; `mapAuditlog` (`:177-190`) monta `normalized` **iterando essa lista** — o drift catálogo × mapper vira estruturalmente impossível.

### 4.5 `srv/lib/content-packs.js` e `srv/lib/pack-sync.js`

`CONTENT_FIELDS` (`:102`) passa a `['field','operator','value','criticality','definition']` — o diff do `syncPlan` e o guard de imutabilidade de pack cobrem a árvore sem uma linha a mais. `normalizeValue` (`:105-108`) ganha o caso objeto → `JSON.stringify`. `pack-sync.js` importa `rule-definition.js` e apaga `:36-46`.

### 4.6 Docs, ADR e registries

`docs/api/01_Motor_de_Regras.md`: seção da forma da regra reescrita — os DOIS modos, a tabela dos 15 operadores do dialeto (com semântica de ausência por operador), `valueField`, limites, regime de `regex` por modo; `listRuleAttributes` na tabela de functions. `docs/api/00_Contrato_de_Erro.md` §6: linha de `rule_definition_invalid` (400, `{detail}`). Coleção `.http`: árvore válida, árvore rejeitada, `listRuleAttributes`. **ADR-0033**: reescrita atemporal (AGENTS.md 12c — Decisão autossuficiente, fatos datados só no Contexto) + `Status: Aceita — 2026-08-21` (P9). **DT nova** `DT-CTX-RULES-DOTPATH-HELP-01` (🟠) nos dois registries: o texto de ajuda do app de regras ensina dot-path inexistente; o mecanismo do fecho (catálogo real) é entregue aqui, o texto é de `PLAN_CTX_MOTOR_UI_AUTORIA`.

---

## 5. Testes

### 5.1 Cenários

`test/lib/test-rule-dsl.js` (unit, node puro) salvo onde indicado.

| # | Cenário | Esperado |
|---|---|---|
| TC-DSL-1 | happy: `all` com 2 folhas (dialeto: `op` minúsculo) | `true`; troca de 1 folha → `false` |
| TC-DSL-2 | `any` + `not` aninhados (profundidade 3) | veredito idêntico ao `evaluateWhen` de origem |
| TC-DSL-3 (**guard**) | bordas na ESCRITA: `{when:null}`, `{all:[]}`, `{any:[]}`, `all`+`any` no mesmo nó | `throw rule_definition_invalid` nos 4, caminho do nó na mensagem |
| TC-DSL-4 (**guard**) | limites: profundidade 9 · 101 nós | `throw` nos dois; profundidade 8 e 100 nós **passam** (borda inclusiva testada) |
| TC-DSL-5 (**paridade**) | suíte de origem reproduzida: operadores 15×, árvore composta, `(?i)`, `in` com array, `ACCESS_PRINCIPAL_GRANT_SELF` | mesmos vereditos da suíte do Sentinel, caso a caso |
| TC-DSL-6 (**correção ADR r.3**) | `eq` com campo ausente e `value:"undefined"`; `neq` idem | **`false`**/**`false`** — as ÚNICAS divergências deliberadas de veredito, nomeadas |
| TC-DSL-7 | semântica de ausência dos negativos preservada da cópia | `notContains` sem o campo → `true`; `{not:{field,op:'exists'}}` sem o campo → `true` |
| TC-DSL-8 | `valueField` — auto-concessão | `{actorId:'u1',targetId:'u1'}` → `true`; `'u2'` → `false` |
| TC-DSL-9 (**guard**) | `valueField` anti-null (cópia) + `value`+`valueField` juntos | ausente em qualquer lado → `false`; juntos → `throw` na escrita |
| TC-DSL-10 | `regex` no dialeto | `(?i)` casa sem case; padrão inválido/`>500` → `throw` na escrita; runtime de padrão válido = origem |
| TC-DSL-11 (**retrocompat**) | as 6 definições literais de `srv/packs/btp-audit-baseline.v1.json` | veredito idêntico à suíte atual; `predicate.field`/`.operator` preenchidos |
| TC-DSL-12 (**retrocompat**) | snapshot congelado v1 + `buildDefinition` de regra simples | compila e casa; string **idêntica** à de hoje (`assert.strictEqual`) |
| TC-DSL-13 | guard de modo | linha com discretas E `definition` → `throw`; só um dos modos → passa |
| TC-DSL-14 | catálogo gerado | catálogo ⊇ chaves que `mapAuditlog` produz; nenhuma chave com ponto; `eventType.values` ⊇ `CANONICAL_TABLE` |
| TC-DSL-15 (**serviço**) | escrita OData: `POST /main/Rules {definition:'{"when":{"any":[]}}'}` / árvore válida | **400** nomeando o nó / **201** — `test/integration/test-rule-dsl-service.js` |

**Mutações de prova** (revert por hash): **M-DSL-1** remover `assertShape` do caminho de escrita → TC-DSL-3/4; **M-DSL-2** remover a guarda de ausência de `eq`/`neq` → TC-DSL-6; **M-DSL-3** remover o anti-null do `valueField` → TC-DSL-9; **M-DSL-4** chave nova em `normalized` sem entrada em `NORMALIZED_FIELDS` → TC-DSL-14; **M-DSL-5** emitir `when` também em regra simples → TC-DSL-12 (protege o `snapshotHash`); **M-DSL-6** trocar 1 operador da cópia (ex.: `contains` sem a guarda `v != null`) → TC-DSL-5 (a paridade é executável, não prosa).

**Suíte existente:** `test/lib/test-rule-evaluator.js` permanece verde **sem editar as asserções do v1** — os 6 operadores e a recusa de `'REGEX'` no enum continuam contratos válidos (P3/P6).

### 5.2 Cadeia de observação — regra composta, do editor ao veredito

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Autor simula a árvore | `POST /main/dryRunRule {definition:'{"when":{"all":[…]}}'}` → **200** `{evaluated>0, matched, sample[]}` | 400 → ler o `path`; 500 → `compile` lançou fora do envelope |
| 2 | Definição inválida recusada na escrita | `POST /main/Rules {definition:'{"when":{"any":[]}}'}` → **400** citando `when.any` | 201 → o `before` da §4.3 não registrou |
| 3 | **SQL bruto** — árvore no histórico imutável | `SELECT DEFINITION FROM MAV_CONTEXT_RULEVERSIONS WHERE RULE_ID='<id>' ORDER BY VERSIONNO DESC` → JSON com `"when"`, sem `"field"` de topo | `buildDefinition` velho vivo num dos 2 caminhos |
| 4 | **SQL bruto** — regra simples NÃO regrediu | `SELECT SNAPSHOTHASH FROM MAV_CONTEXT_MATRIXVERSIONS WHERE MATRIX_ID='<baseline>'` antes/depois de `pack-sync` → **mesmo hash** | `when` emitido em regra simples (M-DSL-5) |
| 5 | Matriz ativa produz achado pela árvore | log `[classifier] … matched=≥1` + `SELECT COUNT(*) FROM MAV_CONTEXT_FINDINGS WHERE RULE_ID='<id>'` ≥ 1 | snapshot sem árvore, ou wrapper `test()` quebrado |
| 6 | UI oferece o vocabulário real | `GET /main/listRuleAttributes()` → 12 entradas sem ponto; o texto de ajuda do `ctx-rules` ainda ensina `usuario.email` | elo conhecidamente quebrado — `DT-CTX-RULES-DOTPATH-HELP-01`, fecho no M4 |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Emitir `when` em regra simples muda o `snapshotHash` de toda matriz publicada | `pack-sync` republica tudo; trilha poluída | §3.3: `when` só com `Rules.definition` presente; TC-DSL-12 byte a byte; M-DSL-5 prova; elo 4 da §5.2 confere em runtime |
| R2 | Duas cópias de `buildDefinition` — acrescentar `when` só numa | Regra do `pack-sync` perde a árvore em silêncio | `rule-definition.js` ponto único; checklist exige grep de 1 hit |
| R3 | A "adequação" da cópia escorregar para reescrita (renomear, "melhorar", reorganizar) | Perde-se a validação de origem — o risco central que a ADR-0033 existe para evitar | TC-DSL-5/M-DSL-6: paridade **executável** contra os casos da suíte de origem; diffs da cópia limitados à lista fechada da ADR r.3 (checklist) |
| R4 | Dois modos com semânticas distintas confundirem autoria (lowercase v1 × case-sensitive árvore) | Regra que casa no modo errado da expectativa | Doc do motor descreve a semântica POR MODO com tabela de ausência por operador; o catálogo (`listRuleAttributes`) expõe valores canônicos (minúsculos) — o caso comum não depende de caixa |
| R5 | ReDoS residual em `regex` | Event loop travado por padrão patológico | Regime da ADR (teto 500 + compilação na escrita); custo aceito declarado na ADR; contraexemplo real → engine linear-time como evolução sem mudança de dialeto |
| R6 | `MAX_WHEN_NODES = 100` estreito para alguma regra do corpus (M5) | Regra não porta | Profundidade real medida = 2; se o M5 achar contraexemplo, o limite é constante única com teste nas bordas |
| R7 | Relaxar `not null` de `field`/`operator` quebrar consumidor que assume presença | Leitura de `null.length` etc. em listagem/guard | `grep -rn "\.field\b\|\.operator\b" srv/ --include=*.js` na ETAPA 0 do PROMPT; guard de modo garante que linha v1 continua completa |
| R8 | Escopo escorregar para agregação/vocabulário | Estouro do alvo | `grep -rniE "aggregate|groupBy|threshold" srv/ db/` → **0** (checklist); donos nomeados abaixo |

**Fora de escopo, com dono nomeado:** agregação → M3 (`PLAN_CTX_MOTOR_AGREGACAO`); retenção/expansão de payload e vocabulário (destrava 59% do corpus) → M2 (`PLAN_CTX_MOTOR_VOCABULARIO`); construtor visual/editor JSON/validador client-side → M4 (`PLAN_CTX_MOTOR_UI_AUTORIA`, shell); tradução das 44 regras em packs → M5 (`PLAN_CTX_MOTOR_PACK_BASELINE`). Os quatro ainda não existem como arquivo.

---

## 7. Checklist

- [ ] Cópia + wrapper — guarda E call site: `grep -n "evaluateWhen\|assertShape\|MAX_WHEN_DEPTH\|MAX_WHEN_NODES" srv/lib/rule-evaluator.js` → definições e uso dentro de `compile()`; TC-DSL-1..10 verdes; M-DSL-1/2/3/6 provadas
- [ ] Paridade executável: TC-DSL-5 roda os casos da suíte de origem com vereditos idênticos; as exceções (TC-DSL-6) são exatamente as da ADR r.3
- [ ] Validação na escrita — call site: `grep -n "ruleDefinitionInvalid" srv/service.js` → hit dentro do `before ['CREATE','UPDATE'] Rules`; TC-DSL-15 verde
- [ ] Ponto único do snapshot: `grep -rn "function buildDefinition" srv/` → **1 hit** (`rule-definition.js`); 2 consumidores
- [ ] Modo v1 intacto: enum `RuleOperator` sem diff; `test/lib/test-rule-evaluator.js` verde **sem edição das asserções v1**
- [ ] Catálogo gerado: `grep -n "NORMALIZED_FIELDS" srv/connectors/normalize.js srv/lib/rule-attributes.js` → definição + consumo; objeto literal de `:177-190` substituído pela iteração; TC-DSL-14 e M-DSL-4
- [ ] Retrocompat: TC-DSL-11/12 verdes; `installContentPack` sem diff no arquivo do pack; `snapshotHash` da baseline inalterado (elo 4)
- [ ] Escopo: `grep -rniE "aggregate|groupBy|threshold" srv/ db/` → **0**
- [ ] ADR-0015: `grep -rn "ADR-0015" srv/` → **0** (citações → ADR-0024)
- [ ] ADR-0033: reescrita atemporal (Decisão sem narrativa comparativa — teste do 12c) + `Status: Aceita — 2026-08-21`; linha do índice do README atualizada
- [ ] `node --check` nos JS tocados; `npx cds compile db --to sql` exit 0 — diferenças de DDL: `RULES.DEFINITION` nova + `NULL` em `FIELD`/`OPERATOR`
- [ ] `npm test` → baseline vigente (46) + 2 suítes novas, 0 FAIL; mutações M-DSL-1..6 com revert por hash
- [ ] Docs na mesma janela: doc do motor com os DOIS modos e a tabela de ausência por operador; `grep -c "rule_definition_invalid" docs/api/00_Contrato_de_Erro.md` → ≥ 1; `.http` com os 3 casos
- [ ] `DT-CTX-RULES-DOTPATH-HELP-01` nos dois registries, dono do fecho nomeado (M4)

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | **Âncoras e leitura obrigatória:** re-validar âncoras de `db/schema.cds`/`srv/service.js`; capturar `snapshotHash` da baseline no DEV; ler `sentinel/srv/lib/rule-evaluator.js` e `sentinel/test/test-rule-evaluator.js` (a fonte da cópia e da paridade — P8, sem import); `grep` de consumidores de `.field`/`.operator` (R7) | scratchpad |
| 1 | Cópia adaptada de `evaluateWhen` + `assertShape` + wrapper `compile()`; cabeçalho e citação ADR corrigidos (§4.1) | `srv/lib/rule-evaluator.js` |
| 2 | Ponto único do snapshot; remoção das 2 cópias (§4.2) | `srv/lib/rule-definition.js`, `srv/service.js`, `srv/lib/pack-sync.js` |
| 3 | Coluna `definition` + relaxamento `not null` (§2) | `db/schema.cds` |
| 4 | Guard de modo + validação no `before` de `Rules`, parâmetro de `UpsertSimpleRule`, `listRuleAttributes` (§4.3) | `srv/service.js`, `srv/service.cds` |
| 5 | `NORMALIZED_FIELDS` + catálogo derivado (§4.4/§3.5) | `srv/connectors/normalize.js`, `srv/lib/rule-attributes.js` |
| 6 | `CONTENT_FIELDS` + `normalizeValue` (§4.5) | `srv/lib/content-packs.js` |
| 7 | Suítes TC-DSL-1..15 (paridade incluída) + mutações M-DSL-1..6 | `test/lib/test-rule-dsl.js`, `test/integration/test-rule-dsl-service.js` |
| 8 | Docs de API, contrato de erro, coleção `.http` (§4.6) | `docs/api/**` |
| 9 | **ADR-0033: reescrita atemporal (AGENTS.md 12c) + `Status: Aceita`** (P9 — autorizado) | `docs/architecture/adr/ADR-0033-*.md`, README dos ADRs |
| 10 | Registrar `DT-CTX-RULES-DOTPATH-HELP-01`; suítes + lints vs baseline; cadeia §5.2 no DEV | registries, — |

**Estimativa:** ~500 linhas de implementação (cópia do avaliador ~200, `assertShape`+wrapper ~90, `rule-attributes.js` ~90, `normalize.js` ~+45, `service.js` ~+55, `rule-definition.js` ~45) + ~350 de teste — dentro do alvo de 300–700 do [PLAN_GUIDE §6](../../process/PLAN_GUIDE.md).

---

**§9 Frontend — não se aplica:** nenhuma mudança de app UI5 nesta frente. Construtor visual, editor JSON e validador client-side são de `PLAN_CTX_MOTOR_UI_AUTORIA` (M4), no repositório do shell.
