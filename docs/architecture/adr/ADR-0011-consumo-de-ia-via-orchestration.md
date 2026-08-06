# ADR-0011 — Consumo de IA via Orchestration, hospedagem MAV e resource group por tenant

Toda inferência passa pelo Orchestration do SAP AI Core (conta MAV, plano Extended); BYO AI Core é exceção contratada; resource group por tenant com marco de cota.

## Contexto

A camada de IA precisa de: acesso a LLMs com data masking, grounding e content filtering; isolamento de consumo por tenant; onboarding sem pré-requisito no cliente; e aderência à arquitetura de referência SAP (P13). Fatos verificados (2026-08): o Generative AI Hub exige o plano **Extended** do AI Core; o Orchestration entrega templating/masking/grounding/filtering/fallback como serviço gerenciado, mas o fallback é sequencial e **não dispara** em bloqueio de content filter; resource groups têm teto de **50 por tenant do AI Core** (aumento via ticket) e não são criados pelo cockpit do BTP.

## Decisão

1. **Todo consumo de LLM passa pelo Orchestration** — nunca endpoint direto de modelo; política de modelo **por operação** configurada no Orchestration, não em código.
2. **Hospedagem: AI Core na conta da MAV é o padrão do produto** (plano **Extended**), atendendo qualquer cliente sem entitlement, configuração ou decisão prévia — onboarding sem pré-requisito de IA é característica de produto. **BYO AI Core na conta do cliente é exceção contratada** (jurisdição de processamento), com o mesmo código: a diferença fica em destination e resource group, nunca em fork.
3. **Resource group por tenant**, criado por AI API no onSubscribe e tratado no onUnsubscribe; marco operacional: pedido de aumento de cota disparado no tenant nº 35 (teto 50); fallback de agrupamento por tier só se a SAP negar cota.
4. **Token medido por tenant desde a primeira entrega** em contador próprio (`AiConsumptionCounters` — separado do consumo de plataforma), com teto por assinatura, alerta e degradação previsível: grupo de geração cai para cache; grupo interativo fica indisponível com mensagem própria; a aplicação nunca falha por inteiro.
5. **Content-filter hit é tratado no app** (mensagem própria + registro no Trace Store) — nunca presumir fallback de modelo para esse caso.
6. Cache de explicação por `finding + prompt_version`, invalidado quando a evidência muda; geração sob demanda, nunca no pipeline determinístico de detecção.

## Alternativas rejeitadas

### Endpoint direto de modelo (sem Orchestration)

- **Descrição:** chamar deployments de modelo diretamente.
- **Motivo da rejeição:** perderia masking/grounding/filtering gerenciados e a troca de modelo por configuração; contraria a arquitetura de referência SAP que o produto declara seguir.

### BYO AI Core como padrão (cliente traz a IA)

- **Descrição:** cada cliente provisiona AI Core Extended próprio.
- **Motivo da rejeição:** pré-requisito caro e técnico no onboarding — mata o self-service; vira exceção para jurisdição, não regra.

### Isolamento lógico num único resource group

- **Descrição:** um RG para todos os tenants, separação só aplicativa.
- **Motivo da rejeição:** perde o isolamento de consumo/artefatos que o RG dá por construção; o teto de 50 é administrável por cota e o operador decidiu manter RG/tenant (Q1 da Revisão 4).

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
