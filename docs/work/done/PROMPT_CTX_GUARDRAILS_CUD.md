# PROMPT — Guard-rails de CREATE/UPDATE/DELETE no backend (unique→409 global, payload estrito, integridade referencial)

**Status (2026-08-14):** ✅ **concluído** — ETAPAs 0–10 executadas, as 3 portas do DoD atravessadas e nenhuma `DT-VALIDATION-RUNTIME-PENDING` ativa. A última pendência (contagem de duplicatas de `Sources.destinationName` no DEV, pré-condição da constraint) foi executada em 2026-08-14 assim que o operador restabeleceu a sessão CF: **0 duplicatas**. Par arquivado.

**Ref:** [PLAN_CTX_GUARDRAILS_CUD.md](PLAN_CTX_GUARDRAILS_CUD.md) (par na mesma pasta; fonte da verdade das decisões — este PROMPT executa, não re-decide); [ADR-0030](../../architecture/adr/ADR-0030-unicidade-de-identificadores-naturais-constraint-x-politica.md) (**Aceito 2026-08-14** — G2 entra completo: trim persistido + constraint de `Sources.destinationName`; `Systems.name` fica como política); referências de harvest **para LEITURA e adaptação, nunca import** (P1): `../sentinel/srv/lib/duplicate-guard.js:106-191`, `../sentinel/srv/lib/strict-payload-guard.js` (furos do validador nativo documentados em `:10-40`), `../sentinel/srv/lib/referential-integrity.js:27-99`, `../sentinel/srv/lib/org-integrity-guards.js:28`, `../sentinel/test/lib/test-referential-integrity.js` (molde R4 do teste CSN); contrato de erro [../api/00_Contrato_de_Erro.md](../../api/00_Contrato_de_Erro.md) §6 (3 chaves já na tabela; §6.2 já nomeia os emissores que esta entrega cria); norma [../standards/cap-backend.md](../../standards/cap-backend.md) §5; contrato de suítes [../standards/testing.md](../../standards/testing.md); acesso ao HANA do DEV: [../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md).
**Pré-requisito:** Nenhum (o par QUALIDADE_ESTATICA, 1º da onda, já está arquivado — o portão `npm run lint` existe e esta entrega precisa passar por ele; não é dependência funcional).
**Resultado:** CREATE OData que viola constraint real → **409** `entity_duplicate_key` (nunca 500 cru). CREATE/UPDATE com campo inexistente no modelo → **400** `payload_property_unknown` nomeando entidade e propriedade. `DELETE Systems/Sources/Rules/RuleMatrices` com dependentes históricos → **409** `entity_has_children` com contagem, e SQL prova que nada sumiu; sem bloqueador, `CooldownStates` é limpo e `Jobs` terminais são anulados **na mesma transação**. `DELETE` em nível de banco de `Extractions`/`ObjectRegistry` **preserva** `ObjectRegistry`/`ObjectAccessLog` (deep-delete morto). Escrita de `notificationChannel` fora do enum → **400** `field_invalid_value`. `Sources.destinationName` é persistido com trim e protegido por constraint de entidade no DDL. Aresta nova no schema sem classificação → suíte **FAIL** nomeando a aresta.

Entrega **CRÍTICA** (persistência transacional, mudança de semântica de schema e isolamento das superfícies de escrita): a seção `ATALHO DE VALIDAÇÃO PROFUNDA` ao final fica mantida e preenchida.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar padrões existentes do repo: builders/`MESSAGES` de `srv/lib/errors.js` (molde rico `field_invalid_value` `:34`, `system_name_taken` `:84`; `interpolate` `:110`; `buildError` `:131`); resolução de alvo por `targetsOf(req, cols)` (`srv/service.js:212-216` — DELETE por where-clause é lição medida, TC-F2-4); enums resolvidos no boot (`srv/service.js:249-252`); harness de suíte integration com `cds.test` (molde `test/integration/test-systems.js`) e de suíte lib node puro (molde `test/lib/test-authz.js:36-39`).
2. **Zero breaking changes** — Os 409 específicos existentes (`rule_version_conflict` `srv/service.js:647`, `matrix_version_conflict` `srv/lib/pack-sync.js:215`, `source_destination_taken` no pré-check, swallow de dedup `srv/lib/classifier.js:352`) permanecem intactos; o hook G1 só converte o que `isUniqueViolation` reconhece **numericamente**. Guards managed/baseline existentes continuam rodando ANTES dos novos (`Rules` `:507-530`, `RuleMatrices` `:1028-1033`). Nenhuma env var nova.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em **2026-08-14**; o arquivo evolui (drift já encontrado na redação: o swallow do classifier estava em `:293` no PLAN e hoje é `:352`).
4. **Validação de premissas externas** — Toda âncora `arquivo:linha`, entidade, chave de erro e arquivo do harvest tem existência (ou ausência esperada) verificada na ETAPA 0 antes da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — Dois comportamentos do cds 10 são prescritos SEM prova prévia no repo e por isso têm probe **bloqueadora** na ETAPA 1 antes de qualquer código: (a) `this.on('error')` — existência, invocação para exceção de CRUD genérico, efeito da mutação in-place do erro na resposta HTTP, e se é invocado também para `req.reject` (importa para a tabela de corrida §3.5 do PLAN); (b) comportamento nativo para parâmetro desconhecido de **action**. O fallback do (a) **já está decidido** no PLAN §3.1 (opção B — wrapper `this.on(['CREATE','UPDATE','DELETE'], '*', …)`): probe negativa NÃO é parada, é troca de mecanismo sem redesenho.
7. **Contrato de retorno de lib externa** — contratos que controlam fluxo nesta entrega:
   - **Erro do driver de banco** (controla `isUniqueViolation` e o novo `entityLabelFromDbError`) — contrato JÁ MEDIDO contra HANA real, documentado em `srv/lib/errors.js:168-189` (não alterar sem re-medir):
     `@cap-js/sqlite → { code: 'ERR_SQLITE_ERROR', errcode: 1555|2067, errstr: 'constraint failed' }` · `@cap-js/hana → { code: 301, sqlState: '23000', message: 'unique constraint violated: …' }`.
     O que o contrato **não** documenta é o TEXTO completo da `message` (insumo do parse best-effort do rótulo) — a ETAPA 1(d) o mede em sqlite e, se houver acesso ao DEV, confirma em HANA.
   - **CSN compilado** (`cds.load`/`cds.reflect`) — fonte da allowlist do payload estrito (`elements` inclui as FKs `*_ID` de associations gerenciadas) e da enumeração de arestas do teste do mapa. Associations **gerenciadas** (sem cláusula `on`) são as arestas filha→pai; elementos com `on` são backlinks/composições do lado pai e ficam fora da enumeração.
   - **`spawnSync`/exit codes** não participam; as suítes novas seguem o runner (Diretiva 8).
8. **Contrato de suíte (0/42/FAIL)** — cada suíte roda como `node <arquivo>`; exit `0`=PASS, `42`=SKIP (só pré-condição de AMBIENTE, com linha `SKIP: <motivo>` — e um SKIP indevido é guarda inerte: se `@sap/cds` está instalado, a suíte TEM de rodar), outro=FAIL. `cds.test` **captura `console.*`** — saída de suíte integration via `fs.writeSync(2, …)` (molde `test/lib/test-authz.js:24-31`); molde de fecho `OK — N caso(s), nenhum falhou.` + `process.exit`.
9. **Harvest é leitura, nunca import (P1)** — antes das ETAPAs 4–6, ler os 5 arquivos do Sentinel citados no **Ref**; nenhuma linha é requerida/importada cross-repo. Validação final: `grep -rn "sentinel/" srv/ test/ --include=*.js` → **0**.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir). Probe da ETAPA 1 com resultado negativo para o hook → aplicar o fallback B já decidido (§3.1) e seguir.
7. **Deploy não é parada** — validação runtime exigindo `mbt build`/`cf deploy`: o agente executa e valida, sem pedir ao operador. Ambiente genuinamente indisponível (sem login/credencial/dados) → `DT-VALIDATION-RUNTIME-PENDING-<NN>` com comando exato + output esperado concreto + bloqueador — nunca "smoke pendente — checks listados"; o par não é arquivado com ela aberta.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

O health-check MCE×Sentinel confirmou três guard-rails de escrita ausentes: violação de constraint real chega ao cliente como 500 cru fora de dois caminhos cobertos (G1); campo desconhecido no payload é descartado em silêncio pelo CAP, contra o próprio standard (G3); `DELETE Systems/Sources/Rules/RuleMatrices` produz órfãos sem erro (G4). De carona na mesma região: a constraint de `Sources.destinationName` decidida pelo ADR-0030 (G2), o fim do deep-delete da trilha de download (G5, fecha a `DT-CTX-TRILHA-COMPOSITION-01`) e a validação de escrita de `notificationChannel` (G6). Justificativas, alternativas e riscos: PLAN §§1, 3 e 6; a decisão de unicidade: ADR-0030.

**DTs desta entrega (verificado na redação, 2026-08-14):** esta execução **fecha** a `DT-CTX-TRILHA-COMPOSITION-01` (G5 é exatamente o fix que a DT pede — rito na ETAPA 10 via `/close-dt`); **registra o desfecho técnico** do resíduo TOCTOU na entrada da `DT-CTX-SOURCE-UNIQUE-INERTE-01` **sem movê-la** entre registries (o rito de fecho dela é do [PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md), item C4 — último da onda); e **anota** na `DT-CTX-I18N-BACKEND-01` que as 3 mensagens novas nascem monolíngues e entram no escopo dela (R7). `DT-CTX-GUARD-BATCH-01` **não** é fechada aqui: o comentário in-loco de `srv/service.js:384-393` confirma que o que resta dela é a checagem de **cadência** lendo `req.data.<campo>` direto, fora do escopo G1–G6.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN redigido em 2026-08-11; PROMPT em 2026-08-14 (âncoras re-medidas nesta data). Se a execução ocorrer **>7 dias** depois de 2026-08-14, re-validar todos os greps abaixo e abortar/atualizar em divergência. **Atenção:** outros PLANs da onda inserem no enum `JobKind` e em `Notifications` — em divergência de linha, re-ancorar por **nome de entidade/elemento** antes de editar (só linha morta sem símbolo correspondente é parada).

### 0.1 Ancoragem no alvo

`srv/lib/errors.js`:

- [ ] `grep -n "field_invalid_value:" srv/lib/errors.js` → **:34** (molde de mensagem); `grep -n "function interpolate" ` → **:110**; `grep -n "function buildError"` → **:131**; `grep -n "function isUniqueViolation"` → **:190** (contrato medido no comentário `:168-189`).
- [ ] `grep -c "entity_duplicate_key\|entity_has_children\|payload_property_unknown" srv/lib/errors.js` → **0** (as 3 chaves são novas em código).

`srv/service.js`:

- [ ] `grep -n "cds.service.impl" srv/service.js` → **:239**; `grep -n "function targetsOf"` → **:212**; enums no boot `:249-252`.
- [ ] `grep -n "on('error'" srv/ -r --include=*.js` → **somente** `srv/lib/platform-reader.js:38` (listener pg — não é hook de service; o hook G1 é novo).
- [ ] `grep -n "this.before(\['UPDATE', 'DELETE'\], Rules" srv/service.js` → **:507** (reject de DELETE managed em `:530`); `grep -n "this.before('DELETE', RuleMatrices" ` → **:1028**; `grep -c "before('DELETE', Systems\|before('DELETE', Sources" srv/service.js` → **0** (handlers G4 são novos).
- [ ] `grep -n "recusaDestinationRepetida" srv/service.js` → função `:353` + call site no `before` de Sources `:383-395`; `grep -c "req.data.destinationName = " srv/service.js` → **0** (trim persistido é novo).
- [ ] `grep -n "isUniqueViolation" srv/service.js srv/lib/pack-sync.js srv/lib/classifier.js` → `service.js:27` (import) e `:647` (publicação), `pack-sync.js:33/:215`, `classifier.js:30/:352` (linha real de hoje — o PLAN citava `:293`, drift já anotado).
- [ ] `grep -n "notificationChannel" srv/service.js` → **1 hit** (`:1273`, cópia em `copyMatrix`) — a validação G6 é nova.
- [ ] `grep -n "this.before('CREATE', RuleMatrices" srv/service.js` → **:954**; `grep -n "this.before('UPDATE', RuleMatrices"` → **:990**.

`db/schema.cds` (por símbolo, com a linha de hoje):

- [ ] Entidades: `Systems :133` · `Sources :151` (comentário da política `:152-153`) · `Rules :185` (`versions` Composition `:204`) · `RuleMatrices :225` (`@assert.unique` name `:224`; 4 Compositions `:261-264`) · `MatrixRules :274` · `MatrixVersions :292` · `MatrixSources :310` · `MatrixNotificationTargets :326` · `RuleVersions :341` · `ContentPacks :356` (fk `matrix` `:369`) · `Events :383` (`source not null` `:384`; unique `:400`) · `Jobs :413` (`source :416`, `matrix :417` — "NULL = job legado") · `Findings :445` (`rule not null :447`, `matrix :451`; unique `:469`) · `Notifications :478` (`matrix :483`) · `CooldownStates :498` (keys `rule :499`, `source :500`, `matrix :507`) · `Extractions :582` (`source :584`, `matrix :585`; `objects` Composition **`:602`**) · `ObjectRegistry :617` (`accesses` Composition **`:629`**) · `ObjectAccessLog :637`.
- [ ] `grep -c "Composition of many ObjectRegistry\|Composition of many ObjectAccessLog" db/schema.cds` → **2** (viram Association na ETAPA 6).
- [ ] `grep -c "assert.unique" db/schema.cds` → **5** hits: comentário `:153` + 4 reais (`:224`, `:325`, `:400`, `:469`) — a constraint de `Sources` é nova.

Exposição, contrato e testes:

- [ ] `srv/service.cds`: pais graváveis `Systems :37` · `Sources :45` · `Rules :53` · `RuleMatrices :70`; filhas operacionais `@readonly` (`:56` em diante — `Events`, `Findings`, `Jobs`, `Extractions :131`, `ObjectRegistry :140` etc.).
- [ ] `docs/api/00_Contrato_de_Erro.md` §6: as 3 chaves JÁ estão na tabela — `payload_property_unknown` (400, `{property}`,`{entity}`), `entity_duplicate_key` (409, `{entity}`,`{key}`), `entity_has_children` (409, `{entity}`,`{children}`,`{count}`) — e a §6.2 já diz "Emitida pelo guard transversal de payload" (o guard que esta entrega cria; a doc descreve o emissor antes de ele existir — mesma classe do achado da DT de i18n).
- [ ] `test/integration/test-rule-motor.js`: TC-F2-3b em `:254` (erro REAL do driver na PK — molde da prova de constraint).
- [ ] Harvest (P1): `ls ../sentinel/srv/lib/duplicate-guard.js ../sentinel/srv/lib/strict-payload-guard.js ../sentinel/srv/lib/referential-integrity.js ../sentinel/srv/lib/org-integrity-guards.js ../sentinel/test/lib/test-referential-integrity.js` → os 5 existem.
- [ ] Ausências (arquivos novos): `ls srv/lib/referential-integrity.js srv/lib/strict-payload.js test/integration/test-cud-guardrails.js test/lib/test-referential-map.js` → **nenhum existe**.
- [ ] ADR: `grep -n "^Aceita" docs/architecture/adr/ADR-0030-unicidade-de-identificadores-naturais-constraint-x-politica.md` → 1 hit (sem ele, G2-constraint não entra — premissa caiu, PARAR).

### 0.2 Baseline

- [ ] `npm test` → anotar o sumário completo (hoje: 26 suítes / 26 pass) na tabela de findings — só regressões vs ele contam.
- [ ] `npm run lint` → exit 0 (portão da entrega anterior; os arquivos novos desta entrega têm de mantê-lo verde).
- [ ] `git log --oneline -1` → anotar o HEAD.

**Runtime:** n/a (only static) — leitura/verificação; o `npm test` de 0.2 apenas registra o estado pré-entrega.

---

## ETAPA 1 — Probes P7: medir ANTES de escrever (Complexidade: Média — bloqueador informativo)

**Arquivos:** scripts descartáveis no scratchpad da sessão; registro em `docs/standards/pitfalls.md` (probe b) e na tabela de findings. Nenhum arquivo de produção é editado nesta etapa.

Probes exigidas pelo PLAN §8 etapa 0 (P7 — contrato não se supõe). Escrever UM script `cds.test` descartável no scratchpad que suba o serviço real (molde de bootstrap: `test/integration/test-systems.js`) e execute (a), (d) e (e); (b) no mesmo script; (c) contra o DEV.

### 1.1 (a+e) Hook `this.on('error')` + baseline do 500 cru

1. Com o serviço de teste no ar, `POST /main/RuleMatrices {name:'ProbeDup'}` duas vezes (usuário privileged do harness). **Registrar status e body da 2ª** — é o baseline do TC-GRD-1 (o PLAN §1.2 estima 500 cru; medir, não supor).
2. Registrar um `this.on('error', (err, req) => { … })` de teste no serviço (via `cds.services` no próprio script, antes dos requests) que (i) logue a invocação, (ii) mute `err.code/err.message/err.status`. Repetir o POST duplicado e responder: o hook foi invocado? A mutação chegou na resposta HTTP? É síncrono (API do cds 10)?
3. Provocar um `req.reject` tipado qualquer (ex.: CREATE de Source com cadência abaixo do piso) e responder: o hook é invocado também para rejects? (Alimenta a tabela de corrida §3.5 — em qualquer resultado, o discriminador numérico protege os 409 específicos.)
4. **Decisão já tomada:** hook utilizável → mecanismo A (§3.1); caso contrário → fallback B (`this.on(['CREATE','UPDATE','DELETE'], '*', next)` com try/catch em volta do `next()`), sem parada.

### 1.2 (d) Shape da `message` de UNIQUE (insumo do `entityLabelFromDbError`)

No mesmo script, provocar a violação em **nível de banco** (INSERT direto duplicado em `RuleMatrices`, molde TC-F2-3b) e capturar o erro cru do sqlite: registrar `code`, `errcode` e a **string completa** de `errstr`/`message` (hipótese do PLAN: `/UNIQUE constraint failed:\s*([^.\s]+)\.(\w+)/`). Para HANA: o contrato medido (`errors.js:173-183`) dá `message: 'unique constraint violated: …'`; **se** houver acesso ao DEV (runbook), confirmar o texto completo com um INSERT duplicado numa tabela de teste; sem acesso, escrever o parse defensivo sobre o prefixo medido e registrar a confirmação como pendente na probe (c).

### 1.3 (b) Action com parâmetro desconhecido

`POST /main/<action existente>` (ex.: `checkSourceDestination`) com um parâmetro a mais no body. Registrar o comportamento nativo do cds 10 (aceita em silêncio? 400?) em `docs/standards/pitfalls.md` (item novo, molde dos existentes, com data e versão do cds). **Se aceitar em silêncio:** abrir `DT-CTX-STRICT-ACTIONS-01` na ETAPA 10 (decisão de resíduo já fechada — PLAN §3.4; actions ficam fora do G3 nesta entrega).

### 1.4 (c) Duplicatas pré-existentes no DEV (pré-condição da constraint — ADR-0030 Decisão 4)

Seguir o [runbook](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md) para acesso SQL ao container do tenant DEV e rodar:

```sql
SELECT TRIM(DESTINATIONNAME) AS D, COUNT(*) AS N FROM MAV_CONTEXT_SOURCES GROUP BY TRIM(DESTINATIONNAME) HAVING COUNT(*) > 1;
```

- **0 linhas** → constraint entra na ETAPA 6 (caminho normal do ADR).
- **>0 linhas** → a constraint **NÃO entra** nesta execução: registrar `DT-CTX-DESTNAME-DUP-CLEANUP-01` (Alta) na ETAPA 10 com as linhas encontradas, a limpeza como **ato do operador** e a linha de schema pronta para entrar depois; o restante do G2 (trim) segue.
- **Sem acesso** (login/credencial indisponível) → a constraint **entra** (decisão do ADR vale) **e** abre-se `DT-VALIDATION-RUNTIME-PENDING-<NN>` com o comando SQL acima, output esperado `0 linhas` e bloqueador `acesso ao HANA do DEV (runbook)` — o par **não** é arquivado com ela aberta.

### Validação da Etapa 1

**Estática:**

- [ ] `grep -n "cds 10\|parâmetro desconhecido" docs/standards/pitfalls.md` → item novo da probe (b) presente e datado.

**Runtime:**

- [ ] Os 4 resultados (a/e, d, b, c) registrados **verbatim** na tabela de findings: status/code do baseline duplicado, veredito do hook (A ou fallback B), string real da message sqlite, comportamento de action, contagem de duplicatas (ou a via sem-acesso).

**Após concluir:** documentar findings (obrigatório: F-probe com os 4 resultados).

---

## ETAPA 2 — `srv/lib/errors.js`: as 3 chaves reservadas + `entityLabelFromDbError` (Complexidade: Média)

**Arquivos:** `srv/lib/errors.js`

### 2.1 MESSAGES (bloco `MESSAGES`, junto às demais; padrão rico causa+remediação)

```js
entity_duplicate_key:     "Já existe {entity} com {key}. Recarregue a lista — outro usuário pode ter criado o registro há instantes.",
entity_has_children:      "Não é possível excluir {entity}: {children} ({count} registro(s) no total). Exclua ou desvincule os dependentes primeiro — ou desative em vez de excluir.",
payload_property_unknown: "Propriedade(s) inexistente(s) no modelo de {entity}: {property}. Verifique a grafia — o servidor descartaria esses valores em silêncio.",
```

Sem ICU: `interpolate` (`:110`) só casa `/\{(\w+)\}/` — os builders SEMPRE preenchem os placeholders (regra 3 do contrato).

### 2.2 Builders (exportados em `module.exports` `:460`)

```js
/** 409 — violação de UNIQUE/PK convertida pelo hook G1. label/key são best-effort
 *  (parse da message do driver): NUNCA ecoar nome físico de tabela ao cliente. */
function entityDuplicateKey(label, key) {
  return buildError('entity_duplicate_key', 409, {
    entity: label ? `um registro em '${label}'` : 'um registro',
    key:    key   ? `'${key}' repetido`         : 'esses valores únicos',
  });
}
/** 409 — DELETE bloqueado por dependentes (G4). children: "3 Sources, 12 Events". */
function entityHasChildren(entity, children, count) {
  return buildError('entity_has_children', 409, { entity, children, count });
}
/** 400 — campo inexistente no modelo (G3). property: "descrption" ou "a, b". */
function payloadPropertyUnknown(entity, property) {
  return buildError('payload_property_unknown', 400, { entity, property });
}
```

### 2.3 `entityLabelFromDbError(err)` → `{ label, key } | null`

Parse best-effort da `message`/`errstr` do driver usando o **shape medido na ETAPA 1.2** (colar o shape no comentário in-loco, no molde do contrato `:168-189`, com data). Resolução nome-físico→entidade via mapa **lazy** construído de `cds.model` (só `kind: 'entity'` com tabela própria, sem `query`/`projection` — adaptação de `../sentinel/srv/lib/duplicate-guard.js:112-133`). Não reconheceu → `null` (o builder cai no fallback neutro). Exportar também.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "entity_duplicate_key\|entity_has_children\|payload_property_unknown" srv/lib/errors.js` → **6** (3 MESSAGES + 3 builders)
- [ ] `grep -n "entityLabelFromDbError" srv/lib/errors.js` → definição + export
- [ ] `node --check srv/lib/errors.js` → sem erro; `npx eslint srv/lib/errors.js` → 0 erros

**Runtime:**

- [ ] Comando: `node -e "const e=require('./srv/lib/errors.js');const x=e.entityDuplicateKey(null,null);console.log(x.code,x.status,/\{/.test(x.message))"`
  Output esperado: `entity_duplicate_key 409 false` (fallbacks preenchem; nenhum placeholder literal vaza)

**Após concluir:** documentar findings.

---

## ETAPA 3 — `srv/service.js`: G1 hook + G6 enum + G2 trim persistido (Complexidade: Média)

**Arquivos:** `srv/service.js`

### 3.1 G1 — hook global (mecanismo A; se a probe 1.1 mandou B, o wrapper equivalente)

Logo após `module.exports = cds.service.impl(function () {` (`:239`) — ficará **abaixo** do `registerStrictPayload(this)` que a ETAPA 5 insere acima dele:

```js
// G1 (PLAN_CTX_GUARDRAILS_CUD §3.1): violação de UNIQUE/PK do banco vira 409
// tipado. Discriminador NUMÉRICO (errors.js:190) — nenhum 409 específico do
// repo tem code numérico, então rule_version_conflict etc. passam intactos.
this.on('error', (err, req) => {
  if (!isUniqueViolation(err)) return;
  const { label, key } = entityLabelFromDbError(err) ?? {};
  const conflict = entityDuplicateKey(label, key);
  err.sqlCode = err.code;
  err.code = conflict.code; err.message = conflict.message;
  err.status = err.statusCode = 409;
});
```

Ajustar o import de `./errors` (`:27`) para incluir os 3 builders novos + `entityLabelFromDbError`.

### 3.2 G6 — `notificationChannel` no enum

No boot (junto a `:249-252`): `const CHANNEL_VALUES = enumValues('mav.context.ChannelType');` — conferir o FQN real do type no schema antes de escrever (grep `ChannelType` em `db/schema.cds`); nos `before` de `RuleMatrices` CREATE (`:954`) e UPDATE (`:990`), batch-aware:

```js
for (const entry of Array.isArray(req.data) ? req.data : [req.data]) {
  const v = entry?.notificationChannel;
  if (v !== undefined && v !== null && !CHANNEL_VALUES.includes(v)) {
    return req.reject(fieldInvalidValue('notificationChannel', v, CHANNEL_VALUES));
  }
}
```

### 3.3 G2 — trim persistido

No `before` de `Sources` (`:383-395`), após o guard de unicidade: normalizar **o que será gravado** (hoje só a comparação usa trim) — para cada entrada com `destinationName` presente, `entry.destinationName = String(entry.destinationName).trim()`. O call site literal `req.data.destinationName = ` (ou por entrada, no laço batch) é o que o §7 do PLAN localiza.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -n "this.on('error'" srv/service.js` → 1 hit (ou o wrapper B, com comentário citando a probe)
- [ ] `grep -n "CHANNEL_VALUES" srv/service.js` → boot + 2 usos (CREATE/UPDATE)
- [ ] `grep -n "destinationName = String" srv/service.js` → 1 hit dentro do `before` de Sources
- [ ] `node --check srv/service.js` → sem erro; `npx eslint srv/service.js` → 0 erros

**Runtime:**

- [ ] Comando: `node test/integration/test-rule-motor.js` → mesma contagem do baseline, exit 0 (TC-F2-3/3b provam que `rule_version_conflict` segue intacto com o hook no ar)
- [ ] Comando: `node test/integration/test-systems.js` → baseline, exit 0

**Após concluir:** documentar findings.

---

## ETAPA 4 — `srv/lib/referential-integrity.js` + handlers G4 (Complexidade: Alta)

**Arquivos:** `srv/lib/referential-integrity.js` (**novo**), `srv/service.js`

Ler antes: `../sentinel/srv/lib/referential-integrity.js:27-99` e `org-integrity-guards.js:28` (adaptação, não cópia literal — P1).

### 4.1 O mapa canônico (fonte única — a tabela §3.3 do PLAN em código, 15 arestas + 5 kept)

Shape de cada entrada (as duas primeiras, como molde exato):

```js
const CHILD_EDGES = [
  { parent: 'mav.context.Systems', edges: [
    { entity: 'mav.context.Sources', fk: 'system_ID', mode: 'BLOQUEIA', label: 'Sources' }, // âncora do wizard; desanexar é ato explícito (PATCH system=null)
  ]},
  { parent: 'mav.context.Sources', edges: [
    { entity: 'mav.context.Events', fk: 'source_ID', mode: 'BLOQUEIA', label: 'Events' },   // histórico imutável; remediação: enabled=false
    // … demais arestas conforme a lista fechada abaixo
  ]},
  // …
];
```

**A lista fechada (é aqui que transcrição errada vira guard furado):** o mapa REAL, aresta a aresta — `Systems` tem **1** filha direta (`Sources.system_ID`, BLOQUEIA); `Sources` tem 5 (`Events.source_ID` BLOQUEIA · `Extractions.source_ID` BLOQUEIA · `MatrixSources.source_ID` BLOQUEIA · `CooldownStates.source_ID` LIMPA · `Jobs.source_ID` BLOQUEIA_ATIVOS_ANULA_TERMINAIS com `activeWhere: { status: { in: ['QUEUED','RUNNING'] } }`); `Rules` tem 3 (`MatrixRules.rule_ID` BLOQUEIA · `Findings.rule_ID` BLOQUEIA · `CooldownStates.rule_ID` LIMPA); `RuleMatrices` tem 6 (`Findings.matrix_ID` BLOQUEIA · `Notifications.matrix_ID` BLOQUEIA · `Extractions.matrix_ID` BLOQUEIA · `ContentPacks.matrix_ID` BLOQUEIA · `Jobs.matrix_ID` BLOQUEIA_ATIVOS_ANULA_TERMINAIS · `CooldownStates.matrix_ID` LIMPA). Total: **15**. `COMPOSITION_KEPT` (lado filho): `MatrixRules.matrix_ID`, `MatrixVersions.matrix_ID`, `MatrixSources.matrix_ID`, `MatrixNotificationTargets.matrix_ID`, `RuleVersions.rule_ID` — **5**. (15 + 5 = as 20 arestas managed do CSN cujo alvo é um dos 4 pais — conferido no schema em 2026-08-14.) Cada entrada BLOQUEIA leva `label` legível (vai na mensagem) e justificativa curta em comentário (da tabela §3.3).

### 4.2 Helpers (mesma tx do request — `cds.tx(req)` dos handlers)

```js
async function findBlockers(tx, parent, ids)      // por aresta BLOQUEIA*: SELECT count; p/ *_ATIVOS: count só do activeWhere
                                                  // → [{ label, count }] com count > 0; Number(row.c) sempre
function formatBlockers(list)                     // "2 Sources, 12 Events" (ordem do mapa) — placeholder {children}
async function cleanupOperationalRows(tx, parent, ids)  // arestas LIMPA: DELETE; ANULA_TERMINAIS: UPDATE … set fk=null
                                                        // WHERE fk in ids AND NOT activeWhere — SÓ chamado com findBlockers vazio
module.exports = { CHILD_EDGES, COMPOSITION_KEPT, findBlockers, formatBlockers, cleanupOperationalRows };
```

### 4.3 Handlers no service

- `this.before('DELETE', Systems, …)` e `this.before('DELETE', Sources, …)` — **novos**: `targetsOf(req, ['ID'])` → `findBlockers` → bloqueadores? `req.reject(entityHasChildren(<label da entidade>, formatBlockers(b), soma))` : `cleanupOperationalRows` e deixa o DELETE seguir.
- `Rules`: **estender** o handler existente `:507-530` — no ramo `DELETE`, após o guard managed (`:530`), mesma sequência.
- `RuleMatrices`: **estender** `:1028-1033` — guard managed primeiro, depois a sequência.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -c "BLOQUEIA" srv/lib/referential-integrity.js` → ≥ 11 (as arestas + os 2 modos mistos); `grep -c "COMPOSITION_KEPT" ` → ≥ 2 (definição + export)
- [ ] `grep -n "before('DELETE', Systems\|before('DELETE', Sources" srv/service.js` → **2 hits novos**
- [ ] `node --check` nos 2 arquivos; `npx eslint srv/lib/referential-integrity.js srv/service.js` → 0 erros

**Runtime:**

- [ ] Comando: `npm test` → **sem regressão vs baseline** (as suítes existentes criam e deletam entidades — qualquer aresta mal classificada quebra aqui; anotar contagens)

**Após concluir:** documentar findings.

---

## ETAPA 5 — `srv/lib/strict-payload.js` + registro dinâmico (Complexidade: Média)

**Arquivos:** `srv/lib/strict-payload.js` (**novo**), `srv/service.js`

Ler antes: `../sentinel/srv/lib/strict-payload-guard.js` (os furos do validador nativo estão documentados em `:10-40`).

### 5.1 O guard

```js
// assertKnownFields(entityDef, data, reject):
//   allowed = Object.keys(entityDef.elements)  ← CSN compilado: inclui FKs *_ID
//   entries = Array.isArray(data) ? data : [data]          // batch-aware
//   por entrada: extraneous = chaves fora de allowed; para elemento Composition
//   PRESENTE no payload, descer recursivo com o def do alvo (furo nº 1 do nativo)
//   extraneous.length → reject(payloadPropertyUnknown(<nome curto da entidade>, lista))
// registerStrictPayload(srv): for (const def of Object.values(srv.entities))
//   if (!def['@readonly']) srv.before(['CREATE','UPDATE'], def, (req) => …)
```

### 5.2 Registro — a PRIMEIRA instrução do impl

`registerStrictPayload(this)` entra como **primeira linha** do corpo do impl (`srv/service.js:239`), **acima** do hook G1 da ETAPA 3 e de todo `this.before` — no CAP, a ordem de execução dos `before` é a ordem de registro; nada além da posição garante o §3.6 do PLAN.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -n "registerStrictPayload(this)" srv/service.js` → 1 hit, **linha menor** que a do primeiro `this.before` do arquivo
- [ ] `node --check` nos 2 arquivos; `npx eslint srv/lib/strict-payload.js` → 0 erros

**Runtime:**

- [ ] Comando: `npm test` → **sem regressão vs baseline** — este é o TC-GRD-5 de retrocompat antecipado: TODOS os CREATEs/UPDATEs válidos das 26 suítes passam pelo guard novo; qualquer falso positivo (campo técnico fora da allowlist) aparece aqui e se corrige NA etapa (R2)

**Após concluir:** documentar findings.

---

## ETAPA 6 — `db/schema.cds`: G5 Composition→Association + G2 constraint (Complexidade: Média)

**Arquivos:** `db/schema.cds`

### 6.1 Baseline do DDL — ANTES de editar

`npx cds compile db --to sql > <scratchpad>/ddl-baseline.sql` (exit 0).

### 6.2 G5 — matar o deep-delete da trilha

- `:602` `objects : Composition of many ObjectRegistry on objects.extraction = $self;` → `Association to many ObjectRegistry on objects.extraction = $self;`
- `:629` `accesses : Composition of many ObjectAccessLog on accesses.registry = $self;` → `Association to many ObjectAccessLog on accesses.registry = $self;`
- Comentário in-loco em cada uma citando a `DT-CTX-TRILHA-COMPOSITION-01` e o TC-GRD-10 (prova de preservação).

### 6.3 G2 — constraint (condicionada ao resultado da probe 1.4)

Se a probe 1.4 liberou (0 duplicatas, ou via sem-acesso com a DT-VALIDATION aberta): anotação de **entidade** sobre `Sources` + atualização do comentário `:152-153` (que hoje explica a ausência — passa a citar o ADR-0030):

```cds
@assert.unique: { destination: [destinationName] }
entity Sources : cuid, managed {
```

Se a probe encontrou duplicatas: **pular** este item (a linha acima vai pronta para a DT de limpeza) e seguir.

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c "Composition of many ObjectRegistry\|Composition of many ObjectAccessLog" db/schema.cds` → **0**
- [ ] Com constraint: `grep -n "assert.unique: { destination" db/schema.cds` → 1 hit imediatamente acima de `entity Sources`
- [ ] `npx cds compile srv` → exit 0

**Runtime:**

- [ ] Comando: `npx cds compile db --to sql > <scratchpad>/ddl-after.sql && diff <scratchpad>/ddl-baseline.sql <scratchpad>/ddl-after.sql`
  Output esperado (**prova do G5**): diff **vazio** OU contendo **somente** a `UNIQUE` nova de `SOURCES.DESTINATIONNAME` — qualquer outra linha no diff é premissa caída (Composition unmanaged com `on` não deveria mudar DDL): PARAR e investigar

**Após concluir:** documentar findings.

---

## ETAPA 7 — Suítes novas TC-GRD-1..14 + mutações (Complexidade: Alta)

**Arquivos:** `test/integration/test-cud-guardrails.js` (**novo**), `test/lib/test-referential-map.js` (**novo**)

### 7.1 `test/integration/test-cud-guardrails.js` — runtime dos guards (cds.test, molde `test-systems.js`; saída via fd 2, Diretiva 8)

Casos (tabela §5.1 do PLAN — implementar todos; IDs literais `TC-GRD-*`):

- **TC-GRD-1** — POST `RuleMatrices` duplicado → **409** `entity_duplicate_key`; asserta TAMBÉM que a mensagem OU cita `RuleMatrices` OU não contém nome físico (`/MAV_CONTEXT_/` ausente) — regra de segurança do §3.1.
- **TC-GRD-2** (proibitivo) — corrida de publicação (reuso do cenário TC-F2-3) → `rule_version_conflict` intacto, **não** `entity_duplicate_key`.
- **TC-GRD-3** — erro não-unique (404/400 tipado) atravessa o hook com code original.
- **TC-GRD-4** — `POST Systems {name, descrption:'typo'}` → **400** `payload_property_unknown` com `descrption` na mensagem. **(Escopo revisto pelo F7:** o que o caso prova é o **`code` do produto** no erro; a detecção é do CAP. Sem a conversão do hook, o erro chega sem `code` e o caso falha — discriminador honesto.)
- **TC-GRD-5** — INSERT array com 1 entrada válida + 1 com campo estranho → 400 nomeando o campo; CREATE 100% válido → sucesso (nada regride).
- **TC-GRD-6** — `POST RuleMatrices` com `bindings:[{campoFalso:1}]` → 400 `payload_property_unknown` nomeando `campoFalso` (o CAP desce na Composition; a conversão preserva o nível aninhado no `{entity}`).
- **TC-GRD-7** — System com 2 Sources; Source com Events → `DELETE` → **409** `entity_has_children` com "2 Sources"/contagem; SQL (db.run SELECT) prova pai e filhas intactos.
- **TC-GRD-8** — Source sem bloqueadores, com CooldownStates e Job COMPLETED → DELETE ok; SQL: CooldownStates da fonte = 0, Job com `source_ID` NULL.
- **TC-GRD-8b** (atomicidade, R6) — mesmo setup; registrar **no teste** (após o boot, logo ordem de registro posterior ao guard) um `srv.before('DELETE', 'Sources', () => { throw new Error('boom-8b') })` → DELETE falha → SQL **pós-rollback**: CooldownStates com a contagem original e `Jobs.source_ID` **não** nulo — nada limpo fora da tx. Remover/desativar o before extra ao fim do caso.
- **TC-GRD-9** — Rules com vínculo / RuleMatrices com Finding → 409 nos dois; matriz **managed** continua barrada ANTES pelo guard existente (asserta o code managed, não `entity_has_children`).
- **TC-GRD-10** — semear Extraction+ObjectRegistry+ObjectAccessLog; `db.run(DELETE.from(...))` do Registry e da Extraction → linhas de `ObjectRegistry`/`ObjectAccessLog` **permanecem** (deep-delete morto; é a probe da DT invertida).
- **TC-GRD-11** — CREATE/UPDATE matriz com `notificationChannel:'PIGEON'` → 400 `field_invalid_value` listando os aceitos; `copyMatrix` de matriz válida segue funcionando.
- **TC-GRD-12** — (a) `POST Sources {destinationName:' d1 '}` → SQL: gravado `d1`; (b) 2º CREATE `d1` via service → 409 (`source_destination_taken` — o pré-check continua dono do caminho comum); (c) **com a constraint entregue**: INSERT db-level duplicado (molde TC-F2-3b) → erro do driver com `isUniqueViolation(e) === true` (a constraint existe no DDL de verdade).

### 7.2 `test/lib/test-referential-map.js` — o mapa não defasa (node puro + `cds.load`, molde `../sentinel/test/lib/test-referential-integrity.js`)

- SKIP 42 **somente** se `require('@sap/cds')` falhar (com linha `SKIP:`) — lição F4 da entrega anterior: SKIP indevido é guarda inerte.
- `cds.load('db')` → reflect; enumerar **elementos Association/Composition gerenciados (sem `on`)** de todas as entidades `mav.context.*` cujo `target` ∈ {Systems, Sources, Rules, RuleMatrices}.
- **TC-GRD-13**: cada aresta encontrada está em `CHILD_EDGES` (por `entity`+`fk` = `<elemento>_ID`) OU em `COMPOSITION_KEPT`; anti-vacuidade: **≥ 15** arestas classificadas encontradas (hoje o total é 20 — 15 + 5; se o número mudar, é o schema que mudou e o caso DEVE acusar).
- **TC-GRD-14** (mutação embutida): com o CSN **em memória**, injetar uma aresta fake (elemento extra apontando para `Sources`) e rodar a checagem de novo → tem de FALHAR nomeando `entidade.elemento`; e remover uma entrada do mapa (cópia em memória) → FAIL idem. (Nenhuma edição de arquivo — a mutação é sobre as estruturas em memória.)

### 7.3 Mutações de prova (edição + revert com `git hash-object` conferido — nunca `git checkout`)

| # | Mutação | Caso que TEM de falhar |
|---|---|---|
| M-GRD-1 | Comentar o registro do hook G1 (`this.on('error'` …) | TC-GRD-1 |
| M-GRD-2 | Remover a aresta `Events.source_ID` do `CHILD_EDGES` | TC-GRD-7 **e** TC-GRD-13 |
| M-GRD-3 | Comentar o **ramo G3** do hook de erro (a conversão `parseUnknownProperty` → `payloadPropertyUnknown`) — alvo mudado na execução pelo finding F7: não existe `registerStrictPayload` a comentar, porque a detecção é do próprio CAP | TC-GRD-4 |
| M-GRD-4 | Voltar `:629` para `Composition of many ObjectAccessLog` | TC-GRD-10 |

### Validação da Etapa 7

**Estática:**

- [ ] `grep -c "await check('TC-GRD-" test/integration/test-cud-guardrails.js` → **13** (1..12 + 8b); `grep -c "TC-GRD-13\|TC-GRD-14" test/lib/test-referential-map.js` → ≥ 2
- [ ] `node --check` nos 2 arquivos; `npx eslint test/` → 0 erros

**Runtime:**

- [ ] Comando: `node test/integration/test-cud-guardrails.js` → `OK — 13 caso(s), nenhum falhou.`, exit 0
- [ ] Comando: `node test/lib/test-referential-map.js` → `OK — <N> caso(s)…`, exit 0 (como PASS, **não** SKIP — eslint da entrega anterior provou o custo de um SKIP falso)
- [ ] Cada mutação M-GRD-1..4 aplicada → o(s) caso(s) alvo FALHAM (exit 1 nomeando o caso) → revertida → hash idêntico → suíte verde

**Após concluir:** documentar findings.

---

## ETAPA 8 — Docs de API + coleção de requests (Complexidade: Baixa)

**Arquivos:** `docs/api/00_Contrato_de_Erro.md`, `docs/api/01_Motor_de_Regras.md`, `docs/api/02_Ingestao_e_Fontes.md`, `docs/api/requests/01_motor_de_regras.http`, `docs/api/requests/ingestao.http`

1. **Contrato de erro §6**: as 3 chaves saem de reservadas a **implementadas** — nomear o emissor real de cada uma (hook G1 em `srv/service.js` / guard `srv/lib/strict-payload.js` / guard `srv/lib/referential-integrity.js` + builders de `errors.js`), no formato local da tabela/§6.2; revisar a §6.2 para continuar verdadeira (ela já diz "guard transversal de payload" — agora ele existe; conferir a frase inteira).
2. **`01_Motor_de_Regras.md`**: comportamento novo de `DELETE Rules`/`DELETE RuleMatrices` (409 `entity_has_children`; invariante "matriz com histórico não se exclui — desativa-se") e o 409 genérico de CREATE duplicado.
3. **`02_Ingestao_e_Fontes.md`**: `DELETE Systems/Sources` (409 com contagem; remediação), payload estrito (400), trim persistido + constraint de `destinationName` (citar ADR-0030).
4. **Coleção `.http`** (formato REST Client existente): casos novos executáveis — POST duplicado → 409; POST com campo desconhecido → 400; DELETE bloqueado → 409 (em `ingestao.http` para Systems/Sources; em `01_motor_de_regras.http` para Rules/RuleMatrices).

### Validação da Etapa 8

**Estática:**

- [ ] `grep -c "strict-payload\|referential-integrity" docs/api/00_Contrato_de_Erro.md` → ≥ 2 (emissores nomeados)
- [ ] `grep -c "entity_has_children" docs/api/01_Motor_de_Regras.md docs/api/02_Ingestao_e_Fontes.md` → ≥ 1 em cada
- [ ] `grep -c "entity_has_children\|payload_property_unknown" docs/api/requests/ingestao.http` → ≥ 2 (casos na coleção)

**Runtime:** n/a (only static) — documentação; os comportamentos documentados são os provados pela ETAPA 7.

**Após concluir:** documentar findings.

---

## ETAPA 9 — Validação consolidada (Complexidade: Baixa)

**Arquivos:** somente execução.

Comparar contra o baseline da ETAPA 0.2 — só contam regressões introduzidas aqui. Os 4 portões do CI, na ordem:

**Runtime (obrigatória):**

- [ ] `npm run lint:docs` → exit 0
- [ ] `npm run lint` → exit 0 (os 4 arquivos novos entram no portão da entrega anterior)
- [ ] `npm test` → baseline **+ 2 suítes novas** (`test-cud-guardrails` e `test-referential-map`, ambas PASS), **0 FAIL**; anotar contagens
- [ ] `npx cds compile srv` → exit 0
- [ ] `node --check` sem erro nos JS tocados/criados: `srv/lib/errors.js`, `srv/service.js`, `srv/lib/referential-integrity.js`, `srv/lib/strict-payload.js`, `test/integration/test-cud-guardrails.js`, `test/lib/test-referential-map.js`

---

## ETAPA 10 — Sincronização de registries, fecho do PLAN e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/*`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/standards/pitfalls.md` (já tocado na E1), `docs/INDEX.md` (gerado), este PROMPT + PLAN associado.

Última etapa, sempre. **Operações git (commit/branch/push/PR/merge) NUNCA são etapa** — são exclusivas do operador humano.

### 10.1 DT resolvida por este PROMPT

- [ ] `DT-CTX-TRILHA-COMPOSITION-01` — fechar **via skill `/close-dt`** (ela confere o DoD de 3 portas da DT — guarda: as 2 Associations no schema; call site: o schema é o call site + TC-GRD-10 como discriminador provado por M-GRD-4 — e executa a dança RESOLVIDA → remoções em CONSOLIDADA/PENDENTES).

### 10.2 Desfechos registrados SEM mover entradas

- [ ] `DT-CTX-SOURCE-UNIQUE-INERTE-01` (CONSOLIDADA §8): registrar na entrada o desfecho técnico do resíduo TOCTOU — com constraint entregue: "fechado por este PLAN" + `db/schema.cds:<linha da constraint>` + TC-GRD-12(c); sem constraint (duplicatas na probe 1.4): resíduo intacto + motivo + DT de limpeza. A entrada **permanece** ⚠️ PARCIAL nos registries — o rito de fecho é do [PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md) C4.
- [ ] `DT-CTX-I18N-BACKEND-01` (CONSOLIDADA §8): acrescentar 1 linha no inventário — as 3 mensagens novas de `errors.js` (`entity_duplicate_key`, `entity_has_children`, `payload_property_unknown`) nascem pt-BR e entram no escopo da frente 1 (erros).

### 10.3 DTs novas condicionais (nascem nos DOIS registries no mesmo ato)

- [ ] `DT-CTX-STRICT-ACTIONS-01` — **somente se** a probe 1.3 mostrou que o cds 10 aceita parâmetro desconhecido de action em silêncio (Média; aponta o pitfalls.md da probe e o guard G3 como referência de implementação).
- [ ] `DT-CTX-DESTNAME-DUP-CLEANUP-01` — **somente se** a probe 1.4 encontrou duplicatas (Alta; linhas encontradas + limpeza como ato do operador + a linha de constraint pronta).
- [ ] `DT-VALIDATION-RUNTIME-PENDING-<NN>` — **somente se** a via sem-acesso da probe 1.4 foi usada (comando SQL + output esperado + bloqueador; o par **não** é arquivado com ela aberta).

### 10.4 Fecho do PLAN e arquivamento (somente com as 3 portas atravessadas e sem DT-VALIDATION pendente)

- [ ] Marco de execução na RESOLVIDA (seção dedicada a este PROMPT: sumário, contagens, mutações, DTs).
- [ ] No PLAN: `**Status:**` → `Executado` + **nota de fecho** (formato PLAN_GUIDE §7 — o que a execução provou; o que ela ensinou sobre o desenho; sucessores).
- [ ] Mover PROMPT **e** PLAN para `docs/work/done/`; **reapontar os links relativos do próprio par movido** (`PLAN_CTX_*.md` irmãos → `../`; `../architecture|api|standards|operations/...` → `../../...`).
- [ ] Links de terceiros: `grep -rn "PLAN_CTX_GUARDRAILS_CUD\|PROMPT_CTX_GUARDRAILS_CUD" docs/ srv/ test/ | grep -v "/done/"` — corrigir **cada hit** para o caminho `done/` (lição F9 da entrega anterior: grepar pelo **nome puro**, não por `work/<nome>`; PLANs irmãos linkam por nome de irmão).
- [ ] `npm run gen:index` e `npm run lint:docs` → exit 0 (rede definitiva de links).
- [ ] DoD parcial? **NÃO mover** — nota `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`

### Validação da Etapa 10

- [ ] `grep -r "DT-CTX-TRILHA-COMPOSITION-01" docs/debt/` → **0**; `grep -c "DT-CTX-TRILHA-COMPOSITION-01" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥ 1
- [ ] Para cada DT nova criada: presente na PENDENTES (1 linha) **e** na CONSOLIDADA (entrada)
- [ ] `ls docs/work/PROMPT_CTX_GUARDRAILS_CUD.md` → não existe; par presente em `done/`; `grep -n "Status:" docs/work/done/PLAN_CTX_GUARDRAILS_CUD.md` → `Executado`
- [ ] `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — sincronização de registries e arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas + baseline (bloqueador) | Baixa | somente leitura |
| 1 | Probes P7: hook on('error'), action, message do driver, duplicatas DEV | Média | scratchpad + pitfalls.md |
| 2 | 3 chaves reservadas + builders + `entityLabelFromDbError` | Média | `srv/lib/errors.js` |
| 3 | G1 hook + G6 enum + G2 trim persistido | Média | `srv/service.js` |
| 4 | Mapa canônico + helpers + handlers G4 | Alta | `srv/lib/referential-integrity.js`, `srv/service.js` |
| 5 | Payload estrito + registro dinâmico (1ª instrução do impl) | Média | `srv/lib/strict-payload.js`, `srv/service.js` |
| 6 | G5 Composition→Association + G2 constraint + diff DDL | Média | `db/schema.cds` |
| 7 | TC-GRD-1..14 + mutações M-GRD-1..4 | Alta | 2 suítes novas |
| 8 | Contrato de erro + docs de API + coleção .http | Baixa | `docs/api/*` |
| 9 | Validação consolidada (4 portões) | Baixa | somente execução |
| 10 | /close-dt da TRILHA + desfechos + DTs novas + arquivamento | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10. A 6 pode rodar antes da 4/5 (não há dependência), mas a ordem acima mantém o diff DDL perto dos testes que o provam; 2→3→4→5 são encadeadas (imports); a 7 exige 2–6 completas.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 1 | Info | **Probe (a)+(e) — o hook `this.on('error')` do cds 10.0.5 serve, e o baseline do gap está medido.** Registro não lança; o hook é invocado **sincronamente**; a mutação in-place de `code`/`message`/`status` **chega à resposta** (`>>> MUTACAO CHEGOU? SIM`). Baseline do CREATE duplicado hoje, sem hook: `code="ERR_SQLITE_ERROR"`, `errcode=2067`, `status=undefined` (→ 500 no protocolo), `message="UNIQUE constraint failed: mav_context_RuleMatrices.name"` | Confirma o **mecanismo A** do PLAN §3.1; o fallback B fica sem uso | Nenhuma — segue o desenho decidido. Baseline anotado como valor esperado do TC-GRD-1 |
| F2 | 1 | **Média** | **Probe (a.3) — o hook É invocado também para `req.reject` tipado.** Medido: um `cadence_below_floor` passou pelo hook e, com um hook de teste que mutava incondicionalmente, virou `PROBE_MUTATED`. O PLAN §3.5 previa a dúvida ("a probe registra qual dos dois de fato vale") — o resultado é: a **não-propagação NÃO protege**; quem protege é **só** o discriminador numérico de `isUniqueViolation` (`errors.js:190`), que devolve `false` para code textual | Se algum dia o discriminador passar a casar por texto/genérico, **todo** erro tipado do repo vira `entity_duplicate_key` em silêncio — o hook global tem alcance sobre a superfície inteira | Nenhuma mudança de desenho (o hook real faz `if (!isUniqueViolation(err)) return;` na 1ª linha). O risco vira **teste**: TC-GRD-2 e TC-GRD-3 deixam de ser "bom ter" e passam a ser os guardiões dessa fronteira, com M-GRD-1 provando |
| F3 | 1 | Info | **Probe (d) — a regex hipotética do PLAN casa com o shape real.** sqlite: `message="UNIQUE constraint failed: mav_context_RuleMatrices.name"`; `/UNIQUE constraint failed:\s*([^.\s]+)\.(\w+)/` → tabela `mav_context_RuleMatrices`, coluna `name`. Nome físico = `<namespace com _>_<Entidade preservando caixa>` | Insumo do `entityLabelFromDbError`; confirma que o mapa nome-físico→entidade é necessário (o nome físico **não** pode ir ao cliente) | Regex adotada como medida (não como hipótese); shape colado no comentário in-loco da ETAPA 2. HANA continua com o contrato já medido em `errors.js:173-183` (code 301), sem re-medição possível nesta execução — ver F4 |
| F4 | 1 | **Alta** | **Probe (c) NÃO pôde rodar: token do Cloud Foundry expirado.** `cf target` responde do cache, mas qualquer chamada real devolve `The token expired, was revoked, or the token ID is incorrect. Please log back in to re-authenticate.` Re-autenticar é ato do operador (não se pede nem se insere credencial) | A pré-condição de dados da constraint (ADR-0030 Decisão 4 — 0 duplicatas de `destinationName` no DEV) fica **não verificada**; se houver duplicata, o `cds upgrade` do tenant falha no deploy | Via **"sem acesso"** já decidida no PROMPT §1.4: a constraint **entra** (a decisão do ADR vale) e abre-se `DT-VALIDATION-RUNTIME-PENDING-03` com comando, output esperado e bloqueador — **o par não é arquivado com ela aberta** |
| F5 | 1 | **Média** | **Probe (b) contradiz a premissa do PLAN §3.4: o cds 10 NÃO aceita parâmetro desconhecido de action em silêncio.** Medido com controle e experimento em duas actions: `checkSourceDestination` e `publishMatrix` com parâmetro extra → **400** `Property "<x>" does not exist in MainService.<action>`; sem o parâmetro extra, as mesmas chamadas chegam ao handler (erro de negócio) | O resíduo planejado deixa de existir: **`DT-CTX-STRICT-ACTIONS-01` NÃO será aberta** (a condição do PROMPT §10.3 era "se aceitar em silêncio") | Nenhum código. Registrado no `docs/standards/pitfalls.md` com a medição. **Ressalva honesta:** a recusa nativa vem **sem `code`** (`code=undefined`) — não segue o envelope de erro do produto; não é defeito desta entrega (nem do escopo G1–G6), mas fica anotado para quem cuidar do contrato de erro |
| F6 | 1 | Baixa | **Critério de validação da ETAPA 3 (trim persistido) é largo demais**: `grep -n "destinationName = String" srv/service.js` casa também `srv/service.js:1735` (`const destinationName = String(req.data?.destinationName ?? '').trim()`, pré-existente em outro handler) | O critério devolveria 2 hits e não discriminaria o call site novo | Critério trocado, na própria ETAPA 3, por `grep -n "entry.destinationName = String" srv/service.js` → 1 hit (o literal que a implementação usa). Mesma classe dos findings F5/F9 da entrega anterior — critério de grep escrito na redação não vale sem medição |

| F7 | 5 | **ALTA — reescopa o G3** | **A premissa central do G3 é falsa no cds 10.0.5: o CAP NÃO descarta campo desconhecido em silêncio.** O PLAN §1.1 e o §5.1 de `docs/standards/cap-backend.md` (que traz código de exemplo e afirma o descarte silencioso em `:129`) sustentavam o guard planejado. A leitura do harvest (`sentinel/srv/lib/strict-payload-guard.js:10-40`) levantou a suspeita e a probe mediu, com controle: **raiz de CREATE** → 400 `Property "descrption" does not exist in MainService.Systems`; **raiz de UPDATE** → 400; **dentro de Composition** (`bindings:[{campoFalso:1}]`) → 400 `... does not exist in bindings`; **chave de anotação** (`x@foo.bar`) → 400; **payload válido** → passa. Fonte confirmada: `node_modules/@sap/cds/lib/req/validate.js:71-75` (`cds.error(400, 'Property "${e}" does not exist in ${target}', {target})`) | Construir o guard como planejado seria **duplicar o framework**: ele nunca dispararia, TC-GRD-4/5/6 passariam por causa do validador nativo e a mutação M-GRD-3 ("desligar o guard") continuaria **verde** — guarda inerte com teste tautológico, exatamente o que o invariante 11 proíbe | **Caminho conservador do §10.3** (a alternativa "construir mesmo assim" não é defensável): o G3 vira **conversão**, não reimplementação — a mesma forma do G1. O que de fato faltava foi medido no objeto de erro: `status=400` e `target='MainService.Systems'`, mas **`code` ausente** — e o §1.1 do contrato manda o cliente rotear por `code`. `srv/lib/strict-payload.js` reconhece a recusa nativa (`parseUnknownProperty`) e o hook de erro a re-envelopa com a chave reservada `payload_property_unknown` + mensagem rica. Provado: raiz e aninhado passam a responder `code="payload_property_unknown"`, payload válido segue passando. O discriminador fica **honesto** — remover a conversão devolve um erro sem `code` e derruba TC-GRD-4. Consequências: (a) M-GRD-3 muda de alvo (comentar a conversão, não o registro); (b) o §5.1 de `cap-backend.md` está **factualmente errado** e é corrigido na ETAPA 8; (c) a mensagem da chave foi reescrita — dizia "o servidor descartaria esses valores em silêncio", o oposto do medido |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-VALIDATION-RUNTIME-PENDING-03 ✅ **FECHADA no mesmo dia** | 1 (probe c) | **Contagem de duplicatas de `Sources.destinationName` no tenant DEV** — pré-condição da constraint entregue (ADR-0030 Decisão 4): com duplicata pré-existente, o `cds upgrade` daquele tenant **falharia**. Aberta porque o token do CF estava expirado (re-autenticar é ato do operador); **fechada em 2026-08-14** assim que o operador restabeleceu a sessão — a contagem rodou pelo runbook §4 e devolveu **0 duplicatas** em 1 container de tenant (`90ea880a-…9715`, 1 fonte no total); o container `t0` é do provider e não tem o modelo do app. Registro completo na [RESOLVIDA §7](DIVIDA_TECNICA_RESOLVIDA.md) | **Alta** (resolvida) | A via "sem acesso" — entregar a constraint e abrir a DT — é a que o próprio PROMPT §1.4 decidiu de antemão; ela bloqueou o arquivamento pelo tempo exato em que a dúvida existiu. **Duas armadilhas medidas ao executar**, registradas na RESOLVIDA: o `hdi_user` do binding é design-time e dá `insufficient privilege` (o `user` de runtime é quem enxerga os objetos), e a 1ª versão do script de diagnóstico deu **falso verde** — declarou "0 linhas" com 0 containers consultados, porque zero-por-erro contava como zero |
| — (NÃO criada) | 1 (probe b) | `DT-CTX-STRICT-ACTIONS-01` **não foi aberta**: a condição do §10.3 era "se o CAP aceitar parâmetro desconhecido de action em silêncio", e a medição mostrou que ele **recusa** com 400 (finding F5) | — | Resíduo planejado que deixou de existir por medição |
| — (NÃO criada) | 1 (probe c) | `DT-CTX-DESTNAME-DUP-CLEANUP-01` **não foi aberta**: ela dependia de a probe **encontrar** duplicatas; a probe não pôde rodar, então não há achado a registrar — o que existe é a pendência de medir, que é a DT acima | — | Não inventar dívida sobre dado não medido |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

Manter somente em entrega CRÍTICA. NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO — persistência transacional (LIMPA/ANULA na tx do DELETE), mudança de semântica de schema (Composition→Association; constraint nova com upgrade de frota) e a superfície inteira de escrita do MainService (guard dinâmico em toda entidade gravável).

### Resumo de mudanças (factual)

- Hook global converte violação de UNIQUE/PK em 409 `entity_duplicate_key`; discriminador numérico preserva os 409 específicos.
- Guard dinâmico de payload estrito (400 `payload_property_unknown`) registrado como primeiro `before` de toda entidade gravável.
- `before DELETE` de Systems/Sources/Rules/RuleMatrices dirigido por mapa canônico de 15 arestas (+5 Compositions deliberadas); LIMPA/ANULA na mesma tx.
- `Extractions.objects` e `ObjectRegistry.accesses`: Composition → Association (deep-delete da trilha morto).
- `Sources.destinationName`: trim persistido + constraint de entidade (ADR-0030); `notificationChannel` validado contra o enum.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Hook de erro | `this.on('error')` em `srv/service.js` (G1) | POST duplicado em `RuleMatrices` → 409 `entity_duplicate_key`, nunca 500 | `node test/integration/test-cud-guardrails.js` → TC-GRD-1 ok; ou `POST /main/RuleMatrices` duplicado no DEV |
| Guard de payload | `registerStrictPayload` (1ª instrução do impl) | campo com typo → 400 nomeando; suíte inteira sem falso positivo | TC-GRD-4/5/6; `npm test` sem regressão |
| Mapa de arestas | `CHILD_EDGES` (15) + `COMPOSITION_KEPT` (5) | DELETE bloqueado com contagem; aresta nova → FAIL do teste CSN | TC-GRD-7/9/13; `node test/lib/test-referential-map.js` |
| Atomicidade | `cleanupOperationalRows` na tx do request | DELETE que falha após cleanup → rollback restaura CooldownStates/Jobs | TC-GRD-8b |
| Trilha de download | `db/schema.cds` `:602`/`:629` (Association) | DELETE db-level não cascateia | TC-GRD-10; probe da DT original invertida |
| Constraint | `@assert.unique { destination }` em Sources | INSERT db-level duplicado → erro 1555/2067 (sqlite) / 301 (HANA) | TC-GRD-12(c); no DEV: 2 INSERTs SQL duplicados |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| `@cap-js/sqlite` | erro de INSERT em UNIQUE/PK | `{ code:'ERR_SQLITE_ERROR', errcode:1555\|2067, errstr:'constraint failed' }` | `srv/lib/errors.js:168-189` (medido 2026-08-07) + probe E1.2 (message completa) |
| `@cap-js/hana` | idem, no DEV | `{ code:301, sqlState:'23000', message:'unique constraint violated: …' }` | idem |
| `@sap/cds` | `this.on('error')` (cds 10) | medido pela probe E1.1 (invocação, mutação in-place, rejects) | pitfalls.md + tabela de findings da execução |
| `@sap/cds` | `cds.load('db')` / reflect | `elements` com FKs `*_ID`; associations gerenciadas sem `on` = arestas FK | teste TC-GRD-13 (anti-vacuidade ≥15) |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| 500 cru voltando em CREATE duplicado | hook G1 não registrado / fallback B mal aplicado — conferir `grep "on('error'" srv/service.js` |
| 409 `entity_duplicate_key` onde deveria ser `rule_version_conflict` | discriminador deixou de ser numérico — `errors.js:190` mudou |
| CREATE legítimo levando 400 `payload_property_unknown` | allowlist não veio do CSN compilado (FK `*_ID` fora) — R2 |
| DELETE de Source "some" com Events órfãos | aresta fora do `CHILD_EDGES` — rodar `node test/lib/test-referential-map.js` |
| Upgrade de tenant falhando com erro de UNIQUE no deploy | duplicata pré-existente de `destinationName` — probe 1.4 / DT de limpeza |
| Trilha de download sumindo após DELETE | `:602`/`:629` regrediram para Composition — TC-GRD-10 |

### Comandos de smoke profundo

```bash
# 1) Guards de escrita ponta a ponta
node test/integration/test-cud-guardrails.js
# 2) O mapa cobre o schema atual
node test/lib/test-referential-map.js
# 3) DDL: nada além da UNIQUE nova
npx cds compile db --to sql | grep -i "unique\|DESTINATIONNAME" | head
# 4) No DEV (runbook): DELETE bloqueado de verdade
# DELETE /main/Sources(<id-com-eventos>) → 409 entity_has_children; SELECT COUNT(*) confirma nada sumiu
```

### Cobertura runtime conhecida

- **Suíte default:** TC-GRD-1..14 cobrem os 6 guards; TC-F2-3/3b seguem provando o caminho específico de publicação; as 26 suítes pré-existentes são a retrocompat do payload estrito e do mapa.
- **Opt-in / E2E:** nenhum — DELETE bloqueado contra HANA real só no smoke manual pós-deploy (comando 4).
- **Smoke manual obrigatório:** upgrade de frota com a constraint nova (deploy do operador; pré-condição = probe 1.4 limpa) e um DELETE bloqueado no DEV.
