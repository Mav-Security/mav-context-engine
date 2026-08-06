# ADR-0006 — Canal de notificação: e-mail central do provider como default

O resumo periódico sai por Mail Destination central do provider (zero-config); ANS e destination própria do tenant são modos avançados; SENT exige prova real.

## Contexto

O produto entrega valor por notificação periódica (pilar Analyze). O onboarding self-service (P7 do PLAN master) exige que o cliente receba o primeiro resumo **sem** configurar infraestrutura de e-mail — mas clientes maduros podem exigir domínio próprio ou integração com o SAP Alert Notification Service (ANS) que já operam. A referência (Sentinel) demonstrou dois fatos: destination por tenant funciona, e um canal SMTP sem verificação de aceite produz falsos `SENT` (lição L1 do PLAN master §1.4).

## Decisão

1. **Default do produto:** Mail Destination **central do provider** — remetente fixo do domínio do provider, sem `from` customizável; destinatários por tenant no modelo de dados (destinos **tipados**, lição L9).
2. **Modos avançados por tenant:** destination de e-mail própria do tenant e ANS do próprio tenant — mesma implementação de publishers, resolução por configuração.
3. **Contrato anti-falso-SENT (L1):** `SENT` só com identificador **real** de entrega do canal; aceito-sem-identificador vira estado próprio com motivo tipado; identificador interno nunca ocupa o campo de correlação.
4. **Nenhum artefato de extração é anexado** a e-mail — o resumo leva link autenticado (dado sensível não trafega em anexo).

## Alternativas rejeitadas

### Destination do tenant como único caminho (padrão da referência)

- **Descrição:** cada tenant cria e aponta a própria Mail Destination.
- **Motivo da rejeição:** fricção de onboarding incompatível com self-service e com o objetivo "primeiro resumo em minutos" — o cliente teria pré-requisito de infraestrutura antes de ver valor.

### ANS como canal default

- **Descrição:** publicar tudo no Alert Notification Service.
- **Motivo da rejeição:** exige entitlement e configuração na subaccount do cliente — pré-requisito de IA/ops que o onboarding zero-config proíbe; permanece como modo avançado.

## Consequências

### Positivas

- Primeiro resumo entregue sem nenhuma configuração de canal pelo cliente.
- Um só conjunto de publishers atende default e modos avançados.

### Negativas e custos aceitos

- Reputação/entregabilidade do domínio do provider vira responsabilidade nossa (SPF/DKIM, conteúdo de terceiros) — mitigada por remetente fixo e conteúdo restrito ao tenant (risco R4 do PLAN master).
- Clientes com política "e-mail só do nosso domínio" precisam do modo avançado antes do primeiro envio real.

## Status

Aceita — 2026-08-06. *(Proveniência: PLAN master §3.4/L1 — aprovado 2026-08-05; materializada pela frente F0.)*
