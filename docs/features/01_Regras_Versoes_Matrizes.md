# Regras, versões e matrizes

Como o produto define O QUE monitorar: regras de catálogo com versões imutáveis, ativadas exclusivamente através de matrizes publicadas e ativas.

## Status

| Campo | Valor |
|---|---|
| Capacidade | Catálogo de regras, versionamento e matrizes como unidade de ativação |
| Entregue por | F2 ([PLAN_CTX_MODELO_MOTOR](../work/done/PLAN_CTX_MODELO_MOTOR.md)) + revisão de arquitetura ([PLAN_CTX_MATRIZES](../work/done/PLAN_CTX_MATRIZES.md), [ADR-0024](../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md)) |
| Docs técnicos | [api/01_Motor_de_Regras.md](../api/01_Motor_de_Regras.md) |
| Status | Atual |

## O que é e para quem

O tenant descreve o que quer vigiar nos seus registros de auditoria como **regras** (condições sobre eventos) e agrupa essas regras em **matrizes** — cada matriz com seu público de notificação e seu relatório. É o administrador de segurança/compliance do cliente quem monta e ativa; o motor de varredura só executa o que uma matriz publicada e ativa mandar.

A separação regra × matriz resolve a dor de "editei uma condição e mudei o monitoramento em produção sem perceber": edição nunca tem efeito imediato — só publicação tem.

## Conceitos e vocabulário

- **Regra** — definição de monitoramento no catálogo do tenant. Sozinha, não detecta nada: só é avaliada quando vinculada a uma matriz publicada e ativa.
- **Fonte de dados da regra** — o tipo de sistema que aquela regra lê (Audit Log do BTP, eventos do Cloud Foundry…). A condição é escrita sobre o vocabulário daquele conector, então a regra diz a qual deles pertence; deixar em branco significa "qualquer fonte".
- **Versão publicada (da regra)** — snapshot congelado do conteúdo da regra; publicar congela, editar cria rascunho novo.
- **Matriz** — a unidade de ativação: conjunto de regras + fontes + destinatários de notificação. É ela que se publica e se ativa. A matriz é a **área** (gestão de acessos, segurança, conformidade) e pode reunir, ao mesmo tempo, as variantes da mesma detecção para fontes diferentes.
- **Versão da matriz** — snapshot congelado da composição da matriz no momento da publicação.
- **Dormente** — matriz que nunca foi publicada: não avalia nada, nem em rascunho.

## Caminho feliz

1. O administrador cria regras no catálogo (condição sobre campo/operador/valor, criticidade, política de notificação).
2. Monta uma matriz: escolhe as regras, as fontes que ela observa e os destinatários.
3. **Publica** a matriz — o conteúdo é congelado numa versão numerada.
4. **Ativa** a matriz — só então o motor passa a avaliá-la nas varreduras.
5. Ajustes posteriores acontecem em rascunho, sem afetar o que roda; nova publicação gera nova versão e o motor passa a usar a mais recente publicada.

## Estados e transições

| Estado | Significado | O que provoca |
|---|---|---|
| Dormente (sem versão publicada) | Não avalia nada, nem em draft | Estado de nascimento da matriz |
| Publicada + inativa | Conteúdo congelado, motor ignora | Publicar (publicar NUNCA ativa) |
| Publicada + ativa | Avaliada nas varreduras | Ativação explícita, sempre ato do cliente |
| Em rascunho (com publicação anterior) | Motor continua na última versão publicada; o rascunho não vaza | Editar matriz já publicada |

## Regras de negócio, limites e defaults

- **Publicar ≠ ativar** — dois atos distintos, sempre; a ativação é exclusiva do cliente (fixo do produto, [ADR-0024](../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md)).
- **Nome de matriz é único** no tenant (constraint de banco).
- **Achado é por (evento, regra, matriz)**: o mesmo evento casando com a mesma regra em duas matrizes gera **dois achados** — deliberado, cada matriz tem seu público e seu relatório.
- **Cada regra é avaliada só nas fontes do tipo que ela declara.** Numa varredura de Audit Log, as regras marcadas para eventos do Cloud Foundry ficam de fora, e vice-versa; regra sem fonte declarada é avaliada em todas. Quando o produto não sabe o tipo da fonte, avalia tudo — deixar de detectar por causa de um filtro é pior que avaliar a mais.
- **A fonte da regra é conteúdo, não interruptor**: trocá-la só muda a detecção depois de publicar a regra e a matriz. Vincular uma regra a uma matriz restrita a outro tipo de fonte é recusado na hora, porque ali ela nunca seria avaliada.
- Versão publicada é **imutável**; reverter é republicar conteúdo anterior como versão nova — e o conteúdo antigo é conferido contra o vocabulário de hoje antes de voltar a valer, para que uma versão revertida nunca nasça muda.
- **A leitura de uma regra não depende de quem a lê.** O servidor descreve a definição: se é válida (e qual nó recusou, quando não é), um resumo legível no idioma do pedido e os atributos que ela lê do evento. Nenhuma tela reimplementa a linguagem, então um operador novo aparece em todas de uma vez.
- **Simular pode explicar por quê.** Além de quantos eventos casaram, a simulação devolve, sob pedido, a condição avaliada nó a nó: quais atributos existiam no evento e o que cada parte da condição respondeu. Valores do evento nunca entram nessa explicação — o catálogo marca quais atributos são dado pessoal, e mostrar valor é decisão de quem constrói a tela.
- **O aviso pode ser por ator, não só por regra.** Uma regra pode declarar quais atributos do evento formam a chave de supressão: com o ator na chave, duas pessoas diferentes disparando a mesma regra na mesma hora geram dois avisos, e cada uma só é silenciada na própria repetição. Sem isso, a primeira silenciaria a segunda. Cada matriz pode desligar essa granularidade no seu vínculo sem mexer na regra que as outras usam — lista vazia é uma escolha, não ausência de escolha.
- **A política diz de onde veio cada valor.** Criticidade, aviso, cooldown e chave de supressão chegam à tela com a procedência: ajustado neste vínculo, herdado da regra, ou padrão do produto. Sem isso, o operador não sabe o que muda ao limpar um ajuste.
- **Dá para simular antes de existir dado.** A simulação aceita uma amostra de eventos colada no próprio pedido, e responde sem consultar a base — é como se experimenta uma regra recém-escrita. E a matriz inteira pode ser simulada numa fonte antes de ser ativada, mostrando por regra quantos achados sairiam, quantos seriam avisados e quantos a supressão engoliria.

## Onde vive tecnicamente (ponte)

| Aspecto | Contrato/Detalhe | Onde |
|---|---|---|
| Actions de publicar/ativar e CRUD | serviço do motor | [api/01_Motor_de_Regras.md](../api/01_Motor_de_Regras.md) |
| Modelo (matriz, versões, unicidades) | `RuleMatrices`, `MatrixVersions`, `Findings` | `db/schema.cds` |
| Semântica dormente/publicada/ativa | comentário normativo do modelo | `db/schema.cds` (bloco de `RuleMatrices`) |
| Decisão matriz como unidade de ativação | ADR | [ADR-0024](../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) |

## Interação com outras capacidades

- A avaliação consome os eventos normalizados pela [ingestão](03_Ingestao_e_Normalizacao.md) e produz os achados que a [notificação](04_Notificacao_e_Digest.md) agrega.
- [Content packs](02_Content_Packs.md) instalam regras e matrizes gerenciadas neste mesmo modelo.

## Dívida técnica e planos

### Dívida técnica atual

_Sem itens registrados._

### Limitações conhecidas

- Simulação de matriz tem teto duro de eventos por execução (proteção de memória/tempo do serviço).

### Planos futuros

- **Autoria completa nas telas** — construtor de condição composta, editor JSON com diff, e os vínculos da matriz mostrando condição legível e política efetiva: entrega E3 do mesmo master.

### Fora do escopo deste documento

- Contrato OData e erros tipados — [api/01_Motor_de_Regras.md](../api/01_Motor_de_Regras.md); mecânica de varredura — [runtime/](../runtime/guide.md).
