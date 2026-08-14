# Notificação e digest

Como o cliente fica sabendo dos achados: digest por matriz na cadência escolhida, cooldown contra repetição, template gerenciado ou próprio e prova de entrega honesta.

## Status

| Campo | Valor |
|---|---|
| Capacidade | Digest por matriz, cadência, cooldown, template MANAGED/CUSTOM, prova de entrega |
| Entregue por | F5 ([PLAN_CTX_CLASSIFY_NOTIFY](../work/done/PLAN_CTX_CLASSIFY_NOTIFY.md) + [PLAN_CTX_DIGEST_CADENCIA](../work/done/PLAN_CTX_DIGEST_CADENCIA.md); decisões em [ADR-0025](../architecture/adr/ADR-0025-template-de-notificacao-gerenciado.md) e [ADR-0026](../architecture/adr/ADR-0026-cadencia-de-digest-por-matriz.md)) |
| Docs técnicos | [api/03_Classificacao_e_Notificacao.md](../api/03_Classificacao_e_Notificacao.md) |
| Status | Atual |

## O que é e para quem

Cada matriz tem seu público: o digest agrega os achados novos da matriz e envia um e-mail ao seu conjunto de destinatários, na cadência daquela matriz. O destinatário é o responsável de segurança/compliance do cliente; o canal default é o e-mail central do provider ([ADR-0006](../architecture/adr/ADR-0006-canal-de-notificacao.md)).

## Conceitos e vocabulário

- **Digest** — o e-mail-resumo dos achados de UMA matriz desde o último envio; cada matriz tem seu próprio relógio.
- **Cooldown** — janela de silêncio por (regra, matriz, fonte): repetição do mesmo achado dentro da janela é suprimida, não notificada.
- **Template MANAGED** — versão oficial da MAV, em inglês, sincronizada automaticamente.
- **Template CUSTOM** — versão própria do cliente, enviada por action; o sync nunca a toca.
- **Prova de entrega** — o identificador devolvido pelo servidor de e-mail, gravado no envio; sem ele o envio não é declarado entregue.

## Caminho feliz

1. A classificação casa eventos com as regras das matrizes publicadas e ativas, gerando achados.
2. Achado repetido (mesma regra, mesma matriz, mesma fonte) dentro do cooldown vira supressão — o cliente não é notificado de novo.
3. No tique da cadência da matriz, o digest agrega os achados notificáveis acumulados.
4. O e-mail é montado com o template vigente (CUSTOM se houver e for válido; senão MANAGED) e enviado.
5. O envio grava o resultado com o identificador do servidor — o cliente pode auditar o que foi entregue, quando e a quem.

## Estados e transições

| Estado do envio | Significado | O que provoca |
|---|---|---|
| `SENT` | Servidor aceitou E devolveu identificador | Resposta 2xx com `messageId`, nada rejeitado |
| `ACCEPTED_NO_ID` | Sem sinal de falha, mas sem identificador — não é prova plena | Servidor aceitou sem `messageId` |
| Falha | Rejeição ou erro no envio | Qualquer rejeição/erro do servidor |
| Achado `SUPPRESSED` | Existiu, mas não notifica | Repetição dentro do cooldown |

## Regras de negócio, limites e defaults

- **Cadência de digest por matriz** (`digestEveryMinutes`): faixa **[15, 1440] min**, a mesma da varredura, validada no serviço; `null` herda o default do produto — a matriz urgente avisa de hora em hora sem mexer no relógio das demais ([ADR-0026](../architecture/adr/ADR-0026-cadencia-de-digest-por-matriz.md)).
- **Cooldown por regra**: default de instalação **60 min** (packs), ajustável por regra e por vínculo na matriz; é a **única** supressão automática do produto.
- **Template**: CUSTOM ausente ou inválido cai para MANAGED com aviso — o e-mail nunca deixa de sair por defeito de template ([ADR-0025](../architecture/adr/ADR-0025-template-de-notificacao-gerenciado.md)).
- **Desligar o digest do tenant** é registrado com autor e data (trilha no update das configurações).

## Onde vive tecnicamente (ponte)

| Aspecto | Contrato/Detalhe | Onde |
|---|---|---|
| Configurações, templates e trilha | serviço de notificação | [api/03_Classificacao_e_Notificacao.md](../api/03_Classificacao_e_Notificacao.md) |
| Classificação e cooldown | supressão por (regra, matriz, fonte) | `srv/lib/classifier.js` |
| Agregação e envio | digest + canal SMTP com contrato SENT/ACCEPTED_NO_ID | `srv/lib/notify/digest.js` · `srv/lib/notify/mail-channel.js` |
| Faixa da cadência | validação `[15, 1440]` | `srv/service.js` (`validateDigestCadence`) · `db/schema.cds` (`RuleMatrices.digestEveryMinutes`) |

## Interação com outras capacidades

- Consome os achados produzidos por [regras e matrizes](01_Regras_Versoes_Matrizes.md) sobre os eventos da [ingestão](03_Ingestao_e_Normalizacao.md).
- O cooldown default nasce da instalação de [content packs](02_Content_Packs.md).

## Dívida técnica e planos

### Dívida técnica atual

- [ ] `DT-CTX-SETTINGS-CREATE-TRAIL-01` — o CREATE das configurações de notificação não grava autor/data; só o UPDATE tem trilha ([DIVIDAS_PENDENTES](../debt/DIVIDAS_PENDENTES.md)).
- [ ] `DT-CTX-I18N-BACKEND-01` — assunto, rodapé e textos que chegam prontos do servidor são monolíngues ([DIVIDAS_PENDENTES](../debt/DIVIDAS_PENDENTES.md)).

### Limitações conhecidas

- Canal único: e-mail via servidor central do provider ([ADR-0006](../architecture/adr/ADR-0006-canal-de-notificacao.md)); sem webhook/Slack/Teams.

### Planos futuros

_Sem itens registrados._

### Fora do escopo deste documento

- Mecânica do job de digest (claim/lease) — [runtime/job-queue.md](../runtime/job-queue.md).
