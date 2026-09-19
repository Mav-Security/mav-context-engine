---
name: new-plan
description: Cria um PLAN de implementação ou revisão no MAV Context Engine usando os templates e o PLAN_GUIDE do projeto. Use para planejar mudanças não triviais ou revisões periódicas; mudanças triviais não exigem PLAN.
---

# Criar PLAN no MAV Context Engine

Aplica ao Codex o fluxo compartilhado de criação de PLAN, preservando os templates, a análise prévia e a revisão humana do projeto.

1. Leia [AGENTS.md](../../../AGENTS.md), incluindo a adaptação de ferramentas do Codex, e siga [ONBOARDING.md](../../../docs/ONBOARDING.md) conforme a tarefa.
2. Leia inteiro e execute o [fluxo new-plan](../../../.claude/skills/new-plan/SKILL.md). Use [PLAN_GUIDE.md](../../../docs/process/PLAN_GUIDE.md) como autoridade normativa e [work/README.md](../../../docs/work/README.md) para nomenclatura e localização.
3. Copie o [TEMPLATE_PLAN.md](../../../docs/process/templates/TEMPLATE_PLAN.md). Para revisão periódica, use [REVIEW_GUIDE.md](../../../docs/process/REVIEW_GUIDE.md) e [TEMPLATE_PLAN_REVISAO.md](../../../docs/process/templates/TEMPLATE_PLAN_REVISAO.md).
4. Entregue o PLAN preenchido e validado para revisão; registre a aprovação quando ela tiver sido dada pelo humano. A derivação do PROMPT usa [$new-prompt](../new-prompt/SKILL.md).
