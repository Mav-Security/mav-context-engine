# Índice da documentação

Mapa de toda a pasta `docs/`, agrupado por subpasta, com título e resumo extraídos automaticamente de cada documento.

> **GERADO por scripts/gen-index.js — não editar à mão.** Para atualizar, rode `npm run gen:index`. O CI acusa defasagem via `npm run lint:docs`.

## docs/

- [Onboarding — os 5 minutos antes de editar qualquer coisa](ONBOARDING.md) — Roteiro mínimo para humanos e agentes antes da primeira edição: ordem de leitura, como rodar testes e lints e o ciclo PLAN→PROMPT→DT resumido.
- [Roteiro de Implementação — MAV Context Engine](ROTEIRO_IMPLEMENTACAO.md) — Roteiro operacional do portfólio F0–F8 e do trilho IA-F\*: o ciclo por frente, papéis, pré-requisitos, passos concretos e o gate final de validação.

## docs/api/

- [Contrato de Erro](api/00_Contrato_de_Erro.md) — Envelope de erro padronizado e transversal a todos os serviços do backend: estrutura do payload, códigos estáveis, resolução de idioma e exemplos.
- [Motor de Regras (MainService)](api/01_Motor_de_Regras.md) — Contrato do serviço que cadastra fontes, escreve regras, publica versões imutáveis, simula e instala content packs — a superfície OData V4 do produto na F2.
- [Ingestão e Fontes (F4)](api/02_Ingestao_e_Fontes.md) — Contrato da ingestão pull: como uma fonte vira eventos consultáveis — destination BTP com `MAV.*` na subaccount do próprio tenant (ADR-0023), janela por watermark, orçamento por página e o **vocabulário canônico de `eventType`** que os content packs casam.
- [Classificação e Notificação (F5)](api/03_Classificacao_e_Notificacao.md) — Contrato do que acontece **depois** do evento ingerido: classificação contra regras publicadas, cooldown, digest por e-mail com prova real de entrega — e o ciclo de vida do conteúdo gerenciado pela MAV (ADR-0022).
- [Guia editorial — docs/api](api/guide.md) — Contrato editorial para criar, revisar e manter a documentação dos serviços expostos pelo backend CAP do projeto.

## docs/architecture/

- [Visão Geral da Arquitetura — MAV Context Engine](architecture/OVERVIEW.md) — Arquitetura-alvo do MAV Context Engine: módulos, fluxos, isolamento por tenant e integrações BTP, conforme o PLAN master (baseline greenfield).

## docs/architecture/adr/

- [ADR-0001 — Metodologia PLAN/PROMPT/DT](architecture/adr/ADR-0001-metodologia-plan-prompt-dt.md) — Todo trabalho de mudança segue o ciclo PLAN (decisão) → PROMPT (execução) → registro de dívida técnica, com DoD de três portas e git fora do processo.
- [ADR-0002 — Apps UI5 em shell separado](architecture/adr/ADR-0002-apps-ui5-em-shell-separado.md) — Apps UI5/Fiori vivem em repositórios shell próprios, com approuter e deploy independentes; o repositório CAP contém apenas modelo e serviços.
- [ADR-0006 — Canal de notificação: e-mail central do provider como default](architecture/adr/ADR-0006-canal-de-notificacao.md) — O resumo periódico sai por Mail Destination central do provider (zero-config); ANS e destination própria do tenant são modos avançados; SENT exige prova real.
- [ADR-0007 — Operação do provider sem serviço interno](architecture/adr/ADR-0007-operacao-provider-sem-servico-interno.md) — Não existe serviço/shell "/internal": provisionamento é automático (mtxs + hooks), a trilha é o ProvisioningLog e a operação do provider usa scripts e runbooks.
- [ADR-0008 — Isolamento no Object Store por prefixo de tenant](architecture/adr/ADR-0008-isolamento-object-store-por-prefixo.md) — Bucket único do provider com prefixo obrigatório por tenant, ponto único de montagem de chave, posse verificada antes de assinar/apagar e listagem sempre escopada.
- [ADR-0009 — Extração com artefato dual e retenção por tier](architecture/adr/ADR-0009-artefato-dual-e-retencao-por-tier.md) — Cada extração produz dois artefatos da mesma execução — planilha classificada (evidência) e NDJSON bruto (corpus) — com retenção própria por tier e registry-first.
- [ADR-0010 — Fronteira de ação da IA (Plano A/B) e governança agêntica](architecture/adr/ADR-0010-fronteira-de-acao-da-ia.md) — A IA age apenas dentro do próprio produto (Plano A), sob Change Gate assimétrico; nos sistemas conectados (Plano B) o acesso é somente leitura — para toda a aplicação.
- [ADR-0011 — Consumo de IA via Orchestration, hospedagem MAV e resource group por tenant](architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md) — Toda inferência passa pelo Orchestration do SAP AI Core (conta MAV, plano Extended); BYO AI Core é exceção contratada; resource group por tenant com marco de cota.
- [ADR-0012 — Grounding gerenciado × corpus de extração](architecture/adr/ADR-0012-grounding-gerenciado-vs-corpus.md) — Vector store é o grounding gerenciado do Orchestration (só conhecimento estável); o corpus NDJSON alimenta ML supervisionado; eventos e evidências nunca são vetorizados.
- [ADR-0013 — UI híbrida com Work Zone como entrada principal](architecture/adr/ADR-0013-ui-hibrida-work-zone.md) — Apps Fiori Elements + freestyle no HTML5 App Repository, expostos como content provider do SAP Build Work Zone; approuter standalone permanece como fallback sem fork.
- [ADR-0014 — SAP HANA Cloud + cds-mtxs (um HDI container por tenant)](architecture/adr/ADR-0014-hana-cloud-e-cds-mtxs.md) — Persistência em HANA Cloud com multitenancy padrão do CAP: o sidecar cds-mtxs provisiona um HDI container por tenant; substitui o ADR-0003 (PostgreSQL).
- [ADR-0016 — Job Orchestration única (política fora da fila)](architecture/adr/ADR-0016-job-orchestration-unica.md) — Uma tabela Jobs e uma lib de fila (claim/lease/fencing/reaper) para todos os kinds; regra de negócio vive nos services, nunca na mecânica da fila.
- [ADR-0017 — Porta de eventos push via SAP Event Mesh](architecture/adr/ADR-0017-porta-de-eventos-event-mesh.md) — Além dos conectores pull, o produto recebe eventos por push (Event Mesh/CloudEvents) — as duas portas convergem no mesmo pipeline Normalize→Classify.
- [ADR-0018 — Auditoria e dados pessoais via @cap-js/audit-logging](architecture/adr/ADR-0018-auditoria-via-cap-audit-logging.md) — Dados pessoais anotados com @PersonalData e trilha oficial pelo plugin @cap-js/audit-logging no SAP Audit Log Service (premium); o change log de domínio permanece à parte.
- [ADR-0020 — Validação em duas camadas: suíte sqlite local + DEV com HANA como gate definitivo (sem QAS)](architecture/adr/ADR-0020-validacao-em-duas-camadas-sem-qas.md) — Suíte local/CI roda em sqlite; 100% da validação de motor e arquitetura acontece no DEV (HANA real) pós-deploy, por frente; não há ambiente QAS — decisão do operador.
- [ADR-0021 — Unidade comercial: crédito único, pacotes pré-pagos e o que cada modo de IA cobra](architecture/adr/ADR-0021-unidade-comercial-credito-unico.md) — O cliente vê uma moeda só (crédito), comprável em pacotes pelo self-checkout da SAP Store; internamente os contadores seguem separados e cada modo de IA define o que o crédito cobre.
- [ADR-0022 — Content packs built-in permanentes: imutáveis no tenant, sync automático e customização por cópia](architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) — Conteúdo managed vive no repo do produto (built-in, permanente); tenant recebe updates por política `pack-sync`, customiza só por cópia, e todo update vira RuleVersion local.
- [ADR-0023 — Destinations de sistema-fonte vivem na subaccount do TENANT (substitui ADR-0019)](architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) — Cada assinante cadastra as destinations das próprias fontes na própria subaccount; o produto as resolve tenant-aware (`iss`/JWT), com fallback ao provider PROIBIDO para fontes.
- [ADR-0024 — Matrizes de regras como unidade de ativação (modelo do Sentinel; substitui ADR-0015)](architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) — Reintroduz a camada de matrizes espelhando o modelo provado do Sentinel: regra é DEFINIÇÃO de catálogo; o que se ativa, versiona, publica e reporta é a MATRIZ.
- [ADRs — Registro de Decisões de Arquitetura](architecture/adr/README.md) — Regras do registro de decisões: numeração sequencial, formato fixo, imutabilidade após aceite e substituição por ADR novo.
- [TEMPLATE_ADR — Esqueleto copiável de ADR](architecture/adr/TEMPLATE_ADR.md) — Esqueleto copiável de ADR: copie tudo abaixo da linha horizontal para `ADR-NNNN-<slug>.md` neste diretório e preencha os marcadores.

## docs/architecture/adr/archived/

- [ADR-0003 — PostgreSQL como banco de dados](architecture/adr/archived/ADR-0003-postgresql-como-banco.md) — O banco de produção é PostgreSQL no BTP, acessado pelo plugin oficial @cap-js/postgres; testes rodam com SQLite em memória.
- [ADR-0015 — Modelo de dados limpo (Rules/RuleVersions; sem OrgUnits nem matrizes)](architecture/adr/archived/ADR-0015-modelo-de-dados-limpo.md) — O modelo nasce sem hierarquia organizacional, sem camada de matrizes e sem discriminador de tenant: o container é a fronteira; regras têm versões imutáveis nativas.
- [ADR-0019 — Cadastro de sistema-fonte exclusivamente via BTP Destinations](architecture/adr/archived/ADR-0019-fontes-via-btp-destinations.md) — Conexão de sistema-fonte vive só na BTP Destination (Additional Properties `MAV.*`); o produto não tem tela/CRUD de conexão — `Sources` guarda ponteiro + estado.

## docs/business/

- [Go-to-market via SAP Store — pendências, riscos de "não" e perguntas abertas](business/GTM_PENDENCIAS_E_RISCOS.md) — Consolidação da análise de canal: o que já está verificado sobre vender pela SAP Store, os análogos de mercado que provam o formato, o modelo comercial de créditos, as definições que faltam tomar, as perguntas que só a SAP responde e o mapa dos riscos de "não" do comprador — com foco em cliente internacional.
- [MAV Context Engine — Posicionamento de mercado](business/POSICIONAMENTO_MERCADO.md) — Posicionamento e dor resolvida: monitoramento inteligente da operação SAP — ler, normalizar, classificar, analisar e copiloto — simples de assinar, pronto em minutos, vendido do jeito SAP: self-service pela SAP Store, do tier gratuito ao consumo medido.
- [Business — análises de negócio e go-to-market](business/README.md) — Documentos puramente de consulta e análise de negócio (posicionamento, canal, pricing, riscos comerciais): não são normativos para engenharia e nenhum PLAN/PROMPT depende deles.

## docs/debt/

- [Dívidas Pendentes — view de trabalho por criticidade](debt/DIVIDAS_PENDENTES.md) — Índice priorizado das DTs em que dá para trabalhar, mais crítica no topo; o detalhe completo de cada uma vive na CONSOLIDADA.
- [Dívidas Represadas — trabalho deliberadamente adiado por gatilho externo](debt/DIVIDAS_REPRESADAS.md) — Recorte das DTs cuja execução hoje seria prematura ou impossível, cada uma com a condição de disparo conferível que a destrava.
- [Dívida Técnica — Registro Consolidado](debt/DIVIDA_TECNICA_CONSOLIDADA.md) — Registro canônico e fonte de verdade de todas as DTs ativas do projeto: descrição completa, arquivos, decisões e histórico de cada uma.
- [Dívida técnica — porta de entrada](debt/README.md) — Mapa dos registries de dívida técnica: o que está aberto, como fechar com prova e onde vive o histórico.

## docs/operations/runbooks/

- [Runbooks operacionais](operations/runbooks/README.md) — Contrato editorial dos runbooks: cada procedimento documenta sintoma, diagnóstico, ação e verificação com comandos concretos e output esperado.
- [RUNBOOK — ambiente DEV em HANA Cloud free tier (us10-001)](operations/runbooks/RUNBOOK_DEV_HANA_FREE.md) — > Operação do ambiente de DEV do MAV Context Engine: religamento diário do HANA,

## docs/process/

- [CHANGELOG da metodologia](process/CHANGELOG.md) — Registro versionado da evolução da metodologia PLAN/PROMPT/DT deste template; cada entrada espelha o valor do arquivo `TEMPLATE_VERSION` na raiz.
- [DT_GUIDE — Ciclo de vida da dívida técnica](process/DT_GUIDE.md) — Guia normativo de como registrar, priorizar, represar e fechar dívida técnica (DT): estados, transições, formatos de entrada e a regra remover-não-tachar.
- [Guia de criação de PLAN](process/PLAN_GUIDE.md) — Como escrever um documento PLAN — o registro de decisão arquitetural que precede toda execução — cobrindo backend CAP e, condicionalmente, apps UI5.
- [Guia de Criação de PROMPT](process/PROMPT_GUIDE.md) — Guia unificado backend+frontend para redigir PROMPTs — o roteiro de execução derivado de um PLAN aprovado, validado em camadas estática e runtime.

## docs/process/templates/

- [TEMPLATE_GUIDE — Esqueleto de guia-receita](process/templates/TEMPLATE_GUIDE.md) — Esqueleto copiável para guias-receita: documentos que ensinam a estender o sistema num ponto de extensão previsto (novo provedor, novo tipo, novo módulo).
- [TEMPLATE — PLAN](process/templates/TEMPLATE_PLAN.md) — Esqueleto copiável de PLAN: copie para `docs/work/PLAN_<DOMINIO>_<SLUG>.md`, substitua os `<PLACEHOLDERS>` e apague o que não se aplica.
- [TEMPLATE — PROMPT (Formato B)](process/templates/TEMPLATE_PROMPT.md) — Esqueleto copiável de PROMPT Formato B: 7 Diretivas fixas, ETAPA 0 bloqueadora, validação Estática+Runtime e etapa final de sincronização de registries.

## docs/runtime/

- [Guia editorial — docs/runtime](runtime/guide.md) — Contrato editorial para documentar componentes de execução em background: workers standalone, schedulers in-process e afins.
- [Runtime — fila única de orquestração (`srv/lib/job-queue.js` + `srv/worker/`)](runtime/job-queue.md) — > Categoria **A — worker standalone** (guide.md §6.2): app CF próprio
- [Runtime — ciclo de vida SaaS e purge-sweep (`mtx/sidecar/lib/lifecycle.js`)](runtime/lifecycle.md) — > Categoria **B — scheduler in-process** (guide.md §6.3) rodando no **sidecar mtxs**

## docs/standards/

- [Padrões de Backend CAP](standards/cap-backend.md) — Normas de organização de `srv/`, handlers, validação server-side, i18n, modelo CDS, autorização e acesso a banco para o backend CAP (Node.js) deste repositório.
- [Armadilhas conhecidas (pitfalls)](standards/pitfalls.md) — Catálogo versionado das armadilhas genéricas de CAP, PostgreSQL, Cloud Foundry/BTP, UI5 e processo — cada item no formato Sintoma → Causa → Regra prática.
- [Padrões de teste](standards/testing.md) — Pirâmide de testes do projeto, contrato de saída 0/42/FAIL das suítes e receita para criar e rodar suítes novas com `npm test`.
- [Padrões UI5/Fiori (Frontend)](standards/ui5-frontend.md) — Normas obrigatórias para apps SAPUI5/Fiori: estrutura, manifest, i18n desde o dia 1, integração com shell/FLP e pipeline de build servido de `dist/`.

## docs/work/

- [PLAN — MAV Context Engine: produto greenfield SAP-first (master do portfólio)](work/PLAN_CTX_MASTER.md) — **Produto:** **MAV Context Engine** — *AI-powered contextualization, classification and analysis for SAP data.* Os cinco pilares (Connect · **Normalize** · Classify · Analyze · **Copilot**) e a arquitetura estão em `docs/architecture/OVERVIEW.md`; o posicionamento de mercado e a dor resolvida, em `docs/business/POSICIONAMENTO_MERCADO.md`; este PLAN é a decisão de engenharia que os realiza.
- [PLAN — Matrizes de regras como unidade de ativação (implementação do ADR-0024, modelo do Sentinel)](work/PLAN_CTX_MATRIZES.md) — **TL;DR:** Reintroduzir a camada de matrizes no motor — a MATRIZ (conjunto nomeado de regras) passa a ser o que se ativa, versiona, publica, vincula a fontes e aparece em relatório; a regra vira definição de catálogo, inerte fora de matriz publicada e ativa. Espelho do modelo provado do Sentinel (`RuleMatrices`/`MatrixRules`/`MatrixVersions`/`DestinationMatrices`, snapshot-only), adaptado: sem orgUnit (container = tenant), liveness lida ao vivo, "sem vínculo de fonte = todas". Packs instalam COMO matriz gerenciada; `ContentPacks.enabled`/`setPackEnabled`/`copyContentPack`/`RuleSources` morrem. Fecha a DT-CTX-ATIVACAO-UNIDADE-01 (opção A, escolhida pelo operador).
- [PROMPT — Matrizes de regras como unidade de ativação (ADR-0024)](work/PROMPT_CTX_MATRIZES.md) — **Ref:** PLAN_CTX_MATRIZES.md (fonte da verdade — este PROMPT executa, não re-decide); ADR-0024; referência de implementação (leitura obrigatória, nunca import): `sentinel/db/schema.cds:44-160,346-385`, `sentinel/srv/lib/apply-rules-service-handlers.js:1583-1900`, `sentinel/srv/lib/matrix-resolver.js`, `sentinel/srv/lib/rule-snapshot-loader.js`.
- [Trabalho em execução — pares PLAN/PROMPT](work/README.md) — Onde vivem os pares PLAN/PROMPT em andamento, como nomeá-los e quando (e como) eles são arquivados em `done/`.

## docs/work/done/

- [work/done/](work/done/) — 15 arquivo(s) concluído(s): pares PLAN/PROMPT arquivados e DTs resolvidas (histórico, não indexado individualmente).

_59 documento(s) indexado(s) + 15 arquivado(s) em docs/work/done/._
