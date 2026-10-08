---
name: revisor-adversarial
description: Revisa mudanças críticas ou ondas de fixes no MAV Context Engine buscando defeitos — e, em capacidade de IA, perímetro furado ou avaliação que mede o vazio — e avaliando acoplamento, extensibilidade, crescimento de estado e dívida introduzida com evidência. Use para revisão adversarial solicitada ou prevista pela entrega; produz diagnóstico.
---

# Revisão adversarial no MAV Context Engine

Aplica ao Codex o roteiro de revisão mantido para o Claude, com achados reproduzíveis e veredito por gap declarado fechado.

1. Leia [AGENTS.md](../../../AGENTS.md), incluindo a adaptação de ferramentas do Codex, e siga [ONBOARDING.md](../../../docs/ONBOARDING.md) conforme a tarefa.
2. Leia inteiro o [roteiro revisor-adversarial](../../../.claude/agents/revisor-adversarial.md) e execute todas as frentes sobre o perímetro informado — a de capacidade de IA quando a onda toca prompt, modelo, operação, contexto ou conhecimento —, incluindo a avaliação arquitetural do [REVIEW_GUIDE §3.1](../../../docs/process/REVIEW_GUIDE.md#31-avaliação-arquitetural).
3. Re-meça no código atual as afirmações da entrega e siga os critérios de prova de [PROMPT_GUIDE.md §6.4–6.7](../../../docs/process/PROMPT_GUIDE.md) e [DT_GUIDE.md §7](../../../docs/process/DT_GUIDE.md).
4. Execute a revisão no agente atual quando não houver delegação disponível e autorizada; identifique a revisão no próprio agente no relatório. Havendo revisão independente autorizada, forneça o perímetro e os artefatos ao revisor.
5. Entregue a tabela de achados, os cenários concretos, a evidência e os vereditos no formato exigido pelo roteiro. Preserve o escopo de diagnóstico: não edite arquivo nem aplique mutação na árvore viva durante esta skill. Revisão periódica com perímetro próprio segue [REVIEW_GUIDE.md](../../../docs/process/REVIEW_GUIDE.md).
