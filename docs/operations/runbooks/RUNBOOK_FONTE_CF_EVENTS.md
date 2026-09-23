# Runbook — fonte CF Events (audit events do Cloud Foundry)

Como cadastrar, verificar e diagnosticar uma fonte `CF_EVENTS`, incluindo a falha de permissão do Cloud Foundry que passa despercebida por responder 200 com zero eventos.

## 1. O que esta fonte captura

Ciclo de vida de apps e serviços de uma **org** do Cloud Foundry: deploy, start/stop/restart, escala, bind e unbind de serviço, criação de service key, acesso SSH, mudanças de rota. É o que a Audit Log API da subaccount **não** cobre — as duas se complementam e podem conviver no mesmo tenant.

Regime: **pull** (o produto lê a API do cliente por internet, com OAuth — sem túnel, [ADR-0029](../../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) regra 6). A conexão vive na subaccount do assinante como BTP Destination com contrato `MAV.*` ([ADR-0023](../../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md)).

## 2. Pré-requisitos

| # | Pré-requisito | Como confirmar |
|---|---|---|
| 1 | Um **usuário técnico** do Cloud Foundry (não federado por SSO obrigatório — o cadastro usa grant de senha) | consegue fazer `cf login` com usuário e senha |
| 2 | Esse usuário com o papel **Org Auditor** na org observada — *e no registro de identidade que ele de fato autentica* (§5.2) | `cf org-users <org>` lista o usuário sob `ORG AUDITOR` |
| 3 | O **GUID da org** observada | `cf org <nome> --guid`, ou Cockpit → Overview → Org ID |
| 4 | O **API endpoint** da região | `cf target`, ou Cockpit → Overview → API Endpoint |

Uma destination por org: o escopo da leitura é a org, e misturar duas numa conexão só tornaria o watermark ambíguo.

## 3. A destination

A receita canônica é servida pelo próprio produto no wizard (catálogo de tipos de sistema — `srv/catalog/system-types.v1.json`); este runbook não a duplica. O que importa reter:

- `Authentication` é **`OAuth2Password`** com `clientId = cf` e **`clientSecret` vazio** — `cf` é o client público do UAA. Não invente um client novo.
- `tokenServiceURL` é o endpoint do UAA da mesma região: troque `api` por `uaa` e acrescente `/oauth/token`.
- As duas Additional Properties do contrato do produto, ambas obrigatórias e **no namespace `MAV.`**:

| Property | Valor |
|---|---|
| `MAV.connectorType` | `CF_EVENTS` |
| `MAV.cfOrgGuid` | GUID da org observada |

> O nome cru `cfOrgGuid` (sem o prefixo) **não** é aceito: o leitor recusa com `destination_missing_contract` antes de qualquer requisição. É deliberado — aceitar as duas formas mascararia uma destination fora do contrato.

## 4. Verificação de conexão

No wizard, a verificação percorre três camadas e diz em qual parou:

| Camada | O que prova | Falha típica |
|---|---|---|
| `DESTINATION` | a destination existe na subaccount do assinante e tem `MAV.connectorType` | `destination_not_found`, `destination_missing_contract` |
| `CONNECTOR` | o produto tem leitor para o tipo declarado | `connector_not_available` |
| `CREDENTIAL` | uma leitura real de 1 página, janela de 5 minutos, orçamento de 1 | `HTTP 401` (senha/usuário), `HTTP 404` (URL não é o API endpoint), timeout |

**Zero evento é sucesso** nesta camada: o que se prova é que a API respondeu, não que houve movimento nos últimos 5 minutos. Leia a §5.2 antes de concluir que "está tudo certo".

## 5. Diagnóstico

### 5.1 A fonte falha com `CF-BadQueryParameter` código 10005

Formato de data. O CF exige `YYYY-MM-DDThh:mm:ssZ` — **com `Z` e sem milissegundos**. O produto normaliza em `srv/connectors/adapters/CF_EVENTS/reader.js` (`toCfTime`); se este erro aparecer, houve regressão ali, não problema de cadastro. Ver [pitfalls §4.17](../../standards/pitfalls.md).

### 5.2 A fonte está verde e nunca ingere nada — a armadilha principal

**Sintoma:** verificação `ok`, fonte habilitada, `Events` vazio ciclo após ciclo, sem erro em lugar nenhum.

**Causa provável:** falta o papel de leitura. O Cloud Foundry **não recusa** — ele responde `200` com `total_results: 0`, como se a org estivesse parada.

**Como discriminar** (o teste decisivo: comparar duas credenciais na MESMA janela):

```bash
# Com um token que você SABE que enxerga a org (admin/Org Manager):
FROM=$(date -u -d '7 days ago' +%Y-%m-%dT%H:%M:%SZ); TO=$(date -u +%Y-%m-%dT%H:%M:%SZ)
cf curl "/v3/audit_events?organization_guids=<ORG_GUID>&per_page=1&created_ats[gte]=$FROM&created_ats[lte]=$TO"
```

- `total_results` **> 0** aqui e **0** pela fonte → é permissão, não silêncio.
- `total_results` **0** nos dois → a org está mesmo parada; gere um evento (`cf restart <app>`) e repita.

**Antes de culpar o papel, separe as duas causas.** Rode, com a credencial da fonte, uma consulta **sem filtro nenhum** e um `GET /v3/organizations`:

- devolve eventos sem filtro, mas 0 com `organization_guids` → é escopo/filtro;
- devolve **0 em tudo, inclusive `/v3/organizations` e `/v3/spaces`** → a identidade não enxerga nada, e o problema é de **identidade**, não de papel.

**Causa nº 1, e a mais fácil de cometer: `URL` e `tokenServiceURL` em landscapes diferentes** (caso real, 2026-09-02). Os dois campos da destination são independentes e ninguém valida que combinam. `https://api.cf.us10-001…` com `https://uaa.cf.us10…/oauth/token` (sem o `-001`) são landscapes **distintos**: o token é emitido num, apresentado ao outro — que o aceita e responde `200`, mas onde o mesmo e-mail tem **outra identidade** e nenhum papel. É indistinguível de "sem permissão" a olho nu, e faz os papéis parecerem ter sumido.

- **Conferência:** o sufixo de região tem de ser **idêntico** nos dois campos. Para `https://api.cf.us10-001.hana.ondemand.com`, o token service é `https://uaa.cf.us10-001.hana.ondemand.com/oauth/token`. O valor autoritativo está no seu próprio CLI: `cf target` e o `UaaEndpoint` de `~/.cf/config.json`.

**Causa nº 2: o papel.** Só depois de descartar a nº 1, verifique `Org Auditor` na org observada.

**O comando que separa as duas, com a credencial da fonte:**

```bash
cf curl "/v3/organizations?guids=<ORG_GUID>"
```

- `total_results 1` e mesmo assim sem eventos → é **papel**.
- `total_results 0` (e `/v3/spaces` também 0) → é **landscape/identidade**: compare o `iss` do token com o host da `URL` da destination.

**Por isso a recomendação de produção é usuário técnico dedicado**, validado por esse comando no dia do cadastro. Detalhes em [pitfalls §4.16](../../standards/pitfalls.md).

### 5.3 A fonte para de ingerir depois de mexerem na destination

Se o `MAV.connectorType` da destination for trocado com a fonte já em uso, o produto **recusa** a varredura com `connector_type_changed` (422) em vez de ler: o cursor de uma API não pode ser aplicado a outra. É comportamento desenhado (guarda R4, `srv/connectors/scan.js`). Saída: restaure o `MAV.connectorType` original, ou crie uma fonte nova para a destination alterada.

### 5.4 Retenção: o CF esquece antes de você

O Cloud Foundry guarda audit events por **poucos dias** (na ordem de 7). Fonte desabilitada por mais tempo que isso perde a janela de forma irrecuperável — não há backfill possível do lado do CF. O arquivamento contínuo do produto ([F6b](../../work/done/PLAN_CTX_ARQUIVO_RETENCAO.md)) só protege o que já entrou.

## 6. Referências

- Contrato do leitor e do vocabulário: `srv/connectors/adapters/CF_EVENTS/reader.js` e `srv/connectors/adapters/CF_EVENTS/normalize.js` (`fields`) — o adaptador reúne os dois.
- Bateria: `test/lib/test-cf-events.js`, `test/integration/test-cf-second-reader.js`.
- API: [CF v3 — audit events](https://v3-apidocs.cloudfoundry.org/version/3.160.0/#audit-events).
- Ambiente DEV e acesso ao droplet: [RUNBOOK_DEV_HANA_FREE.md](RUNBOOK_DEV_HANA_FREE.md).
