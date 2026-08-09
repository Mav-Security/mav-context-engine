# ADR-0014 — SAP HANA Cloud + cds-mtxs (um HDI container por tenant)

Persistência em HANA Cloud com multitenancy padrão do CAP: o sidecar cds-mtxs provisiona um HDI container por tenant; substitui o ADR-0003 (PostgreSQL).

## Contexto

O produto é SaaS multi-tenant com promessa central de **isolamento absoluto por cliente** e objetivo declarado de **aderência ao padrão SAP** (P13) — inclusive para certificação e architecture review. A doc oficial do CAP é explícita: *"Multitenancy and extensibility aren't yet supported on PostgreSQL"* — em PG, todo o ciclo de tenant (provisionamento, resolução, migração de frota, teardown) seria código próprio, permanentemente em risco a cada release do driver. Foi exatamente o baseline anterior deste produto (Revisões 0–4 do PLAN master), abandonado pelo operador no pivô greenfield: *"é inviável reverter depois; melhor criar do zero da forma que tem mais chances de dar certo"*.

O template de origem (`mav-cap-template` v1.0.0) nasce PostgreSQL por decisão própria (ADR-0003), correta para o porte típico dos projetos MAV — e por isso este ADR **substitui o 0003 neste produto**, sem invalidá-lo no template. As decisões análogas do baseline abandonado (numeradas 0004/0005 naquele desenho: schema-per-tenant custom e runner de migrations próprio) nunca viraram arquivo neste repositório e ficam registradas apenas aqui, como histórico.

## Decisão

1. **Produção em SAP HANA Cloud** com `@cap-js/hana`; **multitenancy pelo `@sap/cds-mtxs`**: o sidecar cria um **HDI container por tenant** no subscribe (Service Manager, credencial própria por container) e o descarta no fim de vida — o produto reage por hooks (seed, packs, encerramento) e nunca implementa DDL de tenant à mão.
2. **Migração de frota** por `cds upgrade` (janela e lote em runbook; disciplina expand/contract nas mudanças de modelo).
3. **Fronteira F0×F1**: a F0 instala e aponta o alvo (deps, perfil `hana`, mta com HDI do provider) **sem ligar `multitenancy`**; a ativação do sidecar + saas-registry + XSUAA é entrega da F1.
4. **Perfis locais**: `[development]`/`[test]` permanecem `@cap-js/sqlite :memory:` — suíte e `cds watch` sem infraestrutura externa.
5. **Geração de versões desta decisão** (fixadas na execução da F0, ETAPA 0): `@sap/cds` **^10**, `@cap-js/hana` **^3**, `@sap/cds-mtxs` **^4**, `@cap-js/sqlite` **^3**, `@sap/cds-dk` **^10** — o conjunto vigente compatível (o `@cap-js/hana` 3 exige cds ^10; produto greenfield nasce na major atual).
6. O Object Store fica **fora** do alcance do container — o isolamento lá é o ADR-0008.

## Alternativas rejeitadas

### PostgreSQL + multitenancy artesanal (baseline anterior / ADR-0003 do template)

- **Descrição:** schema-per-tenant custom com role por tenant, runner de migrations próprio com ledger e resolução de contexto por transação.
- **Motivo da rejeição:** caminho explicitamente não suportado pelo CAP — um subsistema inteiro de tenancy própria (~900 linhas só na fundação do baseline anterior) para economizar infra, com risco permanente de regressão e a pergunta mais difícil do architecture review; o operador decidiu pagar infra e comprar o caminho suportado.

### PostgreSQL com discriminador lógico (linha por tenant)

- **Descrição:** coluna de tenant + filtros de aplicação.
- **Motivo da rejeição:** viola a promessa central do produto — fronteira disciplinar, não estrutural; classe de defeito já observada em produção na referência.

### HANA Cloud com container único e discriminador

- **Descrição:** HANA sem mtxs, tenancy lógica.
- **Motivo da rejeição:** pagaria o custo do HANA sem comprar o isolamento estrutural que é o motivo de pagá-lo.

## Consequências

### Positivas

- Isolamento estrutural por construção (container + credencial por tenant), provisionamento/upgrade/teardown pelo caminho oficial e suportado.
- Item `cds-mtxs` do checklist de aderência vira ✓; narrativa limpa para certificação (*BTP-based, clean core*).
- Zero código próprio de tenancy para manter.

### Negativas e custos aceitos

- **COGS de HANA Cloud + HDI por tenant** — absorvido no pricing dos tiers; custo por tenant medido na F1 e registrado em runbook (risco R2 do master).
- `cds upgrade` de frota é janela operacional que cresce com N tenants (risco R11) — lote/horário em runbook, medição desde a F1.
- Dialeto de produção (HANA) difere do SQLite local — a porta de runtime do DoD cobre a lacuna, como já ocorria no template.

## Status

Aceita — 2026-08-06. *(Proveniência: PLAN master P2/§3.1, Revisão 5 — pivô greenfield; substitui o [ADR-0003](archived/ADR-0003-postgresql-como-banco.md) neste produto; materializada pela frente F0.)*
