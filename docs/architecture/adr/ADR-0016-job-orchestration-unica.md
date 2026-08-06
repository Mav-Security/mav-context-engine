# ADR-0016 — Job Orchestration única (política fora da fila)

Uma tabela Jobs e uma lib de fila (claim/lease/fencing/reaper) para todos os kinds; regra de negócio vive nos services, nunca na mecânica da fila.

## Contexto

A referência (Sentinel) tem **três implementações irmãs** de fila (classificação, notificação, extração), cada uma com claim/lease/reaper próprios e semânticas divergentes — e, pior, com **regra de negócio soldada à mecânica**: um export por destination imposto por chave primária, execução que sobrescreve artefato no bucket, delta travado em uma execução por dia. O operador registrou isso como falha da arquitetura de origem ao decidir o greenfield (Revisão 5): *"muita regra de negócio vinculada a jobs… melhor redesenhar agora"*. A lição L4 (lease sem fencing, teto de runtime fora da linha do job) custou incidentes reais.

O SAP Job Scheduling Service foi avaliado e descartado como agendador do produto (fatos verificados: SLA de ~20 min contra piso de 15 min do produto; execuções perdidas descartadas exceto a última; run logs de 15 dias) — desvio consciente registrado no checklist de aderência (PLAN master §12.1).

## Decisão

1. **Uma tabela `Jobs`** no container do tenant, com `kind` (`SCAN | DIGEST | EXPORT | INGEST`) e os mesmos campos de orquestração para todos.
2. **Uma lib de fila** (`job-queue`), escrita uma vez: claim atômico com lock, lease renovado com **fencing por dono**, **teto de runtime na linha do job**, reaper, backoff exponencial com kill-switch, devolução no SIGTERM sem consumir tentativa (lição L4). SQL nativo do produto é **restrito a esta lib**, com teste de contrato próprio (lição L5).
3. **Um módulo worker** consome a lib para todos os kinds.
4. **Política por kind vive no service que enfileira, nunca na fila**: unicidade ("1 exportação ativa por fonte") é validação com **409** na action; cadência é cálculo do próximo `scheduledAt` no fecho; **nenhuma execução sobrescreve artefato** — histórico é linha nova (ADR-0009).
5. Recuperação de cadeia por sweep periódico que **insere** jobs faltantes (nunca regrava estado terminal de job existente).

## Alternativas rejeitadas

### Uma fila por domínio (padrão da referência)

- **Descrição:** cada worker com sua tabela e sua mecânica.
- **Motivo da rejeição:** triplica a superfície de bugs exatamente na classe mais traiçoeira (concorrência/lease) e já produziu divergência de semântica na origem; é a causa-raiz reconhecida pelo operador.

### SAP Job Scheduling Service como agendador

- **Descrição:** delegar agendamento ao serviço de plataforma.
- **Motivo da rejeição:** SLA de ~20 min incompatível com a promessa "pelo menos a cada 15 min"; perda de execuções em outage (sem catch-up) fura a cobertura contínua por watermark; logs de 15 dias encurtam o post-mortem. Registrado como desvio consciente de aderência.

### Regra de negócio na chave (unicidade por PK composta)

- **Descrição:** impor "1 job por fonte" pela chave primária, como na origem.
- **Motivo da rejeição:** transforma decisão de produto em restrição física — foi o que travou histórico e forçou sobrescrita na referência; política muda com o produto, chave não.

## Consequências

### Positivas

- Mecânica de concorrência testada uma vez, válida para todos os fluxos (incl. os futuros).
- Políticas evoluem por service, sem migração de schema da fila.

### Negativas e custos aceitos

- A lib única é ponto crítico singular: bug nela afeta todos os kinds — mitigado por bateria dedicada com prova por mutação (fencing/reaper) e pela tabela de corrida validada em runtime.
- Fila em banco (polling) tem custo fixo de varredura por tenant — aceito no dimensionamento (alvo ≤100 tenants; orçamento por ciclo no PLAN da F3).

## Status

Aceita — 2026-08-06. *(Proveniência: PLAN master P10/§3.2/L4-L5, Revisão 5 — item 7 do operador; materializada pela frente F0.)*
