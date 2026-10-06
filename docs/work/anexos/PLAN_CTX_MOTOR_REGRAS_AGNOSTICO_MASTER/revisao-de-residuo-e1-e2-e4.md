# Revisão de resíduo — E1, E2 e E4 (master §3.5.2)

**Por que este anexo existe.** O [master](../../done/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md) §3.5.2 exige que cada entrega feche confrontando código e testes com os aceites, em quatro rótulos — **Acoplamento**, **Extensibilidade**, **Crescimento de estado**, **Dívida introduzida** — e classificando cada item como *custo aceito*, *resíduo preexistente* ou *dívida introduzida*. E3 e E5 escreveram a sua no próprio PLAN. E1, E2 e E4 não escreveram, e os três PLANs já estavam em `done/`, imutáveis, quando o fecho do master cobrou. Esta é a revisão das três, escrita em **2026-09-25** por leitura do código **final** — o de hoje, não o do dia da entrega —, com toda evidência em `arquivo:linha`.

**Método.** Três leitores de leitura pura, um por entrega, com o PLAN, o PROMPT, o marco na RESOLVIDA e o código como entrada; as linhas que sustentam dívida nova foram reconferidas à mão antes de virar registro. O que a revisão achou de resíduo **não registrado** entrou nos dois registries de dívida no mesmo ato, na [CONSOLIDADA §37](../../../debt/DIVIDA_TECNICA_CONSOLIDADA.md), como o master manda (P8, P9): esta página nomeia; o registry cobra.

---

## E1 — Contrato servido e diagnóstico (2026-09-16)

### Acoplamento

- O núcleo continua independente de origem e tem **um** `require`: `srv/lib/rule-evaluator.js:481` carrega `aggregate-matcher`, que por sua vez carrega só `node:crypto` (`srv/lib/aggregate-matcher.js:33`). O cabeçalho do avaliador (`:32-38`) declara isso e nomeia `TC-CTD-2` como sede da afirmação.
- A afirmação é executável e mais forte que "zero módulos fora de `srv/lib/`": `test/lib/test-rule-contrato.js:85-106` limpa o `require.cache` e exige o conjunto **exato** de duas chaves (`:98`), mais uma lista nominal de proibidos (`@sap/cds`, `connectors`, `node_modules`, `service.js`, `rule-attributes`; `:102-105`). É o TC-MRA-02.
- O contrato servido não depende de conector nem de CAP dentro do núcleo: os handlers são finos (`srv/service.js:3279`, `:3289-3294`) e injetam `locale` e `knownKeys` de fora. O vocabulário nasce na borda — `srv/service.js:59` → `srv/lib/rule-attributes.js:33` —, como a §3.5 do master manda.
- A sede única de validação fechou a sétima porta: `validarDefinicao` em `srv/service.js:91-95`, com seis call sites (`:1063`, `:1224`, `:1237`, `:1278`, `:1460`, `:2120`).
- **Resíduo, dívida introduzida:** a guarda de imports transitivos cobre só o avaliador. `srv/lib/rule-describe.js`, o outro módulo do contrato servido criado pela E1, carrega **sete** módulos num processo limpo (`rule-describe`, `rule-evaluator`, `aggregate-matcher`, `i18n-content`, `rule-definition-detail`, `errors`, `messages`) — todos em `srv/lib/`, mas nada trava isso, e nessa cadeia há dois `require('@sap/cds')` tardios alcançáveis (`srv/lib/errors.js:336`, `srv/lib/messages.js:64`). → `DT-CTX-CONTRATO-SERVIDO-GUARDAS-01`.

### Extensibilidade

- Um operador de árvore novo exige **cinco** lugares no backend: `WHEN_OPS` (`srv/lib/rule-evaluator.js:113-119`), o `switch` de `evaluateLeaf` (`:211`), `VALUE_FIELD_SUPPORTED_OPS` (`:120`), as três listas de forma do valor (`:141-143`) e `OP_TEXT` pt/en em `srv/lib/rule-describe.js:46-70`. `srv/service.cds` e `srv/service.js` ficam em **zero** mudanças — o tipo é plano (`srv/service.cds:648-663`) e o handler não lista nada. Esse é o ganho estrutural da E1, e é real.
- O catálogo de capacidades é **derivado**, não mantido à mão: `srv/lib/rule-evaluator.js:817-828` espalha as próprias constantes, e `test/lib/test-rule-contrato.js:222-248` pergunta ao compilador, operador a operador, se a declaração é verdadeira.
- Um consumidor novo do diagnóstico não exige mudar o núcleo: a E2 reusou `explain` em `dryRunMatrix` sem tocar no avaliador (`srv/service.js:1688-1689`). Mas o objeto `{event, sampleIndex, result, nodes}` é montado em **dois** lugares (`srv/service.js:1541` e `:1689`).
- **Resíduo, dívida introduzida:** duas das quinze chaves servidas são literais sem sede — `regexIgnoreCasePrefix: '(?i)'` (`srv/lib/rule-evaluator.js:833`) duplica o prefixo que o código testa em `:288`, `:307` e `:469`; `windowUnits: ['m','h']` (`:836`) duplica o que só `WINDOW_RE` sabe (`srv/lib/aggregate-matcher.js:61`, `:65`). As asserções que as cobrem são literal contra literal (`test/lib/test-rule-contrato.js:210-211`). Uma unidade de janela nova desgarraria em silêncio. → `DT-CTX-CONTRATO-SERVIDO-GUARDAS-01`.
- **Resíduo, dívida introduzida:** a doc de API traz a lista dos 15 operadores **copiada à mão** (`docs/api/01_Motor_de_Regras.md:341-342`, semântica em `:289-291`), e nenhuma guarda a confronta com `WHEN_OPS`. → `DT-CTX-CONTRATO-SERVIDO-GUARDAS-01`.
- **Resíduo preexistente, reduzido:** o bundle do shell mantém 21 chaves `operator_*` lidas por `apps/ctx-rules/webapp/model/formatter.js:69`; o mecanismo é anterior e a E3a o reduziu a tradução-por-chave. Não é dívida.

### Crescimento de estado

- **Nenhum.** "Sem schema change" ([PLAN da E1](../../done/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md) §2), e o CDS confirma: os seis símbolos novos são `type`, `function`, `action` e parâmetro (`srv/service.cds:602`, `:618`, `:648`, `:966`). Nenhum `entity` nasceu.
- Nenhum cache module-level nos módulos da entrega; as constantes são `Object.freeze`/`Set` (`srv/lib/rule-describe.js:46`, `:72`). O estado do diagnóstico é por chamada e morre com ela (`srv/lib/rule-evaluator.js:761`; `srv/service.js:1537`).
- A resposta cresce sob pedido explícito e com teto por construção: `explain` só roda para as linhas da amostra, com `explain: true` e modo árvore (`srv/service.js:1535-1544`); o pior caso foi medido e registrado como finding informativo (F9, ~101 KB).
- Os únicos memos de processo alcançáveis hoje pelo caminho do contrato (`srv/lib/errors.js:329`, `srv/lib/messages.js:47` e `:62`) são **preexistentes** e imutáveis, com `_resetForTests`; chegaram ao caminho pela E3c, via `rule-definition-detail.js`.

### Dívida introduzida

- A E1 fechou com a tabela de dívida **vazia** ([PROMPT](../../done/PROMPT_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md), tabela FINDINGS E DÍVIDA TÉCNICA) e nenhuma DT dos registries ativos cita o PROMPT dela como origem. Os nove findings são de percurso: seis corrigidos dentro da entrega, três "nenhuma correção" com a razão escrita.
- **Custo aceito**, corretamente nomeado no fecho: `TC-CTD-9` compara `explain` com `compile().test` e os dois compartilham `evaluateLeaf` por desenho — o caso discrimina uma cópia da folha, não uma mudança nela; a cobertura real fica em `TC-DSL-5`.
- `DT-GIT-PREREQ-MOTOR-E1` — aberta pela **E2**, não pela E1, porque o código da E1 vivia só no working tree; **resolvida** em 2026-09-19. Dívida de integração, não de código: custo aceito.
- `DT-CTX-VOCABULARIO-POR-CONECTOR-01` — **resíduo preexistente** que a E1 deixou explicitamente aberto e a E5 fechou em 2026-09-23.
- **Introduzido e não registrado até hoje:** os três itens marcados acima, consolidados em `DT-CTX-CONTRATO-SERVIDO-GUARDAS-01`.

---

## E2 — Política efetiva, supressão por atributos e simulação (2026-09-16)

### Acoplamento

- A precedência `override > regra > default` tem **uma** sede no backend: `srv/lib/matrices.js:171-197` (as quatro `effective*`), projetada com origem em `:206-223`. O classificador importa as quatro (`srv/lib/classifier.js:38-42`) e não reimplementa nenhuma.
- A simulação compartilha o avaliador real: `dryRunMatrix` chama `loadEligibleMatrices` do classificador (`srv/service.js:1629-1631`), a mesma travessia `matchesOf` (`:1675` × `srv/lib/classifier.js:882`) e a mesma projeção (`:1660`). A paridade é cobrada por `test/integration/test-simulacao-service.js:349` (TC-POL-22).
- **Custo aceito, declarado no próprio arquivo:** existe uma segunda escrita da precedência fora do backend, criada pela E3a — `apps/shared/rule-policy.js:81-110` do shell, com o cabeçalho (`:16-23`) dizendo que é "dívida declarada" e nomeando o discriminador (`tools/test-rule-policy.js`, uma bancada-espelho). A causa é da E2: `EffectivePolicy` só é servida **dentro** da resposta de uma simulação (`srv/service.cds:715-724`), nunca por vínculo. Declarado sem registry até hoje. → `DT-CTX-POLITICA-RESIDUO-E2-01`.
- **Resíduo preexistente, sem guarda:** `srv/lib/notify/digest.js:147-162` resolve `effectiveNotify` a partir da linha **viva** de `MatrixRules`, enquanto o classificador resolve do **snapshot congelado** (`srv/lib/matrices.js:136-140`). A função é a mesma; a fonte não é. → `DT-CTX-POLITICA-RESIDUO-E2-01`.

### Extensibilidade

- Uma quarta dimensão de política exige mudar **14 lugares** no backend mais um no shell: schema (`db/schema.cds:273`, `:382`), sedes e congelamento (`srv/lib/matrices.js:30`, `:39`, `:193`, `:206-222`; `srv/lib/rule-definition.js:83`, `:100`, `:113`), conteúdo e propagação (`srv/lib/content-packs.js:289`, `:320`, `:427`; `srv/lib/pack-sync.js:161-162`, `:470`, `:508`), sete portas do service enumeradas por nome (`srv/service.js:1070`, `:1190`, `:2020`, `:2035`, `:2159`, `:2542`, `:2684`, `:2849`), o contrato (`srv/service.cds:257`, `:715-724`) e o espelho do shell.
- O PLAN previu "sete lugares" e decidiu deixar os call sites enumerados em paz — **custo aceito**, mas o preço real é o dobro, e a própria E2 acrescentou dois caminhos que descobriu por defeito (`installContentPack`, F6; SELECT do publish, F4).
- Só **um** desses lugares tem guarda estrutural: `test/lib/test-pack-sync.js:273-287` cobra `CONTENT_FIELDS` no SELECT do sync. O bloco gêmeo do install (`srv/service.js:1998-2023`) só é alcançado por uma guarda **textual** — `test/lib/test-pack-sync.js:268` confere que `service.js` menciona `CONTENT_FIELDS` em algum lugar —, e registra em comentário (`:2017-2019`) que a mesma divergência já acontecera com `definition`: duas reincidências. → `DT-CTX-POLITICA-RESIDUO-E2-01`.

### Crescimento de estado

- A entidade é `SuppressionStates` (`db/schema.cds:654-660`), PK composta `(rule, source, matrix, attributeHash)`, com `suppressUntil` como único critério de vida. Está em **`RETENTION_OWNED`** (`srv/lib/retention.js:301-305`, `unit: 'expiry'`, `bulk: true`), com a justificativa da não-herança escrita no local (`:299-300`): a cardinalidade da legada é `|rules × sources × matrices|`; a nova multiplica por tupla de atributos e por isso não herda a isenção. Decisão correta, e escrita.
- Quem limpa: a varredura diária de retenção, ramo `unit === 'expiry'` (`srv/lib/retention.js:662-666`), num `DELETE` único (`:514`). O leitor carrega só as vigentes (`srv/lib/classifier.js:801-804`), o que torna "vencida" indistinguível de "ausente" e fecha a corrida com o rearme por `UPSERT` (`:1131-1133`).
- A limpeza **é** provada: TC-MRA-17 → `test/lib/test-retention.js:500-521`; TC-MRA-18 → `:523-566`, com exatamente um `DELETE` verificado por interceptador; spec fixada por `test/lib/test-retention-coverage.js:153`.
- `AggregateStates`/`AggregateContributions` seguem com limpeza por inatividade no próprio estágio de classificação (`srv/lib/classifier.js:569`, chamada em `:770` e `:1187`); TC-MRA-19 não ganhou caso novo — a rastreabilidade é um comentário apontando TC-AGG-12/16/18 e TC-EXA-6/7/7b (`test/integration/test-aggregate-flow.js:20`), achado F9 da própria entrega.
- A simulação escreve **zero** em tabela de execução (`srv/service.js:155-169`, `:183-197`), provado por TC-POL-21 — **mas a guarda conta quatro tabelas** (`test/integration/test-simulacao-service.js:157-160`) e não conta `AggregateContributions`, que a Diretiva 11 do PROMPT listava. Guarda menor que a promessa. → `DT-CTX-POLITICA-RESIDUO-E2-01`.
- **Dívida introduzida, a mais séria desta revisão:** `SuppressionStates` é lida a cada varredura de fonte por `WHERE source_ID = ? AND suppressUntil > ?` (`srv/lib/classifier.js:801-804`) e apagada por `WHERE suppressUntil < ?` (`srv/lib/retention.js:662-666`), mas `source_ID` **não** é a coluna líder da PK e não há `.hdbindex` para a entidade — `db/src/` tem quatro índices, nenhum de supressão. A isenção da legada se apoia em cardinalidade limitada; a nova é explicitamente ilimitada por tupla e recebeu o mesmo tratamento de acesso. → `DT-CTX-SUPPRESSIONSTATES-SEM-INDICE-01`.

### Dívida introduzida

- **Custo aceito, declarado:** a simulação arma a janela no instante do **evento** (`srv/service.js:160-167`), o motor no da **classificação** (`srv/lib/classifier.js:1124`); divergem em backlog, e a doc de API e o cabeçalho da função dizem isso (`srv/service.js:147-149`). Mesma classe da TC-AGG-13.
- Nenhuma DT de código foi aberta pela E2 — o fecho o diz nominalmente ([RESOLVIDA §54](../../done/DIVIDA_TECNICA_RESOLVIDA.md)) e nenhum `Origem:` da CONSOLIDADA cita o PROMPT dela. `DT-GIT-PREREQ-MOTOR-E1` é de integração, resolvida em 2026-09-19.
- **Introduzido e não registrado até hoje:** o índice ausente (`DT-CTX-SUPPRESSIONSTATES-SEM-INDICE-01`) e os quatro itens de sede e guarda (`DT-CTX-POLITICA-RESIDUO-E2-01`).

---

## E4 — Adaptadores de eventos extensíveis (2026-09-22, dois PROMPTs irmãos)

### Acoplamento

- Um único módulo fora de `srv/connectors/` importa o registry direto: `srv/lib/system-types.js:42`, com o motivo escrito (`:38-41`) e repetido em `srv/connectors/registry.js:10-15` — o ciclo `index.js` → `pack-sync` → `content-packs` → `system-types` entregaria o módulo pela metade. Nenhum outro `require` do registry existe em `srv/` fora das cinco fachadas de `srv/connectors/`.
- Identidade de origem em código executável fora de `adapters/`: **uma linha**, `srv/connectors/check.js:152`, com a isenção declarada em `:151`. Os demais hits de `AUDITLOG|CF_EVENTS|S4_EVENTS` em `srv/**/*.js` são comentário.
- Nenhum consumidor conhece origem pelo nome: o worker registra executores genéricos (`srv/connectors/index.js:46-55`); a verificação de destination descobre o tipo (`srv/connectors/check.js:178-181`); o catálogo de tipos só olha `ofertaDoProduto[connectorType]` (`srv/lib/system-types.js:127-130`).
- O acoplamento que sobra é textual: a guarda que sustenta P4 casa só o literal inteiro (`scripts/check-tipo-fora-do-adaptador.js:46`, `:122`) — `DT-CTX-GUARDA-IDENTIDADE-SO-LITERAL-01`, ativa, Baixa.
- **Resíduo, dívida introduzida:** o acoplamento por nome migrou para a bancada. `test/_harness/adapters-golden.js:57` congela `IDS = ['AUDITLOG','S4_EVENTS','CF_EVENTS']`, e `test/lib/test-adapters.js:204` mantém a `REGUA` por identidade; `:237` congela `en.length === 40` e um sha do catálogo. Uma origem real nova derruba os três e obriga a editar o caso central — o contrário do que P3 promete para o código. → `DT-CTX-ADAPTADORES-RESIDUO-E4-01`.

### Extensibilidade

- TC-MRA-13 é `test/lib/test-adapters-ensaio.js:79` (TC-ADP-7) e prova o pedido do master: origem sintética numa **cópia** de `srv/`, nove consumidores reais em processo limpo, hash de todo arquivo da cópia conferido — os únicos arquivos a mais são os do adaptador. TC-MRA-14 = TC-ADP-4/5/6 (`test/lib/test-adapters.js:241`, `:255`, `:327`); TC-MRA-15 = TC-ADP-2/3 (`:199`, `:218`), sobre o golden de 85 registros.
- Uma origem nova **cria** quatro arquivos no regime pull ou três no push, mais corpus e golden ([doc de arquitetura](../../../architecture/adaptadores-de-eventos.md) §"Como acrescentar"). **Edita dois existentes, nenhum código:** o índice gerado (`srv/connectors/adapters/index.json`, por `npm run gen:adapters`) e uma linha de dado em `srv/catalog/system-types.v1.json`.
- O custo recorrente que o master aceitou (§3.5.2) está em dois artefatos nomeáveis: o gerador `scripts/gen-adapters-index.js` (`gerarIndice` em `:112`, `--check` em `:403`, `--packaged` em `:391`, ligado ao `build` e ao `lint:guardas`) e o contrato `srv/connectors/adapters/compose.js` (V1–V7; `violacoesDoDescritor:104`, `violacoesDoOnboarding:197`, `compose:249`).
- **Resíduo, dívida introduzida:** V5 compara só `['label','description','example','type','personalData','values']` (`srv/connectors/adapters/compose.js:71`); o `pick` fica **fora**. `isSystemUser` é publicado com o mesmo texto por duas regras diferentes — `contaTecnica` no AUDITLOG e `contaTecnicaCf` no CF —: a composição garante que as origens *descrevem* a chave igual, não que a *calculam* igual. → `DT-CTX-ADAPTADORES-RESIDUO-E4-01`.

### Crescimento de estado

- **Nenhum estado persistido.** "Sem schema change" ([PLAN da E4](../../done/PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md) §2), tabela de corrida inaplicável por não haver segundo escritor. `RuleAttributeProducer` é **tipo** de resposta, não entidade (`srv/service.cds:944-948`, consumido em `:973`).
- A composição acontece uma vez, no `require`, e é imutável: `srv/connectors/registry.js:79`, com `Object.freeze` em cada projeção (`compose.js:331-332`). `limparCache` vive no **gerador** (`scripts/gen-adapters-index.js:99-102`), nunca no processo do serviço.
- O único memo tocado é o do catálogo em `srv/lib/system-types.js:46-48`, com costuras de teste; tamanho limitado pelo número de adaptadores e tipos. O que cresce é artefato versionado: `index.json`, um bloco por origem, conferido no build.

### Dívida introduzida

- **Custo aceito, fechado dentro da entrega:** `DT-CTX-CONTRATO-ADAPTADOR-SEM-CASO-01` e `DT-CTX-ADAPTADORES-MECANISMO-SEM-CASO-01`, abertas pela E4a e **resolvidas** pela E4b em 2026-09-22.
- **Dívida introduzida e ativa, única registrada:** `DT-CTX-GUARDA-IDENTIDADE-SO-LITERAL-01` (Baixa) — limite conhecido do instrumento que a E4 criou.
- **Resíduo preexistente, revelado pela E4:** `DT-CTX-MASCARA-GUARDA-CEGA-APOS-DIVISAO-01` (Alta, `scripts/lib/guarda.js`) e `DT-CTX-REGRA-V1-CAMPO-FORA-DO-VOCABULARIO-01` — as duas **resolvidas** pela E5 em 2026-09-23, a primeira descoberta maior do que a DT dizia.
- **Custo aceito, declarado:** `DT-CTX-VOCABULARIO-POR-CONECTOR-01` fechou em parte na E4b, com o resíduo encaminhado à E5, que a resolveu.
- **Resíduo, dívida introduzida — o golden se auto-aprova na margem:** `--gravar` regrava o golden a partir dos mappers **vivos** (`test/_harness/adapters-golden.js:207-217`), e `compararComGolden` devolve `naoMedidos` para registro sem par em vez de falhar (`:124`, `:153`). A trava é o literal `REGUA` editado à mão, e ela já foi consumida uma vez: o golden do CF foi regravado do mapper enriquecido e a régua passou de 8 para 13. A propriedade "gravado antes da realocação" vale hoje só para AUDITLOG e S4_EVENTS. → `DT-CTX-ADAPTADORES-RESIDUO-E4-01`.
- **Incidente de processo, sem DT:** um agente de revisão com permissão de escrita mutou `compose.js` durante a validação da E4b e não reverteu; quem pegou foi a guarda de hash do índice. Virou armadilha de catálogo, não dívida.

---

## Resíduo → destino

| Resíduo | Entrega | Classe | Registro |
|---|---|---|---|
| Guarda de imports transitivos só para o avaliador; `rule-describe` sem ela | E1 | dívida introduzida | `DT-CTX-CONTRATO-SERVIDO-GUARDAS-01` |
| `regexIgnoreCasePrefix` e `windowUnits` literais, asserção tautológica | E1 | dívida introduzida | `DT-CTX-CONTRATO-SERVIDO-GUARDAS-01` |
| Lista de operadores copiada à mão na doc de API | E1 | dívida introduzida | `DT-CTX-CONTRATO-SERVIDO-GUARDAS-01` |
| `SuppressionStates` lida no caminho quente sem índice | E2 | dívida introduzida | `DT-CTX-SUPPRESSIONSTATES-SEM-INDICE-01` |
| Segunda sede da precedência no shell, declarada sem registry | E2 (causa) / E3a (escrita) | custo aceito, a registrar | `DT-CTX-POLITICA-RESIDUO-E2-01` |
| Bloco próprio do install sem guarda de `CONTENT_FIELDS` | E2 | dívida introduzida | `DT-CTX-POLITICA-RESIDUO-E2-01` |
| Guarda de escrita zero da simulação conta 4 de 5 tabelas | E2 | dívida introduzida | `DT-CTX-POLITICA-RESIDUO-E2-01` |
| Digest resolve `notify` da linha viva; motor, do snapshot | anterior à E2 | resíduo preexistente | `DT-CTX-POLITICA-RESIDUO-E2-01` |
| Identidade de origem enumerada na bancada (`IDS`, `REGUA`, `40`, sha) | E4 | dívida introduzida | `DT-CTX-ADAPTADORES-RESIDUO-E4-01` |
| V5 compara a descrição da chave, não o `pick` | E4 | dívida introduzida | `DT-CTX-ADAPTADORES-RESIDUO-E4-01` |
| Golden regravável dos mappers vivos, com `naoMedidos` sem falha | E4 | dívida introduzida | `DT-CTX-ADAPTADORES-RESIDUO-E4-01` |

Tudo o mais que as três leituras nomearam já tinha registro — ativo ou resolvido — e está citado no corpo com o estado de hoje.
