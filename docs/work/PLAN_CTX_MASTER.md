# PLAN — MAV Context Engine: produto greenfield SAP-first (master do portfólio)

**Produto:** **MAV Context Engine** — *AI-powered contextualization, classification and analysis for SAP data.* Os cinco pilares (Connect · **Normalize** · Classify · Analyze · **Copilot**) e a arquitetura estão em [`docs/architecture/OVERVIEW.md`](../architecture/OVERVIEW.md); o posicionamento de mercado e a dor resolvida, em [`docs/business/POSICIONAMENTO_MERCADO.md`](../business/POSICIONAMENTO_MERCADO.md); este PLAN é a decisão de engenharia que os realiza.

**TL;DR:** Construir o **MAV Context Engine do zero**, pelo caminho pavimentado da SAP: **SAP HANA Cloud + `cds-mtxs`** (um HDI container por tenant — isolamento absoluto pela via padrão, sem multitenancy artesanal), **modelo de dados limpo** (Regras com versões nativas + **matrizes como unidade de ativação** desde a revisão de 2026-08-08 — ADR-0024; sem OrgUnits, sem colunas vestigiais), **uma única orquestração de jobs** (mecânica de fila separada de regra de negócio), **porta dupla de ingestão** (conectores pull + eventos push via Event Mesh), **UI híbrida** (Fiori Elements + freestyle, publicada no HTML5 Application Repository e exposta como **content provider do SAP Build Work Zone desde o início**), **auditoria pela via oficial** (`@cap-js/audit-logging` + `@PersonalData`), **camada de IA como funcionalidade principal** (§11 — **motor embarcado é o produto**, agência governada que age só dentro do produto, consumo exclusivo via Orchestration do AI Core; Joule/catálogo de agentes/MCP são canal sobre esse motor — P17/ADR-0037) e **crescimento orgânico como requisito de engenharia** (content packs, primeira varredura imediata, tier gratuito, APIs no Business Accelerator Hub). O Sentinel deixa de ser fonte de porte e vira **referência funcional + catálogo de lições pagas** (§1.4). Decisão do operador: *"mesmo sendo caro criar o sistema dessa forma, é inviável reverter depois"*.
**Status:** **Planejado** *(aprovado pelo operador em 2026-08-05 — "está aprovado, o PLAN ficou ótimo"; PROMPTs/PLANs de frente podem ser derivados)*
**Dependências:** ADR-0001 (metodologia) e ADR-0002 (apps UI5 em shell separado) do `mav-cap-template`. **Persistência: ADR-0014 (HANA Cloud + `cds-mtxs`), materializado na F0.** Nenhum PLAN anterior vigente — o baseline de porte (Revisões 0–4, rodapé) foi abandonado nesta revisão.
**Escopo:** Schema (HANA/HDI) | Service (CAP) | Job Orchestration | Object Store | Ingestão (pull + push) | App UI5 (FE + freestyle) | Work Zone | Deploy (MTA/SaaS/mtxs) | Camada de IA (§11) | Docs
**Arquivos afetados:**
- `mav-context-engine/` — repo backend NOVO (CAP + HANA + mtxs), instanciado do `mav-cap-template` com adaptação de banco (F0)
- `mav-context-engine-shell/` — repo frontend NOVO (apps FE + freestyle, approuter, conteúdo Work Zone)
- `sentinel/`, `sentinel-shell/` — **somente leitura, como referência e catálogo de ativos para harvest seletivo (§1.5)** — nunca dependência (lições viram requisitos — §1.4; código aproveitável entra **copiado e adaptado** na nossa árvore, sob as regras da §1.5)

> **Nota de escopo do master:** este PLAN registra as decisões e o portfólio. Cada frente F0–F8 e cada fase IA-F0..IA-F8 (§11.6) vira um par PLAN/PROMPT próprio com o rigor integral do `PLAN_GUIDE.md`; aqui o §4 traz apenas as decisões que travam o desenho.

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Greenfield deliberado** *(Revisão 5, decisão do operador)*: o produto é construído **do zero**, sem porte de código do Sentinel — que permanece como referência funcional e catálogo de lições (§1.4). Racional registrado: as decisões de fundação (banco, tenancy, modelo, UI) são **inviáveis de reverter depois**; melhor nascer na forma com mais chance de aceitação pela SAP e de tração orgânica. *(Emenda Revisão 7, diretriz do operador em 2026-08-08: o greenfield continua valendo para a **arquitetura** — banco, tenancy, modelo, fila, UI —, mas **ativos pontuais já testados e validados** no Sentinel podem entrar por **harvest seletivo**: cópia adaptada para a nossa árvore, sob as regras da §1.5)* | Nenhum import cross-repo (grep de checklist continua 0); toda lição vira requisito testável; o custo maior de construção é aceito e registrado (R1), **reduzido onde a §1.5 aponta harvest** |
| P2 | **SAP HANA Cloud + `@sap/cds-mtxs`: um HDI container por tenant** (→ ADR-0014, que substitui o baseline PostgreSQL + multitenancy artesanal — decisões antigas em `docs/architecture/adr/archived/`). Isolamento absoluto pela via **padrão e suportada** do CAP: sidecar de provisionamento no subscribe, credencial própria por container via Service Manager, `cds upgrade` para migração de frota | Zero multitenancy artesanal (morrem: schema-per-tenant custom, role por tenant, runner de migrations próprio, ledger, spike de `search_path`); o item `cds-mtxs` do checklist de aderência (§12.3) vira ✓; o isolamento é provado por teste (TC-CTX-4) |
| P3 | **Cadência em minutos por fonte** (**piso 10** — *emenda de 2026-08-10, diretriz do operador: o piso baixou de 15 para 10 min para que a detecção de **silêncio de fonte** da frente [F4c](../ROTEIRO_IMPLEMENTACAO.md) caiba em 10 min (F4c reescopada pela Revisão 9/ADR-0029: watchdog de silêncio + registry de leitores, sem o conector SCC); vale para **toda** fonte, e o piso da cadência de DIGEST permanece 15 — os dois deixam de compartilhar constante* —, teto 1440, default 60) com **janela por watermark deslizante** (`watermark − overlap → now`; lookback configurável na primeira execução; clamp por retenção). Idempotência por UNIQUE de evento normalizado | Não existe "1×/dia" em lugar nenhum; promessa comercial redigida como "pelo menos a cada X"; reprocessamento de janela é operação suportada (base do "backfillável" que fundamenta a governança de IA, §11.4) |
| P4 | Stack e metodologia do `mav-cap-template` (CAP Node.js, repos backend/shell separados). A F0 **adapta o template a HANA/mtxs** e registra o ADR-0014 | ADRs novos numeram a partir de 0014; o template continua sendo o golden path de processo (PLAN/PROMPT/DT, CI, lints) |
| P5 | Nome **MAV Context Engine**, tagline *"AI-powered contextualization, classification and analysis for SAP data."*; repos `mav-context-engine` / `mav-context-engine-shell`; namespace CDS `mav.context`; prefixo `CTX` em PLAN/PROMPT/DT/testes; pilares públicos **Connect · Normalize · Classify · Analyze · Copilot** | Nomenclatura verificada por grep no checklist (§7); posicionamento em `docs/business/POSICIONAMENTO_MERCADO.md` |
| P6 | **IA é funcionalidade principal**: a camada de IA (§11) é workstream de primeira classe (fases IA-F0..IA-F8) em paralelo ao portfólio de engenharia. O pipeline de detecção continua **determinístico** — nenhuma chamada LLM no caminho crítico de varredura/classificação/notificação | Consumo exclusivo via Orchestration do AI Core (§11.3); agência só dentro do produto (P12); cada fase IA-F* declara a frente de engenharia de que depende (§11.6) |
| P17 | **Motor de IA embarcado é o produto; canal de agente é distribuição** *(Revisão 10, 2026-08-24 — diretriz do operador após estudo do Joule/AI Core/catálogo de agentes da SAP; → [ADR-0037](../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md))*: a inteligência vive no motor da MAV (AI Core/Orchestration, P6/§11.3) e roda **contínua e autônoma em segundo plano**; Joule, catálogo de agentes da SAP e agentes do cliente são **canal** sobre esse motor (A2A/BYOA e MCP), nunca a sede dele. O padrão SAP para parceiro pro-code (*Bring Your Own Agent* via A2A) **pressupõe** motor próprio — o embarcado é o caminho oficial, não desvio dele | **Paridade**: nenhuma capacidade nasce exclusiva de canal (§11.5); **independência de entitlement**: nenhuma feature pode exigir que o assinante licencie Joule ou AI units — quem não tem, tem o produto inteiro; **sem fork**: canal é adaptador de superfície sobre os mesmos services, com o Change Gate (§11.4) valendo para toda origem; **ordem**: motor antes de canal (§10) |
| P7 | **GTM: SAP Store via PartnerEdge Build + crescimento orgânico como requisito de engenharia** *(Revisão 5 — deixou de ser "fase F8" e entrou no desenho)*: **content packs** por área (regras prontas que o wizard oferece), **primeira varredura imediata + resumo de amostra** ao concluir o onboarding, **tier gratuito/trial** com upgrade self-service, APIs publicadas no **SAP Business Accelerator Hub**. Termos comerciais (rev share ~25%) seguem premissa externa a confirmar | Packs são artefato versionado do produto (§2.2); tiers são modelados em `TenantSettings` desde F1; F8 fica com certificação/listagem, não com "tornar vendável" |
| P8 | **Ingestão com duas portas**: conectores **pull** (MVP: `AUDITLOG` do BTP; demais fontes pull sempre por API outbound com OAuth) e **push** via **SAP Event Mesh** (eventos de negócio S/4HANA, CloudEvents) — as duas entregam ao mesmo pipeline Normalize→Classify. *(Emenda Revisão 9, [ADR-0029](../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md): o produto é **multitenant-only**; conexão que exija **Cloud Connector é PROIBIDA** — o túnel terminaria em subaccount da GA do provider; `S4_PRIVATE` saiu do portfólio e o **S/4 integra exclusivamente via Event Mesh**; a variante dedicada é o Sentinel/projeto apartado)* | Fonte nova é conector/tópico plugável **e nunca pode exigir túnel**; orçamento de leitura por fonte é compartilhado entre varredura e extração (token bucket, lição L7 do §1.4); estilo de integração alinhado a *clean core* |
| P9 | **Modelo de dados limpo, COM matrizes** *(Revisão 5 matou OrgUnits e matrizes; o operador restaurou as MATRIZES em 2026-08-08 — [ADR-0024](../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) — por gestão: 1–5 conjuntos por área × dezenas de regras avulsas)*: `Rules`+`RuleVersions` (definição e histórico imutável) e `RuleMatrices`+`MatrixRules`+`MatrixVersions`+`MatrixSources` (a matriz é o que se ativa, publica e reporta; publicar ≠ ativar; snapshot de conteúdo × interruptores ao vivo). **OrgUnits e discriminador de tenant continuam proibidos** | O container é a fronteira (P2); a superfície de versionamento serve humano e agente (§11.4); PKs naturais |
| P10 | **Job Orchestration única** *(Revisão 5 — o operador reconheceu como falha da arquitetura de origem o acoplamento de regra de negócio à mecânica de fila)*: uma tabela `Jobs` genérica (kind `SCAN\|DIGEST\|EXPORT\|INGEST`), uma lib de claim/lease/fencing/reaper/backoff escrita **uma vez**, um módulo worker que a consome. **Regras de negócio ficam nos services** (ex.: "1 exportação ativa por fonte" é validação de action com 409, não PK; execução de extração **nunca sobrescreve** artefato — cada execução é uma linha de histórico com chaves próprias) | Morrem as filas gêmeas com semânticas divergentes; política ≠ mecânica é invariante de revisão de código; o histórico de extrações vira dado de primeira classe (§2.2 `Extractions`) |
| P11 | **Extração de evidência é sob demanda no MVP** (artefato dual: planilha para o humano + NDJSON bruto para o corpus de ML). *(Emenda Revisão 8, diretriz do operador em 2026-08-08: o **arquivamento contínuo** deixa de ser habilitador de IA e vira **funcionalidade de produto** — frente **F6b** `PLAN_CTX_ARQUIVO_RETENCAO`, §4.6/§8 — motivada por conformidade: as fontes retêm por prazos díspares (CF Events 7 d, Audit Log free 90 d, IAS 365 d) e auditorias exigem 365 d, caros demais em HANA. O NDJSON RAW arquivado no Object Store é a retenção longa barata, o replay log que torna o "backfillável" da P3 real além da janela da fonte, E o corpus de ML — absorve a antiga IA-0)* | Custo de storage sob controle humano; histórico real por execução (P10); retenção por tier (evidência × corpus × **arquivo 365 d como tier vendável** — P7) |
| P12 | **Fronteira de ação da IA — dois planos**. **Plano A (dentro do próprio produto): a IA AGE** — cria/edita regra, ativa/desativa, ajusta limiar, define roteamento, cria supressão governada e **opera jobs do próprio produto** — sempre com versionamento, simulação prévia, trilha imutável e reversão (§11.4). **Plano B (sistemas conectados — S/4HANA, BTP, IAS e demais fontes): a IA NÃO AGE em nenhuma hipótese**, e o acesso é **somente leitura no nível da conexão, para toda a aplicação**. Razão: quem detecta e custodia evidência não pode alterar o objeto observado sem deixar de ser testemunha confiável dele. **Isenções explícitas** (runtime/canal de saída do produto, não objeto observado): provisionamento SaaS (mtxs/rotas), ANS do cliente, Mail/SMTP do modo avançado, assinatura de tópicos no Event Mesh | Conectores e consumo de eventos são leitura; credencial de fonte com privilégio de escrita não é aceita nem solicitada (TC-CTX-23); o serviço agêntico (`RuleOpsService`, §11.1) não tem projeção nem associação sobre conector, credencial ou objeto de sistema conectado |
| P13 | **Aderência ao padrão SAP é objetivo declarado do produto** — e no greenfield ela é **construída, não remendada**: HANA+mtxs, Fiori Elements, Work Zone content provider, IAS/IPS, Audit Log via plugin oficial, Event Mesh, AI Core/Orchestration | §12 mantém o checklist vivo; os desvios que restam são poucos e deliberados (§12.4) |
| P14 | **Identidade desde o dia 1: IAS por OIDC como IdP (trust já validado pelo operador) + IPS para provisionamento de usuários/grupos**; IdP default do XSUAA como caminho alternativo para MSSP/SOC sem identidade SAP | Cadeia do Joule pronta (§11.5); role collections mapeadas por grupos IAS; IA-F1b vira validação formal, não desenvolvimento |
| P15 | **Auditoria e dados pessoais pela via oficial do CAP** *(Revisão 5)*: modelo anotado com `@PersonalData`, plugin **`@cap-js/audit-logging`** alimentando o **SAP Audit Log Service** (região de partida **com o plano premium disponível** — decisão do operador). O `AiRuleChangeLog` de domínio continua existindo (§11.4) e o volume escrito no ALS é medido e **repassado ao cliente** (`module='AUDIT_TRAIL'` em `ConsumptionCounters`) | Compliance de plataforma de fábrica; o custo por GB do premium é item de fatura, não de margem |
| P16 | **UI híbrida com Work Zone desde o início** *(Revisão 5)*: apps no **HTML5 Application Repository**, expostos como **content provider** do SAP Build Work Zone (CDM + objetos semânticos/inbounds) — **Fiori Elements** para os casos canônicos (listas/objetos) e **freestyle** onde há UX própria (wizard de onboarding, painel do copiloto). Approuter standalone permanece como **fallback** para cliente sem Work Zone e para MSSP/SOC (P14) — mesma aplicação, sem fork | Navegação por intenção e pré-requisito do Joule nativos; tema Horizon/a11y/i18n por construção nos apps FE; ADR-0013 reescrito para este desenho |

---

## 1. Contexto

### 1.1 Estado atual

**O produto não existe.** Existem três artefatos: o posicionamento (`docs/business/POSICIONAMENTO_MERCADO.md` — dor, cinco pilares, casos de uso pela operação inteira), a arquitetura-alvo (`docs/architecture/OVERVIEW.md`) e este PLAN. Existe também o **Sentinel** (repos `sentinel/` e `sentinel-shell/`), produto em produção da MAV no mesmo domínio, que as Revisões 0–4 deste PLAN planejavam **recortar e portar** — baseline abandonado na Revisão 5 (rodapé) por decisão do operador.

### 1.2 Problema

1. **A dor de mercado** está registrada no POSICIONAMENTO: sinais operacionais SAP espalhados, consulta manual e reativa, evidência de auditoria cara — em qualquer área da operação, não só segurança.
2. **O baseline de porte otimizava o critério errado.** Ele comprava time-to-market ao preço de: multitenancy artesanal em PostgreSQL (sem suporte do CAP — *"multitenancy isn't supported on PostgreSQL"*), modelo com vestígios (OrgUnits, `orgUnit_ID` em 20+ tabelas, matrizes escondidas), três implementações irmãs de fila, UI freestyle fora do launchpad do cliente e auditoria artesanal. Cada um desses é **irreversível na prática** depois que há cliente em produção — e cada um seria uma pergunta difícil no architecture review da SAP e um atrito no funil orgânico.
3. **A janela de decisão é agora**: sem código escrito, o custo de escolher o caminho pavimentado é o menor que jamais será.

### 1.3 Objetivo (verificável)

Ao final do portfólio F0–F8, numa subaccount BTP de teste (região com HANA Cloud, AI Core Extended e Audit Log premium):

1. **Provisionamento padrão SAP:** assinatura criada no cockpit → o sidecar `cds-mtxs` cria o HDI container do tenant, o produto executa o seed (content pack escolhido no primeiro acesso, defaults de `TenantSettings` com o tier contratado) e o tenant aparece `ACTIVE` — tudo sem ação do provider, com trilha em `ProvisioningLog`.
2. **Valor em minutos:** wizard de 4 passos concluído → **primeira varredura dispara imediatamente** (sem esperar o intervalo) e um **resumo de amostra** chega ao destinatário em ≤ 5 min; a partir daí, cadência conforme configurado (P3).
3. **Isolamento provado por teste:** no contexto do tenant A não existe caminho de leitura para dados do tenant B — containers HDI distintos, credenciais distintas gerenciadas pelo Service Manager (TC-CTX-4); no Object Store, prefixo por tenant com verificação de posse (TC-CTX-16).
4. **Dentro do launchpad do cliente:** os apps aparecem no **Work Zone do cliente** via content provider, com navegação por intenção funcionando nos dois sentidos; no cliente sem Work Zone, o mesmo produto abre pelo entry point standalone.
5. **Evidência dual:** extração sob demanda produz planilha abrível com o nº de linhas declarado **e** NDJSON bruto íntegro, ambos sob o prefixo do tenant, com download auditado (`ObjectAccessLog`) — e **histórico**: duas execuções da mesma fonte = duas linhas em `Extractions`, quatro objetos, zero sobrescrita (P10).
6. **Trilha oficial:** operações relevantes aparecem no **SAP Audit Log Service** da subaccount (via `@cap-js/audit-logging`), com o volume contabilizado por tenant.

### 1.4 Lições da referência que viram requisitos (o que o Sentinel ensinou)

O greenfield não paga de novo as lições que a operação do Sentinel já pagou. Cada uma entra como **requisito testável** da frente correspondente. As lições são o lado *"o que não repetir"* da referência; o lado *"o que aproveitar"* — código testado e validado que pode entrar por cópia adaptada — está catalogado na **§1.5**:

| # | Lição (origem: operação do Sentinel) | Requisito no MAV Context Engine |
|---|---|---|
| L1 | E-mail "enviado" sem prova gera falso `SENT` (mail-client v3 resolve sem lançar; aceite sem `messageId` existe) | `SENT` só com identificador **real** de entrega; aceito-sem-id vira estado próprio com motivo tipado; UUID interno **nunca** ocupa o campo de correlação (TC-CTX-7) |
| L2 | Registro do artefato *depois* do upload deixa bytes órfãos no bucket | **Registry-first**: objeto catalogado antes do primeiro byte; falha de registro **aborta** o job; sweep de reconciliação por prefixo (TC-CTX-15) |
| L3 | Janela de leitura por "dia fechado" trava a cadência e re-ler custa caro | Watermark deslizante + overlap + idempotência por UNIQUE (P3; TC-CTX-5) |
| L4 | Fila com lease sem fencing re-executa job vivo; teto de runtime fora da linha do job não age (o poll fica bloqueado) | Lib única de fila com claim `FOR UPDATE`-equivalente, lease renovado com fencing por dono, teto de runtime **na linha do job**, reaper, backoff com kill-switch (F3; TC-CTX-13/14) |
| L5 | SQL cru tem contratos traiçoeiros (casing de colunas, retorno de DML) | Acesso a dados **só via CQL/CDS** no caminho de negócio; SQL nativo restrito à lib de fila, com teste de contrato próprio |
| L6 | Retenção sem clamp e sem dono apaga demais ou nunca apaga | Retenção por entidade com clamp declarado; ciclo de vida de objetos por tier (evidência × corpus) com janitor + expurgo de tenant como únicos caminhos autorizados |
| L7 | Dois leitores da mesma fonte sem orçamento comum estouram rate limit da API de origem | Token bucket de páginas **por fonte**, compartilhado por varredura e extração (TC-CTX-17) |
| L8 | Guard sem call site é gap com aparência de fechado; onda de fixes paralelos exige revisão adversarial | Herdado como método: checklist exige guarda E call site; revisão adversarial pós-onda (template) |
| L9 | Config de notificação como texto solto (params genéricos) vira UX ruim e erro de operação | Destinos de notificação **tipados** no modelo e na UI (FE + validação server-side) |
| L10 | Enum/validação só no cliente vaza pelo backend | Toda validação de domínio no service (CAP `@assert` + handlers); UI nunca é barreira |

### 1.5 Catálogo de harvest: ativos do Sentinel (Revisão 7 — diretriz do operador, 2026-08-08)

O Sentinel é um sistema CAP **em produção, testado e validado** no mesmo domínio. Três varreduras completas (2026-08-08: conectores/libs; workers/subsistemas; shell UI5 + camada de serviços) inventariaram o que pode ser **reaproveitado por harvest seletivo** — cópia adaptada para dentro da nossa árvore — e o que fica deliberadamente de fora. Este catálogo é a fonte que cada frente consulta **antes** de escrever do zero.

**Regras do harvest (fixas):**

1. Código entra **copiado e adaptado** na nossa árvore — **import cross-repo é proibido**; o item de checklist `grep -rn "sentinel/"` → 0 permanece intacto.
2. Adaptações obrigatórias na entrada: modelo limpo (zero orgUnit/matrix/customer-layer), vocabulário canônico do produto, erros snake_case via `srv/lib/errors.js`, SQL cru **só** nos pontos únicos já existentes — os idiomas PostgreSQL do Sentinel (`FOR UPDATE SKIP LOCKED`, advisory locks, `ON CONFLICT`, placeholders `$n`, `hashtext`) **não existem em HANA**: toda mecânica de fila/claim usa a nossa `job-queue` (ADR-0016), nunca o SQL de origem.
3. **Contrato externo continua medido** (norma 3 do ADR-0020): código harvested documenta o comportamento esperado, mas **não dispensa** a probe do contrato real (API, driver, shape de resposta).
4. Testes são **sempre novos** (contrato 0/42/FAIL da nossa suíte); os testes do Sentinel servem como catálogo de casos e de edge cases, não como código.
5. Harvest acontece **na frente dona**, nunca em lote antecipado (nota de minimalismo do §2 vale para código tanto quanto para schema).
6. Os comentários de post-mortem no código do Sentinel (`NTF-x`/`EXP-x`/`STR-x`/`DET-x`) são **leitura obrigatória** da frente que tocar o tema — cada um registra um defeito real pago em produção.

**Inventário por pacote** (caminhos no repo `sentinel/` salvo indicação; veredito = o que a varredura concluiu sobre portabilidade):

| # | Pacote | Ativos (caminhos reais) | Veredito | Frente |
|---|---|---|---|---|
| ① | **Ingestão** | `srv/lib/connectors/`: `connector-registry.js`, `connector-http-config.js`, conectores `AUDITLOG`, `CPI`, `IAS_CHANGELOG`, `CF_EVENTS` — contrato uniforme `fetchRecordsPaged({destinationName, time_from, time_to, onPage, …})`, stateless e destination-centric (a filosofia do ADR-0023 **já operada em produção**, inclusive a resolução por `iss` do assinante); normalização em camadas (`record-preprocess.js` + helpers de `audit-rules.js`, contrato flat `{message_uuid, time, user, category}`); doc `docs/arquitetura/CONNECTOR_ARCHITECTURE.md` *(o conector `S4_PRIVATE` saiu deste pacote na Revisão 9 → anti-catálogo, ADR-0029)* | Levar quase intacto (libs puras); trocar credencial embutida por Destination `MAV.*` | F4 (`AUDITLOG`), futuras (`CPI`/`IAS`/`CF_EVENTS`). **Não existe** conector SuccessFactors/Ariba — fonte nova = conector novo no mesmo contrato |
| ② | **Entrega/notificação** | `srv/lib/event-builder.js`, `digest-email-renderer.js`/`realtime-email-renderer.js` (HTML prontos), `_i18n/ans_*.properties` (bundles), `email-sanitize.js`, `lang-resolver.js`, publishers SMTP/ANS com **anti-falso-SENT implementado** (a L1 já paga), `http-publisher-client.js` (retry/abort/SSRF-guard), `ans-client.js`, `stream-enqueue.js` (cooldown/rate-cap/minSeverity), `digest-channel.js` | Levar adaptado (núcleo quase puro); padrões a herdar: claim 3-fases com gate de hora, dedup diário | F5 |
| ③ | **Extração/evidência** | `srv/lib/audit-excel.js` (ExcelJS **streaming**, rotação de sheet, multi-part), `category-buckets.js`, `objectstore-client.js`, desenho dual-artefato (gzip streaming + NDJSON temporário), markers + registry com TTL, presigned URL com auto-`EXPIRED` — o padrão registry-first da L2 já provado | Levar adaptado; registry/markers reescrevem persistência pela nossa (CQL/HANA) | F6 |
| ④ | **Avaliação avançada** | `srv/lib/rule-evaluator.js` — DSL `evaluateWhen` (all/any/not, regex com caps, `valueField`, 15 operadores), `aggregate-matcher.js` (janela/threshold/fire-once), `evaluated-attributes.js`, snapshot-loaders | Catálogo de desenho para evolução do motor; **o motor F2 atual não muda agora** | Frente futura do motor |
| ⑤ | **Analyze** | `srv/lib/insights/cross-engine.js` (correlação de pares + idempotency-hash), `identity-resolver.js` + adapters (IAS SCIM, manual CSV), `materialization-publisher.js` | Levar adaptado como base de correlação. Nota honesta: **não há scores/relatórios no Sentinel** — o pilar Analyze exigirá mais que o harvest | Pilar Analyze (futura) |
| ⑥ | **Higiene CAP/infra** | `duplicate-guard.js` (UNIQUE→409), `strict-payload-guard.js`, `service-messages.js`, `scheduler-shutdown-registry.js`, shutdown com orçamento (`srv/server.js`), `retention-config.js` (registry+precedência+clamp) + os 5 invariantes de `retention-purge.js` (a L6 operacionalizada), `customer-param-registry.js`, `audit-gap-watchdog.js` (gap de ingestão vira finding sintético), regra do relógio-do-timestamp (DT-A4), auto-agendamento por linha pré-inserida, self-audit catalog/writer/DLQ | Levar sob demanda (libs quase standalone); adaptar contrato de erro e persistência | Conforme demanda (F5/F6/F8) |
| ⑦ | **Padrões de service** | Guard de tenant por **reescrita de query** (nunca confiar no `$filter` do app), feature-flags com safe-default + whitelist, upload CSV base64, download **só** por presigned URL (nunca streaming pelo CAP), guard de estado com 409 por linhas afetadas, `resolveConsistentUuidReference` (bind OData), masking de params sensíveis (`'***'`), `rejectUnknownFields` | Padrões (não arquivos): herdar como receita de handler | F5–F7 |
| ⑧ | **Shell UI5** (repo `sentinel-shell/`) | `apps/shared/session-guard.js` (373L, zero dependências), `handleHttpError`/`handleApiError` do BaseController + chaves i18n de erro, `_applyContainsFilterAuto`, MDC TableDelegates (p13n sem FE), receita completa de HTML5-module (`ui5-deploy.yaml` + `xs-app.json` por app + esqueleto `mta.yaml`), `crossNavigation.inbounds` **já no formato Work Zone**, contrato i18n 3-arquivos, `docs/new-app-guide.md` | Levar receita + libs compartilhadas; **zero Fiori Elements no Sentinel** — o lado FE da F7 nasce do zero | F7 |

**Anti-catálogo — deliberadamente NÃO harvestar (o motivo protege ADRs aceitos):**

| Ativo do Sentinel | Motivo da exclusão |
|---|---|
| Face `/internal` + handlers duplos com `tenantScoped` | ADR-0007: o produto **não tem** serviço interno de operação; o comentário enganoso do `tenantScoped:false` já causou vazamento cross-customer lá |
| `srv/tenant/` + `cf-route-manager` | Workaround de multitenancy PG artesanal — o `cds-mtxs` (P2/ADR-0014) resolve nativo |
| Fila via actions OData (`AcquireJob`/`RenewLease`/`CompleteJob`…) | ADR-0016: a mecânica única é a nossa `job-queue` da F3 — já entregue e superior (fencing por dono, teto na linha) |
| FLP caseiro, `mafNavStack`, fragments de ShellHeader | P16: Work Zone content provider + fallback standalone; não reconstruímos launchpad |
| `dual-xsuaa-auth` | Não existe segundo XSUAA no desenho (P14) |
| `csrfProtection: false` no approuter | Nunca replicar sem revisão de segurança específica |
| Camada orgUnit inteira (modelo, guards, telas de hierarquia) | P9: o container é a fronteira. **As matrizes VOLTARAM** (ADR-0024) sem a hierarquia: conjunto de regras é gestão, orgUnit era discriminador de tenant |
| SQL PostgreSQL-specific (`SKIP LOCKED`, advisory locks, `ON CONFLICT`, `$n`, `hashtext`) | Não existe em HANA — regra 2 do harvest: mecânica reescrita pela nossa lib |
| Conector `S4_PRIVATE` (leitura do S/4 via Connectivity/Cloud Connector) | [ADR-0029](../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md): túnel terminando em subaccount da GA do provider é proibido por compliance; S/4 entra **só via Event Mesh**. O conector permanece no Sentinel — que é a oferta dedicada do portfólio |

---

## 2. Modelo de dados

**Tudo NOVO (criado neste PLAN)** — não há entidade portada. Duas camadas, ambas em HANA Cloud.
**Nota de minimalismo (Revisão 6, diretriz do operador em 2026-08-07, F2/P1):** este §2 é o **cardápio-alvo** do produto, não o cronograma de criação — cada entidade **nasce na frente que lhe dá mecânica** (F2: núcleo do motor; F3: `Jobs`; F5: `Findings`/`Notifications`/`CooldownStates`; F6: `Extractions`/`Object*`; IA-F*: trio de IA; contadores na primeira frente que medir). Nada de schema-only especulativo: adicionar é aditivo barato (`cds upgrade` ~2,8 s/tenant, F1); remover é destrutivo. **Cadastro de sistema-fonte é exclusivamente a BTP Destination** com Additional Properties `MAV.*`, **na subaccount do próprio assinante** (ADR-0023) — o produto não tem tela/CRUD de conexão; `Sources` guarda o ponteiro (`destinationName`) + estado de produto.

```
SAP HANA Cloud
├── Container do PROVIDER (persistência da plataforma; via mtxs, tenant t0/provider)
│   ├── Tenants            ← metadados de produto por assinatura (o ciclo de vida SaaS é do mtxs)
│   ├── TenantSettings     ← knobs por tenant, registry fechado (tiers, tetos, retenções)
│   └── ProvisioningLog    ← trilha idempotente dos passos de seed/pack pós-subscribe
└── 1 HDI CONTAINER POR TENANT (criado pelo sidecar cds-mtxs no subscribe)
    └── modelo de negócio (tabela abaixo)

Object Store (1 bucket do provider)
└── t_<hash>/…             ← artefatos de extração sob prefixo por tenant (ADR-0008 mantido)
```

### 2.1 Plataforma (container do provider)

| Entidade | Campos-chave | Papel |
|---|---|---|
| `Tenants` **NOVA** | `tenantId` (zid, UNIQUE), `subdomain`, `plan` (`FREE\|STANDARD\|…`), `storagePrefix` (UNIQUE, derivado por função única), `status` de produto (`ONBOARDING\|ACTIVE\|INACTIVE\|PURGED`), `subscribedAt/unsubscribedAt` | Metadados de produto sobre a assinatura (o container em si é gerenciado pelo mtxs/Service Manager). `deriveTenantIdentifiers(zid)` continua sendo função única (lição L8 aplicada a localizadores) |
| `TenantSettings` **NOVA** | PK `(tenant, paramName)`, registry fechado | Tiers e knobs: cadência mínima do plano, nº de fontes, retenções (evidência/corpus), quotas de storage e de extração, `AI_TOKEN_BUDGET_MONTHLY`, `PURGE_GRACE_DAYS` |
| `ProvisioningLog` **NOVA** | `(tenant, step, status, detail, at)` | Passos do produto pós-mtxs (seed, pack, entry point); re-execução retoma do passo que falhou |

### 2.2 Negócio (container do tenant)

| Entidade | Papel | Notas de desenho |
|---|---|---|
| `Sources` **NOVA** | Fontes conectadas (pull) e tópicos (push) | `connectorType` (`AUDITLOG\|EVENT_MESH\|…` — nunca um tipo que exija túnel, ADR-0029), destination, `scanEveryMinutes/scanOverlapMinutes/scanLookbackMinutes/scanWatermarkTo`, orçamento de páginas (`apiBudgetTokens/apiBudgetRefillAt`), `enabled` |
| `Rules` **NOVA** | Regra simples do cliente (campo/operador/valor/criticidade/cooldown/notify) | **Definição de catálogo**: só é avaliada dentro de uma matriz publicada e ativa (ADR-0024). Escopo por fonte e destinatários vivem na matriz |
| `RuleVersions` **NOVA** | **Histórico imutável** de cada publicação | Snapshot da definição; a avaliação usa sempre uma versão publicada; reversão = republicar versão anterior (1 passo); é a superfície de versão/simulação/diff da UI **e** do Change Gate (§11.4) |
| `ContentPacks` **NOVA** | Packs de regras por área (segurança, Basis, identidade, S/4) | Artefato versionado do produto (P7); instalar = criar Rules/Versions marcadas com origem; **baseline protegida** é flag herdada do pack (§11.4) |
| `Events` **NOVA** | Evento normalizado (modelo comum) | UNIQUE de idempotência (fonte, id nativo, hash); enriquecimento (quem/o quê/onde/quando); origem pull ou push; `classifiedAt` marca o estágio de classificação (F5) |
| `Findings` **NOVA** | Match de regra sobre evento | FK `Events`+`RuleVersions`; estado (`NEW\|SUPPRESSED\|NOTIFIED`); `evaluatedAttributes` (snapshot p/ ML) nasce **comentado** — é reconstituível de `Events.normalized`+`RuleVersions.definition` (invariante 11) |
| `Notifications` **NOVA** | **Registro de entrega** do resumo *(emenda F5: a fila é o job `DIGEST` — mecânica única do ADR-0016; o texto anterior "fila com lease/fencing" antecedia a F3)* | Uma linha por envio; `PENDING → SENT \| ACCEPTED_NO_ID \| FAILED`; `deliveryId` só com id **real** do canal (L1); canal (central/ANS/tenant) |
| `MatrixNotificationTargets` **NOVA** *(F5)* | Destinatários da matriz ([ADR-0024](../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) §7) | `matrix` obrigatória + `address` + `enabled`; validados no service (L10); CRUD no MainService, UI na F7. O canal de saída é do [ADR-0006](../architecture/adr/ADR-0006-canal-de-notificacao.md) |
| `NotificationSettings` **NOVA** *(F5)* | Kill-switch de notificação do cliente | Singleton por tenant (`digestEnabled`, default true) — decisão operacional do cliente, não knob de plano; a política `digest-schedule` não enfileira quando desligado, e a detecção continua |
| `CooldownStates` **NOVA** | Cooldown por regra/chave | Única supressão automática (P3) |
| `Jobs` **NOVA** | **Fila única de orquestração** (P10) | `kind` (`SCAN\|DIGEST\|EXPORT\|INGEST`), `sourceRef`, `payload`, `windowFrom/To`, `status`, `scheduledAt`, `leaseUntil`, `lockedBy`, `attempts` — mecânica idêntica para todo kind; política de cada kind vive no service |
| `Extractions` **NOVA** | **Histórico** de execuções de extração (1 linha por execução — P10 elimina a trava-e-sobrescrita da origem) | Janela pedida, contagens, `rawKey`/`analyzedKey`, checksum, tier de retenção |
| `ObjectRegistry` **NOVA** | Ledger de objetos no bucket (registry-first, L2) | `path` (PK), `kind` (`RAW\|ANALYZED\|MARKER`), `status`, `expiresAt` por tier |
| `ObjectAccessLog` **NOVA** | Trilha de emissão de URL assinada | Escrita no handler que assina, após verificação de posse |
| `ConsumptionCounters` **NOVA** | Consumo de plataforma por período | Módulos: varreduras, eventos, extrações, bytes, `AUDIT_TRAIL` (registros/bytes no ALS — P15, repasse) |
| `AiTraces` / `AiRuleChangeLog` / `AiConsumptionCounters` **NOVAS** | Camada de IA (§11) | `AiRuleChangeLog` é **append-only estrutural**: trigger HDI rejeita `UPDATE`/`DELETE` (§11.4, TC-CTX-24c); tokens em contador próprio, separado do de plataforma |

**Grep validador:** nenhuma entidade citada existia na aprovação — cada uma nasce **na frente dona** (nota de minimalismo acima; F1 criou as de plataforma, F2 cria o núcleo do motor). Referências ao Sentinel neste documento são **lição/observação**, nunca dependência: `grep -rn "sentinel/" mav-context-engine/src` → 0 é item de checklist.

---

## 3. Arquitetura — decisões

### 3.1 Multitenancy: HANA Cloud + cds-mtxs (DECISÃO CENTRAL → ADR-0014, supersede 0003/0004/0005)

| Critério | **A — HANA + mtxs, HDI container/tenant (escolhida)** | B — PostgreSQL + schema-per-tenant custom (baseline antigo) | C — PG + discriminador lógico |
|---|---|---|---|
| Suporte da plataforma | **Caminho oficial do CAP** (sidecar, `cds upgrade`, extensibility) | Explicitamente não suportado (*"multitenancy isn't supported on PostgreSQL"*) — tudo vira código próprio | Suportado, mas fronteira = coluna |
| Isolamento | Estrutural: container + credencial própria por tenant (Service Manager) | Estrutural com role custom (era o §3.1 antigo: ~900 linhas + spike) | Não atende a promessa do produto |
| Aceitação SAP / certificação | Alinhado a *clean core* e à qualificação por use-case | A maior pergunta do architecture review | idem |
| COGS | **Maior por tenant** — preço da decisão | Menor | Menor |

**C rejeitada** em 1 frase: viola a promessa central do produto. **B rejeitada** *(Revisão 5)*: era o baseline de porte — custava um subsistema inteiro de tenancy própria, com risco permanente de regressão a cada release do driver, para economizar infra; o operador decidiu pagar infra e comprar o caminho suportado. **A escolhida.** Consequências travadas: provisionamento/desprovisionamento de tenant é do **sidecar mtxs** (o produto reage por hooks para seed/pack e para o expurgo de artefatos fora do banco); migração de frota é `cds upgrade` (janela e lote definidos em runbook); o custo por tenant entra no pricing dos tiers (P7); **o Object Store continua fora do alcance do container** — o isolamento lá permanece por prefixo + ponto único + verificação de posse (**ADR-0008 mantido**, TC-CTX-16).

### 3.2 Job Orchestration única (→ ADR-0016)

Uma lib (`srv/lib/job-queue`) e um módulo worker. Mecânica escrita uma vez: claim atômico com lock, lease renovado com fencing por dono, teto de runtime na linha do job, reaper, backoff exponencial com kill-switch, devolução no SIGTERM (L4). **Política por `kind` vive no service que enfileira**, nunca na fila: unicidade de exportação ativa por fonte = validação com 409; cadência de varredura = cálculo do próximo `scheduledAt` no fecho; ingest push = enfileirado pelo handler do Event Mesh com o mesmo orçamento por fonte (L7).

**Tabela de corrida** (caminhos sobre as mesmas linhas de `Jobs`, por tenant):

| Caminho | Periodicidade | Predicado | Estado que grava |
|---|---|---|---|
| `claim` (lib única) | poll 5 s × tenants ativos | `status='QUEUED' AND scheduledAt<=now` + guard 1 RUNNING por (kind, source) | `RUNNING` → terminal |
| `scheduleNext` (fecho de SCAN) | evento, ~0 s pós-`COMPLETED` | insere próximo `QUEUED` em `max(now, watermark)+intervalo` | linha nova |
| `recovery` | 10 min | fonte `enabled` sem job `QUEUED/RUNNING` do kind | linha nova |
| `reaper` | 60 s | `RUNNING AND leaseUntil<now` | requeue ou `FAILED` |

Leitura mecânica: o caminho comum é o encadeamento pós-fecho (~0 s); recovery só alcança cadeia quebrada (atraso máx. 10 min **=** piso de 10 min desde a emenda de 2026-08-10 à P3 — a margem que existia com o piso de 15 desapareceu: no pior caso a cadeia quebrada de uma fonte no piso é reparada **um ciclo inteiro** depois, e não antes dele; **não** há corrida nova, porque o predicado do recovery é "sem job vivo" e o `scheduleNext` deixa um `QUEUED` na fila o tempo todo); recovery e schedule **inserem**, nunca regravam terminal — sem conflito de estado terminal.

### 3.3 Ingestão: pull + push no mesmo pipeline (→ ADR-0017)

Conectores pull leem por janela (P3) com paginação e orçamento; a porta push (Event Mesh) recebe CloudEvents, valida origem/assinatura e enfileira `INGEST` — ambos convergem em **Normalize** (modelo comum + enriquecimento) e seguem para **Classify** (avaliador sobre `RuleVersions` publicadas). Push não tem watermark (o broker entrega); dedupe pela mesma UNIQUE de `Events`.

**Extensibilidade de fonte é requisito de arquitetura** *(Revisão 7)*: adicionar um tipo de sistema-fonte novo — SuccessFactors, Ariba, qualquer outro — **nunca** toca o pipeline. A receita fixa é: (1) valor novo de `MAV.connectorType` na Destination que o cliente mantém na subaccount dele (ADR-0023); (2) módulo conector novo registrado no **registry de conectores** da F4, cumprindo o contrato uniforme de leitura paginada por janela; (3) mapper próprio no Normalize entregando o modelo comum de `Events`. Varredura, orçamento (L7), fila, classificação e notificação não sabem qual conector existe. **Restrição da Revisão 9 (ADR-0029): fonte nova jamais pode exigir Cloud Connector/túnel** — só API outbound com OAuth ou tópico no Event Mesh. Base de partida por tipo: `AUDITLOG` (F4) nasce do harvest §1.5-①, que também deixa prontos-para-adaptar `CPI`, `IAS_CHANGELOG` e `CF_EVENTS`; o S/4 entra **só** pela porta push (F4b); SuccessFactors e Ariba **não têm base no catálogo** e não entram no catálogo público do ADR-0027 — permanecem apenas como exemplo de extensibilidade.

### 3.4 Notificação e canais (ADR-0006 mantido)

Resumo por lote na cadência do tenant; canal default = Mail Destination **central do provider** (zero-config); ANS e destination própria do tenant como modos avançados. Contrato anti-falso-SENT (L1) desde o primeiro envio. Digest nunca anexa artefato de extração — leva link autenticado.

### 3.5 UI híbrida e Work Zone (P16 → ADR-0013 reescrito)

Apps no HTML5 Application Repository, expostos por **content provider** (CDM) ao Work Zone do cliente **desde F7**; objetos semânticos + inbounds nos manifests desde o esqueleto. **Fiori Elements** (OData V4 + annotations): lista/objeto de regras com histórico de versões, runs/entregas, extrações. **Freestyle**: wizard de onboarding (4 passos + escolha de content pack), painel do copiloto (IA-F1). Approuter standalone como fallback (cliente sem Work Zone; MSSP/SOC via XSUAA default — P14). Dependência externa registrada: content provider federado pressupõe assinatura de Work Zone no cliente — por isso o fallback não é opcional.

### 3.6 Diagrama

```
Cliente (subaccount)                          Provider (MAV)
┌───────────────┐  subscribe   ┌──────────────────────────────────────────┐
│ BTP cockpit   │ ───────────▶ │ saas-registry ─▶ sidecar cds-mtxs        │
└───────────────┘              │        └─▶ HDI container do tenant       │
┌───────────────┐              │ srv (CAP): OData V4, hooks, packs, IA    │
│ Work Zone do  │ ◀── content ─│ jobs (worker único): SCAN/DIGEST/        │
│ cliente (CP)  │   provider   │        EXPORT/INGEST  ─▶ notificação     │
└───────────────┘              │ HTML5 App Repo: apps FE + freestyle      │
┌───────────────┐   eventos    │ AI Core (conta MAV): Orchestration       │
│ S/4: eventos  │ ──────────▶  │ Object Store: t_<hash>/… (evidência)     │
│ APIs BTP: pull│ ◀─ pull ───  │ Audit Log Service ◀─ @cap-js/audit-log   │
│ (fontes, RO)  │  sem túnel   └──────────────────────────────────────────┘
└───────────────┘  (ADR-0029)
```

---

## 4. Implementação — decisões que travam o desenho (detalhe nos sub-PLANs)

- **4.1 Subscribe/unsubscribe:** ciclo SaaS pelo `cds-mtxs`; hooks do produto: pós-subscribe → linha em `Tenants`, defaults de tier, entry point; primeiro acesso → wizard + pack + **primeira varredura imediata** (Jobs `SCAN` com `scheduledAt=now`) + resumo de amostra. Unsubscribe → `INACTIVE` (workers param), **pacote de encerramento** (export de `AiRuleChangeLog`, `AiTraces` e configuração, entregue por URL assinada durante o grace), e após `PURGE_GRACE_DAYS`: expurgo de objetos por prefixo (registry-first, ordem obrigatória: bucket antes do descarte do container) → descarte do container via mtxs → `PURGED`.
- **4.2 Varredura:** janela por watermark (P3), leitura com orçamento (L7), normalização, avaliação contra `RuleVersions` publicadas, `Findings` + `Notifications` (cooldown na origem), fecho grava watermark e agenda o próximo.
- **4.3 Extração:** action valida janela/quota (contra `ConsumptionCounters` persistido) → `Jobs EXPORT` → artefato dual em streaming sob prefixo do tenant, registry-first, `Extractions` como histórico; URL assinada só a partir do registro, com `ObjectAccessLog`.
- **4.4 Regras:** `UpsertSimpleRule` + dry-run (caminho humano) e `RuleOpsService` sob Change Gate (caminho agêntico) — ambos publicam `RuleVersions`; simulação contra janela histórica reusa o avaliador sobre `Events` retidos.
- **4.5 Auditoria:** `@PersonalData` no modelo; `@cap-js/audit-logging` para acesso/modificação relevantes; `AiRuleChangeLog` para semântica de domínio da agência; contadores `AUDIT_TRAIL` para repasse (P15).
- **4.6 Arquivamento contínuo e retenção longa** *(Revisão 8 → frente F6b)*: (a) **o RAW é capturado NA INGESTÃO** — `Events` guarda só `payloadHash`+`normalized` (minimalismo F2/F4), o payload cru não é reconstituível depois; a mecânica (staging em HANA com TTL curto × escrita inline no fecho do SCAN) é decisão do PLAN da frente. (b) **Invariante archive-before-purge, fail-closed**: o janitor só deleta `Events` cuja janela esteja coberta por objeto arquivado **confirmado** (registry-first + manifest com contagem e checksum, idempotente por janela fechada); arquivo ausente → expurgo bloqueado + alerta — a operação destrutiva é a deleção, nunca o atraso. (c) **Dois destinos**: default = bucket do provider (`t_<hash>/`, ADR-0008, zero-config); **modo avançado = Object Store do PRÓPRIO cliente** via Destination na subaccount do assinante (`MAV.connectorType=ARCHIVE`, resolução tenant-aware — mesmo mecanismo do ADR-0023 aplicado a canal de saída): o cliente cria/rotaciona/revoga a credencial, o provider **nunca a custodia** (uso transitório por job, em memória), o wizard valida com objeto-sonda; o SaaS Registry não participa — é ato de configuração do admin do cliente. Consequência contratual do modo avançado: bucket indisponível/revogado → purge bloqueado fail-closed com prazo de graça (custo do atraso é do cliente); objetos apagados pelo cliente → replay daquele período deixa de existir (a garantia de retenção passa a ele). (d) Retenção do tier arquivo (365 d+) é **item de pricing** (P7); metering em `ConsumptionCounters` (bytes).

---

## 5. Testes (master; IDs estáveis — suíte integral nos sub-PLANs)

| # | Cenário | Esperado (essência) |
|---|---|---|
| TC-CTX-1 | Subscribe happy path | Container criado (mtxs), `Tenants ACTIVE`, seed/pack aplicado, `ProvisioningLog` completo; comparação de conjunto do modelo do container |
| TC-CTX-2 | Subscribe idempotente | Re-execução retoma do passo falho do produto sem duplicar seed |
| TC-CTX-3 | Guards de cadência/janela | Piso/teto de intervalo e overlap ≤ intervalo → 400 tipado i18n |
| TC-CTX-4 | **Isolamento (proibitivo, CI)** | Do contexto do tenant A não existe caminho de leitura ao container de B (credenciais/containers distintos via Service Manager); tentativa direta falha por privilégio |
| TC-CTX-5 | Watermark sem gap/duplicata | União das janelas cobre o tempo; `Events` sem duplicata pela UNIQUE |
| TC-CTX-6 | Cooldown na origem | 2º evento no cooldown: `Findings SUPPRESSED`, **nenhuma** `Notification` nova |
| TC-CTX-7 | **Anti-falso-SENT (L1)** | `SENT` só com id real; aceito-sem-id → estado próprio; id interno nunca no campo de correlação |
| TC-CTX-8 | Unsubscribe → grace → purge | `INACTIVE` imediato; pacote de encerramento emitido; pós-grace: 0 objetos no prefixo, container descartado, `PURGED` |
| TC-CTX-9 | Upgrade de frota | `cds upgrade` sobre N tenants: modelo novo aplicado, dados preservados, janela medida (runbook) |
| TC-CTX-10 | Recovery de cadeia | Fonte habilitada sem job → recovery insere em ≤ 10 min |
| TC-CTX-11 | **Lições L1–L10 como suíte** | Cada lição do §1.4 tem caso proibitivo/funcional próprio e referência cruzada |
| TC-CTX-12 | Regra → versão → avaliação | Publicação gera `RuleVersion`; varredura seguinte usa a nova; reversão em 1 passo restaura a anterior |
| TC-CTX-13 | Fila única — fencing | Lease vencido: reaper requeue sem tentativa dupla; dono antigo não grava (fencing) |
| TC-CTX-14 | Extração dual + histórico (P10) | 2 execuções da mesma fonte → 2 `Extractions`, 4 objetos, zero sobrescrita; planilha com nº de linhas declarado |
| TC-CTX-15 | Registry-first (L2) | Falha de registro aborta; sweep remove órfão e preserva objeto de job vivo |
| TC-CTX-16 | **Isolamento no Object Store (proibitivo, CI)** | A não lista/baixa objeto de B; URL assinada não cruza tenants; toda emissão gera `ObjectAccessLog` |
| TC-CTX-17 | Orçamento por fonte (L7) | Varredura + extração concorrentes ≤ orçamento; ninguém falha por 429 |
| TC-CTX-18 | Porta push | CloudEvent válido → `Events`+classificação; origem inválida → recusa; dedupe com pull |
| TC-CTX-19 | Tier/trial | Tenant FREE: limites aplicados (fontes, cadência, retenção); upgrade self-service muda os knobs sem reprovisionar |
| TC-CTX-20 | Tiers de retenção | Evidência expira no prazo curto; corpus persiste no prazo próprio; corpus desabilitado cai no tier evidência |
| TC-CTX-21 | Primeira varredura imediata (P7) | Fecho do wizard dispara SCAN em ≤ 60 s e o resumo de amostra chega |
| TC-CTX-22 | Fallback de canal | Sem destination própria → central do provider; com própria/ANS → a do tenant; sem vazamento entre tenants |
| TC-CTX-23 | **Plano B proibitivo (P12)** | Nenhuma requisição de escrita a sistema conectado em nenhum fluxo; credencial de fonte com escopo de escrita recusada no onboarding |
| TC-CTX-24 | **Change Gate proibitivo (§11.4)** | (a) `AI.Author` não ativa/desativa; (b) baseline nunca operável por agente; (c) `UPDATE/DELETE` em `AiRuleChangeLog` rejeitado pelo **trigger** (erro SQL), com `DENIED` registrado nos casos (a)/(b) |
| TC-CTX-25 | **Archive-before-purge proibitivo (§4.6, F6b)** | Janela sem arquivo confirmado → janitor **não** deleta os `Events` e alerta; com arquivo confirmado (manifest+checksum conferidos) → deleta; replay: re-ingestão a partir do NDJSON arquivado reconstrói a janela (dedupe pela UNIQUE) |
| TC-CTX-26 | **Modo avançado — bucket do cliente (§4.6c)** | Destination `ARCHIVE` do tenant válida → objetos no bucket DELE (nenhum byte no prefixo do provider); credencial revogada → job falha tipado, purge bloqueado fail-closed + alerta; credencial nunca persistida pelo produto (varredura de banco/env/logs) |

**Cadeias de observação** (fonte de verdade concreta por elo, ≥1 elo em SQL bruto no container do tenant): **(A)** subscribe → wizard/pack → SCAN imediato → `Findings`/`Notifications` (SQL) → e-mail com id real → app de runs no Work Zone; **(B)** pedido de extração → `Jobs EXPORT` (SQL) → registry-first → `Extractions COMPLETED` com 2 chaves (SQL) → download auditado (`ObjectAccessLog`, SQL) → aba de extrações. Detalhamento integral nos sub-PLANs de F5/F6.

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | **Custo do greenfield** (decisão do operador): reconstruir motor, conectores e pipeline custa mais que portar | Prazo | Aceito e registrado; mitigadores estruturais: mtxs elimina tenancy custom, FE reduz UI, lib única de fila reduz 3→1, packs padronizam seed; lições L1–L10 evitam redescoberta |
| R2 | **COGS de HANA Cloud + HDI por tenant** | Margem por tenant, sobretudo no tier FREE | Pricing dos tiers absorve (P7); limites do FREE dimensionados; medir custo/tenant em F1 e registrar no runbook |
| R3 | Rate limit das APIs de origem com dois leitores | Bloqueio da fonte | Orçamento compartilhado por fonte (L7, TC-CTX-17); piso de cadência por tier |
| R4 | SMTP central: reputação/entregabilidade | Spam/abuso | Remetente fixo do provider; conteúdo só do tenant; modos avançados (ANS/destination própria) |
| R5 | **Dependências externas de plataforma**: HANA Cloud, Event Mesh, Work Zone (no cliente), AI Core Extended, ALS premium | Bloqueio de frente | Entitlements verificados em F0 (provider) e documentados no onboarding (cliente); fallback standalone p/ Work Zone; porta push é aditiva para as fontes pull (BTP/APIs) — **para o S/4 ela é A porta** (ADR-0029), e a capacidade de emissão de eventos no sistema do cliente vira pré-requisito de onboarding documentado por tipo |
| R6 | Sem `/internal`: operação do provider por scripts/runbooks | Suporte | `ProvisioningLog` + runbooks; mtxs reduz a superfície de operação manual |
| R7 | Termos PartnerEdge/Store (premissa externa) | GTM | Isolado em F8; sem efeito arquitetural |
| R8 | Work Zone content provider pressupõe assinatura no cliente | Adoção do caminho principal | Fallback standalone de 1º nível (P16); URL apps como degrau comercial |
| R9 | Custo/ciclo de vida do Object Store | Fatura silenciosa | `expiresAt` obrigatório por tier; quotas por tenant contra contador persistido; janitor + expurgo como únicos apagadores |
| R10 | Dado sensível fora do banco (NDJSON bruto) | LGPD/assessment | Prefixo por tenant + posse verificada + `ObjectAccessLog` + retenção curta no tier evidência + criptografia em repouso (ADR-0008) |
| R11 | `cds upgrade` de frota com N tenants | Janela de manutenção | TC-CTX-9 mede; lote e horário em runbook; expand/contract como disciplina de migração |
| R12 | Teto de 50 resource groups no AI Core × ≤100 tenants | Escala da camada de IA | Decisão mantida (RG/tenant) + marco de cota no tenant nº 35 (§11.3) |
| R13 | Custo de IA no COGS (plano Extended + tokens) | Margem | `AiConsumptionCounters` com teto/alerta/degradação (§11.3); piso do Extended no pricing |
| R14 | Fallback do Orchestration não cobre content-filter hit | UX de erro | Tratamento no app + registro no Trace Store (§11.3) |
| R15 | Prompt injection via conteúdo de evento | Agente manipulado | Tríade do §11.4 (evento é dado; ação exige turno de usuário; gate único) |
| R16 | **Concentração do arquivo longo (F6b)**: 365 d de logs crus de todos os tenants no bucket do provider amplia o raio de dano de um vazamento de credencial; e dado pessoal retido por 1 ano pesa em LGPD/DSR | Vazamento em massa; questionamento de assessment | Credencial só no backend (ponto único, nunca UI), rotação em runbook, imutabilidade WORM se o plano/região permitir (verificar na frente — premissa externa); base legal da retenção documentada no assessment (obrigação de auditoria); **modo avançado (bucket do cliente, §4.6c) como resposta estrutural** para quem não aceita custódia do provider |
| R17 | **Modo avançado depende de infra do cliente (F6b)**: bucket indisponível/cheio/revogado bloqueia o purge (fail-closed) e a retenção em HANA cresce; cliente pode apagar o arquivo e perder o replay | Custo de HANA; perda da garantia 365 d | Alerta + prazo de graça; responsabilidade contratual explícita (a garantia de retenção passa ao cliente); sonda periódica da destination com estado visível na UI |

---

## 7. Checklist (master — cada frente terá o seu)

- [ ] `grep -rn "@sap/cds-mtxs" mav-context-engine/package.json` → 1 hit; perfil `hana` no `cds requires`; **nenhum** driver PostgreSQL (`grep -n "postgres" package.json` → 0) (P2)
- [ ] `grep -rniE "orgunit|matrix|RuleMatrices" mav-context-engine/db/ mav-context-engine/srv/` → **0 hits** (P9 — o modelo limpo é verificável)
- [ ] `grep -n "entity .*Jobs" mav-context-engine/db/schema.cds` → **1 hit** (fila única, P10); lib de fila com guarda E call site (definida em `srv/lib/job-queue*` e consumida pelos 4 kinds)
- [ ] `grep -rn "@PersonalData" mav-context-engine/db/` → ≥ 1; `@cap-js/audit-logging` no package.json (P15)
- [ ] `grep -rn "semanticObject" mav-context-engine-shell/` → ≥ 1 por app (inbounds desde o esqueleto, P16); conteúdo CDM do content provider presente
- [ ] `grep -rn "sentinel/" mav-context-engine/ mav-context-engine-shell/ --include=*.js --include=*.cds --include=*.json` → 0 hits (P1 — referência, nunca dependência)
- [ ] Nomenclatura (P5): greps de codinomes antigos em código/config → 0; pilares novos no POSICIONAMENTO/OVERVIEW
- [ ] Append-only estrutural: trigger de `AiRuleChangeLog` presente no artefato HDI **e** TC-CTX-24(c) verde (guarda E call site)
- [ ] TC-CTX-4 e TC-CTX-16 (proibitivos) no CI; suíte L1–L10 (TC-CTX-11) presente com 1 caso por lição
- [ ] Ordem do expurgo: bucket antes do descarte do container (inspeção do hook + `ProvisioningLog`)
- [ ] Archive-before-purge (F6b): guarda no janitor E call site do arquivamento com `arquivo:linha` dos dois lados; TC-CTX-25 no CI; credencial do modo avançado nunca persistida (TC-CTX-26)
- [ ] ADRs: **0014** (HANA+mtxs; marca 0003/0004/0005 como Substituídos), **0013 reescrito** (UI híbrida/Work Zone), **0015** (modelo limpo), **0016** (fila única), **0017** (porta de eventos), **0018** (auditoria via plugin) + 0006/0007/0008/0009/0010–0012 revisados — todos Aceitos antes de F2
- [ ] Doc de API + coleção de requests na mesma janela de cada frente que expõe endpoint (`PLAN_GUIDE §5.2`); OpenAPI com granularidade de skill publicado a partir de IA-F1 e no Business Accelerator Hub em F8
- [ ] `docs/standards/pitfalls.md` com as lições L1–L10 registradas na F0 (herança paga do Sentinel)

---

## 8. Ordem de execução — portfólio

| # | PLAN | TL;DR | Depende de | Linhas est. |
|---|---|---|---|---|
| F0 | `PLAN_CTX_FUNDACAO` | Instanciar template **adaptado a HANA/mtxs**, CI, ADRs 0013–0018 (+ supersede de 0003/0004/0005), pitfalls L1–L10, entitlements verificados | — | ~200 |
| F1 | `PLAN_CTX_SAAS_MTXS` | cds-mtxs + saas-registry + IAS/IPS; hooks de subscribe (Tenants/tier/entry) e unsubscribe (pacote de encerramento, expurgo ordenado); `Tenants/TenantSettings/ProvisioningLog`; medição de custo/tenant | F0 | ~450 |
| F2 | `PLAN_CTX_MODELO_MOTOR` | Modelo limpo do container (§2.2) + avaliador de regras + `RuleVersions` + simulação/dry-run + content packs (estrutura e 1º pack) | F1 | ~600 |
| F3 | `PLAN_CTX_JOB_ORCHESTRATION` | Lib única de fila (claim/lease/fencing/reaper/backoff/SIGTERM — L4) + módulo worker + tabela de corrida validada em runtime | F2 | ~450 |
| F4 | `PLAN_CTX_INGESTAO` | Arquitetura de ingestão (registry de conectores extensível — §3.3) + conector `AUDITLOG` fim-a-fim + Normalize (modelo comum/enriquecimento) + orçamento por fonte (L7); base: harvest §1.5-① | F3 | ~450 *(era ~600; split F4b + harvest)* |
| F4b | `PLAN_CTX_INGESTAO_S4_PUSH` | Porta push Event Mesh (CloudEvents → `INGEST`) — **a única porta S/4 do produto (ADR-0029, Revisão 9)**; conector `S4_PRIVATE` REMOVIDO (anti-catálogo §1.5) + TC-CTX-18 e TC-CTX-23-integral. **Gatilho:** S/4 do cliente com event enablement (emissão outbound, sem Cloud Connector) + entitlements `enterprise-messaging`/`enterprise-messaging-hub` na subaccount do assinante | F4 | ~300 |
| F5 | `PLAN_CTX_CLASSIFY_NOTIFY` | **Pré-etapa ADR-0022** (ciclo de vida de packs: sync/cópia/guards — fecha a DT-CTX-PACK-UPGRADE-01) + classificação sobre os `Events` da F4 + `Findings`/cooldown + digest com anti-falso-SENT (L1) pelo **canal central** + kill-switch do cliente + cadeia A em DEV | F4 | ~650 *(era ~500; +pré-etapa de packs)* |
| F5b | `PLAN_CTX_NOTIFY_CANAIS_AVANCADOS` | Modos avançados do ADR-0006 §2: **ANS** e **Mail Destination própria do tenant** sobre o registry de canal tipado que a F5 deixa pronto + TC-CTX-22 integral. **Gatilho:** primeiro tenant com exigência contratual de canal próprio **ou** instância ANS disponível para teste | F5 | ~250 |
| F6 | `PLAN_CTX_EVIDENCIA` | Extração dual com histórico (P10/P11) + Object Store com prefixo/posse/registry-first (ADR-0008/0009) + quotas + cadeia B em DEV | F3 (fila) ∥ F5 | ~550 |
| F6b | `PLAN_CTX_ARQUIVO_RETENCAO` | **Arquivamento contínuo + retenção longa (§4.6)**: captura do RAW na ingestão + job `ARCHIVE` por janela fechada (manifest+checksum) + invariante archive-before-purge fail-closed + replay/backfill do NDJSON + tier de retenção 365 d vendável + **modo avançado: bucket do próprio cliente via Destination tenant-aware** (TC-CTX-25/26). Absorve a antiga IA-0 (`PLAN_CTX_EXTRACAO_CADENCIA`) — o corpus de ML passa a ser subproduto do arquivo | F6 (toca o fecho do SCAN da F4) | ~450 |
| F7 | `PLAN_CTX_UI_WORKZONE` | Shell: HTML5 repo + content provider CDM + apps FE (regras c/ versões, runs, extrações) + freestyle (wizard c/ pack, primeira varredura imediata) + fallback standalone | F5+F6 | ~700 (front) |
| F8a | `PLAN_CTX_GTM_STORE` | **Fundação medida do comercial (2026-08-19):** o `plan` da assinatura passa a decidir a cota do tier gratuito e o piso de cadência no caminho de escrita (`MAX_SOURCES`/`MIN_SCAN_MINUTES` ganham call site); metering completo de plataforma (`scanRuns`, `ingestedEvents`) + repasse do `AUDIT_TRAIL` (P15); mudança de plano vale sem reprovisionar. TC-CTX-19 | F7 | ~450 · **EXECUTADA E VALIDADA EM RUNTIME em 2026-08-19** — par em [`done/PLAN_CTX_GTM_STORE.md`](done/PLAN_CTX_GTM_STORE.md): cota do gratuito, piso por tier (fecha a `DT-CTX-TIER-FLOOR-01`), upgrade sem reprovisionar e as 5 métricas com valor real no DEV (inclusive `auditRecords` via emissão real ao ALS — a `DT-VALIDATION-RUNTIME-PENDING-05` fechou no mesmo dia, com o defeito da outbox corrigido) |
| F8b | [`PLAN_CTX_CREDITO_CONSUMO`](done/PLAN_CTX_CREDITO_CONSUMO.md) | **A camada comercial da [ADR-0021](../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md):** tabela de **pesos por operação versionada e auditável**, saldo, teto por tenant configurável, projeção de esgotamento e a ordem de degradação do [ADR-0011](../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md) §4 (IA cai primeiro, depois cadência; coleta e trilha nunca param) | **F8a** (os contadores que ela soma) | ~500 · **EXECUTADA E VALIDADA EM RUNTIME em 2026-08-19** — pesos v1, ledger de concessões, extrato derivado, teto do cliente e degradação provados no DEV (o worker real aplicou o fator 4 sozinho); coleta e trilha nunca param (TC-CRD-9 proibitivo) |
| F8c | — (sem código) | **Atos externos do operador, pós-gate (§7.6 do ROTEIRO):** publicação no Business Accelerator Hub, certificação ICC, listagem na SAP Store, tenant demo e material de onboarding | F8b | — |
| — | **Trilho de IA** | Fases IA-F0..IA-F8 (§11.6) em paralelo, com dependências remapeadas para F2/F5/F6/F7 | — | — |
| Final | — | Rodada de validação completa vs baseline de F0 (suítes + lints nos 2 repos) | F8 | — |

**Estado de execução (2026-08-21):** o trilho principal está **executado até a F8b** (F8a `GTM_STORE` e F8b `CREDITO_CONSUMO` validadas em runtime no DEV em 2026-08-19/20 — pares em `done/`), e a **onda do motor tem M1 e M2 EXECUTADAS**: [`done/PLAN_CTX_MOTOR_DSL.md`](done/PLAN_CTX_MOTOR_DSL.md) materializou a [ADR-0033](../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) (**Aceita**, reescrita atemporal) — árvore `when` do Sentinel por cópia adaptada com validação na escrita, modo v1 congelado (snapshotHash da baseline provado idêntico por SQL no DEV pós-upgrade) e catálogo `listRuleAttributes` gerado do normalizador; cadeia completa no DEV incluindo achado real por matriz ativa casando por árvore. Aberto em `docs/work/`: **F4b** (`PLAN_CTX_INGESTAO_S4_PUSH`, parcial — represada pela `DT-CTX-EM-CONTRACT-01`). A **M2** ([done/PLAN_CTX_MOTOR_VOCABULARIO.md](done/PLAN_CTX_MOTOR_VOCABULARIO.md)) materializou a [ADR-0034](../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md) (**Aceita**): vocabulário de 12 → 26 chaves no AUDITLOG + porta push no mesmo regime, catálogo união de 30 bilíngue, dado pessoal declarado no catálogo e anotado no modelo — 32 das 56 regras do corpus de referência tornam-se portáveis. A **M3** ([done/PLAN_CTX_MOTOR_AGREGACAO.md](done/PLAN_CTX_MOTOR_AGREGACAO.md)) materializou a [ADR-0035](../architecture/adr/ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md) (**Aceita**): regra de limiar com janela fixa ancorada na época sobre o instante do evento, estado persistido em `AggregateStates` e disparo único arbitrado por escrita condicional no banco — validado em runtime no DEV (rajada repartida entre execuções, evento atrasado de replay, distintos somando sob concorrência). Duas revisões adversariais acharam 7 defeitos com a suíte verde, 3 deles dentro das correções da primeira; um oitavo só apareceu em HANA (NCLOB não é comparável) e virou guarda executável. A frente **M-EXA** ([done/PLAN_CTX_MOTOR_CONTAGEM_EXATA.md](done/PLAN_CTX_MOTOR_CONTAGEM_EXATA.md)), derivada da revisão adversarial da M3, materializou a [ADR-0036](../architecture/adr/ADR-0036-contagem-exactly-once-livro-de-contribuicoes.md) e **fechou a `DT-CTX-CLASSIFY-EVENT-LEASE-01`**: a contagem de agregação virou exactly-once por livro de contribuições, com decisão por travessia e exclusão mútua por fonte como otimização — validado em runtime no DEV com duas transações paralelas sobre os mesmos pendentes. A **M5** ([done/PLAN_CTX_MOTOR_PORTE_REGRAS.md](done/PLAN_CTX_MOTOR_PORTE_REGRAS.md)) deu ao motor o seu **primeiro consumidor de conteúdo**: o pack `btp-auditlog-corpus` com **32 regras** portadas por cópia adaptada com fonte citada (28 de evento + 4 de limiar), re-derivadas por script sobre o corpus de referência e traduzidas por rename mecânico contra a tabela da M2. A frente **não era só conteúdo**: o caminho do pack recusava regra em modo árvore no `assertValid` e **descartava a árvore no install em silêncio** (regra de agregação instalava inerte), e o gate de vocabulário da [ADR-0034](../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md) **não cobria a folha** do `when` — chave inexistente era aceita em todos os call sites e a regra nunca casava nada. Entrou junto a diretriz do operador **1 matriz baseline por tipo de conector**: coluna `RuleMatrices.connectorType` herdada do pack, com filtro que só pula quando ambos os lados são conhecidos e diferem. Fechou a **`DT-CTX-REVERT-PACK-GUARD-01`** pela decisão do operador (reverter regra de pack conta como customização) e, no mesmo ato, um defeito medido: o revert não gravava `definition` e a reversão de regra de árvore se desfazia no `publishMatrix` seguinte. No DEV: 32 regras sem nenhuma inerte, 4 snapshots com bloco `aggregate`, rajada real produzindo achado com livro de 12 contribuições, e 0 matrizes elegíveis numa fonte de outro conector. Frente restante do motor: **M4** (construtor visual — dona da `DT-CTX-RULES-DOTPATH-HELP-01`); da F8 resta a **F8c** (atos do operador, pós-gate §7.6).

**Estado de execução (2026-08-19):** o trilho principal está **executado até a F7** — 23 pares em [`done/`](done/), incluindo F6b (`PLAN_CTX_ARQUIVO_RETENCAO`, arquivamento contínuo validado em runtime no DEV: 8 janelas arquivadas pela política, os dois portões do archive-before-purge no worker real e replay restaurando a janela). Abertos em `docs/work/`: **F4b** (`PLAN_CTX_INGESTAO_S4_PUSH`, parcial — represada pela `DT-CTX-EM-CONTRACT-01`, sem instância de Event Mesh nem S/4 ativo) e **M1** (`PLAN_CTX_MOTOR_DSL`, Status Planejamento, aguarda aprovação). **Próxima frente do trilho principal: F8a** (`PLAN_CTX_GTM_STORE`) — PLAN derivado em 2026-08-19, Status Planejamento. **Decisão de portfólio registrada (2026-08-19):** a F8 do §8 original (~300 L) foi recortada em **F8a/F8b/F8c** porque o charter do ROTEIRO §4.9 é anterior à **ADR-0021** (aceita em 2026-08-08) e conflita com ela: o charter descreve tiers com limites como modelo comercial, a ADR decidiu **crédito** como moeda única e limitador de capacidade, com limites de contagem descartados como mecanismo de preço em plano pago. F8a entrega o que a ADR **pressupõe** (medição completa + a cota do tier gratuito, que a própria ADR autoriza como funil) e F8b entrega a camada de crédito — não se precifica o que não se mede. O **trilho de IA continua bloqueado na IA-F0**: `cf marketplace` não lista a oferta `aicore` nesta subaccount (medido em 2026-08-19), então o contador `aiTokens` do §167 nasce com ela, não com a F8a. O detalhe por frente vive no [ROTEIRO](../ROTEIRO_IMPLEMENTACAO.md) §4.

<details><summary>Estado anterior (2026-08-09) — histórico</summary>

**Estado de execução (2026-08-09):** a **F6 (`PLAN_CTX_EVIDENCIA`) está EXECUTADA E VALIDADA EM RUNTIME** — par arquivado em [`done/PLAN_CTX_EVIDENCIA.md`](done/PLAN_CTX_EVIDENCIA.md) / [`done/PROMPT_CTX_EVIDENCIA.md`](done/PROMPT_CTX_EVIDENCIA.md). A **cadeia B** foi observada ponta a ponta no DEV (porta 3 do DoD): extração `COMPLETED` → 2 objetos sob o prefixo do tenant → download real com bytes conferindo e trilha em `ObjectAccessLog` → segunda execução sem sobrescrever → janitor expirando e `getDownloadUrl` em `410`. Próxima frente do trilho principal: **F7** (`PLAN_CTX_UI_WORKZONE`) — par derivado em 2026-08-09 ([PLAN](done/PLAN_CTX_UI_WORKZONE.md), Status: Planejamento, aguarda aprovação). Decisão de portfólio registrada no PLAN: estimativa ~2.200–2.800 L (acima do alvo §6), executada como frente única em ETAPAs estanques (precedente: matrizes); escopo reconciliado com ADR-0024/0025/0026 (app de matrizes é o centro; wizard cria/ativa MATRIZ) e com o invariante 11 (painel do copiloto NÃO nasce na F7 — IA-F1 o cria com conteúdo). Revisão do operador (2026-08-09, incorporada): visibilidade operacional de jobs é requisito (projeção read-only `JobRuns` + visão Execuções no `ctx-runs` — análogo do `ops_classification`); launchpad em blocos (Configuração · Operações; Relatórios nasce com a Analyze); **editores `ctx-matrices`/`ctx-rules` são freestyle por HARVEST de `admin_matrix`/`admin_rules`** (maduros; FE fica nos canônicos) — o §1.5-⑧ deixa de ser "zero FE, só receita": os dois editores entram no catálogo como cópia adaptada. Segunda rodada (2026-08-10): **ADR-0027 (Proposta)** — Sistemas como âncora lógica OPCIONAL de fontes (`Systems` + `Sources.system` NULL-ável, schema aditivo) + catálogo built-in de tipos de sistema (fontes recomendadas por tipo com `availability` e guias SAP, regime ADR-0022) — pré-etapa da F7; wizard vira sistema-first; identificador estável para a camada de IA (Analyze/Copilot) desde já. O detalhe por frente vive no [ROTEIRO](../ROTEIRO_IMPLEMENTACAO.md) §4.

</details>

**Por que esta decomposição** (§6.1 do guia): F1 é o foundation (SaaS/mtxs — risco R2/R11 concentrado); F2 é o coração de domínio (modelo+motor) que todas consomem; F3 isola a mecânica de fila (P10) antes de qualquer consumidor; F4–F6 são regiões disjuntas sobre F3; F7 consome os contratos estáveis; F8 é gate externo. **Decomposição rejeitada — retomar o baseline de porte:** registrada e abandonada na Revisão 5 (histórico no rodapé); **rejeitado também** 1 PLAN gigante (>4.000 linhas, sem paralelismo e sem revisão humana viável).

---

## 9. Frontend — resumo master (UX integral em F7)

| Campo | Valor |
|---|---|
| **Entrada principal** | **Work Zone do cliente** (content provider, CDM, navegação por intenção); fallback: entry point standalone no subscribe (P16) |
| **Apps FE (OData V4 + annotations)** | `ctx_rules` (lista/objeto com **histórico de versões, simulação e reversão** — P9), `ctx_runs` (execuções + entregas + extrações, filtros server-side), gestão de fontes |
| **Freestyle** | Wizard de onboarding (fonte → destinatários → cadência → **content pack**) com primeira varredura imediata; painel do copiloto (IA-F1) |
| **Roles** | `Viewer`/`Admin`/`TenantAdmin` + escopos `AI.Read`/`AI.Author`/`AI.Activate` (§11.2), mapeados por grupos IAS (P14); matriz papel→operações definida em F7; UI nunca é barreira (L10) |
| **Padrões** | Horizon, i18n e a11y por construção nos FE; manifests com `semanticObject`/inbounds desde o esqueleto |
| **Progressividade (diretriz do operador, 2026-08-08)** | Campos TÉCNICOS (dedup/cooldown, overrides por vínculo, `firstMatchWins`, `sortOrder`, tokens de template…) ficam **ocultos por padrão** — o produto funciona com os defaults sugeridos sem o cliente tocá-los; a personalização vive atrás de um "modo avançado"/expander, e **cada campo técnico exposto carrega ajuda `?`** (explicação user-friendly do efeito, sem jargão). Modificar continua permitido; entender não pode ser pré-requisito de usar |

---

## 10. Roadmap IA + GTM (fases pós-MVP; cada uma um PLAN)

**Preparação embutida no MVP:** corpus raw da extração (NDJSON por execução, tier próprio de retenção — coexistência com grounding ratificada: grounding indexa conhecimento estável para citação, o corpus alimenta treino supervisionado); `Findings.evaluatedAttributes` como rótulo; `UpsertSimpleRule`+dry-run e `RuleOpsService` como contratos estáveis; particionamento por container + prefixo com posse verificada. *(Revisão 8: o corpus passa a nascer do arquivo contínuo da F6b — §4.6.)* **Linha vermelha do treino (Revisão 8):** modelo treinado **por tenant, só com os dados daquele tenant**; agregação cross-tenant de dado cru **nunca**, salvo opt-in contratual explícito — este seria o único cenário que fere o isolamento do produto. Tier corpus é desabilitável (TC-CTX-20 = opt-out natural) e o dado passa por **pseudonimização antes do treino** (o conceito do Redactor do §11.1 estendido ao corpus).

| Eixo | PLANs | Entrega | Stack |
|---|---|---|---|
| Fundação, geração e consulta | IA-F0..IA-F3 (§11.6) | AI Core ponta a ponta, copiloto embutido, sumarização/narrativa com grounding da biblioteca regulatória, ficha técnica de IA, consulta NL validada, motor de simulação | AI Core **Extended** + Orchestration + GenAI Hub |
| Agência governada | IA-F4..IA-F6 (§11.6) | Change Gate, `AiRuleChangeLog` append-only, baseline protegida, autoria/roteamento/supressão e ativação por agente sob `AI.Activate` | AI Core + XSUAA |
| ML sobre corpus (**após IA-F3 e F6b**) | `PLAN_CTX_IA_SUGESTOES` *(a antiga IA-0 `PLAN_CTX_EXTRACAO_CADENCIA` foi **absorvida pela F6b** — Revisão 8, §4.6/§8: o arquivo contínuo é quem produz o corpus)* | Sugestão de regras por tenant treinada no corpus do arquivo (pseudonimizado; linha vermelha acima), aplicada como rascunho pelo agente (classe aditiva) | SAP AI Core (batch por tenant) |
| **Canais de agente** (sobre o motor, nunca no lugar dele — ADR-0037) | IA-F7..IA-F8 (§11.6) | Endpoint A2A/BYOA do produto + registro no catálogo de agentes da SAP; skills + agente no Joule Studio (projeto versionado, destination OAuth2 CC); servidor MCP com recorte conservador | A2A / Joule Studio / MCP |
| GTM | =F8 | Certificação (framework ICC novo, Q3/2026), listagem Store (track Build), metering nos três contadores, demo tenant | PartnerEdge / Store |

**Ordem inegociável:** simulação (IA-F3) antes da governança (IA-F4), governança antes de qualquer escrita agêntica (IA-F5+); **canais por último** — motor antes de canal (ADR-0037 regra 6), com o Joule também dependendo de produto estável e da GA da geração nova do Joule Studio.

---

## 11. Camada de IA — arquitetura, governança e fases (→ ADR-0010..0012)

IA como funcionalidade principal (P6), sob a fronteira de P12: **geração** (explicar, correlacionar, priorizar, redigir) e **agência** (criar, editar, ativar, operar) — a agência existe **só dentro do próprio produto**, jamais sobre sistema conectado.

### 11.1 Componentes

| Componente | Natureza | Contrato |
|---|---|---|
| `AiAssistService` (CAP) | Geração, **sem efeito de estado** | Serviço **apartado**: nenhuma entidade/projeção com escrita — o apartamento torna o limite verificável em revisão de código (checklist §7) |
| `RuleOpsService` (CAP) | **Agêntico** — escreve **apenas** em configuração do produto (regras/versões, roteamento, supressão) e **opera jobs do próprio produto** (P12) | **Sem** projeção/associação sobre conector, credencial ou objeto de sistema conectado; a separação permite conceder leitura sem autoria e auditar caminhos separadamente |
| **Change Gate** | Interceptador **obrigatório** de toda operação do `RuleOpsService` | Imposto **no handler CAP**, não por convenção; o mesmo gate para toda origem (UI, chat, Joule, **agente externo via A2A**, MCP) — lista aberta: canal novo herda o gate, nunca reabre a fronteira (ADR-0037 regra 7) |
| Context Builder | **Determinístico, sem IA** | Identificador de achado → objeto normalizado (evidências, regra/versão, fonte, histórico correlato) em **campos tipados**; limite explícito de evidências com seleção determinística; **só esse objeto vira prompt** |
| Redactor | Pseudonimização **antes da inferência** | Usuário, hostname, endereço, chave, token, nome próprio — **em adição** ao data masking do Orchestration |
| Prompt Registry | Templates versionados, id imutável | Artefatos no repositório; concatenação livre em runtime é proibida |
| Trace Store | `AiTraces` (§2.2) | prompt_id/version, model_id/version, context_hash, masking_profile, output, anchors[], user, timestamp — "como este texto foi produzido" |
| Change log | `AiRuleChangeLog` (§2.2) | Append-only **estrutural** (trigger HDI); autor humano+agente, justificativa, estados antes/depois, simulação, aprovação — "quem mudou o que o sistema detecta" |

### 11.2 Escopos (XSUAA)

**`AI.Read`** (geração/leitura) · **`AI.Author`** (rascunho e simulação) · **`AI.Activate`** (ativação/desativação/supressão) — **nunca colapsados**. O agente executa sempre no contexto de um usuário e **herda o escopo dele**; não existe identidade técnica de agente com privilégio próprio.

### 11.3 Consumo de IA

Sempre via **Orchestration** do AI Core (templating, masking, grounding, content filtering, fallback) — nunca endpoint direto; política de modelo **por operação** no Orchestration. Ressalvas verificadas: fallback é sequencial e **não** dispara em content-filter hit (tratamento no app, R14); não existe model routing gerenciado. **Hospedagem MAV é o padrão** (AI Core **Extended** na conta MAV; onboarding sem pré-requisito de IA no cliente); BYO AI Core = exceção contratada (jurisdição), mesmo código. **Resource group por tenant** criado por AI API no onSubscribe e tratado no onUnsubscribe; teto de 50 RG (R12) com marco de cota no tenant nº 35. **Token medido** em `AiConsumptionCounters` com teto por assinatura, alerta e degradação previsível (grupo geração → cache; grupo interativo → indisponível com mensagem própria). Cache de explicação por `finding + prompt_version`, invalidado quando a evidência muda; geração sob demanda, nunca na detecção.

### 11.4 Governança das ações agênticas (Change Gate; → ADR-0010)

**Premissa de risco:** em detecção, a ação perigosa não é criar — é **deixar de detectar** (regra ruim = ruído visível; desativação/afrouxamento/supressão = silêncio invisível). Governança assimétrica:

| Classe | Exemplos | Regime |
|---|---|---|
| **Aditiva** | criar rascunho, simular, propor consolidação; operar job do produto (reexecutar varredura, repetir extração — dentro de quota) | Executa **direto**, com registro |
| **Modificadora** | editar regra ativa, ajustar roteamento; **cancelar job em execução** | **Simulação obrigatória** + `AI.Activate` |
| **Redutora** | desativar, afrouxar limiar, suprimir, excluir | Simulação obrigatória + `AI.Activate` + prazo de validade + **entrada destacada** no change log. **Sem segunda pessoa** *(decisão do operador: sistema compacto e backfillável — P3 garante reprocessamento; P9 garante reversão em 1 passo)* |

**Três pilares incondicionais** (substituem a segregação de funções): (1) **baseline protegida** — regras de exigência normativa (flag herdada do content pack) **nunca operáveis por agente**, só humano com justificativa e destaque no relatório de conformidade; (2) **append-only estrutural** do `AiRuleChangeLog` — trigger HDI rejeita `UPDATE`/`DELETE` (TC-CTX-24c): sem isso o contexto do tenant poderia apagar o registro da própria ação; (3) **ALS como cópia load-bearing** — a trilha que o admin do tenant não alcança (P15). Demais mecanismos: simulação contra janela histórica (com a lista de achados que deixariam de existir, em desativação); prazo de validade com queda automática em toda supressão; versionamento/reversão nativos (P9); limites de taxa por agente/janela. **Prompt injection** (o produto ingere log de terceiros por construção): conteúdo de evento é **dado**, nunca instrução; ação agêntica exige turno de usuário autenticado; gate único para toda origem. **Escrita nunca por consulta gerada** — só operação tipada do `RuleOpsService` validada contra o modelo CAP.

### 11.5 Dados e canais de agente — A2A, Joule e MCP (→ ADR-0012, ADR-0037)

**Dados.** Vector store = **grounding gerenciado do Orchestration** (HANA Vector Engine dentro do serviço), alimentado via Vector API; vetorizar só conhecimento estável (biblioteca regulatória, catálogo de regras com racional, runbooks); **não** vetorizar eventos brutos, achados abertos, evidência. Consulta NL = consulta estruturada com whitelist/limites/timeout e leitura-somente; falha de validação = recusa.

**Princípio dos canais (ADR-0037).** O motor embarcado é o produto; Joule, catálogo de agentes da SAP e agentes do cliente são **canal** sobre ele. Três consequências que travam o desenho: (a) **paridade** — nenhuma capacidade nasce exclusiva de canal, o canal expõe recorte do que o motor já faz; (b) **independência de entitlement** — o produto é integral para quem não licencia Joule, e nenhuma feature pode exigi-lo; (c) **sem fork** — canal é adaptador de superfície sobre os mesmos serviços, com o Change Gate do §11.4 valendo para toda origem.

**A2A / BYOA (canal primário do ecossistema).** O padrão que a SAP publica para parceiro pro-code é *Bring Your Own Agent*: o agente do parceiro roda na infra do parceiro, com o modelo do parceiro, expõe um **endpoint A2A** e é orquestrado de fora pelo Joule — ou seja, o motor embarcado é o que o caminho oficial pressupõe, não um desvio dele. Contrato a respeitar na IA-F7, **a reconferir na fonte no início da frente** (parâmetro de plataforma de terceiro, sujeito a mudança): janela síncrona curta (~60 s) para resposta direta, **callback assíncrono** para tarefa longa, e contexto de múltiplos turnos. Sobre esse mesmo endpoint vem o registro no **catálogo de agentes da SAP** (descoberta pelo cliente + governança unificada do lado dele) — custo incremental de superfície, porque reusa o motor. Interoperabilidade multi-vendor pelo mesmo endpoint: agente A2A-compliant de qualquer plataforma (Microsoft Copilot Studio, Google Agentspace, Salesforce Agentforce) alcança o produto sem caminho dedicado.

**Joule.** OpenAPI com granularidade de skill desde IA-F1; instância de Joule é sempre do cliente (entitlement, IAS OIDC — SAML não suportado —, formation, região; P14 cobre a cadeia); copiloto embutido é a linha de base; entregável = projeto versionado (action project, skills, agente) **por export/deploy, sem canal gerenciado de distribuição (fato verificado)** — o catálogo de agentes da SAP é canal de descoberta e governança do *agente*, não mecanismo de distribuição do *projeto Joule Studio*, e não substitui esse export/deploy; Joule Studio com duas gerações (IA-F7 verifica pré-requisitos e o estado do catálogo de agentes na execução).

**MCP.** Expor geração por completo e, do agêntico, só autoria e simulação — ativação/desativação/supressão fora da v1. O recorte é decisão de governança sobre um motor que já faz tudo, não limitação de capacidade (ADR-0037 regra 3).

### 11.6 Fases (cada uma um par PLAN/PROMPT)

| Fase | Entrega | Depende de |
|---|---|---|
| IA-F0 | AI Core (MAV, Extended), RG por tenant nos hooks, destination, `AiConsumptionCounters`, chamada ponta a ponta via Orchestration | F1 |
| IA-F1 | `AiAssistService` + Context Builder + Redactor + Trace Store + explicação de achado no copiloto embutido; OpenAPI com granularidade de skill | **IA-F0** (AI Core/Orchestration ponta a ponta) + F5 (achados) + F7 (UI) *(dependência explicitada na Revisão 5a, apontada pela revisão do roteiro)* |
| IA-F1a | Conteúdo do produto no Work Zone validado para navegação do Joule (content provider já nasce em F7) | F7 |
| IA-F1b | Cadeia IAS OIDC + IPS validada/documentada (P14) | F1 |
| IA-F2 | Sumarização, narrativa de evidência, grounding da biblioteca regulatória, **ficha técnica de IA** | IA-F1 |
| IA-F3 | Consulta NL validada + **motor de simulação** contra janela histórica | IA-F1; F5/F6 (dados) |
| IA-F4 | **Change Gate completo** + `AiRuleChangeLog` (trigger) + baseline protegida + escopos + feed ALS | IA-F3 — *simulação antes da governança* |
| IA-F5 | Autoria de regra, roteamento, supressão com prazo, higiene de catálogo via `RuleOpsService` | IA-F4 — *governança antes de escrita* |
| IA-F6 | Ativação/desativação/supressão por agente (`AI.Activate`; baseline fora do alcance) | IA-F5 |
| IA-F7 | **Endpoint A2A/BYOA do produto** (síncrono + callback assíncrono, multi-turno) sobre as capacidades do motor + **registro no catálogo de agentes da SAP**; skills + agente no **Joule Studio**, empacotamento e guia de onboarding | IA-F2; IA-F1a+IA-F1b |
| IA-F8 | **Servidor MCP** com o recorte do §11.5 | IA-F5 |

---

## 12. Aderência ao padrão SAP (P13)

### 12.1 Estado por área (checklist vivo)

- **Plataforma:** CAP ✓ · **HANA Cloud ✓ (P2)** · **cds-mtxs ✓ (P2)** · saas-registry ✓ · MTA/CF ✓ · CTMS → roadmap (desvio consciente: pipeline MTA direto)
- **Interface:** **Fiori Elements ✓ (P16)** · Horizon/a11y/i18n por construção ✓ · HTML5 App Repository ✓ · **Work Zone content provider desde F7 ✓** · navegação por intenção ✓ · freestyle onde há UX própria (wizard/copiloto)
- **Identidade:** IAS por OIDC ✓ (P14) · **IPS ✓ (P14)** · XSUAA role templates/collections ✓ (+ escopos §11.2)
- **Integração:** Destination ✓ — destinations de FONTE vivem na subaccount do assinante, resolvidas tenant-aware (ADR-0023); **Cloud Connector PROIBIDO** ([ADR-0029](../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) — nenhum túnel para a GA do provider); só o canal central de saída é do provider (ADR-0006) · **Event Mesh ✓ (P8)** — única porta S/4, estilo *clean core*
- **Operação:** **Audit Log Service via `@cap-js/audit-logging` ✓ (P15)** · ANS ✓ (canal) · Job Scheduling ✗ — **desvio consciente mantido**: fila própria (SLA de ~20 min do serviço × piso de 15 min do produto; execuções perdidas descartadas; logs de 15 dias)
- **IA:** **motor embarcado** — AI Core Extended + Orchestration + grounding gerenciado + RG por tenant ✓ (§11, ADR-0037) · **canais** sobre o motor: endpoint A2A/BYOA + catálogo de agentes da SAP e Joule Studio como projeto versionado (IA-F7), MCP (IA-F8) — aditivos, nunca pré-requisito
- **Distribuição:** track Build (~€2.000/ano) + certificação pelo **framework novo do ICC** (Q3/2026; use-case: *"SAP BTP-based, using SAP Business AI, clean core"* — o greenfield atende por construção) + **Business Accelerator Hub** (APIs publicadas) + SAP Store

### 12.2 Desvios registrados (poucos e deliberados)

1. **Scheduler próprio** (Job Orchestration única, P10) em vez do Job Scheduling Service — justificado com números verificados; promessa comercial "pelo menos a cada X".
2. **Object Store com isolamento por prefixo** (ADR-0008) — o container HDI não alcança o bucket; a fronteira lá é prefixo + posse verificada + testes proibitivos.
3. **Capacidade agêntica com escrita** — autonomia sobre o próprio instrumento de detecção com governança documentada (§11.4), e somente leitura nos sistemas observados (P12) por integridade probatória.

---

*PLAN criado em 2026-08-04 (Revisão 0, baseline de recorte/porte do Sentinel) e reescrito em 2026-08-05 (Revisão 5, baseline greenfield). **Aprovado pelo operador em 2026-08-05 (Status: Planejado)** — com a diretriz: `mav-cap-template` como base inicial e `sentinel` como referência de sistema construído. Roteiro operacional das frentes: [`docs/ROTEIRO_IMPLEMENTACAO.md`](../ROTEIRO_IMPLEMENTACAO.md). Próximo passo: derivar F0 (`PLAN_CTX_FUNDACAO`).*

*Revisões 0–4 (2026-08-04/05, histórico do baseline de PORTE, abandonado): R0 criou o master do recorte digest-only sobre PostgreSQL schema-per-tenant; R1 incorporou o worker de extração (correção do operador: EXTRACT é worker paralelo de evidência); R2 foi a rodada adversarial (role por tenant, tabela de corrida do notifier, purge com dono, ciclo F1↔F4b quebrado); R3 incorporou a camada de IA como funcionalidade principal (P12 fronteira Plano A/B, §11, §12) com verificação externa de fatos SAP; R4 fechou o questionário (segunda pessoa dispensada com 3 pilares incondicionais; RG por tenant; FLP próprio com ADR-0013; grounding×corpus; pacote de encerramento; repasse do ALS). As decisões de PRODUTO dessas revisões sobrevivem nesta (P3, P5–P7, P11–P15, §10–§12); as decisões de PORTE foram substituídas.*

*Revisão 5 — 2026-08-05: **pivô greenfield por decisão do operador** (*"mesmo sendo caro criar o sistema dessa forma, é inviável reverter depois; melhor criar tudo do zero da forma que tem mais chances de dar certo — com a SAP e com mercado de forma orgânica"*). Os 7 pontos aceitos: (1) HANA Cloud + cds-mtxs no lugar de PostgreSQL + multitenancy artesanal (ADR-0014 supersede 0003/0004/0005); (2) UI híbrida — Work Zone content provider desde o início + Fiori Elements + freestyle (ADR-0013 reescrito); (3) modelo limpo sem OrgUnits/matrizes (P9/P10 antigas eliminadas; ADR-0015); (4) auditoria via `@cap-js/audit-logging` + `@PersonalData` em região com ALS premium (P15, ADR-0018); (5) porta de eventos push via Event Mesh (P8, ADR-0017); (6) crescimento orgânico como requisito de engenharia — content packs, primeira varredura imediata, trial, Business Accelerator Hub (P7); (7) Job Orchestration única com política fora da fila (P10, ADR-0016 — o operador registrou como falha da origem o acoplamento regra-de-negócio×fila: "um export por destination, execução que sobrescreve, delta 1×/dia"). O Sentinel passa a referência: lições L1–L10 (§1.4) viram requisitos testáveis (TC-CTX-11). Portfólio F0–F8 renumerado para o greenfield; trilho IA-F* mantido com dependências remapeadas.*

*Revisão 7 — 2026-08-08 (diretrizes do operador na revisão da F4): (1) **harvest seletivo do Sentinel** — três varreduras completas (conectores/libs, workers/subsistemas, shell UI5) inventariaram os ativos testados e validados reaproveitáveis; nasce a **§1.5** (regras do harvest + inventário por pacote ①–⑧ + anti-catálogo), P1 emendada (greenfield de arquitetura, harvest de ativos) e a linha 12 do mapa de repos reconciliada — o invariante `grep "sentinel/"` → 0 permanece; (2) **split F4/F4b**: a F4 entrega a arquitetura de ingestão + `AUDITLOG` fim-a-fim; `S4_PRIVATE` + Event Mesh viram **F4b** (`PLAN_CTX_INGESTAO_S4_PUSH`, linha própria no §8 com gatilho conferível) — garantia registrada de que Event Mesh + S/4HANA seguem no portfólio para implementação futura; (3) **extensibilidade de fonte como requisito de arquitetura** (§3.3): fonte nova = `MAV.connectorType` novo + conector no registry + mapper no Normalize, sem tocar o pipeline — SuccessFactors/Ariba nomeados como exemplos sem base no catálogo. Revisão 6 (2026-08-07) foi a nota de minimalismo do §2, registrada inline.*

*Revisão 9 — 2026-08-10 (diretriz do operador, análise de compliance do modelo de distribuição): **escopo multitenant-only + proibição de túnel** ([ADR-0029](../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md), Proposta). Fundamento: no partner-managed (SAP Store/PartnerEdge Build) a subaccount do assinante vive DENTRO da GA da MAV — assinatura cross-GA não existe no saas-registry — e a promessa de custódia do ADR-0023 só é integral em GA do próprio cliente; um túnel de Cloud Connector terminaria em território do provider e credencial de ERP ficaria sob posse última da MAV, combinação vetada por compliance de empresa regulada. Decisões: (1) Cloud Connector **proibido** para todo conector/fonte/canal, sem exceção opt-in; (2) `S4_PRIVATE` **removido** do portfólio (→ anti-catálogo §1.5; o conector permanece no Sentinel) e **S/4 exclusivamente via Event Mesh** — F4b reescopada Event-Mesh-only (~300L, gatilho sem Cloud Connector); (3) **F4c reescopada** (decisão do operador na mesma data): morre o conector `SCC_MONITOR`, ficam o registry de leitores e o watchdog de silêncio de fonte (harvest §1.5-⑥), ADR-0028 permanece Proposta até existir fonte de estado sem túnel; (4) catálogo do ADR-0027 sem `CLOUD_CONNECTOR`/`S4_PRIVATE`, SF/Ariba fora do catálogo público; `CALM` promovido a substituto parcial da visão S/4 (gatilho: tenant Cloud ALM p/ DEV); (5) **a variante dedicada/instalável na GA do cliente NÃO é o CTX** — será o Sentinel da MAV ou projeto apartado sob demanda. Emendas: P3 (motivação do piso 10), P8, §1.5-①/anti-catálogo, §2.2 `Sources`, §3.3, §3.6, §8 (F4b), R5, §12.1.*

*Revisão 10 — 2026-08-24 (diretriz do operador, após estudo do Joule, AI Core e do catálogo de agentes da SAP): **posicionamento de IA travado como premissa — motor embarcado é o produto, canal de agente é distribuição** ([ADR-0037](../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md), Aceita). A dúvida que originou a revisão: se a SAP empurra o catálogo de agentes como caminho de mercado, a IA embarcada do CTX iria contra a corrente? **Não** — o padrão que a própria SAP publica para parceiro pro-code é o **BYOA via A2A**: o agente do parceiro roda na infra do parceiro, com o modelo do parceiro, expõe endpoint A2A e é orquestrado de fora pelo Joule; o catálogo de agentes é camada de descoberta e governança, não de inteligência. Some-se o argumento próprio do CTX: o valor é um motor que vigia 24/7 em segundo plano, e copiloto é request/response — "CTX Joule-only" não existiria como produto. Decisões: (1) nasce a premissa **P17** (§0) com paridade de capacidade, independência de entitlement, proibição de fork por canal e ordem motor→canal; (2) **§11.5 reescrita** como "Dados e canais de agente" — entra o contrato A2A/BYOA (janela síncrona ~60 s, callback assíncrono, multi-turno — parâmetros de plataforma de terceiro, marcados para reconferência na fonte no início da IA-F7), o registro no catálogo de agentes da SAP e a interoperabilidade multi-vendor pelo mesmo endpoint. **O fato verificado de que o projeto Joule Studio não tem canal gerenciado de distribuição permanece**: o catálogo de agentes é descoberta e governança do *agente*, não distribuição do *projeto*, e as duas coisas coexistem sem se contradizer — a elegibilidade e a mecânica comercial do catálogo seguem desconhecidas e estão abertas como P11 no GTM; (3) **IA-F7 reescopada** (§11.6): o endpoint A2A do produto + registro no catálogo passam a ser a entrega principal da fase, com as skills do Joule Studio junto; (4) emendas de redação em §10 (linha "Canais de agente" e ordem inegociável), §11.1 (origem A2A no Change Gate) e §12.1 (motor × canais). Sem impacto em modelo de dados, fila, ingestão ou UI.*

*Revisão 8 — 2026-08-08 (diretriz do operador, mesma sessão): **arquivamento contínuo + retenção longa como funcionalidade de produto** — motivação de conformidade (fontes retêm 7/90/365 d; auditorias exigem 365 d; HANA é caro para isso). Nasce a frente **F6b (`PLAN_CTX_ARQUIVO_RETENCAO`)** com as decisões travadas na **§4.6**: RAW capturado NA INGESTÃO (achado técnico: `Events` não guarda payload cru — exportar "antes de excluir do HANA" é impossível na ordem ingênua), invariante **archive-before-purge fail-closed**, manifest+checksum idempotente por janela, replay/backfill (torna o "backfillável" da P3 real além da retenção da fonte), tier 365 d vendável (P7) e **modo avançado aprovado pelo operador: Object Store do próprio cliente** via Destination na subaccount do assinante (custódia e revogação do cliente; provider nunca custodia a chave, uso transitório por job; configuração manual do admin do cliente validada pelo wizard — fora do SaaS Registry). IA-0 (`PLAN_CTX_EXTRACAO_CADENCIA`) absorvida pela F6b; o corpus de ML vira subproduto do arquivo, com **linha vermelha registrada no §10**: treino por tenant com dados do próprio tenant, agregação cross-tenant de dado cru só com opt-in contratual; pseudonimização antes do treino. Novos: TC-CTX-25/26, R16/R17, item de checklist archive-before-purge.*
