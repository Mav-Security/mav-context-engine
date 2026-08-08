# PROMPT — Onda de correção: destinations tenant-aware, ciclo de ativação de packs e limpeza de documentos vivos

**Ref:** [PLAN_CTX_CORRECAO_ARQUITETURA.md](PLAN_CTX_CORRECAO_ARQUITETURA.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); [ADR-0023](../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) (lei da Frente A); [ADR-0022](../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) (packs); referência de herança: `sentinel/db/schema.cds:51-77` (`RuleMatrices.active` SEPARADO de `status`) e `sentinel/srv/lib/connectors/auditlog-connector.js` (padrão `iss`/`requireSubscriberContext` — harvest §1.5-①, leitura obrigatória na ETAPA 1).
**Pré-requisito:** F4 (`PROMPT_CTX_INGESTAO`) e F5 (`PROMPT_CTX_CLASSIFY_NOTIFY`) integrados na main (verificar na ETAPA 0).
**Resultado:** (1) `resolveSourceDestination` sem contexto de subscriber lança `destination_tenant_context_required` ANTES de qualquer lookup, e com contexto resolve via `iss` na subaccount do assinante — o SCAN do DEV lê o audit log do **consumer** (SQL prova subaccount ID ≠ provider); (2) cache de destination com chave `(tenant, nome)` — 2 tenants homônimos recebem objetos distintos; (3) `copyContentPack` cria pack `origin USER` com `enabled=false` (draft→inativo), `setPackEnabled` liga/desliga com trilha, classifier ignora regras de pack desabilitado; (4) rename de regra no catálogo com `ruleKey` estável preserva o estado do cliente (fecha DT-CTX-PACK-RULEKEY-01); (5) ADR-0019 e ADR-0003 vivem em `docs/architecture/adr/archived/`, diretório ativo só com o vigente, lint verde.

**Criticidade:** CRÍTICA — isolamento de tenant (resolução de destination) + máquina de estados (ativação de packs × classifier). A seção `ATALHO DE VALIDAÇÃO PROFUNDA` ao final é mantida.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; referências estruturais: `srv/lib/destinations.js:115-126` (resolve atual — vira `resolveSourceDestination`), `srv/service.js:482-507` (actions de cópia), `srv/lib/content-packs.js:126-159` (`syncPlan` puro).
2. **Zero breaking changes** — exceto os DECIDIDOS no PLAN: o `resolve(name, type)` genérico MORRE (P1 — nenhum fallback silencioso ao provider para fontes); `copyContentPack` muda o retorno (`CopyResult` ganha `newPackId`). Todo o resto (env vars, erros existentes, contrato dos conectores) preservado.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Linhas medidas em 2026-08-08; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, módulo, env var ou recurso citado verificado na ETAPA 0 antes da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — O parâmetro `iss` do `getDestination` NÃO está provado neste repo: a ETAPA 0 confere o suporte no source do SDK e a validação de runtime (probe P8) é o gate antes de declarar a Frente A entregue (risco R2 do PLAN).
7. **Contrato de retorno de lib externa** — `getDestination(...)` devolve **null** quando a destination não existe — não lança (`node_modules/@sap-cloud-sdk/connectivity/dist/scp-cf/destination/destination-from-service.js:53-55`, v4.8.0 — contrato já medido na F4 e reusado aqui). Additional Properties vivem em `originalProperties.destinationConfiguration` (F11/pitfall §4.9). `db.run(UPDATE/INSERT)` devolve `{changes}` no sqlite (compat `changes ?? rowCount` onde linhas afetadas controlam fluxo).
8. **Isolamento é estrutural, não convenção** — a distinção fonte×canal fica em DOIS pontos de entrada nomeados; NENHUM outro arquivo chama `getDestination`/`getDestinationWithTimeout` fora de `destinations.js` e `mail-channel.js` (que passa a usar o ponto nomeado).

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → 11); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Sem ambiente para runtime** → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador — nunca "smoke pendente — checks listados"; o par não é arquivado com ela aberta.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

A F4/F5 entregaram ingestão e notificação lendo destinations do **provider** — o ADR-0023 (Aceito) corrige: destination de FONTE vive na subaccount do TENANT e a resolução é por `iss` (workers) — o fallback ao provider é PROIBIDO para fontes. Junto, duas heranças/decisões do operador: o ciclo ativar/desativar matriz do Sentinel (pack `enabled` separado de publicação; cópia nasce INATIVA — invariante de auditoria) com `ruleKey` estável ≠ `name`, e a política de limpeza de documentos vivos (ADR substituída sai do diretório ativo para `adr/archived/`, histórico navegável). Premissas P1–P9 fechadas no PLAN §0 — não reabrir.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura (+ probe no scratchpad).

PLAN e PROMPT redigidos em 2026-08-08. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisitos integrados na main

```bash
git log --oneline -2
git diff HEAD --stat | tail -3          # working tree limpo (ou só docs desta onda)
grep -n "async function resolve(" srv/lib/destinations.js        # → :115
git blame -L115,126 srv/lib/destinations.js | grep -c "00000000" # → 0 (F4 commitada)
grep -n "copyContentPack" srv/service.js                         # → :482 (F5)
git blame -L482,500 srv/service.js | grep -c "00000000"          # → 0
```

- Qualquer `00000000 (Not Committed Yet)` nos trechos-base → pré-requisito ausente na main — **ABORTAR** e reportar.

### 0.2 Ancoragem no alvo — cada recurso citado

- [ ] `grep -n "cache.get(name)" srv/lib/destinations.js` → `:118` (cache por nome puro — o defeito P2).
- [ ] `grep -rn "getDestination(" srv/ | grep -v destinations.js` → **somente** `srv/lib/notify/mail-channel.js:93` (`getDestinationWithTimeout` importado do ponto único) — nada além.
- [ ] `grep -n "deps.resolve\|resolve: (name" srv/connectors/scan.js` → `:47` (injeção) e `:147` (call site).
- [ ] `grep -n "executor(job, { tenant: tenantId" srv/worker/loop.js` → `:99`; `grep -n "fn(db, { tenant: tenantId" srv/worker/loop.js` → `:187` (os 2 ctx que ganham `subdomain`).
- [ ] `grep -n "subdomain" srv/lib/platform-reader.js` → `:96/:104` (o leitor JÁ projeta `subdomain` — nada a mudar nele).
- [ ] `grep -c "resolveSourceDestination\|resolveChannelDestination\|destination_tenant_context_required" srv/ -r` → **0** (símbolos novos).
- [ ] `grep -n "entity ContentPacks" db/schema.cds` → `:196`; `grep -n "enabled\|origin\|ruleKey" db/schema.cds | grep -c "19[6-9]\|20[0-9]"` → **0** na ContentPacks (campos novos); `grep -c "ruleKey" db/schema.cds` → **0**.
- [ ] `grep -n "\"version\": \"1.0.1\"" srv/packs/btp-audit-baseline.v1.json` → 1; `grep -c "ruleKey" srv/packs/btp-audit-baseline.v1.json` → **0**.
- [ ] `grep -n "byName" srv/lib/content-packs.js` → `:129` (casamento por name — vira ruleKey).
- [ ] `grep -n "columns('ID', 'name', 'currentVersionNo'" srv/lib/classifier.js` → `:46-47` (SELECT que ganha `pack_packId` + gate).
- [ ] `ls docs/architecture/adr/ | grep -cE "0019|0003"` → 2 (ainda no diretório ativo); `ls docs/architecture/adr/archived/` → **falha** (pasta não existe).
- [ ] `grep -rln "ADR-0019" docs/ AGENTS.md | grep -v done` e `grep -rln "ADR-0019" docs/work/done/` — anotar as DUAS listas (relink da ETAPA 7; medidos em 2026-08-08: ~11 ativos + 5 em done/ — INDEX.md é gerado, ignorar).
- [ ] `grep -n "iss" node_modules/@sap-cloud-sdk/connectivity/dist/scp-cf/destination/destination-accessor-types.d.ts` → o campo `iss` existe nas `DestinationFetchOptions` (suporte do SDK ao lookup por issuer). **0 hits → PARAR** (premissa do ADR-0023 caiu para esta versão do SDK).
- [ ] `node -e "const v=JSON.parse(process.env.VCAP_SERVICES||'{}');console.log('local sem binding — uaadomain medido no DEV')"` — local não tem XSUAA; o shape `credentials.uaadomain` é medido na 0.3.

### 0.3 Probe de runtime — `uaadomain` + resolução por `iss` (gate da Frente A; DEFERÍVEL)

Depende do ativo do operador (P8): destination `MAV.connectorType=AUDITLOG` na subaccount do CONSUMER (`Customer Consumer Subaccount Template`, tenant `90ea880a-45db-4c36-a2c9-59634e2e9715`). Se ainda não existir: marcar esta sub-etapa **DEFERIDA até a ETAPA 10** e seguir (as ETAPAs 1–9 não dependem dela).

- [ ] `cf env mav-context-engine-srv | grep -A2 uaadomain` → colar o valor real (esperado: `authentication.us10.hana.ondemand.com` ou equivalente).
- [ ] Script no scratchpad (padrão `f5-smoke.js`): `getDestination({ destinationName: '<nome>', iss: 'https://<subdomain-do-consumer>.<uaadomain>' })` → objeto NÃO-null com `originalProperties.destinationConfiguration['MAV.connectorType'] === 'AUDITLOG'`. **Falhou com a subscription atual → PARAR** (risco R2: investigar consentimento antes de escrever código de produção).

**Runtime:** o da 0.3 acima (deferível); 0.1/0.2 são leitura estática.

---

## ETAPA 1 — Frente A: resolvedor tenant-aware em `destinations.js` (Complexidade: Alta)

**Arquivos:** `srv/lib/destinations.js`, `srv/lib/errors.js`

Antes de editar, LER `sentinel/srv/lib/connectors/auditlog-connector.js` (padrão `iss`/`requireSubscriberContext` — P9; referência, nunca import).

### 1.1 Erro novo em `errors.js`

Seguir o padrão de `destinationNotFound` (`errors.js:236`): `destinationTenantContextRequired(name)` → `{ code: 'destination_tenant_context_required', status: 500, detail: mensagem citando a destination e o ADR-0023 }`. Exportar. Adicionar também `packBaselineProtected(packId)` (403, `pack_baseline_protected`) — usado na ETAPA 5.

### 1.2 `uaaDomain()` — lido 1× do binding XSUAA

```js
// uaadomain do binding XSUAA (VCAP_SERVICES.xsuaa[0].credentials.uaadomain):
// é o sufixo do issuer por subaccount — iss = https://<subdomain>.<uaadomain>.
// Memoizado; hook _setUaaDomain para a suíte (local não tem binding).
let uaaDomainOverride = null;
function _setUaaDomain(v) { uaaDomainOverride = v || null; }
function uaaDomain() {
  if (uaaDomainOverride) return uaaDomainOverride;
  const vcap = JSON.parse(process.env.VCAP_SERVICES || '{}');
  const cred = (vcap.xsuaa || [])[0]?.credentials;
  if (!cred?.uaadomain) {
    const err = new Error('binding XSUAA sem uaadomain — resolução tenant-aware impossível (ADR-0023)');
    err.code = 'destination_tenant_context_required';
    throw err;
  }
  return cred.uaadomain;
}
```

### 1.3 Dois pontos de entrada nomeados (o `resolve()` genérico morre — P1)

```js
// ANTES (:115): async function resolve(name, expectedType) { ... cache.get(name) ... }
// DEPOIS — FONTE (ADR-0023): subscriber OBRIGATÓRIO; throw ANTES de qualquer lookup
async function resolveSourceDestination(name, expectedType, { subdomain } = {}) {
  if (!name) throw asError(destinationNotFound(String(name)));
  if (!subdomain) throw asError(destinationTenantContextRequired(name));
  const key = `${subdomain}::${name}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return validate(hit.value, name, expectedType);
  const destination = await getDestinationWithTimeout({
    destinationName: name,
    iss: `https://${subdomain}.${uaaDomain()}`,
  });
  if (!destination) throw asError(destinationNotFound(name));
  cache.set(key, { at: Date.now(), value: destination });
  return validate(destination, name, expectedType);
}
// DEPOIS — CANAL CENTRAL (ADR-0006, provider): SEM iss; SEM contrato MAV.*
// (o canal SMTP_MAIL é Type MAIL — a validação de tipo é do mail-channel)
async function resolveChannelDestination(name) {
  if (!name) throw asError(destinationNotFound(String(name)));
  const key = `@provider::${name}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;
  const destination = await getDestinationWithTimeout({ destinationName: name });
  if (!destination) throw asError(destinationNotFound(name));
  cache.set(key, { at: Date.now(), value: destination });
  return destination;
}
```

- Atualizar o comentário de cabeçalho do módulo (ADR-0019 → ADR-0023; explicar as DUAS entradas e a chave de cache por tenant).
- `module.exports`: remover `resolve`; adicionar `resolveSourceDestination`, `resolveChannelDestination`, `uaaDomain`, `_setUaaDomain`. Manter o resto (`getDestinationWithTimeout` continua exportado — `mail-channel.js:93` o usa até a ETAPA 2).
- Ao falhar o lookup de fonte, logar o `iss` usado (sem segredo) — mitigação R1.

### Validação da Etapa 1

**Estática:**

- [ ] `node --check srv/lib/destinations.js && node --check srv/lib/errors.js` → exit 0
- [ ] `grep -c "async function resolve(" srv/lib/destinations.js` → 0; `grep -n "subdomain}::\|@provider::" srv/lib/destinations.js` → 2 chaves de cache distintas
- [ ] `grep -n "destination_tenant_context_required" srv/lib/errors.js srv/lib/destinations.js` → definição + uso

**Runtime:**

- [ ] Comando: `node -e "const d=require('./srv/lib/destinations');d.resolveSourceDestination('X','AUDITLOG',{}).catch(e=>console.log(e.code||e.message))"`
  Output esperado: `destination_tenant_context_required` (throw ANTES de lookup — sem timeout de SDK no caminho)

**Após concluir:** documentar findings.

---

## ETAPA 2 — Frente A: propagação de `subdomain` + canal explícito (Complexidade: Média)

**Arquivos:** `srv/worker/loop.js`, `srv/connectors/scan.js`, `srv/lib/notify/mail-channel.js`

O `platform-reader` já projeta `subdomain` (`:104`); `worker/index.js:56` já entrega a lista completa — nada a mudar nesses dois.

### 2.1 `loop.js` — subdomain viaja no ctx

- `tick()` (`:135`): extrair também `const subdomain = t.subdomain` e passar a `runJob(db, tenantId, job, subdomain)`.
- `runJob` (`:51`): assinatura ganha `subdomain`; ctx do executor (`:99`) vira `{ tenant: tenantId, subdomain, db, logger, signal: controller.signal }`.
- `policyTick()` (`:187`): ctx das políticas ganha `subdomain: t.subdomain`.

### 2.2 `scan.js` — resolve tenant-aware

```js
// ANTES (:47): resolve: (name, type) => destinations.resolve(name, type),
// DEPOIS:
resolve: (name, type, ctx) => destinations.resolveSourceDestination(name, type, { subdomain: ctx?.subdomain }),
// ANTES (:147): await deps.resolve(source.destinationName, 'AUDITLOG');
// DEPOIS:
await deps.resolve(source.destinationName, 'AUDITLOG', ctx);
```

(Conferir o nome real da variável de ctx no executor do scan e usar o dele.)

### 2.3 `mail-channel.js` — ponto de entrada nomeado

`assertMailDestination` (`:93`): trocar `destinations.getDestinationWithTimeout({ destinationName: name })` por `destinations.resolveChannelDestination(name)` (o retorno é a destination — ajustar o uso; a checagem de Type MAIL permanece aqui).

### Validação da Etapa 2

**Estática:**

- [ ] `node --check srv/worker/loop.js srv/connectors/scan.js srv/lib/notify/mail-channel.js` → exit 0
- [ ] `grep -c "resolveSourceDestination" srv/connectors/scan.js` → ≥1 (call site da guarda); `grep -c "resolveChannelDestination" srv/lib/notify/mail-channel.js` → 1
- [ ] `grep -rn "destinations.resolve(" srv/` → 0 (o genérico não tem mais chamador)
- [ ] `grep -n "subdomain" srv/worker/loop.js` → presente em tick/runJob/policyTick (3 pontos)

**Runtime:**

- [ ] Comando: `node test/integration/test-scan-pipeline.js` (stubs injetam `subdomain` no ctx)
  Output esperado: `N passed, 0 failed`, exit 0 (N = contagem atual da suíte + casos novos da ETAPA 3)

---

## ETAPA 3 — Frente A: bateria discriminadora + mutações (Complexidade: Média)

**Arquivos:** `test/lib/test-destinations.js`, `test/integration/test-scan-pipeline.js` (rodar com `node`, NUNCA `npx mocha` — pitfall do runner)

| ID | Cenário | Esperado |
|---|---|---|
| TC-CTX-27 (proibitivo) | `resolveSourceDestination('X','AUDITLOG',{})` e `({subdomain:undefined})` com spy no lookup (`_setLookup`) | throw `destination_tenant_context_required`; **spy com 0 chamadas** (guarda vem ANTES do lookup); com `{subdomain:'acme'}` + `_setUaaDomain('auth.x')` → spy recebe `iss:'https://acme.auth.x'` |
| TC-CTX-28 (proibitivo) | 2 tenants, destination homônima: `_setLookup` devolve objeto com marcador por `iss`; resolve p/ `acme` e depois p/ `globex` dentro do TTL | objetos DISTINTOS (cache não vazou); 2ª chamada de `acme` no TTL → mesmo objeto (cache funciona) |
| TC-A1 | `resolveChannelDestination('SMTP_MAIL')` com spy | lookup **sem** `iss`; cache key `@provider::SMTP_MAIL`; sem exigência de `MAV.*` |

Mutações (reverter após cada, conferir restauração por hash `sha1sum`):

| # | Mutação | Caso que TEM de falhar |
|---|---|---|
| M-A1 | tornar `subdomain` opcional (remover o throw da guarda) | TC-CTX-27 |
| M-A2 | chave do cache volta a `name` puro | TC-CTX-28 |

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "TC-CTX-27\|TC-CTX-28\|TC-A1" test/lib/test-destinations.js` → ≥3

**Runtime:**

- [ ] `node test/lib/test-destinations.js` → `N passed, 0 failed`, exit 0
- [ ] M-A1 e M-A2 aplicadas uma a uma → exit 1 apontando o caso esperado; arquivo restaurado byte a byte (hash igual)

---

## ETAPA 4 — Frente B: schema + catálogo `ruleKey` (Complexidade: Baixa)

**Arquivos:** `db/schema.cds`, `srv/packs/btp-audit-baseline.v1.json`

### 4.1 `db/schema.cds`

- `ContentPacks` (`:196`): adicionar `enabled : Boolean not null default true;`, `enabledChangedBy : String(255);`, `enabledChangedAt : Timestamp;`, `origin : String(10) not null default 'MAV';` — comentário 1-linha citando P3/P4 (herança Sentinel `RuleMatrices.active`; cópia nasce inativa).
- `Rules` (`:147`): adicionar `ruleKey : String(60);` (nullable — preenchida para `origin PACK` e cópias).
- **NÃO** tocar os 3 marcadores `PENDENTE-CONSUMIDOR`.

### 4.2 Catálogo

Cada uma das 6 regras ganha `"ruleKey"` slug estável (derivar do conteúdo, ex.: `auth-failed`, `destination-changed`, `role-collection-changed`, `trust-config-changed`, `user-created`, `service-binding-emitted` — conferir contra os `name` reais); bump `"version": "1.0.2"`.

### Validação da Etapa 4

**Estática:**

- [ ] `npx cds compile db --to sql | grep -c "ENABLEDCHANGEDBY\|RULEKEY"` → ≥2; exit 0
- [ ] `grep -c "\"ruleKey\"" srv/packs/btp-audit-baseline.v1.json` → 6; `grep -n "1.0.2" srv/packs/btp-audit-baseline.v1.json` → 1
- [ ] `grep -c "PENDENTE-CONSUMIDOR" db/schema.cds` → 3 (inalterado)

**Runtime:** n/a (only static) — schema/catálogo; o comportamento é exercitado nas ETAPAs 5–6.

---

## ETAPA 5 — Frente B: sync por `ruleKey`, gate de pack, cópia inativa, `setPackEnabled` (Complexidade: Alta)

**Arquivos:** `srv/lib/content-packs.js`, `srv/lib/pack-sync.js`, `srv/lib/classifier.js`, `srv/service.cds`, `srv/service.js`

### 5.1 `content-packs.js`

- `assertValid` (`:61`): exigir `ruleKey` presente, string, único (mesmo padrão dos names `:69-73`).
- `syncPlan` (`:126`): casamento primário por `ruleKey`; instalada SEM `ruleKey` → fallback por `name` **uma única vez**, e o plano devolve também `toKey: [{ ID, ruleKey }]` (migração — a chave é gravada na primeira passada). `toUpdate/toDisable` inalterados na semântica (estado do cliente intocado).
- Guarda explícita: pack instalado `origin === 'USER'` → plano vazio `{ toCreate: [], toUpdate: [], toDisable: [], toKey: [] }` (o sync NUNCA alcança pack do cliente).

### 5.2 `pack-sync.js`

- `SELECT` das regras (`:87`): incluir `ruleKey`; aplicar `plan.toKey` via `UPDATE(RULES).set({ ruleKey }).where({ ID })`.
- Pular packs `origin === 'USER'` (ler `origin` na consulta de ContentPacks) e **preservar `enabled`** do pack (o sync é só conteúdo — já é o contrato, agora com o campo novo no SELECT para o teste provar).
- Regras criadas pelo sync gravam `ruleKey` do catálogo.

### 5.3 `classifier.js` — gate de pack

`loadPublishedRules` (`:42`): adicionar `pack_packId` às colunas (`:47`); 1 SELECT por execução: `packId` de `ContentPacks` com `enabled = false`; excluir regra cujo `pack_packId` esteja no set. Comentário 1-linha: elegibilidade = `rule.enabled ∧ currentVersionNo ∧ (sem pack ∨ pack.enabled)` (diagrama §3.3 do PLAN).

### 5.4 `service.cds` / `service.js`

- `CopyResult` (`service.cds:129`): adicionar `newPackId : String(60);`. Action nova: `action setPackEnabled(packId : String(60), enabled : Boolean) returns ContentPacks;`.
- `copyContentPack` (`service.js:482`): ANTES de copiar as regras, criar `ContentPacks{ packId: 'user-' + cds.utils.uuid().slice(0,8), name: ('Cópia — ' + installed.name).slice(0,100), area: installed.area, version: installed.version, origin: 'USER', enabled: false, baselineProtected: false, installedAt: now, installedBy: by, rulesCreated: <n> }`; `copyOneRule` ganha opts `{ targetPackId, ruleKey }` — cópias saem com `pack_packId: targetPackId` e `ruleKey` herdado; retorno `{ packId, rulesCopied, newPackId }`.
- `copyRule` avulsa (`:504`): permanece `pack_packId: null` (regra solta), agora herdando `ruleKey`.
- `setPackEnabled`: 404 tipado se pack não existe; `baselineProtected && enabled === false` → `req.reject(packBaselineProtected(packId))` (403 — TC-B4); UPDATE `enabled + enabledChangedBy/At` e devolve a linha.

### Validação da Etapa 5

**Estática:**

- [ ] `node --check` nos 4 `.js`; `npx cds compile srv --to json > /dev/null` → exit 0
- [ ] `grep -n "toKey" srv/lib/content-packs.js srv/lib/pack-sync.js` → produção + consumo; `grep -n "pack_packId" srv/lib/classifier.js` → gate presente
- [ ] `grep -n "setPackEnabled\|newPackId" srv/service.cds srv/service.js` → action + retorno

**Runtime:**

- [ ] `node test/integration/test-classifier.js` e `node test/lib/test-pack-sync.js` → `N passed, 0 failed` (com os casos novos da ETAPA 6)

---

## ETAPA 6 — Frente B: bateria discriminadora + mutações (Complexidade: Média)

**Arquivos:** `test/lib/test-pack-sync.js`, `test/integration/test-classifier.js`, `test/integration/test-rule-motor.js` (actions)

| ID | Cenário | Esperado |
|---|---|---|
| TC-B1 | `copyContentPack` → pack `origin USER`, `enabled=false`; evento que casaria com a cópia | 0 Findings (classifier não avalia pack desabilitado) |
| TC-B2 | `setPackEnabled(user-pack, true)` | regras passam a avaliar; `enabledChangedBy/At` gravados |
| TC-B3 | pack MAV não-baseline `enabled=false` | 0 avaliações das regras do pack; regra avulsa (`pack_packId null`) do cliente segue avaliando |
| TC-B4 | `setPackEnabled(baseline, false)` | 403 `pack_baseline_protected`; `enabled` intacto |
| TC-B5 | catálogo com `ruleKey` estável + `name` renomeado; cliente com `enabled=false` na regra | syncPlan → UPDATE (não remove+create); `enabled=false` preservado — **o cenário da DT** |
| TC-B6 | instalada sem `ruleKey` | 1ª passada casa por nome e devolve `toKey`; 2ª passada casa por chave (toKey vazio) |

Mutações (reverter + hash após cada):

| # | Mutação | Caso que TEM de falhar |
|---|---|---|
| M-B1 | cópia nascer `enabled: true` | TC-B1 |
| M-B2 | classifier ignorar o gate de pack | TC-B3 |
| M-B3 | syncPlan casar por `name` mesmo com `ruleKey` presente | TC-B5 |

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c "TC-B[1-6]" test/lib/test-pack-sync.js test/integration/test-classifier.js test/integration/test-rule-motor.js` → 6 casos no total

**Runtime:**

- [ ] As 3 suítes tocadas → `N passed, 0 failed`, exit 0; M-B1..M-B3 → exit 1 no caso esperado; restauração por hash

---

## ETAPA 7 — Frente C: política de limpeza + arquivamento das ADRs + relink (Complexidade: Média)

**Arquivos:** `docs/architecture/adr/README.md`, `docs/architecture/adr/archived/` (nova), `AGENTS.md`, os ~11 docs ativos e 5 em `done/` anotados na ETAPA 0.2

### 7.1 Política (`adr/README.md`)

- §4: ADR `Substituída por ADR-NNNN` é **movida para `archived/` no mesmo ato** — conteúdo intacto, só o Status atualizado; diretório ativo contém só o vigente; sucessor resume a mudança no Contexto. Links: docs **ativos** apontam para o sucessor; pares em `done/` apontam para `archived/`.
- Índice §5: linhas 0003/0019 saem da tabela principal → tabela nova **"Arquivadas"** (`Nº | Substituída por | Arquivo`, links para `archived/`); nota 0004/0005 mantida.
- Anti-padrões: trocar "Apagar ADR substituído do repositório" por DOIS: "Manter ADR substituída no diretório ativo" e "Apagar ADR em vez de arquivar em `archived/`".

### 7.2 `AGENTS.md` — invariante novo na lista "Invariantes (nunca viole)"

*"Documentos vivos descrevem O QUE É. O que deixou de ser sai da rotina no mesmo ato (git, `docs/work/done/` e `docs/architecture/adr/archived/` são o arquivo); tachadura, feature removida e texto morto não vivem em documento de rotina."*

### 7.3 Arquivamento + relink

- `mkdir docs/architecture/adr/archived` + `mv` dos 2 arquivos; no ADR-0019 arquivado, trocar a seção Status: `Substituída por ADR-0023 — arquivada em 2026-08-08` (link `../ADR-0023-...`); ADR-0003 já tem Status de substituída — só confere o link para 0014.
- Relink ativos (lista da 0.2): menções ao ADR-0019 → [ADR-0023] (ajustando o texto onde a FRASE descrevia o modelo antigo — ex.: `02_Ingestao_e_Fontes.md:17` passa a dizer "na subaccount DO TENANT, administrada no cockpit do cliente"); ADR-0003 → ADR-0014. Exceções que PERMANECEM citando 0019 como histórico: ADR-0023 (Contexto), tabela "Arquivadas" do README, PLAN/PROMPT desta onda.
- Relink `done/` (5 arquivos): caminho do link vira `../../architecture/adr/archived/ADR-0019-...` (conferir profundidade relativa) — texto intacto.
- Varredura final: `grep -rn "~~" docs/ | grep -v done` → 0.

### Validação da Etapa 7

**Estática:**

- [ ] `ls docs/architecture/adr/*.md | grep -cE "0019|0003"` → 0; `ls docs/architecture/adr/archived/ | grep -cE "0019|0003"` → 2
- [ ] `grep -rn "ADR-0019\|ADR-0003" docs/ srv/ db/ test/ AGENTS.md | grep -v "/done/" | grep -v "/archived/" | grep -v INDEX.md | grep -vE "aposentad|Arquivadas|substituíd|Substituída|CORRECAO_ARQUITETURA|ADR-0023"` → 0
- [ ] `grep -n "O QUE É" AGENTS.md` → invariante presente; `grep -c "archived" docs/architecture/adr/README.md` → ≥3
- [ ] `npm run gen:index && npm run lint:docs` → exit 0 (nenhum link quebrado — inclusive os 5 de `done/`)

**Runtime:** n/a (only static) — etapa de documentação/arquivamento; nenhum caminho de código.

---

## ETAPA 8 — Emendas de docs + coleções de requests (Complexidade: Baixa)

**Arquivos:** `docs/api/02_Ingestao_e_Fontes.md`, `docs/api/03_Classificacao_e_Notificacao.md` (ou nome real — conferir `ls docs/api/`), `docs/api/requests/01_motor_de_regras.http`, `docs/runtime/guide.md` (runbook §5.2), `docs/work/PLAN_CTX_MASTER.md`, `docs/ROTEIRO_IMPLEMENTACAO.md`

- `02_Ingestao_e_Fontes.md`: §1 reescrito — a destination da fonte vive na subaccount **do cliente** (cockpit do cliente); erro novo `destination_tenant_context_required` na tabela de erros; troubleshooting (`:84`) emendado (conferir no cockpit DO CLIENTE).
- Doc de packs/regras (03 ou 01): documentar `setPackEnabled` (params, 403 baseline, trilha), o novo shape de `copyContentPack` (`newPackId`; cópia nasce INATIVA — P4) e o `ruleKey` (§ do sync); coleção `.http`: requests de `setPackEnabled` + nota no `copyContentPack`.
- Runbook `guide.md` §5.2: cadastro de fonte no cockpit **do consumer** (passo a passo emendado); nota da migração (destination do provider morre).
- Master: §8-F4b e §3.3 — Cloud Connector/destinations **na subaccount do cliente** (3 pontos com "Destination (ADR-0019)" → 0023); checklist do master idem. ROTEIRO §4.5/§4.5b/§4.6: idem (linha 58 já está correta — entitlements/Cloud Connector são do operador).
- Registro de parâmetros: **nenhuma env var nova** — declarar na tabela de findings (F-linha) que a etapa de registro não se aplica.

### Validação da Etapa 8

**Estática:**

- [ ] `grep -n "destination_tenant_context_required" docs/api/02_Ingestao_e_Fontes.md` → ≥1; `grep -rn "setPackEnabled" docs/api/` → doc + `.http`
- [ ] `grep -rn "cockpit do provider\|subaccount do provider" docs/api/ docs/runtime/ | grep -v "canal\|SMTP\|binding"` → 0
- [ ] `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação.

---

## ETAPA 9 — Validação consolidada local (Complexidade: Baixa)

**Arquivos:** somente execução.

Registrar o baseline do HEAD **antes** de atribuir qualquer falha a esta entrega — só contam regressões introduzidas aqui.

**Runtime (obrigatória):**

- [ ] `npm test` → todas as suítes `0 failed`, exit 0 — anotar contagens reais na tabela de findings (contrato 0/42/FAIL)
- [ ] `npx cds compile db --to sql > /dev/null && npx cds compile srv --to json > /dev/null` → exit 0
- [ ] `mbt build` (ou o build local usado nas frentes anteriores) → exit 0

---

## ETAPA 10 — Deploy DEV + migração da fonte para o CONSUMER + cadeia de observação (Complexidade: Alta — porta 3)

**Arquivos:** scratchpad (scripts de probe/SQL); coordenação com o operador (P8).

Pré-requisitos DO OPERADOR (parar e pedir se ausentes): (a) instância `auditlog-management` + service key na subaccount do CONSUMER; (b) destination `MAV.connectorType=AUDITLOG` no cockpit do CONSUMER; (c) deploy do MTA (operador executa `cf deploy`); (d) ao FINAL da cadeia verde, operador remove a destination homônima do provider.

Elos (PLAN §5.2 — colar o output real de cada um):

1. **Probe da 0.3** (se DEFERIDA, executa agora): resolução por `iss` devolve a destination do consumer — gate da Frente A (R2).
2. **SCAN lê o consumer**: disparar/aguardar um SCAN; SQL via túnel (padrão F4): `SELECT DISTINCT JSON_VALUE(NORMALIZED, '$.tenant') FROM MAV_CONTEXT_EVENTS WHERE CREATEDAT > '<t0>'` → subaccount ID do **CONSUMER** (≠ provider; colar os dois IDs).
3. **Guarda em runtime**: teste negativo controlado (fonte com ctx sem subdomain — ex.: script chamando o executor direto) → log com `destination_tenant_context_required`.
4. **Ciclo de ativação**: `copyContentPack` via OData → SQL em `CONTENT_PACKS` mostra `origin='USER', ENABLED=false`; evento que casaria → 0 Findings; `setPackEnabled(true)` → Findings passam a nascer; SQL mostra trilha `ENABLEDCHANGEDBY/AT`.
5. **Upgrade de frota** re-medido (campos novos aditivos): tempo por tenant na ordem dos ~3 s conhecidos.

- Ambiente/ativos indisponíveis nesta janela → registrar `DT-VALIDATION-RUNTIME-PENDING-<NN>` (comando + output esperado + bloqueador) e NÃO arquivar o par.

### Validação da Etapa 10

**Runtime (é a própria etapa):** os 5 elos acima com outputs colados no RELATÓRIO FINAL; credenciais só no scratchpad e APAGADAS depois (`rm` conferido).

---

## ETAPA 11 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN associado, memória do projeto.

### 11.1 Fechar DT-CTX-PACK-RULEKEY-01 (fluxo `/close-dt` — 3 portas JÁ atravessadas nas ETAPAs 6/9/10)

- [ ] RESOLVIDA primeiro: seção dedicada a este PROMPT com data, guarda E call site (`content-packs.js:<linha>` + `pack-sync.js:<linha>`), teste discriminador TC-B5 (provado por M-B3), prova de runtime (elo 4).
- [ ] Conferir contrapartida (`grep -c` ≥1) e então REMOVER da CONSOLIDADA (§4 inteira se ficar vazia + índice) e da PENDENTES (seção 2 → 0 DTs, contagem do heading).

### 11.2 Dívidas novas residuais criadas por este PROMPT

- [ ] Registrar na CONSOLIDADA + PENDENTES no mesmo ato (se houver; tabela de findings é a fonte).

### 11.3 Arquivamento do par (somente com as 3 portas verdes e nenhuma `DT-VALIDATION-RUNTIME-PENDING` ativa)

- [ ] Nota de fecho no PLAN (blockquote `✅ EXECUTADO E VALIDADO EM RUNTIME` + Status `Executado`), `mv` do par para `docs/work/done/`, relink de referências ativas (`grep -rln "work/PROMPT_CTX_CORRECAO\|work/PLAN_CTX_CORRECAO" docs/ srv/ test/ | grep -v done`).
- [ ] DoD parcial → NÃO mover; nota `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`

### Validação da Etapa 11

- [ ] `grep -rn "DT-CTX-PACK-RULEKEY-01" docs/debt/` → 0; `grep -c "DT-CTX-PACK-RULEKEY-01" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥1
- [ ] `ls docs/work/done/PROMPT_CTX_CORRECAO_ARQUITETURA.md docs/work/done/PLAN_CTX_CORRECAO_ARQUITETURA.md` → presentes (ou nota de parcial no cabeçalho)
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas + probe `iss`/`uaadomain` (0.3 deferível) | Baixa | leitura + scratchpad |
| 1 | Frente A: `resolveSourceDestination`/`resolveChannelDestination` + erro novo | Alta | destinations.js, errors.js |
| 2 | Frente A: `subdomain` no ctx (loop/scan) + canal nomeado (mail-channel) | Média | loop.js, scan.js, mail-channel.js |
| 3 | Frente A: TC-CTX-27/28, TC-A1 + M-A1/A2 | Média | test/lib, test/integration |
| 4 | Frente B: schema (`enabled/origin/trilha`, `ruleKey`) + catálogo 1.0.2 | Baixa | db/schema.cds, btp-audit-baseline.v1.json |
| 5 | Frente B: sync por `ruleKey` + gate de pack + cópia inativa + `setPackEnabled` | Alta | content-packs, pack-sync, classifier, service.* |
| 6 | Frente B: TC-B1..B6 + M-B1..B3 | Média | test/lib, test/integration |
| 7 | Frente C: política + `adr/archived/` + relink | Média | adr/README, AGENTS.md, docs |
| 8 | Emendas de docs de API/runbook/master/ROTEIRO + `.http` | Baixa | docs/api, docs/runtime, master, ROTEIRO |
| 9 | Validação consolidada local | Baixa | somente execução |
| 10 | Deploy + migração DEV para o CONSUMER + cadeia elos 1–5 (P8) | Alta | scratchpad + operador |
| 11 | `/close-dt` RULEKEY + sync de registries + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11. (7–8 independem de 1–6 e podem rodar antes de 9 em qualquer ordem; 10 depende dos ativos do operador — P8.)

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| — | — | — | — | — | — |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | — | — | — |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO — isolamento de tenant (resolução de destination por `iss`) + máquina de estados (pack enabled × classifier).

### Resumo de mudanças (factual)

- `destinations.js`: `resolve()` genérico substituído por `resolveSourceDestination` (subscriber obrigatório, `iss`, cache `${subdomain}::${name}`) e `resolveChannelDestination` (provider, cache `@provider::`, sem contrato MAV.*).
- `loop.js`/`scan.js`: `subdomain` viaja no ctx do executor e das políticas até o resolve da fonte.
- `ContentPacks.enabled/origin/enabledChangedBy/At` + `Rules.ruleKey`; classifier ganha gate de pack; `copyContentPack` cria pack `USER` inativo; `setPackEnabled` com trilha; sync casa por `ruleKey` (fallback nome 1×, `toKey`).
- ADR-0019/0003 movidas para `docs/architecture/adr/archived/`; política nova no README dos ADRs + invariante no AGENTS.md.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Função | `resolveSourceDestination` (`srv/lib/destinations.js`) | sem `subdomain` → `destination_tenant_context_required` SEM chamada ao SDK | TC-CTX-27; log do worker no teste negativo (elo 3) |
| Cache | chave `${subdomain}::${name}` | 2 tenants homônimos → objetos distintos | TC-CTX-28 |
| Coluna DB | `CONTENT_PACKS.ENABLED/ORIGIN` | cópia: `USER`/`false`; baseline: `MAV`/`true` | `SELECT PACKID, ORIGIN, ENABLED FROM MAV_CONTEXT_CONTENTPACKS` |
| Gate | `classifier.loadPublishedRules` | regra de pack `enabled=false` fora do snapshot | TC-B3; elo 4 (0 Findings antes de ativar) |
| Migração | `syncPlan.toKey` | instalada sem chave ganha `RULEKEY` na 1ª passada | `SELECT NAME, RULEKEY FROM MAV_CONTEXT_RULES WHERE ORIGIN='PACK'` |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| @sap-cloud-sdk/connectivity | `getDestination({destinationName, iss})` | `object \| null` (null = não existe; NÃO lança) | `node_modules/@sap-cloud-sdk/connectivity/dist/scp-cf/destination/destination-from-service.js:53-55` (v4.8.0) |
| @sap-cloud-sdk/connectivity | Additional Properties | `originalProperties.destinationConfiguration['MAV.*']` | medido em us10-001 (F11/pitfall §4.9) |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| Todo SCAN falha com `destination_not_found` após a migração | `iss` mal formado — conferir `uaadomain()` vs binding real (R1; o log imprime o iss usado) |
| SCAN volta a ler dados do provider | chamada residual sem `iss` — `grep -rn "getDestinationWithTimeout" srv/` fora dos 2 pontos |
| Fonte funciona num tenant e falha no outro com config idêntica | cache vazando — chave sem tenant (M-A2 regrediu) |
| Cliente reclama que "cópia não detecta" | comportamento CORRETO (nasce inativa — P4); conferir `ENABLED` e orientar `setPackEnabled` |
| Após sync, regra renomeada perdeu `enabled=false` do cliente | casamento por nome regrediu (M-B3) — conferir `toKey`/`ruleKey` |

### Comandos de smoke profundo

```bash
# 1) nenhum resolvedor fora dos pontos nomeados
grep -rn "getDestination(" srv/ | grep -v destinations.js
# 2) eventos novos vêm do consumer
# (túnel cf ssh + node script — padrão sentinel-pg-diag adaptado a HANA/hdb)
SELECT DISTINCT JSON_VALUE(NORMALIZED,'$.tenant') FROM MAV_CONTEXT_EVENTS WHERE CREATEDAT > '<t0>';
# 3) estado dos packs
SELECT PACKID, ORIGIN, ENABLED, ENABLEDCHANGEDBY FROM MAV_CONTEXT_CONTENTPACKS;
```

### Cobertura runtime conhecida

- **Suíte default:** TC-CTX-27/28, TC-A1 (resolvedor); TC-B1..B6 (ciclo de ativação/sync) — `npm test`.
- **Opt-in / E2E:** nenhum cobre a resolução por `iss` real (só a probe 0.3 e o elo 1 — gap conhecido, ambiente exige subscription).
- **Smoke manual obrigatório:** elos 1–4 da ETAPA 10 (consumer real); remoção da destination do provider (operador) e re-execução de um SCAN verde depois dela — prova final de que NADA lê o provider.
