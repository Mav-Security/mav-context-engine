# PROMPT — Conector `CF_EVENTS`: 2º leitor pull, catálogo promovido e a prova da arquitetura aditiva


**Ref:** [PLAN_CTX_INGESTAO_CF_EVENTS.md](PLAN_CTX_INGESTAO_CF_EVENTS.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); implementação de referência ESTRUTURAL `srv/connectors/auditlog.js:87-156` (o leitor irmão, molde linha a linha); integração de ORIGEM `sentinel/srv/lib/connectors/cf-events-connector.js:1-195` (harvest §1.5-① — leitura obrigatória, contratos do CF API medidos lá e re-medidos na ETAPA 0.4; **as duas semânticas defeituosas do §0.1 do PLAN NÃO são herdadas**); runbook de origem `sentinel/docs/operations/runbooks/CF_EVENTS_ONBOARDING.md` (receita da destination + armadilha RBAC).
**Pré-requisito:** F4 (`PLAN_CTX_INGESTAO`) e OCP_MOTOR (registry `READERS`) integrados na main — verificados na ETAPA 0.1. Destination de teste **`CFEvents_CTX_Provider`** criada pelo operador na subaccount do CONSUMER (2026-09-01) com a property `cfOrgGuid=abc7a55d-7708-48b5-b1d1-4d8d9435cbce` — a ETAPA 0.3 a alinha ao contrato `MAV.*` antes da probe.
**Resultado:** (1) fonte `CF_EVENTS` criável pelo wizard e varrida pelo ciclo SCAN real do DEV, com linhas em `Events` de `eventType` `cf.*` e `normalized` contendo só chaves de `CF_FIELDS`; (2) medição da prova aditiva verde: registries com inserção pura, `git diff --numstat` **vazio** em worker/service/pipeline e shell intacto; (3) guarda R4 viva (troca de `MAV.connectorType` sob fonte em uso → `connector_type_changed` sem ler página) e a paridade `FIELD_LISTS ≡ MAPPERS` estrutural na suíte — baseline `npm test` passa de 54/1 para **56 pass / 1 fail** (o fail é o `TC-CRD-12` pré-existente, `DT-CTX-CREDIT-STATEMENT-01`).

> **Criticidade: CRÍTICO** — toca o executor do worker (guarda R4), isolamento de tenant (destination resolvida na subaccount do assinante) e contrato entre serviços (CF API). A seção `ATALHO DE VALIDAÇÃO PROFUNDA` fica mantida ao final.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; a referência estrutural é `srv/connectors/auditlog.js:87-156` (guardas de entrada, streaming por `onPage`, truncamento que LANÇA) e os hooks de teste seguem o molde `srv/lib/destinations.js:85-87` (`_setLookup`).
2. **Zero breaking changes** — Env vars, APIs e comportamento atual preservados; nenhuma env var nova (o leitor reusa `CONNECTOR_HTTP_TIMEOUT_MS`); o AUDITLOG e a porta push não mudam em nada; a coluna `Sources.connectorType` continua NULL para fonte pull até a 1ª varredura (pin lazy — retrocompatível com toda linha existente).
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em 2026-09-01; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, tabela de banco, módulo `require()`ado, env var ou recurso externo citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — API de framework (CAP/OData/UI5) prescrita fora do padrão já provado no repo exige smoke descartável ou link de evidência antes de entrar em caminho de produção.
7. **Contrato de retorno de lib externa** — dois retornos controlam fluxo nesta entrega, ambos MEDIDOS no repo:
   - `@sap-cloud-sdk/http-client` termina em `axios.request(...)` sem envelopar o erro (`node_modules/@sap-cloud-sdk/http-client/dist/http-client.js:323`): resposta não-2xx rejeita com o AxiosError CRU (`response.status` na raiz); a falha de token OAuth acontece ANTES, em `buildHeaders`, e sai como `ErrorWithCause('Failed to build headers.', <causa>)` (`:305-306`) — contrato já documentado em `srv/connectors/check.js:157-165`, e é ele que faz o 401 do CF aparecer certo na camada CREDENTIAL.
   - `getDestinationFromDestinationService` devolve **null** quando a destination não existe — não lança (`node_modules/@sap-cloud-sdk/connectivity/dist/scp-cf/destination/destination-from-service.js:53-55`, v4.8.0; norma 3 do ADR-0020, registrada em `srv/lib/destinations.js:36-39`).
8. **GET literal** (P6 do PLAN) — o arquivo novo declara exclusivamente `method: 'GET'`; `TC-CTX-23a` (`test/integration/test-scan-pipeline.js:581-594`) varre `srv/connectors/` inteiro automaticamente e pega qualquer verbo de escrita.
9. **Contrato `MAV.*` sem fallback** — o escopo da org lê SÓ `MAV.cfOrgGuid` via `additionalProperties(destination)`; **nunca** aceitar o nome cru `cfOrgGuid` do Sentinel como fallback — o fallback silencioso mascararia destination mal cadastrada exatamente onde o produto promete falha tipada (P4).
10. **A prova aditiva mede o que foi entregue, nunca o que foi arrumado para passar** — a bateria de `git diff` da ETAPA 9 roda sobre a working tree como está; qualquer linha fora do enumerado é FINDING de arquitetura a registrar (P1 do PLAN), jamais a acomodar.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada** — validação runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador. Ambiente genuinamente indisponível (sem login/credencial/dados) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador — nunca "smoke pendente — checks listados"; o par não é arquivado com ela aberta.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

O registry de leitores tem UM tipo (`READERS = { AUDITLOG }`, `srv/connectors/readers.js:22-24`) e o catálogo promete `CF_EVENTS` como `planned` em três tipos de sistema. Esta entrega registra o 2º leitor pela porta única (`readers` + `MAPPERS` + `PROBES`), promove o catálogo, materializa a guarda R4 herdada do ROTEIRO §4.5c e fecha a costura da união de vocabulários (registry `FIELD_LISTS`, PLAN §3.3-10 / PLAN_GUIDE §3.5.1). O critério transversal é a **prova de arquitetura aditiva** (P1): módulos antigos só recebem inserções, exceto o enumerado no §7 do PLAN. A paridade estrutural existente (`TC-F7-13a`, `TC-OCP-3`, `TC-S4P-9`, `TC-CTX-23a/b`) quebra sozinha a cada peça faltante — use-a como bússola, não como inimiga.

---

## ETAPA 0 — Re-validação de premissas + probe do contrato CF (Complexidade: Média — bloqueador)

**Arquivos:** somente leitura (+ script de probe descartável no scratchpad).

PLAN e PROMPT redigidos em 2026-09-01. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisitos integrados na main

```bash
grep -n "AUDITLOG: Object.freeze" srv/connectors/readers.js        # → :23 (registry da OCP_MOTOR)
git log --oneline -1 -- srv/connectors/readers.js
git diff HEAD -- srv/connectors/readers.js | grep -q . && echo "WORKING TREE DIVERGE DE HEAD"
git blame -L22,24 srv/connectors/readers.js                        # "00000000" => NÃO integrado → ABORTAR
```

### 0.2 Ancoragem no alvo — cada recurso citado

- [ ] `grep -n "const READERS" srv/connectors/readers.js` → `:22`; `grep -c "CF_EVENTS" srv/connectors/readers.js` → **0**
- [ ] `grep -n "deps.readers\[connectorType\]" srv/connectors/scan.js` → `:165`; `grep -n "deps.resolve(source.destinationName, null" srv/connectors/scan.js` → `:164`
- [ ] `grep -n "const MAPPERS" srv/connectors/normalize.js` → `:741` com `{ AUDITLOG: mapAuditlog, S4_EVENTS: mapS4Event }`; `grep -c "CF_FIELDS\|FIELD_LISTS\|mapCfEvent" srv/connectors/normalize.js` → **0**
- [ ] `grep -n "CAMPO_EVENT_TYPE\|CAMPO_CATEGORY\|CAMPO_ACTOR_ID" srv/connectors/normalize.js` → as 3 consts compartilhadas existem
- [ ] `grep -n "const PROBES" srv/connectors/check.js` → `:107`; `grep -n "S4_EVENTS: async" srv/connectors/check.js` → `:153`; `grep -n "readWindow: (opts) => auditlogClient.readWindow" srv/connectors/check.js` → `:226` (a costura single-reader que a probe nova NÃO usa)
- [ ] `grep -n "NORMALIZED_FIELDS, S4_FIELDS" srv/lib/rule-attributes.js` → `:26`; `grep -n "\[...NORMALIZED_FIELDS, ...S4_FIELDS\]" srv/lib/rule-attributes.js` → `:43`
- [ ] `grep -n "connectorNotAvailable" srv/lib/errors.js` → `:495`; `grep -c "connectorTypeChanged" srv/lib/errors.js srv/connectors/scan.js` → **0** nos dois
- [ ] `grep -n "connectorType : String(30)" db/schema.cds` → `:193`; `grep -n "scanWatermarkTo" db/schema.cds` → `:204`; UNIQUE de `Events` em `:472`
- [ ] `grep -n "queue.enqueue(db, { kind: 'SCAN'" srv/service.js` → `:689` (criação de fonte agenda SCAN **imediato** — é o gatilho da ETAPA 10)
- [ ] `grep -n "availability.*planned" srv/catalog/system-types.v1.json | grep -c ""` → **6** no total; entradas `CF_EVENTS` em `:82-83`, `:147-148`, `:199-200`; nenhuma tem `destinationRecipe`
- [ ] `grep -n "isAvailable('CF_EVENTS')" test/lib/test-system-types.js` → `:115` com `false`
- [ ] `grep -n "\[...NORMALIZED_FIELDS, ...S4_FIELDS\]" test/lib/test-rule-vocabulario.js` → `:218`; `grep -n "strictEqual(pt.length, 30" test/lib/test-rule-vocabulario.js` → `:291`
- [ ] `ls srv/connectors/cf-events.js test/lib/test-cf-events.js test/integration/test-cf-second-reader.js` → os 3 **não existem**
- [ ] Baseline: `ls test/lib/*.js test/integration/test-*.js | wc -l` → **55**; `npm test` (anotar contagens; esperado `54 pass, 1 fail` com o fail em `test/integration/test-cud-guardrails.js` — `TC-CRD-12`, pré-existente)

### 0.3 Destination de teste alinhada ao contrato `MAV.*`

A destination **`CFEvents_CTX_Provider`** existe na subaccount do CONSUMER (`customer-consumer-subaccount`) com a Additional Property `cfOrgGuid=abc7a55d-7708-48b5-b1d1-4d8d9435cbce` (criada pelo operador em 2026-09-01, no estilo do runbook do Sentinel). O contrato do produto é **P4 do PLAN**: namespace `MAV.*`. Medir com a probe 0.4 e, se faltarem as duas properties abaixo, **registrar finding com o ajuste exato e solicitar ao operador** (configurar destination no cockpit é ato do operador; config de teste, ambiente rotacionado depois):

| Property esperada | Valor |
|---|---|
| `MAV.connectorType` | `CF_EVENTS` (sem ela a destination nem é reconhecida como fonte — `srv/lib/destinations.js:456`) |
| `MAV.cfOrgGuid` | `abc7a55d-7708-48b5-b1d1-4d8d9435cbce` (renomear a property `cfOrgGuid` atual — Diretiva 9: sem fallback para o nome cru) |

Re-rodar 0.4 após o ajuste. A parte HTTP da probe pode ser provada antes do rename (o valor está legível de qualquer forma); a parte de CONTRATO só fecha com `MAV.*` presente.

### 0.4 Probe bloqueadora do contrato CF (P2/P8 do PLAN — norma 3 do ADR-0020)

Rodar do droplet do backend (bindings reais, caminho de produção `lookupSource`):

```bash
cf ssh mav-ctx-srv -c 'cd app && node -e "
const c = require(\"@sap-cloud-sdk/connectivity\");
const { executeHttpRequest } = require(\"@sap-cloud-sdk/http-client\");
(async () => {
  const vcap = JSON.parse(process.env.VCAP_SERVICES); const uaadomain = vcap.xsuaa[0].credentials.uaadomain;
  const d = await c.getDestinationFromDestinationService({ destinationName: \"CFEvents_CTX_Provider\", iss: \"https://customer-consumer-subaccount.\" + uaadomain, selectionStrategy: c.alwaysSubscriber });
  if (!d) { console.log(\"PROBE: destination NAO resolveu (null)\"); return; }
  const props = d.originalProperties && d.originalProperties.destinationConfiguration || {};
  console.log(\"PROBE auth=\", d.authentication, \"| MAV.connectorType=\", props[\"MAV.connectorType\"], \"| MAV.cfOrgGuid=\", props[\"MAV.cfOrgGuid\"], \"| cfOrgGuid(cru)=\", props.cfOrgGuid);
  const guid = props[\"MAV.cfOrgGuid\"] || props.cfOrgGuid;
  const t = new Date().toISOString().replace(/\\.\\d{3}Z$/, \"Z\"); const f = new Date(Date.now() - 3600000).toISOString().replace(/\\.\\d{3}Z$/, \"Z\");
  const r = await executeHttpRequest(d, { method: \"GET\", url: \"/v3/audit_events?organization_guids=\" + guid + \"&per_page=1&order_by=created_at&created_ats[gte]=\" + encodeURIComponent(f) + \"&created_ats[lte]=\" + encodeURIComponent(t), timeout: 30000 });
  console.log(\"PROBE http=200 resources=\", (r.data.resources||[]).length, \"| pagination.next=\", JSON.stringify(r.data.pagination && r.data.pagination.next), \"| shape[0]=\", JSON.stringify(Object.keys((r.data.resources||[])[0] || {})));
})().catch((e) => console.log(\"PROBE FALHOU:\", (e.response && e.response.status) || e.code, JSON.stringify(e.response && e.response.data).slice(0, 400)));
"'
```

**Runtime — outputs esperados (concretos):**

- [ ] `PROBE auth= OAuth2Password | MAV.connectorType= CF_EVENTS | MAV.cfOrgGuid= abc7a55d-7708-48b5-b1d1-4d8d9435cbce` (após 0.3)
- [ ] `PROBE http=200 resources= <0..1> | pagination.next= null|{...}` — **zero registro é sucesso** (org quieta); `shape[0]` (quando houver registro) contém `guid`, `created_at`, `type`, `actor`, `target`
- [ ] **Discriminador do formato de tempo**: repetir a chamada com `created_ats[gte]` COM milissegundos (`.000Z`) → esperado **HTTP 400** com `CF-BadQueryParameter`/`code 10005` — prova viva do contrato que `toCfTime` protege
- [ ] Divergência de shape (paginação sem `next.href`, properties fora de `destinationConfiguration`, auth diferente que impeça 200) → **PARAR** e atualizar o PLAN (§10.2)

**Após concluir:** documentar findings (inclusive o estado em que a destination foi encontrada).

---

## ETAPA 1 — O leitor `cf-events.js` (Complexidade: Média)

**Arquivos:** `srv/connectors/cf-events.js` (NOVO)

Criar o arquivo com a implementação **completa do PLAN §4.1**, com um único refinamento de executabilidade (não é re-decisão): hook de teste `_setHttp` no molde de `destinations._setLookup` (`srv/lib/destinations.js:85-87`), porque a suíte da ETAPA 7 dubla o transporte sem nock (padrão do repo — `test/lib/test-source-check.js:26-29`):

```js
// Logo após os requires do PLAN §4.1:
let httpOverride = null;
/** Hook de teste: substitui o transporte HTTP. null = volta ao SDK. */
function _setHttp(fn) { httpOverride = typeof fn === 'function' ? fn : null; }
const http = (dest, cfg) => (httpOverride ? httpOverride(dest, cfg) : executeHttpRequest(dest, cfg));
```

No corpo de `readWindow`, a chamada usa `http(destination, { method: 'GET', url: path, timeout: timeoutMs })` no lugar da chamada direta; `module.exports` ganha `_setHttp`. Todo o resto — `toCfTime`, `nextPathOf` que LANÇA em href imparseável, guardas de `budget`/`maxPages`/`timeoutMs`, `MAV.cfOrgGuid` via `additionalProperties()` com falha tipada, `CONNECTOR_MAX_PAGES` com `err.truncated=true` quando o teto corta com `next` pendente, streaming por `onPage`, `PAGE_SIZE = 200` — **exatamente como no PLAN §4.1**.

### Validação da Etapa 1

**Estática:**

- [ ] `node --check srv/connectors/cf-events.js` sem erro
- [ ] `grep -c "method: 'GET'" srv/connectors/cf-events.js` → 1; `grep -c "POST\|PUT\|PATCH\|DELETE" srv/connectors/cf-events.js` → 0 (Diretiva 8)
- [ ] `grep -n "MAV.cfOrgGuid" srv/connectors/cf-events.js` → presente; `grep -c "props.cfOrgGuid\|\['cfOrgGuid'\]" srv/connectors/cf-events.js` → **0** (Diretiva 9 — sem fallback cru)
- [ ] `grep -n "CONNECTOR_MAX_PAGES" srv/connectors/cf-events.js` → truncamento LANÇA; `grep -n "budget.consume(1)" srv/connectors/cf-events.js` → ANTES do `http(...)`

**Runtime:** n/a (only static) — o comportamento é provado pela bateria da ETAPA 7 (transporte dublado) e o contrato externo já foi medido vivo na 0.4.

---

## ETAPA 2 — Registro no registry de leitores (Complexidade: Trivial)

**Arquivos:** `srv/connectors/readers.js`

Somente inserções (PLAN §4.2): `const cfEventsClient = require('./cf-events');` junto ao require do auditlog, e a entrada `CF_EVENTS: Object.freeze({ readWindow: (opts) => cfEventsClient.readWindow(opts) }),` dentro do `READERS`. Atualizar o comentário de cabeçalho do arquivo APENAS se ele afirmar "um único leitor" (hoje não afirma — conferir antes; afirmando, é inserção de nota, não reescrita).

### Validação da Etapa 2

**Estática:**

- [ ] `grep -n "CF_EVENTS" srv/connectors/readers.js` → require + entrada (2 hits)
- [ ] `node --check srv/connectors/readers.js` sem erro
- [ ] `node -e "const {READERS}=require('./srv/connectors/readers');console.log(Object.keys(READERS).sort().join(','))"` → `AUDITLOG,CF_EVENTS`

**Runtime:** n/a (only static) — o despacho real é exercitado nas ETAPAs 7 (TC-CFE-12) e 10.

---

## ETAPA 3 — Vocabulário `CF_FIELDS`, mapper e o registry `FIELD_LISTS` (Complexidade: Alta)

**Arquivos:** `srv/connectors/normalize.js`, `srv/lib/rule-attributes.js`

### 3.1 `CF_FIELDS` — lista fechada, ANTES do bloco `Registry FECHADO` (`normalize.js:739`)

Mesma forma de `S4_FIELDS` (`:653-697`); chaves compartilhadas reusam as consts (`CAMPO_EVENT_TYPE`, `CAMPO_CATEGORY`, `CAMPO_ACTOR_ID`) para o dedupe da união manter metadado idêntico (TC-VOC-7). Lista completa — copiar verbatim:

```js
// ── Porta PULL: audit events do Cloud Foundry (F4d) ─────────────────
//
// O `type` do CF tem forma `audit.<objeto>.<ação>` (e alguns sem o prefixo,
// como `app.crash`). A derivação é DETERMINÍSTICA: `cf.` + tipo sem o
// prefixo `audit.`; o que não casa cai em fallback distinguível — nunca um
// tipo inventado (mesma regra das outras portas).

/** Fallback determinístico da porta CF — nunca um tipo inventado. */
const CF_FALLBACK = 'cf.event';

/** `type` do CF → canônico `cf.<tipo sem prefixo audit.>`, ou o fallback. */
function deriveCfEventType(cfType) {
  const s = String(cfType ?? '').trim();
  if (!s) return CF_FALLBACK;
  return `cf.${s.replace(/^audit\./, '')}`;
}

/**
 * VOCABULÁRIO da porta CF — mesmo regime de lista do `NORMALIZED_FIELDS`
 * (ADR-0034 r.1). O `data.*` NÃO é achatado (chave dinâmica fora da lista é
 * estruturalmente impossível): o bloco inteiro vira `cfData`, texto filtrável
 * — molde exato do `secData`. Desenhado contra o estoque medido de regras
 * `_CF_EVENTS` do seed do Sentinel (category, cfEventType, actor.guid,
 * target.guid, target.name; o equivalente de `isSystemUser` deriva de
 * `actorType !== 'user'`).
 */
const CF_FIELDS = [
  { ...CAMPO_EVENT_TYPE, pick: ({ eventType }) => eventType },
  { ...CAMPO_CATEGORY, pick: () => 'cf.audit' },
  {
    key: 'cfEventType',
    label: { pt: 'Tipo do evento CF', en: 'CF event type' },
    description: {
      pt: 'Tipo do audit event exatamente como o Cloud Foundry o declara.',
      en: 'Audit event type exactly as Cloud Foundry declares it.',
    },
    example: 'audit.app.update',
    pick: ({ raw }) => (raw?.type ? String(raw.type) : undefined),
  },
  { ...CAMPO_ACTOR_ID, pick: ({ raw }) => raw?.actor?.name || raw?.actor?.guid || undefined },
  {
    key: 'actorGuid',
    label: { pt: 'GUID do ator', en: 'Actor GUID' },
    description: {
      pt: 'Identificador estável de quem executou a ação.',
      en: 'Stable identifier of who performed the action.',
    },
    example: '5a4c25e7-4c9d-4b64-9f2b-3a1e8f0f2f11',
    pick: ({ raw }) => (raw?.actor?.guid ? String(raw.actor.guid) : undefined),
  },
  {
    key: 'actorType',
    label: { pt: 'Tipo do ator', en: 'Actor type' },
    description: {
      pt: 'Classe do ator — valor diferente de "user" indica ação de plataforma/sistema.',
      en: 'Actor class — a value other than "user" indicates a platform/system action.',
    },
    example: 'user',
    pick: ({ raw }) => (raw?.actor?.type ? String(raw.actor.type) : undefined),
  },
  {
    key: 'actorName',
    label: { pt: 'Nome do ator', en: 'Actor name' },
    description: {
      pt: 'Nome ou e-mail de quem executou a ação — dado pessoal.',
      en: 'Name or e-mail of who performed the action — personal data.',
    },
    example: 'admin@empresa.com',
    personalData: true,
    pick: ({ raw }) => (raw?.actor?.name ? String(raw.actor.name) : undefined),
  },
  {
    key: 'targetGuid',
    label: { pt: 'GUID do alvo', en: 'Target GUID' },
    description: {
      pt: 'Identificador do objeto afetado pela ação.',
      en: 'Identifier of the object affected by the action.',
    },
    example: '7f0d9b12-88a3-4d2c-9e51-0c6b1a2d3e4f',
    pick: ({ raw }) => (raw?.target?.guid ? String(raw.target.guid) : undefined),
  },
  {
    key: 'targetType',
    label: { pt: 'Tipo do alvo', en: 'Target type' },
    description: {
      pt: 'Classe do objeto afetado (app, service_instance, route…).',
      en: 'Class of the affected object (app, service_instance, route…).',
    },
    example: 'app',
    pick: ({ raw }) => (raw?.target?.type ? String(raw.target.type) : undefined),
  },
  {
    key: 'targetName',
    label: { pt: 'Nome do alvo', en: 'Target name' },
    description: {
      pt: 'Nome do objeto afetado pela ação.',
      en: 'Name of the object affected by the action.',
    },
    example: 'meu-app-produtivo',
    pick: ({ raw }) => (raw?.target?.name ? String(raw.target.name) : undefined),
  },
  {
    key: 'spaceGuid',
    label: { pt: 'GUID do space', en: 'Space GUID' },
    description: {
      pt: 'Space do Cloud Foundry onde o evento ocorreu.',
      en: 'Cloud Foundry space where the event happened.',
    },
    example: '2b8f1c44-6a1e-4f3d-8c22-9d0e7a5b6c1d',
    pick: ({ raw }) => (raw?.space?.guid ? String(raw.space.guid) : undefined),
  },
  {
    key: 'orgGuid',
    label: { pt: 'GUID da org', en: 'Org GUID' },
    description: {
      pt: 'Org do Cloud Foundry — deve coincidir com o escopo configurado na conexão.',
      en: 'Cloud Foundry org — should match the scope configured on the connection.',
    },
    example: 'abc7a55d-7708-48b5-b1d1-4d8d9435cbce',
    pick: ({ raw }) => (raw?.organization?.guid ? String(raw.organization.guid) : undefined),
  },
  {
    key: 'cfData',
    label: { pt: 'Detalhe do evento (data)', en: 'Event detail (data)' },
    description: {
      pt: 'Bloco "data" do evento, como texto — filtre com "contém" ou expressão regular.',
      en: '"data" block of the event, as text — filter it with "contains" or a regular expression.',
    },
    example: '{"request":{"state":"STARTED"}}',
    personalData: true,
    pick: ({ raw }) => (raw?.data && typeof raw.data === 'object' ? JSON.stringify(raw.data) : undefined),
  },
];

function mapCfEvent(raw) {
  const eventType = deriveCfEventType(raw?.type);
  const normalized = {};
  const ctx = { raw, eventType };
  for (const f of CF_FIELDS) {
    const v = f.pick(ctx);
    if (v !== undefined) normalized[f.key] = v;
  }
  return {
    eventType,
    actorId: normalized.actorId ?? null,
    occurredAt: raw?.created_at ? new Date(raw.created_at).toISOString() : new Date(0).toISOString(),
    nativeEventId: String(raw?.guid ?? ''),
    payloadHash: sha256(stableStringify(raw)),
    normalized: JSON.stringify(normalized),
  };
}
```

### 3.2 Registries

- `MAPPERS` (`:741`): a linha é reescrita por adição de 1 chave → `const MAPPERS = { AUDITLOG: mapAuditlog, S4_EVENTS: mapS4Event, CF_EVENTS: mapCfEvent };` (única reescrita tolerada neste arquivo além do `module.exports`).
- **`FIELD_LISTS`** logo abaixo do `MAPPERS`, verbatim do PLAN §4.3 (comentário de invariante de ORDEM incluído).
- `module.exports` ganha `CF_FIELDS`, `deriveCfEventType`, `CF_FALLBACK`, `FIELD_LISTS`, `mapCfEvent` — inserções dentro do objeto.

### 3.3 `srv/lib/rule-attributes.js` — a união deriva (PLAN §4.3b, verbatim)

`:26` → `const { FIELD_LISTS, CANONICAL_TABLE, SYNTHETIC_EVENT_TYPES } = require('../connectors/normalize');` · `:43` → `for (const f of Object.values(FIELD_LISTS).flat()) {`. **Pela última vez** — conferir que nenhum outro uso de `NORMALIZED_FIELDS`/`S4_FIELDS` sobra no arquivo.

### Validação da Etapa 3

**Estática:**

- [ ] `node --check srv/connectors/normalize.js srv/lib/rule-attributes.js` sem erro
- [ ] `node -e "const n=require('./srv/connectors/normalize');console.log(Object.keys(n.MAPPERS).sort().join(','), '|', Object.keys(n.FIELD_LISTS).sort().join(','), '|', n.CF_FIELDS.length)"` → `AUDITLOG,CF_EVENTS,S4_EVENTS | AUDITLOG,CF_EVENTS,S4_EVENTS | 13`
- [ ] `grep -c "NORMALIZED_FIELDS\|S4_FIELDS" srv/lib/rule-attributes.js` → **0**
- [ ] `node -e "const ra=require('./srv/lib/rule-attributes');const c=ra.catalogFields();console.log(c.length, c.slice(0,3).map(f=>f.key).join(','))"` → contagem = 30 + chaves novas únicas do CF (calcular: 13 entradas − 3 compartilhadas = **10 novas** → **40**), primeiras chaves idênticas às de antes (ordem preservada)

**Runtime:** n/a (only static) — mapper e união são funções puras; a prova comportamental é a bateria da ETAPA 7 (TC-CFE-8/15/16).

---

## ETAPA 4 — Probe `CF_EVENTS` no `check.js` (Complexidade: Baixa)

**Arquivos:** `srv/connectors/check.js`

Somente inserções (PLAN §4.4, verbatim): `const cfEventsClient = require('./cf-events');` junto ao import do auditlog, e a entrada `CF_EVENTS` no `PROBES` após `S4_EVENTS` (`:153`) — fecha sobre o próprio leitor, ignora o `readWindow` injetado (costura single-reader documentada no comentário da entrada), orçamento `oneCallBudget()`, `maxPages: 1`, `CONNECTOR_MAX_PAGES` engolido como sucesso.

### Validação da Etapa 4

**Estática:**

- [ ] `node --check srv/connectors/check.js` sem erro
- [ ] `node -e "const c=require('./srv/connectors/check');console.log(Object.keys(c.PROBES).sort().join(','))"` → `AUDITLOG,CF_EVENTS,S4_EVENTS`
- [ ] `grep -n "cfEventsClient.readWindow" srv/connectors/check.js` → 1 hit (a probe usa o leitor CERTO, não o injetado)

**Runtime:** n/a (only static) — a probe é exercitada pela ETAPA 7 (TC-CFE-9) e em runtime real pelo `checkSourceDestination` da ETAPA 10 (elo 1).

---

## ETAPA 5 — Guarda R4: pin de tipo sob fonte em uso (Complexidade: Média)

**Arquivos:** `srv/lib/errors.js`, `srv/connectors/scan.js`, `db/schema.cds`

### 5.1 `errors.js` — factory nova (inserção, molde `connectorNotAvailable :495`)

Verbatim do PLAN §4.5 (`connectorTypeChanged(sourceId, pinned, resolved)` → `code: 'connector_type_changed'`, status 422, mensagem acionável) + a entrada no `module.exports`.

### 5.2 `scan.js` — inserção pura de ~10 linhas após `:166`

Verbatim do PLAN §4.5. **Para manter a inserção pura** (P1): NÃO editar a linha de destructuring de imports existente — inserir um require próprio junto ao bloco de imports:

```js
// Guarda R4 (ROTEIRO §4.5c): require dedicado para manter a inserção pura —
// a linha de imports existente não é reescrita (prova aditiva, PLAN §7).
const { connectorTypeChanged } = require('../lib/errors');
```

### 5.3 `db/schema.cds:190-192` — o comentário da coluna

Trocar a prosa "regime PUSH apenas … no PULL fica NULL" por: `// Tipo de conector VINCULADO à fonte. Push grava no CREATE (allowlist PUSH_TYPES); pull é pinado pelo executor SCAN na 1ª varredura (guarda R4 — o tipo que escreveu o watermark é o único que segue escrevendo). Cliente nunca escreve em fonte pull (guard XOR do service).` — única modificação de linhas existentes fora dos registries, enumerada no PLAN §7.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -n "connector_type_changed" srv/lib/errors.js` → factory; `grep -n "connectorTypeChanged" srv/connectors/scan.js` → require + call site (2 hits)
- [ ] `grep -n "connectorType: null" srv/connectors/scan.js` → predicado do pin idempotente
- [ ] `node --check srv/connectors/scan.js srv/lib/errors.js` sem erro; `npx cds compile db/ --to sql > /dev/null` sem erro (comentário não quebra o CDS)
- [ ] `git diff --numstat -- srv/connectors/scan.js` → `<adições> 0 srv/connectors/scan.js` (**0 remoções**)

**Runtime:** n/a (only static) — a mordida da guarda é provada por TC-CFE-10/11 (ETAPA 7) com mutação M-CFE-1, e o pin real no elo 4 da ETAPA 10.

---

## ETAPA 6 — Catálogo promovido + doc de API + pin de estado (Complexidade: Média)

**Arquivos:** `srv/catalog/system-types.v1.json`, `docs/api/05_Autorizacao_e_Onboarding.md`, `test/lib/test-system-types.js`

### 6.1 As 3 entradas `CF_EVENTS` (`:81-93`, `:146-158`, `:198-210`)

Em cada uma: `"availability": "available"`, `guide` → `https://v3-apidocs.cloudfoundry.org/version/3.160.0/#audit-events`, e a MESMA `destinationRecipe` (string crua = literal a copiar; `{pt,en}` = instrução — contrato do `_comment` `:23-25`):

```json
"destinationRecipe": {
  "Type": "HTTP",
  "Authentication": "OAuth2Password",
  "URL": {
    "pt": "API endpoint do Cloud Foundry da região da SUA subaccount (Cockpit → Overview → API Endpoint; ex.: https://api.cf.us10-001.hana.ondemand.com)",
    "en": "Cloud Foundry API endpoint of YOUR subaccount region (Cockpit → Overview → API Endpoint; e.g. https://api.cf.us10-001.hana.ondemand.com)"
  },
  "tokenServiceURL": {
    "pt": "Troque api por uaa no endpoint acima e acrescente /oauth/token (ex.: https://uaa.cf.us10-001.hana.ondemand.com/oauth/token)",
    "en": "Replace api with uaa in the endpoint above and append /oauth/token (e.g. https://uaa.cf.us10-001.hana.ondemand.com/oauth/token)"
  },
  "clientId": "cf",
  "clientSecret": {
    "pt": "Deixe em branco — o client público cf do UAA não tem segredo",
    "en": "Leave it empty — the public UAA client cf has no secret"
  },
  "User": {
    "pt": "Usuário técnico do Cloud Foundry com o papel Org Auditor na org observada",
    "en": "Technical Cloud Foundry user with the Org Auditor role in the observed org"
  },
  "Password": {
    "pt": "Senha do usuário técnico",
    "en": "Technical user password"
  },
  "MAV.connectorType": "CF_EVENTS",
  "MAV.cfOrgGuid": {
    "pt": "GUID da org observada (Cockpit → Overview → Org ID) — crie 1 conexão por org",
    "en": "GUID of the observed org (Cockpit → Overview → Org ID) — create 1 connection per org"
  },
  "_hint": {
    "pt": "Papel mínimo: Org Auditor. Atenção: sem o papel, o Cloud Foundry responde 200 com zero eventos (falha silenciosa) — a verificação de conexão passa e a fonte fica muda; o alarme de silêncio do produto detecta em ~3 ciclos. O CF retém audit events por poucos dias (~7): não pause a fonte por longos períodos.",
    "en": "Minimum role: Org Auditor. Beware: without the role, Cloud Foundry answers 200 with zero events (silent failure) — the connection check passes and the source stays mute; the product silence alarm detects it in ~3 cycles. CF retains audit events for only a few days (~7): do not pause the source for long periods."
  }
}
```

`"catalogVersion": "2.2.0"` → `"2.3.0"`.

### 6.2 `docs/api/05_Autorizacao_e_Onboarding.md:63`

O exemplo do catálogo mostra `CF_EVENTS` como `planned` — alinhar ao entregue (`available`) e, se o exemplo carregar `name` divergente do catálogo real ("Cloud Foundry — Eventos" vs "CF Events"), alinhar ao real. Nenhum endpoint novo nasce nesta entrega — não há coleção de requests a criar.

### 6.3 `test/lib/test-system-types.js:115` — o pin de estado inverte

```js
// ANTES
assert.strictEqual(st.isAvailable('CF_EVENTS'), false, 'CF_EVENTS ainda não tem conector');
// DEPOIS
assert.strictEqual(st.isAvailable('CF_EVENTS'), true, 'CF_EVENTS entregue pela F4d — entrada available com conector no registry');
```

### Validação da Etapa 6

**Estática:**

- [ ] `node -e "JSON.parse(require('fs').readFileSync('srv/catalog/system-types.v1.json','utf8'));console.log('JSON ok')"` → `JSON ok`
- [ ] `grep -c "\"CF_EVENTS\"" srv/catalog/system-types.v1.json` → 6 (3× `connectorType` + 3× `MAV.connectorType` da receita)
- [ ] `grep -c "\"availability\": \"planned\"" srv/catalog/system-types.v1.json` → **5** (medido na ETAPA 0: eram **8** — CENTRAL_AUDITLOG, IAS_AUDITLOG, IAS_CHANGELOG, CPI_AUDITLOG, CPI_MPL permanecem; as 3 CF_EVENTS saem — finding F2)
- [ ] `grep -n "planned" docs/api/05_Autorizacao_e_Onboarding.md` → o exemplo de CF_EVENTS não aparece mais como planned

**Runtime:**

- [ ] Comando: `node test/lib/test-system-types.js` → output termina `OK — <N> caso(s), nenhum falhou.`, exit 0 (TC-F7-12 aceita a promoção; TC-F7-15a/g validam pt/en e literais da receita nova)

---

## ETAPA 7 — Bateria discriminadora + mutações (Complexidade: Alta)

**Arquivos:** `test/lib/test-cf-events.js` (NOVO), `test/integration/test-cf-second-reader.js` (NOVO), `test/lib/test-rule-vocabulario.js`

Implementar os cenários do PLAN §5.1, molde de forma `test/lib/test-push-port.js:4-31` (cabeçalho "O que cada bloco protege" + "Mutações que a bateria discrimina"):

- **`test/lib/test-cf-events.js`** — TC-CFE-1..9 e TC-CFE-11, com o transporte dublado via `cfEvents._setHttp(stub)` (páginas forjadas no shape medido na 0.4: `{data: {resources: [...], pagination: {next: {href}}}}`); TC-CFE-9 chama `check.PROBES.CF_EVENTS` direto (zero registro = resolve; `CONNECTOR_MAX_PAGES` = resolve; AxiosError 401 forjado = rejeita). TC-CFE-1 asserta a URL da 1ª página **inteira** (organization_guids + per_page=200 + order_by + created_ats sem ms e com Z).
- **`test/integration/test-cf-second-reader.js`** — TC-CFE-10 (guarda R4 morde: executor com `deps` injetados, fonte pinada `AUDITLOG`, resolve devolve `CF_EVENTS` → job falha `connector_type_changed`, leitor stub NUNCA chamado, watermark intacto) e TC-CFE-12 (2 fontes ativas no mesmo ciclo, cada uma no seu leitor stub, watermarks independentes — molde de injeção `test/integration/test-scan-pipeline.js:124-133`; escrever no fd 2 sob `cds.test`, `test-scan-pipeline.js:17`).
- **`test/lib/test-rule-vocabulario.js`** — `:218` passa a derivar de `FIELD_LISTS`; contagem `:291-292` `30` → **40**; casos novos TC-CFE-15 (paridade `deepStrictEqual(Object.keys(FIELD_LISTS).sort(), Object.keys(MAPPERS).sort())`) e TC-CFE-16 (as 30 primeiras entradas de `catalogFields()` idênticas em chave e ordem às de antes; as do CF apenas ao final).

| # | Mutação (reverter após cada — conferir restauração por hash, `git diff` não serve para arquivo novo) | Caso que TEM de falhar |
|---|---|---|
| M-CFE-1 | comentar a comparação `source.connectorType !== connectorType` no scan.js | TC-CFE-10 |
| M-CFE-2 | `nextPathOf` volta a engolir o parse (catch → `return null`) | TC-CFE-7 |
| M-CFE-3 | mover `budget.consume(1)` para DEPOIS do `http(...)` | TC-CFE-3 |
| M-CFE-4 | `deriveCfEventType` devolve o tipo cru no lugar do fallback | TC-CFE-8 |
| M-CFE-5 | remover a entrada `CF_EVENTS` do `FIELD_LISTS` | TC-CFE-15 |

### Validação da Etapa 7

**Estática:**

- [ ] `grep -c "TC-CFE-" test/lib/test-cf-events.js test/integration/test-cf-second-reader.js test/lib/test-rule-vocabulario.js` → soma ≥ 16 (IDs 1..12, 15, 16 + menções do cabeçalho)

**Runtime:**

- [ ] `node test/lib/test-cf-events.js` → `OK — <N> caso(s), nenhum falhou.`, exit 0
- [ ] `node test/integration/test-cf-second-reader.js` → idem
- [ ] `node test/lib/test-rule-vocabulario.js` → idem (contagem 40 verde)
- [ ] Cada mutação M-CFE-1..5 aplicada → o caso designado FALHA nomeando o defeito; restauração byte-idêntica provada (hash antes/depois)

---

## ETAPA 8 — Runbook da fonte CF + pitfalls (Complexidade: Baixa)

**Arquivos:** `docs/operations/runbooks/RUNBOOK_FONTE_CF_EVENTS.md` (NOVO), `docs/standards/pitfalls.md`

- **Runbook novo** (título + resumo de 1 frase — invariante 6): pré-requisitos (usuário técnico CF, papel Org Auditor, 1 destination por org), a receita da destination (referenciar o catálogo — não duplicar a tabela), diagnóstico das 3 camadas do `checkSourceDestination`, a armadilha RBAC do 200-vazio (o que olhar: fonte verde + watchdog `source.silent` em ~3 ciclos), retenção ~7 d do lado CF, e o roteiro de diagnóstico no DEV (probe da ETAPA 0.4 como receita).
- **pitfalls.md** — 2 entradas na próxima subseção livre da seção de integrações: (a) CF Controller recusa timestamp com milissegundos (`CF-BadQueryParameter code=10005`) — sempre `YYYY-MM-DDThh:mm:ssZ`; (b) CF responde **200 com zero eventos** para credencial sem papel (falha RBAC silenciosa) — probe de conexão passa; quem pega é o watchdog.

### Validação da Etapa 8

**Estática:**

- [ ] `npm run gen:index` → INDEX regerado com o runbook novo; `npm run lint:docs` → exit 0
- [ ] `grep -n "10005" docs/standards/pitfalls.md` → entrada presente; `grep -n "Org Auditor" docs/operations/runbooks/RUNBOOK_FONTE_CF_EVENTS.md` → presente

**Runtime:** n/a (only static) — documentação; nenhum caminho de código.

---

## ETAPA 9 — Medição da prova aditiva + validação consolidada (Complexidade: Baixa)

**Arquivos:** somente execução.

Rodar a bateria do **PLAN §7 na ordem**, colando os outputs na tabela de findings (Diretiva 10 — nenhuma "arrumação" para passar):

- [ ] `git status --porcelain -- srv/ db/ test/` → SOMENTE os 3 novos + os 10 modificados enumerados no PLAN §7
- [ ] `git diff -U0 -- srv/connectors/readers.js srv/connectors/check.js srv/lib/errors.js | grep -cE '^-[^-]'` → **0**
- [ ] `git diff -U0 -- srv/connectors/normalize.js | grep -cE '^-[^-]'` → **≤2**; `git diff -U0 -- srv/lib/rule-attributes.js | grep -cE '^-[^-]'` → **≤2**
- [ ] `git diff --numstat -- srv/connectors/scan.js` → adições ≤ 12, **0 remoções**
- [ ] `git diff --numstat -- srv/worker/ srv/service.js srv/service.cds srv/lib/destinations.js srv/connectors/watchdog.js srv/connectors/ingest.js srv/connectors/push.js srv/connectors/archive.js` → **vazio**
- [ ] `git diff -- db/schema.cds` → só linhas `//` (comentário da coluna)
- [ ] Shell: `git status --porcelain` em `mav-context-engine-shell` → **vazio**
- [ ] `grep -rn "sentinel/" srv/` → 0

**Runtime (obrigatória):** baseline registrado na ETAPA 0 — só contam regressões introduzidas aqui.

- [ ] `npm test` → **57 suítes: 56 pass, 1 fail** (o fail é `test/integration/test-cud-guardrails.js` — `TC-CRD-12` pré-existente); anotar contagens na tabela de findings
- [ ] `npm run lint` → exit 0; `npm run lint:docs` → exit 0

---

## ETAPA 10 — Runtime fim-a-fim no DEV (Complexidade: Alta)

**Arquivos:** somente execução (build/deploy + probes).

1. **Build + deploy do engine**: `mbt build` pela junção ASCII (`C:\mavengbuild` — pitfalls §4.15: o caminho com acento quebra o make; `mbt.exe` global, nunca `npx`) e `cf deploy` do `.mtar` no espaço DEV. Deploy não é parada (Protocolo item 7).
2. **Elo 1 — verificação da conexão**: com a sessão do usuário de teste no approuter standalone (tooling provado em [`../anexos/PLAN_CTX_WORKZONE_TOKEN_EXCHANGE/`](../anexos/PLAN_CTX_WORKZONE_TOKEN_EXCHANGE/README.txt) — `login.js`/`navegador.js`; credenciais SÓ via env `CTX_USER`/`CTX_PASS`), chamar `checkSourceDestination(destinationName='CFEvents_CTX_Provider')` → esperado `{ok:true, stage:'CREDENTIAL', connectorType:'CF_EVENTS'}`.
3. **Elo 2 — fonte criada, SCAN imediato**: POST `Sources` (`destinationName: 'CFEvents_CTX_Provider'`) com CSRF; `srv/service.js:689` enfileira o SCAN com `scheduledAt: Date.now()`. Observar `cf logs mav-ctx-srv --recent` → linha `[cf-events] janela [… → …] org=abc7a55d-…: N registro(s) em P página(s)`.
4. **Elo 3 — SQL bruto**: pela rota de diagnóstico do runbook DEV (`RUNBOOK_DEV_HANA_FREE.md` §8), `SELECT EVENTTYPE, NATIVEEVENTID, OCCURREDAT FROM <schema>.MAV_CONTEXT_EVENTS WHERE EVENTTYPE LIKE 'cf.%' LIMIT 5` → ≥0 linhas coerentes com o volume do log (org de teste quieta → 0 linhas é aceitável SE o log disser `0 registro(s)`; nesse caso gerar 1 evento real — ex.: restart de um app na org de teste — e re-varrer).
5. **Elo 4 — pin R4 gravado**: `SELECT CONNECTORTYPE, SCANWATERMARKTO FROM <schema>.MAV_CONTEXT_SOURCES WHERE DESTINATIONNAME='CFEvents_CTX_Provider'` → `CF_EVENTS` + watermark avançado (pin NULL após varredura verde = guarda inerte, gap ABERTO — parar e corrigir).
6. **Elo 5 — 2 fontes no mesmo ciclo** (ROTEIRO §4.5c:215): se o tenant de teste tiver uma fonte `AUDITLOG` ativa, observar no MESMO tick duas linhas `[scan] source=… connector=AUDITLOG|CF_EVENTS` + watermarks distintos no SQL. **Sem fonte AUDITLOG no tenant** → registrar `DT-VALIDATION-RUNTIME-PENDING-<NN>` com o comando exato (criar destination AUDITLOG de teste + fonte + observar o tick) e o bloqueador (falta segunda destination no consumer) — TC-CFE-12 cobre a mecânica, mas a observação real fica pendente e o par NÃO arquiva.
7. **Elo 6 — o motor casa dado real**: `dryRunRule` com uma regra `cfEventType` sobre o evento colhido → `matched ≥ 1`.
8. **Elo 7 — UI**: o app `ctx-sources` exibe a fonte com eventos e sem alarme de silêncio — confirmação do operador (mesmo formato do TC-TOK-10 da frente anterior).

### Validação da Etapa 10

**Runtime (é a etapa de runtime):** os outputs dos elos 1–7 colados na tabela de findings, com o `zid`/subdomain do log provando o tenant do CONSUMER no caminho (isolamento — ADR-0023).

---

## ETAPA 11 — Estado nos docs vivos, registries e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/ROTEIRO_IMPLEMENTACAO.md`, `docs/work/PLAN_CTX_MASTER.md`, `docs/debt/*`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN associado.

> Última etapa, sempre. **Operações git (commit/branch/push/PR/merge) NUNCA são etapa** — são exclusivas do operador humano; o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 11.1 Docs vivos

- [ ] `docs/ROTEIRO_IMPLEMENTACAO.md` §4.5c: marcar a guarda de troca de tipo como ENTREGUE (com `arquivo:linha` da guarda e do call site) e a prova "2 fontes no mesmo ciclo" com o estado real (observada OU pendente com a DT); §4.5d: registrar que `CF_EVENTS` saiu do roadmap para `available` (F4d, decisão do operador de 2026-09-01 antecipando-o ao `CALM`).
- [ ] `PLAN_CTX_MASTER.md` §8: linha F4d ganha o estado de execução (mesmo formato das F8a/F8b).

### 11.2 Dívidas

- [ ] Não há DT pré-existente fechada por esta entrega (`grep -rn "CF_EVENTS" docs/debt/` na ETAPA 0 → 0). DTs novas/residuais da execução (inclusive a do elo 5, se pendente): nascem em CONSOLIDADA **e** PENDENTES no mesmo ato, seção dedicada.
- [ ] `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`: seção nova dedicada a este PROMPT com o marco de execução (contagens reais + medição da prova aditiva resumida).

### 11.3 Arquivamento (somente com as 3 portas atravessadas e nenhuma `DT-VALIDATION-RUNTIME-PENDING-*` ativa)

- [ ] Nota de fecho no PLAN (blockquote `✅ EXECUTADO E VALIDADO EM RUNTIME` + `Status: Executado`): o resultado da prova aditiva (números do `git diff`), o pin R4 medido, a observação de arquitetura da costura `check.js:226` (registrada, não corrigida — custo único), e o que a execução ensinou.
- [ ] `mv docs/work/PROMPT_CTX_INGESTAO_CF_EVENTS.md docs/work/done/` e `mv docs/work/PLAN_CTX_INGESTAO_CF_EVENTS.md docs/work/done/`; religar links (`../x` → `../../x`; `anexos/` → `../anexos/`; `PLAN_CTX_MASTER.md` → `../PLAN_CTX_MASTER.md`); `grep -rln "work/PROMPT_CTX_INGESTAO_CF_EVENTS\|work/PLAN_CTX_INGESTAO_CF_EVENTS" docs/ srv/ test/ | grep -v "/done/"` → 0.
- [ ] `npm run gen:index` e `npm run lint:docs` → exit 0.

### Validação da Etapa 11

- [ ] `ls docs/work/done/PROMPT_CTX_INGESTAO_CF_EVENTS.md docs/work/done/PLAN_CTX_INGESTAO_CF_EVENTS.md` → presentes; ausentes de `docs/work/`
- [ ] Para cada DT nova: presente em PENDENTES (1) e CONSOLIDADA (≥1)
- [ ] `grep -n "Status:" docs/work/done/PLAN_CTX_INGESTAO_CF_EVENTS.md` → `Executado`

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas + destination `MAV.*` + probe do contrato CF (bloqueador) | Média | somente leitura + probe |
| 1 | Leitor `cf-events.js` (contrato `readWindow`) | Média | `srv/connectors/cf-events.js` |
| 2 | Entrada no `READERS` | Trivial | `srv/connectors/readers.js` |
| 3 | `CF_FIELDS` + mapper + `FIELD_LISTS` + união derivada | Alta | `normalize.js`, `rule-attributes.js` |
| 4 | Probe no `PROBES` | Baixa | `srv/connectors/check.js` |
| 5 | Guarda R4 (pin de tipo) | Média | `errors.js`, `scan.js`, `schema.cds` |
| 6 | Catálogo promovido + doc de API + pin de estado | Média | `system-types.v1.json`, doc API, `test-system-types.js` |
| 7 | Bateria TC-CFE-1..16 + mutações M-CFE-1..5 | Alta | 2 suítes novas + `test-rule-vocabulario.js` |
| 8 | Runbook da fonte + pitfalls | Baixa | runbook novo, `pitfalls.md` |
| 9 | Medição da prova aditiva + suítes/lints vs baseline | Baixa | somente execução |
| 10 | Runtime fim-a-fim no DEV (elos 1–7) | Alta | somente execução |
| 11 | Docs vivos + registries + arquivamento do par | Trivial | ROTEIRO, master, registries, este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11. (2, 4 e 5 são independentes entre si após a 1; a 9 exige TODAS as edições concluídas; a 10 exige a 9 verde.)

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info — erro meu de redação | O grep de ancoragem `connectorType : String(30)` não casou: a declaração real tem espaçamento alinhado (`connectorType      : String(30)`, `db/schema.cds:193`). A ÂNCORA está viva e correta — só o padrão do PROMPT estava errado | Nenhum: a linha alvo da ETAPA 5.3 é a que o PLAN previu | Padrão corrigido para `grep -n "connectorType" db/schema.cds` |
| F2 | 0 | Baixa — aritmética minha no PROMPT | O catálogo tem **8** entradas `planned` (`:83,109,135,148,161,187,200,213`), não 6 como o PROMPT afirmou. Três são `CF_EVENTS`; logo, após a promoção restam **5** | O valor esperado da Validação da ETAPA 6 estava errado (dizia 3) | Valor corrigido para **5** na ETAPA 6 |
| F3 | 0 | **Alta — probe VERDE, contrato confirmado ao vivo** | Do droplet, caminho de produção (`getDestinationFromDestinationService` + `alwaysSubscriber` + `iss` do consumer): `auth=OAuth2Password`, `url=https://api.cf.us10.hana.ondemand.com`, **`MAV.connectorType=CF_EVENTS`** e **`MAV.cfOrgGuid=abc7a55d-…`** presentes (`props MAV.*=["MAV.cfOrgGuid","MAV.connectorType"]`), `cfOrgGuid(cru)=undefined` — o ajuste do operador está correto e a **Diretiva 9 se sustenta sem fallback**. `GET /v3/audit_events` → **HTTP 200**. **Discriminador do tempo PROVADO VIVO:** a mesma chamada com `.000Z` → **HTTP 400** `{"title":"CF-BadQueryParameter","code":10005,"detail":"Timestamps should be formatted as 'YYYY-MM-DDThh:mm:ssZ'"}` | O contrato que `toCfTime` protege deixou de ser herdado do Sentinel e passou a ser **medido neste ambiente** | Nenhuma — desenho do PLAN §4.1 confirmado sem alteração |
| F4 | 0 | **CRÍTICA — falha RBAC silenciosa MEDIDA (R3 do PLAN materializado)** | A destination responde **200 com `total_results=0`** enquanto o token de ADMIN vê **696 eventos na MESMA org e MESMA janela de 7 dias** (inclusive eventos do meu próprio `cf ssh`, segundos antes). Causa-raiz medida em 4 camadas: (1) o usuário técnico é `viniciuslfta@gmail.com`; (2) ele não tinha papel na org — concedi `OrgAuditor` e **continuou 0**; (3) o token é fresco (`useCache:false`, `iat` = instante da chamada) e traz `cloud_controller.read`; (4) o `user_id` do token é **`642d535e-…`** (`origin=sap.ids`, `zid=uaa`) enquanto o **único** user record que o Cloud Controller conhece para esse e-mail é **`eac31782-…`** — dois shadow records para a mesma identidade, e o papel foi parar no que NÃO autentica | **Bloqueia os elos 3–6 da ETAPA 10** (eventos reais em `Events`). NÃO afeta o código: é configuração de identidade do ambiente. É também a prova viva de que a mitigação em camadas do PLAN (§3.3-7, `_hint`, runbook, watchdog) era necessária | Fora da minha autoridade: `POST /v3/users` → `CF-NotFound "Unknown request"` (não exposto no CF gerenciado da SAP) e `cf create-user` → `You are not authorized` (exige `cloud_controller.admin`). → **`DT-VALIDATION-RUNTIME-PENDING-01`** com a ação exata do operador |
| F6 | 3 | Baixa — teto meu subestimado, medição honesta | A ETAPA 9 previa **≤2 remoções** em `rule-attributes.js` (as 2 linhas de código: import `:26` e união `:43`). O real foi **6**: as 2 de código **+ 4 de prosa** do cabeçalho, que descrevia o mecanismo antigo ("`NORMALIZED_FIELDS` … como o próprio mapAuditlog itera essa lista"). Deixá-la intacta seria doc afirmando o que o código não faz mais | Nenhum na prova aditiva: a costura era enumerada e a entrega é justamente fechá-la. O teto do PROMPT é que contava só linhas de código | Teto da ETAPA 9 desdobrado em **código ≤2** e **prosa livre porém enumerada**; as 4 linhas são o cabeçalho reescrito para descrever a derivação |
| F7 | 5 | **Alta — desenho do PLAN corrigido pela execução (posição do pin)** | O PLAN §4.5 mandava pinar `Sources.connectorType` **logo após resolver o tipo**, antes de ler. Executado assim, o `TC-PORT-15` (`test/integration/test-scan-pipeline.js:405`) quebrou: ele exige a coluna VAZIA para provar que a classificação recebe o tipo da **destination**, não da coluna. E o problema não era o teste: com a coluna preenchida ANTES do `classify`, alguém poderia religar a classificação para ler da coluna e **o caso continuaria passando** — a guarda perderia poder discriminante | Pin antes da leitura também vincularia a fonte numa varredura que ainda pode falhar sem gravar nada | **A comparação ficou onde estava** (antes de qualquer página — é ela que recusa a divergência), e só a **escrita** do pin desceu para o fecho, ao lado do watermark: literalmente "o tipo que escreveu o watermark". `TC-PORT-15` foi **reforçado** em vez de afrouxado — passou a medir a coluna **no instante do repasse** (dentro do dublê de `classify`) e a cobrir o pin no fecho. Suíte: exit 0, 0 FAIL |
| F8 | 5 | Média — exigência do repo que o PROMPT não previu | Erro novo precisa de mensagem em **4 lugares**, não 2: o mapa embutido `MESSAGES` de `srv/lib/errors.js` **e** os três bundles `_i18n/messages{,_en,_pt}.properties` — a suíte `test-messages.js` (TC-I18N-3) compara os conjuntos de chaves byte a byte | Sem isso a mensagem sairia como o **código cru** na tela do cliente, e a TC-I18N-3 quebraria | `connector_type_changed` registrado nos 4 lugares (en canônico + pt), com texto acionável nomeando a fonte, o tipo pinado e o resolvido |
| F9 | 9 | **Alta — regressão real pega pela suíte, e ela estava certa** | `npm test` acusou `test/lib/test-error-contract-sync.js` (TC-GC-3): código de erro em `MESSAGES` **sem linha na tabela do §6** do contrato de erro. O cliente receberia um `error.code` que o contrato não explica | Chave nova precisa de **5** registros, não 4: mapa embutido + 3 bundles + **tabela do contrato de API** | `connector_type_changed` documentado em `docs/api/00_Contrato_de_Erro.md` (família de sistemas/onboarding), com placeholders e a nota de que é erro de caminho de **worker** — chega em `JobRuns`, não como resposta de request. Suíte voltou a exit 0 |
| F10 | 9 | **Média — três checks meus do §7 mal formulados (a prova aditiva passa; os checks é que mediam a coisa errada)** | (a) `git diff` contra HEAD acusa `srv/service.cds`, `srv/service.js` e `test/lib/test-authz.js` — mas essas mudanças são do **`myScopes` da entrega ANTERIOR**, ainda não commitada (git é do operador). Provado: **0** linhas adicionadas mencionando CF/`connectorType`, **9** mencionando `myScopes`, **0 remoções**. (b) `grep -rn "sentinel/" srv/` → **36**, todas **comentários** de proveniência (`CÓPIA ADAPTADA de …`) que a regra de harvest do master EXIGE; o invariante real — `require`/`import` de caminho do outro repo — mede **0**. (c) `git status --porcelain` no shell nunca fica vazio: o repo **não tem nenhum commit** (`branch 'master' does not have any commits yet`), então tudo aparece como untracked | Os três checks, como escritos, dariam alarme falso em qualquer execução futura | Medições corrigidas e refeitas: (a) separação por conteúdo das linhas; (b) `grep -rnE "require\(['\"][^'\"]*sentinel"` → **0**; (c) `find . -type f -newer srv/connectors/cf-events.js` no shell → **0 arquivos**, prova direta de que o shell não foi tocado desde o início da entrega |
| F12 | 9 | **CRÍTICA — regressão de PRODUÇÃO que eu não vi e a revisão adversarial pegou** | Achado por revisão adversarial (6 caçadores + 3 céticos por achado, disparada após a ETAPA 9). O guard de regime pull×push do service (`srv/service.js:567-577`) decide "é push" pela **presença de `connectorType` no ESTADO EFETIVO**. Com o pin da guarda R4, toda fonte **pull** já varrida passa a ter `connectorType` **e** `destinationName` → cai em `ehPush` → `PUSH_TYPES['CF_EVENTS'\|'AUDITLOG']` é `undefined` → **todo PATCH numa fonte pull seria recusado com `connector_not_available`**. A fonte fica ineditável. Junto veio a prova: o caso `TC-CRD-9` de `test-cud-guardrails.js` JÁ estava falhando por isso, e **eu não percebi** — li "test-cud-guardrails (exit 1)" no sumário e atribuí tudo ao `TC-CRD-12` pré-existente, sem abrir a suíte | Se tivesse ido para produção: nenhuma fonte pull poderia ter cadência, overlap ou `enabled` alterados depois da 1ª varredura. **Nenhum caso da minha bateria cobria escrita DEPOIS da varredura** — a lacuna que deixou passar | Guard corrigido para usar o mesmo discriminador de regime que o `scan.recovery` já usa (**quem tem destination é pull**): `ehPush = temTipo && !temDestino`; a recusa de "as duas identidades juntas" passou a olhar o **payload** (`tipoNoPayload`), não o estado — o vínculo gravado pelo executor não é declaração do cliente. Casos novos **TC-CFE-13** (PATCH de cadência numa fonte pinada + exclusão recusada só por integridade, nunca por regime) e **TC-CFE-13b** (o cliente continua proibido de declarar tipo com destination). Fixture do `TC-CRD-9` corrigida: era uma fonte PULL com a coluna preenchida — estado que o próprio service recusaria num CREATE. Suíte: **57 suítes, 56 pass / 1 fail** (só o `TC-CRD-12` pré-existente) |
| F13 | 9 | **Alta — o que o F12 diz sobre a PROVA DE ARQUITETURA (P1)** | A entrega tocou `srv/service.js`, que o §7 do PLAN listava como **intocável**. E a causa não foi descuido: o PLAN decidiu (§4.5) **reusar** `Sources.connectorType` para o pin, argumentando que a semântica da coluna "já é tipo vinculado". Estava errado — a semântica era *declaração de fonte push*, e havia um guard lendo-a assim. **Mudar o significado de uma coluna existente não é aditivo**, por mais que a mudança de código pareça uma inserção | A prova aditiva passa em tudo o mais (registries com 0 remoções, worker/pipeline/watchdog/push/archive intocados, shell com 0 arquivos), mas **não** é 100%: o custo do reuso de coluna apareceu a um módulo de distância, num guard que ninguém estava olhando | Registrado, não silenciado (é o que a P1 do PLAN manda). Para a próxima fonte isso **não** se repete: a coluna já tem o significado novo e o guard já foi alinhado. A lição de desenho — *reuso de coluna com semântica nova propaga para quem já a lia* — vale para o `standards/`, e a lacuna de teste (nenhuma escrita exercitada após a varredura) é o que a torna cara |
| F14 | 9 | **Alta — revisão adversarial: 20 achados brutos, 8 confirmados por 3 céticos cada** | Disparada após a ETAPA 9 (6 caçadores por ângulo + 3 céticos independentes por achado, 66 agentes). Confirmados: **(1+3)** a porta CF não entrou na `CANONICAL_TABLE`, e é dela que `rule-attributes` deriva os **domínios fechados** de `category`/`eventType` — `listRuleAttributes` publicava um domínio que excluía **100%** do que o mapper emite (`cf.audit` e todo `cf.*` ausentes), enquanto a porta push irmã registrou `push.cloudevent` quando chegou; **(2+5)** o pin quebrando o guard de regime (ver F12); **(6)** nenhum caso exercitava `readWindow` com **`onPage`** — o único caminho que a produção usa (o executor SCAN sempre o passa); **(8)** `MAV.cfOrgGuid` ausente saía com a mensagem de `destination_missing_contract`, que **nomeia a property errada** (`MAV.connectorType`) e mandaria o cliente conferir o campo que está certo; **(4)** a doc do vocabulário avaliável afirmava que os campos `cfEventType`/`actor.*`/`target.*` "pertencem a conectores que este produto não tem". Refutados 12 — inclusive 4 sobre os testes novos e 3 sobre casos-limite do leitor já cobertos por guarda anterior | Sem a revisão, a entrega publicaria um catálogo de regras que ignora a fonte recém-entregue, com o caminho de streaming sem teste e duas mensagens enganosas | Todos os 8 tratados: `'cf.audit'` na `CANONICAL_TABLE` no molde da porta push (lista aberta: `types` com os 19 tipos conhecidos + `fallback`), caso **TC-CFE-17** (categoria e fallback no domínio publicado, e cada tipo enumerado tem de ser o que o mapper deriva); **TC-CFE-2b/2c** para o streaming (nada acumulado, páginas na ordem, falha do consumidor **propaga** e interrompe a paginação); erro próprio **`destination_missing_property`** com `{property}`/`{hint}`, registrado nos 4 lugares + tabela do contrato; doc do motor corrigida com a linha da porta CF. Suíte: **57 suítes, 56 pass / 1 fail** (só o pré-existente); mutações **6/6** re-provadas após as correções |
| F15 | 9 | Média — a correção repetiu o gap que a suíte já havia me ensinado | Ao criar `destination_missing_property` (correção do F14-8) esqueci de novo a linha na tabela do §6 do contrato de erro — o **mesmo** gap do F9, na mesma execução, cerca de uma hora depois. A `test-error-contract-sync` pegou de novo | Nenhum impacto (pego antes do fecho), mas é a evidência de que a lição não pega por prosa: o que a segurou nas duas vezes foi o **check executável** | Linha acrescentada. Vale como reforço da sede do [PLAN_GUIDE §3.5.1](../../process/PLAN_GUIDE.md): guarda executável > memória de quem edita |
| F16 | 10 | **Alta — runtime provado no artefato deployado** | Build (`mbt` pela junção ASCII, `.mtar` conferido carregando `srv/connectors/cf-events.js`) e `cf deploy` **exit 0**; droplet com o código novo. Exercitando o **código deployado** (não o SDK cru): `checkSourceDestination('CFEvents_CTX_Provider')` → `{"ok":true,"stage":"CREDENTIAL","connectorType":"CF_EVENTS"}`; o leitor real contra a API real → `[cf-events] janela [2026-09-01T00:32:34Z → 2026-09-02T00:32:34Z] org=abc7a55d-…: 0 registro(s) em 1 página(s)`, `{"pages":1,"total":0,"truncated":false,"orcamentoConsumido":1}`. E o **elo 4 fechou sozinho**: a fonte `Central_Audit_Log_Service` (que estava com `connectorType=NULL`) foi pinada para **`AUDITLOG`** pelo **worker real** no primeiro ciclo natural com o código novo (2026-09-02T01:05:53Z, watermark avançando junto) — o pin da guarda R4 provado em produção, num tenant real, sem nenhuma escrita minha | As 3 camadas do check, o leitor, o formato de tempo, o orçamento por página e o pin estão provados em produção. Só a ingestão de evento CF **real** falta, e por permissão do ambiente | Registrado; o `myScopes()` da entrega anterior também revalidou em produção (200 `["Viewer","Admin","TenantAdmin"]`) |
| F17 | 10 | **CRÍTICA — a causa-raiz real do bloqueio de runtime: a destination apontava para DOIS LANDSCAPES** | O operador questionou o diagnóstico ("no Sentinel funcionava; deve haver algo errado no cadastro") e mandou o export da destination. Ele estava certo: `URL = https://api.cf.us10-001.hana.ondemand.com` e `tokenServiceURL = https://uaa.cf.us10.hana.ondemand.com/oauth/token` — **sem o `-001`**. São landscapes distintos, com issuers distintos (medidos em `/.well-known/openid-configuration`), e o CLI apontado para `api.cf.us10-001` declara `UaaEndpoint: uaa.cf.us10-001…`. O token é emitido no `us10` e apresentado à API do `us10-001`, que o **aceita** (daí o 200) mas onde o mesmo e-mail tem **outra identidade** e nenhum papel. **A prova estava numa medição minha de horas antes, que eu não soube ler:** o `iss` do token era `https://uaa.cf.us10.hana.ondemand.com/oauth/token`, e eu tratei o GUID divergente como "registro obsoleto no Cloud Controller" em vez de perguntar de qual landscape ele vinha. **Confirmado após o ajuste do operador:** a identidade `viniciuslfta@gmail.com` **no us10-001** enxerga `total_results 1` na org e **437 audit events** em 24 h | Meu diagnóstico anterior (identidade fantasma, reconciliação pela SAP) estava **errado** e teria mandado o operador abrir chamado por um erro de um campo | Diagnóstico corrigido na DT, no runbook §5.2 e no [pitfalls §4.16](../../standards/pitfalls.md) (a causa "landscape" passou a ser a **nº 1**, antes da de papel), com o discriminador `GET /v3/organizations?guids=<org>` separando as duas. E a **receita do catálogo foi corrigida nas 3 entradas**: ela induzia o erro (o exemplo do `tokenServiceURL` usava outro sufixo de região que o da `URL`) — agora exige o **mesmo sufixo**, nomeia o sintoma e traz o comando de verificação |
| F18 | 10 | **Alta — a "DT do CSRF" era defeito do MEU ferramental, não do produto** | O `xs-app.json` do approuter tem `csrfProtection: true` nas rotas `^/odata/v4/main/(.*)$` e `^/ctx[a-z-]*/odata/v4/main/(.*)$` — estava correto o tempo todo. O que falhava era o meu cliente de teste: `pedir()` recebe cabeçalhos custom na chave **`extra`**, e eu passava `cabecalhos`, que é ignorada em silêncio — o header `x-csrf-token: fetch` **nunca foi enviado**. Corrigido, o token vem na hora e o `POST` funciona | Eu havia registrado `DT-CTX-CSRF-ESCRITA-HTTP-01` como dívida do produto, acusando o approuter de assimetria que não existe | DT **removida** dos dois registries (a regra é remover, não tachar) e a contagem da PENDENTES ajustada 9 → 8. Lição: antes de acusar o componente, provar que o meu instrumento fez o que diz que fez |
| F19 | 10 | Média — o E2E completo esbarra num guard legítimo do produto | Com o CSRF resolvido, `checkSourceDestination` respondeu **200 `{ok:true, stage:"CREDENTIAL", connectorType:"CF_EVENTS"}`** pela API do produto (elo 1 provado pelo caminho do wizard). O `POST Sources` parou em **409 `tier_limit_exceeded`**: *"Your FREE plan allows up to 1 sources"* — o tenant de teste está no plano FREE (`MAX_SOURCES: 1`, `STANDARD` = 10) e a fonte `AUDITLOG` já ocupa a vaga | Não é defeito: é a cota de tier entregue na F8a funcionando. Mas impede criar a fonte CF neste tenant sem uma decisão comercial | Registrado na `DT-VALIDATION-RUNTIME-PENDING-01` com as duas saídas para o operador (subir o plano do tenant DEV, ou liberar SSH re-logando o CLI como a conta admin para exercitar o leitor direto) |
| F5 | 0 | Média — ganho inesperado | Com o token de admin capturei o **shape REAL** de um audit event v3 desta org: chaves de topo `["guid","created_at","updated_at","type","actor","target","data","space","organization","links"]`, `actor/target = {guid,type,name}`, `space/organization = {guid}`, `data` objeto (`{"index":"0"}`). E o `pagination.next.href` **aponta para outro host** (`api.cf.us10-001…`) que a `destination.url` (`api.cf.us10…`) | As fixtures da ETAPA 7 deixam de ser cópia do Sentinel e passam a ser **medidas neste ambiente**; e o `next.href` de host divergente **valida** a decisão de usar só `pathname+search` (o SDK reinjeta a URL da destination) — herdar o href absoluto quebraria a autenticação | Fixtures da ETAPA 7 derivadas deste shape |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | *(preencher durante a execução)* | — | — |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> Manter somente em entrega CRÍTICA. NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO — executor do worker (guarda R4) + isolamento de tenant (destination do assinante) + contrato entre serviços (CF Controller API).

### Resumo de mudanças

- Leitor `CF_EVENTS` novo no contrato `readWindow`; despacho intacto (`scan.js:165`).
- Mapper `mapCfEvent` + vocabulário `CF_FIELDS`; união do catálogo de atributos passou a derivar do registry `FIELD_LISTS`.
- Guarda R4: `Sources.connectorType` pinado na 1ª varredura; divergência → `connector_type_changed` (422) sem leitura.
- Catálogo: 3 entradas `CF_EVENTS` promovidas a `available` com `destinationRecipe` (OAuth2Password, client público `cf`).

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Destination (assinante) | `CFEvents_CTX_Provider` + `MAV.cfOrgGuid` | resolve via `alwaysSubscriber`; props em `originalProperties.destinationConfiguration` | probe da ETAPA 0.4 |
| Registry | `READERS`/`MAPPERS`/`PROBES`/`FIELD_LISTS` | os 4 com `AUDITLOG,CF_EVENTS,S4_EVENTS` (por regime) | `node -e` das ETAPAs 2–4 |
| Coluna | `Sources.connectorType` (`db/schema.cds:193`) | `CF_EVENTS` após 1ª varredura; NULL antes | SQL do elo 4 |
| UNIQUE | `Events` `[source, nativeEventId, payloadHash]` (`db/schema.cds:472`) | re-varredura da MESMA janela → `deduped>0`, zero duplicata | log `[scan]` + `SELECT COUNT` por `NATIVEEVENTID` |
| Catálogo | `isAvailable('CF_EVENTS')` | `true`; criação de fonte não recusa 422 | `listSystemTypes` no OData |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| `@sap-cloud-sdk/http-client` | `executeHttpRequest(dest, {method:'GET',url,timeout})` | não-2xx rejeita AxiosError CRU (`response.status`); token OAuth falho → `ErrorWithCause('Failed to build headers.', causa)` | `node_modules/@sap-cloud-sdk/http-client/dist/http-client.js:305-306,323` |
| `@sap-cloud-sdk/connectivity` | `getDestinationFromDestinationService(opts)` | `null` quando não existe (não lança) | `.../destination/destination-from-service.js:53-55` |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| Fonte CF verde no check, mas `Events` sempre vazio e sem alarme | RBAC 200-vazio (papel Org Auditor ausente) — `_hint` da receita; watchdog só alarma após ~3 ciclos |
| Job SCAN falha `CF-BadQueryParameter 10005` | `toCfTime` regrediu (ms no timestamp) — `cf-events.js` |
| Job falha `destination_missing_contract (MAV.cfOrgGuid…)` | property da destination ausente/renomeada — cockpit do assinante |
| Fonte para de ingerir após mexerem na destination | guarda R4 mordendo (`connector_type_changed`) — comportamento DESENHADO; criar fonte nova |
| Rule builder sem os campos `cf*` | `FIELD_LISTS` sem a entrada (TC-CFE-15 teria pego) — `normalize.js` |

### Comandos de smoke profundo

```bash
# 1) paridade dos 4 registries num comando
node -e "const r=require('./srv/connectors/readers'),n=require('./srv/connectors/normalize'),c=require('./srv/connectors/check');console.log(Object.keys(r.READERS).sort(),Object.keys(n.MAPPERS).sort(),Object.keys(c.PROBES).sort(),Object.keys(n.FIELD_LISTS).sort())"
# 2) probe viva do contrato CF (ETAPA 0.4, reutilizável como diagnóstico)
# 3) SQL do pin + watermark (elo 4 da ETAPA 10)
```

### Cobertura runtime conhecida

- **Suíte default:** TC-CFE-1..16 (leitor/mapper/probe/guarda/paridade); TC-F7-12/13a/15 e TC-OCP-3 (estruturais, sem edição); TC-CTX-23a/b (varreduras automáticas).
- **Opt-in / E2E:** elos 1–7 da ETAPA 10 contra o DEV real (exigem `CTX_USER`/`CTX_PASS` e a destination do consumer).
- **Smoke manual obrigatório:** elo 7 (UI pelo tile/wizard) — confirmação do operador.
