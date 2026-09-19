# Roteiro de Implementação — MAV Context Engine

Roteiro operacional do portfólio F0–F8 e do trilho IA-F\*: o ciclo por frente, papéis, pré-requisitos, passos concretos e o gate final de validação.

Este documento é o **roteiro operacional** derivado do PLAN master aprovado ([work/PLAN_CTX_MASTER.md](work/PLAN_CTX_MASTER.md), Status: Planejado, 2026-08-05). Ele **sequencia** o trabalho — não é norma: a norma é o próprio PLAN e os guias de processo do `mav-cap-template` (`docs/process/PLAN_GUIDE.md`, `docs/process/PROMPT_GUIDE.md`, `docs/process/DT_GUIDE.md`), que chegam ao repo com a instanciação do template na F0. Dois repositórios de origem têm papéis distintos e fixos: o **`mav-cap-template` é a base** (estrutura, metodologia, CI, skills — o produto nasce dele); o **`sentinel` é referência de sistema construído E catálogo de ativos para harvest seletivo** (somente leitura — lições L1–L10 do PLAN §1.4 viram requisitos testáveis; código testado e validado aproveitável entra **copiado e adaptado** na nossa árvore conforme o catálogo do PLAN master §1.5, nunca por import — `grep -rn "sentinel/"` → 0 segue item de checklist).

## 1. O ciclo por frente — o golden path

Cada frente F0–F8 e cada fase IA-F0..IA-F8 percorre o **mesmo loop**:

```
PLAN master (§8/§11.6)
      │ derivar
      ▼
 /new-plan ──▶ revisão humana ──▶ Status: Planejado
                                        │
                                        ▼
                                   /new-prompt (Formato B)
                                        │
                                        ▼
              execução por agente: ETAPA 0 ──▶ ETAPAs 1..N
              (cada etapa: Validação Estática + Runtime)
                                        │
                                        ▼
              DoD de 3 portas ──▶ /close-dt (sincronizar DTs)
                                        │
                                        ▼
              arquivar par em docs/work/done/ + nota de fecho no PLAN
                                        │
                                        ▼
                                  /verify-docs (lints + suítes)
```

Passos do loop, para **cada** frente/fase:

1. **Derivar o PLAN da frente** com a skill `/new-plan`: copia literalmente `docs/process/templates/TEMPLATE_PLAN.md` para `docs/work/PLAN_CTX_<SLUG>.md` e preenche seção a seção pelo `PLAN_GUIDE.md` (premissas fechadas, grep validador, tabela de corrida quando houver caminho concorrente). O PLAN de frente detalha o que o master apenas trava — decisões não tomadas no master são tomadas **no PLAN da frente**, nunca na execução.
2. **Revisão humana** do PLAN (10–15 min, checklist do `PLAN_GUIDE.md §9`). Só o operador muda o Status para **Planejado**.
3. **Derivar o PROMPT** com `/new-prompt`, **Formato B** (etapas estruturadas — toda frente é multi-camada): 7 Diretivas, ETAPA 0 bloqueadora revalidando premissas, etapas com Validação **Estática + Runtime** (`PROMPT_GUIDE.md §5`).
4. **Execução por agente**, etapa a etapa; findings e dívidas registrados **durante** a execução na tabela do PROMPT.
5. **DoD de três portas** — `PROMPT_GUIDE.md §7` do template: checklist verde + suíte verde (`npm test`, contrato 0/42/FAIL) + **runtime observado** com output concreto. Runtime impossível agora → `DT-VALIDATION-RUNTIME-PENDING` e o par **não** arquiva.
6. **Sincronizar DTs** com `/close-dt`: RESOLVIDA primeiro, depois **remoção** (nunca tachadura) de CONSOLIDADA/PENDENTES (`DT_GUIDE.md §4.2`).
7. **Arquivar o par** em `docs/work/done/` com **nota de fecho** no PLAN (`PLAN_GUIDE.md §7`) — o que a execução ensinou volta ao PLAN.
8. **`/verify-docs`**: `npm run lint:docs` + `npm test` com exit codes reais reportados.

**Bootstrap da F0** (exceção única ao loop): as skills, os guias e os templates acima só existem no repo do produto **depois** da instanciação — que é a própria F0. O par PLAN/PROMPT da F0 é, portanto, derivado com o template/skill do próprio `mav-cap-template` (rodando as skills lá, ou copiando manualmente `docs/process/templates/TEMPLATE_PLAN.md` para o `docs/work/` do produto); de F1 em diante o ciclo vale integralmente dentro do `mav-context-engine`.

**Regras invioláveis do ciclo** (valem para todas as frentes):

- **Operações git nunca são etapa** — commit/branch/push/PR/merge são atos exclusivos do operador, externos a PLAN/PROMPT (`PLAN_GUIDE.md §5.4`).
- **Revisão adversarial obrigatória** após onda de fixes paralelos — suíte verde não prova ausência de regressão assíncrona (lição L8; subagente `revisor-adversarial` do template).
- **Doc de API + coleção de requests na MESMA janela** da frente que expõe endpoint/action (`PLAN_GUIDE.md §5.2`) — nunca como DT diferida.
- **Conhecimento novo vai para `docs/standards/pitfalls.md`**, versionado no repo — nunca para memória local de agente.

## 2. Papéis — operador humano × agente de IA

| | Operador humano | Agente de IA |
|---|---|---|
| **Faz** | Aprova PLANs (Status → Planejado); todas as operações git/PR; entitlements e configuração BTP (subaccounts, trust IAS); decisões comerciais (tiers, PartnerEdge, região); validação de runtime final quando o ambiente exige credencial/deploy | Autoria de PLAN/PROMPT (via skills); execução das etapas; testes e suítes; documentação (ADRs, API, pitfalls, runbooks); sincronização de DTs e arquivamento |
| **Nunca faz** | Executar etapas no lugar do ciclo (toda mudança não-trivial passa por PLAN/PROMPT) | Operações git; aprovar o próprio PLAN; reabrir premissas P1–P16 do master; declarar fechado sem as 3 portas |

## 3. Pré-requisitos de ambiente (antes da F0 — responsabilidade do operador)

Entitlements na **subaccount provider** (extraídos do PLAN — P2, P8, P14, P15, R5, §11.3, objetivo §1.3):

| Entitlement / recurso | Bloqueia |
|---|---|
| SAP HANA Cloud (região com ALS premium — decisão do operador, P15) | F1 em diante (F0 só verifica) |
| SaaS Registry + XSUAA | F1 |
| IAS + IPS com trust na subaccount (validado pelo operador — P14) | F1; formalização em IA-F1b |
| SAP Audit Log Service **plano premium** | F2 (plugin `@cap-js/audit-logging`) |
| SAP Event Mesh | **F4b** (porta push — **a única porta S/4 do produto**, ADR-0029; o pull BTP/APIs funciona sem ela — R5; é parte do gatilho da F4b — §4.5b) |
| Instância `auditlog-management` (plano `default`) + Destination `MAV.connectorType=AUDITLOG` **na subaccount do CONSUMER** (ADR-0023 — em DEV, a subaccount de teste que assina; em produção é ato do próprio cliente) | F4 (runtime do conector `AUDITLOG`) |
| Mail Destination central do provider — **`SMTP_MAIL`** (criada 2026-08-08; SMTP Mailtrap, remetente `no-reply@mavhub.com`) | F5 (a cadeia de observação A exige entrega real de e-mail) |
| Object Store | F6 |
| HTML5 Application Repository | F7 |
| SAP Build Work Zone **numa subaccount de teste** (valida o content provider) | F7 (fallback standalone não depende) |
| SAP AI Core plano **Extended** (conta MAV) | IA-F0 em diante |

**Planos de serviço — nomes técnicos exatos (subaccount PROVIDER):** o cockpit lista muitos planos por serviço; para este produto, ativam-se **estes e somente estes** (verificado em 2026-08-06):

| Serviço (nome técnico do entitlement) | Plano | Tipo | Para quê | Frente |
|---|---|---|---|---|
| SAP HANA Cloud — `hana-cloud` | **`hana-free`** (DEV) → **`hana-td`** (só na virada a PRD) | instância | O banco em si. **DEV começa no free tier** (`hana-free`): custo zero, com dois cuidados de runbook — a instância **para toda noite** (religar na manhã de trabalho) e **é deletada se ficar 30 dias sem restart**. `hana-td` (in-memory, pago) só quando houver ambiente produtivo/SLA. Criada pela HANA Cloud Central e **mapeada ao org/space do Cloud Foundry** (sem o mapeamento, os containers HDI não são criáveis a partir do CF) | F1 |
| SAP HANA Cloud — `hana-cloud`, plano de aplicação **`tools`** | **`tools`** (Application) | assinatura (app) | A HANA Cloud Central — UI para criar/gerir/religar a instância. **Sem custo** (declarado na própria descrição do plano) | F1 |
| SAP HANA Schemas & HDI Containers — `hana` (tile separado do `hana-cloud`) | **`hdi-shared`** | instância | O container HDI do **provider** (o `mta.yaml` da F0 já o declara: `service: hana, service-plan: hdi-shared`). Sem custo próprio — o custo é da instância HANA | F1 |
| SAP Service Manager — `service-manager` (tile separado) | **`container`** | instância | É por ele que o **`cds-mtxs` cria os containers HDI por tenant** no subscribe — sem este plano, o sidecar não provisiona tenants (costuma vir habilitado por padrão; conferir). Sem custo próprio | F1 |
| SAP Event Mesh — `enterprise-messaging` | **`default`** | instância | A **infraestrutura** de mensageria: a instância/message client que o produto usa na porta push (tópicos, credenciais que a fonte usa para publicar) | **F4b** |
| SAP Event Mesh — `enterprise-messaging-hub` | **`standard`** | assinatura (app) | A **UI de gestão** do mesh (filas, tópicos, monitor). `default` × `standard` **não são alternativas**: `default` é a infra, `standard` é o cockpit — a F4b precisa dos **dois** (são o gatilho da §4.5b) | **F4b** |

**Planos do tile `hana-cloud` que NÃO devem ser ativados** (custo/escopo fora do produto): `relational-data-lake-td`/`relational-data-lake-free` (data lake — não usamos), `hana-cloud-connection-td`/`-free` (conexão entre serviços HANA — não usamos), `hana-data-access-agent`, `admin-api-access`, **`hana-multitenancy`/`hana-multitenancy-admin`** (atenção ao nome: é a multitenancy de *tenant databases do próprio HANA Cloud* — a nossa tenancy é por **HDI container via Service Manager**, ADR-0014; ativar isso não ajuda em nada), `hana-cloud-option` (governança de conta consumption-based; só ative se o cockpit **exigir** ao criar a instância — não tem custo próprio). *(O plano `dev` do `enterprise-messaging`, quando ofertado, é limitado e sem UI — não serve nem para o DEV, porque a F4b valida credenciais e tópicos reais.)*

**Quem cria o quê — MTA (managed) × operador (manual):** o `cf deploy` cria e atualiza sozinho tudo que for `managed-service`/`com.sap.xs.hdi-container` no `mta.yaml`; o que vive **fora** do MTA é ato manual do operador, uma única vez:

| Criado AUTOMATICAMENTE pelo deploy (managed no mta.yaml) | Criado MANUALMENTE pelo operador (fora do MTA) |
|---|---|
| `mav-ctx-hdi` — container HDI do provider (`hana`/`hdi-shared`); **pré-condição: instância HANA mapeada ao org/space** | **Instância SAP HANA Cloud** (`hana-free` em DEV) — via HANA Cloud Central (app `tools`) + **mapeamento ao org/space CF** (Instance Mapping) |
| XSUAA (`xsuaa`/`application`, `xs-security.json` versionado) — entregue na F1 como `mav-ctx-auth` | **Trust IAS** na subaccount (OIDC, Establish Trust) — já feito; atribuição de role collections a usuários/grupos IAS pós-primeiro-deploy |
| SaaS Registry (`saas-registry`/`application`, callbacks versionados no mta) — F1 | **Subaccount consumer de teste** (mesmo global account) — para o teste real de subscribe |
| Service Manager (`service-manager`/`container`) para o sidecar mtxs — F1 | **Assinaturas de aplicação** no cockpit: `tools` (HANA Central, já feita); `enterprise-messaging-hub`/`standard` (F4b); Work Zone de teste (F7) |
| Destination service (`destination`/`lite`) — F4/F5 | **Conteúdo de destinations** — Mail Destination central **na subaccount do provider** (ADR-0006) e destinations de fonte com `MAV.*` **na subaccount do consumer** (ADR-0023), criadas na UI do serviço (F4/F5). *Cloud Connector não participa de nenhuma frente — proibido pelo ADR-0029* |
| Event Mesh (`enterprise-messaging`/`default`, config de namespace no mta) — F4b | **Instância AI Core Extended** (IA-F0) e **Object Store** (F6) — decisão managed×manual registrada no PLAN de cada frente |

Toolchain local: Node.js 20+, `@sap/cds-dk` com suporte a `hana`/`mtxs`, `mbt`, `cf` CLI. A F0 **verifica e documenta** cada item acima (linha do checklist da própria F0); item ausente vira bloqueio declarado da frente correspondente, não da F0 inteira.

## 4. Passo a passo por frente (F0–F8)

Cada subseção é fiel à tabela do PLAN §8. Os passos abaixo são o esqueleto do PLAN de cada frente — o detalhe fino (snippets, contratos, cadeias de observação) é **definido no PLAN da frente**.

### 4.1 F0 — `PLAN_CTX_FUNDACAO` (fundação)

**Objetivo:** repositório instanciado do template, adaptado a HANA/mtxs, com ADRs, pitfalls e CI operantes. **Pré-condições:** nenhuma (primeira frente); entitlements do §3 verificáveis.

1. Instanciar o `mav-cap-template` no repo `mav-context-engine` em **dois atos** — o `scripts/init-project.js` **não copia entre repos** (só renomeia placeholders in place na raiz onde roda): primeiro **copiar a árvore do template com lista de exclusão dos 4 docs que já existem** — [business/POSICIONAMENTO_MERCADO.md](business/POSICIONAMENTO_MERCADO.md), [architecture/OVERVIEW.md](architecture/OVERVIEW.md) (colide no mesmo caminho relativo com o do template; o do produto prevalece), [work/PLAN_CTX_MASTER.md](work/PLAN_CTX_MASTER.md) e este roteiro —, depois rodar `init-project.js` **já dentro do repo do produto**. O mecanismo exato (exclusão na cópia × backup/restauração) é fixado no PLAN da F0.
2. Adaptar o template (que nasce PostgreSQL) a **HANA + mtxs** ([ADR-0014](architecture/adr/ADR-0014-hana-cloud-e-cds-mtxs.md)): `package.json` (adicionar `@sap/cds-mtxs`, remover driver PostgreSQL), `cds requires` com perfil `hana`, `mta.yaml`, remoção dos scripts/artefatos PG.
3. Registrar os **ADRs 0006–0018** (via `/new-adr`): 0014 (HANA+mtxs) **marca como Substituído o ADR-0003** — único dos três que existe como arquivo no template; 0004/0005 pertencem ao baseline antigo, não existem no repo instanciado, e o supersede deles é registrado apenas no texto do 0014; 0013 reescrito (UI híbrida/Work Zone); 0015 (modelo limpo), 0016 (fila única), 0017 (porta push), 0018 (auditoria via plugin); 0006–0012 conforme OVERVIEW §7. Todos **Aceitos antes de F2**. *Nota:* a linha F0 do PLAN §8 ("ADRs 0013–0018") e a P4 ("numeram a partir de 0014") registram só o recorte novo e estão aquém do checklist §7 do PLAN e do OVERVIEW §7 — o intervalo completo 0006–0018 é a leitura que prevalece.
4. Registrar as **lições L1–L10** (PLAN §1.4) em `docs/standards/pitfalls.md` — a herança paga do Sentinel entra como conhecimento versionado.
5. Verificar entitlements do §3 e documentar o resultado (o que existe, o que bloqueia qual frente).
6. Ativar CI (**operador** — exige push/configuração de repo; o agente autoria os workflows) e estabelecer o **baseline** de `npm test` + `npm run lint:docs` (referência do gate final, §7).
7. As **skills do template** (`/new-plan`, `/new-prompt`, `/new-adr`, `/new-guide`, `/close-dt`, `/verify-docs`) passam a valer no repo do produto — conferir que `.claude/skills/` veio na instanciação.

**Critério de saída:** checklist §7 do PLAN — `grep "@sap/cds-mtxs" package.json` → 1 hit, `grep "postgres" package.json` → 0; pitfalls com L1–L10; ADRs presentes; lints + suítes verdes (baseline). **Referência no sentinel:** nenhuma — F0 é pura metodologia.

### 4.2 F1 — `PLAN_CTX_SAAS_MTXS` (SaaS + mtxs + identidade)

**Objetivo:** tenant assina no cockpit e fica `ACTIVE` com container HDI próprio, sem ação do provider. **Pré-condições:** F0; entitlements HANA/SaaS Registry/XSUAA/IAS+IPS.

1. Configurar `cds-mtxs` (sidecar) + saas-registry + XSUAA; trust IAS por OIDC e provisionamento IPS (P14 — configuração BTP do **operador**, já listada no §3; ao agente cabe a autoria de `xs-security.json`, mta e docs).
2. Modelar o container do provider: `Tenants`, `TenantSettings` (tiers/knobs desde já — P7), `ProvisioningLog` (PLAN §2.1); `deriveTenantIdentifiers(zid)` como função única.
3. Implementar hooks pós-subscribe (linha em `Tenants`, defaults de tier, entry point) com trilha idempotente em `ProvisioningLog` (PLAN §4.1).
4. Implementar unsubscribe: `INACTIVE` imediato, pacote de encerramento, expurgo pós-grace na **ordem obrigatória** (bucket antes do descarte do container).
5. Provar o isolamento estrutural: containers e credenciais distintos via Service Manager.
6. Exercitar `cds upgrade` de frota e medir a janela (runbook — R11); medir **custo por tenant** e registrar (R2).

**Critério de saída:** TC-CTX-1, 2, 4 (proibitivo, no CI), 8, 9; item de checklist da ordem do expurgo. **Referência no sentinel:** fluxo de onboarding/provisionamento como referência funcional (o que um tenant precisa ter ao nascer) — ler, nunca copiar.

### 4.3 F2 — `PLAN_CTX_MODELO_MOTOR` (modelo limpo + motor de regras)

**Objetivo:** modelo de negócio completo no container do tenant e avaliador de regras com versões nativas. **Pré-condições:** F1; ADRs 0015/0018 Aceitos; ALS premium disponível.

1. Modelar o **núcleo do motor** no container do tenant (`db/schema.cds`): `Sources` (ponteiro para BTP Destination da subaccount do assinante — ADR-0023), `Rules`, `RuleVersions`, `ContentPacks`, `Events` — **sem OrgUnits, PKs naturais** (P9). *(As matrizes — `RuleMatrices`/`MatrixRules`/`MatrixVersions`/`MatrixSources` — entraram depois, na onda do [ADR-0024](architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md); `RuleSources` foi substituída por `MatrixSources`.)* *(Emenda de minimalismo, operador 2026-08-07: as demais entidades do PLAN §2.2 nascem nas frentes donas — nada de schema-only especulativo.)*
2. Anotar `@PersonalData` e ativar `@cap-js/audit-logging` (P15). O trigger HDI append-only de `AiRuleChangeLog` **não nasce aqui**: a entidade nasce na F2 (passo 1), mas o trigger e o TC-CTX-24(c) são entrega da **IA-F4**, conforme PLAN §11.6.
3. Implementar o avaliador de regras: compilação da regra simples, avaliação **sempre sobre `RuleVersions` publicadas**, snapshot em `Findings.evaluatedAttributes`.
4. Implementar `UpsertSimpleRule` + dry-run/simulação contra janela histórica; reversão em 1 passo (republicar versão anterior).
5. Implementar guards de cadência/janela nas `Sources` (piso 15/teto 1440/overlap ≤ intervalo — P3; o piso baixou para 10 na F4c) com erro 400 tipado i18n.
6. Estruturar `ContentPacks` + o 1º pack (flag de baseline protegida herdada do pack).
7. Doc de API + coleção de requests das actions expostas — mesma janela.

**Critério de saída:** TC-CTX-3, 12; checklist `grep -rniE "orgunit"` → 0 (matrizes deixaram de ser proibidas — ADR-0024); `grep "entity .*Jobs" db/schema.cds` → 1. **Referência no sentinel:** o modelo de regras/matrizes como **contraexemplo** (o que P9 elimina) e a UX de regra simples como referência funcional.

> **✅ M1 (onda do motor) EXECUTADA E VALIDADA EM RUNTIME — 2026-08-21** — par em [`work/done/PLAN_CTX_MOTOR_DSL.md`](work/done/PLAN_CTX_MOTOR_DSL.md) / [`PROMPT_CTX_MOTOR_DSL.md`](work/done/PROMPT_CTX_MOTOR_DSL.md). O motor da F2 evoluiu para os DOIS modos da [ADR-0033](architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) (Aceita): árvore `when` do Sentinel por **cópia adaptada** (15 operadores, `valueField`, `(?i)`, composição `all`/`any`/`not`) em `Rules.definition`, validação estrutural na ESCRITA nomeando o nó, modo v1 congelado (veredito e `snapshotHash` intactos — provado por SQL no DEV), catálogo `listRuleAttributes` GERADO do normalizador. Paridade executável contra a suíte do Sentinel (TC-DSL-5) com as 2 únicas divergências nomeadas (ADR r.3); 6 mutações discriminadas. No DEV: cadeia §5.2 completa — dry-run de árvore, 400 nomeando `when.any`, snapshot com `when` por SQL, hash da baseline idêntico pós-upgrade, **achado real produzido por matriz ativa casando por árvore**, catálogo em pt. Restam da onda do motor: M2 (vocabulário/harvest), M3 (agregação — o dialeto já comporta), M4 (construtor visual de regras, no repo do shell — **sem DT aberta**: a `DT-CTX-RULES-DOTPATH-HELP-01` que se atribuía a ela foi resolvida em 2026-09-01), M5 (porte das regras).

> **✅ M2 (onda do motor) EXECUTADA E VALIDADA EM RUNTIME — 2026-08-21** — par em [`work/done/PLAN_CTX_MOTOR_VOCABULARIO.md`](work/done/PLAN_CTX_MOTOR_VOCABULARIO.md) / [`PROMPT_CTX_MOTOR_VOCABULARIO.md`](work/done/PROMPT_CTX_MOTOR_VOCABULARIO.md). Materializa a [ADR-0034](architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md) (Aceita): a superfície de avaliação é o vocabulário normalizado e catalogado — payload cru nunca é endereçável por regra. AUDITLOG de 12 → **26 chaves** derivadas na ingestão (identidade `isSystemUser`, detalhe do objeto configurado, detalhe do evento de segurança, duas estruturas como string JSON), porta push no MESMO regime de lista (`S4_FIELDS`), catálogo = **união deduplicada de 30** entradas bilíngues, e dado pessoal declarado no catálogo com anotação espelhada no modelo. No DEV, com o worker real ingerindo: chaves novas em dados reais, eventos antigos intactos, dry-run casando por `isSystemUser` com partição total. A **revisão adversarial** (5 lentes × 2 céticos, 30 alegações) achou e fechou 2 defeitos que os guards originais deixavam passar (chave vazia no ramo de trust; guard de metadado divergente incompleto).

> **✅ M3 (onda do motor) EXECUTADA E VALIDADA EM RUNTIME — 2026-08-21** — par em [`work/done/PLAN_CTX_MOTOR_AGREGACAO.md`](work/done/PLAN_CTX_MOTOR_AGREGACAO.md) / [`PROMPT_CTX_MOTOR_AGREGACAO.md`](work/done/PROMPT_CTX_MOTOR_AGREGACAO.md). Materializa a [ADR-0035](architecture/adr/ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md) (Aceita): regra de limiar conta eventos que casam o `when` numa janela fixa ancorada na época **sobre o instante do evento**, com estado em `AggregateStates` (PK `matriz, regra, janela, grupo`) e **disparo único arbitrado por escrita condicional no banco** — o achado é um Finding normal apontando o evento-gatilho, com criticidade, cooldown e supressão de sempre. Métricas `count` e `distinctCount`, validação do bloco na ESCRITA com 10 recusas nomeadas, `dryRunRule` simulando com estado efêmero. No DEV: rajada **repartida entre execuções** cruzando o limiar, evento **atrasado de 3 dias** contando sem realarmar, distintos **somando sob concorrência**, estado de matriz desativada expurgado e compensação devolvendo a contagem real (**mecanismo substituído em 2026-08-22** pelo livro de contribuições da frente M-EXA, abaixo: a contagem deixou de se desfazer). **Duas revisões adversariais** acharam 7 defeitos com a suíte verde — e a segunda achou 3 deles **dentro das correções da primeira**; um oitavo (`Cannot compare NCLOB and NCLOB`) só apareceu em HANA e gerou guarda executável (`TC-GRD-15`) mais a armadilha em `standards/pitfalls.md §3.1b`. Suíte 52/52, 12 mutações discriminadas. Duas dívidas registradas com decisão: `DT-CTX-CLASSIFY-EVENT-LEASE-01` (🔴 reserva de evento — decisão de arquitetura) e `DT-CTX-DRYRUN-SAMPLE-ORDER-01`. Restam da onda do motor: **M4** (construtor visual de regras, no repo do shell — **sem DT aberta**: a `DT-CTX-RULES-DOTPATH-HELP-01` que se atribuía a ela foi resolvida em 2026-09-01) e **M5** (porte das regras).

> **✅ M-EXA (frente derivada da DT) EXECUTADA E VALIDADA EM RUNTIME — 2026-08-22** — par em [`work/done/PLAN_CTX_MOTOR_CONTAGEM_EXATA.md`](work/done/PLAN_CTX_MOTOR_CONTAGEM_EXATA.md) / [`PROMPT_CTX_MOTOR_CONTAGEM_EXATA.md`](work/done/PROMPT_CTX_MOTOR_CONTAGEM_EXATA.md). Materializa a [ADR-0036](architecture/adr/ADR-0036-contagem-exactly-once-livro-de-contribuicoes.md) (Aceita) e **fecha a `DT-CTX-CLASSIFY-EVENT-LEASE-01` (🔴)** — pela TERCEIRA via, não por nenhuma das duas opções que a DT registrava. Contar passa a ser **inserir uma linha** no livro `AggregateContributions`, com PK natural `(matriz, regra, evento)`: quem insere conta, violação significa "já contou", e o total que decide o limiar é lido do livro com semântica de **travessia** (`eq` = a contagem PASSOU pelo valor). O contador de `AggregateStates` vira leitura de conveniência cuja ESCRITA continua obrigatória — é o ponto de serialização do grupo. A compensação manual de contagem **foi removida**: contribuição registra um fato verdadeiro e não se desfaz. Exclusão mútua por fonte (`ClassifyLeases`, lease com fencing em transação própria) entra como **otimização**, condicionada ao dialeto — o smoke da ETAPA 0 mediu que transação própria dentro da transação do job trava em SQLite. No DEV (HANA): duas `cds.tx` paralelas sobre os mesmos pendentes deram `livro=3, achados=1` (antes contava em dobro), retomada com `eq` e total já em 4 emitiu **uma** vez, purga sem órfãos nas duas direções, e uma das execuções paralelas foi **pulada pelo lease**. Suíte 52/52, 9 mutações M-EXA discriminadas. Restam da onda do motor: **M4** (construtor visual) e **M5** (porte das regras).

> **✅ M5 (onda do motor) EXECUTADA E VALIDADA EM RUNTIME — 2026-08-23** — par em [`work/done/PLAN_CTX_MOTOR_PORTE_REGRAS.md`](work/done/PLAN_CTX_MOTOR_PORTE_REGRAS.md) / [`PROMPT_CTX_MOTOR_PORTE_REGRAS.md`](work/done/PROMPT_CTX_MOTOR_PORTE_REGRAS.md). **O motor ganha consumidor de conteúdo:** o pack `btp-auditlog-corpus` traz **32 regras** portadas do corpus de referência por cópia adaptada com fonte citada (28 de evento + **4 de limiar** — rajada de autenticação de cliente OAuth, revogação em massa de grupos de autorização, exclusão em massa de usuários e de subcontas: exatamente os padrões que motivaram M3 e M-EXA). As 32 foram **re-derivadas por script** (cruzamento campo × tabela de tradução da M2 sobre o corpus, 32 de 56 — a lista não existe em arquivo do outro lado), a tradução das árvores é **rename mecânico** e os textos pt/en foram adaptados do catálogo de origem regra a regra, com revisão adversarial de fidelidade (41 correções aplicadas: 8 de condição que a árvore não sustenta, 3 de limiar mal descrito). Não era frente só de conteúdo: o caminho do pack tinha **dois defeitos de contrato** que a primeira regra não-v1 dispara — `assertValid` compilava a regra crua (árvore em `definition` recusada com "'field' é obrigatório") e `installContentPack` **descartava a árvore em silêncio** enquanto o `pack-sync` a gravava, então regra de agregação instalava **inerte**. Um terceiro, achado na execução: o gate de vocabulário **não cobria a folha** do `when`, só o `groupBy` — regra com `field` inexistente era aceita em todos os call sites e nunca casava nada. Entra também a diretriz do operador **1 matriz baseline por TIPO DE CONECTOR**: coluna nova `RuleMatrices.connectorType`, herdada do pack pela matriz gerenciada, com filtro em `loadEligibleMatrices` que só pula quando **ambos** os lados são conhecidos e diferem (fonte sem tipo continua avaliada — na dúvida, avalia-se). E **fecha a `DT-CTX-REVERT-PACK-GUARD-01`** pela decisão do operador (reverter regra de pack conta como customização), junto com um defeito medido no mesmo probe: o revert **não gravava `definition`**, então reverter regra de árvore publicava a versão antiga e deixava a linha na nova — o `publishMatrix` seguinte desfazia a reversão sozinho. No DEV (HANA): 32 regras instaladas **sem nenhuma inerte**, **4 snapshots com bloco `aggregate`** (invertendo a R5 da M3, que exigia 0), matriz `AUDITLOG` nascida INATIVA com 32 vínculos, e — ativada, com os eventos semeados **depois** — uma rajada real produziu **1 achado com evento-gatilho e livro de 12 contribuições distintas**; a mesma rajada numa fonte `IAS_CHANGELOG` deu **0 matrizes elegíveis** (o filtro exclui antes de avaliar, não depois). Suíte 53/53, 7 mutações M-PORT discriminadas. Resta da onda do motor: **M4** (construtor visual de regras, no repo do shell — **sem DT aberta**: a `DT-CTX-RULES-DOTPATH-HELP-01` que se atribuía a ela foi resolvida em 2026-09-01).

> **✅ M6 (onda do motor) EXECUTADA — 2026-09-11** — par em [`work/PLAN_CTX_PACKS_AUDITLOG_POR_AREA.md`](work/PLAN_CTX_PACKS_AUDITLOG_POR_AREA.md) / [`PROMPT_CTX_PACKS_AUDITLOG_POR_AREA.md`](work/PROMPT_CTX_PACKS_AUDITLOG_POR_AREA.md). **O conteúdo de Audit Log passa a ser organizado por área — por público, não por conector:** 4 packs, cada um com a sua matriz gerenciada sem afinidade própria — `btp-auditlog-identity` (Gestão de acessos, 13 regras), `btp-auditlog-security` (Segurança da informação, 17), `btp-auditlog-compliance` (Auditoria e conformidade, 7, protegido) e `btp-auditlog-platform` (Operação de plataforma, 8): **45 regras, 40 `ruleKey` distintos**, todas com `connectorType: AUDITLOG` declarado na regra e com caso positivo na fixture de payloads (47 casos, 41 positivos). A área de conformidade repete **5 detecções como gêmeas declaradas** (`twinOf`), com a paridade de `definition` e de conector conferida no carregamento do catálogo — que passa a ser lido no boot do `srv` e do worker. `btp-audit-baseline` e `btp-auditlog-corpus` são **descontinuados** em `2.0.0` (`deprecated.replacedBy` = as 4 áreas): somem de `listContentPacks`, o install responde 409 `content_pack_deprecated`, e no tenant instalado o `pack-sync` desativa as regras, remove os vínculos e republica a matriz vazia sem tocar `active` ([runbook](operations/runbooks/RUNBOOK_DESCONTINUACAO_DE_PACK.md)). O texto de regra no idioma da tela passa a ser resolvido por `(pack, ruleKey)`, e o assistente de onboarding descarta a matriz pré-selecionada quando o cliente troca de área numa 2ª visita. **Portões:** 6 linhas ficaram fora por falta de registro real, decididas pela sonda `--gates` antes da redação (service binding criado e apagado, assinatura SaaS criada e cancelada, e as duas de dado pessoal), cada uma com DT nominal na [CONSOLIDADA §25](debt/DIVIDA_TECNICA_CONSOLIDADA.md). **Suíte:** 67 suítes (66 pass, 0 fail, 1 skip), com TC-AREA-1 a TC-AREA-19 e 12 mutações M-AREA. **Runtime no DEV:** elos 1 a 6 da cadeia observados pela sonda versionada `scripts/probe-areas-runtime.js` (retirada dos antigos sem tocar o `active`, 4 áreas instaladas e inativas, gêmea com 2 públicos e limiar novo no motor real, com limpeza conferida), e o elo 3 pelo `MainService` servido no droplet. **Revisão adversarial:** 7 lentes, 50 achados, 31 mutações e 3 rodadas de verificação independente — entre as correções, o catálogo passou a rodar `assertValid` por pack, a paridade de gêmea passou a comparar a condição nos dois modos da ADR-0033, e a fixture ganhou 9 casos (1 positivo de grafia e 8 negativos de uma diferença). *(Par parcial: falta a sessão de tela da `DT-VALIDATION-RUNTIME-PENDING-14` — 2ª visita do assistente, 409 por HTTP e digest real.)*


> **✅ E1 (motor agnóstico — contrato e diagnóstico) EXECUTADA — 2026-09-16** — par em [`work/done/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md`](work/done/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md) / [`work/done/PROMPT_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md`](work/done/PROMPT_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md), primeira das cinco entregas do [master do motor agnóstico](work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md) (materializa a [ADR-0039](architecture/adr/ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md), **Aceita**). **O motor passa a SERVIR o contrato que já sustentava:** `ruleDslCapabilities` projeta os 15 operadores da árvore, os 6 de `valueField`, os 6 do modo v1 e os limites, direto das constantes do avaliador — nenhuma tela mantém lista própria; `describeRuleDefinition` devolve validade com o **caminho do nó** recusado, resumo legível em pt/en e os atributos referenciados, por um módulo puro novo (`srv/lib/rule-describe.js`) que reaproveita a recusa de `compile` em vez de reimplementá-la; `dryRunRule` ganhou `explain`, que devolve a árvore avaliada por evento da amostra com presença e resultado por nó e **nenhum valor do evento** (o catálogo declara dado pessoal, a tela decide) — o percurso não tem curto-circuito, porque o ramo pulado é o que explica a não-correspondência. O parâmetro `definition` do dry-run virou `LargeString`: o teto de `String(4000)` valia até em chamada programática (`ASSERT_DATA_TYPE`, medido) e recusava árvore que o produto aceita publicar. A folha de 15 operadores foi **movida** para `evaluateLeaf` sem uma linha alterada, para que o diagnóstico componha a mesma folha em vez de copiá-la. A validação com vocabulário virou **sede única** (`validarDefinicao`) nas seis portas de definição — e `revertRule`, que não validava nenhuma, passou a recusar snapshot cuja chave saiu do vocabulário, fechando o caminho que republicava regra **muda**. `personalData` entrou no catálogo servido (13 das 40 chaves). Bateria TC-CTD-1..15 em duas suítes novas (7 unit + 7 integração), **9 mutações M-CTD-1..9 todas discriminadoras** com hash conferido na reversão, e o anexo [`inventario-capacidades.md`](work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/inventario-capacidades.md) classifica **50 capacidades** do motor entre os dois produtos (19 existem, 14 são divergência deliberada — oito delas com o CTX indo além, nomeadas uma a uma —, 14 faltam, 3 são de outro domínio), com a seção *Portão da E2* que o PLAN da entrega seguinte consome. Restam do master: **E2** (política efetiva e simulação), **E3** (autoria nos dois apps), **E4** (adaptadores extensíveis) e **E5** (catálogo compartilhado).

> **✅ E2 (motor agnóstico — políticas e simulação) EXECUTADA — 2026-09-16** — par em [`work/done/PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md`](work/done/PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md) / [`work/done/PROMPT_CTX_MOTOR_POLITICAS_E_SIMULACAO.md`](work/done/PROMPT_CTX_MOTOR_POLITICAS_E_SIMULACAO.md), segunda das cinco entregas do [master do motor agnóstico](work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md). **A supressão deixou de conhecer só a regra:** `Rules.suppressionKeyFields` declara quais atributos do evento formam a chave, e a janela passa a ser por **combinação de valores** — dois atores distintos disparando a mesma regra na mesma hora geram dois avisos, onde antes o segundo era engolido. O estado vive em `SuppressionStates` (PK `(regra, fonte, matriz, hash)`), irmã de `CooldownStates`, que segue intocada para quem não usa atributos: regra sem chave produz o **mesmo snapshot byte a byte** de antes da entrega (hash pré-E2 conferido em TC-POL-5). O que a tabela guarda é SHA-256 dos valores canonizados, nunca o valor. O ciclo de vida fechou sem fila nova: a varredura diária de retenção ganhou a classe `unit: 'expiry'` — corte no vencimento que a própria linha carrega, num `DELETE` único com o predicado dentro do statement, que é o que fecha a corrida com o rearme concorrente (TC-POL-16 prova nas duas ordens). A política efetiva passou a ser servida **com a origem de cada campo** (`override`/`rule`/`default`) por uma projeção única, e a simulação ganhou os dois contextos que faltavam: `dryRunRule` aceita amostra **colada** (`sampleEvents`, teto 100, sem ler `Events`) e `dryRunMatrix` simula a matriz **publicada** numa fonte pela mesma elegibilidade e travessia do motor (`matchesOf`), inclusive antes de ativá-la, sem gravar nada. Bateria TC-POL-1..26 em cinco suítes (três novas), **12 mutações M-POL-1..12 todas discriminadoras** com base verde conferida antes e reversão por texto, e a paridade `classifyPending` × `dryRunMatrix` provada sobre a mesma fixture (TC-POL-22). Os metadados do produto de referência que **não** viraram coluna (`classId`, `bucket`, `appliesToCategory`, escala `P0–P3`, cooldown em segundos) têm equivalência decidida e publicada na doc de API, que a E5 consome. Restam do master: **E3** (autoria nos dois apps), **E4** (adaptadores extensíveis) e **E5** (catálogo compartilhado).

### 4.4 F3 — `PLAN_CTX_JOB_ORCHESTRATION` (fila única)

**Objetivo:** uma lib de fila e um worker, mecânica escrita uma vez para os 4 kinds. **Pré-condições:** F2 executada; ADR-0016 Aceito. *(Emenda de minimalismo: a entidade `Jobs` nasce AQUI, junto com sua mecânica — colunas fechadas pelo PLAN master §2.2/§3.2.)*

1. Implementar `srv/lib/job-queue`: claim atômico com lock, lease com fencing por dono, teto de runtime **na linha do job**, reaper, backoff com kill-switch, devolução no SIGTERM (L4).
2. Restringir SQL nativo a **pontos únicos documentados**, cada um com teste de contrato (L5 — casing/retorno de DML). *(Emenda, operador 2026-08-07: são **dois** — a lib de fila e o leitor da plataforma; o modelo do provider não está no CSN do `srv`, então CQL é impossível ali. Ver [PLAN_CTX_JOB_ORCHESTRATION §P3](work/done/PLAN_CTX_JOB_ORCHESTRATION.md).)*
3. Implementar o módulo worker único consumindo a lib — a **mecânica serve aos 4 kinds**; **política por kind nos services** (P10). *(Emenda, operador 2026-08-07: o **registry de executores nasce vazio**; cada executor chega com a frente dona — SCAN/INGEST na F4, DIGEST na F5, EXPORT na F6. Job de kind sem executor falha limpo com `no_executor_for_kind`, o que também é o que prova a mecânica em runtime real antes do primeiro executor.)*
4. ~~Implementar `scheduleNext` (fecho de SCAN) e `recovery` (10 min)~~ → **movido para a F4** *(emenda aprovada pelo operador em 2026-08-07)*: ambos são **política do kind SCAN**, não mecânica de fila (o próprio ADR-0016 §4 fixa que política vive no service que enfileira), e `scheduleNext` depende de `Sources.scanWatermarkTo`, que só existe comentado como `PENDENTE-CONSUMIDOR(F4)`. Implementá-los na F3 exigiria materializar campo de outra frente e escrever política dentro da fila. Justificativa completa em [PLAN_CTX_JOB_ORCHESTRATION §0.1](work/done/PLAN_CTX_JOB_ORCHESTRATION.md).
5. **Validar a tabela de corrida em runtime** (números observados, não prosa — `PLAN_GUIDE.md §3.9`).
6. Testes de fencing/reaper com prova por mutação (guarda E call site).

**Critério de saída:** **TC-CTX-13** (claim exclusivo, fencing, reaper); checklist "lib de fila com guarda E call site". *(Emenda, operador 2026-08-07: **TC-CTX-10** — recovery de cadeia em ≤ 10 min — sai daqui e passa à F4 junto com `recovery`; a F3 não tem cadeia de SCAN para recuperar.)* **Referência no sentinel:** as filas irmãs (notifier/stream/extração) como **catálogo dos defeitos de L4** — lease sem fencing, teto fora da linha do job; ler para não repetir, nunca portar.

### 4.5 F4 — `PLAN_CTX_INGESTAO` (arquitetura de ingestão + `AUDITLOG` + Normalize)

**Objetivo:** a arquitetura de ingestão extensível (registry de conectores — PLAN master §3.3) provada fim-a-fim com o primeiro conector pull. **Pré-condições:** F3; ADR-0017 e ADR-0023 Aceitos; instância `auditlog-management` + Destination `MAV.connectorType=AUDITLOG` **na subaccount do CONSUMER** (o produto resolve tenant-aware por `iss` e nunca cai no provider — ADR-0023). *(Split F4/F4b, operador 2026-08-08: `S4_PRIVATE` e a porta push Event Mesh saem desta frente para a **§4.5b**, com gatilho próprio — a arquitetura já nasce pronta para elas.)*

1. Implementar o registry de conectores + o conector pull `AUDITLOG` (BTP) com paginação e janela por parâmetros (P3). **Base de harvest §1.5-①:** `connector-registry.js`, `connector-http-config.js` e `auditlog-connector.js` do Sentinel entram copiados e adaptados (Destination `MAV.*`, erros tipados); a probe do contrato real da API permanece bloqueadora (regra 3 do harvest).
2. Implementar **orçamento de páginas por fonte** (token bucket compartilhado varredura×extração — L7).
3. Implementar Normalize: modelo comum + enriquecimento (quem/o quê/onde/quando), idempotência pela UNIQUE de `Events` — o dedupe já desenhado para acomodar a origem push da F4b. Base de harvest: contrato flat de normalização do Sentinel (§1.5-①).
4. Impor **somente leitura no nível da conexão** (P12): recusa de credencial com escopo de escrita no onboarding de fonte.
5. Doc de API/conectores + coleção de requests — mesma janela.
6. **Recebido da F3** *(emenda aprovada pelo operador em 2026-08-07)*: **registrar o executor `SCAN`** no registry do worker — que a F3 deixou vazio por desenho; **descomentar `Sources.scanWatermarkTo`/`scanLookbackMinutes`/`apiBudget*` e `Jobs.windowFrom/To`** (blocos `PENDENTE-CONSUMIDOR(F4)`), pois esta frente traz o call site; implementar **`scheduleNext`** (fecho de SCAN agenda o próximo em `max(now, watermark)+intervalo`) e **`recovery`** (10 min: fonte `enabled` sem job `QUEUED/RUNNING` do kind → insere), ambos **no service que enfileira**, nunca dentro da lib de fila (ADR-0016 §4), conforme a tabela de corrida do [PLAN master §3.2](work/PLAN_CTX_MASTER.md) e da [F3 §3.2](work/done/PLAN_CTX_JOB_ORCHESTRATION.md).

**Critério de saída:** TC-CTX-17, 23a (recusa de credencial de escrita no onboarding — o proibitivo integral fecha na F4b) **+ TC-CTX-10** (recovery insere job faltante em ≤ 10 min — recebido da F3). **Referência no sentinel:** além do harvest §1.5-①, o leitor do Audit Log do BTP como referência funcional de paginação/janela e origem da lição L7.

> **✅ EXECUTADA em 2026-08-08** — par arquivado em [`work/done/PLAN_CTX_INGESTAO.md`](work/done/PLAN_CTX_INGESTAO.md) / [`PROMPT_CTX_INGESTAO.md`](work/done/PROMPT_CTX_INGESTAO.md). Cadeia real em us10-001: 454 registros do Audit Log → 452 `Events` → watermark + próximo SCAN agendado; motor da F2 casando dado real. Três defeitos de produção só visíveis fora do sqlite (pitfalls **§3.0a** e **§4.9**) e 1 dívida aberta (`DT-CTX-PACK-UPGRADE-01`).

### 4.5b F4b — [`PLAN_CTX_INGESTAO_S4_PUSH`](work/PLAN_CTX_INGESTAO_S4_PUSH.md) (porta push Event Mesh — a única porta S/4)

**Objetivo:** a porta push sobre a arquitetura da F4 — eventos de negócio via Event Mesh (CloudEvents) — provando na prática que fonte nova não toca o pipeline (PLAN master §3.3). **Desde a Revisão 9 ([ADR-0029](architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md)) esta é a ÚNICA integração S/4 do produto**: o conector pull `S4_PRIVATE` foi removido do portfólio (túnel de Cloud Connector terminaria na GA do provider — proibido por compliance; o conector permanece no Sentinel, oferta dedicada). A publicação de eventos é conexão **outbound** do sistema do cliente — vale para S/4 privado e cloud, sem Cloud Connector, sem credencial do ERP custodiada pelo provider, e com o cliente escolhendo o que emite. **Gatilho (conferível):** S/4 do cliente com event enablement (capacidade de emissão outbound) + entitlements `enterprise-messaging`/`enterprise-messaging-hub` atribuídos na subaccount do assinante. Enquanto não disparar, a frente fica registrada aqui e no portfólio (PLAN master §8) — **Event Mesh + S/4HANA não saem do roadmap**. **Pré-condições:** F4 executada.

1. ~~Implementar a porta push: handler Event Mesh, validação de origem/assinatura de CloudEvents, enfileiramento `INGEST` (executor registrado nesta frente); dedupe pull×push pela UNIQUE de `Events`~~ — **IMPLEMENTADO em 2026-08-19** pelo par [PLAN_CTX_INGESTAO_S4_PUSH](work/PLAN_CTX_INGESTAO_S4_PUSH.md) / [PROMPT_CTX_INGESTAO_S4_PUSH](work/PROMPT_CTX_INGESTAO_S4_PUSH.md): webhook em `srv/connectors/push.js` montado por `srv/server.js` (bootstrap do CAP, fora do OData), executor `INGEST` em `srv/connectors/ingest.js` com call site em `srv/connectors/index.js`, regime push em `Sources` (`connectorType` + `pushCredentialHash`, guard XOR contra o regime pull) e credencial por fonte rotacionável pela action `regeneratePushCredential`. `IMPLEMENTED_CONNECTOR_TYPES` passou a ser a **união** `READERS ∪ PUSH_TYPES`, e a allowlist de kinds sem executor ficou **vazia**.
2. ~~Documentar o pré-requisito de event enablement por tipo de sistema (S/4 privado × cloud) no catálogo do ADR-0027~~ — **ENTREGUE**: tipo `S4HANA` com a fonte `S4_EVENTS` `available` (`srv/catalog/system-types.v1.json`, catálogo v2.2.0), com os três pré-requisitos e a nota de que **não há destination a criar** neste regime.
3. ~~Doc de API/tópicos + coleção de requests~~ — **ENTREGUE**: [02_Ingestao_e_Fontes.md §8](api/02_Ingestao_e_Fontes.md), a tabela de status do webhook no [contrato de erro §6](api/00_Contrato_de_Erro.md) e os blocos 10–20 de `docs/api/requests/ingestao.http`.

**Critério de saída:** TC-CTX-18 (porta push) + TC-CTX-23 integral (nenhuma escrita a sistema conectado em nenhum fluxo, agora com broker no alcance).

> **⚠️ Estado em 2026-08-19: entregue e provado no DEV; falta a medição contra o broker.** Não existe instância de Event Mesh no espaço do DEV (`cf services` → nenhuma; a oferta `enterprise-messaging` plano `default` **está** entitled) nem S/4 emissor, e provisionar a instância é ato do operador (§2). A execução foi autorizada com o desvio declarado, e a cadeia foi provada com um **cliente HTTP no lugar do broker**, contra o artefato deployado e o worker real: `202` → job `INGEST` → `Events` (`nativeEventId` = `ce.id`) → `Finding NEW/HIGH` → replay dedupado; segredo errado → `401`, CloudEvent sem `id` → `422`. O **contrato de transporte** (handshake, formato do header de credencial, modo de lote, política de reentrega) segue a especificação pública que o Event Mesh implementa, isolado em três pontos marcados `MEDIR:` em `srv/connectors/push.js` — `DT-CTX-EM-CONTRACT-01`. **Desbloqueio:** provisionar a instância e rodar a ETAPA 0.0 do PROMPT. *(Nesta frente também se descobriu e corrigiu por que **nenhuma coluna nova chegava aos assinantes** desde a F1: o empacotamento do `resources.tgz` falhava em silêncio no build — ver [RESOLVIDA §16](work/done/DIVIDA_TECNICA_RESOLVIDA.md).)*

**Referência no sentinel:** nenhuma — o Sentinel não tem consumo de Event Mesh (o `S4_PRIVATE` dele está no anti-catálogo §1.5 para este produto).

### 4.5c F4c — observabilidade de ingestão: registry de leitores + watchdog de silêncio de fonte

*(Frente **reescopada pela Revisão 9/[ADR-0029](architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md)** — decisão do operador, 2026-08-10. A redação original desta frente era o conector `SCC_MONITOR`, que lia a Monitoring API do Cloud Connector pelo próprio túnel: o túnel é proibido pelo ADR-0029, e sem `S4_PRIVATE` o conector perdeu o objeto que vigiava. **Re-derivada em 2026-08-19**: [PLAN_CTX_WATCHDOG_SILENCIO](work/done/PLAN_CTX_WATCHDOG_SILENCIO.md) substitui `PLAN_CTX_CONECTIVIDADE_SCC.md` — o corpo histórico vive no histórico git; a linhagem está na §1.0 do PLAN novo.)*

**Objetivo:** fechar as duas entregas da frente original que continuam necessárias e não dependem de conexão nova: **(a) o registry de leitores** — a metade que faltava da extensibilidade prometida na F4, **já entregue** (item 1 abaixo), então a F4b não esbarra mais nisso — e **(b) o watchdog de silêncio de fonte**: "`Findings` vazio é indistinguível de 'nada aconteceu'" continua verdadeiro para toda fonte; a ausência de eventos esperados vira **finding sintético** (harvest §1.5-⑥, `audit-gap-watchdog` do Sentinel como referência), sem tocar nenhum sistema do cliente. **Gatilho:** nenhum externo — só código e fontes já existentes. **Pré-condições:** F4 e F5 executadas. O [ADR-0028](architecture/adr/ADR-0028-conectores-de-estado-transicao-e-heartbeat.md) permanece **Proposta** — o modelo de estado volta a ser necessário quando existir fonte de estado sem túnel (candidata: `CALM`).

1. ~~Registry de leitores (`srv/connectors/readers.js`) + despacho por tipo no executor~~ — **ENTREGUE em 2026-08-14** pelo par [PLAN_CTX_OCP_MOTOR](work/done/PLAN_CTX_OCP_MOTOR.md) / [PROMPT_CTX_OCP_MOTOR](work/done/PROMPT_CTX_OCP_MOTOR.md), junto do registry de canais do notify (a mesma costura, do outro lado do pipeline). DoD atingido: `grep -n "'AUDITLOG'" srv/connectors/scan.js` → 0; `IMPLEMENTED_CONNECTOR_TYPES` passou a **derivar** de `READERS`; tipo fora do registry falha alto (`connector_not_available`, TC-OCP-2). A **guarda de troca de tipo sob fonte em uso** NÃO entrou: com um único leitor ela é inerte — toda troca já cai em `connector_not_available` — e materializá-la agora violaria o invariante 11; ela era pré-condição registrada do **2º leitor** (R4 do PLAN) — e **ENTREGUE em 2026-09-01** pela F4d ([PLAN_CTX_INGESTAO_CF_EVENTS](work/done/PLAN_CTX_INGESTAO_CF_EVENTS.md)), junto do conector `CF_EVENTS`: comparação em `srv/connectors/scan.js` logo após resolver o tipo (recusa `connector_type_changed` **antes de ler qualquer página**) e ESCRITA do pin no fecho, ao lado do watermark que ela protege. Discriminadores: TC-CFE-10 (mutação M-CFE-1) e TC-CFE-10b (M-CFE-1b).
2. ~~Watchdog de silêncio: política do worker que compara a última ingestão efetiva de cada fonte `enabled` com a cadência esperada e sintetiza evento canônico de silêncio (idempotente por janela)~~ — **ENTREGUE em 2026-08-19** pelo par [PLAN_CTX_WATCHDOG_SILENCIO](work/done/PLAN_CTX_WATCHDOG_SILENCIO.md) / [PROMPT_CTX_WATCHDOG_SILENCIO](work/done/PROMPT_CTX_WATCHDOG_SILENCIO.md). Política `silence-watchdog` (`srv/connectors/watchdog.js`, call site em `srv/connectors/index.js:52`): detecção por **ausência de eventos não-sintéticos** na janela (watermark parado seria cego à causa mais grave — origem muda avança o watermark), síntese de `source.silent` direto em `Events` com id determinístico em **grade fixa**, idempotência estrutural pela UNIQUE, e classificação feita pelo próprio watchdog (na cadeia quebrada nenhum SCAN roda). Vocabulário: `SYNTHETIC_EVENT_TYPES` em `normalize.js`. Parâmetros: `WATCHDOG_SILENCE_CYCLES` (3) e `WATCHDOG_MIN_WINDOW_MINUTES` (30).
3. ~~**Piso de cadência de fonte 15 → 10 min** (emenda à P3 do master) com **desacoplamento** do piso de digest, que fica em 15~~ — **ENTREGUE em 2026-08-19**: `SCAN_FLOOR_MINUTES = 10` (`srv/service.js:70`) e `DIGEST_FLOOR_MINUTES = 15` (`:78`), usados em guards disjuntos; TC-WDG-9 recusa fonte 9 e digest 14 contra os handlers reais, e derruba a suíte se as constantes voltarem a ser uma só.
4. ~~Content pack da **área própria `CONNECTIVITY`**~~ — **ENTREGUE em 2026-08-19**: `PackArea` alargado para `String(20)` com o valor `CONNECTIVITY` (`db/schema.cds:112`) e pack `srv/packs/connectivity-baseline.v1.json` com a regra `source-silent` (`baselineProtected: false` — silêncio pode ser esperado; quem alarma é a matriz do cliente). A área nasceu com consumidor (invariante 11) e recebe depois `CALM`/`CPI_MPL` (§4.5d).
5. ~~Doc de API + atualização da doc de ingestão~~ — **ENTREGUE em 2026-08-19**: [02_Ingestao_e_Fontes.md §8](api/02_Ingestao_e_Fontes.md) (semântica, payload do sintético, troubleshooting) e as duas envs no registro de parâmetros. Sem endpoint novo nesta frente — nenhuma coleção `.http` a estender.

**Critério de saída** (do que RESTA — o item 1 já fechou o seu): fonte silenciada (desabilitar a origem no DEV) produz exatamente 1 finding sintético por janela e o digest o entrega com identificador real (L1); baixar o piso da fonte **não** baixou o do digest. *(O "registry provado com 2 fontes ativas no mesmo ciclo" migrou para a frente do **2º leitor** e foi **CUMPRIDO em 2026-09-01** pela F4d: TC-CFE-12 exercita duas fontes reais de tipos diferentes no mesmo ciclo — cada uma lida pelo seu leitor, com a sua destination e watermarks independentes.)* **Referência no sentinel:** harvest §1.5-⑥ (`audit-gap-watchdog`).

### 4.5d Roadmap — agregadores de nuvem (com gatilho, sem data)

Registrado como roadmap por **decisão do operador (2026-08-10)**: são as fontes de maior valor para "erro de integração", mas **o DEV não consegue simular nenhuma das duas** hoje — a integração com `MessageProcessingLogs` do CPI existe e já foi operada, porém a licença do produto expirou. Sem cenário reproduzível não há porta 3 do DoD, e frente que nasce sabendo que não fecha runtime não entra no portfólio. **Emenda da Revisão 9 (ADR-0029): o `CALM` é promovido a primeiro da fila** — com o `S4_PRIVATE` fora do portfólio, ele é o substituto parcial da visão operacional do S/4 **sem tocar o S/4** (OAuth2, sem túnel — exatamente a postura de conexão que o ADR-0029 exige); o gatilho dele passa a ser conferível: tenant Cloud ALM disponível para o DEV.

| Fonte candidata | `connectorType` previsto | O que traz | Gatilho |
|---|---|---|---|
| SAP Cloud ALM — Integration & Exception Monitoring | `CALM` | Erros de interface e exceções **correlacionados entre sistemas**, já normalizados, por API REST/OData com OAuth2 — sem túnel e sem ABAP no cliente. **Primeiro da fila (ADR-0029)** | Tenant Cloud ALM disponível para o DEV |
| SAP Integration Suite (Cloud Integration) | `CPI_MPL` | `MessageProcessingLogs` por OData: falha de iFlow, retry, payload de erro | Licença do produto reativada no ambiente de teste |

**Onde essas fontes se encaixam no modelo — e por que o CPI não é apêndice do S/4HANA.** A unidade de agrupamento do produto é o **tipo de sistema** ([ADR-0027](architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md)), não a área funcional: o cliente pensa "meu Integration Suite", não "minha fonte de log de mensagem". O Cloud Integration integra dezenas de sistemas além do S/4 — pendurá-lo no S/4HANA seria descrever a topologia errada. Ele é, portanto, **caixa própria** no catálogo de tipos de sistema, com as suas fontes listadas juntas e marcadas `planned` até o conector existir:

```
BTP_SUBACCOUNT ──▶ AUDITLOG (available) │ CF_EVENTS (available — F4d, 2026-09-01)
INTEGRATION_SUITE ▶ CPI_MPL (planned)   │ AUDITLOG da própria subaccount (available) │ CF_EVENTS (available)
S4HANA ───────────▶ S4_EVENTS via Event Mesh (F4b) — ÚNICA porta S/4 (ADR-0029)
CLOUD_ALM ────────▶ CALM (planned — primeiro da fila; gatilho: tenant p/ DEV)
```

*(O tipo `CLOUD_CONNECTOR` saiu do catálogo na Revisão 9 — o conector `SCC_MONITOR` morreu com a proibição do túnel (ADR-0029) e a F4c foi reescopada para registry de leitores + watchdog de silêncio, §4.5c.)*

Os dois eixos não se confundem e ambos são necessários: **tipo de sistema** é de onde o dado vem (a caixa acima, ADR-0027); **`PackArea`** é a família funcional a que as regras pertencem — e, pelo princípio fixado pelo operador em 2026-08-10, cada família aponta para uma área, nunca para um tipo de evento. `CALM` e `CPI_MPL` são, os dois, área **`CONNECTIVITY`** (criada na F4c), mesmo vindo de caixas diferentes: erro de integração é erro de integração, venha do Cloud ALM ou do Cloud Integration.

Materialização: entradas no `srv/catalog/system-types.v1.json` do ADR-0027 (que nasce como pré-etapa da F7), com `availability: "planned"` — o wizard as mostra como roadmap informativo e **nunca** cria `Sources` a partir delas (regra 2.1 do ADR-0027).

### 4.5e F4d — conector `CF_EVENTS`: o 2º leitor pull, e a prova de que a extensão é aditiva

**Par:** [PLAN_CTX_INGESTAO_CF_EVENTS](work/done/PLAN_CTX_INGESTAO_CF_EVENTS.md) / [PROMPT_CTX_INGESTAO_CF_EVENTS](work/done/PROMPT_CTX_INGESTAO_CF_EVENTS.md) — decisão do operador em 2026-09-01, antecipando o `CF_EVENTS` ao `CALM` da §4.5d.

**O que entregou:** o leitor dos audit events da CF API v3 (`srv/connectors/cf-events.js`, harvest §1.5-① adaptado do Sentinel), pela porta única prometida desde a F4 — entrada em `readers.js`, mapper e vocabulário `CF_FIELDS` em `normalize.js`, probe em `check.js` — mais a promoção das **três** entradas `CF_EVENTS` do catálogo a `available` com `destinationRecipe`, e as duas pendências que a §4.5c reservou ao 2º leitor: a **guarda de troca de tipo** e a **prova do registry com duas fontes ativas no mesmo ciclo**.

**A frente também era um teste de arquitetura** (critério do operador): se o desenho estivesse certo, o caminho natural de um conector novo seria **aditivo** — sem modificar nem remover código dos módulos antigos. Medido por `git diff` ao fim: `readers.js`, `check.js` e `errors.js` com **0 remoções** (inserção pura); `scan.js` com **0 remoções** (a guarda R4 é inserção); `srv/worker/`, `srv/service.js`, `srv/service.cds`, `srv/lib/destinations.js`, `watchdog.js`, `ingest.js`, `push.js` e `archive.js` **intocados**; `db/schema.cds` só em linhas de comentário; e **0 arquivos** do repositório do shell modificados — a promoção aparece no wizard porque ele é dirigido a dados do servidor. O critério achou uma costura **semiaberta** (`rule-attributes.js` importava as listas de vocabulário literalmente, e toda porta nova reescreveria as mesmas linhas): fechada na mesma frente com o registry `FIELD_LISTS` + paridade estrutural (TC-CFE-15/16), sob o princípio de **custo único × custo recorrente** que a entrega normatizou no [PLAN_GUIDE §3.5.1](process/PLAN_GUIDE.md).

**Estado (2026-09-01):** código, testes e docs entregues; `npm test` 57 suítes / 56 pass; probe de contrato e verificação de conexão provadas contra a API real do CF pelo artefato deployado. A ingestão de eventos reais está travada por **falta de papel no CF** do usuário técnico da destination de teste (`DT-VALIDATION-RUNTIME-PENDING-01`) — a API responde `200` com zero eventos em vez de recusar, que é exatamente a armadilha RBAC documentada em [pitfalls §4.16](standards/pitfalls.md).

### 4.6 F5 — `PLAN_CTX_CLASSIFY_NOTIFY` (varredura → notificação)

**Objetivo:** ciclo completo varredura → classificação → resumo entregue com prova real. **Pré-condições:** F4 (✅); ADR-0006 Aceito; canal de e-mail do provider configurado.

0. **Pré-etapa — ciclo de vida de content packs ([ADR-0022](architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md); fecha a DT-CTX-PACK-UPGRADE-01)** *(decisão do operador, 2026-08-08: classificar contra conteúdo desatualizado contaminaria a primeira cadeia real)*: guards por dimensão conteúdo×estado em `Rules`, actions `copyContentPack`/`copyRule` com proveniência, política `pack-sync` no registry do worker (todo update publica `RuleVersion` local — snapshot de auditoria por tenant), trilha local em `ContentPacks`, bump do `btp-audit-baseline` para `1.0.1` — o 1º sync corrige o tenant DEV (regra `servicekey` morta) e é a prova de runtime.

1. Implementar o job `SCAN`: janela por watermark deslizante (`watermark − overlap → now`, lookback inicial, clamp por retenção — P3), leitura sob orçamento, fecho grava watermark e agenda o próximo.
2. Classificação contra `RuleVersions` publicadas → `Findings`; cooldown **na origem** (`CooldownStates`).
3. Fila de `Notifications` sobre a lib única; digest por lote na cadência do tenant.
4. Contrato **anti-falso-SENT** (L1): `SENT` só com identificador real de entrega; aceito-sem-id vira estado próprio tipado.
5. Canal: Mail Destination **central do provider** (default — `SMTP_MAIL`), sem vazamento entre tenants; destinos **tipados** (L9); digest leva link, nunca anexo; **o cliente pode desligar o envio** (`NotificationSettings.digestEnabled` — requisito do operador, 2026-08-08: sem isso um tenant com baseline instalada não teria como parar os e-mails). ANS e destination própria do tenant → **§4.6b**.
6. Executar a **cadeia de observação A em DEV** (subscribe → SCAN → `Findings`/`Notifications` via SQL → e-mail com id real — PLAN §5). *Corte declarado:* na F5 a cadeia é observada até o elo de e-mail (elos de backend); o elo final da definição do PLAN — "app de runs no Work Zone" — só existe a partir de F7 e é fechado no gate final (§7.3, que cobre o launchpad).

**Critério de saída:** TC-CTX-5, 6, 7, **22a** (fallback default; o TC-CTX-22 integral fecha na §4.6b) + TC-F5-8 (kill-switch do cliente); cadeia A observada até o elo de e-mail. **Referência no sentinel:** o caso real do falso `SENT` do publisher SMTP (origem da L1). **Base de harvest: pacote §1.5-②** (event-builder, renderers HTML, bundles i18n, sanitize, publishers SMTP/ANS com anti-falso-SENT já implementado, stream-enqueue com cooldown/rate-cap) — o PLAN da F5 parte desse catálogo, adaptando pela regra da §1.5.

> **✅ EXECUTADA em 2026-08-08** — par arquivado em [`work/done/PLAN_CTX_CLASSIFY_NOTIFY.md`](work/done/PLAN_CTX_CLASSIFY_NOTIFY.md) / [`PROMPT_CTX_CLASSIFY_NOTIFY.md`](work/done/PROMPT_CTX_CLASSIFY_NOTIFY.md). Cadeia A em us10-001: pack-sync → 530 eventos classificados (30 suprimidos por cooldown) → digest entregue pelo worker com **messageId real** do SMTP. Fechou a DT do ciclo de vida de packs (ADR-0022) e abriu `DT-CTX-PACK-RULEKEY-01`; **pitfall §3.0b** novo (`req.subject` não carrega o `where`) — que também corrigiu guards da F2.

### 4.6b F5b — `PLAN_CTX_NOTIFY_CANAIS_AVANCADOS` (ANS + destination própria do tenant)

**Objetivo:** os modos avançados do [ADR-0006](architecture/adr/ADR-0006-canal-de-notificacao.md) §2 sobre o registry de canal tipado que a F5 deixa pronto — o cliente maduro passa a receber pelo próprio domínio ou pelo ANS que já opera. **Gatilho (conferível):** primeiro tenant com exigência contratual de canal próprio **ou** instância ANS disponível para teste na subaccount. **Pré-condições:** F5 executada.

1. Ativar `ChannelType.ANS` e `TENANT_SMTP` (blocos `PENDENTE-CONSUMIDOR(F5b)` do schema) + resolução por configuração do tenant.
2. Publisher ANS (harvest §1.5-②: `ans-client.js`) e Mail Destination **do tenant** (resolução tenant-aware — `iss`/JWT do subscriber, padrão do conector do Sentinel).
3. **TC-CTX-22 integral**: sem config → central do provider; com própria/ANS → a do tenant; zero vazamento entre tenants.

**Critério de saída:** TC-CTX-22 integral verde com canal real do tenant. **Nota:** o contrato anti-falso-SENT (L1) é o mesmo — cada canal novo declara como devolve (ou não) o identificador de entrega.

### 4.7 F6 — `PLAN_CTX_EVIDENCIA` (extração dual + Object Store)

**Objetivo:** extração sob demanda com artefato dual, histórico real e download auditado. **Pré-condições:** F3 (fila) ∥ F5; ADRs 0008/0009 Aceitos; Object Store disponível.

1. Implementar a action de extração: validação de janela/quota contra `ConsumptionCounters` persistido; unicidade de exportação ativa por fonte como **validação 409 no service** (política fora da fila — P10).
2. Job `EXPORT`: artefato dual em streaming (planilha + NDJSON bruto) sob prefixo do tenant.
3. **Registry-first** (L2): objeto catalogado em `ObjectRegistry` antes do primeiro byte; falha de registro aborta; sweep de reconciliação por prefixo.
4. Histórico: 1 linha em `Extractions` por execução, chaves próprias, zero sobrescrita (P10).
5. URL assinada só a partir do registro, com posse verificada e trilha em `ObjectAccessLog`; retenção por tier (evidência × corpus) com `expiresAt` obrigatório; janitor + expurgo como únicos apagadores (L6, R9).
6. Executar a **cadeia de observação B em DEV** (pedido → `Jobs EXPORT` → registry-first → `Extractions COMPLETED` → download auditado — PLAN §5).

**Critério de saída:** TC-CTX-14, 15, 16 (proibitivo, no CI), 20; cadeia B observada. **Referência no sentinel:** o pipeline de extração/bucket (origem das lições L2 e L6) — o que deu errado com upload-antes-do-registro. **Base de harvest: pacote §1.5-③** (`audit-excel.js` streaming, category-buckets, objectstore-client, desenho dual-artefato, markers/registry com TTL) — o registry-first já provado lá entra adaptado à nossa persistência.

> **✅ EXECUTADA E VALIDADA EM RUNTIME — 2026-08-09** — par arquivado em [`work/done/PLAN_CTX_EVIDENCIA.md`](work/done/PLAN_CTX_EVIDENCIA.md) / [`PROMPT_CTX_EVIDENCIA.md`](work/done/PROMPT_CTX_EVIDENCIA.md). Entregues: schema (`Extractions`/`ObjectRegistry`/`ObjectAccessLog`/`ConsumptionCounters`), ponto único do bucket, geradores XLSX/NDJSON em streaming, executor `EXPORT` + política `storage-janitor`, as duas actions e a documentação ([04_Extracao_e_Evidencia.md](api/04_Extracao_e_Evidencia.md), runbook §5.4). **Porta 3 fechada**: cadeia B inteira observada no DEV — extração `COMPLETED` (22 eventos/22 achados), 2 objetos sob `t_<hash>/extractions/<id>/`, download real com `HTTP 200` e bytes conferindo com o registro (7436 B e 1411 B) + trilha em `ObjectAccessLog`, segunda execução sem sobrescrever nada (4 chaves distintas — TC-CTX-14 em runtime), e o janitor expirando **só** os alvos → bytes fora do bucket + `getDownloadUrl` respondendo `410 artifact_expired`. Resíduo: `DT-CTX-TRILHA-COMPOSITION-01` (endurecimento de schema).

### 4.7b F6b — `PLAN_CTX_ARQUIVO_RETENCAO` (arquivamento contínuo + retenção longa)

**Objetivo:** retenção de conformidade (365 d+) barata e replay/backfill: NDJSON RAW por janela de ingestão arquivado no Object Store **antes** de qualquer expurgo do HANA — decisões travadas no [PLAN master §4.6](work/PLAN_CTX_MASTER.md) (Revisão 8). **Pré-condições:** F6 executada (Object Store, registry-first, quotas); toca o fecho do SCAN da F4.

1. ~~Captura do RAW **na ingestão** (o `Events` não guarda payload cru): staging TTL curto × escrita inline no fecho do SCAN — decisão do PLAN da frente.~~ — **ENTREGUE em 2026-08-19**: staging `RawStaging` (`db/schema.cds`), capturado nas **duas** portas — PULL (`srv/connectors/scan.js:204`) e PUSH (`srv/connectors/ingest.js`) —, na mesma transação do `INSERT` de `Events`. Escolha do PLAN: staging, **não** TTL: a linha morre no fecho da janela que a arquivou, nunca por prazo. Captura **obrigatória** (falha derruba a página; TC-ARC-1 sabota o staging e exige a rejeição).
2. ~~Job `ARCHIVE` por janela fechada: NDJSON + manifest (janela, contagem, sha256), idempotente; registry-first.~~ — **ENTREGUE em 2026-08-19**: executor `ARCHIVE` + política `archive-schedule` (`srv/connectors/archive.js`, call sites em `srv/connectors/index.js`). Janela = dia UTC de `occurredAt`, fecha com `ARCHIVE_GRACE_HOURS`; **uma janela viva por fonte** (é o que faz o watermark andar em sequência). O "manifest" não virou arquivo à parte: janela, `recordCount`, `sizeBytes` e `sha256` são **colunas** do `ObjectRegistry` generalizado (`extraction` nullable + `source`/`windowFrom`/`windowTo`/`recordCount`) — ledger único mantém o janitor como apagador único (adendo na ADR-0009). Retardatário abaixo do watermark vira `part` suplementar, que **não** move a régua.
3. ~~**Invariante archive-before-purge fail-closed**: janitor só deleta janela coberta por arquivo confirmado; ausente → bloqueia + alerta (TC-CTX-25, proibitivo).~~ — **ENTREGUE em 2026-08-19**: o guard vive no **sweep de retenção** (`srv/lib/retention.js`, spec de `Events` com `archiveGuard`), não no janitor — quem expurga `Events` é a retenção; o janitor cuida de bytes. Corte efetivo por fonte = `min(cutoff do knob, Sources.archiveWatermarkTo)`; fonte **sem** watermark não perde linha nenhuma e o sweep avisa (`[retention] archive-before-purge: … N linha(s) retida(s)`). Ordem destrutiva provada por 5 mutações com revert por hash (M1–M5): `STORED` → `DELETE` do staging → watermark → retenção.
4. ~~Replay/backfill: re-ingestão a partir do NDJSON arquivado (dedupe pela UNIQUE de `Events`).~~ — **ENTREGUE em 2026-08-19**: action `replayArchive(source, windowFrom, windowTo)` → um job por objeto `STORED` que intersecta a janela; o executor baixa, descompacta e re-insere preservando o `eventId` **original** (reconstrói, não reinterpreta). Colisão na UNIQUE conta como `deduped`, não erro. Janela sem objeto é **recusada** com `404` — "0 objetos" com `200` leria como janela restaurada.
5. ~~**Modo avançado**: destino = Object Store do PRÓPRIO cliente via Destination na subaccount do assinante (`MAV.connectorType=ARCHIVE`, resolução tenant-aware — ADR-0023 aplicado a canal de saída); credencial custodiada/revogável pelo cliente, uso transitório por job; passo opcional do wizard com objeto-sonda (TC-CTX-26). Ato do cliente, fora do SaaS Registry.~~ — **ENTREGUE em 2026-08-19** (backend): `ArchiveSettings` (singleton `@readonly`) + actions `checkArchiveDestination`/`setArchiveMode`; cliente S3 **efêmero** por Destination (`tenant-storage.clientFromDestination`, sem cache, credencial nunca persistida nem logada). Sonda de 3 camadas (`DESTINATION` → `CLIENT` → `PROBE` com objeto-sonda gravado/lido/removido) roda **dentro** do `setArchiveMode`, que recusa `422 archive_probe_failed` sem verde. Objeto no bucket do cliente é registrado e vencido, mas **não** apagado por nós (a varredura (a) do janitor reconhece a chave fora do prefixo e segue). **Falta o passo do wizard** — UI é da F7.
6. ~~Tier de retenção 365 d como item de pricing; metering de bytes em `ConsumptionCounters`.~~ — **ENTREGUE em 2026-08-19**: `ARCHIVE_RETENTION_DAYS` no registry de `TenantSettings` (30–3650, default 365, FREE 90; **nunca** `zeroDisables` — `expiresAt` é obrigatório por ADR-0009) e `storageBytes` incrementado no fecho de cada objeto, reusando o `bumpCounter` do exporter.

**Critério de saída:** TC-CTX-25 e 26; corpus de ML passa a nascer daqui (a antiga IA-0 foi absorvida — `PLAN_CTX_IA_SUGESTOES` depende desta frente). **Referência no sentinel:** o Object Store como backup de Excel+NDJSON é a origem funcional da ideia; harvest §1.5-③ cobre a mecânica de escrita.

> **✅ EXECUTADA E VALIDADA EM RUNTIME — 2026-08-19** — par arquivado em [`work/done/PLAN_CTX_ARQUIVO_RETENCAO.md`](work/done/PLAN_CTX_ARQUIVO_RETENCAO.md) / [`PROMPT_CTX_ARQUIVO_RETENCAO.md`](work/done/PROMPT_CTX_ARQUIVO_RETENCAO.md). No DEV (tenant `90ea880a`) a política arquivou sozinha 8 janelas diárias (`recordCount` 87·63·62·128·95·62·36·49, batendo com `Events` por dia UTC), com bytes conferidos no bucket (GET+gunzip: 87 linhas / 9363 B) e `expiresAt` em 90 d (tier FREE). Os DOIS portões do invariante no mesmo sweep do worker real: fonte sem arquivo **4 → 4** com alerta nominal; fonte coberta **10 → 0**, cortada pelo watermark e não pelo knob. Replay real restaurou **0 → 5** com os `eventId` originais. Dois defeitos Alta achados em runtime: `Jobs.payload` chegando **Buffer** do claim nativo (overrides de retenção silenciosamente ignorados em produção — corrigido no ponto único da fila) e fonte sem `Events` voltando a ser excluível com arquivo vivo (2 arestas novas no mapa de DELETE). Resíduo: `DT-CTX-ARCHIVE-TENANT-BUCKET-01` (modo avançado sem bucket de cliente real — falha fechada).

### 4.8 F7 — `PLAN_CTX_UI_WORKZONE` (shell: FE + freestyle + Work Zone)

**Objetivo:** apps no launchpad do cliente via content provider, com fallback standalone. **Pré-condições:** F5+F6 (contratos estáveis); ADR-0013 Aceito; HTML5 App Repo + Work Zone de teste.

1. Instanciar o repo `mav-context-engine-shell` (apps FE + freestyle, approuter — ADR-0002).
2. Apps **Fiori Elements** (OData V4 + annotations): `ctx_rules` (lista/objeto com histórico de versões, simulação e reversão), `ctx_runs` (execuções/entregas/extrações), gestão de fontes (PLAN §9).
3. Apps **freestyle**: wizard de onboarding (fonte → destinatários → cadência → content pack) disparando a **primeira varredura imediata** + resumo de amostra (P7); esqueleto do painel do copiloto (preenchido em IA-F1).
4. Manifests com `semanticObject`/inbounds desde o esqueleto; deploy no HTML5 Application Repository (ato de deploy: **operador**).
5. Conteúdo CDM do **content provider** (autoria: agente) e federação numa subaccount de teste com Work Zone (cockpit/credencial: **operador**); navegação por intenção nos dois sentidos.
6. Approuter standalone como fallback (cliente sem Work Zone; MSSP/SOC via XSUAA default — P14), mesma aplicação sem fork.
7. Matriz papel→operações (`Viewer`/`Admin`/`TenantAdmin` + escopos de IA) mapeada por grupos IAS; **UI nunca é barreira** — validação sempre no backend (L10).

**Critério de saída:** TC-CTX-21; checklist `grep "semanticObject"` ≥ 1 por app; conteúdo CDM presente; objetivo §1.3.4 do PLAN observado. **Referência no sentinel:** os apps do `sentinel-shell` como referência funcional de UX (e contraexemplo: freestyle fora do launchpad, filtros custom — L9/L10).

### 4.9 F8 — `PLAN_CTX_GTM_STORE` (GTM + certificação + Store)

**Objetivo:** produto vendável: tiers ativos, metering completo, APIs publicadas, certificação e listagem. **Pré-condições:** F7; termos PartnerEdge (premissa externa — R7).

1. Ativar tiers/trial: limites do FREE aplicados por `TenantSettings`, upgrade self-service sem reprovisionar.
2. Metering nos três contadores: plataforma, IA e `AUDIT_TRAIL` (repasse do ALS — P15).
3. Publicar as APIs no **SAP Business Accelerator Hub** (publicação: **operador**). O OpenAPI com granularidade de skill nasce em **IA-F1**, que é **pré-condição deste passo** (não da F8 inteira): se o trilho IA ainda não chegou lá, publicam-se primeiro as APIs de plataforma e o OpenAPI de IA em ato posterior.
4. Certificação pelo framework novo do ICC (use-case *"SAP BTP-based, using SAP Business AI, clean core"* — §12.1) e listagem na SAP Store (track Build) — **atos externos do operador**, conduzidos como handoff **após o gate final** (§7.6).
5. Montar tenant demo (subscrição/cockpit: **operador**) e material de onboarding do cliente (autoria: agente; requisitos de Work Zone/Event Mesh do lado dele — R5).

**Critério de saída:** TC-CTX-19; itens de distribuição do §12.1 **preparados** (a conclusão de certificação/listagem é pós-gate — §7.6). **Referência no sentinel:** nenhuma.

> **✅ F8a EXECUTADA E VALIDADA EM RUNTIME — 2026-08-19** — par em [`work/done/PLAN_CTX_GTM_STORE.md`](work/done/PLAN_CTX_GTM_STORE.md) / [`PROMPT_CTX_GTM_STORE.md`](work/done/PROMPT_CTX_GTM_STORE.md). O charter desta seção é ANTERIOR à [ADR-0021](architecture/adr/ADR-0021-unidade-comercial-credito-unico.md) (crédito como moeda única); a F8 foi recortada em **F8a** (fundação medida — esta entrega), **F8b** (`PLAN_CTX_CREDITO_CONSUMO`, a camada de crédito) e **F8c** (Hub/ICC/Store/demo — atos do operador, pós-gate). No DEV: cota do FREE recusando a 2ª fonte (`tier_limit_exceeded`), piso por tier valendo (30 min recusado com piso 60 — fechou a `DT-CTX-TIER-FLOOR-01`), upgrade `FREE→STANDARD` por UPDATE de coluna sem reprovisionar, e as **5 métricas** de `ConsumptionCounters` com valor real — inclusive `auditRecords` por emissão real ao ALS, depois de corrigido o defeito da outbox (gravação pós-flush; o desenho original nunca contaria). Itens 3–5 do charter permanecem pós-gate (§7.6).

> **✅ F8b EXECUTADA E VALIDADA EM RUNTIME — 2026-08-19** — par em [`work/done/PLAN_CTX_CREDITO_CONSUMO.md`](work/done/PLAN_CTX_CREDITO_CONSUMO.md) / [`PROMPT_CTX_CREDITO_CONSUMO.md`](work/done/PROMPT_CTX_CREDITO_CONSUMO.md). A camada de crédito da [ADR-0021](architecture/adr/ADR-0021-unidade-comercial-credito-unico.md) operando no DEV: `CreditGrants` no provider (saldo sempre derivado, FIFO por expiração), pesos v1 versionados (`1.0.0`), `getCreditStatement` com decomposição plataforma × IA (`balance 497` conferido à mão), teto do cliente (`CREDIT_MONTHLY_CAP`) e degradação real — o worker de produção aplicou o fator 4 sozinho (SCAN de cadência 120 reagendado +480 min na janela esgotada) e **nada parou**: fonte `enabled`, push aceito, digest intacto (TC-CRD-9 proibitivo). Restam da F8: **F8c** (Hub/ICC/Store/demo — atos do operador, pós-gate §7.6) e o pós-pago/reporte à Store (P9 aberta).

## 5. Trilho de IA (IA-F0..IA-F8)

Fiel ao PLAN §11.6 — cada fase é um par PLAN/PROMPT próprio, no mesmo ciclo do §1. A coluna "Destravada por" é a frente/fase de que a entrega depende.

O trilho tem duas metades, e a fronteira entre elas é a premissa **P17** do PLAN ([ADR-0037](architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md)): **IA-F0..IA-F6 constroem o motor** — a inteligência embarcada, que roda contínua e autônoma; **IA-F7..IA-F8 constroem os canais** que alcançam esse motor de fora (A2A/BYOA e catálogo de agentes da SAP, Joule, MCP). Canal é adaptador de superfície sobre serviços que já existem: nenhuma capacidade de negócio nasce numa fase de canal, e nenhuma feature entregue nas fases de motor pode exigir que o assinante licencie Joule ou AI units.

| Fase | Entrega | Destravada por |
|---|---|---|
| IA-F0 | AI Core (MAV, Extended), RG por tenant nos hooks, destination, `AiConsumptionCounters`, chamada ponta a ponta via Orchestration — **EXECUTADA em 2026-09-02** (cadeia real no DEV: `ai.ping` → 18 tokens → linha rica+espelho por SQL → extrato OData a 0.02 créditos; RG `ctx-<tenant>` real; par em [done/](work/done/PLAN_CTX_IA_FUNDACAO.md)) | F1 |
| IA-F1 | `AiAssistService` + Context Builder + Redactor + Trace Store + explicação de achado no copiloto; OpenAPI com granularidade de skill — **EXECUTADA em 2026-09-03** (cadeia real no DEV: explicação em pt e en do mesmo achado, cache com 0 ms e 0 token, trace completo por SQL, extrato a 1,77 créditos; app dedicado `ctx-copilot` com régua de performance; par em [done/](work/done/PLAN_CTX_IA_COPILOTO.md)) | F5 + F7 + **IA-F0** |
| IA-F1a | Conteúdo do produto no Work Zone validado para navegação do Joule | F7 |
| IA-F1b | Cadeia IAS OIDC + IPS validada/documentada (P14) | F1 |
| IA-F1c | **Copiloto conversacional**: conversas persistidas com escopo declarado (sistema/conector/matriz), planner de análise (pergunta → `AnalysisSpec` validado por allowlist → consultas determinísticas), resposta estruturada com âncoras conferidas, idempotência por `clientTurnId` e auditoria por conversa — **EXECUTADA em 2026-09-03** ([done/PLAN_CTX_IA_CONVERSA](work/done/PLAN_CTX_IA_CONVERSA.md)). Os três eixos são do **contrato**, e continuam: duas ondas de tela depois ([done/PLAN_CTX_COPILOT_REFINO](work/done/PLAN_CTX_COPILOT_REFINO.md) e [done/PLAN_CTX_COPILOT_ESCOPO_E_NAVEGACAO](work/done/PLAN_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md), 2026-09-07), a UI passou a **declarar** só sistema e conector, e o servidor segue **honrando** a matriz das conversas que já a gravaram ([ADR-0038](architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) r.1/r.6) — sem uma linha de código de backend alterada | IA-F1 |
| IA-F2 | Sumarização, narrativa de evidência, grounding da biblioteca regulatória, ficha técnica de IA; **relatório formatado (xlsx/csv) gerado por agente** entregue pelos trilhos de evidência (Object Store + URL assinada + trilha — F6/F8a), classe aditiva *(Revisão 11 do master)* | IA-F1 |
| IA-F3 | Consulta NL validada + **motor de simulação** contra janela histórica | IA-F1; F5/F6 (dados) |
| IA-F4 | **Change Gate completo** + `AiRuleChangeLog` (trigger) + baseline protegida + escopos + feed ALS | IA-F3 |
| IA-F5 | Autoria de regra, roteamento, supressão com prazo, higiene de catálogo via `RuleOpsService`; **"operar jobs" nomeia arquivamento/replay (F6b)** — classes do §11.4 do master *(Revisão 11)* | IA-F4 |
| IA-F6 | Ativação/desativação/supressão por agente (`AI.Activate`; baseline fora do alcance) | IA-F5 |
| IA-F7 | **Endpoint A2A/BYOA do produto** (síncrono ~60 s + callback assíncrono, multi-turno) + **registro no catálogo de agentes da SAP**; skills + agente no **Joule Studio**, empacotamento e guia de onboarding | IA-F2; IA-F1a + IA-F1b |
| IA-F8 | **Servidor MCP** com o recorte conservador do PLAN §11.5 | IA-F5 |

**Ordem inegociável** (PLAN §10): **simulação (IA-F3) antes da governança (IA-F4); governança antes de qualquer escrita agêntica (IA-F5+)**; **canais por último** — motor antes de canal (P17/ADR-0037), com o Joule dependendo também de produto estável e da GA da geração nova do Joule Studio. TC-CTX-24 (Change Gate proibitivo) fecha em IA-F4/IA-F6 — e vale igualmente para as origens de canal abertas na IA-F7/IA-F8, que não podem ter caminho de escrita próprio.

A IA-F1 depende da IA-F0 porque a chamada via Orchestration exige destination, resource group por tenant e a cadeia ponta a ponta que só nascem lá — aresta presente nesta tabela, no mermaid do §6 e no §11.6 do PLAN master.

## 6. Mapa de paralelismo

```mermaid
flowchart LR
    F0 --> F1 --> F2 --> F3
    F3 --> F4 --> F5
    F4 --> F4b["F4b (gatilho: event enablement + Event Mesh)"]
    F5 --> F4c["F4c (sem gatilho externo)"]
    F3 --> F6
    F5 --> F6
    F5 --> F7
    F5 --> F5b["F5b (canais avançados)"]
    F6 --> F6b["F6b (arquivo/retenção)"]
    F6 --> F7 --> F8
    F1 -.-> IAF0["IA-F0"] & IAF1b["IA-F1b"]
    F5 -.-> IAF1["IA-F1"]
    IAF0 --> IAF1
    F7 -.-> IAF1 & IAF1a["IA-F1a"]
    IAF1 --> IAF2["IA-F2"] & IAF3["IA-F3"]
    F6 -.-> IAF3
    IAF3 --> IAF4["IA-F4"] --> IAF5["IA-F5"] --> IAF6["IA-F6"]
    IAF2 --> IAF7["IA-F7"]
    IAF1a --> IAF7
    IAF1b --> IAF7
    IAF5 --> IAF8["IA-F8"]
    F8 --> GATE["Gate final"]
    IAF6 -.-> GATE
    IAF7 -.-> GATE
    IAF8 -.-> GATE
```

Leituras práticas: **F4–F6 são regiões disjuntas sobre F3** (PLAN §8) — F4 e F6 podem correr em paralelo assim que F3 estabiliza (F6 depende de F3 pela fila; a cadeia B completa espera F5); a **F4b não bloqueia ninguém** — é aditiva sobre a F4 e dispara pelo gatilho da §4.5b (event enablement no S/4 + Event Mesh; sem Cloud Connector — ADR-0029), podendo correr em paralelo a F5–F7; a **F4c** (§4.5c, reescopada: registry de leitores + watchdog de silêncio) é aditiva sobre F4+F5, sem gatilho externo, e fora do caminho crítico — o registry de leitores dela **beneficia** a F4b, mas nenhuma bloqueia a outra; a **F6b** roda após a F6 em paralelo a F7 (não bloqueia o gate; `PLAN_CTX_IA_SUGESTOES` depende dela); **IA-F0 e IA-F1b podem começar logo após F1**, em paralelo a F2–F6; IA-F2/IA-F3 podem correr em paralelo entre si; o trilho agêntico (IA-F4→IA-F6) é estritamente sequencial. Frentes paralelas que tocam o mesmo repo exigem a revisão adversarial pós-onda (§1).

## 7. Gate final e handoff

A linha "Final" do PLAN §8: uma rodada de validação completa antes de considerar o portfólio entregue.

1. **Checklist master completo** (PLAN §7): todos os greps verificados no estado final dos dois repos — incluindo `grep -rn "sentinel/"` → 0, fila única, append-only com guarda E call site, ADRs Aceitos.
2. **Suítes + lints nos dois repos** (`/verify-docs` em `mav-context-engine` e `mav-context-engine-shell`) comparados ao **baseline registrado na F0** — regressão é bloqueio.
3. **Objetivo verificável do PLAN §1.3** reproduzido numa subaccount de teste: os 6 pontos (provisionamento sem ação do provider, valor em ≤ 5 min, isolamento provado, launchpad, evidência dual, trilha no ALS) observados com output real.
4. **TC-CTX-11**: a suíte L1–L10 presente, 1 caso por lição, com referência cruzada ao PLAN §1.4.
5. **DTs**: nenhuma `DT-VALIDATION-RUNTIME-PENDING` ativa; registries sincronizados; pares F0–F8 e IA-F\* concluídos em `docs/work/done/` com notas de fecho.
6. **Handoff pós-gate — a fronteira é PRONTIDÃO × EXECUÇÃO** *(esclarecido em 2026-09-02: este item e a linha F8c do PLAN §8 divergiam sobre onde ficavam Hub, tenant demo e onboarding)*. O gate valida o **produto técnico pronto** para os atos externos: tiers e metering funcionando, APIs **documentadas e publicáveis**, tenant demo **provisionável**, material de onboarding **redigido** (passos 1–3 e 5 do §4.9). **Executar** esses atos no mundo — publicar no Hub, provisionar o demo, certificar no ICC, listar na SAP Store, e os demais atos comerciais/git — é a **F8c**, do operador, fora deste roteiro por definição. Regra de bolso: o que um agente pode produzir e verificar é pré-gate; o que exige portal da SAP, contrato ou credencial de conta é F8c.

---

*Roteiro criado em 2026-08-06, derivado do [work/PLAN_CTX_MASTER.md](work/PLAN_CTX_MASTER.md) aprovado. Este documento sequencia; a norma é o PLAN e os guias do `mav-cap-template`. Próximo passo operacional: derivar `PLAN_CTX_FUNDACAO` (F0) com `/new-plan` — pelo bootstrap do §1, rodando a skill no próprio `mav-cap-template` (ou copiando o template de PLAN manualmente).*
