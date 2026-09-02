# PLAN — Administração do tenant: extrato e histórico de consumo, parametrização governada e o split do `ctx-settings`

> ✅ **EXECUTADO E VALIDADO EM RUNTIME (2026-09-02/03).** Backend: `clientWritable` no registry (allowlist = os DOIS tetos do cliente, o de IA entrou por coerência com o 429), `writeTenantSetting` fail-closed no ponto único (contrato UPSERT provado no droplet), `deriveStatus` única worker×extrato, `setTenantParameter`/`listTenantParameters` com trilha (`auditRecords` ganhou o 1º emissor de operação normal), actions de arquivo → `TenantAdmin`. Shell: `ctx-notify` + `ctx-admin` nas 5 superfícies, `ctx-settings` FORA do repo HTML5 (8 apps medidos), rota órfã removida (`DT-CTX-SHELL-ROTA-ORFA-01` fechada). **Cadeia de 6 elos verde no DEV** (action→SQL provider→extrato EXHAUSTED→worker com a MESMA regra→auditRecords=1→telas servidas) e **Work Zone validado pelo operador em 2026-09-03** (content channel atualizado + site novo `32e1644c…` + role reaplicada — app abrindo por navegação de intenção). **O que a execução ensinou** (11 findings no PROMPT): M4 inalcançável (guardrail de payload barra antes do handler), 500 pós-commit e fail-open/closed de conexão viva corrigidos pela revisão adversarial, e dois pitfalls novos de build Windows (mbt×junção com acento; mklink relativo no Git Bash).

**TL;DR:** Materializa na UI as três exigências da [ADR-0021](../../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md) que hoje não têm superfície (saldo e **projeção de esgotamento visíveis**, extrato **decomposto plataforma × IA**, teto **configurável pelo próprio cliente**) e o **alerta** da [ADR-0011](../../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md) regra 4: nasce o app **`ctx-admin`** (consumo/crédito + parâmetros do tenant + modo de arquivamento), o `ctx-settings` é **substituído** pelo app dedicado **`ctx-notify`** (notificação/e-mail — decisão do operador: o ID atual é ruim e o escopo dele é só notificação), e o backend ganha as duas peças que faltam: **status de degradação no `CreditStatement`** (derivado na leitura pela mesma regra do worker) e o **primeiro caminho de escrita governado de `TenantSettings`** (action tipada, validada pelo registry fechado, restrita à chave marcada `clientWritable` — v1: só `CREDIT_MONTHLY_CAP`). Resultado observável: TenantAdmin altera o teto pela tela e a linha muda no container do provider; o extrato mostra saldo/projeção/decomposição e o banner de degradação; Viewer vê o histórico mensal de consumo com rótulos de negócio.
**Status:** Executado *(aprovado em 2026-09-02; executado no mesmo dia; elo Work Zone validado pelo operador em 2026-09-03. Da aprovação, uma decisão evoluiu pela própria sede: a allowlist v1 "só CREDIT_MONTHLY_CAP" ganhou o AI_MONTHLY_TOKEN_CAP por coerência A×B — achado da revisão adversarial, registrado no PROMPT F11)*
**Dependências:** [ADR-0021](../../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md) (d.1/d.5 — as exigências de UI e o teto do cliente) · [ADR-0011](../../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md) (regra 4 — alerta/degradação previsível) · [ADR-0013](../../architecture/adr/ADR-0013-ui-hibrida-work-zone.md) (duas superfícies, um artefato) · [ADR-0007](../../architecture/adr/ADR-0007-operacao-provider-sem-servico-interno.md) (o app é do **tenant**; UI de provider continua inexistente) · [ADR-0032](../../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md) (inglês canônico) · F8b executada ([done/PLAN_CTX_CREDITO_CONSUMO.md](PLAN_CTX_CREDITO_CONSUMO.md) — extrato/teto/degradação no backend) · F7 executada ([done/PLAN_CTX_UI_WORKZONE.md](PLAN_CTX_UI_WORKZONE.md) — shell, 5 superfícies, `ctx-settings` atual) · coordenação com [PLAN_CTX_IA_FUNDACAO](PLAN_CTX_IA_FUNDACAO.md) (IA-F0, em Planejamento — emissor de `aiTokens`; ver R5)
**Escopo:** Service (action/function novas, `CreditStatement` estendido, papel das actions de arquivo) | Plataforma (escrita única em `platform-reader.js`) | App UI5 ×2 no shell (`ctx-admin` NOVO, `ctx-notify` NOVO, `ctx-settings` REMOVIDO) | Testes | Docs. **Sem schema change** (nem no container do tenant nem no do provider). Estimativa ~1.100–1.400 L (acima do alvo do guia §6): execução como **frente única em ETAPAs estanques**, precedente da F7 — decisão de portfólio a registrar no master §8 na aprovação.
**Arquivos afetados:**
- `srv/lib/tenant-settings-registry.js` — flag `clientWritable` na spec (`CREDIT_MONTHLY_CAP: true`); helper `isClientWritable(name)`
- `srv/lib/platform-reader.js` — **NOVA** `writeTenantSetting(tenantId, name, value)` (UPSERT no container do provider; continua o 2º e último ponto de SQL cru — P6)
- `srv/lib/credit.js` — **NOVA** função pura `deriveStatus({balance, monthDebit, cap, warnPct})`; `statement()` passa a devolver `status`/`degradeFactor`; `credit-watch` passa a consumir a MESMA função
- `srv/service.cds` — action **NOVA** `setTenantParameter`, function **NOVA** `listTenantParameters`, campos novos em `CreditStatement`; `checkArchiveDestination`/`setArchiveMode`/`replayArchive` de `Admin` → `TenantAdmin` (§3.5)
- `srv/service.js` — handlers das duas superfícies novas + emissão de auditoria na escrita aceita
- `_i18n/messages*.properties` — erros novos (`setting_not_client_writable`, `setting_out_of_range`, `platform_unavailable`) + rótulos de negócio das métricas
- `mav-context-engine-shell/apps/ctx-notify/` — **NOVO** (migração da view/controller do `ctx-settings`)
- `mav-context-engine-shell/apps/ctx-admin/` — **NOVO** (3 painéis: Consumo & Crédito · Parâmetros · Arquivamento)
- `mav-context-engine-shell/apps/ctx-settings/` — **REMOVIDO** (as 5 superfícies: manifest some, rotas do approuter, módulo do `mta.yaml`, `cdm.json`, tile do launchpad)
- `mav-context-engine-shell/{approuter/xs-app.json, approuter/url-normalizer.js, mta.yaml, workzone/cdm.json, apps/ctx-launchpad/}` — troca `ctx-settings` → `ctx-notify` + entrada `ctx-admin`
- `test/lib/test-settings-registry.js`, `test/lib/test-credit.js`, `test/integration/` — cenários TC-ADM (§5); `mav-context-engine-shell/tools/` — cadeia `check:front` cobre os 2 apps novos
- `docs/api/05_Autorizacao_e_Onboarding.md`, `docs/api/06_Credito_e_Consumo.md` + `docs/api/requests/*.http` — as superfícies novas; `docs/features/` conforme guia

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Diretriz do operador (2026-09-02): app novo `ctx-admin` para o crítico** (visualização e mudança de consumo, parametrização) **e split do `ctx-settings`** — o ID é ruim; o operador prefere um app dedicado a notificação/e-mail e outro a administração | Nascem `ctx-admin` e `ctx-notify`; `ctx-settings` sai das 5 superfícies na mesma entrega (nunca dois apps servindo o mesmo escopo); a migração acontece AGORA, antes de existir cliente federado — o custo só cresce depois |
| P2 | **ADR-0021 d.1/d.5 + consequências**: extrato decomposto plataforma × IA, saldo e projeção **visíveis na UI**, teto **configurável pelo próprio cliente**, pesos **explicáveis na tela** | O painel de consumo do `ctx-admin` consome `getCreditStatement` e `ConsumptionCounters` existentes; a edição do teto exige o caminho de escrita novo (P5/P6); a tela mostra `weightsVersion` e o peso por métrica |
| P3 | **ADR-0011 regra 4: alerta e degradação previsível** | O `CreditStatement` ganha `status`/`degradeFactor` derivados NA LEITURA pela mesma regra do worker (§3.2); a UI exibe banner por status — nenhum estado novo é persistido |
| P4 | **ADR-0007 intacto: o app é do TENANT** | Nenhuma tela de provider; a escrita de `TenantSettings` é amarrada ao tenant do contexto da requisição — não existe parâmetro de tenant na action (TC-ADM-6) |
| P5 | **Registry fechado é o único validador (lição L9)** e ganha a dimensão `clientWritable`; **v1: só `CREDIT_MONTHLY_CAP`** — o próprio registry já o declara "ESCOLHA DO CLIENTE" (`srv/lib/tenant-settings-registry.js:33-38`) | Chave fora do registry → erro; chave sem `clientWritable` → `403 setting_not_client_writable`; retenções/arquivo/cotas continuam do operador/tier (§3.3 registra a decisão e a sede da evolução) |
| P6 | **SQL cru só nos pontos únicos (lição L5)**: a escrita de plataforma entra em `platform-reader.js`, que passa a ser leitor+escritor do provider — segue sendo o segundo e último ponto de SQL cru do produto (`srv/lib/platform-reader.js:8`) | Nenhum SQL novo em service/handler; aliases quotados como nos readers (pitfall do casing); UPSERT pela PK composta |
| P7 | **Inglês canônico (ADR-0032)**; rótulos de negócio por métrica (lição do `admin_orgunit` do Sentinel: módulo de produto, nunca métrica crua) | Bundles `en` (canônico) + `pt`; `scanRuns` → "Scan runs"/"Varreduras", `storageBytes` → GB etc.; paridade vigiada por `check-i18n` |
| P8 | **Progressividade (master §9)**: técnico oculto por padrão, ajuda `?` por campo | Parâmetros em painel próprio com faixa/efeito explicados; consumo é a aba de abertura |
| P9 | **Minimalismo (invariante 11)**: nada sem consumidor | Badge de `JobStatusSummary` (R6 da observabilidade) e extrato de crédito POR MÊS HISTÓRICO ficam fora, com sede declarada (§9.2); nenhum painel "IA" vazio — a linha `aiTokens` aparece quando o emissor da IA-F0 existir (R5) |

*Sem correção de premissa herdada — o levantamento de 2026-09-02 (foto no onboarding do workspace) conferiu com o código em todos os pontos citados aqui.*

---

## 1. Contexto

### 1.1 Estado atual

- **Extrato pronto e sem consumidor**: `getCreditStatement` (`srv/service.cds:303-304`, handler `srv/service.js:1286-1293`, lógica `srv/lib/credit.js:163-214`) devolve saldo FIFO derivado, `monthDebit`, `burn30d`, `projectionDays` e `lines[]` com grupo PLATFORM/AI — `grep getCreditStatement mav-context-engine-shell/apps/` → **0 hits**.
- **Consumo pronto e sem consumidor**: `ConsumptionCounters` (`db/schema.cds:885-896`, granularidade `(period 'YYYY-MM', metric)`), exposta `@readonly` para `Viewer` (`srv/service.cds:181-184`), com 5 métricas emitidas hoje (`scanRuns`/`ingestedEvents` em `srv/connectors/scan.js:292-294`, `exportRuns`/`storageBytes` em `srv/lib/extract/exporter.js:687-688` e `srv/connectors/archive.js:375`, `auditRecords` em `srv/service.js:2549-2557`) — 0 hits no shell.
- **Teto sem caneta**: `CREDIT_MONTHLY_CAP` vive no registry fechado (`srv/lib/tenant-settings-registry.js:38`) e é lido por `capOf` (`srv/lib/credit.js:216-227`), mas **`validateSetting` não tem call site de produção** e não existe action de escrita — o caminho real é SQL manual do operador ([runbook §4](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md)).
- **Degradação invisível**: status e fator vivem em cache de memória do worker (`srv/lib/credit.js:44`, `:262-285`) e em log; o `CreditStatement` (`srv/service.cds:520-532`) não tem campo de status; não há alerta, e-mail nem badge — o suporte diagnostica por "varredura espaçada do nada" ([06_Credito_e_Consumo.md §troubleshooting](../../api/06_Credito_e_Consumo.md)).
- **`ctx-settings` subaproveitado e mal nomeado**: uma view (463 L), dois campos escrevíveis (`digestEnabled` por PATCH em `NotificationSettings`, template por `uploadNotificationTemplate`/`setTemplateMode` — `srv/service.cds:333-338`), rotulado "Configurações" mas contendo só notificação.
- **Arquivamento sem tela e com papel assimétrico**: `ArchiveSettings` é `@readonly` Viewer (`srv/service.cds:151-153`); `checkArchiveDestination`/`setArchiveMode` exigem `Admin` (`srv/service.cds:281-285`) enquanto a configuração-irmã de notificação exige `TenantAdmin` — assimetria sem racional registrado.

### 1.2 Problema

As três exigências de UI da ADR-0021 e o alerta da ADR-0011 estão descumpridos; o teto "escolha do cliente" só é operável por SQL do provider (contradição direta com a ADR); o cliente degradado não tem como saber; e o consumo — inclusive o futuro `aiTokens` da IA-F0 — não aparece em tela nenhuma. O vão não está registrado em DT: viveu entre o "tela é F7+" da F8a/F8b e o "consumo fora de escopo" da F7.

### 1.3 Objetivo (verificável)

Ao final, no DEV (fallback standalone e Work Zone):

1. **Teto pela tela**: TenantAdmin altera o teto no `ctx-admin` → `SELECT PARAMVALUE FROM MAV_CONTEXT_PLATFORM_TENANTSETTINGS WHERE TENANT_TENANTID='<t>' AND PARAMNAME='CREDIT_MONTHLY_CAP'` devolve o valor novo; Viewer recebe `403` na mesma action; chave não-writable recebe `403 setting_not_client_writable`.
2. **Extrato completo**: o painel de consumo mostra saldo, projeção em dias, débito do mês decomposto PLATFORM × AI, versão dos pesos e o peso de cada métrica.
3. **Degradação visível**: com o teto posto abaixo do `monthDebit` corrente, `getCreditStatement` devolve `status: 'EXHAUSTED'` + `degradeFactor` e a tela exibe o banner — mesma regra que o worker aplica (paridade provada por teste).
4. **Histórico**: a aba de histórico lista `ConsumptionCounters` por mês (desc) com rótulos de negócio bilíngues.
5. **Split consumado**: `ctx-notify` responde com o conteúdo do antigo `ctx-settings`; `ctx-admin` responde; **`ctx-settings` não é mais servido** (rota, tile, CDM e módulo removidos); `npm run lint` do shell verde com os apps novos nas 5 superfícies.

---

## 2. Modelo de dados

**Sem schema change.** Nem no container do tenant (`db/schema.cds` intacto) nem no do provider (`db-platform/schema.cds` intacto — `TenantSettings` já tem PK `(tenant, paramName)`). Mudam apenas contratos de código: a spec do registry ganha `clientWritable` (objeto JS, não coluna) e o **type** `CreditStatement` ganha campos (contrato OData aditivo, sem tabela).

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `TenantSettings` (provider) | **Existente** | `db-platform/schema.cds` (tabela `MAV_CONTEXT_PLATFORM_TENANTSETTINGS`, `srv/lib/platform-reader.js:25`) |
| `ConsumptionCounters` | **Existente** | `db/schema.cds:885` |
| `CreditStatement` / `CreditLine` | **Existentes** (estendidos) | `srv/service.cds:506-532` |
| `writeTenantSetting` | **NOVA (criada neste PLAN)** | `srv/lib/platform-reader.js` |
| `deriveStatus` | **NOVA (criada neste PLAN)** | `srv/lib/credit.js` |
| `setTenantParameter` / `listTenantParameters` | **NOVAS (criadas neste PLAN)** | `srv/service.cds` + `srv/service.js` |
| `ctx-admin` / `ctx-notify` | **NOVOS (criados neste PLAN)** | `mav-context-engine-shell/apps/` |

---

## 3. Arquitetura — decisões

### 3.1 Onde nasce a escrita de `TenantSettings`

| Critério | **A — `platform-reader.js` estendido (escolhida)** | B — action no sidecar mtx | C — expor `TenantSettings` como entidade OData |
|---|---|---|---|
| Invariante L5 (SQL cru em pontos únicos) | Mantido: o arquivo já É o ponto único do srv, com driver `hdb`, retry e aliases quotados | Cria um 3º caminho (HTTP srv→sidecar) para uma linha de banco | Impossível: o modelo do provider **não está no CSN do srv** (`platform-reader.js:8-12`) — não há projeção a expor |
| Fronteira de tenant (P4) | Amarrada no handler: `tenantId` vem do contexto, nunca do payload | Idem, mas com autenticação srv→sidecar a inventar | Fronteira dependeria de guard de query — o produto aboliu esse padrão (ADR-0014) |
| Custo | ~40 L no arquivo certo | Rota nova + client + credencial | — |

**Opção C rejeitada:** sem modelo no CSN não existe entidade; recriar o modelo no srv duplicaria o schema do provider. **Opção B rejeitada:** o sidecar é ciclo de vida SaaS, não CRUD de knob; um salto HTTP para um UPSERT só adiciona modo de falha. **Opção A escolhida** — `writeTenantSetting` ao lado dos 4 readers, mesma mecânica; o comentário de cabeçalho do arquivo passa a dizer "leitura e escrita governada", e o invariante "2º e último ponto de SQL cru" permanece verdadeiro por construção (grep do checklist §7).

### 3.2 Status de degradação: derivar na leitura, nunca persistir

| Critério | **A — função pura compartilhada, avaliada no `statement()` (escolhida)** | B — `credit-watch` persistir status em tabela |
|---|---|---|
| Fonte de verdade | Uma: a mesma regra roda no worker (cadência) e no extrato (tela) | Duas: linha persistida pode estar 1 tick atrás do fato |
| Schema | Zero mudança | Tabela/coluna nova + retenção + upgrade de frota |
| Paridade provável | Provada por teste que chama a MESMA função dos dois call sites (TC-ADM-8) | Provada só por integração com timing |

**Opção B rejeitada:** persistir uma derivação é estado duplicado — exatamente a classe de defeito que a fila única matou (política ≠ mecânica). **Opção A escolhida:** extrair de `credit.js` a regra hoje inline no watch (`:262-285`) para `deriveStatus({balance, monthDebit, cap, warnPct})` **pura**; `statement()` e `watch()` a consomem; `CREDIT_WARN_PCT` continua env única. `mode: 'QUOTA'` e plataforma indisponível devolvem `status: null` (a UI mostra "indisponível", nunca inventa OK — promessa registrada na F8b).

### 3.3 Chaves editáveis pelo cliente: allowlist no registry, v1 mínima

`clientWritable: true` **só** em `CREDIT_MONTHLY_CAP` (P5). Rejeitada a alternativa "todas as chaves com faixa": retenções e arquivo são compliance/pricing (`RETENTION_EVENTS_DAYS` destrava expurgo de evidência; `ARCHIVE_RETENTION_DAYS` é item de tier — P7 do master), e `MAX_SOURCES`/`MIN_SCAN_MINUTES` são **do tier, não do cliente**. Evoluir a lista é editar a flag no registry + i18n — nenhuma mudança de mecânica; a decisão de PRODUTO de abrir cada chave fica com o operador, registrada aqui como sede.

### 3.4 Split dos apps: substituição, não convivência

`ctx-settings` é removido **na mesma entrega** em que `ctx-notify` nasce (P1). Rejeitado manter os dois (mesmo escopo em dois IDs = drift garantido) e rejeitado "renomear depois": app federado em Work Zone de cliente custa re-import/comunicação; hoje o custo é zero. A remoção segue a receita inversa do `new-app-guide.md` (docs do repo do shell) (5 superfícies) + os atos de cockpit do operador (re-export/import do CDM — mesmos passos do [runbook de federação](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md) usados na F7). Gatilho declarado da [DT-CTX-SHELL-ROTA-ORFA-01](../../debt/DIVIDAS_PENDENTES.md) ("qualquer trabalho de roteamento/onboarding no shell") **dispara**: a decisão da rota órfã entra na ETAPA de integração (§8).

### 3.5 Actions de arquivamento passam a `TenantAdmin`

`checkArchiveDestination`/`setArchiveMode`/`replayArchive` mudam de `Admin` para `TenantAdmin`: modo de arquivamento é configuração do tenant inteiro (custódia de evidência), o mesmo charter do kill-switch de notificação — a assimetria atual não tem racional registrado. Custo: nenhum consumidor de UI existia; docs de API e testes de authz atualizam junto (TC-ADM-10). Rejeitado `['Admin','TenantAdmin']` (OR): afrouxa em vez de corrigir.

### 3.6 Tabela de corrida

Sem tabela de corrida: nenhum caminho novo grava linhas que caminho existente também grave. O único outro escritor de `TenantSettings` é o DELETE do purge no unsubscribe (`mtx/sidecar/lib/platform.js:58,150`) — fase de vida disjunta; um UPSERT que perca a corrida com o purge é linha órfã removida pelo mesmo purge (idempotente, re-verificado em TC-ADM-6b).

### 3.7 Diagrama

```
ctx-admin (TenantAdmin/Viewer)                srv (MainService)                  provider HDI
┌─────────────────────────────┐   OData   ┌──────────────────────────┐   hdb   ┌──────────────┐
│ Consumo & Crédito           │──────────▶│ getCreditStatement       │────────▶│ CreditGrants │
│  saldo·projeção·PLAT×AI     │           │  + deriveStatus (pura)◀──┼─┐       │ TenantSettings│
│  banner status/fator        │           │ ConsumptionCounters (RO) │ │mesma  └──────────────┘
│ Histórico mensal            │           │ listTenantParameters NOVA│ │regra         ▲
│ Parâmetros (faixa/efeito/?) │──────────▶│ setTenantParameter  NOVA │─┼── writeTenantSetting (UPSERT)
│ Arquivamento (modo+sonda)   │──────────▶│ set/checkArchive… (TAdm) │ │
└─────────────────────────────┘           └──────────────────────────┘ │
ctx-notify (TenantAdmin)                   worker: credit-watch ───────┘ (consome deriveStatus)
│ kill-switch · template │                 (fator de cadência — inalterado)
```

---

## 4. Implementação

### 4.1 `srv/lib/platform-reader.js` — escrita governada

```js
// NOVA — ao lado dos readers; mesma mecânica (lazy client, retry, SET SCHEMA).
// UPSERT pela PK composta (TENANT_TENANTID, PARAMNAME); aliases/casing como nos readers.
async writeTenantSetting(tenantId, name, value) {
  if (!available) throw Object.assign(new Error('platform_unavailable'), { code: 'platform_unavailable' });
  if (!tenantId || !name) throw new Error('writeTenantSetting: tenantId e name obrigatórios');
  await db.run(
    `UPSERT ${T_TENANT_SETTINGS} (TENANT_TENANTID, PARAMNAME, PARAMVALUE)
     VALUES (?, ?, ?) WITH PRIMARY KEY`,
    [tenantId, name, String(value)]
  );
}
```

Sem binding → **fail-closed com erro tipado** (`platform_unavailable`, 503): escrita não tem fallback — divergência deliberada dos readers (que são fail-open/safe) e documentada no cabeçalho do arquivo. Contrato do `UPSERT ... WITH PRIMARY KEY` no HANA: **medir na ETAPA de execução** (norma 3 do ADR-0020) — fallback conhecido: UPDATE-então-INSERT no mesmo ponto.

### 4.2 `srv/lib/tenant-settings-registry.js` — dimensão `clientWritable`

```js
// ANTES (linha 38)
CREDIT_MONTHLY_CAP: { type: 'int', min: 0, max: 1000000, default: 0, zeroDisables: true },
// DEPOIS
CREDIT_MONTHLY_CAP: { type: 'int', min: 0, max: 1000000, default: 0, zeroDisables: true, clientWritable: true },
// + export: function isClientWritable(name) { return !!REGISTRY[name]?.clientWritable; }
```

### 4.3 `srv/service.cds` + `srv/service.js` — as duas superfícies novas

```cds
/** Parâmetros do tenant: valor efetivo, origem e faixa — para a tela explicar o efeito. */
@(requires: ['TenantAdmin'])
function listTenantParameters() returns array of TenantParameter;
type TenantParameter { name: String(40); value: String(40); effective: Integer;
                       source: String(10); /* DEFAULT|TIER|OVERRIDE */
                       min: Integer; max: Integer; clientWritable: Boolean; }

/** Escreve UM parâmetro do próprio tenant. Chave fora do registry → 400; sem clientWritable → 403. */
@(requires: ['TenantAdmin'])
action setTenantParameter(name: String(40), value: String(40)) returns TenantParameter;
```

Handler de `setTenantParameter` (ordem fixa): `isKnownParam` → 400 `unknown_setting`; `isClientWritable` → 403 `setting_not_client_writable`; `validateSetting` → 400 `setting_out_of_range` (com faixa na mensagem); `writeTenantSetting(req.tenant, name, normalizado)`; **emissão de auditoria** via serviço `audit-log` (evento de modificação de configuração — mesmo canal do observador existente em `srv/service.js:2549`, que de quebra dá ao `auditRecords` o primeiro emissor de operação normal); resposta = linha re-lida por `listTenantSettings` + clamp. `listTenantParameters` compõe registry + `readTenant` (tier) + `listTenantSettings` e marca `source`. `CreditStatement` ganha `status: String(10)` e `degradeFactor: Integer` (nulos em `QUOTA`/indisponível).

### 4.4 `srv/lib/credit.js` — regra única de status

Extrair a derivação inline do watch (`:262-285`) para `deriveStatus({balance, monthDebit, cap, warnPct})` → `{status: 'OK'|'WARN'|'EXHAUSTED', factor: 1|CREDIT_DEGRADE_FACTOR}` (pura, sem I/O); `watch()` e `statement()` passam a chamá-la — o watch mantém cache/TTL e o `scheduleNext` intacto. Guarda E call site: TC-ADM-8 falha se `statement()` reimplementar a regra (asserção por referência de função exportada).

### 4.5 Shell — `ctx-notify`, `ctx-admin`, remoção do `ctx-settings`

`ctx-notify`: migração 1:1 da view/controller do `ctx-settings` (Settings.view.xml 463 L / controller 545 L), IDs e i18n renomeados conforme `new-app-guide.md` (docs do repo do shell); nenhum contrato de backend muda. `ctx-admin`: freestyle (app de referência: `ctx-settings` atual — painéis + `user-scopes`), 3 painéis (§9.4). Integração: 5 superfícies × 2 apps novos + remoção completa do antigo; rebuild `dist/` de cada app tocado (apps servem de `dist/`).

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Request | Esperado |
|---|---|---|---|---|
| TC-ADM-1 | happy path do teto | TenantAdmin | `setTenantParameter('CREDIT_MONTHLY_CAP','500')` | 200; linha UPSERTada; resposta `source:'OVERRIDE', effective:500` |
| TC-ADM-2 | guard de papel | Viewer e Admin | mesma action | 403 nos dois (só TenantAdmin) |
| TC-ADM-3 | chave não-writable | TenantAdmin | `setTenantParameter('RETENTION_EVENTS_DAYS','90')` | 403 `setting_not_client_writable`; nada escrito |
| TC-ADM-4 | faixa | TenantAdmin | valor `-1` e `1000001` | 400 `setting_out_of_range` com faixa na mensagem |
| TC-ADM-5 | fail-closed | binding de plataforma ausente | action | 503 `platform_unavailable`; nada escrito |
| TC-ADM-6 | fronteira de tenant | 2 tenants no teste | escrita no tenant A | linha só em A (SQL no provider); action não aceita tenant no payload |
| TC-ADM-6b | corrida com purge | unsubscribe após escrita | purge do sidecar | 0 linhas do tenant restam (idempotência mantida) |
| TC-ADM-7 | extrato estendido | débito corrente > cap | `getCreditStatement` | `status:'EXHAUSTED'`, `degradeFactor` = env; `QUOTA` → `status:null` |
| TC-ADM-8 | paridade worker×extrato | — | unit | `watch()` e `statement()` referenciam a MESMA `deriveStatus`; mutação na regra quebra os dois |
| TC-ADM-9 | listagem | override + default | `listTenantParameters` | 9 chaves, `source` correto por chave, faixa presente |
| TC-ADM-10 | papel do arquivo | Admin sem TenantAdmin | `setArchiveMode` | 403 (novo papel); TenantAdmin → 200 |
| TC-ADM-11 | i18n | `Accept-Language: pt` e `en` | erros e rótulos | mensagens resolvidas nos 2 idiomas; paridade `check-i18n` verde |
| TC-ADM-12 | shell 5 superfícies | — | `npm run lint` (shell) | `check-apps`/`check-deps`/`check-urls`/`test-verbos-runtime` verdes com `ctx-admin`+`ctx-notify` e SEM `ctx-settings` |

### 5.2 Cadeia de observação — teto e degradação vistos na tela (DEV)

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | TenantAdmin salva teto 10 no `ctx-admin` | resposta 200 da action com `source:'OVERRIDE'` | `cf logs mav-ctx-srv --recent` |
| 2 | linha no provider | `SELECT PARAMVALUE FROM MAV_CONTEXT_PLATFORM_TENANTSETTINGS WHERE TENANT_TENANTID='<t>' AND PARAMNAME='CREDIT_MONTHLY_CAP'` → `'10'` | §4 do runbook DEV |
| 3 | extrato reage | `getCreditStatement` → `status:'EXHAUSTED'` (débito do mês > 10), `degradeFactor:4` | TC-ADM-7 local antes |
| 4 | tela renderiza | banner de degradação visível no painel Consumo; saldo/projeção/decomposição preenchidos | console/network do navegador |
| 5 | worker coerente | log `[credit] … status=EXHAUSTED` no tick seguinte do `credit-watch` (mesma regra) | `cf logs mav-ctx-worker --recent` |
| 6 | trilha | evento de configuração no ALS + `auditRecords` do mês > 0 | `SELECT value FROM …ConsumptionCounters WHERE metric='auditRecords'` |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Escrita de plataforma no caminho de request (driver `hdb`, conexão lazy) | Latência/503 na 1ª escrita | Operação rara (knob), retry herdado do client; fail-closed tipado (TC-ADM-5); nenhuma leitura de tela depende da escrita |
| R2 | Remoção de app federado no Work Zone (CDM em cache no site do cliente) | Tile morto/404 no DEV até re-import | Passos de cockpit do operador na ETAPA de integração (mesma receita da F7); fallback standalone valida antes; rota órfã decidida junto (gatilho da DT-CTX-SHELL-ROTA-ORFA-01) |
| R3 | Regra de status divergir entre worker e extrato numa manutenção futura | Banner mente | Função única exportada + TC-ADM-8 (guarda E call site) |
| R4 | `auditRecords` ganha o 1º emissor de operação normal — custo ALS repassado passa a correr | Fatura inesperada no DEV | Volume ínfimo (1 evento por escrita de knob); métrica já é repassada por desenho (P15 do master) |
| R5 | IA-F0 corre em paralelo (`aiTokens`/`AiConsumptionCounters`) | Painel de consumo nasce sem linha de IA | Extrato já decompõe por grupo — linha AI aparece sozinha quando o emissor nascer; **nenhum acoplamento de código**; nota de coordenação enviada ao PLAN_CTX_IA_FUNDACAO (alinhamento de granularidade é decisão de LÁ) |
| R6 | `ctx-notify`/`ctx-admin` são o 1º split de app do shell | Esquecimento de superfície | `check-apps` cobre as 5 por construção; checklist §7 exige grep de ausência do id antigo |

---

## 7. Checklist

- [ ] `grep -n "clientWritable" srv/lib/tenant-settings-registry.js` → flag em `CREDIT_MONTHLY_CAP` E helper exportado; `grep -n "isClientWritable" srv/service.js` → call site no handler (guarda E consumidor)
- [ ] `grep -n "writeTenantSetting" srv/lib/platform-reader.js srv/service.js` → definição + call site único; `grep -rn "UPSERT" srv/ --include=*.js` → só em `platform-reader.js` (L5 mantido)
- [ ] `grep -n "deriveStatus" srv/lib/credit.js` → definição + 2 call sites (`watch`, `statement`)
- [ ] `grep -n "requires.*TenantAdmin" srv/service.cds` → inclui `setTenantParameter`, `listTenantParameters`, `setArchiveMode`, `checkArchiveDestination`, `replayArchive`
- [ ] `grep -rn "ctx-settings" mav-context-engine-shell/ --include=*.{json,yaml,js,xml}` → **0 hits** (5 superfícies limpas); `grep -c "ctx-admin" mav-context-engine-shell/approuter/xs-app.json` → 4 rotas (idem `ctx-notify`)
- [ ] `node --check` nos módulos tocados; `npm test` (backend) e `npm run lint` (shell) verdes sem regressão vs baseline
- [ ] `npm run lint:docs` verde com docs de API atualizadas (05/06 + `.http`) e INDEX regenerado

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 1 | Registry (`clientWritable`) + `writeTenantSetting` + probe do contrato UPSERT (§4.1–4.2) | `srv/lib/tenant-settings-registry.js`, `srv/lib/platform-reader.js` |
| 2 | `deriveStatus` + extensão do `CreditStatement` + refactor do watch (§4.4) | `srv/lib/credit.js`, `srv/service.cds` |
| 3 | Superfícies OData + auditoria + papéis do arquivo (§4.3, §3.5) + i18n backend | `srv/service.cds`, `srv/service.js`, `_i18n/*` |
| 4 | Suítes backend TC-ADM-1..11 | `test/lib/`, `test/integration/` |
| 5 | `ctx-notify` (migração) + remoção do `ctx-settings` das 5 superfícies (§4.5) | `mav-context-engine-shell/apps/*`, approuter, `mta.yaml`, `cdm.json`, launchpad |
| 6 | `ctx-admin` (3 painéis) + rotas/tile/CDM + rebuild `dist/` | `mav-context-engine-shell/apps/ctx-admin/` |
| 7 | Docs de API (05/06 + requests), features, ROTEIRO/master (estado) + lints/suites vs baseline (§7) | `docs/*` |

---

## 9. Frontend — app UI5

### 9.1 Posicionamento

| Campo | Valor |
|---|---|
| **Shell** | `mav-context-engine-shell` (ADR-0002/0013 — duas superfícies, um artefato) |
| **Justificativa** | Configuração crítica e consumo são do **admin do tenant** (dados agregados, sem PII); notificação/e-mail é operação recorrente de outro perfil — por isso dois apps (P1) |
| **Serviços consumidos** | `odata/v4/main`: `getCreditStatement`, `ConsumptionCounters`, `listTenantParameters`, `setTenantParameter`, `ArchiveSettings`, `checkArchiveDestination`, `setArchiveMode` (ctx-admin); `NotificationSettings`, `NotificationTemplates`, `uploadNotificationTemplate`, `setTemplateMode` (ctx-notify) |
| **Roles** | `Viewer` (consumo/histórico RO), `TenantAdmin` (parâmetros, arquivo, notificação); detecção via `shared/user-scopes` (`myScopes`) |
| **App de referência** | `ctx-settings` atual (painéis + gating por escopo) — vira a base literal do `ctx-notify` |

### 9.2 Escopo do app

`ctx-admin` faz: extrato de crédito (saldo, projeção, decomposição, pesos, banner de status), histórico mensal de consumo, leitura+edição de parâmetros do registry (só `clientWritable` editável; demais visíveis com origem/faixa), modo de arquivamento com sonda. `ctx-notify` faz: exatamente o `ctx-settings` de hoje.

**Fora de escopo:**

- Badge/visão de `JobStatusSummary` — segue item R6 registrado ([done/PLAN_CTX_OBSERVABILIDADE_WORKER.md](PLAN_CTX_OBSERVABILIDADE_WORKER.md)); operações vivem no `ctx-runs`
- Extrato de crédito por mês HISTÓRICO (crédito, não unidades) — exige `getCreditStatement(period)`; frente futura quando houver demanda (o histórico de UNIDADES já atende auditoria de consumo)
- Linha/painel de IA com dado real — nasce sozinha via grupo AI do extrato quando a IA-F0 emitir `aiTokens` (R5); nenhum placeholder
- Compra de crédito/upgrade de plano — F8c (Store); tela de fonte push — [DT-CTX-PUSH-SOURCE-UI-01](../../debt/DIVIDAS_PENDENTES.md)

### 9.3 Integração com backend

Tudo por `AppUrl.odata()` (contrato de URL §5.6 do [ui5-frontend.md](../../standards/ui5-frontend.md)). `getCreditStatement` é action POST sem payload; `ConsumptionCounters` lida com `odata-paging` (>1000 improvável, mesmo assim padrão); `setTenantParameter` payload `{name, value}` — exibir erro do servidor **verbatim** (contrato de erro). Referência: [06_Credito_e_Consumo.md](../../api/06_Credito_e_Consumo.md) e [05_Autorizacao_e_Onboarding.md](../../api/05_Autorizacao_e_Onboarding.md).

### 9.4 UX

```
ctx-admin ─ IconTabBar
┌──────────────────────────────────────────────────────────────┐
│ [Consumo & Crédito] [Histórico] [Parâmetros] [Arquivamento]  │
├──────────────────────────────────────────────────────────────┤
│ ⚠ Banner (status WARN/EXHAUSTED: fator + "coleta não para")  │
│ Saldo ███  Projeção: ~N dias   Débito do mês: X cr           │
│   Plataforma X₁ cr · IA X₂ cr        pesos v1.0.0 (?)        │
│ ┌ métrica │ unidades │ peso │ créditos ┐  ← mês corrente     │
├──────────────────────────────────────────────────────────────┤
│ Histórico: tabela mês(desc) × métricas (rótulos de negócio)  │
│ Parâmetros: nome │ efetivo │ origem │ faixa │ (?) │ [editar] │
│   → só CREDIT_MONTHLY_CAP com botão; demais RO c/ explicação │
│ Arquivamento: modo atual │ [verificar destino] │ [alternar]  │
└──────────────────────────────────────────────────────────────┘
```

Estados especiais: `balance:null` → "extrato indisponível" (nunca zero); `mode:'QUOTA'` (FREE) → cartão de cota no lugar de saldo; histórico vazio → estado vazio com explicação.

### 9.5 Fluxo inicial do usuário

1. `session-guard` + `myScopes` → `isTenantAdmin`/`isViewer`; 2. carga paralela: `getCreditStatement` + `ConsumptionCounters` (24 meses) ; 3. abas Parâmetros/Arquivamento só carregam ao focar (lazy); 4. default: aba Consumo & Crédito.

### 9.6 Regras de negócio e permissões por role

| Role | Pode ver | Pode executar | Restrições |
|---|---|---|---|
| Viewer | Consumo, histórico, extrato | Nada | Abas Parâmetros/Arquivamento com controles desabilitados (estado explicado; a UI esconde, o backend barra — L10) |
| TenantAdmin | Tudo | `setTenantParameter`, `setArchiveMode`, `checkArchiveDestination` | Erros do servidor exibidos verbatim; 403 nunca mascarado como sessão expirada |

Ciclo do status no banner: `OK → WARN (≥ (100−CREDIT_WARN_PCT)% do teto/saldo) → EXHAUSTED (fator aplicado)` — sempre com a frase "coleta e notificação não param" (ADR-0011 §4).

### 9.7 Arquivos e integração no shell

Criar: `apps/ctx-admin/{webapp/…, ui5.yaml, ui5-deploy.yaml, package.json}` e `apps/ctx-notify/{…}` (migração). Modificar: `approuter/xs-app.json` (4 rotas × app novo, −4 do antigo), `approuter/url-normalizer.js` (lista `APPS`), `mta.yaml` (2 módulos html5 novos, −1), `workzone/cdm.json` (3 inserções × app no catálogo Configuração, −ctx-settings), `apps/ctx-launchpad` (tiles). Manifests com `sap.cloud.service: mavctxengine` idêntico e `crossNavigation.inbounds` (`CtxAdmin-manage`, `CtxNotify-manage`). Apps servem de `dist/` — rebuild na entrega.

### 9.8 Verificação do frontend

- [ ] `check-apps`/`check-deps`/`check-urls`/`check-i18n` verdes com os 2 apps e sem o antigo
- [ ] `test-verbos-runtime` cobre os verbos novos (salvar teto, alternar modo de arquivo) via dublê da ExtensionAPI
- [ ] Fluxo ponta a ponta no DEV nas DUAS superfícies (standalone + Work Zone após re-import do CDM — ato do operador), inclusive Viewer sem escrita e o banner de degradação da cadeia §5.2
