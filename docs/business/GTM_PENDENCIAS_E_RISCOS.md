# Go-to-market via SAP Store — pendências, riscos de "não" e perguntas abertas

Consolidação da análise de canal: o que já está verificado sobre vender pela SAP Store, os análogos de mercado que provam o formato, o modelo comercial de créditos, as definições que faltam tomar, as perguntas que só a SAP responde e o mapa dos riscos de "não" do comprador — com foco em cliente internacional.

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
| F9 | Solução com **Buy Now** vai de seleção a acesso provisionado em **menos de 15 minutos**, "sem formulários, sem ligações"; **Get It Now** conecta ao parceiro e volta a ser venda assistida | O botão da listagem *é* o motion. Habilitar Buy Now não é detalhe de configuração: é a diferença entre o funil de §7.2 encolher ou permanecer inteiro | [SAP News jun/2026](https://news.sap.com/2026/06/how-customers-simplify-software-expansion-sap-store/) · [How to Buy](https://www.sap.com/store/how-to-buy.html) |
| F10 | **O suporte é do parceiro, não da SAP**: setup, onboarding e suporte contínuo são do vendor, e o cliente trata direto com ele. A SAP **não emite orçamento formal** para pedidos do Store | Suporte mínimo não é escolha de modelo — é a regra do canal. O produto precisa se explicar sozinho; wizard, content packs e copiloto são infraestrutura de canal, não enfeite | [How to Buy](https://www.sap.com/store/how-to-buy.html) · [SAP Store FAQ](https://www.sap.com/store/faq.html) |
| F11 | Pedidos de soluções de parceiros **multiplicaram por seis** (SAP, mai/2022, sobre os dois anos anteriores); **67% dos compradores B2B** preferem comprar sem representante de vendas | O canal cresce e a demanda está do lado certo. Ressalva: o número é de **pedidos**, não de receita, e é de 2022 | [SAP News mai/2022](https://news.sap.com/2022/05/sap-updates-pricing-structure-of-sap-store/) · [SAP News jun/2026](https://news.sap.com/2026/06/how-sap-store-is-changing-enterprise-software-procurement/) |
| F12 | Trials de parceiro são tipicamente de **30 dias e não convertem sozinhos** em assinatura paga | O trial não fecha a venda por inércia: a conversão precisa ser conquistada dentro do produto, no primeiro resumo entregue | [SAP Store FAQ](https://www.sap.com/store/faq.html) |
| F13 | A seção **Security and compliance** da listagem é **auto-declaração do publisher** — o texto padrão diz: *"SAP does not control these policies and procedures; the publisher is solely responsible for the accuracy"*. O único sinal verificado pela SAP na listagem é a certificação (F6) | Não existe "ser listado como seguro pela SAP": marcar checkbox sem lastro é risco jurídico do publisher; deixar ISO 27001/SOC em branco é normal para ISV pequeno. O lastro de cada declaração nossa está em D5a–D5e | Texto padrão da seção *Technical Information* de listagem real do SAP Store (colado pelo operador, verificado 2026-08-09) |

## 3. O formato que já deu certo — análogos de mercado

A tese de "produto pequeno, função específica, sem consultoria" não é hipótese: já existe no Store e sustenta vendors há anos.

O caso mais documentado é a **Figaf** (Dinamarca, fundada por um SAP Mentor): [preço na vitrine — 600 EUR/mês para DevOps de 40 iFlows, 1.000 EUR/mês para testes, 200 EUR por sistema para alerta](https://figaf.com/pricing/), trial de 30 dias sem cartão de crédito e nenhuma etapa de cotação. Mesmo formato, com função igualmente estreita: CloudDNA (CPI Monitoring), b.dgtal (Observability for Integration Suite), WHINT (três produtos de uma função cada), Oriwin (Advanced Monitoring for SAP BTP), BeNeering, Skybuffer, e os catálogos de conectores avulsos da Advantco e da Kate — um SKU por adapter.

Duas leituras que mudam decisão:

| Achado | Consequência |
|---|---|
| Quase todo o formato low-touch do Store se concentra em **tooling de integração** — onde existe comprador técnico que decide sozinho, com dor recorrente e orçamento pequeno. Fora dali o formato é raro | Reforça entrar pela porta com tráfego provado (a área de **Integração** do posicionamento) e expandir para Basis, negócio S/4 e segurança depois. Também é alerta: o comprador-alvo do produto é gestor de operações, **parecido mas não idêntico** ao desenvolvedor de integração que sustenta esses casos |
| A faixa de preço observável do formato é **~200–1.000 EUR/mês** | Fica **abaixo** dos ~USD 2k/mês assumidos em §1. Não invalida a tese — Figaf é um ponto e cobre escopo mais estreito que o nosso — mas é o único dado público de âncora e precisa entrar na decisão de preço (D6), não ser contornado |

**Limite honesto:** nenhum desses vendors publica receita. "Deu certo" aqui significa canal crescendo (F11) e vendors permanecendo com preço público por anos — não retorno auditado.

## 4. Modelo comercial — crédito único

A decisão estrutural está no [ADR-0021](../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md); aqui fica só a leitura comercial.

O cliente vê **uma moeda: crédito**. Compra em três camadas, todas pelo mesmo Buy Now: tier gratuito com cota (o funil), assinatura base com créditos incluídos, e **pacotes pré-pagos avulsos recompráveis à vontade** — o modelo medido entra como rede de segurança para overage e, por escolha explícita do cliente, como **plano pós-pago integral com teto obrigatório** (mecânica de reporte de uso na Store pendente de confirmação — P9). É a mecânica que a própria SAP usa nas AI Units (moeda pré-paga, medida por ação, com overage à parte).

O que o crédito cobre depende do modo de IA, e é isso que dá resposta para cliente com e sem entitlement de IA:

| Modo | Pré-requisito | Crédito cobre | Quem fatura a IA |
|---|---|---|---|
| **MAV-hosted** (padrão) | nenhum | plataforma + IA | MAV, dentro do crédito |
| **BYO AI Core** | AI Core Extended próprio | só plataforma | SAP, direto ao cliente |
| **Sem IA** (determinístico) | nenhum | só plataforma | não se aplica |

Três consequências para a venda:

1. **A objeção "não temos IA" morre.** O padrão não exige entitlement nenhum, e quem não quer IA usa o modo determinístico com o ciclo de monitoramento íntegro.
2. **Fronteira dos créditos BTP — não confundir.** Créditos BTP/CPEA/BTPEA do cliente pagam serviços SAP (inclusive o AI Core dele no modo BYO), **não** a assinatura do produto. Enquanto P6 (§5) não for respondida por escrito, nenhum material de venda pode sugerir o contrário.
3. **Fatura previsível protege a compra.** O pré-pago com teto configurável pelo cliente ataca diretamente o risco de "pós-compra" do funil (§7.2): fatura que varia sozinha dispara re-aprovação interna.

## 5. Perguntas abertas — só a SAP responde (levar ao partner manager, por escrito)

Prioridade na ordem. **P1–P3 decidem se o Store é canal ou só vitrine para nós.**

| # | Pergunta | O que decide |
|---|---|---|
| P1 | Parceiro **Build** com **entidade brasileira** pode habilitar **self-service checkout** na listagem? Em quais geografias de cliente? | Viabilidade do canal inteiro |
| P2 | Com checkout habilitado e **cliente na UE**: quem emite a fatura, em que moeda, e como o IVA é tratado (reverse charge? SAP como intermediária tributária?) | Se os atritos de moeda/IVA morrem de fato — o FAQ público só detalha *sales tax* dos EUA |
| P3 | O cliente precisa **cadastrar a MAV como fornecedor** no ERP dele, ou a transação corre sob o relacionamento (e cadastro) que ele já tem com a SAP? | O maior "não" da lista (ver §7) |
| P4 | Termos **click-through** padrão do Store dispensam contrato bilateral? Existe teto de valor para isso? | Se jurídico do cliente entra ou não no fluxo |
| P5 | **Free trial no Store**: pode ser self-service real (provisiona sem intervenção), ou "Demo"/"Trial" mediado por aprovação do parceiro? | A promessa de onboarding em 2h |
| P6 | Existe mecanismo para o cliente consumir **cloud commitment/credits SAP** comprando IP de parceiro? (Se sim: nome do programa + documento) | Hipótese atraente e **não confirmada** — tratar como inexistente até prova |
| P7 | Restrição EEA/US do Private Offers: vale para o **parceiro** também? Há roadmap de expansão geográfica? | Plano B para deals maiores/negociados no futuro |
| P8 | Requisitos e custo de **certificação** para listagem transacional (por solução? por versão? renovação?) | Timing: certificar sob demanda vs. antes |
| P9 | Quais **modelos de pricing** a listagem de parceiro Build suporta na prática (flat, tiered, **medido por uso**) e como o parceiro **reporta consumo** ao billing da Store — inclusive para entidade brasileira? | Viabilidade do plano pós-pago opt-in e da rede de segurança de overage ([ADR-0021](../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md), Decisão 2) — a afirmação de suporte a medido no Contexto do ADR ainda não tem fonte escrita |

## 6. Definições pendentes — internas (ninguém resolve por nós)

| # | Decisão | Recomendação atual | Vira |
|---|---|---|---|
| D1 | **Região BTP do provider subaccount** para atender cliente europeu (residência de dados) | Rodar em região UE (ex.: Frankfurt) desde o primeiro cliente europeu — decidir **antes**, migrar depois é caro | ADR |
| D2 | **Escopo de dado pessoal**: o produto precisa processar dado pessoal fora da subaccount do cliente? Dá para afirmar "o dado permanece na fronteira SAP/região UE"? **Recorte concreto (2026-08-09): username em evento normalizado É dado pessoal** — quem-fez-o-quê é o conteúdo do produto; masking do Orchestration e `@PersonalData` (ADR-0018) devem cobri-lo explicitamente | Minimizar por arquitetura — encolhe a conversa GDPR de projeto para parágrafo; base já existe (ADR-0018 `@PersonalData`) | ADR/PLAN |
| D3 | **DPA próprio** (template pronto, pré-assinado, com lista de subprocessadores — incl. provedores de IA). **Desdobrado em D3a–D3b (2026-08-09)** a partir da análise "por onde os dados passam" | Fazer antes do primeiro lead europeu; sob pressão de deal custa semanas | Jurídico |
| D3a | **Mapa de fluxo de dados + lista completa de subprocessadores**: fonte → HANA (HDI/tenant) → Object Store (prefixo/tenant) → saídas (digest por SMTP; extração baixada auditada; inferência via Orchestration). Subprocessadores: SAP/BTP, hyperscaler do Object Store da região, **relay SMTP** (o digest carrega dado pessoal — F13/D2), provedores de modelo via Orchestration. O modo destination-do-tenant (ADR-0006) **remove o relay da lista** para quem o usa | "Dado passa por servidor do fornecedor" não fere compliance — fere passar **sem documentar**: o mapa + DPA é o que transforma o modelo processor em relação contratada. Anexo do DPA e seção do Buyer Pack | Doc (DPA/Buyer Pack) |
| D3b | **TOM de acesso do operador MAV**: admins nomeados, MFA, acesso a conteúdo de tenant só sob procedimento logado (break-glass), sem acesso permanente. A trilha do produto (change log + ALS) cobre ações **no produto** — o acesso por baixo (HDI, bucket, relay) é estruturalmente invisível a ela e só se governa por controle organizacional declarado | É a pergunta que o comprador conservador realmente faz ("quem na MAV vê meu dado?") — e que **nenhuma topologia responde sozinha**: mesmo em BYO-tudo o dado passa pelo HANA do provider | Doc (TOM no DPA) |
| D4 | **Buyer Pack público** (página única linkada da listagem: preço, termos, DPA, subprocessadores, residência de dados, arquitetura/segurança, trial, faturamento, cancelamento, pré-requisitos das 2h de onboarding) | Montar junto com a listagem — é o que transforma "vou acionar 4 departamentos" em "leio e decido" | Marketing/produto |
| D5 | **Pacote de segurança sem SOC 2**: questionário auto-respondido (SIG/CAIQ), sumário de pentest, e o argumento arquitetural "roda dentro do BTP, região UE, XSUAA/IAS — a fronteira de confiança que você já aprovou ao contratar a SAP". **Desdobrado em D5a–D5e (2026-08-09)** a partir do mapeamento dos checkboxes da listagem (F13) | SOC 2/ISO 27001 não é realista agora; o substituto arquitetural é forte **se** D1/D2 forem bem decididos | Doc + pentest |
| D5a | **Gestão contínua de vulnerabilidades**: scan de dependências no CI, SLA interno de patch e **canal público de report** (security policy publicada + contato) | Fecha o lastro do checkbox *"Secured against software vulnerabilities"* — o static scan da certificação cobre só uma foto; o comprador pergunta pelo processo. Custo de dias, não meses | CI + doc |
| D5b | **Secure SDLC statement** (2–3 páginas): nomear a metodologia já existente (PLAN/PROMPT/DT, DoD de 3 portas, revisão adversarial, CI) na linguagem que o comprador procura — threat model, security testing, vulnerability response | O processo **já existe e é raro no porte da MAV**; falta só o documento que o traduz. Lastro do checkbox *"Follows secure SDLC"* | Doc |
| D5c | **Política de privacidade pública da MAV** (URL): a listagem aponta explicitamente para a política **do publisher** ("SAP's privacy policy is not applicable") | **Pré-requisito de listagem**, não opcional; entra no Buyer Pack (D4) junto com DPA (D3) e subprocessadores | Jurídico + site |
| D5d | **Seção Security & Compliance do Buyer Pack com os 6 argumentos de produto**, cada um com o ADR/teste que o prova: (1) somente leitura por construção no nível da conexão — credencial de escrita recusada (ADR-0010); (2) IA nunca toca sistemas conectados, gate único anti prompt-injection (ADR-0010); (3) trilha à prova do próprio admin — change log append-only por trigger + espelho no ALS (ADR-0010/0018); (4) isolamento estrutural por tenant — container HDI + prefixo no object store + resource group de IA (ADR-0014/0008/0011); (5) credencial de fonte nunca no produto — Destination Service (ADR-0019); (6) dado do cliente nunca vetorizado + masking gerenciado (ADR-0012) | É a resposta ao "cadê o SOC 2?": para produto de **custódia de evidência**, garantia estrutural verificável por teste vale mais que selo genérico. Os checkboxes não capturam nada disso — o texto do Buyer Pack captura | Doc (Buyer Pack) |
| D5e | **Mapa das declarações da listagem** — o que marcamos hoje (*Encrypted channels*, *Configurable authentication*, *Functional correctness*), o que marca após dever de casa (*Vulnerabilities* ← D5a; *Secure SDLC* ← D5b; *EU data privacy* ← D1–D3), o que fica **em branco** (ISO 27001, SOC 1/2) | Declaração é responsabilidade legal do publisher (F13) — o mapa impede marcar por otimismo. Revisar a cada mudança de arquitetura ou conquista de certificação | Checklist da listagem |
| D6 | **Preço vs. alçada**: validar que USD 2k/mês fica abaixo da alçada discricionária típica nos mercados-alvo (UE/EUA) e que a cota de créditos não gera fatura variável que dispare re-aprovação. **Confrontar com a faixa observável de ~200–1.000 EUR/mês do formato (§3)** — o valor assumido está acima do único dado público de âncora | Preço previsível > preço baixo: surpresa de billing reabre o processo de compra. A mecânica (crédito único, pré-pago, teto) está decidida no [ADR-0021](../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md); o que falta é o **valor** | Pricing |
| D7 | **Topo de funil**: Store fecha mas não gera demanda (F1). Definir motor de descoberta: SAP Community, conteúdo técnico, LinkedIn, relacionamento com AEs SAP | Sem isso a listagem é prateleira num catálogo de 3.600 itens | Plano de marketing |
| D8 | **Mercado doméstico vs. internacional**: se P1–P2 saírem restritivas para o Brasil, o Store vira canal só-exportação — faturamento Brasil segue direto (o operador considera esse problema resolvível localmente) | Decidir posicionamento por geografia, não improvisar por deal | Estratégia |
| D9 | **Tenant gerenciado para cliente sem BTP** (perfil ECC do roadmap do conector Add-on MAV): a assinatura SaaS multitenant pressupõe subaccount consumidor — cliente sem BTP exige que a MAV crie e administre um **subaccount consumidor em nome dele**. Quem administra, quem responde, como entra/sai do ciclo mtxs | Viável operacionalmente, mas é decisão com custo e responsabilidade — decidir **antes** de vender ao primeiro cliente ECC, não durante. A IA não é problema nesse perfil: o usuário acessa a UI e o copiloto pelo browser, e a inferência é central (ADR-0011) — o add-on é plano de dados puro, sem LLM em ABAP | ADR (quando a frente do add-on abrir) |
| D10 | **Funil próprio para o perfil ECC**: cliente sem BTP não passa pelo Buy Now (F9) — é **venda assistida por definição**, com CAC diferente e candidato natural ao canal de parceiros/SIs que já operam a migração ECC→S/4 | Não tratar como defeito do motion Store: é um segundo funil, com preço/empacotamento próprios. O Get It Now da listagem pode ser a porta desse perfil | Estratégia/vendas |
| D11 | **Jurisdição agravada no perfil ECC**: o dado sai do datacenter do cliente para a região BTP da MAV — o cliente de menor maturidade cloud é o de maior desconfiança sobre "meu log saindo de casa" | D1 (região) e D2 (escopo de dado pessoal) ficam **mais** críticos nesse perfil; o argumento "mesma IA governada do cliente BTP maduro" é defesa, não concessão | Vendas + D1/D2 |
| D12 | **Qualificar a promessa de 2h por tipo de fonte** na listagem e no Buyer Pack: fonte BTP (Audit Log) é self-service real — o cliente cria a destination na própria subaccount ([ADR-0023](../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md)); fonte on-premise (S/4 privado, futuro ECC/add-on) exige **Cloud Connector do cliente conectado à subaccount dele** e a destination correspondente — passo de infraestrutura que não cabe em 2 h | Promessa não qualificada vira expectativa frustrada dentro do trial de 30 dias (F12) — exatamente onde a conversão se decide | Listagem/D4 |
| D13 | **Digest mínimo por default** (ponteiro, não carga): e-mail carrega contagens, severidades e link profundo autenticado — payload do evento (usuários, valores, detalhes) só dentro da UI; digest completo como opt-in por tenant | Encolhe o problema de compliance do SMTP na raiz — relay transportando estatística agregada, não dado pessoal (D2/D3a) — a ~5% do custo da alternativa BYO; de quebra reforça o produto como o lugar da evidência. É decisão de **funcionalidade**, não só doc | ADR (quando a frente de notificação evoluir) |

### 6.1 Decisão registrada (2026-08-09) — topologia provider-hosted mantida

**Veredicto do operador:** SMTP e Object Store permanecem **serviços internos do produto** (provider-hosted, zero-config). A alternativa avaliada — cortar os serviços do provider e exigir que o cliente traga notificação e storage próprios ("BYO obrigatório") — foi **rejeitada**. Registrado para a discussão não recomeçar do zero.

Os três motivos, em ordem de peso:

1. **Ninguém verificável premia o corte.** A regra de decisão do operador era "só cortar se SAP ou instituição premiar a topologia com selo ou destaque na listagem". Resposta factual: **não existe** — a seção Security & Compliance da listagem é auto-declaração (F13), a certificação SAP não mede topologia de dados (F6), e ISO/SOC certificam governança do que se tem, não ter menos. Sem prêmio externo, o corte seria discurso do provider — ganho comercial ~zero.
2. **BYO obrigatório destrói o motion.** O trial converte no primeiro resumo entregue (F12) — impossível se o primeiro e-mail depende do relay do cliente; as 2 h viram projeto de infraestrutura (o wizard "destinatários" viraria "traga credencial SMTP + bucket"); e o custo **inverte**: infra do provider é marginal perto de HANA/AI Core, enquanto BYO transfere o custo para suporte (debugar SPF/DKIM, firewall e permissão de bucket do cliente — com F10 dizendo que o suporte é todo nosso).
3. **A válvula já existe e atende o conservador sem custo prévio:** IA → BYO AI Core (ADR-0011); notificação → destination do próprio tenant (ADR-0006, modo avançado — **já decidido**); evidência → export para bucket do cliente fica **projetado, não construído** — só vira código quando um contrato pagar (invariante 11 do AGENTS.md: nada sem consumidor). Se a SAP um dia criar selo para a topologia, a válvula permite pivotar sem reescrever.

O ganho de segurança real para o cliente conservador não está na topologia — está no que é **auditável em documento**: digest mínimo (D13), lista curta de subprocessadores (D3a), TOM de acesso do operador (D3b) e o pacote D5. ~80% do benefício do corte, a ~5% do custo.

## 7. Riscos de "não" do comprador — o mapa

Princípio de design do funil: **toda pergunta que o comprador precisa *fazer* é um "não" em potencial.** Em ticket de USD 24k/ano, o custo de resolver cada atrito é fixo e não escala para baixo — o deal morre por burocracia antes de morrer por mérito.

### 7.1 O "não" estrutural: cadastro de fornecedor (vendor onboarding)

O maior risco individual — e a intuição do operador está correta: **para empresas fora do Brasil, abrir fornecedor novo é um processo pesado e desproporcional ao ticket.** Cadastrar um fornecedor estrangeiro num grupo europeu tipicamente envolve: due diligence da entidade (KYC/sanções), dados bancários internacionais validados, formulários fiscais, aprovação de compliance, às vezes política ativa de **redução de base de fornecedores** — semanas a meses, para um fornecedor de USD 2k/mês. Muitos compradores desistem não porque a solução não vale, mas porque **o processo interno custa mais que a anuidade**.

Por isso P3 (§5) é a pergunta mais importante da lista: se a transação via Store corre sob o relacionamento que o cliente **já tem com a SAP**, esse "não" morre por inteiro. Se não corre, o preço baixo perde grande parte da função.

### 7.2 Funil completo (cliente europeu como caso-base)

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

### 7.3 Leitura do mapa

- Os dois "críticos" têm naturezas opostas: **cadastro de fornecedor** se resolve com um flag comercial da SAP (P1/P3 — fora do nosso controle, mas barato se existir); **GDPR/residência** se resolve com arquitetura nossa (D1–D3 — sob nosso controle, mas exige decisão antecipada).
- Só duas linhas do funil são sobre o produto. Todo o resto é atrito administrativo — e é exatamente o que o motion self-service + Store se propõe a eliminar. Se P1–P3 confirmarem, o funil encolhe para: descoberta → trial → cartão/fatura → uso.
- Lição do produto anterior (multi-tenant que não vendeu): a morte foi por **distribuição/acesso ao comprador**, não por arquitetura. Este mapa ataca as causas reais; manter multitenancy está correto para o motion atual.

## 8. Próximos passos sugeridos (ordem)

1. **Enviar P1–P8 ao partner manager SAP, por escrito** — P1–P3 primeiro; as respostas redesenham (ou confirmam) o restante deste documento.
2. **Decidir D1 (região UE) e D2 (escopo de dado pessoal)** — são decisões de arquitetura com prazo: precisam existir antes do primeiro lead europeu, e ficam mais caras a cada frente implementada.
3. **Montar o Buyer Pack (D4) em paralelo à listagem** — inclui D3 (DPA) e D5 (pacote de segurança).
4. **Analisar as ~63 soluções "BTP + Certified" do Store** — classificar ISV-de-produto vs. SI-empacotando-serviço e por nicho: responde se o mercado BTP compra *produto* ou contrata *projeto*, o principal risco estrutural da tese.
5. **Desenhar D7 (topo de funil)** — o Store não traz o lead; o LinkedIn→Store citado como jornada-alvo pressupõe presença ativa no LinkedIn/Community.

---

*Análise de consulta (2026-08-07), derivada de pesquisa em fontes públicas SAP — programas de parceria e mecânica do Store mudam com frequência; reconferir F1–F8 antes de decisões contratuais. Nada aqui é aconselhamento jurídico ou tributário: IVA UE × entidade brasileira e conteúdo do DPA exigem contador/advogado especializados.*
