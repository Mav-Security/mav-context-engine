# ADR-0030 — Unicidade de identificadores naturais: constraint × política

`Sources.destinationName` ganha constraint real de entidade no DDL (409 via hook global); `Systems.name` permanece política de service, com gatilho de promoção registrado.

## Contexto

Duas entidades do modelo têm identificador natural cuja unicidade por tenant é regra de produto. Unicidade admite dois árbitros possíveis, e escolher entre eles é decisão arquitetural, não detalhe de implementação:

- **Constraint de banco** — cobre **todos** os caminhos de escrita por construção, presentes e futuros, mas só sabe implementar o predicado de igualdade que o motor relacional compara. É contrato duradouro de dados: entra por upgrade de esquema em toda a frota multitenant e falha o upgrade de qualquer tenant que já contenha duplicata.
- **Política de service** — pré-check em código antes da escrita. Expressa qualquer igualdade que o produto queira, inclusive normalizações que o SQL não oferece de forma portátil, mas carrega uma **janela TOCTOU** intrínseca entre o SELECT do pré-check e o INSERT: dois CREATEs concorrentes com o mesmo valor passam os dois pré-checks e gravam duplicata **sem erro nenhum** — e a garantia vale só para os caminhos de escrita que passam pelo guard.

Os dois identificadores não são simétricos, e é essa assimetria que a decisão precisa respeitar:

- **`Sources.destinationName`** é identificador **técnico**: aponta para uma BTP Destination (ADR-0023), e a comparação de igualdade é **exata após trim** — o mesmo predicado que uma UNIQUE de banco implementa. Uma fonte por destination é invariante do wizard.
- **`Systems.name`** é **rótulo humano**: a igualdade do produto é **normalizada** (trim + `toLowerCase()` Unicode), porque duas grafias que diferem só em caixa ou espaço designam o mesmo sistema para quem opera o produto. Essa igualdade não é expressável de forma portátil em SQL — o `LOWER()` de um motor relacional não é garantidamente Unicode-aware — e por isso vive na aplicação. Uma UNIQUE crua em `name` **não** implementa essa igualdade: duas grafias distintas do mesmo rótulo passariam pela constraint e continuariam indistinguíveis no seletor do assistente.

Duas propriedades de forma fecham o quadro. A anotação `@assert.unique` só gera constraint no DDL na forma de **entidade** — a forma de elemento é inerte. E o custo de *ler* uma violação de constraint como erro legível desaparece onde existe conversão global de violação de UNIQUE em `409 entity_duplicate_key`: sem ela, o árbitro certo devolve erro opaco; com ela, a constraint é tão apresentável quanto o pré-check.

## Decisão

1. **`Sources.destinationName` ganha constraint real** — forma de entidade `@assert.unique: { destination: [destinationName] }` no modelo de dados — sob dois pré-requisitos inseparáveis dela: (a) o service **persiste** o valor com trim (comparar com trim e gravar cru faria de `' d1 '` e `'d1'` duas linhas distintas para a constraint e a mesma destination para o produto); (b) a violação de UNIQUE é convertida em `409 entity_duplicate_key`. O pré-check de service (`recusaDestinationRepetida`) **permanece** — ele dá a mensagem específica (`source_destination_taken`) no caminho comum; a constraint é o árbitro do caso concorrente que o pré-check não alcança.
2. **`Systems.name` permanece política de service** — pré-check normalizado + janela TOCTOU documentada in-loco como limite conhecido. **Gatilho de promoção registrado:** este item volta a ADR (novo) quando (a) existir migração de dados planejada que já exija transformação em `Systems` (a coluna normalizada persistida pega carona), **ou** (b) uma duplicata real de `Systems.name` for observada em tenant produtivo — o que ocorrer primeiro.
3. **Escopo onde esta decisão NÃO vale:** as constraints de unicidade já existentes no DDL (`RuleMatrices.name`, `MatrixNotificationTargets`, `Events`, `Findings`) não mudam; a conversão genérica unique→409, o payload estrito e a integridade referencial são regras gerais de guardrail de CUD, decididas fora deste ADR.
4. **Pré-condição operacional da constraint:** nenhum tenant pode conter duplicata pré-existente de `destinationName` quando a constraint entra — a verificação prévia é obrigatória, porque a constraint falha o deploy do tenant se houver; existindo duplicata, a limpeza é ato do operador e a constraint entra depois dela.

## Alternativas rejeitadas

### Constraint nas duas colunas (inclusive `Systems.name`)

- **Descrição:** `@assert.unique` de entidade também em `Systems.name`, fechando o TOCTOU dos dois identificadores no banco.
- **Motivo da rejeição:** UNIQUE em `name` **não implementa a igualdade do produto** (normalizada Unicode) — duas grafias do mesmo rótulo que difiram só em caixa continuariam coexistindo, que é exatamente a colisão que a igualdade normalizada existe para resolver. O fechamento honesto exige **coluna normalizada persistida** + limpeza dos duplicados pré-existentes + upgrade de esquema em toda a frota — mudança de modelo desproporcional a uma colisão que exige dois admins do mesmo tenant digitando o mesmo rótulo no mesmo instante. Constraint que não implementa a regra real é falsa segurança: instala no banco um árbitro que arbitra o predicado errado.

### Manter política de service nas duas colunas (status quo)

- **Descrição:** nenhuma constraint nova; os dois TOCTOUs seguem documentados como limite conhecido.
- **Motivo da rejeição:** para `Sources.destinationName` o fechamento é **barato e exato** — a igualdade do produto é a igualdade da constraint (exata pós-trim), a anotação é uma linha, e a conversão genérica de violação de UNIQUE já entrega o 409 legível. Manter aberta uma janela de duplicata silenciosa que o banco fecha de graça — numa coluna que é chave técnica de conector — seria conservar o defeito por simetria com um caso (`Systems.name`) cujo custo é de outra ordem.

### Fechar o TOCTOU na aplicação (serialização/lock no pré-check)

- **Descrição:** manter a unicidade como política de service e eliminar a janela com lock aplicativo (`SELECT … FOR UPDATE`/mutex por tenant) em volta do par SELECT+INSERT.
- **Motivo da rejeição:** reimplementa na aplicação, pior, o que a constraint dá de graça — serializa escrita legítima, cria ponto de contenção por tenant, e a garantia morre se surgir um segundo caminho de escrita (worker, action) que não passe pelo lock. O banco é o único árbitro que cobre **todos** os caminhos por construção.

## Consequências

### Positivas

- A janela TOCTOU de `Sources.destinationName` é **fechada pelo árbitro certo**: sob corrida, um CREATE vence e o outro recebe `409 entity_duplicate_key` — nunca duplicata silenciosa.
- O invariante do wizard (uma fonte por destination) vale **por construção**, para qualquer caminho de escrita presente ou futuro.
- A assimetria entre os dois identificadores fica **decidida**, com gatilho objetivo de revisão — em vez de re-discutida a cada mudança que tangencia a região.
- O trim persistido elimina a divergência entre comparar com trim e gravar cru — o dado armazenado é exatamente o que o produto compara.

### Negativas e custos aceitos

- **Upgrade de frota com pré-condição de dados:** a constraint falha o upgrade de esquema de qualquer tenant com duplicata pré-existente; a verificação prévia e a eventual limpeza (ato do operador) entram no caminho crítico de qualquer entrega que introduza a constraint.
- **Divergência deliberada entre colunas irmãs:** um identificador com constraint, outro com política — quem ler o schema precisa do comentário in-loco (mantido) e deste ADR para entender que a diferença é decisão, não esquecimento.
- **`Systems.name` continua com a janela aberta** até o gatilho da Decisão 2 — duplicata sob corrida permanece possível ali, aceita por ser o caso de custo desproporcional.
- Mensagens do caminho concorrente (`entity_duplicate_key`) nascem genéricas (rótulo best-effort do driver, por regra de segurança), menos específicas que a do pré-check (`source_destination_taken`); é o preço de o árbitro ser genérico.

## Status

Aceita — 2026-08-14 (aprovada pelo operador na mesma data, ao autorizar a derivação do PROMPT_CTX_GUARDRAILS_CUD). A partir desta data o corpo é inalterável — adendos datados só na seção `## Observações`.

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.
