# PLAN — Conector `CF_EVENTS`: 2º leitor pull (audit events do Cloud Foundry) e prova da arquitetura aditiva

**TL;DR:** Entrega o conector `CF_EVENTS` — leitura paginada dos audit events da Cloud Foundry API v3 da org do assinante — promovendo a `available` as três entradas `planned` do catálogo, pela porta única prometida desde a F4: entrada em `readers.js` + mapper no `normalize.js` + probe no `check.js`, com o executor SCAN, o worker, o watchdog e os apps intactos. A entrega é também uma **prova de arquitetura encomendada pelo operador**: o caminho natural de um conector novo deve ser 100% **aditivo** (arquivos novos + entradas em registries fechados + dado de catálogo), e o critério é executável por `git diff` (§7). Junto vêm as modificações legítimas e enumeradas: a **guarda de troca de tipo sob fonte em uso** (dívida pré-registrada do ROTEIRO §4.5c que só o 2º leitor destrava), a prova pendente "registry com 2 fontes ativas no mesmo ciclo" e o **fecho da costura semiaberta que o próprio critério encontrou** — a união do vocabulário em `rule-attributes.js` passa a derivar do registry `FIELD_LISTS`, com paridade estrutural: a PRÓXIMA fonte não reescreve linha nenhuma ali.
**Status:** Executado *(aprovado em 2026-09-01; executado e validado em runtime no DEV em 2026-09-02)*
**Dependências:** [ADR-0023](../../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) (destination `MAV.*` na subaccount do assinante) · [ADR-0027](../../architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md) (catálogo, `availability`) · [ADR-0029](../../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) (regra 6 já nomeia `CF_EVENTS` como fonte outbound sem túnel) · [ADR-0034](../../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md) (vocabulário por lista fechada; regra 2 — campos entram com o conector dono) · [PLAN_CTX_INGESTAO](PLAN_CTX_INGESTAO.md) (F4, Executado — o molde) · [PLAN_CTX_OCP_MOTOR](PLAN_CTX_OCP_MOTOR.md) (registry de leitores; R4 = a guarda que esta frente herda) · harvest §1.5-① do [PLAN_CTX_MASTER](../PLAN_CTX_MASTER.md) (o conector do Sentinel "pronto-para-adaptar")
**Escopo:** Service (`srv/connectors/`) | Catálogo (dado) | Testes | Docs. **Sem schema change; sem app novo; sem endpoint novo; sem env var nova.**
**Arquivos afetados:**
- `srv/connectors/cf-events.js` — **NOVO**: leitor `CF_EVENTS` no contrato `readWindow`, adaptado de `sentinel/srv/lib/connectors/cf-events-connector.js` (validado em produção)
- `srv/connectors/readers.js` — +1 import, +1 entrada no `READERS` (só adições)
- `srv/connectors/normalize.js` — +`CF_FIELDS` (vocabulário fechado), +`deriveCfEventType`, +`mapCfEvent`, +1 entrada no `MAPPERS`, +exports (só adições)
- `srv/connectors/check.js` — +1 import, +1 entrada no `PROBES` (só adições)
- `srv/lib/errors.js` — +factory `connectorTypeChanged` (só adição)
- `srv/lib/rule-attributes.js` — 2 linhas reescritas (`:26` import, `:43` união) **pela última vez**: a união literal `[...NORMALIZED_FIELDS, ...S4_FIELDS]` vira derivação do registry `FIELD_LISTS` — costura semiaberta descoberta pelo critério da prova e FECHADA nesta frente (§3.3-10)
- `srv/connectors/scan.js` — **guarda R4 herdada** (pin do tipo na fonte + comparação): inserção de ~8 linhas após a resolução do tipo — a única mudança em módulo antigo, pré-registrada em `docs/ROTEIRO_IMPLEMENTACAO.md:209`
- `db/schema.cds` — ajuste do comentário da coluna `Sources.connectorType` (`:190-192`): a semântica "push apenas" ganha o pin do pull; **nenhuma coluna nova**
- `srv/catalog/system-types.v1.json` — flip `planned`→`available` nas 3 entradas `CF_EVENTS` + `destinationRecipe` em cada + bump `catalogVersion` (dado: é o interruptor de ativação desenhado pelo ADR-0027)
- `test/lib/test-cf-events.js` — **NOVO**: leitor + mapper + probe (unit, por injeção)
- `test/integration/test-cf-second-reader.js` — **NOVO**: 2 fontes ativas no mesmo ciclo + discriminador da guarda R4
- `test/lib/test-system-types.js:115` — a asserção que pina o estado atual (`isAvailable('CF_EVENTS') === false`) inverte — modificação prevista, teste de estado
- `test/lib/test-rule-vocabulario.js` — a união literal (`:218`) e a contagem pinada do catálogo (`:291-292`, hoje 30) acompanham o vocabulário novo — modificações previstas, testes de estado
- `docs/api/05_Autorizacao_e_Onboarding.md:63` — exemplo do catálogo sai de `planned` (mesma janela, PLAN_GUIDE §5.2)
- `docs/operations/runbooks/` + `docs/standards/pitfalls.md` — receita da destination CF, armadilha do 200-vazio (RBAC) e do timestamp sem ms
- `docs/ROTEIRO_IMPLEMENTACAO.md` §4.5c/§4.5d e `PLAN_CTX_MASTER.md` §8 — estado da frente

> ### ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-09-02
>
> **Entregue e provado.** O conector `CF_EVENTS` ingere de verdade: `[cf-events] janela [2026-09-01T02:46:08Z → 2026-09-02T02:46:08Z] org=abc7a55d-…: **450 registro(s) em 3 página(s)**` e `[scan] … connector=CF_EVENTS pages=3 records=450 inserted=450 deduped=0 budget=117` — o caminho **multi-página** exercitado contra a API real, que a F4 nunca conseguira observar. Em `Events`, 450 linhas com 28 tipos distintos e o vocabulário `CF_FIELDS` inteiro, sem nenhuma chave fora dele. As **duas pendências que o ROTEIRO §4.5c reservou ao 2º leitor** fecharam: o pin da guarda R4 (`connectorType=CF_EVENTS` na fonte nova e `AUDITLOG` na antiga, esta gravada pelo **worker real** no primeiro ciclo natural) e **duas fontes ativas no mesmo ciclo**, cada uma no seu leitor, com watermarks independentes. Catálogo promovido nas 3 entradas; `npm test` 57 suítes / 56 pass / 1 fail (o `TC-CRD-12` pré-existente); 6/6 mutações discriminadas.
>
> **A prova de arquitetura (P1) passou — com uma exceção medida, e é ela que ensina.** Registries com **0 remoções**; `srv/worker/`, `job-queue`, `classifier`, `watchdog`, `push`, `ingest`, `archive` e `destinations` **intactos**; `db/schema.cds` só em comentário; **0 arquivos** do shell. A exceção foi `srv/service.js`: o §4.5 mandou **reusar** `Sources.connectorType` para o pin argumentando que a coluna "já significa tipo vinculado" — e estava errado. Ela significava *declaração de fonte push*, e o guard de regime do service lia exatamente assim; depois do pin, **toda fonte pull ficaria ineditável**. Uma revisão adversarial (66 agentes; 20 achados, 8 confirmados) pegou o defeito, que a minha própria leitura da suíte havia deixado passar — o caso `TC-CRD-9` já estava vermelho escondido atrás de uma falha pré-existente conhecida. Lição, agora normativa em [pitfalls §4.18](../../standards/pitfalls.md): **reusar coluna com significado novo não é aditivo** — o custo aparece em quem já a lia, e o teste que revela é o que exercita a escrita DEPOIS da mudança de estado.
>
> **O que a execução ensinou sobre ESTE PLAN.** (1) A posição do pin do §4.5 estava errada: pinar antes de ler enfraquecia o `TC-PORT-15` e vinculava fonte numa varredura que ainda podia falhar — a comparação ficou onde estava e só a **escrita** desceu para o fecho, ao lado do watermark que ela protege. (2) A costura semiaberta que o §3.3-10 mandou fechar (`FIELD_LISTS`) tinha uma irmã que o PLAN não viu: a `CANONICAL_TABLE`, de onde saem os **domínios publicados** de `category`/`eventType` — sem entrada CF, o construtor de regras excluía 100% dos eventos do conector recém-entregue. (3) O bloqueio de runtime que parecia permissão do CF era **cadastro**: `URL` e `tokenServiceURL` da destination apontavam para landscapes diferentes, e a receita do próprio catálogo induzia o erro (corrigida). (4) A cota de tier da F8a barrou a criação da fonte no plano FREE — o "caminho do operador" previsto no `lifecycle.js:53` resolveu sem redeploy, exatamente como a F8a prometia.
>
> **Sucessor:** o **pack de conteúdo CF** (§3.3-8), que traz as regras e faz o motor casar sobre este dado — hoje a classificação fica adiada por não haver matriz ativa, comportamento desenhado da `DT-CTX-ATIVACAO-CLASSIFICACAO-01`.

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Prova de arquitetura (pedido do operador, 2026-09-01):** se o CTX foi bem desenhado, um conector novo é só ADITIVO — não modifica nem remove código dos módulos antigos | O critério vira item de validação executável (§7): allowlist fechada de arquivos + `git diff` sem linha removida nos registries. Se o caminho natural exigir modificar módulo antigo além do enumerado aqui, **isso é finding de arquitetura a registrar, nunca a silenciar** |
| P2 | A integração de referência é a do Sentinel (`cf-events-connector.js`, produção desde 2026-04) — harvest §1.5-① do master: "levar quase intacto; trocar credencial embutida por Destination `MAV.*`" | Cópia ADAPTADA na frente dona, nunca import cross-repo (`grep -rn "sentinel/" srv/` → 0); os contratos do CF API herdados como MEDIDOS lá são **re-medidos pela probe bloqueadora da ETAPA 0** do PROMPT (norma 3 do ADR-0020; P8 da F4) |
| P3 | O contrato `readWindow` é **implementado, nunca alterado** (`srv/connectors/readers.js:9-13`) | O leitor CF recebe a destination JÁ RESOLVIDA e devolve `{records, pages, total, truncated}`; orçamento consumido ANTES de cada página; `CONNECTOR_MAX_PAGES` com `truncated=true` quando o teto corta com página pendente |
| P4 | Destination na subaccount do ASSINANTE com contrato `MAV.*` (ADR-0023); o escopo da org CF entra como Additional Property **`MAV.cfOrgGuid`** | Divergência deliberada do Sentinel (que usa `cfOrgGuid` cru): tudo que é contrato do produto vive no namespace `MAV.*`. O leitor a extrai via `additionalProperties(destination)` (`srv/lib/destinations.js:321-326`) — contrato `readWindow` intacto |
| P5 | Vocabulário por lista fechada (ADR-0034); regra 2: os campos das fontes CF ("`cfEventType`, `actor.guid`, `target.*`") "entram com os conectores donos" — [PLAN_CTX_MOTOR_VOCABULARIO](PLAN_CTX_MOTOR_VOCABULARIO.md) P5/§0.1 | `CF_FIELDS` nasce aqui, desenhado contra o estoque medido de regras `_CF_EVENTS` do seed do Sentinel (13 regras; campos: `category`, `cfEventType`, `actor.guid`, `target.guid`, `target.name`). O **flatten dinâmico de `data.*` do Sentinel é rejeitado** — chave fora da lista é estruturalmente impossível |
| P6 | GET-only estrutural (P6 da F4; TC-CTX-23a varre `srv/connectors/` inteiro automaticamente) | O arquivo novo entra no pente da suíte sem ninguém editá-la |
| P7 | A guarda de troca de tipo sob fonte em uso é **pré-condição registrada do 2º leitor** (`docs/ROTEIRO_IMPLEMENTACAO.md:209`; `done/PLAN_CTX_OCP_MOTOR.md:377` R4) — e com 2 leitores ela deixa de ser inerte | Entra NESTA frente (invariante 11 satisfeita: o consumidor agora existe). É a única mudança em módulo antigo, e é **inserção pura** (§4.5) |
| P8 | A prova "registry com 2 fontes ativas no mesmo ciclo" migrou para a frente do 2º leitor (`docs/ROTEIRO_IMPLEMENTACAO.md:215`) | Caso de integração dedicado (TC-CFE-12) + elo da cadeia de observação em runtime |
| P9 | Operações git são exclusivas do operador humano (PLAN_GUIDE §5.4) | Nenhuma etapa/checklist prescreve git de escrita; `git diff`/`git status` aparecem apenas como **medição de leitura** do critério P1 |

### 0.1 Correção de premissa herdada

O harvest §1.5-① (master `:99`) diz "levar quase intacto". A leitura integral do fonte desmente em 2 pontos que viraram decisão (§3.1): **(a)** o conector do Sentinel **não marca truncamento** — atingir `maxPages` com `pagination.next` pendente retorna `{pages, total}` normal (`cf-events-connector.js:139,190-191`), exatamente o defeito DET-3/F-5 que o contrato do produto existe para impedir; **(b)** falha de parse do `next.href` encerra o loop **em silêncio** (catch vazio, `cf-events-connector.js:182-184`) — janela dada como completa sem estar. As duas semânticas são corrigidas na adaptação, não herdadas.

---

## 1. Contexto

### 1.1 Estado atual

- O registry de leitores tem UM tipo: `READERS = { AUDITLOG }` (`srv/connectors/readers.js:22-24`). O executor SCAN despacha pelo registry sem literal de tipo (`srv/connectors/scan.js:160-166`) — OCP entregue pela frente OCP_MOTOR, mas **nunca provado com 2 leitores** (`docs/ROTEIRO_IMPLEMENTACAO.md:215`).
- O catálogo promete `CF_EVENTS` como `planned` em TRÊS tipos de sistema — `BTP_SUBACCOUNT` (`srv/catalog/system-types.v1.json:81-93`), `IAS` (`:146-158`) e `CPI` (`:198-210`) — todas sem `destinationRecipe`. `planned` nunca cria fonte: o backend recusa com `connector_not_available` 422.
- A paridade dos registries é estrutural e **derivada**: `IMPLEMENTED_CONNECTOR_TYPES = READERS ∪ PUSH_TYPES` (`srv/connectors/index.js:46-48`); `Object.keys(PROBES) ≡ IMPLEMENTED` (TC-F7-13a, `test/lib/test-source-check.js:113-119`); `MAPPERS ≡ IMPLEMENTED` (TC-OCP-3, `:130-154`). Registrar um leitor sem mapper/probe quebra a suíte sozinho.
- O Sentinel opera em produção o conector equivalente (`sentinel/srv/lib/connectors/cf-events-connector.js`, 194 linhas): `GET /v3/audit_events` com `organization_guids`, `per_page=200`, `order_by=created_at`, `created_ats[gte/lte]` sem milissegundos, paginação por `pagination.next.href`. Runbook maduro (`CF_EVENTS_ONBOARDING.md`): destination `OAuth2Password` com client público `cf`, papel mínimo Org Auditor, e a armadilha do **200-com-zero-eventos** quando falta papel (falha RBAC silenciosa).
- O motor já esperou por isso: 13 regras `_CF_EVENTS` do seed do Sentinel ficaram fora do vocabulário "até o conector dono chegar" (`done/PLAN_CTX_MOTOR_VOCABULARIO.md:29,35`).

### 1.2 Problema

Sem o conector, o catálogo carrega promessa sem entrega (3 entradas `planned`), o cliente BTP não enxerga o ciclo de vida de apps e serviços (deploy, restart, bind/unbind, escala, ssh — justamente o que o Audit Log API **não** cobre, medido no Sentinel: `audit.service_key.create`, `audit.app.ssh-*` etc.), e duas pendências registradas do ROTEIRO seguem abertas porque só o 2º leitor as destrava: a guarda de troca de tipo (hoje uma troca de `MAV.connectorType` na destination sob fonte em uso cairia em `connector_not_available`; com 2 leitores passaria a **despachar outro leitor com o mesmo watermark, em silêncio**) e a prova do registry com 2 fontes no mesmo ciclo. Além disso, a promessa central da arquitetura — "fonte nova entra por UMA porta, sem editar o executor" (`srv/connectors/readers.js:5-7`) — nunca foi exercitada por uma entrega real pós-desenho. O operador pediu que esta entrega **seja** essa prova.

### 1.3 Objetivo (verificável)

1. Wizard cria uma fonte apontando uma destination `MAV.connectorType=CF_EVENTS` + `MAV.cfOrgGuid=<guid>`; `checkSourceDestination` responde `ok:true, connectorType:'CF_EVENTS'`.
2. O ciclo SCAN colhe audit events reais da org CF do DEV: `SELECT` bruto em `Events` mostra linhas com `eventType` `cf.*` e `normalized` só com chaves de `CF_FIELDS`.
3. **Duas fontes ativas no mesmo ciclo** (uma `AUDITLOG`, uma `CF_EVENTS`), cada uma lida pelo seu leitor, watermarks independentes avançando.
4. Trocar o `MAV.connectorType` da destination sob fonte em uso faz o scan seguinte **falhar tipado** (`connector_type_changed`), sem ler nada.
5. A medição da prova aditiva (§7) fecha: nenhuma linha removida/alterada em módulo antigo fora do enumerado.

---

## 2. Modelo de dados

**Sem schema change.** O pin da guarda R4 **reusa a coluna existente** `Sources.connectorType` (`db/schema.cds:193`) — hoje semanticamente "regime push apenas; no pull fica NULL e o tipo vive na destination" (`db/schema.cds:190-192`). A semântica unifica: *o tipo de conector ao qual a fonte está vinculada* — o push grava no CREATE (como hoje), o pull **pinna na 1ª varredura bem-sucedida** (escrita do worker, nunca do cliente; o guard XOR do service — `srv/service.js:579-589` — continua recusando `connectorType` vindo do cliente em fonte pull). Só o comentário do schema muda.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `entity Sources` (`connectorType`, `scanWatermarkTo`, `apiBudgetTokens`) | **Existente** | `db/schema.cds:171-224` |
| `entity Events` + UNIQUE `[source, nativeEventId, payloadHash]` | **Existente** | `db/schema.cds:455-472` |
| `READERS` | **Existente** | `srv/connectors/readers.js:22-24` |
| `MAPPERS` / `NORMALIZED_FIELDS` / `S4_FIELDS` | **Existentes** | `srv/connectors/normalize.js:741,756-768` |
| `PROBES` / `checkSourceDestination` | **Existentes** | `srv/connectors/check.js:107,245` |
| `resolveSourceDestination` / `additionalProperties` | **Existentes** | `srv/lib/destinations.js:244,321` |
| entradas `CF_EVENTS` `planned` ×3 | **Existentes** | `srv/catalog/system-types.v1.json:81-93,146-158,198-210` |
| `srv/connectors/cf-events.js` (`readWindow`, `toCfTime`, `nextPathOf`) | **NOVO (criado neste PLAN)** | `srv/connectors/cf-events.js` |
| `CF_FIELDS` + `deriveCfEventType` + `mapCfEvent` | **NOVOS (criados neste PLAN)** | `srv/connectors/normalize.js` (adições) |
| `PROBES.CF_EVENTS` | **NOVA (criada neste PLAN)** | `srv/connectors/check.js` (adição) |
| `connectorTypeChanged` | **NOVA (criada neste PLAN)** | `srv/lib/errors.js` (adição) |

---

## 3. Arquitetura — decisões

### 3.1 Decisão central: ADAPTAR o conector do Sentinel ao contrato `readWindow` — nunca transplantá-lo

| Critério | **A — adaptar ao contrato do produto (escolhida)** | B — transplantar `fetchRecordsPaged` como está |
|---|---|---|
| Truncamento | `maxPages` atingido COM `pagination.next` pendente → lança `CONNECTOR_MAX_PAGES` com `err.truncated=true` (semântica DET-3/F-5, idêntica a `auditlog.js:142-150`) | Retorno normal silencioso (§0.1a) — o cursor avançaria sobre janela incompleta |
| Parse do `next.href` | Falha **lança** (janela não pode ser dada como completa) | Catch vazio encerra o loop em silêncio (§0.1b) |
| Orçamento | `budget.consume(1)` ANTES de cada página (L7) — obrigatório, falha alta sem ele | Não existe: leitura sem coleira |
| Resolução de destination | Recebida JÁ RESOLVIDA (ponto único ADR-0023; TC-CTX-23b varre `getDestination*` fora de `destinations.js`) | O conector resolve por dentro — violaria o ponto único |
| Guardas de entrada | `maxPages`/`timeoutMs` inválidos lançam (padrão `auditlog.js:95-105`; o conector do Sentinel não valida `maxPages`) | Herdaria a ausência |

**Opção B rejeitada:** transplantar herdaria dois defeitos conhecidos e violaria três normas do produto em um ato. O que SE HERDA de A é o contrato medido do CF API: formato de tempo estrito sem ms (erro `CF-BadQueryParameter code=10005`), `per_page=200`, `order_by=created_at`, `next.href` absoluto → `pathname+search`, e o caminho das Additional Properties no SDK.
**Opção A escolhida:** o leitor novo é um irmão de `auditlog.js` linha a linha — mesmo esqueleto, mesmas guardas, outra API. Invariante protetor: TC-F7-13a/TC-OCP-3 (paridade derivada) + TC-CTX-23a/23b (varreduras automáticas de arquivo).

### 3.2 Tabela de corrida

Sem caminho periódico novo: o conector entra no MESMO caminho SCAN da F4 (corrida `scheduleNext`×`recovery` já quantificada em `done/PLAN_CTX_INGESTAO.md:114-124`, inalterada), e o watchdog de silêncio já cobre qualquer fonte habilitada por desenho (`srv/connectors/watchdog.js:191-194` — varre `Sources.enabled` sem olhar o tipo). A guarda R4 adiciona um desfecho novo (falha tipada) a um caminho existente, não um caminho concorrente.

### 3.3 Demais decisões

1. **`eventType` canônico = `cf.` + tipo sem o prefixo `audit.`** — `audit.app.update` → `cf.app.update`; `app.crash` → `cf.app.crash`; entrada vazia/não-string → fallback determinístico **`cf.event`** (nunca tipo inventado — mesma regra de `deriveS4EventType`, `normalize.js:617-634`). Alternativa rejeitada: mapear verbos a `created/updated/deleted` como no S4 — o vocabulário do CF (restart, ssh, bind, scale, crash) é a informação; comprimi-lo inventaria equivalências. O tipo cru fica íntegro em `cfEventType`.
2. **`category` fixa `'cf.audit'`** (herdada do Sentinel — `cf-events-connector.js:45`; é o que as 13 regras do seed casam).
3. **`data.*` NÃO é achatado** (rejeição do `flattenInto` do Sentinel): chave dinâmica fora da lista fechada é estruturalmente impossível (ADR-0034; o laço do mapper itera `CF_FIELDS` — `normalize.js:592-597`). O bloco `data` inteiro vira **`cfData`** — texto JSON filtrável por "contém"/regex, molde exato do `secData` (`normalize.js:561-571`).
4. **Escopo da promoção: as 3 entradas juntas.** `isAvailable()` é por `connectorType` (`srv/lib/system-types.js:104-126`) — promover 1 entrada já libera a criação para os 3 tipos de sistema; promover as 3 mantém dado e comportamento coerentes. As 3 recebem a MESMA `destinationRecipe` (a receita descreve a destination CF, idêntica nos três contextos).
5. **`destinationRecipe`** (exigida pela suíte para fonte pull `available` — `test/lib/test-system-types.js:90-111`): `Type: "HTTP"`, `Authentication: "OAuth2Password"`, `clientId: "cf"` (client público do UAA; dependência de o Destination Service aceitar secret vazio está provada no Sentinel — `CONNECTOR_ARCHITECTURE.md:260`), `URL`/`tokenServiceURL`/`User`/`Password`/`clientSecret`/`MAV.cfOrgGuid` como instruções `{pt,en}`, `MAV.connectorType: "CF_EVENTS"` literal, `_hint` `{pt,en}` incluindo o papel mínimo (**Org Auditor**) e a armadilha RBAC do item 7.
6. **Guarda R4 (troca de tipo sob fonte em uso)** — pin lazy + comparação no executor, logo após `deps.resolve` (`scan.js:164`): 1ª varredura grava `connectorType` na fonte (UPDATE com predicado `connectorType: null` — idempotente e à prova de corrida); varreduras seguintes comparam e, divergindo, lançam `connector_type_changed` (422) SEM ler página nenhuma — o watermark de uma API nunca é aplicado a outra. Alternativas rejeitadas: **pinar no CREATE** — o tipo não é conhecido no CREATE (a destination pode nem existir ainda; o tipo é da destination, ADR-0023); **coluna nova** — duplicaria o significado de uma coluna existente cuja semântica já é "tipo vinculado". Não é decisão estrutural nova (nenhum ADR): é a materialização do R4 registrado em `done/PLAN_CTX_OCP_MOTOR.md:377`.
7. **Probe: zero registro continua sucesso** — coerente com o AUDITLOG (`check.js:111-113`) e inevitável: org quieta é o caso comum. A consequência honesta: a **falha RBAC silenciosa do CF** (200 com zero eventos para usuário sem papel — runbook do Sentinel `CF_EVENTS_ONBOARDING.md:9-13`) passa na probe. Mitigação em camadas: `_hint` da receita nomeia o papel mínimo; runbook do produto documenta o diagnóstico; e o watchdog de silêncio alarma a fonte muda em ~3 ciclos (`source.silent` → regra do pack `connectivity-baseline`).
8. **Pack de conteúdo CF fica FORA desta frente.** As 13 regras `_CF_EVENTS` medidas usam `category`, `cfEventType`, `actor.guid`, `target.guid`, `target.name` e `isSystemUser`; o vocabulário desta frente cobre os cinco primeiros e entrega `actorType` (o equivalente de `isSystemUser` no Sentinel deriva de `actor.type !== 'user'` — `record-preprocess.js:275-286`); portar as regras é ato de CONTEÚDO com curadoria própria (e TC-WDG-10 exigiria a cobertura exata do vocabulário). Fora de escopo declarado: vive em frente futura de pack, com o vocabulário daqui como base.
9. **ADR-0028 (conectores de estado) não se aplica**: audit event do CF é LOG com identidade (`guid`) e instante (`created_at`) próprios — regime de conector de log, distinção do próprio Contexto do ADR. O ADR segue Proposta, sem consumidor.
10. **Achado do próprio critério da prova — a união do vocabulário era costura SEMIABERTA, e esta frente a FECHA** *(decisão do operador, 2026-09-01, normatizada no [PLAN_GUIDE §3.5.1](../../process/PLAN_GUIDE.md): em costura de extensão, maior esforço único + menor esforço recorrente, protegido por check executável)*. Enquanto `IMPLEMENTED_CONNECTOR_TYPES` **deriva** de `READERS ∪ PUSH_TYPES` (`srv/connectors/index.js:46-48`), `catalogFields()` importava cada lista **literalmente** (`srv/lib/rule-attributes.js:26,43`) e a suíte replicava a união (`test/lib/test-rule-vocabulario.js:218`) — porta de ingestão nova reescreveria essas 3 linhas para sempre. Como esta frente JÁ toca essas linhas para somar o `CF_FIELDS`, a conversão custa ~25 linhas e compra zero edição futura: `normalize.js` exporta o registry congelado **`FIELD_LISTS`** (`{AUDITLOG: NORMALIZED_FIELDS, S4_EVENTS: S4_FIELDS, CF_EVENTS: CF_FIELDS}` — a ORDEM das entradas É a ordem do catálogo, invariante da 1ª-ocorrência-vence), união e suíte passam a derivar dele, e a paridade `Object.keys(FIELD_LISTS) ≡ Object.keys(MAPPERS)` vira teste estrutural (TC-CFE-15) — esquecer o vocabulário da próxima porta passa a QUEBRAR a suíte sozinho, como já acontece com `PROBES`/`MAPPERS`. **Fronteira da limpeza (deliberada):** a costura homóloga do `check.js:226` (`defaultDeps.readWindow` single-reader) NÃO é refatorada — o custo dela é único, não recorrente (probe nova fecha sobre o próprio leitor e nada é editado por fonte futura); mexer ali trocaria o contrato de injeção de uma suíte inteira sem reduzir esforço de ninguém. Fica como observação de arquitetura no fecho.

### 3.4 Diagrama (ASCII)

```
                       destination (subaccount do ASSINANTE)
                       Type=HTTP · Auth=OAuth2Password (client "cf")
                       MAV.connectorType=CF_EVENTS · MAV.cfOrgGuid=<guid>
                                        │
   worker SCAN ── resolve (ponto único, alwaysSubscriber) ──┤
        │                                                   │
        │  connectorType ── [GUARDA R4: pin/compara         │
        │                    Sources.connectorType]         │
        ▼                                                   ▼
   READERS[CF_EVENTS].readWindow({destination, janela, budget, onPage})
        │   GET /v3/audit_events?organization_guids=<MAV.cfOrgGuid>
        │       &per_page=200&order_by=created_at
        │       &created_ats[gte]=<from>&created_ats[lte]=<to>   (sem ms!)
        │   página N+1 = pagination.next.href → pathname+search
        ▼
   onPage → MAPPERS[CF_EVENTS] (CF_FIELDS, lista fechada)
        │     eventType=cf.<tipo-sem-audit.> · category=cf.audit
        │     nativeEventId=guid · payloadHash=sha256(stable(raw))
        ▼
   INSERT Events (UNIQUE absorve overlap) → RawStaging → classify → watermark
```

---

## 4. Implementação

### 4.1 `srv/connectors/cf-events.js` — NOVO

Irmão de `auditlog.js`, mesmo esqueleto e guardas. Implementação completa (o PROMPT não inventa):

```js
'use strict';

/**
 * cf-events.js — leitor dos audit events do Cloud Foundry (conector `CF_EVENTS`).
 *
 * Adaptado do conector operado em produção no Sentinel (harvest §1.5-① do
 * master; `cf-events-connector.js`), com as correções obrigatórias do produto:
 * truncamento LANÇA (DET-3/F-5 — o Sentinel retornava normal), parse do
 * next.href falho LANÇA (lá encerrava em silêncio), orçamento por página (L7)
 * e destination resolvida FORA (ponto único ADR-0023).
 *
 * CONTRATO DO CF API (medido no Sentinel; re-medido pela probe da ETAPA 0):
 *   - `GET /v3/audit_events?organization_guids=&per_page=&order_by=created_at
 *      &created_ats[gte]=&created_ats[lte]=` → 200 {resources, pagination};
 *   - timestamps ESTRITOS 'YYYY-MM-DDThh:mm:ssZ' — COM Z e SEM milissegundos
 *     (com `.000Z` a API recusa com CF-BadQueryParameter code=10005);
 *   - página seguinte: `pagination.next.href` (URL ABSOLUTA — usar só
 *     pathname+search para o SDK injetar destination.url + auth);
 *     `next` nulo = última página.
 *
 * O escopo da org vem da Additional Property `MAV.cfOrgGuid` da destination
 * (contrato MAV.* — ADR-0023). Ausente = falha tipada acionável, nunca leitura
 * da API inteira da região.
 */

const { executeHttpRequest } = require('@sap-cloud-sdk/http-client');
const { CONNECTOR_HTTP_TIMEOUT_MS, additionalProperties } = require('../lib/destinations');
const { asError, destinationMissingContract } = require('../lib/errors');

const AUDIT_EVENTS_PATH = '/v3/audit_events';
const PAGE_SIZE = 200;   // herdado do Sentinel; teto do CF é maior, 200 equilibra páginas×orçamento

/** 'YYYY-MM-DDThh:mm:ssZ' — com Z, sem ms. Inválido FALHA ALTO (janela errada
 *  em silêncio leria o período errado para sempre — mesma regra do auditlog). */
function toCfTime(input) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`[cf-events] data inválida para a janela: ${JSON.stringify(input)}`);
  }
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** `pagination.next.href` absoluto → pathname+search; href presente e
 *  imparseável LANÇA (janela não pode ser dada como completa — §0.1b). */
function nextPathOf(body) {
  const href = body && body.pagination && body.pagination.next && body.pagination.next.href;
  if (!href) return null;
  try {
    const u = new URL(href);
    return u.pathname + u.search;
  } catch {
    throw new Error(`[cf-events] pagination.next.href imparseável: ${String(href).slice(0, 200)}`);
  }
}

async function readWindow({
  destination, windowFrom, windowTo, budget, maxPages = 500, onPage,
  timeoutMs = CONNECTOR_HTTP_TIMEOUT_MS, logger = console,
}) {
  if (!destination) throw new Error('readWindow: destination resolvida é obrigatória');
  if (!budget || typeof budget.consume !== 'function') {
    throw new Error('readWindow: budget com consume() é obrigatório (lição L7 — nunca leitura sem orçamento)');
  }
  if (!Number.isInteger(maxPages) || maxPages <= 0) {
    throw new Error(`readWindow: maxPages inválido (${maxPages}) — esperado inteiro >= 1`);
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
    throw new Error(`readWindow: timeoutMs inválido (${timeoutMs}) — em axios 0 significa SEM timeout`);
  }

  const props = additionalProperties(destination);
  const cfOrgGuid = props['MAV.cfOrgGuid'];
  if (!cfOrgGuid) {
    // Sem escopo de org NÃO se lê: a API devolveria os eventos de TODAS as
    // orgs que a credencial enxerga — vazamento de escopo, não conveniência.
    throw asError(destinationMissingContract(`(MAV.cfOrgGuid ausente — cadastre o GUID da org CF na destination)`));
  }

  const timeFrom = toCfTime(windowFrom);
  const timeTo = toCfTime(windowTo);

  let path = `${AUDIT_EVENTS_PATH}?organization_guids=${encodeURIComponent(cfOrgGuid)}`
    + `&per_page=${PAGE_SIZE}&order_by=created_at`
    + `&created_ats[gte]=${encodeURIComponent(timeFrom)}`
    + `&created_ats[lte]=${encodeURIComponent(timeTo)}`;

  const records = [];
  let total = 0;
  let pageIndex = 0;
  let pendingNext = null;

  while (path && pageIndex < maxPages) {
    pageIndex++;
    budget.consume(1);   // página paga ANTES de lida — orçamento nunca fica devendo

    const resp = await executeHttpRequest(destination, {
      method: 'GET',
      url: path,
      timeout: timeoutMs,
    });

    const items = (resp && resp.data && Array.isArray(resp.data.resources)) ? resp.data.resources : [];
    total += items.length;
    if (onPage) await onPage({ items, pageIndex });   // streaming: nada acumulado
    else records.push(...items);

    pendingNext = nextPathOf(resp && resp.data);
    path = pendingNext;
  }

  if (pendingNext) {
    const err = new Error(
      `readWindow atingiu maxPages=${maxPages} com next pendente — janela truncada (${total} registros)`
    );
    err.code = 'CONNECTOR_MAX_PAGES';
    err.truncated = true;
    err.pages = pageIndex;
    throw err;
  }

  logger.info?.(`[cf-events] janela [${timeFrom} → ${timeTo}] org=${cfOrgGuid}: ${total} registro(s) em ${pageIndex} página(s)`);
  return { records, pages: pageIndex, total, truncated: false };
}

module.exports = { readWindow, toCfTime, nextPathOf, AUDIT_EVENTS_PATH, PAGE_SIZE };
```

### 4.2 `srv/connectors/readers.js` — só adições

```js
// DEPOIS (adições à const existente readers.js:20-24)
const auditlogClient = require('./auditlog');
const cfEventsClient = require('./cf-events');          // + linha nova

const READERS = Object.freeze({
  AUDITLOG: Object.freeze({ readWindow: (opts) => auditlogClient.readWindow(opts) }),
  CF_EVENTS: Object.freeze({ readWindow: (opts) => cfEventsClient.readWindow(opts) }),   // + linha nova
});
```

### 4.3 `srv/connectors/normalize.js` — só adições (antes do bloco `Registry FECHADO`, `:739`)

`CF_FIELDS` no regime de lista fechada (mesma forma de `S4_FIELDS`, `:653-697`): reutiliza `CAMPO_EVENT_TYPE`, `CAMPO_CATEGORY` (pick fixo `'cf.audit'`) e `CAMPO_ACTOR_ID`; campos próprios com `label`/`description` `{pt,en}` + `example`:

| chave | pick | dado pessoal | por quê existe |
|---|---|---|---|
| `cfEventType` | `raw.type` cru | não | as 13 regras do seed casam por ele |
| `actorGuid` / `actorType` / `actorName` | `raw.actor.{guid,type,name}` | **`actorName` sim** | `actor.guid` nas regras; `actorType !== 'user'` é o equivalente do `isSystemUser` |
| `targetGuid` / `targetType` / `targetName` | `raw.target.{guid,type,name}` | não | `target.*` nas regras |
| `spaceGuid` / `orgGuid` | `raw.space.guid` / `raw.organization.guid` | não | escopo do evento; diagnóstico de isolamento |
| `cfData` | `raw.data` presente → `JSON.stringify(raw.data)` | **sim** (pode carregar payload) | molde `secData` — filtro por contém/regex, sem achatar |

```js
/** `type` do CF → canônico `cf.<tipo sem prefixo audit.>`, ou o fallback. */
const CF_FALLBACK = 'cf.event';
function deriveCfEventType(cfType) {
  const s = String(cfType ?? '').trim();
  if (!s) return CF_FALLBACK;
  return `cf.${s.replace(/^audit\./, '')}`;
}

function mapCfEvent(raw) {
  const eventType = deriveCfEventType(raw?.type);
  const normalized = {};
  const ctx = { raw, eventType };
  for (const f of CF_FIELDS) {
    const v = f.pick(ctx);
    if (v !== undefined) normalized[f.key] = v;
  }
  return {
    eventType,
    actorId: normalized.actorId ?? null,
    occurredAt: raw?.created_at ? new Date(raw.created_at).toISOString() : new Date(0).toISOString(),
    nativeEventId: String(raw?.guid ?? ''),
    payloadHash: sha256(stableStringify(raw)),
    normalized: JSON.stringify(normalized),
  };
}
```

`MAPPERS` ganha a entrada (`{ AUDITLOG: mapAuditlog, S4_EVENTS: mapS4Event, CF_EVENTS: mapCfEvent }` — a linha `:741` é REESCRITA por adição de 1 chave; ver medição §7) e `module.exports` ganha `CF_FIELDS`, `deriveCfEventType`, `CF_FALLBACK`, `FIELD_LISTS`. `CAMPO_ACTOR_ID.pick` para o CF: `raw.actor?.name || raw.actor?.guid` (identidade legível primeiro, como no Sentinel).

**Registry das listas de campos (§3.3-10)** — adição ao lado do `MAPPERS`:

```js
/**
 * Registry FECHADO das listas de campos POR PORTA — espelho do MAPPERS.
 * União do catálogo de atributos (rule-attributes.js) e suíte DERIVAM daqui:
 * porta nova = entrada aqui, e NENHUMA edição lá. A ORDEM das entradas é a
 * ordem do catálogo (1ª ocorrência de chave compartilhada vence — TC-VOC-7);
 * mudá-la muda o catálogo servido. Paridade com MAPPERS: TC-CFE-15.
 */
const FIELD_LISTS = Object.freeze({
  AUDITLOG: NORMALIZED_FIELDS,
  S4_EVENTS: S4_FIELDS,
  CF_EVENTS: CF_FIELDS,
});
```

### 4.3b `srv/lib/rule-attributes.js` — a costura fecha (últimas 2 linhas reescritas por uma porta de ingestão)

```js
// ANTES (:26)
const { NORMALIZED_FIELDS, S4_FIELDS, CANONICAL_TABLE, SYNTHETIC_EVENT_TYPES } = require('../connectors/normalize');
// DEPOIS
const { FIELD_LISTS, CANONICAL_TABLE, SYNTHETIC_EVENT_TYPES } = require('../connectors/normalize');

// ANTES (:43)
  for (const f of [...NORMALIZED_FIELDS, ...S4_FIELDS]) {
// DEPOIS — deriva do registry; a ordem é a do FIELD_LISTS (invariante acima)
  for (const f of Object.values(FIELD_LISTS).flat()) {
```

A união de `test/lib/test-rule-vocabulario.js:218` deriva do mesmo registry (a suíte deixa de replicar a lista). O byte-a-byte do catálogo servido para AUDITLOG+S4 não muda: `Object.values` preserva a ordem de inserção do literal, que reproduz a ordem atual (`NORMALIZED_FIELDS` → `S4_FIELDS`) com o CF ao final.

### 4.4 `srv/connectors/check.js` — só adições

```js
// + import junto ao do auditlog:
const cfEventsClient = require('./cf-events');

// + entrada no PROBES (após S4_EVENTS, :153):
  /**
   * CF_EVENTS — uma página, janela de minutos, orçamento de 1. Fecha sobre o
   * PRÓPRIO leitor: o `readWindow` injetado pelo caller é o do AUDITLOG
   * (defaultDeps :226 — costura single-reader anterior a haver 2º leitor).
   * ZERO REGISTRO É SUCESSO (org quieta é a maioria) — e a falha RBAC
   * silenciosa do CF (200 vazio sem papel) é indistinguível aqui por desenho:
   * quem a pega é o watchdog de silêncio; quem a previne é o _hint da receita.
   */
  CF_EVENTS: async ({ destination, timeoutMs, now, logger }) => {
    const windowTo = now();
    const windowFrom = new Date(windowTo.getTime() - SOURCE_CHECK_WINDOW_MINUTES * 60_000);
    try {
      await cfEventsClient.readWindow({
        destination, windowFrom, windowTo,
        budget: oneCallBudget(), maxPages: 1, timeoutMs, logger,
      });
    } catch (e) {
      if (e && e.code === 'CONNECTOR_MAX_PAGES') return;   // origem respondeu: credencial FUNCIONA
      throw e;
    }
  },
```

A costura `defaultDeps.readWindow` (single-reader, `check.js:224-228`) fica como está — mudá-la modificaria módulo antigo sem necessidade; fica REGISTRADA como observação de arquitetura no fecho (a probe nova simplesmente não usa o parâmetro injetado, como a do S4 não usa nada).

### 4.5 Guarda R4 — `srv/lib/errors.js` (adição) + `srv/connectors/scan.js` (inserção pura)

```js
// errors.js — + factory (molde connectorNotAvailable :495):
function connectorTypeChanged(sourceId, pinned, resolved) {
  return {
    code: 'connector_type_changed', status: 422,
    message: `Fonte ${sourceId} está vinculada ao conector '${pinned}', mas a destination agora declara '${resolved}'. `
      + `Trocar o tipo sob fonte em uso aplicaria o watermark de uma API a outra. `
      + `Crie uma fonte nova para a destination alterada (ou restaure MAV.connectorType).`,
  };
}
```

```js
// scan.js — INSERÇÃO de ~8 linhas imediatamente após :166 (reader resolvido):
  // GUARDA R4 (ROTEIRO §4.5c — pré-condição do 2º leitor): o tipo que escreveu
  // o watermark é o único que pode continuar escrevendo. Pin lazy na 1ª
  // varredura (predicado `connectorType: null` = idempotente e à prova de
  // corrida); divergência = falha tipada ANTES de qualquer página.
  if (source.connectorType && source.connectorType !== connectorType) {
    throw asError(connectorTypeChanged(source.ID, source.connectorType, connectorType));
  }
  if (!source.connectorType) {
    await db.run(UPDATE(SOURCES).set({ connectorType }).where({ ID: source.ID, connectorType: null }));
  }
```

`db/schema.cds:190-192`: o comentário "regime PUSH apenas" passa a "tipo vinculado — push grava no CREATE; pull é pinado pelo SCAN na 1ª varredura (guarda R4)". Modificação de COMENTÁRIO enumerada na medição §7.

### 4.6 Catálogo — `srv/catalog/system-types.v1.json`

Nas 3 entradas (`:81-93`, `:146-158`, `:198-210`): `availability` → `"available"` e `destinationRecipe` idêntica conforme §3.3-5 (chaves literais como string crua; instruções como `{pt,en}`; `_hint` nomeando papel mínimo Org Auditor, 1 destination por org CF, e a armadilha do 200-vazio). `catalogVersion` `2.2.0` → `2.3.0`. `guide` das 3 entradas passa a apontar a doc do CF API v3 audit events (o atual, monitoring genérico, não instrui nada).

---

## 5. Testes

Baseline atual: **55 suítes: 54 pass, 1 fail** (`TC-CRD-12`, pré-existente, `DT-CTX-CREDIT-STATEMENT-01`) — é contra ele que a entrega se compara.

### 5.1 Cenários

| # | Cenário | Setup | Ação | Esperado |
|---|---|---|---|---|
| TC-CFE-1 (unit) | happy 1 página | stub `executeHttpRequest` → `{resources:[2 eventos], pagination:{next:null}}` | `readWindow` janela 5 min | `{records:2, pages:1, total:2, truncated:false}`; URL com `organization_guids`, `per_page=200`, `created_ats[gte/lte]` SEM ms e COM Z |
| TC-CFE-2 (unit) | multi-página por `next.href` | página 1 com `next.href` absoluto; página 2 sem | idem | 2 requisições; a 2ª usa `pathname+search` do href; `pages:2` |
| TC-CFE-3 (unit) | orçamento esgotado no meio | budget de 1; página 1 com `next` | idem | `source_budget_exhausted` lançado ANTES da 2ª requisição (stub conta chamadas = 1) |
| TC-CFE-4 (unit) | teto COM next pendente | `maxPages:1`; página 1 com `next` | idem | lança `CONNECTOR_MAX_PAGES`, `err.truncated===true` |
| TC-CFE-5 (unit) | teto exato SEM next | `maxPages:1`; página 1 sem `next` | idem | retorno normal `truncated:false` (janela completa no teto não é truncamento) |
| TC-CFE-6 (guard) | `MAV.cfOrgGuid` ausente | destination sem a property | idem | `destination_missing_contract` lançado SEM nenhuma requisição |
| TC-CFE-7 (guard) | `next.href` imparseável | página com `next.href:'::'` | idem | lança (nunca "janela completa" em silêncio) — mutação M-CFE-2 |
| TC-CFE-8 (unit) | mapper canônico | `type:'audit.app.update'` / `'app.crash'` / `''` | `mapCfEvent` | `cf.app.update` / `cf.app.crash` / `cf.event`; `nativeEventId=guid`; `normalized` SÓ com chaves de `CF_FIELDS`; `data` vira `cfData` string; hash estável por conteúdo |
| TC-CFE-9 (unit) | probe: zero registro é sucesso; `CONNECTOR_MAX_PAGES` é sucesso; erro HTTP propaga | stubs por caso | `PROBES.CF_EVENTS` | resolve / resolve / rejeita |
| TC-CFE-10 (guard) | guarda R4 morde | fonte com `connectorType:'AUDITLOG'` pinado; destination resolve `CF_EVENTS` | executor SCAN (deps injetados) | job falha `connector_type_changed`; leitor NUNCA chamado; watermark intacto — mutação M-CFE-1 |
| TC-CFE-11 (unit) | pin lazy idempotente | fonte com `connectorType` NULL | 2 execuções | 1ª grava o tipo (UPDATE com predicado null); 2ª passa sem regravar |
| TC-CFE-12 (integr.) | **2 fontes ativas no mesmo ciclo** (ROTEIRO `:215`) | 2 Sources + 2 destinations stub (uma por tipo), leitores stub distintos | 2 jobs SCAN no mesmo ciclo | cada fonte lida pelo SEU leitor (stubs registram quem foi chamado com qual destination); watermarks independentes; zero cross-talk |
| TC-CFE-13 (estrutural) | catálogo promovido íntegro | — | suíte existente | TC-F7-12/15a/15g verdes com as 3 entradas `available` + receita; `test-system-types.js:115` invertida |
| TC-CFE-14 (retrocompat) | AUDITLOG intacto | fixtures da F4 | suíte existente | `test-source-check`/`test-scan-pipeline`/`test-normalize` verdes sem edição (fora as citadas em §7) |
| TC-CFE-15 (estrutural) | paridade `FIELD_LISTS` ≡ `MAPPERS` | — | `deepStrictEqual` de chaves ordenadas | porta com mapper sem vocabulário (ou vice-versa) acusada nominalmente — é o que torna a PRÓXIMA fonte 100% aditiva também em `rule-attributes.js` |
| TC-CFE-16 (retrocompat) | catálogo de atributos byte-estável para AUDITLOG+S4 | snapshot da união atual (30 chaves, ordem) | `catalogFields()` derivado | as 30 primeiras entradas idênticas (chave e ordem) às de antes da derivação; as do CF apenas ao final |

**Mutações que a bateria discrimina:** M-CFE-1 — remover a comparação da guarda R4 → TC-CFE-10 falha; M-CFE-2 — engolir o parse do `next.href` (voltar ao catch vazio do Sentinel) → TC-CFE-7 falha; M-CFE-3 — mover `budget.consume` para DEPOIS do request → TC-CFE-3 falha (contagem de chamadas); M-CFE-4 — trocar o fallback `cf.event` pelo tipo cru → TC-CFE-8 falha; M-CFE-5 — retirar `CF_EVENTS` do `FIELD_LISTS` → TC-CFE-15 falha nomeando a porta.

**Estruturais que mordem SOZINHAS** (sem edição, é a malha existente): TC-F7-13a + TC-OCP-3 (paridade `PROBES`/`MAPPERS`/`READERS` derivada), TC-S4P-9, TC-CTX-23a (GET-only — varre o arquivo novo automaticamente), TC-CTX-23b (nenhum `getDestination*` fora do ponto único).

### 5.2 Cadeia de observação — fonte CF viva nas duas pontas

| # | Elo | Fonte de verdade (SQL, OData, log, UI) | Ação se quebrar |
|---|---|---|---|
| 1 | destination CF criada na subaccount do assinante | `checkSourceDestination` → `{ok:true, stage:'CREDENTIAL', connectorType:'CF_EVENTS'}` | stage no resultado diz a camada; 401/403 = credencial/papel; `destination_missing_contract` = property `MAV.*` faltando |
| 2 | wizard cria a fonte; SCAN roda | log do worker: `[cf-events] janela [… → …] org=<guid>: N registro(s) em P página(s)` | `cf logs mav-ctx-srv --recent`; job em `JobRuns` com erro tipado |
| 3 | **SQL bruto** — eventos entraram | `SELECT EVENTTYPE, NATIVEEVENTID, OCCURREDAT FROM <schema>.MAV_CONTEXT_EVENTS WHERE … EVENTTYPE LIKE 'cf.%' LIMIT 5` → linhas com `cf.*` e guid do CF | zero linhas com log de N>0 = defeito no INSERT/dedupe; conferir UNIQUE e RawStaging |
| 4 | pin R4 gravado | `SELECT CONNECTORTYPE, SCANWATERMARKTO FROM …MAV_CONTEXT_SOURCES WHERE ID='…'` → `CF_EVENTS` + watermark avançado | NULL após 1ª varredura verde = pin não rodou (guarda inerte — gap aberto) |
| 5 | 2 fontes no MESMO ciclo | duas linhas de log `[scan] source=… connector=AUDITLOG|CF_EVENTS` no mesmo tick + watermarks distintos no SQL do elo 4 | uma fonte só = conferir jobs agendados e cadência |
| 6 | classificação casa dado real | `dryRunRule` com regra `cfEventType` sobre evento colhido → `matched ≥ 1` | vocabulário: chave fora de `CF_FIELDS` nunca casa — conferir `normalized` do elo 3 |
| 7 | UI renderiza | app `ctx-sources`/timeline exibe a fonte com eventos e SEM alarme de silêncio | fonte visível sem eventos = elo 3; "Sessão expirada"/branco = fora do escopo desta frente (superfícies provadas em 2026-09-01) |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Formato de tempo: `.000Z` → `CF-BadQueryParameter 10005` | scan falha em toda janela | `toCfTime` estrito + TC-CFE-1 assert no formato; probe ETAPA 0 re-mede o contrato real |
| R2 | Retenção curta dos audit events no CF (~7 d — master P11) | fonte pausada >7 d perde eventos irrecuperáveis | documentado no runbook + `_hint`; lookback default 1440 min cobre a operação normal; watchdog alarma silêncio muito antes |
| R3 | **Falha RBAC silenciosa**: usuário sem papel → 200 com zero eventos; probe passa | fonte "verde" que nunca ingere | mitigação em camadas (§3.3-7): `_hint` nomeia Org Auditor; runbook com diagnóstico; watchdog `source.silent` em ~3 ciclos |
| R4 | Rate limit do CF (429) | páginas falham em rajada | sem retry no leitor (deliberado, igual AUDITLOG): o job falha tipado e o retry da fila espaça; teto estrutural = budget 120 páginas/h por fonte |
| R5 | Troca de `MAV.cfOrgGuid` (não do tipo) sob fonte em uso | eventos de OUTRA org sob o mesmo watermark | fora do alcance da guarda R4 (o tipo não muda); registrado como limitação documentada — o dedupe por guid impede duplicata, e o runbook manda "1 destination por org, fonte nova para org nova" |
| R6 | Shape das Additional Properties varia por versão do SDK | `MAV.cfOrgGuid` "some" e a fonte é recusada | `additionalProperties()` já cobre os dois shapes medidos (`destinations.js:321-326`); probe ETAPA 0 confirma no SDK vigente |
| R7 | Org movimentada: janela com >100k eventos | orçamento esgota, janela re-executa | mesmo desenho da F4 (P4): falha SEM watermark, refill re-lê; UNIQUE absorve; `maxPages:500×200=100k` registros/execução como teto duro |
| R8 | O pin R4 escreve numa coluna que a UI já exibe como "push" | leitura enviesada em tela/consulta | a UI ecoa o campo como fato (nenhum branch por regime — relatório do shell, 2026-09-01); doc de API atualizada na mesma janela |

---

## 7. Checklist

**A prova de arquitetura (P1) — executável, nesta ordem:**

- [ ] `git status --porcelain -- srv/ db/ test/` lista SOMENTE: `srv/connectors/cf-events.js` (novo), `test/lib/test-cf-events.js` (novo), `test/integration/test-cf-second-reader.js` (novo), e como modificados APENAS: `readers.js`, `normalize.js`, `check.js`, `errors.js`, `scan.js`, `rule-attributes.js`, `schema.cds`, `system-types.v1.json`, `test-system-types.js`, `test-rule-vocabulario.js`
- [ ] `git diff -U0 -- srv/connectors/readers.js srv/connectors/check.js srv/lib/errors.js | grep -cE '^-[^-]'` → **0** (inserção pura nos três)
- [ ] `git diff -U0 -- srv/connectors/normalize.js | grep -cE '^-[^-]'` → **≤2** (só a linha do `MAPPERS :741` ganhando 1 chave e a do `module.exports` ganhando os símbolos novos)
- [ ] `git diff -U0 -- srv/lib/rule-attributes.js | grep -cE '^-[^-]'` → **≤2** (import `:26` + união `:43` — **pela última vez**: a união passa a derivar do `FIELD_LISTS` e a paridade TC-CFE-15 garante que a próxima porta não toca este arquivo)
- [ ] costura fechada com guarda E call site: `grep -n "FIELD_LISTS" srv/connectors/normalize.js` (registry) E `grep -n "Object.values(FIELD_LISTS)" srv/lib/rule-attributes.js` (consumidor) → 1+ hit cada; `grep -c "NORMALIZED_FIELDS\|S4_FIELDS" srv/lib/rule-attributes.js` → **0** (nenhuma lista literal sobrevivente)
- [ ] `git diff --numstat -- srv/connectors/scan.js` → **1 arquivo, ~8–12 adições, 0 remoções** (a guarda R4 é inserção; qualquer remoção = reprovado)
- [ ] `git diff --numstat -- srv/worker/ srv/service.js srv/service.cds srv/lib/destinations.js srv/connectors/watchdog.js srv/connectors/ingest.js srv/connectors/push.js srv/connectors/archive.js` → **vazio** (o coração da prova: pipeline, worker, service e apps intactos)
- [ ] `db/schema.cds`: diff restrito a linhas de COMENTÁRIO da coluna `connectorType` (`git diff -- db/schema.cds` sem mudança fora de `//`)
- [ ] shell: `git status --porcelain` no repo `mav-context-engine-shell` → **vazio** (promoção aparece no wizard sem tocar a UI — partição por dado do servidor, `Wizard.controller.js:479,633`)

**Guarda e call site (gap fechado exige os dois):**

- [ ] guarda R4: `grep -n "connector_type_changed" srv/lib/errors.js` E call site `grep -n "connectorTypeChanged" srv/connectors/scan.js` → 1 hit cada
- [ ] pin: `grep -n "connectorType: null" srv/connectors/scan.js` → predicado do UPDATE presente
- [ ] leitor registrado E consumido: `grep -n "CF_EVENTS" srv/connectors/readers.js srv/connectors/check.js srv/connectors/normalize.js` → 1+ hit em cada
- [ ] `grep -rn "sentinel/" srv/` → 0 (cópia adaptada, nunca import cross-repo)
- [ ] `grep -c "MAV.cfOrgGuid" srv/connectors/cf-events.js srv/catalog/system-types.v1.json` → ≥1 em cada (contrato declarado nos dois lados)
- [ ] `node --check srv/connectors/cf-events.js` sem erro
- [ ] suíte: `npm test` → 56 pass / 1 fail (as 2 suítes novas verdes; nenhuma regressão além do `TC-CRD-12` pré-existente); `npm run lint` e `npm run lint:docs` → exit 0
- [ ] mutações M-CFE-1..4 aplicadas uma a uma → cada teste designado FALHA; arquivo restaurado byte-idêntico após cada uma
- [ ] runtime (3 portas): probe ETAPA 0 com output real; elos 1–5 da cadeia §5.2 com outputs colados; sem ambiente → `DT-VALIDATION-RUNTIME-PENDING-<NN>` completa e o par NÃO arquiva

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | **Probe de contrato bloqueadora** (P2/P8): destination CF de teste na subaccount do DEV; `GET /v3/audit_events?per_page=1` → 200 `{resources, pagination}`; confirmar formato de tempo, `next.href` e `MAV.cfOrgGuid` chegando em `additionalProperties()`. Divergência do desenho → PARAR e atualizar o PLAN | script de probe (scratchpad) |
| 1 | Leitor (§4.1) | `srv/connectors/cf-events.js` |
| 2 | Registro no registry (§4.2) | `srv/connectors/readers.js` |
| 3 | Vocabulário + mapper + registry `FIELD_LISTS` (§4.3) e a união derivando dele (§4.3b) | `srv/connectors/normalize.js`, `srv/lib/rule-attributes.js:26,43` |
| 4 | Probe (§4.4) | `srv/connectors/check.js` |
| 5 | Guarda R4 (§4.5) | `srv/lib/errors.js`, `srv/connectors/scan.js`, `db/schema.cds` (comentário) |
| 6 | Catálogo + doc de API na mesma janela (§4.6; PLAN_GUIDE §5.2) | `srv/catalog/system-types.v1.json`, `docs/api/05_Autorizacao_e_Onboarding.md`, `test/lib/test-system-types.js:115` |
| 7 | Testes novos (§5.1) + testes de estado que acompanham (união `:218`, contagem `:291-292`, `isAvailable :115`) | `test/lib/test-cf-events.js`, `test/integration/test-cf-second-reader.js`, `test/lib/test-rule-vocabulario.js`, `test/lib/test-system-types.js` |
| 8 | Runbook da fonte CF (receita, RBAC, retenção 7 d) + pitfalls (tempo sem ms; 200-vazio) | `docs/operations/runbooks/`, `docs/standards/pitfalls.md` |
| 9 | Suítes + lints + **medição da prova aditiva** (§7, na ordem) vs baseline | — |
| 10 | Estado da frente nos docs vivos: ROTEIRO §4.5c (guarda entregue; prova das 2 fontes) e §4.5d, master §8 | `docs/ROTEIRO_IMPLEMENTACAO.md`, `PLAN_CTX_MASTER.md` |

---

**§9 Frontend — não se aplica.** Nenhuma mudança de UI: o wizard é 100% dirigido a dados do servidor (medido em 2026-09-01 — partição available/indisponível por `c.available` do backend em `Wizard.controller.js:479`, receitas por `availability==="available"` em `:633`, zero tipo hardcoded nos 7 apps do shell). O checklist §7 verifica o repo do shell limpo como parte da prova.
