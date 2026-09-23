# PLAN — Adaptadores de eventos extensíveis: descritor por origem, registros derivados e ensaio de conformidade

**TL;DR:** Cada origem de eventos (AUDITLOG, CF_EVENTS, S4_EVENTS) passa a viver num diretório próprio em `srv/connectors/adapters/<IDENTIDADE>/`, com um descritor que reúne transporte, normalização, vocabulário, prova de credencial, contrato push e informações de onboarding; uma composição única (`srv/connectors/registry.js`) deriva daí `READERS`, `MAPPERS`, `FIELD_LISTS`, `PROBES`, `PUSH_TYPES`, `CANONICAL_TABLE`, `IMPLEMENTED_CONNECTOR_TYPES` e o `available` do catálogo de tipos de sistema, rejeitando identidade duplicada e contrato contraditório; um índice gerado (`adapters/index.json`, com `--check` no build) faz pacote incompleto falhar antes do deploy. Resultado observável: os três adaptadores produzem `Events` e catálogo servido byte a byte iguais aos de hoje (golden gravado antes da realocação), e um adaptador sintético entra na bancada só com arquivos novos e é reconhecido pelos consumidores reais — ingestão, catálogo de atributos, verificação de destination, onboarding, packs, IA e dado pessoal — sem uma edição fora do seu diretório. É a entrega E4 do [master do motor agnóstico](../PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md) (§3.3 decisão B, §4.4).
**Status:** Executado *(aprovado pelo operador em 2026-09-22, após o mapeamento dos requisitos do Sentinel registrado no §1.1; os dois PROMPTs irmãos executaram no mesmo dia — [PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO.md](PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO.md) e [PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_METADADOS.md](PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_METADADOS.md), com as três portas atravessadas e a cadeia observada no DEV)*
**Dependências:** [PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md](../PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md) §3.3 (decisão B) e §4.4 (E4); [ADR-0039](../../architecture/adr/ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md) r.4 e r.5; E1 executada ([done/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md](PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md)) — E4 não depende de E2/E3 (master §8). Permanecem em vigor [ADR-0027](../../architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md) (catálogo de tipos), [ADR-0034](../../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md) (vocabulário por lista fechada) e [ADR-0023](../../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) (a destination do assinante é a fonte de verdade do tipo no pull).
**Escopo:** Service (`srv/connectors/**`, `srv/lib/{system-types,rule-attributes}.js`, `srv/service.cds` — tipo de retorno `RuleAttribute`, `srv/catalog/system-types.v1.json`) | Build (`scripts/gen-adapters-index.js`, `scripts/check-tipo-fora-do-adaptador.js`, `package.json`) | Testes | Docs (API 01/02/05, OpenAPI regenerado, `docs/architecture/adaptadores-de-eventos.md`). **Sem schema change. Sem app UI5.**
**Arquivos afetados:**
- `srv/connectors/adapters/compose.js` — NOVO: contrato do descritor, validação (V1..V7), composição pura, erro tipado `ADAPTER_COMPOSITION_INVALID`
- `srv/connectors/adapters/kit.js` — NOVO: helpers que os mappers compartilham (`instanteOu422`, `stableStringify`, `sha256`, `tryParse`, laço de campos) e as definições das chaves compartilhadas (`CAMPO_EVENT_TYPE`, `CAMPO_CATEGORY`, `CAMPO_ACTOR_ID`) — realocados de `normalize.js`
- `srv/connectors/adapters/index.json` — NOVO, GERADO: ordem, identidade, regime, `since` e hash por artefato
- `srv/connectors/registry.js` — NOVO: a instância única — lê o índice, compõe, expõe os registros derivados; loga a composição no boot
- `srv/connectors/adapters/AUDITLOG/{adapter,reader,normalize,probe}.js` — NOVOS: `auditlog.js`, o bloco AUDITLOG de `normalize.js` e a probe de `check.js` realocados sem mudar corpo + descritor
- `srv/connectors/adapters/CF_EVENTS/{adapter,reader,normalize,probe}.js` — NOVOS: idem para `cf-events.js`, bloco CF e probe CF
- `srv/connectors/adapters/S4_EVENTS/{adapter,normalize,push}.js` — NOVOS: bloco S4 de `normalize.js` e o contrato de `PUSH_TYPES` realocados + descritor
- `srv/connectors/{readers,normalize,check,push,index}.js` — viram fachadas: derivam do registry, preservam os imports que têm consumidor; o código específico de cada origem sai
- `srv/connectors/auditlog.js`, `srv/connectors/cf-events.js` — REMOVIDOS (realocados)
- `srv/lib/system-types.js` — `availability`, textos e receita das origens implementadas vêm do descritor; `assertCatalogConsistent` acusa duas sedes e promessa sem descritor
- `srv/catalog/system-types.v1.json` — v3.0.0: entrada de origem implementada reduzida a `{ "connectorType" }`; entradas `planned` intactas
- `srv/lib/rule-attributes.js` — `type` e `producers` no catálogo; divergência de metadado entre adaptadores deixa de ser "primeira vence"
- `srv/service.cds` — `RuleAttribute.type`, `RuleAttribute.producers` (tipo `RuleAttributeProducer`, novo)
- `scripts/gen-adapters-index.js` — NOVO: gerador determinístico do índice, `--check` (fonte) e `--packaged` (pacote em `gen/`)
- `scripts/check-tipo-fora-do-adaptador.js` — NOVO: identidade de adaptador em código fora do seu diretório reprova, salvo isenção declarada
- `package.json` — `build`, `gen:adapters` e `lint:guardas`
- `test/lib/test-adapters.js` — NOVO: composição, golden, índice, contrato, fachadas, boot (TC-ADP-1..6, 9, 12, 13)
- `test/lib/test-adapters-ensaio.js`, `test/_harness/adapters-ensaio-filho.js` — NOVOS: o ensaio de conformidade com adaptador sintético (TC-ADP-7)
- `test/fixtures/adapters/SYNTHETIC_BENCH/{adapter,reader,normalize,probe}.js` — NOVOS: o adaptador sintético, só na bancada
- `test/fixtures/adapters/corpus/<ID>.json`, `test/fixtures/adapters/golden/<ID>.json` — NOVOS: corpus por adaptador e saída congelada do código ATUAL
- `test/lib/{test-cf-events,test-push-port,test-rule-vocabulario,test-rule-dsl,test-source-check,test-system-types,test-normalize}.js` — imports dos símbolos por adaptador passam ao diretório do adaptador; provas de paridade continuam, agora sobre projeções
- `docs/architecture/adaptadores-de-eventos.md` — NOVO: o contrato do descritor, o layout e o caminho de uma origem nova
- `docs/api/01_Motor_de_Regras.md` (:169), `docs/api/02_Ingestao_e_Fontes.md` (§5), `docs/api/05_Autorizacao_e_Onboarding.md` (§2), `docs/api/openapi/main.v1.json` (regenerado), `docs/api/requests/01_motor_de_regras.http` — contrato de `listRuleAttributes` e regra de `availability`
- `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md` — `DT-CTX-VOCABULARIO-POR-CONECTOR-01`: contrato declarado do produtor e presença por adaptador fecham aqui; sobra o resíduo de fixtures de derivados (E5)

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | Decisão B do master §3.3: descritor por adaptador, descoberta determinística dos artefatos empacotados, índice gerado no build; pacote incompleto e identidade duplicada falham antes do deploy | `READERS`, `MAPPERS`, `FIELD_LISTS`, `PROBES`, `PUSH_TYPES`, `CANONICAL_TABLE`, `IMPLEMENTED_CONNECTOR_TYPES` e o `available` do catálogo deixam de existir como literais: são PROJEÇÕES da composição. Origem nova = diretório novo + `npm run gen:adapters` + uma entrada `{ "connectorType" }` sob um tipo de sistema (dado). |
| P2 | ADR-0039 r.4 e r.5: cada adaptador reúne transporte, normalização, derivados, descrições dos campos e informações de descoberta; o ensaio de conformidade prova a extensão sem alterar consumidores nem adaptadores existentes | O descritor é o ÚNICO lugar que nomeia a identidade. O ensaio (TC-ADP-7) executa os consumidores REAIS numa cópia de `srv/` acrescida só do adaptador sintético — teste que lê nome de arquivo não vale (master §5.1). |
| P3 | Equivalência primeiro (master §4.4 e R4): extrair AUDITLOG, CF_EVENTS e S4_EVENTS preservando valores, omissões e identidade dos eventos; correção de enriquecimento é etapa própria, com fixtures | O golden é gravado ANTES da realocação a partir do código atual. Diferença byte a byte na saída dos mappers ou no catálogo servido é defeito desta entrega, nunca "melhoria": `isSystemUser` só no AUDITLOG, `cfData` como bloco, `secData` cru, os 3 fallbacks — tudo fica. Enriquecimento é da E5, e o que ela herda do Sentinel está medido em `sentinel/srv/lib/record-preprocess.js:193-335`: por categoria, `objectTypeNorm`/`isSystemUser`/`successResolved`/`crudTypeResolved`/`secEvent.*`/`principalRef` (AUDITLOG — o CTX já tem os equivalentes), `isPrivilegedAction`/`isRoleChange`/`successResolved`/`isSystemUser` em três passos (CF — o CTX não tem nenhum; é o caso da DT), `durationMs` (CPI) e as heurísticas de conta técnica do IAS e do S/4. Nada disso entra aqui. |
| P4 | Costuras de custo único ficam (master §3.3; [PLAN_GUIDE §3.5.1](../../process/PLAN_GUIDE.md) r.3): `check.js` `defaultDeps.readWindow` — injeção que só a probe do AUDITLOG lê — e a probe do CF, que fecha sobre o próprio leitor | As duas continuam como estão, com o `require` reapontado. `defaultDeps.readWindow` passa a ser a ÚNICA menção de identidade admitida em código fora de `adapters/`, com isenção declarada `// tipo-literal-ok -- <motivo>` que a guarda nova reconhece. |
| P5 | Roadmap continua conteúdo informativo; só descritor implementado habilita origem disponível (master §4.4) | `availability: "available"` deixa de ser aceito no JSON: origem implementada = descritor no índice. A entrada do catálogo de uma origem implementada reduz-se a `{ "connectorType" }`; `name`, `captures`, `guide` e `destinationRecipe` vêm do descritor. Entrada `planned` mantém os textos no JSON. Texto em duas sedes = violação estrutural. |
| P6 | Pull e push se excluem por origem (ADR-0017, TC-OCP-3) e a fonte de verdade do tipo no pull é a destination (ADR-0023) | O descritor declara `regime: 'pull' \| 'push'`; a composição exige `reader` + `probe` no pull e `push` no push, e recusa os dois num só descritor. A "prova sem chamada" do regime push é UMA, no compositor — adaptador push não escreve probe (P12/TC-CTX-23: nenhuma requisição de saída). |
| P7 | Extensões são artefatos versionados da distribuição; eventos, usuários e credenciais não escolhem código a carregar (ADR-0039 r.4) | Nenhuma variável de ambiente, configuração de tenant ou diretório fora de `srv/connectors/adapters/` alimenta a composição. O ensaio usa uma CÓPIA de `srv/`, não um gancho no produto. |
| P8 | A ordem do catálogo servido é contrato (TC-VOC-6, TC-CFE-16: chaves antigas primeiro, na mesma ordem) | A composição ordena por `since` (data em que a origem entrou no produto) e, em empate, por identidade — reproduz AUDITLOG → S4_EVENTS → CF_EVENTS sem depender de ordem de `require` nem de nome de diretório. Alfabético mudaria o catálogo. |
| P9 | Chave compartilhada incompatível não é resolvida pela ordem dos imports (master §4.4) | `label`, `description`, `example`, `type`, `personalData` e `values` divergentes para a mesma chave entre adaptadores = contrato contraditório → composição falha nominalmente. Hoje a divergência só é acusada na suíte (TC-VOC-7) e o catálogo fica com a primeira ocorrência (`rule-attributes.js:50-54`). |
| P10 | Git é atividade do operador; PLAN/PROMPT não têm etapa de commit/branch/PR (ADR-0001, invariante 4) | O §8 só tem arquivos de código, teste e doc. |

---

## 1. Contexto

### 1.1 Estado atual

Medido em 2026-09-22, na árvore de trabalho.

**Cinco registries literais e uma união.** Leitores: `srv/connectors/readers.js:24-27` — `READERS = { AUDITLOG, CF_EVENTS }` fechando sobre `auditlog.js` (159 linhas) e `cf-events.js` (198 linhas); contrato `readWindow({destination, windowFrom, windowTo, budget, maxPages?, onPage?, timeoutMs?, logger}) → {records, pages, total, truncated}` (`readers.js:9-11`). Normalização: `srv/connectors/normalize.js` (1047 linhas) concentra os TRÊS mappers e vocabulários — `CANONICAL_TABLE` (:113, 7 chaves incl. o curinga `*`), `NORMALIZED_FIELDS` (:389, 26 campos), `mapAuditlog` (:643), `S4_FIELDS` (:717, 7), `mapS4Event` (:763), `SYNTHETIC_EVENT_TYPES` (:801, produzido pelo produto, não por origem), `CF_FIELDS` (:842, 13), `mapCfEvent` (:970), `MAPPERS` (:996), `FIELD_LISTS` (:1014), `normalize()` (:1027). Prova de credencial: `srv/connectors/check.js:111-196` — `PROBES` (AUDITLOG lê o `readWindow` injetado; S4_EVENTS é no-op declarado; CF fecha sobre `cfEventsClient`), `defaultDeps` (:266-270) e a camada 2 `d.probes[connectorType]` (:317). Push: `srv/connectors/push.js:51-63` — `PUSH_TYPES = { S4_EVENTS: { sourcePattern, maxBatch: 100 } }`; o webhook lê `PUSH_TYPES[source.connectorType]` (:219). União: `srv/connectors/index.js:41-48` — `IMPLEMENTED_CONNECTOR_TYPES = keys(READERS) ∪ keys(PUSH_TYPES)`.

**Executores já despacham por registry.** `scan.js:55-70` `defaultDeps.readers = READERS`, despacho `deps.readers[connectorType]` (:169) → `connector_not_available`; `ingest.js:86` `deps.normalize(source.connectorType, ce)`; `watchdog.js:67` só importa `stableStringify`; `classifier.js:411-416, :527` compara `connectorType` como string de dado (afinidade regra/matriz/fonte), sem conhecer adaptador. Fora de `srv/connectors/` **não há** identidade de adaptador em código executável (grep de `AUDITLOG|CF_EVENTS|S4_EVENTS` em `srv/**/*.js` excluindo comentários → só `check.js:119/157/176`, `push.js:52`, `readers.js:25-26`); em dados, `srv/catalog/system-types.v1.json` e a afinidade dos packs `srv/packs/*.json` (`"connectorType": "AUDITLOG"`, 48 ocorrências).

**Campo de vocabulário = 7 chaves de metadado.** `{ key, label{pt,en}, description{pt,en}, example, pick, personalData?, values? }` (medido sobre as três listas: nenhuma outra chave). Sem tipo, sem presença. Chaves compartilhadas entre portas: `eventType`, `category`, `actorId` (as três listas) — definidas UMA vez em `CAMPO_EVENT_TYPE`/`CAMPO_CATEGORY`/`CAMPO_ACTOR_ID` (`normalize.js:341-372`) e espalhadas com `...`.

**Catálogo de atributos.** `srv/lib/rule-attributes.js:47-56` `catalogFields()` = união ordenada de `FIELD_LISTS`, primeira ocorrência vence → 40 chaves, 13 com `personalData`; `eventTypeValues()` (:59) → 70; `categoryValues()` (:72) → 6; `listAttributes(locale)` (:90) projeta `{key, label, description, example, values, personalData}` = `type RuleAttribute` (`srv/service.cds:944-956`). Impressão digital hoje: `sha256(JSON.stringify(listAttributes('en')))` começa por `d59aa09b5a257f81`. Consumidores da união: `srv/service.js:56` (`chavesDoVocabulario`), `:3270` (`listRuleAttributes`); `srv/lib/content-packs.js:33-35` (`vocabularioAvaliavel`, gate de `assertValid` :148); IA — `srv/lib/ai/analysis-planner.js:238`, `ai/context-builder.js:42`, `ai/context-builder-scoped.js:248` (allowlists) e `ai/redactor.js:35` (`chavesPessoais`).

**Catálogo de tipos de sistema.** `srv/catalog/system-types.v1.json` (v2.3.0): 6 tipos, 10 entradas de origem — 5 `available` (AUDITLOG; CF_EVENTS sob BTP_SUBACCOUNT, IAS e CPI, **com textos e receita byte-idênticos nas três**; S4_EVENTS) e 5 `planned` (CENTRAL_AUDITLOG, IAS_AUDITLOG, IAS_CHANGELOG, CPI_AUDITLOG, CPI_MPL). Cada entrada carrega `name`, `captures`, `guide`, `destinationRecipe` (pull) e `availability` escrito à mão. `srv/lib/system-types.js`: `listTypes` (:84), `availableConnectorTypes` (:105), `knownConnectorTypes` (:116), `isAvailable` (:125), `assertCatalogConsistent(implemented)` (:141 — `available ⇒ implementado`; o inverso não é violação), `assertCatalogTranslated` (:184). Consumidores: `srv/service.js:1093/:1175/:2375` (`knownConnectorTypes` valida `Sources.connectorType`), `:3333` (`isAvailable` no picker `listSourceCandidates`, `srv/lib/destinations.js:426-469`), `srv/lib/content-packs.js:164/:209` (afinidade do pack). Shell, só leitura e shape inalterado: `apps/ctx-onboarding/webapp/controller/Wizard.controller.js:125` e `apps/ctx-sources/webapp/ext/controller/SystemsListExt.js:242` chamam `listSystemTypes`.

**Provas estruturais existentes** (continuam, agora sobre projeções — TC-ADP-14): TC-F7-12 (`test/lib/test-system-types.js:37`, catálogo × implementados), TC-F7-13a (`test-source-check.js:113`, PROBES ≡ IMPLEMENTED), TC-OCP-3 (`:133-155`, quatro registries por regime), TC-CFE-15/16 (`test-cf-events.js:417-455`, FIELD_LISTS ≡ MAPPERS; união deriva e mantém a ordem das portas antigas), TC-VOC-6/7 (`test-rule-vocabulario.js`, ordem congelada; metadado compartilhado igual em `label/description/example/personalData`), TC-OCP-1 (`test/integration/test-scan-pipeline.js:399-446`, tipo `FAKE` injetado por `deps.readers`), TC-CFE-10/12 (`test/integration/test-cf-second-reader.js`, dois leitores reais no mesmo ciclo). Corpus real: `test/fixtures/auditlog-payloads-referencia.json` — 56 casos `{ruleKey, origem, casa, raw}`, dos quais 55 normalizam (48 `audit.configuration`, 7 `audit.security-events`; 1 recusa `ingest_event_time_missing`) e produzem as 26 chaves do AUDITLOG, **todas como string**; fixtures CF e S/4 inline (`test-cf-events.js` `evento()`, `test-push-port.js:61` `CE_VALIDO`).

**Build.** `npm run build` = `cds build --production && node scripts/check-build-resources.js`; `mta.yaml:32-36` executa `npm ci && npm run build` no `before-all`; `cds build` copia `srv/` inteiro para `gen/srv/srv/` (inclusive `srv/catalog/`). Geradores com `--check` já são padrão do repositório: `scripts/gen-index.js --check` (em `lint:docs`) e `scripts/gen-openapi.js --check`. Guardas seguem `scripts/lib/guarda.js` (`criarGuarda` com `piso` função e casos `acusa`/`limpo`) e `check-autoprova` exige `selfTest()` + piso em todo script que decide por outro código. Peso medido: `require('./srv/lib/rule-attributes')` 8 ms; `require('./srv/connectors/readers')` 215 ms (`@sap/cds` + `@sap-cloud-sdk/http-client`).

**Precedente medido no Sentinel** (checkout irmão `sentinel/`, 2026-09-22). `srv/lib/connectors/connector-registry.js` é um mapa literal de cinco conectores (`AUDITLOG`, `CPI`, `IAS_CHANGELOG`, `CF_EVENTS`, `S4_PRIVATE`) com `getConnector(type)` que assume `'AUDITLOG'` quando o tipo falta — o default silencioso que o CTX recusa com `ingest_unknown_connector` — e `VALID_CONNECTOR_TYPES` derivado do mapa, consumido por dois services (`org-service.js:686`, `internal-service.js:519`): o embrião do `knownConnectorTypes()`. A normalização já é responsabilidade de cada conector (RA-01: `normalizeCpiRecord`, `normalizeIasRecord`, `normalizeCfEvent`, `normalizeS4Record`), mas os derivados e as categorias são centrais em três arquivos — `record-preprocess.js:193-335` (um bloco `if (category === …)` por origem), `audit-rules.js` e `category-buckets.js` (aba do Excel por categoria; o próprio comentário diz "adicionar novo conector: 1 entrada na lista") — o custo recorrente da opção A, em palavras. O catálogo de campos da autoria é estático no app (`sentinel-shell/apps/admin_rules/webapp/model/ruleDefinitionMeta.json`: 78 campos, 66 `payload` + 12 `derived`, sem tipo; 11 perfis por origem e, no AUDITLOG, por categoria — `auditlog-management` 14 campos para `audit.configuration`, `auditlog-security` 11 para `audit.security-events`, 6 em comum; `cf-events` 19, `cpi` 30, `ias-changelog` 16). Os cinco transportes cabem numa interface só (`fetchRecordsPaged({…, maxPages, onPage})`, despachada por `destination-client.js:12`) apesar de cinco paginações distintas: cursor `handle=`, `pagination.next.href`, `$top/$skip` (OData V2), "página incompleta = última" (IAS) e `@odata.nextLink` (OData V4). O exportador do CTX, ao contrário do de lá, não conhece categoria: uma aba e cabeçalhos fixos (`srv/lib/extract/excel.js:38`) — não há consumidor a derivar ali.

### 1.2 Problema

Uma origem nova edita hoje cinco lugares centrais (`readers.js`, três blocos de `normalize.js`, `check.js`, `push.js`) e escreve `available` à mão no JSON do catálogo; a completude depende de quatro provas de paridade que só conferem nomes (TC-F7-12/13a, TC-OCP-3, TC-CFE-15) — custo recorrente que as frentes F4b (S/4) e F4d (CF) já pagaram duas vezes e que as 5 origens `planned` pagariam de novo. O metadado de campo não declara tipo nem presença: o inventário da E1 deixou "presença por adaptador" para esta entrega ([inventario-capacidades.md](../anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/inventario-capacidades.md) :80 e :101) e a [DT-CTX-VOCABULARIO-POR-CONECTOR-01](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md) pede "contrato declarado do produtor". Chave compartilhada com metadado divergente é resolvida pela ordem de import (`rule-attributes.js:50-54`), com a suíte como única defesa. `normalize.js` mistura três origens e o vocabulário sintético do produto em 1047 linhas. Por que agora: E3 (autoria) e E5 (catálogo compartilhado) consomem `listRuleAttributes` com presença por adaptador (master §9.4, RF-RUL-05 e :396), e E5 depende de E4 (master §8).

### 1.3 Objetivo (verificável)

- `ls srv/connectors/adapters/` → `AUDITLOG  CF_EVENTS  S4_EVENTS  compose.js  index.json  kit.js`; `node scripts/gen-adapters-index.js --check` → exit 0.
- `node -e "console.log(require('./srv/connectors/registry').identities.join(','))"` → `AUDITLOG,S4_EVENTS,CF_EVENTS`.
- TC-ADP-2: para cada registro de `test/fixtures/adapters/corpus/<ID>.json`, `normalize(ID, raw)` é byte a byte igual ao golden gravado do código atual — inclusive as recusas tipadas.
- `sha256(JSON.stringify(listAttributes('en')))` projetado às 6 chaves antigas continua começando por `d59aa09b5a257f81`; `listTypes('pt')` e `listTypes('en')` produzem o JSON gravado antes da mudança do catálogo.
- `node scripts/check-tipo-fora-do-adaptador.js` → exit 0 com `1 isenção declarada` (`check.js`, `defaultDeps.readWindow`).
- `node test/lib/test-adapters-ensaio.js` → `SYNTHETIC_BENCH` reconhecido por 9 consumidores reais executados da cópia; `grep -rl SYNTHETIC_BENCH srv/ scripts/` → vazio.
- Diretório de adaptador sem entrada no índice, entrada sem diretório, artefato alterado sem regravar, identidade duplicada ou descritor incompleto → `npm run build` sai ≠ 0 **antes** de `cds build`, nomeando o diretório.
- `GET /main/listRuleAttributes()` → toda entrada com `type` e `producers[{connectorType, presence}]`; `eventType`, `category` e `actorId` com 3 produtores.
- `GET /main/listSystemTypes()` → mesmo JSON de antes (shape e conteúdo), com `availability` derivada do índice.

---

## 2. Modelo de dados

**Sem schema change.** `Sources.connectorType` (`db/schema.cds:201`), `Rules.connectorType` (:264), `RuleMatrices.connectorType` (:346) e `Events` (:484) são lidas como hoje. A única mudança de contrato é ADITIVA e em tipo de retorno de function (nenhuma tabela): `type RuleAttribute` (`srv/service.cds:944`) ganha `type : String(20)` e `producers : many RuleAttributeProducer`.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Sources`, `Events`, `Rules`, `RuleMatrices` | **Existentes**, inalteradas | `db/schema.cds:176`, `:484`, `:241`, `:306` |
| `type RuleAttribute` | **Existente** — aditivo: `type`, `producers` | `srv/service.cds:944` |
| `type RuleAttributeProducer { connectorType, presence }` | **NOVA (criada neste PLAN)** | `srv/service.cds`, ao lado de `RuleAttribute` |
| `type SystemTypeEntry`, `type SystemTypeSource`, `type SourceCandidate` | **Existentes**, inalterados | `srv/service.cds:932`, `:963`, `:899` |
| `READERS`, `MAPPERS`, `FIELD_LISTS`, `PROBES`, `PUSH_TYPES`, `IMPLEMENTED_CONNECTOR_TYPES`, `CANONICAL_TABLE` | **Existentes** → projeções do registry (mesmos nomes, mesmos módulos) | `readers.js:24`, `normalize.js:996/:1014/:113`, `check.js:111`, `push.js:51`, `index.js:44` |
| `compose`, `AdapterCompositionError`, `CONTRACT_VERSION` | **NOVOS (criados neste PLAN)** | `srv/connectors/adapters/compose.js` |
| `srv/connectors/registry.js` (`identities`, `adapters`, `READERS`, `PUSH_TYPES`, `PROBES`, `MAPPERS`, `FIELD_LISTS`, `CANONICAL_TABLE`, `ONBOARDING`, `producersOf`) | **NOVO** | `srv/connectors/registry.js` |
| `srv/connectors/adapters/index.json` | **NOVO (gerado)** | `scripts/gen-adapters-index.js` |
| `srv/connectors/adapters/{AUDITLOG,CF_EVENTS,S4_EVENTS}/adapter.js` | **NOVOS** (descritor + código realocado) | diretórios novos |
| `srv/connectors/adapters/kit.js` | **NOVO** (helpers realocados de `normalize.js:56-61, :192-205, :341-370`) | — |
| `srv/connectors/auditlog.js`, `srv/connectors/cf-events.js` | **Existentes → REMOVIDOS** (realocados para `adapters/*/reader.js`) | `auditlog.js:1`, `cf-events.js:1` |
| `scripts/gen-adapters-index.js`, `scripts/check-tipo-fora-do-adaptador.js` | **NOVOS** | — |
| `test/lib/test-adapters.js`, `test/lib/test-adapters-ensaio.js`, `test/_harness/adapters-ensaio-filho.js`, `test/fixtures/adapters/**` | **NOVOS** | — |
| `docs/architecture/adaptadores-de-eventos.md` | **NOVO** | — |

---

## 3. Arquitetura — decisões

### 3.1 Decisão central — a composição é a única sede; os registries são projeções

O master §3.3 já escolheu B (extensão coesa e registros derivados) contra A (registros manuais). O que este PLAN decide, e que muda tudo se estiver errado, é **como a composição descobre os adaptadores e onde ela falha**:

| Critério | **B2 — índice gerado no repositório + `--check` no build e no lint (escolhida)** | B1 — varredura do diretório em tempo de carga | B3 — lista de descritores num `index.js` escrito à mão |
|---|---|---|---|
| Ordem | `since` + identidade, materializada no índice e revisável no diff | ordem do filesystem (alfabética) — mudaria o catálogo servido (P8) | ordem do array, editada a cada origem |
| Falha antes do deploy | `--check` em `build` (antes do `cds build`) e em `lint:guardas`: diretório sem entrada, entrada sem diretório, hash divergente, descritor inválido | só no boot do processo — o deploy já aconteceu | só no boot |
| Prova pelo artefato empacotado (R8 do master) | `--packaged` recompõe de `gen/srv/srv/connectors/adapters` e compara identidades e hashes com o índice | não há o que comparar | não há |
| Custo recorrente por origem | zero edição central — `npm run gen:adapters` regrava o índice | zero | uma linha na lista literal que a decisão B proíbe |
| Precedente no repositório | `gen-index.js --check`, `gen-openapi.js --check` | — | o `readers.js` de hoje |

**B3 rejeitada:** é o registro manual (A do master) com outro nome. **B1 rejeitada:** não dá a ordem contratual nem a falha antes do deploy — um adaptador copiado pela metade só falharia no boot do tenant. **B2 escolhida:** o índice é artefato versionado (P7), o gerador é determinístico (sem timestamp, hashes ordenados) e o runtime só carrega o que o índice lista — o que exige `gen:adapters` também no `cds watch` local (R10), como já se exige `gen:index` para a documentação. Invariante que a protege: `gen-adapters-index.js --check` no `build` e no `lint:guardas`, e `registry.js` recusa no boot índice cuja entrada aponte descritor de outra identidade (TC-ADP-13).

#### 3.1.1 Custo único × custo recorrente (PLAN_GUIDE §3.5.1)

| Costura | Recorrência | Decisão |
|---|---|---|
| Os cinco registries + a união (`readers.js`, `normalize.js`, `check.js`, `push.js`, `index.js`) | **Certa** — toda origem edita 4 ou 5 deles; medida nas frentes F4b e F4d; 5 origens `planned` no catálogo | Viram projeções da composição — custo único pago aqui; check executável = composição (V1..V7), índice `--check`, TC-ADP-1/9 |
| `availability` + textos + receita no `system-types.v1.json` | **Certa** — toda origem escreve `available` e a receita à mão; conferência só na suíte (TC-F7-12) | Derivados do descritor (P5); check = `assertCatalogConsistent` acusando duas sedes e promessa sem descritor (TC-ADP-10) |
| União do catálogo "primeira vence" (`rule-attributes.js:50-54`) | **Certa** — toda chave compartilhada nova | A composição rejeita divergência (P9); check = TC-ADP-5/11 |
| Identidade literal num consumidor | Provável e silenciosa — a próxima "correção rápida" no service ou na IA | Guarda `check-tipo-fora-do-adaptador` (TC-ADP-8) — é o check que o ensaio sozinho não dá: o ensaio prova que o sintético entra, a guarda prova que ninguém especializa um existente |
| `check.js` `defaultDeps.readWindow` | **Nenhuma** — probe nova não a edita | Fica (P4), com isenção declarada |
| Probe do CF fechando sobre o próprio leitor | **Nenhuma** | Fica (P4); vira o padrão natural de toda probe pull nova — a do AUDITLOG mantém a injeção |
| `classifier.js` afinidade por string `connectorType` | **Nenhuma** — compara dados persistidos, não conhece adaptadores | Fora do escopo |
| `scan.js`, `ingest.js`, `watchdog.js` | **Nenhuma** — já despacham por `deps.readers`/`normalize` | Intocados; as fachadas preservam `READERS` e `normalize` |
| Realocação dos clientes `auditlog.js`/`cf-events.js` | Nenhuma por si — é o custo único da coesão (r.4) | Realocados sem mudar corpo; `test-cf-events.js` continua dublando o transporte por `_setHttp`, agora do `adapters/CF_EVENTS/reader.js` |

### 3.2 O contrato do descritor (`adapter.js`) e o que a composição rejeita

```js
// srv/connectors/adapters/AUDITLOG/adapter.js — o ÚNICO arquivo do produto que nomeia a identidade
'use strict';
module.exports = Object.freeze({
  identity: 'AUDITLOG',              // = connectorType = nome do diretório; única na composição
  contract: 1,                       // versão do contrato de adaptador que este descritor cumpre
  since: '2026-08-08',               // entrada no produto — ordena a composição (P8); nunca muda
  regime: 'pull',                    // 'pull' | 'push' — excludentes (P6)
  reader: require('./reader'),       // pull: { readWindow } — o contrato de readers.js:9-11
  probe: require('./probe'),         // pull: async ({ destination, timeoutMs, now, logger, readWindow })
  push: null,                        // push: { sourcePattern: RegExp, maxBatch: number }
  normalize: require('./normalize'), // { map(raw) → linha de Events, fields: Campo[], categories: {...} }
  onboarding: {                      // o que hoje está em system-types.v1.json na entrada da origem
    name: { pt: 'Audit Log API', en: 'Audit Log API' },
    captures: { pt: '…', en: '…' },
    guide: 'https://help.sap.com/docs/btp/…',
    destinationRecipe: { Type: 'HTTP', Authentication: 'OAuth2ClientCredentials', URL: { pt, en }, 'MAV.connectorType': 'AUDITLOG', _hint: { pt, en } },
  },
});
```

`Campo` = as 7 chaves de hoje (`key`, `label`, `description`, `example`, `pick`, `personalData?`, `values?`) + **`type`** ∈ `{ text, identifier, boolean, json, timestamp, number }` (tipo SEMÂNTICO do valor que o mapper emite — hoje todos viajam como string; `boolean` só admite `'true'|'false'`, `json` tem de parsear, `timestamp` tem de dar `Date` válida, `number` tem de ser numérico; TC-ADP-11 confere contra o golden) + **`presence`** ∈ `{ always, conditional }` (`always` = o mapper emite a chave em TODO registro do adaptador; TC-ADP-11 confere 100% no corpus) — e, quando a condição é a categoria do registro, **`when: { category: [...] }`** declara para quais categorias o mapper chega a emitir a chave (TC-ADP-11 confere: ausente em 100% dos registros das demais categorias e presente em ≥ 1 registro de cada categoria declarada — dentro delas a presença continua condicional ao conteúdo do registro). É a divisão que os perfis por categoria do Sentinel (`auditlog-management` × `auditlog-security`) mantinham à mão numa lista estática: aqui ela é derivada da declaração do adaptador e conferida contra o corpus. `categories` = as fatias do `CANONICAL_TABLE` que a origem possui (`'audit.configuration': { derive, types, fallback }`, …; o curinga `'*'` é do AUDITLOG).

O contrato do leitor (`readWindow`) é o de `readers.js:9-11`, sem alteração. Os cinco transportes do Sentinel — cursor `handle=`, `pagination.next.href`, `$top/$skip`, "página incompleta = última" e `@odata.nextLink` — cabem atrás dele porque paginação, autenticação e orçamento são internos ao leitor, e o contrato só fixa a janela na entrada e os registros na saída (com `onPage` para streaming). O que a assinatura do Sentinel carrega além disso (`category` como filtro da consulta, `path`, `headers`, `initialQueryExtra`, `jwt/req/iss`) fica fora do contrato 1: a destination é resolvida fora (ADR-0023) e a leitura é da janela inteira. Capacidade nova é extensão explícita do contrato (ADR-0039 r.5), nunca condicional por nome de origem.

`compose(descriptors)` é pura e devolve `{ identities, adapters, READERS, PUSH_TYPES, PROBES, MAPPERS, FIELD_LISTS, CANONICAL_TABLE, ONBOARDING, producersOf }`; qualquer violação lança `AdapterCompositionError` (`code: 'ADAPTER_COMPOSITION_INVALID'`, `violations: string[]` com **todas** de uma vez, cada uma nomeando identidade e propriedade — o padrão de `assertCatalogConsistent`):

| # | Violação | Regra |
|---|---|---|
| V1 | identidade | `^[A-Z][A-Z0-9_]{1,29}$`, igual ao nome do diretório (o índice carrega os dois), única na composição |
| V2 | regime | `pull` exige `reader.readWindow` função e `probe` função e proíbe `push`; `push` exige `push.sourcePattern` RegExp e `push.maxBatch` inteiro > 0 e proíbe `reader` e `probe` |
| V3 | normalize | `map` função; `fields` array não vazio; cada campo com `key` string sem ponto, `pick` função, `label`/`description` `{pt,en}` (via `translationViolations` de `i18n-content.js`), `type` e `presence` nos vocabulários fechados |
| V4 | categorias | chave de categoria com UM dono na composição (inclusive `'*'`); `types` array de strings; `fallback` string |
| V5 | chave compartilhada | `label`, `description`, `example`, `type`, `personalData` e `values` iguais (`JSON.stringify`) em todos os adaptadores que a declaram (P9) |
| V6 | onboarding | `name` e `captures` `{pt,en}`; `guide` URL `https://`; `destinationRecipe` obrigatória no pull com `'MAV.connectorType' === identity` e `_hint`/`URL` `{pt,en}`, e obrigatoriamente `null` no push (o que `test-system-types.js:90-113` cobra hoje) |
| V7 | versão | `contract === CONTRACT_VERSION (1)` e `since` data ISO — contrato desconhecido é extensão explícita, nunca condicional por nome (ADR-0039 r.5) |

Registros derivados, na ordem da composição: `identities = [AUDITLOG, S4_EVENTS, CF_EVENTS]`; `READERS` só pull (`AUDITLOG, CF_EVENTS`); `PUSH_TYPES` só push (`S4_EVENTS`); `PROBES` para TODOS — pull recebe a probe do descritor, push recebe `PROBE_PUSH_SEM_CHAMADA`, o no-op ÚNICO do compositor (com a justificativa que hoje está em `check.js:148-156`); `MAPPERS`/`FIELD_LISTS` para todos; `CANONICAL_TABLE` = concatenação das fatias na ordem da composição (reproduz a ordem de hoje: 5 do AUDITLOG, `push.cloudevent`, `cf.audit`); `ONBOARDING[identity]`; `producersOf(key) → [{ connectorType, presence }]`. Consequência medida: `IMPLEMENTED_CONNECTOR_TYPES` passa de `[AUDITLOG, CF_EVENTS, S4_EVENTS]` para a ordem de `since` — todos os consumidores ordenam (`.sort()`) ou usam `Set` (R5).

### 3.3 Onboarding derivado — catálogo v3.0.0

```json
// ANTES (v2.3.0) — BTP_SUBACCOUNT.sources[0]
{ "connectorType": "AUDITLOG", "availability": "available", "name": {…}, "captures": {…}, "guide": "…", "destinationRecipe": {…} }
// DEPOIS (v3.0.0) — origem implementada: só a OFERTA (que tipo de sistema oferece qual origem)
{ "connectorType": "AUDITLOG" }
// entrada planned — INALTERADA (roadmap é conteúdo informativo, P5)
{ "connectorType": "IAS_AUDITLOG", "availability": "planned", "name": {…}, "captures": {…}, "guide": "…" }
```

`listTypes(locale)`: para cada entrada, se `ONBOARDING[connectorType]` existe → `availability: 'available'` e textos/receita do descritor, localizados como hoje (`localizeRecipe`); senão a entrada tem de declarar `availability: 'planned'` e trazer os próprios textos. Como as três entradas de CF_EVENTS são byte-idênticas hoje, o descritor é a sede natural — o `listTypes` devolve o MESMO JSON (TC-ADP-3). `availableConnectorTypes()` = identidades do índice citadas pelo catálogo, na ordem do catálogo (semântica de hoje preservada: implementado e não ofertado não é "available", e "conector pode existir antes de o catálogo anunciá-lo" continua não sendo violação). `knownConnectorTypes()` = as entradas citadas, na ordem do catálogo (inalterada — aparece em mensagens `fieldInvalidValue`). `assertCatalogConsistent(implemented)` mantém a assinatura (array de identidades; `[]` continua acusando — vacuidade de `test-system-types.js:57`) e passa a devolver: **V-C1** entrada implementada que carrega `availability` ou qualquer texto → "duas sedes"; **V-C2** entrada sem descritor e sem `availability: 'planned'` → "promessa sem conector"; **V-C3** `availability` fora de `{planned}` (o valor `available` deixa de existir no JSON). `assertCatalogTranslated()` continua cobrindo as entradas `planned`; os textos dos descritores são cobertos por V6.

### 3.4 Metadados servidos: `type`, `presence`, `producers`

`listAttributes(locale)` passa a projetar `{ key, label, description, example, values, personalData, type, producers: [{ connectorType, presence, categories }] }` — `producers` na ordem da composição, um por adaptador que declara a chave (3 para `eventType`/`category`/`actorId`, 1 para as demais); `categories` é a lista do `when.category` do campo naquele adaptador, vazia quando a presença não depende de categoria. É o que permite ao picker filtrar por origem e, dentro do AUDITLOG, por categoria — os dois eixos dos perfis do Sentinel — sem lista estática no app. O compilador e o avaliador **não** leem nada disto (ADR-0039 r.1); o consumidor é o contrato `listRuleAttributes` (doc de API 01, OpenAPI e coleção de requests desta entrega) e, na tela, o picker do `ctx-rules` especificado na E3 (RF-RUL-05) — como `personalData` na E1, o metadado deixa de ser interno quando o contrato o publica. Chave compartilhada continua entrando UMA vez no catálogo, mas agora porque a composição já provou que as declarações são iguais (V5), não porque a primeira venceu.

### 3.5 O ensaio de conformidade (TC-ADP-7) — consumidores reais, numa cópia, só com arquivos novos

O master §3.3 fixa a prova: "adição em diretório temporário com execução dos consumidores". Desenho:

```
test/lib/test-adapters-ensaio.js
 1. tmp = mkdtemp(os.tmpdir()/mav-adapters-ensaio-)
 2. cpSync(ROOT/srv → tmp/srv, recursive)                       // cópia byte a byte do produto
 3. cpSync(test/fixtures/adapters/SYNTHETIC_BENCH → tmp/srv/connectors/adapters/SYNTHETIC_BENCH)   // SÓ arquivos novos
 4. gerarIndice(tmp/srv/connectors/adapters)                     // a MESMA função exportada por gen-adapters-index.js
 5. na CÓPIA do catálogo, { "connectorType": "SYNTHETIC_BENCH" } sob OTHER  // oferta = dado, não código
 6. spawnSync(node, [test/_harness/adapters-ensaio-filho.js, tmp], { cwd: ROOT, env: { ...env, NODE_PATH: ROOT/node_modules } })
 7. o filho require()s os consumidores DA CÓPIA e imprime JSON com as evidências
 8. asserções; hashes: todo arquivo de tmp/srv (exceto o diretório sintético, o índice regravado e o catálogo acrescido) === o original em ROOT/srv
 9. grep de 'SYNTHETIC_BENCH' em ROOT/srv e ROOT/scripts → nenhum arquivo
10. rmSync(tmp) em finally; em falha, o caminho de tmp é impresso
```

Evidências que o filho colhe, nesta ordem, cada uma de um consumidor real da cópia: (1) `registry.identities` termina em `SYNTHETIC_BENCH` (`since` posterior); `IMPLEMENTED_CONNECTOR_TYPES` o inclui; (2) `normalize('SYNTHETIC_BENCH', raw)` devolve a linha de `Events` com `normalized` restrito a `fields` e `payloadHash` estável; (3) `rule-attributes.listAttributes('en')` traz `synthField` com `producers = [{ SYNTHETIC_BENCH, always }]` e `eventType` com 4 produtores; (4) `ai/redactor.chavesPessoais()` inclui `synthEmail` e `redact({ event: { attributes: { synthEmail: 'a@b' } } }, { tenant: 't' })` a mascara; (5) `ai/analysis-planner.atributosDoCatalogo()` inclui `synthField` e `validateSpec` aceita filtro por ela; (6) `content-packs.assertValid` aceita um pack com regra por `synthField` — e o MESMO pack é recusado (`invalidPack`) pelo `content-packs` do produto, na suíte, o que torna a evidência discriminante; (7) `system-types.listTypes('en')` mostra `SYNTHETIC_BENCH` sob `OTHER` como `available` com os textos do descritor; `isAvailable('SYNTHETIC_BENCH') === true`; `knownConnectorTypes()` o inclui; (8) `check.checkSourceDestination('d', { subdomain: 'x', deps: { resolve: async () => ({ connectorType: 'SYNTHETIC_BENCH', destination: {} }) } })` → `{ ok: true, stage: 'CREDENTIAL' }` — a probe sintética respondeu; (9) `scan.defaultDeps.readers.SYNTHETIC_BENCH.readWindow` é a função do adaptador (regime pull) e `push.PUSH_TYPES` não o contém. Exportação, replay e arquivo consomem linhas de `Events`, não registries — `srv/connectors/archive.js` e `srv/lib/extract/exporter.js` não citam `connectorType` (0 hits cada, medido) e `classifier.js` só o compara como dado (§1.1): é a evidência de que não há enumeração a esquecer ali, e entra no checklist.

A comparação de hashes do passo 8 discrimina porque a cópia é o que EXECUTOU: prova que os consumidores rodados são os do produto e que o ensaio não os remendou. A comparação "antes/depois da ETAPA" que o master §7 pede fica no PROMPT, com os hashes gravados como literais na ETAPA 0 — hash lido pela própria execução e comparado consigo mesmo não prova nada.

### 3.6 Tabela de corrida

Não se aplica: a composição roda uma vez, no `require` do processo, e o índice é lido no build; nenhum estado persistido ganha um segundo escritor e nenhum caminho novo alcança linhas de caminho existente em concorrência.

### 3.7 Diagrama (ASCII)

```
srv/connectors/adapters/
├── index.json   ← GERADO (gen-adapters-index.js): [{dir, identity, regime, since, files:{nome: sha256}}] na ordem de since
├── compose.js   ← contrato (V1..V7) + composição pura → { identities, READERS, PUSH_TYPES, PROBES, MAPPERS, FIELD_LISTS, CANONICAL_TABLE, ONBOARDING, producersOf }
├── kit.js       ← instanteOu422 · stableStringify · sha256 · tryParse · lacoDeCampos · CAMPO_EVENT_TYPE/CATEGORY/ACTOR_ID
├── AUDITLOG/    adapter.js · reader.js (ex-auditlog.js) · normalize.js (NORMALIZED_FIELDS, categorias audit.* e '*', mapAuditlog) · probe.js
├── S4_EVENTS/   adapter.js · normalize.js (S4_FIELDS, push.cloudevent, mapS4Event, deriveS4EventType) · push.js (sourcePattern, maxBatch)
└── CF_EVENTS/   adapter.js · reader.js (ex-cf-events.js, _setHttp) · normalize.js (CF_FIELDS, cf.audit, mapCfEvent, deriveCfEventType) · probe.js

srv/connectors/registry.js ← lê index.json → require(<dir>/adapter.js) na ordem → compose() → loga '[adapters] composição: …'
        │ (boot falha com ADAPTER_COMPOSITION_INVALID; identidade do descritor ≠ índice também falha)
        │ projeções — fachadas com os imports que têm consumidor
        ├─ readers.js   → { READERS }
        ├─ normalize.js → { normalize, MAPPERS, FIELD_LISTS, CANONICAL_TABLE, SYNTHETIC_EVENT_TYPES, stableStringify }
        ├─ check.js     → { PROBES, checkSourceDestination, defaultDeps }   defaultDeps.readWindow: custo único (P4)
        ├─ push.js      → { PUSH_TYPES, generatePushCredential, WEBHOOK_PATH, … }
        └─ index.js     → { IMPLEMENTED_CONNECTOR_TYPES, registerAll }
consumidores inalterados: scan.js · ingest.js · watchdog.js · service.js · classifier.js
consumidores que passam a derivar: rule-attributes.js (→ ai/*, content-packs, service) · system-types.js (ONBOARDING)

npm run build: gen-adapters-index --check → cds build --production → check-build-resources → gen-adapters-index --packaged
                (fonte ≡ índice)                                                              (gen/srv/srv/connectors/adapters ≡ índice)
```

---

## 4. Implementação

Dois PROMPTs irmãos, derivados um por vez (precedente: E3): **COMPOSICAO** (§4.1–4.7, §4.10 — equivalência byte a byte, zero mudança de contrato) e **METADADOS** (§4.8–4.9, §4.11 — contrato aditivo). O 1º fecha com a API, o catálogo servido e o arquivo do catálogo idênticos aos de hoje; o 2º acrescenta `type`/`presence`/`producers` e o catálogo v3.

### 4.1 `srv/connectors/adapters/kit.js` — helpers e chaves compartilhadas (realocação)

```js
// ANTES (normalize.js:56-61, :192-205, :341-370) — helpers e CAMPO_* dentro do módulo dos três mappers
function instanteOu422(valor, connectorType) { … }
function stableStringify(value) { … }
const CAMPO_EVENT_TYPE = { key: 'eventType', label: {…}, description: {…}, example: 'rolecollection.created' };
// DEPOIS — kit.js: os MESMOS corpos, exportados; ganham `type` e `presence` no 2º PROMPT
const CAMPO_EVENT_TYPE = { key: 'eventType', …, /* METADADOS: */ type: 'identifier', presence: 'always' };
/** Laço que todo mapper faz: itera a lista fechada; `undefined` não entra, `null` permanece (ADR-0034). */
function lacoDeCampos(fields, ctx) { const out = {}; for (const f of fields) { const v = f.pick(ctx); if (v !== undefined) out[f.key] = v; } return out; }
module.exports = { instanteOu422, stableStringify, sha256, tryParse, lacoDeCampos, CAMPO_EVENT_TYPE, CAMPO_CATEGORY, CAMPO_ACTOR_ID };
```

`lacoDeCampos` substitui os três laços idênticos (`normalize.js:658-661`, `:771-774`, `:977-980`) — mesma semântica, provada pelo golden.

### 4.2 Diretórios dos adaptadores — realocação sem mudar corpo

| Destino | Origem (linhas de hoje) | O que muda além do caminho |
|---|---|---|
| `AUDITLOG/reader.js` | `srv/connectors/auditlog.js` inteiro | `require('../lib/destinations')` → `require('../../../lib/destinations')`; exporta `{ readWindow }` |
| `AUDITLOG/normalize.js` | `normalize.js:69-187` (`CRUD_OPS`, `CONFIG_OBJECT_SLUGS`, `SECURITY_EVENT_MAP` e, do `CANONICAL_TABLE` :113-187, as 5 entradas `audit.*` e `'*'`), `:219-329` (`SYSTEM_USER_LITERALS`, `isSystemUser`, `normalizeObjType`, `detalheDoObjeto`, `deriveConfiguration`, `deriveSecurityEvent`), `:389-636` (`NORMALIZED_FIELDS`), `:643-671` (`mapAuditlog`) | exporta `{ map: mapAuditlog, fields: NORMALIZED_FIELDS, categories }`; referências a `CANONICAL_TABLE[...]` dentro do mapper apontam para `categories` local |
| `AUDITLOG/probe.js` | `check.js:112-147` (a probe, com o comentário) | `module.exports = async ({ destination, timeoutMs, now, logger, readWindow }) => {…}` — continua lendo o `readWindow` injetado (P4). `SOURCE_CHECK_WINDOW_MINUTES` (`check.js:74`) e `oneCallBudget` (`:93-104`) vão para `kit.js` como `janelaDeProva(now)` e `orcamentoDeUmaChamada()`, importados pela probe e por `check.js` — a probe não requer `check.js`, que já requer o registry (ciclo) |
| `S4_EVENTS/normalize.js` | `normalize.js:682-698` (`S4_OPS`, `S4_FALLBACK`, `deriveS4EventType`), `:717-761` (`S4_FIELDS`), `:763-787` (`mapS4Event`), a entrada `push.cloudevent` do `CANONICAL_TABLE` | exporta `{ map, fields, categories, deriveS4EventType, S4_FALLBACK }` (os dois últimos: consumidor `test-push-port.js:48`) |
| `S4_EVENTS/push.js` | `push.js:51-63` (`sourcePattern`, `maxBatch`, com os comentários) | exporta `{ sourcePattern, maxBatch }` |
| `CF_EVENTS/reader.js` | `srv/connectors/cf-events.js` inteiro | idem AUDITLOG; mantém `_setHttp` (consumidor: `test-cf-events.js`) |
| `CF_EVENTS/normalize.js` | `normalize.js:803-823` (o cabeçalho da porta, `CF_FALLBACK`, `deriveCfEventType`), `:842-962` (`CF_FIELDS`), `:970-992` (`mapCfEvent`), a entrada `cf.audit` | exporta `{ map, fields, categories, deriveCfEventType, CF_FALLBACK }` |
| `CF_EVENTS/probe.js` | `check.js:159-195` | fecha sobre `require('./reader')` (P4) |
| `*/adapter.js` | — | o descritor do §3.2, um por diretório; `since`: AUDITLOG `2026-08-08`, S4_EVENTS `2026-08-19`, CF_EVENTS `2026-09-02` (datas em que cada origem entrou na árvore; o PROMPT as confirma no histórico do repositório) |

`SYNTHETIC_EVENT_TYPES` (`normalize.js:801`) **não** é de adaptador: fica na fachada `normalize.js`, com o comentário que explica ser produção do próprio produto (`watchdog.js:84`).

### 4.3 `srv/connectors/adapters/compose.js`

```js
'use strict';
const { translationViolations } = require('../../lib/i18n-content');
const CONTRACT_VERSION = 1;
const TIPOS = Object.freeze(['text', 'identifier', 'boolean', 'json', 'timestamp', 'number']);
const PRESENCAS = Object.freeze(['always', 'conditional']);
const RE_IDENTITY = /^[A-Z][A-Z0-9_]{1,29}$/;

class AdapterCompositionError extends Error {
  constructor(violations) {
    super(`composição de adaptadores inválida — ${violations.length} violação(ões):\n  - ${violations.join('\n  - ')}`);
    this.code = 'ADAPTER_COMPOSITION_INVALID';
    this.violations = violations;
  }
}

/** Prova-sem-chamada do regime push — UMA para todos os adaptadores push (P6; justificativa de check.js:148-156 vem para cá). */
async function PROBE_PUSH_SEM_CHAMADA() { /* no-op deliberado */ }

/** Acumula violações de UM descritor (V1..V4, V6, V7) — nunca lança: quem lança é `compose`, com todas. */
function violacoesDoDescritor(d, dir) { const v = []; /* … cada regra do §3.2 acrescenta `${d.identity ?? dir}: <propriedade> — <o que falta>` … */ return v; }

/**
 * Compõe os registros derivados a partir dos descritores, NA ORDEM RECEBIDA
 * (quem ordena por `since` é o gerador do índice; `registry.js` lê nessa ordem).
 * @param {Array<{descriptor: object, dir: string}>} entradas
 * @returns {{identities, adapters, READERS, PUSH_TYPES, PROBES, MAPPERS, FIELD_LISTS, CANONICAL_TABLE, ONBOARDING, producersOf}}
 * @throws AdapterCompositionError com TODAS as violações
 */
function compose(entradas) {
  const violations = [];
  for (const { descriptor, dir } of entradas) violations.push(...violacoesDoDescritor(descriptor, dir));
  // V1 duplicata, V4 categoria com dois donos, V5 chave compartilhada divergente: regras ENTRE descritores
  …
  if (violations.length) throw new AdapterCompositionError(violations);
  const out = { identities: [], adapters: {}, READERS: {}, PUSH_TYPES: {}, PROBES: {}, MAPPERS: {}, FIELD_LISTS: {}, CANONICAL_TABLE: {}, ONBOARDING: {} };
  for (const { descriptor: d } of entradas) {
    out.identities.push(d.identity); out.adapters[d.identity] = d;
    if (d.regime === 'pull') { out.READERS[d.identity] = d.reader; out.PROBES[d.identity] = d.probe; }
    else { out.PUSH_TYPES[d.identity] = d.push; out.PROBES[d.identity] = PROBE_PUSH_SEM_CHAMADA; }
    out.MAPPERS[d.identity] = d.normalize.map; out.FIELD_LISTS[d.identity] = d.normalize.fields;
    Object.assign(out.CANONICAL_TABLE, d.normalize.categories); out.ONBOARDING[d.identity] = d.onboarding;
  }
  out.producersOf = (key) => out.identities.filter((id) => out.FIELD_LISTS[id].some((f) => f.key === key))
    .map((id) => ({ connectorType: id, presence: out.FIELD_LISTS[id].find((f) => f.key === key).presence }));
  return deepFreeze(out);
}
module.exports = { compose, AdapterCompositionError, CONTRACT_VERSION };
```

No 1º PROMPT, V3 e V5 não exigem `type`/`presence` (os campos ainda não os têm); o 2º PROMPT liga as duas exigências e o `producersOf`. O contrato é UM (`CONTRACT_VERSION = 1`) e está completo ao fim do 2º.

### 4.4 `srv/connectors/registry.js`

```js
'use strict';
const path = require('node:path');
const cds = require('@sap/cds');
const { compose } = require('./adapters/compose');
const LOG = cds.log('adapters');
const RAIZ = path.join(__dirname, 'adapters');
const indice = require('./adapters/index.json');           // GERADO — `npm run gen:adapters`; `--check` no build e no lint

const entradas = indice.adapters.map((e) => {
  const descriptor = require(path.join(RAIZ, e.dir, 'adapter.js'));
  if (descriptor.identity !== e.identity) {                // índice defasado no runtime: falha no boot, nunca em silêncio (TC-ADP-13)
    throw Object.assign(new Error(`adapters/index.json aponta '${e.identity}' para ${e.dir}/, cujo descritor declara '${descriptor.identity}' — rode npm run gen:adapters`), { code: 'ADAPTER_COMPOSITION_INVALID' });
  }
  return { descriptor, dir: e.dir };
});
const REGISTRY = compose(entradas);
LOG.info(`[adapters] composição: ${REGISTRY.identities.join(', ')} (contrato ${indice.contract})`);
module.exports = REGISTRY;
```

Peso: o registry carrega os leitores (cds + SDK) — `rule-attributes` e `system-types` passam de 8 ms para ~220 ms no `require` em Node puro (R4). Aceito e medido no PROMPT; o teto no checklist é 400 ms.

### 4.5 Fachadas — antes/depois

```js
// readers.js — ANTES (:21-27)                                   // DEPOIS
const auditlogClient = require('./auditlog');                    const { READERS } = require('./registry');
const cfEventsClient = require('./cf-events');                   module.exports = { READERS };
const READERS = Object.freeze({ AUDITLOG: {…}, CF_EVENTS: {…} });
// normalize.js — DEPOIS (o que sobra: projeções + o sintético do produto + o helper com consumidor externo)
const { MAPPERS, FIELD_LISTS, CANONICAL_TABLE } = require('./registry');
const { stableStringify } = require('./adapters/kit');           // consumidores: watchdog.js:67, test-normalize.js:12
const SYNTHETIC_EVENT_TYPES = Object.freeze(['source.silent']);  // produtor: watchdog.js — não é de adaptador
function normalize(connectorType, rawRecord) { const mapper = MAPPERS[connectorType]; if (!mapper) throw asError(ingestUnknownConnector(String(connectorType))); return mapper(rawRecord); }
module.exports = { normalize, MAPPERS, FIELD_LISTS, CANONICAL_TABLE, SYNTHETIC_EVENT_TYPES, stableStringify };
// check.js — DEPOIS (:111-196 somem; :266-270 fica)
const { PROBES, adapters } = require('./registry');
const defaultDeps = {
  resolve: (name, type, ctx) => destinations.resolveSourceDestination(name, type, ctx),
  // tipo-literal-ok -- costura de custo único (master §3.3): só a probe do AUDITLOG lê esta injeção; probe nova não a edita
  readWindow: (opts) => adapters.AUDITLOG.reader.readWindow(opts),
  probes: PROBES,
};
// push.js — DEPOIS (:51-64 somem)
const { PUSH_TYPES } = require('./registry');
// index.js — DEPOIS (:41-46 somem)
const { identities } = require('./registry');
const IMPLEMENTED_CONNECTOR_TYPES = Object.freeze([...identities]);
```

Exportações que saem da fachada `normalize.js` por terem consumidor só no próprio adaptador ou em suíte do adaptador: `NORMALIZED_FIELDS`, `S4_FIELDS`, `CF_FIELDS`, `deriveS4EventType`, `S4_FALLBACK`, `deriveCfEventType`, `CF_FALLBACK` (consumidores medidos: `test-cf-events.js:316/339/446/463-480`, `test-push-port.js:48`, `test-rule-dsl.js:30`, `test-rule-vocabulario.js:30`) — as suítes passam a importar de `srv/connectors/adapters/<ID>/normalize.js`, ou a ler `FIELD_LISTS.<ID>` quando o que comparam é a projeção. Fachada com re-exportação sem consumidor cai em `check-exports-sem-consumidor` (R9).

### 4.6 `scripts/gen-adapters-index.js` — gerador, `--check`, `--packaged`

- `node scripts/gen-adapters-index.js [raiz]` → varre `<raiz>/srv/connectors/adapters/*/adapter.js`, requer cada descritor, ordena por `(since, identity)`, roda `compose()` (descritor inválido = exit 1 com todas as violações), calcula `sha256` de cada arquivo `.js`/`.json` do diretório (nomes ordenados) e regrava `index.json` — determinístico: sem timestamp, chaves ordenadas, `\n` no fim. Shape: `{ "contract": 1, "adapters": [ { "dir": "AUDITLOG", "identity": "AUDITLOG", "regime": "pull", "since": "2026-08-08", "files": { "adapter.js": "<sha256>", "normalize.js": "…", "probe.js": "…", "reader.js": "…" } }, … ] }`.
- `--check` → gera em memória e compara com o arquivo: diretório sem entrada, entrada sem diretório, hash divergente, ordem divergente ou descritor inválido → exit 1, uma linha por diferença nomeando o diretório; `gen:adapters` como remediação na mensagem.
- `--packaged` → a mesma comparação sobre `<raiz>/gen/srv/srv/connectors/adapters/` contra o índice EMPACOTADO lá dentro e contra o índice fonte — artefato ausente, a mais ou com hash diferente → exit 1 (R8: "fonte só funciona localmente" vira falha de build).
- `selfTest()` (exigência de `check-autoprova`): num diretório temporário com dois adaptadores mínimos válidos — (a) diretório fantasma → acusado; (b) hash adulterado → acusado; (c) identidade duplicada → acusado; (d) árvore íntegra → limpo. Piso: `PISO_ADAPTADORES = 1` (zero adaptadores = medir o vácuo). Exporta `{ gerarIndice, compararIndice }` — consumidor: `test/lib/test-adapters-ensaio.js` (passo 4 do §3.5).

### 4.7 `scripts/check-tipo-fora-do-adaptador.js` — a guarda de literal

Construída com `criarGuarda` (`scripts/lib/guarda.js`): `coletar` lê as identidades de `adapters/index.json` e todos os `srv/**/*.js`, mascarando comentários mas **não** strings (identidade viaja como `'AUDITLOG'` ou como chave `AUDITLOG:`); `verificar` acusa toda ocorrência de identidade em código fora de `srv/connectors/adapters/<ESSA identidade>/` — inclusive um adaptador que nomeie OUTRO — salvo linha (ou comentário colado acima) com `// tipo-literal-ok -- <motivo>` (o formato de `check-escrita-em-conector.js`); isenção sem motivo é violação. `piso`: ≥ 1 identidade lida e ≥ 20 arquivos varridos. `casos`: literal plantado em `srv/lib/x.js` → `acusa`; isenção com motivo → `limpo`; isenção sem motivo → `acusa`; identidade só em comentário → `limpo`. Estado esperado da árvore: exit 0 com `1 isenção declarada` (`check.js`, P4).

### 4.8 `srv/lib/system-types.js` e o catálogo v3.0.0 (2º PROMPT)

```js
// ANTES (:84-101)
sources: (t.sources || []).map((s) => ({ connectorType: s.connectorType, availability: s.availability, name: pickText(s.name, lang), … }))
// DEPOIS
const { ONBOARDING } = require('../connectors/registry');
let onboarding = ONBOARDING;                              // `_setOnboarding(map|null)` só para a suíte, como `_setPacksDir` em content-packs.js
sources: (t.sources || []).map((s) => {
  const o = onboarding[s.connectorType];
  const fonte = o ? { availability: 'available', ...o } : { availability: s.availability, name: s.name, captures: s.captures, guide: s.guide, destinationRecipe: s.destinationRecipe };
  return { connectorType: s.connectorType, availability: fonte.availability, name: pickText(fonte.name, lang), captures: pickText(fonte.captures, lang), guide: fonte.guide || null,
           destinationRecipe: fonte.destinationRecipe ? JSON.stringify(localizeRecipe(fonte.destinationRecipe, lang)) : null };
})
```

`assertCatalogConsistent(implemented)` com V-C1/V-C2/V-C3 (§3.3); `availableConnectorTypes()` = citadas ∩ implementadas (ordem do catálogo); `knownConnectorTypes()` inalterada. `srv/catalog/system-types.v1.json`: `catalogVersion` `3.0.0`; as 5 entradas implementadas reduzidas a `{ "connectorType" }`; `_comment` atualizado com a regra (P5). `docs/api/05_Autorizacao_e_Onboarding.md` §2: "`available` é derivado do descritor; o JSON só escreve `planned`".

### 4.9 `srv/lib/rule-attributes.js` e `srv/service.cds` (2º PROMPT)

```js
// listAttributes — DEPOIS (:90-104)
const { producersOf } = require('../connectors/registry');
return catalogFields().map((f) => ({ key: f.key, label: …, description: …, example: …, values: …, personalData: f.personalData === true,
  type: f.type, producers: producersOf(f.key) }));
```

```cds
/**
 * Quem produz o atributo e com que presença: `always` = em todo evento da origem;
 * `conditional` = depende do registro — `categories` diz de quais, quando a condição é a categoria.
 */
type RuleAttributeProducer { connectorType : String(30); presence : String(12); categories : many String(60); }
type RuleAttribute {
  ![key] : String(60); label : String(100); description : String(500); example : String(200); values : many String(100); personalData : Boolean;
  /** Tipo semântico do valor: text | identifier | boolean | json | timestamp | number — orienta operador e exemplo na autoria (E3). */
  type      : String(20);
  producers : many RuleAttributeProducer;
}
```

Os 46 campos ganham `type` e `presence` nos `normalize.js` de cada adaptador — valores medidos no golden (todos string hoje: `success`/`isSystemUser` → `boolean`; `secData`/`cfData`/`attributes` → `json`; identificadores → `identifier`; texto livre → `text`) — e `when.category` nos campos cuja presença o corpus mostra restrita a uma categoria (no AUDITLOG, os derivados de `audit.configuration` e os de `audit.security-events` — a divisão que `docs/api/02_Ingestao_e_Fontes.md` §5 já descreve em prosa na coluna "Sempre?"); tudo conferido por TC-ADP-11, que também exige que toda categoria declarada pelo adaptador (salvo `'*'`) tenha ≥ 1 registro no corpus (R7). `docs/api/01_Motor_de_Regras.md:169` e `docs/api/02_Ingestao_e_Fontes.md` §5 documentam os três metadados; `npm run gen:openapi` regenera `docs/api/openapi/main.v1.json`; `docs/api/requests/01_motor_de_regras.http:347` ganha a resposta de exemplo com `type`/`producers`.

### 4.10 `package.json`

```json
"build": "node scripts/gen-adapters-index.js --check && cds build --production && node scripts/check-build-resources.js && node scripts/gen-adapters-index.js --packaged",
"gen:adapters": "node scripts/gen-adapters-index.js",
"lint:guardas": "<os 11 de hoje> && node scripts/gen-adapters-index.js --check && node scripts/check-tipo-fora-do-adaptador.js"
```

### 4.11 Docs e dívida

`docs/architecture/adaptadores-de-eventos.md` (novo): o layout do §3.7, o contrato do §3.2 com as sete violações, o caminho de uma origem nova (diretório + `adapter.js` + artefatos por regime + corpus/golden + `npm run gen:adapters` + `{ "connectorType" }` sob um tipo de sistema), o que o build recusa e como o ensaio se repete para um adaptador real. Referencia ADR-0039 e o master; descreve estado, não repete regra numerada de outra sede (`lint-regra-uma-sede`). `docs/ROTEIRO_IMPLEMENTACAO.md:215` (entrega histórica do `readers.js`) fica — é registro do que foi. `DT-CTX-VOCABULARIO-POR-CONECTOR-01`: "contrato declarado do produtor" e "presença por adaptador" fecham aqui; o item reescrito nos dois registries fica só com o resíduo "fixtures de normalização/derivados e enriquecimento (`isSystemUser` no CF)", encaminhado à E5.

---

## 5. Testes

### 5.1 Cenários

Suítes novas em Node puro (`test/lib/test-adapters.js`, `test/lib/test-adapters-ensaio.js`), contrato 0/N/FAIL com linha de fecho (`check-harness`). Os IDs do master (TC-MRA-13/14/15) aparecem no nome do caso que os expande.

| # | Cenário | Setup | Request | Esperado |
|---|---|---|---|---|
| TC-ADP-1 | happy — a composição dos 3 descritores reais reproduz os registries de hoje | `require('srv/connectors/registry')` | `Object.keys` de `READERS`, `PUSH_TYPES`, `MAPPERS`, `FIELD_LISTS`, `PROBES`, `CANONICAL_TABLE`; `identities` | `READERS = [AUDITLOG, CF_EVENTS]`; `PUSH_TYPES = [S4_EVENTS]`; `MAPPERS = FIELD_LISTS = PROBES = [AUDITLOG, S4_EVENTS, CF_EVENTS]`; `CANONICAL_TABLE` com as 7 chaves na ordem medida; `identities = [AUDITLOG, S4_EVENTS, CF_EVENTS]` |
| TC-ADP-2 (TC-MRA-15) | golden byte a byte por adaptador | `corpus/<ID>.json` `{ _comentario, registros: [{ origem, raw }] }` e `golden/<ID>.json` `[{ saida } \| { erro: code }]`, gravados na ETAPA 0 do 1º PROMPT pelo código ATUAL; AUDITLOG = os 56 `casos[].raw` da referência (55 saídas + 1 recusa) + os `RAW_*` inline de `test-normalize.js`; CF = 6 variações de `evento()` (`type` com/sem `audit.`, vazio, sem `created_at`); S4 = `CE_VALIDO` + tipo fora do padrão + sem `time` | `normalize(ID, raw)` para cada registro | `JSON.stringify(saída) === golden` (eventType, actorId, occurredAt, nativeEventId, payloadHash, normalized — inclusive chaves ausentes) e recusa com o MESMO `code`; piso: ≥ 56 AUDITLOG, ≥ 6 CF, ≥ 3 S4 |
| TC-ADP-3 (TC-MRA-15) | catálogo servido byte a byte | shas gravados na ETAPA 0 | `listAttributes('en'\|'pt')` projetado às 6 chaves antigas; `eventTypeValues()`; `categoryValues()`; `listTypes('en'\|'pt')` | sha256 = os literais gravados (`d59aa09b5a257f81…` para `en` hoje); 70 e 6 na mesma ordem; `listTypes` idêntico — antes E depois do catálogo v3 |
| TC-ADP-4 (TC-MRA-14) | identidade duplicada | dois descritores válidos com `identity: 'DUP'` em diretórios `DUP` e `DUP2` | `compose([...])` | lança `ADAPTER_COMPOSITION_INVALID`; V1 nomeia os dois diretórios; nada derivado |
| TC-ADP-5 (TC-MRA-14) | contrato contraditório e pacote incompleto — 9 variações | um descritor válido, mutado UMA propriedade por vez: pull sem `probe`; pull com `push`; push com `reader`; campo sem `pick`; `presence` fora do vocabulário; categoria com dois donos; chave compartilhada com `personalData` divergente; onboarding pull sem receita; `contract: 2` | `compose()` com as 9 juntas | `violations.length === 9`, cada uma nomeando identidade e propriedade — numa só chamada |
| TC-ADP-6 (TC-MRA-14) | índice defasado falha o build | cópia temporária de `srv/connectors/adapters` com (a) diretório novo sem entrada, (b) entrada sem diretório, (c) `normalize.js` alterado sem regravar | `gen-adapters-index.js --check <cópia>` (spawn) | exit 1 nas três, mensagem nomeia o diretório; após `gerarIndice` → exit 0 |
| TC-ADP-7 (TC-MRA-13) | ensaio de conformidade com `SYNTHETIC_BENCH` | §3.5 | filho executa os 9 consumidores reais da cópia | 9 evidências positivas; a evidência 6 discrimina (o pack passa na cópia e é recusado no produto); hashes da cópia = originais; `grep SYNTHETIC_BENCH` em `srv/` e `scripts/` vazio |
| TC-ADP-8 | guarda de identidade literal | `selfTest` da guarda + árvore real | `node scripts/check-tipo-fora-do-adaptador.js` | árvore real: exit 0, `1 isenção declarada`; literal plantado → acusa; isenção sem motivo → acusa; identidade em comentário → limpo |
| TC-ADP-9 (retrocompat) | fachadas preservam imports e identidade de função | — | `require('./readers').READERS.AUDITLOG.readWindow === registry.READERS.AUDITLOG.readWindow`; idem `MAPPERS`, `PROBES`, `PUSH_TYPES`, `FIELD_LISTS`; `scan.defaultDeps.readers === registry.READERS`; `IMPLEMENTED_CONNECTOR_TYPES` ≡ `identities` | igualdade por referência — nunca cópia |
| TC-ADP-10 | onboarding derivado (catálogo v3) | catálogo real + objetos de catálogo inválidos via `_setOnboarding`/`_resetCache` | `listTypes`, `assertCatalogConsistent(implemented)` | entrada implementada sem textos → `available` com textos do descritor; `planned` intacta; entrada com textos E descritor → V-C1; sem descritor e sem `planned` → V-C2; `"availability": "available"` no JSON → V-C3; `assertCatalogConsistent([])` continua acusando |
| TC-ADP-11 | metadados executáveis | golden + corpus | para cada campo de cada adaptador: `type` × valores do golden; `presence: 'always'` × presença em 100% dos registros; `when.category` × presença por categoria; cobertura de categorias; `listAttributes` | `boolean` só `'true'/'false'`, `json` parseia, `timestamp` é `Date` válida, `number` numérico; `always` sem ausência; campo com `when.category` ausente em 100% dos registros das demais categorias e presente em ≥ 1 registro de cada categoria declarada; toda categoria (salvo `'*'`) com ≥ 1 registro no corpus; `producers` de `eventType`/`category`/`actorId` com 3, demais com 1, e `producers[].categories` espelha o `when`; `type` presente em 40/40 |
| TC-ADP-12 (R8) | prova pelo artefato empacotado | na suíte: cópia que simula `gen/srv/srv/connectors/adapters` com um artefato removido; no PROMPT: o `npm run build` real | `gen-adapters-index.js --packaged <raiz>` | exit 1 nomeando o artefato ausente; no build real, exit 0 com `[adapters] pacote OK` |
| TC-ADP-13 (guard) | boot recusa composição inválida | índice temporário cuja entrada aponta descritor de outra identidade | `require` do registry num processo filho | exit ≠ 0 com `ADAPTER_COMPOSITION_INVALID` no stderr |
| TC-ADP-14 (retrocompat) | provas de paridade existentes continuam verdes e não vazias | suítes atuais | TC-F7-12/13a/13b, TC-OCP-1/3, TC-CFE-8/10/12/15/16/17, TC-VOC-6/7/8/9, TC-S4P-6/7/9, TC-INS-1/2, TC-F4-1 | verdes; TC-OCP-1 continua injetando `FAKE` por `deps.readers`; TC-CFE-15 e TC-OCP-3 passam a comparar projeções e ganham a nota de que a paridade é derivada — o que guardam é a fachada |

Mutações que a bateria discrimina (reverter após cada; cada uma nomeia o caso que a acusa):

| Mutação | Caso |
|---|---|
| M-ADP-1 `compose`: remover a checagem de identidade duplicada (V1) | TC-ADP-4 |
| M-ADP-2 `compose`: `violations.push` → `throw` na primeira violação | TC-ADP-5 (conta 9) |
| M-ADP-3 `--check` compara só nomes, ignora hash | TC-ADP-6c |
| M-ADP-4 consumidor com literal: `rule-attributes.js` filtra `FIELD_LISTS` por `['AUDITLOG','S4_EVENTS','CF_EVENTS']` | TC-ADP-7 (sintético some do catálogo) e TC-ADP-8 |
| M-ADP-5 fachada devolve cópia (`{ ...registry.READERS }`) | TC-ADP-9 |
| M-ADP-6 composição ordenada por nome de diretório em vez de `since` | TC-ADP-3 (sha do catálogo) e TC-CFE-16 |
| M-ADP-7 chave compartilhada: primeira vence em vez de violação (V5) | TC-ADP-5 e TC-ADP-11 |
| M-ADP-8 `listTypes` aceita `"availability": "available"` do JSON | TC-ADP-10 |
| M-ADP-9 `type` trocado num campo (`success`: `boolean` → `number`) | TC-ADP-11 |
| M-ADP-10 `--packaged` lê o índice fonte em vez do empacotado | TC-ADP-12 |
| M-ADP-11 `registry.js` não confere `descriptor.identity === entry.identity` | TC-ADP-13 |
| M-ADP-12 `lacoDeCampos` deixa `undefined` entrar no `normalized` | TC-ADP-2 |
| M-ADP-13 `when.category` de `secLevel` apontando para `audit.configuration` | TC-ADP-11 |

### 5.2 Cadeia de observação — a origem realocada continua produzindo o mesmo evento, e o catálogo ganha `producers`

Observada no DEV após o deploy do 2º PROMPT (o 1º observa os elos 1, 2, 4, 5 e o `listSystemTypes` idêntico).

| # | Elo | Fonte de verdade (SQL, OData, log, UI) | Ação se quebrar |
|---|---|---|---|
| 1 | Build local | `npm run build` → `[adapters] índice OK — 3 adaptador(es)` e `[adapters] pacote OK — gen/srv ≡ índice`, exit 0 | exit ≠ 0 → índice defasado (`npm run gen:adapters`) ou `cds build` não copiou `adapters/` |
| 2 | Boot do srv e do worker | `cf logs mav-ctx-srv --recent` e `cf logs mav-ctx-worker --recent` → `[adapters] composição: AUDITLOG, S4_EVENTS, CF_EVENTS (contrato 1)` | ausente ou `ADAPTER_COMPOSITION_INVALID` → descritor inválido no pacote; a mensagem lista as violações |
| 3 | Catálogo de tipos | `GET /main/listSystemTypes()` com `Accept-Language: en` → sha256 do JSON = o gravado antes do deploy | diferença → `listTypes` mesclou texto de sede errada |
| 4 | Varredura real da fonte pull do DEV | `GET /main/JobRuns?$filter=source_ID eq <fonte>&$orderby=startedAt desc&$top=1` → `COMPLETED` após o próximo ciclo | `FAILED` com `connector_not_available`/`ingest_unknown_connector` → registry sem a identidade no pacote |
| 5 | **SQL bruto** — o evento persistido | `SELECT eventType, normalized FROM mav_context_Events WHERE source_ID='<fonte>' ORDER BY occurredAt DESC LIMIT 1` → conjunto de chaves de `normalized` ⊆ `FIELD_LISTS.AUDITLOG` e igual ao de uma linha da mesma categoria anterior ao deploy | chave a mais/menos → o mapper realocado divergiu numa categoria que o golden não cobriu (R7) |
| 6 | Atributos servidos | `GET /main/listRuleAttributes()` → 40 entradas, `type` em todas, `producers` de `eventType` com 3 elementos, `synthField` ausente | falta → projeção do `listAttributes`; `$metadata` sem `producers` → `service.cds` |
| 7 | UI | `ctx-rules`, picker de atributo lista os mesmos 40 rótulos de antes (visual, sessão autenticada) | lista vazia/menor → `$metadata` mudou o shape que o app lê |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 (master R4) | A realocação muda um valor, uma omissão ou a identidade de um evento | Regras e histórico divergentes | Golden gravado do código atual ANTES da realocação (ETAPA 0); TC-ADP-2/3 com piso por adaptador; corpus cobre `audit.configuration`, `audit.security-events`, os fallbacks de `data-access`/`data-modification` (via os `RAW_*` inline) e a recusa por instante |
| R2 (master R2) | Conhecimento de origem migra para consumidor/controller | Acoplamento; extensão volta a exigir edição central | Guarda de literal (TC-ADP-8) + ensaio (TC-ADP-7): o primeiro acusa a especialização de um existente, o segundo prova a entrada de um novo |
| R3 (master R8) | Artefato de adaptador falta no pacote deployado | Fonte só funciona localmente | `--packaged` no `build` (TC-ADP-12); `mta.yaml` roda `npm run build` no `before-all` |
| R4 | O registry carrega cds + SDK em `rule-attributes`/`system-types` (hoje "sem cds", 8 ms) | Suítes em Node puro ~200 ms mais lentas cada; nenhum efeito em produção (os processos já carregam cds) | Medido e aceito; checklist com teto de 400 ms; nenhum consumidor novo em caminho quente |
| R5 | `IMPLEMENTED_CONNECTOR_TYPES` muda de ordem (`since`) | Consumidor que dependesse da ordem quebraria | Consumidores medidos: só `.sort()`/`Set` (TC-F7-12/13a, TC-OCP-3, `assertCatalogConsistent`); `knownConnectorTypes` mantém a ordem do catálogo |
| R6 | Ensaio em cópia: resolução de `@sap/cds` e caminhos relativos (`../catalog`, `../lib`) fora da árvore | Falso negativo do ensaio | Cópia de `srv/` inteiro; filho com `cwd` na raiz e `NODE_PATH` = `node_modules` do repositório; `cpSync` recursivo (Windows incluso); limpeza em `finally` com o caminho impresso em falha |
| R7 | Corpus fraco: `presence: 'always'` ou `type` mal declarados passam se o corpus não tem a categoria/valor | Metadado publicado mente | TC-ADP-11 exige ≥ 1 registro por categoria declarada e confere tipo/presença contra TODO o golden; registro acrescentado para cobertura leva `origem` declarada (convenção do `_comentario` da referência — `DT-CTX-FIXTURE-TIME-FABRICADO-01` é o que acontece quando não se declara) |
| R8 | Fachada re-exporta símbolo sem consumidor | `check-exports-sem-consumidor` reprova o lint | Fachada só exporta o que tem consumidor fora do adaptador (medido no §4.5); símbolos por adaptador saem com o adaptador e as suítes importam de lá |
| R9 | `cds watch` local com adaptador novo sem `gen:adapters` — o runtime não o carrega | Desenvolvedor vê `connector_not_available` sem entender | `--check` no lint acusa; o boot loga a lista composta (elo 2); a doc de arquitetura nomeia o passo |
| R10 | Duas sedes de texto de onboarding durante a transição (JSON e descritor) | `listTypes` serve texto de sede errada | O catálogo v3 e o `listTypes` mudam no MESMO PROMPT; V-C1 acusa qualquer texto residual numa entrada implementada; TC-ADP-3 compara o JSON servido com o gravado |
| R11 | Doc nova duplica regra normativa do master/ADR | `lint-regra-uma-sede` reprova | A doc descreve estado e contrato (o "o que é"), sem leads em negrito repetidos; regra é referenciada por link |
| R12 | O 1º PROMPT deixa o contrato "1" incompleto até o 2º | Adaptador escrito entre os dois sem `type`/`presence` | Os dois PROMPTs derivam deste PLAN e são executados em sequência; a doc de arquitetura só é publicada com o contrato completo (§8, etapa 11) |

---

## 7. Checklist

- [ ] `ls srv/connectors/adapters/AUDITLOG/adapter.js srv/connectors/adapters/CF_EVENTS/adapter.js srv/connectors/adapters/S4_EVENTS/adapter.js srv/connectors/adapters/compose.js srv/connectors/adapters/kit.js srv/connectors/adapters/index.json srv/connectors/registry.js` → 7 existem
- [ ] `ls srv/connectors/auditlog.js srv/connectors/cf-events.js` → ambos inexistentes
- [ ] `grep -n "identity:" srv/connectors/adapters/*/adapter.js` → 3 hits, cada um igual ao nome do seu diretório; `grep -n "since:" srv/connectors/adapters/*/adapter.js` → `2026-08-08`, `2026-08-19`, `2026-09-02`
- [ ] `node scripts/gen-adapters-index.js --check` → exit 0; `node scripts/check-tipo-fora-do-adaptador.js` → exit 0 e `1 isenção declarada`
- [ ] `grep -rn "AUDITLOG\|CF_EVENTS\|S4_EVENTS" srv/connectors/readers.js srv/connectors/normalize.js srv/connectors/check.js srv/connectors/push.js srv/connectors/index.js | grep -v "^\S*:[0-9]*:\s*\(//\|\*\)"` → só `check.js` (`defaultDeps.readWindow`); `grep -n "tipo-literal-ok" srv/connectors/check.js` → 1
- [ ] `grep -n "require('./registry')" srv/connectors/readers.js srv/connectors/normalize.js srv/connectors/check.js srv/connectors/push.js srv/connectors/index.js` → 5 hits
- [ ] `grep -rn "connectorType" srv/connectors/archive.js srv/lib/extract/exporter.js` → 0 hits (exportação e arquivo não enumeram origens — evidência do §3.5)
- [ ] `node -e "console.time('r');require('./srv/lib/rule-attributes');console.timeEnd('r')"` → < 400 ms (R4)
- [ ] `ls test/fixtures/adapters/corpus/AUDITLOG.json test/fixtures/adapters/golden/AUDITLOG.json` (+ `CF_EVENTS`, `S4_EVENTS`) → 6 existem, gravados na ETAPA 0 do 1º PROMPT
- [ ] `grep -c "TC-ADP-" test/lib/test-adapters.js test/lib/test-adapters-ensaio.js` → 14 IDs distintos no total; `rg -n 'TC-MRA-13' test/`, `rg -n 'TC-MRA-14' test/`, `rg -n 'TC-MRA-15' test/` → ≥ 1 cada (master §7)
- [ ] `grep -rl "SYNTHETIC_BENCH" srv/ scripts/` → vazio; `ls test/fixtures/adapters/SYNTHETIC_BENCH/adapter.js` → existe
- [ ] Hashes (`sha256sum`) de `srv/lib/rule-attributes.js srv/lib/ai/redactor.js srv/lib/ai/analysis-planner.js srv/lib/content-packs.js srv/lib/system-types.js srv/connectors/check.js srv/connectors/scan.js srv/connectors/adapters/AUDITLOG/* srv/connectors/adapters/CF_EVENTS/* srv/connectors/adapters/S4_EVENTS/*` iguais aos literais gravados no PROMPT antes da ETAPA do ensaio
- [ ] 2º PROMPT: `grep -n '"availability": "available"' srv/catalog/system-types.v1.json` → 0; `grep -c '"availability": "planned"'` → 5; `grep -n '"catalogVersion": "3.0.0"'` → 1
- [ ] 2º PROMPT: `grep -n "type RuleAttributeProducer\|producers : many RuleAttributeProducer\|type      : String(20)\|categories : many String(60)" srv/service.cds` → 4 hits; `node scripts/gen-openapi.js --check` → exit 0
- [ ] 2º PROMPT: `grep -n "producers" docs/api/01_Motor_de_Regras.md docs/api/02_Ingestao_e_Fontes.md docs/api/requests/01_motor_de_regras.http` → ≥ 1 cada; `grep -n "derivad" docs/api/05_Autorizacao_e_Onboarding.md` → ≥ 1
- [ ] `ls docs/architecture/adaptadores-de-eventos.md` → existe; `npm run gen:index` e `npm run lint:docs` → exit 0
- [ ] `npm test` → 78 suítes (76 hoje + 2), 0 fail; `npm run lint` → exit 0 (13 guardas)
- [ ] `npm run build` → exit 0 com as duas linhas `[adapters]`
- [ ] DEV: elos 2, 3, 5 e 6 da cadeia §5.2 observados com o output colado no PROMPT
- [ ] `grep -n "DT-CTX-VOCABULARIO-POR-CONECTOR-01" docs/debt/DIVIDAS_PENDENTES.md` → 1 linha, com o resíduo reescrito (só fixtures de derivados/enriquecimento → E5)

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 1 | **1º PROMPT — ETAPA 0:** gravar corpus e golden do código ATUAL; gravar sha de `listAttributes('en'\|'pt')`, `listTypes('en'\|'pt')`, `eventTypeValues`, `categoryValues`; gravar hashes dos consumidores; confirmar âncoras do §1.1 | `test/fixtures/adapters/corpus/*.json`, `test/fixtures/adapters/golden/*.json` |
| 2 | `kit.js` + os três diretórios de adaptador (realocação sem mudar corpo) + `adapter.js` de cada um (§4.1, §4.2) | `srv/connectors/adapters/**` |
| 3 | `compose.js`, `registry.js`, gerador e o índice (§4.3, §4.4, §4.6) | `srv/connectors/adapters/compose.js`, `srv/connectors/registry.js`, `scripts/gen-adapters-index.js`, `srv/connectors/adapters/index.json` |
| 4 | Fachadas; remoção de `auditlog.js`/`cf-events.js` (§4.5) | `srv/connectors/{readers,normalize,check,push,index}.js` |
| 5 | Guarda de literal, `package.json` (§4.7, §4.10) | `scripts/check-tipo-fora-do-adaptador.js`, `package.json` |
| 6 | `test-adapters.js` (TC-ADP-1..6, 9, 12, 13) e os ajustes de import nas 7 suítes existentes (TC-ADP-14) | `test/lib/**` |
| 7 | Ensaio sintético (TC-ADP-7) | `test/lib/test-adapters-ensaio.js`, `test/_harness/adapters-ensaio-filho.js`, `test/fixtures/adapters/SYNTHETIC_BENCH/**` |
| 8 | Mutações M-ADP-1..6, 10..12; suítes, lints, build; comparar com a linha de base (76 suítes: 75 pass / 1 skip; lint 0); deploy no DEV e elos 1, 2, 4, 5 da cadeia; `listSystemTypes` idêntico | — |
| 9 | **2º PROMPT:** `type`/`presence` nos 46 campos, V3/V5 completas, `producersOf`, `rule-attributes.js`, `service.cds`, OpenAPI, docs de API 01/02 e coleção (§4.9) | `srv/connectors/adapters/*/normalize.js`, `srv/connectors/adapters/{kit,compose}.js`, `srv/lib/rule-attributes.js`, `srv/service.cds`, `docs/api/**` |
| 10 | Catálogo v3, `system-types.js`, doc de API 05, TC-ADP-10/11 e mutações M-ADP-7..9 e 13 (§4.8) | `srv/catalog/system-types.v1.json`, `srv/lib/system-types.js`, `docs/api/05_Autorizacao_e_Onboarding.md`, `test/lib/test-adapters.js`, `test/lib/test-system-types.js` |
| 11 | Doc de arquitetura; reescrita da `DT-CTX-VOCABULARIO-POR-CONECTOR-01` nos dois registries (§4.11) | `docs/architecture/adaptadores-de-eventos.md`, `docs/debt/*` |
| 12 | Suítes, lints, `gen:index`, `lint:docs`, build; deploy no DEV e os elos 3, 6 e 7 da cadeia §5.2 | — |

---

## 9. Frontend — app UI5

Não se aplica: nenhuma tela muda. `listSystemTypes` mantém shape e conteúdo (`Wizard.controller.js:125` e `SystemsListExt.js:242` continuam lendo o mesmo JSON) e `listRuleAttributes` é aditivo — o consumo de `type`/`producers` no picker do `ctx-rules` é da E3 (RF-RUL-05), já especificada.
