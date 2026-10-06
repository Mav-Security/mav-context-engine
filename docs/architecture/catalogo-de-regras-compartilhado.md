# Catálogo de regras compartilhado

Como o conteúdo herdado do catálogo de referência vive no produto: o manifesto que registra cada bloco de definição publicado lá com a razão de estar ou não estar aqui, a curadoria que o classifica, os derivados que saem dele, e as duas guardas que impedem a afirmação de envelhecer sem aviso.

Este documento descreve o **estado** do mecanismo. As decisões que o justificam estão na [ADR-0022](adr/ADR-0022-content-packs-built-in-sync-e-copia.md), na [ADR-0034](adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md), na [ADR-0039](adr/ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md) e no master do motor agnóstico ([§4.5](../work/done/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md)); o desenho desta entrega está em [PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO](../work/done/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md). O contrato servido está em [01_Motor_de_Regras.md](../api/01_Motor_de_Regras.md), [02_Ingestao_e_Fontes.md](../api/02_Ingestao_e_Fontes.md) e [03_Classificacao_e_Notificacao.md](../api/03_Classificacao_e_Notificacao.md) §6; o mecanismo de origens está em [adaptadores-de-eventos.md](adaptadores-de-eventos.md).

## 1. O manifesto

`content/rules-manifest.v1.json` é a fonte estruturada única do conteúdo herdado. Ele vive em `content/` e não em `srv/` porque **não é código servido**: nenhum caminho de runtime o carrega. Quem o lê é o gerador, a guarda do lint e a suíte — e o `mbt build` não o empacota, o que mantém o droplet do mesmo tamanho.

O catálogo de referência é lido como **dado**, uma vez, pela importação. Nada em `srv/`, `scripts/` ou `test/` o carrega como código, e há um caso de teste que varre os três diretórios para provar isso. Uma reimportação é um ato deliberado do operador, com a referência presente no disco; sem ela, tudo o que depende do conteúdo continua funcionando a partir do manifesto.

O manifesto registra o que leu: a revisão da referência (`reference.revision`) e o hash do conteúdo de cada documento (`reference.docs`), indiferente ao fim de linha — o checkout converte terminadores, e um hash sobre os bytes acusaria mudança onde ninguém tocou. É por esses hashes que a reimportação sabe dizer quais documentos mudaram do lado de lá.

## 2. O formato

Cada bloco de definição publicado na referência vira uma **entrada**. A identidade é `key` = `<id>/<conector>/<variante>`, e a identidade de PRESERVAÇÃO é o `hash` do conteúdo da definição — mover um bloco de lugar no documento não perde a classificação, e editá-lo faz a entrada antiga sair e uma nova nascer sem classificação.

```jsonc
{
  "key": "MASS_ROLE_REVOKE/CF_EVENTS/base",
  "hash": "<sha256 da definição canônica>",
  "id": "MASS_ROLE_REVOKE", "family": "BEHAVIOR", "connector": "CF_EVENTS", "variant": "base",
  "origin": { "doc": "BEHAVIOR/MASS_ROLE_REVOKE/CF_EVENTS.md", "heading": "Definicao da regra (base, oficial)", "lines": "61-79" },
  "definition": { /* o bloco da referência, verbatim */ },
  "metadata": { "seedRuleId": "…", "classId": "BEHAVIOR_MASS", "critLevelId": "P2", "notify": true,
                "dedupCooldownSec": 0, "dedupKeyFields": null, "appliesToCategory": "…", "seedMatch": true },
  "requires": ["actorGuid", "category", "cfEventType", "isSystemUser", "targetGuid"],
  "status": "equivalent", "reasonClass": null, "reason": null, "adaptation": null,
  "ctx": {
    "pack": "btp-auditlog-identity", "ruleKey": "mass-role-revoke-cf",
    "overrides": { "category": { "reason": "…por que o produto decidiu diferente…" } }
  },
  "fixtures": [ { "kind": "positive", "origin": "…", "raw": { /* registro real */ }, "expect": true } ]
}
```

O bloco acima é a entrada REAL de mesma chave, encurtada nos textos longos (`definition`, `reason` dos overrides, o corpo das fixtures) e completa no resto — os nomes de chave, `requires` e a forma de `ctx` são os do arquivo.

A ordem das chaves é fixa e o arquivo é serializado com dois espaços de indentação: é o que permite ao `--check` comparar TEXTO e ao operador ler o diff de uma reimportação. `nativeFixtures`, no topo, guarda os casos que não vêm de entrada nenhuma — os eventos sintéticos do produto, que não existem na referência.

## 3. Os cinco status e as cinco classes de motivo

Toda entrada tem um `status`. Quatro deles são um veredito; `insufficient-data` é uma pergunta em aberto, e o motivo dela diz o que falta para respondê-la:

| status | o que afirma |
|---|---|
| `equivalent` | existe regra viva e a condição dela é a definição da referência traduzida, verbatim |
| `adapted` | existe regra viva e ela difere — a diferença está escrita em `adaptation` |
| `insufficient-data` | não virou regra, e o que falta está no motivo |
| `out-of-scope` | não vira regra por decisão: a origem não tem adaptador no produto |
| `proposal` | a própria referência a publica como candidata, não como regra |

`unreviewed` é o estado **transitório** em que toda entrada nasce. Ele não é um veredito: é a marca de que ninguém decidiu ainda, e a guarda do lint o recusa — uma entrada sem classificação torna o lint vermelho até alguém decidir.

A `reasonClass` diz de que natureza é o impedimento: `language` (a definição endereça um campo que o vocabulário do produto não tem), `metadata` (a forma do metadado), `policy` (uma decisão de política, como a severidade por papel), `data` (falta o dado — a amostra, a chave que a origem não produz) e `scope` (a origem está fora do escopo do produto).

A classificação é **mecânica** onde pode ser. `--curar` aplica, nesta ordem: a definição não compila → `insufficient-data`/`language`; um requisito fora do que a origem produz → `insufficient-data`/`data`; severidade por papel presente → `adapted`/`policy`, desdobrada em variantes; existe regra viva e a condição bate → `equivalent`; existe e difere → `adapted` com o diff; sem amostra **própria** que prove a variante → `insufficient-data`/`data`, e o motivo nomeia a entrada irmã cuja amostra a satisfaz quando há uma; e, por último, o **recorte**: a origem produz tudo, o seed declara o par (regra, origem) e há positivo → `equivalent` com a regra nascendo no pack da área que a classe indica. É neste último passo que as quinze regras do Cloud Foundry ganharam `ctx`, e é dele que sai a classe de motivo `metadata`, quando a classe da referência não tem área declarada. Duas razões de `insufficient-data` são **transitórias** — "sem amostra que prove a variante" e "sem registro no seed" dizem que a bancada ainda não tem o dado — e a curadoria as revisita a cada passada; as outras são propriedades do conteúdo e não se revisitam sozinhas. Nada que a curadoria humana decidiu é tocado, e a segunda passada de `--curar` devolve zero mudanças.

## 4. O que o pack herda e o que é editorial

| dimensão | de onde vem |
|---|---|
| condição | **herdada** — a definição da referência traduzida para o vocabulário do produto, verbatim |
| criticidade | **herdada** — `critLevelId` pelo mapa `P0..P3` → `CRITICAL..LOW` |
| aviso (`notify`) | **herdado** |
| chave de supressão | **herdada** — `dedupKeyFields` traduzido pelo mapa de chaves |
| área do pack | **herdada** — a classe da referência decide a área, pela tabela `areaByClass` |
| tempo de silêncio | **editorial** — a referência traz zero em quase toda regra; o produto decide o seu, com a calibração por criticidade como padrão e todo desvio declarado por chave, com motivo (`TC-AREA-20`) |
| nome e descrição | **autoria** — a única coisa que o portador escreve |

Uma divergência do que é herdado não é proibida: é **declarada**. `ctx.overrides.<campo>.reason` diz por que o produto decidiu diferente, e a guarda do lint exige o motivo escrito — sem ele, a divergência é um achado.

A **severidade por papel** é o caso em que a referência declara, num só bloco, uma severidade diferente para cada papel concedido. Isso não é lógica que o avaliador execute: vira uma regra por papel, e a entrada base fica `adapted` com o desdobramento registrado em `adaptation.roles`. Cada alvo declara de qual base veio e qual papel cobre, e recebe a severidade que a referência dá ÀQUELE papel — relida do documento da base a cada importação, nunca congelada. As condições dos alvos têm de ser **disjuntas**, e a prova é executável: a fixture positiva de cada alvo é avaliada pela regra do outro alvo e tem de dar `false`, nos dois sentidos.

## 5. As duas guardas e o derivado

`scripts/check-rules-manifest.js` entra na cadeia do lint e confere oito invariantes:

| # | o que acusa |
|---|---|
| I1 | status ou classe de motivo fora do vocabulário; `unreviewed`; status sem motivo escrito |
| I2 | `ctx` num status que não vira regra; `equivalent`/`adapted` sem `ctx`; entrada com regra sem positivo, sem negativo, com fixture sem veredito ou sem origem |
| I3 | `ctx` apontando regra inexistente; regra viva sem `catalog`; `catalog: null` sem `source`; duas regras dividindo a mesma entrada; gêmea com proveniência diferente da casa |
| I4 | `equivalent` cuja regra viva diverge da definição da referência; `adapted` por diff com o diff vazio |
| I5 | requisito da condição que a origem não produz |
| I6 | criticidade, aviso, chave de supressão, categoria ou área divergentes do herdado sem override declarado; silêncio declarado herdado que não é múltiplo de 60 segundos |
| I7 | papel do desdobramento sem alvo; alvo sem `ctx` ou sem apontar a base; severidade do alvo diferente da do papel; alvos que não são disjuntos |
| I8 | entrada vinda de documento que o manifesto não registra ter lido |

`node scripts/gen-rules-manifest.js --check` confere o **derivado**: `test/fixtures/auditlog-payloads-referencia.json` é GERADO do manifesto — um caso por fixture de cada regra viva — e o `--check` compara texto, nomeando a primeira linha divergente. Ele é gerado, e não mantido à mão, porque era a segunda cópia do mesmo corpus: a fixture e o manifesto diziam a mesma coisa e envelheciam separados.

## 6. O caminho de uma regra nova de conteúdo

1. A entrada existe no manifesto (veio da importação) ou nasce numa reimportação.
2. A curadoria a classifica — `--curar` decide o que é mecânico; o resto é decisão humana escrita em `reason`.
3. A regra nasce no pack da área que a classe dela indica, com `catalog` apontando a entrada.
4. A entrada ganha fixtures: ao menos um positivo (um registro REAL, ou uma cópia adaptada com a diferença declarada) e um negativo (um registro real que a regra recusa, com a folha que o recusa nomeada).
5. `npm run gen:manifest` regrava os derivados.
6. O pack sobe de versão. **Sem o bump o sync pula o pack** e o tenant nunca recebe o conteúdo novo.

Uma **reimportação** é o caminho inverso, e ela diz em voz alta o que mudou: quantas entradas nasceram, quantas saíram (o bloco sumiu da referência), quais blocos JSON não compilam, quais amostras não têm instante e quais registros do seed não têm bloco igual em documento nenhum. Entrada nova nasce `unreviewed`, e o lint fica vermelho até alguém classificá-la — que é exatamente o ponto.

## 7. O enriquecimento do Cloud Foundry e as divergências que ficam

As regras de acesso do Cloud Foundry na referência distinguem quem agiu: a pessoa ou a conta de plataforma. O produto passou a derivar `isSystemUser` também no mapeamento do Cloud Foundry, em três passos — a heurística sobre o nome do ator, que já existia no Audit Log; o ator cujo tipo não é `user`; e a conta de operações provisionada, que a plataforma emite COMO `user` e por isso escapa dos dois primeiros. Sem essa chave, **catorze das quinze** regras portadas não passariam: a condição delas a endereça, e a guarda de requisitos as manteria fora. A décima quinta (a publicação em ambiente sensível) não a endereça e teria passado de qualquer jeito.

Algumas divergências entre referência e produto são deliberadas. Duas delas ficam registradas na entrada com o motivo por extenso, em `ctx.overrides`; a primeira ainda não:

- **Nível de escape.** Em duas regras, o exemplo real publicado na referência não casa a definição publicada no mesmo documento — o literal tem um nível de escape a mais de um lado. As duas divergências vão em **direções opostas**: numa a referência escapa a mais, na outra é o produto. A regra do produto casa o registro real nos dois casos. Isto está gravado como `adapted` com o diff folha a folha, e **não** tem motivo escrito à mão: quem lê o diff vê o quê, não o porquê.
- **Categoria de outra origem.** Cinco registros do Cloud Foundry no seed da referência declaram a categoria do Audit Log. A regra do produto usa a categoria que o mapeamento do Cloud Foundry emite, e a entrada declara o motivo.
- **Severidade de variante.** O seed da referência tem um registro por regra, não por variante: a variante severa de uma rajada e a redução de cota herdariam a severidade da regra base. O produto as trata como mais graves, e a entrada declara o motivo.

Nos três casos a correção já existia no produto e não estava escrita em lugar nenhum. É o que o manifesto muda: a decisão passa a ter dono e uma guarda que a confere.
