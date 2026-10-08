# Visão Geral da Arquitetura — MAV Context Engine

Arquitetura-alvo do MAV Context Engine: módulos, fluxos, isolamento por tenant e integrações BTP, conforme o PLAN master (baseline greenfield).

> **Estado deste documento:** a arquitetura descrita aqui é a **decidida** no PLAN master ([PLAN_CTX_MASTER.md](../work/PLAN_CTX_MASTER.md), Revisão 5 — **greenfield**, Status: **Planejado**, aprovado pelo operador em 2026-08-05) e **ainda não está implantada** — não existe código nem serviço BTP provisionado; o repositório backend hoje contém apenas estes documentos, e a instanciação do template na frente **F0** não pode sobrescrevê-los. O produto é construído **do zero pelo caminho pavimentado da SAP**; os repos `sentinel`/`sentinel-shell` são referência funcional e catálogo de lições (PLAN §1.4), nunca fonte de código. Os demais documentos citados como caminho (`docs/architecture/adr/`, `docs/standards/`, `docs/process/`) chegam com a instanciação do template em F0, por isso aparecem como texto, não como link.

## 0. Identidade do produto

*(seção acrescentada ao esqueleto do template, que numera a partir de "1. Contexto de negócio".)*

**Nome:** MAV Context Engine — **Tagline:** *AI-powered contextualization, classification and analysis for SAP data.*

O MAV Context Engine lê dados de diversas fontes SAP, converte as informações para um modelo comum, adiciona contexto e aplica regras de classificação. Recursos de inteligência artificial e machine learning ampliam a análise, com **motor de IA embarcado** — inferência operada pela MAV, rodando de forma contínua e autônoma em segundo plano ([ADR-0037](adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md)). O copiloto embutido é a experiência de base; o Joule e os agentes do cliente alcançam **esse mesmo motor** por canal de exposição (A2A/MCP), sem sediar a inteligência.

| Pilar | O que é | Como se realiza nesta arquitetura (1 frase) | Onde está no roadmap |
|---|---|---|---|
| **Connect** | Leitura de diversas fontes SAP (BTP e S/4HANA) | Conectores pull por API outbound (`AUDITLOG` no MVP) **e** porta push via SAP Event Mesh — **a única porta S/4** ([ADR-0029](adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md): sem Cloud Connector/túnel) —, sob orçamento de leitura compartilhado por fonte. | MVP: F4; push: F4b |
| **Normalize** | Conversão para o modelo comum, com enriquecimento de contexto | Normalização por conector/tópico persistida em `Events` no container do tenant; o NDJSON bruto da extração preserva o evento íntegro. | MVP: F4; artefato bruto em F6 |
| **Classify** | Categorização por regras e IA | Regras simples com **versões nativas** (`RuleVersions` — histórico, simulação e reversão expostos); o agente cria, edita e opera regras **dentro do próprio produto** sob Change Gate (PLAN §11). | MVP: F2 e F5 (caminho humano); agência governada: IA-F4..IA-F6; classificação em runtime segue determinística |
| **Analyze** | Machine learning e análises | Resumo periódico por e-mail/ANS e planilha classificada; explicação, sumarização e narrativa via AI Core/Orchestration; o corpus NDJSON ancora o aprendizado de máquina. | MVP: F5 e F6; IA: explicação/narrativa em IA-F1/IA-F2; ML sobre corpus como eixo próprio (PLAN §10) |
| **Copilot** | Interação por LLM sobre o motor embarcado, alcançável também por canal de terceiro | **Motor de IA embarcado é o produto** ([ADR-0037](adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md)): copiloto embutido na UI é a linha de base (explicação de achado, consulta em linguagem natural validada); Joule, catálogo de agentes da SAP e agentes do cliente são **canal** sobre o mesmo motor — A2A/BYOA (o produto expõe endpoint de agente e é orquestrado de fora) e MCP (ferramentas para o agente do cliente), com paridade de capacidade e o mesmo Change Gate. | Copiloto embutido: IA-F1/IA-F3; canal A2A/BYOA + Joule: IA-F7; MCP com recorte conservador: IA-F8 |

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
- **Motor de IA próprio, alcançável por qualquer canal** — a inteligência é embarcada e roda continuamente em segundo plano, sem depender de turno conversacional nem de o cliente licenciar copilot de terceiro; Joule, catálogo de agentes e agentes do cliente chegam a ela por A2A/MCP, com paridade de capacidade e governança única (ADR-0037).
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
| Capacidades de IA | Explicação de achado, conversa sobre um recorte e narrativa de evidência, pela porta única do Orchestration. | este repo — `srv/lib/ai/`, `srv/ai/prompts/` | [ai-capabilities.md](../standards/ai-capabilities.md) · [inventário](../ai/INVENTARIO.md) |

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
| SAP AI Core (Extended) / Orchestration / GenAI Hub | **Motor de IA embarcado** — toda inferência via Orchestration, nunca endpoint direto (ADR-0011); é aqui que a inteligência do produto vive (ADR-0037) | conta da MAV; resource group por tenant | Hospedagem MAV é o padrão; BYO como exceção contratada; tokens medidos com teto e degradação (PLAN §11.3). Como a camada funciona de ponta a ponta, o que foi medido e as limitações: [camada-de-ia.md](camada-de-ia.md) |
| Joule / Joule Studio | **Canal** — copilot do cliente alcançando o motor do produto por A2A/BYOA (endpoint de agente do produto, orquestrado de fora) e por skills sobre as APIs OpenAPI | destination OAuth2 CC no tenant do cliente | Instância sempre do cliente; **aditivo e opcional** — o motor não depende de o cliente licenciar Joule (ADR-0037 regra 5); fase IA-F7 |
| SAP AI Agent Hub (catálogo de agentes) | **Canal de distribuição e governança** — registro do agente do produto no catálogo, descoberta pelo cliente, governança unificada pelo lado dele | registro do agente A2A do produto | Catálogo, não camada de inteligência (ADR-0037 regra 2); reusa o endpoint A2A da IA-F7, custo incremental de superfície |
| Protocolo MCP (ferramentas para agentes) | **Canal** — o agente do próprio cliente usa as capacidades do produto como ferramentas | servidor MCP do produto | Recorte conservador: geração por completo, do agêntico só autoria e simulação (PLAN §11.5); fase IA-F8 |
| SAP Business Accelerator Hub / SAP Store / PartnerEdge | APIs publicadas, certificação (framework ICC novo) e listagem | — | F8; termos comerciais são premissa externa |

## 6. Diagrama de visão geral

```mermaid
flowchart LR
    subgraph CLIENTE["Subaccount do cliente"]
        WZ["SAP Build Work Zone (content provider — entrada principal)"]
        SRC["Fontes SAP: BTP por API (pull) + S/4 por eventos — somente leitura, sem túnel (ADR-0029)"]
        EM["SAP Event Mesh (push)"]
        AGT["Joule / agente do próprio cliente (canal)"]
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
    HUB["SAP AI Agent Hub (catálogo de agentes da SAP)"]
    WZ --> APPS
    AR --> APPS
    APPS -->|"OData"| SRV
    AGT -->|"A2A/BYOA + MCP (produto como servidor)"| SRV
    MTX --> HANA
    SRV --> HANA
    JOBS --> HANA
    SRC -->|"pull (conectores)"| JOBS
    EM -->|"CloudEvents"| SRV
    JOBS --> OS
    SRV -.->|"Orchestration"| AIC
    SRV -.->|"registro do agente A2A"| HUB
    SRV -.->|"@cap-js/audit-logging"| ALS
```

O sentido das setas do canal é a decisão desenhada: `AGT` **chama** o `SRV`, e nunca existe aresta de canal para o `AIC` — a inteligência fica no motor, o canal só alcança o produto ([ADR-0037](adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md), regras 2 e 4). O catálogo de agentes fica fora da subaccount do cliente porque é catálogo da SAP: o produto se registra nele; o cliente descobre por lá.

## 7. Decisões de arquitetura (ADRs)

Esta seção é o **mapa de roteamento**: ache a linha cuja pergunta é a sua e abra **só** aquela ADR. O índice autoritativo — com status, títulos completos e as **Arquivadas** — vive em [adr/README.md §5](adr/README.md). Todas as decisões abaixo estão **Aceitas**, exceto onde a coluna indica. Decisão substituída sai do diretório ativo para [`adr/archived/`](adr/archived/) no mesmo ato da marcação de Status (README §4), e este documento passa a citar o sucessor.

⚠️ marca a ADR que **só se lê junto com a seção `## Observações`** — nela um adendo posterior restringe ou reescreve parte do que a Decisão enuncia.

| Domínio | Pergunta que a ADR responde | ADR |
|---|---|---|
| **Processo** | Como uma mudança nasce, executa e fecha? | [0001](adr/ADR-0001-metodologia-plan-prompt-dt.md) |
| | Onde uma mudança é validada, se não existe QAS? | [0020](adr/ADR-0020-validacao-em-duas-camadas-sem-qas.md) |
| **Tenancy e dados** | Onde os dados de cada tenant vivem e como se isolam? | [0014](adr/ADR-0014-hana-cloud-e-cds-mtxs.md) |
| | Como os arquivos de um tenant se isolam fora do banco? | [0008](adr/ADR-0008-isolamento-object-store-por-prefixo.md) |
| | Um identificador natural vira constraint no banco ou regra de service? | [0030](adr/ADR-0030-unicidade-de-identificadores-naturais-constraint-x-politica.md) |
| | Em que idioma o banco grava e onde a tradução acontece? | [0032](adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md) |
| **Ingestão e fontes** | Como um evento entra sem o produto consultar a fonte? | ⚠️ [0017](adr/ADR-0017-porta-de-eventos-event-mesh.md) |
| | De quem é a credencial da fonte e onde ela é cadastrada? | ⚠️ [0023](adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) |
| | Como as fontes se agrupam e o que o catálogo oferece ao cliente? | ⚠️ [0027](adr/ADR-0027-sistemas-como-ancora-de-fontes.md) |
| | Fonte que expõe estado corrente (não log) vira evento como? | [0028](adr/ADR-0028-conectores-de-estado-transicao-e-heartbeat.md) *(Proposta)* |
| | O produto pode alcançar rede interna do cliente? | [0029](adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) |
| **Motor de regras** | O que se ativa, versiona e publica — a regra ou o conjunto? | [0024](adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) |
| | Como a regra é **escrita** e armazenada? | [0033](adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) |
| | Que **campos** uma regra pode endereçar? | [0034](adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md) |
| | Como manter o motor independente da origem e adicionar adaptadores sem editar consumidores? | [0039](adr/ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md) — Proposta |
| | Como se **conta** ocorrência dentro de uma janela? | ⚠️ [0035](adr/ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md) |
| | Como essa contagem fica **exata** sob concorrência e reprocessamento? | [0036](adr/ADR-0036-contagem-exactly-once-livro-de-contribuicoes.md) |
| **Execução em background** | Como qualquer trabalho assíncrono é enfileirado e executado? | [0016](adr/ADR-0016-job-orchestration-unica.md) |
| **Notificação** | Por onde o aviso sai e o que prova que ele saiu? | [0006](adr/ADR-0006-canal-de-notificacao.md) |
| | Que aparência o e-mail tem e quem controla isso? | [0025](adr/ADR-0025-template-de-notificacao-gerenciado.md) |
| | De quanto em quanto tempo o resumo é enviado? | [0026](adr/ADR-0026-cadencia-de-digest-por-matriz.md) |
| **Evidência** | O que uma extração produz e por quanto tempo fica guardado? | ⚠️ [0009](adr/ADR-0009-artefato-dual-e-retencao-por-tier.md) |
| **IA** | O que a IA pode fazer — e onde ela nunca age? | ⚠️ [0010](adr/ADR-0010-fronteira-de-acao-da-ia.md) |
| | Por onde a inferência passa e quem paga por ela? | [0011](adr/ADR-0011-consumo-de-ia-via-orchestration.md) |
| | O que é vetorizado e o que nunca pode ser? | [0012](adr/ADR-0012-grounding-gerenciado-vs-corpus.md) |
| | A inteligência é nossa ou do copiloto do cliente? | [0037](adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md) |
| | Quem guarda o diálogo do copiloto e o que cada turno registra? | [0038](adr/ADR-0038-conversa-persistida-turno-deterministico.md) |
| **UI** | Onde os apps de interface vivem e como são entregues? | [0002](adr/ADR-0002-apps-ui5-em-shell-separado.md) |
| | Por onde o usuário entra no produto? | [0013](adr/ADR-0013-ui-hibrida-work-zone.md) |
| **Comercial e conteúdo** | Em que unidade o cliente compra e o que ela cobre? | [0021](adr/ADR-0021-unidade-comercial-credito-unico.md) |
| | Onde o consumo é apurado e o que decide se ele é cobrado? | [0040](adr/ADR-0040-apuracao-de-consumo-nas-fronteiras-de-execucao.md) |
| | Como conteúdo pronto da MAV chega e se atualiza no tenant? | [0022](adr/ADR-0022-content-packs-built-in-sync-e-copia.md) |
| **Operação** | Como o provider opera sem console próprio? | [0007](adr/ADR-0007-operacao-provider-sem-servico-interno.md) |
| | Onde fica a trilha oficial e como dado pessoal é tratado? | [0018](adr/ADR-0018-auditoria-via-cap-audit-logging.md) |

### 7.1 Roteiros de cluster

Três grupos costumam ser abertos em bloco. Não abra o bloco: use o roteiro e vá direto na certa.

- **Motor de regras** — `0024` = o que se ativa · `0033` = como a regra é escrita · `0034` = que campos ela endereça · `0035` = como se conta numa janela · `0036` = como a contagem fica exata. **Sede da superfície avaliável é a 0034**; a 0033 decide a sintaxe sobre essa superfície, não o que existe nela.
- **IA** — `0010` = o que o agente pode fazer (fronteira e gate) · `0011` = por onde a inferência passa · `0012` = o que entra no índice vetorial · `0037` = onde a inteligência mora e o que é canal. **Sede da governança de ação é a 0010**: canal novo herda o gate dela, nunca reabre a fronteira.
- **Conteúdo gerenciado** — **sede do regime é a [0022](adr/ADR-0022-content-packs-built-in-sync-e-copia.md)** (built-in imutável + sync + customização por cópia); a `0025` aplica o regime ao template de notificação e a `0027` ao catálogo de tipos de sistema. Quem for mexer em qualquer conteúdo gerenciado lê a 0022 primeiro e a aplicação depois.

## Fontes normativas

- [PLAN_CTX_MASTER.md](../work/PLAN_CTX_MASTER.md) — PLAN master do produto: fonte de toda afirmação técnica deste documento
- [POSICIONAMENTO_MERCADO.md](../business/POSICIONAMENTO_MERCADO.md) — posicionamento de mercado e dor resolvida (visão de negócio; nomes públicos dos pilares)
- `docs/architecture/adr/` — registro de decisões (chega com a instanciação do template, F0)
- `docs/standards/*.md` — normas de backend, frontend, testes e pitfalls (F0; as lições L1–L10 do PLAN §1.4 entram em `pitfalls.md`)
- [ai-capabilities.md](../standards/ai-capabilities.md) — arquitetura de referência e governança das capacidades de IA
