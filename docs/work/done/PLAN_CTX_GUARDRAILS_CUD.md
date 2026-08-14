# PLAN — Guard-rails de CREATE/UPDATE/DELETE no backend (unique→409 global, payload estrito, integridade referencial)

**TL;DR:** Fechar os três guard-rails de escrita que o health-check MCE×Sentinel de 2026-08-10/11 (`../temp/healthcheck-mce-vs-sentinel/` — fora do repositório, docs 03/06/07) confirmou ausentes: (G1) hook global que converte violação de UNIQUE/PK do banco em 409 tipado — hoje é 500 cru fora de duas actions; (G3) payload estrito que rejeita campo desconhecido com 400 nomeando o campo — mandatório no próprio standard e inexistente no código; (G4) integridade referencial em DELETE dirigida por lista canônica de arestas — hoje `DELETE Systems/Sources/Rules` produz órfãos em silêncio. De carona na mesma região: (G2) decisão registrada sobre constraint real de `Systems.name`/`Sources.destinationName` (requer ADR — §3.2), (G5) fim do deep-delete da trilha de download (DT-CTX-TRILHA-COMPOSITION-01) e (G6) validação de escrita de `notificationChannel`. Padrão de referência: `sentinel/srv/lib/duplicate-guard.js`, `strict-payload-guard.js`, `referential-integrity.js` — por harvest (cópia adaptada), nunca import.
**Status:** Executado *(aprovado em 2026-08-14 junto com a aceitação do [ADR-0030](../../architecture/adr/ADR-0030-unicidade-de-identificadores-naturais-constraint-x-politica.md) que o §3.2 exigia; executado e validado no mesmo dia)*

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-08-14 (nota de fecho)
>
> **Entregue e provado:** os seis guard-rails. **G1** — hook `this.on('error')` converte violação de UNIQUE/PK em `409 entity_duplicate_key` (`srv/service.js`), sem tocar os 409 específicos. **G2** — `destinationName` persistido com trim + `@assert.unique` de ENTIDADE (`db/schema.cds:151`), fechando o TOCTOU. **G3** — reescopado por medição (ver abaixo): a recusa nativa do CAP ganha o `code` do produto. **G4** — mapa canônico de 15 arestas + 5 Compositions deliberadas (`srv/lib/referential-integrity.js`), com bloqueio contado, limpeza de operacional e anulação de fila terminal **na tx do request**. **G5** — as duas Compositions da trilha viraram Association: deep-delete morto (fecha a `DT-CTX-TRILHA-COMPOSITION-01`). **G6** — `notificationChannel` validado contra o enum. Bateria: **TC-GRD-1..12+8b** (13 casos de comportamento) e **TC-GRD-13/13b/13c/13d/14/14b** (6 casos dirigidos pelo CSN). Suíte completa: **28 suítes, 28 pass, 0 fail, 0 skip** (baseline 26). Quatro portões do CI verdes. Mutações **M-GRD-1..4** todas discriminadoras, com revert conferido por hash — a M-GRD-2 é a mais eloquente: sem a aresta `Events.source_ID` no mapa, o `DELETE` da fonte **é aceito** e o órfão nasce. Diff de DDL: **uma única linha** (`CONSTRAINT mav_context_Sources_destination UNIQUE`), provando que G5 é mudança semântica sem migração. Pré-condição de dados da constraint conferida no DEV: **0 duplicatas**.
>
> **O que a execução ensinou sobre ESTE PLAN:**
> 1. **A premissa central do G3 era falsa, e o PLAN a herdou do próprio standard.** O §1.1 (e o `cap-backend.md §5.1`, com código de exemplo) afirmavam que o CAP descarta campo desconhecido em silêncio. Medido no cds 10.0.5: ele **recusa** — raiz de CREATE e de UPDATE, dentro de Composition e em chave com forma de anotação. O guard planejado teria nascido inerte, com TC-GRD-4/5/6 passando por causa do framework e a mutação "desligar o guard" continuando verde. **Regra que fica:** premissa sobre comportamento de framework que sustenta uma ETAPA inteira entra na ETAPA 0 como probe, não como afirmação — e o standard do repo não é fonte confiável para isso (foi ele que propagou o erro). O G3 virou conversão: o que faltava mesmo era o `code`, porque a recusa nativa vem sem ele e os clientes roteiam por `code`.
> 2. **O `on('error')` alcança também os `req.reject` tipados.** O §3.5 hesitava entre "o hook não é invocado" e "o discriminador protege". É a segunda: medido, um `cadence_below_floor` atravessa o hook. O desenho estava certo por acidente — a proteção real é o discriminador **numérico**, e é só isso. **Regra que fica:** hook global de erro começa por discriminador estreito e não-textual, e o teste **proibitivo** que prova que o erro vizinho passa intacto é obrigatório, não opcional.
> 3. **O §3.3 acertou em decidir por classe.** As 15 arestas caíram em quatro modos sem exceção casuística, e o teste dirigido pelo CSN provou que o mapa cobre o schema **e** que o schema cobre o mapa (13d pega entrada fantasma — o inverso que o PLAN não previa e que vale tanto quanto).
> 4. **A via "sem acesso" do §8/etapa 0 funcionou como projetada.** Sem o CF, a constraint entrou com a dúvida registrada como DT bloqueadora de arquivamento; com o CF, a dúvida fechou em minutos. Decidir o desfecho **antes** de saber qual seria evitou tanto a paralisia quanto a entrega otimista.
> 5. **Cuidado com o próprio instrumento de medição.** A 1ª versão do script de contagem deu **falso verde** ("0 linhas") com **0 containers consultados**: o contador não distinguia "zero duplicatas" de "zero porque falhou". **Regra que fica:** todo veredito automatizado precisa provar que **mediu** — contador de sucesso separado do contador de achados.
>
> **Sucessor:** nenhum PLAN novo. Resíduos com dono já existente: `DT-CTX-SOURCE-UNIQUE-INERTE-01` (o TOCTOU fechou aqui; o resíduo do rito é do [PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md) C4) e `DT-CTX-I18N-BACKEND-01` (as 3 mensagens novas entram no inventário dela). `DT-CTX-STRICT-ACTIONS-01` **não** nasceu: a probe mostrou que o CAP já protege actions.
**Dependências:** Nenhuma bloqueante. **Requer ADR novo (unicidade de `Systems.name`/`Sources.destinationName`: constraint × política) antes de Status: Planejado** — §3.2; o número é o **próximo livre no ato da criação** (a varredura inclui `archived/`, e há outro ADR da mesma onda em [PLAN_CTX_I18N_BACKEND](../PLAN_CTX_I18N_BACKEND.md) disputando o mesmo número), slug sugerido `unicidade-de-identificadores-naturais-constraint-x-politica`. **Ordem na onda:** executar **depois** de [PLAN_CTX_MANUTENCAO_NORMAS](PLAN_CTX_MANUTENCAO_NORMAS.md) (que reescreve a `DT-CTX-SOURCE-UNIQUE-INERTE-01` ao resíduo — §0.1) e **antes** de [PLAN_CTX_OCP_MOTOR](../PLAN_CTX_OCP_MOTOR.md) (que declara o G6 como pré-requisito), [PLAN_CTX_I18N_BACKEND](../PLAN_CTX_I18N_BACKEND.md) (bundles precisam do conjunto final de `MESSAGES`) e [PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md) (mede o estado pós-entrega uma vez só). Referências: [ADR-0020](../../architecture/adr/ADR-0020-validacao-em-duas-camadas-sem-qas.md) (norma 3 — contrato medido), [ADR-0024](../../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md), [ADR-0027](../../architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md), [cap-backend.md §5](../../standards/cap-backend.md). Nota: o ESLint de [PLAN_CTX_QUALIDADE_ESTATICA](PLAN_CTX_QUALIDADE_ESTATICA.md) (primeiro da onda, **executado em 2026-08-14**) já está no CI e ajuda a pegar a classe de bug destes guards, mas não bloqueia este PLAN.
**Escopo:** Schema (1 constraint condicionada ao ADR; 2 Composition→Association) | Service (hook de erro, guards de DELETE, payload estrito, validação de enum) | Docs (contrato de erro, API, registries de DT). **Sem** worker novo e **sem** UI.
**Arquivos afetados:**
- `db/schema.cds` — G2: constraint de entidade em `Sources.destinationName` (condicionada ao ADR §3.2); G5: `Extractions.objects` (:602) e `ObjectRegistry.accesses` (:629) de Composition → Association
- `srv/lib/errors.js` — implementação das **3 chaves que o contrato de erro já reserva** (`entity_duplicate_key`, `entity_has_children`, `payload_property_unknown` — `docs/api/00_Contrato_de_Erro.md:112,117,118`) + builders + `entityLabelFromDbError()`. Nenhum nome novo é inventado: o preâmbulo do §6 do contrato manda "reutilize antes de criar chave nova"
- `srv/service.js` — G1: hook `this.on('error')`; G4: `before DELETE` de `Systems`/`Sources` + extensão dos de `Rules`/`RuleMatrices`; G6: validação de `notificationChannel`; G2: trim persistido de `destinationName`
- `srv/lib/referential-integrity.js` — **NOVO**: mapa canônico de arestas + `findBlockers`/`rejectBlockedDeletion`/`cleanupOperationalRows`
- `srv/lib/strict-payload.js` — **NOVO**: guard de campo desconhecido, registrado dinamicamente nas entidades graváveis
- `test/integration/test-cud-guardrails.js` — **NOVO**: TC-GRD-1..TC-GRD-12 (runtime dos guards)
- `test/lib/test-referential-map.js` — **NOVO**: teste dirigido pelo CSN — aresta nova sem classificação = FAIL (molde R4 do Sentinel)
- `docs/api/00_Contrato_de_Erro.md`, `docs/api/01_Motor_de_Regras.md`, `docs/api/02_Ingestao_e_Fontes.md` + coleção `docs/api/requests` — as 3 chaves do §6 passam de **reservadas** a **implementadas** (com o emissor nomeado), §6.2 permanece válida, e o comportamento 409/400 de DELETE/CREATE entra nos docs de API
- `docs/debt/DIVIDAS_PENDENTES.md` + `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` — fecho da DT-CTX-TRILHA-COMPOSITION-01 e atualização do resíduo da DT-CTX-SOURCE-UNIQUE-INERTE-01 (§0.1; sincronização na etapa final)

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Harvest seletivo = cópia adaptada, nunca import cross-repo** ([PLAN_CTX_MASTER §1.5](../PLAN_CTX_MASTER.md)) | `sentinel/srv/lib/duplicate-guard.js:106-191`, `strict-payload-guard.js`, `referential-integrity.js:27-99`, `org-integrity-guards.js:28`, `test/lib/test-referential-integrity.js` são **leitura obrigatória** da execução; nada deles é requerido/importado — o grep de import cross-repo continua 0 |
| P2 | **Invariante 8 / ADR-0014**: container HDI por assinante é a fronteira; não existe discriminador de tenant | Nenhum guard novo adiciona filtro de tenant; os SELECTs de bloqueio enxergam só o container do request |
| P3 | **Regra de ouro do health-check**: gap fechado exige guarda **E** call site **E** teste discriminador na mesma entrega (invariante 11 — nada entra ativo sem consumidor) | Cada G* entra com registro no service + teste que falha sem o mecanismo; checklist §7 exige arquivo:linha dos dois lados |
| P4 | **Mensagens novas no padrão rico do `errors.js`** (params via `interpolate` + remediação na frase; `field_invalid_value` `errors.js:34` como molde) | 3 chaves novas com placeholder e conserto sugerido; contrato de erro (`docs/api/00_Contrato_de_Erro.md`) atualizado na mesma janela (PLAN_GUIDE §5.2) |
| P5 | **Default de DELETE de pai com filhas = BLOQUEIO com contagem** ([cap-backend.md](../../standards/cap-backend.md) §5.4: "rejeitam com 409 nomeando o bloqueador"); cascade/anulação só deliberados e classificados por aresta | A tabela canônica §3.3 classifica TODA aresta; modo não-bloqueio exige justificativa na própria linha |
| P6 | **Decisão estrutural não se decide em PLAN**: constraint DDL de unicidade é contrato de banco duradouro | §3.2 analisa as opções e registra **"requer ADR novo antes de Status: Planejado"** — o PLAN recomenda, o ADR decide |
| P7 | **Contrato externo é medido, nunca suposto** (ADR-0020 norma 3; o shape do erro do driver já foi medido contra HANA real — `errors.js:168-196`) | A execução abre com probe do hook `this.on('error')` no cds 10 (mecanismo A/B da §3.1 já decidido para os dois resultados); shape novo de driver → atualizar `isUniqueViolation` E o teste anti-bit-rot TC-F2-3b |

### 0.1 Correção de premissa herdada — `DT-CTX-SOURCE-UNIQUE-INERTE-01`

A DT (`docs/debt/DIVIDAS_PENDENTES.md`, 🔴 Alta) afirma que o `@assert.unique` de `Sources.destinationName` é inerte **e** que "não há guarda em código". **Metade não se verifica hoje:**

- a anotação **já não existe** no schema — `grep -n "assert.unique" db/schema.cds` devolve `:153` (que é **comentário** explicando a ausência) e as 4 reais: `:224` (`RuleMatrices.name`), `:325` (`MatrixNotificationTargets`), `:400` (`Events`), `:469` (`Findings`);
- a **guarda de service existe**: `recusaDestinationRepetida` (`srv/service.js:353`), registrada no `before` de `Sources` (`:383-395`).

O furo remanescente é **só** a janela TOCTOU documentada in-loco em `srv/service.js:288-295` (dois CREATEs concorrentes passam os dois pré-checks e gravam duplicata sem erro) — é ela, e só ela, que o G2 fecha. A reescrita da entrada da DT ao resíduo real é de [PLAN_CTX_MANUTENCAO_NORMAS](PLAN_CTX_MANUTENCAO_NORMAS.md), que roda **antes** deste PLAN; o rito de fecho nos registries é de [PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md), último da onda. Este PLAN entrega (ou não, conforme o ADR §3.2) o mecanismo e registra o desfecho técnico na entrada — não move a entrada entre registries.

---

## 1. Contexto

### 1.1 Estado atual

- **Conversão unique→409 é por caminho, não global.** O discriminador `isUniqueViolation` existe, casa por código numérico e tem o contrato medido contra HANA real documentado in-loco (`srv/lib/errors.js:190-196`; comentário do contrato `:168-189`) e teste anti-bit-rot que provoca o erro REAL do driver (TC-F2-3b, `test/integration/test-rule-motor.js:254-274`). Mas só três call sites o usam: `srv/service.js:647` (publicação de regra → `rule_version_conflict`), `srv/lib/pack-sync.js:215` (publicação de matriz → `matrix_version_conflict`) e `srv/lib/classifier.js:293` (dedup de Findings — engole, por desenho). Nenhum hook de service existe (`grep "on('error'" srv/` → só o listener pg de `platform-reader.js:38`).
- **4 constraints reais no DDL** — `RuleMatrices.name` (`db/schema.cds:224`), `MatrixNotificationTargets (matrix,address)` (`:325`), `Events (source,nativeEventId,payloadHash)` (`:400`), `Findings (event,rule,matrix)` (`:469`). Violação por CREATE OData fora das actions cobertas → **500 cru**.
- **`Systems.name` e `Sources.destinationName` não têm constraint** — unicidade é "política de service" declarada no schema (`db/schema.cds:135-138` e `:152-154`) com pré-check em JS (`srv/service.js:296-331` Systems; `recusaDestinationRepetida` `:353-381`, registrada em `:383-395`) e janela TOCTOU documentada como limite conhecido (`:288-295`): dois CREATEs concorrentes = duplicata silenciosa, nem 409 nem 500. É o resíduo real da `DT-CTX-SOURCE-UNIQUE-INERTE-01` (🔴 Alta, `docs/debt/DIVIDAS_PENDENTES.md`) — cuja redação herdada está corrigida na §0.1.
- **Payload estrito não existe** — o próprio standard o exige com código de exemplo (`docs/standards/cap-backend.md:127-139` §5.1; anti-padrão `:243`; checklist `:263`) e confirma que o CAP descarta campo desconhecido em silêncio (`:129`). `grep -rn "payload_property_unknown\|extraneous\|assertKnownFields" srv/` → **0** (a chave está reservada no contrato de erro `:112` e nunca foi implementada). Lacuna **sem DT registrada** — ver R8.
- **DELETE sem integridade referencial** — `Systems` e `Sources` não têm handler de DELETE nenhum (grep completo em `service.js`; os handlers existentes de escrita param em `:296` e `:383`). `Rules` (`service.js:507-530`) e `RuleMatrices` (`:1028-1033`) protegem só conteúdo managed/baseline. A mitigação real é **acidental**: as filhas são `@readonly` (`srv/service.cds:90-147`) — o risco vem dos pais graváveis (`Systems :37`, `Sources :45`, `Rules :53`, `RuleMatrices :70`, com `grant '*'` para Admin).
- **Trilha de download em Composition** — `Extractions.objects` (`db/schema.cds:602`) e `ObjectRegistry.accesses` (`:629`): DELETE futuro apagaria catálogo e trilha em cascata (DT-CTX-TRILHA-COMPOSITION-01, `docs/debt/DIVIDAS_PENDENTES.md:31`), violando a própria razão de existir do append-only.
- **`notificationChannel` sem validação de escrita** — enum CDS não valida em runtime (pitfall conhecido); o padrão `enumValues` + `fieldInvalidValue` existe e é usado nos demais enums (`srv/service.js:185-194`, resolvidos no boot `:249-252`; `errors.js:34`), mas o único hit de `notificationChannel` em `service.js` é a cópia em `copyMatrix` (`:1273`).

### 1.2 Problema

Dois dos três gaps produzem **corrupção silenciosa hoje**: duplicata de `Systems`/`Sources` sob concorrência (sem erro nenhum) e órfãos por DELETE (`Sources.system_ID` dangling; `Events.source not null` apontando para nada; `MatrixRules` de regra apagada; `Findings/Jobs/Extractions/CooldownStates.matrix` dangling — mapa completo no health-check doc 07 §2). O terceiro (payload estrito) é gap de conformidade com o próprio standard: a UI envia campo com grafia errada e o servidor finge que aceitou. E toda violação das 4 constraints reais fora das duas actions cobertas chega ao cliente como 500 opaco — exatamente a classe de erro que o produto se orgulha de tipificar. (O status/`code` atuais desse caminho **não** estão medidos: a etapa 0 do §8 os mede antes de escrever qualquer código, por P7; o que já é certo é que `entity_duplicate_key` não existe em `errors.js` hoje, logo o TC-GRD-1 discrimina de toda forma.)

### 1.3 Objetivo (verificável)

1. **G1**: CREATE OData duplicado em `RuleMatrices`/`MatrixNotificationTargets` → **409** com code `entity_duplicate_key` (hoje 500 — a medir na etapa 0); os 409 específicos existentes (`rule_version_conflict`, `matrix_version_conflict`) continuam intactos (§3.5).
2. **G3**: CREATE/UPDATE com campo desconhecido em qualquer entidade gravável → **400** `payload_property_unknown` nomeando entidade e propriedade(s); campo válido segue passando.
3. **G4**: `DELETE Systems` com fontes, `DELETE Sources` com eventos, `DELETE Rules` com vínculos/achados, `DELETE RuleMatrices` com histórico → **409** `entity_has_children` com contagem por filha; SQL bruto confirma que nenhuma linha filha nem pai sumiu. Aresta nova no schema sem classificação → suíte quebra (teste CSN).
4. **G5**: DELETE em nível de banco de uma `Extraction`/`ObjectRegistry` de teste **não** leva `ObjectRegistry`/`ObjectAccessLog` junto (prova de preservação); DT-CTX-TRILHA-COMPOSITION-01 fechada nos registries.
5. **G6**: escrita de `notificationChannel` com valor fora do enum → **400** `field_invalid_value` listando os aceitos.
6. **G2**: decisão registrada em ADR (constraint × política) e, se constraint em `Sources.destinationName` for aceita, CREATE concorrente da mesma destination → um vence, o outro recebe **409** (não duplicata silenciosa).

---

## 2. Modelo de dados

Sem entidade nova. Três mudanças em recursos existentes:

1. **G2 (condicionada ao ADR §3.2):** constraint de entidade em `Sources` — `@assert.unique: { destination: [destinationName] }` — a forma de ENTIDADE, que gera constraint no DDL (a forma de elemento é inerte — medido, comentário em `db/schema.cds:152-153`). Pré-requisito de dado: o service passa a **persistir `destinationName` com trim** (hoje só compara com trim), e a execução confere duplicatas pré-existentes no DEV antes do upgrade (§8 etapa 0).
2. **G5:** `Extractions.objects` (`db/schema.cds:602`) e `ObjectRegistry.accesses` (`:629`) trocam `Composition of many` → `Association to many`. Mudança **semântica** (desliga o deep-delete do CAP); expectativa: DDL idêntico (ambas são unmanaged com `on`) — o checklist §7 prova por diff de `cds compile --to sql`.
3. **Sem coluna nova.** `Systems.name` **não** ganha constraint neste PLAN (recomendação §3.2: política mantida, decisão no ADR).

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Systems` | **Existente** | `db/schema.cds:133` |
| `Sources` (+ constraint nova de entidade, se ADR aceitar) | **Existente** (constraint **NOVA — criada neste PLAN, condicionada ao ADR**) | `db/schema.cds:151` |
| `Rules` | **Existente** | `db/schema.cds:185` |
| `RuleMatrices` | **Existente** (constraint `name` já real — `:224`) | `db/schema.cds:225` |
| `MatrixRules` / `MatrixSources` / `MatrixNotificationTargets` | **Existentes** | `db/schema.cds:274` / `:310` / `:326` |
| `RuleVersions` (Composition de `Rules`, deep-delete mantido — §3.3) | **Existente** | `db/schema.cds:341` (declaração do pai em `:204`) |
| `MatrixVersions` (unique tocada só pelo worker — §3.5) | **Existente** | `db/schema.cds:292` |
| `ContentPacks` (aresta BLOQUEIA de `RuleMatrices` — §3.3) | **Existente** | `db/schema.cds:356` (fk `matrix` em `:369`) |
| `Events` / `Findings` / `Jobs` / `Notifications` / `CooldownStates` | **Existentes** | `db/schema.cds:383` / `:445` / `:413` / `:478` / `:498` |
| `Extractions` / `ObjectRegistry` / `ObjectAccessLog` | **Existentes** (2 Compositions → Associations **neste PLAN**) | `db/schema.cds:582` / `:617` / `:637` |
| `referential-integrity.js`, `strict-payload.js` | **NOVOS (criados neste PLAN)** | `srv/lib/` |
| `entityDuplicateKey`, `entityHasChildren`, `payloadPropertyUnknown` | **NOVOS em código** (as 3 chaves **já são reservadas** no contrato de erro `:112`,`:117`,`:118` — este PLAN as implementa, não as cria) | `srv/lib/errors.js` |

---

## 3. Arquitetura — decisões

### 3.1 Decisão central — onde vive a conversão unique→409 (G1)

| Critério | **A — hook `this.on('error')` no service (escolhida)** | B — wrapper genérico `this.on(['CREATE','UPDATE','DELETE'], '*', next)` | C — try/catch em cada handler |
|---|---|---|---|
| Cobertura | Toda requisição do MainService, inclusive CREATE OData direto sem handler custom | Só os eventos interceptados; actions ficam de fora | Só onde alguém lembrou (o estado atual — é o problema) |
| Acoplamento | 1 registro no boot do impl (`service.js:239`) | 1 registro, mas muda a cadeia de dispatch de TODOS os CUD | N call sites que defasam |
| Risco | API síncrona de mutação de erro — comportamento no cds 10 confirmado por probe (P7) | next()/rethrow provado no repo; mais intrusivo | — |

**Opção C rejeitada:** é o estado atual — foi ela que deixou 4 constraints devolvendo 500. **Opção B rejeitada como primária** (intrusiva no dispatch), mas fica **decidida como fallback**: se a probe (P7) mostrar que o cds 10 não entrega `this.on('error')` utilizável, a execução implementa B sem reabrir a decisão. **Opção A escolhida:** espelha a camada 2 provada do Sentinel (`duplicate-guard.js:106-191`), custo ~1 registro. O hook chama `isUniqueViolation(err)` (inalterado) e, se verdadeiro, muta o erro in-place para 409/`entity_duplicate_key`, com rótulo de entidade best-effort derivado da mensagem do driver via mapa tabela→entidade construído do `cds.model` (lazy, como no Sentinel); sem rótulo reconhecido → mensagem genérica, **nunca** eco do nome físico da tabela. Escopo: **processo do service**. Os caminhos de worker (`pack-sync.js:215`, `classifier.js:293`) não passam pelo hook e mantêm o tratamento local — deliberado, ver §3.5.

### 3.2 G2 — `Systems.name` / `Sources.destinationName`: constraint real × política de service — **requer ADR novo antes de Status: Planejado**

Decisão estrutural (contrato de banco duradouro): este PLAN **não** a fecha — registra a análise e a recomendação; o ADR decide. É também o desfecho técnico do resíduo da `DT-CTX-SOURCE-UNIQUE-INERTE-01` (§0.1): o que a DT ainda descreve com verdade é a janela TOCTOU de `srv/service.js:288-295`.

| Critério | A — constraint DDL + hook G1 | B — manter política de service documentada |
|---|---|---|
| Fecha o TOCTOU (`service.js:288-295`) | **Sim** — o banco arbitra; o perdedor recebe 409 do hook G1 | Não — janela permanece (duplicata silenciosa sob concorrência) |
| `Sources.destinationName` (comparação exata + trim) | Barata: constraint direta + trim persistido na escrita | Estado atual |
| `Systems.name` (comparação Unicode caixa/espaço — `service.js:270-282`) | Cara: UNIQUE em `name` NÃO cobre variação de caixa (o caso real do usuário — TC-F7-13); fechar de verdade exige **coluna normalizada persistida** + limpeza dos duplicados que já existem no DEV (limite documentado em `:288-295`) | Estado atual, já documentado in-loco como limite conhecido |
| Custo de frota | `cds upgrade` multitenant; falha se houver duplicata pré-existente | Zero |

**Recomendação ao ADR:** A para `Sources.destinationName` (identificador técnico, comparação exata, constraint fecha de verdade e o G1 dá o 409 legível) — entra NESTE PLAN se aceita; **B para `Systems.name`** (o único fechamento honesto custa coluna nova + upgrade + limpeza de dados, desproporcional a uma colisão que exige dois admins digitando o mesmo rótulo no mesmo instante do mesmo tenant), com gatilho de promoção registrado no ADR (ex.: quando houver migração de dados planejada). Sem ADR aceito, a execução entrega G2 = só o trim persistido (aditivo e inofensivo) e a constraint fica fora.

### 3.3 G4 — princípio de classificação e mapa canônico de arestas

**Princípio (fecha a decisão por classe, não caso a caso):** aresta **histórica/auditável → BLOQUEIA** (409 com contagem; remediação: desative/desvincule em vez de excluir); **estado operacional puro → LIMPA** (delete junto, em nível de banco — não há trilha a preservar); **linha terminal de fila → ANULA** (`matrix_ID/source_ID := NULL` — "NULL = legado" já é semântica documentada de `Jobs` `db/schema.cds:417`); **Composition existente → deep-delete deliberado mantido**. Fila ativa (QUEUED/RUNNING) sempre BLOQUEIA — job em voo não perde o alvo.

| Pai gravável | Aresta (filha.fk) | Modo | Justificativa |
|---|---|---|---|
| `Systems` | `Sources.system` (`db/schema.cds:175`) | **BLOQUEIA** | âncora do wizard; desanexar é ato explícito do admin (PATCH system=null) |
| `Sources` | `Events.source` not null (`:384`) | **BLOQUEIA** | histórico imutável de ingestão; remediação: `enabled=false` |
| `Sources` | `Extractions.source` (`:584`) | **BLOQUEIA** | registro de auditoria de evidência |
| `Sources` | `MatrixSources.source` (`:311-312`) | **BLOQUEIA** | remover escopo passa pelo service (draft-flip `service.js:1060-1067`); limpar por baixo burlaria o ciclo editorial |
| `Sources` | `CooldownStates.source` (`:500`) | **LIMPA** | estado operacional puro, sem valor histórico |
| `Sources` | `Jobs.source` (`:416`) | **BLOQUEIA** ativos / **ANULA** terminais | fila em voo não perde alvo; terminal vira "legado" (semântica `:417`) |
| `Rules` | `MatrixRules.rule` (`:276`) | **BLOQUEIA** | desvincular primeiro (o guard managed `:507-530` continua na frente) |
| `Rules` | `Findings.rule` not null (`:447`) | **BLOQUEIA** | achado explicável exige a regra viva |
| `Rules` | `CooldownStates.rule` (`:499`) | **LIMPA** | idem CooldownStates acima |
| `Rules` | `RuleVersions` Composition (`:204`) | **deep-delete mantido** | só alcançável quando nada mais bloqueia (regra nunca avaliada) |
| `RuleMatrices` | `Findings.matrix` (`:451`) · `Notifications.matrix` (`:483`) · `Extractions.matrix` (`:585`) | **BLOQUEIA** | invariante de produto que este PLAN instala: **matriz com histórico não se exclui — desativa-se** (`setMatrixActive(false)`) |
| `RuleMatrices` | `Jobs.matrix` (`:417`) | **BLOQUEIA** ativos / **ANULA** terminais | idem Jobs acima |
| `RuleMatrices` | `CooldownStates.matrix` (`:507`) | **LIMPA** | idem |
| `RuleMatrices` | `ContentPacks.matrix` (`:369`) | **BLOQUEIA** | reforço: o guard managed (`service.js:1028-1033`) já barra antes |
| `RuleMatrices` | 4 Compositions (`:261-264`) | **deep-delete mantido** | desenho do ADR-0024 (draft/vínculos/versões/destinatários morrem com a matriz) |

`COMPOSITION_KEPT` é indexado pelo lado **FILHO** (entidade + fk) — `MatrixRules.matrix_ID` (`db/schema.cds:275`), `MatrixVersions.matrix_ID` (`:293`), `MatrixSources.matrix_ID` (`:311`), `MatrixNotificationTargets.matrix_ID` (`:327`), `RuleVersions.rule_ID` (`:342`) — que é como `findBlockers` e o teste CSN enxergam a aresta; as citações `:261-264` e `:204` da tabela acima são a **declaração do lado pai**. Sem essas 5 entradas do lado filho, o TC-GRD-13 acusa aresta órfã já na entrega.

**Teste dirigido pelo CSN (molde R4 do Sentinel, `sentinel/test/lib/test-referential-integrity.js`):** `test/lib/test-referential-map.js` compila `db/` via `cds.load`, enumera TODA Association/Composition cujo alvo é um dos 4 pais graváveis e exige que cada aresta esteja no mapa canônico (ou na allowlist de Compositions deep-delete). Aresta nova sem classificação → FAIL nomeando entidade+elemento. Anti-vacuidade: o teste afirma que encontrou ≥ 15 arestas (as da tabela) e falha se encontrar 0.

### 3.4 G3 — escopo do payload estrito

Registro **dinâmico**: no boot do impl, iterar `this.entities`, pular as `@readonly`, e registrar `before ['CREATE','UPDATE']` com o guard — entidade gravável nova ganha a proteção sem editar o guard (OCP; mesmo espírito do registro dinâmico que o Sentinel usa). O guard: (a) batch-aware — `req.data` pode ser array (lição DT-CTX-GUARD-BATCH-01, `service.js:297-299`); (b) desce recursivamente em Compositions presentes no payload (furo nº 1 do validador nativo, documentado em `sentinel/srv/lib/strict-payload-guard.js:10-40`); (c) rejeita com `payload_property_unknown` 400 listando entidade + propriedade(s). **Actions ficam fora do escopo deste PLAN**: a execução faz probe do comportamento nativo do cds 10 para parâmetro desconhecido de action (P7) e registra o resultado em `docs/standards/pitfalls.md`; se o CAP aceitar em silêncio, abre-se DT dedicada — decisão de resíduo fechada aqui, não durante a execução. Fechado o G3, o gap standard-vs-código (cap-backend §5.1) morre **sem** DT intermediária — a entrega é o fecho. Essa dispensa é **condicionada à entrega acontecer**: se a espera pelo ADR do §3.2 atrasar o PLAN, o gap é registrado como DT antes da espera (R8).

### 3.5 Tabela de corrida — hook global × conversões locais (mesma classe de erro)

| Caminho | Quando roda | Erros que alcança | Resultado |
|---|---|---|---|
| try/catch local `service.js:647` | síncrono, dentro do handler `publishSnapshot` | unique de `RuleVersions` | 409 `rule_version_conflict` intacto — o hook **até pode** ser invocado com o erro já tipado (`:649` faz `req.reject`, não `throw`), mas `isUniqueViolation()` (`errors.js:190-196`) é discriminador **numérico** (`errcode ∈ {1555,2067}` ou `Number(code)===301`) e devolve `false` para `code:'rule_version_conflict'`: a proteção é o discriminador, não a não-propagação. A probe da etapa 0 registra qual dos dois de fato vale |
| try/catch local `pack-sync.js:215` e swallow `classifier.js:293` | processo do **worker** — o hook do service nem existe lá | unique de `MatrixVersions` / `Findings` | comportamento atual intacto (fora do alcance do hook por construção) |
| **hook `this.on('error')` (novo)** | após qualquer handler do MainService, só para exceções não capturadas | o resto: 4 constraints reais via CREATE OData + a de `Sources` se o ADR aceitar | 409 `entity_duplicate_key` genérico |

Interseção efetiva: **zero** — o hook só converte o que o discriminador numérico reconhece, e nenhum 409 tipado do repo tem `code` numérico. Estados terminais distintos (`rule_version_conflict` × `entity_duplicate_key`) para causas distintas (conflito de publicação com remediação própria × duplicata genérica) — divergência aceita e documentada no contrato de erro. Mutação de prova: remover o try/catch de `:647` faz TC-GRD-2 (que exige o code específico) falhar — o hook NÃO pode mascará-lo.

### 3.6 Diagrama (ASCII)

```
REQUEST de escrita no MainService (srv/service.js, impl :239)
  │ before (ordem)
  ├─ strict-payload (G3, dinâmico p/ entidade gravável)── campo desconhecido → 400 payload_property_unknown
  │    ↑ registerStrictPayload(this) é a PRIMEIRA instrução do impl — é o registro que fixa esta ordem
  ├─ guards existentes (enums, cadência, unicidade-política, managed/baseline)
  ├─ G6: notificationChannel ∈ enumValues(ChannelType)──── fora do enum → 400 field_invalid_value
  ├─ G4: before DELETE Systems/Sources/Rules/RuleMatrices
  │    referential-integrity.js: findBlockers(mapa §3.3)── bloqueador → 409 entity_has_children
  │    └─ sem bloqueador: LIMPA (CooldownStates) e ANULA (Jobs terminais), depois segue o DELETE
  ├─ handler / CRUD genérico ──── INSERT/UPDATE viola constraint DDL ──┐
  └─ on('error') (G1): isUniqueViolation? ──────────────── muta p/ 409 entity_duplicate_key (senão propaga intacto)
WORKER (processo próprio): pack-sync/classifier mantêm tratamento local — fora do hook.
```

---

## 4. Implementação

### 4.1 `srv/lib/errors.js` — implementação das 3 chaves reservadas do contrato

As três chaves **já estão reservadas** em `docs/api/00_Contrato_de_Erro.md` §6 (`:112` `payload_property_unknown`, `:117` `entity_duplicate_key`, `:118` `entity_has_children`) com placeholders definidos, e o preâmbulo do §6 manda "**reutilize antes de criar chave nova**". Este PLAN as implementa com **esses** nomes e **esses** placeholders — nenhum nome novo (`unique_conflict`/`mutation_blocked_by_children`/`payload_unknown_field` foram descartados justamente por duplicarem semântica já nomeada, o que tornaria o §6.2 do contrato texto falso).

```js
// MESSAGES (padrão rico: causa + remediação; molde system_name_taken :84)
// SEM ICU: `interpolate()` (:110-115) só casa /\{(\w+)\}/ — um `{x, select, …}` sairia
// LITERAL para o cliente. Por isso os placeholders são simples e o builder SEMPRE os
// preenche (regra 3 do contrato: placeholder sem valor permanece literal de propósito).
entity_duplicate_key:     "Já existe {entity} com {key}. Recarregue a lista — outro usuário pode ter criado o registro há instantes.",
entity_has_children:      "Não é possível excluir {entity}: {children} ({count} registro(s) no total). Exclua ou desvincule os dependentes primeiro — ou desative em vez de excluir.",
payload_property_unknown: "Propriedade(s) inexistente(s) no modelo de {entity}: {property}. Verifique a grafia — o servidor descartaria esses valores em silêncio.",
// builders (todos exportados)
function entityDuplicateKey(label, key) {          // label/key best-effort: NUNCA nome físico de tabela
  return buildError('entity_duplicate_key', 409, {
    entity: label ? `um registro em '${label}'` : 'um registro',   // fallback neutro, nunca literal {entity}
    key:    key   ? `'${key}' repetido`         : 'esses valores únicos',
  });
}
function entityHasChildren(entity, children, count) {  // children: "3 Sources, 12 Events"; count: soma
  return buildError('entity_has_children', 409, { entity, children, count }); }
function payloadPropertyUnknown(entity, property) {    // property: "descrption" ou "a, b"
  return buildError('payload_property_unknown', 400, { entity, property }); }
// entityLabelFromDbError(err): parse best-effort da mensagem do driver → { label, key } ou null.
//   O SHAPE DA MESSAGE É MEDIDO NA ETAPA 0 (§8) em sqlite E HANA antes de escrever a regex —
//   contrato de driver não se supõe (P7/ADR-0020 norma 3); o comentário in-loco registra o
//   shape medido, no mesmo molde do contrato já documentado em :168-189.
//   Hipótese a confirmar — sqlite: /UNIQUE constraint failed:\s*([^.\s]+)\.(\w+)/ · HANA (code 301):
//   nome físico na message. Resolve via mapa lazy nome_físico→entidade construído de cds.model
//   (só entidades com tabela própria, kind 'entity' sem query/projection — adaptação de
//   duplicate-guard.js:112-133). Não reconheceu → null (mensagem genérica; NUNCA ecoar
//   nome físico ao cliente — é a regra de segurança do §3.1, asserida pelo TC-GRD-1).
```

### 4.2 `srv/service.js`

- **G1** (logo após `module.exports = cds.service.impl(function () {` `:239`):

```js
this.on('error', (err, req) => {
  if (!isUniqueViolation(err)) return;              // qualquer outro erro propaga intacto
  const { label, key } = entityLabelFromDbError(err) ?? {};
  const conflict = entityDuplicateKey(label, key);
  err.code = conflict.code; err.message = conflict.message;
  err.status = err.statusCode = 409;                // sqlCode original preservado em err.sqlCode
});
```

- **G6** (nos `before` de `RuleMatrices` CREATE `:954` e UPDATE `:990`, batch-aware): `CHANNEL_VALUES = enumValues('mav.context.ChannelType')` junto aos demais do boot (`:249-252`); valor presente e fora da lista → `fieldInvalidValue('notificationChannel', v, CHANNEL_VALUES)`.
- **G4**: `this.before('DELETE', Systems, …)` e `this.before('DELETE', Sources, …)` **novos**; extensão dos handlers existentes de `Rules` (`:507`) e `RuleMatrices` (`:1028` — guard managed continua primeiro). Todos resolvem o alvo por `targetsOf(req, ['ID','name'…])` (`:211-216` — DELETE por where-clause é a lição medida) e delegam a `referential-integrity.js`.
- **G2**: no `before` de `Sources` (`:383-395`), **persistir** `destinationName` com trim — hoje o handler só compara com trim, o valor gravado continua cru. O call site é a atribuição literal `req.data.destinationName = <valor com trim>` (é o que o §7 localiza; `grep "trim"` sozinho não discrimina — há 15 hits de `trim` no arquivo hoje). Aditivo, vale com ou sem a constraint.

### 4.3 `srv/lib/referential-integrity.js` (NOVO — harvest adaptado de `sentinel/srv/lib/referential-integrity.js:27-99` + `org-integrity-guards.js:28`)

```js
// CHILD_EDGES: a tabela §3.3 em código — fonte única, consumida pelos handlers E pelo teste CSN.
// { parent: 'mav.context.Sources', edges: [
//     { entity: 'mav.context.Events',       fk: 'source_ID', mode: 'BLOQUEIA', label: 'Events' },
//     { entity: 'mav.context.Jobs',         fk: 'source_ID', mode: 'BLOQUEIA_ATIVOS_ANULA_TERMINAIS',
//       activeWhere: { status: { in: ['QUEUED','RUNNING'] } } },
//     { entity: 'mav.context.CooldownStates', fk: 'source_ID', mode: 'LIMPA' }, … ] }
async function findBlockers(tx, parentDef, ids)   // SELECT count(*) por aresta BLOQUEIA*; Number(row.c) —
                                                  // devolve [{label, count}] só com count > 0
function formatBlockers(list)                     // "3 Sources, 12 Events" — vai no placeholder {blockers}
async function cleanupOperationalRows(tx, parentDef, ids) // DELETE das arestas LIMPA + UPDATE…set NULL das ANULA
                                                  // (roda SÓ depois de findBlockers vazio, mesma tx do request)
```

Deep-delete allowlist (`COMPOSITION_KEPT`) exportada para o teste CSN. Sem import de nada do Sentinel (P1).

### 4.4 `srv/lib/strict-payload.js` (NOVO)

```js
// assertKnownFields(entityDef, data, reject):
//   allowed = Object.keys(entityDef.elements); entries = Array.isArray(data) ? data : [data]
//   extraneous = campos fora de allowed (por entrada); Compositions presentes descem recursivo
//   extraneous.length → reject(payloadPropertyUnknown(entityDef.name.split('.').pop(), lista))
// registerStrictPayload(srv): for (const e of srv.entities) if (!e['@readonly'])
//   srv.before(['CREATE','UPDATE'], e, (req) => assertKnownFields(modelDef(e), req.data, req.reject))
```

**Onde o registro é chamado (é o que fixa a ordem do §3.6):** `registerStrictPayload(this)` é a **primeira instrução do impl**, logo após `module.exports = cds.service.impl(function () {` (`srv/service.js:239`) e **antes de qualquer outro `this.before`** — no CAP a ordem de execução dos `before` é a ordem de registro, então nada além disso garante que o payload estrito rode primeiro. O §7 confere a posição (linha do `registerStrictPayload(this)` menor que a do primeiro `this.before`).

Campos técnicos que o próprio CAP injeta (chaves de FK `*_ID` das associations gerenciadas, `IsActiveEntity` etc.) estão em `elements` do CSN compilado — a allowlist vem **do modelo compilado**, nunca de lista manual (mesma fonte única do `enumValues`).

### 4.5 `db/schema.cds`

- G5: `:602` `objects : Composition of many ObjectRegistry…` → `Association to many`; `:629` `accesses : Composition of many ObjectAccessLog…` → `Association to many`; comentário in-loco cita a DT e a prova de preservação (TC-GRD-10).
- G2 (se ADR aceitar): `@assert.unique: { destination: [destinationName] }` sobre `Sources` + atualização do comentário `:152-153` (que hoje explica a ausência).

---

## 5. Testes

### 5.1 Cenários (suíte nova `test/integration/test-cud-guardrails.js`, exceto onde indicado)

| # | Cenário | Setup | Request | Esperado |
|---|---|---|---|---|
| TC-GRD-1 | G1 happy: unique de constraint real → 409 | matriz "A" existente | `POST /main/RuleMatrices {name:'A'}` | **409** code `entity_duplicate_key` (hoje o baseline medido na etapa 0 — o caso que prova o gap). Asserta **também** o rótulo: ou a mensagem cita o rótulo lógico `RuleMatrices`, ou (se a probe der `null`) a mensagem **não contém** nome físico de tabela — a regra de segurança do §3.1 |
| TC-GRD-2 (proibitivo) | G1 não mascara o 409 específico | corrida de publicação (reuso do cenário TC-F2-3) | 2ª publicação concorrente | code `rule_version_conflict` intacto — **não** `entity_duplicate_key` |
| TC-GRD-3 | G1 deixa erro não-unique em paz | — | request que gera 404/400 tipado | code original preservado (hook não toca) |
| TC-GRD-4 | G3 happy: campo desconhecido → 400 | — | `POST /main/Systems {name:'X', descrption:'typo'}` | **400** `payload_property_unknown` com `descrption` na mensagem |
| TC-GRD-5 | G3 batch + retrocompat | — | INSERT array com 1 entrada válida + 1 com campo estranho; e CREATE 100% válido | array → 400 nomeando o campo; válido → 201 (nada regride) |
| TC-GRD-6 | G3 recursivo em Composition | — | `POST RuleMatrices` com `bindings:[{campoFalso:1}]` | 400 nomeando `campoFalso` |
| TC-GRD-7 | G4 bloqueio com contagem | System com 2 Sources; Source com Events | `DELETE Systems(x)` / `DELETE Sources(y)` | **409** `entity_has_children` com "2 Sources" / contagem de Events; SQL: pai e filhas intactos |
| TC-GRD-8 | G4 caminho livre + LIMPA/ANULA | Source sem Events/Extractions/vínculos, com CooldownStates e Job COMPLETED | `DELETE Sources(y)` | 200; SQL: CooldownStates da fonte = 0 linhas, Job terminal com `source_ID` NULL |
| TC-GRD-8b (atomicidade) | LIMPA/ANULA não sobrevive a DELETE que falha | mesmo setup do TC-GRD-8, com falha induzida no DELETE do pai depois do cleanup (stub que lança na mesma tx) | `DELETE Sources(y)` | erro; SQL **pós-rollback**: CooldownStates da fonte de volta com a contagem original e `Jobs.source_ID` **não** nulo — nada limpo fora da tx (é o que R6 promete) |
| TC-GRD-9 | G4 Rules/RuleMatrices | regra com vínculo; matriz com Finding | `DELETE Rules(r)` / `DELETE RuleMatrices(m)` | 409 nos dois; matriz managed continua barrada ANTES pelo guard `matrixManagedComposition` (ordem provada) |
| TC-GRD-10 | G5 preservação da trilha | Extraction + ObjectRegistry + ObjectAccessLog semeados | `DELETE` em nível de banco da Extraction e do Registry | linhas de `ObjectRegistry`/`ObjectAccessLog` **permanecem** (deep-delete morto) |
| TC-GRD-11 | G6 guard + retrocompat | — | CREATE/UPDATE matriz `notificationChannel:'PIGEON'`; e `copyMatrix` de matriz válida | 400 `field_invalid_value` listando `SMTP_CENTRAL`; cópia (`service.js:1273`) segue 200 |
| TC-GRD-12 | G2 trim persistido (e constraint, se ADR aceitar) | — | `POST Sources {destinationName:' d1 '}` | SQL: valor gravado `d1`; com constraint: 2º CREATE `d1` → 409 |
| TC-GRD-13 (lib) | Mapa CSN completo | — | rodar `test/lib/test-referential-map.js` | toda aresta → classificada; ≥ 15 arestas encontradas (anti-vacuidade) |
| TC-GRD-14 (mutação) | Teste CSN discrimina | aresta fake adicionada ao modelo em memória / entrada removida do mapa | suíte lib | **FAIL** nomeando a aresta órfã |

Mutações de prova (exit 1 no caso alvo; **aplicadas e revertidas por edição, com hash do arquivo conferido — nunca via git**): M-GRD-1 remover o registro do hook → TC-GRD-1 falha; M-GRD-2 remover uma aresta BLOQUEIA do mapa → TC-GRD-7/TC-GRD-13 falham; M-GRD-3 desligar o guard de payload → TC-GRD-4 falha; M-GRD-4 voltar `:629` para Composition → TC-GRD-10 falha.

**Convenção de ID:** prefixo `TC-GRD-*`/`M-GRD-*` (não `TC-G*`) para não colidir em `grep` com os `TC-GC-*` de [PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md) — o prefixo `TC-G` seguido de dígito casaria os dois conjuntos.

### 5.2 Cadeia de observação — DELETE bloqueado visível ao usuário

| # | Elo | Fonte de verdade (SQL, OData, UI) | Ação se quebrar |
|---|---|---|---|
| 1 | Admin tenta excluir fonte com histórico | `DELETE /main/Sources(<id>)` → **409** body com code `entity_has_children` e contagem | 500/200 → hook G4 não registrado para a entidade (call site) |
| 2 | **SQL bruto** — nada sumiu | `SELECT COUNT(*) FROM MAV_CONTEXT_EVENTS WHERE SOURCE_ID='<id>'` → mesmo valor de antes; `SELECT COUNT(*) FROM MAV_CONTEXT_SOURCES WHERE ID='<id>'` → 1 | 0 no pai → o reject veio DEPOIS do delete (ordem do before errada) |
| 3 | UI mostra a mensagem rica | app `ctx-*` (shell): dialog de erro exibe a mensagem do servidor com contagem e remediação (o api-error do shell prioriza mensagem do servidor) | mensagem genérica → code fora do envelope padrão do contrato de erro |

*(Elo 3 é inspeção manual num app existente do shell — nenhuma mudança de frontend neste PLAN.)*

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | API `this.on('error')` diferente no cds 10 (síncrona/ausente) | G1 não intercepta | P7: probe é a etapa 1; fallback B (§3.1) já decidido — sem redesenho |
| R2 | Guard de payload estrito quebra caminho legítimo (campo técnico do CAP/draft no payload) | falso 400 em produção | allowlist vem do CSN compilado (inclui `*_ID`); TC-GRD-5 de retrocompat roda TODOS os CREATEs válidos das suítes existentes (baseline vigente inteira verde é o critério) |
| R3 | Constraint nova de `Sources` falha no upgrade por duplicata pré-existente no DEV | deploy do tenant falha | etapa 0 conta duplicatas por SQL ANTES; havendo, a limpeza é registrada como ato do operador e a constraint só entra depois (condicionada ao ADR de toda forma) |
| R4 | BLOQUEIA de `Findings/Extractions` torna matriz/fonte com histórico indeletáveis até existir retenção | operador não consegue "limpar" ambiente | deliberado (invariante §3.3: desativar, não excluir); a remediação vai NA mensagem; a limpeza por prazo é entregue por [PLAN_CTX_RETENCAO_DADOS](../PLAN_CTX_RETENCAO_DADOS.md) (mesma onda, executa depois deste), cuja janela default destrava o DELETE depois do prazo — resíduo com dono, não inflado aqui |
| R5 | Mapa canônico defasa quando o schema ganhar aresta nova | guard fica furado em silêncio | é exatamente o que TC-GRD-13/TC-GRD-14 (teste CSN) tornam impossível — FAIL nomeando a aresta |
| R6 | `cleanupOperationalRows` (LIMPA/ANULA) rodar fora da tx do request | limpeza órfã se o DELETE falhar depois | tudo em `cds.tx(req)`; **TC-GRD-8b** confere a atomicidade com falha induzida (nada limpo após o rollback) — TC-GRD-8 cobre só o caminho feliz |
| R7 | Mensagens novas nascem monolíngues (pt-BR fixo) | usuário EN vê pt | classe já registrada na DT-CTX-I18N-BACKEND-01 — as 3 chaves entram no escopo dela (nota no registro da DT, etapa 8); [PLAN_CTX_I18N_BACKEND](../PLAN_CTX_I18N_BACKEND.md) executa **depois** deste PLAN justamente para os bundles nascerem com o conjunto final de `MESSAGES`. Não se resolve aqui |
| R8 | A aprovação escorrega por causa do ADR de unicidade (§3.2) e o gap do **payload estrito** — hoje sem DT nenhuma (§1.1/§3.4) — fica sem registro nem dono | gap documental invisível voltando ao estado "ninguém sabe que existe" | Se a espera pelo ADR passar da janela desta onda, o gap é registrado como DT em `docs/debt/DIVIDAS_PENDENTES.md` **antes** da espera (1 linha, 🟡, apontando `cap-backend.md:127-139` §5.1 e este PLAN como fecho previsto). A decisão do §3.4 — "o gap morre sem DT intermediária porque a entrega é o fecho" — só vale enquanto a entrega estiver na fila |

---

## 7. Checklist

- [ ] G1 guarda E call site: `grep -n "on('error'" srv/service.js` → 1 hit (linha anotada) E `grep -n "entityLabelFromDbError" srv/lib/errors.js srv/service.js` → definição + uso; TC-GRD-1 verde (inclusive a asserção de rótulo/ausência de nome físico) e M-GRD-1 provada
- [ ] G3 guarda E call site: `grep -n "registerStrictPayload(this)" srv/service.js` → **1 hit, com número de linha MENOR que o do primeiro `this.before` do arquivo** (é o que fixa a ordem do §3.6) E `grep -n "registerStrictPayload" srv/lib/strict-payload.js` → definição; `grep -c "payload_property_unknown" srv/lib/errors.js docs/api/00_Contrato_de_Erro.md` → ≥ 1 em cada
- [ ] G4 guarda E call site: `grep -n "before('DELETE', Systems\|before('DELETE', Sources" srv/service.js` → 2 hits novos; `grep -n "CHILD_EDGES" srv/lib/referential-integrity.js test/lib/test-referential-map.js` → fonte única consumida pelos dois; `grep -c "COMPOSITION_KEPT" srv/lib/referential-integrity.js` → ≥ 1 com as **5 entradas do lado filho** da §3.3
- [ ] G5: `grep -n "Composition of many ObjectRegistry\|Composition of many ObjectAccessLog" db/schema.cds` → **0**; TC-GRD-10 verde; DT-CTX-TRILHA-COMPOSITION-01 fora de `docs/debt/DIVIDAS_PENDENTES.md` e registrada em `done/DIVIDA_TECNICA_RESOLVIDA.md`
- [ ] G6: `grep -n "ChannelType" srv/service.js` → resolução no boot + validação nos 2 before de RuleMatrices; TC-GRD-11 verde
- [ ] G2 — persistência: `grep -n "req.data.destinationName = " srv/service.js` → **1 hit dentro do `before` de `Sources` (`:383-395`)** (ajustar ao literal que a implementação usar); constraint presente **somente se** o ADR estiver Aceito (senão ausente e ADR referenciado no §3.2 como pendência)
- [ ] `DT-CTX-SOURCE-UNIQUE-INERTE-01` (já reescrita ao resíduo TOCTOU por [PLAN_CTX_MANUTENCAO_NORMAS](PLAN_CTX_MANUTENCAO_NORMAS.md), que roda antes): com ADR aceito + constraint entregue, a entrada registra o resíduo como **fechado por este PLAN**, com arquivo:linha da constraint; sem ADR, permanece com o resíduo intacto e o motivo da espera. O rito de fecho nos registries é de [PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md) — este PLAN **não** move a entrada entre registries
- [ ] `node --check` sem erro nos 4 arquivos js tocados/criados; `npx cds compile db --to sql` → exit 0; diff de DDL vs baseline **vazio** (prova do G5) — a única diferença admissível é a `UNIQUE` de `Sources.destinationName`, e só quando o ADR do §3.2 for aceito
- [ ] `npm test` → baseline vigente + 2 suítes novas, 0 FAIL, sem regressão vs baseline; mutações M-GRD-1..M-GRD-4 provadas
- [ ] Contrato de erro e docs de API com as 3 chaves **saindo de reservadas para implementadas** (emissor nomeado; §6.2 permanece coerente) + coleção de requests com os casos 409/400 (mesma janela — PLAN_GUIDE §5.2)

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | **Probes e âncoras, antes de qualquer edição:** (a) hook `on('error')` no cds 10 (P7) — inclusive se ele é invocado para `req.reject` (§3.5); (b) action com parâmetro desconhecido (§3.4); (c) SQL de duplicatas de `destinationName`/`name` no DEV; (d) **`message` real da violação de UNIQUE** em sqlite (o erro já está em mãos no TC-F2-3b, `test/integration/test-rule-motor.js:254-274`) **e** em HANA — o shape medido vai no comentário in-loco do `entityLabelFromDbError` (§4.1); (e) **status/`code` atuais** de `POST /main/RuleMatrices` com `name` duplicado — é o baseline do TC-GRD-1 e o dimensionamento da frase "500 cru" (§1.1/§1.2), registrado no PLAN; (f) **re-validar as âncoras de `db/schema.cds`** citadas neste PLAN (outros PLANs da onda inserem no enum `JobKind` e em `Notifications`, deslocando linhas) — conferir por nome de entidade/elemento antes de editar | scratchpad + `docs/standards/pitfalls.md` |
| 1 | Implementação das 3 chaves reservadas + builders + `entityLabelFromDbError` (com o shape medido na etapa 0) | `srv/lib/errors.js` |
| 2 | G1 hook + G6 validação + G2 trim persistido | `srv/service.js` |
| 3 | `referential-integrity.js` (mapa §3.3 + helpers) e handlers G4 | `srv/lib/referential-integrity.js`, `srv/service.js` |
| 4 | `strict-payload.js` + registro dinâmico — `registerStrictPayload(this)` como **primeira instrução do impl**, antes de qualquer `this.before` (§4.4) | `srv/lib/strict-payload.js`, `srv/service.js` |
| 5 | G5 Composition→Association (+ G2 constraint SE o ADR estiver aceito) + compile | `db/schema.cds` |
| 6 | Suítes novas TC-GRD-1..14 (com o 8b) + mutações M-GRD-1..M-GRD-4 | `test/integration/test-cud-guardrails.js`, `test/lib/test-referential-map.js` |
| 7 | Contrato de erro (as 3 chaves do §6 passam de reservadas a implementadas, com o emissor nomeado; §6.2 revisada para continuar verdadeira), docs de API e coleção de requests | `docs/api/00_Contrato_de_Erro.md`, `01_Motor_de_Regras.md`, `02_Ingestao_e_Fontes.md`, `docs/api/requests` |
| 8 | Sincronizar registries de DT (fecho da TRILHA-COMPOSITION-01; desfecho técnico do resíduo da SOURCE-UNIQUE-INERTE-01 conforme §0.1/§7 — sem mover a entrada entre registries; nota das 3 chaves na I18N-BACKEND-01; DT nova de actions SE a probe da etapa 0 acusar; DT do payload estrito SE a espera do ADR se confirmar — R8) | `docs/debt/`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` |
| 9 | Rodar suítes e lints; comparar com baseline (§7) | — |

Estimativa: ~420–520 linhas de código + ~400 de teste — dentro do alvo de 300–700 de código. Resíduos deliberados (não inflar): retenção de tabelas ([PLAN_CTX_RETENCAO_DADOS](../PLAN_CTX_RETENCAO_DADOS.md), mesma onda), payload estrito de actions (probe → DT se aberto), i18n das mensagens (DT-CTX-I18N-BACKEND-01, fechada por [PLAN_CTX_I18N_BACKEND](../PLAN_CTX_I18N_BACKEND.md)), constraint de `Systems.name` (gatilho no ADR §3.2).

---

**§9 Frontend — não se aplica:** sem app UI5 — mudança de camada Service/Schema; a UI existente já exibe mensagem do servidor por classe de erro (elo 3 da §5.2 é só inspeção).
