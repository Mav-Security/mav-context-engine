# Índice da documentação

Mapa de toda a pasta `docs/`, agrupado por subpasta, com título e resumo extraídos automaticamente de cada documento.

> **GERADO por scripts/gen-index.js — não editar à mão.** Para atualizar, rode `npm run gen:index`. O CI acusa defasagem via `npm run lint:docs`.

## docs/

- [Onboarding — os 5 minutos antes de editar qualquer coisa](ONBOARDING.md) — Roteiro mínimo para humanos e agentes antes da primeira edição: o que ler conforme a tarefa, como rodar testes e lints e o ciclo PLAN→PROMPT→DT resumido.
- [Roteiro de Implementação — MAV Context Engine](ROTEIRO_IMPLEMENTACAO.md) — Roteiro operacional do portfólio F0–F8 e do trilho IA-F\*: o ciclo por frente, papéis, pré-requisitos, passos concretos e o gate final de validação.

## docs/api/

- [Contrato de Erro](api/00_Contrato_de_Erro.md) — Envelope de erro padronizado e transversal a todos os serviços do backend: estrutura do payload, códigos estáveis, resolução de idioma e exemplos.
- [Motor de Regras (MainService)](api/01_Motor_de_Regras.md) — Contrato do serviço que cadastra fontes, escreve regras, publica versões imutáveis, simula e instala content packs — a superfície OData V4 do produto na F2.
- [Ingestão e Fontes (F4)](api/02_Ingestao_e_Fontes.md) — Contrato da ingestão pull: como uma fonte vira eventos consultáveis — destination BTP com `MAV.*` na subaccount do próprio tenant (ADR-0023), janela por watermark, orçamento por página e o **vocabulário canônico de `eventType`** que os content packs casam.
- [Classificação e Notificação (F5)](api/03_Classificacao_e_Notificacao.md) — Contrato do que acontece **depois** do evento ingerido: classificação contra regras publicadas, cooldown, digest por e-mail com prova real de entrega — e o ciclo de vida do conteúdo gerenciado pela MAV (ADR-0022).
- [Extração e Evidência (F6 · F6b)](api/04_Extracao_e_Evidencia.md) — Contrato do que o cliente **leva para fora** do produto: uma janela de eventos vira dois artefatos da mesma execução — planilha classificada para o auditor e NDJSON bruto para o corpus —, gravados sob prefixo obrigatório do tenant, com histórico real por pedido e download por URL assinada auditada. A **F6b** (§12) acrescenta o terceiro artefato, que ninguém pede: o arquivamento **contínuo** do payload cru, que é o que autoriza o expurgo do HANA.
- [05 — Autorização e onboarding](api/05_Autorizacao_e_Onboarding.md) — Contrato de **papel→operação** do `MainService` e os endpoints que o assistente de onboarding consome. Complementa o contrato de erro e as demais páginas de API desta pasta.
- [Crédito e Consumo (F8b)](api/06_Credito_e_Consumo.md) — Contrato da camada comercial da ADR-0021: o cliente vê **uma moeda — crédito** —, o consumo físico vira débito por uma **tabela de pesos versionada**, o saldo é sempre **derivado na leitura**, e a falta dele **espaça a varredura sem nunca parar o produto**.
- [07 — Copiloto de IA](api/07_IA_Copiloto.md) — O `AiAssistService`: explicação de achado em linguagem natural, o Trace Store que registra como cada texto foi produzido e o contrato de skill publicado para canais de agente.
- [Guia editorial — docs/api](api/guide.md) — Contrato editorial para criar, revisar e manter a documentação dos serviços expostos pelo backend CAP do projeto.

## docs/architecture/

- [Visão Geral da Arquitetura — MAV Context Engine](architecture/OVERVIEW.md) — Arquitetura-alvo do MAV Context Engine: módulos, fluxos, isolamento por tenant e integrações BTP, conforme o PLAN master (baseline greenfield).
- [Adaptadores de eventos](architecture/adaptadores-de-eventos.md) — Como uma origem de eventos vive no produto: o descritor que cada uma declara, a composição que deriva dele tudo o que o resto consome, o índice que o build confere, e o caminho de quem acrescenta uma origem nova.
- [Camada de IA](architecture/camada-de-ia.md) — Como a inteligência do produto funciona de ponta a ponta: o que o SAP AI Core é e o que o produto usa dele, a arquitetura escolhida e por quê, o caminho de uma chamada do clique ao modelo, o que foi medido contra a plataforma, as limitações — por decisão, da plataforma e do produto — e como investigar mais a fundo.
- [Catálogo de regras compartilhado](architecture/catalogo-de-regras-compartilhado.md) — Como o conteúdo herdado do catálogo de referência vive no produto: o manifesto que registra cada bloco de definição publicado lá com a razão de estar ou não estar aqui, a curadoria que o classifica, os derivados que saem dele, e as duas guardas que impedem a afirmação de envelhecer sem aviso.

## docs/architecture/adr/

- [ADR-0001 — Metodologia PLAN/PROMPT/DT](architecture/adr/ADR-0001-metodologia-plan-prompt-dt.md) — Todo trabalho de mudança segue o ciclo PLAN (decisão) → PROMPT (execução) → registro de dívida técnica, com DoD de três portas e git fora do processo.
- [ADR-0002 — Apps UI5 em shell separado](architecture/adr/ADR-0002-apps-ui5-em-shell-separado.md) — Apps UI5/Fiori vivem em repositórios shell próprios, com approuter e deploy independentes; o repositório CAP contém apenas modelo e serviços.
- [ADR-0006 — Canal de notificação: e-mail central do provider como default](architecture/adr/ADR-0006-canal-de-notificacao.md) — O resumo periódico sai por Mail Destination central do provider (zero-config); ANS e destination própria do tenant são modos avançados; SENT exige prova real.
- [ADR-0007 — Operação do provider sem serviço interno](architecture/adr/ADR-0007-operacao-provider-sem-servico-interno.md) — Não existe serviço/shell "/internal": provisionamento é automático (mtxs + hooks), a trilha é o ProvisioningLog e a operação do provider usa scripts e runbooks.
- [ADR-0008 — Isolamento no Object Store por prefixo de tenant](architecture/adr/ADR-0008-isolamento-object-store-por-prefixo.md) — Bucket único do provider com prefixo obrigatório por tenant, ponto único de montagem de chave, posse verificada antes de assinar/apagar e listagem sempre escopada.
- [ADR-0009 — Extração com artefato dual e retenção por tier](architecture/adr/ADR-0009-artefato-dual-e-retencao-por-tier.md) — Cada extração produz dois artefatos da mesma execução — planilha classificada ao auditor e NDJSON bruto à máquina — retenção própria por tier e registry-first.
- [ADR-0010 — Fronteira de ação da IA (Plano A/B) e governança agêntica](architecture/adr/ADR-0010-fronteira-de-acao-da-ia.md) — A IA age apenas dentro do próprio produto (Plano A), sob Change Gate assimétrico; nos sistemas conectados (Plano B) o acesso é somente leitura — para toda a aplicação.
- [ADR-0011 — Consumo de IA via Orchestration, hospedagem MAV e resource group por tenant](architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md) — Toda inferência passa pelo Orchestration do SAP AI Core (conta MAV, plano Extended); BYO AI Core é exceção contratada; resource group por tenant com marco de cota.
- [ADR-0012 — Grounding gerenciado × acervo de extração](architecture/adr/ADR-0012-grounding-gerenciado-vs-corpus.md) — Vector store é o grounding gerenciado do Orchestration (só conhecimento estável); o acervo NDJSON de extração treina ML supervisionado; evento e evidência nunca são vetorizados.
- [ADR-0013 — UI híbrida com Work Zone como entrada principal](architecture/adr/ADR-0013-ui-hibrida-work-zone.md) — Apps Fiori Elements + freestyle no HTML5 App Repository, expostos como content provider do SAP Build Work Zone; approuter standalone permanece como fallback sem fork.
- [ADR-0014 — SAP HANA Cloud + cds-mtxs (um HDI container por tenant)](architecture/adr/ADR-0014-hana-cloud-e-cds-mtxs.md) — Persistência em HANA Cloud com multitenancy padrão do CAP: o sidecar cds-mtxs provisiona um HDI container por tenant; substitui o ADR-0003 (PostgreSQL).
- [ADR-0016 — Job Orchestration única (política fora da fila)](architecture/adr/ADR-0016-job-orchestration-unica.md) — Uma tabela Jobs e uma lib de fila (claim/lease/fencing/reaper) para todos os kinds; regra de negócio vive nos services, nunca na mecânica da fila.
- [ADR-0017 — Porta de eventos push via SAP Event Mesh](architecture/adr/ADR-0017-porta-de-eventos-event-mesh.md) — Além dos conectores pull, o produto recebe eventos por push (Event Mesh/CloudEvents) — as duas portas convergem no mesmo pipeline Normalize→Classify.
- [ADR-0018 — Auditoria e dados pessoais via @cap-js/audit-logging](architecture/adr/ADR-0018-auditoria-via-cap-audit-logging.md) — Dados pessoais anotados com @PersonalData e trilha oficial pelo plugin @cap-js/audit-logging no SAP Audit Log Service (premium); o change log de domínio permanece à parte.
- [ADR-0020 — Validação em duas camadas: suíte sqlite local + ambiente integrado com HANA como gate definitivo (sem QAS)](architecture/adr/ADR-0020-validacao-em-duas-camadas-sem-qas.md) — Suíte local/CI roda em sqlite; 100% da validação de motor e arquitetura acontece pós-deploy no ambiente com HANA real; não há terceiro ambiente (QAS).
- [ADR-0021 — Unidade comercial: crédito único, pacotes pré-pagos e o que cada modo de IA cobra](architecture/adr/ADR-0021-unidade-comercial-credito-unico.md) — O cliente vê uma moeda só (crédito), comprável em pacotes pelo self-checkout da SAP Store; internamente os contadores seguem separados e cada modo de IA define o que o crédito cobre.
- [ADR-0022 — Content packs built-in permanentes: imutáveis no tenant, sync automático e customização por cópia](architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) — Conteúdo managed vive no repo do produto (built-in, permanente); tenant recebe updates por política `pack-sync`, customiza só por cópia, e todo update vira RuleVersion local.
- [ADR-0023 — Destinations de sistema-fonte vivem na subaccount do TENANT (substitui ADR-0019)](architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) — Cada assinante cadastra as destinations das próprias fontes na própria subaccount; o produto as resolve tenant-aware (`iss`/JWT), com fallback ao provider PROIBIDO para fontes.
- [ADR-0024 — Matrizes de regras como unidade de ativação (modelo do Sentinel; substitui ADR-0015)](architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) — A camada de matrizes espelha o modelo do Sentinel: regra é DEFINIÇÃO de catálogo; o que se ativa, versiona, publica e reporta é a MATRIZ.
- [ADR-0025 — Template de notificação gerenciado por tenant (oficial MAV atualizável + versão própria do cliente)](architecture/adr/ADR-0025-template-de-notificacao-gerenciado.md) — O e-mail de notificação usa um template HTML oficial da MAV (inglês, sincronizado automaticamente) que o cliente pode adotar como está ou substituir por versão própria — a oficial permanece sempre disponível.
- [ADR-0026 — Cadência de digest por matriz (job de notificação por matriz)](architecture/adr/ADR-0026-cadencia-de-digest-por-matriz.md) — Cada matriz pode ter sua própria cadência de envio de digest; a política enfileira UM job de notificação por matriz elegível, sem interferir nas demais.
- [ADR-0027 — Sistemas como âncora lógica de fontes + catálogo de tipos de sistema](architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md) — Fontes ganham agrupamento opcional por Sistema (entidade por tenant) e o produto passa a embarcar um catálogo versionado de tipos de sistema com fontes recomendadas e guias SAP.
- [ADR-0028 — Conectores de estado: evento sintético por transição + heartbeat quantizado](architecture/adr/ADR-0028-conectores-de-estado-transicao-e-heartbeat.md) — Fonte de estado corrente (não log) sintetiza eventos no conector: transição contra o estado anterior persistido e heartbeat quantizado, identidade por ciclo.
- [ADR-0029 — Escopo multitenant-only: Cloud Connector proibido, S/4HANA somente via Event Mesh](architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) — O CTX é exclusivamente SaaS multitenant; conexão por túnel (Cloud Connector) é proibida por compliance, S/4 integra só por Event Mesh e a variante dedicada é o Sentinel.
- [ADR-0030 — Unicidade de identificadores naturais: constraint × política](architecture/adr/ADR-0030-unicidade-de-identificadores-naturais-constraint-x-politica.md) — `Sources.destinationName` ganha constraint real de entidade no DDL (409 via hook global); `Systems.name` permanece política de service, com gatilho de promoção registrado.
- [ADR-0032 — Texto canônico em inglês, resolvido na leitura](architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md) — Inglês é o idioma canônico do produto: o banco grava en, o catálogo carrega `{pt, en}` e o service resolve o idioma da tela na leitura.
- [ADR-0033 — Definição de regra: dialeto do Sentinel em JSON autoritativo, colunas discretas como compatibilidade](architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) — A regra do MCE é uma árvore booleana `when` armazenada como JSON autoritativo em `Rules.definition`; as colunas discretas são o modo de compatibilidade v1.
- [ADR-0034 — Superfície de avaliação: vocabulário normalizado e catalogado; payload cru nunca é superfície de regra](architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md) — Regras avaliam exclusivamente chaves normalizadas derivadas na ingestão e catalogadas; o registro cru jamais é endereçável por regra.
- [ADR-0035 — Agregação de eventos: janela fixa ancorada na época e estado persistido com disparo único por corrida](architecture/adr/ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md) — Regra de agregação conta eventos casados numa janela fixa ancorada na época; o estado vive em entidade do tenant e o disparo é decidido por escrita condicional.
- [ADR-0036 — Contagem exactly-once por livro de contribuições](architecture/adr/ADR-0036-contagem-exactly-once-livro-de-contribuicoes.md) — Efeito de contagem é exactly-once por evento: contribuição com unicidade natural, atômica com o efeito; exclusão mútua é otimização, nunca correção.
- [ADR-0037 — Motor de IA embarcado é o produto; canal de agente é distribuição](architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md) — A inteligência é motor próprio, embarcado e de execução contínua; copiloto, catálogo e agente de terceiro são canais de distribuição sobre esse mesmo motor.
- [ADR-0038 — Conversa persistida no servidor; turno determinístico como unidade de geração](architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) — Diálogo de IA vive no servidor como conversa auditável de escopo declarado; cada turno remonta o contexto por código e trata texto do usuário como dado.
- [ADR-0039 — Motor agnóstico e adaptadores de eventos por contrato](architecture/adr/ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md) — O motor avalia contratos de eventos; particularidades de origem pertencem a adaptadores declarados e não alteram a lógica de avaliação.
- [ADR-0040 — Apuração de consumo nas fronteiras de execução; a tarifa decide o que é cobrado](architecture/adr/ADR-0040-apuracao-de-consumo-nas-fronteiras-de-execucao.md) — Todo trabalho do produto é apurado por construção na fronteira que o executa (job, política, canal); a tarifa versionada decide o que vira débito, e apurado nunca é sinônimo de cobrado.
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

## docs/operations/

- [GUIDE — Ativação do AI Core e pré-voo do trilho de IA](operations/GUIDE_ATIVACAO_AI_CORE.md) — Receita de ativação dos serviços de IA no BTP (SAP AI Core `extended`, AI Launchpad, destination de consumo) com a probe ponta a ponta do Orchestration, as decisões pendentes que os PLANs IA-F* precisam fechar e a derivação sugerida do trilho IA-F0..IA-F8.

## docs/operations/incidents/

- [Incidente — federação Work Zone do MAV Context Engine (DEV, 2026-08-12→14)](operations/incidents/2026-08-14-workzone-federation.md) — Dossiê completo da investigação da federação no SAP Build Work Zone: causas encontradas e corrigidas, matriz de conformidade com os guias SAP, experimentos controlados e o resíduo de serving — reaberto e reduzido pela metade em 2026-08-23.

## docs/operations/runbooks/

- [Runbooks operacionais](operations/runbooks/README.md) — Contrato editorial dos runbooks: cada procedimento documenta sintoma, diagnóstico, ação e verificação com comandos concretos e output esperado.
- [Descontinuação de content pack — Runbook](operations/runbooks/RUNBOOK_DESCONTINUACAO_DE_PACK.md) — Como retirar do catálogo um content pack que algum tenant tem instalado: release em dois deploys, o que o `pack-sync` grava na retirada e como conferir que a matriz antiga ficou vazia sem que o `active` mudasse.
- [RUNBOOK — ambiente DEV em HANA Cloud free tier (us10-001)](operations/runbooks/RUNBOOK_DEV_HANA_FREE.md) — > Operação do ambiente de DEV do MAV Context Engine: religamento diário do HANA,
- [Runbook — fonte CF Events (audit events do Cloud Foundry)](operations/runbooks/RUNBOOK_FONTE_CF_EVENTS.md) — Como cadastrar, verificar e diagnosticar uma fonte `CF_EVENTS`, incluindo a falha de permissão do Cloud Foundry que passa despercebida por responder 200 com zero eventos.

## docs/process/

- [Acordo de entrega entre frentes](process/ACORDO_DE_ENTREGA.md) — O pouco que é comum a todos os repositórios: o necessário para integrar e aceitar uma entrega entre frentes. Todo o resto da metodologia é adaptável em cada repositório.
- [CHANGELOG da metodologia](process/CHANGELOG.md) — Registro versionado da evolução da metodologia PLAN/PROMPT/DT deste template; cada entrada espelha o valor do arquivo `TEMPLATE_VERSION` na raiz.
- [DT_GUIDE — Ciclo de vida da dívida técnica](process/DT_GUIDE.md) — Guia normativo de como registrar, priorizar, represar e fechar dívida técnica (DT): estados, transições, formatos de entrada e a regra remover-não-tachar.
- [Origem das cópias deste repositório](process/ORIGEM.md) — Registro de onde veio cada arquivo copiado de outro repositório e em que versão; serve para comparar a cópia com a origem quando se quiser atualizar (receita no README do template, `tpl:README.md`, "Como a metodologia evolui").
- [Guia de criação de PLAN](process/PLAN_GUIDE.md) — Como escrever um documento PLAN — o registro de decisão arquitetural que precede toda execução — cobrindo backend CAP e, condicionalmente, apps UI5.
- [Guia de Criação de PROMPT](process/PROMPT_GUIDE.md) — Guia unificado backend+frontend para redigir PROMPTs — o roteiro de execução derivado de um PLAN aprovado, validado em camadas estática e runtime.
- [Guia de criação de PLAN de revisão](process/REVIEW_GUIDE.md) — Como planejar e conduzir a revisão periódica do que a IA produziu — código, testes, guardas, comentários e documentos — com um único objetivo: encontrar discrepâncias entre o que está escrito e o que é verdade, antes que elas virem defeito em produção ou premissa falsa da próxima entrega.

## docs/process/templates/

- [TEMPLATE_GUIDE — Esqueleto de guia-receita](process/templates/TEMPLATE_GUIDE.md) — Esqueleto copiável para guias-receita: documentos que ensinam a estender o sistema num ponto de extensão previsto (novo provedor, novo tipo, novo módulo).
- [TEMPLATE — PLAN](process/templates/TEMPLATE_PLAN.md) — Esqueleto copiável de PLAN: copie para `docs/work/PLAN_<DOMINIO>_<SLUG>.md`, substitua os `<PLACEHOLDERS>` e apague o que não se aplica.
- [TEMPLATE — PLAN de revisão](process/templates/TEMPLATE_PLAN_REVISAO.md) — Esqueleto copiável de PLAN de revisão — arquitetura, código e definições geradas por IA: copie para `docs/work/PLAN_REVISAO_<SLUG>.md`, substitua os `<PLACEHOLDERS>` e preencha o catálogo classe a classe.
- [TEMPLATE — PROMPT (Formato B)](process/templates/TEMPLATE_PROMPT.md) — Esqueleto copiável de PROMPT Formato B: 7 Diretivas fixas, ETAPA 0 bloqueadora, validação Estática+Runtime e etapa final de sincronização de registries.

## docs/product/

- [Ficha técnica de IA](product/FICHA_TECNICA_IA.md) — Como a camada de IA deste produto funciona: onde a inferência acontece, qual modelo e qual teto cada operação usa, quais prompts estão publicados, o que é pseudonimizado antes de sair do perímetro, o que entra no contexto e o que nunca entra, qual base regulatória fundamenta as citações, que rastro fica e por quanto tempo, quais são os limites e onde está a fronteira de ação.

## docs/runtime/

- [Parâmetros de ambiente (env)](runtime/ENVIRONMENT_PARAMS.md) — Registro canônico dos knobs do produto: toda variável de ambiente lida por `srv/` ou pelo sidecar, com default, unidade e quem a consome.
- [Guia editorial — docs/runtime](runtime/guide.md) — Contrato editorial para documentar componentes de execução em background: workers standalone, schedulers in-process e afins.
- [Runtime — fila única de orquestração (`srv/lib/job-queue.js` + `srv/worker/`)](runtime/job-queue.md) — > Categoria **A — worker standalone** (guide.md §6.2): app CF próprio
- [Runtime — ciclo de vida SaaS e purge-sweep (`mtx/sidecar/lib/lifecycle.js`)](runtime/lifecycle.md) — > Categoria **B — scheduler in-process** (guide.md §6.3) rodando no **sidecar mtxs**

## docs/standards/

- [Padrões de Backend CAP](standards/cap-backend.md) — Normas de organização de `srv/`, handlers, validação server-side, i18n, modelo CDS, autorização e acesso a banco para o backend CAP (Node.js) deste repositório.
- [Armadilhas conhecidas (pitfalls)](standards/pitfalls.md) — Catálogo versionado das armadilhas genéricas de CAP, PostgreSQL, Cloud Foundry/BTP, UI5 e processo — cada item no formato Sintoma → Causa → Regra prática.
- [Padrões de teste](standards/testing.md) — Pirâmide de testes do projeto, contrato de saída 0/42/FAIL das suítes e receita para criar e rodar suítes novas com `npm test`.
- [Padrões UI5/Fiori (Frontend)](standards/ui5-frontend.md) — Normas obrigatórias para apps SAPUI5/Fiori: estrutura, manifest, i18n desde o dia 1, integração com shell/FLP e pipeline de build servido de `dist/`.

## docs/tests/

- [Plano de testes manuais do CTX](tests/PLANO_DE_TESTES_CTX.md) — Roteiro de testes manuais do MAV Context Engine no ambiente DEV: os testes de consumo e crédito (ADR-0040 / ADR-0021), os testes gerais por app, e o registro do que já foi executado — com pré-condições, passos, resultado esperado e onde observar.

## docs/work/

- [PLAN — IA-F2: narrativa de evidência com grounding regulatório, ficha técnica de IA e relatório gerado por agente](work/PLAN_CTX_IA_NARRATIVA.md) — **TL;DR:** O copiloto passa a **narrar** um recorte (sistema, conector, matriz, período): um texto estruturado — resumo executivo, achados por tema, o que a base regulatória diz sobre cada tema e o que fazer — com **toda afirmação ancorada** na evidência calculada do tenant e **toda citação normativa** vinda de uma **biblioteca regulatória curada e versionada no repositório**, servida pelo grounding gerenciado do Orchestration (ADR-0012), nunca de um índice próprio. A mesma narrativa vira **relatório formatado** (`xlsx`, com a narrativa, os agregados, as séries e as fontes em abas; ou `csv`, só tabelas) produzido por um job da fila única e entregue pelos trilhos de evidência que já existem — registry-first, Object Store com prefixo do tenant, URL assinada e trilha de acesso. Uma **ficha técnica de IA** derivada dos registries (modelo por operação, prompts versionados, pseudonimização, biblioteca, retenção, limites) fica publicada como documento gerado e na tela. A **morada do copiloto** fica decidida com os números medidos: app dedicado. Sem escopo XSUAA novo, sem agência: geração com registro, dentro da fronteira do ADR-0010.
- [PLAN — Porta push Event Mesh (F4b): a única integração S/4HANA do produto](work/PLAN_CTX_INGESTAO_S4_PUSH.md) — **TL;DR:** Materializa a porta **push** do ADR-0017 — S/4HANA (privado ou cloud) emite eventos de negócio **outbound** para o Event Mesh na subaccount do assinante, e o Event Mesh entrega por **webhook CloudEvents** num endpoint do CTX que valida origem/assinatura, enfileira **`INGEST`** (fila única, executor novo) e converge no MESMO pipeline do pull (Normalize → Classify → digest), com dedupe pela UNIQUE de `Events`. É a **única porta S/4 do produto** (ADR-0029 — sem Cloud Connector, sem credencial de ERP custodiada pelo provider, cliente escolhe o que emite) e a **prova prática** da promessa de extensibilidade do master §3.3: fonte push nova = registro + mapper, zero edição em scan/digest. Resultado observável: CloudEvent válido → `Events` + `Findings`; origem inválida → recusa tipada; replay → dedupe silencioso (TC-CTX-18) e nenhuma escrita a sistema conectado em nenhum fluxo (TC-CTX-23).
- [PLAN — MAV Context Engine: produto greenfield SAP-first (master do portfólio)](work/PLAN_CTX_MASTER.md) — **Produto:** **MAV Context Engine** — *AI-powered contextualization, classification and analysis for SAP data.* Os cinco pilares (Connect · **Normalize** · Classify · Analyze · **Copilot**) e a arquitetura estão em `docs/architecture/OVERVIEW.md`; o posicionamento de mercado e a dor resolvida, em `docs/business/POSICIONAMENTO_MERCADO.md`; este PLAN é a decisão de engenharia que os realiza.
- [PLAN — Instrumento do operador para plano e concessões de crédito no provider](work/PLAN_CTX_OPERADOR_PLANO_E_CREDITO.md) — **TL;DR:** Dar ao operador da MAV um caminho governado para trocar o tier de uma assinatura e conceder crédito, no lugar do SQL cru do runbook. Um núcleo único de validação e trilha (`srv/lib/platform-operator.js`) é exposto em duas fases: na **Fase 1**, por um comando versionado (`scripts/operador-tenant.js`) que roda no droplet do `srv`; na **Fase 2**, por um serviço `OperatorService` com papel `Operator` e um app `ctx-operador` instalado só na subaccount do provider. Resultado observável: `node scripts/operador-tenant.js conceder --tenant <sub> --tipo PACKAGE --creditos 500 --confirmar` grava a concessão e a linha `credit-granted` no `ProvisioningLog`, e o extrato do tenant muda na leitura seguinte; na Fase 2, o mesmo pela tela, com o ato assinado pelo usuário do operador.
- [PROMPT — Porta push Event Mesh (F4b): webhook CloudEvents, executor `INGEST` e o tipo `S4HANA` no catálogo](work/PROMPT_CTX_INGESTAO_S4_PUSH.md) — **Ref:** PLAN_CTX_INGESTAO_S4_PUSH.md (fonte da verdade das decisões — este PROMPT executa, não re-decide); implementação de referência do pipeline pull: `srv/connectors/scan.js` (executor + dedupe por UNIQUE em `:187-200`), `srv/connectors/normalize.js` (registry `MAPPERS` em `:219`), `srv/connectors/check.js` (registry `PROBES` em `:107`), `srv/lib/classifier.js:248` (`classifyPending`), `srv/lib/job-queue.js` (enqueue/claim); ADR-0017, ADR-0029, ADR-0023; docs/api/02_Ingestao_e_Fontes.md; docs/api/00_Contrato_de_Erro.md.
- [Trabalho em execução — pares PLAN/PROMPT](work/README.md) — Onde vivem os pares PLAN/PROMPT em andamento, como nomeá-los e quando (e como) eles são arquivados em `done/`.

## docs/work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/

- [Revisão adversarial — ONDA 5, GUARDAS](work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda5-revisao-adversarial.md) — Confere as quatro frentes de revisão no código atual e liga as 24 guardas às cadeias e às provas externas registradas.
- [Onda 6: contrato divergente na revalidação](work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa0-contrato-divergente.md) — A revalidação de N11/B18 e N17/B122 em 2026-09-14 confirmou que o roteiro precisa incluir consolidações e ajustar a direção de delegação antes das etapas normativas.
- [Onda 6 — etapa 10: publicação da evidência](work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa10-publicacao.md) — Publicação navegável das evidências acumuladas, dos rosters e das mutações da onda final.
- [Onda 6 — etapa 12: inventário e fecho](work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa12-fecho.md) — Inventário final de consumidores, estado dos registries, conclusão dos irmãos e condições de arquivamento do par global.
- [ONDA 6 — ETAPA 6: normas UI](work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa6-normas.md) — As sete normas UI têm sede no shell, exemplos coerentes com os símbolos atuais e validação estática e de artefato concluída.
- [ONDA 6 — ETAPA 7: declarações backend](work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa7-declaracoes.md) — As 35 declarações backend do PLAN §4.5.1–§4.5.6 foram conferidas em 84 âncoras vivas e alinhadas ao contrato atual.
- [ONDA 6 — ETAPA 8: declarações shell](work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa8-declaracoes.md) — As 31 declarações do shell foram re-medidas em 76 âncoras de onboarding, matrizes, regras, notify, runs, sources, componentes compartilhados e ferramentas, sem alteração do comportamento dos controles.
- [ONDA 6 — ETAPA 9: seis registros da revisão](work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-etapa9-registros.md) — Os seis itens sem edição de produto foram registrados na tabela de findings do PROMPT da onda e na §3 do PLAN, com 24 âncoras conferidas e a contagem F4 corrigida para 72 declarações.
- [Ondas 0–6 — navegação das evidências](work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-evidencias-ondas-0-a-6.md) — Este índice liga a linha de base e as saídas integrais das ondas executadas aos vereditos observados, sem substituir os arquivos brutos ou antecipar o fecho consolidado da onda 6.
- [ONDA 6 — N16: ajuste documental de busy](work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-n16-ajuste-proposto.md) — A prova local delimita o alcance de Core.setBusy e apresenta a redação de N16 para decisão do operador.
- [Onda 6 — revisão adversarial e fecho consolidado](work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-revisao-adversarial.md) — Revisão executada pelo agente atual sobre sede única, call sites, contratos, concorrência e poder discriminador das provas da onda 6.
- [ONDA 6 — roster de execução](work/anexos/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO/onda6-roster-execucao.md) — Os 20 endurecimentos de norma e as 72 declarações estão concluídos por ID, com sede e prova local; as dez mutações prescritas executadas falharam e os controles restaurados passaram.

## docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/

- [Recorte do Cloud Foundry — as regras portadas, para o pente-fino](work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/recorte.md) — As regras que a entrega acrescentou aos packs de área a partir do catálogo de referência. Só o **texto** (nome e descrição) é autoria: tudo o mais sai do manifesto — a condição é a definição da referência traduzida verbatim, a criticidade e o aviso são herdados, a chave de supressão é a da referência traduzida, e o tempo de silêncio é editorial, pela calibração por criticidade do produto (15, 30 e 60 minutos para crítica, alta e média ou baixa), que é o padrão de toda regra de pack; um desvio por regra é permitido e declarado por chave, com motivo, no caso `TC-AREA-20`.
- [Variantes do catálogo de referência — classificação](work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/variantes.md) — Gerado por `node scripts/gen-rules-manifest.js --relatorio <arquivo>` a partir de `content/rules-manifest.v1.json`. Revisão da referência: `50f67740c9b057f53e098639ebc33d34870655af`.

## docs/work/anexos/PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO/

- [Roteiro — sessão de tela de 2026-09-10](work/anexos/PLAN_CTX_COPILOT_OUTRO_AMBIENTE_E_TITULO/roteiro-sessao-de-tela.md) — Uma sessão de navegador fecha três dívidas e arquiva três pares. O que cada parte prova:

## docs/work/anexos/PLAN_CTX_IA_NARRATIVA/

- [Medição do contrato de grounding — AI Core / Orchestration](work/anexos/PLAN_CTX_IA_NARRATIVA/probe-grounding.md) — **Quando:** 2026-09-25 (primeira medição, que parou) e 2026-09-26 (resolução e medição completa). **Onde:** de dentro do droplet `mav-ctx-srv` (org `MAV-context-engine-cf-dev`, space `mav-context-engine-dev`), com o node do buildpack (`/home/vcap/deps/0/node/bin/node`), a destination `mav-ctx-aicore` resolvida por `srv/lib/destinations.js` e o transporte `@sap-cloud-sdk/http-client` com `{ fetchCsrfToken: false }` — o mesmo de `srv/lib/ai/orchestration.js`. Cabeçalho `AI-Resource-Group: default` em toda chamada.

## docs/work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/

- [Inventário de capacidades do motor de regras — SENTINEL × CTX](work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/inventario-capacidades.md) — As 50 capacidades da lista fechada do PLAN E1 §4.8, cada uma com âncora `arquivo:linha` medida nos dois checkouts em 2026-09-16, sua classe e a entrega dona.

## docs/work/anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/

- [Análise — reaproveitamento do catálogo de regras do SENTINEL no CTX](work/anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/analise.md) — Comparação do código e do catálogo presentes nos checkouts em 2026-09-16, com lacunas reproduzidas, proposta de adequação e estimativa de esforço.
- [Revisão de resíduo — E1, E2 e E4 (master §3.5.2)](work/anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/revisao-de-residuo-e1-e2-e4.md) — **Por que este anexo existe.** O master §3.5.2 exige que cada entrega feche confrontando código e testes com os aceites, em quatro rótulos — **Acoplamento**, **Extensibilidade**, **Crescimento de estado**, **Dívida introduzida** — e classificando cada item como *custo aceito*, *resíduo preexistente* ou *dívida introduzida*. E3 e E5 escreveram a sua no próprio PLAN. E1, E2 e E4 não escreveram, e os três PLANs já estavam em `done/`, imutáveis, quando o fecho do master cobrou. Esta é a revisão das três, escrita em **2026-09-25** por leitura do código **final** — o de hoje, não o do dia da entrega —, com toda evidência em `arquivo:linha`.

## docs/work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/

- [Delta contra o estado final da entrega concorrente (ETAPA 8)](work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/delta-final.md) — DELTA FINAL — estado dos dois repositórios contra a ETAPA 0
- [Estado da execução — PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO](work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/execucao-estado.md) — registrado em: 2026-09-11T01:47:30-0300
- [Inventário da §2 conferido na cópia congelada (ETAPA 1 do PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO)](work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/inventario.md) — Os 101 arquivos do perímetro da §2 conferidos um a um na cópia congelada: linhas, último commit, numstat da working tree e churn, com a divergência de rótulo e atribuição anotada (ETAPA 1).
- [Medição de risco — `mav-context-engine` (srv, mtx, db, test, scripts, tools; churn desde 2026-07-01; 2026-09-11)](work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/medicao-backend-2026-09-11.md) — Comando: `node scripts/medir-risco-revisao.js . srv mtx db test scripts tools --since=2026-07-01` · HEAD `aa93281` · working tree: 73 entrada(s) fora do HEAD.
- [Medição de risco — `mav-context-engine-shell` (apps, tools, approuter; churn desde 2026-07-01; 2026-09-11)](work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/medicao-shell-2026-09-11.md) — Comando: `node scripts/medir-risco-revisao.js ../mav-context-engine-shell apps tools approuter --since=2026-07-01` · HEAD `146810e` · working tree: 1 entrada(s) fora do HEAD.
- [Onda A — passada cética (ETAPA 4 do PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO), íntegra dos vereditos](work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/onda-a-cetico.md) — Vereditos na íntegra da passada cética da onda A: por quais caminhos cada revisor tentou derrubar o achado, com o comando, e o que sobrou depois (ETAPA 4).
- [Onda A — catálogo D1–D16 sobre os itens 1–9l (ETAPA 2 do PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO), medido na cópia congelada](work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/onda-a-classes.md) — O catálogo D1–D16 aplicado ao backend, classe a classe: candidatos C e N com evidência, lacunas declaradas e a disposição de cada hipótese H1–H17 (ETAPAs 2 e 4).
- [Onda A — bateria de mutações (ETAPA 3 do PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO)](work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/onda-a-mutacoes.md) — Linha de base da cópia de mutação, as mutações M-A-1 a M-A-13, a segunda bateria (MP e ML) e o mapa mutação → candidato → achado, com sha256 conferido em cada reversão (ETAPAs 3 e 4).
- [Onda B — passada cética (ETAPA 7 do PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO), íntegra dos vereditos](work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/onda-b-cetico.md) — Vereditos na íntegra da passada cética da onda B, em 5 lotes conduzidos por contextos que não escreveram o achado (ETAPA 7).
- [Onda B — catálogo D1–D16 sobre os itens 10–18 (ETAPA 5 do PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO), medido na cópia congelada do shell — rodada 1](work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/onda-b-classes.md) — O catálogo D1–D16 aplicado aos itens 10–18 do shell, nas duas rodadas: candidatos, lacunas e decisões do crítico, mais a disposição de H18–H31 e o que ficou fora do perímetro (ETAPAs 5 e 7).
- [Onda B — bateria de mutações (ETAPA 6 do PROMPT_REVISAO_MODULOS_DE_MAIOR_RISCO), na cópia de mutação do shell](work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/onda-b-mutacoes.md) — Linha de base do shell e as 89 mutações da onda B em 5 lotes sequenciais, cada lote com manifesto e sha256 antes e depois (ETAPA 6).
- [O que se sustenta e o que não pôde ser medido (ETAPA 9)](work/anexos/PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO/sustenta-e-nao-medido.md) — ANEXO — O QUE SE SUSTENTA E O QUE NÃO PÔDE SER MEDIDO

## docs/work/done/

- [work/done/](work/done/) — 131 arquivo(s) concluído(s): pares PLAN/PROMPT arquivados e DTs resolvidas (histórico, não indexado individualmente).

_132 documento(s) indexado(s) + 131 arquivado(s) em docs/work/done/._
