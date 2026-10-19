Anexos do PLAN_CTX_IA_NARRATIVA_SNAPSHOT_S4 (snapshot S4 da narrativa de evidência).

OBJETIVO: guardar a evidência de que um PLAN do snapshot S4 da narrativa
parte. O PLAN não foi criado. O operador decidiu criá-lo em 2026-10-16
("concordo com a criação de novo PLAN com SNAPSHOT"), para corrigir o que a
rodada do S3 reprovou — a DT-CTX-IA-NARRATIVA-REPROVADA-NO-S3-01, CONSOLIDADA
§43 — e mandou provar o prompt novo com o modelo real ANTES dele, numa sonda
de pré-aprovação escalonada ("Escalonada, ~1,3 mi tokens (Recomendado)").
A sonda rodou em 2026-10-16 e 17: nenhuma forma do texto completo passou, e o
resumo com a melhor delas também não. Em 2026-10-17 o operador parou o PLAN
antes de ele nascer — "Parar e levar a dívida": sem PLAN do S4 agora, o S3
segue no ar, e a DT da narrativa recebe as medidas das Fases 0 a 3 e as
réguas medidas, para um PLAN futuro. O próximo snapshot da narrativa continua
sendo o S4, e o PLAN dele parte deste diretório. O que não vive aqui: o par do
S3, executado e arquivado, em docs/work/done/ (PLAN e
PROMPT_CTX_IA_NARRATIVA_SNAPSHOT_S3), com as transcrições do S3 no anexo dele,
docs/work/anexos/PLAN_CTX_IA_NARRATIVA_SNAPSHOT_S3/; a ablação das seções
(DT-CTX-IA-NARRATIVA-ABLACAO-DAS-SECOES-01), que não rodou.

COMO LER: comece pela síntese, sonda-pre-aprovacao-s4.md — as decisões do
operador com as palavras dele, a regra de decisão de cada fase, os resultados
da leitura às cegas, as réguas medidas com o diff e o que um PLAN futuro
herda. As linhas JSON são a evidência dela: as respostas reais do S1 ao S3
(rodada-s3, narrativa-s1-s2, explicacao-conversa) e as 120 amostras da sonda
(sonda-pre-aprovacao-s4), cada uma com o CONTEXT enviado e a resposta crua; a
leitura de cada amostra está em leitura-cega-s4. O nome dos dados semeados
(nomesDoDado), que as linhas do S1 ao S3 não trazem, se remonta da fixture
pelo lote, que aparece nos nomes do CONTEXT e do texto. A chave do AI Core
entrou nas rodadas e na sonda só por variável de ambiente; cada arquivo passou
por varredura de credencial antes de ser gravado, e o que a varredura acha nas
linhas da sonda é texto normativo do acervo ("trade secrets").

ÍNDICE — arquivo, comando que o produziu e o que mostra:

  sonda-pre-aprovacao-s4.md  `node monta-sintese.js <raiz> <scratchpad>`, na sessão
                            de 2026-10-17 — a síntese das Fases 0 a 3 da sonda e
                            das réguas medidas; a fonte das medidas da
                            DT-CTX-IA-NARRATIVA-REPROVADA-NO-S3-01
  sonda-pre-aprovacao-s4.jsonl
                            `node publica-sonda-s4.js <raiz> <scratchpad>`, na
                            sessão — as 120 amostras da sonda (Fase 1, 50; Fase 2,
                            15; Fase 2b, 15; Fase 3, 40), uma por linha, com a
                            fase, a variante, o caso, o CONTEXT enviado, o texto do
                            acervo devolvido, a resposta crua, o texto servido, as
                            citações, a conferência do produto, a régua do espelho
                            e os graders; o system e o bloco do usuário pelo hash
  sonda-pre-aprovacao-s4-prompts.json
                            o mesmo comando — cada system e bloco do usuário
                            enviados, uma vez, pelo hash
  leitura-cega-s4.jsonl     o mesmo comando — as 145 leituras às cegas, com a chave
                            do embaralhamento aplicada: os defeitos confirmados e
                            refutados de cada amostra, por classe e gravidade
  rodada-s3.jsonl           `node extrai-anexo-s4.js <scratchpad> <raiz>`, na sessão de
                            2026-10-16, sobre as transcrições da rodada do S3 (63) e
                            da sonda de cinco da ETAPA 8.1 (5) — 68 amostras da
                            narrativa, a base da leitura de máquina do S3
  narrativa-s1-s2.jsonl     o mesmo comando, sobre as transcrições da narrativa do S1
                            (47, a rodada inteira) e do S2 (5 da sonda e 15 da sonda
                            de taxa) — 67 amostras
  explicacao-conversa.jsonl o mesmo comando, sobre as transcrições da explicação de
                            achado (S1 34, S2 44 + 48 + 5) e da conversa de recorte
                            (S1 51) — 182 amostras, onde naoNega e declaraAusencia,
                            compartilhados com a narrativa, também julgam
  leitura-de-maquina-s3.md  `node publica-sintese.js <raiz> <sintese.txt>`, na sessão —
                            a síntese de nove leitores só de leitura sobre as 68
                            amostras do S3: os defeitos por classe (45 de 62 amostras
                            com texto, os 15 FULL), os mecanismos, as réguas, a
                            estatística da bancada, o desenho da sonda do S4 e as
                            perguntas que só o operador responde
