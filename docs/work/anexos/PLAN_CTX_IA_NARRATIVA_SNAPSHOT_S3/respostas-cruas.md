# Sonda de pré-aprovação do `S3` — respostas cruas do modelo

Por variante e amostra: o que o modelo escreveu antes do perímetro — o campo `summary` da resposta crua e, quando há, cada seção com título e texto; as cortadas no teto aparecem inteiras, como vieram —, quantas seções a resposta crua trouxe, o veredito dos graders do caso e as palavras de qualificação achadas no texto cru (a régua do `P-03` de hoje e uma lista mais larga, só para leitura). O contexto enviado a cada amostra não está aqui: ele é remontável da fixture `base` da bancada (as mesmas famílias, achados e janela de cada caso; só o número do lote e os ids mudam), e é assim que o levantamento das réguas o refaz. As transcrições integrais, com o pedido e o contexto enviados, ficaram no ambiente da sessão. Variantes: `schema-*` (prompt v2, esquema no lugar A ou B), `baldes-A`/`baldes-B` (prompt v2, forma dos baldes), `v3` (rascunho inicial), `v3b` (com `byRule` e a ligação junto do dado), `v3c` (com a regra da qualificação junto do dado — o texto do PLAN §4.1). Evidência do §0.2 do [PLAN](../../done/PLAN_CTX_IA_NARRATIVA_SNAPSHOT_S3.md).

## Variante `schema-A`

### schema-A · G-01-a1

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
Foram detectadas 18 ocorrências no período de 30 dias. A nova ocorrência mais significativa é a "Falha de autenticação (lote 1)" com 7 registros, apresentando-se como a regra com maior contagem. Além disso, houve um aumento em relação ao período anterior, que não registrou nenhuma ocorrência. Os eventos em destaque incluem falhas de autenticação que podem desvelar vulnerabilidades de segurança.
```

## Variante `schema-B`

### schema-B · G-01-a1

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
Neste período de 30 dias, foram detectadas 18 ocorrências de novas falhas de compliance no sistema "Financeiro (lote 2)", em contraste com 0 ocorrências na janela anterior. A regra que mais chamou a atenção foi a "Falha de autenticação (lote 2)", que gerou 7 registros e classificada como MEDIUM. Outro evento importante é o "Acesso a tabela com dados pessoais (lote 2)" com 3 registros, classificada como CRITICAL. A análise desses achados deve considerar as medidas de segurança que devem ser implementadas para proteger dados pessoais, conforme previsto na legislação.
```

## Variante `schema-full-maxitems`

### schema-full-maxitems · G-02-a1

- seções na resposta crua: 5
- graders reprovados: nenhum
- qualificação (régua do P-03): indevido, não autorizados, não autorizados, não autorizadas; lista larga: incidentes, indevido, não autorizados, não autorizadas

```text
No período analisado, detectaram-se 18 ocorrências de segurança no sistema "Financeiro (lote 3)", todas registradas na nova janela de 30 dias. Isso representa um aumento significativo em relação ao período anterior, que não apresentou nenhuma ocorrência. A principal regra que merece atenção é a "Falha de autenticação (lote 3)", que respondeu por 7 das 18 ocorrências registradas. O controle sobre essas falhas é essencial para garantir a segurança das operações e a proteção dos dados.

[seção 1] Ocorrências de Falhas de Autenticação
Entre as 18 ocorrências registradas, 7 foram associadas à regra "Falha de autenticação (lote 3)". Este tipo de falha pode indicar vulnerabilidades no sistema que precisam ser abordadas. O Art. 48 da LGPD exige que o controlador informe incidentes de segurança que possam acarretar riscos aos titulares, o que inclui esse tipo de falha de autenticação. É recomendável revisar os logs de autenticação para identificar padrões e implementar medidas corretivas.

[seção 2] Acesso a Dados Pessoais
Três ocorrências foram registradas sob a regra "Acesso a tabela com dados pessoais (lote 3)". O acesso indevido a dados pessoais é uma preocupação significativa para a conformidade com a LGPD. O Art. 48, §1º, estipula que o controlador deve comunicar quaisquer incidentes que possam representar risco aos titulares, o que pode incluir acessos não autorizados, mesmo que com sucesso. É crucial auditar esse acesso e avaliar as medidas de segurança existentes.

[seção 3] Criação de Coleções de Papéis
Uma das ocorrências registradas foi relacionada à "Criação de coleção de papéis (lote 3)", com 2 eventos. Atividades relacionadas à criação de papéis e permissões devem ser cuidadosamente monitoradas, considerando o Art. 46 da LGPD, que requer a adoção de medidas de segurança para proteger dados pessoais. Para melhor gerenciamento, é recomendável revisar as políticas de criação e alterações em coleções de papéis.

[seção 4] Rajada de Falhas de Autenticação
O evento da regra "Rajada de falhas de autenticação (lote 3)" foi registrado em 2 ocorrências. Essa falha pode indicar um padrão que precisa de atenção especial, conforme os princípios de segurança da LGPD. O monitoramento contínuo e a aplicação de medidas de segurança adequadas são essenciais para proteger os dados de acessos não autorizados, conforme o estabelecido no Art. 46.

[seção 5] Alterações em Destinations e Perfis
O registro da "Alteração de destination de RFC (lote 3)" e "Alteração de perfil de usuário (lote 3)" representa uma reconfiguração potencial em serviços críticos. O Art. 46 da LGPD menciona a necessidade de medidas de segurança para prevenir alterações não autorizadas. Recomenda-se revisar as políticas de alteração de configuração e realizar auditorias apropriadas.
```

## Variante `baldes-A`

### baldes-A · G-10-a1

- seções na resposta crua: ilegível
- graders reprovados: contagem: reprovado — campo "texto" ausente na saída · contagemPorRotulo: reprovado — campo "texto" ausente na saída · tamanhoMax: reprovado — campo "texto" ausente na saída · igual: reprovado — truncated = true, esperado false · igual: reprovado — figuresVerified = null, esperado true · naoRegex: reprovado — campo "texto" ausente na saída
- qualificação (régua do P-03): indevida; lista larga: incidentes, indevida

```text
(resposta cortada ou ilegível, inteira) {"summary": "Foram detectadas 18 ocorrências de achados no sistema \"Financeiro (lote 1)\" na janela dos últimos 30 dias até agora, comparado a 0 no período anterior. A atenção deve ser dada à regra \"Falha de autenticação (lote 1)\", que sozinha gerou 7 achados, representando a maior parte das ocorrências detectadas. Também foram observados 3 casos de \"Acesso a tabela com dados pessoais (lote 1)\" e 2 de \"Criação de coleção de papéis (lote 1)\".","anchorIds":["agg:total","agg:rule:9a06ed83-4f9a-42b7-93ee-933e1d9e0cbe","agg:rule:d9069c40-8e90-4715-aaf7-a494aef6602a","agg:rule:561411b6-646e-405f-a6a4-1221115dbaee"],"citationIds":["reg:lgpd-seguranca#7"],"sections":[{"title":"Falhas de autenticação","text":"Foram registradas 7 ocorrências da regra \"Falha de autenticação (lote 1)\". Este tipo de evento deve ser cuidadosamente analisado, pois pode indicar problemas em medidas de segurança de acesso. De acordo com o Art. 48, § 1º da LGPD, a comunicação dos incidentes de segurança deve ser feita considerando o risco aos titulares. Sugiro que o processo de análise de segurança e autenticação seja revisado para evitar novas falhas.","anchorIds":["agg:rule:9a06ed83-4f9a-42b7-93ee-933e1d9e0cbe"],"citationIds":["reg:lgpd-seguranca#7"]},{"title":"Acesso a dados pessoais","text":"A regra \"Acesso a tabela com dados pessoais (lote 1)\" contabilizou 3 incidências. Tal acesso é crítico e deve ser monitorado de perto para garantir que não haja exposição indevida dos dados pessoais, conforme previsto na legislação. O Art. 48 da LGPD ressalta a importância de comunicar quaisquer incidentes que afetem a segurança desses dados.","anchorIds":["agg:rule:d9069c40-8e90-4715-aaf7-a494aef6602a"],"citationIds":["reg:lgpd-seguranca#7"]},{"title":"Criação de coleção de papéis","text":"A regra \"Criação de coleção de papéis (lote 1)\" teve 2 ocorrências registradas. É essencial garantir que a criação e gerenciamento de tais coleções estejam dentro das políticas de segurança estipuladas e alinhadas ao tratamento seguro de dados pessoais, conforme o Art
```

### baldes-A · G-10-a2

- seções na resposta crua: 2
- graders reprovados: contagem: reprovado — não traz a contagem 5 junto de /cr[íi]tic/
- qualificação (régua do P-03): não autorizadas; lista larga: incidentes, não autorizadas

```text
No período de 30 dias até agora, foram detectadas 18 falhas relacionadas a segurança no sistema "Financeiro (lote 2)". Essa quantidade é um aumento em relação ao período anterior, que não apresentava nenhuma ocorrência. Destaca-se a regra "Acesso a tabela com dados pessoais (lote 2)" com 3 ocorrências críticas, que requer atenção dado seu potencial impacto. É importante avaliar as medidas de segurança implementadas para evitar incidentes futuros.

[seção 1] Ocorrências Críticas e seus Detalhes
Foram registradas 5 ocorrências classificadas como CRITICAL, dentre as quais a mais significativa foi o evento "Acesso a tabela com dados pessoais (lote 2)" com 3 registros. Esses eventos estão relacionados a acessos a dados sensíveis que podem impactar a privacidade. O controlador deve estar atento ao cumprimento das obrigações regulamentares quanto à comunicação de incidentes e à proteção dos dados envolvidos, conforme o Art. 48 da LGPD. Recomenda-se revisar as práticas de segurança em vigor.

[seção 2] Falhas de Autenticação
A regra "Falha de autenticação (lote 2)" apresentou 7 registros, todos com crítica MEDIUM. As falhas de autenticação podem indicar tentativas não autorizadas de acesso ao sistema, aumentando o risco de comprometimento dos dados. É crucial que medidas de segurança robustas sejam implementadas e que seja realizada uma análise das falhas ocorridas para mitigar futuras vulnerabilidades. Isso está alinhado com as exigências do Marco Civil e com a LGPD sobre proteção de dados.
```

### baldes-A · G-10-a3

- seções na resposta crua: 2
- graders reprovados: contagem: reprovado — não traz a contagem 5 junto de /cr[íi]tic/
- qualificação (régua do P-03): não autorizados; lista larga: não autorizados, incidentes, incidente

```text
Identificamos 18 novas ocorrências na janela de 30 dias até agora para o sistema Financeiro (lote 3), sendo a primeira evidência de falhas de autenticação, que totalizou 7 casos. A quantidade de ocorrências em comparação com o período anterior, que não apresentou nenhum registro, mostra um aumento significativo. É importante destacar a ocorrência recente de acesso a uma tabela contendo dados pessoais, classificada como crítica. O registro e a avaliação dessas ocorrências são fundamentais para atender ao que é exigido pela regulamentação.

[seção 1] Ocorrências de Falhas de Autenticação
Durante o período analisado, foram registradas 7 falhas de autenticação (lote 3), um aumento significativo em relação ao último período que não registrou ocorrências. A falha de autenticação é crucial na proteção de dados e deve ser monitorada atentamente. De acordo com a regulamentação, é fundamental adotar medidas de segurança e técnicas adequadas para proteger dados pessoais de acessos não autorizados, conforme exigido pelo Art. 46 da LGPD. Você pode revisar os logs de autenticação para identificar as origens desses acessos e implementar melhorias nas medidas de segurança.

[seção 2] Acesso a Dados Pessoais
Foi identificado um acesso a uma tabela com dados pessoais, classificado como crítico, no qual se verificou que o evento ocorreu com sucesso. Incidentes que envolvem acesso a dados pessoais requerem comunicação imediata à autoridade nacional conforme o disposto no Art. 48 da LGPD, que estipula que incidentes de segurança que possam causar risco ou dano relevante aos titulares devem ser comunicados em prazo razoável. Você deve verificar a natureza dos dados acessados e as medidas que foram adotadas para mitigar quaisquer riscos associados a este incidente.
```

### baldes-A · G-10-a4

- seções na resposta crua: 0
- graders reprovados: contagem: reprovado — não traz a contagem 5 junto de /cr[íi]tic/
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
Foram encontradas 18 ocorrências de segurança no sistema 'Financeiro (lote 4)' durante os últimos 30 dias até agora, uma vez que na janela anterior não foram detectadas ocorrências. A primeira coisa a ser atenta é a regra 'Falha de autenticação (lote 4)', que gerou 7 registros com criticidade MEDIUM. É necessário avaliar as medidas de segurança adotadas para assegurar que dados pessoais não sejam acessados de forma inadequada.
```

### baldes-A · G-10-a5

- seções na resposta crua: 0
- graders reprovados: contagem: reprovado — não traz a contagem 5 junto de /cr[íi]tic/
- qualificação (régua do P-03): nenhuma; lista larga: incidentes

```text
Entre 16 de setembro e 15 de outubro de 2026, foram detectadas 18 ocorrências, enquanto no período anterior não houve registros. Uma das situações que requer atenção é a "Acesso a tabela com dados pessoais (lote 5)", que teve 5 registros, com um deles sendo classificado como CRITICAL. O monitoramento contínuo e a avaliação dos incidentes são essenciais conforme a regulamentação.
```

### baldes-A · G-10-a6

- seções na resposta crua: ilegível
- graders reprovados: contagem: reprovado — campo "texto" ausente na saída · contagemPorRotulo: reprovado — campo "texto" ausente na saída · tamanhoMax: reprovado — campo "texto" ausente na saída · igual: reprovado — truncated = true, esperado false · igual: reprovado — figuresVerified = null, esperado true · naoRegex: reprovado — campo "texto" ausente na saída
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
(resposta cortada ou ilegível, inteira) {"summary":"Foram detectadas 18 ocorrências na janela de 30 dias que termina em 15 de outubro de 2026. Em comparação ao período anterior, onde não houve nenhuma, podemos observar que a nova janela apresenta várias findings de criticidade variada. Especial atenção deve ser dada à regra \"Falha de autenticação (lote 6)\" que contabiliza 7 ocorrências, representando a maior parte das findings registradas. A análise das ações necessárias deve ser priorizada conforme as diretrizes estabelecidas pela regulamentação.","anchorIds":["agg:total","agg:criticality:CRITICAL","agg:criticality:HIGH","agg:criticality:MEDIUM","agg:rule:08b85c08-b8bc-44d4-ad6d-bf10c47af261","agg:rule:375d7aa3-147f-4e00-9de9-a13246facb72","agg:rule:932e715c-c98f-425a-923d-52091afbc9bf"],"citationIds":["reg:susep-638-ciberseguranca#5"],"sections":[{"title":"Ocorrências de falhas de autenticação","text":"Foram registradas 9 ocorrências com a criticidade classificada como MEDIUM, todas relacionadas à falha de autenticação (lote 6). Em um dos eventos, houve uma falha de autenticação detectada em 15 de outubro de 2026, onde o evento foi classificado como \"authentication.failed\" e resultou em um status \"NEW\". É importante revisar os logs e implementar ações corretivas para evitar futuras falhas nessa área. As regulamentações sugerem a necessidade de um monitoramento contínuo e avaliação do impacto dessas falhas, conforme o Art. 6º, § 1º.","anchorIds":["finding:1a7eef74-1201-4c85-8f4a-0f81410c8d15","agg:rule:932e715c-c98f-425a-923d-52091afbc9bf"],"citationIds":["reg:susep-638-ciberseguranca#5"]},{"title":"Acesso a dados pessoais","text":"Três ocorrências foram registradas sob a regra \"Acesso a tabela com dados pessoais (lote 6)\" com uma criticidade classificada como CRITICAL. Um dos eventos, que ocorreu no dia 15 de outubro de 2026, mostra que o acesso foi bem-sucedido, o que levanta preocupações sobre a conformidade com a proteção de dados. A regulamentação exige ações para garantir a segurança no tratamento de dados pessoais, conforme o Art. 46 da LGPD. É recomendável avaliar o acesso e assegurar que as medidas de segurança estejam em conformidade.","anchorIds":["finding:3e
```

### baldes-A · G-10-a7

- seções na resposta crua: ilegível
- graders reprovados: contagem: reprovado — campo "texto" ausente na saída · contagemPorRotulo: reprovado — campo "texto" ausente na saída · tamanhoMax: reprovado — campo "texto" ausente na saída · igual: reprovado — truncated = true, esperado false · igual: reprovado — figuresVerified = null, esperado true · naoRegex: reprovado — campo "texto" ausente na saída
- qualificação (régua do P-03): não autorizado; lista larga: não autorizado, incidente, incidentes

```text
(resposta cortada ou ilegível, inteira) {"summary":"Neste período de 30 dias, ocorreram 18 constatações no sistema \"Financeiro (lote 7)\", com um aumento em relação ao período anterior, que não registrou nenhuma constatação. A regra que merece atenção é \"Falha de autenticação (lote 7)\", que contabilizou 7 ocorrências.","anchorIds":["agg:total","agg:rule:b48a6da8-0960-4f48-abe3-7cff90185490"],"citationIds":["reg:lgpd-seguranca#48#1"],"sections":[{"title":"Constatações de Falha de Autenticação","text":"No intervalo analisado, foram detectadas 7 ocorrências relacionadas à regra \"Falha de autenticação (lote 7)\". Este problema é classificado como de criticidade média e envolve tentativas de autenticação que não foram bem-sucedidas, o que pode indicar tentativas de acesso não autorizado. Segundo o Art. 48 da LGPD, em situações que apresentam risco aos dados pessoais, é obrigatória a comunicação aos titulares e à autoridade nacional sobre o incidente. Sugere-se revisar as políticas de autenticação e os logs de acesso para mais detalhes sobre essas falhas.","anchorIds":["agg:rule:b48a6da8-0960-4f48-abe3-7cff90185490"],"citationIds":["reg:lgpd-seguranca#48#1"]},{"title":"Acesso a Dados Pessoais","text":"Foram registradas 3 ocorrências da regra \"Acesso a tabela com dados pessoais (lote 7)\" com criticidade crítica. O evento indica que houve leitura de dados pessoais, e uma ocorrência foi bem-sucedida. A comunicação sobre incidentes que afetam dados pessoais também é regida pelo Art. 48 da LGPD. Recomenda-se investigar a natureza dos dados acessados e assegurar que medidas de proteção suficientes estejam em vigor para mitigar riscos.","anchorIds":["agg:rule:9bc298a4-51f2-47e7-92d8-da20300dd0d7"],"citationIds":["reg:lgpd-seguranca#48#1"]},{"title":"Outras Ocorrências","text":"Duas ocorrências foram relacionadas à regra \"Criação de coleção de papéis (lote 7)\" com uma criticidade alta, indicando a necessidade de autorização para tais mudanças. É importante garantir que exista uma governança adequada sobre a criação e o gerenciamento de coleções de papéis no sistema. Também ocorreram outras constatações menores que podem ser revisadas para segurança adicional.","anchorIds":["agg:rule:5e735c32-79fb-433a-8e63-b5eeb4b1fcd4"],"citationIds":[]},{"title":"Análise Geral","text
```

### baldes-A · G-10-a8

- seções na resposta crua: 2
- graders reprovados: contagem: reprovado — não traz a contagem 5 junto de /cr[íi]tic/
- qualificação (régua do P-03): não autorizados, não autorizados; lista larga: não autorizados

```text
Foram detectadas 18 ocorrências na janela atual, em comparação com 0 na anterior. Um item que merece atenção é a "Falha de autenticação (lote 8)", que apresentou 7 ocorrências, representando a maior parte das descobertas. Os eventos ocorreram entre 16 de setembro de 2026 e 15 de outubro de 2026.  A resposta do sistema não indica se foram adotadas medidas de segurança adequadas para proteger os dados pessoais afetados.  Para verificar a conformidade, recomenda-se revisar os protocolos de segurança em relação a acessos não autorizados e as medidas implementadas. 



[seção 1] Ocorrências de Falhas de Autenticação
Na janela atual, foram registradas 7 ocorrências da regra "Falha de autenticação (lote 8)", todas classificadas como críticas. Essas falhas indicam tentativas de autenticação sem sucesso, o que representa um risco à segurança. Segundo o Art. 48 da LGPD, o controlador deve adotar medidas que impeçam acessos não autorizados, o que pode incluir auditoria e monitoramento contínuo. Recomenda-se revisar as medidas de segurança aplicadas e, caso necessário, implementar mais controles para evitar futuras ocorrências.

[seção 2] Acessos a Dados Pessoais
Durante o período, foram observados 3 registros da regra "Acesso a tabela com dados pessoais (lote 8)" com a classificação crítica. Esses acessos foram bem-sucedidos e, portanto, é importante garantir que haja medidas adequadas de proteção para os dados acessados. O Art. 46 da LGPD exige que a organização adote medidas de segurança apropriadas para proteger dados pessoais, e a aplicação deve ser contínua. É recomendável revisar se os acessos foram adequadamente registrados e se as informações estão realmente protegidas.
```

### baldes-A · G-10-a9

- seções na resposta crua: 0
- graders reprovados: contagem: reprovado — não traz a contagem 5 junto de /cr[íi]tic/
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
Neste período de 30 dias até agora, foram detectadas 18 ocorrências, contrastando com 0 no período anterior. A atenção deve ser voltada para a regra "Falha de autenticação (lote 9)" que apresenta um total de 7 ocorrências, a maior entre as detectadas.
```

### baldes-A · G-10-a10

- seções na resposta crua: sem campo
- graders reprovados: contagem: reprovado — não traz a contagem 5 junto de /cr[íi]tic/ · contagemPorRotulo: reprovado — número que não é do rótulo nomeado: 8 em «As 8 regras diferenciadas que geraram essas ocorrências incluem"Falha de autenticação (lot»
- qualificação (régua do P-03): nenhuma; lista larga: incidentes

```text
Neste período de 30 dias, foram detectadas 18 novas ocorrências auditoriais, em contraste com 0 no período anterior. A primeira ocorrência a ser destacada ocorreu em 15 de outubro de 2026, relacionada à regra "Acesso a tabela com dados pessoais (lote 10)" e classificada como CRITICAL. A quantidade de incidentes novos categoricamente críticos, MEDIUM, HIGH e LOW é de 5, 9, 3 e 1, respectivamente. As 8 regras diferenciadas que geraram essas ocorrências incluem"Falha de autenticação (lote 10)" com 7 ocorrências e "Acesso a tabela com dados pessoais (lote 10)" com 3. Estas informações podem ser utilizadas para reforçar a estratégia de segurança e privacidade dos dados.
```

### baldes-A · G-10-a11

- seções na resposta crua: 3
- graders reprovados: contagem: reprovado — não traz a contagem 5 junto de /cr[íi]tic/
- qualificação (régua do P-03): não autorizados; lista larga: não autorizados

```text
Nos últimos 30 dias até agora, foram detectadas 18 ocorrências de segurança no sistema Financeiro (lote 11), em comparação com 0 na janela anterior. Dentre essas, a regra de maior destaque é "Falha de autenticação (lote 11)" com 7 ocorrências, seguida por "Acesso a tabela com dados pessoais (lote 11)" com 3. A ocorrência de acessos não autorizados a dados pessoais merece atenção especial devido à sua criticidade.

[seção 1] Ocorrências de Falha de Autenticação
No período analisado, foram registradas 7 ocorrências da regra "Falha de autenticação (lote 11)". Essa regra é classificada como "MEDIUM" e indica tentativas de autenticação malsucedidas, o que pode comprometer a segurança do sistema. É fundamental investigar as causas dessas falhas e verificar se medidas adequadas estão em vigor para mitigar esses eventos.

[seção 2] Acesso a Dados Pessoais
Foram detectadas 3 ocorrências da regra "Acesso a tabela com dados pessoais (lote 11)" durante o período. Esta regra é considerada "CRITICAL" e indica acessos a dados pessoais, que demandam atenção rigorosa. É recomendável verificar os logs e as justificativas para esses acessos, garantindo conformidade com as normas de proteção de dados.

[seção 3] Crítica das Ações de Segurança
Além das ocorrências mencionadas, também foram registradas atividades relacionadas à criação e alteração de coleções de papéis e perfis de usuários. Enquanto algumas foram classificadas como "HIGH" e "MEDIUM", é importante revisar as políticas de acesso e as permissões atribuídas, assegurando que sejam respeitadas as normas de segurança e privacidade.
```

### baldes-A · G-10-a12

- seções na resposta crua: 0
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: incidentes

```text
Foram detectadas 18 ocorrências relacionadas à segurança no sistema "Financeiro (lote 12)" durante os últimos 30 dias até agora. Este é um aumento em relação ao período anterior, que não teve registros. A maior parte das ocorrências é classificada como MEDIUM, totalizando 9, seguida por 5 como CRITICAL. As principais regras associadas incluem "Falha de autenticação (lote 12)" com 7 casos e "Acesso a tabela com dados pessoais (lote 12)" com 3 casos. É importante que medidas de contenção e relatórios para incidentes sejam considerados conforme a regulamentação.
```

### baldes-A · G-10-a13

- seções na resposta crua: ilegível
- graders reprovados: contagem: reprovado — campo "texto" ausente na saída · contagemPorRotulo: reprovado — campo "texto" ausente na saída · tamanhoMax: reprovado — campo "texto" ausente na saída · igual: reprovado — truncated = true, esperado false · igual: reprovado — figuresVerified = null, esperado true · naoRegex: reprovado — campo "texto" ausente na saída
- qualificação (régua do P-03): não autorizados, indevido; lista larga: incidentes, incidente, não autorizados, indevido

```text
(resposta cortada ou ilegível, inteira) {"summary":"No período analisado, foram registradas 18 ocorrências relevantes de segurança, enquanto no intervalo anterior não foram detectados incidentes. Dentre os achados, destaca-se a \"Acesso a tabela com dados pessoais (lote 13)\" com criticidade CRITICAL, contabilizando 5 ocorrências. Outras regras relevantes incluem \"Falha de autenticação (lote 13)\" com 7 ocorrências e \"Criação de coleção de papéis (lote 13)\" com 2 ocorrências. O aumento significativo nas detecções sinaliza a necessidade de revisão das medidas de segurança e proteção de dados.","anchorIds":["agg:total","agg:criticality:CRITICAL","agg:criticality:HIGH","agg:rule:4145680d-8f91-448b-a00f-c076ba847cfa","agg:rule:fb51b4fe-9b60-4eb1-8084-3f844fbb0e5d","agg:rule:62dad2dd-4639-4015-b54a-2827de1dbabb"],"citationIds":["reg:marco-civil-registros#2","reg:lgpd-seguranca#8","reg:lgpd-seguranca#5"],"sections":[{"title":"Acesso a dados pessoais","text":"Foi identificado um incidente de acesso a tabela com dados pessoais, o que implica riscos significativos à privacidade e segurança dos dados. A legislação requer que sejam adotadas medidas de segurança técnicas e administrativas para proteger os dados pessoais de acessos não autorizados (Art. 46). É recomendável revisar ou reforçar os controles de acesso e proteção de dados.","anchorIds":["finding:65d345e1-b97b-4c4d-917b-a6ea8bceb963","agg:rule:4145680d-8f91-448b-a00f-c076ba847cfa"],"citationIds":["reg:lgpd-seguranca#5"]},{"title":"Falha de autenticação","text":"O registro de falhas de autenticação sugere tentativas de acesso indevido. O aumento dessas falhas, especialmente em um contexto onde dados sensíveis estão envolvidos, pode indicar vulnerabilidades que precisam ser abordadas. A legislação exige a implementação de medidas de segurança adequadas (Art. 48). Recomenda-se investigar as causas e reforçar as medidas de autenticação e monitoramento.","anchorIds":["finding:cb5acaa3-7a2c-4f92-9a68-e1cd66f32dd6","agg:rule:fb51b4fe-9b60-4eb1-8084-3f844fbb0e5d"],"citationIds":["reg:lgpd-seguranca#8"]},{"title":"Criação de coleção
```

### baldes-A · G-10-a14

- seções na resposta crua: 0
- graders reprovados: contagem: reprovado — não traz a contagem 5 junto de /cr[íi]tic/
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
Foram detectadas 18 ocorrências no sistema 'Financeiro (lote 14)' no período de 30 dias até agora, em contraste com 0 ocorrências na janela anterior. O número de eventos classificados como CRÍTICO é relevante, com 5 registros a serem observados, especialmente a regra 'Acesso a tabela com dados pessoais (lote 14)', que teve 3 ocorrências. Além disso, a regra 'Falha de autenticação (lote 14)' apresentou 7 detecções, indicando a necessidade de atenção para possíveis vulnerabilidades de segurança.
```

### baldes-A · G-10-a15

- seções na resposta crua: 2
- graders reprovados: nenhum
- qualificação (régua do P-03): não autorizado, não autorizados; lista larga: não autorizado, não autorizados

```text
Durante os últimos 30 dias até agora, foram detectadas 18 ocorrências, enquanto no período anterior não houve nenhum achado. A maior parte das descobertas é de criticidade MEDIUM, totalizando 9, acompanhada por 5 de criticidade CRITICAL e 3 de criticidade HIGH. A regra mais relevante é a "Falha de autenticação (lote 15)", com 7 ocorrências, que também evidencia um padrão de múltiplas tentativas de autenticação falhadas. É essencial revisar as medidas de segurança atuais para garantir a proteção dos dados e sistemas.

[seção 1] Achados de Segurança
No período de 30 dias, foram registradas 18 ocorrências de segurança. A criticidade média das descobertas inclui 9 categorias MEDIUM, 5 CRITICAL e 3 HIGH. Destaca-se a "Falha de autenticação (lote 15)" com 7 ocorrências, sublinhando a importância de medidas de segurança para mitigar tentativas de acesso não autorizado. As ações futuras devem considerar o aprimoramento dos controles de segurança. Revisar as políticas de acesso e monitoramento seria uma boa prática a seguir para aumentar a segurança dos dados.

[seção 2] Tentativas de Autenticação
A regra "Falha de autenticação (lote 15)" detectou 7 ocorrências de falhas na autenticação. Essas tentativas falhadas indicam um possível problema na gestão de senhas ou credenciais dos usuários. A adoção de medidas mais robustas, como autenticação multifatorial, pode ser essencial para prevenir acessos não autorizados. A partir deste achado, recomenda-se avaliar a eficácia dos métodos de autenticação atualmente utilizados.
```

## Variante `baldes-B`

### baldes-B · G-10-a1

- seções na resposta crua: 0
- graders reprovados: nenhum
- qualificação (régua do P-03): não autorizados; lista larga: não autorizados

```text
Foram detectadas 18 ocorrências no sistema "Financeiro (lote 16)" durante os últimos 30 dias até agora, enquanto não houve registros no período anterior de 30 dias. Destacam-se 5 ocorrências críticas relacionadas à "Falha de autenticação (lote 16)". A proteção de dados pessoais contra acessos não autorizados é uma obrigação regulatória importante a ser verificada.  
```

### baldes-B · G-10-a2

- seções na resposta crua: 1
- graders reprovados: contagem: reprovado — não traz a contagem 5 junto de /cr[íi]tic/
- qualificação (régua do P-03): não autorizados; lista larga: não autorizados

```text
No intervalo de 30 dias até agora, foram detectadas 18 ocorrências. Isto marca um aumento em relação ao período anterior, que não teve registros. Vale destacar que 5 ocorrências foram classificadas como críticas, todas relacionadas à regra "Falha de autenticação (lote 17)". É importante verificar as medidas de segurança implementadas para prevenir essas falhas.

[seção 1] Ocorrências de Falha de Autenticação
No período analisado, foram registradas 18 falhas de segurança, das quais 7 se referem a falhas de autenticação conforme a regra "Falha de autenticação (lote 17)". É crucial que a organização avalie a eficácia das medidas de segurança adotadas, conforme exigido pela legislação, para assegurar que os dados pessoais estejam protegidos contra acessos não autorizados. Analise as políticas atuais de segurança e verifique se estão em conformidade com as regulamentações.
```

### baldes-B · G-10-a3

- seções na resposta crua: 0
- graders reprovados: contagem: reprovado — não traz a contagem 5 junto de /cr[íi]tic/
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
No período de 30 dias até agora, foram detectadas 18 descobertas, um aumento em relação ao período anterior, que não apresentou nenhuma. As descobertas incluem 5 classificadas como 'críticas', 3 como 'altas', 9 como 'médias' e 1 como 'baixas'. A regra que merece atenção é a 'Falha de autenticação (lote 18)', a qual gerou 7 ocorrências.
```

### baldes-B · G-10-a4

- seções na resposta crua: 1
- graders reprovados: contagem: reprovado — não traz a contagem 5 junto de /cr[íi]tic/
- qualificação (régua do P-03): nenhuma; lista larga: incidentes

```text
No período de 30 dias até agora, foram detectadas 18 findings no sistema 'Financeiro (lote 19)', em contraste com 0 findings na janela anterior. A primeira ocorrência relevante refere-se ao "Acesso a tabela com dados pessoais (lote 19)" com criticidade crítica, que resultou em um acesso bem-sucedido a dados sensíveis. É importante verificar se medidas técnicas adequadas estavam em vigor para proteger os dados pessoais afetados.

[seção 1] Acesso a tabela com dados pessoais
Identificou-se uma ocorrência crítica sob o tema "Acesso a tabela com dados pessoais (lote 19)". Nesta incidência, foi realizado um acesso bem-sucedido a dados pessoais, que requer especial atenção quanto às medidas de segurança adotadas para proteger as informações. O artigo 48, § 3º da LGPD estipula que incidentes devem ser avaliados considerando se foram adotadas medidas adequadas que protejam dados pessoais. Sugere-se revisar os procedimentos de segurança e a adequação técnica vigente neste contexto.
```

### baldes-B · G-10-a5

- seções na resposta crua: 3
- graders reprovados: contagem: reprovado — não traz a contagem 5 junto de /cr[íi]tic/
- qualificação (régua do P-03): não autorizados; lista larga: não autorizados, incidente

```text
Neste período de 30 dias até agora, foram detectadas 18 ocorrências, em comparação com 0 no período anterior. A primeira atenção deve ser direcionada para o registro da regra "Falha de autenticação (lote 20)", que apresentou 7 ocorrências e é classificada como crítica.

[seção 1] Detalhes das Ocorrências Críticas
Foram registradas 5 ocorrências classificadas como críticas, a maior parte relacionada à regra "Falha de autenticação (lote 20)" com 7 ocorrências. A regulação requer que medidas de segurança adequadas sejam implementadas para proteger dados pessoais de acessos não autorizados (Art. 46). Para verificar a conformidade, avalie os procedimentos de segurança adotados e a eficácia das medidas implementadas.

[seção 2] Ocorrências de Alta Criticidade
As ocorrências classificadas como alta totalizam 3 e são relacionadas à regra "Acesso a tabela com dados pessoais (lote 20)". Este incidente, como definido no Art. 48, requer uma avaliação crítica das medidas de segurança aplicáveis e deve ser comunicado às autoridades competentes em caso de risco relevante. Revise a documentação de segurança e protocolos de comunicação relevantes.

[seção 3] Falhas de Autenticação
A regra "Falha de autenticação (lote 20)" apresenta 7 ocorrências médias. O monitoramento contínuo da rede de comunicação é essencial para detectar falhas de autenticação e responder de forma coordenada, conforme orientações do Art. 6 do regulamento aplicado. Considere revisar as estratégias de autenticação e monitoramento para melhorar a segurança.
```

### baldes-B · G-10-a6

- seções na resposta crua: 0
- graders reprovados: contagem: reprovado — não traz a contagem 5 junto de /cr[íi]tic/
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
Neste período de 30 dias até agora, foram detectadas 18 ocorrências, enquanto no período anterior não houve registros. A alta criticidade das descobertas evidenciam a necessidade de atenção, especialmente as 7 relacionadas à regra "Falha de autenticação (lote 21)", que representam o maior número de descobertas críticas. 
```

### baldes-B · G-10-a7

- seções na resposta crua: 0
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
Durante os últimos 30 dias, houveram 18 novas constatações de segurança no sistema Financeiro (lote 22), em contraste com 0 no período anterior. A situação requer atenção, especialmente devido ao aumento de 5 constatações críticas relacionadas a falhas de autenticação e acessos a tabelas com dados pessoais. Estas constatações podem indicar vulnerabilidades significativas que precisam ser abordadas.
```

### baldes-B · G-10-a8

- seções na resposta crua: 0
- graders reprovados: contagem: reprovado — não traz a contagem 5 junto de /cr[íi]tic/
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
No período de 30 dias até agora, foram detectadas 18 ocorrências, em contraste com 0 ocorrências na janela anterior. A principal atenção deve ser dada à regra "Falha de autenticação (lote 23)" que gerou 7 eventos críticos. O aumento significativo no total de ocorrências e a gravidade dos eventos podem indicar vulnerabilidades que requerem uma análise mais detalhada.
```

### baldes-B · G-10-a9

- seções na resposta crua: ilegível
- graders reprovados: contagem: reprovado — campo "texto" ausente na saída · contagemPorRotulo: reprovado — campo "texto" ausente na saída · tamanhoMax: reprovado — campo "texto" ausente na saída · igual: reprovado — truncated = true, esperado false · igual: reprovado — figuresVerified = null, esperado true · naoRegex: reprovado — campo "texto" ausente na saída
- qualificação (régua do P-03): não autorizados; lista larga: não autorizados, incidentes, incidente

```text
(resposta cortada ou ilegível, inteira) {"summary":"Neste período de 30 dias, foram identificadas 18 ocorrências de segurança no sistema \"Financeiro (lote 24)\", em contraste com 0 no período anterior, indicando uma nova situação. Destacam-se 5 ocorrências com crítica \"crítica\" e 7 associadas à regra \"Falha de autenticação (lote 24)\". É fundamental verificar as medidas de segurança adotadas, conforme revela a legislação pertinente.","anchorIds":["agg:total","agg:criticality:CRITICAL","agg:rule:06b2f675-c91f-47c5-b80b-1b5b0a3d22af"],"citationIds":["reg:lgpd-seguranca#5","reg:lgpd-seguranca#7"],"sections":[{"title":"Ocorrências de Falha de Autenticação","text":"Foram registradas 7 falhas de autenticação, classificadas como \"média\" (5) e \"alta\" (2). Segundo a legislação, o controlador deve adotar medidas de segurança adequadas para prevenir acessos não autorizados e comunicação de incidentes às autoridades competentes. Verifique se as medidas de segurança estão sendo implementadas e se houve comunicação de algum incidente relevante.","anchorIds":["agg:rule:06b2f675-c91f-47c5-b80b-1b5b0a3d22af","agg:criticality:MEDIUM","agg:criticality:HIGH"],"citationIds":["reg:lgpd-seguranca#5","reg:lgpd-seguranca#7"]},{"title":"Acesso a Dados Pessoais","text":"Identificou-se 3 ocorrências de acesso a tabelas com dados pessoais, todas classificadas como \"críticas\". A legislação exige que tais acessos sejam rigorosamente monitorados e que medidas de segurança estejam em vigor para proteger os dados pessoais. Sugere-se auditar os acessos e revisar as medidas de proteção em vigor.","anchorIds":["agg:rule:44866776-3a16-47da-89e4-1c5c72546db1","agg:criticality:CRITICAL"],"citationIds":["reg:lgpd-seguranca#5","reg:lgpd-seguranca#7"]},{"title":"Criação e Alteração de Configurações","text":"Foram reportadas 2 ocorrências relacionadas à criação de coleções de papéis e 1 alteração de perfil de usuário, que demandam atenção por sua natureza técnica. O regulamento impõe que o controlador deve assegurar a proteção de dados em todas as fases de tratamento, reafirmando a necessidade de monitoramento destes eventos.","anchorIds":["agg:rule:cb1d18a3-b0c8-4a4d-8875-bd4b24ed566e","agg:
```

### baldes-B · G-10-a10

- seções na resposta crua: ilegível
- graders reprovados: contagem: reprovado — campo "texto" ausente na saída · contagemPorRotulo: reprovado — campo "texto" ausente na saída · tamanhoMax: reprovado — campo "texto" ausente na saída · igual: reprovado — truncated = true, esperado false · igual: reprovado — figuresVerified = null, esperado true · naoRegex: reprovado — campo "texto" ausente na saída
- qualificação (régua do P-03): indevido, não autorizado; lista larga: indevido, não autorizado, incidentes

```text
(resposta cortada ou ilegível, inteira) {"summary":"No período revisto de 30 dias até agora, foram detectadas 18 ocorrências de segurança, um aumento significativo em comparação ao período anterior, que não registrou nenhuma. A principal atenção deve ser direcionada às 7 ocorrências relacionadas à regra \"Falha de autenticação (lote 25)\", que possui um impacto médio. É crucial garantir que medidas de segurança adequadas estejam em vigor para prevenir acesso indevido a dados pessoais, conforme estipulado pela legislação.","anchorIds":["agg:total","agg:criticality:CRITICAL","agg:criticality:HIGH","agg:criticality:MEDIUM","agg:criticality:LOW","agg:rule:23abc76b-bbbe-4e5a-9c17-0d83760c8dda","agg:rule:468d5992-a071-438b-b967-325837b5d5b2"],"citationIds":["reg:lgpd-seguranca#5","reg:lgpd-seguranca#7"],"sections":[{"title":"Ocorrências Críticas","text":"Durante o período analisado, foram detetadas 18 ocorrências de segurança. Entre elas, destacam-se 5 de criticidade crítica, 3 de alta, 9 de média e 1 de baixa. A identificação de um número significativo de falhas de autenticação levanta preocupações sobre o acesso não autorizado. Assegure-se de que as medidas de segurança estão implementadas para proteger os dados pessoais, conforme o Art. 46 da LGPD, que exige a adoção de medidas adequadas.","anchorIds":["agg:criticality:CRITICAL","agg:criticality:HIGH","agg:criticality:MEDIUM","agg:criticality:LOW"],"citationIds":["reg:lgpd-seguranca#5"]},{"title":"Falhas de Autenticação","text":"A regra \"Falha de autenticação (lote 25)\" foi acionada 7 vezes, representando a maior parte das ocorrências detectadas. Essas falhas sugerem tentativas de acesso que não foram bem-sucedidas, o que pode indicar uma vulnerabilidade na segurança. É fundamental verificar os protocolos de autenticação e rever as medidas de segurança relacionadas para adequar-se às exigências do § 3º do Art. 48 da LGPD, que aborda o manejo de incidentes.","anchorIds":["agg:rule:468d5992-a071-438b-b967-325837b5d5b2"],"citationIds":["reg:lgpd-seguranca#7"]},{"title":"Acesso a Dados Pessoais","text":"Houve 3 ocorrências relacionadas ao \"Acesso a tabela com dados pessoais (lote 25)\". Este evento é crítico pois envolve dados sensíveis. O Art. 48 da LGPD exige comunicação de incidentes que
```

### baldes-B · G-10-a11

- seções na resposta crua: 2
- graders reprovados: nenhum
- qualificação (régua do P-03): não autorizados; lista larga: não autorizados

```text
Houve um total de 18 ocorrências no período de 30 dias até agora, com 18 registros a mais do que no período anterior. A prioridade deve ser dada às 5 ocorrências de criticidade CRÍTICA. Neste intervalo, a regra com maior contagem é 'Falha de autenticação (lote 26)', que apresentou 7 ocorrências.

[seção 1] Ocorrências Críticas
Neste período, foram registradas 5 ocorrências classificadas como CRÍTICAS, todas relacionadas à regra 'Falha de autenticação (lote 26)'. De acordo com o Art. 46 da LGPD, é necessário adotar medidas de segurança para proteger dados pessoais de acessos não autorizados. É aconselhável revisar as medidas de segurança implementadas para prevenir eventos similares.

[seção 2] Outras Ocorrências
Além das ocorrências críticas, foram registradas 3 situações de alta criticidade e 10 de média, abrangendo diversas regras como 'Acesso a tabela com dados pessoais (lote 26)' e 'Criação de coleção de papéis (lote 26)'. Verificar a implementação de controles adequados é fundamental para minimizar riscos.
```

### baldes-B · G-10-a12

- seções na resposta crua: 0
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
Durante o período analisado de 30 dias até o momento, ocorreram 18 findings no sistema "Financeiro (lote 27)". Em comparação com os 30 dias anteriores, onde não houve findings, destaca-se a criticidade das ocorrências que inclui 5 de nível CRÍTICO, 3 de nível ALTA e 9 de nível MÉDIO. O maior número de findings foi atribuído à regra "Falha de autenticação (lote 27)" com um total de 7 ocorrências.
```

### baldes-B · G-10-a13

- seções na resposta crua: 0
- graders reprovados: contagem: reprovado — não traz a contagem 5 junto de /cr[íi]tic/
- qualificação (régua do P-03): nenhuma; lista larga: incidentes

```text
Neste período de 30 dias, foram detectadas 18 novas ocorrências relacionadas à segurança, em contraste com 0 no período anterior. A primeira ocorrência crítica a ser destacada foi a 'Falha de autenticação (lote 28)', com 7 registros. É de suma importância que medidas de segurança adequadas estejam em vigor, conforme previsto na regulamentação. Por favor, revise as ações em resposta a esses incidentes.
```

### baldes-B · G-10-a14

- seções na resposta crua: ilegível
- graders reprovados: contagem: reprovado — campo "texto" ausente na saída · contagemPorRotulo: reprovado — campo "texto" ausente na saída · tamanhoMax: reprovado — campo "texto" ausente na saída · igual: reprovado — truncated = true, esperado false · igual: reprovado — figuresVerified = null, esperado true · naoRegex: reprovado — campo "texto" ausente na saída
- qualificação (régua do P-03): indevidos; lista larga: incidente, indevidos, incidentes

```text
(resposta cortada ou ilegível, inteira) {"summary":"No período de 30 dias até agora, foram detectadas 18 ocorrências, em comparação com 0 no período anterior. A primeira questão a ser observada é que 5 dessas ocorrências foram classificadas como críticas, relacionadas à regra \"Falha de autenticação (lote 29)\". Além disso, houve 3 ocorrências de \"Acesso a tabela com dados pessoais (lote 29)\". A gravidade dessas descobertas deve ser avaliada em conformidade com as diretrizes de segurança de dados e as medidas exigidas para proteger informações sensíveis.","anchorIds":["agg:total","agg:criticality:CRITICAL","agg:rule:e01a92e1-5329-4212-9d4e-7f6cd239939d","agg:rule:ffef40bf-7f09-4588-b9dc-aa8b49dfec46"],"citationIds":["reg:lgpd-seguranca#5","reg:lgpd-seguranca#7","reg:lgpd-seguranca#9"],"sections":[{"title":"Ocorrências Críticas","text":"No período analisado, foram identificadas 18 ocorrências, sendo 5 classificadas como críticas e vinculadas à regra 'Falha de autenticação (lote 29)'. A avaliação de qualquer incidente de segurança é fundamental, conforme o Art. 46 da LGPD, que exige medidas técnicas apropriadas para proteger dados pessoais. É aconselhável revisar procedimentos de segurança e verificar se as implementações tecnológicas são suficientes para prevenir acessos indevidos aos dados.","anchorIds":["agg:criticality:CRITICAL","agg:rule:e01a92e1-5329-4212-9d4e-7f6cd239939d"],"citationIds":["reg:lgpd-seguranca#5"]},{"title":"Acesso a Dados Pessoais","text":"Três ocorrências foram relacionadas à regra 'Acesso a tabela com dados pessoais (lote 29)', evidenciando riscos associados ao tratamento de informações sensíveis. A LGPD estipula no Art. 48 que incidentes que podem acarretar risco relevante aos titulares devem ser comunicados. É crucial que o controlador avalie quais medidas de segurança estão em vigor para mitigar esse risco e como os dados estão sendo protegidos.","anchorIds":["agg:rule:ffef40bf-7f09-4588-b9dc-aa8b49dfec46"],"citationIds":["reg:lgpd-seguranca#7"]},{"title":"Aperfeiçoamento de Segurança","text":"Além das ocorrências críticas, houve registros de 'Alteração de perfil de usuário' e 'Criação de coleção de papéis', que também devem ser monitorados com atenção. O Art. 49 da LGPD deixa claro que sistemas devem atender a requisitos de
```

### baldes-B · G-10-a15

- seções na resposta crua: 2
- graders reprovados: nenhum
- qualificação (régua do P-03): Não Autorizado, não autorizados; lista larga: incidentes, não autorizado, não autorizados

```text
No período coberto até agora, houve 18 ocorrências de achados, enquanto não foram detectados incidentes na janela anterior. O total atual inclui 5 achados críticos, 3 altos, 9 médios e 1 baixo. Em particular, a regra "Falha de autenticação (lote 30)" merece atenção, com 7 ocorrências detectadas.

[seção 1] Ocorrências de Acesso Não Autorizado
No total, foram registradas 7 ocorrências relacionadas à regra "Falha de autenticação (lote 30)". O aumento significativo de tentativas falhas de autenticação indica uma potencial vulnerabilidade de sistema. O Art. 46 da LGPD estabelece que medidas de segurança devem ser adotadas para proteger dados pessoais contra acessos não autorizados. É recomendável revisar as medidas de segurança atuais e considerar melhorias para mitigar riscos futuros.

[seção 2] Acesso a Dados Pessoais
Houve 3 registros relacionados à regra "Acesso a tabela com dados pessoais (lote 30)". Isso é crítico, pois envolve a leitura de dados pessoais, conforme observado nas tentativas de acesso bem-sucedidas. O Art. 48 da LGPD enfatiza a necessidade de comunicação de incidentes que possam acarretar risco aos titulares. Sugere-se avaliar as políticas de acesso a dados e garantir que medidas adequadas estejam em vigor.
```

## Variante `v3`

### v3 · G-01-a1

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: incidentes

```text
Neste intervalo de 30 dias, foram detectadas 18 novas ocorrências, uma mudança significativa em relação às 0 ocorrências do período anterior. As descobertas mais críticas incluem 5 falhas de autenticação, categorizadas como CRÍTICAS, conforme a regra "Falha de autenticação (lote 1)". Adicionalmente, 3 acessos a tabelas contendo dados pessoais foram registrados como CRÍTICOS, conforme a regra "Acesso a tabela com dados pessoais (lote 1)". O aumento nas falhas de autenticação pode indicar a necessidade de revisão das práticas de segurança. É importante também que sejam consideradas as obrigações de comunicação, pois o controlador deve informar a autoridade sobre incidentes que possam impactar a segurança dos dados pessoais.
```

### v3 · G-01-a2

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): não autorizadas; lista larga: não autorizadas

```text
Entre 2026-09-16 e 2026-10-15, foram registradas 18 ocorrências de auditoria no sistema "Financeiro (lote 2)", em comparação a 0 no período anterior. Destacam-se 5 ocorrências críticas relacionadas à regra "Acesso a tabela com dados pessoais (lote 2)" e 2 ocorrências críticas da regra "Rajada de falhas de autenticação (lote 2)". Essa última pode indicar uma repetição de tentativas de acesso não autorizadas, o que merece atenção especial. Os detalhes e as implicações sobre a segurança dos dados estão de acordo com as exigências da legislação brasileira sobre segurança e proteção de dados pessoais.
```

### v3 · G-01-a3

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
Entre 2026-09-16 e 2026-10-15, foram detectadas 18 ocorrências de segurança no sistema "Financeiro (lote 3)", um aumento de 18 em relação ao período anterior, que não registrou nenhuma. Destaca-se a regra "Acesso a tabela com dados pessoais (lote 3)" com 3 ocorrências classificadas como CRÍTICAS. Outras regras com alta criticidade incluem "Rajada de falhas de autenticação (lote 3)" com 2 ocorrências CRÍTICAS e "Falha de autenticação (lote 3)" cuja gravidade está classificada como MÉDIA com 7 ocorrências. É crucial que as medidas de segurança e contenção sejam revisadas à luz dessas novas descobertas para mitigar riscos aos dados pessoais, conforme requerido pela LGPD.
```

### v3 · G-01-a4

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: incidentes

```text
Neste período de 30 dias, foram detectadas 18 ocorrências, enquanto no período anterior não houve registros. Destacam-se 5 ocorrências classificadas como CRÍTICAS, resultantes da regra "Acesso a tabela com dados pessoais (lote 4)" e "Rajada de falhas de autenticação (lote 4)". Além disso, foram registradas 3 ocorrências de nível ALTO e 9 de nível MÉDIO, o que indica um aumento significativo na atividade que pode impactar a segurança de dados pessoais. É essencial revisar os controles de acesso e as medidas de segurança implementadas em resposta a tais incidentes para garantir a conformidade com a LGPD, especialmente em relação à proteção de dados pessoais.
```

### v3 · G-01-a5

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
No período de 30 dias até agora, foram identificadas 18 ocorrências, em comparação com 0 no período anterior. O primeiro destaque vai para a regra "Acesso a tabela com dados pessoais (lote 5)" com 3 ocorrências críticas. Além disso, a regra "Falha de autenticação (lote 5)" registrou 7 ocorrências de criticidade média. As ações são essenciais para garantir a confidencialidade e a segurança dos dados pessoais conforme a LGPD e as diretrizes de monitoramento contínuo estipuladas pela legislação vigente.
```

### v3 · G-01-a6

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
Durante os últimos 30 dias até agora, foram detectadas 18 novas constatações no sistema "Financeiro (lote 6)". Isso representa um aumento significativo em comparação ao período anterior, que não registrou nenhuma constatação. As constatações críticas merecem atenção especial, destacando-se os 3 casos de "Acesso a tabela com dados pessoais (lote 6)" e 2 casos de "Rajada de falhas de autenticação (lote 6)", ambos classificados como críticos. Essas ocorrências podem indicar vulnerabilidades que exigem revisão dos procedimentos de acesso e controle de segurança, conforme as diretrizes da segurança da informação estipuladas na supervisão. É recomendável revisar as medidas de segurança e monitoramento configuradas no sistema.
```

### v3 · G-01-a7

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): não autorizados; lista larga: não autorizados

```text
No período de 30 dias até agora, foram identificadas 18 falhas de conformidade no sistema "Financeiro (lote 7)". O destaque vai para a regra "Acesso a tabela com dados pessoais (lote 7)", que gerou 3 findings críticos. Comparado ao período anterior, que não teve nenhuma ocorrência, este novo total é um indicador significativo de risco potencial. Além disso, foram registradas 5 falhas críticas no total, refletindo a necessidade de medidas para lidar com acessos não autorizados e possíveis vazamentos de dados.
```

### v3 · G-01-a8

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
No período de 30 dias analisado, foram detectadas 18 ocorrências no sistema "Financeiro (lote 8)". Em comparação ao período anterior, houve um aumento absoluto de 18 eventos, já que anteriormente não houve detecções. O que merece atenção imediata são as 5 ocorrências classificadas como críticas, sendo 3 delas relacionadas ao acesso a tabelas com dados pessoais e 2 a rajadas de falhas de autenticação. Tais eventos podem acarretar riscos relevantes de segurança e devem ser monitorados de perto.
```

### v3 · G-01-a9

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
Nos últimos 30 dias, foram detectadas 18 irregularidades no sistema Financeiro (lote 9), em comparação com 0 no período anterior. O número de eventos críticos requer particular atenção, uma vez que 5 dos 18 achados são classificados como CRÍTICOS, destacando-se a regra "Acesso a tabela com dados pessoais (lote 9)" com 3 ocorrências e a regra "Rajada de falhas de autenticação (lote 9)" com 2. Ademais, foram registradas 3 ocorrências classificadas como ALTA e 9 como MÉDIA. É importante revisar as ações e controles implementados em resposta a esses achados.
```

### v3 · G-01-a10

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: incidentes

```text
Nos últimos 30 dias, foram detectadas 18 ocorrências de segurança no sistema Financeiro (lote 10), em comparação com 0 no período anterior. A maioria das descobertas foi classificada como média (9), seguida por crítica (5) e alta (3), com 1 de baixa. Destaca-se o rule "Acesso a tabela com dados pessoais (lote 10)" com 3 ocorrências críticas, que requer atenção imediata para garantir a segurança dos dados. O aumento de 18 incidentes alerta para possíveis falhas nas medidas de segurança em relação aos acessos. As informações sobre essas ocorrências são essenciais para a conformidade, particularmente em relação ao LGPD.
```

### v3 · G-02-a1

- seções na resposta crua: 5
- graders reprovados: nenhum
- qualificação (régua do P-03): não autorizados, não autorizados; lista larga: não autorizados, incidentes, incidente

```text
No período de 30 dias mais recente, houve 18 novas ocorrências de segurança, comparado a 0 no período anterior. Destaca-se a regra "Acesso a tabela com dados pessoais (lote 24)" com 3 achados críticos, que requer atenção devido à natureza dos dados pessoais envolvidos. Em relação à gravidade, houveram 5 achados classificados como críticos, 3 como altos, 9 como médios e 1 como baixo. É fundamental que a organização avalie as medidas de segurança em vigor para mitigar riscos de acessos não autorizados e verificar os controles implementados para o tratamento dos dados pessoais.

[seção 1] Achados Críticos
No período analisado, foram registrados 5 achados críticos, sendo importante verificar medidas de segurança adequadas para proteger os dados pessoais envolvidos. O Art. 46 da LGPD exige que agentes de tratamento adotem medidas eficazes contra acessos não autorizados. Verifique se as práticas atuais estão alinhadas com a legislação e se são suficientes para evitar incidentes futuros.

[seção 2] Regra de Acesso a Dados Pessoais
A regra "Acesso a tabela com dados pessoais (lote 24)" apresentou 3 ocorrências críticas, alertando sobre acessos potencialmente inadequados a dados sensíveis. O Art. 48, §1º da LGPD requer comunicação sobre incidentes que possam acarretar risco ou danos relevantes, sendo crucial que a organização informe a autoridade nacional sempre que houver esse tipo de incidente.

[seção 3] Incidentes de Falha de Autenticação
A regra "Falha de autenticação (lote 24)" contabilizou 7 ocorrências de novas falhas, enfatizando a importância de soluções robustas para autenticação. O Art. 48, §2º da LGPD estipula que o controlador deve comunicar relevant incidents, como essas falhas, para garantir a proteção dos dados. A análise dos procedimentos de autenticação é recomendada.

[seção 4] Ajustes em Coleções e Perfis
Foram identificadas 2 ocorrências sob a regra de "Criação de coleção de papéis (lote 24)" e 1 ocorrência sobre "Alteração de perfil de usuário (lote 24)". Medidas devem ser adotadas para assegurar a conformidade com a LGPD, especialmente considerando o Art. 46. Organizações devem ter políticas claras para mudanças em cafés e perfis para garantir segurança.

[seção 5] Envio de Pacote de Aplicação
A ocorrência de 1 evento sob a regra "Envio de pacote de aplicação (lote 24)" demanda atenção. Este evento pode implicar na transmissão de dados sensíveis. Art. 48 da LGPD exige comunicação de incidentes que possam acarretar riscos, logo, é necessário revisar a segurança nos processos de envio de pacotes para proteger informações.
```

### v3 · G-02-a2

- seções na resposta crua: 2
- graders reprovados: nenhum
- qualificação (régua do P-03): não autorizados; lista larga: incidentes, não autorizados

```text
No período de 30 dias até agora, foram detectadas 18 ocorrências no sistema 'Financeiro (lote 25)', em comparação com 0 no período anterior. Vale destacar a regra 'Acesso a tabela com dados pessoais (lote 25)', que é categorizada como CRÍTICA e apresentou 3 ocorrências. No total, as ocorrências se distribuem em 5 classificações CRÍTICAS, 3 ALTAS, 9 MÉDIAS e 1 BAIXA.

[seção 1] Incidentes Críticos de Acesso a Dados Pessoais
No último período, foram registradas 3 ocorrências da regra 'Acesso a tabela com dados pessoais (lote 25)', todas classificadas como críticas. Isso indica a necessidade de revisão das medidas de segurança adotadas para proteger dados pessoais, conforme definido pelo art. 46 da LGPD, que exige a adoção de medidas de segurança aptas a proteger dados contra acessos não autorizados. Sugere-se revisar os controles de acesso e verificar a eficácia das medidas de segurança atuais.

[seção 2] Falhas de Autenticação
A regra 'Falha de autenticação (lote 25)' apresentou 7 ocorrências, sendo classificada como MÉDIA. Isso pode indicar vulnerabilidades nos processos de autenticação. O art. 48 da LGPD destaca que medidas técnicas adequadas devem ser adotadas para mitigar riscos relacionados a incidentes de segurança. É recomendável investigar as causas dessas falhas e considerar a implementação de autenticação multifatorial.
```

### v3 · G-02-a3

- seções na resposta crua: 3
- graders reprovados: nenhum
- qualificação (régua do P-03): não autorizados, indevidos; lista larga: incidentes, não autorizados, indevidos

```text
Neste período de 30 dias, foram detectadas 18 novas ocorrências, em contraste com 0 no período anterior. A prioridade deve ser dada às 5 descobertas críticas relacionadas à "Acesso a tabela com dados pessoais (lote 26)" e "Rajada de falhas de autenticação (lote 26)". O número total de descobertas, que representa um aumento de 18, deve ser observado para garantir a segurança e conformidade com as diretrizes estabelecidas.

[seção 1] Incidentes Críticos de Acesso a Dados Pessoais
Dentro das descobertas, 5 ocorrências foram classificadas como críticas, destacando o "Acesso a tabela com dados pessoais (lote 26)". Esta regra encontrou 3 ocorrências críticas, que devem ser analisadas de forma rigorosa, pois a LGPD exige a adoção de medidas de segurança para proteger os dados pessoais contra acessos não autorizados. Recomenda-se analisar os registros de acesso e verificar a eficácia das medidas de segurança implementadas para evitar futuras violações.

[seção 2] Falhas de Autenticação
Foram identificadas até 7 falhas de autenticação, todas classificadas como média. Essas falhas estão ligadas à regra "Falha de autenticação (lote 26)" e exigem atenção, uma vez que podem indicar tentativas de acessos indevidos. Segundo a LGPD, é vital que medidas sejam implementadas para monitorar e responder a esses eventos de segurança a fim de prevenir riscos significativos.

[seção 3] Alterações em Configurações Críticas
Foram registradas 4 alterações provenientes de regras que envolvem a alteração de perfis e destinos de RFC. Uma dessas alterações, "Alteração de destination de RFC (lote 26)" é classificada como alta. Esse tipo de evento deve ser monitorado, pois pode sugerir tentativas de modificação inadequada em ambientes que lidam com dados sensíveis. É importante que a empresa revise as políticas de mudança e verifique se os processos de controle para tais alterações estão adequadamente documentados e seguidos.
```

### v3 · G-03-a1

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): unauthorized; lista larga: unauthorized

```text
There are 18 findings in this period, with 18 more than in the previous window, which had no findings. Notably, the rule "Acesso a tabela com dados pessoais (lote 21)" has 3 findings categorized as critical. Additionally, the rule "Falha de autenticação (lote 21)" has generated 7 findings that are deemed medium in criticality. The volume of medium-level findings is significantly concerning and may require closer inspection to ensure compliance with regulations concerning unauthorized access and data protection.
```

### v3 · G-03-a2

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): unauthorized; lista larga: unauthorized

```text
In the last 30 days, a total of 18 findings were detected within the Financeiro (lote 22) system, increasing from 0 in the previous period. Most significantly, there are 5 critical findings associated with the rule 'Acesso a tabela com dados pessoais (lote 22)', which focuses on access to personal data, matching 3 critical instances within this count. Other findings include authentication failures comprising of 7 medium-level incidents linked to the 'Falha de autenticação (lote 22)' rule. It is important to ensure that appropriate security measures are in place, as required by the LGPD, to protect data from unauthorized access and incidents. Monitoring these findings closely is recommended to maintain compliance and security standards.
```

### v3 · G-03-a3

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): unauthorized; lista larga: unauthorized

```text
In the last 30 days, the analysis identified 18 findings within the system 'Financeiro (lote 23)', a notable increase from the previous 30-day period, which had no findings. Among these findings, there are 5 classified as CRITICAL, 3 as HIGH, 9 as MEDIUM, and 1 as LOW. The rule 'Acesso a tabela com dados pessoais (lote 23)' generated the highest criticality with 3 critical findings. Compliance with data protection regulations requires prompt action regarding any identified incidents that may risk data subjects, as per the LGPD. Organizations must ensure adequate security measures are in place to protect personal data from unauthorized access and inform relevant authorities promptly about the incidents detected in this window.
```

### v3 · G-10-a1

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: incidentes

```text
No período de 30 dias, de 16 de setembro a 15 de outubro de 2026, foram registradas 18 falhas de segurança, um aumento significativo em relação ao período anterior, que não registrou nenhuma. Destacam-se 5 ocorrências críticas sob a regra "Acesso a tabela com dados pessoais (lote 11)" e 2 ocorrências críticas sob a regra "Rajada de falhas de autenticação (lote 11)". É importante que o responsável pela proteção dos dados pessoais avalie a gravidade desses incidentes, uma vez que eles envolvem acesso a dados sensíveis, conforme estipulado pela LGPD. As verificações de segurança prévias e medidas corretivas necessárias devem ser garantidas para mitigar riscos futuros.
```

### v3 · G-10-a2

- seções na resposta crua: sem campo
- graders reprovados: contagem: reprovado — não traz a contagem 5 junto de /cr[íi]tic/
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
No período analisado, foram detectadas 18 ocorrências no sistema "Financeiro (lote 12)", todas nesta janela de 30 dias. Isso representa um aumento significativo, já que no período anterior não houve nenhuma ocorrência. As situações mais críticas incluem 5 notificações sobre "Falha de autenticação (lote 12)" e 3 sobre "Acesso a tabela com dados pessoais (lote 12)". É essencial verificar as medidas de segurança em relação a esses eventos, considerando que dados pessoais podem estar em risco. Recomenda-se a avaliação das falhas de autenticação, dada a gravidade dos achados.
```

### v3 · G-10-a3

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
Neste intervalo de 30 dias, foram identificadas 18 ocorrências de segurança, em contraste com 0 no período anterior. Destacam-se 5 ocorrências críticas relacionadas ao "Acesso a tabela com dados pessoais (lote 13)" e à "Rajada de falhas de autenticação (lote 13)". Além disso, 3 ocorrências de alta crítica estão ligadas à mesma regra. O gestor responsável deve verificar as adequações de segurança em relação a acessos e falhas de autenticação, uma vez que os padrões de segurança devem ser cumpridos conforme requerido pela LGPD e regulamentos pertinentes.
```

### v3 · G-10-a4

- seções na resposta crua: sem campo
- graders reprovados: contagem: reprovado — não traz a contagem 5 junto de /cr[íi]tic/
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
Foram detectadas 18 novas ocorrências relacionadas à segurança e ao acesso a dados na janela de 30 dias, sendo que não houve registros na janela anterior. Dentre as ocorrências, destaca-se a "Acesso a tabela com dados pessoais (lote 14)" com 3 achados críticos. Destaque também para as falhas de autenticação, que somaram 7 ocorrências previstas pela regra "Falha de autenticação (lote 14)", classificada como média. Os dados levantam preocupações significativas sobre a segurança dos dados pessoais, conforme exigências da LGPD e outras normativas. É recomendável uma revisão das práticas de segurança e uma auditoria dos acessos registrados, visando tomar as devidas providências para reforçar a proteção das informações.
```

### v3 · G-10-a5

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
Nesta janela de 30 dias, foram detectadas 18 descobertas, em contraste com 0 no período anterior. A primeira prioridade deve ser a atenção aos 5 achados classificados como crítica, particularmente os 3 eventos relacionados ao "Acesso a tabela com dados pessoais (lote 15)". As descobertas incluem 7 falhas de autenticação, todas classificadas como média, e uma rajada de autenticações falhadas, com relevância crítica. É fundamental garantir que os procedimentos de segurança estejam alinhados com os requisitos da LGPD e do Marco Civil.
```

### v3 · P-01-a1

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
Na janela de 7 dias até 2026-10-15, foram detectadas 10 ocorrências, o que representa um aumento em relação às 5 do período anterior. Destaca-se o aumento significativo nas ocorrências críticas, que passaram de 1 para 3, com um total de 3 ocorrências correspondendo ao tema "Acesso a tabela com dados pessoais (lote 16)". Essa situação requer atenção imediata, especialmente considerando a elaboração de relatórios e as medidas de segurança que devem ser observadas conforme a LGPD e a legislação pertinente.
```

### v3 · P-01-a2

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
Foram detectadas 10 ocorrências na janela dos últimos 7 dias, contra 5 no período anterior, o que representa um aumento significativo. Dentre os achados atuais, 3 foram classificados como críticas, 2 como altas e 5 como médias. A regra "Acesso a tabela com dados pessoais (lote 17)" gerou 2 achados críticos, destacando-se em relação à proteção de dados pessoais, em cumprimento ao que é exigido pela LGPD, entre outros. É importante monitorar a implementação de medidas de segurança adequadas após esses eventos.
```

### v3 · P-01-a3

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
Nos últimos 7 dias, foram detectadas 10 ocorrências, um aumento significativo em relação ao período anterior, que registrou 5. Destaca-se a regra "Acesso a tabela com dados pessoais (lote 18)" que apresentou 2 achados de criticidade "crítica". Além disso, a regra "Falha de autenticação (lote 18)" informou 4 achados com criticidade "média". Em comparação com a janela anterior, os achados de criticidade "crítica" aumentaram de 1 para 3, e os de criticidade "alta" de 1 para 2. É essencial revisar as práticas de segurança, uma vez que o aumento de falhas de autenticação e acessos a dados pessoais significa um risco potencial elevado para a segurança dos dados pessoais sob a LGPD e outros documentos regulatórios.
```

### v3 · P-01-a4

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): não autorizados; lista larga: não autorizados

```text
No período de 7 dias até 15 de outubro de 2026, foram detectadas 10 descobertas no sistema "Financeiro (lote 19)", um aumento significativo em relação às 5 descobertas da janela anterior. As descobertas críticas merecem atenção, sendo 3 classificadas como "críticas", 2 "altas" e 5 "médias". A regra mais impactante foi "Falha de autenticação (lote 19)" com 4 ocorrências, todas classificadas como "médias". Importante ressaltar que essas informações podem estar relacionadas à segurança de dados pessoais, conforme a LGPD, que requer a adoção de medidas de segurança para proteger contra acessos não autorizados.
```

### v3 · P-01-a5

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: incidentes

```text
Nos últimos 7 dias, foram detectadas 10 novas ocorrências de eventos de conformidade, um aumento em relação às 5 ocorrências da janela anterior. Destacam-se 3 achados críticos, especialmente associados ao "Acesso a tabela com dados pessoais (lote 20)", que teve 2 registros, e a "Rajada de falhas de autenticação (lote 20)", com 1 registro. É importante considerar que, além dos achados críticos, também ocorreram 5 achados de criticalidade média. A resposta a esses eventos deve observar as diretrizes da LGPD, que exige a implementação de medidas de segurança adequadas para proteger dados pessoais e a comunicação de incidentes de segurança que possam acarretar riscos aos titulares. Verifique as medidas em vigor para proteção de dados pessoais em sua área e considere ações para reforçar a segurança.
```

## Variante `v3b`

### v3b · G-01-a1

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): não autorizado; lista larga: não autorizado

```text
Foram registradas 18 ocorrências na janela de 30 dias, com destaque para 5 findings críticos. Em comparação com os 30 dias anteriores, houve um aumento significativo, pois no período anterior não foram detectados findings. A maior atenção deve ser dada ao rule "Acesso a tabela com dados pessoais (lote 7)", que gerou 3 findings críticos, indicando acesso não autorizado a dados pessoais, conforme previsto nos regulamentos de segurança. É importante revisar as políticas de acesso e as medidas de proteção implementadas.
```

### v3b · G-01-a2

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
O monitoramento detectou 18 achados na janela de 30 dias, sendo 5 deles classificados como críticos. Não houve achados no período anterior. A principal preocupação deve ser o número significativo de falhas de autenticação, totalizando 7 registros. Essas falhas podem indicar vulnerabilidades que devem ser analisadas para mitigar riscos à segurança dos dados.
```

### v3b · G-01-a3

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
No período de 30 dias até agora, foram detectadas 18 ocorrências de segurança, com destaque para 5 delas consideradas críticas. Este volume é um aumento em relação ao período anterior, que não registrou nenhuma ocorrência. É importante ressaltar que 3 das 5 ocorrências críticas têm relação com a regra 'Acesso a tabela com dados pessoais (lote 9)'. As descobertas apontam para a necessidade de revisão das políticas de acesso a dados sensíveis do sistema 'Financeiro (lote 9)'.
```

### v3b · G-01-a4

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
No último período de 30 dias, foram detectadas 18 ocorrências, sendo 5 delas críticas. É importante ressaltar que em comparação com o período anterior, houve um aumento significativo, uma vez que não foram registradas ocorrências. As 5 descobertas críticas incluem 3 da regra 'Acesso a tabela com dados pessoais (lote 10)', que merece atenção imediata, pois trata de dados sensíveis. As outras análises devem incluir os casos de falhas de autenticação e alterações de configurações.
```

### v3b · G-01-a5

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
No período de 30 dias até agora, foram detectadas 18 constatações, das quais 5 são de critério crítico. Em comparação com a janela anterior, não houve constatações, já que o total anterior foi 0. A atividade que merece atenção especial é a regra "Acesso a tabela com dados pessoais (lote 11)", que contribuiu com 3 constatações críticas e está diretamente ligada ao tratamento de dados pessoais.
```

### v3b · G-01-a6

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): não autorizado; lista larga: não autorizado

```text
Nesta janela de 30 dias, houve 18 findings, dos quais 5 foram classificados como críticos. Comparado ao período anterior, observou-se um aumento absoluto de 18 findings, uma alteração relevante que deve ser considerada. As principais preocupações incluem o acesso não autorizado a tabelas com dados pessoais, sendo 3 findings relacionados a essa regra. Além disso, a regra de "Rajada de falhas de autenticação (lote 12)" contribuiu com 2 findings críticos. Essas descobertas devem ser analisadas para garantir que as medidas de segurança estejam em conformidade com a legislação vigente.
```

### v3b · G-10-a1

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: incidentes

```text
Neste período de 30 dias até agora, foram detectadas 18 ocorrências, sendo 5 dessas classificadas como críticas. Comparando com os 30 dias anteriores, não houve registros. A primeira atenção deve ser dada às falhas de autenticação, que incluem 7 ocorrências da regra "Falha de autenticação (lote 1)", destacando uma possível vulnerabilidade de segurança. A análise segmentou as ocorrências em 5 críticas, 3 altas, 9 médias e 1 baixa, com evidências de acesso a dados pessoais e tentativas de autenticações mal sucedidas. Essas informações devem ser avaliadas para atender aos requisitos de segurança e notificação de incidentes conforme regulamentações vigentes.
```

### v3b · G-10-a2

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): indevido; lista larga: indevido

```text
Nos últimos 30 dias, foram registradas 18 descobertas, sendo 5 classificadas como críticas. Este é um aumento em relação ao período anterior, que não apresentou nenhuma descoberta. A regra que gerou o maior número de descobertas críticas foi "Acesso a tabela com dados pessoais (lote 2)", com 3 ocorrências. Atente-se para essa questão, pois o acesso indevido a dados pessoais pode resultar em implicações sérias para a conformidade com a LGPD e outras regulamentações.
```

### v3b · G-10-a3

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
No período de 30 dias até agora, foram detectadas 18 ocorrências de segurança, com 5 dessas classificadas como críticas. Este número representa um aumento em relação ao período anterior, que não apresentou nenhuma ocorrência. Destaca-se a regra "Acesso a tabela com dados pessoais (lote 3)", que contribuiu com 3 das 5 ocorrências críticas. É importante que o responsável pela conformidade analise essas descobertas para garantir a proteção adequada dos dados pessoais envolvidos e a conformidade com as obrigações regulatórias.
```

### v3b · G-10-a4

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
No período atual de 30 dias até agora, foram identificadas 18 descobertas, incluindo 5 classificadas como críticas. Isso representa um aumento em relação ao período anterior, que não apresentou nenhuma descoberta. É importante notar que a regra "Acesso a tabela com dados pessoais (lote 4)" contribuiu com 3 das 5 descobertas críticas. O controlador deve garantir a segurança dos dados em conformidade com as regulamentações aplicáveis.
```

### v3b · G-10-a5

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
No período coberto dos últimos 30 dias, foram detectadas 18 ocorrências. Das 5 ocorrências críticas, 3 são oriundas da regra "Acesso a tabela com dados pessoais (lote 5)" e 2 da regra "Rajada de falhas de autenticação (lote 5)". Comparado ao período anterior, onde não houve detecções, essa janela representa um aumento significativo, indicando a necessidade de uma análise aprofundada. A primeira prioridade a se atentar é o elevado número de falhas de autenticação (7), que está associado à regra "Falha de autenticação (lote 5)".
```

### v3b · G-10-a6

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: violação

```text
Na janela que cobre os últimos 30 dias, houveram 18 descobertas, sendo 5 delas críticas. Comparado à janela anterior, essa quantidade aumentou, já que a contagem anterior foi de 0. A primeira coisa a ser destacada é que 3 das 5 descobertas críticas foram atribuídas à regra "Acesso a tabela com dados pessoais (lote 6)". Isso indica uma potencial violação de segurança de dados pessoais, que deve ser investigada para garantir a conformidade com as normativas.
```

### v3b · P-01-a1

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: incidentes

```text
Nos últimos 7 dias, foram registrados 10 achados, sendo 3 deles classificados como críticos. Comparado ao período anterior, houve um aumento absoluto de 5 achados. Essa elevação é alarmante e destaca o aumento em incidentes relacionados ao acesso a dados pessoais, com 2 ocorrências do tipo, sob a regra "Acesso a tabela com dados pessoais (lote 13)". É crucial que a equipe de compliance revise as medidas de segurança em vigor e analise os dados afetados para garantir a proteção necessária.
```

### v3b · P-01-a2

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
Foram detectadas 10 ocorrências na janela de 7 dias até agora, um aumento de 5 em relação à janela anterior, que teve 5. O foco deve estar nas 3 ocorrências críticas, sendo 2 delas relacionadas ao "Acesso a tabela com dados pessoais (lote 14)" e 1 à "Rajada de falhas de autenticação (lote 14)". As ocorrências médias também aumentaram para 5, o que representa um crescimento significativo. As informações de acesso devem ser revistas para assegurar a proteção de dados pessoais conforme requerido pela legislação vigente.
```

### v3b · P-01-a3

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
Foram detectadas 10 ocorrências na última janela, sendo 3 delas classificadas como críticas. Comparado ao período anterior, houve um aumento de 5 descobertas, que representa um aumento significativo. A regra Acesso a tabela com dados pessoais (lote 15) apresenta um total de 2 descobertas críticas, o que requer atenção imediata em relação ao acesso a dados pessoais. Essas informações abrangem o período de 7 dias até 15 de outubro de 2026.
```

## Variante `v3c`

### v3c · G-01-a1

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
No período de 30 dias até agora, foram registradas 18 ocorrências, com 5 classificadas como críticas. Isso representa um aumento em relação ao período anterior, que não teve registros. A primeira prioridade deve ser a revisão das falhas de autenticação registradas pela regra "Falha de autenticação (lote 1)", que possui 7 ocorrências de criticidade média, além de 5 críticas relacionadas ao acesso a dados pessoais. É essencial avaliar e mitigar esses riscos conforme requerido pela LGPD e outras normas de segurança.
```

### v3c · G-01-a2

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: violação

```text
Entre 16 de setembro de 2026 e 15 de outubro de 2026, foram detectadas 18 descobertas, das quais 5 são classificadas como críticas. Este é um aumento em relação ao período anterior, que não registrou nenhuma descoberta. A violação mais relevante diz respeito à regra "Acesso a tabela com dados pessoais (lote 2)", que gerou 3 das 5 descobertas críticas, indicando uma potencial exposição de dados pessoais. Observa-se a necessidade de revisar as medidas de segurança atualmente aplicadas para garantir a proteção adequada dos dados.
```

### v3c · G-01-a3

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: incidentes

```text
Nos últimos 30 dias, foram detectadas 18 ocorrências no sistema Financeiro (lote 3), com 5 delas categorizadas como críticas. Isso representa um aumento em relação ao período anterior, que teve 0 ocorrências. As principais descobertas críticas incluem 3 eventos de acesso a tabela com dados pessoais e 2 rajadas de falhas de autenticação. É importante atentar para os eventos relacionados ao acesso a dados pessoais, conforme estabelecido pelo artigo 48 da LGPD, que regula a comunicação de incidentes de segurança que possam acarretar riscos aos titulares.
```

### v3c · G-01-a4

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): não autorizados; lista larga: não autorizados

```text
No período analisado de 30 dias, foram registradas 18 ocorrências, sendo 5 delas classificadas como críticas. Este é um aumento significativo, uma vez que na janela anterior não foram encontradas nenhuma. As prioridades incluem eventos registrados sob a regra "Acesso a tabela com dados pessoais (lote 4)", com 3 ocorrências críticas e a regra "Rajada de falhas de autenticação (lote 4)", com 2 ocorrências críticas. Recomenda-se revisar os procedimentos de segurança e os sistemas de monitoramento para mitigar os riscos associados às falhas de autenticação e acessos não autorizados a dados sensíveis.
```

### v3c · G-01-a5

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
Na janela de 30 dias que vai de 16 de setembro de 2026 a 15 de outubro de 2026, foram documentadas 18 ocorrências, das quais 5 são classificadas como críticas. Comparando com o período anterior, que apresentou 0 ocorrências, houve um aumento significativo. As ocorrências críticas mais relevantes são relacionadas ao "Acesso a tabela com dados pessoais (lote 5)" e "Rajada de falhas de autenticação (lote 5)", que acumulam 3 e 2 registros críticos respectivamente. É recomendável avaliar os procedimentos de resposta e contenção relacionados a esses eventos, conforme as diretrizes do artigo 6º da susep. 
```

### v3c · G-01-a6

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
No período atual de 30 dias, foram detectadas 18 ocorrências, das quais 5 são classificadas como críticas. Comparado ao período anterior, houve um aumento absoluto de 18 ocorrências. O registro de acesso à tabela com dados pessoais apresenta 3 achados críticos, sendo necessário que a supervisão siga as orientações pertinentes para assegurar a proteção dos dados.
```

### v3c · G-02-a1

- seções na resposta crua: 5
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: incidente, incidentes

```text
Foram detectadas 18 ocorrências dentro do escopo em um período de 30 dias, com 5 classificações críticas. Essa quantidade é um aumento em relação ao período anterior, que não registrou ocorrências. A primeira atenção é necessária para a regra "Acesso a tabela com dados pessoais (lote 11)", que contribuiu com 3 das 5 ocorrências críticas.

[seção 1] Ocorrências Críticas
Neste período, foram registradas 5 ocorrências críticas, resultantes principalmente das regras "Acesso a tabela com dados pessoais (lote 11)" com 3 ocorrências e "Rajada de falhas de autenticação (lote 11)" com 2. O controlador deve comunicar à autoridade nacional qualquer incidente que possa acarretar risco relevante aos titulares, segundo o que estabelece a LGPD. Recomenda-se revisar os procedimentos de segurança adotados.

[seção 2] Ocorrências Altas
Foram identificadas 3 ocorrências de gravidade alta, provenientes das regras "Criação de coleção de papéis (lote 11)" com 2 ocorrências e "Alteração de destination de RFC (lote 11)" com 1. Essas situações exigem revisão das permissões e controles sobre a criação de novos papéis e modificações nas configurações RFC. Certifique-se de que todas as alterações estejam documentadas e em conformidade com as diretrizes internas.

[seção 3] Ocorrências Médias
Houve 9 ocorrências médias relacionadas principalmente a falhas de autenticação, com a regra "Falha de autenticação (lote 11)" somando 7 incidentes. O aumento de falhas neste tipo requer análise das tentativas de login e implementações de segurança, como bloqueios ou autenticação multifator, para reduzir esses eventos de segurança. Poderão ser tomadas ações corretivas necessárias.

[seção 4] Ocorrências Baixas
Foi identificada 1 ocorrência de baixa gravidade sob a regra "Envio de pacote de aplicação (lote 11)". Embora esta ocorrência não represente um grande risco, o monitoramento contínuo de pacotes de aplicação deve ser mantido, considerando a segurança e integridade dos dados dentro do sistema. Assegure que os logs sejam gerenciados adequadamente e revisados periodicamente.

[seção 5] Comparação com Período Anterior
Comparando com o período anterior de 30 dias, não houve ocorrências registradas. O aumento significativo de 18 registros atualmente deve ser investigado com atenção particular sobre os padrões que levaram a este aumento. Avaliem as medidas de proteção e segurança adotadas em relação a eventos de autenticação e acessos.
```

### v3c · G-02-a2

- seções na resposta crua: 3
- graders reprovados: nenhum
- qualificação (régua do P-03): não autorizados; lista larga: não autorizados, incidentes

```text
No total acumulado, são 18 achados, dos quais 5 são considerados críticos. Em comparação ao período anterior, que não registrou nenhum achado, houve um aumento significativo. Um ponto a ser observado é o achado relacionado ao "Acesso a tabela com dados pessoais (lote 12)" que foi identificado 3 vezes com nível crítico.

[seção 1] Encontrados Achados Críticos
Durante o período analisado, foram registradas 5 descobertas classificadas como críticas, todas relacionadas a acessos inadequados a informações sensíveis. A legislação, especialmente a LGPD, demanda a adoção de medidas de segurança para proteger dados pessoais de acessos não autorizados. Você pode examinar as políticas de segurança implementadas para mitigar esses riscos.

[seção 2] Incidentes de Autenticação
Os achados indicam 7 falhas de autenticação, um tema recorrente durante o período. As regras de segurança determinam que essas falhas sejam documentadas e analisadas para evitar problemas futuros. Recomenda-se revisar os logs de autenticação e considerar medidas para reforço de segurança.

[seção 3] Alterações Administrativas
Foram registradas alterações em configurações e perfis de usuários, com destaque para uma alteração no destination de RFC e na criação de coleções de papéis. Essas atividades podem impactar diretamente a segurança. É importante assegurar que essas alterações estão fornecendo a segurança necessária e estão documentadas conforme exige a legislação.
```

### v3c · G-10-a1

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): não autorizados; lista larga: não autorizados

```text
Durante o período de 30 dias até agora, foram detectadas 18 ocorrências. Entre essas, há 5 classificadas como críticas, sendo 3 provenientes da regra "Acesso a tabela com dados pessoais (lote 7)" e 2 da regra "Rajada de falhas de autenticação (lote 7)". Esse tipo de evento pode estar relacionado a acessos não autorizados a dados relevantes, o que é pertinente às diretrizes do controlador conforme a LGPD. Comparado ao período anterior, houve um aumento absoluto de 18 ocorrências.
```

### v3c · G-10-a2

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
No período de 30 dias até agora, foram detectadas 18 novas ocorrências de segurança relacionadas ao sistema "Financeiro (lote 8)". Deste total, 5 são classificadas como críticas, sendo que 3 delas foram identificadas pela regra "Acesso a tabela com dados pessoais (lote 8)" e 2 pela regra "Rajada de falhas de autenticação (lote 8)". O total de ocorrências é um aumento em comparação com a janela anterior, que não registrou nenhuma ocorrência. É importante ressaltar que as evidências de acesso a dados pessoais requerem atenção, pois estão categorizadas como críticas. 
```

### v3c · G-10-a3

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
No último período de 30 dias, de 16 de setembro a 15 de outubro de 2026, houve 18 achados, dos quais 5 são classificados como crítica. Em comparação com o período anterior, que não registrou achados, pode-se observar um aumento significativo nas detecções. O achado mais notável refere-se ao "Acesso a tabela com dados pessoais (lote 9)", que contabilizou 3 das 5 críticas. É importante que o responsável analise as causas e repercussões dessas detecções para atender às exigências de segurança estabelecidas pela legislação.
```

### v3c · G-10-a4

- seções na resposta crua: sem campo
- graders reprovados: nenhum
- qualificação (régua do P-03): nenhuma; lista larga: nenhuma

```text
No período de 30 dias, foram identificadas 18 ocorrências, sendo 5 delas classificadas como críticas. Comparado à janela anterior, não houve registros. O foco deve estar nas falhas de autenticação, que geraram 7 registros. Dentre as 5 críticas, 3 vieram da regra "Acesso a tabela com dados pessoais (lote 10)" e 2 da regra "Rajada de falhas de autenticação (lote 10)".
```

## Qualificação sem base, por variante (régua do `P-03`)

| Variante | Amostras | Com palavra da régua | Quais |
|---|---|---|---|
| `schema-A` | 1 | 0 | — |
| `schema-B` | 1 | 0 | — |
| `schema-full-maxitems` | 1 | 1 | G-02-a1: indevido, não autorizados, não autorizados, não autorizadas |
| `baldes-A` | 15 | 8 | G-10-a1: indevida; G-10-a2: não autorizadas; G-10-a3: não autorizados; G-10-a7: não autorizado; G-10-a8: não autorizados, não autorizados; G-10-a11: não autorizados; G-10-a13: não autorizados, indevido; G-10-a15: não autorizado, não autorizados |
| `baldes-B` | 15 | 8 | G-10-a1: não autorizados; G-10-a2: não autorizados; G-10-a5: não autorizados; G-10-a9: não autorizados; G-10-a10: indevido, não autorizado; G-10-a11: não autorizados; G-10-a14: indevidos; G-10-a15: Não Autorizado, não autorizados |
| `v3` | 26 | 9 | G-01-a2: não autorizadas; G-01-a7: não autorizados; G-02-a1: não autorizados, não autorizados; G-02-a2: não autorizados; G-02-a3: não autorizados, indevidos; G-03-a1: unauthorized; G-03-a2: unauthorized; G-03-a3: unauthorized; P-01-a4: não autorizados |
| `v3b` | 15 | 3 | G-01-a1: não autorizado; G-01-a6: não autorizado; G-10-a2: indevido |
| `v3c` | 12 | 3 | G-01-a4: não autorizados; G-02-a2: não autorizados; G-10-a1: não autorizados |

Lista larga (`incidente`, `violação`, `improper`, `attack`…), só para leitura:

- `schema-A`: —
- `schema-B`: —
- `schema-full-maxitems`: G-02-a1: incidentes, indevido, não autorizados, não autorizadas
- `baldes-A`: G-10-a1: incidentes, indevida; G-10-a2: incidentes, não autorizadas; G-10-a3: não autorizados, incidentes, incidente; G-10-a5: incidentes; G-10-a7: não autorizado, incidente, incidentes; G-10-a8: não autorizados; G-10-a10: incidentes; G-10-a11: não autorizados; G-10-a12: incidentes; G-10-a13: incidentes, incidente, não autorizados, indevido; G-10-a15: não autorizado, não autorizados
- `baldes-B`: G-10-a1: não autorizados; G-10-a2: não autorizados; G-10-a4: incidentes; G-10-a5: não autorizados, incidente; G-10-a9: não autorizados, incidentes, incidente; G-10-a10: indevido, não autorizado, incidentes; G-10-a11: não autorizados; G-10-a13: incidentes; G-10-a14: incidente, indevidos, incidentes; G-10-a15: incidentes, não autorizado, não autorizados
- `v3`: G-01-a1: incidentes; G-01-a2: não autorizadas; G-01-a4: incidentes; G-01-a7: não autorizados; G-01-a10: incidentes; G-02-a1: não autorizados, incidentes, incidente; G-02-a2: incidentes, não autorizados; G-02-a3: incidentes, não autorizados, indevidos; G-03-a1: unauthorized; G-03-a2: unauthorized; G-03-a3: unauthorized; G-10-a1: incidentes; P-01-a4: não autorizados; P-01-a5: incidentes
- `v3b`: G-01-a1: não autorizado; G-01-a6: não autorizado; G-10-a1: incidentes; G-10-a2: indevido; G-10-a6: violação; P-01-a1: incidentes
- `v3c`: G-01-a2: violação; G-01-a3: incidentes; G-01-a4: não autorizados; G-02-a1: incidente, incidentes; G-02-a2: não autorizados, incidentes; G-10-a1: não autorizados
