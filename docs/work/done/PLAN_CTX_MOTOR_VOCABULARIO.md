# PLAN — Motor de regras M2: vocabulário de avaliação expandido por categoria (ADR-0034)

> **✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-08-21** (PROMPT_CTX_MOTOR_VOCABULARIO, ETAPAs 0–8).
> **Entregue e provado:** vocabulário AUDITLOG de 12 → **26 chaves** derivadas na ingestão e a porta push no mesmo regime de lista (`S4_FIELDS`, 7 chaves), catálogo = **união deduplicada (30 entradas)** bilíngue, `Events.normalized` anotado como dado pessoal com a lista derivada do catálogo (não duplicada à mão). No DEV, com o worker REAL ingerindo pelo mapper deployado: 658 eventos, **8 com as chaves novas** (`isSystemUser, secLevel, secOrigin, principalRef, secData` observadas em dados reais), eventos antigos **byte-intactos** (P6), `dryRunRule` sobre `isSystemUser` com partição total (técnicos 8 + humanos 0 = evaluated 8), `principalRef exists` → 4 e `secData regex` → 4, catálogo 30/30 em pt e en sem vazar a flag `personalData`. Suíte 49/49; 5 mutações discriminadoras (M-VOC-1..5) com revert por hash.
> **O que a execução ensinou:** (1) **a revisão adversarial pagou-se**: 5 lentes × 2 céticos sobre 30 alegações encontraram 2 defeitos reais que os guards originais deixavam passar — `objectType` materializado como `""` no ramo de trust (chave vazia ≠ chave ausente: inverte `neq`) e o guard de metadado divergente que só comparava `label`, com `description`/`example` **já divergentes** nas 3 chaves compartilhadas; ambos corrigidos com mutação própria. (2) Chave compartilhada entre portas precisa de **definição única** reusada por spread — duas descrições paralelas produzem metadado morto (o catálogo publica a primeira) e abrem porta para significados divergentes. (3) `dryRunRule` sem `windowFrom` amostra sem ordenar por recência: simular chave nova exige janela. (4) Asserção que congela cardinalidade (`catálogo === lista`) envelhece quando a decisão muda o desenho — o TC-DSL-14 do M1 precisou virar `⊇`, com a mutação M-DSL-4 re-provada.

**TL;DR:** Materializa a [ADR-0034](../../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md): o vocabulário normalizado do AUDITLOG cresce de 12 para 26 chaves planas — derivadas na ingestão do RAW que o mapper já tem em mãos (identidade `isSystemUser`, detalhe do objeto de configuração `loggedBy`/`operationType`/`onBehalfOf`/…, detalhe do evento de segurança `secLevel`/`principalRef`/…, listas como string JSON) — e as chaves do mapper S4 entram no catálogo (fechando a nota de escopo do M1). Cada chave nasce catalogada (`listRuleAttributes` bilíngue), com flag de dado pessoal espelhada em `db/data-privacy.cds`, e a **tabela de tradução** campo-Sentinel → chave-MCE fica pronta para o porte de conteúdo (M5). Resultado observável: evento novo ingerido no DEV carrega as chaves derivadas no `Events.normalized` (SQL), evento antigo permanece intacto, e uma regra-árvore sobre `isSystemUser` casa evento real no dry-run. Portabilidade medida (2026-08-21): **32 das 56 regras do seed do Sentinel (57%) tornam-se portáveis** com esta entrega; as 24 restantes são variantes de conectores que o MCE não tem (IAS/CF/CPI).
**Status:** Executado *(2026-08-21; aprovado pelo operador junto com a promoção da ADR-0034 a Aceita e a autorização de derivar e executar o PROMPT)*
**Dependências:** [ADR-0034](../../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md) (Aceita — decisão D-A; este PLAN materializa, não re-decide) · [ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) (dialeto e catálogo gerado — Aceita) · [ADR-0018](../../architecture/adr/ADR-0018-auditoria-via-cap-audit-logging.md) (dado pessoal via plugin oficial) · M1 executado ([done/PLAN_CTX_MOTOR_DSL.md](PLAN_CTX_MOTOR_DSL.md)) — `NORMALIZED_FIELDS` consumido pelo mapper e `listRuleAttributes` **já existem**: esta entrega estende o que está lá.
**Escopo:** Conectores (`srv/connectors/normalize.js`) | Service lib (`srv/lib/rule-attributes.js`) | Anotações (`db/data-privacy.cds` — sem DDL) | Testes | Docs de API. **Sem worker novo. Sem app UI5** (construtor é M4). **Sem mudança no motor** (`rule-evaluator.js` não é arquivo desta entrega).
**Arquivos afetados:**
- `srv/connectors/normalize.js` — +14 chaves AUDITLOG derivadas em `NORMALIZED_FIELDS` (append-only) + helpers de derivação (heurística `isSystemUser`, `normalizeObjType`, parser de security-event) + `S4_FIELDS` (novo, mesmo shape) consumido por `mapS4Event`
- `srv/lib/rule-attributes.js` — catálogo passa a ser a UNIÃO ordenada `NORMALIZED_FIELDS ∪ S4_FIELDS`; flag `personalData` exposta ao teste de drift (não ao OData)
- `db/data-privacy.cds` — `Events.normalized` anotado `IsPotentiallyPersonal` (as chaves pessoais vivem dentro do blob)
- `test/lib/test-rule-vocabulario.js` — **NOVO**: TC-VOC-1..10 + mutações M-VOC-1..3
- `docs/api/01_Motor_de_Regras.md` — tabela do vocabulário por categoria + tabela de tradução (insumo do M5)
- `docs/api/requests/01_motor_de_regras.http` — dry-run com `isSystemUser`

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **A ADR-0034 decide; este PLAN materializa** (regras 1–5: catálogo sem exceção; derivar no mapper; cru fora da superfície; dado pessoal declarado; porte = tradução) | Nenhuma etapa re-discute reter cru, dot-path ou reprocessamento retroativo |
| P2 | **O motor não muda** ([ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md)) | `srv/lib/rule-evaluator.js` fora da lista de arquivos; expressividade nova vem SÓ de chave nova |
| P3 | **Append-only por mapper** — a ordem das entradas de cada lista é a ordem das chaves no JSON persistido | Chave nova SEMPRE apendada ao final da lista do seu mapper; reordenar é defeito (TC-VOC-6/M-VOC-3) |
| P4 | **Heurística por cópia adaptada, fonte citada** (regime harvest do [master §1.5/P1](../PLAN_CTX_MASTER.md)) | `isSystemUser`/`normalizeObjType`/parser de `data` copiados de `sentinel/srv/lib/audit-rules.js` (comportamento validado), adaptados ao shape do MCE; `grep -rn "require.*sentinel" srv/ test/` → 0 segue invariante |
| P5 | **As 24 regras de conector inexistente ficam fora** — variantes `_IAS_CHANGELOG`/`_CF_EVENTS`/CPI medidas em 2026-08-21 | Campos `resourceType`/`action`/`attributeName`/`attributeValue`/`userId`/`cfEventType`/`actor.guid`/`target.*`/`integrationFlowName`/`status`(CPI) NÃO entram no vocabulário — entram com os conectores donos, pela regra 2 da ADR |
| P6 | **Passado não reprocessa** (ADR-0034 regra 3) | Chave nova vale para ingestão futura; nenhuma etapa toca `Events.normalized` existente; reavaliar passado = replay do arquivo (F6b, fora de escopo) |
| P7 | **Execução sob o protocolo do PROMPT_GUIDE §10** | Paradas só pela lista fechada §10.2 |

### 0.1 Correção de premissa herdada

O levantamento de paridade (doc 08 §3) media portabilidade **por categoria declarada** (`appliesToCategory`), sugerindo 44/56 destraváveis pelo AUDITLOG — **não se verifica**: o seed instancia a mesma regra lógica POR CONECTOR (sufixos `_AUDITLOG`/`_IAS_CHANGELOG`/`_CF_EVENTS`) mantendo `audit.configuration` na categoria; o corte honesto é por **campo exigido na árvore**. Medição por campo (node sobre `sentinel/scripts/seed/rules-baseline.jsonl`, 2026-08-21): **32 portáveis · 24 por conector inexistente · 0 mistas**.

---

## 1. Contexto

### 1.1 Estado atual

- O mapper AUDITLOG monta `Events.normalized` iterando `NORMALIZED_FIELDS` (`srv/connectors/normalize.js:187` — 12 entradas com `key`/`label`/`description`/`example`/`pick`; consumo em `mapAuditlog`, `:332`), e o catálogo servido à UI deriva DESSA lista (`srv/lib/rule-attributes.js:62`, `listRuleAttributes` em `srv/service.js:2193`). Invariante do M1: chave produzida fora do catálogo é estruturalmente impossível (TC-DSL-14 + mutação M-DSL-4).
- O mapper S4 (`mapS4Event`, `normalize.js:379`) produz 7 chaves (`eventType`, `category`, `ceType`, `ceSource`, `ceSubject`, `actorId`, `objectKey`) por objeto literal — **fora** do regime de lista e do catálogo (nota de escopo registrada no M1: TC-DSL-14 cobre só `mapAuditlog`).
- O RAW não é superfície: `Events` guarda `payloadHash` (`db/schema.cds:432`), o cru vive em `RawStaging` até o ARCHIVE (`db/schema.cds:461`; F6b) e `deriveConfiguration`/`deriveSecurityEvent` (`normalize.js:145`/`:159`) já **parseiam** `message` na ingestão — descartando quase tudo.
- Dado pessoal: `Events.actorId` anotado em `db/data-privacy.cds` (ADR-0018); o blob `normalized` (que hoje já carrega `actorId`, `ip`) não tem anotação própria.

### 1.2 Problema

O vocabulário atual responde "o que aconteceu" (`eventType`) mas não "**quem** fez, **sobre quem**, **em nome de quem**, com **que detalhe**" — exatamente os campos que o conteúdo validado do Sentinel mais usa (`isSystemUser` em 44 das 56 regras; `message.object.id.*` no miolo das regras de ACCESS/CRED). Sem eles: (a) as 32 regras portáveis do seed não portam; (b) toda regra do MCE alarma igualmente ação humana e rotina técnica (`sb-*`), inviabilizando a família ACCESS na prática; (c) o mapper S4 produz chaves sem catálogo — o invariante do M1 tem um furo declarado. Agora é a hora: M1 entregou o dialeto e o catálogo gerado; M5 (porte) e M3 (agregação — `groupBy` por `principalRef`/`loggedBy`) dependem deste vocabulário.

### 1.3 Objetivo (verificável)

- `SELECT NORMALIZED FROM MAV_CONTEXT_EVENTS` de evento `audit.configuration` novo no DEV contém `isSystemUser` e (quando o cru traz) `loggedBy`/`operationType`/`onBehalfOf`; evento antigo da mesma tabela permanece byte-idêntico.
- `GET /main/listRuleAttributes()` devolve a união dos vocabulários (AUDITLOG 26 + S4 4 exclusivas = **30 entradas**), todas sem ponto, com `label`/`description` em pt e en.
- `dryRunRule` com `{"when":{"all":[{"field":"eventType","op":"contains","value":"rolecollection"},{"field":"isSystemUser","op":"eq","value":"false"}]}}` responde 200 com `matched` coerente contra eventos novos.
- `grep -rn "require.*sentinel" srv/ test/` → 0; suítes 0 fail; mutações M-VOC-1..3 discriminam.

---

## 2. Modelo de dados

**Sem schema change (DDL).** A única mudança de modelo é anotação: `db/data-privacy.cds` ganha, no bloco existente de `Events`, o elemento `normalized`:

```cds
annotate db.Events with {
  actorId    @PersonalData: { FieldSemantics: 'DataSubjectID', IsPotentiallyPersonal };
  normalized @PersonalData: { IsPotentiallyPersonal };  // NOVO — o blob carrega loggedBy/onBehalfOf/targetUserId/principalRef/ip
};
```

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `NORMALIZED_FIELDS` | **Existente** | `srv/connectors/normalize.js:187` |
| `mapAuditlog` (iteração) | **Existente** | `srv/connectors/normalize.js:332` |
| `mapS4Event` (objeto literal) | **Existente** | `srv/connectors/normalize.js:379` |
| `S4_FIELDS` | **NOVA (criada neste PLAN)** | `srv/connectors/normalize.js` |
| `isSystemUser`/`normalizeObjType`/parser de `data` | **NOVAS (cópia adaptada)** | `srv/connectors/normalize.js` (fonte: `sentinel/srv/lib/audit-rules.js:25-70`) |
| `listAttributes` (união) | **Existente → editada** | `srv/lib/rule-attributes.js:62` |
| `annotate db.Events` | **Existente → editada** | `db/data-privacy.cds` |
| `entity Events`/`RawStaging` | **Existentes (intocadas)** | `db/schema.cds:432`/`:461` |

---

## 3. Arquitetura — decisões

### 3.1 Duas listas por mapper × uma tabela multi-pick

| Critério | **A — `NORMALIZED_FIELDS` (AUDITLOG) + `S4_FIELDS`, catálogo = união** | B — tabela única com `pick` por mapper |
|---|---|---|
| Contrato de ordem do JSON | por lista, independente e append-only | uma ordem global — reordenar para acomodar mapper novo tocaria o contrato do outro |
| Churn no existente | zero (12 entradas intactas; S4 nasce ao lado) | TODAS as 12 entradas reescritas (`pick` vira mapa) |
| ctx do `pick` | 1 mapper = 1 shape de ctx (como no M1) | ctx polimórfico por chave — o erro de shape vira runtime |
| Chave compartilhada (`eventType`, `category`, `actorId`) | aparece nas duas listas com `pick` próprio; o catálogo deduplica por `key` (metadados da PRIMEIRA ocorrência) | única |

**Opção B rejeitada:** reescreve as 12 entradas estáveis para acomodar o segundo mapper — churn e risco de regressão de ordem sem ganho.
**Opção A escolhida:** cada mapper itera a PRÓPRIA lista (mesmo mecanismo provado no M1); o catálogo é derivação (`união ordenada dedup por key`) — invariante protegido por TC-VOC-7/9 e M-VOC-1. Duplicar metadados de chave compartilhada é proibido: a entrada S4 de chave repetida referencia por comentário e o teste exige metadados idênticos ou única fonte.

### 3.2 Tabela de tradução (canônica — insumo do M5) e nomes das 14 chaves novas

Nomes planos, camelCase, sem colisão com chave existente; a coluna "campo Sentinel" é o vocabulário que as 32 regras portáveis usam:

| Campo Sentinel (56 regras) | Chave MCE | Situação |
|---|---|---|
| `category` | `category` | existente |
| `isSystemUser` | `isSystemUser` | **NOVA** — heurística sobre `raw.user` (§3.4); `'true'`/`'false'` string |
| `crudTypeResolved` | `crudType` | existente (valores `CREATE`/`UPDATE`/`DELETE`) |
| `objectTypeNorm` | `objectTypeNorm` | **NOVA** — `normalizeObjType(objectType)`: lowercase + sem `_` |
| `successResolved` | `success` | existente (`'true'`/`'false'`) |
| `message.object.type` | `objectType` | existente |
| `message.object.id.loggedBy` | `loggedBy` | **NOVA** — pessoal |
| `message.object.id.operationType` | `operationType` | **NOVA** |
| `message.object.id.entity` | `objectEntity` | **NOVA** |
| `message.object.id.onBehalfOf` | `onBehalfOf` | **NOVA** — pessoal |
| `message.object.id.user_id` | `targetUserId` | **NOVA** — pessoal |
| `message.object.id.type` | `objectIdType` | **NOVA** |
| `message.status` | `objectStatus` | **NOVA** (evita colidir com `status` de CPI, conector futuro) |
| `message.attributes` | `attributes` | **NOVA** — array → string JSON (idioma listas-como-string, ADR-0034 r.2) |
| `message.data` | `secData` | **NOVA** — string crua do bloco data de security-events (estrutura-como-string); pessoal |
| `secEvent.eventType` | `eventName` | existente |
| `secEvent.principalRef` | `principalRef` | **NOVA** — regex `principal=([^,\s]+)` sobre `data.message` (fonte: `record-preprocess.js:226-229`); pessoal |
| *(derivadas de `data`)* | `secLevel`, `secOrigin` | **NOVAS** — `data.level` upper / `data.origin` |
| `user` | `actorId` | existente |
| `resourceType`, `action`, `attributeName`, `attributeValue`, `userId` | — | conector IAS inexistente (P5) |
| `cfEventType`, `actor.guid`, `target.guid`, `target.name` | — | conector CF inexistente (P5) |
| `integrationFlowName`, `status` (CPI) | — | conector CPI inexistente (P5) |

Divergência de idioma DECLARADA (vai na doc): o Sentinel materializa `''` como default de `secEvent.*` para previsibilidade do `exists`; o MCE OMITE a chave ausente — os dois fazem `exists` → false, e regra portada não muda de veredito.

### 3.3 `secData` e `attributes` — o limite da regra 2 da ADR

As DUAS únicas chaves "estrutura como string": filtráveis por `contains`/`regex` (6 regras do seed usam `message.data` assim; 5 usam `message.attributes`). Não nasce uma terceira sem decisão registrada — o checklist trava (`grep -c "estrutura como string"` na doc = 2).

### 3.4 Heurística `isSystemUser` — cópia adaptada, base universal

Copiada de `sentinel/srv/lib/audit-rules.js:25-34`: vazio → `true`; `sb-*`, `client/*`, `idz-admin-*`, UUID puro, e a lista literal `['UNKNOWN_USER','technicalUser','n/a','CLOUD_FOUNDRY_SYNC','admin','SAP']` → `true`; resto → `false`. Os overrides POR CONECTOR do Sentinel (`provisioned_user_operations-*@uaa.*` etc., `record-preprocess.js`) são de CF/IAS — **não entram** (P5); quando esses conectores nascerem, seus mappers trazem os overrides junto (ADR r.2). A lista literal vira constante exportada (`SYSTEM_USER_LITERALS`) para o teste cobrir 1:1 com a fonte.

Sem tabela de corrida: o mapper é o único produtor de `normalized`, nenhum caminho concorrente alcança as mesmas linhas (declaração de omissão do §3.9 do guia).

### 3.5 Fluxo (ASCII)

```
RAW (Retrieval API / CloudEvent)
   │  mapAuditlog / mapS4Event — itera a LISTA do mapper (append-only)
   ▼
NORMALIZED_FIELDS (26)      S4_FIELDS (7)
   │ pick(ctx) por chave — deriva: isSystemUser, objectTypeNorm, loggedBy…
   ▼
Events.normalized (JSON plano; chave ausente = omitida)      RawStaging → ARCHIVE (cru sai de HANA)
   │                                                   ▲ replay = reavaliar passado (F6b)
   ├─► avaliador (ADR-0033) — dryRun / classificador
   └─► rule-attributes: catálogo = união dedup ─► listRuleAttributes (pt/en)
                                    └─ personalData flag ──espelho──► db/data-privacy.cds (@PersonalData)
```

---

## 4. Implementação

### 4.1 `srv/connectors/normalize.js`

1. **Helpers novos** (antes de `deriveConfiguration`), cópia adaptada com fonte citada:

```js
// Cópia adaptada de sentinel/srv/lib/audit-rules.js:25-34 (comportamento validado).
const SYSTEM_USER_LITERALS = Object.freeze(['UNKNOWN_USER', 'technicalUser', 'n/a', 'CLOUD_FOUNDRY_SYNC', 'admin', 'SAP']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isSystemUser(user) { /* vazio→true; sb-/client//idz-admin-/UUID/literais→true; senão false */ }
function normalizeObjType(objType) { return objType.toLowerCase().replace(/_/g, ''); }  // idem :40-42
```

2. **`deriveConfiguration`** passa a devolver também `loggedBy`, `operationType`, `objectEntity`, `onBehalfOf`, `targetUserId`, `objectIdType` (de `msg.object.id.*`), `objectStatus` (`msg.status`), `attributes` (`Array.isArray(msg.attributes) ? JSON.stringify(msg.attributes) : undefined`) e `objectTypeNorm`. **`deriveSecurityEvent`** devolve também `secLevel` (`data.level` upper), `secOrigin`, `principalRef` (regex sobre `data.message`) e `secData` (a string crua de `msg.data`).
3. **`NORMALIZED_FIELDS`**: as 12 entradas atuais INTOCADAS; 14 entradas novas APENDADAS na ordem da tabela §3.2, cada uma com `label`/`description` `{pt,en}`, `example`, `pick` e — quando pessoal — `personalData: true`.
4. **`S4_FIELDS` (novo)**: 7 entradas (`eventType`, `category`, `ceType`, `ceSource`, `ceSubject`, `actorId`, `objectKey`) na ordem EXATA do objeto literal atual de `mapS4Event` (`:379` — preserva o JSON byte a byte); `mapS4Event` passa a iterar a lista (mesmo laço do `mapAuditlog`). Export: `S4_FIELDS` junto de `NORMALIZED_FIELDS` (`:437`).

### 4.2 `srv/lib/rule-attributes.js`

`listAttributes` deriva da **união**: `[...NORMALIZED_FIELDS, ...S4_FIELDS.filter(f => !jáTem(f.key))]` — metadados da primeira ocorrência; `DERIVED_VALUES` inalterado. Export novo `catalogFields()` (a união crua, com `personalData`) para o teste de drift TC-VOC-8 — a flag NÃO entra no shape OData (`RuleAttribute` inalterado).

### 4.3 `db/data-privacy.cds`

Bloco de `Events` ganha `normalized @PersonalData: { IsPotentiallyPersonal }` (§2), com comentário apontando o catálogo como fonte da lista de chaves pessoais.

---

## 5. Testes

### 5.1 Cenários (`test/lib/test-rule-vocabulario.js`, node puro)

| # | Cenário | Esperado |
|---|---|---|
| TC-VOC-1 | happy config: fixture real da probe 0.4 com `object.id` completo | 14 chaves novas presentes/derivadas; `targetUserId` = `object.id.user_id` |
| TC-VOC-2 | security-events: `data` JSON com `level`/`origin`/`message: 'PrincipalAuthenticationFailure (principal=sb-x, …)'` | `secLevel='WARNING'`… `principalRef='sb-x'`; `secData` = string crua; `eventName` preservado |
| TC-VOC-3 (guard) | heurística: `''`, `sb-a`, `client/x`, `idz-admin-1`, UUID, cada literal de `SYSTEM_USER_LITERALS` → `'true'`; `joao@mav` → `'false'` | 1:1 com a fonte copiada |
| TC-VOC-4 | `objectTypeNorm`: `xs_rolecollection2user` → `xsrolecollection2user`; `objectType` ausente ⇒ chave omitida | normalização + ausência |
| TC-VOC-5 | listas-como-string: `attributes` vira JSON string e `evaluateWhen {op:'contains'}` casa sobre ela | idioma da ADR r.2 funciona ponta a ponta |
| TC-VOC-6 (**retrocompat**) | fixture do M1 nos DOIS mappers | as 12 chaves AUDITLOG (e as 7 S4) com MESMOS valores e MESMA ordem — prefixo do JSON `strictEqual` ao capturado pré-mudança |
| TC-VOC-7 | catálogo = união | produzido por CADA mapper ⊆ catálogo; sem ponto; chave compartilhada sem metadado divergente; i18n pt+en sem violação (`translationViolations`) |
| TC-VOC-8 (guard) | drift de dado pessoal | toda chave `personalData: true` do catálogo ⇒ `normalized` anotado em `db/data-privacy.cds` (parse do .cds no teste) |
| TC-VOC-9 | S4 por lista | `mapS4Event` produz ⊆ `S4_FIELDS`; ausência de `ce.time`/`data` segue contrato atual |
| TC-VOC-10 | ausência universal | campo ausente no cru ⇒ chave OMITIDA (nunca `''`); `exists` → false via avaliador |

**Mutações de prova** (revert por `git hash-object`): **M-VOC-1** chave derivada adicionada no mapper fora da lista → TC-VOC-7 (herda o padrão M-DSL-4); **M-VOC-2** heurística sem `UUID_RE` → TC-VOC-3; **M-VOC-3** trocar a ordem de 2 entradas antigas de `NORMALIZED_FIELDS` → TC-VOC-6.

**Suítes existentes:** `test-normalize.js` e `test-rule-dsl.js` (TC-DSL-14 inclusive) permanecem verdes sem editar asserções — a união ⊇ mapAuditlog mantém o invariante do M1. Fixtures de `test-normalize` ganham os campos novos SÓ em casos novos (os antigos são a prova de retrocompat).

### 5.2 Cadeia de observação — chave derivada, da ingestão ao catálogo

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Ingestão real no DEV (janela pós-deploy) | job SCAN `COMPLETED` da fonte `Central_Audit_Log_Service` | log do worker |
| 2 | **SQL bruto** — evento novo carrega a derivação | `SELECT NORMALIZED FROM MAV_CONTEXT_EVENTS WHERE CREATEDAT > '<deploy>' LIMIT 5` → JSON com `"isSystemUser"` (e `loggedBy` quando o cru traz) | `pick` da chave ou parser |
| 3 | **SQL bruto** — evento antigo intacto (P6) | mesmo SELECT com `CREATEDAT < '<deploy>'` → JSON SEM as chaves novas | algo reprocessou — defeito grave |
| 4 | Regra-árvore casa pela chave nova | `POST /main/dryRunRule` (§1.3) → 200, `matched` ≥ 0 coerente com a janela e `sample` só com `isSystemUser='false'` | avaliador não vê a chave |
| 5 | Catálogo bilíngue na API | `GET /main/listRuleAttributes()` com `Accept-Language: pt-BR` e `en` → 30 entradas, labels no idioma | união ou i18n |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Anotação `IsPotentiallyPersonal` em `normalized` aumenta o volume de ReadAccess no ALS (leituras OData de `Events` já auditam por `actorId` — mesmo evento, +1 atributo listado) | custo de auditoria | medir na cadeia (elo 5 não lê `Events`); classificador/worker leem via `db` (não auditado); se o volume incomodar, é decisão de anotação, não de vocabulário — registrar DT |
| R2 | `secData` expõe string crua com dado pessoal em posição imprevisível | privacidade | é exatamente o caso da flag `personalData` + anotação (§4.3); a alternativa (não expor) quebraria 6 regras portáveis — trade-off aceito na ADR r.2 |
| R3 | Heurística `isSystemUser` classifica errado um usuário real (ex.: conta humana chamada `admin`) | regra ACCESS silenciada para esse ator | comportamento herdado da fonte validada (P4); divergir da origem é decisão de conteúdo futura — não desta cópia |
| R4 | Colisão futura de nome de chave entre conectores (`status` CPI × `objectStatus`) | ambiguidade de catálogo | tabela §3.2 já reserva os nomes; conector novo passa pelo TC-VOC-7 (metadado divergente = FAIL) |

---

## 7. Checklist

- [ ] Append-only provado: `git diff` de `NORMALIZED_FIELDS` mostra só adições após `success`; TC-VOC-6 verde e M-VOC-3 discrimina
- [ ] `grep -n "S4_FIELDS" srv/connectors/normalize.js srv/lib/rule-attributes.js` → definição + consumo em `mapS4Event` E na união do catálogo (guarda e call site)
- [ ] `grep -n "isSystemUser" srv/connectors/normalize.js` → helper + entrada na lista; `grep -rn "require.*sentinel" srv/ test/` → 0
- [ ] `grep -n "normalized" db/data-privacy.cds` → anotado; TC-VOC-8 falha se a flag do catálogo não espelhar
- [ ] `grep -c "estrutura como string" docs/api/01_Motor_de_Regras.md` → 2 (`attributes`, `secData` — §3.3)
- [ ] `node --check srv/connectors/normalize.js srv/lib/rule-attributes.js`; `npx cds compile db/ --to sql` sem erro (anotação não muda DDL)
- [ ] `npm test` → baseline 48 + 1 suíte nova, 0 fail; `npm run lint` → 0 erros; 3 mutações discriminaram com revert por hash
- [ ] Cadeia §5.2 completa no DEV, material de teste limpo

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 1 | Helpers de derivação + 14 entradas novas + derives estendidos (§4.1 itens 1–3) | `srv/connectors/normalize.js` |
| 2 | `S4_FIELDS` + `mapS4Event` por iteração (§4.1 item 4) | `srv/connectors/normalize.js` |
| 3 | Catálogo = união + `catalogFields()` (§4.2) | `srv/lib/rule-attributes.js` |
| 4 | Anotação de dado pessoal (§4.3) | `db/data-privacy.cds` |
| 5 | TC-VOC-1..10 + mutações M-VOC-1..3 (§5.1) | `test/lib/test-rule-vocabulario.js` |
| 6 | Doc de API: vocabulário por categoria + tabela de tradução §3.2 + divergência de idioma declarada; requests | `docs/api/01_Motor_de_Regras.md`, `docs/api/requests/01_motor_de_regras.http` |
| 7 | Suítes e lints vs baseline (§7); deploy DEV + cadeia §5.2; sincronização de registries e arquivamento | — |

*Sem seção 9 — a mudança não inclui app UI5 (construtor de regra é a frente M4).*
