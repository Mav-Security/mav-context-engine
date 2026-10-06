# Análise — reaproveitamento do catálogo de regras do SENTINEL no CTX

Comparação do código e do catálogo presentes nos checkouts em 2026-09-16, com lacunas reproduzidas, proposta de adequação e estimativa de esforço.

## 1. Parecer

A adequação separa **motor/aplicação**, **autoria**, **adaptadores de dados** e **conteúdo**. O núcleo já é agnóstico de origem e comporta árvores `all`/`any`/`not`, quinze operadores, comparação entre campos e agregações `count`/`distinctCount`. A prioridade é completar políticas, simulação e autoria, com as dependências protegidas por contrato; enriquecimento ausente é trabalho do produtor, não justificativa para inserir conhecimento de conector no avaliador.

O CTX, porém, **não consegue importar indiscriminadamente o catálogo e garantir o mesmo resultado**. Compartilhar o dialeto não garante compartilhar os dados, a política de ausência, a severidade, o agrupamento ou a supressão de notificações. A interface atual expõe somente o modo simples, enquanto o backend já executa definições mais expressivas.

A recomendação arquitetural e a sequência de adequação estão no [PLAN master do motor agnóstico](../../done/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md). A fonte versionada de conteúdo alimenta artefatos dos dois produtos mediante mapeamentos explícitos e provas de equivalência; esses mapeamentos não vivem no motor. O vocabulário pode crescer conforme a [ADR-0034](../../../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md).

Esta entrega contém análise e registros documentais. Não altera o motor, os conectores, os packs instalados nem o ambiente.

## 2. O que já existe

| Capacidade | SENTINEL | CTX atual | Consequência |
|---|---|---|---|
| Condições compostas | `all`, `any`, `not` | Implementadas | Reutilizar o avaliador atual |
| Operadores de árvore | 15 operadores | Os mesmos 15 | O catálogo não exige, em geral, uma linguagem nova |
| Comparação entre campos | `valueField` | Implementada para seis operadores | Autoatribuição de acesso já é expressável |
| Agregação | Contagem, distintos, janela e grupo | Implementados, inclusive persistência e controle de contribuição | Conferir semântica e escopo; não reconstruir a contagem |
| Validação estrutural | Há validador de interface; o backend não oferece a mesma guarda para toda regra de evento | Compilação e validação de árvore na escrita/publicação | O CTX tem salvaguardas que devem ser preservadas |
| Superfície de dados | Campos achatados e enriquecimentos por conector | Vocabulário fechado: AUDITLOG 26, CF_EVENTS 13, S4_EVENTS 7; união de 40 chaves | Expandir contratos nos adaptadores; consumir o catálogo genericamente |
| Editor | Construtor de árvore e agregação | Formulário `field`/`operator`/`value` | A frente M4 continua necessária |
| Simulação | Validador local sobre amostras fornecidas | Backend simula árvores/agregações; rascunho da tela envia somente forma simples | Alinhar autoria, amostra e explicação ao runtime |
| Conteúdo AuditLog | Catálogo e seed | Quatro packs atuais: 45 entradas, 40 chaves/definições distintas | Há uma base concreta já portada |

Os quatro packs têm 13 regras de identidade, 17 de segurança, 7 de conformidade e 8 de plataforma. Cinco entradas repetem definições entre áreas. O antigo corpus de 32 regras está depreciado e não deve ser somado a essas 45 entradas.

Fontes neste repositório: [avaliador CTX](../../../../srv/lib/rule-evaluator.js), [agregador](../../../../srv/lib/aggregate-matcher.js), [classificador](../../../../srv/lib/classifier.js), [normalizador](../../../../srv/connectors/normalize.js), [catálogo de atributos](../../../../srv/lib/rule-attributes.js) e [roteiro, frente M4](../../../ROTEIRO_IMPLEMENTACAO.md). Nos checkouts irmãos, a partir da pasta-mãe: `mav-context-engine-shell/apps/ctx-rules/webapp/controller/RuleObjectPage.controller.js` e `sentinel/docs/rule-classifier/rules-engine/01-rule-definition-dsl.md`.

## 3. Medição do catálogo

O instrumento [medir.cjs](medir.cjs) percorreu os arquivos dos cinco conectores no catálogo do SENTINEL. Foram encontrados **132 blocos JSON estritos com definição `when`**, distribuídos por regras-base, variantes e propostas. Payloads de exemplo, textos sem definição, o documento separado de candidatos e quatro blocos que não são JSON estrito ficaram fora da contagem de definições.

| Conector do catálogo | Blocos com definição | Compilam sem renomear campos | Compilam após renomeação candidata | Compilam e todos os campos pertencem ao mapper correspondente |
|---|---:|---:|---:|---:|
| AUDITLOG | 60 | 0 | 45 | 45 |
| CF_EVENTS | 33 | 14 | 28 | 5 |
| IAS_CHANGELOG | 7 | 0 | 0 | 0 — mapper ausente |
| CPI | 9 | 0 | 0 | 0 — mapper ausente |
| S4_PRIVATE | 23 | 1 | 1 | 0 — fonte fora do portfólio CTX |

**Esses números medem compatibilidade estrutural de blocos, não cobertura funcional de regras.** Um mesmo documento contém variantes; alguns blocos dependem de dados ainda não comprovados na origem. Renomear `crudTypeResolved` para `crudType`, por exemplo, não prova equivalência de valores. A última coluna também não verifica os domínios de categoria/evento, a presença do campo em um evento específico nem os metadados ignorados pelo compilador. O bloco S4 que compila ilustra justamente essa limitação.

O [inventário](inventario.json) registra definição, campos, erro de compilação, renomeações candidatas e hashes dos documentos lidos. O mapeamento é instrumento de levantamento, não um adaptador aprovado para produção.

## 4. Lacunas comprovadas e implicações

### 4.1. A interface não representa o contrato já executado pelo servidor

O `onSave` exige `field` e um dos seis operadores simples; a simulação de rascunho constrói somente esse formato. Não há editor para `when`, `valueField`, `aggregate.groupBy`, `distinctField`, janela e limiar. Regras managed têm restrições próprias de edição, e o servidor protege a action simples contra conversão indevida; isso não substitui uma superfície de leitura, cópia, edição e simulação de árvores.

Adequação: entregar M4, com visualização legível de regras managed, edição de cópias custom, manutenção dos modos legados e publicação sem perder a definição. Absorver os itens pertinentes da `DT-CTX-AUDITORIA-FRONT-RESIDUO-01` e a decisão já registrada em `DT-DRYRUN-CONNECTOR-AFFINITY-1`.

### 4.2. Conformidade do produtor e cobertura dos dados

O servidor passa a união de campos dos mappers para `compile`. Essa união contém `isSystemUser` por causa de AUDITLOG; o mapper CF não produz esse campo.

**Sonda reproduzida:** a regra-base `ACCESS_PRINCIPAL_GRANT/CF_EVENTS`, aplicada a uma concessão de Space Manager por ator humano sintético, compila no CTX. O SENTINEL deriva `isSystemUser=false` e encontra correspondência; o CTX omite o campo e não encontra correspondência. Resultado registrado em [sondas.json](sondas.json).

Isso não prova incidente em produção nem defeito do comparador: o CTX retorna o resultado esperado para a ausência desse atributo. A sonda localiza o enriquecimento que falta para a equivalência pretendida e demonstra que compilar não prova cobertura de dados. O acompanhamento `DT-CTX-VOCABULARIO-POR-CONECTOR-01` trata dessa conformidade e do diagnóstico; não exige acoplar o motor à fonte.

Adequação: contrato declarado do produtor, fixtures de normalização/derivados e diagnóstico contextual na simulação/importação. A linguagem valida referências ao vocabulário injetado, independentemente da origem. Ausência em ramo opcional ou `not exists` pode ser intencional; não equivale a regra inválida. Afinidade permanece seleção operacional na aplicação.

### 4.3. Faltam campos e alguns nomes semelhantes têm significados diferentes

| Área | Exemplos encontrados | Trabalho necessário |
|---|---|---|
| AuditLog | Nome de role collection, origem da identidade, `als_service_id` | Projetar campos normalizados e mapear também agrupamentos e distintos |
| IdP | `idpHasIasTenant`, `idpOriginKey`, `idpAddShadowUser`, `idpWasActive`, `idpWasDefault`, `idpMetadataChanged`, `idpOidcConfigChanged` | Comprovar sinal, definir derivados e variantes suportadas |
| CF | `isSystemUser`, `routeDomainName`, manifest e IDs de instância em `data.request.*` | Enriquecimento próprio de CF e extração estruturada dos campos necessários |
| IAS | `resourceType`, `action`, `attributeName`, `attributeValue`, `userId` | Leitor e normalização de IAS_CHANGELOG |
| CPI | `integrationFlowName`, `status`, além dos campos de agrupamento/diagnóstico | Leitor CPI_MPL e normalização, com mapeamento explícito do nome do conector |

`cfData` conter todo o detalhe como texto JSON não torna uma igualdade sobre `data.request.service_instance_guid` equivalente a um `contains`: seriam predicados diferentes.

**Outra sonda reproduzida:** AuditLog com `message.object.type="DELETE"` e sem `crudType` explícito produz `crudTypeResolved="DELETE"` no SENTINEL, por heurística. No CTX, `crudType` fica ausente. Uma comparação com `DELETE` retorna resultados diferentes. Isso exige revisar equivalência campo a campo, não copiar aliases.

Fontes: `sentinel/srv/lib/record-preprocess.js` no checkout irmão e [normalização CTX](../../../../srv/connectors/normalize.js).

### 4.4. O catálogo funcional do SENTINEL é mais amplo que sua implementação

O catálogo também contém propostas e requisitos condicionais. Em `AUTH_IDP_UPDATE`, a própria documentação informa que variantes dependem de derivados e validação de diferenças entre valores antigos e novos. Certas operações observadas não fornecem esse sinal. Acrescentar um campo que sempre retorna falso não implementaria a detecção.

Outro exemplo é `severity.byRole` em `ACCESS_PRINCIPAL_GRANT/CF_EVENTS`: o bloco está no documento, mas não é lógica executada pelos avaliadores inspecionados. O próprio catálogo orienta instanciar variantes por papel quando o motor não oferece essa função. Importar o JSON e ignorar `severity` preservaria apenas parte da intenção.

O futuro manifesto compartilhado precisa distinguir **executável e validado**, **executável com evidência pendente**, **proposta** e **não aplicável ao produto**. O seed de 56 registros e os documentos não são intercambiáveis como fonte pronta de produção.

Fontes no checkout irmão: `sentinel/docs/rule-classifier/rules-catalog/ACCESS/AUTH_IDP_UPDATE/AUDITLOG.md`, `sentinel/docs/rule-classifier/rules-catalog/ACCESS/ACCESS_PRINCIPAL_GRANT/CF_EVENTS.md` e `sentinel/srv/lib/rule-evaluator.js`.

### 4.5. Detectar o mesmo evento não garante os mesmos alertas

O SENTINEL possui `classId`, `bucket`, criticidade por catálogo, canal e `dedupKeyFields`, inclusive overrides de vínculo. O CTX possui outro contrato de criticidade, canal na matriz e cooldown por regra/fonte/matriz.

Exemplo: uma regra do SENTINEL pode separar a supressão por ator ou objeto usando `dedupKeyFields`. No CTX, dois atores diferentes na mesma fonte, matriz e regra compartilham a janela; o segundo achado pode ficar `SUPPRESSED`. O achado permanece registrado, mas a política de aviso difere. Converter segundos em minutos também exige uma política quando não houver representação exata.

Há divergências deliberadas na DSL: `neq` com campo ausente retorna verdadeiro no SENTINEL e falso no CTX. A terceira sonda confirma isso. Devem ser mantidas as proteções do CTX; regras que dependam de outra intenção precisam de adaptação explícita e testes. Conferir também janelas, grupos, ordem/primeira correspondência e escopo de fontes na agregação; a existência de `count` não prova equivalência de toda a execução.

Fontes: `sentinel/db/schema.cds` e `sentinel/srv/classification/classification-worker.js` no checkout irmão; [schema CTX](../../../../db/schema.cds) e [classificador CTX](../../../../srv/lib/classifier.js).

### 4.6. Há fontes ainda não implementadas e uma exclusão arquitetural

Os mappers atuais são AUDITLOG, CF_EVENTS e S4_EVENTS. IAS_CHANGELOG e CPI_MPL estão planejados no [catálogo de tipos](../../../../srv/catalog/system-types.v1.json); IAS_AUDITLOG é outra fonte e não substitui automaticamente IAS_CHANGELOG. Selecionar um tipo planejado na regra não entrega sua ingestão.

O SENTINEL já possui leitor `S4_PRIVATE`, com contrato de extração de auditoria e alterações de S/4. O CTX recebe eventos de negócio por S4_EVENTS; esse fluxo não fornece automaticamente `changeInd`, `oldValue`, `newValue`, `sourceTable` e demais campos usados pelo catálogo privado.

A [ADR-0029](../../../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) exclui expressamente `S4_PRIVATE` e proíbe Cloud Connector. Portanto, **reaproveitar todo o catálogo S4 privado não é uma etapa ordinária de ampliação do motor**. Um contrato de emissão outbound via Event Mesh dependeria de comprovação e trabalho no emissor; reutilizar o leitor por túnel exigiria reavaliar a decisão arquitetural. Nenhuma dessas alterações está presumida nesta estimativa.

O roteiro registra indisponibilidade de licença CPI no ambiente de teste à época da decisão. A disponibilidade atual não foi consultada; deve ser confirmada antes de prometer validação ponta a ponta desse conector.

## 5. Adequação por responsabilidade

A sequência e os aceites estão no [PLAN master](../../done/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md), em planejamento:

1. **Motor e contrato de aplicação:** preservar o avaliador agnóstico, completar diagnóstico e alinhar validação/autoria/simulação; capacidades e limites servidos por metadados.
2. **Políticas genéricas:** classificação, severidade, supressão por atributos e contexto de simulação. Não dependem da implementação de um conector particular.
3. **Autoria completa:** editor de árvore/agregação, políticas, leitura de managed e rascunho completo na simulação.
4. **Adaptadores extensíveis:** reunir transporte, normalização, derivados, catálogo e descoberta; gerar os registros consumidores e provar extensão por arquivos novos.
5. **Conteúdo compartilhável:** fonte única, variantes, mapeamentos e fixtures. Enriquecimentos faltantes são entregas locais de adaptador, conforme o contrato do dado.

Um novo formato pode reutilizar transporte e precisar apenas de normalização/derivados e declaração. Uma nova API também requer leitor e tratamento de seu protocolo dentro do adaptador. Nenhum desses casos autoriza ramificações por fonte no núcleo.

O histórico normalizado não ganha informação retroativamente. Reavaliação histórica exige replay que preserve identidade, deduplicação e trilha conforme ADR-0034; migração geral do histórico não integra o escopo.

## 6. Esforço por responsabilidade

A estimativa vigente é a do [master, seção 8](../../done/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md#8-ordem-de-execução-e-agrupamento): **10–16 dias-pessoa** para contrato/políticas/simulação do motor e aplicação; **26–43 dias-pessoa** para o portfólio com autoria, extensão e um recorte comprovado de conteúdo. Inclui testes e documentação; são faixas de planejamento, não cronograma garantido.

Novos leitores IAS/CPI e validações em seus ambientes são entregas posteriores de integração, não dependências para construir o motor. Disponibilidade de fonte e maturidade das amostras determinam cobertura dessa fonte, não a capacidade arquitetural do núcleo.

## 7. Decisões propostas para revisão

| Elemento | Proposta |
|---|---|
| Fronteira do motor | Compilar e avaliar contratos sem conhecer produtores; seleção operacional fica na aplicação |
| Validação | Distinguir linguagem/vocabulário, conformidade do produtor e diagnóstico dos dados da amostra |
| Extensibilidade | Adaptador coeso, registros derivados e prova de adição sem editar consumidores |
| Políticas e simulação | Resolver comportamentos genericamente e mostrar o contexto realmente simulado |
| Conteúdo comum | IDs/versionamento e variantes compartilhados; mapeamento fora do motor, com equivalência comprovada |
| Integrações | Fontes adicionais seguem o contrato de extensão e os regimes arquiteturais vigentes |

A proposta não altera regras nem fecha dívidas por documentação. B1–B3 permanecem confirmados; o resíduo da afinidade continua nos registries.

## 8. Evidência e limites desta análise

Executados localmente, todos com exit 0:

```text
node test/lib/test-rule-dsl.js
node test/lib/test-rule-vocabulario.js
node test/lib/test-aggregate-matcher.js
node docs/work/anexos/ANALISE_CTX_CATALOGO_SENTINEL/medir.cjs
```

As três suítes focadas passaram. O instrumento reproduziu as três divergências descritas; seus asserts documentam o comportamento desta medição e não devem virar expectativa permanente após uma adequação. As sondas são sintéticas, sem rede, HANA ou consulta ao tenant. Não foi executada prova diferencial de todas as variantes nem validada a disponibilidade atual dos sistemas externos.

**Validação informada pelo operador em 2026-09-16:** B1, B2 e B3 concluídos com sucesso. Permanecem pendentes B4–B8, com a exceção de arquivamento já documentada para B5, e a conferência HTTP 403 da regra managed. O par de afinidade permanece aberto; essa confirmação parcial não resolve a decisão de dry-run.

