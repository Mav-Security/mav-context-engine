# MAV Context Engine — Posicionamento de mercado

Posicionamento e dor resolvida: monitoramento inteligente da operação SAP — ler, normalizar, classificar, analisar e copiloto — simples de assinar, pronto em minutos, vendido do jeito SAP: self-service pela SAP Store, do tier gratuito ao consumo medido.

> **Público deste documento:** negócio, vendas e parceiros. A visão de arquitetura está em [architecture/OVERVIEW.md](../architecture/OVERVIEW.md) e a decisão de engenharia em [work/PLAN_CTX_MASTER.md](../work/PLAN_CTX_MASTER.md).

## O produto em um parágrafo

**MAV Context Engine** — *AI-powered contextualization, classification and analysis for SAP data.*

O MAV Context Engine lê dados de diversas fontes SAP — sistemas BTP e também S/4HANA —, converte as informações para um modelo comum, adiciona contexto e aplica regras de classificação. A inteligência é **motor próprio, embutido no produto**: opera continuamente em segundo plano, vigiando e avisando por iniciativa própria — não é um assistente que só responde quando perguntado. Sobre esse motor, um copiloto permite explorar os dados por conversa — embutido no produto desde o início, e alcançável também pelo **Joule** e pelos agentes do próprio cliente, para quem os adota. O cliente define de quanto em quanto tempo a análise roda, recebe o resumo do que importa por e-mail ou alerta e puxa o histórico de qualquer período quando precisa — para um postmortem, um chamado ou uma auditoria. Tudo como SaaS assinado pela SAP Store: começa no tier gratuito, faz upgrade self-service e cresce por consumo medido.

## A dor que resolvemos

Um landscape SAP produz sinais operacionais o dia inteiro — o job que morreu de madrugada, a interface que falha em silêncio desde ontem, o evento de plataforma que ninguém leu, a alteração crítica de configuração ou de dado mestre na véspera do fechamento, a mudança de identidade e acesso, a trilha de auditoria. Esses sinais existem, mas:

- **Estão espalhados.** Cada serviço tem seu console, seu formato, sua API e sua janela de retenção. Ninguém olha dez consoles por dia.
- **A consulta é manual e reativa.** A equipe descobre o job que não rodou, a integração que falhou ou a mudança sensível **depois** do impacto — quando o usuário reclama ou o fechamento atrasa.
- **Cada fonte fala uma língua.** Comparar um evento do BTP com um registro do S/4HANA exige tratamento artesanal, planilha a planilha.
- **Construir monitoramento próprio é caro — e comprar pronto custa como projeto.** Extratores, normalização, regras, deduplicação, notificação e retenção — mantidos para sempre, para cada fonte nova. E comprar pronto tem outra conta: as suítes que cobrem o espaço vendem-se com POC, cotação e implantação assistida — preço e ritmo de projeto enterprise — e os monitores prontos de prateleira observam uma fonte só.
- **Reconstruir o que aconteceu é um projeto à parte.** Quando o gestor, o cliente do AMS ou o auditor pede o período X da fonte Y, começa uma coleta manual que consome dias.

A consequência é sempre a mesma: **a informação existia, mas ninguém foi avisado a tempo — e provar o que aconteceu custa caro.**

## Como o produto resolve — cinco funcionalidades

| Funcionalidade | O que faz | Valor para o cliente |
|---|---|---|
| **Connect** | Leitura das fontes SAP por conectores plugáveis — serviços BTP por API e S/4HANA **por eventos que o próprio cliente escolhe emitir** — sem agente instalado, sem escrita e **sem túnel na rede do cliente** (ADR-0029): acesso somente leitura, no nível da conexão | Uma ferramenta, várias fontes; nada é alterado nos sistemas observados; nenhuma credencial de ERP e nenhum acesso à rede interna ficam com o fornecedor |
| **Normalize** | Conversão para o modelo comum, com enriquecimento de contexto (quem, o quê, onde, quando — no mesmo formato para toda fonte) | Eventos comparáveis entre sistemas; fim do tratamento artesanal por console |
| **Classify** | Categorização por regras simples definidas por quem opera — cada área descreve o que importa para ela — e, com IA, regras sugeridas e criadas por conversa, sempre com validação prévia | Quem conhece a operação escreve a regra, sem time de dados; o motor vigia na cadência escolhida (em minutos, não 1× por dia) |
| **Analyze** | Machine learning e análises sobre o histórico normalizado: resumos periódicos, explicação do que aconteceu no período, sugestões de ajuste | Menos ruído, mais sinal; o produto aprende o padrão do próprio cliente |
| **Copilot** | Interação por LLM sobre o motor embutido — copiloto no produto (explicar um achado, perguntar em linguagem natural) e, para quem os usa, o **Joule** e os agentes do próprio cliente, que alcançam o mesmo motor pelos protocolos abertos do ecossistema (A2A e MCP) | Resposta em segundos, sem depender de especialista; a IA explica e executa ações **apenas dentro do próprio produto**; funciona com ou sem Joule licenciado |

## Para quem — a operação inteira, não um nicho

O mesmo motor atende qualquer área que precise saber "o que aconteceu nos meus sistemas SAP — e me avise quando importar":

| Área | Exemplos de sinal monitorado | Pergunta respondida |
|---|---|---|
| Operações de TI / Basis | Jobs que pararam, eventos de plataforma, quotas e limites de serviço | "Algo quebrou sem ninguém perceber?" |
| Integração | Interfaces e integrações falhando em silêncio, erros de integração entre BTP e S/4HANA | "Qual interface parou — e desde quando?" |
| Negócio em S/4HANA | Alterações críticas de configuração e de dados mestres, atividades sensíveis | "Mudanças que afetam o fechamento, o fiscal ou o compliance foram feitas por quem devia?" |
| Segurança & conformidade | Trilhas de auditoria do BTP e do S/4HANA, mudanças de identidade, atribuições e autorizações | "Quem fez o quê — e fui avisado a tempo?" |

A porta de entrada natural é a operação do dia a dia — a integração que falhou, o job que parou, a mudança que ninguém viu. Segurança e conformidade (auditoria, LGPD, exigências regulatórias brasileiras) vêm no mesmo motor, sem módulo extra: quando chega a hora de prestar contas, o mesmo histórico responde na hora, sem projeto novo. O produto é um **motor de contexto genérico**: fonte nova é um conector plugável, não um produto novo.

## Por que escolher — posicionamento

1. **Feito do jeito SAP, vendido do jeito SAP.** BTP, CAP, SAPUI5, Identity Services, Audit Log Service, IA via SAP AI Core com Orchestration — e distribuição pela **SAP Store** como parceiro **PartnerEdge Build**, com certificação SAP no roteiro. A integração com o ecossistema de agentes segue o padrão que a própria SAP publica para parceiro pro-code — [*Bring Your Own Agent*](https://architecture.learning.sap.com/docs/ref-arch/fe0d1d), no qual o agente do parceiro roda na infraestrutura dele, com o modelo dele, e o Joule o orquestra de fora por [A2A](https://architecture.learning.sap.com/docs/ref-arch/76ec36): o produto é desenhado para expor esse endpoint de agente, com o registro no catálogo de agentes da SAP na onda de canais do roteiro. Ou seja, ter motor próprio é o que o caminho oficial da SAP pressupõe — não um desvio dele. Para o cliente, isso significa procurement, segurança e arquitetura aprovados com o mínimo de atrito.
2. **Onboarding em minutos, sem projeto.** Assinou na Store → o ambiente se provisiona sozinho → assistente de 4 passos (fonte, destinatários, periodicidade, primeira regra) → a primeira varredura roda na hora e o primeiro resumo chega no e-mail em minutos, não no dia seguinte. Sem consultoria, sem treinamento — e nada se instala nos sistemas observados: sem add-on no core, sem transporte, sem janela de manutenção. **Nenhum pré-requisito de IA no cliente**: a IA é hospedada pela MAV (com opção de usar o AI Core do próprio cliente quando a jurisdição exigir).
3. **Confiança estrutural, não prometida.** Cada cliente tem banco isolado com privilégio próprio e área de arquivos separada; a IA **explica e age somente dentro do produto** — nos sistemas observados o acesso é somente leitura por construção, porque ferramenta de monitoramento não pode alterar o que observa. Toda ação de IA e de administrador fica em trilha imutável, espelhada no Audit Log da SAP.
4. **Histórico pronto, não printscreen.** Qualquer período de qualquer fonte vira planilha classificada para quem pediu (o gestor, o cliente do AMS, o auditor) **e** registro bruto íntegro para retenção — sob demanda, com trilha de download.
5. **Comece grátis, pague pelo uso — preço de ferramenta, não de projeto.** Tier gratuito direto na SAP Store: assina, conecta uma fonte e testa com os próprios dados — sem POC, sem cotação, sem contrato anual. Ao crescer, assinatura com consumo medido por cliente (análises, volume, IA) — sem surpresa de infraestrutura. A alternativa é sempre outra conta: construir e manter monitoramento próprio para sempre, ou contratar suíte enterprise com projeto de implantação.
6. **O retorno se conta em horas, não em promessa.** A conta do ROI é direta e começa no primeiro ciclo: somem as horas diárias de varredura manual de consoles; a falha descoberta em minutos deixa de virar retrabalho, atraso de fechamento ou penalidade de SLA; e o levantamento de período que consumia dias de coleta sai em minutos, quantas vezes for preciso. Do outro lado da conta, uma assinatura que começa gratuita e cresce por consumo: o investimento acompanha o uso — e o retorno não espera projeto de implantação para aparecer.
7. **A inteligência é nossa — e chega onde o cliente já está.** O motor de IA é do produto: contratado e operado pela MAV, ancorado nas fontes que o cliente configurou, rodando 24/7 em segundo plano. É o que permite avisar **antes** de alguém perguntar — coisa que nenhum assistente conversacional faz, porque assistente responde a turno. Sobre esse motor, o desenho prevê plugar o produto no ecossistema pelos protocolos abertos (A2A e MCP), na onda de canais do roteiro: a intenção é que quem usa um assistente compatível — Joule à frente — alcance as capacidades do Context Engine de dentro dele, sem que o produto vire um apêndice do assistente. Os dois lados importam: **só motor** deixaria o produto fora do catálogo onde o cliente procura agentes; **só plugue** entregaria a inteligência, a relação com o usuário e a margem a quem controla o assistente — e transformaria o produto em peça trocável. É a posição que os SaaS de referência adotaram: embarcar IA própria **e** expor interoperabilidade, em vez de escolher um dos dois.
8. **Um espaço que ninguém do catálogo SAP ocupa.** No levantamento de agosto de 2026 (1.095 soluções do SAP Certified Solutions Directory, 2.076 produtos da SAP Store), o monitoramento nativo de BTP observa uma fonte só (interfaces do Integration Suite) ou a máquina (memória, disco, custo); as suítes de segurança são add-ons instalados no core do S/4HANA ou appliances acopladas ao landscape, vendidas como projeto enterprise; e nas 1.095 descrições completas do diretório de soluções certificadas não há uma única menção a copiloto ou a Joule. Multi-fonte num modelo comum, regra do próprio cliente, onboarding em minutos e copiloto desde o primeiro dia — isso não existe lá.

## O que o produto NÃO é

- **Não é monitor de máquina nem de uma fonte só** — memória, disco, disponibilidade e custo têm boas ferramentas, e monitor de interface do Integration Suite também; o Context Engine diz **o que aconteceu na operação** — quem fez, o que mudou, o que falhou — em várias fontes, num modelo comum, com a regra de quem opera.
- **Não é um SIEM multi-vendor** — é especializado no ecossistema SAP, e por isso entrega em minutos o que ferramentas genéricas exigem meses de integração para fazer.
- **Não remedia nem altera sistemas conectados** — não provisiona, não revoga, não bloqueia. Isso é decisão de design (integridade do registro), não limitação.
- **Não é uma extensão do Joule nem um conjunto de skills** — o Joule e os agentes do cliente são **canais** que alcançam o motor do produto, não a inteligência do produto. Quem não usa Joule tem o Context Engine inteiro; quem usa, tem uma porta a mais para o mesmo motor. Nenhuma capacidade existe só pelo Joule.
- **Não substitui os serviços da SAP** — consome Audit Log, eventos e APIs oficiais e devolve contexto, classificação e resposta em cima deles.
- **Não exige time de dados** — as regras são simples, o copiloto explica, e o ML trabalha com o que o produto já coletou.
- **Não é a oferta dedicada/instalável** — o Context Engine é exclusivamente SaaS multitenant ([ADR-0029](../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md)): nenhum túnel para a conta do fornecedor, S/4 só por eventos. O cliente que exigir instalação no próprio ambiente (global account dele, custódia total, leitura profunda do ERP) é atendido pelo **Sentinel da MAV** ou por projeto apartado sob demanda — outra oferta do portfólio, não uma variante deste produto.

## Onde nos encaixamos — vizinhos, não concorrentes

O espaço de ferramentas SAP já tem bons especialistas, e o Context Engine não disputa com nenhum deles:

| Categoria vizinha | O que ela faz | Como convivemos |
|---|---|---|
| Add-ons de segurança instalados no core ABAP | Vulnerabilidade, hardening e GRC dentro do S/4HANA | Não instalamos nada no core; lemos de fora e cobrimos a operação além da segurança |
| Encaminhadores de eventos para SIEM | Levam logs SAP para o SIEM corporativo | Atendemos quem não tem SIEM — e quem tem pode manter o encaminhamento; não disputamos esse orçamento |
| Monitores de integração (CPI/Integration Suite) | Observam interfaces de uma fonte só, em profundidade | Somos multi-fonte com modelo comum; o monitor de interface segue útil no detalhe |
| Monitores de infraestrutura BTP | Memória, disco, disponibilidade, custo | Olhamos o sinal da operação e do negócio, não a métrica de máquina |

O vazio que ocupamos: SaaS nativo no BTP que lê várias fontes, normaliza num modelo comum, classifica pela regra do próprio cliente e responde por conversa. Nenhuma categoria vizinha faz isso — e nenhuma precisa sair do lugar para o Context Engine entrar.

## Análise de mercado — quem tira proveito

Levantamento de agosto de 2026. Duas perguntas, duas contas — cada número linkado à fonte na primeira ocorrência; o que é estimativa nossa aparece como **Premissa**, nunca disfarçado de dado.

| Métrica | Faixa | Leitura em uma linha |
|---|---|---|
| **1. Base SAP com fonte legível pelo produto (uso direto)** | **8–13%** | 33–53 mil empresas com BTP e/ou S/4HANA — e a migração ECC→S/4 empurra a faixa para cima até 2030 |
| **2. Base SAP sem porte para suíte enterprise e com requisito de auditoria** | **≈ 46–72%** | O mid-market que presta contas sem ferramenta dedicada — o comprador de "preço de ferramenta, não de projeto" |

### Métrica 1 — uso direto: quem já tem uma fonte que o produto lê

| Etapa do funil | Número público | Conta |
|---|---|---|
| Base total de clientes SAP | [mais de 400.000](http://web.archive.org/web/20260207081430/https://www.sap.com/about/company/history.html) | 100% |
| Empresas usando SAP BTP | [33.000+](https://www.sap.com/products/technology-platform/customer-stories.html) | ≈ 8% |
| Vendas acumuladas de S/4HANA | [mais de 20.000](https://www.theregister.com/2022/12/06/sap_ecc_s4hana_gartner/) até o terceiro trimestre de 2022 — licenciar não é estar live; a SAP divulgou depois [6.000 contratos RISE](https://news.sap.com/2024/06/elevating-rise-with-sap-experience/) | ≥ 5% |
| União BTP ∪ S/4HANA | 33–53 mil empresas | **8–13%** |

- **Premissa:** sobreposição alta entre os dois grupos — S/4HANA em nuvem tipicamente carrega BTP junto; por isso a união não é a soma. Piso = só as 33 mil do BTP; teto = pouca sobreposição, com as vendas ainda não-live compensadas pelo crescimento dos dois números desde a última divulgação pública.
- **Premissa:** os >400.000 incluem clientes só de Business One, Concur, Ariba etc.; o funil desconta a base inteira de propósito — é a leitura conservadora.

A migração em curso empurra a faixa: na base engajada da ASUG, [45% já estão live ou migrando e mais 30% fazem go-live em 6–24 meses](https://www.asug.com/insights/the-state-of-sap-s-4hana-adoption-trends-successes-and-challenges) (amostra enviesada para quem já se mexe); no contrapeso, o Gartner vê [mais de 60% da base ainda em ECC — e 40% dela ainda em ECC em 2030](https://www.theregister.com/2025/02/12/gartner_sap_maintenance_2030/), com o [fim da manutenção mainstream em 2027](https://www.theregister.com/2025/01/28/sap_extends_support_deadline/) como principal motor. Leitura: a população de uso direto cresce ano a ano na janela 2026–2030 — e a cauda longa de ECC garante que o mercado não "vira" de uma vez.

### Métrica 2 — quem não compra suíte enterprise, mas precisa prestar contas

| Etapa do funil | Evidência | Fator |
|---|---|---|
| Share SME/mid-market da base SAP | [mais de 80% da base](https://news.sap.com/2023/09/grow-with-sap-game-changer-midsize-companies/) | 0,80 |
| Sem ferramenta dedicada de monitoramento SAP | As suítes somam poucos milhares de clientes — [Pathlock: 1.200+](https://www.prnewswire.com/news-releases/pathlock-secures-200m-completes-merger-with-appsian-and-security-weaver-301548995.html), [SecurityBridge: 5.000+ sistemas protegidos](https://www.einpresswire.com/article/781735799/securitybridge-secures-5-000-plus-sap-production-systems-amid-80-percent-growth-surge-in-2024), [Onapsis: "centenas", incluindo 30% da Forbes Global 100](https://onapsis.com/press-releases/onapsis-strengthens-market-leadership-as-demand-for-sap-cloud-security-accelerates/) — ≈ 1% da base; no público mais engajado, [59% declaram usar monitoramento contínuo](https://19523792.fs1.hubspotusercontent-na1.net/hubfs/19523792/2024%20Research%20Reports/SAPinsider%20Cybersecurity%20Threats%20and%20Challendges%20to%20SAP%20Systems%202024%20-%20Benchmark%20Research%20Report.pdf) — melhor proxy público de ferramenta, numa amostra pequena e autosselecionada (173 respondentes); nenhuma edição publica percentual de ferramenta dedicada | × 0,95–1,00 |
| Sujeitas a requisito de auditoria/trilha | [ISA 315: controles gerais de TI avaliados em toda auditoria sob ISAs](https://www.irba.co.za/upload/ISA-315-Full-Standard-and-Conforming-Amendments-2019.pdf); [PCAOB AS 2110](https://pcaobus.org/oversight/standards/auditing-standards/details/AS2110) para registradas na SEC; no Brasil, [LGPD sem piso de porte (Arts. 3º e 37)](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm) e [auditoria obrigatória acima de R$ 240 mi de ativo ou R$ 300 mi de receita](https://www.camara.leg.br/proposicoesWeb/prop_mostrarintegra?codteor=785083) | × 0,60–0,90 |
| Resultado | 0,80 × 0,95 × 0,60 até 0,80 × 1,00 × 0,90 | **≈ 46–72%** |

- **Premissa:** a SecurityBridge conta sistemas (SIDs), não empresas — 5.000 sistemas equivalem a ~1.000–2.000 organizações; a soma dos vendors dedicados fica na casa de poucos milhares de empresas.
- **Premissa:** o fator 0,95–1,00 é estimativa nossa — se a penetração de suítes dedicadas é ≈ 1% da base total e a base divulgada desses vendors se concentra nas maiores empresas, a fatia SME sem ferramenta fica entre 95% e 100%.
- **Premissa:** o fator 0,60–0,90 é estimativa nossa: a cobertura normativa é quase universal (LGPD não tem piso; controles de TI entram em toda auditoria de quem depende do ERP para o reporte financeiro), mas nem todo cliente SME é auditado externamente todo ano — não existe survey global confiável desse percentual, e preferimos a faixa larga à falsa precisão.

### O que as duas contas dizem juntas

A interseção das duas faixas é o núcleo comercial: o mid-market que já tem BTP ou S/4HANA, presta contas (LGPD, controles de TI, auditoria anual) e não é o cliente que os vendors de suíte divulgam — bases concentradas no Global 2000 (Onapsis, Pathlock), sem preço público e com venda por cotação; a única âncora de preço aberta na categoria fica em [US$ 950 por sistema/mês](https://www.enterprise-threat-monitor.com/licensing/). Para esse comprador, a suíte enterprise não é uma opção cara — é uma opção fora de alcance: não há POC, orçamento de projeto nem equipe para operá-la. É exatamente o comprador do item 5 do posicionamento: começa grátis na SAP Store, paga por uso e ganha, no mesmo motor da operação, a trilha e o histórico que a auditoria pede — **preço de ferramenta, não de projeto**.

## Onde estamos e para onde vamos

O produto nasce com o ciclo completo de monitoramento (Connect → Normalize → Classify → notificação periódica) mais extração de histórico, e evolui em ondas já desenhadas. Primeiro o **motor**: copiloto embutido com explicação de achados → consulta em linguagem natural → sugestões por machine learning → autoria assistida de regras. Depois os **canais** sobre ele: endpoint de agente **A2A** com registro no catálogo de agentes da SAP e skills/agente no **Joule Studio** → servidor **MCP** para os agentes do cliente. A ordem não é acidental — canal sobre motor inexistente seria terceirizar o produto ([ADR-0037](../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md)). Cada onda entra sem reengenharia — os contratos já nascem prontos para ela.

---

*Documento de posicionamento (visão de negócio). Fatos de arquitetura, governança de IA e faseamento: [architecture/OVERVIEW.md](../architecture/OVERVIEW.md) e [work/PLAN_CTX_MASTER.md](../work/PLAN_CTX_MASTER.md). Pilares: Connect · Normalize · Classify · Analyze · Copilot.*
