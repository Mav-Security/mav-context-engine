---
name: new-ai-capability
description: Registra uma capacidade de IA nova no MAV Context Engine — a ficha em docs/ai/ junto com o PLAN e, na ETAPA de avaliação do PROMPT, as duas suítes de avaliação e o arquivo de casos. Use quando um PLAN cria capacidade de IA; operação nova de capacidade existente é linha nova na ficha dela.
---

# Registrar capacidade de IA no MAV Context Engine

Aplica ao Codex o fluxo compartilhado de registro de capacidade de IA, preservando o esqueleto da ficha, a guarda e o harness de avaliação do projeto.

1. Leia [AGENTS.md](../../../AGENTS.md), incluindo a adaptação de ferramentas do Codex, e siga [ONBOARDING.md](../../../docs/ONBOARDING.md) conforme a tarefa.
2. Leia inteiro e execute o [fluxo new-ai-capability](../../../.claude/skills/new-ai-capability/SKILL.md). Use [ai-capabilities.md](../../../docs/standards/ai-capabilities.md) como autoridade normativa e o [contrato das fichas](../../../docs/ai/README.md) para estados e para o que a guarda confere.
3. Copie o [TEMPLATE_FICHA_IA.md](../../../docs/process/templates/TEMPLATE_FICHA_IA.md); as suítes nascem dos esqueletos de `test/evals/support/`, nunca redigitadas.
4. Valide com `npm run gen:ai`, `npm run gen:index` e `npm run lint:docs`. Em PowerShell com bloqueio de `npm.ps1`, use `npm.cmd` com os mesmos argumentos, conforme AGENTS.md.
