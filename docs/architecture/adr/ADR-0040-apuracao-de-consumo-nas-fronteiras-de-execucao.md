# ADR-0040 — Apuração de consumo nas fronteiras de execução; a tarifa decide o que é cobrado

Todo trabalho do produto é apurado por construção na fronteira que o executa (job, política, canal); a tarifa versionada decide o que vira débito, e apurado nunca é sinônimo de cobrado.

## Contexto

Cobrança por consumo pressupõe que o consumo seja apurado — e a forma de apurar decide a cobertura. Quando cada funcionalidade chama explicitamente um contador, a cobertura passa a depender da memória de quem constrói cada módulo: a omissão é silenciosa, porque o produto funciona igual com ou sem o contador, e o defeito só aparece na fatura. Um teste que confere "toda métrica emitida tem preço" não alcança o módulo que não emite nada. Quanto mais o produto cresce, mais lugares existem para esquecer, e o custo de manter a cobertura cresce com o número de módulos, não com o número de fronteiras.

O custo de servir tem três naturezas distintas, e um único tipo de contagem não captura as três. **Processamento** é tempo de execução no runtime do produto: contar execuções não distingue a varredura de dois segundos da varredura de dois minutos. **Recurso precificado por terceiro** (token de inferência, mensagem entregue, byte escrito em armazenamento de objetos) tem uma fatura própria que a fronteira de execução não enxerga — só o ponto que consome o recurso sabe quanto consumiu. **Ocupação** é custo enquanto dura: dado retido custa todo dia em que está retido, e uma contagem feita só na escrita cobra o primeiro dia e esquece os demais.

Apurar e cobrar são perguntas diferentes. Parte do trabalho existe por decisão do próprio produto (expurgo de retenção, arquivamento, reconciliação, vigilância de silêncio) e cobrá-lo pune o cliente por escolhas que não são dele; não apurá-lo, porém, esconde do fornecedor quanto custa servir cada assinante — exatamente o número de que a calibração de preços precisa. Um sistema que só apura o que cobra fica cego para o próprio custo.

A origem de uma chamada muda a escala do consumo sem mudar a operação. Um humano na interface do produto faz um número de leituras limitado pelo próprio humano; um agente automático em laço repete a mesma leitura centenas de vezes por tarefa. Cobrar a leitura da tela transforma a interface num taxímetro e pune o uso normal; não cobrar a leitura por agente deixa o custo sem teto. A distinção que importa é a origem, não o verbo.

A unidade comercial, os pacotes e o que cada modo de IA cobra não entram na tensão: são propriedade do [ADR-0021](ADR-0021-unidade-comercial-credito-unico.md). O teto de tokens e a ordem de degradação são do [ADR-0011](ADR-0011-consumo-de-ia-via-orchestration.md); a mecânica da fila é do [ADR-0016](ADR-0016-job-orchestration-unica.md); a distinção entre motor e canal é do [ADR-0037](ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md).

## Decisão

Adotamos a **apuração de consumo nas fronteiras de execução**, com a tarifa como única fonte do que é cobrado.

1. **Toda unidade de trabalho atravessa uma de três fronteiras, e é a fronteira que apura.** Execução de job pela fila única, execução de política periódica do worker e requisição atendida por um canal são as três portas por onde todo trabalho do produto passa. A fronteira registra tenant, classe do trabalho (kind do job, nome da política, identidade do canal), duração e desfecho. O módulo que executa não chama contador nenhum: um módulo novo é apurado desde o dia em que nasce, sem escrever uma linha de apuração. A tentativa que falha não é cobrada — é custo do fornecedor.
2. **Recurso precificado por terceiro e quantidade produzida apuram-se por declaração ao fecho.** Token de inferência, mensagem entregue, byte escrito em armazenamento e item de negócio aceito (o evento que entrou) são as únicas contagens explícitas admitidas: a fronteira não vê a fatura do terceiro nem sabe quantos itens o trabalho produziu. Cada quantidade tem **um** emissor, e o emissor a declara como resultado do trabalho — quem persiste é a fronteira, e só quando o trabalho conclui. Quantidade declarada por trabalho que falhou não é gravada.
3. **Ocupação apura-se por amostragem ao longo do tempo.** Dado retido gera contagem a cada dia em que está retido (registros × dias), e o conjunto amostrado deriva do mesmo registro que governa a retenção: entidade que entra no expurgo entra na amostra, sem lista paralela. A amostra do dia é única por construção (a repetição colide, nunca soma).
4. **Apurado não é cobrado: a tarifa decide.** A tabela de pesos versionada (sede: [ADR-0021](ADR-0021-unidade-comercial-credito-unico.md)) é a única que converte contagem em débito. Toda classe apurada tem entrada na tarifa — peso zero é entrada válida e significa "custo do fornecedor, incluído na assinatura". A paridade entre o que é apurado e o que a tarifa conhece é guardada por teste estrutural nos dois sentidos: classe registrada sem entrada e entrada sem classe registrada reprovam nomeando a diferença.
5. **A classe do trabalho é dimensão da contagem, não métrica nova.** A tarifa pesa por (métrica, dimensão) com peso padrão por métrica e sobrescrita por dimensão; uma classe nova nasce sem mudança de esquema e cai no peso padrão da métrica até a tarifa a nomear. Métrica desconhecida nunca inventa preço.
6. **Canal apura por chamada e por origem.** Requisição vinda de cliente técnico ou de agente é apurada com a identidade do canal; interação humana pela interface do produto não gera débito por chamada — esse custo vive na assinatura. A tarifa pode diferenciar canais, e a apuração por origem não cria implementação por canal: o canal continua adaptador de superfície.
7. **Apuração fora do caminho crítico.** A persistência da contagem roda depois do fecho do trabalho, em transação própria e curta, nunca dentro da transação do trabalho apurado; falha de apuração avisa e não derruba o trabalho, e perda de contagem é sempre a favor do cliente.

A decisão vale para todo consumo de plataforma e para o espelho do consumo de IA; não altera o contador rico de IA, que continua sendo o detalhe por operação e modelo do [ADR-0011](ADR-0011-consumo-de-ia-via-orchestration.md).

## Alternativas rejeitadas

### Apuração explícita por funcionalidade (um contador por módulo)

- **Descrição:** cada executor, política e handler chama o contador no próprio código, no ponto que julga adequado.
- **Motivo da rejeição:** a cobertura depende da memória de quem escreve cada módulo, e a omissão é indetectável por teste de sincronismo — ele só vê o que foi emitido. Pela primeira força do Contexto, o custo de manter a cobertura cresce com o número de módulos; apurar na fronteira faz esse custo crescer com o número de fronteiras, que é constante.

### Apuração na camada de dados (interceptar toda leitura e escrita no banco)

- **Descrição:** contar linhas lidas e escritas por tenant em um interceptador do banco, para que nenhum caminho de código escape.
- **Motivo da rejeição:** o custo da apuração fica comparável ao do trabalho apurado; um job lê e escreve muitas vezes, e a contagem não tem noção de unidade de trabalho, de sucesso nem de classe — é ruído sem preço possível. A fronteira de execução é onde o trabalho tem começo, fim, dono e desfecho.

### Rateio da fatura de nuvem por tenant

- **Descrição:** dividir o custo real de infraestrutura entre os assinantes por alguma proporção de uso e repassar a fatia.
- **Motivo da rejeição:** o cliente não consegue conferir a conta, e a fatura dele passa a variar com decisões de infraestrutura do fornecedor que ele não controla; exige alocação materializada e reconciliação contínua. Unidade física × tarifa publicada é conferível à mão — propriedade que o [ADR-0021](ADR-0021-unidade-comercial-credito-unico.md) exige do extrato.

### Cobrar toda requisição, inclusive a da interface do produto

- **Descrição:** apurar e tarifar cada chamada atendida pelo serviço, seja de humano ou de agente.
- **Motivo da rejeição:** pela quarta força do Contexto, o humano já é o limitador natural do volume; cobrar a tela pune o uso normal e cria a percepção de taxímetro, sem capturar o único caso em que o volume é ilimitado — o agente em laço, que a apuração por origem alcança sem esse efeito.

## Consequências

### Positivas

- O teste de cobertura deixa de auditar módulos e passa a provar uma propriedade estrutural: que toda classe registrada atravessa uma fronteira apurada — a única forma de um módulo escapar é não ser registrado, e módulo não registrado não executa.
- O custo de servir por classe de trabalho fica observável mesmo para o que não é cobrado — o insumo da calibração de preços passa a existir antes de qualquer decisão de preço.

### Negativas e custos aceitos

- A duração tomada na fronteira é tempo de parede, que inclui espera por terceiros (latência da fonte, do relay, do modelo): é aproximação do processamento, não CPU, e a tarifa precisa pesá-la com essa consciência.
- A ocupação amostrada por dia é discreta: o dia em que o dado entra ou sai conta inteiro ou não conta — aceito, porque o erro é limitado a um dia por registro e o método dispensa qualquer estado por registro.
- O contador ganha uma dimensão, e a cardinalidade das linhas passa a crescer com o número de classes — limitada por (kinds + políticas + canais + entidades retidas) por período, ordem de dezenas.
- Quantidade declarada ao fecho só é gravada quando o trabalho conclui: trabalho que consumiu recurso de terceiro e depois falhou fica sem contagem — custo do fornecedor, assumido pela regra de que perda de contagem é a favor do cliente.

## Status

Aceita — 2026-09-19 (proposta em 2026-09-18).
