# ADR-0034 — Superfície de avaliação: vocabulário normalizado e catalogado; payload cru nunca é superfície de regra

Regras avaliam exclusivamente chaves normalizadas derivadas na ingestão e catalogadas; o registro cru jamais é endereçável por regra.

## Contexto

Um produto de detecção ingere registros crus de fontes heterogêneas. O formato interno de cada registro pertence à fonte: é arbitrariamente aninhado, muda a critério do emissor e carrega dado pessoal em posições imprevisíveis. Sobre esses registros o produto avalia regras escritas pelo operador — e **todo campo que uma regra pode endereçar vira contrato do produto**: precisa ser documentado, oferecido na autoria, mantido estável e governado. A escolha estrutural é, portanto, **qual superfície as regras enxergam**.

Quatro forças estão em tensão:

- **Enumerabilidade × expressividade.** Quanto maior a superfície endereçável, mais expressiva a regra — e menos sustentável o contrato. Uma superfície não-enumerável (qualquer caminho do cru) torna impossível catalogar, documentar e validar o que existe; o dialeto de regras do produto ([ADR-0033](ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md)) resolve campo por chave plana e exige catálogo **gerado** — um catálogo gerado só é verdadeiro sobre superfície enumerável.
- **Governança de dado pessoal.** Anotação, trilha de acesso e retenção de dado pessoal pressupõem campos conhecidos; um blob cru arbitrário não é anotável campo a campo, e a governança sobre ele vira declaração vazia.
- **Economia de armazenamento.** Dado consultável em banco quente custa por byte retido; retenção longa pertence a armazenamento frio. Reter o mesmo dado nos dois regimes, sendo um deles inalcançável por regra, é custo permanente sem função.
- **Portabilidade de conteúdo.** Entre produtos que falam o mesmo dialeto de regra, o acoplamento real do conteúdo é o **vocabulário de campos** — a portabilidade se decide na superfície, não na sintaxe.

## Decisão

**A superfície de avaliação de regras é exclusivamente o vocabulário normalizado — chaves planas produzidas na ingestão, cada uma com entrada no catálogo. O payload cru nunca é superfície de regra: nenhum operador de regra o alcança, e ele não é retido em banco quente além da fila de arquivamento.** Em regras numeradas:

1. **Vocabulário = catálogo, sem exceção.** Toda chave presente no evento normalizado nasce de uma entrada no vocabulário canônico do normalizador, com rótulo, descrição e exemplo nos idiomas do produto — e isso vale para **toda porta de ingestão**, sem conector privilegiado. O mapper monta o objeto normalizado iterando o vocabulário; chave produzida fora do catálogo é estruturalmente impossível, e a paridade mapper×catálogo é coberta por teste, por conector.
2. **Enriquecer = derivar no mapper, por categoria.** A expansão do vocabulário se faz adicionando **chaves derivadas** computadas na ingestão a partir do registro cru que o mapper tem em mãos — identidade do ator (incluindo a distinção humano×conta técnica), operação, resultado, detalhe do objeto afetado e detalhe do evento de segurança. Estruturas compostas do cru entram como **string JSON** numa chave própria (filtráveis pelos operadores textuais do dialeto), nunca como navegação. Toda derivação é **determinística e documentada por chave** — a regra de origem faz parte do catálogo.
3. **O cru tem dois lugares, nenhum deles a regra.** Uma fila de vida curta a caminho do arquivamento, e o arquivo de retenção longa em armazenamento frio. Chave nova de vocabulário vale para eventos ingeridos **dali em diante**; reavaliar o passado é caso de replay do arquivo — nunca de reprocessamento do normalizado persistido, que é imutável por desenho.
4. **Dado pessoal é declarado no catálogo e anotado no modelo.** Cada entrada do vocabulário declara se carrega identidade de pessoa; as entidades que materializam essas chaves carregam a anotação de dado pessoal do produto, e a retenção dessas linhas segue a política de retenção vigente — o vocabulário não cria regime de retenção próprio.
5. **Porte de conteúdo é tradução de chave, não mudança de motor.** Regra vinda de produto que avalia caminhos crus entra com os campos trocados pela chave normalizada equivalente, por uma tabela de tradução versionada que acompanha o conteúdo (pack). A tabela é dado do pack; o motor e o dialeto ([ADR-0033](ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md)) não mudam por causa dela. Campo sem chave equivalente no vocabulário = regra não-portável **declarada**, com o campo faltante nomeado — nunca regra adaptada em silêncio.

**Onde esta ADR não vale:** o conteúdo das regras e seu mapeamento normativo (decisão de conteúdo, por pack); a criação de conectores (cada conector traz suas categorias e chaves ao catálogo pela regra 2); e o estado de janela da agregação (decisão própria — a superfície de avaliação é a mesma).

## Alternativas rejeitadas

### Payload cru como superfície (achatado na avaliação)

- **Descrição:** reter o registro cru no banco quente e deixar a regra endereçar qualquer caminho do registro achatado.
- **Motivo da rejeição:** a superfície de avaliação vira o formato interno de cada fonte — não-enumerável e fora do controle do produto: o catálogo gerado vira ficção, a governança de dado pessoal vira declaração vazia, e o custo de banco quente cresce com um dado cuja retenção longa já pertence ao arquivo. Contrato que o produto não define não é contrato.

### Dot-path sobre o normalizado aninhado

- **Descrição:** persistir o normalizado como objeto aninhado e adotar navegação por ponto no dialeto.
- **Motivo da rejeição:** reintroduz superfície não-enumerável (todo caminho endereçável, catálogo vira sugestão) e altera a resolução de campo do dialeto ([ADR-0033](ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md)) por motivo de conteúdo — mudar o motor para acomodar dado inverte a dependência que mantém os dois estáveis.

### Reprocessamento retroativo do normalizado a cada chave nova

- **Descrição:** reescrever o normalizado das linhas históricas para que regras novas enxerguem o passado.
- **Motivo da rejeição:** custo proporcional à tabela inteira a cada mudança de vocabulário, sobre uma coluna que fundamenta trilha já avaliada — reescrever muda retroativamente o que um achado histórico "viu". O replay do arquivo cobre o caso legítimo (reavaliar uma janela) sem tocar a trilha.

### Excerto cru limitado pelo conjunto de regras vivas

- **Descrição:** reter em banco quente apenas os fragmentos do cru que alguma regra ativa referencia.
- **Motivo da rejeição:** acopla o schema de dados ao conjunto de regras (ativar regra passa a exigir mudança de retenção), cria duas superfícies de verdade com regimes distintos e conserva, em menor grau, a ingovernabilidade de dado pessoal da primeira alternativa — complexidade estrutural para obter o que a derivação catalogada entrega sem estado extra.

## Consequências

### Positivas

- A superfície de avaliação é enumerável, documentada e bilíngue por construção — o catálogo servido à autoria é sempre a verdade, e o construtor de regra nunca oferece campo que o motor não resolve.
- O custo de banco quente não cresce com o vocabulário: chaves derivadas são bytes no normalizado de eventos novos; o cru permanece no canal de arquivamento.
- Dado pessoal é governável: declaração no catálogo, anotação no modelo, retenção na política vigente — um lugar por preocupação.
- O porte de conteúdo é operação de dados (tabela de tradução por pack), com regra não-portável declarada nominalmente — nunca semântica adaptada em silêncio.

### Negativas e custos aceitos

- **Chave nova não enxerga o passado**: regra que dependa de vocabulário recém-derivado só avalia eventos ingeridos após a expansão; reavaliar histórico exige replay do arquivo — latência e ato operacional aceitos em troca da imutabilidade da trilha.
- **Todo campo novo passa pelo produto**: a superfície não é extensível por configuração do cliente — vocabulário é entrega versionada (catálogo + mapper + teste). Aceito: é o preço do catálogo fechado; a demanda vira backlog de produto, não drift silencioso.
- **Estruturas como string JSON** são filtráveis só pelos operadores textuais — expressividade menor que navegação estruturada, aceita em troca da superfície enumerável.
- A tabela de tradução por pack é artefato a manter a cada porte de conteúdo — custo recorrente de conteúdo, não de motor.

## Status

Aceita — 2026-08-21 (decisão do operador, no ato em que aprovou o PLAN que a materializa). A partir desta data o corpo é inalterável (adendos em `## Observações`).
