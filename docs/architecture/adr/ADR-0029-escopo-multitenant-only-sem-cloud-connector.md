# ADR-0029 — Escopo multitenant-only: Cloud Connector proibido, S/4HANA somente via Event Mesh

O CTX é exclusivamente SaaS multitenant; conexão por túnel (Cloud Connector) é proibida por compliance, S/4 integra só por Event Mesh e a variante dedicada é o Sentinel.

## Contexto

No modelo de distribuição **partner-managed**, cada assinante recebe um subaccount consumer **dentro da global account do provider**: a assinatura SaaS é, por construção da plataforma, contida na mesma global account e região de quem publica o serviço. Isso não é escolha de desenho, é propriedade do modelo — e dela decorre um fato estrutural: o subaccount que o cliente administra é **possuído pelo provider no nível da global account**, e um administrador dessa global account pode se re-conceder acesso a ele. A promessa de custódia do [ADR-0023](ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) ("credencial nasce, roda e morre na conta do cliente") é, portanto, integralmente verdadeira apenas quando o subaccount está numa global account do próprio cliente — cenário que o modelo partner-managed não oferece.

Ler um ERP privado por **pull** exige túnel (Cloud Connector), e o túnel é incompatível com esse modelo por três fatos que nenhuma mitigação técnica remove: (1) o **túnel termina em território do provider** — a rede interna do cliente conectada a um subaccount que o provider possui; (2) a **credencial do usuário técnico do ERP** viveria numa destination dentro da global account do provider, mesmo sendo somente-leitura; (3) **dado do ERP em repouso** na base do provider e, com o arquivamento, evento cru retido por longo prazo no bucket do provider. Times de segurança de empresas reguladas vetam essa combinação — a ferramenta seria comprada e nunca ativada. A mesma lógica alcança qualquer conector que **vigie o próprio Cloud Connector**: ele o lê *através do túnel*, e seu propósito é vigiar o túnel que alimentaria a fonte privada.

A integração por **Event Mesh** ([ADR-0017](ADR-0017-porta-de-eventos-event-mesh.md)) tem postura oposta: a publicação é conexão **outbound** do sistema do cliente (vale para S/4 privado e cloud, sem Cloud Connector), o provider **não custodia credencial do ERP** (é o S/4 que guarda a credencial do Event Mesh) e **o cliente escolhe o que emite**. É a única porta S/4 compatível com o modelo partner-managed.

## Decisão

Adotamos **escopo multitenant-only com proibição de túnel** para o MAV Context Engine:

1. **O CTX é exclusivamente SaaS multitenant** (partner-managed, GA da MAV). Não existe — nem existirá neste repositório — variante dedicada/instalável na GA do cliente; essa demanda é atendida pelo **Sentinel da MAV** ou por projeto apartado sob demanda, fora deste produto.
2. **Conexão que exija Cloud Connector é PROIBIDA** para todo conector, fonte ou canal — a proibição é do **túnel** (que terminaria em subaccount da GA do provider), independentemente da natureza do dado (negócio ou telemetria). Não há exceção opt-in.
3. **S/4HANA integra exclusivamente via Event Mesh** (push, CloudEvents — ADR-0017). A fonte `S4_PRIVATE` **não pertence ao portfólio**: a porta S/4 é Event-Mesh-only e `S4_PRIVATE` é item de anti-catálogo do harvest, com este ADR como motivo. O código permanece no Sentinel, onde nasceu e onde o modelo de deployment o comporta.
4. **Não existe conector de monitoramento do próprio Cloud Connector** (`SCC_MONITOR`). A extensibilidade que ele representaria é entregue sem conexão externa nova, por dois mecanismos: o **registry de leitores** e o **watchdog de silêncio de fonte** — ausência de eventos esperados vira finding sintético, para qualquer conector. O [ADR-0028](ADR-0028-conectores-de-estado-transicao-e-heartbeat.md) permanece Proposta enquanto não houver fonte de estado sem túnel (candidata: `CALM`).
5. **Catálogo do [ADR-0027](ADR-0027-sistemas-como-ancora-de-fontes.md)**: não lista `CLOUD_CONNECTOR` como tipo de sistema nem `S4_PRIVATE` como fonte; `S4HANA` aponta apenas `S4_EVENTS` via Event Mesh; SuccessFactors/Ariba não entram como `planned` — permanecem apenas como exemplo de extensibilidade.
6. **Onde a proibição não alcança**: fontes por API outbound-internet com OAuth (`AUDITLOG`, `CF_EVENTS`, `IAS_CHANGELOG`, `CALM`, `CPI_MPL`) — sem túnel, seguem o ADR-0023; canal central e serviços por binding (ADR-0023 §4); modo avançado de arquivo no bucket do próprio cliente — custódia a favor do cliente, permanece.

## Alternativas rejeitadas

### Dois regimes no mesmo produto (multitenant + tier dedicado na GA do cliente)

- **Descrição:** manter o `S4_PRIVATE` gateado a um deployment dedicado do próprio CTX na GA do cliente (mesmo MTA, Cloud Connector no subaccount dele).
- **Motivo da rejeição:** dobraria a matriz de operação, teste e compliance de um único produto (dois modelos de deploy, dois runbooks, promessa comercial condicional "depende do modelo"); o nicho dedicado pertence ao Sentinel, cujo modelo de deployment o comporta sem custo novo no CTX.

### Manter `S4_PRIVATE` no multitenant com aceite de risco documentado

- **Descrição:** oferecer a fonte a quem assinasse termo de aceite do túnel + custódia.
- **Motivo da rejeição:** o aceite não remove o fato estrutural (rede interna do cliente conectada a GA de terceiro); vira atrito em toda negociação e risco reputacional em incidente, e compliance de empresa regulada veta de qualquer forma — feature construída para não ser ativada.

### `SCC_MONITOR` como exceção opt-in (telemetria GET-only)

- **Descrição:** permitir só o conector de saúde do Cloud Connector, sob opção explícita do cliente.
- **Motivo da rejeição:** a exceção reabriria exatamente o túnel que a regra existe para proibir; e sem `S4_PRIVATE` o conector perde o objeto que vigiava — custo de exceção sem valor remanescente.

## Consequências

### Positivas

- **Postura de conexão única e defensável em assessment**: nenhum túnel para a GA do provider, leitura no nível da conexão, S/4 só por eventos que o cliente escolhe emitir — a objeção de compliance vira argumento de venda.
- Portfólio simplificado: a porta S/4 é Event-Mesh-only, a extensibilidade de conectores não abre conexão externa nova e o catálogo do ADR-0027 é honesto por construção.
- O Sentinel tem papel de portfólio definido (oferta dedicada sob demanda) em vez de ser apenas referência funcional.

### Negativas e custos aceitos

- **Perda de profundidade S/4 no CTX**: SAL e change documents do ERP não entram pelo caminho pull — gap assumido; `CALM` (Integration & Exception Monitoring, OAuth, sem túnel) é o substituto parcial para visão operacional do S/4, condicionado à disponibilidade de um tenant Cloud ALM.
- A porta S/4 depende da **capacidade de emissão de eventos no sistema do cliente** (versão/add-on de event enablement) — pré-requisito de onboarding a documentar por tipo de sistema no catálogo.
- A oferta dedicada via Sentinel exigirá, quando demandada, um passe de empacotamento (instalável single-tenant na GA do cliente) — trabalho fora deste repositório, registrado aqui apenas como dependência de portfólio.

## Status

Aceita — 2026-08-10 *(aprovada pelo operador: "pode aprovar a ADR 29"; corpo inalterável daqui em diante — adendos só em Observações, README §4)*.

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.
