# PLAN — Onda de correção de arquitetura: destinations tenant-aware (ADR-0023), ciclo de ativação de packs (herança Sentinel) e limpeza de documentos vivos

**TL;DR:** Corrigir em uma onda os três defeitos estruturais identificados pelo operador após F4/F5: (A) a resolução de destinations de FONTE passa a ser **tenant-aware** (ADR-0023 — o cliente cadastra as fontes na própria subaccount; fallback ao provider proibido; cache por tenant), com migração do DEV para ler o audit log **do consumer**; (B) o ciclo **ativar/desativar matriz** herdado do Sentinel entra no modelo (`ContentPacks.enabled`, cópia de pack nasce **inativa** — "publicar em draft deixa inativo", invariante de auditoria do operador) junto com a chave estável `ruleKey` ≠ `name` (fecha a DT-CTX-PACK-RULEKEY-01); (C) a política de **limpeza de documentos vivos** vira norma (documentos descrevem O QUE É; ADR substituída sai do diretório ativo para `adr/archived/` — histórico preservado e navegável, fora da rotina) e é aplicada: ADR-0019 e ADR-0003 movem para `archived/`, com todos os links ajustados.
**Status:** Executado

> ✅ **EXECUTADO E VALIDADO EM RUNTIME — 2026-08-08** (par: [PROMPT_CTX_CORRECAO_ARQUITETURA](PROMPT_CTX_CORRECAO_ARQUITETURA.md))
>
> **Entregue:** as três frentes, com 48 arquivos tocados (+1454/−326), `npm test` **16 suítes / 0 fail** e as guardas provadas por mutação (M-A1/A2/A3, M-B1/B2/B3, M-C2). No DEV `us10-001`, tenant `90ea880a-…9715`: a fonte passou a ler a destination cadastrada **na subaccount do cliente** (32 eventos novos com `tenant=963fdab6-…`, contra os 600 anteriores com o `tenant` da MAV), a guarda anti-fallback devolve `destination_tenant_context_required`, o ciclo de ativação de packs funciona ponta a ponta (cópia nasce inativa → `setPackEnabled` com trilha → baseline recusa desativação) e o `ruleKey` migrou nas 6 regras do catálogo. As DTs `DT-CTX-PACK-RULEKEY-01` e `DT-VALIDATION-RUNTIME-PENDING-01` fecharam em [`DIVIDA_TECNICA_RESOLVIDA.md`](DIVIDA_TECNICA_RESOLVIDA.md) §3.
>
> **O que a execução ensinou (o mais valioso desta onda):** o PLAN assumia que passar `iss` bastava para isolar o tenant. **Não bastava, em três camadas.** (1) O default `selectionStrategy: subscriberFirst` é literalmente `subscriber || provider`. (2) Mais fundo: `getDestination` é **agregador** — consulta env var, registro em memória e *service bindings do próprio app* antes do acessor tenant-aware, e nenhum desses olha `iss`; provado com dois tenants recebendo a mesma destination do provider. (3) Fora do código, o Destination Service **não era dependência da assinatura**: o token de subscriber falhava com 401 `invalid_client` e o SDK caía no provider em silêncio. Nenhuma das três apareceria em teste — todas foram medidas contra o SDK e contra a conta real na ETAPA 0, antes da primeira linha de código. A lição virou pitfall §4.10 e §4.11.
>
> **Herança confirmada:** a separação `active` × `status` do Sentinel (`RuleMatrices`) tinha razão de ser — publicar e ativar são atos distintos, e o invariante ("draft nasce inativo") agora é asserção de teste, não convenção. **Resíduo:** `DT-CTX-ATIVACAO-UNIDADE-01` — a cópia de UMA regra ainda nasce ativa e publicada; alinhar ou justificar é decisão do operador.
**Dependências:** [ADR-0023](../../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) (Aceito 2026-08-08) · [ADR-0022](../../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) · [ADR-0006](../../architecture/adr/ADR-0006-canal-de-notificacao.md) (inalterado — canal central segue no provider) · F4/F5 executadas ([`done/`]()) · DT que este PLAN fecha: [DT-CTX-PACK-RULEKEY-01](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md) · Referência de herança: `sentinel/db/schema.cds:51-77` (`RuleMatrices.active` SEPARADO de `status` draft/published) — harvest §1.5, leitura obrigatória.
**Escopo:** Service/Worker (resolução tenant-aware; ativação de packs) | Schema (2 entidades alteradas) | Catálogo (`ruleKey`) | Docs/process (política de limpeza + remoções + relink) | Testes | Runtime DEV (migração da fonte para o consumer). **Sem** UI (F7) e **sem** canais avançados (F5b).
**Arquivos afetados:**
- `srv/lib/destinations.js` — pontos de entrada explícitos `resolveSourceDestination` (subscriber OBRIGATÓRIO, `iss`) × `resolveChannelDestination` (provider); **cache por (tenant, nome)** — o cache atual por nome vazaria destination entre tenants (`destinations.js:118/124`)
- `srv/worker/loop.js` + `srv/connectors/scan.js` — `subdomain` do tenant viaja no ctx (o `platform-reader` já o projeta) até o resolve da fonte
- `srv/lib/errors.js` — `destination_tenant_context_required` (novo)
- `db/schema.cds` — `ContentPacks`: `enabled` + trilha de ativação + `origin` (MAV|USER); `Rules.ruleKey`
- `srv/packs/btp-audit-baseline.v1.json` — `ruleKey` por regra (bump 1.0.2)
- `srv/lib/content-packs.js` — `assertValid` exige `ruleKey`; `syncPlan` casa por `ruleKey` (fallback por nome, uma única migração); ignora packs `origin USER` explicitamente
- `srv/lib/pack-sync.js`, `srv/lib/classifier.js` — gate de pack desabilitado na avaliação
- `srv/service.js`/`service.cds` — `copyContentPack` passa a criar **pack do cliente** (`origin USER`, `enabled=false` — draft→inativo) agrupando as cópias; action `setPackEnabled` com trilha
- `docs/architecture/adr/README.md` — política nova (§4): substituída = movida para `archived/` no mesmo ato; anti-padrão invertido; tabela "Arquivadas" no índice
- `docs/architecture/adr/archived/` — **NOVA (criada neste PLAN)**: recebe `ADR-0019-*.md` e `ADR-0003-*.md` (conteúdo intacto, Status `Substituída por ADR-NNNN`)
- `AGENTS.md` — invariante de limpeza de documentos vivos
- ~17 docs ativos com link ao ADR-0019 → reapontados ao 0023; 5 arquivos em `done/` → link reapontado para `archived/` (histórico legível E navegável)
- `docs/api/02_Ingestao_e_Fontes.md`, runbook §5.2, ROTEIRO §4.5/§4.5b, master (§1.5/§2.2/§3.3/checklist) — cadastro no cockpit **do cliente**; Cloud Connector da F4b na subaccount **do cliente**
- `test/lib/test-destinations.js`, `test/lib/test-pack-sync.js`, `test/integration/*` — casos novos + proibitivos

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **ADR-0023 é a lei** (Aceito): destination de FONTE vive na subaccount do assinante; resolução com `jwt` (request) ou `iss` = subdomínio do subscriber (workers); **fallback ao provider PROIBIDO para fontes**; canal central (`SMTP_MAIL`) e serviços por binding permanecem no provider | Dois pontos de entrada NOMEADOS no ponto único (fonte×canal) em vez de flag booleana — a distinção fica grepável e impossível de esquecer; o `resolve()` genérico atual morre |
| P2 | **Cache de destination é por (tenant, nome)** — o cache atual (`destinations.js:118`) é por nome puro: com resolução tenant-aware, o tenant B receberia a destination cacheada do tenant A homônima. É a mesma classe de defeito do ADR-0019, na camada seguinte | Chave `${tenantKey}::${name}` (`@provider` para canal); teste de vazamento com 2 tenants e mutação que remove o tenant da chave |
| P3 | **Ativação de matriz é herança devida do Sentinel** (diretriz do operador, 2026-08-08): `RuleMatrices.active` era SEPARADO de `status` draft/published (`sentinel/db/schema.cds:59/69`). No nosso modelo, "matriz" = ContentPack: `ContentPacks.enabled` liga/desliga o pack inteiro (classifier ignora as regras de pack desabilitado); `Rules.enabled` continua existindo por regra (as duas dimensões compõem, como no Sentinel) | Baseline instalada continua ativa por default (instalar é o opt-in — P7 zero-config); desligar o pack é o caminho grosso, desligar regra é o fino |
| P4 | **Invariante de auditoria do operador**: *"publicar matriz deve sempre deixar o status 'inativo' quando ela está em modo 'draft'"* — publicação e ativação são atos DISTINTOS e auditáveis. Aplicação: **cópia de pack** (o draft do cliente) nasce `enabled=false` e agrupa as regras copiadas num pack `origin USER`; ativar é ato explícito (`setPackEnabled`) com trilha (`enabledChangedBy/At`). Regra avulsa do cliente já respeita o espírito (rascunho sem publicação é inerte por construção — classifier ignora regra sem `currentVersionNo`) | O `copyContentPack` atual (F5), que solta regras avulsas ativas, é CORRIGIDO: cópia vira unidade coesa, inativa até revisão — auditoria enxerga "conteúdo existia, publicado, deliberadamente inativo" |
| P5 | **`ruleKey` ≠ `name`** (decisão do operador na DT-CTX-PACK-RULEKEY-01): identidade estável no JSON do pack (slug imutável) + `Rules.ruleKey`; `name` vira rótulo livre. `syncPlan` casa por `ruleKey`; packs instalados sem a chave migram por nome **uma única vez** (o sync grava a chave na primeira passada) | Rename de regra deixa de resetar o estado do cliente; a DT fecha neste PLAN |
| P6 | **Política de limpeza de documentos vivos** (diretriz do operador, refinada em 2026-08-08): *"o projeto deve manter O QUE É, não catalogar eternamente O QUE DEIXOU DE SER"* — mas o histórico do ADR **é mantido**, em subpasta própria (misturar vigente e morto no mesmo diretório confunde o operador). ADR substituída é **MOVIDA para `docs/architecture/adr/archived/`** no mesmo ato, com conteúdo intacto e Status `Substituída por ADR-NNNN`; o diretório ativo contém só o vigente; o sucessor carrega o resumo do que mudou; números nunca são reutilizados | O README dos ADRs legisla HOJE o contrário ("ADR nunca é apagado" *do diretório* — a permanência no mesmo diretório é o defeito) — a §4 e os anti-padrões são reescritos; AGENTS.md ganha o princípio como invariante; ADR-0019 **e** ADR-0003 (Substituída desde a F0) movem para `archived/` com relink completo |
| P7 | **Links não quebram**: docs **ativos** reapontam para o sucessor (0019→0023, 0003→0014 — o vigente é o que a rotina deve ler); pares arquivados em `done/` reapontam para `archived/ADR-NNNN-*.md` (histórico navegável, lint de links continua exigindo resolução) | Regra geral registrada no README dos ADRs para os próximos arquivamentos |
| P8 | **Migração DEV faz parte da porta 3**: o operador cria instância `auditlog-management` + service key + destination `MAV.connectorType=AUDITLOG` **na subaccount do CONSUMER** (`Customer Consumer Subaccount Template`); a fonte do tenant passa a ler o audit log **do consumer** — a primeira validação honesta do produto real. A destination homônima do provider é removida pelo operador ao final (higiene) | Sem os ativos do consumer, as etapas de runtime da Frente A ficam DEFERIDAS (mesmo padrão F4/F5); o restante não bloqueia |
| P9 | **Harvest** (§1.5 do master): o padrão `iss`/`requireSubscriberContext` do `auditlog-connector.js` do Sentinel — removido na adaptação da F4 por obediência ao ADR-0019 — é **restaurado** como referência da guarda anti-fallback; leitura dos fontes é sub-passo obrigatório do PROMPT | O produto volta a ter a defesa que a referência operava em produção |

*Sem correção de premissa herdada além das já registradas no ADR-0023 — §0.1 omitida.*

---

## 1. Contexto

### 1.1 Estado atual (e a análise de "problemas similares" pedida pelo operador)

Varredura completa feita em 2026-08-08. Defeitos da MESMA classe do ADR-0019 (recurso do tenant tratado como do provider, ou herança do Sentinel perdida):

1. **`destinations.js` resolve sem contexto de tenant** (`resolve()` único, `getDestination({destinationName})` — F4) e **cache por nome puro** (`:118/124`) — no modelo tenant-aware, vazamento cross-tenant de destination cacheada. *(Corrigido na Frente A.)*
2. **Runtime DEV lê o audit log do PROVIDER** como se fosse do tenant (fonte aponta para `mav-ctx-auditlog-mgmt` do provider) — mascarou o defeito do 0019 nas F4/F5. *(Migração na Frente A.)*
3. **F4b/Cloud Connector**: gatilho e textos (master §8, ROTEIRO §4.5b) não dizem QUAL subaccount — no modelo antigo seria a da MAV, o que é inaceitável (on-premise do cliente plugado na conta do fornecedor). *(Emendas na Frente A.)*
4. **Docs instruem cadastro no cockpit do provider** (runbook §5.2; `02_Ingestao_e_Fontes.md` §1; master §2.2 nota). *(Reescritos na Frente A.)*
5. **Ativação de matriz não foi herdada**: Sentinel tinha `RuleMatrices.active` + `status` draft/published como dimensões separadas (`sentinel/db/schema.cds:51-77`); nosso `ContentPacks` não tem `enabled`, e o `copyContentPack` da F5 solta regras avulsas **ativas** — o draft do cliente nasce valendo, sem o ato deliberado de ativação que a auditoria exige. *(Frente B.)*
6. **Política documental em contradição com a diretriz do operador**: `adr/README.md §4` ("ADR nunca é apagado") e anti-padrão explícito contra remoção; ADR-0003 (substituída desde a F0) e agora ADR-0019 acumulam texto morto em documento vivo. 17 arquivos ativos linkam o 0019. *(Frente C.)*
7. **Conferido e SEM defeito** (registro do que foi olhado): canal central no provider (ADR-0006 — deliberado, confirmado pelo operador); Object Store no provider com prefixo (ADR-0008 — deliberado; modo avançado por tenant já desenhado na F6b §4.6c do master); serviços por binding (HANA/XSUAA/ALS — corretos); `platform-reader` (dado de plataforma, provider — correto); mail-channel resolve no provider (correto, mas passa a usar o ponto de entrada NOMEADO para ficar explícito).

### 1.2 Problema

Sem a Frente A, o produto não lê os ambientes do cliente — lê os da MAV. Sem a Frente B, o cliente não tem o controle de ativação que o Sentinel já dava (e o draft do cliente nasce valendo — furo de auditoria). Sem a Frente C, o repositório passa a acumular decisões mortas em documentos de rotina, contra a diretriz explícita do operador.

### 1.3 Objetivo (verificável)

1. **Fonte tenant-aware provada**: SQL em `MAV_CONTEXT_EVENTS` mostra eventos cujo campo `tenant` (do registro cru do Audit Log) é o **subaccount do consumer** — não o do provider; fonte sem contexto de subscriber → `destination_tenant_context_required`, e em NENHUM caminho a destination homônima do provider é lida (teste proibitivo TC-CTX-27).
2. **Cache sem vazamento**: 2 tenants com destination de mesmo nome recebem objetos distintos (TC-CTX-28); mutação na chave do cache derruba o teste.
3. **Ciclo de ativação vivo**: `copyContentPack` gera pack `origin USER` com `enabled=false`; suas regras NÃO são avaliadas pelo classifier; `setPackEnabled(true)` (com trilha) as liga; desligar o pack baseline suprime a avaliação de todas as suas regras sem tocar cada uma.
4. **`ruleKey` operante**: rename de `name` no catálogo com `ruleKey` estável → sync trata como UPDATE (estado do cliente preservado), não como remove+create; pack instalado sem chave migra por nome na primeira passada.
5. **Higiene aplicada**: `ls docs/architecture/adr/*.md | grep -cE "0019|0003"` → 0 e `ls docs/architecture/adr/archived/ | grep -cE "0019|0003"` → 2; `grep -rn "ADR-0019" docs/ srv/ db/ test/ | grep -v done | grep -v archived | grep -vE "aposentad|Arquivadas|substituíd"` → 0; lint de links exit 0; README dos ADRs com a política nova; AGENTS.md com o invariante.

---

## 2. Modelo de dados

| Recurso | Estado | Localização verificável |
|---|---|---|
| `ContentPacks.enabled` (Boolean not null default true) + `enabledChangedBy/At` + `origin` (String(10) `MAV\|USER`, default `MAV`) | **NOVOS (criados neste PLAN)** | `grep -n "enabled" db/schema.cds` na entity ContentPacks → 0 hoje |
| `Rules.ruleKey` (String(60), nullable — preenchida p/ `origin PACK` e cópias) | **NOVO (criado neste PLAN)** | `grep -n "ruleKey" db/schema.cds` → 0 hoje |
| `ContentPacks`, `Rules`, `Sources`, `Events` | **Existentes** | `db/schema.cds` (F2/F4/F5) |
| `resolveSourceDestination`/`resolveChannelDestination`, `setPackEnabled` | **NOVAS (criadas neste PLAN)** | `srv/lib/destinations.js`, `srv/service.*` |

Campos novos são aditivos (upgrade de frota ~3 s/tenant, medido nas frentes anteriores). Packs `origin USER` usam `packId` gerado (`user-<uuid8>`); `version` da cópia registra a versão de origem.

---

## 3. Arquitetura — decisões

### 3.1 Dois pontos de entrada nomeados no resolvedor (decisão central da Frente A)

| Critério | **A — `resolveSourceDestination` × `resolveChannelDestination` (escolhida)** | B — `resolve(name, type, {iss?})` com flag opcional |
|---|---|---|
| Guarda anti-fallback | Estrutural: o caminho de fonte NÃO TEM forma de rodar sem subscriber (parâmetro obrigatório, throw antes de qualquer lookup) | Um call site que esqueça o `iss` cai silenciosamente no provider — exatamente o defeito que o ADR-0023 proíbe |
| Grepabilidade | `grep resolveSourceDestination` lista todos os consumidores de fonte; checklist trivial | Indistinguível no grep |
| Cache | Cada entrada carrega seu tenantKey naturalmente | Chave condicional, fácil de errar |

**B rejeitada:** transforma a proibição central do ADR em convenção de chamada. **A escolhida** — invariantes: `resolveSourceDestination` exige `{ subdomain }` (throw `destination_tenant_context_required` sem ele); `resolveChannelDestination` é o ÚNICO caminho sem contexto (canal central, ADR-0006); nenhum outro arquivo chama `getDestination` (ponto único preservado).

### 3.2 Tabela de corrida

**Sem corrida nova** — declaração de omissão: a Frente A muda RESOLUÇÃO (leitura, sem escrita concorrente); a Frente B adiciona flags lidas pelo classifier, que roda single-flight por fonte (claim da F3); `setPackEnabled` é UPDATE simples por chave. Nenhum caminho novo alcança linhas de caminho existente em escrita.

### 3.3 Diagrama (ASCII)

```
                    ┌── FONTES (por tenant — ADR-0023) ─────────────┐
worker ctx{tenant,  │ resolveSourceDestination(name,type,{subdomain})│
 subdomain} ───────▶│   iss=https://<subdomain>.<uaadomain>          │──▶ destinations DA SUBACCOUNT
                    │   sem subdomain → THROW (nunca provider)       │    DO ASSINANTE (cockpit dele)
                    │   cache[`${subdomain}::${name}`]               │
                    └────────────────────────────────────────────────┘
                    ┌── CANAL CENTRAL (provider — ADR-0006) ────────┐
digest ────────────▶│ resolveChannelDestination('SMTP_MAIL')         │──▶ destination do PROVIDER
                    │   cache['@provider::SMTP_MAIL']                │
                    └────────────────────────────────────────────────┘
CLASSIFIER: regra elegível ⟺ rule.enabled ∧ rule.currentVersionNo ∧ (sem pack ∨ pack.enabled)
CÓPIA:  copyContentPack → ContentPacks{origin:USER, enabled:FALSE} + regras ruleKey herdado
        → setPackEnabled(true) [trilha enabledChangedBy/At] → passa a avaliar
SYNC:   casa por ruleKey (fallback name 1×, grava a chave); ignora origin USER
```

---

## 4. Implementação

### 4.1 Frente A — `destinations.js` tenant-aware

- `uaaDomain()`: lido 1× do binding XSUAA (`VCAP_SERVICES.xsuaa[].credentials.uaadomain`) — **shape medido na ETAPA 0 do PROMPT** (probe cola o valor real).
- `resolveSourceDestination(name, expectedType, { subdomain })`: sem `subdomain` → `asError(destinationTenantContextRequired(name))`; lookup `getDestinationWithTimeout({ destinationName: name, iss: 'https://' + subdomain + '.' + uaaDomain() })`; validação `MAV.*` inalterada; cache `${subdomain}::${name}`.
- `resolveChannelDestination(name)`: comportamento atual (provider), cache `@provider::${name}`.
- `scan.js`: `deps.resolve` → `resolveSourceDestination(source.destinationName, 'AUDITLOG', { subdomain: ctx.subdomain })`; `loop.js` propaga `subdomain` de `listTenants()` ao ctx do executor e das políticas.
- `mail-channel.js`: troca `getDestinationWithTimeout` direto por `resolveChannelDestination` (explícito).

### 4.2 Frente B — ativação de packs + `ruleKey`

- Schema (§2); catálogo: cada regra do pack ganha `ruleKey` slug (ex.: `auth-failed`, `service-binding-emitted`); `assertValid` exige presença+unicidade; bump `1.0.2`.
- `syncPlan`: casa por `ruleKey`; instalada sem chave → fallback por `name` e o plano inclui gravar a chave (migração única); packs `origin='USER'` retornam plano vazio (guarda explícita + teste).
- `classifier.loadPublishedRules`: junta o pack da regra (1 SELECT de packs desabilitados por execução) e exclui regras de pack `enabled=false`.
- `copyContentPack` (reescrita da F5): cria `ContentPacks{ packId: 'user-…', origin: 'USER', enabled: false, version: <origem> }` e as cópias com `pack_packId` do pack novo + `ruleKey` herdado; `copyRule` avulsa permanece como está (regra solta do cliente).
- `setPackEnabled(packId, enabled)`: action com trilha (`enabledChangedBy/At`); baseline **pode** ser desligada por pack? **Não** — pack com `baselineProtected=true` recusa `enabled=false` (mesma semântica da regra baseline; erro tipado existente `rule_baseline_protected` adaptado/pack).
- `pack-sync`: preserva `enabled` do pack (estado do cliente) — só conteúdo.

### 4.3 Frente C — política e aplicação

- `adr/README.md` §4: substituída = **movida para `archived/` no mesmo ato** (conteúdo intacto, só o Status atualizado para `Substituída por ADR-NNNN`; sucessor resume a mudança no Contexto); linha sai da tabela principal do índice e entra numa tabela **"Arquivadas"** curta (`Nº → sucessor`, link para `archived/`); nota de números aposentados mantida para 0004/0005 (nunca viraram arquivo); anti-padrão "Apagar ADR substituído" substituído por "Manter ADR substituída no diretório ativo" (e por "apagar em vez de arquivar"); regra P7 (ativos → sucessor; `done/` → `archived/`).
- `AGENTS.md`: invariante novo — *"Documentos vivos descrevem O QUE É. O que deixou de ser sai da rotina no mesmo ato (git, `done/` e `adr/archived/` são o arquivo); tachadura, feature removida e texto morto não vivem em documento de rotina."*
- Movimentações: `ADR-0019-*.md`, `ADR-0003-*.md` → `docs/architecture/adr/archived/` (Status do 0019 atualizado para `Substituída por ADR-0023`); relink dos 17 ativos (0019→0023; 0003→0014) e dos 5 em `done/` (→ `archived/`); varredura final de tachaduras/menções órfãs fora de `done/`.

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Ação | Esperado |
|---|---|---|---|---|
| TC-CTX-27 (proibitivo, CI) | **Fonte nunca cai para o provider** | lookup spy | `resolveSourceDestination` sem `subdomain` | throw `destination_tenant_context_required` ANTES de qualquer lookup; com subdomain → lookup recebe `iss` correto |
| TC-CTX-28 (proibitivo, CI) | **Cache não vaza entre tenants** | 2 tenants, destination homônima (stubs distintos) | resolve A, resolve B | objetos DISTINTOS; mutação M-A2 (chave sem tenant) derruba |
| TC-A1 | Canal continua provider | — | `resolveChannelDestination` | lookup SEM `iss`; cache `@provider::` |
| TC-B1 | Cópia nasce inativa (P4) | pack instalado | `copyContentPack` | pack `origin USER`, `enabled=false`; classifier NÃO avalia suas regras (evento que casaria → 0 Findings) |
| TC-B2 | Ativação com trilha | cópia inativa | `setPackEnabled(true)` | regras passam a avaliar; `enabledChangedBy/At` gravados |
| TC-B3 | Desligar pack cala todas as regras | pack MAV não-baseline `enabled=false` | classifier | 0 avaliações das regras do pack; regra avulsa do cliente inalterada |
| TC-B4 | Baseline não desliga por pack | baseline | `setPackEnabled(false)` | 403 tipado |
| TC-B5 | `ruleKey`: rename não reseta estado | catálogo com `ruleKey` estável + `name` novo; cliente com `enabled=false` na regra | sync | UPDATE de conteúdo (não remove+create); `enabled=false` preservado — **o cenário da DT** |
| TC-B6 | Migração por nome (1×) | instalada sem `ruleKey` | sync | chave gravada; 2ª passada casa por chave |
| TC-C1 | Higiene verificável | — | greps do objetivo 1.3-5 | 0019/0003 ausentes do diretório ativo e presentes em `archived/`; links resolvem; lint exit 0 |

Mutações: M-A1 (tornar `subdomain` opcional) → TC-CTX-27; M-A2 (cache sem tenant) → TC-CTX-28; M-B1 (cópia nascer `enabled=true`) → TC-B1; M-B2 (classifier ignorar gate de pack) → TC-B3; M-B3 (sync casar por `name` mesmo com `ruleKey`) → TC-B5.

### 5.2 Cadeia de observação — o produto lê o ambiente DO CLIENTE

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Destination criada no CONSUMER (operador) | cockpit do consumer; probe da ETAPA 0 resolve via `iss` e loga a URL | runbook §5.2 novo |
| 2 | SCAN lê o audit log do consumer | **SQL**: `SELECT DISTINCT JSON do normalized→tenant` em `MAV_CONTEXT_EVENTS` (registros novos) → subaccount ID do **consumer** (≠ provider) | destinations/iss |
| 3 | Sem contexto → erro tipado | log do worker com `destination_tenant_context_required` em teste negativo controlado | guarda |
| 4 | Ciclo de ativação | SQL: `ContentPacks` (origin/enabled/trilha) antes/depois de `setPackEnabled`; `Findings` só após ativar | classifier gate |
| 5 | Renderização final | F7 — corte declarado (padrão das frentes anteriores) | — |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | `iss` mal formado (uaadomain errado) falha silencioso como `destination_not_found` | Diagnóstico confuso | Probe da ETAPA 0 mede o `uaadomain` real do binding e resolve a destination do consumer ANTES do código; erro de lookup loga o `iss` usado (sem segredo) |
| R2 | Destination service pode exigir consentimento/subscription para ler o subscriber | Bloqueio da Frente A | A probe é o gate: se a resolução por `iss` falhar com a subscription atual, ABORTAR para investigação (o Sentinel prova que funciona com xsuaa shared — expectativa alta de sucesso) |
| R3 | Regras já instaladas no DEV sem `ruleKey` | Sync não casa | Fallback por nome (P5) — TC-B6; migração única e automática |
| R4 | Movimentação dos ADRs para `archived/` quebra links | Lint vermelho | Relink em massa na MESMA etapa da movimentação; lint é a validação da etapa |
| R5 | `copyContentPack` reescrito muda contrato da F5 (retorno ganha `packId` novo) | Consumidores do action | Único consumidor é a coleção `.http`/testes — atualizados na mesma janela; `CopyResult` ganha campo `newPackId` |
| R6 | Cliente desliga o pack e "o produto parou de detectar" | Suporte | Estado visível (SQL/OData + F7); digest não é afetado retroativamente; doc §8 do 03 explica |

---

## 7. Checklist

- [ ] `grep -rn "getDestination(" srv/ | grep -v destinations.js` → 0 (ponto único); `grep -c "resolveSourceDestination" srv/connectors/scan.js` → ≥1 (call site) e `grep -c "resolveChannelDestination" srv/lib/notify/mail-channel.js` → 1
- [ ] Guarda E call site (mutações M-A1..M-B3 provadas): contexto obrigatório `destinations.js:<linha>` E `scan.js:<linha>`; cache por tenant `destinations.js:<linha>` E TC-CTX-28; gate de pack `classifier.js:<linha>` E TC-B3; cópia inativa `service.js:<linha>` E TC-B1; ruleKey `content-packs.js:<linha>` E TC-B5
- [ ] `ls docs/architecture/adr/*.md | grep -cE "0019|0003"` → 0 · `ls docs/architecture/adr/archived/ | grep -cE "0019|0003"` → 2 · `grep -rn "ADR-0019\|ADR-0003" docs/ srv/ db/ test/ | grep -v "/done/" | grep -v "/archived/" | grep -vE "aposentad|Arquivadas|substituíd"` → 0 · `grep -rn "~~" docs/ | grep -v "/done/"` → 0
- [ ] `grep -n "documentos vivos\|O QUE É" AGENTS.md` → invariante presente; `grep -n "archived" docs/architecture/adr/README.md` → política nova (§4 + tabela Arquivadas)
- [ ] `grep -c "PENDENTE-CONSUMIDOR" db/schema.cds` → 3 (inalterado) · `npx cds compile db` exit 0 · `grep -n "ruleKey" srv/packs/btp-audit-baseline.v1.json` → 1 por regra
- [ ] `npm test` → 0 FAIL (16 suítes + casos novos) · `npm run lint:docs` exit 0 · master/ROTEIRO/docs de API emendados (cockpit do CLIENTE; Cloud Connector do CLIENTE na F4b)
- [ ] Runtime us10-001: objetivos 1.3-1..4 com outputs colados; destination do provider removida pelo operador ao final

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Probe: `uaadomain` do binding + resolução por `iss` contra a destination do CONSUMER (ativo do operador — P8; sem ela, Frente A runtime DEFERIDA) | scratchpad |
| 1 | Frente A: `destinations.js` (2 entradas + cache por tenant + erro novo) + `loop.js`/`scan.js`/`mail-channel.js` + TC-CTX-27/28 + TC-A1 + M-A1/A2 | srv/lib, srv/worker, srv/connectors, test |
| 2 | Frente B schema: `ContentPacks.enabled/origin/trilha` + `Rules.ruleKey` + compile | db/schema.cds |
| 3 | Frente B: catálogo `ruleKey` (bump 1.0.2) + `assertValid`/`syncPlan` + gate no classifier + `copyContentPack` reescrito + `setPackEnabled` + TC-B1..B6 + M-B1..B3 | srv/lib, srv/service.*, srv/packs, test |
| 4 | Frente C: política (adr/README §4 + AGENTS.md) → mover 0019/0003 para `archived/` → relink 17 ativos (→ sucessor) + 5 em done/ (→ archived/) → varredura de tachaduras | docs |
| 5 | Emendas: master (§1.5/§2.2/§3.3/§8-F4b/checklist), ROTEIRO (§4.5/§4.5b/§4.6), `02_Ingestao_e_Fontes.md` §1, `03_…` §6, runbook §5.2 reescrito (consumer), coleções `.http` | docs |
| 6 | Validação consolidada local (suítes + mbt build + F16) | — |
| 7 | Deploy + migração DEV (P8) + cadeia §5.2 elos 1–4 + upgrade de frota re-medido | execução |
| 8 | `/close-dt` DT-CTX-PACK-RULEKEY-01 + registries + arquivamento do par | registries + par |

Estimativa: Frente A ~200 + Frente B ~300 linhas de código+teste (Frente C é docs) — total ~500, dentro do alvo.

---

**§9 Frontend — não se aplica:** sem app UI5 nesta onda; a UI de fontes/packs (F7) já herda os textos emendados.
