# PROMPT — E4a: composição dos adaptadores de eventos — descritor por origem, registros derivados, índice gerado, fachadas e ensaio sintético (ADAPTADORES_EVENTOS_EXTENSIVEIS · COMPOSICAO)

**Ref:** [PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md](../PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md) — §0 (P1–P4, P6–P8, P10), §1.1, §3.1, §3.1.1, §3.2 (contrato do descritor e V1–V5/V7; `type`, `presence`, `when` e V6 são do irmão METADADOS), §3.5, §3.7, §4.1–§4.7, §4.10, §5.1 (TC-ADP-1..9, 12, 13, 14), §5.2 (elos 1, 2, 4, 5), §7, §8 (etapas 1–8); o par vive na mesma pasta e é a fonte da verdade das decisões — este PROMPT executa, não re-decide. Implementações de referência: `scripts/gen-openapi.js:58-187` (gerador determinístico com `selfTest()` e `--check`), `scripts/check-escrita-em-conector.js:28-60` (guarda com isenção declarada, `criarGuarda`), `scripts/lib/guarda.js:170-176` (contrato do esqueleto: `nome`, `coletar`, `verificar`, `piso`, `sumario`, `casos`), `test/lib/test-cf-events.js:44-56` (suíte assíncrona em Node puro com `it` e linha de fecho), `test/lib/test-system-types.js` (suíte síncrona em Node puro). Docs: [ADR-0039](../../architecture/adr/ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md), [ADR-0023](../../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md), [ADR-0027](../../architecture/adr/ADR-0027-sistemas-como-ancora-de-fontes.md), [RUNBOOK_DEV_HANA_FREE.md](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md) §3 (deploy), [PROMPT_GUIDE.md](../../process/PROMPT_GUIDE.md) §5.4 e a skill `/sessao-dev` (sessão autenticada no DEV).
**Pré-requisito:** PLAN E4 `Planejado` (2026-09-22); master `PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md` `Planejado`; E1 arquivada em `docs/work/done/`. Os cinco registries que esta entrega dissolve estão **integrados** (blame em 2026-09-22: `readers.js:24-27` → `e0c2ac81` de 2026-08-15; `normalize.js:996` → `4e0b418a` de 2026-09-02; `push.js:51-52` → `0c4d8b4c` de 2026-08-19; `check.js:111` → `48e9e9d6` de 2026-08-14; `git diff HEAD --stat -- srv/connectors/` vazio). Linha de base: `npm test` → `76 suíte(s): 75 pass, 0 fail, 1 skip`; `npm run lint` e `npm run lint:docs` → exit 0. Nenhum outro PROMPT aberto toca `srv/connectors/`. O irmão `PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_METADADOS` é derivado **depois** de este ser arquivado.
**Resultado:** (1) `ls srv/connectors/adapters/` → `AUDITLOG  CF_EVENTS  S4_EVENTS  compose.js  index.json  kit.js`; `node -e "console.log(require('./srv/connectors/registry').identities.join(','))"` → `AUDITLOG,S4_EVENTS,CF_EVENTS`; `srv/connectors/auditlog.js` e `srv/connectors/cf-events.js` não existem mais. (2) Para todo registro do corpus gravado ANTES da realocação, `normalize(ID, raw)` é byte a byte igual ao golden (≥ 60 registros AUDITLOG, ≥ 6 CF, ≥ 3 S/4, recusas incluídas); `sha256(JSON.stringify(listAttributes('en')))` continua `d59aa09b5a257f81…` e `listTypes('en'|'pt')` produzem o JSON gravado. (3) `node scripts/gen-adapters-index.js --check` → exit 0; diretório sem entrada no índice, entrada sem diretório ou artefato alterado sem regravar → `npm run build` sai ≠ 0 **antes** do `cds build`, nomeando o diretório; após o `cds build`, `--packaged` prova `gen/srv/srv/connectors/adapters ≡ índice`. (4) `node test/lib/test-adapters-ensaio.js` → `SYNTHETIC_BENCH` reconhecido por nove consumidores reais executados de uma cópia de `srv/`; `grep -rl SYNTHETIC_BENCH srv/ scripts/` → vazio. (5) `node scripts/check-tipo-fora-do-adaptador.js` → exit 0 com `1 isenção declarada` (`check.js`, `defaultDeps.readWindow`). (6) No DEV: `[adapters] composição: AUDITLOG, S4_EVENTS, CF_EVENTS (contrato 1)` no boot do `mav-ctx-srv` e do `mav-ctx-worker`; a fonte pull do DEV completa um SCAN depois do deploy; o `normalized` do evento mais recente só tem chaves de `FIELD_LISTS.AUDITLOG`; `listSystemTypes()` devolve exatamente o que devolvia antes.

**Categoria:** CRÍTICO — a ingestão de todo tenant (executores SCAN e INGEST do worker) e o onboarding (`checkSourceDestination`, `listSystemTypes`) passam a depender de uma composição feita no boot: descritor inválido ou pacote incompleto param a ingestão de todos os assinantes de uma vez. A seção `ATALHO DE VALIDAÇÃO PROFUNDA` fica.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; as referências estruturais são `scripts/gen-openapi.js:58-187` (gerador com `selfTest()` + `--check`, determinismo por canonicalização), `scripts/check-escrita-em-conector.js:28-60` (guarda por `criarGuarda` com isenção `<marca>-ok -- <motivo>` na linha ou no comentário colado acima), `test/lib/test-cf-events.js:44-56` (helper `it`, fecho `OK — N caso(s), nenhum falhou.`), `srv/lib/content-packs.js:26-30` (`_setPacksDir` — costura só de teste), `srv/connectors/scan.js:55-70` (`defaultDeps` injetável).
2. **Zero breaking changes** — `require('./readers').READERS`, `require('./normalize').{normalize, MAPPERS, FIELD_LISTS, CANONICAL_TABLE, SYNTHETIC_EVENT_TYPES, stableStringify}`, `require('./check').{checkSourceDestination, PROBES, SOURCE_CHECK_TIMEOUT_MS, SOURCE_CHECK_WINDOW_MINUTES}`, `require('./push').{mountEmWebhook, PUSH_TYPES, WEBHOOK_PATH, generatePushCredential, credentialMatches}` e `require('./index').{registerAll, IMPLEMENTED_CONNECTOR_TYPES}` continuam existindo com os mesmos nomes e a mesma identidade de função (TC-ADP-9); `Events.normalized`, `payloadHash`, `nativeEventId`, `occurredAt` e as recusas tipadas dos três produtores são byte a byte os de hoje (TC-ADP-2); `listAttributes` e `listTypes` idem (TC-ADP-3); nenhuma env var, nenhuma entidade, nenhum campo de API muda. `IMPLEMENTED_CONNECTOR_TYPES` passa à ordem de `since` (`AUDITLOG, S4_EVENTS, CF_EVENTS`) — todo consumidor medido ordena ou usa `Set` (PLAN R5).
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em **2026-09-22**; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, tabela de banco, módulo `require()`ado, env var ou recurso externo citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — Uma, já provada: `cds.log(id)` sem nível configurado usa `INFO` (`node_modules/@sap/cds/lib/log/cds-log.js:52` — `conf.levels[id] || INFO`; `package.json` e `mta.yaml` não configuram `log.levels`), e a linha `[watchdog] … fator=` emitida por `logger.info?.` (`srv/connectors/watchdog.js:234`) foi observada no `cf logs` do DEV em 2026-09-21 — por isso a linha de boot `[adapters] composição: …` em `LOG.info` é um elo observável. Nenhuma API de CAP/OData fora do padrão já provado é prescrita.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega. Os retornos que decidem `if`/`return` são de módulos do Node: `fs.readdirSync(dir, { withFileTypes: true })` (`Dirent.isDirectory()`), `fs.cpSync(src, dest, { recursive: true })` (Node ≥ 16.7; `package.json` exige `>=20`, medido `v24.14.1`), `child_process.spawnSync` (`{ status, stdout, stderr }`) e `crypto.createHash('sha256')`.
8. **Realocação sem mudar corpo** — mover um bloco é recortar e colar: só mudam caminhos de `require`, a forma do `module.exports` e, no AUDITLOG, `CANONICAL_TABLE[` → `categories[` nas quatro linhas medidas. Qualquer outra diferença dentro de um bloco realocado é finding; o golden da ETAPA 1 é o árbitro, e ele **nunca é regravado** depois da ETAPA 1 — regravar depois da realocação é comparar a entrega consigo mesma.
9. **Identidade só no descritor** — `AUDITLOG`, `CF_EVENTS` e `S4_EVENTS` (e qualquer identidade futura, lida do índice) não aparecem em código de `srv/` fora de `srv/connectors/adapters/<ESSA identidade>/`, salvo `srv/connectors/check.js` `defaultDeps.readWindow`, com `// tipo-literal-ok -- <motivo>` (PLAN P4). Adaptador não nomeia outro adaptador. Testes e fixtures podem nomear identidades. `srv/catalog/*.json` e `srv/packs/*.json` são dados e ficam como estão.
10. **Token só em código** — nos arquivos de produção desta entrega, os comentários não repetem os tokens que as validações contam: `ADAPTER_COMPOSITION_INVALID`, `PROBE_PUSH_SEM_CHAMADA`, `require('./registry')`, `tipo-literal-ok`, `identity:`, `since:`, `contract:`, `[adapters] composição:`. Descreva o mecanismo com outras palavras.
11. **Índice regravado só pelo gerador** — `srv/connectors/adapters/index.json` nunca é editado à mão: toda alteração sob `adapters/` é seguida de `npm run gen:adapters`; a validação da etapa confere `--check` → exit 0.
12. **Nada entra sem consumidor** — `producersOf`, `type`, `presence`, `when`, `onboarding` no descritor e o catálogo v3 são do irmão METADADOS: **não** os introduza aqui, nem comentados. As chaves de `Campo` continuam as 7 de hoje. O compositor desta entrega valida V1–V5 e V7 do PLAN §3.2, com V3 e V5 sem `type`/`presence`.
13. **Prova por mutação sem auto-aprovação** — cada `M-ADP-n` é aplicada por script no diretório de rascunho que grava o arquivo mutado; o caso nomeado é executado e TEM de sair vermelho nomeando o caso; a reversão é conferida por `sha256sum` do arquivo **antes** da mutação × **depois** da reversão, iguais. Exit capturado antes de qualquer pipe.
14. **Determinismo do gerado** — `index.json` sai com chaves em ordem fixa, entradas ordenadas por `(since, identity)`, arquivos de cada adaptador em ordem alfabética, sem timestamp, `\n` no fim; duas execuções seguidas produzem bytes iguais (a validação da ETAPA 3 compara).
15. **Segredos** — a senha do usuário temporário do DEV entra só por env var `PROBE_PASS`; `clientid`/`clientsecret` do XSUAA ficam em memória; token cacheado no diretório de rascunho é apagado ao fim da ETAPA 9 e a ausência é conferida.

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

Hoje uma origem de eventos vive espalhada por cinco registries literais — `READERS` (`readers.js:24`), `MAPPERS` e `FIELD_LISTS` (`normalize.js:996`, `:1014`), `PROBES` (`check.js:111`) e `PUSH_TYPES` (`push.js:51`) — mais a união `IMPLEMENTED_CONNECTOR_TYPES` (`index.js:46`), e quatro provas de paridade só conferem nomes. Esta entrega (E4a) faz cada origem viver num diretório próprio com um descritor, deriva os cinco registries de uma composição única lida de um índice gerado, converte os módulos centrais em fachadas que preservam os imports existentes e prova, com um adaptador sintético numa cópia de `srv/`, que uma origem nova entra só com arquivos novos. **Nada muda de contrato**: saída dos mappers, catálogo servido, API e catálogo de tipos são byte a byte os de hoje; o que muda de lugar é o código. Metadados (`type`, `presence`, `when`, `producers`) e o catálogo v3 com `available` derivado são do irmão METADADOS, derivado depois deste. Sem app UI5. Sem schema change.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em **2026-09-22**. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Portões de processo e integração na main

- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md` → contém `Planejado`. Se contém `Planejamento`: **ABORTAR**.
- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md` → contém `Planejado`; `ls docs/work/done/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md` → existe.
- [ ] `ls docs/work/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_*.md` → **só** este arquivo; `ls docs/work/done/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO.md` → não existe.
- [ ] `grep -rln "srv/connectors" docs/work/PROMPT_*.md | grep -v COMPOSICAO` → hoje exatamente três, todos com `**Status (…):** parcial` por gatilho externo e sem ETAPA de código pendente na camada: `PROMPT_CTX_INGESTAO_S4_PUSH.md` (medição contra o broker), `PROMPT_CTX_MEDICAO_TRANSVERSAL.md` (confirmação visual do elo 6), `PROMPT_CTX_PACKS_AUDITLOG_POR_AREA.md` (sessão de tela). Um quarto arquivo, ou um destes sem a nota de parcial → **PARAR** (§10.2, dúvida de fronteira).

```bash
git log --oneline -1                                     # anotar o HEAD
git status --short | wc -l                               # 10 em 2026-09-22 (documentos desta redação); código de srv/ test/ db/ fora do HEAD → PARAR
git diff HEAD --stat -- srv/connectors/ srv/lib/ test/    # esperado: vazio
git blame -L24,27 srv/connectors/readers.js               # e0c2ac81 — nunca "00000000 (Not Committed Yet)"
git blame -L996,996 srv/connectors/normalize.js           # 4e0b418a
git blame -L51,52 srv/connectors/push.js                  # 0c4d8b4c
git blame -L111,111 srv/connectors/check.js               # 48e9e9d6
```

- Se qualquer blame mostrar `00000000`: os registries não estão na main — **ABORTAR** (a premissa "integrados" do cabeçalho caiu).

### 0.2 Ancoragem em `srv/connectors/` — o que sai de onde

- [ ] `wc -l srv/connectors/normalize.js` → `1047`; `grep -n "^const CANONICAL_TABLE = {" srv/connectors/normalize.js` → `:113`; `sed -n '187p' srv/connectors/normalize.js` → `};`; `grep -n "^const NORMALIZED_FIELDS = \[" srv/connectors/normalize.js` → `:389`; `sed -n '636p' srv/connectors/normalize.js` → `];`; `grep -n "^function mapAuditlog" srv/connectors/normalize.js` → `:643`; `sed -n '671p' srv/connectors/normalize.js` → `}`.
- [ ] `grep -n "^const CRUD_OPS" srv/connectors/normalize.js` → `:69`; `grep -n "^const SYSTEM_USER_LITERALS" srv/connectors/normalize.js` → `:219`; `grep -n "^function isSystemUser" srv/connectors/normalize.js` → `:232`; `grep -n "^function deriveSecurityEvent" srv/connectors/normalize.js` → `:307`; `sed -n '329p' srv/connectors/normalize.js` → `}`.
- [ ] `grep -n "^function instanteOu422" srv/connectors/normalize.js` → `:56`; `grep -n "^function stableStringify" srv/connectors/normalize.js` → `:192`; `grep -n "^const sha256 = " srv/connectors/normalize.js` → `:199`; `grep -n "^function tryParse" srv/connectors/normalize.js` → `:202`; `grep -n "^const CAMPO_EVENT_TYPE = {" srv/connectors/normalize.js` → `:341`; `grep -n "^const CAMPO_CATEGORY = {" srv/connectors/normalize.js` → `:351`; `grep -n "^const CAMPO_ACTOR_ID = {" srv/connectors/normalize.js` → `:361`.
- [ ] `grep -n "^const S4_OPS" srv/connectors/normalize.js` → `:682`; `grep -n "^function deriveS4EventType" srv/connectors/normalize.js` → `:688`; `grep -n "^const S4_FIELDS = \[" srv/connectors/normalize.js` → `:717`; `grep -n "^function mapS4Event" srv/connectors/normalize.js` → `:763`; `sed -n '787p' srv/connectors/normalize.js` → `}`; `grep -n "^const SYNTHETIC_EVENT_TYPES" srv/connectors/normalize.js` → `:801`.
- [ ] `grep -n "^const CF_FALLBACK" srv/connectors/normalize.js` → `:816`; `grep -n "^function deriveCfEventType" srv/connectors/normalize.js` → `:819`; `grep -n "^const CF_FIELDS = \[" srv/connectors/normalize.js` → `:842`; `sed -n '962p' srv/connectors/normalize.js` → `];`; `grep -n "^function mapCfEvent" srv/connectors/normalize.js` → `:970`; `sed -n '992p' srv/connectors/normalize.js` → `}`.
- [ ] `grep -n "^const MAPPERS = " srv/connectors/normalize.js` → `:996`; `grep -n "^const FIELD_LISTS = Object.freeze({" srv/connectors/normalize.js` → `:1014`; `grep -n "^function normalize(connectorType, rawRecord)" srv/connectors/normalize.js` → `:1027`; `grep -n "CANONICAL_TABLE\['" srv/connectors/normalize.js` → `:299`, `:319`, `:650`, `:651` (as quatro referências internas do bloco AUDITLOG).
- [ ] `grep -c "pick: (" srv/connectors/normalize.js` = **46** hoje (26 no bloco `:389-636`, 7 em `:717-761`, 13 em `:842-962` — `sed -n 'A,Bp' … | grep -c "pick: ("`); é a contagem que a ETAPA 2 redistribui.
- [ ] `grep -n "^const auditlogClient = require('./auditlog');" srv/connectors/check.js` → `:44`; `grep -n "^const cfEventsClient = require('./cf-events');" srv/connectors/check.js` → `:45`; `grep -n "^const SOURCE_CHECK_TIMEOUT_MS" srv/connectors/check.js` → `:65`; `grep -n "^const SOURCE_CHECK_WINDOW_MINUTES = 5;" srv/connectors/check.js` → `:74`; `grep -n "^function oneCallBudget" srv/connectors/check.js` → `:93`; `grep -n "^const PROBES = Object.freeze({" srv/connectors/check.js` → `:111`; `grep -n "^  AUDITLOG: async" srv/connectors/check.js` → `:119`; `grep -n "^  S4_EVENTS: async" srv/connectors/check.js` → `:157`; `grep -n "^  CF_EVENTS: async" srv/connectors/check.js` → `:176`; `sed -n '196p' srv/connectors/check.js` → `});`; `grep -n "^const defaultDeps = {" srv/connectors/check.js` → `:266`; `grep -n "readWindow: (opts) => auditlogClient.readWindow(opts)," srv/connectors/check.js` → `:268`; `grep -n "const probe = d.probes\[connectorType\];" srv/connectors/check.js` → `:317`.
- [ ] `grep -n "^const PUSH_TYPES = Object.freeze({" srv/connectors/push.js` → `:51`; `sed -n '63p' srv/connectors/push.js` → `});`; `grep -n "^const MAX_BODY = process.env.PUSH_MAX_BODY_BYTES" srv/connectors/push.js` → `:66`; `grep -n "PUSH_TYPES\[String(source.connectorType || '')\]" srv/connectors/push.js` → `:219`.
- [ ] `wc -l srv/connectors/readers.js` → `29`; `grep -n "^const READERS = Object.freeze({" srv/connectors/readers.js` → `:24`; `grep -n "^const { READERS } = require('./readers');" srv/connectors/index.js` → `:41`; `grep -n "^const { PUSH_TYPES } = require('./push');" srv/connectors/index.js` → `:42`; `grep -n "^const IMPLEMENTED_CONNECTOR_TYPES = Object.freeze(\[" srv/connectors/index.js` → `:46`; `grep -n "^module.exports = { registerAll, IMPLEMENTED_CONNECTOR_TYPES };" srv/connectors/index.js` → `:105`.
- [ ] `ls srv/connectors/auditlog.js srv/connectors/cf-events.js` → existem (159 e 198 linhas); `grep -n "^module.exports" srv/connectors/auditlog.js srv/connectors/cf-events.js` → o de `cf-events.js` exporta `{ readWindow, _setHttp }`; `grep -n "require('../lib/" srv/connectors/auditlog.js srv/connectors/cf-events.js` → `auditlog.js:28`, `cf-events.js:46`, `cf-events.js:47` (os `require` que sobem um nível a mais depois da realocação).
- [ ] Consumidores intocados: `grep -n "  readers: READERS," srv/connectors/scan.js` → 1 linha dentro de `defaultDeps` (`:55-70`); `grep -n "const evt = deps.normalize(source.connectorType, ce)" srv/connectors/ingest.js` → `:86`; `grep -n "^const { stableStringify } = require('./normalize');" srv/connectors/watchdog.js` → `:67`; `grep -n "require('../connectors/normalize')" srv/lib/rule-attributes.js` → `:27`; `grep -n "^const { PUSH_TYPES, generatePushCredential, WEBHOOK_PATH } = require('./connectors/push');" srv/service.js` → `:207`.
- [ ] Identidades em código fora do lugar do adaptador — o retrato de hoje, que a ETAPA 4 zera: `grep -rn "AUDITLOG\|CF_EVENTS\|S4_EVENTS" srv/ --include=*.js | grep -v "^srv/connectors/" | grep -vE ":[0-9]+:\s*(//|\*|/\*)"` → sem saída; `grep -rn "AUDITLOG\|CF_EVENTS\|S4_EVENTS" srv/connectors/*.js | grep -v "normalize.js\|auditlog.js\|cf-events.js" | grep -vE ":[0-9]+:\s*(//|\*|/\*)"` → exatamente `check.js:119`, `check.js:157`, `check.js:176`, `push.js:52`, `readers.js:25`, `readers.js:26`.

### 0.3 Ancoragem nas suítes, guardas e docs que a realocação toca

- [ ] `grep -n "^const cfEvents = require('../../srv/connectors/cf-events.js');" test/lib/test-cf-events.js` → `:43`; `grep -n "normalize.CF_FIELDS" test/lib/test-cf-events.js` → `:316`; `grep -n "normalize.CF_FALLBACK" test/lib/test-cf-events.js` → `:339`, `:463`, `:472`, `:473`; `grep -n "normalize.deriveCfEventType" test/lib/test-cf-events.js` → `:480`; `grep -n "\[normalize.NORMALIZED_FIELDS, normalize.S4_FIELDS\]" test/lib/test-cf-events.js` → `:446`; `grep -c "check.PROBES.CF_EVENTS(" test/lib/test-cf-events.js` = **4** hoje (`:360`, `:369`, `:381`, `:393` — continuam válidos: a fachada expõe a mesma função).
- [ ] `grep -n "^const { deriveS4EventType, S4_FALLBACK, MAPPERS } = require('../../srv/connectors/normalize.js');" test/lib/test-push-port.js` → `:48`; `grep -n "srv/connectors/push.js'), 'utf8')" test/lib/test-push-port.js` → `:362` (lê `push.js` como texto e procura `timingSafeEqual` — intocado pela fachada).
- [ ] `grep -n "^const { NORMALIZED_FIELDS, CANONICAL_TABLE, MAPPERS } = require('../../srv/connectors/normalize.js');" test/lib/test-rule-dsl.js` → `:30`; `grep -n "NORMALIZED_FIELDS" test/lib/test-rule-dsl.js` → `:30`, `:503`, `:506`.
- [ ] `grep -n "  MAPPERS, NORMALIZED_FIELDS, S4_FIELDS, FIELD_LISTS, CANONICAL_TABLE," test/lib/test-rule-vocabulario.js` → `:30`; `grep -n "NORMALIZED_FIELDS.slice(0, 12)" test/lib/test-rule-vocabulario.js` → `:190`; `grep -n "S4_FIELDS.map" test/lib/test-rule-vocabulario.js` → `:277`.
- [ ] `sed -n '7,13p' test/lib/test-source-check.js` → os sete `require` de `check.js`, `destinations.js`, `index.js`, `normalize.js` (`MAPPERS`), `readers.js` (`READERS`), `push.js` (`PUSH_TYPES`) e `scan.js`; `grep -n "check.SOURCE_CHECK_WINDOW_MINUTES" test/lib/test-source-check.js` → `:195`; `grep -n "check.SOURCE_CHECK_TIMEOUT_MS" test/lib/test-source-check.js` → `:192`, `:333`.
- [ ] `grep -n "srv/connectors/auditlog.js'), 'utf8')" test/integration/test-scan-pipeline.js` → `:611` (TC-CTX-23a lê o cliente como texto e exige `method: 'GET'` — o caminho muda na ETAPA 4).
- [ ] `grep -n "^const { IMPLEMENTED_CONNECTOR_TYPES } = require('../../srv/connectors/index.js');" test/lib/test-system-types.js` → `:24`; `grep -n "require('../../srv/connectors/push.js')" test/lib/test-system-types.js` → `:95`; `grep -n "  normalize, CANONICAL_TABLE, stableStringify," test/lib/test-normalize.js` → `:12`.
- [ ] `grep -n "^const PASTA = 'srv/connectors';" scripts/check-escrita-em-conector.js` → `:32`; `grep -n "^const PISO_ARQUIVOS = 3;" scripts/check-escrita-em-conector.js` → `:37`; `grep -n "^function listar(raiz)" scripts/check-escrita-em-conector.js` → `:39` (varre **só** o nível de cima — os leitores realocados sairiam do corpus dela em silêncio; a ETAPA 4 corrige).
- [ ] `grep -n "^function selfTest" scripts/gen-openapi.js` → `:58`; `grep -n "const check = process.argv.includes('--check');" scripts/gen-openapi.js` → `:155`; `grep -n "^function criarGuarda(spec)" scripts/lib/guarda.js` → 1 linha; `grep -n "^const FECHO_RE" scripts/lib/contrato-suite.js` → `:25`.
- [ ] `grep -n "srv/connectors/check.js:65" docs/runtime/ENVIRONMENT_PARAMS.md` → `:35`; `grep -n "srv/connectors/push.js:66" docs/runtime/ENVIRONMENT_PARAMS.md` → `:39` (âncora que a ETAPA 8 realinha); `grep -n "srv/connectors/cf-events.js" docs/operations/runbooks/RUNBOOK_FONTE_CF_EVENTS.md` → `:53`, `:104`; `grep -n "^- Bateria: " docs/operations/runbooks/RUNBOOK_FONTE_CF_EVENTS.md` → `:105`; `grep -n "Fonte de verdade em código: \`CANONICAL_TABLE\`" docs/api/02_Ingestao_e_Fontes.md` → `:50`.
- [ ] `grep -n '"build": "cds build --production && node scripts/check-build-resources.js"' package.json` → 1 linha; `grep -n "node scripts/lib/guarda.js --self-test\"" package.json` → 1 linha (fim de `lint:guardas`, 11 guardas hoje); `grep -n "gen:adapters" package.json` → sem saída.
- [ ] Ausências esperadas: `ls srv/connectors/adapters srv/connectors/registry.js scripts/gen-adapters-index.js scripts/check-tipo-fora-do-adaptador.js test/fixtures/adapters test/lib/test-adapters.js test/lib/test-adapters-ensaio.js test/_harness/adapters-ensaio-filho.js test/_harness/adapters-golden.js` → nenhum existe; `grep -rn "SYNTHETIC_BENCH" srv/ scripts/ test/` → sem saída; `grep -n "tipo-literal-ok" srv/connectors/check.js` → sem saída.
- [ ] Corpus de referência: `node -e "const {casos}=require('./test/fixtures/auditlog-payloads-referencia.json');console.log(casos.length, casos.filter(c=>c.raw).length)"` → `56 55`; `grep -n "^const RAW_" test/lib/test-normalize.js` → `:25`, `:42`, `:56`, `:77`; `grep -n "^  const da = { ...RAW_CONFIG_USER, category: 'audit.data-access' };" test/lib/test-normalize.js` → `:129`; `grep -n "^const rawConfig = \|^const rawSec = \|^const ceS4 = " test/lib/test-rule-vocabulario.js` → 3 linhas em `:42-77`; `grep -n "^const CE_VALIDO" test/lib/test-push-port.js` → `:61`; `grep -n "^function evento(over = {})" test/lib/test-cf-events.js` → 1 linha.

### 0.4 Medições de referência — a régua da equivalência

- [ ] `node -e "const c=require('crypto');const s=(x)=>c.createHash('sha256').update(JSON.stringify(x)).digest('hex');const ra=require('./srv/lib/rule-attributes');const st=require('./srv/lib/system-types');console.log(s(ra.listAttributes('en')));console.log(s(ra.listAttributes('pt')));console.log(s(st.listTypes('en')));console.log(s(st.listTypes('pt')));console.log(s(ra.eventTypeValues()),ra.eventTypeValues().length);console.log(s(ra.categoryValues()),ra.categoryValues().join(','))"` → `d59aa09b5a257f8193e3b50599e4d0f40742c08513014460957ac53fd0e82492`, `2cd80dd48beb958b922f1739b45489966a4319a8085a5ca9b71780c39fe65a93`, `b404757d9b24189348d734bb2b873dae0d2b3790ba45ecb226097585aa66530f`, `48b8e525a32528d36b2ae9feecd21d596bcd2461012074f67fbeb712375dda57`, `6f19392859a97536994a18f2987d9b92a3306e630f2b0971b8596f5ccf870120 70`, `7de767534eec88909f2c8364060905b48f9f4f06ff56b2e5dbf1a77699418f37 audit.configuration,audit.security-events,audit.data-access,audit.data-modification,push.cloudevent,cf.audit`.
- [ ] `node -e "const n=require('./srv/connectors/normalize');console.log(Object.keys(n.CANONICAL_TABLE).join(','));console.log(Object.entries(n.FIELD_LISTS).map(([k,v])=>k+'='+v.length).join(' '))"` → `audit.configuration,audit.security-events,audit.data-access,audit.data-modification,*,push.cloudevent,cf.audit` e `AUDITLOG=26 S4_EVENTS=7 CF_EVENTS=13`.
- [ ] `sha256sum srv/lib/rule-attributes.js srv/lib/ai/redactor.js srv/lib/ai/analysis-planner.js srv/lib/content-packs.js srv/lib/system-types.js srv/connectors/scan.js srv/connectors/ingest.js srv/connectors/watchdog.js | cut -c1-16,66-` → `de9c2bcdfd6b0d7a`, `45a0c4097991954f`, `46c7ed2efccff71d`, `dad0147a3f4a1211`, `4b074731484f05e3`, `3226afb91f122756`, `ad36a8a9e0f25f96`, `7a13f4adcfd56816` — estes oito arquivos **não são editados** por esta entrega; a ETAPA 11 confere que continuam iguais.
- [ ] `node -e "const t=Date.now();require('./srv/lib/rule-attributes');console.log(Date.now()-t)"` → anotar (8 ms em 2026-09-22); `node -e "const t=Date.now();require('./srv/connectors/readers');console.log(Date.now()-t)"` → anotar (215 ms).
- [ ] `node -v` → `v20` ou superior.

### 0.5 Linhas de base e medições no DEV

- [ ] `npm test` → `76 suíte(s): 75 pass, 0 fail, 1 skip`; `npm run lint` → exit 0; `npm run lint:docs` → exit 0; `node scripts/check-escrita-em-conector.js` → anotar o sumário (quantos arquivos varridos; hoje os 11 de `srv/connectors/*.js`).
- [ ] `cf apps` responde (login é do operador — se não responder, **PARAR**) e `PROBE_USER`/`PROBE_PASS` do usuário temporário estão no ambiente. Abrir a sessão pela receita de `/sessao-dev` e medir, antes de qualquer edição: (a) `GET …/main/listSystemTypes()` com `Accept-Language: en` → gravar `body.value` em `<rascunho>/listSystemTypes.antes.json` e conferir `assert.deepStrictEqual(body.value, require('./srv/lib/system-types').listTypes('en'))` → passa (o servidor deployado e o working tree concordam; se não concordarem, finding e a ETAPA 9 compara com o que o DEV devolvia); (b) `GET …/main/Sources?$select=ID,destinationName,connectorType,enabled` e, por fonte, `GET …/main/JobRuns?$top=1&$orderby=createdAt desc&$filter=source_ID eq <ID> and kind eq 'SCAN'&$select=status,createdAt` → escolher como régua do elo 5 uma fonte **habilitada cujo SCAN completa** (a mais recente do tenant pode ser justamente uma quebrada) e anotar `source_ID` e `status`; (c) `POST …/main/checkSourceDestination` com `{ "destinationName": "<destinationName dessa fonte>" }` → anotar `ok`, `stage`, `code`, `connectorType` (é o que a ETAPA 9 tem de reproduzir); (d) `GET …/main/Events?$top=1&$orderby=occurredAt desc&$filter=source_ID eq <source_ID>&$select=normalized` → anotar o conjunto ordenado de chaves de `JSON.parse(normalized)` e a `category` do evento (o `eventType` vive **dentro** do JSON; não há coluna com esse nome).

Divergência em contagem de suíte: anotar a nova como linha de base (é o que a ETAPA 11 compara) — só a ausência de âncora, o código fora do HEAD (0.1) ou o `cf apps` mudo (0.5) PARAM.

**Runtime:** medições de leitura (0.4, 0.5) e suítes de linha de base — nenhum caminho alterado é exercitado; os números viram a régua das etapas seguintes.

---

## ETAPA 1 — Corpus e golden do código ATUAL, antes de mover uma linha (Complexidade: Média)

**Arquivos:** `test/fixtures/adapters/corpus/AUDITLOG.json`, `test/fixtures/adapters/corpus/CF_EVENTS.json`, `test/fixtures/adapters/corpus/S4_EVENTS.json`, `test/fixtures/adapters/golden/AUDITLOG.json`, `test/fixtures/adapters/golden/CF_EVENTS.json`, `test/fixtures/adapters/golden/S4_EVENTS.json`, `test/fixtures/adapters/golden/catalogo.json`, `test/_harness/adapters-golden.js`.

O golden é a saída do `normalize()` de HOJE sobre um corpus fixo; depois desta etapa ele só é lido (Diretiva 8).

### 1.1 Corpus — três arquivos, um por adaptador

Shape comum: `{ "_comentario": "<o que é, de onde veio, a convenção de origem>", "registros": [ { "origem": "<arquivo:linhas | cópia adaptada de X, campo trocado | fixture sintética (cobertura de categoria)>", "raw": { … } } ] }`. `origem` é obrigatória em todo registro — a convenção do `_comentario` de `test/fixtures/auditlog-payloads-referencia.json`.

- **AUDITLOG** — o harness (1.3) carrega primeiro os 55 `casos[].raw` da referência (o caso sem `raw` fica de fora; `origem` = `auditlog-payloads-referencia.json#<ruleKey>`), e `corpus/AUDITLOG.json` traz **só os extras**: `RAW_CONFIG_ROLECOLLECTION`, `RAW_CONFIG_USER`, `RAW_SECURITY_IDP`, `RAW_SECURITY_AUTH_FAIL` copiados de `test/lib/test-normalize.js:25-89`; `da` (`:129`, `audit.data-access`); `alien` (`:131`, `audit.esquisita` — exercita o curinga `*`); `broken` (`:136`, `message: 'não sou json {'`); uma cópia de `RAW_CONFIG_USER` com `category: 'audit.data-modification'` (origem declarada: cópia adaptada, categoria); uma cópia de `RAW_CONFIG_USER` **sem `time`** (recusa esperada `ingest_event_time_missing`); `rawConfig()`, `rawSec()` e `rawConfig({ user: 'sb-x' })` de `test/lib/test-rule-vocabulario.js:42-60` materializados. Piso: ≥ 60 registros no total.
- **CF_EVENTS** — `evento()` de `test/lib/test-cf-events.js` materializado e sete variações: `{ type: 'app.crash' }`, `{ type: '' }`, `{ type: undefined }` (chave ausente no JSON), `{ data: { index: '1' } }`, `{ target: undefined }`, `{ guid: 'g2' }`, `{ created_at: undefined }` (recusa esperada). Piso: ≥ 6.
- **S4_EVENTS** — `CE_VALIDO()` de `test/lib/test-push-port.js:61`; `type` `sap.s4.beh.salesorder.v1.SalesOrder.Changed.v1`; `…PurchaseOrder.Deleted.v1`; `{ type: 'x.y.z' }` (fallback); sem `time` (recusa esperada); sem `data`; `data: { key: 'BP-1', nested: { a: 1 } }`. Piso: ≥ 3.

### 1.2 Golden

`golden/<ID>.json` = array na ordem do corpus: `{ "i": n, "origem": "…", "saida": { eventType, actorId, occurredAt, nativeEventId, payloadHash, normalized } }` ou `{ "i": n, "origem": "…", "erro": "<code>" }` quando `normalize` lança (o `code` do erro tipado — `e.code`). `golden/catalogo.json` = `{ "listAttributes": { "en": [...], "pt": [...] }, "listTypes": { "en": [...], "pt": [...] }, "eventTypeValues": [...], "categoryValues": [...] }` — os objetos, não os shas (os shas da ETAPA 0.4 conferem o arquivo). Gravação com `JSON.stringify(obj, null, 2) + '\n'`.

### 1.3 `test/_harness/adapters-golden.js`

Módulo de apoio (importado pela suíte da ETAPA 6 — regra (c) de `check-exports-sem-consumidor`), com três funções e um modo de linha de comando:

- `carregarCorpus(id)` → `[{ origem, raw }]` (AUDITLOG = 55 da referência + extras do arquivo; os outros = o arquivo).
- `saidaDe(mapFn, raw)` → `{ saida }` ou `{ erro: e.code }` — **sem** `try` que engula outra coisa: erro sem `code` relança.
- `compararComGolden(id, mapFn)` → `{ total, divergencias: [{ i, origem, esperado, obtido }] }`, comparando `JSON.stringify` dos dois lados.
- `node test/_harness/adapters-golden.js --gravar` → grava os quatro golden a partir de `require('../../srv/connectors/normalize').normalize` (a fachada — hoje, o módulo inteiro) e imprime `golden gravado — AUDITLOG=<n> CF_EVENTS=<n> S4_EVENTS=<n>`; `--conferir` → compara pelo mesmo caminho e imprime `OK — 3 adaptador(es), <N> registro(s), 0 divergência(s)` (exit 0) ou lista as divergências (exit 1); `--conferir --via adaptadores` → compara usando `require('../../srv/connectors/adapters/<ID>/normalize').map` (só existe a partir da ETAPA 2).

### Validação da Etapa 1

**Estática:**

- [ ] `ls test/fixtures/adapters/corpus/AUDITLOG.json test/fixtures/adapters/corpus/CF_EVENTS.json test/fixtures/adapters/corpus/S4_EVENTS.json test/fixtures/adapters/golden/AUDITLOG.json test/fixtures/adapters/golden/CF_EVENTS.json test/fixtures/adapters/golden/S4_EVENTS.json test/fixtures/adapters/golden/catalogo.json test/_harness/adapters-golden.js` → 8 existem
- [ ] `node -e "const g=(f)=>require('./test/fixtures/adapters/golden/'+f+'.json');console.log(g('AUDITLOG').length,g('CF_EVENTS').length,g('S4_EVENTS').length,g('AUDITLOG').filter(x=>x.erro).length,g('CF_EVENTS').filter(x=>x.erro).length,g('S4_EVENTS').filter(x=>x.erro).length)"` → `≥60 ≥8 ≥7 1 1 1`
- [ ] `node -e "const r=require('./test/fixtures/adapters/corpus/AUDITLOG.json').registros;console.log(r.length, r.filter(x=>!x.origem).length)"` → `≥11 0`
- [ ] `node -e "const c=require('crypto');const g=require('./test/fixtures/adapters/golden/catalogo.json');const s=(x)=>c.createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0,16);console.log(s(g.listAttributes.en),s(g.listTypes.en),g.eventTypeValues.length)"` → `d59aa09b5a257f81 b404757d9b241893 70`
- [ ] `node --check test/_harness/adapters-golden.js` sem erro

**Runtime:**

- [ ] `node test/_harness/adapters-golden.js --conferir` → `OK — 3 adaptador(es), N registro(s), 0 divergência(s)`, exit 0 (o golden confere consigo mesmo **hoje** — é o único momento em que isso é legítimo: prova que o harness lê o que gravou)
- [ ] Rodar `--gravar` uma segunda vez e `sha256sum` dos quatro golden → iguais aos da primeira (determinismo do harness)

**Após concluir:** documentar findings.

---

## ETAPA 2 — `kit.js` e os três diretórios de adaptador: realocação sem mudar corpo (Complexidade: Alta)

**Arquivos:** `srv/connectors/adapters/kit.js`, `srv/connectors/adapters/AUDITLOG/{adapter,reader,normalize,probe}.js`, `srv/connectors/adapters/S4_EVENTS/{adapter,normalize,push}.js`, `srv/connectors/adapters/CF_EVENTS/{adapter,reader,normalize,probe}.js` — **só criação**; nenhum arquivo existente é editado nesta etapa (as fachadas são a ETAPA 4; até lá as duas cópias convivem).

### 2.1 `srv/connectors/adapters/kit.js`

Blocos realocados de `srv/connectors/normalize.js`, com os corpos intactos: `:56-61` (`instanteOu422`, com o comentário `:36-55`), `:192-197` (`stableStringify`), `:199` (`sha256`), `:202-205` (`tryParse`), `:341-349` (`CAMPO_EVENT_TYPE`), `:351-359` (`CAMPO_CATEGORY`), `:361-370` (`CAMPO_ACTOR_ID`), mais o docblock `:331-340` que os apresenta. Requer `crypto` e `{ ingestEventTimeMissing, asError }` de `../../lib/errors`. Dois blocos realocados de `srv/connectors/check.js`: `:67-74` (`SOURCE_CHECK_WINDOW_MINUTES`, com o docblock) e `:86-104` (`oneCallBudget`, com o docblock) — renomeado para `orcamentoDeUmaChamada` (o PLAN §4.2 fixa o nome; o corpo é o mesmo). Três funções novas:

```js
/** Laço que todo mapper faz: itera a lista fechada; `undefined` não entra, `null` permanece (ADR-0034). */
function lacoDeCampos(fields, ctx) {
  const out = {};
  for (const f of fields) {
    const v = f.pick(ctx);
    if (v !== undefined) out[f.key] = v;
  }
  return out;
}

/** Janela da leitura de prova: `SOURCE_CHECK_WINDOW_MINUTES` para trás do relógio injetado. */
function janelaDeProva(now) {
  const windowTo = now();
  const windowFrom = new Date(windowTo.getTime() - SOURCE_CHECK_WINDOW_MINUTES * 60_000);
  return { windowFrom, windowTo };
}
```

`module.exports = { instanteOu422, stableStringify, sha256, tryParse, lacoDeCampos, janelaDeProva, orcamentoDeUmaChamada, SOURCE_CHECK_WINDOW_MINUTES, CAMPO_EVENT_TYPE, CAMPO_CATEGORY, CAMPO_ACTOR_ID };` — cada nome tem consumidor nos adaptadores, nas fachadas (ETAPA 4) ou em `test-source-check.js:195` (via `check.js`).

### 2.2 `AUDITLOG/`

| Arquivo | Origem (linhas de hoje) | O que muda além do caminho |
|---|---|---|
| `reader.js` | `srv/connectors/auditlog.js` inteiro | `require('../lib/destinations')` → `require('../../../lib/destinations')`; exporta `{ readWindow }` como hoje |
| `normalize.js` | `normalize.js:69-111` (`CRUD_OPS`, `CONFIG_OBJECT_SLUGS`, `SECURITY_EVENT_MAP`, com os comentários), as cinco entradas `audit.configuration`, `audit.security-events`, `audit.data-access`, `audit.data-modification` e `'*'` de `:113-187` como `const categories = { … }` (o comentário `:112` vem junto), `:219-329` (`SYSTEM_USER_LITERALS` … `deriveSecurityEvent`, com os comentários `:207-218`), `:372-636` (docblock do vocabulário + `NORMALIZED_FIELDS`), `:643-671` (`mapAuditlog`) | `CANONICAL_TABLE['…']` → `categories['…']` em `:299`, `:319`, `:650`, `:651`; o laço `:656-661` → `const normalized = lacoDeCampos(NORMALIZED_FIELDS, ctx);`; `CAMPO_*`, `instanteOu422`, `stableStringify`, `sha256`, `tryParse` vêm de `../kit`; exporta `{ map: mapAuditlog, fields: NORMALIZED_FIELDS, categories }` |
| `probe.js` | `check.js:112-147` (docblock + a função) | `module.exports = async ({ destination, timeoutMs, now, logger, readWindow }) => { … }`; `const { windowFrom, windowTo } = janelaDeProva(now);` no lugar das duas linhas de janela; `budget: orcamentoDeUmaChamada()`; continua lendo o `readWindow` **injetado** (PLAN P4) |
| `adapter.js` | — | o descritor abaixo |

```js
'use strict';
// AUDITLOG — SAP Audit Log Retrieval API (subaccount do assinante), regime pull.
// A composição em ../compose.js lê este objeto; nada aqui é lido por consumidor direto.
module.exports = Object.freeze({
  identity: 'AUDITLOG',
  contract: 1,
  since: '2026-08-08',
  regime: 'pull',
  reader: require('./reader'),
  probe: require('./probe'),
  push: null,
  normalize: require('./normalize'),
});
```

### 2.3 `S4_EVENTS/`

| Arquivo | Origem | O que muda |
|---|---|---|
| `normalize.js` | `normalize.js:674-698` (comentário da porta push + `S4_OPS`, `S4_FALLBACK`, `deriveS4EventType`), a entrada `push.cloudevent` de `CANONICAL_TABLE` (com o comentário `:140-145` sobre a lista aberta) como `const categories = { 'push.cloudevent': { … } }`, `:700-761` (comentário + `S4_FIELDS`), `:763-787` (`mapS4Event`) | laço `:770-774` → `lacoDeCampos(S4_FIELDS, ctx)`; exporta `{ map: mapS4Event, fields: S4_FIELDS, categories, deriveS4EventType, S4_FALLBACK }` (os dois últimos: consumidor `test-push-port.js`) |
| `push.js` | `push.js:46-63` (docblock do registry + o objeto) | `module.exports = Object.freeze({ sourcePattern: /^[A-Za-z0-9._:/-]{1,255}$/, maxBatch: 100 });` com os comentários de `:53-60` |
| `adapter.js` | — | `identity: 'S4_EVENTS'`, `since: '2026-08-19'`, `regime: 'push'`, `reader: null`, `probe: null`, `push: require('./push')`, `normalize: require('./normalize')` |

### 2.4 `CF_EVENTS/`

| Arquivo | Origem | O que muda |
|---|---|---|
| `reader.js` | `srv/connectors/cf-events.js` inteiro | os dois `require('../lib/…')` sobem um nível a mais; exporta `{ readWindow, _setHttp }` como hoje |
| `normalize.js` | `normalize.js:803-823` (cabeçalho da porta, `CF_FALLBACK`, `deriveCfEventType`), a entrada `cf.audit` de `CANONICAL_TABLE` como `categories`, `:825-962` (comentário + `CF_FIELDS`), `:964-992` (comentário + `mapCfEvent`) | laço `:976-980` → `lacoDeCampos(CF_FIELDS, ctx)`; exporta `{ map: mapCfEvent, fields: CF_FIELDS, categories, deriveCfEventType, CF_FALLBACK }` |
| `probe.js` | `check.js:159-195` (docblock + a função) | fecha sobre `require('./reader').readWindow` (PLAN P4 — como hoje fecha sobre `cfEventsClient`); janela e orçamento pelo `kit` |
| `adapter.js` | — | `identity: 'CF_EVENTS'`, `since: '2026-09-02'`, `regime: 'pull'`, `reader`, `probe`, `push: null`, `normalize` |

`SYNTHETIC_EVENT_TYPES` (`normalize.js:801`) **não** é realocado: é produção do próprio produto (`watchdog.js`) e fica na fachada (ETAPA 4).

### Validação da Etapa 2

**Estática:**

- [ ] `node --check` em cada um dos 12 arquivos novos sem erro
- [ ] `grep -c "pick: (" srv/connectors/adapters/AUDITLOG/normalize.js` → 26; `grep -c "pick: (" srv/connectors/adapters/S4_EVENTS/normalize.js` → 7; `grep -c "pick: (" srv/connectors/adapters/CF_EVENTS/normalize.js` → 13
- [ ] `grep -c "CANONICAL_TABLE\[" srv/connectors/adapters/AUDITLOG/normalize.js` → 0 (nenhum ACESSO à tabela central; a menção em prosa do docblock do vocabulário continua verdadeira — quem publica o domínio a partir dela é o `rule-attributes`); `grep -c "categories\['" srv/connectors/adapters/AUDITLOG/normalize.js` → 4; `grep -c "^const categories = " srv/connectors/adapters/AUDITLOG/normalize.js` → 1; `grep -c "^const categories = " srv/connectors/adapters/S4_EVENTS/normalize.js` → 1; `grep -c "^const categories = " srv/connectors/adapters/CF_EVENTS/normalize.js` → 1
- [ ] `grep -c "lacoDeCampos(" srv/connectors/adapters/AUDITLOG/normalize.js` → 1; `grep -c "lacoDeCampos(" srv/connectors/adapters/S4_EVENTS/normalize.js` → 1; `grep -c "lacoDeCampos(" srv/connectors/adapters/CF_EVENTS/normalize.js` → 1; `grep -c "^function lacoDeCampos" srv/connectors/adapters/kit.js` → 1; `grep -c "^function janelaDeProva" srv/connectors/adapters/kit.js` → 1; `grep -c "^function orcamentoDeUmaChamada" srv/connectors/adapters/kit.js` → 1; `grep -c "^function instanteOu422" srv/connectors/adapters/kit.js` → 1
- [ ] `grep -c "identity:" srv/connectors/adapters/AUDITLOG/adapter.js` → 1; `grep -c "identity:" srv/connectors/adapters/S4_EVENTS/adapter.js` → 1; `grep -c "identity:" srv/connectors/adapters/CF_EVENTS/adapter.js` → 1; `grep -c "since: '2026-08-08'" srv/connectors/adapters/AUDITLOG/adapter.js` → 1; `grep -c "since: '2026-08-19'" srv/connectors/adapters/S4_EVENTS/adapter.js` → 1; `grep -c "since: '2026-09-02'" srv/connectors/adapters/CF_EVENTS/adapter.js` → 1
- [ ] `grep -c "readWindow" srv/connectors/adapters/AUDITLOG/probe.js` → 2 (o parâmetro e a chamada — a injeção continua); `grep -c "require('./reader')" srv/connectors/adapters/CF_EVENTS/probe.js` → 1
- [ ] `grep -c "require('../../../lib/destinations')" srv/connectors/adapters/AUDITLOG/reader.js` → 1; `grep -c "require('../../../lib/destinations')" srv/connectors/adapters/CF_EVENTS/reader.js` → 1
- [ ] Corpo intacto — o diff de cada bloco realocado contra a origem só tem as linhas listadas nas tabelas: `diff <(sed -n '389,636p' srv/connectors/normalize.js) <(sed -n "$(grep -n '^const NORMALIZED_FIELDS' srv/connectors/adapters/AUDITLOG/normalize.js | cut -d: -f1),+247p" srv/connectors/adapters/AUDITLOG/normalize.js)` → vazio; o mesmo para `S4_FIELDS` (`:717-761`, 45 linhas) e `CF_FIELDS` (`:842-962`, 121 linhas)

**Runtime:**

- [ ] `node test/_harness/adapters-golden.js --conferir --via adaptadores` → `OK — 3 adaptador(es), N registro(s), 0 divergência(s)`, exit 0 — o mesmo N da ETAPA 1
- [ ] `node -e "const a=require('./srv/connectors/adapters/AUDITLOG/adapter');const s=require('./srv/connectors/adapters/S4_EVENTS/adapter');const c=require('./srv/connectors/adapters/CF_EVENTS/adapter');console.log(a.identity,a.regime,typeof a.reader.readWindow,typeof a.probe,s.identity,s.regime,s.push.maxBatch,typeof s.normalize.map,c.identity,c.regime,typeof c.reader._setHttp)"` → `AUDITLOG pull function function S4_EVENTS push 100 function CF_EVENTS pull function`

**Após concluir:** documentar findings.

---

## ETAPA 3 — `compose.js`, `registry.js`, o gerador do índice e o índice (Complexidade: Alta)

**Arquivos:** `srv/connectors/adapters/compose.js`, `srv/connectors/registry.js`, `scripts/gen-adapters-index.js`, `srv/connectors/adapters/index.json` (gerado), `package.json`.

### 3.1 `srv/connectors/adapters/compose.js`

```js
'use strict';
const { translationViolations } = require('../../lib/i18n-content');

const CONTRACT_VERSION = 1;
const RE_IDENTITY = /^[A-Z][A-Z0-9_]{1,29}$/;
const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
/** Metadados que uma chave compartilhada tem de declarar iguais em todo adaptador (PLAN P9). */
const METADADOS_COMPARTILHADOS = ['label', 'description', 'example', 'personalData', 'values'];

class AdapterCompositionError extends Error {
  constructor(violations) {
    super(`composição de adaptadores inválida — ${violations.length} violação(ões):\n  - ${violations.join('\n  - ')}`);
    this.code = 'ADAPTER_COMPOSITION_INVALID';
    this.violations = violations;
  }
}

// Regime push: o produto não conecta em lugar nenhum — o broker do assinante
// entrega no webhook. Sondar o Event Mesh daqui seria a requisição de saída
// que P12/TC-CTX-23 proíbe e não provaria nada sobre a entrega. A entrada
// existe para a camada 2 do checkSourceDestination não recusar o tipo, e é
// UMA para todo adaptador push: adaptador push não escreve prova.
async function PROBE_PUSH_SEM_CHAMADA() { /* no-op deliberado */ }

/** Violações de UM descritor (V1, V2, V3, V4-forma, V7). Nunca lança: quem lança é `compose`, com todas. */
function violacoesDoDescritor(d, dir) {
  const v = [];
  const at = `${dir}/adapter.js`;
  if (!d || typeof d !== 'object') return [`${at}: descritor não é um objeto`];
  if (typeof d.identity !== 'string' || !RE_IDENTITY.test(d.identity)) v.push(`${at}: identity '${d.identity}' fora de ${RE_IDENTITY}`);
  else if (d.identity !== dir) v.push(`${at}: identity '${d.identity}' diferente do diretório '${dir}'`);
  if (d.contract !== CONTRACT_VERSION) v.push(`${at}: contract ${d.contract} — este produto compõe o contrato ${CONTRACT_VERSION}`);
  if (typeof d.since !== 'string' || !RE_DATA.test(d.since)) v.push(`${at}: since '${d.since}' não é data ISO (AAAA-MM-DD)`);
  if (d.regime === 'pull') {
    if (!d.reader || typeof d.reader.readWindow !== 'function') v.push(`${at}: regime pull sem reader.readWindow`);
    if (typeof d.probe !== 'function') v.push(`${at}: regime pull sem probe`);
    if (d.push) v.push(`${at}: regime pull com contrato push`);
  } else if (d.regime === 'push') {
    if (!d.push || !(d.push.sourcePattern instanceof RegExp)) v.push(`${at}: regime push sem push.sourcePattern (RegExp)`);
    if (!d.push || !Number.isInteger(d.push.maxBatch) || d.push.maxBatch <= 0) v.push(`${at}: regime push sem push.maxBatch inteiro > 0`);
    if (d.reader) v.push(`${at}: regime push com reader`);
    if (d.probe) v.push(`${at}: regime push com probe — a prova sem chamada é do compositor`);
  } else {
    v.push(`${at}: regime '${d.regime}' fora de {pull, push}`);
  }
  const n = d.normalize;
  if (!n || typeof n.map !== 'function') v.push(`${at}: normalize.map ausente`);
  if (!n || !Array.isArray(n.fields) || n.fields.length === 0) v.push(`${at}: normalize.fields vazio`);
  else {
    for (const f of n.fields) {
      const fat = `${at} campo '${f && f.key}'`;
      if (!f || typeof f.key !== 'string' || !f.key || f.key.includes('.')) v.push(`${fat}: key ausente ou com ponto`);
      if (!f || typeof f.pick !== 'function') v.push(`${fat}: pick ausente`);
      if (f) {
        v.push(...translationViolations(f.label, `${fat}.label`, { translatable: true, required: true }));
        v.push(...translationViolations(f.description, `${fat}.description`, { translatable: true, required: true }));
      }
    }
  }
  if (!n || !n.categories || typeof n.categories !== 'object') v.push(`${at}: normalize.categories ausente`);
  else {
    for (const [cat, spec] of Object.entries(n.categories)) {
      if (!spec || !Array.isArray(spec.types) || typeof spec.fallback !== 'string') v.push(`${at}: categoria '${cat}' sem types[] ou fallback`);
    }
  }
  return v;
}

/**
 * Compõe os registros derivados a partir dos descritores, NA ORDEM RECEBIDA
 * (quem ordena por `since` é o gerador do índice; `registry.js` lê nessa ordem).
 * @param {Array<{descriptor: object, dir: string}>} entradas
 * @throws AdapterCompositionError com TODAS as violações
 */
function compose(entradas) {
  const violations = [];
  for (const { descriptor, dir } of entradas) violations.push(...violacoesDoDescritor(descriptor, dir));
  // Regras ENTRE descritores: V1 duplicata, V4 categoria com dois donos, V5 chave compartilhada divergente.
  const donos = new Map();
  const donosDeCategoria = new Map();
  const primeiraDeclaracao = new Map();
  for (const { descriptor: d, dir } of entradas) {
    if (!d || typeof d.identity !== 'string') continue;
    if (donos.has(d.identity)) violations.push(`identidade '${d.identity}' declarada em ${donos.get(d.identity)}/ e em ${dir}/`);
    donos.set(d.identity, dir);
    for (const cat of Object.keys((d.normalize && d.normalize.categories) || {})) {
      if (donosDeCategoria.has(cat)) violations.push(`categoria '${cat}' declarada por ${donosDeCategoria.get(cat)} e por ${d.identity} — uma categoria tem um dono`);
      donosDeCategoria.set(cat, d.identity);
    }
    for (const f of (d.normalize && Array.isArray(d.normalize.fields) ? d.normalize.fields : [])) {
      if (!f || typeof f.key !== 'string') continue;
      const anterior = primeiraDeclaracao.get(f.key);
      if (!anterior) { primeiraDeclaracao.set(f.key, { f, id: d.identity }); continue; }
      for (const m of METADADOS_COMPARTILHADOS) {
        if (JSON.stringify(f[m]) !== JSON.stringify(anterior.f[m])) {
          violations.push(`chave '${f.key}' diverge em '${m}' entre ${anterior.id} e ${d.identity} — mesma chave, mesmo significado`);
        }
      }
    }
  }
  if (violations.length) throw new AdapterCompositionError(violations);

  const out = { identities: [], adapters: {}, READERS: {}, PUSH_TYPES: {}, PROBES: {}, MAPPERS: {}, FIELD_LISTS: {}, CANONICAL_TABLE: {} };
  for (const { descriptor: d } of entradas) {
    out.identities.push(d.identity);
    out.adapters[d.identity] = d;
    if (d.regime === 'pull') { out.READERS[d.identity] = d.reader; out.PROBES[d.identity] = d.probe; }
    else { out.PUSH_TYPES[d.identity] = d.push; out.PROBES[d.identity] = PROBE_PUSH_SEM_CHAMADA; }
    out.MAPPERS[d.identity] = d.normalize.map;
    out.FIELD_LISTS[d.identity] = d.normalize.fields;
    Object.assign(out.CANONICAL_TABLE, d.normalize.categories);
  }
  for (const k of Object.keys(out)) if (out[k] && typeof out[k] === 'object') Object.freeze(out[k]);
  return Object.freeze(out);
}

module.exports = { compose, AdapterCompositionError, CONTRACT_VERSION };
```

`translationViolations` é a mesma função que `system-types.js:184` usa; conferir a assinatura em `srv/lib/i18n-content.js` antes de chamar (Diretiva 3) — se o terceiro parâmetro não aceitar `{ translatable, required }` com essa forma, ajustar a chamada, nunca a função.

### 3.2 `srv/connectors/registry.js`

```js
'use strict';
const path = require('node:path');
const cds = require('@sap/cds');
const { compose } = require('./adapters/compose');

const LOG = cds.log('adapters');
const RAIZ = path.join(__dirname, 'adapters');
// GERADO por `npm run gen:adapters`; `--check` no build e no lint acusa índice defasado.
const indice = require('./adapters/index.json');

const entradas = indice.adapters.map((e) => {
  const descriptor = require(path.join(RAIZ, e.dir, 'adapter.js'));
  if (!descriptor || descriptor.identity !== e.identity) {
    // Índice defasado que chegou ao runtime: falha no boot, nunca em silêncio.
    const err = new Error(`adapters/index.json aponta '${e.identity}' para ${e.dir}/, cujo descritor declara '${descriptor && descriptor.identity}' — rode npm run gen:adapters`);
    err.code = 'ADAPTER_COMPOSITION_INVALID';
    throw err;
  }
  return { descriptor, dir: e.dir };
});

const REGISTRY = compose(entradas);
LOG.info(`[adapters] composição: ${REGISTRY.identities.join(', ')} (contrato ${indice.contract})`);

module.exports = REGISTRY;
```

### 3.3 `scripts/gen-adapters-index.js`

Molde: `scripts/gen-openapi.js` (self-test antes de tudo, `--check` que recusa artefato defasado, saída determinística). Estrutura:

- `descobrir(raizAdapters)` → diretórios de `raizAdapters` que contêm `adapter.js`, em ordem alfabética.
- `gerarIndice(raizAdapters)` → `{ contract: CONTRACT_VERSION, adapters: [{ dir, identity, regime, since, files: { '<nome>': '<sha256>' } }] }`: requer cada `adapter.js` (caminho absoluto, cache do `require` limpo antes — `delete require.cache[...]` — para que `--check` leia o disco e não a cópia do processo), roda `compose()` sobre TODOS (descritor inválido = imprime as violações e exit 1), ordena por `(since, identity)`, lista os arquivos `.js` e `.json` de cada diretório em ordem alfabética com `sha256` do conteúdo. Nunca inclui `index.json` nem timestamp.
- `serializar(indice)` → `JSON.stringify(indice, null, 2) + '\n'`.
- `compararIndice(raizAdapters, arquivoIndice)` → lista de problemas: diretório sem entrada (`<dir>/: sem entrada no índice`), entrada sem diretório, hash divergente (`<dir>/<arquivo>: hash divergente`), ordem divergente, `contract` divergente. Vazio = em dia.
- Linha de comando: sem flag → grava `srv/connectors/adapters/index.json` e imprime `[adapters] índice gravado — N adaptador(es)`; `--check` → `compararIndice` sobre `srv/connectors/adapters`, imprime `[adapters] índice OK — N adaptador(es)` (exit 0) ou os problemas com a remediação `npm run gen:adapters` (exit 1); `--packaged` → `compararIndice` sobre `gen/srv/srv/connectors/adapters` contra o `index.json` empacotado lá dentro **e** contra o fonte, imprime `[adapters] pacote OK — gen/srv ≡ índice` ou os artefatos ausentes/divergentes (exit 1). `[raiz]` opcional como primeiro argumento posicional (a suíte aponta para cópias temporárias).
- `selfTest()` (`check-autoprova`): num diretório temporário com dois adaptadores mínimos válidos (descritores sintéticos escritos pelo próprio self-test, regime pull e push), gera o índice e depois (a) cria um terceiro diretório sem regravar → acusado; (b) altera um byte de um artefato → acusado; (c) duplica a identidade → `compose` acusa; (d) árvore íntegra → limpo. `PISO_ADAPTADORES = 1` — zero adaptadores descobertos é medir o vácuo e sai 1.
- `module.exports = { gerarIndice, compararIndice, serializar }` — consumidores: `test/lib/test-adapters.js` e `test/lib/test-adapters-ensaio.js` (ETAPAs 6 e 7).

### 3.4 `package.json`

```json
"build": "node scripts/gen-adapters-index.js --check && cds build --production && node scripts/check-build-resources.js && node scripts/gen-adapters-index.js --packaged",
"gen:adapters": "node scripts/gen-adapters-index.js",
```

e, ao fim de `lint:guardas`: ` && node scripts/gen-adapters-index.js --check`. (A guarda de literal entra na ETAPA 5.)

### 3.5 Gerar

`npm run gen:adapters` → `srv/connectors/adapters/index.json`.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "^class AdapterCompositionError" srv/connectors/adapters/compose.js` → 1; `grep -c "ADAPTER_COMPOSITION_INVALID" srv/connectors/adapters/compose.js` → 1; `grep -c "^function compose" srv/connectors/adapters/compose.js` → 1; `grep -c "^async function provaDePortaQueRecebe" srv/connectors/adapters/compose.js` → 1 (a prova sem chamada do regime push; o nome descreve o que ela é, e o docblock acima dela explica por que não há o que sondar); `grep -c "^const CONTRACT_VERSION = 1;" srv/connectors/adapters/compose.js` → 1; `grep -c "producersOf" srv/connectors/adapters/compose.js` → 0
- [ ] `grep -c "require('./adapters/index.json')" srv/connectors/registry.js` → 1; `grep -c "cds.log('adapters')" srv/connectors/registry.js` → 1; `grep -c "ADAPTER_COMPOSITION_INVALID" srv/connectors/registry.js` → 1; `grep -c "\[adapters\] composição:" srv/connectors/registry.js` → 1
- [ ] `grep -c "^function selfTest" scripts/gen-adapters-index.js` → 1; `grep -c "^const PISO_ADAPTADORES = 1;" scripts/gen-adapters-index.js` → 1; `grep -c "'--check'" scripts/gen-adapters-index.js` → 1; `grep -c "'--packaged'" scripts/gen-adapters-index.js` → 1
- [ ] `grep -c '"gen:adapters": "node scripts/gen-adapters-index.js"' package.json` → 1; `grep -c "gen-adapters-index.js --check && cds build --production" package.json` → 1; `grep -c "gen-adapters-index.js --packaged" package.json` → 1; `grep -c "&& node scripts/gen-adapters-index.js --check\"" package.json` → 1
- [ ] `node -e "const i=require('./srv/connectors/adapters/index.json');console.log(i.contract, i.adapters.map(a=>a.dir+'/'+a.identity+'/'+a.regime+'/'+a.since).join(' '), Object.keys(i.adapters[0].files).join(','))"` → `1 AUDITLOG/AUDITLOG/pull/2026-08-08 S4_EVENTS/S4_EVENTS/push/2026-08-19 CF_EVENTS/CF_EVENTS/pull/2026-09-02 adapter.js,normalize.js,probe.js,reader.js`
- [ ] `node --check srv/connectors/adapters/compose.js`, `node --check srv/connectors/registry.js`, `node --check scripts/gen-adapters-index.js` sem erro

**Runtime:**

- [ ] `node scripts/gen-adapters-index.js --check` → `[adapters] índice OK — 3 adaptador(es)`, exit 0; `sha256sum srv/connectors/adapters/index.json`, rodar `npm run gen:adapters` de novo, `sha256sum` igual (Diretiva 14)
- [ ] `node scripts/gen-adapters-index.js 2>&1 | head -3` → a primeira linha é `[adapters] self-test OK — 4 mutação(ões) detectada(s), 2 controle(s) negativo(s) limpo(s)` (as quatro: diretório novo sem regravar, hash divergente, identidade duplicada e artefato não empacotado; os dois controles: árvore íntegra e pacote fiel)
- [ ] `node -e "const r=require('./srv/connectors/registry');console.log(r.identities.join(','),'|',Object.keys(r.READERS).join(','),'|',Object.keys(r.PUSH_TYPES).join(','),'|',Object.keys(r.PROBES).join(','),'|',Object.keys(r.MAPPERS).join(','),'|',Object.keys(r.FIELD_LISTS).join(','),'|',Object.keys(r.CANONICAL_TABLE).join(','))"` → `AUDITLOG,S4_EVENTS,CF_EVENTS | AUDITLOG,CF_EVENTS | S4_EVENTS | AUDITLOG,S4_EVENTS,CF_EVENTS | AUDITLOG,S4_EVENTS,CF_EVENTS | AUDITLOG,S4_EVENTS,CF_EVENTS | audit.configuration,audit.security-events,audit.data-access,audit.data-modification,*,push.cloudevent,cf.audit` — e a linha `[adapters] composição: AUDITLOG, S4_EVENTS, CF_EVENTS (contrato 1)` impressa antes
- [ ] `node -e "const {compose}=require('./srv/connectors/adapters/compose');const a=require('./srv/connectors/adapters/AUDITLOG/adapter');try{compose([{descriptor:a,dir:'AUDITLOG'},{descriptor:a,dir:'DUP'}])}catch(e){console.log(e.code,e.violations.length,e.violations[0])}"` → `ADAPTER_COMPOSITION_INVALID`, **7** violações, a primeira nomeando `DUP/adapter.js` (identity ≠ diretório); as sete são: identidade fora do diretório, identidade duplicada e as cinco categorias do AUDITLOG declaradas duas vezes

**Após concluir:** documentar findings.

---

## ETAPA 4 — Fachadas, remoção dos módulos realocados, cabeçalhos que passariam a mentir e a guarda de escrita (Complexidade: Alta)

**Arquivos:** `srv/connectors/readers.js`, `srv/connectors/normalize.js`, `srv/connectors/check.js`, `srv/connectors/push.js`, `srv/connectors/index.js`, `srv/connectors/scan.js` (só comentário), `srv/connectors/auditlog.js` e `srv/connectors/cf-events.js` (removidos), `scripts/check-escrita-em-conector.js`, `test/integration/test-scan-pipeline.js`.

### 4.1 `readers.js` — inteiro

```js
'use strict';

/**
 * readers.js — projeção `connectorType → leitor` da varredura pull, derivada
 * da composição dos adaptadores (`srv/connectors/registry.js`). Origem nova
 * entra por um diretório em `srv/connectors/adapters/` e por `npm run
 * gen:adapters` — este arquivo e o executor SCAN não são editados.
 *
 * Contrato do leitor (a origem IMPLEMENTA o contrato, nunca o altera):
 *   async readWindow({ destination, windowFrom, windowTo, budget, maxPages?,
 *                      onPage?, timeoutMs?, logger }) → { records, pages, total, truncated }
 *   — orçamento consumido ANTES de cada página (L7); com onPage, streaming.
 *
 * A extensão deste contrato para leitor de ESTADO (transição+heartbeat) está
 * desenhada no ADR-0028, que segue Proposta: ela entra com o primeiro leitor de
 * estado, nunca antes.
 */

const { READERS } = require('./registry');

module.exports = { READERS };
```

### 4.2 `normalize.js` — inteiro (o que sobra depois da realocação)

Cabeçalho `:1-31` reescrito: o vocabulário canônico é o contrato entre fontes e regras (mantém a derivação medida do Audit Log como está, `:13-31`), mas a sede de cada mapper e de cada fatia da tabela é o adaptador; este módulo projeta `MAPPERS`, `FIELD_LISTS` e `CANONICAL_TABLE` da composição e guarda o único vocabulário que não é de origem — o sintético do produto. Depois:

```js
const { ingestUnknownConnector, asError } = require('../lib/errors');
const { MAPPERS, FIELD_LISTS, CANONICAL_TABLE } = require('./registry');
const { stableStringify } = require('./adapters/kit');   // consumidores: watchdog.js, test-normalize.js

/* comentário :789-800 de hoje, intacto */
const SYNTHETIC_EVENT_TYPES = Object.freeze(['source.silent']);

/**
 * Normaliza um registro cru do conector para o shape de `Events`.
 * @throws ingest_unknown_connector para tipo sem mapper
 */
function normalize(connectorType, rawRecord) {
  const mapper = MAPPERS[connectorType];
  if (!mapper) throw asError(ingestUnknownConnector(String(connectorType)));
  return mapper(rawRecord);
}

module.exports = { normalize, MAPPERS, FIELD_LISTS, CANONICAL_TABLE, SYNTHETIC_EVENT_TYPES, stableStringify };
```

`NORMALIZED_FIELDS`, `S4_FIELDS`, `CF_FIELDS`, `deriveS4EventType`, `S4_FALLBACK`, `deriveCfEventType`, `CF_FALLBACK` **saem** das exportações (consumidores só em suítes dos adaptadores — ETAPA 6 reaponta).

### 4.3 `check.js`

- Remover `:44-45` (os dois `require` de cliente); `:67-74` e `:86-104` saem (vivem no kit); acrescentar `const { PROBES, adapters } = require('./registry');` e `const { SOURCE_CHECK_WINDOW_MINUTES } = require('./adapters/kit');` (a constante continua exportada — `test-source-check.js:195`).
- Remover `:107-196` (`PROBES` inteiro, com o docblock `:107-110`).
- `defaultDeps` (`:266-270`):

```js
const defaultDeps = {
  resolve: (name, type, ctx) => destinations.resolveSourceDestination(name, type, ctx),
  // tipo-literal-ok -- costura de custo único (PLAN E4 P4, master §3.3): só a prova do AUDITLOG lê esta injeção; prova nova não a edita
  readWindow: (opts) => adapters.AUDITLOG.reader.readWindow(opts),
  probes: PROBES,
};
```

- Cabeçalho `:33-40` ("O REGISTRY DE LEITURAS DE PROVA"): reescrever — a camada 2 pergunta à projeção `PROBES` da composição; a razão de custo (não arrastar `./index` e o worker) continua; a paridade com os tipos implementados é derivada, e a suíte (`TC-F7-13a`) guarda a fachada.
- `module.exports` inalterado: `{ checkSourceDestination, PROBES, SOURCE_CHECK_TIMEOUT_MS, SOURCE_CHECK_WINDOW_MINUTES }`.

### 4.4 `push.js`, `index.js`, `scan.js`

- `push.js:46-63` → `const { PUSH_TYPES } = require('./registry');` com um comentário de duas linhas: projeção da composição; fonte push nova = diretório em `adapters/` com `regime: 'push'`. `module.exports` inalterado.
- `index.js:27-48` → o comentário passa a dizer que a lista é a ordem de composição dos adaptadores (`since`) e que a promessa da F4 ("quando o despacho virar registry, esta lista passa a derivar de lá") se cumpre agora pela composição; código: `const { identities } = require('./registry');` e `const IMPLEMENTED_CONNECTOR_TYPES = Object.freeze([...identities]);`. `registerAll` e `module.exports` inalterados.
- `scan.js:164-167` (comentário): "fonte nova só precisa de entrada em `readers.js`" → "fonte nova só precisa de um diretório em `srv/connectors/adapters/`"; nenhuma linha de código de `scan.js` muda (o sha da ETAPA 0.4 **vai** mudar por causa do comentário — anotar o novo na tabela de findings; é a única exceção prevista à lista dos oito).
- `rm srv/connectors/auditlog.js srv/connectors/cf-events.js`.

### 4.5 A guarda de escrita não pode perder os leitores

`scripts/check-escrita-em-conector.js:39-47` (`listar`) passa a incluir, além de `srv/connectors/*.js`, os `.js` de `srv/connectors/adapters/*.js` e de `srv/connectors/adapters/*/*.js` (dois níveis, ordenados). O comentário da função diz por quê: os leitores — o que a guarda existe para vigiar — vivem nos adaptadores. `PISO_ARQUIVOS` continua 3.

### 4.6 `test/integration/test-scan-pipeline.js:611`

`'srv/connectors/auditlog.js'` → `'srv/connectors/adapters/AUDITLOG/reader.js'` (TC-CTX-23a continua exigindo o `method: 'GET'` literal no cliente).

### Validação da Etapa 4

**Estática:**

- [ ] `ls srv/connectors/auditlog.js srv/connectors/cf-events.js` → nenhum existe; `wc -l srv/connectors/normalize.js` → < 120; `wc -l srv/connectors/readers.js` → < 30
- [ ] `grep -c "require('./registry')" srv/connectors/readers.js` → 1; `grep -c "require('./registry')" srv/connectors/normalize.js` → 1; `grep -c "require('./registry')" srv/connectors/check.js` → 1; `grep -c "require('./registry')" srv/connectors/push.js` → 1; `grep -c "require('./registry')" srv/connectors/index.js` → 1
- [ ] `grep -n "^const READERS = Object.freeze({" srv/connectors/readers.js` → sem saída; `grep -n "^const MAPPERS = " srv/connectors/normalize.js` → sem saída; `grep -n "^function mapAuditlog" srv/connectors/normalize.js` → sem saída; `grep -n "^const PROBES = Object.freeze({" srv/connectors/check.js` → sem saída; `grep -n "^const PUSH_TYPES = Object.freeze({" srv/connectors/push.js` → sem saída; `grep -n "require('./readers')" srv/connectors/index.js` → sem saída
- [ ] `grep -c "^const SYNTHETIC_EVENT_TYPES = Object.freeze(\['source.silent'\]);" srv/connectors/normalize.js` → 1; `grep -c "stableStringify" srv/connectors/normalize.js` → 2 (o `require` e a exportação)
- [ ] `grep -c "tipo-literal-ok" srv/connectors/check.js` → 1; `grep -c "adapters.AUDITLOG.reader.readWindow" srv/connectors/check.js` → 1; `grep -c "probes: PROBES," srv/connectors/check.js` → 1; `grep -c "SOURCE_CHECK_WINDOW_MINUTES" srv/connectors/check.js` → 2 (o `require` do kit e a exportação)
- [ ] `grep -rn "AUDITLOG\|CF_EVENTS\|S4_EVENTS" srv/ --include=*.js | grep -v "^srv/connectors/adapters/" | grep -vE ":[0-9]+:\s*(//|\*|/\*)"` → exatamente 1 linha: `srv/connectors/check.js` com `adapters.AUDITLOG.reader.readWindow`
- [ ] `grep -n "fonte nova = entrada aqui" srv/connectors/readers.js` → sem saída; `grep -n "Fonte nova = mapper novo AQUI" srv/connectors/normalize.js` → sem saída; `grep -n "Fonte push nova = entrada AQUI" srv/connectors/push.js` → sem saída; `grep -n "entrada em \`readers.js\`" srv/connectors/scan.js` → sem saída; `grep -n "entrada em \`readers.js\` + mapper no normalize + probe no check" srv/connectors/index.js` → sem saída
- [ ] `grep -c "srv/connectors/adapters/AUDITLOG/reader.js" test/integration/test-scan-pipeline.js` → 1; `grep -c "adapters" scripts/check-escrita-em-conector.js` → 4 (o docblock que diz por quê, a varredura do diretório e os dois níveis que ela concatena)
- [ ] `node scripts/gen-adapters-index.js --check` → exit 0 (nada sob `adapters/` mudou nesta etapa); `npx cds compile srv/ --to json > /dev/null` sem erro

**Runtime:**

- [ ] `node scripts/check-escrita-em-conector.js` → exit 0 com sumário de **≥ 23 arquivo(s)** varridos (10 em `srv/connectors/` + 13 sob `adapters/`)
- [ ] `node test/_harness/adapters-golden.js --conferir` → `OK — 3 adaptador(es), N registro(s), 0 divergência(s)` (agora pela fachada, que passa pelo registry)
- [ ] `node -e "const r=require('./srv/connectors/registry');const R=require('./srv/connectors/readers');const N=require('./srv/connectors/normalize');const C=require('./srv/connectors/check');const P=require('./srv/connectors/push');const I=require('./srv/connectors/index');const S=require('./srv/connectors/scan');console.log(R.READERS===r.READERS, N.MAPPERS===r.MAPPERS, N.FIELD_LISTS===r.FIELD_LISTS, N.CANONICAL_TABLE===r.CANONICAL_TABLE, C.PROBES===r.PROBES, P.PUSH_TYPES===r.PUSH_TYPES, S.defaultDeps.readers===r.READERS, I.IMPLEMENTED_CONNECTOR_TYPES.join(','))"` → `true true true true true true true AUDITLOG,S4_EVENTS,CF_EVENTS`
- [ ] `node test/lib/test-source-check.js` → `OK`, exit 0; `node test/lib/test-system-types.js` → `OK`, exit 0; `node test/lib/test-normalize.js` → `OK`, exit 0; `node test/lib/test-pack-areas.js` → `OK`, exit 0; `node test/integration/test-scan-pipeline.js` → `OK`, exit 0 (as suítes que importam só das fachadas passam **sem edição**; as quatro que importam símbolos por adaptador — `test-cf-events`, `test-push-port`, `test-rule-dsl`, `test-rule-vocabulario` — falham com `Cannot find module`/`undefined` até a ETAPA 6, e isso é esperado)

**Após concluir:** documentar findings.

---

## ETAPA 5 — Guarda de identidade literal fora do adaptador (Complexidade: Média)

**Arquivos:** `scripts/check-tipo-fora-do-adaptador.js`, `package.json`.

Construída com `criarGuarda` (`scripts/lib/guarda.js`), molde `scripts/check-escrita-em-conector.js`:

- `coletar(raiz)` → `{ identidades: [...]` (lidas de `srv/connectors/adapters/index.json` — `adapters[].identity`), `arquivos: [{ rel, linhas }]` (todo `srv/**/*.js`, com comentários mascarados por `mascarar(src, { manterStrings: true })` — identidade viaja como `'AUDITLOG'` ou como chave `AUDITLOG:`, e as strings ficam) `}`.
- `verificar(modelo)` → para cada arquivo e identidade, ocorrência de `\b<IDENTIDADE>\b` numa linha de código é violação salvo: (a) o arquivo está em `srv/connectors/adapters/<ESSA identidade>/`; (b) a linha, ou o comentário colado acima (mesma varredura de `temIsencao` da guarda-molde), traz `tipo-literal-ok -- <motivo não vazio>`. Isenção sem motivo é violação própria. Mensagens por `problema(rel, linha, 'identidade de adaptador em código fora do seu diretório', 'mova a decisão para o adaptador ou declare tipo-literal-ok -- <motivo>')`.
- `piso(modelo)` → `null` se ≥ 1 identidade e ≥ 20 arquivos; senão a frase do vácuo.
- `sumario(modelo)` → `N identidade(s) · M arquivo(s) varrido(s) · K isenção(ões) declarada(s)` — a contagem de isenções vem do `verificar` (declaradas com motivo), e é o que a validação lê.
- `casos` (self-test): literal `'AUDITLOG'` plantado em `srv/lib/x.js` → `acusa` (trecho `srv/lib/x.js`); a mesma linha com `// tipo-literal-ok -- costura` acima → `limpo`; isenção sem motivo (`// tipo-literal-ok --`) → `acusa`; identidade só em comentário (`// AUDITLOG faz X`) → `limpo`; adaptador nomeando outro (`srv/connectors/adapters/CF_EVENTS/x.js` com `'AUDITLOG'`) → `acusa`.
- `package.json` `lint:guardas`: ` && node scripts/check-tipo-fora-do-adaptador.js` ao fim (depois do `--check` do índice).

### Validação da Etapa 5

**Estática:**

- [ ] `grep -c "criarGuarda(" scripts/check-tipo-fora-do-adaptador.js` → 1; `grep -c "tipo-literal-ok" scripts/check-tipo-fora-do-adaptador.js` → 3 (a marca na constante que a guarda casa, e as duas vezes em que o docblock mostra o formato a quem vai declarar uma isenção — o token é o que a pessoa precisa copiar); `grep -c "manterStrings: true" scripts/check-tipo-fora-do-adaptador.js` → 1
- [ ] `grep -c "node scripts/check-tipo-fora-do-adaptador.js" package.json` → 1; `node --check scripts/check-tipo-fora-do-adaptador.js` sem erro

**Runtime:**

- [ ] `node scripts/check-tipo-fora-do-adaptador.js` → exit 0; self-test com `3 mutação(ões) detectada(s), 2 controle(s) negativo(s) limpo(s)`; sumário `3 identidade(s) · ≥ 60 arquivo(s) varrido(s) · 1 isenção(ões) declarada(s)`
- [ ] Prova pelo negativo, fora do self-test: `cp -r srv <rascunho>/srv-guarda && printf "const x = 'CF_EVENTS';\n" > <rascunho>/srv-guarda/lib/x.js && node scripts/check-tipo-fora-do-adaptador.js <rascunho>` → exit 1 nomeando `srv/lib/x.js:1`; a MESMA linha com `// tipo-literal-ok -- ensaio` acima → exit 0 com uma isenção a mais no sumário; apagar a cópia
- [ ] `npm run lint:guardas` → exit **1** nesta etapa, e **só** por `check-exports-sem-consumidor` acusando `test/_harness/adapters-golden.js` (exportado e ainda sem quem o importe; o runner também não o descobre). É a ETAPA 6 que traz o consumidor — a cadeia verde é cobrada lá. Qualquer outra acusação PARA a execução

**Após concluir:** documentar findings.

---

## ETAPA 6 — Suíte `test-adapters.js`, reaponte das quatro suítes e prova por mutação (Complexidade: Alta)

**Arquivos:** `test/lib/test-adapters.js` (novo), `test/lib/test-cf-events.js`, `test/lib/test-push-port.js`, `test/lib/test-rule-dsl.js`, `test/lib/test-rule-vocabulario.js`.

### 6.1 Reaponte (só imports e o que eles alcançam)

- `test-cf-events.js:43` → `const cfEvents = require('../../srv/connectors/adapters/CF_EVENTS/reader.js');` e `const cfNormalize = require('../../srv/connectors/adapters/CF_EVENTS/normalize.js');`; `normalize.CF_FIELDS` (`:316`) → `cfNormalize.fields`; `normalize.CF_FALLBACK` (`:339`, `:463`, `:472`, `:473`) → `cfNormalize.CF_FALLBACK`; `normalize.deriveCfEventType` (`:480`) → `cfNormalize.deriveCfEventType`; `[normalize.NORMALIZED_FIELDS, normalize.S4_FIELDS]` (`:446`) → `[normalize.FIELD_LISTS.AUDITLOG, normalize.FIELD_LISTS.S4_EVENTS]`. `check.PROBES.CF_EVENTS(` fica. Atualizar o cabeçalho (M-CFE-5 "remover `CF_EVENTS` do `FIELD_LISTS`" passa a ser "remover `categories`/`fields` do descritor" — a composição acusa antes da suíte; anotar).
- `test-push-port.js:48` → `const { MAPPERS } = require('../../srv/connectors/normalize.js'); const { deriveS4EventType, S4_FALLBACK } = require('../../srv/connectors/adapters/S4_EVENTS/normalize.js');`.
- `test-rule-dsl.js:30` → `const { CANONICAL_TABLE, MAPPERS, FIELD_LISTS } = require(...)` e `NORMALIZED_FIELDS` (`:503`, `:506`) → `FIELD_LISTS.AUDITLOG`.
- `test-rule-vocabulario.js:30` → `MAPPERS, FIELD_LISTS, CANONICAL_TABLE,`; `NORMALIZED_FIELDS.slice(0, 12)` (`:190`) → `FIELD_LISTS.AUDITLOG.slice(0, 12)`; `S4_FIELDS.map` (`:277`) → `FIELD_LISTS.S4_EVENTS.map`.

### 6.2 `test/lib/test-adapters.js` — Node puro, helper `it` e fecho de `test-cf-events.js:44-56`

| Caso | O que prova |
|---|---|
| `TC-ADP-1: a composição dos três descritores reproduz os registries de hoje` | as sete listas de chaves e `identities` iguais às da validação da ETAPA 3 |
| `TC-ADP-2: golden byte a byte por adaptador (TC-MRA-15)` | `compararComGolden(id, normalize.MAPPERS[id])` para os três → `divergencias.length === 0`, com piso `total ≥ 60/8/7` |
| `TC-ADP-3: catálogo servido byte a byte (TC-MRA-15)` | `assert.deepStrictEqual` de `listAttributes('en'|'pt')`, `listTypes('en'|'pt')`, `eventTypeValues()`, `categoryValues()` contra `golden/catalogo.json` — e `sha256` de `JSON.stringify(listAttributes('en'))` começa por `d59aa09b5a257f81` |
| `TC-ADP-4: identidade duplicada é recusada nomeando os dois diretórios (TC-MRA-14)` | dois descritores válidos `identity: 'DUP'` em `dir: 'DUP'` e `dir: 'DUP2'` → `ADAPTER_COMPOSITION_INVALID`, uma violação cita `DUP/` e `DUP2/` |
| `TC-ADP-5: contrato contraditório e pacote incompleto — todas as violações numa chamada (TC-MRA-14)` | um descritor válido mutado uma propriedade por vez em cópias: pull sem `probe`; pull com `push`; push com `reader`; campo sem `pick`; categoria com dois donos (dois descritores); chave compartilhada com `personalData` divergente; `contract: 2`; `since` inválido → **8** cópias inválidas compostas juntas → `violations.length ≥ 8` e cada uma nomeada por identidade/propriedade |
| `TC-ADP-6: índice defasado falha o --check (TC-MRA-14)` | cópia temporária de `srv/connectors/adapters` (`fs.cpSync`): (a) diretório `NOVO/` com descritor válido sem regravar → `compararIndice` acusa `NOVO/`; (b) entrada removida do índice → acusa; (c) um byte a mais em `CF_EVENTS/normalize.js` → acusa `hash divergente`; depois `gerarIndice` + `serializar` gravados → `compararIndice` vazio |
| `TC-ADP-9: as fachadas expõem a MESMA função, nunca cópia` | as sete igualdades por referência da ETAPA 4 |
| `TC-ADP-12: o pacote é conferido pelo artefato (R8)` | cópia que simula `gen/srv/srv/connectors/adapters` (índice + diretórios) com `S4_EVENTS/push.js` removido → `compararIndice(copia, indiceEmpacotado)` acusa o artefato ausente; íntegra → vazio |
| `TC-ADP-13: o boot recusa índice que aponta descritor de outra identidade` | cópia de `srv/` em diretório temporário com `index.json` trocando `identity` de uma entrada; `spawnSync(node, ['-e', "require('<copia>/srv/connectors/registry')"], { env: { NODE_PATH: <raiz>/node_modules } })` → `status !== 0` e `stderr` contém `ADAPTER_COMPOSITION_INVALID` |

Piso da suíte: `9` casos (`OK — 9 caso(s), nenhum falhou.`).

### 6.3 Prova por mutação — **11 mutações, M-ADP-1..3, M-ADP-5, M-ADP-6 e M-ADP-10..15, cada uma revertida por hash antes da seguinte** (a décima segunda, do consumidor com literal, é da ETAPA 7)

| # | Mutação (reverter após cada) | Caso que TEM de falhar |
|---|---|---|
| M-ADP-1 | `compose.js`: a linha `if (donos.has(d.identity)) violations.push(…)` removida | TC-ADP-4, `node test/lib/test-adapters.js` |
| M-ADP-2 | `compose.js`: `violations.push(...violacoesDoDescritor(descriptor, dir))` → `if (v.length) throw new AdapterCompositionError(v)` na primeira | TC-ADP-5 (conta < 8) |
| M-ADP-3 | `gen-adapters-index.js`: `compararIndice` compara só nomes de arquivo, ignora o hash | TC-ADP-6 (variação c) |
| M-ADP-5 | `readers.js`: `module.exports = { READERS: { ...READERS } };` | TC-ADP-9 |
| M-ADP-6 | `gen-adapters-index.js`: ordenação por `dir` em vez de `(since, identity)` + `npm run gen:adapters` | TC-ADP-3 (`listAttributes` muda de ordem) e TC-CFE-16 em `node test/lib/test-cf-events.js` |
| M-ADP-10 | `gen-adapters-index.js`: `--packaged` deixa de comparar o índice empacotado com o da fonte (só confere os artefatos) | TC-ADP-12 (variação b: pacote coerente consigo mesmo e de outra versão) |
| M-ADP-11 | `registry.js`: a comparação `descriptor.identity !== e.identity` removida | TC-ADP-13 |
| M-ADP-12 | `kit.js`: `lacoDeCampos` escreve a ausência como valor — `out[f.key] = v === undefined ? null : v;` | TC-ADP-2 (a chave passa a existir com `null` no `normalized`, e "campo ausente nunca casa" deixa de valer — o golden acusa) |
| M-ADP-13 | `compose.js`: a prova do regime que recebe vem do descritor (`out.PROBES[d.identity] = d.probe`), que a declara `null` | TC-ADP-1 (a camada 2 recusaria toda fonte push como tipo indisponível, com as quatro paridades de nome verdes) |
| M-ADP-14 | `gen-adapters-index.js`: a conferência de ordem do índice desligada | TC-ADP-6 (variação d: ordem trocada com todo o resto igual) |
| M-ADP-15 | `gen-adapters-index.js`: os artefatos comuns (`kit.js`, `compose.js`) fora da conferência | TC-ADP-6 (variação e) |

**Nota sobre M-ADP-12.** Como o PROMPT a declarava — remover o `if (v !== undefined)` e deixar `out[f.key] = v` —, ela era **vazia**: `JSON.stringify` OMITE chave de valor `undefined`, então o `normalized` sairia idêntico e nenhum caso morreria. A revisão adversarial da ETAPA 10 mediu isso (suíte inteira verde com a mutação aplicada). A mutação acima é a que de fato exercita o mecanismo — escrever a ausência como `null` — e foi a executada.

Procedimento por mutação: `sha256sum` do arquivo antes; aplicar por script no rascunho; rodar a suíte nomeada; anotar `FAIL: <caso>` e exit ≠ 0 (capturado antes de qualquer pipe); restaurar; `sha256sum` igual ao original; M-ADP-6 exige `npm run gen:adapters` antes e depois. Tabela de desfechos (mutação, arquivo, caso que caiu, exit, sha revertido) preenchida nesta seção.

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c "await it('TC-ADP-" test/lib/test-adapters.js` → 9; `grep -c "require('../_harness/adapters-golden')" test/lib/test-adapters.js` → 1; `grep -c "require('../../scripts/gen-adapters-index')" test/lib/test-adapters.js` → 1
- [ ] `grep -c "adapters/CF_EVENTS/reader.js" test/lib/test-cf-events.js` → 1; `grep -c "adapters/CF_EVENTS/normalize.js" test/lib/test-cf-events.js` → 1; `grep -c "normalize.CF_FIELDS" test/lib/test-cf-events.js` → 0; `grep -c "normalize.NORMALIZED_FIELDS" test/lib/test-cf-events.js` → 0; `grep -c "adapters/S4_EVENTS/normalize.js" test/lib/test-push-port.js` → 1; `grep -c "NORMALIZED_FIELDS" test/lib/test-rule-dsl.js` → 0; `grep -c "NORMALIZED_FIELDS" test/lib/test-rule-vocabulario.js` → 0; `grep -c "S4_FIELDS" test/lib/test-rule-vocabulario.js` → 0
- [ ] `sha256sum` dos seis arquivos mutados igual ao medido antes da 6.3
- [ ] `npm run lint:guardas` → exit 0 (**13** guardas: as 11 de antes mais `gen-adapters-index --check` e `check-tipo-fora-do-adaptador`), agora que `test-adapters.js` importa o harness do golden

**Runtime:**

- [ ] `node test/lib/test-adapters.js` → `OK — 9 caso(s), nenhum falhou.`, exit 0
- [ ] `node test/lib/test-cf-events.js`, `node test/lib/test-push-port.js`, `node test/lib/test-rule-dsl.js`, `node test/lib/test-rule-vocabulario.js`, `node test/lib/test-source-check.js`, `node test/lib/test-system-types.js`, `node test/lib/test-normalize.js` → cada uma `OK`, exit 0 (TC-ADP-14: TC-F7-12/13a, TC-OCP-3, TC-CFE-8/15/16/17, TC-VOC-6/7/8/9, TC-S4P-6/7/9, TC-INS-1/2, TC-F4-1 verdes); `node test/integration/test-cf-second-reader.js` e `node test/integration/test-scan-pipeline.js` → `OK` (TC-CFE-10/12, TC-OCP-1)
- [ ] Cada M-ADP das oito produz exit ≠ 0 nomeando o caso da tabela; tabela de desfechos preenchida

**Após concluir:** documentar findings.

---

## ETAPA 7 — Ensaio de conformidade: adaptador sintético numa cópia de `srv/` (Complexidade: Alta)

**Arquivos:** `test/fixtures/adapters/SYNTHETIC_BENCH/{adapter,reader,normalize,probe}.js`, `test/fixtures/adapters/SYNTHETIC_BENCH/pack-sintetico.json`, `test/_harness/adapters-ensaio-filho.js`, `test/lib/test-adapters-ensaio.js`.

### 7.0 Hashes de referência

`sha256sum` de `srv/lib/rule-attributes.js srv/lib/ai/redactor.js srv/lib/ai/analysis-planner.js srv/lib/content-packs.js srv/lib/system-types.js srv/connectors/check.js srv/connectors/scan.js srv/connectors/adapters/AUDITLOG/*.js srv/connectors/adapters/CF_EVENTS/*.js srv/connectors/adapters/S4_EVENTS/*.js` → colar na tabela de findings (`F7-hashes`) **antes** de escrever qualquer arquivo desta etapa. É a lista que a validação compara depois.

### 7.1 O adaptador sintético (só arquivos novos, fora de `srv/`)

- `adapter.js`: `identity: 'SYNTHETIC_BENCH'`, `contract: 1`, `since: '2099-01-01'` (entra por último), `regime: 'pull'`, `reader`, `probe`, `push: null`, `normalize`.
- `reader.js`: `readWindow` devolve `{ records: [<um registro sintético>], pages: 1, total: 1, truncated: false }` sem rede.
- `probe.js`: `async () => {}` que registra em `probe.chamadas += 1` — a evidência 8 confere que foi chamada.
- `normalize.js`: `fields` = `[ { ...CAMPO_EVENT_TYPE, pick: … }, { ...CAMPO_CATEGORY, pick: () => 'synthetic.bench' }, { ...CAMPO_ACTOR_ID, pick: ({ raw }) => raw.who }, { key: 'synthField', label: {pt,en}, description: {pt,en}, example: 'x', pick: ({ raw }) => raw.field }, { key: 'synthEmail', label: {pt,en}, description: {pt,en}, example: 'a@b', personalData: true, pick: ({ raw }) => raw.email } ]` (os `CAMPO_*` vêm de `../../../srv/connectors/adapters/kit` **no produto**; na cópia o caminho relativo resolve para o kit da cópia — escrever o `require` como `require('../kit')`, que é o caminho válido depois de copiado para `adapters/SYNTHETIC_BENCH/`); `categories = { 'synthetic.bench': { derive: 'bancada', types: ['synthetic.created'], fallback: 'synthetic.event' } }`; `map(raw)` no mesmo molde dos três (`lacoDeCampos`, `instanteOu422(raw.at, 'SYNTHETIC_BENCH')`, `sha256(stableStringify(raw))`).
- `pack-sintetico.json`: um pack mínimo válido pelo shape que `content-packs.assertValid` exige (copiar o menor de `test/fixtures/packs/` e trocar o `field` de uma regra por `synthField`).

### 7.2 `test/_harness/adapters-ensaio-filho.js`

Exporta `colher(raizDaCopia)` → objeto com as nove evidências, requerendo **da cópia**: (1) `registry.identities` termina em `SYNTHETIC_BENCH` e `index.IMPLEMENTED_CONNECTOR_TYPES` o inclui; (2) `normalize('SYNTHETIC_BENCH', raw)` → `eventType`, `normalized` só com chaves de `fields`, `payloadHash` estável em duas chamadas; (3) `rule-attributes.listAttributes('en')` inclui `synthField` e `synthEmail` (com `personalData: true`) e continua com `eventType` uma vez só; (4) `ai/redactor.chavesPessoais()` inclui `synthEmail`; (5) `ai/analysis-planner.atributosDoCatalogo()` inclui `synthField`; (6) `content-packs.assertValid(require(<copia>/…/pack-sintetico.json))` não lança; (7) `system-types.knownConnectorTypes()` **não** inclui `SYNTHETIC_BENCH` e `isAvailable('SYNTHETIC_BENCH') === false` — porque nesta entrega o catálogo de tipos ainda é a sede da oferta (a derivação é do irmão METADADOS); a evidência registra o fato como está, não o inventa; (8) `check.checkSourceDestination('d', { subdomain: 'x', deps: { resolve: async () => ({ connectorType: 'SYNTHETIC_BENCH', destination: {} }) } })` → `{ ok: true, stage: 'CREDENTIAL', connectorType: 'SYNTHETIC_BENCH' }` e `probe.chamadas === 1`; (9) `scan.defaultDeps.readers.SYNTHETIC_BENCH.readWindow` é função e `push.PUSH_TYPES.SYNTHETIC_BENCH === undefined`. Quando `require.main === module`: `colher(process.argv[2])` → `process.stdout.write(JSON.stringify(...))`.

### 7.3 `test/lib/test-adapters-ensaio.js` — dois casos

`TC-ADP-7: adaptador sintético entra só com arquivos novos e é reconhecido pelos consumidores reais (TC-MRA-13)`: `tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mav-adapters-ensaio-'))`; `fs.cpSync(<raiz>/srv, tmp/srv, { recursive: true })`; `fs.cpSync(test/fixtures/adapters/SYNTHETIC_BENCH, tmp/srv/connectors/adapters/SYNTHETIC_BENCH, { recursive: true })`; `fs.writeFileSync(tmp/srv/connectors/adapters/index.json, serializar(gerarIndice(tmp/srv/connectors/adapters)))`; `spawnSync(process.execPath, [<raiz>/test/_harness/adapters-ensaio-filho.js, tmp], { cwd: <raiz>, env: { ...process.env, NODE_PATH: <raiz>/node_modules }, encoding: 'utf8' })` → `status === 0`; as nove evidências afirmadas; **hashes**: para todo arquivo de `tmp/srv` que não esteja em `adapters/SYNTHETIC_BENCH/` nem seja `adapters/index.json`, `sha256` igual ao do original em `<raiz>/srv` (o que executou é o produto, byte a byte); `grep` em `<raiz>/srv` e `<raiz>/scripts` por `SYNTHETIC_BENCH` → nenhum arquivo; o pack sintético é **recusado** pelo `content-packs` do produto (`assertValid` lança `invalidPack` citando `synthField`) — a metade que torna a evidência 6 discriminante; `fs.rmSync(tmp, { recursive: true, force: true })` em `finally`, com o caminho impresso se algo falhar antes.

`TC-ADP-8: a guarda de literal acusa a especialização de um adaptador existente`: cópia de `srv/` em outro `mkdtemp`, `srv/lib/x.js` com `const t = 'AUDITLOG';` → `spawnSync(node scripts/check-tipo-fora-do-adaptador.js <tmp>)` → `status === 1` e `stdout+stderr` nomeia `srv/lib/x.js:1`; a mesma linha com `// tipo-literal-ok -- ensaio` acima → `status === 0`.

### 7.4 M-ADP-4 — consumidor com literal (1 mutação, M-ADP-4)

| # | Mutação (reverter após cada) | Caso que TEM de falhar |
|---|---|---|
| M-ADP-4 | `srv/lib/rule-attributes.js:50`: `for (const f of Object.values(FIELD_LISTS).flat())` → `for (const f of ['AUDITLOG','S4_EVENTS','CF_EVENTS'].flatMap((k) => FIELD_LISTS[k]))` | TC-ADP-7 (evidência 3: `synthField` some do catálogo) e `node scripts/check-tipo-fora-do-adaptador.js` → exit 1 nomeando `srv/lib/rule-attributes.js` |

### Validação da Etapa 7

**Estática:**

- [ ] `ls test/fixtures/adapters/SYNTHETIC_BENCH/adapter.js test/fixtures/adapters/SYNTHETIC_BENCH/reader.js test/fixtures/adapters/SYNTHETIC_BENCH/normalize.js test/fixtures/adapters/SYNTHETIC_BENCH/probe.js test/fixtures/adapters/SYNTHETIC_BENCH/pack-sintetico.json test/_harness/adapters-ensaio-filho.js test/lib/test-adapters-ensaio.js` → 7 existem
- [ ] `grep -c "await it('TC-ADP-" test/lib/test-adapters-ensaio.js` → 2; `grep -c "require('../_harness/adapters-ensaio-filho')" test/lib/test-adapters-ensaio.js` → 1; `grep -c "NODE_PATH" test/lib/test-adapters-ensaio.js` → 1; `grep -c "mkdtempSync" test/lib/test-adapters-ensaio.js` → 2
- [ ] `grep -rl "SYNTHETIC_BENCH" srv/ scripts/` → sem saída
- [ ] `sha256sum` da lista da 7.0 → igual, arquivo a arquivo; `sha256sum srv/lib/rule-attributes.js` igual ao da ETAPA 0.4 (`de9c2bcdfd6b0d7a…`) depois da reversão de M-ADP-4

**Runtime:**

- [ ] `node test/lib/test-adapters-ensaio.js` → `OK — 2 caso(s), nenhum falhou.`, exit 0; nenhum diretório `mav-adapters-ensaio-*` sobra em `os.tmpdir()`
- [ ] M-ADP-4 aplicada → `node test/lib/test-adapters-ensaio.js` sai ≠ 0 com `FAIL  TC-ADP-7` e `node scripts/check-tipo-fora-do-adaptador.js` sai 1 nomeando `srv/lib/rule-attributes.js`; revertida por hash

**Após concluir:** documentar findings.

---

## ETAPA 8 — Documentos vivos: âncoras e caminhos realocados (Complexidade: Baixa)

**Arquivos:** `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/operations/runbooks/RUNBOOK_FONTE_CF_EVENTS.md`, `docs/api/02_Ingestao_e_Fontes.md`.

- `ENVIRONMENT_PARAMS.md:39`: `srv/connectors/push.js:66` → a linha atual de `const MAX_BODY = process.env.PUSH_MAX_BODY_BYTES` (`grep -n` depois da ETAPA 4); `:35` (`check.js:65`) confere-se — a remoção começou em `:106`, então `:65` não muda.
- `RUNBOOK_FONTE_CF_EVENTS.md:53`: `srv/connectors/cf-events.js` → `srv/connectors/adapters/CF_EVENTS/reader.js`; `:104`: "Contrato do leitor e do vocabulário: `srv/connectors/adapters/CF_EVENTS/reader.js`, `srv/connectors/adapters/CF_EVENTS/normalize.js` (`fields`)"; `:105` inalterada.
- `docs/api/02_Ingestao_e_Fontes.md:50`: "Fonte de verdade em código: as fatias `categories` de cada adaptador em `srv/connectors/adapters/*/normalize.js`, compostas em `CANONICAL_TABLE` por [`srv/connectors/normalize.js`](../../../srv/connectors/normalize.js) (o teste `test-normalize.js` valida pack×tabela)". O link continua resolvendo (a fachada existe).
- Nenhum outro documento vivo cita `auditlog.js`/`cf-events.js` fora de `docs/work/`, `docs/debt/` e do `ROTEIRO` (registro histórico — fica).

### Validação da Etapa 8

**Estática:**

- [ ] `grep -c "srv/connectors/push.js:66" docs/runtime/ENVIRONMENT_PARAMS.md` → 0; `node scripts/check-env-params.js` → exit 0 (a âncora aponta para a leitura real)
- [ ] `grep -c "srv/connectors/cf-events.js" docs/operations/runbooks/RUNBOOK_FONTE_CF_EVENTS.md` → 0; `grep -c "adapters/CF_EVENTS/reader.js" docs/operations/runbooks/RUNBOOK_FONTE_CF_EVENTS.md` → 2
- [ ] `grep -c "adapters/\*/normalize.js" docs/api/02_Ingestao_e_Fontes.md` → 1
- [ ] `grep -rn "connectors/auditlog.js\|connectors/cf-events.js" docs/ --include=*.md | grep -v "docs/work/\|docs/debt/\|docs/ROTEIRO_IMPLEMENTACAO.md\|docs/INDEX.md"` → sem saída
- [ ] `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documentação; nenhum caminho de código.

---

## ETAPA 9 — Deploy do backend no DEV e cadeia de observação (Complexidade: Alta)

**Arquivos:** somente execução (`mta_archives/`, sessão autenticada, `cf logs`, `cf ssh`).

A cadeia do PLAN §5.2 (elos 1, 2, 4, 5 — e o `listSystemTypes` idêntico), com a sessão de `/sessao-dev`. Segredos: Diretiva 15.

### 9.1 Build e deploy (RUNBOOK_DEV_HANA_FREE §3)

```bash
npm test                                             # sem regressão vs ETAPA 0.5
npm run build > build.log 2>&1; echo $?              # 0; o log traz "[adapters] índice OK — 3 adaptador(es)" ANTES do cds build e "[adapters] pacote OK — gen/srv ≡ índice" DEPOIS; nunca "resources.tgz was not created"
ls gen/srv/srv/connectors/adapters/                  # AUDITLOG CF_EVENTS S4_EVENTS compose.js index.json kit.js
mbt build                                            # binário GLOBAL
cf deploy mta_archives/mav-context-engine_1.0.0.mtar
cf apps                                              # mav-ctx-srv, mav-ctx-worker, mav-ctx-mtx: started
```

Anotar `DEPLOY_ISO` (instante do `cf deploy` terminar, UTC).

### 9.2 A cadeia

| # | Elo | Comando | Esperado | Se quebrar |
|---|---|---|---|---|
| 1 | Build guarda o pacote | as duas linhas `[adapters]` no `build.log` | presentes, exit 0 | índice defasado → `npm run gen:adapters`; `pacote` ≠ → `cds build` não copiou `adapters/` (finding crítico) |
| 2 | Boot compõe | `cf logs mav-ctx-srv --recent \| grep "\[adapters\] composição"` e o mesmo em `mav-ctx-worker` | `[adapters] composição: AUDITLOG, S4_EVENTS, CF_EVENTS (contrato 1)` nos dois | ausente/`ADAPTER_COMPOSITION_INVALID` → descritor inválido no pacote; a mensagem lista as violações |
| 3 | Catálogo de tipos idêntico | `GET …/main/listSystemTypes()` (`Accept-Language: en`) → `assert.deepStrictEqual(body.value, JSON.parse(fs.readFileSync('<rascunho>/listSystemTypes.antes.json')))` | passa | diferença → a fachada mudou algo que `listTypes` lê (não deveria — nada de `system-types.js` foi editado) |
| 4 | Verificação de destination no serviço deployado | `POST …/main/checkSourceDestination` com a mesma `destinationName` da ETAPA 0.5(c) | `ok`, `stage`, `code` e `connectorType` iguais aos anotados em 0.5(c) | `stage: 'CONNECTOR'` → `PROBES` sem a identidade no pacote; `CREDENTIAL` com `code` novo → a prova realocada mudou de comportamento |
| 5 | SCAN completa depois do deploy | após ≥ 1 ciclo da fonte pull (0.5(b)): `GET …/main/JobRuns?$top=1&$orderby=createdAt desc&$filter=kind eq 'SCAN' and source_ID eq <source_ID>&$select=createdAt,status,lastError` | `status: 'COMPLETED'` com `createdAt > DEPLOY_ISO` | `FAILED` com `connector_not_available`/`ingest_unknown_connector` → registry sem a identidade no worker |
| 6 | **SQL bruto** — o evento persistido | no contêiner do tenant (RUNBOOK §4/§5, `cf ssh mav-ctx-srv`): `SELECT normalized FROM mav_context_Events WHERE source_ID='b59223c1-83d0-4778-9446-e8ad9f5b654b' ORDER BY occurredAt DESC LIMIT 1` | o conjunto ordenado de chaves de `normalized` ⊆ `FIELD_LISTS.AUDITLOG` (`node -e` local), e as 8 chaves do evento de `audit.data-access` medido em 0.5(d) — `actorId,appOrServiceId,category,eventType,isSystemUser,orgId,spaceId,tenant` — continuam saindo para a mesma categoria | chave a mais/menos → o mapper realocado divergiu numa categoria que o golden não cobriu (PLAN R7) |

`Events` **não tem coluna `eventType`** — o tipo vive dentro do JSON de `normalized` (`db/schema.cds`: `nativeEventId`, `payloadHash`, `occurredAt`, `actorId`, `normalized`, `classifiedAt`). Se `cf ssh` estiver desabilitado, o elo 6 é lido por `GET …/main/Events?$top=1&$orderby=occurredAt desc&$filter=source_ID eq <source_ID>&$select=normalized` e o SQL fica registrado como `F9-sql` (o que a projeção OData não prova: que a coluna física é a lida — o mesmo caminho da tela).

### Validação da Etapa 9

**Estática:**

- [ ] `ls mta_archives/mav-context-engine_1.0.0.mtar` → existe, com `mtime` desta execução. As duas linhas do build são conferidas pelos comandos que as produzem — `node scripts/gen-adapters-index.js --check` e `node scripts/gen-adapters-index.js --packaged`, ambos exit 0 —, e o recorte do `build.log`/`mbt.log` fica colado na tabela de findings: log de build é artefato transitório e não entra no repositório
- [ ] `cf app mav-ctx-srv` e `cf app mav-ctx-worker` → instância `#0` em `running`

**Runtime:**

- [ ] Os seis elos da tabela com o output observado colado na tabela de findings (as linhas de log, o JSON comparado, o `status` do SCAN, as chaves do `normalized`)
- [ ] Token cacheado apagado (`ls <rascunho>/token.txt` → não existe)

**Após concluir:** documentar findings.

---

## ETAPA 10 — Revisão adversarial da entrega (Complexidade: Média)

**Arquivos:** somente leitura dos diffs das ETAPAs 1–8 (`git diff -- srv/ scripts/ test/ docs/ package.json`); escrita só na tabela de findings e, quando a correção for ordinária, no arquivo apontado.

A segunda onda acha o que a primeira introduziu. Para cada classe, uma linha na tabela de findings (`Info` quando limpa, com o comando que mediu):

1. **Regressão introduzida pela realocação** — um `require` relativo que resolve na árvore fonte e não no pacote (`gen/srv/srv/connectors/adapters/*` tem a mesma profundidade — conferir com `node -e "require('./gen/srv/srv/connectors/registry')"` de dentro de `gen/srv`); `janelaDeProva`/`orcamentoDeUmaChamada` mudaram o instante ou o teto da prova (comparar com `check.js:119-147` de HEAD).
2. **Mutação vazia** — reler as nove `M-ADP-*`: cada uma derruba o caso pelo mecanismo alegado, não por efeito colateral (ex.: M-ADP-12 cai porque o golden vê `null`, não porque o laço quebrou).
3. **Vazamento entre casos** — `TC-ADP-13` e `TC-ADP-7` limpam o `mkdtemp` mesmo quando a asserção falha; `require.cache` do gerador não contamina `--check` com a cópia do processo; `probe.chamadas` do sintético é zerado por processo (o filho é processo novo).
4. **Texto que passou a mentir** — cabeçalhos de `readers.js`, `normalize.js`, `check.js`, `push.js`, `index.js`, `scan.js:164-167`, `rule-attributes.js:9-15` e `:36-39` ("`FIELD_LISTS` (srv/connectors/normalize.js) — o registry das listas de campos POR PORTA … porta nova entra lá"): o que ainda descreve os registries literais como sede; e a `docs/api/00_Contrato_de_Erro.md:152` ("fora do registry `PUSH_TYPES`") — continua verdadeira (é a projeção).
5. **Guardas que perderam corpus** — `node scripts/check-escrita-em-conector.js` conta ≥ 23 arquivos; `check-autoprova` reconhece o `selfTest()` dos dois scripts novos; `check-exports-sem-consumidor` sem saída para `kit.js`, `compose.js`, `registry.js`, `gen-adapters-index.js`.
6. **Determinismo** — `npm run gen:adapters` duas vezes → mesmo sha; `index.json` sem caminho absoluto, sem data, sem ordem do filesystem.

Correção decorrente desta etapa re-roda a validação da etapa de origem.

### Validação da Etapa 10

**Estática:**

- [ ] Tabela de findings com ≥ 6 linhas desta etapa (uma por classe), cada uma com `Info` ou a correção aplicada
- [ ] `grep -n "o registry das listas de campos POR PORTA" srv/lib/rule-attributes.js` → anotado: se a frase ficou, o comentário passou a descrever uma projeção como sede — corrigir só o comentário (o irmão METADADOS reescreve o módulo) e registrar o novo sha na tabela
- [ ] `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO.md` → sem problemas

**Runtime:** n/a (only static) — a revisão lê; correções re-rodam as validações das etapas de origem.

---

## ETAPA 11 — Validação consolidada (Complexidade: Baixa)

**Arquivos:** somente execução.

Registrar o baseline da ETAPA 0.5 **antes** de atribuir qualquer falha a esta entrega — só contam regressões introduzidas aqui.

**Runtime (obrigatória):**

- [ ] `npm test` → `78 suíte(s): 77 pass, 0 fail, 1 skip` (76 + `test-adapters` + `test-adapters-ensaio`)
- [ ] `npm run lint` → exit 0 (ESLint + 13 guardas); `npm run lint:docs` → exit 0; `node scripts/check-exports-sem-consumidor.js --diff HEAD` → sem saída; `node scripts/check-autoprova.js` → OK com os dois scripts novos no corpus
- [ ] `npm run build` → exit 0 com as duas linhas `[adapters]` (já rodado na ETAPA 9; repetir só se algo mudou depois)
- [ ] `sha256sum srv/lib/rule-attributes.js srv/lib/ai/redactor.js srv/lib/ai/analysis-planner.js srv/lib/content-packs.js srv/lib/system-types.js srv/connectors/ingest.js srv/connectors/watchdog.js | cut -c1-16` → iguais aos da ETAPA 0.4 (`scan.js` mudou só o comentário da 4.4 — o novo sha está na tabela; se a ETAPA 10 corrigiu o comentário de `rule-attributes.js`, idem)
- [ ] `node -e "const t=Date.now();require('./srv/lib/rule-attributes');console.log(Date.now()-t)"` → < 400 ms (PLAN R4; anotar)
- [ ] Comando impossível no ambiente do executor → `DT-VALIDATION-RUNTIME-PENDING-<NN>` (comando + output esperado + bloqueador de arquivamento)

---

## ETAPA 12 — Sincronização de registries de dívida e estado do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, este PROMPT; o PLAN **fica** em `docs/work/` (o irmão METADADOS ainda não foi derivado).

> Última etapa, sempre. **Operações git (commit/branch/push/PR/merge) NUNCA são etapa** — são exclusivas do operador humano; o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 12.0 Inventário de `PENDENTE-CONSUMIDOR` — nada é herdado (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/ apps/ tools/ mta.yaml` → cada hit listado aqui com a frente dona.
- [ ] Marcador cuja frente é **esta** entrega, ou cujo par já está em `docs/work/done/`: **consumido** ou **removido** — nunca fica para a próxima.
- [ ] Símbolo novo desta entrega sem consumidor: nenhum previsto — `kit.js` (11 nomes), `compose.js` (3), `registry.js` (8 chaves), `gen-adapters-index.js` (3) têm consumidor listado nas ETAPAs 2–7. `node scripts/check-exports-sem-consumidor.js --diff HEAD` → sem saída.

### 12.1 Dívidas resolvidas/descartadas por este PROMPT

- [ ] Nenhuma DT pré-existente fecha aqui: `DT-CTX-VOCABULARIO-POR-CONECTOR-01` é do irmão METADADOS (contrato do produtor e presença por adaptador) e a `DT-CTX-MARCADOR-CHECKDEST-SEM-PROVA-01` não é tocada. Se a execução fechar alguma por evidência real, usar **/close-dt**.
- [ ] `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`: seção `## §59 — E4a: composição dos adaptadores de eventos (PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO)` após a de número mais alto (`grep -n "^## §" … | tail -1` → §58 hoje), com o marco de execução: sumário de 2 linhas, contagens (`78 suíte(s): 77 pass, 0 fail, 1 skip`; 13 guardas; 9 mutações), elos observados no DEV com `DEPLOY_ISO`, e a lista dos oito arquivos de consumidor com sha inalterado.

### 12.2 Dívidas novas residuais criadas por este PROMPT

- [ ] Só as que nasceram na tabela de findings (ex.: `F9-sql` se o elo 6 foi lido por OData; texto de `rule-attributes.js` deixado para o irmão). Cada uma em `DIVIDA_TECNICA_CONSOLIDADA.md` (seção dedicada, PROMPT de origem, arquivo, gatilho, prioridade) **e** na linha correspondente de `DIVIDAS_PENDENTES.md`, no mesmo ato; recontar o `## 1. ✅ Acionável agora — N DTs` e as três contagens do cabeçalho da CONSOLIDADA.

### 12.3 Estado do par

- [ ] Com as três portas atravessadas (checklist verde, suíte verde, elos observados sem `DT-VALIDATION-RUNTIME-PENDING` ativa): mover **só** este PROMPT para `docs/work/done/`:

  ```bash
  mv docs/work/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO.md docs/work/done/
  ```

  O PLAN fica em `docs/work/` até o irmão METADADOS concluir (PLAN compartilhado). Na linha `**Desdobramento:**` da §4.4 do master (`PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md`), acrescentar `COMPOSICAO executado em AAAA-MM-DD` com o link relativo para o PROMPT em `done/`.
- [ ] Atualizar links cruzados: `grep -rln "work/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO" docs/ srv/ test/ | grep -v "/done/"` — para cada hit, trocar o caminho antigo por `docs/work/done/<arquivo>.md`; os links deste PROMPT para o PLAN e para `../architecture/…` passam a subir dois níveis (`../../`).
- [ ] `npm run gen:index` e `npm run lint:docs` → exit 0.
- [ ] DoD parcial? **NÃO mover** — nota no cabeçalho: `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`

### Validação da Etapa 12

- [ ] `grep -rn "PENDENTE-CONSUMIDOR(E4a)" db/ srv/ mtx/ apps/ tools/` → **0**
- [ ] `grep -n "^## §59" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → 1 linha; `grep -c "ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥ 1
- [ ] Para cada DT nova: `grep -c "DT-<ID>" docs/debt/DIVIDAS_PENDENTES.md` → 1 **e** `grep -c "DT-<ID>" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥ 1; as três contagens fecham entre si
- [ ] `ls docs/work/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO.md` → não existe; `ls docs/work/done/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO.md docs/work/PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md` → presentes (PROMPT arquivado, PLAN fica)
- [ ] `grep -rln "work/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO" docs/ | grep -v "/done/"` → 0 links quebrados

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas, integração na main, medições de referência (shas, corpus, DEV), linhas de base | Baixa | somente leitura |
| 1 | Corpus e golden do código ATUAL + harness `adapters-golden` | Média | `test/fixtures/adapters/**`, `test/_harness/adapters-golden.js` |
| 2 | `kit.js` + os três diretórios de adaptador (realocação) + `adapter.js` | Alta | `srv/connectors/adapters/**` |
| 3 | `compose.js`, `registry.js`, gerador + índice, `package.json` | Alta | `srv/connectors/adapters/compose.js`, `srv/connectors/registry.js`, `scripts/gen-adapters-index.js`, `srv/connectors/adapters/index.json`, `package.json` |
| 4 | Fachadas, remoção de `auditlog.js`/`cf-events.js`, cabeçalhos, guarda de escrita recursiva, TC-CTX-23a | Alta | `srv/connectors/{readers,normalize,check,push,index,scan}.js`, `scripts/check-escrita-em-conector.js`, `test/integration/test-scan-pipeline.js` |
| 5 | Guarda `check-tipo-fora-do-adaptador` + `lint:guardas` | Média | `scripts/check-tipo-fora-do-adaptador.js`, `package.json` |
| 6 | `test-adapters.js` (TC-ADP-1..6, 9, 12, 13), reaponte de 4 suítes, M-ADP-1..3/5/6/10..12 | Alta | `test/lib/**` |
| 7 | Ensaio sintético (TC-ADP-7/8), hashes, M-ADP-4 | Alta | `test/fixtures/adapters/SYNTHETIC_BENCH/**`, `test/_harness/adapters-ensaio-filho.js`, `test/lib/test-adapters-ensaio.js` |
| 8 | Documentos vivos: âncoras e caminhos | Baixa | `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/operations/runbooks/RUNBOOK_FONTE_CF_EVENTS.md`, `docs/api/02_Ingestao_e_Fontes.md` |
| 9 | Build com as guardas, deploy DEV e os seis elos | Alta | execução |
| 10 | Revisão adversarial | Média | tabela de findings |
| 11 | Validação consolidada | Baixa | somente execução |
| 12 | Sync de registries (§59) e estado do par (PLAN fica) | Trivial | registries + este PROMPT |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12. A 1 precede tudo por definição (golden do código atual); 2 e 3 são criação pura e poderiam ser lidas em paralelo, mas a 3 valida a 2 (`compose`); a 4 é o corte — antes dela as duas cópias convivem; 5, 7 e 8 dependem da 4; 6 depende da 3 e da 4.

**Na execução, a 8 foi antecipada para dentro da 6** (finding F8-ancoras): a realocação deslocou as duas âncoras do registro de parâmetros, e `check-env-params` — que roda em `lint:guardas` e é cobrado por `TC-GRD-X1` — reprovava a cadeia inteira. Sem a 8, a validação da 6 não teria como ficar verde.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F0-schema | 0 | Média | **Âncora morta corrigida na ETAPA 0**: a ETAPA 0.5(d) e o elo 6 da ETAPA 9 mandavam ler `eventType` de `Events`. A entidade **não tem essa coluna** — `db/schema.cds` traz `source`, `nativeEventId`, `payloadHash`, `occurredAt`, `actorId`, `normalized`, `classifiedAt`, e o `eventType` vive dentro do JSON de `normalized`. Medido: `GET Events?$select=eventType` → `400 Property "eventType" does not exist in "MainService.Events"` | O elo 6 falharia com 400 no DEV e daria a impressão de regressão da entrega | PROMPT corrigido nos dois lugares (`$select=normalized`, `SELECT normalized FROM …`); o que o elo confere — o conjunto de chaves do `normalized` — não muda |
| F0-regua | 0 | Média | **A régua do elo 5 não pode ser "a fonte com o SCAN mais recente"**: medido no DEV, das 10 fontes do tenant, 7 estão com `connectorType` nulo e SCAN `FAILED` (destinations `fonte4`, `fonte5`, `IASTeste`, `TesteFonte2/3`, `testeFonte3`, `IAS_Audit_Log_Service`) e a mais recente era uma delas | ETAPA 9 elo 5 cobraria `COMPLETED` de uma fonte que já falhava antes da entrega | ETAPA 0.5(b) reescrita: escolher fonte **habilitada cujo SCAN completa**. Régua escolhida: `Central_Audit_Log_Service`, `source_ID=b59223c1-83d0-4778-9446-e8ad9f5b654b`, AUDITLOG, SCAN `QUEUED` às 15:13:49Z de 2026-09-22 |
| F0-dev | 0 | Info | **Medições de referência no DEV, com sessão autenticada** (`admin@test.com`, zid `90ea880a-45db-4c36-a2c9-59634e2e9715`, papéis Admin/TenantAdmin/Viewer/AI.Read): (a) `listSystemTypes(en)` = 6 tipos e **idêntico** ao `listTypes('en')` do working tree, gravado em `<rascunho>/listSystemTypes.antes.json`; (c) `checkSourceDestination("Central_Audit_Log_Service")` → `ok=true, stage=CREDENTIAL, code="", connectorType=AUDITLOG` (as três camadas atravessadas, com leitura real); (d) evento mais recente da fonte: `2026-09-22T14:13:48.770Z`, `category=audit.data-access`, `eventType=data-access.read`, 8 chaves — `actorId,appOrServiceId,category,eventType,isSystemUser,orgId,spaceId,tenant` | É a régua que a ETAPA 9 reproduz | O token não foi gravado; a senha entrou só por env var |
| F0-baseline | 0 | Info | Linha de base: `npm test` → `76 suíte(s): 75 pass, 0 fail, 1 skip` (83,2 s); `npm run lint` → exit 0; `npm run lint:docs` → exit 0; `check-escrita-em-conector` → `11 conector(es), 4 escrita(s) encontrada(s)`; `git status --short` = **11** (o PROMPT dizia 10: ele próprio entrou como não rastreado depois da redação); `git diff HEAD -- srv/ test/` vazio; os quatro blames dos registries em commits reais (`e0c2ac81`, `4e0b418a`, `0c4d8b4c`, `48e9e9d6`) | — | Nenhuma; a contagem 11 é a nova régua da ETAPA 11 |
| F1-golden | 1 | Info | **Golden gravado do código anterior à realocação**: `AUDITLOG=69` (os 55 payloads reais da referência + 14 extras), `S4_EVENTS=8`, `CF_EVENTS=8` — 85 registros, 3 deles recusas `ingest_event_time_missing`. As 9 derivações que as suítes afirmam (`rolecollection.created`, `user.updated`, `trust.created`, `authentication.failed`, os dois fallbacks, `data-access.read`, `audit.esquisita`) foram conferidas contra o corpus antes de gravar. Determinismo: segunda gravação com os mesmos quatro shas (`21e29b97db373d42`, `790be862282d93fd`, `71c58c300c989ddf`, `09f366040f21a115`) | É a régua da equivalência | — |
| F2-eol | 2 | Média | **EOL misto em `srv/connectors/`**: `push.js`, `index.js` e `scan.js` são **CRLF**; `normalize.js`, `check.js`, `auditlog.js`, `cf-events.js` e `readers.js` são LF. A faixa recortada de `push.js` trouxe o `\r`, e com ele o fecho `}),` não casou o `$` do `replace` — `S4_EVENTS/push.js` saiu com sintaxe inválida e **nasceu CRLF** | Arquivo de adaptador com fim de linha misto e um `node --check` vermelho | O recorte passou a remover `\r` (os arquivos de adaptador nascem LF, como a maioria da pasta); as edições das ETAPAs 4 em `push.js`/`index.js`/`scan.js` **preservam CRLF** |
| F2-categorias | 2 | **Alta** | **A troca `CANONICAL_TABLE['…']` → `categories['…']` faltou em duas das quatro linhas** — `:299` e `:319`, dentro de `deriveConfiguration` e `deriveSecurityEvent`; eu a apliquei só ao bloco do mapper. O primeiro `--conferir --via adaptadores` morreu com `ReferenceError: CANONICAL_TABLE is not defined` em `deriveConfiguration` | Ingestão do AUDITLOG quebraria em runtime para **toda** categoria de configuração e de segurança — e nenhuma validação estática da etapa teria visto | Corrigido; e é a prova de que o golden da ETAPA 1 morde: ele acusou antes de qualquer suíte. O `saidaDe` relançou certo (erro sem `code` não vira `{erro}`) |
| F2-docblock | 2 | Baixa | **Docblock órfão pré-existente**: o comentário do `mapS4Event` está em `normalize.js:700-704`, colado acima do docblock do `S4_FIELDS` e a 60 linhas da função que descreve (`:763`). Realocado **como está** (Diretiva 8: realocação não muda corpo) | Quem lê `S4_EVENTS/normalize.js` encontra o texto do mapper antes da lista de campos | Nenhuma nesta etapa; candidato a correção de texto na ETAPA 10 (classe 4) |
| F2-validacao | 2 | Baixa | **Validação que reprovava o certo**: `grep -c "CANONICAL_TABLE" AUDITLOG/normalize.js → 0` contava a menção do docblock do vocabulário (`:245`, "eventType/category derivam do CANONICAL_TABLE no rule-attributes"), que continua **verdadeira** | A etapa ficaria vermelha com o código correto | Validação trocada por `grep -c "CANONICAL_TABLE\["` → 0 (acesso em CÓDIGO), na regra do PROMPT_GUIDE §6.7 |
| F2-equivalencia | 2 | Info | **Corpo intacto, medido**: `diff` das três listas de campos contra as faixas de origem (`:389-636`, `:717-761`, `:842-962`) → **vazio nas três**; união das três fatias `categories` === `CANONICAL_TABLE` de hoje (chaves **e** conteúdo); `pick: (` 26/7/13 como antes; golden pelos adaptadores → `85 registro(s), 0 divergência(s)` | — | — |
| F3-compose | 3 | Média | **O compositor tinha de vir do produto, não do diretório varrido.** A primeira versão do gerador fazia `require(path.join(dirAdapters, 'compose.js'))` para que a suíte pudesse apontá-lo a uma cópia — mas o `compose.js` copiado para fora da árvore não resolve `../../lib/i18n-content`, e o self-test morreu com `Cannot find module`. O mesmo teria acontecido em TC-ADP-6 e no ensaio da ETAPA 7, que copiam o diretório | O gerador não rodaria sobre cópia nenhuma — e é sobre cópias que as duas provas de conformidade trabalham | `gerarIndice` passou a usar o compositor do produto sempre; o diretório varrido fornece só os descritores. O contrato de adaptador é do produto, não da cópia |
| F3-selftest | 3 | Info | Self-test do gerador com **4 mutações e 2 controles negativos** (o PROMPT previa 3 e 1): diretório novo sem regravar, hash divergente, identidade duplicada e artefato não empacotado; controles: árvore íntegra e pacote fiel. Números do PROMPT atualizados | — | — |
| F3-nomes | 3 | Baixa | Dois nomes do PROMPT trocados na implementação: `PROBE_PUSH_SEM_CHAMADA` → `provaDePortaQueRecebe` e `oneCallBudget` → `orcamentoDeUmaChamada` (este já previsto no PLAN §4.2). O primeiro por Diretiva 10 — o docblock acima dele explica o mecanismo, e repetir o nome em prosa inflaria a contagem da validação | — | Validações do PROMPT ajustadas aos nomes reais |
| F3-duplicata | 3 | Info | A recusa de identidade duplicada devolve **7** violações, não 2: identidade fora do diretório, identidade duplicada e as **cinco** categorias do AUDITLOG declaradas duas vezes. O PROMPT dizia "≥ 2"; agora diz 7 e explica a composição do número | — | — |
| F4-eisdir | 4 | **Alta** | **`TC-CTX-23a` quebrou com `EISDIR`**: o caso lista `fs.readdirSync('srv/connectors')` e lê cada entrada como arquivo — com `adapters/` virando diretório, ele morreu antes de conferir qualquer coisa. Pior: se tivesse sido escrito com um `try` tolerante, **passaria verde sem ler leitor nenhum** — a guarda GET-only existe exatamente para os leitores, que agora vivem dois níveis abaixo | O caso que impede requisição de escrita no ambiente do cliente mediria o vácuo | Enumeração recursiva no caso + piso `targets.length >= 20` (hoje 23), para que perder os adaptadores volte a ser falha e não silêncio. Mesma correção na guarda `check-escrita-em-conector` (§4.5): 11 → **23** arquivos varridos |
| F4-fachadas | 4 | Info | **Fachadas medidas**: `normalize.js` 1047 → **60** linhas, `readers.js` 29 → **23**; os cinco módulos requerem o registry uma vez cada; nenhum registry literal sobrou (`READERS`/`MAPPERS`/`PROBES`/`PUSH_TYPES`/`mapAuditlog` → 0); identidade em código fora do adaptador = **1 linha**, a costura declarada de `check.js:152`; as sete projeções são a MESMA referência da composição (`===` true nas sete); golden pela fachada verde; `npx cds compile srv/` limpo. As quatro suítes que importam símbolo por adaptador falham até a ETAPA 6 — estado esperado e declarado | — | — |
| F5-lint | 5 | Info | `npm run lint:guardas` fica **vermelho ao fim da ETAPA 5**, e por um motivo declarado: `check-exports-sem-consumidor` acusa `test/_harness/adapters-golden.js` (exportado, ainda sem quem o importe, e o runner não o descobre porque não é `test-*.js`). O consumidor chega na ETAPA 6 | Nenhum — é a ordem das etapas | A validação da cadeia verde foi movida da ETAPA 5 para a ETAPA 6, onde ela é verdadeira |
| F6-cpsync | 6 | **Alta** | **`fs.cpSync` aborta o processo Node** copiando a árvore do produto: exit **127**, stdout truncado, **stderr vazio**, sem passar pelo `catch` nem pelo `finally`, e sem rodar `process.on('exit')`. Medido isoladamente (Node v24.14.1, Windows, checkout em pasta sincronizada com caminho acentuado): a cópia manual das mesmas 102 files levou 36 ms. Copiar de temporário para temporário funciona — o que faz o defeito parecer intermitente | TC-ADP-13 e o ensaio da ETAPA 7 morreriam **sem fecho e sem mensagem** — o modo de falha que o `check-harness` existe para impedir, chegando por um caminho que ele não vê | `copiarArvore` (cópia recursiva explícita) no harness compartilhado, usada pelos dois; armadilha registrada em `docs/standards/pitfalls.md` §7.7 (invariante 5) |
| F6-mutacao-vazia | 6 | **Alta** | **M-ADP-10 nasceu vazia e sobreviveu.** Como o PROMPT a escreveu (`--packaged` lendo o índice da fonte em vez do empacotado), a suíte continuava verde: a comparação `índice empacotado ≡ índice da fonte`, que vem ANTES do laço, já derrubava os dois cenários — o laço sobre uma lista ou outra é indistinguível depois dela | Uma mutação que não morde é uma prova que não prova; ficaria na tabela dando a impressão de cobertura | Mutação re-especificada para o mecanismo que realmente sustenta o caso (remover a comparação dos dois índices) → **CAIU TC-ADP-12**. E o `compararPacote` passou a iterar o índice da FONTE de propósito, com o comentário dizendo por que a igualdade acima não é redundante |
| F6-bateria | 6 | Info | **Prova por mutação da ETAPA 6: 8 mutações, 8 mortas, 8 shas revertidos** — `M-ADP-1`→TC-ADP-4, `M-ADP-2`→TC-ADP-5, `M-ADP-3`→TC-ADP-6, `M-ADP-5`→TC-ADP-9, `M-ADP-6`→TC-ADP-3, `M-ADP-10`→TC-ADP-12, `M-ADP-11`→TC-ADP-13, `M-ADP-12`→TC-ADP-2. Exit capturado antes de qualquer pipe; `sha256` de cada arquivo conferido antes da mutação e depois da reversão | — | — |
| F7-v1-vocabulario | 7 | Média | **O modo v1 (`field`/`operator`/`value`) NÃO confere o campo contra o vocabulário; só o modo árvore (`when`) confere.** Medido: `compile({field:'synthField',operator:'EQ',value:'x'}, {knownKeys})` passa; `compile({when:{field:'synthField',op:'eq',value:'x'}}, {knownKeys})` recusa com `rule_definition_invalid`. O primeiro pack sintético do ensaio, escrito em v1, foi **aceito** pelo produto de hoje — e a evidência não discriminaria nada | Regra v1 de pack com campo inexistente instala e nunca casa: alarme instalado e mudo (o mesmo modo de falha que `effectiveConnectorType` inventado já fechou para a afinidade) | O pack do ensaio passou à forma árvore, e a recusa do produto de hoje virou asserção do caso. A lacuna do modo v1 é **DT nova** (ETAPA 12) — está fora do escopo desta entrega, que não toca o compilador |
| F7-consumidor | 7 | Média | Três superfícies novas nasceram sem leitor e a guarda as pegou: os exports do harness do golden (`gerarGolden`, `catalogoVivo`, `mappers`), os dois scripts novos (`descobrir`, `listar`, `identidadesDe`, `isencaoDe`) e o `colher` do harness do ensaio | Superfície declarada sem leitor é afirmação falsa (invariante 11) | Exports enxugados ao que tem consumidor; a nova guarda entrou em `test-guardas-do-repo.js` (TC-GRD-X1, agora **sete** guardas), e a suíte do ensaio passou a importar o harness do filho para conferir o ponto de entrada — o `spawn` continua, mas o caminho vem de `require.resolve` |
| F7-guarda-corpus | 7 | Média | **Duas exceções novas, declaradas, em `check-exports-sem-consumidor`**: (a) artefatos de `srv/connectors/adapters/<ID>/` — carregados por caminho montado a partir do índice, que é o consumo dinâmico que a própria guarda declara não enxergar; quem cobra a completude deles é a composição, que os recusa no boot; (c)+(a) `test/fixtures/**` — material que a suíte lê ou copia, e o adaptador sintético é a primeira fixture em `.js` do repositório | Sem elas, 22 falsos positivos por entrega — o que ensina a equipe a ignorar a guarda | Cada exceção com caso de self-test **e** o controle negativo que prova que o resto continua cobrado (compositor e kit ainda são cobrados; arquivo perdido fora de fixtures ainda é acusado). Self-test: 10 → **14** casos |
| F7-ensaio | 7 | Info | **Ensaio verde (TC-MRA-13 do master provado).** Na cópia, a composição virou `AUDITLOG, S4_EVENTS, CF_EVENTS, SYNTHETIC_BENCH`; as nove evidências passaram — catálogo com **42** atributos (40 + 2 da origem nova), `synthEmail` chegando marcado como dado pessoal e **mascarado** pela redação, o pack aceito na cópia e **recusado** no produto de hoje, a verificação de destination atravessando as três camadas com `probe.chamadas` de 0 → 1, o executor de varredura despachando pelo leitor novo e a porta push sem ele. **97 arquivos de `srv/` conferidos byte a byte**; os únicos arquivos a mais na cópia são os quatro do adaptador; `grep -rl SYNTHETIC_BENCH srv/ scripts/` vazio. M-ADP-4 derruba o ensaio (evidência 3) **e** a guarda de literal (`rule-attributes.js:50`), com sha revertido | — | — |
| F8-ancoras | 8 | Média | As duas âncoras de env quebraram com a realocação e **a guarda pegou**: `SOURCE_CHECK_TIMEOUT_MS` apontava `check.js:65` (a leitura foi para `:69`) e `PUSH_MAX_BODY_BYTES` apontava `push.js:66` (foi para `:53`). Isso reprovou `check-env-params` e, por tabela, `TC-GRD-X1` | Registro de parâmetros apontando para código sem relação | ETAPA 8 antecipada (era o que desbloqueava a cadeia); as duas âncoras corrigidas, `check-env-params` → `61 knob(s), 61 env(s) lida(s)`, exit 0 |
| F9-autocrlf | 9 | **Alta** | **O índice quebraria em qualquer clone no Windows.** O repositório tem `core.autocrlf = true` e **não tem `.gitattributes`** — o próprio `git status` avisa "LF will be replaced by CRLF the next time Git touches it" para os arquivos desta entrega. Como o índice guardava `sha256` dos **bytes crus**, um checkout que converte para CRLF mudaria TODOS os hashes: `gen-adapters-index --check` reprovaria, e com ele `npm run build` e `npm run lint`, acusando "hash divergente" de código que ninguém tocou. Medido: o mesmo `AUDITLOG/normalize.js` tem 22.930 bytes em LF e 23.456 em CRLF, e o hash cru difere | O build falharia para quem clonasse o repositório — e a guarda nova seria a primeira coisa que a equipe aprenderia a ignorar | O índice passou a guardar o hash do **conteúdo** (`readFileSync(abs,'utf8').replace(/\r\n/g,'\n')`), com o porquê no docblock. Provado: hash do conteúdo **igual** entre as duas formas, hash dos bytes crus **diferente**. Sem `.gitattributes` novo: a decisão de normalizar EOL no repositório é do operador, e esta entrega não a toma por ele |
| F9-mbt-ebusy | 9 | Baixa | O primeiro `mbt build` falhou com `EBUSY: resource busy or locked, rmdir 'gen\srv'` — lock do Windows sobre `gen/srv` porque **meu próprio shell** tinha entrado nesse diretório para conferir se o pacote compunha. Nada a ver com a entrega | Build falha com erro que não menciona a causa | `cd` de volta à raiz e `rm -rf gen` antes de repetir; o build seguinte passou. Vale como nota de operação: não deixar sessão com CWD dentro de `gen/` |
| F9-cadeia | 9 | Info | **Cadeia no DEV.** Elo 1: `build.log` com `[adapters] índice OK — 3 adaptador(es)` ANTES do `cds build` e `[adapters] pacote OK — gen/srv ≡ índice (3 adaptador(es))` DEPOIS, exit 0, sem "resources.tgz was not created"; as duas linhas também aparecem no `mbt.log`. Elo 2: `[adapters] composição: AUDITLOG, S4_EVENTS, CF_EVENTS (contrato 1)` no boot de **mav-ctx-srv** (16:43:06Z) e de **mav-ctx-worker** (16:45:07Z). Elo 3: `listSystemTypes(en)` **idêntico** ao JSON gravado antes do deploy. Elo 4: `checkSourceDestination("Central_Audit_Log_Service")` → `ok=true stage=CREDENTIAL code="" connectorType=AUDITLOG` — as três camadas, com a **prova realocada** fazendo leitura real contra a Audit Log API. Elo 6: evento de `2026-09-22T15:56:33.970Z`, `category=audit.data-access`, 8 chaves (`actorId,appOrServiceId,category,eventType,isSystemUser,orgId,spaceId,tenant`), **todas** em `FIELD_LISTS.AUDITLOG` | — | — |
| F9-elo5 | 9 | Info | **Elo 5 fechado, e o 6 ficou mais forte do que o previsto.** O SCAN da fonte saudável agendado para `17:13:48Z` rodou **sob o código novo** (deploy às 16:45:32Z) e saiu `COMPLETED` em 1 tentativa, com `scanWatermarkTo` avançando para `2026-09-22T17:13:48.808Z` e o próximo ciclo agendado. E o evento que o elo 6 lê passou a ser um **ingerido depois do deploy** (`occurredAt 2026-09-22T16:50:36.285Z`, colhido pela janela 16:13→17:13): as mesmas 8 chaves, todas em `FIELD_LISTS.AUDITLOG`. Ou seja: o mapper realocado gravou em `Events`, no worker deployado, o mesmo conjunto de chaves de antes | — | — |
| F9-monitor | 9 | Baixa | **Instrumento meu, medindo errado.** O monitor que armei para esperar o elo 5 olhava "o job SCAN mais recente da fonte"; quando o job de 16:13 completou, um job NOVO tomou a primeira linha — também `QUEUED` —, e o monitor nunca viu mudança de estado. Expirou com 1 evento, dando a impressão de que nada tinha acontecido, quando o desfecho já estava lá | Espera que termina em silêncio parece "ainda rodando" (é a armadilha que a própria norma do Monitor descreve: silêncio não é sucesso) | Conferido à mão logo depois; o instrumento correto seria seguir o **ID** do job, não a posição dele na lista. Vale como nota de operação — não é código do produto |
| F9-scan-alheio | 9 | Info | Sete SCAN falharam no tenant depois do deploy com `Failed to build headers.` — e são **exatamente** as sete fontes com `connectorType` nulo que já falhavam antes (`fonte4`, `fonte5`, `IASTeste`, `IAS_Audit_Log_Service`, `TesteFonte2`, `TesteFonte3`, `testeFonte3`), com destination de credencial errada. Não é regressão desta entrega: a fonte saudável passou pela verificação de credencial no mesmo minuto | Ruído que poderia ser lido como quebra da entrega | Nenhuma; as sete são resíduo de teste do tenant e já constam do retrato da ETAPA 0.5 |
| F0-ancoras | 0 | Info | Varredura automática das declarações da ETAPA 0 contra a árvore: **93 conferidas, 0 divergentes**, 23 de conferência manual (todas conferidas à mão: `wc -l` 1047/29/159/198, `module.exports` dos dois clientes, os três `require('../lib/…')`, `api/02:50`, `scan.js:61`, `guarda.js:183`, as 9 ausências esperadas, `56 55` do corpus) | — | — |
| F10-revisao | 10 | Info | **Revisão adversarial da entrega, 51 agentes em 6 lentes com céticos independentes: 31 achados confirmados, 14 refutados.** Dez de severidade Média corrigidos em voo (com a validação da etapa de origem re-rodada), vários Baixa corrigidos, cinco confirmados ficaram **fora do escopo** e viraram DT (linhas abaixo). A bateria de mutação cresceu de 8 para **11 + a do consumidor** (`M-ADP-13/14/15` acrescentadas), todas mortas, todos os shas revertidos | — | — |
| F10-mascara-guarda | 10 | **Alta** | **O mascarador de todas as guardas fica cego depois de uma divisão.** `scripts/lib/guarda.js:114` decide se `/` abre regex por `indexOf(ch) !== -1 || /[a-z]/.test(ch) === false` — ou seja, qualquer caractere que **não** seja letra minúscula abre regex. Medido: das 6 formas de divisão, **4 cegam o resto da linha** (`10 / 2`, `TOTAL / DOIS`, `f(x) / 2`, `a[0] / 2`); só `total / 2` e `this.n / 2` passam. Varredura de `srv/ scripts/ test/` (206 arquivos): **25 linhas de código vivo** perdem o resto | Toda guarda que conta marcas no código mascarado é cega nessas 25 linhas — e numa linha nova com divisão a guarda diria "limpo" sem ter lido. É defeito **pré-existente** (`guarda.js` é de entrega anterior) que esta entrega mediu | Fora do escopo: o consumidor de `guarda.js` são as 7 guardas do repositório, e mexer no mascarador re-valida todas. **DT nova** `DT-CTX-MASCARA-GUARDA-CEGA-APOS-DIVISAO-01` |
| F10-compose-cobertura | 10 | Média | **A suíte cobre menos recusas do compositor do que parece.** `TC-ADP-5` nomeia 8 violações; o compositor tem 25 `push` de recusa. Varredura neutralizando uma por vez e rodando `test-adapters.js`: das **12** recusas de uma linha, **7 sobrevivem com a suíte verde** — `identity` fora do padrão (`:82`), `identity` ≠ diretório (`:84`), `regime` fora de {pull,push} (`:103`), `normalize.map` ausente (`:108`), `normalize.fields` ausente (`:111`), `normalize.categories` ausente (`:123`), categoria sem `types[]`/`fallback` (`:127`) | Sete regras do contrato de adaptador podem ser apagadas sem nenhum caso reclamar. O contrato vale o quanto a suíte o defende | Fora do escopo desta etapa (acrescentar 7 casos é entrega de teste, não correção de achado). **DT nova** `DT-CTX-CONTRATO-ADAPTADOR-SEM-CASO-01`, com a varredura como critério de aceite |
| F10-identidade-bypass | 10 | Média | **A guarda de identidade só enxerga o literal inteiro.** `check-tipo-fora-do-adaptador` casa `<IDENTITY>` no fonte mascarado. Medido plantando cada forma em `srv/lib/destinations.js`: literal direto → **acusa**; concatenação (`'AUDIT' + 'LOG'`), template (`` `AUDIT${''}LOG` ``), `String.fromCharCode(...)` e `['AUDIT','LOG'].join('')` → **4 de 5 passam** | A guarda impede o descuido, não a contorção. É o limite honesto de uma guarda textual, mas ele não estava escrito em lugar nenhum | Fora do escopo: fechar exige AST, o que muda a natureza da guarda. **DT nova** `DT-CTX-GUARDA-IDENTIDADE-SO-LITERAL-01`, prioridade Baixa, com as 4 formas medidas como critério |
| F10-sem-discriminador | 10 | Baixa | **Dois mecanismos sem caso que os defenda.** Medido neutralizando cada um e rodando as três suítes (`test-adapters`, `test-adapters-ensaio`, `test-guardas-do-repo`): (a) `limparCache` (`gen-adapters-index.js:100`, chamado em `:116`) — **sobrevive**, as três verdes; (b) a linha de boot `[adapters] composição: …` (`registry.js:73`) — **sobrevive**, as três verdes | `limparCache` existe porque o gerador varre a MESMA árvore duas vezes no `--packaged`; sem ele o segundo passe leria o descritor do cache. A linha de boot é o elo 2 da cadeia do DEV e nada a defende | Fora do escopo (é teste novo, não correção). **DT nova** `DT-CTX-ADAPTADORES-MECANISMO-SEM-CASO-01` com as duas neutralizações como critério de aceite |
| F10-ancoras-2 | 10 | Média | **Minhas próprias correções da revisão quebraram três âncoras de env — e a guarda pegou de novo.** Ao reescrever o comentário de `destinations.js` (que eu tinha fechado com um `*/` dentro de docblock) a leitura de `CONNECTOR_HTTP_TIMEOUT_MS` foi de `:96` para `:97` e a de `CONNECTOR_DESTINATION_TIMEOUT_MS` de `:99` para `:100`; em `push.js`, `PUSH_MAX_BODY_BYTES` foi de `:53` para `:55`. `test-guardas-do-repo` saiu **vermelho** por `TC-GRD-X1` | Mesma classe do F8-ancoras, agora causada pela correção e não pela realocação — a segunda onda cria defeito que não existia antes | Três âncoras reapontadas em `docs/runtime/ENVIRONMENT_PARAMS.md`; `check-env-params` → `61 knob(s), 61 env(s) lida(s)`, exit 0; `test-guardas-do-repo` → `OK — nenhum caso falhou`. Confirma a norma: correção de revisão re-roda a validação da etapa de origem |
| F11-shas | 11 | Info | **Seis dos sete consumidores com sha intacto; dois arquivos mudaram só de comentário, como previsto.** Inalterados: `redactor` `45a0c4097991954f`, `analysis-planner` `46c7ed2efccff71d`, `content-packs` `dad0147a3f4a1211`, `system-types` `4b074731484f05e3`, `ingest` `ad36a8a9e0f25f96`, `watchdog` `7a13f4adcfd56816`. Mudaram por texto: `scan.js` `3226afb91f122756` → **`57ddcb38c605b41b`** (comentário da 4.4) e `rule-attributes.js` `de9c2bcdfd6b0d7a` → **`1c5522e734e72a6d`** (três blocos de docblock reescritos na ETAPA 10: `registry` → `composição`, `porta` → `origem`, e a ordem descrita como a data de entrada de cada origem). `git diff` confere: nenhuma linha de código nos dois | — | — |
| F11-consolidada | 11 | Info | Validação consolidada, tudo verde numa passada: `npm test` → `78 suíte(s): 77 pass, 0 fail, 1 skip` (89,5 s; baseline 76/75); `npm run build` → exit 0 com `[adapters] índice OK — 3 adaptador(es)` antes do `cds build` e `[adapters] pacote OK — gen/srv ≡ índice (3 adaptador(es))` depois, `resources.tgz: 8406 bytes`; `npm run lint` → exit 0 (`83 arquivo(s) varrido(s) · 1 isenção`); `npm run lint:docs` → exit 0 (`129 documento(s) + 113 em work/done/`); `check-exports-sem-consumidor --diff HEAD` → sem acusação (`568 export(s), 32 arquivo(s) tocado(s)`); `check-autoprova` → `19 script(s)`, OK. Custo de `require(rule-attributes)`: **227/232/243 ms** (PLAN R4 pede < 400) | — | — |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-CTX-REGRA-V1-CAMPO-FORA-DO-VOCABULARIO-01 | 7 | O modo v1 (`field`/`operator`/`value`) do compilador não confere o campo contra o vocabulário; só o modo árvore confere. Regra com campo inexistente instala, publica e nunca casa. Gatilho: primeiro pack ou regra de cliente com campo fora do vocabulário, ou a E5 | Média | A E4a não toca o compilador, e fechar isto é decidir se a recusa quebra regra de cliente já publicada — decisão de produto |
| DT-CTX-MASCARA-GUARDA-CEGA-APOS-DIVISAO-01 | 10 | `scripts/lib/guarda.js:114` trata como abertura de regex todo `/` que não venha depois de letra minúscula: 4 das 6 formas de divisão cegam o resto da linha, 25 linhas de código vivo em 206 arquivos. Gatilho: próxima guarda nova, ou o primeiro falso "limpo" observado | Alta | Defeito pré-existente cujo consumidor são as **sete** guardas do repositório; mexer no mascarador re-valida todas e é entrega própria |
| DT-CTX-CONTRATO-ADAPTADOR-SEM-CASO-01 | 10 | 7 das 12 recusas de uma linha do compositor podem ser apagadas com a suíte verde (`identity` fora do padrão e ≠ diretório, `regime` inválido, `normalize.map`/`fields`/`categories` ausentes, categoria sem `types[]`/`fallback`). Gatilho: o irmão METADADOS, que acrescenta regras ao MESMO contrato | Média | Acrescentar 7 casos é entrega de teste, não correção de achado; e o irmão vai mexer no mesmo arquivo |
| DT-CTX-ADAPTADORES-MECANISMO-SEM-CASO-01 | 10 | `limparCache` (`gen-adapters-index.js:100`) e a linha de boot `[adapters] composição:` (`registry.js:73`) sobrevivem à neutralização com as três suítes verdes. Gatilho: o irmão METADADOS, que toca os dois arquivos | Baixa | Teste novo, não correção; a linha de boot foi observada no DEV (elo 2) e o cache é exercitado de fato pelo `--packaged` |
| DT-CTX-GUARDA-IDENTIDADE-SO-LITERAL-01 | 10 | `check-tipo-fora-do-adaptador` casa só o literal inteiro: concatenação, template, `fromCharCode` e `join` passam (4 de 5 formas medidas). Gatilho: primeira tentativa observada de contornar, ou a adoção de análise por AST no repositório | Baixa | Fechar exige AST, o que muda a natureza da guarda — e a guarda cumpre o que promete, impedir o descuido |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> Manter somente em entrega CRÍTICA (persistência transacional, workers, máquina de estados, isolamento de tenant, contrato entre serviços). NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO — a composição no boot é pré-condição da ingestão (SCAN/INGEST) de todo tenant e do onboarding.

### Resumo de mudanças (3-5 bullets, factual)

- Leitores, mappers, vocabulários, probes e o contrato push das três origens passam a viver em `srv/connectors/adapters/<ID>/`, com um descritor por origem.
- `srv/connectors/registry.js` lê `adapters/index.json` (gerado), compõe e expõe os registros; `readers.js`, `normalize.js`, `check.js`, `push.js` e `index.js` viram fachadas.
- `npm run build` recusa índice defasado antes do `cds build` e pacote incompleto depois dele; `lint:guardas` ganha o `--check` e a guarda de identidade literal.
- Golden gravado do código anterior e suíte de conformidade com adaptador sintético numa cópia de `srv/`.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Arquivo empacotado | `gen/srv/srv/connectors/adapters/index.json` | 3 entradas, ordem `AUDITLOG, S4_EVENTS, CF_EVENTS` | `cf ssh mav-ctx-srv -c "cat app/srv/connectors/adapters/index.json"` |
| Linha de boot | `[adapters] composição:` (`srv/connectors/registry.js`) | uma por processo, com as três identidades e `contrato 1` | `cf logs mav-ctx-srv --recent \| grep "\[adapters\]"`; idem worker |
| Função | `checkSourceDestination` (`srv/connectors/check.js`) | `stage: 'CREDENTIAL'` para destination AUDITLOG válida | `POST …/main/checkSourceDestination {"destinationName":"<nome>"}` |
| Coluna | `mav_context_Events.normalized` | chaves ⊆ `FIELD_LISTS.<tipo da fonte>` | `SELECT normalized FROM mav_context_Events WHERE source_ID='<id>' ORDER BY occurredAt DESC LIMIT 1` |
| Function OData | `listSystemTypes` | `deepStrictEqual` ao JSON gravado antes do deploy | `GET …/main/listSystemTypes()` |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| — | nenhuma: `fs.readdirSync`/`fs.cpSync`/`spawnSync`/`crypto` são do Node | — | — |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| Boot com `ADAPTER_COMPOSITION_INVALID` e lista de violações | descritor inválido ou `index.json` apontando identidade errada — `registry.js`/`compose.js` |
| SCAN `FAILED` com `connector_not_available` para fonte que funcionava | `adapters/<ID>/` ausente do pacote — `--packaged` deveria ter acusado; `cds build` |
| Webhook 422 `connector_not_available` para `S4_EVENTS` | `PUSH_TYPES` sem a identidade — `S4_EVENTS/adapter.js` `regime`/`push` |
| `checkSourceDestination` → `stage: 'CONNECTOR'` para AUDITLOG | `PROBES` sem a identidade — `AUDITLOG/adapter.js` `probe` |
| `listRuleAttributes` com contagem ≠ 40 ou ordem diferente | ordem da composição (`since`) ou `fields` de um adaptador — `gen-adapters-index.js`/`adapters/*/normalize.js` |
| `normalized` com chave nova ou a menos | `lacoDeCampos`/`fields` — comparar com o golden |

### Comandos de smoke profundo

```bash
# 1) o pacote que subiu é o que o índice descreve
cf ssh mav-ctx-srv -c "cd app && node scripts/gen-adapters-index.js --check"
# 2) a composição no processo deployado
cf ssh mav-ctx-srv -c "cd app && node -e \"console.log(require('./srv/connectors/registry').identities.join(','))\""
# 3) golden contra o código deployado (fixtures viajam no pacote? não — rodar localmente contra gen/srv)
node -e "const g=require('./test/_harness/adapters-golden');console.log(JSON.stringify(g.compararComGolden('AUDITLOG', require('./gen/srv/srv/connectors/normalize').MAPPERS.AUDITLOG).divergencias.length))"
```

### Cobertura runtime conhecida

- **Suíte default:** `test-adapters.js` (composição, golden, índice, fachadas, boot), `test-adapters-ensaio.js` (sintético, guarda), `test-source-check.js` (probes pela fachada), `test-cf-events.js` (leitor CF por `_setHttp`), `test-push-port.js` (porta push), `test-scan-pipeline.js` (TC-OCP-1 com `FAKE`, TC-CTX-23a).
- **Opt-in / E2E:** nenhum cobre o `cf deploy` em si — é a ETAPA 9.
- **Smoke manual obrigatório:** os seis elos da ETAPA 9 contra o DEV.
