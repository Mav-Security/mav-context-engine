# AGENTS.md — Contrato de operação para agentes

Instruções obrigatórias para qualquer agente de IA que edite este repositório: propósito, invariantes e a tabela de frentes de mudança.

## Propósito

**MAV Context Engine** — *AI-powered contextualization, classification and analysis for SAP data.* SaaS multi-tenant no BTP (HANA + `cds-mtxs`) que lê fontes SAP, normaliza, classifica por regras versionadas e notifica — com camada de IA governada. Posicionamento: [docs/business/POSICIONAMENTO_MERCADO.md](docs/business/POSICIONAMENTO_MERCADO.md) · arquitetura: [docs/architecture/OVERVIEW.md](docs/architecture/OVERVIEW.md) · decisão de engenharia: [docs/work/PLAN_CTX_MASTER.md](docs/work/PLAN_CTX_MASTER.md) · sequência de execução: [docs/ROTEIRO_IMPLEMENTACAO.md](docs/ROTEIRO_IMPLEMENTACAO.md). O repositório nasceu do `mav-cap-template` (metodologia PLAN/PROMPT/DT, standards, testes e CI).

## Invariantes (nunca viole)

Cada invariante é a regra em uma linha e o link para a sede do texto integral. A sede manda; este arquivo não a repete.

1. **`docs/INDEX.md` é GERADO** por `scripts/gen-index.js` — nunca edite à mão; após criar/renomear/mover qualquer `.md` em `docs/`, rode `npm run gen:index` e inclua o INDEX na mudança.
2. **DoD tem três portas** ([ADR-0001](docs/architecture/adr/ADR-0001-metodologia-plan-prompt-dt.md)): checklist verde + suíte verde (`npm test`) + validação em runtime com output esperado observado. Sem a porta de runtime, abre-se `DT-VALIDATION-RUNTIME-PENDING-<NN>` e o par PLAN/PROMPT **não** vai para `docs/work/done/` — [PROMPT_GUIDE §7](docs/process/PROMPT_GUIDE.md).
3. **DT resolvida é REMOVIDA dos registries ativos, nunca tachada** — o histórico vive só em `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`; estados e transições em [DT_GUIDE](docs/process/DT_GUIDE.md).
4. **Git (commit/branch/PR) nunca é etapa de PLAN/PROMPT** ([ADR-0001](docs/architecture/adr/ADR-0001-metodologia-plan-prompt-dt.md)) — todo PLAN/PROMPT termina em código + testes + documentação; git é ato do desenvolvedor humano.
5. **Conhecimento novo descoberto na execução** (armadilha, contrato de lib, comportamento de framework) vai para [docs/standards/pitfalls.md](docs/standards/pitfalls.md), versionado no repo — nunca para memória local de agente.
6. **Todo `.md` começa com `# Título` + parágrafo-resumo de 1 frase** (o INDEX é extraído disso); links sempre relativos e resolvíveis — `npm run lint:docs` quebra o build se não forem.
7. **Fronteira de ação da IA ([ADR-0010](docs/architecture/adr/ADR-0010-fronteira-de-acao-da-ia.md))**: no Plano A (dentro do próprio produto) a IA age; no **Plano B** (sistemas conectados) a IA **não age nunca** e o acesso é **somente leitura no nível da conexão** — nenhuma feature de escrita ou remediação em sistema observado, nem como "melhoria".
7b. **Todo recurso de plataforma leva o prefixo `mav-ctx-`; renomear é in place, nunca recriar.** Quatro nomes ficam **fora** do prefixo por impedimento medido e não se "corrigem": a instância HANA `mav-context-engine-hana-free`, o org/space CF, o `xsappname` `mav-context-engine-dev` e o `ID:` do `mta.yaml` (é a identidade do deployment — trocá-lo cria um deployment novo e orfana a frota). Procedimento, alavancas e motivos: [runbook §7.1](docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md).
8. **Matrizes, sem hierarquia ([ADR-0024](docs/architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md))**: a MATRIZ é a unidade de ativação; regra é definição de catálogo e publicar ≠ ativar. OrgUnits, hierarquia organizacional e discriminador de tenant continuam proibidos — o container HDI é a fronteira ([ADR-0014](docs/architecture/adr/ADR-0014-hana-cloud-e-cds-mtxs.md)); guarda executável em `npm test`: `test/lib/test-invariante-orgunit.js`.
9. **Fila única ([ADR-0016](docs/architecture/adr/ADR-0016-job-orchestration-unica.md))**: mecânica de job (claim/lease/fencing/reaper) existe em UMA lib; política de negócio vive nos services — nunca criar fila paralela nem soldar regra à mecânica.
10. **IA só via Orchestration ([ADR-0011](docs/architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md))**: nenhuma chamada direta a endpoint de modelo; nenhuma chamada LLM no caminho crítico de detecção.
10b. **Motor de IA embarcado é o produto; canal de agente é distribuição ([ADR-0037](docs/architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md))**: a inteligência vive no motor da MAV e roda contínua em segundo plano; Joule, catálogo de agentes da SAP e agentes do cliente são **canal** (A2A/BYOA e MCP) sobre esse mesmo motor. Nenhuma capacidade nasce exclusiva de um canal, nenhuma funcionalidade exige licenciar canal de terceiro, e canal novo é adaptador de superfície — nunca fork. Regras, Change Gate e a ordem "motor antes de canal": no ADR.
10c. **Capacidade de IA nasce governada** — tudo que chama modelo de linguagem tem ficha em `docs/ai/` com classe de risco e nível de autonomia por operação, suíte de avaliação em `test/evals/` e snapshot registrado **antes** de servir usuário; a inferência passa por uma porta única, prompt publicado não muda (texto novo é versão nova) e o modelo nunca decide consulta, escrita ou ação — ele propõe, o perímetro valida e executa. Regra completa em [docs/standards/ai-capabilities.md](docs/standards/ai-capabilities.md); ficha e estados em [docs/ai/README.md](docs/ai/README.md); guarda executável: `npm run lint:ai`, dentro de `npm run lint:docs`. A parte que vale para o próprio agente que edita este repositório é o §11 da sede.
11. **Nada sem consumidor entra ATIVO no artefato — entra COMENTADO**, no lugar exato onde viverá, marcado `PENDENTE-CONSUMIDOR(<frente>)` + 1 linha dizendo a que serve; descomentar é ato da entrega que traz o call site, e **o marcador morre com a frente que o nomeia** — consumido ou removido antes de o par ir para `done/`, nunca herdado. Consumidor de coluna é **leitor**, não escritor. Vale para campo, coluna, função, action, handler, parâmetro e env var — regra completa em [cap-backend §4 regra 6](docs/standards/cap-backend.md); a mesma marca no PLAN ([PLAN_GUIDE §3.4](docs/process/PLAN_GUIDE.md)), tratamento na execução e inventário na última ETAPA ([PROMPT_GUIDE §6.10](docs/process/PROMPT_GUIDE.md)).
12. **Documentos vivos descrevem O QUE É.** O que deixou de ser sai da rotina no mesmo ato — git, `docs/work/done/` e [`adr/archived/`](docs/architecture/adr/archived/) são o arquivo; tachadura, feature removida e texto morto não vivem em documento de rotina. ADR substituída é **movida** para `archived/` no ato da marcação de Status e todo documento ativo passa a citar o sucessor; o **corpo** de ADR aceita é inalterável — adendo datado vai em `## Observações`, mudança de decisão exige ADR novo. Receita: [ADR README §4](docs/architecture/adr/README.md); guarda: `[lint:adr-archived]` em `npm run lint:docs`.
12b. **Procedimento se escreve na voz do que fazer — nunca na voz da correção.** Runbook, guia e norma dizem qual é o procedimento correto, e só isso: sem anunciar que um trecho estava errado, justificar a versão anterior, contrastar com o que se acreditava ou prometer reescrita — corrigir é reescrever o texto, não acrescentar errata. Anotação `medido em <data>` fica só para comportamento de plataforma ou biblioteca que o código não deixa deduzir. Sintoma recorrente vai para a tabela *sintoma → onde olhar* da seção, não para o meio do passo a passo.
12c. **ADR contém APENAS o princípio lógico e arquitetural — o documento INTEIRO, Contexto incluso.** Nenhuma seção menciona evento temporal, estado do projeto, medição, infraestrutura viva, ambiente, arquivo:linha, artefato de processo (PLAN/PROMPT/levantamento) nem âncora a item numerado de outro documento (`P14`, `risco R5`): o Contexto enuncia as forças como princípios, a Decisão declara regras autossuficientes, Alternativas caem por argumento lógico. Tudo que é foto do momento vive no PLAN que materializa a ADR. Teste: o documento continua verdadeiro daqui a 5 anos sem editar uma linha. Checklist e economia de contexto: [ADR README §6](docs/architecture/adr/README.md); guarda executável: `scripts/lint-adr-principle.js` (em `npm run lint:docs`) — em falso positivo, mova o texto para o PLAN; nunca afrouxe o detector.

## Frentes de mudança

| Camada | Diretório | Doc principal |
|---|---|---|
| Backend CAP (modelo, serviços, handlers) | `db/`, `srv/` | [docs/standards/cap-backend.md](docs/standards/cap-backend.md) |
| Contrato de API e erros | `docs/api/` | [docs/api/guide.md](docs/api/guide.md) · [docs/api/00_Contrato_de_Erro.md](docs/api/00_Contrato_de_Erro.md) |
| Documentação funcional (capacidades) | `docs/features/` | [docs/features/guide.md](docs/features/guide.md) |
| Frontend UI5/Fiori | repo shell separado — ver [app/README.md](app/README.md) | [docs/standards/ui5-frontend.md](docs/standards/ui5-frontend.md) |
| Testes | `test/` | [docs/standards/testing.md](docs/standards/testing.md) |
| Componentes de background (workers, jobs) | `srv/` + `docs/runtime/` | [docs/runtime/guide.md](docs/runtime/guide.md) |
| Camada de IA (copiloto, geração, grounding) | `srv/lib/ai/`, `srv/ai/prompts/`, `srv/ai-service.cds`/`.js`, `test/evals/`, `docs/ai/`, `content/regulatory-library/`, `mtx/sidecar/lib/ai-rg.js`; tela em `ctx-shell:apps/ctx-copilot/` | Porta de entrada: [docs/features/07_Motor_de_IA_Embarcado.md](docs/features/07_Motor_de_IA_Embarcado.md) · norma: [docs/standards/ai-capabilities.md](docs/standards/ai-capabilities.md) · fichas: [docs/ai/README.md](docs/ai/README.md) · como funciona: [docs/architecture/camada-de-ia.md](docs/architecture/camada-de-ia.md) · operação: [RUNBOOK_IA_COPILOTO.md](docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md). Convenções: PLAN `PLAN_CTX_IA_<SLUG>`; DT nova `DT-CTX-IA-<SLUG>-NN`, área `IA /` |
| Operação (diagnóstico, procedimentos) | `docs/operations/runbooks/` | [docs/operations/runbooks/README.md](docs/operations/runbooks/README.md) |
| Processo PLAN/PROMPT | `docs/work/` | [docs/process/PLAN_GUIDE.md](docs/process/PLAN_GUIDE.md) · [docs/process/PROMPT_GUIDE.md](docs/process/PROMPT_GUIDE.md) · revisão periódica do que a IA produziu: [docs/process/REVIEW_GUIDE.md](docs/process/REVIEW_GUIDE.md) |
| Dívida técnica | `docs/debt/` | [docs/process/DT_GUIDE.md](docs/process/DT_GUIDE.md) |
| Arquitetura e ADRs | `docs/architecture/` | [docs/architecture/OVERVIEW.md](docs/architecture/OVERVIEW.md) · [docs/architecture/adr/README.md](docs/architecture/adr/README.md) |
| Automação de invariantes | `scripts/`, `.github/` | cabeçalho de cada script + [.github/workflows/ci.yml](.github/workflows/ci.yml) |

## Antes de editar

Leia [docs/ONBOARDING.md](docs/ONBOARDING.md) — os 5 minutos que evitam retrabalho: ordem de leitura por tipo de tarefa, como rodar testes e lints e o ciclo PLAN→PROMPT→DT resumido.

Vai **executar** um PROMPT existente? Siga o protocolo de execução — sequência, lista fechada de paradas e RELATÓRIO FINAL — do [docs/process/PROMPT_GUIDE.md](docs/process/PROMPT_GUIDE.md) §10; a skill `/run-prompt` o aplica.

Todo PLAN segue o [acordo de entrega](docs/process/ACORDO_DE_ENTREGA.md): o cabeçalho com `Responsável` e `Coordenação` (§2) vale sempre, e trabalho que toca outro repositório segue também os §4 e §5 — cada PROMPT edita só o repositório em que roda, com cwd na raiz dele, e o que coordena mais de uma frente vive no repositório de planejamento. Os PLANs e PROMPTs que já estavam vivos terminam na regra em que nasceram.

## Codex — skills e adaptação de ferramentas

As skills do Codex vivem em `.agents/skills/`. Cada uma referencia o fluxo mantido em `.claude/` e os guias normativos de `docs/`: leia o fluxo indicado inteiro ao ativar a skill e consulte as seções normativas que ele pede. Os guias são a autoridade em caso de divergência; mantenha o procedimento compartilhado na fonte, sem criar uma segunda cópia para o Codex.

| Pedido | Skill do Codex |
|---|---|
| Criar PLAN de implementação ou de revisão | [$new-plan](.agents/skills/new-plan/SKILL.md) |
| Derivar PROMPT de PLAN aprovado | [$new-prompt](.agents/skills/new-prompt/SKILL.md) |
| Executar ou retomar PROMPT | [$run-prompt](.agents/skills/run-prompt/SKILL.md) |
| Criar ou complementar ADR | [$new-adr](.agents/skills/new-adr/SKILL.md) |
| Criar guia-receita | [$new-guide](.agents/skills/new-guide/SKILL.md) |
| Fechar dívida técnica com prova | [$close-dt](.agents/skills/close-dt/SKILL.md) |
| Verificar documentação e testes | [$verify-docs](.agents/skills/verify-docs/SKILL.md) |
| Revisar mudanças procurando defeitos com evidência | [$revisor-adversarial](.agents/skills/revisor-adversarial/SKILL.md) |
| Registrar capacidade de IA (ficha e suítes) | [$new-ai-capability](.agents/skills/new-ai-capability/SKILL.md) |
| Rodar as avaliações de IA | [$run-evals](.agents/skills/run-evals/SKILL.md) |

Na aplicação dos fluxos ao Codex:

- `/nome-da-skill` corresponde a `$nome-da-skill`; `Read`, `Edit` e `Bash` correspondem às ferramentas disponíveis de leitura, edição e shell. Preserve as pré-condições e a evidência exigida pelo fluxo.
- `TodoWrite` corresponde à ferramenta de plano/tarefas, quando disponível; na ausência dela, mantenha a lista equivalente visível nas linhas de progresso, conforme [PROMPT_GUIDE §10.1](docs/process/PROMPT_GUIDE.md). Marque uma ETAPA concluída somente após sua validação.
- Execute os comandos na raiz de `mav-context-engine`. Em PowerShell, use `rg`/`rg --files` para buscas e cmdlets nativos para arquivos; traduza exemplos POSIX preservando o resultado exigido. Uma busca sem ocorrências retorna exit 1 no `rg`: interprete-o conforme a expectativa do checklist.
- Se o PowerShell bloquear `npm.ps1`, invoque `npm.cmd` com os mesmos argumentos, sem alterar a política de execução. Os comandos e o contrato de testes permanecem os de [testing.md](docs/standards/testing.md).
- A revisão adversarial usa a skill correspondente; delegue a revisão somente quando houver ferramenta e autorização para subagentes. Sem delegação, execute o roteiro no agente atual e identifique essa limitação no relatório.
- Extraia entradas e autorização do pedido e da conversa antes de perguntar. Aprovação de PLAN e aceitação de ADR seguem as regras de [PLAN_GUIDE §7](docs/process/PLAN_GUIDE.md) e do [README de ADRs §4](docs/architecture/adr/README.md); a configuração de skills não aprova entregas futuras.

O `SKILL.md` começa com o frontmatter YAML obrigatório (`name`, `description`), seguido de `# Título` e resumo; essa é a adaptação de formato do invariante 6 para skills. As skills locais são usadas em sessões abertas na pasta deste repositório ou em seus subdiretórios.
