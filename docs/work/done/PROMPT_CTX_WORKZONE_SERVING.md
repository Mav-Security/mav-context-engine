# PROMPT — Acesso pelo Work Zone: falsificar barato, decidir com veredito escrito, servir o componente

**Ref:** [PLAN_CTX_WORKZONE_SERVING.md](PLAN_CTX_WORKZONE_SERVING.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); investigação de mecanismo: `@sap/approuter` 20.10.0, `approuter/node_modules/@sap/approuter/lib/utils/dynamic-routing-utils.js:342-355` (repo do shell); estado corrente do serving: [runbook §8.3](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md); histórico: [dossiê do incidente](../../operations/incidents/2026-08-14-workzone-federation.md).
**Pré-requisito:** as duas destinations de business service no `mta.yaml` do shell (entregues em 2026-08-23, fora de par — verificar na ETAPA 0 que continuam de pé). Nenhum PROMPT anterior é base.
**Resultado:** abrir o tile de qualquer um dos 7 apps no site do Work Zone **carrega o app** — sem 404 no console e sem `Component.create() failed` — OU a contingência A4 entregue com a razão do desvio escrita; em ambos os desfechos, o approuter customizado continua servindo os 7 apps (caminho padrão intacto), o estado das destinations é reproduzível por deploy limpo e a `DT-CTX-WZ-SERVING-01` está fechada ou reduzida ao resíduo real.

**Execução (2026-08-28):** concluída. ETAPAs 0, 1, 2 e 4 executadas; **3, 5, 6 e 7 NÃO-APLICÁVEIS** pela decisão escrita da ETAPA 4 (F16: a Runtime Destination só pode ser um launchpad gerenciado; F24: a alavanca era `HTML5Runtime_enabled` no app-content, não `OWN_SAP_CLOUD_SERVICE`) — a ETAPA 5 foi substituída pela flag no `mta.yaml` do shell + deploy, e a ETAPA 6 (retrocompat bloqueante) executada sobre esse deploy com resultado igual ao baseline; 8, 9 e 10 executadas. Elo final observado pelo operador: o app renderiza pelo tile. Resíduo → `DT-CTX-WZ-URLS-ABSOLUTAS-01`. Findings F1–F29 abaixo são o registro fiel, inclusive das conclusões que a própria execução derrubou (F2→F9, F3→F13, F5, F17→F24).

**Categoria de criticidade:** NÃO-CRÍTICA pela lista fechada do §5.5 — a entrega não toca persistência transacional, workers, máquina de estados, isolamento de tenant nem contrato entre serviços; a seção `ATALHO DE VALIDAÇÃO PROFUNDA` foi removida. O risco real (degradar o roteamento do caminho padrão — R2 do PLAN) é coberto pela ETAPA 6, que é **bloqueante**.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar padrões existentes; referências estruturais: o bloco `properties` do módulo `mav-ctx-shell` (`mta.yaml` do shell, onde já vivem `TENANT_HOST_PATTERN`/`httpHeaders`/`CORS`) e o módulo `mav-ctx-destination-content` (as destinations declaradas).
2. **Zero breaking changes** — O caminho padrão (approuter customizado, 7 apps, `/odata/v4/main/`) é preservado; a rota canônica do Work Zone (`/mavctxengine.<app>/…` → 200) idem. Kill-switch natural: remover as envs da ETAPA 5 e redeployar restaura o roteamento anterior.
3. **Leitura antes de escrita** — Ler o arquivo antes de alterar. Linhas e medições datadas de 2026-08-23; ambientes evoluem mais rápido que código.
4. **Validação de premissas externas** — Todo recurso citado é verificado na ETAPA 0 antes de qualquer mudança.
5. **Findings** — Divergências e dívidas entram na tabela `FINDINGS E DÍVIDA TÉCNICA` durante a execução. Nesta frente, **resultado de investigação é finding de primeira classe**: o que cada etapa mediu se registra mesmo quando mata um caminho.
6. **Premissas de framework** — Nenhuma API nova fora do padrão provado; a única mecânica "nova" (`OWN_SAP_CLOUD_SERVICE`) foi provada por execução direta de `getApplicationKey` com a URL real do console (PLAN §3.2).
7. **Contrato de retorno de lib externa** — o decisor da frente inteira é `getApplicationKey` em `node_modules/@sap/approuter/lib/utils/dynamic-routing-utils.js:342-355` (v20.10.0):

   ```js
   } else if (parts.length === 3 && process.env.SAAS_APPROUTER) {           // :345 — só o approuter GERENCIADO
     appKey.appDestinationId = urlUtils.addUUIDDashes(parts[0]);
     appKey.appPrefix = parts[1];
   } else if (parts.length === 3 && (req.isOwnSapCloudService || isOwnSapCloudService(parts[1], req))) {  // :349 — NOSSO caso
     appKey.appPrefix = parts[1];
     appKey.appNameWithoutPrefix = parts[2];
   } else {
     appKey.appPrefix = parts[0];                                           // :353 — sem a env: o GUID vira "business service"
   ```

   Sem `OWN_SAP_CLOUD_SERVICE` contendo o segmento do MEIO, a forma de 3 segmentos cai no ramo `:353`, o GUID é lido como nome de business service e o request desce ao `xs-app.json` central — onde o catch-all o transforma em 404 mudo. `isOwnSapCloudService` compara o segmento **literalmente** (sem remover pontos); `mavctxengine` não tem ponto, então casa.

8. **Etapa com ato de cockpit/navegador é pausa DE DESENHO, não parada do §10.2** — o agente executa tudo que é alcançável por API/CLI (destinations via Destination API, deploys, curls), e quando a etapa exige cockpit (Channel Manager) ou observação autenticada no navegador (console/Network do FLP), ele **prepara a instrução exata + o que capturar**, solicita ao operador, e retoma registrando o resultado **verbatim** na tabela de findings. Nunca pedir senha/credencial; nunca `unsubscribe`/`subscribe` (P3 — o reset apaga a role collection).
9. **Nenhuma medição pós-mudança vira veredito numa leitura só** (R5 do PLAN) — mudança de destination leva **minutos** para valer no caminho de resolução de conteúdo, enquanto a invalidação de rota é quase imediata. Toda medição decisiva é repetida após ≥5 minutos antes de concluir. Foi exatamente esse descompasso que produziu a conclusão invertida de 2026-08-23 (pitfalls §7.0).
10. **Toda mudança de ambiente é registrada ANTES e revertida se o veredito for negativo** — capturar o JSON/print da configuração original antes de tocar; a etapa só fecha com o ambiente no estado declarado no seu fecho. A destination `${solution-id}` do `mta.yaml` **não é variável de experimento** — é ela que sustenta a rota canônica.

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

A descoberta federada do Work Zone **funciona** (o `ui5AppInfo.json` da rota `fdcCache_` carrega e entrega componente/versão/libs); o que falha é o serving do componente, que o FLP busca na forma `/<appHostId>.mavctxengine.<app>/~<token>~/` — forma que nenhum approuter roteia. A rota canônica `/mavctxengine.<app>/…` já serve os 7 apps com 200. O PLAN fixou a estratégia: **falsificar antes de construir** (§3.1) — executar na ordem de quanto custa descobrir que não dá, com ponto de decisão explícito (ETAPA 4) e contingência honesta (A4). O approuter customizado é o caminho padrão e está saudável (P1, confirmado pelo operador em 2026-08-23); o Work Zone é conveniência, e é isso que autoriza o time-box. Este PROMPT executa.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura (repos `mav-context-engine` e `mav-context-engine-shell`) + ambiente DEV.

PLAN e PROMPT redigidos em 2026-08-23. Execução >7 dias depois → re-validar todos os itens e abortar/atualizar em divergência.

### 0.1 Pré-requisito integrado

O repo do shell **não tem commits** (working tree inteiro untracked) — a verificação por `git log`/`git blame` não se aplica; a integração se prova pelo estado vivo:

- [ ] `grep -n 'Name: \${solution-id}' mta.yaml` (shell) → 1 hit (a destination de business service está declarada)
- [ ] `grep -n "app-host-id:" mta.yaml` (shell) → 1 hit, e o GUID **bate** com `cf service mav-ctx-html5-host --guid`
- [ ] `cf html5-list -d` → **7 apps** via destination `mavctxengine` (o serving canônico está de pé)

### 0.2 Ancoragem no alvo

- [ ] `grep -c '"source"' approuter/xs-app.json` (shell) → **33**; `grep -c "OWN_SAP_CLOUD_SERVICE" mta.yaml` → **0** (a env é nova)
- [ ] `node -e "console.log(require('./approuter/node_modules/@sap/approuter/package.json').version)"` (shell) → **20.10.0**; divergiu de versão → re-rodar o parse de `getApplicationKey` com a URL do console antes de confiar na Diretiva 7
- [ ] `sed -n '342,355p' approuter/node_modules/@sap/approuter/lib/utils/dynamic-routing-utils.js` → o ramo de 3 segmentos confere com a Diretiva 7
- [ ] `curl -s -o /dev/null -w '%{http_code}' https://mav-context-engine-dev.launchpad.cfapps.us10.hana.ondemand.com/mavctxengine.ctxonboarding/manifest.json` → **200**
- [ ] A mesma URL com o prefixo `280457e6-869d-4192-9d1c-3b0fb3b26aeb.` → **404**. Se vier **200**, a premissa central caiu (a plataforma passou a rotear a forma federada) → **PARADA**: medir o que mudou e atualizar o PLAN antes de qualquer etapa
- [ ] Destinations da subaccount: `mavctxengine` com `sap.cloud.service` **e** `app_host_id` (business service COMPLETO); `mav-ctx-runtime-local` presente com `CEP.HTML5ContentProvider=true` e URL do próprio launchpad; `mav-ctx-cdm` presente
- [ ] `cf service-keys mav-ctx-destination` → a chave `diag2` existe (é por ela que o agente lê/escreve destinations sem cockpit); ausente → criar uma chave de diagnóstico própria e registrar em finding que ela deve ser apagada no fecho
- [ ] `node -e "console.log(require('./workzone/cdm.json').length)"` (shell) → **5**
- [ ] `grep -n "Status:" docs/work/PLAN_CTX_WORKZONE_SERVING.md` → `Planejado`

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado.

---

## ETAPA 1 — Probe read-only do repositório e do canal (Complexidade: Baixa)

**Arquivos:** scripts descartáveis no scratchpad — **nada é alterado em ambiente nenhum**.

TC-WZS-1/2 do PLAN §5.1. Token `client_credentials` da service key do app-runtime (`cf service-key mav-ctx-html5-runtime mav-ctx-html5-runtime-key`; credencial nunca impressa nem gravada em disco fora do pipe).

### 1.1 Metadata do app com o app técnico

`GET <uri do html5-apps-repo-rt>/applications/metadata/?sapCloudService=mavctxengine&applicationName=ctxonboarding&returnTechnicalApp=true` — registrar **verbatim** na tabela de findings: existe bloco `configuration`? Há flag de runtime (`HTML5Runtime_enabled` ou equivalente)? Repetir **sem** `applicationName` e procurar o app técnico `fdcCache_*`.

### 1.2 Erros do canal

Na mesma sessão de token, `GET .../applications/metadata/?sapCloudService=mavctxengine` e registrar qualquer array `errors`/aviso (é onde `sap.cloud.service` duplicado apareceria). Se o endpoint tiver shape diferente do esperado, registrar o shape real — é finding, não parada.

### Validação da Etapa 1

**Estática:** n/a — etapa somente de leitura de ambiente; não há arquivo a validar.

**Runtime:**

- [ ] Comando: os dois GETs acima com token real.
  Output esperado (**concreto**): HTTP **200** em ambos, e a tabela de findings ganha uma linha por pergunta — presença/ausência de `configuration`, de flag de runtime, do app técnico `fdcCache_*` e de `errors` — com o trecho de JSON relevante colado. **Ausência também é resposta e também se registra.**

---

## ETAPA 2 — Troca do content provider para o embutido (Complexidade: Média — ato do operador)

**Arquivos:** nenhum — Channel Manager (cockpit), reversível.

Passo 2 da investigação (PLAN §3.3): os 7 apps estão na **mesma** subaccount do site, que é o escopo documentado do provider embutido "HTML5 Apps (local repository)". Se ele montar a URL que o managed approuter já serve, a frente **encerra aqui**.

### 2.1 Registrar o estado atual (antes de qualquer clique)

O agente coleta e cola na tabela de findings: a configuração atual do canal (provider, destinations DT/RT, flag de auto-add) — do print/descrição do operador — e o resultado de `cf html5-list -d` (7).

### 2.2 Ato do operador (Diretiva 8)

Instrução exata a entregar ao operador: no Site Manager → Channel Manager, **adicionar** o content provider embutido **HTML5 Apps (local repository)** (sem remover o provider manual), sincronizar, e reportar: (a) os apps aparecem em duplicata no Content Manager? (b) print da URL de um tile do provider novo, se distinguível.

### 2.3 Medição

Com o provider novo ativo, o operador abre o tile do `ctxonboarding` **da origem nova** com o DevTools/Network aberto e cola a primeira URL de `manifest.json`/`Component-preload.js` que falhar OU a confirmação de que o app abriu. Repetir após ≥5 min (Diretiva 9).

### Validação da Etapa 2

**Estática:** n/a — etapa de cockpit; nenhum arquivo tocado.

**Runtime:**

- [ ] Veredito escrito na tabela de findings, com a URL observada verbatim: **ou** "o provider embutido serve — o app abriu" (a frente pula para a ETAPA 8, registrando 3–7 como NÃO-APLICÁVEIS) **ou** "monta a mesma forma federada / falha em X" (segue para a 3).
- [ ] `cf html5-list -d` → continua **7** (a etapa não pode ter derrubado a business service).
- [ ] Estado do canal ao fim da etapa registrado (o provider embutido fica ou sai — decisão do operador, registrada).

---

## ETAPA 3 — A medição que decide (Complexidade: Média — API + ato do operador)

**Arquivos:** nenhum do repo — destination via API (agente), navegador (operador). **Totalmente revertida ao fim.**

TC-WZS-3: apontar a Runtime Destination ao host do shell e **ler** qual URL o FLP passa a derivar. Responde por observação a pergunta que decide a A1 — sem deploy.

### 3.1 Captura e mudança (agente, via Destination API com a `diag2`)

1. `GET .../subaccountDestinations/mav-ctx-runtime-local` → **guardar o JSON integral** (é o restore).
2. `PUT` trocando apenas a `URL` para o host do shell do tenant do provider: `https://mav-context-engine-dev-mav-ctx-shell.cfapps.us10-001.hana.ondemand.com` (a rota curinga `*-mav-ctx-shell` resolve o subdomínio `mav-context-engine-dev`).

### 3.2 Observação (operador, Diretiva 8)

Instrução exata: aguardar ≥5 min (Diretiva 9), hard-refresh no site, abrir o tile do `ctxonboarding` com DevTools/Network, e colar: (a) a URL do `ui5AppInfo.json` (parâmetro `fdcInfo`), (b) a URL de onde o runtime tentou carregar `manifest.json`/`Component-preload.js`, (c) o status de cada uma. Repetir a leitura uma segunda vez após mais ≥5 min antes de fechar o veredito.

### 3.3 Restore (agente — incondicional, mesmo em veredito negativo)

`PUT` do JSON guardado em 3.1; reler e conferir campo a campo; aguardar ≥5 min; abrir de novo o tile (operador) OU no mínimo `curl` da canônica → 200, confirmando que o ambiente voltou ao estado da ETAPA 0.

### Validação da Etapa 3

**Estática:** n/a — nenhum arquivo do repo tocado.

**Runtime:**

- [ ] Veredito **escrito** na tabela de findings, com as URLs coladas: **A1 VIVA** (a URL do componente passou a ser absoluta no host do shell) → ETAPAs 5–6 executam; **A1 MORTA** (continua relativa ao launchpad) → 5–6 são registradas como NÃO-APLICÁVEIS e a 7 executa.
- [ ] Restore provado: `GET` da destination idêntico ao JSON de 3.1, e canônica → **200**.

---

## ETAPA 4 — Ponto de decisão (Complexidade: Trivial)

**Arquivos:** este PROMPT (tabela de findings).

Consolidar em UM parágrafo, na tabela de findings, o veredito das ETAPAs 1–3 e a rota escolhida — incluindo o custo R3 (destination por assinante) se A1 estiver viva: **A1 viva e custo aceito** → 5–6; **A1 viva mas R3 inviabiliza** → 7, com a razão; **A1 morta** → 7. Etapas puladas ficam com a marca "NÃO-APLICÁVEL — decisão da ETAPA 4" no relatório final, nunca em silêncio.

**Runtime:** n/a (only static) — registro de decisão.

---

## ETAPA 5 — `OWN_SAP_CLOUD_SERVICE` no shell (Complexidade: Média — condicional: só se a ETAPA 4 escolher A1)

**Arquivos:** `mta.yaml` (repo do shell).

Aplicar o bloco do PLAN §4.1 no `properties` do módulo `mav-ctx-shell` — **as três juntas** (a env sozinha é o R2):

```yaml
      OWN_SAP_CLOUD_SERVICE: '["${solution-id}"]'
      DIRECT_ROUTING_URI_PATTERNS: '["^odata$","^user-api$","^resources$","^test-resources$"]'
      COOKIES: '{"SameSite":"None"}'
```

**Nenhuma linha do `approuter/xs-app.json` muda** (PLAN §4.2) — quando a chave resolve, o central nem é consultado. Build e deploy com a disciplina do §4.14 (exit capturado antes de qualquer pipe; binário conferido depois).

### Validação da Etapa 5

**Estática:**

- [ ] `grep -n "OWN_SAP_CLOUD_SERVICE" mta.yaml` **e** `grep -n "DIRECT_ROUTING_URI_PATTERNS" mta.yaml` → ambos presentes (nunca a primeira sem a segunda)
- [ ] `mbt build -p=cf` → exit **0**

**Runtime:**

- [ ] `cf deploy ... -f` → `Process finished.`; `cf env mav-ctx-shell | grep OWN_SAP_CLOUD_SERVICE` → presente
- [ ] TC-WZS-4: `curl -s -o /dev/null -w '%{http_code}' https://mav-context-engine-dev-mav-ctx-shell.cfapps.us10-001.hana.ondemand.com/280457e6-869d-4192-9d1c-3b0fb3b26aeb.mavctxengine.ctxonboarding/manifest.json` → **200 ou 302** (rota viva; o parse foi provado, o serving se prova aqui). 404 → finding crítico, PARADA.
- [ ] Apontar a Runtime Destination ao shell (repetindo a mecânica 3.1) e o operador abre o tile: o app **carrega** (elos 4–6 da cadeia §5.2 do PLAN, lidos no console).

---

## ETAPA 6 — Retrocompatibilidade BLOQUEANTE (Complexidade: Média — condicional: só se a 5 executou)

**Arquivos:** somente execução.

TC-WZS-5/6. A env muda o roteamento do approuter que serve o caminho **padrão** — esta etapa é o que autoriza a entrega a existir.

### Validação da Etapa 6

**Runtime (bloqueante — falha aqui reverte a ETAPA 5 e leva a frente para a 7):**

- [ ] Operador (Diretiva 8): abrir os **7 apps** no standalone (`https://<tenant>-mav-ctx-shell...`) e exercitar uma leitura de dados em pelo menos um — tudo abre, `/odata/v4/main/...` responde **200, sem 503** (TC-WZS-5)
- [ ] `curl` da canônica no launchpad para os 7: `/mavctxengine.<app>/manifest.json` → **200** em todos (TC-WZS-6)
- [ ] `cf html5-list -d` → **7**

---

## ETAPA 7 — Contingência A4: tile que abre o produto no approuter customizado (Complexidade: Média — condicional: só se a ETAPA 4 a escolher)

**Arquivos:** preferencialmente **nenhum** do repo (Content Manager do site); `workzone/cdm.json` (shell) apenas se houver mecanismo de URL não-literal.

Variante preferida (a que não fere a regra "nunca host de tenant literal no CDM publicado"): tile de URL **criado no Content Manager do site** (ato do operador, Diretiva 8), apontando para o launchpad standalone do próprio tenant (`https://<tenant>-mav-ctx-shell.../ctx-launchpad/`), abrindo em aba nova. A variante `cdm.json` só entra se a investigação da etapa achar mecanismo de host dinâmico — sem isso, um host literal no CDM quebraria todos os outros assinantes, e a variante é **recusada** com a razão registrada.

### Validação da Etapa 7

**Estática:** se `cdm.json` foi tocado: `node -e "JSON.parse(require('fs').readFileSync('workzone/cdm.json'))"` → sem erro; senão n/a.

**Runtime:**

- [ ] TC-WZS-7 (operador): clicar no tile → o produto abre no approuter customizado, autenticado, em aba nova. Registrar o que se perde (iframe, navegação cross-app) como característica declarada, não como defeito.

---

## ETAPA 8 — Runbook, registro de parâmetros e dossiê (Complexidade: Baixa)

**Arquivos:** `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` §8.3, `docs/operations/incidents/2026-08-14-workzone-federation.md`.

- §8.3 reescrito na voz do procedimento (invariante 12b): o desfecho real — como o Work Zone serve os apps (A1) ou como o tile de contingência é criado (A4) — mais a conferência. **Registro de parâmetros:** se a ETAPA 5 executou, as três envs novas (`OWN_SAP_CLOUD_SERVICE`, `DIRECT_ROUTING_URI_PATTERNS`, `COOKIES`) documentadas com origem/valor/efeito, no molde da tabela de parâmetros do repo.
- Dossiê: adendo datado com o desfecho da investigação (as ETAPAs 1–3 são exatamente as medições que ele deixou em aberto).

### Validação da Etapa 8

**Estática:** `grep -n "OWN_SAP_CLOUD_SERVICE" docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` → ≥1 **se** a 5 executou (senão 0 e o runbook descreve A4); `npm run lint:docs` → exit 0.

**Runtime:** n/a (only static) — documentação.

---

## ETAPA 9 — Validação consolidada (Complexidade: Baixa)

**Arquivos:** somente execução.

Registrar o baseline antes de atribuir falhas a esta entrega.

**Runtime (obrigatória):**

- [ ] Engine: `npm run lint:docs` → exit 0. Shell: `npx eslint .` → 0 erros; se `mta.yaml` mudou, `mbt build -p=cf` → exit 0.
- [ ] A cadeia §5.2 do PLAN percorrida de ponta a ponta **no desfecho escolhido**, com o elo final observado pelo operador (o app abrindo) e os elos de rede colados na tabela de findings.
- [ ] O suite do backend **não** é tocado por esta frente; rodar `npm test` no engine apenas se algum doc/registro dele foi alterado além de `docs/` (não esperado) — senão registrar "n/a: entrega não toca srv/ nem test/".

---

## ETAPA 10 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN.

> Operações git NUNCA são etapa — são exclusivas do operador humano.

### 10.1 Dívidas

- [ ] **Desfecho A1 (o app abre pelo Work Zone):** fechar a `DT-CTX-WZ-SERVING-01` pelo protocolo do `/close-dt` — entrada na RESOLVIDA **primeiro** (o que mudou, a prova em runtime com as URLs observadas, o veredito das ETAPAs 1–3), depois **remoção** (nunca tachadura) da CONSOLIDADA e da PENDENTES, contagens atualizadas.
- [ ] **Desfecho A4 (contingência):** **reescrever** a DT reduzida ao resíduo real (⚠️ PARCIAL: o serving federado segue sem rota; o acesso pelo Work Zone existe via tile de URL) nos dois registries, com os vereditos das ETAPAs 1–3 incorporados — o próximo a pegar a DT não pode ter de redescobrir o que esta execução mediu.
- [ ] Se a ETAPA 0 encontrou a `diag2` ausente e criou chave própria: apagá-la agora e registrar.
- [ ] DTs novas de execução (se houver) nascem nos dois registries no mesmo ato.

### 10.2 Arquivamento

- [ ] Nota de fecho no PLAN (`Status: Executado` + blockquote do que a execução ensinou — obrigatoriamente incluindo os vereditos das medições 1–3, que são o valor durável da frente mesmo no desfecho A4) e mover o par para `docs/work/done/` **somente** com as 3 portas atravessadas e nenhuma `DT-VALIDATION-RUNTIME-PENDING-*` ativa; relink (`grep -rln "work/PROMPT_CTX_WORKZONE_SERVING\|work/PLAN_CTX_WORKZONE_SERVING" docs/ srv/ test/ | grep -v done` → 0); `npm run gen:index` e `npm run lint:docs` → exit 0.

### Validação da Etapa 10

- [ ] Desfecho A1: `grep -rn "DT-CTX-WZ-SERVING-01" docs/debt/` → **0** e `grep -c` na RESOLVIDA → ≥1. Desfecho A4: a DT existe nos dois registries, marcada ⚠️ PARCIAL, com texto novo.
- [ ] `ls docs/work/done/PROMPT_CTX_WORKZONE_SERVING.md docs/work/done/PLAN_CTX_WORKZONE_SERVING.md` → presentes; ausentes de `docs/work/`.

**Runtime:** n/a (only static) — registries e arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador) | Baixa | somente leitura |
| 1 | Probe read-only do repositório e do canal | Baixa | scratchpad |
| 2 | Provider embutido no Channel Manager (ato do operador, reversível) | Média | cockpit |
| 3 | **Medição decisiva**: Runtime Destination → shell, ler o console; restore incondicional | Média | API + navegador |
| 4 | Ponto de decisão — veredito escrito, rota 5–6 ou 7 | Trivial | este PROMPT |
| 5 | Envs no `mta.yaml` do shell + deploy (condicional A1) | Média | `mta.yaml` (shell) |
| 6 | Retrocompatibilidade BLOQUEANTE do caminho padrão (condicional A1) | Média | somente execução |
| 7 | Contingência A4: tile de URL (condicional) | Média | cockpit (`cdm.json` só com host não-literal) |
| 8 | Runbook §8.3 + registro das envs + adendo no dossiê | Baixa | `docs/operations/` |
| 9 | Validação consolidada | Baixa | somente execução |
| 10 | Registries + arquivamento | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → (5 → 6 **ou** 7) → 8 → 9 → 10. A ETAPA 2 pode encerrar a investigação (pula direto para a 8). Etapas não executadas são registradas como NÃO-APLICÁVEIS com a decisão que as pulou — nunca em silêncio.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 1 | Info | Shape da service key do app-runtime difere do assumido: as credenciais OAuth vivem em `credentials.uaa`, não na raiz (a do destination as traz na raiz) | Probe falhou com `Invalid URL` na 1ª tentativa | Corrigido no probe (`const oauth = c.uaa \|\| c`) — falha trivial no escopo da etapa |
| F2 | 1 | **Alta** | O `ui5AppInfo.json` que o FLP lê é **gerado pelo repositório** (app técnico `fdcCache_280457e6_869d_4192_9d1c_3b0fb3b26aeb`), e declara a URL do componente **relativa e com o app-host-id na frente**: `"url":"/280457e6-869d-4192-9d1c-3b0fb3b26aeb.mavctxengine.ctxonboarding/~e3caa361-…~/"`. O token de cache é o **`deployId`** da metadata | A URL não vem do CDM nem do manifest: quem a escolhe é o **repositório**. Mata a opção A3 do PLAN por medição, não por leitura de doc. E, sendo relativa, ela sempre resolve contra a origem de quem carrega a página | ZIP do app técnico baixado e extraído (`baixar-fdccache.js`); os 7 `ui5AppInfo.json` têm todos a mesma forma |
| F3 | 1 | Média | Metadata dos 7 apps traz `contentProvider: true` e `appHostId`/`deployId`; **não existe** `HTML5Runtime_enabled` em lugar nenhum; **não existe** array `errors`; o bloco `configuration` só aparece com `applicationName` na query e contém apenas `com.sap.service-credentials` + `destinations` | Fecha as 3 perguntas da ETAPA 1 com resposta negativa: sem flag de runtime para ligar, sem `sap.cloud.service` duplicado. O caminho "html5-runtime-enabled" não tem alavanca visível | Registrado; `changedOn` de todos = 2026-08-24 19:11:30 GMT (conteúdo republicado hoje) |
| F4 | 1 | **Alta** | O approuter gerenciado **resolve** a forma federada de 3 segmentos para o app **técnico** (`/…fdcCache_…/` → 200) mas devolve `404 Not Found` seco para os **7 apps** na mesma forma. Medido nos 7, um a um | O 404 não é "rota inexistente" genérica: a forma É roteável, o que falha é a **resolução do app** sob aquele prefixo. Estreita o problema de "ninguém roteia isso" para "o app não é encontrado com `appDestinationId` setado" | Matriz de 7 formas de URL × 7 apps medida por curl |
| F5 | 1 | **Alta — corrige premissa do PLAN** | **O `200` da rota canônica NÃO é o manifest**: é uma página HTML de login/redirect de 838 bytes (`content-type: text/html`, contém `fragmentAfterLogin`). O mesmo vale para o 200 do app técnico | O PLAN afirma em TL;DR, §1.1, §1.2 e no objetivo que "a rota canônica **já serve** tudo com 200" — isso **nunca foi provado**. É o modo de falha do pitfalls §7.0 (atribuir um status ao mecanismo sob teste quando ele vem de outro caminho), agora contra a minha própria conclusão de 2026-08-23 | Premissa corrigida no PLAN §0.2 (nota datada). **O discriminador continua válido**: 200-com-login = rota resolve; 404 = não resolve. O que caiu foi a força da afirmação, não a direção da frente |
| F29 | 6 | **Alta — diagnóstico do elo 6 (medido)** | **Manifests:** 6 de 7 apps com `dataSources.mainService.uri = "/odata/v4/main/"` raiz-absoluto (`ctx-launchpad` não tem dataSource). **Código:** `apps/shared/` (fonte única; `webapp/shared/` é artefato sincronizado) tem 4 arquivos com caminho raiz-absoluto — `base-controller-core.js:63 USER_API = "/user-api/currentUser"`, `user-scopes.js:38 fetch("/user-api/currentUser")`, `session-guard.js:263 ROTAS_DE_DADOS = ["/odata/","/user-api/"]`, `odata-paging.js` (doc) — e cada app tem 1–2 arquivos próprios (`Component.js`, `model/backend.js`, `service/Api.js`/`Backend.js`, `ext/lib/write.js`, `annotations.xml`). **Roteamento:** o `xs-app.json` de cada app já roteia `^/odata/v4/main/(.*)$ → mav-ctx-srv` e `^/user-api/(.*)$ → sap-approuter-userapi` — o approuter gerenciado os aplica a caminhos **sob o prefixo do app**; no standalone, um caminho relativo (`/ctx-runs/odata/…`) cairia na rota 10 do central (`^/ctx-runs/(.*)$ → html5-apps-repo-rt`) e viraria "arquivo inexistente" → 404. **Norma:** `ui5-frontend.md` §6.4/§7.1 codifica `/user-api/currentUser` absoluto | Caminho **relativo** funciona no Work Zone e quebra o standalone; **absoluto** funciona no standalone e quebra o Work Zone. Nenhuma das duas superfícies pode ser escolhida — é o contrato de URL do ADR-0013 que está indefinido. Desenho provável: URLs relativas nos apps (manifest + shared + próprios) **e** duas rotas genéricas no `xs-app.json` central antes das rotas por app (`^/[^/]+/odata/v4/main/(.*)$ → mav-ctx-srv /main/$1`; `^/[^/]+/user-api/(.*)$ → sap-approuter-userapi /$1`), com tabela de corrida, norma atualizada e check executável que proíba raiz-absoluto em `webapp/` | **Fora do escopo declarado** deste PLAN ("não altera app UI5"); toca 7 apps, a fonte única `apps/shared/`, o roteamento do caminho padrão e uma **norma** → PLAN próprio (`PLAN_CTX_WORKZONE_URLS_RELATIVAS`) com DT residual `DT-CTX-WZ-URLS-ABSOLUTAS-01`. Decisão de escopo levada ao operador |
| F27 | 6 | **Info — ELO 5 PROVADO pelo operador** | 2026-08-28: o operador abriu o tile no site do assinante e **o app renderizou** — `manifest.json`/`Component-preload.js`/`Component.js` entregues dentro do iframe (elos 1–5 da cadeia §5.2 do PLAN atravessados) | O defeito nomeado pela `DT-CTX-WZ-SERVING-01` (serving do componente pela forma federada) está **resolvido em runtime observado**, não só em curl | Registrado; a DT fecha na ETAPA 10 com esta prova |
| F28 | 6 | **Alta — ELO 6 QUEBRADO (defeito novo, distinto)** | Com o app renderizado, as chamadas de dados vão para a **raiz do launchpad** e dão 404: `…launchpad…/user-api/currentUser` e `…launchpad…/odata/v4/main/listSystemTypes()` — em ambos os sites. São URLs **raiz-absolutas** (`/user-api/…`, `/odata/…`): no standalone batem nas rotas do `xs-app.json` central; no Work Zone o app vive sob `/<appHostId>.mavctxengine.<app>/~token~/` e o approuter gerenciado só aplica o `xs-app.json` **do app** a caminhos **sob esse prefixo** — a raiz do launchpad não tem rota nossa | Não é o defeito da DT (serving), é o **contrato de URL** entre as duas superfícies (ADR-0013 "duas superfícies, um artefato"). Corrigir exige tocar os apps (manifests + chamada compartilhada) **e** o roteamento standalone — fora do escopo declarado do PLAN ("não altera app UI5") | Diagnóstico nas linhas seguintes; decisão de escopo levada ao operador |
| F26 | 5 | **CRÍTICA — o portão abriu; atribuição desambiguada** | Linha do tempo (UTC): 19:04:38 flag na **instância** (F23) → t+1…t+9 min: 3-seg **404** nos dois launchpads → 19:13:56 deploy do shell com a flag no **app-content** → 19:14:12 upload do conteúdo (`changedOn`), `deployId` novo `70c58472…` → ≈19:15 (t+10) **FLIP 404→200** nos dois launchpads → 19:15:40 `Process finished`, `DEPLOY_EXIT=0`. Metadata pós-deploy: **7/7 apps + `fdcCache_*`** com `configuration.HTML5Runtime_enabled: true` | O flip veio **depois** do upload e a instância nunca alcançou a metadata em 9 min de vigilância (nem pode, pelo código — F24). Atribuição: **flag no `mav-ctx-app-content.parameters.config`** (shell). A flag na instância fica classificada como **inerte** — **revertida** às 20:07:30Z (`HTML5Runtime_enabled: false`) após o teste do operador, com vigilância de 12 min minuto a minuto: 3-seg **200/200** o tempo todo, sem regressão. Inércia provada nos dois sentidos (Diretiva 10, P6) | Verificação `verifica-pos-deploy.sh`: 3-seg com `deployId` fresco → **200** provider e assinante em `ctxonboarding`/`ctxruns`/`ctxsources` (200 = página de login = rota resolve e aplica xsuaa — entrega de conteúdo exige sessão, F6); 2-seg provider 200; **retrocompat = baseline** (302 / 200 / 200 / 7). ETAPA 6 (curl) verde; elo final = navegador do operador |
| F25 | 5 | Média — **ferramental, mentira de build** | `npm run build` do shell, rodado **na junção ASCII** `C:\mavctxbuild`, falhou mesmo assim: o script usa o `node_modules/mbt` local, e o `Makefile` gerado embute o caminho **real** com acento (`…/SoluÃ§Ãµes/…/node_modules/mbt/unpacked_bin/mbt.exe: No such file or directory`, `make: Error 127`). O wrapper saiu **0** e o `.mtar` continuou sendo o das 13:08 — só o `BUILD_EXIT=1` capturado antes do pipe denunciou (§4.14) | A receita conhecida ("junção ASCII + mbt direto, npx não resolve") tem um corolário não escrito: **`npm run` também não resolve**, porque node/npm expandem a junção para o realpath. Só o `mbt` global chamado diretamente na junção gera Makefile com caminho ASCII. O runbook §8.1 (`cd ../mav-context-engine-shell; mbt build`) está errado para esta máquina | Build refeito com `cd /c/mavctxbuild && mbt build -p=cf` (global 1.2.47) + `node tools/check-dist.js` separado. Runbook §8.1 a corrigir na ETAPA 8; pitfall a estender |
| F24 | 4 | **CRÍTICA — corrige o F17 (lugar da flag)** | `_addHTML5ApplicationsToCache` (`html5-repo-utils.js:357-372`) lê `configuration['HTML5Runtime_enabled']` **da metadata devolvida pelo repositório** (`getApplicationsMetadata`), estampada no upload pelo deployer do módulo app-content. A flag posta na instância do destination (F23) **não alimenta** esse caminho: t+0 a metadata segue sem a flag, e a service key da instância também não a carrega (0 hits). No sample SAP o deployer de apps também só binda o repo-host — funciona lá porque instância e apps estão no **mesmo MTA**; aqui a instância é do engine (ADR-0002) | O lugar efetivo para nós é `mav-ctx-app-content.parameters.config.HTML5Runtime_enabled: true` no **shell** (PLAN scope) — mecanismo provado por ida e volta com `config.destinations`. A síntese da investigação tinha acertado o lugar; o F17 o "corrigiu" para o errado com base no sample. Sem regressão esperada no standalone: `dynamic-routing-utils.js:112` lê `configuration.destinations`, que a chave nova não remove | **Decisão da ETAPA 4 (escrita):** A1 morta (F16), A2 morta, A3 fora do nosso controle (`urltemplate` da SAP). Rota = flag no app-content do shell + deploy + medir metadata → 3-seg. Deploy só após a vigilância do F23 encerrar, para não confundir os dois experimentos; a flag da instância será revertida se inerte (P6) |
| F20 | 3 | **Alta — fecha a incerteza "quem lê as destinations"** | Export do operador (2026-08-28 18:55) das destinations da subaccount do **assinante**: `mav-ctx-runtime-local` (URL já corrigida para `customer-consumer-subaccount.launchpad…`, `NoAuthentication`, `CEP.HTML5ContentProvider`/`HTML5.DynamicDestination`/`HTML5.ForwardAuthToken`) e `mavctxengine` (URL `html5-apps-repo-rt…`, `OAuth2ClientCredentials` com o client do app-runtime, `sap.cloud.service=mavctxengine`, **sem `html5-apps-repo.app_host_id`**) | O Channel Manager do assinante lê destinations da **própria** subaccount — cópias importadas, não as do provider (tudo que li no provider descrevia outro lugar). E a cópia de `mavctxengine` está **incompleta**: falta exatamente a propriedade cujo sintoma é `500 html5-apps-repo part is missing` (P5) — bate com o 2-seg=500 medido no launchpad do assinante | Correção entregue ao operador: adicionar `html5-apps-repo.app_host_id = 280457e6-869d-4192-9d1c-3b0fb3b26aeb` na destination `mavctxengine` do assinante. Não é a causa do 404 de 3 segmentos |
| F21 | 3 | **Alta — experimento controlado** | O operador criou um canal novo `mavctxengine_sub` (**Local / Subscribed**, Source `mav-context-engine-dev`, Runtime `mav-ctx-runtime-local` — hoje apontando ao launchpad do assinante) → **o mesmo 404** em `manifest.json` | Mudaram **duas** variáveis (tipo do canal Remote→Subscribed; host da RT provider→assinante) e o 404 não mudou. Ambas ficam **excluídas** como causa — consistente com o portão (F13/F17) estar a montante do canal. Canal aditivo, sem tocar a role collection de produção (guarda do F15 respeitada) | Registrado. O runbook §8.3 prescreve Runtime = entrada da assinatura (`mav-context-engine-dev`), não destination de subaccount — ajuste de forma final, não de causa |
| F22 | 3 | Média — **discrepância documental** | O dossiê `2026-08-14-workzone-federation.md:84` afirma *"canal Local/Subscribed criado … relatório 7/7 apps … validados"*. O operador afirma em 2026-08-28 que **sempre usou Remote e nunca tentou Local/Subscribed** | Um dos dois registros está errado; a afirmação que fiz ao operador ("você já criou em 14/08") se apoiou no dossiê. Sem resolução, o próximo leitor herda a dúvida | A resolver com o operador na ETAPA 8 (adendo no dossiê com a versão correta) |
| F23 | 3 | Info — **sonda executada** | `cf update-service mav-ctx-destination -c '{"HTML5Runtime_enabled": true}'` → `OK`, `update succeeded` em 2026-08-28T19:04:38Z (instância antes: última atualização 2026-08-09, sem config). Reversível com `false` | Estado do ambiente mudou; a ETAPA 8 tem de encodar em `mav-context-engine/mta.yaml:287-291` (P6) ou reverter | Medições pós-sonda nas linhas seguintes |
| F16 | 3 | **Alta — MATA a opção A1 por construção** | O iframe que o FLP abre é `<RuntimeDestination>/cp.portal/html5-ui5appruntime.html?fdcInfo=…` (medido pelo operador em 2026-08-23 ao apontar a RT para o `html5-apps-repo-rt` → 401 nessa exata URL; runbook §8.3 registra o mesmo). O `mav-ctx-shell` tem **0** rotas para `cp.portal`/`ui5appruntime` no `xs-app.json` e `approuter/static` contém só `README.md` + `favicon.ico` | A Runtime Destination **só pode** ser um launchpad gerenciado (é ele que serve o appruntime do Portal). Apontá-la para o approuter customizado — a ETAPA 3/5 do PROMPT e a opção A1 do PLAN — está morta **antes** de qualquer deploy: `OWN_SAP_CLOUD_SERVICE` resolveria o componente, mas o iframe morreria no `/cp.portal/…` inexistente | ETAPAs 3, 5 e 6 ficam NÃO-APLICÁVEIS por esta razão. Veredito obtido por leitura + medição já existente, sem gastar o experimento |
| F17 | 3 | **CRÍTICA — a alavanca, com fonte** | A SAP põe `HTML5Runtime_enabled: true` em `resources > <destination service> > parameters.config` (sample oficial `SAP-samples/multi-cloud-html5-apps-samples/managed-html5-runtime-basic-mta/mta.yaml`, e é o que `cds add html5-repo` gera). A nossa instância `mav-ctx-destination` é declarada no **engine** (`mav-context-engine/mta.yaml:287-291`) **sem bloco `config`**; última atualização da instância 2026-08-09 (o rename), nunca com config. O broker `lite` não expõe parâmetros (`cf service --params` → *not supported*), então a ausência se prova pelo `mta.yaml`, não pela instância | Casa com o portão `html5-repo-utils.js:198-200`/`:367` (F13): sem a flag e sem `xsuaa`/`identity` embutidos, o approuter gerenciado não emite nem resolve a forma de 3 segmentos para os apps de negócio. **Corrige o lugar** apontado pela síntese (que propôs `mav-ctx-app-content.parameters.config` — sem fonte) | Decisão levada ao operador: a mudança é no **engine**, fora do escopo shell-only do PLAN |
| F18 | 3 | Alta | O próprio `mta.yaml` do shell (`:284-288`) já registra, **medido em 2026-08-11**: *"com o subdomínio do provider o Work Zone cai no XSUAA do provider e o FLP mostra 'refused to connect' (a página de login recusa iframe)"*. É exatamente o valor que a cópia de `mav-ctx-runtime-local` no assinante carrega hoje (URL = launchpad do provider) | Segundo defeito, independente do portão: a RT do assinante aponta para o host que o repo documenta como errado. Tutorial 25 do partner-reference-application manda trocar a URL importada pelo subdomínio do **assinante**. Corrigir isso sozinho **não** resolve o 404 (o launchpad do assinante também dá 404 na forma de 3 segmentos — medido), mas remove a dependência do Work Zone do provider | Ação de cockpit do operador, na subaccount do assinante |
| F19 | 3 | Info | Re-medição em 2026-08-28 (o operador redeployou o shell às 13:08; token do FLP agora `~b66b7e9a…~`): provider 3-seg **404** / 2-seg 200; assinante 3-seg **404** / 2-seg **500**. Idêntico a 2026-08-24 | O redeploy do conteúdo não muda nada — consistente com o defeito estar na instância do destination service, não no conteúdo publicado | — |
| F12 | 2 | **CRÍTICA — causa-raiz provável** | A configuração viva do canal no site do **assinante** é o fluxo *Remote* (provider `mavctxengine` em **automatic**, DT=`mav-ctx-cdm`, RT=`mav-ctx-runtime-local`). O **nosso próprio runbook** §8.3 (linha 720) prescreve o oposto, com fonte SAP: *"O produto chega ao Work Zone do assinante como business solution assinada: o Channel Manager cria um content provider **Local** com Fetching Type **Subscribed** … sem destination, sem export/import e sem Work Zone no provider. O fluxo Remote (destinations DT/RT importadas do provider) … **não se aplica a este produto**"* | O ambiente está numa configuração que a nossa própria receita declara inaplicável. E o runbook §8.3 já lista o sintoma **exato** na tabela de erros conhecidos: `Cannot GET /<appHostId>.<solução>.<app>/…` → *"o approuter só roteia `/<alias>.<app>/`; a rota com prefixo de app-host não existe"* | Ação de cockpit entregue ao operador com as guardas do F15. Achado pela lente adversarial lendo o runbook — que eu deveria ter lido na ETAPA 0 |
| F13 | 2 | **Alta — INVERTE o F3** | O portão está em `html5-repo-utils.js:198-200`: `embeddedCredsApp = !!((credentials && (credentials.xsuaa \|\| credentials.identity)) \|\| html5RuntimeEnabled)`, e `:226-227` só emite a `uniqueUrl` de 3 segmentos **se `embeddedCredsApp`**. Em `:367` o app técnico passa por `applicationType === 'technical'`. Medi na ETAPA 1 que `configuration['com.sap.service-credentials']` dos apps contém **só** `html5-apps-repo` — sem `xsuaa`, sem `identity` | Explica **mecanicamente** o par 404×200 medido: os 7 apps não passam pelo portão, o app técnico passa pela exceção. O F3 concluiu *"não existe `HTML5Runtime_enabled` em lugar nenhum → o caminho não tem alavanca"* — **conclusão invertida**: a ausência do flag **é** o defeito, não prova de que não há alavanca | Fonte verificada por leitura direta, não pelo relato do subagente. Elo `parameters.config.<X>` → `configuration.<X>` provado por ida e volta (`mta.yaml:219-226` declara `mav-ctx-srv`+`ui5`, e eu os medi em `configuration.destinations`) |
| F14 | 2 | Info — **positivo** | As três dependências da assinatura estão declaradas (`mtx/sidecar/package.json`, presets `destinations`/`html5-host`/`html5-runtime` = true) e bindadas (`mta.yaml:124-126`). E **propagaram**: a credencial do binding do provider emite token no subdomínio do assinante (`customer-consumer-subaccount.authentication…/oauth/token` → **HTTP 200**, controle no provider também 200; `401 invalid_client` seria a falha) | O Passo 1 do runbook §8.3 está satisfeito — o canal `Local/Subscribed` tem como auto-detectar a business solution. Remove uma hipótese concorrente antes de mexer no cockpit | Teste prescrito pelo próprio runbook §8.3 Passo 1 |
| F15 | 2 | **Alta — risco de processo** | A restrição inviolável do operador ("nunca unsubscribe/subscribe, porque reseta role collection") tem uma **segunda porta não coberta pela redação**: o runbook §8.3 Passo 3 diz *"a role collection é recriada a cada recriação do canal"* e o Passo 4 diz *"A recriação do canal **derruba esta atribuição**"* | Recriar o canal destrói e recria `~mavctxengine_mavctxengine.role.viewer`. A persistência por usuário só vale se o **ID do canal for byte-idêntico** (`mavctxengine`) — e o campo autopreenche pelo título, então um ID digitado diferente perde todas as atribuições sem aviso e sem undo | Guardas obrigatórias entregues ao operador: registrar ID, nome da role collection e usuários atribuídos **antes**; preferir edição in-place; se recriar, ID byte-idêntico e refazer o Passo 4 |
| F9 | 2 | **Alta — corrige o F2** | O `sap.integration` do `businessapp` gerado **carrega sim** alavanca de URL: `{"navMode":"inplace","urlTemplateId":"urltemplate.fiori-ars-ng","urlTemplateParams":{"appId":"ctx-runs","query":{"fdcInfo":"/280457e6-….fdcCache_…/~240826191129+0000~/apps/ctx-runs/ui5AppInfo.json"}}}`. O F2 concluiu "a URL não vem do CDM" — **forte demais**: a URL do *componente* vem do `ui5AppInfo.json`, mas **quem manda o FLP buscá-lo, e por qual template, está no CDM** | A opção A3 do PLAN **não está morta**: existe alavanca (`urlTemplateId`). E, como `fdcInfo` e a URL do componente são ambos **relativos**, os dois resolvem contra a **Runtime Destination** — o que torna a Runtime Destination o ponto único que decide de qual host tudo é servido | Medido via `GET /applications/cdm/mavctxengine` com token do app-runtime. Corrige o escopo do F2, que fica válido só quanto à URL do componente |
| F10 | 2 | Info — **não é defeito** | O "6 de 7" tem causa benigna: o CDM traz **7 `businessapp`**, mas `ctx-launchpad` não é referenciado por nenhum `catalog`/`group`/`role`. Os catálogos expõem 5 + 1 = 6 | Correto por desenho — `ctx-launchpad` é o launchpad standalone; como tile dentro de outro launchpad não faria sentido. Nenhuma ação | CDM dissecado: `{"catalog":2,"group":2,"role":1,"businessapp":7}`; os 5 autorais vêm de `workzone/cdm.json` e o repositório **mescla** com os 7 gerados |
| F11 | 2 | Média | Medir o approuter **standalone** por `curl` sem sessão é **não-discriminante**: as 4 formas de URL (1, 2 e 3 segmentos + app técnico) devolvem a MESMA página de login de ~750 bytes, porque o catch-all `^/(.*)$ → static [xsuaa]` do `xs-app.json` central também exige autenticação | A hipótese A1 **não pode ser falsificada nem confirmada** sem navegador autenticado. O necessário está provado por leitura de código (sem `OWN_SAP_CLOUD_SERVICE` o GUID vira nome de business service); o **suficiente** exige sessão | Reforça o F6 e a Diretiva 8: a observação do operador é insubstituível, não conveniência |
| F7 | 1 | Média | A rota **sem prefixo** `mav-ctx-shell.cfapps.us10-001…` está VIVA no runtime, embora o `mta.yaml:84-94` declare só a curinga e documente que ela foi removida de propósito em 2026-08-10 (captura tenant vazio → OAuth indecifrável). Sobreviveu por `keep-existing-routes: true` (`mta.yaml:81`) | O deploy não converge o estado de rotas para o declarado: o arquivo diz uma coisa e o runtime tem outra. Fora desta frente, é armadilha para quem ler só o `mta.yaml` | Registrado como DT nova (`DT-CTX-SHELL-ROTA-ORFA-01`). Não é escopo desta entrega remover — a remoção mexe em roteamento do caminho padrão |
| F8 | 1 | **Alta — fork de desenho** | O site do Work Zone sob teste vive na subaccount do **PROVIDER** (`mav-context-engine-dev.launchpad…`), mas o `mav-ctx-shell` **não tem rota para o tenant provider**: as rotas vivas são `mav-ctx-shell…` (sem prefixo, órfã) e `customer-consumer-subaccount-mav-ctx-shell…` (assinante). `mav-context-engine-dev-mav-ctx-shell…` → **404 medido**. E o próprio `mta.yaml:91-92` documenta que, por desenho, **não existe entrada de UI do provider** num SaaS multitenant | A ETAPA 3 (apontar a Runtime Destination ao host do shell) **não tem host para onde apontar** no tenant onde o site está. Ou se mapeia uma rota do provider (contrariando a decisão de desenho, ainda que temporariamente), ou a medição decisiva muda para o site de um assinante | Levado ao operador como decisão — ver ETAPA 4 |
| F6 | 1 | Média | Medição de serving por `curl` sem sessão **não pode** provar entrega de conteúdo neste ambiente: toda rota que resolve termina em gate xsuaa. O `xs-app.json` do app técnico (extraído do ZIP) não declara `authenticationType`, então cai no default `xsuaa` | Qualquer prova de "o app carrega" exige navegador autenticado — reforça a Diretiva 8 e torna a observação do operador **insubstituível**, não uma conveniência | Incorporado às instruções da ETAPA 2/3 entregues ao operador |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-CTX-SHELL-ROTA-ORFA-01 | 1 | A rota `mav-ctx-shell.cfapps.us10-001.hana.ondemand.com` (sem prefixo de tenant) existe no runtime mas **não** no `mta.yaml`, que documenta em `:85-93` que ela foi removida em 2026-08-10 porque o `TENANT_HOST_PATTERN` captura vazio e o OAuth quebra de forma indecifrável. Sobrevive por `keep-existing-routes: true` (`mta.yaml:81`). **Gatilho para reabrir:** qualquer trabalho que toque roteamento ou onboarding de tenant no shell | Média | Remover a rota mexe no roteamento do caminho PADRÃO do produto, que está saudável — fora do escopo de uma frente de conveniência (P1). Registrada aqui para não se perder: quem ler só o `mta.yaml` conclui que ela não existe |
