Anexos do PLAN_CTX_IA_NARRATIVA (entrega IA-F2 do trilho de IA).

OBJETIVO DO PLAN: dar à camada de IA a NARRATIVA DE EVIDÊNCIA — sumarização e
texto corrido sobre um recorte de evidência, fundamentado (grounding) numa
biblioteca regulatória que é conteúdo do produto, com citação por identificador
e nunca por paráfrase; mais a ficha técnica de IA derivada dos registries e o
relatório formatado gerado por agente pelos trilhos de evidência existentes.
Decide também a morada do copiloto, adiada na IA-F1.

  docs/work/PLAN_CTX_IA_NARRATIVA.md                     a decisão
  docs/work/PROMPT_CTX_IA_NARRATIVA_GROUNDING.md         a execução (IA-F2a, grounding)
  docs/work/PROMPT_CTX_IA_NARRATIVA_RELATORIO.md         IA-F2b (a derivar)
  docs/work/PROMPT_CTX_IA_NARRATIVA_COPILOTO.md          IA-F2c (a derivar)

O QUE O PLAN NÃO PRODUZ, e onde aquilo vive:

  planner, executor, Trace Store, chat persistido
                                  -> done/PLAN_CTX_IA_COPILOTO e
                                     done/PLAN_CTX_IA_CONVERSA (IA-F1, IA-F1c)
  entitlement, service key, destination e probe do Orchestration
                                  -> docs/operations/GUIDE_ATIVACAO_AI_CORE.md (IA-F0)
  ação da IA sobre o produto (fronteira)
                                  -> ADR-0010
  grounding gerenciado x corpus próprio (a decisão, não a medição)
                                  -> ADR-0012

O trilho inteiro e o critério da decomposição vivem no master
docs/work/PLAN_CTX_MASTER.md §11.6.

O QUE ESTE DIRETÓRIO GUARDA:

  probe-grounding.md          A MEDIÇÃO do contrato externo de grounding:
                              Vector API do AI Core, `grounding_module_config`
                              do Orchestration e o lugar dos resultados do
                              módulo na resposta. Seis passos, com request e
                              response REAIS de 2026-09-25, rodados de dentro do
                              droplet `mav-ctx-srv` (`cf ssh`, node do buildpack,
                              destination `mav-ctx-aicore`, RG `default`).

                              A saída que importa é a tabela "decisão -> valor
                              medido" da seção 2: ela é o que as ETAPAs 3 e 4 do
                              PROMPT consomem, em vez de presumir shape.

                              O veredito da seção 3 é o que muda o plano: o
                              CONTRATO está medido e confirmado (o Orchestration
                              valida o módulo server-side e `module_results`
                              existe), mas o BACKEND do Document Grounding não
                              funciona neste tenant/região — 500 persistente por
                              mais de 20 minutos, em todas as superfícies e em
                              dois resource groups distintos. Isso é ausência de
                              capacidade, e parou a execução do IA-F2a.

                              A seção 4 registra o resíduo de paisagem que a
                              medição deixou e que o AI Core recusou remover, com
                              os comandos exatos para concluir a limpeza.

                              Produzido na ETAPA 1 do PROMPT. Sondas descartáveis
                              no scratchpad da sessão, nunca no repositório;
                              nenhuma credencial saiu da memória do processo.

Para refazer a medição: `cf login` no espaço do DEV, depois repetir os requests
da seção 1 na ordem, de dentro do droplet:

  cf ssh mav-ctx-srv -c "cd /home/vcap/app && /home/vcap/deps/0/node/bin/node -e '<script>'"

O script resolve a destination com
require('/home/vcap/app/srv/lib/destinations.js').resolveChannelDestination('mav-ctx-aicore')
e chama com
require('/home/vcap/app/node_modules/@sap-cloud-sdk/http-client').executeHttpRequest(dest, cfg, { fetchCsrfToken: false }),
cabeçalho AI-Resource-Group: default em toda chamada. Sonda que more em /tmp tem
de requerer o SDK por caminho absoluto: o require resolve pelo diretório do
arquivo, não pelo cwd.
