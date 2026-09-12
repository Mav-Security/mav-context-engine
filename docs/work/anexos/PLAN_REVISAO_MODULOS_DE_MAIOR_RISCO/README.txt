Anexos do PLAN_REVISAO_MODULOS_DE_MAIOR_RISCO.

OBJETIVO DO PLAN: diagnóstico, não implementação. É um PLAN de revisão
(docs/process/REVIEW_GUIDE.md): o produto é a tabela de 304 achados da §4,
cada um com evidência, severidade e destino (§5). Ele não corrige nada, e
nada neste diretório é especificação do que será feito. A especificação dos
ajustes vive no PLAN sucessor, derivado da §5 depois de a tabela fechar:

  docs/work/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md
  (§3.3 as sete ondas, §4 item a item, §7 checklist por onda, §8 ordem)

É dele que nascem os PROMPTs, um por onda. Leia este diretório para conferir
um achado; para saber o que será implementado, leia o sucessor.

O QUE ESTE DIRETÓRIO GUARDA: a evidência da revisão — medições, catálogo por
onda, mutações, vereditos céticos e o delta final.

  medicao-backend-2026-09-11.md   a saída integral de
                                  `node scripts/medir-risco-revisao.js . srv mtx db test scripts tools --since=2026-07-01 --top=999`
                                  no estado da working tree de 2026-09-11 (HEAD aa93281 +
                                  as ondas não commitadas): tamanho, profundidade, `catch`
                                  que engolem, `.then`/`.catch`, env, linhas de promessa,
                                  suítes que exercitam cada módulo, churn, exports sem
                                  consumidor, dependências AMD sem uso, maiores suítes.
  medicao-shell-2026-09-11.md     o mesmo comando sobre `../mav-context-engine-shell`
                                  (`apps tools approuter`).

São a LINHA DE BASE do perímetro: os números que o PLAN cita saem daqui, e a
revisão seguinte re-roda o mesmo comando para medir o delta (classe D6 do
REVIEW_GUIDE: número sem comando não se reproduz). As convenções de medida
(linhas = wc -l; suítes por carga, por caminho ou por nome conforme o tipo de
arquivo, sempre sem comentários; promessa por linha) estão no cabeçalho do
script. O instrumento vive em scripts/ (instrumento de prova é entrega, não
rascunho); aqui fica só a foto. Arquivos .txt são ignorados por gen-index e
lint-doc-links; os .md são indexados e têm os links conferidos.

Arquivos de trabalho da execução, publicados como .md na ETAPA 11 (indexados
por gen-index, com os links conferidos por lint-doc-links):

  execucao-estado.md   estado dos dois repositórios, cópias e manifestos (ETAPA 0)
  inventario.md        inventário da §2 conferido na cópia congelada (ETAPA 1)
  onda-a-classes.md    catálogo D1–D16 da onda A: candidatos C/N, lacunas e a
                        disposição de H1–H17 (ETAPAs 2 e 4)
  onda-a-mutacoes.md   linha de base, M-A-1..13, 2ª bateria (MP/ML) e o mapa
                        mutação → achado (ETAPAs 3 e 4)
  onda-a-cetico.md     íntegra dos vereditos da passada cética da onda A (ETAPA 4)
  onda-b-classes.md    catálogo D1–D16 da onda B (itens 10–18 do shell): rodada 1
                        dos grupos com as lacunas e decisões do crítico, a
                        rodada 2 que as fecha (ETAPA 5) e a disposição final de
                        H18–H31 com o fora do perímetro (ETAPA 7)
  onda-b-mutacoes.md   linha de base do shell e as 89 mutações da onda B, em 5
                        lotes, com sha256 e manifesto por lote (ETAPA 6)
  onda-b-cetico.md     íntegra dos vereditos da passada cética da onda B (ETAPA 7)
  delta-final.md       o que mudou nos dois repositórios desde a ETAPA 0, depois de
                        a entrega concorrente (PROMPT_CTX_PACKS_AUDITLOG_POR_AREA)
                        terminar: os 48 arquivos alterados com repo, situação,
                        perímetro e declaração; os do perímetro não declarados
                        (nenhum); e o estado final de cada achado ancorado em
                        arquivo alterado, com o comando que o mediu (ETAPA 8)
  sustenta-e-nao-medido.md
                        as 549 linhas da ETAPA 9 na íntegra: 393 do que se
                        sustenta (afirmação, onde afirma, onde confirma) e 156
                        do que não pôde ser medido (com o que seria preciso),
                        numeradas para citação; o PLAN §4.2 e §4.3 trazem a
                        síntese
