# PROMPT — E5: catálogo de regras compartilhado — manifesto importado da referência, classificação com motivo, `isSystemUser` no CF, proveniência e recorte CF nos packs, guarda de paridade e validador de metadados (CATALOGO_REGRAS_COMPARTILHADO)

**Ref:** [PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md](PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md) — §0 (P1–P9, 0.1), §1.3, §3.1 (o manifesto em `content/`), §3.2 (formato), §3.3 (R-A..R-H e os cinco status), §3.4 (herdado × editorial), §3.5 (o enriquecimento e as divergências que ficam), §3.6 (validador e ramo v1), §3.7 (fixtures), §3.10 (I1..I8), §4.1–4.8, §5.1 (TC-CAT-1..13, M-CAT-1..12), §5.2 (oito elos), §6, §7, §8; implementações de referência: `scripts/check-tipo-fora-do-adaptador.js` (molde de guarda — `coletar`/`verificar`/`piso`/`casos` sobre `criarGuarda`), `scripts/gen-adapters-index.js` (gerador determinístico com `--check`, `selfTest` em diretório temporário, hash de CONTEÚDO), [medir.cjs](anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/medir.cjs) (varredura, extração de blocos, as 25 renomeações, `translate`, `compilation` — o núcleo do importador), `test/lib/test-adapters.js` (suíte Node puro com fecho `OK — N caso(s), nenhum falhou.`), `test/lib/test-pack-areas.js` (TC-AREA-1 `:388`, TC-AREA-8 `:669`, TC-AREA-10 `:754`), `test/_harness/adapters-golden.js` (`:65-73`, a referência vira corpus), `srv/lib/content-packs.js:148` (`assertValid`), `srv/lib/rule-evaluator.js:632` (ramo v1); docs: [01_Motor_de_Regras.md](../api/01_Motor_de_Regras.md) `:460-470`, [02_Ingestao_e_Fontes.md](../api/02_Ingestao_e_Fontes.md) §5, [03_Classificacao_e_Notificacao.md](../api/03_Classificacao_e_Notificacao.md) §6, [ADR-0022](../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md), [ADR-0034](../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md) r.5, [ADR-0039](../architecture/adr/ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md); a sessão no DEV pela skill [`/sessao-dev`](../../.claude/skills/sessao-dev/SKILL.md); a armadilha [pitfalls §7.8](../standards/pitfalls.md).
**Pré-requisito:** E4b integrada — `srv/connectors/adapters/{kit,compose}.js`, os três `normalize.js` com `type`/`presence`, `producersOf` na fachada `srv/connectors/normalize.js:21` e o par E4 em `docs/work/done/` (medido em 2026-09-22: HEAD `85d429a`, `git status --short srv/connectors/adapters/` vazio). PLAN E5 `Planejado`; master `Planejado`. O checkout irmão `../sentinel` presente e lido **como dado** (revisão `50f67740…` em 2026-09-22; seed de 56 registros, sha `dd866640220222d5`). Nenhuma dependência de E3.
**Resultado:** (1) `ls content/rules-manifest.v1.json` → existe; `node scripts/check-rules-manifest.js` → exit 0 imprimindo `138+S entradas · E equivalent · A adapted · I insufficient-data · 39 out-of-scope · P proposal · 0 unreviewed` com E + A + I + 39 + P = 138. (2) As 46 regras vivas dos packs carregam `catalog` (objeto resolvível ou `null` com `source`); toda entrada `equivalent`/`adapted` tem `ctx` para exatamente uma regra viva (mais as gêmeas dela) e ≥ 1 fixture positiva e ≥ 1 negativa; `node test/lib/test-rules-manifest.js` → `OK — 13 caso(s), nenhum falhou.`, com TC-CAT-1 (TC-MRA-16) provando cada fixture contra o motor real. (3) `producersOf('isSystemUser')` → `AUDITLOG:always,CF_EVENTS:always`; golden do CF regravado com diff limitado à última chave; AUDITLOG e S4 byte a byte. (4) As regras CF do seed com positivo entram nos packs de área com bump `1.1.0` e `connectorType: 'CF_EVENTS'` — `dev-deploy-sensitive-cf` com `suppressionKeyFields: ["actorGuid","targetGuid"]`, `ACCESS_PRINCIPAL_GRANT` e `ACCESS_PRINCIPAL_REVOKE` desdobrados por papel. (5) `assertValid` recusa `criticality` fora do enum, `cooldownMinutes` não inteiro, `notify` não booleano, texto sem um dos idiomas e `catalog` malformado; `compile` v1 recusa campo fora de `knownKeys` como o modo árvore. (6) `test/fixtures/auditlog-payloads-referencia.json` é gerado do manifesto e `gen-rules-manifest.js --check` está no lint (15 guardas). (7) No DEV: `[pack-sync] regra '…' criada (… v1.0.0 → v1.1.0 …)` nos packs instalados, `SELECT … WHERE connectorType='CF_EVENTS'` com N linhas, `listRuleAttributes` com dois produtores em `isSystemUser`, `dryRunRule` casando a amostra positiva do manifesto. (8) `docs/architecture/catalogo-de-regras-compartilhado.md` existe; o anexo traz `variantes.md` gerado; `DT-CTX-VOCABULARIO-POR-CONECTOR-01` e `DT-CTX-REGRA-V1-CAMPO-FORA-DO-VOCABULARIO-01` fechadas com prova; o par PLAN+PROMPT vai para `docs/work/done/`.

**Categoria:** CRÍTICO — `assertValid` roda no boot de `mav-ctx-srv` e de `mav-ctx-worker` (`catalog()` derruba o processo em pack reprovado, TC-AREA-19); `compile` v1 é porta de escrita de regra de cliente; o bump dos packs faz o `pack-sync` criar regras em **todo** tenant com o pack instalado; `listRuleAttributes` é contrato entre serviços. A seção `ATALHO DE VALIDAÇÃO PROFUNDA` fica.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar funções/padrões existentes; as referências estruturais são `scripts/check-tipo-fora-do-adaptador.js:104-177` (guarda: `coletar` faz I/O, `verificar` é pura, `piso` derivado do dado, `casos` acusa/limpo com `trecho`), `scripts/gen-adapters-index.js:66-68` (hash de CONTEÚDO, indiferente a fim de linha) e `:304-364` (self-test em `mkdtemp`, cada mutação revertida), `docs/work/anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/medir.cjs:34-59` (`walk`, `visit`, `translate`, `compilation`), `test/lib/test-adapters.js:1-80` (cabeçalho com o que a suíte protege e as mutações; Node puro), `srv/lib/content-packs.js:159-168` (uma recusa = um `throw invalidPack(...)` nomeando regra e campo).
2. **Zero breaking changes** — `installContentPack`, `listContentPacks`, `PackCatalogEntry` e `InstallResult` não mudam (`srv/service.cds:360`, `:498`, `:884`, `:778`); `CONTENT_FIELDS` (`content-packs.js:278`) não muda — `catalog` é ignorado por `contentOf` por construção; `syncPlan` sobre os packs de hoje devolve `toUpdate: []` depois da proveniência (provado na ETAPA 4); os packs descontinuados (`btp-audit-baseline`, `btp-auditlog-corpus`) ficam byte a byte (shas `11a996b49935b9d3`, `dea4cdc5223477bd`); `listRuleAttributes` mantém shape e as 40 entradas (`isSystemUser` ganha o 2º produtor — dado); a classificação continua compilando o snapshot **sem** `knownKeys` (`grep -n "knownKeys" srv/lib/classifier.js` → sem saída, medido). Nenhum kill-switch.
3. **Leitura antes de escrita** — Ler o código existente antes de alterar. Verificar, não assumir. As linhas citadas foram medidas em **2026-09-22**; o arquivo evolui.
4. **Validação de premissas externas** — Toda entidade CDS, tabela de banco, módulo `require()`ado, env var ou recurso externo citado tem a existência verificada na ETAPA 0 (`grep`/`ls`/`cat`) **antes** da primeira linha de código.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — Nenhuma API de CAP/OData/UI5 nova: `assertValid` e `compile` já são chamados pelas portas de hoje (`srv/service.js:90`, `:1963`); a leitura de `git rev-parse HEAD` do checkout irmão é opcional (`null` quando indisponível). Provado no repositório: `translationViolations(valor, at)` aceita string crua e `{pt,en}` (`srv/lib/i18n-content.js:160-192`), o mesmo uso de `compose.js`.
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega. Os retornos que decidem `if`/`return` são de código do produto (`compile`, `normalize`, `producersOf`, `translationViolations`, `assertKeyFields`, `syncPlan`), do Node (`fs`, `path`, `crypto`, `child_process.execFileSync`) e dos arquivos de dado (manifesto, packs, seed).
8. **A referência é DADO, nunca código** — `require` de qualquer caminho sob `../sentinel` é proibido em `srv/`, `scripts/` e `test/` (`grep -rn "require(.*sentinel" srv/ scripts/ test/` → sem saída, TC-CAT-12). O importador lê markdown e o seed sob a raiz passada em `--importar`; o veredito esperado de cada fixture é DADO no manifesto (`expect`), nunca calculado pelo motor de lá. `npm test` e `npm run lint` não dependem do checkout irmão.
9. **Curadoria por regra, nunca por conveniência** — R-A..R-H do PLAN §3.3 são a decisão; `--curar` as aplica mecanicamente e o executor só intervém onde o PLAN manda (papéis do desdobramento, `what[]` do diff, negativas nomeadas). Entrada `unreviewed` reprova o lint; status ajustado à mão sem a regra que o sustenta é finding crítico.
10. **Proveniência não é conteúdo** — `catalog` entra nas 46 regras vivas **sem bump** e fora de `CONTENT_FIELDS`; `source` sai das regras com `catalog` resolvido; os packs `deprecated` não são abertos. O bump `1.0.0 → 1.1.0` acontece só nos packs que recebem regra CF, e TC-AREA-1 recebe os hashes novos que o próprio caso imprime.
11. **Golden do CF regravado uma vez, com diff limitado** — `test/fixtures/adapters/golden/CF_EVENTS.json` é regravado na ETAPA 2 e a prova é a projeção: cada saída nova, sem a última chave, é byte a byte a saída antiga; a última chave é `isSystemUser` em 100% das saídas. `golden/AUDITLOG.json` (`21e29b97db373d42`), `golden/S4_EVENTS.json` (`71c58c300c989ddf`) e `golden/catalogo.json` (`09f366040f21a115`) **não mudam**: `isSystemUser` já estava na união com o mesmo metadado, e a projeção às seis chaves antigas não vê produtores.
12. **Herdado × editorial** — `criticality` e `notify` do pack são exatamente o mapa do seed (`P0→CRITICAL, P1→HIGH, P2→MEDIUM, P3→LOW`; medido 37/37 e 37/37 hoje); `suppressionKeyFields` é `dedupKeyFields` traduzido; `cooldownMinutes` é editorial (`policy.cooldownMinutes: "editorial"`), e só entrada com `ctx.inherits: ['cooldownMinutes']` exige `dedupCooldownSec / 60` exato — nunca arredondado. `classId` registrado; a área do pack é conferida por `areaByClass` (lista de áreas por classe; gêmeas isentas).
13. **Token só em código** — nos arquivos de produção desta entrega, os comentários não repetem os tokens que as validações contam: `contaTecnica`, `CAMPO_IS_SYSTEM_USER`, `contaTecnicaCf`, `CRITICIDADES`, `rule.catalog`, `vocabularioDe(opts)`, `unreviewed`, `"catalog"`, `gerarReferencia`, `curar`. Descreva o mecanismo com outras palavras.
14. **Prova por mutação sem auto-aprovação** — cada `M-CAT-n` é aplicada por script no diretório de rascunho que grava o arquivo mutado (casando sobre o conteúdo normalizado, devolvendo o fim de linha do arquivo — a árvore está em CRLF); o caso nomeado é executado e TEM de sair vermelho nomeando o caso; a reversão é conferida por `sha256` antes × depois, iguais. Exit capturado antes de qualquer pipe.
15. **Segredos** — a senha do usuário temporário do DEV entra só por env var `PROBE_PASS` (usuário em `PROBE_USER`); `clientid`/`clientsecret` do XSUAA ficam em memória; token cacheado no rascunho é apagado ao fim da ETAPA 10 e a ausência é conferida; nada disso entra no repositório nem no anexo.
16. **Índice regravado só pelo gerador** — `kit.js`, `AUDITLOG/normalize.js` e `CF_EVENTS/normalize.js` mudam na ETAPA 2; ela termina com `npm run gen:adapters` e a validação confere `node scripts/gen-adapters-index.js --check` → exit 0. `srv/connectors/adapters/index.json` nunca é editado à mão.
17. **Revisão adversarial só com agentes de LEITURA** (pitfalls §7.8) — `agentType: 'Explore'`, regra de ouro no topo de cada prompt proibindo alteração, impressão digital (hash de conteúdo de todo arquivo versionável) tirada antes e conferida depois: 0 mudados, ou a revisão não vale.
18. **Fixture só com origem declarada** — positiva: registro cru real (corpus, DEV, os 56 casos da referência) ou amostra do documento **desachatada** pelo importador (chaves com ponto → objeto; `time` → `created_at`; `cfEventType` → `type`; `guid` = `sha256` do bloco, declarado); cópia adaptada **nomeada** quando o documento não tem amostra (a convenção que `access-principal-grant-self` já usa na referência); negativa: cópia adaptada nomeada com UMA diferença declarada. Nunca `time` inventado — `DT-CTX-FIXTURE-TIME-FABRICADO-01` (CONSOLIDADA `:863`) é o que acontece sem a declaração.
19. **Superfície com leitor** — `kit.js` exporta `contaTecnica` e `CAMPO_IS_SYSTEM_USER` (leitores: os dois `normalize.js`); `SYSTEM_USER_LITERALS`, `UUID_RE` e `contaTecnicaCf` **não** são exportados (internos; TC-CAT-5 prova pelo `normalize`); `gen-rules-manifest.js` exporta `{ importar, curar, gerarReferencia, relatorio, translate, canon }` (leitores: `test/lib/test-rules-manifest.js` e a guarda); `check-rules-manifest.js` exporta `{ coletar, verificar }` como toda guarda. `node scripts/check-exports-sem-consumidor.js --diff HEAD` → sem saída na ETAPA 12.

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

O catálogo de referência é só markdown — 61 pastas de regra em 6 famílias, 275 arquivos, variantes como títulos, maturidade em prosa, sem versão abaixo da matriz — e o único artefato legível por máquina de lá é o seed de 56 registros (`scripts/seed/rules-baseline.jsonl`), ao qual 69 das 78 regras dos packs apontam em texto livre. As 45 regras vivas de área foram portadas com criticidade e aviso herdados e cooldown decidido, sem nada que diga qual é qual; uma regra portada compila contra a união do vocabulário e nunca casa na origem que não produz a chave (o CF não produz `isSystemUser`, que 11 das 13 regras CF do seed usam); o validador aceita pack com criticidade inexistente e regra v1 com campo que não existe. Esta entrega cria o manifesto (`content/rules-manifest.v1.json`) importado da referência como dado, classifica as 138 entradas com motivo, deriva `isSystemUser` no CF, escreve proveniência estruturada nas 46 regras vivas, porta as regras CF com prova para os packs de área (bump), prova a paridade pack × manifesto por guarda, valida metadados junto da condição e fecha o ramo v1 — com fixtures que o motor real avalia (TC-MRA-16), doc de arquitetura, anexo com a tabela de variantes e duas DTs fechadas. Sem app UI5. Sem schema change. Sem endpoint novo.

Medido em 2026-09-22, no checkout irmão: 138 blocos de definição (`AUDITLOG` 60, `CF_EVENTS` 33, `IAS_CHANGELOG` 7, `CPI` 9, `S4_PRIVATE` 23, `Candidatos_Regras.md` 6), 4 blocos JSON inválidos, 60 blocos de amostra em 57 arquivos de conector, 2 blocos com `severity.byRole` (`ACCESS_PRINCIPAL_GRANT` e `ACCESS_PRINCIPAL_REVOKE`, os dois em `CF_EVENTS.md`). Das 13 regras CF do seed, 11 têm bloco de amostra no próprio documento; `ACCESS_PRINCIPAL_REVOKE_SELF` e `AUDIT_SVC_DEACTIVATED` não têm.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em **2026-09-22**. Se a execução ocorrer >7 dias depois, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Portões de processo e integração na main

- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md` → contém `Planejado`. Se contém `Planejamento`: **ABORTAR**.
- [ ] `grep -n "^\*\*Status:\*\*" docs/work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md` → contém `Planejado`; `grep -n "^### 4.5" docs/work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md` → `:249`; `grep -n "^| E5 |" docs/work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md` → `:353`.
- [ ] Integração do pré-requisito (a E4b):

  ```bash
  ls docs/work/done/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_METADADOS.md docs/work/done/PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md   # 2 existem
  git log --oneline -1 -- srv/connectors/adapters/compose.js srv/lib/rule-attributes.js                                             # um commit
  git status --short srv/connectors/ srv/lib/rule-attributes.js srv/lib/system-types.js srv/service.cds                            # vazio = integrado
  ```

  Em 2026-09-22 o terceiro comando não devolvia nada (HEAD `85d429a`). Se devolver linhas: **prosseguir com warning** e registrar `DT-GIT-PREREQ-E4B-METADADOS` (Alta) na tabela de findings — "a E4b não está integrada; `check-exports-sem-consumidor --diff HEAD` mede as duas entregas juntas; fecha com o commit do operador". Se os arquivos **não existem**: **ABORTAR**.
- [ ] O checkout irmão, lido como dado: `ls ../sentinel/docs/rule-classifier/rules-catalog ../sentinel/scripts/seed/rules-baseline.jsonl ../sentinel/srv/lib/record-preprocess.js` → existem; `wc -l < ../sentinel/scripts/seed/rules-baseline.jsonl` → `56`; `sha256sum ../sentinel/scripts/seed/rules-baseline.jsonl | cut -c1-16` → `dd866640220222d5`; `git -C ../sentinel rev-parse HEAD` → anotar (`50f67740c9b057f53e098639ebc33d34870655af` em 2026-09-22; revisão diferente **não** é parada — o importador registra a de hoje e o relatório de importação diz o que mudou). Checkout ausente: **ABORTAR** — a importação é a primeira etapa.
- [ ] `ls content scripts/gen-rules-manifest.js scripts/check-rules-manifest.js test/lib/test-rules-manifest.js test/fixtures/rules-manifest docs/architecture/catalogo-de-regras-compartilhado.md docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO` → **nenhum** existe (tudo nasce aqui).

### 0.2 Ancoragem no código que muda

- [ ] `grep -n "^function assertValid\|^const CONTENT_FIELDS\|^function catalog()\|^function syncPlan\|^const { pickText }\|^const { assertKeyFields\|^module.exports" srv/lib/content-packs.js` → `:148`, `:278`, `:99`, `:415`, `:20`, `:19`, `:544`; `grep -n "for (const key of \['packId', 'area', 'version'\])" srv/lib/content-packs.js` → `:152`; `grep -n "sem 'ruleKey'" srv/lib/content-packs.js` → `:190`; `grep -n "compile(rule.definition ? rule.definition : rule, { knownKeys })" srv/lib/content-packs.js` → `:248`; `grep -n "rule.catalog" srv/lib/content-packs.js` → sem saída; `grep -n "CRITICIDADES" srv/lib/content-packs.js` → sem saída; `grep -n "translationViolations" srv/lib/content-packs.js` → sem saída.
- [ ] `grep -n "^function compile\|MODO V1 (congelado)\|^function vocabularioDe\|^function assertShape" srv/lib/rule-evaluator.js` → `:576`, `:632`, `:355`, `:359`; `grep -c "'field' é obrigatório" srv/lib/rule-evaluator.js` → `2`; `grep -c "vocabularioDe(opts)" srv/lib/rule-evaluator.js` → `4`; `grep -c "não existe no vocabulário avaliável" srv/lib/rule-evaluator.js` → `4`; `grep -n "knownKeys" srv/lib/classifier.js srv/lib/matrices.js` → sem saída (a classificação compila sem vocabulário).
- [ ] `grep -n "^function lacoDeCampos\|^const CAMPO_EVENT_TYPE\|^const CAMPO_CATEGORY\|^const CAMPO_ACTOR_ID\|^module.exports" srv/connectors/adapters/kit.js` → `:75`, `:99`, `:111`, `:123`, `:177`; `grep -n "contaTecnica" srv/connectors/adapters/kit.js` → sem saída; `grep -n "CAMPO_IS_SYSTEM_USER" srv/connectors/adapters/kit.js` → sem saída; `grep -n "SYSTEM_USER_LITERALS" srv/connectors/adapters/kit.js` → sem saída.
- [ ] `grep -n "^const SYSTEM_USER_LITERALS\|^const UUID_RE\|^function isSystemUser\|^function deriveConfiguration\|^const NORMALIZED_FIELDS\|key: 'crudType'\|key: 'isSystemUser'\|^module.exports" srv/connectors/adapters/AUDITLOG/normalize.js` → `:118`, `:122`, `:131`, `:174`, `:253`, `:319`, `:376`, `:595`; `grep -n "CÓPIA ADAPTADA de" srv/connectors/adapters/AUDITLOG/normalize.js` → `:108`; `grep -n "} = require('../kit');" srv/connectors/adapters/AUDITLOG/normalize.js` → `:30`; `grep -c "presence: 'always'" srv/connectors/adapters/AUDITLOG/normalize.js` → `1`; `grep -c "isSystemUser" srv/connectors/adapters/AUDITLOG/normalize.js` → `3`.
- [ ] `grep -n "require('../kit')\|^const CF_FALLBACK\|^const CF_FIELDS\|key: 'cfData'\|^function mapCfEvent\|^module.exports" srv/connectors/adapters/CF_EVENTS/normalize.js` → `:16`, `:19`, `:91`, `:219`, `:239`, `:258`; `grep -n "isSystemUser" srv/connectors/adapters/CF_EVENTS/normalize.js` → sem saída; `grep -c "presence: 'always'" srv/connectors/adapters/CF_EVENTS/normalize.js` → `0`; `grep -c "presence: 'conditional'" srv/connectors/adapters/CF_EVENTS/normalize.js` → `10`.
- [ ] `grep -n "producersOf" srv/connectors/normalize.js` → `:21`, `:62`; `grep -n "^function catalogFields\|^function listAttributes" srv/lib/rule-attributes.js` → `:57`, `:107`; `grep -n "^function assertKeyFields" srv/lib/suppression.js` → `:66`; `node -e "const i=require('./srv/connectors/adapters/index.json');console.log(i.contract, i.adapters.map(a=>a.identity+'('+Object.keys(a.files).length+')').join(','))"` → `1 AUDITLOG(4),S4_EVENTS(3),CF_EVENTS(4)`.
- [ ] Packs vivos — `grep -c '"source"' srv/packs/btp-auditlog-identity.v1.json` → `13`; `grep -c '"source"' srv/packs/btp-auditlog-security.v1.json` → `17`; `grep -c '"source"' srv/packs/btp-auditlog-compliance.v1.json` → `7`; `grep -c '"source"' srv/packs/btp-auditlog-platform.v1.json` → `8`; `grep -c '"source"' srv/packs/connectivity-baseline.v1.json` → `0`; `grep -c '"ruleKey"' srv/packs/connectivity-baseline.v1.json` → `1`; `grep -rn '"catalog"' srv/packs/` → sem saída; `grep -c '"version": "1.0.0"' srv/packs/btp-auditlog-identity.v1.json` → `1` (idem security, compliance, platform); `sha256sum srv/packs/btp-audit-baseline.v1.json srv/packs/btp-auditlog-corpus.v1.json | cut -c1-16` → `11a996b49935b9d3`, `dea4cdc5223477bd`.
- [ ] `node -e "const s=require('./package.json').scripts;console.log(s['lint:guardas'].split('&&').length, 'gen:manifest' in s)"` → `13 false`; `grep -n "^module.exports" -A 2 scripts/lib/guarda.js` → exporta `criarGuarda, raizPadrao, problema, linhaDe, mascarar, semComentarios, selfTestDoEsqueleto`.

### 0.3 Ancoragem nas suítes, fixtures, docs e registries

- [ ] `grep -n "TC-AREA-1:\|TC-AREA-8:\|TC-AREA-10:\|^const CONTEUDO_POR_VERSAO\|typeof r.source" test/lib/test-pack-areas.js` → `:388`, `:669`, `:754`, `:193`, `:769`; `grep -n "auditlog-payloads-referencia" test/lib/test-pack-areas.js test/_harness/adapters-golden.js` → `:84` e `:35`, `:71`; `grep -n "assert.strictEqual(porChave.size, 40" test/lib/test-pack-areas.js` → `:676`; `grep -n "casos.length >= 56" test/lib/test-pack-areas.js` → `:670`.
- [ ] `grep -n "a.producers.length === 1).length, 37" test/lib/test-adapters.js` → `:611`; `grep -n "TC-ADP-11:" test/lib/test-adapters.js` → `:535`; `grep -n "OK — \${passed} caso(s), nenhum falhou." test/lib/test-adapters.js` → `:751`.
- [ ] `node -e "const r=require('./test/fixtures/auditlog-payloads-referencia.json');console.log(r.casos.length, r.casos.filter(c=>c.casa).length, Object.keys(r.casos[0]).join(','))"` → `56 42 ruleKey,origem,casa,raw`; `sha256sum test/fixtures/auditlog-payloads-referencia.json | cut -c1-16` → `5789f878de02fd93`.
- [ ] `node -e "const c=require('./test/fixtures/adapters/corpus/CF_EVENTS.json').registros;const g=require('./test/fixtures/adapters/golden/CF_EVENTS.json');console.log(c.length, g.length, g.filter(x=>x.saida).length, Object.keys(JSON.parse(g.find(x=>x.saida).saida.normalized)).join(','))"` → `8 8 7 eventType,category,cfEventType,actorId,actorGuid,actorType,actorName,targetGuid,targetType,targetName,spaceGuid,orgGuid,cfData`; `sha256sum test/fixtures/adapters/corpus/CF_EVENTS.json test/fixtures/adapters/golden/CF_EVENTS.json test/fixtures/adapters/golden/AUDITLOG.json test/fixtures/adapters/golden/S4_EVENTS.json test/fixtures/adapters/golden/catalogo.json | cut -c1-16` → `c65e43bc7a5c561d`, `790be862282d93fd`, `21e29b97db373d42`, `71c58c300c989ddf`, `09f366040f21a115`.
- [ ] `grep -n "prefixo da chave de catálogo" docs/api/01_Motor_de_Regras.md` → `:465`; `grep -n "^\*\*Equivalência com o catálogo de referência" docs/api/01_Motor_de_Regras.md` → `:460`; `grep -n "^## 5. Campos do evento normalizado\|^| .isSystemUser. |\|^A tabela acima é a da porta AUDITLOG" docs/api/02_Ingestao_e_Fontes.md` → `:62`, `:70`, `:81`; `grep -n "^## 6. Ciclo de vida do conteúdo gerenciado\|^\*\*Casamento por .ruleKey." docs/api/03_Classificacao_e_Notificacao.md` → `:105`, `:120`; `grep -n "isSystemUser" docs/api/requests/01_motor_de_regras.http` → `:428`, `:433`, `:475` (exemplos de regra — não mudam).
- [ ] `grep -n "^### .*DT-CTX-VOCABULARIO-POR-CONECTOR-01\|^### .*DT-CTX-REGRA-V1-CAMPO-FORA-DO-VOCABULARIO-01\|^## §27\|^## §32" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → `:748`, `:890`, `:746`, `:886`; `grep -n "DT-CTX-VOCABULARIO-POR-CONECTOR-01\|DT-CTX-REGRA-V1-CAMPO-FORA-DO-VOCABULARIO-01\|^## 1. ✅" docs/debt/DIVIDAS_PENDENTES.md` → `:26`, `:88`, `:19` (`66 DTs`); `grep -n "^## §" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md | tail -1` → `§60`; `grep -n "DT-CTX-FIXTURE-TIME-FABRICADO-01" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → `:863`.
- [ ] `grep -n "^\*\*Desdobramento:\*\*" docs/work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md | grep CATALOGO` → `:251`.
- [ ] `ls docs/work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/README.txt docs/work/anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/medir.cjs docs/work/anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/sondas.json` → existem (o molde do README do anexo; o núcleo do importador; a sonda CF sintética com origem declarada).

### 0.4 Medições de referência — a régua desta entrega

- [ ] `node test/_harness/adapters-golden.js --conferir` → `OK — 3 adaptador(es), 85 registro(s), 0 divergência(s)`.
- [ ] `node -e "console.log(require('./srv/connectors/normalize').producersOf('isSystemUser').map(p=>p.connectorType+':'+p.presence).join(','))"` → `AUDITLOG:always` (um produtor — a ETAPA 2 dá o segundo).
- [ ] `node -e "const c=require('crypto');const s=(x)=>c.createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0,16);const ra=require('./srv/lib/rule-attributes');const K=['key','label','description','example','values','personalData'];const p=(l)=>l.map(a=>Object.fromEntries(K.map(k=>[k,a[k]])));console.log(s(p(ra.listAttributes('en'))),s(p(ra.listAttributes('pt'))),ra.listAttributes('en').length)"` → `d59aa09b5a257f81 2cd80dd48beb958b 40`.
- [ ] A referência, medida (o script vai para o rascunho; o importador da ETAPA 1 reproduz esta contagem):

  ```bash
  node -e "
  const fs=require('fs');const path=require('path');const CAT='../sentinel/docs/rule-classifier/rules-catalog';
  const con=['AUDITLOG','CF_EVENTS','IAS_CHANGELOG','CPI','S4_PRIVATE'];
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
  const tot={};let inv=0,am=0,br=0;const arq=new Set();
  for(const f of walk(CAT)){const b=path.basename(f,'.md');const isCon=con.includes(b);const isCand=b==='Candidatos_Regras';if(!isCon&&!isCand)continue;
    const t=fs.readFileSync(f,'utf8');for(const m of t.matchAll(/\x60\x60\x60json\s*\r?\n([\s\S]*?)\x60\x60\x60/g)){let o;try{o=JSON.parse(m[1]);}catch{inv++;continue;}
      const def=o.when?o:(o.ruleDefinition&&o.ruleDefinition.when?o.ruleDefinition:null);
      if(def){const k=isCand?'CANDIDATOS':b;tot[k]=(tot[k]||0)+1;if(o.severity&&o.severity.byRole)br++;}else if(isCon&&(o.time||o.category)){am++;arq.add(f);}}}
  console.log(JSON.stringify(tot),Object.values(tot).reduce((a,b)=>a+b,0),inv,am,arq.size,br);"
  ```

  → `{"AUDITLOG":60,"IAS_CHANGELOG":7,"S4_PRIVATE":23,"CF_EVENTS":33,"CANDIDATOS":6,"CPI":9} 138 4 60 57 2` (a ordem das chaves segue a varredura; os números são o que importa). Divergência = a referência mudou desde a redação: **não** é parada — anotar os números novos como régua e seguir; o relatório de importação nomeia o que mudou.
- [ ] Paridade pack × seed, medida (é a base das Diretivas 12):

  ```bash
  node -e "
  const fs=require('fs');const seed=fs.readFileSync('../sentinel/scripts/seed/rules-baseline.jsonl','utf8').split(/\r?\n/).filter(Boolean).map(x=>JSON.parse(x));
  const by=new Map(seed.map(r=>[r.ruleId,r]));const P={P0:'CRITICAL',P1:'HIGH',P2:'MEDIUM',P3:'LOW'};let c=0,n=0,cd=0,tot=0;
  for(const f of ['identity','security','compliance','platform']){for(const r of require('./srv/packs/btp-auditlog-'+f+'.v1.json').rules){const m=/ruleId=([A-Z0-9_]+)/.exec(r.source||'');if(!m)continue;const s=by.get(m[1]);if(!s)continue;tot++;if(P[s.critLevelId]===r.criticality)c++;if(s.notify===r.notify)n++;if(s.dedupCooldownSec/60===r.cooldownMinutes)cd++;}}
  console.log(tot,c,n,cd)"
  ```

  → `37 37 37 0` (37 regras com origem no seed: criticidade e aviso herdados em todas; cooldown em nenhuma).
- [ ] `node -e "const s=require('./docs/work/anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/sondas.json');console.log(s.cf.input.type, s.cf.input.actor.type, s.cf.sentinelIsSystemUser, s.cf.ctxHasIsSystemUser)"` → `audit.user.space_manager_add user false false` (a sonda da análise: a referência deriva `false`, o CTX não deriva nada — é o que a ETAPA 2 fecha).
- [ ] `grep -n "flat.isSystemUser" ../sentinel/srv/lib/record-preprocess.js` → `:202`, `:246`, `:279`, `:281`, `:284`, `:285`, `:305`, `:306`, `:307`, `:323` (os três passos do CF são `:279-285`).
- [ ] `sha256sum srv/lib/pack-sync.js srv/service.js srv/lib/classifier.js srv/lib/rule-definition.js srv/connectors/adapters/compose.js srv/connectors/adapters/S4_EVENTS/normalize.js | cut -c1-16` → anotar os seis: estes arquivos **não são editados** por esta entrega; a ETAPA 12 confere que continuam iguais.
- [ ] `node -v` → `v20` ou superior.

### 0.5 Linhas de base e medições no DEV

- [ ] `npm test` → `78 suíte(s): 77 pass, 0 fail, 1 skip`; `npm run lint` → exit 0 (13 guardas); `npm run lint:docs` → exit 0; `npm run build` → exit 0 com as duas linhas `[adapters]`; `git status --short | wc -l` → anotar (3 em 2026-09-22: o PLAN novo, o master e o índice de docs).
- [ ] `cf apps` responde (login é do operador — se não responder, **PARAR**) e `PROBE_USER`/`PROBE_PASS` do usuário temporário estão no ambiente. Abrir a sessão pela receita de `/sessao-dev` e medir, antes de qualquer edição: (a) `GET …/main/listRuleAttributes()` (`Accept-Language: en`) → gravar `body.value` em `<rascunho>/listRuleAttributes.antes.json`; `body.value.find(a => a.key === 'isSystemUser').producers.length === 1`; (b) `GET …/main/listContentPacks()` → gravar em `<rascunho>/listContentPacks.antes.json`; anotar quais de `btp-auditlog-identity`, `btp-auditlog-security`, `btp-auditlog-platform` estão `installed: true` — os que não estiverem são instalados na ETAPA 10 pela action `installContentPack` (a matriz gerenciada nasce inativa; nenhum aviso é disparado); (c) `GET …/main/Rules?$filter=origin eq 'PACK' and connectorType eq 'CF_EVENTS'&$count=true` → `0`; (d) `GET …/main/Sources?$filter=connectorType eq 'CF_EVENTS'` → anotar se há fonte CF habilitada no tenant e o `ID` dela (decide a forma do elo 5); (e) `GET …/main/$metadata` → contém `RuleAttributeProducer` (a E4b está no ar).

Divergência em contagem de suíte: anotar a nova como linha de base (é o que a ETAPA 12 compara) — só a ausência de âncora, a E4b inexistente (0.1), o checkout irmão ausente (0.1) ou o `cf apps` mudo (0.5) PARAM.

**Runtime:** medições de leitura (0.4, 0.5) e suítes de linha de base — nenhum caminho alterado é exercitado; os números viram a régua das etapas seguintes.

---

## ETAPA 1 — O importador e a primeira importação: `content/rules-manifest.v1.json` nasce da referência (Complexidade: Alta)

**Arquivos:** `scripts/gen-rules-manifest.js` (NOVO), `test/fixtures/rules-manifest/referencia-minima/**` (NOVO), `content/rules-manifest.v1.json` (NOVO, gerado), `docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/importacao.txt` (NOVO).

O importador lê a referência como dado, extrai cada bloco de definição, casa o seed, traduz as chaves e grava o manifesto com a curadoria preservada por identidade de conteúdo. O núcleo é o de `medir.cjs` (`:34-59`), promovido a script do repositório.

### 1.1 `scripts/gen-rules-manifest.js` — contrato

Uso (cabeçalho do arquivo, no molde de `gen-adapters-index.js:35-38`):

```text
node scripts/gen-rules-manifest.js [raiz]                                    # regrava os derivados (o arquivo de referência de fixtures — ETAPA 6)
node scripts/gen-rules-manifest.js [raiz] --check                            # derivados ≡ manifesto (lint)
node scripts/gen-rules-manifest.js [raiz] --importar <raiz-da-referência> [--anexo <dir>]   # (re)importa; preserva a curadoria por hash
node scripts/gen-rules-manifest.js [raiz] --semear-fixtures <arquivo>        # os casos da referência de fixtures entram nas entradas, uma vez
node scripts/gen-rules-manifest.js [raiz] --curar                            # aplica R-C..R-I às entradas unreviewed (packs + produtores + vocabulário reais)
node scripts/gen-rules-manifest.js [raiz] --relatorio <arquivo.md>           # a tabela de variantes
node scripts/gen-rules-manifest.js --self-test
```

Constantes, no topo: `MANIFESTO = 'content/rules-manifest.v1.json'`; `REFERENCIA_DE_FIXTURES = 'test/fixtures/auditlog-payloads-referencia.json'`; `CONECTORES_DA_REFERENCIA = ['AUDITLOG', 'CF_EVENTS', 'IAS_CHANGELOG', 'CPI', 'S4_PRIVATE']`; `ARQUIVO_DE_CANDIDATOS = 'Candidatos_Regras.md'`; `SUFIXO_DO_SEED = { AUDITLOG: '_AUDITLOG', CF_EVENTS: '_CF_EVENTS', IAS_CHANGELOG: '_IAS_CHANGELOG', CPI: '_CPI' }`; `MAPPING_KEYS` = as **25** renomeações de `medir.cjs:20-32`, copiadas verbatim; `CRITICIDADE = { P0: 'CRITICAL', P1: 'HIGH', P2: 'MEDIUM', P3: 'LOW' }`; `STATUS = ['equivalent', 'adapted', 'insufficient-data', 'out-of-scope', 'proposal', 'unreviewed']`; `CLASSES_DE_MOTIVO = ['language', 'metadata', 'policy', 'data', 'scope']`; `POLICY = { criticality: 'inherited', notify: 'inherited', suppressionKeyFields: 'inherited-translated', cooldownMinutes: 'editorial' }`; `AREA_BY_CLASS` = `{ ACCESS_GROUP: ['IDENTITY'], ACCESS_PRINCIPAL: ['IDENTITY'], BEHAVIOR_MASS: ['IDENTITY', 'BASIS'], AUTH_LOGIN: ['SECURITY'], AUTH_IDP: ['SECURITY'], CRED_OAUTH_CLIENT: ['SECURITY'], CRED_DEST_SECRET: ['SECURITY'], CRED_CERT: ['SECURITY'], CRED_SVCKEY: ['SECURITY'], INT_DATA: ['SECURITY'], CONN_DEST: ['SECURITY'], CONN_CLOUDCONN: ['SECURITY'], DEV_BAS: ['SECURITY'], PLAT_LIFECYCLE: ['BASIS'], PLAT_ENTITLEMENT: ['BASIS'], INT_IFLOW: ['BASIS'], AUDIT_INTEGRITY: ['COMPLIANCE'] }` (as 13 primeiras medidas nas 37 regras vivas com seed; as 4 últimas são as classes das regras CF que o recorte traz — `AUDIT_INTEGRITY` vai para COMPLIANCE, a área que já abriga `audit-service-metering-empty`). Hash de conteúdo com o mesmo `sha256Conteudo` de `gen-adapters-index.js:66-68` (indiferente a fim de linha) para os documentos; `sha256(JSON.stringify(def))` para a identidade de bloco.

### 1.2 `importar(raizDaReferencia, manifestoAtual)` — o que faz, na ordem

1. **Escopo:** `walk(<raiz>/docs/rule-classifier/rules-catalog)`; entram os arquivos cujo nome-base está em `CONECTORES_DA_REFERENCIA` e o `ARQUIVO_DE_CANDIDATOS`. `reference.docs[rel] = sha256Conteudo(arquivo)` para cada um lido; `reference.revision` = `git -C <raiz> rev-parse HEAD` (`execFileSync`; `null` em falha); `reference.root`, `reference.seed`, `reference.product: 'SENTINEL'`.
2. **Blocos:** o `matchAll` de ` ```json ` de `medir.cjs:67`. Bloco que não parseia → linha no relatório (`invalidos`), nunca engolido. Bloco com `when` (ou `ruleDefinition.when`) → **entrada**; bloco sem `when` e com `time` ou `category` → **amostra** do arquivo.
3. **Identidade da entrada:** `id` e `family` do caminho `<FAMÍLIA>/<ID>/<CONECTOR>.md`; `connector` = nome-base. Em `Candidatos_Regras.md`: `family: 'CANDIDATOS'`, `id` = o primeiro token `[A-Z][A-Z0-9_]{3,}` do título (`##`/`###`) mais próximo acima do bloco (senão `CANDIDATO-<n>`), `connector` inferido da folha `category` da definição (`audit.` → `AUDITLOG`, `cf.audit` → `CF_EVENTS`, `ias.` → `IAS_CHANGELOG`, `integration.` → `CPI`, `s4.` → `S4_PRIVATE`, senão `DESCONHECIDO`). `hash` = `sha256(JSON.stringify(def))` (JSON canônico do bloco parseado). `variant` = kebab do título mais próximo acima do bloco, sem acentos, sem as palavras `definicao da regra`, `variante oficial`, `variantes opcionais`, `variante`, `variantes`, `sugestao`, e sem parênteses; vazio → `base`; colisão dentro de `(id, connector)` → sufixo `-2`, `-3`. `key` = `${id}/${connector}/${variant}`. `origin` = `{ doc: <rel>, heading: <título>, lines: '<ini>-<fim>' }`.
4. **Definição verbatim:** `definition` = o objeto parseado, sem `severity`/`ruleId`/`type`/`dedupKeyFields`/`dedupCooldownSec` de topo (os de topo vão para `metadata.doc` — nada é descartado: `metadata.doc = { severity?, dedupKeyFields?, dedupCooldownSec?, type? }` só com as chaves presentes).
5. **Seed:** cada registro do seed casa `(id, connector)` pelo sufixo (`SUFIXO_DO_SEED`); `metadata` = `{ seedRuleId, classId, critLevelId, bucket, notify, notifyChannel, dedupCooldownSec, dedupKeyFields, appliesToCategory, ruleType, name }` em **toda** entrada daquele `(id, connector)`; `metadata.seedMatch = true` só na entrada cujo `hash` é o `sha256(JSON.stringify(record.ruleDefinition))`. Registro do seed sem entrada de documento com o mesmo hash → entrada própria: `variant: 'seed'`, `origin: { seed: 'scripts/seed/rules-baseline.jsonl', ruleId }`, `family` = a pasta da regra se existir, senão `SEED`, `definition` = `record.ruleDefinition`, `metadata.seedMatch = true` — o seed é o "implementado" da referência e não pode ficar de fora por não ter parágrafo. Entrada sem seed: `metadata: null`.
6. **`requires`:** as chaves do CTX após `MAPPING_KEYS` — `translate()` de `medir.cjs:44-55` sobre `when` (`field`, `valueField`), `aggregate.groupBy` e `aggregate.distinctField`; ordenadas, sem repetição.
7. **Amostras:** cada bloco de amostra do arquivo vira fixture da entrada `seedMatch` do arquivo (ou da primeira entrada, sem seed): `{ kind: 'sample', origin: '<rel>:<ini>-<fim> (desachatado: chaves com ponto viram objeto; time → created_at; cfEventType → type; guid = sha256 do bloco)', raw: <desachatado>, expect: null }`. O desachatamento é o inverso determinístico do achatamento da referência: `a.b.c` → `{ a: { b: { c } } }`; para `CF_EVENTS`, `time` → `created_at`, `cfEventType` → `type`, `guid` ausente → `sha256(bloco).slice(0, 32)`; para `AUDITLOG`, a amostra já é o registro cru (`message` objeto) e entra como está. Bloco sem `time` nem `created_at` → **não** vira fixture (linha no relatório: "amostra sem instante") — Diretiva 18. Amostra já presente na entrada (mesmo `raw`) não entra de novo.
8. **Status inicial:** R-A — `connector` fora de `{AUDITLOG, CF_EVENTS, S4_EVENTS}` → `status: 'out-of-scope'`, `reasonClass: 'scope'`, `reason: 'origem sem adaptador no produto; IAS e CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029'`. R-B — título casando `/sugest|candidat|propost|futur|on-demand/i` ou `family: 'CANDIDATOS'`, **sem** `seedMatch` → `status: 'proposal'`, `reasonClass: 'data'`, `reason: 'sem sinal comprovado na referência'`. Tudo o mais → `status: 'unreviewed'`, `reasonClass: null`, `reason: null`, `adaptation: null`, `ctx: null`.
9. **Preservação (reimportação):** entrada do manifesto atual com o mesmo `hash` e `connector` mantém `variant`, `status`, `reasonClass`, `reason`, `adaptation`, `ctx` e `fixtures` (as amostras novas do documento só são acrescentadas se o `raw` não existe); entrada atual cujo `hash` sumiu → removida e nomeada no relatório (`removidas`); bloco novo → `unreviewed` e nomeado (`novas`). Nada mais é reescrito à mão.
10. **Gravação:** `{ manifestVersion: '1.0.0', reference, mapping: { keys: MAPPING_KEYS }, policy: POLICY, areaByClass: AREA_BY_CLASS, nativeFixtures: <preservado; [] na primeira importação>, entries }`, entradas ordenadas por `(family, id, connector, variant)`, cada entrada com as chaves na ordem `key, hash, id, family, connector, variant, origin, definition, metadata, requires, status, reasonClass, reason, adaptation, ctx, fixtures`; `JSON.stringify(obj, null, 2) + '\n'`. Duas importações seguidas sem mudança na referência produzem bytes iguais.
11. **Relatório:** `novas N · preservadas N · removidas N · unreviewed N · invalidos N · amostras N (sem instante N) · docs mudados N` na saída e, com `--anexo <dir>`, em `<dir>/importacao.txt` com a lista de cada categoria e a revisão.

### 1.3 `selfTest()` sobre `test/fixtures/rules-manifest/referencia-minima/`

A referência mínima é uma árvore com a MESMA forma da real: `docs/rule-classifier/rules-catalog/ACCESS/REGRA_UM/{README.md,AUDITLOG.md,CF_EVENTS.md}`, `…/INFRASTRUCTURE/REGRA_DOIS/AUDITLOG.md`, `…/Candidatos_Regras.md` e `scripts/seed/rules-baseline.jsonl` com 3 registros: `REGRA_UM_AUDITLOG` (definição igual ao bloco oficial de `REGRA_UM/AUDITLOG.md`), `REGRA_UM_CF_EVENTS` (definição que **não** está em documento nenhum) e `REGRA_DOIS_AUDITLOG`. `REGRA_UM/CF_EVENTS.md` traz um bloco oficial com `severity.byRole` de dois papéis, um bloco sob `## Variante oficial: Papel A (P1)`, um sob `## Sugestao: …` e uma amostra achatada com `time`; `REGRA_UM/AUDITLOG.md` traz o bloco oficial, uma amostra crua e um bloco JSON **inválido** (`{ ... }`). Os vocabulários das definições usam só chaves que `MAPPING_KEYS` traduz para `category`, `objectTypeNorm`, `crudTypeResolved` → `crudType`, `cfEventType`, `isSystemUser`.

O self-test roda em `mkdtemp` (copiando a referência mínima com o `copiarArvore` de `test/_harness/adapters-golden.js:49-57`, nunca `fs.cpSync` — pitfalls §7.7) e afirma: (a) duas importações seguidas → bytes iguais; (b) `status: 'adapted'` e uma fixture gravados à mão numa entrada sobrevivem à reimportação; (c) editar um valor do bloco oficial de `REGRA_DOIS/AUDITLOG.md` na cópia → a entrada antiga sai (`removidas: 1`), a nova nasce `unreviewed` (`novas: 1`); (d) o seed casa: `REGRA_UM/AUDITLOG/base` tem `metadata.seedMatch === true` e `metadata.critLevelId`; `REGRA_UM_CF_EVENTS` vira entrada `variant: 'seed'`; (e) a amostra do CF desachatou (`raw.actor.type === 'user'`, `raw.type` e `raw.created_at` presentes, `raw.guid` com 32 hex); (f) o bloco inválido está em `invalidos` e não virou entrada; (g) R-A/R-B: a entrada sob `## Sugestao` é `proposal`; nenhuma é `out-of-scope` (a mínima só tem AUDITLOG e CF); (h) `requires` de `REGRA_UM/AUDITLOG/base` contém `crudType` e não `crudTypeResolved`. Piso: ≥ 4 entradas lidas. `check-autoprova` exige o símbolo `function selfTest(` **e** a chamada; `--self-test` sai `process.exit(selfTest() ? 0 : 1)` como `check-tipo-fora-do-adaptador.js:184`.

### 1.4 A primeira importação real

```bash
mkdir -p docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO
node scripts/gen-rules-manifest.js --importar ../sentinel --anexo docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO
node scripts/gen-rules-manifest.js --importar ../sentinel     # 2ª vez: idempotente
```

Esperado na 1ª: `novas 138+S · preservadas 0 · removidas 0 · unreviewed U · invalidos 4 · amostras 60 (sem instante I) · docs mudados 0`, onde `S` = registros do seed sem bloco igual em documento (medir e anotar — é o número de entradas `variant: 'seed'`), `U` = 138 + S − 39 − (proposal). Na 2ª: `novas 0 · preservadas 138+S · removidas 0` e o arquivo byte a byte igual.

### Validação da Etapa 1

**Estática:**

- [ ] `ls content/rules-manifest.v1.json scripts/gen-rules-manifest.js test/fixtures/rules-manifest/referencia-minima/scripts/seed/rules-baseline.jsonl docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/importacao.txt` → 4 existem
- [ ] `grep -c "^function importar" scripts/gen-rules-manifest.js` → `1`; `grep -c "^function selfTest" scripts/gen-rules-manifest.js` → `1`; `grep -c "^const MAPPING_KEYS" scripts/gen-rules-manifest.js` → `1`; `grep -c "^const AREA_BY_CLASS" scripts/gen-rules-manifest.js` → `1`; `grep -n "require(.*sentinel" scripts/gen-rules-manifest.js` → sem saída
- [ ] `node -e "const m=require('./content/rules-manifest.v1.json');const c={};for(const e of m.entries)c[e.status]=(c[e.status]||0)+1;console.log(m.entries.length,JSON.stringify(c),Object.keys(m.mapping.keys).length,m.policy.cooldownMinutes,m.reference.revision&&m.reference.revision.length,Object.keys(m.reference.docs).length)"` → `138+S {"out-of-scope":39,"proposal":P,"unreviewed":U} 25 editorial 40 A` (anotar S, P, U, A na tabela de findings; A = arquivos de conector + candidatos lidos)
- [ ] `node -e "const m=require('./content/rules-manifest.v1.json');const e=m.entries.find(x=>x.key==='ACCESS/ACCESS_PRINCIPAL_GRANT/CF_EVENTS/base');console.log(e.metadata.seedMatch,e.metadata.critLevelId,JSON.stringify(e.metadata.doc.severity.byRole&&Object.keys(e.metadata.doc.severity.byRole)),e.requires.join(','),e.fixtures.length,e.fixtures[0].raw.actor.type)"` → `true P1 ["space_manager","space_developer","space_supporter"] category,cfEventType,isSystemUser 1 user`
- [ ] `node --check scripts/gen-rules-manifest.js` → sem erro; `node scripts/gen-rules-manifest.js --self-test` → exit 0 com a linha `[rules-manifest] self-test OK — 8 afirmação(ões)`

**Runtime:**

- [ ] Comando: as duas importações do 1.4 → as duas linhas de relatório esperadas; `sha256sum content/rules-manifest.v1.json` igual entre as duas
- [ ] Comando: `node scripts/gen-rules-manifest.js --importar <cópia>` com um caractere trocado no bloco oficial de `INFRASTRUCTURE/PLAT_ENV_CREATE/CF_EVENTS.md` numa **cópia** da referência (nunca editar o checkout irmão) → `removidas 1 · novas 1`, e a nova entrada `unreviewed`; descartar a cópia e reimportar do checkout → byte a byte o manifesto anterior

**Após concluir:** documentar findings (S, P, U, A; blocos inválidos nomeados; amostras sem instante).

---

## ETAPA 2 — Enriquecimento do CF: `isSystemUser` em três passos, o kit compartilha a heurística (Complexidade: Média)

**Arquivos:** `srv/connectors/adapters/kit.js`, `srv/connectors/adapters/AUDITLOG/normalize.js`, `srv/connectors/adapters/CF_EVENTS/normalize.js`, `srv/connectors/adapters/index.json` (gerado), `test/fixtures/adapters/corpus/CF_EVENTS.json`, `test/fixtures/adapters/golden/CF_EVENTS.json` (regravado uma vez), `test/lib/test-adapters.js` (`:611`).

### 2.1 `kit.js` — a heurística e o metadado compartilhado

Realocar de `AUDITLOG/normalize.js:118-140` para o kit, corpo idêntico, o comentário de origem (`:108-115`) junto: `SYSTEM_USER_LITERALS`, `UUID_RE` e a função — renomeada `contaTecnica(user)` (o nome antigo é o da chave do vocabulário, e a chave não é a heurística). Depois de `CAMPO_ACTOR_ID` (`:123`):

```js
/**
 * O metadado COMPARTILHADO da chave que diz se quem agiu é conta técnica: quem a
 * declara traz só `pick` e `presence`. A composição recusa duas descrições para a
 * mesma chave (V5), e é assim que duas origens publicam UMA entrada no catálogo.
 */
const CAMPO_IS_SYSTEM_USER = Object.freeze({
  key: 'isSystemUser',
  label: { pt: 'Conta técnica', en: 'Technical account' },
  description: {
    pt: 'Indica se quem executou é conta de sistema/técnica, e não uma pessoa.',
    en: 'Whether the actor is a system/technical account rather than a person.',
  },
  example: 'false',
  values: ['true', 'false'],
  type: 'boolean',
});
```

`label`, `description`, `example` e `values` copiados **verbatim** de `AUDITLOG/normalize.js:377-383` (V5 compara `JSON.stringify`). Exports (`:177`): `+ contaTecnica, CAMPO_IS_SYSTEM_USER`; `SYSTEM_USER_LITERALS` e `UUID_RE` **não** são exportados (Diretiva 19). O comentário do kit ganha uma frase: a heurística é do produto, cada origem acrescenta os overrides dela no próprio mapper (a referência faz o mesmo).

### 2.2 `AUDITLOG/normalize.js` — importa do kit, saída idêntica

- `:30` — o `require('../kit')` ganha `contaTecnica` e `CAMPO_IS_SYSTEM_USER`.
- `:108-140` — o bloco realocado sai (comentário, `SYSTEM_USER_LITERALS`, `UUID_RE`, a função); fica uma linha dizendo onde a heurística vive agora.
- `:375-387` — o objeto do campo vira `{ ...CAMPO_IS_SYSTEM_USER, presence: 'always', pick: ({ raw }) => String(contaTecnica(raw?.user)) },` na **mesma posição** da lista (a ordem das chaves é contrato).
- Toda outra chamada de `isSystemUser(` no arquivo (medido: só a do `pick`) passa a `contaTecnica(`.

### 2.3 `CF_EVENTS/normalize.js` — os três passos e o campo no fim

`:16` — o `require('../kit')` ganha `contaTecnica` e `CAMPO_IS_SYSTEM_USER`. Antes de `CF_FIELDS` (`:91`):

```js
/**
 * Conta técnica no Cloud Foundry — os três passos da referência, nesta ordem:
 * a heurística do produto sobre o nome do ator; um ator que não é `user`
 * (process, system, app) é sempre técnico; e a conta de plataforma que o CF
 * emite como `user` (`provisioned_user_operations-…@uaa.…`).
 */
function contaTecnicaCf(raw) {
  const nome = raw?.actor?.name ?? '';
  if (contaTecnica(nome)) return true;
  const tipo = raw?.actor?.type ? String(raw.actor.type) : '';
  if (tipo && tipo !== 'user') return true;
  return /^provisioned_user_operations-.*@uaa\./i.test(nome);
}
```

**Último** elemento de `CF_FIELDS`, depois de `cfData` (`:219-230`): `{ ...CAMPO_IS_SYSTEM_USER, presence: 'always', pick: ({ raw }) => String(contaTecnicaCf(raw)) },`. O docblock de `CF_FIELDS` (`:70-90`) ganha a frase: a chave técnica é a última porque a ordem das chaves do JSON persistido é contrato (append-only), e é `always` porque `String(boolean)` nunca é ausente. `contaTecnicaCf` **não** entra em `module.exports` (`:258`).

### 2.4 Corpus e golden do CF

`test/fixtures/adapters/corpus/CF_EVENTS.json` ganha **5** registros, cada um cópia adaptada do primeiro registro humano do corpus (`registros[0].raw`) com UMA diferença e `origem` declarada (a convenção da referência de fixtures): `actor.name: 'sb-mav-ctx!b1234'` (`origem: 'cópia adaptada de registros[0]: actor.name sb-… — heurística do produto'`); `actor.type: 'system'` (passo 2); `actor.name: 'provisioned_user_operations-collect_cf_app_dependencies@uaa.cf.eu10.hana.ondemand.com'` com `actor.type: 'user'` (passo 3 — a forma medida em `record-preprocess.js:283`); `actor: {}` (ator vazio = técnico); `actor.name: '5a4c25e7-4c9d-4b64-9f2b-3a1e8f0f2f11'` com `actor.type: 'user'` (UUID). Os `guid` dos cinco recebem sufixo (`-tecnico-1`…`-5`) para a identidade não colidir.

Regravar o golden do CF **uma vez** por script no rascunho que reproduz `saidaDe(mapFn, raw)` de `adapters-golden.js:82` sobre `carregarCorpus('CF_EVENTS')` e grava `[{ saida } | { erro }]` no mesmo shape — e provar o diff limitado (Diretiva 11): para os 8 registros antigos, `JSON.parse(novo.saida.normalized)` sem a última chave é `deepStrictEqual` a `JSON.parse(antigo.saida.normalized)` (chave a chave, na ordem) e o `erro` do 8º é o mesmo `code`; os 13 registros novos têm `isSystemUser` como última chave; valores: `'false'` nos 7 humanos, `'true'` nos 5 técnicos.

### 2.5 `npm run gen:adapters`; TC-ADP-11

`test/lib/test-adapters.js:611`: `37` → `36` (a chave técnica passou a ter dois produtores), e o `assert` ganha o irmão `assert.deepStrictEqual(por('isSystemUser').producers.map((p) => p.connectorType + ':' + p.presence), ['AUDITLOG:always', 'CF_EVENTS:always'])`.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "^function contaTecnica" srv/connectors/adapters/kit.js` → `1`; `grep -c "^const CAMPO_IS_SYSTEM_USER" srv/connectors/adapters/kit.js` → `1`; `grep -c "^const SYSTEM_USER_LITERALS" srv/connectors/adapters/kit.js` → `1`; `grep -c "^const UUID_RE" srv/connectors/adapters/kit.js` → `1`
- [ ] `grep -n "^function isSystemUser" srv/connectors/adapters/AUDITLOG/normalize.js` → sem saída; `grep -n "^const SYSTEM_USER_LITERALS" srv/connectors/adapters/AUDITLOG/normalize.js` → sem saída; `grep -c "CAMPO_IS_SYSTEM_USER" srv/connectors/adapters/AUDITLOG/normalize.js` → `2`; `grep -c "contaTecnica(" srv/connectors/adapters/AUDITLOG/normalize.js` → `1`
- [ ] `grep -c "^function contaTecnicaCf" srv/connectors/adapters/CF_EVENTS/normalize.js` → `1`; `grep -c "CAMPO_IS_SYSTEM_USER" srv/connectors/adapters/CF_EVENTS/normalize.js` → `2`; `grep -c "presence: 'always'" srv/connectors/adapters/CF_EVENTS/normalize.js` → `1`; `grep -n "contaTecnicaCf" srv/connectors/adapters/CF_EVENTS/normalize.js` → 2 linhas (a função e o `pick`), nenhuma em `module.exports`
- [ ] `node -e "const f=require('./srv/connectors/adapters/CF_EVENTS/normalize').fields;console.log(f.length,f[f.length-1].key,f[f.length-1].presence,f[f.length-1].type)"` → `14 isSystemUser always boolean`
- [ ] `node -e "const c=require('./test/fixtures/adapters/corpus/CF_EVENTS.json').registros;console.log(c.length,c.filter(r=>/cópia adaptada/.test(r.origem)).length)"` → `13 5`
- [ ] `node scripts/gen-adapters-index.js --check` → exit 0; `node scripts/check-tipo-fora-do-adaptador.js` → exit 0 e `1 isenção declarada`
- [ ] `sha256sum test/fixtures/adapters/golden/AUDITLOG.json test/fixtures/adapters/golden/S4_EVENTS.json test/fixtures/adapters/golden/catalogo.json | cut -c1-16` → `21e29b97db373d42`, `71c58c300c989ddf`, `09f366040f21a115` (intocados)

**Runtime:**

- [ ] Comando: `node test/_harness/adapters-golden.js --conferir` → `OK — 3 adaptador(es), 90 registro(s), 0 divergência(s)` (85 + 5 do corpus CF)
- [ ] Comando: `node -e "console.log(require('./srv/connectors/normalize').producersOf('isSystemUser').map(p=>p.connectorType+':'+p.presence).join(','))"` → `AUDITLOG:always,CF_EVENTS:always`
- [ ] Comando: `node -e "const n=require('./srv/connectors/normalize');const s=require('./docs/work/anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/sondas.json');const o=JSON.parse(n.normalize('CF_EVENTS',s.cf.input).normalized);console.log(Object.keys(o).pop(),o.isSystemUser)"` → `isSystemUser false` (a sonda da análise passa a ter o campo, com o valor da referência)
- [ ] Comando: `node test/lib/test-adapters.js` → `OK — 14 caso(s), nenhum falhou.`; `node test/lib/test-rule-vocabulario.js` → `OK`; `node test/lib/test-cf-events.js` → `OK`; `node test/lib/test-adapters-ensaio.js` → `OK — 2 caso(s), nenhum falhou.`
- [ ] Comando: o script do diff limitado (2.4) → `8/8 saídas antigas iguais sem a última chave · 13/13 com isSystemUser por último · 7 false · 5 true · erro preservado`

**Após concluir:** documentar findings.

---

## ETAPA 3 — Proveniência estruturada nas 46 regras vivas, sem bump (Complexidade: Média)

**Arquivos:** `srv/packs/btp-auditlog-{identity,security,compliance,platform}.v1.json`, `srv/packs/connectivity-baseline.v1.json`, `test/lib/test-pack-areas.js` (TC-AREA-10).

### 3.1 Resolver `catalog` por script, nunca à mão

Script no rascunho (`etapa3-proveniencia.cjs`), lendo o manifesto e os 5 packs vivos, uma regra por vez, na ordem:

1. `source` com `ruleId=<ID>` → a entrada com `metadata.seedRuleId === ID` cuja **definição traduzida** é canônico-igual à `definition` da regra; senão a entrada `metadata.seedMatch === true` daquele `seedRuleId` (a regra foi adaptada — a ETAPA 4 classifica `adapted`).
2. `source` citando `<FAMÍLIA>/<ID>/<CONECTOR>.md:<linhas>` → a entrada de `origin.doc` igual cujo `origin.lines` intersecta as linhas citadas; sem interseção, a entrada `base` daquele `(id, connector)`.
3. `twinOf` → o `catalog` da casa (mesmo objeto).
4. `ruleKey` em `{ 'source-silent', 'audit-source-silent' }` → `catalog: null`, `source` mantido (produção do produto: `srv/connectors/watchdog.js`).
5. Sobra sem resolução → **PARAR** (âncora morta de conteúdo): listar a regra e a candidata mais próxima; a resolução é decisão registrada na tabela de findings, nunca chute.

Gravar em cada regra `"catalog": { "id", "connector", "variant" }` imediatamente **depois** de `"ruleKey"` (antes de `"connectorType"`), e **remover** `"source"` das regras com `catalog` resolvido. Regravar os packs com `JSON.stringify(obj, null, 2) + '\n'` e conferir que nada além de `catalog`/`source` mudou: o script compara, regra a regra, o objeto sem `catalog`/`source` antes × depois (deepStrictEqual). Os packs `deprecated` **não são abertos**.

### 3.2 TC-AREA-10

`test/lib/test-pack-areas.js:754-773`: o nome do caso passa a "…; catalog em toda regra (objeto ou null com source)"; a linha `:769` vira: `catalog` ausente (`undefined`) → falta; `catalog === null` sem `source` → falta; `catalog` objeto sem `id`/`connector`/`variant` string → falta; `catalog` objeto **com** `source` → falta ("proveniência em duas sedes").

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c '"catalog"' srv/packs/btp-auditlog-identity.v1.json` → `13`; `grep -c '"catalog"' srv/packs/btp-auditlog-security.v1.json` → `17`; `grep -c '"catalog"' srv/packs/btp-auditlog-compliance.v1.json` → `7`; `grep -c '"catalog"' srv/packs/btp-auditlog-platform.v1.json` → `8`; `grep -c '"catalog"' srv/packs/connectivity-baseline.v1.json` → `1`
- [ ] `grep -c '"source"' srv/packs/btp-auditlog-identity.v1.json` → `0`; `grep -c '"source"' srv/packs/btp-auditlog-security.v1.json` → `0`; `grep -c '"source"' srv/packs/btp-auditlog-platform.v1.json` → `0`; `grep -c '"source"' srv/packs/btp-auditlog-compliance.v1.json` → `1` (`audit-source-silent`); `grep -c '"source"' srv/packs/connectivity-baseline.v1.json` → `1`; `grep -c '"catalog": null' srv/packs/btp-auditlog-compliance.v1.json` → `1`; `grep -c '"catalog": null' srv/packs/connectivity-baseline.v1.json` → `1`
- [ ] `grep -c '"version": "1.0.0"' srv/packs/btp-auditlog-identity.v1.json` → `1` (idem os outros três: sem bump)
- [ ] `sha256sum srv/packs/btp-audit-baseline.v1.json srv/packs/btp-auditlog-corpus.v1.json | cut -c1-16` → `11a996b49935b9d3`, `dea4cdc5223477bd`
- [ ] `node -e "const m=require('./content/rules-manifest.v1.json');const chaves=new Set(m.entries.map(e=>e.key));let ok=0,ruim=[];for(const f of ['btp-auditlog-identity','btp-auditlog-security','btp-auditlog-compliance','btp-auditlog-platform','connectivity-baseline']){for(const r of require('./srv/packs/'+f+'.v1.json').rules){if(r.catalog===null)continue;const k=r.catalog.id+'/'+r.catalog.connector+'/'+r.catalog.variant;chaves.has(k)?ok++:ruim.push(f+'/'+r.ruleKey+' → '+k);}}console.log(ok,ruim.length,ruim.join(' '))"` → `44 0` (46 regras, 2 com `catalog: null`)

**Runtime:**

- [ ] Comando: `node -e "const p=require('./srv/lib/content-packs');for(const id of ['btp-auditlog-identity','btp-auditlog-security','btp-auditlog-compliance','btp-auditlog-platform']){const pack=p.byId(id);const inst=pack.rules.map((r,i)=>({ID:'r'+i,name:p.canonicalText(r.name),ruleKey:r.ruleKey,origin:'PACK',enabled:true,...p.contentOf(r,pack)}));const s=p.syncPlan(pack,inst,{origin:'MAV'});console.log(id,s.toUpdate.length,s.toCreate.length,s.toDeactivate.length)}"` → `<id> 0 0 0` nas quatro linhas (a proveniência não é conteúdo: o sync não veria nada a fazer)
- [ ] Comando: `node test/lib/test-pack-areas.js` → `OK` (TC-AREA-1 verde **sem** registrar hash novo — `hashDoConteudo` lê `contentOf`, que ignora `catalog`); `node test/lib/test-pack-corpus.js` → `OK`

**Após concluir:** documentar findings (as regras resolvidas pelo passo 2, com a linha citada e a entrada escolhida).

---

## ETAPA 4 — Curadoria: R-C..R-I, fixtures com origem, o desdobramento por papel (Complexidade: Alta)

**Arquivos:** `content/rules-manifest.v1.json`, `scripts/gen-rules-manifest.js` (`curar`, `semearFixtures`).

### 4.1 `--semear-fixtures test/fixtures/auditlog-payloads-referencia.json` (uma vez)

Para cada `caso` da referência: `raw` ausente (`audit-source-silent`, o sintético) → entra em `nativeFixtures` como `{ ruleKey, origem, casa, normalized }`; senão, a regra viva com `ruleKey === caso.ruleKey` (a casa, quando há gêmea) → `catalog` → entrada; a fixture `{ kind: caso.casa ? 'positive' : 'negative', origin: caso.origem, raw: caso.raw, expect: caso.casa }` entra na entrada se não há outra com o mesmo `raw`. Relatório: `semeadas N · repetidas N · nativas 1`. Esperado: `semeadas 55 · repetidas 0 · nativas 1`.

### 4.2 As amostras dos documentos ganham veredito

Toda fixture `kind: 'sample'` (as 60 − I da ETAPA 1) recebe `kind` e `expect` pela leitura do **título** do bloco no documento (`origin`): exemplo de evento que a regra detecta → `positive`/`true`; título que diz que o evento **não** dispara (`**nao** SELF`, "nao dispara", "falso positivo", "contra-exemplo") → `negative`/`false`. A decisão é escrita por script no rascunho a partir de uma tabela `origin → expect` que o executor preenche lendo os 57 arquivos; a tabela inteira vai para a tabela de findings (`F4-amostras`). Amostra de entrada `out-of-scope`/`proposal` fica `sample` com `expect: null` — a guarda só exige veredito em entrada com `ctx`. Aviso: `expect` de uma entrada com `aggregate` significa "material para a contagem" — é o que `compile(def).test` responde, o mesmo veredito que TC-AREA-8 já usa para as quatro regras de rajada; nenhum `kind` extra (registrar `F4-material` como a única diferença em relação ao PLAN §3.7).

### 4.3 `--curar` — as regras mecânicas sobre `unreviewed`

`curar(manifesto, { packs, producersOf, compile, knownKeys })` aplica, nesta ordem, a cada entrada `unreviewed` (e só a elas): **R-C** `compile(translate(definition), { knownKeys })` lança → `insufficient-data`, `language`, a mensagem; **R-D** `requires` com chave fora de `producersOf(connector)` → `insufficient-data`, `data`, `chaves não produzidas por <connector>: a, b`; **R-E** `metadata.doc.severity.byRole` presente → `adapted`, `policy`, `desdobrada nas variantes por papel`, `adaptation: { kind: 'split', roles: {} }`, `ctx: null`; **R-F** existe regra viva com `catalog` resolvendo para esta `key` e `canon(translate(definition)) === canon(rule.definition)` → `equivalent`, `ctx: { pack, ruleKey }` (a casa; nunca a gêmea); **R-G** existe a regra e difere → `adapted`, `data`, `adaptation: { kind: 'diff', what: [<uma linha por folha diferente: caminho, valor da referência, valor do pack>] }`, `ctx`; **R-H** sem fixture `expect === true` → `insufficient-data`, `data`, `sem amostra que prove a variante`; **R-I** (o recorte) — `connector === 'CF_EVENTS'`, `metadata.seedMatch === true`, sem regra viva ainda, requisitos produzidos e positivo presente → `equivalent`, `ctx: { pack: <pack da primeira área de AREA_BY_CLASS[classId]>, ruleKey: <kebab(id) + '-cf', ou kebab(id) quando o id já contém CF> }` — a regra nasce na ETAPA 5 com a definição traduzida verbatim. `canon` = `JSON.stringify` com chaves ordenadas em profundidade. Relatório: contagem por status depois da passada e a lista das que mudaram.

### 4.4 O desdobramento por papel — as duas entradas com `byRole`

`ACCESS/ACCESS_PRINCIPAL_GRANT/CF_EVENTS/base` e `ACCESS/ACCESS_PRINCIPAL_REVOKE/CF_EVENTS/base` (medido: as únicas com `byRole`). Para cada uma, o executor lê as variantes do mesmo documento (`## Variante oficial: Space Manager (P1)` e `## Variantes opcionais: Developer / Supporter (P2)` no GRANT; a REVOKE tem a mesma estrutura — conferir e registrar) e escreve, por script no rascunho:

- na base: `adaptation.roles = { space_manager: '<key da variante space-manager>', space_developer: '<key da developer-supporter>', space_supporter: '<key da developer-supporter>' }`;
- em cada variante alvo: `status: 'adapted'`, `reasonClass: 'policy'`, `reason: 'variante por papel do desdobramento de <key da base>'`, `adaptation: { kind: 'split-target', of: '<key da base>', role: '<papel>' }` (na developer-supporter, `role: 'space_developer'` e `roles: ['space_developer', 'space_supporter']`), `metadata` = cópia do `metadata` da base com `critLevelId` = o do papel em `byRole` (`P1` na space-manager, `P2` na developer-supporter), `ctx: { pack: 'btp-auditlog-identity', ruleKey: 'access-principal-grant-cf-space-manager' | 'access-principal-grant-cf-developer-supporter' }` (idem `revoke`);
- fixtures: na space-manager, positiva = a amostra do documento (`audit.user.space_manager_add`, ator humano) e negativa = cópia com `actor.type: 'system'` (`origin: 'cópia adaptada da amostra: actor.type = system — 1 diferença'`); na developer-supporter, positiva = cópia da amostra com `type: 'audit.user.space_developer_add'` (`origin` nomeando a diferença) e negativa = a própria amostra da space-manager com `expect: false` — é o que prova a disjunção (I7).

Os papéis de organização que a regex da base cobre (`organization_*_add`) e o `byRole` **não** nomeia ficam fora do desdobramento — registrar como finding `F4-org-roles` (Média): detecção que a referência atribui ao default `P2` e que nenhuma variante do documento define; regra dedicada é decisão de conteúdo do operador, não desta execução.

### 4.5 Os motivos das que ficam

Toda entrada `insufficient-data` recebe `reason` legível (a mensagem de R-C/R-D/R-H já serve); as duas regras CF do seed sem amostra no documento (`ACCESS_PRINCIPAL_REVOKE_SELF`, `AUDIT_SVC_DEACTIVATED`) recebem positiva por **cópia adaptada nomeada** de um vizinho — `REVOKE_SELF` = a amostra de `ACCESS_PRINCIPAL_REVOKE` com `actor.guid === target.guid` (`origin` nomeando a diferença); `AUDIT_SVC_DEACTIVATED` = cópia da amostra de `PLAT_ENV_DELETE` com `type` e `target.name` que a definição exige (ler a definição; nomear cada diferença) — e voltam a `--curar` (R-I as pega). Entrada CF `seedMatch` que ainda assim fique `insufficient-data` é listada no anexo com o motivo; não há piso inventado.

### Validação da Etapa 4

**Estática:**

- [ ] `grep -c "^function curar" scripts/gen-rules-manifest.js` → `1`; `grep -c "^function semearFixtures" scripts/gen-rules-manifest.js` → `1`
- [ ] `node -e "const m=require('./content/rules-manifest.v1.json');const c={};let ctx=0,semVer=0,cf=0;for(const e of m.entries){c[e.status]=(c[e.status]||0)+1;if(e.ctx)ctx++;if(e.ctx&&!(e.fixtures.some(f=>f.expect===true)&&e.fixtures.some(f=>f.expect===false)))semVer++;if(e.ctx&&e.connector==='CF_EVENTS')cf++;}console.log(m.entries.length,JSON.stringify(c),ctx,semVer,cf,m.nativeFixtures.length)"` → `138+S {"equivalent":E,"adapted":A,"insufficient-data":I,"out-of-scope":39,"proposal":P} 39+N 0 N 1` — sem `unreviewed`; N = entradas CF com `ctx` (≤ 15: 11 do seed + 2 desdobradas em duas); anotar E, A, I, P, N
- [ ] `node -e "const m=require('./content/rules-manifest.v1.json');const b=m.entries.find(e=>e.key==='ACCESS/ACCESS_PRINCIPAL_GRANT/CF_EVENTS/base');const t=Object.values(b.adaptation.roles);console.log(b.status,b.ctx,Object.keys(b.adaptation.roles).length,new Set(t).size,t.every(k=>{const v=m.entries.find(e=>e.key===k);return v&&v.status==='adapted'&&v.adaptation.kind==='split-target'&&v.ctx&&v.metadata.critLevelId===b.metadata.doc.severity.byRole[v.adaptation.role].critLevelId}))"` → `adapted null 3 2 true`
- [ ] `node scripts/gen-rules-manifest.js --importar ../sentinel` → `novas 0 · preservadas 138+S · removidas 0` e o manifesto byte a byte igual (a curadoria sobrevive à reimportação)

**Runtime:**

- [ ] Comando (a prova antecipada de TC-CAT-1, no rascunho): para cada entrada com `ctx` e regra viva já existente (as AUDITLOG), `normalize(connector, raw)` → `compile(rule.definition, { knownKeys })` `.test` → `=== expect` em 100% das fixtures; imprimir `entradas N · fixtures N · divergentes 0`
- [ ] Comando: `node scripts/gen-rules-manifest.js --curar` de novo → `mudaram 0` (idempotente)

**Após concluir:** documentar findings (`F4-amostras`, `F4-material`, `F4-org-roles`, a tabela E/A/I/P/N, as cópias adaptadas nomeadas e a razão de cada `insufficient-data` do CF).

---

## ETAPA 5 — O recorte do CF nos packs de área, com bump, e a referência de fixtures gerada do manifesto (Complexidade: Alta)

**Arquivos:** `srv/packs/btp-auditlog-{identity,security,compliance,platform}.v1.json` (os que recebem regra CF), `content/rules-manifest.v1.json` (nada novo — é a fonte), `scripts/gen-rules-manifest.js` (`gerarReferencia`, o modo padrão), `test/fixtures/auditlog-payloads-referencia.json` (passa a GERADO), `test/_harness/adapters-golden.js` (`:65-73`), `test/lib/test-pack-areas.js` (TC-AREA-1, TC-AREA-8 e as premissas "toda regra é AUDITLOG"), `test/lib/test-pack-corpus.js` (contagens congeladas, se houver).

### 5.1 As regras nascem do manifesto, por script; só o texto é do executor

Script no rascunho (`etapa5-recorte.cjs`) que lê o manifesto e uma tabela `textos.json` (também no rascunho) e, para cada entrada com `ctx` e `connector === 'CF_EVENTS'`, acrescenta ao **fim** de `rules` do pack `ctx.pack` a regra:

```jsonc
{
  "ruleKey": "<ctx.ruleKey>",
  "catalog": { "id": "<id>", "connector": "CF_EVENTS", "variant": "<variant>" },
  "connectorType": "CF_EVENTS",
  "name": { "pt": "…", "en": "…" },                 // de textos.json
  "description": { "pt": "…", "en": "…" },          // de textos.json
  "criticality": "<CRITICIDADE[metadata.critLevelId]>",
  "cooldownMinutes": <o da casa AUDITLOG no mesmo pack (regra cujo catalog.id é o mesmo id e connector AUDITLOG), senão 30>,
  "notify": <metadata.notify>,
  "suppressionKeyFields": [ "<dedupKeyFields traduzido>" ],   // só quando metadata.dedupKeyFields existe — hoje só dev-deploy-sensitive-cf: ["actorGuid","targetGuid"]
  "definition": <translate(definition)>            // verbatim traduzida: when + aggregate quando houver (groupBy/distinctField traduzidos)
}
```

`textos.json` é preenchido pelo executor lendo o `README.md` da regra na referência: `name.pt` = "<name da casa AUDITLOG> (Cloud Foundry)" quando a casa existe no mesmo pack, senão o H1 do README sem o id; nas variantes por papel, o sufixo " — Space Manager" / " — Developer/Supporter"; `name.en` no mesmo registro dos nomes vivos (`Mass role collection revocation`); `description.pt`/`.en` = uma frase de `## O que detecta` e uma de `## Por que importa`, no registro das descrições vivas (duas frases, a segunda diz por que importa). Os textos inteiros vão para o anexo (`recorte.md`) — é o que o operador revisa no pente-fino. Nada mais na regra é digitado.

O script confere antes de gravar: `ruleKey` inédito nos 7 packs; `assertValid(pack)` do produto aceita o pack resultante (é o gate real: `knownKeys` da união, `suppressionKeyFields` pelo `assertKeyFields`); a definição traduzida compila com `knownKeys`; nenhuma chave de `requires` fora de `producersOf('CF_EVENTS')`.

### 5.2 Bump e os congelamentos

Em cada pack que recebeu regra: `"version": "1.0.0"` → `"1.1.0"`. `test/lib/test-pack-areas.js`: os conjuntos congelados de `ruleKey` por pack (TC-AREA-1, `:388-411`) ganham as chaves novas; `CONTEUDO_POR_VERSAO` (`:193-198`) ganha `'<pack>@1.1.0': '<hash>'` para cada pack tocado — o hash que a própria falha imprime (`:427`); as entradas `@1.0.0` **ficam** (são o registro do que foi). `test/lib/test-pack-corpus.js`: TC-PORT-5 e qualquer outro caso com contagem literal de regras do pack de SECURITY passa a contar as CF (ler o caso; ajustar o literal; registrar em findings).

### 5.3 A referência de fixtures passa a ser gerada

`gerarReferencia(manifesto, packs)` em `gen-rules-manifest.js` (o modo **padrão** do script): `{ _comentario, casos }` — `_comentario` = "GERADO de content/rules-manifest.v1.json por `npm run gen:manifest` — não editar; um caso por fixture das regras vivas dos packs (AUDITLOG e CF), mais os sintéticos de `nativeFixtures`"; `casos` = para cada regra viva dos 4 packs de área (ordem: identity, security, compliance, platform; regras na ordem do arquivo; gêmeas puladas — a casa responde pela chave) com `catalog` objeto → a entrada → cada fixture com `expect` booleano vira `{ ruleKey: <da regra>, origem: <fixture.origin>, casa: <fixture.expect>, raw: <fixture.raw> }` e, quando a entrada não é AUDITLOG, `connectorType: <connector>` (chave a mais só onde muda — os 56 casos de hoje mantêm o shape); no fim, os `nativeFixtures` como estão. `JSON.stringify(obj, null, 2) + '\n'`.

Regravar: `node scripts/gen-rules-manifest.js`. Provar no rascunho que **os 56 casos de antes continuam lá**: o multiconjunto de `(ruleKey, casa, JSON.stringify(raw))` do arquivo antigo (sha `5789f878de02fd93`, guardado no rascunho na ETAPA 0) é subconjunto do novo, com 56 elementos; o novo tem 56 + F casos, onde F = fixtures das entradas CF com `ctx` (todas com `connectorType: 'CF_EVENTS'`).

Consumidores: `test/_harness/adapters-golden.js:68-71` — `carregarCorpus('AUDITLOG')` passa a filtrar `casos.filter((c) => c.raw && (c.connectorType ?? 'AUDITLOG') === 'AUDITLOG')` (o corpus do AUDITLOG é o mesmo; `--conferir` continua `90 registro(s)`); o comentário `:18` e `:62` do harness diz que o arquivo é gerado do manifesto. `test/lib/test-pack-areas.js:691` — `normalize(caso.connectorType ?? 'AUDITLOG', caso.raw)`; `:676` — `40` → `40 + N`; `:670` — `56` → `56 + F` (os dois números vêm do manifesto: `N` = regras CF, `F` = fixtures CF; escrever os literais medidos e o porquê no comentário).

### 5.4 As premissas "toda regra de área é AUDITLOG"

Rodar `node test/lib/test-pack-areas.js` e, para cada caso vermelho cuja asserção pressupõe que toda regra de área é AUDITLOG ou vem do corpus descontinuado (candidatos medidos: TC-AREA-1 "toda regra AUDITLOG", TC-AREA-2 "bijeção corpus → áreas", TC-AREA-6, TC-AREA-9, TC-AREA-11/12/17), restringir a asserção às regras com `connectorType === 'AUDITLOG'` — nunca afrouxar o que ela prova sobre elas — e registrar cada ajuste na tabela de findings (`F5-areas`), com a linha. Caso vermelho por outro motivo é finding não trivial: parar e diagnosticar.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -c '"connectorType": "CF_EVENTS"' srv/packs/btp-auditlog-identity.v1.json` → anotar (= regras CF de IDENTITY: `access-principal-grant-cf-space-manager`, `access-principal-grant-cf-developer-supporter`, `access-principal-grant-self-cf`, `access-principal-revoke-cf-space-manager`, `access-principal-revoke-cf-developer-supporter`, `access-principal-revoke-self-cf`, `mass-role-revoke-cf` quando todas tiverem prova — 7); idem security (`conn-proxy-route-change-cf`, `cred-svckey-create-cf`, `cred-svckey-delete-cf`, `dev-deploy-sensitive-cf` — 4), platform (`mass-cf-cleanup`, `plat-env-create-cf`, `plat-env-delete-cf` — 3) e compliance (`audit-svc-deactivated-cf` — 1); a soma é N da ETAPA 4
- [ ] `grep -c '"version": "1.1.0"' srv/packs/btp-auditlog-identity.v1.json` → `1` (idem os packs tocados); `grep -c '"version": "1.0.0"' srv/packs/btp-auditlog-identity.v1.json` → `0`
- [ ] `grep -c '"suppressionKeyFields"' srv/packs/btp-auditlog-security.v1.json` → `1`; `grep -n '"actorGuid"' srv/packs/btp-auditlog-security.v1.json` → 1 linha (a chave de supressão de `dev-deploy-sensitive-cf`)
- [ ] `grep -c "@1.1.0" test/lib/test-pack-areas.js` → número de packs tocados; `grep -c "@1.0.0" test/lib/test-pack-areas.js` → `4`
- [ ] `grep -c "^function gerarReferencia" scripts/gen-rules-manifest.js` → `1`; `grep -n "GERADO de content/rules-manifest" test/fixtures/auditlog-payloads-referencia.json` → 1 linha; `grep -c "connectorType" test/fixtures/auditlog-payloads-referencia.json` → F
- [ ] `grep -n "c.connectorType ?? 'AUDITLOG'" test/_harness/adapters-golden.js` → 1 linha; `grep -n "caso.connectorType ?? 'AUDITLOG'" test/lib/test-pack-areas.js` → 1 linha
- [ ] `sha256sum srv/packs/btp-audit-baseline.v1.json srv/packs/btp-auditlog-corpus.v1.json | cut -c1-16` → `11a996b49935b9d3`, `dea4cdc5223477bd`

**Runtime:**

- [ ] Comando: `node -e "require('./srv/lib/content-packs').catalog();console.log('catalogo OK')"` → `catalogo OK` (o boot aceitaria os packs novos)
- [ ] Comando: o script do 5.3 → `56/56 casos antigos presentes · F casos CF · nativos 1`
- [ ] Comando: `node test/lib/test-pack-areas.js` → `OK`; `node test/lib/test-pack-corpus.js` → `OK`; `node test/_harness/adapters-golden.js --conferir` → `OK — 3 adaptador(es), 90 registro(s), 0 divergência(s)`
- [ ] Comando (o recorte é avaliado pelo motor real, no rascunho): para cada regra CF nova, cada fixture da entrada → `normalize('CF_EVENTS', raw)` → `compile(rule.definition, { knownKeys })` `.test` `=== expect`; e a disjunção: toda positiva de `…-space-manager` avalia `false` em `…-developer-supporter` e vice-versa → `regras N · fixtures F · divergentes 0 · disjunção OK`

**Após concluir:** documentar findings (`F5-areas`; a lista das N regras com pack, criticidade, cooldown e a origem do texto; as entradas CF do seed que não entraram, com o motivo).

---

## ETAPA 6 — A guarda de paridade e o `--check` dos derivados entram no lint (Complexidade: Alta)

**Arquivos:** `scripts/check-rules-manifest.js` (NOVO), `scripts/gen-rules-manifest.js` (`--check`), `package.json`.

### 6.1 `scripts/check-rules-manifest.js` — molde `criarGuarda`

`coletar(raiz)` faz TODO o I/O: lê o manifesto, os 5 packs vivos (`deprecated` fora), `producersOf` de cada identidade do índice (via `srv/connectors/normalize.js` — carrega cds e SDK, ~240 ms, aceito) reduzido a `{ [connector]: Set<key> }`, `catalogFields()` reduzido a `Set<key>`, e `translate`/`canon` de `gen-rules-manifest.js` (exportados para isto — consumidores: esta guarda e a suíte). `verificar(m)` é pura e devolve `problema(arquivo, linha, oQue, oQueFazer)` — a linha é a da entrada no manifesto (índice da `key` no arquivo) ou a da regra no pack. As invariantes, cada uma um bloco nomeado no código:

| # | Invariante | Acusa quando |
|---|---|---|
| I1 | status e classe no vocabulário | `status` fora de `STATUS` sem `unreviewed`; `unreviewed` presente ("classifique a entrada"); `reasonClass` fora do vocabulário; `reason` vazio fora de `equivalent` |
| I2 | `ctx` ⇔ `equivalent`/`adapted` | `ctx` em outro status; `equivalent`/`adapted` sem `ctx`, salvo `adaptation.kind === 'split'`; entrada com `ctx` sem fixture `expect === true` ou sem `expect === false`; fixture de entrada com `ctx` com `expect` não booleano ou sem `origin` |
| I3 | bijeção | `ctx` sem regra viva `pack/ruleKey`; regra viva com `catalog` sem entrada; regra viva sem `catalog` (`undefined`); duas regras (fora gêmea) com a mesma `catalog`; gêmea com `catalog` ≠ o da casa |
| I4 | paridade da definição | `equivalent`: `canon(translate(definition)) !== canon(rule.definition)`; `adapted`/`diff`: `what` vazio |
| I5 | requisitos produzidos | entrada com `ctx`: alguma chave de `requires` fora de `producersOf[connector]`; `connector` sem adaptador (I5 só vale para `AUDITLOG`, `CF_EVENTS`, `S4_EVENTS`) |
| I6 | metadados herdados | `metadata` presente e regra viva: `criticality !== CRITICIDADE[critLevelId]` sem `ctx.overrides.criticality.reason`; `notify !== metadata.notify` sem `overrides`; `suppressionKeyFields` ≠ `dedupKeyFields` traduzido (comparados como arrays; ausência dos dois lados é igualdade); `ctx.inherits` com `cooldownMinutes` e `dedupCooldownSec % 60 !== 0` ("não múltiplo de 60, nunca arredondado") ou `cooldownMinutes !== dedupCooldownSec / 60`; `appliesToCategory` presente e a definição do pack sem folha `category eq <valor>` sob o `all` de topo; `classId` presente, regra não gêmea, pack fora de `COMPLIANCE`, e `pack.area` fora de `areaByClass[classId]` sem `ctx.overrides.area.reason` |
| I7 | desdobramento | base `split`: papel de `metadata.doc.severity.byRole` sem alvo em `adaptation.roles`; alvo inexistente, sem `ctx`, ou sem `adaptation.kind === 'split-target'` apontando a base; `metadata.critLevelId` do alvo ≠ `byRole[role].critLevelId`; alguma fixture positiva de um alvo cujo `raw`, normalizado, casa a definição da regra de OUTRO alvo do mesmo desdobramento (a disjunção — `normalize` e `compile` vêm de `coletar`, aplicados lá; `verificar` recebe os vereditos prontos) |
| I8 | referência | entrada com `origin.doc` fora de `reference.docs`; `reference.docs` vazio |

`piso`: ≥ 100 entradas e ≥ 40 regras vivas com `catalog` objeto — menos que isso é medir o vácuo. `sumario`: `N entradas · E equivalent · A adapted · I insufficient-data · O out-of-scope · P proposal · U unreviewed · R regras vivas com proveniência`. `ok`: "todo conteúdo herdado tem proveniência, motivo, prova e paridade com o manifesto". `casos` (13, cada um sobre um MODELO mínimo válido que passa limpo — três entradas, duas regras, um desdobramento): (1) `unreviewed` → acusa `classifique`; (2) `ctx` em `proposal` → acusa; (3) regra viva sem `catalog` → acusa; (4) `catalog` para entrada inexistente → acusa; (5) `equivalent` com definição do pack diferente → acusa; (6) `requires` com chave que a origem não produz → acusa (o caso da DT: `isSystemUser` numa entrada CF com `producersOf.CF_EVENTS` sem ela); (7) `criticality` ≠ mapa sem `overrides` → acusa; (8) `split` com papel sem alvo → acusa; (9) positiva de um alvo casando outro alvo → acusa; (10) `inherits` cooldown com 90 s → acusa `não múltiplo de 60`; (11) controle: modelo íntegro → limpo; (12) controle: `overrides.criticality` com `reason` → limpo; (13) controle: `cooldownMinutes` diferente do da referência sem `inherits` → limpo (editorial). `module.exports = { coletar, verificar }`; `--self-test` e `executar()` como `check-tipo-fora-do-adaptador.js:181-188`.

### 6.2 `gen-rules-manifest.js --check`

Gera a referência em memória e compara com o arquivo (texto); diferença → exit 1 com `derivado defasado — rode npm run gen:manifest` e a primeira linha divergente. Sem manifesto → exit 1 (nunca "nada a conferir").

### 6.3 `package.json`

```json
"gen:manifest": "node scripts/gen-rules-manifest.js",
"lint:guardas": "<os 13 de hoje> && node scripts/gen-rules-manifest.js --check && node scripts/check-rules-manifest.js"
```

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c "^function coletar" scripts/check-rules-manifest.js` → `1`; `grep -c "^function verificar" scripts/check-rules-manifest.js` → `1`; `grep -c "criarGuarda(" scripts/check-rules-manifest.js` → `1`; `grep -c "nome: '" scripts/check-rules-manifest.js` → `14` (os 13 casos + o nome da guarda)
- [ ] `grep -c "translate, canon" scripts/gen-rules-manifest.js` → `1` (no `module.exports`); `grep -c "require('./gen-rules-manifest')" scripts/check-rules-manifest.js` → `1`
- [ ] `node -e "const s=require('./package.json').scripts;console.log(s['lint:guardas'].split('&&').length,'gen:manifest' in s)"` → `15 true`
- [ ] `node --check scripts/check-rules-manifest.js` → sem erro; `node scripts/check-autoprova.js` → OK (os dois scripts novos declaram e chamam `selfTest`)

**Runtime:**

- [ ] Comando: `node scripts/check-rules-manifest.js` → exit 0; última linha `[check-rules-manifest] OK — 138+S entradas · E equivalent · A adapted · I insufficient-data · 39 out-of-scope · P proposal · 0 unreviewed · 44+N regras vivas com proveniência`; `node scripts/check-rules-manifest.js --self-test` → exit 0 com `13` casos (`10 mutação(ões) detectada(s), 3 controle(s) negativo(s) limpo(s)`)
- [ ] Comando: `node scripts/gen-rules-manifest.js --check` → exit 0; trocar um `casa` no arquivo gerado → exit 1 nomeando a linha; regravar com `npm run gen:manifest` → exit 0
- [ ] Comando (a guarda morde a árvore real): no rascunho, uma cópia do manifesto com `status: 'unreviewed'` numa entrada e `check-rules-manifest.js <cópia da raiz>` → exit 1 nomeando a `key`; uma cópia do pack de identity com uma folha trocada em `access-group-create` → exit 1 com I4 nomeando `btp-auditlog-identity/access-group-create`
- [ ] Comando: `npm run lint` → exit 0 (15 guardas)

**Após concluir:** documentar findings.

---

## ETAPA 7 — Metadado validado junto da condição; o ramo v1 fecha (Complexidade: Média)

**Arquivos:** `srv/lib/content-packs.js`, `srv/lib/rule-evaluator.js`.

### 7.1 `content-packs.js` — `assertValid`

`:20` — `const { pickText, translationViolations } = require('./i18n-content');`. Depois de `:19` (imports), a constante `const CRITICIDADES = Object.freeze(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);` com o comentário "o enum de `db/schema.cds` (`Criticality`), repetido aqui porque o catálogo é validado sem CDS". Dentro do laço de regras, **depois** de `keys.add(rule.ruleKey)` (`:192`) e antes do bloco de `twinOf` (`:195`):

```js
    // Metadado inválido instalaria uma regra que o banco recusa (enum) ou que o
    // classificador lê torto (cooldown texto, aviso "yes") — e o pack passaria
    // pelo boot. A recusa é aqui, com a regra e o campo nomeados.
    if (rule.criticality !== undefined && !CRITICIDADES.includes(rule.criticality)) {
      throw invalidPack(`regra '${nome}': 'criticality' inválida: ${JSON.stringify(rule.criticality)} (aceitas: ${CRITICIDADES.join(', ')})`);
    }
    if (rule.cooldownMinutes !== undefined && !(Number.isInteger(rule.cooldownMinutes) && rule.cooldownMinutes >= 0)) {
      throw invalidPack(`regra '${nome}': 'cooldownMinutes' deve ser inteiro ≥ 0`);
    }
    if (rule.notify !== undefined && typeof rule.notify !== 'boolean') {
      throw invalidPack(`regra '${nome}': 'notify' deve ser booleano`);
    }
    for (const campo of ['name', 'description']) {
      const v = translationViolations(rule[campo], `${campo}`);   // string crua continua aceita (ADR-0032); objeto exige os dois idiomas
      if (v.length) throw invalidPack(`regra '${nome}': ${v.join('; ')}`);
    }
    if (rule.catalog !== undefined && rule.catalog !== null) {
      for (const k of ['id', 'connector', 'variant']) {
        if (typeof rule.catalog[k] !== 'string' || !rule.catalog[k]) throw invalidPack(`regra '${nome}': 'catalog.${k}' obrigatório`);
      }
    }
```

O docblock de `assertValid` (`:134-147`) ganha a frase: metadado é validado junto da condição — a resolução da proveniência (se a entrada existe no manifesto) é da guarda do lint, que tem o manifesto; aqui só a forma.

### 7.2 `rule-evaluator.js` — o ramo v1 confere o vocabulário

`:633-636`:

```js
  // ANTES
  const { field, operator, value } = def;
  if (!field || typeof field !== 'string' || !field.trim()) {
    throw invalidDefinition("'field' é obrigatório");
  }
  // DEPOIS — a MESMA recusa da folha da árvore (assertShape): chave que não existe
  // no vocabulário nunca casa, e a regra v1 instalaria muda. Só com `knownKeys`:
  // a classificação compila o snapshot sem vocabulário e não muda.
  const { field, operator, value } = def;
  if (!field || typeof field !== 'string' || !field.trim()) {
    throw invalidDefinition("'field' é obrigatório");
  }
  const conhecidas = vocabularioDe(opts);
  if (conhecidas && !conhecidas.has(field)) {
    throw invalidDefinition(`'${field}' não existe no vocabulário avaliável`);
  }
```

O docblock de `compile` (`:560-575`) diz que o modo v1 continua congelado na **semântica** e ganhou a mesma conferência de vocabulário dos outros dois modos.

### Validação da Etapa 7

**Estática:**

- [ ] `grep -c "^const CRITICIDADES" srv/lib/content-packs.js` → `1`; `grep -c "'cooldownMinutes' deve ser inteiro" srv/lib/content-packs.js` → `1`; `grep -c "'notify' deve ser booleano" srv/lib/content-packs.js` → `1`; `grep -c "translationViolations" srv/lib/content-packs.js` → `2`; `grep -c "rule.catalog" srv/lib/content-packs.js` → `3`
- [ ] `grep -c "vocabularioDe(opts)" srv/lib/rule-evaluator.js` → `5`; `grep -c "não existe no vocabulário avaliável" srv/lib/rule-evaluator.js` → `5`
- [ ] `node --check srv/lib/content-packs.js` → sem erro; `node --check srv/lib/rule-evaluator.js` → sem erro
- [ ] `sha256sum srv/lib/classifier.js | cut -c1-16` → o da ETAPA 0.4 (a classificação não foi tocada)

**Runtime:**

- [ ] Comando: `node -e "require('./srv/lib/content-packs').catalog();console.log('OK')"` → `OK` (os 7 packs de hoje passam)
- [ ] Comando (as cinco recusas, no rascunho): um pack válido mínimo mutado UMA vez por chamada — `criticality: 'URGENT'`; `cooldownMinutes: '60'`; `notify: 'yes'`; `name: { pt: 'só pt' }`; `catalog: { id: 'X' }` — cada `assertValid` lança `content_pack_invalid` com a regra e o campo na mensagem → `5 recusas, 5 nomeadas`
- [ ] Comando: `node -e "const {compile}=require('./srv/lib/rule-evaluator');const k=['category'];const v1={field:'inexistente',operator:'EQ',value:'x'};const arv={when:{field:'inexistente',op:'eq',value:'x'}};const t=(d)=>{try{compile(d,{knownKeys:k});return 'passa'}catch(e){return e.code}};console.log(t(v1),t(arv),(()=>{try{compile(v1);return 'passa'}catch(e){return e.code}})())"` → `rule_definition_invalid rule_definition_invalid passa` (os dois modos recusam com vocabulário; sem vocabulário a v1 continua compilando)
- [ ] Comando: `node test/lib/test-rule-dsl.js` → `OK`; `node test/lib/test-pack-areas.js` → `OK`; `node test/lib/test-pack-corpus.js` → `OK`; `node test/integration/test-error-locale.js` → `OK`

**Após concluir:** documentar findings.

---

## ETAPA 8 — Suíte: TC-CAT-1..13 e a prova por mutação (Complexidade: Alta)

**Arquivos:** `test/lib/test-rules-manifest.js` (NOVO).

Node puro (sem cds — o manifesto, os packs e as funções puras bastam; `normalize` e `producersOf` carregam o registry pela fachada), contrato 0/N/FAIL com o fecho `OK — ${passed} caso(s), nenhum falhou.` (`check-harness`). Cabeçalho no molde de `test-adapters.js:1-64`: o que a suíte protege (a paridade pack × manifesto que nenhuma comparação de nomes alcança; a prova das fixtures contra o motor real; a curadoria que sobrevive à reimportação) e a tabela das mutações. Os IDs do PLAN §5.1, um `check` por linha:

| # | O que afirma |
|---|---|
| TC-CAT-1 (TC-MRA-16) | para cada entrada com `ctx`, cada fixture com `expect` booleano: `normalize(entry.connector, raw)` → `compile(<definition da regra viva>, { knownKeys: catalogFields().map(f => f.key) }).test(...)` `=== expect`; ≥ 1 positiva e ≥ 1 negativa por entrada; total de fixtures ≥ 56 + F |
| TC-CAT-2 | `verificar(coletar(ROOT))` → `[]`; `selfTest` da guarda → os 13 casos como declarados (10 acusam, 3 limpos) |
| TC-CAT-3 | cópia do modelo com uma entrada `unreviewed` → `verificar` acusa nomeando a `key` e "classifique" |
| TC-CAT-4 | entrada CF com `requires: ['isSystemUser']` e `producersOf` dublado sem a chave para `CF_EVENTS` → acusa "não é produzida por CF_EVENTS"; com o `producersOf` real → limpo |
| TC-CAT-5 | corpus do CF (13): `isSystemUser` presente em 100% das saídas e última chave; `'true'` nos 5 técnicos, `'false'` nos 8 humanos; `contaTecnica('sb-x')`, `contaTecnica('')`, `contaTecnica('5a4c25e7-4c9d-4b64-9f2b-3a1e8f0f2f11')` → `true`; `contaTecnica('ana@empresa.com')` → `false` |
| TC-CAT-6 | as duas bases `split`: cobertura dos 3 papéis, criticidade `HIGH`/`MEDIUM` nos alvos, e a disjunção pelas fixtures (positiva de um alvo é `false` no outro) |
| TC-CAT-7 | os 5 packs inválidos da ETAPA 7 → 5 `content_pack_invalid` nomeando regra e campo; os 7 packs reais → `catalog()` sem lançar |
| TC-CAT-8 | v1 e árvore com `inexistente` → `rule_definition_invalid` nos dois com `knownKeys`; v1 sem `knownKeys` compila |
| TC-CAT-9 | `gerarReferencia(manifesto, packs)` byte a byte igual ao arquivo em disco; os 56 casos gravados no literal `CASOS_ANTES` (sha `5789f878de02fd93`, o multiconjunto de `(ruleKey, casa, raw)` copiado do arquivo antigo) ⊆ os casos gerados |
| TC-CAT-10 | referência mínima em `mkdtemp`: `importar` 2× idêntico; `status` gravado à mão sobrevive; bloco editado → `unreviewed` + antigo removido |
| TC-CAT-11 | `verificar` sobre modelo com `dedupCooldownSec: 90` + `inherits` → acusa "não múltiplo de 60"; `dedupKeyFields: ['actor.guid']` com pack `['actorGuid']` → limpo, com `['actor.guid']` → acusa |
| TC-CAT-12 | `grep`-equivalente em Node: nenhum arquivo de `srv/`, `scripts/`, `test/` contém `require(` com `sentinel`; `require.cache` após carregar esta suíte não tem caminho fora de `ROOT` (exceto `node_modules`) |
| TC-CAT-13 (retrocompat) | com `_setPacksDir` apontando para uma cópia dos packs em `1.0.0` **sem** as regras CF: `syncPlan(<pack 1.1.0 real>, <instaladas derivadas da cópia>)` → `toCreate` = as regras CF do pack, `toUpdate: []`, `toDeactivate: []`; `suppressionKeyFields` de `dev-deploy-sensitive-cf` normalizado como string JSON no `contentOf` |

Mutações — **12 mutações** (`M-CAT-1..12`), cada uma revertida por sha antes da seguinte (Diretiva 14):

| # | Mutação (arquivo · trecho) | Caso que TEM de cair |
|---|---|---|
| M-CAT-1 | `check-rules-manifest.js`: o bloco I5 (`requires` ⊆ produtores) removido | TC-CAT-4 |
| M-CAT-2 | `CF_EVENTS/normalize.js`: `contaTecnicaCf` sem o passo `tipo !== 'user'` + `gen:adapters` | TC-CAT-5 e TC-CAT-1 (a negativa `actor.type: system` casa) |
| M-CAT-3 | `content-packs.js`: a recusa de `criticality` removida | TC-CAT-7 |
| M-CAT-4 | `rule-evaluator.js`: `const conhecidas = null` no ramo v1 | TC-CAT-8 |
| M-CAT-5 | manifesto (cópia): um papel do `split` sem alvo | TC-CAT-6 e TC-CAT-2 |
| M-CAT-6 | `btp-auditlog-identity.v1.json`: uma folha de `access-group-create` trocada, manifesto intacto | TC-CAT-2 (I4) e TC-AREA-2 |
| M-CAT-7 | `gen-rules-manifest.js`: `--check` compara só `ruleKey`, ignora `raw` | TC-CAT-9 |
| M-CAT-8 | `gen-rules-manifest.js`: `importar` regrava `status` a partir da proposta | TC-CAT-10 |
| M-CAT-9 | `check-rules-manifest.js`: I1 aceita `unreviewed` | TC-CAT-3 |
| M-CAT-10 | `check-rules-manifest.js`: cooldown herdado por `Math.round(sec / 60)` | TC-CAT-11 |
| M-CAT-11 | `CF_EVENTS/normalize.js`: o campo `isSystemUser` movido para o MEIO de `CF_FIELDS` + `gen:adapters` | TC-ADP-2 (golden do CF) e TC-CAT-5 |
| M-CAT-12 | `btp-auditlog-security.v1.json`: `suppressionKeyFields: ["actor.guid","target.guid"]` sem traduzir | TC-CAT-2 (I6) e TC-PORT-3 (`assertValid` recusa a chave) |

Script no rascunho (`etapa8-mutacoes.cjs`, molde: o da E4b): sha antes, aplicar sobre o conteúdo normalizado devolvendo o fim de linha do arquivo, `gen:adapters` quando a mutação toca adaptador, rodar a suíte nomeada, capturar exit, reverter, sha depois, uma linha por mutação. Tudo vai para a tabela de findings.

### Validação da Etapa 8

**Estática:**

- [ ] `grep -c "TC-CAT-" test/lib/test-rules-manifest.js` → ≥ `26` (13 no cabeçalho + 13 nos casos); `grep -c "M-CAT-" test/lib/test-rules-manifest.js` → ≥ `12`
- [ ] `node scripts/check-harness.js` → OK; `node scripts/check-exports-sem-consumidor.js` → OK

**Runtime:**

- [ ] Comando: `node test/lib/test-rules-manifest.js` → `OK — 13 caso(s), nenhum falhou.`
- [ ] Comando: a bateria — 12 linhas `M-CAT-1 … CAIU TC-CAT-… · sha revertido` até `M-CAT-12`, coladas na tabela de findings; `git status --short srv/ scripts/ test/ content/` depois da última reversão igual ao de antes da bateria

**Após concluir:** documentar findings.

---

## ETAPA 9 — Documentos: arquitetura, API 01/02/03, o anexo com a tabela de variantes (Complexidade: Média)

**Arquivos:** `docs/architecture/catalogo-de-regras-compartilhado.md` (NOVO), `docs/api/01_Motor_de_Regras.md` (`:465`), `docs/api/02_Ingestao_e_Fontes.md` (`:81`), `docs/api/03_Classificacao_e_Notificacao.md` (§6), `docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/{README.txt,variantes.md,recorte.md}` (NOVOS), `docs/INDEX.md` (gerado).

### 9.1 `docs/architecture/catalogo-de-regras-compartilhado.md`

Cabeçalho na convenção do `gen-index` (`# Título` + primeira linha não vazia como resumo). Estado e contrato, regra normativa só por link (`lint-regra-uma-sede`):

1. O que é o manifesto e onde vive (`content/`, por quê); a referência lida como dado; revisão e hash por documento.
2. O formato — o exemplo do PLAN §3.2 atualizado com o que a execução gravou (uma entrada real, encurtada), a ordem das chaves, `nativeFixtures`.
3. Os cinco status e as cinco classes de motivo, com a regra que os decide (R-A..R-I) em prosa curta; `unreviewed` como estado transitório que o lint recusa.
4. O que o pack herda e o que é editorial (a tabela do PLAN §3.4 como estado: criticidade e aviso herdados, cooldown editorial, chave de supressão traduzida, área por classe); o desdobramento por papel e a prova de disjunção.
5. As duas guardas e o gerado: o que `check-rules-manifest` acusa (I1–I8, uma linha cada), o que `gen-rules-manifest --check` compara, e por que a referência de fixtures é gerada.
6. O caminho de uma regra nova de conteúdo: entrada (importação ou reimportação) → curadoria → regra de pack com `catalog` → fixtures → `npm run gen:manifest` → bump; e o de uma reimportação (o relatório, `unreviewed`, a guarda).
7. O enriquecimento do CF e as divergências deliberadas que ficam (PLAN §3.5, em prosa).
8. Referências: ADR-0022, ADR-0034 r.5, ADR-0039, master §4.5, PLAN E5 (link para `PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md` em `../work/` — a ETAPA 13 reancora), docs de API 01/02/03, `adaptadores-de-eventos.md`.

### 9.2 API

- `docs/api/01_Motor_de_Regras.md:465` — a linha de `classId` passa a: "`classId` (família) | registrado no manifesto (`metadata.classId`); decide a **área do pack** pela tabela classe → área do manifesto — o `ruleKey` é editorial (medido: começa pela classe em 22 das 37 regras com seed)". Depois da tabela (`:470`), uma frase: o importador é `scripts/gen-rules-manifest.js`, e a tabela é a política `policy` do manifesto (link para a doc de arquitetura).
- `docs/api/02_Ingestao_e_Fontes.md:81` — o parágrafo ganha: "O CF também deriva `isSystemUser`, em três passos (heurística do produto sobre o nome do ator; ator que não é `user`; a conta de plataforma emitida como `user`) — `always`, última chave do JSON." `grep -c "isSystemUser"` passa a 2.
- `docs/api/03_Classificacao_e_Notificacao.md` §6, depois de `:120`: parágrafo "**De onde vem o conteúdo gerenciado.**" — cada regra viva de pack aponta (`catalog`) para uma entrada do manifesto importado do catálogo de referência, com status, motivo e fixtures; o lint prova a paridade; link para a doc de arquitetura. `installContentPack`/`listContentPacks` não mudam.

### 9.3 O anexo

`README.txt` no molde de `docs/work/anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/README.txt`: primeiro o objetivo do PLAN, depois o que ele não produz e onde vive, depois o índice — `importacao.txt` (ETAPA 1), `variantes.md` (gerado por `node scripts/gen-rules-manifest.js --relatorio docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/variantes.md`: cabeçalho com as contagens por status, a nota do cooldown editorial com referência × produto por regra, e a tabela `id · conector · variante · status · classe do motivo · motivo · pack/ruleKey · fixtures (+/−)`, ordenada por família/id/conector/variante), `recorte.md` (as N regras CF: pack, `ruleKey`, criticidade, aviso, cooldown, chave de supressão, os textos pt/en e a origem de cada um — para o pente-fino). Cada arquivo com o comando ou a etapa que o produziu.

### 9.4 Gerar

`npm run gen:index`; `npm run gen:openapi -- --check` continua verde (nenhum contrato mudou).

### Validação da Etapa 9

**Estática:**

- [ ] `ls docs/architecture/catalogo-de-regras-compartilhado.md docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/README.txt docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/variantes.md docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/recorte.md` → 4 existem; `grep -c "^## " docs/architecture/catalogo-de-regras-compartilhado.md` → ≥ `7`
- [ ] `grep -c "^| " docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/variantes.md` → 138 + S + 2 (uma linha por entrada, cabeçalho e separador); `grep -c "| insufficient-data |" docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/variantes.md` → I; `grep -c "| out-of-scope |" docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/variantes.md` → `39`
- [ ] `grep -n "prefixo da chave de catálogo" docs/api/01_Motor_de_Regras.md` → sem saída; `grep -c "gen-rules-manifest" docs/api/01_Motor_de_Regras.md` → `1`; `grep -c "isSystemUser" docs/api/02_Ingestao_e_Fontes.md` → `2`; `grep -c "catalogo-de-regras-compartilhado" docs/api/03_Classificacao_e_Notificacao.md` → `1`; `grep -c "catalogo-de-regras-compartilhado" docs/api/01_Motor_de_Regras.md` → `1`
- [ ] `npm run lint:docs` → exit 0 (links, `regra-uma-sede`, `gen-index --check`, `gen-openapi --check`, `check-prompt-validacoes`)

**Runtime:** n/a (only static) — documentação e artefatos gerados; nenhum caminho de código.

**Após concluir:** documentar findings.

---

## ETAPA 10 — Deploy do backend no DEV e a cadeia de observação (Complexidade: Alta)

**Arquivos:** somente execução (`mta_archives/`, sessão autenticada, `cf logs`, a sonda no droplet).

A cadeia do PLAN §5.2 — os oito elos — com a sessão de `/sessao-dev`. Segredos: Diretiva 15. A única escrita no tenant que esta etapa faz é declarada: `installContentPack` para os packs de área ainda não instalados (0.5-b); a matriz gerenciada nasce inativa e nenhum aviso é disparado.

### 10.1 Build e deploy (RUNBOOK_DEV_HANA_FREE §3)

```bash
npm test                                             # sem regressão vs ETAPA 0.5
rm -rf gen; npm run build > build.log 2>&1; echo $?  # 0; "[adapters] índice OK — 3 adaptador(es)" antes do cds build e "[adapters] pacote OK" depois
mbt build                                            # binário GLOBAL; CWD na raiz (nunca dentro de gen/)
cf deploy mta_archives/mav-context-engine_1.0.0.mtar
cf apps                                              # mav-ctx-srv, mav-ctx-worker, mav-ctx-mtx: started
```

Anotar `DEPLOY_ISO` (instante do `cf deploy` terminar, UTC). Instalar os packs de área que faltavam (`POST …/main/installContentPack { packId }`, com `x-csrf-token`); anotar o `matrixId` devolvido e conferir `RuleMatrices(<id>).active === false`.

### 10.2 A cadeia

| # | Elo | Comando | Esperado | Se quebrar |
|---|---|---|---|---|
| 1 | Lint e build guardam | `npm run lint` → 15 guardas com `[check-rules-manifest] OK — …`; as duas linhas `[adapters]` no `build.log` | exit 0 | guarda acusa → a entrada ou o pack que ela nomeia; índice → `npm run gen:adapters` |
| 2 | Boot dos dois processos | `cf logs mav-ctx-srv --recent \| grep "\[adapters\] composição"` e o mesmo no worker; `cf logs mav-ctx-srv --recent \| grep -c content_pack_invalid` | `[adapters] composição: AUDITLOG, S4_EVENTS, CF_EVENTS (contrato 1)` nos dois, instante > `DEPLOY_ISO`; `0` | `content_pack_invalid` → o `assertValid` novo reprovou um pack no pacote: a mensagem nomeia regra e campo — **finding crítico**, corrigir e redeployar |
| 3 | O sync cria as regras CF | `cf logs mav-ctx-worker --recent \| grep "\[pack-sync\]"` depois da próxima passada da política (`WORKER_POLICY_INTERVAL_MS`, 10 min) | `regra '<nome>' criada (pack btp-auditlog-identity v1.0.0 → v1.1.0 (regra nova))` para cada regra CF do pack instalado; `matriz do pack … republicada (v2 — …)`; `… sincronizado — v1.1.0: 0 atualizada(s), N criada(s), 0 desativada(s)` | sem linha em 12 min → o pack não está instalado (10.1) ou a versão não subiu no pacote (`grep '"version"' gen/srv/srv/packs/btp-auditlog-identity.v1.json`) |
| 4 | **SQL bruto** — as regras persistidas | sonda no droplet (molde: `scripts/probe-areas-runtime.js`): `SELECT ruleKey, connectorType, criticality, cooldownMinutes, suppressionKeyFields FROM mav_context_Rules WHERE pack_packId = 'btp-auditlog-security' AND connectorType = 'CF_EVENTS'` (idem identity, platform, compliance) | uma linha por regra CF do pack; `dev-deploy-sensitive-cf` com `["actorGuid","targetGuid"]` como texto JSON e `notify = false`; criticidade = a do pack | 0 linhas → `toCreate` vazio (`ruleKey` colidiu); `suppressionKeyFields` nula → `normalizeValue` não recebeu o array |
| 5 | **SQL bruto** — o evento CF enriquecido | com fonte CF habilitada (0.5-d): `SELECT normalized FROM mav_context_Events WHERE source_ID = '<fonte CF>' ORDER BY occurredAt DESC LIMIT 1` depois do próximo SCAN | `normalized` termina em `"isSystemUser":"true"` ou `"false"` | chave ausente → pacote sem o `CF_EVENTS/normalize.js` novo; no meio → ordem de `CF_FIELDS`. Sem fonte CF no tenant: o elo é coberto pelo 7 e a ausência é registrada (não é `DT-VALIDATION-RUNTIME-PENDING`: o normalizador deployado é exercitado pela ingestão push da E4a e pelo golden; o que muda é dado, provado no elo 7) |
| 6 | Catálogo servido | `GET …/main/listRuleAttributes()` (`Accept-Language: en`) → `v = body.value` | `v.length === 40`; projeção às seis chaves antigas deepStrictEqual a `<rascunho>/listRuleAttributes.antes.json`; `v.find(a => a.key === 'isSystemUser').producers.map(p => p.connectorType)` = `['AUDITLOG', 'CF_EVENTS']`, os dois `always` | 1 produtor → o campo não entrou em `CF_FIELDS` no pacote |
| 7 | Simulação no serviço deployado | `POST …/main/dryRunRule` com `definition` = a de `access-principal-grant-cf-space-manager` (lida do pack) e `sampleEvents` = `[normalize('CF_EVENTS', positiva).normalized, normalize('CF_EVENTS', negativa).normalized]` das fixtures do manifesto (parseadas) | `matched: 1`; a explicação nomeia `isSystemUser` no nó que decide; repetir com a definição da `…-developer-supporter` e as MESMAS amostras → `matched: 0` (a disjunção, no ar) | `matched: 2` → a negativa não é negativa no ar: divergência entre o normalizador local e o deployado — **PARAR** |
| 8 | O caminho do app | `GET /ctx-rules/odata/v4/main/Rules?$filter=origin eq 'PACK' and connectorType eq 'CF_EVENTS'&$count=true` pela rota do approuter do assinante (a que `apps/ctx-rules/webapp/model/backend.js` usa), com a sessão | `@odata.count` = N; sem sessão a rota não devolve dados | `401` → sessão expirada; `0` → elo 4 |

Elo 8 é dado pelo caminho do app, não pixel: nenhuma tela muda (PLAN §9); nenhuma `DT-VALIDATION-RUNTIME-PENDING` de tela nasce aqui.

### Validação da Etapa 10

**Estática:**

- [ ] `ls mta_archives/mav-context-engine_1.0.0.mtar` → existe, com `mtime` desta execução; `grep -c '"version": "1.1.0"' gen/srv/srv/packs/btp-auditlog-identity.v1.json` → `1`; `node scripts/gen-adapters-index.js --packaged` → exit 0
- [ ] `cf app mav-ctx-srv` e `cf app mav-ctx-worker` → instância `#0` em `running`

**Runtime:**

- [ ] Os oito elos com o output observado colado na tabela de findings (as linhas de log com instante, os números dos elos 4/6/8, o `matched` do elo 7 nas duas chamadas, e a forma do elo 5 — evento real ou a nota de ausência de fonte CF)
- [ ] Token cacheado apagado (`ls <rascunho>/token.txt` → não existe); nenhum arquivo do rascunho nem do anexo contém `PROBE_PASS` nem `clientsecret`

**Após concluir:** documentar findings.

---

## ETAPA 11 — Revisão adversarial da entrega, só com agentes de leitura (Complexidade: Média)

**Arquivos:** os tocados pelas ETAPAs 1–10; correções voltam à etapa de origem.

Diretiva 17: `agentType: 'Explore'`, regra de ouro proibindo alteração no topo de cada prompt, impressão digital de todos os arquivos versionáveis antes e depois (`0 mudados`, ou a revisão não vale). Lentes mínimas, com céticos independentes por achado (maioria decide):

1. **Manifesto que mente** — entrada `equivalent` cuja regra difere em algo que `canon` não vê (ordem de `all`, valor com espaço); `adapted/diff` cujo `what` não descreve a diferença real; `insufficient-data` cujo motivo não é o motivo; `proposal` que na verdade tem seed.
2. **Sede dupla** — `source` sobrando ao lado de `catalog`; texto de regra CF copiado da referência sem adaptação declarada; `areaByClass` no manifesto **e** noutro lugar; a tabela de equivalência da doc de API 01 dizendo algo diferente de `policy`.
3. **Contrato que a suíte não defende** — varredura de neutralização de `check-rules-manifest.js`: cada `problemas.push(` de uma linha → `void (`, uma por vez, `test-rules-manifest.js` a cada uma; e as cinco recusas novas de `assertValid` mais a do ramo v1, uma por vez → cada uma derruba um caso. Esperado: **0 sobreviventes**.
4. **Texto que mente** — docblocks de `gen-rules-manifest.js`, `check-rules-manifest.js`, `kit.js`, os dois `normalize.js`, `content-packs.js`, `rule-evaluator.js`; a doc de arquitetura nova; os cabeçalhos de `test-rules-manifest.js` e `test-pack-areas.js`; o `_comentario` da referência gerada; o `README.txt` do anexo — cada frase confere com o código de agora?
5. **Consumidor esquecido** — quem mais lê o arquivo do pack (`installContentPack` em `srv/service.js:1955`, `syncInstalledPacks`, `localizedTextIndex`, `catalogOrder`, `ensureManagedMatrix`) trata `catalog` como campo desconhecido sem efeito? Quem lê `test/fixtures/auditlog-payloads-referencia.json` além dos dois consumidores medidos (`grep -rln`)? O shell lê `Rules.connectorType` como filtro e não como lista (`grep -rn "CF_EVENTS" ../mav-context-engine-shell/apps --include=*.js` fora de `dist/` → só dado/testes)?
6. **Fixture que mente** — positiva que casa por acidente (folha `category` sozinha decidiria?), negativa que é negativa por um campo que não é o que a variante distingue, `origin` que não descreve a diferença, `guid` sintético colidindo entre fixtures.
7. **Âncoras** — `npm run lint` (15 guardas) e `npm run lint:docs` **depois** de cada correção; `sha256sum` dos seis arquivos de 0.4 iguais; `check-prompt-validacoes --prompt docs/work/PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO.md` → OK (todo `grep -c` deste PROMPT re-executado contra a árvore).

Para cada lente, uma linha na tabela de findings (`Info` quando limpa, com o comando que mediu). Correção decorrente re-roda a validação da etapa de origem. Achado confirmado fora do escopo → DT nova na ETAPA 13.

### Validação da Etapa 11

**Estática:**

- [ ] Uma linha por lente na tabela de findings; `npm run lint` e `npm run lint:docs` → exit 0 depois da última correção; a impressão digital: `N arquivos · 0 mudados` pelos agentes

**Runtime:**

- [ ] Comando: `node test/lib/test-rules-manifest.js && node test/lib/test-pack-areas.js && node test/lib/test-adapters.js && node test/lib/test-pack-corpus.js` → todos `OK`, depois da última correção; a varredura de neutralização → `0 sobreviventes`

**Após concluir:** documentar findings.

---

## ETAPA 12 — Validação consolidada (Complexidade: Baixa)

**Arquivos:** somente execução.

Registrar o baseline da ETAPA 0.5 **antes** de atribuir qualquer falha a esta entrega — só contam regressões introduzidas aqui.

**Runtime (obrigatória):**

- [ ] `npm test` → `79 suíte(s): 78 pass, 0 fail, 1 skip` (78 de antes + `test-rules-manifest.js`); anotar as contagens na tabela de findings
- [ ] `npm run lint` → exit 0 (15 guardas); `npm run lint:docs` → exit 0; `node scripts/check-exports-sem-consumidor.js --diff HEAD` → sem acusação; `node scripts/check-autoprova.js` → OK; `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO.md` → OK
- [ ] `npm run build` → exit 0 com as duas linhas `[adapters]` (já rodado na ETAPA 10; repetir só se algo mudou depois)
- [ ] `sha256sum srv/lib/pack-sync.js srv/service.js srv/lib/classifier.js srv/lib/rule-definition.js srv/connectors/adapters/compose.js srv/connectors/adapters/S4_EVENTS/normalize.js | cut -c1-16` → iguais aos da ETAPA 0.4
- [ ] `node test/_harness/adapters-golden.js --conferir` → `OK — 3 adaptador(es), 90 registro(s), 0 divergência(s)`; `sha256sum test/fixtures/adapters/golden/AUDITLOG.json test/fixtures/adapters/golden/S4_EVENTS.json test/fixtures/adapters/golden/catalogo.json | cut -c1-16` → `21e29b97db373d42`, `71c58c300c989ddf`, `09f366040f21a115`
- [ ] `grep -rn "require(.*sentinel" srv/ scripts/ test/` → sem saída; `grep -rln "PROBE_PASS\|clientsecret" docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/ content/` → sem saída
- [ ] `node -e "const t=Date.now();require('./srv/lib/content-packs').catalog();console.log(Date.now()-t)"` → anotar (o `assertValid` novo sobre os 7 packs; teto 1000 ms — o boot já carrega cds)
- [ ] Comando impossível no ambiente do executor → `DT-VALIDATION-RUNTIME-PENDING-<NN>` (comando + output esperado + bloqueador de arquivamento)

---

## ETAPA 13 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md`, este PROMPT + o PLAN (os dois vão para `done/`), `docs/architecture/catalogo-de-regras-compartilhado.md` (um link).

> Última etapa, sempre. **Operações git (commit/branch/push/PR/merge) NUNCA são etapa** — são exclusivas do operador humano; o PROMPT termina aqui, com registries sincronizados e checklist verde.

### 13.0 Inventário de `PENDENTE-CONSUMIDOR` — nada é herdado (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/ apps/ tools/ mta.yaml` → cada hit listado aqui com a frente dona (em 2026-09-22: dois em `db/schema.cds`, `:79` IA-F5 e `:110` F5b — nenhum desta frente).
- [ ] Símbolo novo desta entrega sem consumidor: nenhum previsto — `contaTecnica`/`CAMPO_IS_SYSTEM_USER` (→ os dois `normalize.js`), `importar`/`curar`/`gerarReferencia`/`relatorio`/`translate`/`canon` (→ guarda e suíte), `coletar`/`verificar` (→ esqueleto de guardas), `CRITICIDADES` (interno), `nativeFixtures` e `policy` do manifesto (→ gerador e guarda). `node scripts/check-exports-sem-consumidor.js --diff HEAD` → sem saída.

### 13.1 Dívidas resolvidas por este PROMPT

- [ ] **`DT-CTX-VOCABULARIO-POR-CONECTOR-01`** (CONSOLIDADA §27 `:748`, `⚠️ PARCIAL`; PENDENTES `:26`) fecha por inteiro, via **/close-dt**: Porta 1 = `isSystemUser` no CF (`grep -n "CAMPO_IS_SYSTEM_USER" srv/connectors/adapters/CF_EVENTS/normalize.js`), as fixtures dos dois produtores (TC-CAT-5, o corpus do CF) e a importação que deixa de afirmar equivalência em silêncio (I5, TC-CAT-4); Porta 2 = `npm test` da ETAPA 12; Porta 3 = elos 6 e 7 (output colado). A dança: RESOLVIDA primeiro (§61), depois remoção — nunca tachar — da entrada na CONSOLIDADA (**§27 fica vazia e sai inteira**; renumerar o índice) e da linha na PENDENTES.
- [ ] **`DT-CTX-REGRA-V1-CAMPO-FORA-DO-VOCABULARIO-01`** (CONSOLIDADA §32 `:890`; PENDENTES `:88`) fecha via **/close-dt**: Porta 1 = o ramo v1 (`grep -c "vocabularioDe(opts)" srv/lib/rule-evaluator.js` → 5) e TC-CAT-8; Porta 2 = a suíte; Porta 3 = M-CAT-4 caindo (output colado). §32 passa de 3 para **2**.
- [ ] `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`: seção `## §61 — E5: catálogo de regras compartilhado (PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO)` após a §60, com o marco de execução (sumário de 2 linhas; contagens da ETAPA 12; as 12 mutações + a varredura; os oito elos com `DEPLOY_ISO`; os seis shas inalterados; E/A/I/P/N do manifesto) e a tabela das duas DTs (`Resolvida`).
- [ ] Recontar: PENDENTES `## 1. ✅ Acionável agora — 66 DTs` → **64**; as três contagens do cabeçalho da CONSOLIDADA: 69 → **67** (`67 = 64 + 0 + 3`); o índice de seções sem a §27.
- [ ] Se `DT-GIT-PREREQ-E4B-METADADOS` foi aberta na 0.1 e a E4b **ainda** não está no HEAD: entra nos dois registries (seção nova na CONSOLIDADA, Alta, gatilho = o commit do operador); se já está, fica só na tabela de findings como fechada no ato.

### 13.2 Dívidas novas residuais criadas por este PROMPT

- [ ] Só as que nasceram na tabela de findings (candidatas: `F4-org-roles` — os papéis de organização que a regex da base cobre e nenhuma variante da referência define — e o que a ETAPA 11 confirmar fora do escopo). Cada uma em `DIVIDA_TECNICA_CONSOLIDADA.md` (seção nova desta entrega, PROMPT de origem, arquivo, gatilho, prioridade) **e** na linha correspondente de `DIVIDAS_PENDENTES.md`, no mesmo ato; recontar.

### 13.3 Arquivamento do par — os dois arquivos (este é o único PROMPT do PLAN)

- [ ] Master `PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md:251` (`**Desdobramento:**` da §4.5): reescrever como entrega executada — "✅ executada em AAAA-MM-DD — par em `done/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md` / `done/PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO.md`: manifesto de 138+S entradas classificadas (E/A/I/39/P), `isSystemUser` no CF, N regras CF nos packs de área, guarda de paridade e validador de metadados; TC-MRA-16 provado" — cada link relativo a partir do master (`<link relativo para done/X.md>`), no formato das linhas `:194`, `:207` e `:237` (E1, E2, E4); a linha `:353` do E5 na tabela do §8 → `✅ **executada em AAAA-MM-DD** — …`.
- [ ] PLAN: `**Status:**` → `Executado` (data) e, logo após o cabeçalho, a **nota de fecho** em blockquote do PLAN_GUIDE §7 (`## ✅ EXECUTADO E VALIDADO EM RUNTIME — <data>`: entregue e provado, o que a execução ensinou sobre ESTE PLAN, sucessor); mover **PLAN e PROMPT**:

  ```bash
  mv docs/work/PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO.md docs/work/done/
  mv docs/work/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md   docs/work/done/
  ```

- [ ] Reancorar links (o lint acusa o que faltar): neste PROMPT, `](PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md` fica (mesma pasta), `](../api/` → `](../../api/`, `](../architecture/` → `](../../architecture/`, `](../standards/` → `](../../standards/`, `](../../.claude/` → `](../../../.claude/`, `](anexos/` → `](../anexos/`; no PLAN, `](PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md` → `](../PLAN_…MASTER.md`, `](PLAN_CTX_PACKS_AUDITLOG_POR_AREA.md` → `](../PLAN_CTX_PACKS_AUDITLOG_POR_AREA.md` (ou `](PLAN_…` se ele já tiver ido para `done/`), `](done/` → `](`, `](anexos/` → `](../anexos/`, `](../api/`, `](../architecture/`, `](../debt/`, `](../process/` → `../../…`; em `docs/architecture/catalogo-de-regras-compartilhado.md`, `../work/PLAN_CTX_CATALOGO…` → `../work/done/…`; na CONSOLIDADA e na RESOLVIDA, `../work/PROMPT_CTX_CATALOGO…` e `../work/PLAN_CTX_CATALOGO…` → `../work/done/…`.
- [ ] `grep -rln "work/PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO\|work/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO" docs/ srv/ test/ | grep -v "/done/"` — para cada hit, trocar pelo caminho em `done/`.
- [ ] `npm run gen:index` e `npm run lint:docs` → exit 0.
- [ ] DoD parcial (`DT-VALIDATION-RUNTIME-PENDING` ativa, dívida crítica bloqueando)? **NÃO mover** — nota no cabeçalho: `**Status (AAAA-MM-DD):** parcial — <o que falta>. Move para done/ após <gatilho>.`

### Validação da Etapa 13

- [ ] `grep -rn "PENDENTE-CONSUMIDOR(E5)" db/ srv/ mtx/ apps/ tools/` → **0**
- [ ] `grep -r "DT-CTX-VOCABULARIO-POR-CONECTOR-01\|DT-CTX-REGRA-V1-CAMPO-FORA-DO-VOCABULARIO-01" docs/debt/` → **0** ocorrências; `grep -c "DT-CTX-VOCABULARIO-POR-CONECTOR-01" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥ 4; `grep -c "DT-CTX-REGRA-V1-CAMPO-FORA-DO-VOCABULARIO-01" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥ 1; `grep -n "^## §61" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → 1 linha
- [ ] `grep -n "^## §27" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → sem saída; as três contagens fecham: `grep -c "^### " docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` = acionáveis + aguardando + represadas — e o `**Total:** N` do cabeçalho é esse número
- [ ] Para cada DT nova: `grep -n "DT-<ID>" docs/debt/DIVIDAS_PENDENTES.md` → 1 linha **e** `grep -n "DT-<ID>" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥ 1 linha
- [ ] `ls docs/work/PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO.md docs/work/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md` → nenhum existe; `ls docs/work/done/PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO.md docs/work/done/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md` → presentes
- [ ] `grep -n "^\*\*Status:\*\*" docs/work/done/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md` → `Executado`; `grep -n "EXECUTADO E VALIDADO EM RUNTIME" docs/work/done/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md` → 1 linha; `grep -n "CATALOGO_REGRAS_COMPARTILHADO" docs/work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md` → as linhas `:251` e `:353` reescritas como executada
- [ ] `grep -rln "work/PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO\|work/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO" docs/ | grep -v "/done/"` → 0 links quebrados

**Runtime:** n/a (only static) — sincronização de registries e arquivamento; nenhum caminho de código.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador); régua: golden, shas, a referência medida, paridade pack × seed, DEV antes | Baixa | somente leitura |
| 1 | O importador (`--importar`, `selfTest` sobre a referência mínima) e a primeira importação: 138+S entradas, `out-of-scope`/`proposal`/`unreviewed` | Alta | `scripts/gen-rules-manifest.js`, `test/fixtures/rules-manifest/**`, `content/rules-manifest.v1.json`, anexo |
| 2 | `isSystemUser` no CF em três passos; `contaTecnica` e `CAMPO_IS_SYSTEM_USER` no kit; corpus + golden do CF; TC-ADP-11 | Média | `srv/connectors/adapters/**`, `test/fixtures/adapters/{corpus,golden}/CF_EVENTS.json`, `test/lib/test-adapters.js` |
| 3 | `catalog` nas 46 regras vivas, `source` fora onde resolvido, sem bump; TC-AREA-10 | Média | `srv/packs/*.json` vivos, `test/lib/test-pack-areas.js` |
| 4 | Curadoria: fixtures semeadas e com veredito, `--curar` (R-C..R-I), o desdobramento por papel, os motivos | Alta | `content/rules-manifest.v1.json`, `scripts/gen-rules-manifest.js` |
| 5 | Recorte do CF nos packs de área com bump; a referência de fixtures gerada; TC-AREA-1/8 e as premissas AUDITLOG | Alta | `srv/packs/*.json`, `scripts/gen-rules-manifest.js`, `test/fixtures/auditlog-payloads-referencia.json`, `test/_harness/adapters-golden.js`, `test/lib/test-pack-areas.js`, `test/lib/test-pack-corpus.js` |
| 6 | A guarda `check-rules-manifest` (I1–I8, 13 casos) e o `--check` dos derivados no lint (15 guardas) | Alta | `scripts/check-rules-manifest.js`, `scripts/gen-rules-manifest.js`, `package.json` |
| 7 | `assertValid` valida metadados junto da condição; o ramo v1 confere o vocabulário | Média | `srv/lib/content-packs.js`, `srv/lib/rule-evaluator.js` |
| 8 | TC-CAT-1..13; M-CAT-1..12 | Alta | `test/lib/test-rules-manifest.js` |
| 9 | Doc de arquitetura, API 01/02/03, o anexo (`variantes.md`, `recorte.md`, `README.txt`) | Média | `docs/**` |
| 10 | Deploy no DEV; os oito elos | Alta | — |
| 11 | Revisão adversarial da entrega (agentes de leitura; varredura de neutralização) | Média | os tocados |
| 12 | Validação consolidada | Baixa | somente execução |
| 13 | Sync de registries (2 DTs fechadas) + arquivamento do PAR | Trivial | registries + master + este par |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12 → 13. A ETAPA 2 é independente da 1 (as duas dependem só da 0); a 3 depende da 1; a 4 depende de 2 e 3; a 7 é independente de 5 e 6 (depende só da 0) — nada mais é paralelo.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | <n> | <Info/Baixa/Média/Alta> | <divergência encontrada na execução> | <consequência> | <o que foi feito / dívida aberta> |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-<ID> | <n> | <descrição + gatilho para reabrir> | <Alta/Média/Baixa> | <por que ficou para depois> |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> Manter somente em entrega CRÍTICA (persistência transacional, workers, máquina de estados, isolamento de tenant, contrato entre serviços). NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO — `assertValid` é pré-condição do boot dos dois processos; o bump dos packs faz o `pack-sync` escrever `Rules`, `RuleVersions`, `MatrixRules` e `MatrixVersions` em todo tenant com o pack instalado; `compile` v1 é porta de escrita de regra de cliente; `listRuleAttributes` é contrato entre serviços.

### Resumo de mudanças (3-5 bullets, factual)

- `content/rules-manifest.v1.json` (138+S entradas, 5 status, tradução e política como dado) importado da referência por `scripts/gen-rules-manifest.js`; `test/fixtures/auditlog-payloads-referencia.json` passa a ser gerado dele.
- `isSystemUser` no CF (três passos), `contaTecnica`/`CAMPO_IS_SYSTEM_USER` no kit; golden do CF regravado com a última chave.
- `catalog` nas 46 regras vivas (sem bump); N regras CF nos packs de área (bump `1.1.0`), `dev-deploy-sensitive-cf` com chave de supressão.
- `scripts/check-rules-manifest.js` (I1–I8) e `gen-rules-manifest.js --check` no lint (15 guardas); `assertValid` valida metadados; `compile` v1 confere `knownKeys`.
- Docs: arquitetura nova, API 01/02/03, anexo com `variantes.md` e `recorte.md`.

### Objetos-chave a validar

| Tipo | Identificador | Esperado em runtime | Como verificar |
|---|---|---|---|
| Boot | `catalog()` (`srv/lib/content-packs.js:99`) | os 7 packs aceitos; nenhum `content_pack_invalid` no boot | `cf logs mav-ctx-srv --recent \| grep -c content_pack_invalid` → `0` |
| Sync | `syncInstalledPacks` (`srv/lib/pack-sync.js:431`) | `N criada(s)` nos packs `1.1.0`; matriz republicada; `active` intocado | `cf logs mav-ctx-worker --recent \| grep "\[pack-sync\]"`; `SELECT active FROM mav_context_RuleMatrices WHERE ID='<matriz do pack>'` |
| Linha DB | `mav_context_Rules` (`connectorType='CF_EVENTS'`, `origin='PACK'`) | N linhas; `suppressionKeyFields` texto JSON em `dev-deploy-sensitive-cf` | a sonda do elo 4 |
| Function OData | `listRuleAttributes` (`srv/service.js:3403` vizinho; handler em `:3270`) | 40 entradas; `isSystemUser` com 2 produtores | `GET …/main/listRuleAttributes()` |
| Porta de escrita | `compile` v1 com `knownKeys` (`srv/lib/rule-evaluator.js:632`) | `PATCH Rules` v1 com `field` inexistente → 400 `rule_definition_invalid` nomeando o campo | `PATCH …/main/Rules(<id de regra USER>)` com `{ field: 'inexistente', operator: 'EQ', value: 'x' }` |
| Guarda | `check-rules-manifest.js` | exit 0 e `0 unreviewed` na árvore deployada | `node scripts/check-rules-manifest.js` no checkout do deploy |

### Libs externas cujo contrato controla flow

| Lib | Chamada usada | Shape de retorno **verificado** | Source de verdade |
|---|---|---|---|
| — | nenhuma controla fluxo nesta entrega | — | Diretiva 7 |

### Sintomas esperados se quebrar (predictive)

| Sintoma observável | Provável elo quebrado |
|---|---|
| `mav-ctx-srv` reinicia em laço com `content_pack_invalid: regra '…': 'criticality' inválida` | um pack no pacote com metadado que o `assertValid` novo recusa (ETAPA 7) — o nome da regra está na mensagem |
| Regras CF não aparecem no tenant depois de 12 min | pack não instalado, ou `version` não bumpada no pacote (`gen/srv/srv/packs/*.json`) |
| `dryRunRule` casa a negativa (`matched: 2`) | o normalizador deployado não é o do golden — `CF_EVENTS/normalize.js` sem o campo, ou fora do fim |
| Cliente recebe 400 ao salvar regra simples que salvava antes | o campo sumiu do vocabulário: a recusa é correta e nomeia o campo — comparar com `listRuleAttributes` |
| `npm run lint` acusa `unreviewed` depois de uma reimportação | a referência mudou; classificar as entradas nomeadas (ETAPA 4, R-C..R-I) |

### Comandos de smoke profundo

```bash
# 1) o manifesto e os packs continuam em paridade
node scripts/check-rules-manifest.js && node scripts/gen-rules-manifest.js --check
# 2) o motor real avalia toda fixture do manifesto
node test/lib/test-rules-manifest.js
# 3) as regras CF no tenant (sonda no droplet, molde scripts/probe-areas-runtime.js)
#    SELECT ruleKey, connectorType, criticality FROM mav_context_Rules WHERE origin='PACK' AND connectorType='CF_EVENTS'
# 4) o segundo produtor no ar
curl -s -H "Authorization: Bearer $TOKEN" "$SRV/main/listRuleAttributes()" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const v=JSON.parse(s).value;console.log(v.find(a=>a.key==='isSystemUser').producers.map(p=>p.connectorType).join(','))})"
```

### Cobertura runtime conhecida

- **Suíte default:** TC-CAT-1 (toda fixture contra o motor), TC-CAT-2/3/4/11 (a guarda), TC-CAT-5 (o CF), TC-CAT-6 (o desdobramento), TC-CAT-7/8 (validador e ramo v1), TC-CAT-9/10 (derivados e reimportação), TC-CAT-13 (o sync cria as CF); TC-AREA-1/8/10, TC-ADP-2/11, TC-PORT-3.
- **Opt-in / E2E:** nenhum; o sync real é observado no DEV (elos 3 e 4).
- **Smoke manual obrigatório:** elos 3, 4, 5 e 7 da ETAPA 10 (só existem contra o tenant deployado).
