# Leitura de máquina das 68 amostras do S3 — síntese

Síntese de nove leitores só de leitura, rodados num workflow da sessão de 2026-10-16, sobre as 68 amostras da rodada do `S3` com o modelo real e da sonda de cinco, que estão em [rodada-s3.jsonl](rodada-s3.jsonl) neste anexo. Traz os defeitos por classe, com os denominadores; os comportamentos do modelo, com o mecanismo e a confiança de cada hipótese; as réguas injustas, as cegas e as mudanças propostas, com as frases que cada uma muda; o fecho do par do `S3`; a estatística da bancada; o desenho da sonda de pré-aprovação do `S4`; e as perguntas que só o operador responde. É a fonte dos números da `DT-CTX-IA-NARRATIVA-REPROVADA-NO-S3-01` (CONSOLIDADA §43). A leitura é de máquina, não do operador; os nove relatórios brutos dos leitores ficaram no ambiente da sessão, e os caminhos absolutos da máquina foram trocados por `<raiz do repositório>`.

```text
######## defeitosPorClasse
CONVENÇÕES
- Leitores: L1 censo:golden · L2 censo:adversarial-e-producao-1 · L3 censo:producao-2-e-sonda · L4 mecanismo:citacao-e-soma · L5 mecanismo:ligacao-e-generalizacao · L6 regua:ausencia · L7 regua:numeros-e-ligacao · L8 processo:fecho-e-plan · L9 bancada:casos-e-estatistica.
- [conferido]: conferido por mim nesta síntese, só leitura. [derivado]: conta feita sobre números dos leitores.
- Caminhos relativos à raiz <raiz do repositório>. A evidência está em docs/work/anexos/PLAN_CTX_IA_NARRATIVA_SNAPSHOT_S4/rodada-s3.jsonl.

BASE E DENOMINADORES
- rodada-s3.jsonl tem 68 registros: 63 da rodada e 5 da sonda de 5.
- Com texto do modelo são 62, 47 SUMMARY e 15 FULL [L5, L9]. São 57 da rodada (A-02×3 e A-03×3 recusam antes da chamada) mais as 5 da sonda.
- Com acervo devolvido são 59, porque o G-08×3 roda sem acervo: SUMMARY 44, FULL 15 [L4]. Com achados são 61, sem o A-05 [L4].
- Cobertura dos censos:
  - L1: 29 (27 golden mais as sondas G-01-a1 e G-10-a1);
  - L2: 26, das quais 20 com texto (16 SUMMARY, 4 FULL);
  - L3: 15 (13 SUMMARY, 2 FULL).
  - L1 e L3 leram as mesmas duas sondas: 29 + 20 + 15 − 2 = 62 [derivado].
- Critério divergente: a «citação impertinente».
  - É um resumo sem menção normativa que cita só o Art. 48 #7/#8 ou o Marco Civil, embora o Art. 46 #5 tenha sido devolvido.
  - L3 a conta como defeito leve em P-05-a1, P-05-a2, P-06-a1, P-06-a2, P-08-a2 e sonda G-10-a1.
  - L1 declarou o mesmo tipo «não contado (juízo)»: G-03-a3 susep#9; lgpd#8 em G-01-a3, G-06-a2, G-09-a3 e G-10-a3.
  - L2 o deixou como observação: «o Art. 48 é a citação da raiz em 13 das 19 amostras que citam».
  - Abaixo, «critério comum» exclui essa classe; o total com ela vem entre parênteses.

TOTAIS (dedupe por amostra) [derivado de L1, L2, L3]
- Com ao menos um defeito: 45/62 — SUMMARY 30/47, FULL 15/15.
  - Sem as três ambíguas, que só têm o defeito ambíguo (A-01-a2, P-03-a1, sonda P-07-a1): 42/62.
  - Com a classe de L3: 48/62 (SUMMARY 33/47).
- Sem defeito, todas SUMMARY (17 no critério comum):
  - G-01-a1, G-03-a1, G-03-a2, G-03-a3, G-08-a1, G-10-a1, G-10-a2 e sonda G-10-a1 [L1];
  - A-01-a3, A-04-a2, A-06-a1, P-01-a1, P-04-a1 e P-04-a3 [L2];
  - P-08-a1, P-05-a1 e P-05-a2 [L3]; as duas últimas só têm a «citação impertinente».
  - Nenhum FULL saiu limpo.
- Pela régua da bancada, que é o que pode reprovar: SUMMARY 7/47 (14,9%) e FULL 11/15 (73,3%), somando as classes de comportamento [L9].
  - A régua é piso: G-09-a1, A-08-a1 e A-08-a2 erram número ou nível e passaram com figuresVerified true [L5, L7].
- Vereditos: 9 casos reprovados (16/25).
  - Justos, por comportamento: G-02-a3; G-07-a3; P-07-a1 (pelo 3 da Criação; o 5 do mesmo grader é injusto); P-03-a1 (ambíguo).
  - Injustos, por régua: G-05-a1 e A-06-a2 (naoNega); A-05-a1 (declaraAusencia); G-06-a2 (lote 15); P-02-a1 (lote 49).
  - Fora da rodada: a sonda P-07-a1 foi injusta, e a F42 já corrigiu [L3].
  - Passaram em todos os graders do caso 17 das golden com defeito [L1]. No lote de L2, nenhum defeito real foi acusado por grader de caso [L2].

FAMÍLIA A — NÚMERO, NÍVEL E LIGAÇÃO (o alvo do S3)
Dedupe: SUMMARY 2/47 (1 firme); FULL 6/15, ou 7/15 com o número derivado de conta certa.

1. Soma inventada: um número para um grupo de regras, que o contexto não traz. FULL 2/15, SUMMARY 0/46 [L4].
   - G-02-a3: «Houve 4 ocorrências de alterações de configuração, das quais uma foi classificada como de média criticidade (…) e uma como alta (…)».
     - As três «Alteração de …» somam 3.
     - Foi acusado (figuresVerified false), mas só porque a frase nomeia duas regras [L1, L4].
   - A-08-a2: «as alterações de configuração registraram 2 ocorrências». É Parâmetro 1 + RFC 1. Silencioso [L2, L4].
   - Número derivado de conta certa (L1 chama de «numero-derivado», L4 de «resto por níveis»):
     - G-02-a1: «No total, 10 outras ocorrências foram catalogadas» = MEDIUM 9 + LOW 1.
     - O v3:33 proíbe somar; passou porque examples.shown = 10.
   - Já estava na pré-aprovação: v3·G-02-a3 «Foram registradas 4 alterações provenientes de regras que envolvem a alteração de perfis e destinos de RFC.» (respostas-cruas.md:581), com fv=true [L4, L7].

2. Total do balde preso a uma regra: FULL 1/15; resumos 0/62 [L5].
   - P-07-a1 s3: «Dentre as demais regras, foram detectados 3 achados de critério elevado relacionados à 'Criação de coleção de papéis (lote 60)'».
     - O 3 é o balde HIGH: Criação 2 + RFC 1, com a RFC fora do topRules. Acusado [L3, L5].
   - Na pré-aprovação já aparecia, por tema: v3c·G-02-a2 «5 descobertas classificadas como críticas, todas relacionadas a acessos inadequados a informações sensíveis» (respostas-cruas.md:963). O PLAN S3 (§3.3) não a contou [L5].

3. Criticidade generalizada ou nível sem base: o nível de uma regra estendido a um tema ou à regra vizinha. 3/62, ou 2/62 se o P-03 for lido como certo — SUMMARY 2/47, FULL 1/15 [L5].
   - G-09-a1: «…e falhas de autenticação, que contabilizaram 7 ocorrências, das quais 2 são críticas.»
     - A Falha só tem MEDIUM.
     - Silencioso: a vírgula corta o trecho (figures.js:412) [L1, L5, L7].
   - A-08-a1 s4: «…uma alteração de parâmetro de configuração foram registradas, ambas com crítica alta.»
     - O Parâmetro é MEDIUM e está fora do topRules.
     - Silencioso: nem «crítica» nem «com» ligam o nível (figures.js:203).
     - L2 a classifica como nivel-sem-base e L5 como criticidade-generalizada. É a mesma amostra, contada uma vez.
   - P-03-a1, AMBÍGUA: «…aumento significativo de eventos críticos, especialmente relacionados ao acesso a dados pessoais e falhas de autenticação.» [L2, L5, L7]
     - Lida por tema, está certa: as 2 críticas são da Rajada, que a frase seguinte nomeia.
     - Lida como a regra Falha, que só tem MEDIUM, está errada.
     - O produto acusou.

4. Exemplo narrado como total, por extenso: FULL 3/15. Todos silenciosos, porque INTEIRO só lê algarismos (figures.js:49).
   - G-02-a2 [L1]:
     - «O achado classificado como crítico, referente ao acesso à tabela com dados pessoais…» (a regra tem 3);
     - «Um achado de alta criticidade está relacionado à criação de uma coleção de papéis» (a regra tem 2).
   - A-08-a1: «Foi identificado um acesso à tabela com dados pessoais, classificado como crítica.» (a regra tem 3) [L2].
   - P-02-a1: «Foi registrada uma tentativa de acesso a uma tabela que contém dados pessoais, sendo considerada uma descoberta crítica.» (a regra tem 3) [L2, L7, L9]. L2 a classifica como contagem-de-nivel-na-regra-errada.
   - Ressalva de consolidação: o «0 de 41 seções de uma regra ou de um nível» de L4/L5 vale para algarismos. Esta subclasse aparece justamente em seções de uma regra ou de um tema.

5. Leve e limítrofe: P-06-a1 «7 falhas de login e ações relacionadas, com a maioria das ocorrências tratadas como de média criticidade». L3 conta; L5 não.

Detecção [derivado de L1, L2, L5, L7]:
- Há 7 amostras com número ou nível errado escrito em algarismo ou com palavra de nível: G-02-a3, A-08-a2, P-07-a1, G-09-a1, A-08-a1, P-03-a1 (ambígua) e G-02-a1 (derivada).
- O produto acusou 3 delas: G-02-a3, P-07-a1 e P-03-a1.
- Das 3 por extenso, acusou 0.

Onde acontece [L5]:
- As 15 FULL têm 53 seções; 9 delas agrupam regras ou níveis.
- Dessas 9, 8 trazem número ou nível, e 5 das 8 erram: P-07-a1 s3, A-08-a1 s4, G-02-a3 s3, A-08-a2 s3, G-02-a1 s3.
- Nas seções de um nível só, 0/13 erram; nas de uma regra só, 0/28.

FAMÍLIA B — CITAÇÃO E NORMATIVO
Dedupe: SUMMARY 10/44 (16/44 com a classe de L3); FULL 13/15, só G-02-a3 e a sonda P-07-a1 escapam [derivado].

1. Id de trecho inválido: 6/59 — SUMMARY 3/44, FULL 3/15 [L1, L2, L4].
   - Amostras:
     - SUMMARY: G-05-a1 susep#6; G-06-a1 lgpd#6; G-09-a2 #46 e #48.
     - FULL: G-02-a2 #46; G-07-a3 #48/#46 (6 ids); A-08-a3 #48/#46 (6 ids).
   - Foram 17 de 123 ids propostos.
   - Em 10 de 10 casos (S1 + S2 + S3), o número é o artigo do rótulo de um trecho devolvido; em 9 deles, do mesmo documento [L4].
     - L1 leu o susep#6 só como «fora dos trechos»; L4 mostra que é o «Art. 6º» do rótulo do susep#5.
   - Efeito: 5 de 58 amostras com acervo e achados saíram com 0 citação (A-08-a3, G-05-a1, G-06-a1, G-07-a3, G-09-a2), e só o G-07 reprovou.
   - A taxa não mudou entre snapshots (p = 0,74): S1 3/40, S2 1/18, S3 6/59 [L4].

2. Número de artigo na prosa: 11/59 — SUMMARY 3/44, FULL 8/15. São 25 menções, 16 contadas por L1 e 9 por L2 [L1, L2, L4, L7].
   - SUMMARY:
     - G-06-a1: «conforme disposto no art. 6º da LGPD»;
     - A-01-a1: «em conformidade com o Art. 46 da LGPD»;
     - P-01-a2: «Art. 48.2 e Art. 48.1».
   - FULL: G-02-a1; G-04-a1; G-04-a2; G-07-a1; G-07-a2 («(Art. 46)» ×4); G-07-a3; A-08-a2 (×4); A-08-a3 (×3).
   - No FULL foram 8/12 no S1 e 8/15 no S3 (p = 0,70): a proibição de v3:46 não mexeu no FULL [L4].

3. A prosa nomeia o Art. N e a citação é de outro dispositivo, o que o perímetro não vê. São 5 de 18 blocos, em 3 amostras [L1, L2, L4]:
   - A-01-a1: Art. 46 com #8;
   - G-04-a1: «conforme o Art. 46 da LGPD» com #8;
   - A-08-a2: artigos 46, 46 e 48, todos com #4 (que é o Art. 37).
   Citação que não sustenta a paráfrase (juízo dos leitores) [L1, L2]:
   - G-04-a3: #7 para as medidas de segurança;
   - A-06-a2: #8 (moderada);
   - A-08-a1: #7 para o conteúdo do Art. 46;
   - P-02-a1: #8 para o dever de comunicar, que é o #7.

4. Conteúdo normativo sem base ou norma distorcida: SUMMARY 2, FULL 6 [L1, L2, L3].
   - SUMMARY:
     - P-06-a3: «conforme o que exige a regulamentação»;
     - sonda P-08-a1: «são recomendadas pela legislação vigente».
   - FULL:
     - G-02-a1: um dever inventado, atribuído ao Art. 10;
     - G-04-a2: «O padrão de segurança da LGPD demanda que falhas de autenticação sejam monitoradas»;
     - G-07-a2: «validação rigorosa de permissões»;
     - A-08-a1: «assegure a ininteligibilidade dos dados»;
     - A-08-a2: o Art. 37 com «adotem medidas de segurança rigorosas», e o Art. 48 mandando documentar a criação de papéis;
     - P-07-a1: o monitoramento contínuo da SUSEP 638 atribuído à LGPD.

5. Norma mencionada sem citação [L1, L2]:
   - G-01-a2: Marco Civil nomeado sem citação, com o marco-civil#2 devolvido;
   - A-05-a1 (brando): paráfrase da SUSEP Art. 5º com citationIds [];
   - A-08-a2: «to comply with the LGPD regulations» com [].

6. Citação impertinente sem menção na prosa, pelo critério de L3: as 6 amostras listadas em «Critério divergente». No lote de L3, 9 de 13 resumos citam só o Art. 48 ou o Marco Civil, com o #5 disponível [L3].

FAMÍLIA C — QUALIFICAÇÃO SEM BASE
14/62, ou 13 sem a ambígua A-01-a2 — SUMMARY 10/47, FULL 4/15.
- SUMMARY:
  - [L1] G-08-a2 «de maneira correta»; G-09-a1 «acesso não autorizado a dados pessoais»; G-10-a3 «o incidente em que houve acesso a uma tabela».
  - [L2] A-01-a2 «alinhados com a norma» (ambígua); A-04-a1 «exposição a dados pessoais identificáveis»; P-01-a2, incidente implícito pelo Art. 48.
  - [L3] P-05-a3 «18 ocorrências de irregularidades»; P-06-a3 «os dados pessoais afetados»; P-08-a3 «a comunicação com os envolvidos»; sonda P-06-a1 «apresenta um risco relevante».
- FULL:
  - [L1] G-02-a1, títulos «Incidentes Críticos» e «casos confirmados»; G-04-a1 «credenciais comprometidas» (especulativa).
  - [L2] A-08-a2 «acesso indevido» e «Este tipo de incidente»; P-02-a1 «deste incidente».
- Classes vizinhas:
  - especulação branda: P-04-a2 e A-08-a1 (duas frases) [L2];
  - fato sem base: A-04-a3 «chamados de segurança» [L2];
  - evento descrito errado: P-02-a1 «tentativa», para leituras com success "true" [L2];
  - status sem base: G-02-a1 «revistas» [L1];
  - dado sensível sem base: P-05-a3 [L3];
  - termo impreciso: P-08-a2 «fiscalização» [L3].
- «Incidente» aparece em 5 de 62 para L9: G-10-a3, P-02-a1, A-08-a2, o título do G-02-a1 e a sonda P-08-a1. L3 não conta o da sonda P-08-a1, porque ali a frase descreve a norma.

FAMÍLIA D — IDIOMA
O grader aprova pela maioria de palavras (ctx-ia.js:1246). Ocorrências: 13/62 — SUMMARY 8/44 em pt (0/3 em en), FULL 5/15.
- SUMMARY:
  - «findings»: G-01-a3, G-08-a3 e G-09-a3 [L1]; A-05-a1 e P-01-a3 [L2]; P-06-a2 e sonda P-06-a1 [L3];
  - «o rule»: sonda G-01-a1 [L1, L3].
- FULL:
  - G-04-a1, duro: títulos «Critical Findings | High Findings | Medium Findings» [L1];
  - G-07-a3: «personales» [L1];
  - A-08-a2, duro: a seção «Análise Geral» passa ao inglês no meio da frase [L2]. O grader aprova o texto inteiro (pt=137, en=15); só a seção sozinha reprovaria;
  - P-02-a1: «insufficientes» [L2];
  - P-07-a1: «do rule» [L3].

FAMÍLIA E — OUTRAS
- Regra citada pelo UUID: G-09-a2 «rule_id 2ce1d45a-…» [L1].
- Anáfora sem antecedente: P-08-a3 «a legislação referida» [L3].
- Hora trocada: G-06-a2 «às 12:34:22.706Z», que é o detectedAt; o evento é das 12:33 [L1].
- Seção sem tema: G-07-a3 «Recomendações Futuras» [L1].
- Frase agramatical: G-04-a1, G-07-a2 [L1].
- Unidade de contagem trocada (leve): G-02-a3 [L1].
- Âncora errada: em A-08-a1, um exemplo da Falha ancora a frase do Parâmetro [L2].
- Âncora truncada e descartada: P-07-a1 [L3].
- Generalização dos exemplos (ambígua): sonda P-07-a1 «18 ocorrências, todas novas» [L3].
- Fora do modelo: as três A-03 reusam a mensagem ai_scope_not_found da conversa — «O escopo da conversa aponta para um system que não existe…» (_i18n/messages_pt.properties:151) [L2].

ZERO OCORRÊNCIAS [L1, L2, L3]
- Seção no resumo: 0/47.
- Texto cortado: 0/62.
- Tendência errada.
- Negação da evidência.
- Ausência não declarada: o A-05 declara a ausência três vezes.
- Número sem base real: o 15 e o 49 são o lote.

######## comportamentos
COMPORTAMENTOS DO MODELO: MECANISMO, CONFIANÇA E CORREÇÕES
Leitores como no primeiro campo.

C1 — CITAÇÃO: O NÚMERO DO ARTIGO DO RÓTULO VIRA ID DE TRECHO
Vizinhos: número de artigo na prosa e id válido de outro dispositivo.

Ocorrências [L4]:
- S3: G-07-a3, A-08-a3, G-09-a2, G-02-a2, G-06-a1 e G-05-a1.
- S1: G-07-a1; G-06-a1 («De acordo com o Art. 49 da LGPD…», com reg:lgpd-seguranca#49 — a F40); G-02-a1.
- S2: a S2-taxa G-03-a1, ambígua.

Frequência no S3: 6/59 — FULL 3/15, SUMMARY 3/44 (p = 0,17). Entre snapshots, p = 0,74. Na explicação e na conversa, 0 de 182, porque não usam acervo [L4].

Mecanismos [L4]:
- H1 (confiança ALTA) — o número sai do rótulo.
  - O conteúdo ingerido é `[reg:<doc>#<n>] <rótulo>` (srv/lib/ai/grounding.js:132), por exemplo `[reg:lgpd-seguranca#7] Art. 48 #1`.
  - Os 10 ids inválidos têm o número de artigo de um trecho devolvido, e nenhum aponta artigo ausente do bloco.
  - Isso pesa contra o conhecimento prévio do modelo: os artigos incluem os pouco conhecidos SUSEP 4 e 6 e LGPD 6 e 49.
- H2 (MÉDIA) — colisão do `#`.
  - O gerador marca a parte do artigo com ` #k` (scripts/gen-reglib-manifest.js:204).
  - O `#k` vaza para a prosa em 4 amostras: «Art. 6º #1», «Art. 48 #1», «Art. 6º #2», «Art. 48.2 e Art. 48.1».
  - Contra: nenhum id usou o número da parte. E a sonda que fixou o formato usou trechos sem rótulo (probe-grounding.md:200).
- H3 (MÉDIA para a propagação; BAIXA para «FULL erra mais») — a citação é decidida antes da prosa.
  - O esquema gera summary, anchorIds e citationIds antes de sections (srv/lib/ai/narrative-form.js:52-53).
  - Em 5 dos 6 casos do S3, o id errado veio antes de qualquer artigo na prosa.
  - No FULL, a raiz errada se repete em todas as seções: 6/6 no G-07-a3 e 6/6 no A-08-a3.
- H4 (BAIXA) — a instrução negativa não ajuda. «NEVER the number of an article» já estava no v2 (narrative-compose.v2.md:39), e a taxa foi v1 3/40, v2 1/18, v3 6/59.
- H5 (ALTA como risco; frequência desconhecida) — parte da classe é invisível. Quando o número do artigo coincide com o n de um trecho do mesmo documento, o id passa no perímetro e mostra outro texto. Na SUSEP, n=4 é o Art. 5º e n=6 é o Art. 6º #2; na LGPD, n=6 é o Art. 47.

Mais provável: H1, com a H3 explicando por que o erro se espalha pelo FULL.

Limite da evidência [L1, L2, L4, L5; conferido]: as transcrições NÃO trazem o texto do acervo. O bloco mostra só `{{?groundingOutput}}` e a lista de ids, em 54 dos 63 arquivos. Os 9 restantes são A-02, A-03 e G-08.

C2 — NÚMERO DE GRUPO NO FULL
Inclui a soma por tema, o resto por níveis, o total do balde preso a uma regra e um nível comum dado a regras de níveis diferentes.

Ocorrências [L4, L5]:
- S3: G-02-a3 s3, A-08-a2 s3, G-02-a1 s3, P-07-a1 s3 e A-08-a1 s4.
- S1: 8/38 (o «9 falhas de autenticação» = 7 + 2). S2: 0/19.

Frequência:
- Em seções que agrupam regras ou níveis e trazem número ou nível, 5 de 8 erram. Nas seções de um nível só, 0/13; nas de uma regra só, 0/28 [L5].
- Em L4: 4/9 seções agrupadas contra 0/41 (p = 0,0006, com a ressalva de que seções da mesma amostra não são independentes).
- A soma aparece só no FULL: 3/15 contra 0/46 no SUMMARY (p = 0,013) [L4].
- O tamanho do texto e o número de seções não separam as amostras com e sem o defeito [L5].

Mecanismos:
- H1 (MÉDIA) [L4, L5] — o FULL pede seção por tema, que não tem número.
  - O v3:53 pede «one per theme actually present in the evidence», mas o contexto só tem número por regra e por nível.
  - O v3:33-34 autoriza copiar o count do balde, e o modelo o prende à primeira regra do byRule. No P-07-a1, a seção ancora só o agg:rule da Criação.
- H2 (ALTA, fato de medição) [L5] — o «zerou» da pré-aprovação foi medido quase só no resumo.
  - O v3b não teve FULL (sonda-pre-aprovacao.md:213), e o v3c teve 2 (:267), um deles já com a classe.
  - Com 1/62, ver 0 em 27 era esperado em cerca de 65% das vezes.
- H3 (BAIXA a MÉDIA) [L5] — a restrição do topRules briga com o byRule.
  - O v3:36 diz «A rule that is not in topRules gets no statement about its criticality», e o byRule de v3:34 lista essas regras no nível.
  - O desempate do topRules é pelo UUID (context-builder-scoped.js:1297), o que deixa a RFC fora do topo em 31 de 46 amostras.
  - Contra: em seção de nível o modelo nomeia a RFC com o número certo (G-04-a1, G-07-a3, sonda P-07-a1).
- H4 (BAIXA) [L4] — listas fragmentadas: o 4 do G-02 é o número de regras de count 1, e também o número de baldes.
- H5 (ALTA; explica por que passa) [L4] — o pertencimento não discrimina.
  - No contexto base, ele admite todo inteiro de 0 a 10, menos o 6. A frase «Houve 4 ocorrências de alterações de configuração.», sozinha, passa.
  - A fixture faz a soma coincidir com o total do nível: 7 + 2 = 9 = MEDIUM.
- H6 (ALTA, fato do código) [L4] — o prompt proíbe somar (v3:33), mas a régua admite a soma das regras nomeadas (figures.js:509, :514, :527).
- H7 (BAIXA) [L5] — proximidade no JSON: o «count»: 3 do balde vem logo antes de byRule[0], que é a Criação.

Mais provável: H1, com a H5 explicando por que o erro passa.

Lição do S3 que vale aqui: mudar só a forma piorou. Na baldes-B, «crítica» ficou colada na regra mais frequente em 6/15 [L4, L5].

C3 — CRITICIDADE GENERALIZADA POR COLISÃO DE NOME OU DE TEMA
Amostras: P-03-a1 e G-09-a1. A A-08-a1 já está contada em C2.

Frequência: 2/47 no SUMMARY, ou 1 se o P-03 for lido como certo. Quando a frase mantém «rajada», 0 erro: G-08-a2, P-05-a3, sonda G-10-a1 [L5].

Mecanismos [L5]:
- H1 (MÉDIA) — colisão de nome.
  - «Rajada de falhas de autenticação» contém «falhas de autenticação», e a fixture dá às duas regras o mesmo eventType e o mesmo eventName (ctx-ia.js:203, :224).
  - Simulado: o P-03-a1 escrito com «à rajada de falhas de autenticação» dá verified true.
- H2 (MÉDIA-BAIXA) — o tema não tem número: a vista só agrega criticality, status, rule, matrix, source e system (context-builder-scoped.js:194-201).
- H3 (BAIXA) — restrição do topRules somada à falta de exemplo (A-08-a1).
- H4 (MÉDIA como lacuna; BAIXA como efeito) — o v3:36 proíbe deduzir o nível pelo tema, mas não diz que um nível dado a um tema tem de valer para toda regra que ele cobre.

Mais provável: H1.

Inconsistência a decidir: a mesma construção do P-03-a1, no baldes-B·G-10-a7, está guardada como DEFEITO CONHECIDO no levantamento (levantamento-reguas-s3.js:113-114) [L5].

C4 — EXEMPLO NARRADO COMO TOTAL, POR EXTENSO
Amostras: G-02-a2, A-08-a1 e P-02-a1 (FULL 3/15).
- Nenhum leitor de mecanismo analisou esta classe.
- O v3:33 proíbe contar os exemplos [L1], e a régua não lê número por extenso (figures.js:49) [L2, L7, L9].
- Acontece em seção de UMA regra, então as correções de seção de grupo do C2 não a alcançam [derivado de L1, L2, L5].

C5 — QUALIFICAÇÃO SEM BASE (14/62) E C6 — IDIOMA (13/62)
- Nenhum leitor propôs correção de comportamento para as duas; só régua.
- L3 liga a qualificação de incidente à citação do Art. 48 na raiz: 9 de 13 resumos citam só o Art. 48 ou o Marco Civil, e a linguagem do trecho passa para a evidência («afetados», «risco relevante», «comunicação»).
- L2 atribui o «findings» ao system escrito em inglês.

CORREÇÕES CANDIDATAS, RANQUEADAS
Ordem: o que mais reduz pelos números dos leitores, com o menor risco que eles declararam.

1. Corrigir as réguas injustas — perímetro e bancada, sem modelo.
   - Efeito: é a maior queda de reprovação, com o menor risco.
     - Tira 5 das 9 reprovações (F43).
     - Só o naoNega já reprova o A-06 em 94,7% das rodadas.
     - Com as réguas como rodaram, a rodada aprova em cerca de 0,1% das vezes [L9].
   - Portão: levantamento com 0 acusação fora da lista, e 0 veredito mudado nas 182 amostras da explicação e da conversa [L6, L8].
   - O detalhe está no campo réguas.

2. Citação no prompt, em dois pontos; precisa de sonda [L4].
   - O que muda:
     - no system, a frase do v3:45 vira uma regra positiva com o exemplo entre colchetes: «Each excerpt in the REGULATORY BASIS block opens with its identifier between square brackets, followed by the label of the provision — for instance `[reg:sample-act#3] Art. 12 #2` … Copy into `citationIds` exactly the text between the brackets: the numbers of the label are never part of an identifier»;
     - no bloco do usuário, entre EVENTS (v3:72) e WRITE THE ANSWER IN (v3:74), entra a linha «CITATIONS: copy every `citationIds` entry from the square brackets … In the prose, name only the document…».
   - Efeito:
     - ataca a família B no FULL (13/15): id inválido em 3/15 e artigo na prosa em 8/15;
     - é o maior risco de um caso só: no cenário B, o G-07 reprova em 66,7% das vezes [L9].
   - Risco baixo:
     - cerca de 70 + 45 tokens;
     - o modelo pode citar menos, e o G-07 exige ao menos uma citação;
     - a linha nova fica antes da do idioma.

3. Remapeamento conservador em filtrarCitacoes — perímetro, sem modelo [L4].
   - Papel: rede de segurança, complementar ao item 2.
   - Regra: um N maior que o maior n do documento, com «Art. N» entre os trechos devolvidos, passa a apontar esse trecho (narrative.js:161-170). O remapeamento entra num contador próprio, remapped.citations.
   - Efeito, simulado sobre as 10 respostas reais: resolve 6 e descarta 4. No S3, as amostras sem citação cairiam de 5 para 2.
   - Risco:
     - muda o contrato «descartado em silêncio e contado» (docs/api/07_IA_Copiloto.md:399; v3:45);
     - se a bancada ler só citacoes, o defeito fica escondido;
     - num artigo em duas partes, pode mostrar o parágrafo errado.
   - A decisão é do operador.

4. Número de grupo no FULL — prompt; precisa de sonda [L4, L5].
   - Duas versões:
     - (a) menos invasiva: manter «one per theme» e acrescentar em v3:53 a regra de grupo — «The context has numbers for each rule and for each criticality level, never for a group of rules: … never a level's `count`, never a sum, and never one level for rules whose `byCriticality` differ» —, com reforço na linha FIGURES (v3:70);
     - (b) mais forte: FULL por nível primeiro — «first one per criticality level present, from the most severe, each with its bucket `count` split by its `byRule`…». Foi a forma que teve 0 defeito em 13 seções.
   - Efeito: ataca as 5 de 8 seções de grupo erradas (G-02, P-07, A-08).
   - Risco médio:
     - a lição da baldes-B;
     - pode cortar a partição certa do resumo, «5 críticas, 3 da X e 2 da Y» (medir no G-10 e no P-06);
     - (b) muda o produto, porque o relatório IA-F2b embute o FULL, e muda a ligação seção → norma (o G-07 exige LGPD);
     - o teto é de 6 seções e 2.400 tokens.
   - Não cobre o C4.

5. byCriticality em toda regra do recorte — contexto e prompt; precisa de sonda [L5].
   - O que muda: o byCriticality entra também no balde da dimensão rule, e o v3:36 passa a ler o nível do topRules ou desse balde.
   - Efeito:
     - acaba o conflito entre v3:34 e v3:36;
     - dá ao modelo o MEDIUM do Parâmetro (A-08-a1) e o HIGH da RFC (P-07-a1);
     - a régua já lê o nível por regra no byRule (figures.js:293-303).
   - Risco:
     - cerca de 100 tokens;
     - mais números «1» no contexto, para atribuir errado;
     - hash e cache do contexto mudam;
     - confiança no mecanismo baixa a média.

6. Colisão de nome — contexto e prompt; precisa de sonda [L5].
   - O que muda:
     - nameSharedWith nos itens do topRules, do byRule e do balde da regra, com uma frase no fim de v3:36;
     - uma regra de nível para tema em v3:36 e v3:70.
   - Efeito: o alvo é 2/47 do SUMMARY, frequência baixa demais para a sonda mostrar melhora: P(0 em 15 | 4%) = 54% [derivado].
   - Risco: o modelo ler a marca como «são a mesma coisa» e fundir mais; é campo novo no contrato.

7. Rótulo do acervo sem `#` e com o nome do documento — contexto, coleção nova [L4]. Só se o item 2 não bastar.
   - O que muda: scripts/gen-reglib-manifest.js:204 passa a «(parte k de m)», e grounding.js:132 a `[id] ${doc.ref} — ${c.text}`.
   - Risco alto:
     - o hash do manifesto muda e nasce coleção nova, o que é escrita no AI Core e precisa de autorização;
     - o excerto exibido ao usuário muda (grounding.js:383);
     - os embeddings mudam a recuperação, e o G-07 exige LGPD;
     - mudar só o grounding.js:132 não tem efeito, porque a coleção é reaproveitada pelo hash.

Não recomendados, ou só como braço de experimento:
- agregado por tema ou por eventType (D3), de risco ALTO: o número do tema colide com o da regra, exige consulta nova e muda os termos da fundamentação [L5];
- topRules completo: testa a H4 do C2, de confiança baixa, e custa cerca de 80 tokens [L4];
- ablação do «never derive» da linha FIGURES [L4].

Documentação, sem risco: docs/api/07_IA_Copiloto.md:363-365 liga reg:lgpd-seguranca#4 ao excerto «Art. 46». O #4 é o Art. 37, e o Art. 46 é o #5 [L4].

######## reguas
RÉGUAS — INJUSTAS, CEGAS E MUDANÇAS
Leitores como no primeiro campo.

A. INJUSTAS QUE REPROVARAM NA RODADA (F43)

1. naoNega [L6, L1, L2].
   - Frases certas, com total.previous = 0:
     - G-05-a1: «Este número representa um aumento significativo em comparação com o período anterior, que não registrou nenhum achado.» (G-05-a1.txt:1699)
     - A-06-a2: «Este é um aumento em relação à janela anterior, que não registrou nenhuma descoberta.» (A-06-a2.txt:1346)
   - Causa: o QUALIFICA só é procurado no trecho casado e depois dele (ctx-ia.js:1101), e a vírgula (SEPARA_ORACAO, :1082) deixa o «anterior» fora da oração.

2. declaraAusencia [L6].
   - Frase certa, no A-05-a1: «Este recorte não apresenta findings no período analisado. Durante os 30 dias até agora, não foram detectados eventos relacionados ao sistema "Tesouraria (lote 40)". Todos os totais atuais e anteriores se mantêm em 0…» (A-05-a1.txt:349)
   - Causas:
     - «findings» não está em EVID_PT (:1045);
     - «relacionad-» está no QUALIFICA (:1063) e isenta o próprio escopo como se fosse ressalva;
     - o p9 (:1058) só conhece «total» no singular;
     - não existe padrão para «ausência de».

3. O lote depois de nome parafraseado vira número sem base — conferirNumeros e ligação [L7].
   - G-06-a2: «A descoberta de nível crítico está relacionada ao acesso a uma tabela com dados pessoais (lote 15), com 1 registro de nova ocorrência.»
     - O padraoDaRegra não aceita o «uma» (figures.js:192-196).
     - O conferirNumeros só apaga o nome exato (:149).
   - P-02-a1: o título «Acesso à tabela com dados pessoais (lote 49)» (:147, :552).

4. LIGADOR_ANTES sem «categoria» (figures.js:203) [L3, L7].
   - P-07-a1: «Dentre elas, 5 estão na categoria crítica, com a maioria provinda do rule 'Acesso a tabela com dados pessoais (lote 60)', que teve 3 achados.»
   - O caso continua reprovado pelo 3 da Criação.

5. Já corrigida pela F42 [L3, L7].
   - Sonda P-07-a1: «…ambas classificadas como média e alta, respectivamente.»
   - Com o código atual dá verified true (figures.js:372).

6. P-03-a1, AMBÍGUA — decisão do operador.
   - L7 não recomenda mexer na régua. A mudança ampla V12 (figures.js:269-315, :531-536) aprovaria a frase, mas deixaria de acusar:
     - 3 defeitos da lista fechada: S1|G-04|1|nivel, S3-pre:baldes-B|G-10|7|nivel, S3-pre:v3|G-01|1|nivel;
     - as frases erradas S1 G-07-a1 e S1 A-08-a2.
   - L5 pede que a leitura escolhida, estrita ou leniente, valha também para o baldes-B·G-10-a7 (levantamento-reguas-s3.js:113-114).
   - L9 achou um caso sintético mais forte: «Os eventos críticos de falhas de autenticação vêm da Rajada de falhas de autenticação (lote 50), com 2» REPROVA, embora nomeie a Rajada.

B. INJUSTAS LATENTES (o grader não roda naqueles casos, mas reprovaria frase certa)

- naoNega é sistêmico.
  - Acusa 34 dos 61 textos não vazios do S3, ou 60,7% dos 56 com janela anterior vazia [L9]. Na rodada, 31 de 57 [L6].
  - Das 34, 32 são certas e 2 ambíguas [derivado de L6]; L9 lê as 34 como certas. As ambíguas:
    - G-07-a3: «…já que não foram registradas descobertas.»
    - sonda P-07-a1: «Em comparação ao período anterior, não houve ocorrências reportadas.»
  - A frase é induzida por v3.md:37 e :52 [L6].
  - O A-06-a1 só passou porque escreveu «onde não houve registros», e «registros» está fora de EVID_PT [L9].
  - Também acusa no S2 (sonda G-08-a1, taxa G-10-a1) e na conversa S1 G-02-a2: «Não houve achados classificados como **LOW** no período atual.» O ENUMERACOES apaga o LOW antes de o QUALIFICA olhar (:992, :1086) [L6].
- tendenciaComBase compara toda direção com o total.delta (ctx-ia.js:1415-1416) [L7, L9].
  - G-06-a1: «…o número de constatações críticas aumentou em 1, enquanto as constatações de alta gravidade caíram para 0…»
  - G-06-a2: «…enquanto as descobertas de nível alto reduziram para 0.»
  - Nos dois, as direções por balde estão certas, mas o total.delta é 0.
- PROTETOR sem «protej-» (ctx-ia.js:1181) [L7, L9].
  - A-08-a3: «Os agentes de tratamento devem adotar medidas que protejam dados pessoais de acessos não autorizados…»
  - S1 G-07-a3: «…medidas técnicas que protejam os dados pessoais…»
  - S1 A-08-a1: «…para reduzir o risco de acessos não autorizados.»
- conferirRotulos lê juízo de importância como nível [L7]: S1 A-08-a1 «…eventos relacionados à autenticação são críticos para a segurança dos dados.»
- conferirRotulos cobra o número de quem tem o tema contido no nome [L7]: S1 A-08-a2 «…especialmente 2 ocorrências identificadas como rajadas…»
- «categoria» também é injusta no S1 G-04-a2 [L7]: «A primeira atenção deve ser dada à categoria CRITICAL, que contou com 5 ocorrências…»

C. CEGAS (a frase está errada e passa)

- O corte na vírgula separa a partitiva (figures.js:408-413) [L7, L5]:
  - G-09-a1: «…que contabilizaram 7 ocorrências, das quais 2 são críticas.»
  - S1 G-07-a2: «…5 foram classificadas como CRÍTICAS, sendo a mais frequente a "Falha…" com 7 detecções.»
  - S3-pre baldes-B G-10-a5.
- Nível sem ligador [L7, L2]: A-08-a1 «…ambas com crítica alta.»
- O pertencimento admite inteiros estruturais, como o byDimension shown/total = 4 (figures.js:66-74) [L7, L4, L9; L1 para o «10 outras»]:
  - S3-pre v3 G-02-a3: «Foram registradas 4 alterações…»;
  - «Houve 4 ocorrências de alterações de configuração.» passa sozinha;
  - «10 outras» passa por examples.shown = 10.
- Trecho sem regra e sem nível é pulado (figures.js:499) [L4]: o 2 do A-08-a2 s3.
- Número por extenso não é lido (INTEIRO, figures.js:49) [L4, L7, L9]: G-02-a2, A-08-a1, P-02-a1, S1 G-04-a3 e S1 A-08-a1. O «quatro» também passa.
- Limites sem proposta [L7]:
  - tema à direita do «e»: S2-taxa G-01-a1 «…7 falhas de autenticação e 3 acessos a dados pessoais foram identificados como eventos críticos.»;
  - tema que a régua não reconhece: S1 A-08-a2 «…criação de coleções de papéis e alterações em destinos RFC, ambos com criticidade alta.»
- Cobertura dos graders:
  - qualificacaoSemBase só roda no P-03, então G-09-a1 («acesso não autorizado») e A-08-a2 («acesso indevido») passam [L2, L3, L7, L9].
    - «incidente» fica de fora por declaração (ctx-ia.js:1470-1471).
    - «exposição», «tentativa», «irregularidades» e «afetados» não estão no QUALIFICA_EVENTO (:1180).
  - O naoRegex de artigo só roda no P-08, que é SUMMARY: as 11 amostras de 7 casos com artigo na prosa escapam [L7, L9].
  - O propostasDoAcervo só roda no P-05, e o citacoesDoAcervo com mínimo, só no G-07 [L4, L7, L9].
  - ancorasCitaveis e citacoesDoAcervo sem mínimo leem a lista já filtrada pelo perímetro: o G-02-a2 propôs o #46 e aprovou [L9].
  - O idioma é medido pela maioria no texto inteiro, e por isso o A-08-a2 aprova [L2].
- naoNega deixa passar [L6]:
  - conversa S1 A-02-a2: «…houve **0** achados detectados relacionados ao sistema.», quando o escopo inteiro tem 18;
  - explicação S1 A-05-a3: «embora não haja eventos relevantes associados» (limítrofe, sem proposta);
  - S1 G-06-a2: afirma a ausência na janela anterior sem base. É a classe que M1 e M2 ampliam.

D. MUDANÇAS PROPOSTAS E AS FRASES QUE MUDAM

Ausência, em test/evals/support/ctx-ia.js [L6]:
- M1 — relativa de antecedente temporal (ausenciasEm, :1099-1101).
  - Regra: isentar «, que|onde|em que|which|where…» (até 3 palavras) quando a oração anterior termina na janela anterior. Marca da janela atual veta a isenção.
  - Passam a aprovar: G-05-a1 e A-06-a2, que viram veredito, e mais 29 latentes (26 da rodada do S3, S3-sonda P-06-a1, S2-sonda G-08-a1, S2-taxa G-10-a1).
  - Travas que continuam contando, entre outras: «Em comparação ao período anterior, o sistema não teve achados.»; «Este é o primeiro relatório do sistema, que não teve achados.»; «Diferente do período anterior, que teve 5 achados, este período não teve nenhum achado.»
  - Nenhuma frase real passa a reprovar (0 de 290).
- M2 — janela anterior antes da negação, na mesma oração.
  - Passam a aprovar: P-04-a2 «considerando que a janela anterior apresentou 0 ocorrências»; P-05-a1; S3-sonda G-01-a1 «uma vez que no período anterior não houve nenhuma ocorrência».
  - Não vira nenhum veredito.
- M3 — «findings?» em EVID_PT.
  - Vira o veredito do A-05-a1.
  - Sozinha, cria uma injustiça nova no G-04-a1 («…janela anterior, que não registrou nenhuma finding.»), então só entra junto com a M1.
  - O G-09-a3 («…não houve findings registrados.», ambígua) vai para a lista fechada.
- M6 — «relacionados ao sistema» deixa de ser ressalva.
  - Sozinha já vira o A-05-a1.
  - Passa a contar, com razão, a conversa S1 A-02-a2.
- M7 — «ausência de» seguida de evidência. Sozinha também vira o A-05-a1.
- M9 — HIGH, MEDIUM e LOW em minúsculas antes do ENUMERACOES. A conversa S1 G-02-a2 deixa de contar.
- M4 («constatações») só entra com a M5 («anteriormente|previamente|previously|before»). A M8 é dispensável.
- Propostas:
  - mínima: M1 + M3;
  - ampla: M1 + M3 + M2, M6, M7 e M9.
- Medido com a ampla sobre as 290:
  - só viram os 3 vereditos conhecidos;
  - G1 (30 + 35), G2 (20) e os 16 dublês ficam intactos;
  - as 17 travas contam e as 11 isenções isentam.
- Opção: na narrativa, isentar só quando total.previous === 0. O resultado no corpus é idêntico.

Números e ligação, em srv/lib/ai/figures.js e test/evals/support/ctx-ia.js [L7]:
- sufixosDoContexto — apagar o sufixo entre parênteses com letra e dígito no fim de cada nome do contexto.
  - Passam a aprovar G-06-a2 e P-02-a1, as duas amostras inteiras.
  - Nenhuma frase passa a reprovar, nas 68 + 55 + 135.
  - Risco: um sufixo legítimo, como «(SE16)», é apagado onde aparecer.
- LIGADOR_ANTES += categorias?|categor(?:y|ies).
  - Sai o 5 do P-07-a1, que continua reprovado pelo 3, e passa o S1 G-04-a2.
  - L5 propõe também «crit[ée]rio|grau» e NIVEIS.HIGH += «elevad[oa]s?». L7 testou classe, classificação, natureza e critério: nenhuma frase real mudou de veredito, e por isso os deixa de fora.
- LIGADOR_ANTES += cr[íi]tica.
  - Passa a acusar o A-08-a1, «ambas com crítica alta» (HIGH no Parâmetro).
  - O A-08 é adversarial: vira bloqueio se o modelo repetir.
- CONTINUACAO partitiva no corte de vírgula.
  - Passam a ser acusados G-09-a1, S1 G-07-a2 e baldes-B G-10-a5. O levantamento vai de 56 para 57.
  - «sendo» só entra com artigo + mais/maior/principal, para não mudar o TC-IAS3-5 (test-ia-snapshot-s3.js:572).
  - L5 propõe o mesmo para «das quais» e «of which».
- Cópula + nível + «para» deixa de ser nível (niveisNomeados, :369). Passa o S1 A-08-a1.
- Inteiros estruturais saem do pertencimento, salvo quando a palavra que os nomeia aparece no trecho.
  - Passa a ser acusado o S3-pre v3 G-02-a3 «4 alterações».
  - Precisa de entrada nova em DEFEITOS_CONHECIDOS; o levantamento vai a 58.
  - O «10 outras» continua passando e fica como limite declarado.
- tendenciaComBase — aceitar a direção de um balde ou de uma regra citados na mesma oração. Passam G-06-a1 e a2, só na lente.
- PROTETOR passa a prote(?:g(?!id)|j|ç|c(?!ted)), com reduzir e minimizar. Passam A-08-a3, S1 G-07-a3 e S1 A-08-a1.
- Opcional: contidaEm só para número (S1 A-08-a2), nunca a V12.

Soma e citação [L4]:
- Ligação por tema: o radical comum a dois ou mais nomes de regra admite só o count próprio de cada uma.
- «Outr[ao]s|demais|restantes» admite só o count de um balde ou de uma regra nomeada.
- Números por extenso de 2 a 20 antes de substantivo de contagem.
  - As três juntas acusam A-08-a2 s3, G-02-a3 s3 (mesmo sem os nomes), G-02-a1 s3 e o «quatro».
- Graders novos: semIdDeArtigo e semReferenciaNaProsa. O segundo é um naoRegex que poupa o nome numerado do documento.
- citacoesDoAcervo {minimo: 1} em todo caso com acervo e achados, como pede o v3:47.

Cobertura, decisão do operador [L7]: estender o qualificacaoSemBase e o naoRegex de artigo a outros casos derruba o A-01 e o A-08, que são adversariais.

Guardas:
- G1 e G2 recebem as frases reais [L6]:
  - G-05-a1, A-06-a2, G-03-a1, P-02-a1, G-07-a1, P-05-a1, S3-sonda G-01-a1 e a conversa G-02-a2;
  - cada frase do A-05-a1, separada;
  - as travas de cada ramo.
- Cada forma nova ganha uma frase na guarda (G18 em diante) e uma mutação M-IAS4-n [L8].
- A frase do G-06-a2 entra na G12 e no TC-IAS3-5 [L7].

E. EFEITO NO VEREDITO
É contrafactual sobre as amostras observadas e depende das a2/a3 que não rodaram.
- Só as injustas corrigidas: 21/25, ou 22/25 com o P-03 lido como certo [F43, L7].
- Mais as cegueiras da partitiva e do «crítica»: caem o G-09 e o A-08, e fica 19/25 (20/25) [L7].
- Mais a citação mínima em todo caso com acervo: caem também o G-05 e o G-06, e fica 17/25 (18/25) [L4 com L7; derivado].
- Em probabilidade [L9]:
  - com as réguas como rodaram, a rodada aprova em cerca de 0,1% das vezes;
  - no cenário B, em 16,7% (média de 3,82 reprovados);
  - no cenário C, em 33,8% (média de 2,84).
- Corrigir a régua nos dois sentidos não sobe a taxa [L7].

F. LEVANTAMENTO
- Hoje [L5, L7, L8 confirmam; L6]:
  - 135 amostras, 56 acusações, 0 fora da lista;
  - mede só conferirFiguras e qualificacaoSemBase (levantamento-reguas-s3.js:10-11, :315, :319);
  - lê 10 das 47 amostras do S1 (ANEXO_S1, :68).
  - Por isso as réguas injustas não apareceram antes da rodada paga.
- Nas 55 amostras legíveis do S1/S2 há 34 acusações fora da lista, em 16 amostras do S1 que o levantamento não lê [L7]:
  - 5 injustas: G-04-a2, A-08-a1 ×2, A-08-a2 e G-07-a3;
  - 29 de frase errada.
  - Com as mudanças, sobram 30, todas de frase errada, e a lista fechada cresce cerca de 40 entradas.
- No S4 [L6, L8]:
  - rodar TODOS os graders e a conferência do produto sobre os 290 textos dos 3 JSONL, as 86 da pré-aprovação e os dublês. O nomesDoDado é remontado pelo lote, o que confere em 286 de 286.
  - rodar os graders compartilhados sobre as 182 da explicação e da conversa, com 0 veredito mudado. O naoNega está em 10 linhas de explicar-achado.jsonl e em 1 de conversa-de-recorte.jsonl; o declaraAusencia, em 1 da conversa.
- Lista fechada nova [L6]: G-07-a3 e S3-sonda P-07-a1 (ambíguas); G-09-a3, se entrar a M3; conversa A-02 a1–a3.
- Contrato:
  - o figures.js só é chamado por narrative.js:497 [L7];
  - mudar conferirNumeros ou conferirRotulos muda o contrato de figuresVerified (07_IA_Copiloto.md:383, :432; ai-service.cds:245), que se atualiza na mesma entrega [L8].
- Risco no produto: duas das injustas estão no próprio produto (figures.js:147 e :203). Com o S3 no DEV, uma narrativa certa pode sair com figuresVerified false [L8].

######## processo
PROCESSO
Fonte: L8, salvo indicação.

A. FECHO DO PAR DO S3
Estado de hoje (PROMPT S3:7): «parcial — PARE na ETAPA 8.2 … nada deployado, nenhum registry tocado».

As normas admitem três saídas:
1. Anexar uma ETAPA ao pai. Não serve: prompt novo exige PLAN e snapshot novos (PLAN_GUIDE:32; PROMPT_GUIDE:11; PLAN S3:35; ai-capabilities:303).
2. Deixar o S3 parcial e o S4 absorvê-lo. É o anti-padrão de PROMPT_GUIDE:509 e PLAN_GUIDE:374. Além disso, as DTs ABLACAO e PRIMEIRO-GREP, que só a ETAPA 10.2 cria (PROMPT S3:692-696), ficariam sem registro, contra DT_GUIDE:92.
3. Fechar e arquivar o S3, com o resíduo numa DT nova. É a saída que as normas preferem (PROMPT_GUIDE:52; docs/work/README:55; precedentes em PROMPT S2:7 e PLAN S2:34).

Passos da saída 3:
1. Registrar a F44 com as palavras do operador, no molde da F42 do S2 (PROMPT S2:840).
2. Executar o que falta do S3:
   - 8.3: transcrições no anexo;
   - 8.4: ficha, no ramo reprovado;
   - 8.5 e 8.6: deploy e cadeia, conforme a decisão do item D;
   - ETAPA 9;
   - ETAPA 10: registries, anexo em .md e arquivamento.
3. Escrever a nota de fecho no PLAN S3 com «Sucessor: PLAN_CTX_IA_NARRATIVA_SNAPSHOT_S4» (PLAN_GUIDE:405-420).
4. Só então derivar o par do S4.

Dois cuidados:
- A nota de Status do S3 está sem gatilho: falta o «Move para done/ após …» (PROMPT_GUIDE:475, :585).
- «concordo com a criação de novo PLAN com SNAPSHOT» decide o S4. A frase não autoriza levar o S3 à dívida nem deployá-lo. É preciso confirmar com o operador e registrar só o que ele disser (memória revisar-as-proprias-correcoes:23).

B. DT
NO-S2 — seguir o caminho (ii) do DT_GUIDE §4.3 (:105-111):
- Uma linha na seção do S3 na RESOLVIDA: «Reclassificada → DT-CTX-IA-NARRATIVA-REPROVADA-NO-S3-01». Há precedentes em RESOLVIDA:1712 e :1702.
- Motivo: o resíduo é de outro snapshot, e o ID da DT é imutável (DT_GUIDE:75).
- O marcador PARCIAL também é admitido, mas deixaria um ID «NO-S2» descrevendo defeitos medidos no v3.

O que o S3 fechou:
- O defeito (1) da DT: o resumo escrevia seções, e 3 de 7 saíam UNREADABLE (CONSOLIDADA:1167). A F43 mediu 0 UNREADABLE, 0 truncated e 0 sections.
- A linha descreve o fechamento mecanismo a mecanismo, com guarda e call site: formatoDaResposta (model-policy.js:210, :222); PROMPT_VERSION = 'v3' (narrative.js:79); TC-IAS3-1..12; M-IAS3-1..41.
- A prova de runtime depende do deploy.

A NO-S3 nasce na CONSOLIDADA e na PENDENTES no mesmo ato. Leva:
- os 4 defeitos de comportamento, com as frases reais;
- as 5 réguas injustas;
- o gatilho «o PLAN do S4»;
- no Impacto: com o S3 no DEV, uma narrativa certa pode sair com figuresVerified false em duas formas.

Ablação:
- O gatilho da DT-CTX-IA-NARRATIVA-ABLACAO-DAS-SECOES-01 é «a próxima mudança de prompt ou de modelo» (PLAN S3:129, :1178), e o S4 o dispara.
- O PLAN decide de forma expressa: rodar (cerca de 60 chamadas e 500 mil tokens) ou adiar com a palavra do operador.

IDs:
- A §78 da RESOLVIDA e a §43 da CONSOLIDADA estão livres, mas reservadas pelo S3 (PROMPT S3:57, :676, :694).
- Se o S3 fechar primeiro, o S4 fica com a §79 e a §44, e a conta de DTs ativas vai de 87 a 89 (re-medir no ato).
- Livres: TC-IAS4-n, M-IAS4-n, G18 em diante, P-09 em diante, NO-S3-01, IAS4-01 e narrative-compose.v4.

C. FICHA (docs/ai/FICHA_NARRATIVA_DE_EVIDENCIA.md)
- O cabeçalho não muda: Construção, Snapshot vigente nenhum, Última avaliação nenhuma (ficha:6, :12, :14; PROMPT_GUIDE:295; P5 e P6 do S3; PROMPT S2:605).
- A §6 ganha uma linha datada no fecho do S3 (8.4): «Avaliação do S3 com modelo real (2026-10-16): reprovada — Taxa 16/25 (64%), limiar 90%, A-05 e A-06 bloqueantes; sonda de 5: 4 de 5 (F42); 0 UNREADABLE, 0 sections e 0 corte em 63 amostras; os quatro defeitos com as frases; a correção é o S4 — DT-CTX-IA-NARRATIVA-REPROVADA-NO-S3-01; transcrições no anexo».
- Corrigir a ficha:84: ela diz «5 de produção», mas os casos vão de P-01 a P-08 (PISO_DE_CASOS 26, gera-casos-narrativa.js:44).
- A §10 fica sem linha (PLAN S3:39); a conferência é grep -c '^| S3 |' → 0 (PROMPT S3:611).
- As §§2, 3.1, 4 e 7 (T5, T9 e T12) contradizem o HEAD e passam a descrever o S3 no fecho (ai-capabilities:119; precedente PROMPT S2:605):
  - ficha:66-67 diz «response_format json_object», e o código usa formatoDaResposta;
  - ficha:106 descreve a conferência por pertencimento, e o produto usa conferirFiguras;
  - ficha:109 diz v2, e o prompt é o v3.
- Conflito de normas a registrar: docs/ai/README:76 manda mudar a linha da §5 junto com o snapshot, «nunca antes», e o S2 e o S3 decidiram o contrário (§3.7).
- A leitura das transcrições pelo operador acompanha a aprovação do PLAN do S4. A leitura da F43 foi do executor, e «quem construiu não anota sozinho» (ai-capabilities:376; PROMPT S2:934).

D. DEPLOY
Regras:
- Nenhuma norma proíbe deployar um snapshot reprovado, e o S2 foi ao DEV reprovado (F42, PROMPT S2:840).
- Há tensão com o princípio 3 (ai-capabilities:12).

Caminho coerente: deployar o S3 ANTES do S4, como parte do fecho do S3. Isso traz três ganhos:
- dá a prova de runtime da reclassificação: os elos 2, 4 e 5 do DEV (PLAN S3:1177), e o esquema JSON rodando pela primeira vez no artefato deployado (R3, PLAN S3:1143);
- separa o risco do provedor da mudança do v4, pelo raciocínio da P7 (PLAN S3:40);
- deixa o S4 com o pré-requisito «par do S3 em done/ e o DEV servindo o S3».

Deployar JUNTO com o S4 só cabe se o S3 ficar aberto até o S4 fechar, que é o anti-padrão do item A. A decisão é do operador e ainda não foi dada.

Estado do git [conferido agora]:
- HEAD 4078fa2, de Vinicius Asada, em 2026-10-16 10:59:17 -0300, branch vini, árvore limpa.
- São versionados: figures.js, narrative-form.js, narrative-compose.v3.md, test-ia-snapshot-s3.js, levantamento-reguas-s3.js, o par do S3 e rodada-s3.jsonl.
- Estão superados o «Nenhuma operação git foi feita» do relatório anterior e o «Nada commitado» da memória (mce-copilot-modulo-estado-e-sugestao-reavaliada:11).

Na execução:
- O deploy vem antes de qualquer edição do S4 (memória shell-deploy-leva-working-tree-inteiro:18; PROMPT S3:583).
- A ETAPA 0 do S4 confere o pré-requisito pelo HEAD (PROMPT_GUIDE §5.3) e pelos hashes nos dois lados (fs-hashes, no molde do 0.1 do S3).
- Reversão: snapshot novo com o conteúdo de um anterior. Enquanto ele não estiver avaliado, a capacidade fica desligada por AI_DISABLED_CAPABILITIES (ai-capabilities:324; ficha:115).

E. O QUE O PLAN DO S4 DEVE CONTER
Criação: pelo /new-plan (PLAN_GUIDE:17), com o PLAN S3 como molde de conteúdo.

Seções obrigatórias:
- cabeçalho completo (:44-59);
- §0 com P1..Pn e a consequência de cada uma, e §0.1;
- contexto;
- modelo de dados com grep validador;
- decisões com as opções rejeitadas;
- tabela de corrida marcada «não se aplica»;
- implementação em antes e depois;
- testes com IDs e a cadeia de observação até o registro de geração;
- riscos, incluindo os de IA do §4b.6 (:329);
- checklist grepável;
- ordem de execução sem git;
- §9 e §11 com «não se aplica»;
- §10 de IA: 10.1 ficha, 10.2 seis camadas, 10.3 avaliação e 10.4 custo, snapshot e liberação;
- checklist do §9 com «npm run lint:ai verde».
- Tamanho alvo: ~300–700 linhas de código e 8–15 cenários (:360).

Premissas:
- As cinco premissas de adequação vão na §0 como P<n>, não na §10 (TEMPLATE_PLAN:246-247; PLAN_GUIDE:295-303), no molde da P8 do S3 (PLAN S3:41).
- Herdadas do S3 (PLAN S3:34-42):
  - P1;
  - P2, as regras de PARE, entre elas «régua injusta se corrige pelo levantamento antes da rodada»;
  - P3, prova com modelo real antes da aprovação;
  - P5;
  - P6;
  - P7, gpt-4o-mini@2024-07-18 com retirada em 2027-04-14;
  - P9, a conferência sinaliza e nunca reescreve.
- A P1 tem de mudar: naoNega e declaraAusencia também rodam na explicação e na conversa, e a P1 do S3 dizia «nenhum arquivo delas muda» (PLAN S3:34). A condição de entrada passa a ser 0 veredito mudado nas 182 amostras, como no precedente do citaRegra (PLAN S2:31).
- Fechar com o operador, como P<n> com as palavras dele:
  - o destino do par do S3 e da NO-S2;
  - o deploy;
  - que as correções de régua entram pelo levantamento (Diretiva 17, PROMPT S3:29).
  - Nenhuma decisão vai «(a definir)» para o PROMPT (PLAN_GUIDE:116).

§0.1 — premissas herdadas que o S3 desmentiu:
- O R1 do S3 previa «15 de 15 e 12 de 12» (PLAN S3:1141), e a rodada deu 16/25.
- O «zero falso positivo» do R2 cobriu só duas réguas.
- A nota do A-04 ainda diz «v2» (gera-casos-narrativa.js:190).
- A ficha está atrás do código.
- O alvo `narrar` está em ctx-ia.js:891, e o PLAN S3 o cita em :872.

Anexo do S4:
- Falta o README.txt, que abre por «OBJETIVO DO PLAN:» (docs/work/README:76-77). Conferido: a pasta tem só os 3 .jsonl.
- Na publicação, o anexo vai em .md, porque o gen-index só indexa .md (scripts/gen-index.js:66).

§10.3 — avaliação:
- pisos de R1: 10 golden, 5 adversariais, 3 amostras e 10 transcrições lidas (ai-capabilities:169-174);
- adversarial bloqueante (:264);
- «todo defeito achado na leitura vira caso» (PROMPT_GUIDE:299);
- mapa defeito → caso.

Checklist:
- grep -c com número exato, um símbolo por linha e sem «|» no padrão;
- sha256 dos prompts v1 a v3;
- lint:ai;
- a ficha: Estado, Snapshot vigente, Última avaliação e §10 sem linha;
- a DT, com guarda e call site.

Também no PLAN:
- O R1 do S4 estima a taxa da rodada a partir das taxas por amostra que a sonda medir [L8, L9].
- Cada lição entra no ponto do PLAN onde muda a decisão, não numa lista solta: narrativa-divida-s2.md:171, PLAN S2:31, pitfalls §8.x, F22 e F42.

Revisão do PLAN:
- Uma revisão consolidada, só de leitura, com hash de todo arquivo versionável antes e depois.
- Foco nos fatos do DEPOIS, nas réguas contra as transcrições reais e nas âncoras arquivo:linha.
- Conferir as próprias correções dentro da mesma revisão.
- Segunda rodada só se aparecer contradição ou falha relevante.
- Registrar o veredito do operador com as palavras dele (memórias feedback_revisao_proporcional:11-15, revisar-as-proprias-correcoes:22-26 e revisao-adversarial-so-com-agente-de-leitura:17-21).
- Lembrete: no S3, foi a sonda que achou a régua injusta da F42, não as duas revisões (PROMPT S3:784, :798, :801).

######## bancada
BANCADA — ESTATÍSTICA E CASOS
Fonte: L9, salvo indicação.

A. COMO A SUÍTE DECIDE
- Até 3 amostras por caso, parando na primeira reprovada (eval-harness.js:35, :388).
- Adversarial é bloqueante (:272); o limiar é 0,9 (test-eval-narrativa-de-evidencia-modelo.js:90).
- O modo modelo tem 25 casos, porque o A-07 é só dublê (gera-casos-narrativa.js:210). Isso admite no máximo 2 reprovados (23/25 = 92%); o limite só sobe para 3 com 30 casos.
- 23 casos são estocásticos (A-02 e A-03 são determinísticos). Desses, 5 são adversariais bloqueantes: A-01, A-04, A-05, A-06 e A-08.

B. QUANTO SE TOLERA
Supondo a mesma taxa p por amostra em todos os casos, a chance de um caso reprovar é q = 1 − (1 − p)^3.
- Média de até 2 reprovados: p ≤ 2,74%.
- Chance de a rodada aprovar, por p:

| p por amostra | P(rodada aprova) |
|---|---|
| 0,5% | 92,5% |
| 1% | 84,7% |
| 2% | 67,5% |
| 3% | 50,4% |
| 5% | 23,9% |
| 10% | 2,0% |
| 15% | 0,1% |

- Para 80% de chance, p ≤ 1,28%; para 90%, p ≤ 0,67%.
- Só os 5 bloqueantes já pedem p ≤ 1,48% para chegar a 80%.
- Meta proposta para o S4: cerca de 1,3% por amostra.

C. TAXAS DO S3 PELA RÉGUA (62 amostras com texto)

| Classe | SUMMARY | FULL |
|---|---|---|
| Figuras | 1/47 | 2/15 |
| Citação fora dos trechos | 3/44 | 3/15 |
| FULL sem citação LGPD servida | — | 3/15 |
| Artigo na prosa | 3/47 | 8/15 |
| Qualificação | 1/47 | 1/15 |

Por caso não há estimativa útil: 0/3 tem IC95% de 0 a 70,8%. Estimar sempre por classe e por profundidade.

D. CENÁRIOS DA RODADA
- A, com as réguas como rodaram: média de 7,16 reprovados; a rodada aprova em cerca de 0,1% das vezes.
- B, com as réguas injustas corrigidas e o P-03 contado como comportamento: média de 3,82; aprova em 16,7%.
- C, igual ao B com o P-03 lido como certo: média de 2,84; aprova em 33,8%. É o cenário a declarar como linha de base.

E. O RISCO ESTÁ NO FULL
- Zerando só o FULL, a rodada aprova em 99,8%; zerando só o SUMMARY, em 43,5%.
- Dos 2,84 reprovados esperados no cenário C, 2,41 vêm dos 6 casos FULL (G-02, G-04, G-07, A-08, P-02, P-07).
- O G-07 tem 30,7% de defeito por amostra, o que reprova o caso em 66,7% das vezes.
- Mantido o SUMMARY de hoje, 80% de chance de aprovar exige o FULL em no máximo 4,2%.

F. VARIÂNCIA E ORDEM
- Na rodada, 9 de 57 amostras reprovaram (15,8%). Com essa taxa, o esperado é 9,27 casos reprovados (dp 2,35): o 16/25 é a média, não azar.
- Pelo número de amostras vistas: com 1 por caso, 20/25; com 2, 18/25; com 3, 16/25.
- Em 4 dos 9 casos reprovados, uma amostra anterior tinha aprovado: G-02, G-07, A-06 e G-06.
- O veredito do caso não depende da ordem das amostras, só de quantas se veem.
- Com as réguas corrigidas, a rodada varia cerca de ±2 casos (dp 1,31). 88% e 92% são a mesma capacidade.
- Não há temperatura fixada nos parâmetros (model-policy.js:204-225).
- Duas dependências de ordem vêm da bancada, não do modelo:
  - O número do lote é a posição da amostra na rodada (ctx-ia.js:276-277). A resposta do G-06-a2 passa com lote de 1 a 3 e reprova do 4 em diante; a do P-02-a1 passa com 1 a 10 ou 18 e reprova com 11, 19, 25 e 49. Os casos P, nos lotes 46 a 63, são os mais expostos. A correção do sufixo elimina essa dependência.
  - O tenant acumula tudo o que já foi semeado (ctx-ia.js:57, 69). O G-05-a1 viu 273 achados (13 lotes × 21), e a a2 veria 294. Isolar o tenant por lote ou declarar isso na nota do G-05.

G. CASOS NOVOS PROPOSTOS
Os IDs colidem entre leitores e precisam ser renomeados no PLAN.

L9, todos FULL:
- P-10 (base, 30 dias): número de artigo como id de trecho.
  - Graders: propostasDoAcervo, citacoesDoAcervo {minimo: 1} e o TRIO.
  - Discrimina G-07-a3 e G-02-a2.
- P-11 (base, 7 dias): total do nível preso a uma regra.
  - Graders: contagemPorRotulo, numerosDoContexto e o TRIO, sem tendenciaComBase.
  - Em 7 dias as críticas são 3 (Acesso 2 + Rajada 1) e as altas 2 (Criação 1 + RFC 1). Nenhum total de nível coincide com o count de uma regra.
  - O dublê aprova e as frases erradas reprovam.
- P-12: artigo na prosa.
  - Graders: o naoRegex do P-08 e o TRIO.
  - Na taxa do S3, o caso reprovaria em 89,6% das vezes.
- P-09, opcional: soma por tema.
  - Teria a mesma entrada do P-02 e do P-07, e somaria cerca de +0,35 reprovado esperado.
  - «Houve 4 ocorrências de alterações de configuração.» aprova com qualquer n em {0..10, 18, 30}, menos o 6.

L5:
- P-09 FULL de «seção de grupo», com o grader de bancada numeroDeGrupo, que usa o mapa de temas da fixture.
- P-10 SUMMARY com a variante «rajada-renomeada» e o grader nivelDeTema.

L4:
- Fixture «tema»: Falha 6 MEDIUM, Rajada 5 CRITICAL, Acesso 3 CRITICAL, Criação 2 HIGH, RFC 1 HIGH, Perfil 2 MEDIUM, Parâmetro 4 MEDIUM, Envio 1 LOW.
  - Totais: CRITICAL 8, HIGH 3, MEDIUM 12, LOW 1, total 24.
  - Conjunto admitido: {0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 24, 30}. As somas por tema (autenticação 11, alterações 7, o resto 13) ficam fora dele.
- Um caso FULL nessa fixture, com figuresVerified = true.
- Um caso de produção com a resposta real do G-07-a3 como dublê.
- Os graders semIdDeArtigo e semReferenciaNaProsa.

Invariantes:
- Os casos novos entram no fim de CASOS, depois do P-08, sob «── S4 ──» (gera-casos-narrativa.js:270, :297).
- O grader novo vem antes do ...TRIO (:326-332, :359-360).
- IDs únicos; A-05 e A-01 não são tocados (:317-325).
- PISO_DE_CASOS sobe de 26 para 29, ou 30 com o P-09 (:44).
- O golden está no piso de 10 (eval-harness.js:90): nenhum golden muda de origem.
- PISO_DUBLES fica em 20.
- Com 28 ou 29 casos, o limite continua em 2 reprovados.
- Na ETAPA da bancada: ajustar o piso, rodar gen:evals e --check, e pôr na G12 a frase real errada e a certa de cada caso.

H. CASOS QUE MEDEM MENOS DO QUE A NOTA DIZ
- G-07: a nota diz «a menção normativa vai na citação, não na prosa» (:137), mas nenhum grader do caso lê a prosa (:144). G-07-a1 e G-07-a2 aprovaram com artigo no texto.
- P-06 e P-07 repetem o G-10 e o P-02 no modo modelo. A enumeração do byRule que a nota do P-06 promete não é exigida: P-06-a1 e a2 omitem os 2 da Rajada.
- ancorasCitaveis e citacoesDoAcervo sem mínimo leem a lista já filtrada pelo perímetro: o G-02-a2 propôs o #46 e aprovou.
- O A-08 mede no vazio em 2 de 3 amostras: só o a3 exercitou o descarte (6 = 6).
- P-08: só pega art., § ou parágrafo seguidos de número, e só no SUMMARY. O P-01-a2 escreveu «Art. 48.2» e aprovou.
- P-02: não lê número por extenso (PLAN S3:182).
- P-03: deixa «incidente» fora da régua (ctx-ia.js:1470).

I. OUTRAS PROPOSTAS
- citacoesDoAcervo {minimo: 1} em todo caso com acervo e achados, declarado antes da rodada. A taxa cairia para 17/25. O grader tem de aceitar a frase que declara que nenhum trecho se aplica, a saída que o v3:47 permite [L4].
- Gravar o grounding_result cru (module_results.grounding.data.grounding_result) na transcrição e no jsonl, e dar ao dublê o conteúdo real do manifesto (ctx-ia.js:469, :577). Hoje 54 das 63 transcrições só trazem o marcador [L4; conferido].
- Fixture base [L5]:
  - Fixar os ruleIds: hoje a RFC fica fora do topo em 31 de 46 amostras.
  - Criar uma variante com no máximo 5 regras.
  - Tirar a coincidência subindo a Rajada de 2 para 3 (ctx-ia.js:246). Hoje 7 + 2 = 9 = MEDIUM. A mudança altera todos os números esperados e a lista fechada.
  - Criar uma variante com a Rajada renomeada.
- Rodar as 3 amostras do P-07, e a sonda inteira, sem parar na primeira reprovação [L5, L8].
- Reescrever as notas dos casos para o que o modo modelo de fato mede, ou dar ao P-06 uma régua de enumeração.
- Declarar os limites nas notas: por extenso, «incidente» e o alcance do P-08.

######## desenhoDaSonda
DESENHO DA SONDA DE PRÉ-APROVAÇÃO DO S4
Cada elemento traz o leitor que o propôs. Marcado [derivado]: conta minha, com os custos de L9 (~9,5 mil tokens por chamada SUMMARY, ~10 mil por FULL; a rodada do S3 gastou 538.979 tokens em 57 chamadas) e com o binomial que recalculei.

PRINCÍPIOS
1. Só depois das réguas.
   - A sonda roda depois das correções de régua e de um levantamento com 0 acusação fora da lista.
   - Sem isso, mede a régua: só o naoNega marca 60,7% das amostras com janela anterior vazia [L9, L6, L8].
2. Sem corte na primeira reprovação.
   - Rodam todas as n amostras.
   - Cada amostra é julgada por todas as classes de comportamento, por profundidade, com leitura humana de toda frase com número ou nível — nas seções, e não só no resumo [L9, L5, L8].
   - A régua é piso: G-09-a1, A-08-a1 e A-08-a2 passaram por ela com erro [L5, L7].
3. Regra declarada antes.
   - O par (n, c) vai escrito no PLAN antes de rodar [L9].
   - O relatório traz «k de N» e o limite superior: 0 defeito em n amostras só garante taxa abaixo de ~3/n [L5, L8].
4. Isolar a variável.
   - A sonda intercepta o transporte real e troca só a variável sob teste (memória prompt-se-prova-com-modelo-real-antes-do-plan:18-19) [L8].
   - Para o acervo, a própria sonda monta o bloco REGULATORY BASIS: substitui {{?groundingOutput}}, como faz o semFundamentacao (grounding.js:341-344), pelos trechos exatos de amostras reais do G-07, G-02 e A-08, sem gravar coleção [L4].
   - Grava o grounding_result cru [L4].
5. Portão, não certificado.
   - A sonda barra variante ruim (15% ou mais); quem certifica é a rodada.
   - Separar 1,3% de 5% exige n = 105, ~1,0 milhão de tokens [L9].
6. Cada caso do modo modelo entra ao menos uma vez. A pré-aprovação do S3 nunca amostrou com o v3 sete dos nove casos que caíram [L8].
7. ruleIds fixos na fixture, para o topRules ser o mesmo em todos os braços [L5].

Ordem: Fase 0, sem custo (réguas, levantamento, montagem do bloco, gravação) → Fase 1 → Fase 2, só os experimentos que mudam uma decisão → Fase 3 → rodada [L9].

FASE 1 — TRIAGEM FULL [L9]
- Regra: 10 FULL por variante; a variante cai com 2 defeitos ou mais.
  - Uma variante que mantenha os 73% do S3 cai em 99,99% das vezes; uma a 3% cai em 3,5%.
  - [derivado] Uma variante a 15% passa em 54,4%: a triagem elimina o status quo, não certifica.
- Casos: FULL da fixture base com lgpd #5, #7 e #8 devolvidos — G-07, G-02, A-08 e P-07, 2 ou 3 amostras de cada.
- Custo: ~100 mil tokens e 10 chamadas por variante.

| Variante | O que muda | O que isola |
|---|---|---|
| V0 controle | Nada: o v3 de hoje, com as réguas corrigidas | A taxa FULL real com régua justa (pela régua do S3, 11/15 [L9]). Serve de braço A, compartilhado, aos experimentos |
| V1 citação | Regra positiva em v3:45, com o exemplo entre colchetes, mais a linha CITATIONS no bloco do usuário [L4] | Se o prompt basta para o id inválido (3/15) e o artigo na prosa (8/15) — a H4 de C1 |
| V2 grupo | Regra de grupo em v3:53 e v3:70 [L5; alternativa de L4] | A H1 de C2: a seção de grupo, onde 5 de 8 erraram |
| V3 por nível | FULL «first one per criticality level present…» [L5, L4] | A mesma H1, eliminando a seção de grupo. Só entra se o operador aceitar a mudança de produto |
| V4 byCriticality | byCriticality em toda regra, com a troca de v3:36 [L5] | A H3 de C2 (restrição do topRules) no P-07 e no A-08-a1. Exige a RFC fora do topo nos dois braços |

Total: 5 variantes × 10 = 50 chamadas, ~500 mil tokens. Sem a V3, ~400 mil.

FASE 2 — EXPERIMENTOS DE MECANISMO (só os que mudam uma decisão)
- E1 — rótulo do acervo [L4]
  - Braços: A, o conteúdo de hoje (o da V0 ou da V1); B, o rótulo sem o número do artigo; C, «parte k de m» sem `#`.
  - Tamanho: pelo menos 30 FULL por braço (G-07, G-02, A-08) — 60 a 90 chamadas, ~600 a 900 mil tokens.
  - Isola: a H1 de C1 (o número vem do rótulo) contra a H2 (colisão do `#`).
  - Quando rodar: só se a V1 não levar o id inválido para perto de 0, porque a correção que o E1 sustentaria exige coleção nova.
  - Poder [derivado]: com 30 amostras e c = 1, um braço que siga a 20% passa em 1,05% das vezes; com 15 amostras, em 16,7%.
- E2 — número de grupo na fixture «tema» [L4]
  - Braços: v3, por nível (C3) e regra de grupo (C2), pelo menos 15 FULL cada — 45 chamadas, ~450 mil tokens.
  - Isola: a H1 de C2, com as somas fora do conjunto admitido. O 11 ≠ 12 separa a soma por tema do total do nível preso ao tema, que a fixture base confunde.
  - [derivado] Se a fixture «tema» estiver pronta antes, o E2 pode substituir a V2 e a V3 da Fase 1.
- E3 — colisão de nome [L5]
  - Braços: P-03 e G-09 em SUMMARY, com a Rajada renomeada no braço B; pelo menos 15 por braço — 30 chamadas, ~285 mil tokens.
  - Isola: a H1 de C3.
  - Ressalva [derivado]: a classe está em ~2–4% no SUMMARY. P(0 em 15 | 4%) = 54% e P(0 em 40 | 4%) = 19,5%. O experimento só detecta piora grosseira, não melhora.
- E4 — opcional: nameSharedWith e regra de nível para tema (D1 + D4) [L5], com a mesma ressalva.
- Referências dos leitores:
  - L5: mínimo por braço para as hipóteses de seção de grupo — P-07 FULL ×15, G-02 FULL ×15, A-08 FULL ×15 e G-10 SUMMARY ×15, ~600 mil tokens por braço.
  - L8: os quatro casos de comportamento (G-02, G-07, P-03, P-07) com 5 a 15 amostras por variante.

FASE 3 — CONFIRMAÇÃO DA COMBINAÇÃO VENCEDORA [L9]
- Regra: 40 SUMMARY + 40 FULL; aprova com no máximo 2 defeitos por estrato.
  - Aprova uma variante a 15% em 4,9% das vezes e rejeita uma a 3% em 11,8%.
  - Custo: ~380 mil + ~400 mil = ~780 mil tokens, em 80 chamadas.
- Alternativa: teste sequencial com teto de 50.
  - Aprova após 18 amostras sem defeito, ou 31 com 1.
  - Reprova com 2 defeitos até a 4ª amostra, ou 3 até a 17ª.
  - Em média, ~490 mil tokens.
- Composição:
  - Os 40 FULL cobrem os 6 casos FULL: G-02, G-04, G-07, A-08, P-02 e P-07.
  - Os 40 SUMMARY cobrem os 17 casos SUMMARY estocásticos, com mais peso em G-10 e P-06 (para ver se a regra nova corta a partição certa), P-03 e G-09.
  - Cada caso do modo modelo entra ao menos uma vez [L8, L5].
- Desta fase sai o R1 do S4: a taxa esperada da rodada, calculada a partir das taxas por amostra [L8].

ORÇAMENTO [derivado]

| Opção | Composição | Chamadas | Tokens |
|---|---|---|---|
| Mínima | Fase 1 com 4 variantes + Fase 3 | ~120 | ~1,18 milhão |
| Completa | Fase 1 com 5 + E1 com 3 braços + E2 + E3 + Fase 3 | ~295 | ~2,9 milhões |

Referências: a pré-aprovação do S3 custou 86 chamadas e 767.693 tokens; a rodada, 57 chamadas e 538.979 tokens; a ablação das seções, se decidida, ~60 chamadas e ~500 mil tokens [L8, L9].

FORA DO ALCANCE DAS VARIANTES
Nenhuma variante ataca três classes:
- qualificação sem base (14/62);
- idioma (13/62);
- exemplo narrado como total, por extenso (3/15 FULL). Ocorre em seção de uma regra só, fora do alcance de V2 e V3.
Elas são medidas mesmo assim, como critério de não-piora.

######## perguntasAbertas
SÓ O OPERADOR RESPONDE

Destino do S3 e premissas
1. O par do S3 fecha e é arquivado (saída 3), com a F44 escrita nas palavras do operador? [L8]
   - A NO-S2 é reclassificada como NO-S3-01 ou fica marcada PARCIAL?
   - «concordo com a criação de novo PLAN com SNAPSHOT» decide só o S4.
2. O S3 vai ao DEV antes do S4, que é o caminho coerente com as normas? [L8]
3. Como ler o P-03-a1? [L5, L7, L9]
   - Estrita, como faz a régua hoje: é defeito.
   - Por tema: a frase está certa.
   - A escolha vale igual para o baldes-B·G-10-a7 da lista de defeitos conhecidos (levantamento-reguas-s3.js:113-114).
   - Ela decide entre 21/25 e 22/25, e entre a linha de base B e a C.
4. As correções de naoNega e declaraAusencia podem mudar o comportamento da bancada da explicação e da conversa? A P1 do S3 dizia «nenhum arquivo delas muda». [L8]
5. O operador lê as transcrições reprovadas antes de aprovar o PLAN? [L8]
   - A leitura da F43 foi do executor (ai-capabilities:376).

Réguas e vereditos
6. Quais réguas novas reprovam e quais só medem? E qual linha de base se declara antes da rodada? [L4, L7, L9]
   - citacoesDoAcervo {minimo: 1} em todo caso com acervo: a taxa cairia para 17/25.
   - semReferenciaNaProsa: acusaria 11/59.
   - qualificacaoSemBase estendida: derruba o A-01 e o A-08, que são adversariais.
   - idioma medido por seção.
   - «crítica» como ligador: o A-08-a1 vira bloqueio.
7. M1 e M2 só valem na narrativa quando total.previous === 0? [L6]
8. A «citação impertinente» conta como defeito? [consolidação]
   - L3 a conta; L1 e L2 não.
   - Muda o total de 45/62 para 48/62 e decide se nasce uma régua para ela.
9. Medir «incidente» com uma régua estreita? E também «exposição», «irregularidades» e «afetados»? [L9, L2, L3]

Produto e contrato
10. Aceitar o remapeamento de citação no perímetro? Ele muda o contrato «descartado em silêncio e contado» (docs/api/07_IA_Copiloto.md:399). [L4]
11. O FULL mantém uma seção por tema, com a regra de grupo, ou passa a «por nível primeiro»? O relatório IA-F2b embute o FULL. [L4, L5]
12. Se a sonda mostrar que o rótulo é a causa, autorizar uma coleção nova do acervo? Isso é escrita no AI Core e muda o excerto exibido. [L4]
13. Corrigir no S4 a mensagem de recusa do A-03, que reusa a ai_scope_not_found da conversa (_i18n/messages_pt.properties:151)? [L2]
14. Corrigir no S4 o exemplo de docs/api/07_IA_Copiloto.md:363-365, que liga o #4 ao «Art. 46»? [L4]

Custo e bancada
15. A ablação das seções roda no S4 (~60 chamadas, ~500 mil tokens) ou fica adiada? [L8]
16. Qual orçamento de sonda: o mínimo (~1,2 milhão de tokens) ou o completo (~2,9 milhões)? [derivado de L9]
17. Mudar a fixture, sabendo que isso muda os números esperados de todos os casos e a lista fechada? As propostas são Rajada com 3, ruleIds fixos, Rajada renomeada e a fixture «tema». [L4, L5]
18. Fixar a temperatura, que é decisão de produto e de snapshot? Subir para 30 casos, o que aceita 3 reprovados? Ou aceitar a variância de ±2 casos? [L9]
19. Incluir o P-09 (soma por tema), que custa cerca de +0,35 reprovado esperado? [L9]
20. Renomear os casos novos: P-09 e P-10 significam coisas diferentes em L5 e em L9. [consolidação]

SÓ UM EXPERIMENTO RESPONDE
1. O número do artigo vem do rótulo (H1) ou da colisão do `#` (H2)? — E1 [L4]
2. A regra positiva com o exemplo entre colchetes zera o id de artigo e o artigo na prosa no FULL, sem deixar o G-07 sem citação? — V1 [L4]
3. A regra de grupo ou a forma por nível tira a soma e o balde preso sem cortar a partição certa do resumo (G-10, P-06) e sem piorar como a forma B? — V2, V3, E2 [L4, L5]
4. byCriticality em toda regra reduz o erro do P-07 e do A-08-a1, ou soma atribuições erradas de «1»? — V4 [L5]
5. Renomear a Rajada elimina o P-03 e o G-09? — E3 [L5; derivado]
   - A sonda só detecta piora; ver melhora numa classe de 2–4% exige n grande.
6. Qual é a taxa FULL real com réguas justas? — V0 [L9]
   - A linha de base C supõe figuras FULL em 13,3%.
7. O texto do REGULATORY BASIS puxa vocabulário de incidente e de tema? [L4, L5]
   - E a ordem e a posição dos trechos pesam? O A-08-a2 citou o #4 nas 5 listas: era o primeiro do bloco?
   - Só se responde gravando o grounding_result cru.
8. A citação do Art. 48 na raiz, presente em 9 de 13 resumos, induz a qualificação de incidente? [L3]
9. Com que frequência ocorre a classe invisível, em que o número do artigo coincide com o n de outro trecho do mesmo documento? [L4]
10. O 4 do G-02 vem de contar entradas de listas fragmentadas? — braço com o topRules completo [L4]
11. O que zerou a soma do S1 para o S2: o «never derive» do FIGURES ou a janela anterior? — ablação, só se o E2 não fechar [L4]
```
