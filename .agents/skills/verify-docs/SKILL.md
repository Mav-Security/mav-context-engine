---
name: verify-docs
description: Verifica documentação e testes do MAV Context Engine executando lint:docs e npm test e reportando exit codes, PASS, SKIP e FAIL observados. Use para validar invariantes de documentação e a suíte do repositório.
---

# Verificar docs e testes no MAV Context Engine

Aplica ao Codex a verificação executável compartilhada com resultados reais e reprodução das falhas.

1. Leia [AGENTS.md](../../../AGENTS.md), incluindo a adaptação de ferramentas do Codex, e siga [ONBOARDING.md](../../../docs/ONBOARDING.md) conforme a tarefa.
2. Leia inteiro e execute o [fluxo verify-docs](../../../.claude/skills/verify-docs/SKILL.md). Invoque os scripts npm definidos no projeto; a descrição parcial dos scripts no fluxo não substitui os comandos reais.
3. Em PowerShell com bloqueio de `npm.ps1`, use `npm.cmd run lint:docs`, `npm.cmd test` e, se necessário, `npm.cmd run gen:index`, conforme AGENTS.md.
4. Interprete o exit code de cada suíte e o sumário do runner conforme [testing.md §2–3](../../../docs/standards/testing.md). Reporte a tabela de comandos do fluxo com as contagens e os motivos reais dos SKIPs; o runner pode retornar 0 com suítes SKIP.
5. Essa verificação não substitui a porta de runtime de [PROMPT_GUIDE.md §7](../../../docs/process/PROMPT_GUIDE.md).
