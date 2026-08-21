# PLAN — F8a: medição completa, tier real no caminho de escrita e upgrade sem reprovisionar

**TL;DR:** Entrega a **fundação medida** da F8 ([ROTEIRO §4.9](../../ROTEIRO_IMPLEMENTACAO.md), [master §8](../PLAN_CTX_MASTER.md)): o `plan` da assinatura — hoje gravado `'FREE'` fixo e lido por ninguém no caminho de escrita — passa a **decidir** a cota do tier gratuito (`MAX_SOURCES`) e o piso de cadência (`MIN_SCAN_MINUTES`); o metering deixa de ser parcial (ganha varreduras, eventos normalizados e o repasse do `AUDIT_TRAIL` — P15); e a mudança de plano vale **sem reprovisionar** o container. Resultado observável (TC-CTX-19): tenant FREE cria a 1ª fonte e a 2ª é recusada com erro tipado; `UPDATE` do plano faz a mesma requisição passar, sem tocar em container nem em assinatura; `ConsumptionCounters` do período mostra as 5 métricas se movendo. **A camada comercial de crédito ([ADR-0021](../../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md): pesos versionados, saldo, teto, degradação) é a frente seguinte (F8b) e depende destes contadores existirem — não se precifica o que não se mede.**
**Status:** Executado *(aprovado, executado e validado em runtime em 2026-08-19 — ver nota de fecho abaixo)*
**Dependências:** F1 ([PLAN_CTX_SAAS_MTXS](PLAN_CTX_SAAS_MTXS.md) — `Tenants`/`TenantSettings`/hooks; **P7: zero dado de plataforma no container do tenant**) · F4 ([PLAN_CTX_INGESTAO](PLAN_CTX_INGESTAO.md) — executor SCAN, ponto de medição) · F6 ([PLAN_CTX_EVIDENCIA](PLAN_CTX_EVIDENCIA.md) — `ConsumptionCounters` e `bumpCounter`) · F6b ([PLAN_CTX_ARQUIVO_RETENCAO](PLAN_CTX_ARQUIVO_RETENCAO.md) — 2º consumidor de `bumpCounter`, `ARCHIVE_RETENTION_DAYS` como 1º knob de tier com efeito) · [ADR-0021](../../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md) (**crédito é a unidade comercial única e o limitador de capacidade** — trava o que esta frente pode e não pode limitar, §0 P7 e §3.2) · [ADR-0011](../../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md) §4 (contadores de IA separados dos de plataforma; ordem de degradação — consumida pela F8b) · [ADR-0018](../../architecture/adr/ADR-0018-auditoria-via-cap-audit-logging.md) (trilha oficial no ALS; a medição do §3.4 **observa**, nunca chama a API do ALS à mão).
**Escopo:** Service (`srv/lib/tenant-plan.js` **NOVO**, guards de `Sources`, medição do ALS) · Worker/Connectors (2 contadores no fecho do SCAN) · Sidecar (plano vindo do callback + trilha da mudança) · Erros + i18n · Docs de API, runbook e registro de parâmetros. **Sem app UI5** (§9 removida: o upgrade self-service desta entrega é o **efeito** da mudança de plano; a tela de plano/consumo é da F7+ e não tem contrato estável ainda). **Fora de escopo (declarado, e é a maior parte do charter §4.9):** publicação no SAP Business Accelerator Hub, certificação ICC, listagem na SAP Store e montagem do tenant demo — **atos externos do operador, pós-gate** ([ROTEIRO §7.6](../../ROTEIRO_IMPLEMENTACAO.md)); OpenAPI de IA (nasce na IA-F1); contador `aiTokens` (nasce na **IA-F0**, hoje **bloqueada** — não há oferta `aicore` no marketplace desta subaccount, medido em 2026-08-19).
**Arquivos afetados:**
- `srv/lib/tenant-plan.js` — **NOVO**: resolve o tier do tenant lendo `Tenants.plan` no container do provider, com cache curto e fail-open declarado
- `srv/service.js` — guard de `MAX_SOURCES` no `before('CREATE', Sources)`; piso de cadência por tier no call site já desenhado em `srv/service.js:573`; medição do `AUDIT_TRAIL`
- `srv/lib/errors.js` + `_i18n/messages*.properties` — chave `tier_limit_exceeded` (3 bundles)
- `srv/connectors/scan.js` — `scanRuns` e `ingestedEvents` no fecho do executor
- `mtx/sidecar/lib/platform.js` — `plan` deixa de ser literal no INSERT; `setPlan` novo (idempotente, com trilha)
- `mtx/sidecar/lib/lifecycle.js` — o callback passa o plano adiante (campo **medido**, não suposto)
- `docs/api/00_Contrato_de_Erro.md`, `docs/api/02_Ingestao_e_Fontes.md`, `docs/api/requests/ingestao.http`, `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md`

---

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-08-19
>
> Par executado pelo [PROMPT_CTX_GTM_STORE](PROMPT_CTX_GTM_STORE.md) (ETAPAs 0–10 + fechamento da DT de runtime no mesmo dia). Entregues: `tenant-plan.js` (tier por tenant com cache TTL e **fail-open** — plano desconhecido ⇒ nenhum limite comercial, nunca "vira gratuito"), cota do tier gratuito e piso de cadência por plano no caminho de escrita (`MAX_SOURCES`/`MIN_SCAN_MINUTES` ganharam call site; o marcador `PENDENTE-CONSUMIDOR(F8)` morreu), chave `tier_limit_exceeded` (409) catalogada nos 3 bundles, metering completo (`scanRuns`, `ingestedEvents`, `auditRecords` somando-se a `exportRuns`/`storageBytes`), `setPlan` idempotente no sidecar e `planoDoCallback` medido (nunca inventa nome de campo). Suíte: **45/45** (bateria `test-tenant-plan.js` + 9 casos TC-GTM na integração); **6 mutações** com revert por hash (M1–M5 + M6 do flush da outbox).
>
> **Porta 3 fechada no DEV (tenant `90ea880a`), tudo observado em produção:**
>
> - **Cota do gratuito:** 2ª fonte recusada — `tier_limit_exceeded`, *"Your FREE plan allows up to 1 sources"*.
> - **Piso por tier, isolado da cota:** `scanEveryMinutes=30` recusado — *"below the **60 min** floor allowed by the plan"* (não o piso absoluto de 10); 90 aceito; valor original restaurado. A mensagem, que desde a F2 prometia "allowed by the plan", passou a dizer a verdade — fechou a `DT-CTX-TIER-FLOOR-01` (⛔ desde 2026-08-14).
> - **Upgrade sem reprovisionar:** `UPDATE ... SET plan='STANDARD'` no provider → `limitsFor` passou de `{1, 60}` para `{10, 15}` e a mesma requisição atravessou a cota — sem deploy, sem re-subscribe, sem tocar o container.
> - **Metering real:** `scanRuns=1`, `ingestedEvents=4` (varredura real; `inserted`, não `total`) e `auditRecords: null → "1"` — **uma emissão real ao SAP Audit Log Service** (`AuditLog2RESTv2`, binding premium) virou exatamente +1 no HANA do assinante.
>
> **O que a execução ensinou (3 correções de desenho, todas medidas):**
>
> 1. **Fail-open de verdade:** o fallback "provider fora ⇒ trata como FREE" do PLAN era fail-closed disfarçado — FREE tem cota 1 e bloquearia cliente pagante. Plano desconhecido devolve `maxSources: null` (sem cota) e `minScanMinutes: 0` (só o piso absoluto do produto).
> 2. **A temporalidade da outbox:** o `audit-log` é outboxed e a emissão só atravessa handlers **após o commit** — o desenho original (gravar num `after('*')`) lia o tally sempre em zero e o contador nasceria morto em produção, em silêncio. Reproduzido, corrigido (gravação no próprio observador, agregada por `setImmediate`, transação própria por tenant), provado por TC-GTM-10b + mutação M6.
> 3. **A prova da DT partia de premissas falsas:** leitura de `IsPotentiallyPersonal` não emite nada, e token client-credentials não carrega `Viewer`. Hoje **nenhuma operação da superfície emite auditoria** — `auditRecords = 0` é o valor verdadeiro do dia a dia, documentado; o mecanismo está provado e o volume flui quando a superfície ganhar operação pessoal/sensível.
>
> Também de passagem: o receituário do runbook §4.1 (`cds.serve(...).from(dir)`) monta o serviço **sem o impl** — guard nenhum roda; a forma fiel é `.with('srv/service.js')` + `cds.emit('served')`. Corrigido no runbook. **F8b (`PLAN_CTX_CREDITO_CONSUMO`)** é a próxima frente do trilho comercial: os pesos, o saldo e o teto da ADR-0021 consomem os contadores que nasceram aqui.

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **O tier é atributo da ASSINATURA, não da identidade** (master P7/§8) | O plano vive em `Tenants.plan` (container do provider) e nunca em token, escopo XSUAA ou tabela do tenant |
| P2 | **Zero dado de plataforma no container do tenant** ([PLAN_CTX_SAAS_MTXS](PLAN_CTX_SAAS_MTXS.md) P7, materializado em `db-platform/schema.cds`) | Espelhar o tier dentro do container está **proibido** — o `srv` lê o provider (§3.1) |
| P3 | **O registry de knobs é fechado e clampa na leitura** (`srv/lib/tenant-settings-registry.js`) | Esta frente **não cria knob novo**: `MAX_SOURCES` e `MIN_SCAN_MINUTES` já existem com faixa e defaults por tier; o que falta é **call site** |
| P4 | **Auditoria só pela via oficial do CAP** ([ADR-0018](../../architecture/adr/ADR-0018-auditoria-via-cap-audit-logging.md)) | O repasse do `AUDIT_TRAIL` **observa** o serviço `audit-log` do plugin; chamar a API do ALS à mão é regressão do ADR |
| P5 | **Certificação, Hub, Store e tenant demo são atos do operador, pós-gate** (ROTEIRO §4.9 itens 3–5, §7.6) | Não são etapa deste PLAN; entram como handoff documentado |
| P6 | **O trilho de IA está bloqueado por entitlement** (medido em 2026-08-19: `cf marketplace` não lista `aicore` nesta subaccount) | O 3º contador do master (`aiTokens`) fica com a IA-F0; esta frente entrega os contadores de **plataforma** e o de **AUDIT_TRAIL** |
| P7 | **O crédito é a unidade comercial única e o limitador de capacidade** ([ADR-0021](../../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md), Aceita em 2026-08-08): *"não há gate artificial de 'X regras' ou 'N jobs'; uso maior consome mais crédito"* — e o **tier gratuito tem cota, que é o funil** (decisão 2a) | Esta frente entrega **medição** e a **cota do gratuito**; ela **não** inventa gate comercial em plano pago (§3.2). Pesos versionados, saldo, teto por tenant, projeção de esgotamento e a ordem de degradação do ADR-0011 §4 são a **F8b**, e todos consomem os contadores que nascem aqui |

### 0.1 Correção de premissa herdada

O charter do ROTEIRO §4.9 diz "**Ativar** tiers/trial: limites do FREE aplicados por `TenantSettings`" — a redação sugere que os limites existem e só precisam ser ligados. **Não se verifica:** `grep -rn "MAX_SOURCES\|MIN_SCAN_MINUTES" srv/ mtx/ --include=*.js` devolve **apenas** as 3 linhas de declaração em `srv/lib/tenant-settings-registry.js:14-15,38` e o comentário `PENDENTE-CONSUMIDOR(F8)` em `srv/service.js:569`. Não há guarda, não há leitura, e o `plan` nem chega à camada de service (`grep -n "ctx.plan\|req.*plan" srv/service.js` → 0 linhas). Os dois knobs são hoje **símbolos sem consumidor** — o que o invariante 11 do repositório proíbe e esta frente vem fechar.

Segundo fato herdado a corrigir: o charter fala em "**trial**". Não existe tier `TRIAL` no produto — `TIER_DEFAULTS` (`srv/lib/tenant-settings-registry.js:35-41`) tem `FREE` e `STANDARD`, e `clampSetting` normaliza qualquer outro para `FREE` com WARN. Este PLAN **não cria** um terceiro tier: "trial" é o FREE com prazo, e prazo de assinatura é ato do registry/operador, não de código.

Terceiro, e o mais consequente: o charter do ROTEIRO §4.9 é **anterior à ADR-0021** (charter da Revisão 5; ADR aceita em 2026-08-08). Ele descreve tiers com limites como o modelo comercial; a ADR decidiu outro — **crédito** como moeda única, com pesos versionados por operação, e limites de contagem explicitamente descartados como mecanismo de capacidade em plano pago. Onde os dois divergem, **vale a ADR** (o charter não é decisão estrutural). É por isso que esta frente foi recortada em F8a (medir + cota do gratuito) e F8b (crédito), e não executa o charter ao pé da letra — a decomposição está registrada no §8 do master.

Quarto, um resíduo de link a consertar de passagem: `db-platform/schema.cds:5` cita "ADR-0015: zero dado de plataforma no tenant", mas a **ADR-0015 foi arquivada** em 2026-08-08 (substituída pela ADR-0024, que trata de outro assunto — matrizes como unidade de ativação). `ls docs/architecture/adr/archived/ADR-0015-modelo-de-dados-limpo.md` confirma. O princípio continua válido; a **fonte** correta é a P7 do `PLAN_CTX_SAAS_MTXS`. O comentário é corrigido na etapa que toca o arquivo.

---

## 1. Contexto

### 1.1 Estado atual

- O plano é gravado **literal** no subscribe: `VALUES (?, ?, ?, ?, ?, ?, 'FREE', ?, 'ONBOARDING', ?)` — `mtx/sidecar/lib/platform.js:64-66`. Nenhum caminho o altera depois; `grep -rn "SET plan\|plan =" mtx/` → 0 escritas.
- O plano **é lido** — mas só pelo worker: `platform-reader.listTenants()` devolve `plan` (`srv/lib/platform-reader.js:104-108`) e o worker o repassa ao executor de retenção como `ctx.plan` (`srv/worker/loop.js:84-86`). É o único consumidor: `clampSetting(knob, raw, ctx.plan)`.
- No caminho de **escrita** (o service) o tier não existe. O piso de cadência usa a constante absoluta: `const floor = SCAN_FLOOR_MINUTES;` (`srv/service.js:573`), com a linha do tier comentada logo acima e a justificativa "exige leitura do container do provider a partir do `srv`, que nasce com a frente de tiers/quotas".
- A mensagem de erro já **promete** o comportamento que não existe: `cadence_below_floor: "Interval of {value} min is below the {floor} min floor allowed by **the plan**"` (`srv/lib/errors.js:53`) — hoje o `{floor}` é sempre 10, igual para todo mundo.
- Metering: `ConsumptionCounters` (`db/schema.cds`) tem 2 métricas em uso — `exportRuns` e `storageBytes` (`srv/lib/extract/exporter.js:687-688`, `srv/connectors/archive.js:375`). O comentário do próprio schema declara o alvo (`'exportRuns' | 'storageBytes'`), e o master §167 pede cinco: varreduras, eventos, extrações, bytes e `AUDIT_TRAIL`.
- Auditoria: `@cap-js/audit-logging` está em `package.json:13` e o modelo anotado em `db/data-privacy.cds`. Nenhuma contagem de volume existe: `grep -rn "AUDIT_TRAIL" srv/ mtx/` → 0.

### 1.2 Problema

O produto é vendido por tier e **não cobra nada por isso**: um tenant FREE cria fontes sem limite, com a cadência mais agressiva que o piso absoluto permite, e o único knob de tier com efeito real hoje é o `ARCHIVE_RETENTION_DAYS` que a F6b acabou de ligar. Ao mesmo tempo, o que a fatura precisaria mostrar não é medido — três das cinco métricas do master não existem, e o custo por GB do Audit Log premium (P15: "item de fatura, não de margem") não tem contador.

O efeito colateral menos visível é de honestidade: a mensagem de erro de cadência já fala em "allowed by the plan" e o registry já declara faixas por tier — o produto **descreve** um comportamento que não pratica. Enquanto isso durar, qualquer discussão de pricing é sobre um sistema que não distingue clientes.

### 1.3 Objetivo (verificável)

- `POST /main/Sources` num tenant FREE que já tem 1 fonte responde **`409 tier_limit_exceeded`** nomeando o limite e o plano — a **cota do tier gratuito** (§3.2), não um gate de preço; com `MAX_SOURCES` do tier `STANDARD` (10, trilho de segurança), a mesma requisição passa.
- `PATCH` de `scanEveryMinutes` para 30 num tenant FREE (piso 60) é **recusado**; num `STANDARD` (piso 15) é aceito — a mesma requisição, o mesmo código, decidido pelo plano.
- `UPDATE mav_context_platform_Tenants SET plan='STANDARD'` faz os dois itens acima mudarem de resposta **em até `TENANT_PLAN_TTL_SECONDS`**, sem `cf deploy`, sem re-subscribe e sem tocar no container do tenant.
- `SELECT period, metric, value FROM MAV_CONTEXT_CONSUMPTIONCOUNTERS` mostra **5 métricas** movendo-se: `exportRuns`, `storageBytes`, `scanRuns`, `ingestedEvents`, `auditRecords`.
- `grep -rn "MAX_SOURCES\|MIN_SCAN_MINUTES" srv/` devolve **guarda e call site** (não só declaração).

---

## 2. Modelo de dados

**Sem schema change.** Nem no container do tenant nem no do provider:

- `ConsumptionCounters` tem chave composta `(period, metric)` e `metric : String(30)` livre — métrica nova é **linha nova**, não coluna. O comentário do schema que enumera `'exportRuns' | 'storageBytes'` é atualizado para as cinco (documentação, não DDL).
- `Tenants.plan` já existe com `not null default 'FREE'` (`db-platform/schema.cds`). A mudança é de **escrita**, não de forma.
- A trilha da mudança de plano usa `ProvisioningLog` (já existente, com `step`/`status`/`detail`), e **não** uma coluna `planChangedAt`: uma coluna nova sem leitor seria símbolo sem consumidor (invariante 11), enquanto o `ProvisioningLog` já é o lugar onde o ciclo de assinatura se explica.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `ConsumptionCounters` | **Existente** | `grep -n "entity ConsumptionCounters" db/schema.cds` |
| `Tenants.plan` | **Existente** | `grep -n "plan .*String(20)" db-platform/schema.cds` |
| `ProvisioningLog` | **Existente** | `grep -n "entity ProvisioningLog" db-platform/schema.cds` |
| `MAX_SOURCES`, `MIN_SCAN_MINUTES` | **Existentes, sem consumidor** | `grep -n "MAX_SOURCES" srv/lib/tenant-settings-registry.js` |
| `bumpCounter`, `createMeter` | **Existentes (exportados na F6b)** | `grep -n "bumpCounter" srv/lib/extract/exporter.js` |
| `resolvePlan` / `tierFloorFor` / `maxSourcesFor` | **NOVAS (criadas neste PLAN)** | `srv/lib/tenant-plan.js` |
| `setPlan` | **NOVA (criada neste PLAN)** | `mtx/sidecar/lib/platform.js` |
| `tierLimitExceeded` + chave `tier_limit_exceeded` | **NOVAS (criadas neste PLAN)** | `srv/lib/errors.js` |

---

## 3. Arquitetura — decisões

### 3.1 Como o tier chega ao caminho de escrita (decisão central)

| Critério | **A — `srv` lê `Tenants.plan` do provider, com cache curto (escolhida)** | B — espelhar o tier dentro do container do tenant | C — tier no token/escopo XSUAA |
|---|---|---|---|
| Fonte de verdade | Uma só: a linha da assinatura | Duas, a reconciliar a cada upgrade | Uma, mas materializada na emissão do token |
| ADR-0015 (zero plataforma no tenant) | Respeitado | **Violado** | Respeitado |
| Latência do upgrade | ≤ TTL do cache (segundos) | Depende de escrever em N containers | Só na renovação do token — o cliente precisa relogar |
| Custo por requisição | 1 leitura a cada TTL por tenant | 0 | 0 |
| Infra necessária | Binding `platform-db` no `srv` — **já existe** (`package.json:54-58`) | Migration em todo tenant | Mudança de xsuaa + IAS |

**Opção B rejeitada:** viola o ADR-0015 e cria a classe de bug que a F1 gastou uma entrega para evitar (dado de plataforma sobrevivendo ao ciclo do container).
**Opção C rejeitada:** o plano mudaria só quando o token expirasse — "upgrade self-service" que exige logout não é self-service.
**Opção A escolhida:** o `srv` já tem o binding e já existe o leitor (`platform-reader`); o que falta é uma função de tier com cache. O invariante que a protege: **o cache é por tenant e tem TTL absoluto** (`TENANT_PLAN_TTL_SECONDS`, default 60) — nunca invalidação por evento, que exigiria um canal entre sidecar e `srv` que não existe.

### 3.2 O que esta frente pode limitar (e o que ela deliberadamente não limita)

A ADR-0021 decidiu que **crédito** é o limitador de capacidade e que plano pago **não** tem gate de contagem. Ela também decidiu que o **tier gratuito tem cota — é o funil** (decisão 2a). As duas coisas convivem, e a fronteira precisa ser explícita porque é fácil errar para os dois lados:

| Alvo | Esta frente (F8a) | Por quê |
|---|---|---|
| **Cota do tier gratuito** (`MAX_SOURCES` = 1) | **Aplica**, com erro tipado | É o funil autorizado pela ADR-0021 decisão 2a — e é o que torna "FREE" um tier de verdade em vez de um rótulo |
| **Piso de cadência por tier** (`MIN_SCAN_MINUTES`) | **Aplica**, sempre combinado com o piso absoluto do produto | Não é gate comercial: é proteção de capacidade da plataforma **e** da fonte do cliente (orçamento de API, L7). O tier pode ser mais restritivo, nunca mais permissivo |
| **Teto de contagem em plano pago** (`MAX_SOURCES` = 10 no `STANDARD`) | **Aplica como trilho de segurança**, ajustável por tenant via `TenantSettings` | Não é preço: é a proteção contra configuração desgovernada enquanto o crédito não existe. Quando a F8b entrar, o crédito passa a ser o limitador econômico e este teto permanece só como trilho |
| **Cobrança, saldo, teto de consumo, degradação** | **Não faz** | É a F8b (ADR-0021 decisões 1, 4, 5) — e sem os contadores desta frente ela não teria o que somar |

**A leitura alternativa, e por que não foi adotada:** dava para ler a ADR-0021 como proibindo *qualquer* limite de contagem em plano pago, o que faria o `MAX_SOURCES: 10` do `STANDARD` (`srv/lib/tenant-settings-registry.js:38`) ser removido em vez de ganhar call site. Não foi adotada porque deixaria o produto sem nenhum freio entre a assinatura e a fatura justamente na janela em que o crédito ainda não existe — e porque um trilho de segurança **ajustável pelo provider** difere em natureza de um gate de preço: ele protege, não vende. A decisão é reversível numa linha (`TIER_DEFAULTS`) e a F8b a revisita com o crédito na mão.

### 3.3 Indisponibilidade do provider: fail-**open** com aviso (decisão explícita)

Se a leitura do plano falhar (container do provider fora, credencial rotacionada, rede), o guard **deixa a escrita passar** e registra `WARN`, em vez de recusar.

| | Fail-open (escolhido) | Fail-closed (rejeitado) |
|---|---|---|
| Cliente pagante durante incidente do provider | Continua trabalhando | **Fica bloqueado** por uma falha que ele não vê nem resolve |
| Cliente FREE durante incidente | Pode exceder o limite temporariamente | Fica bloqueado |
| Reversibilidade do dano | Excedente é visível nos contadores e cobrável | Trabalho perdido/bloqueado não volta |

O lado seguro aqui é o **oposto** do da retenção — e a diferença é o tipo de ato: retenção **apaga** (por isso o default é a janela padrão, nunca "sem retenção"); quota **recusa** (por isso o default é permitir e registrar). Em ambos os casos o critério é o mesmo: *o modo de falha não pode destruir nem bloquear trabalho legítimo.* O excesso eventual continua medido — os contadores não dependem do plano.

### 3.4 De onde vem a mudança de plano (dois caminhos, um só efeito)

O código depende **apenas** de `Tenants.plan`. Como aquela coluna muda é decisão de operação, e há dois caminhos:

1. **Callback do SaaS Registry** — quando a assinatura muda de plano, o registry chama `onSubscription` de novo. O campo que carrega o plano **precisa ser medido** (hoje o handler lê só `subscribedTenantId`, `subscribedSubdomain` e `eventType` — `mtx/sidecar/lib/lifecycle.js:56-64`). A medição é uma ETAPA 0 do PROMPT: logar `Object.keys(req.data)` uma vez em `ProvisioningLog.detail`, disparar o `PATCH .../subscriptions` já documentado no [runbook §5.0a](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md) e ler o resultado. **Supor o nome do campo é proibido** — é exatamente o erro que produziu a `DT-CTX-EM-CONTRACT-01`.
2. **Ato do operador** — `UPDATE ... SET plan = ?` no container do provider (runbook), para o caso de a landscape não oferecer múltiplos planos de assinatura.

**Nenhum dos dois bloqueia a entrega**, e é por isso que o desenho os separa: se a medição (1) mostrar que o plano não viaja no callback, a frente entrega o efeito completo com (2) e registra DT com gatilho conferível. `setPlan` é idempotente e só escreve quando o valor muda — assinatura reprocessada não gera trilha falsa.

### 3.5 Repasse do `AUDIT_TRAIL`: observar o serviço, contar por requisição

O plugin `@cap-js/audit-logging` expõe o destino como um serviço CAP (`cds.connect.to('audit-log')`). A medição **observa** esse serviço (`before('*')`), acumula um contador **na requisição** e grava **um** incremento no `succeeded` — não um `UPDATE` por registro auditado.

```
requisição → n registros no ALS (plugin, ADR-0018)
                 │
                 └─ observador incrementa tally em memória (req)
                                   │
                        req.on('succeeded') → bumpCounter(auditRecords, +n)   ← 1 escrita
```

Por que por requisição e não por registro: um `UPDATE` de contador por registro auditado dobraria a carga de escrita do caminho auditado — e o número que a fatura precisa é o **volume do período**, que a soma por requisição preserva exatamente. Requisição que falha não conta (o `succeeded` não dispara) — e não deve: registro de auditoria de operação revertida não é volume repassável.

**Ponto a medir antes de codar** (ETAPA 0 do PROMPT): se `before('*')` no serviço `audit-log` de fato intercepta as emissões do plugin nesta versão. Se não interceptar, a decisão é **não estimar**: entrega-se os 4 contadores de plataforma e registra-se DT nomeando o mecanismo que falta — número aproximado em fatura é pior que número ausente.

### 3.6 Tabela de corrida — o cache do plano × a mudança de plano

O caminho novo (guard de tier) lê um valor que o caminho existente (callback/operador) escreve. É a única corrida da frente:

| Caminho | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|
| `setPlan` (callback ou operador) | evento (raro) | `tenantId = ?` e `plan <> novo` | `Tenants.plan` + linha em `ProvisioningLog` |
| `resolvePlan` (guard, cache) | por requisição de escrita | entrada do cache com `expiresAt > now` | nada (só lê) |

Quem chega primeiro no caso comum: o `setPlan` é raro e o cache expira em 60 s, então a janela de divergência é **≤ 60 s por instância de `srv`**. O que acontece nela: um upgrade recém-feito ainda recusa a criação da 2ª fonte por até um minuto; um downgrade ainda a aceita pelo mesmo tempo. Divergência **aceita**, com dois motivos: encurtar o TTL multiplica leituras no provider por requisição de escrita, e nenhum dos dois desfechos é destrutivo (o cliente repete a ação um minuto depois). O que **não** é aceitável e por isso está no checklist: cache sem TTL, ou cache global sem chave de tenant — o primeiro serve limite velho para sempre, o segundo vaza o tier de um cliente para outro.

### 3.7 Diagrama (ASCII)

```
  SaaS Registry ──(callback: plano MEDIDO)──► sidecar/lifecycle ──► platform.setPlan
                                                                        │
  operador (runbook) ──────(UPDATE plan)────────────────────────────────┤
                                                                        ▼
                                                       [provider] Tenants.plan  ◄── fonte única
                                                                        │
                              srv/lib/tenant-plan.js  ◄── lê (cache TTL 60 s, por tenant)
                                     │                          │ falha ⇒ FREE + WARN, escrita PASSA
             ┌───────────────────────┴────────────┐
             ▼                                    ▼
   before(CREATE, Sources)                before(CREATE/UPDATE, Sources)
   MAX_SOURCES → tier_limit_exceeded      MIN_SCAN_MINUTES → cadence_below_floor
                                           (piso = max(absoluto, do tier))

  metering (independente do plano — sempre conta):
   scan.js fecho ──► scanRuns +1, ingestedEvents += inserted
   exporter/archive ──► exportRuns, storageBytes        (já existentes)
   observador do audit-log ──► auditRecords += tally da requisição
```

---

## 4. Implementação

### 4.1 `srv/lib/tenant-plan.js` (NOVO)

Módulo pequeno e sem estado global além do cache. Superfície pública mínima (invariante 11): só o que tem call site nesta entrega.

```js
// resolvePlan(tenantId, { logger }) → 'FREE' | 'STANDARD'
//   • cache Map<tenantId, { plan, expiresAt }>; TTL = TENANT_PLAN_TTL_SECONDS (60)
//   • miss → platformReader().listTenants() filtrado pelo tenant (leitor JÁ existente)
//   • linha ausente (tenant legado/t0) → 'FREE' + WARN nominal
//   • erro de leitura → 'FREE' + WARN (fail-open do §3.3: quem recusa é o guard, e ele não recusa por defeito de infra)
//   • tier fora de TIER_DEFAULTS → clampSetting já normaliza para FREE com WARN
//
// limitsFor(tenantId, ctx) → { maxSources, minScanMinutes }
//   • defaultsForTier(plan) + clampSetting por knob (mesma disciplina da retenção:
//     o clamp vive num lugar só e é chamado dos DOIS lados)
```

O leitor de plataforma é o **mesmo** que a retenção usa (`srv/lib/platform-reader.js`) — nenhuma segunda mecânica de acesso ao provider nasce aqui.

### 4.2 `srv/service.js` — os dois call sites

```js
// ANTES (srv/service.js:569-574)
    // PENDENTE-CONSUMIDOR(F8): piso por TIER (`MIN_SCAN_MINUTES` de TenantSettings, …)
    // const floor = Math.max(SCAN_FLOOR_MINUTES, await tierFloorFor(req.tenant));
    const floor = SCAN_FLOOR_MINUTES;
// DEPOIS
    // O piso absoluto do produto continua valendo como limite inferior de
    // QUALQUER tier: o tier pode ser mais restritivo, nunca mais permissivo.
    const { minScanMinutes } = await limitsFor(req.tenant, { logger: LOG });
    const floor = Math.max(SCAN_FLOOR_MINUTES, minScanMinutes);
```

```js
// NOVO — no before('CREATE', Sources), depois dos guards de forma e ANTES do INSERT
const { maxSources } = await limitsFor(req.tenant, { logger: LOG });
const [{ n }] = await cds.tx(req).run(SELECT.from(Sources).columns('count(*) as n'));
// Lote conta: CREATE em array cria N linhas numa transação — contar 1 deixaria o
// limite ser furado por payload em lote (a mesma lição do TC-GRD-14c).
const entrando = Array.isArray(req.data) ? req.data.length : 1;
if (Number(n) + entrando > maxSources) {
  return req.reject(tierLimitExceeded('Sources', maxSources, plan));
}
```

O `TOCTOU` desta contagem é o mesmo, já declarado, da guarda de unicidade de destination (`srv/service.js:455`): duas requisições simultâneas podem passar juntas. Aceito e declarado — o limite é comercial, não de integridade; a alternativa (constraint no banco) não existe para "contar linhas por tenant".

### 4.3 `srv/lib/errors.js` — chave nova, e por que não reusar `quota_exceeded`

```js
tier_limit_exceeded: "Your {plan} plan allows up to {limit} {resource}. Remove one, or upgrade the plan to add more.",
```

`quota_exceeded` (429) existe e diz *"Try again in the next cycle"* — verdade para execuções por dia, **mentira** para um limite de cadastro: o próximo ciclo não libera nada. Código próprio pelo mesmo critério que separou `source_check_timeout` de `source_check_read_failed`: a **reação do cliente** é outra. Status `409` (conflito com o estado atual da assinatura), catalogado no §6 do contrato de erro e nos 3 bundles i18n.

### 4.4 `srv/connectors/scan.js` — 2 contadores no fecho

```js
// DEPOIS do UPDATE do watermark e ANTES do log de fecho (o log já traz os números):
await bumpCounter(db, cds, { period: iso(nowMs).slice(0, 7), metric: 'scanRuns',       delta: 1,        logger });
await bumpCounter(db, cds, { period: iso(nowMs).slice(0, 7), metric: 'ingestedEvents', delta: inserted, logger });
```

`inserted`, não `total`: duplicata deduplicada não é evento ingerido, e cobrar por ela seria cobrar pelo overlap que o próprio produto escolhe fazer.

### 4.5 `mtx/sidecar/lib/platform.js` — plano deixa de ser literal

```js
// ANTES (mtx/sidecar/lib/platform.js:61-67) — 'FREE' embutido no INSERT
// DEPOIS — o plano é parâmetro, com 'FREE' como default do chamador; e:
async function setPlan(db, tenantId, plan, now) {
  // Idempotente: só escreve (e só registra trilha) quando o valor MUDA.
  // Plano desconhecido é recusado aqui, não normalizado: normalizar em silêncio
  // esconderia um plano novo criado no cockpit e não refletido no produto.
}
```

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Request | Esperado |
|---|---|---|---|---|
| TC-GTM-1 | FREE no limite | tenant FREE, 1 fonte | `POST Sources` | `409 tier_limit_exceeded`, mensagem nomeando plano e limite; **nada gravado** (SQL bruto) |
| TC-GTM-2 | STANDARD acomoda | `plan=STANDARD` | `POST Sources` (2ª) | `201`; a 11ª é recusada |
| TC-GTM-3 | Lote não fura o limite | FREE, 0 fontes | `POST Sources` com **2** entradas | Recusa integral (`2 > 1`), nenhuma linha gravada |
| TC-GTM-4 | Piso de cadência por tier | FREE (60) × STANDARD (15) | `PATCH scanEveryMinutes = 30` | FREE recusa (`cadence_below_floor`, `{floor}` = **60**); STANDARD aceita |
| TC-GTM-5 | Piso absoluto continua soberano | `MIN_SCAN_MINUTES = 5` forçado no override | `PATCH scanEveryMinutes = 5` | Recusado: piso efetivo é `max(10, 5)` = 10 — tier não afrouxa o limite do produto |
| TC-GTM-6 | Fail-open (§3.3) | leitor do provider lançando | `POST Sources` | Escrita **passa**, `WARN` nominal no log, contador segue contando |
| TC-GTM-7 | Cache por tenant | 2 requisições do tenant A + 1 do B | — | 2 leituras (A e B), não 3; e o plano de A **nunca** decide o de B |
| TC-GTM-8 | TTL expira | avanço de relógio > TTL | 2ª requisição | Nova leitura; plano alterado no meio passa a valer |
| TC-GTM-9 | Metering do SCAN | executor real com stub de leitor | 1 varredura com 3 novos e 2 duplicados | `scanRuns` +1, `ingestedEvents` **+3** |
| TC-GTM-10 | Metering do ALS | requisição auditada | — | `auditRecords` += tally, **1** escrita; requisição que falha não conta |
| TC-GTM-11 | Upgrade sem reprovisionar | `setPlan` STANDARD | repetir TC-GTM-1 | Passa a aceitar, sem tocar container/assinatura; `ProvisioningLog` com a linha da mudança |
| TC-GTM-12 | `setPlan` idempotente | mesmo plano 2× | — | 1 linha de trilha, não 2; plano desconhecido → recusa |
| TC-GTM-13 | Retrocompat | tenant sem linha em `Tenants` | `POST Sources` | Trata como FREE com WARN; nada quebra |
| TC-GTM-14 | Registries síncronos | — | — | As 5 métricas documentadas = as 5 emitidas; `tier_limit_exceeded` no contrato de erro e nos 3 bundles |

**Mutações mínimas (com revert por hash):** M1 remover o `Math.max` do piso → TC-GTM-5 cai; M2 contar `1` em vez de `req.data.length` → TC-GTM-3 cai; M3 cache sem chave de tenant → TC-GTM-7 cai; M4 contar `total` em vez de `inserted` → TC-GTM-9 cai; M5 fail-closed no `catch` → TC-GTM-6 cai.

### 5.2 Cadeia de observação — o upgrade que muda o comportamento

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Tenant FREE com 1 fonte tenta a 2ª | `POST /main/Sources` → `409` com `error.code = tier_limit_exceeded` | log do `srv`; conferir `limitsFor` |
| 2 | O limite veio do plano real | `SELECT tenantId, plan FROM MAV_CONTEXT_PLATFORM_TENANTS` → `FREE` | binding `platform-db` do `srv` |
| 3 | Upgrade sem reprovisionar | `UPDATE … SET plan='STANDARD'` (ou callback medido) + linha nova em `ProvisioningLog` | trilha do sidecar |
| 4 | Mesma requisição, outra resposta | repetir o passo 1 após o TTL → `201` e a fonte existe (`SELECT count(*) FROM MAV_CONTEXT_SOURCES`) | TTL/cache |
| 5 | Container intocado | `cf apps` sem restage; nenhum job de deploy de tenant no período | sidecar |
| 6 | Fatura tem os cinco números | `SELECT period, metric, value FROM MAV_CONTEXT_CONSUMPTIONCOUNTERS ORDER BY metric` → as 5 métricas | pontos de bump |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | O plano **não viaja** no callback do registry | O caminho (1) do §3.3 não existe | Medir na ETAPA 0; o efeito completo é entregue pelo caminho (2) (ato do operador) e a lacuna vira DT com gatilho conferível — a entrega **não** fica parcial por isso |
| R2 | `before('*')` não intercepta o plugin de auditoria | Sem contador `auditRecords` | Medir antes de codar; se não interceptar, **não estimar**: entrega-se 4 contadores e DT nomeando o mecanismo |
| R3 | Leitura do provider por requisição de escrita degrada latência | Escrita mais lenta | Cache com TTL (§3.1); só o caminho de **escrita** de `Sources` consulta — leitura e demais entidades não |
| R4 | Fail-open permite excesso durante incidente | Receita não capturada | Excedente fica visível nos contadores e é cobrável; alternativa (bloquear cliente pagante) é pior (§3.3) |
| R5 | Limite conferido fora de transação (TOCTOU) | Duas requisições simultâneas furam por 1 | Aceito e declarado — mesmo trade-off já documentado em `srv/service.js:455`; o limite é comercial, não invariante de integridade |
| R6 | `MAX_SOURCES` FREE = 1 pode quebrar tenant de DEV existente | Fonte nova recusada no DEV | O tenant de DEV vira `STANDARD` no ato da validação (é o próprio TC-GTM-11), com a mudança registrada |
| R7 | A F8b (crédito) pode querer outro formato de medição e reabrir o que nasce aqui | Retrabalho nos pontos de bump | Contadores são **linhas** `(period, metric)`, aditivas por construção — métrica nova não migra nada. E os **pesos** da ADR-0021 vivem **fora** do contador (tabela versionada, camada comercial): o que esta frente grava é a quantidade física do que aconteceu, que nenhuma decisão de preço invalida |
| R8 | Ler a ADR-0021 como proibindo qualquer teto de contagem em plano pago | Guarda a mais, discutível | A leitura alternativa está registrada no §3.2 com a razão de não ter sido adotada; reverter é 1 linha em `TIER_DEFAULTS` e a F8b decide com o crédito na mão |

---

## 7. Checklist

- [ ] `grep -n "MAX_SOURCES" srv/service.js srv/lib/tenant-plan.js` → guarda **e** call site (não só declaração)
- [ ] `grep -n "PENDENTE-CONSUMIDOR(F8)" srv/service.js` → **0** (o marcador morre com a entrega)
- [ ] `grep -n "TENANT_PLAN_TTL_SECONDS" docs/runtime/ENVIRONMENT_PARAMS.md srv/lib/tenant-plan.js` → registrada com consumidor real
- [ ] `grep -n "tier_limit_exceeded" docs/api/00_Contrato_de_Erro.md _i18n/messages.properties _i18n/messages_pt.properties _i18n/messages_en.properties` → ≥1 em cada
- [ ] `grep -rn "scanRuns\|ingestedEvents\|auditRecords" srv/` → cada métrica com emissor real
- [ ] `node test/lib/test-error-contract-sync.js`, `node test/lib/test-env-registry.js` → 0 fail
- [ ] `npm test` → sem regressão vs baseline (44 suítes) + a bateria nova
- [ ] `npm run lint` → 0 erros
- [ ] Mutações M1–M5 provadas com revert por `git hash-object`
- [ ] Cadeia §5.2 observada no DEV, com o material de teste **removido** e o plano do tenant restaurado ao valor de origem

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | **Medições bloqueadoras** (§3.4 e §3.5): campo do plano no callback e interceptabilidade do `audit-log` | — (probe + `ProvisioningLog`) |
| 1 | `resolvePlan`/`limitsFor` com cache e fail-open (§4.1) | `srv/lib/tenant-plan.js` |
| 2 | Chave de erro + 3 bundles (§4.3) | `srv/lib/errors.js`, `_i18n/*` |
| 3 | Os dois call sites de limite (§4.2) | `srv/service.js` |
| 4 | Contadores de varredura/eventos (§4.4) | `srv/connectors/scan.js` |
| 5 | Contador do `AUDIT_TRAIL` (§3.5), condicionado à medição da etapa 0 | `srv/service.js` |
| 6 | `setPlan` + plano no subscribe (§4.5) | `mtx/sidecar/lib/platform.js`, `lifecycle.js` |
| 7 | Bateria TC-GTM-1..14 + mutações M1–M5 | `test/lib/test-tenant-plan.js` (novo), `test/integration/*` |
| 8 | Docs: contrato de erro, ingestão/fontes, `.http`, parâmetros, runbook (tiers e receita de upgrade) | `docs/**` |
| 9 | Suítes, lints, cadeia §5.2 no DEV, limpeza do material semeado | — |
| 10 | Sincronização dos registries de dívida e arquivamento do par | `docs/debt/**`, `docs/work/done/` |
