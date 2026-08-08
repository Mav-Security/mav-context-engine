# Go-to-market via SAP Store — pendências, riscos de "não" e perguntas abertas

Consolidação da análise de canal (2026-08-07): o que já está verificado sobre vender pela SAP Store, as definições que faltam tomar, as perguntas que só a SAP responde e o mapa dos riscos de "não" do comprador — com foco em cliente internacional.

> **Público:** negócio e vendas. Posicionamento do produto: [POSICIONAMENTO_MERCADO.md](POSICIONAMENTO_MERCADO.md). Este documento é análise de consulta — não é normativo para engenharia; decisões que afetem arquitetura (região BTP, escopo de dado pessoal) devem virar ADR/PLAN.

## 1. A estratégia em uma frase

Produto multi-tenant nativo de BTP, **preço de entrada baixo (~USD 2k/mês + cota de créditos de processamento/IA)**, free trial, onboarding em ~2 horas, operável por 1 analista sem consultoria — vendido de forma **self-service pela SAP Store**, apostando que o preço fica **abaixo da alçada discricionária** do gestor (aprova sem acionar procurement, security review e cadastro de fornecedor).

O canal não é um detalhe: o preço baixo **é** o canal. Tudo neste documento existe para proteger essa tese.

## 2. Fatos verificados (com data — reconferir periodicamente)

| # | Fato | Consequência para nós | Fonte (verificado 2026-08) |
|---|---|---|---|
| F1 | SAP Store tem **3.600+ soluções**; apenas ~63 "BTP + SAP Certified" e ~13 Endorsed/works-with-BTP | Espaço BTP-native certificado é ~1,7% do catálogo: mercado **cedo**, não morto. Descoberta orgânica dentro do Store ≈ zero — o Store fecha, não gera demanda | [SAP News jun/2026](https://news.sap.com/2026/06/how-sap-store-is-changing-enterprise-software-procurement/) |
| F2 | Listagens **com self-service checkout** têm faturamento e pagamento processados pela SAP Store; **sem** checkout, invoice/pagamento são diretos parceiro↔cliente | Este é o mecanismo que elimina cadastro de fornecedor, moeda e meio de pagamento — **é o flag a habilitar**, não Private Offers | [SAP Store FAQ](https://www.sap.com/store/faq.html) |
| F3 | Pagamento no Store: **cartão de crédito**; fatura para compradores autorizados | Cobre tanto o gestor no cartão quanto a empresa que exige invoice com prazo | [SAP Store FAQ](https://www.sap.com/store/faq.html) |
| F4 | **Private Offers**: parceiro segue *seller of record*; restrito a **customers and partners no EEA e EUA**; desenhado para deal negociado (preço/termos/datas flexíveis) | Provavelmente **não elegível** para entidade brasileira e, mais importante, é a ferramenta do motion errado — nosso motion é checkout padrão + click-through | [SAP News jun/2026](https://news.sap.com/2026/06/sap-store-private-offers-simplify-buy-and-sell/) |
| F5 | Em CC Flex o Store cuida de invoice/impostos indiretos/reconciliação, mas o **parceiro permanece seller of record**; CC Flex exige **PartnerEdge Sell** (não Build) | "Vender no papel da SAP" não existe via Build/Store; o caminho real (SolEx) é seletivo e vem **depois** da tração, não antes | [Cloud Choice Flex](https://support.sap.com/content/s4m/help/pship/program/flex.html) |
| F6 | Certificação SAP cobre **integração + cloud quality check + static security scan**; **não** cobre SOC 2, GDPR/DPA nem postura organizacional. DPAs da SAP valem para SAP Cloud Services, não para IP de parceiro | GDPR/segurança organizacional é responsabilidade nossa perante o cliente, sempre — nenhum selo SAP absorve isso | [Premium Certification](https://www.sap.com/documents/2021/03/382f1d07-697e-0010-bca6-c68f7e60039b.html) · [DPA SAP](https://assets.cdn.sap.com/agreements/product-use-and-support-terms/dpa/data-processing-agreement-for-sap-services-english-v4-2022.pdf) |
| F7 | **SAP Endorsed Apps é invitation-only** (premium certification + evidência de adoção + alinhamento de roadmap, com renovação); pequenas entram por **nicho vertical profundo** (ex.: SCT Software, DataXstream), nunca por capability horizontal | Endorsed é consequência de tração, não meta de ano 1. Escada: PartnerEdge Build → Certified → Store transacional → 3–5 clientes referenciáveis → aí Endorsed vira plausível | [Programa Endorsed](https://store.sap.com/certifications/sap-endorsed-apps) · [Framework jan/2026](https://news.sap.com/2026/01/updates-sap-integration-certification-program-partner-built-solutions/) |
| F8 | Store 2026 ganhou catálogo personalizado, transparência de preço "comparável a AWS/Azure marketplaces", simulação de quote e **fechamento 100% digital sem assinatura manual** | A SAP está construindo exatamente a máquina que o nosso motion precisa — apostar no Store é andar com a plataforma, não contra | [SAP News jul/2026](https://news.sap.com/2026/07/sap-store-expands-self-service-partners-better-pricing-faster-approvals/) |

## 3. Perguntas abertas — só a SAP responde (levar ao partner manager, por escrito)

Prioridade na ordem. **P1–P3 decidem se o Store é canal ou só vitrine para nós.**

| # | Pergunta | O que decide |
|---|---|---|
| P1 | Parceiro **Build** com **entidade brasileira** pode habilitar **self-service checkout** na listagem? Em quais geografias de cliente? | Viabilidade do canal inteiro |
| P2 | Com checkout habilitado e **cliente na UE**: quem emite a fatura, em que moeda, e como o IVA é tratado (reverse charge? SAP como intermediária tributária?) | Se os atritos de moeda/IVA morrem de fato — o FAQ público só detalha *sales tax* dos EUA |
| P3 | O cliente precisa **cadastrar a MAV como fornecedor** no ERP dele, ou a transação corre sob o relacionamento (e cadastro) que ele já tem com a SAP? | O maior "não" da lista (ver §5) |
| P4 | Termos **click-through** padrão do Store dispensam contrato bilateral? Existe teto de valor para isso? | Se jurídico do cliente entra ou não no fluxo |
| P5 | **Free trial no Store**: pode ser self-service real (provisiona sem intervenção), ou "Demo"/"Trial" mediado por aprovação do parceiro? | A promessa de onboarding em 2h |
| P6 | Existe mecanismo para o cliente consumir **cloud commitment/credits SAP** comprando IP de parceiro? (Se sim: nome do programa + documento) | Hipótese atraente e **não confirmada** — tratar como inexistente até prova |
| P7 | Restrição EEA/US do Private Offers: vale para o **parceiro** também? Há roadmap de expansão geográfica? | Plano B para deals maiores/negociados no futuro |
| P8 | Requisitos e custo de **certificação** para listagem transacional (por solução? por versão? renovação?) | Timing: certificar sob demanda vs. antes |

## 4. Definições pendentes — internas (ninguém resolve por nós)

| # | Decisão | Recomendação atual | Vira |
|---|---|---|---|
| D1 | **Região BTP do provider subaccount** para atender cliente europeu (residência de dados) | Rodar em região UE (ex.: Frankfurt) desde o primeiro cliente europeu — decidir **antes**, migrar depois é caro | ADR |
| D2 | **Escopo de dado pessoal**: o produto precisa processar dado pessoal fora da subaccount do cliente? Dá para afirmar "o dado permanece na fronteira SAP/região UE"? | Minimizar por arquitetura — encolhe a conversa GDPR de projeto para parágrafo; base já existe (ADR-0018 `@PersonalData`) | ADR/PLAN |
| D3 | **DPA próprio** (template pronto, pré-assinado, com lista de subprocessadores — incl. provedores de IA) | Fazer antes do primeiro lead europeu; sob pressão de deal custa semanas | Jurídico |
| D4 | **Buyer Pack público** (página única linkada da listagem: preço, termos, DPA, subprocessadores, residência de dados, arquitetura/segurança, trial, faturamento, cancelamento, pré-requisitos das 2h de onboarding) | Montar junto com a listagem — é o que transforma "vou acionar 4 departamentos" em "leio e decido" | Marketing/produto |
| D5 | **Pacote de segurança sem SOC 2**: questionário auto-respondido (SIG/CAIQ), sumário de pentest, e o argumento arquitetural "roda dentro do BTP, região UE, XSUAA/IAS — a fronteira de confiança que você já aprovou ao contratar a SAP" | SOC 2/ISO 27001 não é realista agora; o substituto arquitetural é forte **se** D1/D2 forem bem decididos | Doc + pentest |
| D6 | **Preço vs. alçada**: validar que USD 2k/mês fica abaixo da alçada discricionária típica nos mercados-alvo (UE/EUA) e que a cota de créditos não gera fatura variável que dispare re-aprovação | Preço previsível > preço baixo: surpresa de billing reabre o processo de compra | Pricing |
| D7 | **Topo de funil**: Store fecha mas não gera demanda (F1). Definir motor de descoberta: SAP Community, conteúdo técnico, LinkedIn, relacionamento com AEs SAP | Sem isso a listagem é prateleira num catálogo de 3.600 itens | Plano de marketing |
| D8 | **Mercado doméstico vs. internacional**: se P1–P2 saírem restritivas para o Brasil, o Store vira canal só-exportação — faturamento Brasil segue direto (o operador considera esse problema resolvível localmente) | Decidir posicionamento por geografia, não improvisar por deal | Estratégia |

## 5. Riscos de "não" do comprador — o mapa

Princípio de design do funil: **toda pergunta que o comprador precisa *fazer* é um "não" em potencial.** Em ticket de USD 24k/ano, o custo de resolver cada atrito é fixo e não escala para baixo — o deal morre por burocracia antes de morrer por mérito.

### 5.1 O "não" estrutural: cadastro de fornecedor (vendor onboarding)

O maior risco individual — e a intuição do operador está correta: **para empresas fora do Brasil, abrir fornecedor novo é um processo pesado e desproporcional ao ticket.** Cadastrar um fornecedor estrangeiro num grupo europeu tipicamente envolve: due diligence da entidade (KYC/sanções), dados bancários internacionais validados, formulários fiscais, aprovação de compliance, às vezes política ativa de **redução de base de fornecedores** — semanas a meses, para um fornecedor de USD 2k/mês. Muitos compradores desistem não porque a solução não vale, mas porque **o processo interno custa mais que a anuidade**.

Por isso P3 (§3) é a pergunta mais importante da lista: se a transação via Store corre sob o relacionamento que o cliente **já tem com a SAP**, esse "não" morre por inteiro. Se não corre, o preço baixo perde grande parte da função.

### 5.2 Funil completo (cliente europeu como caso-base)

| Etapa | O "não" | Gravidade | Antídoto | Status |
|---|---|---|---|---|
| Descoberta → listagem | "Não tem preço público" → sai em 10s | Alta | Preço publicado (permite auto-qualificação contra a alçada) | D4/D6 |
| Compatibilidade | "Não sei se roda no meu landscape" | Média | Declarar S/4HANA (Cloud/on-prem), pré-requisitos de subaccount BTP | D4 |
| Confiança no fornecedor | "Empresa pequena, desconhecida, de outro país" | Alta | Certificação SAP, presença técnica na SAP Community, logos/referências | F7, D7 |
| **Cadastro de fornecedor** | "Abrir fornecedor estrangeiro leva meses" | **Crítica** | Self-service checkout — transação no trilho SAP (F2) | **P1/P3** |
| Jurídico | "Precisamos revisar/negociar o contrato" | Alta | Termos click-through publicados, não negociáveis neste tier | P4, D4 |
| GDPR/compliance | "Onde ficam os dados? Cadê o DPA?" | **Crítica** (UE) | Região BTP UE + DPA pronto + subprocessadores listados | D1–D3 |
| Security review | "Cadê o SOC 2 / preencham nosso questionário" | Alta | Argumento BTP-native + pacote D5; certificação SAP cobre só a parte técnica (F6) | D5 |
| Finanças/pagamento | "Como pago? Moeda? IVA? Fornecedor estrangeiro?" | Alta | Checkout do Store: cartão ou fatura (F3); IVA a confirmar (P2) | P2 |
| Decisão | "E se não funcionar? Lock-in?" | Média | Trial real self-service + cancelamento fácil + sem lock-in | P5 |
| Pós-compra | "A fatura variou, preciso re-aprovar" | Média | Cota de créditos com teto previsível; alerta antes de estourar | D6 |

### 5.3 Leitura do mapa

- Os dois "críticos" têm naturezas opostas: **cadastro de fornecedor** se resolve com um flag comercial da SAP (P1/P3 — fora do nosso controle, mas barato se existir); **GDPR/residência** se resolve com arquitetura nossa (D1–D3 — sob nosso controle, mas exige decisão antecipada).
- Só duas linhas do funil são sobre o produto. Todo o resto é atrito administrativo — e é exatamente o que o motion self-service + Store se propõe a eliminar. Se P1–P3 confirmarem, o funil encolhe para: descoberta → trial → cartão/fatura → uso.
- Lição do produto anterior (multi-tenant que não vendeu): a morte foi por **distribuição/acesso ao comprador**, não por arquitetura. Este mapa ataca as causas reais; manter multitenancy está correto para o motion atual.

## 6. Próximos passos sugeridos (ordem)

1. **Enviar P1–P8 ao partner manager SAP, por escrito** — P1–P3 primeiro; as respostas redesenham (ou confirmam) o restante deste documento.
2. **Decidir D1 (região UE) e D2 (escopo de dado pessoal)** — são decisões de arquitetura com prazo: precisam existir antes do primeiro lead europeu, e ficam mais caras a cada frente implementada.
3. **Montar o Buyer Pack (D4) em paralelo à listagem** — inclui D3 (DPA) e D5 (pacote de segurança).
4. **Analisar as ~63 soluções "BTP + Certified" do Store** — classificar ISV-de-produto vs. SI-empacotando-serviço e por nicho: responde se o mercado BTP compra *produto* ou contrata *projeto*, o principal risco estrutural da tese.
5. **Desenhar D7 (topo de funil)** — o Store não traz o lead; o LinkedIn→Store citado como jornada-alvo pressupõe presença ativa no LinkedIn/Community.

---

*Análise de consulta (2026-08-07), derivada de pesquisa em fontes públicas SAP — programas de parceria e mecânica do Store mudam com frequência; reconferir F1–F8 antes de decisões contratuais. Nada aqui é aconselhamento jurídico ou tributário: IVA UE × entidade brasileira e conteúdo do DPA exigem contador/advogado especializados.*
