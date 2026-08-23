# ADR-0036 — Contagem exactly-once por livro de contribuições

Efeito de contagem é exactly-once por evento: contribuição com unicidade natural, atômica com o efeito; exclusão mútua é otimização, nunca correção.

## Contexto

Um estágio de avaliação particionado — lotes finitos, múltiplos caminhos de execução, reinícios — entrega cada evento *pelo menos uma vez*, não *exatamente uma vez*. Efeitos com unicidade física própria (um achado com chave natural) absorvem a reapresentação por construção; um contador não: cada apresentação repetida soma de novo, e o total persistido descola da realidade. Em detecção por limiar o descolamento tem duas caras, ambas ruins: total inflado alarma com menos eventos reais do que o limiar declara, e com operador de igualdade o total salta o valor exato e a janela emudece em definitivo.

Modos de falha de um sistema de detecção não são simétricos. A perda silenciosa — o ataque real que não alarma e nada denuncia — é pior que o alarme falso, que por sua vez é pior que o desperdício de processamento. Qualquer mecanismo de correção que converta uma falha ruidosa (contagem dupla) numa falha invisível (efeito perdido em queda no meio do processamento) inverte essa hierarquia e está descartado por princípio.

Exclusividade temporal — lock, lease — não é garantia de correção: pausa de processo, congelamento de contêiner e partição de rede fazem um detentor expirado acordar e escrever depois de outro ter assumido. Fencing estreita essa janela, não a fecha. Correção que depende de exclusividade é correção probabilística; um total que serve de evidência exige correção determinística.

Por fim, o total de uma detecção por limiar não é um número interno: é a evidência do alarme. Quem opera pergunta "quais eventos compuseram este total?", e auditoria exige que a resposta seja reconstituível — um contador opaco responde "confie no número"; um registro por contribuição responde com a lista exata.

## Decisão

**Todo efeito de contagem de agregação é exactly-once por evento, arbitrado pelo banco por um livro de contribuições; exclusão mútua de execução existe apenas como otimização.** Em regras numeradas:

1. **Uma contribuição é uma linha, e a unicidade decide quem conta.** Cada contribuição de um evento a um estado de agregação é registrada numa linha própria com unicidade natural `(matriz, regra, evento)`. Quem insere a contribuição ganha o direito de aplicar o efeito; violação de unicidade significa "este evento já contou" e nenhum efeito adicional é aplicado. A arbitragem é do banco — nunca de memória de processo, lock ou relógio.

2. **A contribuição é o efeito — não um registro paralelo dele.** Para métrica de contagem, o total que decide o limiar é derivado do próprio livro — a contagem das contribuições da janela e grupo — e contar é inserir a linha arbitrada: um ato único, indivisível por natureza, sem exigir fronteira transacional própria por evento. **A leitura que decide observa todas as contribuições já confirmadas do grupo**: contribuições concorrentes do mesmo grupo serializam-se por uma escrita comum ao estado do grupo antes da decisão — sem essa serialização, cada execução enxergaria só a própria parcela e uma janela repartida entre execuções poderia nunca disparar, a perda silenciosa que este contexto proíbe. O **valor** do contador materializado no estado é derivado e pode divergir — a decisão não o consulta —, mas a sua **escrita** é parte do protocolo: é ela que serializa o grupo. Para métrica de distintos, o conjunto de valores é idempotente por construção — reaplicar o valor de um evento reapresentado não o altera — e a decisão lê o tamanho do conjunto. Em ambas, reapresentação não produz efeito adicional e falha entre passos não perde nem duplica contagem.

   Enquanto a janela não disparou, **cada apresentação reavalia o limiar a partir do livro — inclusive a apresentação repetida**: um disparo interrompido antes de nascer o achado é desfeito e retomado pela reapresentação do gatilho, nunca perdido. **A reavaliação é por travessia, não por igualdade instantânea**: como o livro só cresce, um a um, uma janela cujo total alcançou ou ultrapassou o ponto de travessia do limiar sem ter disparado dispara — mesmo que a reavaliação só a observe depois do ponto exato; operador de igualdade lê-se como travessia do valor. O disparo único continua decidido por escrita condicional ([ADR-0035](ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md), regra 5); a única reversão do desenho é a marca de disparo cujo achado não nasceu — local e idempotente. Contagem jamais se desfaz: o livro só cresce, e só morre com a janela.

3. **Exclusão mútua é otimização, nunca correção.** No máximo um caminho de execução avalia uma fonte por vez, por lease com fencing na mesma mecânica de arbitragem condicional do produto ([ADR-0016](ADR-0016-job-orchestration-unica.md)). Quem encontra a fonte ocupada não espera nem falha: pula, e o detentor cobre os pendentes. Expiração de lease e escritor obsoleto degradam eficiência, nunca a contagem — a exatidão vem das regras 1–2.

4. **O livro é a evidência; o total é derivado.** O conjunto de contribuições de uma janela e grupo é a lista exata dos eventos que compuseram o total, reconstituível depois do fato. O contador materializado no estado existe por custo de leitura; divergência entre os dois resolve-se a favor do livro.

5. **Ciclo de vida preso ao estado.** Contribuições nascem com a contagem e morrem com o estado da sua janela — a mesma purga, no mesmo ato ([ADR-0035](ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md), regra 6). Estado sem livro reconta o que já contou; livro sem estado recusa contar o que nunca contou: os dois erros se evitam apagando ambos juntos. Reavaliação deliberada do passado descarta estado e livro juntos antes de recomeçar.

6. **A unidade de paralelismo é a partição de origem.** Escala horizontal vem da multiplicação de fontes e tenants, não de consumidores concorrentes na mesma fonte; se uma única origem exigir mais de um consumidor, a partição desce para a chave de grupo do estado — o modelo de arbitragem permanece o mesmo.

## Alternativas rejeitadas

### Reservar o evento antes do efeito (claim sem atomicidade)

- **Descrição:** marcar o evento como processado antes de aplicar os efeitos; só o vencedor da marca processa.
- **Motivo da rejeição:** converte a contagem dupla — falha ruidosa e investigável — em perda silenciosa quando o processo cai entre a marca e o efeito. Em detecção, a falha invisível é a pior classe; um mecanismo de correção não pode criá-la.

### Transação própria por evento (efeitos e marca num escopo transacional dedicado)

- **Descrição:** envolver contribuição, efeito, achado e marca de processado numa transação delimitada por evento, com o rollback como compensação.
- **Motivo da rejeição:** uma fronteira transacional própria obriga o estágio a fazer premissas sobre a topologia transacional de quem o chama — a visibilidade das escritas ainda não confirmadas do chamador e o destino do rollback no caminho de falha dele — e o acopla a essa topologia: mudou o chamador, mudou a garantia. Derivar a decisão do livro dá a mesma garantia sem premissa nenhuma sobre quem chama.

### Exclusão mútua como mecanismo de correção (lock/lease)

- **Descrição:** garantir um único executor por fonte e confiar que, sem concorrência, não há contagem dupla.
- **Motivo da rejeição:** leases expiram sob pausa de processo e partição de rede, e um detentor obsoleto pode acordar e escrever; fencing estreita a janela, não a fecha. Além disso, falha-e-retentativa conta duas vezes mesmo sem concorrência alguma. Correção probabilística não serve a um total que é evidência.

### Idempotência por lista de identificadores dentro da linha de estado

- **Descrição:** guardar, na própria linha do estado, a lista dos eventos que já contribuíram.
- **Motivo da rejeição:** a lista cresce sem limite exatamente sob ataque — quando o grupo mais recebe eventos — e vive numa coluna de conteúdo longo, que não é comparável em predicado nem atualizável com atomicidade de conjunto em todo dialeto. A forma tabular com unicidade dá a mesma garantia com linhas pequenas, índice próprio e purga própria.

### Motor de streaming com exactly-once nativo

- **Descrição:** mover a contagem para uma plataforma de processamento de fluxo com semântica exactly-once de fábrica.
- **Motivo da rejeição:** troca a topologia do produto — infraestrutura dedicada, novo plano de operação por tenant — por uma garantia que o banco transacional já oferece na escala do desenho. O custo estrutural é desproporcional ao ganho, e a regra 6 preserva o caminho de evolução caso a escala mude.

### Total derivado por consulta ao histórico

- **Descrição:** não manter contador — a cada lote, contar por consulta os eventos da janela que casam a regra.
- **Motivo da rejeição:** reavalia o predicado sobre o histórico inteiro da janela a cada lote, custo que cresce com o volume por regra e grupo, e continua precisando da arbitragem de disparo único de qualquer forma. O estado incremental avalia cada evento uma vez ([ADR-0035](ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md) já rejeita a forma geral; aqui ela perde de novo pelo mesmo critério).

## Consequências

### Positivas

- O total persistido é exato sob concorrência **e** sob falha-com-retentativa — as duas fontes de distorção, cobertas pelo mesmo mecanismo.
- O operador de igualdade é confiável: o livro cresce um a um, a decisão é por travessia, e nenhuma recontagem nem reapresentação faz uma janela não-disparada perder o seu ponto de travessia.
- O evento-gatilho é determinístico: aquele cuja contribuição venceu e cruzou o limiar.
- O alarme carrega evidência reconstituível — a lista exata dos eventos que compuseram o total — em vez de um número opaco.
- Um único padrão de arbitragem no produto: escrita condicional decidida pelo banco — o mesmo do disparo único, da deduplicação de achados e do claim da fila ([ADR-0016](ADR-0016-job-orchestration-unica.md), [ADR-0035](ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md)).
- O desenho não contém reversão de contagem: o livro não se desfaz, e a única reversão possível — a marca de disparo sem achado — é local e idempotente; compensação em cadeia não existe neste desenho.

### Negativas e custos aceitos

- Amplificação de escrita: uma linha de contribuição por evento material, e uma consulta de contagem ao livro por apresentação enquanto a janela não disparou (depois do disparo, nada mais é consultado). Aceito: exatidão e evidência valem mais que throughput bruto por grupo.
- A serialização por grupo tem preço: execuções concorrentes sobre o mesmo grupo esperam a confirmação uma da outra — espera que cresce com o tamanho da unidade transacional de quem chama. Aceito: é o custo da visibilidade que impede a janela repartida de emudecer; a exclusão mútua da regra 3 existe para tornar essa espera rara, nunca para substituí-la.
- Armazenamento do livro durante a vida da janela, proporcional ao volume de eventos materiais — em tensão declarada com a economia por grupo do estado agregado ([ADR-0035](ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md)): aceita-se pagar granularidade de evento no livro porque contagem exata e evidência reconstituível a exigem. Controlado pela purga conjunta com o estado.
- A subcontagem rara de distintos em corrida de conjunto é o custo já aceito em [ADR-0035](ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md): o livro arbitra o evento, não o valor — e o erro do conjunto é sempre para menos, nunca alarme falso.
- A exclusão mútua acrescenta uma peça operacional (lease por fonte) cuja falha degrada eficiência; aceito porque ela nunca carrega correção.
- Fluxos de reprocessamento ganham uma obrigação: quem descarta estado descarta o livro junto — livro que sobrevive ao estado responde "já contou" para uma contagem que recomeçou, e a janela emudece.

## Status

Aceita — 2026-08-21 (decisão do operador, no mesmo ato em que aprovou o PLAN que a materializa). A partir desta data o corpo é inalterável (adendos em `## Observações`).
