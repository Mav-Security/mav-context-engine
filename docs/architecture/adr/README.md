# ADRs — Registro de Decisões de Arquitetura

Regras do registro de decisões: numeração sequencial, formato fixo, imutabilidade após aceite e substituição por ADR novo.

## 1. O que é um ADR

Um ADR (Architecture Decision Record) é um documento curto que registra UMA decisão de arquitetura: o contexto que a motivou, a decisão em si, as alternativas rejeitadas (com motivo) e as consequências — inclusive os custos aceitos. O conjunto de ADRs é a memória de longo prazo do projeto: responde "por que fizemos assim?" sem depender de quem estava presente.

## 2. Quando escrever um ADR

Escreva um ADR quando a decisão for **estrutural**: difícil de reverter, afeta mais de um módulo ou repositório, ou define contrato entre partes (banco de dados, topologia de repositórios, framework, modelo de tenancy, contrato de API/erro). Sinal prático: se alguém vai perguntar "por que fizemos assim?" daqui a 6 meses, é ADR.

Regra-mãe da metodologia: **PLAN referencia ADR, nunca contém a decisão estrutural**. Se durante a escrita de um PLAN surgir uma decisão estrutural, escreva o ADR primeiro (status `Proposta`), aceite-o e então referencie-o no PLAN — ver [PLAN_GUIDE.md](../../process/PLAN_GUIDE.md).

## 3. Como criar (numeração sequencial)

1. Copie o esqueleto de [TEMPLATE_ADR.md](TEMPLATE_ADR.md) — ou use a skill `/new-adr`, que copia e numera por você.
2. Nome do arquivo: `ADR-NNNN-<slug-em-kebab-case>.md`, neste diretório.
3. `NNNN` tem 4 dígitos, começa em `0001` e é sempre **o próximo número livre** da sequência. Um número nunca é reutilizado — nem mesmo o de um ADR substituído. O número identifica a decisão para sempre: PLANs, código e docs referenciam "ADR-0003" e essa referência não pode mudar de significado.
4. Adicione a linha correspondente no índice da §5 abaixo.

## 4. Estados e imutabilidade

| Estado | Significado | Pode editar? |
|---|---|---|
| `Proposta` | Em discussão; ainda não vigora. | Sim, livremente. |
| `Aceita` | Decisão vigente no projeto. | **Não** — conteúdo imutável (tolera-se correção de typo que não altera sentido). |
| `Substituída por ADR-NNNN` | Deixou de vigorar; um ADR mais novo a substitui. | Só a atualização descrita abaixo. |

**Imutabilidade:** ADR aceito não se edita. Mudou de ideia? Escreva um ADR **novo** com a decisão nova e, no ADR antigo, faça a ÚNICA alteração permitida: trocar a seção Status para `Substituída por ADR-NNNN` com link para o sucessor. O conteúdo antigo permanece intacto como registro histórico. ADR nunca é apagado.

## 5. Índice dos ADRs deste repositório

| Nº | Título | Status |
|---|---|---|
| [0001](ADR-0001-metodologia-plan-prompt-dt.md) | Metodologia PLAN/PROMPT/DT | Aceita |
| [0002](ADR-0002-apps-ui5-em-shell-separado.md) | Apps UI5 em shell separado | Aceita |
| [0003](ADR-0003-postgresql-como-banco.md) | PostgreSQL como banco de dados | Substituída por ADR-0014 |
| [0006](ADR-0006-canal-de-notificacao.md) | Canal de notificação: e-mail central do provider como default | Aceita |
| [0007](ADR-0007-operacao-provider-sem-servico-interno.md) | Operação do provider sem serviço interno | Aceita |
| [0008](ADR-0008-isolamento-object-store-por-prefixo.md) | Isolamento no Object Store por prefixo de tenant | Aceita |
| [0009](ADR-0009-artefato-dual-e-retencao-por-tier.md) | Extração com artefato dual e retenção por tier | Aceita |
| [0010](ADR-0010-fronteira-de-acao-da-ia.md) | Fronteira de ação da IA (Plano A/B) e governança agêntica | Aceita |
| [0011](ADR-0011-consumo-de-ia-via-orchestration.md) | Consumo de IA via Orchestration, hospedagem MAV e RG por tenant | Aceita |
| [0012](ADR-0012-grounding-gerenciado-vs-corpus.md) | Grounding gerenciado × corpus de extração | Aceita |
| [0013](ADR-0013-ui-hibrida-work-zone.md) | UI híbrida com Work Zone como entrada principal | Aceita |
| [0014](ADR-0014-hana-cloud-e-cds-mtxs.md) | SAP HANA Cloud + cds-mtxs (um HDI container por tenant) | Aceita |
| [0015](ADR-0015-modelo-de-dados-limpo.md) | Modelo de dados limpo (Rules/RuleVersions; sem OrgUnits/matrizes) | Aceita |
| [0016](ADR-0016-job-orchestration-unica.md) | Job Orchestration única (política fora da fila) | Aceita |
| [0017](ADR-0017-porta-de-eventos-event-mesh.md) | Porta de eventos push via SAP Event Mesh | Aceita |
| [0018](ADR-0018-auditoria-via-cap-audit-logging.md) | Auditoria e dados pessoais via @cap-js/audit-logging | Aceita |
| [0019](ADR-0019-fontes-via-btp-destinations.md) | Cadastro de sistema-fonte exclusivamente via BTP Destinations (`MAV.*`) | Aceita |
| [0020](ADR-0020-validacao-em-duas-camadas-sem-qas.md) | Validação em duas camadas: sqlite local + DEV com HANA como gate definitivo (sem QAS) | Aceita |
| [0021](ADR-0021-unidade-comercial-credito-unico.md) | Unidade comercial: crédito único, pacotes pré-pagos e o que cada modo de IA cobra | Aceita |
| [0022](ADR-0022-content-packs-built-in-sync-e-copia.md) | Content packs built-in permanentes: imutáveis no tenant, sync automático e customização por cópia | Aceita |
| [0023](ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) | Destinations de sistema-fonte na subaccount do TENANT, resolução tenant-aware (substitui ADR-0019) | Aceita |

> **Numeração 0004/0005:** reservada ao baseline de porte abandonado (Revisões 0–4 do PLAN master); as decisões nunca viraram arquivo neste repositório e estão registradas como histórico no texto do [ADR-0014](ADR-0014-hana-cloud-e-cds-mtxs.md). Números não são reutilizados (regra da §3).

> Ao criar um ADR, adicione a linha aqui (a skill `/new-adr` já faz isso). O [docs/INDEX.md](../../INDEX.md) geral é gerado por script e também lista os ADRs.

## 6. Checklist de qualidade de um ADR

- [ ] Título no formato `# ADR-NNNN — <decisão em poucas palavras>` e resumo de 1 frase na linha seguinte.
- [ ] Seções na ordem fixa: Contexto → Decisão → Alternativas rejeitadas → Consequências → Status.
- [ ] Ao menos 2 alternativas rejeitadas, cada uma com motivo objetivo.
- [ ] Consequências negativas/custos aceitos explícitos — decisão sem custo declarado é decisão mal analisada.
- [ ] Status e data preenchidos.
- [ ] Linha adicionada ao índice da §5.
- [ ] PLANs relacionados referenciam o ADR em vez de repetir a decisão.
- [ ] O documento pode ser lido isoladamente por uma IA.

## Anti-padrões (não faça)

- Editar ADR aceito para "mantê-lo atualizado" — crie um ADR novo e marque o antigo como substituído.
- Decisão estrutural enterrada dentro de um PLAN, sem ADR.
- ADR sem alternativas rejeitadas — vira descrição, não decisão.
- ADR guarda-chuva com várias decisões independentes — um ADR por decisão.
- Reutilizar ou renumerar um número de ADR.
- Apagar ADR substituído do repositório.

## Fontes normativas

- [TEMPLATE_ADR.md](TEMPLATE_ADR.md) — esqueleto copiável
- [PLAN_GUIDE.md](../../process/PLAN_GUIDE.md) — quando um PLAN exige ADR
- [OVERVIEW.md](../OVERVIEW.md) — visão geral que referencia os ADRs
