# PLAN — M6: content packs de Audit Log por ÁREA (4 matrizes gerenciadas: acessos, segurança, conformidade, plataforma)

**TL;DR:** O conteúdo de Audit Log do produto vive hoje em dois packs sobrepostos e sem público definido — a `btp-audit-baseline` (6 regras discretas, protegida) e o `btp-auditlog-corpus` (32 regras, um só bloco). Esta frente **reorganiza e expande** esse conteúdo em **4 packs por área**, cada um virando a sua matriz gerenciada com afinidade `AUDITLOG` (P9 da M5: 1 pack = 1 matriz = 1 conector): **Gestão de acessos** (`IDENTITY`, 13 regras), **Segurança da informação** (`SECURITY`, 21), **Auditoria e conformidade** (`COMPLIANCE` — área nova, 9, protegida) e **Operação de plataforma** (`BASIS`, 10) — 53 regras, das quais 32 re-alojadas do corpus, 5 **gêmeas declaradas** (a mesma detecção em dois públicos, com paridade por teste) e 16 **novas**, derivadas do catálogo do Sentinel (`docs/rule-classifier`) e do vocabulário já medido do produto. Os dois packs antigos são **descontinuados** por um mecanismo novo e mínimo (`deprecated` no catálogo: some do assistente, recusa instalação, o sync esvazia a matriz instalada). O assistente de onboarding passa a ser **re-executável por pack** (reaproveita a fonte existente). Resultado observável: no DEV, `listContentPacks` devolve as 4 áreas + `connectivity-baseline`; instalar as 4 cria 4 matrizes `AUDITLOG` inativas; um mesmo evento de autoatribuição gera **2 achados** (acessos + conformidade), cada um na sua matriz; a matriz do corpus fica vazia (v2) sem que ninguém toque no `active`.
**Status:** Planejamento
**Dependências:** [PLAN_CTX_MOTOR_PORTE_REGRAS](done/PLAN_CTX_MOTOR_PORTE_REGRAS.md) (M5 — Executado; P9 "1 matriz baseline por tipo de conector … destrinchar por área é evolução barata e fica para depois" é **esta** frente) · [ADR-0022](../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) (catálogo built-in; sync preserva estado do cliente) · [ADR-0024](../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) (matriz = unidade de ativação; a mesma regra em 2 matrizes = 2 achados; cooldown por matriz desde a `DT-CTX-COOLDOWN-MATRIZ-01`) · [ADR-0033](../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) / [ADR-0034](../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md) / [ADR-0035](../architecture/adr/ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md) (dialeto, vocabulário fechado, agregação) · [ADR-0032](../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md) (textos pt+en) · referência de conteúdo (leitura, nunca import — master §1.5): `sentinel/docs/rule-classifier/rules-catalog/<FAMÍLIA>/<REGRA>/AUDITLOG.md`.
**Escopo:** Schema (**1 valor de enum** em `PackArea` — metadado, sem DDL; `resources.tgz` conferido mesmo assim) | Catálogo (4 arquivos JSON novos; 2 antigos descontinuados) | Service lib (`content-packs.js`: `deprecated`, `twinOf`; `service.js`: install/list; `pack-sync.js`: matriz de pack descontinuado; `errors.js`) | Fixture de payloads | Testes | Docs de API/features | **App UI5 (mínimo):** o assistente reaproveita fonte existente (§9). **Sem motor novo** — nenhuma regra exige operador ou chave que o dialeto/vocabulário não tenha.
**Arquivos afetados:**
- `db/schema.cds` — `PackArea` ganha `COMPLIANCE` (`:116-125`)
- `srv/packs/btp-auditlog-identity.v1.json`, `srv/packs/btp-auditlog-security.v1.json`, `srv/packs/btp-auditlog-compliance.v1.json`, `srv/packs/btp-auditlog-platform.v1.json` — **NOVOS**: os 4 packs por área (§4.1)
- `srv/packs/btp-audit-baseline.v1.json`, `srv/packs/btp-auditlog-corpus.v1.json` — cabeçalho `deprecated.replacedBy` + `version` 2.0.0; regras permanecem no arquivo (fixture histórica dos testes puros)
- `srv/lib/content-packs.js` — `assertValid` aceita/valida `deprecated` e `twinOf`; `syncPlan` desativa tudo em pack descontinuado; `catalog()` confere paridade das gêmeas
- `srv/service.js` — `installContentPack` recusa pack descontinuado (`content_pack_deprecated`); `listContentPacks` omite descontinuados e expõe `connectorType`
- `srv/service.cds` — `PackCatalogEntry.connectorType` (aditivo)
- `srv/lib/pack-sync.js` — `ensureManagedMatrix` não cria matriz para pack descontinuado
- `srv/lib/errors.js`, `_i18n/messages*.properties`, `docs/api/00_Contrato_de_Erro.md` — código novo `content_pack_deprecated`
- `test/fixtures/auditlog-payloads-referencia.json` — 1 caso positivo real por regra dos 4 packs (+ negativos documentados); os 3 casos que faltam ao corpus (`access-principal-grant-self`, `access-principal-revoke-self`, `int-keystore-backup`)
- `test/lib/test-pack-areas.js` — **NOVO**: TC-AREA-1..16 (§5.1); `test/lib/test-pack-corpus.js` — reescrito para o estado descontinuado; `test/integration/test-rule-motor.js`, `test/integration/test-error-locale.js` — trocam o pack instalado nos cenários; `test/lib/test-watchdog.js` (TC-WDG-10) e `test/lib/test-normalize.js` (PACK×TABELA) — generalizados ao catálogo
- `docs/api/01_Motor_de_Regras.md`, `docs/api/requests/01_motor_de_regras.http`, `docs/api/requests/onboarding.http`, `docs/features/02_Content_Packs.md`, `docs/ROTEIRO_IMPLEMENTACAO.md` — os 5 packs, a descontinuação, o assistente por pack
- `mav-context-engine-shell/apps/ctx-onboarding/webapp/controller/Wizard.controller.js`, `webapp/i18n/i18n*.properties`, `dist/` — `_ensureSource` reaproveita fonte da mesma destination (§9)

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **1 pack = 1 matriz gerenciada = 1 conector** (M5/P9, decisão do operador 2026-08-23) — a divisão por área é *N packs do mesmo conector*, não 1 pack com N matrizes | Zero mudança no modelo `ContentPacks.matrix`/`ensureManagedMatrix`; cada área é um arquivo em `srv/packs/` com `connectorType: "AUDITLOG"`; a matriz herda a afinidade e o classificador já a filtra (`srv/lib/classifier.js:376-381`) |
| P2 | **Área = público que recebe e age** (ADR-0024 decisão 7: a matriz tem a sua lista de destinatários e a sua cadência de digest; RESOLVIDA §1: *"1~5 matrizes segregadas por área/tipo"*). Cada regra tem **uma casa** — a área da persona que age primeiro; a mesma detecção em outro público entra como **gêmea declarada** (`twinOf`), nunca por sobreposição implícita | As 4 áreas nomeiam persona e pergunta que respondem (§3.1); gêmeas limitadas a 5 (§3.4) com paridade byte a byte provada por teste; sobreposição por *acidente* (duas regras diferentes casando o mesmo evento em áreas diferentes) é defeito de conteúdo, medido por TC-AREA-6 |
| P3 | **`PackArea` são as áreas existentes + `COMPLIANCE`**: `IDENTITY` (Gestão de acessos), `SECURITY` (Segurança da informação), `BASIS` (Operação de plataforma) já estão no enum sem consumidor (`db/schema.cds:116-125`); `COMPLIANCE` nasce aqui **com** consumidor (invariante 11). Nome escolhido para não colidir com o conector `AUDITLOG` no vocabulário do produto | `S4` e `CONNECTIVITY` ficam como estão; TC-WDG-10 já exige área ∈ enum para todo pack |
| P4 | **Os dois packs antigos são descontinuados, não estendidos nem mantidos ao lado** — ambos são subconjuntos do conteúdo novo (as 6 da baseline e as 32 do corpus têm casa nas 4 áreas) e mantê-los instaláveis produziria achados duplicados por evento em toda instalação | Mecanismo mínimo `deprecated` (§3.3): pack descontinuado **não** aparece em `listContentPacks`, **não** instala (409), e no tenant onde já está instalado o `pack-sync` desativa as regras, remove os vínculos e republica a matriz **vazia** — sem tocar o `active` (ADR-0022) |
| P5 | **Nenhuma regra entra em pack sem payload real positivo na fixture** (lição 2 da M5: "traduzir o campo fielmente não faz a regra casar"; ADR-0022: alarme mudo é o pior modo de falha). Payload = registro cru do conector, cópia adaptada com fonte citada (`origem`), passado pelo normalizador **deste** produto com veredito exigido | O portão vale para as 53: as 32 re-alojadas já têm 29 casos (faltam 3); as 16 novas trazem o seu; regra cujo payload não puder ser obtido **fica fora do pack** e é registrada nominalmente como não-evidenciada (§4.1, coluna *Payload*) — nunca entra "para validar depois" |
| P6 | **Conteúdo re-alojado é byte-idêntico ao do corpus** (`definition`, `criticality`, `cooldownMinutes`, `notify`) salvo divergência que a ETAPA 0 encontre entre corpus e catálogo (lição 3 da M5: seed ≠ catálogo) e que o payload real resolva | `ruleKey` preservado (mesma identidade de catálogo em pack novo — o casamento por `ruleKey` é **por pack**, então não há colisão com as linhas do corpus instalado); TC-AREA-2 prova a bijeção corpus → áreas |
| P7 | **Criticidade e cooldown da M5** (P3/P7 de lá): P0→CRITICAL 15 min · P1→HIGH 30 · P2→MEDIUM 60 · P3→LOW 60; textos curtos pt+en; `classId`/`bucket`/`notifyChannel` do Sentinel continuam descartados (a matriz é o roteamento) | Regras novas seguem o mesmo mapa; agregação primeiro no arquivo, depois por criticidade decrescente (§3.3 da M5 — a ordem do arquivo é o `sortOrder`) |
| P8 | **Proteção por pack:** `COMPLIANCE` nasce `baselineProtected: true` (é o conteúdo de exigência normativa que o master §11.4 reserva a humano e que a IA nunca opera); `IDENTITY`/`SECURITY`/`BASIS` nascem `false` (precedente do corpus: com dezenas de regras o cliente precisa de granularidade). Em qualquer caso o cliente desliga por vínculo (`MatrixRules.enabled`) e ajusta overrides — a proteção barra só apagar a regra e desligá-la no catálogo (`srv/service.js:923-929`) | Gêmeas na `COMPLIANCE` são protegidas mesmo que a casa não seja — são linhas distintas de `Rules`; o guard já é por linha |
| P9 | **Toda matriz nasce inativa** (ADR-0024 d.4; M5/P8) — inclusive as 4 desta frente, e inclusive no DEV | A cadeia de runtime **ativa antes de semear**; a descontinuação dos packs antigos cria uma **janela sem detecção** entre o tick do sync e a ativação das áreas — declarada na tabela de corrida (§3.2) e aceita porque **não existe tenant produtivo** (GTM pendente); o procedimento para quando existir está em §3.3 |
| P10 | **Sem chave nova de vocabulário nesta frente.** Toda regra usa as 26 chaves `AUDITLOG` de `FIELD_LISTS` (`srv/connectors/normalize.js`). O que exigiria derivado novo (nome da role collection, `dataSubject`, `objectType` em `audit.data-access`) fica **declarado** como não-portável (ADR-0034 r.5) na §4.1.5, com a chave faltante nomeada | Regras LGPD desta frente discriminam só por `category` + `isSystemUser` + `actorId`; o refinamento por objeto é frente própria com payload medido |
| P11 | **O assistente de onboarding instala um pack por execução** e passa a ser **re-executável**: fonte já existente para a destination escolhida é reaproveitada, nunca recriada (a guarda de unicidade de destination recusaria) | Mudança mínima no shell (§9); a lista do passo 2 é dirigida pelo servidor (5 packs); passos 3–5 (destinatários, cadência, ativação) já são **por matriz** — exatamente o que a área pede |
| P12 | **Harvest = cópia adaptada com fonte citada** (ADR-0022 r.1; master §1.5): cada regra cita `source` (ruleId/arquivo do catálogo do Sentinel ou o pack de origem); `grep -rn "require.*sentinel" srv/ test/` → **0** permanece invariante | A derivação da ETAPA 0 lê o catálogo por script (49 `AUDITLOG.md`, 28 com `when`) e compara com o corpus — a lista de novas não é escrita à mão |

### 0.1 Correção de premissa herdada

- *"A matriz atual 'baseline' está pequena e simples"* — **verifica-se só em parte**: além da `btp-audit-baseline` (6 regras v1), o produto já tem o `btp-auditlog-corpus` (32 regras em árvore, M5, 2026-08-23) e o `connectivity-baseline` (1 regra): `ls srv/packs/` → 3 arquivos, 39 regras. O corpus **já porta as 28 regras do catálogo do Sentinel que têm `when` publicado para `AUDITLOG`** (+4 de limiar). O problema real não é volume, é **organização e público**: dois packs sobrepostos (a `role-collection-changed` da baseline e as `access-*` do corpus casam o mesmo evento), nenhum por área, nenhum com destinatário próprio.
- *"Operação = gestão de projetos, inovação etc."* — **não se verifica no conector**: o Audit Log do BTP registra o plano de controle da subaccount (XSUAA, Destination Service, CIS/Global Account, CPI e BAS via ALS). Não existe evento de projeto, backlog, entrega ou inovação — isso seria outra fonte (Cloud ALM `CALM`, em roadmap no ROTEIRO §4.5d; ferramentas de projeto não estão no catálogo de tipos). A 4ª área desta frente é **Operação de plataforma** (`BASIS`, como o master §2.2 já previa: "segurança, Basis, identidade, S/4"): perímetro, capacidade e entrega de artefatos.
- *"47 regras do Sentinel para AUDITLOG"* — medido em 2026-09-07: **49** arquivos `AUDITLOG.md` em 61 pastas; **28 com `when` publicado**, 13 declaram N/A (fonte é CF/IAS/CPI), 4 bloqueadas/placeholder (`AUTH_TRUST_CHANGE`, `CONN_CLOUDCONN_CHANGE`, `DEV_DEPLOY_SENSITIVE`, `DEV_BAS_MALWARE`), 1 watchdog (`AUDIT_GAP_DETECTED` — o nosso `source.silent`). As 28 estão todas no corpus; o que sobra para "novas" são **variantes validadas** e **candidatos com evidência** do próprio catálogo (§4.1).

---

## 1. Contexto

### 1.1 Estado atual

- **Catálogo**: `srv/packs/btp-audit-baseline.v1.json` (6 regras v1 `eventType`, `area: SECURITY`, `baselineProtected: true`, v1.0.2), `srv/packs/btp-auditlog-corpus.v1.json` (32 em `definition`, `connectorType: AUDITLOG`, `baselineProtected: false`, v1.0.0), `srv/packs/connectivity-baseline.v1.json` (1). `content-packs.js:86-99` lê a pasta inteira; `assertValid` (`:120-182`) exige `rules` não-vazio (`:128`) e valida `connectorType` contra `system-types` (`:135-140`).
- **Instalação/sync**: `installContentPack` (`srv/service.js:1436-1544`) cria as regras `origin: PACK` + v1 + `ContentPacks` + `ensureManagedMatrix` (`pack-sync.js:236-307`, grava `connectorType` do pack `:301`); `syncInstalledPacks` (`pack-sync.js:415-553`) **ignora pack que saiu do catálogo** (`:433` — "nada a fazer aqui": as regras continuam `enabled` e a matriz continua avaliando), só entra no diff com **version bump** (`:435-443`), desativa regra que saiu (`:497-502`), remove o vínculo e republica (`:526-541`).
- **Classificação**: `loadEligibleMatrices` (`classifier.js:332-390`) pula matriz com `connectorType` diferente do da fonte; cooldown por `(regra, fonte, matriz)` (RESOLVIDA §2).
- **Áreas**: `PackArea` (`db/schema.cds:116-125`) = `SECURITY | BASIS | IDENTITY | S4 | CONNECTIVITY`; só `SECURITY` e `CONNECTIVITY` têm consumidor.
- **Assistente** (`mav-context-engine-shell/apps/ctx-onboarding`): passo 1 cria a `Source` da destination escolhida (`Wizard.controller.js:743-768`, `Api.create("Sources")`) — numa 2ª execução a guarda de unicidade de destination recusa; passo 2 lista `listContentPacks` em `List mode="SingleSelectLeft"` (`Wizard.view.xml:352-358`) e instala **um** pack (`:811-827`); passos 3–5 configuram **a matriz daquele pack**.
- **Sobreposição hoje** (medido no conteúdo): baseline `role-collection-changed` (`eventType contains rolecollection`) × corpus `access-*`; `destination-changed` × `conn-dest-*`; `trust-config-changed` × `auth-idp-*`; `auth-failed` × `auth-client-auth-failed-burst`. Tenant com as duas matrizes ativas recebe **2 achados e 2 e-mails** por mudança de role collection.
- **Fixture**: `test/fixtures/auditlog-payloads-referencia.json` — 29 casos (27 positivos, 2 negativos) para 32 regras; **sem caso**: `access-principal-grant-self`, `access-principal-revoke-self`, `int-keystore-backup`.
- **Testes amarrados aos packs antigos**: `test-pack-corpus.js` (TC-PORT-1 congela as 32 chaves; TC-PORT-10 instala a baseline), `test-rule-motor.js` (`:300,:326,:700,:935-978` instalam/bumpam a baseline), `test-error-locale.js:167` (`PACK = 'btp-audit-baseline'`); puros sobre o JSON (continuam válidos com o arquivo intacto): `test-pack-sync.js:237,:301`, `test-rule-dsl.js:324` (TC-DSL-11), `test-normalize.js:160`.

### 1.2 Problema

1. **Sem público**: uma matriz "corpus" com 32 regras manda o mesmo digest para quem cuida de acessos, para o SOC, para o auditor e para o admin de plataforma — o modelo do ADR-0024 existe justamente para separar isso, e o conteúdo não usa.
2. **Sobreposição**: baseline e corpus se duplicam; quem instala os dois (o assistente oferece ambos) recebe achados em dobro.
3. **Cobertura parada**: variantes validadas no catálogo do Sentinel (queda de quota — 9 casos, subscrição SaaS — 49/43, atualização de subconta — 22, rajada severa de cliente OAuth — ≥100) e sinais que o vocabulário do produto já emite (`audit.data-access` / `audit.data-modification`, `service-binding.*`, `trust.*` fora do IdP, `scim user`) não têm regra.
4. **Sem semântica de descontinuação**: pack que sai do catálogo continua avaliando para sempre no tenant (`pack-sync.js:433`) — conteúdo que a MAV não mantém mais segue alarmando.

### 1.3 Objetivo (verificável)

- `listContentPacks` → 5 entradas: `btp-auditlog-identity`, `btp-auditlog-security`, `btp-auditlog-compliance`, `btp-auditlog-platform`, `connectivity-baseline`; `installContentPack('btp-audit-baseline')` e `('btp-auditlog-corpus')` → 409 `content_pack_deprecated` com `replacedBy`.
- Instalar as 4 → SQL: 4 linhas em `RULEMATRICES` com `ORIGIN='MAV'`, `CONNECTORTYPE='AUDITLOG'`, `ACTIVE=false`, `PUBLISHEDVERSION=1`; `MATRIXRULES` = 13/21/9/10; `RULES` com `PACK_PACKID` novo = 53; `COMPLIANCE` com `BASELINEPROTECTED=true`.
- No tenant DEV (corpus e baseline instalados): o 1º `pack-sync` pós-deploy deixa `RULES.ENABLED=false` nas 38 regras antigas, 0 `MATRIXRULES` nas 2 matrizes antigas e uma `MATRIXVERSIONS` nova (v2) por matriz com `SNAPSHOTRULES='[]'`; `RULEMATRICES.ACTIVE` dessas 2 **inalterado**.
- Com `IDENTITY` e `COMPLIANCE` ativas, 1 evento de autoatribuição semeado depois da ativação → **2** `FINDINGS` (`MATRIX_ID` distintos), ambos `NEW`, 2 linhas em `COOLDOWNSTATES`.
- Toda regra dos 4 packs tem caso positivo na fixture e casa o payload real pelo normalizador do produto (TC-AREA-8); `grep -rn "require.*sentinel" srv/ test/` → 0.
- O assistente, re-executado num tenant que já tem a fonte da destination escolhida, passa do passo 1 sem 409 e instala um 2º pack.

---

## 2. Modelo de dados

**Schema change de metadado (sem DDL):** um valor de enum.

```cds
// db/schema.cds — type PackArea (:116-125)
type PackArea : String(20) enum {
  SECURITY     = 'SECURITY';
  BASIS        = 'BASIS';
  IDENTITY     = 'IDENTITY';
  S4           = 'S4';
  CONNECTIVITY = 'CONNECTIVITY';
  // M6 — Auditoria e conformidade: integridade da trilha, dados pessoais (LGPD),
  // ação destrutiva/anti-forense. Nome distinto de AUDITLOG (que é conector).
  COMPLIANCE   = 'COMPLIANCE';
}
```

A coluna `ContentPacks.area` continua `NVARCHAR(20)`; o enum é validado por `TC-WDG-10` (`cds.model.definitions['mav.context.PackArea'].enum`) e não pelo banco. O build continua conferindo o `resources.tgz` (`scripts/check-build-resources.js`) — o CSN novo precisa chegar ao sidecar mesmo sem DDL.

**Contrato do arquivo de pack (aditivo, `srv/packs/*.json`):**

| Campo | Onde | Semântica |
|---|---|---|
| `deprecated: { replacedBy: [packId…], note?: {pt,en} }` | cabeçalho | Pack descontinuado: fora de `listContentPacks`, `installContentPack` → 409, `syncPlan` devolve tudo em `toDeactivate`, `ensureManagedMatrix` não cria matriz. `replacedBy` ⊂ ids do catálogo (conferido em `catalog()`), não-vazio |
| `twinOf: "<packId>/<ruleKey>"` | regra | Gêmea declarada: `definition` **deep-equal** à da regra-casa (conferido em `catalog()` — catálogo com gêmea divergente não carrega); `criticality`/`cooldownMinutes`/`notify` livres por pack. Instala como regra normal (linha própria de `Rules`) |
| `source` | regra | já existe no corpus; obrigatório em toda regra dos 4 packs (P12) |

**Contrato do service (aditivo):** `PackCatalogEntry` ganha `connectorType : String(30)` (nullable) — o assistente pode rotular/agrupar; `installContentPack` ganha o erro `content_pack_deprecated` (409, `detail` com `replacedBy`).

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `type PackArea` | **Existente** — ganha `COMPLIANCE` | `db/schema.cds:116` |
| `RuleMatrices.connectorType` | **Existente** | `db/schema.cds:325` |
| `ContentPacks` (`area`, `matrix`, `baselineProtected`) | **Existente** | `db/schema.cds:432-452` |
| `Rules.ruleKey`, `Rules.pack`, `Rules.definition` | **Existentes** | `db/schema.cds:250,:257,:261` |
| `assertValid`, `syncPlan`, `catalogOrder`, `catalog` | **Existentes** — alteradas | `srv/lib/content-packs.js:120,:238,:300,:86` |
| `ensureManagedMatrix`, `syncInstalledPacks` | **Existentes** — alteradas | `srv/lib/pack-sync.js:236,:415` |
| `installContentPack`, `listContentPacks` | **Existentes** — alteradas | `srv/service.js:1436,:2594` |
| `type PackCatalogEntry` | **Existente** — ganha `connectorType` | `grep -n "PackCatalogEntry" srv/service.cds` |
| `content_pack_deprecated` | **NOVO (criado neste PLAN)** | `srv/lib/errors.js` + bundles + contrato |
| 4 packs `btp-auditlog-*.v1.json` | **NOVOS (criados neste PLAN)** | `srv/packs/` |
| `test/lib/test-pack-areas.js` | **NOVO (criado neste PLAN)** | `test/lib/` |
| `_ensureSource` (assistente) | **Existente** — alterada | `mav-context-engine-shell/apps/ctx-onboarding/webapp/controller/Wizard.controller.js:743` |

---

## 3. Arquitetura — decisões

### 3.1 Decisão central: as 4 áreas são públicos, e cada regra tem uma casa

A proposta do operador (auditoria · segurança da informação · gestão de acessos · operação) é adotada com **duas correções**: "operação" é *operação de plataforma* (o conector não enxerga projeto/inovação — §0.1) e "auditoria" recebe definição fechada, senão vira o saco de tudo. O critério de partição é **quem recebe o digest e age** — é a dimensão que o ADR-0024 tornou operacional (destinatários e cadência por matriz).

| Área | `PackArea` / pack | Persona (quem recebe) | Pergunta que responde | Famílias do Sentinel absorvidas |
|---|---|---|---|---|
| **Gestão de acessos** | `IDENTITY` / `btp-auditlog-identity` | gestor de identidades/acessos; auditor SOX de acesso lógico | *Quem ganhou ou perdeu acesso, e quem fez isso?* | ACCESS (`ACCESS_GROUP`, `ACCESS_PRINCIPAL`), BEHAVIOR sobre identidade (`MASS_ROLE_REVOKE`, `MASS_USER_DELETE`), ciclo de vida de usuário |
| **Segurança da informação** | `SECURITY` / `btp-auditlog-security` | CISO / SOC | *Como o tenant confia, se autentica, guarda segredos e para onde se conecta?* | `AUTH_IDP`/`AUTH_LOGIN`/`AUTH_CLIENT`, CREDENTIALS, CONNECTIVITY, `INT_DATA` (material de segurança do CPI) |
| **Auditoria e conformidade** | `COMPLIANCE` / `btp-auditlog-compliance` | auditoria interna / compliance / DPO | *A trilha é íntegra? Dados pessoais são lidos e alterados conforme a política? Houve ação destrutiva ou anti-forense?* | `AUDIT_INTEGRITY` (gap, serviço desativado), categorias `audit.data-*` (LGPD), `BEHAVIOR_DESTRUCTIVE`, anti-forense (gêmeas) |
| **Operação de plataforma** | `BASIS` / `btp-auditlog-platform` | admin de plataforma / Basis / time de integração | *O que mudou no perímetro e na capacidade, e o que foi entregue em produção?* | INFRASTRUCTURE (`PLAT_LIFECYCLE`, `PLAT_ENTITLEMENT`), `INT_IFLOW` (deploy), subscrições SaaS |

**Regra de alocação:** a casa é a área da persona que **age primeiro** (playbook), nunca a que "também se interessa". Sobreposição legítima entra como gêmea declarada (§3.4). O cliente que quiser outra composição copia a matriz (`copyMatrix`) ou monta a sua — matriz `USER` vincula qualquer regra do catálogo.

**Opção rejeitada — 3 áreas (fundir Auditoria em Segurança):** o auditor não quer o digest do SOC (20+ regras, rotina de credenciais); quer as ~10 coisas que entram no relatório de conformidade e que **ninguém mais** vigia (trilha silenciada, dados pessoais). Sem a 4ª área esse conteúdo não tem casa. **Opção rejeitada — 5+ áreas (Credenciais separada de Segurança; Integração separada de Plataforma):** persona idêntica dos dois lados (SOC; time de plataforma) — separar seria dividir a mesma lista de e-mail em duas.

### 3.2 Tabela de corrida — o que a descontinuação alcança que já existia

| Caminho | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|
| `syncInstalledPacks` (política `pack-sync`) | tick de horas **+ execução pós-boot** | `ContentPacks.version ≠ catálogo.version` (o bump para 2.0.0 força a entrada) | pack descontinuado: `Rules.enabled=false` nas suas regras, 0 `MatrixRules`, `MatrixVersions` v+1 vazia, `ContentPacks.version=2.0.0`; **`RuleMatrices.active` intocado** |
| `classifyPending` (fecho de cada SCAN) | cadência da fonte (≥10 min) | matrizes `active ∧ publishedVersion ∧ afinidade` | achados — a matriz antiga, vazia, produz 0 |
| `installContentPack` + `setMatrixActive` (ato do cliente) | quando o cliente quiser | — | 4 matrizes novas publicadas v1 inativas → ativas |

**Quem chega primeiro:** o sync roda **no boot pós-deploy** (~0 s) — a detecção das matrizes antigas cessa no primeiro tick; as novas só detectam depois de install + ativação (ato humano). **Janela sem detecção = do deploy até a ativação das áreas**, aceita nesta frente porque não há tenant produtivo (P9). Procedimento quando houver (fica no runbook, §4.7): **release em duas etapas** — deploy 1 só com os packs novos (catálogo aditivo, antigos ainda vivos), cliente instala e ativa as áreas; deploy 2 com o `deprecated`. Estados terminais não conflitam: o sync grava composição, nunca ativação.

### 3.3 Descontinuação de pack: `deprecated` no catálogo (mínimo), não apagar o arquivo nem manter ao lado

| Critério | **A — `deprecated` no cabeçalho + esvaziar via sync (escolhida)** | B — apagar os 2 JSON do catálogo | C — manter os 2 packs vivos ao lado dos 4 |
|---|---|---|---|
| Tenant já instalado | regras desativadas, matriz esvaziada e republicada — estado consistente, com trilha (`lastSyncOutcome`) | **regras continuam `enabled` e a matriz continua avaliando para sempre** (`pack-sync.js:433`); limpeza só manual | duplicidade permanente |
| Assistente | não oferece (servidor omite) | não oferece | oferece 7 packs sobrepostos |
| Testes puros sobre o JSON (TC-DSL-11, `test-pack-sync`, PACK×TABELA) | intactos — o arquivo permanece com as regras | reescrever 3 suítes | intactos |
| Código | ~60 linhas (`content-packs`, `service`, `pack-sync`) + 1 erro tipado | 0 | 0 |
| Recorrência | catálogo **vai** evoluir (áreas de outros conectores, IAS/CF); a semântica de retirar conteúdo é custo único que toda retirada futura reusa (§3.5.1 do guia) | cada retirada repete a limpeza manual | — |

**B rejeitada:** deixa conteúdo que a MAV não mantém alarmando indefinidamente — o defeito exato que a ADR-0022 existe para impedir. **C rejeitada:** contradiz o objetivo (sobreposição). **A escolhida.** Semântica fechada: (1) `assertValid` aceita `deprecated` só com `replacedBy` não-vazio; (2) `listContentPacks` **omite** o descontinuado (instalado ou não — a matriz dele continua visível no app de matrizes, e o cliente a desativa quando quiser); (3) `installContentPack` recusa com `content_pack_deprecated` (409, `replacedBy` no `detail`); (4) `syncPlan(pack descontinuado)` → `toDeactivate` = todas as regras `PACK` habilitadas, `toUpdate/toCreate/toKey` vazios; (5) `ensureManagedMatrix` **não cria** matriz para pack descontinuado sem matriz; com matriz, o caminho existente remove os vínculos e republica (`pack-sync.js:526-541`); (6) `active` da matriz **nunca** é tocado — invariante do ADR-0022 preservado; (7) o arquivo mantém `rules` (fixture histórica) e recebe `version: "2.0.0"` para o sync entrar no diff.

**Migração de estado do cliente (overrides, destinatários) das matrizes antigas para as novas: não há.** As áreas são packs novos com linhas novas de `Rules`; o cliente configura a área (é o fluxo do assistente/app de matrizes). Aceito porque o único tenant instalado é o DEV.

### 3.4 Gêmeas declaradas × sem sobreposição × 1 pack com N matrizes

| Critério | **A — packs por área + gêmeas `twinOf` (escolhida)** | B — 1 pack `AUDITLOG` com N matrizes, regra em várias | C — sem sobreposição nenhuma |
|---|---|---|---|
| Modelo | zero mudança (P1) | `ContentPacks.matrix` 1:N, `ensureManagedMatrices`, install devolvendo N ids, assistente por matriz (passos 3–5 em laço), migração do corpus | zero |
| Auditor recebe autoatribuição/exclusão de subconta | sim (gêmea → linha própria → achado próprio; cooldown por matriz) | sim (mesma regra em 2 matrizes → 2 achados) | não — precisa copiar matriz |
| Drift de conteúdo | possível → **impedido no carregamento** (`catalog()` recusa gêmea ≠ casa) | impossível | — |
| Recorrência (próximos conectores: IAS, CF) | 4 arquivos por conector; a lista do assistente cresce 4 por conector | 1 arquivo por conector; assistente precisa de fluxo por matriz | 4 arquivos |

**B rejeitada nesta frente:** compra elegância de catálogo ao preço de reescrever install/sync/assistente e de migrar o corpus — custo único alto para uma recorrência que hoje é **1** (só o `AUDITLOG` tem corpus). Gatilho registrado para reavaliar: o 2º conector com packs por área (a lista do assistente passar de ~9 entradas). **C rejeitada:** esvazia a área de conformidade (§3.1). **A escolhida**, com teto: ≤ 5 gêmeas, todas na `COMPLIANCE`, todas de criticidade CRITICAL/HIGH, cada uma justificada na §4.1.3.

### 3.5 Portão de payload: a regra só existe se casar o registro real

Precedente da M5 (TC-PORT-16): traduzir o campo não garante o veredito — `attributes`/`secData` entram como **estrutura-em-string** (`JSON.stringify` do array de `{name, old, new}`; quando `new` é JSON aninhado as aspas ficam escapadas) e três regras nasceram mudas. Nesta frente o portão é **por regra, para as 53**: TC-AREA-8 exige 1 caso `casa:true` por `ruleKey` e falha nominalmente se faltar; os literais de `contains`/`regex` sobre `attributes`/`secData` (queda de quota, metering vazio, subscrição SaaS) são **fixados pelo teste**, não pela leitura do catálogo. Fonte dos payloads: os `AUDITLOG.md` do Sentinel documentam registros reais (cópia adaptada com `origem`), `test/lib/test-normalize.js` traz os medidos na F4 (`users`, `UserAuthenticationFailureEvent`, service binding, trust) e, para `audit.data-access`/`data-modification`, o **DEV** (o próprio produto grava DPP no ALS da subaccount via `@cap-js/audit-logging`, ADR-0018 — `SELECT NORMALIZED FROM MAV_CONTEXT_EVENTS WHERE NORMALIZED LIKE '%"category":"audit.data-access"%'`). Regra sem payload obtido **não entra** (P5) e é listada na nota de fecho com o comando que faltou.

### 3.6 Derivação por script, a partir do CATÁLOGO

A M5 derivou do seed (`rules-baseline.jsonl`) e descobriu que o catálogo já corrigira 1 valor. Aqui a ETAPA 0 **re-deriva do catálogo** (`AUDITLOG.md` × tabela de tradução `docs/api/01_Motor_de_Regras.md:193-205`), compara com as 32 do corpus e lista: (a) divergências corpus × catálogo (resolvidas pelo payload real e registradas), (b) variantes/candidatos com `when` expressável e evidência ≥ 1 registro — a lista de novas da §4.1 é o **resultado esperado** desse script (16); divergência no número é FAIL da etapa, não ajuste silencioso.

### 3.7 Diagrama

```
CATÁLOGO srv/packs/                          TENANT (por área = 1 matriz MAV, connectorType=AUDITLOG)
btp-auditlog-identity  ─install─▶ RuleMatrices "…Access management"      ─┐ destinatários: IAM
btp-auditlog-security  ─install─▶ RuleMatrices "…Information security"   ─┤ destinatários: SOC
btp-auditlog-compliance─install─▶ RuleMatrices "…Audit and compliance"   ─┤ destinatários: auditoria   (protegida;
btp-auditlog-platform  ─install─▶ RuleMatrices "…Platform operations"    ─┘ destinatários: Basis        5 gêmeas)
connectivity-baseline  (inalterado, connectorType NULL = todas as fontes)
btp-audit-baseline ┐ deprecated.replacedBy=[as 4] ─sync─▶ regras enabled=false, 0 vínculos, versão vazia,
btp-auditlog-corpus┘ version 2.0.0                          active INTOCADO; some do assistente; install → 409

EVENTO xsrolecollection2user CREATE onBehalfOf==targetUserId
  ─▶ IDENTITY  (access-principal-grant-self, casa)  ─▶ Finding #1 (matriz A) ─▶ digest IAM
  ─▶ COMPLIANCE(access-principal-grant-self, twinOf) ─▶ Finding #2 (matriz C) ─▶ digest auditoria
  (cooldown por (regra, fonte, matriz): nenhum cala o outro — RESOLVIDA §2)
```

---

## 4. Implementação

### 4.1 Os 4 packs (`srv/packs/btp-auditlog-<área>.v1.json`)

Cabeçalho comum: `packId`, `name`/`description` `{pt,en}`, `area`, `version: "1.0.0"`, `connectorType: "AUDITLOG"`, `baselineProtected` (P8), `rules[]` na ordem editorial (agregação → criticidade decrescente). Cada regra: `ruleKey`, `source`, `name`/`description` `{pt,en}` curtos e operacionais (P7), `definition` (árvore `when` [+ `aggregate`]), `criticality`, `cooldownMinutes`, `notify`; gêmea traz `twinOf`. Coluna **Origem**: *corpus* = re-alojada byte-idêntica (P6); *NOVA* = derivada nesta frente com a fonte citada. Coluna **Payload**: de onde vem o caso positivo da fixture (P5). Condições abaixo em forma condensada — o PROMPT emite o JSON; para as re-alojadas o JSON é o do corpus.

#### 4.1.1 `btp-auditlog-identity` — *BTP Audit Log — Gestão de acessos* / *Access management* · `IDENTITY` · não protegido · 13 regras

| # | `ruleKey` | Origem (`source`) | Crit./cooldown | Condição (`when` [+ `aggregate`]) | Payload |
|---|---|---|---|---|---|
| 1 | `mass-role-revoke` | corpus (`MASS_ROLE_REVOKE`) | MEDIUM/60 | `category=audit.configuration ∧ objectTypeNorm=xsrolecollection2user ∧ crudType=DELETE ∧ isSystemUser=false`; agg 5m by `actorId`, distinctCount(`targetUserId`) ≥3 | fixture atual |
| 2 | `mass-user-delete` | corpus (`MASS_USER_DELETE`) | MEDIUM/60 | `… objectTypeNorm='scim user' ∧ crudType=DELETE ∧ isSystemUser=false`; agg 5m by `actorId` count ≥3 | fixture atual |
| 3 | `access-principal-grant-self` | corpus (`ACCESS_PRINCIPAL_GRANT_SELF`) | CRITICAL/15 | `… xsrolecollection2user ∧ CREATE ∧ isSystemUser=false ∧ onBehalfOf exists ∧ targetUserId exists ∧ onBehalfOf eq @targetUserId` | **a criar** (Sentinel: SentinelSandbox 2026-01-20, linha 39812) |
| 4 | `access-principal-revoke-self` | corpus (`ACCESS_PRINCIPAL_REVOKE_SELF`) | CRITICAL/15 | idem com `DELETE` | **a criar** (Sentinel: validação 2026-04-22, 5 SELF) |
| 5 | `access-group-delete` | corpus | CRITICAL/15 | `xsrolecollection ∧ DELETE ∧ isSystemUser=false` | fixture atual |
| 6 | `access-group-role-add` | corpus | HIGH/30 | `xsrolecollection2role ∧ CREATE ∧ isSystemUser=false` | fixture atual (só negativo: `client/hcp_onboarding`) → **acrescentar positivo** |
| 7 | `access-group-role-remove` | corpus | HIGH/30 | idem `DELETE` | fixture atual |
| 8 | `access-principal-grant` | corpus | HIGH/30 | `xsrolecollection2user ∧ CREATE ∧ isSystemUser=false` | fixture atual |
| 9 | `access-group-create` | corpus | MEDIUM/60 | `xsrolecollection ∧ CREATE ∧ isSystemUser=false` | fixture atual |
| 10 | `access-principal-revoke` | corpus | MEDIUM/60 | `xsrolecollection2user ∧ DELETE ∧ isSystemUser=false` | fixture atual |
| 11 | `user-created` | **NOVA** — baseline `user-created` + Sentinel `ACCESS_USER_CREATE` ("port BTP `scim user CREATE`") | MEDIUM/60 | `category=audit.configuration ∧ any[objectTypeNorm='scim user', objectTypeNorm='users'] ∧ crudType=CREATE ∧ isSystemUser=false` — as duas grafias do XSUAA (Sentinel observou `scim user`; a F4 mediu `users`, `test-normalize.js:48`) | `MASS_USER_DELETE/AUDITLOG.md` (15 CREATE) + `test-normalize.js:48` |
| 12 | `user-deleted` | **NOVA** — Sentinel candidato `ACCESS_USER_DELETE` (unitária) | MEDIUM/60 | idem com `DELETE` | `MASS_USER_DELETE/AUDITLOG.md` (DELETE 2026-04-07T21:19) |
| 13 | `access-group-update` | corpus | LOW/60 | `xsrolecollection ∧ UPDATE ∧ isSystemUser=false` | fixture atual |

#### 4.1.2 `btp-auditlog-security` — *Segurança da informação* / *Information security* · `SECURITY` · não protegido · 21 regras

| # | `ruleKey` | Origem | Crit./cooldown | Condição | Payload |
|---|---|---|---|---|---|
| 1 | `auth-client-auth-failed-burst` | corpus (`AUTH_CLIENT_AUTH_FAILED_BURST`) | MEDIUM/60 | `category=audit.security-events ∧ eventName=PrincipalAuthenticationFailure ∧ principalRef startsWith sb-`; agg 10m by `principalRef` count ≥10 | fixture atual |
| 2 | `auth-client-auth-failed-burst-severe` | **NOVA** — Sentinel V1 (≥100/10m; medido: 1 cliente com 102/10 min) | HIGH/30 | mesmo `when`; threshold ≥100 | mesmo caso do #1 |
| 3 | `auth-failed-burst` | **NOVA** — Sentinel `AUTH_LOGIN_FAILED_BURST` (N/A no landscape deles — SSO; shape humano medido na F4) | HIGH/30 | `category=audit.security-events ∧ eventType=authentication.failed ∧ principalRef exists ∧ principalRef notRegex ^sb-`; agg 15m by `principalRef` count ≥10. **Não** filtra `isSystemUser` (o `user` top-level dos security-events é `UNKNOWN_USER`) | `test-normalize.js:85` (`UserAuthenticationFailureEvent`) |
| 4 | `auth-idp-delete` | corpus | CRITICAL/15 | `objectTypeNorm=identityprovider ∧ DELETE ∧ isSystemUser=false` | fixture atual |
| 5 | `auth-idp-create` | corpus | HIGH/30 | idem `CREATE` | fixture atual |
| 6 | `auth-idp-update` | corpus | HIGH/30 | idem `UPDATE` | fixture atual |
| 7 | `trust-config-changed` | **NOVA** — baseline `trust-config-changed`; substituto grosso do `AUTH_TRUST_CHANGE` (bloqueado por shape no Sentinel) | HIGH/30 | `eventType startsWith trust. ∧ not(objectTypeNorm eq identityprovider)` — cobre identity zone, *token keys* e os `IdentityProvider*Event`/`IdentityZone*Event` dos security-events (`normalize.js:60,:74-77`) **sem** duplicar os `auth-idp-*` | `test-normalize.js` (`RAW_SECURITY_IDP`) |
| 8 | `cred-oauth-client-delete` | corpus | HIGH/30 | `objectType in [application, apiaccess] ∧ crudType=DELETE` (sem `isSystemUser` — decisão do catálogo) | fixture atual |
| 9 | `cred-dest-secret-change` | corpus | HIGH/30 | Destination `Update`+`END`+`success` ∧ `attributes regex (?:^\|, )(?:clientSecret\|Password\|User\|clientId\|tokenServiceURL)(?:,\|$)` | fixture atual |
| 10 | `cred-dest-cert-upload` | corpus | HIGH/30 | Destination `Create`+`END` ∧ `attributes contains "Authentication":"ClientCertificateAuthentication"` (escapado) | fixture atual |
| 11 | `service-binding-created` | **NOVA** — baseline `service-binding-emitted` ("medido na F4"); Sentinel `CRED_SVCKEY_CREATE` é CF-only | HIGH/30 | `category=audit.configuration ∧ eventType=service-binding.created` (sem `isSystemUser`: chave emitida por pipeline técnico também importa) | `test-normalize.js` / probe F4 — **portão** |
| 12 | `int-keystore-backup` | corpus (`INT_KEYSTORE_BACKUP`) | HIGH/30 | `category=audit.security-events ∧ secData contains "objectType":"Backup ` | **a criar** (Sentinel `CPI_TESTS_AUDITLOG.xlsx` R62/R63) |
| 13 | `cred-oauth-client-create` | corpus | MEDIUM/60 | `objectType in [application, apiaccess] ∧ CREATE` | fixture atual |
| 14 | `service-binding-deleted` | **NOVA** | MEDIUM/60 | `eventType=service-binding.deleted` | idem #11 — **portão** |
| 15 | `conn-dest-create` | corpus | MEDIUM/60 | Destination `Create`+`END`+`success` ∧ `isSystemUser=false` | fixture atual |
| 16 | `conn-dest-update` | corpus | MEDIUM/60 | idem `Update` (permissiva — co-dispara com #9, aceito no catálogo) | fixture atual |
| 17 | `conn-dest-delete` | corpus | MEDIUM/60 | idem `Delete` | fixture atual |
| 18 | `int-security-material-change` | corpus | MEDIUM/60 | `secData contains` X.509 Key-Pair ∨ X.509 Certificate ∨ Security Material | fixture atual |
| 19 | `int-credential-change` | corpus | MEDIUM/60 | `secData contains "objectType":"Credential"` | fixture atual |
| 20 | `int-jdbc-datasource-change` | corpus | MEDIUM/60 | `secData contains "objectType":"Data Source"` | fixture atual |
| 21 | `auth-failed` | **NOVA** — baseline `auth-failed` (unitária) | LOW/60, **notify: false** (fica no relatório; a rajada #3 é quem avisa) | `category=audit.security-events ∧ eventType=authentication.failed ∧ principalRef exists ∧ principalRef notRegex ^sb-` | `test-normalize.js:85` |

#### 4.1.3 `btp-auditlog-compliance` — *Auditoria e conformidade* / *Audit and compliance* · `COMPLIANCE` · **protegido** · 9 regras

| # | `ruleKey` | Origem | Crit./cooldown | Condição | Payload |
|---|---|---|---|---|---|
| 1 | `mass-subaccount-delete-prod` | **gêmea** `twinOf: btp-auditlog-platform/mass-subaccount-delete-prod` — destruição de tenant inteiro e da sua trilha (MITRE T1485; LGPD Art. 48/50 no catálogo) | CRITICAL/15 | = casa | = casa |
| 2 | `personal-data-read-burst` | **NOVA** — categoria `audit.data-access` do ALS (DPP; 5.511 registros "data read event" no landscape do Sentinel, sem regra lá) | HIGH/30 | `category=audit.data-access ∧ isSystemUser=false`; agg 1h by `actorId` count ≥100 (limiar: leitura em massa de dados pessoais por uma pessoa; ajuste = cópia da regra) | **DEV** (DPP do próprio produto, ADR-0018) — **portão** |
| 3 | `access-principal-grant-self` | **gêmea** `…identity/access-principal-grant-self` — autoconcessão (SoD; SOX Logical Access) | CRITICAL/15 | = casa | = casa |
| 4 | `access-principal-revoke-self` | **gêmea** `…identity/access-principal-revoke-self` — anti-forense (NIST AU-9) | CRITICAL/15 | = casa | = casa |
| 5 | `plat-subaccount-delete` | **gêmea** `…platform/plat-subaccount-delete` — perda da trilha da subconta | CRITICAL/15 | = casa | = casa |
| 6 | `audit-source-silent` | **NOVA** — `connectivity-baseline/source-silent` (mesma semântica, escopo `AUDITLOG`) + Sentinel `AUDIT_GAP_DETECTED` (P0 batch) | HIGH/**0** | `eventType=source.silent` — a matriz só recebe fontes `AUDITLOG`, logo "trilha de auditoria silenciosa" | `test/lib/test-watchdog.js` (sintético) |
| 7 | `int-keystore-backup` | **gêmea** `…security/int-keystore-backup` — exfiltração de chaves (NIST AU-9; LGPD Art. 50) | HIGH/30 | = casa | = casa |
| 8 | `audit-service-metering-empty` | **NOVA** — Sentinel `AUDIT_SVC_DEACTIVATED` variante `AUDIT_SVC_METERING_EMPTY_SAP_ALS` (heurística opt-in; 0 transições reais e 28 FPs sem o guardrail) | MEDIUM/60 | `category=audit.configuration ∧ objectType='Tenant Metering' ∧ objectIdType=METERING ∧ attributes contains "connections" ∧ attributes contains "new":"[]" ∧ attributes notContains "old":""` — literais fixados pelo payload; **sem** `isSystemUser` (ator é o próprio serviço) | `AUDIT_SVC_DEACTIVATED/AUDITLOG.md` (positivo sintético do shape + o FP como **negativo**) |
| 9 | `personal-data-modified` | **NOVA** — categoria `audit.data-modification` | MEDIUM/60 | `category=audit.data-modification ∧ isSystemUser=false` (o `ws-manager` do BAS chega com `user=sb-…` → excluído) | **DEV** — **portão**; negativo: BAS `ws-manager` (`DEV_BAS_LOGIN_ANOMALY/AUDITLOG.md`) |

#### 4.1.4 `btp-auditlog-platform` — *Operação de plataforma* / *Platform operations* · `BASIS` · não protegido · 10 regras

| # | `ruleKey` | Origem | Crit./cooldown | Condição | Payload |
|---|---|---|---|---|---|
| 1 | `mass-subaccount-delete-prod` | corpus (casa) | CRITICAL/15 | `objectType=DELETE ∧ objectEntity=…accounts.model.Subaccount ∧ isSystemUser=false ∧ attributes notContains NOT_USED_FOR_PRODUCTION`; agg 1h by `actorId` count ≥2 | fixture atual (só negativo) → **acrescentar positivo** (`usedForProduction: USED_FOR_PRODUCTION`) |
| 2 | `plat-subaccount-delete` | corpus | CRITICAL/15 | `objectType=DELETE ∧ objectEntity=…Subaccount ∧ isSystemUser=false` | fixture atual |
| 3 | `plat-subaccount-create` | corpus | HIGH/30 | idem `CREATE` | fixture atual |
| 4 | `plat-quota-decrease` | **NOVA** — Sentinel `PLAT_QUOTA_DECREASE` (9 validados) | HIGH/30 | `objectEntity=…entitlements.model.ServicePlanAssignmentLog ∧ isSystemUser=false ∧ attributes contains "totalAssignedAmount":"-` (escape fixado pelo payload — `new` é JSON aninhado) | `PLAT_QUOTA_CHANGE/AUDITLOG.md` |
| 5 | `plat-entitlement-change` | corpus | MEDIUM/60 | `objectEntity=…AssignedEntitlement ∧ isSystemUser=false` | fixture atual |
| 6 | `plat-quota-change` | corpus | MEDIUM/60 | `objectEntity=…ServicePlanAssignmentLog ∧ isSystemUser=false` (co-dispara com #4 na queda — aceito, como no catálogo) | fixture atual |
| 7 | `plat-saas-subscription-created` | **NOVA** — Sentinel candidato `PLAT_SAAS_SUBSCRIPTION_CREATE` (49 observados; era o FP do predicado antigo) | MEDIUM/60 | `objectType=CREATE ∧ objectEntity startsWith RootSubscription ∧ isSystemUser=false` | `PLAT_SUBACCOUNT_CREATE/AUDITLOG.md` |
| 8 | `plat-saas-unsubscribed` | **NOVA** — `PLAT_SAAS_UNSUBSCRIBE` (43) | MEDIUM/60 | idem `DELETE` | `PLAT_SUBACCOUNT_DELETE/AUDITLOG.md` |
| 9 | `int-iflow-deploy` | corpus | MEDIUM/60 | `objectType=Deployment ∧ objectIdType=BUNDLE ∧ attributes contains runtimeLocationId … cloudintegration` | fixture atual |
| 10 | `plat-subaccount-update` | **NOVA** — candidato `PLAT_SUBACCOUNT_UPDATE` (22 observados) | LOW/60 | `objectType=UPDATE ∧ objectEntity=…Subaccount ∧ isSystemUser=false` | `PLAT_SUBACCOUNT_CREATE/AUDITLOG.md` |

#### 4.1.5 Declarado e fora (ADR-0034 r.5 — não-portável nomeado)

| Regra/variante do catálogo | Por que não entra | Chave/evidência faltante |
|---|---|---|
| `ACCESS_PRINCIPAL_GRANT/REVOKE` variante PRIV_RC (role collection privilegiada → P0), `MASS_ROLE_REVOKE_PRIVILEGED` | o nome da role collection vive em `object.id.rolecollection_name`, fora do vocabulário | derivado `roleCollectionName` (frente de vocabulário; consumidor: 3 regras) |
| `AUTH_TRUST_CHANGE` (flip de `active` do IdP) | bloqueado por shape no emissor (`old == new`) | — (o #7 de SECURITY é o substituto grosso) |
| `CONN_CLOUDCONN_CHANGE`, `CONN_PROXY_ROUTE_CHANGE`, `PLAT_ENV_*`, `CRED_SVCKEY_*` (CF), `CPI_*` (MPL), `AUDIT_CONFIG_CHANGE` (IAS) | fonte é outro conector | pack do conector dono (CF_EVENTS já tem leitor — F4d) |
| `DEV_BAS_*`, `DEV_DEPLOY_SENSITIVE` | sem shape/evidência no ALS | — |
| `PLAT_ENTITLEMENT_REMOVED` | detecta a **mesma** operação de `plat-quota-decrease` (9 = 9 no catálogo) — uma só entra | — |
| Refinamento LGPD por objeto/atributo/data subject | `audit.data-*` só deriva `eventType` (`normalize.js:623-624`) | derivar `objectType`/`attributes`/`dataSubject` para as duas categorias **com payload medido** (frente de vocabulário; consumidor: as 2 regras de COMPLIANCE) |
| `PLAT_SUBACCOUNT_TOUCH_AND_GO`, `CONN_DEST_TOUCH_AND_GO`, `SELF_GRANT_REVOKE_PAIR`, Insights I1/I2 | correlação entre eventos/regras — outro domínio (ADR-0033 escopo) | pilar Analyze |

### 4.2 `srv/lib/content-packs.js`

```js
// assertValid — DEPOIS (junto da validação de connectorType, :135-140)
// Pack DESCONTINUADO: continua no catálogo (o arquivo é a fixture histórica e o
// índice de texto das matrizes já instaladas), mas não é oferecido nem instalado,
// e o sync esvazia o que houver instalado. `replacedBy` aponta para onde o
// conteúdo foi — é o que o 409 devolve ao cliente.
if (pack.deprecated !== undefined) {
  const rb = pack.deprecated?.replacedBy;
  if (!Array.isArray(rb) || !rb.length || rb.some((id) => typeof id !== 'string' || !id)) {
    throw invalidPack(`'deprecated.replacedBy' obrigatório e não-vazio`);
  }
}
// … por regra: `twinOf` tem forma "<packId>/<ruleKey>"; a PARIDADE é conferida em
// catalog() (precisa dos dois packs). Gêmea sem forma válida é recusada aqui.

// syncPlan — DEPOIS (após o curto-circuito de origin USER, :240-242)
if (catalogPack.deprecated) {
  // Tudo que está instalado deste pack sai de cena: desativar (nunca deletar —
  // achados históricos apontam para estas regras). Sem toCreate/toUpdate/toKey.
  const gone = installed.filter((r) => r.origin === 'PACK' && r.enabled !== false)
    .map((r) => ({ ID: r.ID, name: r.name }));
  return { toUpdate: [], toCreate: [], toDeactivate: gone, toKey: [] };
}

// catalog() — DEPOIS do parse/sort: paridade das gêmeas e existência do replacedBy.
// Falha no CARREGAMENTO (boot/teste), não na instalação: catálogo com gêmea
// divergente é conteúdo errado no repositório, e o CI é o gate de conteúdo (ADR-0022 r.1).
function assertCatalogConsistent(packs) {
  const byId = new Map(packs.map((p) => [p.packId, p]));
  for (const p of packs) {
    for (const id of p.deprecated?.replacedBy ?? []) {
      if (!byId.has(id)) throw invalidPack(`${p.packId}: replacedBy '${id}' não existe no catálogo`);
    }
    for (const r of p.rules ?? []) {
      if (!r.twinOf) continue;
      const [homeId, homeKey] = String(r.twinOf).split('/');
      const home = byId.get(homeId)?.rules?.find((h) => h.ruleKey === homeKey);
      if (!home) throw invalidPack(`${p.packId}/${r.ruleKey}: twinOf '${r.twinOf}' não existe`);
      if (home.twinOf) throw invalidPack(`${p.packId}/${r.ruleKey}: gêmea de gêmea`);
      if (normalizeValue(r.definition) !== normalizeValue(home.definition)) {
        throw invalidPack(`${p.packId}/${r.ruleKey}: definition diverge da casa '${r.twinOf}'`);
      }
    }
  }
}
```

`CONTENT_FIELDS` **não muda** (`twinOf`/`source` são metadados de catálogo, não conteúdo do tenant). `localizedTextIndex` continua indexando os descontinuados (as matrizes deles seguem no tenant e precisam do swap de idioma).

### 4.3 `srv/service.js`

```js
// installContentPack — ANTES do `already` (:1445): pack descontinuado não instala.
if (pack.deprecated) return req.reject(contentPackDeprecated(packId, pack.deprecated.replacedBy)); // 409

// listContentPacks (:2601-2609) — DEPOIS
return packs.catalog()
  .filter((p) => !p.deprecated)          // some do assistente e de qualquer lista
  .map((p) => ({ …, connectorType: p.connectorType ?? null }));
```

`content_pack_deprecated` entra em `srv/lib/errors.js` (409), nos 3 bundles `_i18n/messages*.properties` e em `docs/api/00_Contrato_de_Erro.md` — `test/lib/test-error-contract-sync.js` cobra a paridade.

### 4.4 `srv/lib/pack-sync.js`

```js
// ensureManagedMatrix — logo após resolver catalogPack (:236-249)
// Pack descontinuado sem matriz (tenant pré-ADR-0024 que nunca sincronizou):
// não há o que criar — criar seria ressuscitar o conteúdo que o sync está
// aposentando. Com matriz, o caminho normal remove os vínculos das regras
// desativadas e republica (:526-541) — a matriz fica vazia e o `active` intocado.
if (catalogPack?.deprecated && !pack.matrix_ID) return { created: false, matrixId: null };
```

`syncInstalledPacks` não muda: o bump para `2.0.0` faz o pack entrar no diff (`:435`), `syncPlan` devolve tudo em `toDeactivate`, e `outcome` registra `"v2.0.0: … N desativada(s)"` em `lastSyncOutcome` — acrescentar o prefixo `descontinuado → <replacedBy>` ao `outcome` quando `catalogPack.deprecated`.

### 4.5 Packs antigos — cabeçalho

```json
"version": "2.0.0",
"deprecated": { "replacedBy": ["btp-auditlog-identity", "btp-auditlog-security", "btp-auditlog-compliance", "btp-auditlog-platform"],
                "note": { "pt": "Conteúdo reorganizado por área (M6).", "en": "Content reorganized by area (M6)." } }
```

`rules` permanecem (fixture histórica de `test-rule-dsl` TC-DSL-11, `test-pack-sync` e `test-normalize` PACK×TABELA). `baselineProtected: true` da baseline não impede o sync de desativar — o guard é do service (`:923-929`), o sync escreve pelo `db`.

### 4.6 Fixture `test/fixtures/auditlog-payloads-referencia.json`

Passa a cobrir os 4 packs: 1 positivo por `ruleKey` (53) + negativos onde o catálogo documenta o não-caso (ator de sistema, subconta não-produtiva, metering com `old=""`, BAS `ws-manager` em `data-modification`). Cada caso mantém `origem` (arquivo do catálogo / `test-normalize.js` / `DEV <tenant> <data>`). Os 3 casos ausentes do corpus entram aqui.

### 4.7 Docs

`docs/api/01_Motor_de_Regras.md` §"Content packs do produto": tabela dos 5 packs + os 2 descontinuados (semântica do `deprecated`, o 409), `connectorType` no `PackCatalogEntry`, gêmeas; `docs/api/requests/*.http`: instalar as 4 e o 409; `docs/features/02_Content_Packs.md`: áreas/personas, gêmeas, "um pack por execução do assistente", limitação conhecida (lista cresce por conector; gatilho da §3.4); `docs/operations/runbooks/`: procedimento de descontinuação em 2 deploys (§3.2); `docs/ROTEIRO_IMPLEMENTACAO.md`: M6 registrada como frente do motor. `npm run gen:index` + `npm run gen:openapi` (o `service.cds` muda).

---

## 5. Testes

### 5.1 Cenários (`test/lib/test-pack-areas.js`, cds.test em memória, contrato 0/42/FAIL)

| # | Cenário | Esperado |
|---|---|---|
| TC-AREA-1 | Catálogo: exatamente 4 packs `btp-auditlog-*` com `connectorType: AUDITLOG`, `area` ∈ {IDENTITY, SECURITY, COMPLIANCE, BASIS}, contagens 13/21/9/10, `COMPLIANCE` protegido e só ele | conjunto de `ruleKey` por pack **congelado** (como TC-PORT-1); divergência = FAIL nomeando |
| TC-AREA-2 | Bijeção corpus → áreas: cada uma das 32 `ruleKey` do corpus aparece como **casa** em exatamente 1 pack novo, com `definition`/`criticality`/`cooldownMinutes`/`notify` byte-idênticos | mutação M-AREA-1 (alterar 1 literal numa re-alojada) → FAIL |
| TC-AREA-3 | Gêmeas: ≤5, todas em `COMPLIANCE`, `twinOf` resolve, `definition` deep-equal à casa; `catalog()` **lança** `content_pack_invalid` com gêmea divergente ou `twinOf` inexistente | M-AREA-2 (mudar 1 nó da gêmea) → o catálogo não carrega |
| TC-AREA-4 | `assertValid`: `deprecated` sem `replacedBy` → recusa; `replacedBy` para id inexistente → `catalog()` recusa; `deprecated` válido com `rules` preenchidas → aceita | M-AREA-3 (remover a validação) → FAIL |
| TC-AREA-5 | `listContentPacks` omite os 2 descontinuados (instalados ou não) e traz `connectorType`; `installContentPack('btp-audit-baseline')` → 409 `content_pack_deprecated` com `replacedBy` no detail; 0 linhas criadas | M-AREA-4 (install ignora `deprecated`) → FAIL |
| TC-AREA-6 | **Sem sobreposição acidental**: para cada caso positivo da fixture, o conjunto de regras (dos 4 packs) que casa o evento = {a casa} ∪ {gêmeas declaradas dela} — nenhuma regra de outra área casa por acidente (exceções documentadas: `conn-dest-update`×`cred-dest-secret-change`, `plat-quota-change`×`plat-quota-decrease`, `auth-client-*`×`-severe`, `auth-failed`×`auth-failed-burst`) | lista de exceções é literal no teste; caso fora dela = FAIL |
| TC-AREA-7 | Retirada pelo sync: tenant com corpus **e** baseline instalados (linhas semeadas direto no `db`, versões 1.x) → `syncInstalledPacks` → 38 regras `enabled=false`, 0 `MatrixRules` nas 2 matrizes, `MatrixVersions` v+1 com `snapshotRules='[]'`, `ContentPacks.version='2.0.0'`, `lastSyncOutcome` contém `descontinuado`; `RuleMatrices.active` **igual ao antes** (testar com `true`); 2ª passada é no-op | M-AREA-5 (`syncPlan` sem o curto-circuito) → FAIL; M-AREA-6 (sync tocar `active`) → FAIL |
| TC-AREA-8 | **Portão de payload**: toda `ruleKey` dos 4 packs tem ≥1 caso `casa:true`; cada caso passa por `normalize('AUDITLOG', raw)` e `compile(definition).test(evento)` devolve o veredito esperado (positivos e negativos) | regra sem caso ou muda → FAIL nomeando; M-AREA-7 (trocar o literal escapado de `plat-quota-decrease`) → FAIL |
| TC-AREA-9 | Paridade PACK×TABELA e vocabulário para os 4 packs (TC-PORT-7/TC-WDG-10 generalizados): todo `category`/`eventType` em `eq`/`in`/`startsWith` é emitido; toda chave da árvore/`groupBy` ∈ vocabulário | — |
| TC-AREA-10 | i18n: 53 regras + 4 cabeçalhos com `name`/`description` em pt **e** en; `source` presente em todas | — |
| TC-AREA-11 | Instalar cada pack → matriz `origin MAV`, `connectorType AUDITLOG`, `active false`, `publishedVersion 1`, vínculos = nº de regras, `sortOrder` = ordem do arquivo (agregação primeiro), `baselineProtected` conforme P8; reinstalar → `skipped:true` | — |
| TC-AREA-12 | Gêmea gera 2 achados: `IDENTITY` e `COMPLIANCE` ativas, evento de autoatribuição → 2 `Findings` (`matrix` distintos), ambos `NEW`, 2 `CooldownStates` | herda TC-M24; M-AREA-8 (gêmea instalada como referência à mesma `Rules`) → FAIL |
| TC-AREA-13 | Regra nova de limiar detecta: `SECURITY` ativa, 100 `PrincipalAuthenticationFailure` do mesmo `principalRef` em 10 min → `auth-client-auth-failed-burst` **e** `-severe` (1 achado cada); com 10 → só a primeira | — |
| TC-AREA-14 | Proteção: em regra da `COMPLIANCE`, `DELETE` → `rule_baseline_protected`; `PATCH enabled:false` → recusa; `PATCH MatrixRules enabled:false` → 200 (liveness do cliente) | — |
| TC-AREA-15 | Afinidade preservada: matriz de área **não** avalia fonte `CF_EVENTS` (TC-PORT-11 com pack trocado); `connectivity-baseline` intacto (1 regra, `connectorType` NULL) | — |
| TC-AREA-16 | Erro tipado: `content_pack_deprecated` em `errors.js`, nos 3 bundles e no contrato (`test-error-contract-sync`) | — |

Suítes existentes a alinhar: `test-pack-corpus.js` (TC-PORT-1 passa a exigir `deprecated`; TC-PORT-10 vira "baseline recusa instalar"; TC-PORT-11/12 usam `btp-auditlog-identity`), `test-rule-motor.js` (`:300,:326,:700,:935-978` → `btp-auditlog-identity`; o cenário de bump de versão usa um pack novo), `test-error-locale.js:167` (`PACK` → área), `test-watchdog.js` TC-WDG-10 (`catalogo.length >= 2` → `>= 5`), `test-normalize.js:160` (PACK×TABELA itera os 5 packs vivos). Baseline de suíte anotado antes (57 suítes em 2026-09-01).

### 5.2 Cadeia de observação — DEV us10-001 (runtime obrigatório; **ativar antes de semear**, P9)

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Deploy com o CSN novo | `tar -tzf` do `resources.tgz` contém `COMPLIANCE`; `cf logs mav-ctx-srv --recent` sem erro de boot (o `catalog()` valida gêmeas no boot) | boot falha nomeando pack/regra → conteúdo errado no repositório |
| 2 | Retirada automática | `SELECT PACKID, VERSION, LASTSYNCOUTCOME FROM MAV_CONTEXT_CONTENTPACKS` → 2 linhas `2.0.0` com `descontinuado`; `SELECT COUNT(*) FROM MAV_CONTEXT_RULES WHERE PACK_PACKID IN ('btp-audit-baseline','btp-auditlog-corpus') AND ENABLED=true` → **0**; `SELECT MATRIX_ID, VERSION, SNAPSHOTRULES FROM MAV_CONTEXT_MATRIXVERSIONS` → versão nova com `[]` para as 2; `SELECT ID, ACTIVE FROM MAV_CONTEXT_RULEMATRICES` das 2 = valor anterior | `pack-sync` não entrou no diff → bump de versão ausente; `active` mudou → §4.4 tocou o que não devia |
| 3 | Catálogo servido | `GET /main/listContentPacks()` → 5 entradas, nenhuma descontinuada, `connectorType` preenchido nas 4; `POST installContentPack {btp-audit-baseline}` → **409** `content_pack_deprecated` | — |
| 4 | Instalação das 4 | SQL: 4 `RULEMATRICES` `ORIGIN='MAV' AND CONNECTORTYPE='AUDITLOG' AND ACTIVE=false AND PUBLISHEDVERSION=1`; `MATRIXRULES` agrupado por matriz = 13/21/9/10; `RULES` novas = 53; `COMPLIANCE` com `BASELINEPROTECTED=true` em todas as 9 | — |
| 5 | Gêmea = 2 públicos | `setMatrixActive(true)` em IDENTITY e COMPLIANCE (trilha `ACTIVECHANGEDBY`) → semear 1 `xs_rolecollection2user CREATE` com `onBehalfOf == user_id` **depois** → `SELECT MATRIX_ID, STATUS FROM MAV_CONTEXT_FINDINGS WHERE RULE_ID IN (…)` → 2 linhas `NEW`, `MATRIX_ID` distintos; `COOLDOWNSTATES` → 2 | 1 achado só → afinidade/cooldown; 0 → semeou antes de ativar |
| 6 | Limiar novo | SECURITY ativa → semear 100 falhas do mesmo `sb-…` em 10 min → 2 achados de agregação (`burst` + `severe`), livro de contribuições com 100 | — |
| 7 | Assistente re-executável | no Work Zone, abrir o assistente num tenant com fonte existente → passo 1 mostra "fonte reaproveitada", sem 409 → passo 2 lista 5 packs → instalar `btp-auditlog-security` → passo 5 ativa **essa** matriz (captura de tela) | 409 no passo 1 → §9 não chegou ao `dist/`; lista com 7 → `listContentPacks` não filtra |
| 8 | LGPD (portão em runtime) | `SELECT COUNT(*) FROM MAV_CONTEXT_EVENTS WHERE NORMALIZED LIKE '%"category":"audit.data-access"%'` — **>0** → o payload real vai para a fixture e, com COMPLIANCE ativa, leituras repetidas pelo app de evidência provocam `personal-data-read-burst`; **=0** → as 2 regras LGPD **saem do pack** nesta entrega (P5) e a nota de fecho registra o comando | — |
| 9 | Digest por matriz | e-mail real por matriz ativa com `deliveryId` verdadeiro (mecânica existente, RESOLVIDA §1) | — |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Testes amarrados aos packs antigos (7 arquivos, §1.1) quebram em bloco | falso vermelho em massa | lista nominal na §5.1; os puros sobre o JSON continuam válidos porque o arquivo mantém `rules` (§3.3) |
| R2 | Literal de `contains`/`regex` sobre `attributes`/`secData` errado → regra muda (lição 2 da M5) | alarme instalado que nunca toca | TC-AREA-8 por regra, literais fixados pelo teste; M-AREA-7 |
| R3 | Regras LGPD sem payload real no DEV | 2 regras sem evidência | portão P5: saem do pack, DT nominal com o comando (elo 8) — nunca "validar depois" |
| R4 | Janela sem detecção entre o sync pós-deploy e a ativação das áreas | tenant sem vigilância | só o DEV está instalado (P9); procedimento em 2 deploys documentado para o 1º produtivo (§3.2/§4.7) |
| R5 | Gêmea dobra achados e e-mails | volume | é a decisão do operador de 2026-08-09 ("enviar repetido"); teto de 5 gêmeas, todas CRITICAL/HIGH |
| R6 | Assistente lista 5 packs em seleção única — cliente repete o fluxo por área | UX | aceito e documentado (features); gatilho de melhoria na §3.4; o app de matrizes já ativa/configura qualquer matriz |
| R7 | `PackArea` novo não chega ao sidecar mtxs | `TC-WDG-10` verde local e `area` desconhecida em runtime | guarda `check-build-resources` + `tar -tzf` no elo 1 |
| R8 | `catalog()` recusando gêmea divergente derruba o boot | serviço fora | é o comportamento desejado (conteúdo errado no repo nunca chega a tenant); TC-AREA-3 pega antes do deploy |
| R9 | Corpus × catálogo divergem em alguma re-alojada (lição 3 da M5) | conteúdo defasado | ETAPA 0 (§3.6) diffa e resolve pelo payload real |
| R10 | Sobreposição acidental entre áreas (duas regras diferentes casando o mesmo evento) | 2 públicos avisados sem decisão | TC-AREA-6 com lista literal de exceções |
| R11 | O sync desativa regras `baselineProtected` da baseline por `db` — e o guard do service não vê | nenhum (é o desejado) | registrado para não ser "corrigido" como bug |

---

## 7. Checklist

- [ ] `ls srv/packs/ | grep -c "btp-auditlog-.*\.v1\.json"` → **4** · `grep -c '"ruleKey"'` em identity/security/compliance/platform → 13/21/9/10 · `grep -c '"twinOf"' srv/packs/btp-auditlog-compliance.v1.json` → 5 · `grep -c '"twinOf"'` nos outros 3 → 0
- [ ] `grep -n '"deprecated"' srv/packs/btp-audit-baseline.v1.json srv/packs/btp-auditlog-corpus.v1.json` → 2 · `grep -n '"version": "2.0.0"'` nos 2 → 2
- [ ] `grep -n "COMPLIANCE" db/schema.cds` → 1 (dentro de `PackArea`)
- [ ] Guarda **e** call site: `deprecated` — `content-packs.js:<linha>` (assertValid) **e** `service.js:<linha>` (install 409) **e** `service.js:<linha>` (list filter) **e** `pack-sync.js:<linha>` (sem criar matriz) **e** TC-AREA-4/5/7; gêmeas — `content-packs.js:<linha>` (`assertCatalogConsistent`) chamado em `catalog()` **e** TC-AREA-3
- [ ] `grep -n "content_pack_deprecated" srv/lib/errors.js _i18n/messages.properties _i18n/messages_pt.properties _i18n/messages_en.properties docs/api/00_Contrato_de_Erro.md` → 5 hits
- [ ] `grep -n "connectorType" srv/service.cds` → `PackCatalogEntry` com o campo · `npm run gen:openapi` executado
- [ ] `node -e "require('./srv/lib/content-packs').catalog()"` → carrega (gêmeas em paridade) · `grep -rn "require.*sentinel" srv/ test/` → **0**
- [ ] Fixture: `node -e` contando casos `casa:true` distintos por `ruleKey` ⊇ as 53 chaves (ou 51, se o elo 8 excluir as LGPD — registrado)
- [ ] `npm test` → 0 FAIL; mutações M-AREA-1..8 discriminam com revert conferido por hash · `npm run lint:docs` → exit 0 · `npm run gen:index` incluído
- [ ] Shell: `grep -n "destinationName eq" mav-context-engine-shell/apps/ctx-onboarding/webapp/controller/Wizard.controller.js` → 1 hit em `_ensureSource`; `dist/` reconstruído (§9.8)
- [ ] Cadeia §5.2 elos 1–9 com outputs reais colados na nota de fecho

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Derivação por script: catálogo (49 `AUDITLOG.md`) × tabela de tradução × corpus → 32 re-alojadas + 16 novas; diff corpus × catálogo; inventário de payloads disponíveis por regra (§3.5/§3.6) | leitura + scratchpad (resultado vira fixture, não texto) |
| 1 | `PackArea.COMPLIANCE`; `PackCatalogEntry.connectorType`; `content_pack_deprecated` (errors + bundles + contrato) | `db/schema.cds`, `srv/service.cds`, `srv/lib/errors.js`, `_i18n/`, `docs/api/00_Contrato_de_Erro.md` |
| 2 | `content-packs.js`: `deprecated`/`twinOf` em `assertValid`, curto-circuito do `syncPlan`, `assertCatalogConsistent` em `catalog()` (§4.2) | `srv/lib/content-packs.js` |
| 3 | `service.js`: install 409 + list filtrado/`connectorType`; `pack-sync.js`: sem matriz para descontinuado + prefixo no `outcome` (§4.3/§4.4) | `srv/service.js`, `srv/lib/pack-sync.js` |
| 4 | Fixture: 53 positivos + negativos (inclui os 3 que faltam ao corpus); payloads LGPD do DEV **antes** de redigir as regras (elo 8 antecipado) | `test/fixtures/auditlog-payloads-referencia.json` |
| 5 | Redigir os 4 packs (§4.1) e descontinuar os 2 antigos (§4.5) | `srv/packs/` |
| 6 | TC-AREA-1..16 + mutações; alinhar as 5 suítes existentes (§5.1) | `test/lib/test-pack-areas.js`, `test/lib/test-pack-corpus.js`, `test/integration/test-rule-motor.js`, `test/integration/test-error-locale.js`, `test/lib/test-watchdog.js`, `test/lib/test-normalize.js` |
| 7 | Assistente: `_ensureSource` reaproveita fonte + i18n + rebuild do `dist/` (§9) | `mav-context-engine-shell/apps/ctx-onboarding/` |
| 8 | Docs de API + coleções + features + runbook (2 deploys) + ROTEIRO (M6); `gen:index`, `gen:openapi` (§4.7) | `docs/` |
| 9 | Suítes, lints, `mbt build` com `resources.tgz` conferido; deploy DEV; cadeia §5.2 elos 1–9 | — |
| 10 | Sync de registries de DT (elo 8 pode abrir a DT nominal das LGPD) + nota de fecho + arquivamento do par | registries + este par |

Estimativa: código ~300 linhas (lib/service/sync/erros ~110, shell ~30, testes ~200 novas + ~60 alteradas) + conteúdo (~2.000 linhas de JSON, sendo ~1.300 movidas do corpus) + fixture (+~25 casos). **Um PLAN, não quatro** (guia §6): os 4 packs tocam a mesma região (`srv/packs`, `content-packs.js`, a mesma fixture e a mesma bateria) e o mesmo eixo de risco (regra muda / sobreposição); um PLAN por área entregaria ~10 regras de JSON cada com a bateria inteira repetida 4× — o sinal de sobre-decomposição do §6.2. Decomposição rejeitada: *foundation (descontinuação) + 4 de conteúdo* — a descontinuação só faz sentido com as 4 áreas prontas para substituir, então nenhum dos 5 é entregável sozinho.

---

## 9. Frontend — app UI5 (mudança mínima no assistente de onboarding)

### 9.1 Posicionamento

| Campo | Valor |
|---|---|
| **Shell** | `mav-context-engine-shell` — app existente `apps/ctx-onboarding` (Work Zone do cliente + standalone) |
| **Justificativa** | o assistente é o único caminho de tela para `installContentPack`; com 4 packs ele precisa ser re-executável no mesmo tenant. O app de matrizes (`apps/ctx-matrices`) já cobre ativação, destinatários e cadência de qualquer matriz |
| **Serviços consumidos** | `MainService`: `Sources` (`$filter=destinationName eq …`), `listContentPacks`, `installContentPack`, `RuleMatrices`, `MatrixNotificationTargets`, `setMatrixActive` — todos já consumidos pelo app |
| **Roles** | as do app (inalteradas) |
| **App de referência** | o próprio `ctx-onboarding` |

### 9.2 Escopo do app

Faz: no passo 1, se já existe `Source` para a destination escolhida, **reaproveita** (mensagem `step1.reused`), sem `Api.create`; passo 2 continua listando o que o servidor devolve (5 packs, sem descontinuados); passos 3–5 configuram a matriz do pack escolhido (inalterados). **Fora de escopo:** seleção múltipla de packs / instalar todas as áreas de uma vez — vive no gatilho da §3.4; rótulo por `connectorType`/área na lista — o campo já chega no `PackCatalogEntry`, a exibição fica para a frente de UI que reorganizar o passo 2.

### 9.3 Integração com backend

| Recurso | Tipo | Uso |
|---|---|---|
| `Sources` | Entity | `GET Sources?$select=ID,destinationName,scanEveryMinutes,scanOverlapMinutes&$filter=destinationName eq '<nome>'` antes do `create` |
| `listContentPacks` | Function | inalterado; entrada ganha `connectorType` (ignorado nesta frente) |
| `installContentPack` | Action | inalterado; 409 `content_pack_deprecated` só ocorre por chamada direta (o assistente nunca vê o descontinuado) — tratado pelo `handleApiError` genérico |

### 9.4 UX

```
Passo 1 — Fonte                              Passo 2 — Conteúdo (inalterado)
┌──────────────────────────────────────┐     ┌──────────────────────────────────────┐
│ Conexões que podemos ler             │     │ ( ) BTP Audit Log — Gestão de acessos│
│ (•) btp-audit-dev   [AUDITLOG]       │     │ ( ) … — Segurança da informação      │
│ ✓ Fonte já conectada — reaproveitada │ ──▶ │ ( ) … — Auditoria e conformidade     │
│   (varredura a cada 60 min)          │     │ ( ) … — Operação de plataforma       │
└──────────────────────────────────────┘     │ ( ) Conectividade — silêncio         │
                                             └──────────────────────────────────────┘
```

Sem diálogo novo; sem dados → estados existentes.

### 9.5 Fluxo inicial do usuário

1. Carga de contexto e catálogo (inalterada). 2. Passo 1: ao continuar, `_ensureSource` consulta `Sources` pela destination; existe → grava em `/source`, mostra `step1.reused`, avança; não existe → fluxo atual (verificação + create). 3. Passos 2–5 inalterados.

### 9.6 Regras de negócio e permissões por role

Inalteradas. O reaproveitamento não altera a fonte existente (nenhum PATCH no passo 1); a cadência do passo 4 continua editando a fonte carregada, como hoje.

### 9.7 Arquivos e integração no shell

Modificar: `webapp/controller/Wizard.controller.js` (`_ensureSource`, `:743-768`), `webapp/i18n/i18n.properties` + `i18n_en.properties` + `i18n_pt.properties` (`step1.reused`). Sem manifest/rota/tile novos. **Pipeline:** os apps são servidos de `dist/` — rebuild obrigatório (memória do projeto: editar `webapp/` sem rebuild não tem efeito).

### 9.8 Verificação do frontend

- [ ] técnico: `grep -n "step1.reused" webapp/i18n/i18n*.properties` → 3; `grep -n "destinationName eq" webapp/controller/Wizard.controller.js` → 1
- [ ] integração: `dist/` do `ctx-onboarding` reconstruído e deployado; `listContentPacks` no navegador devolve 5
- [ ] funcional: elo 7 da §5.2 (2ª execução sem 409; 2º pack instalado; passo 5 ativa a matriz certa)
