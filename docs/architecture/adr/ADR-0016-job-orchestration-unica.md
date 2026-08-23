# ADR-0016 — Job Orchestration única (política fora da fila)

Uma tabela Jobs e uma lib de fila (claim/lease/fencing/reaper) para todos os kinds; regra de negócio vive nos services, nunca na mecânica da fila.

## Contexto

Um produto com trabalho de fundo em vários domínios (classificação, notificação, exportação, ingestão) enfrenta a mesma pergunta em cada um: quem executa, quando, com que garantia de exclusividade e o que acontece quando o executor morre no meio. Três forças tensionam a resposta.

**A mecânica de fila é a classe de código mais traiçoeira do produto.** Claim atômico, lease renovável, proteção contra o dono antigo que ressuscita (fencing), teto de runtime, reaper, backoff e devolução limpa no encerramento formam um problema de concorrência com falhas silenciosas e não determinísticas. Escrevê-la uma vez por domínio multiplica por N a superfície de bug exatamente onde o bug é mais caro de reproduzir, e faz as semânticas divergirem com o tempo, porque cada cópia evolui sozinha.

**Política de negócio e mecânica de execução têm ciclos de vida diferentes.** "Uma exportação ativa por fonte", "no máximo uma consolidação por período", "o resultado desta execução substitui o anterior" são decisões de produto — mudam com o produto. Quando essas decisões são impostas pela mecânica (unicidade pela chave primária da fila, execução que sobrescreve o artefato, cadência travada na estrutura), mudar de ideia passa a exigir migração de schema, e o histórico de execuções fica refém de uma regra que já não vale.

**Delegar o agendamento a um serviço de plataforma troca código por garantias alheias.** O agendador externo define três coisas que o produto não controla: a granularidade real do disparo, o que faz com as execuções perdidas durante uma indisponibilidade e por quanto tempo guarda o log de cada execução. Onde o produto promete cobertura contínua com piso de cadência e depende de rastro para post-mortem, essas três propriedades não são detalhe de conveniência: são critério de aceitação do agendador.

## Decisão

1. **Uma tabela `Jobs`** no container do tenant, com `kind` (`SCAN | DIGEST | EXPORT | INGEST`) e os mesmos campos de orquestração para todos.
2. **Uma lib de fila** (`job-queue`), escrita uma vez: claim atômico com lock, lease renovado com **fencing por dono**, **teto de runtime na linha do job**, reaper, backoff exponencial com kill-switch, devolução no SIGTERM sem consumir tentativa. SQL nativo do produto é **restrito a esta lib**, com teste de contrato próprio.
3. **Um módulo worker** consome a lib para todos os kinds.
4. **Política por kind vive no service que enfileira, nunca na fila**: unicidade ("1 exportação ativa por fonte") é validação com **409** na action; cadência é cálculo do próximo `scheduledAt` no fecho; **nenhuma execução sobrescreve artefato** — histórico é linha nova (ADR-0009).
5. Recuperação de cadeia por sweep periódico que **insere** jobs faltantes (nunca regrava estado terminal de job existente).

## Alternativas rejeitadas

### Uma fila por domínio (padrão da referência)

- **Descrição:** cada worker com sua tabela e sua mecânica.
- **Motivo da rejeição:** multiplica por domínio a superfície de bugs exatamente na classe mais traiçoeira (concorrência/lease), onde a falha é intermitente e cara de reproduzir; cada cópia evolui sozinha, nenhuma correção se propaga e as semânticas divergem — o custo é permanente e cresce a cada domínio novo.

### SAP Job Scheduling Service como agendador

- **Descrição:** delegar agendamento ao serviço de plataforma.
- **Motivo da rejeição:** a janela de disparo garantida pelo serviço é mais grossa que o piso de cadência que o produto promete ("pelo menos a cada 15 min"); execuções perdidas em indisponibilidade não são recuperadas, o que fura a cobertura contínua por watermark; e a retenção de log do agendador é mais curta que o horizonte de post-mortem do produto. Delegar seria submeter uma promessa do produto a garantias definidas por terceiro — desvio consciente da arquitetura de referência, assumido como tal.

### Regra de negócio na chave (unicidade por PK composta)

- **Descrição:** impor "1 job por fonte" pela chave primária, como na arquitetura de origem.
- **Motivo da rejeição:** transforma decisão de produto em restrição física — trava o histórico (não cabe uma segunda linha para a mesma fonte) e força sobrescrita do resultado anterior; política muda com o produto, chave não, e desfazer a amarração exige migração de schema.

## Consequências

### Positivas

- Mecânica de concorrência testada uma vez, válida para todos os fluxos (incl. os futuros).
- Políticas evoluem por service, sem migração de schema da fila.

### Negativas e custos aceitos

- A lib única é ponto crítico singular: bug nela afeta todos os kinds — mitigado por exigir bateria dedicada com prova por mutação (fencing/reaper) e tabela de corrida exercitada em runtime.
- Fila em banco (polling) tem custo fixo de varredura por tenant — aceito no dimensionamento (alvo ≤100 tenants), com orçamento de varredura por ciclo fixado no dimensionamento da fila.

## Status

Aceita — 2026-08-06. *(Proveniência: PLAN master P10/§3.2/L4-L5, Revisão 5 — item 7 do operador; materializada pela frente F0.)*

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.
