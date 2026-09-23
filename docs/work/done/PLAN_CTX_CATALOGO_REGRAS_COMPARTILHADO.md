# PLAN — Catálogo de regras compartilhado: manifesto único, paridade de conteúdo com prova e enriquecimento do CF

**TL;DR:** O conteúdo de detecção que o produto herda do catálogo de referência (SENTINEL) passa a ter **uma fonte estruturada** no repositório — `content/rules-manifest.v1.json`, o manifesto: cada bloco de regra da referência vira uma entrada com identidade estável, predicado verbatim, metadados registrados, tabela de tradução de chaves, requisitos de atributos, **classificação com motivo** (`equivalent` · `adapted` · `insufficient-data` · `out-of-scope` · `proposal`) e fixtures positivas e negativas. Os packs de `srv/packs/` deixam de ser a única sede: cada regra viva carrega proveniência estruturada para o manifesto, e uma guarda do lint prova que o predicado, a criticidade, o aviso e a chave de supressão do pack são o que o manifesto diz — e que **toda chave que a regra endereça é produzida pelo adaptador da origem** (o que hoje deixa uma regra portada compilar e nunca casar). O mapper do CF passa a derivar `isSystemUser` como a referência, com fixtures, o que torna portáveis as 13 regras CF do seed. O validador de pack passa a recusar metadado inválido junto da condição, inclusive campo fora do vocabulário no modo v1. Resultado observável: `node scripts/check-rules-manifest.js` → exit 0 sobre ≥ 130 entradas classificadas e 46 regras vivas com proveniência; `node test/lib/test-rules-manifest.js` prova cada fixture contra o motor real (TC-MRA-16); `listRuleAttributes` mostra `isSystemUser` com **dois** produtores; o anexo traz a tabela de variantes com a coluna de motivo. É a entrega E5 do [master do motor agnóstico](../PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md) (§4.5, §8).
**Status:** Executado *(2026-09-23; aprovado pelo operador em 2026-09-22; sem ADR nova, com as ADRs 0022, 0034 e 0039 como sede do estrutural)*

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-09-23
>
> **Entregue e provado.** O manifesto existe com **148 entradas classificadas e zero sem classificação** (42 `equivalent`, 9 `adapted`, 46 `insufficient-data`, 42 `out-of-scope`, 9 `proposal`), das quais 49 viraram regra viva com positivo e negativo executáveis. As **15** regras do Cloud Foundry — e não as 13 previstas, porque as duas com severidade por papel se desdobram — estão nos quatro packs de área, que subiram para `1.1.0`, e o mapeamento do CF deriva `isSystemUser` em três passos. A guarda de paridade e o `--check` dos derivados entraram no lint, que foi de 13 para **15** guardas. No DEV: os oito elos fechados, com o sync criando exatamente 7/4/1/3 regras e **nada mais**, e a disjunção do desdobramento por papel provada no ar pelo `dryRunRule`. Detalhe em [RESOLVIDA §61](DIVIDA_TECNICA_RESOLVIDA.md).
>
> **O que a execução ensinou sobre ESTE PLAN.** Três coisas que o desenho não previa. **(1)** O PLAN previa 13 regras CF e o dado disse 15: a severidade por papel da referência não é lógica que o avaliador execute, e vira uma regra por papel — com a disjunção entre elas virando obrigação de prova, não detalhe. **(2)** O PLAN tratava o manifesto como fonte única e o cabeçalho dele (`mapping`, `policy`, `areaByClass`) como parte dessa fonte; a revisão mostrou que o cabeçalho era fotografia de constantes que ninguém confrontava — três sedes duplas dentro da entrega cuja tese é a fonte única. O `--check` passou a compará-las, e é uma lição que vale para todo artefato "gerado uma vez e depois lido". **(3)** A regra de curadoria mais delicada não é classificar: é **escrever o motivo sem afirmar mais do que se mediu**. Quinze entradas diziam "não existe amostra que prove a variante" quando a medição era "esta entrada não tem positivo próprio" — e havia, no mesmo arquivo, uma amostra irmã que a variante aceita.
>
> **Sucessor.** Nenhum PLAN sucessor é exigido por esta entrega. Os cinco resíduos estão em [CONSOLIDADA §33](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md), com gatilho próprio; o mais próximo de virar trabalho é a decisão editorial sobre a calibração do tempo de silêncio, que é do operador. O portfólio do motor agnóstico ([master](../PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md) §8) fecha a E5 com esta entrega.
**Dependências:** [PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md](../PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md) §1.3 (objetivo 4), §4.5 e §8 (E5 depende de E2 e E4); E2 executada — a tabela de equivalência de metadados que "o importador de catálogo consome" está em [01_Motor_de_Regras.md](../../api/01_Motor_de_Regras.md) (:460-470); E4 executada — `type`/`presence`/`producersOf` no contrato do adaptador, `kit.js`, corpus e golden por adaptador ([done/PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md](PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md)). Permanecem em vigor [ADR-0022](../../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) (packs são arquivos versionados; sync por `ruleKey`), [ADR-0032](../../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md), [ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md), [ADR-0034](../../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md) r.2 e r.5 (porte de conteúdo é tradução de chave por tabela versionada que acompanha o conteúdo) e [ADR-0039](../../architecture/adr/ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md) r.3. O par [PLAN_CTX_PACKS_AUDITLOG_POR_AREA.md](../PLAN_CTX_PACKS_AUDITLOG_POR_AREA.md) está executado, pendente só de uma sessão de tela que não é desta entrega; esta entrega edita os packs que ele criou.
**Escopo:** Conteúdo (`content/rules-manifest.v1.json` NOVO, `srv/packs/*.json` vivos) | Service (`srv/lib/content-packs.js`, `srv/lib/rule-evaluator.js`, `srv/connectors/adapters/{kit,AUDITLOG/normalize,CF_EVENTS/normalize}.js`) | Build e lint (`scripts/gen-rules-manifest.js`, `scripts/check-rules-manifest.js`, `package.json`) | Testes | Docs (`docs/architecture/catalogo-de-regras-compartilhado.md` NOVO, API 01/02/03, anexo). **Sem schema change. Sem app UI5. Sem endpoint, action ou parâmetro novo.**
**Arquivos afetados:**
- `content/rules-manifest.v1.json` — NOVO: o manifesto — referência (raiz, revisão, hash por documento), tabela de tradução, política de metadados, tabela classe → área e as entradas classificadas com fixtures
- `scripts/gen-rules-manifest.js` — NOVO: `--importar <raiz-da-referência>` (lê o checkout irmão como DADO e regrava as entradas preservando a curadoria), regeneração dos derivados (`test/fixtures/auditlog-payloads-referencia.json`), `--check` (derivado ≡ manifesto) e `--relatorio <arquivo.md>` (a tabela de variantes)
- `scripts/check-rules-manifest.js` — NOVO: guarda executável — invariantes do manifesto, bijeção com as regras vivas dos packs, paridade de predicado/metadados, requisitos de atributos × produtores, desdobramento de `byRole`
- `srv/connectors/adapters/kit.js` — `contaTecnica(user)` e `SYSTEM_USER_LITERALS` realocados do AUDITLOG; `CAMPO_IS_SYSTEM_USER` (metadado compartilhado da chave)
- `srv/connectors/adapters/AUDITLOG/normalize.js` — importa `contaTecnica` e `CAMPO_IS_SYSTEM_USER` do kit; saída byte a byte igual
- `srv/connectors/adapters/CF_EVENTS/normalize.js` — `contaTecnicaCf(raw)` (os três passos da referência) e o campo `isSystemUser` no fim de `CF_FIELDS`
- `srv/lib/content-packs.js` — `assertValid` valida metadados junto da condição (criticidade, cooldown, aviso, texto nos dois idiomas, `catalog`)
- `srv/lib/rule-evaluator.js` — modo v1 de `compile` confere `field` contra `knownKeys` como o modo árvore já faz
- `srv/packs/btp-auditlog-{identity,security,compliance,platform}.v1.json`, `srv/packs/connectivity-baseline.v1.json` — `catalog` em toda regra viva (proveniência, sem bump) e, nos packs de área que as recebem, as regras CF classificadas portáveis, com bump de versão
- `package.json` — `lint:guardas` ganha as duas guardas; `gen:manifest`
- `test/lib/test-rules-manifest.js` — NOVO: TC-CAT-1..12 (TC-MRA-16 entre eles)
- `test/fixtures/rules-manifest/referencia-minima/**` — NOVO: uma referência mínima (2 documentos + seed de 3) para provar o importador sem o checkout irmão
- `test/fixtures/auditlog-payloads-referencia.json` — passa a ser GERADO do manifesto (mesmo shape; mesmos 56 casos)
- `test/fixtures/adapters/corpus/CF_EVENTS.json`, `test/fixtures/adapters/golden/CF_EVENTS.json` — corpus ganha os atores técnicos; golden regravado com diff limitado à chave nova
- `test/lib/test-pack-areas.js` — TC-AREA-1 (conjuntos e hashes congelados), TC-AREA-8 (lê os casos do arquivo gerado, shape inalterado), TC-AREA-10 (`catalog` em vez de `source`)
- `test/lib/test-adapters.js` — TC-ADP-11: `isSystemUser` com dois produtores
- `docs/architecture/catalogo-de-regras-compartilhado.md` — NOVO: o manifesto, a classificação, as guardas e o caminho de uma regra nova
- `docs/api/01_Motor_de_Regras.md` (:465), `docs/api/02_Ingestao_e_Fontes.md` (§5, bloco CF), `docs/api/03_Classificacao_e_Notificacao.md` (§6), `docs/api/requests/01_motor_de_regras.http` — a linha de `classId` reescrita como o medido; `isSystemUser` na tabela do CF; de onde vem o conteúdo gerenciado
- `docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/{README.txt,variantes.md,importacao.txt}` — NOVOS: a tabela de variantes com a coluna de motivo (gerada) e o relatório da importação
- `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` — `DT-CTX-VOCABULARIO-POR-CONECTOR-01` e `DT-CTX-REGRA-V1-CAMPO-FORA-DO-VOCABULARIO-01` fecham aqui

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | Master §4.5: fonte estruturada única com IDs, versões, variantes, predicados, metadados, requisitos de atributos e fixtures; separar implementado de proposto | O manifesto é a SEDE do conteúdo herdado; os packs são artefato do produto derivado dele e provado contra ele. Entrada sem classificação (`unreviewed`) reprova o lint — a curadoria é obrigatória, nunca implícita. |
| P2 | ADR-0034 r.5: porte de conteúdo é tradução de chave por tabela versionada que acompanha o conteúdo; campo sem chave equivalente = regra não portável **declarada**, com o campo nomeado | A tabela de tradução (`mapping.keys`) vive no manifesto, como dado. `requires` de cada entrada são as chaves do CTX após tradução; a guarda exige que o adaptador da origem as **produza** (`producersOf`) — não basta existirem no vocabulário por outra origem. |
| P3 | Master §4.5: artefatos versionados para os dois produtos, **sem código importado entre repositórios em runtime** | O checkout de referência é lido como DADO, por um script de desenvolvimento, sob caminho explícito. `npm test`, `npm run lint` e o boot não dependem dele. O manifesto registra a revisão e o hash de cada documento lido. |
| P4 | Master §4.5: `severity.byRole` não é aceito e ignorado; variantes explícitas com cobertura e precedência provadas | A entrada com `byRole` é `adapted` por **desdobramento** (`adaptation.kind: 'split'`), sem `ctx` próprio: cada papel aponta a variante que o carrega; a guarda prova cobertura (todo papel aparece) e disjunção (as fixtures positivas de uma variante são negativas das outras). |
| P5 | E2 decidiu a equivalência de metadados ([01_Motor_de_Regras.md](../../api/01_Motor_de_Regras.md) :460-470): `P0..P3 → criticality`, cooldown por divisão exata sem arredondamento, `dedupKeyFields → suppressionKeyFields` traduzido; `classId`, `bucket`, `notifyChannel`, `appliesToCategory` com destino próprio | O manifesto REGISTRA todo metadado da referência (nada é descartado) e declara, por campo, se o pack o **herda** ou se é **editorial** (§3.4). A guarda confere a herança exata; o editorial é registrado e visível no anexo. |
| P6 | Equivalência primeiro, enriquecimento em etapa própria com fixtures (master R4; E4 P3) | Um único enriquecimento: `isSystemUser` no CF. Golden do CF regravado com diff **limitado** à chave nova em cada registro; AUDITLOG e S4 byte a byte iguais. Nenhuma outra derivação entra (§3.5 declara as divergências que ficam). |
| P7 | Master §4.5: proposta sem sinal comprovado não vira regra funcional | Só entrada `equivalent`/`adapted` tem `ctx` (regra de pack), e só com ≥ 1 positivo e ≥ 1 negativo de origem declarada. `proposal`, `insufficient-data` e `out-of-scope` ficam no manifesto com motivo, sem regra. |
| P8 | ADR-0022 e TC-AREA-1: identidade por `ruleKey`; conteúdo × versão congelado; pack descontinuado é fixture histórica | Proveniência (`catalog`) **não é conteúdo**: não entra em `CONTENT_FIELDS`, não exige bump, não chega ao tenant. Os packs `deprecated` (`btp-audit-baseline`, `btp-auditlog-corpus`) ficam intocados. Regra nova de pack = bump de versão do pack, como sempre. |
| P9 | Git é atividade do operador (ADR-0001, invariante 4) | O §8 só tem arquivos de código, teste, conteúdo e doc. |

### 0.1 Correção de premissa herdada

- **"`classId` → prefixo da chave de catálogo (`Rules.ruleKey`)"** ([01_Motor_de_Regras.md](../../api/01_Motor_de_Regras.md) :465) — **não se verifica** como regra: medido sobre as 37 regras vivas com origem no seed, o `ruleKey` começa pelo `classId` em kebab-case em **22**; as outras 15 usam a família ou a regra (`mass-role-revoke` × `BEHAVIOR_MASS`, `int-credential-change` × `INT_DATA`, `plat-subaccount-create` × `PLAT_LIFECYCLE`). O manifesto registra o `classId` e a tabela **classe → área** medida (§3.4); a guarda confere a área do pack, não o prefixo. A linha da doc é reescrita com o que é verificável.
- **"AUDITLOG — o CTX já tem os equivalentes"** dos derivados da referência (E4 P3) vale para o valor explícito, não para a heurística: `crudTypeResolved` da referência cai numa busca de substring `DELETE|CREATE|UPDATE` em `message.object.type` e em `message.data` quando o explícito falta (`sentinel/srv/lib/record-preprocess.js:40-54`); o CTX deriva `crudType` só do explícito (`srv/connectors/adapters/AUDITLOG/normalize.js:319`, dentro de `deriveConfiguration` :174). É **divergência deliberada** desta entrega (§3.5), não enriquecimento pendente: a heurística é compatibilidade da referência com regras antigas dela ("compatível com audit-rules v3"), e `UPDATE` como substring de um JSON de atributos é falso positivo estrutural.
- **A contagem de blocos.** A [análise](../anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/analise.md) §3 mediu **132** blocos JSON estritos com `when` nos cinco arquivos de conector; uma varredura de todos os `.md` do catálogo encontra **138** (202 blocos `json`, 198 parseáveis, 60 de amostra). A diferença são blocos em `README.md` de regra e em `Candidatos_Regras.md`. O escopo do importador é fixado aqui (§3.2): os cinco arquivos de conector mais `Candidatos_Regras.md`; o número exato é medido e registrado na importação, nunca suposto.

---

## 1. Contexto

### 1.1 Estado atual

Medido em 2026-09-22, na árvore de trabalho deste repositório e no checkout irmão `../sentinel`.

**A referência é markdown, e só.** `sentinel/docs/rule-classifier/rules-catalog/`: 6 famílias (ACCESS 25, BEHAVIOR 5, CONNECTIVITY 5, CREDENTIALS 6, INFRASTRUCTURE 9, INTEGRATION 11), **61 pastas de regra**, 275 arquivos — por conector: `AUDITLOG.md` 49, `CF_EVENTS.md` 51, `IAS_CHANGELOG.md` 45, `CPI.md` 44, `S4_PRIVATE.md` 14 (59 deles são o placeholder "Sem regra associada"). A identidade é `<FAMÍLIA>/<RULE_ID>/<CONECTOR>.md`. **Variantes são títulos**, não dados (`## Variante oficial: Space Manager (P1)`, `## Variantes opcionais…`, `## Sugestao: …`), cada uma seguida de um bloco JSON independente. **Maturidade é prosa** ("Implementado" 111 ocorrências, "Pendente" 232, "Candidato" 81, "Validado" 82, "Proposta" 14). **Não há versão** por regra nem por catálogo — só a matriz versiona lá. O YAML de "Metadados padrao por regra" (`Catalogo_Regras.md:367-398`) é documentação, consumido por ninguém. O dialeto lê só `when`/`type`/`aggregate` (`rules-engine/01-rule-definition-dsl.md:38, :73-91`); `severity`, `dedupKeyFields` e `dedupCooldownSec` dentro de um bloco são ignorados pelo motor de lá. Dois blocos carregam `severity.byRole` (`ACCESS/ACCESS_PRINCIPAL_GRANT/CF_EVENTS.md:54-73` é o representativo — e o próprio documento manda "instanciar a regra dedicada" se o motor não suportar). Chaves de topo nos blocos de regra: `when` 138, `type` 19, `aggregate` 19, `ruleId` 3, `severity` 2, `dedupKeyFields` 1, `dedupCooldownSec` 1. Operadores: `eq` 410, `in` 41, `regex` 27, `contains` 25, `gte` 19, `exists` 12, `notRegex` 4, `startsWith` 2, `notIn` 2, `notContains` 2, `neq` 1 — todos do dialeto do CTX. Campos mais usados: `category` 133, `isSystemUser` 81, `cfEventType` 38, `crudTypeResolved` 28, `objectTypeNorm` 26. Amostras: 60 blocos `## Exemplo de evento…` em 57 arquivos, no shape **achatado** da referência (`"actor.type": "user"`, `"cfEventType": "audit.user.space_manager_add"`), não no cru da origem; negativos só em prosa. Nada em `test/`, `scripts/` ou `package.json` de lá lê o catálogo; as contagens do próprio catálogo já divergem (58 em `Catalogo_Regras.md:363`, 52 em `Catalogo_Classes.md:29`, 61 pastas; `AUTH_SSO_DOMAIN_CHANGE` listada sem pasta).

**A referência tem UM artefato legível por máquina: o seed.** `sentinel/scripts/seed/rules-baseline.jsonl` — 56 registros `{ruleId, classId, critLevelId, name, appliesToCategory, ruleType, bucket, notify, notifyChannel, dedupCooldownSec, dedupKeyFields, ruleDefinition}`: 32 `_AUDITLOG`, 13 `_CF_EVENTS`, 8 `_IAS_CHANGELOG`, 3 `_CPI`; `critLevelId` P0 12 · P1 17 · P2 23 · P3 4; `ruleType` event 49 · aggregate 7; `dedupCooldownSec` **0 em 55** (60 s só em `DEV_DEPLOY_SENSITIVE_CF_EVENTS`, o único com `dedupKeyFields: ["actor.guid","target.guid"]`). É a ele que 69 das 78 regras dos packs apontam em `source` (`"sentinel/scripts/seed/rules-baseline.jsonl ruleId=…"`).

**Um terceiro consumidor já existe.** `site/scripts/sync-sentinel-rule-catalog.mjs` lê a mesma pasta, infere um enum de status **da prosa** (`:21-29`, `:100-108`) e gera as páginas públicas; `check-sentinel-public-catalog.mjs:29-32` é a única validação automática dos blocos JSON do catálogo em qualquer repositório — e vive no site.

**Os packs do produto.** `srv/packs/`: 7 arquivos, 133 KB. Vivos: as 4 áreas (`btp-auditlog-identity` 13, `-security` 17, `-compliance` 7, `-platform` 8 — 45 entradas, 40 definições distintas, 5 gêmeas) e `connectivity-baseline` (1, produção do próprio produto: `source.silent` do watchdog). Descontinuados: `btp-audit-baseline` (6, v1) e `btp-auditlog-corpus` (32). Toda regra viva é AUDITLOG (`connectorType` na regra, nunca no cabeçalho); 55 folhas `isSystemUser`; nenhuma usa `suppressionKeyFields`. Proveniência é **texto livre** em `source`: 37 das 45 de área citam o seed por `ruleId`; 8 citam um documento por linha (`AUDIT_SVC_DEACTIVATED`, `PLAT_QUOTA_DECREASE`, `PLAT_SUBACCOUNT_UPDATE`, `ACCESS_USER_DELETE`, `Candidatos_Regras.md:286`…). Paridade medida entre as 37 e o seed: **criticidade 37/37** pelo mapa `P0→CRITICAL … P3→LOW`; **aviso 37/37**; **cooldown 0/37** — a referência tem 0 s, os packs escolheram 15/30/60 min (decisão editorial do produto, tomada na derivação de 2026-08-23 e nunca escrita como tal); classe → área é consistente (`ACCESS_*`/`BEHAVIOR_MASS` → IDENTITY, `AUTH_*`/`CRED_*`/`CONN_*`/`INT_*` → SECURITY, `PLAT_*`/`INT_IFLOW` → BASIS; gêmeas em COMPLIANCE).

**O validador de pack.** `srv/lib/content-packs.js → assertValid` (:148-259): `packId`/`area`/`version`/`name`, `connectorType` conhecido (cabeçalho e regra, com o cabeçalho como default e a paridade regra × cabeçalho), `deprecated.replacedBy`, `ruleKey` única, forma de `twinOf`, um modo por regra (ADR-0033 r.2), `suppressionKeyFields` contra o vocabulário e `compile(definition, { knownKeys })`. O que ele **não** vê: `criticality` fora do enum, `cooldownMinutes` não numérico, `notify` não booleano, texto sem um dos idiomas — hoje isso é caso de suíte (TC-AREA-10 :754, TC-AREA-1 :388 com `CONTEUDO_POR_VERSAO` :427), não recusa do catálogo; e **campo fora do vocabulário no modo v1**: `compile` só confere `knownKeys` na folha da árvore (`srv/lib/rule-evaluator.js:418-420`, `:442-444`); o ramo v1 (:632-649) não consulta `state.knownKeys` — é a `DT-CTX-REGRA-V1-CAMPO-FORA-DO-VOCABULARIO-01`, cujo gatilho é esta entrega. Quem passa `knownKeys` hoje: as portas de escrita (`srv/service.js:90`), a explicação do dry-run (:1537, :1685), o install (:1963), o `describe` (:3291) e o próprio `assertValid`; a classificação compila o snapshot **sem** `knownKeys` — fechar o ramo v1 recusa na escrita e na instalação, nunca na avaliação.

**Fixtures.** `test/fixtures/auditlog-payloads-referencia.json`: 56 casos `{ruleKey, origem, casa, raw}` (42 positivos, 14 negativos), com a origem declarada caso a caso (documento:linhas, "cópia adaptada" nomeada ou `test-normalize.js`); consumido por TC-AREA-8 (`test-pack-areas.js:84`, :669) e pelo harness do golden (`test/_harness/adapters-golden.js`). Corpus do CF (`test/fixtures/adapters/corpus/CF_EVENTS.json`): 8 registros, **todos com ator humano** `user|*@empresa.com` — a distinção humano × técnica não tem como ser provada no CF hoje. Nenhuma fixture para as 13 regras CF do seed.

**Vocabulário e produtores.** `producersOf('isSystemUser')` → **um** produtor (AUDITLOG; `srv/connectors/adapters/AUDITLOG/normalize.js:375-387`, `presence: 'always'`, derivado por `isSystemUser(user)` :131-140 sobre `SYSTEM_USER_LITERALS` :118-120 — "cópia adaptada de `sentinel/srv/lib/audit-rules.js:25-45`", com a nota de que os overrides por conector do CF e do IAS "não entram: são de conectores que este produto não tem"). `CF_FIELDS` (`CF_EVENTS/normalize.js:91-231`): 13 chaves, sem `isSystemUser`. A referência deriva no CF em **três passos** (`record-preprocess.js:275-286`): heurística padrão sobre `actor.name`, depois `actor.type !== 'user'` ⇒ técnica, depois `^provisioned_user_operations-.*@uaa\.` ⇒ técnica. Medido: as **13** regras CF do seed referenciam só `category`, `cfEventType`, `isSystemUser`, `actorGuid`, `targetGuid`, `targetName` — tudo no vocabulário do CF **exceto `isSystemUser`**, usado por 11 delas (2 são agregações: `MASS_CF_CLEANUP` por `actorGuid`, `MASS_ROLE_REVOKE` por `actorGuid` com distintos de `targetGuid`). As 8 do IAS e as 3 do CPI referenciam chaves de origens sem adaptador.

**Instrumentos que já existem.** [medir.cjs](../anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/medir.cjs): a varredura dos arquivos de conector, a extração dos blocos, a tabela de 25 renomeações (`user→actorId`, `crudTypeResolved→crudType`, `message.object.id.onBehalfOf→onBehalfOf`, `actor.guid→actorGuid`…), `translate()` e `compilation()` — é o núcleo do importador, hoje preso a um anexo. [sondas.json](../anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/sondas.json): as três divergências reproduzidas.

### 1.2 Problema

O produto tem 45 regras portadas de um catálogo que não tem forma legível por máquina, sem versão nem status estruturado, e a proveniência delas é texto livre: ninguém consegue responder "esta regra ainda é o que a referência diz?", "o que mudou lá desde que portamos?" ou "por que as outras 90 variantes não estão aqui?" sem reler 275 arquivos. A criticidade e o aviso foram herdados e o cooldown foi decidido, mas nada registra qual é qual — o próximo porte pode inverter as duas coisas em silêncio. Uma regra portada compila contra o vocabulário **da união** e nunca casa na origem que não produz a chave (a sonda da análise; `producersOf` já publica o fato desde a E4b, mas nenhuma guarda o consome). O CF, que a referência cobre com 13 regras, tem zero regras no produto porque o mapper não distingue humano de técnica. O validador aceita pack com criticidade inexistente e regra v1 com campo que não existe. E o master §1.3 exige que todo conteúdo da referência seja "aceito, adaptado com evidência ou declarado incompatível por motivo específico" — hoje o "declarado" não existe em lugar nenhum. Por que agora: E2 e E4 entregaram as duas metades que isto consome (a tabela de equivalência de metadados e `type`/`presence`/`producersOf`), e o operador fará o pente-fino do portfólio ao fim desta entrega.

### 1.3 Objetivo (verificável)

- `ls content/rules-manifest.v1.json` → existe; `node scripts/check-rules-manifest.js` → exit 0, imprimindo `N entradas · E equivalent · A adapted · I insufficient-data · O out-of-scope · P proposal · 0 unreviewed` com N ≥ 130 e a soma fechando em N.
- Toda regra viva de pack tem `catalog` (objeto ou `null`); toda entrada `equivalent`/`adapted` com `ctx` tem exatamente uma regra viva (mais as gêmeas dela) e ≥ 1 fixture positiva e ≥ 1 negativa; `node test/lib/test-rules-manifest.js` → cada fixture, normalizada pelo adaptador da origem e avaliada pela regra do pack compilada com o vocabulário real, produz o veredito declarado (TC-MRA-16).
- `node -e "console.log(require('./srv/connectors/normalize').producersOf('isSystemUser').map(p=>p.connectorType+':'+p.presence).join(','))"` → `AUDITLOG:always,CF_EVENTS:always`; `GET /main/listRuleAttributes()` no DEV mostra o mesmo.
- Um pack com `criticality: 'URGENT'`, `cooldownMinutes: '60'`, `notify: 'yes'`, `name` só em pt, ou regra v1 com `field: 'inexistente'` é recusado por `assertValid` nomeando pack, regra e campo; a mesma regra v1 é recusada por `compile` quando `knownKeys` é passado.
- `docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/variantes.md` traz uma linha por entrada com as colunas `id · conector · variante · status · classe do motivo · motivo · pack/ruleKey · fixtures (+/−)` — gerada do manifesto, não escrita à mão.
- `SELECT ruleKey, connectorType, criticality FROM mav_context_Rules WHERE origin='PACK' AND connectorType='CF_EVENTS'` no tenant do DEV → ≥ 1 linha depois da passada de `pack-sync`, com `lastSyncOutcome` nomeando as criadas.

---

## 2. Modelo de dados

**Sem schema change.** `Rules` (`db/schema.cds:241`; `criticality` :255, `cooldownMinutes` :265, `suppressionKeyFields` :273, `notify` :274, `origin` :276, `pack` :278, `ruleKey` :282), `ContentPacks` (:457), `MatrixRules` (:371) e `RuleVersions` (:442) são lidas e escritas como hoje pelo install (`srv/service.js:1963`) e pelo sync (`srv/lib/pack-sync.js:491-515`). A proveniência fica **no arquivo do pack**, nunca em coluna: o tenant não precisa dela, e coluna nova exigiria decisão em dois mapas (retenção e integridade referencial) por um dado que só o repositório lê.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Rules`, `ContentPacks`, `MatrixRules`, `RuleVersions` | **Existentes**, inalteradas | `db/schema.cds:241`, `:457`, `:371`, `:442` |
| `installContentPack`, `listContentPacks`, `type PackCatalogEntry`, `type InstallResult` | **Existentes**, inalterados (nenhum campo novo servido) | `srv/service.cds:360`, `:498`, `:884`, `:778` |
| `assertValid`, `CONTENT_FIELDS`, `syncPlan`, `catalog`, `assertCatalogConsistent` | **Existentes** — `assertValid` ganha as recusas de metadado; os demais inalterados | `srv/lib/content-packs.js:148`, `:278`, `:415`, `:99`, `:322` |
| `compile` (ramo v1), `assertShape` (folha) | **Existentes** — o ramo v1 ganha a conferência de `knownKeys` | `srv/lib/rule-evaluator.js:576`, `:632-649`; `:418-420` |
| `isSystemUser`, `SYSTEM_USER_LITERALS` (AUDITLOG) | **Existentes → REALOCADOS** para o kit como `contaTecnica`/`SYSTEM_USER_LITERALS` | `srv/connectors/adapters/AUDITLOG/normalize.js:131-140`, `:118-120` |
| `CAMPO_EVENT_TYPE`, `CAMPO_CATEGORY`, `CAMPO_ACTOR_ID`, `lacoDeCampos` | **Existentes** | `srv/connectors/adapters/kit.js:99`, `:123`, `:75` |
| `CAMPO_IS_SYSTEM_USER`, `contaTecnica` | **NOVOS (criados neste PLAN)** | `srv/connectors/adapters/kit.js` |
| `contaTecnicaCf`, campo `isSystemUser` de `CF_FIELDS` | **NOVOS (criados neste PLAN)** | `srv/connectors/adapters/CF_EVENTS/normalize.js` |
| `producersOf` | **Existente** (E4b) — consumidor novo: a guarda | `srv/connectors/normalize.js:21`, `:56` |
| `content/rules-manifest.v1.json` | **NOVO** | raiz do repositório |
| `scripts/gen-rules-manifest.js`, `scripts/check-rules-manifest.js` | **NOVOS** | — |
| `test/lib/test-rules-manifest.js`, `test/fixtures/rules-manifest/referencia-minima/**` | **NOVOS** | — |
| `test/fixtures/auditlog-payloads-referencia.json` | **Existente → GERADO** do manifesto (mesmo shape) | `scripts/gen-rules-manifest.js` |
| `docs/architecture/catalogo-de-regras-compartilhado.md` | **NOVO** | — |

---

## 3. Arquitetura — decisões

### 3.1 Decisão central — o manifesto vive no repositório do produto, é gerado da referência e curado à mão; os packs são provados contra ele

| Critério | **A — manifesto em `content/` neste repositório, importado da referência como dado, curadoria preservada na regeneração, packs provados por guarda (escolhida)** | B — manifesto no repositório da referência, gerado do markdown de lá | C — os packs continuam a única sede; proveniência em texto (hoje) | D — importador em runtime/boot (o produto lê a referência ao subir) |
|---|---|---|---|---|
| Quem edita a classificação | quem porta o conteúdo, no mesmo repositório em que o pack é provado | outro repositório, outro ciclo, fora do perímetro desta entrega (master: arquivos afetados não incluem `sentinel/`) | ninguém — não existe | ninguém — não há curadoria |
| Prova de paridade pack × referência | guarda no lint, sem checkout irmão (P3) | exigiria ler o outro repositório no lint deste | inexistente | no boot do tenant — tarde demais (R8 do master) |
| Deriva da referência | detectável: hash por documento + revisão registrados; `--importar` reporta mudado/novo/removido e rebaixa a `unreviewed` | idem, mas a curadoria viveria longe da prova | invisível | invisível e em produção |
| Uso pelos dois produtos | formato neutro (predicado da referência verbatim + tradução como dado); a referência pode derivar o seed dela do mesmo arquivo — decisão adiada, com gatilho (§3.8) | natural para a referência, hostil para o CTX | não compartilhável | viola "sem código importado em runtime" |
| Precedente no repositório | `srv/catalog/system-types.v1.json` (dado versionado + `assertCatalogConsistent`); `adapters/index.json` (gerado + `--check`) | — | o `source` de hoje | — |

**D rejeitada:** viola a premissa P3 e o R8 do master (falha só no tenant). **C rejeitada:** é o estado que o problema descreve. **B rejeitada:** a curadoria e a prova ficariam em repositórios diferentes, e esta entrega não tem mandato sobre o outro. **A escolhida.** Invariantes que a protegem: `check-rules-manifest.js` no `lint:guardas` (bijeção, paridade, requisitos × produtores, `unreviewed` reprova) e `gen-rules-manifest.js --check` (derivado ≡ manifesto); o importador **preserva** os campos de curadoria quando o bloco não mudou e rebaixa a `unreviewed` quando mudou — a deriva nunca passa despercebida nem apaga trabalho feito.

Onde vive: **`content/`, na raiz.** Não em `srv/` porque nada em runtime o lê e o `cds build` copia `srv/` inteiro para o droplet (E4 §1.1) — seriam ~250 KB de dado morto no pacote; não em `test/` porque é conteúdo do produto, não fixture; não em `docs/` porque é dado, não prosa. Um diretório neutro na raiz diz o que ele é: conteúdo compartilhável, do produto, fora do serviço.

#### 3.1.1 Custo único × custo recorrente (PLAN_GUIDE §3.5.1)

| Costura | Recorrência | Decisão |
|---|---|---|
| Proveniência em `source` (texto livre, 9 formatos distintos medidos) | **Certa** — toda regra portada escreve a sua; ninguém a lê por máquina | `catalog: { id, connector, variant }` estruturado, resolvido pela guarda; custo único pago aqui (46 regras) |
| A tabela de tradução de chaves (25 renomeações), hoje num anexo (`medir.cjs`) | **Certa** — todo porte a reaplica; hoje à mão | `mapping.keys` no manifesto (ADR-0034 r.5); o importador a aplica, a guarda a confere |
| "Compila contra a união" (`assertValid` com `knownKeys` da união) | **Certa** — toda regra de origem que não produz a chave | Guarda: `requires` ⊆ `producersOf` da origem da entrada. O `assertValid` **continua** com a união (uma regra sem `connectorType` é legitimamente avaliada em toda fonte — mudar o gate do pack seria decisão de produto fora do escopo); a recusa fica onde a origem é conhecida: o manifesto |
| Heurística de conta técnica duplicada por adaptador | **Provável** — IAS e CPI planejados repetiriam os 10 literais | `contaTecnica` no kit, overrides por adaptador (a referência faz o mesmo: padrão + override por conector) |
| Congelamentos de `test-pack-areas.js` (conjuntos de `ruleKey`, hashes por versão) | Nenhuma nova — são o check executável do ADR-0022 e continuam | Ficam; o recorte os atualiza como o próprio caso instrui |
| `srv/service.js` install e `pack-sync.js` | **Nenhuma** — leem o pack como hoje; `catalog` é ignorado por `contentOf` | Intocados |

### 3.2 O formato do manifesto

```jsonc
// content/rules-manifest.v1.json — chaves ordenadas, \n no fim, gerado por `npm run gen:manifest -- --importar ../sentinel` e curado à mão nos campos marcados ✎
{
  "manifestVersion": "1.0.0",
  "reference": {
    "product": "SENTINEL",
    "root": "docs/rule-classifier/rules-catalog",           // lido como DADO, sob a raiz passada em --importar
    "seed": "scripts/seed/rules-baseline.jsonl",
    "revision": "<hash do checkout, lido com git rev-parse HEAD, ou null>",
    "docs": { "ACCESS/ACCESS_PRINCIPAL_GRANT/CF_EVENTS.md": "<sha256 do arquivo>", "…": "…" }
  },
  "mapping": { "keys": { "user": "actorId", "crudTypeResolved": "crudType", "actor.guid": "actorGuid", "…": "…" } },   // as 25 de medir.cjs
  "policy": {                                                // por campo: o pack HERDA (guarda confere exato) ou é EDITORIAL (registrado, não conferido)
    "criticality": "inherited", "notify": "inherited", "suppressionKeyFields": "inherited-translated",
    "cooldownMinutes": "editorial"                           // medido: 0 s na referência em 55 de 56; o produto decide a janela por regra
  },
  "areaByClass": { "ACCESS_GROUP": "IDENTITY", "ACCESS_PRINCIPAL": "IDENTITY", "BEHAVIOR_MASS": "IDENTITY", "AUTH_IDP": "SECURITY", "PLAT_LIFECYCLE": "BASIS", "…": "…" },
  "entries": [
    {
      "key": "ACCESS_PRINCIPAL_GRANT/CF_EVENTS/space-manager",   // <id>/<conector da referência>/<variante>; único
      "hash": "<sha256 do bloco canônico>",                      // identidade de CONTEÚDO: é por ele que a reimportação reencontra a entrada
      "id": "ACCESS_PRINCIPAL_GRANT", "family": "ACCESS", "connector": "CF_EVENTS",
      "variant": "space-manager",                                // ✎ slug do título mais próximo acima do bloco ("base" para a definição oficial); preservado por hash
      "origin": { "doc": "ACCESS/ACCESS_PRINCIPAL_GRANT/CF_EVENTS.md", "heading": "Variante oficial: Space Manager (P1)", "lines": "82-92" },
      "definition": { "when": { "all": [ /* VERBATIM da referência — vocabulário DELA */ ] } },
      "metadata": { "critLevelId": "P1", "classId": "ACCESS_PRINCIPAL", "bucket": "Security", "notify": true, "notifyChannel": "SECURITY",
                    "dedupCooldownSec": 0, "dedupKeyFields": null, "appliesToCategory": "cf.audit", "seedRuleId": "ACCESS_PRINCIPAL_GRANT_CF_EVENTS" },   // do seed quando existe; null quando não há
      "requires": ["category", "cfEventType", "isSystemUser"],   // chaves do CTX após `mapping.keys` — recalculado na importação, conferido pela guarda
      "status": "adapted",                                        // ✎ equivalent | adapted | insufficient-data | out-of-scope | proposal | unreviewed (só transitório)
      "reasonClass": "data",                                      // ✎ language | metadata | policy | data | scope — obrigatório fora de equivalent
      "reason": "cfEventType por igualdade em vez da regex da base; exige isSystemUser derivado no CF (E5)",   // ✎
      "adaptation": null,                                         // ✎ ou { kind: 'split', roles: { space_manager: '<key>', … } } na entrada com byRole; ou { kind: 'diff', what: […] }
      "ctx": { "pack": "btp-auditlog-identity", "ruleKey": "access-principal-grant-space-manager" },   // ✎ só em equivalent/adapted; null nas demais
      "fixtures": [                                               // ✎ a origem é obrigatória; `raw` é o CRU que o adaptador do CTX recebe
        { "kind": "positive", "origin": "ACCESS/ACCESS_PRINCIPAL_GRANT/CF_EVENTS.md:35-48 (desachatado: chaves com ponto → objeto; time → created_at; cfEventType → type; guid sintético declarado)", "raw": { /* … */ }, "expect": true },
        { "kind": "negative", "origin": "cópia adaptada do positivo: actor.type = system (isSystemUser = true)", "raw": { /* … */ }, "expect": false }
      ]
    }
  ]
}
```

**Escopo do importador (fixado aqui):** os cinco arquivos de conector (`AUDITLOG.md`, `CF_EVENTS.md`, `IAS_CHANGELOG.md`, `CPI.md`, `S4_PRIVATE.md`) em toda pasta de regra, mais `Candidatos_Regras.md` (`family: "CANDIDATOS"`, sempre `proposal`). Um bloco ` ```json ` vira entrada quando parseia e tem `when` (ou `ruleDefinition.when`); os demais blocos do mesmo arquivo com `time`/`category` são **amostras** e alimentam as fixtures da entrada mais próxima acima. Bloco inválido é reportado, nunca engolido. A identidade é `hash` (JSON canônico do bloco); `key` é legível e única (sufixo `-2` em colisão). Na reimportação: bloco com o mesmo `hash` **preserva** todos os campos ✎; bloco novo nasce `unreviewed`; entrada cujo `hash` sumiu do documento é removida e reportada (se tinha `ctx`, a guarda passa a acusar a regra órfã — é o sinal de rever). `reference.docs` guarda o hash de cada arquivo lido; `--importar` sem mudança em nenhum documento é idempotente (byte a byte).

### 3.3 A classificação — regras mecânicas, decisão humana registrada

O importador **propõe** e a curadoria **decide**; a guarda só aceita o decidido. As regras, na ordem:

| # | Condição (sobre a definição traduzida por `mapping.keys`) | Status proposto | `reasonClass` |
|---|---|---|---|
| R-A | `connector` sem adaptador no produto (`IAS_CHANGELOG`, `CPI`, `S4_PRIVATE`) | `out-of-scope` | `scope` — "origem sem adaptador; IAS/CPI são entregas posteriores de adaptador (master §4.5); S4_PRIVATE é excluído pela ADR-0029" |
| R-B | bloco sob título com `Sugest`, `Candidat`, `Propost`, `Futur`, `on-demand`, ou em `Candidatos_Regras.md`, e sem `seedRuleId` | `proposal` | `data` — "sem sinal comprovado na referência" |
| R-C | não compila no dialeto do CTX (operador, forma, limite) | `insufficient-data` | `language` — a mensagem de `compile` |
| R-D | compila, mas alguma chave de `requires` não está em `producersOf(connector)` | `insufficient-data` | `data` — as chaves nomeadas (ex.: `data.request.type`, `isPrivilegedAction`) |
| R-E | `severity.byRole` no bloco | `adapted` com `adaptation.kind: 'split'` | `policy` — "desdobrada nas variantes por papel" |
| R-F | compila, `requires` produzidas, e a regra de pack tem a MESMA definição traduzida (`JSON` canônico igual) | `equivalent` | — |
| R-G | compila, `requires` produzidas, e a regra de pack difere (valor, operador, folha a mais/menos) | `adapted` com `adaptation.kind: 'diff'` e `what[]` | `data` ou `policy`, conforme o que mudou |
| R-H | compila, `requires` produzidas, e **nenhuma** fixture positiva de origem declarada existe | `insufficient-data` | `data` — "sem amostra que prove a variante" |

`equivalent` e `adapted` exigem `ctx`, ≥ 1 positivo e ≥ 1 negativo; os outros três exigem `ctx: null`. `unreviewed` só existe entre uma importação e a curadoria — a guarda o reprova. Pela medição da análise, o resultado esperado é da ordem de **40** `equivalent`/`adapted` no AUDITLOG (as 45 regras vivas menos gêmeas), **≤ 13** no CF (o recorte do §4.8), **39** `out-of-scope` (7 IAS + 9 CPI + 23 S4) e o restante entre `proposal` e `insufficient-data`; os números reais são medidos na importação e registrados no anexo — nunca ajustados para caber.

### 3.4 Metadados — o que o pack herda e o que registra

| Na referência | No manifesto | No pack | A guarda confere |
|---|---|---|---|
| `critLevelId` | `metadata.critLevelId` | `criticality` = `P0→CRITICAL, P1→HIGH, P2→MEDIUM, P3→LOW` | igualdade exata (medido: 37/37 hoje); desvio exige `ctx.overrides.criticality: { value, reason }` |
| `notify` | `metadata.notify` | `notify` | igualdade exata (37/37); desvio idem |
| `dedupKeyFields` | `metadata.dedupKeyFields` (vocabulário da referência) | `suppressionKeyFields` = traduzido por `mapping.keys` | igualdade exata do array traduzido; chave sem tradução ⇒ entrada `insufficient-data` (`data`) |
| `dedupCooldownSec` | `metadata.dedupCooldownSec` | `cooldownMinutes` **editorial** (`policy.cooldownMinutes`) | não confere o valor; confere que o editorial é inteiro ≥ 0. Entrada que declare `ctx.inherits: ['cooldownMinutes']` passa a exigir `dedupCooldownSec / 60` **exato** — não múltiplo de 60 é recusado nomeando a entrada, nunca arredondado (E2) |
| `appliesToCategory` | `metadata.appliesToCategory` | folha `{ "field": "category", "op": "eq", "value": <categoria> }` sob o `all` de topo | presença da folha quando o metadado existe |
| `classId` | `metadata.classId` | a **área do pack** = `areaByClass[classId]` | igualdade; gêmeas (`twinOf`) e o pack `COMPLIANCE` isentos (a gêmea é o 2º público) |
| `bucket`, `notifyChannel` | registrados | a matriz gerenciada e o canal dela (E2) | nada — não são da regra no CTX |
| `severity.byRole` | `metadata.severity` verbatim | uma variante por papel, cada uma com a criticidade do papel | cobertura: todo papel de `byRole` está em `adaptation.roles`; cada alvo tem `ctx` e `criticality` = mapa do `critLevelId` do papel; **disjunção**: toda fixture positiva de um alvo avalia `false` nos demais alvos do mesmo desdobramento |

O cooldown editorial fica **escrito** pela primeira vez: `policy.cooldownMinutes: "editorial"` mais a nota no anexo com o valor da referência ao lado do valor do produto. Nenhum metadado é descartado: os cinco que não viram coluna continuam legíveis no manifesto e na tabela.

### 3.5 Enriquecimento do CF — `isSystemUser`, e as divergências que ficam

```js
// srv/connectors/adapters/kit.js — DEPOIS (realocado de AUDITLOG/normalize.js:118-140, corpo idêntico; o comentário de origem vem junto)
const SYSTEM_USER_LITERALS = Object.freeze(['UNKNOWN_USER', 'technicalUser', 'n/a', 'CLOUD_FOUNDRY_SYNC', 'admin', 'SAP']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Conta de sistema/técnica? Ator VAZIO conta como sistema (semântica da origem, preservada). A heurística é do PRODUTO; cada adaptador acrescenta os overrides da sua origem. */
function contaTecnica(user) { /* = isSystemUser de hoje, sem mudar uma linha */ }
/** Metadado COMPARTILHADO da chave (V5): quem a declara traz só `pick` e `presence`. */
const CAMPO_IS_SYSTEM_USER = Object.freeze({
  key: 'isSystemUser',
  label: { pt: 'Conta técnica', en: 'Technical account' },
  description: { pt: 'Indica se quem executou é conta de sistema/técnica, e não uma pessoa.', en: 'Whether the actor is a system/technical account rather than a person.' },
  example: 'false', values: ['true', 'false'], type: 'boolean',
});
module.exports = { …, contaTecnica, SYSTEM_USER_LITERALS, CAMPO_IS_SYSTEM_USER };

// srv/connectors/adapters/AUDITLOG/normalize.js — DEPOIS (:375-387): o MESMO objeto, agora por espalhamento; posição na lista inalterada (ordem das chaves é contrato)
{ ...CAMPO_IS_SYSTEM_USER, presence: 'always', pick: ({ raw }) => String(contaTecnica(raw?.user)) },

// srv/connectors/adapters/CF_EVENTS/normalize.js — DEPOIS: os três passos da referência (record-preprocess.js:275-286), na ordem
function contaTecnicaCf(raw) {
  const nome = raw?.actor?.name ?? '';
  if (contaTecnica(nome)) return true;                                   // (1) heurística padrão sobre o nome
  const tipo = raw?.actor?.type ? String(raw.actor.type) : '';
  if (tipo && tipo !== 'user') return true;                              // (2) process/system/app emitem actor.type ≠ 'user'
  return /^provisioned_user_operations-.*@uaa\./i.test(nome);           // (3) conta técnica da plataforma emitida como user
}
// ÚLTIMO de CF_FIELDS (append-only: a ordem é a ordem das chaves no JSON persistido)
{ ...CAMPO_IS_SYSTEM_USER, presence: 'always', pick: ({ raw }) => String(contaTecnicaCf(raw)) },
```

`presence: 'always'` é propriedade do `pick`: `String(boolean)` nunca é `undefined`. O golden do CF é regravado **uma vez**, e o PROMPT prova que o diff é exatamente `+ "isSystemUser": "<true|false>"` como última chave em cada um dos registros — nenhum outro byte. O corpus do CF ganha registros com `actor.type: 'system'`, nome `sb-…`, `provisioned_user_operations-…@uaa.cf…`, ator vazio e nome UUID, cada um com `origem` declarada (a convenção de `auditlog-payloads-referencia.json`; `DT-CTX-FIXTURE-TIME-FABRICADO-01` é o que acontece sem ela). AUDITLOG e S4 continuam byte a byte (TC-ADP-2). `listAttributes` projetado às 6 chaves antigas mantém o sha (`isSystemUser` já estava na união); `producers` passa a 2.

**Divergências deliberadas, declaradas e não tratadas como dívida:** (a) `crudType` só explícito (§0.1); (b) `success` só quando `message.success` é booleano — a referência coage `'true'`/`'false'` textuais, e a Audit Log API emite booleano; (c) `neq` com campo ausente é `false` no CTX (ADR-0033 r.3; inventário da E1 §2); (d) S4_EVENTS não recebe `isSystemUser` — a heurística ABAP da referência é de `S4_PRIVATE`, fora da ADR-0029, e os CloudEvents de S4 não carregam ator no envelope. Entrada da referência que dependa de (a)–(d) é classificada com o motivo nomeando a divergência.

### 3.6 Validar metadados junto da condição — e fechar o modo v1

```js
// srv/lib/content-packs.js → assertValid, dentro do laço de regras (depois do `ruleKey`, antes do modo)
const CRITICIDADES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
if (rule.criticality !== undefined && !CRITICIDADES.includes(rule.criticality)) throw invalidPack(`regra '${nome}': 'criticality' inválida: ${JSON.stringify(rule.criticality)} (aceitas: ${CRITICIDADES.join(', ')})`);
if (rule.cooldownMinutes !== undefined && !(Number.isInteger(rule.cooldownMinutes) && rule.cooldownMinutes >= 0)) throw invalidPack(`regra '${nome}': 'cooldownMinutes' deve ser inteiro ≥ 0`);
if (rule.notify !== undefined && typeof rule.notify !== 'boolean') throw invalidPack(`regra '${nome}': 'notify' deve ser booleano`);
for (const campo of ['name', 'description']) {              // {pt,en} completo quando é objeto (ADR-0032); string continua aceita
  const v = translationViolations(rule[campo]); if (v.length) throw invalidPack(`regra '${nome}': '${campo}' ${v.join('; ')}`);
}
if (rule.catalog !== undefined && rule.catalog !== null) {  // proveniência estruturada: forma aqui, resolução na guarda (que tem o manifesto)
  for (const k of ['id', 'connector', 'variant']) if (typeof rule.catalog[k] !== 'string' || !rule.catalog[k]) throw invalidPack(`regra '${nome}': 'catalog.${k}' obrigatório`);
}
```

Os packs vivos já cumprem tudo isso (medido: criticidades no enum, cooldowns 0/15/30/60, `notify` booleano, textos em pt e en) — a recusa é para o próximo pack, não para os de hoje; `catalog()` no boot continua derrubando o processo em pack reprovado (TC-AREA-19), agora também por metadado.

```js
// srv/lib/rule-evaluator.js → compile, ramo v1 (:632-649) — a MESMA recusa da folha da árvore (:418-420)
const { field, operator, value } = def;
if (!field || typeof field !== 'string' || !field.trim()) throw invalidDefinition("'field' é obrigatório");
const conhecidas = vocabularioDe(opts);
if (conhecidas && !conhecidas.has(field)) throw invalidDefinition(`'${field}' não existe no vocabulário avaliável`);
```

Efeito: recusa nas portas que passam `knownKeys` (escrita de regra, install, `describe`, explicação do dry-run) e **nenhuma mudança na classificação**, que compila o snapshot sem vocabulário. Regra de cliente já publicada com campo que sumiu continua avaliando como hoje (nunca casa) até alguém a editar — aí é recusada nomeando o campo, que é o comportamento que o modo árvore já tem. Fecha `DT-CTX-REGRA-V1-CAMPO-FORA-DO-VOCABULARIO-01` nas duas frentes que a DT nomeia (pack e regra de cliente).

### 3.7 Fixtures — de onde vêm e o que provam

Ordem de preferência, registrada em `origin` de cada fixture: (1) registro **cru** real — corpus do adaptador (`test/fixtures/adapters/corpus/`) ou os 56 casos da referência já no shape cru da Audit Log API; (2) amostra do documento da referência **desachatada deterministicamente** pelo importador — chaves com ponto viram objeto, `time` → `created_at`, `cfEventType` → `type`, `guid` sintético = `sha256` do bloco (declarado na origem); nada mais é inventado; (3) **cópia adaptada nomeada** (a convenção da referência: "cópia adaptada do positivo X: actor.type = system — 1 diferença") para os negativos. O importador só produz (2); (3) é curadoria. A prova (TC-CAT-1 = TC-MRA-16) é sempre a mesma: `normalize(<adaptador da origem>, raw)` → `compile(<definição da regra do pack>, { knownKeys: vocabulário real }).test(normalized)` === `expect`; para agregação, `test` responde "material para a contagem" — o `expect` de uma fixture de agregação é sobre materialidade, e a fixture o diz (`kind: 'positive-material'`).

`test/fixtures/auditlog-payloads-referencia.json` passa a ser **gerado** do manifesto (as fixtures das entradas AUDITLOG com `ctx`, no shape `{_comentario, casos: [{ruleKey, origem, casa, raw}]}` de hoje), com `gen-rules-manifest.js --check` no lint: TC-AREA-8 e o harness do golden não mudam de leitura, e a sede passa a ser uma. O PROMPT prova que os 56 `casos` regenerados são os mesmos 56 de antes (`raw` e `casa` iguais, ordem preservada).

### 3.8 Acoplamento, extensibilidade, crescimento de estado e dívida introduzida (REVIEW_GUIDE §3.1; master §3.5)

| Aspecto | Estado atual observado | Consequência e tratamento | Evidência de aceite |
|---|---|---|---|
| Acoplamento | O motor, o install e o sync não conhecem a referência; a proveniência é texto; `medir.cjs` importa **código** da referência (`record-preprocess`, `rule-evaluator`) para as sondas | O importador lê a referência como **dado** (markdown e seed), nunca `require` de código de lá; o veredito esperado de cada fixture é DADO no manifesto, não cálculo do motor da referência em tempo de teste. O motor, o compilador e o classificador não leem o manifesto | `grep -rn "sentinel" srv/ scripts/ test/lib/` → só caminhos de dado sob `--importar` e o fixture mínimo; TC-CAT-12 |
| Extensibilidade | Cada porte reaplica a tradução à mão e escreve `source` no seu formato | Regra nova de conteúdo = entrada classificada + regra de pack com `catalog` + fixtures; a guarda acusa o que faltar. Origem nova = mais um valor em `connector` e o `producersOf` dela (E4) | TC-CAT-2/4; o caminho de uma regra nova na doc de arquitetura |
| Crescimento de estado | Nenhum estado persistido novo. O manifesto cresce com a referência (≈ 2 KB por entrada com fixtures) | Arquivo versionado; sem cache, sem tabela. Regras CF novas no tenant crescem `Rules`/`RuleVersions`/`MatrixRules` pelo mecanismo existente do sync (uma versão por regra criada, uma republicação da matriz) | no DEV, `lastSyncOutcome` nomeia N criadas; TC-AREA-17 continua verde |
| Dívida introduzida | — | Custo aceito: duas sedes de fixture AUDITLOG **com o gerado conferido** (manifesto → arquivo de referência); o manifesto exige curadoria a cada reimportação (é o preço de "declarado, nunca silencioso"). **Adiada com gatilho:** a referência derivar o seed dela do manifesto — quando o operador abrir a frente no repositório dela; o formato já é neutro (predicado verbatim, tradução como dado). Resíduo novo que a execução encontrar segue P8 do master | `gen-rules-manifest.js --check` no lint; §3.1 (gatilho registrado) |

### 3.9 Tabela de corrida

Não se aplica: nenhum caminho periódico novo. O sync continua o único escritor das regras `origin: PACK`, com a mesma periodicidade e o mesmo predicado; a guarda e o importador rodam em desenvolvimento.

### 3.10 Diagrama (ASCII)

```
../sentinel (DADO, só em `--importar`)             content/rules-manifest.v1.json (SEDE)
├─ docs/rule-classifier/rules-catalog/**.md ──┐    ├─ reference {root, revision, docs{sha}}
│   blocos json com `when` → entradas         ├──► ├─ mapping.keys (25)  · policy · areaByClass
│   blocos de amostra → fixtures (desachatadas)│    └─ entries[] {key, hash, definition VERBATIM, metadata, requires,
└─ scripts/seed/rules-baseline.jsonl ─────────┘                 status ✎, reasonClass ✎, reason ✎, adaptation ✎, ctx ✎, fixtures ✎}
        scripts/gen-rules-manifest.js --importar                        │ preserva ✎ por `hash`; novo → unreviewed
                                                                        │
      ┌─────────────────────────────────────────────────────────────────┼──────────────────────────────┐
      ▼                                                                 ▼                              ▼
scripts/check-rules-manifest.js (lint)                  scripts/gen-rules-manifest.js            --relatorio → anexo/variantes.md
  I1 vocabulário de status; unreviewed ⇒ ✗                default: test/fixtures/auditlog-payloads-referencia.json (GERADO)
  I2 ctx ⇔ equivalent|adapted; fixtures ± presentes       --check: derivado ≡ manifesto (lint)
  I3 bijeção ctx ↔ regra viva de srv/packs (+ gêmeas)
  I4 definição do pack ≡ translate(definition)  [equivalent]   ou  ≡ adaptation.what aplicado  [adapted/diff]
  I5 requires ⊆ producersOf(connector)  ← srv/connectors/normalize.js (E4b)
  I6 metadados: criticality/notify/suppressionKeyFields exatos; appliesToCategory como folha; áreaByClass
  I7 split: cobertura dos papéis + criticidade por papel; disjunção provada pelas fixtures
  I8 toda regra viva de pack tem catalog (objeto resolvível ou null com source)

srv/packs/*.json (vivos)  ──catalog {id, connector, variant}──►  entries[].ctx        test/lib/test-rules-manifest.js
   regra: definition, criticality, notify, suppressionKeyFields, cooldownMinutes (editorial)   TC-CAT-1: normalize(connector, raw) → compile(pack).test === expect
                                                                                                (TC-MRA-16)
srv/connectors/adapters/kit.js  contaTecnica · CAMPO_IS_SYSTEM_USER ──► AUDITLOG (igual) · CF_EVENTS (novo, último campo)
```

---

## 4. Implementação

Um PROMPT só, em etapas que separam duas naturezas de mudança nos packs: a proveniência entra **sem** mudança de conteúdo (sem bump, §4.5), e o recorte do CF é a primeira mudança de conteúdo derivada do manifesto, com bump (§4.8). A curadoria (§3.3) e o recorte acontecem antes de a guarda (§4.2) rodar sobre a árvore: entrada `adapted` sem regra de pack é um estado que a guarda recusa, e ele não existe fora de uma etapa em curso.

### 4.1 `scripts/gen-rules-manifest.js` — importador, derivados, relatório

- `--importar <raiz>`: exige que `<raiz>/docs/rule-classifier/rules-catalog` e `<raiz>/scripts/seed/rules-baseline.jsonl` existam (senão exit 1 nomeando o que falta — nunca varre um caminho suposto); varre o escopo do §3.2 (a `walk` de `medir.cjs`), extrai blocos (o `matchAll` de ` ```json ` de lá; bloco inválido → linha no relatório), calcula `hash`, monta `definition` verbatim, casa o seed por `seedRuleId` = `<id>_<sufixo do conector>` (`_AUDITLOG`, `_CF_EVENTS`, `_IAS_CHANGELOG`, `_CPI`), calcula `requires` via `mapping.keys` (`translate()` de lá, sobre `when`, `aggregate.groupBy`, `distinctField`, `valueField`), desachata as amostras (§3.7), aplica R-A..R-E do §3.3 como **proposta** para entradas novas, preserva ✎ por `hash`, regrava `reference.docs`/`revision` e o manifesto com chaves ordenadas. Imprime `novas N · preservadas N · removidas N · unreviewed N` e grava `importacao.txt` no anexo quando `--anexo <dir>` é passado.
- default (sem opção): regrava `test/fixtures/auditlog-payloads-referencia.json` das fixtures das entradas AUDITLOG com `ctx` (shape de hoje; `_comentario` diz que é gerado e como regerar).
- `--check`: o mesmo, em memória, comparado ao arquivo → exit 1 com `gen:manifest` como remediação.
- `--relatorio <arquivo.md>`: a tabela do §1.3 (uma linha por entrada, ordenada por `family, id, connector, variant`) mais o cabeçalho com as contagens por status e a nota do cooldown editorial.
- `selfTest()` sobre `test/fixtures/rules-manifest/referencia-minima/` (2 documentos com 3 blocos de regra e 2 amostras; seed com 3 registros; um bloco sob `## Sugestao`): (a) duas importações seguidas são byte a byte iguais; (b) `status: 'adapted'` gravado à mão sobrevive à reimportação; (c) bloco alterado no documento → `unreviewed` e o antigo removido; (d) o seed casa por `seedRuleId` e `metadata.critLevelId` chega; (e) a amostra desachatada tem `actor.type` como objeto. Piso: ≥ 3 entradas lidas. Exporta `{ importar, gerarReferencia, relatorio }` — consumidores: `test/lib/test-rules-manifest.js`.

### 4.2 `scripts/check-rules-manifest.js` — a guarda

Construída com `criarGuarda` (`scripts/lib/guarda.js`): `coletar` lê o manifesto, os packs vivos (`srv/packs/*.json` sem `deprecated`), `producersOf` e `catalogFields()` (`srv/lib/rule-attributes.js`) e a tabela de equivalência de criticidade (literal `P0..P3`, a mesma da doc de API); `verificar` é pura e devolve as invariantes I1..I8 do §3.10 como `arquivo:linha: o quê — o que fazer` (linha do pack ou índice da entrada). `piso`: ≥ 100 entradas e ≥ 40 regras vivas com `catalog` (zero de qualquer um = medir o vácuo). `casos` (uma mutação por invariante, e os controles): entrada `unreviewed` → acusa; `ctx` em `proposal` → acusa; regra viva sem `catalog` → acusa; `catalog` apontando entrada inexistente → acusa; `equivalent` com definição do pack diferente da traduzida → acusa; `requires` com chave que a origem não produz → acusa (o caso da DT: `isSystemUser` numa entrada CF sem o adaptador produzi-la); `criticality` do pack ≠ mapa do `critLevelId` sem `overrides` → acusa; `split` com papel sem alvo → acusa; fixture positiva de um alvo do `split` que casa outro alvo → acusa; manifesto e packs íntegros → limpo; `overrides.criticality` com `reason` → limpo; `cooldownMinutes` diferente do da referência sem `inherits` → limpo (editorial). Saída no estado esperado: `N entradas · … · 0 unreviewed`, exit 0.

### 4.3 `kit.js`, `AUDITLOG/normalize.js`, `CF_EVENTS/normalize.js` — §3.5

Realocação sem mudar corpo (`contaTecnica`, `SYSTEM_USER_LITERALS`, `UUID_RE`, o comentário de origem) + `CAMPO_IS_SYSTEM_USER` + `contaTecnicaCf` + o campo no fim de `CF_FIELDS`. O AUDITLOG importa do kit; `srv/connectors/adapters/index.json` é regravado por `npm run gen:adapters` (os hashes de `kit.js`, `AUDITLOG/normalize.js` e `CF_EVENTS/normalize.js` mudam — o `--check` do build acusaria). `docs/api/02_Ingestao_e_Fontes.md` §5: a linha de `isSystemUser` no bloco do CF (`boolean`, sempre), com a derivação em três passos descrita.

### 4.4 `content-packs.js` e `rule-evaluator.js` — §3.6

Os dois trechos do §3.6, com os comentários de bloco propostos. `translationViolations` já é importado por `compose.js` de `srv/lib/i18n-content.js`; `content-packs.js` passa a importá-lo também.

### 4.5 Proveniência nos packs vivos (sem bump)

Em cada regra das 4 áreas e do `connectivity-baseline`: `"catalog": { "id": …, "connector": …, "variant": … }` resolvido para a entrada (as 37 do seed pela `seedRuleId`; as 8 dos documentos pela linha citada em `source`; as 5 gêmeas com o `catalog` da casa), ou `"catalog": null` na regra que é produção do produto (`source-silent` e a gêmea dela em COMPLIANCE) — nessa, `source` continua e diz de onde vem. O campo `source` **sai** das regras com `catalog` resolvido (proveniência em duas sedes seria o problema de novo); TC-AREA-10 passa a exigir `catalog` presente (objeto ou `null`) e `source` só quando `catalog` é `null`. `contentOf` ignora `catalog` por construção (`CONTENT_FIELDS` fixa o que é conteúdo) — TC-AREA-1 (hashes por versão) continua verde sem bump, e o PROMPT prova: `syncPlan(pack, instaladas)` sobre um tenant com o pack de hoje devolve `toUpdate: []`.

### 4.6 Testes e fixtures — §5

### 4.7 `package.json`, docs, dívida

```json
"gen:manifest": "node scripts/gen-rules-manifest.js",
"lint:guardas": "<os 13 de hoje> && node scripts/gen-rules-manifest.js --check && node scripts/check-rules-manifest.js"
```

`docs/architecture/catalogo-de-regras-compartilhado.md` (novo, estado e contrato, sem repetir regra normativa — `lint-regra-uma-sede`): o que é o manifesto, o formato do §3.2, os cinco status e as classes de motivo, o que herda e o que é editorial, as duas guardas, o caminho de uma regra nova (entrada → curadoria → regra de pack com `catalog` → fixtures → `npm run gen:manifest` → bump) e o de uma reimportação. `docs/api/03_Classificacao_e_Notificacao.md` §6: um parágrafo "de onde vem o conteúdo gerenciado" apontando para a doc de arquitetura. `docs/api/01_Motor_de_Regras.md:465`: a linha de `classId` reescrita (§0.1). Anexo: `README.txt` (objetivo primeiro), `variantes.md` (gerado), `importacao.txt`. Registries: `DT-CTX-VOCABULARIO-POR-CONECTOR-01` (resíduo: enriquecimento e fixtures) e `DT-CTX-REGRA-V1-CAMPO-FORA-DO-VOCABULARIO-01` fecham pelo `/close-dt`; a `DT-CTX-FIXTURE-TIME-FABRICADO-01` é citada como precedente, não fechada.

### 4.8 O recorte do CF (com bump)

Entram as entradas `CF_EVENTS` que a curadoria (§3.3) classificou `equivalent`/`adapted` **com positivo de origem declarada** — candidatas: as 13 do seed (§1.1), todas no vocabulário do CF depois do §3.5 (medido: 11 das 13 têm bloco de amostra no próprio documento da referência; as outras duas, `ACCESS_PRINCIPAL_REVOKE_SELF` e `AUDIT_SVC_DEACTIVATED`, dependem de cópia adaptada nomeada de um positivo vizinho, a convenção que a referência de fixtures já usa para `access-principal-grant-self`). Cada uma vira regra do pack da sua área (`areaByClass[classId]`: `ACCESS_PRINCIPAL_*`/`MASS_ROLE_REVOKE` → identity, `CRED_SVCKEY_*`/`CONN_PROXY_ROUTE_CHANGE`/`DEV_DEPLOY_SENSITIVE` → security, `PLAT_ENV_*`/`AUDIT_SVC_DEACTIVATED`/`MASS_CF_CLEANUP` → platform), com `connectorType: 'CF_EVENTS'` na regra (o cabeçalho continua sem tipo — a matriz da área é multi-origem, TC-AREA-15), `ruleKey` = `<chave da casa AUDITLOG>-cf` quando a casa existe (`access-principal-grant-cf`), senão a chave da entrada; criticidade e aviso herdados; cooldown editorial pelo mesmo critério da área; `suppressionKeyFields: ["actorGuid", "targetGuid"]` em `dev-deploy-sensitive-cf` (a primeira regra de pack a usar a chave de supressão da E2; `assertKeyFields` já a valida); `name`/`description` em pt e en; a variante `space-manager` (P1) e a `developer-supporter` (P2) do `ACCESS_PRINCIPAL_GRANT` são as duas regras do desdobramento do `byRole`. Bump `1.0.0 → 1.1.0` nos packs tocados; TC-AREA-1 recebe os conjuntos e hashes novos (o caso diz o quê registrar). A entrada CF sem positivo fica `insufficient-data` e é listada no anexo — o PROMPT registra quantas entraram e quantas ficaram, sem piso inventado.

---

## 5. Testes

### 5.1 Cenários

Suíte nova em Node puro (`test/lib/test-rules-manifest.js`), contrato 0/N/FAIL com linha de fecho. Os IDs do master aparecem no nome do caso que os expande.

| # | Cenário | Setup | Request | Esperado |
|---|---|---|---|---|
| TC-CAT-1 (TC-MRA-16) | happy — toda fixture prova a variante contra o motor real | manifesto real; `normalize` e `compile` do produto; `knownKeys = catalogFields()` | para cada entrada com `ctx`: cada fixture → `normalize(connector, raw)` → `compile(definição da regra do pack).test(normalized)` | `=== expect` em 100% das fixtures; ≥ 1 positiva e ≥ 1 negativa por entrada; contagem total ≥ 56 (as da referência) |
| TC-CAT-2 | a guarda aprova o estado real e discrimina | manifesto e packs reais + `selfTest` | `node scripts/check-rules-manifest.js` | exit 0 com `0 unreviewed`; os 12 `casos` do §4.2 acusam/limpam como declarado |
| TC-CAT-3 (guard) | curadoria obrigatória | cópia do manifesto com uma entrada `unreviewed` | `verificar()` | acusa nomeando a `key` e "classifique a entrada" |
| TC-CAT-4 (guard, a DT) | chave endereçada que a origem não produz | entrada CF com `requires: ['isSystemUser']` sob um `producersOf` dublado que devolve só AUDITLOG | `verificar()` | acusa: "`isSystemUser` não é produzida por `CF_EVENTS`"; com o `producersOf` real (2 produtores) → limpo |
| TC-CAT-5 | enriquecimento do CF | corpus do CF com os 5 atores técnicos e os 8 humanos | `normalize('CF_EVENTS', raw).normalized` | `isSystemUser` presente em 100% dos registros; `'true'` nos técnicos (`sb-`, `actor.type: 'system'`, `provisioned_user_operations-…@uaa.`, vazio, UUID), `'false'` nos humanos; última chave do JSON |
| TC-CAT-6 | desdobramento de `byRole` | a entrada base de `ACCESS_PRINCIPAL_GRANT/CF_EVENTS` e as duas variantes | invariante I7 | cobertura dos 3 papéis; criticidade `HIGH` na space-manager e `MEDIUM` na developer-supporter; positiva de uma avalia `false` na outra |
| TC-CAT-7 (guard) | metadado inválido é recusado pelo catálogo | 5 packs sintéticos: `criticality: 'URGENT'`; `cooldownMinutes: '60'`; `notify: 'yes'`; `name` só em pt; `catalog: { id: 'X' }` | `assertValid(pack)` | 5 recusas `content_pack_invalid`, cada uma nomeando regra e campo; o pack de hoje continua aceito |
| TC-CAT-8 (guard, a DT v1) | campo fora do vocabulário nos dois modos | `{field:'inexistente',operator:'EQ',value:'x'}` e `{when:{field:'inexistente',op:'eq',value:'x'}}` | `compile(def, { knownKeys })` e `assertValid` de um pack com a v1 | as duas compilações recusam `rule_definition_invalid` nomeando `inexistente`; sem `knownKeys` a v1 continua compilando (a classificação não muda) |
| TC-CAT-9 (retrocompat) | o arquivo de referência gerado é o de antes | manifesto real | `gerarReferencia()` × o arquivo em disco; `casos` × os 56 gravados antes desta entrega (literal sha no PROMPT) | byte a byte igual ao arquivo; os 56 `raw`/`casa` iguais e na mesma ordem; TC-AREA-8 continua verde e não vazio |
| TC-CAT-10 | reimportação preserva a curadoria e acusa a deriva | referência mínima em cópia temporária | `importar()` duas vezes; editar um bloco; `importar()` | idempotente; `status` gravado sobrevive; bloco alterado → `unreviewed` + antigo removido + relatório nomeando os dois |
| TC-CAT-11 | herança exata e conversão de cooldown | entrada sintética com `dedupCooldownSec: 90` e `ctx.inherits: ['cooldownMinutes']`; outra com `dedupKeyFields: ['actor.guid']` | `verificar()` | 90 s → acusa "não múltiplo de 60, nunca arredondado"; `['actor.guid']` → exige `suppressionKeyFields: ['actorGuid']` no pack |
| TC-CAT-12 | sem código da referência | árvore real | `grep -rn "require(.*sentinel" srv/ scripts/ test/` e `require.cache` após carregar a suíte | 0 hits; nenhum módulo carregado de fora do repositório |
| TC-CAT-13 (retrocompat) | as regras CF instalam e sincronizam como as AUDITLOG | cds.test em memória; instalar `btp-auditlog-identity` v1.0.0, bumpar para v1.1.0, rodar `syncInstalledPacks` | `Rules` do pack; `MatrixRules`; `lastSyncOutcome` | N regras `connectorType: 'CF_EVENTS'` criadas com `suppressionKeyFields` gravada como string JSON; matriz republicada; `active` intocado; regra AUDITLOG existente sem versão nova |

Mutações que a bateria discrimina (reverter após cada; cada uma nomeia o caso):

| Mutação | Caso |
|---|---|
| M-CAT-1 guarda: I5 (`requires` ⊆ produtores) removida | TC-CAT-4 |
| M-CAT-2 `contaTecnicaCf` sem o passo (2) `actor.type` | TC-CAT-5 e TC-CAT-1 (a negativa `actor.type: system` casa) |
| M-CAT-3 `assertValid` sem a recusa de `criticality` | TC-CAT-7 |
| M-CAT-4 `compile` v1 sem `vocabularioDe` | TC-CAT-8 |
| M-CAT-5 manifesto: um papel do `split` sem alvo | TC-CAT-6 e TC-CAT-2 |
| M-CAT-6 pack: uma folha da `access-group-create` trocada sem tocar o manifesto | TC-CAT-2 (I4) e TC-AREA-2 |
| M-CAT-7 `gen --check` compara só `ruleKey`, ignora `raw` | TC-CAT-9 |
| M-CAT-8 importador regrava `status` a partir da proposta | TC-CAT-10 |
| M-CAT-9 guarda aceita `unreviewed` | TC-CAT-3 |
| M-CAT-10 guarda: cooldown herdado por `Math.round(sec/60)` | TC-CAT-11 |
| M-CAT-11 CF: `isSystemUser` inserido no MEIO de `CF_FIELDS` | TC-ADP-2 (golden do CF) e TC-CAT-5 |
| M-CAT-12 pack: `suppressionKeyFields: ["actor.guid","target.guid"]` sem traduzir | TC-CAT-2 (I6) e `assertValid` (TC-PORT-3) |

### 5.2 Cadeia de observação — o conteúdo derivado do manifesto chega ao tenant e o CF distingue humano de técnica

Observada no DEV após o deploy. Antes dele, a ETAPA 0 do PROMPT grava a régua: `listRuleAttributes`, `listContentPacks` e o estado das regras CF no tenant.

| # | Elo | Fonte de verdade (SQL, OData, log, UI) | Ação se quebrar |
|---|---|---|---|
| 1 | Lint e build locais | `npm run lint` → 15 guardas, `[rules-manifest] N entradas · … · 0 unreviewed`; `npm run build` → `[adapters] índice OK` | guarda acusa → a entrada ou o pack que ela nomeia; índice → `npm run gen:adapters` |
| 2 | Boot do srv e do worker | `cf logs mav-ctx-srv --recent` → `[adapters] composição: AUDITLOG, S4_EVENTS, CF_EVENTS (contrato 1)` e nenhum `content_pack_invalid` | `content_pack_invalid` no boot → pack reprovado pelo `assertValid` novo; a mensagem nomeia regra e campo |
| 3 | O sync cria as regras CF | `cf logs mav-ctx-worker --recent` → `[pack-sync] regra '…' criada (pack btp-auditlog-identity v1.0.0 → v1.1.0 (regra nova))` e `matriz do pack … republicada` | sem linha → pack não instalado no tenant do DEV (instalar pelo wizard) ou versão não bumpada |
| 4 | **SQL bruto** — as regras persistidas | `SELECT ruleKey, connectorType, criticality, suppressionKeyFields FROM mav_context_Rules WHERE pack_packId='btp-auditlog-identity' AND connectorType='CF_EVENTS'` → N linhas; `dev-deploy-sensitive-cf` com `["actorGuid","targetGuid"]` | 0 linhas → `toCreate` vazio: `ruleKey` colidiu com instalada; `suppressionKeyFields` nula → `normalizeValue` não recebeu o array |
| 5 | **SQL bruto** — o evento CF enriquecido | `SELECT normalized FROM mav_context_Events WHERE source_ID='<fonte CF do DEV>' ORDER BY occurredAt DESC LIMIT 1` → `normalized` termina em `"isSystemUser":"true|false"` | chave ausente → pacote sem o `CF_EVENTS/normalize.js` novo; no meio → ordem de `CF_FIELDS` |
| 6 | Catálogo servido | `GET /main/listRuleAttributes()` → `isSystemUser.producers = [{AUDITLOG, always}, {CF_EVENTS, always}]`; sha do JSON projetado às 6 chaves antigas = o de antes | 1 produtor → `producersOf` não viu o campo; sha diferente → o campo entrou fora do fim |
| 7 | Simulação | `POST /main/dryRunRule` com a regra `access-principal-grant-cf` e a amostra colada do manifesto (positiva e negativa) | `matched: 1` / `0`; `explanations` nomeia `isSystemUser` | — |
| 8 | UI | `ctx-rules`: a lista filtrada por tipo de conector `CF_EVENTS` mostra as N regras `origin: PACK` com condição legível (sessão autenticada) | lista vazia → filtro ou regras não criadas (elo 4) |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 (master R4) | Regravar o golden do CF esconde outra mudança de saída | Regras CF divergem sem ninguém ver | O PROMPT projeta o golden novo às 13 chaves antigas e exige igualdade byte a byte com o golden gravado; a única diferença admitida é a última chave |
| R2 (master R9) | Catálogo funcional confundido com regra validada | Regra inerte no pack | `ctx` só com fixtures ± e origem declarada (P7); I2 e TC-CAT-1 |
| R3 | Fixture desachatada inventa dado | `DT-CTX-FIXTURE-TIME-FABRICADO-01` de novo | O importador só transforma o que existe e declara a transformação em `origin`; `guid` sintético é declarado; sem `time` no bloco não há fixture |
| R4 | A curadoria vira gargalo a cada reimportação | Manifesto desatualizado | Preservação por `hash` (só o que mudou volta a `unreviewed`); relatório nomeia o que rever; o lint impede esquecer |
| R5 | `assertValid` mais estrito derruba o boot de um tenant com pack antigo | Indisponibilidade | O boot lê os arquivos do droplet, não o tenant; os 7 packs de hoje passam (medido); TC-CAT-7 prova o pack de hoje aceito |
| R6 | Fechar o ramo v1 recusa regra legítima de cliente | Escrita bloqueada | Só com `knownKeys` (portas de escrita e install); a mensagem nomeia o campo; a classificação não passa `knownKeys` (medido: `grep knownKeys srv/`) |
| R7 | Duas sedes de fixture AUDITLOG (manifesto e arquivo gerado) derivam | TC-AREA-8 prova contra dado velho | `gen --check` no lint; TC-CAT-9 |
| R8 | Regras CF novas na matriz de área alarmam ao instalar | Ruído no cliente | Matriz gerenciada nasce inativa e o sync não toca `active` (ADR-0024); tenant que já ativou a matriz recebe as regras CF ativas — é o contrato do sync (ADR-0022) e está na doc de API; o anexo lista as regras que entram |
| R9 | O manifesto (≈ 250 KB) inflaciona o repositório e o diff | Revisão difícil | Chaves ordenadas e uma entrada por bloco: o diff de uma reimportação é local à entrada; nunca vai ao droplet |
| R10 | `cooldownMinutes` editorial sem critério escrito | Próximo porte escolhe outro | `policy.cooldownMinutes: "editorial"` + o critério da área no §4.8; o anexo mostra referência × produto |
| R11 | A tabela `areaByClass` congela uma decisão editorial como regra | Pack futuro de outra área acusado | `ctx.overrides.area` com `reason` é aceito pela guarda; gêmeas isentas |
| R12 | Doc nova duplica regra normativa | `lint-regra-uma-sede` reprova | A doc descreve estado e formato; regra por link ao master, às ADRs e à doc de API |

---

## 7. Checklist

- [ ] `ls content/rules-manifest.v1.json scripts/gen-rules-manifest.js scripts/check-rules-manifest.js test/lib/test-rules-manifest.js docs/architecture/catalogo-de-regras-compartilhado.md` → 5 existem
- [ ] `node scripts/check-rules-manifest.js` → exit 0; a linha final tem `0 unreviewed` e N ≥ 130; `node scripts/gen-rules-manifest.js --check` → exit 0
- [ ] `node -e "const m=require('./content/rules-manifest.v1.json');console.log(Object.keys(m.mapping.keys).length, m.policy.cooldownMinutes, m.entries.filter(e=>e.ctx).length)"` → `25 editorial <n≥40>`
- [ ] `grep -c '"catalog"' srv/packs/btp-auditlog-identity.v1.json srv/packs/btp-auditlog-security.v1.json srv/packs/btp-auditlog-compliance.v1.json srv/packs/btp-auditlog-platform.v1.json srv/packs/connectivity-baseline.v1.json` → 13, 17, 7, 8, 1; `grep -c '"source"' srv/packs/btp-auditlog-identity.v1.json` → 0
- [ ] `grep -n "deprecated" srv/packs/btp-audit-baseline.v1.json srv/packs/btp-auditlog-corpus.v1.json` → intactos (hash igual ao de antes, gravado no PROMPT)
- [ ] `grep -n "function contaTecnica\|CAMPO_IS_SYSTEM_USER" srv/connectors/adapters/kit.js` → 2 hits; `grep -n "function isSystemUser" srv/connectors/adapters/AUDITLOG/normalize.js` → 0; `grep -n "function contaTecnicaCf" srv/connectors/adapters/CF_EVENTS/normalize.js` → 1
- [ ] `node -e "const f=require('./srv/connectors/adapters/CF_EVENTS/normalize').fields;console.log(f[f.length-1].key, f[f.length-1].presence)"` → `isSystemUser always`
- [ ] `node -e "console.log(require('./srv/connectors/normalize').producersOf('isSystemUser').length)"` → `2`
- [ ] `node scripts/gen-adapters-index.js --check` → exit 0 (índice regravado após o kit e os dois mappers)
- [ ] `grep -n "CRITICIDADES\|'cooldownMinutes' deve ser inteiro\|'notify' deve ser booleano\|translationViolations" srv/lib/content-packs.js` → ≥ 4 hits; `grep -n "vocabularioDe(opts)" srv/lib/rule-evaluator.js` → 3 hits (agregação, árvore, v1)
- [ ] `grep -c "TC-CAT-" test/lib/test-rules-manifest.js` → ≥ 12 IDs distintos; `rg -n 'TC-MRA-16' test/` → ≥ 1 (master §7)
- [ ] `grep -n "GERADO" test/fixtures/auditlog-payloads-referencia.json` → 1 (o `_comentario`); os 56 `casos` iguais aos de antes (sha gravado no PROMPT)
- [ ] `grep -rn "require(.*sentinel" srv/ scripts/ test/` → 0 hits
- [ ] `ls docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/README.txt docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/variantes.md` → existem; `grep -c "^| " docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/variantes.md` → N + 2 (cabeçalho e separador); a coluna `motivo` preenchida em toda linha fora de `equivalent`
- [ ] `grep -n "isSystemUser" docs/api/02_Ingestao_e_Fontes.md` → 2 hits (AUDITLOG e CF); `grep -n "prefixo da chave" docs/api/01_Motor_de_Regras.md` → 0; `grep -n "catalogo-de-regras-compartilhado" docs/api/03_Classificacao_e_Notificacao.md` → ≥ 1
- [ ] `npm run gen:index` e `npm run lint:docs` → exit 0; `npm run lint` → exit 0 com 15 guardas
- [ ] `npm test` → 79 suítes (78 hoje + 1), 0 fail; TC-ADP-2/3/11, TC-AREA-1/8/10, TC-PORT-3/7 verdes e não vazios
- [ ] DEV: os oito elos da cadeia §5.2 com o output colado no PROMPT
- [ ] `grep -c '"connectorType": "CF_EVENTS"' srv/packs/btp-auditlog-*.v1.json` → soma = N regras CF do anexo; `grep -n '"version": "1.1.0"'` nos packs tocados; `grep -n "suppressionKeyFields" srv/packs/btp-auditlog-security.v1.json` → 1
- [ ] `grep -n "DT-CTX-VOCABULARIO-POR-CONECTOR-01\|DT-CTX-REGRA-V1-CAMPO-FORA-DO-VOCABULARIO-01" docs/debt/DIVIDAS_PENDENTES.md docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 0; `grep -c "DT-CTX-VOCABULARIO-POR-CONECTOR-01" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → ≥ 4 (a linha nova somada às três de hoje)

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 1 | **ETAPA 0:** gravar sha dos 7 packs, do arquivo de referência e do golden do CF; medir `producersOf('isSystemUser')` = 1; confirmar o checkout irmão e as âncoras do §1.1; gravar o sha de `listAttributes('en')` projetado; régua no DEV | — |
| 2 | Referência mínima e o importador (§4.1); primeira importação real (`--importar ../sentinel`), com o relatório de importação no anexo | `scripts/gen-rules-manifest.js`, `test/fixtures/rules-manifest/referencia-minima/**`, `content/rules-manifest.v1.json`, anexo |
| 3 | Kit, AUDITLOG e CF (§3.5, §4.3); corpus e golden do CF; `gen:adapters`; TC-ADP-11 | `srv/connectors/adapters/{kit,AUDITLOG/normalize,CF_EVENTS/normalize}.js`, `srv/connectors/adapters/index.json`, `test/fixtures/adapters/{corpus,golden}/CF_EVENTS.json`, `test/lib/test-adapters.js` |
| 4 | `catalog` nas 46 regras vivas; `source` removido onde resolvido; TC-AREA-10 (§4.5) | `srv/packs/*.json` vivos, `test/lib/test-pack-areas.js` |
| 5 | Curadoria (§3.3): AUDITLOG contra as 45 regras vivas (R-F/R-G), IAS/CPI/S4 (R-A), candidatos (R-B), CF (R-C..R-H, com `isSystemUser` já produzido), o desdobramento do `byRole`; fixtures (§3.7) | `content/rules-manifest.v1.json` |
| 6 | Recorte do CF nos packs de área com bump e fixtures (§4.8); TC-AREA-1 atualizada | `srv/packs/btp-auditlog-{identity,security,platform}.v1.json`, `content/rules-manifest.v1.json`, `test/lib/test-pack-areas.js` |
| 7 | A guarda (§4.2), o arquivo de referência gerado + `--check`, `package.json` | `scripts/check-rules-manifest.js`, `test/fixtures/auditlog-payloads-referencia.json`, `package.json` |
| 8 | Validador de metadados e ramo v1 (§3.6) | `srv/lib/content-packs.js`, `srv/lib/rule-evaluator.js` |
| 9 | `test-rules-manifest.js` (TC-CAT-1..13); mutações M-CAT-1..12; suítes, lints, build; comparar com a linha de base (78 suítes: 77 pass / 1 skip; lint 0 com 13 guardas) | `test/lib/test-rules-manifest.js` |
| 10 | Doc de arquitetura, API 01/02/03, anexo (`--relatorio`), `gen:index`, `lint:docs` | `docs/architecture/catalogo-de-regras-compartilhado.md`, `docs/api/**`, anexo |
| 11 | Deploy no DEV e os oito elos da cadeia §5.2; revisão adversarial da entrega; validação consolidada | — |
| 12 | Registries pelo `/close-dt` (2 DTs fechadas) e arquivamento do par pela última ETAPA do PROMPT | `docs/debt/**`, `docs/work/done/**` |

---

## 9. Frontend — app UI5

Não se aplica: nenhuma tela muda. `listRuleAttributes` é o mesmo contrato (o 2º produtor de `isSystemUser` é dado); `listContentPacks` e `installContentPack` são idênticos; o `ctx-rules` lê as regras CF novas como lê as AUDITLOG. O elo 8 da cadeia é observação, não mudança.
