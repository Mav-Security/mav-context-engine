# ADR-0039 — Motor agnóstico e adaptadores de eventos por contrato

O motor avalia contratos de eventos; particularidades de origem pertencem a adaptadores declarados e não alteram a lógica de avaliação.

## Contexto

Detecção determinística depende de regras e de fatos. A origem de um fato determina como obtê-lo e interpretar seu formato, enquanto a linguagem da regra determina como comparar, combinar e contar os fatos disponíveis. Confundir essas responsabilidades faz a entrada de uma origem exigir mudanças em componentes que não interpretam seu protocolo.

Uma linguagem independente de origem precisa conciliar expressividade, dados incompletos e contratos verificáveis. A existência de um atributo no vocabulário, sua produção por um adaptador e sua presença em uma ocorrência são propriedades diferentes. A validação da definição e o diagnóstico dos dados precisam preservar essa distinção, inclusive quando a ausência é parte intencional de um predicado.

A extensibilidade também tem um custo de composição: transporte, normalização, descrições de campos e descoberta precisam concordar sobre a mesma extensão. Distribuir essas declarações por módulos centrais cria um custo recorrente e permite registros parciais.

A sintaxe é matéria da [ADR-0033](ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md), a superfície dos dados da [ADR-0034](ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md), a ativação da [ADR-0024](ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) e os regimes de conexão da [ADR-0029](ADR-0029-escopo-multitenant-only-sem-cloud-connector.md).

## Decisão

Adotamos dependências orientadas a contratos entre o motor determinístico, sua aplicação e os adaptadores de eventos.

1. **Núcleo independente de origem.** Compilação, avaliação de predicados, agregação e cálculo de políticas recebem definições, valores e contexto explícito. Suas dependências não alcançam leitores, normalizadores específicos, catálogo de sistemas, rede ou persistência. Necessidades de estado e tempo são atendidas por contratos fornecidos pela aplicação.
2. **Seleção pertence à aplicação.** A composição escolhe eventos e regras elegíveis, fornece o vocabulário declarado e persiste os resultados. Identificadores de origem podem selecionar conjuntos por dados declarativos; não escolhem algoritmos de comparação ou contagem. Autoria e simulação consomem os mesmos contratos sem conter listas particulares de fontes.
3. **Validações têm objetos distintos.** A definição é validada quanto à linguagem e aos atributos declarados. Cada produtor é validado quanto ao contrato dos eventos que emite. A simulação explica os dados encontrados e os predicados avaliados. Ausência de atributo em uma amostra não torna a definição inválida nem autoriza completar informação sem evidência. Particularidades de produtor não entram como condições no compilador.
4. **Extensão coesa e descoberta controlada.** Cada adaptador reúne transporte aplicável, normalização, derivados, descrições dos campos e informações de descoberta. A composição deriva seus registros dessas declarações, com rejeição de identidades duplicadas e contratos contraditórios. Extensões são artefatos versionados da distribuição; eventos, usuários e credenciais não escolhem código a carregar.
5. **Extensão verificável.** Adicionar uma origem que implemente um contrato suportado exige apenas seus artefatos e a atualização automática dos registros derivados. Um ensaio de conformidade deve comprovar essa propriedade sem alterações em módulos consumidores nem em adaptadores existentes. Um protocolo ou capacidade inéditos exige extensão explícita do contrato, sem condicional disfarçada por nome de fonte.

A decisão governa a direção de dependências e a composição das extensões. A equivalência de conteúdo entre produtos segue a ADR-0034; ela não pressupõe que fontes distintas emitam os mesmos fatos.

## Alternativas rejeitadas

### Validador do motor com ramificações por origem

- **Descrição:** escolher campos ou comportamento de avaliação com condições baseadas no identificador do conector.
- **Motivo da rejeição:** o núcleo passa a conhecer o ciclo de evolução de cada produtor; uma extensão de dados altera o componente que deveria apenas interpretar contratos.

### Avaliação irrestrita sem contrato de dados

- **Descrição:** aceitar qualquer campo ou caminho, com a expectativa de que a execução determine se ele existe.
- **Motivo da rejeição:** erros de definição ficam indistinguíveis de dados ausentes; a superfície deixa de cumprir a ADR-0034.

### Registros manuais independentes por consumidor

- **Descrição:** cada módulo mantém sua lista de leitores, campos, verificações ou tipos disponíveis.
- **Motivo da rejeição:** a completude da extensão depende de edição coordenada em múltiplos lugares, sem uma declaração que possa ser verificada isoladamente.

## Consequências

### Positivas

- Casos de detecção podem ser ensaiados com eventos sintéticos sem instalar um sistema de origem.
- Conformidade de produtor e equivalência de regras passam a ter evidências independentes; uma falha pode ser localizada antes da integração completa.

### Negativas e custos aceitos

- O contrato das extensões exige versionamento e testes de compatibilidade para evoluir.
- Um adaptador pode cumprir seu contrato e ainda receber dados insuficientes da origem; a documentação de cobertura e a evidência de amostras continuam necessárias.

## Status

Aceita — 2026-09-16.
