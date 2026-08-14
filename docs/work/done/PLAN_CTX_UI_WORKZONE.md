# PLAN — F7: Shell UI (FE + freestyle) com Work Zone content provider e fallback standalone

**TL;DR:** Dar cara ao produto: repo shell novo `mav-context-engine-shell` (ADR-0002) com **2 apps Fiori Elements** (fontes e runs/execuções/extrações — OData V4 **sem draft**, mutação só pelas actions guardadas) e **4 freestyle** — os editores **`ctx-matrices` e `ctx-rules` harvestados de `admin_matrix`/`admin_rules` do `sentinel-shell`** (maduros: 1.680+2.766 linhas de controller; cópia adaptada, revisão do operador 2026-08-09) mais o wizard de onboarding com **primeira varredura imediata** (TC-CTX-21) e settings de notificação/template — servidos do HTML5 Application Repository atrás de um **approuter multitenant** (fallback standalone) e expostos como **content provider do SAP Build Work Zone** (ADR-0013), com launchpad em **2 blocos** (Configuração · Operações; Relatórios nasce com a frente Analyze). No backend: **`@requires`/`@restrict`** (matriz papel→operações que o `srv/service.cds:11` promete desde a F2), **projeção read-only de `Jobs`** (visibilidade operacional — análogo do `ops_classification`), hook de **primeiro SCAN imediato** e a function **`listSourceCandidates`** para o picker do wizard (ADR-0023).
**Status:** Executado *(autorizado pelo operador em 2026-08-10: "Pode prosseguir com a implementação", após aceite do ADR-0027 e provisionamento do SAP Build Work Zone standard na subaccount consumer; encerrado a pedido dele em 2026-08-11: "os ajustes de front-end do plan foram todos finalizados de acordo com o prompt, demais ajustes serão feitos em novo plan/prompt"; **par arquivado por decisão do operador em 2026-08-14** — a `DT-VALIDATION-RUNTIME-PENDING-02` foi fechada com o resíduo convertido nas DTs `DT-CTX-WZ-SERVING-01` (⏸️ represada — serving da federação aguarda resposta SAP; dossiê em [docs/operations/incidents/2026-08-14-workzone-federation.md](../../operations/incidents/2026-08-14-workzone-federation.md)) e `DT-CTX-CHECKDEST-RUNTIME-01` (⛔ ato do operador); o acesso oficial ao produto é o approuter customizado — fallback standalone do ADR-0013, validado de ponta a ponta)*

> ### ✅ EXECUTADO — arquivado em 2026-08-14; resíduo de runtime convertido em DTs
>
> **Entregue:** backend com autorização por papel em toda a superfície OData, projeção read-only `JobRuns`, hook de primeiro SCAN imediato, `listSourceCandidates`, `checkSourceDestination` (3 camadas) e o catálogo de tipos de sistema (ADR-0027) reestruturado nas 4 famílias que o operador definiu, bilíngue e em conformidade com o ADR-0029. Shell novo com approuter multitenant, 7 apps (o `ctx-launchpad` nasceu depois, quando o índice estático foi reprovado), federação preparada (CDM + 2 destinations) e URLs sem `index.html`. **25 suítes verdes**, lints dos dois repositórios em zero, invariantes de import cross-repo e de `orgUnit` em zero.
>
> **O que a execução ensinou, e que vale mais que o entregue:**
>
> 1. **A suíte prova a lógica, não o contrato do ambiente.** Cinco defeitos só apareceram em runtime (F14, F18, F19, F22, F24) e, na onda de qualidade, mais quatro (F25 a F28) — todos com a suíte verde. O caso extremo: `@assert.unique` sobre elemento é **inerte** no CAP, e o schema anunciava por dois meses uma proteção que o banco nunca teve.
> 2. **Guarda que não guarda é pior que guarda ausente.** Vale para a anotação inerte, para o `npm run lint` do shell que nunca pôde rodar (faltava `eslint.config.js`) e para o `check-deps` que não lia o `manifest.json` — os três davam verde sem olhar nada. Dois apps ficaram em tela branca por causa do terceiro.
> 3. **Trabalho paralelo produz divergência silenciosa.** Agentes isolados resolveram a mesma pergunta de dois jeitos (F32) e escreveram duas famílias de chave i18n para o mesmo texto. A revisão adversarial de 4 lentes + 2 juízes achou 34 brutos → 26 confirmados → 15 únicos, dois deles ALTA. É a quinta vez consecutiva que essa revisão paga por si.
>
> **Fecho (2026-08-14):** a `DT-VALIDATION-RUNTIME-PENDING-02` foi encerrada por decisão do operador — elos 1, 6 e idioma observados em 2026-08-11; o elo 7 exercido na campanha de 2026-08-12→14 até o serving do managed approuter (canal 7/7, tiles no launchpad do assinante), que ficou bloqueado do lado SAP e virou a `DT-CTX-WZ-SERVING-01` (represada); o elo 10 virou a `DT-CTX-CHECKDEST-RUNTIME-01`. Registro completo na [RESOLVIDA §5](DIVIDA_TECNICA_RESOLVIDA.md).
**Dependências:** F5+F6 executadas (contratos estáveis) · [ADR-0002](../../architecture/adr/ADR-0002-apps-ui5-em-shell-separado.md) (shell separado; contrato = API) · [ADR-0013](../../architecture/adr/ADR-0013-ui-hibrida-work-zone.md) (UI híbrida) · [ADR-0024](../../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md)/[ADR-0025](../../architecture/adr/ADR-0025-template-de-notificacao-gerenciado.md)/[ADR-0026](../../architecture/adr/ADR-0026-cadencia-de-digest-por-matriz.md) (matrizes/template/cadência — moldam as telas) · [ADR-0019](../../architecture/adr/archived/ADR-0019-fontes-via-btp-destinations.md)→[ADR-0023](../../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) (fonte = destination do assinante; sem CRUD de credencial) · [ADR-0027](../../architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md) (Sistemas + catálogo de tipos — pré-etapa desta frente) · harvest §1.5-⑧ do master (receita HTML5-module do `sentinel-shell`; **zero FE lá — o lado FE nasce do zero**) · **Pré-requisitos do OPERADOR:** entitlement HTML5 Application Repository no provider; subaccount de teste com **SAP Build Work Zone standard** assinado (só para a cadeia do content provider — o fallback standalone não depende)
**Escopo:** **Pré-etapa ADR-0027** (schema aditivo: `Systems` + `Sources.system` opcional + catálogo `system-types.v1.json`) | Repo shell NOVO (approuter + 6 apps + mta próprio; editores por harvest) | Service (annotations de autorização + projeção read-only `JobRuns` + 1 hook + 1 function + CRUD de `Systems`) | Docs (runbook de shell/rotas/federação + doc de API da function nova) | **Sem** painel do copiloto (invariante 11 — nasce em IA-F1 com o conteúdo)
**Arquivos afetados:**
- `../mav-context-engine-shell/**` — **REPO NOVO** (approuter, 6 apps, mta.yaml próprio, docs mínimos) — árvore completa em §9.7
- `db/schema.cds` — **ADR-0027**: entidade `Systems` + associação opcional `Sources.system` (aditivo; upgrade de frota barato)
- `srv/catalog/system-types.v1.json` — **NOVO**: catálogo de tipos de sistema (fontes recomendadas, `availability`, guias SAP, receita `MAV.*`)
- `srv/service.cds` — `@requires`/`@restrict` por entidade/action (o comentário AJUSTE em `srv/service.cds:11` é o marcador do ponto) + projeção **read-only** de `Jobs` (sem `payload`/`leaseUntil`/`lockedBy`)
- `srv/service.js` — hook `after CREATE Sources` (primeiro SCAN imediato) + handler de `listSourceCandidates`
- `srv/lib/destinations.js` — `listSourceCandidates` (listagem tenant-aware das destinations do assinante com `MAV.connectorType`)
- `test/lib/test-authz.js` — **NOVO**: papel→operação (Viewer 403 em mutação; Admin ok; TenantAdmin em settings)
- `test/integration/test-scan-pipeline.js` — casos do hook de primeiro SCAN (imediato/desabilitada/sem duplicata)
- `docs/api/05_Autorizacao_e_Onboarding.md` — **NOVO**: roles por operação + `listSourceCandidates` + fluxo do wizard; `docs/api/requests/onboarding.http` — **NOVO**
- `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` — §novo: deploy do shell, rota standalone por subscriber, federação Work Zone (atos do operador)

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Shell em repositório separado** (ADR-0002); contrato entre repos é **exclusivamente a API** + [contrato de erro](../../api/00_Contrato_de_Erro.md) | Nenhum import cruzado; annotations de UI vivem no **shell** (arquivos locais por app), não no CAP; deploy independente |
| P2 | **Work Zone content provider é a entrada principal; approuter standalone é fallback de primeira classe** (ADR-0013/P16) | Manifests com `semanticObject`/inbounds desde o esqueleto; mesmo artefato nas duas superfícies, sem fork; sem FLP caseiro (anti-catálogo §1.5) |
| P3 | **Matriz é a unidade de ativação** (ADR-0024); destinatários, template e cadência de digest **por matriz** (ADR-0024/0025/0026) | O app de matrizes é o centro operacional da UI; o wizard cria/ativa MATRIZ, não regra avulsa |
| P4 | **Fonte = BTP Destination na subaccount do ASSINANTE** (ADR-0023); o produto não tem tela/CRUD de conexão nem custodia credencial | A UI de fontes lê `Sources` (ponteiro + estado); o wizard **orienta** o cadastro no cockpit do cliente e lista o que já existe (`listSourceCandidates`) — nunca cria destination |
| P5 | **Progressividade** (diretriz do operador, master §9): campos técnicos ocultos por padrão, atrás de "modo avançado", cada um com ajuda `?` | Layout dos apps FE/wizard em dois níveis; defaults sugeridos funcionam sem toque |
| P6 | **UI nunca é barreira** (L10): quem barra é o backend | `@requires`/`@restrict` no MainService nesta frente; a UI só oculta/desabilita botões |
| P7 | **Primeira varredura imediata** (master P7): fecho do wizard → SCAN ≤ 60 s + resumo de amostra (TC-CTX-21) | Hook de backend na criação de fonte habilitada (o `recovery` de 10 min não atende — §3.2); resumo = polling de contagens no próprio wizard |
| P8 | **Recurso CF novo usa prefixo `mav-ctx-`** (AGENTS.md invariante 7b) | Recursos do shell: `mav-ctx-shell` (approuter), `mav-ctx-html5-host`; XSUAA/destination **reusados** do backend por `existing-service` |
| P9 | **Nada sem consumidor entra ativo** (AGENTS.md invariante 11) | Painel do copiloto NÃO nasce aqui (nem esqueleto); IA-F1 o cria com conteúdo. Bloco "Relatórios/Dashboards" do launchpad idem — nasce com a frente Analyze |
| P9b | **Visibilidade operacional de jobs é requisito** (revisão do operador, 2026-08-09; análogo maduro: `sentinel-shell/apps/ops_classification`, 1.260 L) | `Jobs` ganha projeção **READ-ONLY** no service (sem internos de fila) e a visão "Execuções" no `ctx-runs`; **mutação de job nunca é exposta** — retry é do recovery/backoff |
| P9c | **Editores complexos são freestyle por harvest** (revisão do operador, 2026-08-09): `admin_matrix`/`admin_rules` são maduros e o motor CTX foi desenhado "bem parecido" de propósito (ADR-0024) | `ctx-matrices`/`ctx-rules` = cópia adaptada (§4.5); FE fica onde é canônico (`ctx-sources`/`ctx-runs`); ADR-0013 intacto — "freestyle onde há UX própria" |
| P10 | **Sem QAS** (ADR-0020): porta 3 é o DEV com HANA real; premissa externa se mede antes de codar | Mecânica exata da federação Work Zone e da listagem de destinations = **probes bloqueadoras** da ETAPA 0 do PROMPT |
| P11 | **Sistema é âncora lógica OPCIONAL de fontes; catálogo de tipos é built-in** ([ADR-0027](../../architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md), decisão do operador 2026-08-10) | Pré-etapa de schema aditivo (`Systems` + `Sources.system` NULL-ável — retrocompat permanente); wizard vira **sistema-first**; catálogo com `availability` honesto (só `AUDITLOG` é clicável hoje; `planned` = roadmap informativo, nunca cria fonte); zero credencial, zero campo obrigatório. **Restrição da Revisão 9 ([ADR-0029](../../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md)):** o catálogo NÃO lista o tipo `CLOUD_CONNECTOR` nem a fonte `S4_PRIVATE`; `S4HANA` aponta apenas `S4_EVENTS` via Event Mesh (`planned` até a F4b), com o pré-requisito de event enablement na receita; SuccessFactors/Ariba ficam fora do catálogo |

### 0.1 Correção de premissa herdada

O master §9 e o ROTEIRO §4.8 descrevem a F7 **pré-matrizes**: wizard "fonte → destinatários → cadência → content pack" e "esqueleto do painel do copiloto". Dois pontos **não se verificam** mais:

1. **Destinatário/cadência de digest são POR MATRIZ** desde os ADR-0024/0026 (`grep -n "entity MatrixNotificationTargets" db/schema.cds` → 293; `grep -n "digestEveryMinutes" db/schema.cds` → em `RuleMatrices`). O fluxo do wizard é reconciliado: **fonte → content pack (instala a matriz gerenciada, inativa) → destinatários DA MATRIZ → cadências (scan da fonte + digest da matriz) → revisão → ativar matriz → primeira varredura**.
2. **"Esqueleto do copiloto" viola o invariante 11** (posterior e normativo, F2): app sem conteúdo é infraestrutura sem consumidor. Omissão deliberada; IA-F1 (`docs/work/PLAN_CTX_MASTER.md` §11.6) cria o app com o AiAssistService.

---

## 1. Contexto

### 1.1 Estado atual

- Backend F1–F6 completo: `MainService` em `@path: '/main'` (`srv/service.cds:13`) com 18 entidades expostas (`srv/service.cds:21–111`) e 15 actions/functions (`srv/service.cds:114–204`) — regras/versões, matrizes com ciclo completo (`publishMatrix`/`setMatrixActive`/`copyMatrix`/`rollbackMatrix`/`discardDraft`), packs, template de notificação (`uploadNotificationTemplate`/`setTemplateMode`), extração (`requestExtraction`/`getDownloadUrl`).
- **Zero autorização por papel**: `srv/service.cds:11` guarda o marcador `AJUSTE (F7/IA-F4): ao expor a UI, restringir com @requires/@restrict` — hoje qualquer token autenticado faz tudo. Os role templates `Viewer`/`Admin`/`TenantAdmin` existem desde a F1 (`xs-security.json`).
- **Zero UI**: `app/README.md` aponta para o ADR-0002; o repo `mav-context-engine-shell` **não existe** (`ls ../mav-context-engine-shell` falha).
- **Primeira varredura NÃO é imediata**: fonte recém-criada só ganha job SCAN pela política `recovery` (`srv/connectors/scan.js:252–267`), tick de ~10 min — TC-CTX-21 exige ≤ 60 s.
- O wizard não tem como listar as destinations do assinante: não existe endpoint de descoberta (`grep -n "listSourceCandidates" srv/` → 0).
- Receita de HTML5-module testada em produção disponível para harvest: `sentinel-shell/apps/*` (ui5.yaml + ui5-deploy.yaml + xs-app.json por app), `apps/shared/session-guard.js`, contrato i18n, `docs/new-app-guide.md` (harvest §1.5-⑧; **nenhum Fiori Elements lá**).

### 1.2 Problema

O produto funciona inteiro por API e `cf ssh`. Assinante não consegue ativar matriz, acompanhar achados, pedir extração ou baixar evidência sem operador técnico; o objetivo §1.3.4 do master ("apps no Work Zone do cliente") e o TC-CTX-21 não são observáveis; e a superfície OData está aberta a qualquer papel — expor UI sem fechar `@requires`/`@restrict` ampliaria o furo em vez de fechá-lo.

### 1.3 Objetivo (verificável)

- URL standalone do assinante (`https://<subdomain>-mav-ctx-shell.cfapps…`) abre com login IAS e lista os 6 apps; cada app carrega dados reais do tenant via `/odata/v4/main`.
- Wizard completo num tenant recém-assinado: fonte escolhida do picker → pack instalado → destinatários → ativação → **job SCAN `QUEUED` em ≤ 60 s** (SQL no container do tenant) → resumo de amostra no próprio wizard (contagens de eventos/achados).
- Subaccount de teste com Work Zone exibe os apps federados via content provider; navegação por intenção abre um app por `semanticObject-action`.
- Usuário só-`Viewer`: toda action de mutação responde **403 do backend** (e o botão correspondente está oculto na UI).
- `npm test` 0-fail nos dois repos; `grep -rn "sentinel/" ../mav-context-engine-shell/` → 0.

---

## 2. Modelo de dados

**Schema change ADITIVO (ADR-0027 — pré-etapa):** uma entidade nova + uma associação opcional; nenhuma entidade existente muda de chave (não é o caso do pitfall §4.12). Upgrade de frota medido em ~3 s/tenant nas frentes anteriores.

```cds
/** Âncora lógica de fontes (ADR-0027): agrupamento, filtro e identificador
 *  estável p/ IA. NUNCA guarda credencial (conexão = destination, ADR-0023);
 *  não é unidade de ativação (essa é a matriz — ADR-0024). */
entity Systems : cuid, managed {
  type        : String(30) not null;   // do catálogo (IAS, BTP_SUBACCOUNT, S4HANA, IAG…) ou OTHER
  name        : String(120) not null;  // "IAS Produção"
  description : String(500);
  sources     : Association to many Sources on sources.system = $self;
}
// Sources ganha (opcional — fonte sem sistema continua válida PARA SEMPRE):
//   system : Association to Systems;
```

O restante da frente consome o modelo existente; as demais novidades são annotations, 1 hook, 1 function, o catálogo e artefatos de frontend.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Sources` / `Rules` / `RuleVersions` | **Existentes** | `db/schema.cds:124` / `:152` / `:308` |
| `RuleMatrices` / `MatrixRules` / `MatrixVersions` / `MatrixSources` / `MatrixNotificationTargets` | **Existentes** | `db/schema.cds:192` / `:241` / `:259` / `:277` / `:293` |
| `ContentPacks` / `Events` / `Findings` / `Notifications` | **Existentes** | `db/schema.cds:323` / `:350` / `:412` / `:445` |
| `NotificationTemplates` / `NotificationSettings` | **Existentes** | `db/schema.cds:491` / `:508` |
| `Extractions` / `ObjectRegistry` / `ObjectAccessLog` | **Existentes** | `db/schema.cds:549` / `:584` / `:604` |
| `Jobs` | **Existente — ganha projeção READ-ONLY no service (este PLAN)**: expõe `kind/status/source/matrix/scheduledAt/attempts/maxAttempts/lastError/windowFrom/windowTo`; **exclui** `payload`/`leaseUntil`/`lockedBy`/`runtimeCapSeconds` (internos de fila) | `db/schema.cds:380` (P9b) |
| `@requires`/`@restrict` no MainService | **NOVO (este PLAN)** | `srv/service.cds` (marcador `:11`) |
| hook primeiro-SCAN | **NOVO (este PLAN)** | `srv/service.js` (`after CREATE Sources`) |
| `listSourceCandidates` | **NOVA (este PLAN)** | `srv/service.cds` + `srv/lib/destinations.js` |
| Repo `mav-context-engine-shell` | **NOVO (este PLAN)** | `../mav-context-engine-shell/` |
| `Systems` + `Sources.system` | **NOVOS (este PLAN — ADR-0027)**: `grep -c "entity Systems" db/schema.cds` → 0 hoje | `db/schema.cds` |
| `srv/catalog/system-types.v1.json` | **NOVO (este PLAN — ADR-0027)**; verificação estrutural `available`×registry no padrão PACK×TABELA | `srv/catalog/` |

---

## 3. Arquitetura — decisões

### 3.1 Decisão central: FE **sem draft** — leitura por OData, mutação **só** pelas actions guardadas

| Critério | **A — sem draft (escolhida)** | B — `@odata.draft.enabled` |
|---|---|---|
| Schema | Zero mudança | +1 tabela draft por entidade editável, por TENANT (upgrade de frota) |
| Guards | Preservados: toda mutação passa pelas actions/hooks que a F5/matrizes blindaram | Draft ativa PATCH direto — reabre a superfície que o reparo de matrizes fechou (PATCH em campo de sistema é DESCARTADO hoje) |
| UX | Dialogs custom por action (fragmentos) | Edit inline nativo do FE |
| Custo | Mais fragmentos custom nos object pages | Menos código de UI, muito mais superfície de risco |

**Opção B rejeitada:** draft exige schema change em frota multitenant e contorna os guards action-céntricos — exatamente o vetor que a revisão adversarial das matrizes fechou.
**Opção A escolhida:** a API já é deliberadamente action-céntrica (15 actions); a UI adere. Invariante que a protege: **nenhum app declara `@odata.draft` e nenhum PATCH de UI a entidade guardada** — checklist `grep -rn "draft" ../mav-context-engine-shell/apps/*/webapp/manifest.json` → 0.

**Por que a edição longa de matriz NÃO gera "spam de versões" (dúvida legítima do operador, respondida com mecanismo):** o ADR-0024 já entrega a sessão de edição no DOMÍNIO — toda alteração de conteúdo (regras, vínculos, atributos) grava na dimensão de **rascunho** da matriz, e o motor lê **exclusivamente o snapshot publicado** (provado em runtime: o defeito do `firstMatchWins` lido ao vivo foi achado e corrigido na onda de matrizes; desde então rascunho não alcança a classificação). O usuário edita quantas vezes quiser e publica **uma** vez → **uma** `MatrixVersions`; `discardDraft` abandona tudo sem versão nenhuma. `@odata.draft.enabled` criaria um *draft-do-draft*: duas camadas de rascunho, com a de baixo (a do domínio) sendo a única que o motor respeita. Snapshot e recuperação de versões ficam intactos por construção.

**Consequência na tecnologia dos apps (revisão do operador, 2026-08-09):** FE sem draft serve bem **lista/objeto canônicos** (`ctx-sources`, `ctx-runs`), mas não sustenta um **editor** com dezenas de interações custom (vincular/desvincular regras e fontes, ordenação, overrides) sem lutar contra o framework. Editores viram **freestyle harvestados** de `admin_matrix`/`admin_rules` (§4.5) — que já operam exatamente essa UX em produção, sobre um motor desenhado de propósito para ser parecido.

### 3.2 Tabela de corrida — primeiro SCAN da fonte recém-criada

| Caminho | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|
| `recovery` (existente, `srv/connectors/scan.js:252`) | tick ~600 s do worker | `enabled=true` **e** `!hasLiveScanJob` (`scan.js:228`) | job `QUEUED` `scheduledAt=now` |
| `scheduleNext` (existente, `scan.js:239`) | no fecho de cada SCAN | `!hasLiveScanJob` (excluindo o próprio job) | job `QUEUED` `scheduledAt=+cadência` |
| **hook `after CREATE Sources`** (novo) | ~0 s após o CREATE | `enabled=true` **e** `!hasLiveScanJob` (mesmo predicado) | job `QUEUED` `scheduledAt=now` |

Quem chega primeiro no caso comum: o **hook** (~0 s). O `recovery` permanece como rede para fonte criada com worker parado ou hook falho — mesmo predicado, mesmo estado gravado (`QUEUED`), **sem divergência**; `hasLiveScanJob` compartilhado impede duplicata em qualquer ordem de chegada. Janela em que o recovery ainda é alcançado: worker fora do ar no CREATE (até 10 min depois do restart).

### 3.3 Diagrama (ASCII)

```
 assinante                         PROVIDER (CF us10-001)
──────────────┐    ┌──────────────────────────────────────────────────────┐
 Work Zone do │    │  mav-context-engine-shell (repo NOVO)                │
 cliente      │◀───┤   content provider (CDM) ── HTML5 App Repo           │
 (federação)  │    │        ▲                    (mav-ctx-html5-host)     │
──────────────┘    │        │ mesmos apps                                 │
 sem Work Zone     │  ┌─────┴──────┐  /odata/v4/main   ┌───────────────┐  │
 https://<subdom>- │  │ approuter  │──────────────────▶│  mav-ctx-srv  │  │
 mav-ctx-shell.…──▶│  │ mav-ctx-   │  (token XSUAA do  │  @requires/   │  │
 (rota por         │  │ shell      │   mav-ctx-auth)   │  @restrict    │  │
 subscriber)       │  └────────────┘                   └───────────────┘  │
                   │  apps: ctx-matrices ctx-rules ctx-sources ctx-runs   │
                   │        ctx-onboarding (wizard) ctx-settings          │
                   └──────────────────────────────────────────────────────┘
```

### 3.4 Autorização — papel→operação no backend (P6)

`@requires: 'Viewer'` na entrada do serviço (leitura); `@restrict` por action: mutações de conteúdo/operacionais = `Admin`; settings do tenant (template, `setTemplateMode`, kill-switch por `NotificationSettings`) = `TenantAdmin`; extração (`requestExtraction`/`getDownloadUrl`) = `Admin` (evidência é operação, não configuração). Tabela integral em §9.6 — ela é o contrato; a UI só a reflete. Suíte: usuários mockados do `cds.test` ganham roles explícitas (senão a suíte inteira viraria 403 — R2).

### 3.5 Approuter multitenant standalone

`TENANT_HOST_PATTERN: ^(.*)-mav-ctx-shell\.cfapps\.us10-001\.hana\.ondemand\.com` + XSUAA compartilhado do backend (`mav-ctx-auth` via `existing-service` — mesmo `xsappname`, tokens válidos no `/main`). **Rota por subscriber é criada manualmente em DEV** (`cf map-route mav-ctx-shell … --hostname <subdomain>-mav-ctx-shell`) e vira passo de runbook — o anti-catálogo §1.5 exclui o route-manager herdado; automação só quando houver volume (F8). Entrada standalone = **app `ctx-launchpad`** (revisão do operador, 2026-08-10): launchpad Fiori com ShellBar, tiles nos 2 blocos, menu de usuário, troca de idioma e logout — harvest adaptado do FLP maduro do produto anterior. A versão inicial era uma página estática com lista de links, decidida assim pelo anti-catálogo; a revisão corrigiu a leitura: o anti-catálogo rejeita FLP caseiro **como entrada principal**, e essa continua sendo o Work Zone (ADR-0013 intacto). O que mudou é que o fallback deixou de ser pobre. O launchpad **não** vai ao content provider — lá o launchpad é o próprio Work Zone.

### 3.6 Launchpad em blocos (revisão do operador — espelha a estrutura provada do Sentinel)

| Bloco | Apps | Quando |
|---|---|---|
| **Configuração** | `ctx-onboarding` (wizard) · `ctx-sources` · `ctx-matrices` · `ctx-rules` · `ctx-settings` | F7 |
| **Operações** | `ctx-runs` (Execuções · Achados · Notificações · Extrações) | F7 |
| **Relatórios/Dashboards** | — | Nasce com a frente Analyze (bloco vazio violaria o invariante 11 — P9) |

A estrutura vale nas duas superfícies: grupos/páginas no content provider do Work Zone e seções no índice standalone.

### 3.7 Work Zone content provider — mecânica é PROBE

O artefato exato da federação (CDM `cdm.json` no app-host × site content do Launchpad Service × destinations design-time/runtime na subaccount consumidora) **se mede antes de codar** (ADR-0020): ETAPA 0 do PROMPT executa a probe com a subaccount de teste do operador e fixa o formato; o PLAN trava o **resultado** exigido — apps visíveis no Work Zone de teste com navegação por intenção nos dois sentidos — não o formato do artefato. Fallback garantido: a cadeia standalone não depende dessa probe.

---

## 4. Implementação

### 4.1 `srv/service.cds` — autorização

```cds
// ANTES (srv/service.cds:11 — comentário-marcador; nenhuma restrição ativa)
// AJUSTE (F7/IA-F4): ao expor a UI, restringir com @requires/@restrict por papel…
service MainService @(path: '/main') { … }

// DEPOIS (marcador substituído pela restrição real)
service MainService @(path: '/main', requires: 'Viewer') {
  // leitura: herda Viewer; mutações por action:
  action publishMatrix   @(requires: 'Admin') (…);
  action setMatrixActive @(requires: 'Admin') (…);
  // … demais actions de conteúdo/operação → Admin
  action uploadNotificationTemplate @(requires: 'TenantAdmin') (…);
  action setTemplateMode            @(requires: 'TenantAdmin') (…);
  // CRUD direto de entidades editáveis (Sources, MatrixNotificationTargets…):
  //   @restrict: [{ grant: 'READ', to: 'Viewer' }, { grant: '*', to: 'Admin' }]
}
```

A forma final (annotation por action × bloco `@restrict` por entidade) segue o padrão CAP; o critério de aceite é a **tabela §9.6 medida por teste** (TC-F7-1..3), não a sintaxe.

Na mesma passada, a projeção read-only de `Jobs` (P9b):

```cds
// NOVA — visibilidade operacional; NUNCA os internos de fila
@readonly
entity JobRuns as projection on db.Jobs
  excluding { payload, leaseUntil, lockedBy, runtimeCapSeconds };
```

### 4.2 `srv/service.js` — primeiro SCAN imediato + `listSourceCandidates`

```js
// NOVO — after CREATE Sources (política do kind SCAN vive no service; ADR-0016)
const { hasLiveScanJob } = require('./connectors/scan');   // predicado compartilhado (§3.2)
const queue = require('./lib/job-queue');
this.after('CREATE', Sources, async (row, req) => {
  if (!row?.enabled) return;                               // fonte desabilitada: nada
  const db = cds.tx(req);
  if (await hasLiveScanJob(db, row.ID)) return;            // recovery/scheduleNext chegou antes
  await queue.enqueue(db, { kind: 'SCAN', source: row.ID, scheduledAt: Date.now() });
});
// `hasLiveScanJob` é exportado hoje só internamente (scan.js:228) — exportá-lo no module.exports
// de scan.js faz parte desta entrega (guarda E call site com arquivo:linha no checklist).

// NOVA — function listSourceCandidates() → destinations do ASSINANTE com MAV.connectorType
// implementação em srv/lib/destinations.js (caminho tenant-aware do ADR-0023: iss do
// subdomain + alwaysSubscriber); assinatura SDK exata (getAllDestinationsFromDestinationService
// ou equivalente v4) é PROBE da ETAPA 0. Retorno: [{ name, connectorType }] — sem credencial,
// sem additional properties além do contrato MAV.* público.
```

### 4.3 Repo shell — esqueleto (harvest ⑧ adaptado)

`mta.yaml` próprio: módulos `mav-ctx-shell` (approuter), `shell-content` (html5 deployer → `mav-ctx-html5-host`); recursos `mav-ctx-html5-host` (html5-apps-repo/app-host), `mav-ctx-html5-runtime` (app-runtime, se a probe da federação exigir), `mav-ctx-auth` + `mav-ctx-destination` como `existing-service`. Cada app: `ui5.yaml`/`ui5-deploy.yaml`/`xs-app.json` pela receita do `sentinel-shell` (lida, nunca importada — `grep -rn "sentinel/"` → 0). `session-guard.js` adaptado em `apps/shared/`.

### 4.4 Apps FE (2) — `ctx-sources` e `ctx-runs`

Cada app declara `crossNavigation.inbounds` (`semanticObject`: `CtxSource`, `CtxRun`; actions `manage`/`display`) e annotations locais (`annotations/annotations.xml`) — `LineItem`, `SelectionFields`, `HeaderInfo`, facets em dois níveis (P5: técnicos atrás de "Avançado" com `?`). Mutações = botões de action → dialogs (fragmentos), nunca PATCH/draft (§3.1). `ctx-runs` tem 4 visões: **Execuções** (`JobRuns` read-only — kind/status/`lastError`/janela, filtros por fonte e matriz; análogo do `ops_classification`), Achados, Notificações, Extrações (com `requestExtraction`/`getDownloadUrl`).

### 4.5 Editores freestyle harvestados — `ctx-matrices` ← `admin_matrix` · `ctx-rules` ← `admin_rules` (P9c)

Cópia **adaptada** dos apps maduros do `sentinel-shell` (1.680+480 L e 2.766+590 L de controller+view, TypeScript), sob as regras do harvest §1.5 do master: entram na nossa árvore, `grep -rn "sentinel/"` → 0, e os testes/validações são novos. Adaptações obrigatórias, por camada:

| Camada | O que muda na adaptação |
|---|---|
| Modelo | **Zero orgUnit** (vocabulário canônico CTX); `ruleKey`≠`name`; vínculos = `MatrixRules`/`MatrixSources`; destinatários = `MatrixNotificationTargets`; `digestEveryMinutes` (ADR-0026); `notifyOverride` |
| Actions | `publishMatrix`/`setMatrixActive`/`copyMatrix`/`rollbackMatrix`/`discardDraft` + `UpsertSimpleRule`/`publishRule`/`revertRule`/`dryRunRule` — nomes e payloads do CTX (docs/api/01–02) |
| Erros | Contrato snake_case via `handleApiError` harvestado (chaves i18n novas); 409/guards de matriz gerenciada refletidos, nunca contornados |
| UX preservada | Filtro custom em TODOS os ComboBoxes (padrão maduro do admin_rules), edição de rascunho com publicar/descartar explícitos, listas vinculáveis |
| UX nova | Progressividade P5 (Avançado colapsado + `?`); trilha de ativação visível; inbounds Work Zone no manifest (o Sentinel usava FLP caseiro — sai) |
| Infra | i18n 3-arquivos, `session-guard` compartilhado, sem dependência de fragments do shell antigo |

### 4.6 Wizard `ctx-onboarding` (freestyle) — fluxo reconciliado (§0.1)

Passos (**sistema-first** — ADR-0027/P11): **(0) Sistema** — escolher existente ou criar (`Systems`: tipo do catálogo + nome); o catálogo exibe as fontes recomendadas do tipo com guia SAP e receita `MAV.*` — `available` clicável, `planned` como roadmap; **(1) Fonte** — `listSourceCandidates`; vazio → instruções do cockpit DO CLIENTE (ADR-0023, texto com subdomain real, enriquecido pela receita do catálogo) + botão re-verificar; seleção cria `Sources` **vinculada ao sistema** (cadência default) → hook §4.2 arma o primeiro SCAN; **(2) Pack** — `listContentPacks` → `installContentPack` (matriz gerenciada nasce INATIVA — ADR-0024); **(3) Destinatários da matriz** — CRUD `MatrixNotificationTargets`; **(4) Cadências** — `Sources.scanEveryMinutes` + `RuleMatrices.digestEveryMinutes` (defaults visíveis, ajuda `?`); **(5) Revisão e ativação** — `setMatrixActive(true)` → tela final faz polling (contagem de `Events`/`Findings` da fonte) até o primeiro SCAN fechar → **resumo de amostra** (TC-CTX-21).

### 4.7 Conteúdo do content provider

Artefato no formato que a probe §3.7 fixar, com os 6 apps e seus inbounds; visões (`role` de conteúdo) espelhando §9.6 (Viewer×Admin×TenantAdmin).

---

## 5. Testes

### 5.1 Cenários (backend — rodam na suíte 0-fail dos dois contratos)

| # | Cenário | Setup | Request | Esperado |
|---|---|---|---|---|
| TC-F7-1 | Viewer lê, não muta | user mock role Viewer | GET entidades; POST `setMatrixActive` | 200 na leitura; **403** na action |
| TC-F7-2 | Admin opera conteúdo | user mock role Admin | `publishMatrix`/`requestExtraction` | 200; efeito persistido |
| TC-F7-3 | TenantAdmin exclusivo | Admin (sem TenantAdmin) | `uploadNotificationTemplate` | **403**; com TenantAdmin → 200 |
| TC-F7-4 | Primeiro SCAN imediato | CREATE `Sources` `enabled=true` | — | job `SCAN` `QUEUED` `scheduledAt≈now` na mesma transação visível |
| TC-F7-5 | Fonte desabilitada não agenda | CREATE `enabled=false` | — | zero jobs da fonte |
| TC-F7-6 | Sem duplicata | job SCAN vivo pré-existente; CREATE→UPDATE reabilita | — | continua 1 job vivo (predicado compartilhado) |
| TC-F7-7 | `listSourceCandidates` filtra | stub SDK: 3 destinations, 1 com `MAV.connectorType` | function | só a 1, `{name, connectorType}`, sem credencial |
| TC-F7-8 | Retrocompat da suíte | usuários mockados existentes ganham roles | `npm test` | 0-fail — nenhum caso antigo vira 403 |
| TC-F7-9 | `JobRuns` é somente-leitura e sem internos | job semeado; user Admin | GET `JobRuns` · POST/PATCH/DELETE `JobRuns` | GET 200 com `lastError`/janela; **nenhuma** mutação aceita (405/403); `payload`/`lockedBy`/`leaseUntil` ausentes do $metadata |
| TC-F7-10 | Sistema é opcional — retrocompat permanente | fonte SEM `system` (as existentes) | GET/scan/achados | tudo funciona; filtro por sistema simplesmente não a inclui |
| TC-F7-11 | Vínculo e filtro por sistema | `Systems` "IAS PRD" + 2 fontes vinculadas + 1 solta | GET fontes/achados com filtro por sistema | só o que pertence ao sistema volta (join por `source`) |
| TC-F7-12 | Catálogo `available`×registry (estrutural) | catálogo embarcado | suíte | toda entrada `available` tem conector no registry; entrada `planned` nunca é aceita em CREATE de `Sources` via catálogo |

Frontend: **gate = `ui5 build` + eslint verdes por app** (OPA/QUnit declarados fora do escopo desta frente — o gate funcional é a cadeia §5.2 em DEV, coerente com ADR-0020/duas camadas).

### 5.2 Cadeia de observação — wizard → primeira varredura → launchpad (porta 3, DEV)

| # | Elo | Fonte de verdade (SQL, OData, log, UI) | Ação se quebrar |
|---|---|---|---|
| 1 | Login standalone do assinante | `https://<subdomain>-mav-ctx-shell.cfapps…` → IAS → índice com 6 apps | rota do subscriber (runbook); `cf logs mav-ctx-shell` |
| 2 | Wizard passos 1–5 | picker mostra a destination real do consumer; pack instala; `setMatrixActive` → 200 | `listSourceCandidates` (ETAPA 0); guards de matriz |
| 3 | **SQL bruto** — job imediato | `SELECT KIND, STATUS, SCHEDULEDAT FROM …_JOBS WHERE SOURCE_ID='…'` → `SCAN·QUEUED` com `SCHEDULEDAT` ≤ criação+60 s | hook §4.2 (guarda E call site) |
| 4 | **SQL bruto** — varredura fechou | `SELECT COUNT(*) FROM …_EVENTS`/`…_FINDINGS` > 0 no container do tenant | executor SCAN/worker (`cf logs mav-ctx-worker`) |
| 5 | Resumo de amostra no wizard | tela final exibe as contagens do elo 4 (TC-CTX-21) | polling do wizard |
| 6 | Apps refletem | `ctx-runs`/Execuções mostra o job SCAN `COMPLETED` com janela; Achados lista os matches; `ctx-matrices` mostra matriz ATIVA com trilha | projeção `JobRuns`; annotations/datasource do app |
| 7 | Work Zone federado | apps visíveis na subaccount de teste; intent `CtxMatrix-manage` abre o app | probe §3.7; atos do operador (runbook) |
| 8 | Viewer barrado | com role só-Viewer: botões ocultos **e** action direta via curl → 403 | §4.1; TC-F7-1 |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Mecânica da federação Work Zone diferente do previsto | Cadeia do content provider atrasa | Probe bloqueadora ETAPA 0 (ADR-0020); fallback standalone entrega valor sozinho (ADR-0013) |
| R2 | `@requires` derruba a suíte existente (todo request mockado vira 403) | Falso-vermelho em massa | TC-F7-8 primeiro: roles nos usuários mockados **na mesma etapa** que introduz as annotations |
| R3 | Rota standalone por subscriber é manual | Assinante novo sem acesso até o `map-route` | Passo de runbook no onboarding; automação só com volume (F8) |
| R4 | `hana-free` hiberna ~00:05 e deleta com 30 d sem restart | Runtime da cadeia falha à noite | Janela diurna; religamento pelo runbook §2 |
| R5 | FE sem draft = mais fragmentos custom | Custo de UI maior | Aceito (§3.1); FE continua entregando lista/objeto/i18n/a11y de graça |
| R6 | Dois repositórios para coordenar | Deploy fora de ordem quebra UI | Contrato de erro estável + doc de API na mesma janela; shell só consome o que a suíte do CAP prova |
| R7 | Wizard depende de destination já criada pelo cliente | Passo 1 vazio em tenant cru | UX explícita: instruções + re-verificação (`listSourceCandidates`); é o desenho do ADR-0023, não um defeito |
| R8 | Work Zone de teste indisponível (entitlement/assinatura) | Elo 7 da cadeia não observável | Pré-requisito do operador declarado no cabeçalho; demais elos não dependem |

---

## 7. Checklist

- [ ] `grep -n "requires: 'Viewer'" srv/service.cds` → ≥ 1 **e** `grep -c "AJUSTE (F7" srv/service.cds` → 0 (marcador substituído)
- [ ] `grep -n "JobRuns" srv/service.cds` → projeção `@readonly` com `excluding` dos internos; TC-F7-9 verde
- [ ] `grep -n "entity Systems" db/schema.cds` → presente; `grep -n "system" db/schema.cds | grep Sources` → associação opcional; `ls srv/catalog/system-types.v1.json` → existe; TC-F7-10..12 verdes (retrocompat de fonte solta + catálogo `available`×registry)
- [ ] Hook primeiro-SCAN: guarda em `srv/service.js` (`after CREATE Sources` com `hasLiveScanJob`) **e** export do predicado em `srv/connectors/scan.js` — arquivo:linha dos dois lados
- [ ] `grep -n "listSourceCandidates" srv/service.cds srv/lib/destinations.js docs/api/05_Autorizacao_e_Onboarding.md docs/api/requests/onboarding.http` → presente nos 4 (endpoint novo = doc + requests na mesma janela)
- [ ] `npm test` (repo CAP) → 0-fail incluindo TC-F7-1..8; baseline de contagem anotado
- [ ] Shell: `ui5 build` + eslint verdes nos 6 apps; `grep -rn "draft" ../mav-context-engine-shell/apps/*/webapp/manifest.json` → 0
- [ ] `grep -c "semanticObject" ../mav-context-engine-shell/apps/<app>/webapp/manifest.json` → ≥ 1 **por app** (critério do ROTEIRO §4.8)
- [ ] `grep -rn "sentinel/" ../mav-context-engine-shell/` → 0 (harvest é cópia adaptada)
- [ ] Recursos CF do shell com prefixo `mav-ctx-` (`grep -n "name: mav-ctx" ../mav-context-engine-shell/mta.yaml`)
- [ ] Runbook: seção de shell (deploy, rota por subscriber, federação) presente; `npm run gen:index && npm run lint:docs` → exit 0
- [ ] Cadeia §5.2 executada em DEV com outputs reais colados (elos 3–4 em SQL bruto)

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Probes bloqueadoras: federação WZ (§3.7), SDK de listagem de destinations (§4.2), forma do `@restrict` em action (compile) | — |
| 0b | **Pré-etapa ADR-0027**: `Systems` + `Sources.system` + catálogo + guards + TC-F7-10..12 | `db/schema.cds`, `srv/catalog/system-types.v1.json`, `srv/service.*`, `test/**` |
| 1 | Autorização + roles nos mocks da suíte (§4.1, R2) | `srv/service.cds`, `test/**` |
| 2 | Hook primeiro-SCAN + export do predicado + testes (§4.2, §3.2) | `srv/service.js`, `srv/connectors/scan.js`, `test/integration/test-scan-pipeline.js` |
| 3 | `listSourceCandidates` + testes (§4.2) | `srv/lib/destinations.js`, `srv/service.cds`, `test/lib/test-authz.js` |
| 4 | Esqueleto do shell (approuter, mta, shared) (§4.3) | `../mav-context-engine-shell/**` |
| 5 | Apps FE ×2 (§4.4, §9) | `apps/ctx-{sources,runs}/**` |
| 5b | Editores harvestados ×2 (§4.5) | `apps/ctx-{matrices,rules}/**` |
| 6 | Wizard + settings (§4.6) | `apps/ctx-onboarding/**`, `apps/ctx-settings/**` |
| 7 | Conteúdo do content provider (§4.7) | conforme probe |
| 8 | Doc de API + requests + runbook (§7) | `docs/api/05_…`, `docs/api/requests/onboarding.http`, runbook |
| 9 | Suítes/lints nos dois repos + cadeia §5.2 em DEV | — |

---

## 9. Frontend — apps UI5

### 9.1 Posicionamento

| Campo | Valor |
|---|---|
| **Shell** | `mav-context-engine-shell` (repo NOVO — ADR-0002); entrada principal Work Zone; fallback standalone `mav-ctx-shell` |
| **Justificativa** | Persona única de consumidor (tenant assinante); sem shell interno — não há persona provider na UI (ADR-0007) |
| **Serviços consumidos** | `MainService` `/odata/v4/main` (único backend; OData V4) |
| **Roles** | `Viewer` / `Admin` / `TenantAdmin` (xs-security da F1; grupos IAS — P14) |
| **App de referência** | Editores: `sentinel-shell/apps/admin_matrix` e `admin_rules` (harvest §4.5); execuções: `ops_classification` como referência funcional; infra: receita HTML5-module do harvest ⑧ (TypeScript — o shell CTX segue a mesma stack); FE: nasce do zero no padrão SAP |

### 9.2 Escopo por app

| App | Tipo | Faz | Não faz |
|---|---|---|---|
| `ctx-matrices` | freestyle (harvest `admin_matrix` — §4.5) | Editor completo de `RuleMatrices` + composições (regras, fontes, destinatários, versões); rascunho com publicar/descartar explícitos; actions publish/activate/copy/rollback/discard; `digestEveryMinutes`; trilha de ativação | Editar conteúdo de matriz gerenciada (guard de composição do backend decide — a UI reflete o 4xx) |
| `ctx-rules` | freestyle (harvest `admin_rules` — §4.5) | Editor de `Rules` + `RuleVersions`; Upsert/publish/revert/copy; simulação (`dryRunRule`) com resultado inline | Vincular a matriz (vive em `ctx-matrices`) |
| `ctx-sources` | FE | Lista/objeto de `Sources` **agrupável/filtrável por Sistema** (ADR-0027) + CRUD de `Systems` (tipo do catálogo, nome); vincular/desvincular fonte↔sistema; estado, watermark, orçamento; enable/disable; cadência | Criar/editar destination (cockpit do cliente — ADR-0023); credencial nunca aparece |
| `ctx-runs` | FE | **Execuções** (`JobRuns` read-only — status/`lastError`/janela por fonte e matriz; análogo do `ops_classification`) + `Findings` + `Notifications` + `Extractions` (4 visões); `requestExtraction`; download por `getDownloadUrl` (presigned — nunca streaming pelo CAP, harvest ⑦) | Reprocessar/editar achados; **mutar/reexecutar job** (retry é do recovery/backoff — P9b) |
| `ctx-onboarding` | freestyle | Wizard §4.6 + resumo de amostra | Criar destination; pular ativação |
| `ctx-settings` | freestyle | `NotificationSettings` (kill-switch, `templateMode`) + upload/preview de template CUSTOM (ADR-0025) | Editar template MANAGED (sincronizado pelo produto) |

**Fora de escopo:** painel do copiloto → IA-F1 (P9/§0.1); mutação/retry manual de job → não existe no backend (recovery automático; reavaliar só com demanda real); UI provider/admin → não existe por desenho (ADR-0007); automação de rota por subscriber → F8 (R3); bloco Relatórios/Dashboards → frente Analyze (§3.6).

### 9.3 Integração com backend

Entidades/actions por app conforme §9.2; contrato de erro snake_case ([00_Contrato_de_Erro.md](../../api/00_Contrato_de_Erro.md)) — `handleApiError` harvestado mapeia `code` → i18n; 409 de guards (matriz gerenciada, extração ativa por fonte, template inválido) viram MessageBox não-bloqueante com a mensagem do backend; `@odata.nextLink` respeitado (CAP corta `$top` em 1000). Doc de API: `docs/api/01…04` existentes + `05_Autorizacao_e_Onboarding.md` (novo).

### 9.4 UX

```
┌ ctx-matrices — Object Page ──────────────────────────────────────────┐
│ Compras/Auditoria  [ATIVA]  v3 publicada           (Ativar/Desativar)│
│ ── Essencial ───────────────────────────────────────────────────────│
│ Regras (12)  Fontes (2)  Destinatários (3)  Digest: a cada 60 min   │
│ ── Avançado (colapsado por padrão) ──────────── [?] em cada campo ──│
│ dedup · cooldown · notifyOverride · firstMatchWins · sortOrder      │
│ ── Versões ─────────────────────────────────────────────────────────│
│ v3 2026-08-09 publish "ajuste RH"   [Rollback]   trilha de ativação │
└──────────────────────────────────────────────────────────────────────┘
┌ ctx-onboarding ──────────────────────────────────────────────────────┐
│ ①Fonte → ②Pack → ③Destinatários → ④Cadências → ⑤Ativar             │
│ ⑤: "Matriz ativa. Primeira varredura: 452 eventos · 7 achados" ✔    │
└──────────────────────────────────────────────────────────────────────┘
```

Tabelas com ordenação server-side e `growing`; filtros por `SelectionFields`; estados vazios com call-to-action (fonte sem destination → instruções ADR-0023).

### 9.5 Fluxo inicial do usuário

1. Entrada (Work Zone intent ou índice standalone) → sessão XSUAA/IAS (session-guard adaptado renova/expira com aviso).
2. App lê roles do token (`/user-api/currentUser` no approuter + escopos) → `isReadOnly` default **true** até prova de Admin.
3. Carga inicial: lista com filtro default (matrizes: todas; runs: últimos 7 dias); tenant vem do token — **nenhum filtro de tenant na UI** (isolamento é do backend/mtxs).

### 9.6 Regras de negócio e permissões por role

| Role | Pode ver | Pode executar | Restrições |
|---|---|---|---|
| `Viewer` | Tudo dos 6 apps (leitura) | Nada; wizard abre em modo leitura com aviso | Botões de action ocultos; `isReadOnly=true` default |
| `Admin` | Tudo | Regras/matrizes/fontes/packs/extrações + wizard completo + download | Sem settings de tenant (template/kill-switch) |
| `TenantAdmin` | Tudo | Tudo de Admin **+** `ctx-settings` (template, `setTemplateMode`, kill-switch) | — |

Ciclos que a UI respeita: matriz `draft→published` ≠ `inativa→ativa` (publicar NÃO ativa — ADR-0024); extração 1-ativa-por-fonte (409 → "já existe extração em andamento"); artefato `EXPIRED` → download desabilitado com motivo. **Quem barra é o backend (§4.1); a UI só esconde.**

### 9.7 Arquivos e integração no shell

```
mav-context-engine-shell/            (REPO NOVO)
├─ mta.yaml            approuter + html5 deployer; mav-ctx-auth/destination existing-service
├─ approuter/          xs-app.json (rotas /odata/v4/main → srv por destination), index estático
├─ apps/shared/        session-guard.js (harvest ⑧ adaptado), error-i18n
├─ apps/ctx-matrices/  (freestyle TS — harvest adaptado de admin_matrix, §4.5)
├─ apps/ctx-rules/     (freestyle TS — harvest adaptado de admin_rules, §4.5)
├─ apps/ctx-sources/   (FE) webapp/{manifest.json, annotations/annotations.xml, ext/fragments…}
├─ apps/ctx-runs/      (FE) idem + visão Execuções (JobRuns)
├─ apps/ctx-onboarding/ (freestyle MVC)
├─ apps/ctx-settings/  (freestyle) └─ content/ (artefato do content provider — forma da probe)
└─ docs/  README + new-app-guide adaptado
```

Modificados no repo CAP: `srv/service.cds`, `srv/service.js`, `srv/lib/destinations.js`, `srv/connectors/scan.js` (export), testes, docs (cabeçalho). Apps servidos **sempre do build** (`dist/` via ui5-deploy) — rebuild faz parte de qualquer entrega de UI.

### 9.8 Verificação do frontend

- [ ] Manifests: `dataSources.mainService.uri = /odata/v4/main`; inbounds com `semanticObject` por app; i18n nos 3 arquivos do contrato
- [ ] Approuter: rota autenticada para `/odata/v4/main`; `TENANT_HOST_PATTERN` correto; índice lista os 6 apps
- [ ] Fluxo ponta-a-ponta da cadeia §5.2 (elos 1–2 e 5–8) num tenant real de DEV

---

**Estimativa e decisão de portfólio (PLAN_GUIDE §6):** ~2.800–3.600 linhas, sendo **~2.400 de base harvestada adaptada** (admin_matrix 1.680+480 + admin_rules 2.766+590, recortadas do que não migra) e o restante novo (pré-etapa ADR-0027 ~200 · shell/infra ~350 · 2 apps FE ~400 · wizard ~500 · settings ~250 · backend/authz/hook/function/JobRuns ~300 · content provider ~120 · testes/docs ~550) — acima do alvo de 300–700, com risco menor que o número sugere: a maior fatia é código maduro em adaptação, não invenção. **Decisão: executar como frente ÚNICA em ETAPAs estanques** (precedente: onda de matrizes, ~2.000 L), porque fatiar em F7a/F7b deixaria a primeira metade sem valor observável (shell sem apps, ou apps sem autorização); a ordem §8 permite parada segura ao fim de qualquer etapa. Registrado também na nota de estado do master §8.
