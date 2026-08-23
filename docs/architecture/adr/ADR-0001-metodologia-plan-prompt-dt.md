# ADR-0001 — Metodologia PLAN/PROMPT/DT

Todo trabalho de mudança segue o ciclo PLAN (decisão) → PROMPT (execução) → registro de dívida técnica, com DoD de três portas e git fora do processo.

## Contexto

Os produtos da MAV são desenvolvidos em SAP CAP/BTP com participação intensa de agentes de IA. Nesse cenário, a documentação de processo não é burocracia: é o contrato executável que humanos e agentes seguem para produzir mudanças previsíveis e auditáveis. Um agente não herda contexto tácito nem intenção não escrita — ele executa o que está registrado; o que não está no repositório não existe para quem executa a mudança seguinte.

Guiar o trabalho por pares de documentos — um com a decisão, outro com a execução — somados a um registro de dívida técnica é prática de valor conhecido, mas que degenera por um conjunto de anti-padrões previsíveis. São eles as forças que esta decisão existe para neutralizar:

- **Norma viva guardada em pasta de arquivo morto** — a localização passa a mensagem oposta à do conteúdo, e quem lê conclui que a regra caducou.
- **Formato descrito apenas em prosa, sem template copiável** — cada autor reinventa a estrutura, e a divergência entra pelo primeiro documento escrito.
- **Variantes paralelas da mesma norma** (uma por camada, por exemplo backend e frontend) — normas paralelas divergem por construção: a correção aplicada em uma só delas vira contradição normativa.
- **Decisão estrutural enterrada dentro de documento de execução** — o porquê fica irrecuperável para quem só encontra a forma, e a decisão acaba refeita do zero, muitas vezes ao contrário.
- **Índice de documentação mantido à mão** — defasa em relação ao que existe, e índice que mente é pior do que ausência de índice.
- **Conhecimento de execução retido em memória local de agente** (armadilha de plataforma, contrato de biblioteca) — não sobrevive à troca de agente nem de pessoa, e o mesmo tropeço é pago outra vez.

Fundar um projeto já com a metodologia consolidada custa uma fração do que custa corrigi-la depois, quando cada anti-padrão acima já tem documentos e hábitos apoiados nele.

## Decisão

Adotamos a metodologia PLAN/PROMPT/DT como processo único e obrigatório de todo projeto instanciado deste template, com as seguintes regras-mãe:

1. **PLAN = decisão, PROMPT = execução.** O PLAN registra o quê e por quê (premissas fechadas, decisões com alternativas rejeitadas, testes planejados, cadeia de observação); o PROMPT registra o como (etapas com validação estática e de runtime). O par usa sufixo idêntico (`PLAN_<DOMINIO>_<SLUG>.md` ↔ `PROMPT_<DOMINIO>_<SLUG>.md`), vive em `docs/work/` e é arquivado em `docs/work/done/` ao concluir. Findings da execução voltam ao PLAN como nota de fecho. Normas completas: [PLAN_GUIDE.md](../../process/PLAN_GUIDE.md) e [PROMPT_GUIDE.md](../../process/PROMPT_GUIDE.md).
2. **Definition of Done com três portas:** checklist verde + suíte de testes verde + validação em runtime com output esperado observado. Sem a porta de runtime, abre-se dívida `DT-VALIDATION-RUNTIME-PENDING-<NN>` e o par não é arquivado.
3. **Ciclo de dívida técnica com "remover, não tachar":** dívida nasce nos registries de pendências e consolidado; quando 100% resolvida, ganha entrada no registro de resolvidas e é REMOVIDA dos demais. Normas completas: [DT_GUIDE.md](../../process/DT_GUIDE.md) e [docs/debt/README.md](../../debt/README.md).
4. **Operações git (commit/branch/PR) nunca são etapa de PLAN ou PROMPT.** Todo PLAN/PROMPT termina em código + testes + documentação; git é ato do desenvolvedor humano.
5. **Decisão estrutural vira ADR** — PLANs referenciam ADRs em vez de contê-las (regras em [README.md](README.md)).
6. **Metodologia única backend+frontend**, com guias em `docs/process/` e `docs/standards/` (nunca em `archive/`), template copiável ao lado de todo formato normatizado, índice de docs GERADO por script com lint de links no CI, e conhecimento de execução versionado em [pitfalls.md](../../standards/pitfalls.md) — nunca em memória local de agente.

A evolução da metodologia é registrada em [CHANGELOG.md](../../process/CHANGELOG.md) e versionada em `TEMPLATE_VERSION`.

## Alternativas rejeitadas

### Desenvolvimento ad-hoc guiado por issues e conversas

- **Descrição:** Trabalhar a partir de issues, chat e conhecimento tácito, sem documentos formais de decisão e execução.
- **Motivo da rejeição:** Sem contrato escrito, a premissa entra na execução sem validação, a correção é declarada pronta sem verificação em runtime e a decisão morre junto com a conversa que a produziu — restam efeitos sem causa registrada. Com agentes de IA executando mudanças, a ausência de contrato escrito multiplica o retrabalho: cada execução recomeça do zero de contexto.

### Ferramenta externa de gestão (Jira/Confluence/wiki)

- **Descrição:** Registrar decisões, execução e dívidas em ferramenta fora do repositório.
- **Motivo da rejeição:** O conteúdo sai do versionamento junto ao código, fica invisível para agentes que operam no repositório e não pode ser reforçado por lint/CI. Docs-as-code mantém processo e código no mesmo ciclo de revisão.

### Manter uma variante da metodologia por camada

- **Descrição:** Preservar o guia de backend e o guia de frontend como documentos normativos independentes.
- **Motivo da rejeição:** Duas normas sobre o mesmo processo divergem por construção — a correção aplicada em uma só delas vira contradição normativa (ex.: tachar vs remover dívida resolvida) — e a manutenção é paga em dobro. Um guia único com seções condicionais por camada elimina a raiz do problema.

### Metodologia "leve" sem porta de runtime no DoD

- **Descrição:** Aceitar checklist + suíte verde como definição de pronto.
- **Motivo da rejeição:** Checklist e suíte verde provam que o código existe e que os testes escritos passam; não provam que o mecanismo novo está ligado ao caminho real de execução — guarda inerte e defeito real convivem com suíte inteira verde. A porta de runtime (comando concreto + output esperado observado) é a única que detecta isso.

## Consequências

### Positivas

- Rastreabilidade completa decisão → execução → dívida → resolução, legível por humanos e agentes de IA.
- Invariantes do processo reforçadas por scripts e CI (índice gerado, lint de links), não por disciplina voluntária.
- Onboarding rápido: um novo desenvolvedor ou agente lê os guias e opera no padrão do time desde a primeira mudança.
- Conhecimento de execução (armadilhas, contratos de lib) acumula no repositório e sobrevive à troca de pessoas e de agentes.

### Negativas e custos aceitos

- Overhead de escrita mesmo em mudanças pequenas — mitigado por templates copiáveis e skills que os instanciam.
- A metodologia degrada se os registries não forem sincronizados ao fim de cada execução; a última etapa de todo PROMPT existe para isso e precisa ser cumprida.
- Guias exigem manutenção quando o processo evolui; toda mudança de processo passa pelo CHANGELOG e por versão nova do template.

## Status

Aceita — 2026-08-04.

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.
