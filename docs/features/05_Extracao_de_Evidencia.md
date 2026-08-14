# Extração de evidência

Do pedido ao download auditado: o tenant extrai os achados de uma janela como planilha + NDJSON, sob quota diária, com cada download registrado.

## Status

| Campo | Valor |
|---|---|
| Capacidade | Pedido → artefato dual (planilha + NDJSON) → download auditado; quotas e retenção |
| Entregue por | F6 ([PLAN_CTX_EVIDENCIA](../work/done/PLAN_CTX_EVIDENCIA.md); decisões em [ADR-0009](../architecture/adr/ADR-0009-artefato-dual-e-retencao-por-tier.md) e [ADR-0008](../architecture/adr/ADR-0008-isolamento-object-store-por-prefixo.md)) |
| Docs técnicos | [api/04_Extracao_e_Evidencia.md](../api/04_Extracao_e_Evidencia.md) |
| Status | Atual |

## O que é e para quem

Auditoria pede evidência em formato que auditor abre: o tenant pede a extração de uma janela de achados e recebe um **artefato dual** — planilha para leitura humana e NDJSON para máquina ([ADR-0009](../architecture/adr/ADR-0009-artefato-dual-e-retencao-por-tier.md)). Cada download fica registrado: quem baixou, o quê e quando.

## Conceitos e vocabulário

- **Extração** — o pedido: janela de tempo + filtro opcional por fonte, executado em background.
- **Artefato dual** — o par planilha + NDJSON gerado pela mesma execução, com o mesmo conteúdo.
- **URL assinada** — link de download com validade curta ([ADR-0008](../architecture/adr/ADR-0008-isolamento-object-store-por-prefixo.md)); o arquivo vive no Object Store isolado por prefixo de tenant.
- **Trilha de acesso** — o registro de cada download do artefato.

## Caminho feliz

1. O usuário pede a extração informando a janela (e opcionalmente a fonte).
2. O pedido é validado: janela dentro do teto, sem outra extração ativa para a mesma fonte, quota diária disponível.
3. A execução varre os achados da janela e gera os dois arquivos no Object Store do tenant.
4. Pronto o artefato, o usuário baixa por URL assinada de validade curta; cada download entra na trilha de acesso.
5. Vencida a retenção, o artefato expira e é removido pela limpeza automática.

## Estados e transições

| Estado | Significado | O que provoca |
|---|---|---|
| Ativa | Pedido aceito, execução em andamento | Criação do pedido |
| Concluída | Artefatos disponíveis para download | Fim da execução |
| Falha | Execução não concluiu | Erro na execução |
| Expirada | Artefato removido pela retenção | Passagem do prazo de retenção |

## Regras de negócio, limites e defaults

- **Teto da janela do pedido:** **90 dias** por default (configurável pelo provider via ambiente; fixo para o tenant).
- **Quota diária:** **20 execuções por dia (UTC)** por default (configurável pelo provider via ambiente); estourou, o pedido é recusado com erro de quota.
- **Concorrência:** uma extração ativa por fonte de cada vez — pedido novo conflita e é recusado.
- **Célula longa na planilha** é cortada com a marca **`…[TRUNCADO]`** (o NDJSON carrega o valor íntegro).
- **Retenção do artefato:** **30 dias** por default (configurável pelo provider via ambiente; ver nota na dívida sobre tier).

## Onde vive tecnicamente (ponte)

| Aspecto | Contrato/Detalhe | Onde |
|---|---|---|
| Actions, erros de quota/conflito/janela | serviço de extração | [api/04_Extracao_e_Evidencia.md](../api/04_Extracao_e_Evidencia.md) |
| Validações do pedido | teto de janela, quota diária, conflito | `srv/service.js` (`maxWindowDays`, `maxRunsPerDay`) |
| Geração dos artefatos | exporter + truncamento de célula | `srv/lib/extract/exporter.js` · `srv/lib/extract/excel.js` |
| Isolamento e URL assinada | prefixo por tenant, validade curta | [ADR-0008](../architecture/adr/ADR-0008-isolamento-object-store-por-prefixo.md) |
| Artefato dual e retenção | decisão | [ADR-0009](../architecture/adr/ADR-0009-artefato-dual-e-retencao-por-tier.md) |

## Interação com outras capacidades

- Extrai os achados produzidos por [regras e matrizes](01_Regras_Versoes_Matrizes.md); a janela extraível depende do que a [ingestão](03_Ingestao_e_Normalizacao.md) já trouxe.

## Dívida técnica e planos

### Dívida técnica atual

- [ ] `DT-CTX-TRILHA-COMPOSITION-01` — a trilha de download é apagável em cascata por DELETE futuro no registro do artefato (nenhum caminho de produção deleta hoje) ([DIVIDAS_PENDENTES](../debt/DIVIDAS_PENDENTES.md)).
- [ ] **Retenção "por tier" ainda não diferencia tier:** o [ADR-0009](../architecture/adr/ADR-0009-artefato-dual-e-retencao-por-tier.md) prevê retenção por tier; o implementado hoje é um valor único por ambiente (default 30 dias), igual para todos os tenants.

### Limitações conhecidas

- A quota diária é global do tenant, não por usuário.

### Planos futuros

_Sem itens registrados._

### Fora do escopo deste documento

- Mecânica do job de extração e da limpeza — [runtime/job-queue.md](../runtime/job-queue.md).
