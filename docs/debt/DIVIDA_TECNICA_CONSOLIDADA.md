# Dívida Técnica — Registro Consolidado

Registro canônico e fonte de verdade de todas as DTs ativas do projeto: descrição completa, arquivos, decisões e histórico de cada uma.

**Status:** ativo — alimentado conforme PROMPTs e tarefas avulsas vão completando.
**View de trabalho priorizada:** [`DIVIDAS_PENDENTES.md`](./DIVIDAS_PENDENTES.md) (índice por criticidade; aponta para as seções daqui).
**Regras completas do ciclo de vida:** [`../process/DT_GUIDE.md`](../process/DT_GUIDE.md) — em especial os formatos de entrada (§6) e o checklist de fechamento (§8).

---

## Propósito

Centralizar as **DTs ativas** (findings em monitoramento + resíduos de PROMPTs executados que não foram resolvidos durante a entrega) num único ponto de leitura.

**Não é uma lista de bugs.** Bug ativo vai para incidente/issue. Aqui ficam: findings de execução, DTs estruturais (refactor não-trivial), DTs dependentes de gatilho, DTs bloqueadas por decisão, DTs de calibração/UX, DTs operacionais e DTs de documentação.

## Política de inclusão e ciclo de vida

Quando um PROMPT é concluído (par movido para [`../work/done/`](../work/README.md)):

1. Extrair a tabela FINDINGS E DÍVIDA TÉCNICA final do PROMPT.
2. Para cada resíduo: confirmar que **não** foi resolvido durante a execução; criar a entrada na seção de origem correspondente **e** a linha em [`DIVIDAS_PENDENTES.md`](./DIVIDAS_PENDENTES.md); se houver gatilho objetivo, documentá-lo de forma conferível.
3. Manter referência cruzada ao PROMPT de origem. Não duplicar entre seções — DT de origem dupla referencia ambas.

Quando uma DT é **resolvida**:

1. **Criar a entrada em [`DIVIDA_TECNICA_RESOLVIDA.md`](../work/done/DIVIDA_TECNICA_RESOLVIDA.md) primeiro** — data, o que mudou, `arquivo:linha` da guarda **e** do call site, teste discriminador. A entrada precisa **bastar sozinha**.
2. **Só então REMOVER** a entrada daqui **e** de `DIVIDAS_PENDENTES.md`. **Não se tacha — remove-se.** Nada de resolvido deve voltar para este documento — e nada de resolvido deve **ficar** neste documento.
3. Se fechou **em parte**: registrar o fechamento lá **e** manter aqui uma entrada **reescrita, reduzida ao resíduo real**, marcada `⚠️ PARCIAL`.
4. Antes de remover, **confirmar por `grep` do ID** que existe contrapartida na RESOLVIDA; depois de remover, o `grep` em `docs/debt/` devolve 0 ocorrências.

**Marcador `[⏸️ represada]`:** DT que só aciona sob gatilho externo continua **aqui, aberta e com o texto intacto** (este é o registro canônico), ganha o marcador na linha e sai da view de trabalho — a condição de disparo conferível fica em [`DIVIDAS_REPRESADAS.md`](./DIVIDAS_REPRESADAS.md).

**IDs:** `DT-<DOMINIO>-<N>` ou `DT-<DOMINIO>-<SLUG>` — imutáveis; ver [`DT_GUIDE.md §3.3`](../process/DT_GUIDE.md).

---

## Índice por origem

| Seção | Origem | Status | DTs ativas |
|---|---|---|---|
| [§2](#2--f1--saas-multitenant-prompt_ctx_saas_mtxs) | F1 / SaaS multitenant (PROMPT_CTX_SAAS_MTXS) | ativa | 1 (represada) |
| [§3](#3--f2--modelo--motor-prompt_ctx_modelo_motor) | F2 / Modelo + motor (PROMPT_CTX_MODELO_MOTOR) | ativa | 1 (⛔ decisão) |
| [§8](#8--f7--ui-e-work-zone-prompt_ctx_ui_workzone) | F7 / UI e Work Zone (PROMPT_CTX_UI_WORKZONE) | ativa | 3 |
| [§9](#9--listagem-de-destinations-achado-em-revisão-adversarial) | Listagem de destinations (achado em revisão adversarial) | ativa | 1 |

## §2 — F1 / SaaS multitenant (PROMPT_CTX_SAAS_MTXS)

### [F1] DT-CTX-PURGE-QUEUE-01 — purge-sweep em `setInterval`; migrar para a fila única de jobs `[⏸️ represada]`

- **Tipo:** Estrutural com gatilho (dependência de entrega futura)
- **Arquivos afetados:** `mtx/sidecar/lib/lifecycle.js` (`startSweepTimer`/`purgeSweep`), `mtx/sidecar/server.js`
- **Contexto:** o expurgo pós-grace roda em `setInterval` in-process no sidecar (boot+90 s, depois 6/6 h; knobs em [docs/runtime/lifecycle.md](../runtime/lifecycle.md)). Idempotente e seguro com `instances: 1`, mas fora da fila única de jobs que o ADR-0016 prescreve — duplicar a lib de claim/lease/fencing agora, antes de a F3 entregá-la, violaria o próprio ADR.
- **Impacto / Risco:** aceitável em DEV e com sidecar de instância única; escalar o sidecar horizontalmente ANTES da migração criaria corrida de sweep (mitigada pela idempotência das transições, mas sem claim atômico).
- **Gatilho (conferível) — REESCRITO em 2026-08-08:** ~~`ls docs/work/done/PROMPT_CTX_FILA*.md`~~ (glob nunca casaria: o par da F3 chama-se `PROMPT_CTX_JOB_ORCHESTRATION`). Novo gatilho **VERIFICÁVEL**: existir mecânica de fila aplicável a operações de **provider** — hoje não existe. Concretamente: `grep -rn "job-queue" mtx/sidecar/` → ≥1 hit, **ou** decisão registrada de criar fila de provider.
- **Reavaliação na entrega da F3 (2026-08-08): o gatilho NÃO dispara.** A fila entregue é **por tenant** — `Jobs` vive no container de cada assinante e o worker a percorre com `cds.tx({tenant})`. O purge-sweep é operação de **provider**: roda no sidecar, lê `Tenants` do container do provider e chama `DeploymentService` para deletar containers — não há tenant onde enfileirar esse job, e criar fila de provider só para ele seria uma segunda mecânica (violaria o ADR-0016 tanto quanto duplicar a lib). A DT permanece represada, com o texto acima corrigido.
- **Origem:** [PROMPT_CTX_SAAS_MTXS](../work/done/PROMPT_CTX_SAAS_MTXS.md) ETAPA 3/8 (2026-08-07) · reavaliada em [PROMPT_CTX_JOB_ORCHESTRATION](../work/done/PROMPT_CTX_JOB_ORCHESTRATION.md) ETAPA 11 (2026-08-08)

## §3 — F2 / Modelo + motor (PROMPT_CTX_MODELO_MOTOR)

### [F2] DT-CTX-TIER-FLOOR-01 — ⛔ AGUARDANDO DECISÃO — piso de cadência por tier não aplicado (só o piso absoluto)

- **Tipo:** Gap funcional com gatilho (dependência de infraestrutura de outra frente)
- **Arquivo afetado:** `srv/service.js` — guarda de cadência no `before CREATE/UPDATE Sources` (bloco `PENDENTE-CONSUMIDOR(F8)` no ponto exato onde o piso do tier entraria)
- **Contexto:** o PLAN §P6 previa `piso efetivo = max(15, MIN_SCAN_MINUTES do tier)`. Entregue: o **piso absoluto do produto (15 min)** + teto (1440) + `overlap ≤ intervalo`, todos com 400 tipado e provados por TC-CTX-3 e mutação M3. O piso **por tier** ficou de fora: `MIN_SCAN_MINUTES` vive em `TenantSettings` no container do PROVIDER, e o `srv` não tem leitor da plataforma — construí-lo agora seria infraestrutura sem consumidor além deste guard (invariante 11 do `AGENTS.md`).
- **Impacto / Risco:** um tenant de tier restrito (ex.: FREE com piso 60 min) pode configurar cadência de 15 min. Risco de custo/quota, não de correção nem de isolamento; o limite inferior absoluto do produto continua protegido.
- **Gatilho (conferível) — REESCRITO em 2026-08-08:** o texto anterior (`grep -rn "platform-conn\|TenantSettings" srv/` → ≥1 hit) era **defeituoso**: casava com `srv/lib/tenant-settings-registry.js`, que existe desde a F1 — ou seja, "disparava" desde antes de nascer. Novo gatilho **VERIFICÁVEL**: `grep -n "listTenantSettings\|MIN_SCAN_MINUTES" srv/lib/platform-reader.js` → ≥1 hit (o leitor passa a expor os **settings por tenant**, não só a lista de tenants).
- **Reavaliação na entrega da F3 (2026-08-08): dispara PARCIALMENTE — mantida represada, com o resíduo reduzido.** A F3 entregou metade da infraestrutura: `srv/lib/platform-reader.js` lê o container do provider a partir do `srv` e já traz `Tenants.plan` (o tier). Falta o outro lado, e ele **não é** linha de código solta:
  1. o piso do tier vem de `TenantSettings` (override por tenant), que o leitor ainda não consulta — hoje ele projeta `tenantId/subdomain/plan`;
  2. o guard vive no caminho de request (`before CREATE/UPDATE Sources`, `srv/service.js:111`), então aplicar o piso exige **leitura cross-container por requisição** — com cache e, sobretudo, uma decisão de **fail-open × fail-closed** quando a plataforma estiver indisponível (recusar a criação de fonte porque o provider oscilou é pior que aplicar só o piso absoluto). Essa decisão é o que a DT está segurando, e ela pertence à frente de tiers/quotas, com o resto do enforcement (nº de fontes, retenção, quotas).
- **GATILHO DISPAROU (2026-08-14, entrega da retenção) — a DT sai de REPRESADAS e passa a AGUARDAR DECISÃO.** `grep -n "listTenantSettings" srv/lib/platform-reader.js` → hit: o leitor agora expõe os **settings por tenant**, que era exatamente a condição registrada. A infraestrutura que faltava existe e está em uso — `retention.schedule` a consome no WORKER, com `clampSetting` normalizando faixa e tier.
- **Resíduo reescrito ao que de fato falta (o item 1 morreu; sobra o item 2, que é uma DECISÃO, não código):** aplicar o piso por tier exige lê-lo no **caminho de REQUEST** (`before CREATE/UPDATE Sources`), e isso significa leitura cross-container por requisição — com cache e, sobretudo, com uma escolha de **fail-open × fail-closed** para quando a plataforma estiver indisponível. Recusar a criação de fonte porque o container do provider oscilou é pior que aplicar só o piso absoluto; aceitar sempre é não ter piso de tier. **Quem decide:** produto + arquitetura, junto com o resto do enforcement de tier (nº de fontes, quotas) — a frente de tiers/quotas. Nota de precedente: no worker a escolha já foi feita e é **fail-safe para janelas DEFAULT** (sem plataforma, valem os defaults do tier — nunca "sem retenção"); o caminho de request pode ou não seguir a mesma linha, e é isso que precisa ser decidido.
- **Origem:** [PROMPT_CTX_MODELO_MOTOR](../work/done/PROMPT_CTX_MODELO_MOTOR.md) ETAPA 3 (2026-08-07) · reavaliada em [PROMPT_CTX_JOB_ORCHESTRATION](../work/done/PROMPT_CTX_JOB_ORCHESTRATION.md) ETAPA 11 (2026-08-08) · **gatilho disparado e resíduo reduzido em [PROMPT_CTX_RETENCAO_DADOS](../work/done/PROMPT_CTX_RETENCAO_DADOS.md) ETAPA 12 (2026-08-14)**

## §7 — Ciclo de vida de tenant (achado em operação)

*Sem DT ativa — as desta origem estão em [`../work/done/DIVIDA_TECNICA_RESOLVIDA.md`](../work/done/DIVIDA_TECNICA_RESOLVIDA.md).*

## §8 — F7 / UI e Work Zone (PROMPT_CTX_UI_WORKZONE)

### [F7] DT-CTX-SOURCE-UNIQUE-INERTE-01 — ⚠️ PARCIAL — guarda de unicidade de `Sources.destinationName` implementada; falta a prova pelo rito

- **ID:** DT-CTX-SOURCE-UNIQUE-INERTE-01
- **Tipo:** Guarda inerte (origem); resíduo = prova por teste discriminador + trava anti-inerte
- **Severidade:** 🟠 Média
- **O que JÁ existe (mecanismo, ainda não provado):** a anotação `@assert.unique` de elemento foi REMOVIDA (comentário-lápide logo acima de `destinationName`, em `entity Sources` — hoje `db/schema.cds:152-153`) e a guarda existe com call site — `recusaDestinationRepetida` em `srv/service.js:353-380`, chamada na primeira linha do `before(['CREATE','UPDATE'], Sources)` em `srv/service.js:394`, rejeitando com `sourceDestinationTaken`. Mesmo limite TOCTOU da guarda de `Systems`, registrado no código.
- **Resíduo (o que fecha a DT, e só ele):** (1) teste discriminador — dois CREATE com a mesma destination ⇒ 2º recusado; provado por mutação (falha com a guarda removida); (2) varredura anti-inerte — teste que proíba `@assert.unique` na forma de ELEMENTO no schema (hoje 0 formas de elemento; as de ENTIDADE são as de `RuleMatrices.name`, `MatrixNotificationTargets.addressInMatrix`, `Events.idempotency` e `Findings.eventRuleMatrix` — âncora nominal, porque a linha muda; a trava impede regressão); (3) fecho pelo rito — DoD de 3 portas + entrada na RESOLVIDA citando guarda E call site.
- **Onde fecha:** item C4 de [PLAN_CTX_GUARDS_COBERTURA](../work/PLAN_CTX_GUARDS_COBERTURA.md), que executa depois desta reescrita.
- **Desfecho técnico do TOCTOU (2026-08-14, PROMPT_CTX_GUARDRAILS_CUD G2 — a entrada NÃO muda de registry, só registra o fato):** a janela TOCTOU descrita no resíduo está **fechada** — `db/schema.cds:151` ganhou `@assert.unique: { destination: [destinationName] }` (forma de ENTIDADE, a que chega ao DDL) por decisão do [ADR-0030](../architecture/adr/ADR-0030-unicidade-de-identificadores-naturais-constraint-x-politica.md), e o service passou a **persistir** `destinationName` com trim (sem isso, `' d1 '` e `'d1'` seriam linhas distintas para a constraint). Provado por `TC-GRD-12(c)` em `test/integration/test-cud-guardrails.js`: o INSERT em nível de banco duplicado — o caminho que **não** passa pelo pré-check — é recusado pelo driver e classificado por `isUniqueViolation`. O DDL gerado confirma: `CONSTRAINT mav_context_Sources_destination UNIQUE (destinationName)` (diff de `cds compile db --to sql`). **Pré-condição de dados conferida (2026-08-14):** a contagem de duplicatas de `destinationName` rodou contra o DEV pelo runbook §4 e devolveu **0 duplicatas** no único container de tenant com o modelo do app (`90ea880a-…9715`, 1 fonte no total) — a constraint sobe sem risco de falhar o `cds upgrade`. Registro completo na [RESOLVIDA §7](../work/done/DIVIDA_TECNICA_RESOLVIDA.md). **O resíduo desta DT continua sendo o do rito** (teste discriminador do caminho de service + trava anti-`@assert.unique`-de-elemento + fecho pelo C4), inalterado.
- **Data:** 2026-08-10 (origem) · reescrita ao resíduo em 2026-08-11 · desfecho técnico do TOCTOU registrado em 2026-08-14

### [F7] DT-CTX-REVERT-PACK-GUARD-01 — `revertRule` é um terceiro escritor de conteúdo gerenciado

- **Tipo:** Gap de guarda (mesma família da DT-CTX-UPSERT-PACK-GUARD-01, fechada)
- **Arquivo afetado:** `srv/service.js` — action `revertRule`
- **Contexto:** ao fechar a DT-CTX-UPSERT-PACK-GUARD-01 (imutabilidade do conteúdo gerenciado valendo no PATCH **e** na action `UpsertSimpleRule`), a triagem mediu um TERCEIRO caminho que escreve `field/operator/value/criticality`: `revertRule`, que hoje só checa `baselineProtected`. Republicar uma versão anterior de uma regra `origin='PACK'` reescreve conteúdo gerenciado sem passar pela guarda.
- **Impacto / Risco:** menor que o da action (revert republica um snapshot que já foi do pack, não um valor arbitrário do cliente), mas é o mesmo invariante do [ADR-0022](../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) valendo em 2 de 3 superfícies.
- **O que precisa ser feito:** **decidir primeiro** — "reverter regra PACK a uma versão anterior **do próprio pack** conta como customização?" Se sim, o mesmo `recusaConteudoManaged` cobre o caminho; se não, a guarda precisa distinguir versão de origem PACK de versão de origem USER. Sem essa decisão, o fix pode quebrar um caminho legítimo de recuperação.
- **Origem:** triagem de DTs prontas durante [PROMPT_CTX_I18N_BACKEND](../work/done/PROMPT_CTX_I18N_BACKEND.md), 2026-08-16

### [F7] DT-CTX-I18N-BACKEND-01 ⚠️ PARCIAL — resíduo de i18n do backend (notificação, trilha, detalhes dinâmicos)

- **Tipo:** Cobertura incompleta de idioma (o grosso foi entregue)
- **Estado (2026-08-17):** as frentes 1 e 3 foram **entregues e validadas em runtime no DEV** por [PROMPT_CTX_I18N_BACKEND](../work/done/PROMPT_CTX_I18N_BACKEND.md): os bundles `_i18n/messages{,_pt,_en}.properties` existem com 59 chaves (42 códigos + 17 fragmentos `detail_*`), `buildError` resolve pelo bundle com fallback ao mapa embutido, os 16 call sites de `{detail}` viraram `msg('detail_*')` e o texto de content pack é servido no locale do request. Em 2026-08-17 o idioma canônico passou de pt para **inglês** ([ADR-0032](../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md), que substitui o ADR-0031): o padrão do produto e o gravado no banco são `en`, o português segue de primeira classe e é por ele que a resolução é exercitada. No droplet do DEV, `cds.tx({locale})` devolve inglês/português/allowlist corretamente. Detalhe, mutações e a prova de runtime na [RESOLVIDA §11](../work/done/DIVIDA_TECNICA_RESOLVIDA.md).
- **Resíduo REAL (é só isto que sobra):** (a) **digest/e-mail** — o renderer monta o texto no idioma do produto e o destinatário não tem locale modelado; exige decisão de produto ("idioma de quem recebe" é do tenant, do usuário ou da matriz?) e por isso não entrou; (b) `Jobs.lastError` — texto de exceção gravado como veio; (c) a marca `[TRUNCADO]` do Excel de evidência; (d) notas de `RuleVersions` escritas pelo `pack-sync`; (e) os `detail` **dinâmicos** de `rule-evaluator.js`/`content-packs.js`, que nascem de mensagem de exceção e não de chave.
- **Impacto / Risco:** menor que o original — a superfície que o cliente vê na tela (erros de API e texto de regra/matriz/pack) já responde ao `Accept-Language`. O resíduo aparece em e-mail e em trilha, não no fluxo interativo.
- **O que precisa ser feito:** derivar `PLAN_CTX_I18N_NOTIFY` **depois** da decisão de produto sobre idioma do destinatário; os itens (b)–(e) entram junto, por serem do mesmo eixo (texto que nasce fora de request).
- **Origem:** [PROMPT_CTX_UI_WORKZONE](../work/done/PROMPT_CTX_UI_WORKZONE.md) F18 (2026-08-10); reduzida ao resíduo por [PROMPT_CTX_I18N_BACKEND](../work/done/PROMPT_CTX_I18N_BACKEND.md) em 2026-08-16

### [F7] DT-CTX-WZ-SERVING-01 — serving da federação Work Zone bloqueado no managed approuter [⏸️ represada]

- **Tipo:** Dependência de terceiro (SAP) — configuração nossa completa e conforme os guias.
- **Sintoma:** no Work Zone do assinante os tiles aparecem, o intent resolve e o iframe autentica via IAS, mas o carregamento dos arquivos do app falha — `404` em `/<app-host-guid>.mavctxengine.<app>/~<deployId>~/Component.js` (rota inexistente no managed approuter) e `500 Invalid VCAP credentials for business service: html5-apps-repo part is missing` na rota `/<solução>.<app>/` (Error Log do Site Manager).
- **O que está comprovadamente correto** (matriz completa no [dossiê do incidente](../operations/incidents/2026-08-14-workzone-federation.md)): apps publicados no app-host com `sap.cloud.service`/`public`; CDM íntegro (endpoint 200, 12 entidades); assinatura com as 3 dependências e clones provados por token no tenant do assinante; canal validando 7/7; trust OIDC com Domain nas duas subaccounts; trusted domains no BTP e no IAS; instance destinations e CSP conforme o cenário de referência (partner-reference-application). Experimentos controlados descartaram id com hífen (rename com grupo de controle) e `sap.cloud` fora do root.
- **Hipóteses em aberto:** defeito/limitação no elo canal→serving do Work Zone para business solutions, instabilidade da plataforma, ou restrição da global account tipo BUILD.
- **Caminho:** chamado SAP ou tópico no SAP Community (texto pronto no fecho do dossiê); reteste barato: `curl https://mav-context-engine-dev.launchpad.cfapps.us10.hana.ondemand.com/mavctxengine.ctxonboarding/manifest.json` — deixar de responder 404/500 é o gatilho.
- **Não impeditiva:** o acesso oficial ao produto é o approuter customizado (fallback standalone do ADR-0013, runbook §8.2), funcionando de ponta a ponta. O ambiente de federação (canais, destinations, sites nas duas subaccounts) fica montado para reteste.
- **Origem:** decisão do operador em 2026-08-14 ao fechar a DT-VALIDATION-RUNTIME-PENDING-02 (registro na [RESOLVIDA §5](../work/done/DIVIDA_TECNICA_RESOLVIDA.md)).

### [F7] DT-CTX-CHECKDEST-RUNTIME-01 — três camadas de checkSourceDestination sem observação em runtime

- **Tipo:** Validação de runtime pendente (herdada da DT-VALIDATION-RUNTIME-PENDING-02; ato do operador).
- **O que falta observar:** `POST /main/checkSourceDestination` com `{"destinationName":"Central_Audit_Log_Service"}` e token do assinante — uma vez com a destination sadia (`{"ok":true,"stage":"CREDENTIAL","connectorType":"AUDITLOG"}`) e outra com o `clientSecret` adulterado no cockpit do consumer (`{"ok":false,"stage":"CREDENTIAL","code":"source_check_read_failed"}` com `HTTP 401` na message), exibida inline no passo Fonte do wizard com "testar de novo". A camada 3 é uma chamada de rede que nenhuma suíte executa — é ela que dá valor à ação.
- **Bloqueador:** exige sessão de usuário no navegador (o approuter recusa `client_credentials`) e uma destination de teste que possa ser quebrada e restaurada de propósito — atos do operador.
- **Origem:** resíduo da DT-VALIDATION-RUNTIME-PENDING-02, decisão do operador em 2026-08-14.

## §9 — Listagem de destinations (achado em revisão adversarial)

### [F7] DT-CTX-DESTLIST-TOKEN-SPLIT-01 — a guarda de tenant não vincula o token que a listagem realmente usa

- **Tipo:** Defeito de isolamento (guarda prova uma coisa, a operação executa com outra)
- **Severidade:** 🔴 Alta
- **Arquivo afetado:** `srv/lib/destinations.js` — `listSourceCandidates`, o par `assertTenantToken` (:399) × `lookupAll({ ...opts, useCache: false })` (:401)
- **Contexto:** a guarda existe para impedir que a listagem de destinations do picker de fontes caia na subaccount do **provider** (finding F1 do ADR-0023, medido no DEV). Mas guarda e operação fazem **duas aquisições de token independentes, com política de cache oposta**:
  - **guarda** — `serviceTokenFor` → `connectivity.serviceToken('destination', {jwt})`; o SDK aplica `useCache: true` por default (`token-accessor.js:25-29`) e devolve do `clientCredentialsTokenCache` (TTL 5 min). A guarda pode ser satisfeita por um token cunhado minutos antes.
  - **listagem** — `lookupAll` passa `useCache: false`, forçando uma troca NOVA. Em `destination-accessor.js:105-106` o caminho é `(await getSubscriberToken(options))?.serviceJwt || (await getProviderServiceToken(options))`: quando a troca do assinante falha, `get-subscriber-token.js:41-44` **engole com `logger.warn`** e devolve `undefined` — e o `||` cai no token do **PROVIDER**.
  - O produto não re-checa nada depois: `destinations.js:404-417` só filtra por `MAV.connectorType` e projeta `{name, connectorType, available}`.
- **Evidência (reproduzida ponta a ponta em 2026-08-14, contra o SDK REAL — única falha injetada foi a resposta do XSUAA; `serviceToken`+cache, `getSubscriberToken`, o `||`, `getProviderServiceToken`, `fetchDestinations` por HTTP e o `listSourceCandidates` do produto são código de produção):** com a troca do assinante saudável, o tenant `cliente-abc` recebe `[{"name":"s4-do-cliente-abc",…}]`; passando a troca do assinante a falhar, **sem nenhum erro e com HTTP 200** o mesmo tenant recebe `[{"name":"mav-ctx-auditlog-mgmt","connectorType":"AUDITLOG","available":true}]` — destination do provider. A guarda não chegou a ir ao XSUAA nessa segunda rodada (cache hit) e **passou**.
- **Gatilho realista (corrigido na refutação — o gatilho ingênuo estava errado):** 429/5xx genéricos atingiriam também `getProviderServiceToken` (mesmo binding, mesmo `useCache:false`) e a chamada **lançaria**, sem vazar. O gatilho real é **assimétrico, escopado ao assinante**: (a) o circuit breaker do SDK é por tenant — `circuitBreakerKeyBuilder({uri, tenantId}) => uri::tenantId` (`resilience/dist/circuit-breaker.js:35-36`), então o breaker do assinante abre (volumeThreshold 10, resetTimeout 30 s) enquanto o do provider segue fechado, e por 30 s **toda** listagem cai no provider com a guarda ainda servida pelo cache de 5 min; (b) XSUAA recusando o `zid` do assinante (propagação de subscribe/unsubscribe) sem afetar o grant do provider.
- **Corroboração histórica:** [PROMPT_CTX_UI_WORKZONE](../work/done/PROMPT_CTX_UI_WORKZONE.md) registra a medição no DEV em que a listagem trouxe `mav-ctx-auditlog-mgmt` como se fosse candidata a fonte do cliente — isto é, a destination do provider tem contrato `MAV.*` e passa pelo filtro.
- **Por que a suíte verde não pega:** `test/lib/test-authz.js` TC-F7-7a…7c4 sempre substitui `_setServiceToken` **e** `_setListLookup` de forma **coerente**. O par que quebra (guarda OK + listagem no provider) é **inexprimível** com os hooks atuais, porque nada liga o token provado ao `lookupAll`.
- **O que precisa ser feito:** a guarda passa a **devolver** o token que provou e a listagem passa a **usá-lo**, em vez de deixar o SDK adquirir um segundo token com degrau de provider. `fetchDestinations` é exportado em `@sap-cloud-sdk/connectivity/internal` e **lança** em falha (`destination-service.js:82-85`) — não existe fallback de provider nesse caminho. Manter o `delete d.authTokens` que o acessor de alto nível fazia. Teste discriminador que isso torna possível: `_setListLookup` assertar que `opts.token` recebido é **exatamente** o devolvido por `_setServiceToken`, e falhar se `lookupAll` for chamado sem `token`. Mitigação inferior (se não se quiser a entrada `/internal`): trocar `useCache: false` por `true` em `:401` — não amarra de fato, só encurta a janela.
- **Fora do escopo de onde foi achada:** descoberta na revisão adversarial do [PROMPT_CTX_QUALIDADE_ESTATICA](../work/done/PROMPT_CTX_QUALIDADE_ESTATICA.md), cujo escopo estava fechado nos itens A1–A4 do health-check (premissa P2). O defeito é **anterior** àquela entrega — as linhas `:399-401` são o desenho original da F7; a entrega só trocou a mensagem de log do ramo vizinho. Corrigir aqui exigiria dependência nova, redesenho de `lookupAll` e validação de runtime própria contra o BTP: é PLAN próprio.
- **Origem:** revisão adversarial de 2026-08-14 (4 lentes independentes, 16 alegações, 3 sobreviventes), durante a execução do PROMPT_CTX_QUALIDADE_ESTATICA
