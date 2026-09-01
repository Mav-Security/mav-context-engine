# PROMPT — Manutenção de Sistemas e Fontes no app `ctx-sources`

**Status (2026-08-28):** **Executado.** As 3 portas do DoD atravessadas: checklist verde (`npm run lint` exit 0 no shell, `lint:docs` exit 0 aqui), suíte verde e provada discriminadora (`test-verbos-runtime.js` 101 casos — 17 vermelhos contra o código quebrado; 6 mutações independentes derrubam a suíte), e **runtime executado**: os 8 passos percorridos em navegador com sessão de usuário Admin no app deployado, com estado restaurado ao original. Histórico do defeito de entrega abaixo — ele foi real, e está fechado na `§21` da RESOLVIDA.

**Status (2026-08-26):** parcial — **a entrega foi deployada INERTE e está sendo corrigida.** ETAPAs 0-7 foram executadas e declaradas verdes, mas a revisão adversarial provou, contra a fonte do UI5 1.136.21, que os 7 verbos estouram `TypeError` no primeiro clique: o `this` de uma ação custom do Fiori Elements é a **ExtensionAPI da página** (`FPMHelper-dbg.js:34`), não a view nem o módulo, e `getView` não existe em nenhuma das três ExtensionAPIs. Ver `DT-CTX-VERBOS-INERTES-01` (🔴 Alta). As portas que ficaram verdes (`check-verbos.js` estática + capturas que provam que o botão **renderiza**) não tocam o `this` de runtime. Move para `done/` só depois de: teste de runtime que **invoca** cada verbo com `bind(ExtensionAPI)` verde, rebuild, redeploy e os 8 passos na tela autenticada.

**Ref:** [PLAN_CTX_SOURCES_MANUTENCAO.md](PLAN_CTX_SOURCES_MANUTENCAO.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); molde da porta de escrita: `<shell>/apps/ctx-onboarding/webapp/service/Api.js:141-176` (`send` com retentativa única de CSRF) e `:96-120` (erro tipado a partir do envelope do CAP); tratamento de erro na tela: `<shell>/apps/shared/api-error.js:84` (`handle`); molde de guarda executável com self-test por mutação: `<shell>/tools/check-bootstrap.js`; molde de teste sem browser: `<shell>/tools/test-nav.js` (`carregarAmd`); contrato de erro: [00_Contrato_de_Erro.md §1.1](../../api/00_Contrato_de_Erro.md); [02_Ingestao_e_Fontes.md §7](../../api/02_Ingestao_e_Fontes.md) (linhas 99-100 já documentam `entity_has_children` e o desanexar por `PATCH` com sistema nulo); normas de tela: `<shell>/docs/qualidade-ui.md` §6, §7, §10.
**Pré-requisito:** Nenhum PROMPT anterior. O estado atual do app (anotações `UI.CreateHidden`/`UI.DeleteHidden`, `ext/lib/nav.js`, botão de voltar na moldura) é verificado na ETAPA 0 como baseline da working tree.
**Resultado:** um usuário com papel Admin, na tela do `ctx-sources` e sem sair dela, (a) cria, renomeia e exclui um sistema; (b) vincula e desvincula uma fonte de um sistema; (c) liga e desliga uma fonte; (d) altera a cadência de varredura. Um Viewer não vê nenhuma das sete ações. Toda recusa do backend aparece na tela com a `message` que o backend devolveu, e `PATCH /odata/v4/main/Sources(<id>)` com cadência válida persiste (`SELECT "scanEveryMinutes"` devolve o valor novo).

> `<shell>` = `../mav-context-engine-shell`, relativo à raiz deste repositório. Código e guardas desta entrega vivem lá; o par PLAN/PROMPT e a documentação de API vivem aqui.
>
> Categoria de criticidade: **simples / frontend puro** — nenhuma persistência, worker, máquina de estados ou contrato entre serviços muda; toda escrita atravessa guards que já existem em `srv/service.js`. Seção `ATALHO DE VALIDAÇÃO PROFUNDA` removida.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; a referência estrutural é `<shell>/apps/ctx-onboarding/webapp/service/Api.js:141-176` para a escrita, `<shell>/apps/ctx-sources/webapp/manifest.json:200-214` para o registro de ação custom (bloco `actions` do `SourcesList`), e `<shell>/tools/check-bootstrap.js` (`coletar()` faz I/O, `verificar()` é pura, `MUTACOES` prova que a guarda morde) para a guarda nova.
2. **Zero breaking changes** — O assistente `ctx-onboarding` não é tocado; as quatro anotações `UI.CreateHidden`/`UI.DeleteHidden` (`Sources` e `Systems`) **permanecem** — criar/excluir sistema entram só como ação custom, e criar/excluir fonte estão fora de escopo (PLAN §9.2). Ver ETAPA 3.4.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em 2026-08-26; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, guard do serviço, módulo `require()`ado ou arquivo do shell citado tem a existência verificada na ETAPA 0 (`grep`/`ls`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — Duas APIs do Fiori Elements V4 que este app **ainda não usa** entram como premissa a provar, não como certeza: (i) ação custom no cabeçalho da Object Page pela chave `content/header/actions` do target; (ii) ação de tabela com `"requiresSelection": true`, cujo handler recebe os contextos selecionados como segundo argumento. Provar no smoke da ETAPA 3 (`ui5 build` + app aberto: botão renderiza e o handler recebe contexto) antes de replicar na ETAPA 4. Shape diferente → **PARE** (§10.2).
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega. O que controla fluxo é o contrato do approuter no CSRF (`403` + header `x-csrf-token: Required` ⇒ uma retentativa), já codificado no molde `Api.js:163-167` — **copiar, não reimplementar**.
8. **Nenhum diálogo pede URL, client-secret ou token** (PLAN P1, ADR-0023). Critério de aceite de cada fragmento: se um campo de conexão aparecer, a etapa está errada.
9. **Uma linha por escrita, nunca lote** (PLAN R1): os guards de cadência leem `req.data.<campo>` direto e recusam INSERT/UPDATE em lote; nenhum diálogo envia array.
10. **Erro do backend vai para a tela como veio** (`qualidade-ui.md` §7): `write.js` não formata texto de erro — delega a `api-error.handle`, que já acrescenta a reação por classe (403/409/410). Nenhum handler chama `MessageBox` com texto próprio para erro de servidor.
11. **A UI esconde, o backend barra** (`qualidade-ui.md` §6): `"visible": "{= ${perm>/isAdmin} }"` em todas as sete ações é ornamento; a recusa real é o `@restrict` do serviço. Não duplicar checagem de papel no cliente.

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

O `ctx-sources` (Fiori Elements V4, OData V4, sem rascunho) hoje só lê: nenhuma chamada de escrita no código do app (`Component.js`, `controller/`, `ext/`); as cópias em `webapp/shared/` só leem. O backend já autoriza (`@restrict` com `grant: '*', to: 'Admin'` em `Systems` e `Sources`) e já guarda cada escrita nos `before` do serviço — nome de sistema único, faixa e piso de cadência por tier, XOR pull×push, cota do plano, integridade referencial no DELETE. O que falta é exclusivamente a tela: sete verbos, cada um uma ação custom com diálogo que escreve por `POST`/`PATCH`/`DELETE` através de **uma** porta (`ext/lib/write.js`), mais uma guarda executável que exige, para cada verbo prometido, handler no controller **e** registro no manifest **e** chave i18n — a lição de por que o requisito sumiu da primeira vez. Sem schema change, sem action nova, sem linha de `srv/`.

Dois fatos do ambiente que moldam a execução: o repo do shell **não tem histórico git** (a working tree é o baseline; a Porta 3 usa hash de arquivo, não `git diff`), e o `dist/` de cada app é o que é servido — toda alteração em `webapp/` só vale depois de `npm run build` no app.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-08-26. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Baseline da working tree do shell (substitui a checagem de integração na main)

O repo `<shell>` não tem commits (`git log` falha com "does not have any commits yet"); não há `main` contra a qual medir. O baseline é a working tree no início da execução:

```bash
cd <shell>
git log --oneline -1 2>&1 | head -1          # esperado: "fatal: ... does not have any commits yet"
npm run lint                                  # esperado: exit 0 — baseline verde antes de qualquer edição
node -e "const c=require('crypto'),f=require('fs');for(const p of ['apps/ctx-sources/webapp/manifest.json','apps/ctx-sources/webapp/annotations/annotations.xml','apps/ctx-sources/webapp/ext/controller/SourcesListExt.js','apps/ctx-sources/webapp/ext/controller/SystemsListExt.js'])console.log(c.createHash('md5').update(f.readFileSync(p)).digest('hex'),p)"
```

- Se `npm run lint` não sai 0 **antes** de editar: **ABORTAR** — a entrega não pode herdar vermelho.
- Guardar os quatro hashes na tabela de findings (F0): são a prova de "o que era" para a Porta 3.

### 0.2 Ancoragem no backend — os guards que o PLAN afirma existirem

```bash
# raiz deste repositório
grep -n "before(\['CREATE', 'UPDATE'\], Systems" srv/service.js      # → 363
grep -n "before(\['CREATE', 'UPDATE'\], Sources" srv/service.js      # → 487
grep -n "SCAN_FLOOR_MINUTES = 10" srv/service.js                     # → 91
grep -n "Math.max(SCAN_FLOOR_MINUTES, minScanMinutes)" srv/service.js # → 614
grep -n "before('DELETE', Systems\|before('DELETE', Sources" srv/service.js  # → 432 e 435
grep -n "after('CREATE', Sources" srv/service.js                     # → 646 (enfileira o 1º SCAN — criar fonte fica fora de escopo)
grep -n "function listSystemTypes\|function listSourceCandidates\|action checkSourceDestination" srv/service.cds  # → 385, 405, 422
grep -n "^entity Systems\|^entity Sources" db/schema.cds             # → 146 e 165
grep -c "draft.enabled\|StickySessionSupported" srv/service.cds db/schema.cds  # → 0 em cada (P4: sem rascunho)
grep -n "grant: '\*', to: 'Admin'" srv/service.cds                   # → ≥ 2 linhas (Systems e Sources)
```

- Qualquer linha divergente por deslocamento pequeno: atualizar a âncora no finding e seguir. Guard **ausente**: **ABORTAR** — P6 caiu.

### 0.3 Ancoragem no shell — cada recurso citado pelas etapas

```bash
cd <shell>
ls apps/ctx-sources/webapp/ext/lib/write.js 2>&1 | tail -1           # → "No such file" (é NOVO)
ls tools/check-verbos.js tools/test-write.js 2>&1 | grep -c "No such"  # → 2 (são NOVOS)
grep -n "UI.CreateHidden\|UI.DeleteHidden" apps/ctx-sources/webapp/annotations/annotations.xml  # → 4 linhas (143,144 em Sources; 303,304 em Systems)
grep -n '"actions"' apps/ctx-sources/webapp/manifest.json           # → 200 (SourcesList) e 267 (SystemsList)
grep -n '"visible": "{= ${perm>/isAdmin} }"' apps/ctx-sources/webapp/manifest.json  # → 206 (o padrão a replicar)
grep -n "isAdmin" apps/ctx-sources/webapp/Component.js               # → 4 linhas: 22 e 68 (comentários), 111 (`isAdmin: false`) e 121 (`isAdmin: oUser.is("Admin")`) — o modelo perm existe
grep -n "create: function\|patch: function\|remove: function\|callFunction: function" apps/ctx-onboarding/webapp/service/Api.js  # → 4 linhas (~242-262)
grep -n "handle: function\|init: function" apps/shared/api-error.js  # → 75, 84
grep -n "ctx-sources/shared/api-error" apps/ctx-sources/webapp/Component.js  # → ≥1 (o módulo já é carregado pelo app)
grep -rln "fetch(\|\.patch(\|\.remove(\|callAction" apps/ctx-sources/webapp --include=*.js | grep -v /dist/ | grep -v /shared/ | wc -l  # → 0 (confirma: nenhuma escrita no código do app; `webapp/shared/` é cópia sincronizada de `apps/shared/` e só lê — sem o filtro a contagem é 3)
grep -n "^action" apps/ctx-sources/webapp/i18n/i18n.properties       # → 3 chaves (73-75); as 7 novas ainda não existem
grep -c "^action" apps/ctx-sources/webapp/i18n/i18n_en.properties    # → 3
grep -n "check:front" package.json                                    # → 1 linha; a guarda nova entra nela
node tools/check-bootstrap.js | grep -c "self-test OK"                # → 1 (molde da guarda funciona)
```

- `write.js`, `check-verbos.js` ou `test-write.js` **já existindo**: PARE — alguém entregou parte disto fora do par.
- Contagem de `UI.*Hidden` ≠ 4: PARE — o estado das anotações difere do PLAN §4.5.

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado.

---

## ETAPA 1 — Porta única de escrita: `ext/lib/write.js` + teste (Complexidade: Média)

**Arquivos:** `<shell>/apps/ctx-sources/webapp/ext/lib/write.js` (novo), `<shell>/tools/test-write.js` (novo), `<shell>/package.json` (`check:front`).

Uma porta só para todo `POST`/`PATCH`/`DELETE` do app, no molde do `Api.js` do assistente — com a diferença de que aqui o erro **sempre** chega à tela pelo `api-error`.

### 1.1 `write.js`

Módulo AMD `ctx-sources/ext/lib/write` com dependências `["ctx-sources/shared/api-error"]`. Superfície mínima, todos devolvendo Promise:

- `create(sEntitySet, oData)` → `POST /odata/v4/main/<set>`
- `patch(sPath, oData)` → `PATCH /odata/v4/main/<path>` (ex.: `Sources(<guid>)`)
- `remove(sPath)` → `DELETE`
- `callFunction(sName)` → `GET /odata/v4/main/<name>()` (para `listSystemTypes()`)
- `falhou(oErr, mOpts)` → chama `ApiError.handle(oErr, mOpts)` e devolve `false` (para encadear no `catch`)

Copiar de `Api.js:96-176` — **literalmente, não reescrever**: `makeError`, `readBody`, `errorFrom`, `fetchToken`, `send` (com a retentativa única em `403` + `x-csrf-token: Required`, e `network_error` para rede muda). Base fixa `"/odata/v4/main/"` (o app roda só na superfície standalone e no Work Zone com o mesmo caminho relativo — mesmo motivo do `DEFAULT_BASE` do molde). Sem `initFromComponent`: este app não tem o caso de base alternativa do assistente.

O `code` e a `message` do envelope (`00_Contrato_de_Erro.md §1.1`) sobrevivem **intactos** no erro lançado (`oErr.error.code`, `oErr.error.message`) — é o que o `api-error.handle` mostra.

### 1.2 `tools/test-write.js`

Molde: `tools/test-nav.js` (`carregarAmd` injeta `window`/`fetch` como parâmetros — o módulo os captura no closure, então trocar global depois da carga não alcança). Casos, com `fetch` stubado devolvendo `Response`-likes (`{ ok, status, headers: { get }, text }`):

| ID | Caso | Prova |
|---|---|---|
| TW-1 | `create` faz `X-CSRF-Token: Fetch` **antes** do `POST` e reaproveita o token no `patch` seguinte | ordem das chamadas ao stub |
| TW-2 | `patch("Sources(abc)", {enabled:false})` → `PATCH /odata/v4/main/Sources(abc)` com body JSON e `Content-Type` | URL, método, headers |
| TW-3 | `remove` → `DELETE`, `204` devolve `null` | retorno |
| TW-4 | `403` com `x-csrf-token: required` → **uma** retentativa com token novo; segunda `403` **não** retenta | contagem de chamadas = 3 (Fetch, POST, Fetch+POST) |
| TW-5 | corpo `{ error: { code: "system_name_taken", message: "X" } }` com `409` → erro lançado tem `status 409`, `error.code === "system_name_taken"`, `error.message === "X"` **verbatim** | Diretiva 10 |
| TW-6 | `fetch` rejeita → erro `network_error` | Diretiva 7 do molde |
| TW-7 | `falhou(err)` chama `ApiError.handle` exatamente uma vez com o mesmo objeto e devolve `false` | stub do api-error |

Ligar em `package.json` → `check:front`: `&& node tools/test-write.js`.

### Validação da Etapa 1

**Estática:**

- [ ] `grep -c "function send\|function fetchToken\|function errorFrom" <shell>/apps/ctx-sources/webapp/ext/lib/write.js` → 3
- [ ] `grep -n "x-csrf-token" <shell>/apps/ctx-sources/webapp/ext/lib/write.js` → ≥ 2 (fetch do token + retentativa)
- [ ] `grep -c "MessageBox" <shell>/apps/ctx-sources/webapp/ext/lib/write.js` → 0 (erro é do `api-error`)
- [ ] `node --check <shell>/apps/ctx-sources/webapp/ext/lib/write.js` → exit 0
- [ ] `grep -c "test-write" <shell>/package.json` → 1

**Runtime:**

- [ ] Comando: `cd <shell> && node tools/test-write.js` → `── test-write ──` com 7 linhas `ok` e `OK — nenhum caso falhou.`, exit 0
- [ ] Mutação: remover a retentativa de CSRF (`if (!bRead && oRes.status === 403 ...`) → `TW-4` falha; restaurar e conferir hash md5 igual ao pré-mutação

**Após concluir:** documentar findings.

---

## ETAPA 2 — Guarda "verbo prometido × caminho de tela" (Complexidade: Média)

**Arquivos:** `<shell>/tools/check-verbos.js` (novo), `<shell>/package.json` (`check:front`).

Escrita **antes** dos verbos, de propósito (PLAN §8 passo 2): nas ETAPAs 3 e 4 ela acusa cada verbo que ainda falta e só fica verde quando os sete existem por inteiro. Um verbo "existe" quando três coisas batem — handler no controller, registro no manifest apontando para esse handler, chave i18n nos dois bundles.

### 2.1 Lista fechada de verbos (fonte: PLAN §4.2-4.3)

| verbo | handler | controller | chave i18n | onde aparece |
|---|---|---|---|---|
| criar sistema | `onNovoSistema` | `SystemsListExt.js` | `actionNewSystem` | toolbar `SystemsList` |
| renomear sistema | `onRenomearSistema` | `SystemsListExt.js` | `actionRenameSystem` | toolbar `SystemsList` (`requiresSelection`) + header `SystemObjectPage` |
| excluir sistema | `onExcluirSistema` | `SystemsListExt.js` | `actionDeleteSystem` | idem |
| vincular sistema | `onVincularSistema` | `SourcesListExt.js` | `actionLinkSystem` | header `SourceObjectPage` |
| desvincular sistema | `onDesvincularSistema` | `SourcesListExt.js` | `actionUnlinkSystem` | header `SourceObjectPage` |
| ligar/desligar fonte | `onAlternarAtiva` | `SourcesListExt.js` | `actionToggleEnabled` | header `SourceObjectPage` + toolbar `SourcesList` (`requiresSelection`) |
| editar cadência | `onEditarCadencia` | `SourcesListExt.js` | `actionEditCadence` | header `SourceObjectPage` |

### 2.2 `check-verbos.js`

Molde `check-bootstrap.js`: `coletar()` lê `manifest.json`, os dois controllers e os dois bundles; `verificar(m)` é pura e devolve problemas; `MUTACOES` prova que morde. Regras:

- R1 handler declarado: `grep` por `^\s*<handler>: function` no controller da tabela.
- R2 registrado: alguma ação do manifest tem `"press": "ctx-sources.ext.controller.<Controller>.<handler>"` — **arquivo:linha dos dois lados** no output quando falta (PLAN_GUIDE §3.11: mecanismo sem chamador é gap aberto).
- R3 i18n: a chave existe em `i18n.properties` **e** `i18n_en.properties`.
- R4 visibilidade: toda ação registrada para um verbo desta lista tem `"visible": "{= ${perm>/isAdmin} }"` (Diretiva 11).
- R5 anti-vacuidade: lista de verbos vazia ou controller ausente → falha.

Mensagem de falha nomeia o verbo, o lado que falta e o arquivo. Saída no contrato `[check-verbos] OK — 7 verbo(s) com handler + registro + i18n` / `FALHA — N problema(s)`.

| # | Mutação (reverter após cada) | Caso que TEM de falhar |
|---|---|---|
| M1 | apagar o handler `onNovoSistema` de uma cópia do controller | R1 nomeia "criar sistema" |
| M2 | apagar o bloco de ação correspondente do manifest | R2 nomeia "sem registro no manifest" |
| M3 | apagar `actionNewSystem` só do `i18n_en.properties` | R3 nomeia o bundle |
| M4 | trocar `visible` da ação por `true` | R4 |
| M5 | lista de verbos vazia | R5 |

Ligar em `package.json` → `check:front`: `&& node tools/check-verbos.js`.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "nome:" <shell>/tools/check-verbos.js` → ≥ 5 (as cinco mutações)
- [ ] `grep -c "check-verbos" <shell>/package.json` → 1

**Runtime:**

- [ ] Comando: `cd <shell> && node tools/check-verbos.js` → `[check-verbos] self-test OK — 5 mutações detectadas` seguido de `FALHA — 7 problema(s)` (os sete verbos ainda não existem: **este vermelho é o esperado agora** e vira verde na ETAPA 4), exit 1
- [ ] Nesta etapa `npm run lint` do shell fica vermelho por causa disto — registrar como F-esperado; não desligar a guarda para "passar".

**Após concluir:** documentar findings.

---

## ETAPA 3 — Verbos de `Systems`: criar, renomear, excluir (Complexidade: Alta)

**Arquivos:** `<shell>/apps/ctx-sources/webapp/ext/controller/SystemsListExt.js`, `<shell>/apps/ctx-sources/webapp/ext/fragment/SystemDialog.fragment.xml` (novo), `<shell>/apps/ctx-sources/webapp/manifest.json`, `<shell>/apps/ctx-sources/webapp/annotations/annotations.xml`, `<shell>/apps/ctx-sources/webapp/i18n/i18n.properties`, `i18n_en.properties`.

### 3.1 Diálogo `SystemDialog.fragment.xml`

Um fragmento para criar **e** renomear (mesmos campos, título diferente): `sap.m.Dialog` com `SimpleForm` — `name` (`Input`, obrigatório), `type` (`sap.m.Select`, itens vindos de `write.callFunction("listSystemTypes")` — `qualidade-ui.md` §10: escolha fechada nunca é texto livre), `description` (`TextArea`). Sem campo de conexão (Diretiva 8). Modelo local `JSONModel` com `{ ID, name, type, description }`. Botões: confirmar (`type="Emphasized"`) e cancelar. Diálogo **fica aberto** em erro (o `api-error` mostra a recusa e o usuário corrige — TC-M-10 do PLAN).

### 3.2 Handlers em `SystemsListExt.js`

- `onNovoSistema()` — abre o diálogo vazio; confirmar → `write.create("Systems", {name, type, description})` → `this.refresh()` → fecha → `ApiError.ok(i18n)`; erro → `write.falhou(err)`.
- `onRenomearSistema(oCtx, aSelected)` — contexto vem da seleção da tabela (Diretiva 6-ii) ou do cabeçalho da Object Page (Diretiva 6-i); abre com os dados; confirmar → `write.patch("Systems(" + ID + ")", {name, description})` (só os campos do diálogo — nunca `type`, que não se edita depois de criado). `system_name_taken` chega pelo `api-error` como veio (TC-M-6).
- `onExcluirSistema(oCtx, aSelected)` — `MessageBox.confirm` com o nome; confirmar → `write.remove("Systems(" + ID + ")")` → `this.refresh()`. `entity_has_children` (409) chega com a lista de bloqueadores formatada pelo backend; o `api-error` mostra e a tela oferece a alternativa em texto i18n neutro (`hintDeleteSystemBlocked`: "desanexe ou exclua as fontes antes") — **sem** reescrever a `message` (Diretiva 10).

`this.refresh()` da API de extensão do FE é o que reflete a escrita na tabela (PLAN §3.3).

### 3.3 Registro no manifest

- `SystemsList` → `controlConfiguration/@com.sap.vocabularies.UI.v1.LineItem/actions`: `ctxNewSystem` (sem seleção), `ctxRenameSystem` e `ctxDeleteSystem` com `"requiresSelection": true`; todos com `"visible": "{= ${perm>/isAdmin} }"` e `"press"` apontando para `ctx-sources.ext.controller.SystemsListExt.<handler>`.
- `SystemObjectPage` → `options/settings/content/header/actions`: `ctxRenameSystem` e `ctxDeleteSystem` (Diretiva 6-i — **provar no smoke desta etapa**).

### 3.4 Anotações — as quatro `UI.*Hidden` PERMANECEM

Manter `UI.CreateHidden` e `UI.DeleteHidden` em `MainService.Systems` (`annotations.xml:303-304`) **e** em `MainService.Sources` (`:143-144`). Criar e excluir sistema são entregues **exclusivamente** pelos verbos custom desta etapa. Motivo, em uma linha: o "Criar" padrão do Fiori Elements abre o fluxo genérico de criação, que sem rascunho não tem destino — é o defeito que originou as anotações; e um "Excluir" padrão ao lado do custom seria dois botões para o mesmo ato. Atualizar o comentário do bloco em `annotations.xml` para dizer isso (hoje ele diz que sairiam "quando a manutenção entrar").

Isto diverge do PLAN §4.5, que previa a retirada por verbo. É finding, não re-decisão: a ETAPA 5 registra a nota de fecho no PLAN.

### 3.5 i18n (pt e en)

`actionNewSystem`, `actionRenameSystem`, `actionDeleteSystem`, `dlgSystemTitleNew`, `dlgSystemTitleRename`, `fieldSystemNameLabel` (reaproveitar `fieldSystemName` se já houver), `confirmDeleteSystem` (com `{0}` = nome), `hintDeleteSystemBlocked`, `msgSystemSaved`, `msgSystemDeleted`. Paridade exata nos dois bundles (`check-i18n` reprova).

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "onNovoSistema: function\|onRenomearSistema: function\|onExcluirSistema: function" <shell>/apps/ctx-sources/webapp/ext/controller/SystemsListExt.js` → 3
- [ ] `grep -c "SystemsListExt.on" <shell>/apps/ctx-sources/webapp/manifest.json` → ≥ 5 (3 na lista + 2 no header)
- [ ] `grep -c "requiresSelection" <shell>/apps/ctx-sources/webapp/manifest.json` → ≥ 2
- [ ] `grep -n "UI.CreateHidden\|UI.DeleteHidden" <shell>/apps/ctx-sources/webapp/annotations/annotations.xml` → 4 linhas (permanecem — ver 3.4); `grep -c "quando a manutenção entrar" <shell>/apps/ctx-sources/webapp/annotations/annotations.xml` → 0 (comentário atualizado)
- [ ] `grep -nE '\{=.*\b(and|or|not)\b' <shell>/apps/ctx-sources/webapp/ext/fragment/SystemDialog.fragment.xml` → 0 (§6.8)
- [ ] `cd <shell>/apps/ctx-sources && npm run build` → `Build succeeded`; `cd <shell> && node tools/check-i18n.js` → OK; `node tools/check-verbos.js` → acusa **exatamente 4** verbos faltando (os de `Sources`)

**Runtime:**

- [ ] Comando (smoke que prova a Diretiva 6): `cd <shell> && npm run build` (mtar) e deploy — ou, sem CF, `DT-VALIDATION-RUNTIME-PENDING-01` com: (1) `cf deploy mta_archives/mav-ctx-shell_1.0.0.mtar -f` + abrir `/ctx-sources/#/Systems`; (2) output esperado: botão "Novo sistema" visível para Admin; criar `Teste F7 <hora>` com tipo `IAS` → linha aparece **sem** recarregar; renomear via seleção → `PATCH .../Systems(<id>)` **200** na aba Network e o nome novo na tabela; renomear para nome já existente → diálogo permanece aberto e a mensagem exibida contém "already exists" / "já existe" (texto do backend, `code` = `system_name_taken` no corpo da resposta 409); abrir a Object Page de um sistema → botões Renomear/Excluir no cabeçalho; (3) bloqueador: login CF.
- [ ] Viewer: mesma tela sem nenhum dos três botões (TC-M-9).

**Após concluir:** documentar findings (inclusive a nota de fecho do 3.4 no PLAN).

---

## ETAPA 4 — Verbos de `Sources`: vincular/desvincular, ligar/desligar, cadência (Complexidade: Alta)

**Arquivos:** `<shell>/apps/ctx-sources/webapp/ext/controller/SourcesListExt.js`, `<shell>/apps/ctx-sources/webapp/ext/fragment/SourceSystemDialog.fragment.xml` (novo), `SourceCadenceDialog.fragment.xml` (novo), `<shell>/apps/ctx-sources/webapp/manifest.json`, `i18n.properties`, `i18n_en.properties`.

### 4.1 `onVincularSistema` / `onDesvincularSistema`

- Vincular: diálogo `SourceSystemDialog` com um `sap.m.Select` alimentado por `GET Systems?$select=ID,name&$orderby=name` via `write` (leitura pelo mesmo módulo, `send("GET")` já existe no molde). Confirmar → `write.patch("Sources(" + ID + ")", { system_ID: <guid> })`.
- Desvincular: `MessageBox.confirm` → `write.patch("Sources(" + ID + ")", { system_ID: null })` — é a forma que `02_Ingestao_e_Fontes.md:100` já documenta; fonte sem sistema é estado legítimo (P2), a tela **não** avisa como se fosse problema.

### 4.2 `onAlternarAtiva`

Sem diálogo: lê `enabled` do contexto e faz `write.patch(..., { enabled: !atual })`. Ao **desligar**, `MessageToast` com `msgSourceDisabledNextWindow`: desligar impede a **próxima** janela, não aborta a varredura em curso (PLAN C2) — é a única "explicação" que a tela acrescenta, e é sobre comportamento, não sobre erro.

### 4.3 `onEditarCadencia`

Diálogo `SourceCadenceDialog`: `scanEveryMinutes` (`StepInput`, mínimo 10, máximo 1440), `scanOverlapMinutes`, `scanLookbackMinutes` — só os campos de janela; nunca `scanWatermarkTo`/`apiBudgetRefillAt` (computados). Texto de ajuda = `helpScanEveryMinutes` já existente ("o seu plano pode exigir um intervalo maior; se exigir, a tela avisa qual é") — o piso real vem no `cadence_below_floor` do backend, com o `floor` calculado, e é mostrado como veio (TC-M-7). Confirmar → `write.patch("Sources(" + ID + ")", { scanEveryMinutes, scanOverlapMinutes, scanLookbackMinutes })` — só esses três campos (PLAN C1: colunas disjuntas das que o worker escreve).

### 4.4 Registro no manifest

- `SourceObjectPage` → `content/header/actions`: `ctxLinkSystem`, `ctxUnlinkSystem`, `ctxToggleEnabled`, `ctxEditCadence` (padrão provado na ETAPA 3).
- `SourcesList` → `actions`: `ctxToggleEnabled` com `"requiresSelection": true` (ligar/desligar em lote **não**: o handler processa **um** contexto — Diretiva 9; com mais de um selecionado, `MessageToast` `msgSelectOne`).
- Todos com `"visible": "{= ${perm>/isAdmin} }"`.

### 4.5 i18n (pt e en)

`actionLinkSystem`, `actionUnlinkSystem`, `actionToggleEnabled` (texto dinâmico: `actionEnable`/`actionDisable` conforme o estado), `actionEditCadence`, `dlgLinkSystemTitle`, `dlgCadenceTitle`, `confirmUnlinkSystem`, `msgSourceDisabledNextWindow`, `msgSourceSaved`, `msgSelectOne`.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -c "onVincularSistema: function\|onDesvincularSistema: function\|onAlternarAtiva: function\|onEditarCadencia: function" <shell>/apps/ctx-sources/webapp/ext/controller/SourcesListExt.js` → 4
- [ ] `grep -c "scanWatermarkTo\|apiBudgetRefillAt" <shell>/apps/ctx-sources/webapp/ext/fragment/SourceCadenceDialog.fragment.xml` → 0 (computados ficam fora)
- [ ] `grep -rn "fetch(\|\.patch(\|\.remove(\|\.create(" <shell>/apps/ctx-sources/webapp/ext/ --include=*.js | grep -v "ext/lib/write.js" | wc -l` → 0 (porta única — toda escrita passa por `write.js`; nos controllers só `write.<verbo>`)
- [ ] `grep -rn "MessageBox.error\|MessageBox.warning" <shell>/apps/ctx-sources/webapp/ext/controller/` → 0 (erro de servidor é do `api-error`, Diretiva 10)
- [ ] `cd <shell> && node tools/check-verbos.js` → `[check-verbos] OK — 7 verbo(s) com handler + registro + i18n`, exit 0
- [ ] `cd <shell> && npm run lint` → exit 0 (baseline restaurado: `check-verbos`, `check-i18n`, `check-deps` e `test-write` verdes)

**Runtime (cadeia de observação do PLAN §5, verbo cadência):**

- [ ] Comando: deploy (ou `DT-VALIDATION-RUNTIME-PENDING-02` com os três campos) → na Object Page da fonte `Central_Audit_Log_Service`: Cadência → 45 → confirmar. Output esperado: (1) aba Network: `PATCH /odata/v4/main/Sources(b59223c1-…)` **200** com body `{"scanEveryMinutes":45,…}`; (2) recarregar → "Ler a cada (minutos)" mostra `45`; (3) SQL bruto no container do tenant (receita do runbook DEV_HANA_FREE): `SELECT "scanEveryMinutes" FROM "mav.context.Sources" WHERE "ID"='b59223c1-83d0-4778-9446-e8ad9f5b654b'` → `45`; (4) cadência `5` → diálogo permanece aberto, mensagem contém o piso que o backend calculou (`code` = `cadence_below_floor`, corpo 400); restaurar para `120` ao final.
- [ ] Desligar a fonte → `PATCH` 200 com `{"enabled":false}` e toast "próxima janela"; religar.
- [ ] Desvincular → `PATCH` 200 com `{"system_ID":null}`; a coluna "Sistema" fica vazia **sem** erro; vincular de volta ao `BTP do cliente (prova F7)`.
- [ ] Viewer: nenhum dos botões (TC-M-9). Assistente: criar um sistema + fonte pelo wizard continua funcionando (TC-M-11).

**Após concluir:** documentar findings.

---

## ETAPA 5 — Documentação de API (Complexidade: Baixa)

**Arquivos:** `docs/api/02_Ingestao_e_Fontes.md` (§7 ou nova subseção).

Nenhum endpoint, action ou parâmetro é **introduzido** por este PROMPT (§6.3 não exige coleção nova): o que muda é que a manutenção de `Systems`/`Sources` passa a existir por tela. Acrescentar uma subseção curta — "Manutenção de sistemas e fontes" — dizendo que a escrita é CRUD direto guardado (`cap-backend.md` §1 item 8), listando os sete verbos com o método/campo de cada um (`PATCH Sources(<id>) { system_ID: null }` desvincula; `{ enabled }` liga/desliga; `{ scanEveryMinutes, scanOverlapMinutes, scanLookbackMinutes }` cadência; `POST/PATCH/DELETE Systems`), e apontando os erros já tabelados no §7 (`system_name_taken`, `cadence_below_floor`, `entity_has_children`). Nota de fecho no PLAN (§4.5, conforme ETAPA 3.4).

### Validação da Etapa 5

**Estática:**

- [ ] `grep -n "Manutenção de sistemas e fontes" docs/api/02_Ingestao_e_Fontes.md` → 1
- [ ] `grep -c "system_ID: null\|system_ID\": null" docs/api/02_Ingestao_e_Fontes.md` → ≥ 1
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação; nenhum caminho de código.

---

## ETAPA 6 — Validação consolidada (Complexidade: Baixa)

**Arquivos:** somente execução.

Registrar o baseline **antes** de atribuir qualquer falha a esta entrega — só contam regressões introduzidas aqui.

**Runtime (obrigatória):**

- [ ] `cd <shell> && npm run lint` → exit 0, com `[check-verbos] OK — 7 verbo(s)…`, `[check-i18n] OK`, `test-write` 7 ok
- [ ] `cd <shell> && for a in apps/ctx-*/; do (cd $a && npm run build); done` → 7 × `Build succeeded`
- [ ] Raiz deste repositório: `npm test` → `55 suíte(s): 55 pass` (ou o baseline medido na ETAPA 0 + 0 regressão); `npm run lint:docs` → exit 0
- [ ] Hash dos quatro arquivos da ETAPA 0.1 **mudou** (prova de que a entrega tocou o que dizia que tocaria) — anotar na tabela
- [ ] Comando impossível no ambiente do executor → `DT-VALIDATION-RUNTIME-PENDING-<NN>` (comando + output esperado + bloqueador de arquivamento)

---

## ETAPA 7 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/debt/DIVIDAS_REPRESADAS.md` (se houver DT represada), `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN associado.

> Última etapa, sempre. **Operações git (commit/branch/push/PR/merge) NUNCA são etapa** — são exclusivas do operador humano; o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 7.1 Dívidas resolvidas/descartadas por este PROMPT

- [ ] `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`: nova seção **dedicada a este PROMPT** (nunca misturar dívidas de PROMPTs distintos) com status final (`Resolvida`/`Descartada por decisão`), data, origem com link relativo, resolução técnica em 2-3 linhas; + marco de execução com contagens de teste. Não há DT pré-existente para o resíduo do §9.2 do PLAN_CTX_UI_WORKZONE — a seção registra o resíduo como fechado **por este par**, com link para `done/PLAN_CTX_UI_WORKZONE.md`.
- [ ] `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`: **REMOVER** a linha/seção da dívida fechada (o histórico vive só na RESOLVIDA); atualizar contagens e índice.
- [ ] `docs/debt/DIVIDAS_PENDENTES.md`: **REMOVER** a linha da dívida fechada; se a DT estava represada, remover também a entrada da `docs/debt/DIVIDAS_REPRESADAS.md` e o marcador `[⏸️ represada]` da CONSOLIDADA.

### 7.2 Dívidas novas residuais criadas por este PROMPT

- [ ] `DT-CTX-PUSH-SOURCE-UI-01` (Média) — fonte no regime **push** não é criável por tela: o assistente só oferece destinations e nenhum app chama `regeneratePushCredential`, enquanto o catálogo anuncia `S4HANA`/`S4_EVENTS` como disponível (PLAN §9.2 "fora de escopo"). Gatilho: primeiro cliente com eventos S/4 habilitados. Adicionar em `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, em seção dedicada, com PROMPT de origem, arquivo afetado (`ctx-onboarding`), gatilho e prioridade.
- [ ] Adicionar a linha correspondente em `docs/debt/DIVIDAS_PENDENTES.md`, na faixa de severidade correta — DT nasce nos dois registries no mesmo ato.
- [ ] Toda `DT-VALIDATION-RUNTIME-PENDING-<NN>` aberta nas ETAPAs 3-4 e ainda não executada pelo operador: **bloqueia o 7.3**.

### 7.3 Arquivamento do par (somente com as 3 portas do DoD atravessadas — checklist verde, suíte verde, runtime executado sem `DT-VALIDATION-RUNTIME-PENDING` ativa — e registries sincronizados)

- [ ] Mover PROMPT **e** PLAN de `docs/work/` para `docs/work/done/`:

  ```bash
  mv docs/work/PROMPT_CTX_SOURCES_MANUTENCAO.md docs/work/done/
  mv docs/work/PLAN_CTX_SOURCES_MANUTENCAO.md   docs/work/done/
  ```

- [ ] Atualizar links cruzados: `grep -rln "work/PROMPT_CTX_SOURCES_MANUTENCAO\|work/PLAN_CTX_SOURCES_MANUTENCAO" docs/ srv/ test/ | grep -v "/done/"` — para cada hit, trocar o caminho antigo por `docs/work/done/<arquivo>.md`.
- [ ] DoD parcial (fase adiada, validação operacional pendente, dívida crítica bloqueando)? **NÃO mover** — nota no cabeçalho: `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`

### Validação da Etapa 7

- [ ] `grep -r "DT-CTX-PUSH-SOURCE-UI-01" docs/debt/DIVIDAS_PENDENTES.md` → 1 **e** `grep -c "DT-CTX-PUSH-SOURCE-UI-01" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥ 1
- [ ] `grep -c "PROMPT_CTX_SOURCES_MANUTENCAO" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥ 1 (seção dedicada + marco)
- [ ] `ls docs/work/PROMPT_CTX_SOURCES_MANUTENCAO.md` → não existe; `ls docs/work/done/PROMPT_CTX_SOURCES_MANUTENCAO.md docs/work/done/PLAN_CTX_SOURCES_MANUTENCAO.md` → presentes
- [ ] `grep -rln "work/PROMPT_CTX_SOURCES_MANUTENCAO" docs/ | grep -v "/done/"` → 0 links quebrados
- [ ] `npm run gen:index && npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador) — baseline por hash, guards do backend, âncoras do shell | Baixa | somente leitura |
| 1 | Porta única de escrita `write.js` + `test-write.js` (7 casos, 1 mutação) | Média | `ext/lib/write.js`, `tools/test-write.js`, `package.json` |
| 2 | Guarda `check-verbos.js` (handler + manifest + i18n + visibilidade; 5 mutações) — nasce vermelha de propósito | Média | `tools/check-verbos.js`, `package.json` |
| 3 | Verbos de `Systems` (criar, renomear, excluir) + prova das duas APIs do FE (Diretiva 6) | Alta | `SystemsListExt.js`, `SystemDialog.fragment.xml`, `manifest.json`, `annotations.xml`, i18n |
| 4 | Verbos de `Sources` (vincular/desvincular, ligar/desligar, cadência) — guarda fica verde | Alta | `SourcesListExt.js`, 2 fragmentos, `manifest.json`, i18n |
| 5 | Doc de API: subseção "Manutenção de sistemas e fontes" + nota de fecho no PLAN | Baixa | `docs/api/02_Ingestao_e_Fontes.md`, PLAN |
| 6 | Validação consolidada (lint do shell, 7 builds, `npm test` aqui, hashes) | Baixa | somente execução |
| 7 | Sync de registries de dívida + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7. A ETAPA 5 é independente das 3-4 e pode ser feita em paralelo; 3 precede 4 porque prova as duas APIs do FE que a 4 replica.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F0 | 0 | Info | Repo do shell sem histórico git — baseline é a working tree; hashes md5 dos 4 arquivos-alvo na ETAPA 0: `manifest.json` `c16271cc…`, `annotations.xml` `ec0928a7…`, `SourcesListExt.js` `05a8412e…`, `SystemsListExt.js` `abc51bf7…`. As 24 âncoras do PROMPT casaram | Porta 3 não pode usar `git diff`; usa hash | Os 4 hashes conferidos como **alterados** na ETAPA 6 — a entrega tocou exatamente os arquivos previstos |
| F1 | 1 | Info | O PROMPT prevê `test-write.js` com **7 casos**; a execução entregou **8** (TW-1..TW-8) — o caso extra separa "erro do servidor chega verbatim" de "erro de rede vira mensagem própria", que a redação juntava | Nenhum — cobertura maior que a prevista | Contagem do PROMPT deixada como estava; a suíte é a fonte de verdade |
| F2 | 3 | Info | As quatro anotações `UI.CreateHidden`/`UI.DeleteHidden` **permaneceram**, como manda a Diretiva 2 — criar/excluir sistema entram só como ação custom. Registrado em nota de fecho no `PLAN_CTX_SOURCES_MANUTENCAO.md §4.5` | Confirma que a entrega não abriu o CRUD genérico do FE por acidente | — |
| F3 | 2 | Baixa | O PROMPT prevê que `check-verbos.js` nasça vermelha com **7 problemas**; nasceu com **28** — a guarda cobra as **4 pernas** de cada verbo (handler, registro no manifest, i18n nos dois bundles, visibilidade), então 7 verbos ausentes = 28 pernas ausentes | Nenhum no resultado; a previsão do PROMPT é que estava errada | Guarda mantida como está: 28 é o número correto para o desenho de 4 pernas |
| F4 | 7 | Baixa | O PROMPT nomeia a DT de runtime como `DT-VALIDATION-RUNTIME-PENDING-01`; `-01` a `-06` já estão tomadas nos registries | Colisão de identificador em dois registros ativos se seguido ao pé da letra | Aberta como **`-07`**, o próximo livre |
| F5 | 4 | Baixa | O PROMPT sugere passar `{hint}` a `api-error.handle`; a função só aceita `{onConflict}` (`<shell>/apps/shared/api-error.js:84`) — o `hint` seria **silenciosamente ignorado**, e a tela mostraria o conflito sem dizer o que fazer a seguir | Orientação prometida ao usuário nunca apareceria, sem erro nenhum | Implementado via `onConflict`, que exibe o `MessageToast` **depois** que a caixa fecha |
| F6 | 7 | Info | O item 7.1 manda registrar o resíduo do §9.2 como fechado na RESOLVIDA, enquanto 7.2/7.3 mantêm uma `DT-VALIDATION-RUNTIME-PENDING` aberta sobre o mesmo código | Risco de a entrada da RESOLVIDA afirmar mais do que foi observado | A §21 chegou a ser escrita e foi **retirada** no mesmo dia (ver F7): o resíduo não estava fechado |
| **F7** | **3-4** | **🔴 Crítico** | **A entrega foi deployada INERTE.** O `this` de uma ação custom do FE é a **ExtensionAPI da página** — `sap/fe/core/helpers/FPMHelper-dbg.js:34` faz `loadedModule[method].bind(extensionAPI)(...args)` — e `getView` **não existe** em `core/ExtensionAPI`, `templates/ListReport/ExtensionAPI` nem `templates/ObjectPage/ExtensionAPI` (sondados membro a membro na 1.136.21; a view fica no privado `_view`, `core/ExtensionAPI-dbg.js:55`). Três camadas quebradas: `i18n(oScope)` estoura no 1º clique dos 7 verbos; `this._ctxRecarregar`/`this._ctxAbrirDialogoSistema` são `undefined` — e `_ctxRecarregar` roda **depois** da escrita bem-sucedida, virando caixa de erro para operação que deu certo; `Fragment.load({controller: that})` passa a ExtensionAPI como controller e os 3 diálogos abrem com Salvar/Cancelar mortos | Os 7 botões aparecem e não fazem nada; em "Vincular" o `TypeError` vira caixa vermelha com texto cru de JS em inglês, contra `qualidade-ui.md §7` | `DT-CTX-VERBOS-INERTES-01` (🔴 Alta). Correção em curso + a mecânica que faltava (dublê estrito da ExtensionAPI + teste que **invoca** cada verbo com `bind`) |
| **F8** | **2-6** | **🔴 Crítico (de método)** | **As portas ficaram verdes sem tocar o defeito.** `check-verbos.js` é **estática** (handler existe, registro no manifest, chave i18n, visibilidade) e `test-write.js` exercita só o `write.js` — nenhuma das duas avalia o `this` de runtime. As capturas de laboratório provaram que os botões **renderizam**; nenhuma **clicou**. O caminho certo já estava no repo o tempo todo: `apps/ctx-runs/webapp/ext/ExtractionActions.js`, módulo irmão já deployado, usa `oExtensionAPI.getModel("i18n")` (`:49`), `getBindingContext()` (`:87`), `refresh()` (`:76`), `addDependent()` (`:250`) e nunca `getView` | Uma entrega inteira declarada pronta e deployada quebrada, com 3 portas "verdes" | Teste de runtime que invoca com `bind(dublê estrito)` + `check-verbos` R2/R3 endurecidas (o registro tem de estar no galho **certo** do manifest; o botão tem de **usar** a chave i18n) |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-CTX-PUSH-SOURCE-UI-01 | 7 | Fonte push (S/4 via Event Mesh) não é criável por tela: assistente só oferece destinations; nenhum app chama `regeneratePushCredential`. Gatilho: primeiro cliente com eventos S/4 habilitados. | Média | Fora de escopo declarado no PLAN §9.2; exige PLAN próprio sobre o assistente |
| DT-VALIDATION-RUNTIME-PENDING-07 | 3-4, 6 | Os 7 verbos sem observação contra o backend real, em tela autenticada. Código coberto por mecanismo (`test-write.js` 8 casos + mutação do CSRF; `check-verbos.js` 4 pernas × 7 verbos; guards com suíte no backend 55/55) e 4 telas medidas em pixel no laboratório com UI5 1.136.21 real. **Bloqueador:** a tela exige login de usuário no navegador. Os 8 passos e o output esperado de cada um estão na CONSOLIDADA §16. | Média | **Bloqueia o arquivamento do par** (PROMPT_GUIDE §7). Caminho NOVO — a exceção da `-04` não se aplica |
