Anexos do PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.

OBJETIVO DO PLAN: master de adequação e decomposição do motor de regras
agnóstico de origem (docs/work/done/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md,
arquivado em 2026-09-25 com as cinco entregas executadas).
Ele define fronteiras, requisitos e aceites e decompõe o trabalho em cinco
PLANs de entrega — E1 contrato e diagnóstico, E2 políticas e simulação,
E3 autoria completa no ctx-rules, E4 adaptadores extensíveis, E5 catálogo
compartilhado — e são esses PLANs, e os PROMPTs deles derivados, que
especificam funções, CDS e migrações. Nada neste diretório é especificação
do que será implementado: é a evidência de conteúdo e dados que o master
cita na §1.1 e a origem da DT-CTX-VOCABULARIO-POR-CONECTOR-01
(docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md §27).

O QUE ESTE DIRETÓRIO GUARDA: a comparação entre catálogo/código do SENTINEL
(checkout irmão ../sentinel) e o CTX em 2026-09-16, com as sondas que
reproduzem as lacunas.

  analise.md        a análise publicada: parecer, o que já existe nos dois
                    produtos, inventário do catálogo do SENTINEL (132 blocos
                    `when` estritos; 45 entradas nos 4 packs AuditLog por
                    área do CTX, 40 definições distintas), lacunas
                    reproduzidas (§4) e proposta de adequação encaminhada ao
                    master.
  medir.cjs         o instrumento: `node docs/work/anexos/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER/medir.cjs`
                    a partir da raiz de mav-context-engine, com ../sentinel
                    presente. Lê os dois checkouts e grava SOMENTE os dois
                    JSON abaixo; não é importador de produção nem teste de
                    equivalência integral do catálogo.
  inventario.json   saída do medir.cjs: escopo, mapeamento campo a campo,
                    sumário por conector, blocos JSON inválidos, packs do
                    CTX, vocabulário (AUDITLOG 26, CF_EVENTS 13, S4_EVENTS 7,
                    união de 40 chaves) e hashes dos arquivos de entrada;
                    o instante da medição está em `measuredAt`.
  sondas.json       saída do medir.cjs: três sondas — `cf`
                    (ACCESS_PRINCIPAL_GRANT/CF_EVENTS sem `isSystemUser`:
                    o SENTINEL casa, o CTX não), `crud` (`crudTypeResolved`
                    por heurística no SENTINEL, `crudType` ausente no CTX) e
                    `absentNeq` (comportamento de `neq` com campo ausente nos
                    dois avaliadores).

  revisao-de-residuo-e1-e2-e4.md
                    a revisão de resíduo da §3.5.2 do master para as três
                    entregas que não a escreveram no próprio PLAN (E1, E2 e
                    E4, já imutáveis em done/): acoplamento, extensibilidade,
                    crescimento de estado e dívida introduzida, com evidência
                    arquivo:linha lida no código final em 2026-09-25 e a
                    classificação custo aceito / resíduo preexistente /
                    dívida introduzida por item.

Os números que o master cita na §1.1 saem daqui; quem refizer a comparação
re-roda o medir.cjs e compara `inputHashes` para saber se as entradas
mudaram.
