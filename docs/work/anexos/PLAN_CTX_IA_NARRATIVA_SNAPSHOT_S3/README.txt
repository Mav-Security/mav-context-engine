Anexos do PLAN_CTX_IA_NARRATIVA_SNAPSHOT_S3 (snapshot S3 da narrativa de evidência).

OBJETIVO DO PLAN: o snapshot S3 de NARRATIVA_DE_EVIDENCIA no motor — o prompt
narrative-compose.v3, o response_format com esquema JSON por profundidade (o
resumo não tem mais o campo `sections`), a criticidade agregada por regra e a
composição de cada balde no contexto, os baldes do mais ao menos grave com o
rótulo no idioma do pedido, e a conferência da ligação número–regra–nível no
perímetro (figuresVerified deixa de ser só pertencimento). Corrige a
DT-CTX-IA-NARRATIVA-REPROVADA-NO-S2-01. O que o PLAN não produz vive em outro
lugar: a análise da dívida do S2 está em
docs/work/anexos/PLAN_CTX_IA_SNAPSHOT_S2/narrativa-divida-s2.md; a explicação
de achado segue no S2 e a conversa no S1, sem mudança.

Hoje este diretório guarda a evidência da SONDA DE PRÉ-APROVAÇÃO (PLAN §1.4):
86 chamadas ao modelo real (767.693 tokens), em 2026-10-15, feitas ANTES de o
PLAN ser escrito, pela lição do S2 — prompt que corrige comportamento do modelo
se prova com o modelo real antes de o PLAN ser aprovado. Na execução, entram
aqui as transcrições da rodada do S3 (10 a ler pelo operador) e a saída do
levantamento das réguas.

  docs/work/PLAN_CTX_IA_NARRATIVA_SNAPSHOT_S3.md   a decisão (§1.4 e §3 citam os números daqui)

O QUE A SONDA MEDIU (resumo; os números estão em sonda-pre-aprovacao.md):

  schema   o Orchestration aceita response_format json_schema (strict) para
           gpt-4o-mini@2024-07-18, em llm_module_config.model_params E em
           templating_module_config; FULL com maxItems 6 aceito (5 seções — o
           corte pelo provedor não foi observado); o SUMMARY sai sem o campo
           `sections`. 3 chamadas.
  baldes   G-10, prompt v2 intacto, 15 amostras por forma. Forma atual (A):
           UNREADABLE 4/15, seções na resposta crua 9/15, rótulo trocado por
           posição 0/15, total do balde preso a uma regra 1/15 servidas (2/15
           nas cruas). Ordem de gravidade + rótulo no idioma (B), SEM a
           criticidade por regra: UNREADABLE 3/15, seções 8/15, "crítica" colada
           na regra mais frequente 6/15. O v2 cortou 7 de 30 resumos. 30 chamadas.
  v3       rascunho inicial (esquema + forma B + byCriticality por item de
           topRules): 0 UNREADABLE, 0 seções em 23 resumos, 24/26 nos graders de
           hoje; total do balde preso a uma regra em 7 de 23 resumos, sem
           acusação do grader atual. 26 chamadas.
  v3b      com byRule por balde, a ligação reafirmada junto do dado (FIGURES) e
           a contagem do nível mais grave pedida: 15/15, 0 ligações erradas na
           leitura. Qualificação sem base no resumo (régua do P-03): 3/15.
           15 chamadas.
  v3c      o texto final do PLAN §4.1 (regra EVENTS junto do dado): 12/12, 0
           ligações a regra nomeada errada, 1 ligação por tema (o balde inteiro
           ligado ao tema de uma regra, sem o nome dela); qualificação sem base
           no resumo 2/12 (3/12 contando as seções do FULL), mais 1 "violação".
           12 chamadas.

  Tokens de ENTRADA por chamada (registro de geração da sonda): v2 8.122 (G-10)
  e 8.322 (G-01); v3 final 9.218 (G-10) e 9.348 (G-01) — cerca de 1.000 a mais.

COMO LER: cada fase foi rodada pelo alvo `narrar` da bancada (a action
composeNarrative servida sob cds.test, com o perímetro do produto), com o
transporte real da bancada interceptado para trocar SÓ a variável sob teste no
corpo enviado ao modelo — o esquema no model_params, a ordem e o rótulo dos
baldes e os blocos byCriticality/byRule no CONTEXT, o system e a cauda do bloco
do usuário do rascunho v3. A consulta de fundamentação foi a do produto, montada
antes da troca. Nada foi gravado no repositório. As transcrições integrais
(pedido, contexto enviado, resposta crua, saída do perímetro, veredito) ficaram
no ambiente da sessão; aqui estão a saída da sonda e as respostas cruas
inteiras — resumo e seções —, que são o que a leitura e o levantamento das
réguas precisam. O contexto de cada amostra é remontável da fixture `base` da
bancada (mesmas famílias, achados e janela; só o lote e os ids mudam), e é
assim que scripts/levantamento-reguas-s3.js o refaz. A chave do AI Core entrou
por "cf service-key mav-ctx-aicore mav-ctx-aicore-key" dentro do mesmo comando,
só em variável de ambiente; toda saída passou por filtro de credencial antes
de ser gravada, e foi conferida de novo na publicação.

ÍNDICE — arquivo, comando que o produziu e o que mostra:

  sonda-pre-aprovacao.md    `AICORE_KEY=<chave> AI_EVAL_MAX_TOKENS=900000 AI_EVAL_TRANSCRICOES=<pasta>
                            SONDA_FASE=<schema|baldes|v3> [SONDA_VARIANTE=…] [SONDA_CASOS=…]
                            node sonda-s3-pre.js <raiz> narrative-compose.v3.draft.md`, no
                            ambiente da sessão (o comando exato de cada fase está no
                            próprio arquivo) — saída integral das cinco fases: uma linha
                            por amostra (desfecho, corte, tokens de saída, tamanho do
                            resumo, seções na resposta crua, figuresVerified, rótulos
                            acusados pelo grader de hoje, orações regra×nível, graders
                            reprovados) e os agregados
  respostas-cruas.md        `node publica-anexo-s3-pre.js <scratchpad> <raiz>`, sobre as
                            transcrições da sonda — por variante e amostra, o resumo e
                            as seções que o modelo escreveu (as cortadas, inteiras),
                            as seções na resposta crua, os graders reprovados e as
                            palavras de qualificação achadas; ao fim, a contagem da
                            régua do P-03 por variante, sobre a resposta inteira
