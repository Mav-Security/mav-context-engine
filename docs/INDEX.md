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
- [Extração e Evidência (F6)](api/04_Extracao_e_Evidencia.md) — Contrato do que o cliente **leva para fora** do produto: uma janela de eventos vira dois artefatos da mesma execução — planilha classificada para o auditor e NDJSON bruto para o corpus —, gravados sob prefixo obrigatório do tenant, com histórico real por pedido e download por URL assinada auditada.
- [05 — Autorização e onboarding](api/05_Autorizacao_e_Onboarding.md) — Contrato de **papel→operação** do `MainService` e os endpoints que o assistente de onboarding consome. Complementa o contrato de erro e as demais páginas de API desta pasta.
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
- [ADR-0025 — Template de notificação gerenciado por tenant (oficial MAV atualizável + versão própria do cliente)](architecture/adr/ADR-0025-template-de-notificacao-gerenciado.md) — O e-mail de notificação usa um template HTML oficial da MAV (inglês, sincronizado automaticamente) que o cliente pode adotar como está ou substituir por versão própria — a oficial permanece sempre disponível.
- [ADR-0026 — Cadência de digest por matriz (job de notificação por matriz)](architecture/adr/ADR-0026-cadencia-de-digest-por-matriz.md) — Cada matriz pode ter sua própria cadência de envio de digest; a política passa a enfileirar UM job de notificação por matriz elegível, sem interferir nas demais.
- [ADR-0027 — Sistemas como âncora lógica de fontes + catálogo de tipos de sistema](architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md) — Fontes ganham agrupamento opcional por Sistema (entidade por tenant) e o produto passa a embarcar um catálogo versionado de tipos de sistema com fontes recomendadas e guias SAP.
- [ADR-0028 — Conectores de estado: evento sintético por transição + heartbeat quantizado](architecture/adr/ADR-0028-conectores-de-estado-transicao-e-heartbeat.md) — Fonte que devolve estado atual (e não log) passa a sintetizar eventos no próprio conector — transição por comparação com o estado anterior persistido, mais um heartbeat de campos quantizados — com identidade determinística por ciclo.
- [ADR-0029 — Escopo multitenant-only: Cloud Connector proibido, S/4HANA somente via Event Mesh](architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) — O CTX é exclusivamente SaaS multitenant; conexão por túnel (Cloud Connector) é proibida por compliance, S/4 integra só por Event Mesh e a variante dedicada é o Sentinel.
- [ADR-0030 — Unicidade de identificadores naturais: constraint × política](architecture/adr/ADR-0030-unicidade-de-identificadores-naturais-constraint-x-politica.md) — `Sources.destinationName` ganha constraint real de entidade no DDL (409 via hook global); `Systems.name` permanece política de service, com gatilho de promoção registrado.
- [ADR-0032 — Texto canônico em inglês, resolvido na leitura](architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md) — Inglês é o idioma canônico do produto: o banco grava en, o catálogo carrega `{pt, en}` e o service resolve o idioma da tela na leitura.
- [ADRs — Registro de Decisões de Arquitetura](architecture/adr/README.md) — Regras do registro de decisões: numeração sequencial, formato fixo, corpo inalterável após aceite (adendos só na seção Observações) e substituição por ADR novo.
- [TEMPLATE_ADR — Esqueleto copiável de ADR](architecture/adr/TEMPLATE_ADR.md) — Esqueleto copiável de ADR: copie tudo abaixo da linha horizontal para `ADR-NNNN-<slug>.md` neste diretório e preencha os marcadores.

## docs/architecture/adr/archived/

- [ADR-0003 — PostgreSQL como banco de dados](architecture/adr/archived/ADR-0003-postgresql-como-banco.md) — O banco de produção é PostgreSQL no BTP, acessado pelo plugin oficial @cap-js/postgres; testes rodam com SQLite em memória.
- [ADR-0015 — Modelo de dados limpo (Rules/RuleVersions; sem OrgUnits nem matrizes)](architecture/adr/archived/ADR-0015-modelo-de-dados-limpo.md) — O modelo nasce sem hierarquia organizacional, sem camada de matrizes e sem discriminador de tenant: o container é a fronteira; regras têm versões imutáveis nativas.
- [ADR-0019 — Cadastro de sistema-fonte exclusivamente via BTP Destinations](architecture/adr/archived/ADR-0019-fontes-via-btp-destinations.md) — Conexão de sistema-fonte vive só na BTP Destination (Additional Properties `MAV.*`); o produto não tem tela/CRUD de conexão — `Sources` guarda ponteiro + estado.
- [ADR-0031 — Texto de conteúdo gerenciado resolvido na leitura](architecture/adr/archived/ADR-0031-texto-de-conteudo-gerenciado-resolvido-na-leitura.md) — O texto de content pack fica gravado SÓ em pt no container; o service troca por `{pt, en}` do catálogo built-in na leitura, quando o gravado é o pt intocado.

## docs/business/

- [Go-to-market via SAP Store — pendências, riscos de "não" e perguntas abertas](business/GTM_PENDENCIAS_E_RISCOS.md) — Consolidação da análise de canal: o que já está verificado sobre vender pela SAP Store, os análogos de mercado que provam o formato, o modelo comercial de créditos, as definições que faltam tomar, as perguntas que só a SAP responde, o mapa dos riscos de "não" do comprador e a conta do custo interno de comprar — com foco em cliente internacional e a MAV como LTDA brasileira.
- [MAV Context Engine — Posicionamento de mercado](business/POSICIONAMENTO_MERCADO.md) — Posicionamento e dor resolvida: monitoramento inteligente da operação SAP — ler, normalizar, classificar, analisar e copiloto — simples de assinar, pronto em minutos, vendido do jeito SAP: self-service pela SAP Store, do tier gratuito ao consumo medido.
- [Business — análises de negócio e go-to-market](business/README.md) — Documentos puramente de consulta e análise de negócio (posicionamento, canal, pricing, riscos comerciais): não são normativos para engenharia e nenhum PLAN/PROMPT depende deles.

## docs/debt/

- [Dívidas Pendentes — view de trabalho por criticidade](debt/DIVIDAS_PENDENTES.md) — Índice priorizado das DTs em que dá para trabalhar, mais crítica no topo; o detalhe completo de cada uma vive na CONSOLIDADA.
- [Dívidas Represadas — trabalho deliberadamente adiado por gatilho externo](debt/DIVIDAS_REPRESADAS.md) — Recorte das DTs cuja execução hoje seria prematura ou impossível, cada uma com a condição de disparo conferível que a destrava.
- [Dívida Técnica — Registro Consolidado](debt/DIVIDA_TECNICA_CONSOLIDADA.md) — Registro canônico e fonte de verdade de todas as DTs ativas do projeto: descrição completa, arquivos, decisões e histórico de cada uma.
- [Dívida técnica — porta de entrada](debt/README.md) — Mapa dos registries de dívida técnica: o que está aberto, como fechar com prova e onde vive o histórico.

## docs/features/

- [Regras, versões e matrizes](features/01_Regras_Versoes_Matrizes.md) — Como o produto define O QUE monitorar: regras de catálogo com versões imutáveis, ativadas exclusivamente através de matrizes publicadas e ativas.
- [Content packs](features/02_Content_Packs.md) — Pacotes de conteúdo prontos da MAV: regras e matriz gerenciada instaladas no tenant, sincronizadas automaticamente sem sobrescrever as escolhas do cliente.
- [Ingestão e normalização](features/03_Ingestao_e_Normalizacao.md) — Como os registros de auditoria das fontes do cliente entram no produto: varredura por cadência com janela e watermark, orçamento por fonte e evento canônico idempotente.
- [Notificação e digest](features/04_Notificacao_e_Digest.md) — Como o cliente fica sabendo dos achados: digest por matriz na cadência escolhida, cooldown contra repetição, template gerenciado ou próprio e prova de entrega honesta.
- [Extração de evidência](features/05_Extracao_de_Evidencia.md) — Do pedido ao download auditado: o tenant extrai os achados de uma janela como planilha + NDJSON, sob quota diária, com cada download registrado.
- [Guia editorial — docs/features](features/guide.md) — Contrato editorial da documentação funcional por capacidade: o que o produto faz do ponto de vista de quem o usa e opera — a camada entre a visão de negócio e os contratos técnicos.

## docs/operations/incidents/

- [Incidente — federação Work Zone do MAV Context Engine (DEV, 2026-08-12→14)](operations/incidents/2026-08-14-workzone-federation.md) — Dossiê completo da investigação da federação no SAP Build Work Zone: causas encontradas e corrigidas, matriz de conformidade com os guias SAP, experimentos controlados e o defeito remanescente de serving que aguarda resposta da SAP.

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

- [PLAN — F4c (REESCOPADA): observabilidade de ingestão — registry de leitores + watchdog de silêncio](work/PLAN_CTX_CONECTIVIDADE_SCC.md) — > **⚠️ REESCOPO PELA REVISÃO 9 / ADR-0029 (operador, 2026-08-10).** O conector `SCC_MONITOR` desta redação **morreu**: ele lia a Monitoring API do Cloud Connector *pelo próprio túnel* — e o ADR-0029 proíbe túnel para a GA do provider, além de ter removido o `S4_PRIVATE` que este conector existia para vigiar. **O charter novo da frente está no ROTEIRO §4.5c:** (a) registry de leitores — **ENTREGUE em 2026-08-14** pelo par PLAN_CTX_OCP_MOTOR; a medição desta redação (`scan.js:150` com `'AUDITLOG'` literal) **venceu**: hoje `grep -n "'AUDITLOG'" srv/connectors/scan.js` → 0 e `IMPLEMENTED_CONNECTOR_TYPES` deriva de `READERS`. A re-derivação desta frente **não re-planeja o item (a)**; herda dele a guarda de troca de tipo entre dois tipos implementados, que só o 2º leitor torna não-inerte — e (b) **watchdog de silêncio de fonte** (harvest §1.5-⑥ — finding sintético quando fonte `enabled` não produz o que a cadência prevê), + piso 10/15 desacoplado (§0.2, ainda válido) + pack da área `CONNECTIVITY` com regras de silêncio. O corpo abaixo permanece como **material de origem** da re-derivação (as medições §0.1/§0.2 e o desenho do registry sobrevivem; tudo que cita SCC/Monitoring API/ADR-0028 não). O arquivo mantém o nome histórico até a re-derivação.
- [PLAN — Consolidação do front-end do shell: fonte única, paginação, sessão e guards de build/i18n](work/PLAN_CTX_CONSOLIDACAO_FRONT.md) — **TL;DR:** Fechar os 5 gaps de consolidação do shell (`mav-context-engine-shell`) apontados pelo health-check MCE×Sentinel de 2026-08-10/11 (`../temp/healthcheck-mce-vs-sentinel/` — fora do repositório, docs 02/04/06/07): **D1** BaseController com fonte única via `tools/sync-shared.js` (hoje 7 cópias, 7 md5, 206–453 linhas); **D2** helper compartilhado de paginação `@odata.nextLink` com contrato `{rows, truncated}`; **D3** guarda de sessão portada do `sentinel-shell` (interceptores fetch/XHR, diálogo 401 "sessão expirada", discriminador 403-de-sessão × 403-de-negócio, timer de inatividade, banners online/offline) preservando o `api-error` por-request; **D4** guard executável contra `dist/` defasado; **D5** paridade de chaves i18n pt×en como lint. Resultado observável: 1 md5 por módulo compartilhado nos 7 apps, diálogo de recarga em 401 real (e NÃO em 403 de negócio), `node tools/check-*.js` verdes no lint/build.
- [PLAN — Malha de guards de cobertura dirigidos pelo modelo (CSN)](work/PLAN_CTX_GUARDS_COBERTURA.md) — **TL;DR:** Transformar em **teste executável** as sete regras transversais que hoje vivem em prosa: entidade exposta sem classificação de acesso deliberada, action sem `@requires` em array, código de erro sem doc (e doc sem emissor), `@assert.unique` na forma inerte, SDK do Object Store fora do ponto único, env nova sem registro e `srv/service.js` sem suíte própria nem cobertura medida. Cinco suítes novas em `test/lib/` (node puro, contrato 0/42/FAIL), dirigidas pelo **CSN compilado** onde o alvo é modelo e por varredura de fonte com discriminador onde o alvo é JS — no molde da malha que a referência (`sentinel/`) provou em produção, reescrito por harvest (nunca import). Resultado observável: `npm test` roda a **baseline vigente + 5 suítes novas, 0 FAIL** e cada classe de drift acima vira FAIL com mensagem acionável; cobertura c8 aparece no CI como gate **informativo**.
- [PLAN — MAV Context Engine: produto greenfield SAP-first (master do portfólio)](work/PLAN_CTX_MASTER.md) — **Produto:** **MAV Context Engine** — *AI-powered contextualization, classification and analysis for SAP data.* Os cinco pilares (Connect · **Normalize** · Classify · Analyze · **Copilot**) e a arquitetura estão em `docs/architecture/OVERVIEW.md`; o posicionamento de mercado e a dor resolvida, em `docs/business/POSICIONAMENTO_MERCADO.md`; este PLAN é a decisão de engenharia que os realiza.
- [PLAN — Motor de regras M1: fundação da DSL profunda (árvore booleana, operadores, campo-a-campo, validação e catálogo gerado)](work/PLAN_CTX_MOTOR_DSL.md) — **TL;DR:** Trocar a condição única `{field, operator, value}` do avaliador (`srv/lib/rule-evaluator.js:84-124`) por uma **árvore booleana `all`/`any`/`not` recursiva com limites explícitos e semântica fechada** (o motor de referência não tem limite de profundidade nem borda definida), expandir o registry fechado de 6 para os operadores que o corpus real exercita, habilitar **comparação campo-a-campo** (`valueField` — é ela que detecta auto-concessão de privilégio), **validar `when` no backend** com erro tipado que nomeia o nó (fechando o defeito nº 1 da referência: definição quebrada aceita, publicada e silenciosamente inerte) e servir um **catálogo de atributos GERADO** do vocabulário canônico do normalizador — em vez do catálogo manual que drifta. Tudo **aditivo**: as 6 regras do pack baseline, as regras de cliente em colunas discretas e todo snapshot já publicado continuam compilando pelo mesmo caminho. Origem: levantamento de paridade do motor (`../temp/healthcheck-mce-vs-sentinel/08_MOTOR_DE_REGRAS_PARIDADE.md`, fora do repositório) — este PLAN é o **M1** da decomposição de 5 PLANs proposta lá.
- [PLAN — Extensibilidade de app novo no shell: guard `check-apps` das 5 superfícies + guia de wiring](work/PLAN_CTX_OCP_SHELL.md) — **TL;DR:** Fechar o único ponto não-OCP do shell apontado pelo health-check MCE×Sentinel de 2026-08-10/11 (`../temp/healthcheck-mce-vs-sentinel/`, fora do repositório, itens H5–H6): um app novo exige ~10 edições em 7 arquivos mantidas em sincronia **por comentário** (5 superfícies paralelas — rotas do approuter, lista `APPS`, `mta.yaml`, `cdm.json`, tiles do launchpad), e esquecer as duas últimas não quebra build — o app **some da superfície em silêncio**. Entram no repo `mav-context-engine-shell`: (1) `tools/check-apps.js`, guard Node zero-dependência no molde do `check-deps.js` existente, que cruza as 5 superfícies contra `apps/ctx-*` no disco, com allowlist explícita para exceções deliberadas e **self-test por mutação embutido**; amarrado no `npm run lint`; (2) `docs/new-app-guide.md`, o checklist de wiring passo-a-passo que hoje não existe. Resultado observável: remover qualquer entrada de qualquer superfície → `npm run lint` **FAIL nomeando app + superfície + o que falta**; tree atual íntegro → exit 0.
- [Trabalho em execução — pares PLAN/PROMPT](work/README.md) — Onde vivem os pares PLAN/PROMPT em andamento, como nomeá-los e quando (e como) eles são arquivados em `done/`.

## docs/work/done/

- [work/done/](work/done/) — 37 arquivo(s) concluído(s): pares PLAN/PROMPT arquivados e DTs resolvidas (histórico, não indexado individualmente).

_79 documento(s) indexado(s) + 37 arquivado(s) em docs/work/done/._
