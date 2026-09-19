---
name: new-prompt
description: Deriva ou estende um PROMPT de execução a partir de PLAN aprovado no MAV Context Engine, conforme os formatos A e B do PROMPT_GUIDE. Use para redigir instruções de execução; a execução usa run-prompt.
---

# Derivar PROMPT no MAV Context Engine

Transforma as decisões de um PLAN aprovado em etapas executáveis e verificáveis seguindo o fluxo compartilhado do projeto.

1. Leia [AGENTS.md](../../../AGENTS.md), incluindo a adaptação de ferramentas do Codex, e siga [ONBOARDING.md](../../../docs/ONBOARDING.md) conforme a tarefa.
2. Leia inteiro e execute o [fluxo new-prompt](../../../.claude/skills/new-prompt/SKILL.md), incluindo as pré-condições de aprovação, colisão de nomes e extensão de pai parcial.
3. Use [PROMPT_GUIDE.md](../../../docs/process/PROMPT_GUIDE.md) como autoridade normativa e copie o [TEMPLATE_PROMPT.md](../../../docs/process/templates/TEMPLATE_PROMPT.md) para o Formato B; o Formato A segue o §4 do guia.
4. Preserve no documento gerado o protocolo compartilhado e suas diretivas. A tradução de nomes de ferramentas ocorre durante a execução, conforme AGENTS.md; a execução usa [$run-prompt](../run-prompt/SKILL.md).
