# ADR-0021 — Unidade comercial: crédito único, pacotes pré-pagos e o que cada modo de IA cobra

O cliente vê uma moeda só (crédito), comprável em pacotes pelo self-checkout da SAP Store; internamente os contadores seguem separados e cada modo de IA define o que o crédito cobre.

## Contexto

O produto cobra por consumo — análises, volume e IA ([POSICIONAMENTO_MERCADO.md](../../business/POSICIONAMENTO_MERCADO.md), item 5). A questão em aberto é **em que unidade** isso é cobrado e **como o cliente compra mais**, porque a resposta condiciona modelo de dados (saldo, contadores, teto), UI (saldo e projeção) e a listagem na Store.

Três restrições existem antes desta decisão e não estão em discussão aqui. O [ADR-0011](ADR-0011-consumo-de-ia-via-orchestration.md) decidiu que o AI Core na conta da MAV é o padrão — atendendo cliente **sem nenhum entitlement de IA** — com BYO AI Core como exceção contratada, `AiConsumptionCounters` **separado** do consumo de plataforma, e teto/alerta/degradação por assinatura. O [ADR-0009](ADR-0009-artefato-dual-e-retencao-por-tier.md) estabeleceu retenção por tier. E o canal impõe a forma: a SAP Store suporta, para solução de parceiro, planos *flat rate* com unidades incluídas, *tiered* por unidade e **medido por uso** (o parceiro reporta consumo e o marketplace soma e fatura).

Duas outras restrições fecham o quadro. Primeira: **créditos BTP do cliente (CPEA/BTPEA) pagam serviços do catálogo SAP, não IP de parceiro** — a elegibilidade de solução de parceiro a esse drawdown é hipótese sem evidência, e permanece sem confirmação escrita do fornecedor da plataforma. Segunda: com token de IA no COGS, **tenant sem teto é prejuízo sem limite**, não risco teórico — o AI Core consome créditos BTP da conta da MAV.

Há ainda um precedente direto da própria SAP: as **AI Units** são moeda virtual pré-paga, medida por ação, comprada antecipadamente e com overage cobrado à parte. O desenho abaixo copia essa mecânica.

## Decisão

Adotamos o **crédito** como unidade comercial única exposta ao cliente, comprável por self-checkout, com o consumo de IA definido por modo.

1. **Uma moeda para o cliente, dois contadores por dentro.** O cliente vê "crédito"; a conversão de consumo em crédito usa uma **tabela de pesos por operação, versionada e auditável** (varredura, evento normalizado, extração, chamada de IA). Internamente os contadores permanecem separados como exige o ADR-0011 §4 — a moeda única é camada comercial, não fusão dos contadores — e essa separação é **exposta ao cliente no acompanhamento**: o crédito comprado/faturado é um só, mas o extrato exibe o consumo **decomposto em plataforma × IA** — moeda única na compra e na fatura, visibilidade dupla no uso. O consumo de **plataforma debita crédito em todos os modos de IA** (é o que "só plataforma" significa nos modos BYO e Sem IA): a capacidade é elástica por construção — cadência × fontes × regras — e nenhum plano vende plataforma ilimitada. **O crédito é o limitador de capacidade**: não há gate artificial de "X regras" ou "N jobs"; uso maior consome mais crédito, e o teto (Decisão 5) fecha o laço — faturamento atrelado ao consumo por construção.
2. **Três camadas de compra, todas no self-checkout da Store:** (a) **tier gratuito** com cota, que é o funil; (b) **assinatura base com créditos incluídos** (plano *flat rate tiered com unidades incluídas*); (c) **pacotes de crédito pré-pagos avulsos**, recompráveis quantas vezes o cliente quiser, cada um um SKU comum da listagem. O modelo **medido** cumpre dois papéis: **rede de segurança para overage** de qualquer plano e, **por opção explícita do cliente, plano pós-pago integral** — condicionado à confirmação escrita, pelo marketplace, da mecânica de reporte de uso e sempre com **teto obrigatório** configurado (default conservador): pós-pago muda o momento do pagamento, nunca a existência do limite. O pré-pago permanece o default da listagem e do material de venda — fatura variável reabre aprovação interna no comprador; quem escolhe pós-pago escolhe carregar esse risco no próprio processo.
3. **Fronteira dos créditos BTP — regra dura.** Nenhum desenho comercial pode pressupor que o cliente paga a assinatura do produto com créditos BTP/CPEA/BTPEA. Enquanto essa elegibilidade não tiver resposta escrita do fornecedor da plataforma, a hipótese é tratada como inexistente. Créditos BTP do cliente só custeiam serviços SAP que ele mesmo contrata — inclusive o AI Core dele no modo BYO.
4. **O que o crédito cobre em cada modo de IA:**

   | Modo | Pré-requisito no cliente | O crédito cobre | Quem fatura a IA |
   |---|---|---|---|
   | **MAV-hosted** (padrão, ADR-0011) | nenhum | plataforma **+ IA** | MAV, dentro do crédito |
   | **BYO AI Core** (exceção contratada) | AI Core Extended próprio | **só** plataforma | SAP, direto ao cliente (créditos BTP / AI Units dele) |
   | **Sem IA** (determinístico) | nenhum | **só** plataforma | não se aplica |

   O modo **Sem IA** é a opção para quem não tem nem quer AI Units e mesmo assim precisa da ferramenta: desliga Analyze e Copilot e mantém íntegro o ciclo Connect → Normalize → Classify → notificação → extração, que é determinístico por construção.
5. **Saldo, teto e degradação são responsabilidade do produto, não do canal.** A Store não impõe limite nenhum. Portanto: saldo e **projeção de esgotamento** visíveis na UI; **teto por tenant configurável pelo próprio cliente**; e a ordem de degradação do ADR-0011 §4 vale como está — a IA cai primeiro, depois a cadência de varredura, e **coleta e trilha nunca param**, porque evidência não coletada não volta.
6. **Pacote pré-pago vale 12 meses**, espelhando as AI Units. O tier gratuito e os créditos incluídos na assinatura seguem o ciclo da assinatura.

## Alternativas rejeitadas

### Duas moedas separadas (crédito de plataforma + crédito de IA)

- **Descrição:** expor ao cliente as duas unidades que já existem internamente, cada uma com saldo e recarga próprios.
- **Motivo da rejeição:** dobra as decisões no checkout e multiplica o suporte — exatamente o custo que o modelo low-touch não paga (o suporte é do parceiro, não da SAP). A própria SAP vende AI Unit e absorve a complexidade de GPU/inferência por dentro.

### Assinatura fixa por tier, sem consumo

- **Descrição:** preço fechado por tier, sem contagem de consumo nem crédito.
- **Motivo da rejeição:** com IA no COGS, um tenant pesado consome sem teto e vira prejuízo; e obriga o cliente a **renegociar** para crescer, o que reabre o processo de compra que o motion self-service existe para evitar.

### Medido como único modelo, ou medido sem teto

- **Descrição:** apenas reportar uso e deixar a Store faturar o total do ciclo, sem camada pré-paga — ou oferecer pós-pago sem limite configurado.
- **Motivo da rejeição:** como único modelo, a fatura variável vira o default e dispara re-aprovação interna — risco já mapeado no funil de "não" do comprador. Sem teto, um tenant pesado é prejuízo sem limite (token de IA no COGS) financiado pela MAV. O que se rejeita é elevar o pós-pago a default ou soltá-lo do teto — **não** oferecê-lo: como opção explícita com teto obrigatório ele faz parte da Decisão 2.

### Pagar o produto com créditos BTP do cliente

- **Descrição:** desenhar o pricing assumindo drawdown do commitment SAP do cliente.
- **Motivo da rejeição:** sem nenhuma evidência de elegibilidade de IP de parceiro ao drawdown. Fundar o modelo comercial numa hipótese não confirmada é o tipo de erro que só aparece na primeira venda.

## Consequências

### Positivas

- Preço previsível e crescimento sem renegociação: o cliente compra mais crédito sozinho, pelo mesmo Buy Now, sem falar com ninguém.
- Uma decisão só no checkout — a moeda única esconde a complexidade de custo, que é problema da MAV e não do comprador.
- O modo **Sem IA** remove o último pré-requisito possível e amplia o público para quem tem restrição de custo ou jurisdição.
- Teto configurável converte o limite de "corte imposto pelo fornecedor" em "escolha do cliente", que é o oposto de um ticket de suporte.

### Negativas e custos aceitos

- A tabela de pesos por operação precisa ser **versionada, auditável e explicável na UI** — débito que o cliente não entende vira contestação e churn.
- Dois contadores internos e uma moeda externa criam superfície de reconciliação que precisa de teste próprio.
- Crédito pré-pago é **obrigação de saldo**: exige política explícita de expiração, cancelamento e reembolso, com efeito contábil.
- Três modos de IA significam três caminhos de cobrança a testar, ainda que sem fork de código (o ADR-0011 já aceitou o custo das duas topologias).
- O plano pós-pago opt-in cria **risco de crédito**: a MAV paga o COGS (token de IA, infraestrutura) antes de receber — inadimplência é perda realizada, não só churn; exige política de suspensão por inadimplência e entra no cálculo de capital de giro. E o reporte de uso ao billing da Store é integração própria, com teste de reconciliação consumo medido × faturado.
- Se a elegibilidade ao drawdown for confirmada, parte da camada de compra é redesenhada — custo aceito por não travar a decisão numa resposta que pode nunca vir.

## Status

Aceita — 2026-08-08. *(Ratificada pelo operador com a mecânica pós-pago opt-in com teto obrigatório e o extrato decomposto plataforma × IA; a decisão de preço em si — valores dos tiers e do pacote — não pertence a este ADR e vive em [GTM_PENDENCIAS_E_RISCOS.md](../../business/GTM_PENDENCIAS_E_RISCOS.md) D6.)*

A partir desta data o conteúdo é imutável (regras no [README.md](README.md) deste diretório): mudança de rumo exige ADR novo que substitua este.

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.

## Observações

- **2026-08-24** — Normalização editorial (AGENTS.md 12c), autorizada pelo operador na mesma rodada das ADRs pré-norma: as cinco âncoras a perguntas numeradas de um documento de negócio foram substituídas pela **condição que elas representam** (ausência de confirmação escrita do fornecedor da plataforma sobre a elegibilidade ao drawdown e sobre a mecânica de reporte de uso) — a decisão passa a se ler sem depender de numeração externa. **Nenhuma definição funcional mudou**: as seis regras da Decisão, as alternativas e as consequências permanecem as mesmas.
