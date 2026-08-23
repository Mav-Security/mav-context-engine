# PROMPT — Motor M2: vocabulário de avaliação expandido por categoria (ADR-0034)

**Ref:** [PLAN_CTX_MOTOR_VOCABULARIO.md](PLAN_CTX_MOTOR_VOCABULARIO.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); [ADR-0034](../../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md) (Aceita) · [ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md); implementação de referência: o regime de lista do M1 (`srv/connectors/normalize.js:187` + consumo `:332`) e o catálogo (`srv/lib/rule-attributes.js`); doc de API [01_Motor_de_Regras.md](../../api/01_Motor_de_Regras.md).
**Pré-requisito:** M1 executado e integrado ([done/PROMPT_CTX_MOTOR_DSL.md](PROMPT_CTX_MOTOR_DSL.md)) — verificado na ETAPA 0.
**Resultado:** evento `audit.configuration` novo no DEV carrega `isSystemUser` (e `loggedBy`/`operationType`/`onBehalfOf` quando o cru traz) em `Events.normalized` (SQL bruto); evento antigo permanece byte-idêntico; `GET /main/listRuleAttributes()` devolve **30 entradas** (26 AUDITLOG + 4 exclusivas S4), todas sem ponto, com `label`/`description` em pt e en; `dryRunRule` com árvore sobre `isSystemUser` responde 200 com `matched` coerente; `npm test` = baseline 48 + 1 suíte nova, 0 fail; 3 mutações M-VOC discriminam com revert por hash.

Entrega **aditiva sobre mecanismo provado** (append em listas por mapper + catálogo derivado + anotação): sem worker novo, sem máquina de estados, sem transação nova — a seção de validação profunda não se aplica.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; a referência estrutural é o regime de lista do M1: entradas de `NORMALIZED_FIELDS` (`srv/connectors/normalize.js:187-315`) e o laço de consumo (`:330-336`).
2. **Zero breaking changes** — As 12 entradas atuais de `NORMALIZED_FIELDS` ficam INTACTAS (texto e ordem); chaves novas SEMPRE apendadas ao final da lista do seu mapper; o JSON dos eventos existentes não é tocado (P6 — passado não reprocessa).
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em 2026-08-21; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, módulo `require()`ado ou recurso citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — API de framework (CAP/OData/UI5) prescrita fora do padrão já provado no repo exige smoke descartável ou link de evidência antes de entrar em caminho de produção.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega (derivação é JS puro; i18n pelo helper interno `srv/lib/i18n-content.js`).
8. **Cópia adaptada com fonte citada, nunca import** — a heurística `isSystemUser`, `normalizeObjType` e o parser de `data` vêm de `sentinel/srv/lib/audit-rules.js:25-70` por CÓPIA (comportamento validado, comentário citando a fonte); `grep -rn "require.*sentinel" srv/ test/` → **0** permanece invariante do repo.
9. **A ordem das listas é contrato** — a ordem das entradas de cada lista de mapper É a ordem das chaves no JSON persistido; reordenar entradas existentes é defeito (TC-VOC-6 congela o prefixo byte a byte; M-VOC-3 prova).
10. **Chave nova nasce completa** — toda entrada nova tem `label`/`description` `{pt, en}` (zero violações em `translationViolations`), `example`, e `personalData: true` quando carrega identidade de pessoa — a flag é espelhada por anotação no modelo (TC-VOC-8 trava o drift).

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

O M1 entregou o dialeto de árvore e o mecanismo do catálogo gerado: `mapAuditlog` monta `Events.normalized` iterando `NORMALIZED_FIELDS` (12 entradas) e `listRuleAttributes` deriva DESSA lista. Faltam as chaves que o conteúdo validado mais usa (identidade `isSystemUser`, detalhe de `object.id.*`, detalhe de security-event) e o mapper S4 ainda produz chaves por objeto literal, fora do regime de lista — o furo de escopo declarado no M1. Esta entrega materializa a ADR-0034: expansão POR DERIVAÇÃO no mapper (o RAW já está em mãos na ingestão), catálogo = união dos vocabulários por mapper, dado pessoal declarado no catálogo e anotado no modelo, e a tabela de tradução campo-origem → chave-MCE pronta para o porte (M5). Números da medição, tabela de nomes e desenho por arquivo: PLAN §0.1, §3.2 e §4.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-08-21. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisito M1 integrado

```bash
grep -n "const NORMALIZED_FIELDS = \[" srv/connectors/normalize.js     # → :187
grep -n "for (const f of NORMALIZED_FIELDS)" srv/connectors/normalize.js  # → :332 (mapper consome a lista)
grep -n "function listAttributes" srv/lib/rule-attributes.js           # catálogo derivado existe
git log --oneline -1 -- srv/connectors/normalize.js
git diff HEAD -- srv/connectors/normalize.js srv/lib/rule-attributes.js | grep -q . && echo "WORKING TREE DIVERGE DE HEAD"
```

- (1) não casa → **ABORTAR** (premissa do PLAN caiu). Diverge de HEAD → prosseguir com warning + finding (entrega anterior não commitada é estado conhecido do fluxo do operador).

### 0.2 Ancoragem no alvo

- [ ] `grep -n "function mapS4Event" srv/connectors/normalize.js` → `:379` (objeto literal a converter).
- [ ] `grep -n "module.exports" srv/connectors/normalize.js` → `:437` (ponto de export do `S4_FIELDS`).
- [ ] `grep -c "S4_FIELDS\|isSystemUser\|objectTypeNorm\|normalizeObjType\|catalogFields\|SYSTEM_USER_LITERALS" srv/` → **0** (símbolos novos).
- [ ] `grep -n "annotate db.Events" db/data-privacy.cds` → bloco existe; `grep -c "normalized" db/data-privacy.cds` → **0** (anotação nova).
- [ ] `node -e "console.log(require('./srv/lib/rule-attributes').listAttributes('en').length)"` → **12** (baseline do catálogo).
- [ ] Fonte da cópia legível (leitura, NUNCA require): `sed -n '25,70p' ../sentinel/srv/lib/audit-rules.js` → `isSystemUser` (sb-/client//idz-admin-/UUID/literais), `normalizeObjType`, `extractSecurityEventInfo`; `grep -n "principal=" ../sentinel/srv/lib/record-preprocess.js` → `:226-229` (regex do `principalRef`).
- [ ] Re-medição da portabilidade (PLAN §0.1): rodar o snippet node do PLAN sobre `../sentinel/scripts/seed/rules-baseline.jsonl` → **32 portáveis · 24 por conector inexistente · 0 mistas**; divergência = PARADA (premissa P5 caiu).
- [ ] **Capturar o baseline de retrocompat** (insumo do TC-VOC-6): `node -e` que roda `MAPPERS.AUDITLOG` e `MAPPERS.S4_EVENTS` sobre as fixtures canônicas do PLAN §5.1 (TC-VOC-1/9) e imprime os DOIS `normalized` — colar as strings na tabela de findings; o TC-VOC-6 congela esses prefixos.
- [ ] `npm test 2>&1 | tail -3` → baseline **48 suítes, 0 fail** anotado.

**Runtime:** n/a (only static) — etapa de leitura/verificação; nenhum caminho de produção é exercitado.

---

## ETAPA 1 — Helpers de derivação + 14 chaves AUDITLOG (Complexidade: Média)

**Arquivos:** `srv/connectors/normalize.js`

PLAN §4.1 itens 1–3, com a tabela de nomes do §3.2 valendo como contrato:

### 1.1 Helpers (cópia adaptada, antes de `deriveConfiguration`)

`SYSTEM_USER_LITERALS` (constante exportada, congelada 1:1 com a fonte: `['UNKNOWN_USER','technicalUser','n/a','CLOUD_FOUNDRY_SYNC','admin','SAP']`), `UUID_RE`, `isSystemUser(user)` (vazio→true; `sb-*`/`client/*`/`idz-admin-*`/UUID/literais→true; senão false), `normalizeObjType(t)` (lowercase + sem `_`) — comentário citando `sentinel/srv/lib/audit-rules.js:25-45`. Os overrides por conector CF/IAS **não entram** (P5).

### 1.2 Derives estendidos

`deriveConfiguration` devolve também: `loggedBy`, `operationType`, `objectEntity`, `onBehalfOf`, `targetUserId`, `objectIdType` (de `msg.object.id.*`), `objectStatus` (`msg.status`), `attributes` (`Array.isArray(msg.attributes) ? JSON.stringify(msg.attributes) : undefined`), `objectTypeNorm` (`objectType` presente ⇒ `normalizeObjType(objectType)`). `deriveSecurityEvent` devolve também: `secLevel` (`String(data.level||'').toUpperCase()` quando presente), `secOrigin`, `principalRef` (regex `principal=([^,\s]+)` sobre `data.message` — fonte `record-preprocess.js:226-229`), `secData` (a string crua de `msg.data`). Campo ausente no cru ⇒ `undefined` (a chave é OMITIDA — nunca `''`; divergência de idioma declarada no PLAN §3.2).

### 1.3 As 14 entradas novas em `NORMALIZED_FIELDS`

APENDADAS após `success`, na ordem da tabela do PLAN §3.2: `isSystemUser` (values `['true','false']`), `objectTypeNorm`, `loggedBy`*, `operationType`, `objectEntity`, `onBehalfOf`*, `targetUserId`*, `objectIdType`, `objectStatus`, `attributes`*, `secLevel`, `secOrigin`, `principalRef`*, `secData`* — cada uma com `label`/`description` `{pt,en}`, `example` e (nas marcadas *) `personalData: true` (+ `actorId` e `ip` existentes GANHAM a flag, sem tocar em mais nada delas). `isSystemUser` no normalized como string `String(bool)` (padrão do `success`).

### Validação da Etapa 1

**Estática:**

- [ ] `node --check srv/connectors/normalize.js`; `grep -c "personalData: true" srv/connectors/normalize.js` → **8** (6 novas + actorId + ip).
- [ ] `grep -n "SYSTEM_USER_LITERALS\|function isSystemUser\|function normalizeObjType" srv/connectors/normalize.js` → definições presentes; `grep -rn "require.*sentinel" srv/` → 0.

**Runtime:**

- [ ] Comando: `node -e` com a fixture de config do TC-VOC-1 (raw com `object.id` completo + `user` humano) → `normalized` contém `"isSystemUser":"false"`, `"loggedBy"`, `"targetUserId"`, `"objectTypeNorm"`; com `user: 'sb-x'` → `"isSystemUser":"true"`.
- [ ] `node test/lib/test-normalize.js` → 0 fail (fixtures antigas intactas — chaves novas só APARECEM quando o cru traz o campo).

**Após concluir:** documentar findings.

---

## ETAPA 2 — `S4_FIELDS` + `mapS4Event` por iteração (Complexidade: Baixa)

**Arquivos:** `srv/connectors/normalize.js`

PLAN §4.1 item 4: `S4_FIELDS` (novo, mesmo shape de entrada) com as 7 chaves na ordem EXATA do objeto literal atual de `mapS4Event` (`eventType`, `category`, `ceType`, `ceSource`, `ceSubject`, `actorId`, `objectKey`) — preserva o JSON byte a byte; `mapS4Event` passa a montar `normalized` iterando `S4_FIELDS` (mesmo laço do `mapAuditlog`, ctx próprio `{ ce, data, eventType }`); metadados pt/en por chave; `actorId` com `personalData: true`. Export de `S4_FIELDS` junto de `NORMALIZED_FIELDS`.

### Validação da Etapa 2

**Estática:** `grep -n "S4_FIELDS" srv/connectors/normalize.js` → definição + consumo em `mapS4Event` + export.
**Runtime:** `node -e` com a fixture CloudEvent do TC-VOC-9 → `normalized` byte-idêntico ao baseline capturado na ETAPA 0 (strictEqual da string); `node test/lib/test-push-port.js` → 0 fail.

---

## ETAPA 3 — Catálogo = união + `catalogFields()` (Complexidade: Baixa)

**Arquivos:** `srv/lib/rule-attributes.js`

PLAN §4.2: `listAttributes` deriva da união ordenada `[...NORMALIZED_FIELDS, ...S4_FIELDS sem chave repetida]` (metadados da PRIMEIRA ocorrência; teste acusa metadado divergente em chave compartilhada); `DERIVED_VALUES` inalterado; export novo `catalogFields()` (união crua com `personalData`, para o teste de drift) — a flag NÃO entra no shape OData (`RuleAttribute` inalterado em `srv/service.cds`).

### Validação da Etapa 3

**Estática:** `grep -n "S4_FIELDS\|catalogFields" srv/lib/rule-attributes.js` → consumo + export.
**Runtime:** `node -e "const a=require('./srv/lib/rule-attributes').listAttributes('pt'); console.log(a.length, a.filter(x=>x.key.includes('.')).length, a.find(x=>x.key==='ceType')?.label)"` → `30 0 <label pt>`.

---

## ETAPA 4 — Anotação de dado pessoal (Complexidade: Trivial)

**Arquivos:** `db/data-privacy.cds`

PLAN §4.3 / §2: o bloco existente de `Events` ganha `normalized @PersonalData: { IsPotentiallyPersonal }`, com comentário apontando o catálogo (`catalogFields()`) como fonte da lista de chaves pessoais. **Sem DDL** — anotação não muda schema.

### Validação da Etapa 4

**Estática:** `grep -n "normalized" db/data-privacy.cds` → anotado; `npx cds compile db/ --to sql > /dev/null` sem erro.
**Runtime:** n/a (only static) — anotação; o efeito (ReadAccess no ALS) é do plugin, coberto pelo regime existente do ADR-0018; risco R1 do PLAN monitorado na cadeia da ETAPA 7.

---

## ETAPA 5 — Suíte TC-VOC-1..10 + mutações M-VOC-1..3 (Complexidade: Alta)

**Arquivos:** `test/lib/test-rule-vocabulario.js` (NOVO)

Cenários do PLAN §5.1 (contrato 0/42/FAIL, node puro). Pilares: **TC-VOC-6** (retrocompat: as 12 chaves AUDITLOG e as 7 S4 com MESMOS valores e MESMA ordem — `strictEqual` contra as strings capturadas na ETAPA 0), **TC-VOC-3** (heurística 1:1 com a fonte, caso a caso), **TC-VOC-7** (produzido por CADA mapper ⊆ catálogo; sem ponto; metadado de chave compartilhada idêntico; i18n pt+en sem violação via `translationViolations`), **TC-VOC-8** (toda chave `personalData: true` ⇒ `normalized` anotado em `db/data-privacy.cds` — parse do .cds no teste).

| # | Mutação (revert por `git hash-object` conferido) | Caso que TEM de falhar |
|---|---|---|
| M-VOC-1 | chave derivada adicionada no mapper FORA da lista (linha extra após o laço) | TC-VOC-7 |
| M-VOC-2 | heurística sem `UUID_RE` | TC-VOC-3 |
| M-VOC-3 | trocar a ordem de 2 entradas antigas de `NORMALIZED_FIELDS` | TC-VOC-6 |

### Validação da Etapa 5

**Estática:** `grep -c "TC-VOC-" test/lib/test-rule-vocabulario.js` → ≥10.
**Runtime:** `node test/lib/test-rule-vocabulario.js` → 0 fail; as suítes vizinhas SEM editar asserções: `test-normalize.js`, `test-rule-dsl.js` (TC-DSL-14 inclusive), `test-push-port.js` → 0 fail; 3 mutações discriminaram (exit 1 no caso alvo) com revert conferido por hash.

---

## ETAPA 6 — Docs de API e requests (Complexidade: Baixa)

**Arquivos:** `docs/api/01_Motor_de_Regras.md`, `docs/api/requests/01_motor_de_regras.http`

Doc do motor: seção do vocabulário por categoria (as 30 chaves com origem da derivação; as duas únicas "estrutura como string" — `attributes`, `secData` — nomeadas como limite do PLAN §3.3), a **tabela de tradução** campo-origem → chave-MCE (PLAN §3.2, insumo do M5) e a divergência de idioma declarada (origem materializa `''`, MCE omite; `exists` idêntico). `.http`: dry-run com `{"field":"isSystemUser","op":"eq","value":"false"}` + `listRuleAttributes` com `Accept-Language: en`.

### Validação da Etapa 6

**Estática:** `grep -c "estrutura como string" docs/api/01_Motor_de_Regras.md` → **2**; `grep -n "isSystemUser" docs/api/requests/01_motor_de_regras.http` → presente; `npm run gen:index && npm run lint:docs` → exit 0.
**Runtime:** n/a (only static) — documentação.

---

## ETAPA 7 — Validação consolidada + DEV (Complexidade: Alta)

**Arquivos:** somente execução.

1. `npm test` → baseline 48 + 1 nova = **49 suítes, 0 fail**; `npm run lint` → 0 erros (baseline 5 warnings).
2. **Deploy DEV** (`mbt build` do caminho sem acento + `cf deploy`; sem schema change, mas o srv muda) e **cadeia §5.2 do PLAN**, com material limpo ao final:
   - elo 1: job SCAN da fonte real `COMPLETED` pós-deploy (log do worker);
   - elo 2 (**SQL bruto**): evento novo com `"isSystemUser"` no `NORMALIZED` (e `loggedBy` quando o cru traz);
   - elo 3 (**SQL bruto**): evento antigo SEM as chaves novas (P6 — reprocessamento seria defeito grave);
   - elo 4: `dryRunRule` com a árvore do PLAN §1.3 → 200, `matched` coerente e `sample` só com `isSystemUser='false'`;
   - elo 5: `listRuleAttributes` em pt e en → 30 entradas, labels no idioma.

---

## ETAPA 8 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT + PLAN.

> Última etapa, sempre. **Operações git NUNCA são etapa** — exclusivas do operador humano.

- [ ] Varredura: `grep -in "vocabul\|isSystemUser\|normalized" docs/debt/*.md` — DT pré-existente resolvida por esta entrega → `/close-dt`; DT nova residual → nasce nos DOIS registries no mesmo ato.
- [ ] 3 portas + nenhuma `DT-VALIDATION-RUNTIME-PENDING-*` ativa → nota de fecho no PLAN (`Status: Executado`), par para `done/` com ajuste de links (`grep -rln "work/PROMPT_CTX_MOTOR_VOCABULARIO\|work/PLAN_CTX_MOTOR_VOCABULARIO" docs/ srv/ test/ | grep -v /done/` → 0), master (estado M2) + ROTEIRO (blockquote na seção do motor) atualizados, `npm run gen:index && npm run lint:docs` → exit 0. Senão: nota de parcial com gatilho.
- [ ] RELATÓRIO FINAL (§10.4).

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas + baseline de retrocompat (bloqueador) | Baixa | somente leitura |
| 1 | Helpers de derivação + 14 chaves AUDITLOG | Média | `srv/connectors/normalize.js` |
| 2 | `S4_FIELDS` + `mapS4Event` por iteração | Baixa | `srv/connectors/normalize.js` |
| 3 | Catálogo = união + `catalogFields()` | Baixa | `srv/lib/rule-attributes.js` |
| 4 | Anotação de dado pessoal | Trivial | `db/data-privacy.cds` |
| 5 | TC-VOC-1..10 + mutações M-VOC-1..3 | Alta | `test/lib/test-rule-vocabulario.js` |
| 6 | Docs de API + requests | Baixa | `docs/api/…` |
| 7 | Validação consolidada + deploy DEV + cadeia §5.2 | Alta | somente execução |
| 8 | Sync de registries + arquivamento do par | Trivial | registries + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 (3 depende de 1+2; 4 é independente de 2-3; 5 depende de 1-4).

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | 0 | Info | Working tree diverge de HEAD em `srv/connectors/normalize.js` e `srv/lib/rule-attributes.js` — o M1 e o fix da `DT-CTX-DESTLIST-TOKEN-SPLIT-01` ainda não foram commitados pelo operador | Nenhum: é o estado conhecido do fluxo (git é ato exclusivo do operador); as âncoras do PROMPT batem com o working tree | Prosseguido com warning, conforme a regra da própria ETAPA 0.1 |
| F5 | 7 | **Média** | **Revisão adversarial (5 lentes, 30 alegações, 2 sobreviventes):** `deriveConfiguration` devolvia `objectType: ''` nos ramos com slug — o ramo de trust reconhecido por `identityProvider` classifica o evento SEM ter `object.type`, e a chave entrava vazia no `normalized`, quebrando "campo ausente é chave ausente" só nesse ramo | Real e silencioso: `neq` responde `true` para chave vazia e `false` para ausente, então o MESMO registro casaria ou não conforme o ramo tomado pela derivação — uma regra de trust com `neq` produziria achado em evento sem tipo de objeto. O TC-VOC-4 usava exatamente essa fixture, mas não asseria `objectType` | `objectType || undefined` nos três ramos (`normalize.js:230-236`); TC-VOC-4 passou a assertar a ausência da chave **e** o veredito de `neq`; **mutação M-VOC-4** (reintroduzir o vazio) → FAIL nominal, revert por hash |
| F6 | 7 | **Média** | **Revisão adversarial:** o guard TC-VOC-7 prometia "acusa metadado divergente" mas comparava só `label`/`personalData` — e as 3 chaves compartilhadas entre portas (`eventType`, `category`, `actorId`) **já divergiam** em `description`/`example`. Como o catálogo deduplica pela primeira ocorrência, o texto escrito em `S4_FIELDS` era metadado morto, e um conector futuro poderia registrar significado diferente para a mesma chave em silêncio | A promessa do guard (no código e na doc) era falsa; a porta estava aberta para divergência de significado entre portas | Chaves compartilhadas passam a ter **definição única** (`CAMPO_EVENT_TYPE`/`CAMPO_CATEGORY`/`CAMPO_ACTOR_ID`, com texto neutro de porta) reusada por spread nas duas listas — divergência vira impossível por construção; TC-VOC-7 agora compara `label`, `description`, `example`, `values` e `personalData`; **mutação M-VOC-5** (divergir `example`) → FAIL nominal, revert por hash |
| F4 | 7 | Baixa | O `dryRunRule` sem `windowFrom` lê uma amostra de até `maxEvents` **sem ordenação por recência** — com 654 eventos na base, os 4 recém-ingeridos ficaram fora da leitura e o elo 4 media `matched=0` por amostragem, não por defeito | Nenhum no produto (é o contrato da simulação: amostra, não varredura). Vale como nota de uso: simular chave nova exige janela | Elo 4 refeito com `windowFrom` = agora−3h → `evaluated=4, matched=4`; soma técnicos+humanos = evaluated (4+0=4), confirmando que a partição é total |
| F3 | 5 | Média | `TC-DSL-14` (suíte do M1) congelava `catálogo.size === NORMALIZED_FIELDS.length` — asserção correta quando havia UMA porta catalogada, obsoleta quando a ADR-0034 r.1 fez o catálogo ser a UNIÃO das portas (30 ≠ 26). A ETAPA 5 pedia as vizinhas "sem editar asserções" | A suíte do M1 falharia por drift de contrato decidido, não por regressão | Asserção reescrita para o invariante vigente (toda entrada do vocabulário AUDITLOG está no catálogo + `size >=`); **M-DSL-4 re-provado**: com a mutação do M1 (`rogueKey` fora da lista) o TC-DSL-14 volta a falhar nominalmente, exit 1, revert por hash |
| F2 | 0 | Info | Baseline de retrocompat capturado (insumo do TC-VOC-6), 3 strings: AUDITLOG-config = `{"eventType":"rolecollection.created","category":"audit.configuration","actorId":"joao@mav","tenant":"t1","orgId":"o1","spaceId":"s1","appOrServiceId":"xsuaa","objectType":"xs_rolecollection2user","crudType":"CREATE","success":"true"}`; AUDITLOG-sec = `{"eventType":"authentication.failed","category":"audit.security-events","actorId":"sb-x","tenant":"t1","eventName":"PrincipalAuthenticationFailure","ip":"203.0.113.9"}`; S4 = `{"eventType":"businesspartner.created","category":"push.cloudevent","ceType":"…","ceSource":"/default/sap.s4/1","ceSubject":"BP-42","actorId":"joao","objectKey":"BP-42"}` | Congela a ordem e os valores das chaves antigas | TC-VOC-6 asserta o PREFIXO dessas strings (as chaves novas entram depois, por P3/append-only) |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | *(preencher durante a execução)* | — | — |
