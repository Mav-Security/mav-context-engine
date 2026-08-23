# ADR-0011 — Consumo de IA via Orchestration, hospedagem MAV e resource group por tenant

Toda inferência passa pelo Orchestration do SAP AI Core (conta MAV, plano Extended); BYO AI Core é exceção contratada; resource group por tenant com marco de cota.

## Contexto

A camada de IA precisa, ao mesmo tempo, de: acesso a LLMs com data masking, grounding e content filtering; isolamento de consumo por tenant; onboarding sem pré-requisito técnico no cliente; e aderência à arquitetura de referência da plataforma. Quatro propriedades estruturais decidem como essas forças se acomodam:

- **Camada gerenciada ou código do produto** — templating, masking, grounding, filtering e troca de modelo por configuração são serviço gerenciado ou viram responsabilidade do produto: falar direto com o endpoint do modelo importa todas essas obrigações e prende a escolha de modelo ao código, em vez de deixá-la como configuração.
- **Fallback não cobre bloqueio de conteúdo** — a queda para um modelo alternativo é mecanismo para indisponibilidade, não para política: bloqueio por filtro de conteúdo é resposta legítima da camada de IA, não falha do modelo, e portanto não é caso de fallback — precisa de tratamento próprio na aplicação.
- **Isolamento de consumo é recurso finito e administrado** — um resource group por tenant dá isolamento de consumo e de artefatos por construção, mas resource groups existem sob teto administrável do provedor: onde há teto, a decisão é entre isolamento físico com marco de cota a antecipar e separação apenas aplicativa sem teto.
- **Quem hospeda a assinatura de IA é decisão de produto** — exigir do cliente uma assinatura própria transforma IA em pré-requisito técnico de onboarding e mata o self-service; hospedar do lado do fornecedor transforma o plano de serviço em custo fixo desde o primeiro cliente, e o consumo por tenant em grandeza que o produto precisa contabilizar por conta própria.

## Decisão

1. **Todo consumo de LLM passa pelo Orchestration** — nunca endpoint direto de modelo; política de modelo **por operação** configurada no Orchestration, não em código.
2. **Hospedagem: AI Core na conta da MAV é o padrão do produto** (plano **Extended**), atendendo qualquer cliente sem entitlement, configuração ou decisão prévia — onboarding sem pré-requisito de IA é característica de produto. **BYO AI Core na conta do cliente é exceção contratada** (jurisdição de processamento), com o mesmo código: a diferença fica em destination e resource group, nunca em fork.
3. **Resource group por tenant**, criado por AI API no onSubscribe e tratado no onUnsubscribe; marco operacional: pedido de aumento de cota disparado no tenant nº 35 (teto 50); fallback de agrupamento por tier só se a SAP negar cota.
4. **Token medido por tenant desde a primeira entrega** em contador próprio (`AiConsumptionCounters` — separado do consumo de plataforma), com teto por assinatura, alerta e degradação previsível: grupo de geração cai para cache; grupo interativo fica indisponível com mensagem própria; a aplicação nunca falha por inteiro.
5. **Content-filter hit é tratado no app** (mensagem própria + registro no Trace Store) — nunca presumir fallback de modelo para esse caso.
6. Cache de explicação chaveado por `finding` + versão do prompt, invalidado quando a evidência muda; geração sob demanda, nunca no pipeline determinístico de detecção.

## Alternativas rejeitadas

### Endpoint direto de modelo (sem Orchestration)

- **Descrição:** chamar deployments de modelo diretamente.
- **Motivo da rejeição:** perderia masking/grounding/filtering gerenciados e a troca de modelo por configuração; contraria a arquitetura de referência SAP que o produto declara seguir.

### BYO AI Core como padrão (cliente traz a IA)

- **Descrição:** cada cliente provisiona AI Core Extended próprio.
- **Motivo da rejeição:** pré-requisito caro e técnico no onboarding — mata o self-service; vira exceção para jurisdição, não regra.

### Isolamento lógico num único resource group

- **Descrição:** um RG para todos os tenants, separação só aplicativa.
- **Motivo da rejeição:** perde o isolamento de consumo/artefatos que o RG dá por construção, trocando uma fronteira estrutural por disciplina de código; o teto de 50 é administrável por cota, ou seja, o obstáculo é operacional e contornável, enquanto a perda de isolamento seria permanente.

## Consequências

### Positivas

- Onboarding de IA com zero pré-requisito no cliente; governança de modelo centralizada por configuração.
- Consumo por tenant isolado e faturável.

### Negativas e custos aceitos

- Plano Extended entra no COGS **desde o primeiro cliente** — absorvido no pricing dos tiers.
- Dependência do ticket de cota da SAP a partir do tenant nº 35 — marco de runbook, risco aceito.
- Duas topologias (MAV/BYO) para testar, ainda que sem fork de código.

## Status

Aceita — 2026-08-06. *(Proveniência: PLAN master §11.3/R12/R13/R14, fatos verificados em 2026-08-05; materializada pela frente F0.)*

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.
