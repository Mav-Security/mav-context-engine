# MAV Context Engine — Posicionamento de mercado

Posicionamento e dor resolvida: monitoramento inteligente da operação SAP — ler, normalizar, classificar, analisar e copiloto — vendido do jeito SAP.

> **Público deste documento:** negócio, vendas e parceiros. A visão de arquitetura está em [architecture/OVERVIEW.md](../architecture/OVERVIEW.md) e a decisão de engenharia em [work/PLAN_CTX_MASTER.md](../work/PLAN_CTX_MASTER.md).

## O produto em um parágrafo

**MAV Context Engine** — *AI-powered contextualization, classification and analysis for SAP data.*

O MAV Context Engine lê dados de diversas fontes SAP — sistemas BTP e também S/4HANA —, converte as informações para um modelo comum, adiciona contexto e aplica regras de classificação. Recursos de inteligência artificial e machine learning ampliam a análise, e um copiloto permite explorar os dados por conversa — embutido no produto desde o início, e pelo Joule para clientes que o adotam. O cliente escolhe de quanto em quanto tempo quer ser analisado, recebe o resumo do que importa por e-mail ou alerta, e extrai evidência pronta para auditoria quando precisa.

## A dor que resolvemos

Um landscape SAP produz sinais operacionais o dia inteiro — trilhas de auditoria, mudanças de identidade e acesso, eventos de plataforma, erros de integração, alterações críticas de configuração e de dados mestres. Esses sinais existem, mas:

- **Estão espalhados.** Cada serviço tem seu console, seu formato, sua API e sua janela de retenção. Ninguém olha dez consoles por dia.
- **A consulta é manual e reativa.** A equipe descobre a integração que falhou, o acesso indevido ou a mudança sensível **depois** do impacto — ou na auditoria seguinte.
- **Cada fonte fala uma língua.** Comparar um evento do BTP com um registro do S/4HANA exige tratamento artesanal, planilha a planilha.
- **Construir monitoramento próprio é caro.** Extratores, normalização, regras, deduplicação, notificação e retenção — mantidos para sempre, para cada fonte nova.
- **Evidência de auditoria é um projeto à parte.** Quando o auditor pede o período X da fonte Y, começa uma coleta manual que consome dias.

A consequência é sempre a mesma: **a informação existia, mas ninguém foi avisado a tempo — e provar o que aconteceu custa caro.**

## Como o produto resolve — cinco funcionalidades

| Funcionalidade | O que faz | Valor para o cliente |
|---|---|---|
| **Connect** | Leitura das fontes SAP por conectores plugáveis — serviços BTP e S/4HANA — sem agente instalado e sem escrita: acesso somente leitura, no nível da conexão | Uma ferramenta, várias fontes; nada é alterado nos sistemas observados |
| **Normalize** | Conversão para o modelo comum, com enriquecimento de contexto (quem, o quê, onde, quando — no mesmo formato para toda fonte) | Eventos comparáveis entre sistemas; fim do tratamento artesanal por console |
| **Classify** | Categorização por regras simples definidas pelo cliente — e, com IA, regras sugeridas e criadas por conversa, sempre com validação prévia | O cliente descreve o que importa; o motor vigia na cadência escolhida (em minutos, não 1× por dia) |
| **Analyze** | Machine learning e análises sobre o histórico normalizado: resumos periódicos, narrativa de evidência, sugestões de ajuste | Menos ruído, mais sinal; o produto aprende o padrão do próprio cliente |
| **Copilot** | Interação por LLM — copiloto embutido no produto (explicar um achado, perguntar em linguagem natural) — ou pelo **Joule**, para clientes SAP que o utilizam | Resposta em segundos, sem depender de especialista; a IA explica e executa ações **apenas dentro do próprio produto** |

## Para quem — a operação inteira, não um nicho

O mesmo motor atende qualquer área que precise saber "o que aconteceu nos meus sistemas SAP — e me avise quando importar":

| Área | Exemplos de sinal monitorado | Pergunta respondida |
|---|---|---|
| Segurança & conformidade | Trilhas de auditoria do BTP e do S/4HANA, mudanças de identidade e acesso | "Quem fez o quê — e fui avisado a tempo?" |
| Operações de TI / Basis | Eventos de plataforma, falhas silenciosas de integração, jobs que pararam | "Algo quebrou sem ninguém perceber?" |
| Governança de identidade | Alterações de usuários, atribuições e autorizações | "Que acessos mudaram esta semana, e quais são sensíveis?" |
| Negócio em S/4HANA | Alterações críticas de configuração e de dados mestres, atividades sensíveis | "Mudanças que afetam o fechamento, o fiscal ou o compliance foram feitas por quem devia?" |

Segurança e conformidade é o caso de entrada natural (auditoria, LGPD, exigências regulatórias brasileiras) — mas o produto é um **motor de contexto genérico**: fonte nova é um conector plugável, não um produto novo.

## Por que escolher — posicionamento

1. **Feito do jeito SAP, vendido do jeito SAP.** BTP, CAP, SAPUI5, Identity Services, Audit Log Service, IA via SAP AI Core com Orchestration, Joule como extensão — e distribuição pela **SAP Store** como parceiro **PartnerEdge Build**, com certificação SAP no roteiro. Para o cliente, isso significa procurement, segurança e arquitetura aprovados com o mínimo de atrito.
2. **Onboarding em minutos, sem projeto.** Assinou na Store → o ambiente se provisiona sozinho → assistente de 4 passos (fonte, destinatários, periodicidade, primeira regra) → primeiro resumo no e-mail. **Nenhum pré-requisito de IA no cliente**: a IA é hospedada pela MAV (com opção de usar o AI Core do próprio cliente quando a jurisdição exigir).
3. **Confiança estrutural, não prometida.** Cada cliente tem banco isolado com privilégio próprio e área de arquivos separada; a IA **explica e age somente dentro do produto** — nos sistemas observados o acesso é somente leitura por construção, porque quem custodia evidência não pode alterar o que observa. Toda ação de IA e de administrador fica em trilha imutável, espelhada no Audit Log da SAP.
4. **Evidência pronta, não printscreen.** Qualquer período de qualquer fonte vira planilha classificada para o auditor **e** registro bruto íntegro para retenção — sob demanda, com download auditado.
5. **Custo previsível e transparente.** Assinatura com consumo medido por cliente (análises, volume, IA) — sem surpresa de infraestrutura.

## O que o produto NÃO é

- **Não é um SIEM multi-vendor** — é especializado no ecossistema SAP, e por isso entrega em minutos o que ferramentas genéricas exigem meses de integração para fazer.
- **Não remedia nem altera sistemas conectados** — não provisiona, não revoga, não bloqueia. Isso é decisão de design (integridade da evidência), não limitação.
- **Não substitui os serviços da SAP** — consome Audit Log, eventos e APIs oficiais e devolve contexto, classificação e resposta em cima deles.
- **Não exige time de dados** — as regras são simples, o copiloto explica, e o ML trabalha com o que o produto já coletou.

## Onde estamos e para onde vamos

O produto nasce com o ciclo completo de monitoramento (Connect → Normalize → Classify → notificação periódica) mais extração de evidência, e evolui em ondas já desenhadas: copiloto embutido com explicação de achados → consulta em linguagem natural → sugestões por machine learning → autoria assistida de regras → skills e agente no **Joule Studio** → interface MCP para agentes do cliente. Cada onda entra sem reengenharia — os contratos já nascem prontos para ela.

---

*Documento de posicionamento (visão de negócio). Fatos de arquitetura, governança de IA e faseamento: [architecture/OVERVIEW.md](../architecture/OVERVIEW.md) e [work/PLAN_CTX_MASTER.md](../work/PLAN_CTX_MASTER.md). Nomes dos pilares atualizados pelo operador em 2026-08-05: Connect · Normalize · Classify · Analyze · Copilot.*
