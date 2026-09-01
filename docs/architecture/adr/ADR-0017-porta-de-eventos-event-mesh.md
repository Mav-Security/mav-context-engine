# ADR-0017 — Porta de eventos push via SAP Event Mesh

Além dos conectores pull, o produto recebe eventos por push (Event Mesh/CloudEvents) — as duas portas convergem no mesmo pipeline Normalize→Classify.

## Contexto

Ingestão por consulta periódica — o conector que pergunta à API de origem o que mudou numa janela — é suficiente para cobrir qualquer fonte, mas carrega dois tetos estruturais: a latência de detecção nunca fica abaixo da cadência escolhida, e a única alavanca de escala é consultar mais vezes, o que pressiona o limite de requisições da origem. Encurtar a janela para detectar mais rápido é, portanto, comprar latência com orçamento de chamadas.

A alternativa não tem esse acoplamento: quando a origem **publica** o que aconteceu, a latência deixa de depender da cadência e o custo deixa de crescer com a vigilância. É também o estilo de integração que a SAP recomenda como *clean core* para o S/4HANA — eventos de negócio publicados no SAP Event Mesh, sem extensão instalada no núcleo do ERP. Um produto que se declara aderente ao padrão SAP e se propõe a observar a operação inteira não pode ignorar essa porta — mas também não pode depender dela, porque nem toda fonte publica.

## Decisão

1. **Duas portas de ingestão**: conectores **pull** (`AUDITLOG` do BTP e `S4_PRIVATE` via Cloud Connector) e porta **push** via **SAP Event Mesh** (eventos de negócio S/4, CloudEvents).
2. **Convergência total**: a porta push valida origem/assinatura do evento e enfileira `INGEST` (fila única, ADR-0016) — dali em diante o caminho é **o mesmo** do pull: Normalize (modelo comum + enriquecimento) → Classify → notificação. Dedupe entre portas pela mesma UNIQUE de `Events`.
3. **Push é aditivo**: o produto funciona por completo sem Event Mesh (pull não depende dele); a porta push não tem watermark (o broker entrega) e respeita o mesmo orçamento por fonte.
4. **Plano B intacto (ADR-0010)**: assinatura de tópicos é runtime do produto, não ação sobre o sistema observado; consumo é leitura.

## Alternativas rejeitadas

### Pull-only

- **Descrição:** só conectores de consulta por janela.
- **Motivo da rejeição:** latência presa à cadência, pressão de rate limit como único caminho de escala e distância desnecessária do estilo de integração *clean core* que o produto declara seguir.

### Push-only (event-driven puro)

- **Descrição:** exigir eventos de toda fonte.
- **Motivo da rejeição:** as fontes de auditoria centrais (Audit Log Retrieval do BTP, trilhas do S/4 privado) são APIs de consulta — não publicam tudo como evento; pull é insubstituível para cobertura e para reprocessamento de janela (backfill, que fundamenta a governança do ADR-0010).

### Webhook HTTP próprio em vez de Event Mesh

- **Descrição:** endpoint de ingestão custom.
- **Motivo da rejeição:** reinventa autenticação, entrega garantida e ordenação que o Event Mesh dá gerenciado — e perde o selo de integração padrão SAP.

## Consequências

### Positivas

- Latência de detecção pode cair de "cadência" para "evento" onde a fonte publica.
- Estilo de integração alinhado a *clean core* — argumento direto no review e na certificação.

### Negativas e custos aceitos

- Entitlement de Event Mesh no provider e configuração de tópicos no cliente — dependência externa que bloqueia apenas a porta push, nunca o produto inteiro.
- Duas portas para testar, incluindo o dedupe cruzado pull×push, que exige caso de teste próprio.

## Status

Aceita — 2026-08-06. *(Proveniência: PLAN master P8/§3.3, Revisão 5 — item 5 do operador; materializada pela frente F0.)*

- **2026-08-24** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c), autorizada pelo operador: o Contexto passou a enunciar o acoplamento latência×orçamento de chamadas como princípio, em vez de narrar o histórico do produto de referência; saíram **do corpo** (Contexto, Decisão, Alternativas, Consequências) as âncoras de lição, premissa e risco de PLAN e a linguagem de fase de projeto — a linha de Proveniência acima permanece como está, por ser seção exempta. **Nenhuma definição funcional mudou** — em particular, a menção a `S4_PRIVATE` na regra 1 permanece intacta, sob a restrição já registrada na Observação de 2026-08-10.

## Observações

- **2026-08-10** — Adendo de regra ([ADR-0029](ADR-0029-escopo-multitenant-only-sem-cloud-connector.md)): a porta push deixou de ser *aditiva* para o S/4 e passou a ser **a única integração S/4 do produto** — o conector pull `S4_PRIVATE` (Connectivity/Cloud Connector) citado neste corpo saiu do portfólio, porque túnel terminando em subaccount da GA do provider é proibido por compliance. Toda menção deste ADR a "pull do S/4" lê-se sob essa restrição; a porta push permanece aditiva apenas para as fontes pull por API (BTP/cloud).
