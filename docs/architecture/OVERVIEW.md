# Visão Geral da Arquitetura — MAV Context Engine

Arquitetura-alvo do MAV Context Engine: módulos, fluxos, isolamento por tenant e integrações BTP, conforme o PLAN master (baseline greenfield).

> **Estado deste documento:** a arquitetura descrita aqui é a **decidida** no PLAN master ([PLAN_CTX_MASTER.md](../work/PLAN_CTX_MASTER.md), Revisão 5 — **greenfield**, Status: **Planejado**, aprovado pelo operador em 2026-08-05) e **ainda não está implantada** — não existe código nem serviço BTP provisionado; o repositório backend hoje contém apenas estes documentos, e a instanciação do template na frente **F0** não pode sobrescrevê-los. O produto é construído **do zero pelo caminho pavimentado da SAP**; os repos `sentinel`/`sentinel-shell` são referência funcional e catálogo de lições (PLAN §1.4), nunca fonte de código. Os demais documentos citados como caminho (`docs/architecture/adr/`, `docs/standards/`, `docs/process/`) chegam com a instanciação do template em F0, por isso aparecem como texto, não como link.

## 0. Identidade do produto

*(seção acrescentada ao esqueleto do template, que numera a partir de "1. Contexto de negócio".)*

**Nome:** MAV Context Engine — **Tagline:** *AI-powered contextualization, classification and analysis for SAP data.*

O MAV Context Engine lê dados de diversas fontes SAP, converte as informações para um modelo comum, adiciona contexto e aplica regras de classificação. Recursos de inteligência artificial e machine learning ampliam a análise, enquanto o Joule permite explorar os dados por meio de uma experiência de copilot.

| Pilar | O que é | Como se realiza nesta arquitetura (1 frase) | Onde está no roadmap |
|---|---|---|---|
| **Connect** | Leitura de diversas fontes SAP (BTP e S/4HANA) | Conectores pull por API outbound (`AUDITLOG` no MVP) **e** porta push via SAP Event Mesh — **a única porta S/4** ([ADR-0029](adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md): sem Cloud Connector/túnel) —, sob orçamento de leitura compartilhado por fonte. | MVP: F4; push: F4b |
| **Normalize** | Conversão para o modelo comum, com enriquecimento de contexto | Normalização por conector/tópico persistida em `Events` no container do tenant; o NDJSON bruto da extração preserva o evento íntegro. | MVP: F4; artefato bruto em F6 |
| **Classify** | Categorização por regras e IA | Regras simples com **versões nativas** (`RuleVersions` — histórico, simulação e reversão expostos); o agente cria, edita e opera regras **dentro do próprio produto** sob Change Gate (PLAN §11). | MVP: F2 e F5 (caminho humano); agência governada: IA-F4..IA-F6; classificação em runtime segue determinística |
| **Analyze** | Machine learning e análises | Resumo periódico por e-mail/ANS e planilha classificada; explicação, sumarização e narrativa via AI Core/Orchestration; o corpus NDJSON ancora o aprendizado de máquina. | MVP: F5 e F6; IA: explicação/narrativa em IA-F1/IA-F2; ML sobre corpus como eixo próprio (PLAN §10) |
| **Copilot** | Interação por LLM ou Joule | **Copiloto embutido na UI é a linha de base** (explicação de achado, consulta em linguagem natural validada); o Joule chega como PLUS — skills e agente no Joule Studio sobre as mesmas APIs OpenAPI com granularidade de skill. | Copiloto embutido: IA-F1/IA-F3; Joule: IA-F7; MCP com recorte conservador: IA-F8 |

## 1. Contexto de negócio

Clientes SAP produzem, em várias plataformas, um volume grande de registros de atividade — trilhas de auditoria, mudanças de identidade, eventos de plataforma, falhas de integração, alterações críticas de configuração e de dados — que ficam espalhados por consoles distintos, cada um com seu formato e sua janela de consulta. Quem precisa vigiar esses dados (segurança, auditoria interna, operações de TI, administração de plataforma e áreas de negócio sobre o S/4HANA) acaba fazendo consulta manual e reativa: descobre o que interessa tarde, ou não descobre. O produto atende **qualquer parte da operação**, não um nicho — o posicionamento de mercado e a dor por área estão em `docs/business/POSICIONAMENTO_MERCADO.md`.

O MAV Context Engine é um SaaS multi-tenant na SAP BTP que fecha esse laço. O cliente assina no cockpit da própria subaccount e o produto se provisiona sozinho; num assistente de quatro passos ele aponta a fonte, diz quem recebe o aviso, escolhe a cadência e adota um **pacote de regras pronto para a sua área** — e a **primeira varredura roda na hora**, com um resumo de amostra chegando em minutos. A partir daí o produto lê as fontes na cadência escolhida (ou recebe eventos por push), converte tudo para um modelo comum, classifica contra as regras versionadas do cliente e envia o resumo do que importa. Quando alguém precisa de prova, pede a extração de um período e recebe planilha pronta mais o registro bruto íntegro — com histórico de cada execução.

Capacidades principais:

- **Assinatura self-service com valor imediato** — subscribe provisiona o tenant (container próprio), o wizard instala um content pack e a primeira varredura dispara na conclusão; o primeiro resumo chega em minutos, não no dia seguinte.
- **Análise em cadência escolhida pelo cliente** — intervalo em minutos por fonte, com janela deslizante reprocessável.
- **Regras simples com versões de verdade** — histórico imutável, simulação contra o passado e reversão em um passo, na UI e para o agente.
- **Content packs por área** — segurança, Basis, identidade e negócio S/4; valor sem configurar do zero.
- **Notificação com prova de entrega** — estado auditável por envio, com identificador real do canal.
- **Extração de evidência sob demanda** — planilha para o humano, registro bruto para retenção e ML, com histórico por execução e download auditado.
- **Isolamento absoluto por cliente** — um container de banco por tenant (via `cds-mtxs`) e prefixo próprio no armazenamento de arquivos.
- **IA que explica e que age — só dentro do produto** — copiloto embutido e agentes governados (simulação, trilha imutável, reversão — PLAN §11); **nenhuma ação de IA toca sistemas conectados**, cujo acesso é somente leitura no nível da conexão (PLAN P12).
- **Tier gratuito e upgrade self-service** — funil orgânico pela SAP Store.

## 2. Módulos e componentes

Os apps UI5 vivem em repositório shell separado (ADR-0002). A fonte única de todos os detalhes é o PLAN master.

| Módulo | Responsabilidade (1 frase) | Repositório / diretório | Doc detalhado |
|---|---|---|---|
| Modelo de dados | Container do provider (Tenants, TenantSettings, ProvisioningLog) + **um HDI container por tenant** com o modelo limpo (Sources, Rules/RuleVersions, ContentPacks, Events, Findings, Notifications, Jobs, Extractions, ObjectRegistry, contadores, entidades de IA). | este repo — `db/` | PLAN §2 |
| `srv` (serviços CAP) | OData V4, hooks SaaS (seed/packs/encerramento), actions de regra/extração, serviços de IA (`AiAssistService`/`RuleOpsService` com Change Gate). | este repo — `srv/` | PLAN §4, §11 |
| Sidecar `cds-mtxs` | Provisionamento/desprovisionamento do container por tenant e upgrade de frota (`cds upgrade`). | este repo — módulo mtx | PLAN §3.1 |
| `jobs` (worker único) | **Job Orchestration única**: SCAN/DIGEST/EXPORT/INGEST sobre a mesma lib de fila (claim/lease/fencing/reaper); política de negócio fica nos services. | este repo — `srv/jobs/` | PLAN §3.2 (P10) |
| Ingestão | Conectores pull + handler de eventos Event Mesh, convergindo no pipeline Normalize→Classify. | este repo — `srv/ingest/` | PLAN §3.3 |
| Apps Fiori Elements | Regras (com histórico de versões/simulação/reversão), execuções/entregas, extrações, fontes — OData V4 + annotations. | `mav-context-engine-shell` | PLAN §9 |
| Apps freestyle | Wizard de onboarding (com content pack e primeira varredura imediata) e painel do copiloto. | `mav-context-engine-shell` | PLAN §9 |
| Entry points | **Content provider do SAP Build Work Zone (principal)** + approuter standalone (fallback: cliente sem Work Zone, MSSP/SOC). | `mav-context-engine-shell` | PLAN §3.5 (P16) |

## 3. Fluxos principais

### 3.1 Provisionamento de tenant no subscribe

**Gatilho:** assinatura no cockpit do cliente → SaaS Registry → **sidecar `cds-mtxs` cria o HDI container do tenant** (Service Manager, credencial própria). Hooks do produto em seguida: linha em `Tenants` com o tier, defaults de `TenantSettings`, entry point, trilha em `ProvisioningLog` (re-execução idempotente). No primeiro acesso, o wizard instala o content pack escolhido e **dispara a primeira varredura imediatamente**. **Efeito observável:** tenant `ACTIVE`, container existente com o modelo completo, resumo de amostra entregue em minutos.

### 3.2 Varredura periódica até a notificação

O worker itera tenants ativos; para cada fonte habilitada, um job `SCAN` com janela por watermark (`watermark − overlap → now`, lookback na primeira execução, clamp por retenção) lê pelo conector sob orçamento de páginas, normaliza para `Events` (idempotência por UNIQUE), classifica contra as `RuleVersions` publicadas, grava `Findings` e enfileira `Notifications` (cooldown na origem). O fecho grava o watermark e agenda o próximo ciclo; recovery de 10 min reata cadeias quebradas. O digest drena as entregas por tenant e publica com **prova real de entrega** (identificador do canal — lição L1). Eventos **push** (Event Mesh) entram no mesmo pipeline via job `INGEST`, sem watermark.

### 3.3 Extração de evidência sob demanda

Action valida janela e quota (contra contador persistido) → job `EXPORT` → **dois artefatos por streaming** sob o prefixo do tenant (planilha classificada + NDJSON bruto), com **registry-first** (objeto catalogado antes do primeiro byte; falha aborta) e **histórico real**: cada execução é uma linha de `Extractions` com chaves próprias — nada sobrescreve nada (P10). Download só por URL assinada emitida a partir do registro, com posse verificada e trilha em `ObjectAccessLog`; janitor por expiração e expurgo de tenant são os únicos caminhos que apagam bytes.

## 4. Modelo de tenancy e autorização

O produto é **multi-tenant pela via padrão do CAP**: `@sap/cds-mtxs` com **um HDI container por tenant**, criado no subscribe e descartado no expurgo. **O isolamento é estrutural por construção**: cada container tem schema e **credencial técnica próprios**, gerenciados pelo Service Manager — não existe conexão do contexto do tenant A que alcance o container de B, nem discriminador lógico no modelo (o modelo é limpo — PLAN P9). Migração de frota é `cds upgrade`.

Fora do banco há uma segunda camada, que o container não alcança: os arquivos da extração vivem em um bucket único do provedor, isolados por **prefixo obrigatório por tenant**, montado num ponto único de código com sanitização, verificação de posse antes de assinar ou apagar, e uma única função de listagem escopada (ADR-0008).

**Papéis (XSUAA):** `Viewer`, `Admin`, `TenantAdmin`, mapeados por grupos do IAS (P14 — IAS por OIDC + IPS desde o dia 1; IdP default do XSUAA como caminho alternativo para MSSP/SOC). A camada de IA soma **três escopos próprios** — `AI.Read`, `AI.Author`, `AI.Activate`, nunca colapsados; o agente herda sempre o escopo do usuário do turno (PLAN §11.2). A matriz papel→operações é definida em F7; o bloqueio na UI é cosmético e a barreira real é sempre do backend (lição L10). O `AiRuleChangeLog` é **append-only estrutural** (trigger no container rejeita alteração/remoção) e sua cópia fora do alcance do tenant é o SAP Audit Log Service (P15).

**Testes que comprovam** (isolamento declarado sem prova é lacuna): **TC-CTX-4** — do contexto do tenant A, nenhuma leitura alcança o container de B (containers e credenciais distintos); **TC-CTX-16** — no bucket, A não lista nem baixa objeto de B, e toda emissão de URL gera trilha; **TC-CTX-24(c)** — alteração do change log é rejeitada pelo trigger. Os três rodam no CI e quebram o build se regredirem.

## 5. Integrações BTP e externas

| Serviço / integração | Para quê | Instância / binding | Observações |
|---|---|---|---|
| SAP HANA Cloud | Persistência: container do provider + um HDI container por tenant (ADR-0014) | *(a declarar em F0/F1)* | Custo por tenant entra no pricing dos tiers; upgrade de frota via `cds upgrade` |
| XSUAA | Autenticação, papéis e escopos de IA | *(a declarar em F0)* | Role collections mapeadas por grupos IAS |
| SAP Cloud Identity Services (IAS + IPS) | IdP por OIDC + provisionamento de usuários/grupos | trust de subaccount | Validado pelo operador; pré-requisito da cadeia do Joule; XSUAA default como alternativa MSSP/SOC |
| SaaS Registry + `cds-mtxs` | Ciclo de vida SaaS e container por tenant | *(a declarar em F1)* | Hooks do produto para seed/packs/encerramento/expurgo |
| SAP Event Mesh | **Porta push** de eventos (S/4 business events, CloudEvents) — **a única porta S/4** (ADR-0029) | *(a declarar em F4b)* | Aditiva para o pull BTP/APIs; publicação é conexão outbound do sistema do cliente, sem Cloud Connector; estilo *clean core* |
| Fontes de leitura (conectores) | `AUDITLOG` (BTP) no MVP; demais fontes pull sempre por API outbound com OAuth — **Cloud Connector/túnel proibido** ([ADR-0029](adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md)) | destinations por tenant | **Somente leitura no nível da conexão para toda a aplicação** (P12); orçamento de páginas compartilhado por fonte |
| Object Store | Planilha + NDJSON da extração, sob prefixo por tenant | *(a declarar em F6)* | Registry-first; retenção por tier; expurgo antes do descarte do container |
| SAP Audit Log Service | Trilha oficial via **`@cap-js/audit-logging`** + `@PersonalData` (P15) | plano premium, região compatível | **Load-bearing**: cópia que o admin do tenant não alcança; volume medido (`AUDIT_TRAIL`) e repassado no metering |
| Destination / canal de e-mail | Resumo periódico | *(a declarar em F5)* | Mail Destination central do provider por default; ANS e destination própria como modos avançados; prova real de entrega (L1) |
| SAP Build Work Zone (standard) | **Entrada principal**: content provider (CDM) + navegação por intenção; pré-requisito da navegação do Joule | federação a partir do HTML5 App Repo | Fallback standalone para cliente sem Work Zone (P16/ADR-0013) |
| SAP AI Core (Extended) / Orchestration / GenAI Hub | Camada de IA — sempre via Orchestration, nunca endpoint direto | conta da MAV; resource group por tenant | Hospedagem MAV é o padrão; BYO como exceção contratada; tokens medidos com teto e degradação (PLAN §11.3) |
| Joule / Joule Studio | Copilot do cliente consumindo skills/agente do produto | destination OAuth2 CC no tenant do cliente | Instância sempre do cliente; entregável é projeto versionado; fase IA-F7 |
| SAP Business Accelerator Hub / SAP Store / PartnerEdge | APIs publicadas, certificação (framework ICC novo) e listagem | — | F8; termos comerciais são premissa externa |

## 6. Diagrama de visão geral

```mermaid
flowchart LR
    subgraph CLIENTE["Subaccount do cliente"]
        WZ["SAP Build Work Zone (content provider — entrada principal)"]
        SRC["Fontes SAP: BTP por API (pull) + S/4 por eventos — somente leitura, sem túnel (ADR-0029)"]
        EM["SAP Event Mesh (push)"]
    end
    subgraph SHELL["Repo shell — mav-context-engine-shell"]
        APPS["Apps Fiori Elements + freestyle (HTML5 App Repo)"]
        AR["Approuter standalone (fallback)"]
    end
    subgraph CAP["Este repo — mav-context-engine"]
        SRV["srv (CAP OData V4 + hooks SaaS + IA)"]
        MTX["sidecar cds-mtxs"]
        JOBS["jobs (orquestração única: SCAN/DIGEST/EXPORT/INGEST)"]
    end
    subgraph BTP["Serviços BTP (provider)"]
        HANA[("HANA Cloud: container provider + 1 HDI container/tenant")]
        OS[("Object Store: t_hash/…")]
        AIC["AI Core Extended (Orchestration)"]
        ALS["Audit Log Service"]
    end
    WZ --> APPS
    AR --> APPS
    APPS -->|"OData"| SRV
    MTX --> HANA
    SRV --> HANA
    JOBS --> HANA
    SRC -->|"pull (conectores)"| JOBS
    EM -->|"CloudEvents"| SRV
    JOBS --> OS
    SRV -.->|"Orchestration"| AIC
    SRV -.->|"@cap-js/audit-logging"| ALS
```

## 7. Decisões de arquitetura (ADRs)

O índice autoritativo — com status, títulos e as **Arquivadas** — vive em [adr/README.md §5](adr/README.md); esta seção é o mapa de leitura. Todas as decisões abaixo estão **Aceitas**. Decisão substituída sai do diretório ativo para [`adr/archived/`](adr/archived/) no mesmo ato da marcação de Status (README §4), e este documento passa a citar o sucessor.

Herdados do `mav-cap-template` (chegaram com a F0):

- [ADR-0001](adr/ADR-0001-metodologia-plan-prompt-dt.md) — Metodologia PLAN/PROMPT/DT
- [ADR-0002](adr/ADR-0002-apps-ui5-em-shell-separado.md) — Apps UI5 em shell separado

Decididos no PLAN master e materializados na F0:

- [ADR-0006](adr/ADR-0006-canal-de-notificacao.md) — canal de notificação: e-mail central do provider como default
- [ADR-0007](adr/ADR-0007-operacao-provider-sem-servico-interno.md) — operação do provider sem serviço interno
- [ADR-0008](adr/ADR-0008-isolamento-object-store-por-prefixo.md) — isolamento no Object Store por prefixo de tenant
- [ADR-0009](adr/ADR-0009-artefato-dual-e-retencao-por-tier.md) — artefato dual e retenção por tier
- [ADR-0010](adr/ADR-0010-fronteira-de-acao-da-ia.md) — fronteira de ação da IA (Plano A/B) e governança agêntica
- [ADR-0011](adr/ADR-0011-consumo-de-ia-via-orchestration.md) — consumo de IA via Orchestration, hospedagem MAV/BYO, RG por tenant
- [ADR-0012](adr/ADR-0012-grounding-gerenciado-vs-corpus.md) — grounding gerenciado × acervo de extração
- [ADR-0013](adr/ADR-0013-ui-hibrida-work-zone.md) — UI híbrida com Work Zone como entrada principal
- [ADR-0014](adr/ADR-0014-hana-cloud-e-cds-mtxs.md) — SAP HANA Cloud + cds-mtxs (um HDI container por tenant)
- [ADR-0024](adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) — matrizes de regras como unidade de ativação (modelo do Sentinel; substitui o ADR-0015)
- [ADR-0016](adr/ADR-0016-job-orchestration-unica.md) — Job Orchestration única (política fora da fila)
- [ADR-0017](adr/ADR-0017-porta-de-eventos-event-mesh.md) — porta de eventos push via Event Mesh
- [ADR-0018](adr/ADR-0018-auditoria-via-cap-audit-logging.md) — auditoria via @cap-js/audit-logging + @PersonalData

Decididos nas frentes seguintes:

- [ADR-0020](adr/ADR-0020-validacao-em-duas-camadas-sem-qas.md) — validação em duas camadas: sqlite local + DEV com HANA como gate (sem QAS)
- [ADR-0021](adr/ADR-0021-unidade-comercial-credito-unico.md) — unidade comercial: crédito único e pacotes pré-pagos
- [ADR-0022](adr/ADR-0022-content-packs-built-in-sync-e-copia.md) — content packs built-in: imutáveis no tenant, sync automático e customização por cópia
- [ADR-0023](adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) — destinations de sistema-fonte na subaccount do TENANT, resolução tenant-aware

## Fontes normativas

- [PLAN_CTX_MASTER.md](../work/PLAN_CTX_MASTER.md) — PLAN master do produto: fonte de toda afirmação técnica deste documento
- [POSICIONAMENTO_MERCADO.md](../business/POSICIONAMENTO_MERCADO.md) — posicionamento de mercado e dor resolvida (visão de negócio; nomes públicos dos pilares)
- `docs/architecture/adr/` — registro de decisões (chega com a instanciação do template, F0)
- `docs/standards/*.md` — normas de backend, frontend, testes e pitfalls (F0; as lições L1–L10 do PLAN §1.4 entram em `pitfalls.md`)
