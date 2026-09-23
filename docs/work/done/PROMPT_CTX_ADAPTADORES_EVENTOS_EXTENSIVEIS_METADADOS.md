# PROMPT — E4b: metadados dos adaptadores de eventos — `type`/`presence`/`producers` no catálogo servido, onboarding derivado do descritor (catálogo v3) e a doc de arquitetura (ADAPTADORES_EVENTOS_EXTENSIVEIS · METADADOS)

**Ref:** [PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md](PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md) — §0 (P5, P9), §1.3, §3.2 (V3, V5 e V6 completas; `type`, `presence`, `when`), §3.3, §3.4, §3.5 (evidências 3 e 7), §4.8, §4.9, §4.11, §5.1 (TC-ADP-3/5/7/10/11/14), §5.2 (elos 3, 6 e 7), §6 (R4, R7, R10–R12), §7 (itens "2º PROMPT"), §8 (etapas 9–12); irmão executado: [done/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO.md](PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO.md) (os nomes, diretórios e provas que esta entrega completa); implementações de referência: `srv/connectors/adapters/compose.js:76-132` (violações de um descritor, acumuladas), `srv/lib/system-types.js:84-102` (o `listTypes` que passa a derivar), `srv/lib/content-packs.js` (`_setPacksDir` — o padrão de costura de teste), `test/lib/test-adapters.js:81-126` (descritores sintéticos); docs: [docs/api/01_Motor_de_Regras.md](../../api/01_Motor_de_Regras.md) `:169`, [docs/api/02_Ingestao_e_Fontes.md](../../api/02_Ingestao_e_Fontes.md) §5, [docs/api/05_Autorizacao_e_Onboarding.md](../../api/05_Autorizacao_e_Onboarding.md) §2, [ADR-0039](../../architecture/adr/ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md).
**Pré-requisito:** E4a executada — `srv/connectors/registry.js`, `srv/connectors/adapters/{compose,kit}.js`, os três diretórios de adaptador, `scripts/gen-adapters-index.js`, `test/lib/test-adapters.js`, `test/lib/test-adapters-ensaio.js`, `test/_harness/adapters-{golden,ensaio-filho}.js` e `test/fixtures/adapters/**` presentes na árvore (a ETAPA 0.1 confere presença **e** integração: em 2026-09-22 os arquivos da E4a estavam no working tree e **não commitados** — `git status --short` = 45 linhas; o commit é do operador). PLAN E4 `Planejado`; master `Planejado`. Nenhuma dependência de E2/E3.
**Resultado:** (1) `GET /main/listRuleAttributes()` devolve as **mesmas 40 entradas, na mesma ordem**, cada uma com `type` ∈ `{text, identifier, boolean, json, timestamp, number}` e `producers[{connectorType, presence, categories}]`; `eventType`, `category` e `actorId` com **3** produtores, as demais com **1**; a projeção às seis chaves antigas continua com `sha256` `d59aa09b5a257f81…` (`en`). (2) `GET /main/listSystemTypes()` devolve **byte a byte** o JSON de hoje (`b404757d9b241893…` em `en`), com `availability`, textos e receita das 5 entradas implementadas vindos do **descritor** — `srv/catalog/system-types.v1.json` v3.0.0 não escreve mais `"availability": "available"` (`grep -n` → sem saída) e reduz cada origem implementada a `{ "connectorType" }`. (3) A composição recusa descritor sem `type`/`presence`, com `when` que aponta categoria que o adaptador não declara, chave compartilhada com `type` divergente, ou `onboarding` incompleto — e todas as recusas de um descritor têm caso: a varredura de neutralização de `compose.js` sai com **0 sobreviventes** (hoje 7 de 12). (4) O ensaio sintético prova, com a origem nova só em arquivos novos, `synthField` publicado com `type` e `producers = [{SYNTHETIC_BENCH, always, []}]` e a origem **ofertada** sob `OTHER` com os textos do descritor quando o catálogo da cópia a cita. (5) No DEV: boot dos dois processos compondo, `listSystemTypes` idêntico ao gravado antes do deploy, `listRuleAttributes` com `type` em 40/40 pelo caminho do app. (6) `docs/architecture/adaptadores-de-eventos.md` existe e o par PLAN+PROMPT vai para `docs/work/done/`; `DT-CTX-CONTRATO-ADAPTADOR-SEM-CASO-01` e `DT-CTX-ADAPTADORES-MECANISMO-SEM-CASO-01` fechadas com prova; `DT-CTX-VOCABULARIO-POR-CONECTOR-01` reduzida ao resíduo de enriquecimento (E5).

**Categoria:** CRÍTICO — o contrato do descritor fica mais estrito (V3, V5 e V6), e a composição roda no boot de `mav-ctx-srv` e de `mav-ctx-worker`: um descritor que a versão anterior aceitava e esta recusa para a ingestão de todos os assinantes de uma vez; e `listRuleAttributes`/`listSystemTypes` são contrato entre serviços (dois apps do shell os leem). A seção `ATALHO DE VALIDAÇÃO PROFUNDA` fica.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; as referências estruturais são `srv/connectors/adapters/compose.js:76-132` (uma regra = um `v.push` com identidade e propriedade nomeadas; nunca lançar dentro de `violacoesDoDescritor`), `srv/lib/system-types.js:141-156` (verificação estrutural que devolve TODAS as violações), `srv/lib/content-packs.js` `_setPacksDir` (costura de teste `_set…(x|null)`), `test/lib/test-adapters.js:81-126` (descritor sintético mínimo que a composição aceita — ele passa a carregar o contrato completo), `test/lib/test-system-types.js:54-60` (o caso que prova que o verificador não devolve `[]` por construção).
2. **Zero breaking changes** — `listRuleAttributes` é **aditivo**: as seis chaves de hoje continuam nas mesmas posições e com os mesmos valores (TC-ADP-3 projeta e compara com o golden); `listSystemTypes` devolve o **mesmo JSON** (TC-ADP-3 compara `listTypes('en'|'pt')` inteiros com o golden); `SystemTypeSource`, `SystemTypeEntry`, `knownConnectorTypes()`, `isAvailable()` e a assinatura de `assertCatalogConsistent(implemented)` não mudam; `apps/ctx-onboarding` continua lendo `s.availability === "available"` (`Wizard.controller.js:1123` no shell) e `apps/ctx-rules` continua lendo o catálogo como coleção (`model/backend.js:255-268`; `grep -rn "producers" ../mav-context-engine-shell/apps --include=*.js` fora de `dist/` → sem saída — ninguém no shell lê as chaves novas). Nenhum kill-switch: o que muda é servido junto ao que já era servido.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em **2026-09-22**; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, tabela de banco, módulo `require()`ado, env var ou recurso externo citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — Duas, já provadas no repositório: (a) function unbound devolvendo `many <tipo estruturado>` com coleção aninhada de tipo estruturado — `listSystemTypes() returns many SystemTypeEntry` com `sources : many SystemTypeSource` (`srv/service.cds:510`, `:936`), observada no DEV em 2026-09-22 (finding F0-dev do irmão); `producers : many RuleAttributeProducer` é a mesma forma. (b) `type` como nome de elemento dentro de `type` CDS — `SystemTypeEntry.type : String(30)` (`srv/service.cds:933`) compila e é servido. Nenhuma API de CAP/OData fora do padrão já provado é prescrita.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega. Os retornos que decidem `if`/`return` são de código do produto (`translationViolations` de `srv/lib/i18n-content.js`, `compose`, `catalog()`), do Node (`fs`, `path`, `crypto`, `child_process.spawnSync`) e do golden gravado.
8. **Golden é régua, nunca é regravado** — `test/fixtures/adapters/golden/*.json` e `test/fixtures/adapters/corpus/*.json` não mudam nesta entrega (metadado não altera a saída dos mappers: `lacoDeCampos` lê só `key` e `pick`). O `catalogo.json` do golden guarda `listAttributes` com as seis chaves antigas; quem compara **projeta** o catálogo vivo a essas seis chaves (`test/_harness/adapters-golden.js`), e `listTypes` é comparado inteiro. Regravar o golden aqui seria comparar a entrega consigo mesma.
9. **Presença é propriedade do MAPPER, não da porta nem do corpus** — `presence: 'always'` só quando o `pick` não tem ramo que devolva `undefined` (constante, derivação com fallback, coerção com default: `eventType`, `category`, `isSystemUser`); todo `pick` com `? … : undefined`, `raw?.x` ou `||` é `conditional`, mesmo que o corpus o mostre em 100% dos registros (CF: `spaceGuid` 7/7 no corpus, e o Cloud Foundry emite evento de org sem `space`) e mesmo que a porta recuse o registro sem ele (S4: `ceType` é `conditional` embora `push.js:121` recuse CloudEvent sem `type` — o mapper aceita o registro sem ele). A tabela da ETAPA 1 **é** a decisão; TC-ADP-11 é o que impede o erro grosseiro (`always` com ausência no corpus), não o que define o valor.
10. **`when.category` é estrutural** — declarado só nos campos que o mapper deriva **dentro do ramo** de uma categoria (`AUDITLOG/normalize.js:505-509`: `deriveConfiguration` para `audit.configuration`, `deriveSecurityEvent` para `audit.security-events`); campo lido do registro cru em qualquer categoria (`tenant`, `success`, `actorId`…) **não** leva `when`, ainda que o corpus o mostre concentrado numa categoria. Medido em 2026-09-22 (corpus AUDITLOG, 68 saídas): os 17 campos derivados estão ausentes em 100% dos registros das outras categorias; nenhum deles está presente em 100% da sua (`objectType` 53/54, `crudType` 31/54, `eventName` 7/11) — por isso o critério do PLAN §3.2 é "ausente nas demais e presente em ≥ 1 registro de cada categoria declarada".
11. **Identidade só no descritor** — `srv/lib/system-types.js`, `srv/lib/rule-attributes.js`, `srv/connectors/adapters/compose.js` e o `service.cds` não nomeiam `AUDITLOG`, `CF_EVENTS` nem `S4_EVENTS` (nem em comentário de código que `check-tipo-fora-do-adaptador` leia: a guarda mascara comentários, mas a Diretiva 9 do irmão continua valendo). A receita de destination com `'MAV.connectorType': '<identidade>'` vive **dentro** do diretório do adaptador. Testes e fixtures podem nomear identidades.
12. **Token só em código** — nos arquivos de produção desta entrega, os comentários não repetem os tokens que as validações contam: `producersOf`, `ONBOARDING`, `RuleAttributeProducer`, `presence:`, `when:`, `_setOnboarding`, `_setCatalog`, `duas sedes`, `promessa sem conector`, `TIPOS`, `PRESENCAS`. Descreva o mecanismo com outras palavras.
13. **Índice regravado só pelo gerador** — `kit.js`, `compose.js` e os arquivos dos três adaptadores mudam nesta entrega; toda etapa que os toca termina com `npm run gen:adapters` e a validação confere `node scripts/gen-adapters-index.js --check` → exit 0. `srv/connectors/adapters/index.json` nunca é editado à mão.
14. **Prova por mutação sem auto-aprovação** — cada `M-ADP-n` é aplicada por script no diretório de rascunho que grava o arquivo mutado; o caso nomeado é executado e TEM de sair vermelho nomeando o caso; a reversão é conferida por `sha256` do arquivo **antes** da mutação × **depois** da reversão, iguais. Exit capturado antes de qualquer pipe. A varredura de neutralização de `compose.js` (ETAPA 5.6) segue o mesmo protocolo, uma recusa por vez.
15. **Uma sede por texto de onboarding** — para origem implementada, `name`, `captures`, `guide`, `destinationRecipe` (e o `setup` do regime push) vivem **só** no descritor; o JSON do catálogo guarda texto **só** nas entradas `planned`. Texto residual numa entrada implementada é violação estrutural (V-C1), e a prova de que a mudança de sede não mudou o que se serve é `listTypes` byte a byte igual ao golden — a receita é copiada **verbatim, na mesma ordem de chaves**, porque `JSON.stringify(localizeRecipe(...))` é comparado como texto.
16. **Consumidores e fachadas** — `srv/lib/rule-attributes.js` continua importando **só** da fachada `srv/connectors/normalize.js` (que passa a projetar `producersOf`). `srv/lib/system-types.js` importa `ONBOARDING` **direto** de `srv/connectors/registry.js` (PLAN §4.8), e não de `srv/connectors/index.js`: essa fachada requer `../lib/pack-sync` → `content-packs` → `system-types`, e o ciclo entregaria um módulo pela metade. O docblock de `registry.js:6-10` passa a nomear a única exceção.
17. **Segredos** — a senha do usuário temporário do DEV entra só por env var `PROBE_PASS`; `clientid`/`clientsecret` do XSUAA ficam em memória; token cacheado no diretório de rascunho é apagado ao fim da ETAPA 7 e a ausência é conferida.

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

A E4a deixou cada origem num diretório próprio com um descritor de contrato `1`, mas o contrato está **incompleto de propósito**: os 46 campos (`AUDITLOG` 26, `S4_EVENTS` 7, `CF_EVENTS` 13) têm as 7 chaves de sempre (`key`, `label`, `description`, `example`, `pick`, `personalData?`, `values?`) e nenhum tipo nem presença; `compose.js` valida V1–V5 e V7 sem `type`/`presence` e não conhece `onboarding` (V6); o catálogo de tipos (`srv/catalog/system-types.v1.json` v2.3.0) ainda escreve `"availability": "available"` à mão e carrega os textos e a receita das 5 entradas implementadas — as três de `CF_EVENTS` **byte-idênticas** (medido). `listRuleAttributes` serve `{key, label, description, example, values, personalData}` e a E3 (`RF-RUL-05`) precisa de presença por adaptador e tipo para o picker. Esta entrega fecha o contrato `1`: `type`/`presence`/`when` nos 46 campos, `onboarding` nos três descritores (textos movidos do JSON, verbatim), V3/V5/V6 completas, `producersOf` e `ONBOARDING` na composição, `listAttributes` com `type` e `producers`, `listTypes` derivando `availability` e textos do descritor, catálogo v3.0.0, `RuleAttributeProducer` no CDS, OpenAPI regenerado, docs de API 01/02/05 e coleção, a doc de arquitetura dos adaptadores, e as duas dívidas de cobertura abertas pela revisão da E4a fechadas com prova. **Nenhum mapper muda de saída** (golden intacto) e **nenhum JSON servido muda**, salvo o acréscimo de `type`/`producers` em `listRuleAttributes`. Sem app UI5. Sem schema change (tipo de retorno de function, aditivo).

Corrigido no PLAN durante a derivação (2026-09-22): o critério de `when.category` — medido no corpus, nenhum campo derivado está presente em 100% dos registros da sua categoria; o que é estrutural é a **ausência** nas demais (Diretiva 10).

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em **2026-09-22**. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Portões de processo e integração na main

- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md` → contém `Planejado`. Se contém `Planejamento`: **ABORTAR**.
- [ ] `ls docs/work/done/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO.md` → existe; `ls docs/work/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO.md` → **não** existe (o irmão está arquivado; se estivesse em `docs/work/`, esta entrega seria ETAPA anexada a ele — PROMPT_GUIDE §2.3).
- [ ] Integração do pré-requisito (a E4a):

  ```bash
  ls srv/connectors/registry.js srv/connectors/adapters/compose.js srv/connectors/adapters/kit.js srv/connectors/adapters/index.json scripts/gen-adapters-index.js test/lib/test-adapters.js test/lib/test-adapters-ensaio.js   # 7 existem
  git log --oneline -1 -- srv/connectors/registry.js srv/connectors/adapters/compose.js        # commit da E4a
  git status --short srv/connectors/registry.js srv/connectors/adapters/ scripts/gen-adapters-index.js   # vazio = integrado
  ```

  Em 2026-09-22 o segundo comando não devolvia nada e o terceiro listava os arquivos como `??` (não rastreados). Se continuar assim: **prosseguir com warning** e registrar `DT-GIT-PREREQ-E4A-COMPOSICAO` (Alta) na tabela de findings — "a E4a não está integrada na main; `check-exports-sem-consumidor --diff HEAD` mede as duas entregas juntas e o `git diff` desta entrega não é separável da anterior; fecha quando `git log -1 -- srv/connectors/registry.js` mostrar um commit". Ela entra nos registries (ETAPA 10) só se ainda estiver aberta lá; o commit é do operador. Se os arquivos **não existem**: **ABORTAR** — a premissa caiu.
- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md` → contém `Planejado`; `grep -n "^### 4.4" docs/work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md` → `:235`.

### 0.2 Ancoragem no código que muda

- [ ] `grep -n "METADADOS_COMPARTILHADOS\|^const RE_IDENTITY\|^function violacoesDoDescritor\|^function compose\|return Object.freeze(out)" srv/connectors/adapters/compose.js` → `:43` (`['label', 'description', 'example', 'personalData', 'values']`), `:32`, `:76`, `:142`, `:179` (o laço de V5), `:208`; `grep -n "producersOf\|ONBOARDING\|onboarding\|PRESENCAS" srv/connectors/adapters/compose.js` → sem saída (tudo novo).
- [ ] `grep -n "^const CAMPO_EVENT_TYPE\|^const CAMPO_CATEGORY\|^const CAMPO_ACTOR_ID\|^function lacoDeCampos" srv/connectors/adapters/kit.js` → `:94`, `:104`, `:114`, `:75`; `grep -n "presence:" srv/connectors/adapters/kit.js` → sem saída.
- [ ] `grep -rn "onboarding" srv/connectors/adapters/AUDITLOG/adapter.js srv/connectors/adapters/CF_EVENTS/adapter.js srv/connectors/adapters/S4_EVENTS/adapter.js` → sem saída; `grep -rn "presence: '" srv/connectors/adapters/` → sem saída.
- [ ] `node -e "const n=require('./srv/connectors/normalize');console.log(Object.entries(n.FIELD_LISTS).map(([k,v])=>k+'='+v.length).join(' '));console.log([...new Set(Object.values(n.FIELD_LISTS).flat().flatMap(Object.keys))].join(','))"` → `AUDITLOG=26 S4_EVENTS=7 CF_EVENTS=13` e `key,label,description,example,pick,personalData,values` (as 7 chaves de hoje, nenhuma outra).
- [ ] `grep -n "^const NORMALIZED_FIELDS\|^function mapAuditlog\|if (category === 'audit.configuration') derived\|else if (category === 'audit.security-events') derived" srv/connectors/adapters/AUDITLOG/normalize.js` → `:247`, `:501`, `:506`, `:507`; `grep -n "^const S4_FIELDS\|^module.exports" srv/connectors/adapters/S4_EVENTS/normalize.js` e `grep -n "^const CF_FIELDS\|^module.exports" srv/connectors/adapters/CF_EVENTS/normalize.js` → presentes.
- [ ] `grep -n "^const { FIELD_LISTS, CANONICAL_TABLE, SYNTHETIC_EVENT_TYPES }\|^function catalogFields\|^function listAttributes\|personalData: f.personalData === true" srv/lib/rule-attributes.js` → `:29`, `:51`, `:94`, `:105`; `grep -n "de propósito: carregável" srv/lib/rule-attributes.js` → `:26` (comentário que mente desde a E4a: o módulo carrega cds pela fachada).
- [ ] `grep -n "^function listTypes\|^function availableConnectorTypes\|^function knownConnectorTypes\|^function isAvailable\|^function assertCatalogConsistent\|^function assertCatalogTranslated\|^function _resetCache\|availability: s.availability" srv/lib/system-types.js` → `:84`, `:105`, `:116`, `:125`, `:141`, `:184`, `:46`, `:92`; `grep -n "require('../connectors/registry')\|_setOnboarding\|_setCatalog" srv/lib/system-types.js` → sem saída (nem o import, nem as costuras de teste existem).
- [ ] `grep -n '"catalogVersion"' srv/catalog/system-types.v1.json` → `:2` com `2.3.0`; `grep -c '"availability": "available"' srv/catalog/system-types.v1.json` = **5** hoje (a ETAPA 4 zera); `grep -c '"availability": "planned"' srv/catalog/system-types.v1.json` → `5`; `grep -n '"_setup"' srv/catalog/system-types.v1.json` → `:352` (só na entrada `S4_EVENTS`); `grep -rn "_setup" srv/ scripts/ test/ --include=*.js` → 0 (o campo não tem leitor — no shell, `_setupShellModel` é outra coisa).
- [ ] `node -e "const c=require('./srv/catalog/system-types.v1.json');const cf=[];for(const t of c.types)for(const s of t.sources||[])if(s.connectorType==='CF_EVENTS')cf.push(JSON.stringify({n:s.name,c:s.captures,g:s.guide,r:s.destinationRecipe}));console.log(cf.length, cf.every(x=>x===cf[0]))"` → `3 true` (as três entradas de CF são byte-idênticas — é o que permite UMA sede).
- [ ] `grep -n "type RuleAttribute {\|type SystemTypeEntry {\|type SystemTypeSource {\|function listRuleAttributes\|function listSystemTypes" srv/service.cds` → `:944`, `:932`, `:963`, `:540`, `:510`; `grep -n "producers" srv/service.cds` → sem saída.
- [ ] `grep -n "this.on('listRuleAttributes'\|this.on('listSystemTypes'" srv/service.js` → `:3270`, `:3246` (os dois handlers só delegam — não mudam).
- [ ] `grep -n "Nenhum\|consumidor fora de\|LOG.info" srv/connectors/registry.js` → `:8`, `:9` (docblock a atualizar), `:73`; `grep -n "^module.exports" -A 7 srv/connectors/normalize.js` → exporta `normalize, MAPPERS, CANONICAL_TABLE, FIELD_LISTS, SYNTHETIC_EVENT_TYPES, stableStringify` (sem `producersOf`).
- [ ] `grep -n "^function plantarAdaptador\|^function selfTest\|^const PISO_ADAPTADORES" scripts/gen-adapters-index.js` → `:271`, `:295`, `:54`.
- [ ] `grep -rn "require('../lib/pack-sync')" srv/connectors/index.js` → `:21` e `grep -n "require('./system-types')" srv/lib/content-packs.js` → `:24` (o ciclo da Diretiva 16 existe; por isso `ONBOARDING` não sai pela fachada `index.js`).

### 0.3 Ancoragem nas suítes, fixtures, guardas, docs e registries

- [ ] `grep -n "^function descritor\|^function plantar\|TC-ADP-3:\|TC-ADP-5:\|TC-ADP-9:\|TC-ADP-13:" test/lib/test-adapters.js` → `:81`, `:110`, `:175`, `:204`, `:310`, `:349`; `grep -n "TC-ADP-10\|TC-ADP-11\|TC-ADP-15\|TC-ADP-16\|TC-ADP-17" test/lib/test-adapters.js` → sem saída.
- [ ] `grep -n "assert.strictEqual(ev.e3.total, 42\|assert.strictEqual(ev.e7.conhecido, false\|if (rel === 'connectors/adapters/index.json') continue\|pack-sintetico.json" test/lib/test-adapters-ensaio.js` → `:130`, `:139`, `:157`, `:87` e `:88` e `:171`.
- [ ] `grep -n "const e3 = {\|const e7 = {\|temSynthField\|conhecido:" test/_harness/adapters-ensaio-filho.js` → `:56`, `:88`, `:57`, `:89`.
- [ ] `grep -n "^function catalogoVivo\|^module.exports" test/_harness/adapters-golden.js` → `:118`, `:144`; `node -e "const g=require('./test/fixtures/adapters/golden/catalogo.json');console.log(Object.keys(g.listAttributes.en[0]).join(','),g.listAttributes.en.length)"` → `key,label,description,example,values,personalData 40`.
- [ ] `ls test/fixtures/adapters/SYNTHETIC_BENCH/adapter.js test/fixtures/adapters/SYNTHETIC_BENCH/normalize.js test/fixtures/adapters/SYNTHETIC_BENCH/pack-sintetico.json` → existem; `grep -n "onboarding\|presence:" test/fixtures/adapters/SYNTHETIC_BENCH/adapter.js test/fixtures/adapters/SYNTHETIC_BENCH/normalize.js` → sem saída.
- [ ] `grep -n "available.\*não há conector implementado\|toda fonte .available. tem guia\|OTHER não deve prometer\|catálogo sem catalogVersion" test/lib/test-system-types.js` → `:59`, `:90`, `:147`, `:155`.
- [ ] `grep -n "for (const campo of \['label', 'description', 'example'\])" test/lib/test-rule-vocabulario.js` → `:232` (a lista de metadado compartilhado que ganha `type`).
- [ ] `grep -n "^| .listRuleAttributes. \*(function)\*\|^Nos dois modos .field. é" docs/api/01_Motor_de_Regras.md` → `:169`, `:200`; `grep -n "^## 5. Campos do evento normalizado\|^| Campo | Origem | Sempre? |" docs/api/02_Ingestao_e_Fontes.md` → `:62`, `:66`; `grep -n "^## 2. .listSystemTypes.\|^\*\*.availability. é contrato" docs/api/05_Autorizacao_e_Onboarding.md` → `:50`, `:73`; `grep -n "^GET {{host}}/main/listRuleAttributes()" docs/api/requests/01_motor_de_regras.http` → `:347` e `:434` (duas requisições; o comentário da segunda, `:433`, diz "30 entradas: 26 do AUDITLOG + 4 exclusivas da porta push" — defasado desde a F4d: são 40).
- [ ] `ls docs/architecture/adaptadores-de-eventos.md` → **não** existe; `ls docs/architecture/OVERVIEW.md docs/architecture/adr/ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md` → existem.
- [ ] `grep -n "^### .*DT-CTX-VOCABULARIO-POR-CONECTOR-01\|^### .*DT-CTX-CONTRATO-ADAPTADOR-SEM-CASO-01\|^### .*DT-CTX-ADAPTADORES-MECANISMO-SEM-CASO-01\|^## §27\|^## §32" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → `:748`, `:922`, `:937`, `:746`, `:888`; `grep -n "DT-CTX-VOCABULARIO-POR-CONECTOR-01\|DT-CTX-CONTRATO-ADAPTADOR-SEM-CASO-01\|DT-CTX-ADAPTADORES-MECANISMO-SEM-CASO-01\|^## 1. ✅" docs/debt/DIVIDAS_PENDENTES.md` → `:26`, `:90`, `:91`, `:19` (`68 DTs`); `grep -n "^## §" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md | tail -1` → `§59`.
- [ ] `grep -n "^\*\*Desdobramento:\*\*" docs/work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md | grep ADAPTADORES` → `:237`.
- [ ] Shell (checkout irmão): `grep -n "s.availability === AVAILABLE" ../mav-context-engine-shell/apps/ctx-onboarding/webapp/controller/Wizard.controller.js` → `:1114`, `:1123`; `grep -rn "producers" ../mav-context-engine-shell/apps --include=*.js` fora de `dist/` → sem saída; `grep -n "attributes: function\|listRuleAttributes" ../mav-context-engine-shell/apps/ctx-rules/webapp/model/backend.js` → `:260`, `:262`.

### 0.4 Medições de referência — a régua desta entrega

- [ ] `node test/_harness/adapters-golden.js --conferir` → `OK — 3 adaptador(es), 85 registro(s), 0 divergência(s)` (a linha de partida: catálogo vivo ≡ golden, inclusive `listTypes`).
- [ ] `node -e "const c=require('crypto');const s=(x)=>c.createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0,16);const ra=require('./srv/lib/rule-attributes');const st=require('./srv/lib/system-types');console.log(s(ra.listAttributes('en')),s(ra.listAttributes('pt')),s(st.listTypes('en')),s(st.listTypes('pt')))"` → `d59aa09b5a257f81 2cd80dd48beb958b b404757d9b241893 48b8e525a32528d3`.
- [ ] A tabela de metadados da ETAPA 1 foi **medida** contra o golden em 2026-09-22 (68/7/7 saídas). Re-medir com o script abaixo e conferir que as contagens batem — divergência = o golden mudou, **PARAR**:

  ```bash
  node -e "
  const fs=require('fs');const reg=require('./srv/connectors/registry');
  for(const id of reg.identities){const g=JSON.parse(fs.readFileSync('test/fixtures/adapters/golden/'+id+'.json','utf8')).filter(x=>x.saida).map(x=>JSON.parse(x.saida.normalized));
   const linhas=reg.FIELD_LISTS[id].map(f=>{const p=g.filter(s=>Object.prototype.hasOwnProperty.call(s,f.key));const cats=[...new Set(p.map(s=>s.category))].sort().join('|');return f.key+'='+p.length+'/'+g.length+(p.length&&p.length<g.length?' ['+cats+']':'');});
   console.log(id, linhas.join(' '));}"
  ```

  Esperado (trechos): `AUDITLOG eventType=68/68 category=68/68 actorId=65/68 [...] tenant=40/68 [...] objectType=53/68 [audit.configuration] crudType=31/68 [audit.configuration] eventName=7/68 [audit.security-events] ip=4/68 [audit.security-events] success=53/68 [...] isSystemUser=68/68 objectTypeNorm=53/68 [audit.configuration] … secData=9/68 [audit.security-events]`; `S4_EVENTS eventType=7/7 category=7/7 ceType=7/7 ceSource=7/7 ceSubject=1/7 [push.cloudevent] actorId=1/7 [push.cloudevent] objectKey=6/7 [push.cloudevent]`; `CF_EVENTS eventType=7/7 category=7/7 cfEventType=5/7 [cf.audit] actorId=7/7 … cfData=7/7`. O que importa: todo campo com `when` na tabela da ETAPA 1 aparece **só** na categoria que ele declara.
- [ ] `sha256sum srv/lib/ai/redactor.js srv/lib/ai/analysis-planner.js srv/lib/content-packs.js srv/connectors/ingest.js srv/connectors/watchdog.js srv/connectors/scan.js srv/connectors/check.js srv/connectors/push.js srv/connectors/readers.js | cut -c1-16` → `45a0c4097991954f`, `46c7ed2efccff71d`, `dad0147a3f4a1211`, `ad36a8a9e0f25f96`, `7a13f4adcfd56816`, `57ddcb38c605b41b`, e os três últimos anotados — estes nove arquivos **não são editados** por esta entrega; a ETAPA 9 confere que continuam iguais.
- [ ] `node -e "const t=Date.now();require('./srv/lib/system-types');console.log(Date.now()-t)"` → anotar (hoje sem cds: ~10 ms; depois desta entrega carrega o registry — teto 400 ms, PLAN R4).
- [ ] `node -v` → `v20` ou superior (medido `v24.14.1`).

### 0.5 Linhas de base e medições no DEV

- [ ] `npm test` → `78 suíte(s): 77 pass, 0 fail, 1 skip`; `npm run lint` → exit 0 (13 guardas); `npm run lint:docs` → exit 0; `npm run build` → exit 0 com as duas linhas `[adapters]`; `git status --short | wc -l` → anotar (45 em 2026-09-22 — a régua da ETAPA 9 é o delta desta entrega, não o absoluto).
- [ ] `cf apps` responde (login é do operador — se não responder, **PARAR**) e `PROBE_USER`/`PROBE_PASS` do usuário temporário estão no ambiente. Abrir a sessão pela receita de `/sessao-dev` (`.claude/skills/sessao-dev/SKILL.md`) e medir, antes de qualquer edição: (a) `GET …/main/listSystemTypes()` com `Accept-Language: en` → gravar `body.value` em `<rascunho>/listSystemTypes.antes.json` e conferir `assert.deepStrictEqual(body.value, require('./srv/lib/system-types').listTypes('en'))` → passa; (b) `GET …/main/listRuleAttributes()` com `Accept-Language: en` → gravar `body.value` em `<rascunho>/listRuleAttributes.antes.json`; conferir `body.value.length === 40` e `Object.keys(body.value[0])` = as seis chaves de hoje (`assert.deepStrictEqual(body.value, require('./srv/lib/rule-attributes').listAttributes('en'))` → passa); (c) o mesmo `listRuleAttributes` pelo caminho do app — a rota do approuter do shell que `apps/ctx-rules/webapp/model/backend.js` usa (receita da sessão) → mesmo corpo de (b); anotar a URL usada: é a do elo 7 da ETAPA 7.

Divergência em contagem de suíte: anotar a nova como linha de base (é o que a ETAPA 9 compara) — só a ausência de âncora, os arquivos da E4a inexistentes (0.1) ou o `cf apps` mudo (0.5) PARAM.

**Runtime:** medições de leitura (0.4, 0.5) e suítes de linha de base — nenhum caminho alterado é exercitado; os números viram a régua das etapas seguintes.

---

## ETAPA 1 — Metadados nos 46 campos e `onboarding` nos três descritores (Complexidade: Média)

**Arquivos:** `srv/connectors/adapters/kit.js`, `srv/connectors/adapters/AUDITLOG/{normalize,adapter}.js`, `srv/connectors/adapters/S4_EVENTS/{normalize,adapter}.js`, `srv/connectors/adapters/CF_EVENTS/{normalize,adapter}.js`, `srv/connectors/adapters/index.json` (gerado).

Só dados, nenhuma regra: os descritores ganham o que a ETAPA 2 vai exigir. Nesta ordem, a árvore nunca deixa de compor (o compositor de hoje ignora chaves que não conhece) e o golden prova que a saída dos mappers não se moveu.

### 1.1 `kit.js` — as três chaves compartilhadas ganham `type` e `presence`

```js
// ANTES (:94-102, :104-112, :114-123)
const CAMPO_EVENT_TYPE = { key: 'eventType', label: {…}, description: {…}, example: 'rolecollection.created' };
const CAMPO_CATEGORY   = { key: 'category',  label: {…}, description: {…}, example: 'audit.configuration' };
const CAMPO_ACTOR_ID   = { key: 'actorId',   label: {…}, description: {…}, example: 'sb-mav-ctx!b1234', personalData: true };
// DEPOIS — as duas chaves novas ENTRE `example` e o fim do objeto; nada mais muda
const CAMPO_EVENT_TYPE = { …, example: 'rolecollection.created', type: 'identifier', presence: 'always' };
const CAMPO_CATEGORY   = { …, example: 'audit.configuration',    type: 'identifier', presence: 'always' };
const CAMPO_ACTOR_ID   = { …, example: 'sb-mav-ctx!b1234', personalData: true, type: 'identifier', presence: 'conditional' };
```

No docblock de `:84-93` acrescentar uma frase: o tipo semântico é compartilhado (a composição recusa divergência), a presença é de cada adaptador — quem espalha `...CAMPO_ACTOR_ID` pode sobrescrever `presence`, nunca `type`.

### 1.2 Os 46 campos — a tabela É a decisão (Diretivas 9 e 10)

Em cada objeto de campo, acrescentar `type` e `presence` **depois de `example`** (e de `personalData`/`values` quando existem) e, onde a tabela manda, `when: { category: [...] }` logo depois de `presence`. `pick` continua por último. Os spreads `{ ...CAMPO_EVENT_TYPE, pick }`, `{ ...CAMPO_CATEGORY, pick }` e `{ ...CAMPO_ACTOR_ID, pick }` **não** recebem nada (herdam do kit).

**`AUDITLOG/normalize.js` (`:247-495`)** — 3 `always`, 6 condicionais sem `when`, 11 de `audit.configuration`, 6 de `audit.security-events`:

| `key` | `type` | `presence` | `when.category` |
|---|---|---|---|
| `eventType`, `category` | (kit) `identifier` | (kit) `always` | — |
| `actorId` | (kit) `identifier` | (kit) `conditional` | — |
| `tenant`, `orgId`, `spaceId`, `appOrServiceId` | `identifier` | `conditional` | — |
| `success` | `boolean` | `conditional` | — |
| `isSystemUser` | `boolean` | `always` | — |
| `objectType`, `crudType`, `objectTypeNorm`, `loggedBy`, `operationType`, `objectEntity`, `onBehalfOf`, `targetUserId`, `objectIdType`, `objectStatus` | `identifier` | `conditional` | `['audit.configuration']` |
| `attributes` | `json` | `conditional` | `['audit.configuration']` |
| `eventName`, `secLevel`, `secOrigin`, `ip` | `identifier` | `conditional` | `['audit.security-events']` |
| `principalRef` | `text` | `conditional` | `['audit.security-events']` |
| `secData` | `json` | `conditional` | `['audit.security-events']` |

**`S4_EVENTS/normalize.js` (`S4_FIELDS`)** — 2 `always`, 5 condicionais, nenhum `when` (uma categoria só):

| `key` | `type` | `presence` |
|---|---|---|
| `eventType`, `category` | (kit) `identifier` | (kit) `always` |
| `ceType`, `ceSource`, `ceSubject`, `objectKey` | `identifier` | `conditional` |
| `actorId` | (kit) `identifier` | (kit) `conditional` |

**`CF_EVENTS/normalize.js` (`CF_FIELDS`)** — 2 `always`, 11 condicionais, nenhum `when`:

| `key` | `type` | `presence` |
|---|---|---|
| `eventType`, `category` | (kit) `identifier` | (kit) `always` |
| `cfEventType`, `actorGuid`, `actorType`, `targetGuid`, `targetType`, `spaceGuid`, `orgGuid` | `identifier` | `conditional` |
| `actorId` | (kit) `identifier` | (kit) `conditional` |
| `actorName`, `targetName` | `text` | `conditional` |
| `cfData` | `json` | `conditional` |

Totais: `identifier` 38, `text` 3, `boolean` 2, `json` 3 (= 46); `always` 7 (3 + 2 + 2); `when` em 17, todos do AUDITLOG. `timestamp` e `number` ficam no vocabulário sem campo que os use hoje — TC-ADP-11 exercita as seis regras de tipo num mini-corpus próprio (5.2).

No cabeçalho de cada lista (`AUDITLOG/normalize.js` acima de `:247`; o docblock de `S4_FIELDS`; o de `CF_FIELDS`), uma frase: presença é do `pick` (sem ramo `undefined` = sempre), e `when` só onde a derivação é por categoria — sem repetir os tokens da Diretiva 12.

### 1.3 `onboarding` nos três descritores — o texto sai do JSON e entra no seu dono

Em `AUDITLOG/adapter.js`, `CF_EVENTS/adapter.js` e `S4_EVENTS/adapter.js`, acrescentar a chave `onboarding` **depois de `normalize`**, copiando de `srv/catalog/system-types.v1.json` **verbatim e na mesma ordem de chaves** (Diretiva 15):

- `AUDITLOG` ← entrada `BTP_SUBACCOUNT/AUDITLOG` (`:58-79`): `name`, `captures`, `guide`, `destinationRecipe` (`Type`, `Authentication`, `URL{pt,en}`, `MAV.connectorType`, `_hint{pt,en}`).
- `CF_EVENTS` ← a entrada `BTP_SUBACCOUNT/CF_EVENTS` (`:84-126`; as de `IAS` e `CPI` são idênticas, medido em 0.2): `name`, `captures`, `guide`, `destinationRecipe` (`Type`, `Authentication`, `URL`, `tokenServiceURL`, `clientId`, `clientSecret`, `User`, `Password`, `MAV.connectorType`, `MAV.cfOrgGuid`, `_hint`).
- `S4_EVENTS` ← entrada `S4HANA/S4_EVENTS` (`:342-355`): `name`, `captures`, `guide`, `destinationRecipe: null`, e o `_setup` do JSON vira **`setup: { pt, en }`** (mesmo texto). O campo continua sem leitor — hoje o `listTypes` já não o serve —, e fica com o dono porque V-C1 proíbe texto residual na entrada implementada; registrar como finding `F1-setup` (Info) que servi-lo é decisão da frente de onboarding, não desta.

Cada `adapter.js` ganha, no comentário do descritor, a linha "o que o assistente de onboarding mostra desta origem vive aqui; o catálogo de tipos só diz quem a oferece".

### 1.4 Regravar o índice

`npm run gen:adapters` (Diretiva 13).

### Validação da Etapa 1

**Estática:**

- [ ] `grep -c "presence: '" srv/connectors/adapters/AUDITLOG/normalize.js` → `23` (26 campos − 3 spreads do kit)
- [ ] `grep -c "presence: '" srv/connectors/adapters/S4_EVENTS/normalize.js` → `4` (7 − 3)
- [ ] `grep -c "presence: '" srv/connectors/adapters/CF_EVENTS/normalize.js` → `10` (13 − 3)
- [ ] `grep -c "presence: '" srv/connectors/adapters/kit.js` → `3`
- [ ] `grep -c "when: { category:" srv/connectors/adapters/AUDITLOG/normalize.js` → `17`; `grep -n "when:" srv/connectors/adapters/S4_EVENTS/normalize.js srv/connectors/adapters/CF_EVENTS/normalize.js` → sem saída
- [ ] `grep -c "presence: 'always'" srv/connectors/adapters/AUDITLOG/normalize.js` → `1` (`isSystemUser`)
- [ ] `grep -c "presence: 'always'" srv/connectors/adapters/kit.js` → `2`
- [ ] `grep -c "onboarding:" srv/connectors/adapters/AUDITLOG/adapter.js` → `1`; `grep -c "onboarding:" srv/connectors/adapters/CF_EVENTS/adapter.js` → `1`; `grep -c "onboarding:" srv/connectors/adapters/S4_EVENTS/adapter.js` → `1`; `grep -c "setup:" srv/connectors/adapters/S4_EVENTS/adapter.js` → `1`
- [ ] `node --check` nos sete arquivos editados → sem erro; `node scripts/gen-adapters-index.js --check` → exit 0

**Runtime:**

- [ ] Comando: `node test/_harness/adapters-golden.js --conferir` → `OK — 3 adaptador(es), 85 registro(s), 0 divergência(s)` (metadado não muda saída de mapper nem o catálogo servido — ainda)
- [ ] Comando: `node -e "const r=require('./srv/connectors/registry');const f=Object.values(r.FIELD_LISTS).flat();console.log(f.length,f.filter(x=>x.type&&x.presence).length,f.filter(x=>x.presence==='always').length,f.filter(x=>x.when).length);console.log(Object.keys(r.adapters.AUDITLOG.onboarding.destinationRecipe).join(','))"` → `46 46 7 17` e `Type,Authentication,URL,MAV.connectorType,_hint`
- [ ] Comando: `node test/lib/test-adapters.js` → `OK — 9 caso(s)`; `node test/lib/test-adapters-ensaio.js` → `OK — 2 caso(s)` (o contrato ainda não exige nada do sintético)

**Após concluir:** documentar findings.

---

## ETAPA 2 — O contrato `1` completo: V3, V5 e V6, `ONBOARDING` e `producersOf` (Complexidade: Alta)

**Arquivos:** `srv/connectors/adapters/compose.js`, `srv/connectors/registry.js` (docblock), `scripts/gen-adapters-index.js` (self-test), `test/lib/test-adapters.js` (`descritor`, `plantar`), `test/fixtures/adapters/SYNTHETIC_BENCH/{adapter,normalize}.js`, `srv/connectors/adapters/index.json` (gerado).

### 2.1 Vocabulários fechados e V3 completa (`compose.js`)

Depois de `RE_DATA` (`:33`):

```js
/** Tipo SEMÂNTICO do valor que o mapper emite — hoje todo valor viaja como string; o tipo diz como lê-lo. */
const TIPOS = Object.freeze(['text', 'identifier', 'boolean', 'json', 'timestamp', 'number']);
/** Em todo registro do adaptador, ou só em alguns — decidido pelo `pick`, não pelo corpus. */
const PRESENCAS = Object.freeze(['always', 'conditional']);
const VALORES_BOOLEANOS = Object.freeze(['true', 'false']);
```

No laço `for (const f of n.fields)` (`:113-120`), depois das duas linhas de `translationViolations`, acrescentar as regras de campo — cada uma um `v.push` com `${fat}` (a regra ENTRE campos — `when` apontando categoria alheia — usa `n.categories`, que pode estar ausente: proteger com `n.categories && …`):

```js
      if (!TIPOS.includes(f.type)) v.push(`${fat}: type ${JSON.stringify(f.type)} fora de {${TIPOS.join(', ')}}`);
      if (!PRESENCAS.includes(f.presence)) v.push(`${fat}: presence ${JSON.stringify(f.presence)} fora de {${PRESENCAS.join(', ')}}`);
      if (f.type === 'boolean' && JSON.stringify(f.values) !== JSON.stringify(VALORES_BOOLEANOS)) {
        v.push(`${fat}: type boolean exige values ['true', 'false'] — o avaliador compara texto`);
      }
      if (f.when !== undefined) {
        const cats = f.when && Array.isArray(f.when.category) ? f.when.category : null;
        if (!cats || cats.length === 0 || cats.some((c) => typeof c !== 'string')) {
          v.push(`${fat}: when.category ausente ou vazio — a condição por categoria lista as categorias`);
        } else {
          if (f.presence === 'always') v.push(`${fat}: presence always com when — chave emitida em todo registro não depende de categoria`);
          for (const c of cats) {
            if (!n.categories || !Object.prototype.hasOwnProperty.call(n.categories, c)) {
              v.push(`${fat}: when.category '${c}' não é categoria deste adaptador`);
            }
          }
        }
      }
```

### 2.2 V5 com `type`

```js
// ANTES (:43)
const METADADOS_COMPARTILHADOS = Object.freeze(['label', 'description', 'example', 'personalData', 'values']);
// DEPOIS — `presence` e `when` NÃO entram: são de cada adaptador
const METADADOS_COMPARTILHADOS = Object.freeze(['label', 'description', 'example', 'type', 'personalData', 'values']);
```

Atualizar o docblock de `:35-42` na mesma linha de raciocínio (uma chave, um tipo).

### 2.3 V6 — `onboarding`

Depois do bloco de categorias em `violacoesDoDescritor` (`:122-130`), uma função auxiliar `violacoesDoOnboarding(o, at, regime, identity)` chamada de lá, com as regras do PLAN §3.2:

```js
function violacoesDoOnboarding(o, at, regime, identity) {
  const v = [];
  if (!o || typeof o !== 'object') return [`${at}: onboarding ausente — o assistente mostra o que o descritor declara`];
  v.push(...translationViolations(o.name, `${at}.onboarding.name`, { translatable: true, required: true }));
  v.push(...translationViolations(o.captures, `${at}.onboarding.captures`, { translatable: true, required: true }));
  if (typeof o.guide !== 'string' || !o.guide.startsWith('https://')) v.push(`${at}.onboarding.guide: URL https:// obrigatória`);
  if (o.setup !== undefined) v.push(...translationViolations(o.setup, `${at}.onboarding.setup`, { translatable: true, required: true }));
  if (regime === 'push') {
    if (o.destinationRecipe !== null) v.push(`${at}.onboarding.destinationRecipe: regime push não conecta — a receita é null`);
    return v;
  }
  const r = o.destinationRecipe;
  if (!r || typeof r !== 'object' || Array.isArray(r)) return [...v, `${at}.onboarding.destinationRecipe: regime pull exige a receita da destination`];
  if (r['MAV.connectorType'] !== identity) v.push(`${at}.onboarding.destinationRecipe['MAV.connectorType']: ${JSON.stringify(r['MAV.connectorType'])} — tem de ser a identidade`);
  for (const chave of ['URL', '_hint']) {
    if (r[chave] === undefined) v.push(`${at}.onboarding.destinationRecipe.${chave}: ausente`);
  }
  for (const [chave, valor] of Object.entries(r)) {
    v.push(...translationViolations(valor, `${at}.onboarding.destinationRecipe.${chave}`, ['URL', '_hint'].includes(chave) ? { translatable: true, required: true } : undefined));
  }
  return v;
}
```

(`translationViolations(valor, at)` sem opções aceita string crua quando é literal a copiar — o mesmo uso de `system-types.js:194`.) `regime` fora de `{pull, push}` já é violação de V2; nesse caso `violacoesDoOnboarding` recebe `regime` inválido e só confere os textos.

### 2.4 `ONBOARDING` e `producersOf` na composição

Em `compose()`: `out` (`:189-192`) ganha `ONBOARDING: {}`; no laço (`:193-206`), `out.ONBOARDING[d.identity] = d.onboarding;`. Antes do `for (const k of Object.keys(out)) Object.freeze(out[k]);`:

```js
  /**
   * Quem emite uma chave, com que presença e, quando a presença depende da
   * categoria do registro, de quais — na ordem da composição. É o que o
   * catálogo de atributos publica por entrada e o que a autoria usa para
   * filtrar por origem.
   */
  out.producersOf = (key) => out.identities
    .filter((id) => out.FIELD_LISTS[id].some((f) => f.key === key))
    .map((id) => {
      const f = out.FIELD_LISTS[id].find((x) => x.key === key);
      return { connectorType: id, presence: f.presence, categories: f.when ? [...f.when.category] : [] };
    });
```

`producersOf` é função — o `Object.freeze` por chave não a afeta. Atualizar o docblock de `compose` (`:134-141`: o `@returns` ganha `ONBOARDING` e `producersOf`) e o cabeçalho do módulo (`:7-24`: o contrato agora cobre tipo, presença e onboarding).

### 2.5 `registry.js` — docblock (Diretiva 16)

`:8-10`: "Nenhum consumidor fora de `srv/connectors/` importa este módulo" → "Fora de `srv/connectors/`, só `srv/lib/system-types.js` importa este módulo — o catálogo de tipos deriva a oferta do que a composição carrega, e a fachada `index.js` não serve para isso porque requer `pack-sync`, que requer `content-packs`, que requer o próprio `system-types`. Os demais consumidores continuam falando com as fachadas." Acrescentar a referência `docs/architecture/adaptadores-de-eventos.md` (ETAPA 6) no fim do docblock.

### 2.6 Os descritores sintéticos passam a cumprir o contrato completo

- `scripts/gen-adapters-index.js:271-293` (`plantarAdaptador`): o `campo` ganha `type: 'text', presence: 'always'`; o corpo ganha, depois de `normalize`, um `onboarding` por regime — pull: `{ name: { pt: 'a', en: 'a' }, captures: { pt: 'b', en: 'b' }, guide: 'https://x', destinationRecipe: { Type: 'HTTP', URL: { pt: 'u', en: 'u' }, 'MAV.connectorType': '${identity}', _hint: { pt: 'h', en: 'h' } } }`; push: o mesmo com `destinationRecipe: null`.
- `test/lib/test-adapters.js:81-97` (`descritor`) e `:110-126` (`plantar`): idem. `descritor(identity, over)` continua mudando UMA propriedade por vez; acrescentar `onboarding` ao merge (`{ ...base, ...over, normalize: {...}, onboarding: { ...base.onboarding, ...(over.onboarding || {}) } }`).
- `test/fixtures/adapters/SYNTHETIC_BENCH/normalize.js`: `synthField` → `type: 'text', presence: 'always'` e o `pick` passa a `({ raw }) => String(raw.field ?? 'sem-valor')` (Diretiva 9: `always` exige `pick` sem ramo `undefined`); `synthEmail` → `type: 'text', presence: 'conditional'`. O `cru` do harness (`adapters-ensaio-filho.js:30`) já traz `field`, então a evidência 2 (`chaves`) não muda.
- `test/fixtures/adapters/SYNTHETIC_BENCH/adapter.js`: `onboarding: { name: { pt: 'Bancada sintética', en: 'Synthetic bench' }, captures: { pt: 'Eventos da bancada de conformidade.', en: 'Conformance bench events.' }, guide: 'https://example.test/bancada', destinationRecipe: { Type: 'HTTP', Authentication: 'NoAuthentication', URL: { pt: 'URL da bancada', en: 'Bench URL' }, 'MAV.connectorType': 'SYNTHETIC_BENCH', _hint: { pt: 'Não existe — é a bancada.', en: 'It does not exist — it is the bench.' } } }`.
- `npm run gen:adapters`.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "^const TIPOS" srv/connectors/adapters/compose.js` → `1`; `grep -c "^const PRESENCAS" srv/connectors/adapters/compose.js` → `1`; `grep -c "^const VALORES_BOOLEANOS" srv/connectors/adapters/compose.js` → `1`; `grep -c "^function violacoesDoOnboarding" srv/connectors/adapters/compose.js` → `1`; `grep -c "out.producersOf = " srv/connectors/adapters/compose.js` → `1`; `grep -c "ONBOARDING: {}" srv/connectors/adapters/compose.js` → `1`; `grep -c "'type', 'personalData'" srv/connectors/adapters/compose.js` → `1`
- [ ] `grep -c "v.push(" srv/connectors/adapters/compose.js` = anotar (21 hoje; as regras novas somam ≥ 15) e `grep -c "violations.push(" srv/connectors/adapters/compose.js` = anotar (4 hoje, inalterado) — os dois números são o denominador da varredura da ETAPA 5.7
- [ ] `grep -n "só \`srv/lib/system-types.js\` importa" srv/connectors/registry.js` → 1 linha
- [ ] `grep -c "type: 'text', presence: 'always'" scripts/gen-adapters-index.js` → `1`; `grep -c "type: 'text', presence: 'always'" test/lib/test-adapters.js` → `2`; `grep -c "type: 'text', presence: 'always'" test/fixtures/adapters/SYNTHETIC_BENCH/normalize.js` → `1`; `grep -n "onboarding" scripts/gen-adapters-index.js test/lib/test-adapters.js test/fixtures/adapters/SYNTHETIC_BENCH/adapter.js` → ≥ 1 linha em cada arquivo
- [ ] `node --check srv/connectors/adapters/compose.js` → sem erro; `node scripts/gen-adapters-index.js --check` → exit 0 e o self-test `[adapters] self-test OK — 4 mutação(ões) detectada(s), 2 controle(s) negativo(s) limpo(s)`

**Runtime:**

- [ ] Comando: `node -e "const r=require('./srv/connectors/registry');console.log(Object.keys(r.ONBOARDING).join(','));console.log(JSON.stringify(r.producersOf('eventType')));console.log(JSON.stringify(r.producersOf('objectType')));console.log(JSON.stringify(r.producersOf('cfData')))"` → `AUDITLOG,S4_EVENTS,CF_EVENTS`; `[{"connectorType":"AUDITLOG","presence":"always","categories":[]},{"connectorType":"S4_EVENTS",…},{"connectorType":"CF_EVENTS",…}]`; `[{"connectorType":"AUDITLOG","presence":"conditional","categories":["audit.configuration"]}]`; `[{"connectorType":"CF_EVENTS","presence":"conditional","categories":[]}]`
- [ ] Comando (a recusa nova morde — descartável, no rascunho): compor `descritor('X')` com `fields[0].presence = 'sometimes'`, com `fields[0].when = { category: ['outra.cat'] }`, sem `onboarding`, e pull com `destinationRecipe['MAV.connectorType'] = 'Y'` → `AdapterCompositionError` com **4** violações nomeando `presence`, `when.category`, `onboarding` e `MAV.connectorType`
- [ ] Comando: `node test/_harness/adapters-golden.js --conferir` → `OK — … 0 divergência(s)`; `node test/lib/test-adapters.js` → `OK — 9 caso(s)`; `node test/lib/test-adapters-ensaio.js` → `OK — 2 caso(s)` (a fixture sintética já cumpre o contrato completo; as evidências novas chegam na ETAPA 5)
- [ ] Comando: `node -e "require('@sap/cds');require('@sap-cloud-sdk/http-client');const t=Date.now();require('./srv/connectors/registry');console.log(Date.now()-t)"` → < 100 ms (o custo PRÓPRIO da composição, com as duas dependências já carregadas). O número absoluto do `require` frio é dominado pelo SDK (~240 ms, que esta entrega não toca) e oscila com o cache do sistema de arquivos; o teto de 400 ms do PLAN R4 é conferido na ETAPA 9, sobre os consumidores

**Após concluir:** documentar findings.

---

## ETAPA 3 — Catálogo de atributos servido: `type` e `producers` (Complexidade: Média)

**Arquivos:** `srv/connectors/normalize.js`, `srv/lib/rule-attributes.js`, `srv/service.cds`, `test/_harness/adapters-golden.js`, `test/lib/test-adapters.js` (TC-ADP-3), `test/lib/test-rule-vocabulario.js` (TC-VOC-7), `docs/api/openapi/main.v1.json` (regenerado).

### 3.1 Fachada `normalize.js` projeta `producersOf`

`:21`: `const { MAPPERS, FIELD_LISTS, CANONICAL_TABLE, producersOf } = require('./registry');` e `producersOf` entra no `module.exports` (`:53-60`), com a linha de comentário "consumidor: `srv/lib/rule-attributes.js`".

### 3.2 `rule-attributes.js`

```js
// ANTES (:29)
const { FIELD_LISTS, CANONICAL_TABLE, SYNTHETIC_EVENT_TYPES } = require('../connectors/normalize');
// DEPOIS
const { FIELD_LISTS, CANONICAL_TABLE, SYNTHETIC_EVENT_TYPES, producersOf } = require('../connectors/normalize');

// listAttributes — DEPOIS (:96-106): as duas chaves novas NO FIM do objeto (a projeção às seis antigas é um prefixo)
    personalData: f.personalData === true,
    type: f.type,
    producers: producersOf(f.key),
```

Texto: `:26` "Sem `@sap/cds`, de propósito: carregável por `require` direto em unit." → "Carrega o registry pela fachada (cds e SDK junto): ~230 ms num `require` frio, medido — aceito, nenhum consumidor está em caminho quente." `:34-37` (`catalogFields`): "com os metadados da PRIMEIRA ocorrência … (TC-VOC-7 acusa metadado divergente)" → a chave entra uma vez porque a composição já recusou divergência (V5); a primeira ocorrência é só de onde o objeto vem. `:86-93` (docblock de `listAttributes`): shape com `type` e `producers` e o `@returns`.

### 3.3 `service.cds`

Antes de `type RuleAttribute {` (`:944`), o tipo novo; dentro de `RuleAttribute`, depois de `personalData`, os dois elementos:

```cds
  /**
   * Quem produz o atributo e com que presença: `always` = em todo evento da
   * origem; `conditional` = depende do registro — `categories` diz de quais
   * categorias, quando a condição é a categoria.
   */
  type RuleAttributeProducer {
    connectorType : String(30);
    presence      : String(12);
    categories    : many String(60);
  }
  type RuleAttribute {
    …
    personalData : Boolean;
    /** Tipo semântico do valor: text | identifier | boolean | json | timestamp | number — orienta operador e exemplo na autoria. */
    type         : String(20);
    producers    : many RuleAttributeProducer;
  }
```

### 3.4 A régua projeta (Diretiva 8)

`test/_harness/adapters-golden.js`, `catalogoVivo()` (`:118-127`): `listAttributes` passa a ser projetado às seis chaves gravadas, na ordem do golden —

```js
const CHAVES_GRAVADAS = Object.freeze(['key', 'label', 'description', 'example', 'values', 'personalData']);
/** O golden guarda o catálogo de antes dos metadados; a comparação lê só o que ele tem. */
const projetar = (lista) => lista.map((a) => Object.fromEntries(CHAVES_GRAVADAS.map((k) => [k, a[k]])));
// em catalogoVivo(): listAttributes: { en: projetar(ra.listAttributes('en')), pt: projetar(ra.listAttributes('pt')) },
```

`test/lib/test-adapters.js` TC-ADP-3 (`:175-187`): as duas comparações de `listAttributes` e o `sha16` usam a mesma projeção (exportar `projetar` do harness — consumidor: TC-ADP-3; ou repetir as seis chaves no caso, o que for menor); acrescentar `assert.ok(ruleAttributes.listAttributes('en').every((a) => a.type && Array.isArray(a.producers)))` como a metade nova do caso. O nome do caso passa a dizer "as seis chaves de antes são byte a byte as de antes".

### 3.5 TC-VOC-7 acompanha V5

`test/lib/test-rule-vocabulario.js:232`: `['label', 'description', 'example']` → `['label', 'description', 'example', 'type']`.

### 3.6 OpenAPI

`npm run gen:openapi`.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -n "type RuleAttributeProducer\|producers    : many RuleAttributeProducer\|type         : String(20)\|categories    : many String(60)" srv/service.cds` → 4 hits; `npx cds compile srv/ --to json > /dev/null` → exit 0
- [ ] `grep -c "producersOf" srv/connectors/normalize.js` → `2`; `grep -c "producersOf" srv/lib/rule-attributes.js` → `2`; `grep -n "de propósito: carregável" srv/lib/rule-attributes.js` → sem saída
- [ ] `grep -c "RuleAttributeProducer" docs/api/openapi/main.v1.json` → ≥ `2`; `node scripts/gen-openapi.js --check` → exit 0
- [ ] `grep -n "'type'\]" test/lib/test-rule-vocabulario.js` → `:232`

**Runtime:**

- [ ] Comando: `node -e "const c=require('crypto');const s=(x)=>c.createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0,16);const ra=require('./srv/lib/rule-attributes');const K=['key','label','description','example','values','personalData'];const p=(l)=>l.map(a=>Object.fromEntries(K.map(k=>[k,a[k]])));const en=ra.listAttributes('en');console.log(s(p(en)),s(p(ra.listAttributes('pt'))),en.length,en.filter(a=>a.producers.length===3).map(a=>a.key).join(','),Object.keys(en[0]).join(','))"` → `d59aa09b5a257f81 2cd80dd48beb958b 40 eventType,category,actorId key,label,description,example,values,personalData,type,producers`
- [ ] Comando: `node test/_harness/adapters-golden.js --conferir` → `OK — … 0 divergência(s)`; `node test/lib/test-adapters.js` → `OK — 9 caso(s)`; `node test/lib/test-rule-vocabulario.js` → `OK`; `node test/lib/test-rule-dsl.js` e `node test/lib/test-source-check.js` → `OK`
- [ ] Comando: `npx cds serve srv --in-memory?` **não** — o serviço deployado é medido na ETAPA 7; aqui o shape é conferido pela função pura e pelo `$metadata` compilado: `npx cds compile srv/ --to edmx --service MainService | grep "RuleAttributeProducer" | wc -l` → ≥ 1 (sem `--service` o comando devolve 0 bytes neste modelo, que tem dois serviços — mediria o vácuo)

**Após concluir:** documentar findings.

---

## ETAPA 4 — Onboarding derivado do descritor: `system-types.js` e o catálogo v3.0.0 (Complexidade: Alta)

**Arquivos:** `srv/lib/system-types.js`, `srv/catalog/system-types.v1.json`, `test/lib/test-system-types.js`.

### 4.1 `system-types.js`

Import e costuras de teste (depois de `:31`):

```js
const { ONBOARDING } = require('../connectors/registry');   // Diretiva 16: direto, não pela fachada index.js (ciclo com content-packs)
let onboarding = ONBOARDING;
let catalogoInjetado = null;
/** Só para teste: substitui o que a composição carrega (`null` volta ao real). */
function _setOnboarding(mapa) { onboarding = mapa || ONBOARDING; }
/** Só para teste: um objeto de catálogo no lugar do arquivo (`null` volta ao arquivo). */
function _setCatalog(obj) { catalogoInjetado = obj || null; cached = null; }
```

`catalog()` (`:36-43`): `if (catalogoInjetado) return catalogoInjetado;` antes de ler o arquivo.

`listTypes` (`:90-100`) — a fonte de cada entrada é o descritor quando ele existe; senão o próprio JSON:

```js
    sources: (t.sources || []).map((s) => {
      const o = onboarding[s.connectorType];
      const fonte = o
        ? { availability: 'available', name: o.name, captures: o.captures, guide: o.guide, destinationRecipe: o.destinationRecipe }
        : { availability: s.availability, name: s.name, captures: s.captures, guide: s.guide, destinationRecipe: s.destinationRecipe };
      return {
        connectorType: s.connectorType,
        availability: fonte.availability,
        name: pickText(fonte.name, lang),
        captures: pickText(fonte.captures, lang),
        guide: fonte.guide || null,
        destinationRecipe: fonte.destinationRecipe
          ? JSON.stringify(localizeRecipe(fonte.destinationRecipe, lang))
          : null,
      };
    }),
```

`availableConnectorTypes` (`:105-113`): `if (onboarding[s.connectorType]) out.add(s.connectorType);` (ordem do catálogo; citado-e-composto). `knownConnectorTypes` e `isAvailable` não mudam.

`assertCatalogConsistent(implementedConnectorTypes)` (`:141-156`) — mesma assinatura, três classes novas; `[]` continua acusando (toda entrada implementada vira "promessa sem conector"):

```js
  const implemented = new Set(implementedConnectorTypes);
  const violations = [];
  const TEXTOS = ['availability', 'name', 'captures', 'guide', 'destinationRecipe', '_setup'];
  for (const t of catalog().types) {
    for (const s of t.sources || []) {
      const at = `${t.type}/${s.connectorType}`;
      if (implemented.has(s.connectorType)) {
        for (const chave of TEXTOS) {
          if (s[chave] !== undefined) violations.push(`${at}: entrada implementada carrega '${chave}' — texto e disponibilidade vêm do descritor do adaptador (duas sedes)`);
        }
        continue;
      }
      if (s.availability === undefined) { violations.push(`${at}: sem descritor de adaptador e sem 'availability: planned' — promessa sem conector`); continue; }
      if (s.availability !== 'planned') violations.push(`${at}: availability '${s.availability}' fora de {planned} — 'available' é derivado, nunca escrito`);
    }
  }
  return violations;
```

`assertCatalogTranslated` (`:184-199`): entradas com descritor são puladas (`if (onboarding[s.connectorType]) continue;`) — os textos delas são conferidos por V6 na composição. Exports (`:201-211`): `+ _setOnboarding, _setCatalog`. Docblocks: `:10-15` (o contrato de `availability` passa a ser derivado; o JSON escreve só `planned`), `:129-140` (as três classes), `:158-181` (o que fica coberto aqui: só `planned`).

### 4.2 `srv/catalog/system-types.v1.json` → 3.0.0

- `:2` `"catalogVersion": "3.0.0"`.
- As cinco entradas implementadas reduzidas a `{ "connectorType": "<ID>" }`: `BTP_SUBACCOUNT/AUDITLOG` (`:55-80`), `BTP_SUBACCOUNT/CF_EVENTS` (`:81-127`), `IAS/CF_EVENTS` (`:180-226`), `CPI/CF_EVENTS` (`:266-312`), `S4HANA/S4_EVENTS` (`:339-356`, inclusive `_setup` — foi para o descritor na ETAPA 1.3). As cinco `planned` **intactas**.
- `_comment` (`:3-42`) reescrito: o contrato de `availability` — `planned` é o único valor escrito; origem implementada é a que tem descritor em `srv/connectors/adapters/` e o JSON só diz **quem a oferece**; ao entregar um conector novo, acrescentar `{ "connectorType" }` sob o tipo (texto e receita vêm do descritor; V-C1 acusa texto residual); manter os parágrafos de idioma (valem para as `planned`), de apresentação e de proibições de conteúdo.

### 4.3 `test/lib/test-system-types.js`

- `:59`: `assert.match(violations[0], /available.*não há conector implementado/)` → `/promessa sem conector/`; o comentário `:55-56` diz o novo porquê (com registry vazio, toda entrada implementada é promessa sem conector).
- `:64-68` continua (o filtro `fora de` casa a mensagem nova).
- `:90-111` continua verdadeiro (guia e receita vêm do descritor) — sem edição; conferir que passa.
- Cabeçalho `:4-19`: o invariante passa a ser "entrada implementada não carrega texto; entrada sem descritor declara `planned`"; a mutação M0 (`:18-19`) vira "escrever `"availability": "available"` numa entrada implementada → V-C1/V-C3 acusam".

### Validação da Etapa 4

**Estática:**

- [ ] `grep -n '"availability": "available"' srv/catalog/system-types.v1.json` → **0**; `grep -c '"availability": "planned"' srv/catalog/system-types.v1.json` → `5`; `grep -n '"catalogVersion": "3.0.0"' srv/catalog/system-types.v1.json` → `:2`; `grep -n '"destinationRecipe"' srv/catalog/system-types.v1.json` → sem saída (toda receita saiu para os descritores); `grep -n '"_setup"' srv/catalog/system-types.v1.json` → sem saída
- [ ] `grep -c "require('../connectors/registry')" srv/lib/system-types.js` → `1`; `grep -c "^function _setOnboarding" srv/lib/system-types.js` → `1`; `grep -c "^function _setCatalog" srv/lib/system-types.js` → `1`; `grep -c "duas sedes" srv/lib/system-types.js` → `1`; `grep -c "promessa sem conector" srv/lib/system-types.js` → `1`; `grep -c "fora de {planned}" srv/lib/system-types.js` → `1`
- [ ] `grep -n "promessa sem conector" test/lib/test-system-types.js` → `:59`
- [ ] `node --check srv/lib/system-types.js` → sem erro; `node -e "JSON.parse(require('fs').readFileSync('srv/catalog/system-types.v1.json','utf8'))"` → exit 0

**Runtime:**

- [ ] Comando: `node test/_harness/adapters-golden.js --conferir` → `OK — … 0 divergência(s)` — **é a prova da mudança de sede**: `listTypes('en'|'pt')` byte a byte o de antes com o JSON reduzido
- [ ] Comando: `node -e "const st=require('./srv/lib/system-types');const c=require('crypto');const s=(x)=>c.createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0,16);console.log(s(st.listTypes('en')),s(st.listTypes('pt')),st.availableConnectorTypes().join(','),st.isAvailable('CF_EVENTS'),st.assertCatalogConsistent(require('./srv/connectors/index').IMPLEMENTED_CONNECTOR_TYPES).length,st.assertCatalogConsistent([]).length,st.assertCatalogTranslated().length)"` → `b404757d9b241893 48b8e525a32528d3 AUDITLOG,CF_EVENTS,S4_EVENTS true 0 5 0`
- [ ] Comando: `node test/lib/test-system-types.js` → `OK — nenhum caso falhou.`; `node test/lib/test-adapters.js` → `OK — 9 caso(s)`
- [ ] Comando: `node -e "const t=Date.now();require('./srv/lib/system-types');console.log(Date.now()-t)"` → < 400 ms (anotar)

**Após concluir:** documentar findings.

---

## ETAPA 5 — Suíte: TC-ADP-10, 11, 15, 16, 17; TC-ADP-5 e o ensaio ampliados; prova por mutação e a varredura de neutralização (Complexidade: Alta)

**Arquivos:** `test/lib/test-adapters.js`, `test/lib/test-adapters-ensaio.js`, `test/_harness/adapters-ensaio-filho.js`.

### 5.1 TC-ADP-10 — onboarding derivado (catálogo v3)

Com `systemTypes._setCatalog(obj)` e `_setOnboarding(mapa)`, sempre restaurados em `finally` (`_setCatalog(null); _setOnboarding(null)`):

1. Catálogo real + onboarding real: `listTypes('en')` deepStrictEqual ao golden (`gravado.listTypes.en`) — repetido aqui de propósito: é o caso que M-ADP-25 mata.
2. Catálogo com `{ "connectorType": "ALFA" }` sob um tipo e onboarding `{ ALFA: <onboarding de descritor('ALFA')> }` → a entrada sai `available`, `name: 'a'`, receita serializada com `MAV.connectorType: 'ALFA'`; `isAvailable('ALFA') === true`; `availableConnectorTypes()` = `['ALFA']`.
3. Entrada `planned` com textos, sem descritor → intacta (`availability: 'planned'`, `name` do JSON, receita `null`).
4. `assertCatalogConsistent(['ALFA'])` com a entrada de ALFA carregando `name` → 1 violação com `duas sedes`; carregando `availability: 'available'` → 1 violação com `duas sedes` (V-C1 antes de V-C3).
5. Entrada sem descritor e sem `availability` → `promessa sem conector`; com `availability: 'available'` e sem descritor → `fora de {planned}`.
6. `assertCatalogConsistent([])` sobre o catálogo REAL → 5 violações, todas `promessa sem conector` (vacuidade impossível).
7. `assertCatalogTranslated()` pula a entrada de ALFA (onboarding injetado sem `en` em `captures` **não** é acusado aqui — é V6 quem acusa) e continua acusando uma `planned` sem `en`.

### 5.2 TC-ADP-11 — metadados executáveis, contra o golden

Um conferidor `valorConfereTipo(tipo, valor)` no caso (`boolean` → `'true'|'false'`; `json` → `JSON.parse` devolve objeto/array; `timestamp` → `new Date(v)` válida; `number` → `Number.isFinite(Number(v))` e `v.trim() !== ''`; `text`/`identifier` → string) e, **antes** de aplicá-lo ao golden, a autoprova do conferidor num mini-corpus: para cada um dos seis tipos, um valor que passa e um que não passa (`boolean` recusa `'yes'`, `json` recusa `'x'`, `timestamp` recusa `'ontem'`, `number` recusa `'n'` e `''`, `text`/`identifier` recusam não-string) — 12 asserções que discriminam o conferidor.

Depois, para cada adaptador (`golden.IDS`) lendo `golden/<ID>.json` (saídas com `normalized` parseado) e `registry.FIELD_LISTS[ID]`:

- **tipo**: todo valor presente de cada campo passa em `valorConfereTipo(f.type, v)`;
- **`always`**: chave presente em 100% das saídas;
- **`when.category`**: chave **ausente** em 100% das saídas cujas `category` não está na lista, e presente em ≥ 1 saída de cada categoria listada;
- **cobertura** (PLAN R7): toda categoria de `adapters[ID].normalize.categories`, salvo `'*'`, tem ≥ 1 saída no golden com essa `category`;
- **`producers`**: `listAttributes('en')` tem `type` em 40/40; `eventType`, `category` e `actorId` com 3 produtores na ordem `AUDITLOG, S4_EVENTS, CF_EVENTS`; as outras 37 com 1; `producers[].categories` de `objectType` = `['audit.configuration']`, de `secData` = `['audit.security-events']`, de `eventType` = `[]`; `producers[].presence` de `eventType` = `always` nos três.

Pisos: ≥ 60 saídas AUDITLOG, ≥ 6 CF, ≥ 6 S4 (mede-se o golden, não o vácuo).

### 5.3 TC-ADP-5 — de oito para doze contratos contraditórios

Quatro descritores a mais na mesma chamada: `PRESENCA` (`fields[0].presence = 'sometimes'`), `TIPO` (`fields[0].type = 'string'`), `SEMRECEITA` (pull com `onboarding.destinationRecipe = null`), e o par `TIPOA`/`TIPOB` (mesma chave, `type` `text` × `identifier`). `violations.length >= 12`; `nomeia('presence "sometimes"')`, `nomeia('type "string"')`, `nomeia('regime pull exige a receita')`, `nomeia("diverge em 'type'")`. Nome do caso: "doze contratos contraditórios saem numa só chamada".

### 5.4 TC-ADP-15 — toda recusa de UM descritor tem caso (fecha `DT-CTX-CONTRATO-ADAPTADOR-SEM-CASO-01`)

Caso tabelado: uma lista `[{ nome, muta: (d) => …, trecho }]` com **uma** entrada por regra de `violacoesDoDescritor` e de `violacoesDoOnboarding` — as sete que a DT mediu sem caso (`identity` fora do padrão, `identity` ≠ diretório, `regime` fora de `{pull, push}`, `normalize.map` ausente, `normalize.fields` ausente/vazio, `normalize.categories` ausente, categoria sem `types[]`/`fallback`) mais as regras desta entrega (`type`, `presence`, `boolean` sem `values`, `when` vazio, `when` com `always`, `when` com categoria alheia, `onboarding` ausente, `name`/`captures` sem `en`, `guide` sem `https://`, `setup` sem `en`, push com receita, pull sem receita, `MAV.connectorType` alheio, `URL`/`_hint` ausentes) e as que já tinham caso (pull sem `probe`, pull com `push`, push sem `sourcePattern`, push com `reader`, campo sem `pick`, `key` com ponto, `contract` ≠ 1, `since` inválido). Para cada entrada: `compose([{ descriptor: muta(descritor('UM')), dir: 'UM' }])` lança **e** alguma violação contém `trecho`. Piso: a lista tem ≥ 25 entradas (`grep -c "v.push("` de `compose.js` é a régua — anotar os dois números).

### 5.5 TC-ADP-16 e TC-ADP-17 (fecham `DT-CTX-ADAPTADORES-MECANISMO-SEM-CASO-01`)

- **TC-ADP-16 — o gerador vê a mudança no mesmo processo**: `arvoreSintetica(2)`; `gerarIndice(dirAdapters)` → anotar `files['adapter.js']` de ALFA; regravar `ALFA/adapter.js` mudando o `since` (mesmo conteúdo, data nova); `gerarIndice(dirAdapters)` de novo **no mesmo processo** → o hash e o `since` da entrada mudam. Sem `limparCache` (`gen-adapters-index.js:100`, chamado em `:116`) o segundo `require` devolveria o descritor antigo do cache e o índice sairia com o `since` velho.
- **TC-ADP-17 — a linha de boot nomeia a composição**: num processo filho (`spawnSync`, como TC-ADP-13) com `NODE_PATH`, `require` do registry real e captura de stdout+stderr → casa `/\[adapters\] composição: AUDITLOG, S4_EVENTS, CF_EVENTS \(contrato 1\)/`. (O `cds.log` escreve no stdout do filho — é o mesmo caminho que o `cf logs` lê.)

### 5.6 O ensaio ganha as evidências 3 e 7 do PLAN §3.5

`test/_harness/adapters-ensaio-filho.js`:

- e3 (`:56-61`): `+ synthFieldType: porChave.synthField && porChave.synthField.type`, `+ synthFieldProducers: porChave.synthField && porChave.synthField.producers`, `+ eventTypeProdutores: porChave.eventType.producers.length`.
- e7 (`:84-92`): passa a medir com a oferta — antes de `req('lib/system-types.js')`, o filho **não** edita nada; quem edita é a suíte (passo 5 do §3.5). e7 devolve também `entrada: listTypes('en').find(t => t.type === 'OTHER').sources[0]`.

`test/lib/test-adapters-ensaio.js`:

- Depois do passo 2 (`:86-88`): acrescentar ao catálogo **da cópia** (`tmp/srv/catalog/system-types.v1.json`) a entrada `{ "connectorType": "SYNTHETIC_BENCH" }` em `types[type === 'OTHER'].sources` — é dado, não código; gravar com `JSON.stringify(obj, null, 2) + '\n'`.
- Asserções: e3 `synthFieldType === 'text'`, `synthFieldProducers` deepStrictEqual `[{ connectorType: ID, presence: 'always', categories: [] }]`, `eventTypeProdutores === 4`; e7 `conhecido === true`, `disponivel === true`, `semViolacao`, `entrada` com `availability: 'available'`, `name: 'Synthetic bench'`, `captures: 'Conformance bench events.'`, receita serializada contendo `"MAV.connectorType":"SYNTHETIC_BENCH"`. Os comentários `:138-141` e do filho `:84-86` passam a dizer que a oferta é dado acrescentado na cópia.
- Hashes (`:157`): `catalog/system-types.v1.json` entra na lista de exceções ao lado do índice (é a segunda coisa que a cópia muda de propósito); tudo o mais continua byte a byte, `conferidos >= 89`.
- O passo 6 (`:170-173`) continua: o pack é recusado pelo produto de hoje.

### 5.7 Prova por mutação — **12 mutações + a varredura**, cada uma revertida por hash antes da seguinte (Diretiva 14)

| # | Mutação (arquivo · trecho) | Caso que TEM de cair |
|---|---|---|
| M-ADP-16 | `compose.js`: `'type'` fora de `METADADOS_COMPARTILHADOS` | TC-ADP-5 (`diverge em 'type'`) |
| M-ADP-17 | `system-types.js`: o `for (const chave of TEXTOS)` de V-C1 removido | TC-ADP-10 (item 4) |
| M-ADP-18 | `AUDITLOG/normalize.js`: `success` `type: 'boolean'` → `'number'` (+ `values` removido) + `gen:adapters` | TC-ADP-11 (tipo × golden: `'true'` não é número) |
| M-ADP-19 | `AUDITLOG/normalize.js`: `secLevel` `when.category` → `['audit.configuration']` + `gen:adapters` | TC-ADP-11 (presente em `audit.security-events`, que virou "demais") |
| M-ADP-20 | `compose.js`: `producersOf` devolve `.slice(0, 1)` | TC-ADP-11 (`eventType` com 1 produtor) e TC-ADP-7 (e3) |
| M-ADP-21 | `compose.js`: a regra de `presence` fora do vocabulário removida | TC-ADP-5 (`PRESENCA`) e TC-ADP-15 |
| M-ADP-22 | `compose.js`: `r['MAV.connectorType'] !== identity` → `false` | TC-ADP-5 (`SEMRECEITA` continua; a violação de identidade some do par) e TC-ADP-15 |
| M-ADP-23 | `rule-attributes.js`: `producers: producersOf(f.key)` removido | TC-ADP-11 e TC-ADP-7 (e3) |
| M-ADP-24 | `AUDITLOG/normalize.js`: `tenant` `presence: 'always'` + `gen:adapters` | TC-ADP-11 (`always` com 28 ausências) |
| M-ADP-25 | `system-types.js`: `listTypes` prefere `s.name` mesmo com descritor (`fonte = { …, name: s.name ?? o.name }`) | TC-ADP-10 (item 1) e TC-ADP-3 (`listTypes` ≠ golden) |
| M-ADP-26 | `gen-adapters-index.js`: `limparCache(abs)` → `void abs` | TC-ADP-16 |
| M-ADP-27 | `registry.js`: a linha `LOG.info(...)` removida | TC-ADP-17 |
| varredura | `compose.js`: cada `v.push(`/`violations.push(` de uma linha → `void (`, uma por vez, `test-adapters.js` a cada uma | **0 sobreviventes** (hoje 7 de 12 sobrevivem — é o critério de aceite da `DT-CTX-CONTRATO-ADAPTADOR-SEM-CASO-01`) |

Script no rascunho (o do irmão, `etapa6-mutacoes.cjs`, serve de molde): sha antes, aplicar, `gen:adapters` quando a mutação toca adaptador, rodar a suíte nomeada, capturar exit, reverter, sha depois, imprimir uma linha por mutação. O resultado inteiro vai para a tabela de findings.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -c "TC-ADP-10:" test/lib/test-adapters.js` → `1`; `grep -c "TC-ADP-11:" test/lib/test-adapters.js` → `1`; `grep -c "TC-ADP-15:" test/lib/test-adapters.js` → `1`; `grep -c "TC-ADP-16:" test/lib/test-adapters.js` → `1`; `grep -c "TC-ADP-17:" test/lib/test-adapters.js` → `1`; `grep -c "doze contratos" test/lib/test-adapters.js` → `1`
- [ ] `grep -c "synthFieldProducers" test/_harness/adapters-ensaio-filho.js` → `1`; `grep -c "eventTypeProdutores" test/_harness/adapters-ensaio-filho.js` → `1`; `grep -c "synthFieldProducers" test/lib/test-adapters-ensaio.js` → `1`; `grep -c "eventTypeProdutores" test/lib/test-adapters-ensaio.js` → `1`; `grep -n "catalog/system-types.v1.json" test/lib/test-adapters-ensaio.js` → ≥ 2 linhas (o acréscimo e a exceção de hash)
- [ ] `node scripts/check-harness.js` → OK (as suítes continuam com fecho 0/N/FAIL); `node scripts/check-exports-sem-consumidor.js` → OK (o que o harness exportou a mais tem leitor)

**Runtime:**

- [ ] Comando: `node test/lib/test-adapters.js` → `OK — 14 caso(s), nenhum falhou.`; `node test/lib/test-adapters-ensaio.js` → `OK — 2 caso(s), nenhum falhou.` — e com `DEBUG=y` também (a cerca do stdout continua valendo); `ls "$TMPDIR"/mav-adapters-*` → nada retido
- [ ] Comando: a bateria — 12 linhas `M-ADP-16 … CAIU TC-ADP-… · sha revertido` até `M-ADP-27`, e a varredura `recusas testadas: N · MORRERAM: N · SOBREVIVERAM: 0 · sha revertido` — coladas na tabela de findings
- [ ] Comando: `node test/lib/test-system-types.js test/lib/test-rule-vocabulario.js` (um por vez) → `OK`

**Após concluir:** documentar findings.

---

## ETAPA 6 — Documentos: API 01/02/05, coleção, OpenAPI e a doc de arquitetura dos adaptadores (Complexidade: Média)

**Arquivos:** `docs/api/01_Motor_de_Regras.md`, `docs/api/02_Ingestao_e_Fontes.md`, `docs/api/05_Autorizacao_e_Onboarding.md`, `docs/api/requests/01_motor_de_regras.http`, `docs/architecture/adaptadores-de-eventos.md` (NOVO), `docs/INDEX.md` (gerado).

### 6.1 `docs/api/01_Motor_de_Regras.md`

- `:169` — a descrição da linha de `listRuleAttributes` passa a listar `type` e `producers[]` entre as chaves servidas.
- Depois do parágrafo de `:200` ("Nos dois modos `field` é chave plana…"), uma subseção `### Metadados do atributo — \`type\` e \`producers\``: o que cada valor de `type` significa para quem escreve regra (todo valor viaja como string; `boolean` compara com `'true'`/`'false'`; `json` é texto para `contains`/`regex`); `producers[]` na ordem das origens, com `presence` (`always` = em todo evento da origem; `conditional` = depende do registro) e `categories` (quando a condição é a categoria); exemplo JSON de `eventType` (3 produtores) e de `objectType` (1 produtor, `['audit.configuration']`); uma linha: o compilador e o avaliador não leem nada disto — o consumidor é a autoria (E3, `RF-RUL-05`), e o catálogo do que existe continua sendo esta function.

### 6.2 `docs/api/02_Ingestao_e_Fontes.md` §5

A tabela `:66-74` ganha as colunas `Tipo` e `Presença` (por linha: `identifier`/`boolean`/`json`; `sempre`/`condicional`/`condicional, só audit.configuration`/`condicional, só audit.security-events`), completa-se com os derivados que hoje faltam nela (`objectTypeNorm`…`attributes` com `audit.configuration`; `secLevel`…`secData` com `audit.security-events`; `isSystemUser` sempre) e ganha, abaixo, a frase: a sede executável e completa — as três origens, 46 campos — é `listRuleAttributes` (`type`, `producers[].presence`, `producers[].categories`); a lista de cada origem vive no diretório do adaptador (<link relativo para docs/architecture/adaptadores-de-eventos.md>).

### 6.3 `docs/api/05_Autorizacao_e_Onboarding.md` §2

Tabela `:75-78`: `available` — "derivado: existe descritor de adaptador para o `connectorType`; o JSON do catálogo não escreve esse valor"; `planned` — "escrito no JSON; roadmap". O parágrafo `:80` passa a dizer o que a suíte quebra agora: entrada implementada que carregue texto ou `availability` (duas sedes) e entrada sem conector sem `planned` (promessa sem conector). Uma frase em §2.1: os textos de origem implementada saem do descritor e são traduzidos pela mesma regra.

### 6.4 `docs/api/requests/01_motor_de_regras.http`

`:346-349`: o comentário do request de `listRuleAttributes` ganha um bloco `# resposta (trecho)` com uma entrada completa (`eventType`, 3 produtores) — copiada do JSON medido na ETAPA 3. `:433`: o comentário da segunda requisição passa a dizer "40 entradas: 26 do AUDITLOG, 4 exclusivas da porta push e 10 exclusivas do CF" (o número está defasado desde a F4d — é texto que mente, corrigido aqui porque a linha é editada de qualquer jeito).

### 6.5 `docs/architecture/adaptadores-de-eventos.md` (NOVO)

Cabeçalho na convenção do `gen-index` (`# Título` + primeira linha não vazia como resumo). Conteúdo, descrevendo **estado** (o "o que é"), com regra normativa só por link (PLAN R11; `lint-regra-uma-sede`):

1. O layout — o diagrama ASCII do PLAN §3.7 atualizado (`ONBOARDING`, `producersOf`; `system-types.js` como o único consumidor direto do registry e por quê).
2. O contrato do descritor `1` — a forma completa do `adapter.js` (PLAN §3.2, com `type`/`presence`/`when` e `onboarding`) e a tabela V1–V7 em prosa curta, uma linha por violação.
3. Presença e categoria — o que `always`, `conditional` e `when.category` significam (Diretivas 9 e 10, em prosa), e que o corpus + golden (TC-ADP-11) são o que impede o metadado de mentir.
4. O caminho de uma origem nova — diretório + `adapter.js` + artefatos por regime + corpus/golden + `npm run gen:adapters` + `{ "connectorType" }` sob um tipo de sistema; o que o build recusa (`--check`, `--packaged`) e o que o boot recusa; `cds watch` local exige `gen:adapters` (PLAN R9).
5. O ensaio de conformidade — como TC-ADP-7 se repete para um adaptador real (a cópia, as nove evidências, os hashes), e o que a guarda de identidade literal acusa.
6. Referências: ADR-0039, master §3.3/§4.4, PLAN E4 (link para `done/` — a ETAPA 10 move o par; escrever o link já apontando para `../work/done/PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md`), `docs/api/01` e `02` §5, `05` §2.

### 6.6 Gerar

`npm run gen:openapi` (se algo mudou depois da ETAPA 3), `npm run gen:index`.

### Validação da Etapa 6

**Estática:**

- [ ] `grep -n "producers" docs/api/01_Motor_de_Regras.md docs/api/02_Ingestao_e_Fontes.md docs/api/requests/01_motor_de_regras.http` → ≥ 1 cada; `grep -n "derivad" docs/api/05_Autorizacao_e_Onboarding.md` → ≥ 1; `grep -c '"availability": "available"' docs/api/05_Autorizacao_e_Onboarding.md` → `2` (o exemplo JSON de `:60-70` continua: é o que a API **serve**, não o arquivo)
- [ ] `ls docs/architecture/adaptadores-de-eventos.md` → existe; `grep -c "^## " docs/architecture/adaptadores-de-eventos.md` → ≥ `5`; `grep -n "adaptadores-de-eventos.md" srv/connectors/registry.js docs/api/02_Ingestao_e_Fontes.md` → 1 cada
- [ ] `npm run lint:docs` → exit 0 (links, `regra-uma-sede`, `gen-index --check`, `gen-openapi --check`)

**Runtime:** n/a (only static) — documentação e artefatos gerados; nenhum caminho de código.

**Após concluir:** documentar findings.

---

## ETAPA 7 — Deploy do backend no DEV e cadeia de observação (Complexidade: Alta)

**Arquivos:** somente execução (`mta_archives/`, sessão autenticada, `cf logs`).

A cadeia do PLAN §5.2 — elos 1, 2, 3, 6 e 7 — com a sessão de `/sessao-dev`. Os elos 4 e 5 (SCAN completa; evento persistido) foram observados pelo irmão e nenhum mapper muda de saída aqui (golden intacto, ETAPAs 1–5); não se repetem. Segredos: Diretiva 17.

### 7.1 Build e deploy (RUNBOOK_DEV_HANA_FREE §3)

```bash
npm test                                             # sem regressão vs ETAPA 0.5
rm -rf gen; npm run build > build.log 2>&1; echo $?  # 0; "[adapters] índice OK — 3 adaptador(es)" antes do cds build e "[adapters] pacote OK" depois
mbt build                                            # binário GLOBAL; CWD na raiz (nunca dentro de gen/ — finding F9-mbt-ebusy do irmão)
cf deploy mta_archives/mav-context-engine_1.0.0.mtar
cf apps                                              # mav-ctx-srv, mav-ctx-worker, mav-ctx-mtx: started
```

Anotar `DEPLOY_ISO` (instante do `cf deploy` terminar, UTC).

### 7.2 A cadeia

| # | Elo | Comando | Esperado | Se quebrar |
|---|---|---|---|---|
| 1 | Build guarda o pacote | as duas linhas `[adapters]` no `build.log` | presentes, exit 0 | índice defasado → `npm run gen:adapters` |
| 2 | Boot compõe com o contrato completo | `cf logs mav-ctx-srv --recent \| grep "\[adapters\] composição"` e o mesmo em `mav-ctx-worker` | `[adapters] composição: AUDITLOG, S4_EVENTS, CF_EVENTS (contrato 1)` nos dois, com instante > `DEPLOY_ISO` | `ADAPTER_COMPOSITION_INVALID` → um descritor real viola V3/V5/V6 no pacote; a mensagem lista as violações — **finding crítico**, corrigir e redeployar |
| 3 | Catálogo de tipos idêntico com a sede trocada | `GET …/main/listSystemTypes()` (`Accept-Language: en`) → `assert.deepStrictEqual(body.value, JSON.parse(fs.readFileSync('<rascunho>/listSystemTypes.antes.json')))`; repetir com `pt` contra `listTypes('pt')` local | passa nos dois | diferença → `listTypes` mesclou texto de sede errada ou a receita saiu com outra ordem de chaves |
| 6 | Atributos servidos | `GET …/main/listRuleAttributes()` (`Accept-Language: en`) → `v = body.value`: `v.length === 40`; projeção às seis chaves deepStrictEqual a `<rascunho>/listRuleAttributes.antes.json`; `v.every(a => a.type && Array.isArray(a.producers))`; `v.find(a => a.key === 'eventType').producers.length === 3`; `v.find(a => a.key === 'objectType').producers[0].categories` = `['audit.configuration']`; `v.some(a => a.key === 'synthField') === false` | tudo verdadeiro | `producers` ausente no corpo mas presente na função local → `$metadata` sem `RuleAttributeProducer` (o `cds build` não pegou o `service.cds`) |
| 7 | O caminho do app | o MESMO `listRuleAttributes` pela rota do approuter anotada em 0.5(c) (é a que `apps/ctx-rules/webapp/model/backend.js` usa) → `body.value.map(a => a.label)` deepStrictEqual aos 40 rótulos de `listRuleAttributes.antes.json` | passa | rótulo diferente → o app mostraria outro picker; `401` → sessão expirada, reabrir |
| — | `$metadata` | `GET …/main/$metadata` → contém `RuleAttributeProducer` e `<Property Name="producers"` | presentes | ausente → artefato deployado não é o buildado |

Elo 7 é dado pelo caminho do app, não pixel: `apps/ctx-rules` lê o catálogo como coleção e não lê `type`/`producers` (medido em 0.3 — `grep producers` → 0 no shell); a lista de rótulos que o picker vincula é a que o elo compara. Nenhuma `DT-VALIDATION-RUNTIME-PENDING` de tela nasce aqui: nenhuma tela muda (PLAN §9).

### Validação da Etapa 7

**Estática:**

- [ ] `ls mta_archives/mav-context-engine_1.0.0.mtar` → existe, com `mtime` desta execução; `node scripts/gen-adapters-index.js --check` e `--packaged` → exit 0; o recorte do `build.log` na tabela de findings (o log não entra no repositório)
- [ ] `cf app mav-ctx-srv` e `cf app mav-ctx-worker` → instância `#0` em `running`

**Runtime:**

- [ ] Os cinco elos da tabela com o output observado colado na tabela de findings (as linhas de log, os `deepStrictEqual` que passaram, os números do elo 6, a URL do elo 7)
- [ ] Token cacheado apagado (`ls <rascunho>/token.txt` → não existe); nenhum arquivo do rascunho contém `PROBE_PASS` nem `clientsecret`

**Após concluir:** documentar findings.

---

## ETAPA 8 — Revisão adversarial da entrega (Complexidade: Média)

**Arquivos:** os tocados pelas ETAPAs 1–7; correções voltam à etapa de origem.

Antes da validação consolidada, a entrega inteira passa pelas classes do catálogo de revisão (`docs/process/REVIEW_GUIDE.md`), com céticos independentes por achado — o mesmo desenho da ETAPA 10 do irmão, e pelo mesmo motivo: a segunda onda de correção cria defeito que não existia (o irmão quebrou três âncoras de env ao reescrever um comentário — finding F10-ancoras-2). Lentes mínimas:

1. **Metadado que mente** — cada `type`/`presence`/`when` da ETAPA 1 contra o `pick` (não contra o corpus): ramo `undefined` com `always`? derivação fora do ramo de categoria com `when`? valor que não é o tipo?
2. **Sede dupla** — texto de origem implementada em qualquer lugar fora do descritor (JSON, docs que copiam a receita, `_comment`); `grep -rn "auditlog-management" srv/ docs/api` para achar cópias.
3. **Contrato que a suíte não defende** — re-rodar a varredura de neutralização de `compose.js` **e** neutralizar uma a uma as três classes de `assertCatalogConsistent` (V-C1, V-C2, V-C3) e as três linhas de `listTypes` que escolhem a fonte: cada uma tem de derrubar um caso.
4. **Texto que mente** — docblocks de `compose.js`, `kit.js`, `rule-attributes.js`, `system-types.js`, `registry.js`, os cabeçalhos de `test-system-types.js` e dos três `normalize.js`, e o `_comment` do JSON: cada frase confere com o código de agora?
5. **Consumidor esquecido** — quem mais lê `SystemTypeSource`/`RuleAttribute` (shell: `Wizard.controller.js`, `SystemsListExt.js`, `RulesList.controller.js`, `RuleObjectPage.controller.js`, `backend.js`) continua lendo as mesmas chaves? `producers` como array vazio nunca? (`[]` só se um campo não tiver dono — impossível por construção; conferir que nenhum sai `[]`.)
6. **Âncoras** — `npm run lint` (as 13 guardas, `check-env-params` incluída) e `npm run lint:docs` **depois** de cada correção; `sha256sum` dos nove arquivos de 0.4 iguais.

Para cada classe, uma linha na tabela de findings (`Info` quando limpa, com o comando que mediu). Correção decorrente desta etapa re-roda a validação da etapa de origem. Achado confirmado fora do escopo → DT nova na ETAPA 10.

### Validação da Etapa 8

**Estática:**

- [ ] Uma linha por lente na tabela de findings; `npm run lint` e `npm run lint:docs` → exit 0 depois da última correção

**Runtime:**

- [ ] Comando: `node test/lib/test-adapters.js && node test/lib/test-adapters-ensaio.js && node test/lib/test-system-types.js && node test/lib/test-rule-vocabulario.js` → todos `OK`, depois da última correção; a varredura de neutralização re-rodada → `0 sobreviventes`

**Após concluir:** documentar findings.

---

## ETAPA 9 — Validação consolidada (Complexidade: Baixa)

**Arquivos:** somente execução.

Registrar o baseline da ETAPA 0.5 **antes** de atribuir qualquer falha a esta entrega — só contam regressões introduzidas aqui.

**Runtime (obrigatória):**

- [ ] `npm test` → `78 suíte(s): 77 pass, 0 fail, 1 skip` (as suítes novas desta entrega são casos em arquivos existentes; anotar se a contagem mudou e por quê)
- [ ] `npm run lint` → exit 0 (13 guardas); `npm run lint:docs` → exit 0; `node scripts/check-exports-sem-consumidor.js --diff HEAD` → sem acusação (com a nota da 0.1 se a E4a continuar fora do HEAD); `node scripts/check-autoprova.js` → OK
- [ ] `npm run build` → exit 0 com as duas linhas `[adapters]` (já rodado na ETAPA 7; repetir só se algo mudou depois)
- [ ] `sha256sum srv/lib/ai/redactor.js srv/lib/ai/analysis-planner.js srv/lib/content-packs.js srv/connectors/ingest.js srv/connectors/watchdog.js srv/connectors/scan.js srv/connectors/check.js srv/connectors/push.js srv/connectors/readers.js | cut -c1-16` → iguais aos da ETAPA 0.4
- [ ] `node test/_harness/adapters-golden.js --conferir` → `OK — 3 adaptador(es), 85 registro(s), 0 divergência(s)`; `ls -la test/fixtures/adapters/golden/` → `mtime` anterior a esta execução nos quatro arquivos (Diretiva 8)
- [ ] `node -e "const t=Date.now();require('./srv/lib/rule-attributes');require('./srv/lib/system-types');console.log(Date.now()-t)"` → < 400 ms (PLAN R4; anotar)
- [ ] `grep -rl "SYNTHETIC_BENCH" srv/ scripts/ docs/api docs/architecture` → vazio
- [ ] Comando impossível no ambiente do executor → `DT-VALIDATION-RUNTIME-PENDING-<NN>` (comando + output esperado + bloqueador de arquivamento)

---

## ETAPA 10 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md`, este PROMPT + o PLAN (os dois vão para `done/`), `docs/work/done/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO.md` (um link).

> Última etapa, sempre. **Operações git (commit/branch/push/PR/merge) NUNCA são etapa** — são exclusivas do operador humano; o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 10.0 Inventário de `PENDENTE-CONSUMIDOR` — nada é herdado (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/ apps/ tools/ mta.yaml` → cada hit listado aqui com a frente dona (em 2026-09-22: dois em `db/schema.cds`, `:79` IA-F5 e `:110` F5b — nenhum desta frente).
- [ ] Símbolo novo desta entrega sem consumidor: nenhum previsto — `producersOf` (fachada → `rule-attributes.js`), `ONBOARDING` (registry → `system-types.js`), `_setOnboarding`/`_setCatalog` (→ TC-ADP-10), `TIPOS`/`PRESENCAS`/`VALORES_BOOLEANOS`/`violacoesDoOnboarding` (internos), `projetar` do harness (→ TC-ADP-3), `RuleAttributeProducer` (→ `RuleAttribute.producers`), `onboarding.setup` do S4 (dado sem leitor, declarado no finding F1-setup — **não** é export). `node scripts/check-exports-sem-consumidor.js --diff HEAD` → sem saída.

### 10.1 Dívidas resolvidas/descartadas por este PROMPT

- [ ] **`DT-CTX-CONTRATO-ADAPTADOR-SEM-CASO-01`** e **`DT-CTX-ADAPTADORES-MECANISMO-SEM-CASO-01`** (CONSOLIDADA §32) fecham com prova: via **/close-dt**, uma de cada vez — Porta 1 = TC-ADP-15/16/17 no arquivo (`grep -n`), Porta 2 = `npm test` da ETAPA 9, Porta 3 = a varredura com `0 sobreviventes` e as mutações M-ADP-26/27 caindo (output colado). A dança: RESOLVIDA primeiro (seção **§60** desta entrega, ver abaixo), depois remoção — nunca tachar — das duas entradas na CONSOLIDADA (§32 passa de 5 para **3**) e das duas linhas na PENDENTES (`## 1. ✅ Acionável agora — 68 DTs` → **66**; recontar as três contagens do cabeçalho da CONSOLIDADA: 71 → **69**).
- [ ] **`DT-CTX-VOCABULARIO-POR-CONECTOR-01`** (CONSOLIDADA §27 `:748`; PENDENTES `:26`) fecha **em parte** (DT_GUIDE §4.3): na RESOLVIDA §60, o que fechou — contrato declarado do produtor (`type`/`presence`/`when` no descritor, V3/V5 na composição) e presença por adaptador publicada (`producers[]` em `listRuleAttributes`), com a prova (TC-ADP-11, elo 6); na CONSOLIDADA e na PENDENTES, a entrada **reescrita e reduzida ao resíduo real**, marcada `⚠️ PARCIAL`: fixtures de normalização/derivados e o enriquecimento do CF (`isSystemUser` — o mapper CF não o produz), encaminhados à E5 do master; o texto antigo não fica.
- [ ] `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`: seção `## §60 — E4b: metadados dos adaptadores de eventos (PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_METADADOS)` após a §59, com o marco de execução (sumário de 2 linhas; contagens da ETAPA 9; as 12 mutações + varredura; os elos do DEV com `DEPLOY_ISO`; os nove shas inalterados) e a tabela das três DTs (duas `Resolvida`, uma `Parcial`).
- [ ] Se `DT-GIT-PREREQ-E4A-COMPOSICAO` foi aberta na 0.1 e `git log -1 -- srv/connectors/registry.js` **ainda** não mostra commit: ela entra nos dois registries (seção §33 nova na CONSOLIDADA, prioridade Alta, gatilho = o commit do operador); se já mostra, fica só na tabela de findings como fechada no ato.

### 10.2 Dívidas novas residuais criadas por este PROMPT

- [ ] Só as que nasceram na tabela de findings (ETAPA 8 é a candidata). Cada uma em `DIVIDA_TECNICA_CONSOLIDADA.md` (seção §33 desta entrega, PROMPT de origem, arquivo, gatilho, prioridade) **e** na linha correspondente de `DIVIDAS_PENDENTES.md`, no mesmo ato; recontar.

### 10.3 Arquivamento do par — os dois arquivos (o PLAN era compartilhado; este é o último irmão)

- [ ] Master `PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md:237` (`**Desdobramento:**` da §4.4): reescrever como entrega executada — "✅ executada em AAAA-MM-DD — par em `done/PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md` / `done/PROMPT_…_COMPOSICAO.md` (E4a, 2026-09-22) / `done/PROMPT_…_METADADOS.md` (E4b)", cada um como link relativo a partir do master (`<link relativo para done/X.md>`); TC-MRA-13/14/15 provados; `listRuleAttributes` serve `type`/`producers` para a E3 (RF-RUL-05); catálogo de tipos v3 com `availability` derivada" — no formato das linhas `:194` e `:207` (E1 e E2).
- [ ] PLAN: `**Status:**` → `Executado` (data; os dois PROMPTs); mover **PLAN e PROMPT**:

  ```bash
  mv docs/work/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_METADADOS.md docs/work/done/
  mv docs/work/PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md docs/work/done/
  ```

- [ ] Reancorar links (o lint acusa o que faltar): neste PROMPT, `](PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md` fica (mesma pasta), `](done/PROMPT_…_COMPOSICAO.md` → `](PROMPT_…_COMPOSICAO.md`, `](../../api/`, `](../../architecture/` → `](../../api/`, `](../../architecture/`; no PLAN, `](PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md` → `](../PLAN_…MASTER.md`, `](done/…` → `](…`, `](anexos/` → `](../anexos/`, `](../../architecture/`, `](../../debt/`, `](../../process/` → `../../…`, e na linha `**Status:**` o link `done/PROMPT_…_COMPOSICAO.md` → `PROMPT_…_COMPOSICAO.md`; no irmão arquivado `done/PROMPT_…_COMPOSICAO.md`, `](../PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md` → `](PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md`; na CONSOLIDADA e na RESOLVIDA, `../work/PROMPT_…_METADADOS.md` → `../work/done/…` e `../work/PLAN_CTX_ADAPTADORES…` → `../work/done/…`; em `docs/architecture/adaptadores-de-eventos.md` o link já nasceu apontando para `done/`.
- [ ] `grep -rln "work/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_METADADOS\|work/PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS" docs/ srv/ test/ | grep -v "/done/"` — para cada hit, trocar pelo caminho em `done/`.
- [ ] `npm run gen:index` e `npm run lint:docs` → exit 0.
- [ ] DoD parcial (`DT-VALIDATION-RUNTIME-PENDING` ativa, dívida crítica bloqueando)? **NÃO mover** — nota no cabeçalho: `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`

### Validação da Etapa 10

- [ ] `grep -rn "PENDENTE-CONSUMIDOR(E4b)" db/ srv/ mtx/ apps/ tools/` → **0**
- [ ] `grep -r "DT-CTX-CONTRATO-ADAPTADOR-SEM-CASO-01\|DT-CTX-ADAPTADORES-MECANISMO-SEM-CASO-01" docs/debt/` → **0** ocorrências; `grep -c "DT-CTX-CONTRATO-ADAPTADOR-SEM-CASO-01" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥ 1; `grep -c "DT-CTX-ADAPTADORES-MECANISMO-SEM-CASO-01" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥ 1; `grep -c "DT-CTX-VOCABULARIO-POR-CONECTOR-01" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥ 1; `grep -n "^## §60" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → 1 linha
- [ ] `grep -n "DT-CTX-VOCABULARIO-POR-CONECTOR-01 ⚠️ PARCIAL" docs/debt/DIVIDAS_PENDENTES.md` → 1 linha, com o resíduo reescrito (fixtures de derivados/enriquecimento → E5); `grep -c "isSystemUser" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥ 1 na entrada reescrita
- [ ] As três contagens fecham: `grep -c "^### " docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` = acionáveis + aguardando + represadas (`grep -c "^| DT-" docs/debt/DIVIDAS_REPRESADAS.md` → 3) — e o `**Total:** N` do cabeçalho é esse número
- [ ] Para cada DT nova: `grep -n "DT-<ID>" docs/debt/DIVIDAS_PENDENTES.md` → 1 linha **e** `grep -n "DT-<ID>" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥ 1 linha
- [ ] `ls docs/work/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_METADADOS.md docs/work/PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md` → nenhum existe; `ls docs/work/done/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_METADADOS.md docs/work/done/PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md docs/work/done/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO.md` → presentes
- [ ] `grep -n "^\*\*Status:\*\*" docs/work/done/PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md` → `Executado`; `grep -n "E4b\|METADADOS" docs/work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md` → a linha `:237` reescrita
- [ ] `grep -rln "work/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_METADADOS\|work/PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS" docs/ | grep -v "/done/"` → 0 links quebrados

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador); régua: golden, shas, tabela medida, DEV antes | Baixa | somente leitura |
| 1 | `type`/`presence`/`when` nos 46 campos; `onboarding` nos três descritores (texto verbatim do JSON); índice | Média | `srv/connectors/adapters/**` |
| 2 | Contrato `1` completo: V3, V5 (+`type`), V6, `ONBOARDING`, `producersOf`; descritores sintéticos e a fixture cumprem o contrato | Alta | `compose.js`, `registry.js`, `gen-adapters-index.js`, `test-adapters.js`, `SYNTHETIC_BENCH/**` |
| 3 | `listAttributes` com `type` e `producers`; `RuleAttributeProducer`; a régua projeta; TC-VOC-7; OpenAPI | Média | `normalize.js`, `rule-attributes.js`, `service.cds`, harness, `test-rule-vocabulario.js` |
| 4 | `system-types.js` deriva de `ONBOARDING`; V-C1/2/3; catálogo v3.0.0; `test-system-types.js` | Alta | `srv/lib/system-types.js`, `srv/catalog/system-types.v1.json`, `test/lib/test-system-types.js` |
| 5 | TC-ADP-10/11/15/16/17, TC-ADP-5 ×12, ensaio com e3/e7; M-ADP-16..27 + varredura | Alta | `test/lib/**`, `test/_harness/**` |
| 6 | API 01/02/05, coleção, OpenAPI, `docs/architecture/adaptadores-de-eventos.md` | Média | `docs/**` |
| 7 | Deploy no DEV; elos 1, 2, 3, 6, 7 | Alta | — |
| 8 | Revisão adversarial da entrega | Média | os tocados |
| 9 | Validação consolidada | Baixa | somente execução |
| 10 | Sync de registries (2 DTs fechadas, 1 parcial) + arquivamento do PAR | Trivial | registries + master + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10. A ETAPA 3 e a 4 são independentes entre si (as duas dependem da 2); a 6 pode começar depois da 3 e da 4; nada mais é paralelo.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F0-commit | 0 | Info | **O pré-requisito entrou na main antes da execução.** `git log --oneline -1 -- srv/connectors/registry.js` → `f8c4b1c refactor: cada origem de eventos passa a viver em um diretório próprio`; `git status --short` → **0 linhas**. A ETAPA 0.1 previa o contrário (45 arquivos não rastreados em 2026-09-22) e mandava abrir `DT-GIT-PREREQ-E4A-COMPOSICAO` | Nenhum — `check-exports-sem-consumidor --diff HEAD` mede só esta entrega, e o `git diff` é separável | A dívida **não nasce**. As demais âncoras da 0.1 conferem: PLAN `Planejado`, irmão arquivado em `done/`, master `Planejado` com a §4.4 em `:235` |
| F0-ancoras | 0 | Info | Varredura automática das 58 declarações da ETAPA 0 contra a árvore: **58 conferidas, 0 divergentes** (os dois `exit 2` são os dois `ls` que a etapa exige que FALHEM — o irmão fora de `docs/work/` e a doc de arquitetura que ainda não existe). Régua: golden `OK — 3 adaptador(es), 85 registro(s), 0 divergência(s)`; shas do catálogo servido `d59aa09b5a257f81 2cd80dd48beb958b b404757d9b241893 48b8e525a32528d3`, iguais aos declarados; `FIELD_LISTS` = `AUDITLOG=26 S4_EVENTS=7 CF_EVENTS=13` com as 7 chaves de campo de sempre; os 9 arquivos que não mudam com sha anotado; `require('./srv/lib/system-types')` em **3 ms**; `node v24.14.1` | —  | — |
| F0-metadados | 0 | Info | **A tabela da ETAPA 1 foi re-medida contra o golden e bate campo a campo.** AUDITLOG: `eventType`/`category`/`isSystemUser` em 68/68 (os três `always`); `actorId` 65/68, `tenant` 40/68, `orgId`/`spaceId`/`appOrServiceId` 18/68, `success` 53/68 espalhados por TODAS as categorias (os seis condicionais sem condição de categoria); os 11 derivados de configuração e os 6 de segurança **só** nas suas categorias. S4: os 5 condicionais só em `push.cloudevent`. CF: `cfEventType`/`targetGuid`/`targetType`/`targetName` só em `cf.audit`, o resto em 7/7 | É o que impede o metadado de mentir — e o que TC-ADP-11 vai reproduzir | — |
| F0-dev | 0 | Info | **Régua no DEV, com sessão autenticada** (`admin@test.com`, zid `90ea880a-45db-4c36-a2c9-59634e2e9715`, 4 escopos do produto): (a) `listSystemTypes(en)` = 6 tipos e **idêntico** ao `listTypes('en')` do working tree, gravado em `<rascunho>/listSystemTypes.antes.json`; (b) `listRuleAttributes(en)` = **40 entradas** com as seis chaves de hoje e **idêntico** ao `listAttributes('en')` local, gravado em `<rascunho>/listRuleAttributes.antes.json`; (c) a mesma function pela rota do app (`/ctx-rules/odata/v4/main/listRuleAttributes()` no approuter do assinante) → 200 com os **mesmos 40 rótulos**, e sem sessão a rota **não** devolve dados; `$metadata` ainda sem `RuleAttributeProducer` (esperado) | É a régua que a ETAPA 7 reproduz depois do deploy | O token não foi gravado; a senha entrou só por variável de ambiente |
| F0-sessao | 0 | Baixa | **O módulo de sessão do rascunho precisou de dois consertos antes de autenticar.** (a) A varredura por texto do `cf env` casava a `url` de um binding com o `clientid` de outro (o `VCAP_SERVICES` do serviço tem 2 instâncias de XSUAA e um bloco `uaa` dentro do `auditlog`), e o XSUAA respondia `invalid_client`; passou a parsear o JSON balanceando chaves e a escolher a instância com o par completo. (b) Com `client_id`/`client_secret` no CORPO o XSUAA deste tenant recusa: o cliente autentica por **Basic** | Instrumento meu, não do produto — mas `invalid_client` lido como "senha do usuário errada" mandaria pedir credencial nova ao operador sem necessidade | Corrigido no rascunho; a leitura continua em memória e nada de credencial foi gravado |
| F1-ip | 1 | Média | **A tabela do PROMPT tipava `ip` como `text`; o correto é `identifier`.** Achado por verificação adversarial da tabela ANTES de escrevê-la (3 julgadores + céticos independentes por divergência). O argumento que decidiu: na MESMA função `deriveSecurityEvent`, `secOrigin` (exemplo `accounts.sap.com`, um nome de host) já era `identifier` — tipar o hostname como identificador e o IP como texto daria dois tipos à mesma natureza de valor, conforme a grafia. Um endereço IP é código de forma fixa, comparado por igualdade ou prefixo; `text` é reservado a texto livre ou valor sem forma fixa | O metadado servido orienta operador e exemplo no editor de regras (E3); publicar `text` para um IP sugeriria `contém`/regex onde a comparação natural é por igualdade | Corrigido na tabela do PROMPT (`:170`) e na linha de totais (`:191`): `identifier` 37→**38**, `text` 4→**3**. Medido depois de aplicar: `{identifier:38, boolean:2, json:3, text:3}` = 46. A mesma rodada **refutou** a contestação a `principalRef`: o golden mostra 6 valores, entre eles `IdentityProvider{...}` e `...` — valor sem forma fixa, `text` é o certo |
| F1-setup | 1 | Info | **O `_setup` da origem push foi para o descritor como `setup` e continua sem leitor.** `grep -rn "_setup" srv/ scripts/ test/ --include=*.js` → sem saída antes e depois: `listTypes` nunca o serviu. Ele sai do JSON porque a regra nova proíbe texto em entrada implementada (V-C1), e vai para o dono da origem | Nenhum hoje; é conteúdo de onboarding do regime push esperando quem o mostre | Servi-lo é decisão da frente de onboarding, não desta entrega. V6 confere que ele está nos dois idiomas |
| F1-verbatim | 1 | Info | **O texto de onboarding não foi redigitado: foi copiado do próprio JSON por script** (`JSON.stringify` do objeto lido do catálogo), que é o que garante "verbatim e na mesma ordem de chaves" — a prova da troca de sede é `listTypes` byte a byte igual, e ela compara texto serializado. O script **aborta** se as entradas de uma identidade divergirem entre si: medido `CF_EVENTS: 3 entrada(s) idêntica(s)`, `AUDITLOG`/`S4_EVENTS` 1 cada. Receitas: 5 chaves no AUDITLOG, 11 no CF, `null` no S4 | — | — |
| F1-medido | 1 | Info | Fechamento da etapa: **46 campos, 46 com metadado, 7 `always`, 17 `when`**; tipos `{identifier:38, boolean:2, json:3, text:3}`; receita do AUDITLOG com `Type,Authentication,URL,MAV.connectorType,_hint` na ordem do JSON; `gen-adapters-index --check` exit 0; golden `85 registro(s), 0 divergência(s)`; `test-adapters` 9 casos e `test-adapters-ensaio` 2 casos, verdes | — | — |
| F2-recusas | 2 | Info | **O contrato `1` ficou completo e as recusas novas mordem.** `v.push(` em `compose.js` passou de **21 para 37** (`violations.push(` continua 4) — as regras acrescentadas são `type` fora do vocabulário, `presence` fora do vocabulário, `boolean` sem `values ['true','false']`, `when.category` ausente/vazio, `when` com `presence: 'always'`, `when` apontando categoria alheia, e as 9 de `onboarding`. Medido numa chamada só, com um descritor mutado em quatro pontos: `ADAPTER_COMPOSITION_INVALID · 4 violação(ões)` nomeando `presence "sometimes"`, `when.category 'outra.cat' não é categoria deste adaptador`, `onboarding ausente` e — de brinde — `identity "X" fora do padrão` | — | — |
| F2-nome | 2 | Baixa | A função auxiliar do bloco de onboarding chama-se `violacoesDoOnboarding`, não `violacoesDeOnboarding` como o PROMPT a batizou — a crase certa em português é "do", e o par dela no arquivo é `violacoesDoDescritor` | Nenhum; a validação estática contava o nome errado | PROMPT ajustado nas 6 menções; `grep -c "^function violacoesDoOnboarding"` → 1 |
| F2-carga | 2 | Baixa | **O `require` frio do registry passa de 400 ms nesta máquina — e já passava ANTES desta entrega.** Medido: 6 execuções com a entrega dão 355–544 ms; as mesmas 3 execuções com o working tree guardado (`git stash`, HEAD `f8c4b1c`) dão 422–623 ms. A decomposição mostra de quem é o tempo: `@sap-cloud-sdk/http-client` **232–247 ms** (estável, e esta entrega não o toca), `@sap/cds` 14–18 ms, e a composição em si, com as duas dependências já carregadas, **17–27 ms** | O teto de 400 ms do PLAN R4 mediria a máquina e a dependência, não a entrega — e reprovaria código correto | A validação da ETAPA 2 passou a medir o custo PRÓPRIO da composição (< 100 ms, medido 17–27). O teto absoluto do PLAN R4 continua na ETAPA 9, sobre os consumidores: `require('./srv/lib/rule-attributes')` medido em **352–374 ms**, dentro do teto |
| F2-sinteticos | 2 | Info | Os três descritores sintéticos passaram a cumprir o contrato completo no mesmo ato em que ele ficou mais estrito — o do `selfTest` do gerador, o `descritor`/`plantar` da suíte e a fixture `SYNTHETIC_BENCH`. O `synthField` da bancada virou `presence: 'always'` com `pick` de valor de reserva (`String(raw.field ?? 'sem-valor')`), porque `always` exige `pick` sem ramo ausente. `descritor(identity, over)` ganhou o merge do bloco novo, com `over.onboarding === null` preservado para o caso que testa a ausência | — | Medido: `gen-adapters-index --check` exit 0 com o self-test de 4 mutações e 2 controles; `test-adapters` 9 casos e `test-adapters-ensaio` 2 casos verdes; golden `85 registro(s), 0 divergência(s)` |
| F3-shape | 3 | Média | **O caso que congela o shape publicado acusou as duas chaves novas — e é o que ele existe para fazer.** `TC-VOC-10` (`test-rule-vocabulario.js:315`) compara `Object.keys(a).sort()` de CADA entrada com uma lista literal, com o comentário "campo novo na projeção aparece neste diff, nunca por acidente". Saiu vermelho com `a projeção de 'eventType' mudou de shape` | Nenhum — o caso pegou o que devia pegar, no momento em que devia | Lista atualizada para as 8 chaves, o comentário explica por que as duas entraram (a autoria escolhe operador pela natureza do valor e filtra o picker por origem), e o caso ganhou duas asserções: `type` não-vazio e `producers` com ≥ 1 entrada — sem elas a lista de chaves passaria verde com os metadados saindo vazios |
| F3-edmx | 3 | Baixa | `npx cds compile srv/ --to edmx` sem `--service` devolve **0 bytes** neste modelo (são dois serviços). A validação da ETAPA 3 usava o comando sem seletor e mediria o vácuo | Uma validação que passa contando zero é pior que ausente | Conferido com `--service MainService`: `ComplexType Name="RuleAttributeProducer"` × 1 e `<Property Name="producers" Type="Collection(MainService.RuleAttributeProducer)" Nullable="true"/>`. Validação do PROMPT corrigida |
| F3-medido | 3 | Info | Fechamento da etapa: `listAttributes('en')` com as chaves `key,label,description,example,values,personalData,type,producers`, **40 entradas**, e a projeção às seis antigas com sha `d59aa09b5a257f81` (`pt`: `2cd80dd48beb958b`) — os mesmos da ETAPA 0.4; `eventType`, `category` e `actorId` com **3 produtores**, as demais com 1; `gen-openapi --check` exit 0 com `RuleAttributeProducer` × 3 no contrato; `cds compile --to json` exit 0; golden `85 registro(s), 0 divergência(s)`; nove suítes do vocabulário verdes | — | — |
| F4-sede | 4 | Info | **A troca de sede não mudou um byte do que se serve — e é essa a prova.** O arquivo do catálogo perdeu **8,3 KB** (de ~19 KB para 10.684 bytes): as 5 entradas de origem implementada viraram `{ "connectorType": "X" }` e as 5 de roadmap ficaram intactas (`BTP_GLOBAL_ACCOUNT/CENTRAL_AUDITLOG`, `IAS/IAS_AUDITLOG`, `IAS/IAS_CHANGELOG`, `CPI/CPI_AUDITLOG`, `CPI/CPI_MPL`). Medido depois: `listTypes('en')` = `b404757d9b241893` e `listTypes('pt')` = `48b8e525a32528d3`, **os mesmos shas da ETAPA 0.4**; golden `85 registro(s), 0 divergência(s)`; `availableConnectorTypes()` = `AUDITLOG,CF_EVENTS,S4_EVENTS`; `assertCatalogConsistent(implementados)` = 0 violações e `assertCatalogConsistent([])` = **5**, todas `promessa sem conector`; `assertCatalogTranslated()` = 0 | — | A redução foi feita por script a partir do conjunto de identidades COMPOSTAS lido do registry, não de uma lista digitada — arquivo e produto não podem divergir por engano de digitação |
| F4-carga | 4 | Baixa | **`system-types.js` passou de 3 ms para ~400 ms num `require` frio isolado**, porque agora carrega o registry (e com ele o CAP e o SDK). É consequência direta da decisão do PLAN §4.8 de derivar a oferta da composição, e não um efeito colateral | Nenhum em produção nem na suíte: medido, o custo MARGINAL do módulo depois de `rule-attributes` já carregado é de **0–1 ms**, e é assim que o serviço o carrega | A medição que o PLAN R4 especifica — os dois consumidores no mesmo processo — dá **219–256 ms** em 5 execuções, dentro do teto de 400. O número isolado é o do SDK, medido em F2-carga |
| F4-m0 | 4 | Info | A mutação que o cabeçalho de `test-system-types.js` declara mudou de forma junto com o invariante: era "marcar uma entrada `planned` como `available`", virou "escrever `\"availability\": \"available\"` numa entrada implementada" — que é o que o catálogo v3 proíbe. O caso que prova a não-vacuidade também mudou de mensagem esperada (`/available.*não há conector implementado/` → `/promessa sem conector/`), porque com registry vazio a entrada implementada perde o descritor e o arquivo não escreve disponibilidade nenhuma | — | Medido: `test-system-types.js` → `OK — nenhum caso falhou.`; os casos de guia/receita por regime (`:90-111`) passaram sem edição, agora lendo do descritor |
| F5-varredura | 5 | **Alta** | **A varredura de neutralização do compositor saiu com 0 sobreviventes — era 7 de 12.** Cada recusa de uma linha foi anulada isoladamente (`v.push(` → `void (`) e a suíte rodou: **20 recusas testadas, 20 morreram, 0 sobreviveram**, sha do arquivo revertido ao fim. É o critério de aceite da `DT-CTX-CONTRATO-ADAPTADOR-SEM-CASO-01`, que a revisão da E4a abriu medindo o contrário | Antes, sete regras do contrato podiam ser apagadas com a suíte verde | `TC-ADP-15` percorre **39 regras** numa tabela — uma por recusa de `violacoesDoDescritor` e de `violacoesDoOnboarding` —, exige que a composição RECUSE e que alguma violação contenha o trecho que nomeia a regra, e tem piso ligado ao código: `REGRAS.length >= (v.push do compose.js) - 2`, medido `39 >= 35` |
| F5-bateria | 5 | Info | **Prova por mutação: 12 mutações, 12 mortas, 12 shas revertidos** — `M-ADP-16`→TC-ADP-5, `M-ADP-17`→TC-ADP-10, `M-ADP-18`→TC-ADP-11, `M-ADP-19`→TC-ADP-11, `M-ADP-20`→TC-ADP-11, `M-ADP-21`→TC-ADP-15, `M-ADP-22`→TC-ADP-15, `M-ADP-23`→TC-ADP-11, `M-ADP-24`→TC-ADP-11, `M-ADP-25`→TC-ADP-3, `M-ADP-26`→TC-ADP-16, `M-ADP-27`→TC-ADP-17 | — | Exit capturado antes de qualquer pipe; as quatro que tocam adaptador regeraram o índice na ida e na volta; sha de cada arquivo conferido antes da mutação e depois da reversão |
| F5-mutacao-vazia | 5 | Média | **Uma das doze mutações nasceria vazia, e foi re-especificada antes de rodar.** Como o PROMPT a escreveu — o catálogo preferindo o nome do arquivo ao do descritor — ela não mudaria nada: no catálogo v3 a entrada de origem implementada não tem nome nenhum, então o operador de coalescência cairia no descritor e a saída seria idêntica | Mutação que não morde é prova que não prova, e ficaria na tabela dando impressão de cobertura. É a mesma armadilha que a revisão da entrega irmã mediu na bateria dela | Re-especificada para o mecanismo que realmente sustenta o caso: a disponibilidade deixa de ser derivada e passa a vir do arquivo, que no v3 não a escreve — a entrada sai sem disponibilidade e o catálogo servido diverge do golden. Medido: CAIU TC-ADP-3 |
| F5-eol | 5 | Média | **Meu próprio instrumento converteu a árvore inteira para CRLF.** Para medir a carga do registry contra o estado anterior (finding F2-carga) usei `git stash` + `git stash pop`; com `core.autocrlf=true` e sem `.gitattributes`, o `pop` re-materializou cada arquivo rastreado pelo filtro do git. Medido depois: os 9 arquivos da entrega com CRLF em 100% das linhas. As quatro mutações de âncora multi-linha falharam com `TRECHO NÃO ENCONTRADO` — o sintoma pelo qual isto foi descoberto | Nenhum no produto: o `--check` do índice continuou verde porque a E4a passou a guardar hash de CONTEÚDO, não dos bytes (finding F9-autocrlf daquela entrega — a decisão pagou-se aqui). O git normaliza na gravação, então o conteúdo commitado não muda | O script de mutação passou a casar sobre o conteúdo normalizado e devolver o fim de linha do arquivo, o que mantém a reversão byte a byte (conferida por sha). A árvore fica como está: normalizar EOL no repositório continua sendo decisão do operador, e esta entrega não a toma por ele |
| F5-guarda-onboarding | 5 | Média | **A guarda de superfície sem leitor acusou as três origens** — `'onboarding' é exportado e nenhum módulo que importa este arquivo o cita`. Está certa: a isenção dos artefatos de adaptador vale por NOME, e a lista de chaves do contrato era a da E4a | Sem o ajuste, `npm run lint` reprovaria a entrega inteira por três falsos positivos — o tipo de ruído que ensina a equipe a ignorar a guarda | `'onboarding'` entrou em `CONTRATO_DO_ADAPTADOR` com o porquê ao lado (o compositor o exige e o recusa incompleto; quem o lê é o catálogo de tipos, pelo mapa que a composição deriva). E ganhou **caso próprio de self-test**: sem ele, tirar o nome da lista passaria em silêncio — provado, o self-test sai vermelho nomeando o caso. Self-test: 13 mutações / **15** controles negativos |
| F5-temp | 5 | Info | Dois diretórios `mav-adapters-boot-*` estavam retidos em `%TEMP%`, com data de **13:18** — são da execução da E4a, não desta (agora são 17:28). Esta entrega não retém nada: rodei o ensaio com e sem `DEBUG=y` e nenhum temporário novo ficou | — | Resíduo da entrega anterior; apagá-los é limpeza de máquina, não de produto |
| F5-medido | 5 | Info | Fechamento da etapa: `test-adapters.js` → **`OK — 14 caso(s)`** (9 + TC-ADP-10/11/15/16/17); `test-adapters-ensaio.js` → `OK — 2 caso(s)`, com e sem `DEBUG=y`; `check-harness` → `78 suíte(s): todas fecham`; `check-exports-sem-consumidor` → OK; `test-guardas-do-repo` → OK. O ensaio ganhou as duas evidências que faltavam: a chave nova publicada com natureza e produtor (`synthFieldProducers` = `[{SYNTHETIC_BENCH, always, []}]`, `eventTypeProdutores` = 4) e a origem **ofertada** sob o tipo aberto com texto do descritor — a oferta entrou como DADO no catálogo da cópia, que passou a ser a segunda exceção da conferência de hashes, ao lado do índice | — | — |
| F6-link-done | 6 | Baixa | **A instrução do PROMPT deixava o lint vermelho.** A §6.5 mandava escrever o link da doc de arquitetura para o PLAN "já apontando para `../work/done/`" — mas o PLAN só se move na ETAPA 10, e `lint-doc-links` roda na validação DESTA etapa. Medido: `FAIL — 1 link(s) quebrado(s)`, `docs/architecture/adaptadores-de-eventos.md:116 — ../work/done/PLAN_… (alvo inexistente)` | A etapa não fecharia verde, e a única saída seria adiar a validação — que é como uma cadeia de lint passa a ser ignorada | O link aponta para o lugar de hoje (`../work/`). A ETAPA 10.3 já prevê a reancoragem por `grep -rln "work/PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS" docs/`, que encontra este arquivo |
| F6-enumeracao | 6 | Baixa | **O verificador de PROMPTs acusou a minha própria linha de findings**, dizendo que ela prometia uma dúzia de mutações e enumerava uma a mais. A linha citava, na coluna de correção, o id de uma armadilha da entrega anterior — e a regra conta ids na MESMA linha, de propósito | Nenhum no produto; mas uma tabela que promete 12 e lista 13 é exatamente o defeito que a regra existe para pegar | A linha foi dividida em duas: `F5-bateria` com as 12, e `F5-mutacao-vazia` com a re-especificação. `check-prompt-validacoes` → OK |
| F6-http-30 | 6 | Baixa | **Texto que mentia desde a F4d**: o comentário da segunda requisição de `listRuleAttributes` na coleção dizia "30 entradas: 26 do AUDITLOG + 4 exclusivas da porta push" — o CF acrescentou 10 e o catálogo tem 40 desde então | Quem usasse a coleção para conferir o catálogo contaria 40 e acharia que algo estava errado | Corrigido para "40 entradas: 26 do AUDITLOG, 4 exclusivas da porta push e 10 exclusivas do CF", medido contra `listAttributes('en').length` |
| F6-medido | 6 | Info | Fechamento da etapa: `docs/architecture/adaptadores-de-eventos.md` criado (10.900 bytes, 6 seções — layout, contrato V1–V7, alcance e categoria, o caminho de uma origem nova, as duas provas, referências), indexado pelo `gen:index` e citado pelo docblock do `registry.js` e pela doc de ingestão; `producers` documentado em API 01 (5 menções, com a tabela de naturezas e dois exemplos de resposta), 02 §5 (tabela com Tipo e Sempre, completa com os 17 derivados) e na coleção (resposta de exemplo); API 05 §2 com a disponibilidade derivada e as três formas de mentir. `npm run lint:docs` → **exit 0** (3.573 links válidos em 274 arquivos; 129 validações de PROMPT conferíveis; OpenAPI em dia) | — | — |
| F7-cadeia | 7 | Info | **Cadeia no DEV, deploy às 2026-09-22T20:48:21Z.** Elo 1: `build.log` com `[adapters] índice OK — 3 adaptador(es)` antes do `cds build` e `[adapters] pacote OK — gen/srv ≡ índice (3 adaptador(es))` depois, exit 0, `resources.tgz: 8393 bytes`. Elo 2: `[adapters] composição: AUDITLOG, S4_EVENTS, CF_EVENTS (contrato 1)` no boot de **mav-ctx-srv** (20:45:43.733Z) e de **mav-ctx-worker** (20:47:55Z), os dois dentro da janela do deploy; instância `#0 running` nos dois. Elo 3: `listSystemTypes(en)` **byte a byte igual** ao gravado antes do deploy e `pt` idêntico ao local, com as 5 entradas disponíveis trazendo nome e receita do descritor. Elo 6: `listRuleAttributes(en)` com **40 entradas**, as seis chaves antigas byte a byte iguais ao gravado, `type` em 40/40 (`{identifier:32, boolean:2, json:3, text:3}` — 32 e não 38 porque o catálogo deduplica as três chaves compartilhadas), `eventType` com 3 produtores, `objectType` com `categories: ["audit.configuration"]`, `synthField` ausente. `$metadata` com `RuleAttributeProducer` e a propriedade `producers`. Elo 7: a MESMA function pela rota do app (`/ctx-rules/odata/v4/main/listRuleAttributes()` no approuter do assinante) → 200 com os 40 rótulos idênticos aos gravados e `type`/`producers` em 40/40; sem sessão a rota não devolve dados | — | Token nunca gravado; a senha entrou só por variável de ambiente e não está em arquivo nenhum do rascunho (conferido: as três ocorrências de `clientsecret` são NOMES de campo em texto de instrução, não valores) |
| F7-agente-mutou | 7 | **Alta** | **Um agente da revisão adversarial que eu rodei em segundo plano mutou o código de produção durante a validação, e não reverteu.** Medido: `compose.js` encolheu 11 bytes às 20:48:43Z, e o `diff` contra a cópia empacotada mostrou UMA linha trocada — `producersOf` devolvendo `presence: 'always'` fixo em vez de `f.presence`. É a lente 3 do PROMPT ("se `producersOf` devolvesse presence errado, algum caso cai?") executada como experimento na árvore viva. O agente reverteu sozinho minutos depois, o que tornou o sintoma intermitente: **os dois `gen-adapters-index --check` que falharam com `compose.js: hash divergente` eram isso**, e o primeiro chegou a derrubar um `npm run build` | O deploy escapou por ordem de relógio: o `mbt build` empacotou às 20:42Z e a mutação entrou às 20:48Z — conferido depois, os **100 arquivos** de `srv/` batem byte a byte com a cópia empacotada, e o artefato deployado é o código de hoje. Se a ordem fosse outra, teria ido para o DEV | Workflow **parado** (`TaskStop`); árvore conferida arquivo a arquivo contra `gen/srv` → 0 divergentes; índice OK. A revisão da ETAPA 8 foi re-executada com agentes **somente leitura**. A guarda do índice foi o que pegou — hash de artefato existe exatamente para isto |
| F7-lacuna-alcance | 7 | **Alta** | **A mutação acidental revelou uma lacuna real: `producersOf` podia publicar o alcance errado e a suíte passava.** Reproduzida com disciplina como `M-ADP-28` (sha antes/depois conferido): com `presence: 'always'` fixo, `test-adapters.js` saía **exit 0**. A razão: todas as asserções de `presence` em TC-ADP-11 eram sobre `eventType`, `category` e `actorId` — e as três primeiras são `always` de verdade, então o carimbo fixo não as contradizia | O catálogo publicaria "aparece em todo evento" para 37 chaves condicionais. Na autoria, é a diferença entre oferecer um atributo como confiável e como "pode não vir" — e nenhum caso reclamaria | TC-ADP-11 ganhou a volta que faltava: para CADA uma das 40 entradas, o par `origem:alcance` publicado é comparado com o que os descritores declaram, mais um piso de ≥ 30 chaves condicionais para garantir que os dois valores são exercitados. Medido: `M-ADP-28` → **CAIU TC-ADP-11**; as 12 da bateria continuam caindo; suíte `OK — 14 caso(s)` |
| F7-build-transitorio | 7 | Baixa | O primeiro `npm run build` desta etapa falhou em `gen-adapters-index --check` com `compose.js: hash divergente`, e o `--check` isolado passou 3× em seguida — sintoma que parecia flutuação de sistema de arquivos nesta árvore sincronizada em nuvem (a mesma que já fez `fs.cpSync` abortar, pitfall §7.7) | Perseguir a causa errada custa tempo e, pior, ensina a tratar a guarda como ruído | A causa real era F7-agente-mutou. Fica o registro de que a hipótese ambiental estava errada: **a guarda não flutuou, o arquivo mudou mesmo** — e antes de culpar o ambiente vale medir o conteúdo, que foi o que resolveu |
| F8-revisao | 8 | Info | **Revisão adversarial somente leitura: 60 agentes, 6 lentes, 3 céticos independentes por achado (maioria decide).** Resultado: **1 achado confirmado** e o resto refutado. As refutações foram boas — a maioria por ESCOPO (texto pré-existente que a entrega não tocou, provado por `git show HEAD:` e até por leitura de um `.mtar` anterior à entrega) e algumas por mérito (o "como falha" não acontecia porque outra guarda pegava). Os agentes rodaram como `Explore`, e a árvore foi conferida antes e depois: **522 arquivos, 0 mudados** | — | As lentes 1 (metadado que mente), 2 (sede dupla), 3 (contrato sem defesa), 5 (consumidor esquecido) e 6 (documento × código) saíram **limpas** depois da refutação |
| F8-lint-packaged | 8 | Média | **A doc de arquitetura que escrevi hoje prometia uma verificação que o lint não faz.** A tabela "o que recusa o descuido" dizia, na linha do Lint, "as duas conferências acima" — e as duas linhas acima são a conferência da fonte e a do PACOTE. Medido: `--packaged` aparece **0 vezes** em `lint:guardas` e **1 vez** em `build`; ele compara o que o `cds build` copiou, e antes de compilar não há o que ler. Os três céticos confirmaram | Quem lesse a tabela rodaria `npm run lint`, veria verde e concluiria que o pacote foi conferido — e pacote divergente do índice é justamente o que produz varredura falhando com `connector_not_available` em produção | A linha passou a dizer o que o lint roda de fato (a conferência da fonte e a guarda de identidade), com a razão de a do pacote não caber ali |
| F8-agente-leitura | 8 | Info | **A revisão foi re-executada do zero com agentes somente leitura**, depois de a primeira ter mutado o produto (F7-agente-mutou). Três mudanças: tipo de agente `Explore`, uma regra de ouro no topo de cada prompt proibindo qualquer alteração e mandando RACIOCINAR sobre "e se X mudasse" em vez de executar, e uma impressão digital de **522 arquivos** tirada antes e conferida depois | — | Medido: 0 arquivos mudados pelos 60 agentes. Fica como receita: revisão adversarial roda em agente de leitura, e a prova de que rodou é a impressão digital, não a promessa |
| F9-consolidada | 9 | Info | **Validação consolidada, tudo verde numa passada.** `npm test` → **78 suíte(s): 77 pass, 0 fail, 1 skip** (129,4 s), a mesma contagem da linha de base — os cinco casos novos e o ensaio ampliado entraram em arquivos que já existiam. `npm run lint` → exit 0 (13 guardas); `npm run lint:docs` → exit 0; `check-exports-sem-consumidor --diff HEAD` → sem acusação (577 exports, 32 arquivos tocados); `check-autoprova` → OK. `npm run build` → exit 0 com `[adapters] índice OK — 3 adaptador(es)` antes do `cds build` e `[adapters] pacote OK — gen/srv ≡ índice` depois, `resources.tgz: 8390 bytes` | — | — |
| F9-intocados | 9 | Info | **Os nove arquivos que esta entrega não edita continuam nos bytes do HEAD** — `git status --short` deles não devolve nada, o que é prova mais forte que a comparação de sha (e cobre os três que a ETAPA 0.4 não chegou a anotar). Os seis com valor gravado batem: `45a0c4097991954f`, `46c7ed2efccff71d`, `dad0147a3f4a1211`, `ad36a8a9e0f25f96`, `7a13f4adcfd56816`, `57ddcb38c605b41b` | — | — |
| F9-golden-regua | 9 | Info | **O golden continua sendo régua, não espelho**: `--conferir` → `OK — 3 adaptador(es), 85 registro(s), 0 divergência(s)`, e os quatro arquivos com `mtime` de **12:59** — gravados pela entrega irmã, antes de qualquer linha desta. A comparação do catálogo projeta o vivo às seis chaves que o golden guarda; as duas novas são conferidas por TC-ADP-11 contra o mesmo golden | — | — |
| F9-carga | 9 | Info | Carga dos dois consumidores no mesmo processo, que é o teto do PLAN R4: **249 / 274 / 300 ms** em três execuções, dentro dos 400. `grep -rl SYNTHETIC_BENCH srv/ scripts/ docs/api docs/architecture` → vazio: a bancada não vazou para o produto | — | — |
| F10-registries | 10 | Info | **Dança dos registries completa.** RESOLVIDA primeiro: seção **§60** com o marco da execução e a tabela das três DTs. Só então a remoção — nunca o tachado — das duas fechadas na CONSOLIDADA (§32 de 5 para **3**) e na PENDENTES, e a reescrita da parcial reduzida ao resíduo real. As três contagens fecham: **corpo 69 = acionáveis 66 + decisão 0 + represadas 3**, e o cabeçalho foi recontado junto | — | Nenhuma DT nova: o único achado confirmado da revisão foi corrigido na hora, e os demais foram refutados |
| F10-apagador | 10 | Média | **Meu primeiro apagador de blocos comeu blocos vizinhos**: o corpo da CONSOLIDADA caiu de 71 para **57** em vez de 69, e o §32 ficou com zero entradas. Causa: a busca pelo separador de fim usava `
---
` num arquivo CRLF — a mesma classe do finding F5-eol. E o `replace` do cabeçalho, aplicado linha a linha, trocou também a contagem de OUTRA seção que tinha o mesmo número | Registry corrompido em silêncio é como uma dívida desaparece sem ser resolvida — exatamente o que a conferência das três contagens existe para impedir | Os dois arquivos foram **restaurados do HEAD** e a dança refeita por LINHA, imune a fim de linha, com o bloco delimitado pelo primeiro separador depois do título. A contagem da outra seção foi devolvida ao valor do HEAD, e a conferência final compara a tabela de índice inteira com a do HEAD: **só o §32 difere** |
| F10-arquivamento | 10 | Info | **Par arquivado — este é o último irmão do PLAN compartilhado.** PLAN com `Status: Executado`, os dois em `docs/work/done/`, e **22 links reancorados**: 10 no PROMPT, 10 no PLAN, 1 no irmão já arquivado (que apontava para o PLAN um nível acima) e 1 na doc de arquitetura. No master, a linha de desdobramento da §4.4 e a linha do E4 na tabela de estado passaram a dizer executada, com os dois PROMPTs nomeados. `grep` por quem ainda aponte para o par fora de `done/` → vazio; `npm run lint:docs` → exit 0 | — | A armadilha do agente que escreve foi registrada em `docs/standards/pitfalls.md` §7.8 — conhecimento novo vai para o catálogo, não para a memória da sessão |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| *(nenhuma)* | — | **Esta entrega não abriu dívida nova.** O único achado confirmado pela revisão adversarial — a doc de arquitetura prometendo que o lint confere o pacote — foi corrigido na própria ETAPA 8, e os demais foram refutados (a maioria por escopo: texto pré-existente que a entrega não tocou). As duas dívidas de cobertura que a revisão da entrega irmã abriu **fecharam aqui**, com a varredura de neutralização em 0 sobreviventes e os dois casos novos; a de vocabulário por conector fechou **em parte**, reduzida ao enriquecimento que falta no mapper do CF | — | — |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> Manter somente em entrega CRÍTICA (persistência transacional, workers, máquina de estados, isolamento de tenant, contrato entre serviços). NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO — a composição (agora com V3/V5/V6) é pré-condição do boot de `mav-ctx-srv` e de `mav-ctx-worker`; `listRuleAttributes` e `listSystemTypes` são lidos por dois apps do shell.

### Resumo de mudanças (3-5 bullets, factual)

- Os 46 campos dos três adaptadores carregam `type`, `presence` e, em 17 do AUDITLOG, `when.category`; os três descritores carregam `onboarding` (textos e receita que estavam no JSON do catálogo).
- `compose.js` exige `type`/`presence`/`onboarding` (V3, V5, V6) e deriva `ONBOARDING` e `producersOf`; `listAttributes` publica `type` e `producers[]`; `RuleAttributeProducer` no CDS.
- `system-types.js` deriva `availability`, textos e receita do descritor; o JSON v3.0.0 reduz as origens implementadas a `{ "connectorType" }` e só escreve `planned`.
- Suíte: TC-ADP-10/11/15/16/17, TC-ADP-5 com 12 variações, ensaio com as evidências 3 e 7; 12 mutações + varredura de neutralização.
- Docs: API 01/02/05, coleção, OpenAPI, `docs/architecture/adaptadores-de-eventos.md`.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Log de boot | `[adapters] composição: …` (`srv/connectors/registry.js:73`) | `AUDITLOG, S4_EVENTS, CF_EVENTS (contrato 1)` nos dois processos | `cf logs mav-ctx-srv --recent \| grep "\[adapters\]"`; idem worker |
| Function OData | `listRuleAttributes` (`srv/service.js:3270`) | 40 entradas; `type` em todas; `eventType.producers.length === 3`; `objectType.producers[0].categories === ['audit.configuration']` | `GET …/main/listRuleAttributes()` |
| Function OData | `listSystemTypes` (`srv/service.js:3246`) | `deepStrictEqual` ao JSON gravado antes do deploy; `availability: 'available'` nas 5 entradas com descritor | `GET …/main/listSystemTypes()` |
| Verificação estrutural | `assertCatalogConsistent` (`srv/lib/system-types.js`) | `[]` com os implementados reais; 5 violações `promessa sem conector` com `[]` | `node -e` local (ETAPA 4) |
| Função pura | `producersOf('eventType')` (`compose.js`) | 3 produtores, `always`, `categories: []` | `node -e "console.log(JSON.stringify(require('./srv/connectors/registry').producersOf('eventType')))"` |
| `$metadata` | `RuleAttributeProducer`, `RuleAttribute.producers`, `RuleAttribute.type` | presentes | `GET …/main/$metadata \| grep -c RuleAttributeProducer` → ≥ 1 |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| — | nenhuma controla fluxo nesta entrega | — | — |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| `mav-ctx-srv`/`worker` não sobem; `ADAPTER_COMPOSITION_INVALID` no log listando `type`/`presence`/`onboarding` | um descritor real não cumpre V3/V6 no pacote (ETAPA 1 incompleta ou índice defasado) |
| `listSystemTypes` devolve `name: null` ou `destinationRecipe: null` numa origem implementada | `listTypes` não achou o descritor em `ONBOARDING` (identidade ≠ `connectorType` do JSON) |
| Assistente de onboarding sem fontes clicáveis | `availability` derivada não saiu como a string `available` (`Wizard.controller.js:1123` compara por igualdade) |
| `listRuleAttributes` sem `producers` no corpo, mas presente no `node -e` local | `service.cds` não chegou ao pacote (`cds build`) ou `$metadata` antigo em cache do app |
| Picker do `ctx-rules` com rótulos diferentes | a ordem/rótulos das seis chaves antigas mudou — TC-ADP-3 teria acusado; artefato deployado ≠ buildado |
| `TC-F7-15a` acusa `captures` sem `en` numa origem implementada | `assertCatalogTranslated` não pulou a entrada com descritor |
| `npm run build` falha em `[adapters] índice` | arquivo de adaptador editado sem `npm run gen:adapters` |

### Comandos de smoke profundo

```bash
# 1) composição e derivados, sem servidor
node -e "const r=require('./srv/connectors/registry');console.log(r.identities.join(','),Object.keys(r.ONBOARDING).join(','),JSON.stringify(r.producersOf('actorId')))"
# 2) catálogo servido ≡ golden (projeção às seis chaves + listTypes inteiro)
node test/_harness/adapters-golden.js --conferir
# 3) consistência do catálogo v3 com os implementados reais e com o vácuo
node -e "const st=require('./srv/lib/system-types');const {IMPLEMENTED_CONNECTOR_TYPES:I}=require('./srv/connectors/index');console.log(st.assertCatalogConsistent(I),st.assertCatalogConsistent([]).length)"
# 4) o contrato morde: descritor sem metadado
node -e "const {compose}=require('./srv/connectors/adapters/compose');try{compose([{descriptor:{identity:'X',contract:1,since:'2026-01-01',regime:'push',reader:null,probe:null,push:{sourcePattern:/^x$/,maxBatch:1},normalize:{map:()=>({}),fields:[{key:'k',label:{pt:'a',en:'a'},description:{pt:'b',en:'b'},example:'x',pick:()=>'v'}],categories:{'x.c':{derive:'d',types:[],fallback:'f'}}}},dir:'X'}])}catch(e){console.log(e.violations)}"
# 5) no DEV, com a sessão de /sessao-dev
#    GET …/main/listRuleAttributes()  → 40 · type em 40/40 · eventType com 3 produtores
#    GET …/main/listSystemTypes()     → deepStrictEqual ao gravado antes do deploy
```

### Cobertura runtime conhecida

- **Suíte default:** `test-adapters.js` (TC-ADP-1..6, 9..13, 15..17), `test-adapters-ensaio.js` (TC-ADP-7/8 com e3/e7), `test-system-types.js` (TC-F7-12/15), `test-rule-vocabulario.js` (TC-VOC-7 com `type`), `test-source-check.js`, `test-cf-events.js`, `test-push-port.js`, `test-rule-dsl.js`.
- **Opt-in / E2E:** nenhum cobre o serviço deployado — a ETAPA 7 é a cobertura do artefato no DEV.
- **Smoke manual obrigatório:** nenhum além da ETAPA 7 (nenhuma tela muda; o elo 7 é dado pelo caminho do app).
