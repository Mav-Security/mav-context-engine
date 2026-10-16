# Motor de IA embarcado

O que a IA do produto faz por quem opera a conformidade — explicar um achado, conversar sobre um recorte, narrar um período com a norma ao lado —, sob quais limites, e o que ela ainda não faz: hoje ela lê e gera, e não altera nada no produto.

## Status

| Campo | Valor |
|---|---|
| Capacidade | Motor de IA embarcado: explicação de achado, conversa sobre um recorte, narrativa de evidência com citação normativa, ficha técnica da IA |
| Entregue por | IA-F0 ([PLAN_CTX_IA_FUNDACAO](../work/done/PLAN_CTX_IA_FUNDACAO.md)), IA-F1 ([PLAN_CTX_IA_COPILOTO](../work/done/PLAN_CTX_IA_COPILOTO.md)), IA-F1c ([PLAN_CTX_IA_CONVERSA](../work/done/PLAN_CTX_IA_CONVERSA.md)), IA-F2a ([PROMPT_CTX_IA_NARRATIVA_GROUNDING](../work/done/PROMPT_CTX_IA_NARRATIVA_GROUNDING.md)); decisões nas ADRs [0010](../architecture/adr/ADR-0010-fronteira-de-acao-da-ia.md), [0011](../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md), [0012](../architecture/adr/ADR-0012-grounding-gerenciado-vs-corpus.md), [0037](../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md) e [0038](../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) |
| Docs técnicos | [api/07_IA_Copiloto.md](../api/07_IA_Copiloto.md) · [architecture/camada-de-ia.md](../architecture/camada-de-ia.md) · [product/FICHA_TECNICA_IA.md](../product/FICHA_TECNICA_IA.md) · [RUNBOOK_IA_COPILOTO.md](../operations/runbooks/RUNBOOK_IA_COPILOTO.md) · fichas das capacidades: [ai/INVENTARIO.md](../ai/INVENTARIO.md) |
| Status | Parcial — geração entregue; agência dentro do produto é plano (seção final) |

## O que é e para quem

Quem acompanha a conformidade de um ambiente SAP recebe achados aos montes e precisa entender cada um, comparar períodos e escrever o que viu para o auditor. O motor de IA faz esse trabalho de leitura e redação **sobre a evidência do próprio tenant**: explica um achado, responde perguntas sobre um recorte com números calculados pelo produto e narra um período citando a norma pelo texto oficial. Ele roda dentro do produto para qualquer assinante, sem exigir Joule nem licença de IA do cliente; canais de agente de terceiros alcançam o mesmo motor depois ([ADR-0037](../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md); motivação em [POSICIONAMENTO_MERCADO](../business/POSICIONAMENTO_MERCADO.md)).

Usa quem tem o papel de leitura de IA, que os três perfis do produto herdam: o analista que investiga, o administrador que configura e o administrador do tenant. A IA nunca toca os sistemas conectados — o acesso a eles é somente leitura para o produto inteiro ([ADR-0010](../architecture/adr/ADR-0010-fronteira-de-acao-da-ia.md)).

## Conceitos e vocabulário

- **Operação** — tudo o que o modelo pode pedir ou produzir e que o produto aceita sob um contrato fechado. O modelo nunca executa: ele propõe, e o produto decide e executa.
- **Catálogo de operações** — o conjunto das operações, em três **naturezas** com a mesma forma: uma lista fechada do que existe, uma conferência única do que é aceito, um executor que faz e um teste que reprova quando lista e executor divergem ([camada-de-ia.md](../architecture/camada-de-ia.md) §4.2).
  - **Geração** — o modelo escreve texto. *"Explique este achado."*
  - **Consulta** — o modelo propõe **o que** ler; o produto confere, recorta e calcula. *"Quantos achados críticos por sistema na última semana?"*
  - **Ação** — o modelo propõe **mudar** a configuração do produto; o produto exige permissão, simulação e aprovação conforme o risco. *"Desative a regra X."* Ainda não existe (seção final).
- **Recorte** — o pedaço do ambiente sobre o qual a IA fala: um sistema, um conector, uma matriz, ou o tenant inteiro.
- **Conversa** e **turno** — a conversa guarda o recorte escolhido na criação, que não muda depois; cada pergunta com a resposta é um turno, e o produto remonta a evidência a cada turno.
- **Âncora** — referência da resposta a um dado que o produto calculou naquele turno (um agregado, um achado, uma regra). Âncora que não estava na evidência é descartada antes de chegar à tela.
- **Citação** e **acervo regulatório** — o acervo é o conjunto de normas transcritas da fonte oficial que o produto mantém (LGPD, Marco Civil, Circular SUSEP 638, NBC TA 500). A narrativa cita um dispositivo pelo identificador, e a tela mostra o texto do acervo, nunca a paráfrase do modelo.
- **Pseudonimização** — antes de sair do produto, usuários, endereços e outros dados pessoais viram rótulos estáveis dentro do tenant; o modelo nunca vê o valor real.
- **Registro de geração** — cada texto gerado deixa uma linha com o que foi pedido, o modelo, o custo e o resultado; ele também serve de cache.
- **Crédito de IA** — o consumo de tokens vira crédito no extrato do tenant.

## Caminho feliz

**Explicar um achado**

1. O usuário abre um achado e pede a explicação.
2. O produto monta o contexto do achado por código — regra, evento, histórico correlato —, pseudonimiza e calcula uma impressão digital desse contexto.
3. Se a mesma explicação já existe para a mesma evidência e o mesmo idioma, ela volta na hora, sem custo.
4. Senão, o modelo escreve a explicação; o produto a registra e devolve com as âncoras.

**Conversar sobre um recorte**

1. O usuário cria uma conversa escolhendo o recorte e faz a primeira pergunta; o produto dá um título à conversa.
2. O modelo transforma a pergunta num plano de leitura; o produto confere o plano contra o que sabe calcular, limita ao recorte da conversa e ao período máximo, e calcula os números.
3. O modelo responde a partir desses números, sugerindo até três perguntas de continuação; o produto descarta qualquer âncora que não estava na evidência e grava o turno.
4. As perguntas seguintes reaproveitam os últimos turnos como contexto; reenviar o mesmo turno depois de uma falha de rede devolve a resposta já gerada, sem cobrar de novo.
5. A conversa pode ser renomeada, excluída ou **bifurcada**: a nova conversa nasce com um resumo da anterior, que o usuário lê antes de perguntar.

**Narrar um período**

1. O usuário escolhe o recorte, o período e a profundidade — resumo executivo ou texto completo por tema.
2. O produto calcula a evidência do período e consulta o acervo regulatório a partir dos temas encontrados.
3. O modelo redige a narrativa citando âncoras e dispositivos; o produto confere as duas listas, descarta o que não confere e conta os descartes.
4. A narrativa volta com as citações em texto oficial; a mesma narrativa pedida de novo no mesmo dia, com a mesma evidência, volta do cache.

## Estados e transições

**Conversa**

```mermaid
stateDiagram-v2
    [*] --> Ativa: primeira pergunta (recorte fixado)
    Ativa --> Ativa: novo turno · renomear · bifurcar
    Ativa --> [*]: excluir · expurgo pela retenção
```

Bifurcar não muda a conversa de origem: nasce outra conversa, que herda um resumo dela.

Excluir a conversa é irreversível e não deixa trilha; o consumo que ela gerou continua no extrato. Excluir o sistema, conector ou matriz do recorte **não** apaga a conversa: ela continua, mostrando que o recorte foi removido.

**Resposta**

| Estado | O que significa |
|---|---|
| `OK` | Texto gerado e conferido |
| `FILTERED` | O filtro de conteúdo recusou a pergunta ou a resposta; a recusa fica registrada e não é erro |
| truncada | O texto bateu no limite de tamanho e está incompleto; a tela mostra a ressalva |
| do cache | Veio de uma geração anterior idêntica, sem custo |

**Plano de leitura da conversa:** `PLANNED` (o plano do modelo foi aceito), `DEFAULT` (pergunta genérica, vale o retrato padrão do recorte) e `FALLBACK` (plano inválido; a resposta sai com o retrato padrão e a tela não mostra o recorte aplicado).

**Narrativa:** *fundamentada* quando o acervo estava disponível e as citações foram conferidas contra os trechos recuperados; sem fundamentação, ela sai sem citação normativa e diz isso no texto.

## Regras de negócio, limites e defaults

| Regra | Valor | Origem |
|---|---|---|
| Papel exigido | Leitura de IA, herdado pelos três perfis | Produto |
| Quem lê uma conversa | Só quem a criou, qualquer que seja o papel | Produto |
| Quem renomeia ou exclui | O dono, ou um administrador | Produto |
| Teto mensal de tokens de IA | Sem teto por padrão; estourado, só a IA para até a virada do mês, e detecção, coleta e notificação seguem | **Tenant** (administrador do tenant) |
| Crédito | 1 crédito a cada 1.000 tokens | Produto |
| Idioma da resposta | O da sessão do usuário | Produto |
| Turnos anteriores reapresentados ao modelo | 8 | Produto |
| Tamanho máximo da pergunta | 4.000 caracteres | Produto |
| Período máximo de análise | 90 dias | Produto |
| Linhas por consulta do plano | 50 | Produto |
| Exemplos mostrados ao modelo por turno | 10 linhas, 8 atributos cada; os números vêm sempre de agregados, nunca da contagem dos exemplos | Produto |
| Contexto de um achado | 40 atributos do evento e 30 dias de histórico correlato | Produto |
| Título gerado na primeira pergunta | Ligado | Produto |
| Bifurcação | Resumo gerado dos 6 últimos turnos, até 2.000 caracteres | Produto |
| Narrativa | Até 6 seções; até 8 trechos do acervo por narrativa; fundamentação ligada | Produto |
| Retenção de conversas e registros de geração | A mesma dos achados: 180 dias, 365 no plano Standard | Produto (por plano) |
| Desligar uma capacidade | Explicar, conversar e narrar se desligam cada uma sem deploy, por `AI_DISABLED_CAPABILITIES`; a desligada recusa com mensagem própria e as outras seguem. Procedimento no [runbook](../operations/runbooks/RUNBOOK_IA_COPILOTO.md) §3.8 | Operação |

Os valores de produto são parâmetros de ambiente com default declarado; o registro de cada um, com o motivo do default, está na ponte abaixo.

## Onde vive tecnicamente

| Aspecto | Contrato ou detalhe | Onde |
|---|---|---|
| Explicar um achado | action `explainFinding` | [api/07_IA_Copiloto.md](../api/07_IA_Copiloto.md) §2 |
| Conversa, plano, âncoras, idempotência | action `chat`, `prepareBranch`, projeções da conversa | [api/07_IA_Copiloto.md](../api/07_IA_Copiloto.md) §3–§4 |
| Narrativa e citações | action `composeNarrative` | [api/07_IA_Copiloto.md](../api/07_IA_Copiloto.md) §12 |
| Ficha técnica | function `aiFactsheet` e o documento gerado | [api/07_IA_Copiloto.md](../api/07_IA_Copiloto.md) §13 · [product/FICHA_TECNICA_IA.md](../product/FICHA_TECNICA_IA.md) |
| Catálogo de operações e o caminho de uma chamada | registry de política, planner, executor | [architecture/camada-de-ia.md](../architecture/camada-de-ia.md) §2–§4 |
| Parâmetros e defaults | variáveis `AI_*` e `RETENTION_FINDINGS_DAYS` | [runtime/ENVIRONMENT_PARAMS.md](../runtime/ENVIRONMENT_PARAMS.md) |
| Teto mensal do tenant | parâmetro `AI_MONTHLY_TOKEN_CAP` | [api/06_Credito_e_Consumo.md](../api/06_Credito_e_Consumo.md) · [api/05_Autorizacao_e_Onboarding.md](../api/05_Autorizacao_e_Onboarding.md) §7 |
| Acervo regulatório | textos e regra editorial | [content/regulatory-library/README.md](../../content/regulatory-library/README.md) |
| Operação e incidentes | sintoma → diagnóstico → ação | [RUNBOOK_IA_COPILOTO.md](../operations/runbooks/RUNBOOK_IA_COPILOTO.md) |
| Governança de cada capacidade | a ficha — classe de risco, operações, avaliação, snapshot — e as suítes de avaliação | `docs/ai/` · `test/evals/` |
| Tela | app `ctx-copilot` | `ctx-shell:apps/ctx-copilot/` |

## Interação com outras capacidades

- **Regras e matrizes** produzem os achados que a IA explica e sobre os quais ela conversa e narra ([01_Regras_Versoes_Matrizes.md](01_Regras_Versoes_Matrizes.md)); a conversa respeita o recorte por matriz e avisa quando um conector e uma matriz não se combinam.
- **Ingestão e normalização** definem quais campos de um evento existem; só os campos catalogados chegam ao modelo ([03_Ingestao_e_Normalizacao.md](03_Ingestao_e_Normalizacao.md)).
- **Notificação e digest** não usam IA: a detecção e o aviso funcionam com a IA desligada ou sem teto ([04_Notificacao_e_Digest.md](04_Notificacao_e_Digest.md)).
- **Crédito e consumo**: cada geração entra no extrato do tenant como crédito de IA ([api/06_Credito_e_Consumo.md](../api/06_Credito_e_Consumo.md)).

## Dívida técnica e planos

### Dívida técnica atual

- As dívidas do módulo são um recorte por grep, uma linha por DT: `grep -n "IA /" docs/debt/DIVIDAS_PENDENTES.md docs/debt/DIVIDAS_REPRESADAS.md`; o detalhe de cada uma está na [CONSOLIDADA](../debt/DIVIDA_TECNICA_CONSOLIDADA.md).
- Cinco esperam decisão, e nenhuma deve começar antes dela: a nota de incompatibilidade entre conector e matriz olhar regra a regra (`DT-COPILOT-AFINIDADE-POR-REGRA-1`); o aviso prometido para a conversa bifurcada cuja origem foi excluída (`DT-CTX-COPILOT-BIFURCADA-SEM-AVISO-01`); a porta de auditoria de conversas alheias (`DT-CTX-IA-PORTA-DE-AUDITORIA-01`); ligar ou não a pseudonimização gerenciada do provedor além da do produto (`DT-CTX-IA-MASKING-GERENCIADO-01`); e o limiar e o padrão do alerta antes do teto mensal de tokens, que vai por e-mail aos admin recipients do tenant (`DT-CTX-IA-ALERTA-ANTES-DO-TETO-01`).

### Limitações conhecidas

- A resposta chega inteira, sem texto parcial durante a geração.
- Um turno de conversa custa duas gerações (plano e resposta), e o primeiro, também o título — é o preço de o modelo nunca escrever consulta.
- Não há busca semântica sobre eventos: pergunta que nenhuma regra captura vira sugestão de regra ou consulta estruturada ([ADR-0012](../architecture/adr/ADR-0012-grounding-gerenciado-vs-corpus.md)).
- Quando a pergunta cita um dado pessoal cru, a resposta mostra o rótulo pseudonimizado, não o valor.
- Limitações por decisão e da plataforma, com o motivo de cada uma: [camada-de-ia.md](../architecture/camada-de-ia.md) §6.

### Planos futuros

- **Hoje a IA não cria, não ativa, não altera e não exclui nada no produto.** A agência — rascunhar e simular regra, ativar, desativar, suprimir, operar jobs do produto — é a natureza *ação* do catálogo, com permissões próprias, simulação e aprovação por classe de risco ([camada-de-ia.md](../architecture/camada-de-ia.md) §4.2).
- A ordem do trilho — relatório formatado a partir da narrativa, consulta e simulação, governança, agência, canais de agente — está no [ROTEIRO_IMPLEMENTACAO.md](../ROTEIRO_IMPLEMENTACAO.md) §5.

### Fora do escopo deste documento

- Contrato de cada operação, campos e erros: [api/07_IA_Copiloto.md](../api/07_IA_Copiloto.md).
- Como a camada é construída e o que foi medido contra a plataforma: [architecture/camada-de-ia.md](../architecture/camada-de-ia.md).
- Diagnóstico e procedimento de incidente: [RUNBOOK_IA_COPILOTO.md](../operations/runbooks/RUNBOOK_IA_COPILOTO.md).
- Ativação do ambiente de IA: [GUIDE_ATIVACAO_AI_CORE.md](../operations/GUIDE_ATIVACAO_AI_CORE.md).
