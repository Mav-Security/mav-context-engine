# Incidente — federação Work Zone do MAV Context Engine (DEV, 2026-08-12→14)

Dossiê completo da investigação da federação no SAP Build Work Zone: causas encontradas e corrigidas, matriz de conformidade com os guias SAP, experimentos controlados e o defeito remanescente de serving que aguarda resposta da SAP.

## Experimentos controlados de ID (2026-08-14)

| Hipótese | Teste | Resultado |
|---|---|---|
| Hífen no `sap.app.id` (divergência manifest × nome normalizado do repo, finding F18) | App `ctx-onboarding` renomeado para `ctxonboarding` em todas as superfícies (manifest/namespace/CDM), deployado, canal atualizado; `ctx-matrices` mantido como controle | **Negativo** — o app renomeado falha com o mesmo 404 do controle (`/…mavctxengine.ctxonboarding/~deployId~/` → Cannot GET). Hífen descartado como causa |
| `sap.cloud` aninhado no manifest (KBA sugerida) | Inspeção do `manifest.json` **dentro do zip publicado** | **Não se aplica** — `sap.cloud` está no root, sem ocorrência aninhada |
| Canal *HTML5 Apps* passaria a listar os apps da assinatura após as 3 dependências + instance destinations | Content Explorer → HTML5 Apps | Continua **(0)** |

Com isso, toda a matriz de configuração ao alcance do assinante e do provider está verificada e conforme — IDs, manifests, CDM, destinations (subaccount e instância), dependências, trust, site, canal e papéis. O defeito remanescente está no elo interno canal→serving do managed approuter (`Invalid VCAP credentials for business service: html5-apps-repo part is missing`; rota `<appHostId>.<service>.<app>` inexistente), fora de alcance de configuração.

## Revisão contra o cenário de referência SAP (2026-08-14, manhã)

Revisão item a item do [partner-reference-application, tutorial 23](https://github.com/SAP-samples/partner-reference-application/blob/main/Tutorials/23-Multi-Tenancy-Develop-Sample-Application.md) — o cenário Poetry Slams é estruturalmente o nosso (CAP multitenant + approuter standalone + UI5 + CDM + Work Zone):

| Item do tutorial | Nosso estado |
|---|---|
| `sap.cloud` (`service` + `public: true`) em todo manifest | ✅ 7/7, medido no repositório |
| `cdm.json` publicado no app-host junto com os apps | ✅ (`data.zip` = cdm.json + 7 zips) |
| DT destination com ServiceInstance/Key do app-runtime, URL `/applications/cdm/<service>` | ✅ `mav-ctx-cdm`; CDM responde 200 com 12 entidades |
| RT destination = launchpad; no consumer, trocar para o **subdomínio do consumer** (tutorial 25) | ✅ `mav-ctx-runtime` → launchpad do consumer |
| Destination de acesso ao srv (`*-srv-api`, "required for workzone") | ✅ **corrigido 2026-08-14**: instance destinations `mav-ctx-srv`/`ui5` no `mav-ctx-app-content` (era gap) |
| CSP `frame-ancestors` + CORS no approuter standalone | ✅ **corrigido 2026-08-14** (era gap) |
| `SUBSCRIPTION_URL` por tenant | ✅ (delimitador hífen; tutorial usa ponto — equivalente) |
| Dependências da assinatura (destination + html5-repo-host) | ✅ (temos também app-runtime, adicional ao tutorial) |
| `redirect-uris` no XSUAA | ✅ |
| Plano `broker` no XSUAA | ➖ opcional ("more flexibility"), não bloqueante |

**Critério de "provider fechado":** no cenário de referência, o provider está pronto quando os artefatos acima estão deployados e o CDM endpoint responde — a validação funcional é sempre no consumer (tutorial 25). Pelo critério do guia, **o provider está completo**. O teste extra "abrir no Work Zone do próprio provider" não faz parte do guia, e o Site Manager do provider recusa o assignment de canal com "Could not save the changes" — beco lateral, não bloqueia o cenário.

**Causa raiz atual do serving, com contrato na mão:** o [README do approuter](https://gist.github.com/qmacro/1704d4b2a429334f3bf4d31185d53d8a) exige, nas credenciais de um *business service*, `sap.cloud.service` + `endpoints` + `html5-apps-repo.app_host_id`. O erro do managed approuter — `Invalid VCAP credentials for business service: html5-apps-repo part is missing` — indica que as credenciais montadas pelo canal chegam **sem o bloco `html5-apps-repo`**. Nenhum dos dois veículos disponíveis transporta esse bloco (dependência de assinatura = só clone XSUAA; destination importada = só OAuth+URL); quem o tem é a service key do app-host. Não há configuração documentada do nosso lado para injetá-lo — o gap está entre o canal e o serving, dentro do Work Zone.



Relatório da execução de diagnóstico e correção da federação Work Zone do MAV Context Engine no ambiente DEV, em 2026-08-13.

## Status

**PARTIALLY RESOLVED** — cinco defeitos corrigidos, incluindo o que impedia o site de abrir. O launchpad do assinante agora carrega com catálogos, grupos, papel e os 6 tiles. Resta o 404 na abertura do app, dentro do approuter gerenciado do Work Zone, com todos os insumos verificados corretos.

## Veredito da revisão documental (2026-08-13, noite)

**O desvio do cenário padrão foi encontrado.** A doc oficial ([HTML5 Business Solutions as Content Providers](https://help.sap.com/docs/cloud-portal-service/sap-cloud-portal-service-on-cloud-foundry/developing-html5-apps-for-cross-subaccount-consumption)) define dois fluxos de consumo, e o nosso é o de **assinatura**: content provider **Local** com *Fetching Type* **Subscribed**, em que *"the system auto-detects the solution and there's no need to configure design-time destinations"*. Todo o aparato que montamos (destinations DT/RT, export/import, Work Zone no provider) pertence ao fluxo *Remote* — o desenho para consumo **sem** assinatura.

Provado no cockpit: o diálogo do Channel Manager tem `Local → Subscribed`, auto-detectou **`mav-context-engine-dev`** como business solution e ofereceu a **entrada da assinatura** como Runtime Destination.

**Segundo defeito estrutural encontrado e corrigido:** o Error Log do Site Manager (Settings → Error Log, CSV) registrou a causa literal do serving quebrado — `Invalid VCAP credentials for business service: html5-apps-repo`. Faltava a dependência **`html5-apps-repo` plano `app-runtime`** na assinatura (só o `app-host` tinha sido declarado). Corrigido: preset `html5-runtime` + binding no sidecar, callback devolvendo **3** dependências, PATCH propagado (`deps=3`), e o clone do app-runtime no tenant do assinante provado por token (`401 → 200`).

**Estado ao encerrar:** canal Local/Subscribed criado (Source e Runtime = `mav-context-engine-dev`), relatório do canal **7/7 apps, 2/2 catálogos, 2/2 grupos, 1/1 papel** validados, papel atribuído. O runtime ainda não refletia o canal (home sem tiles, serving 500) — compatível com os caches do managed approuter e do conteúdo do site, que precedem as correções. **Reteste em ~1 h + novo download do Error Log** é o próximo passo; se a mensagem `Invalid VCAP credentials` persistir no log novo, aí sim é incidente SAP com os Correlation IDs do CSV.

## Atualização anterior (2026-08-13, sessão com navegador)

Todos os pré-requisitos documentados pela SAP foram colocados em pé e verificados:

| Requisito | Estado |
|---|---|
| Provider com Work Zone **standard (Application)** | ✅ subscrito |
| Provider com site, marcado **default** | ✅ `/site` → 200 |
| Provider com trust OIDC no mesmo IAS, **Domain** preenchido | ✅ |
| Provider com content provider `mavctxengine` (DT `mav-ctx-cdm`, RT local) | ✅ relatório **7/7 apps**, 2/2 catálogos, 2/2 grupos, 1/1 papel |
| Consumer com site default e canal `mavctxengine` | ✅ relatório 7/7 |
| Consumer com RT apontando ao Work Zone do provider | ✅ |
| Trusted Domains no BTP do provider e no **tenant IAS** | ✅ (o erro `…/ui/error/clickjacking` desapareceu) |

**Sintoma remanescente, agora reproduzível dentro da própria subaccount do provider:** abrir o app pelo Work Zone **do provider** falha com *"Sorry, the app couldn't be opened"*, sem nenhuma requisição HTTP com erro, e a home do site aparece sem tiles — mesmo com o canal validado 7/7 e o papel `~mavctxengine_mavctxengine.role.viewer` atribuído ao usuário. Pela consumer, o mesmo cenário produz `404` em `…/<appHostId>.mavctxengine.<app>/~<deployId>~/Component.js`.

Isto descarta a federação cross-subaccount como causa: o Work Zone não serve esses apps nem onde eles residem.

## Veredito curto

O site **não estava marcado como default** na subaccount do assinante — por isso `…launchpad…/site` respondia *Site Not Found* e qualquer teste a partir dali media a coisa errada. Corrigido: a home do launchpad carrega e o conteúdo federado está íntegro (relatório do canal: Business Apps **7/7**, Catalogs 2/2, Groups 2/2, Roles 1/1, todos *"Entry successfully validated"*).

O 404 remanescente é do approuter gerenciado ao servir os arquivos do app. Provado nesta sessão que **não é** configuração nossa: os arquivos existem e são servíveis, a credencial da consumer alcança o repositório do provider, a assinatura tem a dependência, e o canal validou tudo. O approuter responde `404 "Not Found"` para `/<appHostId>.<solução>.<app>/~<deployId>~/…` e `500 "Internal Server Error"` para `/<solução>.<app>/…` — ou seja, a rota da segunda forma existe e falha internamente.

## Environment

| Item | Valor |
|---|---|
| Global Account | `963fdab6-6a19-41e3-9c04-00a2ffa8b2f2` |
| Subaccount provider | `bb8e6a70-14b6-41ce-acb9-e3808073b6a0` (`mav-context-engine-dev`) |
| Subaccount consumer | `90ea880a-45db-4c36-a2c9-59634e2e9715` (`customer-consumer-subaccount`) |
| Region | US East (VA) — AWS, `us10` / `us10-001` |
| IAS tenant | `al9oatp8n.accounts.ondemand.com` |
| Work Zone edition | **standard edition** — subscription `SAPLaunchpadSMS` (commercial `SAPLaunchpad`), plano `standard`, `SUBSCRIBED` |
| Work Zone URL | `https://customer-consumer-subaccount.launchpad.cfapps.us10.hana.ondemand.com` |

Confirmação de que é DEV: `btp list accounts/subscription` e `btp list accounts/entitlement` na subaccount acima; nenhum outro tenant IAS ou Work Zone candidato no escopo.

## Initial problem

Tiles do produto aparecem no launchpad do assinante, o intent resolve, e a abertura do app falha com **404** em `manifest.json` e `Component.js`:

```
https://customer-consumer-subaccount.launchpad.cfapps.us10.hana.ondemand.com
  /280457e6-869d-4192-9d1c-3b0fb3b26aeb.mavctxengine.ctxonboarding
  /~68248710-ef83-4532-8c4e-9e3ab1aa2b23~/manifest.json?sap-language=EN
```

O acesso pela superfície standalone (approuter próprio) funciona.

## Authentication architecture found

```
Browser → Work Zone (managed approuter, subscription SAPLaunchpadSMS)
        → BTP/XSUAA do assinante
        → IAS al9oatp8n (trust "business users", origin key sap.custom)
        → user store do IAS
```

Trust da consumer: duas entradas **Active** — `al9oatp8n.accounts.ondemand.com (business users)` e `sap.default`.

## Root cause

Foram encontrados e corrigidos **quatro defeitos independentes**; nenhum deles isolado explicava o sintoma, e cada um mascarava o seguinte.

1. **Assinatura sem a dependência `html5-apps-repo`.** O callback `getDependencies` do `cds-mtxs` monta a lista a partir dos serviços ligados ao sidecar, e a instância `mav-ctx-html5-host` não estava ligada a nenhum app. Sem essa dependência o assinante não recebe entitlement para o repositório de apps do provider.
2. **URL da assinatura ausente.** Sem `SUBSCRIPTION_URL` no sidecar, o `cds-mtxs` grava a string de fallback e o botão *Application* do cockpit não leva a lugar nenhum.
3. **Trust configuration com *Domain* vazio.** O campo estava literalmente `default`, e a plataforma montava `https://default/oauth2/authorize` — quebrando runtime e Site Manager por igual, sem relação com a configuração da aplicação.
4. **Destinations incompletas na subaccount do assinante.** Faltavam a `mavctxengine` (credenciada, raiz do `html5-apps-repo-rt`, portadora do `sap.cloud.service`) e a `ui5`, referenciada pelo `xs-app.json` de cada app.

## Evidence supporting the diagnosis

1. `GET /-/cds/saas-provisioning/dependencies` no sidecar devolvia **uma** entrada (Destination Service); após a correção, devolve **duas** — a segunda é `280457e6-…!b692087|html5-apps-repo-uaa!b424`, o `xsappname` do app-host cujo GUID aparece na URL que dá 404.
2. `btp list accounts/entitlement --subaccount 90ea880a-…` mostra `html5-apps-repo` (`app-host` e `app-runtime`) e `destination` (`lite`) — entitlements concedidos pela dependência.
3. `GET /applications/metadata/` no repositório do provider lista os 7 apps sob o app-host `280457e6-…`, com `public: true`, `contentProvider: true`, `sapCloudService: mavctxengine` e `deployId: 68248710-…` — exatamente os quatro campos que compõem a URL que falha.
4. A credencial armazenada na destination `mavctxengine` da consumer foi exercida de ponta a ponta: `client_credentials` → **200**, `GET /applications/metadata/` → **200** com os 7 apps. A consumer alcança o repositório do provider.
5. Os arquivos são servidos pelo repositório: `GET /ctxonboarding/manifest.json` → **200** (2298 B) e `GET /ctxonboarding/Component.js` → **200** (867 B).
6. O repositório recusa **qualquer** segmento `~token~` em chamada direta — inclusive um inventado (`/ctxonboarding/~qualquercoisa~/manifest.json` → 404). Esse segmento é tratado pelo approuter gerenciado, e não pelo repositório.
7. O zip publicado tem a estrutura correta: `Component.js`, `manifest.json` e `xs-app.json` na raiz.
8. A subaccount do assinante **não tem ambiente CF nem instância de serviço** — por isso a tela *HTML5 Applications* aparece vazia, o que é o comportamento esperado e não um sintoma.

## Changes performed

### Change 1 — dependência `html5-apps-repo` na assinatura

**Before:** `mtx/sidecar/package.json` sem o preset; `mav-ctx-html5-host` sem binding.
**After:** `"html5-host": true` em `cds.requires["[production]"]`; resource `mav-ctx-html5-host` (`existing-service`) ligado ao módulo `mav-ctx-mtx` no `mta.yaml`.
**Rollback:** remover as duas linhas e redeployar o backend.

### Change 2 — `SUBSCRIPTION_URL` no sidecar

**Before:** ausente; assinatura gravava *"Tenant successfully subscribed - no application URL provided"*.
**After:** `SUBSCRIPTION_URL: https://\${tenant_subdomain}-mav-ctx-shell.${default-domain}` nas `properties` do módulo `mav-ctx-mtx`.
**Rollback:** remover a propriedade e redeployar.

### Change 3 — atualização da assinatura do assinante

**Before:** assinatura com 1 dependência e `url` de fallback.
**After:** `PATCH {saas_registry_url}/saas-manager/v1/application/tenants/90ea880a-…/subscriptions` com body `{}` → **202**; assinatura com 2 dependências e `url` correta.
**Rollback:** não aplicável — operação idempotente e não destrutiva.

### Change 4 — destination `ui5` na subaccount do assinante

**Before:** ausente; o `xs-app.json` de cada app a referencia por nome nas rotas `/resources/` e `/test-resources/`.
**After:** criada — `HTTP`, `https://ui5.sap.com`, `Internet`, `NoAuthentication`, `HTML5.DynamicDestination=true`.
**Rollback:** `DELETE {uri}/destination-configuration/v1/subaccountDestinations/ui5`.

### Change 5 — site marcado como default

**Before:** o único site (`ctx-launchpad`) não era o default; `…/site#Shell-home` respondia com a página *Site Not Found* do `portal-service`.
**After:** *Site Directory* → menu do site → **Set as Default** → OK. A home passou a carregar com os catálogos **Configuration** e **Operations**, os grupos e os 6 tiles.
**Rollback:** o mesmo menu oferece a ação inversa.

### Change 6 — `Launchpad_Admin` no usuário de teste

**Before:** `admin@test.com` tinha `~mavctxengine_mavctxengine.role.viewer`, `CTX Admin` e as de subaccount, mas não a de administração do Work Zone — o Site Manager respondia *Access Denied*.
**After:** `btp assign security/role-collection Launchpad_Admin --to-user admin@test.com --of-idp sap.custom`.
**Rollback:** `btp unassign security/role-collection Launchpad_Admin --to-user admin@test.com --of-idp sap.custom`.

### Change 7 — instância `mav-ctx-html5-host` compartilhada

**Before:** `shared: false`.
**After:** `btp share services/instance 280457e6-… --subaccount <provider>` (não alterou o sintoma; mantida por ser inócua e coerente com consumo cross-subaccount).
**Rollback:** `btp unshare services/instance 280457e6-… --subaccount <provider>`.

### Alterações feitas pelo operador na mesma janela

- *Domain* da trust configuration preenchido com `al9oatp8n.accounts.ondemand.com` e *Default for Noninteractive Logon* ativado.
- Instância do Work Zone recriada.
- Destinations `mavctxengine`, `mav-ctx-runtime` e `mav-ctx-srv` ajustadas.

## Tests performed

| Teste | Resultado |
|---|---|
| Login IAS no Work Zone | **PASS** |
| Login na superfície standalone | **PASS** |
| Assinatura — dependências | **PASS** (2 entradas) |
| Destination `mavctxengine` → repositório do provider | **PASS** (7 apps) |
| Repositório serve `manifest.json` e `Component.js` | **PASS** |
| Home do site do Work Zone | **PASS** — catálogos, grupos e 6 tiles |
| Relatório do canal `mavctxengine` | **PASS** — 7/7, 2/2, 2/2, 1/1 validados |
| Abertura de app pelo tile do Work Zone | **FAIL** — 404 |
| Teste negativo de autorização | **NOT EXECUTED** |

Todos os testes de runtime foram executados em navegador headless (Playwright) com sessão real do usuário de teste, autenticada no IAS.

## Remaining issues

O approuter gerenciado do Work Zone não serve os arquivos do app:

| Forma da URL | Resposta |
|---|---|
| `/<appHostId>.<solução>.<app>/~<deployId>~/manifest.json` | `404` — corpo `"Not Found"` (é a que o FLP monta) |
| `/<solução>.<app>/manifest.json` | `500` — corpo `"Internal Server Error"` |
| `/<app>/manifest.json` | `404` |

A distinção importa: a rota `<solução>.<app>` **existe** e falha internamente, enquanto a que o FLP usa não casa rota alguma. Correlation IDs capturados para o incidente: `9195a2e2-ebc9-45e8-6808-c3881f2902dd`, `bb2e00c7-a3c2-43af-7de7-286a257d97b5` (500) e `7deb654b-090f-4844-706c-7504e04865fb` (404).

Configurações testadas sem efeito sobre o sintoma: limpeza dos campos herdados do provider na `mavctxengine`; `HTML5.DynamicDestination` presente e ausente; `CEP.HTML5ContentProvider` na destination de conteúdo; compartilhamento da instância do app-host; criação da `ui5`.

Este é o ponto de escalar para o suporte SAP, com as evidências 1 a 8 e os correlation IDs.

## Security observations

- As credenciais fornecidas no runbook de entrada (admin temporário e usuário de teste) e as service keys do `html5-apps-repo` trafegaram por canal de chat — **rotacionar todas** ao final.
- Ficou criada na subaccount do assinante uma instância `destination` (`diag-dest`) com binding (`diag-dest-key`), usada para ler e escrever destinations sem cockpit. **Apagar quando não for mais necessária.**
- Nenhuma trust, aplicação IAS, usuário, role collection ou destination existente foi excluída. Nenhum mecanismo administrativo foi removido.

## Recommended follow-up

1. Republicar o site e retestar.
2. Persistindo, abrir incidente SAP com componente do Work Zone standard edition, anexando as evidências.
3. Rotacionar as credenciais expostas.
4. Apagar `diag-dest` e `diag-dest-key`.
