# ADR-0035 — Agregação de eventos: janela fixa ancorada na época e estado persistido com disparo único por corrida

Regra de agregação conta eventos casados numa janela fixa ancorada na época; o estado vive em entidade do tenant e o disparo é decidido por escrita condicional.

## Contexto

Parte do que um produto de detecção precisa enxergar não é um evento — é um **padrão de volume**: uma falha de autenticação é rotina, dez do mesmo principal em poucos minutos são um ataque; uma revogação de acesso é administração, várias contra usuários distintos em sequência são limpeza suspeita. A regra de evento ([ADR-0033](ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md)) decide olhando UM evento; o padrão de volume exige **contar com memória** — através de eventos, de lotes e de processos.

Quatro forças moldam a decisão:

- **Modelo de janela.** Uma janela fixa (tumbling) ancorada na época reduz o pertencimento a uma divisão inteira do instante do evento: determinística, sem estado além de um contador por (janela, grupo), idêntica em qualquer processo que a calcule. Uma janela deslizante elimina o ponto cego da borda, mas exige memória por **evento** (não por grupo) e reavaliação contínua — outra classe de custo e de estado. A borda da janela fixa tem um falso negativo estrutural: uma rajada que atravessa a fronteira se divide entre duas janelas e pode não cruzar o limiar em nenhuma.
- **O estágio de classificação é particionado.** Eventos são classificados em lotes finitos, e mais de um caminho de execução pode classificar a mesma fonte. Contador que viva na memória de um lote não enxerga o lote vizinho: a mesma janela repartida entre duas execuções nunca soma — o limiar simplesmente não é alcançável. Estado de agregação, para significar alguma coisa, precisa sobreviver a lote, processo e reinício.
- **O disparo tem de ser único.** Cruzar o limiar deve produzir exatamente um achado por (janela, grupo) — e duas execuções concorrentes podem cruzá-lo ao mesmo tempo. Decisão de disparo tomada em memória dispara duas vezes; o dedupe físico de achados não protege, porque cada execução pode eleger um evento-gatilho diferente. O único árbitro que as execuções compartilham é o banco.
- **Semântica testada vale mais que semântica nova.** Para este problema existe um dialeto irmão já exercitado, com as decisões pequenas — âncora da janela, composição da chave do estado, teto de cardinalidade de conjuntos — já pagas. Copiá-lo por adaptação preserva essas decisões e a portabilidade do conteúdo; redesenhá-las reabre cada uma como fonte de falso negativo silencioso.

## Decisão

**A regra de agregação conta eventos que casam o seu `when` dentro de uma janela fixa ancorada na época, com estado persistido em entidade do tenant e disparo único decidido por escrita condicional no banco.** Em regras numeradas:

1. **O bloco `aggregate` — forma herdada, semântica fixada aqui.** O formato do bloco dentro da definição é o do dialeto adotado ([ADR-0033](ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md)): `window` no padrão `^\d+(m|h)$` com teto de **1440 minutos**; `groupBy` = lista não-vazia de **chaves planas do vocabulário avaliável** ([ADR-0034](ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md)) — nunca caminho pontilhado; `metric` = `count` ou `distinctCount`, com `distinctField` obrigatório na segunda e proibido de constar no `groupBy`; `threshold` = `{op, value}` com `op ∈ {gte, gt, eq}` e `value` inteiro positivo. A regra de agregação **exige** um `when`: só eventos que o casam contam — contrato declarado, não acidente de implementação.
2. **Validação na escrita, como toda definição.** Toda porta de escrita valida o bloco antes de persistir e recusa nomeando o campo: janela malformada ou acima do teto, `groupBy` vazio ou com chave não-plana, métrica desconhecida, `distinctField` ausente/conflitante, `threshold.op` fora do conjunto — **recusado, nunca corrigido em silêncio para um padrão**. Na leitura vale o fail-soft por regra do motor: definição inavaliável cala a regra individual com aviso, nunca derruba o lote.
3. **Janela e pertencimento.** O pertencimento de um evento à janela é `floor(instante / janela) * janela`, sobre o **instante do próprio evento** — nunca o relógio do processo que o avalia: o mesmo evento pertence à mesma janela em qualquer máquina, a qualquer hora que seja processado. O falso negativo de borda da janela fixa é custo aceito e documentado; quem precisa de sensibilidade maior ajusta janela e limiar no conteúdo da regra.
4. **Estado persistido, chaveado por escopo de avaliação.** O estado parcial vive em entidade no container do tenant, com chave `(matriz, regra, início-da-janela, hash-do-grupo)` — a **matriz faz parte da chave**, porque a unidade de avaliação e de achado do produto é a matriz ([ADR-0024](ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md)): a mesma regra em duas matrizes conta e dispara separadamente. A linha do grupo materializa a contagem da métrica de contagem e o conjunto serializado da métrica de distintos, com aviso em dez mil valores distintos e teto duro de um milhão (acima, novos valores são descartados com aviso — proteção contra grupo patológico, nunca falha do lote). A linha é a memória que atravessa lote, processo e reinício; **qual leitura arbitra o limiar, e como a contagem se torna exata sob reapresentação e concorrência, é decisão da [ADR-0036](ADR-0036-contagem-exactly-once-livro-de-contribuicoes.md)** — que mantém esta chave e este ciclo de vida.
5. **Disparo único por corrida, decidido pelo banco.** A transição para "disparado" é uma escrita condicional (atualiza somente se ainda não disparado); o vencedor é quem afeta a linha — mesmo padrão de arbitragem das demais seções críticas do produto ([ADR-0016](ADR-0016-job-orchestration-unica.md)). Só o vencedor produz o achado, que referencia o **evento-gatilho** (o que cruzou o limiar) na matriz avaliada, e segue o ciclo normal de achado: criticidade efetiva, cooldown e supressão como qualquer outro.
6. **Ciclo de vida do estado.** Estado sem atividade é estado morto, e quem o expurga é o próprio estágio de classificação — sem processo à parte. O sinal de morte é a **inatividade da linha**: nenhum evento novo naquele grupo há mais que a maior janela admitida somada a uma folga. Nunca a idade da janela: como o pertencimento é calculado sobre o instante do evento (regra 3), um evento que chega atrasado — replay de arquivo, backlog de assinante novo — cria estado de janela cronologicamente antiga que está **vivo**, e apagá-lo zeraria o contador no meio da contagem, fazendo a mesma janela alarmar de novo a cada passagem. Reavaliação deliberada de eventos passados reconstrói contadores do zero — reavaliar o passado pode reproduzir um achado de agregação, nunca corrompe o estado presente. Todo estado auxiliar que exista para tornar essa contagem exata compartilha este ciclo de vida e morre no mesmo ato: estado auxiliar que sobreviva ao seu grupo emudece a janela que recomeça.

**Onde esta ADR não vale:** métricas além de contagem (soma, média, percentil — decisão futura, com o mesmo formato de bloco); correlação entre regras ou entre janelas; e a simulação de autoria, que pode avaliar agregação com estado efêmero da própria chamada, sem tocar o estado persistido.

## Alternativas rejeitadas

### Janela deslizante

- **Descrição:** avaliar o limiar sobre os últimos N minutos a partir de cada evento, eliminando o ponto cego da borda.
- **Motivo da rejeição:** exige lembrar cada evento individual dentro do horizonte (memória por evento, não por grupo) e reavaliar o conjunto a cada chegada — outra ordem de custo e um modelo de expiração contínua. O ganho é corrigir um falso negativo conhecido e mitigável no conteúdo; o preço é trocar uma semântica exercitada por uma nova, com as suas próprias bordas a descobrir.

### Estado em memória do lote

- **Descrição:** contadores num mapa criado pela execução de classificação e descartado ao final.
- **Motivo da rejeição:** é o modo de falha que a força da partição descreve — a mesma janela repartida entre lotes ou entre caminhos concorrentes nunca soma, e o limiar vira inalcançável sem nenhum erro visível; além disso o disparo decidido em memória duplica na corrida. Falso negativo estrutural e silencioso: exatamente a classe de defeito que um motor de detecção não pode ter.

### Disparo único por dedupe de achados

- **Descrição:** deixar qualquer execução disparar e confiar na unicidade física do achado para colapsar duplicatas.
- **Motivo da rejeição:** a unicidade de achado é por evento-referência, e execuções concorrentes podem eleger eventos-gatilho **diferentes** para o mesmo cruzamento de limiar — dois achados legítimos aos olhos do dedupe, um alarme duplicado aos olhos de quem opera. A arbitragem tem de acontecer antes do achado, no estado da janela.

### Agregação por consulta ao histórico

- **Descrição:** sem estado próprio — a cada lote, contar por consulta os eventos da janela corrente que casam a regra.
- **Motivo da rejeição:** reavalia o `when` sobre o histórico inteiro da janela a cada lote (custo que cresce com o volume, por regra × grupo), exige o dedupe de disparo de qualquer forma (a consulta cruza o limiar em execuções repetidas) e amarra a expressividade do `when` ao que a consulta consegue expressar. O estado incremental custa O(grupos) e avalia cada evento uma vez.

## Consequências

### Positivas

- O estado desta decisão custa por **grupo ativo por janela**, não por evento: uma linha por grupo, e cada evento avaliado uma única vez. A exatidão por evento decidida na [ADR-0036](ADR-0036-contagem-exactly-once-livro-de-contribuicoes.md) acrescenta um custo de granularidade própria, declarado lá.
- Determinismo de pertencimento: a janela de um evento é uma função pura do seu instante — qualquer processo, em qualquer momento, chega à mesma janela.
- A partição do estágio de classificação (lotes, caminhos concorrentes, reinícios) deixa de importar para a soma: o estado é compartilhado e a corrida de disparo é decidida pelo banco.
- O conteúdo de agregação flui do dialeto irmão pelo mesmo caminho do restante do conteúdo: tradução de chaves de vocabulário, sem tradutor de semântica.

### Negativas e custos aceitos

- **Falso negativo de borda**: rajada que atravessa a fronteira de janelas pode não disparar em nenhuma — aceito e documentado; mitigação é de conteúdo (janela maior, limiar menor), não de motor.
- **Subcontagem rara de distintos em corrida**: execuções concorrentes que fundem seus conjuntos por escrita de linha podem perder valores na sobreposição — aceito: o disparo único não depende disso, e o erro é sempre para menos (nunca alarme falso).
- **Estado novo para operar**: mais uma entidade com ciclo de vida próprio (expurgo pelo estágio, reconstrução em reclassificação) — o custo de existir memória entre lotes.
- O teto de cardinalidade trunca grupos patológicos de `distinctCount` — acima dele, a contagem para de crescer com aviso; deteção baseada em milhões de valores distintos por grupo está fora do desenho.

## Status

Aceita — 2026-08-21 (decisão do operador, no ato em que autorizou a execução do PROMPT que a materializa). A partir desta data o corpo é inalterável (adendos em `## Observações`).

**Corpo consolidado — 2026-08-21, por autorização do operador.** A regra 6 enunciava o critério de estado morto de forma **inválida** — identificava a morte pela idade da janela, o que contradiz a regra 3 da própria decisão (o pertencimento é calculado sobre o instante do evento, então um evento atrasado cria janela cronologicamente antiga e viva). A correção vivia como adendo, e a regra 4 e uma consequência carregavam outro adendo, motivado pela [ADR-0036](ADR-0036-contagem-exactly-once-livro-de-contribuicoes.md). Os dois foram **incorporados ao corpo**: quem lê as regras numeradas lê a decisão em vigor, sem reconciliar nada. Nenhuma decisão mudou nesta consolidação — o registro do que foi incorporado, e por quê, fica em `## Observações`.

## Observações

- **2026-08-21 — Correção do critério de estado morto (regra 6), incorporada ao corpo.** O texto original mandava expurgar "linhas cujo início de janela é mais velho que a maior janela admitida mais uma folga" — critério que contradiz a regra 3 e apagaria, no mesmo fecho que a criasse, a linha de um evento atrasado. O sinal de morte correto é a **inatividade da linha**, e é o que a regra 6 passou a enunciar; o princípio (janela encerrada é estado morto, expurgada pelo próprio estágio) nunca mudou.
- **2026-08-21 — Qualificação motivada pela [ADR-0036](ADR-0036-contagem-exactly-once-livro-de-contribuicoes.md) (aceita), incorporada ao corpo.** Para a métrica de contagem, qual leitura arbitra o limiar e como a contagem se torna exata por evento passaram a ser decisão da 0036; a regra 4 remete a ela e a consequência de custo declara a granularidade que a 0036 acrescenta. As regras 1–3, 5 e 6 desta ADR permanecem íntegras, e a 0036 mantém a chave do estado e este ciclo de vida.
