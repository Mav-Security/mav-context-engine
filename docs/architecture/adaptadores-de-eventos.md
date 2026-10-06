# Adaptadores de eventos

Como uma origem de eventos vive no produto: o descritor que cada uma declara, a composição que deriva dele tudo o que o resto consome, o índice que o build confere, e o caminho de quem acrescenta uma origem nova.

Este documento descreve o **estado** do mecanismo. As decisões que o justificam estão na [ADR-0039](adr/ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md) e no master do motor agnóstico ([§3.3 e §4.4](../work/done/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md)); o contrato servido está em [01_Motor_de_Regras.md](../api/01_Motor_de_Regras.md) e [02_Ingestao_e_Fontes.md](../api/02_Ingestao_e_Fontes.md) §5, e a oferta ao cliente em [05_Autorizacao_e_Onboarding.md](../api/05_Autorizacao_e_Onboarding.md) §2.

## 1. O layout

```
srv/connectors/adapters/
├── index.json   ← GERADO por `npm run gen:adapters`: ordem, identidade, regime, data de
│                  entrada e o hash de cada artefato — incluindo os comuns
├── compose.js   ← o CONTRATO (V1..V7) e a composição pura
├── kit.js       ← o que todo adaptador usa e não pertence a nenhum: a recusa por instante,
│                  o hash estável, o laço de campos e as três chaves compartilhadas
├── AUDITLOG/    adapter.js · reader.js · normalize.js · probe.js
├── S4_EVENTS/   adapter.js · normalize.js · push.js
└── CF_EVENTS/   adapter.js · reader.js · normalize.js · probe.js

srv/connectors/registry.js
   lê o índice → carrega cada descritor na ordem → compose() → anuncia no boot
   │  ("[adapters] composição: … (contrato N)" — é o elo que o `cf logs` mostra)
   │
   ├─ readers.js   → { READERS }
   ├─ normalize.js → { normalize, MAPPERS, FIELD_LISTS, CANONICAL_TABLE, producersOf, … }
   ├─ check.js     → { PROBES, … }
   ├─ push.js      → { PUSH_TYPES, … }
   └─ index.js     → { IMPLEMENTED_CONNECTOR_TYPES, … }

consumidores inalterados:  scan.js · ingest.js · watchdog.js · service.js · classifier.js
consumidores que derivam:  rule-attributes.js (→ IA, packs, service) · system-types.js
```

As fachadas **projetam** a composição: expõem a mesma referência, nunca uma cópia — é o que mantém a injeção de dublê do executor de varredura funcionando.

Fora de `srv/connectors/`, **um único módulo importa o registry direto**: `srv/lib/system-types.js`. Ele precisa do mapa de onboarding, e a fachada `index.js` não serve porque requer `pack-sync`, que requer `content-packs`, que requer o próprio `system-types` — o ciclo entregaria um objeto pela metade. Todos os demais falam com as fachadas.

## 2. O contrato do descritor

Um `adapter.js` é o **único arquivo do produto que nomeia a identidade** da origem:

```js
module.exports = Object.freeze({
  identity: 'AUDITLOG',              // = connectorType = nome do diretório
  contract: 1,                       // versão do contrato que este descritor cumpre
  since: '2026-08-08',               // entrada no produto — ordena a composição; nunca muda
  regime: 'pull',                    // 'pull' | 'push' — excludentes
  reader: require('./reader'),       // pull: { readWindow }
  probe: require('./probe'),         // pull: a prova de credencial
  push: null,                        // push: { sourcePattern, maxBatch }
  normalize: require('./normalize'), // { map, fields, categories }
  onboarding: { name, captures, guide, destinationRecipe },
});
```

Cada campo de `normalize.fields` declara `key`, `label`, `description`, `example`, `pick`, a **natureza do valor** e o **alcance**, mais `personalData` e `values` quando cabem — e `when` quando o alcance depende da categoria (§3).

A composição recusa com `ADAPTER_COMPOSITION_INVALID` e devolve **todas** as violações de uma vez, cada uma nomeando o arquivo e a propriedade. Quem está consertando um descritor quer a lista inteira, não a primeira linha errada:

| # | O que é recusado |
|---|---|
| V1 | identidade fora do padrão, diferente do nome do diretório, ou repetida na composição |
| V2 | regime fora de `{pull, push}`; quem lê sem leitor ou sem prova; quem recebe sem padrão de origem ou sem lote máximo; e a mistura dos dois regimes num descritor só |
| V3 | `normalize` sem mapper ou sem campos; campo sem chave, com ponto na chave, sem `pick`, sem texto nos dois idiomas, com natureza ou alcance fora do vocabulário, lógico sem os dois valores, ou com condição por categoria vazia, contraditória com o alcance, ou apontando categoria que o adaptador não declara |
| V4 | categoria sem tipos ou sem fallback; categoria com dois donos na composição |
| V5 | a mesma chave descrita de formas diferentes por duas origens — texto, exemplo, natureza, marca de dado pessoal ou domínio de valores |
| V6 | onboarding ausente; nome ou o que a origem captura sem os dois idiomas; guia que não é uma URL `https://`; receita ausente em quem conecta, presente em quem recebe, com identidade alheia, ou sem a URL e a dica de cadastro |
| V7 | contrato de versão desconhecida, ou data de entrada que não é ISO |

Contrato desconhecido é extensão explícita, nunca condicional por nome de origem.

## 3. Alcance e categoria

Duas declarações por campo, e a diferença entre elas importa:

- **A natureza do valor** (`type`) é compartilhada: a mesma chave tem a mesma leitura em toda origem, e V5 recusa divergência. Todo valor viaja como texto; a natureza diz como interpretá-lo, e não muda a avaliação.
- **O alcance** (`presence`) é de cada origem. `always` significa que **o normalizador** emite a chave em todo registro — é propriedade do `pick`, não dos dados observados. Um campo pode aparecer em 100% dos eventos medidos e continuar sendo condicional, porque o produtor pode omiti-lo; o contrário nunca acontece.
- **A condição por categoria** (`when`) é declarada só onde a derivação acontece **dentro do ramo** de uma categoria. Campo lido do registro cru não a declara, ainda que os dados de hoje o mostrem concentrado numa categoria.

O que impede a declaração de mentir é o **corpus mais o golden**: o caso executável confere, para cada campo de cada origem, que todo valor emitido cabe na natureza declarada, que um campo `always` não falta em nenhum registro, e que um campo com condição por categoria está **ausente** em 100% dos registros das demais e presente em ao menos um de cada categoria que declara. Ele também exige que toda categoria declarada tenha registro no corpus — declaração sem registro é declaração que ninguém conferiu.

O que o catálogo publica disso está em [01_Motor_de_Regras.md](../api/01_Motor_de_Regras.md), em *Metadados do atributo*: a natureza e a lista de quem produz a chave, com o alcance e as categorias de cada um.

## 4. O caminho de uma origem nova

1. **Um diretório** em `srv/connectors/adapters/<IDENTIDADE>/`, com `adapter.js` e os artefatos do regime: quem lê traz leitor e prova; quem recebe traz o contrato da porta. Os dois trazem `normalize.js`.
2. **Corpus e golden** em `test/fixtures/adapters/`, gravados do que o mapper produz — é o que sustenta as declarações de natureza e alcance.
3. **`npm run gen:adapters`**, que regrava o índice. Isto também vale no desenvolvimento local: sem regravar, o `cds watch` não carrega a origem nova e a varredura recusa com `connector_not_available`.
4. **Uma entrada `{ "connectorType": "<IDENTIDADE>" }`** em `srv/catalog/system-types.v1.json`, sob o tipo de sistema que a oferece. E só isso: nome, o que a origem captura, guia e receita vêm do descritor, e escrever qualquer um deles ali é violação estrutural.

Nenhum arquivo central muda. O que **recusa** o descuido, em ordem de quando:

| Quando | O quê |
|---|---|
| Build, antes de compilar | `gen-adapters-index --check`: diretório sem entrada, entrada sem diretório, artefato alterado sem regravar, ordem divergente |
| Build, depois de compilar | `gen-adapters-index --packaged`: o que foi empacotado difere do índice, ou o índice empacotado é de outra versão |
| Lint | a conferência da FONTE (`--check`) e a guarda de identidade literal. A do pacote não cabe aqui: ela compara o que o `cds build` copiou, e antes de compilar não há o que ler |
| Boot | a composição: índice apontando para o descritor errado, e qualquer violação de V1 a V7 |

O hash do índice é do **conteúdo**, não dos bytes: o repositório converte fins de linha no checkout, e hash de bytes reprovaria o build de quem clonasse em Windows sem ninguém ter tocado em nada.

## 5. As duas provas

**A guarda de identidade literal** acusa a identidade de uma origem escrita em código fora do diretório dela — inclusive um adaptador que nomeie outro. A exceção é declarada na linha, com o motivo: hoje existe **uma**, a injeção que só a prova do AUDITLOG lê. A guarda enxerga o literal inteiro; identidade montada em pedaços escapa, e isso está registrado como dívida — ela impede o descuido, que é o caso real, não a contorção.

**O ensaio de conformidade** prova o outro lado: que uma origem nova entra só com arquivos novos. Uma origem sintética, que não existe em `srv/`, é acrescentada a uma **cópia** do produto; o índice é regerado lá pelo comando real; a oferta é acrescentada ao catálogo da cópia como dado; e nove consumidores reais são executados num processo limpo — composição, normalizador, catálogo de atributos, redação de dado pessoal, planejador de análise, validador de conteúdo, catálogo de tipos, verificação de destination e executor de varredura.

A prova só vale com as outras duas metades. **Os hashes**: todo arquivo da cópia que não seja do adaptador novo tem `sha256` idêntico ao original, com duas exceções declaradas — o índice, regerado, e o catálogo, onde a oferta entrou. Sem isso, "funcionou" poderia querer dizer "o ensaio remendou o produto". **A discriminação**: o pack que casa o atributo novo é aceito na cópia e **recusado** pelo produto de hoje; uma evidência que passasse dos dois lados não diria nada.

Repetir o ensaio para uma origem real é trocar a fixture sintética pelo diretório dela.

## 6. Referências

- [ADR-0039](adr/ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md) — motor agnóstico e adaptadores de eventos.
- [PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md](../work/done/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md) §3.3 e §4.4 — a decisão de extensão coesa e a entrega que a executou.
- [PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md](../work/done/PLAN_CTX_ADAPTADORES_EVENTOS_EXTENSIVEIS.md) — o desenho, com as alternativas rejeitadas.
- [01_Motor_de_Regras.md](../api/01_Motor_de_Regras.md) — o catálogo de atributos servido.
- [02_Ingestao_e_Fontes.md](../api/02_Ingestao_e_Fontes.md) §5 — os campos do evento normalizado.
- [05_Autorizacao_e_Onboarding.md](../api/05_Autorizacao_e_Onboarding.md) §2 — a oferta ao cliente e o contrato de disponibilidade.
