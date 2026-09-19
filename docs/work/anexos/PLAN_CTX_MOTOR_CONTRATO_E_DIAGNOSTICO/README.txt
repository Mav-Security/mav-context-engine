Anexos do PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO (entrega E1 do motor agnóstico).

OBJETIVO DO PLAN: fechar o CONTRATO SERVIDO do motor de regras — capacidades e
limites da linguagem, descrição de definição (validade com o caminho do nó,
resumo legível em pt/en, atributos referenciados), diagnóstico por nó na
simulação, validação com vocabulário em todas as portas de escrita e o dado
pessoal no catálogo. É a fundação que permite autoria e simulação sem nenhuma
avaliação fora do núcleo.

  docs/work/done/PLAN_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md   a decisão
  docs/work/done/PROMPT_CTX_MOTOR_CONTRATO_E_DIAGNOSTICO.md a execução (par arquivado em 2026-09-16)

O QUE O PLAN NÃO PRODUZ, e onde aquilo vive:

  política efetiva, supressão por atributos, escala de severidade e os dois
  contextos de simulação          -> PLAN_CTX_MOTOR_POLITICAS_E_SIMULACAO (E2)
  construtor visual, editor JSON, diff e a tela dos dois apps
                                  -> PLAN_CTX_REGRAS_AUTORIA_COMPLETA (E3)
  descritor de adaptador, registros derivados, presença por adaptador
                                  -> PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS (E4)
  catálogo compartilhado e paridade de conteúdo
                                  -> PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO (E5)

O portfólio inteiro e o critério da decomposição vivem no master
docs/work/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md.

O QUE ESTE DIRETÓRIO GUARDA:

  inventario-capacidades.md   As 50 capacidades do motor comparadas entre o
                              checkout irmão ../sentinel (mais ../sentinel-shell)
                              e este repositório (mais ../mav-context-engine-shell),
                              medidas em 2026-09-16 com `grep -n` em cada lado.
                              Sete áreas: condição, agregação, metadados,
                              políticas, autoria, diagnóstico e enriquecimento.
                              Cada linha traz arquivo:linha nos dois produtos, a
                              classe (existe, falta, divergência deliberada,
                              outro domínio) e a entrega dona. Ausência é provada
                              pelo comando que a mediu, escrito na própria célula.

                              A seção 9, "Portão da E2", é a saída que importa: a
                              lista fechada de oito capacidades que o PLAN da E2
                              consome como escopo de partida. É ela que impede a
                              E2 de nascer de memória.

                              Produzido na ETAPA 1 do PROMPT, por leitura dos dois
                              checkouts; nenhum comando alterou código.

Para refazer a medição: repetir os `grep -n` citados nas células, nos dois
checkouts, e comparar as linhas. Arquivo que mudou de tamanho desloca âncoras —
a referência por função (`^function nome`) é a que sobrevive.
