# PLAN — M5: porte do corpus de regras para content pack (28 de evento + 4 de agregação)

**TL;DR:** O motor está completo (M1 dialeto, M2 vocabulário, M3 agregação, M-EXA contagem exata) e **sem consumidor**: o tenant continua detectando só com as 6 regras da baseline. Esta frente porta as **32 regras portáveis** do corpus de referência — 28 de evento e 4 de agregação, incluindo as que detectam **força bruta, revogação em massa e exclusão em massa** — como um content pack novo em modo `definition` (árvore + bloco `aggregate`), organizado pela diretriz **1 matriz baseline por TIPO DE CONECTOR** (decisão do operador, 2026-08-23): as 32 são todas do conector de Audit Log, o pack declara essa afinidade, e a matriz gerenciada só avalia fontes desse conector — regra é sempre específica de um conector, e avaliá-la contra evento que nunca vai casar é custo puro. Não é só conteúdo: o caminho do pack tem **dois defeitos de contrato** que a primeira regra não-v1 dispara — `assertValid` recusa `definition` e `installContentPack` a **descarta em silêncio** —, o gate de vocabulário não existe no caminho do pack, e a afinidade por conector exige **uma coluna nova** em `RuleMatrices`. Resultado observável: instalar o pack e ativar a matriz produz detecção real de rajada no DEV, com o snapshot publicado carregando o bloco `aggregate`, e a matriz do pack **não** avalia fontes de outros conectores.
**Status:** Executado

> **✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-08-23**
>
> **Entregue:** pack `btp-auditlog-corpus` com as 32 regras (28 de evento + 4 de limiar), re-derivadas por script e traduzidas por rename mecânico; coluna `RuleMatrices.connectorType` com filtro no classificador; os dois defeitos de contrato do caminho do pack corrigidos; `revertRule` fechado (guarda de conteúdo gerenciado + espelhamento fiel do modo), que encerrou a `DT-CTX-REVERT-PACK-GUARD-01`. Suíte 53/53, lint 0 erros, **11 mutações** discriminando com revert conferido por hash. No DEV (HANA): 32 regras sem nenhuma inerte, 4 snapshots com bloco `aggregate`, rajada real com achado e livro de 12 contribuições distintas, e 0 matrizes elegíveis numa fonte de outro conector.
>
> **O que a execução ensinou — as três coisas que o PLAN não previa:**
>
> 1. **O mecanismo nasceu inerte no regime que importa.** O PLAN §3.5 escolheu comparar `RuleMatrices.connectorType` com `Sources.connectorType` sem medir que essa coluna é **push-only** (ADR-0023): no PULL ela é NULL por decisão de arquitetura e o tipo só existe na destination, resolvido por varredura. O filtro funcionava em teste porque a fixture gravava a coluna à mão — um estado que o produto nunca produz numa fonte pull. A correção não pediu ADR nova: o tipo já está em escopo no `scan.js` quando a classificação é chamada, e passou a viajar pela mesma cadeia. **Escolher um campo como discriminador exige medir QUEM o preenche, em cada regime.**
> 2. **Traduzir o campo fielmente não faz a regra casar.** A Diretiva 8 ("rename, nunca reinterpretação") está certa para o NOME e errada para o VALOR quando o encoding difere: `attributes`/`secData` entram como estrutura-em-string e o literal herdado erra nos dois sentidos — sobra escape quando o campo é texto simples, falta quando é JSON aninhado. Três regras nasceram permanentemente mudas, e nenhuma prova de compilação ou de vocabulário as pegaria. O que pega é passar o **payload real do conector** pelo normalizador do produto e exigir o veredito — inclusive dos exemplos negativos.
> 3. **Derivar de uma fonte só importa conteúdo defasado.** O seed de onde a lista das 32 sai e o catálogo por regra são artefatos distintos e divergem: das 21 comparáveis, 20 batem e 1 traz no seed um valor que o catálogo já corrigira. A ETAPA 0 media portabilidade (campo × tabela), não atualidade.
>
> As três só apareceram na revisão adversarial pós-execução, com a suíte verde e a cadeia do DEV passando. É a terceira frente seguida em que isso acontece — e a segunda em que o defeito estava no **instrumento de prova**, não no produto.
**Dependências:** [ADR-0022](../../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) (packs built-in; canal permanente é o catálogo, feed externo proibido) · [ADR-0024](../../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) (publicar ≠ ativar) · [ADR-0032](../../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md) (en canônico, pt de primeira classe) · [ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) / [ADR-0034](../../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md) / [ADR-0035](../../architecture/adr/ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md) / [ADR-0036](../../architecture/adr/ADR-0036-contagem-exactly-once-livro-de-contribuicoes.md) (o motor que este conteúdo consome) · M1/M2/M3/M-EXA executadas.
**Escopo:** Schema (**1 coluna NOVA** em `RuleMatrices` — schema change: `resources.tgz`!) | Catálogo (1 arquivo JSON novo) | Service lib (`content-packs.js` validação, `service.js` install, `pack-sync.js` afinidade, `classifier.js` filtro) | Testes | Docs de API. **Sem app UI5.** **Sem motor novo** — nenhuma regra portável exige operador que o dialeto não tenha.
**Arquivos afetados:**
- `db/schema.cds` — **NOVA** coluna `RuleMatrices.connectorType` (String(30), nullable; NULL = todas as fontes)
- `srv/packs/btp-auditlog-corpus.v1.json` — **NOVO**: 1 pack do conector AUDITLOG, 32 regras em modo `definition`, `connectorType: "AUDITLOG"`
- `srv/lib/content-packs.js` — `assertValid` passa a compilar `rule.definition`, a receber `knownKeys` (gate de vocabulário) e a validar `pack.connectorType` contra o catálogo de system-types
- `srv/service.js` — `installContentPack` passa a gravar `definition` na regra e no snapshot v1 (hoje descarta)
- `srv/lib/pack-sync.js` — `ensureManagedMatrix` grava `connectorType` do pack na matriz gerenciada (criação E migração)
- `srv/lib/classifier.js` — `loadEligibleMatrices` pula matriz com `connectorType` divergente do da fonte
- `test/lib/test-watchdog.js` — `TC-WDG-10` (varre o catálogo inteiro) estendido ao modo `definition`
- `test/integration/test-error-locale.js` — `TC-I18N-10` deixa de ser hardcoded no baseline e itera `packs.catalog()`
- `test/lib/test-pack-corpus.js` — **NOVO**: paridade PACK×TABELA do pack novo + prova do porte
- `docs/api/01_Motor_de_Regras.md` + `docs/api/requests/` — o pack novo, a afinidade por conector e como ativar

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **1 pack único** com as 32 regras (decisão do operador) | 1 pack = 1 matriz gerenciada = um `setMatrixActive` liga tudo; a ordem das regras no JSON **é** o `sortOrder` do vínculo |
| P2 | **`baselineProtected: false`** (decisão do operador) | O cliente pode desativar/apagar regra a regra — necessário com 32 regras. Contrapartida registrada em R5: `revertRule` não tem guarda para regra PACK não-protegida (`DT-CTX-REVERT-PACK-GUARD-01`) |
| P3 | **Cooldown recalibrado por criticidade** (decisão do operador): CRITICAL 15 min · HIGH 30 min · MEDIUM/LOW 60 min | O corpus traz `dedupCooldownSec` 0 ou 60 (= 0 ou **1 minuto**); portar literal geraria enxurrada de notificação. O cliente ajusta por vínculo sem tocar a regra |
| P4 | **Textos curtos e operacionais** (decisão do operador): nome + 1–2 frases dizendo o que detecta e por que importa | Mapeamento normativo (ISO/SOX/NIST/LGPD), que existe em prosa na referência, fica para frente própria |
| P5 | **Pack NOVO, não extensão do `btp-audit-baseline`** | Estender quebraria 5 asserts congelados (`TC-DSL-11` = 6 regras; `test-rule-motor` ×4) e a premissa "todas discretas". Pack novo não exige version bump para chegar aos tenants — exige `installContentPack` |
| P6 | **Harvest = cópia adaptada com fonte citada** (regra absoluta do repo, ADR-0022 r.1) | Cada regra do pack cita o `ruleId` de origem; `grep -rn "require.*sentinel" srv/ test/` → **0** permanece invariante |
| P7 | Mapa de criticidade **P0→CRITICAL, P1→HIGH, P2→MEDIUM, P3→LOW**; `classId`/`bucket`/`notifyChannel`/`dedupKeyFields` **descartados** | Não há mapeamento em doc nenhum e esses metadados não têm campo no modelo do produto |
| P8 | A entrega termina em **matriz publicada e INATIVA** | Ativar é ato do cliente (ADR-0024 d.4). Qualquer validação de runtime **ativa a matriz antes de semear eventos** — senão mede vácuo (`DT-CTX-ATIVACAO-CLASSIFICACAO-01`) |
| P9 | **1 matriz baseline por TIPO DE CONECTOR** (decisão do operador, 2026-08-23, no padrão da referência): `ruleDefinition` vale sempre para um conector específico — regra genérica multi-conector é proibida, porque força avaliação de evento que nunca vai se materializar | O pack declara `connectorType` e a matriz gerenciada herda a afinidade; as 32 são todas do conector de Audit Log ⇒ **1 pack = 1 matriz = 1 conector**. Corpus futuro de outro conector (IAS changelog, CF events, CPI — as 24 excluídas) chega como **pack próprio** com matriz própria. Destrinchar uma matriz de conector em várias por área é evolução barata e fica para depois |

### 0.1 Correção de premissa herdada

A M5 foi descrita no ROTEIRO como "porte das regras, que consome a tabela de tradução entregue na M2" — o que sugere frente **100% de conteúdo**. **Não se verifica:** o caminho do pack não suporta regra não-v1 hoje, e a primeira regra portada o prova. Medido: `assertValid` chama `compile(rule)` com a regra crua (`srv/lib/content-packs.js:126`), e `compile` só reconhece `when`/`aggregate` no **topo** — regra com árvore em `definition` cai no modo v1 e é recusada com `'field' é obrigatório`; e `installContentPack` (`srv/service.js:1246`) não tem `definition` no INSERT nem no snapshot v1, enquanto o `toCreate` do `pack-sync` (`srv/lib/pack-sync.js:453`) **grava**. Install e sync divergem. Sem corrigir os dois, regra de agregação instala **inerte** — alarme que nunca toca, o modo de falha que o Contexto da ADR-0022 nomeia.

---

## 1. Contexto

### 1.1 Estado atual

- **O corpus** vive em `sentinel/scripts/seed/rules-baseline.jsonl` (56 linhas; 49 de evento, 7 de agregação). Campos por linha: `ruleId`, `classId`, `critLevelId` (P0–P3), `name` (só pt, **sem acento**), `appliesToCategory`, `ruleType`, `bucket`, `notify`, `notifyChannel`, `dedupCooldownSec`, `dedupKeyFields`, `ruleDefinition:{when, [type, aggregate]}`. **Não há `description` em nenhuma regra** (grep → 0).
- **Portabilidade medida** (M2 §0.1, por campo exigido na árvore): **32 portáveis · 24 bloqueadas por conector inexistente**. As 24 usam campos de IAS (`resourceType`, `action`, `userId`…), CF (`cfEventType`, `actor.guid`, `target.*`) ou CPI (`integrationFlowName`) — entram com os conectores donos, pela regra 2 da ADR-0034. **A lista nominal das 32 não está persistida em arquivo nenhum** — é derivada cruzando campo × tabela sobre o seed.
- **A tabela de tradução** está em `docs/api/01_Motor_de_Regras.md:151-164`: rename mecânico de `field` (ex.: `crudTypeResolved`→`crudType`, `user`→`actorId`, `secEvent.principalRef`→`principalRef`), com 9 campos declarados "sem equivalente".
- **Superfície da DSL exercida pelo corpus**: 8 dos 15 operadores (`eq`, `neq`, `in`, `contains`, `notContains`, `regex`, `startsWith`, `exists`), composição só `all`/`any`, `valueField` em 3 regras. **Todos existem no dialeto do produto** — o porte não pede motor novo.
- **O pack** é `{packId, name{pt,en}, area, version, baselineProtected, description{pt,en}, rules[]}`; cada regra: `ruleKey` (identidade estável), `name`/`description` bilíngues, `field`/`operator`/`value` **ou** `definition`, `criticality`, `cooldownMinutes`, `notify`. Os 2 packs existentes usam **só o modo v1 discreto**.
- **Instalação**: `installContentPack` cria as regras `origin:'PACK'`, publica `RuleVersions` v1 de cada uma e chama `ensureManagedMatrix` (`srv/lib/pack-sync.js:236-307`), que cria a `RuleMatrix` (`origin:'MAV'`, `active:false`), os vínculos `MatrixRules` com `sortOrder` na ordem do catálogo e publica a `MatrixVersions` v1. **A matriz nasce inativa.**
- **Guardas que o porte dispara**: `TC-WDG-10` (`test/lib/test-watchdog.js:374`) varre o catálogo **inteiro** e exige `rule.field === 'eventType'` em toda regra — é o que hoje impede, de facto, árvore e agregação em pack. `TC-I18N-10` (`test/integration/test-error-locale.js:263`) cobra paridade de tradução, mas **hardcoded** no `btp-audit-baseline` — o pack novo não a dispara sozinho.

### 1.2 Problema

O motor detecta padrões que o produto não usa: rajada de autenticação falhada, revogação em massa, exclusão em massa de usuários e de subcontas — exatamente os casos que motivaram M3 e M-EXA — continuam sem regra instalada. Mecanismo sem chamador é gap com aparência de fechado, e aqui isso vale para o produto: a detecção existe no código e não existe no tenant.

### 1.3 Objetivo (verificável)

- `installContentPack('btp-auditlog-corpus')` cria **32** regras `origin:'PACK'` e uma matriz gerenciada com 32 vínculos, publicada e **inativa**.
- O snapshot publicado da matriz carrega o bloco `aggregate` das 4 regras de rajada — provado por SQL bruto no DEV (`RULEVERSIONS.DEFINITION LIKE '%aggregate%'` deixa de ser 0, invertendo a medição R5 da M3).
- Com a matriz **ativa** e eventos semeados depois da ativação, uma rajada real produz achado de agregação no DEV.
- `grep -rn "require.*sentinel" srv/ test/` → **0**; cada regra do pack cita o `ruleId` de origem.
- Pack com chave fora do vocabulário é **recusado na validação** (hoje é aceito — medido).

---

## 2. Modelo de dados

**Uma coluna nova** (schema change — `resources.tgz` obrigatório no build):

```cds
// Em RuleMatrices (P9 — 1 matriz baseline por tipo de conector):
// afinidade da matriz com um TIPO DE CONECTOR. NULL = avalia todas as fontes
// (comportamento atual, preservado para toda matriz existente). Preenchida
// pela matriz gerenciada de pack com `connectorType` declarado: o classificador
// pula a matriz para fontes de OUTRO conector — regra é específica de conector,
// e avaliá-la contra evento que nunca casa é custo puro.
connectorType : String(30);
```

O restante é conteúdo: `Rules.definition` (`LargeString`, já existente), `MatrixRules`/`MatrixVersions` e `ContentPacks` como estão. O valor canônico do conector de Audit Log é **`AUDITLOG`** (catálogo `srv/catalog/system-types.v1.json:56` e `MAV.connectorType` da destination, ADR-0023); `Sources.connectorType` já existe (`db/schema.cds:186`) e **pode ser NULL** — o filtro trata esse caso (§3.6).

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Rules.definition` | **Existente** | `db/schema.cds:239` |
| `CONTENT_FIELDS` inclui `'definition'` | **Existente** | `srv/lib/content-packs.js:146` |
| `ensureManagedMatrix` | **Existente** | `srv/lib/pack-sync.js:236` |
| `assertValid` compila `rule.definition` | **NOVO (criado neste PLAN)** | `srv/lib/content-packs.js` |
| `installContentPack` grava `definition` | **NOVO (criado neste PLAN)** | `srv/service.js` |
| `btp-auditlog-corpus.v1.json` | **NOVO (criado neste PLAN)** | `srv/packs/` |

---

## 3. Arquitetura — decisões

### 3.1 Formato da regra no catálogo: `definition` aninhada

| Critério | **A — `definition` aninhada (escolhida)** | B — `when`/`aggregate` no topo |
|---|---|---|
| Sync (tenant já instalado) | Já funciona: `toCreate` persiste `rule.definition` e `CONTENT_FIELDS` a inclui no diff | Não existe caminho |
| Colisão com o modo v1 | Nenhuma: `field`/`operator`/`value` continuam para as regras discretas | `when` no topo passa no `assertValid` atual mas o INSERT grava `definition: null` — **perde a árvore em silêncio** |
| Consumidores a alinhar | 2 (`assertValid`, `install`) | 3+ e com armadilha silenciosa |

**Opção B rejeitada:** passa na validação e perde a árvore na instalação — a pior combinação possível.
**Opção A escolhida:** `definition` é dimensão de conteúdo reconhecida (`CONTENT_FIELDS`), e o sync já a trata. O trabalho é alinhar `assertValid` e `install` ao que o sync já faz.

### 3.2 O gate de vocabulário passa a existir no caminho do pack

Medido: `assertValid` chama `compile(rule)` **sem `knownKeys`**, e um pack com `aggregate.groupBy: ['nao-existe-no-vocab']` é **aceito**. O pertencimento ao catálogo de atributos (ADR-0034) só é conferido nos 5 call sites de escrita do service. Com 32 regras entrando por catálogo, isso vira o caminho principal: `assertValid` passa a receber `chavesDoVocabulario()` e a recusar chave fora do vocabulário **na fonte** — validação tudo-ou-nada do install, como já é.

### 3.3 Ordem das regras = precedência

O `sortOrder` do vínculo vem da ordem do arquivo (`content-packs.js:250-257`) e, com `firstMatchWins`, decide quem vence. Ordem editorial adotada: **agregação primeiro** (as 4 de rajada, que são o padrão de volume e o motivo da frente), depois evento **por família** (acesso → credenciais → confiança → conectividade → integração → plataforma), e dentro de cada família por criticidade decrescente. Registrada aqui porque é decisão de projeto, não acidente do arquivo.

### 3.4 Tabela de corrida — o que o porte alcança que já existia

| Caminho | Quando | O que grava | Efeito do porte |
|---|---|---|---|
| `installContentPack` | ato do cliente/onboarding | 32 regras PACK + matriz inativa + snapshots | caminho novo do porte |
| `syncInstalledPacks` (política, tick de horas) | só com **version bump** do catálogo | conteúdo das regras + republica a matriz gerenciada | pack novo não precisa de bump; correções futuras sim |
| `classifyPending` | por job/política | achados | passa a avaliar 32 regras a mais **quando a matriz for ativada** |

**Quem chega primeiro:** o pack novo não altera nenhum tenant até alguém instalar. Instalado e **não** ativado, não muda a detecção — é o comportamento desejado.

### 3.5 Afinidade por conector: coluna na matriz + filtro no classificador

Três mecânicas possíveis para "1 matriz por tipo de conector" (P9):

| Critério | **A — coluna `RuleMatrices.connectorType` + filtro no `loadEligibleMatrices` (escolhida)** | B — reconciliar `MatrixSources` por tipo | C — sem escopo (confiar no fail-fast da 1ª folha) |
|---|---|---|---|
| Fonte criada DEPOIS do install | coberta na hora (o filtro compara tipos em tempo de avaliação) | descoberta até o próximo tick do sync (**horas de janela sem detecção** numa fonte nova) | coberta |
| Máquina nova | 1 coluna + 1 comparação | reconciliação no install + no sync + na criação de fonte | nenhuma |
| Cumpre a diretriz P9 | sim — a matriz declara o conector | sim, com custo e drift | **não** — todo evento estrangeiro paga 32 testes de folha |

**Opção B rejeitada:** a janela de detecção em fonte nova é inaceitável num produto de segurança, e a reconciliação é máquina com estado que deriva. **Opção C rejeitada:** contraria a diretriz e paga custo por evento para sempre.
**Opção A escolhida.** Semântica do filtro: matriz com `connectorType` preenchido é pulada quando `source.connectorType` é **conhecido e diferente**; fonte com `connectorType` **NULL** (destination sem `MAV.connectorType` — caso real, `db/schema.cds:183-186`) é **avaliada** — na dúvida, avalia-se: falso negativo por filtro é pior que avaliação a mais, e o `when` da regra decide. Matriz com coluna NULL mantém o comportamento atual (todas as fontes) — retrocompatibilidade total. `ensureManagedMatrix` grava a afinidade do pack na criação **e** na migração (matriz gerenciada existente ganha o valor no primeiro sync após o deploy). Cópia de matriz (`copyMatrix`) herda o valor; em matriz USER a coluna é editável (afinidade é filtro de avaliação, não superfície de segurança).

### 3.6 Derivação das 32: script, não lista escrita à mão

A lista nominal não existe em arquivo. O PROMPT a **re-deriva por script** na ETAPA 0 (cruzamento campo × tabela de tradução sobre o seed) e falha se o número divergir de 32 — a mesma disciplina de re-medição que o M2 impôs. A lista derivada vira fixture do teste, não texto solto.

---

## 4. Implementação

### 4.1 `srv/lib/content-packs.js` — validar a árvore e o vocabulário

```js
// ANTES (:126)
compile(rule);   // regra crua: árvore aninhada em `definition` é invisível
// DEPOIS
// Regra de pack pode vir em modo v1 (field/operator/value) ou em modo árvore
// (`definition`, ADR-0033). Compilar o objeto cru só enxerga o primeiro: a
// árvore aninhada cairia no modo v1 e seria recusada por falta de `field`.
// `knownKeys` fecha o gate do vocabulário (ADR-0034) na FONTE — sem ele, regra
// com chave inexistente é aceita e só falha (calada) na avaliação.
compile(rule.definition ? rule.definition : rule, { knownKeys });
```

### 4.2 `srv/service.js` — `installContentPack` para de descartar a árvore

```js
// ANTES (:1247-1264) — entry do INSERT de Rules, sem `definition`
{ name, description, field, operator, value, criticality, cooldownMinutes, notify, enabled, origin: 'PACK', ... }
// DEPOIS — a árvore acompanha, como o toCreate do pack-sync já faz
{ ..., definition: packs.normalizeValue(rule.definition) }
```
E o snapshot v1 (`:1268-1283`) passa a ser montado pelo **mesmo** `buildDefinition` que o `publish` do `pack-sync` usa — caminho único, para que install e sync não voltem a divergir.

### 4.3 `srv/packs/btp-auditlog-corpus.v1.json` — o pack

Cabeçalho com `baselineProtected: false` e a justificativa da escolha na própria `description` (precedente do `connectivity-baseline`). Cada regra: `ruleKey` derivada do `ruleId` de origem em kebab-case (`ACCESS_GROUP_CREATE_AUDITLOG` → `access-group-create`), `name`/`description` bilíngues redigidos, `definition` com a árvore traduzida, `criticality` pelo mapa P7, `cooldownMinutes` pelo P3, `notify` do corpus.

### 4.4 Afinidade por conector — pack-sync e classifier

```js
// srv/lib/pack-sync.js — ensureManagedMatrix (criação E migração):
// a matriz gerenciada herda a afinidade do pack. NULL continua NULL.
{ ..., connectorType: pack.connectorType ?? null }

// srv/lib/classifier.js — loadEligibleMatrices, após carregar as ativas:
// 1 SELECT da fonte (uma vez por execução) + 1 comparação por matriz.
const fonteRow = await db.run(SELECT.one.from(SOURCES).columns('connectorType').where({ ID: sourceId }));
// Pula só quando AMBOS os lados são conhecidos e diferem — fonte de conector
// desconhecido (NULL) é avaliada: na dúvida, avalia; o `when` decide. Falso
// negativo por filtro seria pior que avaliação a mais.
const matrizesDoConector = matrices.filter((m) =>
  !m.connectorType || !fonteRow?.connectorType || m.connectorType === fonteRow.connectorType);
```

### 4.5 Testes que o porte obriga a estender

- `TC-WDG-10`: em vez de exigir `field === 'eventType'`, passa a **compilar** a regra e validar as chaves do `when`/`groupBy` contra o vocabulário — mantém a varredura pack×vocabulário do catálogo inteiro, que é o valor do caso.
- `TC-I18N-10`: itera `packs.catalog()` em vez do `btp-audit-baseline` hardcoded.

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Esperado |
|---|---|---|
| TC-PORT-1 | derivação: script re-mede o corpus | 32 portáveis (28 event + 4 aggregate); divergência = FAIL nomeando |
| TC-PORT-2 | `assertValid` aceita regra com `definition` (árvore e agregação) | verde |
| TC-PORT-3 | `assertValid` **recusa** `groupBy`/`field` fora do vocabulário | 400 nomeando a chave |
| TC-PORT-4 | `installContentPack` grava a árvore | `Rules.definition` não-nulo nas 32; snapshot v1 com `aggregate` nas 4 |
| TC-PORT-5 | matriz gerenciada | 32 vínculos, `sortOrder` = ordem do arquivo, `active: false` |
| TC-PORT-6 | regra de rajada portada detecta | 3 falhas do mesmo principal na janela → 1 achado |
| TC-PORT-7 | paridade PACK×TABELA do pack novo | todo valor de `eq`/`in` casa tipo que os mappers emitem |
| TC-PORT-8 | i18n | as 32 têm `name`+`description` em pt **e** en |
| TC-PORT-9 | idempotência | reinstalar devolve `skipped:true` sem duplicar |
| TC-PORT-10 | retrocompat | o `btp-audit-baseline` continua instalando com 6 regras |
| TC-PORT-11 | afinidade: a matriz do pack só avalia fontes do conector | evento idêntico em fonte `AUDITLOG` → achado; em fonte de OUTRO conector → **nem avaliada** (0 achados, 0 avaliações da matriz) |
| TC-PORT-12 | afinidade: os casos NULL | matriz com `connectorType` NULL avalia todas (retrocompat); fonte com `connectorType` NULL é avaliada por matriz com afinidade (na dúvida, avalia) |

Mutações: **M-PORT-1** `assertValid` volta a compilar a regra crua → TC-PORT-2; **M-PORT-2** `install` volta a descartar `definition` → TC-PORT-4; **M-PORT-3** remover `knownKeys` → TC-PORT-3; **M-PORT-4** trocar uma chave traduzida por uma do vocabulário de origem → TC-PORT-3/7; **M-PORT-5** remover o filtro de afinidade do `loadEligibleMatrices` → TC-PORT-11.

### 5.2 Cadeia de observação no DEV (runtime obrigatório)

| # | Elo | Fonte de verdade |
|---|---|---|
| 1 | pack no catálogo | `listContentPacks` inclui `btp-auditlog-corpus` |
| 2 | instalação | SQL: 32 linhas em `RULES` com `ORIGIN='PACK'` e `PACK_PACKID='btp-auditlog-corpus'` |
| 3 | snapshot com agregação | SQL: `COUNT(*) FROM MAV_CONTEXT_RULEVERSIONS WHERE DEFINITION LIKE '%aggregate%'` → **4** (inverte a R5 da M3, que exigia 0) |
| 4 | matriz | 32 vínculos, `ACTIVE = false` |
| 5 | **ativação e detecção** | `setMatrixActive(true)` → semear rajada **depois** → 1 achado da regra de rajada, com o evento-gatilho |
| 6 | evidência | o livro de contribuições lista os eventos que compuseram o total |

---

## 6. Riscos

| # | Risco | Mitigação |
|---|---|---|
| R1 | 32 regras ativas de uma vez = enxurrada de achados no primeiro tenant | Cooldown recalibrado (P3), matriz nasce inativa (P8), digest agrupa; o cliente ativa quando quiser |
| R2 | Tradução errada de um `field` cria regra que nunca casa (falha silenciosa) | Gate de vocabulário no `assertValid` (§3.2) + TC-PORT-7 (PACK×TABELA) + a lista derivada por script |
| R3 | `baselineProtected: false` (P2) deixa `revertRule` sem guarda nas 32 | Registrado: a `DT-CTX-REVERT-PACK-GUARD-01` ganha exposição maior; a decisão que ela pede continua pendente e é citada no PROMPT |
| R4 | Textos do pack mudarem depois quebram o casamento do swap de idioma | `name`/`description` ficam **fora** de `CONTENT_FIELDS`: revisão de texto não reescreve o banco, mas o `en` canônico não pode ser trocado levianamente |
| R5 | Ordem do arquivo vira precedência sem ninguém perceber | §3.3 fixa a ordem editorial e o PROMPT a verifica no teste da matriz |
| R6 | O corpus tem `valueField` em 3 regras; no produto ele só vale em 6 operadores | ETAPA 0 confere se alguma das 3 está entre as 32 e, se estiver, valida o operador |
| R7 | Coluna nova em `RuleMatrices` é schema change multitenant: sem ela no `resources.tgz`, NENHUM assinante migra e o filtro quebra em runtime | Guarda `check-build-resources` + `tar -tzf` conferindo a coluna no DDL empacotado (receita da M3/M-EXA) |
| R8 | Afinidade filtrando demais (falso negativo por filtro) | Semântica \"na dúvida, avalia\" (§3.5): só pula com AMBOS os lados conhecidos e diferentes; TC-PORT-12 prova os dois casos NULL; mutação M-PORT-5 prova o filtro |

---

## 7. Checklist

- [ ] `node <script de derivação>` → 32 (28 event + 4 aggregate), nomes conferindo com a fixture
- [ ] `grep -c '"ruleKey"' srv/packs/btp-auditlog-corpus.v1.json` → 32
- [ ] `grep -c '"definition"' srv/packs/btp-auditlog-corpus.v1.json` → 32
- [ ] `grep -n "knownKeys" srv/lib/content-packs.js` → guarda **e** call site
- [ ] `grep -n "definition" srv/service.js` no `installContentPack` → presente no INSERT **e** no snapshot
- [ ] `grep -rn "require.*sentinel" srv/ test/` → **0**
- [ ] `npm test` → 0 fail; mutações M-PORT-1..4 discriminam com revert por hash
- [ ] Cadeia §5.2 no DEV com os 6 elos e outputs reais

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Re-derivar as 32 por script; conferir `valueField` (R6); medir os 2 defeitos de contrato | leitura + scratchpad |
| 1 | Coluna `RuleMatrices.connectorType` + build com `resources.tgz` conferido (§2) | `db/schema.cds` |
| 1 | `assertValid` compila `definition` + recebe `knownKeys` (§4.1) | `srv/lib/content-packs.js` |
| 2 | `installContentPack` grava `definition` e usa o `buildDefinition` único (§4.2) | `srv/service.js` |
| 2b | Afinidade: `ensureManagedMatrix` grava `connectorType`; filtro no `loadEligibleMatrices` (§4.4) | `srv/lib/pack-sync.js`, `srv/lib/classifier.js` |
| 3 | Estender `TC-WDG-10` e generalizar `TC-I18N-10` (§4.4) | `test/lib/`, `test/integration/` |
| 4 | Redigir o pack: 32 regras traduzidas, textos pt+en, criticidade e cooldown (§4.3) | `srv/packs/btp-auditlog-corpus.v1.json` |
| 5 | TC-PORT-1..10 + mutações | `test/lib/test-pack-corpus.js` |
| 6 | Doc de API + coleção de requests (instalar e ativar) | `docs/api/` |
| 7 | Suítes/lints; deploy DEV; cadeia §5.2 **com ativação antes de semear** | — |
| 8 | Sync de registries + arquivamento do par | registries + este par |

**Sem seção 9 (frontend):** a mudança não inclui app UI5 — a autoria visual dessas regras é da M4.
