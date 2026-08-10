# AGENTS.md — Contrato de operação para agentes

Instruções obrigatórias para qualquer agente de IA que edite este repositório: propósito, invariantes e a tabela de frentes de mudança.

## Propósito

**MAV Context Engine** — *AI-powered contextualization, classification and analysis for SAP data.* SaaS multi-tenant no BTP (HANA + `cds-mtxs`) que lê fontes SAP, normaliza, classifica por regras versionadas e notifica — com camada de IA governada. Posicionamento: [docs/business/POSICIONAMENTO_MERCADO.md](docs/business/POSICIONAMENTO_MERCADO.md) · arquitetura: [docs/architecture/OVERVIEW.md](docs/architecture/OVERVIEW.md) · decisão de engenharia: [docs/work/PLAN_CTX_MASTER.md](docs/work/PLAN_CTX_MASTER.md) · sequência de execução: [docs/ROTEIRO_IMPLEMENTACAO.md](docs/ROTEIRO_IMPLEMENTACAO.md). O repositório nasceu do `mav-cap-template` (metodologia PLAN/PROMPT/DT, standards, testes e CI).

## Invariantes (nunca viole)

1. **`docs/INDEX.md` é GERADO** por `scripts/gen-index.js` — nunca edite à mão; após criar/renomear/mover qualquer `.md` em `docs/`, rode `npm run gen:index` e inclua o INDEX na mudança.
2. **DoD tem três portas:** checklist verde + suíte verde (`npm test`) + validação em runtime com output esperado observado. Sem a porta de runtime, abre-se `DT-VALIDATION-RUNTIME-PENDING-<NN>` e o par PLAN/PROMPT **não** vai para `docs/work/done/`.
3. **DT resolvida é REMOVIDA dos registries ativos, nunca tachada** — o histórico vive só em `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`; estados e transições em [docs/process/DT_GUIDE.md](docs/process/DT_GUIDE.md).
4. **Git (commit/branch/PR) nunca é etapa de PLAN/PROMPT** — todo PLAN/PROMPT termina em código + testes + documentação; git é ato do desenvolvedor humano.
5. **Conhecimento novo descoberto na execução** (armadilha, contrato de lib, comportamento de framework) vai para [docs/standards/pitfalls.md](docs/standards/pitfalls.md), versionado no repo — nunca para memória local de agente.
6. **Todo `.md` começa com `# Título` + parágrafo-resumo de 1 frase** (o INDEX é extraído disso); links sempre relativos e resolvíveis — `npm run lint:docs` quebra o build se não forem.
7. **Fronteira de ação da IA (Plano A / Plano B — [ADR-0010](docs/architecture/adr/ADR-0010-fronteira-de-acao-da-ia.md))**: no Plano A (dentro do próprio produto) a IA age; no **Plano B** (sistemas conectados) a IA **não age nunca** e o acesso é **somente leitura no nível da conexão, para toda a aplicação** — nenhuma feature de escrita/remediação em sistema observado é aceitável, nem como "melhoria".
7b. **Nome de recurso de plataforma: prefixo `mav-ctx-`** (decisão do operador, 2026-08-09; frota renomeada no mesmo dia). Vale para **todo recurso**: apps (`mav-ctx-srv`/`-mtx`/`-worker`/`-db-platform-deployer`) e instâncias (`mav-ctx-auth`/`-db`/`-hdi`/`-registry`/`-destination`/`-auditlog`/`-object-store`/`-auditlog-mgmt`). **Renomear é in place, nunca recriar** — `cf rename-service`/`cf rename` preservam GUID, bindings e dados, e o deploy service adota o nome novo (medido). **Quatro nomes NÃO seguem o prefixo, por impedimento medido, e não devem ser "corrigidos":** a instância HANA `mav-context-engine-hana-free` (o broker recusa rename), o org/space CF (`MAV-context-engine-cf-dev`/`mav-context-engine-dev`), o `xsappname`/`appName` `mav-context-engine-dev` (imutável no XSUAA — trocá-lo exige recriar a instância e reconstruir as role collections) e o **`ID:` do `mta.yaml`** (`mav-context-engine`) — não é recurso CF, é a identidade do deployment: alterá-lo faz o próximo `cf deploy` virar deployment NOVO e deixar a frota inteira órfã. Detalhe e procedimento no [runbook §7.1](docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md).
8. **Modelo com matrizes, sem hierarquia ([ADR-0024](docs/architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md))**: a MATRIZ é a unidade de ativação/publicação (regra é definição de catálogo — não é avaliada fora de matriz publicada e ativa; publicar ≠ ativar); continua proibido: OrgUnits, hierarquia organizacional e discriminador de tenant — `grep -rniE "orgunit" db/ srv/` deve permanecer em **0**; o container HDI é a fronteira ([ADR-0014](docs/architecture/adr/ADR-0014-hana-cloud-e-cds-mtxs.md)).
9. **Fila única ([ADR-0016](docs/architecture/adr/ADR-0016-job-orchestration-unica.md))**: mecânica de job (claim/lease/fencing/reaper) existe em UMA lib; política de negócio vive nos services — nunca criar fila paralela nem soldar regra à mecânica.
10. **IA só via Orchestration ([ADR-0011](docs/architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md))**: nenhuma chamada direta a endpoint de modelo; nenhuma chamada LLM no caminho crítico de detecção.
11. **Nada sem consumidor entra ATIVO no artefato — entra COMENTADO.** Projetar à frente é bem-vindo (o desenho não se perde); materializar à frente não é. Campo, coluna, função, action ou parâmetro **sem consumidor nesta entrega** nasce comentado, no lugar exato onde viverá, marcado `PENDENTE-CONSUMIDOR(<frente>)` + 1 linha dizendo a que serve. **Descomentar é ato da entrega que traz o call site** — nunca antes. Detalhe operacional: [docs/standards/cap-backend.md §4](docs/standards/cap-backend.md) (regra 6); marcação em PLAN/PROMPT: [PLAN_GUIDE §3.4](docs/process/PLAN_GUIDE.md) (marca **PROJETADA**) e [PROMPT_GUIDE §6.10](docs/process/PROMPT_GUIDE.md). Motivo: adicionar campo é barato, remover é destrutivo — coluna órfã de funcionalidade que nunca chegou é dívida que ninguém ousa apagar.
12. **Documentos vivos descrevem O QUE É.** O que deixou de ser sai da rotina **no mesmo ato** (git, `docs/work/done/` e [`docs/architecture/adr/archived/`](docs/architecture/adr/archived/) são o arquivo); tachadura, feature removida e texto morto não vivem em documento de rotina. ADR substituída é **movida** para `archived/` no mesmo ato da marcação de Status, e todo documento ativo que a citava passa a citar o sucessor — receita completa em [docs/architecture/adr/README.md §4](docs/architecture/adr/README.md), executada pela skill `/new-adr`. Guarda executável: `checkArchivedAdrs()` em [scripts/lint-doc-links.js](scripts/lint-doc-links.js) — ADR com Status `Substituída por` fora de `archived/` derruba `npm run lint:docs`. O projeto mantém o que É; o histórico do que foi vive no arquivo, navegável, nunca no meio da rotina.

## Frentes de mudança

| Camada | Diretório | Doc principal |
|---|---|---|
| Backend CAP (modelo, serviços, handlers) | `db/`, `srv/` | [docs/standards/cap-backend.md](docs/standards/cap-backend.md) |
| Contrato de API e erros | `docs/api/` | [docs/api/guide.md](docs/api/guide.md) · [docs/api/00_Contrato_de_Erro.md](docs/api/00_Contrato_de_Erro.md) |
| Frontend UI5/Fiori | repo shell separado — ver [app/README.md](app/README.md) | [docs/standards/ui5-frontend.md](docs/standards/ui5-frontend.md) |
| Testes | `test/` | [docs/standards/testing.md](docs/standards/testing.md) |
| Componentes de background (workers, jobs) | `srv/` + `docs/runtime/` | [docs/runtime/guide.md](docs/runtime/guide.md) |
| Operação (diagnóstico, procedimentos) | `docs/operations/runbooks/` | [docs/operations/runbooks/README.md](docs/operations/runbooks/README.md) |
| Processo PLAN/PROMPT | `docs/work/` | [docs/process/PLAN_GUIDE.md](docs/process/PLAN_GUIDE.md) · [docs/process/PROMPT_GUIDE.md](docs/process/PROMPT_GUIDE.md) |
| Dívida técnica | `docs/debt/` | [docs/process/DT_GUIDE.md](docs/process/DT_GUIDE.md) |
| Arquitetura e ADRs | `docs/architecture/` | [docs/architecture/OVERVIEW.md](docs/architecture/OVERVIEW.md) · [docs/architecture/adr/README.md](docs/architecture/adr/README.md) |
| Automação de invariantes | `scripts/`, `.github/` | cabeçalho de cada script + [.github/workflows/ci.yml](.github/workflows/ci.yml) |

## Antes de editar

Leia [docs/ONBOARDING.md](docs/ONBOARDING.md) — os 5 minutos que evitam retrabalho: ordem de leitura, como rodar testes e lints e o ciclo PLAN→PROMPT→DT resumido.

Vai **executar** um PROMPT existente? Siga o protocolo de execução — sequência, lista fechada de paradas e RELATÓRIO FINAL — do [docs/process/PROMPT_GUIDE.md](docs/process/PROMPT_GUIDE.md) §10; a skill `/run-prompt` o aplica.
