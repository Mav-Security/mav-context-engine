# Ingestão e normalização

Como os registros de auditoria das fontes do cliente entram no produto: varredura por cadência com janela e watermark, orçamento por fonte e evento canônico idempotente.

## Status

| Campo | Valor |
|---|---|
| Capacidade | Varredura por cadência (pull), janela/watermark, orçamento por fonte, vocabulário canônico |
| Entregue por | F4 ([PLAN_CTX_INGESTAO](../work/done/PLAN_CTX_INGESTAO.md)); escopo de conectividade em [ADR-0029](../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) |
| Docs técnicos | [api/02_Ingestao_e_Fontes.md](../api/02_Ingestao_e_Fontes.md) · [runtime/job-queue.md](../runtime/job-queue.md) |
| Status | Atual |

## O que é e para quem

O tenant cadastra **fontes** — cada uma apontando para uma destination de auditoria na subaccount dele ([ADR-0023](../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md)) — e o produto passa a varrê-las na cadência escolhida, traduzindo cada registro para o vocabulário canônico de eventos sobre o qual as regras operam. Quem configura é o administrador do cliente; a partir daí a ingestão é autônoma.

O escopo de conectividade é **multitenant-only**: fontes acessíveis por API pública da nuvem SAP (BTP, IAS, CPI). Cloud Connector é proibido; S/4HANA entrará somente via Event Mesh (porta push, frente futura) — [ADR-0029](../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md).

## Conceitos e vocabulário

- **Fonte** — cadastro que liga o produto a uma destination de auditoria do tenant, com cadência e estado de leitura próprios.
- **Sistema** — âncora lógica **opcional** que agrupa fontes ([ADR-0027](../architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md)); fonte sem sistema é estado legítimo e permanente.
- **Watermark** — até onde a fonte já foi lida; cada varredura começa dele (com overlap de segurança) e o avança no fecho.
- **Janela** — o intervalo de tempo lido numa varredura.
- **Evento canônico** — o registro normalizado (fonte, `nativeEventId`, timestamp, campos padronizados) que o motor avalia.

## Caminho feliz

1. O administrador cadastra a fonte escolhendo a destination e a cadência de varredura.
2. Na primeira varredura, o produto lê as **últimas 24 h** (lookback inicial default) e grava o watermark.
3. A cada ciclo, a varredura abre a janela do watermark (menos o overlap) até agora, pagina os registros dentro do orçamento da fonte e normaliza cada um para evento canônico.
4. Eventos repetidos (overlap, retry) são absorvidos pela idempotência — nada entra duas vezes.
5. Os eventos novos ficam disponíveis para o motor de regras na sequência.

## Estados e transições

| Estado | Significado | O que provoca |
|---|---|---|
| Fonte habilitada | Entra no ciclo de varredura | Cadastro (nasce `enabled`) ou religada |
| Fonte desabilitada | Fica fora do ciclo; watermark preservado | Ato do administrador |
| Watermark avançado | Próxima janela começa adiante | Fecho de varredura bem-sucedida (nunca retrocede — guard) |
| Orçamento esgotado | Varredura para na página em que o orçamento zerou; continua no próximo ciclo | Consumo de páginas; refill integral por hora |

## Regras de negócio, limites e defaults

- **Cadência por fonte:** default **60 min**; piso do produto **10 min** (o piso do DIGEST é outro — 15 min, ADR-0026), teto **1440 min** (1/dia) — configurável pelo tenant dentro da faixa; a faixa é fixa do produto.
- **Overlap de janela:** default **5 min**, sempre ≤ intervalo (guard).
- **Lookback da primeira janela:** **1440 min** (24 h).
- **Orçamento por fonte:** **120 páginas/hora** por default, decrementado por página lida, refill integral a cada hora — dois leitores da mesma fonte dividem um orçamento.
- **Idempotência do evento:** unicidade por (fonte, `nativeEventId`, hash do payload) — constraint de banco; overlap e reprocessamento não duplicam.
- **Unicidade de destination:** duas fontes não podem apontar para a mesma destination (guarda de serviço; ver dívida abaixo).

## Onde vive tecnicamente (ponte)

| Aspecto | Contrato/Detalhe | Onde |
|---|---|---|
| CRUD de fontes/sistemas e erros | serviço de ingestão | [api/02_Ingestao_e_Fontes.md](../api/02_Ingestao_e_Fontes.md) |
| Cadência, orçamento e watermark | campos e guards | `db/schema.cds` (`entity Sources`) + `srv/service.js` (piso/teto de cadência) |
| Execução da varredura | job SCAN, claim/lease | [runtime/job-queue.md](../runtime/job-queue.md) · `srv/connectors/scan.js` |
| Idempotência do evento | constraint `@assert.unique.idempotency` | `db/schema.cds` (`Events`) |
| Escopo de conectividade | decisão | [ADR-0029](../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) |

## Interação com outras capacidades

- Produz os eventos que [regras e matrizes](01_Regras_Versoes_Matrizes.md) avaliam.
- O catálogo de tipos de sistema do onboarding ([ADR-0027](../architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md)) sugere fontes por família — sugere, não limita.

## Dívida técnica e planos

### Dívida técnica atual

- [ ] `DT-CTX-SOURCE-UNIQUE-INERTE-01` ⚠️ PARCIAL — a guarda de unicidade de destination existe mas ainda não tem teste discriminador nem trava anti-regressão ([DIVIDAS_PENDENTES](../debt/DIVIDAS_PENDENTES.md)).
- [ ] `DT-CTX-GUARD-BATCH-01` — o guard de fontes recusa INSERT em lote (nenhum chamador hoje) ([DIVIDAS_PENDENTES](../debt/DIVIDAS_PENDENTES.md)).

### Limitações conhecidas

- Só ingestão pull por varredura; a porta push (Event Mesh, [ADR-0017](../architecture/adr/ADR-0017-porta-de-eventos-event-mesh.md)) ainda não está ligada a fontes de produção.

### Planos futuros

- S/4HANA via Event Mesh (F4b) e registry de leitores + watchdog de silêncio (F4c) — decididos, não entregues.

### Fora do escopo deste documento

- Mecânica de claim/lease/reaper da fila — [runtime/job-queue.md](../runtime/job-queue.md); resolução tenant-aware de destinations — [ADR-0023](../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md).
