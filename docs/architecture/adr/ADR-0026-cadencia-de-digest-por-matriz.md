# ADR-0026 — Cadência de digest por matriz (job de notificação por matriz)

Cada matriz pode ter sua própria cadência de envio de digest; a política enfileira UM job de notificação por matriz elegível, sem interferir nas demais.

## Contexto

O [ADR-0024](ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) (decisão 7) faz a notificação ser POR MATRIZ — um e-mail por matriz, à lista dela. Fica em aberto o **agendamento**: uma cadência única por tenant, com um job `DIGEST` global e um executor que agrupa os achados de todas as matrizes numa passada, obriga todas elas a compartilhar o mesmo relógio.

Relógio comum é sempre o pior dos dois mundos, porque público e urgência andam juntos: ou se avisa cedo demais quem só quer o resumo, ou tarde demais quem precisa reagir. A força é a **urgência seletiva** — um conjunto de regras cujo público precisa saber em minutos (avisar o time de RH que um usuário administrador foi criado na última hora) convivendo com o resumo diário de todo o resto, sem que ajustar um mexa no outro.

A mecânica de fila do produto ([ADR-0016](ADR-0016-job-orchestration-unica.md) — fila única, política fora da fila) comporta N jobs do mesmo kind sem mudança estrutural: `Jobs` já carrega associação opcional a `Sources` para o SCAN, e o mesmo padrão se aplica à matriz.

## Decisão

Adotamos cadência de digest **por matriz**, com o job de notificação ganhando a mesma granularidade:

1. **Campo novo `RuleMatrices.digestEveryMinutes`** (Integer, opcional): a cadência DESTA matriz. `NULL` = herda o default do produto (`DIGEST_EVERY_MINUTES`). Faixa validada no service: **[15, 1440]** — o mesmo piso/teto da cadência de varredura; fora da faixa, 400 tipado (`cadence_below_floor`/`cadence_above_ceiling`). É **estado operacional do cliente** (como `active` e os destinatários): editável inclusive na matriz gerenciada, preservado pelo `pack-sync`, e a matriz nasce com o valor sugerido (`NULL` → default).
2. **Um job `DIGEST` por matriz**: `Jobs` ganha associação opcional `matrix` (mesmo padrão da associação `source` do SCAN). A política `digest-schedule` avalia **cada matriz separadamente** — kill-switch global do cliente primeiro (inalterado, `NotificationSettings.digestEnabled`), depois, por matriz: (a) nenhum job `DIGEST` vivo **daquela matriz**; (b) existe achado `NEW` entregável **dela**; (c) a última entrega **dela** é mais antiga que a cadência efetiva (`digestEveryMinutes ?? default`, piso 15). Cada matriz elegível vira um job próprio; uma matriz dentro da cadência não atrasa nem bloqueia as outras.
3. **Executor por matriz**: job com `matrix` reivindica e entrega SÓ os achados daquela matriz (um e-mail). Job sem `matrix` é forma legada que a política nunca produz: o executor mantém para ele o comportamento de agrupar todas as matrizes, para que jobs já enfileirados drenem sem perda de entrega.
4. **Cadência por REGRA não existe** — e é deliberado: o caso "esta regra de hora em hora, as demais uma vez por dia" se realiza por **composição de matrizes**, que é a unidade do produto ([ADR-0024](ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md)): cria-se (ou copia-se) uma matriz para o público urgente — ex.: *RH — acessos críticos*, `digestEveryMinutes: 60` — contendo a regra; a mesma regra pode continuar na matriz geral com o resumo diário. A janela de cooldown já é por matriz (chave `(rule, source, matrix)`), então os dois fluxos não se silenciam.
5. **UI**: `digestEveryMinutes` é campo técnico — nasce oculto, com o default sugerido e ajuda `?`, conforme a diretriz de divulgação progressiva da interface.

## Alternativas rejeitadas

### Cadência por regra (`Rules.digestEveryMinutes`)

- **Descrição:** o campo no catálogo, e o digest agruparia por (matriz, cadência) ou por regra.
- **Motivo da rejeição:** quebra a unidade do produto — a regra voltaria a carregar decisão de operação (o defeito que o ADR-0024 removeu); e o e-mail deixaria de ser "o resumo da matriz" para virar fatias por regra, multiplicando envios ao mesmo público. A composição de matrizes entrega o mesmo resultado sem novo conceito.

### Um job único com "próxima janela" calculada (scheduler interno no executor)

- **Descrição:** manter 1 job por tenant e o executor decidir internamente quais matrizes estão na janela.
- **Motivo da rejeição:** o job precisaria acordar na MENOR cadência de todas as matrizes e no-opar as demais — jobs recorrentes vazios, que o [ADR-0016](ADR-0016-job-orchestration-unica.md) §4 rejeita ("a política decide QUANDO existe trabalho"); e o guard "um job vivo" global faria uma entrega lenta de uma matriz atrasar as outras.

### Fila/serviço de agendamento externo (Job Scheduling Service)

- **Descrição:** delegar a cadência ao serviço BTP de scheduling.
- **Motivo da rejeição:** desvio consciente do princípio de porte do produto — SLA de ~20 min e acoplamento externo para um problema que a fila única resolve com uma coluna.

## Consequências

### Positivas

- A urgência seletiva funciona sem tocar o resto: a matriz urgente avisa de hora em hora, as demais seguem no resumo diário — cada público no seu relógio.
- O guard de "job vivo" por matriz remove um acoplamento real: uma entrega lenta (SMTP degradado) de uma matriz não represa o digest das outras.

### Negativas e custos aceitos

- Mais jobs na fila (um por matriz elegível por janela) — volume marginal (unidades de matrizes por tenant), e a fila já pagina por tenant.
- Duas formas de job convivem enquanto houver job legado sem `matrix` na fila — o executor mantém o caminho de compatibilidade até drenar; código pequeno e descartável.
- Tenant com muitas matrizes de cadência curta multiplica e-mails — mitigado pelo próprio modelo (destinatários por matriz: públicos distintos) e pelo piso de 15 min.

## Status

Aceita — 2026-08-09 (requisito ditado pelo operador na mesma data). Refina o [ADR-0024](ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) (decisão 7) e opera dentro da mecânica do [ADR-0016](ADR-0016-job-orchestration-unica.md).

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.
