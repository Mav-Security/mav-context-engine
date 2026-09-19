---
name: close-dt
description: Fecha uma dívida técnica do MAV Context Engine com prova do DoD de três portas, atualização ordenada dos registries e arquivamento quando cabível. Use para encerrar DT identificada, incluindo fechamento parcial com resíduo explícito.
---

# Fechar DT no MAV Context Engine

Aplica ao Codex o fluxo de fechamento com prova antes da alteração dos registries e com rastreabilidade na dívida resolvida.

1. Leia [AGENTS.md](../../../AGENTS.md), incluindo a adaptação de ferramentas do Codex, e siga [ONBOARDING.md](../../../docs/ONBOARDING.md) conforme a tarefa.
2. Leia inteiro e execute o [fluxo close-dt](../../../.claude/skills/close-dt/SKILL.md). Use [DT_GUIDE.md](../../../docs/process/DT_GUIDE.md) como autoridade normativa, especialmente §§4, 6.5, 7 e 8.
3. Execute as cinco fases na ordem do fluxo, com evidência atual de checklist, suíte e runtime. Fechamento parcial segue o §4.3; ambiente indisponível segue o §6.5 antes de qualquer declaração de fechamento.
4. Aplique [PROMPT_GUIDE.md §7](../../../docs/process/PROMPT_GUIDE.md) e [PLAN_GUIDE.md §7](../../../docs/process/PLAN_GUIDE.md) quando o fechamento concluir uma entrega. Revisão adversarial necessária usa [$revisor-adversarial](../revisor-adversarial/SKILL.md).
