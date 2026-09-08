# PLAN — Matrizes de regras como unidade de ativação (implementação do ADR-0024, modelo do Sentinel)

**TL;DR:** Reintroduzir a camada de matrizes no motor — a MATRIZ (conjunto nomeado de regras) passa a ser o que se ativa, versiona, publica, vincula a fontes e aparece em relatório; a regra vira definição de catálogo, inerte fora de matriz publicada e ativa. Espelho do modelo provado do Sentinel (`RuleMatrices`/`MatrixRules`/`MatrixVersions`/`DestinationMatrices`, snapshot-only), adaptado: sem orgUnit (container = tenant), liveness lida ao vivo, "sem vínculo de fonte = todas". Packs instalam COMO matriz gerenciada; `ContentPacks.enabled`/`setPackEnabled`/`copyContentPack`/`RuleSources` morrem. Fecha a DT-CTX-ATIVACAO-UNIDADE-01 (opção A, escolhida pelo operador).
**Status:** Executado
> ✅ **EXECUTADO E VALIDADO EM RUNTIME — 2026-08-09** (par: [PROMPT_CTX_MATRIZES](PROMPT_CTX_MATRIZES.md))
>
> **Entregue:** o modelo de matrizes do Sentinel, adaptado — 6 entidades novas, `RuleSources`/`NotificationTargets` extintas, classifier avaliando por matriz sobre o snapshot com interruptores ao vivo, ciclo editorial completo (publicar ≠ ativar, discard, rollback, cópia inerte), pack instalando como matriz gerenciada **inativa** com migração automática, notificação **por matriz** e template MANAGED/CUSTOM (ADR-0025). `npm test` **17 suítes / 0 fail**; no DEV us10-001 os 5 elos da §5.2 fecharam verdes (migração automática → dormência → ativação com trilha → e-mail real por matriz com messageId verdadeiro → cópia inerte + guards + hash do snapshot).
>
> **O que a execução ensinou:** a revisão adversarial (3 lentes) achou **15 defeitos**, todos reproduzidos por probe antes de qualquer correção e 14 corrigidos. Quatro merecem memória: (a) `firstMatchWins` era lido AO VIVO — um rascunho silenciava detecção sem ninguém publicar, e o valor congelado em `MatrixVersions` não era lido por ninguém; (b) **a máquina de estados e a trilha eram graváveis por PATCH comum** — dava para forjar `activeChangedBy` e `publishedVersion`, contornando as actions que existem justamente para registrar quem fez o quê; (c) `origin` era gravável e **desligava o próprio guard** de composição (o discriminador do guard estava fora da deny-list que ele protegia); (d) `notifyOverride` só armava cooldown e era ignorado na entrega. A lição transversal: **guard por deny-list de campos precisa incluir o campo que o discrimina** — senão ele se desarma sozinho.
>
> **Resíduo:** `DT-CTX-COOLDOWN-MATRIZ-01` — o cooldown continua `(regra, fonte)` e atravessa matrizes, suprimindo o achado do outro público; decisão de produto registrada com as duas saídas.

**Dependências:** [ADR-0024](../../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) (Aceita — a lei deste PLAN; substitui o ADR-0015) · [ADR-0022](../../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) (conteúdo managed imutável, estado operacional do cliente preservado — inalterado) · referência de implementação: `sentinel/db/schema.cds:44-160,346-385`, `sentinel/srv/lib/apply-rules-service-handlers.js:1583-1900` (publish/discard/rollback), `sentinel/srv/lib/matrix-resolver.js:30-70` e `sentinel/srv/lib/rule-snapshot-loader.js` (consumo runtime) — leitura obrigatória (harvest §1.5; import cross-repo proibido) · Onda de correção arquivada (`done/PROMPT_CTX_CORRECAO_ARQUITETURA.md`) — partes de pack-ativação são substituídas AQUI.
**Escopo:** Schema (6 entidades novas; 4 alteradas; 2 removidas) | Motor (classifier snapshot-based) | Service (ciclo draft→publish→active + guards) | Pack-sync (instala/sincroniza matriz gerenciada; migração automática) | Testes | Docs/API | Runtime DEV (deploy pelo agente + migração + cadeia). **Sem** UI (F7 herda o modelo) e **sem** realtime/canais por matriz (F5b).
**Arquivos afetados:**
- `db/schema.cds` — + `RuleMatrices`, `MatrixRules`, `MatrixVersions`, `MatrixSources`, `MatrixNotificationTargets`, `NotificationTemplates`; `Findings` + `matrix` (dedup `(event, rule, matrix)`); `Notifications` + `matrix`; `NotificationSettings` + `templateMode`; `ContentPacks` perde `enabled/origin/trilha` e ganha `matrix`; **remove `RuleSources` e `NotificationTargets`**
- `srv/lib/matrices.js` — **NOVO**: snapshot builder puro (+ hash SHA-256) compartilhado por service/pack-sync/testes
- `srv/lib/classifier.js` — avaliação por matrizes ativas+publicadas (snapshot de conteúdo; liveness ao vivo; firstMatchWins; overrides)
- `srv/lib/pack-sync.js`, `srv/lib/content-packs.js` — pack instala/sincroniza a matriz gerenciada (nascendo INATIVA); auto-cria matriz faltante (migração); sync do template MANAGED
- `srv/lib/notify/digest.js`, `srv/lib/notify/renderer.js`, `srv/templates/digest-email.v1.0.0.html` (novo) — digest POR matriz + renderer com template MANAGED/CUSTOM (P10/P11)
- `srv/service.cds`/`service.js` — CRUD de matrizes/vínculos + `publishMatrix`/`discardDraft`/`rollbackMatrix`/`setMatrixActive`/`copyMatrix`; **remove `copyContentPack`/`setPackEnabled`**; guards (draft-flip, MAV composition, baseline)
- `srv/lib/errors.js` — `matrix_version_not_found`, `matrix_version_conflict`, `template_managed_immutable`, `template_invalid` (novos; NÃO existe `matrix_baseline_protected` — P3)
- `test/integration/test-rule-motor.js`, `test-classifier.js`, `test-notify-pipeline.js`, `test/lib/test-pack-sync.js` — reescritos na parte de ativação; `test/lib/test-matrices.js` **NOVO**
- `docs/api/01_Motor_de_Regras.md`, `03_Classificacao_e_Notificacao.md`, coleções `.http`, `AGENTS.md` (feito), master/ROTEIRO — linguagem de matrizes

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **ADR-0024 é a lei**: matriz = unidade de ativação; regra fora de matriz publicada+ativa NÃO é avaliada ("copiar uma regra não gera conteúdo" — operador); publicar ≠ ativar; snapshot-only para CONTEÚDO; liveness (`active`/`enabled`) ao vivo | O classifier deixa de ler `Rules→RuleVersions` diretamente: lê `MatrixVersions.snapshotRules` das matrizes elegíveis e filtra pelos flags vivos |
| P2 | **"O mais parecido possível com o Sentinel"** (operador): mesmos nomes de entidade/campos-chave (`active`, `status`, `publishedVersion/draftVersion`, `firstMatchWins`, `sortOrder`, overrides por vínculo, `snapshotRules`+`snapshotHash`, `processingOrder`), mesma semântica (dormente sem publicação; draft avalia a última publicada; discard RESTAURA o snapshot; rollback republica versão antiga como versão nova) | Divergências são só as 4 do ADR (sem orgUnit; sem compliance/realtime; sem vínculo = todas as fontes; liveness ao vivo) — qualquer outra divergência é defeito |
| P3 | **TODA matriz nasce inativa** (refinamento do operador, 2026-08-08): nova/copiada nasce `draft` + `active:false` + sem versão; a gerenciada do pack nasce **publicada v1 (`pack-install`) porém INATIVA** — o cliente decide quais matrizes ativa. NÃO existe guarda de baseline no estado operacional (desativar a baseline é permitido; `baselineProtected` protege só CONTEÚDO/composição). A gerenciada nasce com os valores sugeridos (overrides/cooldown do catálogo) e o cliente é livre para ajustá-los | `before CREATE RuleMatrices` força draft/inativa; `setMatrixActive` sem guarda de baseline (o erro `matrix_baseline_protected` NÃO existe); migração DEV: a detecção PARA após o deploy até a ativação — elo explícito da cadeia. **Ambientes de TESTE (suítes e DEV) ativam a baseline explicitamente** (diretriz do operador: nascer inativa é requisito do cenário PRODUTIVO) — a ativação é ato do setup/smoke, NUNCA um branch por ambiente no código de produção |
| P4 | **Pack = matriz gerenciada**: `installContentPack` cria regras (como hoje) + matriz `origin MAV`/`baselineProtected` + vínculos (sortOrder = ordem do catálogo) + publica v1; `pack-sync` é dono do CONTEÚDO (regras por `ruleKey`) e da COMPOSIÇÃO (vínculos), republica (`publishedBy: 'pack-sync'`) e **preserva** estado do cliente (`active` da matriz, `enabled`/overrides dos vínculos, `enabled` das regras); pack instalado SEM matriz (estado pré-ADR-0024 no DEV) → pack-sync **auto-cria** (migração automática, sem SQL manual) | `ContentPacks.enabled/origin/trilha` e `setPackEnabled` morrem (churn aceito no ADR); `ContentPacks.matrix` liga o registro de instalação à matriz |
| P5 | **Cliente x matriz MAV**: composição (add/remove vínculo, DELETE matriz, header) é do pack-sync; estado operacional (`active`, `enabled` do vínculo, overrides, destinatários, `enabled` da regra) é do cliente — SEM exceção de baseline (P3); `publishMatrix` é permitido a qualquer matriz (aplica overrides do cliente; conteúdo de regra managed continua imutável pelo guard existente) | Guard novo por `origin` só na composição |
| P6 | **Findings por matriz**: dedup físico `(event, rule, matrix)` — a mesma regra via 2 matrizes = 2 achados (semântica Sentinel, base do relatório por matriz); `Findings.matrix` nullable (histórico pré-matriz fica como está); criticality efetiva = `criticalityOverride ?? rule.criticality` (snapshot); cooldown por `(rule, source)` continua a ÚNICA supressão, com `cooldownMinutesOverride ?? cooldownMinutes` | `Findings` NÃO ganham matrixName (join na leitura; F7) |
| P7 | **`RuleSources` morre** — escopo por fonte é da matriz (`MatrixSources`, com `active` e `processingOrder`); matriz SEM vínculo de fonte vale para TODAS (zero-config da baseline — divergência deliberada do Sentinel, registrada no ADR) | Dado atual de `RuleSources` no DEV é capturado ANTES do deploy (ETAPA 0 do PROMPT); a tabela cai no upgrade |
| P8 | **Deploy pelo agente** (autorização do operador em 2026-08-08: "as próximas você pode executar o deploy no CF"); a migração DEV é a política `pack-sync` rodando sozinha pós-deploy + verificação SQL | Runtime da porta 3 sem depender de ato manual (exceto religamento do hana-free, se ocorrer) |
| P9 | **Fora de escopo** (gatilho próprio): flags `compliance/realtime` (F5b); canais avançados `TENANT_SMTP`/`ANS` (F5b — a ESTRUTURA por matriz nasce agora, só com `SMTP_CENTRAL`); DSL `evaluateWhen` (harvest §1.5-④); UI (F7 — com a diretriz de progressividade registrada no master §9); retenção de `MatrixVersions` (F6b) | Nada disso entra "de carona" |
| P10 | **Notificação é POR MATRIZ** (ADR-0024 decisão 7, refinamento do operador): `MatrixNotificationTargets` (lista por matriz, validação L9/L10 herdada) + `RuleMatrices.notificationChannel` (`SMTP_CENTRAL` hoje); o digest agrupa achados POR MATRIZ e envia **um e-mail por matriz** à lista dela (assunto ganha o nome da matriz); matriz com achados e SEM destinatário habilitado → achados são LIBERADOS de volta a `NEW` + warn (nada se perde; o e-mail sai quando o cliente configurar); `NotificationTargets` (lista plana do tenant) **morre**; `NotificationSettings.digestEnabled` continua o kill-switch global; achados históricos com `matrix` NULL ficam FORA do claim novo (legado pré-modelo) | `Notifications` ganha `matrix` (nullable p/ legado); migração DEV: destinatário atual (capturado na ETAPA 0) é semeado na matriz gerenciada |
| P11 | **Template gerenciado (ADR-0025)**: `NotificationTemplates` com linha `MANAGED` (sincronizada do arquivo `srv/templates/digest-email.v*.html`, inglês, imutável ao cliente — guard 403) e linha `CUSTOM` (upload via action, valida tamanho + token obrigatório `{{findingsRows}}`); seleção em `NotificationSettings.templateMode` (`MANAGED` default \| `CUSTOM`); CUSTOM ausente/inválido → fallback MANAGED com warn; contrato de tokens documentado (`{{subject}} {{matrixName}} {{periodFrom}} {{periodTo}} {{count}} {{findingsRows}} {{footer}}`); sync pela MESMA política de worker do pack-sync. **Template inicial = o layout HOJE montado em renderer.js**, extraído para arquivo com tags de posicionamento em 3 níveis (esqueleto + bloco ROW por achado + bloco CRITCELL por criticidade — ADR-0025 §1) e **ordenação de criticidade do MENOR para o MAIOR** (LOW→CRITICAL) nas linhas e no resumo; a ordem de SEVERIDADE (para o "mais grave" do assunto) fica em constante separada | O renderer passa a preencher template (conteúdo dinâmico continua escapado); F5b herda o seletor |

*Correção de premissa herdada: a P4 da onda de correção ("ativação é POR PACK — `ContentPacks.enabled`") foi substituída pelo operador com o dado novo; o mecanismo entregue há horas é removido por decisão consciente (ADR-0024, custo aceito). §0.1 dispensada — evidências no ADR.*

---

## 1. Contexto

### 1.1 Estado atual

- Unidade de ativação é a REGRA: `classifier.loadPublishedRules` (`srv/lib/classifier.js:43-60`) filtra `Rules.enabled ∧ currentVersionNo ∧ gate de pack`, escopo por `RuleSources` (vazio = todas), conteúdo pela `RuleVersions` da `currentVersionNo` — **lida ao vivo**, não por snapshot de conjunto.
- A onda de correção (2026-08-08) entregou `ContentPacks.enabled` + `setPackEnabled` + cópia como pack inativo — meia camada de conjunto, só para conteúdo MAV; `copyRule` avulsa nasce publicada e detectando.
- O Sentinel opera o modelo completo: matriz com `active` × `status` draft/published, snapshot imutável por publicação, overrides por vínculo, vínculo matriz↔destination com `processingOrder`, dormência sem publicação (`matrix-resolver.js:47-58` exige `rm.active ∧ tdrm.active ∧ publishedversion IS NOT NULL`).

### 1.2 Problema

Gestão dispersa: ativar/desativar, trilha e relatório são por regra — "em cenários práticos, ao invés de 1~5 matrizes segregadas por área/tipo seria necessário modificar manualmente dezenas de regras" (operador). E o modelo atual contradiz o modelo mental do produto: cópia de regra nasce valendo.

### 1.3 Objetivo (verificável)

1. **Matriz dormente/ativa**: matriz nunca publicada ou `active=false` → 0 avaliações de suas regras; publicada+ativa → avalia pelo snapshot; SQL em `MAV_CONTEXT_RULEMATRICES`/`MATRIXVERSIONS` mostra o ciclo com trilha (`publishedBy/At`, `activeChangedBy/At`).
2. **Snapshot-only**: editar conteúdo de regra após publicar NÃO muda a avaliação até republicar (mutação que ler o conteúdo vivo derruba o teste); liveness (desligar regra/vínculo/matriz) vale imediatamente.
3. **Publicar ≠ ativar**: `publishMatrix` nunca toca `active` (mutação que ativar no publish derruba o teste); baseline não desativa (403).
4. **Pack como matriz**: instalar cria matriz publicada+ativa; **pack instalado antes do ADR-0024 ganha a matriz automaticamente no primeiro pack-sync** (migração provada no DEV por SQL); rename com `ruleKey` continua preservando estado (TC herdado).
5. **Cópia inerte**: `copyMatrix` → draft inativo; `copyRule` → catálogo, 0 avaliações até vincular+publicar+ativar — **o cenário exato do operador**.
6. **Fim das vias antigas**: `grep -rn "RuleSources\|setPackEnabled\|copyContentPack" db/ srv/ test/` → 0 (fora de comentários históricos); suíte 16/16 + novas.

## 2. Modelo de dados

| Recurso | Estado | Verificação |
|---|---|---|
| `RuleMatrices` (name unique, description, `active` false + trilha, `firstMatchWins`, `status` draft/published, `publishedVersion/draftVersion/publishedBy/At`, `origin MAV\|USER`, `baselineProtected`) | **NOVA (criada neste PLAN)** | `grep -n "entity RuleMatrices" db/schema.cds` → 0 hoje |
| `MatrixRules` (key matrix+rule; `enabled`, `sortOrder`, `criticalityOverride`, `notifyOverride`, `cooldownMinutesOverride`) | **NOVA (criada neste PLAN)** | idem |
| `MatrixVersions` (key matrix+version; snapshot de header + `snapshotRules` JSON + `snapshotHash`; `publishedBy/At`, `comment`) | **NOVA (criada neste PLAN)** | idem |
| `MatrixSources` (key matrix+source; `active`, `processingOrder`) | **NOVA (criada neste PLAN)** | idem |
| `MatrixNotificationTargets` (cuid; `matrix` not null, `address`, `enabled`; unique `(matrix, address)`) | **NOVA (criada neste PLAN)** | P10 — validação L9/L10 herdada |
| `NotificationTemplates` (key `id` `MANAGED\|CUSTOM`; `html`, `version`, `updatedBy/At`, `lastSyncAt`) | **NOVA (criada neste PLAN)** | P11/ADR-0025 |
| `RuleMatrices.notificationChannel` (`ChannelType`, default `SMTP_CENTRAL`) · `Notifications.matrix` (nullable) · `NotificationSettings.templateMode` (`MANAGED` default) | **NOVOS (criados neste PLAN)** | P10/P11 |
| `NotificationTargets` (lista plana do tenant) | **REMOVIDA** | P10 — consumidores: digest.js, service (validação), testes |
| `Findings.matrix` (nullable) + `@assert.unique (event, rule, matrix)` | **ALTERADA** | unique atual é `(event, rule)` |
| `ContentPacks` − `enabled/origin/enabledChangedBy/At` + `matrix` | **ALTERADA** | campos criados na onda anterior saem |
| `RuleSources` | **REMOVIDA** | consumidores: classifier, pack-sync (via cópia), service, testes |
| `Rules`, `RuleVersions`, `Sources`, `Events`, fila F3 | **Existentes — intocadas** | conteúdo/versionamento de regra continua o mesmo |

Snapshot (`snapshotRules`) — entrada por vínculo, espelhando o do Sentinel (`apply-rules-service-handlers.js:1600-1636`): `{ rule_ID, ruleKey, name, sortOrder, enabled(binding), ruleEnabled, versionNo, definition, criticality, criticalityOverride, notify, notifyOverride, cooldownMinutes, cooldownMinutesOverride }`. Regra sem `currentVersionNo` fica FORA do snapshot (não publicada = não avaliável). Hash SHA-256 do JSON.

## 3. Arquitetura — decisões

### 3.1 Snapshot pinado × flags vivos (a divergência central, já decidida no ADR)

| Aspecto | Sentinel (snapshot-only integral) | **Nosso (escolhido)** |
|---|---|---|
| Conteúdo (definition/overrides/ordem) | pinado no publish | **pinado no publish** (igual) |
| `enabled` de regra/vínculo, `active` de matriz/fonte | pinado (mudança exige republish) | **lido AO VIVO** — estado operacional do cliente vale imediatamente (contrato do ADR-0022, preservado pelo pack-sync) |

Rejeitada a fidelidade integral: obrigaria o cliente a republicar a matriz MAV para desligar uma regra — atrito sem ganho de auditoria (o toggle já tem trilha própria via `managed`).

### 3.2 Tabela de corrida

| Caminho novo | Linha alcançada | Corrida | Mitigação |
|---|---|---|---|
| `publishMatrix` concorrente (2 publishes) | `MatrixVersions` INSERT + `RuleMatrices.publishedVersion` | 2 versões com o MESMO número | PK `(matrix, version)` → o 2º INSERT viola unique → 409 `matrix_version_conflict` (mesmo padrão de `rule_version_conflict`) |
| `pack-sync` × cliente editando vínculo | `MatrixRules` | sync republica enquanto cliente edita | sync preserva vínculos existentes (só add/remove por diff de `ruleKey`); publish lê o estado do instante — última escrita vence, trilha registra ambos (aceito; mesmo comportamento do Sentinel) |
| classifier × publish | leitura de snapshot | classifier lê versão N enquanto publish grava N+1 | leitura é por `publishedVersion` da matriz no INÍCIO da varredura — consistente por job (padrão Sentinel `resolveMatrixMeta`) |
| `setMatrixActive` × classifier | flag `active` | desligar no meio da varredura | flag lido no início do job; efeito no próximo (aceito — janela ≤ cadência) |

### 3.3 Diagrama (ASCII)

```
CATÁLOGO                         MATRIZ (unidade de ativação)                 AVALIAÇÃO (classifier)
Rules ──RuleVersions             RuleMatrices {active ✕ status draft/publ.}   p/ fonte F:
  ▲  (conteúdo, imutável)          ├─ MatrixRules {enabled, sortOrder,          matrizes: active ∧ publishedVersion
  │                                │              overrides}────────▶ Rules      ∧ (sem MatrixSources ∨ vínculo ativo c/ F)
  └── copyRule → catálogo          ├─ MatrixSources {active, order}──▶ Sources   → snapshot da publishedVersion (CONTEÚDO)
      (inerte até vincular)        └─ MatrixVersions {snapshotRules,             → filtra flags VIVOS (matriz/vínculo/regra)
                                        snapshotHash} ◀── publishMatrix          → sortOrder; firstMatchWins para no 1º match
PACK: install → matriz MAV publicada v1 + ATIVA (opt-in)                         → Finding {event, rule, MATRIZ, versionNo,
      pack-sync: conteúdo (ruleKey) + composição + republish;                       criticality efetiva}; dedup (ev,rule,matriz)
      auto-cria matriz p/ pack pré-ADR-0024 (migração)                           cooldown (rule, source), minutos efetivos
CICLO: create(draft, inactive) → publishMatrix(vN) → setMatrixActive(true)
       edit → status draft (avalia vN até republicar) · discardDraft RESTAURA vN · rollbackMatrix(vK)→vN+1
```

## 4. Implementação

### 4.1 `srv/lib/matrices.js` (novo — funções puras)

`buildSnapshot(bindings, rulesById, versionsByRule)` → array ordenado por `sortOrder` (desempate por `ruleKey ?? name`); exclui regra sem `currentVersionNo`; embute `definition` da versão corrente. `snapshotHash(json)` → SHA-256 hex. `parseSnapshot(row)` com tolerância a JSON corrompido (devolve `[]` + warn — matriz corrompida não derruba a varredura, padrão do classifier atual).

### 4.2 `service.js` — ciclo de vida

- `before CREATE RuleMatrices`: força `{status:'draft', active:false, publishedVersion:null, draftVersion:null}`; `origin`/`baselineProtected` só via caminho de pack (cliente cria `USER`).
- Draft-flip (referência Sentinel `:365/:1125`): `after` CREATE/UPDATE/DELETE de `MatrixRules`/`MatrixSources` e UPDATE de header (`name/description/firstMatchWins`) numa matriz `published` → `{status:'draft', draftVersion:(publishedVersion??0)+1}`.
- `publishMatrix(matrix, comment)`: snapshot → INSERT `MatrixVersions(v = publishedVersion+1)` → UPDATE matriz `{status:'published', publishedVersion:v, draftVersion:null, publishedBy/At}`. **Não toca `active`.** Snapshot vazio (0 regras publicáveis) → 400 `matrix_not_published`? Não: publicar matriz vazia é legal (0 regras), mas loga warn — Sentinel permitia.
- `discardDraft(matrix)`: sem `publishedVersion` → segue draft (no-op tipado); com → **restaura** vínculos do snapshot da `publishedVersion` (DELETE bindings + re-INSERT do snapshot; `MatrixSources` não entra no snapshot — permanecem) e `{status:'published', draftVersion:null}`.
- `rollbackMatrix(matrix, toVersion, comment)`: snapshot da `toVersion` inexistente → 404 `matrix_version_not_found`; restaura vínculos daquele snapshot e publica como versão NOVA (nunca sobrescreve — histórico denso).
- `setMatrixActive(matrix, active)`: baseline + `active=false` → 403 `matrix_baseline_protected`; trilha `activeChangedBy/At`.
- `copyMatrix(matrix)`: nova matriz `USER` draft inativa `Cópia — <name>` (sufixo ` (n)` em colisão de unique), vínculos copiados (mesmas regras + overrides), `MatrixSources` copiados.
- Guards de composição MAV (P5) + remoção de `copyContentPack`/`setPackEnabled` e do tipo `CopyResult.newPackId` órfão; `copyRule` mantido (catálogo puro — sem vínculo).

### 4.3 `classifier.js`

`loadEligibleMatrices(db, cds, sourceId)`: matrizes `active ∧ publishedVersion IS NOT NULL`; `MatrixSources` da matriz: nenhum → vale; senão exige vínculo `active` com a fonte; ordena por menor `processingOrder`. Para cada: snapshot da `publishedVersion` + flags vivos (`Rules.enabled` via 1 SELECT `IN`, `MatrixRules.enabled` via 1 SELECT por matriz). Avaliação por evento: para cada matriz, entradas em `sortOrder`; skip se `!bindingEnabled || !ruleEnabled`; compila `definition` (cache por matriz+versão no escopo do job); match → Finding `{event, rule, matrix, versionNo, criticality: override ?? base}`; `firstMatchWins` → break da matriz. Cooldown como hoje, com minutos efetivos. Dedup por `isUniqueViolation` continua (chave nova com matrix).

### 4.3b `digest.js` / `renderer.js` / template (P10/P11)

Claim inalterado na mecânica (set-based, guard `status='NEW'`) com `matrix_ID IS NOT NULL`; agrupamento por matriz → um `Notification` (com `matrix`) e um envio por matriz à lista `MatrixNotificationTargets(enabled)`; grupo sem destinatário → `releaseFindings` + warn. Renderer separa DADO (linhas escapadas) de MOLDURA (template): carrega a linha do `templateMode` (fallback MANAGED) e substitui os tokens do ADR-0025. Arquivo oficial `srv/templates/digest-email.v1.0.0.html` (inglês) versionado no produto; sync da linha MANAGED na política do pack-sync.

### 4.4 `content-packs.js` / `pack-sync.js`

`syncPlan` inalterado no conteúdo (ruleKey/toKey — TC-B5/B6 continuam valendo); `pack-sync` ganha: (a) `ensureManagedMatrix` — pack sem `matrix_ID` → cria matriz `origin MAV` (`active: true`, `baselineProtected` do pack, name = pack.name) + vínculos de TODAS as regras `origin PACK` do pack (sortOrder = ordem do catálogo) + publica v1 (`pack-install`/`pack-sync-migration`); (b) pós-diff de conteúdo: vínculos add (regra criada) / remove (regra desativada por sair do catálogo) e, se algo mudou, republish preservando `active` + `enabled`/overrides dos vínculos mantidos. `installContentPack` chama o mesmo `ensureManagedMatrix` (caminho único).

## 5. Testes

### 5.1 Cenários (IDs novos TC-M*; os TC-B de conteúdo sobrevivem)

| # | Cenário | Esperado |
|---|---|---|
| TC-M1 | Ciclo: create → publish → activate | nasce draft/inativa/sem versão; publish v1 NÃO ativa (M-M1); activate com trilha; 0→N avaliações |
| TC-M2 (proibitivo) | Dormência | matriz nunca publicada OU `active=false` → 0 Findings mesmo com evento casando |
| TC-M3 (proibitivo) | Snapshot-only de conteúdo | editar+republicar REGRA após publicar a matriz → avaliação continua com a definition do snapshot até republicar a MATRIZ (M-M2: classifier lendo conteúdo vivo derruba) |
| TC-M4 | Liveness ao vivo | desligar regra/vínculo/matriz vale já na próxima varredura, sem republish |
| TC-M5 | Draft avalia a última publicada | editar vínculo → status draft; avaliação = vN; discardDraft RESTAURA vínculos de vN |
| TC-M6 | Rollback | rollback(v1) com v2 vigente → v3 com conteúdo de v1 (histórico denso 1,2,3) |
| TC-M7 | firstMatchWins | true → só o menor sortOrder que casa gera Finding; false → todos |
| TC-M8 | Overrides | criticalityOverride no Finding; cooldownMinutesOverride na janela |
| TC-M9 | Dedup por matriz | mesma regra em 2 matrizes ativas → 2 Findings do mesmo evento |
| TC-M10 | Escopo por fonte | sem MatrixSources → todas; com vínculo → só a fonte vinculada e `active` |
| TC-M11 | Ativação é livre (inclusive baseline) | `setMatrixActive(false)` na matriz gerenciada → **200**, trilha gravada; a detecção dela cala (P3 — não existe guarda de baseline no estado operacional) |
| TC-M12 | Cópia inerte (o cenário do operador) | copyMatrix → draft inativo, 0 avaliações; copyRule → catálogo, 0 avaliações até vincular+publicar+ativar |
| TC-M13 | Pack instala como matriz | install → matriz MAV publicada v1 **INATIVA** (P3); vínculos na ordem do catálogo; 0 avaliações até `setMatrixActive(true)` |
| TC-M14 (migração) | Pack pré-ADR-0024 | ContentPacks sem matrix + regras PACK existentes → 1º pack-sync cria matriz publicada **inativa**; 2º sync não duplica |
| TC-M15 | Sync preserva estado | rename via ruleKey + regra nova/removida no catálogo → republish preserva `active` da matriz e `enabled`/override de vínculo do cliente |
| TC-M16 | Guard de composição MAV | cliente add/remove vínculo ou DELETE em matriz MAV → 403; toggle de `enabled`/override → 200 |
| TC-M17 | Publish concorrente | 2 publishes simultâneos → 1 vence, outro 409 `matrix_version_conflict` |
| TC-M18 (P10) | Um e-mail POR matriz | 2 matrizes ativas com achados e listas distintas → 2 envios, cada um à lista certa; `Notifications.matrix` preenchida; assunto com o nome da matriz |
| TC-M19 (P10) | Matriz sem destinatário | achados do grupo LIBERADOS de volta a NEW + warn; os das outras matrizes seguem |
| TC-M20 (P11) | Sync do template MANAGED | bump da versão do arquivo → linha MANAGED atualizada; linha CUSTOM intocada (M-M8) |
| TC-M21 (P11) | Seleção e fallback | `templateMode=CUSTOM` usa o CUSTOM; CUSTOM ausente/sem token → MANAGED + warn |
| TC-M22 (P11) | Guards de template | UPDATE/DELETE na linha MANAGED → 403 `template_managed_immutable`; upload sem `{{findingsRows}}` → 422 `template_invalid` |
| TC-M23 (P10) | Legado fora do claim | Findings antigos com `matrix` NULL não entram no digest novo |

Mutações: M-M1 (publish seta `active=true`) → TC-M1/M13; M-M2 (classifier lê `RuleVersions` vivo em vez do snapshot) → TC-M3; M-M3 (remover filtro `active`) → TC-M2; M-M4 (`ensureManagedMatrix` criar ATIVA) → TC-M13/M14; M-M5 (dedup sem matrix na chave) → TC-M9; M-M6 (ensureManagedMatrix não publicar) → TC-M14; M-M7 (digest ignorar matriz e mandar tudo à primeira lista) → TC-M18; M-M8 (sync sobrescrever a linha CUSTOM) → TC-M20.

### 5.2 Cadeia de observação — runtime DEV (porta 3)

| # | Elo | Fonte de verdade |
|---|---|---|
| 1 | Migração automática | SQL: `RULEMATRICES` com a matriz do pack (`origin='MAV'`, **`ACTIVE=false`** — P3, `PUBLISHEDVERSION=1`, `PUBLISHEDBY like 'pack-%'`); `MATRIXRULES` = nº de regras ativas do pack; `MATRIXVERSIONS` v1 com `SNAPSHOTHASH`; linha `NotificationTemplates MANAGED` semeada |
| 2 | Dormência pós-migração + ativação | varredura com a matriz inativa → 0 Findings novos; semear destinatário (capturado na ETAPA 0) + `setMatrixActive(true)` → Findings novos com `MATRIX_ID` (SQL); trilha `ACTIVECHANGEDBY/AT` |
| 3 | Digest por matriz | e-mail REAL entregue à lista da matriz (deliveryId verdadeiro — anti-falso-SENT L1), assunto com o nome da matriz; `NOTIFICATIONS.MATRIX_ID` preenchida |
| 4 | Cópia inerte | `copyMatrix` via OData → draft inativo (com destinatários copiados); 0 Findings das cópias; `copyRule` → catálogo, 0 avaliações |
| 5 | Snapshot íntegro + template | `SNAPSHOTHASH` = sha256 recalculado (script); e-mail rendido do template MANAGED |

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Upgrade dropa `RULESOURCES` com dados | perda de escopo por fonte configurado | ETAPA 0 captura o conteúdo REAL no DEV antes do deploy; hoje esperado 0 vínculos de pack (baseline = todas as fontes); se houver, viram `MatrixSources` na migração |
| R2 | Unique novo em `Findings` com histórico `matrix NULL` | falha de deploy/upgrade | o índice só sobe onde NÃO houver duplicata gravada: no HANA o nulo entra na chave composta como valor ([pitfalls §3.1d](../../standards/pitfalls.md)), então o que fez o upgrade do DEV passar (elo 1) foi as demais colunas da chave diferirem linha a linha — nunca uma isenção das linhas com `matrix` nulo. Se falhar em algum container: unique só via guard `isUniqueViolation` (já existe) |
| R3 | Suítes antigas assumem regra-avalia-sozinha | falso vermelho em massa | reescrita dirigida por TC (ETAPA de testes dedicada); baseline de HEAD anotado antes |
| R4 | Snapshot grande (LargeString) por publish | volume em `MatrixVersions` | aceito (F6b decide retenção); hash permite dedup futuro |
| R5 | hana-free desligado à noite | deploy/upgrade falha | religamento pelo operador; retry (padrão F9 conhecido) |

## 7. Checklist

- [ ] `grep -rn "RuleSources\|setPackEnabled\|copyContentPack\|NotificationTargets\b" db/ srv/ test/ docs/api/ | grep -v MatrixNotificationTargets` → 0 (fora de `done/`/históricos) · `grep -n "entity RuleMatrices\|entity MatrixRules\|entity MatrixVersions\|entity MatrixSources\|entity MatrixNotificationTargets\|entity NotificationTemplates" db/schema.cds` → 6
- [ ] Guarda E call site: dormência `classifier.js:<linha>` E TC-M2; publish-não-ativa `service.js:<linha>` E TC-M1/M-M1; gerenciada-nasce-inativa `pack-sync.js:<linha>` E TC-M13/M-M4; snapshot-only `classifier.js:<linha>` E TC-M3/M-M2; digest-por-matriz `digest.js:<linha>` E TC-M18/M-M7; template-managed-imutável `service.js:<linha>` E TC-M22 + sync-não-toca-CUSTOM `pack-sync.js:<linha>` E TC-M20/M-M8; migração `pack-sync.js:<linha>` E TC-M14/M-M6
- [ ] `npm test` → 0 FAIL (16+1 suítes) · mutações M-M1..M-M6 provadas (exit 1 no caso alvo; revert por hash)
- [ ] `npx cds compile db --to sql` e `srv --to json` → exit 0 · `npm run lint:docs` → exit 0 · `grep -c "PENDENTE-CONSUMIDOR" db/schema.cds` → 3
- [ ] Docs de API com o ciclo (matriz/publish/rollback/active/copy) + `.http`; AGENTS invariante 8 (feito); master/ROTEIRO com a linguagem de matrizes
- [ ] Runtime us10-001: elos 1–5 da §5.2 com outputs colados; deploy executado pelo agente (P8)

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Re-validação + captura do estado DEV (`RULESOURCES`, packs, findings) | leitura + scratchpad |
| 1 | Schema (4 novas + Findings/ContentPacks; remove RuleSources) + compile | db/schema.cds |
| 2 | `matrices.js` (snapshot puro + hash) + erros novos | srv/lib |
| 3 | Service: ciclo draft/publish/discard/rollback/active/copy + guards + remoções | srv/service.cds/js |
| 4 | Classifier por matrizes (snapshot + liveness + firstMatchWins + overrides + dedup) | srv/lib/classifier.js |
| 5 | Pack: ensureManagedMatrix (INATIVA) + sync composição + republish + template MANAGED; digest por matriz + renderer com template | srv/lib/pack-sync.js, content-packs.js, notify/, srv/templates/ |
| 6 | Testes: test-matrices novo + reescrita dirigida (motor/classifier/notify/pack-sync) + mutações M-M1..M-M8 | test/ |
| 7 | Docs de API + coleções + master/ROTEIRO | docs/ |
| 8 | Validação consolidada local (suítes, compile, lint, mbt build) | — |
| 9 | Deploy (agente) + migração automática + cadeia §5.2 elos 1–5 | execução |
| 10 | `/close-dt` DT-CTX-ATIVACAO-UNIDADE-01 + registries + arquivamento do par | registries + par |

Estimativa: ~1.700–2.000 linhas (código+teste, já com P10/P11) — **acima do alvo de 300–700**; decisão de portfólio (PLAN_GUIDE §6): entrega INDIVISÍVEL semanticamente (motor não funciona com metade da unidade de ativação trocada) e o operador mandou executar em bloco; mitigadores: referência testada à exaustão (Sentinel), snapshot builder puro testável isolado, reescrita de testes dirigida por TC.

---

**§9 Frontend — não se aplica:** sem app UI5 nesta onda; a F7 nasce sobre o modelo de matrizes (linguagem já emendada nos docs).
