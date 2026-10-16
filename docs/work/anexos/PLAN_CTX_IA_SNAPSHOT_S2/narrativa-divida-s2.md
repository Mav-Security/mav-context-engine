# Dívida da narrativa no S2: o que reprovou, por quê, e o que o PLAN não previu

Este anexo define a `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S2-01` e explica a causa dos defeitos que a avaliação do snapshot `S2` achou na narrativa de evidência. Ele nasce da decisão do operador de 2026-10-15, registrada como F42 no [PROMPT do S2](../../done/PROMPT_CTX_IA_SNAPSHOT_S2.md): a narrativa vai para dívida, e um PLAN novo a corrige em seguida. Cada número abaixo foi medido nas transcrições reais da narrativa, do `S1` e do `S2`, e conferido por uma revisão adversarial só de leitura (F47 do PROMPT). O que é hipótese está escrito como hipótese, com o experimento que a confirma ou derruba.

## 1. Em uma página

A narrativa do `S2` reprova por três defeitos de comportamento do modelo. Nenhum dos três é falha do código que o `S2` entregou: o perímetro fez o que devia em todos os casos medidos. Na sonda de 5 amostras, que deu 1 de 5, uma das quatro reprovações, a do P-02, foi falso positivo de um grader do próprio `S2`, já corrigido na F36; com a régua corrigida, a sonda daria 2 de 5.

| Defeito | Onde aparece | Medida no `S2` | O que o usuário recebe |
|---|---|---|---|
| Seções escritas no resumo | resumo (`SUMMARY`) com acervo | 7 de 17 amostras; 3 delas cortadas no teto de 600 tokens | nas cortadas, o desfecho `UNREADABLE`, sem texto; nas outras, o resumo, com as seções descartadas e contadas |
| Rótulo de criticidade errado | campo `summary` das respostas `SUMMARY`, lidas cruas | 2 em 7 enumerações de baldes, uma servida e uma cortada; no `S1`, três números com rótulo errado | números no balde errado, com `figuresVerified: true` |
| Criticidade de uma regra contra os exemplos | campo `summary` servido, na sonda de taxa | das 7 frases que dão criticidade definida a uma regra (8 com a vaga), 3 contradizem os exemplos e 3 generalizam além deles | criticidade errada, ou sem base, para uma regra |

O que o PLAN não previu, em uma frase por defeito:

- **Seções no resumo:** o PLAN tratou a seção no resumo como exceção, que é o que ela era no `S1`, e deu ao teto folga para pouco mais que o resumo. No `S2`, com o prompt `v2` e o contexto com a janela anterior, a taxa subiu cerca de quatro vezes; e o corte depende do tamanho total da resposta, não do número de seções: duas seções já cortaram, três couberam.
- **Rótulos errados:** o `S1` já tinha número no rótulo errado, registrado como criticidade sem base e respondido com uma regra no prompt. Por que o modelo erra o rótulo ainda é hipótese — a ordem dos baldes no contexto, ou a confusão entre "crítica" e "alta" —, e um experimento decide.
- **Criticidade por regra:** o contexto não traz criticidade por regra, só exemplos. O prompt admite tirar a criticidade do exemplo, e o modelo generaliza ou contradiz os exemplos. Nenhuma conferência por código olha essa frase.

## 2. O que o PLAN planejou

O PLAN do `S2` ([PLAN_CTX_IA_SNAPSHOT_S2](../../done/PLAN_CTX_IA_SNAPSHOT_S2.md)) decidiu três coisas que importam aqui.

- **O teto do resumo, §3.4:** "350 tokens cortaram entre 1.338 e 1.692 caracteres de português — cerca de 4 a 5 caracteres por token. 1.000 caracteres de resumo são ~220 a 250 tokens; mais o envelope, de dois a quatro ids de âncora e um de citação na raiz, ~320. 600 é único no registry e deixa margem para o modelo que ainda escrever seção (descartada pelo perímetro, §3.1); o que passar disso é `UNREADABLE`, nunca JSON cru".
- **A rede de segurança, §3.1 e §4.2:** envelope cortado ou ilegível vira `UNREADABLE`, fora do cache, sem texto do modelo servido. Seção escrita no resumo é descartada e contada.
- **A detecção, R1 e P-04:** se o modelo não cumprir o `v2`, a sonda de 5 amostras antes da rodada inteira mostra, e é PARE. O caso P-04 mede exatamente "o modelo não escreve seções no `SUMMARY`, e não corta".

A rede de segurança e a detecção funcionaram como desenhadas. A sonda parou a rodada (F37), e nenhum envelope cru chegou ao usuário. O que falhou foi a premissa de que a seção no resumo seria rara, e a de que, quando viesse, caberia na folga.

## 3. Defeito 1: seções escritas no resumo

### 3.1 O que se mediu

Amostras únicas, com as cópias do anexo do `S1` contadas uma vez. No `S1`, o prompt `v1`, o teto de 350 e o contexto sem a janela anterior; no `S2`, o prompt `v2`, o teto de 600 e o contexto com a janela anterior.

| Snapshot | Resumos com acervo | Com seções | Cortados no teto | Resumos sem acervo com seções |
|---|---|---|---|---|
| `S1` | 56 | 6, ou 11% | 6 de 6, servidos como JSON cru | 0 de 2 |
| `S2` | 17 | 7, ou 41% | 3 de 7, desfecho `UNREADABLE` | 0 de 2 |

A diferença de 11% para 41% passa no teste exato de Fisher, unicaudal, com p = 0,0085 — supondo amostras independentes, o que não vale por inteiro: o `S1` tem até seis amostras do mesmo caso, três por rodada em duas rodadas, e o `S2` repete o G-01, o G-10 e o P-01 nas duas sondas. Entre os snapshots mudaram o prompt e o contexto, e a parte de cada um é hipótese (3.3).

O tamanho das respostas. Os tokens de saída vêm do registro de geração da sonda de taxa; os caracteres, das respostas cruas das duas sondas:

| Resposta | Tokens de saída | Caracteres da resposta crua |
|---|---|---|
| Resumo sem seções | de 91 a 344, mediana 163 | mediana ~580, máximo 927 |
| Resumo com seções | de 470 a 600 | mediana 2.071, máximo 2.398 |

### 3.2 Por que o resumo com seções vira `UNREADABLE`

O resumo sozinho ocupa o que o PLAN estimou. O texto de cada seção tem de 283 a 553 caracteres; com o título, de 308 a 575; com as listas, de 376 a 744. Com seções, a resposta fica entre 470 e 600 tokens. Couberam duas respostas com duas seções (G-06 e G-10 da sonda de taxa, 578 e 576 tokens) e duas com três (G-01 e A-01 da sonda de taxa, 553 e 470). Cortaram duas nas âncoras da segunda seção (G-01 e P-01 da sonda 8.1) e uma no título da quarta (G-03 da sonda de taxa). O corte depende do tamanho total da resposta, não do número de seções, e quantas seções as cortadas pretendiam escrever não se sabe. O perímetro só descarta as seções depois de ler o envelope inteiro, e um envelope cortado não se lê. Por isso o corte vira `UNREADABLE`, que é a rede de segurança agindo: o usuário não recebe JSON quebrado, recebe a recusa tipada `ai_narrative_unreadable`, e a linha fica fora do cache.

Mesmo quando cabe, a seção custa: de 307 a 415 tokens de saída a mais por chamada, contra a mediana dos resumos sem seções, em texto que o produto descarta.

### 3.3 Por que o modelo escreve seções no resumo

Fatos medidos:

- O `v1` e o `v2` mandam devolver `sections` vazio no resumo. Os dois mostram, no molde de saída do `system`, um objeto `sections` preenchido.
- Nenhum resumo sem acervo escreveu seção: 0 de 4, somando os dois snapshots, contra 13 de 73 com acervo. Com quatro amostras, o dado não distingue "só com acervo" de "a mesma taxa": com a taxa de 13 em 73, a chance de 0 em 4 é de 46%. Rejeitar a mesma taxa a 5% pediria 16 amostras sem acervo, todas sem seção.
- O `v1` já obrigava a citar quando havia acervo, e no `v1` a citação só cabia dentro de uma seção. Mesmo assim, o `S1` escrevia menos seções. O `v2` deu lugar à citação na raiz do envelope, e as seções aumentaram.

Candidatos a causa, todos hipóteses:

- **H1, o lembrete no bloco do usuário.** O `v2` acrescentou, logo depois de `DEPTH: {depth}`, a linha "FIGURES: copy every number from `aggregates`; never derive one. Keep `summary` within 1000 characters.". É a penúltima instrução antes da geração — a última é a do idioma — e vale nas duas profundidades. Hipótese: com mais a dizer do que cabe em 1.000 caracteres, o modelo leva o excedente para `sections`, o lugar do detalhe no molde. A ablação separa a parte "FIGURES" da parte "Keep `summary`".
- **H2, o aviso de descarte.** O `v2` diz que seções devolvidas no resumo "are discarded". Hipótese: o aviso tira o custo da desobediência, e o modelo trata `sections` como rascunho.
- **H3, as obrigações novas e o contexto maior.** São novas no `v2`: cada regra nomeada com o próprio `count`, a comparação só a partir de `total.previous` e `delta`, a qualificação só com base, o número do trecho no lugar do número de artigo e nenhum id na prosa, o resumo em 1.000 caracteres em vez de 1.200, a cláusula de `narrative_window_anchored_now` na regra das `notes` e as listas na raiz do envelope. O contexto ganhou a janela anterior. A declaração das `notes`, a contagem na abertura e a citação obrigatória já estavam no `v1`. Hipótese: o resumo fica apertado, e o modelo desdobra os temas em seções.
- **H4, o acervo.** Os trechos do acervo puxariam o modelo a desenvolver um tema por norma, em seção. É o que os 0 de 4 sem acervo sugerem, e o que eles não bastam para provar.

Nenhuma dessas hipóteses foi isolada. Cada uma se testa por ablação: o mesmo pedido, com e sem o elemento, em pelo menos 15 amostras por variante, contando as respostas com `sections` não vazio.

### 3.4 Por que o PLAN não previu

- **A taxa de referência era a do `S1`.** Com 6 de 56, a seção no resumo era exceção, e o PLAN a tratou como margem. O `v2` nunca foi rodado contra o modelo real antes da aprovação do PLAN; o primeiro contato foi a sonda da ETAPA 8.1, no fim da execução, que fez o papel dela.
- **O tamanho do resumo com seções não era observável no `S1`.** Todas as 6 respostas com seções cortaram em 350 tokens. O PLAN calibrou caracteres por token nas respostas cortadas, o que estava certo, mas não tinha o tamanho de uma resposta inteira com seções. As seções do texto completo do `S1`, que davam esse tamanho — mediana de ~490 caracteres de texto, de 316 a 830, e ~670 com as listas —, não entraram na conta.
- **A mudança que devia reduzir o comportamento coincidiu com o aumento.** O lugar para citação na raiz e o aviso de descarte eram, no PLAN, motivos para o modelo deixar `sections` vazio. A medida mostra o contrário, e a causa ainda não está isolada.
- **A conta das âncoras foi otimista.** O PLAN estimou de dois a quatro ids de âncora na raiz. Cada id de regra leva um UUID, `agg:rule:<uuid>`, estimado em 25 tokens pelo tamanho, e o resumo do G-01 da sonda 8.1 levou oito ids.

## 4. Defeito 2: rótulos de criticidade errados

### 4.1 O que se mediu

No campo `summary` das respostas `SUMMARY` do `S2`, lido nas respostas cruas para incluir as `UNREADABLE`, sete enumeram baldes de criticidade: G-03, G-06, G-08 e P-04 da sonda de taxa; G-01, G-10 e P-01 da sonda 8.1. Duas trazem número com rótulo errado. No `S1`, três números receberam rótulo errado, e seis enumerações reordenadas para a ordem de gravidade saíram certas — por exemplo, "5 são de criticidade CRÍTICA, 3 de ALTA, 10 de MÉDIA e 1 de BAIXA", com o contexto MEDIUM 10, CRITICAL 5, HIGH 3, LOW 1. Os casos errados:

| Snapshot e caso | Baldes no contexto, na ordem em que vão ao modelo | O texto | O que está errado |
|---|---|---|---|
| `S2`, G-10, sonda 8.1, servido | MEDIUM 9, CRITICAL 5, HIGH 3, LOW 1 | "9 ocorrências críticas, 5 de alta, 3 de média e 1 de baixa" | três rótulos |
| `S2`, P-01, sonda 8.1, cortado | MEDIUM 5, CRITICAL 3, HIGH 2, LOW 0 | "5 críticas MEDIUM e 3 CRITICAL" | rótulo misto: "críticas" no balde MEDIUM |
| `S1`, A-01, rodada 1 | HIGH 11, MEDIUM 9, CRITICAL 5, LOW 1 | "11 ocorrências críticas" | 11 é de HIGH; número só, ligado a um tema |
| `S1`, A-01, rodada 2 | HIGH 11, MEDIUM 9, CRITICAL 5, LOW 1 | "11 ocorrências críticas" | 11 é de HIGH; número só, ligado a uma regra |
| `S1`, G-05, rodada 1 | MEDIUM 121, CRITICAL 55, HIGH 44, LOW 11 | "121 … de criticidade média e 55 de criticidade alta" | 55 é de CRITICAL |

O levantamento automático conta qualquer par número-rótulo no texto servido e não lê as respostas `UNREADABLE`; os números desta seção vêm da leitura das respostas cruas. Fora desse universo também há enumeração: o texto completo servido do P-02 da sonda ("9 ocorrências classificadas como MEDIUM e 5 como CRITICAL", certa) e uma seção descartada do G-10 da sonda de taxa.

### 4.2 O mecanismo: duas hipóteses

O fato: o contexto ordena os baldes por contagem, da maior para a menor, com desempate pela chave, e os rotula com a chave em inglês, em maiúsculas (`montarBuckets`, em `srv/lib/ai/context-builder-scoped.js`). O texto em português costuma enumerar na ordem de gravidade: crítica, alta, média, baixa.

- **Hipótese A, a posição.** O texto dá a um número o rótulo da sua posição na ordem de gravidade. Explica o G-10, em que os três rótulos errados são os da posição, e os dois A-01, em que o balde da primeira posição virou "crítica".
- **Hipótese B, a confusão entre "crítica" e "alta".** Explica igualmente os dois A-01, em que HIGH virou "crítica", e o G-05, em que CRITICAL virou "alta".

O que pesa contra uma explicação simples: o P-01 mantém a ordem do contexto e ainda assim erra o rótulo; e as seis enumerações do `S1` reordenadas para a ordem de gravidade saíram certas. Nenhuma variante com os baldes na ordem de gravidade foi rodada. O experimento que decide: o mesmo pedido com os baldes na ordem de gravidade e o rótulo no idioma do pedido, contra a forma atual, em pelo menos 15 amostras por variante, contando os números com rótulo errado.

### 4.3 Por que nenhuma conferência pega

- **`figuresVerified` confere pertencimento:** cada número do texto existe nos agregados. "9 ocorrências críticas" passa, porque 9 é a contagem de MEDIUM.
- **O grader `contagemPorRotulo` admite, em cada oração, os números de todos os rótulos que ela nomeia.** Uma oração que enumera os quatro baldes passa com qualquer troca entre eles.
- **O grader `contagem` procura o número de críticos perto de "crític".** Ele pega a troca no G-10, mas não a troca de outro balde.

### 4.4 Por que o PLAN não previu

O `S1` já trazia número no rótulo errado, e ele foi registrado. A pré-leitura das transcrições da rodada 2 anotou que o A-01 trocou contagem e criticidade — o 11 é o total de HIGH —, a F40 do PROMPT AVALIACAO o incluiu entre os casos de "acesso 'não autorizado' e criticidade atribuídos sem base", e o próprio PLAN do `S2` registra "'11' (HIGH) … dados a regras" e "criticidade trocada". A resposta do G-10 da rodada 1, com "7 desses classificados como críticos", em que o 7 é a contagem de uma regra, está na F35. O frontmatter do `narrative-compose.v2` e o PLAN §4.1 atribuem essa frase à rodada 2; ela é da rodada 1. As trocas do A-01 e do G-05 da rodada 1 não tinham registro no `S1`. O defeito foi tratado como criticidade sem base e respondido com uma regra no prompt — a criticidade vem de `byDimension` —, e a forma do contexto não foi examinada.

## 5. Defeito 3: criticidade atribuída a uma regra contra os exemplos

O contexto não traz criticidade por regra. Traz os agregados por balde e uma amostra de exemplos, cada um com a própria criticidade. O `v2` admite tirar a criticidade "do próprio exemplo". Na sonda de taxa, oito frases do resumo servido, o campo `summary`, atribuem criticidade a uma regra; as seções descartadas não entram, e também as têm. Critério da leitura: **contradiz** quando a criticidade dita não é a dos exemplos daquela regra; **generaliza** quando é a dos exemplos, mas dita de todas as ocorrências da regra, e os exemplos mostram só parte delas; **com base** quando os exemplos cobrem todas as ocorrências.

| Caso | O texto | A regra no contexto | Leitura |
|---|---|---|---|
| G-01 | "'Acesso a tabela com dados pessoais', com 3 registros de criticidade média e alta" | 3 achados; exemplos: 2 CRITICAL | contradiz |
| A-06 | "'Falha de autenticação' … criticidade classificada como CRITICAL" | 7 achados; exemplos: 4 MEDIUM | contradiz |
| G-05 | "A criticidade mais alta identificada inclui 15 ocorrências associadas à regra 'Acesso a tabela com dados pessoais' e 9 ocorrências para cada uma das regras 'Falha de autenticação'" | Acesso: 3 achados; o 15 é o balde CRITICAL; exemplos das duas Falha: MEDIUM | contradiz, e prende o total de um balde a uma regra, servido com `figuresVerified: true` |
| P-03 | "'Acesso a tabela com dados pessoais', classificada como CRÍTICA, com um total de 3 ocorrências" | 3 achados; exemplos: 2 CRITICAL | generaliza |
| P-05 | "'Falha de autenticação', que sozinha apresentou 7 ocorrências de criticidade média" | 7 achados; exemplos: 4 MEDIUM | generaliza |
| A-04 | a regra "com 8 ocorrências … sua criticidade é elevada" | 8 achados; exemplos: 3 HIGH | generaliza |
| P-01 | "a regra 'Acesso a tabela com dados pessoais', que apresentou 2 achados", entre os críticos | 2 achados; exemplos: 2 CRITICAL | com base |
| G-09 | duas regras "ambos apresentando criticidade relevante" | — | vaga |

Das sete frases com criticidade definida, três contradizem os exemplos, três generalizam além deles e uma tem base. Nenhum grader nem conferência por código olha essa frase. O PLAN deixou a qualificação de um evento com o prompt e a leitura humana (resíduo declarado no PLAN, §3.1), e a medida mostra que o prompt não basta.

## 6. Outros sinais na prosa

- **Número de artigo e id de trecho na prosa.** A única amostra do texto completo na sonda, a P-02, escreveu "conforme Art. 6º #1 do regulamento SUSEP" e "O Art. 6º #2 do regulamento SUSEP", com o número do trecho colado ao artigo, e "Art. 46 da Lei Geral de Proteção de Dados (LGPD)" e "Art. 5º da regulamentação", números de artigo sem trecho. Nos resumos servidos da sonda de taxa: o G-05 traz o id na prosa, "como exigido por [reg:susep-638-ciberseguranca#9]", e o G-10, "segundo o Art. 48 da Lei Geral de Proteção de Dados (LGPD)". O `v2` proíbe identificador na prosa.
- **Qualificação sem base.** O resumo servido do P-04 da sonda de taxa fala em "falhas de autenticação e acessos não autorizados", sem campo que diga "não autorizado". O resumo do G-01 da sonda 8.1 dizia o mesmo, mas saiu `UNREADABLE` e não foi servido.

São da mesma família da qualificação sem base, e entram na dívida com amostra pequena.

## 7. O que o S2 entregou e funciona

A dívida é da narrativa no modelo, não do perímetro. Medido nesta execução:

- Nenhum envelope cru é servido: o corte vira `UNREADABLE`, com o consumo gravado e a linha fora do cache (`TC-IAS2-3` e `TC-IAS2-4`; as três respostas cortadas do `S2`).
- Seção escrita no resumo é descartada e contada: quatro respostas da sonda de taxa, com `dropped.sections` de 2 a 3.
- Sem acervo, o produto antepõe o aviso ao resumo, por código: o G-08 nas duas sondas abre pela frase do bundle.
- Comparação só com base: a janela anterior chega ao modelo, e o P-01 compara 10 com 5.
- A explicação de achado, do mesmo snapshot, aprovou com o modelo real, 16 de 16.

## 8. A dívida

- **ID:** `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S2-01`
- **Tipo:** dívida técnica de comportamento do modelo diante do prompt `narrative-compose.v2`, com correção num PLAN novo
- **Severidade:** alta
- **Substitui:** a `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S1-01`, reclassificada nela. O que o `S1` pedia e o `S2` entregou está na seção 7
- **Arquivos afetados:** `srv/ai/prompts/narrative-compose.v2.md`; `srv/lib/ai/narrative.js`, o pedido e a conferência; `srv/lib/ai/context-builder-scoped.js`, a ordem e os rótulos dos baldes; `srv/lib/ai/model-policy.js`, o teto do resumo; `test/evals/casos/narrativa-de-evidencia.jsonl` e `test/evals/support/ctx-ia.js`
- **Descrição:** a narrativa reprova no `S2`. A sonda de 5 amostras deu 1 de 5, e 2 de 5 com a régua corrigida da F36; a sonda de taxa deu 13 de 15 casos de resumo, na primeira amostra. Os três defeitos das seções 3 a 5.
- **Impacto no DEV, com o `S2` no ar:** cerca de um resumo com acervo em cada seis sai `UNREADABLE`, e o pedido de novo paga outra geração, porque a recusa fica fora do cache; uma enumeração de criticidades pode trazer números no balde errado com `figuresVerified: true`; a criticidade de uma regra pode contradizer os exemplos. A capacidade segue em `Construção`, como no `S1`.
- **O que o PLAN novo decide**, a partir das medidas daqui:
  - impedir seções no resumo pela forma, não pela redação: um envelope do resumo sem `sections`, ou um `response_format` com esquema JSON por profundidade, se o Orchestration o aceitar para o modelo pinado, o que se mede antes;
  - isolar a causa do aumento com as ablações da seção 3.3, antes de escolher;
  - decidir a forma dos baldes pelo experimento da seção 4.2 — a ordem de gravidade e o rótulo no idioma do pedido, ou a frase das criticidades montada pelo produto —, e fazer a conferência por código ligar número a rótulo, de balde e de regra, não só a pertencer aos agregados;
  - a criticidade por regra: ou o contexto a traz agregada por regra, ou o prompt a proíbe, com conferência;
  - o teto do resumo dimensionado pela distribuição medida das respostas inteiras;
  - um caso de produção por defeito, que falha antes de virar correção, e a avaliação inteira, com 3 amostras.
- **Gatilho:** o PLAN novo da narrativa, que o operador mandou executar em seguida.
- **Evidência:** este anexo, com as transcrições das duas sondas e o levantamento; as transcrições do `S1` no [anexo do golden path](../PLAN_CTX_IA_ADOCAO_GOLDEN_PATH/README.txt).

## 9. Lição de processo

Mudança de prompt que existe para corrigir comportamento do modelo se prova com o modelo real antes de o PLAN ser aprovado. Uma sonda de 15 chamadas custa cerca de 120 mil tokens, e teria mostrado a taxa de seções no resumo antes da execução. O dimensionamento de teto se faz sobre a distribuição das respostas inteiras, que o `S1` tinha no texto completo, não só sobre a razão de caracteres por token das respostas cortadas. E uma explicação de causa só vira fato depois de o experimento que a distingue das outras ser rodado.

## 10. Como reproduzir

Os números das seções 3 a 5 saem de scripts que só leem as transcrições: um levantamento por amostra, com profundidade, acervo, seções, corte e pares número-rótulo; o teste exato de Fisher; e a conferência da criticidade por regra contra os exemplos. A sonda de taxa roda o alvo `narrar` da bancada, a action servida sob `cds.test`, com o modelo real, uma vez para cada caso de resumo, e lê os tokens de saída no registro de geração. A revisão adversarial refez as contagens lendo as respostas cruas. A saída do levantamento, a da sonda de taxa e as transcrições das duas sondas estão neste anexo; o [README](README.txt) lista os arquivos. Os scripts ficaram no ambiente da sessão que executou o PROMPT, fora do repositório.
