# PLAN — Manutenção de Sistemas e Fontes no app `ctx-sources`

**TL;DR:** O app `ctx-sources` hoje só lê: nasceu sem nenhum caminho de escrita, embora o PLAN_CTX_UI_WORKZONE §9.2 tenha prometido CRUD de `Systems`, vínculo fonte↔sistema, enable/disable e cadência. Este PLAN entrega esses verbos como **ações custom com diálogo, escrevendo por CRUD OData direto** — sem schema change, sem action nova e sem tocar nos guards, que já existem e já valem. Resultado observável: um Admin cria, renomeia e exclui sistema, vincula e desvincula fonte, liga/desliga fonte e muda cadência, tudo pela tela, e cada recusa do backend chega como mensagem na tela.

**Status:** Executado
**Dependências:** `docs/standards/cap-backend.md` §1 item 8 (escrita é CRUD guardado; action só com semântica própria) · ADR-0023 (destination na subaccount do assinante) · ADR-0027 (Systems como âncora lógica opcional) · resíduo do §9.2 do `done/PLAN_CTX_UI_WORKZONE.md`
**Escopo:** App UI5 | Docs — **sem Schema, sem Service, sem Worker**
**Arquivos afetados:**
- `<shell>/apps/ctx-sources/webapp/manifest.json` — registrar as ações custom nos alvos de lista e de Object Page
- `<shell>/apps/ctx-sources/webapp/ext/controller/SystemsListExt.js` — handlers de criar/renomear/excluir sistema
- `<shell>/apps/ctx-sources/webapp/ext/controller/SourcesListExt.js` — handlers de vincular/desvincular, ligar/desligar e cadência
- `<shell>/apps/ctx-sources/webapp/ext/lib/write.js` — **NOVO**: a única porta de escrita do app (CRUD OData + tratamento de erro de negócio)
- `<shell>/apps/ctx-sources/webapp/ext/fragment/*.fragment.xml` — **NOVOS**: os diálogos
- `<shell>/apps/ctx-sources/webapp/annotations/annotations.xml` — remover `UI.CreateHidden`/`UI.DeleteHidden` quando o verbo correspondente entrar
- `<shell>/apps/ctx-sources/webapp/i18n/i18n.properties` e `i18n_en.properties` — rótulos, ajudas e mensagens
- `<shell>/tools/check-*.js` — guarda que exige um caminho de tela por verbo prometido
- `docs/api/02_Ingestao_e_Fontes.md` — documentar que a manutenção é por CRUD guardado

> `<shell>` = repositório `mav-context-engine-shell`.

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | A **conexão** (URL, credencial) não tem tela no produto — é destination na subaccount do assinante (ADR-0023). | Nenhum diálogo deste PLAN pede URL, client-secret ou token. O campo de conexão é escolha entre destinations que `listSourceCandidates` (`srv/service.cds:405`) devolve. |
| P2 | `Systems` é âncora **lógica e opcional** de fontes (ADR-0027). | Fonte sem sistema é estado legítimo e permanente: "desvincular" é operação de primeira classe, não erro a evitar. |
| P3 | Escrita de entidade é **CRUD direto guardado**; action só com semântica própria (`cap-backend.md` §1 item 8). | Nenhuma action nova no serviço. Os diálogos fazem POST/PATCH/DELETE e atravessam os guards existentes. |
| P4 | O modelo **não** tem rascunho do protocolo, e não vai ter neste PLAN. | Sem `Editar` nativo do Fiori Elements: cada verbo é ação custom com diálogo próprio. Ligar rascunho mudaria a identidade do recurso e quebraria o assistente, que endereça por identidade simples. |
| P5 | O **assistente** (`ctx-onboarding`) é o nascimento da fonte; o `ctx-sources` é a **manutenção**. | Este PLAN não duplica o fluxo de conexão do assistente. "Conectar um sistema" continua navegando para lá. |
| P6 | O backend **já autoriza e já guarda** estas escritas. | Nenhuma linha de `srv/`. Ver §2 e §3.2 para a evidência. |

---

## 1. Contexto

**Estado atual.** O `ctx-sources` não tem uma única chamada de escrita: uma varredura por `fetch(`, `.create(`, `.patch(`, `.remove(` e `callAction` em `apps/ctx-sources/webapp/**` (fora de `dist/`) devolve zero. Os dois módulos de extensão só navegam, e o próprio comentário de `ext/controller/SourcesListExt.js` declara que "NENHUMA delas muda dado". Em todo o shell, o único código que escreve em `Sources`/`Systems` é o `ctx-onboarding/webapp/controller/Wizard.controller.js`.

**O problema.** Entre "a fonte nasceu no assistente" e "a fonte vive para sempre" não existe tela. Trocar o intervalo de varredura, desligar uma fonte temporariamente, renomear um sistema, desanexar uma fonte de um sistema — nada disso é possível pelo produto; só por chamada direta à API. O §9.2 do `done/PLAN_CTX_UI_WORKZONE.md` prometeu exatamente esses verbos para este app, e a coluna "Não faz" da mesma linha exclui **apenas** criar/editar destination. É resíduo, não decisão.

A prova de que o vazio não foi escolhido está no backend: existe guard de UPDATE que recusa renomear um sistema para um nome já usado (`srv/service.js:363`, rejeição em `:376`, `:389` e `:396`) — uma recusa que **nenhuma tela pode provocar hoje**. Ninguém escreve guarda para caminho que decidiu não existir.

**Objetivo verificável.** Ao fim deste PLAN, um usuário com papel Admin consegue, pela tela do `ctx-sources` e sem sair dela: (a) criar, renomear e excluir um sistema; (b) vincular e desvincular uma fonte de um sistema; (c) ligar e desligar uma fonte; (d) alterar a cadência de varredura de uma fonte. Um usuário Viewer não vê nenhuma dessas ações. Toda recusa do backend aparece como mensagem legível na tela, com o texto que o próprio backend enviou.

---

## 2. Modelo de dados

**Sem schema change.** `Systems` (`db/schema.cds:146`) e `Sources` (`db/schema.cds:165`) já existem, já são graváveis pelo papel Admin e já têm todos os guards de negócio. Este PLAN não cria, não altera e não remove nenhuma entidade, coluna ou índice.

Recursos usados, todos **EXISTENTES**:

| Recurso | Onde | Papel neste PLAN |
|---|---|---|
| `Systems` | `db/schema.cds:146` | alvo de criar/renomear/excluir |
| `Sources` | `db/schema.cds:165` | alvo de vincular/desvincular, ligar/desligar, cadência |
| `listSystemTypes()` | `srv/service.cds:385` | alimenta o campo "Tipo" do diálogo de sistema |
| `listSourceCandidates()` | `srv/service.cds:405` | alimenta escolha de destination (P1) — usado só se a criação de fonte entrar em escopo futuro |
| `checkSourceDestination()` | `srv/service.cds:422` | sonda de conexão — fora de escopo aqui, citado para não ser reinventado |

---

## 3. Arquitetura — decisões

### 3.1 Escrita por CRUD direto, com a regra onde ela já está

Os diálogos escrevem por `POST`/`PATCH`/`DELETE` nas coleções `Systems` e `Sources`. É o que o §1 item 8 do standard de backend determina, e aqui ele é literal: **os guards já existem e já cobrem exatamente estas escritas.**

| Guard existente | Onde | O que recusa |
|---|---|---|
| `before(['CREATE','UPDATE'], Systems)` | `srv/service.js:363` | nome duplicado (normalizado, ignora caixa e espaços) |
| `before(['CREATE','UPDATE'], Sources)` | `srv/service.js:487` | cadência fora da faixa, XOR pull×push, cota do plano, destination já usada |
| piso de cadência por tier | `srv/service.js:614` | `Math.max(SCAN_FLOOR_MINUTES, minScanMinutes)` — o piso absoluto é 10 (`:91`) e o plano do tenant pode elevá-lo |
| `before('DELETE', Systems)` / `Sources` | `srv/service.js:432` e `:435` | exclusão com filhos (integridade referencial) |

Um PATCH vindo do diálogo passa **pelos mesmos** interceptadores que qualquer outro caminho de escrita. Não há regra nova a escrever no backend, e não há regra a duplicar no cliente.

### 3.2 Uma porta de escrita só, no app

Todo write do app passa por `ext/lib/write.js` — módulo novo, no molde de `ctx-onboarding/webapp/service/Api.js`, que é o caminho já provado em produção. Ele concentra: montagem da URL, CSRF (resolvido pelo approuter), e a tradução do erro de negócio do backend em mensagem de tela.

**Por quê uma porta só:** o erro de negócio deste produto vem com estrutura própria (código + texto já formatado, ver `docs/api/00_Contrato_de_Erro.md`). Espalhar o tratamento por seis handlers produziria seis interpretações do mesmo contrato — que é como uma tela passa a mentir sobre por que a escrita falhou.

### 3.3 Refresh explícito depois de escrever

Escrita por `fetch` não avisa o binding do Fiori Elements. Cada handler chama o refresh do binding da tabela/página após sucesso.

**Alternativa considerada:** usar `ODataListBinding.create()` do próprio binding, que reflete sozinho na tabela. Rejeitada como padrão único porque só cobre criação — `PATCH` e `DELETE` continuariam precisando de refresh explícito, e duas mecânicas de escrita no mesmo app é pior que uma com refresh manual. Fica registrado como otimização possível para o verbo "criar sistema", se a lista piscar demais.

### 3.4 Alternativas rejeitadas

- **Actions de ciclo de vida no serviço** (`upsertSystem`, `setSourceEnabled`, …). Rejeitada pelo §1 item 8 do standard: são edições de campo, sem semântica que o CRUD não expresse. Além do custo (5 actions + handlers + suíte + doc), uma action que escrevesse no armazenamento por baixo **não dispararia** os guards de `:363`/`:487`; para dispará-los ela teria de delegar ao próprio serviço — isto é, ser um invólucro de PATCH.
- **Rascunho do protocolo** nas duas entidades. Rejeitada por P4: muda a identidade do recurso para composta, e o assistente endereça `Sources(<id>)` por identidade simples — ligar rascunho **quebra a única porta de criação existente**.
- **Sessão sticky.** Rejeitada: é padrão de outro runtime; o framework reconhece o modelo mas quem mantém a sessão é o servidor, e prende o usuário a uma instância durante a edição — o que colide com serviço multitenant atrás de approuter e com restage.

### 3.5 Corrida — caminho novo alcançando linhas de caminho existente

Os diálogos escrevem em linhas de `Sources` que o worker também escreve. A tabela abaixo é obrigatória (PLAN_GUIDE §3.9) e fecha o que acontece em cada encontro.

| # | Caminho A (tela) | Caminho B (worker) | Encontro | Resolução |
|---|---|---|---|---|
| C1 | PATCH `scanEveryMinutes` | escreve `scanWatermarkTo` no fecho da janela | colunas **disjuntas** na mesma linha | Nenhuma perda: o PATCH envia só os campos do diálogo. Teste TC-M-C1. |
| C2 | PATCH `enabled=false` | está no meio de uma varredura já iniciada | a varredura em curso termina | Aceito e declarado na tela: desligar impede a **próxima** janela, não aborta a atual. Teste TC-M-C2. |
| C3 | DELETE de fonte | job pendente referencia a fonte | guard de integridade recusa | O backend recusa em `srv/service.js:435`; a tela mostra o motivo e oferece "desligar" como alternativa. Teste TC-M-C3. |
| C4 | dois Admins renomeiam o mesmo sistema | — | segundo PATCH chega depois | Último a escrever vence; se o nome colidir, o guard de `:363` recusa o segundo. Sem trava otimista: renomear é reversível e a colisão já é recusada. Teste TC-M-C4. |

---

## 4. Implementação

### 4.1 `ext/lib/write.js` — NOVO

Módulo com a superfície mínima: `create(colecao, corpo)`, `patch(caminho, corpo)`, `remove(caminho)` e `mensagemDeErro(resposta)`. Molde: `ctx-onboarding/webapp/service/Api.js`. A diferença é que `mensagemDeErro` é obrigatória aqui — o app precisa mostrar o texto do backend, não um genérico.

### 4.2 `SystemsListExt.js` — três verbos

`onNovoSistema` (diálogo com `name`, `type` de `listSystemTypes()`, `description`), `onRenomearSistema` (PATCH só de `name`/`description`), `onExcluirSistema` (confirmação + DELETE, com a mensagem de filhos tratada).

### 4.3 `SourcesListExt.js` — três verbos

`onVincularSistema` / `onDesvincularSistema` (PATCH em `system_ID`, `null` para desvincular — P2), `onAlternarAtiva` (PATCH em `enabled`), `onEditarCadencia` (diálogo com `scanEveryMinutes` e os campos de janela, com a ajuda dizendo que o plano pode exigir intervalo maior).

### 4.4 Visibilidade

Toda ação: `"visible": "{= ${perm>/isAdmin} }"`, no molde já usado no `manifest.json` do app. O modelo `perm` já existe (`webapp/shared/user-scopes.js`) e nasce fechado.

### 4.5 Retirada das anotações de esconder

`annotations.xml` hoje traz `UI.CreateHidden` e `UI.DeleteHidden` em `Sources` e `Systems`, porque as ações padrão apareciam sem destino. Cada uma sai **junto com** a entrada do verbo correspondente — nunca antes.

> **Nota de fecho (execução, 2026-08-26): as quatro anotações PERMANECEM.** A execução constatou que a premissa desta seção não se sustenta: o "Criar" padrão do Fiori Elements abre o fluxo genérico de criação, que sem rascunho não tem destino — é exatamente o defeito que originou as anotações, e retirá-lo devolveria o botão morto à tela. Um "Excluir" padrão ao lado do custom seria dois botões para o mesmo ato. Criar/renomear/excluir sistema foram entregues **só** como ação custom, com diálogo próprio; criar/excluir fonte seguem fora de escopo (§9.2). Registrado como finding F2 no `PROMPT_CTX_SOURCES_MANUTENCAO.md`.

---

## 5. Testes

| ID | Tipo | O que prova |
|---|---|---|
| TC-M-1 | happy | Admin cria sistema com tipo do catálogo; a lista mostra o novo sistema sem recarregar a página |
| TC-M-2 | happy | Admin renomeia sistema; o novo nome aparece na coluna "Sistema" da lista de fontes |
| TC-M-3 | happy | Admin vincula fonte a sistema e depois desvincula; fonte sem sistema permanece na lista (P2) |
| TC-M-4 | happy | Admin desliga e religa uma fonte; a coluna "Ativa" reflete |
| TC-M-5 | happy | Admin altera cadência para valor válido; o valor persiste |
| TC-M-6 | guard | nome de sistema duplicado → tela mostra o texto de `system_name_taken`, e o registro não muda |
| TC-M-7 | guard | cadência abaixo do piso → tela mostra o piso **que o backend calculou**, não um número cravado na tela |
| TC-M-8 | guard | excluir sistema com fontes → tela mostra os bloqueadores e oferece alternativa |
| TC-M-9 | guard | usuário Viewer não vê nenhuma das seis ações |
| TC-M-10 | fallback | backend fora do ar durante o PATCH → diálogo permanece aberto com o erro, sem perder o que foi digitado |
| TC-M-11 | retrocompat | o assistente continua criando sistema e fonte como antes (nada neste PLAN altera o caminho dele) |
| TC-M-C1..C4 | corrida | os quatro encontros da tabela §3.5 |

**Cadeia de observação** (PLAN_GUIDE §3.8) para o verbo cadência, que tem efeito persistente:

1. tela: diálogo aceita e fecha;
2. rede: `PATCH /odata/v4/main/Sources(<id>)` responde 200 com o corpo alterado;
3. SQL bruto: `SELECT "scanEveryMinutes" FROM "mav.context.Sources" WHERE "ID" = '<id>'` devolve o valor novo;
4. efeito: a próxima janela de varredura usa o intervalo novo.

---

## 6. Riscos

| # | Risco | Mitigação |
|---|---|---|
| R1 | Escrita em lote esbarra em guard que lê `req.data.<campo>` direto | Nenhum diálogo escreve em lote: uma linha por vez. Declarado no §4 e coberto por TC-M-1..5. |
| R2 | `after('CREATE', Sources)` (`srv/service.js:646`) enfileira a primeira varredura na hora | Criar fonte está **fora de escopo** deste PLAN (nasce no assistente, P5). Se entrar depois, a tela precisa avisar — registrar como pré-condição do PLAN futuro. |
| R3 | Seis handlers interpretando o contrato de erro de formas diferentes | Porta única `write.js` (§3.2); checklist exige que nenhum handler formate erro por conta própria. |
| R4 | Tirar `UI.*Hidden` cedo demais reabre botão sem destino | §4.5: a retirada é por verbo, atada à entrada dele; checklist verifica o par. |
| R5 | Mais fragmentos custom = mais superfície de UI para manter | Custo já aceito na decisão de não usar rascunho (P4); mitigado por reaproveitar um único diálogo de confirmação. |

---

## 7. Checklist

Cada item é verificável por comando. **Todo verbo prometido tem de ter um caminho de tela nomeado** — foi por não exigir isso que o requisito sumiu da primeira vez; checklist que só nega (`grep → 0`) não fecha requisito que afirma.

- [ ] `grep -n "onNovoSistema\|onRenomearSistema\|onExcluirSistema" <shell>/apps/ctx-sources/webapp/ext/controller/SystemsListExt.js` → 3 handlers
- [ ] `grep -n "onVincularSistema\|onDesvincularSistema\|onAlternarAtiva\|onEditarCadencia" <shell>/apps/ctx-sources/webapp/ext/controller/SourcesListExt.js` → 4 handlers
- [ ] cada um dos 7 handlers aparece no `manifest.json` como ação registrada (guarda: handler órfão não vira botão, botão órfão quebra no clique) — **arquivo:linha dos dois lados**
- [ ] `grep -c "visible" <shell>/apps/ctx-sources/webapp/manifest.json` cobre as 7 ações com `${perm>/isAdmin}`
- [ ] `grep -rn "fetch(\|\.patch(\|\.remove(" <shell>/apps/ctx-sources/webapp/ext/` → toda ocorrência dentro de `ext/lib/write.js`
- [ ] nenhum handler monta texto de erro: `grep -rn "MessageBox" <shell>/apps/ctx-sources/webapp/ext/controller/` usa só a mensagem devolvida por `write.js`
- [ ] `UI.CreateHidden`/`UI.DeleteHidden` restantes correspondem exatamente aos verbos ainda não entregues
- [ ] `npm run lint` no shell → exit 0, incluindo a guarda nova de "verbo prometido × caminho de tela"
- [ ] `npm run lint:docs` no backend → exit 0

---

## 8. Ordem de execução

1. `ext/lib/write.js` + testes da porta de escrita (sem tela ainda).
2. Guarda "verbo prometido × caminho de tela" em `<shell>/tools/`, ligada ao `npm run lint` — **antes** dos verbos, para que ela acuse cada um que faltar.
3. Verbos de `Systems`: criar, renomear, excluir (+ retirar `UI.CreateHidden`/`UI.DeleteHidden` de `Systems`).
4. Verbos de `Sources`: vincular/desvincular, ligar/desligar, cadência.
5. i18n pt e en das seis telas e das mensagens.
6. `docs/api/02_Ingestao_e_Fontes.md`: registrar que a manutenção é CRUD guardado, apontando `cap-backend.md` §1 item 8.

---

## 9. Frontend — app UI5

### 9.1 Posicionamento

| Campo | Valor |
|---|---|
| **Shell** | `mav-context-engine-shell` (superfície do assinante) |
| **Justificativa** | público é o Admin do tenant, o dado é do tenant, e o app que já mostra fontes e sistemas é este |
| **Serviços consumidos** | `/odata/v4/main/Systems`, `/odata/v4/main/Sources`, `listSystemTypes()` |
| **Roles** | Admin para escrever; Viewer continua vendo tudo em leitura |
| **App de referência** | `ctx-onboarding` para a porta de escrita; o próprio `ctx-sources` para o registro de ação custom |

### 9.2 Escopo do app

Faz: criar/renomear/excluir sistema; vincular/desvincular fonte↔sistema; ligar/desligar fonte; alterar cadência.

**Fora de escopo:**

- **Criar fonte** — vive no assistente `ctx-onboarding` (P5); depende de `listSourceCandidates` + sonda de destination, que são o fluxo de nascimento.
- **Criar/editar destination** — vive no cockpit BTP do assinante (ADR-0023, P1).
- **Fonte no regime push** — o assistente só oferece destinations, e fonte push não tem destination; a lacuna é real e precisa de PLAN próprio.

### 9.3 Integração com backend

Escrita por CRUD OData direto nas duas coleções, com CSRF resolvido pelo approuter. Erro de negócio chega pelo contrato de `docs/api/00_Contrato_de_Erro.md` e é exibido como veio.

### 9.4 UX

```
Sistemas                                   [ + Novo sistema ]
┌──────────────────────────────────────────────────────────┐
│ Nome              Tipo             Descrição      ⋮      │
│ BTP do cliente    BTP_SUBACCOUNT   Prova F7    [Renomear]│
│                                                [Excluir ]│
└──────────────────────────────────────────────────────────┘

Fonte (Object Page)                    [ Ligar/Desligar ] [ Cadência ]
  Conexão (destination): Central_Audit_Log_Service
  Sistema: BTP do cliente          [ Vincular ] [ Desvincular ]
```

Botões de escrita só aparecem para Admin. O diálogo de cadência mostra a faixa aceita e diz que o plano pode exigir intervalo maior — sem cravar o número, que é calculado pelo backend.
