# PLAN — E2: política efetiva, supressão por atributos e simulação em dois contextos (MOTOR_POLITICAS_E_SIMULACAO)

**TL;DR:** Fechar a política do motor de regras como um contrato único, resolvido numa sede e simulável sem tocar estado: chave de supressão por atributos do evento escolhida do catálogo (`Rules.suppressionKeyFields`, com override por vínculo `MatrixRules.suppressionKeyFieldsOverride`) e o estado correspondente em tabela nova (`SuppressionStates`, chave `(regra, fonte, matriz, hash dos atributos)`), com ciclo de vida completo — armar por UPSERT no classificador, expirar pela própria linha e sair pela varredura diária de retenção, sem fila nova e com a corrida contra o rearme fechada no próprio statement; política efetiva com a **origem** de cada campo (`override`/`rule`/`default`) projetada de `matrices.js` e devolvida pelas simulações; `dryRunRule` aceitando amostra colada (`sampleEvents`) e devolvendo `notified`/`suppressed`/`policy`/`context`; `dryRunMatrix` novo, simulando a matriz **publicada** numa fonte pela mesma elegibilidade, ordem, `firstMatchWins` e supressão do motor, em estado efêmero. A escala de severidade, `classId`, `bucket`, `appliesToCategory` e `dedupCooldownSec` do SENTINEL **não viram coluna**: a equivalência é decidida e documentada aqui (§3.6) e a E5 converte. Resultado observável: dois atores distintos na mesma regra/fonte/matriz geram dois `Findings NEW` e duas linhas em `SuppressionStates`; o mesmo ator repetido na janela vira `SUPPRESSED`; `POST /main/dryRunRule` com `sampleEvents` responde sem ler `Events`; `POST /main/dryRunMatrix` responde por regra `matched`/`notified`/`suppressed` e a política com origem, e `SELECT count(*)` em `SuppressionStates` não muda depois de dez simulações.
**Status:** Executado

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-09-16 (nota de fecho)
>
> **Entregue e provado:** a supressão deixou de conhecer só a regra. `Rules.suppressionKeyFields` declara os atributos que formam a chave, e a janela passou a ser por combinação de valores — dois atores distintos geram dois avisos, onde antes o segundo era engolido. O estado vive em `SuppressionStates` (PK composta, `UPSERT`), irmã de `CooldownStates`, que não mudou: regra sem chave produz o snapshot **byte a byte** de antes (hash pré-E2 conferido). A limpeza coube na varredura diária que já existia, com a classe `unit: 'expiry'` e um `DELETE` único cujo predicado fecha a corrida com o rearme. A política efetiva passou a ser servida com a **origem** de cada campo, e a simulação ganhou os dois contextos: amostra colada (`sampleEvents`) e `dryRunMatrix` sobre a matriz publicada, inclusive antes de ativá-la. Bateria: `npm test` 75 suítes (74 pass, 0 fail, 1 skip) contra baseline 72/71/0/1, TC-POL-1..26 e **12 mutações M-POL todas discriminadoras**, com base verde conferida antes de mutar. Runtime: os **oito elos** da §5.2 observados no HANA do tenant `90ea880a-…` **depois do deploy** (esta entrega tem DDL), incluindo os dois elos em SQL bruto — 2 linhas na tabela nova com 0 na legada, e `2 → 0` após a varredura real de retenção.
>
> **O que a execução ensinou sobre ESTE PLAN:**
>
> - **O PLAN mapeou um caminho de install e existiam dois.** `installContentPack` tem bloco de conteúdo próprio, separado do `pack-sync`, e o campo novo precisava entrar nos dois — o comentário do próprio arquivo já registrava que isso acontecera com `definition`. A §4.7 citou só o sync. Um PLAN que acrescenta campo de conteúdo deve **listar todos os escritores** daquela dimensão, não o que estiver mais à mão.
> - **A ordem das etapas escondia uma dependência.** TC-POL-12 (ETAPA 4) só passa com a coluna no SELECT do `publishMatrixVersion`, que o PLAN pôs na §4.7 (ETAPA 5). Quando um teste de uma etapa depende de uma linha de outra, a linha pertence à etapa do teste.
> - **Guarda nova exige inventário de guardas, não só a que se lembra.** A §4.6 previu a de retenção para a entidade nova e não a de **integridade referencial**, que a suíte completa acusou. Entidade com associação nova tem duas decisões obrigatórias neste repositório, e ambas cabiam na §2.
> - **O módulo puro não devia conhecer nomes de bundle.** O PLAN §4.2 fez `SuppressionKeyError` carregar chaves `detail_*`, e a guarda anti-órfã de i18n reprovou — com razão. A correção (razões de domínio no módulo, tradução no service) é melhor fronteira do que o desenho original, e o PLAN teria chegado nela perguntando "quem é a camada que conhece idioma?".
> - **Três asserções do PLAN §5.1 mediam ordem que o produto não garante.** O SELECT de eventos pendentes não declara `orderBy`; o contrato é "a primeira ocorrência de cada chave avisa", não "o primeiro evento da lista". Cenário que fixa uma sequência precisa dizer de onde vem a sequência.
> - **A prova por mutação quase se auto-aprovou de novo.** Duas das doze mutações escritas no PROMPT usavam identificadores inexistentes: derrubariam a suíte por `ReferenceError`, provando apenas que o arquivo fora editado. Mutação é código — e código escrito sem rodar tem o mesmo defeito do resto.
>
> **Sucessor:** `PLAN_CTX_REGRAS_AUTORIA_COMPLETA` (E3), que consome os oito elos e a projeção `EffectivePolicy` desta entrega para as telas de `ctx-rules` e `ctx-matrices` (master §4.3 e §9.4). `DT-CTX-VOCABULARIO-POR-CONECTOR-01` continua aberta, com a parte de simulação contextual registrada como feita e o enriquecimento do produtor em E4/E5.
**Dependências:** [master do motor agnóstico](../PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md) §3.1, §3.5, §3.5.1, §4.2, §5.1 (TC-MRA-06..10, 17..19), §6 (R7, R10) e §9.4 (Planejado, 2026-09-16); E1 executada ([`done/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md`](PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md)) e a seção *Portão da E2* do anexo [`inventario-capacidades.md`](../anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/inventario-capacidades.md); [ADR-0039](../../architecture/adr/ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md) (Aceita), [ADR-0024](../../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md), [ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md), [ADR-0035](../../architecture/adr/ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md), [ADR-0036](../../architecture/adr/ADR-0036-contagem-exactly-once-livro-de-contribuicoes.md).
**Escopo:** Schema (aditivo: 2 colunas + 1 entidade) | Lib (`suppression.js` novo, `matrices.js`, `rule-definition.js`, `classifier.js`, `retention.js`, `content-packs.js`, `pack-sync.js`, `errors.js`) | Service (`service.cds`, `service.js`) | i18n | Testes | Docs/API. **Sem app UI5** — a superfície de tela é a E3 (master §9.4).
**Arquivos afetados:**
- `db/schema.cds` — `Rules.suppressionKeyFields`, `MatrixRules.suppressionKeyFieldsOverride`, entidade `SuppressionStates`; comentário de `CooldownStates` deixa de dizer "única".
- `srv/lib/suppression.js` — **NOVO**: leitura/validação da chave, hash de atributos e livro de janelas compartilhado por classificador e simulações.
- `srv/lib/matrices.js` — chave congelada da definição no snapshot; override opcional; `effectiveSuppressionKeyFields`, `effectivePolicy` (com origem), `matchesOf`.
- `srv/lib/rule-definition.js` — `buildDefinition` congela `suppressionKeyFields` (condicional, como `connectorType`).
- `srv/lib/classifier.js` — livro carregado das duas tabelas; travessia por `matchesOf`; arme em `SuppressionStates` quando há atributos; `loadEligibleMatrices` aceita `opts.matrixId`.
- `srv/lib/retention.js` — `SuppressionStates` em `RETENTION_OWNED` (`unit: 'expiry'`, `bulk`); executor com corte "agora" para essa classe.
- `srv/lib/content-packs.js`, `srv/lib/pack-sync.js` — `suppressionKeyFields` é CONTEÚDO (entra em `CONTENT_FIELDS`, no install e no diff); o override viaja no `publishMatrixVersion`.
- `srv/lib/errors.js`, `_i18n/messages.properties`, `_i18n/messages_en.properties`, `_i18n/messages_pt.properties` — `rule_suppression_key_invalid`, `matrix_not_published`, `dry_run_sample_invalid` e seus fragmentos.
- `srv/service.cds` — `UpsertSimpleRule.suppressionKeyFields`, `dryRunRule.sampleEvents`, `dryRunMatrix`, tipos `EffectivePolicy`, `DryRunContext`, `MatrixDryRunResult`, `MatrixDryRunRule`; `DryRunResult`, `DryRunSample`, `DryRunExplanation` estendidos.
- `srv/service.js` — validação da chave nas três portas; `sampleEvents`, política e supressão no `dryRunRule`; handler `dryRunMatrix`; `restoreBindings`, `copyMatrix`, `copyRule` carregam o campo novo.
- `test/lib/test-suppression.js` (**NOVO**), `test/lib/test-matrices.js`, `test/lib/test-pack-sync.js` (TC-F5-5 recebe o campo novo), `test/lib/test-retention-coverage.js`, `test/lib/test-retention.js`, `test/integration/test-suppression-classifier.js` (**NOVO**), `test/integration/test-simulacao-service.js` (**NOVO**) — TC-POL-1..26 e mutações M-POL-1..12.
- `docs/api/01_Motor_de_Regras.md`, `docs/api/03_Classificacao_e_Notificacao.md`, `docs/api/00_Contrato_de_Erro.md`, `docs/api/requests/01_motor_de_regras.http`, `docs/api/openapi/main.v1.json` (gerado), `docs/features/01_Regras_Versoes_Matrizes.md`, `docs/runtime/ENVIRONMENT_PARAMS.md` (âncoras), `docs/ROTEIRO_IMPLEMENTACAO.md`.

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | Política operacional fica fora de `Rules.definition`; o que é conteúdo viaja na versão e no snapshot (ADR-0033; master §3.1) | A chave de supressão é **conteúdo da regra** (como `connectorType`: coluna própria, congelada em `RuleVersions.definition` e no snapshot da matriz, imutável em regra de pack); o override é **vínculo** (como `cooldownMinutesOverride`: congelado no snapshot, estado do cliente) |
| P2 | Sem configuração, o comportamento é o de hoje por regra/fonte/matriz (master §4.2; RF-RUL-07: `false`, `0` e lista vazia são valores) | Regra sem chave continua em `CooldownStates`, byte a byte; snapshot antigo não muda de hash (TC-MRA-06); override `[]` explícito significa "chave legada", não "herdar" |
| P3 | Nenhum segundo classificador nem comparador exclusivo do simulador (master §3.5; RF-COM-02) | A decisão de supressão, a projeção da política e a travessia da matriz têm **uma** sede cada (`suppression.js`, `matrices.js`), lida pelo classificador e pelas duas simulações |
| P4 | A PK de `CooldownStates` não muda sem migração explícita; o estado por atributos é aditivo e só o caminho da política efetiva o grava (master §3.1) | Tabela nova com PK composta própria; `CooldownStates` intocada e ainda `RETENTION_EXEMPT`; nenhum caminho fora de `classifyPending` escreve nas duas |
| P5 | Limpeza sem fila paralela, compatível com as tarefas existentes, com concorrência escrita antes do PROMPT (master §3.5.1, §6 R7; PLAN_GUIDE §3.9) | O executor é a varredura de retenção que já existe (job `RETENTION`, 24 h); a corrida contra o rearme do classificador está na §3.2 com números |
| P6 | Diagnóstico nunca devolve valores do evento (E1 P4) | A simulação de matriz reusa `explain` como está; o hash de atributos é SHA-256 dos valores canonizados — a tabela nunca guarda o valor |
| P7 | Metadados do SENTINEL que a inventariação classificou como "falta" ou "divergência" não viram coluna sem consumidor (invariante 11; master §4.2 "sem campo ativo reservado") | `classId`, escala `P0–P3`, `bucket`, `appliesToCategory`, `notifyChannel` e `dedupCooldownSec` ganham **equivalência decidida** (§3.6) que a E5 implementa no importador; nenhuma coluna nasce aqui para eles |
| P8 | Parar só pela lista fechada; descoberta vira finding (master P8/P9; PROMPT_GUIDE §10.2) | Costura de custo recorrente encontrada na execução é registrada, não expandida |

### 0.1 Correção de premissa herdada

O master §4.2 pede "tempo em unidade explícita e conversão exata; o PLAN E2 detalha representação aditiva e migração" para o cooldown em segundos do SENTINEL — **a representação aditiva não se justifica**: medido em 2026-09-16 no conteúdo de referência, `grep -rho '"dedupCooldownSec":[0-9]*' ../sentinel/scripts/seed/ | sort | uniq -c` → **58** regras com `0` e **2** com `60`; nenhum valor que não seja múltiplo de 60. Uma coluna em segundos custaria uma segunda verdade para o mesmo tempo (duas colunas, duas leituras, dois overrides) para representar zero casos reais. Decisão: `cooldownMinutes` permanece a única unidade; a conversão da E5 é `÷ 60` exata e **recusa nominalmente** qualquer valor que não seja múltiplo de 60 (nunca arredonda) — o contrato fica escrito na §3.6 e na doc de API; o emissor da recusa é o importador da E5.

O comentário de `db/schema.cds:606` e o título de `docs/api/03_Classificacao_e_Notificacao.md:32` chamam o cooldown de "a ÚNICA supressão automática do produto" — **deixa de valer** nesta entrega (há uma supressão com duas chaves: por regra/fonte/matriz e por atributos); os dois textos são reescritos na §4.1 e na §4.12.

---

## 1. Contexto

### 1.1 Estado atual

Medido em 2026-09-16:

| Elemento | Onde | Estado |
|---|---|---|
| Política por regra | `db/schema.cds:255` (`criticality`), `:265` (`cooldownMinutes`), `:266` (`notify`) | Colunas vivas; `cooldownMinutes` "definição; supressão é F5" |
| Overrides por vínculo | `db/schema.cds:363-371` — `criticalityOverride`, `notifyOverride`, `cooldownMinutesOverride` | Congelados no snapshot por `BINDING_FIELDS` (`srv/lib/matrices.js:28`, laço `:106` emite `null` quando ausente) |
| Resolução da política | `srv/lib/matrices.js:134-149` — `effectiveCriticality`, `effectiveNotify`, `effectiveCooldownMinutes` | Sede única, lida pelo classificador (`srv/lib/classifier.js:38-40`); nenhuma projeção "com origem" para quem exibe |
| Conteúdo congelado da regra | `srv/lib/rule-definition.js:73-103` (`buildDefinition`); `connectorType` condicional em `:85-88` e `:99-100` | A forma "só quando presente" mantém o hash das republicações sem mudança real (TC-DSL-12) |
| Afinidade congelada no snapshot | `srv/lib/matrices.js:57-64` (`frozenConnectorType`) e `:96-104` | Lê a `definition` congelada, nunca a linha viva — é o molde para a chave de supressão |
| Supressão | `srv/lib/classifier.js:774-783` carrega `CooldownStates` da fonte num `Map` `matriz#regra`; `:1049-1052` decide; `:1085-1098` arma por `UPSERT` só quando o achado é notificável | Chave `(regra, fonte, matriz)`; `db/schema.cds:610-621`; `RETENTION_EXEMPT` por cardinalidade limitada (`srv/lib/retention.js:289`) |
| Travessia da matriz | `srv/lib/classifier.js:852-854` (`for … matrix.entries` + `test`), `firstMatchWins` por `break` após cada match material (`:871…:1106`) | O que "casa" e quando a vez acaba vive só no laço quente; a simulação não tem como reusar |
| Elegibilidade | `srv/lib/classifier.js:343-548` (`loadEligibleMatrices`): `active: true` no SELECT (`:360-364`), escopo por fonte (`:428-442`), `enabled` vivo (`:451-460`), afinidade por entrada, objeto com `matrixId`, `name`, `firstMatchWins`, `version`, `entries`, `skippedByType` (`:534-546`) | Sede única de "o que o motor avaliaria"; só carrega matriz ativa |
| Retenção | `RETENTION_OWNED` (`srv/lib/retention.js:99`), `RETENTION_EXEMPT` (`:276`), `cutoffPredicates` (`:440-457`), `purgeEntity` com ramo `bulk` (`:466-476`), executor por entidade (`:609-624`: `months` em `:615`, dias por knob em `:618-623`) | Vocabulário de spec fechado; `test/lib/test-retention-coverage.js:118` exige `knob` ou `env` em toda entrada OWNED |
| Simulação | `srv/service.js:1256-1406` (`dryRunRule`): definição (`:1262-1278`), predicado único (`:1282`), fontes (`:1289-1302`), consulta (`:1312-1326`), `explain` (`:1344-1351`), agregação efêmera (`:1358-1391`), evento (`:1393-1406`); `DRY_RUN_MAX_EVENTS` (`:141`); tipo `DryRunResult` (`srv/service.cds:549-567`) | Um contexto (regra × fonte × janela); sem política, sem supressão, sem amostra colada, sem matriz |
| Portas que gravam vínculo | `srv/service.js:2223-2253` (before `MatrixRules`; `MATRIX_RULE_LIVE_FIELDS = ['enabled']` em `:1942`), `restoreBindings` (`:2327-2360`), `copyMatrix` (`:2510-2521`), `publishMatrixVersion` (`srv/lib/pack-sync.js:159-163`, SELECT das colunas do vínculo) | Cada override é enumerado por nome em quatro lugares |
| Portas que gravam regra | before `Rules` e `UpsertSimpleRule` (`srv/service.js:1032`), `copyRule` (`:1836-1856`), install/sync (`srv/lib/pack-sync.js:482-511`), `CONTENT_FIELDS` (`srv/lib/content-packs.js:263`) | `connectorType` é o último campo de conteúdo que entrou; o caminho é conhecido |
| Referência | `../sentinel/srv/lib/rule-evaluator.js:241-275` (`resolveEffectiveRule`: crit, bucket, notify, canal, `dedupCooldownSec`, `dedupKeyFields`, `classId`); `../sentinel/srv/classification/classification-worker.js:1195-1262` (hash `sha256([ruleId, …valores, destino, categoria, orgUnit])`, estado `lastnotifiedat`) | `dedupKeyFields` é usado por **1** regra do seed (`grep -rho '"dedupKeyFields":\[[^]]\+\]' ../sentinel/scripts/seed/ \| sort \| uniq -c` → `["actor.guid","target.guid"]`); a capacidade é real, o uso é raro — por isso o legado continua sendo o default (P2) |

Portão da E2 (anexo da E1, §9), com o destino de cada item neste PLAN:

| # | Capacidade | Classe no inventário | Destino |
|---|---|---|---|
| 1 | `classId` | falta | Sem coluna — família pela chave de catálogo (§3.6) |
| 2 | Escala de severidade `P0–P3` × `LOW..CRITICAL` | divergência | Mapeamento decidido (§3.6); E5 converte |
| 3 | `bucket` | falta | Sem coluna — a matriz é o público (§3.6) |
| 4 | `appliesToCategory` | falta | Sem coluna — folha `category eq` na árvore (§3.6) |
| 5 | Cooldown em segundos | divergência | Minutos permanecem (§0.1); E5 converte exato |
| 6 | Chave de supressão por atributos | falta | `Rules.suppressionKeyFields` + `SuppressionStates` (§2, §3.1, §4.5) |
| 7 | Overrides por vínculo de bucket, canal e chave | falta | Bucket e canal: já são a matriz (§3.6); chave: `MatrixRules.suppressionKeyFieldsOverride` (§2) |
| 8 | Simulação com amostra colada | falta | `dryRunRule.sampleEvents` (§4.9) e, no contexto da matriz, `dryRunMatrix` (§4.9) |

### 1.2 Problema

A supressão só conhece a regra: dois atores diferentes disparando a mesma regra na mesma fonte em uma hora produzem um aviso e um `SUPPRESSED`, e o segundo ator nunca é avisado — o inventário classificou a chave por atributos como a capacidade de política que falta. A política efetiva é resolvida numa sede que só o classificador lê: a tela e a simulação não têm como dizer de onde veio o valor. A simulação tem um contexto só (regra × fonte × janela): não aceita evento colado, não diz o que seria avisado ou suprimido, e não existe simulação da matriz — o operador liga uma matriz sem saber o que ela faria naquela fonte com `firstMatchWins`, overrides e afinidade. E o estado de supressão por atributos, se nascesse na tabela atual, invalidaria a justificativa de cardinalidade que a isenta da retenção (master §3.5.1, R7).

### 1.3 Objetivo (verificável)

- Regra com `suppressionKeyFields = ["actorId"]` numa matriz ativa; quatro eventos `A, B, A, B` na janela → `Findings`: `A1 NEW`, `B1 NEW`, `A2 SUPPRESSED`, `B2 SUPPRESSED`; `SELECT count(*) FROM mav_context_SuppressionStates WHERE rule_ID = ?` → `2`; `SELECT count(*) FROM mav_context_CooldownStates WHERE rule_ID = ?` → `0`.
- A mesma regra sem chave (ou vínculo com override `[]`) → uma linha em `CooldownStates` e nenhuma em `SuppressionStates`, exatamente como hoje; `snapshotHash` de uma matriz republicada sem mudança real permanece igual ao anterior.
- Linhas de `SuppressionStates` com `suppressUntil` passado: uma passada do executor de retenção as remove e preserva as vigentes; a passada seguinte remove `0`.
- `POST /main/dryRunRule {definition, sampleEvents: "[…3 eventos…]"}` → `evaluated: 3`, `context.kind: "sample"`, `sample[*].sampleIndex` preenchido e `event` nulo, `notified`/`suppressed` coerentes com a política devolvida em `policy`; com 101 eventos → 400 `dry_run_sample_invalid`.
- `POST /main/dryRunMatrix {matrix, source}` numa matriz **publicada e inativa** → 200 com `active: false`, `rules[*].{matched, notified, suppressed, policy.*Source}`; `SELECT count(*)` em `SuppressionStates`, `CooldownStates`, `Findings` e `AggregateStates` inalterado antes/depois; matriz sem publicação → 409 `matrix_not_published`.
- `classifyPending` e `dryRunMatrix` sobre a mesma fixture (matriz com `firstMatchWins`, entrada de agregação material em primeiro, dois atores) devolvem, por regra, os mesmos `matched`, `notified` e `suppressed`.
- `PATCH Rules {suppressionKeyFields: '["naoExiste"]'}` → 400 `rule_suppression_key_invalid` nomeando `naoExiste`; em regra de pack, o campo é conteúdo e a edição recusa como as demais.

---

## 2. Modelo de dados

Evolução **aditiva** — nenhuma coluna existente muda de tipo, nenhuma PK muda, nenhum dado é migrado. Chega ao container de cada assinante por `cds-mtx upgrade` no deploy (mecanismo em uso; ≈2,8 s/tenant medidos na frente de afinidade), com a guarda `scripts/check-build-resources.js` do `resources.tgz` como portão do build.

```cds
// db/schema.cds — Rules (após `cooldownMinutes`, :265)
  // CHAVE DE SUPRESSÃO POR ATRIBUTOS (master E2). JSON array de chaves do
  // catálogo (`listRuleAttributes`), até 10 — ex.: ["actorId"]. Com ela, a
  // janela de cooldown é POR COMBINAÇÃO DE VALORES desses atributos (dois
  // atores distintos não se silenciam); sem ela (NULL ou []), a janela é por
  // regra/fonte/matriz, como sempre foi (`CooldownStates`). É CONTEÚDO: viaja
  // na versão publicada e no snapshot da matriz, imutável em regra de pack —
  // mudar a chave exige republicar, como qualquer edição de condição.
  suppressionKeyFields : String(1000);

// db/schema.cds — MatrixRules (após `cooldownMinutesOverride`, :370)
      // Override da chave de supressão por vínculo (mesmo regime dos demais):
      // NULL herda a chave da regra; '[]' EXPLÍCITO desliga os atributos neste
      // vínculo (chave legada) — lista vazia é valor, não ausência.
      suppressionKeyFieldsOverride : String(1000);

// db/schema.cds — ao lado de CooldownStates (:610)
/**
 * Supressão por ATRIBUTOS (master E2) — a janela de cooldown de UMA combinação
 * de valores dos atributos escolhidos, por regra, fonte e matriz. Irmã de
 * `CooldownStates`, que continua sendo a chave sem atributos: a regra decide
 * qual das duas usa pela política efetiva (`matrices.effectiveSuppressionKeyFields`).
 *
 * `attributeHash` é SHA-256 dos valores canonizados (`suppression.attributeHashOf`,
 * a MESMA canonização do `groupBy` da agregação) — a tabela nunca guarda o valor
 * (dado pessoal do catálogo não pode virar coluna de estado).
 *
 * Ciclo de vida: nasce/renova por UPSERT no classificador quando um achado
 * NOTIFICÁVEL passa; vale enquanto `suppressUntil` for futuro; vencida é
 * indistinguível de ausente para o único leitor (o classificador só carrega
 * `suppressUntil > agora`) e sai pela varredura de retenção (`RETENTION_OWNED`,
 * `unit: 'expiry'`) — nunca pela agregação nem por TTL cego. Mudar a chave da
 * regra muda o hash: a linha antiga não é mais consultada, vence e sai.
 */
entity SuppressionStates {
  key rule          : Association to Rules;
  key source        : Association to Sources;
  key matrix        : Association to RuleMatrices;
  key attributeHash : String(64);
      suppressUntil : Timestamp not null;
}
```

| Campo | Tipo | Default | Descrição |
|---|---|---|---|
| `Rules.suppressionKeyFields` | `String(1000)` | `null` | JSON array de até 10 chaves do catálogo, cada uma com até 60 caracteres (10 × 64 + 2 = 642 < 1000); `null` e `[]` significam chave legada |
| `MatrixRules.suppressionKeyFieldsOverride` | `String(1000)` | `null` | `null` herda; `'[]'` desliga os atributos no vínculo; lista substitui a da regra |
| `SuppressionStates.rule/source/matrix` | associações, PK | — | mesmo escopo de `CooldownStates` (a matriz entra pelo mesmo motivo: dois públicos) |
| `SuppressionStates.attributeHash` | `String(64)`, PK | — | hex do SHA-256 da combinação de valores |
| `SuppressionStates.suppressUntil` | `Timestamp not null` | — | fim da janela; único critério de vida |

Nenhuma coluna `LargeString` entra em predicado (HANA não compara NCLOB — `docs/standards/pitfalls.md`): `String(1000)` é `NVARCHAR` e, ainda assim, nunca aparece em `WHERE`; `sampleEvents` (`LargeString`, parâmetro de action) é lido no corpo e nunca persistido.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Rules`, `MatrixRules`, `CooldownStates`, `AggregateStates` | **EXISTENTES** | `db/schema.cds:241`, `:363`, `:610`, `:644` |
| `BINDING_FIELDS`, `frozenConnectorType`, `buildSnapshot`, `parseSnapshot`, `effectiveCriticality`, `effectiveNotify`, `effectiveCooldownMinutes` | **EXISTENTES** | `srv/lib/matrices.js:28`, `:57`, `:75`, `:122`, `:134`, `:139`, `:146` |
| `buildDefinition` | **EXISTENTE** | `srv/lib/rule-definition.js:73` |
| `chaveDoGrupo`, `aplicar`, `parseWindow`, `janelaDe` | **EXISTENTES** | `srv/lib/aggregate-matcher.js:103`, `:150`; importadas em `srv/service.js:95` |
| `classifyPending`, `loadEligibleMatrices`, `fecharAgregadosInativos` | **EXISTENTES** | `srv/lib/classifier.js:689`, `:343`, `:560` |
| `RETENTION_OWNED`, `RETENTION_EXEMPT`, `cutoffPredicates`, `purgeEntity`, `executor` | **EXISTENTES** | `srv/lib/retention.js:99`, `:276`, `:440`, `:466`, `:580` |
| `CONTENT_FIELDS`, `assertValid` | **EXISTENTES** | `srv/lib/content-packs.js:263`, `:147` |
| `publishMatrixVersion` | **EXISTENTE** | `srv/lib/pack-sync.js:146` (SELECT dos vínculos em `:159-163`) |
| `dryRunRule`, `DryRunResult`, `DryRunSample`, `DryRunExplanation`, `UpsertSimpleRule` | **EXISTENTES** | `srv/service.cds:279`, `:549`, `:628`, `:570`, `:238` |
| `validarDefinicao`, `explicacoes`, `DRY_RUN_MAX_EVENTS`, `restoreBindings`, `MATRIX_RULE_LIVE_FIELDS` | **EXISTENTES** | `srv/service.js` (helper da E1), `:1346`, `:141`, `:2327`, `:1942` |
| `ruleDefinitionInvalid`, `ruleNotPublished`, `contentPackInvalid`, `msg` | **EXISTENTES** | `srv/lib/errors.js:360`, `:375`, `:390`, `:240` |
| `Rules.suppressionKeyFields`, `MatrixRules.suppressionKeyFieldsOverride`, `SuppressionStates` | **NOVOS (criados neste PLAN)** | `db/schema.cds` — consumidores: `classifier.js`, `matrices.js`, `rule-definition.js`, `service.js`, `pack-sync.js`, `retention.js` |
| `parseKeyFields`, `assertKeyFields`, `attributeHashOf`, `ledgerKey`, `SuppressionLedger`, `MAX_SUPPRESSION_KEY_FIELDS` | **NOVOS (criados neste PLAN)** | `srv/lib/suppression.js` — consumidores em §4.2 |
| `OPTIONAL_BINDING_FIELDS`, `frozenSuppressionKeyFields`, `effectiveSuppressionKeyFields`, `effectivePolicy`, `matchesOf` | **NOVOS (criados neste PLAN)** | `srv/lib/matrices.js`; `frozenSuppressionKeyFields` interna |
| `validarChaveDeSupressao`, `eventosDaJanela`, `simularAgregacao`, `simularSupressao`, handler `dryRunMatrix`, `DRY_RUN_MAX_SAMPLE_EVENTS`, `DRY_RUN_SAMPLE_SIZE` | **NOVOS (criados neste PLAN)** | `srv/service.js` |
| `dryRunMatrix` (action), `dryRunRule.sampleEvents`, `UpsertSimpleRule.suppressionKeyFields`, tipos `EffectivePolicy`, `DryRunContext`, `MatrixDryRunResult`, `MatrixDryRunRule` | **NOVOS (criados neste PLAN)** | `srv/service.cds` |
| `rule_suppression_key_invalid`, `matrix_not_published`, `dry_run_sample_invalid` + 6 fragmentos `detail_*` | **NOVOS (criados neste PLAN)** | `srv/lib/errors.js`, `_i18n/messages*.properties`, `docs/api/00_Contrato_de_Erro.md` §6 |

Nenhum item `PENDENTE-CONSUMIDOR`: cada coluna, função, tipo e chave de erro tem leitor nesta entrega (§4).

---

## 3. Arquitetura — decisões

### 3.1 Decisão central — estado por atributos em tabela própria, PK composta, UPSERT

| Critério | **A — `SuppressionStates` com PK `(rule, source, matrix, attributeHash)` e arme por `UPSERT` (escolhida)** | B — alargar a PK de `CooldownStates` com o hash (hash vazio para o legado) | C — `SuppressionStates : cuid` + `@assert.unique` na tupla, arme por INSERT-ou-UPDATE |
|---|---|---|---|
| Legado | Intocado: regra sem chave não muda uma linha de código nem de dado (P2, P4) | Migração de PK em tabela com dado vivo nos tenants; exatamente o que o master proíbe sem migração explícita | Intocado |
| Statement de arme | O MESMO `UPSERT` de `classifier.js:1092`, com uma coluna a mais — provado em produção | Idem | INSERT + captura de violação + UPDATE (duas idas; janela entre elas) |
| Corrida com a limpeza | Fecha por construção: `UPSERT` por PK × `DELETE … WHERE suppressUntil < agora` num statement (§3.2) | Idem | O UPDATE pós-violação pode afetar 0 linhas se o DELETE passou entre os dois — exige laço de retentativa |
| Retenção | PK composta ⇒ `bulk` (o executor já tem o ramo, `retention.js:472`) | Tabela exempt hoje passaria a precisar de varredura para parte das linhas | Cabe no lote por `ID`, mas o DELETE por lista de IDs não re-qualifica `suppressUntil` — a linha rearmada entre SELECT e DELETE seria apagada (TC-MRA-18 cai) |

**B rejeitada** em uma frase: viola a P4 (PK de `CooldownStates` sem migração). **C rejeitada:** o lote por `ID` sem re-qualificação é a corrida que a TC-MRA-18 existe para pegar, e a alternativa (INSERT-ou-UPDATE com retentativa) reintroduz duas idas ao banco onde um `UPSERT` resolve. **A escolhida:** duas tabelas irmãs para dois escopos da **mesma** supressão, e a política efetiva decide qual delas a regra usa. Invariante protegida por TC-POL-10/11/12 (as duas tabelas recebem só o que lhes cabe) e M-POL-1/2.

### 3.2 Tabela de corrida — rearme do classificador × varredura de retenção

| Caminho | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|
| `classifyPending` → arme (existente, estendido) | a cada varredura da fonte: cadência da fonte, piso `SCAN_FLOOR_MINUTES = 10` min | achado NOTIFICÁVEL cuja chave não está suprimida no livro carregado (`suppressUntil > agora`) | `UPSERT` por PK: linha com `suppressUntil` futuro |
| `retention.executor` → `SuppressionStates` (novo, na varredura existente) | `RETENTION_EVERY_HOURS = 24` h, por tenant | `suppressUntil < agora` (corte "agora", sem knob — §3.3) | linha **ausente** |

Interseção: só a linha cujo `suppressUntil` já passou no instante da varredura **e** que está sendo rearmada nesse mesmo instante. As duas ordens são corretas: rearme antes ⇒ `suppressUntil` é futuro e o predicado do DELETE não a alcança; DELETE antes ⇒ o `UPSERT` insere de novo. Não há terceiro estado. Os dois "terminais" (ausente e vencida) significam o mesmo para o único leitor, que carrega apenas `suppressUntil > agora` — divergência nenhuma a reconciliar.

Quem chega primeiro no caso comum: o classificador, por 144:1 (24 h ÷ 10 min). Isso não torna a varredura decorativa, porque ela não disputa correção, disputa **espaço**: a chave que venceu e não voltou a casar (ator que não repetiu, fonte que silenciou) só sai por ela — e sai em até 24 h depois de vencer. Com o legado nada muda: `CooldownStates` continua exempt porque sua linha é reutilizada pelo `UPSERT` e nunca acumula (`retention.js:289`).

Mudança de política não é caminho concorrente: publicar regra ou matriz grava versão e snapshot, nunca `SuppressionStates`. O efeito é por **hash**: a chave nova produz outro `attributeHash`, a linha antiga não é mais consultada, vence e sai pela varredura; o primeiro achado notificável sob a política nova avisa (TC-POL-14). Trocar entre legado e atributos segue a mesma regra: a tabela que a política efetiva não usa é ignorada.

### 3.3 Ciclo de vida — quem apaga, com que corte

| Critério | **A — `RETENTION_OWNED` com `unit: 'expiry'`, corte = agora, `bulk` (escolhida)** | B — fecho no próprio classificador, por fonte (molde de `fecharAgregadosInativos`) | C — knob em dias `RETENTION_SUPPRESSION_DAYS` |
|---|---|---|---|
| Alcance | Toda linha vencida do tenant, uma vez por dia, inclusive de fonte que silenciou | Só a fonte que está sendo varrida: fonte silenciosa deixa resíduo para sempre | Igual a A |
| Caminho novo? | Não: entrada no mapa + um ramo de 3 linhas no executor (`:615-624`) | Não, mas o estágio de classificação ganharia um DELETE por varredura sem relação com classificar | Não |
| Parametrização | Nenhuma — não há decisão de negócio em manter linha vencida; o corte é o próprio `suppressUntil` | Folga por inatividade (como agregados) | Registro em `REGISTRY`, clamp por tier, âncoras em `ENVIRONMENT_PARAMS.md`, tela — custo para representar "0 dias" |
| Guarda | `test-retention-coverage.js:118` ganha a terceira forma aceita (`unit === 'expiry'`); TC-POL-8 fixa a spec | — | TC-RET-1d já aceita |

**B rejeitada:** deixa resíduo em fonte silenciosa e mistura limpar com classificar. **C rejeitada:** cria um parâmetro cujo único valor sensato é zero. **A escolhida:** `bulk` porque a PK é composta e porque um statement com o predicado no próprio DELETE é o que fecha a §3.2; a cardinalidade do lote é a dos armes vencidos desde a última passada (a linha é reutilizada por `UPSERT` enquanto a chave se repete), que é o critério que o comentário de `purgeEntity` (`:469-471`) exige para `bulk` — o comentário passa a nomear as duas classes.

### 3.4 Uma sede para política, chave e travessia — custo único × recorrente

Costura de custo recorrente medida ([PLAN_GUIDE §3.5.1](../../process/PLAN_GUIDE.md)): cada campo de política existe em **sete** lugares enumerados por nome (`BINDING_FIELDS`, SELECT do `publishMatrixVersion`, `restoreBindings`, `copyMatrix`, `effective*`, o bloco de decisão do classificador e, agora, a projeção que a simulação devolve). A recorrência é certa — este PLAN acrescenta o quarto campo e a E3 vai exibi-los —, então o custo único pago aqui é: (1) `effectivePolicy(entry)` em `matrices.js`, a **única** projeção da política com origem, lida pelas duas simulações (a E3 lê o resultado delas, nunca recalcula); (2) `suppression.js` com a chave, o hash e o livro, lidos pelo classificador e pelas simulações — a decisão "está suprimido?" e "arme por quanto tempo?" tem uma função; (3) `matchesOf(entries, firstMatchWins, normalized)` em `matrices.js`, chamada pelo laço quente (`classifier.js:853`) e pelo `dryRunMatrix` — "o que casa e quando a vez acaba" tem uma sede. Check executável: TC-POL-9 lê o CSN e exige que os elementos do tipo `EffectivePolicy` sejam exatamente as chaves de `effectivePolicy(entry)` — o próximo campo que entrar num lado sem o outro cai nominalmente; TC-POL-22 exige paridade `classifyPending` × `dryRunMatrix` por regra, incluindo `firstMatchWins` com entrada material sem disparo.

Costura de custo único, deixada em paz: os quatro call sites que enumeram overrides por nome continuam enumerando (ganham uma linha cada); convertê-los a derivação de lista seria refatorar código que ninguém edita entre entregas da classe.

### 3.5 Dois contextos de simulação sobre as sedes do motor

| Critério | **A — `sampleEvents` no `dryRunRule` + `dryRunMatrix` reusando `loadEligibleMatrices` (escolhida)** | B — action nova `simulateRule` para amostra colada | C — `dryRunMatrix` lendo `MatrixVersions` e recompilando por conta própria |
|---|---|---|---|
| Contrato | Um parâmetro a mais numa action que a tela já chama; a mesma resposta ganha `context` para dizer de onde veio a amostra | Duas actions com a mesma resposta | — |
| Elegibilidade | A do motor (`opts.matrixId` no SELECT de `:360-364`; escopo, afinidade, `enabled` intocados) | — | Segunda implementação de "o que o motor avaliaria" — o que a P3 proíbe |
| Estado | Efêmero nos dois: `SuppressionLedger` novo por chamada; agregação como hoje (`Map` local) | Idem | Idem |
| Versão simulada | A **publicada** (`publishedVersion`), como o motor; matriz inativa simula (é o "antes de ativar"); sem publicação → 409 `matrix_not_published` | — | — |

**B e C rejeitadas** em uma frase cada: B duplica contrato; C duplica elegibilidade. **A escolhida.** Duas divergências declaradas e documentadas na doc de API, ambas da mesma classe da que a TC-AGG-13 já declara para agregação: (1) a simulação arma a janela no **instante do evento** (`occurredAt`), o motor no instante da classificação — coincidem em fonte em dia, divergem em backlog; (2) com `sampleEvents`, `occurredAt` ausente vira `agora + índice` ms, então a ordem colada é a ordem simulada. `firstMatchWins` na simulação de matriz segue o classificador à risca: entrada material de agregação que não dispara consome a vez (A67), por `matchesOf`.

### 3.6 Metadados do SENTINEL — equivalência decidida, nenhuma coluna

| SENTINEL | Onde vive no CTX | Quem converte | Por que não vira coluna |
|---|---|---|---|
| `critLevelId` `P0/P1/P2/P3` (seed: 13/18/24/4 — `grep -rho '"critLevelId":"P[0-9]"' ../sentinel/scripts/seed/ \| sort \| uniq -c`) | `Rules.criticality` `CRITICAL/HIGH/MEDIUM/LOW`, nesta ordem: `P0→CRITICAL`, `P1→HIGH`, `P2→MEDIUM`, `P3→LOW` | E5 (importador), com a tabela na doc de API desta entrega | Duas escalas para uma severidade seriam duas verdades; `criticality.js` ordena a escala do CTX |
| `classId` (família) | Prefixo da chave de catálogo (`Rules.ruleKey`, ex.: `ACCESS_GROUP_…`) e a área do pack | E5 | Sem consumidor no motor nem na tela; a família já é legível na chave |
| `bucket` (público) | A **matriz** (ADR-0024): o público é quem a matriz avisa | E5 (uma matriz por bucket do pack) | O CTX já tem a unidade de público; coluna seria uma segunda |
| `appliesToCategory` | Folha `{"field":"category","op":"eq","value":…}` na árvore (`all[…]`) | E5 | É condição, e a árvore expressa condição |
| `notifyChannel` e override de canal | Canal da matriz (`RuleMatrices.notificationChannel`) | E5 | Idem `bucket` |
| `dedupCooldownSec` | `cooldownMinutes` (§0.1): `÷ 60` exato; não múltiplo de 60 → recusa nominal, nunca arredondamento | E5 | Zero casos reais fora de {0, 60} |
| `dedupKeyFields` | `Rules.suppressionKeyFields` (esta entrega), com as chaves traduzidas para o vocabulário do CTX | E5 | — (vira coluna, com consumidor) |
| override de `bucket`/canal por vínculo | Não existe: o vínculo já está dentro da matriz que É o público e o canal | — | — |

### 3.7 Validação da chave — uma sede, quatro portas

`assertKeyFields(raw, knownKeys)` em `suppression.js` é a única regra (array JSON de strings, ≤ 10, ≤ 60 caracteres cada, sem repetição, cada uma no vocabulário). As portas: before `CREATE/UPDATE Rules`, `UpsertSimpleRule`, before `CREATE/UPDATE MatrixRules` (override) e `content-packs.assertValid` (regra de pack). No service, o helper `validarChaveDeSupressao(req, raw)` traduz a recusa em 400 `rule_suppression_key_invalid` com fragmento nomeando o campo — mesmo regime de `validarDefinicao` (E1 §3.5). `suppressionKeyFields` entra em `CONTENT_FIELDS`: com isso o guard de conteúdo managed, o diff do sync e o install passam a tratá-lo como conteúdo **sem nenhuma linha a mais** — esse é o custo único que a lista foi feita para cobrar (`content-packs.js:256-262`).

### 3.8 Diagrama

```text
db/schema.cds
  Rules.suppressionKeyFields ─(publishRule)─> RuleVersions.definition.suppressionKeyFields
  MatrixRules.suppressionKeyFieldsOverride ─(publishMatrix)─> MatrixVersions.snapshotRules[entry]
  SuppressionStates (rule, source, matrix, attributeHash) → suppressUntil

srv/lib/suppression.js               srv/lib/matrices.js
  parseKeyFields / assertKeyFields     buildSnapshot ─> entry.suppressionKeyFields (congelada)
  attributeHashOf = chaveDoGrupo                     └> entry.suppressionKeyFieldsOverride (só se presente)
  ledgerKey(matrix, rule, hash)        effectiveSuppressionKeyFields / effectivePolicy (com origem)
  SuppressionLedger.isSuppressed/arm   matchesOf(entries, firstMatchWins, normalized)

srv/lib/classifier.js                              srv/service.js
  livro ← CooldownStates + SuppressionStates(>agora)  dryRunRule(sampleEvents|source) ─> ledger efêmero
  for entry of matchesOf(...)                         dryRunMatrix(matrix, source) ─> loadEligibleMatrices({matrixId})
    hash = fields.length ? attributeHashOf : ''          └> matchesOf → simularAgregacao → simularSupressao
    isSuppressed? SUPPRESSED : NEW + arm → UPSERT              → policy = effectivePolicy(entry)
srv/lib/retention.js
  RETENTION_OWNED.SuppressionStates {key: suppressUntil, unit: 'expiry', bulk} ─> DELETE WHERE suppressUntil < agora
```

---

## 4. Implementação

### 4.1 `db/schema.cds`

Colunas e entidade da §2, nos pontos indicados. `CooldownStates` (`:605-609`) — **ANTES:**

```cds
/**
 * Cooldown por (regra, fonte) — a ÚNICA supressão automática do produto (P3).
 * Arma no primeiro match notificável; enquanto `suppressUntil` for futuro, os
 * matches seguintes viram `Findings SUPPRESSED` (visíveis, sem notificar).
 */
```

**DEPOIS:**

```cds
/**
 * Cooldown por (regra, fonte, matriz) — a supressão SEM atributos: a chave
 * legada, usada por toda regra cuja política efetiva não escolhe atributos
 * (master E2; a irmã por atributos é `SuppressionStates`, abaixo).
 * Arma no primeiro match notificável; enquanto `suppressUntil` for futuro, os
 * matches seguintes viram `Findings SUPPRESSED` (visíveis, sem notificar).
 */
```

### 4.2 `srv/lib/suppression.js` — NOVO

```js
'use strict';

/**
 * suppression.js — chave de supressão por atributos e livro de janelas
 * (master E2). SEDE ÚNICA de três perguntas que classificador e simulações
 * fazem igual: "qual é a chave desta política?", "esta chave está suprimida?"
 * e "por quanto tempo armar?". O classificador espelha as respostas no banco
 * (`CooldownStates`/`SuppressionStates`); a simulação as mantém em memória —
 * o mesmo código decide nos dois contextos (RF-COM-02).
 *
 * O hash reusa a canonização do `groupBy` da agregação (`chaveDoGrupo`):
 * valor ausente vira string vazia e é distinto de qualquer valor presente.
 * NUNCA devolve o valor: o que vai para a tabela é o hex do SHA-256.
 *
 * Sem @sap/cds: carregável por `require` direto em unit.
 */

const { chaveDoGrupo } = require('./aggregate-matcher');

const MAX_SUPPRESSION_KEY_FIELDS = 10;
const MAX_KEY_FIELD_LEN = 60;   // 10 × (60 + 4) + 2 cabe em String(1000)

class SuppressionKeyError extends Error {
  constructor(fragment, params = {}) {
    super(fragment);
    this.code = 'rule_suppression_key_invalid';
    this.fragment = fragment;   // chave i18n `detail_*` — quem tem `req` compõe a mensagem
    this.params = params;
  }
}

/**
 * Leitura TOLERANTE (snapshot, coluna, definição congelada): ilegível ⇒ null.
 * `'[]'` ⇒ `[]` — lista vazia é valor (override explícito), não ausência.
 */
function parseKeyFields(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  let v = raw;
  if (typeof v === 'string') {
    try { v = JSON.parse(v); } catch { return null; }
  }
  if (!Array.isArray(v)) return null;
  return v.every((k) => typeof k === 'string' && k) ? v : null;
}

/**
 * Leitura ESTRITA (portas de escrita): devolve o array normalizado, `null`
 * para ausente, ou lança `SuppressionKeyError` com o fragmento e o campo.
 */
function assertKeyFields(raw, knownKeys) {
  if (raw === undefined || raw === null || raw === '') return null;
  let v = raw;
  if (typeof v === 'string') {
    try { v = JSON.parse(v); } catch { throw new SuppressionKeyError('detail_suppression_key_not_array'); }
  }
  if (!Array.isArray(v)) throw new SuppressionKeyError('detail_suppression_key_not_array');
  if (v.length > MAX_SUPPRESSION_KEY_FIELDS) {
    throw new SuppressionKeyError('detail_suppression_key_too_many', { max: MAX_SUPPRESSION_KEY_FIELDS });
  }
  const vistos = new Set();
  for (const k of v) {
    if (typeof k !== 'string' || !k || k.length > MAX_KEY_FIELD_LEN) {
      throw new SuppressionKeyError('detail_suppression_key_not_array');
    }
    if (vistos.has(k)) throw new SuppressionKeyError('detail_suppression_key_duplicate', { field: k });
    if (Array.isArray(knownKeys) && knownKeys.length && !knownKeys.includes(k)) {
      throw new SuppressionKeyError('detail_suppression_key_unknown', { field: k });
    }
    vistos.add(k);
  }
  return v;
}

/** SHA-256 hex da combinação de valores — a MESMA canonização do groupBy. */
function attributeHashOf(normalized, fields) {
  return chaveDoGrupo(normalized, fields);
}

/** Chave do livro: sem hash é a chave legada (matriz#regra), com hash a por atributos. */
function ledgerKey(matrixId, ruleId, attributeHash = '') {
  return attributeHash ? `${matrixId}#${ruleId}#${attributeHash}` : `${matrixId}#${ruleId}`;
}

/**
 * Livro de janelas em memória. No classificador carrega o que o banco tem e
 * é espelhado a cada arme; na simulação nasce vazio e morre com a chamada.
 */
class SuppressionLedger {
  constructor() { this.until = new Map(); }
  load(key, untilMs) { this.until.set(key, Number(untilMs) || 0); }
  isSuppressed(key, nowMs) { return (this.until.get(key) ?? 0) > nowMs; }
  /** Arma/renova e devolve o fim da janela em ms. `0` minutos = janela nula (nunca suprime). */
  arm(key, nowMs, cooldownMinutes) {
    const until = nowMs + Number(cooldownMinutes ?? 0) * 60_000;
    this.until.set(key, until);
    return until;
  }
}

module.exports = {
  MAX_SUPPRESSION_KEY_FIELDS,
  SuppressionKeyError,
  parseKeyFields,
  assertKeyFields,
  attributeHashOf,
  ledgerKey,
  SuppressionLedger,
};
```

Consumidores: `parseKeyFields` → `rule-definition.js`, `matrices.js`, `service.js`; `assertKeyFields`/`SuppressionKeyError`/`MAX_SUPPRESSION_KEY_FIELDS` → `service.js`, `content-packs.js`; `attributeHashOf`, `ledgerKey`, `SuppressionLedger` → `classifier.js`, `service.js`.

### 4.3 `srv/lib/matrices.js`

Import: `const { parseKeyFields } = require('./suppression');`.

Após `BINDING_FIELDS` (`:28`) — **NOVA:**

```js
/**
 * Campos do vínculo que só entram no snapshot QUANDO PRESENTES (master E2):
 * a entrada sem eles é byte a byte a de antes, e o `snapshotHash` de uma
 * republicação sem mudança real não muda por causa de chave nova — o mesmo
 * regime do `connectorType` (abaixo). `BINDING_FIELDS` continua sendo a lista
 * fechada do que é SEMPRE emitido.
 */
const OPTIONAL_BINDING_FIELDS = ['suppressionKeyFieldsOverride'];
```

Após `frozenConnectorType` (`:57-64`) — **NOVA**, mesmo `try/catch` e mesma justificativa (a `definition` congelada, nunca a linha viva):

```js
function frozenSuppressionKeyFields(definition) {
  try {
    const d = typeof definition === 'string' ? JSON.parse(definition) : definition;
    return parseKeyFields(d && typeof d === 'object' ? d.suppressionKeyFields : null) ?? [];
  } catch {
    return [];
  }
}
```

`buildSnapshot` (`:85` e `:104-106`) — **ANTES:**

```js
    const connectorType = frozenConnectorType(definition);
    …
      ...(connectorType ? { connectorType } : {}),
    };
    for (const f of BINDING_FIELDS) entry[f] = b[f] ?? null;
```

**DEPOIS:**

```js
    const connectorType = frozenConnectorType(definition);
    const suppressionKeyFields = frozenSuppressionKeyFields(definition);
    …
      ...(connectorType ? { connectorType } : {}),
      // Chave de supressão da REGRA — conteúdo congelado na mesma `definition`
      // (E2), só quando há atributos: regra sem chave publica a entrada de sempre.
      ...(suppressionKeyFields.length ? { suppressionKeyFields } : {}),
    };
    for (const f of BINDING_FIELDS) entry[f] = b[f] ?? null;
    for (const f of OPTIONAL_BINDING_FIELDS) {
      const v = parseKeyFields(b[f]);       // '[]' explícito vira [] e ENTRA; null/ilegível fica fora
      if (v !== null) entry[f] = v;
    }
```

Após `effectiveCooldownMinutes` (`:146-149`) — **NOVAS:**

```js
/** Chave de supressão efetiva: override do vínculo vence; `[]` explícito = chave legada. */
function effectiveSuppressionKeyFields(entry) {
  const o = entry.suppressionKeyFieldsOverride;
  if (Array.isArray(o)) return o;
  return Array.isArray(entry.suppressionKeyFields) ? entry.suppressionKeyFields : [];
}

/**
 * Política efetiva COM A ORIGEM de cada campo (`override` | `rule` | `default`)
 * — a única projeção que as simulações devolvem e que a tela nomeia (RF-RUL-11,
 * RF-MAT-03/04). Os valores saem das funções acima; este objeto não decide nada
 * sozinho. TC-POL-9 exige que o tipo OData `EffectivePolicy` tenha exatamente
 * estas chaves: campo de política novo entra aqui E lá, ou cai nominalmente.
 */
function effectivePolicy(entry) {
  const definido = (v) => v !== null && v !== undefined;
  const origem = (override, own) => (definido(override) ? 'override' : (definido(own) ? 'rule' : 'default'));
  return {
    criticality: effectiveCriticality(entry),
    criticalitySource: origem(entry.criticalityOverride, entry.criticality),
    notify: effectiveNotify(entry),
    notifySource: origem(entry.notifyOverride, entry.notify),
    cooldownMinutes: effectiveCooldownMinutes(entry),
    cooldownMinutesSource: origem(entry.cooldownMinutesOverride, entry.cooldownMinutes),
    suppressionKeyFields: effectiveSuppressionKeyFields(entry),
    suppressionKeyFieldsSource: Array.isArray(entry.suppressionKeyFieldsOverride)
      ? 'override'
      : (Array.isArray(entry.suppressionKeyFields) ? 'rule' : 'default'),
  };
}

/**
 * Entradas da matriz que CASAM o evento, na ordem do snapshot — a travessia do
 * classificador (`classifyPending`) e do `dryRunMatrix`, numa sede só. Com
 * `firstMatchWins`, para na primeira entrada MATERIAL: em agregação, casar o
 * `when` consome a vez mesmo sem cruzar o limiar (A67).
 */
function matchesOf(entries, firstMatchWins, normalized) {
  const hits = [];
  for (const entry of entries) {
    if (!entry.predicate.test(normalized)) continue;
    hits.push(entry);
    if (firstMatchWins) break;
  }
  return hits;
}
```

Exports (`:151-160`): acrescentar `OPTIONAL_BINDING_FIELDS`, `effectiveSuppressionKeyFields`, `effectivePolicy`, `matchesOf` (consumidores: `classifier.js`, `service.js`, `test/lib/test-matrices.js`). `frozenSuppressionKeyFields` é interna.

### 4.4 `srv/lib/rule-definition.js`

Import: `const { parseKeyFields } = require('./suppression');`. `buildDefinition` (`:73-103`) — nos dois ramos, após a chave condicional de `connectorType` (`:88` e `:100`):

```js
      // Chave de supressão por atributos é CONTEÚDO e viaja na versão (E2).
      // Só quando há atributos: regra sem chave publica a MESMA string de
      // sempre (TC-POL-7 — o hash das republicações sem mudança não muda).
      ...(parseKeyFields(rule.suppressionKeyFields)?.length
        ? { suppressionKeyFields: parseKeyFields(rule.suppressionKeyFields) }
        : {}),
```

### 4.5 `srv/lib/classifier.js`

Imports (`:38-40`): acrescentar `effectiveSuppressionKeyFields, matchesOf` de `./matrices` e `const { attributeHashOf, ledgerKey, SuppressionLedger } = require('./suppression');`. Constante `const SUPPRESSIONS = 'mav.context.SuppressionStates';` ao lado de `COOLDOWNS`.

`loadEligibleMatrices` (`:343`, `:360-364`) — assinatura ganha `opts = {}` como último parâmetro; **ANTES:**

```js
  const active = await db.run(
    SELECT.from(RULE_MATRICES)
      .columns('ID', 'name', 'publishedVersion', 'connectorType')
      .where({ active: true })
  );
```

**DEPOIS:**

```js
  // `opts.matrixId` (simulação, E2): UMA matriz pelo ID, ativa ou não — o
  // "antes de ativar" é exatamente o que se quer simular. Todo o resto
  // (dormência, escopo por fonte, afinidade, `enabled` vivo) segue igual: a
  // simulação usa a MESMA elegibilidade do motor, nunca uma cópia dela.
  const active = await db.run(
    SELECT.from(RULE_MATRICES)
      .columns('ID', 'name', 'publishedVersion', 'connectorType')
      .where(opts.matrixId ? { ID: opts.matrixId } : { active: true })
  );
```

`classifyPending` (`:774-784`) — **ANTES:** `cooldownKey` + `cooldownUntil` (Map) carregados de `CooldownStates`. **DEPOIS:** o livro carrega as duas tabelas (o comentário de `:768-773` permanece):

```js
    const cds_now = new Date(now).toISOString();
    const ledger = new SuppressionLedger();
    for (const row of await db.run(
      SELECT.from(COOLDOWNS).columns('rule_ID', 'matrix_ID', 'suppressUntil').where({ source_ID: sourceId })
    )) {
      ledger.load(ledgerKey(row.matrix_ID, row.rule_ID), row.suppressUntil ? new Date(row.suppressUntil).getTime() : 0);
    }
    // Por atributos, SÓ as vigentes: vencida é indistinguível de ausente aqui, e
    // é isso que deixa a varredura de retenção apagá-las sem coordenação (E2 §3.2).
    for (const row of await db.run(
      SELECT.from(SUPPRESSIONS).columns('rule_ID', 'matrix_ID', 'attributeHash', 'suppressUntil')
        .where({ source_ID: sourceId, suppressUntil: { '>': cds_now } })
    )) {
      ledger.load(ledgerKey(row.matrix_ID, row.rule_ID, row.attributeHash), new Date(row.suppressUntil).getTime());
    }
```

(`cds_now` sobe de `:784` para antes do livro; a linha original some.)

Laço (`:853-854`) — **ANTES:** `for (const entry of matrix.entries) { if (!entry.predicate.test(normalized)) continue;` **DEPOIS:** `for (const entry of matchesOf(matrix.entries, matrix.firstMatchWins, normalized)) {` — os `if (matrix.firstMatchWins) break;` existentes permanecem (com uma entrada só no laço são inócuos, e o diff fica em duas linhas).

Decisão (`:1049-1052`) — **ANTES:**

```js
              const ckey = cooldownKey(entry.rule_ID, matrix.matrixId);
              const until = cooldownUntil.get(ckey) ?? 0;
              const suppressed = until > now;
              const notifiable = effectiveNotify(entry);
```

**DEPOIS:**

```js
              // Chave da política efetiva (E2): com atributos, o hash da
              // combinação de valores entra na chave e dois atores não se
              // silenciam; sem atributos, a chave legada — as duas tabelas
              // recebem só o que lhes cabe.
              const fields = effectiveSuppressionKeyFields(entry);
              const attributeHash = fields.length ? attributeHashOf(normalized, fields) : '';
              const ckey = ledgerKey(matrix.matrixId, entry.rule_ID, attributeHash);
              const suppressed = ledger.isSuppressed(ckey, now);
              const notifiable = effectiveNotify(entry);
```

Arme (`:1089-1098`) — **ANTES:** `cooldownUntil.set` + `UPSERT.into(COOLDOWNS)`. **DEPOIS:**

```js
                  if (notifiable) {
                    const nextUntil = ledger.arm(ckey, now, effectiveCooldownMinutes(entry));
                    const suppressUntil = new Date(nextUntil).toISOString();
                    await db.run(attributeHash
                      ? UPSERT.into(SUPPRESSIONS).entries({
                        rule_ID: entry.rule_ID, source_ID: sourceId, matrix_ID: matrix.matrixId, attributeHash, suppressUntil,
                      })
                      : UPSERT.into(COOLDOWNS).entries({
                        rule_ID: entry.rule_ID, source_ID: sourceId, matrix_ID: matrix.matrixId, suppressUntil,
                      }));
                  }
```

### 4.6 `srv/lib/retention.js`

`RETENTION_OWNED` (`:99`) — entrada nova, após a última existente:

```js
  // ── Estado de supressão por atributos (master E2) ─────────────────────────
  // A linha carrega o PRÓPRIO vencimento (`suppressUntil`): vencida, é
  // indistinguível de ausente para o único leitor (o classificador só carrega
  // `suppressUntil > agora`), então o corte é AGORA, sem knob — não há decisão
  // de negócio a parametrizar, e um knob em dias só adiaria espaço morto.
  // `bulk` porque a PK é composta (sem `ID`) e porque UM statement com o
  // predicado no próprio DELETE é o que fecha a corrida com o rearme por UPSERT
  // do classificador (PLAN E2 §3.2): rearmada antes, `suppressUntil` é futuro e
  // o predicado não a alcança; rearmada depois, o UPSERT insere de novo. A
  // cardinalidade do lote é a dos armes vencidos desde a última passada (a
  // linha é REUTILIZADA por UPSERT enquanto a chave se repete) — limitada, e por
  // isso o DELETE único é aceitável (ver `purgeEntity`). O legado
  // `CooldownStates` continua EXEMPT: sem atributo, a chave nunca acumula.
  'mav.context.SuppressionStates': {
    key: 'suppressUntil',
    unit: 'expiry',
    bulk: true,
  },
```

Executor (`:615-624`) — **ANTES:** `if (spec.unit === 'months') {…} else { const dias = windows[spec.knob]; … }`. **DEPOIS:** ramo intermediário:

```js
    if (spec.unit === 'months') {
      cutoffPeriod = periodOf(now, -months);
    } else if (spec.unit === 'expiry') {
      // A linha carrega o próprio vencimento: vencida = elegível, sem folga e
      // sem knob (E2 §3.3). `cutoffPredicates` produz `key < cutoffIso`.
      cutoffIso = iso(now);
    } else {
      const dias = windows[spec.knob];
      …
```

`purgeEntity` (`:469-471`) — o comentário passa a nomear as duas classes que autorizam `bulk`: "entidade de cardinalidade limitada **ou** entidade cuja linha carrega o próprio vencimento e é reutilizada por UPSERT (lote = armes vencidos desde a última passada)".

`test/lib/test-retention-coverage.js:118` — **ANTES:** `assert.ok(spec.knob || spec.env, …)`. **DEPOIS:** `assert.ok(spec.knob || spec.env || spec.unit === 'expiry', `${entidade}: sem knob, env nem vencimento na própria linha que dimensione a janela`)`.

### 4.7 `srv/lib/content-packs.js` e `srv/lib/pack-sync.js`

- `CONTENT_FIELDS` (`content-packs.js:263`): `['field', 'operator', 'value', 'criticality', 'definition', 'connectorType', 'suppressionKeyFields']`; o comentário (`:256-262`) ganha a frase "`suppressionKeyFields` é conteúdo: a chave decide quem é avisado, e isso é semântica da regra, não estado do cliente". A lista é travada por TC-F5-5 (`test/lib/test-pack-sync.js:263`), que recebe o campo novo — é a guarda funcionando, não regressão. `contentOf` (`:367`) normaliza o campo como faz com `value` e `definition` (array no catálogo, string no banco).
- `assertValid` (`:147`, junto da validação de `definition` em `:243`): `assertKeyFields(rule.suppressionKeyFields, knownKeys)` por regra; `SuppressionKeyError` vira `content_pack_invalid` com o fragmento no `detail` (o pack não tem `req`; o service que chama `installContentPack` já traduz).
- `normalizeValue` (`content-packs.js`): `suppressionKeyFields` pode vir como array no catálogo e vai como string no banco — a mesma normalização de `definition`.
- `publishMatrixVersion` (`pack-sync.js:161`): a coluna `suppressionKeyFieldsOverride` entra no `.columns(…)` dos vínculos; o SELECT das regras (`:175`) **não** ganha `suppressionKeyFields` — a chave sai da `definition` congelada, pelo mesmo motivo que `connectorType` não está lá (`:169-174`).
- Install (`:491-511`): `suppressionKeyFields: packs.normalizeValue(rule.suppressionKeyFields) ?? null` no INSERT; o `toUpdate` (`:482-488`) já grava `upd.content`, que passa a incluir o campo por `CONTENT_FIELDS`.

### 4.8 `srv/lib/errors.js` e bundles

`MESSAGES` (`:57-63`, bloco "Regras e versões" e o de matrizes `:82-84`):

```js
  rule_suppression_key_invalid: "Invalid suppression key: {detail}",
  matrix_not_published: "Matrix '{matrix}' has no published version yet.",
  dry_run_sample_invalid: "Invalid sample for the simulation: {detail}",
```

Construtores, ao lado de `ruleDefinitionInvalid` (`:360`) e `ruleNotPublished` (`:375`): `ruleSuppressionKeyInvalid(detail)` → 400; `matrixNotPublished(matrix)` → 409; `dryRunSampleInvalid(detail)` → 400. Fragmentos nos **três** bundles (`_i18n/messages.properties`, `messages_en.properties`, `messages_pt.properties` — TC-I18N-3 cobra o mesmo conjunto de chaves nos três; molde em `messages.properties:65`): `detail_suppression_key_not_array` ("must be a JSON array of catalog keys" / "deve ser um array JSON de chaves do catálogo"), `detail_suppression_key_too_many` ("more than {max} keys" / "mais de {max} chaves"), `detail_suppression_key_unknown` ("'{field}' is not in the vocabulary" / "'{field}' não está no vocabulário"), `detail_suppression_key_duplicate` ("'{field}' repeated" / "'{field}' repetida"), `detail_sample_not_array` ("sampleEvents must be a JSON array of objects" / "sampleEvents deve ser um array JSON de objetos"), `detail_sample_too_many` ("more than {max} events" / "mais de {max} eventos"), `detail_sample_item_not_object` ("item {index} is not an object" / "o item {index} não é um objeto"). As três chaves entram na tabela §6 de `docs/api/00_Contrato_de_Erro.md` com emissor e status (TC-GC-3 cobra as duas metades).

### 4.9 `srv/service.cds`

`UpsertSimpleRule` (`:238-255`), após `enabled`:

```cds
    // Chave de supressão por atributos (E2): JSON array de chaves do catálogo,
    // até 10. Ausente = não altera; `[]` limpa (volta à chave por regra/fonte/matriz).
    suppressionKeyFields : String(1000)
```

`dryRunRule` (`:279-295`), após `explain`:

```cds
    // Amostra COLADA (E2, RF-RUL-08): JSON array de até 100 eventos
    // normalizados (chaves planas do catálogo; `occurredAt` e `actorId`
    // opcionais). Presente, a simulação NÃO lê `Events` e ignora `source`
    // e janela — `context.kind` diz qual dos dois contextos respondeu.
    sampleEvents : LargeString
```

Action nova, após `dryRunRule`:

```cds
  /**
   * Simula a matriz PUBLICADA contra eventos de UMA fonte, como o motor faria
   * nela: a mesma elegibilidade (escopo por fonte, afinidade, vínculo e regra
   * habilitados), a mesma ordem e `firstMatchWins`, a política efetiva de cada
   * vínculo e a supressão — tudo em estado EFÊMERO (nada em `SuppressionStates`,
   * `CooldownStates`, `AggregateStates` ou `Findings`). Matriz inativa simula:
   * é o "antes de ativar". Sem publicação não há o que simular (409
   * `matrix_not_published`); fonte fora do escopo responde `inScope: false`.
   * Divergências declaradas: a janela de supressão é armada no instante do
   * EVENTO (o motor arma no da classificação) e o limiar de agregação é
   * cruzado na hora (o motor decide por travessia do livro).
   */
  @(requires: ['Admin'])
  action dryRunMatrix(
    matrix     : UUID,
    source     : UUID,
    windowFrom : Timestamp,
    windowTo   : Timestamp,
    maxEvents  : Integer,
    explain    : Boolean
  ) returns MatrixDryRunResult;
```

Tipos — `DryRunResult` (`:549-567`) ganha, após `explanations`:

```cds
    /** Correspondências que SERIAM avisadas / suprimidas pela política simulada (E2). */
    notified   : Integer;
    suppressed : Integer;
    policy     : EffectivePolicy;
    context    : DryRunContext;
```

`DryRunSample` (`:628-632`) e `DryRunExplanation` (`:570-574`) ganham `sampleIndex : Integer;` ("posição na amostra colada; nulo quando o evento veio de `Events`"). Tipos novos, ao lado de `DryRunSourceOption` (`:635`):

```cds
  /** Política efetiva com a ORIGEM de cada campo: `override` | `rule` | `default`. */
  type EffectivePolicy {
    criticality                : String(10);
    criticalitySource          : String(10);
    notify                     : Boolean;
    notifySource               : String(10);
    cooldownMinutes            : Integer;
    cooldownMinutesSource      : String(10);
    suppressionKeyFields       : many String(60);
    suppressionKeyFieldsSource : String(10);
  }

  /** De onde veio a amostra simulada: `source` (Events da fonte/janela) ou `sample` (colada). */
  type DryRunContext {
    kind        : String(10);
    source      : UUID;
    windowFrom  : Timestamp;
    windowTo    : Timestamp;
    ruleVersion : Integer;    // versão simulada quando `rule` foi informado; nulo com `definition` inline
    sampleSize  : Integer;    // eventos colados; nulo no contexto `source`
  }

  type MatrixDryRunResult {
    matrix         : UUID;
    version        : Integer;
    active         : Boolean;
    firstMatchWins : Boolean;
    source         : UUID;
    inScope        : Boolean;   // false: o motor não avaliaria esta matriz nesta fonte (escopo ou afinidade)
    evaluated      : Integer;
    truncated      : Boolean;
    skippedEntries : Integer;   // entradas puladas por afinidade de conector
    rules          : many MatrixDryRunRule;
  }

  type MatrixDryRunRule {
    rule         : UUID;
    ruleKey      : String(60);
    name         : String(100);
    versionNo    : Integer;
    sortOrder    : Integer;
    matched      : Integer;
    notified     : Integer;
    suppressed   : Integer;
    policy       : EffectivePolicy;
    sample       : many DryRunSample;
    explanations : many DryRunExplanation;
  }
```

### 4.10 `srv/service.js`

Imports: `:114` passa a `const { parseSnapshot, effectivePolicy, matchesOf } = require('./lib/matrices');`; `const { parseKeyFields, assertKeyFields, SuppressionKeyError, attributeHashOf, ledgerKey, SuppressionLedger } = require('./lib/suppression');`; `loadEligibleMatrices` de `./lib/classifier`; `ruleSuppressionKeyInvalid, matrixNotPublished, dryRunSampleInvalid` de `./lib/errors`. Constantes ao lado de `DRY_RUN_MAX_EVENTS` (`:141`): `const DRY_RUN_MAX_SAMPLE_EVENTS = 100;` e `const DRY_RUN_SAMPLE_SIZE = 20;` (o `20` literal de `:1373`, `:1393` e `:1396` passa a usar a constante — três ocorrências).

Helper, ao lado de `validarDefinicao` — **NOVO:**

```js
/**
 * Validação ÚNICA da chave de supressão (E2 §3.7): array JSON de chaves do
 * vocabulário, ≤ 10, sem repetição. Devolve a string normalizada para gravar
 * (`null` quando ausente) ou recusa 400 nomeando o campo. `[]` é valor.
 */
const validarChaveDeSupressao = (req, raw) => {
  try {
    const v = assertKeyFields(raw, chavesDoVocabulario());
    return v === null ? null : JSON.stringify(v);
  } catch (e) {
    if (e instanceof SuppressionKeyError) return req.reject(ruleSuppressionKeyInvalid(msg(e.fragment, e.params)));
    throw e;
  }
};
```

Portas: before `CREATE/UPDATE Rules` (bloco de `connectorType`, `:930-946`) — `if (req.data.suppressionKeyFields !== undefined) req.data.suppressionKeyFields = validarChaveDeSupressao(req, req.data.suppressionKeyFields);`; `UpsertSimpleRule` (`:1032`) — o parâmetro ausente não altera, `'[]'` grava `'[]'`; before `CREATE/UPDATE MatrixRules` (`:2223`) — o mesmo para `suppressionKeyFieldsOverride` (o campo **não** entra em `MATRIX_RULE_LIVE_FIELDS`: viaja no snapshot e flipa a matriz para rascunho, como os demais overrides).

`restoreBindings` (`:2350-2358`) e `copyMatrix` (`:2512-2520`): `suppressionKeyFieldsOverride: Array.isArray(e.suppressionKeyFieldsOverride) ? JSON.stringify(e.suppressionKeyFieldsOverride) : null` no restore (o snapshot guarda array; a coluna guarda string) e `suppressionKeyFieldsOverride: b.suppressionKeyFieldsOverride` na cópia. `copyRule` (`:1836-1856`): `suppressionKeyFields: rule.suppressionKeyFields ?? null` — "a chave acompanha a cópia pelo mesmo motivo que a afinidade".

`dryRunRule` (`:1256-1406`) — três mudanças:

1. Amostra colada, após o predicado (`:1282`):

```js
    // ── Contexto da amostra (E2): colada OU lida da fonte ──────────────────
    let parsed;
    let context;
    let truncated = false;
    if (sampleEvents !== undefined && sampleEvents !== null && String(sampleEvents).trim() !== '') {
      let itens;
      try { itens = JSON.parse(sampleEvents); } catch { return req.reject(dryRunSampleInvalid(msg('detail_sample_not_array'))); }
      if (!Array.isArray(itens)) return req.reject(dryRunSampleInvalid(msg('detail_sample_not_array')));
      if (itens.length > DRY_RUN_MAX_SAMPLE_EVENTS) {
        return req.reject(dryRunSampleInvalid(msg('detail_sample_too_many', { max: DRY_RUN_MAX_SAMPLE_EVENTS })));
      }
      const base = Date.now();
      parsed = [];
      for (const [i, ev] of itens.entries()) {
        if (!ev || typeof ev !== 'object' || Array.isArray(ev)) {
          return req.reject(dryRunSampleInvalid(msg('detail_sample_item_not_object', { index: i })));
        }
        // Sem `occurredAt`, a ORDEM colada é a ordem simulada (agora + índice).
        const occurredAt = typeof ev.occurredAt === 'string' && !Number.isNaN(Date.parse(ev.occurredAt))
          ? ev.occurredAt : new Date(base + i).toISOString();
        parsed.push({ row: { ID: null, sampleIndex: i, occurredAt, actorId: ev.actorId ?? null }, normalized: ev });
      }
      context = { kind: 'sample', source: null, windowFrom: null, windowTo: null, ruleVersion, sampleSize: itens.length };
    } else {
      … (seleção de fontes :1289-1302, consulta :1304-1332 como hoje, extraída em `eventosDaJanela(sourceIds, windowFrom, windowTo, limit)` para o `dryRunMatrix` reusar) …
      context = { kind: 'source', source: sourceId ?? null, windowFrom: windowFrom ?? null, windowTo: windowTo ?? null, ruleVersion, sampleSize: null };
    }
```

(`ruleVersion` é `version.versionNo` quando a definição veio de `rule`, senão `null` — capturado no bloco `:1269-1275`.)

2. Política e supressão simuladas, uma função para os dois ramos — **NOVA**, ao lado de `explicacoes`:

```js
    /**
     * Supressão simulada (E2): percorre as correspondências em ORDEM
     * CRONOLÓGICA com um livro efêmero e a mesma decisão do classificador.
     * Regra sem aviso não arma nem suprime — não há o que silenciar.
     */
    const simularSupressao = (linhas, policy, matrixId = 'dry-run', ruleId = 'dry-run') => {
      const ledger = new SuppressionLedger();
      let notified = 0;
      let suppressed = 0;
      if (!policy.notify) return { notified, suppressed };
      for (const { row, normalized } of [...linhas].sort((a, b) => Date.parse(a.row.occurredAt) - Date.parse(b.row.occurredAt))) {
        const t = Date.parse(row.occurredAt);
        const hash = policy.suppressionKeyFields.length ? attributeHashOf(normalized, policy.suppressionKeyFields) : '';
        const key = ledgerKey(matrixId, ruleId, hash);
        if (ledger.isSuppressed(key, t)) { suppressed++; continue; }
        notified++;
        ledger.arm(key, t, policy.cooldownMinutes);
      }
      return { notified, suppressed };
    };
    const policy = effectivePolicy({
      criticality: definition.criticality, notify: definition.notify,
      cooldownMinutes: definition.cooldownMinutes, suppressionKeyFields: parseKeyFields(definition.suppressionKeyFields),
    });
```

3. Os dois `return` (`:1376-1391` e `:1399-1405`) ganham `...simularSupressao(<gatilhos|correspondências>, policy), policy, context`, `truncated` passa a vir da variável do contexto, e `sample`/`explanations` carregam `sampleIndex: r.sampleIndex ?? null`. No ramo de agregação, o corpo do laço (`:1363-1375`) é extraído em `simularAgregacao(estados, entry, row, normalized)` → `boolean` (disparou nesta apresentação), reusado pelo `dryRunMatrix`; a lista para a supressão é a de **todos** os disparos, não só os 20 da amostra.

`dryRunMatrix` — handler **NOVO**, após `dryRunRule`:

```js
  this.on('dryRunMatrix', async (req) => {
    const { matrix: matrixId, source: sourceId, windowFrom, windowTo, maxEvents, explain: pedeExplicacao } = req.data;
    if (!matrixId) return req.reject(fieldRequired('matrix'));
    if (!sourceId) return req.reject(fieldRequired('source'));
    const matrix = await SELECT.one.from(RuleMatrices).columns('ID', 'active', 'publishedVersion').where({ ID: matrixId });
    if (!matrix) return req.reject(entityNotFoundById('RuleMatrix', matrixId));
    if (matrix.publishedVersion === null || matrix.publishedVersion === undefined) return req.reject(matrixNotPublished(matrixId));
    const source = await SELECT.one.from(Sources).columns('ID', 'connectorType').where({ ID: sourceId });
    if (!source) return req.reject(entityNotFoundById('Source', sourceId));

    // A MESMA elegibilidade do motor, para esta matriz (ativa ou não) nesta fonte.
    const stats = {};
    const [carregada] = await loadEligibleMatrices(cds.tx(req), cds, sourceId, LOG, source.connectorType, stats, { matrixId });
    const cabecalho = {
      matrix: matrixId, version: matrix.publishedVersion, active: matrix.active === true,
      firstMatchWins: carregada?.firstMatchWins ?? null, source: sourceId,
      inScope: Boolean(carregada), evaluated: 0, truncated: false, skippedEntries: stats.skippedByType ?? 0, rules: [],
    };
    if (!carregada) return cabecalho;

    const limit = Math.min(Number(maxEvents) > 0 ? Number(maxEvents) : DRY_RUN_MAX_EVENTS, DRY_RUN_MAX_EVENTS);
    const { parsed, truncated } = await eventosDaJanela([sourceId], windowFrom, windowTo, limit);
    const porRegra = new Map(carregada.entries.map((e) => [e.rule_ID, {
      rule: e.rule_ID, ruleKey: e.ruleKey ?? null, name: e.name ?? null, versionNo: e.versionNo, sortOrder: e.sortOrder ?? 0,
      matched: 0, hits: [], sample: [], explanations: [], policy: effectivePolicy(e), entry: e,
    }]));
    const estados = new Map();
    const explicar = pedeExplicacao === true;
    for (const item of [...parsed].sort((a, b) => Date.parse(a.row.occurredAt) - Date.parse(b.row.occurredAt))) {
      for (const entry of matchesOf(carregada.entries, carregada.firstMatchWins, item.normalized)) {
        // Agregação: material consome a vez (matchesOf já parou), mas só conta se cruzou.
        if (entry.predicate.kind === 'aggregate' && !simularAgregacao(estados, entry, item.row, item.normalized)) continue;
        const r = porRegra.get(entry.rule_ID);
        r.matched++;
        r.hits.push(item);
        if (r.sample.length < DRY_RUN_SAMPLE_SIZE) {
          r.sample.push({ event: item.row.ID, occurredAt: item.row.occurredAt, actorId: item.row.actorId, sampleIndex: null });
          if (explicar && entry.predicate.field === null) {
            const ex = explainDefinition(JSON.parse(entry.definition), item.normalized, { knownKeys: chavesDoVocabulario() });
            r.explanations.push({ event: item.row.ID, sampleIndex: null, result: ex.result, nodes: ex.nodes });
          }
        }
      }
    }
    return {
      ...cabecalho, evaluated: parsed.length, truncated,
      rules: [...porRegra.values()].map(({ hits, entry, ...r }) => ({
        ...r, ...simularSupressao(hits, r.policy, carregada.matrixId, r.rule),
      })),
    };
  });
```

`simularSupressao`, `simularAgregacao` e `eventosDaJanela` saem do escopo do handler de `dryRunRule` para o escopo do `module` (funções do closure do service, ao lado de `validarDefinicao`), para que os dois handlers as compartilhem.

### 4.11 Testes

`test/lib/test-suppression.js` — unit, node puro, harness do repo (`check`/`failures`/`process.exit`, fecho `OK — N caso(s), nenhum falhou.` que o `check-harness` exige). `test/lib/test-matrices.js` — casos novos; a asserção `:174-175` de `BINDING_FIELDS` permanece e ganha a irmã para `OPTIONAL_BINDING_FIELDS`. `test/lib/test-retention-coverage.js` — o ramo `expiry` (§4.6) e TC-POL-8. `test/lib/test-retention.js` — TC-POL-15/16 com o `db` real da suíte (`:61`) e o `executor` (`:88`). `test/integration/test-suppression-classifier.js` — molde `test/integration/test-classifier.js` (fixtures `seedRule :91`, `seedMatrix :128`, `readyMatrix :157`, `seedEvent :171`, estendidas com `suppressionKeyFields` e o override). `test/integration/test-simulacao-service.js` — molde `test/integration/test-rule-contrato-service.js` (`cds.test`, `srv.tx` com `cds.User`, `falhaDeBoot`). Cada `TC-POL-n` que materializa um `TC-MRA` o cita entre parênteses.

### 4.12 Docs

- `docs/api/01_Motor_de_Regras.md`: linha de `dryRunRule` (`:165`) com `sampleEvents?` e `{…, notified, suppressed, policy, context}`; linha nova de `dryRunMatrix`; linha de `UpsertSimpleRule` (`:161`) com `suppressionKeyFields?`; parâmetros (`:352-358`) com `DRY_RUN_MAX_SAMPLE_EVENTS = 100` e `DRY_RUN_SAMPLE_SIZE = 20`; subseção nova `#### Política efetiva, supressão por atributos e os dois contextos de simulação` com os exemplos da §1.3, as duas divergências declaradas (§3.5) e a tabela da §3.6 (equivalência SENTINEL → CTX, que a E5 consome); erros (`:389-399`) com os três códigos; limitações (`:421`) com a amostra colada.
- `docs/api/03_Classificacao_e_Notificacao.md` §2 (`:32-36`): título "Supressão (cooldown por regra e por atributos)"; a chave legada como está + parágrafo da chave por atributos (`SuppressionStates`, hash, vigência, varredura diária, efeito da mudança de política); parágrafo "Por que a matriz entra na chave" mantido.
- `docs/api/00_Contrato_de_Erro.md` §6: três linhas (emissor, status, placeholder).
- `docs/api/requests/01_motor_de_regras.http`: `dryRunRule` com `sampleEvents`; `dryRunMatrix`; `PATCH Rules` com `suppressionKeyFields`.
- `docs/api/openapi/main.v1.json`: `npm run gen:openapi`.
- `docs/features/01_Regras_Versoes_Matrizes.md`: regras de negócio (chave por atributos, override `[]`, política com origem); "Planos futuros" (`:83`) — E2 sai, E3 fica.
- `docs/runtime/ENVIRONMENT_PARAMS.md`: as âncoras `srv/lib/retention.js:395/:605/:606` (`:56-58`) e `srv/service.js:230/:232/:234` (`:59-61`) deslocam com as linhas inseridas — re-medidas na etapa de docs (`npm run lint` cobra).
- `docs/ROTEIRO_IMPLEMENTACAO.md`: nota `✅ E2 (motor agnóstico — políticas e simulação) EXECUTADA…` após a da E1 (`:163`).
- `docs/standards/pitfalls.md` (`:227`): a regra "estado regenerável (janelas de cooldown…)" ganha a ressalva "estado por atributos não é regenerável de graça: a linha vencida sai pela retenção, com `unit: 'expiry'`".

---

## 5. Testes

### 5.1 Cenários

| # | Cenário / setup | Ação | Esperado | Aceite do master |
|---|---|---|---|---|
| TC-POL-1 | `normalized` com `actorId`, `target` ausente | `attributeHashOf(ev, ['actorId','target'])` | Igual a `chaveDoGrupo` com os mesmos campos; 64 hex; ausente conta como `''`; ordem dos campos altera o hash; valor não aparece | — |
| TC-POL-2 | Livro vazio | `arm(k, t, 60)`; `isSuppressed(k, t+1)`, `(k, t+3_600_000)`; `arm(k2, t, 0)` | `true`, `false`; com `0` minutos nunca suprime | TC-MRA-08 (`0`) |
| TC-POL-3 | `null`, `''`, `'[]'`, `'["a","a"]'`, 11 chaves, `'{}'`, `'["x"]'` com vocabulário `['actorId']`, `'["actorId"]'` | `parseKeyFields` e `assertKeyFields` | parse: `null`, `null`, `[]`, `['a','a']`, …; assert: `null`, `null`, `[]`, `duplicate('a')`, `too_many`, `not_array`, `unknown('x')`, `['actorId']` | — |
| TC-POL-4 | Entradas com override `[]` sobre regra `['actorId']`; override `null`; ambos ausentes; `notifyOverride:false`; `cooldownMinutesOverride:0` | `effectiveSuppressionKeyFields`, `effectivePolicy` | `[]`/`['actorId']`/`[]`; `notify:false`; `cooldownMinutes:0`; `*Source` = `override`/`rule`/`default` conforme o caso | TC-MRA-08 |
| TC-POL-5 | Fixture pré-E2 (vínculo sem override, regra sem chave) com hash gravado no teste; vínculo com `'["actorId"]'`; regra com `suppressionKeyFields` na definição | `buildSnapshot` + `snapshotHash` | Hash igual à constante pré-E2; entrada sem a propriedade `suppressionKeyFieldsOverride`; com override → array; chave da regra → `entry.suppressionKeyFields`; `OPTIONAL_BINDING_FIELDS` deepStrictEqual `['suppressionKeyFieldsOverride']` | TC-MRA-06 |
| TC-POL-6 | Três entradas, a 1ª e a 3ª casam | `matchesOf(entries, false/true, ev)` | `[e1, e3]` / `[e1]`; ordem preservada | — |
| TC-POL-7 | Regra com `suppressionKeyFields '["actorId"]'` e sem | `buildDefinition` | Com: array no snapshot; sem: propriedade ausente e `JSON.stringify` byte-igual ao pré-E2 | TC-MRA-06 |
| TC-POL-8 | `RETENTION_OWNED`/`EXEMPT` | Ler as specs | `SuppressionStates` OWNED com `key:'suppressUntil'`, `unit:'expiry'`, `bulk:true`; `CooldownStates` EXEMPT; TC-RET-1a/1d verdes com a spec sem knob | — |
| TC-POL-9 | CSN compilado | Elementos de `EffectivePolicy` × `Object.keys(effectivePolicy({}))` | `deepStrictEqual` das listas ordenadas | — |
| TC-POL-10 | Regra `['actorId']`, matriz ativa, eventos `A, B, A, B` | `classifyPending` | `Findings`: `A1 NEW`, `B1 NEW`, `A2 SUPPRESSED`, `B2 SUPPRESSED`; `SuppressionStates` 2 linhas com hashes distintos; `CooldownStates` 0 para a regra | TC-MRA-07 |
| TC-POL-11 | Regra sem chave, mesmos eventos | `classifyPending` | `A1 NEW`, os três seguintes `SUPPRESSED`; `CooldownStates` 1 linha; `SuppressionStates` 0 — as suítes TC-CLS existentes verdes | TC-MRA-06 |
| TC-POL-12 | Regra `['actorId']` com override `'[]'` no vínculo | `classifyPending` | Comportamento legado (TC-POL-11); segundo vínculo da mesma regra em outra matriz sem override → por atributos | TC-MRA-08 |
| TC-POL-13 | Mesma regra `['actorId']` em duas matrizes ativas | `classifyPending` | Duas linhas por ator (uma por matriz); achado da 2ª matriz `NEW` | — |
| TC-POL-14 | Após TC-POL-10, regra republicada com `['target']` e matriz republicada; evento `A` na janela | `classifyPending` | `NEW` (chave nova não estava armada); linhas antigas intocadas; `SuppressionStates` +1 | — |
| TC-POL-15 | 5 linhas com `suppressUntil` passado + 3 futuras (INSERT direto) | `retention.executor` duas vezes | 1ª: 5 removidas, 3 mantidas; 2ª: 0 removidas; contagem inalterada; nenhuma linha de `CooldownStates` tocada | TC-MRA-17 |
| TC-POL-16 | Linha vencida; sequência rearme→varredura e varredura→rearme (UPSERT como o classificador) | Executar as duas ordens | Nas duas, exatamente uma linha para a chave, com o `suppressUntil` do rearme; o DELETE emitido é um statement com `suppressUntil <` no predicado (CQN capturado) | TC-MRA-18 |
| TC-POL-17 | Fecho de agregados (janela reativada por replay, matriz desativada, órfão) | Re-executar TC-AGG-12/16/18 e TC-EXA-6/7/7b (`test/integration/test-aggregate-flow.js:414`, `:558`, `:442`, `:867`, `:895`, `:929`) | Verdes, sem alteração de código nesses caminhos | TC-MRA-19 |
| TC-POL-18 | `dryRunRule` com `sampleEvents` de 3 eventos (2 casam), `Events` vazio | `tx.send` | `evaluated 3`, `matched 2`, `context.kind 'sample'`, `sampleSize 3`, `sample[*].sampleIndex` e `event` nulo; 101 → 400 `dry_run_sample_invalid` (`{max}`); `'{}'` → 400; item `1` não-objeto → 400 nomeando `1` | TC-MRA-10 |
| TC-POL-19 | Definição com `suppressionKeyFields ['actorId']`, cooldown 60; amostra `A, B, A(+1 min), A(+2 h)` | `dryRunRule` | `matched 4`, `notified 3`, `suppressed 1`, `policy.suppressionKeyFieldsSource 'rule'`; com `notify:false` → `notified 0`, `suppressed 0` | — |
| TC-POL-20 | `dryRunRule` com `rule` publicada e `explain:true` sobre amostra colada | `tx.send` | `context.ruleVersion` = `currentVersionNo`; `explanations[*].sampleIndex` preenchido; nenhum nó com `value` | — |
| TC-POL-21 | Matriz publicada **inativa** com regra `['actorId']` e regra com override `'[]'`; após publicar, um override editado em rascunho; eventos semeados | `dryRunMatrix` duas vezes | `active:false`; por regra `matched/notified/suppressed` e `policy.*Source`; o override editado em rascunho **não** altera a resposta; contagens de `SuppressionStates`, `CooldownStates`, `Findings`, `AggregateStates` iguais antes/depois; as duas respostas idênticas | TC-MRA-10 |
| TC-POL-22 | Matriz `firstMatchWins` com entrada de agregação material em 1º, regra simples em 2º, dois atores; regra de agregação que cruza uma vez | `classifyPending` **e** `dryRunMatrix` sobre a mesma fixture | Por regra, `matched`, `notified`, `suppressed` iguais nos dois (a entrada material consome a vez; o disparo de agregação conta uma vez) | TC-MRA-09 |
| TC-POL-23 | Matriz dormente; matriz inexistente; escopo em outra fonte; afinidade ≠ fonte; usuário `Viewer` | `dryRunMatrix` | 409 `matrix_not_published`; 404; `inScope:false, rules:[]`; `inScope:false`; 403 | — |
| TC-POL-24 | `PATCH Rules {suppressionKeyFields:'["naoExiste"]'}`; `UpsertSimpleRule` com 11 chaves; `PATCH MatrixRules {suppressionKeyFieldsOverride:'x'}`; pack com chave inválida; valores válidos | Portas | 400 `rule_suppression_key_invalid` nomeando `naoExiste`; 400 `{max:10}`; 400; `content_pack_invalid`; gravados — `'[]'` gravado como `'[]'`, nunca `null` | — |
| TC-POL-25 | Regra com chave e vínculo com override | `copyRule`; `copyMatrix`; `publishMatrix` + `discardDraft` após apagar o override | Cópia da regra com a chave; cópia da matriz com o override; snapshot com `suppressionKeyFieldsOverride`; restore devolve o override | — |
| TC-POL-26 | Pack de fixture com `suppressionKeyFields` numa regra | `installContentPack`; `PATCH` do campo na regra de pack | Regra e `RuleVersions.definition` com a chave; `CONTENT_FIELDS` contém `'suppressionKeyFields'`; PATCH recusado como conteúdo protegido | — |

**Mutações — 12 mutações: M-POL-1..12**, cada uma revertida por hash antes da seguinte:

| # | Mutação | Caso que TEM de falhar |
|---|---|---|
| M-POL-1 | `classifier.js`: `attributeHash` sempre `''` | TC-POL-10 |
| M-POL-2 | `classifier.js`: arme sempre em `COOLDOWNS`, mesmo com hash | TC-POL-10 |
| M-POL-3 | `matrices.js`: `effectiveSuppressionKeyFields` trata `[]` do override como "herdar" | TC-POL-4, TC-POL-12 |
| M-POL-4 | `matrices.js`: `buildSnapshot` emite `suppressionKeyFieldsOverride: null` sempre | TC-POL-5 |
| M-POL-5 | `matrices.js`: `matchesOf` ignora `firstMatchWins` | TC-POL-6, TC-POL-22 |
| M-POL-6 | `retention.js`: entrada de `SuppressionStates` sem `bulk` | TC-POL-16 (statement com predicado) |
| M-POL-7 | `retention.js`: corte `expiry` em `agora − 30 dias` | TC-POL-15 |
| M-POL-8 | `service.js`: `dryRunMatrix` lê `MatrixRules` vivo em vez do snapshot publicado | TC-POL-21 |
| M-POL-9 | `service.js`: `simularSupressao` grava o arme em `SuppressionStates` | TC-POL-21 |
| M-POL-10 | `service.js`: `DRY_RUN_MAX_SAMPLE_EVENTS` não aplicado | TC-POL-18 |
| M-POL-11 | `service.js`: before `Rules` sem `validarChaveDeSupressao` | TC-POL-24 |
| M-POL-12 | `rule-definition.js`: `buildDefinition` sem `suppressionKeyFields` | TC-POL-7, TC-POL-25 |

### 5.2 Cadeia de observação — do atributo escolhido ao estado que expira

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Chave gravada e publicada | `PATCH /main/Rules(<id>) {"suppressionKeyFields":"[\"actorId\"]"}` → 200; `POST /main/publishRule` → 200; `SELECT definition FROM mav_context_RuleVersions WHERE rule_ID='<id>' ORDER BY versionNo DESC` → contém `"suppressionKeyFields":["actorId"]` | guard do before `Rules` / `buildDefinition` |
| 2 | Snapshot da matriz | `POST /main/publishMatrix` → 200; `SELECT snapshotRules FROM mav_context_MatrixVersions WHERE matrix_ID='<m>' AND version=<v>` → entrada com `suppressionKeyFields` | `frozenSuppressionKeyFields` / `pack-sync.publishMatrixVersion` |
| 3 | Dois atores, dois avisos | Dois eventos (atores distintos) ingeridos e classificados → `GET /main/Findings?$filter=rule_ID eq <id>` → 2 linhas `NEW` | `matchesOf` / decisão do classificador |
| 4 | **SQL bruto** — estado por atributos | `SELECT ATTRIBUTEHASH, SUPPRESSUNTIL FROM MAV_CONTEXT_SUPPRESSIONSTATES WHERE RULE_ID='<id>'` → 2 linhas; `SELECT count(*) FROM MAV_CONTEXT_COOLDOWNSTATES WHERE RULE_ID='<id>'` → 0 | UPSERT do arme / `resources.tgz` sem a tabela |
| 5 | Repetição do mesmo ator | Terceiro evento (ator A) → `Findings` novo com `status = SUPPRESSED` | `ledger.isSuppressed` / carga `suppressUntil > agora` |
| 6 | **SQL bruto** — expiração e varredura | Com cooldown de 1 min na regra da sonda, após a próxima execução do job `RETENTION` (log `[retention] mav.context.SuppressionStates: N linha(s)`): `SELECT count(*) FROM MAV_CONTEXT_SUPPRESSIONSTATES WHERE RULE_ID='<id>'` → 0 | ramo `expiry` do executor / spec `bulk` |
| 7 | Amostra colada | `POST /main/dryRunRule {"definition":…, "sampleEvents":"[…]"}` → 200 com `context.kind = "sample"`, `notified`, `suppressed`, `policy` | parse de `sampleEvents` / `simularSupressao` |
| 8 | Simulação da matriz sem efeito | `POST /main/dryRunMatrix {"matrix":"<m>","source":"<s>"}` → 200 com `rules[*].policy.suppressionKeyFieldsSource`; o `count(*)` do elo 4 inalterado | `loadEligibleMatrices({matrixId})` / handler |

Renderização final: esta entrega não tem tela; a E3 consome os oito elos (master §9.4: RF-RUL-07/08/11, RF-MAT-03/04/05). A entrega tem DDL, então a sonda roda **depois do deploy no DEV** (build `mbt` com a guarda do `resources.tgz`, `cds-mtx upgrade` dos assinantes) — o overlay no droplet da E1 não serve aqui. Elos 1, 2, 3, 5, 7 e 8 por HTTP com JWT do tenant (molde `scripts/probe-contrato-runtime.js`); 4 e 6 no HDI do tenant.

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | `snapshotHash` de matrizes antigas mudar por chave nova no snapshot | Republicação sem mudança real vira "mudança"; auditoria confusa | Emissão condicional (`OPTIONAL_BINDING_FIELDS`, chave da regra só quando há atributos); TC-POL-5/7 com hash pré-E2 gravado; M-POL-4 |
| R2 | Semântica do `UPSERT` com PK composta divergir entre SQLite (suíte) e HANA (produção) | Arme silencioso que não renova | O statement é o mesmo de `CooldownStates` (`classifier.js:1092`), provado em produção; elo 4 confirma no HANA |
| R3 | Corrida rearme × varredura | Aviso duplicado ou janela perdida | §3.2 com as duas ordens; `bulk` com predicado no statement; TC-POL-16; M-POL-6 |
| R4 | Simulação armar no instante do evento e o motor no da classificação | Contagem de `suppressed` diferente em backlog | Divergência declarada na doc de API e na CDS; TC-POL-22 roda com fonte em dia (mesmo `now`) |
| R5 | `String(1000)` não caber 10 chaves | Recusa do banco em vez da recusa nominal | `MAX_KEY_FIELD_LEN = 60` (10 × 64 + 2 = 642); TC-POL-3 com 10 chaves de 60 |
| R6 | `resources.tgz` sumir do build (pitfall registrado) e a tabela não chegar ao assinante | Elo 4 falha com o deploy "verde" | `scripts/check-build-resources.js` como portão; elo 4 é a prova; `cds-mtx upgrade '*'` ≈ 2,8 s/tenant |
| R7 | Âncoras de `ENVIRONMENT_PARAMS.md` deslocarem com as linhas inseridas em `service.js` e `retention.js` | `npm run lint` reprova | Etapa 7 re-mede as seis âncoras (`:56-61`) |
| R8 | `check-exports-sem-consumidor --diff HEAD` acusar export novo | `npm run lint` reprova | Cada export tem consumidor listado (§4.2, §4.3); `frozenSuppressionKeyFields` fica interna |
| R9 | `test-error-contract-sync` (TC-GC-3) acusar chave sem doc ou doc sem emissor | `npm test` reprova | As três chaves entram em `MESSAGES`, nos dois bundles e na §6 do contrato na mesma etapa |
| R10 | `matchesOf` no laço quente alterar a ordem ou a vez com `firstMatchWins` | Regressão de detecção | Semântica idêntica por construção (a linha `test` + `break`); TC-M7 existente e TC-POL-22; M-POL-5 |
| R11 | `sampleEvents` (LargeString) cair em predicado por descuido | 500 no HANA com suíte verde | O parâmetro só é lido no corpo; nenhuma consulta o recebe; `snapshotRules` continua fora de `WHERE` |
| R12 | Regra de pack com `suppressionKeyFields` cuja chave não existe no vocabulário do tenant | Install recusado | `assertValid` recusa antes de gravar, como faz com `definition` (E1); o pack de fixture da TC-POL-26 usa `actorId` |

---

## 7. Checklist

- [ ] `grep -c "suppressionKeyFields : String(1000)" db/schema.cds` → 1; `grep -c "suppressionKeyFieldsOverride : String(1000)" db/schema.cds` → 1; `grep -c "^entity SuppressionStates" db/schema.cds` → 1; `grep -c "key attributeHash : String(64)" db/schema.cds` → 1; `grep -c "a ÚNICA supressão automática" db/schema.cds` → 0
- [ ] `ls srv/lib/suppression.js` → existe; `grep -c "^function assertKeyFields" srv/lib/suppression.js` → 1; `grep -c "^function parseKeyFields" srv/lib/suppression.js` → 1; `grep -c "^function attributeHashOf" srv/lib/suppression.js` → 1; `grep -c "^class SuppressionLedger" srv/lib/suppression.js` → 1; `grep -c "require('@sap/cds')" srv/lib/suppression.js` → 0
- [ ] `grep -c "^const OPTIONAL_BINDING_FIELDS" srv/lib/matrices.js` → 1; `grep -c "^function effectiveSuppressionKeyFields" srv/lib/matrices.js` → 1; `grep -c "^function effectivePolicy" srv/lib/matrices.js` → 1; `grep -c "^function matchesOf" srv/lib/matrices.js` → 1; `grep -c "^function frozenSuppressionKeyFields" srv/lib/matrices.js` → 1
- [ ] `grep -c "suppressionKeyFields" srv/lib/rule-definition.js` → ≥ 4 (dois ramos, duas ocorrências cada)
- [ ] `grep -c "matchesOf(matrix.entries, matrix.firstMatchWins, normalized)" srv/lib/classifier.js` → 1; `grep -c "if (!entry.predicate.test(normalized)) continue;" srv/lib/classifier.js` → 0; `grep -c "UPSERT.into(SUPPRESSIONS)" srv/lib/classifier.js` → 1; `grep -c "UPSERT.into(COOLDOWNS)" srv/lib/classifier.js` → 1; `grep -c "opts.matrixId" srv/lib/classifier.js` → ≥ 1; `grep -c "cooldownUntil" srv/lib/classifier.js` → 0
- [ ] `grep -c "'mav.context.SuppressionStates'" srv/lib/retention.js` → 1; `grep -c "unit: 'expiry'" srv/lib/retention.js` → 1; `grep -c "spec.unit === 'expiry'" srv/lib/retention.js` → 1; `grep -c "spec.unit === 'expiry'" test/lib/test-retention-coverage.js` → 1; `grep -c "'mav.context.CooldownStates'" srv/lib/retention.js` → 1 (continua EXEMPT)
- [ ] `grep -c "'suppressionKeyFields'" srv/lib/content-packs.js` → 1; `grep -c "suppressionKeyFieldsOverride" srv/lib/pack-sync.js` → 1; `grep -c "suppressionKeyFields:" srv/lib/pack-sync.js` → 1 (install)
- [ ] `grep -c "rule_suppression_key_invalid" srv/lib/errors.js` → 2 (mensagem e construtor); `grep -c "matrix_not_published" srv/lib/errors.js` → 2; `grep -c "dry_run_sample_invalid" srv/lib/errors.js` → 2; `grep -c "^detail_suppression_key_" _i18n/messages.properties` → 4; `grep -c "^detail_sample_" _i18n/messages.properties` → 3; os mesmos números em `_i18n/messages_pt.properties`; `grep -c "rule_suppression_key_invalid" docs/api/00_Contrato_de_Erro.md` → 1
- [ ] `grep -c "action dryRunMatrix" srv/service.cds` → 1; `grep -c "sampleEvents : LargeString" srv/service.cds` → 1; `grep -c "suppressionKeyFields : String(1000)" srv/service.cds` → 1 (Upsert); `grep -c "^  type EffectivePolicy" srv/service.cds` → 1; `grep -c "^  type DryRunContext" srv/service.cds` → 1; `grep -c "^  type MatrixDryRunResult" srv/service.cds` → 1; `grep -c "^  type MatrixDryRunRule" srv/service.cds` → 1; `grep -c "sampleIndex" srv/service.cds` → 2
- [ ] `grep -c "this.on('dryRunMatrix'" srv/service.js` → 1; `grep -c "validarChaveDeSupressao(req" srv/service.js` → 3; `grep -c "^const DRY_RUN_MAX_SAMPLE_EVENTS" srv/service.js` → 1; `grep -c "^const DRY_RUN_SAMPLE_SIZE" srv/service.js` → 1; `grep -c "suppressionKeyFieldsOverride" srv/service.js` → ≥ 3; `grep -c "suppressionKeyFields: rule.suppressionKeyFields" srv/service.js` → 1 (copyRule); `grep -c "loadEligibleMatrices(" srv/service.js` → 1
- [ ] `grep -c "TC-POL-" test/lib/test-suppression.js` → ≥ 3; `grep -c "TC-POL-" test/lib/test-matrices.js` → ≥ 4; `grep -c "TC-POL-" test/lib/test-retention.js` → 2; `grep -c "TC-POL-" test/integration/test-suppression-classifier.js` → ≥ 5; `grep -c "TC-POL-" test/integration/test-simulacao-service.js` → ≥ 9; cada `TC-POL` que materializa um `TC-MRA` o cita
- [ ] `node test/lib/test-suppression.js`, `node test/lib/test-matrices.js`, `node test/lib/test-retention-coverage.js`, `node test/lib/test-retention.js`, `node test/integration/test-suppression-classifier.js`, `node test/integration/test-simulacao-service.js` → `nenhum falhou`, exit 0; TC-AGG-12/16/18 e TC-EXA-6/7/7b verdes; as 12 mutações M-POL-1..12 derrubam o caso nomeado e o hash de cada arquivo volta ao original
- [ ] `grep -c "dryRunMatrix" docs/api/01_Motor_de_Regras.md` → ≥ 3; `grep -c "sampleEvents" docs/api/01_Motor_de_Regras.md` → ≥ 2; `grep -c "P0 → CRITICAL" docs/api/01_Motor_de_Regras.md` → ≥ 1; `grep -c "SuppressionStates" docs/api/03_Classificacao_e_Notificacao.md` → ≥ 2; `grep -c "única supressão automática" docs/api/03_Classificacao_e_Notificacao.md` → 0; `grep -c "dryRunMatrix" docs/api/requests/01_motor_de_regras.http` → 1; `grep -c "sampleEvents" docs/api/requests/01_motor_de_regras.http` → 1; `node scripts/gen-openapi.js --check` → OK
- [ ] `npm test` sem regressão vs baseline; `npm run lint` (inclui `check-exports-sem-consumidor --diff HEAD`, `check-env-params`, `check-harness`) e `npm run lint:docs` com exit 0
- [ ] Deploy no DEV com `scripts/check-build-resources.js` verde; elos 1 a 8 da §5.2 com output real registrado no PROMPT (ou `DT-VALIDATION-RUNTIME-PENDING-<NN>` completa)

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Re-validar âncoras (§1.1), baseline de `npm test`/`npm run lint`, estado do working tree, hash pré-E2 de uma fixture de snapshot (para TC-POL-5/7) | somente leitura |
| 1 | Schema + `suppression.js`; unit TC-POL-1/2/3 | `db/schema.cds`, `srv/lib/suppression.js`, `test/lib/test-suppression.js` |
| 2 | `matrices.js`, `rule-definition.js`; TC-POL-4/5/6/7/9 | `srv/lib/matrices.js`, `srv/lib/rule-definition.js`, `test/lib/test-matrices.js`, `test/lib/test-suppression.js` |
| 3 | Retenção: spec, ramo `expiry`, comentário de `purgeEntity`, guarda; TC-POL-8/15/16 | `srv/lib/retention.js`, `test/lib/test-retention-coverage.js`, `test/lib/test-retention.js` |
| 4 | Classificador: livro das duas tabelas, `matchesOf`, arme, `opts.matrixId`; TC-POL-10..14 e TC-POL-17 (re-execução) | `srv/lib/classifier.js`, `test/integration/test-suppression-classifier.js` |
| 5 | Erros e bundles; CDS; service (portas, `sampleEvents`, `simularSupressao`, `simularAgregacao`, `eventosDaJanela`, `dryRunMatrix`, restore/copy); packs/sync; OpenAPI | `srv/lib/errors.js`, `_i18n/*`, `srv/service.cds`, `srv/service.js`, `srv/lib/content-packs.js`, `srv/lib/pack-sync.js`, `docs/api/openapi/main.v1.json` |
| 6 | Integração TC-POL-18..26; mutações M-POL-1..12 | `test/integration/test-simulacao-service.js`, `test/integration/test-suppression-classifier.js` |
| 7 | Docs: API (01, 03, 00), coleção, features, âncoras de parâmetros, ROTEIRO, pitfalls | `docs/api/*`, `docs/features/01_Regras_Versoes_Matrizes.md`, `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/ROTEIRO_IMPLEMENTACAO.md`, `docs/standards/pitfalls.md` |
| 8 | Suítes, lints, build com guarda do `resources.tgz`, deploy DEV, cadeia §5.2 | — |
| 9 | Revisão adversarial da entrega | este PLAN (findings) |
| 10 | Sincronização de registries (DT `DT-CTX-VOCABULARIO-POR-CONECTOR-01` permanece; a §27 do CONSOLIDADA ganha a parte E2), nota de fecho, arquivamento do par (o master permanece; §4.2 recebe o link de `done/`) | `docs/debt/*`, `docs/work/done/*`, `docs/work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md` |

Tamanho estimado: ~30 linhas de CDS de schema, ~120 em `suppression.js`, ~70 em `matrices.js`/`rule-definition.js`, ~50 em `classifier.js`, ~25 em `retention.js`, ~90 em `service.cds`, ~230 em `service.js`, ~25 em packs/sync/erros — ≈ 640 linhas de lógica, dentro do alvo de 300–700; ~700 linhas de teste.

---

## 9. Frontend — app UI5

Sem app UI5 nesta entrega. Os oito elos da §5.2 e a projeção `EffectivePolicy` com origem são o contrato que a E3 consome (master §9.4: RF-RUL-07, RF-RUL-08, RF-RUL-11, RF-MAT-03, RF-MAT-04, RF-MAT-05).
