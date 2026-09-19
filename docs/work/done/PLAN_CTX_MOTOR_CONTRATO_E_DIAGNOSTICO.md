# PLAN — E1: contrato completo e diagnóstico do motor de regras (MOTOR_CONTRATO_E_DIAGNOSTICO)

**TL;DR:** Fechar o contrato do motor de regras para autoria e simulação sem nenhuma avaliação fora do núcleo: capacidades e limites da DSL servidos do próprio avaliador (`ruleDslCapabilities`), descrição de definição servida (`describeRuleDefinition`: validade com o caminho do nó, resumo legível em pt/en e atributos referenciados), diagnóstico opcional por nó no `dryRunRule` (`explain`) que não devolve valores nem muda o veredito, `definition` do dry-run alinhada ao armazenamento (`LargeString`), validação com vocabulário injetado uniformizada nas seis portas que gravam, publicam, revertem, copiam ou simulam (`revertRule` é a que hoje não valida), `personalData` no catálogo servido, teste de dependências transitivas do núcleo e o inventário SENTINEL × CTX que é o portão da E2. Resultado observável: `GET /main/ruleDslCapabilities()` devolve os 15 operadores e os limites do módulo; `POST /main/describeRuleDefinition` devolve `summary` em pt e em en e `referencedFields`; `dryRunRule` aceita definição de 5.000 caracteres e, com `explain=true`, devolve por evento da amostra a árvore de nós com `present`/`result` e sem valor nenhum; `revertRule` para um snapshot com chave fora do vocabulário responde 400 nomeando o nó e não cria versão.
**Status:** Executado

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-09-16 (nota de fecho)
>
> **Entregue e provado:** o motor passou a servir o contrato que já sustentava. `ruleDslCapabilities` projeta os operadores e limites das constantes do avaliador; `describeRuleDefinition` devolve validade com o caminho do nó, resumo pt/en e atributos referenciados por um módulo puro novo; `dryRunRule` ganhou `explain` (árvore avaliada por evento da amostra, sem nenhum valor do evento) e `definition` em `LargeString`; a validação com vocabulário virou sede única nas seis portas, com `revertRule` deixando de republicar snapshot cuja chave saiu do vocabulário; `personalData` entrou no catálogo servido. Bateria: `npm test` 72 suítes (71 pass, 0 fail, 1 skip) contra baseline 70/69/0/1, TC-CTD-1..15 e **9 mutações M-CTD todas discriminadoras** com `sha256` conferido. Runtime: os **sete elos** da §5.2 observados por HTTP no HANA do tenant `90ea880a-…`, por overlay no droplet (sem deploy — a entrega não tem DDL), incluindo o elo em SQL bruto que mostra a maior versão inalterada (`2 → 2`) após o `revertRule` recusado.
>
> **O que a execução ensinou sobre ESTE PLAN:**
>
> - **O maior acerto foi extrair a folha em vez de instrumentar o avaliador** (§3.1). A mutação M-CTD-3, que troca `evaluateLeaf` por uma cópia local com `eq` case-insensitive, derruba TC-CTD-9 — o desenho é discriminável, não só elegante. Em contrapartida, TC-CTD-9 **não** cobre a semântica da folha em si (os dois lados mudam juntos): quem cobre é TC-DSL-5. Um PLAN futuro que reusar este desenho precisa dizer isso, senão o caso é lido como mais do que é.
> - **Três validações escritas antes do código reprovariam o código certo**, incluindo um `grep -c "@sap/cds"` que casava a própria prosa declarando a ausência. A regra do [PROMPT_GUIDE §6.7](../../process/PROMPT_GUIDE.md) — rodar cada grep contra o código *como ele deve ficar* — deveria ter sido aplicada na redação, não na ETAPA 0.
> - **O PLAN previu a decisão certa sobre um risco que não aconteceu.** O R8 mandava remover `OP_TEXT_KEYS`/`_dialect` se a guarda de exports acusasse; na prática a cobertura de operadores ficou melhor provada iterando `WHEN_OPS` de dentro do teste, e os dois exports nunca nasceram. Prever a saída conservadora valeu mais que prever o problema.
> - **O PLAN não previu que `TC-VOC-10` era o guardião da decisão oposta.** A M2 travou o shape da API em cinco chaves com a mensagem "personalData não pode vazar para a API"; publicar a flag (§3.6) derrubou a suíte. A §3.6 argumentou pela mudança sem procurar **quem já a proibia por escrito** — a busca por "teste que a entrega torna falso" cabia no desenho.
> - **Etapa verde isolada não é entrega verde.** As duas suítes novas passavam sozinhas e o runner as reprovou (não casavam o `FECHO_RE` do repositório), e três âncoras do registro de parâmetros deslocaram com as linhas inseridas em `srv/service.js`. Um PLAN que altera arquivo grande deveria listar a atualização de âncoras como etapa, não como consequência.
> - **A revisão adversarial pegou algo que nenhuma suíte pegaria:** a afirmação de que "onze" divergências tinham o CTX indo além, quando o defensável são oito. Número em documento que a próxima entrega vai consumir como mapa merece a mesma prova que número em teste.
>
> **Sucessor:** `PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO` (E2), que consome a seção *Portão da E2* do anexo [`inventario-capacidades.md`](../anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/inventario-capacidades.md) como escopo de partida. `DT-CTX-VOCABULARIO-POR-CONECTOR-01` continua aberta, com a parte de diagnóstico registrada como feita e o enriquecimento do produtor em E4/E5.
**Dependências:** [master do motor agnóstico](../PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md) §4.1, §5.1 (TC-MRA-01..06) e §9.3 (Planejado, 2026-09-16); [ADR-0039](../../architecture/adr/ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md) (Aceita); [ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md), [ADR-0034](../../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md), [ADR-0035](../../architecture/adr/ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md).
**Escopo:** Lib (`rule-evaluator.js`, `rule-attributes.js`, `rule-describe.js` novo) | Service (`service.cds`, `service.js`) | Testes | Docs/API | Anexo de inventário. **Sem schema change. Sem app UI5** — a superfície de tela é a E3 (master §9).
**Arquivos afetados:**
- `srv/lib/rule-evaluator.js` — cabeçalho verdadeiro; folha extraída em `evaluateLeaf`; `explain()` e `dslCapabilities()` novos; exports.
- `srv/lib/rule-describe.js` — **NOVO**: validade com caminho do nó, resumo pt/en e campos referenciados.
- `srv/lib/rule-attributes.js` — `personalData` no shape servido.
- `srv/service.cds` — `ruleDslCapabilities`, `describeRuleDefinition`, `dryRunRule.definition : LargeString` + `explain`, tipos novos, `RuleAttribute.personalData`.
- `srv/service.js` — helper `validarDefinicao` nas seis portas (inclui `revertRule`); handlers novos; `explain` no dry-run.
- `test/lib/test-rule-contrato.js`, `test/integration/test-rule-contrato-service.js` — **NOVOS**: TC-CTD-1..15 e mutações M-CTD-1..9.
- `docs/api/01_Motor_de_Regras.md`, `docs/api/requests/01_motor_de_regras.http`, `docs/api/openapi/main.v1.json` (gerado), `docs/features/01_Regras_Versoes_Matrizes.md`, `docs/ROTEIRO_IMPLEMENTACAO.md`.
- `docs/work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/` — **NOVO**: `README.txt` + `inventario-capacidades.md`.

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | Núcleo independente de origem (master P1/P2, ADR-0039 r.1) | `rule-evaluator.js` e `rule-describe.js` não importam normalizador, catálogo, CAP nem rede; o vocabulário entra por `opts.knownKeys` e o idioma por `opts.locale` |
| P2 | Nenhuma avaliação fora do núcleo (master RF-COM-02) | O diagnóstico compõe a **mesma** folha do avaliador; nenhum segundo comparador, nem no service nem na tela |
| P3 | Cálculos comprovados não se reescrevem (master R1, ADR-0033) | A folha é **movida** para `evaluateLeaf` sem mudar uma linha do corpo; TC-DSL-5 e TC-CTD-9 provam a igualdade |
| P4 | Sem valores do evento no diagnóstico por padrão (master §4.1) | `explain` devolve presença e resultado por nó, nunca `value`; quem quiser valores decide na aplicação com o catálogo de dado pessoal |
| P5 | Contrato servido, nunca copiado (master RF-COM-01, ADR-0039 r.2) | Operadores, `valueField`, métricas e limites saem das constantes do módulo por uma função; a tela consome |
| P6 | Metadados de tipo e presença por adaptador são da E4 (master §4.4) | Esta entrega expõe `personalData`, que a entrada do catálogo já carrega; `type` e presença condicional não entram aqui |
| P7 | Uma sede para a validação de escrita (master §4.1 "uniformizar") | Helper único no service; toda porta que grava, publica, reverte, copia ou simula passa por ele — `revertRule` passa a validar |
| P8 | Parar só pela lista fechada; descoberta vira finding (master P8/P9) | Costura de custo recorrente descoberta na execução é registrada, nunca expandida ([PROMPT_GUIDE §6.11](../../process/PROMPT_GUIDE.md)) |

### 0.1 Correção de premissa herdada

O cabeçalho de `srv/lib/rule-evaluator.js` afirma que o módulo "NÃO tem dependências" — **não se verifica**: `rg -n "require('./aggregate-matcher')" srv/lib/rule-evaluator.js` → linha 424, dentro do bloco de agregação. A dependência real é uma só e legítima (o `aggregate-matcher` só carrega `node:crypto`); o cabeçalho é reescrito e o teste TC-CTD-2 passa a ser a sede da afirmação.

A doc de API lista a validação estrutural "na escrita" como `CREATE/UPDATE de Rules, UpsertSimpleRule, dryRunRule` — **incompleta nos dois sentidos**: `publishRule`, `copyRule` e `installContentPack` também validam com vocabulário (`srv/service.js:1077`, `:1762`, `srv/lib/content-packs.js:243`), e `revertRule` não valida nada (`srv/service.js:1113-1114` republica o snapshot lido). A §1.1 traz a tabela medida.

---

## 1. Contexto

### 1.1 Estado atual

Núcleo, medido em 2026-09-16:

| Elemento | Onde | Estado |
|---|---|---|
| Folha e composição | `rule-evaluator.js → evaluateWhen` (:139-288): composição `all`/`any`/`not` e a folha de 15 operadores no **mesmo** corpo | Sem ponto de reuso da folha: qualquer diagnóstico teria de copiar o `switch` |
| Validação estrutural | `assertShape` (:312-416) e `assertAggregateShape` (:443-506); `compile` (:529) recebe `opts.knownKeys` e recusa nomeando o nó | Serve à escrita; a mensagem carrega o caminho (`when.all[1].any: array vazio`) e nenhum consumidor a devolve estruturada |
| Capacidades | `WHEN_OPS` (:99), `VALUE_FIELD_SUPPORTED_OPS` (:106), `MAX_*` (:93-96), `OPERATOR_NAMES` (:73); `AGGREGATE_METRICS`, `THRESHOLD_OPS`, `MAX_WINDOW_MINUTES` em `aggregate-matcher.js` | Exportadas para teste; nenhuma function do service as serve. O shell mantém `formatter.OPERATORS` com os seis do v1 |
| Dependências | `require('./aggregate-matcher')` (:424) | Só essa; o cabeçalho (:32) diz "nenhuma" |
| Diagnóstico | `_warn(ctx, …)` (:122) empilha texto em `ctx.warnings` | Só para folha malformada; nada por nó, nada estruturado |
| Catálogo | `rule-attributes.js → listAttributes` (:87-96) projeta `{key,label,description,example,values}` | `personalData` fica de fora do shape por decisão da M2 (:41-43); 13 entradas o carregam em `normalize.js` |

Portas que recebem uma definição, medidas em `srv/service.js`:

| Porta | Linha | Compila com `knownKeys`? |
|---|---|---|
| `before CREATE/UPDATE Rules` | :909 | sim |
| `UpsertSimpleRule` | :1059 | sim |
| `publishRule` | :1077 | sim |
| `revertRule` | :1113-1114 | **não** — republica o snapshot lido de `RuleVersions` |
| `copyRule` | :1762 | sim |
| `dryRunRule` | :1248 e :1303 | sim, **duas vezes** o mesmo `compile` |
| `installContentPack` → `content-packs.assertValid` | `content-packs.js:147`, `:243` | sim, com default próprio (`vocabularioAvaliavel`, `:33`) |
| classificação | `classifier.js:293` | não, por desenho: fail-soft por regra (ADR-0033 r.3) |

Contrato do dry-run: `service.cds:281` declara `definition : String(4000)` enquanto `Rules.definition` e `RuleVersions.definition` são `LargeString`; uma árvore válida pode ter até 100 nós com nomes de 200 caracteres e padrões de 500. `DryRunResult` (:515-527) devolve `evaluated`, `matched`, `truncated` e `sample`.

### 1.2 Problema

A aplicação não oferece o contrato que o núcleo já sustenta: a tela não tem de onde ler operadores e limites, o texto que descreve uma regra é montado pelo cliente a partir de `field/operator/value` e fica vazio para árvore e agregação, a recusa da escrita chega como texto solto, uma simulação diz "não casou" sem dizer em que nó, e o parâmetro do dry-run cabe menos que a coluna. Uma das seis portas de definição não valida contra o vocabulário, e a afirmação "sem dependências" do módulo é falsa.

### 1.3 Objetivo (verificável)

- `GET /main/ruleDslCapabilities()` → `treeOperators` com os 15 operadores na ordem de `WHEN_OPS`, `valueFieldOperators` com 6, `maxDepth` 8, `maxNodes` 100, `maxRegexLength` 500, `maxFieldNameLength` 200, `aggregateMetrics` e `thresholdOperators` iguais às constantes do `aggregate-matcher`.
- `POST /main/describeRuleDefinition` com `{"when":{"any":[]}}` → `valid:false`, `errorPath:"when.any"`, `errorDetail` começando por `when.any:`; com a árvore do pack `btp-auditlog-identity` e `Accept-Language: pt` → `summary` começando por `TODAS(` e `referencedFields` com as chaves na ordem de leitura; com `en` → `ALL(`.
- `POST /main/dryRunRule` com `definition` de 5.000 caracteres → 200; com `explain:true` e `maxEvents:5` → `explanations` com um item por evento da amostra, cada nó com `path`, `nodeType`, `present`, `result` e **sem** a propriedade `value`; `explain` ausente → `explanations` vazio.
- `revertRule` para versão cujo snapshot referencia chave fora do vocabulário → 400 `rule_definition_invalid` nomeando o nó; `SELECT max(versionNo)` da regra inalterado.
- `GET /main/listRuleAttributes()` → `actorId` com `personalData: true` e `eventType` com `false`.
- Carregar `srv/lib/rule-evaluator.js` num processo limpo → `require.cache` ganha exatamente `rule-evaluator.js` e `aggregate-matcher.js`.
- `docs/work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/inventario-capacidades.md` existe com toda capacidade da lista fechada da §4.8 classificada e com `arquivo:linha` nos dois produtos.

---

## 2. Modelo de dados

**Sem schema change.** Tipos, function, action e parâmetro novos vivem em `srv/service.cds`; nenhuma coluna nasce.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Rules`, `RuleVersions`, `Events`, `Sources` | **EXISTENTES** | `db/schema.cds:241`, `:430`, `:472`, `entity Sources` |
| `compile`, `evaluateWhen`, `WHEN_OPS`, `VALUE_FIELD_SUPPORTED_OPS`, `MAX_WHEN_DEPTH`, `MAX_WHEN_NODES` | **EXISTENTES** | `srv/lib/rule-evaluator.js:529`, `:139`, `:99`, `:106`, `:95`, `:96` |
| `MAX_REGEX_LEN`, `MAX_FIELD_NAME_LEN` | **EXISTENTES**, não exportadas | `srv/lib/rule-evaluator.js:93`, `:94` — continuam internas; `dslCapabilities()` as projeta |
| `parseWindow`, `MAX_WINDOW_MINUTES`, `THRESHOLD_OPS`, `AGGREGATE_METRICS` | **EXISTENTES** | `srv/lib/aggregate-matcher.js`, importadas em `rule-evaluator.js:422-424` |
| `catalogFields`, `listAttributes` | **EXISTENTES** | `srv/lib/rule-attributes.js:45`, `:87` |
| `resolveLocale`, `pickText` | **EXISTENTES** | `srv/lib/i18n-content.js:87`, `:121` |
| `ruleDefinitionInvalid` | **EXISTENTE** | `srv/lib/errors.js:360` |
| `evaluateLeaf`, `explain`, `dslCapabilities` | **NOVAS (criadas neste PLAN)** | `srv/lib/rule-evaluator.js`; só as duas últimas exportadas |
| `describe`, `referencedFields`, `summarize` | **NOVAS (criadas neste PLAN)** | `srv/lib/rule-describe.js`; só `describe` exportada |
| `validarDefinicao` | **NOVA (criada neste PLAN)** | `srv/service.js`, ao lado de `chavesDoVocabulario` (:55) |
| `ruleDslCapabilities` (function), `describeRuleDefinition` (action), `dryRunRule.explain` (parâmetro) | **NOVOS (criados neste PLAN)** | `srv/service.cds`, bloco das actions do motor (:236-286) |
| `RuleDslCapabilities`, `RuleDefinitionDescription`, `DryRunExplanation`, `DryRunExplainedNode` (types), `RuleAttribute.personalData`, `DryRunResult.explanations` | **NOVOS (criados neste PLAN)** | `srv/service.cds`, bloco de tipos (:501-544, :702-708) |

Nenhum item `PENDENTE-CONSUMIDOR`: cada símbolo novo tem consumidor nesta entrega (§4).

---

## 3. Arquitetura — decisões

### 3.1 Decisão central — o diagnóstico compõe a MESMA folha do avaliador

| Critério | **C — extrair `evaluateLeaf` e compor `explain` sobre ela (escolhida)** | A — segundo caminhante que copia o `switch` | B — instrumentar `evaluateWhen` com `ctx.trace` |
|---|---|---|---|
| Sede da semântica | Uma: a folha movida sem alteração | Duas: o `switch` e a cópia desgarram | Uma, mas o caminho quente ganha ramos |
| Veredito | Igual por construção; TC-CTD-9 prova | Igual até a primeira correção esquecida | Depende de a flag não mudar o fluxo |
| Custo no runtime normal | Zero: a varredura chama `evaluateWhen` como hoje | Zero | Um teste de flag por nó em toda avaliação |
| Prova por mutação | M-CTD-3 troca a folha do `explain` e TC-CTD-9 cai | Não discrimina: a cópia pode divergir e "funcionar" | M-CTD sobre `ctx.trace` afetaria a varredura |

**A rejeitada:** cria o segundo comparador que o master proíbe (RF-COM-02). **B rejeitada:** muda o caminho que a varredura executa a cada evento para servir um recurso opcional. **C escolhida:** `evaluateWhen` passa a ser composição + chamada de `evaluateLeaf`; `explain` percorre a árvore com a mesma função de folha e registra por nó `path`, `nodeType`, `present`, `result`. Invariante protegida por TC-DSL-5 (paridade com a origem), TC-CTD-9 (paridade `explain` × `evaluateWhen`) e M-CTD-3.

### 3.2 Tabela de corrida

Não se aplica: nenhum caminho periódico, varredor ou hook novo; toda mudança responde a uma requisição.

### 3.3 Capacidades servidas de constantes do módulo, em tipo plano

| Critério | **A — `dslCapabilities()` no módulo + function OData plana (escolhida)** | B — JSON estático no app (o que o SENTINEL faz em `ruleDefinitionMeta.json`) | C — literal no service |
|---|---|---|---|
| Sede | As constantes que o avaliador usa | Uma cópia por app | Uma cópia no service |
| Drift | Impossível: a função lê as constantes; TC-CTD-7 confere | Certo a cada operador novo | Certo a cada operador novo |
| Forma OData | Plana: `many String` e inteiros; sem aninhamento | — | — |

**B e C rejeitadas** em uma frase: violam o master RF-COM-01 e a ADR-0039 r.2. O tipo é plano de propósito: a tela monta o que precisa a partir de listas e inteiros, sem estrutura aninhada que exigiria `type` composto e `$expand`.

### 3.4 Descrição servida por módulo puro; action, não function

`describe` vive em `srv/lib/rule-describe.js` (sem CAP), com textos de conteúdo `{pt, en}` resolvidos por `i18n-content.js`, o mesmo regime do catálogo de atributos. A validade vem de `compile()` — o módulo **não** reimplementa recusa; ele extrai o caminho do nó do `detail` que `assertShape` já produz (`^((?:when|aggregate)[^:]*):`). A superfície é **action** (`POST`) porque `definition` é `LargeString` e viaja no corpo; é documentada como livre de efeito. `@requires: ['Viewer']`: a leitura de regras já é do Viewer, e o resumo é leitura.

### 3.5 Validação uniformizada em um helper; `revertRule` valida

Costura de custo recorrente medida ([PLAN_GUIDE §3.5.1](../../process/PLAN_GUIDE.md)): seis portas chamam `compile(…, { knownKeys: chavesDoVocabulario() })` com o mesmo `try/catch` e a sétima esqueceu — `revertRule` republica um snapshot sem conferir o vocabulário atual, e a próxima porta que nascer repete o esquecimento. Custo único: um helper `validarDefinicao(req, definition)` e a troca nos seis call sites. Recorrência eliminada: porta nova chama o helper. Check executável: TC-CTD-10 exercita as seis portas com a mesma definição inválida e exige o mesmo `code` e o mesmo caminho do nó; M-CTD-9 remove o vocabulário de uma porta e o caso cai.

Decisão sobre `revertRule`: **valida**. Um snapshot cuja chave saiu do vocabulário republicado seria uma regra muda (o mesmo modo de falha que a ADR-0034 fecha na escrita). Quem precisa daquele conteúdo edita a cópia (`copyRule`) e corrige a chave. O classificador continua fail-soft: é leitura, não escrita, e a ADR-0033 r.3 decide isso.

### 3.6 `personalData` entra no catálogo servido; `type` fica para a E4

A entrada do catálogo já carrega `personalData` (13 chaves) e a M2 o deixou fora do shape para não expor flag sem consumidor. Os consumidores chegam agora: a tela marca o atributo (RF-RUL-05) e decide o que mostrar no diagnóstico (RF-RUL-08). É aditivo e é metadado, não dado. `type`, exemplos por adaptador e presença condicional são declaração do adaptador e entram na E4 com o descritor — fronteira deliberada, escrita aqui para não ser reaberta.

### 3.7 Diagrama

```text
rule-evaluator.js
  compile ─┬─ assertShape / assertAggregateShape (recusa nomeando o nó)
           └─ test(event) ─> evaluateWhen ─> all/any/not ─> evaluateLeaf (15 ops)
  explain(def, event) ─> caminha a árvore ─> evaluateLeaf ─> nós {path, present, result}
  dslCapabilities() ─> constantes do módulo + aggregate-matcher

rule-describe.js
  describe(def, {locale, knownKeys}) ─> compile (validade + caminho) ─> summary pt/en ─> referencedFields

service.js
  validarDefinicao(req, def) ── CREATE/UPDATE · Upsert · publish · revert · copy · dryRun
  ruleDslCapabilities ─> dslCapabilities()
  describeRuleDefinition ─> describe()
  dryRunRule(explain) ─> explain() por evento da amostra
```

---

## 4. Implementação

### 4.1 `srv/lib/rule-evaluator.js`

**Cabeçalho (:32-33) — ANTES:**

```js
 * Este módulo NÃO tem dependências (nem @sap/cds): roda com `require` direto
 * em unit, e é o mesmo código que a varredura usa no worker.
```

**DEPOIS:**

```js
 * Este módulo depende SOMENTE de `./aggregate-matcher` (que só carrega
 * `node:crypto`) — nada de @sap/cds, normalizador, catálogo ou rede: roda com
 * `require` direto em unit, e é o mesmo código que a varredura usa no worker.
 * TC-CTD-2 lê `require.cache` e é a sede desta afirmação.
```

**`evaluateWhen` (:139-288) — ANTES:** composição e folha no mesmo corpo. **DEPOIS:** a composição fica; o corpo da folha (da linha `const field = node.field;` ao `default:` do `switch`, :155-288) é **movido sem alteração** para `evaluateLeaf`:

```js
function evaluateWhen(node, flat, ctx) {
  if (!node) return true;
  if (Array.isArray(node.all)) return node.all.every((c) => evaluateWhen(c, flat, ctx));
  if (Array.isArray(node.any)) return node.any.some((c) => evaluateWhen(c, flat, ctx));
  if (node.not) return !evaluateWhen(node.not, flat, ctx);
  return evaluateLeaf(node, flat, ctx);
}

/**
 * Avalia UMA folha `{field, op, value|valueField}` — o corpo que vivia dentro
 * de `evaluateWhen` (guardas de field/op/valueField e o switch de 15
 * operadores), MOVIDO sem alteração de semântica para que `explain()` componha
 * a MESMA folha em vez de copiá-la (PLAN E1 §3.1). TC-DSL-5 (paridade com a
 * origem) e TC-CTD-9 (paridade explain × evaluateWhen) guardam a igualdade.
 */
function evaluateLeaf(node, flat, ctx) {
  const field = node.field;
  // … linhas :155-288 de hoje, byte a byte …
}
```

**`explain` — NOVA**, após `evaluate` (:642):

```js
/**
 * Diagnóstico por nó (master E1, RF-RUL-08): percorre a árvore com a MESMA
 * folha do avaliador e devolve, por nó, caminho, tipo, presença das chaves
 * lidas e o resultado parcial. NUNCA devolve valores do evento — quem quiser
 * mostrá-los decide na aplicação com o catálogo de dado pessoal em mãos (P4).
 * O `result` da raiz é, por construção, o de `evaluateWhen` (TC-CTD-9).
 * Percorre TODOS os filhos (sem curto-circuito): o diagnóstico de um ramo que
 * `every`/`some` pularia é justamente o que o autor quer ver; a álgebra dá o
 * mesmo resultado na raiz.
 *
 * @param {object|string} definition  snapshot em modo árvore ou agregação
 * @param {object} event  evento normalizado (chaves planas)
 * @param {{knownKeys?: string[]}} [opts]  o mesmo `opts` de `compile`
 * @returns {{ kind: 'event'|'aggregate', result: boolean, nodes: Array<object> }}
 *   nó = { path, nodeType: 'all'|'any'|'not'|'leaf', result,
 *          field?, op?, present?, valueField?, valueFieldPresent? }
 */
function explain(definition, event, opts = {}) {
  const predicate = compile(definition, opts);          // recusa o inválido nomeando o nó
  if (predicate.field !== null) {
    throw invalidDefinition('explain: só o modo árvore/agregação tem nós — regra simples é condição única');
  }
  const def = typeof definition === 'string' ? JSON.parse(definition) : definition;
  const flat = event && typeof event === 'object' ? event : {};
  const presente = (k) => flat[k] !== undefined && flat[k] !== null;
  const nodes = [];
  const walk = (node, path) => {
    if (Array.isArray(node.all)) {
      const filhos = node.all.map((c, i) => walk(c, `${path}.all[${i}]`));
      const result = filhos.every(Boolean);
      nodes.push({ path, nodeType: 'all', result });
      return result;
    }
    if (Array.isArray(node.any)) {
      const filhos = node.any.map((c, i) => walk(c, `${path}.any[${i}]`));
      const result = filhos.some(Boolean);
      nodes.push({ path, nodeType: 'any', result });
      return result;
    }
    if (node.not) {
      const result = !walk(node.not, `${path}.not`);
      nodes.push({ path, nodeType: 'not', result });
      return result;
    }
    const result = evaluateLeaf(node, flat, {});
    const entry = { path, nodeType: 'leaf', field: node.field, op: node.op, present: presente(node.field), result };
    if (node.valueField !== undefined && node.valueField !== null) {
      entry.valueField = node.valueField;
      entry.valueFieldPresent = presente(node.valueField);
    }
    nodes.push(entry);
    return result;
  };
  const result = walk(def.when, 'when');
  return { kind: predicate.kind, result, nodes };
}
```

**`dslCapabilities` — NOVA**, após `explain`:

```js
/**
 * Projeção das capacidades da DSL — a sede é este módulo (e o
 * `aggregate-matcher` para a agregação): o service serve, a tela consome,
 * ninguém copia a lista (master RF-COM-01; TC-CTD-7 confere contra as
 * constantes). Plano, sem aninhamento, para virar `type` OData simples.
 */
function dslCapabilities() {
  return {
    v1Operators: [...OPERATOR_NAMES],
    treeOperators: [...WHEN_OPS],
    valueFieldOperators: [...VALUE_FIELD_SUPPORTED_OPS],
    maxDepth: MAX_WHEN_DEPTH,
    maxNodes: MAX_WHEN_NODES,
    maxRegexLength: MAX_REGEX_LEN,
    maxFieldNameLength: MAX_FIELD_NAME_LEN,
    regexIgnoreCasePrefix: '(?i)',
    aggregateMetrics: [...AGGREGATE_METRICS],
    thresholdOperators: [...THRESHOLD_OPS],
    windowUnits: ['m', 'h'],
    maxWindowMinutes: MAX_WINDOW_MINUTES,
  };
}
```

**Exports (:644-648) — DEPOIS:** acrescentar `explain, dslCapabilities` (consumidores: `srv/service.js`; `evaluateLeaf` **não** é exportada — interna).

### 4.2 `srv/lib/rule-describe.js` — NOVO

```js
'use strict';

/**
 * rule-describe.js — descrição SERVIDA de uma definição de regra (master E1;
 * RF-RUL-02/04/06): validade com o caminho do nó, resumo legível no idioma do
 * request e a lista de atributos referenciados.
 *
 * Sede única da validade: `compile()` (rule-evaluator) — este módulo não
 * reimplementa recusa nenhuma; só traduz o `detail` em `{errorPath, errorDetail}`.
 * O resumo é texto de CONTEÚDO do produto (allowlist {pt, en} + fallback de
 * `i18n-content.js`, o regime do catálogo de atributos). O SENTINEL gera esse
 * resumo no navegador (`generateRuleSummary`); aqui ele é servido para que
 * lista, página, versões e vínculos mostrem a mesma frase sem que nenhum app
 * conheça o dialeto (ADR-0039 r.2).
 *
 * Sem @sap/cds: carregável por `require` direto em unit.
 */

const { compile, WHEN_OPS, OPERATOR_NAMES } = require('./rule-evaluator');
const { resolveLocale, pickText } = require('./i18n-content');

/** Um texto por operador dos DOIS modos — TC-CTD-8 exige cobertura total. */
const OP_TEXT = Object.freeze({
  eq: { pt: 'é igual a', en: 'equals' },
  neq: { pt: 'é diferente de', en: 'differs from' },
  in: { pt: 'está em', en: 'is in' },
  notIn: { pt: 'não está em', en: 'is not in' },
  contains: { pt: 'contém', en: 'contains' },
  notContains: { pt: 'não contém', en: 'does not contain' },
  regex: { pt: 'casa o padrão', en: 'matches pattern' },
  notRegex: { pt: 'não casa o padrão', en: 'does not match pattern' },
  startsWith: { pt: 'começa com', en: 'starts with' },
  endsWith: { pt: 'termina com', en: 'ends with' },
  exists: { pt: 'está presente', en: 'is present' },
  gt: { pt: 'é maior que', en: 'is greater than' },
  gte: { pt: 'é maior ou igual a', en: 'is at least' },
  lt: { pt: 'é menor que', en: 'is less than' },
  lte: { pt: 'é menor ou igual a', en: 'is at most' },
  EQ: { pt: 'é igual a', en: 'equals' },
  NE: { pt: 'é diferente de', en: 'differs from' },
  CONTAINS: { pt: 'contém', en: 'contains' },
  NOT_CONTAINS: { pt: 'não contém', en: 'does not contain' },
  IN_LIST: { pt: 'está em', en: 'is in' },
  IS_SET: { pt: 'está presente', en: 'is present' },
});

const TEXT = Object.freeze({
  all: { pt: 'TODAS', en: 'ALL' },
  any: { pt: 'QUALQUER', en: 'ANY' },
  not: { pt: 'NÃO', en: 'NOT' },
  attribute: { pt: 'o atributo', en: 'the attribute' },
  count: { pt: 'contar eventos', en: 'count events' },
  distinct: { pt: 'contar valores distintos de {field}', en: 'count distinct values of {field}' },
  aggregate: { pt: '{metric} por {groupBy} em {window}; alarmar quando {op} {value}', en: '{metric} by {groupBy} within {window}; alarm when {op} {value}' },
});

const MAX_SUMMARY = 2000;

const t = (key, locale, vars = {}) => Object.entries(vars)
  .reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), pickText(TEXT[key], locale) ?? key);

function valorTexto(value) {
  if (Array.isArray(value)) return `[${value.map((v) => `'${String(v)}'`).join(', ')}]`;
  return `'${String(value)}'`;
}

function folhaTexto(node, locale) {
  const op = pickText(OP_TEXT[node.op], locale) ?? node.op;
  if (node.op === 'exists' || node.op === 'IS_SET') return `${node.field} ${op}`;
  if (node.valueField !== undefined && node.valueField !== null) {
    return `${node.field} ${op} ${t('attribute', locale)} ${node.valueField}`;
  }
  return `${node.field} ${op} ${valorTexto(node.value)}`;
}

function noTexto(node, locale) {
  if (Array.isArray(node.all)) return `${t('all', locale)}(${node.all.map((c) => noTexto(c, locale)).join('; ')})`;
  if (Array.isArray(node.any)) return `${t('any', locale)}(${node.any.map((c) => noTexto(c, locale)).join('; ')})`;
  if (node.not) return `${t('not', locale)}(${noTexto(node.not, locale)})`;
  return folhaTexto(node, locale);
}

/** Resumo legível de um snapshot válido, nos três modos. */
function summarize(def, locale) {
  let texto;
  if (def.when !== undefined) {
    texto = noTexto(def.when, locale);
    if (def.aggregate) {
      const a = def.aggregate;
      const metric = a.metric === 'distinctCount'
        ? t('distinct', locale, { field: a.distinctField })
        : t('count', locale);
      texto += ` · ${t('aggregate', locale, {
        metric, groupBy: a.groupBy.join(', '), window: a.window,
        op: pickText(OP_TEXT[a.threshold.op], locale) ?? a.threshold.op, value: a.threshold.value,
      })}`;
    }
  } else {
    texto = folhaTexto({ field: def.field, op: def.operator, value: def.value }, locale);
  }
  return texto.length > MAX_SUMMARY ? `${texto.slice(0, MAX_SUMMARY - 1)}…` : texto;
}

/** Chaves lidas pela definição, na ordem de leitura, sem repetição. */
function referencedFields(def) {
  const out = [];
  const add = (k) => { if (typeof k === 'string' && k && !out.includes(k)) out.push(k); };
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node.all)) return node.all.forEach(walk);
    if (Array.isArray(node.any)) return node.any.forEach(walk);
    if (node.not) return walk(node.not);
    add(node.field);
    add(node.valueField);
  };
  if (def.when !== undefined) walk(def.when); else add(def.field);
  if (def.aggregate) {
    (def.aggregate.groupBy || []).forEach(add);
    add(def.aggregate.distinctField);
  }
  return out;
}

/** O caminho do nó que `assertShape`/`assertAggregateShape` já escrevem no `detail`. */
function pathOf(detail) {
  const m = String(detail).match(/^((?:when|aggregate)[^:]*):/);
  return m ? m[1] : '';
}

function modeOf(def) {
  if (def.aggregate !== undefined) return 'aggregate';
  return def.when !== undefined ? 'tree' : 'v1';
}

/**
 * @param {object|string} definition
 * @param {{locale?: string, knownKeys?: string[]}} [opts]
 * @returns {{valid:boolean, mode:string, errorPath:string, errorDetail:string, summary:string, referencedFields:string[]}}
 */
function describe(definition, opts = {}) {
  const locale = resolveLocale(opts.locale);
  const invalido = (detail) => ({ valid: false, mode: '', errorPath: pathOf(detail), errorDetail: detail, summary: '', referencedFields: [] });
  let def = definition;
  if (typeof def === 'string') {
    try { def = JSON.parse(def); } catch { return invalido('JSON malformado'); }
  }
  try {
    compile(def, { knownKeys: opts.knownKeys });   // a MESMA recusa das portas de escrita
  } catch (e) {
    return invalido(e.detail || e.message);
  }
  return { valid: true, mode: modeOf(def), errorPath: '', errorDetail: '', summary: summarize(def, locale), referencedFields: referencedFields(def) };
}

module.exports = { describe, OP_TEXT_KEYS: Object.freeze(Object.keys(OP_TEXT)), _dialect: { WHEN_OPS, OPERATOR_NAMES } };
```

> `OP_TEXT_KEYS` e `_dialect` existem para TC-CTD-8 provar que todo operador dos dois modos tem texto (`deepStrictEqual` das chaves ordenadas com `[...WHEN_OPS, ...OPERATOR_NAMES]`); consumidor: a suíte. Se `check-exports-sem-consumidor` acusar export sem leitor em `srv/`, mover a prova para uma chamada de `describe` por operador e remover os dois exports — decisão conservadora registrada como finding.

### 4.3 `srv/lib/rule-attributes.js`

**`listAttributes` (:89-95) — ANTES:** projeta `{key,label,description,example,values}`. **DEPOIS:** acrescenta `personalData: f.personalData === true` ao objeto; o comentário de :41-43 passa a dizer que a flag **entra** no shape porque a tela e o diagnóstico a consomem (RF-RUL-05/08).

### 4.4 `srv/service.cds`

No bloco das actions do motor (:236-286):

```cds
  /**
   * Capacidades da DSL, servidas do próprio avaliador (master E1; ADR-0039
   * r.2): operadores, `valueField`, métricas e limites. Plano de propósito —
   * a tela consome sem conhecer o dialeto; nenhum app mantém lista própria.
   */
  @(requires: ['Viewer'])
  function ruleDslCapabilities() returns RuleDslCapabilities;

  /**
   * Descreve uma definição SEM persistir nada: validade com o caminho do nó,
   * resumo legível no idioma do request e atributos referenciados. É action,
   * não function, porque `definition` é LargeString e viaja no corpo.
   */
  @(requires: ['Viewer'])
  action describeRuleDefinition(definition : LargeString) returns RuleDefinitionDescription;
```

`dryRunRule` (:279-286) — **ANTES:** `definition : String(4000)`. **DEPOIS:** `definition : LargeString` (o mesmo tipo de `Rules.definition`; a doc do parâmetro cita a E1) e o parâmetro novo, após `maxEvents`:

```cds
    // Diagnóstico por nó (E1): com `true`, cada evento da amostra vem com a
    // árvore avaliada — presença e resultado por nó, nunca valores. Ausente
    // ou `false` mantém a resposta de sempre (`explanations` vazio).
    explain    : Boolean
```

`DryRunResult` (:515-527) ganha `explanations : many DryRunExplanation;` e, ao lado de `DryRunSample`, os tipos:

```cds
  type DryRunExplanation {
    event  : UUID;
    result : Boolean;
    nodes  : many DryRunExplainedNode;
  }

  type DryRunExplainedNode {
    path              : String(200);
    nodeType          : String(10);
    field             : String(200);
    op                : String(20);
    present           : Boolean;
    valueField        : String(200);
    valueFieldPresent : Boolean;
    result            : Boolean;
  }

  type RuleDslCapabilities {
    v1Operators           : many String(20);
    treeOperators         : many String(20);
    valueFieldOperators   : many String(20);
    maxDepth              : Integer;
    maxNodes              : Integer;
    maxRegexLength        : Integer;
    maxFieldNameLength    : Integer;
    regexIgnoreCasePrefix : String(10);
    aggregateMetrics      : many String(20);
    thresholdOperators    : many String(10);
    windowUnits           : many String(2);
    maxWindowMinutes      : Integer;
  }

  type RuleDefinitionDescription {
    valid            : Boolean;
    mode             : String(10);
    errorPath        : String(200);
    errorDetail      : String(1000);
    summary          : String(2000);
    referencedFields : many String(60);
  }
```

`RuleAttribute` (:702-708) ganha `personalData : Boolean;` com o comentário "dado pessoal declarado no catálogo (ADR-0034); a tela marca o atributo e o diagnóstico nunca mostra o valor".

### 4.5 `srv/service.js`

Ao lado de `chavesDoVocabulario` (:55) — **NOVA**:

```js
/**
 * Validação ÚNICA de definição (master E1 §3.5): compila com o vocabulário
 * injetado e recusa 400 `rule_definition_invalid` nomeando o nó. Toda porta
 * que grava, publica, reverte, copia ou simula uma definição passa por AQUI —
 * `revertRule` era a que não passava por lugar nenhum (TC-CTD-11). Devolve o
 * predicado compilado para quem precisa dele (dry-run). `req.reject` lança no
 * CAP 10, então a chamada não volta em caso de recusa.
 */
const validarDefinicao = (req, definition) => {
  try {
    return compile(definition, { knownKeys: chavesDoVocabulario() });
  } catch (e) {
    return req.reject(ruleDefinitionInvalid(e.detail || e.message));
  }
};
```

Imports (:56): `const { compile, evaluate, OPERATOR_NAMES, explain: explainDefinition, dslCapabilities } = require('./lib/rule-evaluator');` — o alias evita a sombra com o parâmetro `explain` de `req.data`. `const { describe } = require('./lib/rule-describe');`.

Call sites — **ANTES** (o mesmo bloco em :907-911, :1058-1062, :1076-1080, :1761-1765, :1247-1251):

```js
    try {
      compile(<definição>, { knownKeys: chavesDoVocabulario() });
    } catch (e) {
      return req.reject(ruleDefinitionInvalid(e.detail || e.message));
    }
```

**DEPOIS:** `validarDefinicao(req, <definição>);` — em `dryRunRule` a chamada única substitui as duas (:1248 e :1303): `const predicate = validarDefinicao(req, definition);` antes da seleção de fontes, e a linha :1303 some.

`revertRule` (:1113) — **ANTES:** `const definition = JSON.parse(target.definition);` seguido de `publishSnapshot`. **DEPOIS:** entre os dois, `validarDefinicao(req, definition);` — recusa nomeando o nó antes de qualquer escrita.

Handlers novos, ao lado de `listRuleAttributes` (:2894):

```js
  this.on('ruleDslCapabilities', () => dslCapabilities());

  /** Livre de efeito: descreve, não grava. Viewer lê regras, logo lê resumos. */
  this.on('describeRuleDefinition', (req) => {
    const { definition } = req.data;
    if (definition === undefined || definition === null || String(definition).trim() === '') {
      return req.reject(fieldRequired('definition'));
    }
    return describe(definition, { locale: req.locale, knownKeys: chavesDoVocabulario() });
  });
```

`dryRunRule` — nos dois ramos (agregação :1327-1338 e evento :1341-1354), antes do `return`, montar `explanations`:

```js
    // Diagnóstico por nó só quando pedido, só para a amostra e só em modo
    // árvore/agregação (regra simples é condição única; `explain` recusa).
    const explicar = req.data.explain === true && definition.when !== undefined;
    const explicacoes = (linhas) => (explicar
      ? linhas.map((r) => {
        const ex = explainDefinition(definition, JSON.parse(r.normalized), { knownKeys: chavesDoVocabulario() });
        return { event: r.ID, result: ex.result, nodes: ex.nodes };
      })
      : []);
```

e `explanations: explicacoes(gatilhos)` no ramo de agregação, `explanations: explicacoes(matchedRows)` no ramo de evento. As linhas da amostra já carregam `normalized` (`columns('ID','occurredAt','actorId','normalized')`, :1282).

### 4.6 Testes

`test/lib/test-rule-contrato.js` — unit, node puro, harness do repo (`check`/`failures`/`process.exit`), cabeçalho com os cenários e a tabela de mutações. Cada `TC-CTD-n` cita entre parênteses o `TC-MRA-0n` do master que materializa. `test/integration/test-rule-contrato-service.js` — `cds.test` no molde de `test/integration/test-rule-dsl-service.js` (`srv.tx` com `cds.User`, `falhaDeBoot`, saída no fd 2). Cenários na §5.1.

### 4.7 Docs

- `docs/api/01_Motor_de_Regras.md`: linhas novas na tabela "Actions e functions" (`ruleDslCapabilities`, `describeRuleDefinition`); linha de `dryRunRule` com `definition` `LargeString`, `explain?` e `explanations[]`; linha de `listRuleAttributes` com `personalData`; parágrafo "Validação estrutural na escrita" passa a listar as **seis** portas e a dizer que `revertRule` valida; subseção nova `#### Capacidades, descrição e diagnóstico` com os três exemplos da §1.3.
- `docs/api/requests/01_motor_de_regras.http`: `GET {{host}}/main/ruleDslCapabilities()`, `POST {{host}}/main/describeRuleDefinition` (pt e en), `dryRunRule` com `explain: true`.
- `docs/api/openapi/main.v1.json`: regenerado por `npm run gen:openapi`.
- `docs/features/01_Regras_Versoes_Matrizes.md` §"Regras de negócio, limites e defaults": uma frase sobre o resumo servido e o diagnóstico por nó; §"Planos futuros": E1 sai, E2/E3 entram.
- `docs/ROTEIRO_IMPLEMENTACAO.md`: nota `✅ E1 (motor agnóstico) EXECUTADA…` após a última nota da onda do motor.

### 4.8 Anexo — inventário de capacidades SENTINEL × CTX (portão da E2)

Arquivo `docs/work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/inventario-capacidades.md` + `README.txt` ([work/README §5](../README.md)). Uma linha por capacidade da **lista fechada** abaixo, colunas `Capacidade | Área | SENTINEL (arquivo:linha) | CTX (arquivo:linha) | Classe | Entrega dona`, com Classe em `existe`, `falta`, `divergência deliberada` ou `outro domínio`, e Entrega em `E1`…`E5` ou `—`. Linha sem `arquivo:linha` nos dois lados não fecha o inventário.

| Área | Capacidades a classificar |
|---|---|
| Condição | `all`/`any`/`not`; 15 operadores; `valueField`; `(?i)` e teto de regex; teto de nome de campo; ausência em `eq`/`neq` (ADR-0033 r.3); `notIn` com ausente; validação estrutural na escrita; limites de profundidade e nós |
| Agregação | janela `m`/`h`; `groupBy`; `count`/`distinctCount`; `threshold` `gte`/`gt`/`eq`; disparo único por janela; contagem exactly-once; `firstMatchWins` |
| Metadados | identificador natural (`ruleId` × `ruleKey`); `classId`; escala de severidade (`P0–P3` × `LOW..CRITICAL`); `bucket`; `appliesToCategory`; `ruleType`; `enabled`; `description`; afinidade de conector |
| Políticas | `notify`; `notifyChannel`; cooldown (`dedupCooldownSec` × `cooldownMinutes`); `dedupKeyFields`; overrides por vínculo (criticidade, bucket, aviso, canal, cooldown, chave); `sortOrder` |
| Autoria | construtor (grupo plano × aninhado); editor JSON; diff; pretty-print; validar; resumo; campos referenciados; perfis de campo; dry-run com payload colado; criar/duplicar/excluir; histórico de versões |
| Diagnóstico | atributos avaliados do achado; correspondências relacionadas; `warnings` de avaliação; `truncated`; amostra; explicação por nó |
| Enriquecimento (outro domínio) | `enrichRecord` por categoria (`isSystemUser`, `crudTypeResolved`, `successResolved`, `objectTypeNorm`, derivados `idp*`); perfis por conector do catálogo estático |

Fontes: `sentinel/srv/lib/rule-evaluator.js`, `sentinel/srv/lib/record-preprocess.js`, `sentinel/db/schema.cds` (`Rules` :84-111, `MatrixRules` :122-137, `RuleMatrices` :54-76), `sentinel-shell/apps/admin_rules/webapp/{view,controller,model}`, `sentinel-shell/apps/admin_matrix/webapp/view`, `sentinel/docs/rule-classifier/rules-catalog`; no CTX, `srv/lib/rule-evaluator.js`, `srv/lib/aggregate-matcher.js`, `srv/lib/classifier.js`, `db/schema.cds`, `srv/service.cds`, `mav-context-engine-shell/apps/ctx-rules`, `apps/ctx-matrices`.

---

## 5. Testes

### 5.1 Cenários

| # | Cenário / setup | Ação | Esperado | Aceite do master |
|---|---|---|---|---|
| TC-CTD-1 | Mesma árvore; dois eventos iguais nas chaves lidas e distintos em `category`/`sourceId` | `compile().test` nos dois | Mesmo veredito; `explain` com os mesmos `result` por nó | TC-MRA-01 |
| TC-CTD-2 | Processo com `require.cache` limpo dos módulos de `srv/` | `require('srv/lib/rule-evaluator.js')` | Entram exatamente `rule-evaluator.js` e `aggregate-matcher.js`; nenhum caminho com `connectors`, `@sap/cds` ou `node_modules` além de `node:` builtins | TC-MRA-02 |
| TC-CTD-3 | `{"when":{"any":[]}}`, `valueField` em `contains`, profundidade 9 | `describe()` | `valid:false`; `errorPath` = `when.any`, `when.all[0]`, e o caminho da profundidade; `errorDetail` começa pelo mesmo caminho | TC-MRA-03 |
| TC-CTD-4 | `{"when":{"any":[{"field":"x","op":"exists"},{"not":{"field":"y","op":"exists"}}]}}` com `y` ausente | `explain()` | Sem exceção; folha `when.any[1].not` com `present:false` e `result:true`; raiz `true` | TC-MRA-04 |
| TC-CTD-5 | Definição válida com 5.000 caracteres (lista `in` longa) | `tx.send('dryRunRule', {definition})`; CSN de `dryRunRule` | 200 com `evaluated ≥ 0`; o parâmetro compila como `cds.LargeString` sem `length` | TC-MRA-05 |
| TC-CTD-6 | Suítes TC-F2-1, TC-DSL-5, TC-DSL-12 e `buildDefinition` intocado | `npm test` | Verde sem regressão; `git diff --stat srv/lib/rule-definition.js` vazio | TC-MRA-06 |
| TC-CTD-7 | Constantes do módulo | `dslCapabilities()` | `deepStrictEqual` campo a campo com `WHEN_OPS`, `VALUE_FIELD_SUPPORTED_OPS`, `OPERATOR_NAMES`, limites, `AGGREGATE_METRICS`, `THRESHOLD_OPS`, `MAX_WINDOW_MINUTES` | — |
| TC-CTD-8 | Árvore com `not`/`valueField`, agregação `distinctCount`, regra v1; locales `pt`, `en`, `ja` | `describe()` | `summary` começa por `TODAS(`/`ALL(`; `ja` cai em `en`; `referencedFields` na ordem de leitura com `valueField`, `groupBy` e `distinctField`, sem repetição; `OP_TEXT_KEYS` ⊇ `WHEN_OPS ∪ OPERATOR_NAMES` | — |
| TC-CTD-9 | Corpus: 12 definições × 6 eventos, cobrindo os 15 operadores, `valueField`, `not` e ausência | `explain(def, ev).result` × `compile(def).test(ev)` | Iguais em 72 pares; número de nós = nós da árvore; `nodes[último].path === 'when'` | — |
| TC-CTD-10 | Árvore com chave fora do vocabulário | CREATE, PATCH, `UpsertSimpleRule`, `publishRule` (linha gravada direto no db), `copyRule` (idem), `dryRunRule` | Seis recusas `rule_definition_invalid` com a mensagem contendo `when.all[0]: 'naoExiste'` | — |
| TC-CTD-11 | Regra com v1 válida e v2 gravada direto em `RuleVersions` com chave fora do vocabulário | `revertRule(rule, 2)` | 400 nomeando o nó; `SELECT max(versionNo)` inalterado; nenhuma linha nova | — |
| TC-CTD-12 | `describeRuleDefinition` via `srv.tx({ user, locale })` | pt e en | `summary` nos dois idiomas; `valid:false` com `errorPath` para a inválida; `definition` vazio → `field_required` | — |
| TC-CTD-13 | `listRuleAttributes` e `ruleDslCapabilities` via serviço | GET | `actorId.personalData === true`, `eventType.personalData === false`; capacidades iguais a `dslCapabilities()` | — |
| TC-CTD-14 | Fonte com 3 eventos semeados; árvore que casa 2 | `dryRunRule` com `explain:true` e sem | Com: `explanations.length === 2`, cada nó com `path`/`present`/`result`, nenhum nó com a propriedade `value`, `result` igual ao veredito; sem: `explanations` vazio; regra v1 com `explain:true` → `explanations` vazio | — |
| TC-CTD-15 | Usuários `Viewer` e `Admin` reais | `ruleDslCapabilities`, `describeRuleDefinition`, `dryRunRule` | Viewer executa os dois primeiros; Viewer em `dryRunRule` → 403; Admin executa os três | — |

**Mutações — 9 mutações: M-CTD-1..9**, cada uma revertida por hash antes da seguinte:

| # | Mutação | Caso que TEM de falhar |
|---|---|---|
| M-CTD-1 | `rule-evaluator.js`: `require('../connectors/normalize')` no topo | TC-CTD-2 |
| M-CTD-2 | `dslCapabilities()`: filtrar `'regex'` de `treeOperators` | TC-CTD-7 |
| M-CTD-3 | `explain()`: folha avaliada por cópia local com `eq` case-insensitive em vez de `evaluateLeaf` | TC-CTD-9 |
| M-CTD-4 | `explain()`: acrescentar `value: flat[node.field]` ao nó | TC-CTD-14 |
| M-CTD-5 | `rule-describe.js`: `referencedFields` ignora `valueField` | TC-CTD-8 |
| M-CTD-6 | `service.js`: remover `validarDefinicao` de `revertRule` | TC-CTD-11 |
| M-CTD-7 | `service.cds`: `dryRunRule.definition` de volta a `String(4000)` | TC-CTD-5 |
| M-CTD-8 | `rule-attributes.js`: `listAttributes` sem `personalData` | TC-CTD-13 |
| M-CTD-9 | `service.js`: `before CREATE/UPDATE Rules` compila sem `knownKeys` | TC-CTD-10 |

### 5.2 Cadeia de observação — do contrato servido ao snapshot

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Capacidades | `GET /main/ruleDslCapabilities()` → `treeOperators` com 15 itens, `maxNodes: 100` | `dslCapabilities()` ou handler ausente |
| 2 | Descrição | `POST /main/describeRuleDefinition` com `Accept-Language: pt` → `summary` começa por `TODAS(`; com `en` → `ALL(` | `rule-describe.js` / `resolveLocale` |
| 3 | Recusa estruturada | mesmo POST com `{"when":{"any":[]}}` → `valid:false`, `errorPath:"when.any"` | `pathOf` × mensagem de `assertShape` |
| 4 | Dry-run longo | `POST /main/dryRunRule` com `definition` de 5.000 caracteres → 200 | tipo do parâmetro no CDS / OpenAPI |
| 5 | Explicação | `POST /main/dryRunRule {definition, source, explain:true, maxEvents:5}` → `explanations[*].nodes[*]` com `path`, `present`, `result` e sem `value` | handler / `explain` |
| 6 | **SQL bruto** — revert recusado não cria versão | `SELECT versionNo FROM mav_context_RuleVersions WHERE rule_ID='<id>' ORDER BY versionNo DESC` → maior versão inalterada após `revertRule` 400 | `validarDefinicao` em `revertRule` |
| 7 | Catálogo | `GET /main/listRuleAttributes()` → `actorId` com `personalData: true` | `listAttributes` |

Renderização final: esta entrega não tem tela; a E3 consome os sete elos (master §9.3). No DEV, a sonda HTTP com JWT do tenant (molde `scripts/probe-dryrun-runtime.js`) percorre os elos 1 a 5 e 7; o elo 6 é lido no HDI do tenant.

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Mover a folha para `evaluateLeaf` alterar semântica | Regressão silenciosa na varredura | Corpo movido byte a byte; TC-DSL-5 (paridade com a origem) e TC-CTD-9; `git diff` da função só mostra a assinatura |
| R2 | `explain` virar um segundo avaliador | Diagnóstico mente sobre o veredito | Composição sobre `evaluateLeaf` (§3.1); M-CTD-3 |
| R3 | Texto do resumo desgarrar dos operadores | Operador novo sem frase, ou frase com sentido errado | `OP_TEXT` conferido contra `WHEN_OPS ∪ OPERATOR_NAMES` (TC-CTD-8); texto por operador, nunca genérico |
| R4 | `revertRule` validando bloquear reversão legítima quando o vocabulário encolheu | Operador não consegue reverter | Aceito e documentado (§3.5): o caminho é copiar e corrigir; a regra muda seria pior |
| R5 | Nome `explain` no `req.data` sombrear a função importada | Handler chama o booleano | Import com alias `explainDefinition` (§4.5); `node --check` não pega — TC-CTD-14 pega |
| R6 | OpenAPI gerado ficar defasado do CDS | `lint:docs` reprova | `npm run gen:openapi` na etapa de docs; `gen-openapi --check` na cadeia |
| R7 | `service.js`/`service.cds` estão modificados no working tree por M6 e afinidade | Conflito de edição ou premissa envelhecida | ETAPA 0 registra `git status` e o Status do PROMPT M6; edições só nos blocos citados por âncora, relidos no turno |
| R8 | `check-exports-sem-consumidor` acusar `OP_TEXT_KEYS`/`_dialect` | `npm run lint` reprova | Decisão conservadora prevista na §4.2: mover a prova para chamadas de `describe` e remover os exports |

---

## 7. Checklist

- [ ] `grep -n "depende SOMENTE de" srv/lib/rule-evaluator.js` → 1 linha no cabeçalho; `grep -c "NÃO tem dependências" srv/lib/rule-evaluator.js` → 0
- [ ] `grep -c "^function evaluateLeaf" srv/lib/rule-evaluator.js` → 1; `grep -c "return evaluateLeaf(node, flat, ctx)" srv/lib/rule-evaluator.js` → 1
- [ ] `grep -c "^function explain" srv/lib/rule-evaluator.js` → 1; `grep -c "^function dslCapabilities" srv/lib/rule-evaluator.js` → 1; `grep -c "evaluateLeaf" srv/service.js` → 0 (não exportada)
- [ ] `ls srv/lib/rule-describe.js` → existe; `grep -c "^function describe" srv/lib/rule-describe.js` → 1
- [ ] `grep -c "personalData: f.personalData === true" srv/lib/rule-attributes.js` → 1
- [ ] `grep -c "function ruleDslCapabilities" srv/service.cds` → 1; `grep -c "action describeRuleDefinition" srv/service.cds` → 1; `grep -c "definition : LargeString" srv/service.cds` → 2 (Upsert e dryRun); `grep -c "explain    : Boolean" srv/service.cds` → 1
- [ ] `grep -c "validarDefinicao(req" srv/service.js` → 6 (as seis portas, `revertRule` entre elas; a definição do helper usa `= (req,` e não casa o padrão); `grep -c "compile(.*knownKeys: chavesDoVocabulario()" srv/service.js` → 1 (só dentro do helper). O `packs.assertValid(pack, { knownKeys })` de `installContentPack` permanece: valida o pack e recusa com `content_pack_invalid`
- [ ] `grep -c "this.on('ruleDslCapabilities'" srv/service.js` → 1; `grep -c "this.on('describeRuleDefinition'" srv/service.js` → 1; `grep -c "explainDefinition(" srv/service.js` → 1
- [ ] `grep -c "TC-CTD-" test/lib/test-rule-contrato.js` → ≥ 8; `grep -c "TC-CTD-" test/integration/test-rule-contrato-service.js` → ≥ 7; cada `TC-CTD-1..6` cita o `TC-MRA` correspondente
- [ ] `node test/lib/test-rule-contrato.js` → `0 failed`, exit 0; `node test/integration/test-rule-contrato-service.js` → `0 failed`, exit 0; as 9 mutações M-CTD-1..9 derrubam o caso nomeado e o hash de cada arquivo volta ao original
- [ ] `grep -c "ruleDslCapabilities" docs/api/01_Motor_de_Regras.md` → ≥ 2; `grep -c "describeRuleDefinition" docs/api/requests/01_motor_de_regras.http` → 2; `node scripts/gen-openapi.js --check` → OK
- [ ] `ls docs/work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/README.txt docs/work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/inventario-capacidades.md` → 2 arquivos; toda linha da tabela com `arquivo:linha` nas duas colunas de produto
- [ ] `npm test` sem regressão vs baseline; `npm run lint` e `npm run lint:docs` com exit 0
- [ ] Elos 1 a 7 da §5.2 com output real registrado no PROMPT (DEV ou `DT-VALIDATION-RUNTIME-PENDING-<NN>` completa)

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Re-validar âncoras, baseline da suíte, estado do working tree e o comportamento do comprimento em `tx.send` | somente leitura |
| 1 | Inventário SENTINEL × CTX (§4.8) | `docs/work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/` |
| 2 | Cabeçalho, `evaluateLeaf`, `explain`, `dslCapabilities`, exports; unit TC-CTD-1/2/4/7/9 | `srv/lib/rule-evaluator.js`, `test/lib/test-rule-contrato.js` |
| 3 | `rule-describe.js`; unit TC-CTD-3/8 | `srv/lib/rule-describe.js`, `test/lib/test-rule-contrato.js` |
| 4 | `personalData`; CDS; helper e handlers; OpenAPI | `srv/lib/rule-attributes.js`, `srv/service.cds`, `srv/service.js`, `docs/api/openapi/main.v1.json` |
| 5 | Integração TC-CTD-5/10/11/12/13/14/15; mutações M-CTD-1..9 | `test/integration/test-rule-contrato-service.js` |
| 6 | Doc de API, coleção, features, ROTEIRO | `docs/api/01_Motor_de_Regras.md`, `docs/api/requests/01_motor_de_regras.http`, `docs/features/01_Regras_Versoes_Matrizes.md`, `docs/ROTEIRO_IMPLEMENTACAO.md` |
| 7 | Suítes, lints, deploy DEV e cadeia §5.2 | — |
| 8 | Revisão adversarial da entrega | este PLAN (findings) |
| 9 | Sincronização de registries, nota de fecho, arquivamento do par (o master permanece) | `docs/debt/*`, `docs/work/done/*` |

Tamanho estimado: ~120 linhas em `rule-evaluator.js`, ~150 em `rule-describe.js`, ~110 em CDS/service, ~400 de testes — dentro do alvo de 300–700 linhas de lógica.

---

## 9. Frontend — app UI5

Sem app UI5 nesta entrega. Os sete elos da §5.2 são o contrato que a E3 consome (master §9.3, RF-RUL-02/04/05/06/08 e RF-COM-01/02).
