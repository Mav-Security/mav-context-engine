# MAV Context Engine

*AI-powered contextualization, classification and analysis for SAP data* — SaaS multi-tenant no SAP BTP que lê fontes SAP, normaliza, classifica por regras versionadas e notifica, com camada de IA governada.

## O que é este repositório

O backend CAP do **MAV Context Engine** (os apps UI5 vivem em repo shell separado — [ADR-0002](docs/architecture/adr/ADR-0002-apps-ui5-em-shell-separado.md)). O produto lê dados de diversas fontes SAP — sistemas BTP e S/4HANA —, converte para um modelo comum, adiciona contexto, aplica regras de classificação e entrega o que importa por notificação periódica e evidência sob demanda; recursos de IA ampliam a análise — com **motor embarcado** operado pela MAV, rodando continuamente em segundo plano — e um copiloto permite explorar por conversa, na UI do produto ou por canal de agente (A2A/MCP — fases IA-F7/IA-F8 do [roteiro](docs/ROTEIRO_IMPLEMENTACAO.md)). Cinco pilares: **Connect · Normalize · Classify · Analyze · Copilot**.

Os quatro documentos fundadores (leia nesta ordem):

1. [docs/POSICIONAMENTO_MERCADO.md](docs/business/POSICIONAMENTO_MERCADO.md) — posicionamento de mercado e dor resolvida (visão de negócio).
2. [docs/architecture/OVERVIEW.md](docs/architecture/OVERVIEW.md) — arquitetura-alvo: módulos, fluxos, tenancy, integrações.
3. [docs/work/PLAN_CTX_MASTER.md](docs/work/PLAN_CTX_MASTER.md) — o PLAN master aprovado (decisão de engenharia; baseline greenfield).
4. [docs/ROTEIRO_IMPLEMENTACAO.md](docs/ROTEIRO_IMPLEMENTACAO.md) — o roteiro operacional das frentes F0–F8 e do trilho de IA.

Agentes de IA começam por [AGENTS.md](AGENTS.md); pessoas novas, por [docs/ONBOARDING.md](docs/ONBOARDING.md).

## Fundações técnicas

- **SAP HANA Cloud + `cds-mtxs`** — um HDI container por tenant, provisionado pelo sidecar no subscribe ([ADR-0014](docs/architecture/adr/ADR-0014-hana-cloud-e-cds-mtxs.md); geração `@sap/cds` ^10). Perfis locais em SQLite — a suíte roda sem infraestrutura.
- **Matrizes de regras** — a matriz é a unidade de ativação/publicação (regra é definição de catálogo; `Rules` + `RuleVersions` mantêm histórico, simulação e reversão de conteúdo), sem hierarquias nem discriminadores ([ADR-0024](docs/architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md)).
- **Job Orchestration única** — uma lib de fila para varredura, notificação, extração e ingestão ([ADR-0016](docs/architecture/adr/ADR-0016-job-orchestration-unica.md)).
- **IA governada** — agência só dentro do produto, consumo só via Orchestration do AI Core ([ADR-0010](docs/architecture/adr/ADR-0010-fronteira-de-acao-da-ia.md), [ADR-0011](docs/architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md)).
- **Motor de IA embarcado é o produto** — a inteligência é da MAV e roda contínua em segundo plano; Joule, catálogo de agentes da SAP e agentes do cliente são **canal** sobre esse motor (A2A/BYOA e MCP), com paridade de capacidade e sem exigir licenciamento de terceiro do assinante ([ADR-0037](docs/architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md)).
- **Golden path de IA** — tudo que chama modelo de linguagem tem ficha em [docs/ai/](docs/ai/README.md), sob a norma [docs/standards/ai-capabilities.md](docs/standards/ai-capabilities.md) e a guarda `npm run lint:ai`.
- Decisões completas no [índice de ADRs](docs/architecture/adr/README.md).

## Como rodar

Na raiz (Node.js ≥ 20):

```sh
npm ci            # (primeiro setup de máquina: npm install)
npm test          # suíte agregada — contrato 0 = PASS, 42 = SKIP, outro = FAIL
npm run lint:docs # links relativos + INDEX gerado em dia
npx cds compile srv
npm run watch     # serviço local com SQLite em memória
```

## Como o repositório nasceu

Instanciado do **`mav-cap-template` v1.0.0** em 2026-08-06 (frente F0 — par `PLAN_CTX_FUNDACAO`/`PROMPT_CTX_FUNDACAO` em `docs/work/done/`), com o banco adaptado de PostgreSQL para HANA/mtxs. A metodologia PLAN/PROMPT/DT, os standards e o CI vêm do template; a versão embarcada vive em [TEMPLATE_VERSION](TEMPLATE_VERSION) e a evolução em [docs/process/CHANGELOG.md](docs/process/CHANGELOG.md). O produto de referência funcional é o MAV Sentinel — **somente leitura**: lições viram requisitos ([pitfalls.md](docs/standards/pitfalls.md), seção L1–L10), código nunca é copiado.
