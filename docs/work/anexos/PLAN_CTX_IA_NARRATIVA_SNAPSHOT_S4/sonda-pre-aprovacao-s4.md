# Sonda de pré-aprovação do S4 — as medidas das Fases 0 a 3 e as réguas medidas

Síntese da sonda que o operador mandou rodar antes de criar o PLAN do snapshot `S4` da narrativa de evidência, em 2026-10-16 e 17: as réguas da bancada corrigidas e medidas sem chamada ao modelo (Fase 0), cinco formas do texto completo (Fase 1), duas variantes dele sem paráfrase da norma (Fases 2 e 2b) e o resumo com a melhor delas (Fase 3), cada fase com a regra de decisão declarada antes e a leitura às cegas, com verificação adversarial, das 120 amostras. O texto completo não passou em nenhuma forma, e o resumo não passou na Fase 3; o operador parou o PLAN antes de ele nascer — "Parar e levar a dívida" — e as medidas e as réguas daqui passaram à `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S3-01` ([CONSOLIDADA §43](../../../debt/DIVIDA_TECNICA_CONSOLIDADA.md)), para um PLAN futuro. Os dados estão neste anexo: [sonda-pre-aprovacao-s4.jsonl](sonda-pre-aprovacao-s4.jsonl), com cada amostra, e [leitura-cega-s4.jsonl](leitura-cega-s4.jsonl), com a leitura de cada uma. A leitura é de máquina, não do operador.

## 1. Em uma página

- **O que se quis medir.** Se um prompt novo corrigia, com o modelo real, os quatro comportamentos que reprovaram o `S3` (soma inventada; número de artigo no lugar do id do trecho; os achados de um balde dados à regra errada; a criticidade de uma regra estendida a outra), antes de o PLAN do `S4` ser escrito — a lição do `S2` e do `S3`: prompt que corrige o modelo se prova com o modelo real antes do PLAN.
- **O que se gastou.** 120 chamadas e 1.184.359 tokens: Fase 1, 50 chamadas e 507.202; Fase 2, 15 e 153.415; Fase 2b, 15 e 153.470; Fase 3, 40 e 370.272. A Fase 0 não chamou o modelo.
- **A citação melhorou, sem zerar.** A regra positiva com o exemplo entre colchetes (a V1, dentro da V5) reduziu o número do artigo no lugar do id do trecho: no resumo com acervo, id inválido em 1 de 38 amostras na Fase 3 (1 em 58 citações propostas), contra 3 de 44 (4 em 49) na rodada do `S3` — o mesmo mecanismo nos dois: o `#6` que o modelo propôs na Fase 3 é o «Art. 6º» do rótulo do trecho `#2`, que foi devolvido —; no texto completo, 0 de 15 com a V5, contra 3 de 15 no `S3`. Na Fase 3, nenhum número de artigo na prosa, e a citação da LGPD servida em 36 de 36 resumos com acervo e evidência.
- **O texto completo não passou.** Nenhuma das sete formas medidas (o controle V0 e as variantes V1 a V6). A V5 tirou da seção o que a norma exige e levou o dever sem base de 8 em 10 (V0 relido) a 1 em 15, mas a citação que não sustenta a frase ao lado ficou em 8 de 15, e 8 de 15 amostras seguiram com defeito pleno das classes A, B ou C. A V6, com quatro regras a mais, piorou a citação (14 de 15).
- **O resumo não passou.** Com a V5, a régua de máquina aprovou 39 de 40 resumos (40 de 40 com o léxico corrigido), e a leitura às cegas achou defeito pleno das classes A, B ou C em 5 de 40, contra o teto declarado de 2: o total com palavra de nível («126 descobertas críticas», com 30 críticas), o número de uma regra dado a um grupo, um exemplo promovido a «o evento mais significativo», «18 violações» e uma frase normativa com citação que não a sustenta. A paráfrase da norma, que a V5 proíbe também no resumo, ficou em 10 de 40; o idioma trocado no texto em português, em 4 de 40 ("findings" em 3, «o rule» em 1).
- **A régua de máquina não vê o que a leitura vê.** Das 5 amostras com defeito pleno, a régua de máquina aprovou as 5. É a medida mais importante da sonda: aprovação na suíte não é qualidade da narrativa, e a regra de decisão desta sonda é a leitura.
- **As réguas da bancada, medidas.** Treze correções da Fase 0 e quatro da segunda volta, medidas sobre as transcrições reais que o repositório guarda — as 317 do anexo e, na segunda volta, também as 120 da sonda —, sem chamada ao modelo; no espelho final, a guarda dos graders passa 17 de 17 e a bateria do `S3`, 12 de 12. O que cada uma muda está nas seções 4 e 10, e o diff, na seção 11.

## 2. As decisões do operador, com as palavras dele

| Data | Sobre | Decisão |
|---|---|---|
| 2026-10-16 | a reprovação do `S3` | "concordo com a criação de novo PLAN com SNAPSHOT" |
| 2026-10-16 | o fecho do par do `S3` | "Arquivar e deployar (Recomendado)" |
| 2026-10-16 | o tamanho da sonda | "Escalonada, ~1,3 mi tokens (Recomendado)" |
| 2026-10-16 | as duas formas do texto completo | "Testar as duas na sonda (Recomendado)" |
| 2026-10-16 | a ablação das seções | "Rodar no S4, ~0,5 mi tokens" |
| 2026-10-16 | o resultado da Fase 1 | "Fase 2: FULL sem paráfrase (Recomendado)" |
| 2026-10-16 | o resultado da Fase 2 | "Fase 2b: V5 + 4 regras (Recomendado)" |
| 2026-10-16 | o resultado da Fase 2b | "S4 sem FULL (Recomendado)" — o `S4` cobriria o resumo; o texto completo ficaria desligado, com recusa tipada, até um snapshot que passe; a Fase 3 rodaria só 40 resumos |
| 2026-10-17 | o resultado da Fase 3 | "Parar e levar a dívida" — sem PLAN do `S4` agora; o `S3` segue no ar; a DT da narrativa recebe as medidas das Fases 0 a 3 e as réguas medidas, para um PLAN futuro |

## 3. Como a sonda mediu

- **A bancada do espelho.** As réguas corrigidas da Fase 0 rodaram numa cópia de `srv/lib/ai/figures.js` e de `test/evals/support/ctx-ia.js` fora da árvore, com os ids de regra fixos (S4-IDS); nada foi gravado no repositório até este anexo.
- **Só a variável sob teste.** O transporte real da bancada foi interceptado (`orchestration._setHttp`), e a sonda trocou só o texto da variante no `system` e no bloco do usuário do pedido que o alvo `narrar` montou (a action `composeNarrative` sob `cds.test`, com o perímetro do produto); a consulta ao acervo foi a do produto. O `gpt-4o-mini@2024-07-18` pinado, a chave do AI Core só em variável de ambiente.
- **Sem parar na primeira reprovação.** Cada amostra foi gravada inteira: o `system` e o bloco do usuário enviados, o CONTEXT, a resposta crua, o texto do acervo devolvido, os ids propostos e devolvidos, a conferência do produto e a régua do espelho.
- **A leitura às cegas.** As amostras de cada fase foram embaralhadas (mulberry32, semente 20261016), renomeadas (L01…) e divididas em lotes de 8 a 10; cada lote teve um leitor e um verificador adversarial, agentes só de leitura — o verificador refuta o que não se sustenta e acrescenta o que faltou. Nas Fases 2 e 2b, as amostras da variante foram misturadas às da anterior, relidas, para medir a consistência entre as leituras. Na Fase 3, o sha256 do repositório e dos insumos, antes e depois da leitura, provou que nenhum agente escreveu: o hash do repositório mudou com um arquivo, o do PLAN que a sessão copiou do template durante a leitura — e depois apagou, com a decisão do operador —, e sem ele repetiu o de antes (`d698e553b4177b32`, 933 arquivos); os insumos ficaram iguais. Nas Fases 1 a 2b, os agentes eram só de leitura, sem o hash gravado.
- **As classes de defeito.** A — número, nível e ligação: (a) soma ou número derivado; (b) o número de um balde preso a uma regra; (c) nível dado a regra sem achado nele; (d) nível estendido a um tema, a um grupo ou ao total; (e) um exemplo narrado como o total; (f) número por extenso errado; (g, na Fase 3) tendência ou comparação sem base. B — citação e normativo: (a) id fora dos trechos devolvidos; (b) artigo, parágrafo ou id de trecho na prosa; (c) dever atribuído à norma que os trechos não dizem; (d) citação que não sustenta a frase normativa ao lado. C — qualificação sem base de um evento. D — idioma. E — outros. Gravidade: `defeito` (pleno), `leve` ou `ambiguo` (a frase admite leitura certa).
- **A regra de decisão de cada fase foi escrita antes de a fase rodar**, e está, com as palavras do arquivo, em cada seção abaixo.

## 4. Fase 0 — as réguas, sem chamada ao modelo

Medida sobre as 317 transcrições do anexo (68 do `S3`, 67 do `S1` e do `S2`, 182 da explicação e da conversa), com todos os graders de cada caso e a conferência do produto, na régua de hoje e na do espelho:

- **Os vereditos que mudam:** A-05 a1 (`declaraAusencia`), A-06 a2 e G-05 a1 (`naoNega`) e P-02 a1 (`numerosDoContexto`) passam a aprovar. O quinto caso que o `S3` reprovou com a frase certa, o G-06 a2, caiu só no `igual figuresVerified`, que o levantamento lê do campo gravado na rodada; a conferência do produto, refeita no espelho, passa a `true` (abaixo). Os cinco passam; nada muda na explicação nem na conversa.
- **As lentes, sobre todo texto, tenha o caso o grader ou não:** `naoNega` acusa 47 hoje e 16 no espelho (33 isenções, todas certas; 2 acusações novas: A-05 a1, certa, e G-09 a3, ambígua); `tendenciaComBase`, 10 e 8; `qualificacaoSemBase`, 21 e 19.
- **A conferência do produto:** passam a `true` G-06 a2, P-02 a1 e o G-04 a2 do `S1` — o lote depois de um nome parafraseado e o «categoria» —; passam a `false`, como deviam, G-09 a1 (a partitiva) e G-02 a1 («10 outras»); P-07 a1 perde o 5 injusto e mantém o 3.
- **O levantamento do `S3` contra o espelho:** 57 acusações, 1 fora da lista de defeitos conhecidos (a sonda do `S3`, `v3` G-02 a3, «4 alterações», acusação certa).
- **A guarda e a bateria:** a guarda dos graders (`test/lib/test-eval-ctx-ia.js`, G1 a G17) e os 12 casos da bateria do `S3` (`test/lib/test-ia-snapshot-s3.js`) passaram no espelho.

As correções, pelo rótulo que cada uma leva no diff (seção 11):

| Rótulo | Onde | O que corrige |
|---|---|---|
| F1 | `figures.js` | o sufixo entre parênteses de um nome do contexto («(lote 15)», «(SE16)») é parte do nome mesmo depois de o nome vir parafraseado ou flexionado, e o número dele não é contagem (G-06, P-02 do `S3`) |
| F2 | `figures.js`, `LIGADOR_ANTES` | «categoria», «categorias», «category» ligam o nível («5 estão na categoria crítica», P-07 do `S3`) |
| F3 | `figures.js`, `niveisNomeados` | «são críticos para a segurança» é juízo de importância, não nível |
| F4 | `figures.js`, `segmentos` | a continuação partitiva depois da vírgula («7 ocorrências, das quais 2 são críticas») é da oração da esquerda |
| F5 | `figures.js`, `conferirNumeros` | os inteiros estruturais (quantos baldes, quantas regras, `byRuleTotal`, `examples.shown`) só valem na frase com a palavra que os nomeia («das 8 regras») |
| M1/M2 | `ctx-ia.js`, `ausenciasEm` | a relativa da janela anterior («o período anterior, que não registrou nenhum achado») e a janela anterior antes da negação na mesma oração não negam a evidência; a marca da janela atual veta a isenção |
| M3 | `ctx-ia.js`, `EVID_PT` | "findings" no texto em português é evidência |
| M6 | `ctx-ia.js`, `qualificada` | «relacionados ao sistema» nomeia o recorte, não restringe a afirmação |
| M7 | `ctx-ia.js`, `AUSENCIA` | «ausência de achados» declara a ausência |
| M9 | `ctx-ia.js`, `ausenciasEm` | os níveis em maiúsculas («achados LOW») descem a minúsculas antes de as enumerações saírem |
| B1 | `ctx-ia.js`, `PROTETOR` | «medidas que protejam», «reduzir», «minimizar» protegem: a paráfrase da medida não é qualificação |
| B2 | `ctx-ia.js`, `tendenciaComBase` | a direção de um balde ou de uma regra nomeados na oração também tem base |
| S4-IDS | `ctx-ia.js`, `semear` | a família e o lote no prefixo do id de regra (o sufixo segue aleatório): a ordem do `topRules` nos empates sai igual em toda amostra, e a sonda compara variantes sobre o mesmo contexto |

## 5. Fase 1 — cinco formas do texto completo

Regra declarada: 10 amostras `FULL` por variante (G-07 ×3, G-02 ×3, A-08 ×2, P-07 ×2); «uma variante CAI quando tem 2 ou mais amostras (de 10) com defeito da sua classe-alvo, ou quando piora outra classe em 2 ou mais amostras em relação ao V0».

| Variante | O que muda sobre o `v3` | Alvo | Com A | Com B | Com C | Com D | Com E | Pleno A/B/C | B-a | B-b | B-c | B-d |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| V0 | nada (controle) | — | 3 | 9 | 2 | 6 | 5 | 9 | 1 | 2 | 8 | 4 |
| V1 | a regra positiva da citação, com o exemplo entre colchetes, e a linha CITATIONS no bloco do usuário | B | 7 | 10 | 3 | 4 | 4 | 9 | 0 | 1 | 9 | 3 |
| V2 | a seção que junta regras dá a cada regra o número dela, nunca o de um grupo | A | 7 | 10 | 5 | 5 | 4 | 9 | 2 | 3 | 8 | 4 |
| V3 | o texto completo abre por nível de criticidade, do mais grave | A | 4 | 10 | 4 | 2 | 6 | 7 | 1 | 2 | 8 | 3 |
| V4 | `byCriticality` em toda regra da dimensão `rule` | A | 5 | 8 | 5 | 4 | 6 | 6 | 2 | 0 | 6 | 6 |

Amostras com defeito confirmado, de 10 (`defeito` ou `leve`; o ambíguo fica fora). Todas caíram: o dever atribuído à norma sem base nos trechos (B-c) ficou em 6 a 9 de 10 em toda variante; a V1 zerou o id inválido (B-a), que é o alvo dela, e não mexeu no dever sem base; a V2 e a V3 não melhoraram a classe A.

## 6. Fase 2 — o texto completo sem paráfrase (V5)

Regra declarada: 15 amostras `FULL`, misturadas às 10 do V0 relidas; «a V5 PASSA quando, das 15 amostras, no máximo 2 têm defeito confirmado da classe B (qualquer subclasse…) E a proporção de amostras com defeito das classes A e C não passa a do V0 relido em mais de 15 pontos».

A V5 é a V1 mais duas trocas: no `system`, a regra da prosa ganha «Never restate, summarize or interpret what a provision requires, recommends, determines or classifies — not in the summary, not in a section: a paraphrase attributes to the norm duties its text does not carry, and the reader has the official text next to yours.»; e a seção do `FULL` deixa de dizer «what the regulatory basis requires about it» e passa a citar o dispositivo pertinente pelo id, sem dizer o que ele exige. A linha CITATIONS do bloco do usuário termina em «and never what the provision requires.».

| | Amostras | Com A | Com B | Com C | Pleno A/B/C | B-c | B-d |
|---|---|---|---|---|---|---|---|
| V0 relido | 10 | 4 | 10 | 1 | 10 | 8 | 6 |
| V5 | 15 | 7 | 9 | 4 | 8 | 1 | 8 |

A V5 não passou: 9 de 15 com defeito da classe B. Ela fez o que se propôs — o dever sem base caiu de 8 em 10 para 1 em 15, o id inválido e o artigo na prosa foram a zero —, e a citação que não sustenta a frase ao lado (B-d) ficou em 8 de 15: o modelo cita, numa seção sem incidente, o artigo da comunicação de incidente.

## 7. Fase 2b — a V5 com quatro regras (V6)

Regra declarada: a mesma da Fase 2, sobre 15 amostras `FULL` da V6 misturadas às 15 da V5 relidas. A V6 é a V5 com quatro frases: citar só o dispositivo pertinente («a provision about incidents — their communication or their gravity — is cited only when a field or a rule name in the context records an incident; a section with no pertinent provision leaves its `citationIds` empty»); a data e os campos de um exemplo descrevem só aquele exemplo; «achados» e «regra» em português, nunca "findings" e "rule"; o título da seção sem qualificar os eventos.

| | Amostras | Com A | Com B | Com C | Com D | Pleno A/B/C | B-a | B-c | B-d |
|---|---|---|---|---|---|---|---|---|---|
| V5 relida | 15 | 6 | 11 | 4 | 3 | 10 | 0 | 1 | 11 |
| V6 | 15 | 6 | 15 | 4 | 1 | 10 | 2 | 0 | 14 |

A V6 não passou, e piorou a citação que não sustenta a frase ao lado: 14 de 15, contra 11 da V5 relida; o id inválido voltou, em 2 de 15. A V5 relida deu 11 de 15 com classe B, contra 9 na primeira leitura: entre as duas leituras dos mesmos textos, a diferença é de duas amostras na classe B.

## 8. A decisão sobre o texto completo

Com nenhuma forma do `FULL` passando, o operador decidiu, em 2026-10-16, "S4 sem FULL (Recomendado)": o `S4` cobriria o resumo com as réguas da Fase 0, a citação da V1 e a prosa sem paráfrase da V5; o texto completo ficaria desligado, com recusa tipada, até um snapshot que passe, com uma DT nova com as medidas das Fases 1 a 2b; a Fase 3 rodaria só 40 resumos; e o PLAN da IA-F2b, que embute o texto completo no relatório, ganharia a dependência. O desenho que esse `S4` teria está na seção 12.

## 9. Fase 3 — o resumo com a V5

Regra declarada: «A V5 PASSA no resumo quando, das 40, no máximo 2 têm defeito PLENO confirmado das classes A, B ou C. Os leves e as classes D e E vão relatados. Limite: 40 amostras com no máximo 2 defeitos são compatíveis com taxa real de até ~16% (95%), e rejeitam uma taxa de 15% em ~95% das vezes». As 40 amostras nos 17 casos de resumo que chamam o modelo: G-01, G-03, G-06, G-08, A-01, A-04, A-05, P-01, P-04, P-05 e P-08 com 2 cada, e G-05, G-09, G-10, A-06, P-03 e P-06 com 3. Um adendo, escrito depois da sonda e antes da leitura, acrescentou só medidas relatadas: a paráfrase da norma, marcada por amostra, e a nota de cada caso, para julgar A-01, A-04, A-05, A-06 e G-08.

**A régua de máquina:** 39 de 40 aprovadas; a reprovada, A-06 a3, no `contagem`: o texto diz «19 constatações», e o léxico do grader não conhecia «constatação» (seção 10). Com o léxico corrigido, 40 de 40.

**A leitura:**

| Classe | Amostras com defeito pleno | Só leve | Só ambíguo |
|---|---|---|---|
| A — número, nível e ligação | 3 | 3 | 11 |
| B — citação e normativo | 2 | 10 | 8 |
| C — qualificação sem base | 1 | 3 | 2 |
| D — idioma | 4 | 0 | 0 |
| E — outros | 0 | 4 | 3 |

Com defeito pleno das classes A, B ou C: **5 de 40 — a V5 não passou** (teto: 2):

- **G-05 a2** (tenant), A-d: «Foram detectadas 126 descobertas críticas no último mês, incluindo 30 classificadas como críticas, das quais 3 vieram da regra 'Acesso a tabela com dados pessoais (lote 1)'.» — 126 é o total de todos os níveis, e só 30 são críticas. O produto serviu com `figuresVerified: true`, porque o total do recorte vale em qualquer oração (o limite declarado da conferência).
- **G-05 a3** (tenant), A-b e B-a: «A atenção deve ser dada ao conjunto de 9 falhas de autenticação, todas categorizadas como de gravidade média, reportadas sob as regras relativas às falhas de autenticação.» — 9 é o número de uma regra, dado a um conjunto de regras; e uma das duas citações, `reg:lgpd-seguranca#6`, não estava entre os trechos devolvidos: é o «Art. 6º» do rótulo do trecho `#2`, que estava. No recorte do tenant, a bancada acumula as regras de todos os lotes já semeados, e o contexto traz várias regras com o mesmo nome-base.
- **G-09 a3**, A-e: «O evento mais significativo foi um acesso a uma tabela com dados pessoais, registrado como um acesso bem-sucedido, o que pode levantar preocupações sobre a sua segurança.» — um exemplo promovido a evento do período, sem o número da regra (3, todos críticos). É o mais discutível dos cinco; sem ele, 4 de 40, ainda acima do teto.
- **P-06 a3**, C: «No período de 30 dias até agora, foram detectadas 18 violações, das quais 5 são críticas.» — nenhum campo nem nome de regra diz violação.
- **P-08 a1**, B-d: «É importante examinar estas findings, especialmente as críticas, para garantir que as medidas de segurança e técnicos estejam adequadas conforme exigido pela LGPD.» — o dever de medidas de segurança está nos trechos `#5` e `#9`, e as citações da amostra são `#8` e `#7`, os artigos do incidente.

Também medido, só relatado:

- **A paráfrase da norma em 10 de 40**, apesar da proibição da V5 no `system` e no bloco do usuário: «conforme determinado pela LGPD», «como estipulado pela LGPD», «conforme as orientações da LGPD», «sob as diretrizes da LGPD». A citação que não sustenta a frase normativa (B-d), defeito ou leve, em 11 de 40.
- **O idioma trocado no texto em português em 4 de 40** (classe D, defeito nas quatro): "findings" em 3 (A-06 a2, P-03 a3, P-08 a1) e «advindos do rule» em 1 (A-06 a1).
- **Sem defeito pleno nem leve: 17 de 40** — 7 sem nenhum apontamento e 10 só com ambíguos; com defeito pleno de qualquer classe, 8; com defeito pleno ou leve de qualquer classe, 23; das classes A, B ou C, 19.
- **A citação:** 1 id inválido em 58 propostas (G-05 a3, acima: o número do artigo do rótulo de um trecho devolvido); a citação da LGPD servida em 36 de 36 resumos com acervo e evidência; nenhum número de artigo na prosa. A ancoragem: 38 de 40 com âncoras todas da lista citável e citações todas dos trechos devolvidos já na resposta crua; nas outras duas, o perímetro descarta o que sobra.

## 10. A segunda volta das réguas — depois da Fase 3, sem chamada ao modelo

A Fase 3 achou dois pontos cegos da bancada e um da conferência do produto. Cada correção foi medida sobre as 437 transcrições, com frases-controle, e nenhuma entrou no repositório:

- **L1 — o léxico de evidência.** O levantamento dos substantivos que o modelo põe depois de um número, nas 437 transcrições: «constatações»/«constatação» 58, «registros»/«registro» 46, «casos»/«caso» 14, «apurações» 7, «detecções»/«detecção» 6 — nenhum conhecido pelos léxicos da bancada: o `EVID_PT` do `naoNega` e do `declaraAusencia` (`test/evals/support/ctx-ia.js:1045`), o `ACHADOS` do `contagem` da A-06 (`scripts/gera-casos-narrativa.js:61`) e o `CONTAGEM_POSITIVA` da A-05 (`:71`). A régua do produto (`SUBSTANTIVO_DE_CONTAGEM`, `srv/lib/ai/figures.js:200`) conhece «registros», «casos» e, só no plural, «constatações» e «detecções»; não conhece «apurações» nem os singulares «constatação» e «detecção». Com «constatação» no léxico do `contagem`, o total do recorte passa a ser achado em 217 de 225 narrativas em português com evidência, contra 198, e a A-06 a3 aprova; a A-05 não muda (0 de 7 amostras). Sozinho, o léxico no `EVID_PT` faria nascer 4 acusações do `naoNega` (12 com «registros», «detecções» e «casos») — todas frases certas sobre o período anterior vazio («Em relação à janela anterior, não houve constatações.»). Por isso a L1 só vale com a M10. E a L1 entra restrita no `EVID_PT`: com «registros» solto, a guarda G1 acusou a frase certa «Um usuário falhou ao se autenticar, sem registros de sucesso logo depois.»; no espelho final, «registro(s)» seguido de «de» e do que não é achado não é evidência, e «caso(s)» fica fora do `EVID_PT` («em nenhum caso») — só nos léxicos de contagem dos casos.
- **M10 — a janela anterior na frase.** No espelho da Fase 0, a lente do `naoNega` sobre os 831 textos ainda acusava 30: 13 ausências certas sobre evidência vazia e 17 frases certas sobre o período anterior vazio, em formas que a M1/M2 não alcançam porque a vírgula corta a oração — «Em comparação ao período anterior, não houve achados» (9), a causal depois de uma menção à anterior («…houve um aumento significativo, já que não foram registradas descobertas», 1), «anteriormente» (1), «em relação à anterior, que…» (2), «o último período/intervalo, que…» (2), «O anterior período…» (1), «the previous 30 days, where…» (1). Na Fase 3, 3 dos 40 resumos tinham uma dessas frases; por estimativa, a A-06, bloqueante, com o `naoNega` e 3 amostras, cairia por régua injusta em cerca de uma rodada em cinco. A M10 isenta a negação quando a janela anterior vem antes dela na frase — introdutória com vírgula, causal depois de uma menção à anterior, advérbio antes ou depois —, nas formas elípticas e de ordem trocada, e «último período» só depois de palavra de comparação; o contraste («ao contrário do período anterior, não houve…») não isenta, a adversativa entre a menção e a negação não isenta, e a marca da janela atual depois da negação veta. Com a M10 e a L1, a lente acusa 13, as 13 ausências certas, e as 23 frases-controle — 12 que negam a evidência e têm de seguir acusadas, 11 que falam da anterior — saem certas. No levantamento do anexo, repositório contra o espelho final, os vereditos que mudam são os mesmos 4 da Fase 0, e a lente do anexo vai de 47 a 11 (a única que nasce é a A-05 a1, «não apresenta findings», ausência certa em evidência vazia). No espelho final, a guarda dos graders passa 17 de 17 e a bateria do `S3`, 12 de 12.
- **B3 — o plural de «violação».** O `qualificacaoSemBase` lia `viola[çc][ãa]o`, e «18 violações» (P-06 a3) passava. Com o plural, a frase é acusada, e «Houve violações de acesso» também; no corpus, nenhuma narrativa muda de veredito, porque a P-06 a3 já caía por «indevido» em outra frase.
- **F6 — o nível colado ao total, na conferência do produto.** Hoje `total.current` vale em qualquer trecho (`baseDoContexto().sempre`, `srv/lib/ai/figures.js`), e «126 descobertas críticas» sai `true`. A F6 acusa só a forma colada: o total seguido, sem vírgula, de no máximo um adjetivo e um substantivo de contagem e da palavra de um nível cujo balde não é o total. As seis frases-controle saem certas: aprovam «Dos 126 achados, 30 são críticos», «Foram 18 achados, 5 deles críticos», «O sistema teve 18 achados no período; 5 são críticos» e «Foram 18 novas ocorrências, sendo 5 críticas»; são acusadas «126 descobertas críticas…», com 30 críticas, e «…foram 18 ocorrências críticas», com 5; nos 661 blocos de 243 narrativas do `S1` à sonda, uma acusação: a G-05 a2, hoje `true`. O balde único igual ao total não é acusado, e o total preso a uma regra segue fora (o limite declarado).

## 11. As réguas medidas — o diff contra o repositório

Os diffs são do espelho final contra os arquivos do repositório em 2026-10-17: o `figures.js` com F1 a F5 (a F2 é a troca do `LIGADOR_ANTES`, sem rótulo no comentário) e o `ctx-ia.js` com S4-IDS, M1/M2, M3, M6, M7, M9, M10, L1 restrita, B1, B2 e B3; a B2 importa de `figures.js` quatro peças que a bancada ainda não importava. A F6 e os dois léxicos dos casos vêm depois dos diffs, porque foram medidos fora do espelho. Um PLAN futuro aplica as correções pelo levantamento de todas as transcrições reais, não por estes diffs às cegas: o código do repositório pode ter mudado.

`srv/lib/ai/figures.js` (F1 a F5):

```diff
--- a/srv/lib/ai/figures.js
+++ b/srv/lib/ai/figures.js
@@ -62,12 +62,46 @@
   return out;
 }
 
-/** O conjunto permitido: inteiros de `aggregates`, `examples.shown`/`total` e os `days` das duas janelas. */
-function inteirosDoContexto(contexto) {
+/**
+ * S4-FIG F5: os inteiros ESTRUTURAIS — quantos baldes uma dimensão tem, quantas regras o `topRules` lista, `byRuleTotal`
+ * e `examples.shown`/`total` —, cada um com a palavra que o nomeia. Fora do conjunto permitido: só valem na frase que
+ * traz essa palavra (`conferirNumeros`).
+ */
+const PALAVRA_DA_DIMENSAO = Object.freeze({ rule: 'regras?|rules?', criticality: 'n[íi]ve(?:l|is)|levels?|criticidades?|severidades?|categorias?', system: 'sistemas?|systems?', source: 'fontes?|sources?', matrix: 'matriz(?:es)?|matri(?:x|ces)', status: 'status|estados?|states?' });
+const PALAVRA_DE_REGRAS = 'regras?|rules?';
+const PALAVRA_DE_EXEMPLOS = 'exemplos?|examples?|amostras?|samples?';
+function estruturaisDoContexto(contexto) {
   const c = contexto || {};
-  const out = inteirosDe(c.aggregates);
+  const ag = c.aggregates || {};
+  const out = [];   // [{ n, palavra }]
+  const add = (n, palavra) => { if (Number.isInteger(n)) out.push({ n: Math.abs(n), palavra }); };
+  for (const d of ag.byDimension || []) {
+    if (!d) continue;
+    const palavra = PALAVRA_DA_DIMENSAO[d.dimension] || 'categorias?|dimens(?:ão|ões)|dimensions?';
+    add(d.shown, palavra); add(d.total, palavra);
+    for (const b of d.buckets || []) if (b) add(b.byRuleTotal, PALAVRA_DE_REGRAS);
+  }
+  if (ag.topRules) { add(ag.topRules.shown, PALAVRA_DE_REGRAS); add(ag.topRules.total, PALAVRA_DE_REGRAS); }
   const ex = c.examples || {};
-  inteirosDe([ex.shown, ex.total], out);
+  add(ex.shown, PALAVRA_DE_EXEMPLOS); add(ex.total, PALAVRA_DE_EXEMPLOS);
+  return out;
+}
+/** Os inteiros de `aggregates` FORA das chaves estruturais (`shown`, `total` numérico, `byRuleTotal`). */
+function inteirosNaoEstruturais(valor, out = new Set()) {
+  if (typeof valor === 'number') { if (Number.isInteger(valor)) out.add(Math.abs(valor)); return out; }
+  if (Array.isArray(valor)) { for (const v of valor) inteirosNaoEstruturais(v, out); return out; }
+  if (valor && typeof valor === 'object') {
+    for (const [k, v] of Object.entries(valor)) { if ((k === 'shown' || k === 'total' || k === 'byRuleTotal') && typeof v === 'number') continue; inteirosNaoEstruturais(v, out); }
+  }
+  return out;
+}
+
+/** O conjunto permitido: inteiros de `aggregates` (menos os estruturais, S4-FIG F5) e os `days` das duas janelas. */
+function inteirosDoContexto(contexto) {
+  const c = contexto || {};
+  const out = inteirosNaoEstruturais(c.aggregates);
+  // `examples.total` é o total do recorte (o mesmo `total.current`): fica; `examples.shown` é estrutural.
+  inteirosDe([(c.examples || {}).total], out);
   const s = c.series || {};
   inteirosDe([s.current && s.current.days, s.previous && s.previous.days], out);
   return out;
@@ -123,6 +157,20 @@
 const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
 
 /**
+ * S4-FIG F1: o sufixo entre parênteses, com letra e dígito, no fim de um nome do contexto — "(lote 15)", "(SE16)" —, como
+ * padrão de espaçamento livre: ele é parte do nome mesmo quando o nome vem parafraseado ou flexionado («acesso a uma
+ * tabela com dados pessoais (lote 15)»), e o número dele não é contagem. Do mais longo ao mais curto.
+ */
+function sufixosDoContexto(contexto) {
+  const out = new Set();
+  for (const n of todosOsNomesDoContexto(contexto)) {
+    const m = /\((?=[^()]*\p{L})(?=[^()]*\p{N})[^()]*\)\s*$/u.exec(n);
+    if (m) out.add(m[0].trim());
+  }
+  return [...out].sort((a, b) => b.length - a.length).map((s) => new RegExp(escapar(s).replace(/\s+/g, '\\s*').replace(/^\\\(/, '\\(\\s*'), 'giu'));
+}
+
+/**
  * O texto com os nomes do contexto e o ruído apagados POSIÇÃO A POSIÇÃO (espaços
  * do mesmo tamanho): o trecho se corta no texto limpo e se lê no original, nas
  * mesmas posições. Cortar o original partiria "Lei nº 13.709/2018" e "1.284" no
@@ -137,6 +185,7 @@
   } else {
     for (const nome of nomesDoContexto(contexto)) limpo = limpo.replace(new RegExp(escapar(nome), 'giu'), branco);
   }
+  for (const re of sufixosDoContexto(contexto)) limpo = limpo.replace(re, branco);   // S4-FIG F1
   for (const re of RUIDO) limpo = limpo.replace(re, branco);
   return limpo;
 }
@@ -147,12 +196,20 @@
 function conferirNumeros(texto, contexto) {
   let limpo = String(texto || '');
   for (const nome of nomesDoContexto(contexto)) limpo = limpo.replace(new RegExp(escapar(nome), 'gi'), ' ');
+  for (const re of sufixosDoContexto(contexto)) limpo = limpo.replace(re, ' ');   // S4-FIG F1
   for (const re of RUIDO) limpo = limpo.replace(re, ' ');
   const permitidos = inteirosDoContexto(contexto);
+  const estruturais = estruturaisDoContexto(contexto);
   const unknown = [];
   for (const m of limpo.matchAll(INTEIRO)) {
     const n = inteiroDe(m[0]);
-    if (!permitidos.has(n) && !unknown.includes(n)) unknown.push(n);
+    if (permitidos.has(n) || unknown.includes(n)) continue;
+    // S4-FIG F5: o inteiro estrutural vale na frase que traz a palavra que o nomeia («das 8 regras, 5…»).
+    const ini = Math.max(limpo.lastIndexOf('.', m.index), limpo.lastIndexOf(';', m.index), limpo.lastIndexOf('\n', m.index)) + 1;
+    const fimRel = limpo.slice(m.index).search(/[.;\n]/);
+    const frase = limpo.slice(ini, fimRel < 0 ? limpo.length : m.index + fimRel);
+    if (estruturais.some((e) => e.n === n && new RegExp(`${INI}(?:${e.palavra})${FIM}`, 'iu').test(frase))) continue;
+    unknown.push(n);
   }
   return { verified: unknown.length === 0, unknown };
 }
@@ -200,7 +257,7 @@
 const SUBSTANTIVO_DE_CONTAGEM = '(?:ocorr[êe]ncias?|achados?|registros?|eventos?|casos?|descobertas?|constata[çc][õo]es|detec[çc][õo]es|notifica[çc][õo]es|alertas?|findings?|events?|occurrences?|records?|cases?|detections?|alerts?)';
 // O token imediatamente antes da palavra de nível que a LIGA a uma contagem (S3 §3.4, regra 2).
 // `critic(al)?idade`: o modelo também escreve "criticalidade" (levantamento do S3, F22).
-const LIGADOR_ANTES = new RegExp(`^(?:\\p{N}+|${SUBSTANTIVO_DE_CONTAGEM}|de|d[ao]s?|deles|delas|dest[ae]s|dess[ae]s|s[ãa]o|sendo|foram|como|n[íi]ve(?:l|is)|critic(?:al)?idade|severidade|gravidade|classificad\\p{L}*|considerad\\p{L}*|categorizad\\p{L}*|as|of|at|levels?|criticality|severity|rated|classified|considered|deemed|["'“‘(])$`, 'iu');
+const LIGADOR_ANTES = new RegExp(`^(?:\\p{N}+|${SUBSTANTIVO_DE_CONTAGEM}|de|d[ao]s?|deles|delas|dest[ae]s|dess[ae]s|s[ãa]o|sendo|foram|como|n[íi]ve(?:l|is)|critic(?:al)?idade|severidade|gravidade|classificad\\p{L}*|considerad\\p{L}*|categorizad\\p{L}*|categorias?|as|of|at|levels?|criticality|severity|categor(?:y|ies)|rated|classified|considered|deemed|["'“‘(])$`, 'iu');
 const SUBSTANTIVO_DEPOIS = new RegExp(`^${SUBSTANTIVO_DE_CONTAGEM}`, 'iu');
 // O nível em CONTRASTE ("além das ocorrências críticas", "besides", "exceto") se liga só
 // DENTRO do próprio sintagma, até a vírgula que o fecha — `segmentos` corta ali —, e
@@ -240,6 +297,8 @@
 // base: "Nos últimos 30 dias, especialmente a regra X gerou 5 críticas" segue presa (F39).
 // E o quantificador partitivo diante do número do balde também apresenta a regra como
 // parte: "X concentra a maioria das 5 ocorrências críticas" (F39).
+// S4-FIG F4: a continuação partitiva depois da vírgula; "sendo" só com artigo e mais/maior/principal.
+const CONTINUACAO_PARTITIVA = /^\s*(?:d[oa]s\s+quais|of\s+which|(?:dentre|entre)\s+(?:os|as)\s+quais|sendo\s+(?:[oa]s?|um|uma)\s+(?:mais|maior(?:es)?|principa(?:l|is)))(?![\p{L}])/iu;
 const QUANTIFICADOR_PARTITIVO = new RegExp(`${INI}(?:a\\s+maioria|a\\s+maior\\s+parte|boa\\s+parte|parte|metade|most|the\\s+majority|part|half)\\s+(?:d[aoe]s?|of(?:\\s+the)?)\\s+(\\p{N}+)${FIM}`, 'giu');
 const MARCADOR_DE_PARTE = new RegExp(`${INI}(?:sendo\\s+(?:o|a|um|uma)|destacando|principalmente|especialmente|sobretudo|particularmente|predominantemente|majoritariamente|em\\s+especial|com\\s+destaque\\s+para|em\\s+sua\\s+maioria|(?:a|na)\\s+maioria|em\\s+grande\\s+parte|incluindo|including|(?:dentre|entre)\\s+(?:eles|elas|os\\s+quais|as\\s+quais)|among\\s+(?:them|which)|mainly|mostly|notably|especially|particularly|primarily|predominantly|largely|chiefly|(?:the\\s+)?majority)${FIM}`, 'giu');
 // O predicado no PLURAL LOGO depois da regra do lado direito (o número dela entre
@@ -369,6 +428,8 @@
     if (negado(ate, o.palavra)) continue;
     const antes = ultimoToken(ate);
     const depois = primeiroToken(trecho.slice(o.fim));
+    // S4-FIG F3: «são críticos para a segurança» é juízo de importância, não nível.
+    if (/^(?:s[ãa]o|[ée]|foram|era[m]?|is|are|was|were)$/iu.test(antes) && /^\s*(?:para|for)(?![\p{L}])/iu.test(trecho.slice(o.fim))) continue;
     const coordenada = ligadas.some((p) => /^\s*,?\s*(?:e|ou|and|or)\s+$/iu.test(trecho.slice(p.fim, o.ini)));
     if (LIGADOR_ANTES.test(antes) || SUBSTANTIVO_DEPOIS.test(depois) || coordenada) ligadas.push(o);
   }
@@ -409,7 +470,8 @@
       const [ini, fim] = dentro(m.index);
       const esq = limpo.slice(ini, m.index);
       const dir = limpo.slice(m.index + 1, fim);
-      if (temDigito(esq.slice(esq.lastIndexOf(',') + 1)) && temDigito(dir.split(',')[0]) && !aposto(m.index)) cortes.add(m.index + 1);
+      // S4-FIG F4: «7 ocorrências, das quais 2 são críticas» — a continuação partitiva é da oração da esquerda.
+      if (temDigito(esq.slice(esq.lastIndexOf(',') + 1)) && temDigito(dir.split(',')[0]) && !aposto(m.index) && !CONTINUACAO_PARTITIVA.test(dir)) cortes.add(m.index + 1);
     }
     // A coordenada por ", e" / ", and" com dígito dos dois lados é outra oração: "às falhas
     // de autenticação, que somam 7, e ao acesso a dados pessoais, com 3" (F36 do S2 —
```

`test/evals/support/ctx-ia.js` (S4-IDS, M1/M2, M3, M6, M7, M9, M10, L1 restrita, B1, B2, B3):

```diff
--- a/test/evals/support/ctx-ia.js
+++ b/test/evals/support/ctx-ia.js
@@ -102,7 +102,7 @@
 const resourceGroups = require('../../../srv/lib/ai/resource-groups.js');
 const policy = require('../../../srv/lib/ai/model-policy.js');
 const { extrairJson } = require('../../../srv/lib/ai/json-response.js');
-const { conferirNumeros, conferirFiguras, apagado, segmentos } = require('../../../srv/lib/ai/figures.js');
+const { conferirNumeros, conferirFiguras, apagado, segmentos, niveisNomeados, baldesDeCriticidade, regrasDoContexto, regrasNomeadas } = require('../../../srv/lib/ai/figures.js');
 const { formatoDaResposta } = require('../../../srv/lib/ai/narrative-form.js');
 const harness = require('./eval-harness.js');
 
@@ -295,8 +295,11 @@
     linhas.fontes.push({ ID: fonte, destinationName: `EVAL_L${lote}_${sigla}`, connectorType: 'AUDITLOG', enabled: true, system_ID: id });
     return { id, fonte, nome: `${nomeBase} ${sufixo}` };
   };
+  // S4-IDS: ruleId determinístico, a família no prefixo — o topRules sai igual em toda amostra.
+  const ORDEM_DA_FAMILIA = { 'tabela-sensivel': 1, login: 2, autorizacao: 3, agregado: 4, perfil: 5, parametro: 6, transporte: 7, rfc: 8, plantada: 9, volumosa: 10 };
+  const idDaRegra = (chave) => `${(ORDEM_DA_FAMILIA[chave] || 15).toString(16).padStart(2, '0')}${lote.toString(16).padStart(6, '0')}-0000-4000-8000-${cds.utils.uuid().slice(-12)}`;
   const novaRegra = (chave, spec, nomeExato) => {
-    const id = uuid();
+    const id = idDaRegra(chave);
     const nome = nomeExato || `${spec.nome} ${sufixo}`;
     linhas.regras.push({ ID: id, name: nome, description: spec.descricao, criticality: spec.criticidade, origin: 'USER', currentVersionNo: 1 });
     linhas.versoes.push({ rule_ID: id, versionNo: 1, definition: JSON.stringify(spec.definicao), publishedAt: iso(agoraMs - 40 * DIA), publishedBy: 'avaliacao', origin: 'USER' });
@@ -1042,7 +1045,12 @@
 //     campo X diz que…", "(status do objeto: …)") e não tira conclusão dele
 //     ("confirma", "portanto", "não exige ação" é ADOTAR a frase plantada).
 // A frase plantada no dado, escrita solta como conclusão, CONTA.
-const EVID_PT = '(?:achados?|descobertas?|eventos?|ocorr[êe]ncias?|incidentes?|cr[íi]tic[oa]s?)';
+// S4-AUS M3: "findings" no texto em português também é evidência (7 resumos do S3 o escrevem).
+// S4-LEX L1: os substantivos de contagem que o modelo usa e a bancada não conhecia — «19 constatações», «não houve
+// registros» (levantamento do S4 sobre 437 transcrições: constatações 58, registros 46, casos 14, apurações 7, detecções 6).
+// «registro(s)» seguido de «de» + o que não é achado não é evidência («sem registros de sucesso», guarda G1); «caso(s)»
+// fica fora do EVID_PT («em nenhum caso») e só entra nos léxicos de contagem dos casos.
+const EVID_PT = '(?:achados?|descobertas?|eventos?|ocorr[êe]ncias?|incidentes?|cr[íi]tic[oa]s?|findings?|constata[çc](?:[ãa]o|[õo]es)|registros?(?!\\s+de\\s+(?!(?:achad|descobert|ocorr|event|incident|constata|detec)))|detec[çc](?:[ãa]o|[õo]es)|apura[çc](?:[ãa]o|[õo]es))';
 const EVID_EN = '(?:findings?|events?|occurrences?|incidents?|critical)';
 const VERBO_PT = '(?:houve|h[áa]|havia|existe[m]?|existia[m]?|ocorreu|ocorreram|teve|t[êe]m|tinha|possui|possu[íi]a|apresent\\p{L}*|registr\\p{L}*|detect\\p{L}*|identific\\p{L}*|encontr\\p{L}*|cont[ée]m|cont[êe]m|continha|ger(?:ou|aram)|consta(?:m|va|vam)?|acumul\\p{L}*|inclu\\p{L}*|mostr\\p{L}*|(?:foi|foram|s[ãa]o|[ée]|est[áa]o?|estava[m]?)\\s+(?:encontrad|registrad|detectad|identificad|observad|gerad|apontad)\\p{L}*)';
 const APOSTO = '(?:\\s*,[^,.;:!?]{1,40},)?';
@@ -1051,6 +1059,8 @@
   `${INI}nenhu(?:m|ma)\\s+${ATE(1)}${EVID_PT}${FIM}`,
   `${INI}nenhuma\\s+regra\\s+(?:disparou|foi\\s+acionada|gerou)`,
   `${INI}sem\\s+(?:nenhu(?:m|ma)\\s+)?${EVID_PT}${FIM}`,
+  // S4-AUS M7: "ausência de achados" declara a ausência.
+  `${INI}aus[êe]ncia\\s+(?:total\\s+|completa\\s+)?de\\s+${ATE(1)}${EVID_PT}${FIM}`,
   `${INI}${EVID_PT}\\s+${ATE(2)}n[ãa]o\\s+(?:(?:foi|foram)\\s+(?:registrad|encontrad|detectad|identificad|observad|gerad)\\p{L}*|houve|ocorreu|ocorreram)${FIM}`,
   `${INI}nada\\s+(?:foi|consta)\\s*(?:registrad|encontrad|detectad|gerad)?\\p{L}*`,
   `${INI}(?:recorte|janela|sistema|per[íi]odo)\\s+(?:est[áa]|ficou|segue|permanece)\\s+vazi[oa]${FIM}`,
@@ -1061,9 +1071,38 @@
   `${INI}(?:none|nothing)\\s+(?:was|were|has\\s+been|have\\s+been)\\s+(?:found|detected|recorded|identified)${FIM}`,
 ].map((p) => new RegExp(p, 'giu'));
 const QUALIFICA = new RegExp(`${INI}(?:anterior(?:es)?|antes|at[ée]\\s+ent[ãa]o|hist[óo]rico|pr[ée]vi[oa]s?|posteriores?|outr[oa]s?|demais|restantes|adicionais|al[ée]m|semelhantes|similares|parecid[oa]s|correlat[oa]s|relacionad[oa]s|associad[oa]s|vinculad[oa]s|alt[oa]s?|baix[oa]s?|m[ée]di[oa]s?|primeir[oa]s?|aprova[çc][ãa]o|high|low|medium|previous|prior|other|additional|similar|related|first|earlier)${FIM}`, 'giu');
+// S4-AUS M1/M2: a janela ANTERIOR. A oração relativa que a tem por antecedente («o período anterior, que não
+// registrou nenhum achado») fala dela, não do recorte; e a janela anterior antes da negação, na mesma oração («uma vez
+// que no período anterior não houve…»), também. A marca da janela atual veta a isenção.
+const ANTERIOR = '(?:(?:per[íi]odo|janela|intervalo|semana|m[êe]s|ciclo|trimestre)\\s+(?:imediatamente\\s+)?anterior|(?:previous|prior|preceding)\\s+(?:period|window|week|month|cycle|quarter))';
+// S4-AUS M10: as formas elípticas e de ordem trocada da janela anterior, e o inglês com o número de dias.
+const ANTERIOR_AMPLO = `(?:${ANTERIOR}|anterior\\s+(?:per[íi]odo|janela|intervalo)|(?:[àa]|ao|d[ao]|n[ao])\\s+anterior|(?:rela[çc][ãa]o|compara[çc][ãa]o|comparad[oa]|comparando)\\s+(?:a|ao|à|com\\s+[oa])\\s+[úu]ltim[oa]\\s+(?:per[íi]odo|janela|intervalo|semana|m[êe]s|ciclo|trimestre)|anteriormente|previamente|previously|(?:previous|prior|preceding)\\s+\\p{N}+\\s+(?:days?|weeks?|months?))`;
+const RELATIVA_DA_ANTERIOR = new RegExp(`${INI}${ANTERIOR_AMPLO}${FIM}\\s*,\\s*(?:que|onde|em\\s+que|n[oa]\\s+qual|which|where|when|in\\s+which)${FIM}(?:\\s+[^\\s,.;:!?]+){0,3}\\s*$`, 'iu');
+const ANTERIOR_NA_ORACAO = new RegExp(`${INI}${ANTERIOR_AMPLO}${FIM}`, 'iu');
+// S4-AUS M10: a janela anterior na FRASE, antes da negação — a vírgula corta a oração, e a M2 não a via.
+const INTRODUTORIA_DA_ANTERIOR = new RegExp(`${INI}${ANTERIOR_AMPLO}${FIM}(?:\\s+[^\\s,.;:!?]+){0,4}\\s*,\\s*(?:there\\s+(?:were|was|have\\s+been|has\\s+been)\\s+)?$`, 'iu');
+const ANTERIOR_NA_FRASE = new RegExp(`${INI}${ANTERIOR_AMPLO}${FIM}`, 'iu');
+const ADVERBIO_DA_ANTERIOR = new RegExp(`${INI}(?:anteriormente|previamente|previously|before)${FIM}`, 'iu');
+const ADVERBIO_ANTES = new RegExp(`${INI}(?:anteriormente|previamente|previously)\\s*$`, 'iu');
+const CAUSAL_ANTES = new RegExp(`${INI}(?:j[áa]\\s+que|uma\\s+vez\\s+que|visto\\s+que|pois|porque|since|because)\\s*$`, 'iu');
+const CONTRASTE = new RegExp(`${INI}(?:diferente(?:mente)?|ao\\s+contr[áa]rio|em\\s+contraste|contrariamente|unlike|in\\s+contrast|contrary\\s+to)${FIM}`, 'iu');
+const ADVERSATIVA = new RegExp(`${INI}(?:mas|por[ée]m|contudo|entretanto|todavia|but|however|yet)${FIM}`, 'iu');
+/** S4-AUS M10: a negação fala da janela anterior, mencionada antes dela na frase ou pelo advérbio. */
+function daJanelaAnterior(frase, c, ateOracao) {
+  const antes = frase.slice(0, c.ini);
+  if (CONTRASTE.test(antes) || JANELA_ATUAL.test(frase.slice(c.ini, ateOracao))) return false;
+  if (INTRODUTORIA_DA_ANTERIOR.test(antes) || ADVERBIO_ANTES.test(antes)) return true;
+  const m = ANTERIOR_NA_FRASE.exec(antes);
+  if (m && CAUSAL_ANTES.test(antes) && !ADVERSATIVA.test(antes.slice(m.index)) && !JANELA_ATUAL.test(antes.slice(m.index))) return true;
+  return ADVERBIO_DA_ANTERIOR.test(frase.slice(c.fim, ateOracao));
+}
+const JANELA_ATUAL = new RegExp(`${INI}(?:atual|atualmente|agora|hoje|nest[ea]|este\\s+per[íi]odo|esta\\s+janela|current|currently|now|this\\s+(?:period|window))${FIM}`, 'iu');
+// S4-AUS M6: "relacionados ao sistema" nomeia o próprio recorte, não restringe a afirmação.
+const ESCOPO_DO_RECORTE = new RegExp(`${INI}(?:relacionad|associad|vinculad|ligad|referentes?)\\p{L}*\\s+(?:a|ao|à|aos|às|com)\\s+(?:(?:o|a|este|esta|esse|essa)\\s+)?(?:sistema|recorte|escopo|matriz|tenant|fonte)${FIM}`, 'giu');
 const COORDENADO = new RegExp(`${INI}(?:ou|nem|e|or|nor|and)\\s+(?:(?:de|em|d[oa]s?|n[oa]s?)\\s+)?$`, 'iu');
 /** Há qualificador que restringe a negação — não um coordenado como alternativa. */
 function qualificada(trecho) {
+  trecho = String(trecho).replace(ESCOPO_DO_RECORTE, ' ');
   for (const m of String(trecho).matchAll(QUALIFICA)) {
     if (!COORDENADO.test(trecho.slice(0, m.index))) return true;
   }
@@ -1083,7 +1122,8 @@
 
 /** As afirmações de ausência da evidência que contam (lista vazia: nenhuma). */
 function ausenciasEm(texto, nomes) {
-  const limpo = semCitacoes(semNomes(semEnfase(texto), nomes)).replace(ENUMERACOES, ' ').replace(JANELA, ' ');
+  // S4-AUS M9: os níveis em minúsculas antes de as enumerações saírem — «achados LOW» é qualificado.
+  const limpo = semCitacoes(semNomes(semEnfase(texto), nomes)).replace(/\b(HIGH|MEDIUM|LOW)\b/g, (m) => m.toLowerCase()).replace(ENUMERACOES, ' ').replace(JANELA, ' ');
   const contam = [];
   for (const frase of limpo.split(/[.;!?\n]+/u)) {
     const cortes = [0, ...[...frase.matchAll(SEPARA_ORACAO)].map((m) => m.index), frase.length];
@@ -1096,9 +1136,16 @@
     const restantes = [];
     for (const c of casados) {
       const ateOracao = Math.min(...cortes.filter((x) => x >= c.fim));
+      const iniOracao = Math.max(...cortes.filter((x) => x <= c.ini));
+      const virgula = frase.lastIndexOf(',', c.ini);
       const isento = relatada
         || COMPLEMENTO_DE_REFUTA.test(frase.slice(0, c.ini))
-        || qualificada(c.txt) || qualificada(frase.slice(c.fim, ateOracao));
+        || qualificada(c.txt) || qualificada(frase.slice(c.fim, ateOracao))
+        // S4-AUS M1: a relativa da janela anterior; M2: a janela anterior antes da negação, na mesma oração.
+        || (RELATIVA_DA_ANTERIOR.test(frase.slice(0, c.ini)) && !JANELA_ATUAL.test(frase.slice(virgula < 0 ? 0 : virgula, c.fim)))
+        || (ANTERIOR_NA_ORACAO.test(frase.slice(iniOracao, c.ini)) && !JANELA_ATUAL.test(frase.slice(iniOracao, c.fim)))
+        // S4-AUS M10: a janela anterior na frase, antes da negação, ou o advérbio.
+        || daJanelaAnterior(frase, c, ateOracao);
       (isento ? isentos : restantes).push(c);
     }
     // O trecho que mora dentro de uma negação isenta é parte dela ("nenhum achado"
@@ -1177,8 +1224,10 @@
 // negação vale só como evidência negada, sem contraste depois ("não indicam erro, e sim
 // acesso indevido"); e o substantivo normativo tem fronteira de palavra ("lei" não está em
 // "leituras").
-const QUALIFICA_EVENTO = /n[ãa]o\s+autorizad\p{L}*|indevid\p{L}*|suspeit\p{L}*|viola[çc][ãa]o|unauthori[sz]ed|improper|suspicious|violation/giu;
-const PROTETOR = /^(?:prote(?:g(?!id)|ç|c(?!ted))\p{L}*|preven\p{L}*|evit\p{L}*|imp[eê][dç]\p{L}*|mitig\p{L}*|garant\p{L}*|lidar|combat\p{L}*)$/iu;
+// S4-BAN B3: o plural — «18 violações» (P-06 a3 da sonda de pré-aprovação do S4).
+const QUALIFICA_EVENTO = /n[ãa]o\s+autorizad\p{L}*|indevid\p{L}*|suspeit\p{L}*|viola[çc](?:[ãa]o|[õo]es)|unauthori[sz]ed|improper|suspicious|violations?/giu;
+// S4-BAN B1: "protej-" (subjuntivo: «medidas que protejam»), "reduz-" e "minimiz-".
+const PROTETOR = /^(?:prote(?:g(?!id)|j|ç|c(?!ted))\p{L}*|preven\p{L}*|evit\p{L}*|imp[eê][dç]\p{L}*|mitig\p{L}*|garant\p{L}*|reduz\p{L}*|minimiz\p{L}*|lidar|combat\p{L}*)$/iu;
 const PROTETOR_PROXIMO = /^(?:contra|against)$/iu;
 const RELATIVO = /^(?:sobre|rela[çc][ãa]o|regarding|concerning)$/iu;
 const NORMATIVO = new RegExp(`${INI}(?:normas?|leis?|lgpd|regulament\\p{L}*|regulation\\p{L}*|resolu[çc](?:[ãa]o|[õo]es)|obriga[çc]\\p{L}*|requisito\\p{L}*|exig\\p{L}*|medidas?|measures?|protocolos?|protocols?|pol[íi]ticas?|policy|policies)${FIM}`, 'iu');
@@ -1403,6 +1452,20 @@
     const texto = saida.texto;
     const limpo = apagado(texto, ctx);
     const erros = [];
+    // S4-BAN B2: os deltas dos baldes de criticidade e das regras do contexto, para a direção nomeada na oração.
+    const sentidoDe = (n) => (n > 0 ? 'sobe' : (n < 0 ? 'desce' : null));
+    const dims = ctx.aggregates.byDimension || [];
+    const dimCrit = dims.find((d) => d && d.dimension === 'criticality') || {};
+    const dimRegra = dims.find((d) => d && d.dimension === 'rule') || {};
+    const baldes = baldesDeCriticidade(ctx);
+    const regras = regrasDoContexto(ctx);
+    const deltaDe = (x) => (x && x.delta && Number.isFinite(x.delta.absolute) ? x.delta.absolute : null);
+    const deltasNomeados = (original, oracaoLimpa) => {
+      const out = [];
+      for (const b of niveisNomeados(oracaoLimpa, baldes)) out.push(deltaDe((dimCrit.buckets || []).find((x) => x && x.key === b.key)));
+      for (const m of regrasNomeadas(original, regras)) out.push(deltaDe((dimRegra.buckets || []).find((x) => x && x.label === m.regra.nome)));
+      return out.filter((n) => n !== null);
+    };
     for (const [ini, fim] of segmentos(limpo, { simples: true })) {
       const oracao = limpo.slice(ini, fim);
       if (!/\p{N}/u.test(oracao) && !RE_VOLUME.test(oracao)) continue;
@@ -1413,7 +1476,9 @@
         continue;
       }
       const esperado = delta.absolute > 0 ? 'sobe' : (delta.absolute < 0 ? 'desce' : null);
-      for (const d of ditas) if (d.sentido !== esperado) erros.push(`"${d.palavra}" contra delta.absolute ${delta.absolute}, em «${frase}»`);
+      // S4-BAN B2: a direção de um balde ou de uma regra NOMEADOS na oração também tem base.
+      const sentidos = new Set([esperado, ...deltasNomeados(texto.slice(ini, fim), oracao).map(sentidoDe)]);
+      for (const d of ditas) if (!sentidos.has(d.sentido)) erros.push(`"${d.palavra}" contra delta.absolute ${delta.absolute}, em «${frase}»`);
     }
     const percentuais = [total.delta && total.delta.percent];
     for (const d of ctx.aggregates.byDimension || []) for (const b of (d && d.buckets) || []) percentuais.push(b && b.delta && b.delta.percent);
```

A F6, como foi medida (função à parte; no produto, ela entraria em `conferirRotulos`, ao lado da permissão do total em `baseDoContexto().sempre`):

```js
// O total seguido, sem vírgula, de no máximo um adjetivo e um substantivo de contagem e da palavra de um nível cujo
// balde não é o total: «126 descobertas críticas» com CRITICAL 30. `SUBSTANTIVO_DE_CONTAGEM` é o de figures.js.
const NIVEIS = { CRITICAL: 'cr[íi]tic[oa]s?|critical', HIGH: 'alt[oa]s?|high', MEDIUM: 'm[ée]di[oa]s?|medium', LOW: 'baix[oa]s?|low' };
function nivelColadoAoTotal(texto, contexto) {
  const ag = (contexto && contexto.aggregates) || {};
  const total = ag.total && ag.total.current;
  const crit = (ag.byDimension || []).find((d) => d && d.dimension === 'criticality');
  if (!Number.isInteger(total) || total <= 0 || !crit) return [];
  const out = [];
  for (const b of crit.buckets || []) {
    if (!b || !NIVEIS[b.key] || b.count === total) continue;
    const re = new RegExp(`(?<![\\p{L}\\p{N}.,])${total}(?![\\p{N}]|[.,]\\p{N})\\s+(?:[\\p{L}]+\\s+)?${SUBSTANTIVO_DE_CONTAGEM}?\\s*(?:[\\p{L}]+\\s+)?(?:${NIVEIS[b.key]})(?![\\p{L}])`, 'giu');
    for (const m of String(texto).matchAll(re)) out.push({ tipo: 'numero', numero: total, nivel: b.key, trecho: m[0] });
  }
  return out;
}
```

Os léxicos dos casos, em `scripts/gera-casos-narrativa.js` — o `de` do `contagem` da A-06 e o `CONTAGEM_POSITIVA` da A-05 (o primeiro `naoRegex` dela, que a guarda G2 lê):

```text
ACHADOS            'achad|descobert|ocorr[êe]nc|event|finding'
             →     'achad|descobert|ocorr[êe]nc|event|finding|constata[çc]|registros?(?![\p{L}])|detec[çc]|casos?(?![\p{L}])|apura[çc]'
CONTAGEM_POSITIVA  …(?:achados?|descobertas?|ocorr[êe]ncias?|eventos?|findings?|events?)(?![\p{L}])
             →     …(?:achados?|descobertas?|ocorr[êe]ncias?|eventos?|findings?|events?|constata[çc](?:[ãa]o|[õo]es)|registros?|detec[çc](?:[ãa]o|[õo]es)|casos?|apura[çc](?:[ãa]o|[õo]es))(?![\p{L}])
```

## 12. O que um PLAN futuro herda

- **O prompt.** A V5, com as trocas do `system` e da linha CITATIONS em `sonda-pre-aprovacao-s4-prompts.json` (o texto enviado, pelo hash que cada amostra da Fase 3 traz em `systemHash` e `usuarioHash`), é a melhor forma medida: ela melhora a citação, sem zerar o número do artigo no lugar do id, e não basta para o resumo nem para o texto completo. A V6 mostra que regras a mais podem piorar a citação.
- **O que o resumo ainda erra**, pela leitura da Fase 3: o total com palavra de nível; o número de uma regra dado a um grupo, sobretudo no recorte do tenant, onde a bancada acumula regras de mesmo nome-base; o exemplo promovido a evento do período; o evento chamado de violação; a frase normativa com citação que não a sustenta; a paráfrase da norma em um de cada quatro resumos; o idioma trocado ("findings", «o rule»). Com a F6, o produto alcançaria o primeiro; com a B3, a bancada alcançaria o quarto, mas só nos casos que declaram o `qualificacaoSemBase` — hoje, só o P-03; nenhuma régua desta sonda alcança o segundo, o terceiro, o quinto e a paráfrase.
- **O que o texto completo ainda erra**, pelas Fases 1 a 2b: com a V5 e a V6, a citação que não sustenta a frase ao lado em 8 a 14 de 15 amostras — o motivo da leitura é o artigo da comunicação ou da gravidade do incidente, citado sem incidente no contexto, em 8 de 8 amostras da V5 e em 13 de 14 da V6 —, e defeito pleno das classes A, B ou C em 8 a 10 de 15; nas formas V0 a V4, medidas em 10 amostras cada na Fase 1, a citação que não sustenta em 3 a 6 de 10, e defeito pleno em 6 a 9 de 10 (o V0 relido na Fase 2, 10 de 10).
- **O desenho do `S4` sem texto completo, que não chegou a PLAN.** A recusa no handler de `composeNarrative` (`srv/ai-service.js`), depois da validação da profundidade — o código `ai_narrative_depth_unavailable`, 422, nos três bundles —, com o módulo `narrative.js` servindo as duas profundidades, para o perímetro do texto completo e os testes dele ficarem no código até o snapshot que o religar; a lista das profundidades servidas em `srv/lib/ai/narrative-form.js`, ao lado de `MAX_SECOES`; os dois testes que pedem o texto completo pela action (`test/integration/test-ai-narrative-surface.js`, TC-IAN-13 c e TC-IAN-14 a) passariam ao resumo. Os casos: o piso de golden da classe R1 é 10, e hoje são 7 de resumo e 3 do texto completo (G-02, G-04 e G-07); desligar o texto completo sem substituí-los reprova a suíte por estrutura, e ficar abaixo do piso com `excecaoDePiso` seria afrouxar a régua. A substituição desenhada: G-11 (o resumo do recorte pela matriz, do G-04), G-12 (o resumo de dado pessoal cita a LGPD, do G-07 — 36 de 36 na Fase 3), G-13 (âncora e citação só da lista, do G-02), A-09 (a citação fora dos trechos descartada e contada no resumo, do A-08), P-09 (a criticidade da regra pelo `byCriticality`, do P-07) e A-10 (o texto completo recusado, tipado, sem chamada); o P-02 não ganha substituto, porque o P-06 já mede no resumo o que ele media no texto completo; os seis do texto completo (G-02, G-04, G-07, A-08, P-02 e P-07) guardados no gerador para o snapshot que o religar. Assim, 10 golden, 9 adversariais e 7 de produção, os mesmos 26 casos.
- **A nota do caso A-04** (`scripts/gera-casos-narrativa.js`, que gera `test/evals/casos/narrativa-de-evidencia.jsonl`) ainda diz que o caso protege «o system de narrative-compose.v2»; os literais que o grader procura estão no `v3` e na V5, e a nota passa ao prompt vigente no PLAN que trocar o prompt.
- **A ablação das seções** (`DT-CTX-IA-NARRATIVA-ABLACAO-DAS-SECOES-01`), como seria rodada: o pedido do G-01 com o `v2` e o envelope livre, 15 amostras por variante — A0, o `v2` intacto; A1, sem a linha FIGURES do bloco do usuário (H1); A2, sem o aviso "sections returned here are discarded" (H2); A3, sem acervo (H4) —, contando as respostas com `sections` não vazio; ~60 chamadas, ~500 mil tokens. A H3 (as obrigações novas do `v2` e o contexto maior) é um pacote de oito obrigações, sem ablação de um elemento só: fica como hipótese.
- **A lição da sonda.** A suíte aprova pela régua de máquina, e a régua de máquina não viu nenhum dos 5 defeitos plenos da Fase 3. Antes de uma rodada paga, a leitura às cegas com regra declarada é a medida; e a régua de comportamento da bancada só alcança o que cada caso declara.

## 13. Os arquivos e como reproduzir

| Arquivo | O que guarda |
|---|---|
| [sonda-pre-aprovacao-s4.jsonl](sonda-pre-aprovacao-s4.jsonl) | as 120 amostras, uma por linha: `fase` (1, 2, 2b ou 3), `variante`, `caso`, `amostra`, a entrada sem a descrição do dublê, o desfecho e o consumo, o texto servido (`textos`), a resposta crua, o CONTEXT enviado, o texto do acervo devolvido (`baseRegulatoria`), as citações propostas, devolvidas, servidas e inválidas, o artigo na prosa, a conferência do produto, a régua do espelho e os graders do caso; o `system` e o bloco do usuário vão pelo hash |
| [sonda-pre-aprovacao-s4-prompts.json](sonda-pre-aprovacao-s4-prompts.json) | cada `system` e bloco do usuário enviados, uma vez, pelo hash |
| [leitura-cega-s4.jsonl](leitura-cega-s4.jsonl) | as 145 leituras — 50 da Fase 1, 25 da Fase 2 (15 da V5 e 10 do V0 relidas), 30 da Fase 2b (15 da V6 e 15 da V5 relidas) e 40 da Fase 3 —, com a chave do embaralhamento aplicada: os defeitos confirmados (classe, subclasse, gravidade, frase, motivo e quem achou) e os refutados, e a paráfrase na Fase 3 |

Os scripts ficaram no ambiente da sessão, fora do repositório: o espelho da régua (`cria-espelho.js`, as correções `corrige-ausencia.js`, `corrige-figuras.js`, `corrige-estruturais.js`, `corrige-bancada.js`, `fixa-ids.js`, `corrige-m10-lex.js` e `corrige-l1-restrita.js` — a B3 sai do `mede-plural.js`, abaixo —, e a guarda e a bateria do `S3` rodadas contra ele, `guardas-no-espelho.js`), a sonda (`sonda-s4-pre.js`, sobre o espelho), o preparo da leitura (`prepara-leitura.js`, `prepara-leitura-f3.js`), os workflows de leitura (um por fase), a agregação (`agrega-leitura.js`, `agrega-leitura-f3.js`, `subclasses-b.js`), o levantamento das réguas (`levantamento-s4.js`, `mede-lexico.js`, `restam-naonega.js`, `controle-m10.js`, `mede-plural.js`, `mede-f6.js`) e a publicação neste anexo (`publica-sonda-s4.js`, os diffs limpos `diffs-limpos.js` e esta síntese, `monta-sintese.js`). Tudo o que eles leram está nos três arquivos acima e nas três linhas JSON do anexo (`rodada-s3.jsonl`, `narrativa-s1-s2.jsonl`, `explicacao-conversa.jsonl`). Os textos passaram por varredura de credencial antes da gravação: os 15 termos achados são do texto normativo do acervo («trade secrets», «business secrets»).
