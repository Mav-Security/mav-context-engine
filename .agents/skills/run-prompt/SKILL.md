---
name: run-prompt
description: Executa ou retoma um PROMPT ativo de docs/work no MAV Context Engine, com ETAPAs sequenciais, validações, findings e relatório das três portas. Use quando o usuário pedir para implementar, executar ou rodar um PROMPT existente.
---

# Executar PROMPT no MAV Context Engine

Aplica o protocolo de execução do projeto ao Codex desde a habilitação do par até o relatório final com evidência real.

1. Leia [AGENTS.md](../../../AGENTS.md), incluindo a adaptação de ferramentas do Codex, e siga [ONBOARDING.md](../../../docs/ONBOARDING.md) conforme a tarefa.
2. Leia inteiro o [fluxo run-prompt](../../../.claude/skills/run-prompt/SKILL.md) e o [PROMPT_GUIDE.md §10](../../../docs/process/PROMPT_GUIDE.md), autoridade do protocolo de execução.
3. Habilite o par e leia o PROMPT inteiro antes de editar. Crie a lista de todas as ETAPAs com o recurso de tarefas disponível ou nas linhas de progresso, conforme AGENTS.md e o §10.1.
4. Execute as cinco fases do fluxo compartilhado, adaptando ferramentas e shell. Prossiga após cada validação verde e aplique a lista de paradas do §10.2 quando uma condição ocorrer.
5. Para fechamento de DT, aplique [$close-dt](../close-dt/SKILL.md) e [DT_GUIDE.md](../../../docs/process/DT_GUIDE.md). Para a revisão adversarial prevista na entrega, aplique [$revisor-adversarial](../revisor-adversarial/SKILL.md).
6. Produza o RELATÓRIO FINAL do §10.4, com os resultados observados e o estado real do par.
