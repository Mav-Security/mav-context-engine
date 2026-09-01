# ADR-0018 — Auditoria e dados pessoais via @cap-js/audit-logging

Dados pessoais anotados com @PersonalData e trilha oficial pelo plugin @cap-js/audit-logging no SAP Audit Log Service (premium); o change log de domínio permanece à parte.

## Contexto

Um produto que custodia evidência e processa dados de auditoria (potencial PII) precisa de duas trilhas com papéis distintos: a **trilha de plataforma** (quem acessou/alterou dado pessoal e configuração — visível ao cliente na mesma ferramenta em que audita o resto do BTP) e o **change log de domínio** (`AiRuleChangeLog` — quem mudou o que o sistema detecta, com estados antes/depois e resultado de simulação, ADR-0010). Duas propriedades do ecossistema moldam a construção da primeira: o CAP entrega essa integração de fábrica, dirigida por anotação no modelo (`@PersonalData` + plugin `@cap-js/audit-logging`), de modo que um cliente HTTP próprio reconstrói à mão o que já vem pronto — e assume sozinho o risco de a região escolhida não oferecer o plano necessário; e a retenção gratuita de 90 dias do ALS vale **só** para dado gerado pela SAP — log escrito pela aplicação exige plano **premium**, cobrado por GB e disponível apenas em parte das regiões. Custódia de trilha oficial, portanto, tem preço por volume e impõe restrição à topologia.

## Decisão

1. **Modelo anotado com `@PersonalData`** onde houver dado pessoal; **plugin `@cap-js/audit-logging`** ativo, alimentando o **SAP Audit Log Service (plano premium)** — nenhuma integração manual com a API do ALS.
2. **Região de partida do produto: uma região com o ALS premium disponível** — a disponibilidade do plano é pré-requisito na escolha da região, não configuração posterior.
3. **O `AiRuleChangeLog` de domínio permanece separado** (ADR-0010) — o plugin não o substitui (falta-lhe estrutura de domínio); a alimentação do ALS é a **cópia load-bearing** que o admin do tenant não alcança.
4. **Custo repassado**: o volume escrito no ALS é contabilizado por tenant (dimensão `AUDIT_TRAIL` de `ConsumptionCounters` — registros e bytes) e entra no metering — custo variável vira item de fatura, não de margem.

## Alternativas rejeitadas

### Integração manual com a API do Audit Log Service

- **Descrição:** cliente HTTP próprio escrevendo no ALS.
- **Motivo da rejeição:** reconstrói à mão o que o plugin oficial entrega anotado no modelo e ainda assume por conta própria o risco de incompatibilidade regional do serviço — risco sem contrapartida.

### Só trilha própria no banco (sem ALS)

- **Descrição:** toda auditoria em tabelas do produto.
- **Motivo da rejeição:** com o change log no container do tenant, a trilha ficaria integralmente ao alcance do contexto do tenant — o pilar "cópia intocável" do ADR-0010 cai; e o cliente perde a visão unificada no cockpit de auditoria do BTP.

### Adiar a trilha oficial para depois do lançamento

- **Descrição:** lançar sem ALS e integrar quando houver demanda.
- **Motivo da rejeição:** `@PersonalData` anotado desde o modelo inicial custa minutos; retrofitar anotação e trilha sobre um modelo já em uso custa uma frente inteira — e o assessment da Store pergunta por isso.

## Consequências

### Positivas

- Compliance de plataforma de fábrica, auditável pelo cliente na ferramenta padrão do BTP.
- O argumento de governança do ADR-0010 fecha: trilha de domínio append-only + cópia fora do alcance do tenant.

### Negativas e custos aceitos

- Custo por GB do premium desde o primeiro cliente — mitigado pelo repasse via metering (`AUDIT_TRAIL`).
- Retenção >90 dias no ALS depende de ticket SAP — promessas contratuais de retenção longa apontam para a trilha de domínio + pacote de encerramento, não para o ALS.
- A escolha de região ganha uma restrição a mais (premium disponível) — registrada como pré-requisito de ambiente.

## Status

Aceita — 2026-08-06. *(Proveniência: PLAN master P15/§4.5, Revisões 4–5 — itens 4/Q6 do operador; materializada pela frente F0.)*

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.

## Observações

- **2026-08-24** — Normalização editorial (AGENTS.md 12c), autorizada pelo operador na mesma rodada das ADRs pré-norma: o título da terceira alternativa deixou de nomear uma fase de projeto. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.
