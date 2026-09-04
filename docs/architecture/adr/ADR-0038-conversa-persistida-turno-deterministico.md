# ADR-0038 — Conversa persistida no servidor; turno determinístico como unidade de geração
Diálogo de IA vive no servidor como conversa auditável de escopo declarado; cada turno remonta o contexto por código e trata texto do usuário como dado.

## Contexto

Num copiloto conversacional, a entrada não é uma operação tipada sobre um registro: é texto livre, encadeado em diálogo, sobre um recorte de dados que o usuário escolhe. Modelos de linguagem são sem estado — o "diálogo" só existe se alguém guardar e reapresentar o histórico a cada chamada — e a escolha de QUEM guarda esse histórico define quatro propriedades de uma vez: auditabilidade (a conversa é evidência ou é volátil?), atribuição de custo (a quem pertence cada token?), privacidade (o que sai do perímetro do produto?) e portabilidade (trocar de provedor preserva as conversas?).

Texto livre também introduz o risco de injeção de instruções: o que o usuário digita viaja na mesma chamada que as regras de comportamento do assistente, e um produto multitenant não pode permitir que o dado de um tenant reescreva as regras do sistema. Ao mesmo tempo, a evidência que fundamenta as respostas contém dados pessoais que não podem chegar crus ao provedor — e a pergunta do usuário pode citar exatamente esses dados.

## Decisão

Adotamos a conversa persistida no servidor como unidade de auditoria, e o turno determinístico como unidade de geração. Nesta decisão, "determinístico" qualifica a montagem, a validação e a execução do contexto — dado um plano aplicado e um estado dos dados — e nunca a saída probabilística do modelo nem a proposição inicial do plano:

1. **A conversa vive no servidor.** Cada conversa é um registro do produto com escopo declarado na criação (o recorte de dados sobre o qual ela conversa) e escopo imutável dali em diante; as mensagens pertencem à conversa, em ordem total. O cliente exibe; nunca é o dono do histórico.
2. **O turno remonta tudo por código.** Cada resposta nasce de um contexto montado deterministicamente: evidência derivada do escopo declarado — refinada, quando a pergunta pede, por um plano de análise validado (regra 6) —, janela limitada do histórico e a pergunta do turno. Nenhum estado de diálogo reside no provedor de modelo, e o modelo nunca acessa dados diretamente.
3. **Texto do usuário é entrada não confiável — nunca instrução privilegiada.** A pergunta carrega, legitimamente, uma instrução semântica ("compare as janelas") — e é isso que o assistente deve atender; o que ela jamais pode é virar instrução PRIVILEGIADA: pergunta, histórico e evidência viajam exclusivamente em papéis de dado da chamada, e nunca produzem nem alteram mensagem de sistema, política, ferramenta disponível, autorização ou limite de consulta — a intenção analítica só alcança os dados pelo plano validado da regra 6. Antes de sair do perímetro, pergunta e histórico passam pela mesma pseudonimização determinística aplicada à evidência — o mesmo valor sensível vira o mesmo pseudônimo na pergunta e no grounding, preservando a correlação que faz a resposta ser útil sem expor o dado.
4. **Todo turno deixa trace atribuído à conversa.** A geração de cada turno registra seu contexto resumido, desfecho, custo e duração, ligados à conversa — a auditoria e as métricas agregam por conversa, não por chamada avulsa.
5. **Idioma é parâmetro do sistema.** A língua da resposta vem da sessão do usuário no sistema anfitrião, não de escolha por mensagem: conversa é diálogo na língua de trabalho do usuário, e a auditoria registra em qual.
6. **O modelo propõe a análise; o perímetro decide e executa.** O escopo da conversa é o TETO do que o diálogo enxerga; a pergunta de cada turno pode estreitá-lo, nunca alargá-lo. Quando a pergunta pede um recorte analítico (período, comparação, filtro, agrupamento), o modelo traduz o pedido num plano estruturado e declarativo — nunca em consulta executável; o produto valida o plano contra uma allowlist fechada de dimensões, métricas e operadores, aplica tetos de custo operacional (período, grupos, filtros, linhas — um plano semanticamente válido ainda pode ser operacionalmente proibitivo, e quem sabe disso é o executor, não o modelo), intersecta com o escopo da conversa e executa as consultas deterministicamente. O planner é chamada de modelo como qualquer outra: recebe a pergunta já pseudonimizada, nunca o dado cru. Plano inválido nunca é executado: após uma única nova tentativa controlada de planejamento, o turno degrada para o retrato padrão do escopo **declarando a degradação na própria resposta** — responder a uma pergunta analítica como se o recorte pedido tivesse sido aplicado seria responder a uma pergunta diferente da que foi feita — e o plano aplicado (ou a degradação) fica registrado no trace do turno: a auditoria mostra o que FOI analisado, não o que o modelo quis.
7. **O escopo persistido não concede autorização.** O escopo declarado da conversa é limite lógico e registro de auditoria, nunca um grant: cada turno revalida as autorizações VIGENTES do usuário, e o recorte efetivo é a interseção entre o escopo da conversa e o que o usuário pode ver naquele momento — perda de acesso fecha a evidência nova dali em diante e jamais preserva privilégio histórico; o transcript já gravado permanece legível como registro do que foi respondido enquanto o acesso existia.

**Escopo:** vale para toda superfície conversacional do produto. NÃO vale para operações determinísticas de um turno sobre um registro tipado — essas seguem o regime de cache por hash de contexto do [ADR-0011](ADR-0011-consumo-de-ia-via-orchestration.md) — e nada aqui concede agência: conversa lê e explica; mudar estado continua atrás dos portões próprios.

## Alternativas rejeitadas

- **Histórico no cliente (servidor sem estado de diálogo):** o cliente reenvia a conversa inteira a cada turno. Rejeitada: a trilha de auditoria fica adulterável por construção (o cliente pode reescrever o passado antes de reenviar), o custo perde a atribuição a uma conversa real e o histórico morre com a sessão do navegador.
- **Threads no provedor de modelo (APIs de assistente/thread):** o provedor guarda o diálogo. Rejeitada: dado de tenant residente fora do perímetro do produto, isolamento multitenant não demonstrável ao cliente, e acoplamento a um fornecedor exatamente na camada que o produto quer poder trocar.
- **Idioma como escolha por mensagem dentro do chat:** rejeitada porque idioma não pertence ao domínio da conversa nem ao contrato da operação — é preferência transversal do usuário no sistema anfitrião, que a superfície de chat apenas duplicaria. Cada turno captura o locale vigente da sessão para auditoria; se a preferência da sessão mudar, os turnos seguintes passam naturalmente a responder na língua nova.
- **Modelo gera a consulta executável (NL→SQL/CQN):** rejeitada: superfície de injeção direta sobre o banco, acesso não limitável por allowlist (qualquer junção expressável vira alcançável) e auditoria ilegível — um plano declarativo validado dá a mesma capacidade analítica com fronteira demonstrável.
- **Grounding fixo sem plano de análise (retrato único por escopo):** rejeitada como regime exclusivo: perguntas comparativas e filtradas ("esta semana contra a anterior", "só os críticos") receberiam evidência genérica e a resposta viraria opinião; o retrato fixo permanece apenas como degradação prevista quando o plano é inválido.

## Consequências

**Positivas:**

- Auditoria completa e não adulterável: quem perguntou o quê, sobre qual escopo, o que o assistente respondeu, quanto custou — por conversa.
- Custo atribuível e governável por conversa e por tenant.
- Impacto de injeção de instrução CONTIDO por separação de privilégios, validação declarativa e execução governada: nenhuma arquitetura de prompt torna a injeção impossível; esta impede que ela atravesse a fronteira — para os dados, para a autorização ou para agência.
- Correlação sem exposição: pseudonímia determinística faz pergunta e evidência convergirem no mesmo pseudônimo.
- Portabilidade: trocar o provedor de modelo não perde nenhuma conversa.
- Perguntas analíticas respondem com evidência calculada no perímetro (contagens, comparações, agrupamentos), não com impressão do modelo sobre uma amostra.

**Negativas e custos aceitos:**

- Armazenamento cresce com o diálogo e precisa entrar na política de retenção do produto.
- Cada turno paga geração nova: diálogo não é cacheável (a janela de histórico muda a cada turno) — a economia vem de grounding enxuto, não de cache.
- Latência por turno inclui remontar grounding e histórico antes de chamar o modelo.
- Pseudônimos podem aflorar no texto da resposta quando a pergunta cita o dado cru; o usuário vê um rótulo estável, não o valor — custo aceito em favor da privacidade.
- Um turno analítico paga duas gerações — plano e resposta — em latência e em tokens.
- O plano proposto não é determinístico entre execuções da mesma pergunta, e os dados evoluem entre turnos — reexecutar o mesmo plano amanhã produz números diferentes. A reprodutibilidade da auditoria vem do que fica PERSISTIDO por turno: o plano aplicado, o instante de referência da análise e a impressão digital da evidência resultante (o hash do contexto) — nunca da repetição da execução.

## Status

Aceita — 2026-09-03.
