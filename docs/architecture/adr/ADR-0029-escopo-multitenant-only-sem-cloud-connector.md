# ADR-0029 — Escopo multitenant-only: Cloud Connector proibido, S/4HANA somente via Event Mesh

O CTX é exclusivamente SaaS multitenant; conexão por túnel (Cloud Connector) é proibida por compliance, S/4 integra só por Event Mesh e a variante dedicada é o Sentinel.

## Contexto

O produto é vendido no modelo **partner-managed** (SAP Store via PartnerEdge Build — P7 do [PLAN master](../../work/PLAN_CTX_MASTER.md)): cada assinante recebe um subaccount consumer **dentro da global account da MAV**. Isso não é escolha de desenho, é limitação de plataforma: o `saas-registry` só permite assinatura dentro da mesma global account e região do provider, e não existe processo SAP (nem item de roadmap público) para assinatura cross-GA. Consequência estrutural: o subaccount que o cliente administra é **possuído pela MAV no nível da GA** — um Global Account Administrator da MAV pode se re-conceder acesso a ele. A promessa de custódia do [ADR-0023](ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) ("credencial nasce, roda e morre na conta do cliente") é, portanto, integralmente verdadeira apenas quando o subaccount está numa GA do próprio cliente — cenário que o modelo partner-managed não oferece.

A análise de compliance de 2026-08-10 (operador) concluiu que a fonte `S4_PRIVATE` planejada para a F4b é inviável nesse modelo, por três fatos que nenhuma mitigação técnica remove: (1) o **túnel do Cloud Connector terminaria em território da MAV** — a rede interna do cliente conectada a um subaccount que a MAV possui; (2) a **credencial do usuário técnico do ERP** viveria numa destination dentro da GA da MAV, mesmo sendo somente-leitura (P12/TC-CTX-23); (3) **dado do ERP em repouso** na HANA da MAV e, com a F6b, 365 dias de NDJSON cru no bucket do provider (risco R16). Times de segurança de empresas reguladas vetam essa combinação — a ferramenta seria comprada e nunca ativada. A mesma lógica alcança o conector `SCC_MONITOR` (F4c): ele lê o próprio Cloud Connector *através do túnel*, e seu propósito declarado era vigiar o túnel que alimentava o `S4_PRIVATE`.

A integração por **Event Mesh** ([ADR-0017](ADR-0017-porta-de-eventos-event-mesh.md)) tem postura oposta: a publicação é conexão **outbound** do sistema do cliente (vale para S/4 privado e cloud, sem Cloud Connector), o provider **não custodia credencial do ERP** (é o S/4 que guarda a credencial do Event Mesh) e **o cliente escolhe o que emite**. É a única porta S/4 compatível com o modelo partner-managed.

## Decisão

Adotamos **escopo multitenant-only com proibição de túnel** para o MAV Context Engine:

1. **O CTX é exclusivamente SaaS multitenant** (partner-managed, GA da MAV). Não existe — nem existirá neste repositório — variante dedicada/instalável na GA do cliente; essa demanda é atendida pelo **Sentinel da MAV** ou por projeto apartado sob demanda, fora deste produto (diretriz do operador, 2026-08-10).
2. **Conexão que exija Cloud Connector é PROIBIDA** para todo conector, fonte ou canal — a proibição é do **túnel** (que terminaria em subaccount da GA do provider), independentemente da natureza do dado (negócio ou telemetria). Não há exceção opt-in.
3. **S/4HANA integra exclusivamente via Event Mesh** (push, CloudEvents — ADR-0017). A fonte `S4_PRIVATE` **sai do portfólio**: a F4b passa a ser Event-Mesh-only e o conector `S4_PRIVATE` do catálogo de harvest (§1.5-① do master) muda para o anti-catálogo, com este ADR como motivo. O código permanece no Sentinel, onde nasceu e onde o modelo de deployment o comporta.
4. **F4c reescopada** (decisão do operador na mesma data): o conector `SCC_MONITOR` morre; a frente entrega o **registry de leitores** (extensibilidade real da F4) e o **watchdog de silêncio de fonte** (harvest §1.5-⑥ — ausência de eventos esperados vira finding sintético, para qualquer conector, sem conexão nova). O [ADR-0028](ADR-0028-conectores-de-estado-transicao-e-heartbeat.md) permanece Proposta até existir fonte de estado sem túnel (candidata: `CALM`).
5. **Catálogo do [ADR-0027](ADR-0027-sistemas-como-ancora-de-fontes.md)** (materialização na pré-etapa da F7): não lista `CLOUD_CONNECTOR` como tipo de sistema nem `S4_PRIVATE` como fonte; `S4HANA` aponta apenas `S4_EVENTS` via Event Mesh; SuccessFactors/Ariba não entram como `planned` (permanecem só como exemplo de extensibilidade no master §3.3).
6. **Onde a decisão NÃO muda nada**: fontes por API outbound-internet com OAuth (`AUDITLOG`, `CF_EVENTS`, `IAS_CHANGELOG`, `CALM`, `CPI_MPL`) — sem túnel, seguem o ADR-0023; canal central e serviços por binding (ADR-0023 §4); modo avançado de arquivo no bucket do próprio cliente (F6b §4.6c) — custódia a favor do cliente, permanece.

## Alternativas rejeitadas

### Dois regimes no mesmo produto (multitenant + tier dedicado na GA do cliente)

- **Descrição:** manter o `S4_PRIVATE` gateado a um deployment dedicado do próprio CTX na GA do cliente (mesmo MTA, Cloud Connector no subaccount dele).
- **Motivo da rejeição:** dobraria a matriz de operação, teste e compliance de um único produto (dois modelos de deploy, dois runbooks, promessa comercial condicional "depende do modelo"); o Sentinel já existe, opera o conector em produção e cobre o nicho dedicado sem custo novo no CTX.

### Manter `S4_PRIVATE` no multitenant com aceite de risco documentado

- **Descrição:** oferecer a fonte a quem assinasse termo de aceite do túnel + custódia.
- **Motivo da rejeição:** o aceite não remove o fato estrutural (rede interna do cliente conectada a GA de terceiro); vira atrito em toda negociação, risco reputacional em incidente e a análise de 2026-08-10 concluiu que compliance de empresa regulada veta de qualquer forma — feature construída para não ser ativada.

### `SCC_MONITOR` como exceção opt-in (telemetria GET-only)

- **Descrição:** permitir só o conector de saúde do Cloud Connector, sob opção explícita do cliente (P1 do PLAN da F4c).
- **Motivo da rejeição:** a exceção reabriria exatamente o túnel que a regra existe para proibir; e sem `S4_PRIVATE` o conector perdeu o objeto que vigiava — custo de exceção sem valor remanescente.

## Consequências

### Positivas

- **Postura de conexão única e defensável em assessment**: nenhum túnel para a GA do provider, leitura no nível da conexão (P12), S/4 só por eventos que o cliente escolhe emitir — a objeção de compliance vira argumento de venda.
- Portfólio simplificado: F4b menor (Event-Mesh-only), F4c sem conexão externa nova, catálogo ADR-0027 honesto por construção.
- O Sentinel ganha papel de portfólio definido (oferta dedicada sob demanda) em vez de ser apenas referência funcional.

### Negativas e custos aceitos

- **Perda de profundidade S/4 no CTX**: SAL e change documents do ERP não entram pelo caminho pull — gap assumido; `CALM` (Integration & Exception Monitoring, OAuth, sem túnel) é o substituto parcial para visão operacional do S/4, gatilhado pela disponibilidade de tenant Cloud ALM para o DEV.
- A porta S/4 passa a depender da **capacidade de emissão de eventos no sistema do cliente** (versão/add-on de event enablement) — pré-requisito de onboarding a documentar por tipo de sistema no catálogo.
- A oferta dedicada via Sentinel exigirá, quando demandada, um passe de empacotamento (instalável single-tenant na GA do cliente) — trabalho fora deste repositório, registrado aqui apenas como dependência de portfólio.

## Status

Aceita — 2026-08-10 *(aprovada pelo operador: "pode aprovar a ADR 29"; corpo inalterável daqui em diante — adendos só em Observações, README §4)*.
