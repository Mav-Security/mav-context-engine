# PLAN — IA-F2: narrativa de evidência com grounding regulatório, ficha técnica de IA e relatório gerado por agente

**TL;DR:** O copiloto passa a **narrar** um recorte (sistema, conector, matriz, período): um texto estruturado — resumo executivo, achados por tema, o que a base regulatória diz sobre cada tema e o que fazer — com **toda afirmação ancorada** na evidência calculada do tenant e **toda citação normativa** vinda de uma **biblioteca regulatória curada e versionada no repositório**, servida pelo grounding gerenciado do Orchestration (ADR-0012), nunca de um índice próprio. A mesma narrativa vira **relatório formatado** (`xlsx`, com a narrativa, os agregados, as séries e as fontes em abas; ou `csv`, só tabelas) produzido por um job da fila única e entregue pelos trilhos de evidência que já existem — registry-first, Object Store com prefixo do tenant, URL assinada e trilha de acesso. Uma **ficha técnica de IA** derivada dos registries (modelo por operação, prompts versionados, pseudonimização, biblioteca, retenção, limites) fica publicada como documento gerado e na tela. A **morada do copiloto** fica decidida com os números medidos: app dedicado. Sem escopo XSUAA novo, sem agência: geração com registro, dentro da fronteira do ADR-0010.
**Status:** Planejado *(aprovado pelo operador em 2026-09-25 — "plano aprovado, gere o derivado"; PROMPTs irmãos derivados um por vez, na ordem do §8. A IA-F2b foi derivada em 2026-10-18 com a decisão do operador sobre a narrativa que o relatório embute — §3.4-e: "concordo com a sugestão, é preferível deixar todas essas pendencias de gating de IA para um plano separado, com testes usando outro modelo LLM para validação")*
**Dependências:** [IA-F1 — done/PLAN_CTX_IA_COPILOTO](done/PLAN_CTX_IA_COPILOTO.md) (Context Builder, Redactor, Prompt Registry, Trace Store; a decisão adiada do §3.5 fecha aqui); [IA-F1c — done/PLAN_CTX_IA_CONVERSA](done/PLAN_CTX_IA_CONVERSA.md) (planner, executor determinístico, `CITABLE_IDS`, transações curtas); [IA-F0 — done/PLAN_CTX_IA_FUNDACAO](done/PLAN_CTX_IA_FUNDACAO.md) (Orchestration, RG por tenant, metering); [F6 — done/PLAN_CTX_EVIDENCIA](done/PLAN_CTX_EVIDENCIA.md) (registry-first, Object Store, URL assinada, janitor); [ADR-0010](../architecture/adr/ADR-0010-fronteira-de-acao-da-ia.md), [ADR-0011](../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md), [ADR-0012](../architecture/adr/ADR-0012-grounding-gerenciado-vs-corpus.md), [ADR-0037](../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md), [ADR-0038](../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md); [master §11.6](PLAN_CTX_MASTER.md) linha IA-F2 (Revisão 11).
**Escopo:** Schema (aditivo) | Service (`/ai`) | Worker (kind `REPORT`) | Conteúdo (biblioteca regulatória versionada) | App UI5 (`ctx-copilot`) | Docs. Estimativa acima do alvo de 300–700 LOC: **um PLAN, três PROMPTs irmãos** (§8), pelo critério do PLAN_GUIDE §6 — a região de grounding e narrativa, a região de relatório e a tela são disjuntas depois da fundação, e cada uma tem prova própria.
**Arquivos afetados:**

- `db/schema.cds` — entidade `AiReports` NOVA; `ObjectRegistry.report` (3º produtor do ledger); `ArtifactType` ganha `REPORT_XLSX`/`REPORT_CSV`; `JobKind` ganha `REPORT`
- `srv/ai-service.cds` / `srv/ai-service.js` — actions `composeNarrative`, `requestReport`, `getReportDownloadUrl`; function `aiFactsheet`; projeção `AiReports`
- `srv/lib/ai/grounding.js` — NOVO: coleção da biblioteca regulatória no Orchestration (garantia idempotente, consulta, ids de citação)
- `srv/lib/ai/narrative.js` — NOVO: da evidência calculada à narrativa estruturada, com âncoras e citações conferidas
- `srv/lib/ai/orchestration.js` — módulo de grounding opcional na `orchestration_config`, `input_params`
- `srv/lib/ai/model-policy.js` — operações `narrative.summary` e `narrative.full`
- `srv/lib/ai/factsheet.js` — NOVO: a ficha técnica derivada dos registries; `scripts/gen-ai-factsheet.js` (`--check`) publica `docs/product/FICHA_TECNICA_IA.md`
- `srv/ai/prompts/narrative-compose.v1.md` — NOVO (um prompt, dois tetos por operação)
- `content/regulatory-library/` + `content/regulatory-library.v1.json` — NOVO: os textos curados e o manifesto gerado por `scripts/gen-reglib-manifest.js` (`--check`)
- `srv/lib/report/executor.js`, `srv/lib/report/workbook.js`, `srv/lib/extract/csv.js` — NOVOS: o executor do kind `REPORT`, a composição das abas, o escritor CSV em streaming
- `srv/lib/extract/exporter.js` — `beginObject`/`openPart` aceitam o produtor `report` (custo único da costura); `srv/lib/extract/download.js` — NOVO, a assinatura de URL com posse e trilha extraída de `srv/service.js` para servir dois call sites
- `srv/lib/extract/janitor.js` — varredura (d) ganha o kind `REPORT`; `srv/connectors/index.js` — registro do executor
- `srv/lib/retention.js`, `srv/lib/referential-integrity.js`, `srv/lib/credit-weights.js` — a entidade nova nos dois mapas; a run do `REPORT` na tarifa
- `srv/lib/errors.js`, `_i18n/*` — erros tipados novos; `docs/runtime/ENVIRONMENT_PARAMS.md` — knobs novos
- `test/lib/test-ia-narrativa.js`, `test/lib/test-ia-relatorio.js`, `test/integration/test-ai-narrative-surface.js` — NOVOS
- `docs/api/07_IA_Copiloto.md`, `docs/api/requests/ia.http`, `docs/api/openapi/ai-assist.v1.json` (regenerado), `docs/product/FICHA_TECNICA_IA.md` (gerado)
- **Shell** (`mav-context-engine-shell`): `apps/ctx-copilot/webapp/*` — narrativa, relatórios, ficha técnica; `tools/test-verbos-runtime.js`; rebuild de `dist/`

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **A morada do copiloto é o app dedicado `ctx-copilot`** — decisão que a IA-F1 §3.5 adiou "até medir" e que fecha aqui com os números medidos (§3.7): 2,5–4,8 s por geração, ~0,9 crédito por explicação, 8 s no pior turno medido, cache só na explicação de achado | Narrativa, relatórios e ficha técnica nascem DENTRO do `ctx-copilot`; nenhum outro app ganha painel ou botão de geração (invariante 5b da IA-F1). Entrada por **link de intenção** a partir de outro app é navegação, não superfície de IA, e é decisão do app que a pedir |
| P2 | **Grounding = grounding gerenciado do Orchestration, só conhecimento estável** (ADR-0012 d.1–d.3) | A biblioteca regulatória é **conteúdo do produto**, curado e versionado no repositório; entra no vector store do AI Core pela Vector API; evento, achado e evidência **nunca** são vetorizados — a evidência do tenant continua vindo do executor determinístico |
| P3 | **Geração sem efeito de estado** (master §11.1; ADR-0010) | `composeNarrative` e `aiFactsheet` só leem e registram trace. O relatório é **classe aditiva** do §11.4 ("operar job do próprio produto, com registro"): grava o histórico `AiReports` e enfileira — nenhuma configuração de produto muda |
| P4 | **O relatório sai pelos trilhos existentes de evidência** (master §11.6, Revisão 11) | Registry-first, prefixo do tenant, `sizeBytes`/`sha256` medidos em trânsito, URL assinada só a partir do registro, `ObjectAccessLog` em toda emissão, expiração pelo janitor. Nenhum trilho novo de entrega; nenhum byte passa pelo CAP |
| P5 | **Idioma é da sessão** (ADR-0038 r.5) | A narrativa é gerada no `req.locale`; o trace registra em que língua; a biblioteca tem os textos em pt e en e o grounding consulta a língua da sessão |
| P6 | **Política de modelo por operação no registry, filtro estrito, teto de saída único por operação** (ADR-0011 r.1; `srv/lib/ai/model-policy.js:117-124`) | Duas operações novas com tetos que não colidem com 16/40/200/300/500/700; nenhuma escolha de modelo na UI ou no request |
| P7 | **Texto de evento, de usuário e de norma são DADO, nunca instrução** (ADR-0038 r.3) | O modelo cita a norma por id e **não a reescreve**: a citação exibida é o trecho da biblioteca, servido pelo perímetro, nunca a paráfrase do modelo |
| P8 | **Toda afirmação da narrativa é ancorada e conferida pelo perímetro** (IA-F1c §3.5-f) | O envelope JSON traz `anchorIds ⊆ CITABLE_IDS` e `citationIds ⊆ ids da biblioteca devolvidos pelo grounding`; âncora ou citação inventada é descartada em silêncio, e o trace registra quantas |
| P9 | **A ficha técnica é DERIVADA dos registries, nunca redigida à mão** (PLAN_GUIDE §3.5.1: custo único + check executável) | `srv/lib/ai/factsheet.js` lê `model-policy`, o diretório de prompts, o `MASKING_PROFILE`, o manifesto da biblioteca e os knobs; `gen-ai-factsheet.js --check` reprova quando o documento publicado difere do derivado |
| P10 | **Sem escopo XSUAA novo**: geração é `AI.Read`; `AI.Author`/`AI.Activate` nascem na IA-F4+ (IA-F1 P-escopos) | `xs-security.json` não muda; o relatório também é `AI.Read` — ele materializa a mesma evidência que a conversa já mostra a esse papel, sob quota própria |

### 0.1 Correção de premissa herdada

- O [GUIDE de ativação do AI Core](../operations/GUIDE_ATIVACAO_AI_CORE.md) §8 sugere o nome `PLAN_CTX_IA_GROUNDING` para a IA-F2. O par nasce como `IA_NARRATIVA`: grounding é o **meio**; o que o cliente recebe é narrativa, relatório e ficha. A linha do guia passa a apontar para este arquivo.
- O master §11.6 fala em "relatório formatado (xlsx/**csv**)". **CSV não existe** como formato de saída hoje — `grep -rln "createCsv\|text/csv" srv/lib/extract/` → 0; só `xlsx` (`srv/lib/extract/excel.js:102`) e `ndjson.gz` (`srv/lib/extract/ndjson.js:41`). O escritor CSV **nasce aqui** (§4.9).
- O master §10 cita `Findings.evaluatedAttributes` "como rótulo". A coluna **não existe** por decisão da IA-F1: `db/schema.cds:577-580` traz o comentário no lugar do campo. A narrativa reconstitui atributos de `Events.normalized` + `RuleVersions.definition`, como o Context Builder já faz (`srv/lib/ai/context-builder.js:103`).
- As associações `AiReports.trace` e `ObjectRegistry.report` **não cabem** no mapa de integridade referencial: ele só classifica arestas para os pais graváveis por serviço — `grep -n "^const PAIS_GRAVAVEIS" -A6 test/lib/test-referential-map.js` → `Systems`, `Sources`, `Rules`, `RuleMatrices`, `AiConversations` —, e `TC-GRD-13d` acusa como fantasma toda aresta do mapa fora dessa lista. `AiReports` e `AiTraces` não são excluídos por serviço; a decisão dessas duas arestas vive no mapa de expurgo (§2).
- `EVIDENCE_RETENTION_DAYS` **não dimensiona** janela de expurgo: é env de plataforma lida pelo exporter (`grep -n "EVIDENCE_RETENTION_DAYS" srv/lib/extract/exporter.js` → `:83`), e o executor de retenção só dimensiona janela por knob de tenant do `REGISTRY`, por `unit: 'months'` ou por `unit: 'expiry'` (`grep -n "spec.unit === 'months'\|spec.unit === 'expiry'\|windows\[spec.knob\]" srv/lib/retention.js` → quatro linhas). O relatório usa a janela do trace que embute, `RETENTION_FINDINGS_DAYS` (§2).
- A varredura (c) do janitor **não independe** do produtor: ela reconhece a chave pelo layout da extração (`grep -n "extractionIdFromKey(object.key)" srv/lib/extract/janitor.js` → `:297`) e avisa, sem remover, toda chave fora dele. A chave de relatório ganha o irmão `reportIdFromKey`, e a (c) consulta `AiReports` como dona (§3.2, §4.9).

---

## 1. Contexto

### 1.1 Estado atual

O `AiAssistService` (`srv/ai-service.cds:26-30`, `@path '/ai'`, `AI.Read`) oferece duas superfícies de geração: `explainFinding` (`:69-70`) e o turno de conversa `chat` (`:124-126`), mais `prepareBranch`, `conversationStats` e a manutenção da conversa. O turno é o desenho maduro: a pergunta vai pseudonimizada ao planner (`srv/lib/ai/analysis-planner.js:345-380`), o `AnalysisSpec` só vira consulta pela porta única `validateSpec` (`:829-923`), o executor determinístico monta a evidência com agregados como fonte das conclusões e linhas como exemplos (`srv/lib/ai/context-builder-scoped.js:12-26`, `buildScopedContext` em `:1133`), enumera o que é citável em `CITABLE_IDS` (`:755-772`) e o handler descarta âncora que o modelo inventou (`srv/ai-service.js:558-581`). O que rodou é a verdade do que se analisou (`executedPlan`, `:1412-1418`), persistido em `AiTraces.plan`.

O trace é o cache (`db/schema.cds:1108`, `@assert.unique.cache`), e é o campo `cacheKey` que decide se a linha disputa a chave: `explainFinding` grava o `contextHash` (cache real), o chat grava o id da própria linha (nunca disputa) — `db/schema.cds:1050-1074`. Nenhuma transação atravessa a chamada HTTP ao modelo (`srv/lib/ai/orchestration.js:190`). A `orchestration_config` leva três módulos — `llm`, `templating`, `filtering` (`:258-269`) — e roda no RG `default` por decisão da IA-F0 (`:53`); o RG por tenant existe, e o próprio cabeçalho dele diz para quê: *"artefatos futuros (grounding/vector da IA-F2) e BYO"* (`srv/lib/ai/resource-groups.js:9-12`). A política de modelo é um registry fechado de seis operações, todas `gpt-4o-mini`, cada uma com teto de saída único de propósito (`srv/lib/ai/model-policy.js:50-154`). O metering grava a linha rica por operação e o espelho `aiTokens` sem que o call site faça nada (`srv/lib/ai/metering.js:68-121`).

Do lado da evidência, a extração é o trilho completo: `requestExtraction` (`srv/service.cds:474`, `Admin`) cria `Extractions QUEUED` e enfileira `EXPORT` na mesma transação (`srv/service.js:3101-3105`); o executor (`srv/lib/extract/exporter.js:578`) segue a ordem imutável registry-first — `beginObject` (`:192`) → upload em streaming com `sizeBytes`/`sha256` medidos em trânsito (`createMeter`, `:163`; `openPart`, `:240-287`) → `markStored` (`:223`) —; o XLSX sai de um `WorkbookWriter` do `exceljs` (`srv/lib/extract/excel.js:87-145`), dependência de produção já presente (`package.json:21`); `getDownloadUrl` (`srv/service.js:3120-3233`) só entrega `COMPLETED`, confere a posse pelo prefixo antes de assinar (`:3198`), grava `ObjectAccessLog` (`:3218-3224`) e responde 410 ao vencido; o janitor é a sede única da exclusão (`srv/lib/extract/janitor.js:1-57`), rodando com as políticas de fundo a cada 10 min (`WORKER_POLICY_INTERVAL_MS`). O ledger já tem dois produtores — extração e arquivo — e o comentário do modelo explica por que continua único (`db/schema.cds:891-898`).

O que **não** existe: nenhuma narrativa além do achado único; nenhuma sumarização de recorte (as duas sumarizações vivas são o título e o resumo de bifurcação da conversa — `srv/ai-service.js:425-541`); nenhum módulo de grounding nem biblioteca regulatória (a ADR-0012 é decisão inteira sem uma linha de código — o "grounding" de hoje é o determinístico por código, `docs/api/07_IA_Copiloto.md:12-13`); nenhuma ficha técnica (zero ocorrências além das linhas de roadmap); nenhum artefato de arquivo gerado por IA. A decisão de morada do copiloto está adiada desde 2026-09-03 com critérios escritos (`done/PLAN_CTX_IA_COPILOTO.md:173`) e as medições existem espalhadas (`:3`; `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md:227`), sem consolidação.

### 1.2 Problema

(a) A conversa responde perguntas; ela não **entrega** nada que o responsável pela conformidade possa anexar a um processo — o auditor quer um documento, com data, escopo, números, fontes e a norma que fundamenta cada apontamento, não um transcript. (b) O copiloto explica pela evidência do tenant, mas **não cita norma**: "isto viola a LGPD art. 46" hoje seria alucinação por construção, porque nada normativo entra no contexto; e a ADR-0012 decidiu o mecanismo há sete semanas sem que nenhuma frente o materializasse. (c) A extração entrega **linhas**; ninguém lê 530 eventos — falta a camada que diz o que eles significam, e que precisa ser gerada, não digitada. (d) O produto não diz **como** a IA produz o que produz: um cliente enterprise pergunta qual modelo, onde processa, o que é pseudonimizado, por quanto tempo fica o rastro — e a resposta hoje é "aviso fixo de conteúdo de IA" (`done/PLAN_CTX_IA_COPILOTO.md:275`). (e) A decisão de morada está aberta há três entregas e cada uma delas a herdou como pergunta; a próxima superfície (IA-F3) não pode nascer sem ela.

### 1.3 Objetivo (verificável)

- `POST /ai/composeNarrative {scope, period, depth}` devolve `{summary, sections[], anchors, citations, grounded, traceId}` na língua da sessão, em que **cada `anchorId` existe em `CITABLE_IDS` da evidência daquele recorte** e **cada `citationId` existe no manifesto da biblioteca** e veio no resultado do grounding (provado no dublê por descarte do inventado). Repetir com a mesma evidência devolve `cached: true`, 0 ms, 0 token.
- `SELECT operation, cacheKey, contextHash, anchors FROM mav_context_AiTraces WHERE operation = 'narrative.full'` → `cacheKey = contextHash` (regime cacheável) e `anchors` com as duas listas.
- `POST /ai/requestReport {scope, period, format}` → `AiReports QUEUED` + `Jobs REPORT` na mesma transação; segundos depois `AiReports COMPLETED`, `ObjectRegistry STORED` com `report_ID` preenchido e `sha256` medido; `POST /ai/getReportDownloadUrl` → URL assinada + 1 linha em `ObjectAccessLog`; o `.xlsx` abre com as abas Resumo, Achados, Séries, Fontes e Sobre esta geração; o `.csv` abre com as tabelas.
- `GET /ai/aiFactsheet()` devolve, sem geração, o mesmo conteúdo de `docs/product/FICHA_TECNICA_IA.md`, e `node scripts/gen-ai-factsheet.js --check` → exit 0; trocar o teto de uma operação no registry sem regenerar o documento → exit 1.
- O tenant nunca envia byte de evento à Vector API: `grep -rn "vector" srv/lib/ai/grounding.js` só encontra ingestão a partir de `content/regulatory-library/` (provado por teste que intercepta o cliente HTTP).
- UI: aba Narrativa com resumo, seções, chips de fontes (evidência) e de base regulatória (norma, com o trecho servido pelo perímetro); lista Relatórios com estado e download; diálogo "Sobre a IA" com a ficha. Nenhum outro app com botão de geração (`grep -rln "composeNarrative\|requestReport" apps/*/webapp` → só `ctx-copilot`).

---

## 2. Modelo de dados

Mudança **aditiva**: uma entidade, uma associação anulável, dois valores de enum de artefato, um kind de job. Nenhuma coluna existente muda de tipo ou de semântica (a lição da F4d: reuso de coluna com semântica nova não é aditivo).

```cds
// db/schema.cds — junto de Extractions (§F6), novo bloco IA-F2

/** Estados de um relatório gerado por agente — os mesmos da extração, de propósito. */
type ReportStatus : String(10) enum { QUEUED = 'QUEUED'; RUNNING = 'RUNNING'; COMPLETED = 'COMPLETED'; FAILED = 'FAILED'; }
type ReportFormat : String(4)  enum { XLSX = 'XLSX'; CSV = 'CSV'; }

/**
 * Histórico de relatórios gerados por agente (IA-F2, master §11.6 Rev.11).
 *
 * Uma linha por pedido — nada sobrescreve nada (P10 do master), como
 * `Extractions`. NÃO reusa `Extractions`: os campos dela contam evento e
 * achado por linha de planilha; aqui a unidade é o RECORTE analisado e a
 * narrativa. O que os dois compartilham é o trilho de entrega, não o histórico.
 *
 * `spec` guarda o `AnalysisSpec` APLICADO (o mesmo objeto que vai para
 * `AiTraces.plan` da narrativa): plano + `asOf` + hash é o trio que reproduz o
 * relatório — plano sozinho, reexecutado amanhã, dá números diferentes.
 */
entity AiReports : cuid, managed {
  system        : Association to Systems;         // escopo declarado (os três opcionais)
  source        : Association to Sources;
  matrix        : Association to RuleMatrices;
  windowFrom    : Timestamp not null;
  windowTo      : Timestamp not null;
  format        : ReportFormat not null;
  locale        : String(5) not null;             // língua da narrativa e dos rótulos
  status        : ReportStatus not null default 'QUEUED';
  requestedBy   : String(255) not null;           // dono: visibilidade por dono, como a conversa
  spec          : LargeString;                    // AnalysisSpec aplicado + asOf + contextHash
  trace         : Association to AiTraces;        // a narrativa que o relatório embute (nulo no CSV)
  rowCount      : Integer not null default 0;     // linhas de agregado escritas (declarado no fecho)
  parts         : Integer not null default 0;
  error         : String(1000);
  objects       : Association to many ObjectRegistry on objects.report = $self;   // ASSOCIATION, não Composition (DT-CTX-TRILHA-COMPOSITION-01)
}

// ObjectRegistry — TERCEIRO produtor do ledger (o comentário de db/schema.cds:891-898 ganha a linha):
//   • RELATÓRIO (IA-F2): `report` preenchida, `extraction` e campos de janela nulos.
entity ObjectRegistry : cuid, managed {
  extraction : Association to Extractions;
  report     : Association to AiReports;          // NOVO — anulável
  …
}

type ArtifactType : String(20) enum {
  EVIDENCE_XLSX; CORPUS_NDJSON; ARCHIVE_NDJSON;
  REPORT_XLSX = 'REPORT_XLSX';                    // NOVO — abas: Resumo, Achados, Séries, Fontes, Sobre
  REPORT_CSV  = 'REPORT_CSV';                     // NOVO — só tabelas (Achados + Séries), UTF-8 com BOM
}

type JobKind : String(10) enum { …; REPORT = 'REPORT'; }   // 6 caracteres: cabe no String(10)
```

Chaves de objeto (mesma função única de `tenant-storage.keyFor`, `srv/lib/tenant-storage.js:219`): `t_<hash>/reports/<reportId>/report.xlsx` e `…/report.csv`. `AiTraces` **não muda**: a narrativa usa as colunas que existem — `finding` e `conversation` nulos, `operation = 'narrative.summary' | 'narrative.full'`, `cacheKey = contextHash` (regime cacheável, como `explainFinding`), `plan` = spec aplicado, `anchors` = JSON `{anchorIds, citationIds, dropped}`. Retenção (`srv/lib/retention.js`): `AiReports` entra em `RETENTION_OWNED` com a janela do trace que embute (`RETENTION_FINDINGS_DAYS`, chave `createdAt`), declarada **antes** de `AiTraces`, e `AiTraces` ganha `cascade` para `AiReports.trace_ID` — o histórico nunca sobrevive ao próprio trace, pela ordem e pelo cadeado. Integridade referencial (`srv/lib/referential-integrity.js`): as três associações de escopo (`system`, `source`, `matrix`) são `ANULA`, como as de `AiConversations` — o relatório é registro da camada de IA, não evidência de classificação, e o `spec` gravado preserva os nomes do recorte; `AiReports.trace` e `ObjectRegistry.report` não têm pai gravável por serviço, e a decisão delas é a do expurgo acima. O registro do ledger sobrevive ao relatório expurgado — é `RETENTION_EXEMPT` pelo conteúdo —, com `report_ID` apontando para um histórico que já saiu, como sobrevive aos bytes que o janitor apagou.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `AiTraces` | **Existente** | `db/schema.cds:1021` |
| `AiConversations` | **Existente** | `db/schema.cds:1139` |
| `Extractions` | **Existente** | `db/schema.cds:849` |
| `ObjectRegistry` | **Existente** (ganha `report`) | `db/schema.cds:890` |
| `ObjectAccessLog` | **Existente** | `db/schema.cds:926` |
| `Jobs` / `JobKind` | **Existente** (ganha `REPORT`) | `db/schema.cds:532` / `:57` |
| `ArtifactType` | **Existente** (ganha 2 valores) | `db/schema.cds:799` |
| `AiConsumptionCounters` | **Existente** | `db/schema.cds:985` |
| `AiReports`, `ReportStatus`, `ReportFormat` | **NOVA (criada neste PLAN)** | `db/schema.cds`, bloco IA-F2 |
| `composeNarrative`, `requestReport`, `getReportDownloadUrl`, `aiFactsheet` | **NOVA (criada neste PLAN)** | `srv/ai-service.cds` |
| `srv/lib/ai/grounding.js`, `narrative.js`, `factsheet.js`, `srv/lib/report/*`, `srv/lib/extract/csv.js`, `download.js` | **NOVA (criada neste PLAN)** | caminhos acima |
| `content/regulatory-library/`, `content/regulatory-library.v1.json` | **NOVA (criada neste PLAN)** | raiz, ao lado de `content/rules-manifest.v1.json` |

---

## 3. Arquitetura — decisões

### 3.0 Requisitos enterprise → onde cada um vive

| Requisito | Onde vive nesta entrega |
|---|---|
| Nada afirmado sem evidência; nada citado sem norma | `anchorIds ⊆ CITABLE_IDS` e `citationIds ⊆ grounding` conferidos no perímetro (§3.4-c); descarte contado no trace |
| A norma exibida é a norma, não a paráfrase | O trecho citado é servido do manifesto pelo id (P7); o modelo escolhe o id, o perímetro entrega o texto |
| Documento anexável, com proveniência | Aba "Sobre esta geração": modelo, prompt e versão, `traceId`, `contextHash`, versão da biblioteca, `asOf`, disclaimer |
| Custo governado | Duas operações com linha rica própria; quota diária de relatórios; teto de tokens da IA-F0 intacto |
| Privacidade | Evidência e narrativa passam pelo Redactor (mesmo `catalog-v1`); a biblioteca é conteúdo público do produto — não há o que redigir nela |
| Auditoria | `AiTraces` por narrativa; `AiReports` por relatório; `ObjectAccessLog` por download |
| Transparência (ficha técnica) | Derivada dos registries; publicada como documento e como função sem geração |
| Isolamento de tenant | Evidência sempre no container do tenant; objetos sob o prefixo; a coleção da biblioteca é conteúdo do produto (P2) e **não recebe** dado de tenant — provado por teste de interceptação |
| Extensível aos canais (IA-F7) | Três operações novas no mesmo contrato OpenAPI de skill |

### 3.1 Decisão central — onde a biblioteca regulatória vive, e como chega ao modelo

| Critério | **A — coleção do produto no RG `default`, ingerida da biblioteca versionada no repositório (escolhida)** | B — uma coleção por tenant, no RG `ctx-<tenant>` | C — vector store próprio no banco do produto |
|---|---|---|---|
| Conformidade com a ADR-0012 | grounding gerenciado; só conhecimento estável | idem | **viola d.1** — descartada em uma frase |
| O que a coleção contém | conteúdo do produto, igual para todos | o mesmo conteúdo, N cópias | — |
| Custo por tenant | zero (uma ingestão por versão da biblioteca) | uma ingestão + um deployment de Orchestration por RG (a IA-F0 decidiu chamadas no `default` — `orchestration.js:53`) | — |
| Isolamento | dado de tenant nunca entra (P2); a evidência vem do executor, no container | idem, com custo | — |
| Versionamento | coleção nomeada pela versão do manifesto; troca de versão = coleção nova, a antiga expira | idem, N vezes | — |

**Opção B rejeitada:** paga N ingestões e N deployments para isolar um conteúdo que não é do tenant. **Opção C rejeitada:** viola a ADR-0012 d.1.
**Opção A escolhida.** Invariantes que a protegem: (1) a única fonte de ingestão é `content/regulatory-library/`, e o teste intercepta o cliente HTTP para provar que nenhum outro payload sobe; (2) a coleção chama-se `ctx-reglib-<versão>` e a `versão` vem do manifesto — o hash do manifesto vai nos metadados da coleção, e `ensureRegulatoryLibrary` só ingere quando não encontra coleção com o mesmo hash; (3) o RG por tenant continua reservado ao BYO (ADR-0011 r.2) — a exceção BYO troca destination e RG, e a biblioteca segue o mesmo caminho por ser conteúdo do produto.

**Contrato de terceiro, a medir na ETAPA 0 do PROMPT** (ADR-0020 norma 3; mesma disciplina da probe da IA-F0): a Vector API do Document Grounding (`/v2/lm/document-grounding/vector/collections`, documentos e chunks), o módulo `grounding_module_config` da `orchestration_config` (`type: document_grounding_service`, filtros por `data_repositories`, `input_params`/`output_param`) e o retorno dos resultados do módulo na resposta do `/completion`. Request e response reais são artefato do PROMPT, não presunção de doc; o shape que a doc vigente divergir do medido é o medido que vale.

### 3.2 Tabela de corrida

| Caminho | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|
| `claim` da fila (existente) | 5 s (`WORKER_POLL_INTERVAL_MS`) | `status='QUEUED' AND scheduledAt <= now` — inclui o kind `REPORT` sem mudança | `RUNNING` → `COMPLETED`/`FAILED` no `Jobs` |
| executor `REPORT` (novo) | por job | `AiReports.ID` do payload, `status != 'COMPLETED'` | `AiReports RUNNING` → `COMPLETED` com fecho idempotente (`status != 'COMPLETED'` no predicado, como `exporter.js:628-636`) ou `FAILED` só na tentativa terminal |
| janitor (a)(b)(c) (existente, a (c) estendida) | 10 min (`WORKER_POLICY_INTERVAL_MS`) | (a) e (b) vão pelo registro e independem do produtor — a (b) decide a vida do `PENDING` de relatório pelo job `REPORT` vivo do mesmo `report_ID`; a (c) reconhece a chave pelo layout e ganha o de relatório (`reportIdFromKey`, dona em `AiReports`) | `EXPIRED`; órfão apagado do bucket |
| janitor (d) "extração presa" (existente, estendido) | 10 min | hoje `Jobs.kind IN ('EXPORT','ARCHIVE')` (`janitor.js:93`, `:117`); ganha `REPORT` + `AiReports QUEUED/RUNNING` sem job vivo | `AiReports FAILED` com motivo — sem isto um relatório preso fica `RUNNING` para sempre e a quota diária o conta |
| `ensureRegulatoryLibrary` (novo, lazy) | 1ª narrativa do processo + cooldown 60 s (molde de `ensureResourceGroup`, `resource-groups.js:43-68`) | coleção `ctx-reglib-<v>` com hash do manifesto ausente | coleção criada e ingerida; 409/existente = sucesso idempotente; falha = narrativa segue **sem grounding**, `grounded: false` no resultado e no trace (nunca bloqueia — mesmo princípio do planner) |
| duas instâncias do `srv` garantindo a biblioteca ao mesmo tempo | rara (boot simultâneo) | mesma coleção | o nome é a chave: a segunda recebe conflito e trata como sucesso; dois uploads de chunks idênticos são idempotentes por id de documento |
| metering (IA-F0, dentro de `orchestrate`) | por geração | contadores do período | a run do `REPORT` grava `jobRuns/REPORT` na fronteira do worker (ADR-0040 r.2) e os tokens da narrativa embutida na linha rica `narrative.full` — dois contadores, sem dupla contagem |

Leitura da tabela: o claim (5 s) sempre chega antes do janitor (10 min); o janitor (d) só alcança relatório cujo job **morreu** — é rede de segurança, alcançada apenas nessa janela, e é para isso que existe.

### 3.3 Diagrama (ASCII)

```
NARRATIVA ─ POST /ai/composeNarrative {scope, period, depth} ── AI.Read
   ├─ tx0 (curta): cache? SELECT AiTraces WHERE operation, promptVersion, contextHash, locale ⇒ hit: 0 ms, 0 token
   ├─ tx1 (curta): validateSpec(DEFAULT + period ∩ escopo) → buildScopedContext → evidência + CITABLE_IDS + hash
   ├─ redação da evidência (fora de tx)          ┐
   ├─ ensureRegulatoryLibrary (lazy, cooldown)   │ fora de tx
   ├─ orchestrate(narrative.<depth>,             │   llm + templating + filtering (como hoje)
   │     grounding: {query: temas(evidência)})   │ + grounding_module_config → chunks [reg:<doc>#<n>]
   ├─ envelope JSON {summary, sections[{title,text,anchorIds,citationIds}]}
   ├─ conferência: anchorIds ⊆ CITABLE_IDS · citationIds ⊆ chunks devolvidos · dropped contados
   └─ tx2 (curta): INSERT AiTraces (cacheKey = contextHash; UNIQUE ⇒ perdedor relê o vencedor)
   → NarrativeResult {summary, sections, anchors, citations[{id, ref, excerpt}], grounded, cached, traceId, custo…}

RELATÓRIO ─ POST /ai/requestReport {scope, period, format} ── AI.Read · quota diária
   └─ tx: INSERT AiReports QUEUED + INSERT Jobs {kind: REPORT, payload: {report}}   (mesma tx, como requestExtraction)
        worker claim (5 s) → executor REPORT:
          AiReports RUNNING → composeNarrative(FULL, mesmo cache) → executor: agregados + séries + exemplos
          → registry-first: beginObject(report) → openPart → workbook (5 abas) | csv → markStored (bytes, sha256)
          → AiReports COMPLETED {rowCount, parts, trace} · usage {storageBytes}
   POST /ai/getReportDownloadUrl {report, artifactType} → posse pelo prefixo → URL assinada → ObjectAccessLog
   UI: lista Relatórios (AiReports do dono) · download abre a URL no clique (padrão do ctx-runs)

FICHA ─ GET /ai/aiFactsheet() ── sem geração: factsheet.js lê model-policy + prompts + redactor + manifesto + knobs
      ─ docs/product/FICHA_TECNICA_IA.md = gen-ai-factsheet.js (--check no lint:docs)
```

### 3.4 Da evidência à narrativa — o que o modelo decide e o que o perímetro decide

**a) Evidência: o executor, não o modelo.** A narrativa não tem planner: o recorte é declarado (escopo + período) e o spec é fixo — `DEFAULT_SPEC` com o período, agrupado por `criticality` e por `rule`, mais a série diária e os exemplos, tudo pela porta única `validateSpec` (`analysis-planner.js:829`) e pelo executor (`buildScopedContext`), com `CITABLE_IDS` enumerados. O que vai ao modelo é o mesmo objeto que vai à conversa; a diferença é o prompt e o teto. **Consequência:** a bateria T-PARIDADE da IA-F1c continua sendo a guarda do que o executor executa — a narrativa não acrescenta vista, campo nem operador.

**b) Grounding: consulta derivada, nunca livre.** A consulta ao grounding é montada pelo perímetro a partir dos **temas** da evidência — os nomes das regras e das categorias presentes no recorte (já pseudonimizados onde o catálogo manda) —, não da entrada do usuário. Quem escolhe o que perguntar à biblioteca é código; o modelo recebe os chunks que voltaram. Cada chunk ingerido carrega o prefixo literal `[reg:<docId>#<n>]` no conteúdo e o mesmo id nos metadados: é assim que o modelo consegue citar por id e o perímetro consegue conferir.

**c) Envelope e conferência.** `response_format` com esquema JSON por profundidade (`srv/lib/ai/narrative-form.js`): `narrative_summary` = `{summary, anchorIds[], citationIds[]}`, sem `sections`; `narrative_full` acrescenta `sections[{title, text, anchorIds[], citationIds[]}]` até `AI_NARRATIVE_MAX_SECTIONS`. O perímetro: `anchorIds` fora de `CITABLE_IDS` → descartados; `citationIds` fora do conjunto devolvido pelo módulo de grounding **nesta chamada** → descartados; contagem de descartes no trace (`anchors.dropped`). O resultado exibe, por citação, `{id, ref, excerpt}` — `ref` e `excerpt` vêm do **manifesto**, pelo id, nunca do modelo (P7). Se a resposta do `/completion` não trouxer os resultados do módulo de grounding (shape a medir, §3.1), a conferência degrada para "citação existe no manifesto" e o resultado leva `citationsVerified: false` — declarado, não escondido.

**d) Cache e regime de trace.** `contextHash` = SHA-256 canônico de `{scope, period ancorado no dia UTC, depth, locale, libraryVersion, evidência}`; `cacheKey = contextHash` — a narrativa é cacheável como `explainFinding`: mesma evidência, mesma biblioteca, mesma língua ⇒ mesmo texto sem custo. Biblioteca nova ⇒ hash novo ⇒ miss natural (invalidação estrutural, sem TTL). Dois pedidos simultâneos colidem na UNIQUE e o perdedor relê o vencedor (o molde de `srv/ai-service.js:948-987`). `finding` e `conversation` nulos participam da chave no HANA — comportamento **medido** na IA-F1c (`db/schema.cds:1026-1033`), e é o desejado aqui.

**e) Duas profundidades, duas operações.** `SUMMARY` = resumo executivo (≤ 1.000 caracteres) — a "sumarização" do master; `FULL` = resumo + seções por tema + o que fazer. Operações `narrative.summary` (teto 600) e `narrative.full` (teto 2400), tetos únicos no registry (P6). O relatório embute a `FULL` e reaproveita o cache dela. A narrativa embutida é a do **snapshot vigente** da capacidade; a avaliação dela com modelo real é decisão **adiada**, com sede na `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S3-01` ([CONSOLIDADA §43](../debt/DIVIDA_TECNICA_CONSOLIDADA.md)) e gatilho num PLAN próprio da narrativa, com outro LLM na validação — decisão do operador em 2026-10-18: "concordo com a sugestão, é preferível deixar todas essas pendencias de gating de IA para um plano separado, com testes usando outro modelo LLM para validação". O relatório declara na aba «Sobre esta geração» o que o perímetro mediu da narrativa que embute: `outcome`, `grounded`, `citationsVerified`, `figuresVerified`, prompt e versão, modelo.

**f) Degradações declaradas, nunca silenciosas.** Sem grounding disponível → `grounded: false`, texto sem citações normativas, e o produto antepõe ao resumo a frase que declara a ausência; `FILTERED` → desfecho no resultado, sem trace de output; envelope JSON ilegível, ou cortado no teto de saída (`truncated`), → desfecho `UNREADABLE`, `summary` nulo, listas vazias e a linha gravada fora do cache — o pedido seguinte gera de novo. O executor do relatório trata `UNREADABLE` como `FILTERED`: linha de desfecho no arquivo, sem resumo.

### 3.5 Ficha técnica de IA — derivada, publicada, verificável

A ficha responde "como esta IA funciona" para quem compra e para quem audita: **hospedagem e caminho** (AI Core na conta do provedor, via Orchestration — ADR-0011), **modelo por operação e tetos** (do `model-policy`), **prompts e versões** (do diretório de prompts, com o hash de cada arquivo), **o que é pseudonimizado e como** (`MASKING_PROFILE`, padrões de texto livre, chave por tenant — do `redactor`), **o que entra no contexto e o que nunca entra** (allowlist do catálogo; ADR-0012 d.3), **base regulatória** (versão do manifesto, lista de fontes com referência), **rastro e retenção** (`AiTraces`, o que fica e por quanto tempo), **limites** (knobs de contexto, histórico, quota de relatórios, teto mensal de tokens), **fronteira de ação** (ADR-0010: geração; agência com Change Gate nas fases seguintes), **escopos** (`AI.Read`). Tudo isso já existe como registry ou constante; a ficha é a **projeção** deles.

| Critério | **A — derivada dos registries, gerada e conferida (escolhida)** | B — redigida à mão em `docs/` |
|---|---|---|
| Deriva quando o registry muda | impossível: `--check` reprova | certa: ninguém lembra de atualizar |
| Custo | único (o gerador) | recorrente, a cada operação/prompt/knob novo |
| Serve tela e documento | uma função, dois consumidores | duas redações |

**Opção B rejeitada:** é a costura que a lição do master (aceites por ID apodrecem) acaba de cobrar. **Opção A:** `srv/lib/ai/factsheet.js` exporta `factsheet({ libraryManifest, knobs })` → objeto tipado; `function aiFactsheet()` devolve-o em `/ai` (sem geração, sem custo); `scripts/gen-ai-factsheet.js` renderiza `docs/product/FICHA_TECNICA_IA.md` e, com `--check`, compara — entra em `lint:docs` ao lado do `gen-openapi --check`. A UI mostra a ficha num diálogo "Sobre a IA" e a aba "Sobre esta geração" do relatório carrega o recorte dela que descreve **aquela** geração (modelo, prompt, `traceId`, biblioteca).

### 3.6 Relatório — o job, o artefato, a entrega

- **Pedido** (`requestReport`, `AI.Read`): valida escopo e janela com as mesmas guardas de `requestExtraction` (janela obrigatória e ordenada, teto `AI_CHAT_SPEC_MAX_DAYS`, escopo existente → `ai_scope_not_found`); **quota diária** `AI_REPORT_MAX_RUNS_PER_DAY` (default 10, por tenant, dia UTC, contada em `AiReports` como o teto de extrações conta em `Extractions` — `srv/service.js:3081`) → 429 `quotaExceeded('reportRuns')`; grava `AiReports QUEUED` e enfileira `REPORT` **na mesma transação** (`srv/service.js:3101-3105` é o molde). Sem 409 de "recorte ocupado": dois relatórios do mesmo recorte são dois históricos, e o cache da narrativa faz o segundo custar só o arquivo.
- **Executor** (`srv/lib/report/executor.js`, registrado em `srv/connectors/index.js` como `ARCHIVE` foi — `:93`): honra `ctx.signal` como o exporter (`exporter.js:580-586` explica por quê); `AiReports RUNNING`; a evidência do recorte é montada **uma vez**, pela função que a narrativa exporta (`evidenciaDoRecorte`), e passada a `composeNarrative(FULL)` — sem `req`, `orchestrate` já roda por `{tenant, cds}`, e o dono do trace é quem pediu (`requestedBy`) —: as abas de agregado e o texto narrado leem a mesma evidência, e como a chave do cache da narrativa é a própria evidência, um acerto descreve exatamente as tabelas que o acompanham; a série diária é um segundo recorte do executor determinístico, agrupado por dia, no mesmo instante; o CSV não chama a narrativa nem o modelo (`trace` nulo, zero geração); **registry-first**: `beginObject({report})` → `openPart` com `makeWriter` = workbook (XLSX) ou `createCsvWriter` (CSV) → `markStored`; fecho idempotente e `FAILED` só na tentativa terminal (cópia fiel de `exporter.js:620-670`); `usage: {storageBytes}`.
- **Workbook** (`srv/lib/report/workbook.js`, sobre o `WorkbookWriter` do `excel.js`, generalizado para N abas): `Resumo` (summary + seções, um parágrafo por linha), `Achados` (agregado por criticidade × regra: nível, nome da regra, contagem, e a linha do total do nível), `Séries` (dia × achados — os últimos dias da janela que o executor devolve, teto `MAX_DAY_BUCKETS` = 14, declarado na aba `Sobre`), `Fontes` (âncoras e citações: id, referência, trecho), `Sobre esta geração` (modelo, prompt/versão, `traceId`, `contextHash`, versão da biblioteca, `asOf`, os vereditos do perímetro — `outcome`, `grounded`, `citationsVerified`, `figuresVerified` — e o aviso de texto gerado por IA). O `CSV` leva `Achados` e `Séries` num arquivo só, com BOM e RFC 4180 (`srv/lib/extract/csv.js`, streaming como o NDJSON) — narrativa e fontes ficam de fora por definição do formato, e o contrato diz isso.
- **Entrega** (`getReportDownloadUrl`, `AI.Read`, dono ou `Admin`/`TenantAdmin`): a lógica de `srv/service.js:3120-3233` — validar, só `COMPLETED`, objeto `STORED`, 404/410 pela mesma ordem, **posse pelo prefixo antes de assinar**, `ObjectAccessLog` — sai para `srv/lib/extract/download.js` e passa a ter **dois call sites** (`getDownloadUrl` no `/main` e este no `/ai`). É custo único de costura com recorrência certa (a F6b já é o segundo produtor; este é o terceiro consumidor da assinatura), pago agora que a entrega toca as linhas.
- **Por que `AI.Read` e não `Admin`:** o relatório materializa a evidência agregada que o chat já entrega a esse papel; o que ele acrescenta é um arquivo sob quota e sob a mesma trilha de acesso. Extração continua `Admin` porque entrega **linhas de evento** — outra classe de dado.

### 3.7 A morada do copiloto — decisão (fecha IA-F1 §3.5)

Critérios que a IA-F1 fixou (`done/PLAN_CTX_IA_COPILOTO.md:173`): latência p50/p95, custo médio por geração, taxa de cache-hit e a percepção do operador. O que foi medido: explicação de achado em **2,6–4,8 s** e **~0,9 crédito** (696+208 e 696+156 tokens; `:3`); primeiros turnos de conversa em **2,5–4,8 s**, pior caso **8,1 s** com bifurcação (`docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md:227`); cache-hit só na explicação (diálogo não cacheia por desenho, ADR-0038); o operador usou o app dedicado durante três entregas e fixou a conversa nele (IA-F1c P1).

| Critério | **A — app dedicado (escolhida)** | B — fragment em vários apps | C — híbrido Joule (app + entrada por intenção) |
|---|---|---|---|
| Latência de 2,5–8 s dentro de uma tela transacional | não bloqueia ninguém | bloqueia a tela de trabalho ou vira painel que ninguém espera | idem A |
| Custo ~1 crédito por clique | visível na régua, sob quota | cliques acidentais em N apps | idem A |
| Auditoria e ficha | um lugar | espalhada | um lugar |
| Paridade com canais (IA-F7) | o app é um canal como os outros | fragment não é canal | idem A |

**Decisão: A.** Narrativa, relatório e ficha vivem no `ctx-copilot`. O que C acrescentaria — um **link** de intenção a partir de outro app (por exemplo, "abrir este recorte no copiloto" na página de uma matriz) — é navegação, não superfície de geração, e não fere o invariante 5b; **é decisão do app que a pedir**, no PLAN dele, nunca desta entrega. Invariante que protege a decisão: `grep -rln "composeNarrative\|requestReport\|aiFactsheet\|/ai/" apps/*/webapp` (fora de `dist/`) → só `apps/ctx-copilot/`, guardado na bancada do shell.

### 3.8 Rejeitadas em uma frase

- **Narrativa a partir de pergunta livre ("gere um relatório dos críticos")** — exigiria um canal de intenção no planner, cuja allowlist é de análise; intenção de operar é matéria da IA-F5 (`RuleOpsService`, Change Gate). Aqui o recorte é declarado pela UI, e o chat só **sugere** o botão via `followUps`.
- **Vetorizar achados ou evidência para "narrativa semântica"** — ADR-0012 d.3.
- **Narrativa gerada no pipeline de detecção** — geração é sob demanda, nunca na detecção (ADR-0011 r.6).
- **Relatório síncrono na action** — geração de 2–8 s mais upload em streaming dentro de uma transação HTTP repete a DT-CTX-AI-TX-ABERTA-01 com bytes; a fila única existe para isto (ADR-0016).
- **Reusar `Extractions` para o relatório** — reuso de coluna com semântica nova não é aditivo (lição F4d).
- **`Admin` para pedir relatório** — §3.6, último item.
- **Ficha redigida à mão** — §3.5.
- **Coleção por tenant** — §3.1.

---

## 4. Implementação

### 4.1 `db/schema.cds` — bloco IA-F2

O CDS completo está na §2. Anotações de modelo que acompanham: `AiReports` sem `@assert.unique` (histórico, nunca sobrescreve); `ObjectRegistry.report` anulável, e o comentário do ledger (`:891-898`) ganha o terceiro produtor com a regra de exclusividade: **exatamente uma** de `extraction`/`report`/janela preenchida — provado por teste, não por constraint (o HANA não tem check constraint portável entre os dois dialetos da suíte).

### 4.2 `srv/ai-service.cds` — contrato

```cds
// ══ IA-F2 — narrativa, relatório e ficha ══════════════════════════════════

type PeriodInput { from : Timestamp; to : Timestamp; }   // ancorado no dia UTC pelo perímetro

/**
 * Narra o recorte: resumo executivo (SUMMARY) ou resumo + seções por tema com o
 * que a base regulatória diz e o que fazer (FULL). Sem efeito de estado; o trace
 * é o cache (mesma evidência + mesma biblioteca + mesma língua ⇒ mesmo texto).
 * Toda âncora é conferida contra a evidência; toda citação, contra a biblioteca
 * devolvida pelo grounding NESTA chamada. `grounded=false` diz que a biblioteca
 * não estava disponível e o texto NÃO cita norma — nunca é silencioso.
 */
@(requires: ['AI.Read'])
action composeNarrative(scope : ScopeInput, period : PeriodInput, depth : String(10)) returns NarrativeResult;

type NarrativeResult {
  summary            : LargeString;
  sections           : LargeString;   // JSON [{title, text, anchorIds[], citationIds[]}]
  anchors            : LargeString;   // JSON: SÓ ids conferidos ⊆ CITABLE_IDS
  citations          : LargeString;   // JSON [{id, ref, excerpt}] — ref/excerpt do MANIFESTO, nunca do modelo
  grounded           : Boolean;
  citationsVerified  : Boolean;       // false quando a resposta não trouxe os resultados do módulo (§3.4-c)
  plan               : LargeString;   // spec aplicado + asOf + contextHash (o trio da reprodução)
  cached             : Boolean;
  traceId            : UUID;
  outcome            : String(12);    // OK | FILTERED | UNREADABLE
  code               : String(40);
  message            : LargeString;
  truncated          : Boolean;
  locale             : String(5);
  model              : String(60);
  libraryVersion     : String(20);
  durationMs         : Integer;
  promptTokens       : Integer;
  completionTokens   : Integer;
}

/** Pede um relatório: grava o histórico e enfileira o job REPORT (classe aditiva, §11.4). */
@(requires: ['AI.Read'])
action requestReport(scope : ScopeInput, period : PeriodInput, format : String(4)) returns AiReports;

/** URL assinada do artefato — dono ou Admin/TenantAdmin; cada emissão vira ObjectAccessLog. */
@(requires: ['AI.Read'])
action getReportDownloadUrl(report : UUID, artifactType : String(20)) returns ReportDownloadUrl;
type ReportDownloadUrl { url : String(2000); expiresIn : Integer; artifactType : String(20); sizeBytes : Integer64; }

/** A ficha técnica desta IA — derivada dos registries, sem geração e sem custo. */
@(requires: ['AI.Read'])
function aiFactsheet() returns LargeString;   // JSON tipado (mesmo objeto que gera docs/product/FICHA_TECNICA_IA.md)

/** Histórico de relatórios — do dono; a mesma regra de visibilidade das conversas. */
@readonly
entity AiReports as projection on db.AiReports {
  *, system.ID as systemId : UUID, system.name as systemName : String(120),
  source.ID as sourceId : UUID, source.destinationName as sourceName : String(200),
  matrix.ID as matrixId : UUID, matrix.name as matrixName : String(200),
  trace.ID as traceId : UUID
} excluding { system, source, matrix, trace, objects };
```

`depth` e `format` são `String` com validação no handler (`ai_narrative_depth_invalid`, `ai_report_format_invalid`, 400) — enum no parâmetro de action não sobrevive ao gerador de OpenAPI sem perder o `enum` no contrato (verificar na ETAPA de docs; se sobreviver, promover a enum é mudança aditiva).

### 4.3 `srv/lib/ai/grounding.js` — NOVO

```js
'use strict';
/**
 * grounding.js — a biblioteca regulatória no grounding gerenciado do Orchestration
 * (ADR-0012 d.1/d.2). ÚNICA fonte de ingestão: content/regulatory-library/ via o
 * manifesto gerado. Nenhum dado de tenant passa por aqui — o teste intercepta o
 * cliente HTTP e prova.
 *
 * Coleção: `ctx-reglib-<manifest.version>`, RG `default` (PLAN §3.1). O hash do
 * manifesto vai nos metadados da coleção; `ensureRegulatoryLibrary` só ingere
 * quando não acha coleção com o mesmo hash. Conflito de nome = sucesso.
 */
const MANIFEST = require('../../../content/regulatory-library.v1.json');   // gerado; {version, hash, documents[{id, ref, lang, chunks[{n, text}]}]}
let ultimaGarantia = 0;                                                   // cooldown 60 s (molde de resource-groups.js)

function collectionName(manifest = MANIFEST) { return `ctx-reglib-${manifest.version}`; }

/** Id que o modelo cita e o perímetro confere: `reg:<docId>#<n>`. Vai no conteúdo E nos metadados do chunk. */
function chunkId(doc, chunk) { return `reg:${doc.id}#${chunk.n}`; }

/** Garante a coleção; nunca lança — falha vira `{ready:false, reason}` e a narrativa segue sem grounding. */
async function ensureRegulatoryLibrary({ http, logger }) { /* GET collections → acha por nome+hash → senão cria e ingere documentos com chunks prefixados; cooldown */ }

/** Consulta DERIVADA da evidência (nunca da entrada do usuário): temas = nomes de regra + categorias + criticidades presentes. */
function groundingQueryFor(context, locale) { /* string curta e determinística, ordenada — entra no contextHash */ }

/** Config do módulo para `orchestration_config` — shape a medir na ETAPA 0 (PLAN §3.1). */
function groundingModuleConfig(manifest = MANIFEST) {
  return { type: 'document_grounding_service',
           config: { filters: [{ id: 'reglib', data_repositories: [collectionName(manifest)],
                                 data_repository_type: 'vector', search_config: { max_chunk_count: 8 } }],
                     input_params: ['groundingQuery'], output_param: 'groundingOutput' } };
}

/** Ids de citação presentes no texto devolvido pelo módulo (ou null quando a resposta não os traz). */
function citationIdsIn(groundingOutput) { return groundingOutput == null ? null : [...new Set(String(groundingOutput).match(/reg:[a-z0-9-]+#\d+/g) || [])]; }

/** `{id, ref, excerpt}` do MANIFESTO, pelo id — o texto exibido nunca é o do modelo (P7). */
function citationOf(id, manifest = MANIFEST) { /* lookup; null se desconhecido */ }

module.exports = { collectionName, chunkId, ensureRegulatoryLibrary, groundingQueryFor, groundingModuleConfig, citationIdsIn, citationOf, _resetForTests: () => { ultimaGarantia = 0; } };
```

### 4.4 `srv/lib/ai/orchestration.js` — módulo de grounding opcional

```js
// ANTES (srv/lib/ai/orchestration.js:212, :258-269)
async function orchestrate({ tenant, operation, input, system, history, cds, timeoutMs, logger }) { …
      data: { orchestration_config: { module_configurations: {
        llm_module_config: …, templating_module_config: { template: mensagens(input, system, history) },
        ...(policy.filtering ? { filtering_module_config: policy.filtering } : {}) } } }
// DEPOIS — `grounding` opcional; quando presente, o template carrega o placeholder literal
// `{{?groundingOutput}}` (é o Orchestration que o preenche, não o nosso `render`) e a
// consulta vai em `input_params`. Sem `grounding`, o corpo é byte a byte o de hoje —
// provado por teste de igualdade do payload (retrocompatibilidade da IA-F1/F1c).
async function orchestrate({ tenant, operation, input, system, history, cds, timeoutMs, logger, grounding }) { …
      data: { orchestration_config: { module_configurations: {
        llm_module_config: …, templating_module_config: { template: mensagens(input, system, history) },
        ...(policy.filtering ? { filtering_module_config: policy.filtering } : {}),
        ...(grounding ? { grounding_module_config: grounding.moduleConfig } : {}) } },
        ...(grounding ? { input_params: { groundingQuery: grounding.query } } : {}) }
// O retorno passa a expor `moduleResults` (os resultados dos módulos, se a resposta os
// trouxer) ao lado de `content`/`usage`/`finishReason` — é dali que a narrativa confere as citações.
```

### 4.5 `srv/lib/ai/narrative.js` — NOVO

```js
/**
 * composeNarrative({ tenant, scope, period, depth, locale, cds, db, logger }) → NarrativeResult
 * 1. spec = validateSpec({ ...DEFAULT_SPEC, period, groupBy: ['criticality','rule'] }, { scope, … })  // porta única
 * 2. contexto = buildScopedContext(db, cds, { scope, spec, nowMs })                                    // evidência + CITABLE_IDS
 * 3. query = groundingQueryFor(contexto, locale); hash = hashOf({scope, period(dia UTC), depth, locale, MANIFEST.version, contexto})
 * 4. cache: SELECT AiTraces WHERE operation, promptId, promptVersion, contextHash=hash, cacheKey=hash, locale → hit: devolve
 * 5. lib = await ensureRegulatoryLibrary(); grounded = lib.ready
 * 6. evidênciaRedigida = redigirEvidencia(contexto)   // srv/ai-service.js:636 vira exportação de módulo (custo único)
 * 7. r = await orchestrate({ operation: `narrative.${depth}`, input: render(user, {context, locale}), system, cds, tenant,
 *                            grounding: grounded ? { moduleConfig: groundingModuleConfig(), query } : undefined })
 * 8. env = extrairJson(r.content) → {summary, sections}; anchors = filtrar(env.*.anchorIds ⊆ CITABLE_IDS);
 *    devolvidos = citationIdsIn(r.moduleResults?.grounding); citations = filtrar(env.*.citationIds ⊆ devolvidos ?? manifesto)
 *    citationsVerified = devolvidos !== null; dropped = contagem
 * 9. tx curta: INSERT AiTraces {operation, promptId:'narrative-compose', promptVersion, model, contextHash: hash,
 *    cacheKey: hash, maskingProfile, locale, outcome, output: JSON(env conferido), anchors: JSON({anchorIds, citationIds, dropped, grounded}),
 *    plan: JSON(executedPlan(contexto) + asOf + hash), tokens, durationMs, truncated, createdBy}
 *    — UNIQUE violada ⇒ relê o vencedor (molde srv/ai-service.js:948-987)
 * 10. NarrativeResult com citations = citationIds.map(citationOf)
 */
```

O handler de `composeNarrative` em `srv/ai-service.js` é fino: valida entrada (escopo existente → `ai_scope_not_found`; período ≤ `AI_CHAT_SPEC_MAX_DAYS`; `depth` ∈ {SUMMARY, FULL}), chama o módulo com `req.tenant`/`req.locale`/`req.user.id`, devolve. O executor `REPORT` chama o **mesmo** módulo com `FULL` — um caminho, dois consumidores.

### 4.6 `srv/ai/prompts/narrative-compose.v1.md` — NOVO

Um prompt, duas operações (o `depth` entra como placeholder `{depth}` e muda só a instrução de forma). `# system`: papel (analista de conformidade que escreve para o responsável do tenant), regras absolutas — números **só** dos agregados; toda frase com fato leva `anchorIds`; toda menção normativa leva `citationIds` **dos chunks fornecidos**, e sem chunk fornecido a seção "base regulatória" diz que a biblioteca não estava disponível; nunca inventar norma, artigo ou número; `{locale}`; envelope JSON estrito. `# user`: `CONTEXT:\n{context}\n\nREGULATORY BASIS:\n{{?groundingOutput}}\n\nDEPTH: {depth}`. O placeholder duplo-chaves é do Orchestration; o teste de template garante que ele **permanece literal** depois do `render` (o `render` só substitui `{nome}` de uma chave — `prompt-registry.js:76-79`).

### 4.7 `srv/lib/ai/model-policy.js` — operações novas

```js
// DEPOIS — tetos ÚNICOS no registry (16, 40, 200, 300, 500, 700 já existem):
'narrative.summary': Object.freeze({ model_name: 'gpt-4o-mini',
  model_params: Object.freeze({ max_tokens: 600, response_format: formatoDaResposta('narrative.summary') }),   // esquema de narrative-form.js
  group: 'GENERATION', filtering: CONTENT_SAFETY_ESTRITO }),
'narrative.full': Object.freeze({ model_name: 'gpt-4o-mini',
  model_params: Object.freeze({ max_tokens: 2400, response_format: formatoDaResposta('narrative.full') }),   // esquema de narrative-form.js
  group: 'GENERATION', filtering: CONTENT_SAFETY_ESTRITO }),
```

### 4.8 `srv/lib/ai/factsheet.js` + `scripts/gen-ai-factsheet.js` — NOVOS

`factsheet()` monta `{ generatedFrom: {policyHash, promptsHash, manifestVersion}, hosting, operations[{operation, model, maxTokens, group, filtered}], prompts[{id, version, sha256}], redaction{profile, personalDataKeys(count), freeTextPatterns}, context{allowlist: 'catálogo', maxAttributes, ...}, regulatoryLibrary{version, documents[{id, ref, lang}]}, traces{what, retention}, limits{...knobs}, actionBoundary: 'ADR-0010', scopes: ['AI.Read'] }` lendo `policyOf`/o objeto `POLICY` (exportado como `_all` para leitura), o diretório de prompts, `redactor.MASKING_PROFILE` e `PADROES_LIVRES`, o manifesto e os defaults dos knobs. O script renderiza Markdown determinístico (seções fixas, tabelas ordenadas) em `docs/product/FICHA_TECNICA_IA.md`; `--check` compara byte a byte e reprova com a mensagem "rode `npm run gen:factsheet`". Entra em `lint:docs` (`package.json`) e no self-test obrigatório (`scripts/check-autoprova.js`).

### 4.9 Relatório — `srv/lib/report/executor.js`, `workbook.js`, `srv/lib/extract/csv.js`, `download.js`

- `exporter.js`: `beginObject` e `openPart` recebem `{ extractionId }` **ou** `{ reportId }` e gravam a associação certa; `evidenceKey`/`corpusKey` ganham o irmão `reportKey(prefix, reportId, format)` = `keyFor(prefix, 'reports', reportId, `report.${ext}`)`. Antes/depois no PROMPT; o teste de retrocompatibilidade da F6 (TC-CTX-14/15) segue verde.
- `workbook.js`: `createReportWorkbook(outStream)` → `{ sheet(name, headers) → { addRow }, commit() }` sobre o mesmo `ExcelJS.stream.xlsx.WorkbookWriter`, reaproveitando `cellValue`/`CELL_LIMIT` do `excel.js` (exportados); ordem das abas fixa.
- `csv.js`: `createCsvWriter(outStream, { headers })` → `{ addRow, commit }`, BOM UTF-8, `\r\n`, aspas dobradas, backpressure como `ndjson.js:41`.
- `download.js`: `signArtifact(req, { object, ttlSeconds, naoDisponivel, expirado }, deps)` — o `req` leva tenant e usuário; a linha do ledger já resolvida entra pronta; os dois erros entram como funções porque a extração e o relatório respondem com códigos próprios — com a ordem de guardas de `srv/service.js:3151-3232` (vencimento, posse, assinatura, trilha) intacta, e o knob `presignedTtlSeconds` (`PRESIGNED_TTL_SECONDS`) muda de sede com ela; `getDownloadUrl` passa a chamá-lo (antes/depois no PROMPT, comportamento byte a byte igual — provado pela suíte da F6).
- `janitor.js`: varredura (d) ganha `kind: 'REPORT'` + `AiReports` presos → `FAILED` com motivo; a (b) decide a vida do `PENDING` com `report_ID` pelo job `REPORT` vivo; a (c) reconhece a chave `reports/<id>/…` por `reportIdFromKey` e usa `AiReports` como dona para o grace.
- `srv/connectors/index.js`: `executors.register('REPORT', (job, ctx) => report.executor(job, ctx))`.
- `retention.js`: `AiReports` em `RETENTION_OWNED` (`createdAt`, knob `RETENTION_FINDINGS_DAYS`), ordem: `AiMessages → AiReports → AiTraces → AiConversations`, e `AiTraces` com `cascade` para `AiReports.trace_ID` (o relatório aponta para o trace e morre antes dele, pela ordem e pelo cadeado). `referential-integrity.js`: `AiReports.system`, `.source` e `.matrix` `ANULA` nos três pais (§2). `credit-weights.js`: o kind `REPORT` entra em `jobRuns.byDimension` com o peso do `EXPORT` (5) e em `jobMillis.byDimension` com 1 — `TC-CRD-10` exige a paridade entre os kinds registrados e as duas tarifas; `reportRuns` é o rótulo da quota diária no 429.

### 4.10 Erros e i18n

`ai_narrative_depth_invalid` (400), `ai_report_format_invalid` (400), `ai_report_not_found` (404), `ai_report_forbidden` (403, não é dono nem admin), `ai_report_not_ready` (404 com o status, molde de `artifact_not_available`), `ai_report_expired` (410, molde de `artifact_expired`, com o id do relatório no lugar do da extração), `quota_exceeded` reusado com `reportRuns`. Textos nos três bundles de `_i18n/` (anti-órfão `TC-I18N-3d`).

### 4.11 Knobs (registro em `ENVIRONMENT_PARAMS.md` na mesma entrega)

| Knob | Default | Lido em |
|---|---|---|
| `AI_REPORT_MAX_RUNS_PER_DAY` | `10` | `srv/ai-service.js` (handler de `requestReport`) |
| `AI_GROUNDING_MAX_CHUNKS` | `8` | `srv/lib/ai/grounding.js` |
| `AI_GROUNDING_ENABLED` | `true` | `srv/lib/ai/narrative.js` — kill-switch: `false` ⇒ `grounded:false` sempre, sem tocar a Vector API |
| `AI_NARRATIVE_MAX_SECTIONS` | `6` | `srv/lib/ai/narrative.js` (corta o envelope, conta em `dropped`) |

`AI_CHAT_SPEC_MAX_DAYS` e `AI_CHAT_CONTEXT_MAX_FINDINGS` são reusados como estão.

### 4.12 Conteúdo — `content/regulatory-library/` e o manifesto

Um arquivo por documento normativo, em pt e en: `content/regulatory-library/<id>.<lang>.md` com frontmatter `{id, ref, title, jurisdiction, issuer, lang, sourceUrl, version, effectiveFrom}` e o corpo em seções curtas (o gerador faz o chunking por cabeçalho, ≤ 1.200 caracteres por chunk). Escopo inicial **curado e pequeno** — as fontes que a ADR-0012 nomeia (LGPD, BACEN, CVM, SUSEP, NBC TA) nos artigos que o catálogo de regras hoje toca (autenticação, acesso privilegiado, dado pessoal, trilha de auditoria, retenção) — e mais o catálogo de regras com racional, que já é conteúdo do produto. `scripts/gen-reglib-manifest.js` gera `content/regulatory-library.v1.json` (`version`, `hash`, documentos, chunks com `n` e `text`) e `--check` reprova manifesto defasado (entra em `lint:docs`). **Curadoria é editorial contínua** (ADR-0012, consequência aceita): o `README` do diretório define quem revisa, como versionar (versão nova = coleção nova) e a regra de que texto normativo entra **transcrito com referência**, nunca resumido — o modelo pode resumir na narrativa; a biblioteca, não.

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Request | Esperado |
|---|---|---|---|---|
| TC-IAN-1 | Narrativa FULL happy path | dublê do Orchestration devolvendo envelope válido + `moduleResults.grounding` com 3 chunks | `composeNarrative(scope, 30 d, FULL)` | `summary` + `sections` presentes; `grounded: true`; `citationsVerified: true`; trace com `cacheKey = contextHash` |
| TC-IAN-2 | Âncora inventada é descartada | envelope com `anchorIds` fora de `CITABLE_IDS` | idem | id ausente do resultado; `anchors.dropped ≥ 1` no trace; texto intacto |
| TC-IAN-3 | Citação inventada é descartada | envelope com `citationIds` fora dos chunks devolvidos | idem | id ausente; `excerpt` dos ids válidos é o do **manifesto**, byte a byte (mutação: devolver o texto do modelo → FAIL) |
| TC-IAN-4 | Cache por evidência + biblioteca + língua | 2ª chamada igual; 3ª com `libraryVersion` diferente | idem | 2ª: `cached: true`, 0 ms, 0 token, sem HTTP; 3ª: miss |
| TC-IAN-5 | Biblioteca indisponível | `ensureRegulatoryLibrary` → `ready:false` | idem | `grounded: false`; payload **sem** `grounding_module_config`; prompt recebe a instrução de declarar ausência; nada bloqueia |
| TC-IAN-6 | Resposta sem resultados do módulo | dublê sem `moduleResults` | idem | `citationsVerified: false`; citações validadas contra o manifesto; flag no trace |
| TC-IAN-7 | Nenhum dado de tenant sobe à Vector API (proibitivo) | interceptador do cliente HTTP durante `ensureRegulatoryLibrary` | narrativa num tenant com evidência | todo corpo enviado à Vector API é igual ao manifesto; zero ocorrência de valor de evento/achado |
| TC-IAN-8 | Retrocompatibilidade do `orchestrate` | chamada sem `grounding` | `copilot.chat` como hoje | payload byte a byte igual ao de antes (fixture congelada da IA-F1c) |
| TC-IAN-9 | Concorrência na UNIQUE | dois `composeNarrative` iguais em paralelo | idem | 1 INSERT; o perdedor relê o vencedor; um só custo |
| TC-IAN-10 | SUMMARY vs FULL | dublê reconhece a operação pelo teto (600 × 2400) | dois pedidos | operação certa por `depth`; `depth` inválido → 400 tipado |
| TC-IAN-11 | Placeholder do Orchestration sobrevive ao `render` | template real | `render(user, {...})` | `{{?groundingOutput}}` literal no texto renderizado |
| TC-IAN-12 | Ficha derivada e conferida | registry com uma operação a mais | `aiFactsheet()`; `gen-ai-factsheet --check` | a operação aparece na ficha; `--check` exit 1 até regenerar (mutação) |
| TC-IAR-1 | Pedido de relatório happy path | escopo válido | `requestReport(scope, 7 d, XLSX)` | `AiReports QUEUED` + `Jobs REPORT` com `payload.report`, **na mesma transação** (falha no INSERT do job desfaz o histórico) |
| TC-IAR-2 | Quota diária | `AI_REPORT_MAX_RUNS_PER_DAY=1`, 1 relatório do dia | 2º pedido | 429 `quotaExceeded('reportRuns')`; nada gravado |
| TC-IAR-3 | Executor: registry-first e fecho | dublê de storage com `putStream` | `executor(job)` | `ObjectRegistry PENDING` **antes** do 1º byte, `STORED` com `sizeBytes`/`sha256` medidos; `AiReports COMPLETED` com `rowCount`; `usage.storageBytes` |
| TC-IAR-4 | Workbook com as cinco abas | idem | abrir o buffer com `exceljs` | abas na ordem; aba Fontes com id/ref/excerpt; aba Sobre com `traceId` e versão da biblioteca |
| TC-IAR-5 | CSV | `format: CSV` | idem | BOM + RFC 4180; sem narrativa; `AiReports.trace` nulo |
| TC-IAR-6 | Falha não terminal × terminal | `putStream` rejeita; `attempts < maxAttempts` e depois `=` | executor | `RUNNING` + `error` na 1ª; `FAILED` na terminal; fecho concorrente não re-fecha nem recobra |
| TC-IAR-7 | Download com posse e trilha | `COMPLETED` + `STORED` | `getReportDownloadUrl` | URL do prefixo do tenant; 1 `ObjectAccessLog`; outro tenant → 404 tipado; vencido → 410; `RUNNING` → 404 com status |
| TC-IAR-8 | Visibilidade por dono | dois usuários | `GET /ai/AiReports`; download alheio | cada um vê os seus; download alheio 403, salvo Admin/TenantAdmin |
| TC-IAR-9 | Janitor (d) para relatório | `AiReports RUNNING` sem job vivo | `janitor.sweep` | `FAILED` com motivo; objetos PENDING do relatório apagados |
| TC-IAR-10 | `getDownloadUrl` da extração intacto | suíte da F6 | TC-CTX-14/15 | verde sem alteração (refatoração para `download.js` sem mudança de comportamento) |
| TC-IAR-11 | Retenção e integridade | mapa de expurgo e `referential-integrity` | `test-retention-coverage`, `test-referential-map` | `AiReports` coberta nos dois mapas; ordem antes de `AiTraces` |
| TC-IAR-12 | Evidência partilhada | `evidenciaDoRecorte` + `composeNarrative(FULL, { evidencia })` | executor | o `contextHash` do trace é o mesmo com e sem a evidência passada; a narrativa não remonta o contexto quando o recebe |
| TC-IAR-13 | Janitor (c) reconhece relatório | chave `t_<hash>/reports/<id>/report.xlsx` sem registro, relatório jovem × velho | `janitor.sweep` | jovem: preservada; velho ou sem dono: removida; chave fora dos dois layouts: avisada, não removida |
| TC-IAR-14 | CSV sem geração | `format: CSV` | executor | zero chamadas ao transporte do modelo; `AiReports.trace` nulo; `COMPLETED` com `rowCount` |
| TC-IAN-13 | Isolamento de tenant (proibitivo) | tenant A e B | narrativa e relatório em A | nenhuma linha de B na evidência, no trace ou no prefixo; guarda existente do container |

Mutações declaradas (uma por decisão do §3): M-IAN-1 aceitar âncora fora de `CITABLE_IDS` (TC-IAN-2 cai); M-IAN-2 devolver `excerpt` do modelo (TC-IAN-3); M-IAN-3 `cacheKey` = id da linha (TC-IAN-4 cai: nunca cacheia); M-IAN-4 ingerir a evidência junto do manifesto (TC-IAN-7); M-IAN-5 `render` reescrevendo `{{?…}}` (TC-IAN-11); M-IAR-1 upload antes do `beginObject` (TC-IAR-3); M-IAR-2 assinar sem conferir o prefixo (TC-IAR-7); M-IAR-3 job fora da transação do histórico (TC-IAR-1); M-IAR-4 o CSV chamando a narrativa (TC-IAR-14); M-IAR-5 o executor remontando a evidência em vez de passá-la à narrativa (TC-IAR-12).

### 5.2 Cadeia de observação — narrativa e relatório no DEV

| # | Elo | Fonte de verdade (SQL, OData, log, UI) | Ação se quebrar |
|---|---|---|---|
| 1 | Usuário pede a narrativa de um recorte real | `POST /ai/composeNarrative` → 200 com `grounded: true`, `citations` não vazio, `traceId` | `grounded:false` → `ensureRegulatoryLibrary` (log `[grounding]`), coleção no AI Launchpad |
| 2 | **SQL bruto** — trace com regime cacheável | `SELECT operation, cacheKey = contextHash AS cacheavel, anchors, plan FROM mav_context_AiTraces WHERE ID='<traceId>'` → `narrative.full`, `cacheavel = 1`, `anchors` com `dropped` | `cacheKey` ≠ hash → regime errado no INSERT |
| 3 | Repetição custa zero | 2º `composeNarrative` igual → `cached: true`, `durationMs: 0` | miss → hash instável (relógio, ordem de chaves) |
| 4 | Pedido de relatório | `POST /ai/requestReport` → `{status:'QUEUED'}`; `SELECT kind, payload FROM mav_context_Jobs WHERE payload LIKE '%<reportId>%'` → `REPORT` | job ausente → INSERT fora da transação |
| 5 | Worker executa | log `[report] <id> COMPLETED rows=N bytes=B` em ≤ 60 s | `no_executor_for_kind` → registro em `connectors/index.js` faltando |
| 6 | **SQL bruto** — ledger e fecho | `SELECT status, sha256, sizeBytes, objectKey FROM mav_context_ObjectRegistry WHERE report_ID='<id>'` → `STORED`, chave sob `t_<hash>/reports/` | `PENDING` eterno → `markStored` não rodou |
| 7 | Download auditado | `POST /ai/getReportDownloadUrl` → URL; `SELECT COUNT(*) FROM mav_context_ObjectAccessLog WHERE registry_ID='<obj>'` → 1 | 404 → status; 410 → expirado |
| 8 | Metering | `GET /main/getCreditStatement` → linhas `narrative.full` e `reportRuns`; `SELECT calls, totalTokens FROM mav_context_AiConsumptionCounters WHERE operation='narrative.full'` | linha ausente → operação fora do registry |
| 9 | UI renderiza | aba Narrativa com seções e chips; lista Relatórios com `COMPLETED` e botão de download habilitado; o `.xlsx` abre com 5 abas | chip sem texto → `citationOf` devolveu null |
| 10 | Ficha | `GET /ai/aiFactsheet()` = `docs/product/FICHA_TECNICA_IA.md` (mesmo JSON de origem); diálogo "Sobre a IA" | divergência → `gen-ai-factsheet --check` já teria reprovado |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Shape da Vector API / módulo de grounding diverge da doc | "pronto que não roda" no deploy | ETAPA 0 do PROMPT **mede** (request/response reais como artefato — ADR-0020 norma 3); o código nasce do medido; sem medição, a ETAPA de grounding não começa |
| R2 | Resposta do `/completion` não expõe os chunks do módulo | citação não conferível contra o retorno | `citationsVerified:false` declarado + validação contra o manifesto (§3.4-c); se a medição confirmar ausência, o PLAN registra a limitação na doc de API e a ficha |
| R3 | Biblioteca pequena demais ou desatualizada | narrativa cita pouco, ou cita norma revogada | escopo inicial explícito (§4.12), `effectiveFrom`/`version` por documento, curadoria como processo com dono; a ficha publica a lista |
| R4 | Modelo parafraseia norma no texto da seção | usuário lê "a norma diz X" fabricado | prompt: número/artigo só via `citationIds`; `excerpt` exibido é do manifesto (P7); TC-IAN-3 e mutação |
| R5 | Custo: narrativa FULL a ~1.200 tokens de saída + contexto | ~2–3 créditos por geração | cache por evidência (repetição custa zero), quota de relatórios, teto mensal; régua na tela |
| R6 | Pseudônimo aflorando na narrativa e no relatório | rótulo estável em vez do valor | custo aceito da ADR-0038, como na conversa; o relatório declara na aba Sobre |
| R7 | `REPORT` preso em `RUNNING` conta na quota | usuário sem cota por job morto | janitor (d) estendido (TC-IAR-9); a quota conta `QUEUED/RUNNING/COMPLETED` do dia, não `FAILED` |
| R8 | Refatorar `getDownloadUrl` para `download.js` muda comportamento | regressão na extração | suíte da F6 intacta (TC-IAR-10) + comparação de ordem de guardas no PROMPT |
| R9 | UNIQUE do trace com `finding`/`conversation` nulos no HANA | 409 em produção com a suíte verde | é o comportamento **desejado** aqui (cache); o INSERT trata a violação como na IA-F1; medido no container na ETAPA de runtime |
| R10 | Mtime do OneDrive no build do shell | `check-dist` falso vermelho | re-empacotar (pitfall conhecido) |
| R11 | Texto normativo com direitos autorais | conteúdo da biblioteca | fontes oficiais de domínio público (leis, resoluções, normas técnicas publicadas); a curadoria registra a fonte por documento |

---

## 7. Checklist

- [ ] `grep -c "^entity AiReports" db/schema.cds` → 1; `grep -c "Association to AiReports;" db/schema.cds` → 1; `grep -c "REPORT_XLSX = " db/schema.cds` → 1; `grep -c "= 'REPORT';" db/schema.cds` → 1
- [ ] `grep -n "composeNarrative\|requestReport\|getReportDownloadUrl\|aiFactsheet" srv/ai-service.cds` → 4 declarações; `grep -c "AI.Read" srv/ai-service.cds` cresce em 4 e `xs-security.json` não muda
- [ ] `grep -n "narrative.summary\|narrative.full" srv/lib/ai/model-policy.js` → 2 operações com `max_tokens` 600 e 2400 (únicos: `grep -o "max_tokens: [0-9]*" srv/lib/ai/model-policy.js | sort | uniq -d` → vazio)
- [ ] `grep -n "grounding_module_config\|input_params" srv/lib/ai/orchestration.js` → presentes e condicionais a `grounding`
- [ ] `grep -n "content/regulatory-library" srv/lib/ai/grounding.js` → única fonte de ingestão; `node scripts/gen-reglib-manifest.js --check` → exit 0
- [ ] Guarda E call site: `grep -n "citationIdsIn\|citationOf" srv/lib/ai/narrative.js srv/lib/ai/grounding.js` → definição e uso; `grep -n "CITABLE_IDS" srv/lib/ai/narrative.js` → conferência das âncoras
- [ ] `grep -n "{{?groundingOutput}}" srv/ai/prompts/narrative-compose.v1.md` → 1; TC-IAN-11 verde
- [ ] `grep -n "executors.register('REPORT'" srv/connectors/index.js` → 1; `grep -n "'REPORT'" srv/lib/extract/janitor.js` → varredura (d) estendida
- [ ] `grep -n "signArtifact" srv/service.js srv/ai-service.js srv/lib/extract/download.js` → definição + 2 call sites
- [ ] `grep -n "AiReports" srv/lib/retention.js srv/lib/referential-integrity.js` → presente nos dois mapas; `test-retention-coverage` e `test-referential-map` verdes
- [ ] `grep -n "reportRuns" srv/lib/credit-weights.js srv/ai-service.js` → peso + call site da quota
- [ ] `node scripts/gen-ai-factsheet.js --check` → exit 0; `ls docs/product/FICHA_TECNICA_IA.md` → existe; entrada em `package.json` `lint:docs`
- [ ] `node test/lib/test-ia-narrativa.js` e `node test/lib/test-ia-relatorio.js` → 0 fail; as 8 mutações declaradas discriminando; `npm test` → 0 fail (baseline 79 suítes preservado + 3 novas)
- [ ] OpenAPI regenerado com as 4 operações e `/AiReports`; `docs/api/07_IA_Copiloto.md` com §12–§14 (narrativa, relatório, ficha); `docs/api/requests/ia.http` com os 4 requests; `ENVIRONMENT_PARAMS.md` com os 4 knobs; `npm run lint:docs` → exit 0
- [ ] Shell: `npm run lint` exit 0; bancada com os casos novos; `grep -rln "composeNarrative\|requestReport\|aiFactsheet" apps/*/webapp` (fora de `dist/`) → só `apps/ctx-copilot/`
- [ ] Runtime no DEV: cadeia §5.2 elos 1–10 com output observado; `cf html5-get` do `ctx-copilot` conferido por sha256 contra `dist/`

---

## 8. Ordem de execução

**Decisão de portfólio (PLAN_GUIDE §6):** um PLAN, **três PROMPTs irmãos**, derivados um por vez porque cada um move âncoras que o seguinte cita (o mesmo critério da E3). Regiões disjuntas depois da fundação; a tela consome os contratos dos dois primeiros.

| PROMPT | Escopo | Depende de | Linhas estimadas |
|---|---|---|---|
| **IA-F2a** — [`PROMPT_CTX_IA_NARRATIVA_GROUNDING`](done/PROMPT_CTX_IA_NARRATIVA_GROUNDING.md) — **EXECUTADA e ARQUIVADA em 2026-09-29** | ETAPA 0 de medição da Vector API e do módulo; biblioteca + manifesto + gerador (§4.12); `grounding.js`, `orchestrate` com grounding, `narrative.js`, prompt, políticas, `composeNarrative`, ficha + gerador; baterias TC-IAN-1..12 e 15..19 (unidade) e TC-IAN-13/14 (superfície), com as mutações M-IAN-1..10; docs de API | — | ~650 |
| **IA-F2b** — [`PROMPT_CTX_IA_NARRATIVA_RELATORIO`](PROMPT_CTX_IA_NARRATIVA_RELATORIO.md) — **derivado em 2026-10-18** | schema (§2), `requestReport`/`getReportDownloadUrl`/projeção, executor `REPORT`, workbook, CSV, `download.js`, janitor, retenção e integridade, tarifa, quota; testes TC-IAR-1..14; docs | IA-F2a (a narrativa que o relatório embute) | ~550 |
| **IA-F2c** — frente do `ctx-shell` (exceção abaixo) | `ctx-copilot`: aba Narrativa, lista Relatórios, diálogo Sobre a IA, verbos, i18n, bancada, rebuild; porta de runtime com roteiro máquina × juízo — executado no `ctx-shell`, e nenhuma execução deste repositório edita o shell | IA-F2a + IA-F2b | ~450 |

**Por que esta decomposição:** F2a é a fundação (contrato + grounding — o que mais depende de medição externa); F2b é região disjunta (worker + Object Store) com bateria própria e risco próprio (registry-first); F2c é o consumidor dos dois. **Decomposição rejeitada — um PROMPT só:** ~1.650 linhas com três regiões de risco distintas e uma dependência de contrato externo no meio; a medição da ETAPA 0 travaria o relatório e a tela sem motivo. **Rejeitada também — um PLAN por entregável:** as três compartilham `narrative.js`, o trace e o contrato OpenAPI; seriam três PLANs editando a mesma região (sinal de over-decomposition, §6.2).

**Exceção de transição — o IA-F2c é frente do `ctx-shell`.** Por decisão do operador, registrada como premissa P2 do PLAN de coordenação `pf:docs/work/PLAN_PF_CONSOLIDACAO_CAMADA_DE_TRABALHO.md`, o IA-F2c é exceção à regra de transição que deixa os PLANs e PROMPTs vivos terminarem na regra em que nasceram: este repositório entrega os contratos, e a implementação de frontend é executada no `ctx-shell`. A exceção vale só para o IA-F2c; o IA-F2a e o IA-F2b continuam neste repositório como estão, e nenhuma execução deste repositório edita o shell. Destino, dependências reais e gatilho: §9.

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | **Medir** Vector API + módulo de grounding + retorno de `moduleResults` no Orchestration real (R1/R2); artefato da probe | scratchpad + anexo do PLAN |
| 1 | Biblioteca curada + manifesto + gerador com `--check` (§4.12) | `content/regulatory-library/*`, `content/regulatory-library.v1.json`, `scripts/gen-reglib-manifest.js` |
| 2 | Grounding + orchestrate + política + prompt (§4.3, §4.4, §4.6, §4.7) | `srv/lib/ai/grounding.js`, `orchestration.js`, `model-policy.js`, `srv/ai/prompts/narrative-compose.v1.md` |
| 3 | Narrativa + action + handler (§4.5, §4.2) | `srv/lib/ai/narrative.js`, `srv/ai-service.cds`, `srv/ai-service.js` |
| 4 | Ficha derivada + gerador + documento (§4.8) | `srv/lib/ai/factsheet.js`, `scripts/gen-ai-factsheet.js`, `docs/product/FICHA_TECNICA_IA.md`, `package.json` |
| 5 | Baterias TC-IAN + mutações; docs de API, requests, OpenAPI, knobs | `test/lib/test-ia-narrativa.js`, `test/integration/test-ai-narrative-surface.js`, `docs/api/*`, `docs/runtime/*` |
| 6 | Schema + retenção + integridade + tarifa (§2, §4.9) | `db/schema.cds`, `srv/lib/retention.js`, `referential-integrity.js`, `credit-weights.js` |
| 7 | Pedido, executor, workbook, CSV, download, janitor, registro (§4.9) | `srv/lib/report/*`, `srv/lib/extract/csv.js`, `download.js`, `exporter.js`, `janitor.js`, `srv/connectors/index.js`, `srv/service.js`, `srv/ai-service.*` |
| 8 | Baterias TC-IAR + mutações; docs | `test/lib/test-ia-relatorio.js`, `docs/api/*` |
| 9 | IA-F2c, frente do `ctx-shell` (exceção acima): app (§9), bancada, rebuild de `dist/` e porta de runtime, executados lá; nenhuma execução deste repositório edita o shell | `ctx-shell:apps/ctx-copilot/*`, `ctx-shell:tools/test-verbos-runtime.js` |
| 10 | Registries de DT (o que sobrar, nos dois no mesmo ato) e rodada de validação deste repositório vs baseline; a validação do shell é da frente do shell | `docs/debt/*` |

---

## 9. Frontend — app UI5

> **Destino — executado no `ctx-shell`.** O IA-F2c é executado no `ctx-shell`, por um PLAN de coordenação em `pf` e um PLAN da frente no shell (exceção do §8). O PLAN da frente basta para executar sem ler o código deste repositório e reaproveita a especificação funcional desta seção (§9.1 a §9.8), sem transcrevê-la inteira.
>
> **Dependências reais.** Do IA-F2a, já entregues: `composeNarrative` e `aiFactsheet`, documentados no [07_IA_Copiloto.md](../api/07_IA_Copiloto.md) §12 e §13. Do IA-F2b, ainda inexistentes no serviço e no documento: `requestReport`, `getReportDownloadUrl` e `AiReports`.
>
> **Gatilho para abrir a coordenação do IA-F2c.** `ls docs/work/done/PROMPT_CTX_IA_NARRATIVA_RELATORIO.md` existe, e os cinco contratos — `composeNarrative`, `aiFactsheet`, `requestReport`, `getReportDownloadUrl` e `AiReports` — estão no [07_IA_Copiloto.md](../api/07_IA_Copiloto.md) e no `docs/api/openapi/ai-assist.v1.json`.

### 9.1 Posicionamento

| Campo | Valor |
|---|---|
| **Shell** | `mav-context-engine-shell` (Work Zone do assinante e standalone) — app EXISTENTE `ctx-copilot`, estendido no lugar (P1, §3.7) |
| **Justificativa** | é a morada decidida; público = quem já conversa com o copiloto (`AI.Read`); a régua, a auditoria e a ficha ficam num só lugar |
| **Serviços consumidos** | `/ai` (`composeNarrative`, `requestReport`, `getReportDownloadUrl`, `aiFactsheet`, `AiReports`) + `/main` (`Systems`, `Sources`, `RuleMatrices` — seletores existentes) |
| **Roles** | `AI.Read` (tudo); `Admin`/`TenantAdmin` só para baixar relatório alheio — herdadas das collections existentes |
| **App de referência** | o próprio `ctx-copilot` (barra de escopo, `service/Api.js`, `StatsDialog`); o download segue o padrão do `ctx-runs` (`ext/ExtractionActions.js:331-361`: abrir a janela **no clique**, pedir a URL, navegar, tratar 410 com refresh) |

### 9.2 Escopo do app

Narrar o recorte selecionado (SUMMARY primeiro, FULL sob demanda), com chips de evidência e de base regulatória; pedir relatório do recorte (XLSX/CSV) e acompanhar/baixar na lista Relatórios; ler a ficha técnica. **Fora de escopo:** botão de geração em qualquer outro app (P1; link de intenção é decisão do app que o pedir); relatório a partir de pergunta livre (§3.8); exportação de conversa (fica com a auditoria de conversas, porta própria do `/ai`); administração da biblioteca regulatória (é conteúdo do repositório, sem tela).

### 9.3 Integração com backend

`composeNarrative {scope, period, depth}` → `NarrativeResult` (a UI lê `summary`, `sections` como JSON, `citations` já com `ref`/`excerpt`, `grounded`, `citationsVerified`, `cached`, `truncated`, custo). `requestReport {scope, period, format}` → linha `AiReports` (a UI insere na lista e faz polling de `status` a cada 5 s enquanto `QUEUED/RUNNING`, teto de 2 min, depois "atualizar"). `getReportDownloadUrl {report, artifactType}` → `{url, expiresIn}`. `aiFactsheet()` → JSON. `AiReports?$orderby=createdAt desc&$top=50&$select=…` sem `spec` (LargeString — a lição da DT-CTX-AI-LEITURA-SEM-TETO-01). Erros: `ai_report_format_invalid`/`ai_narrative_depth_invalid` não acontecem pela UI (valores fechados), `quota_exceeded` → faixa com o teto do dia, `ai_scope_not_found` → refresh dos seletores, `artifact_expired` → refresh da lista. Doc de referência: `docs/api/07_IA_Copiloto.md` §12–§14.

### 9.4 UX

```
┌ Copiloto MAV Context ───────────────────────────────────────────────────────┐
│ [Sistema ▾][Conector ▾][Matriz ▾]  [Conversa][Narrativa][Relatórios] (ⓘ Sobre a IA)│
├──────────────────┬──────────────────────────────────────────────────────────┤
│ CONVERSAS        │ NARRATIVA · IAS Produção · últimos 30 dias  [período ▾]  │
│ ▸ …              │ ┌ Resumo executivo ───────────────────────────────────┐  │
│                  │ │ 1.284 achados, +37% sobre o período anterior; três  │  │
│ ──────────────── │ │ padrões concentram 80%…          [Ler narrativa ▸]  │  │
│ RELATÓRIOS       │ └─────────────────────────────────────────────────────┘  │
│ ● 24/09 IAS xlsx │ ▾ Falhas de autenticação                                  │
│   COMPLETED [⤓]  │   texto…  Evidência: (agg:criticality:HIGH)(rule:…)       │
│ ○ 24/09 LGPD csv │   Base regulatória: (LGPD art. 46 ▸)(BACEN 4.893 art. 3 ▸)│
│   RUNNING ⟳      │   ▸ LGPD art. 46 — "Os agentes de tratamento devem…"      │
│                  │ ⓘ Biblioteca v1 · gerado por IA · verificado 12/12 fontes │
│ [Gerar relatório]│ [Ler narrativa completa] [Gerar relatório deste recorte] │
└──────────────────┴──────────────────────────────────────────────────────────┘
```

Aba Narrativa: cabeçalho com o escopo e um seletor de período (7/30/90 dias, ou datas); primeiro carrega SUMMARY; "Ler narrativa completa" pede FULL; seções como painéis expansíveis; sob cada seção, chips de evidência (âncoras — clique mostra o item da evidência, como na conversa) e chips de base regulatória (citações — clique abre o **trecho do manifesto** com referência e fonte, nunca texto do modelo); rodapé fixo com `grounded`/`citationsVerified` em linguagem de gente ("12 fontes normativas conferidas" / "biblioteca indisponível nesta geração — o texto não cita norma"), `cached`, custo e disclaimer de IA. Lista Relatórios na coluna esquerda, abaixo das conversas: uma linha por relatório (data, escopo, formato, estado, ícone de download habilitado só em `COMPLETED`); "Gerar relatório" abre um diálogo curto (recorte atual, período, formato XLSX/CSV, aviso de custo e de quota restante); polling enquanto em voo. "Sobre a IA": diálogo com a ficha (seções em `Panel`s: hospedagem, modelos e limites, prompts, pseudonimização, base regulatória, rastro e retenção, fronteira de ação), botão "copiar". Textos i18n pt/en; sem seletor de idioma (P5).

### 9.5 Fluxo inicial do usuário

1. `myScopes` → sem `AI.Read` = tela de bloqueio (padrão v1). 2. Seletores carregados (já existem); aba padrão continua Conversa. 3. Ao abrir Narrativa: `composeNarrative(SUMMARY)` do recorte atual e período padrão de 30 dias; "pensando…" com botão travado em voo. 4. Lista Relatórios: `AiReports` do dono, 50 mais recentes. 5. Idioma: nenhuma ação (sessão).

### 9.6 Regras de negócio e permissões por role

| Role | Pode ver | Pode executar | Restrições |
|---|---|---|---|
| `AI.Read` (dono) | narrativa de qualquer recorte que possa ver; seus relatórios; a ficha | narrar, pedir relatório (sob quota), baixar os seus | `Gerar relatório` desabilitado com tooltip quando a quota do dia acabou (a UI esconde; quem barra é o 429) |
| + `Admin`/`TenantAdmin` | idem | baixar relatório alheio pela porta de auditoria quando ela existir | a lista deste app continua **do dono** (regra do `/ai`, `srv/ai-service.cds:254-256`) |

Ciclo de vida do relatório: `QUEUED → RUNNING → COMPLETED | FAILED`; `FAILED` mostra `error` truncado e o botão some; `COMPLETED` com objeto `EXPIRED` → download responde 410 → a linha marca "expirado".

### 9.7 Arquivos e integração no shell

Modificar: `apps/ctx-copilot/webapp/view/Copilot.view.xml` (aba Narrativa, seção Relatórios, botão Sobre), `controller/Copilot.controller.js`, `service/Api.js` (quatro verbos novos + leitura de `AiReports`), `i18n/i18n{,_en}.properties`, `css/style.css`. Criar: `view/fragments/NarrativeSection.fragment.xml`, `RequestReportDialog.fragment.xml`, `CitationPopover.fragment.xml`, `FactsheetDialog.fragment.xml`. Sem manifest/rota/tile novos. Rebuild `dist/` + `.mtar` na entrega (R10); deploy e prova no artefato servido pelo executor (norma 1.7.0).

### 9.8 Verificação do frontend

- [ ] Bancada: SUMMARY na abertura e FULL sob demanda (operação certa por `depth`); chips só com âncoras/citações conferidas e o trecho da citação vindo do resultado, nunca de texto local (mutação: montar chip de citação com texto do modelo → FAIL); `grounded:false` renderiza o aviso; relatório: diálogo → `requestReport` com o recorte exibido; polling para em `COMPLETED/FAILED`; download abre a janela no clique e trata 410; quota esgotada desabilita com tooltip; ficha: o diálogo lê `aiFactsheet` uma vez por sessão
- [ ] `check-i18n` pt×en; `check-http-lang`; `check-registros-servidos` (formato/depth vêm do contrato, não de lista local — os dois valores fechados entram como itens de `Select` com chave literal e caso na bancada); `check-modelo-sem-leitor` e o `TC-E3-49`-equivalente para as decorações novas (`_citationText`, `_statusText`) — lição da E3c
- [ ] Nenhum outro app com verbo de geração: `grep -rln "composeNarrative\|requestReport\|aiFactsheet" apps/*/webapp` (fora de `dist/`) → só `ctx-copilot` (guardado na bancada)
- [ ] Porta de runtime: build RC 0, deploy RC 0, artefato do app-host por sha256; roteiro de tela dividido em **prova de máquina** (a narrativa responde; o relatório fecha e baixa; a ficha iguala o documento) e **juízo do operador** (legibilidade da narrativa, utilidade das cinco abas, densidade dos chips) — só o juízo e os itens `aguarda degrau 4` viram `DT-VALIDATION-RUNTIME-PENDING-IA-F2C-01`
