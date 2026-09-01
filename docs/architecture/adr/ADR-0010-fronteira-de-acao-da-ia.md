# ADR-0010 — Fronteira de ação da IA (Plano A/B) e governança agêntica

A IA age apenas dentro do próprio produto (Plano A), sob Change Gate assimétrico; nos sistemas conectados (Plano B) o acesso é somente leitura — para toda a aplicação.

## Contexto

O produto é camada de **detecção e evidência**: lê sistemas do cliente, classifica e custodia prova. A camada de IA é funcionalidade principal e inclui agência — criar/editar/ativar regras e operar jobs. Isso cria uma tensão que precisa de fronteira explícita: quem detecta e custodia evidência **não pode alterar o objeto observado** sem deixar de ser testemunha confiável dele. Ajustar o instrumento de observação é legítimo e auditável; interferir naquilo que ele observa, não. Além disso, o produto ingere log de terceiros por construção — texto plantado em evento é vetor real de prompt injection.

## Decisão

1. **Plano A (dentro do produto): a IA AGE** — cria/edita regra, ativa/desativa, ajusta limiar, define roteamento, cria supressão governada e opera jobs do próprio produto — sempre com versionamento, simulação prévia, trilha imutável e reversão.
2. **Plano B (sistemas conectados): a IA NÃO AGE em nenhuma hipótese**, e o acesso é **somente leitura no nível da conexão, para toda a aplicação** (não só para a IA). Credencial de fonte com escopo de escrita é recusada no onboarding. Isenções explícitas (runtime/canal do produto, não objeto observado): provisionamento SaaS, ANS do cliente, e-mail do modo avançado, assinatura de tópicos no Event Mesh.
3. **Governança assimétrica** (a ação perigosa em detecção não é criar — é deixar de detectar): classe **aditiva** executa direto com registro; **modificadora** exige simulação + `AI.Activate`; **redutora** exige simulação + `AI.Activate` + prazo de validade + entrada destacada no change log. **Sem aprovação por segunda pessoa** — decisão do operador: o sistema é compacto e o evento é *backfillável* (janela reprocessável com idempotência + reversão em um passo tornam qualquer redutora recuperável).
4. **Três pilares incondicionais** no lugar da segregação de funções: (i) **baseline protegida** — regras de exigência normativa nunca operáveis por agente, só humano com justificativa destacada; (ii) **change log append-only estrutural** (trigger no banco rejeita `UPDATE`/`DELETE` — sem isso o próprio contexto do tenant apagaria o registro da ação); (iii) **SAP Audit Log Service como cópia load-bearing** — a trilha que o admin do tenant não alcança.
5. **Prompt injection — tríade**: conteúdo de evento é sempre **dado**, nunca instrução; operação agêntica exige turno de usuário autenticado (nunca disparo por evento); o Change Gate é o mesmo para toda origem (UI, chat, Joule, MCP).
6. **Escopos**: `AI.Read`/`AI.Author`/`AI.Activate`, nunca colapsados; o agente herda o escopo do usuário do turno — não existe identidade técnica de agente com privilégio próprio.
7. **Escrita nunca por consulta gerada** — só operação tipada validada contra o modelo CAP.

## Alternativas rejeitadas

### IA somente leitura (agente apenas propõe)

- **Descrição:** toda ação de IA vira sugestão para clique humano.
- **Motivo da rejeição:** subutiliza a capacidade principal do produto; com versionamento, simulação, reversão e os três pilares, a agência dentro do próprio instrumento é segura e auditável — decisão explícita do operador.

### Agência também sobre sistemas conectados (remediação)

- **Descrição:** o agente corrige o problema na origem (revoga acesso, bloqueia usuário, altera parametrização).
- **Motivo da rejeição:** destrói a integridade probatória — o produto deixaria de ser testemunha confiável do que observa; além de multiplicar o raio de dano de um agente manipulado.

### Aprovação por segunda pessoa nas operações redutoras

- **Descrição:** quatro-olhos para desativar/afrouxar/suprimir.
- **Motivo da rejeição:** decisão do operador: produto compacto, de poucos usuários, com eventos backfilláveis — o custo de fluxo não paga o risco residual; os três pilares incondicionais cobrem o que a segregação cobriria.

## Consequências

### Positivas

- Argumento de venda e de auditoria: "a IA nunca toca seus sistemas" é verificável por teste proibitivo.
- Agência real (não só sugestão) com trilha à prova do próprio admin.

### Negativas e custos aceitos

- Silêncio por redutora equivocada é possível dentro da janela até reversão/reprocessamento — aceito pelo racional do backfill; baseline protegida limita o pior caso.
- O produto renuncia a qualquer feature de remediação — quem quiser "fechar o loop" na origem precisa de outra ferramenta.

## Status

Aceita — 2026-08-06. *(Proveniência: PLAN master P12/§11.4, Revisões 3–4; materializada pela frente F0.)*

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.

## Observações

- **2026-08-24** — Adendo de regra ([ADR-0037](ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md)): a lista de origens da regra 5 ("UI, chat, Joule, MCP") é **aberta e exemplificativa**, não exaustiva. Origem por protocolo de interoperabilidade entre agentes (A2A/BYOA), na qual um copiloto ou agente de terceiro orquestra as capacidades do produto de fora, é origem como qualquer outra: atravessa o mesmo Change Gate, no escopo do usuário do turno, sem identidade nem privilégio próprio de canal, e o conteúdo que chega por ela é dado, nunca instrução. O ADR-0037 declara esse ponto como regra 7 e proíbe que canal novo reabra a fronteira desta decisão.
