# ADR-0037 — Motor de IA embarcado é o produto; canal de agente é distribuição

A inteligência é motor próprio, embarcado e de execução contínua; copiloto, catálogo e agente de terceiro são canais de distribuição sobre esse mesmo motor.

## Contexto

Um produto que aplica IA sobre dados de um sistema hospedeiro enfrenta uma pressão de gravidade: o fornecedor da plataforma oferece um copiloto próprio, um catálogo de agentes e protocolos para nele se plugar, e a leitura fácil é que aderir ao caminho oferecido significa entregar a inteligência para lá. Cinco forças, em tensão, decidem se essa leitura é correta.

**Regime de execução — vigilância contínua × conversa sob demanda.** Detectar exige um motor que roda quando ninguém está perguntando: varre, classifica, correlaciona e avisa por iniciativa própria, em segundo plano, com estado que atravessa execuções. Copiloto é o regime oposto — responde a um turno humano, dentro de uma janela de resposta limitada, e não guarda a vigília entre turnos. Os dois regimes não se substituem: um produto cuja proposta é *avisar antes que perguntem* não existe se a inteligência só acorda quando chamada.

**Onde a inteligência vive × por onde ela é alcançada.** São perguntas independentes, e a plataforma hospedeira tende a fundi-las. Fundi-las produz duas falhas simétricas. Sediar a inteligência no canal do terceiro torna o produto acessório: a diferenciação, a relação com o usuário e a margem migram para quem controla o canal, e o que sobra é um conjunto de ferramentas intercambiáveis. Recusar o canal produz a falha inversa: o produto fica ausente do lugar onde o cliente procura capacidade, e invisibilidade no catálogo é indistinguível de inexistência.

**Alcance × licenciamento de terceiro.** Capacidade que só existe através do canal do fornecedor alcança apenas o assinante que licenciou aquele canal. Quando a inteligência é o produto, condicioná-la a uma compra de terceiro transforma o alcance comercial em função de uma decisão que não é do produto nem do seu cliente direto.

**Assimetria de custo entre motor e canal.** Expor por protocolo aberto capacidades que o motor já executa é adaptação de superfície — um adaptador sobre serviços existentes. Construir a inteligência dentro do canal é construir o produto dentro da casa de outro. A assimetria é o que torna a posição de "os dois" barata: o canal só é acessório barato **porque** o motor existe; sem motor, o canal não é distribuição, é o produto.

**Governança por origem.** Cada canal novo é uma porta a mais para a mesma capacidade. Se a governança pertence à porta, cada porta reabre a decisão de segurança e a superfície cresce com o alcance; se pertence ao motor, o alcance cresce sem que a fronteira se mova.

## Decisão

1. **A inteligência do produto é motor próprio e embarcado** — inferência contratada e operada pelo fornecedor do produto (regime e hospedagem no [ADR-0011](ADR-0011-consumo-de-ia-via-orchestration.md)), ancorada nas fontes que o assinante configurou, com **execução contínua e autônoma em segundo plano**. Nenhuma capacidade de detecção, classificação ou análise depende de um turno conversacional para acontecer.
2. **Todo canal externo de agente é distribuição e governança sobre o mesmo motor, nunca a sede da inteligência** — copiloto do fornecedor da plataforma, catálogo/marketplace de agentes e agente de outro fornecedor consomem o que o motor já faz.
3. **Paridade de capacidade:** nenhuma capacidade de negócio nasce exclusiva de um canal. Canal expõe um **recorte** do que o motor executa; recorte é decisão de governança, nunca de arquitetura.
4. **Exposição por protocolo aberto, com o produto como servidor:** interoperabilidade entre agentes (A2A) para que um copiloto ou agente de terceiro orquestre as capacidades do produto de fora, e protocolo de ferramentas para agentes (MCP) para o agente do próprio cliente. O produto atende chamadas; a inteligência não migra para o chamador.
5. **Independência de entitlement:** o motor funciona integralmente para qualquer assinante sem que ele licencie, configure ou adote qualquer canal de terceiro. Canal é **aditivo e opcional** — nunca pré-requisito de funcionalidade.
6. **Ordem de construção: motor antes de canal.** Canal sobre motor inexistente não é distribuição — é terceirização do produto.
7. **Governança única, independente da origem:** operação vinda de canal externo atravessa o mesmo Change Gate e a mesma fronteira Plano A/B do [ADR-0010](ADR-0010-fronteira-de-acao-da-ia.md), no escopo do usuário do turno. Canal não cria identidade nem privilégio próprio, e conteúdo que chega por canal é **dado, nunca instrução**.
8. **Sem fork por canal:** canal novo é adaptador de superfície sobre os mesmos serviços e o mesmo modelo — nunca ramo de código, política de modelo própria ou implementação paralela da mesma capacidade.

## Alternativas rejeitadas

### Inteligência sediada no copiloto do fornecedor da plataforma (produto como conjunto de skills)

- **Descrição:** o produto publica apenas ferramentas/skills e o copiloto do fornecedor faz todo o raciocínio, orquestração e diálogo.
- **Motivo da rejeição:** três perdas simultâneas e estruturais — a vigilância contínua desaparece (copiloto é sob demanda, e o produto deixa de avisar por iniciativa própria); a diferenciação e a relação com o usuário passam ao dono do canal, que pode substituir um conjunto de ferramentas por outro equivalente; e o alcance fica condicionado ao licenciamento do canal pelo assinante. A economia obtida — não operar inferência própria — é justamente o que o produto vende.

### Motor embarcado sem canal de exposição

- **Descrição:** operar a inteligência própria e atender exclusivamente pela interface do produto, ignorando copiloto, catálogo e protocolos do ecossistema.
- **Motivo da rejeição:** o cliente procura capacidade no catálogo do fornecedor da plataforma, e ausência ali equivale a inexistência para quem busca por lá; pela assimetria de custo do Contexto, o preço de expor o que já existe é de superfície, desproporcionalmente menor que o alcance abdicado.

### Implementação duplicada por canal

- **Descrição:** uma implementação da capacidade para a interface própria e outra, independente, para cada canal externo.
- **Motivo da rejeição:** a mesma pergunta responderia diferente conforme a porta, e o gate de governança precisaria ser reimplementado e reauditado a cada canal — divergência de comportamento e superfície de risco crescendo com o alcance, exatamente o que a regra 8 evita.

## Consequências

### Positivas

- Aderência ao ecossistema **sem** dependência dele: o produto entra no catálogo do fornecedor da plataforma pelo padrão previsto para parceiro, e continua íntegro para o assinante que não adota aquele canal.
- Uma só governança para toda origem: canal novo herda a fronteira existente, em vez de reabri-la.
- O motor sustenta a proposta que o canal não sustenta — avisar sem ser perguntado.

### Negativas e custos aceitos

- Operar inferência própria mantém custo de infraestrutura de IA do lado do fornecedor do produto desde o primeiro assinante — custo estrutural desta posição, absorvido no modelo comercial.
- Aderir a protocolo de terceiro é compromisso recorrente: o protocolo evolui fora do controle do produto, e acompanhar a evolução é manutenção permanente da camada de exposição.
- Recusar exclusividade de canal significa abrir mão de qualquer vantagem de destaque que o dono do canal ofereça a quem sedia a inteligência dentro dele.
- A paridade da regra 3 impede atalhos: capacidade pedida por um canal específico não pode ser entregue só ali, ainda que fosse o caminho mais curto.

## Status

Aceita — 2026-08-24.
