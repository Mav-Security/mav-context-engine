# PLAN — Acesso ao produto pelo Work Zone: servir o componente que o FLP resolve pela forma federada

**TL;DR:** O Work Zone já **descobre** os apps do produto — os tiles aparecem, o intent resolve e o `ui5AppInfo.json` da rota federada carrega, entregando ao runtime o nome do componente, a versão e as libs. O que falha é o passo seguinte: o `ui5AppInfo` declara a URL do componente com o **GUID do app-host na frente** (`/<appHostId>.<solução>.<app>/~<token>~/`), e nenhum approuter da conta roteia essa forma — `manifest.json`, `Component-preload.js` e `Component.js` dão 404 e o `Component.create()` falha. A rota **canônica** `/<solução>.<app>/…` já serve tudo com 200. Esta frente fecha essa distância: ao final, abrir um tile no Work Zone carrega o app. **O Work Zone é conveniência** — o caminho padrão do produto continua sendo o approuter customizado (ADR-0013), que funciona ponta a ponta.
**Status:** Executado *(aprovado em 2026-08-23; executado e validado em runtime em 2026-08-28)*

> ✅ **EXECUTADO E VALIDADO EM RUNTIME (2026-08-28).** O tile abre e o app renderiza no site do assinante — elos 1–5 da cadeia §5.2 atravessados, observados pelo operador. **A causa não era a que este PLAN supôs.** Nenhuma das opções A1–A4 da §3.2 foi a solução: A1 morreu por construção (o iframe do FLP é `<RT>/cp.portal/html5-ui5appruntime.html`, que só o launchpad gerenciado serve — a RT nunca poderia apontar para o approuter customizado), A2 por leitura, A3 estava fora do nosso controle. A causa era um **portão no approuter gerenciado** (`html5-repo-utils.js:364-372`): a metadata do app precisa trazer `configuration.HTML5Runtime_enabled: true`, e a correção foi **uma linha** no `config` do `mav-ctx-app-content` (`mta.yaml` do shell). O que a execução ensinou: (1) o "200 da canônica" da §1.1 era a página de login — a premissa "já serve com 200" nunca foi provada (§0.2); (2) o 404 era **por app**, não por rota nem por host — o app técnico `fdcCache_*` resolvia na mesma forma, e o launchpad do assinante dava o mesmo 404; (3) a flag na instância do destination, onde a SAP a documenta, é **inerte** em setup cross-MTA — testada, medida por 9 min, revertida; (4) a estratégia "falsificar antes de construir" (§3.1) foi o que valeu: as ETAPAs 3/5/6/7 foram descartadas por leitura e medição, sem gastar um deploy em caminho morto. **Resíduo, distinto:** com o app renderizado, as chamadas de dados são raiz-absolutas e batem na raiz do launchpad (404) — contrato de URL das duas superfícies, `DT-CTX-WZ-URLS-ABSOLUTAS-01` → `PLAN_CTX_WORKZONE_URLS_RELATIVAS`. 29 findings e 2 DTs no PROMPT.
**Dependências:** [ADR-0013](../../architecture/adr/ADR-0013-ui-hibrida-work-zone.md) (duas superfícies, um artefato; standalone é fallback de primeira classe) · [ADR-0002](../../architecture/adr/ADR-0002-apps-ui5-em-shell-separado.md) (o shell é repo separado) · `DT-CTX-WZ-SERVING-01` (esta frente é o que a fecha) · dossiê do incidente em [`operations/incidents/2026-08-14-workzone-federation.md`](../../operations/incidents/2026-08-14-workzone-federation.md)
**Escopo:** Approuter (`xs-app.json`) | Configuração de canal/destination do Work Zone | CDM | Docs. **Sem backend CAP, sem schema, sem app UI5 novo.** Todo o código-fonte tocado vive no repositório **`mav-context-engine-shell`**.
**Arquivos afetados:**
- `approuter/xs-app.json` (repo do shell) — rota que atenda a forma federada, antes do catch-all
- `mta.yaml` (repo do shell) — destination(s) de subaccount, se a decisão da §3 exigir
- `workzone/cdm.json` (repo do shell) — só se a decisão for mudar como o tile resolve o app
- `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` §8.3 — receita e conferência
- `docs/debt/*` + `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` — fecho da `DT-CTX-WZ-SERVING-01`

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **O approuter customizado é o caminho PADRÃO do produto; o Work Zone é conveniência** (decisão do operador, 2026-08-23) | Nenhuma solução aqui pode degradar o standalone. Se a frente falhar inteira, o produto continua acessível — o que autoriza time-box e a opção de contingência da §3 |
| P2 | **A entrega para de mexer quando o app abrir pelo tile.** Não é escopo unificar sessão, tema ou navegação cross-app entre as duas superfícies | Evita que a frente vire "paridade Work Zone × standalone", que é outra ordem de grandeza |
| P3 | **Nada de `unsubscribe`/`subscribe` da assinatura do Work Zone** (restrição do operador, 2026-08-23): o reset apaga a role collection e obriga a reconfigurar todos os usuários | Toda hipótese tem de ser testável sem recriar a assinatura. Hipótese que exija reset é registrada e **não** executada |
| P4 | **O `sap.cloud.service` é `mavctxengine` em todos os manifests e no `solution-id` do `mta.yaml`** — divergir faz o app sumir do CDM sem erro visível | O identificador não é variável de experimento. Renomear já foi testado como hipótese em 2026-08-14 e descartado com grupo de controle |
| P5 | **As duas propriedades da business service são obrigatórias** e falham de formas distintas: sem `sap.cloud.service` → 404 (a rota nem registra); sem `html5-apps-repo.app_host_id` → 500 `html5-apps-repo part is missing` | Qualquer destination criada nesta frente carrega as duas. A distinção 404×500 é o discriminador de diagnóstico |
| P6 | **Configuração que sustenta o serving vive no `mta.yaml`, não no cockpit** — o sumiço silencioso de uma destination foi a causa-raiz de metade do incidente | Solução que dependa de passo manual no cockpit só é aceitável quando a ferramenta recusa a alternativa, e nesse caso a receita vai para o runbook |

### 0.1 Correção de premissa herdada

O dossiê do incidente e a `DT-CTX-WZ-SERVING-01` afirmavam **"configuração nossa completa e conforme os guias"**, com as hipóteses restantes todas do lado da SAP (defeito da plataforma, instabilidade, restrição de global account tipo BUILD). **Não se verificava.** Medido em 2026-08-23:

- `cf html5-list -d` → **tabela vazia**: nenhuma destination de subaccount expunha os apps
- leitura direta das 4 destinations da subaccount → **nenhuma** com `sap.cloud.service` + `html5-apps-repo.app_host_id`

Faltava a **destination de runtime da business solution** — a segunda das duas que a integração exige. Criada, os 7 apps passaram a ser listados e a rota canônica passou a servir 200. O `500 Invalid VCAP credentials for business service: html5-apps-repo part is missing`, que o dossiê registrou como sintoma inexplicado, era a mensagem **literal** do approuter dizendo que faltava aquela propriedade.

A correção já foi aplicada e está no `mta.yaml` do shell — **não é escopo deste PLAN**, é o ponto de partida dele.

### 0.2 Correção de premissa DESTE PLAN (medida em 2026-08-24, ETAPA 1 do PROMPT — finding F5)

Este PLAN afirma no TL;DR, na tabela da §1.1, na §1.2 e no objetivo da §1.3 que **"a rota canônica `/mavctxengine.<app>/…` já serve tudo com 200"**. **Isso nunca foi provado.** Medido com corpo e cabeçalho, não só status:

- `/mavctxengine.ctxonboarding/manifest.json` → `HTTP 200`, **`content-type: text/html`, 838 bytes**, corpo contendo `fragmentAfterLogin` — é a **página de login**, não o manifest
- `/<appHostId>.mavctxengine.ctxonboarding/manifest.json` → `HTTP 404`, `content-type` vazio, corpo `Not Found`

É o modo de falha do [pitfalls §7.0](../../standards/pitfalls.md): atribuir um status ao mecanismo sob teste quando ele vem de outro caminho — desta vez contra a conclusão do próprio autor do PLAN. Neste ambiente **nenhuma** rota entrega conteúdo sem sessão: toda rota que resolve termina em gate `xsuaa`.

**O que sobrevive:** o par 200×404 continua sendo um discriminador válido de **resolução de rota** (200-com-login = o approuter resolveu o app e aplicou a autenticação dele; 404 seco = não resolveu). Todo o desenho da frente se apoia nesse discriminador, e ele se sustenta.

**O que cai:** a afirmação de que o conteúdo já é entregue pela forma canônica, e com ela a suposição implícita de que "fazer o FLP pedir a canônica" basta. Prova de entrega de conteúdo passa a exigir **navegador autenticado** — o que torna a observação do operador insubstituível (Diretiva 8 do PROMPT), e não uma conveniência. Onde este PLAN diz "já serve com 200", leia-se **"a rota resolve; a entrega de conteúdo sob sessão não foi medida"**.

---

## 1. Contexto

### 1.1 Estado atual

**O conteúdo está publicado e íntegro.** O app-host `mav-ctx-html5-host` (GUID `280457e6-869d-4192-9d1c-3b0fb3b26aeb`) tem os **7 apps**, todos `public`; `cf html5-list <guid>` os lista e o `Component-preload.js` do `ctxonboarding` tem 112,54 KB. O `sap.cloud.service` é `mavctxengine` em todos os manifests (`apps/*/webapp/manifest.json`, campo `sap.cloud`) e no `solution-id` do `mta.yaml` do shell.

**As destinations de business service existem e estão corretas** (`mta.yaml` do shell, módulo `mav-ctx-destination-content`): `mav-ctx-cdm` (design-time, credenciais do app-runtime, URL `.../applications/cdm/mavctxengine`) e `mavctxengine` (runtime, `sap.cloud.service` + `html5-apps-repo.app_host_id`). Com elas, `cf html5-list -d` lista os 7 apps.

**A rota canônica serve.** Medido por `curl` sem sessão contra o managed approuter (`mav-context-engine-dev.launchpad.cfapps.us10.hana.ondemand.com`), nos 7 apps:

| Forma da URL | Resposta |
|---|---|
| `/mavctxengine.<app>/manifest.json` | **200** |
| `/mavctxengine.<app>/~<token>~/Component-preload.js` | **200** |
| `/<appHostId>.mavctxengine.<app>/…` | 404 |
| `/<appHostId>.<app>/…` | 404 |
| `/<app>/…` | 404 |

**O canal está em modo content provider.** Channel Manager: provider **Local**, Design-Time Destination `mav-ctx-cdm`, Runtime Destination `mav-ctx-runtime-local` (URL do próprio launchpad, `NoAuthentication`, `CEP.HTML5ContentProvider=true`, `HTML5.DynamicDestination=true`, `HTML5.ForwardAuthToken=true`), com *Automatically add all content items to subaccount*.

**O CDM gerado tem 12 entidades** (2 catalog, 2 group, 1 role, 7 `businessapp`), sem `appId` órfão. O `targetAppConfig` do `businessapp` traz apenas `sap.app`, `sap.ui` e `sap.integration` — **não há `sap.ui5` nem `applicationDependencies`**, então o FLP **deriva** a URL do componente pela convenção do repositório em vez de recebê-la pronta.

**O approuter customizado** (`approuter/xs-app.json`, repo do shell) tem rotas explícitas por app (`^/ctxonboarding/(.*)$ → html5-apps-repo-rt [xsuaa]`, e a variante com hífen) e termina em catch-all `^/(.*)$ → static [xsuaa]` — que **absorve qualquer caminho não previsto**. Medido: um caminho inexistente e um caminho válido devolvem a mesma página de 692 bytes.

### 1.2 Problema

**A descoberta federada funciona; o serving do componente não.** Medido no console do navegador em 2026-08-23, abrindo o tile do `ctxonboarding`:

1. O FLP carrega `/cp.portal/html5-ui5appruntime.html` com `fdcInfo=/<appHostId>.mavctxengine.fdcCache_<appHostId>/~190826033053+0000~/apps/ctxonboarding/ui5AppInfo.json` — **e esse carrega**: o runtime obtém nome do componente, versão `1.0.0` e a lista de libs (`sap.f`, `sap.m`, `sap.ui.layout`, `sap.ui.fl`).
2. Em seguida pede o componente da URL que o `ui5AppInfo` declara — `/<appHostId>.mavctxengine.ctxonboarding/~a2c516e5-3369-4438-8e25-1fe18e747d72~/`, com um token **diferente** do usado no `fdcInfo` — e recebe **404** em `manifest.json`, `Component-preload.js` e `Component.js`, terminando em `Component.create() failed`.

O navegador ainda soma um sintoma secundário que confunde o diagnóstico: `Refused to execute script … because its MIME type ('') is not executable`. É consequência do 404 (corpo vazio, sem `content-type`), não causa.

**Por que agora:** a metade do problema que era configuração nossa foi encontrada e corrigida em 2026-08-23; o que sobrou ficou nítido e pequeno o bastante para ser atacado com escopo fechado. Antes disso, o sintoma era indistinguível de defeito de plataforma.

### 1.3 Objetivo (verificável)

- Abrir o tile de `ctxonboarding` no site do Work Zone **carrega o app** — sem 404 no console e sem `Component.create() failed`.
- A URL que o FLP usa para o componente responde **200**, conferível por `curl` sem sessão (`302`/`200` = rota viva; `404` = não).
- Os **7 apps** abrem pelos respectivos tiles, não só o `ctxonboarding`.
- O **approuter customizado continua funcionando** para os 7 apps (retrocompatibilidade — é o caminho padrão, P1).
- A configuração que sustenta o serving está no `mta.yaml` do shell, e um deploy limpo a reproduz (P6).

---

## 2. Modelo de dados

**Sem schema change.** A frente não toca `db/schema.cds` nem entidade alguma do CAP: o que muda é roteamento de approuter, configuração de destination/canal e, se a §3 escolher esse caminho, o `cdm.json`. Não há tabela, coluna, migração ou `resources.tgz` envolvidos.

**Grep validador dos recursos citados** (todos no repositório `mav-context-engine-shell`):

| Recurso | Estado | Localização verificável |
|---|---|---|
| `approuter/xs-app.json` — rotas por app + catch-all | **Existente** | `grep -c '"source"' approuter/xs-app.json` → 33 |
| destination `mavctxengine` (business service) | **Existente** | `mta.yaml`, módulo `mav-ctx-destination-content`; `cf html5-list -d` → 7 apps |
| destination `mav-ctx-runtime-local` | **Existente, manual** | subaccount; não declarável no `mta.yaml` (o deployer exige `ServiceInstanceName`) |
| `workzone/cdm.json` — 5 entidades de design-time | **Existente** | `node -e "console.log(require('./workzone/cdm.json').length)"` → 5 |
| Rota da forma federada no approuter customizado | **NOVA (criada neste PLAN)** | `approuter/xs-app.json` |

---

## 3. Arquitetura — decisões

### 3.1 A decisão central: **falsificar antes de construir**

O que decide esta frente não é qual solução é mais elegante, e sim **uma pergunta que ninguém respondeu ainda**: quando a Runtime Destination aponta para um host que **não é** o launchpad, qual URL o FLP passa a derivar? Toda opção de "consertar o serving" depende dessa resposta, e ela é **observável sem deploy nenhum**.

Por isso a decisão central é de **ordem**, não de solução: a frente executa os passos na ordem de **quanto custa descobrir que não dá**, e não na ordem de quanto cada um promete. Com o Work Zone sendo conveniência (P1), descobrir cedo que um caminho está morto vale mais que avançar num promissor.

| Critério | **A — falsificação primeiro (escolhida)** | B — implementar a mais promissora e medir depois |
|---|---|---|
| Custo de descobrir que o caminho está morto | minutos, sem deploy, reversível | 1 deploy do shell + onda de destinations por tenant, e só então o veredito |
| Risco para o caminho padrão (P1) | nenhum até a etapa 5 | a env nova altera o roteamento do approuter que **já funciona** |
| Cabe no time-box de uma conveniência | sim | não — o custo aparece antes do sinal |

**Opção B rejeitada:** implementar antes de saber se o Work Zone sequer usará a URL nova é pagar o custo alto para obter o sinal barato. **Opção A escolhida:** cada etapa ou encerra a investigação ou barateia a seguinte, e o ponto de parada é explícito.

### 3.2 As quatro alternativas de solução, e o que a investigação mediu de cada uma

| Opção | Mecanismo | Veredito |
|---|---|---|
| **A1 — `OWN_SAP_CLOUD_SERVICE` no approuter customizado** | Não é rota: é variável de ambiente. O `@sap/approuter` já roda em *dynamic routing* (o shell requer `mav-ctx-html5-runtime`), e `getApplicationKey` é quem decide se a forma de 3 segmentos é reconhecida | **Metade PROVADA, metade não.** Executando `getApplicationKey` do `@sap/approuter` 20.10.0 com a URL exata do console: **sem** a env → `appPrefix="280457e6-…"` (o GUID é lido como business service), não resolve; **com** `OWN_SAP_CLOUD_SERVICE=["mavctxengine"]` → `appPrefix="mavctxengine"`, `appNameWithoutPrefix="ctxonboarding"`, **resolve**. O que **não** está provado é o Work Zone passar a apontar para esse host |
| **A2 — destination extra que faça o managed approuter rotear o prefixo de app-host** | Uma destination cujo `sap.cloud.service` produzisse o prefixo de 3 segmentos | **DESCARTADA.** O README do `@sap/approuter` documenta **apenas** `/<bsPrefix>.<appName>/<resourcePath>`; a forma com GUID de app-host não aparece em nenhuma linha dele nem em página SAP alguma. Não há alavanca — descartar custou zero e evitou uma rodada de tentativa e erro |
| **A3 — fazer o FLP montar a forma canônica mexendo no CDM** | Influenciar a URL derivada por manifest ou por entidade autoral no `cdm.json` | **IMPROVÁVEL.** Não se achou alavanca no CDM para a URL do componente; a variante de escrever os 7 `businessapp` à mão troca conteúdo gerado por conteúdo mantido manualmente — caro e frágil. Fica registrada como não-escolhida |
| **A4 — contingência: tile que abre o app no approuter customizado** | Visualização de URL externa no CDM, fora do iframe do FLP | **INCERTA, mas a mais barata** — ~30 linhas num arquivo. Custa experiência (sai do iframe, perde navegação cross-app e parâmetros de intent) e é o destino honesto se A1 morrer na etapa 3 |

### 3.3 A ordem da investigação

```
 etapa 1  probe read-only do html5-apps-repo          minutos, zero mutação
            └─ o app volta com `configuration`? há flag de runtime?
               há erro de sap.cloud.service duplicado?
 etapa 2  trocar o canal para o provider embutido     cockpit, reversível
            └─ os 7 apps estão na MESMA subaccount do site, que é o escopo
               documentado do provider "HTML5 Apps (local repository)"
 etapa 3  ⟵ A ETAPA QUE DECIDE ───────────────────    cockpit + devtools, sem deploy
            apontar a Runtime Destination ao host do shell e LER no console
            a URL que o `ui5AppInfo.json` devolve
            ├─ continua relativa ao launchpad  →  A1 está MORTA, pular para a 7
            └─ passa a ser absoluta no shell   →  A1 vive, seguir para a 5
 etapa 5  `OWN_SAP_CLOUD_SERVICE` no mta.yaml         1 deploy do shell
 etapa 7  PONTO DE PARADA — adotar A4 e fechar a frente
```

A etapa 3 é o achado da investigação: a própria opção A1 declarou essa pergunta "irredutível por leitura" e **não percebeu que ela é respondível por observação**, sem deploy e sem mutação de código.

### 3.4 Tabela de corrida — o caminho novo alcança o caminho padrão

Obrigatória aqui: a etapa 5 mexe no roteamento do approuter que **já serve o caminho padrão** do produto.

| Caminho | Quando | O que decide a rota hoje | Efeito da etapa 5 |
|---|---|---|---|
| `/ctxonboarding/…` (standalone) | toda navegação no shell | *dynamic routing* já ativo: a chave resolve e o `xs-app.json` **do app** vence — as rotas homônimas do `xs-app.json` central são **código morto** | inalterado: a env não muda a forma de 1 segmento |
| `/odata/v4/main/…` (backend) | toda chamada de dados | rota explícita do `xs-app.json` central | **RISCO**: com a env ligada, `odata` também é lido como chave de app e vai ao repositório antes de cair no central. Mitigado por `DIRECT_ROUTING_URI_PATTERNS` (R2) |
| `/<guid>.mavctxengine.<app>/…` (Work Zone) | só pelo FLP | não resolve | passa a resolver — é o objetivo da frente |

**Quem chega primeiro:** o caminho padrão é o de 1 segmento e não muda. O risco real não é corrida: é o `/odata` **virar chave de app**. Por isso ele é pré-requisito da etapa 5, não consequência a descobrir depois.

---

## 4. Implementação

### 4.1 `mta.yaml` do shell — bloco `properties` do módulo `mav-ctx-shell` (só na etapa 5)

```yaml
# ANTES (properties do mav-ctx-shell)
      TENANT_HOST_PATTERN: "^(.*)-${approuter-host}\\.${default-domain}$"
      SESSION_TIMEOUT: 30
# DEPOIS — acrescentar as três
      # Faz o approuter reconhecer a forma de 3 segmentos
      # `/<appHostId>.<sap.cloud.service>.<app>/` que o FLP do Work Zone monta.
      # MEDIDO com @sap/approuter 20.10.0: sem esta env o 1º segmento é lido como
      # nome de business service (o GUID), a chave não resolve, o request cai no
      # xs-app.json central e o catch-all `^/(.*)$ → static` o transforma num 404
      # mudo. Com ela a chave vira `mavctxengine`/`ctxonboarding`, e o roteador do
      # request passa a ser o xs-app.json DO APP, buscado no repositório.
      OWN_SAP_CLOUD_SERVICE: '["${solution-id}"]'
      # `odata`, `user-api` e as libs NÃO são apps: sem esta lista o dynamic
      # routing tenta resolvê-los como chave de app e paga um round-trip ao
      # repositório em toda chamada de backend. Entra JUNTO com a env acima.
      DIRECT_ROUTING_URI_PATTERNS: '["^odata$","^user-api$","^resources$","^test-resources$"]'
      # O app passa a rodar em iframe de OUTRO host: sem SameSite=None o Chrome
      # não envia o cookie de sessão e o login entra em laço dentro do iframe.
      COOKIES: '{"SameSite":"None"}'
```

### 4.2 `approuter/xs-app.json` — nenhuma linha muda na etapa 5

Registrado de propósito, porque a tentação é escrever uma rota para a forma federada e **isso não funciona**: quando a chave de app resolve, o `xs-app.json` central **não é consultado** — o roteador do request inteiro passa a ser o `xs-app.json` do app, que já existe no repositório com `^(.*)$ → html5-apps-repo-rt` e `authenticationType: xsuaa`.

**Limpeza separada e opcional:** as rotas **sem hífen** do `xs-app.json` central (`^/ctxonboarding/(.*)$` e irmãs) são **código morto** — a chave resolve antes e o `xs-app.json` do app vence. As **com** hífen valem, porque `-` reprova no regex de chave de app (`^[a-zA-Z0-9_ ]+$`) e a chave vira nula. Remover as mortas é higiene, não requisito; se entrar, entra com o caso de retrocompatibilidade da §5.

### 4.3 `workzone/cdm.json` — só na contingência A4

Variante mínima: **um** tile que abre `/ctx-launchpad/` no approuter customizado, com modo de navegação explícito para nova aba. **Nunca** com host de tenant literal no CDM publicado — a URL é por assinante, e literal ali quebraria todos os outros.

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Ação | Esperado |
|---|---|---|---|---|
| TC-WZS-1 | **Probe read-only do repositório** | token `client_credentials` da `mav-ctx-html5-runtime-key` | `GET <html5-apps-repo-rt>/applications/metadata/?sapCloudService=mavctxengine&applicationName=ctxonboarding&returnTechnicalApp=true` | responde 200; registrar se há bloco `configuration`, flag de runtime e o app técnico `fdcCache` |
| TC-WZS-2 | **Erros do canal** | mesmo token | `GET /applications?...` pelo approuter gerenciado | ler o array `errors` — `sap.cloud.service` duplicado apareceria aqui |
| TC-WZS-3 | **A medição que decide** | Runtime Destination apontada ao host do shell do tenant | abrir o tile, hard-refresh, ler o console | a URL do `ui5AppInfo` é **absoluta no host do shell** (A1 vive) ou **relativa ao launchpad** (A1 morta) |
| TC-WZS-4 | **Serving pelo shell** (só se TC-WZS-3 for favorável) | shell deployado com as três envs | `curl <shell-do-tenant>/<guid>.mavctxengine.ctxonboarding/manifest.json` | **200** — o parse da chave foi provado, o serving **não** |
| TC-WZS-5 | **Retrocompat do caminho PADRÃO** | shell deployado com as envs | abrir os 7 apps no standalone e exercitar uma chamada de dados | os 7 abrem; `/odata/v4/main/...` responde 200, **sem 503** |
| TC-WZS-6 | **Retrocompat do Work Zone canônico** | idem | `curl <launchpad>/mavctxengine.<app>/manifest.json` nos 7 | continua **200** — a frente não pode quebrar o que já serve |
| TC-WZS-7 | **Contingência** (só se A4 for adotada) | tile de URL externa publicado | clicar no tile | abre o app no approuter customizado, autenticado |

### 5.2 Cadeia de observação — abrir o app pelo tile

O efeito visível é a tela abrindo, e **nenhum elo é SQL**: esta frente não persiste nada. O elo de verdade é o console do navegador, porque o sintoma vive dentro do iframe (cookie, CSP, CORS) — um `curl` 200 **não prova** que o app abre.

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | tile aparece no site | catálogo e grupo do FLP renderizam o tile do `ctxonboarding` | canal e CDM — `cf html5-list -d` lista os 7? |
| 2 | intent resolve | a navegação sai do launchpad e abre `html5-ui5appruntime.html` | `crossNavigation.inbounds` do `businessapp` |
| 3 | descoberta federada | `ui5AppInfo.json` responde **200** e traz nome, versão e libs | já funciona hoje — se quebrar, é regressão desta frente |
| 4 | **URL do componente** | a URL que o `ui5AppInfo` declara responde **200** | é o elo que falha hoje; a etapa 3 decide de qual host ela sai |
| 5 | componente carrega | `Component-preload.js` e `Component.js` em **200**, sem `Component.create() failed` | o MIME vazio é consequência do 404, nunca a causa |
| 6 | app renderiza e fala com o backend | a tela do wizard abre e uma chamada a `/odata/v4/main/` responde 200 **dentro do iframe** | cookie `SameSite` e CSP `frame-ancestors` |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | **O Work Zone pode não usar a URL nova** — é a incerteza que sustenta a frente inteira | A1 morre e o investimento da etapa 5 é perdido | A etapa 3 falsifica isso **antes** de qualquer deploy, por observação. É a razão de ser da ordem da §3.1 |
| R2 | **`OWN_SAP_CLOUD_SERVICE` degrada o caminho PADRÃO**: com dynamic routing, `/odata/...` também é lido como chave de app e pode responder 503 | Quebra o produto inteiro, não só o Work Zone — viola P1 | `DIRECT_ROUTING_URI_PATTERNS` entra **junto** com a env, nunca depois; TC-WZS-5 é bloqueante e roda antes de encerrar a etapa 5 |
| R3 | **Destination por assinante**: o shell só tem a rota curinga `*-mav-ctx-shell`, então não existe host único — a Runtime Destination seria **uma por subaccount** | Trabalho manual por cliente, ou código novo no callback de subscription: ordens de grandeza acima das três linhas de env | Medir na etapa 3 antes de assumir o custo. Se A1 viver, esse custo entra na decisão de seguir ou adotar A4 — e pode, sozinho, justificar a contingência |
| R4 | **Trocar o content provider (etapa 2) pode derrubar as 5 entidades autorais** (2 catalog, 2 group, 1 role), que hoje entram pelo provider manual | Tiles e grupos somem do site | Registrar a configuração do canal **antes**; a etapa é reversível e não toca a destination `${solution-id}`, que sustenta o caminho padrão |
| R5 | **Medir cedo demais e concluir invertido**: mudança de destination leva **minutos** para valer no caminho de resolução de conteúdo, enquanto a invalidação de rota é quase imediata | Conclusão errada — foi exatamente o que aconteceu em 2026-08-23 com o `app_host_id` | Toda medição pós-mudança é repetida depois de alguns minutos antes de virar veredito; nenhuma etapa conclui de uma leitura só |
| R6 | **A frente vira poço sem fundo** por ser tecnicamente interessante | Custo desproporcional a uma conveniência | A etapa 7 é ponto de parada **explícito**, e A4 é destino honesto, não fracasso |

---

## 7. Checklist

- [ ] TC-WZS-1 e TC-WZS-2 executados e o resultado **registrado no PROMPT**, mesmo negativo
- [ ] TC-WZS-3 executado **com leitura do console**, e o veredito (A1 viva ou morta) escrito antes de qualquer deploy
- [ ] Se a etapa 5 rodar: `grep -n "OWN_SAP_CLOUD_SERVICE" mta.yaml` **e** `grep -n "DIRECT_ROUTING_URI_PATTERNS" mta.yaml` → ambos presentes (a env sozinha é o R2)
- [ ] `cf html5-list -d` → 7 apps, antes e depois de cada etapa que toca destination
- [ ] `curl <launchpad>/mavctxengine.ctxonboarding/manifest.json` → **200** ao final (TC-WZS-6)
- [ ] Os 7 apps abrem no approuter customizado e `/odata/v4/main/` responde 200 (TC-WZS-5)
- [ ] Estado final das destinations reproduzível por deploy limpo do `mta.yaml` (P6); o que ficar manual está no runbook §8.3
- [ ] `DT-CTX-WZ-SERVING-01` fechada **ou** reescrita e reduzida ao resíduo real, com a decisão registrada

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 1 | Probe read-only do repositório e dos erros do canal (TC-WZS-1/2) | scratchpad |
| 2 | Trocar o content provider para o embutido e medir (§3.3) | cockpit — antes/depois registrados no PROMPT |
| 3 | **Medição decisiva**: Runtime Destination no host do shell, ler o console (TC-WZS-3) | cockpit + devtools |
| 4 | **Ponto de decisão** — seguir para a 5 ou pular para a 7, com a razão escrita | — |
| 5 | `OWN_SAP_CLOUD_SERVICE` + `DIRECT_ROUTING_URI_PATTERNS` + `COOKIES` (§4.1) | `mta.yaml` do shell |
| 6 | Retrocompat do caminho padrão e do Work Zone canônico (TC-WZS-5/6) | — |
| 7 | Se A4: tile de URL externa, variante mínima (§4.3) | `workzone/cdm.json` |
| 8 | Runbook §8.3, fecho ou reescrita da `DT-CTX-WZ-SERVING-01` e atualização do dossiê | `docs/operations/`, `docs/debt/`, `docs/work/done/` |

**Sem seção 9 (frontend):** a frente não cria nem altera app UI5 — os 7 existentes são servidos como estão. O que muda é roteamento, configuração de canal e, na contingência, uma visualização no CDM.
