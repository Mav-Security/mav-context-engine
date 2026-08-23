# ADR-0014 — SAP HANA Cloud + cds-mtxs (um HDI container por tenant)

Persistência em HANA Cloud com multitenancy padrão do CAP: o sidecar cds-mtxs provisiona um HDI container por tenant; substitui o ADR-0003 (PostgreSQL).

## Contexto

O produto é SaaS multi-tenant com promessa central de **isolamento absoluto por cliente** e objetivo declarado de **aderência ao padrão SAP** — inclusive para certificação e architecture review. As duas exigências se encontram na escolha de persistência.

Multitenancy só é "padrão" onde o framework a oferece. Num banco fora do conjunto que o CAP suporta para tenancy, o ciclo de vida inteiro do tenant — provisionamento, resolução de contexto, migração de frota, teardown — vira código próprio do produto: um subsistema permanente a manter, exposto a cada release do driver e sem caminho de suporte a invocar quando quebra. Escolher o banco, nesse regime, é escolher entre pagar infraestrutura e sustentar engenharia de tenancy para sempre.

O isolamento, por sua vez, tem duas naturezas possíveis, e elas não são equivalentes: **estrutural** — cada tenant em seu próprio container, com credencial própria, e o vazamento impossível por construção — ou **disciplinar** — um discriminador de tenant e o compromisso de que toda consulta o filtre, com o vazamento a um `where` esquecido de distância. Um produto cuja promessa central é isolamento não pode fundá-la em disciplina de código.

O template CAP da MAV nasce PostgreSQL por decisão própria ([ADR-0003](archived/ADR-0003-postgresql-como-banco.md)), adequada ao porte típico dos projetos que ele instancia. Este ADR **substitui o 0003 neste produto**, sem invalidá-lo no template: o que muda é a exigência de multitenancy, não a correção da decisão anterior no contexto dela.

## Decisão

1. **Produção em SAP HANA Cloud** com `@cap-js/hana`; **multitenancy pelo `@sap/cds-mtxs`**: o sidecar cria um **HDI container por tenant** no subscribe (Service Manager, credencial própria por container) e o descarta no fim de vida — o produto reage por hooks (seed, packs, encerramento) e nunca implementa DDL de tenant à mão.
2. **Migração de frota** por `cds upgrade` (janela e lote em runbook; disciplina expand/contract nas mudanças de modelo).
3. **Adoção em duas etapas separáveis**: apontar o alvo de persistência (deps, perfil `hana`, mta com HDI do provider) é etapa própria e acontece **sem ligar `multitenancy`**; a ativação do sidecar + saas-registry + XSUAA é a etapa seguinte, com escopo próprio.
4. **Perfis locais**: `[development]`/`[test]` permanecem `@cap-js/sqlite :memory:` — suíte e `cds watch` sem infraestrutura externa.
5. **Geração de versões desta decisão**: `@sap/cds` **^10**, `@cap-js/hana` **^3**, `@sap/cds-mtxs` **^4**, `@cap-js/sqlite` **^3**, `@sap/cds-dk` **^10** — o conjunto mutuamente compatível (o `@cap-js/hana` 3 exige cds ^10; produto greenfield nasce na major corrente do stack, nunca numa geração anterior).
6. O Object Store fica **fora** do alcance do container — o isolamento lá é o ADR-0008.

## Alternativas rejeitadas

### PostgreSQL + multitenancy artesanal (ADR-0003 do template)

- **Descrição:** schema-per-tenant custom com role por tenant, runner de migrations próprio com ledger e resolução de contexto por transação.
- **Motivo da rejeição:** caminho fora do suportado pelo framework — troca uma linha de custo de infraestrutura por um subsistema inteiro de tenancy própria, com risco de regressão a cada release do driver e sem boa resposta para a pergunta mais difícil do architecture review. Entre pagar infra e sustentar engenharia de tenancy para sempre, a escolha é pagar infra e comprar o caminho suportado.

### PostgreSQL com discriminador lógico (linha por tenant)

- **Descrição:** coluna de tenant + filtros de aplicação.
- **Motivo da rejeição:** viola a promessa central do produto — fronteira disciplinar, não estrutural: um filtro esquecido em uma única consulta vaza dado entre clientes, classe de defeito recorrente sempre que o isolamento depende de disciplina de código.

### HANA Cloud com container único e discriminador

- **Descrição:** HANA sem mtxs, tenancy lógica.
- **Motivo da rejeição:** pagaria o custo do HANA sem comprar o isolamento estrutural que é o motivo de pagá-lo.

## Consequências

### Positivas

- Isolamento estrutural por construção (container + credencial por tenant), provisionamento/upgrade/teardown pelo caminho oficial e suportado.
- Aderência ao padrão SAP no item multitenancy; narrativa limpa para certificação (*BTP-based, clean core*).
- Zero código próprio de tenancy para manter.

### Negativas e custos aceitos

- **COGS de HANA Cloud + HDI por tenant** — absorvido no pricing dos tiers; o custo por tenant é grandeza operacional a apurar e manter registrada no runbook, porque cresce com a base.
- `cds upgrade` de frota é janela operacional que cresce com o número de tenants — lote e horário são decisão de runbook, e a duração da janela precisa ser acompanhada.
- Dialeto de produção (HANA) difere do SQLite local — a porta de runtime do DoD cobre a lacuna, como no template de origem.

## Status

Aceita — 2026-08-06. *(Proveniência: PLAN master P2/§3.1, Revisão 5 — pivô greenfield; substitui o [ADR-0003](archived/ADR-0003-postgresql-como-banco.md) neste produto; materializada pela frente F0.)*

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.
