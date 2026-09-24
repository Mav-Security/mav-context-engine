Anexos do PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO (entrega E5 do motor agnóstico).

OBJETIVO DO PLAN: dar ao conteúdo herdado do catálogo de referência uma FONTE
estruturada única e versionada, em que cada bloco de definição publicado lá vira
uma entrada com a razão de estar ou não estar no produto escrita por extenso —
status, classe do motivo, motivo, adaptação, a regra viva que a implementa e os
casos executáveis que a provam. Com essa fonte no lugar, portar conteúdo deixa
de ser leitura e digitação: vira importação, curadoria e geração, e a paridade
entre o que o manifesto afirma e o que os packs fazem passa a ser conferida pelo
lint a cada passada.

  docs/work/done/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md    a decisão
  docs/work/done/PROMPT_CTX_CATALOGO_REGRAS_COMPARTILHADO.md  a execução
                                                    (par arquivado em 2026-09-23)

A especificação do formato, dos cinco status, das cinco classes de motivo, do
que é herdado e do que é editorial vive em
docs/architecture/catalogo-de-regras-compartilhado.md — é lá que se olha para
saber COMO a coisa funciona. Este diretório guarda o que foi MEDIDO na execução.

O QUE O PLAN NÃO PRODUZ, e onde aquilo vive:

  adaptadores de IAS e CPI (18 das 42 entradas fora de escopo esperam por eles:
  8 de IAS_CHANGELOG e 10 de CPI; as outras 24 são de S4_PRIVATE e não esperam
  nada -- a ADR-0029 as exclui, e o motivo gravado em cada uma diz isso)
                                  -> entregas posteriores de adaptador (master §4.5)
  descritor de adaptador, registros derivados, presença por adaptador
                                  -> PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS (E4)
  construtor visual, editor JSON e a autoria de regra nas telas
                                  -> PLAN_CTX_REGRAS_AUTORIA_COMPLETA (E3)
  política efetiva, supressão por atributos e os contextos de simulação
                                  -> PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO (E2)

O portfólio inteiro e o critério da decomposição vivem no master
docs/work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md.

O QUE ESTE DIRETÓRIO GUARDA:

  importacao.txt    O relatório da importação da referência, produzido na
                    ETAPA 1 por
                      node scripts/gen-rules-manifest.js --importar ../sentinel \
                           --anexo docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO
                    Traz a revisão da referência lida, quantos documentos
                    entraram, e as listas que a importação tem de dizer em voz
                    alta: entradas novas, entradas removidas (o bloco sumiu da
                    referência), blocos JSON inválidos, amostras sem instante
                    que por isso não viraram fixture, e registros do seed sem
                    bloco igual em documento nenhum. É o que se lê primeiro
                    depois de reimportar: o que mudou do lado de lá.

  variantes.md      A classificação das 148 entradas, uma por linha, gerada por
                      node scripts/gen-rules-manifest.js --relatorio \
                           docs/work/anexos/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO/variantes.md
                    Cabeçalho com as contagens por status e a nota do tempo de
                    silêncio; tabela com id, conector, variante, status, classe
                    do motivo, o motivo por extenso, a regra viva que a entrada
                    virou, quantos casos executáveis ela tem (positivos e
                    negativos) e o silêncio da referência lado a lado com o do
                    produto. Ordenada por família, id, conector e variante.

                    É o documento do pente-fino da CLASSIFICAÇÃO: cada linha que
                    não virou regra diz, na própria célula, o que falta para
                    virar — o campo que o vocabulário não tem, a chave que a
                    origem não produz, a amostra que a referência não publica,
                    ou o escopo que a exclui.

  recorte.md        As 15 regras do Cloud Foundry que a entrega portou, uma
                    seção cada, geradas dos arquivos vivos na ETAPA 9. Para cada
                    uma: a entrada do catálogo, o bloco de origem na referência
                    (documento e linhas), a criticidade e o aviso herdados com o
                    valor de onde vieram, o silêncio editorial com o valor da
                    referência ao lado, a chave de supressão, as divergências
                    declaradas com o motivo por extenso, quantos casos
                    executáveis provam a regra, os textos em pt e en, e a
                    condição inteira.

                    É o documento do pente-fino do TEXTO: nome e descrição são a
                    única autoria do recorte, e é neles que a revisão humana
                    tem o que decidir. Todo o resto da seção existe para que a
                    decisão seja tomada com o contexto à vista.

COMO REPRODUZIR o estado que estes arquivos descrevem, do zero:

  node scripts/gen-rules-manifest.js --importar ../sentinel   # a referência vira dado
  node scripts/gen-rules-manifest.js --curar                  # a classificação mecânica
  node scripts/gen-rules-manifest.js                          # os derivados
  node scripts/check-rules-manifest.js                        # a paridade

O checkout da referência (../sentinel) é lido como DADO, uma vez, pela
importação. Nada em srv/, scripts/ ou test/ o carrega como código — e há um caso
de teste que prova isso (TC-CAT-12).
