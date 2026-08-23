# ADR-0012 — Grounding gerenciado × acervo de extração

Vector store é o grounding gerenciado do Orchestration (só conhecimento estável); o acervo NDJSON de extração treina ML supervisionado; evento e evidência nunca são vetorizados.

## Contexto

A camada de IA precisa de dois tipos de dado com governanças opostas: **conhecimento estável citável** (biblioteca regulatória brasileira — BACEN, CVM, SUSEP, LGPD, NBC TA —, catálogo de regras com racional e falso positivo conhecido, runbooks, documentação) para fundamentar explicações e narrativas; e **dados do tenant em volume** (eventos brutos) para treino supervisionado de sugestões. O primeiro é acervo do produto, curado e citável; o segundo é dado do cliente, volátil e sensível — misturá-los num mesmo índice funde duas governanças de retenção incompatíveis.

O grounding do Orchestration é capacidade gerenciada do AI Core — vector store interno sobre o HANA Vector Engine, com ingestão direta de chunks pela Vector API, sem depender de repositório de terceiros. Construir indexação vetorial própria seria, portanto, duplicar por fora o que o caminho oficial oferece por dentro.

## Decisão

1. **Vector store = grounding gerenciado do Orchestration**, dentro do AI Core — **nunca** um vector store próprio no banco do produto. Motivo: aderência à arquitetura de referência SAP, não capacidade técnica.
2. **Vetorizar apenas conhecimento estável**: biblioteca regulatória, catálogo de regras com racional, runbooks, documentação de referência — via Vector API (chunks diretos).
3. **Nunca vetorizar**: eventos brutos das fontes, achados abertos, conteúdo de evidência do Object Store.
4. **O acervo NDJSON da extração (ADR-0009) é o insumo de ML supervisionado** — treino batch por tenant, rotulado pelo que a classificação decidiu; coexiste com o grounding, propósitos distintos (citação × treino).
5. **Consulta em linguagem natural** sobre os dados do produto: geração de **consulta estruturada** com whitelist de entidades e campos, limite de linhas, timeout e credencial somente leitura; falha de validação gera **recusa**, nunca correção automática.

## Alternativas rejeitadas

### Vector store próprio no banco do produto

- **Descrição:** manter embeddings no banco transacional (ex.: extensão vetorial).
- **Motivo da rejeição:** duplicaria por fora uma capacidade que a plataforma entrega gerenciada dentro do caminho oficial (Orchestration + HANA Vector Engine); desvio gratuito da referência SAP que o produto declara seguir.

### Vetorizar os eventos do tenant para RAG

- **Descrição:** indexar o log bruto no vector store e responder por recuperação semântica.
- **Motivo da rejeição:** dado sensível e volátil em massa num índice compartilhado de serviço — governança de retenção/LGPD incompatível; e a pergunta operacional típica ("o que aconteceu?") é respondida melhor por consulta estruturada validada sobre o modelo comum.

### Responder consulta NL executando SQL gerado livremente

- **Descrição:** o modelo escreve a query e o produto executa.
- **Motivo da rejeição:** superfície de injeção e de vazamento; sem whitelist/limites, uma resposta plausível pode custar um full scan ou expor campo indevido — recusa validada é o único modo seguro.

## Consequências

### Positivas

- Explicações citáveis (âncoras na biblioteca regulatória) sem infraestrutura própria de embeddings.
- Fronteira nítida de governança: o que é conhecimento do produto × o que é dado do cliente.

### Negativas e custos aceitos

- Perguntas "semânticas" sobre eventos (sem regra que as capture) não têm caminho de RAG — viram sugestão de regra ou consulta estruturada; limitação aceita por design.
- Curadoria da biblioteca regulatória vira responsabilidade editorial contínua do produto.

## Status

Aceita — 2026-08-06. *(Proveniência: PLAN master §11.5/§10, Revisões 3–4 (Q4); materializada pela frente F0.)*

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.
