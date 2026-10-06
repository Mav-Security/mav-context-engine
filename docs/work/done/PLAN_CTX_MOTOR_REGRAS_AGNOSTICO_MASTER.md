# PLAN — Adequação do motor de regras agnóstico e de suas extensões

**TL;DR:** Completar o motor de regras do CTX como capacidade independente de origem, com autoria e simulação completas, e estabelecer adaptadores adicionáveis sem alterar consumidores. Reaproveitar contratos e casos do SENTINEL, preservando persistência, versionamento e isolamento do CTX.
**Status:** Executado *(planejado e aprovado pelo operador em 2026-09-16, com os requisitos de front-end da §9 e a ADR-0039 aceita no mesmo ato; as cinco entregas executaram entre 2026-09-16 e 2026-09-24; master fechado em 2026-09-25)*

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-09-25 (nota de fecho)
>
> **Entregue e provado.** O motor de regras do CTX passou a ser capacidade independente de origem, com autoria e simulação completas e adaptadores adicionáveis sem alterar consumidores — os quatro objetivos verificáveis da §1.3, cada um com a entrega que o provou: (1) regra composta com agregação e supressão por atributos criada, simulada, publicada e executada pelo mesmo contrato — E1 serviu o contrato e o diagnóstico, E2 a política efetiva, a supressão com ciclo de vida e a simulação nos dois contextos, E3 a autoria nos dois apps; (2) produtores com o mesmo contrato obtêm a mesma avaliação — E1, `TC-MRA-01/02` em `test/lib/test-rule-contrato.js`; (3) adaptador sintético entra por arquivos próprios — E4, `TC-MRA-13` executando os consumidores reais contra uma origem sintética, com golden de 85 registros byte a byte; (4) conteúdo do SENTINEL aceito, adaptado ou declarado incompatível por motivo — E5, manifesto com cinco status e classe de motivo, paridade provada pelo lint. **Tamanho da prova:** backend `npm test` em 79 suítes com 0 falhas; bancada do shell em 285 casos (era 247 na aprovação deste master); dezenas de mutações por entrega, cada uma derrubando o caso nomeado. **Runtime:** cada entrega atravessou a porta no DEV — oito elos no HANA na E2, boot dos dois processos e `listRuleAttributes` com 40 entradas na E4, e três ciclos de build e deploy com artefato do app-host conferido por sha256 na E3, cujo roteiro de tela o operador aprovou em 2026-09-23 e 2026-09-24, no standalone e no Work Zone.
>
> **O que a execução ensinou sobre ESTE PLAN.** Quatro coisas. (1) **Aceite escrito por identificador apodrece no dia em que a entrega nasce**: cinco `TC-MRA-*` nunca existiram em suíte porque cada entrega nomeou os casos dela pelo prefixo dela, e o master ficou com um §7 que não rodava. O que sobrevive é o aceite por **comportamento**, com o mapa de identificadores no PLAN da entrega e a caixa do master apontando para o mapa — foi assim que ele fechou. (2) **Exigência do master que não vira etapa do PROMPT não acontece**: a revisão de resíduo da §3.5.2 passou em branco em três de cinco entregas, e nenhuma guarda acusou, porque a guarda de PROMPT não lê o checklist do master. O próximo master põe a revisão como ETAPA no template do PROMPT de entrega. (3) **A decomposição segurou**: nenhuma entrega reabriu o motor, e as duas que excederam o alvo se desdobraram pelo critério da §6 (E3 em três irmãs, E4 em duas) sem mudar o contrato. (4) **No front-end, o juízo do operador achou o que a bancada não vê**: sete defeitos na E3b e duas colunas ausentes na E3c, todos com a cadeia verde. A porta de runtime do shell precisa do degrau de navegador (`DT-CTX-FERRAMENTAL-NAVEGADOR-01`), e até lá o olho do operador é parte do DoD.
>
> **Sucessor.** Nenhum PLAN novo nasce deste fecho. O que sobreviveu está declarado nos registries, por entrega: E4 em [CONSOLIDADA §32](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md); E5 em §33; E3 em §34 e §36, com a corrida de carga do `ctx-matrices` como a mais grave; o ferramental de navegador em §35; e, em §37, as quatro dívidas que a revisão de resíduo de E1, E2 e E4 fez nascer no fecho — a mais séria é o estado de supressão por atributos lido no caminho quente sem índice. A revisão está no anexo [`anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/revisao-de-residuo-e1-e2-e4.md`](../anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/revisao-de-residuo-e1-e2-e4.md).
**Dependências:** [ADR-0039, proposta de fronteira](../../architecture/adr/ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md); [ADR-0033](../../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md), [ADR-0034](../../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md), [ADR-0035](../../architecture/adr/ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md), [ADR-0036](../../architecture/adr/ADR-0036-contagem-exactly-once-livro-de-contribuicoes.md) e [PLAN master do produto](../PLAN_CTX_MASTER.md).
**Escopo:** Motor determinístico | Aplicação CAP | Autoria UI5 | Contrato de extensões | Conteúdo | Testes | Docs.
**Natureza:** master de adequação e decomposição. Define fronteiras, requisitos e aceites; os PLANs executáveis das entregas detalham funções, CDS e migrações antes dos respectivos PROMPTs. Este master não é um PROMPT de implementação global.
**Arquivos afetados:**
- `srv/lib/rule-evaluator.js`, `aggregate-matcher.js`, `rule-definition.js` — linguagem, resultado e contrato de avaliação.
- `srv/lib/classifier.js`, `matrices.js`, `srv/service.js`, `srv/service.cds` — composição, versões, política efetiva, autoria e simulação.
- `srv/lib/retention.js` — contrato de retenção/isenção do estado de supressão afetado por E2.
- `db/schema.cds` — evolução aditiva de metadados e supressão na entrega E2.
- `srv/connectors/normalize.js`, `readers.js`, `check.js`, `push.js`, `index.js` — projeções derivadas das extensões na entrega E4.
- `srv/lib/rule-attributes.js`, `system-types.js`, `srv/catalog/system-types.v1.json` — catálogo declarativo.
- `srv/lib/content-packs.js`, `pack-sync.js`, `srv/packs/` — distribuição e preservação de metadados em E5.
- No checkout `mav-context-engine-shell`: `apps/ctx-rules/webapp/` e `apps/ctx-matrices/webapp/` — autoria, simulação, vínculos com política efetiva e leitura dos três modos (§9), mais uma guarda nova em `tools/`.
- `test/lib/`, `test/integration/`, `docs/api/`, `docs/api/requests/` — contratos e provas.

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | O operador prioriza um motor agnóstico de fonte | Fonte nova não altera comparadores, linguagem ou políticas do núcleo |
| P2 | Normalização e derivados pertencem ao adaptador | Sem condições por nome de fonte no compilador, simulador ou editor |
| P3 | A extensão deve evitar alterações em código existente | Prova acrescenta adaptador por arquivos novos e registros gerados |
| P4 | SENTINEL é referência funcional e de comportamento | Comparar código e testes; reprodução de defeito não é requisito de paridade |
| P5 | Permanecem DSL, vocabulário, versões e agregação aceitos | ADRs 0033–0036 são a base; divergências deliberadas não mudam implicitamente |
| P6 | HANA/mtxs, matrizes e fila única continuam | Não importar OrgUnits, drivers ou topologia de workers do SENTINEL |
| P7 | Afinidade de conector por regra [concluída e arquivada](PLAN_CTX_AFINIDADE_CONECTOR_POR_REGRA.md) com B1–B8 avaliados pelo operador e dry-run com seleção de fonte; resíduo de tela registrado como `DT-CTX-RULES-EVAL-FONTE-DESLIGADA-01` | Consumir o contrato publicado (`Rules.connectorType`, `dryRunRule` com `source`) sem reabrir a frente; o resíduo é decidido na E3 |
| P8 | Parar execução em finding crítico ou contrato divergente | Aplicar [DT_GUIDE §1](../../process/DT_GUIDE.md) e [PROMPT_GUIDE §10.2](../../process/PROMPT_GUIDE.md), considerando decisões já autorizadas; correções ordinárias seguem |
| P9 | Decidir custo de curto e longo prazo antes de implementar | Comparar investimento inicial e trabalho recorrente conforme [PLAN_GUIDE §3.5.1](../../process/PLAN_GUIDE.md); descobertas na execução seguem [PROMPT_GUIDE §6.11](../../process/PROMPT_GUIDE.md) |

ADR-0039 está aceita. As escolhas locais deste master valem como decisão aprovada; os PLANs de entrega as detalham sem reabri-las.

### 0.1 Correção de premissa herdada

A `DT-CTX-VOCABULARIO-POR-CONECTOR-01`, cujo nome herda o levantamento que a originou, associou a ausência de `isSystemUser` no mapper CF a validação de vocabulário específica de fonte no motor. A evidência sustenta **lacuna do produtor e de diagnóstico de compatibilidade**, não dependência do avaliador em CF; a DT preserva o ID e registra que sua resolução não torna o motor dependente da fonte.

- `srv/lib/rule-evaluator.js → compile/evaluateWhen` recebe atributos e opções de vocabulário; não importa leitores nem tipos de sistema. `rg -n 'AUDITLOG|CF_EVENTS|IAS|CPI|S4_EVENTS' srv/lib/rule-evaluator.js srv/lib/aggregate-matcher.js` não encontra despacho por fonte.
- Uma árvore sobre `valorTeste`, `autorTeste` e `alvoTeste`, sem conector cadastrado, compila e distingue igualdade entre campos. A carga direta do avaliador requer somente ele e `aggregate-matcher.js`.
- SENTINEL mantém blocos por categoria em `sentinel/srv/lib/record-preprocess.js → enrichRecord`, para AuditLog, CPI, CF, IAS e S4; seu registry de conectores é manual. A extensão pretendida deve ser provada, não presumida por cópia integral.
- `srv/service.cds → UpsertSimpleRule` já recebe `definition : LargeString`; o handler aceita árvores. A principal restrição de autoria está no controller da tela, não na inexistência dessa API.

---

## 1. Contexto

### 1.1 Estado atual

| Elemento | Evidência | Diagnóstico |
|---|---|---|
| Predicados | `rule-evaluator.js → compile/evaluateWhen` | Núcleo agnóstico; 15 operadores, composição e `valueField` |
| Agregação | `aggregate-matcher.js`; livro de contribuições em `classifier.js` | Recursos entregues; separar cálculo e efeitos preservando persistência |
| Vocabulário | `rule-attributes.js → catalogFields`; `normalize.js → FIELD_LISTS` | União derivada existe; metadados da autoria ainda limitados |
| Editor | Shell `ctx-rules → formatter.conditionText` e `RuleObjectPage.controller.js → onSave/onRunDryRun`; `ctx-matrices → MatrixObjectPage.controller.js`, montagem `field operator value` | Campos simples obrigatórios; regra em árvore ou agregação aparece sem condição na lista, na página, nos vínculos e no diálogo de vincular; `listRuleAttributes` não é consumido pela tela; falta M4 |
| Simulação | `service.cds → dryRunRule`, `definition : String(4000)` | Contrato menor que armazenamento `LargeString`; árvore válida pode não caber |
| Aviso | `classifier.js → classifyPending`, chave local `matriz#regra` com a fonte fixada pelo job; `CooldownStates` | Supressão por regra/fonte/matriz, sem atributos configuráveis |
| Política na referência | SENTINEL `rule-evaluator.js → resolveEffectiveRule` | Metadados, overrides e `dedupKeyFields` são capacidades genéricas |
| Extensão | `READERS`, `MAPPERS`, `FIELD_LISTS`, `CANONICAL_TABLE`, `PROBES`, `PUSH_TYPES` | Declarações distribuídas exigem edições centrais |
| Descoberta | `system-types.js`; `system-types.v1.json` | Informações de integração separadas de leitura e normalização |
| Conteúdo | Quatro packs AuditLog: 45 entradas, 40 definições distintas | Reaproveitamento existe; dados e autoria limitam sua ampliação |

A [análise e inventário do catálogo](../anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/analise.md) é evidência de conteúdo/dados. Contagens por conector não medem capacidade do motor.

### 1.2 Problema

A aplicação não oferece todo o contrato já suportado pelo núcleo. Parte da política de execução e do diagnóstico está concentrada no serviço/classificador; extensão de origem depende de registros manuais coordenados. Contar fontes atendidas mistura essas limitações e não produz uma sequência adequada de engenharia.

### 1.3 Objetivo (verificável)

1. Regra composta com agregação e supressão por atributos é criada, simulada, publicada e executada pelo mesmo contrato, independentemente do produtor.
2. Produtores com o mesmo contrato e valores obtêm a mesma avaliação. Identificação de origem não muda comparação/contagem; escopo é seleção explícita da aplicação.
3. Adaptador sintético entra por arquivos próprios, sem editar consumidores ou adaptadores existentes; campos aparecem na autoria e eventos são avaliados.
4. Conteúdo SENTINEL é aceito, adaptado com evidência ou declarado incompatível por motivo específico: linguagem, metadados, política ou dados.

---

## 2. Modelo de dados

**Este master não cria schema.** E1, E3 e E4 preservam entidades persistidas; E2 detalha evolução aditiva de políticas em seu PLAN executável, com consumidores, CDS completo, versões, migração e limpeza do estado. Não haverá campo ativo reservado para entrega posterior.

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Rules` / `RuleVersions` | EXISTENTES | `db/schema.cds`, entidades homônimas |
| `RuleMatrices` / `MatrixRules` / `MatrixVersions` / `MatrixSources` | EXISTENTES | `db/schema.cds` |
| `Events` / `Findings` | EXISTENTES | `db/schema.cds` |
| `CooldownStates` | EXISTENTE | `db/schema.cds`, chave regra/fonte/matriz |
| `AggregateStates` / `AggregateContributions` | EXISTENTES | `db/schema.cds`, ADR-0036 |
| `compile`, `evaluateWhen`, `buildDefinition`, `catalogFields` | EXISTENTES | `rule-evaluator.js`, `rule-definition.js`, `rule-attributes.js` |
| Descritor de adaptador e composição derivada | NOVOS, entrega E4 | Diretório proposto `srv/connectors/adapters/` e composição em `srv/connectors/`; não criados nesta análise |
| Projeção de capacidades da DSL | NOVA, entrega E1 | `srv/lib/` e contrato read-only em `srv/service.cds`; não criada nesta análise |

E2 mantém resultados das definições antigas e bytes dos snapshots antigos. Metadados operacionais continuam fora de `Rules.definition`, conforme ADR-0033. Não alterar a PK de `CooldownStates` sem migração explícita: estado por atributos será aditivo e somente o caminho da política efetiva poderá gravá-lo.

---

## 3. Arquitetura — decisões

### 3.1 Fronteiras propostas

A direção duradoura de dependências é a [ADR-0039](../../architecture/adr/ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md). Aplicação neste portfólio:

| Responsabilidade | Entrada / saída | Conhecimento permitido |
|---|---|---|
| Adaptador | Registro de origem → envelope e atributos | Protocolo, parsing, categorias e derivados específicos |
| Contrato de eventos / catálogo | Declarações → metadados | Chave, significado, tipo, exemplos, presença condicional e dado pessoal |
| Motor determinístico | Definição + atributos + contexto → avaliação/política | Operadores, grupos, janelas, prioridades e atributos referenciados |
| Aplicação | Snapshot + escopo + estado → achados/avisos | Tenant, fonte, matriz, afinidade, autorização, transação, fila e canais |
| Autoria / simulação | Contratos + definição + amostra → formulário/resultado | Metadados servidos; sem tabelas particulares de origem |
| Conteúdo | Detecção canônica → variantes/artefatos | IDs, intenção, metadados, mapeamentos e fixtures |

**Motor agnóstico não exige eliminar escopo.** `connectorType` publicado continua filtro opcional na aplicação. Não será obrigatório nem escolherá semântica da DSL. Não se propõe bloqueio do compilador por lista de campos específica de CF, IAS ou outra origem.

### 3.2 Objetos de validação

| Validação | Sede | Comportamento |
|---|---|---|
| Forma, operadores, limites e atributos declarados | Linguagem/aplicação | Erro nomeado; catálogo injetado, sem importar registry de fonte |
| Normalização e derivados prometidos | Adaptador/conformidade | Campo fora do contrato ou derivação incorreta é defeito do produtor |
| Presença em um evento | Avaliação | Semântica do operador; ausência pode ser legítima em `exists`, `not` e ramos alternativos |
| Dados disponíveis para detecção | Simulação/conteúdo | Diagnóstico contextual, sem presumir todo atributo obrigatório em todo evento |
| Variante importada | Validador de conteúdo | Não marcar como validada se fixtures falharem; núcleo permanece igual |

Tipo declarado orienta autoria e diagnóstico; não substitui implicitamente a coerção de snapshots v1/árvore definida na ADR-0033. Apertar tipos retroativamente exige decisão semântica explícita.

### 3.3 Extensão: custo único e recorrente

| Critério | A — registros manuais | B — extensão coesa e registros derivados, proposta |
|---|---|---|
| Custo inicial | Menor | Extração dos adaptadores atuais e composição única |
| Fonte nova | Edições em leitores, normalização, probes e descoberta | Artefatos próprios; consumidores iguais |
| Incompletude | Comparação de várias listas | Contrato do descritor |
| Prova | Paridade de nomes | Adição em diretório temporário com execução dos consumidores |

**A rejeitada:** mantém o custo recorrente já pago pelos três adaptadores existentes. **B escolhida:** descritor por adaptador, descoberta determinística dos artefatos locais empacotados e índice gerado no build. Usuário, evento e destination não escolhem caminhos de código. Pacote incompleto e identidade duplicada falham antes do deploy.

O custo inicial de B inclui migrar os três adaptadores, gerar/empacotar o índice e testar as fachadas existentes. A recorrência eliminada é a edição coordenada dos registries e consumidores centrais; continuam locais ao novo adaptador o leitor quando necessário, a normalização, os derivados, os metadados e as fixtures. O índice gerado acrescenta uma obrigação permanente de build e diagnóstico de pacote. E4 detalha esses custos e confirma a escolha em seu PLAN antes de implementar. Costuras de custo único ficam como estão: `check.js → defaultDeps.readWindow`, injeção do tempo em que havia um leitor só, e a sonda CF que fecha sobre o próprio leitor; nenhuma entrega futura de adaptador as edita, então refatorá-las é escopo sem retorno. Refatorações sem relação com essa extensão ficam fora desta entrega.

Novo formato em transporte suportado exige normalização, derivados, declaração e fixtures. **Uma nova API também exige leitor**, com autenticação, paginação, orçamento e probe localizados no adaptador. Protocolo inédito pode exigir evolução explícita do contrato de transporte.

### 3.4 Diagrama

```text
adaptador: transporte -> normalização/derivados -> contrato de evento
                                                   |
regras publicadas -> seleção de escopo -------------+--> motor puro
                                                       /         \
                                           estado fornecido     resultado
                                                 |                 |
                                            aplicação CAP -> persistência/aviso

contratos declarados -> catálogo -> editor e simulador -> mesmo motor
```

Sem caminho periódico adicional planejado. E2 detalha concorrência entre processamento/reprocessamento usando o ownership vigente antes de alterar persistência de políticas. Não criar segundo classificador ou comparadores exclusivos do simulador.

### 3.5 Avaliação de acoplamento, extensibilidade, estado e dívida

Aplicação do [REVIEW_GUIDE §3.1](../../process/REVIEW_GUIDE.md#31-avaliação-arquitetural) a este desenho. As provas abaixo são aceites planejados; sua execução pertence a E1–E5.

| Aspecto | Estado atual observado | Consequência e tratamento proposto | Evidência de aceite |
|---|---|---|---|
| Acoplamento | `rule-evaluator.js` depende do cálculo em `aggregate-matcher.js`; `classifier.js` compõe persistência, seleção e política. O catálogo vem de `normalize.js → FIELD_LISTS` | Manter o núcleo independente de origem; injetar vocabulário e contexto pela aplicação. Adaptadores e UI consomem contratos, sem lógica de fonte no motor ou comparadores particulares na tela | TC-MRA-01/02/10; revisão dos imports transitivos e dos caminhos reais de autoria/simulação/classificação |
| Extensibilidade | `READERS`, `MAPPERS`, `FIELD_LISTS`, `PROBES`, `PUSH_TYPES` e descoberta exigem manutenção coordenada | E4 paga a conversão inicial descrita na §3.3. Uma fonte adicional sob o contrato suportado acrescenta artefatos próprios e índice gerado, com consumidores existentes preservados | TC-MRA-13/14/15, incluindo build e consumidores indiretos |
| Crescimento de estado | `retention.js → RETENTION_EXEMPT` justifica cooldown por regra/fonte/matriz; agregados e contribuições têm limpeza própria em `classifier.js → fecharAgregadosInativos` | Atributos de supressão multiplicam chaves e invalidam a justificativa de cardinalidade limitada se aplicada ao estado novo. E2 especifica ciclo de vida, limpeza e concorrência antes de introduzir a política | TC-MRA-17/18/19 e avaliação por estrutura na §3.5.1 |
| Dívida introduzida | Coerção v1/árvore, snapshots imutáveis e fork do SENTINEL são escolhas contratuais existentes. Editor e registries têm lacunas já identificadas neste portfólio | Preservar custos aceitos; entregar política com ciclo de vida e extensão com composição completa. Resíduo novo precisa de decisão conforme P8; descoberta preexistente segue P9. Distinguir requisito entregue de requisito de E futura | Revisão de resíduos da §3.5.2 em cada entrega |

#### 3.5.1 Crescimento e ciclo de vida do estado

| Estrutura | Fatores de crescimento | Tratamento a detalhar/provar em E2 |
|---|---|---|
| Supressão por atributos | Para cada combinação regra/fonte/matriz, uma chave por tupla distinta dos atributos configurados. Sem remoção, chaves de atores/objetos antigos continuam acumulando mesmo após `suppressUntil` | Chave canônica, efeito da mudança de política, expiração e remoção física com executor e predicado definidos. Atualizar a declaração de retenção da estrutura afetada; não herdar a isenção do cooldown legado por analogia. Proteger rearme concorrente e preservar estado ainda válido |
| `AggregateStates` / `AggregateContributions` | Estados por matriz/regra/janela/grupo; contribuições por matriz/regra/evento. Novos grupos aumentam linhas, e `distinctJson` cresce com os valores distintos | Preservar limites de `aggregate-matcher.js`, limpeza por inatividade e livro exactly-once das ADRs 0035/0036. Replay pode reativar janela antiga; idade do evento não é critério suficiente para apagar estado vivo. Cobrir matrizes desativadas e órfãos |
| Simulação | Memória por amostra, grupos, valores distintos e diagnóstico solicitado | Respeitar os limites do contrato, sinalizar truncamento e liberar o estado ao terminar a requisição; sem cache global de eventos/identidades e sem escrita nas tabelas de execução |
| `RuleVersions` / `MatrixVersions` | Histórico cresce a cada publicação | Preservar imutabilidade e explicabilidade. Esta entrega não substitui o regime histórico por expurgo de estado temporário |

Expiração lógica e hash de chave não limitam, por si, o número de linhas. E2 escolhe no PLAN executável o mecanismo de limpeza compatível com transações e tarefas existentes, com custo de manutenção explícito; não cria uma fila paralela. Se o desenho exigir novo caminho periódico, documenta a concorrência antes do PROMPT, conforme PLAN_GUIDE §3.9.

#### 3.5.2 Custo aceito, resíduo preexistente e dívida introduzida

- **Custos de compatibilidade:** v1/árvore, preservação de versões e manutenção do fork permanecem pelos contratos aceitos. Testes de regressão fazem parte de E1/E2; esses custos não autorizam simplificação silenciosa do comportamento.
- **Resíduos já mapeados:** autoria pertence a E3; edição coordenada de registries, a E4; adequação e prova de conteúdo, a E5. A conclusão de E1/E2 não declara essas capacidades entregues nem encerra o master.
- **Custo da extensão proposta:** E4 inclui a manutenção do gerador e do contrato dos descritores em troca da redução de alterações recorrentes. A decisão é revisada antes da implementação pelo critério da §3.3.
- **Resíduo novo:** ao concluir cada entrega, confrontar código e testes com seus aceites; nomear duplicação de semântica, consumidores que ainda exijam alteração por fonte e estado novo sem ciclo de vida. Corrigir dentro do escopo aprovado quando possível; necessidade de redecisão ou dívida nova segue P8. Registro de finding preexistente segue P9.

---

## 4. Implementação — portfólio proposto

### 4.1 E1 — Contrato completo e diagnóstico

**Desdobramento:** ✅ executada em 2026-09-16 — par em [`done/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md`](PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md) / [`done/PROMPT_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md`](PROMPT_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md). O inventário SENTINEL × CTX que a E2 consome vive em [`anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/inventario-capacidades.md`](../anexos/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO/inventario-capacidades.md), seção *Portão da E2*.

- Inventariar capacidades do SENTINEL: condição, agregação, metadados, políticas, autoria e diagnóstico; classificar cada uma em existe, falta, divergência deliberada ou outro domínio.
- Preservar os cálculos comprovados; estabelecer teste de dependências transitivas sem normalizadores, CAP ou rede no núcleo, lido de `require.cache` ao carregar `rule-evaluator.js` e `aggregate-matcher.js`; o cabeçalho de cada módulo declara as mesmas dependências que o teste verifica.
- Servir capacidades e limites a partir da fonte do avaliador: operadores, valor/lista/`valueField`, métricas e limites. Não duplicar lógica de avaliação no frontend.
- Uniformizar CREATE/PATCH/upsert/publicação/cópia/pack quanto à definição e vocabulário injetado. Proteção managed permanece no serviço.
- Diagnóstico opcional por nó, sem valores pessoais por padrão e sem mudar o booleano final. Runtime normal não exige trace detalhado.
- Alinhar tamanho de definição no dry-run ao contrato de autoria e limites semânticos, preservando clientes existentes.

**Antes → depois:** `rule-evaluator.js` mantém a linguagem; `rule-attributes.js` fornece metadados genéricos; `service.cds/service.js` aceitam o mesmo universo de definições em autoria e simulação.

### 4.2 E2 — Política efetiva e simulação coerente

**Desdobramento:** ✅ executada em 2026-09-16 — par em [`done/PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md`](PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md) / [`done/PROMPT_CTX_MOTOR_POLITICAS_E_SIMULACAO.md`](PROMPT_CTX_MOTOR_POLITICAS_E_SIMULACAO.md). As oito capacidades do *Portão da E2* foram fechadas: seis por implementação (chave de supressão, override por vínculo, política com origem, os dois contextos de simulação) e duas por equivalência decidida e publicada na doc de API (escala de severidade e cooldown em segundos), que a E5 consome.

- Severidade, classificação, notificação e supressão são política genérica. Escala P0/P1/etc. do SENTINEL recebe mapeamento explícito; nenhum metadado é descartado silenciosamente.
- Chave de supressão configurada por atributos, equivalente funcional de `dedupKeyFields`. Sem configuração, manter comportamento atual por regra/fonte/matriz.
- Tempo em unidade explícita e conversão exata; segundos que não caibam em minutos não são arredondados silenciosamente. O PLAN E2 detalha representação aditiva e migração.
- Precedência: override do vínculo fornecido, valor da regra, default documentado. `false`, `0` e lista vazia são escolhas explícitas.
- Mesma semântica de agregação/primeira correspondência entre simulação e execução. Simulação usa estado isolado; não grava contribuições, cooldowns ou achados.
- Dois contextos propostos: condição sobre amostra e execução em matriz. O segundo usa seleção de escopo e política efetiva; o primeiro funciona sem fonte/matriz cadastradas. Chamada legada mantém significado, explicado na tela.
- Resultado identifica recorte, versão, truncamento e políticas simuladas. Correspondência e aviso são resultados distintos.
- Detalhar no PLAN E2 o ciclo de vida da §3.5.1: chave por atributos, efeito de mudança de política, expiração/limpeza, executor, concorrência e atualização de `retention.js`. Política e limpeza são parte da mesma entrega; a isenção do estado legado não se estende automaticamente à estrutura nova.
- Preservar a limpeza de agregados/contribuições e a imutabilidade de versões; executar TC-MRA-17/18/19 junto das provas de supressão e simulação.

**Antes → depois:** `classifier.js` deixa de sediar sozinho decisões genéricas; transações e estado continuam na aplicação. `rule-definition.js`, snapshots, sync/cópia e API propagam política nova condicionalmente; histórico permanece intacto.

### 4.3 E3 — Autoria completa no ctx-rules e leitura/escopo no ctx-matrices

**Desdobramento:** [`PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md`](PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md) — desdobrada em três PROMPTs irmãos, derivados um por vez porque cada um move as âncoras que o seguinte cita. **Os três executaram:** [E3a](PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_FUNDACAO.md) em 2026-09-17 (incremento de contrato, sedes compartilhadas do shell, guarda da TC-MRA-21 e lista/página do `ctx-rules`), [E3b](PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES.md) em 2026-09-23 (autoria completa no `ctx-rules`, com as quatro correções de tela e o `Rules.enabled` retirado da superfície de usuário) e [E3c](PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_MATRICES.md) em 2026-09-24 (o `ctx-matrices` consumindo o servidor: condição servida nos três modos, política por sede compartilhada, chave de supressão em três estados, fonte desligada, simulação da matriz e detalhe do snapshot). O roteiro M1–M6 da E3c foi aprovado pelo operador em 2026-09-24, e o par está em `done/`.

- Entregar M4: grupos E/OU/NÃO aninhados, comparação entre campos, contagem/distintos, janela, agrupamento e limiar, com editor JSON alternativo, validação, resumo e campos referenciados servidos pelo backend.
- Exibir metadados/políticas de E2; managed tem leitura completa e cópia custom.
- Salvar árvore em `definition`, sem coexistência com colunas v1; manter modo simples sem conversão automática de snapshots.
- Simular rascunho completo e identificado nos dois contextos; apresentar diagnóstico servido pelo backend.
- Corrigir resumo, busca e diff rascunho/publicado; absorver os itens de `ctx-rules` da `DT-CTX-AUDITORIA-FRONT-RESIDUO-01` (A4, A5, B1, B10, B11, B18, B19) e decidir, no que toca o app, `DT-CTX-RULES-EVAL-FONTE-DESLIGADA-01` e `DT-CTX-UI-ENABLED-VS-VISIBLE-01`.
- No `ctx-matrices`: condição legível dos três modos nos vínculos e no diálogo de vincular, overrides aditivos da E2 com valor efetivo nomeado, simulação no contexto da matriz, escopo com fonte desligada e detalhe do snapshot por entrada.
- Cumprir os requisitos da §9.4 (RF-RUL, RF-MAT e RF-COM), cada um com o contrato de backend que o serve; nenhuma lista de operadores, campos ou fontes no controller, com guarda executável no shell.

**Antes → depois:** controllers, formatters e fragments dos dois apps deixam de supor apenas `field/operator/value`. A UI usa metadados do servidor; atributo, política ou produtor novo não altera controller.

### 4.4 E4 — Extensões de origem com conformidade

**Desdobramento:** ✅ executada em 2026-09-22 — par em [`done/PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md`](PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md), desdobrado em dois PROMPTs irmãos: [`done/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO.md`](PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_COMPOSICAO.md) (E4a — descritor por origem, composição, índice gerado e fachadas, com equivalência byte a byte) e [`done/PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_METADADOS.md`](PROMPT_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS_METADADOS.md) (E4b — natureza e alcance de cada chave, onboarding derivado do descritor, catálogo de tipos v3). TC-MRA-13/14/15 provados: o ensaio de conformidade executa nove consumidores reais contra uma origem sintética numa cópia do produto, o build recusa pacote incompleto antes do deploy, e o golden de 85 registros garante que nenhum mapper mudou de saída. `listRuleAttributes` passou a servir a natureza do valor e quem produz cada chave, que é o que a E3 (RF-RUL-05) consome no picker; o catálogo de tipos deriva a disponibilidade e o texto do descritor, e o arquivo dele só diz quem oferece o quê.

- Reunir leitor/porta, normalização, campos/derivados, probe e descoberta por adaptador; preservar pull, push e produtores internos.
- Derivar `READERS`, `MAPPERS`, `FIELD_LISTS`, `PROBES`, `PUSH_TYPES`, categorias/eventos e informações disponíveis de onboarding. Fachadas atuais podem preservar imports existentes.
- Roadmap continua conteúdo informativo; só descritor implementado habilita origem disponível.
- Extrair AUDITLOG, CF_EVENTS e S4_EVENTS preservando valores, omissões e identidade dos eventos. Correções de enriquecimento são etapa própria, com fixtures.
- Acrescentar metadados de tipo, significado e presença condicional. Chaves compartilhadas incompatíveis não são resolvidas pela ordem dos imports.
- Adaptador sintético exclusivamente na bancada, por arquivos novos: descoberta, catálogo, normalização, probe, simulação e classificação. Hashes dos consumidores e adaptadores anteriores iguais durante o ensaio.
- Incluir consumidores indiretos: exportação, replay, destination check, onboarding, contexto/redação de IA e dado pessoal. Os consumidores de `catalogFields` em `srv/lib/ai/` também devem reconhecer o adaptador novo sem edição. Enumeração esquecida nesses caminhos viola o aceite.

**Antes → depois:** arquivos centrais passam de enumerações particulares a projeções do mesmo conjunto de extensões. Ajustes CF/AuditLog são locais ao adaptador, não mudanças no motor.

### 4.5 E5 — Catálogo compartilhável e adequação dos dados

**Desdobramento:** ✅ executada em 2026-09-23 — par em [`done/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md`](PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md) / [`done/PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO.md`](PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO.md), um PROMPT só: o manifesto em `content/rules-manifest.v1.json` importado da referência como DADO, com as **148 entradas classificadas e zero sem classificação** (42 `equivalent`, 9 `adapted`, 46 `insufficient-data`, 42 `out-of-scope`, 9 `proposal`); `isSystemUser` derivado no Cloud Foundry em três passos; proveniência estruturada em todas as regras vivas; **15** regras do Cloud Foundry portadas para os quatro packs de área, com bump para `1.1.0` e fixtures positivas e negativas; a guarda de paridade pack × manifesto e o `--check` dos derivados no lint (13 → **15** guardas); e a validação de metadados junto da condição, inclusive o campo fora do vocabulário no modo v1. `TC-MRA-16` provado em `TC-CAT-1`: cada fixture avaliada pelo motor real. Fecho em [RESOLVIDA §61](DIVIDA_TECNICA_RESOLVIDA.md); resíduos em [CONSOLIDADA §33](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md).

- Fonte estruturada única: IDs, versões, variantes, predicados, metadados, requisitos de atributos e fixtures. Separar implementado de proposto no catálogo SENTINEL.
- Artefatos versionados para os dois produtos, sem código importado entre repositórios em runtime. Manter operadores; adaptar chaves/valores somente quando dados exigirem e provar equivalência.
- Validar metadados e política junto à condição. `severity.byRole` não é aceito e ignorado: usar variantes explícitas do catálogo, provando cobertura/precedência; ampliação da linguagem de resultado exige decisão se variantes não expressarem a intenção.
- Completar derivados comprovados nos adaptadores existentes. `isSystemUser` em CF é trabalho local e não condiciona a prova de E1.
- Classificar variantes em equivalente, adaptação validada, dados insuficientes ou capacidade fora de escopo. Proposta sem sinal comprovado não vira regra funcional.

Leitores IAS/CPI adicionais são entregas posteriores de adaptador, com ambiente disponível; não são dependências do motor, editor ou prova de extensibilidade. Restrições de conexão continuam na ADR-0029.

---

## 5. Testes

### 5.1 Cenários de aceite do portfólio

| ID | Cenário / setup | Ação | Resultado esperado | Entrega |
|---|---|---|---|---|
| TC-MRA-01 | Mesma definição e atributos; dois produtores | Avaliar mudando identificação da origem | Mesmo resultado do núcleo | E1 |
| TC-MRA-02 | Contrato sintético sem sistema cadastrado | Compilar e avaliar | Resultado correto; dependências transitivas sem CAP/rede/conectores | E1 |
| TC-MRA-03 | `all/any/not`, `valueField`, regex e limites | Casos positivos/negativos/inválidos | Verdades e recusas conforme DSL; erro aponta nó | E1 |
| TC-MRA-04 | Ausência em ramo opcional e `not exists` | Avaliar e explicar | Sem falso diagnóstico de contrato inválido; veredito preservado | E1 |
| TC-MRA-05 | Árvore válida maior que 4000 caracteres | Salvar, simular, publicar | Mesma capacidade nas três superfícies | E1 |
| TC-MRA-06 | Snapshots v1/árvore/agregação existentes | Reexecutar referências | Mesmos resultados; histórico não regravado | E1/E2 |
| TC-MRA-07 | Dois atores, mesma regra/fonte/matriz | Supressão por ator | Atores independentes; repetição do mesmo ator respeita janela | E2 |
| TC-MRA-08 | Override `false`, `0`, lista vazia | Resolver política | Valor explícito não substituído pelo default | E2 |
| TC-MRA-09 | Contagem/distintos, repetição, borda e retomada | Simular/executar com mesmo contexto | Mesmo disparo; contribuição/achado sem duplicação no runtime | E2 |
| TC-MRA-10 | Amostra e execução em matriz | Simular nos dois contextos | Escopo e efeito identificados; zero escrita em estado persistido | E2 |
| TC-MRA-11 | Admin cria árvore, simula, publica e copia pack | Fluxo UI até achado | Definição completa preservada e legível; managed protegido | E3 |
| TC-MRA-12 | Viewer e tenant distinto | API/tela | Escrita recusada e isolamento de dados | E3 |
| TC-MRA-13 | Adaptador novo em pasta de teste | Descobrir, ingerir, listar, simular, classificar | Só artefatos novos; hashes dos consumidores anteriores iguais | E4 |
| TC-MRA-14 | ID duplicado, contrato contraditório ou pacote incompleto | Compor/buildar | Falha nominal antes de disponibilizar origem | E4 |
| TC-MRA-15 | Fixtures dos três adaptadores atuais | Normalizar antes/depois | Saída idêntica, incluindo omissões e identidade | E4 |
| TC-MRA-16 | Variantes com amostras positivas/negativas | Gerar e avaliar artefatos | Equivalência demonstrada ou diferença explícita | E5 |
| TC-MRA-17 | Muitas tuplas distintas na mesma regra/fonte/matriz; parte expirada e parte válida | Rodar o mecanismo real de limpeza e medir linhas antes/depois | Chaves vencidas elegíveis removidas fisicamente; chaves válidas preservadas; repetição sem novos eventos não aumenta o estado | E2 |
| TC-MRA-18 | Chave vencida selecionada para limpeza e rearmada antes da remoção | Intercalar os dois caminhos pela bancada transacional | Estado rearmado preservado; aviso seguinte respeita a janela; mudança de política segue o contrato definido em E2 | E2 |
| TC-MRA-19 | Janela antiga reativada por replay, agregado inativo de matriz desativada e contribuição órfã | Classificar e executar o fecho real, incluindo repetição após interrupção | Janela viva e livro correspondente preservados; estados mortos e órfãos removidos; contagem sem duplicação | E2 |
| TC-MRA-20 | Matriz com regra simples, composta e de agregação vinculadas; overrides de criticidade, aviso, cooldown e supressão | Abrir vínculos, editar override, simular no contexto da matriz | Condição legível nos três modos; coluna Ajuste nomeia campo e valor efetivo; política exibida como override, regra ou default; simulação sem escrita | E3 |
| TC-MRA-21 | Controllers e formatters de `ctx-rules` e `ctx-matrices` | Guarda estrutural do shell varre listas literais de operadores, campos, perfis e tipos de fonte; mutação reintroduz uma lista | Zero listas fora dos modelos servidos; a mutação é acusada nominalmente | E3 |

Os PLANs executáveis expandem esses IDs em casos e mutações. TC-MRA-13 executa consumidores reais e comprova resultados; teste que só lê nomes de arquivo não basta.

### 5.2 Cadeia de observação — da autoria ao achado

| Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|
| Criar/salvar árvore | `POST/PATCH /odata/v4/main/Rules` com `definition`; releitura preserva JSON lógico | Handler e serialização da tela |
| Publicar regra | `POST /odata/v4/main/publishRule` → regra e versão | Construção do snapshot |
| Publicar matriz/ativar no tenant de teste | API de [motor e matrizes](../../api/01_Motor_de_Regras.md) | Snapshot, vínculo e interruptor vivo |
| Ingerir fixture pela bancada | `SELECT ID, normalized FROM mav_context_Events WHERE ID='<evento>';` | Contrato do produtor e executor |
| Classificar | `SELECT event_ID, rule_ID, matrix_ID, status FROM mav_context_Findings WHERE event_ID='<evento>';` | Seleção, avaliação e estado |
| Simular definição/contexto | Resposta identifica amostra, versão, correspondência, limites e política | Composição do simulador |
| Renderizar | `ctx-rules` exibe árvore/resultado/versão; `ctx-findings` exibe achado | Bindings, formatter e artefato buildado |

SQL é alvo de observação no HDI do tenant de teste; os PLANs executáveis conferem nomes físicos gerados antes da sonda. O ensaio não depende de sistema externo. Se E2 alterar envio de aviso, estender até o canal de teste; `Findings.status` não prova entrega.

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Reescrever avaliador comprovado | Regressão semântica | Alterar por requisito faltante e prova diferencial |
| R2 | Conhecimento de origem migrar para controller | Acoplamento | Consumir descritores e exigir TC-MRA-13 |
| R3 | Campo opcional tratado como obrigatório | Regras legítimas recusadas | Separar definição, produtor e diagnóstico da amostra |
| R4 | Extração de adaptador mudar valores | Regras e histórico divergentes | Equivalência primeiro; enriquecimento em etapa própria |
| R5 | Copiar runtime inteiro do SENTINEL | Perda de garantias CTX | Harvest de capacidades/casos, preservando ADRs |
| R6 | Simulação prometer envio | Falsa confiança | Contexto e políticas explícitos; canal observado separadamente |
| R7 | Cardinalidade por atributos herdar isenção do cooldown legado | Acúmulo de estado expirado e custo de manutenção | E2 entrega o ciclo de vida da §3.5.1 e TC-MRA-17/18; revisar `RETENTION_EXEMPT` para a estrutura afetada |
| R8 | Registro gerado faltar no deploy | Fonte só funciona localmente | Check do pacote e prova pelo artefato empacotado |
| R9 | Catálogo funcional confundido com código validado | Regra ineficaz | Maturidade por variante e fixtures |
| R10 | Limpeza apagar janela reativada ou preservar livro órfão | Falso negativo ou contagem incorreta | Preservar o contrato de inatividade/exactly-once; TC-MRA-19 |
| R11 | Custo ou resíduo da implementação divergir da decisão aprovada | Dívida transferida à próxima entrega | Revisão da §3.5.2; classificar por P8/P9 antes de implementar a solução |

---

## 7. Checklist

- [x] `rg -n '^Aceita' docs/architecture/adr/ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md` → 1 hit (aceita em 2026-09-16); contrato vigente só muda com decisão registrada na ADR ou no PLAN da entrega.
- [x] `ls docs/work/done/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md docs/work/done/PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md docs/work/done/PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md docs/work/done/PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md docs/work/done/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md` → os cinco existem, todos `Status: Executado`, cada um com `## 2.` e `## 4.` (medido em 2026-09-25), e cada um precedeu o PROMPT respectivo.
- [x] `rg -n 'TC-MRA-0[12]' test/lib` → hits em `test/lib/test-rule-contrato.js`, que carrega `rule-evaluator.js`, `rule-describe.js` e `aggregate-matcher.js`, limpa e relê `require.cache` (`:86-89`) e afirma a fronteira de `srv/lib/`.
- [x] `rg -n 'TC-MRA-(0[3-9]|10)' test/` → cada ID com ≥ 1 hit: 03 e 04 em `test/lib/test-rule-contrato.js`; 05 em `test/integration/test-rule-contrato-service.js`; 06 e 08 em `test/lib/test-suppression.js`, `test/lib/test-matrices.js` e `test/integration/test-suppression-classifier.js`; 07 em `test/integration/test-suppression-classifier.js`; 09 e 10 em `test/integration/test-simulacao-service.js`.
- [x] Os aceites do editor foram provados sob os nomes da entrega, não sob estes IDs: `TC-MRA-11 = TC-E3-02..11 + 13..15`, `TC-MRA-12 = TC-E3-12` — mapa canônico em [PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md](PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md) §5.1. Conferível por `rg -n 'TC-E3-12' ../mav-context-engine-shell/tools` → ≥ 1 hit. A recusa de escrita é observada por requisição direta, não só pela tela. O descompasso entre os IDs deste checklist e os das suítes está em `DT-CTX-MASTER-ACEITES-SEM-ALVO-01`.
- [x] `rg -n 'TC-MRA-13' test/` → `test/lib/test-adapters-ensaio.js`: o ensaio executa os consumidores reais contra uma origem sintética numa cópia de `srv/`, e o golden de 85 registros prova que nenhum adaptador anterior mudou de saída ([RESOLVIDA §59](DIVIDA_TECNICA_RESOLVIDA.md)).
- [x] `rg -n 'TC-MRA-1[45]' test/` → os dois em `test/lib/test-adapters.js`; o build recusa pacote incompleto ou identidade duplicada antes do deploy, e a saída dos três adaptadores é comparada byte a byte pelo golden.
- [x] O aceite da E5 foi provado sob o nome da entrega, não sob este ID: `TC-MRA-16 = TC-CAT-1` em `test/lib/test-rules-manifest.js` (as fixtures são medidas pelo motor real, cabeçalho `:4-17`). O anexo da E5, [`anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/variantes.md`](../anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/variantes.md), traz a tabela de variantes com as colunas `classe do motivo` e `motivo`.
- [x] Idem para a matriz e a guarda: `TC-MRA-20 = TC-E3-20..27` e `TC-MRA-21 = TC-E3-30/31`. Conferível por `rg -n 'TC-E3-2[0-7]' ../mav-context-engine-shell/tools` → ≥ 1 hit. A guarda da TC-MRA-21 é `tools/check-registros-servidos.js`, com self-test por mutação, encadeada em `check:front` e executada por **`npm run lint`** — o shell não tem script `test`, e o PLAN da E3 registra a divergência desde a redação.
- [x] `rg -n 'CooldownStates|RETENTION_EXEMPT' docs/work/done/PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md` → 31 hits, com a §3.5.1 de ciclo de vida escrita antes do PROMPT; `rg -n 'TC-MRA-1[789]' test/` → 17 e 18 em `test/lib/test-retention.js`, 19 em `test/integration/test-aggregate-flow.js`.
- [x] `rg -n 'Acoplamento|Extensibilidade|Crescimento de estado|Dívida introduzida' docs/work/done/PLAN_CTX_<entrega>.md` → E3 = 4 (seção "Revisão de resíduo") e E5 = 5; E1, E2 e E4 **não** a têm no PLAN, e os três já são imutáveis em `done/`. A revisão dessas três foi escrita em 2026-09-25 por leitura do código final, com evidência `arquivo:linha` e a classificação custo aceito / resíduo preexistente / dívida introduzida por item, em [`anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/revisao-de-residuo-e1-e2-e4.md`](../anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/revisao-de-residuo-e1-e2-e4.md).
- [x] `npm test` (79 suítes, 78 pass, 0 fail, 1 skip), `npm run lint` e `npm run lint:docs` exit 0 no backend; `npm run lint` exit 0 no shell com a bancada em 285 casos — re-medidos em 2026-09-25, no fecho do portfólio. Cada entrega registrou os seus no RELATÓRIO FINAL do PROMPT.
- [x] Cada elo da §5.2 tem o output real registrado — **na porta de runtime do PROMPT** de cada entrega e no marco dela na RESOLVIDA, que é onde a metodologia o guarda ([PROMPT_GUIDE §5.4](../../process/PROMPT_GUIDE.md)); só E1 e E5 têm diretório de anexo, e o que vive lá é evidência de conteúdo, não de runtime. E1: [§53](DIVIDA_TECNICA_RESOLVIDA.md); E2: [§54](DIVIDA_TECNICA_RESOLVIDA.md), oito elos no HANA; E3: [§55](DIVIDA_TECNICA_RESOLVIDA.md), [§62](DIVIDA_TECNICA_RESOLVIDA.md) e [§65](DIVIDA_TECNICA_RESOLVIDA.md); E4: [§59](DIVIDA_TECNICA_RESOLVIDA.md) e [§60](DIVIDA_TECNICA_RESOLVIDA.md); E5: [§61](DIVIDA_TECNICA_RESOLVIDA.md). Todo resíduo entrou em `docs/debt/DIVIDAS_PENDENTES.md` pelo ciclo de DT.

---

## 8. Ordem de execução e agrupamento

| # | PLAN de entrega proposto | Resultado | Depende de | Linhas estimadas de lógica alterada/nova | Dias-pessoa |
|---|---|---|---|---:|---:|
| E1 | [`done/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md`](PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md) | ✅ **executada em 2026-09-16** — contrato e diagnóstico agnósticos servidos; inventário de 50 capacidades com o Portão da E2 | Revisão arquitetural | 400–700 | 4–6 |
| E2 | [`done/PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md`](PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO.md) | ✅ **executada em 2026-09-16** — supressão por atributos com estado próprio e limpeza pela retenção; política efetiva com origem; simulação em dois contextos. 25 casos TC-POL, 12 mutações, oito elos no HANA | E1 | 600–900 | 6–10 |
| E3 | [`PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md`](PLAN_CTX_REGRAS_AUTORIA_COMPLETA.md) | ✅ **executada em 2026-09-24**, nos três PROMPTs irmãos: E3a (contrato, sedes compartilhadas, guarda da TC-MRA-21), E3b (editor M4 completo no `ctx-rules`) e E3c (vínculos, política efetiva, simulação de matriz e detalhe do snapshot no `ctx-matrices`). TC-MRA-20 e TC-MRA-21 provados. Roteiro M1–M6 aprovado pelo operador em 2026-09-24; par arquivado em `done/` | E1/E2 | ~2.200 no detalhamento (o PLAN desdobra em E3a ≈650 · E3b ≈950 · E3c ≈600) | 7–12 |
| E4 | [`done/PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md`](PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md) | ✅ **executada em 2026-09-22** — extensão coesa e conformidade, nos dois PROMPTs irmãos: COMPOSICAO (descritor por origem, composição, índice gerado, fachadas) e METADADOS (natureza e alcance de cada chave, onboarding derivado, catálogo de tipos v3). TC-MRA-13/14/15 provados | E1 | 500–800, além de código realocado | 5–8 |
| E5 | [`done/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md`](PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md) | ✅ **executada em 2026-09-23** — manifesto único importado da referência, toda entrada classificada com motivo, paridade pack × manifesto provada pelo lint, 15 regras do Cloud Foundry portadas e o enriquecimento que as torna portáveis. Duas DTs fechadas; 5 resíduos declarados | E2/E4 | — | — |

**Prioridade:** E1 → E2 → E3. E4 pode avançar após E1 sem ser pré-requisito do editor; E5 fecha integração do conteúdo. Dependência técnica não autoriza delegação de agentes.

**Por que esta decomposição:** E1 reúne linguagem/API; E2, persistência/políticas e simulação; E3, UI; E4, composição/transporte; E5, distribuição/fixtures. Um PLAN por conector esconderia o custo arquitetural e faria frentes reabrirem o motor. Um PROMPT global misturaria regiões de risco. E3 excede o alvo de 700 linhas porque criação/edição/simulação compartilham modelo e controles; se exceder 1200 linhas de lógica, desdobrar por app em E3a (`ctx-rules`) e E3b (`ctx-matrices`), mantendo E1/E2 como contrato e a guarda da TC-MRA-21 na primeira.

Estimativa inicial: **26–43 dias-pessoa** para arquitetura, autoria e recorte comprovado de conteúdo, incluindo documentação e validação com adaptadores existentes. E1+E2, prioridade de motor/aplicação: **10–16 dias-pessoa**. São faixas de planejamento, não prazos garantidos. Novos leitores IAS/CPI, massa de regras sem fixture e correções no emissor não entram nessa conta.

Cada entrega inclui API/requests na mesma janela, baseline, testes/lints, prova runtime e revisão de resíduos da §3.5.2. As decisões de custo são fechadas no respectivo PLAN antes da execução. Nenhum código funcional foi alterado para implementar este master.

---

## 9. Frontend — app UI5

### 9.1 Posicionamento

| Campo | Valor |
|---|---|
| Shell | `mav-context-engine-shell`, apps existentes `ctx-rules` e `ctx-matrices` |
| Justificativa | Único shell do produto; os dois apps já são donos do domínio de regras e matrizes, os dados são por tenant no container HDI e as roles `Viewer`/`Admin` do `MainService` já cobrem leitura, autoria e ativação |
| Público | Administradores e leitores do tenant |
| Serviços | `MainService`, `/odata/v4/main` |
| Roles | `Viewer` para leitura; `Admin` para edição/publicação/simulação conforme guardas atuais |
| Referência | Os próprios apps, standalone e Work Zone; referência funcional em `sentinel-shell/apps/admin_rules` e `admin_matrix`, lida como comportamento, nunca copiada como código |

### 9.2 Escopo dos apps

`ctx-rules`: autoria nos três modos, leitura completa de regra managed, cópia custom, políticas, versões e simulação. `ctx-matrices`: vínculos com política efetiva por entrada, escopo de fontes com afinidade e interruptor, simulação no contexto da matriz e leitura do snapshot por modo.

**Fora de escopo:**

- conexões e onboarding de fontes — vivem em `ctx-sources`/`ctx-onboarding`
- canais e destinatários — vivem em `ctx-notify`
- leitura de achados — vive em `ctx-findings`; a cadeia da §5.2 só a observa

### 9.3 Integração com backend

| Recurso | Tipo | Uso na tela | Estado |
|---|---|---|---|
| `Rules` (CREATE/PATCH com `definition`) | Entidade | Salvar os três modos; a troca de modo grava o estado completo em uma operação | EXISTENTE |
| `RuleVersions` | Entidade | Versões, diff rascunho × publicado, reversão | EXISTENTE |
| `publishRule`, `revertRule`, `copyRule` | Actions | Publicar, reverter, copiar managed para custom | EXISTENTES |
| `dryRunRule` | Action | Simulação por fonte/janela/limite; a E2 acrescenta amostra colada e contexto de matriz | EXISTENTE, estendida na E2 |
| `listRuleAttributes` | Function | ComboBox de atributo com chave, significado, tipo, dado pessoal e presença por adaptador | EXISTENTE; metadados ampliados em E1/E4 |
| Projeção de capacidades da DSL | Function read-only | Operadores, `valueField`, métricas e limites do construtor | NOVA, E1 |
| Validação, resumo legível e campos referenciados | Function read-only | Botão Validar, painel de resumo e lista de atributos referenciados | NOVA, E1 |
| Política efetiva e supressão por atributos | Campos aditivos em `Rules`, `MatrixRules` e snapshot | Painel de política da regra e overrides do vínculo | NOVOS, E2 |
| `RuleMatrices`, `MatrixRules`, `MatrixSources`, `MatrixVersions`, `publishMatrix`, `rollbackMatrix` | Entidades e actions | Vínculos, escopo, versões e publicação da matriz | EXISTENTES |
| `myScopes` | Function | Papéis | EXISTENTE |

E1/E2 atualizam a [API de regras](../../api/01_Motor_de_Regras.md); E3 a referencia sem replicar sua validação como sede autoritativa. Salvar árvore envia `definition` completo sem discretas simultâneas; não limpar campos em requisições independentes. Action legada permanece compatível; CREATE/PATCH da entidade fornecem a superfície para o estado completo.

### 9.4 Requisitos funcionais — referência SENTINEL, estado atual e contrato

A referência é lida como comportamento. O SENTINEL valida, resume, extrai campos e simula no navegador, com o catálogo de campos num JSON estático do app (`admin_rules/model/ruleDefinitionMeta.json`: 78 campos, 11 perfis por conector, 15 operadores). O CTX entrega a mesma experiência com o servidor como sede: catálogo, capacidades, validação, resumo e simulação são servidos e a tela só apresenta. Todos os requisitos pertencem à E3; a coluna de contrato diz de qual entrega a tela depende, e requisito cujo contrato a E1/E2 não entregou não entra na E3.

#### `ctx-rules`

| ID | Requisito | Referência SENTINEL | Hoje no CTX | Contrato que serve |
|---|---|---|---|---|
| RF-RUL-01 | Lista com colunas modo, condição legível, criticidade, tipo de conector, aviso, supressão, versão, estado e avaliação; filtros por modo, criticidade, origem, estado, tipo de conector e aviso; ordenação por coluna | `RulesList`: filtros por classe, criticidade, tipo `event`/`aggregate` e aviso; ordenação por coluna | Filtros por criticidade, origem, estado e avaliação; sem modo nem aviso | `Rules` com os campos da E2 |
| RF-RUL-02 | Condição legível nos três modos em lista, página, versões, diálogo de publicação e vínculos: árvore como grupos aninhados indentados, agregação como métrica do grupo na janela contra o limiar | `generateRuleSummary` no navegador | `formatter.conditionText` devolve vazio quando não há `field`; as regras do pack em árvore aparecem sem condição | Resumo servido pela E1; o formatter só formata a estrutura recebida |
| RF-RUL-03 | Construtor nos três modos: simples congelado; composto com grupos `all`/`any`/`not` aninhados até o limite servido, folha com `value`, lista para `in`/`notIn` ou `valueField` nos operadores que o servidor autoriza; agregação com janela, grupo, métrica, campo distinto e limiar | `RuleBuilder`: um grupo `all`/`any` plano, 15 operadores em lista literal, formulário de agregação; sem `not`, sem aninhamento, sem `valueField` | Só `field/operator/value` do v1 | Projeção de capacidades da DSL (E1) com operadores, `valueField`, métricas e limites |
| RF-RUL-04 | Editor JSON alternativo com pretty-print, diff original × atual e botão Validar que devolve o caminho do nó em erro; a troca construtor ↔ JSON preserva o conteúdo | `sbEditorMode`, `btnShowDiff`, `btnPrettyPrint`, `btnValidateDsl` | Não existe | Validação da E1; `rule_definition_invalid` já nomeia o nó |
| RF-RUL-05 | Atributo escolhido em ComboBox do catálogo servido, com chave, significado, tipo, exemplos, dado pessoal e presença por adaptador como filtro opcional; digitação livre continua aceita e o servidor diagnostica | `ruleDefinitionMeta.json` estático com perfis por conector | Campo de texto livre com popover de ajuda; `listRuleAttributes` não é chamado | `listRuleAttributes` com os metadados da E1/E4; nenhum JSON de campos no app |
| RF-RUL-06 | Painel de campos referenciados e resumo legível atualizados a cada alteração | `extractReferencedFields` e `generateRuleSummary` no navegador | Não existe | Function read-only da E1 |
| RF-RUL-07 | Painel de política: criticidade, aviso, cooldown com unidade explícita, chave de supressão por atributos escolhida do catálogo e os demais campos que a E2 entregar; `false`, `0` e lista vazia aparecem como escolha explícita, distinta de "não definido" | `notify`, `notifyChannel`, `dedupCooldownSec`, `dedupKeyFields`, `bucket`, `classId` | Criticidade, cooldown em minutos e aviso | Campos aditivos da E2; nenhum campo sem backend |
| RF-RUL-08 | Simulação em dois contextos: amostra colada com um ou mais eventos normalizados em JSON, e execução por fonte, janela e limite; resultado com avaliados, casados, veredito, política simulada, truncamento sinalizado, explicação por nó e atributos avaliados do evento escolhido | `DryRunSection` com payload colado; diálogo de atributos avaliados em `audit_findings` | Fonte, janela, limite e amostra de casados; sem amostra colada, explicação ou política | `dryRunRule` estendido na E2; diagnóstico opcional da E1 |
| RF-RUL-09 | Regra managed com árvore, agregação e política completas em leitura; edição bloqueada com o motivo; cópia custom preserva a definição inteira | — | Managed protegida, árvore invisível | `Rules` e `copyRule` |
| RF-RUL-10 | Versões com resumo por modo, diff rascunho × publicado nos três modos e reversão com confirmação | Histórico de versões da matriz; diff só da definição | Resumo v1; diff compara `field/operator/value` | `RuleVersions.definition` e `revertRule` |
| RF-RUL-11 | Matrizes vinculadas na página da regra mostram a política efetiva por vínculo, marcando override, regra ou default; vincular continua no `ctx-matrices` | `admin_rules` vincula matriz com overrides a partir da regra | Estado, ativa, habilitada e efeito | `MatrixRules` com os campos da E2 |
| RF-RUL-12 | Diagnóstico de afinidade preservado e fonte desligada explicada | — | `DT-CTX-RULES-EVAL-FONTE-DESLIGADA-01` fechada em 2026-09-24 ([RESOLVIDA §65](DIVIDA_TECNICA_RESOLVIDA.md)) | Interruptor da fonte já lido pelo app |

#### `ctx-matrices`

| ID | Requisito | Referência SENTINEL | Hoje no CTX | Contrato que serve |
|---|---|---|---|---|
| RF-MAT-01 | Tabela de vínculos com condição legível nos três modos, modo e tipo de conector da regra | `MatrixObjectPage`: classe e tipo da regra | `_ruleCondition` monta `field operator value`; árvore aparece vazia (`MatrixObjectPage.controller.js:375`) | Resumo servido pela E1 |
| RF-MAT-02 | Diálogo de vincular com colunas modo, condição, criticidade, tipo de conector e publicada; filtro por modo e tipo de conector | `LinkRulesDialog`: classe, criticidade, tipo | Condição vazia para árvore (`MatrixObjectPage.controller.js:457`) | Resumo servido pela E1 |
| RF-MAT-03 | Overrides do vínculo: criticidade, aviso e cooldown existentes mais os aditivos da E2, com "usar valor da regra" explícito em cada campo e o valor efetivo ao lado | `EditBindingDialog`: criticidade, bucket, aviso, canal, cooldown em segundos e chave de supressão | Criticidade, aviso, cooldown e ordem | `MatrixRules` com os campos da E2 |
| RF-MAT-04 | Coluna Ajuste nomeia os campos ajustados e o valor efetivo | Uma coluna por override | `_overridesText` só distingue "Ajustada aqui" de "Como na regra" | Mesmo modelo |
| RF-MAT-05 | Simulação no contexto da matriz: fonte do escopo, janela e limite; resultado por regra com casados, avisos que seriam suprimidos, política efetiva e primeira correspondência quando `firstMatchWins`; zero escrita | Não existe | Não existe | `dryRunRule` no contexto de matriz (E2) |
| RF-MAT-06 | Escopo mostra fonte desligada com estado próprio e explica a afinidade regra × tipo de fonte por entrada | — | `_sourceEnabled` calculado e não lido (`MatrixObjectPage.controller.js:854`) | `MatrixSources` e interruptor da fonte |
| RF-MAT-07 | Detalhe da versão lista as entradas do snapshot com modo, condição legível e política efetiva; hash preservado | Histórico de versões | Lista de versões com hash e rollback | `MatrixVersions.snapshotRules` |

#### Comuns aos dois apps

| ID | Requisito | Referência SENTINEL | Hoje no CTX | Contrato que serve |
|---|---|---|---|---|
| RF-COM-01 | Nenhuma lista literal de operadores, campos, perfis ou tipos de fonte em controller ou formatter: operadores e limites vêm da projeção da DSL, atributos do catálogo, fontes de `MatrixSources`; guarda executável no shell acusa a reincidência (TC-MRA-21) | `RuleBuilder` e `ruleDefinitionMeta.json` são o contra-exemplo | `formatter.OPERATORS` lista os seis do v1 | Projeção da DSL e catálogo |
| RF-COM-02 | Nenhuma avaliação no navegador: o formatter só formata o que o servidor entrega | `evaluateCondition` e `simulateAggregate` no navegador são o contra-exemplo | Sem avaliação no cliente | `dryRunRule` |
| RF-COM-03 | Toda chave de texto nos bundles pt e en dos dois apps; sem texto fixo em XML ou JS | — | Padrão vigente | — |
| RF-COM-04 | Rebuild de `dist/` e prova em standalone e Work Zone para os dois apps | — | Padrão vigente | — |

### 9.5 UX

```text
ctx-rules
Regra / versão / rascunho                     [Copiar] [Salvar] [Publicar]
Modo: Simples | Condições compostas | Agregação      Editor: Construtor | JSON
Condição: TODAS
  atributo ▾  operador ▾  valor ou outro atributo
  QUALQUER ...                                [+ condição] [+ grupo] [NÃO]
Agregação: janela | grupo | contar/distintos | limiar
Resumo legível · Campos referenciados · [Validar] [Diff]
Política: criticidade | aviso | cooldown (unidade) | supressão por atributos
Simulação: amostra colada | fonte/janela/limite | [Simular]
Resultado: avaliados | casados | política | truncamento | explicação por nó
```

```text
ctx-matrices
Matriz / versão / rascunho                    [Publicar] [Simular na matriz]
Vínculos: regra | modo | condição | criticidade | aviso | ajuste | ordem
  [Vincular] [Editar vínculo: override crit | aviso | cooldown | supressão]
Escopo: fonte | tipo | ligada/desligada | afinidade das entradas | ordem
Simulação: fonte do escopo | período/limite | [Simular]
Resultado por regra: casados | suprimidos | política efetiva | 1ª correspondência
```

Afinidade é contexto operacional opcional; não escolhe um editor por origem. Atributos apresentados por significado/contrato. Amostra vazia, atributo ausente e predicado falso têm explicações distintas.

### 9.6 Fluxo inicial do usuário

`ctx-rules`:

1. Carregar papéis, catálogo de atributos e capacidades da DSL; falha em qualquer um mantém a escrita desabilitada e explica o motivo.
2. Ler regra, versões e modo real; managed abre completo e protegido.
3. Editar rascunho no construtor ou no JSON, validar, simular conteúdo identificado e revisar o diff da versão publicada.
4. Salvar/publicar; ativação continua na matriz.

`ctx-matrices`:

1. Carregar papéis, matriz, vínculos com condição legível e política efetiva, escopo com o interruptor das fontes.
2. Vincular, ajustar override com o valor efetivo visível, ordenar.
3. Simular no contexto da matriz sobre uma fonte do escopo; nada é gravado.
4. Publicar; a versão lista as entradas do snapshot por modo e política.

### 9.7 Regras de negócio e permissões por role

| Role | Pode ver | Pode executar | Restrições |
|---|---|---|---|
| Viewer | Definição, política, versões, vínculos e escopo autorizados | Leitura e navegação | Backend recusa escrita e ações Admin; ação sem permissão oculta ou desabilitada com o papel que falta no tooltip, conforme a decisão da `DT-CTX-UI-ENABLED-VS-VISIBLE-01` |
| Admin | Conteúdo autorizado do tenant | Editar custom, copiar, validar, simular, publicar, reverter; vincular, ajustar override, ordenar, publicar matriz | Managed imutável; conflito 409 não substitui rascunho silenciosamente; troca de modo é explícita |

Papéis vêm de `myScopes()` e do mecanismo compartilhado; o default seguro é somente leitura. UI não substitui guardas server-side. Preservar os fluxos de afinidade validados e acrescentar regressões.

### 9.8 Arquivos e integração no shell

A modificar em `apps/ctx-rules/webapp/`: `controller/RulesList.controller.js`, `controller/RuleObjectPage.controller.js`, `model/formatter.js`, `model/backend.js`, `view/RulesList.view.xml`, `view/RuleObjectPage.view.xml`, `view/fragments/CreateRuleDialog.fragment.xml`, `view/fragments/DryRunSection.fragment.xml`, `view/fragments/PublishRuleDialog.fragment.xml` e os bundles `i18n/`. A criar nesse app: fragments do construtor composto, do bloco de agregação, do editor JSON com diff e do painel de política, mais o modelo de árvore, todos nomeados no PLAN E3.

A modificar em `apps/ctx-matrices/webapp/`: `controller/MatrixObjectPage.controller.js`, `service/Backend.js`, `view/MatrixObjectPage.view.xml`, `view/fragments/EditBindingDialog.fragment.xml`, `view/fragments/LinkRulesDialog.fragment.xml` e os bundles `i18n/`. A criar: fragment de simulação no contexto da matriz e de detalhe do snapshot.

A criar em `tools/` do shell: a guarda da TC-MRA-21, no molde de `check-paging-callsites.js`, com self-test por mutação e entrada na cadeia `check:front` — o shell não tem script `test`, e a suíte dele é `npm run lint`.

Rotas, tiles e datasources existentes são as entradas; nenhum app novo. A entrega inclui o rebuild de `dist/` dos dois apps e a prova no standalone e no Work Zone.

### 9.9 Verificação do frontend

- [x] `rg -n 'listRuleAttributes' apps/ctx-rules/webapp apps/ctx-matrices/webapp` → 1 arquivo por app; `rg -n '"EQ", "NE"|ruleDefinitionMeta' apps/ctx-rules/webapp apps/ctx-matrices/webapp` → 0 hits fora de `dist/`; `check-registros-servidos` OK na cadeia (medido em 2026-09-25).
- [x] Três modos com criação, leitura, edição, cancelamento, cópia, validação, resumo, diff e simulação coerentes no `ctx-rules` (TC-MRA-11 = TC-E3-02..11 + 13..15, E3b; juízo do operador em 2026-09-23).
- [x] Vínculo de regra em árvore e de agregação mostra condição, modo e política efetiva no `ctx-matrices`; simulação de matriz sem escrita (TC-MRA-20 = TC-E3-20..27 e TC-E3-49, E3c; juízo do operador em 2026-09-24).
- [x] Managed/Viewer protegidos também por requisição direta (TC-MRA-12 = TC-E3-12, com a recusa observada pelo `PATCH` direto).
- [x] `dist/` rebuildado e artefato validado no standalone (artefato do app-host conferido contra `dist/` por sha256 em cada deploy) e no Work Zone — **o operador registrou em 2026-09-25 que os mesmos testes feitos no launchpad foram feitos no Work Zone**.
- [x] B1–B8 e demais casos de afinidade aplicáveis cobertos; `DT-CTX-RULES-EVAL-FONTE-DESLIGADA-01` fechada nas duas metades — a (a) pela E3a em 2026-09-17, a (b) pela E3c em 2026-09-24, com a coluna de estado do escopo mostrando o pior dos dois estados e o `TC-E3-25` discriminando.
- [x] Toda chave nova presente nos bundles pt e en dos dois apps — guarda `check-i18n` verde na cadeia do shell (paridade pt/en, órfãs e chaves lidas sem valor).
