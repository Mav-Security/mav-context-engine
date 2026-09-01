# ADR-0006 — Canal de notificação: e-mail central do provider como default

O resumo periódico sai por Mail Destination central do provider (zero-config); ANS e destination própria do tenant são modos avançados; SENT exige prova real.

## Contexto

O produto entrega valor por notificação periódica (pilar Analyze), e o canal de saída dessa notificação é escolhido sob duas forças opostas.

A primeira é o onboarding self-service: o cliente precisa receber o primeiro resumo **sem** configurar infraestrutura de e-mail. Todo pré-requisito de infraestrutura anterior à primeira entrega de valor é fricção posta exatamente onde o cliente ainda não tem motivo para pagá-la.

A segunda é a exigência do cliente maduro: política corporativa que obriga remetente do próprio domínio, ou integração com o SAP Alert Notification Service (ANS) que a organização já opera e monitora. Atender só a primeira força exclui esse cliente; atender só a segunda mata o self-service — o canal precisa, portanto, ser default zero-config com modos avançados, e não uma escolha única.

Há ainda uma propriedade do canal que condiciona o modelo de estado: em SMTP, aceite pelo servidor de saída não é prova de entrega. Publisher que marque `SENT` no aceite produz sucesso falso — e estado de envio que mente é pior do que estado ausente, porque encerra a investigação antes de ela começar.

## Decisão

1. **Default do produto:** Mail Destination **central do provider** — remetente fixo do domínio do provider, sem `from` customizável. Esta decisão trata do **canal de saída**; a quem o resumo é endereçado é escopo do [ADR-0024](ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md).
2. **Modos avançados por tenant:** destination de e-mail própria do tenant e ANS do próprio tenant — mesma implementação de publishers, resolução por configuração.
3. **Contrato anti-falso-SENT:** `SENT` só com identificador **real** de entrega do canal; aceito-sem-identificador vira estado próprio com motivo tipado; identificador interno nunca ocupa o campo de correlação.
4. **Nenhum artefato de extração é anexado** a e-mail — o resumo leva link autenticado (dado sensível não trafega em anexo).

## Alternativas rejeitadas

### Destination do tenant como único caminho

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

- Reputação/entregabilidade do domínio do provider vira responsabilidade nossa (SPF/DKIM, conteúdo de terceiros) — mitigada por remetente fixo e conteúdo restrito ao tenant.
- Clientes com política "e-mail só do nosso domínio" precisam do modo avançado antes do primeiro envio real.

## Status

Aceita — 2026-08-06. *(Proveniência: PLAN master §3.4/L1 — aprovado 2026-08-05; materializada pela frente F0.)*

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.
