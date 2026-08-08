# Roteiro de Implementação — MAV Context Engine

Roteiro operacional do portfólio F0–F8 e do trilho IA-F\*: o ciclo por frente, papéis, pré-requisitos, passos concretos e o gate final de validação.

Este documento é o **roteiro operacional** derivado do PLAN master aprovado ([work/PLAN_CTX_MASTER.md](work/PLAN_CTX_MASTER.md), Status: Planejado, 2026-08-05). Ele **sequencia** o trabalho — não é norma: a norma é o próprio PLAN e os guias de processo do `mav-cap-template` (`docs/process/PLAN_GUIDE.md`, `docs/process/PROMPT_GUIDE.md`, `docs/process/DT_GUIDE.md`), que chegam ao repo com a instanciação do template na F0. Dois repositórios de origem têm papéis distintos e fixos: o **`mav-cap-template` é a base** (estrutura, metodologia, CI, skills — o produto nasce dele); o **`sentinel` é referência de sistema construído** (somente leitura — lições L1–L10 do PLAN §1.4 viram requisitos testáveis; nenhum código é copiado, e `grep -rn "sentinel/"` → 0 é item de checklist).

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
| **Faz** | Aprova PLANs (Status → Planejado); todas as operações git/PR; entitlements e configuração BTP (subaccounts, trust IAS, Cloud Connector); decisões comerciais (tiers, PartnerEdge, região); validação de runtime final quando o ambiente exige credencial/deploy | Autoria de PLAN/PROMPT (via skills); execução das etapas; testes e suítes; documentação (ADRs, API, pitfalls, runbooks); sincronização de DTs e arquivamento |
| **Nunca faz** | Executar etapas no lugar do ciclo (toda mudança não-trivial passa por PLAN/PROMPT) | Operações git; aprovar o próprio PLAN; reabrir premissas P1–P16 do master; declarar fechado sem as 3 portas |

## 3. Pré-requisitos de ambiente (antes da F0 — responsabilidade do operador)

Entitlements na **subaccount provider** (extraídos do PLAN — P2, P8, P14, P15, R5, §11.3, objetivo §1.3):

| Entitlement / recurso | Bloqueia |
|---|---|
| SAP HANA Cloud (região com ALS premium — decisão do operador, P15) | F1 em diante (F0 só verifica) |
| SaaS Registry + XSUAA | F1 |
| IAS + IPS com trust na subaccount (validado pelo operador — P14) | F1; formalização em IA-F1b |
| SAP Audit Log Service **plano premium** | F2 (plugin `@cap-js/audit-logging`) |
| SAP Event Mesh | F4 (porta push; o pull funciona sem ela — R5) |
| Mail Destination central do provider (canal de e-mail default) | F5 (a cadeia de observação A exige entrega real de e-mail) |
| Cloud Connector acessível para `S4_PRIVATE` (fase de teste) | F4 |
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
| SAP Event Mesh — `enterprise-messaging` | **`default`** | instância | A **infraestrutura** de mensageria: a instância/message client que o produto usa na porta push (tópicos, credenciais que a fonte usa para publicar) | F4 |
| SAP Event Mesh — `enterprise-messaging-hub` | **`standard`** | assinatura (app) | A **UI de gestão** do mesh (filas, tópicos, monitor). `default` × `standard` **não são alternativas**: `default` é a infra, `standard` é o cockpit — a F4 precisa dos **dois** | F4 |

**Planos do tile `hana-cloud` que NÃO devem ser ativados** (custo/escopo fora do produto): `relational-data-lake-td`/`relational-data-lake-free` (data lake — não usamos), `hana-cloud-connection-td`/`-free` (conexão entre serviços HANA — não usamos), `hana-data-access-agent`, `admin-api-access`, **`hana-multitenancy`/`hana-multitenancy-admin`** (atenção ao nome: é a multitenancy de *tenant databases do próprio HANA Cloud* — a nossa tenancy é por **HDI container via Service Manager**, ADR-0014; ativar isso não ajuda em nada), `hana-cloud-option` (governança de conta consumption-based; só ative se o cockpit **exigir** ao criar a instância — não tem custo próprio). *(O plano `dev` do `enterprise-messaging`, quando ofertado, é limitado e sem UI — não serve nem para o DEV, porque a F4 valida credenciais e tópicos reais.)*

**Quem cria o quê — MTA (managed) × operador (manual):** o `cf deploy` cria e atualiza sozinho tudo que for `managed-service`/`com.sap.xs.hdi-container` no `mta.yaml`; o que vive **fora** do MTA é ato manual do operador, uma única vez:

| Criado AUTOMATICAMENTE pelo deploy (managed no mta.yaml) | Criado MANUALMENTE pelo operador (fora do MTA) |
|---|---|
| `mav-context-engine-hdi` — container HDI do provider (`hana`/`hdi-shared`); **pré-condição: instância HANA mapeada ao org/space** | **Instância SAP HANA Cloud** (`hana-free` em DEV) — via HANA Cloud Central (app `tools`) + **mapeamento ao org/space CF** (Instance Mapping) |
| XSUAA (`xsuaa`/`application`, `xs-security.json` versionado) — F1 descomenta | **Trust IAS** na subaccount (OIDC, Establish Trust) — já feito; atribuição de role collections a usuários/grupos IAS pós-primeiro-deploy |
| SaaS Registry (`saas-registry`/`application`, callbacks versionados no mta) — F1 | **Subaccount consumer de teste** (mesmo global account) — para o teste real de subscribe |
| Service Manager (`service-manager`/`container`) para o sidecar mtxs — F1 | **Assinaturas de aplicação** no cockpit: `tools` (HANA Central, já feita); `enterprise-messaging-hub`/`standard` (F4); Work Zone de teste (F7) |
| Destination service (`destination`/`lite`) — F4/F5 | **Conteúdo de destinations** (Mail Destination central, destinations de fonte) — entradas criadas na UI do serviço (F4/F5); **Cloud Connector** (F4, lado da fonte S4) |
| Event Mesh (`enterprise-messaging`/`default`, config de namespace no mta) — F4 | **Instância AI Core Extended** (IA-F0) e **Object Store** (F6) — decisão managed×manual registrada no PLAN de cada frente |

Toolchain local: Node.js 20+, `@sap/cds-dk` com suporte a `hana`/`mtxs`, `mbt`, `cf` CLI. A F0 **verifica e documenta** cada item acima (linha do checklist da própria F0); item ausente vira bloqueio declarado da frente correspondente, não da F0 inteira.

## 4. Passo a passo por frente (F0–F8)

Cada subseção é fiel à tabela do PLAN §8. Os passos abaixo são o esqueleto do PLAN de cada frente — o detalhe fino (snippets, contratos, cadeias de observação) é **definido no PLAN da frente**.

### 4.1 F0 — `PLAN_CTX_FUNDACAO` (fundação)

**Objetivo:** repositório instanciado do template, adaptado a HANA/mtxs, com ADRs, pitfalls e CI operantes. **Pré-condições:** nenhuma (primeira frente); entitlements do §3 verificáveis.

1. Instanciar o `mav-cap-template` no repo `mav-context-engine` em **dois atos** — o `scripts/init-project.js` **não copia entre repos** (só renomeia placeholders in place na raiz onde roda): primeiro **copiar a árvore do template com lista de exclusão dos 4 docs que já existem** — [business/POSICIONAMENTO_MERCADO.md](business/POSICIONAMENTO_MERCADO.md), [architecture/OVERVIEW.md](architecture/OVERVIEW.md) (colide no mesmo caminho relativo com o do template; o do produto prevalece), [work/PLAN_CTX_MASTER.md](work/PLAN_CTX_MASTER.md) e este roteiro —, depois rodar `init-project.js` **já dentro do repo do produto**. O mecanismo exato (exclusão na cópia × backup/restauração) é fixado no PLAN da F0.
2. Adaptar o template (que nasce PostgreSQL — ADR-0003) a **HANA + mtxs**: `package.json` (adicionar `@sap/cds-mtxs`, remover driver PostgreSQL), `cds requires` com perfil `hana`, `mta.yaml`, remoção dos scripts/artefatos PG.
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

1. Modelar o **núcleo do motor** no container do tenant (`db/schema.cds`): `Sources` (ponteiro para BTP Destination — ADR-0019), `Rules`, `RuleSources`, `RuleVersions`, `ContentPacks`, `Events` — **sem OrgUnits, sem matrizes, PKs naturais** (P9). *(Emenda de minimalismo, operador 2026-08-07: as demais entidades do PLAN §2.2 nascem nas frentes donas — nada de schema-only especulativo.)*
2. Anotar `@PersonalData` e ativar `@cap-js/audit-logging` (P15). O trigger HDI append-only de `AiRuleChangeLog` **não nasce aqui**: a entidade nasce na F2 (passo 1), mas o trigger e o TC-CTX-24(c) são entrega da **IA-F4**, conforme PLAN §11.6.
3. Implementar o avaliador de regras: compilação da regra simples, avaliação **sempre sobre `RuleVersions` publicadas**, snapshot em `Findings.evaluatedAttributes`.
4. Implementar `UpsertSimpleRule` + dry-run/simulação contra janela histórica; reversão em 1 passo (republicar versão anterior).
5. Implementar guards de cadência/janela nas `Sources` (piso 15/teto 1440/overlap ≤ intervalo — P3) com erro 400 tipado i18n.
6. Estruturar `ContentPacks` + o 1º pack (flag de baseline protegida herdada do pack).
7. Doc de API + coleção de requests das actions expostas — mesma janela.

**Critério de saída:** TC-CTX-3, 12; checklist `grep -rniE "orgunit|matrix|RuleMatrices"` → 0; `grep "entity .*Jobs" db/schema.cds` → 1. **Referência no sentinel:** o modelo de regras/matrizes como **contraexemplo** (o que P9 elimina) e a UX de regra simples como referência funcional.

### 4.4 F3 — `PLAN_CTX_JOB_ORCHESTRATION` (fila única)

**Objetivo:** uma lib de fila e um worker, mecânica escrita uma vez para os 4 kinds. **Pré-condições:** F2 executada; ADR-0016 Aceito. *(Emenda de minimalismo: a entidade `Jobs` nasce AQUI, junto com sua mecânica — colunas fechadas pelo PLAN master §2.2/§3.2.)*

1. Implementar `srv/lib/job-queue`: claim atômico com lock, lease com fencing por dono, teto de runtime **na linha do job**, reaper, backoff com kill-switch, devolução no SIGTERM (L4).
2. Restringir SQL nativo a **pontos únicos documentados**, cada um com teste de contrato (L5 — casing/retorno de DML). *(Emenda, operador 2026-08-07: são **dois** — a lib de fila e o leitor da plataforma; o modelo do provider não está no CSN do `srv`, então CQL é impossível ali. Ver [PLAN_CTX_JOB_ORCHESTRATION §P3](work/done/PLAN_CTX_JOB_ORCHESTRATION.md).)*
3. Implementar o módulo worker único consumindo a lib — a **mecânica serve aos 4 kinds**; **política por kind nos services** (P10). *(Emenda, operador 2026-08-07: o **registry de executores nasce vazio**; cada executor chega com a frente dona — SCAN/INGEST na F4, DIGEST na F5, EXPORT na F6. Job de kind sem executor falha limpo com `no_executor_for_kind`, o que também é o que prova a mecânica em runtime real antes do primeiro executor.)*
4. ~~Implementar `scheduleNext` (fecho de SCAN) e `recovery` (10 min)~~ → **movido para a F4** *(emenda aprovada pelo operador em 2026-08-07)*: ambos são **política do kind SCAN**, não mecânica de fila (o próprio ADR-0016 §4 fixa que política vive no service que enfileira), e `scheduleNext` depende de `Sources.scanWatermarkTo`, que só existe comentado como `PENDENTE-CONSUMIDOR(F4)`. Implementá-los na F3 exigiria materializar campo de outra frente e escrever política dentro da fila. Justificativa completa em [PLAN_CTX_JOB_ORCHESTRATION §0.1](work/done/PLAN_CTX_JOB_ORCHESTRATION.md).
5. **Validar a tabela de corrida em runtime** (números observados, não prosa — `PLAN_GUIDE.md §3.9`).
6. Testes de fencing/reaper com prova por mutação (guarda E call site).

**Critério de saída:** **TC-CTX-13** (claim exclusivo, fencing, reaper); checklist "lib de fila com guarda E call site". *(Emenda, operador 2026-08-07: **TC-CTX-10** — recovery de cadeia em ≤ 10 min — sai daqui e passa à F4 junto com `recovery`; a F3 não tem cadeia de SCAN para recuperar.)* **Referência no sentinel:** as filas irmãs (notifier/stream/extração) como **catálogo dos defeitos de L4** — lease sem fencing, teto fora da linha do job; ler para não repetir, nunca portar.

### 4.5 F4 — `PLAN_CTX_INGESTAO` (pull + push + Normalize)

**Objetivo:** duas portas de ingestão convergindo no mesmo pipeline Normalize. **Pré-condições:** F3; ADR-0017 Aceito; Event Mesh e Cloud Connector disponíveis.

1. Implementar o conector pull `AUDITLOG` (BTP) com paginação e janela por parâmetros (P3).
2. Implementar o conector pull `S4_PRIVATE` via Connectivity/Cloud Connector.
3. Implementar **orçamento de páginas por fonte** (token bucket compartilhado varredura×extração — L7).
4. Implementar a porta push: handler Event Mesh, validação de origem/assinatura de CloudEvents, enfileiramento `INGEST`.
5. Implementar Normalize: modelo comum + enriquecimento (quem/o quê/onde/quando), idempotência pela UNIQUE de `Events` (dedupe pull×push).
6. Impor **somente leitura no nível da conexão** (P12): recusa de credencial com escopo de escrita no onboarding de fonte.
7. Doc de API/conectores + coleção de requests — mesma janela.
8. **Recebido da F3** *(emenda aprovada pelo operador em 2026-08-07)*: **registrar o executor `SCAN`** (e `INGEST`) no registry do worker — que a F3 deixou vazio por desenho; **descomentar `Sources.scanWatermarkTo`/`scanLookbackMinutes`/`apiBudget*` e `Jobs.windowFrom/To`** (blocos `PENDENTE-CONSUMIDOR(F4)`), pois esta frente traz o call site; implementar **`scheduleNext`** (fecho de SCAN agenda o próximo em `max(now, watermark)+intervalo`) e **`recovery`** (10 min: fonte `enabled` sem job `QUEUED/RUNNING` do kind → insere), ambos **no service que enfileira**, nunca dentro da lib de fila (ADR-0016 §4), conforme a tabela de corrida do [PLAN master §3.2](work/PLAN_CTX_MASTER.md) e da [F3 §3.2](work/done/PLAN_CTX_JOB_ORCHESTRATION.md).

**Critério de saída:** TC-CTX-17, 18, 23 (proibitivo) **+ TC-CTX-10** (recovery insere job faltante em ≤ 10 min — recebido da F3 na mesma emenda). **Referência no sentinel:** o leitor do Audit Log do BTP como referência funcional de paginação/janela e origem da lição L7.

### 4.6 F5 — `PLAN_CTX_CLASSIFY_NOTIFY` (varredura → notificação)

**Objetivo:** ciclo completo varredura → classificação → resumo entregue com prova real. **Pré-condições:** F4; ADR-0006 Aceito; canal de e-mail do provider configurado.

1. Implementar o job `SCAN`: janela por watermark deslizante (`watermark − overlap → now`, lookback inicial, clamp por retenção — P3), leitura sob orçamento, fecho grava watermark e agenda o próximo.
2. Classificação contra `RuleVersions` publicadas → `Findings`; cooldown **na origem** (`CooldownStates`).
3. Fila de `Notifications` sobre a lib única; digest por lote na cadência do tenant.
4. Contrato **anti-falso-SENT** (L1): `SENT` só com identificador real de entrega; aceito-sem-id vira estado próprio tipado.
5. Canais: Mail Destination central do provider (default), ANS e destination própria do tenant (avançados), sem vazamento entre tenants; destinos **tipados** (L9); digest leva link, nunca anexo.
6. Executar a **cadeia de observação A em DEV** (subscribe → SCAN → `Findings`/`Notifications` via SQL → e-mail com id real — PLAN §5). *Corte declarado:* na F5 a cadeia é observada até o elo de e-mail (elos de backend); o elo final da definição do PLAN — "app de runs no Work Zone" — só existe a partir de F7 e é fechado no gate final (§7.3, que cobre o launchpad).

**Critério de saída:** TC-CTX-5, 6, 7, 22; cadeia A observada. **Referência no sentinel:** o caso real do falso `SENT` do publisher SMTP (origem da L1) — ler o sintoma e o fix conceitual, nunca o código.

### 4.7 F6 — `PLAN_CTX_EVIDENCIA` (extração dual + Object Store)

**Objetivo:** extração sob demanda com artefato dual, histórico real e download auditado. **Pré-condições:** F3 (fila) ∥ F5; ADRs 0008/0009 Aceitos; Object Store disponível.

1. Implementar a action de extração: validação de janela/quota contra `ConsumptionCounters` persistido; unicidade de exportação ativa por fonte como **validação 409 no service** (política fora da fila — P10).
2. Job `EXPORT`: artefato dual em streaming (planilha + NDJSON bruto) sob prefixo do tenant.
3. **Registry-first** (L2): objeto catalogado em `ObjectRegistry` antes do primeiro byte; falha de registro aborta; sweep de reconciliação por prefixo.
4. Histórico: 1 linha em `Extractions` por execução, chaves próprias, zero sobrescrita (P10).
5. URL assinada só a partir do registro, com posse verificada e trilha em `ObjectAccessLog`; retenção por tier (evidência × corpus) com `expiresAt` obrigatório; janitor + expurgo como únicos apagadores (L6, R9).
6. Executar a **cadeia de observação B em DEV** (pedido → `Jobs EXPORT` → registry-first → `Extractions COMPLETED` → download auditado — PLAN §5).

**Critério de saída:** TC-CTX-14, 15, 16 (proibitivo, no CI), 20; cadeia B observada. **Referência no sentinel:** o pipeline de extração/bucket (origem das lições L2 e L6) — o que deu errado com upload-antes-do-registro.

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

## 5. Trilho de IA (IA-F0..IA-F8)

Fiel ao PLAN §11.6 (com uma aresta adicional — nota ao fim da seção) — cada fase é um par PLAN/PROMPT próprio, no mesmo ciclo do §1. A coluna "Destravada por" é a frente/fase de que a entrega depende:

| Fase | Entrega | Destravada por |
|---|---|---|
| IA-F0 | AI Core (MAV, Extended), RG por tenant nos hooks, destination, `AiConsumptionCounters`, chamada ponta a ponta via Orchestration | F1 |
| IA-F1 | `AiAssistService` + Context Builder + Redactor + Trace Store + explicação de achado no copiloto embutido; OpenAPI com granularidade de skill | F5 + F7 + **IA-F0** |
| IA-F1a | Conteúdo do produto no Work Zone validado para navegação do Joule | F7 |
| IA-F1b | Cadeia IAS OIDC + IPS validada/documentada (P14) | F1 |
| IA-F2 | Sumarização, narrativa de evidência, grounding da biblioteca regulatória, ficha técnica de IA | IA-F1 |
| IA-F3 | Consulta NL validada + **motor de simulação** contra janela histórica | IA-F1; F5/F6 (dados) |
| IA-F4 | **Change Gate completo** + `AiRuleChangeLog` (trigger) + baseline protegida + escopos + feed ALS | IA-F3 |
| IA-F5 | Autoria de regra, roteamento, supressão com prazo, higiene de catálogo via `RuleOpsService` | IA-F4 |
| IA-F6 | Ativação/desativação/supressão por agente (`AI.Activate`; baseline fora do alcance) | IA-F5 |
| IA-F7 | Skills + agente no **Joule Studio**, empacotamento e guia de onboarding | IA-F2; IA-F1a + IA-F1b |
| IA-F8 | **Servidor MCP** com o recorte conservador do PLAN §11.5 | IA-F5 |

**Ordem inegociável** (PLAN §10): **simulação (IA-F3) antes da governança (IA-F4); governança antes de qualquer escrita agêntica (IA-F5+)**; Joule por último. TC-CTX-24 (Change Gate proibitivo) fecha em IA-F4/IA-F6.

*Correção proposta ao PLAN master:* o §11.6 do PLAN não lista IA-F0 como dependência da IA-F1, mas a chamada via Orchestration da IA-F1 exige destination, resource group por tenant e a chamada ponta a ponta que só nascem em IA-F0 — a tabela acima (e o mermaid do §6) já incorporam essa aresta; espelhar no master na próxima revisão.

## 6. Mapa de paralelismo

```mermaid
flowchart LR
    F0 --> F1 --> F2 --> F3
    F3 --> F4 --> F5
    F3 --> F6
    F5 --> F6
    F5 --> F7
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

Leituras práticas: **F4–F6 são regiões disjuntas sobre F3** (PLAN §8) — F4 e F6 podem correr em paralelo assim que F3 estabiliza (F6 depende de F3 pela fila; a cadeia B completa espera F5); **IA-F0 e IA-F1b podem começar logo após F1**, em paralelo a F2–F6; IA-F2/IA-F3 podem correr em paralelo entre si; o trilho agêntico (IA-F4→IA-F6) é estritamente sequencial. Frentes paralelas que tocam o mesmo repo exigem a revisão adversarial pós-onda (§1).

## 7. Gate final e handoff

A linha "Final" do PLAN §8: uma rodada de validação completa antes de considerar o portfólio entregue.

1. **Checklist master completo** (PLAN §7): todos os greps verificados no estado final dos dois repos — incluindo `grep -rn "sentinel/"` → 0, fila única, append-only com guarda E call site, ADRs Aceitos.
2. **Suítes + lints nos dois repos** (`/verify-docs` em `mav-context-engine` e `mav-context-engine-shell`) comparados ao **baseline registrado na F0** — regressão é bloqueio.
3. **Objetivo verificável do PLAN §1.3** reproduzido numa subaccount de teste: os 6 pontos (provisionamento sem ação do provider, valor em ≤ 5 min, isolamento provado, launchpad, evidência dual, trilha no ALS) observados com output real.
4. **TC-CTX-11**: a suíte L1–L10 presente, 1 caso por lição, com referência cruzada ao PLAN §1.4.
5. **DTs**: nenhuma `DT-VALIDATION-RUNTIME-PENDING` ativa; registries sincronizados; pares F0–F8 e IA-F\* concluídos em `docs/work/done/` com notas de fecho.
6. **Handoff pós-gate**: o gate valida o **produto técnico** entregue até a F8 (tiers, metering, APIs publicáveis, tenant demo — passos 1–3 e 5 do §4.9); com o gate verde, o operador conduz os **atos externos** — certificação e listagem (passo 4 do §4.9) e os demais atos comerciais/git — fora deste roteiro por definição.

---

*Roteiro criado em 2026-08-06, derivado do [work/PLAN_CTX_MASTER.md](work/PLAN_CTX_MASTER.md) aprovado. Este documento sequencia; a norma é o PLAN e os guias do `mav-cap-template`. Próximo passo operacional: derivar `PLAN_CTX_FUNDACAO` (F0) com `/new-plan` — pelo bootstrap do §1, rodando a skill no próprio `mav-cap-template` (ou copiando o template de PLAN manualmente).*
