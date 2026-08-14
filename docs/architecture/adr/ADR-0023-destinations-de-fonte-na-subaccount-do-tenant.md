# ADR-0023 — Destinations de sistema-fonte vivem na subaccount do TENANT (substitui ADR-0019)

Cada assinante cadastra as destinations das próprias fontes na própria subaccount; o produto as resolve tenant-aware (`iss`/JWT), com fallback ao provider PROIBIDO para fontes.

## Contexto

O [ADR-0019](archived/ADR-0019-fontes-via-btp-destinations.md) acertou o essencial — conexão de fonte vive **exclusivamente** em BTP Destination, com contrato `MAV.*`, sem tela nem custódia de credencial no produto — mas errou a **localização**: fixou a destination na subaccount do **provider**, rejeitando a alternativa por tenant com uma justificativa factualmente incorreta ("consumo cross-subaccount exige infraestrutura de confiança adicional por cliente"). O Destination Service é **nativamente multitenant**: uma app SaaS com XSUAA `tenant-mode: shared` (que este produto tem desde a F1) resolve destinations mantidas **na subaccount do subscriber** passando o contexto do tenant (`jwt` da requisição ou `iss` com o subdomínio) — e a referência (Sentinel) operou exatamente esse modelo em produção, inclusive com guarda explícita contra fallback ao provider (`requireSubscriberContext`).

O operador identificou o defeito em 2026-08-08, após F4/F5 em runtime: *"o cadastro de sistemas-fonte é feito POR TENANT — cada tenant busca na própria subaccount subscribed as destinations"*. Quatro fatos sustentam a correção:

1. **O dado da fonte é por subaccount.** O Audit Log, o IAS e o CF que o cliente quer vigiar são os da subaccount/paisagem DELE — a credencial de leitura só pode nascer lá. No modelo do ADR-0019, o smoke da F4 leu o audit log **do provider** como se fosse do tenant: adequado como teste, impossível como produto.
2. **Self-service**: destination no provider transforma todo onboarding de fonte em ato do operador MAV — incompatível com o P7 (valor em minutos, trial self-service). O ADR-0019 registrou isso como custo aceito; com N clientes é insustentável.
3. **Custódia e raio de dano**: credenciais dos sistemas de TODOS os clientes numa subaccount que os clientes não governam (não veem, não rotacionam, não revogam) — inaceitável em assessment, e um único comprometimento expõe todos.
4. **Cloud Connector (F4b)**: conecta-se a uma subaccount. No modelo antigo, o on-premise do cliente teria que se conectar à subaccount da MAV, junto de outros clientes; no modelo por tenant, conecta-se à subaccount do próprio cliente — o padrão SAP.

## Decisão

Adotamos **destinations de sistema-fonte na subaccount do ASSINANTE**, resolvidas tenant-aware:

1. **Cadastro**: o cliente cria as destinations das suas fontes (Audit Log da subaccount dele, S/4, IAS, CPI, …) **na própria subaccount subscrita**, pela tela padrão do cockpit — que ele acessa e governa. O contrato `MAV.*` (`MAV.connectorType` etc.) permanece o do ADR-0019, inalterado.
2. **Resolução tenant-aware**: o ponto único (`srv/lib/destinations.js`) resolve com o contexto do tenant — `jwt` quando houver requisição; `iss` (subdomínio do subscriber, que o `platform-reader` já projeta) nos workers. A instância `destination/lite` do provider é o veículo; as ENTRADAS lidas são as do subscriber.
3. **Fallback ao provider é PROIBIDO para fontes** (guarda estrutural + teste proibitivo): destination de fonte não encontrada no tenant → erro tipado, nunca leitura de uma destination homônima do provider — ler a fonte de outro contexto seria vazamento. (Mesma guarda que a referência operava.)
4. **O que permanece no provider** (exceções nomeadas): o **canal central de notificação** (`SMTP_MAIL` — ADR-0006 §1, default zero-config; canais próprios do tenant são o modo avançado/F5b, que resolve tenant-aware pela mesma mecânica) e os **serviços consumidos por binding** (HANA/service-manager, XSUAA, ALS, Object Store). Conteúdo managed (packs) segue built-in (ADR-0022).
5. **Escopo**: vale para toda fonte de ingestão (pull e push/F4b — o Cloud Connector do cliente conecta na subaccount DELE). A UI (F7) lista as destinations **do tenant** filtradas por `MAV.connectorType` — sem tela de cadastro, como antes.

**Migração (DEV)**: a fonte de teste atual aponta para destination no provider; ao implementar, o operador recria a destination na subaccount do consumer de teste e a fonte passa a ler o audit log **do consumer** — que é, aliás, a primeira validação honesta do produto real.

## Alternativas rejeitadas

### Manter destinations de fonte no provider (ADR-0019 §1)

- **Descrição:** o modelo vigente até esta data.
- **Motivo da rejeição:** os 4 fatos do Contexto — dado por subaccount (o produto leria o ambiente errado), onboarding sem self-service, custódia/raio de dano invertidos, Cloud Connector inviável. A premissa técnica da rejeição original ("exige infraestrutura adicional") é falsa: a resolução por subscriber é nativa do Destination Service com o XSUAA shared existente.

### Espelhar credenciais do cliente em tabela/keystore do produto

- **Descrição:** cliente informa credenciais numa API do produto; o produto as guarda e usa.
- **Motivo da rejeição:** recria a segunda superfície de cadastro e a custódia de credencial que o ADR-0019 corretamente eliminou — piora as duas coisas que ele acertou.

### Uma instância de Destination service POR tenant (binding dedicado)

- **Descrição:** provisionar `destination/lite` em cada subaccount subscrita e criar bindings dinâmicos.
- **Motivo da rejeição:** infraestrutura por tenant sem necessidade — a resolução multitenant da instância única do provider já lê as entradas do subscriber; bindings dinâmicos por tenant adicionariam gestão de credencial que o modelo nativo dispensa.

## Consequências

### Positivas

- O produto passa a ler **os ambientes do cliente** — o que ele vende — com onboarding self-service (cliente cadastra a fonte no próprio cockpit e cria a `Source` apontando para ela).
- Custódia correta: credencial nasce, roda e morre na conta do cliente; rotação/revogação sem tocar a MAV; isolamento por assinatura também na camada de conexão.
- F4b destravada do jeito certo: Cloud Connector do cliente na subaccount do cliente.
- O harvest já contém o padrão pronto (`iss`/`requireSubscriberContext` do conector da referência) — a adaptação da F4 o removeu por obediência ao ADR-0019 e agora o restaura.

### Negativas e custos aceitos

- **Retrabalho da F4** (aceito e pequeno): `destinations.js` ganha contexto de tenant, o executor SCAN passa o subdomínio (o `platform-reader` já o fornece), e a guarda anti-fallback vira teste proibitivo — frente própria de código, com migração da destination de teste para o consumer.
- Diagnóstico de fonte passa a depender do cockpit do CLIENTE (a MAV não vê a destination dele) — o produto compensa com erros tipados que apontam o campo (`destination_not_found`/`destination_missing_contract` já existem) e com a doc de onboarding por conector.
- Suporte guiado: instruir o cliente a cadastrar (doc + UI F7 com filtro) em vez de fazer por ele.

## Status

Aceita — 2026-08-08 *(aprovada pelo operador: "aprovo a 23"; a remoção física do ADR-0019 segue a política de limpeza de documentos vivos, executada pelo PLAN de correção de arquitetura)*.

## Observações

- **2026-08-10** — Esclarecimento de leitura + adendo de regra ([ADR-0029](ADR-0029-escopo-multitenant-only-sem-cloud-connector.md)): a frase "credencial nasce, roda e morre na conta do cliente" vale no plano **administrativo** (a subaccount que o assinante governa no cockpit), mas no modelo partner-managed essa subaccount vive **dentro da global account da MAV** — a posse última é do provider, e um GA Admin pode se re-conceder acesso. A promessa de custódia é integral apenas quando a subaccount está em GA do próprio cliente — cenário fora deste produto (a oferta dedicada é o Sentinel/projeto apartado). Consequências práticas: material de assessment **não deve sobre-prometer** custódia; e o fato 4 do Contexto (Cloud Connector conectando "à subaccount do próprio cliente") ficou sem efeito — o ADR-0029 proibiu qualquer conexão por túnel, porque mesmo "a subaccount dele" está em GA do provider.
