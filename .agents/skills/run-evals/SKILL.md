---
name: run-evals
description: Roda as suítes de avaliação de capacidades de IA do MAV Context Engine — com dublê e, havendo credencial de modelo no ambiente, com modelo real — e reporta exit codes, taxa, limiar e casos reprovados observados. Use para avaliar uma capacidade ou todas.
---

# Rodar as avaliações de IA no MAV Context Engine

Aplica ao Codex o fluxo compartilhado de avaliação, com resultados reais e sem mexer na régua.

1. Leia [AGENTS.md](../../../AGENTS.md), incluindo a adaptação de ferramentas do Codex, e siga [ONBOARDING.md](../../../docs/ONBOARDING.md) conforme a tarefa.
2. Leia inteiro e execute o [fluxo run-evals](../../../.claude/skills/run-evals/SKILL.md). Use [ai-capabilities.md](../../../docs/standards/ai-capabilities.md) §7 e [testing.md](../../../docs/standards/testing.md) §2 e §5b como autoridade normativa.
3. Reporte a tabela de comandos do fluxo com os exit codes reais; SKIP da suíte de modelo real é "não avaliada com modelo real", nunca aprovação.
4. Credencial da porta de modelo só em variável de ambiente, conforme [PROMPT_GUIDE.md](../../../docs/process/PROMPT_GUIDE.md) §5.4. Em PowerShell com bloqueio de `npm.ps1`, use `npm.cmd` com os mesmos argumentos.
