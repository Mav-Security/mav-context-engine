# PLAN — M6: content packs de Audit Log por ÁREA (4 matrizes gerenciadas: acessos, segurança, conformidade, plataforma)

**TL;DR:** O conteúdo de Audit Log do produto vive hoje em dois packs sobrepostos e sem público definido — a `btp-audit-baseline` (6 regras discretas, protegida) e o `btp-auditlog-corpus` (32 regras, um só bloco). Esta frente **reorganiza e expande** esse conteúdo em **4 packs por área**, cada um virando a sua matriz gerenciada — e a matriz é a **área**, não o conector: quem declara de que fonte cada regra trata é a própria regra (`Rules.connectorType`, entregue por [PLAN_CTX_AFINIDADE_CONECTOR_POR_REGRA](PLAN_CTX_AFINIDADE_CONECTOR_POR_REGRA.md)). São elas: **Gestão de acessos** (`IDENTITY`, 13 regras), **Segurança da informação** (`SECURITY`, até 19), **Auditoria e conformidade** (`COMPLIANCE` — área nova, até 9, protegida) e **Operação de plataforma** (`BASIS`, até 10) — até 51 regras, das quais 32 re-alojadas do corpus, 5 **gêmeas declaradas** (a mesma detecção em dois públicos, com paridade conferida no carregamento do catálogo) e até 14 **novas**, derivadas do catálogo do Sentinel (`docs/rule-classifier`), do vocabulário já medido do produto e da baseline. Toda regra declara `connectorType: "AUDITLOG"`, e é isso que deixa cada área receber depois a variante de outro conector **na mesma matriz**, sem pack novo nem matriz nova. Os dois packs antigos são **descontinuados** por um mecanismo mínimo (`deprecated` no catálogo: some do assistente, recusa instalação, o sync esvazia a matriz instalada). Resultado observável: no DEV, `listContentPacks` devolve as 4 áreas + `connectivity-baseline`; instalar as 4 cria 4 matrizes inativas **sem afinidade própria**, cujas regras declaram o conector; um mesmo evento de autoatribuição gera o achado de autoatribuição nas **duas** matrizes (acessos e conformidade); a matriz do corpus fica vazia (v2) sem que ninguém toque no `active`; e o assistente instala a 2ª área numa 2ª visita.
**Status:** Executado (2026-09-11; par arquivado em 2026-10-06) — código, testes, docs e runtime do DEV entregues em 2026-09-11; a sessão de tela da `DT-VALIDATION-RUNTIME-PENDING-14` (2ª visita do assistente, 409 por HTTP e digest real por matriz) fechou em 2026-09-19 (RESOLVIDA §56, linhas 7 e 8), e o operador deu o par por concluído em 2026-10-06.
**Dependências:** [PLAN_CTX_AFINIDADE_CONECTOR_POR_REGRA](PLAN_CTX_AFINIDADE_CONECTOR_POR_REGRA.md) (**pré-requisito**: `Rules.connectorType`, filtro por entrada no classificador, `connectorType` por regra no catálogo de packs, guarda `rule_connector_mismatch` — **Executado em 2026-09-10 e ainda no working tree**: `git diff HEAD --stat` = 6 arquivos, par em `docs/work/` até fechar a `DT-VALIDATION-RUNTIME-PENDING-13`; a ETAPA 0 do PROMPT prossegue com warning se o `git blame` mostrar `00000000`, e aborta só se o token `effectiveConnectorType` não existir em `srv/lib/content-packs.js`) · [PLAN_CTX_MOTOR_PORTE_REGRAS](PLAN_CTX_MOTOR_PORTE_REGRAS.md) (M5 — Executado; o corpus de 32 regras que esta frente re-aloja) · [ADR-0022](../../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) (catálogo built-in; sync preserva estado do cliente) · [ADR-0024](../../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) (matriz = unidade de ativação; a mesma regra em 2 matrizes = 2 achados; cooldown por matriz — RESOLVIDA §4, `DT-CTX-COOLDOWN-MATRIZ-01`) · [ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) / [ADR-0034](../../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md) / [ADR-0035](../../architecture/adr/ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md) (dialeto, vocabulário fechado, agregação) · [ADR-0032](../../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md) (textos pt+en) · referência de conteúdo (leitura, nunca import — master §1.5): `sentinel/docs/rule-classifier/rules-catalog/<FAMÍLIA>/<REGRA>/AUDITLOG.md`.
**Escopo:** Schema (**1 valor de enum** em `PackArea` — metadado, sem DDL; o valor vive no CSN que o `srv` e o worker carregam) | Catálogo (4 arquivos JSON novos; 2 antigos descontinuados) | Service lib (`content-packs.js`: `deprecated`, `twinOf`, catálogo conferido no carregamento, índice i18n por pack, costura de teste `_setPacksDir`; `service.js`: install/list/discriminador i18n; `pack-sync.js`: matriz de pack descontinuado; `errors.js`; boot do `srv` e do worker) | Fixture de payloads | Testes | Sonda de runtime versionada | Docs de API/features/runbook | **App UI5 (mudança única):** o assistente descarta a matriz pré-selecionada ao trocar de pack (§9). **Sem motor novo** — nenhuma regra exige operador ou chave que o dialeto/vocabulário não tenha.
**Arquivos afetados:**
- `db/schema.cds` — `type PackArea` (`:116-125`) ganha `COMPLIANCE`
- `srv/packs/btp-auditlog-identity.v1.json`, `srv/packs/btp-auditlog-security.v1.json`, `srv/packs/btp-auditlog-compliance.v1.json`, `srv/packs/btp-auditlog-platform.v1.json` — **NOVOS**: os 4 packs por área (§4.1)
- `srv/packs/btp-audit-baseline.v1.json`, `srv/packs/btp-auditlog-corpus.v1.json` — cabeçalho `deprecated.replacedBy` + `version` 2.0.0; regras permanecem no arquivo (fixture histórica dos testes puros; continuam passando em `assertValid`)
- `srv/lib/content-packs.js` — `assertValid` aceita/valida `deprecated` e `twinOf`; `catalog()` confere o catálogo inteiro (`assertCatalogConsistent`) **antes** de memoizar; `syncPlan` desativa tudo em pack descontinuado; `localizedTextIndex` chaveado por pack + `ruleKey`; `_setPacksDir(dir)` ao lado de `_resetCache` (costura de teste)
- `srv/service.js` — `installContentPack` recusa pack descontinuado (`content_pack_deprecated`); `listContentPacks` omite descontinuados; discriminador i18n de `Rules` ganha `pack_packId`
- `srv/lib/pack-sync.js` — `ensureManagedMatrix` não cria matriz para pack descontinuado; `syncInstalledPacks` pula o bloco de composição sem matriz e prefixa o `outcome`
- `srv/server.js`, `srv/worker/index.js` — `packs.catalog()` no boot dos dois processos (conteúdo errado derruba o boot, não a primeira chamada)
- `srv/lib/errors.js`, `_i18n/messages*.properties`, `docs/api/00_Contrato_de_Erro.md` — código novo `content_pack_deprecated`
- `test/fixtures/auditlog-payloads-referencia.json` — 1 caso positivo real por regra dos 4 packs (+ negativos documentados); os 5 positivos que faltam às re-alojadas; `test/fixtures/packs/harness-baseline.v1.json` — **NOVO**: pack de fixture do harness de sync/matriz
- `test/lib/test-pack-areas.js` — **NOVO**: TC-AREA-1..17 e 7b (§5.1), com TC-AREA-18 em `test/integration/test-error-locale.js`; realinhadas ao catálogo novo: `test/lib/test-pack-sync.js` (harness sobre fixture própria), `test/lib/test-pack-corpus.js`, `test/integration/test-rule-motor.js`, `test/integration/test-rule-affinity.js`, `test/integration/test-error-locale.js`
- `scripts/probe-areas-runtime.js` — **NOVO**: sonda dos portões (antes de redigir os packs) e da cadeia §5.2 (após o deploy), no molde de `scripts/probe-afinidade-runtime.js`
- `docs/api/01_Motor_de_Regras.md`, `docs/api/requests/01_motor_de_regras.http`, `docs/api/requests/onboarding.http`, `docs/features/02_Content_Packs.md`, `docs/operations/runbooks/RUNBOOK_DESCONTINUACAO_DE_PACK.md` (**NOVO**), `docs/ROTEIRO_IMPLEMENTACAO.md` — os 5 packs, a descontinuação, o assistente por pack
- `mav-context-engine-shell/apps/ctx-onboarding/webapp/controller/Wizard.controller.js` (`onPackSelect`), `dist/`; `mav-context-engine-shell/tools/test-verbos-runtime.js` (bloco `ctx-onboarding`, TC-ONB-1/2) — §9

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **1 pack = 1 matriz gerenciada = 1 ÁREA; o conector é atributo da REGRA** (decisão do operador, 2026-09-09) — a divisão é por público, não por fonte, e uma área reúne as variantes de conector da mesma detecção | Zero mudança no modelo `ContentPacks.matrix`/`ensureManagedMatrix`; cada área é um arquivo em `srv/packs/` **sem** `connectorType` no cabeçalho, e cada regra declara `"connectorType": "AUDITLOG"`. A matriz gerenciada nasce sem afinidade própria (`pack-sync.js` grava `catalogPack?.connectorType ?? null`, `:305`) — é o que permite acrescentar depois a variante `CF_EVENTS` na MESMA matriz (cabeçalho tipado a tornaria fechada, e a guarda `rule_connector_mismatch` recusaria a regra do outro conector). O filtro por entrada já existe no classificador |
| P2 | **Área = público que recebe e age** (ADR-0024 decisão 7: a matriz tem a sua lista de destinatários e a sua cadência de digest; RESOLVIDA §4, `DT-CTX-ATIVACAO-UNIDADE-01`: *"1~5 matrizes segregadas por área/tipo"*). Cada regra tem **uma casa** — a área da persona que age primeiro; a mesma detecção em outro público entra como **gêmea declarada** (`twinOf`), nunca por sobreposição implícita | As 4 áreas nomeiam persona e pergunta que respondem (§3.1); gêmeas limitadas a 5 (§3.4) com paridade conferida no carregamento; sobreposição por *acidente* (duas regras diferentes casando o mesmo evento em áreas diferentes) é defeito de conteúdo, medido por TC-AREA-6 contra a lista literal de co-disparos por construção |
| P3 | **`PackArea` são as áreas existentes + `COMPLIANCE`**: `IDENTITY` (Gestão de acessos), `SECURITY` (Segurança da informação), `BASIS` (Operação de plataforma) já estão no enum sem consumidor (`db/schema.cds:116-125`); `COMPLIANCE` nasce aqui **com** consumidor (invariante 11). Nome escolhido para não colidir com o conector `AUDITLOG` no vocabulário do produto | `S4` e `CONNECTIVITY` ficam como estão; TC-WDG-10 já exige área ∈ enum para todo pack; `PackCatalogEntry.area` é `String(10)` e `COMPLIANCE` tem 10 caracteres |
| P4 | **Os dois packs antigos são descontinuados, não estendidos nem mantidos ao lado** — ambos são subconjuntos do conteúdo novo e mantê-los instaláveis produziria achados duplicados por evento em toda instalação. Casa das 6 da baseline: `auth-failed` → SECURITY #2 (`auth-client-auth-failed-burst`) — o que ela casa na prática é falha de cliente técnico (`PrincipalAuthenticationFailure` vira `authentication.failed`, `normalize.js:71`), e esse sinal vale na forma de rajada; a falha de login humana está declarada fora (§4.1.5); `destination-changed` → SECURITY #14-16 (`conn-dest-*`); `role-collection-changed` → IDENTITY #5-10/#13 (`access-*`); `trust-config-changed` → SECURITY #6; `user-created` → IDENTITY #11; `service-binding-emitted` fica sem casa nas áreas (linha de portão fechada, §4.1.5), registrada em `DT-CTX-PACK-REGRA-SEM-EVIDENCIA-service-binding-created` | Mecanismo mínimo `deprecated` (§3.3): pack descontinuado **não** aparece em `listContentPacks`, **não** instala (409), e no tenant onde já está instalado o `pack-sync` desativa as regras, remove os vínculos da matriz gerenciada do pack e republica essa matriz **vazia** — sem tocar o `active` (ADR-0022); nas matrizes do cliente as regras param de avaliar pela desativação |
| P5 | **Nenhuma regra entra em pack sem payload real positivo na fixture** (lição 2 da M5: "traduzir o campo fielmente não faz a regra casar"; ADR-0022: alarme mudo é o pior modo de falha). Payload = registro cru do conector, cópia adaptada com fonte citada (`origem`), passado pelo normalizador **deste** produto com veredito exigido. Quando o catálogo publica só contagem, predicado ou par de campos, o caso é **cópia adaptada do registro-irmão** nomeado na coluna *Payload* (mesma entidade, verbo ou campo trocado, valores tirados do arquivo); sem registro-irmão, a linha é **portão** e o registro vem do DEV. Evento sintético do próprio produto (`SYNTHETIC_EVENT_TYPES` de `normalize.js`, hoje só `source.silent`) não tem registro cru: o caso traz o evento normalizado exatamente como o produtor o grava, e só esse tipo dispensa o `raw` | O portão vale para toda regra dos 4 packs: das 32 re-alojadas, 27 já têm positivo e **5** precisam dele (3 sem caso: `access-principal-grant-self`, `access-principal-revoke-self`, `int-keystore-backup`; 2 só com negativo: `access-group-role-add`, `mass-subaccount-delete-prod`); as 14 novas trazem o seu; as **6 linhas de portão** (§4.1: `service-binding-created`, `service-binding-deleted`, `plat-saas-subscription-created`, `plat-saas-unsubscribed`, `personal-data-read-burst`, `personal-data-modified`) são decididas pela sonda **antes** de redigir os packs; regra cujo payload não puder ser obtido **fica fora do pack** e é registrada nominalmente como não-evidenciada (§4.1.5) — nunca entra "para validar depois" |
| P6 | **Conteúdo re-alojado é byte-idêntico ao do corpus** (`definition`, `criticality`, `cooldownMinutes`, `notify`, `name`, `description`) salvo divergência que a ETAPA 0 encontre entre corpus e catálogo (lição 3 da M5: seed ≠ catálogo) e que o payload real resolva | `ruleKey` preservado (mesma identidade de catálogo em pack novo — o casamento por `ruleKey` é **por pack**: `pack-sync.js` seleciona as instaladas por `pack_packId`, `:459`, e `Rules` não tem UNIQUE em `ruleKey` nem em `name`); TC-AREA-2 prova a bijeção corpus → áreas |
| P7 | **Criticidade e cooldown da M5** (P3/P7 de lá): P0→CRITICAL 15 min · P1→HIGH 30 · P2→MEDIUM 60 · P3→LOW 60; textos curtos pt+en; `classId`/`bucket`/`notifyChannel` do Sentinel continuam descartados (a matriz é o roteamento) | Regras novas seguem o mesmo mapa; agregação primeiro no arquivo, depois por criticidade decrescente (§3.3 da M5 — a ordem do arquivo é o `sortOrder`) |
| P8 | **Proteção por pack:** `COMPLIANCE` nasce `baselineProtected: true` (é o conteúdo de exigência normativa que o master §11.4 reserva a humano e que a IA nunca opera); `IDENTITY`/`SECURITY`/`BASIS` nascem `false` (precedente do corpus: com dezenas de regras o cliente precisa de granularidade). Em qualquer caso o cliente desliga por vínculo (`MatrixRules.enabled`) e ajusta overrides — a proteção barra só apagar a regra e desligá-la no catálogo (guarda `before UPDATE/DELETE Rules`, bloco `protectedRule`, `srv/service.js:941-947`) | Gêmeas na `COMPLIANCE` são protegidas mesmo que a casa não seja — são linhas distintas de `Rules`; o guard já é por linha |
| P9 | **Toda matriz nasce inativa** (ADR-0024 d.4; M5/P8) — inclusive as 4 desta frente, e inclusive no DEV | A cadeia de runtime **ativa antes de semear**; a descontinuação dos packs antigos cria uma **janela sem detecção** entre a passada do sync e a ativação das áreas — declarada na tabela de corrida (§3.2) e aceita porque **não existe tenant produtivo** (GTM pendente); o procedimento para quando existir está no runbook (§4.7) |
| P10 | **Sem chave nova de vocabulário nesta frente.** Toda regra usa as 26 chaves `AUDITLOG` de `FIELD_LISTS` (`srv/connectors/normalize.js`). O que exigiria derivado novo (nome da role collection, `dataSubject`, `objectType` em `audit.data-access`) fica **declarado** como não-portável (ADR-0034 r.5) na §4.1.5, com a chave faltante nomeada | Regras LGPD desta frente discriminam só por `category` + `isSystemUser` + `actorId` (chaves de identidade derivadas em toda categoria); o refinamento por objeto é frente própria com payload medido |
| P11 | **O assistente de onboarding instala um pack por execução e é re-executável**: a carga das candidatas lê `listSourceCandidates` e `Sources` em paralelo e marca cada destination já conectada com `existingSource` (`Wizard.controller.js:498-570`); `_ensureSource` adota a fonte marcada em vez de criar (`:848-903`); com exatamente um pack instalado, o passo 2 pré-seleciona esse pack e resolve a matriz dele (`_restoreInstalledContent`, `:811-836`) | A lista do passo 2 é dirigida pelo servidor (5 packs); passos 3–5 (destinatários, cadência, ativação) já são **por matriz** — exatamente o que a área pede. A única mudança de tela é a do §9: trocar de pack depois da pré-seleção descarta a matriz resolvida, senão a 2ª área nunca é instalada |
| P12 | **Harvest = cópia adaptada com fonte citada** (ADR-0022 r.1; master §1.5): cada regra cita `source` (ruleId/arquivo do catálogo do Sentinel, o pack de origem ou o vocabulário do produto); `grep -rn "require.*sentinel" srv/ test/` → **0** permanece invariante | A derivação da ETAPA 0 lê o catálogo por script (49 `AUDITLOG.md`) e compara com o corpus — a lista de novas não é escrita à mão (§3.6) |

### 0.1 Correção de premissa herdada

- *"A matriz atual 'baseline' está pequena e simples"* — **verifica-se só em parte**: além da `btp-audit-baseline` (6 regras v1.0.2), o produto já tem o `btp-auditlog-corpus` (32 regras em árvore, M5, v1.0.1 desde a afinidade por regra) e o `connectivity-baseline` (1 regra): `ls srv/packs/` → 3 arquivos, 39 regras. O corpus **já porta as 32 regras do catálogo do Sentinel que têm `when` de base publicado para `AUDITLOG`**. O problema real não é volume, é **organização e público**: dois packs sobrepostos (a `role-collection-changed` da baseline e as `access-*` do corpus casam o mesmo evento), nenhum por área, nenhum com destinatário próprio.
- *"Operação = gestão de projetos, inovação etc."* — **não se verifica no conector**: o Audit Log do BTP registra o plano de controle da subaccount (XSUAA, Destination Service, CIS/Global Account, CPI e BAS via ALS). Não existe evento de projeto, backlog, entrega ou inovação — isso seria outra fonte (Cloud ALM `CALM`, em roadmap no ROTEIRO §4.5d; ferramentas de projeto não estão no catálogo de tipos). A 4ª área desta frente é **Operação de plataforma** (`BASIS`, como o master §2.2 já previa: "segurança, Basis, identidade, S/4"): perímetro, capacidade e entrega de artefatos.
- *"47 regras do Sentinel para AUDITLOG"* — medido em 2026-09-10 por script sobre os 49 `AUDITLOG.md` (61 pastas): **32 com `when` de base publicado** (28 unitárias + 4 de limiar `aggregate` — exatamente as 32 do corpus), **13 N/A** (fonte é CF/IAS/CPI ou sem sinal no ALS — inclui `DEV_BAS_MALWARE` e `AUDIT_SVC_DEACTIVATED`, cuja base não se expressa no conector e só tem variante opt-in), **3 bloqueadas/placeholder** (`AUTH_TRUST_CHANGE`, `CONN_CLOUDCONN_CHANGE`, `DEV_DEPLOY_SENSITIVE`), **1 watchdog** (`AUDIT_GAP_DETECTED` — o nosso `source.silent`). O que sobra para "novas" são **variantes e candidatos** do catálogo (8) e sinais do próprio produto e da baseline (6) — §3.6.

---

## 1. Contexto

### 1.1 Estado atual

- **Catálogo**: `srv/packs/btp-audit-baseline.v1.json` (6 regras v1 `eventType`, `area: SECURITY`, `baselineProtected: true`, v1.0.2), `srv/packs/btp-auditlog-corpus.v1.json` (32 em `definition`, `connectorType: AUDITLOG` no cabeçalho — nenhuma regra o declara —, `baselineProtected: false`, v1.0.1), `srv/packs/connectivity-baseline.v1.json` (1). `content-packs.js`: `catalog()` (`:86-99`) lê a pasta inteira e **memoiza sem conferir nada**; `assertValid` (`:120-204`) exige `rules` não-vazio (`:128-130`), valida `connectorType` do cabeçalho (`:135-140`) e o de cada regra contra `system-types` (`:162-175`, cabeçalho como default, recusa quando divergem). Nenhum call site chama `catalog()` no boot do `srv` nem do worker — a primeira leitura é a primeira request ou a primeira passada da política.
- **Instalação/sync**: `installContentPack` (`srv/service.js`, handler `this.on('installContentPack')`, `:1478-1596`; `assertValid` `:1486`; `already` `:1491-1495`) cria as regras `origin: PACK` + v1 + `ContentPacks` + `ensureManagedMatrix` (`pack-sync.js:240-336`; matriz nova recebe `connectorType: catalogPack?.connectorType ?? null`, `:305`; matriz existente só é alinhada ao cabeçalho quando ele declara um valor, `:245-266`); `syncInstalledPacks` (`pack-sync.js:419-566`) **ignora pack que saiu do catálogo** (`:437` — "nada a fazer aqui": as regras continuam `enabled` e a matriz continua avaliando), só entra no diff com **version bump** (`:439-447`), desativa regra que saiu (`plan.toDeactivate`, `:510-515`), remove o vínculo (`:539-544`) e republica (`:546-554`); o `outcome` gravado em `lastSyncOutcome` é montado em `:517-518`.
- **Classificação**: `loadEligibleMatrices` (`classifier.js`) resolve o tipo da fonte uma vez e filtra em dois níveis — a matriz com `connectorType` divergente é pulada inteira (`:403-404`), e dentro das que sobram cada **entrada** do snapshot com `connectorType` divergente é descartada antes de compilar (`:515`); cooldown por `(regra, fonte, matriz)` (RESOLVIDA §4).
- **Afinidade por regra**: `Rules.connectorType` existe (`db/schema.cds:260`), viaja na versão publicada e no snapshot da matriz, é dimensão `CONTENT_FIELDS`, e o catálogo de packs a valida **por regra** com o cabeçalho como default (`effectiveConnectorType`, `content-packs.js:244-248` — ponto único do install e do sync). Vincular regra tipada a matriz de outro conector é recusado com `rule_connector_mismatch`.
- **Texto no idioma da tela**: `localizedTextIndex` (`content-packs.js:393-405`) indexa as regras por `ruleKey` **nu** e o `after READ` de `Rules` faz `idx.get(linha.ruleKey)` (`srv/service.js:772`), com `I18N_DISCRIMINADOR` = `origin`, `ruleKey` (`:722-725`). O último pack na ordem de `packId` sobrescreve a chave repetida.
- **Áreas**: `PackArea` (`db/schema.cds:116-125`) = `SECURITY | BASIS | IDENTITY | S4 | CONNECTIVITY`; só `SECURITY` e `CONNECTIVITY` têm consumidor.
- **Assistente** (`mav-context-engine-shell/apps/ctx-onboarding`): passo 1 adota a fonte existente da destination escolhida ou cria (`_ensureSource`, `Wizard.controller.js:848-903`); passo 2 lista `listContentPacks` em `List mode="SingleSelectLeft"` (`Wizard.view.xml:370-377`) e instala **um** pack (`_ensureInstall`, `:946-962`); numa 2ª visita com exatamente um pack instalado, `_restoreInstalledContent` (`:811-836`) pré-seleciona esse pack e resolve `/matrix`; `onPackSelect` (`:923-929`) só grava `/selectedPackId`, e `_ensureInstall` devolve `d.matrix` antes de olhar o pack escolhido (`:951`) — trocar de pack depois da pré-seleção não instala o 2º pack.
- **Sobreposição hoje** (medido no conteúdo): baseline `role-collection-changed` (`eventType contains rolecollection`) × corpus `access-*`; `destination-changed` × `conn-dest-*`; `trust-config-changed` × `auth-idp-*`; `auth-failed` × `auth-client-auth-failed-burst`. Tenant com as duas matrizes ativas recebe **2 achados e 2 e-mails** por mudança de role collection.
- **Fixture**: `test/fixtures/auditlog-payloads-referencia.json` — 29 casos (27 positivos, 2 negativos) para 32 regras; **sem caso**: `access-principal-grant-self`, `access-principal-revoke-self`, `int-keystore-backup`; **só negativo**: `access-group-role-add`, `mass-subaccount-delete-prod`.
- **Testes amarrados aos packs antigos** (realinhados em §5.1): `test-pack-sync.js` (`:285-300` exige `version '1.0.2'`; a metade APLICAÇÃO `:351-662` usa a baseline como catálogo de `ensureManagedMatrix`/`syncInstalledPacks`), `test-pack-corpus.js` (TC-PORT-4 instala o corpus e 5/6/9/11/11b/12/13/17/18 o consomem; TC-PORT-10 instala a baseline; TC-PORT-16 cruza a fixture com o corpus), `test-rule-motor.js` (TC-F2-4 `:299-347`, TC-F2-4b `:349-365`, TC-M11 `:699-736`, TC-M12/16 `:738-852`, TC-B7 `:922-984`), `test-rule-affinity.js` (TC-AFN-9 `:488-511`, TC-AFN-11 `:538-550`, TC-AFN-14 `:552-590`), `test-error-locale.js:167` (`PACK = 'btp-audit-baseline'`); **puros sobre o JSON, intactos** (o arquivo mantém as regras): `test-rule-dsl.js:324` (TC-DSL-11), `test-normalize.js:160` (PACK×TABELA v1), `test-watchdog.js` TC-WDG-10 (itera `packs.catalog()`, descontinuados incluídos).

### 1.2 Problema

1. **Sem público**: uma matriz "corpus" com 32 regras manda o mesmo digest para quem cuida de acessos, para o SOC, para o auditor e para o admin de plataforma — o modelo do ADR-0024 existe justamente para separar isso, e o conteúdo não usa.
2. **Sobreposição**: baseline e corpus se duplicam; quem instala os dois (o assistente oferece ambos) recebe achados em dobro.
3. **Cobertura parada**: variantes validadas no catálogo do Sentinel (queda de quota — 9 casos, subscrição SaaS — 49/43, atualização de subconta — 22, rajada severa de cliente OAuth — 102/10 min) e sinais que o vocabulário do produto já emite (`audit.data-access` / `audit.data-modification`, `service-binding.*`, `trust.*` fora do IdP, `scim user`) não têm regra.
4. **Sem semântica de descontinuação**: pack que sai do catálogo continua avaliando para sempre no tenant (`pack-sync.js:437`) — conteúdo que a MAV não mantém mais segue alarmando.
5. **Catálogo errado só aparece no tenant**: `catalog()` memoiza sem conferir, e nada o chama no boot — uma gêmea divergente ou um `replacedBy` inexistente só falhariam na primeira request ou na primeira passada do sync.

### 1.3 Objetivo (verificável)

- `listContentPacks` → 5 entradas com exatamente os campos de `PackCatalogEntry`: `btp-auditlog-identity`, `btp-auditlog-security`, `btp-auditlog-compliance`, `btp-auditlog-platform`, `connectivity-baseline`; `installContentPack('btp-audit-baseline')` e `('btp-auditlog-corpus')` → 409 `content_pack_deprecated` com `replacedBy`.
- Instalar as 4 → SQL: 4 linhas em `RULEMATRICES` ligadas aos 4 packs (`CONTENTPACKS.MATRIX_ID`), com `ORIGIN='MAV'`, `CONNECTORTYPE IS NULL` (a área não tem afinidade própria — P1), `ACTIVE=false`, `PUBLISHEDVERSION=1`; `MATRIXRULES` = nº de regras de cada pack; `RULES` com `PACK_PACKID` nos 4 packs de área nomeados (`btp-auditlog-identity`, `-security`, `-compliance` e `-platform`) = 13+17+7+8 = 45, todas com `CONNECTORTYPE='AUDITLOG'`; `COMPLIANCE` com `BASELINEPROTECTED=true`.
- No tenant DEV, para cada pack antigo instalado (a sonda `--before` registra quais): a 1ª passada do `pack-sync` pós-deploy deixa `RULES.ENABLED=false` nas regras dele, 0 `MATRIXRULES` na matriz dele e uma `MATRIXVERSIONS` nova (v+1) com `SNAPSHOTRULES='[]'`; `RULEMATRICES.ACTIVE` **inalterado**; `LASTSYNCOUTCOME` começa por `descontinuado`.
- Com `IDENTITY` e `COMPLIANCE` ativas, 1 evento de autoatribuição semeado depois da ativação → **2** `FINDINGS` de `access-principal-grant-self` (`MATRIX_ID` e `RULE_ID` distintos), ambos `NEW`; a matriz de acessos registra também o achado de `access-principal-grant`, co-disparo declarado (TC-AREA-6) — **3** `FINDINGS` e **3** `COOLDOWNSTATES` no total.
- Toda regra dos 4 packs tem caso positivo na fixture e casa o payload real pelo normalizador do produto (TC-AREA-8); `grep -rn "require.*sentinel" srv/ test/` → 0.
- Conteúdo errado no catálogo (gêmea divergente, `replacedBy` inexistente) derruba o boot do `srv` e do worker nomeando pack e regra — nunca chega a tenant.
- O assistente, numa 2ª visita com uma área instalada, deixa escolher outra área e a instala (elo 7 — critério de aceite da `DT-CTX-ONBOARDING-SEGUNDA-VISITA-01`).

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

A coluna `ContentPacks.area` continua `NVARCHAR(20)`; o enum é validado por `TC-WDG-10` (`cds.model.definitions['mav.context.PackArea'].enum`) e não pelo banco. Sem DDL, o valor não gera artefato HDI e não aparece no `resources.tgz`, que só carrega artefatos HDI; ele vive no CSN que o `srv` e o worker carregam (`gen/srv/srv/csn.json` — os dois módulos usam `path: gen/srv` no `mta.yaml`), conferido no build e no droplet (elo 1).

**Contrato do arquivo de pack (aditivo, `srv/packs/*.json`):**

| Campo | Onde | Semântica |
|---|---|---|
| `deprecated: { replacedBy: [packId…] }` | cabeçalho | Pack descontinuado: fora de `listContentPacks`, `installContentPack` → 409, `syncPlan` devolve **todas** as regras `PACK` instaladas em `toDeactivate`, `ensureManagedMatrix` não cria matriz. `replacedBy` ⊂ ids do catálogo, não-vazio, sem auto-referência — forma conferida em `assertValid` e existência em `catalog()` |
| `twinOf: "<packId>/<ruleKey>"` | regra | Gêmea declarada: mesma `ruleKey`, condição idêntica após `normalizeValue` nos dois modos (`definition`, ou `field`/`operator`/`value` na v1) e `connectorType` efetivo **igual** aos da regra-casa, que vive em **outro** pack e não é gêmea (conferidos em `catalog()` — catálogo com gêmea divergente não carrega); `criticality`/`cooldownMinutes`/`notify` livres por pack. Instala como regra normal (linha própria de `Rules`) |
| `source` | regra | já existe no corpus; obrigatório em toda regra dos 4 packs (P12) |

**Contrato do service:** `installContentPack` ganha o erro `content_pack_deprecated` (409, com os substitutos de `replacedBy` na `message`). `PackCatalogEntry` (`srv/service.cds:605-613`) fica como está: o conector é atributo da regra, não do pack, e a entrada de catálogo descreve o pack. `service.cds` não muda nesta frente.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `type PackArea` | **Existente** — ganha `COMPLIANCE` | `db/schema.cds:116` |
| `RuleMatrices.connectorType` | **Existente** | `db/schema.cds:334` |
| `ContentPacks` (`area`, `matrix`, `baselineProtected`) | **Existente** | `db/schema.cds:441-461` (`area` `:444`, `baselineProtected` `:446`, `matrix` `:454`) |
| `Rules.definition`, `Rules.pack`, `Rules.ruleKey` | **Existentes** | `db/schema.cds:250,:266,:270` (`entity Rules`, `:237-275`) |
| `assertValid`, `syncPlan`, `catalogOrder`, `catalog`, `localizedTextIndex`, `effectiveConnectorType`, `_resetCache` | **Existentes** — alteradas | `srv/lib/content-packs.js:120,:296,:361,:86,:393,:244,:371` |
| `ensureManagedMatrix`, `syncInstalledPacks` | **Existentes** — alteradas | `srv/lib/pack-sync.js:240,:419` |
| `installContentPack`, `listContentPacks`, `I18N_DISCRIMINADOR` + `after READ` de `Rules` | **Existentes** — alteradas | `srv/service.js:1478,:2788,:722,:758` |
| `cds.on('bootstrap')` do srv; `main()` do worker | **Existentes** — ganham a chamada de boot | `srv/server.js:21`, `srv/worker/index.js:43-53` |
| `content_pack_deprecated` | **NOVO (criado neste PLAN)** | `srv/lib/errors.js` + bundles + contrato |
| `_setPacksDir` | **NOVO (criado neste PLAN)** | `srv/lib/content-packs.js`, ao lado de `_resetCache` |
| 4 packs `btp-auditlog-*.v1.json` | **NOVOS (criados neste PLAN)** | `srv/packs/` |
| `test/lib/test-pack-areas.js`, `test/fixtures/packs/harness-baseline.v1.json`, `scripts/probe-areas-runtime.js`, `docs/operations/runbooks/RUNBOOK_DESCONTINUACAO_DE_PACK.md` | **NOVOS (criados neste PLAN)** | — |
| `onPackSelect` (assistente) | **Existente** — alterada | `mav-context-engine-shell/apps/ctx-onboarding/webapp/controller/Wizard.controller.js:923` |

---

## 3. Arquitetura — decisões

### 3.1 Decisão central: as 4 áreas são públicos, e cada regra tem uma casa

A proposta do operador (auditoria · segurança da informação · gestão de acessos · operação) é adotada com **duas correções**: "operação" é *operação de plataforma* (o conector não enxerga projeto/inovação — §0.1) e "auditoria" recebe definição fechada, senão vira o saco de tudo. O critério de partição é **quem recebe o digest e age** — é a dimensão que o ADR-0024 tornou operacional (destinatários e cadência por matriz).

| Área | `PackArea` / pack | Persona (quem recebe) | Pergunta que responde | Famílias do Sentinel absorvidas |
|---|---|---|---|---|
| **Gestão de acessos** | `IDENTITY` / `btp-auditlog-identity` | gestor de identidades/acessos; auditor SOX de acesso lógico | *Quem ganhou ou perdeu acesso, e quem fez isso?* | ACCESS (`ACCESS_GROUP`, `ACCESS_PRINCIPAL`), BEHAVIOR sobre identidade (`MASS_ROLE_REVOKE`, `MASS_USER_DELETE`), ciclo de vida de usuário |
| **Segurança da informação** | `SECURITY` / `btp-auditlog-security` | CISO / SOC | *Como o tenant confia, se autentica, guarda segredos e para onde se conecta?* | `AUTH_IDP`/`AUTH_CLIENT`, CREDENTIALS, CONNECTIVITY, `INT_DATA` (material de segurança do CPI) |
| **Auditoria e conformidade** | `COMPLIANCE` / `btp-auditlog-compliance` | auditoria interna / compliance | *A trilha é íntegra? Houve ação destrutiva ou anti-forense?* | `AUDIT_INTEGRITY` (gap, serviço desativado), `BEHAVIOR_DESTRUCTIVE`, anti-forense (gêmeas) |
| **Operação de plataforma** | `BASIS` / `btp-auditlog-platform` | admin de plataforma / Basis / time de integração | *O que mudou no perímetro e na capacidade, e o que foi entregue em produção?* | INFRASTRUCTURE (`PLAT_LIFECYCLE`, `PLAT_ENTITLEMENT`), `INT_IFLOW` (deploy), subscrições SaaS |

**Regra de alocação:** a casa é a área da persona que **age primeiro** (playbook), nunca a que "também se interessa". Sobreposição legítima entra como gêmea declarada (§3.4). O cliente que quiser outra composição copia a matriz (`copyMatrix`) ou monta a sua — matriz `USER` vincula qualquer regra do catálogo.

**Opção rejeitada — 3 áreas (fundir Auditoria em Segurança):** o auditor não quer o digest do SOC (20+ regras, rotina de credenciais); quer as coisas que entram no relatório de conformidade (trilha silenciada, ação destrutiva e anti-forense). Sem a 4ª área esse conteúdo não tem casa. **Opção rejeitada — 5+ áreas (Credenciais separada de Segurança; Integração separada de Plataforma):** persona idêntica dos dois lados (SOC; time de plataforma) — separar seria dividir a mesma lista de e-mail em duas.

**Decisão ADIADA — instalar todas as áreas numa execução só do assistente:** o cliente repete o fluxo por área (4 execuções, ou 4 chamadas de `installContentPack`). Gatilho: 1º tenant produtivo com as 4 áreas instaladas; sede: a frente de UI que reorganizar o passo 2 do assistente.

### 3.2 Tabela de corrida — o que a descontinuação alcança que já existia

| Caminho | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|
| `syncInstalledPacks` (política `pack-sync`, `srv/connectors/index.js:68`) | a cada `WORKER_POLICY_INTERVAL_MS` = 600 000 ms (**10 min**, `srv/worker/index.js:35`) **+ 1ª passada 5 s após o boot do worker** (`:147`) | `ContentPacks.version ≠ catálogo.version` (o bump para 2.0.0 força a entrada) | pack descontinuado: `Rules.enabled=false` nas suas regras, 0 `MatrixRules`, `MatrixVersions` v+1 vazia, `ContentPacks.version=2.0.0`, `lastSyncOutcome` com o prefixo `descontinuado → …`; **`RuleMatrices.active` intocado** |
| `classifyPending` (fecho de cada SCAN) | cadência da fonte (≥10 min) | matrizes `active ∧ publishedVersion ∧ afinidade` | achados — a matriz antiga, vazia, produz 0 |
| `installContentPack` + `setMatrixActive` (ato do cliente) | quando o cliente quiser | — | 4 matrizes novas publicadas v1 inativas → ativas |

**Quem chega primeiro:** o sync roda ~5 s após o boot do **worker** pós-deploy — a detecção das matrizes antigas cessa nessa passada; as novas só detectam depois de install + ativação (ato humano). **Janela sem detecção = do deploy até a ativação das áreas**, aceita nesta frente porque não há tenant produtivo (P9). Procedimento quando houver (runbook, §4.7): **release em duas etapas** — deploy 1 só com os packs novos (catálogo aditivo, antigos ainda vivos), cliente instala e ativa as áreas; deploy 2 com o `deprecated`. Estados terminais não conflitam: o sync grava composição, nunca ativação.

### 3.3 Descontinuação de pack: `deprecated` no catálogo (mínimo), não apagar o arquivo nem manter ao lado

| Critério | **A — `deprecated` no cabeçalho + esvaziar via sync (escolhida)** | B — apagar os 2 JSON do catálogo | C — manter os 2 packs vivos ao lado dos 4 |
|---|---|---|---|
| Tenant já instalado | regras desativadas, matriz esvaziada e republicada — estado consistente, com trilha (`lastSyncOutcome`) | **regras continuam `enabled` e a matriz continua avaliando para sempre** (`pack-sync.js:437`); limpeza só manual | duplicidade permanente |
| Assistente | não oferece (servidor omite) | não oferece | oferece 7 packs sobrepostos |
| Testes puros sobre o JSON (TC-DSL-11, PACK×TABELA, TC-WDG-10) | intactos — o arquivo permanece com as regras | reescrever 3 suítes | intactos |
| Código | ~110 linhas (`content-packs`, `service`, `pack-sync`, boot) + 1 erro tipado | 0 | 0 |
| Recorrência | catálogo **vai** evoluir (áreas de outros conectores, IAS/CF); a semântica de retirar conteúdo é custo único que toda retirada futura reusa (§3.5.1 do guia) | cada retirada repete a limpeza manual | — |

**B rejeitada:** deixa conteúdo que a MAV não mantém alarmando indefinidamente — o defeito exato que a ADR-0022 existe para impedir. **C rejeitada:** contradiz o objetivo (sobreposição). **A escolhida.** Semântica fechada: (1) `assertValid` aceita `deprecated` só com `replacedBy` não-vazio de strings, sem auto-referência; (2) `listContentPacks` **omite** o descontinuado (instalado ou não — a matriz dele continua visível no app de matrizes, e o cliente a desativa quando quiser). No assistente, o selo `installed` só existe para packs listados: corpus e baseline instalados deixam de aparecer e de contar para a pré-seleção da retomada (`_restoreInstalledContent` exige exatamente um instalado entre os listados) — enquanto nenhuma área estiver instalada o passo 2 abre sem selo e sem pré-seleção; (3) `installContentPack` recusa com `content_pack_deprecated` (409, `replacedBy` no `detail`) — instalado ou não: a recusa vem depois de `assertValid` e **antes** do `already`, e `skipped:true` ali entregaria ao assistente uma matriz que o sync já esvaziou; (4) `syncPlan(pack descontinuado)` → `toDeactivate` = **todas** as regras `origin: PACK` instaladas do pack, ligadas ou não (o vínculo de uma regra já desligada também tem de sair da matriz — o snapshot não filtra `Rules.enabled`; desativar de novo é no-op), `toUpdate/toCreate/toKey` vazios; (5) `ensureManagedMatrix` **não cria** matriz para pack descontinuado sem matriz e devolve `matrixId: null` — `syncInstalledPacks` pula o bloco de composição nesse caso; com matriz, o caminho existente remove os vínculos e republica (`:539-554`); (6) `active` da matriz **nunca** é tocado — invariante do ADR-0022 preservado; (7) o arquivo mantém `rules` (fixture histórica; continuam compiláveis — `syncPlan` valida o pack descontinuado antes do curto-circuito, e TC-WDG-10 compila todo o catálogo) e recebe `version: "2.0.0"` para o sync entrar no diff.

**Migração de estado do cliente (overrides, destinatários) das matrizes antigas para as novas: não há.** As áreas são packs novos com linhas novas de `Rules`; o cliente configura a área (é o fluxo do assistente/app de matrizes). Aceito porque o único tenant instalado é o DEV.

### 3.4 Gêmeas declaradas × sem sobreposição × 1 pack com N matrizes

| Critério | **A — packs por área + gêmeas `twinOf` (escolhida)** | B — 1 pack `AUDITLOG` com N matrizes, regra em várias | C — sem sobreposição nenhuma |
|---|---|---|---|
| Modelo | zero mudança (P1) | `ContentPacks.matrix` 1:N, `ensureManagedMatrices`, install devolvendo N ids, assistente por matriz (passos 3–5 em laço), migração do corpus | zero |
| Auditor recebe autoatribuição/exclusão de subconta | sim (gêmea → linha própria → achado próprio; cooldown por matriz) | sim (mesma regra em 2 matrizes → 2 achados) | não — precisa copiar matriz |
| Drift de conteúdo | possível → **impedido nos arquivos do catálogo** (`catalog()` recusa gêmea ≠ casa); no tenant, convergir exige bump dos dois packs, e o conteúdo × versão fica congelado no TC-AREA-1 | impossível | — |
| Recorrência (próximos conectores: IAS, CF) | as variantes entram **nos mesmos 4 packs** e nas mesmas 4 matrizes, porque o conector é atributo da regra (P1) — a lista do assistente não cresce | 1 arquivo por conector; assistente precisa de fluxo por matriz | idem A |

**B rejeitada:** compra elegância de catálogo ao preço de reescrever install/sync/assistente e de migrar o corpus — e a recorrência que ela resolveria já é resolvida pela afinidade por regra, sem tocar em nada disso. **C rejeitada:** esvazia a área de conformidade (§3.1). **A escolhida**, com teto: ≤ 5 gêmeas, todas na `COMPLIANCE`, todas de criticidade CRITICAL/HIGH, cada uma justificada na §4.1.3.

Gêmea é regra de **mesma condição e mesmo conector efetivo** em outra área: a paridade conferida no carregamento do catálogo compara a condição nos dois modos da ADR-0033 (`definition`, ou `field`/`operator`/`value` na v1) **e** o `connectorType` efetivo (`effectiveConnectorType(regra, pack)`) — divergir num dos dois faria os dois públicos verem detecções diferentes com o mesmo nome. Criticidade, cooldown e `notify` são livres por pack.

### 3.5 Portão de payload: a regra só existe se casar o registro real

Precedente da M5 (TC-PORT-16): traduzir o campo não garante o veredito. `attributes` entra como `JSON.stringify` do array de `{name, old, new}` — quando `new` é JSON aninhado as aspas ficam escapadas e o literal do pack precisa do escape (`cred-dest-cert-upload`, `plat-quota-decrease`); `secData` é o bloco `message.data` **cru**, sem re-serialização, e só existe quando a fonte o entrega como string (`normalize.js`, `deriveSecurityEvent`) — os literais de `secData` são copiados do texto do registro, sem escape adicional. Nesta frente o portão é **por regra, para todas as regras dos 4 packs**: TC-AREA-8 exige 1 caso `casa:true` por `ruleKey` e falha nominalmente se faltar; os literais de `contains`/`regex` sobre `attributes`/`secData` são **fixados pelo teste** onde há caso que os discrimine, e não pela leitura do catálogo; as folhas de `int-security-material-change` ficam guardadas pela identidade com o corpus (TC-AREA-2). Fonte dos payloads: os `AUDITLOG.md` do Sentinel publicam registros reais (cópia adaptada com `origem`); quando publicam só contagem, predicado ou par de campos, o caso é cópia adaptada do registro-irmão nomeado na coluna *Payload* (P5); `test/lib/test-normalize.js` traz os medidos na F4 (`users`, `IdentityProviderCreatedEvent`); e o **DEV** traz o que nenhum arquivo publica — `audit.data-access`/`data-modification` (o próprio produto grava DPP no ALS da subaccount via `@cap-js/audit-logging`, ADR-0018), `service-binding.*` e `RootSubscription`. O evento sintético `source.silent` não tem registro cru: o caso traz o `normalized` como `srv/connectors/watchdog.js` (`sweep`) o grava, e TC-AREA-8 só aceita caso sem `raw` para `eventType` de `SYNTHETIC_EVENT_TYPES`. A sonda `scripts/probe-areas-runtime.js --gates` lê os `Events` recentes das fontes `AUDITLOG` do tenant DEV e conta **em JS** (`JSON.parse(normalized)`) por categoria/`eventType`/prefixo de `objectEntity` — nunca `LIKE`/`=` sobre `normalized` (`LargeString`, NCLOB no HANA — pitfall §3.1b) — e imprime o registro cru de cada portão para a fixture, lido de `RawStaging.raw`, que vive até o fecho do job ARCHIVE. Provocar o evento só vale para service binding: criar e apagar uma service key numa instância já existente do DEV. Assinatura SaaS e dado pessoal não são provocados pela execução. Regra sem payload obtido **não entra** (P5) e é listada na §4.1.5 com o comando que faltou.

### 3.6 Derivação por script, a partir do CATÁLOGO

A M5 derivou do seed (`rules-baseline.jsonl`) e descobriu que o catálogo já corrigira 1 valor. Aqui a ETAPA 0 **re-deriva do catálogo** (`AUDITLOG.md` × tabela «Tabela de tradução — vocabulário de origem → chave do produto» de `docs/api/01_Motor_de_Regras.md:208-220`) e produz: (a) o diff corpus × catálogo das 32 regras com `when` de base (divergência resolvida pelo payload real e registrada); (b) o **inventário nominal** de variantes/candidatos do catálogo — toda seção `Variante`/`candidato`/`futura` dos 49 arquivos, com `when` publicado ou evidência ≥ 1 registro, mais as linhas AUDITLOG de `Candidatos_Regras.md` §5 e do `README.md` da pasta de cada regra — em que cada item recebe destino **entra** (linha da §4.1) ou **fica** (linha da §4.1.5). O resultado esperado do inventário é **8 entradas**: `auth-client-auth-failed-burst-severe`, `plat-quota-decrease`, `plat-saas-subscription-created`, `plat-saas-unsubscribed`, `plat-subaccount-update` (`Candidatos_Regras.md:286`), `user-created` (`ACCESS/ACCESS_USER_CREATE/README.md:53`), `user-deleted`, `audit-service-metering-empty`; as outras 6 novas (`trust-config-changed`, `service-binding-created`, `service-binding-deleted`, `audit-source-silent`, `personal-data-read-burst`, `personal-data-modified`) vêm da baseline e do vocabulário do produto, não do catálogo. Item do inventário sem destino, ou diff não-vazio sem resolução, é FAIL da etapa — não ajuste silencioso.

### 3.7 Diagrama

```
CATÁLOGO srv/packs/                          TENANT (por área = 1 matriz MAV, SEM afinidade própria;
                                              quem declara o conector é cada REGRA)
btp-auditlog-identity  ─install─▶ RuleMatrices "…Access management"      ─┐ destinatários: IAM
btp-auditlog-security  ─install─▶ RuleMatrices "…Information security"   ─┤ destinatários: SOC
btp-auditlog-compliance─install─▶ RuleMatrices "…Audit and compliance"   ─┤ destinatários: auditoria   (protegida;
btp-auditlog-platform  ─install─▶ RuleMatrices "…Platform operations"    ─┘ destinatários: Basis        5 gêmeas)
connectivity-baseline  (inalterado, connectorType NULL = todas as fontes)
btp-audit-baseline ┐ deprecated.replacedBy=[as 4] ─sync─▶ regras enabled=false, 0 vínculos, versão vazia,
btp-auditlog-corpus┘ version 2.0.0                          active INTOCADO; some do assistente; install → 409

BOOT srv (server.js) e worker (worker/index.js) ─▶ packs.catalog() ─▶ assertCatalogConsistent ─▶ falha nomeando pack/regra

EVENTO xsrolecollection2user CREATE onBehalfOf==targetUserId
  ─▶ IDENTITY  (access-principal-grant-self, casa)  ─▶ Finding #1 (matriz A) ─▶ digest IAM
  ─▶ COMPLIANCE(access-principal-grant-self, twinOf) ─▶ Finding #2 (matriz C) ─▶ digest auditoria
  (na matriz A casa também access-principal-grant — co-disparo declarado, 3º achado)
  (cooldown por (regra, fonte, matriz): nenhum cala o outro — RESOLVIDA §4)
```

### 3.8 Harness de sync/matriz desacoplado do conteúdo do produto

A metade APLICAÇÃO de `test/lib/test-pack-sync.js` (TC-M13..M15) usa a `btp-audit-baseline` como catálogo de `ensureManagedMatrix`/`syncInstalledPacks`; com a descontinuação, `ensureManagedMatrix` deixa de criar matriz para ela e `syncPlan` devolve tudo em `toDeactivate` — a suíte quebra, e voltaria a quebrar em **toda** reorganização futura de conteúdo (§3.5.1 do guia: recorrência certa — a M6 já é a segunda a tocar esse harness). Decisão: o harness lê **fixture própria**. Costura em `srv/lib/content-packs.js`: o diretório lido por `catalog()` passa a ser variável de módulo inicializada com `PACKS_DIR` e exposta por `_setPacksDir(dir)` ao lado de `_resetCache` (`dir` nulo restaura o default; ambos descartam o cache). Fixture **NOVA** `test/fixtures/packs/harness-baseline.v1.json` = cópia da `btp-audit-baseline.v1.json` atual com `packId: "harness-baseline"` e `name` próprio (v1 discreta, 6 regras — o que o harness precisa). Só `srv/service.js:72` e `srv/lib/pack-sync.js:30` requerem `content-packs`, e o runner executa cada suíte em processo próprio: a costura não vaza. Custo único ~10 linhas + 1 arquivo copiado. A mesma costura serve ao TC-AREA-3 (catálogo temporário com gêmea divergente) e ao TC-AREA-17 (catálogo temporário com bump 1.0.1 das áreas).

**Opção rejeitada — re-apontar o harness para um pack vivo de árvore:** `seedRule` grava só `field/operator/value` e monta a `RuleVersions.definition` à mão; TC-M15 muta `value`; TC-M13/M15 dependem de `pack.rules[0]`/última do arquivo — toda reorganização de conteúdo reescreveria os casos de novo. Custo recorrente certo.

---

## 4. Implementação

### 4.1 Os 4 packs (`srv/packs/btp-auditlog-<área>.v1.json`)

Cabeçalho comum: `packId`, `name`/`description` `{pt,en}`, `area`, `version: "1.0.0"`, `baselineProtected` (P8), `rules[]` na ordem editorial (agregação → criticidade decrescente). **Sem `connectorType` no cabeçalho** (P1): declará-lo tiparia a matriz gerenciada e fecharia a área para outros conectores. Cada regra: `ruleKey`, `source`, `name`/`description` `{pt,en}` curtos e operacionais (P7), `connectorType: "AUDITLOG"`, `definition` (árvore `when` [+ `aggregate`]), `criticality`, `cooldownMinutes`, `notify`; gêmea traz `twinOf`. Operadores = `WHEN_OPS` de `srv/lib/rule-evaluator.js` (`:99-103`); `valueField` só em `eq/neq/gt/gte/lt/lte`; `isSystemUser` é string `'false'` na folha. Coluna **Origem**: *corpus* = re-alojada byte-idêntica (P6); *NOVA* = derivada nesta frente com a fonte citada. Coluna **Crit./cooldown** traz `notify: false` sempre que a regra é silenciosa — omissão = `notify: true`. Coluna **Payload**: de onde vem o caso positivo da fixture (P5); **portão** = registro só do DEV, decidido pela sonda antes de redigir o pack. Condições abaixo em forma condensada — o PROMPT emite o JSON; para as re-alojadas o JSON é o do corpus. Caminhos do catálogo relativos a `sentinel/docs/rule-classifier/rules-catalog/`.

#### 4.1.1 `btp-auditlog-identity` — *BTP Audit Log — Gestão de acessos* / *Access management* · `IDENTITY` · não protegido · 13 regras

| # | `ruleKey` | Origem (`source`) | Crit./cooldown | Condição (`when` [+ `aggregate`]) | Payload |
|---|---|---|---|---|---|
| 1 | `mass-role-revoke` | corpus (`MASS_ROLE_REVOKE`) | MEDIUM/60 | `category=audit.configuration ∧ objectTypeNorm=xsrolecollection2user ∧ crudType=DELETE ∧ isSystemUser=false`; agg 5m by `actorId`, distinctCount(`targetUserId`) ≥3 | fixture atual |
| 2 | `mass-user-delete` | corpus (`MASS_USER_DELETE`) | MEDIUM/60 | `… objectTypeNorm='scim user' ∧ crudType=DELETE ∧ isSystemUser=false`; agg 5m by `actorId` count ≥3 | fixture atual |
| 3 | `access-principal-grant-self` | corpus (`ACCESS_PRINCIPAL_GRANT_SELF`) | CRITICAL/15 | `… xsrolecollection2user ∧ CREATE ∧ isSystemUser=false ∧ onBehalfOf exists ∧ targetUserId exists ∧ onBehalfOf eq @targetUserId` | **a criar** — cópia adaptada do caso `access-principal-grant` da fixture com `message.object.id.onBehalfOf` = `message.object.id.user_id` = `c6040023-957e-4fc9-aa1f-00692315e694` (`ACCESS/ACCESS_PRINCIPAL_GRANT_SELF/AUDITLOG.md:16-23`; presença de `onBehalfOf` em 100% dos `xs_rolecollection2user`: `ACCESS_PRINCIPAL_REVOKE_SELF/AUDITLOG.md:91-93`); negativo de 1 diferença = o mesmo registro com `message.object.id.user_id` de outro usuário (o alvo do caso `access-principal-grant`), de modo que `onBehalfOf ≠ user_id` |
| 4 | `access-principal-revoke-self` | corpus (`ACCESS_PRINCIPAL_REVOKE_SELF`) | CRITICAL/15 | idem com `DELETE` | **a criar** — cópia adaptada do caso `access-principal-revoke` da fixture com `onBehalfOf` = `user_id` = `b15662f5-…`, `time` `2026-04-08T15:20:34.290Z`, RC `REALTIME test` (`ACCESS/ACCESS_PRINCIPAL_REVOKE_SELF/AUDITLOG.md:80-103`; 5 SELF em `:86`); negativo de 1 diferença = o mesmo registro com `user_id` de outro usuário (`onBehalfOf ≠ user_id`) |
| 5 | `access-group-delete` | corpus | CRITICAL/15 | `xsrolecollection ∧ DELETE ∧ isSystemUser=false` | fixture atual |
| 6 | `access-group-role-add` | corpus | HIGH/30 | `xsrolecollection2role ∧ CREATE ∧ isSystemUser=false` | fixture atual (só negativo: `client/hcp_onboarding`) → **acrescentar positivo** (cópia adaptada do negativo com ator humano `user/sap.default/<email>`) |
| 7 | `access-group-role-remove` | corpus | HIGH/30 | idem `DELETE` | fixture atual |
| 8 | `access-principal-grant` | corpus | HIGH/30 | `xsrolecollection2user ∧ CREATE ∧ isSystemUser=false` | fixture atual |
| 9 | `access-group-create` | corpus | MEDIUM/60 | `xsrolecollection ∧ CREATE ∧ isSystemUser=false` | fixture atual |
| 10 | `access-principal-revoke` | corpus | MEDIUM/60 | `xsrolecollection2user ∧ DELETE ∧ isSystemUser=false` | fixture atual |
| 11 | `user-created` | **NOVA** — baseline `user-created` + Sentinel `ACCESS_USER_CREATE` (regra S/4-nativa; port BTP `scim user CREATE` previsto e não escrito — `ACCESS/ACCESS_USER_CREATE/README.md:53`) | MEDIUM/60 | `category=audit.configuration ∧ any[objectTypeNorm='scim user', objectTypeNorm='users'] ∧ crudType=CREATE ∧ isSystemUser=false` — as duas grafias do XSUAA (Sentinel observou `scim user`; a F4 mediu `users`, `test-normalize.js:48`) | cópia adaptada do registro DELETE de `BEHAVIOR/MASS_USER_DELETE/AUDITLOG.md:11-35` com `crudType=CREATE` e o snapshot do usuário em `attributes[0].new` (`:41`; 15 CREATE contados em `:143`); 2º positivo para a grafia `users`: cópia adaptada de `RAW_CONFIG_USER` (`test-normalize.js:41-52`) com `crudType=CREATE` e ator humano; negativo = `RAW_CONFIG_USER` como está (ator `sb-…`) |
| 12 | `user-deleted` | **NOVA** — unitária prevista pelo Sentinel e não publicada (`BEHAVIOR/MASS_USER_DELETE/AUDITLOG.md:200`, `README.md:65`) | MEDIUM/60 | idem com `DELETE` | registro cru DELETE de `BEHAVIOR/MASS_USER_DELETE/AUDITLOG.md:11-35` (1 DELETE em 35.797 eventos, `:143-159`); 2º positivo para a grafia `users`: cópia adaptada de `RAW_CONFIG_USER` (`test-normalize.js:41-52`) com `crudType=DELETE` e ator humano; negativo de 1 diferença = o mesmo com o ator técnico `sb-…` |
| 13 | `access-group-update` | corpus | LOW/60, notify: false | `xsrolecollection ∧ UPDATE ∧ isSystemUser=false` | fixture atual |

#### 4.1.2 `btp-auditlog-security` — *Segurança da informação* / *Information security* · `SECURITY` · não protegido · até 19 regras (2 portões)

| # | `ruleKey` | Origem | Crit./cooldown | Condição | Payload |
|---|---|---|---|---|---|
| 1 | `auth-client-auth-failed-burst-severe` | **NOVA** — Sentinel V1 (`ACCESS/AUTH_CLIENT_AUTH_FAILED_BURST/AUDITLOG.md:85-108,:128`: ≥100/10m; medido 1 cliente com 102/10 min) | HIGH/30 | mesmo `when` do #2; threshold ≥100 | mesmo caso do #2 |
| 2 | `auth-client-auth-failed-burst` | corpus (`AUTH_CLIENT_AUTH_FAILED_BURST`) | MEDIUM/60 | `category=audit.security-events ∧ eventName=PrincipalAuthenticationFailure ∧ principalRef startsWith sb-`; agg 10m by `principalRef` count ≥10 | fixture atual |
| 3 | `auth-idp-delete` | corpus | CRITICAL/15 | `objectTypeNorm=identityprovider ∧ DELETE ∧ isSystemUser=false` | fixture atual |
| 4 | `auth-idp-create` | corpus | HIGH/30 | idem `CREATE` | fixture atual |
| 5 | `auth-idp-update` | corpus | HIGH/30 | idem `UPDATE` | fixture atual |
| 6 | `trust-config-changed` | **NOVA** — baseline `trust-config-changed`; substituto grosso do `AUTH_TRUST_CHANGE` (bloqueado por shape no Sentinel) | HIGH/30 | `eventType startsWith trust. ∧ not(objectTypeNorm eq identityprovider)` — cobre identity zone, *token keys* e os `IdentityProvider*Event`/`IdentityZone*Event` dos security-events (`normalize.js:59-60,:74-77`) **sem** duplicar os `auth-idp-*` (evento de configuração de IdP tem `objectTypeNorm=identityprovider`; evento de segurança não tem `objectType`) | `test-normalize.js:54-72` (`RAW_SECURITY_IDP`, medido) |
| 7 | `cred-oauth-client-delete` | corpus | HIGH/30 | `objectType in [application, apiaccess] ∧ crudType=DELETE` (sem `isSystemUser` — decisão do catálogo) | fixture atual |
| 8 | `cred-dest-secret-change` | corpus | HIGH/30 | Destination `Update`+`END`+`success` ∧ `attributes regex (?:^\|, )(?:clientSecret\|Password\|User\|clientId\|tokenServiceURL)(?:,\|$)` | fixture atual |
| 9 | `cred-dest-cert-upload` | corpus | HIGH/30 | Destination `Create`+`END` ∧ `attributes contains "Authentication":"ClientCertificateAuthentication"` (escapado) | fixture atual |
| 10 | `service-binding-created` | **NOVA** — baseline `service-binding-emitted`; tipo canônico `service-binding.created` (`normalize.js:56,:93`); no Sentinel `CRED_SVCKEY_CREATE` só tem fonte CF_EVENTS (`CREDENTIALS/CRED_SVCKEY_CREATE/README.md:31,:41`) | HIGH/30 | `category=audit.configuration ∧ eventType=service-binding.created` (sem `isSystemUser`: chave emitida por pipeline técnico também importa) | **portão** — registro real do DEV, ou service key criada e apagada numa instância existente do DEV; `test-normalize.js` não tem caso |
| 11 | `int-keystore-backup` | corpus (`INT_KEYSTORE_BACKUP`) | HIGH/30 | `category=audit.security-events ∧ secData contains "objectType":"Backup ` | **a criar** — `INTEGRATION/INT_KEYSTORE_BACKUP/AUDITLOG.md:12-28` (R62 `Backup X.509 Certificate`, R63 `Backup X.509 Key-Pair`; prefixo aberto intencional, `:58`) |
| 12 | `cred-oauth-client-create` | corpus | MEDIUM/60 | `objectType in [application, apiaccess] ∧ CREATE` | fixture atual |
| 13 | `service-binding-deleted` | **NOVA** | MEDIUM/60 | `category=audit.configuration ∧ eventType=service-binding.deleted` | **portão** — idem #10 |
| 14 | `conn-dest-create` | corpus | MEDIUM/60, notify: false | Destination `Create`+`END`+`success` ∧ `isSystemUser=false` | fixture atual |
| 15 | `conn-dest-update` | corpus | MEDIUM/60, notify: false | idem `Update` (permissiva — co-dispara com #8, aceito no catálogo) | fixture atual |
| 16 | `conn-dest-delete` | corpus | MEDIUM/60, notify: false | idem `Delete` | fixture atual |
| 17 | `int-security-material-change` | corpus | MEDIUM/60 | `secData contains` X.509 Key-Pair ∨ X.509 Certificate ∨ Security Material | fixture atual |
| 18 | `int-credential-change` | corpus | MEDIUM/60 | `secData contains "objectType":"Credential"` | fixture atual |
| 19 | `int-jdbc-datasource-change` | corpus | MEDIUM/60 | `secData contains "objectType":"Data Source"` | fixture atual |

#### 4.1.3 `btp-auditlog-compliance` — *Auditoria e conformidade* / *Audit and compliance* · `COMPLIANCE` · **protegido** · até 9 regras (2 portões)

| # | `ruleKey` | Origem | Crit./cooldown | Condição | Payload |
|---|---|---|---|---|---|
| 1 | `mass-subaccount-delete-prod` | **gêmea** `twinOf: btp-auditlog-platform/mass-subaccount-delete-prod` — destruição de tenant inteiro e da sua trilha (MITRE T1485; LGPD Art. 48/50 no catálogo) | CRITICAL/15 | = casa | = casa |
| 2 | `personal-data-read-burst` | **NOVA** — categoria `audit.data-access` do ALS (DPP; 5.511 registros `data read event` nos 4 feeds do Sentinel, `INTEGRATION/DEV_BAS_MALWARE/AUDITLOG.md:58-61,:68`, sem regra lá) | HIGH/30 | `category=audit.data-access ∧ isSystemUser=false`; agg 1h by `actorId` count ≥100 (limiar: leitura em massa de dados pessoais por uma pessoa; ajuste = cópia da regra) | **portão** — DEV (DPP do próprio produto, ADR-0018) |
| 3 | `access-principal-grant-self` | **gêmea** `…identity/access-principal-grant-self` — autoconcessão (SoD; SOX Logical Access) | CRITICAL/15 | = casa | = casa |
| 4 | `access-principal-revoke-self` | **gêmea** `…identity/access-principal-revoke-self` — anti-forense (NIST AU-9) | CRITICAL/15 | = casa | = casa |
| 5 | `plat-subaccount-delete` | **gêmea** `…platform/plat-subaccount-delete` — perda da trilha da subconta | CRITICAL/15 | = casa | = casa |
| 6 | `audit-source-silent` | **NOVA** — `connectivity-baseline/source-silent` (mesma semântica, escopo `AUDITLOG`) + Sentinel `AUDIT_GAP_DETECTED` trilha batch (`INFRASTRUCTURE/AUDIT_GAP_DETECTED/AUDITLOG.md:5,:9-10` — watchdog sobre o heartbeat do coletor) | HIGH/**0** | `eventType=source.silent` com `connectorType: AUDITLOG` — o filtro por entrada a compila para fonte desse conector e para fonte de tipo ainda desconhecido (antes da 1ª varredura bem-sucedida), logo "trilha de auditoria silenciosa"; a regra genérica de `connectivity-baseline` continua cobrindo as demais fontes | evento sintético do próprio produto, sem registro cru: o caso traz o `normalized` como `srv/connectors/watchdog.js` o grava (`sweep`, `:223-240`) |
| 7 | `int-keystore-backup` | **gêmea** `…security/int-keystore-backup` — exfiltração de chaves (NIST AU-9; LGPD Art. 50) | HIGH/30 | = casa | = casa |
| 8 | `audit-service-metering-empty` | **NOVA** — Sentinel `AUDIT_SVC_DEACTIVATED` variante `AUDIT_SVC_METERING_EMPTY_SAP_ALS` (`INFRASTRUCTURE/AUDIT_SVC_DEACTIVATED/AUDITLOG.md:9,:55-64`; heurística opt-in; 0 transições reais `:103` e 28 FPs sem o guardrail `:86`) | MEDIUM/60 | `category=audit.configuration ∧ objectType='Tenant Metering' ∧ objectIdType=METERING ∧ attributes contains "connections" ∧ attributes contains "new":"[]" ∧ attributes notContains "old":""` — literais fixados pelo payload; **sem** `isSystemUser` (ator é o próprio serviço, `:119`) | cópia adaptada do registro cru de `:15-34` com `attributes[0].old` populado (transição real — o catálogo não observou nenhuma em 30 dias); negativo = o mesmo registro como está (`old:""`, o FP rotineiro) |
| 9 | `personal-data-modified` | **NOVA** — categoria `audit.data-modification` | MEDIUM/60 | `category=audit.data-modification ∧ isSystemUser=false` | **portão** — DEV; negativo: BAS `ws-manager` (`INTEGRATION/DEV_BAS_LOGIN_ANOMALY/AUDITLOG.md:23-60`, ator técnico) |

#### 4.1.4 `btp-auditlog-platform` — *Operação de plataforma* / *Platform operations* · `BASIS` · não protegido · até 10 regras (2 portões)

| # | `ruleKey` | Origem | Crit./cooldown | Condição | Payload |
|---|---|---|---|---|---|
| 1 | `mass-subaccount-delete-prod` | corpus (casa) | CRITICAL/15 | `objectType=DELETE ∧ objectEntity=…accounts.model.Subaccount ∧ isSystemUser=false ∧ attributes notContains NOT_USED_FOR_PRODUCTION`; agg 1h by `actorId` count ≥2 | fixture atual (só negativo) → **acrescentar positivo** (cópia adaptada do negativo com `usedForProduction: USED_FOR_PRODUCTION`) |
| 2 | `plat-subaccount-delete` | corpus | CRITICAL/15 | `objectType=DELETE ∧ objectEntity=…Subaccount ∧ isSystemUser=false` | fixture atual |
| 3 | `plat-subaccount-create` | corpus | HIGH/30 | idem `CREATE` | fixture atual |
| 4 | `plat-quota-decrease` | **NOVA** — Sentinel variante `PLAT_QUOTA_DECREASE` (`INFRASTRUCTURE/PLAT_QUOTA_CHANGE/AUDITLOG.md:79-98`; 9 validados `:98,:126,:155`) | HIGH/30 | `category=audit.configuration ∧ objectEntity=…entitlements.model.ServicePlanAssignmentLog ∧ isSystemUser=false ∧ attributes contains \"totalAssignedAmount\":\"-` — o literal é o **escapado** (`new` é JSON dentro de string; no arquivo do pack: `"value": "\\\"totalAssignedAmount\\\":\\\"-"`, mesmo regime de `cred-dest-cert-upload`) | cópia adaptada do registro de `:11-30` com `totalAssignedAmount` = `"-2000000000"` (`:120`); o registro publicado (`"1"`, `:26`) entra como **negativo**; negativos de 1 diferença = o próprio positivo com o ator técnico `sb-…` e com `message.object.id.entity` de `PLAT_ENTITLEMENT_CHANGE` (`AssignedEntitlement`) |
| 5 | `plat-entitlement-change` | corpus | MEDIUM/60 | `objectEntity=…AssignedEntitlement ∧ isSystemUser=false` | fixture atual |
| 6 | `plat-quota-change` | corpus | MEDIUM/60 | `objectEntity=…ServicePlanAssignmentLog ∧ isSystemUser=false` (co-dispara com #4 na queda — aceito, como no catálogo) | fixture atual |
| 7 | `plat-saas-subscription-created` | **NOVA** — Sentinel candidato `PLAT_SAAS_SUBSCRIPTION_CREATE` (`INFRASTRUCTURE/PLAT_SUBACCOUNT_CREATE/AUDITLOG.md:192-212`; 49 observados `:16`) | MEDIUM/60 | `category=audit.configuration ∧ objectType=CREATE ∧ objectEntity startsWith "RootSubscription : {" ∧ isSystemUser=false` (prefixo idêntico ao regex do catálogo, `:207-208`) | **portão** — o catálogo publica só o prefixo e a contagem; registro real do DEV (o tenant assina apps SaaS); a execução não provoca subscrição, e sem registro a linha fecha |
| 8 | `plat-saas-unsubscribed` | **NOVA** — `PLAT_SAAS_UNSUBSCRIBE` (`INFRASTRUCTURE/PLAT_SUBACCOUNT_DELETE/AUDITLOG.md:202-217`; 43 observados `:14`) | MEDIUM/60 | idem `DELETE` | **portão** — idem #7 |
| 9 | `int-iflow-deploy` | corpus | MEDIUM/60 | `objectType=Deployment ∧ objectIdType=BUNDLE ∧ attributes contains runtimeLocationId … cloudintegration` | fixture atual |
| 10 | `plat-subaccount-update` | **NOVA** — candidato `PLAT_SUBACCOUNT_UPDATE` (`Candidatos_Regras.md:286`; 22 UPDATEs contados em `INFRASTRUCTURE/PLAT_SUBACCOUNT_CREATE/AUDITLOG.md:80`) | LOW/60 | `objectType=UPDATE ∧ objectEntity=…Subaccount ∧ isSystemUser=false` | cópia adaptada do registro CREATE de `PLAT_SUBACCOUNT_CREATE/AUDITLOG.md:24-46` com `message.object.type = UPDATE`; negativos de 1 diferença = o próprio positivo com o ator técnico `sb-…` e com `message.object.id.entity` de `PLAT_ENTITLEMENT_CHANGE` (`AssignedEntitlement`) |

#### 4.1.5 Declarado e fora (ADR-0034 r.5 — não-portável nomeado)

| Regra/variante do catálogo | Por que não entra | Chave/evidência faltante |
|---|---|---|
| `ACCESS_PRINCIPAL_GRANT/REVOKE` variante PRIV_RC (role collection privilegiada → P0), `ACCESS_PRINCIPAL_GRANT_SELF/REVOKE_SELF` variante PRIV_RC_SELF, `MASS_ROLE_REVOKE_PRIVILEGED` | o nome da role collection vive em `object.id.rolecollection_name`, fora do vocabulário; a autoatribuição comum já é P0 pela casa (`access-principal-grant-self`, `access-principal-revoke-self`) | derivado `roleCollectionName` (frente de vocabulário; consumidor: 5 blocos `when`) |
| `AUTH_IDP_CREATE`, `AUTH_IDP_DELETE` e `AUTH_IDP_UPDATE`, variantes V1 e V2 (tenant IAS fora de allowlist, auto-provisionamento, IdP ativo ou default removido, rotação de metadata SAML, config OIDC) | cada variante lê um derivado de `attributes[complete]` do IdP que o vocabulário não tem, e o catálogo registra que nenhuma é validável sem eles (`AUTH_IDP_UPDATE/AUDITLOG.md:155`); os casos base `auth-idp-create`, `auth-idp-delete` e `auth-idp-update` cobrem a operação | derivados `idpHasIasTenant`, `idpOriginKey`, `idpAddShadowUser`, `idpWasActive`, `idpWasDefault`, `idpMetadataChanged`, `idpOidcConfigChanged` (frente de vocabulário) |
| `CONN_DEST_CREATE` e `CONN_DEST_DELETE`, variante "teste de disparo" | smoke test do motor, sem filtro de ator nem de sucesso; o catálogo manda não publicar em ambiente produtivo (`CONNECTIVITY/CONN_DEST_CREATE/AUDITLOG.md:86-88`) | — |
| `PLAT_ENTITLEMENT_ASSIGNED` | estreita a `plat-entitlement-change` (BASIS #5, `objectEntity=…AssignedEntitlement ∧ isSystemUser=false`) para `objectType=CREATE` (`PLAT_ENTITLEMENT_CHANGE/AUDITLOG.md:161-177`): a operação já é coberta, e o cliente obtém o recorte copiando a regra e acrescentando a condição | — |
| `INT_IFLOW_DEPLOY_NON_DEPLOYER` | compara `deployedBy` com a lista de atores autorizados **do cliente**, escrita como literal na condição (`INTEGRATION/INT_IFLOW_DEPLOY/AUDITLOG.md:130-148`) — é derivação por cliente, não conteúdo de produto | derivado `iflowDeployedBy` para `notIn` com lista (frente de vocabulário) |
| `PLAT_DIRECTORY_CREATE`, `MASS_ENTITLEMENT_REMOVE`, `AUTH_CLIENT_AUTH_CROSS_IP_BURST` | candidatos que o catálogo cita sem definição publicada (`PLAT_SUBACCOUNT_CREATE/AUDITLOG.md:214-223`, `PLAT_ENTITLEMENT_CHANGE/AUDITLOG.md:215`, `ACCESS/AUTH_CLIENT_AUTH_FAILED_BURST/AUDITLOG.md:56`); a derivação por script (§3.6) só porta regra com `when` publicado | definição publicada no catálogo |
| `AUTH_TRUST_CHANGE` (flip de `active` do IdP) | bloqueado por shape no emissor (`old == new`) | — (o #6 de SECURITY é o substituto grosso) |
| `AUTH_LOGIN_FAILED_BURST` e a falha de login humana unitária | no XSUAA a falha de login humana só é registrada com login direto na UAA, sem federação com o IAS: no landscape medido pelo Sentinel não há nenhuma (`ACCESS/AUTH_LOGIN_FAILED_BURST/AUDITLOG.md:5-31`), e o único registro do repositório é sintético (`test/lib/test-normalize.js:74-76`). A falha de cliente técnico, que é o que a `auth-failed` da baseline casa na prática, fica nas rajadas `auth-client-auth-failed-burst` e `-severe` | pack do conector do IAS, fonte primária (`AUTH_LOGIN_FAILED_BURST/AUDITLOG.md:35`) |
| `CONN_CLOUDCONN_CHANGE`, `CONN_PROXY_ROUTE_CHANGE`, `PLAT_ENV_*`, `CRED_SVCKEY_*` (CF), `CPI_*` (MPL), `AUDIT_CONFIG_CHANGE` (IAS) | fonte é outro conector | pack do conector dono (CF_EVENTS já tem leitor — F4d) |
| `DEV_BAS_*`, `DEV_DEPLOY_SENSITIVE` | sem shape/evidência no ALS | — |
| `PLAT_ENTITLEMENT_REMOVED` | detecta a **mesma** operação de `plat-quota-decrease` (9 = 9: `PLAT_QUOTA_CHANGE/AUDITLOG.md:149-166`; `PLAT_ENTITLEMENT_CHANGE/AUDITLOG.md:185-207`) — uma só entra | — |
| `PLAT_SUBACCOUNT_CREATE_MANUAL`, `PLAT_SUBACCOUNT_CREATE_PROD`, `PLAT_SUBACCOUNT_DELETE_PROD` | severidade contextual por atributo do payload (`origin`, `usedForProduction`) — o cliente obtém o mesmo efeito copiando `plat-subaccount-*` e acrescentando o `contains` (`PLAT_SUBACCOUNT_CREATE/AUDITLOG.md:153-166,:229`; `PLAT_SUBACCOUNT_DELETE/AUDITLOG.md:225`) | — |
| `MASS_USER_DELETE` cross-origin, `INT_*_DELETE`/`INT_*_BURST`, `INT_IFLOW_DEPLOY_PROD` | variantes estreitas sem registro publicado; o caso base já cobre a operação | — |
| Refinamento LGPD por objeto/atributo/data subject | o ramo `audit.data-*` de `mapAuditlog` deriva só `eventType` (`normalize.js:623-624`); as chaves de identidade (`category`, `actorId`, `isSystemUser`, `tenant`, `orgId`, `spaceId`, `appOrServiceId`, `success`) vêm do registro cru e existem em toda categoria — é o que as 2 regras de COMPLIANCE usam | derivar `objectType`/`attributes`/`dataSubject` para as duas categorias **com payload medido** (frente de vocabulário; consumidor: as 2 regras de COMPLIANCE) |
| `PLAT_SUBACCOUNT_TOUCH_AND_GO`, `CONN_DEST_TOUCH_AND_GO`, `SELF_GRANT_REVOKE_PAIR`, Insights I1/I2 | correlação entre eventos/regras — outro domínio (ADR-0033 escopo) | pilar Analyze |
| Linhas de portão que a sonda não evidenciar (§4.1, coluna Payload) | P5: sem registro real, a regra não entra | registrada nominalmente na nota de fecho com o comando da sonda que devolveu 0 |

### 4.2 `srv/lib/content-packs.js`

```js
// Diretório do catálogo: variável de módulo (default PACKS_DIR) — a costura de
// teste `_setPacksDir` troca o diretório e descarta o cache. Produção nunca a chama.
let packsDir = PACKS_DIR;

// assertValid — DEPOIS (junto da validação de connectorType do cabeçalho, :135-140)
// Pack DESCONTINUADO: continua no catálogo (o arquivo é a fixture histórica e o
// índice de texto das matrizes já instaladas), mas não é oferecido nem instalado,
// e o sync esvazia o que houver instalado. `replacedBy` aponta para onde o
// conteúdo foi — é o que o 409 devolve ao cliente.
if (pack.deprecated !== undefined) {
  const rb = pack.deprecated?.replacedBy;
  if (!Array.isArray(rb) || !rb.length || rb.some((id) => typeof id !== 'string' || !id)) {
    throw invalidPack(`${pack.packId}: 'deprecated.replacedBy' obrigatório e não-vazio`);
  }
  if (rb.includes(pack.packId)) throw invalidPack(`${pack.packId}: 'deprecated.replacedBy' aponta para o próprio pack`);
}
// … por regra (após o `ruleKey`): `twinOf` tem forma "<packId>/<ruleKey>" e aponta
// para OUTRO pack; a PARIDADE é conferida em catalog() (precisa dos dois packs).
if (rule.twinOf !== undefined) {
  const m = /^([^/]+)\/([^/]+)$/.exec(String(rule.twinOf));
  if (!m) throw invalidPack(`regra '${nome}': 'twinOf' deve ter a forma "<packId>/<ruleKey>"`);
  if (m[1] === pack.packId) throw invalidPack(`regra '${nome}': gêmea no próprio pack`);
}

// syncPlan — DEPOIS de `assertValid(catalogPack)` e do curto-circuito de
// `installedPack.origin === 'USER'` (:298-300), ANTES de montar `managed`/`byKey`
if (catalogPack.deprecated) {
  // Tudo que está instalado deste pack sai de cena — inclusive o que o cliente
  // já desligou, porque o VÍNCULO dele também sai (o snapshot não lê
  // Rules.enabled) e desativar de novo é no-op. Desativar, nunca deletar:
  // achados históricos apontam para estas regras. Sem toCreate/toUpdate/toKey.
  const gone = installed.filter((r) => r.origin === 'PACK').map((r) => ({ ID: r.ID, name: r.name }));
  return { toUpdate: [], toCreate: [], toDeactivate: gone, toKey: [] };
}

// catalog() — conferido ANTES de memoizar: catálogo reprovado nunca entra em
// cache, toda chamada seguinte falha de novo nomeando o mesmo pack/regra. O
// boot do srv e do worker chamam catalog() (§4.4): conteúdo errado no
// repositório derruba o boot, nunca chega a tenant (ADR-0022 r.1).
function catalog() {
  if (cache) return cache;
  if (!fs.existsSync(packsDir)) return (cache = []);
  const loaded = /* parse + sort por packId, como hoje */;
  assertCatalogConsistent(loaded);
  return (cache = loaded);
}

function assertCatalogConsistent(packs) {
  const byId = new Map(packs.map((p) => [p.packId, p]));
  for (const p of packs) {
    for (const id of p.deprecated?.replacedBy ?? []) {
      if (!byId.has(id)) throw invalidPack(`${p.packId}: replacedBy '${id}' não existe no catálogo`);
    }
    for (const r of p.rules ?? []) {
      if (!r.twinOf) continue;
      const [homeId, homeKey] = String(r.twinOf).split('/');
      const homePack = byId.get(homeId);
      const home = homePack?.rules?.find((h) => h.ruleKey === homeKey);
      if (!home) throw invalidPack(`${p.packId}/${r.ruleKey}: twinOf '${r.twinOf}' não existe`);
      if (home.twinOf) throw invalidPack(`${p.packId}/${r.ruleKey}: gêmea de gêmea`);
      if (normalizeValue(r.definition) !== normalizeValue(home.definition)) {
        throw invalidPack(`${p.packId}/${r.ruleKey}: definition diverge da casa '${r.twinOf}'`);
      }
      // PARIDADE DO TIPO: os dois públicos precisam avaliar a MESMA fonte.
      if (effectiveConnectorType(r, p) !== effectiveConnectorType(home, homePack)) {
        throw invalidPack(`${p.packId}/${r.ruleKey}: connectorType diverge da casa '${r.twinOf}'`);
      }
    }
  }
}

// localizedTextIndex — chave da regra passa a ser `rule:<packId>/<ruleKey>`.
// `ruleKey` se repete entre packs por desenho (re-alojada × corpus, gêmea × casa,
// nova × baseline) e com chave nua o último pack sobrescrevia o texto dos outros.
idx.set(`rule:${pack.packId}/${rule.ruleKey}`, { name: rule.name, description: rule.description });

/** Só para teste: troca o diretório do catálogo (null restaura) e descarta o cache. */
function _setPacksDir(dir) { packsDir = dir || PACKS_DIR; cache = null; }
```

`CONTENT_FIELDS` **não muda** (`twinOf`/`source`/`deprecated` são metadados de catálogo, não conteúdo do tenant — `contentOf`, o diff do `syncPlan`, o INSERT do install e do `toCreate` gravam colunas explícitas). `localizedTextIndex` continua indexando os descontinuados (as matrizes deles seguem no tenant e precisam do swap de idioma; a entrada `matrix:<texto>` não muda).

### 4.3 `srv/service.js`

```js
// installContentPack — depois de `assertValid` (:1486) e ANTES do `already`
// (:1491-1495): pack descontinuado não instala, instalado ou não.
if (pack.deprecated) return req.reject(contentPackDeprecated(packId, pack.deprecated.replacedBy)); // 409

// listContentPacks — o `return packs.catalog().map(...)` (:2795-2803) — DEPOIS
return packs.catalog()
  .filter((p) => !p.deprecated)          // some do assistente e de qualquer lista
  .map((p) => ({ packId: p.packId, name: pickText(p.name, lang), area: p.area, version: p.version,
                 baselineProtected: p.baselineProtected === true, ruleCount: p.rules.length,
                 installed: installedIds.has(p.packId) }));   // os 7 campos de PackCatalogEntry, como hoje

// I18N_DISCRIMINADOR (:722-725) — a identidade da regra no catálogo é (pack, ruleKey)
'MainService.Rules': ['origin', 'ruleKey', 'pack_packId', 'name', 'description'],
// before READ (:743): `pack_packId` entra na lista do que é acrescentado sob $select
// after READ (:772):
const entrada = ehMatriz ? idx.get(`matrix:${linha.name}`) : idx.get(`rule:${linha.pack_packId}/${linha.ruleKey}`);
```

`content_pack_deprecated` entra em `srv/lib/errors.js` (mensagem no mapa `MESSAGES` + fábrica `contentPackDeprecated(packId, replacedBy)` com status 409, no molde de `contentPackInvalid`, `:388-390`), nos 3 bundles `_i18n/messages*.properties` e em `docs/api/00_Contrato_de_Erro.md` §6 — `test/lib/test-error-contract-sync.js` cobra a paridade e o call site.

### 4.4 `srv/lib/pack-sync.js`, `srv/server.js`, `srv/worker/index.js`

```js
// ensureManagedMatrix — logo após `const catalogPack = packs.byId(packId)` (:243),
// ANTES do ramo `if (pack?.matrix_ID)` (:245-266).
// Pack descontinuado sem matriz (tenant pré-ADR-0024 que nunca sincronizou):
// não há o que criar — criar seria ressuscitar o conteúdo que o sync está
// aposentando. Com matriz, o caminho normal remove os vínculos das regras
// desativadas e republica (:539-554) — a matriz fica vazia e o `active` intocado.
if (catalogPack?.deprecated && !pack?.matrix_ID) return { created: false, matrixId: null };
// JSDoc: @returns {Promise<{matrixId:string|null, created:boolean}>}

// syncInstalledPacks — o `outcome` (:517-518) ganha o prefixo quando descontinuado
// (cabe em String(500): ~165 caracteres com os 4 ids):
const outcome = (catalogPack.deprecated ? `descontinuado → ${catalogPack.deprecated.replacedBy.join(', ')}: ` : '')
  + `v${catalogPack.version}: …`;
// e o bloco de composição (:522-555) só roda com matriz:
const ensured = await ensureManagedMatrix(db, cds, inst, { now, by: 'pack-sync-migration', logger });
if (ensured.created) { total.matrices++; }
else if (ensured.matrixId) { /* remoção de vínculos + republicação, como hoje */ }
// sem matrixId (descontinuado sem matriz): nada a compor — `DELETE … where matrix_ID: null`
// não afetaria linha e `publishMatrixVersion(null)` lançaria entityNotFound.
```

```js
// srv/server.js — junto do `cds.on('bootstrap')` (:21)
const packs = require('./lib/content-packs');
cds.on('bootstrap', () => packs.catalog());   // catálogo conferido no boot do srv
// srv/worker/index.js — em main(), após `await cds.connect.to('db')` (:53)
require('../lib/content-packs').catalog();     // e no boot do worker (processo próprio: node srv/worker/index.js)
```

O bump para `2.0.0` faz o pack entrar no diff (`:439`), `syncPlan` devolve tudo em `toDeactivate`, os vínculos saem e a matriz é republicada vazia. O cabeçalho do corpus continua declarando `connectorType: "AUDITLOG"` (default das 32 regras); com a matriz existente, o bloco de migração de `ensureManagedMatrix` só a alinha a esse valor — idempotente, sem republicar.

### 4.5 Packs antigos — cabeçalho

```json
"version": "2.0.0",
"deprecated": { "replacedBy": ["btp-auditlog-identity", "btp-auditlog-security", "btp-auditlog-compliance", "btp-auditlog-platform"] }
```

`rules` permanecem (fixture histórica de `test-rule-dsl` TC-DSL-11 e `test-normalize` PACK×TABELA) — e continuam passando em `assertValid`: mudança futura de vocabulário que quebre uma dessas regras é achada no CI, não no tenant. `baselineProtected: true` da baseline não impede o sync de desativar — o guard é do service (`before UPDATE/DELETE Rules`, `srv/service.js:941-947`), o sync escreve pelo `db`.

### 4.6 Fixture `test/fixtures/auditlog-payloads-referencia.json`

Passa a cobrir os 4 packs: 1 positivo por `ruleKey` + negativos onde o catálogo documenta o não-caso (ator de sistema, subconta não-produtiva, metering com `old=""`, quota com delta positivo, BAS `ws-manager` em `data-modification`, `users` UPDATE por `sb-…`). Cada caso mantém `origem` (arquivo do catálogo / `test-normalize.js` / `DEV <tenant> <data>`). Os 5 positivos ausentes das re-alojadas entram aqui; os portões entram com o registro que a sonda devolveu. O caso de `audit-source-silent` é o único sem `raw`: traz `normalized` com a forma do `sweep` do watchdog e `origem: "srv/connectors/watchdog.js"`.

### 4.7 Docs

`docs/api/01_Motor_de_Regras.md`: §"Content packs do produto" (tabela dos 5 packs vivos + os 2 descontinuados, semântica de `deprecated`, o 409, conector por regra, gêmeas), §"Fluxos principais" itens 4–5 (`:304-305` → adotar uma **área** por `installContentPack('btp-auditlog-<área>')` e ativar a matriz), a linha `rule_baseline_protected` da tabela de erros (`:340`) e a limitação `:359` (→ "Desinstalar content pack não existe; pack descontinuado é esvaziado pelo sync e a matriz permanece, inativável pelo cliente"); `docs/api/requests/01_motor_de_regras.http` e `onboarding.http`: instalar as 4 e o 409; `docs/features/02_Content_Packs.md`: áreas/personas, gêmeas, descontinuação, "um pack por execução do assistente", a decisão ADIADA da §3.1, tabela "Onde vive" com os 5 arquivos; `docs/operations/runbooks/RUNBOOK_DESCONTINUACAO_DE_PACK.md` (**NOVO**, estrutura do README de runbooks): procedimento em 2 deploys (§3.2) e a leitura de `lastSyncOutcome`; `docs/ROTEIRO_IMPLEMENTACAO.md`: M6 registrada como frente do motor (após a nota da M5, `:158`). `npm run gen:index` (índice de docs; `service.cds` não muda e `gen:openapi --check` permanece verde).

---

## 5. Testes

### 5.1 Cenários (`test/lib/test-pack-areas.js`, cds.test em memória, contrato 0/42/FAIL; TC-AREA-18 em `test/integration/test-error-locale.js`)

| # | Cenário | Esperado |
|---|---|---|
| TC-AREA-1 | Catálogo: exatamente 4 packs `btp-auditlog-*`, **nenhum** com `connectorType` no cabeçalho, **todas** as regras com `connectorType: 'AUDITLOG'`, `area` ∈ {IDENTITY, SECURITY, COMPLIANCE, BASIS}, `COMPLIANCE` protegido e só ele; conjunto de `ruleKey` por pack **congelado** (como TC-PORT-1) com as contagens finais registradas na nota de fecho | divergência = FAIL nomeando |
| TC-AREA-2 | Bijeção corpus → áreas: cada uma das 32 `ruleKey` do corpus aparece como **casa** em exatamente 1 pack novo, com `definition`/`criticality`/`cooldownMinutes`/`notify`/`name`/`description` byte-idênticos; cada `ruleKey` da baseline tem a casa declarada em P4 (lista literal) | M-AREA-1 (alterar 1 literal numa re-alojada) → FAIL |
| TC-AREA-3 | Gêmeas: ≤5, todas em `COMPLIANCE`, `twinOf` resolve para outro pack, `definition` deep-equal e `connectorType` efetivo igual à casa; catálogo temporário (`_setPacksDir`) com gêmea divergente, com `twinOf` inexistente ou com tipo divergente → `catalog()` lança `content_pack_invalid` **e a 2ª chamada lança de novo** (não memoizou) | M-AREA-2 (mudar 1 nó da gêmea) → não carrega; M-AREA-10 (`catalog()` memoizar antes de conferir) → a 2ª chamada passa → FAIL |
| TC-AREA-4 | `assertValid`: `deprecated` sem `replacedBy` → recusa; auto-referência → recusa; `deprecated` válido com `rules` preenchidas → aceita; `twinOf` no próprio pack ou fora da forma → recusa; catálogo temporário com `replacedBy` para id inexistente → `catalog()` recusa | M-AREA-3 (remover a validação) → FAIL |
| TC-AREA-5 | `listContentPacks` devolve 5 entradas, nenhuma descontinuada (instaladas ou não), com exatamente os campos de `PackCatalogEntry`; `installContentPack('btp-audit-baseline')` e `('btp-auditlog-corpus')` → 409 `content_pack_deprecated` com os ids de `replacedBy` na message; 0 linhas criadas | M-AREA-4 (install ignora `deprecated`) → FAIL |
| TC-AREA-6 | **Sem sobreposição acidental**: para cada caso positivo da fixture, o conjunto de regras (dos 4 packs) que casa o evento contém a casa e está contido em {a casa} ∪ {gêmeas declaradas dela} ∪ {co-disparos declarados}. Lista literal no teste, todos por construção (a regra de limiar compartilha o `when` da unitária, ou a específica é subconjunto da genérica): `access-principal-grant`×`access-principal-grant-self`; `access-principal-revoke`×`access-principal-revoke-self`×`mass-role-revoke`; `mass-user-delete`×`user-deleted`; `plat-subaccount-delete`×`mass-subaccount-delete-prod`; `plat-quota-change`×`plat-quota-decrease`; `conn-dest-update`×`cred-dest-secret-change`; `conn-dest-create`×`cred-dest-cert-upload`; `int-keystore-backup`×`int-security-material-change`; `auth-client-auth-failed-burst`×`-severe` (gêmeas de cada lado incluídas) | caso fora da lista = FAIL nomeando o par |
| TC-AREA-7 | Retirada pelo sync: tenant com corpus **e** baseline instalados pelo caminho real — catálogo temporário (`_setPacksDir`) com cópias dos dois arquivos **sem** `deprecated` e nas versões 1.x, `installContentPack` dos dois, as duas matrizes ativadas, **uma regra do corpus desligada**; depois o catálogo real → `syncInstalledPacks` → 38 regras `enabled=false`, **0** `MatrixRules` nas 2 matrizes (inclusive o vínculo da já desligada), `MatrixVersions` v+1 com `snapshotRules='[]'`, `ContentPacks.version='2.0.0'`, `lastSyncOutcome` começa por `descontinuado →`; `RuleMatrices.active` **igual ao antes** (`true`); 2ª passada: `republished=0`, `matrices=0`, mesma contagem de `MatrixVersions` | M-AREA-5 (`syncPlan` sem o curto-circuito) → FAIL; M-AREA-6 (sync tocar `active`) → FAIL; M-AREA-12 (`toDeactivate` só das habilitadas) → vínculo da desligada sobrevive → FAIL |
| TC-AREA-7b | Pack descontinuado instalado **sem** matriz (pré-ADR-0024), com pack sintético em dois catálogos temporários: instalado vivo, matriz apagada, depois descontinuado → `syncInstalledPacks` → regras desativadas, `matrices=0`, `republished=0`, nenhuma `RuleMatrices` criada, `version='2.0.0'` | — |
| TC-AREA-8 | **Portão de payload**: toda `ruleKey` dos 4 packs tem ≥1 caso `casa:true`; cada caso passa por `normalize('AUDITLOG', raw)`, ou traz `normalized`, aceito **só** quando o `eventType` está em `SYNTHETIC_EVENT_TYPES`, e `compile(definition).test(evento)` devolve o veredito esperado (positivos e negativos) | regra sem caso ou muda → FAIL nomeando; M-AREA-7 (trocar o literal escapado de `plat-quota-decrease`) → FAIL |
| TC-AREA-9 | Paridade PACK×TABELA e vocabulário para os 4 packs (generalização de árvore do `test-normalize.js:160`, que permanece v1 sobre a baseline): todo `category`/`eventType` em `eq`/`in`/`startsWith` é emitido; toda chave da árvore/`groupBy`/`valueField` ∈ vocabulário | — |
| TC-AREA-10 | i18n: todas as regras + 4 cabeçalhos com `name`/`description` em pt **e** en; `source` presente em todas | — |
| TC-AREA-11 | Instalar cada pack → matriz `origin MAV`, `connectorType` **NULL** (a área não é do conector), `active false`, `publishedVersion 1`, vínculos = nº de regras com `Rules.connectorType='AUDITLOG'` em todas, `sortOrder` = ordem do arquivo (agregação primeiro), `baselineProtected` conforme P8; reinstalar → `skipped:true` | M-AREA-9 (declarar `connectorType` no cabeçalho de um pack) → matriz tipada → FAIL; M-AREA-8 (install sem linha própria para a gêmea) → contagem de `Rules` do pack → FAIL |
| TC-AREA-12 | Gêmea gera 2 achados: `IDENTITY` e `COMPLIANCE` ativas, evento de autoatribuição → 2 `Findings` de `access-principal-grant-self` (`matrix` distintos, `rule` distintos), ambos `NEW`, mais 1 de `access-principal-grant` na matriz de `IDENTITY`, co-disparo declarado; 3 `CooldownStates` | herda TC-M24; M-AREA-8 (install sem linha própria para a gêmea, `if (rule.twinOf) { rulesCreated++; continue; }`) → o TC-AREA-11 acusa primeiro, e aqui cai a asserção de `rule` distintos |
| TC-AREA-13 | Regra nova de limiar detecta: `SECURITY` ativa, 100 `PrincipalAuthenticationFailure` do mesmo `principalRef` no mesmo instante (janela tumbling de 10 min) → `auth-client-auth-failed-burst` **e** `-severe` (1 achado cada); com 10 → só a primeira | — |
| TC-AREA-14 | Proteção: em regra da `COMPLIANCE`, `DELETE` → `rule_baseline_protected`; `PATCH enabled:false` → recusa; `PATCH MatrixRules enabled:false` → 200 (liveness do cliente) | — |
| TC-AREA-15 | Afinidade por entrada: numa fonte `CF_EVENTS`, a matriz de área é elegível (não tem afinidade própria) mas **nenhuma** das suas entradas `AUDITLOG` é compilada — `rules=0`, `skippedByType` = nº de regras; e a mesma matriz avalia tudo na fonte `AUDITLOG`. `connectivity-baseline` intacto (1 regra sem tipo, avaliada em todas as fontes) | M-AREA-9 → a área fecha para outros conectores → FAIL |
| TC-AREA-16 | Erro tipado: `content_pack_deprecated` em `errors.js`, nos 3 bundles e no contrato (`test-error-contract-sync`) | — |
| TC-AREA-17 | **Sync de pack de área por bump** (regra nova + gêmea): tenant com `btp-auditlog-identity` e `btp-auditlog-compliance` 1.0.0 instalados; catálogo temporário (`_setPacksDir`) com 1.0.1 acrescentando em `identity` uma regra `connectorType: 'AUDITLOG'` (cabeçalho **sem** tipo) e em `compliance` a gêmea dela → `syncInstalledPacks` → `Rules` nova com `connectorType='AUDITLOG'` e `pack_packId` correto em cada pack (2 linhas), vínculo na posição editorial, matrizes republicadas com a entrada carregando o tipo; 2ª passada `updated=0`, `republished=0` | — (cobre o caminho que TC-AFN-14 provou para o corpus, agora sem cabeçalho tipado) |
| TC-AREA-18 | **Texto por pack**, em `test-error-locale.js`, no fim da suíte: `btp-auditlog-security` instalado e uma linha de `Rules` da `btp-audit-baseline` semeada direto no `db` (`origin PACK`, `ruleKey trust-config-changed`, texto en da baseline) → `GET Rules` filtrado por essa `ruleKey` em `pt-BR` devolve o texto pt de **cada** pack na sua linha; sob `$select=name,description` o swap acontece e `pack_packId` não vaza. O exemplo é `trust-config-changed` porque a baseline ordena **antes** da security por `packId`: com índice por `ruleKey` nua, a security sobrescreve a baseline e a linha da baseline fica em inglês. Com `user-created` o caso não discriminaria, porque a identity ordena depois da baseline e o nome das duas é igual | M-AREA-11 (índice e leitura por `ruleKey` nua) → linha da baseline sem tradução → FAIL |

Suítes existentes a alinhar:

- `test-pack-sync.js`: a metade APLICAÇÃO (`CATALOG`, TC-M13..M15) chama `packs._setPacksDir(path.join(ROOT, 'test/fixtures/packs'))` no boot e `packs.byId('harness-baseline')` (§3.8); o caso "baseline foi bumpado" (`:285-300`) passa a exigir `version '2.0.0'` e `deprecated.replacedBy` = as 4 áreas.
- `test-pack-corpus.js`: `PACK_ID = 'btp-auditlog-security'` para a cadeia de instalação e detecção (TC-PORT-4/5/9/13/17/18/6): a fixture `seedRajada` dispara `auth-client-auth-failed-burst`, que vive em SECURITY; contagens 32 → nº de regras do pack e agregações 4 → as do bloco de abertura; TC-PORT-5 `:302` → `m.connectorType === null`; TC-PORT-13/17/18 usam regras de SECURITY com a mesma propriedade (`auth-idp-create`; `auth-client-auth-failed-burst` — árvore com `aggregate`; `conn-dest-create`); TC-PORT-1 passa a exigir `deprecated` e `2.0.0` no corpus; TC-PORT-2/3/7/8 continuam lendo o JSON do corpus pelo catálogo; TC-PORT-10 e TC-PORT-16 são **removidos** (o 409 é TC-AREA-5; o portão sobre os 4 packs é TC-AREA-8); TC-PORT-11/11b/12(a) são **substituídos** por TC-AREA-15 (a matriz de área não tem afinidade — o filtro de matriz continua provado por TC-AFN-6); TC-PORT-12(b) usa `connectivity-baseline` (única regra sem tipo do catálogo: evento `source.silent` numa fonte `IAS_CHANGELOG` → ≥1 achado).
- `test-rule-motor.js`: a cadeia TC-F2-4 (`:299-347`) → TC-F2-4b (`:349-365`) → TC-M11 (`:699-736`) → TC-M12/16 (`:738-852`) → TC-B7 (`:922-984`) instala e consome UM pack e exige `baselineProtected: true` na regra (`:308,:334-335,:343`) e na matriz (`:708,:813`): o pack é `btp-auditlog-compliance` (o único protegido, P8); contagens 6 → nº de regras; TC-F2-4b acrescenta `assert.ok(!list.some((p) => ['btp-audit-baseline','btp-auditlog-corpus'].includes(p.packId)))`; TC-M11 semeia `source.silent` (casa `audit-source-silent`, cooldown 0) no lugar de `authentication.failed`; TC-B7 força `ContentPacks.version` para `'0.9.0'` (`:937,:975`) — a área nasce `1.0.0` e versão igual ao catálogo pula o sync.
- `test-rule-affinity.js`: TC-AFN-9 (`:488-511`), TC-AFN-11 (`:538-550`) e TC-AFN-14 (`:552-590`) instalam `btp-auditlog-identity` (contém `access-group-create`); contagens 32 → 13; versão forçada `'0.9.0'` (`:562`); as asserções `connectorType === 'AUDITLOG'` permanecem — o tipo é declarado por regra e o sync converge por regra.
- `test-error-locale.js:167`: `const PACK = 'btp-auditlog-identity'` (TC-I18N-7a/7b/8/9/9b seguem intactos: `rules[0]` é `mass-role-revoke`; `daPack.length >= 6` vale com 13; a única matriz `origin MAV` de `:253/:257` é a da área). TC-AREA-18 entra no fim do arquivo, depois de TC-I18N-11, para não mudar a matriz `origin MAV` que TC-I18N-9b encontra.
- Intactos: `test-watchdog.js` TC-WDG-10 (itera `packs.catalog()`, que devolve os 7 arquivos), `test-normalize.js` PACK×TABELA (puro sobre a baseline v1), `test-rule-dsl.js` TC-DSL-11.
- Shell: bloco `ctx-onboarding` de `mav-context-engine-shell/tools/test-verbos-runtime.js` ganha `TC-ONB-1` (§9.8).

Baseline de suíte: `npm test` → 66 suítes / 65 pass / 0 fail / 1 skip (2026-09-10, fecho da afinidade por regra; o skip é `test-ai-e2e` sem `AICORE_KEY`) — re-medido na ETAPA 0 antes de qualquer edição.

### 5.2 Cadeia de observação — DEV us10-001 (runtime obrigatório; **ativar antes de semear**, P9)

Elos 2–6 são medidos por `scripts/probe-areas-runtime.js` (asserções nomeadas `E2a…E6`), executado no droplet do `mav-ctx-srv` pela receita do cabeçalho de `scripts/probe-afinidade-runtime.js` (`cf ssh` por stdin, `CDS_ENV=production`, modelo linkado antes do `connect`, tudo em `cds.tx({ tenant })`, limpeza mesmo em falha; contrato `OK —`/`FALHA —` + exit code). O modo `--gates` da mesma sonda roda **antes** da ETAPA 4, no droplet atual, sem deploy.

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 0 | Portões (pré-deploy) | `probe-areas-runtime.js --gates` → contagem em JS dos `Events` das fontes `AUDITLOG` dos últimos 30 dias por: `category=audit.data-access`, `audit.data-modification`, `eventType=service-binding.created/deleted`, `objectEntity` com prefixo `RootSubscription : {`; para cada um >0, o registro cru mais recente (`RawStaging.raw`) impresso para a fixture | =0 em service binding → criar e apagar uma service key numa instância existente do DEV e medir de novo; =0 nas demais, ou ainda =0 → a linha sai do pack (P5) e vai para §4.1.5 |
| 1 | Deploy com o CSN novo e catálogo consistente | `cf ssh mav-ctx-srv -c "grep -c COMPLIANCE /home/vcap/app/srv/csn.json"` ≥1; `cf logs mav-ctx-srv --recent` **e** `cf logs mav-ctx-worker --recent` sem `content pack inválido` nem `falha no boot` (os dois chamam `packs.catalog()`) | boot falha nomeando pack/regra → conteúdo errado no repositório |
| 2 | Retirada automática | para cada pack antigo instalado: `E2a` `ContentPacks` com `version='2.0.0'` e `lastSyncOutcome` começando por `descontinuado`; `E2b` `COUNT(Rules WHERE pack IN (antigos) AND enabled=true)` = 0; `E2c` última `MatrixVersions` da matriz com `snapshotRules='[]'`; `E2d` `RuleMatrices.active` = valor lido pela sonda `--before` antes do deploy | `pack-sync` não entrou no diff → bump de versão ausente; `active` mudou → §4.4 tocou o que não devia |
| 3 | Catálogo servido | `GET /main/listContentPacks()` → 5 entradas, nenhuma descontinuada; `POST installContentPack {btp-audit-baseline}` → **409** `content_pack_deprecated` | — |
| 4 | Instalação das 4 | `E4a`: as 4 `RuleMatrices` ligadas aos packs de área, `origin='MAV' AND active=false AND publishedVersion=1`, com `connectorType` **NULL** nas 4; `E4b`: `MatrixRules` por matriz = nº de regras de cada pack; `E4c`: `Rules` dos 4 packs de área nomeados (`btp-auditlog-identity`, `-security`, `-compliance` e `-platform`) = 13+17+7+8 = 45, todas `connectorType='AUDITLOG'`; `E4d`: as da `COMPLIANCE` com `baselineProtected=true` | — |
| 5 | Gêmea = 2 públicos | `setMatrixActive(true)` em IDENTITY e COMPLIANCE (trilha `activeChangedBy`) → semear 1 `xs_rolecollection2user CREATE` com `onBehalfOf == user_id` **depois** → `E5`: 2 `Findings` `NEW` de `access-principal-grant-self` com `matrix_ID` distintos, mais 1 de `access-principal-grant` na matriz de acessos; `CooldownStates` → 3 | 1 achado de autoatribuição só → afinidade/cooldown; 0 → semeou antes de ativar |
| 6 | Limiar novo | SECURITY ativa → semear 100 falhas do mesmo `sb-…` no mesmo instante (janela tumbling de 10 min, ADR-0035) → `E6`: 2 achados de agregação (`burst` + `severe`), livro de contribuições com 100 por regra | — |
| 7 | Assistente — 2ª visita (fecha a `DT-CTX-ONBOARDING-SEGUNDA-VISITA-01`) | no Work Zone, numa mesma carga da página, aba Rede com filtro `Sources\|JobRuns`: passo 1 lista a destination já conectada com o selo de "já conectada" e continua **sem** `POST Sources`; passo 2 lista 5 packs, a área já instalada pré-selecionada com o selo `installed`; escolher **outra** área → o botão troca o rótulo de continuar para instalar → passo 3 configura a matriz **dessa** área (resposta do install com `skipped:false`) → passo 5 ativa **essa** matriz e o polling emite `GET …/JobRuns?$top=1&…` a cada 5 s (captura de tela) | passo 2 avança para a matriz da área antiga → `onPackSelect` não descartou a matriz (§9) ou `dist/` não reconstruído; lista com 7 → `listContentPacks` não filtra |
| 8 | Digest por matriz | e-mail real por matriz ativa com `deliveryId` verdadeiro (digest por matriz — ADR-0026) | — |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Testes amarrados aos packs antigos (5 suítes a alinhar + 3 puras intactas, §1.1) quebram em bloco | falso vermelho em massa | lista nominal na §5.1; harness de sync sobre fixture própria (§3.8); os puros continuam válidos porque o arquivo mantém `rules` (§3.3) |
| R2 | Literal de `contains`/`regex` sobre `attributes`/`secData` errado → regra muda (lição 2 da M5) | alarme instalado que nunca toca | TC-AREA-8 por regra, com literais fixados pelo teste onde há caso que discrimina (as folhas de `int-security-material-change` ficam com a identidade do corpus, TC-AREA-2); M-AREA-7 |
| R3 | Linhas de portão sem registro real no DEV (LGPD, service binding, SaaS) | até 6 regras sem evidência | portão P5 medido pela sonda **antes** de redigir os packs: saem do pack e vão para §4.1.5 com o comando — nunca "validar depois" |
| R4 | Janela sem detecção entre a passada do sync pós-deploy e a ativação das áreas | tenant sem vigilância | só o DEV está instalado (P9); procedimento em 2 deploys no runbook (§4.7) |
| R5 | Gêmea dobra achados e e-mails | volume | é a decisão do operador de 2026-08-09 ("enviar repetido"); teto de 5 gêmeas, todas CRITICAL/HIGH |
| R6 | Assistente lista 5 packs em seleção única — cliente repete o fluxo por área | UX | aceito e documentado (decisão ADIADA, §3.1); o app de matrizes já ativa/configura qualquer matriz |
| R7 | `PackArea` novo não chega ao CSN do `srv` e do worker | `TC-WDG-10` verde local e o enum do droplet sem o valor | `grep -c COMPLIANCE gen/srv/srv/csn.json` no build e no droplet (elo 1); o valor não gera DDL, então o `resources.tgz` não é onde procurar |
| R8 | `catalog()` recusando conteúdo divergente derruba o boot dos dois processos | serviço fora | é o comportamento desejado (conteúdo errado no repo nunca chega a tenant); TC-AREA-3/4 pegam antes do deploy, e o cache nunca guarda catálogo reprovado |
| R9 | Corpus × catálogo divergem em alguma re-alojada (lição 3 da M5) | conteúdo defasado | ETAPA 0 (§3.6) diffa e resolve pelo payload real |
| R10 | Sobreposição acidental entre áreas (duas regras diferentes casando o mesmo evento) | 2 públicos avisados sem decisão | TC-AREA-6 com lista literal de co-disparos por construção |
| R11 | O sync desativa regras `baselineProtected` da baseline por `db` — e o guard do service não vê | nenhum (é o desejado) | registrado para não ser "corrigido" como bug |
| R12 | `ruleKey` repetida entre packs (re-alojada × corpus, gêmea × casa, nova × baseline) faz o índice i18n servir o texto do pack errado | tela em inglês, ou com o texto da baseline, para regra de área | índice e discriminador por `(pack, ruleKey)` (§4.2/§4.3); TC-AREA-18 + M-AREA-11 |

---

## 7. Checklist

- [ ] `ls srv/packs/ | grep -cE "btp-auditlog-(identity|security|compliance|platform)\.v1\.json"` → **4** · `grep -c '"ruleKey"'` em cada um = contagem congelada em TC-AREA-1 · `grep -c '"twinOf"' srv/packs/btp-auditlog-compliance.v1.json` → 5 · `grep -c '"twinOf"'` nos outros 3 → 0
- [ ] `grep -n '"deprecated"' srv/packs/btp-audit-baseline.v1.json srv/packs/btp-auditlog-corpus.v1.json` → 2 · `grep -n '"version": "2.0.0"'` nos 2 → 2
- [ ] `grep -n "COMPLIANCE" db/schema.cds` → 1 (dentro de `PackArea`) · após `npm run build`: `grep -c COMPLIANCE gen/srv/srv/csn.json` → ≥1
- [ ] Guarda **e** call site (preenchidos na execução com o `grep -n` de cada lado): `deprecated` — `content-packs.js:<linha>` (assertValid) **e** `service.js:<linha>` (install 409) **e** `service.js:<linha>` (list filter) **e** `pack-sync.js:<linha>` (sem criar matriz) **e** `pack-sync.js:<linha>` (bloco de composição guardado) **e** TC-AREA-4/5/7/7b; gêmeas — `content-packs.js:<linha>` (`assertCatalogConsistent`) chamado em `catalog()` antes de memoizar **e** `srv/server.js:<linha>` **e** `srv/worker/index.js:<linha>` **e** TC-AREA-3
- [ ] `grep -c "content_pack_deprecated" srv/lib/errors.js` → **2** (mapa `MESSAGES` + fábrica); `grep -c` em `_i18n/messages.properties`, `_i18n/messages_pt.properties`, `_i18n/messages_en.properties`, `docs/api/00_Contrato_de_Erro.md` → **1** em cada; `node test/lib/test-error-contract-sync.js` → 0 FAIL
- [ ] `grep -c '"connectorType"' srv/packs/btp-auditlog-<área>.v1.json` = nº de regras do pack (uma por regra, **nenhuma** no cabeçalho) · `grep -n '"connectorType"' srv/packs/btp-auditlog-*.v1.json | grep -v AUDITLOG` → 0
- [ ] `grep -n "packs.catalog()" srv/server.js` → 1 · `grep -n "content-packs').catalog()" srv/worker/index.js` → 1 · `grep -n "^function _setPacksDir" srv/lib/content-packs.js` → 1 · `grep -n "rule:\${" srv/lib/content-packs.js` → 1 · `grep -n "'origin', 'ruleKey', 'pack_packId'\|f === 'pack_packId'\|rule:\${linha.pack_packId}" srv/service.js` → 3 hits: `I18N_DISCRIMINADOR`, `before READ` e `after READ` (`pack_packId` sozinho já aparece em outros pontos do arquivo e não discrimina)
- [ ] `node -e "require('./srv/lib/content-packs').catalog()"` → carrega (gêmeas em paridade) · `grep -rn "require.*sentinel" srv/ test/` → **0**
- [ ] Fixture: `node -e "const {casos}=require('./test/fixtures/auditlog-payloads-referencia.json');const pos=new Set(casos.filter(c=>c.casa).map(c=>c.ruleKey));const keys=['identity','security','compliance','platform'].flatMap(a=>require('./srv/packs/btp-auditlog-'+a+'.v1.json').rules.map(r=>r.ruleKey));const falta=[...new Set(keys)].filter(k=>!pos.has(k));console.log(falta.length?'FALTA '+falta.join(','):'OK '+new Set(keys).size)"` → `OK <n>`
- [ ] `ls test/fixtures/packs/harness-baseline.v1.json` → existe · `ls scripts/probe-areas-runtime.js docs/operations/runbooks/RUNBOOK_DESCONTINUACAO_DE_PACK.md` → existem
- [ ] `npm test` → 0 FAIL; mutações M-AREA-1..12 discriminam nominalmente, com revert conferido por hash (`sha256sum` antes/depois) · `npm run lint` → 0 errors · `npm run lint:docs` → exit 0 · `npm run gen:index` incluído
- [ ] Shell: `grep -c 'sNovo !== m.getProperty("/selectedPackId")' mav-context-engine-shell/apps/ctx-onboarding/webapp/controller/Wizard.controller.js` → 1 (`setProperty("/matrix", null)` já existe em `_resolveMatrix` e não discrimina); `grep -c "TC-ONB-" mav-context-engine-shell/tools/test-verbos-runtime.js` → ≥2; `dist/` do `ctx-onboarding` reconstruído (§9.8)
- [ ] Cadeia §5.2 elos 0–8 com outputs reais colados na nota de fecho

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Derivação por script: catálogo (49 `AUDITLOG.md`) × tabela de tradução × corpus → diff das 32 + inventário nominal com destino (8 entram); sonda `--gates` no DEV atual → decisão das 6 linhas de portão (§3.5/§3.6/§5.2 elo 0) | leitura + scratchpad + `scripts/probe-areas-runtime.js` (modo `--gates`) |
| 1 | `PackArea.COMPLIANCE`; `content_pack_deprecated` (errors + bundles + contrato); `packs.catalog()` no boot do srv e do worker | `db/schema.cds`, `srv/lib/errors.js`, `_i18n/`, `docs/api/00_Contrato_de_Erro.md`, `srv/server.js`, `srv/worker/index.js` |
| 2 | `content-packs.js`: `deprecated`/`twinOf` em `assertValid`, curto-circuito do `syncPlan`, `assertCatalogConsistent` em `catalog()` antes de memoizar, índice i18n por pack, `_setPacksDir` (§4.2) | `srv/lib/content-packs.js` |
| 3 | `service.js`: install 409 + list filtrado + discriminador i18n por pack; `pack-sync.js`: sem matriz para descontinuado, bloco de composição guardado, prefixo no `outcome` (§4.3/§4.4) | `srv/service.js`, `srv/lib/pack-sync.js` |
| 4 | Fixture: 1 positivo por regra + negativos (inclui os 5 que faltam às re-alojadas e os registros dos portões abertos); pack de fixture do harness | `test/fixtures/auditlog-payloads-referencia.json`, `test/fixtures/packs/harness-baseline.v1.json` |
| 5 | Redigir os 4 packs (§4.1, só com as linhas cujo portão abriu) e descontinuar os 2 antigos (§4.5) | `srv/packs/` |
| 6 | TC-AREA-1..18 + mutações M-AREA-1..12; alinhar as 5 suítes existentes (§5.1) | `test/lib/test-pack-areas.js`, `test/lib/test-pack-sync.js`, `test/lib/test-pack-corpus.js`, `test/integration/test-rule-motor.js`, `test/integration/test-rule-affinity.js`, `test/integration/test-error-locale.js` |
| 7 | Assistente: `onPackSelect` descarta a matriz resolvida ao trocar de pack + TC-ONB-1/2 + rebuild do `dist/` (§9) | `mav-context-engine-shell/apps/ctx-onboarding/`, `mav-context-engine-shell/tools/test-verbos-runtime.js` |
| 8 | Docs de API + coleções + features + runbook (2 deploys) + ROTEIRO (M6); `gen:index` (§4.7) | `docs/` |
| 9 | Suítes, lints, `mbt build` com o CSN do `srv` conferido; deploy DEV (backend e shell); cadeia §5.2 elos 1–8 (sonda + roteiro de tela) | — |
| 10 | Revisão adversarial da entrega (REVIEW_GUIDE §4, gatilho 2 — CRÍTICO: toca `pack-sync`, `Rules.enabled` e a composição de matriz): lentes independentes sobre a entrega verde — conteúdo × payload, descontinuação/sync, gêmeas/paridade, testes inertes (`await` em todo `check`, mutações revertidas por hash), prosa que afirma mais que o código; achados confirmados corrigidos na própria entrega | código + testes + este par |
| 11 | Sync de registries de DT (fecha `DT-CTX-ONBOARDING-SEGUNDA-VISITA-01` pelo elo 7; abre DT nominal por linha de portão fechada, se houver) + nota de fecho + arquivamento do par | registries + este par |

Estimativa: código ~150 linhas (lib ~70, service ~25, sync ~15, boot ~6, costura ~10, shell ~10) + erro/i18n ~10 + testes (~350 novas em `test-pack-areas.js` + TC-ONB, ~120 alteradas nas 5 suítes) + sonda ~250 + conteúdo (~2.100 linhas de JSON, sendo ~1.300 movidas do corpus) + fixture (+~30 casos). **Um PLAN, não quatro** (guia §6): os 4 packs tocam a mesma região (`srv/packs`, `content-packs.js`, a mesma fixture e a mesma bateria) e o mesmo eixo de risco (regra muda / sobreposição); um PLAN por área entregaria ~10 regras de JSON cada com a bateria inteira repetida 4× — o sinal de sobre-decomposição do §6.2. Decomposição rejeitada: *foundation (descontinuação) + 4 de conteúdo* — a descontinuação só faz sentido com as 4 áreas prontas para substituir, então nenhum dos 5 é entregável sozinho.

---

## 9. Frontend — app UI5 (mudança única no assistente de onboarding)

### 9.1 Posicionamento

| Campo | Valor |
|---|---|
| **Shell** | `mav-context-engine-shell` — app existente `apps/ctx-onboarding` (Work Zone do cliente + standalone) |
| **Justificativa** | numa 2ª visita com uma área instalada, o passo 2 chega com `/matrix` resolvida pela retomada (`_restoreInstalledContent`, `Wizard.controller.js:811-836`) e `_ensureInstall` devolve essa matriz sem instalar (`:951`); escolher outra área precisa descartar a matriz resolvida, senão a 2ª área nunca é instalada pela tela |
| **Serviços consumidos** | `MainService`: `listContentPacks`, `installContentPack`, `RuleMatrices`, `MatrixNotificationTargets`, `setMatrixActive` — todos já consumidos pelo app; nenhum novo |
| **Roles** | as do app (inalteradas) |
| **App de referência** | o próprio `ctx-onboarding` |

### 9.2 Escopo do app

Faz: em `onPackSelect` (`:923-929`), quando o pack escolhido é diferente do que está em `/selectedPackId`, zera `/matrix`, `/installDone`, `/installText` e `/matrixMissing` antes de gravar o novo `/selectedPackId` e recomputar — o passo seguinte volta a passar por `_ensureInstall` → `installContentPack` → `_resolveMatrix`. O rótulo do botão acompanha: com matriz resolvida ele diz continuar, sem ela diz instalar (`_continueLabel`, `:322-327`). Escolher de novo o mesmo pack mantém a matriz resolvida. **Fora de escopo:** instalar todas as áreas numa execução (decisão ADIADA, §3.1); rótulo por área na lista — fica para a frente de UI que reorganizar o passo 2.

### 9.3 Integração com backend

| Recurso | Tipo | Uso |
|---|---|---|
| `listContentPacks` | Function | inalterado (5 packs, sem descontinuados; `installed` só para packs listados) |
| `installContentPack` | Action | inalterado; 409 `content_pack_deprecated` só ocorre por chamada direta (o assistente nunca vê o descontinuado) — tratado pelo `handleApiError` genérico |

### 9.4 UX

```
Passo 2 — Conteúdo (2ª visita, área 1 instalada)
┌──────────────────────────────────────────────┐
│ (•) BTP Audit Log — Gestão de acessos  [instalado] │  ← pré-selecionada pela retomada
│ ( ) … — Segurança da informação              │  ← escolher aqui descarta a matriz da linha acima
│ ( ) … — Auditoria e conformidade             │     e "Continuar" instala ESTA área
│ ( ) … — Operação de plataforma               │
│ ( ) Conectividade — silêncio                 │
└──────────────────────────────────────────────┘
```

Sem diálogo novo; sem chave i18n nova; sem dados → estados existentes.

### 9.5 Fluxo inicial do usuário

Inalterado até o passo 2. No passo 2: a retomada pré-seleciona a única área instalada; trocar a seleção descarta a matriz e "Continuar" instala a área escolhida; passos 3–5 configuram **essa** matriz.

### 9.6 Regras de negócio e permissões por role

Inalteradas.

### 9.7 Arquivos e integração no shell

Modificar: `webapp/controller/Wizard.controller.js` (`onPackSelect`); `tools/test-verbos-runtime.js` (bloco `ctx-onboarding`, `montarWizard`). Sem manifest/rota/tile/i18n novos (os bundles do app são `i18n.properties` pt-BR e `i18n_en.properties`; paridade cobrada por `tools/check-i18n.js`). **Pipeline:** os apps são servidos de `dist/` — rebuild obrigatório (`npm run build` do app: `ui5 build --config ui5-deploy.yaml --clean-dest --dest dist`).

### 9.8 Verificação do frontend

- [ ] técnico: `grep -c 'sNovo !== m.getProperty("/selectedPackId")' webapp/controller/Wizard.controller.js` → 1; `node tools/check-view-integrity.js` e `node tools/check-i18n.js` → exit 0
- [ ] runtime: `tools/test-verbos-runtime.js` ganha, no bloco `ctx-onboarding` (módulo real pelo loader AMD, dublê estrito, `await caso(...)`), `TC-ONB-1` (modelo com `/matrix` resolvida e `/selectedPackId = 'A'`; `onPackSelect` com item do pack `B` → `/matrix` null, `/installDone` false, `/selectedPackId = 'B'`, rótulo do botão de instalar) e `TC-ONB-2` (controle: selecionar `A` de novo mantém `/matrix`); mutação M-UI-ONB-1 (remover o descarte) → TC-ONB-1 exit 1, revert por hash
- [ ] integração: `dist/` do `ctx-onboarding` reconstruído e deployado; `listContentPacks` no navegador devolve 5
- [ ] funcional: elo 7 da §5.2 (2ª visita; 2ª área instalada; passo 5 ativa a matriz certa; polling `JobRuns` a cada 5 s)

---

## Nota de fecho (2026-09-11; fechado em 2026-10-06)

> ✅ **EXECUTADO E VALIDADO EM RUNTIME.** O que faltava em 2026-09-11 era a sessão de tela (`DT-VALIDATION-RUNTIME-PENDING-14`): ela fechou em 2026-09-19 com a observação do operador — o assistente reconheceu a fonte existente sem recriá-la, ativou duas áreas, e a matriz `BTP Audit Log — Audit and compliance` entregou digest `SENT` com `deliveryId` às 21:37 (RESOLVIDA §56, linhas 7 e 8; a `DT-CTX-ONBOARDING-SEGUNDA-VISITA-01` fechou no mesmo ato). O status deste PLAN ficou defasado até 2026-10-06, quando o operador deu o par por concluído e ele foi arquivado. As seis `DT-CTX-PACK-REGRA-SEM-EVIDENCIA-*` continuam abertas na CONSOLIDADA §25 como dívidas de conteúdo, com gatilho próprio — não bloqueiam o arquivamento.

**Entregue.** O conteúdo de Audit Log passou a ser organizado por área: `btp-auditlog-identity` (13 regras), `btp-auditlog-security` (17), `btp-auditlog-compliance` (7, protegido, com as 5 gêmeas declaradas) e `btp-auditlog-platform` (8) — 45 regras, 40 `ruleKey` distintos, todas declarando `connectorType: AUDITLOG`, e cada matriz de área nascendo sem afinidade própria. `btp-audit-baseline` e `btp-auditlog-corpus` ficaram descontinuados em `2.0.0` com `replacedBy` para as 4 áreas: somem da lista, o install responde 409 `content_pack_deprecated` e, no tenant instalado, o `pack-sync` desativa as regras, remove os vínculos da matriz gerenciada e a republica vazia sem tocar o `active`.

**Portões.** Das linhas candidatas, 6 ficaram fora por falta de registro real, decididas pela sonda `--gates` antes de qualquer redação: `service-binding-created`, `service-binding-deleted`, `plat-saas-subscription-created`, `plat-saas-unsubscribed`, `personal-data-read-burst` e `personal-data-modified`. Cada uma virou `DT-CTX-PACK-REGRA-SEM-EVIDENCIA-<ruleKey>` (CONSOLIDADA §25) com o comando que a reabre. A `service-binding-emitted` da baseline é a única regra antiga sem casa nas áreas.

**Suíte.** `npm test` fecha em 67 suítes (66 pass, 0 fail, 1 skip — `test-ai-e2e`, opt-in). A bateria é TC-AREA-1 a TC-AREA-19, mais TC-AREA-18 no `test-error-locale` e TC-F5-6c no `test-pack-sync`; 12 mutações M-AREA provam os casos, cada uma revertida com `sha256` conferido.

**Runtime no DEV.** Elo 1: `COMPLIANCE` no CSN do droplet e logs do `srv` e do worker sem erro de catálogo. Elo 2: E2a–E2d — os dois packs antigos em `2.0.0`, 0 de 38 regras habilitadas, matrizes republicadas vazias e `active` intacto. Elo 3, pelo `MainService` servido no droplet com usuário nomeado com papel Admin: 5 packs listados, nenhum descontinuado, 409 nos dois e nada criado. Elo 4: `installContentPack` ×4 (13/17/7/8) com as matrizes inativas em v1 e sem afinidade. Elos 5 e 6: a gêmea de autoatribuição gerou achado nas duas matrizes, mais o co-disparo em acessos (3 `CooldownStates`), e o limiar novo gerou os 2 achados com 200 contribuições; limpeza conferida por releitura. Na re-execução depois da ETAPA 10, a E4a acusou a matriz de segurança **ativa**: a trilha registra `admin@test.com`, ativação em tela pelo cliente — estado legítimo que a asserção não distingue do recém-instalado (F100).

**O que a execução ensinou.**
1. Fora do mocha, exceção no `bootstrap` não derruba a suíte `cds.test`: o processo sai 0 sem caso. A guarda que vale é `process.on('exit')` por fase; o mecanismo geral ficou com o achado A3 da revisão de módulos de maior risco.
2. Portão de payload só vale com negativo: mutações de literal escapavam do TC-AREA-8 porque a fixture só tinha positivos. Entraram 9 casos (1 positivo de grafia e 8 negativos de uma diferença).
3. Paridade de gêmea precisa comparar a condição nos **dois** modos da ADR-0033; comparar só `definition` deixava passar gêmea v1 discreta divergente.
4. `name` e `description` não são dimensão de sync: corrigir texto no catálogo não muda o texto já instalado no tenant (`DT-CTX-PACK-TEXTO-INSTALADO-DEFASADO-01`).
5. Token `client_credentials` não recebe papel Admin: elo de API que exija Admin sai pelo serviço servido no droplet, e a camada HTTP fica para a sessão de tela.

**Sucessor.** Frente de vocabulário para o derivado `roleCollectionName` (as 3 regras PRIV_RC da §4.1.5) e para o refinamento por objeto das duas regras de dado pessoal, se o operador as confirmar como dívida e não como roadmap.

**Por que o par continua em `docs/work/`.** O DoD tem três portas: checklist verde, suíte verde e runtime executado. A terceira só fecha com a `DT-VALIDATION-RUNTIME-PENDING-14` — 2ª visita do assistente em tela, o 409 por HTTP com JWT de usuário e o digest real por matriz —, que é ato do operador.
