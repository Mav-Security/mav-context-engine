---
name: new-guide
description: Cria um guia-receita reutilizável no domínio adequado do MAV Context Engine, copiando TEMPLATE_GUIDE e seguindo o contrato editorial da pasta. Use para documentar pontos de extensão; implementação concreta segue PLAN e PROMPT.
---

# Criar guia-receita no MAV Context Engine

Aplica o fluxo compartilhado de guias reutilizáveis ao Codex com o contrato editorial do domínio de destino.

1. Leia [AGENTS.md](../../../AGENTS.md), incluindo a adaptação de ferramentas do Codex, e siga [ONBOARDING.md](../../../docs/ONBOARDING.md) conforme a tarefa.
2. Leia inteiro e execute o [fluxo new-guide](../../../.claude/skills/new-guide/SKILL.md), extraindo pasta e tema do pedido quando forem inequívocos.
3. Leia o contrato editorial da pasta escolhida e copie o esqueleto entre os marcadores do [TEMPLATE_GUIDE.md](../../../docs/process/templates/TEMPLATE_GUIDE.md). O contrato da pasta prevalece sobre o template genérico.
4. Valide o documento e seu checklist conforme o fluxo. Uma implementação concreta que use a receita segue [$new-plan](../new-plan/SKILL.md).
