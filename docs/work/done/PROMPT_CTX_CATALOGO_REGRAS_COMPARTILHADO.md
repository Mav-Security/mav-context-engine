# PROMPT — E5: catálogo de regras compartilhado — manifesto importado da referência, classificação com motivo, `isSystemUser` no CF, proveniência e recorte CF nos packs, guarda de paridade e validador de metadados (CATALOGO_REGRAS_COMPARTILHADO)

**Ref:** [PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md](PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md) — §0 (P1–P9, 0.1), §1.3, §3.1 (o manifesto em `content/`), §3.2 (formato), §3.3 (R-A..R-H e os cinco status), §3.4 (herdado × editorial), §3.5 (o enriquecimento e as divergências que ficam), §3.6 (validador e ramo v1), §3.7 (fixtures), §3.10 (I1..I8), §4.1–4.8, §5.1 (TC-CAT-1..13, M-CAT-1..12), §5.2 (oito elos), §6, §7, §8; implementações de referência: `scripts/check-tipo-fora-do-adaptador.js` (molde de guarda — `coletar`/`verificar`/`piso`/`casos` sobre `criarGuarda`), `scripts/gen-adapters-index.js` (gerador determinístico com `--check`, `selfTest` em diretório temporário, hash de CONTEÚDO), [medir.cjs](../anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/medir.cjs) (varredura, extração de blocos, as 25 renomeações, `translate`, `compilation` — o núcleo do importador), `test/lib/test-adapters.js` (suíte Node puro com fecho `OK — N caso(s), nenhum falhou.`), `test/lib/test-pack-areas.js` (TC-AREA-1 `:388`, TC-AREA-8 `:669`, TC-AREA-10 `:754`), `test/_harness/adapters-golden.js` (`:65-73`, a referência vira corpus), `srv/lib/content-packs.js:148` (`assertValid`), `srv/lib/rule-evaluator.js:632` (ramo v1); docs: [01_Motor_de_Regras.md](../../api/01_Motor_de_Regras.md) `:460-470`, [02_Ingestao_e_Fontes.md](../../api/02_Ingestao_e_Fontes.md) §5, [03_Classificacao_e_Notificacao.md](../../api/03_Classificacao_e_Notificacao.md) §6, [ADR-0022](../../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md), [ADR-0034](../../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md) r.5, [ADR-0039](../../architecture/adr/ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md); a sessão no DEV pela skill [`/sessao-dev`](../../../.claude/skills/sessao-dev/SKILL.md); a armadilha [pitfalls §7.8](../../standards/pitfalls.md).
**Pré-requisito:** E4b integrada — `srv/connectors/adapters/{kit,compose}.js`, os três `normalize.js` com `type`/`presence`, `producersOf` na fachada `srv/connectors/normalize.js:21` e o par E4 em `docs/work/done/` (medido em 2026-09-22: HEAD `85d429a`, `git status --short srv/connectors/adapters/` vazio). PLAN E5 `Planejado`; master `Planejado`. O checkout irmão `../sentinel` presente e lido **como dado** (revisão `50f67740…` em 2026-09-22; seed de 56 registros, sha `dd866640220222d5`). Nenhuma dependência de E3.
**Resultado:** (1) `ls content/rules-manifest.v1.json` → existe; `node scripts/check-rules-manifest.js` → exit 0 imprimindo `148 entradas · E equivalent · A adapted · I insufficient-data · 42 out-of-scope · P proposal · 0 unreviewed` com E + A + I + 42 + P = 148. (2) As 46 regras vivas dos packs carregam `catalog` (objeto resolvível ou `null` com `source`); toda entrada `equivalent`/`adapted` tem `ctx` para exatamente uma regra viva (mais as gêmeas dela) e ≥ 1 fixture positiva e ≥ 1 negativa; `node test/lib/test-rules-manifest.js` → `OK — 13 caso(s), nenhum falhou.`, com TC-CAT-1 (TC-MRA-16) provando cada fixture contra o motor real. (3) `producersOf('isSystemUser')` → `AUDITLOG:always,CF_EVENTS:always`; golden do CF regravado com diff limitado à última chave; AUDITLOG e S4 byte a byte. (4) As regras CF do seed com positivo entram nos packs de área com bump `1.1.0` e `connectorType: 'CF_EVENTS'` — `dev-deploy-sensitive-cf` com `suppressionKeyFields: ["actorGuid","targetGuid"]`, `ACCESS_PRINCIPAL_GRANT` e `ACCESS_PRINCIPAL_REVOKE` desdobrados por papel. (5) `assertValid` recusa `criticality` fora do enum, `cooldownMinutes` não inteiro, `notify` não booleano, texto sem um dos idiomas e `catalog` malformado; `compile` v1 recusa campo fora de `knownKeys` como o modo árvore. (6) `test/fixtures/auditlog-payloads-referencia.json` é gerado do manifesto e `gen-rules-manifest.js --check` está no lint (15 guardas). (7) No DEV: `[pack-sync] regra '…' criada (… v1.0.0 → v1.1.0 …)` nos packs instalados, `SELECT … WHERE connectorType='CF_EVENTS'` com N linhas, `listRuleAttributes` com dois produtores em `isSystemUser`, `dryRunRule` casando a amostra positiva do manifesto. (8) `docs/architecture/catalogo-de-regras-compartilhado.md` existe; o anexo traz `variantes.md` gerado; `DT-CTX-VOCABULARIO-POR-CONECTOR-01` e `DT-CTX-REGRA-V1-CAMPO-FORA-DO-VOCABULARIO-01` fechadas com prova; o par PLAN+PROMPT vai para `docs/work/done/`.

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

O catálogo de referência é só markdown — 61 pastas de regra em 6 famílias, 275 arquivos, variantes como títulos, maturidade em prosa, sem versão abaixo da matriz — e o único artefato legível por máquina de lá é o seed de 56 registros (`scripts/seed/rules-baseline.jsonl`), ao qual 69 das 78 regras dos packs apontam em texto livre. As 45 regras vivas de área foram portadas com criticidade e aviso herdados e cooldown decidido, sem nada que diga qual é qual; uma regra portada compila contra a união do vocabulário e nunca casa na origem que não produz a chave (o CF não produz `isSystemUser`, que 11 das 13 regras CF do seed usam); o validador aceita pack com criticidade inexistente e regra v1 com campo que não existe. Esta entrega cria o manifesto (`content/rules-manifest.v1.json`) importado da referência como dado, classifica as 148 entradas com motivo, deriva `isSystemUser` no CF, escreve proveniência estruturada nas 46 regras vivas, porta as regras CF com prova para os packs de área (bump), prova a paridade pack × manifesto por guarda, valida metadados junto da condição e fecha o ramo v1 — com fixtures que o motor real avalia (TC-MRA-16), doc de arquitetura, anexo com a tabela de variantes e duas DTs fechadas. Sem app UI5. Sem schema change. Sem endpoint novo.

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
- [ ] `grep -n "require('../kit')\|^const CF_FALLBACK\|^const CF_FIELDS\|key: 'cfData'\|^function mapCfEvent\|^module.exports" srv/connectors/adapters/CF_EVENTS/normalize.js` → `:16`, `:19`, `:91`, `:219`, `:239`, `:258`; `grep -n "isSystemUser" srv/connectors/adapters/CF_EVENTS/normalize.js` → sem saída. Medido na ETAPA 0, **antes** da entrega: nenhum campo com presença sempre e 10 condicionais no mapeamento do Cloud Foundry — é a ETAPA 3 que acrescenta o primeiro campo sempre presente, a conta técnica.
- [ ] `grep -n "producersOf" srv/connectors/normalize.js` → `:21`, `:62`; `grep -n "^function catalogFields\|^function listAttributes" srv/lib/rule-attributes.js` → `:57`, `:107`; `grep -n "^function assertKeyFields" srv/lib/suppression.js` → `:66`; `node -e "const i=require('./srv/connectors/adapters/index.json');console.log(i.contract, i.adapters.map(a=>a.identity+'('+Object.keys(a.files).length+')').join(','))"` → `1 AUDITLOG(4),S4_EVENTS(3),CF_EVENTS(4)`.
- [ ] Packs vivos — medido na ETAPA 0, **antes** da entrega: o campo `source` em 13 regras de identity, 17 de security, 7 de compliance, 8 de platform e nenhuma de connectivity-baseline (que tem 1 regra); **nenhuma** ocorrência de `catalog` em `srv/packs/` (é a ETAPA 4 que o introduz); os quatro packs de área em `"version": "1.0.0"`. `sha256sum srv/packs/btp-audit-baseline.v1.json srv/packs/btp-auditlog-corpus.v1.json | cut -c1-16` → `11a996b49935b9d3`, `dea4cdc5223477bd` (os descontinuados não são tocados por esta entrega, e a ETAPA 12 confere que continuam iguais).
- [ ] `node -e "const s=require('./package.json').scripts;console.log(s['lint:guardas'].split('&&').length, 'gen:manifest' in s)"` → `13 false`; `grep -n "^module.exports" -A 2 scripts/lib/guarda.js` → exporta `criarGuarda, raizPadrao, problema, linhaDe, mascarar, semComentarios, selfTestDoEsqueleto`.

### 0.3 Ancoragem nas suítes, fixtures, docs e registries

- [ ] `grep -n "TC-AREA-1:\|TC-AREA-8:\|TC-AREA-10:\|^const CONTEUDO_POR_VERSAO\|typeof r.source" test/lib/test-pack-areas.js` → `:388`, `:669`, `:754`, `:193`, `:769`; `grep -n "auditlog-payloads-referencia" test/lib/test-pack-areas.js test/_harness/adapters-golden.js` → `:84` e `:18`, `:35`, `:71` (a `:18` é o comentário do corpus, que o grep também pega); `grep -n "assert.strictEqual(porChave.size, 40" test/lib/test-pack-areas.js` → `:676`; `grep -n "casos.length >= 56" test/lib/test-pack-areas.js` → `:670`.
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

Medido na 1ª: `novas 148 · preservadas 0 · removidas 0 · unreviewed 95 · invalidos 4 · amostras 36 (sem instante 24) · docs mudados 0` — 138 blocos do catálogo mais **10** registros do seed sem bloco igual em documento (as entradas `variant: 'seed'`); das 60 amostras do catálogo, 36 têm instante e viram fixture. Na 2ª: `novas 0 · preservadas 148 · removidas 0` e o arquivo byte a byte igual.

### Validação da Etapa 1

**Estática:**

- [ ] `ls content/rules-manifest.v1.json scripts/gen-rules-manifest.js test/fixtures/rules-manifest/referencia-minima/scripts/seed/rules-baseline.jsonl docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/importacao.txt` → 4 existem
- [ ] `grep -c "^function importar" scripts/gen-rules-manifest.js` → `1`; `grep -c "^function selfTest" scripts/gen-rules-manifest.js` → `1`; `grep -c "^const MAPPING_KEYS" scripts/gen-rules-manifest.js` → `1`; `grep -c "^const AREA_BY_CLASS" scripts/gen-rules-manifest.js` → `1`; `grep -n "require(.*sentinel" scripts/gen-rules-manifest.js` → sem saída
- [ ] `node -e "const m=require('./content/rules-manifest.v1.json');const c={};for(const e of m.entries)c[e.status]=(c[e.status]||0)+1;console.log(m.entries.length,JSON.stringify(c),Object.keys(m.mapping.keys).length,m.policy.cooldownMinutes,m.reference.revision&&m.reference.revision.length,Object.keys(m.reference.docs).length)"` → `148 {"unreviewed":95,"out-of-scope":42,"proposal":11} 25 editorial 40 204` (a ordem das chaves segue a contagem; 204 = arquivos de conector + candidatos lidos)
- [ ] `node -e "const m=require('./content/rules-manifest.v1.json');const e=m.entries.find(x=>x.key==='ACCESS_PRINCIPAL_GRANT/CF_EVENTS/base');console.log(e.metadata.seedMatch,e.metadata.critLevelId,JSON.stringify(e.metadata.doc.severity.byRole&&Object.keys(e.metadata.doc.severity.byRole)),e.requires.join(','),e.fixtures.length,e.fixtures[0].raw.actor.type)"` → `true P1 ["space_manager","space_developer","space_supporter"] category,cfEventType,isSystemUser 1 user` (a `key` é `<id>/<conector>/<variante>`, sem a família — o formato do PLAN §3.2)
- [ ] `node --check scripts/gen-rules-manifest.js` → sem erro; `node scripts/gen-rules-manifest.js --self-test` → exit 0 com a linha `[rules-manifest] self-test OK — 13 afirmação(ões)`

**Runtime:**

- [ ] Comando: as duas importações do 1.4 → as duas linhas de relatório esperadas; `sha256sum content/rules-manifest.v1.json` igual entre as duas
- [ ] Comando: `node scripts/gen-rules-manifest.js --importar <cópia>` com um caractere trocado **dentro do bloco da definição** (o mesmo valor aparece antes, na amostra), numa **cópia** da referência (nunca editar o checkout irmão), em dois casos: bloco **sem** gêmeo no seed → `removidas 1 · novas 1` com a nova `unreviewed`; bloco **com** gêmeo no seed → `novas 1 · preservadas 148 · removidas 0`, porque a entrada do seed ainda declara a definição antiga e é isso que o manifesto existe para mostrar. Descartar a cópia e reimportar do checkout → byte a byte o manifesto anterior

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

- [ ] `grep -c "^function contaTecnica" srv/connectors/adapters/kit.js` → `1`; `grep -c "^const CAMPO_IS_SYSTEM_USER" srv/connectors/adapters/kit.js` → `1`; `grep -c "^const SYSTEM_USER_LITERALS" srv/connectors/adapters/kit.js` → `1`; `grep -c "^const UUID_RE" srv/connectors/adapters/kit.js` → `1` (internos: não entram no `module.exports`)
- [ ] `grep -n "^function isSystemUser" srv/connectors/adapters/AUDITLOG/normalize.js` → sem saída; `grep -n "^const SYSTEM_USER_LITERALS" srv/connectors/adapters/AUDITLOG/normalize.js` → sem saída; `grep -c "CAMPO_IS_SYSTEM_USER" srv/connectors/adapters/AUDITLOG/normalize.js` → `2`; `grep -c "contaTecnica(" srv/connectors/adapters/AUDITLOG/normalize.js` → `1`
- [ ] `grep -c "^function contaTecnicaCf" srv/connectors/adapters/CF_EVENTS/normalize.js` → `1`; `grep -c "CAMPO_IS_SYSTEM_USER" srv/connectors/adapters/CF_EVENTS/normalize.js` → `2`; `grep -c "presence: 'always'" srv/connectors/adapters/CF_EVENTS/normalize.js` → `1`; `grep -c "^function contaTecnicaCf" srv/connectors/adapters/CF_EVENTS/normalize.js` → `1`; `grep -c "contaTecnicaCf" <(grep "^module.exports" srv/connectors/adapters/CF_EVENTS/normalize.js)` → `0` (interno)
- [ ] `node -e "const f=require('./srv/connectors/adapters/CF_EVENTS/normalize').fields;console.log(f.length,f[f.length-1].key,f[f.length-1].presence,f[f.length-1].type)"` → `14 isSystemUser always boolean`
- [ ] `node -e "const c=require('./test/fixtures/adapters/corpus/CF_EVENTS.json').registros;console.log(c.length,c.filter(r=>/cópia adaptada/.test(r.origem)).length)"` → `13 6` (as 5 novas mais a que o corpus já trazia)
- [ ] `node scripts/gen-adapters-index.js --check` → exit 0; `node scripts/check-tipo-fora-do-adaptador.js` → exit 0 e `1 isenção declarada`
- [ ] `sha256sum test/fixtures/adapters/golden/AUDITLOG.json test/fixtures/adapters/golden/S4_EVENTS.json test/fixtures/adapters/golden/catalogo.json | cut -c1-16` → `21e29b97db373d42`, `71c58c300c989ddf`, `09f366040f21a115` (intocados)

**Runtime:**

- [ ] Comando: `node test/_harness/adapters-golden.js --conferir` → `OK — 3 adaptador(es), 90 registro(s), 0 divergência(s)` (85 + 5 do corpus CF)
- [ ] Comando: `node -e "console.log(require('./srv/connectors/normalize').producersOf('isSystemUser').map(p=>p.connectorType+':'+p.presence).join(','))"` → `AUDITLOG:always,CF_EVENTS:always`
- [ ] Comando: `node -e "const n=require('./srv/connectors/normalize');const s=require('./docs/work/anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/sondas.json');const o=JSON.parse(n.normalize('CF_EVENTS',s.cf.input).normalized);console.log(Object.keys(o).pop(),o.isSystemUser)"` → `isSystemUser false` (a sonda da análise passa a ter o campo, com o valor da referência)
- [ ] Comando: `node test/lib/test-adapters.js` → `OK — 14 caso(s), nenhum falhou.`; `node test/lib/test-rule-vocabulario.js` → `OK`; `node test/lib/test-cf-events.js` → `OK — 20 caso(s)`; `node test/lib/test-normalize.js` → `OK — 12 caso(s)`; `node test/lib/test-adapters-ensaio.js` → `OK — 2 caso(s), nenhum falhou.`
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

- [ ] Toda regra viva com proveniência — `grep -c '"catalog"' srv/packs/btp-auditlog-identity.v1.json` → `20`; `grep -c '"catalog"' srv/packs/btp-auditlog-security.v1.json` → `21`; `grep -c '"catalog"' srv/packs/btp-auditlog-compliance.v1.json` → `8`; `grep -c '"catalog"' srv/packs/btp-auditlog-platform.v1.json` → `11`; `grep -c '"catalog"' srv/packs/connectivity-baseline.v1.json` → `1` (os números incluem as 15 regras que a ETAPA 5 porta e as 5 gêmeas; é uma linha `"catalog"` por regra)
- [ ] Proveniência em UMA forma por regra — `grep -c '"catalog": null' srv/packs/btp-auditlog-identity.v1.json` → `2` e `grep -c '"source"' …` → `2`; security `1` e `1`; compliance `2` e `2`; platform `1` e `1`; connectivity-baseline `1` e `1`. Os dois números de cada pack são iguais **por construção**: `catalog: null` sem `source` é acusado pela guarda (I3), e `catalog` objeto com `source` também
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
- [ ] `node -e "const m=require('./content/rules-manifest.v1.json');const c={};let ctx=0,semVer=0,cf=0;for(const e of m.entries){c[e.status]=(c[e.status]||0)+1;if(e.ctx)ctx++;if(e.ctx&&!(e.fixtures.some(f=>f.expect===true)&&e.fixtures.some(f=>f.expect===false)))semVer++;if(e.ctx&&e.connector==='CF_EVENTS')cf++;}console.log(m.entries.length,JSON.stringify(c),ctx,semVer,cf,m.nativeFixtures.length)"` → `148 {"equivalent":E,"adapted":A,"insufficient-data":I,"out-of-scope":42,"proposal":P} 42+N 0 N 1` — sem `unreviewed`; N = entradas CF com `ctx` (≤ 15: 11 do seed + 2 desdobradas em duas); anotar E, A, I, P, N
- [ ] `node -e "const m=require('./content/rules-manifest.v1.json');const b=m.entries.find(e=>e.key==='ACCESS/ACCESS_PRINCIPAL_GRANT/CF_EVENTS/base');const t=Object.values(b.adaptation.roles);console.log(b.status,b.ctx,Object.keys(b.adaptation.roles).length,new Set(t).size,t.every(k=>{const v=m.entries.find(e=>e.key===k);return v&&v.status==='adapted'&&v.adaptation.kind==='split-target'&&v.ctx&&v.metadata.critLevelId===b.metadata.doc.severity.byRole[v.adaptation.role].critLevelId}))"` → `adapted null 3 2 true`
- [ ] `node scripts/gen-rules-manifest.js --importar ../sentinel` → `novas 0 · preservadas 148 · removidas 0` e o manifesto byte a byte igual (a curadoria sobrevive à reimportação)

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

- [ ] Comando: `node scripts/check-rules-manifest.js` → exit 0; última linha `[check-rules-manifest] OK — 148 entradas · E equivalent · A adapted · I insufficient-data · 42 out-of-scope · P proposal · 0 unreviewed · 44+N regras vivas com proveniência`; `node scripts/check-rules-manifest.js --self-test` → exit 0 com `13` casos (`10 mutação(ões) detectada(s), 3 controle(s) negativo(s) limpo(s)`)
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

- [ ] `grep -c "ORDEM: CRITICIDADES" srv/lib/content-packs.js` → `1` (o enum vem da SEDE `srv/lib/criticality.js`, não de uma quinta cópia — F8-criticidade-tem-sede); `grep -c "'cooldownMinutes' deve ser inteiro" srv/lib/content-packs.js` → `1`; `grep -c "'notify' deve ser booleano" srv/lib/content-packs.js` → `1`; `grep -c "translationViolations" srv/lib/content-packs.js` → `2`; `grep -c "rule.catalog" srv/lib/content-packs.js` → `3`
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
- [ ] `grep -c "^| " docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/variantes.md` → 150 (uma linha por entrada, cabeçalho e separador); `grep -c "| insufficient-data |" docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/variantes.md` → I; `grep -c "| out-of-scope |" docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/variantes.md` → `42`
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

- [ ] Master `PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md:251` (`**Desdobramento:**` da §4.5): reescrever como entrega executada — "✅ executada em AAAA-MM-DD — par em `done/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md` / `done/PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO.md`: manifesto de 148 entradas classificadas (E/A/I/42/P), `isSystemUser` no CF, N regras CF nos packs de área, guarda de paridade e validador de metadados; TC-MRA-16 provado" — cada link relativo a partir do master (`<link relativo para done/X.md>`), no formato das linhas `:194`, `:207` e `:237` (E1, E2, E4); a linha `:353` do E5 na tabela do §8 → `✅ **executada em AAAA-MM-DD** — …`.
- [ ] PLAN: `**Status:**` → `Executado` (data) e, logo após o cabeçalho, a **nota de fecho** em blockquote do PLAN_GUIDE §7 (`## ✅ EXECUTADO E VALIDADO EM RUNTIME — <data>`: entregue e provado, o que a execução ensinou sobre ESTE PLAN, sucessor); mover **PLAN e PROMPT**:

  ```bash
  mv docs/work/PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO.md docs/work/done/
  mv docs/work/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md   docs/work/done/
  ```

- [ ] Reancorar links (o lint acusa o que faltar): neste PROMPT, `](PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md` fica (mesma pasta), `](../../api/` → `](../../api/`, `](../../architecture/` → `](../../architecture/`, `](../../standards/` → `](../../standards/`, `](../../../.claude/` → `](../../../.claude/`, `](../anexos/` → `](../anexos/`; no PLAN, `](PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md` → `](../PLAN_…MASTER.md`, `](PLAN_CTX_PACKS_AUDITLOG_POR_AREA.md` → `](../PLAN_CTX_PACKS_AUDITLOG_POR_AREA.md` (ou `](PLAN_…` se ele já tiver ido para `done/`), `](` → `](`, `](../anexos/` → `](../anexos/`, `](../../api/`, `](../../architecture/`, `](../../debt/`, `](../../process/` → `../../…`; em `docs/architecture/catalogo-de-regras-compartilhado.md`, `../work/PLAN_CTX_CATALOGO…` → `../work/done/…`; na CONSOLIDADA e na RESOLVIDA, `../work/PROMPT_CTX_CATALOGO…` e `../work/PLAN_CTX_CATALOGO…` → `../work/done/…`.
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
| 1 | O importador (`--importar`, `selfTest` sobre a referência mínima) e a primeira importação: 148 entradas, `out-of-scope`/`proposal`/`unreviewed` | Alta | `scripts/gen-rules-manifest.js`, `test/fixtures/rules-manifest/**`, `content/rules-manifest.v1.json`, anexo |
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
| F0-commit | 0 | Info | **O operador commitou tudo antes da execução.** `git log --oneline -1` → `7053294 novo PLAN de ajuste de leitura de regras`; a E4b entrou em `c478fe4`; `git status --short` → **0 linhas**, inclusive em `srv/connectors/`, `srv/lib/` e `srv/service.cds`. O par E5 (PLAN, PROMPT, master, índice) também está no HEAD | Nenhum — `check-exports-sem-consumidor --diff HEAD` mede só esta entrega, e o `git diff` dela é separável | A dívida `DT-GIT-PREREQ-E4B-METADADOS` que a 0.1 previa **não nasce** |
| F0-ancoras | 0 | Info | **Varredura automática das declarações da ETAPA 0 contra a árvore: 148 conferidas, 0 divergentes.** A régua: golden `OK — 3 adaptador(es), 85 registro(s), 0 divergência(s)`; `producersOf('isSystemUser')` = `AUDITLOG:always` (um produtor); shas do catálogo projetado `d59aa09b5a257f81` (en) e `2cd80dd48beb958b` (pt) com 40 entradas; a referência medida em `138` definições `{AUDITLOG:60, CF_EVENTS:33, S4_PRIVATE:23, CPI:9, IAS_CHANGELOG:7, CANDIDATOS:6}`, 4 blocos inválidos, 60 amostras em 57 arquivos, 2 com `byRole`; paridade pack × seed `37 regras · criticidade 37 · aviso 37 · cooldown 0`; revisão da referência `50f67740…`, a mesma da redação; `node v24.14.1` | — | — |
| F0-harness | 0 | Baixa | **Uma âncora do PROMPT reprovava o certo.** A 0.3 declarava `grep -n "auditlog-payloads-referencia" … test/_harness/adapters-golden.js` → `:35`, `:71` — as duas linhas de código. O grep devolve **`:18`, `:35`, `:71`**: a `:18` é o comentário do corpus, que cita o arquivo em prosa | Validação que reprova a árvore intacta ensina a ignorá-la (PROMPT_GUIDE §6.7) | Declaração corrigida no PROMPT para `:18`, `:35`, `:71`, com a razão ao lado. Três outros desvios eram do **meu** script de verificação (vírgula final na lista de exports de `guarda.js`, corte de 7 caracteres no título da seção da RESOLVIDA) e foram corrigidos lá, não na árvore |
| F0-dev | 0 | Info | **Régua no DEV, com sessão autenticada** (`zid 90ea880a-45db-4c36-a2c9-59634e2e9715`, 4 escopos do produto): (a) `listRuleAttributes(en)` = **40 entradas**, `isSystemUser` com **1 produtor** (`AUDITLOG:always`), gravado em `e5-listRuleAttributes.antes.json`; (b) `listContentPacks()` = 5 packs, **todos instalados** em `1.0.0` — nenhum `installContentPack` é preciso na ETAPA 10; (c) `Rules?$filter=origin eq 'PACK' and connectorType eq 'CF_EVENTS'&$count=true` → **0**; (e) `$metadata` com `RuleAttributeProducer` e a propriedade `producers`; (f) 7 matrizes `origin: MAV`, 4 delas ativas | É a régua que a ETAPA 10 reproduz depois do deploy | O token não foi gravado; a senha entrou só por variável de ambiente |
| F0-fonte-cf | 0 | Média | **A única fonte CF do tenant está DESABILITADA, e isso muda a forma do elo 5.** Medido: `CFEvents_CTX_Provider` (`6df96655…`), `enabled=false`, `scanWatermarkTo` de **2026-09-07T20:16:14.970Z** — nenhuma varredura desde então. O elo 5 do PROMPT pedia o último evento CF persistido com `isSystemUser` no fim do `normalized`; pela ADR-0034 r.3 a chave nova só vale para eventos ingeridos **dali em diante**, e sem varredura não haverá nenhum | Sem ajuste, o elo 5 mediria um evento normalizado pelo mapper antigo e acusaria ausência de uma chave que não poderia estar lá | Habilitar a fonte é escrita de estado operacional do cliente, que o PROMPT não declara e é decisão do operador. O elo 5 passa a ser **sonda no droplet** (`cf ssh mav-ctx-srv`, molde de `scripts/probe-areas-runtime.js` e da memória do droplet): carregar o `normalize` do código **deployado** dentro do contêiner e normalizar a fixture positiva do manifesto — prova o artefato no ar sem tocar no tenant. O elo 7 continua provando o avaliador deployado |
| F0-sources-name | 0 | Baixa | **`Sources` não tem `name`.** A primeira forma da sonda pedia `$select=ID,name,enabled` e o serviço respondeu `400 Property "name" does not exist in "MainService.Sources"`. O rótulo humano da fonte é `destinationName` (`db/schema.cds:192`) | Defeito do meu instrumento, não do produto — mas um 400 lido como "a consulta do elo está errada no PROMPT" mandaria mexer no lugar errado | Sonda corrigida para `destinationName`; o PROMPT não cita `Sources.name` em lugar nenhum |
| F0-base | 0 | Info | **Linha de base do HEAD, antes da primeira edição:** `npm test` → **78 suíte(s): 77 pass, 0 fail, 1 skip** (97,4 s); `npm run lint` → exit 0 (13 guardas); `npm run lint:docs` → exit 0; `npm run build` → exit 0 com `[adapters] índice OK — 3 adaptador(es)` antes do `cds build` e `[adapters] pacote OK — gen/srv ≡ índice` depois (`resources.tgz: 8401 bytes`) | É contra estes números que a ETAPA 12 compara | — |

| F1-importacao | 1 | Info | **Primeira importação: 148 entradas.** `novas 148 · preservadas 0 · removidas 0 · unreviewed 95 · invalidos 4 · amostras 36 (sem instante 24) · docs mudados 0`, sobre **204 documentos** lidos, revisão `50f67740…`. As 148 são os **138** blocos de definição do catálogo mais **10** registros do seed sem bloco igual em documento nenhum (`AUTH_CLIENT_AUTH_FAILED_BURST/AUDITLOG`, `MASS_CF_CLEANUP/CF_EVENTS`, `MASS_ROLE_REVOKE` nos dois conectores, `MASS_SUBACCOUNT_DELETE_PROD/AUDITLOG`, `MASS_USER_DELETE/AUDITLOG`, `AUDIT_CONFIG_CHANGE/IAS_CHANGELOG`, `PLAT_SUBACCOUNT_CREATE/AUDITLOG`, `CPI_FAIL_BURST/CPI`, `DEV_DEPLOY_SENSITIVE/CF_EVENTS`) — o produto de referência instala regras que o catálogo dele não descreve, e sem essas entradas a regra portada ficaria sem origem. Por conector: AUDITLOG 65, CF_EVENTS 41, S4_PRIVATE 24, CPI 10, IAS_CHANGELOG 8. Manifesto com **336 KB** | — | — |
| F1-fora-de-escopo | 1 | Baixa | **`out-of-scope` deu 42, não os 39 previstos.** Os três a mais: as entradas de seed de `AUDIT_CONFIG_CHANGE/IAS_CHANGELOG` e `CPI_FAIL_BURST/CPI` (registros que o catálogo não descreve) e um bloco de `Candidatos_Regras.md` cuja categoria o infere como `S4_PRIVATE`. A previsão de 39 contava só os blocos dos documentos de conector | Nenhum — o número é o medido, e a razão de cada entrada está no `reason` dela | Declaração corrigida no PROMPT nos seis lugares que a citavam (Resultado, ETAPAs 1, 4, 6 e 9, atalho). A ordem das regras (escopo antes de proposta) é a do PLAN §3.3: o candidato de uma origem sem adaptador é fora de escopo, não proposta |
| F1-chave-sem-familia | 1 | Baixa | **Uma validação do PROMPT procurava a chave errada.** A 1ª validação estática pedia `x.key === 'ACCESS/ACCESS_PRINCIPAL_GRANT/CF_EVENTS/base'`, com a família. O formato do PLAN §3.2 é `<id>/<conector>/<variante>` — sem a família, que já está no campo `family` | Validação que reprova o certo (PROMPT_GUIDE §6.7) | Corrigida no PROMPT, com a nota do formato ao lado. A entrada existe e responde: `seedMatch true`, `critLevelId P1`, os três papéis do `byRole`, `requires category,cfEventType,isSystemUser`, uma amostra com `actor.type user` |
| F1-fila-de-preservacao | 1 | **Alta** | **A reimportação não era idempotente: 3 entradas renasciam a cada passada.** O mapa de preservação era indexado por `conector|hash` com **valor único**, e o catálogo de referência repete a mesma definição em documentos diferentes. O mapa colapsava as repetidas: na segunda importação, a segunda cópia de cada par não achava par e nascia `unreviewed`. Medido: `novas 3 · preservadas 145` na 2ª passada | **Apagaria a curadoria humana a cada reimportação** — exatamente o que o manifesto existe para preservar, e em silêncio: o relatório diria "3 novas" e ninguém saberia que eram 3 classificações perdidas | O mapa virou uma **fila por identidade**, consumida na ordem de leitura. Medido depois: `novas 0 · preservadas 148 · removidas 0` e o arquivo byte a byte igual (`sha 5c8133ee73ef5653` nas duas passadas) |
| F1-selftest | 1 | Média | **O self-test do importador achou três defeitos antes de qualquer importação real.** (a) o registro do seed sem bloco igual não virava entrada, porque a bancada tinha um bloco idêntico ao do seed — a bancada é que estava errada, e foi corrigida; (b) a amostra não chegava à entrada certa pela mesma razão; (c) o prefixo editorial `Variante oficial` não era removido do nome da variante, porque a expressão casava `oficiais` e não `oficial` — a variante por papel saía com o nome inteiro do título | O (c) é o mais caro: sem ele, `space-manager` seria `variante-oficial-space-manager`, e a chave da entrada mudaria a cada leitura de título | As três corrigidas; o self-test fecha com **13 afirmações** (o PROMPT previa 8 — declaração corrigida). A afirmação nova que faltava: o caso do bloco editado precisa de um bloco **sem gêmeo no seed**, senão a entrada antiga sobrevive pela entrada do seed |
| F1-deriva | 1 | Info | **A reimportação vê a deriva da referência, nos dois casos, e numa cópia** (o checkout irmão nunca é editado). Bloco **sem** gêmeo no seed (`ACCESS_PRINCIPAL_GRANT/CF_EVENTS/space-manager`, valor trocado dentro do bloco da definição): `novas 1 · preservadas 147 · removidas 1 · docs mudados 1`, a nova `unreviewed`. Bloco **com** gêmeo (`PLAT_ENV_CREATE/CF_EVENTS/base`): `novas 1 · preservadas 148 · removidas 0` — a entrada antiga sobrevive porque o seed ainda declara a definição antiga, e é isso que o manifesto existe para mostrar. O manifesto do repositório não foi tocado por nenhum dos dois (`sha 5c8133ee73ef5653` antes e depois) | — | A primeira forma do teste trocava a **primeira ocorrência do arquivo**, que é a da amostra, e provava nada (`docs mudados 1` com `novas 0`). A troca passou a mirar as linhas do bloco (`origin.lines`) |
| F1-amostras | 1 | Média | **Das 60 amostras do catálogo, só 36 viram fixture: 24 blocos não têm instante.** Registro sem `time` nem `created_at` é recusado pelas portas de ingestão do produto (`ingest_event_time_missing`, 422), então normalizá-lo para fixture seria fabricar o instante — a `DT-CTX-FIXTURE-TIME-FABRICADO-01` é o que acontece quando isso é feito. Cada uma das 24 está nomeada no relatório de importação, com arquivo e linha; 12 delas são de origens fora de escopo (IAS, CPI, S4) | As entradas sem positivo caem em `insufficient-data` pela regra R-H — declarado, não silencioso; a ETAPA 4 decide quais merecem cópia adaptada nomeada | Comportamento previsto pela Diretiva 18 do PROMPT. O número (36 de 60) foi medido aqui e substituiu a previsão |
| F1-invalidos | 1 | Info | **Os 4 blocos JSON inválidos do catálogo são comentário de linha dentro do bloco**, não JSON quebrado: `INFRASTRUCTURE/AUDIT_SVC_DEACTIVATED/CF_EVENTS.md:85`, `INTEGRATION/DEV_BAS_MALWARE/AUDITLOG.md:111`, `INTEGRATION/INT_IFLOW_DEPLOY/AUDITLOG.md:135` e `INTEGRATION/INT_KEYSTORE_BACKUP/AUDITLOG.md:12` — todos com `//` no corpo | Nenhum: são blocos ilustrativos, e o importador os reporta em vez de engoli-los | Ficam como estão. Corrigi-los é edição no repositório da referência, fora deste perímetro |

| F2-enriquecimento | 2 | Info | **O Cloud Foundry passou a derivar a conta técnica, nos três passos da referência.** `producersOf('isSystemUser')` → `AUDITLOG:always,CF_EVENTS:always`. Provado passo a passo pelo normalizador: credencial de serviço → técnica; pessoa → não; ator de tipo `process` com nome `web` → técnica (é o passo que a classificação do produto sozinha não pega); conta de operações provisionadas emitida como pessoa → técnica; ator vazio → técnica. **A sonda que abriu a dívida mudou de resposta**: o registro sintético da análise de compatibilidade (`sondas.json`), que a referência classificava `false` e o produto não classificava, agora sai com `isSystemUser: false` como última chave | É o que torna portáveis as 11 regras CF do seed que distinguem pessoa de rotina técnica | A classificação foi para `kit.js` (`contaTecnica`) porque é do produto e duas origens a usam; os dois passos que só o CF tem ficaram no mapper dele (`contaTecnicaCf`, interno). O texto da chave virou `CAMPO_IS_SYSTEM_USER`, uma sede só — é o que permite a V5 aceitar as duas origens e o catálogo publicar UMA entrada com dois produtores |
| F2-diff-limitado | 2 | Info | **O golden do CF foi regravado uma vez, e o diff é só a chave nova.** Medido: **8/8** saídas antigas byte a byte iguais quando se tira a última chave, na mesma ordem, com `eventType`, `actorId`, `occurredAt`, `nativeEventId` e `payloadHash` intactos; **12/12** saídas com `isSystemUser` por último; **7 false** (os atores humanos) e **5 true** (os técnicos novos); a recusa tipada do registro sem instante preservada. Os outros três goldens não foram tocados: `21e29b97db373d42` (AUDITLOG), `71c58c300c989ddf` (S4), `09f366040f21a115` (catálogo) | — | O corpus do CF passou de 8 para 13 registros: cinco cópias adaptadas do primeiro registro humano, cada uma com UMA diferença declarada na origem (credencial de serviço, tipo de ator, conta de operações provisionadas, ator vazio, identificador puro). `--conferir` → `OK — 3 adaptador(es), 90 registro(s), 0 divergência(s)` |
| F2-cobertura-do-alcance | 2 | Média | **A asserção de produtores exclusivos passou de 37 para 36, e ganhou a volta que faltava.** Com a chave técnica em duas origens, o número de chaves com um produtor só cai em um. Trocar só o número deixaria a chave nova sem nenhuma asserção própria: ela entraria no catálogo com dois produtores e nada afirmaria isso | Uma regressão que fizesse uma das duas origens parar de derivar a chave passaria pela contagem (36 viraria 37 e a asserção anterior quebraria — mas pelo motivo errado, e sem nomear a chave) | `TC-ADP-11` recebeu a asserção explícita: `isSystemUser` lista `AUDITLOG:always` e `CF_EVENTS:always`, nessa ordem. Medido verde junto com as outras 13 do arquivo |
| F2-suites | 2 | Info | Fechamento da etapa: `test-adapters` → `OK — 14 caso(s), nenhum falhou.`; `test-cf-events` → `OK — 20 caso(s)`; `test-normalize` → `OK — 12 caso(s)`; `test-adapters-ensaio` → `OK — 2 caso(s)`; `test-rule-vocabulario` → `OK`; `gen-adapters-index --check` → exit 0; `check-tipo-fora-do-adaptador` → `OK — nenhuma identidade de adaptador em código fora do diretório dela` | — | — |

| F3-resolucao | 3 | Info | **As 46 regras vivas ganharam proveniência estruturada, resolvida por script.** Por seed com definição idêntica **30**; por seed com definição adaptada **2**; pelo documento citado, com a linha caindo dentro do bloco, **2** (`auth-client-auth-failed-burst-severe` → `AUTH_CLIENT_AUTH_FAILED_BURST/AUDITLOG/v1-burst-severo`, linhas 85-108 no bloco 90-106; `plat-quota-decrease` → `PLAT_QUOTA_CHANGE/AUDITLOG/plat-quota-decrease-quota-reduzida`, 79-98 no bloco 84-96); gêmeas herdando a casa **5**; produção do produto **2**; derivadas de prosa **5**. `source` saiu de toda regra com `catalog` resolvido; **39** apontamentos resolvem no manifesto, 0 quebrados | — | Nada foi escolhido à mão. O script compara o objeto de cada regra **sem** `catalog`/`source` antes e depois: **46 com o conteúdo intacto, 0 alteradas além da proveniência** |
| F3-prosa | 3 | Média | **Cinco regras do produto não vêm de bloco nenhum da referência: vêm da PROSA dela.** Medido, uma a uma: `user-created` cita `ACCESS/ACCESS_USER_CREATE/README.md:53` — é o README da regra, e ele tem **0 blocos** de definição; `user-deleted` cita `BEHAVIOR/MASS_USER_DELETE/AUDITLOG.md:200`, e os dois blocos do documento estão nas linhas 66-83 e 100-118; `trust-config-changed` cita `ACCESS/AUTH_TRUST_CHANGE (bloqueada por shape)`, sem apontar documento; `audit-service-metering-empty` cita `INFRASTRUCTURE/AUDIT_SVC_DEACTIVATED/AUDITLOG.md:9-64`, e esse documento também tem **0 blocos**; `plat-subaccount-update` cita `Candidatos_Regras.md:286`, que é um **bullet de prosa** numa lista de pendentes de análise ("**AUDITLOG:** `PLAT_SUBACCOUNT_UPDATE`, variantes…"), sem definição | Se o script escolhesse "a primeira entrada do documento" para elas, o manifesto afirmaria uma equivalência que não existe — e a guarda depois compararia a regra com um bloco que ninguém usou para escrevê-la | **Decisão registrada** (o PROMPT manda decidir e registrar, nunca chutar): as cinco recebem `catalog: null` com o `source` preservado, que já diz de onde vieram. A primeira forma do script escolhia a entrada base do documento quando a linha não intersectava nenhum bloco — três delas teriam sido apontadas para o bloco errado. O critério passou a exigir **interseção de linhas**, e sem ela a regra é declarada derivada de prosa |
| F3-source-do-produto | 3 | Baixa | **A regra que o produto fabrica ficou com `catalog: null` e sem nenhuma origem.** `source-silent`, do pack de conectividade, nunca teve `source` — a origem dela é o próprio produto, e isso não estava escrito em lugar nenhum | `catalog: null` sem `source` é indistinguível de proveniência esquecida — e é exatamente o que o caso novo de TC-AREA-10 recusa | Ganhou `source` apontando `srv/connectors/watchdog.js` e dizendo que é evento sintético do produto. Medido depois: **46 regras, 0 problemas** — nenhuma sem `catalog`, nenhuma com `null` sem `source`, nenhuma com os dois |
| F3-nao-e-conteudo | 3 | Info | **A proveniência não chega ao tenant, e isso foi medido, não suposto.** `syncPlan` sobre os quatro packs de área, comparando cada pack consigo mesmo depois da mudança: `toUpdate=0 toCreate=0 toDeactivate=0 toKey=0` nos quatro. `contentOf` lê `CONTENT_FIELDS`, e `catalog` não está lá — por isso nenhum pack precisou de bump e `TC-AREA-1` ficou verde **sem registrar hash novo** | — | `test-pack-areas` → `OK — 20 caso(s)`; `test-pack-corpus` → `OK — 15 caso(s)`. Os dois packs descontinuados não foram abertos: `11a996b49935b9d3` e `dea4cdc5223477bd`, os mesmos da ETAPA 0 |
| F3-tc-area-10 | 3 | Info | **TC-AREA-10 passou a cobrar a forma da proveniência, nas três maneiras de errar:** não declarar nada; declarar `null` sem dizer de onde a regra veio; declarar os dois, que é a divergência de amanhã. A resolução do apontamento — se a entrada existe no manifesto — fica com a guarda do lint, que tem o manifesto; o caso cobre só a forma | — | — |

| F4-classificacao | 4 | Info | **As 148 entradas classificadas, zero sem classificação:** 42 `equivalent`, 9 `adapted`, 45 `insufficient-data`, 42 `out-of-scope`, 10 `proposal`. **49 viraram regra** (34 do Audit Log, que já existiam, e 15 do Cloud Foundry, que a ETAPA 5 porta), e **todas as 49 têm positivo e negativo**. Fixtures com veredito: **104**, mais 15 na lista própria do manifesto. As 45 sem dados se dividem em duas razões, ambas nomeando o que falta: **20 recusadas pela linguagem** (a definição endereça um campo que o vocabulário do produto não tem — o campo está no motivo, um a um) e **25 sem amostra que prove a variante** | — | A classificação é mecânica (as regras do PLAN §3.3 aplicadas por script) e idempotente: a segunda passada de `--curar` devolve `mudaram 0` |
| F4-veredito-das-amostras | 4 | Média | **O veredito de uma amostra não sai do título nem do motor sozinhos: sai dos dois.** O título do bloco na referência é a asserção independente (o documento diz o que aquele exemplo é) e o motor do produto é a medição. Das 34 amostras, **31 receberam veredito** com os dois concordando, **3** ficaram sem (são de origens sem adaptador — IAS e CPI) e **1** divergiu | Dar veredito só pelo motor tornaria a fixture tautológica — a regra casaria o que a regra casa, e nada seria provado | A primeira forma media o `origin` da fixture, que guarda documento e linhas mas **não** o título; 31 amostras saíram como "sem promessa". O título passou a ser lido do documento pelas linhas, e entra na origem da fixture ao gravar — o registro passa a se explicar sozinho |
| F4-escape-da-referencia | 4 | **Alta** | **Duas regras do produto corrigiram um defeito da referência, e isso era invisível até agora.** Medido: em `CRED_DEST_CERT_UPLOAD` e `INT_IFLOW_DEPLOY`, o exemplo REAL publicado no documento **não casa a definição publicada no mesmo documento** — a definição escreve o literal com um nível de escape a mais do que o dado tem (`\\\"name\\\":\\\"runtimeLocationId\\\"` contra `\"name\":\"runtimeLocationId\"`). A regra viva do produto usa o escape certo e casa o mesmo registro | Uma regra portada com o escape da referência instalaria e **nunca casaria nada** — alarme mudo, o modo de falha mais caro de um produto de detecção | As duas entradas ficam `adapted` com o diff registrado, e o veredito das amostras passou a ser medido pela **regra do produto** quando ela existe (é ela que o caso executável avalia). Antes desta entrega a correção existia no pack e não estava escrita em lugar nenhum |
| F4-negativo-legitimo | 4 | Média | **Um exemplo da referência é um negativo legítimo, e o documento não diz isso.** `MASS_SUBACCOUNT_DELETE_PROD`: o bloco sob "Exemplo de audit log (real — feed Central)" é de uma subaccount **não produtiva** (`usedForProduction: NOT_USED_FOR_PRODUCTION` no bloco de atributos), e a regra vale só para produção — a folha `attributes notContains NOT_USED_FOR_PRODUCTION` o recusa, corretamente | Gravá-lo como positivo faria o caso executável exigir que a regra casasse o que ela deve recusar | Registrado como **negativo por decisão**, com a razão na origem da fixture. Confirmação independente: quem portou a regra já sabia — o positivo dela no corpus do produto é a cópia adaptada com `USED_FOR_PRODUCTION` |
| F4-proposta-implementada | 4 | Média | **Uma proposta da referência que o produto implementou estava classificada como proposta.** `AUTH_CLIENT_AUTH_FAILED_BURST/AUDITLOG/v1-burst-severo`: o título do bloco é "V1 — Burst severo (**candidato** a brute-force ativo)", e a palavra qualifica o EVENTO, não o status da regra. A regra viva `auth-client-auth-failed-burst-severe` aponta para ela há entregas | A guarda exige `ctx` em toda entrada que uma regra viva aponta; a entrada ficaria `proposal` sem `ctx` e a bijeção quebraria | A curadoria passou a revisitar `proposal` **quando há regra viva apontando**: a existência da regra é fato do produto e vence a heurística do título. As outras 10 propostas foram conferidas uma a uma e estão certas (3 sob "Sugestao:", 5 do documento de candidatos, 2 marcadas "futura"/"candidato a") |
| F4-recorte-do-cf | 4 | Info | **As 13 regras CF do seed viraram 15 no produto**, porque as duas com severidade por papel se desdobram: `ACCESS_PRINCIPAL_GRANT` e `ACCESS_PRINCIPAL_REVOKE` viram uma regra para `space_manager` (`P1 → HIGH`) e outra para `space_developer`/`space_supporter` (`P2 → MEDIUM`), cobrindo os três papéis que o `byRole` declara. A **disjunção** foi medida nos dois sentidos: a positiva de cada alvo avalia `false` no outro alvo do mesmo desdobramento, nas duas famílias | — | Sete positivos foram criados por cópia adaptada **nomeada** de registros reais: dois são o próprio registro da definição base (a variante por papel é o caso que o registro mostra), quatro trocam uma coisa só (o papel concedido, o papel revogado, o nome do alvo), e um acrescenta a autoconcessão (o mesmo identificador nos dois lados) — cada um com a diferença escrita na origem |
| F4-negativos-reais | 4 | Info | **Os 43 negativos que faltavam são registros REAIS, não dado fabricado.** Para cada entrada com regra e sem negativo, o script varre o acervo de 60 registros positivos do próprio manifesto, escolhe um da mesma origem que aquela regra **não** casa, e grava a **folha que o recusa** na origem da fixture (`registro real do corpus, positivo de X — para esta regra é negativo porque a folha \`campo op valor\` o recusa`). Sem folha que explique, o candidato é descartado: negativo que não ensina nada não entra | — | Conferência final: **104 fixtures** avaliadas pela regra que cada entrada aponta, **0 divergentes** |
| F4-area-da-classe | 4 | Baixa | **Uma classe da referência vive em duas áreas do produto, e a escolha automática caiu na errada.** `BEHAVIOR_MASS` está em IDENTITY (revogação de papéis, exclusão de usuários) e em BASIS (exclusão de subaccounts); a regra mecânica pega a primeira, e `MASS_CF_CLEANUP` — limpeza em massa de recursos do Cloud Foundry — foi para identidade | A regra nasceria no pack errado, e a matriz gerenciada daquela área a ativaria para o público errado | Corrigida para `btp-auditlog-platform`, que é a área BASIS. Como a classe declara as duas áreas, isto **não** é exceção: a guarda aceita qualquer área que a classe liste |
| F4-curadoria-revisitavel | 4 | Baixa | **Duas razões de `insufficient-data` são transitórias e a curadoria passou a revisitá-las.** "Sem amostra que prove a variante" e "sem registro no seed" dizem que a bancada ainda não tem o dado, não que a entrada é inadequada; quando a cópia adaptada chega, a entrada volta a ser decidida. As outras razões — a linguagem recusa, a origem não produz a chave, o escopo — são propriedades do conteúdo e não se revisitam sozinhas, e nada que a curadoria humana decidiu é tocado | Sem isso, as 6 entradas CF que ganharam positivo ficariam paradas em `insufficient-data` | A primeira forma contava como "mudança" toda entrada revisitada, mesmo sem mudar nada — `--curar` dava 35 e depois 32. Passou a comparar o retrato antes/depois: agora dá `mudaram 0` na segunda passada |
| F5-mascarador-cego | 5 | **Alta** | **O mascarador das guardas do repositório (`scripts/lib/guarda.js:101`) lia crase como aspa comum, e um template literal ANINHADO invertia a paridade: dali para o fim do arquivo, código virava string e string virava código.** Foi medido contra o `acorn`, arquivo por arquivo: **59.382 caracteres de código** que as guardas não enxergavam, em 207 arquivos varridos. O sintoma foi `check-autoprova` acusar `gen-rules-manifest.js` de "não declarar `selfTest()`" e "não comparar piso" — os dois símbolos estão no arquivo, 30 e 56 linhas depois do primeiro template aninhado. A correção expôs um segundo defeito no mesmo lugar: `abreRegex()` tratava `)` como início de expressão, e `(a.get(k) / 1000)` virava literal de regex que comia o resto da linha | Guarda cega não reprova: ela sai `OK` medindo um arquivo que deixou de ler. As 13 guardas construídas sobre o mascarador (`check-autoprova`, `check-console-logger`, `check-exports-sem-consumidor`, `check-testables`, `check-tx-fronteira`, `check-tipo-fora-do-adaptador`, `medir-risco-revisao` e as demais) estavam nessa condição, e o arquivo mais afetado era justamente o maior gerador desta entrega | Template literal passou a ser tratado como o que é — TEXTO com buracos de CÓDIGO —, com pilha de interpolações; `abreRegex()` passou a decidir pelo último caractere significativo em três classes (operador → regex, `)`/`]`/identificador → divisão, com lista de palavras-chave que esperam expressão); as flags do literal deixaram de sobrar soltas. Medido de novo contra o `acorn`: **0 caracteres de código apagados e 0 de texto visíveis**, nos 207 arquivos. Caso discriminador novo `TC-GRD-E6` em `test/lib/test-guardas-do-repo.js:83`, com a forma real que causou a inversão — ele acusa 6 dos 7 defeitos da forma antiga |
| F5-ordem-agregacao | 5 | Média | **A ordem editorial "as regras de agregação abrem o arquivo" é precedência real, e acrescentar o recorte do CF ao fim a quebrava.** A ordem do arquivo vira o `sortOrder` do vínculo (`srv/lib/content-packs.js:477`) e, com `firstMatchWins`, decide quem vence. Acrescentadas ao fim, `mass-role-revoke-cf` (posição 19 de identity) e `mass-cf-cleanup` (posição 8 de platform) ficavam ATRÁS das unitárias que elas agregam | Com `firstMatchWins` ligado, a revogação unitária venceria a revogação em massa e a limpeza em massa do Cloud Foundry nunca seria o achado — o inverso do que a ordem existe para garantir, e o lado do Audit Log já fazia certo | As duas voltaram ao bloco de agregação do topo do respectivo arquivo. A asserção do `TC-AREA-1` que guarda a convenção **não** foi afrouxada; ela passou a valer para as duas origens, e a mutação "regra CF de agregação devolvida ao fim" a derruba |
| F5-areas | 5 | Info | **As premissas "toda regra de área é AUDITLOG" foram restringidas, nunca afrouxadas.** `TC-INS-3` (`:381`) passou a ler o instante pelo MAPPER de cada origem, e não pelo campo `time` do Audit Log; `TC-AREA-1` (`:407`) congela agora `ruleKey` **por origem** (`RULE_KEYS` ∪ `RULE_KEYS_CF`), e uma regra que mude de conector em silêncio reprova; `TC-AREA-2` (`:466`) conta as 15 do CF entre as casas fora do corpus descontinuado, que é só de Audit Log; `TC-AREA-6` (`:656`) passou a normalizar pela origem do caso e a comparar sobreposição **dentro** da origem, porque a afinidade por regra já impede o cruzamento; `TC-AREA-8` (`:670`, `:676`, `:691`) foi de 56 para 117 casos e de 40 para 55 chaves; `TC-AREA-11` (`:1062`, `:1080`, `:1090`) confere o conector **do arquivo** em cada linha de `Rules` e no snapshot, e conta 60 regras; `TC-AFN-11` e `TC-AFN-14` (`test/integration/test-rule-affinity.js:541`, `:556`) deixaram de conferir contra o literal `'AUDITLOG'` e passaram a conferir contra o tipo declarado regra a regra | — | `TC-AREA-15` ficou **mais forte**: antes media "na fonte CF a SECURITY compila 0"; agora o pack mistura as duas origens e o filtro por entrada é medido nos dois sentidos (17 compiladas e 4 puladas no Audit Log, 4 e 17 no Cloud Foundry). Três mutações novas provadas, cada uma derrubando o caso que a guarda, com os arquivos restaurados por hash e a bateria verde no fecho |
| F5-golden-posicional | 5 | Média | **O golden dos adaptadores comparava por POSIÇÃO, e a referência virou arquivo gerado que cresce.** `test/fixtures/auditlog-payloads-referencia.json` passou a ser gerado do manifesto e foi de 56 para 117 casos, então a régua acusou 130 divergências — nenhuma delas do mapper. Medido antes de mexer: as **69 entradas gravadas no golden continuam byte a byte idênticas**, zero órfãs | Regravar o golden seria comparar a entrega consigo mesma, que é a auto-aprovação mais silenciosa que existe; e deixar como estava seria a régua acusar o mapper por uma mudança de fixture | O golden continua gravado uma vez e só lido. A comparação passou a ser por IDENTIDADE (a origem, em multiconjunto com consumo, para duplicata não casar duas entradas): registro que sumiu da fixture vira órfão e reprova, saída que mudou vira divergência e reprova. O que a régua não mede é devolvido em `naoMedidos` e dito na saída — crescimento nunca silencioso. `TC-ADP-2` congela o tamanho da régua (69/8/13), senão um golden que encolhesse passaria verde medindo menos |
| F5-cf-corpus-no-auditlog | 5 | Baixa | **O corpus do golden do Audit Log lia os registros do Cloud Foundry.** `carregarCorpus('AUDITLOG')` filtrava só por `c.raw`, e a referência passou a ser compartilhada entre origens; os 32 registros do CF entravam e só produziam `ingest_event_time_missing` | Trinta e duas linhas de "recusa por instante ausente" no corpus da régua do Audit Log, que não medem o mapper de ninguém | Passou a filtrar por `(c.connectorType ?? 'AUDITLOG') === 'AUDITLOG'` — cada caso diz de qual origem é, e a ausência da chave continua significando Audit Log, que é o que mantém o shape dos 56 casos originais |
| F6-categoria-do-seed | 6 | **Alta** | **Cinco dos treze registros de Cloud Foundry no seed da referência declaram `appliesToCategory: audit.configuration` — a categoria do Audit Log — para regras cuja própria definição endereça tipos de evento do Cloud Foundry (`audit.user.space_*`).** Os outros oito do mesmo seed declaram `cf.audit`, que é o correto. Foi a guarda de paridade nova que achou, na primeira passada contra a árvore real: sete entradas do manifesto (cinco regras, duas delas desdobradas em variantes por papel) | Uma regra restrita à categoria errada não avalia os eventos que ela existe para detectar. É o mesmo modo de falha do escape a mais achado na ETAPA 4 (`F4-escape-da-referencia`), por outro caminho: a regra instala, fica verde e nunca dispara | As regras do produto usam `cf.audit`, que é a categoria que o mapper do Cloud Foundry emite — a correção já estava certa e não estava escrita. As sete entradas ganharam `ctx.overrides.category.reason` com o achado por extenso, e a guarda passou a exigir que a folha `category eq` EXISTA sempre que a referência declara a categoria, deixando o VALOR divergir só com motivo declarado |
| F6-variante-herda-metadado-da-base | 6 | Média | **Duas regras do produto são mais graves que a referência, e a diferença estava só no arquivo do pack.** O seed da referência tem um registro por REGRA, não por variante, então o `critLevelId` de uma variante é o da base. `auth-client-auth-failed-burst-severe` é HIGH contra P2/MEDIUM da base (é a rajada severa: o mesmo `when` com limiar 100 no lugar de 10) e `plat-quota-decrease` é HIGH contra P2 da mudança genérica de cota | Herdar o metadado da base daria à variante severa a mesma severidade da base — apagando exatamente o que a variante existe para separar; e a decisão editorial do produto ficaria sem registro | As duas ganharam `ctx.overrides.criticality.reason` dizendo por que o produto decidiu diferente. A guarda confere os overrides a cada passada: tirar o motivo torna o caso vermelho, e isso foi provado por mutação na árvore real |
| F6-reimport-reverte-desdobramento | 6 | **Alta** | **Reimportar a referência revertia o desdobramento por papel, em silêncio.** O seed tem um registro por REGRA, e o casamento por conteúdo aplicava esse metadado a TODAS as variantes do mesmo id/origem — devolvendo ao alvo o `critLevelId` da base. Medido: `ACCESS_PRINCIPAL_GRANT/CF_EVENTS/developer-supporter` voltava de P2 para P1 e `ACCESS_PRINCIPAL_REVOKE/CF_EVENTS/space-manager` de P1 para P2. A regra viva continuava certa, e o manifesto passava a dizer outra coisa | O desdobramento existe para cada papel ficar com a severidade que a referência dá; revertê-lo apaga a única razão de a variante existir. E era invisível: nenhum teste olhava o manifesto depois de uma reimportação | Foi a guarda nova que achou, na primeira reimportação depois de ela existir — o defeito é anterior a esta ETAPA e vinha sendo carregado. A severidade do alvo passou a ser RELIDA do `severity.byRole` do documento da base a cada importação (função `severidadeDoPapel`), e não congelada: mudar o `byRole` na referência chega ao manifesto. Papéis que discordam entre si não são escritos — corte errado do desdobramento é finding, e quem acusa é I7. Caso `(i)` novo no self-test do gerador, com a bancada escolhendo o papel cuja severidade DIFERE da do seed; removida a correção, ele fica vermelho. O manifesto voltou ao hash exato de antes da reversão (`8beea3995532c110`), e reimportar, curar e conferir agora o deixam byte-idêntico |
| F6-guarda-morde-a-arvore | 6 | Info | **A guarda foi provada nos dois níveis.** O self-test cobre **15 casos** (11 mutações e 4 controles negativos) contra modelos montados à mão — dois a mais que os 13 previstos, porque a categoria exigiu um par positivo/controle próprio. Além dele, quatro mutações foram plantadas numa CÓPIA da árvore real e conferidas pelo caminho do produto: entrada de volta a `unreviewed`, folha trocada numa regra que o manifesto diz `equivalent`, regra sem `catalog`, e override sem motivo | — | O piso funcionou antes do previsto: a primeira tentativa de mutação copiou a árvore sem `node_modules`, e a guarda **parou no piso** em vez de julgar um corpus que não conseguia ler (`nenhuma origem lida de normalize.js: I5 não conferiria nada`). A cópia passou a receber a junção; os três arquivos tocados foram conferidos por hash antes e depois, e voltaram idênticos |
| F6-paridade-ancora-no-pack | 6 | Baixa | **A mensagem de I4 apontava o manifesto, e quem tinha mudado era a regra.** Na mutação "folha trocada em `access-group-create`" a guarda acusava certo, mas ancorava o problema na linha da entrada do manifesto — o leitor abriria o arquivo errado | O valor de uma guarda está em levar direto ao lugar de decidir; apontar o arquivo errado é o começo de a equipe desligá-la | A mensagem passou a ancorar no PACK, com arquivo e linha da regra, e nomeia a entrada na frase. As duas decisões possíveis ficam ditas: desfazer a edição, ou reclassificar como `adapted` com o diff |
| F6-superficie-sem-leitor | 6 | Baixa | **Seis funções de `gen-rules-manifest.js` estavam exportadas sem nenhum leitor fora do arquivo** (`importar`, `curar`, `semearFixtures`, `gerarReferencia`, `relatorio`, `chavesExigidas`) — são modos da linha de comando, usados só por ele | Superfície declarada sem leitor é afirmação falsa (invariante 11), e foi a própria guarda do repositório que acusou | O `module.exports` ficou com o que a guarda de paridade realmente importa (`translate`, `canon` e os vocabulários). Os dois exports de `check-rules-manifest.js` ganharam `PENDENTE-CONSUMIDOR(PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO)`: o leitor é a suíte da ETAPA 8, e o marcador morre com a frente |

| F7-v1-com-campo-inventado | 7 | Média | **Uma regra v1 discreta podia nascer com um campo que não existe no vocabulário, e instalava muda.** O ramo v1 de `compile` conferia só que `field` era string não vazia; a árvore e a agregação já recusavam a chave desconhecida desde a ADR-0034. Duas fixtures viviam disso: `UpsertSimpleRule` com `field: 'a'` (`test-rule-motor.js:394`) e três packs de bancada com `field: 'f'` (`test-pack-sync.js:250`, `:256`, `:257`) | Chave fora do vocabulário nunca casa: a regra é aceita, publicada e nunca dispara. É o alarme mudo pela porta da frente, e era a única das três formas de definição que ainda o permitia | O ramo v1 ganhou a MESMA conferência dos outros dois, e só com `knownKeys`: a classificação compila o snapshot sem vocabulário e não muda — medido (`compile({field:'naoExiste'})` sem `knownKeys` continua aceitando). As fixtures passaram a usar chaves reais; a do motor ganhou o comentário de por que, já que o caso mede a falta de publicação e não o campo |
| F7-metadado-em-portugues | 7 | Baixa | **A validação de texto do pack recusou duas fixtures que declaravam o nome como string crua em português.** `translationViolations` aceita string crua (ADR-0032) mas acusa a que tem caracteres só do português — é o sinal de que alguém escreveu um literal onde cabia o par de idiomas | Nome de regra é texto de leitura: em português cru, o cliente em inglês recebe português e ninguém percebe até a tela | As duas fixtures de rename do `test-pack-sync.js` passaram a declarar `{ en, pt }`, que é a forma de um pack real. As seis recusas novas foram provadas uma a uma, com controle positivo: criticidade fora do enum, silêncio em texto, silêncio negativo, aviso `"yes"`, nome só em `pt` e `catalog` sem `variant` |

| F8-mutacoes | 8 | Info | **As 12 mutações M-CAT-1..12 foram aplicadas nos arquivos REAIS e cada uma derrubou o caso que a guarda.** Sem exceção e sem cascata não prevista. As que tocam adaptador regravaram o índice antes de medir e depois de reverter; toda reversão foi pelo conteúdo lido ANTES, e conferida por sha lido antes da execução mutada — a execução mutada não participa da conferência (Diretiva 14). As duas suítes envolvidas fecharam verdes antes e depois da bateria | — | Duas mutações merecem nota. **M-CAT-11** (o campo da conta técnica movido para o MEIO da lista de campos) derruba o `TC-CAT-5` pela ORDEM, e não pelo valor: o golden do Cloud Foundry foi regravado uma vez só, com o diff provado limitado à chave acrescentada ao fim, e movê-la muda o `normalized` de todo registro. **M-CAT-12** (a chave de supressão sem traduzir) derruba o `TC-CAT-13`, que é o caso de retrocompatibilidade — a chave viaja como string JSON no conteúdo do sync, e comparar array com string daria diff a cada passada |
| F8-criticidade-tem-sede | 8 | Média | **A lista de criticidades que a ETAPA 7 acrescentou já tinha sede no repositório, e a guarda de superfície acusou.** `srv/lib/criticality.js:23` exporta `ORDEM` — a ordem do enum `Criticality`, escrita uma vez justamente porque já tinha sido reescrita em quatro lugares antes | Seria a quinta cópia, e a mais cara de divergir: é a que a validação do pack usa. Um valor aceito aqui e recusado pelo banco instala o pack e derruba o tenant depois, longe do lugar de decidir | Passou a importar a sede (`const { ORDEM: CRITICIDADES } = require('./criticality')`). O PROMPT prescrevia a constante local com o comentário "repetido aqui porque o catálogo é validado sem CDS" — a sede resolve os dois: ela também não depende de CDS |
| F8-exports-voltaram-com-leitor | 8 | Info | **Os dois exports que a ETAPA 6 aparou voltaram, agora com o leitor que os justifica.** `importar` e `gerarReferencia` de `gen-rules-manifest.js` são consumidos por `TC-CAT-10` (reimportação na bancada) e `TC-CAT-9` (o arquivo em disco é o derivado); o marcador `PENDENTE-CONSUMIDOR` de `check-rules-manifest.js` saiu, porque `coletar` e `verificar` passaram a ter a suíte que os exercita | — | É o ciclo que o marcador existe para permitir: a superfície nasce na etapa que a cria, marcada, e ou ganha leitor na mesma frente ou morre com ela. `curar`, `semearFixtures`, `relatorio` e `chavesExigidas` seguem internos |

| F9-silencio-do-produto-no-anexo | 9 | Baixa | **A coluna "silêncio ref × produto" do anexo de variantes trazia um marcador no lugar do valor do produto** (`0s × (ver recorte.md)`), em todas as 49 linhas que viraram regra | A coluna existe para tornar a decisão editorial visível lado a lado com o valor da referência; mandar o revisor abrir outro arquivo para responder a pergunta que a tabela existe para responder desfaz o propósito dela | `relatorio()` passou a receber os packs vivos e ler o `cooldownMinutes` de cada regra. A tabela mostra agora `0s × 60min`, `0s × 30min` e assim por diante, e as entradas sem regra continuam com `—` dos dois lados |
| F9-ancora-da-tabela | 9 | Info | **A contagem de linhas da tabela de variantes declarada no PROMPT era 150; o medido é 149** (148 entradas + cabeçalho). O separador `\|---\|` não casa `grep -c "^\| "`, que exige o espaço | — | Ajuste de âncora, não de conteúdo: a tabela tem exatamente uma linha por entrada. As outras duas contagens declaradas batem (`45 insufficient-data`, `42 out-of-scope`) |

| F10-cadeia | 10 | Info | **Os oito elos fechados no DEV, com o observado.** (1) `npm run lint` exit 0 com as 15 guardas, incluindo `[check-rules-manifest] OK`. (2) Boot: `[adapters] composição: AUDITLOG, S4_EVENTS, CF_EVENTS (contrato 1)` no `mav-ctx-srv` às `2026-09-23T12:08:10.992Z`, e `0` ocorrências de `content_pack_invalid` nos dois processos. (3) O sync, pela trilha do próprio tenant (`ContentPacks.lastSyncOutcome`): identity `0 atualizada(s), 7 criada(s), 0 desativada(s)`, security `4`, platform `3`, compliance `1` — as 15 do Cloud Foundry, e **nada mais tocado**, que é exatamente o que `TC-CAT-13` prevê. (4) SQL bruto: 15 regras CF persistidas, cada uma com a criticidade, o silêncio e o aviso do pack, `dev-deploy-sensitive-cf` com a chave de supressão gravada como TEXTO JSON `["actorGuid","targetGuid"]`, e `0` regras de pack de área sem conector. (6) `listRuleAttributes` no ar: 40 entradas, `isSystemUser` com `AUDITLOG:always, CF_EVENTS:always`, e a projeção às seis chaves antigas **idêntica** ao retrato de antes. (7) `dryRunRule` no serviço deployado: a positiva de `…-space-manager` dá `matched=1` na regra dela e `matched=0` na de `…-developer-supporter`, e no sentido inverso `1` e `0` — a disjunção do desdobramento, no ar, com a explicação nomeando `isSystemUser`. (8) `Rules?$filter=origin eq 'PACK' and connectorType eq 'CF_EVENTS'` → `@odata.count: 15` | — | **Elo 5 medido e sem veredito, por ausência de dado.** A única fonte de Cloud Foundry do tenant está `enabled=0` e não ingeriu nada depois do deploy: os 10 eventos dela são anteriores e, corretamente, não têm a chave. A sonda passou a receber o instante do deploy (`PROBE_DESDE`) e a julgar só o que veio depois — cobrar a chave de evento antigo seria exigir que o passado mudasse. Nenhuma `DT-VALIDATION-RUNTIME-PENDING` nasce daqui: o normalizador deployado é exercitado pelo elo 7 |
| F10-sonda-do-droplet | 10 | Média | **A sonda nova do droplet (`scripts/probe-catalogo-runtime.js`) nasceu com dois defeitos que produzem VERDE FALSO, e os dois foram pegos medindo.** O primeiro: `HOME` no contêiner é `/home/vcap`, não `/home/vcap/app`, e o `require` do CDS não achava nada. O segundo, mais perigoso: **SQL cru devolve as colunas na caixa do BANCO**, e a sonda imprimiu uma tabela inteira de `undefined` — com as CONTAGENS certas — e saiu `OK` | Contagem certa com valor `undefined` é a forma mais convincente de verde falso que existe: quem lê vê `15 regra(s) CF persistida(s)` e não olha a coluna | Toda leitura passa por um `ler` que normaliza as chaves para minúsculas, e o cabeçalho da sonda registra as duas armadilhas ao lado das outras quatro que o probe irmão já documentava. Também: `Events` não tem `createdAt` — o instante de chegada é `classifiedAt` |
| F11-lente-1 | 11 | **Alta** | **Manifesto que mente — 16 afirmações falsas, em duas causas-raiz.** (a) A regra R-H media "esta entrada não tem positivo no próprio bloco" e escrevia "não existe amostra que prove a variante": em 15 entradas havia, no mesmo manifesto, uma amostra do mesmo id e origem que a variante ACEITA, medida pelo motor real. (b) Uma entrada `proposal` (`SELF/CF_EVENTS/2-4-…`) tinha o MESMO hash de conteúdo de uma `equivalent` com regra viva — o `id` dela sai do título do bloco (`SELF`) e nunca casava a `catalog.id` da regra, então a heurística do título jamais era derrubada pelo fato | Um motivo que afirma mais do que mede é pior que motivo nenhum: ele encerra a pergunta. E a proposta implementada ficava fora da bijeção para sempre | (a) O motivo passou a dizer o que se mede — "sem amostra **própria**" — e, quando existe uma irmã que satisfaz, a NOMEIA: `há amostra em <key> que a satisfaz — portar exige decidir se a variante acrescenta sinal`. (b) `temRegraViva` passou a casar por chave de catálogo **ou por hash de conteúdo**, que é a identidade que o resto do importador usa. A curadoria mudou 26 entradas e continua idempotente. As categorias 1 e 2 da lente (paridade canônica das 42 `equivalent` e o `what` das 3 `adapted/diff`) saíram **limpas**, medidas contra a referência reimportada em memória |
| F11-lente-2 | 11 | **Alta** | **Sede dupla — o cabeçalho do manifesto era fotografia de constantes que ninguém confrontava.** `mapping.keys`, `policy` e `areaByClass` eram gravados a partir dos `Object.freeze` do gerador **só na criação do manifesto vazio**; depois, `lerManifesto` trazia a cópia do arquivo e `gravarManifesto` a regravava. Editar o JSON mudava o comportamento da guarda e deixava a constante mentindo para sempre; editar a constante não mudava nada. E a doc de API afirmava que a tabela de equivalência "é a política `policy` do manifesto", o que é falso em duas frentes: `policy` fala de REGIME (herdado, editorial), não de mapeamento, e a escala `P0..P3` está redigitada em três lugares | Três sedes duplas invisíveis no coração da entrega cuja tese é "uma fonte única" | `gen-rules-manifest.js --check` passa a comparar os três blocos contra a sede e a falhar nomeando qual divergiu (provado por mutação: trocar uma área no JSON → exit 1); no modo padrão ele os REGRAVA. A frase da doc de API foi corrigida para dizer o que é verdade. Dois itens da lente saíram limpos e vale registrar: **61/61** regras vivas têm exatamente uma forma de proveniência (`catalog` objeto XOR `catalog: null` + `source`), e a sobreposição de 6-gramas entre os textos das 15 regras CF e os 271 documentos da referência tem máximo de **2,9%** — os textos são autoria, não cópia |
| F11-lente-3 | 11 | **Alta** | **Contrato que a suíte não defende — 25 dos 45 pontos de acusação da guarda sobreviviam à neutralização.** Cada chamada que acusa foi trocada por `void (…)`, uma de cada vez, com a suíte e o self-test da guarda rodando a cada troca. Vinte e cinco não derrubavam nada: a guarda prometia acusar e nada provava que ela acusa | Guarda com promessa não provada é a que a próxima refatoração apaga sem que nada reclame — e ela já teria "passado" em toda revisão anterior | O self-test da guarda foi de 15 para **40 casos** (36 mutações e 4 controles negativos), um por ponto descoberto. As cinco recusas novas de `assertValid` e a do ramo v1 já caíam desde o início. A varredura também mostrou que a reversão é sã: os arquivos voltaram por sha a cada passada e as suítes fecharam verdes |
| F11-lente-4 | 11 | Média | **Texto que mente — 13 frases corrigidas, 8 alvos limpos.** As piores: a doc de arquitetura prometia que as três divergências deliberadas "ficam registradas com o motivo por extenso" e a do nível de escape **não tem motivo escrito** (só o diff mecânico); a mesma doc dizia que as duas divergências de escape vão na mesma direção, e elas vão em direções **opostas**; dizia "quinze regras não seriam portáveis sem `isSystemUser`" quando são **catorze** (a décima quinta não endereça a chave). Números: a guarda dizia "49 regras com proveniência" e são 54; o docblock da política dizia "37 de 37" e são 49 (aviso 49/49, criticidade 47/49, as duas com override declarado); `gerarReferencia` dizia "dois consumidores" e são três; o anexo dizia "as 42 entradas fora de escopo esperam por IAS e CPI" quando 24 delas são de S4_PRIVATE e não esperam nada. Também: uma citação `arquivo:linha` para a referência com faixa herdada de outro arquivo, um `@param` descrevendo só o escopo antigo, e uma isenção permanente da COMPLIANCE na conferência de área **sem comentário nenhum** | — | Todas corrigidas no lugar, com a medição que as pegou. Saíram limpos: o docblock de topo do gerador e da guarda, `assertValid`, o `_comentario` do arquivo gerado, o cabeçalho da suíte nova, e — o que mais importa — `mascarar`/`abreRegex` de `guarda.js`, cujos três comportamentos narrados têm caso executável em `TC-GRD-E6` |
| F11-lente-5 | 11 | Média | **Consumidor esquecido — um, e ele é uma sonda que o CI não roda.** `scripts/probe-areas-runtime.js:785` afirmava, no portão E4c, que toda regra das 4 áreas é `AUDITLOG`; com o recorte, ele **reprovaria um tenant saudável** listando as 15 CF como defeito. Silencioso porque `run-all-tests.js` só descobre `test/**/test-*.js` e nenhuma `probe-*.js` roda em `npm test` | O operador só descobriria rodando a sonda contra o tenant, no pior momento: durante um diagnóstico | O portão passou a conferir o conector **do catálogo, regra a regra**, e a imprimir a distribuição por conector. As outras quatro perguntas da lente saíram limpas com medição: `catalog` não vaza para banco, snapshot, API nem hash de conteúdo do sync (`contentOf` não o lista); os quatro leitores da referência de fixtures toleram crescimento, tipo e ordem; o shell tem **zero** literais de conector em `apps/` (o valor vem de `listSystemTypes` e volta como filtro); e a chave de supressão do CF é aceita nas duas portas |
| F11-lente-6 | 11 | **Alta** | **Fixture que mente — três negativas provavam o eixo errado, e há duas dívidas.** As três entradas de REVOGAÇÃO do Cloud Foundry (`space-manager`, `developer-supporter` e `_SELF`) usavam a MESMA negativa: um registro de CONCESSÃO. Ele é recusado, mas pela direção (`_add` × `_remove`), que a família inteira já distingue — não pelo papel nem pela autorrevogação, que é o que cada uma existe para provar. A família de concessão já fazia certo | Negativa que recusa pelo eixo errado deixa a variante sem prova nenhuma do que a distingue: ela passaria verde com a folha discriminante apagada | As três passaram a usar um registro REAL que recusa pela folha certa: `cfEventType eq "audit.user.space_manager_remove"` para uma, o `in` dos papéis de desenvolvedor para a outra, e `actorGuid eq "@targetGuid"` para a autorrevogação — todas conferidas pelo motor, 6 fixtures, 0 divergentes. A lente também mediu 51 positivas (29 sem ambiguidade, 16 em relação legítima de refinamento) e 102 fixtures com instante (98 limpas). O que ficou: a colisão de `guid` das cópias adaptadas e as negativas recusadas por mais de uma folha, as duas em dívida abaixo |
| F11-impressao-digital | 11 | Info | **Cinco lentes rodaram com agentes de LEITURA (`Explore`), cujo conjunto de ferramentas não tem escritor.** A impressão digital dos 803 arquivos versionáveis foi tomada antes e conferida depois: 13 mudados e 4 novos, e **cada um é uma edição minha**, nomeada — as correções das lentes 1, 2, 4 e 5, a sonda nova do droplet, e os três logs de build (movidos para o rascunho: não estavam no `.gitignore` e virariam lixo versionado) | — | A medição tem um limite que vale escrever: as correções começaram enquanto duas lentes ainda rodavam, então a janela da impressão digital não é exclusiva dos agentes. O que sustenta a garantia é o tipo do agente; a impressão digital é a segunda linha. Protocolo mais limpo para a próxima: nenhuma edição do operador entre a impressão de antes e a de depois |

| F12-consolidada | 12 | Info | **A validação consolidada, medida.** `npm test` → `79 suíte(s): 78 pass, 0 fail, 1 skip` (as 78 de antes mais `test-rules-manifest.js`; o skip é o E2E de IA, que exige chave de serviço no ambiente). `npm run lint` e `npm run lint:docs` → exit 0, com as **15** guardas. Os seis arquivos que esta entrega declarou não tocar conferem por sha com a ETAPA 0.4, um a um. Os três goldens que a Diretiva 11 protege (`AUDITLOG`, `S4_EVENTS`, catálogo) estão byte a byte iguais — `21e29b97db373d42`, `71c58c300c989ddf`, `09f366040f21a115` — e o `--conferir` fecha com `0 divergência(s)` em 119 registros. Nenhum `require` da referência em `srv/`, `scripts/` ou `test/`; nenhum segredo no anexo nem em `content/`. `catalog()` com o `assertValid` novo sobre os 7 packs: **232 ms**, bem abaixo do teto de 1000 | — | **Cinco validações declaradas no PROMPT não conferiam mais**, e o verificador oficial as pegou. Duas eram greps de PRÉ-estado da ETAPA 0 que a triagem re-executa como se fossem alegação de hoje — viraram prosa, que é a forma que não envelhece. Três eram previsões da ETAPA 4 que o recorte da ETAPA 5 mudou (20/21/8/11 no lugar de 13/17/7/8) e a substituição da constante de criticidades pela sede. Todas corrigidas pelo medido; o verificador fecha OK |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| DT-CTX-FIXTURE-GUID-DE-COPIA-01 | 11 | **O `guid` de uma cópia adaptada é o da fonte, e não o do bloco dela.** O contrato está escrito na origem de cada fixture desachatada (`guid = sha256 do bloco`) e nenhuma cópia adaptada o honra: medido, **4 guids cobrem 20 fixtures com conteúdos diferentes** — o pior deles, `35dcfef2d3da04853ed71c911c21a335`, aparece em 11 fixtures com 3 conteúdos. Como `guid` é o `nativeEventId` do adaptador do Cloud Foundry, dois registros semanticamente distintos têm a mesma identidade. **Gatilho para reabrir:** qualquer teste que ingira fixtures pelo caminho real (a UNIQUE de `(source, nativeEventId)` derrubaria um dos dois em silêncio), ou a próxima entrega que toque o corpus do CF | Média | Corrigir exige recalcular o guid nas fixtures **e** no `test/fixtures/adapters/corpus/CF_EVENTS.json`, e o corpus é a entrada do GOLDEN do Cloud Foundry — que a Diretiva 11 permite regravar UMA vez, e essa vez já foi gasta nesta entrega (com o diff provado limitado à chave acrescentada). Regravá-lo de novo aqui tiraria da régua a propriedade que a torna régua. O impacto hoje é zero: o guid sintético só existe em fixture, e em produção o `guid` vem do evento real da plataforma |
| DT-CTX-FIXTURE-NEGATIVA-MULTIFOLHA-01 | 11 | **Quinze negativas são recusadas por mais de uma folha, e por isso não isolam nada.** A origem de cada uma nomeia corretamente UMA folha recusante, mas o registro está tão distante da regra que várias folhas o recusam ao mesmo tempo — `AUTH_CLIENT_AUTH_FAILED_BURST` (3 de 3 folhas) e `INT_IFLOW_DEPLOY` (5 de 5) são os extremos. A negativa prova que a regra recusa, não O QUE ela distingue. **Gatilho:** a próxima entrega que toque as fixtures do Audit Log, ou a primeira vez que uma dessas regras mudar de condição | Baixa | As negativas são corretas (o veredito bate, medido pelo motor) — o que falta é serem informativas. Consertá-las é escolher, uma a uma, um registro real que difira da regra por UMA folha, o que é trabalho de curadoria sobre o corpus inteiro do Audit Log e não sobre o recorte que esta entrega fez |
| DT-CTX-VARIANTE-LIMIAR-SEM-CASO-01 | 11 | **A variante severa da rajada não tem fixture que toque o limiar.** `AUTH_CLIENT_AUTH_FAILED_BURST/AUDITLOG/v1-burst-severo` difere da base só em `aggregate.threshold.value` (100 contra 10); um par de fixtures de UM evento não consegue, por construção, distinguir as duas — e a positiva dela ainda declara ser "o mesmo registro" da base quando o instante difere. **Gatilho:** quando houver forma de declarar fixture de agregação (N eventos numa janela) no manifesto | Baixa | O limiar **está** provado, por outro caminho: `TC-AREA-13` semeia 100 falhas do mesmo cliente e exige que as duas rajadas disparem, e com 10 exige que só a base dispare. O que falta é a prova estar no manifesto, ao lado da entrada que a afirma |
| DT-CTX-COOLDOWN-CF-FORA-DA-CALIBRACAO-01 | 11 | **Sete das quinze regras do Cloud Foundry têm silêncio fora da calibração publicada.** `docs/api/01_Motor_de_Regras.md` declara a calibração por criticidade (`CRITICAL` 15 min, `HIGH` 30, `MEDIUM`/`LOW` 60) e nomeia sua única exceção; medido nos packs, 52 regras conformes e 9 divergentes, das quais **7 são do recorte** — p.ex. `audit-svc-deactivated-cf` (`CRITICAL`, 30 onde a calibração pede 15) e `access-principal-revoke-cf-space-manager` (`HIGH`, 60 onde pede 30). A causa é a regra de portabilidade que o PLAN fixou: herdar o silêncio da casa do Audit Log no mesmo pack. **Gatilho:** decisão do operador sobre qual das duas políticas vale | Média | Não é defeito de execução: é conflito entre duas políticas editoriais, as duas escritas. Alinhar as sete muda conteúdo de pack publicado e exige bump, hash novo e redeploy — decisão do operador, não do executor. Nenhuma guarda confere silêncio hoje (`policy.cooldownMinutes` é `editorial`), então a divergência é invisível até alguém ler as duas fontes lado a lado |
| DT-CTX-README-DA-REFERENCIA-SEM-HASH-01 | 11 | **Os 67 `README.md` do catálogo de referência são citados e não estão sob hash.** `reference.docs` registra 204 documentos e nenhum README, porque a lista de conectores não os inclui; mesmo assim uma regra viva cita um deles **com número de linha** no campo `source`, e a invariante I8 só cobre `origin.doc` de entrada. Uma linha inserida lá desloca a âncora aqui sem nada acusar. Achado material medido: o README de `CRED_SVCKEY_CREATE` diz `critLevelId` "pendente de calibracao" enquanto o seed diz `P2` e o produto instala `MEDIUM`. **Gatilho:** a próxima reimportação da referência, ou a primeira âncora quebrada | Baixa | Incluir os README no hash é decisão sobre o que a importação considera fonte — eles trazem metadado por regra que hoje vem do seed, e passar a lê-los é mudança de desenho, não correção |

---

## ATALHO DE VALIDAÇÃO PROFUNDA

> Manter somente em entrega CRÍTICA (persistência transacional, workers, máquina de estados, isolamento de tenant, contrato entre serviços). NÃO executar durante a entrega original — consumir apenas se o smoke pós-deploy identificar comportamento inesperado não explicado pelas dívidas declaradas.

**Categoria:** CRÍTICO — `assertValid` é pré-condição do boot dos dois processos; o bump dos packs faz o `pack-sync` escrever `Rules`, `RuleVersions`, `MatrixRules` e `MatrixVersions` em todo tenant com o pack instalado; `compile` v1 é porta de escrita de regra de cliente; `listRuleAttributes` é contrato entre serviços.

### Resumo de mudanças (3-5 bullets, factual)

- `content/rules-manifest.v1.json` (148 entradas, 5 status, tradução e política como dado) importado da referência por `scripts/gen-rules-manifest.js`; `test/fixtures/auditlog-payloads-referencia.json` passa a ser gerado dele.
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
| Guarda | `check-rules-manifest.js` | exit 0, 148 entradas e `0 unreviewed` na árvore deployada | `node scripts/check-rules-manifest.js` no checkout do deploy |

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
