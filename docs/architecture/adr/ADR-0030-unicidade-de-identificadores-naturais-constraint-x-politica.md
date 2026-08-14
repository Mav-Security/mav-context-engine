# ADR-0030 — Unicidade de identificadores naturais: constraint × política

`Sources.destinationName` ganha constraint real de entidade no DDL (409 via hook global); `Systems.name` permanece política de service, com gatilho de promoção registrado.

## Contexto

Duas entidades do modelo têm identificador natural cuja unicidade por tenant é regra de produto, mas **nenhuma tem constraint no banco** — a unicidade é "política de service" declarada em comentário no schema (`db/schema.cds`, entidades `Systems` e `Sources`) e aplicada por pré-check em JavaScript (`srv/service.js` — guard de `Systems.name` com comparação normalizada, e `recusaDestinationRepetida` para `Sources.destinationName`). Ambos os guards documentam in-loco o mesmo limite: a **janela TOCTOU** entre o SELECT do pré-check e o INSERT — dois CREATEs concorrentes com o mesmo valor passam os dois pré-checks e gravam duplicata **sem erro nenhum**. É o resíduo real da `DT-CTX-SOURCE-UNIQUE-INERTE-01` (reescrita ao resíduo pelo PLAN_CTX_MANUTENCAO_NORMAS em 2026-08-14).

Os dois identificadores não são simétricos, e é essa assimetria que a decisão precisa respeitar:

- **`Sources.destinationName`** é identificador **técnico**: aponta para uma BTP Destination (ADR-0023), e a comparação de igualdade é **exata após trim** — o mesmo predicado que uma UNIQUE de banco implementa. Uma fonte por destination é invariante do wizard.
- **`Systems.name`** é **rótulo humano**: a igualdade do produto é **normalizada** (trim + `toLowerCase()` Unicode — o caso real do usuário foi "PRODUÇÃO" vs "produção", TC-F7-13), e o comentário do guard registra por que isso roda em JS: o `LOWER()` do SQLite é ASCII-only. Uma UNIQUE crua em `name` **não** implementa essa igualdade — duas grafias distintas do mesmo rótulo passariam pela constraint e continuariam indistinguíveis no seletor do assistente.

O contexto imediato: o PLAN_CTX_GUARDRAILS_CUD instala o hook global que converte violação de UNIQUE em `409 entity_duplicate_key` (G1) — ou seja, o custo de *ler* uma violação de constraint como erro legível deixa de existir. A anotação relevante é a forma de **entidade** do `@assert.unique` (a forma de elemento é inerte no DDL — medido, comentário em `db/schema.cds` na própria entidade `Sources`). Constraint de banco é contrato duradouro de dados (`cds upgrade` em toda a frota multitenant; falha se houver duplicata pré-existente), portanto a escolha é estrutural e se registra aqui — o PLAN referencia, não decide.

## Decisão

1. **`Sources.destinationName` ganha constraint real** — forma de entidade `@assert.unique: { destination: [destinationName] }` em `db/schema.cds` — entregue pelo PLAN_CTX_GUARDRAILS_CUD junto com dois pré-requisitos do mesmo PLAN: (a) o service passa a **persistir** o valor com trim (hoje só compara com trim e grava cru — sem isso, `' d1 '` e `'d1'` seriam linhas distintas para a constraint e a mesma destination para o produto); (b) o hook G1 converte a violação em `409 entity_duplicate_key`. O pré-check de service existente (`recusaDestinationRepetida`) **permanece** — ele dá a mensagem específica (`source_destination_taken`) no caminho comum; a constraint é o árbitro do caso concorrente que o pré-check não alcança.
2. **`Systems.name` permanece política de service** — pré-check normalizado + janela TOCTOU documentada in-loco como limite conhecido. **Gatilho de promoção registrado:** este item volta a ADR (novo) quando (a) existir migração de dados planejada que já exija transformação em `Systems` (a coluna normalizada persistida pega carona), **ou** (b) uma duplicata real de `Systems.name` for observada em tenant produtivo — o que ocorrer primeiro.
3. **Escopo onde esta decisão NÃO vale:** as 4 constraints já existentes no DDL (`RuleMatrices.name`, `MatrixNotificationTargets`, `Events`, `Findings`) não mudam; a conversão genérica unique→409 (G1), o payload estrito (G3) e a integridade referencial (G4) são decisões do PLAN_CTX_GUARDRAILS_CUD, não deste ADR.
4. **Pré-condição operacional da constraint:** contagem de duplicatas pré-existentes de `destinationName` no DEV **antes** do upgrade (a constraint falha o deploy do tenant se houver); existindo duplicata, a limpeza é ato do operador e a constraint entra depois dela.

## Alternativas rejeitadas

### Constraint nas duas colunas (inclusive `Systems.name`)

- **Descrição:** `@assert.unique` de entidade também em `Systems.name`, fechando o TOCTOU dos dois identificadores no banco.
- **Motivo da rejeição:** UNIQUE em `name` **não implementa a igualdade do produto** (normalizada Unicode) — "PRODUÇÃO" e "produção" continuariam coexistindo, que é exatamente o caso real que motivou o guard (TC-F7-13). O fechamento honesto exige **coluna normalizada persistida** + limpeza dos duplicados já existentes no DEV + `cds upgrade` de frota — mudança de modelo desproporcional a uma colisão que exige dois admins do mesmo tenant digitando o mesmo rótulo no mesmo instante. Constraint que não implementa a regra real é falsa segurança: passa a existir um árbitro no banco que arbitra o predicado errado.

### Manter política de service nas duas colunas (status quo)

- **Descrição:** nenhuma constraint nova; os dois TOCTOUs seguem documentados como limite conhecido.
- **Motivo da rejeição:** para `Sources.destinationName` o fechamento é **barato e exato** — a igualdade do produto é a igualdade da constraint (exata pós-trim), a anotação é uma linha, e o hook G1 do mesmo PLAN já entrega o 409 legível. Manter aberta uma janela de duplicata silenciosa que o banco fecha de graça — numa coluna que é chave técnica de conector — seria conservar o defeito por simetria com um caso (`Systems.name`) cujo custo é de outra ordem.

### Fechar o TOCTOU na aplicação (serialização/lock no pré-check)

- **Descrição:** manter a unicidade como política de service e eliminar a janela com lock aplicativo (`SELECT … FOR UPDATE`/mutex por tenant) em volta do par SELECT+INSERT.
- **Motivo da rejeição:** reimplementa na aplicação, pior, o que a constraint dá de graça — serializa escrita legítima, cria ponto de contenção por tenant, e a garantia morre se surgir um segundo caminho de escrita (worker, action) que não passe pelo lock. O banco é o único árbitro que cobre **todos** os caminhos por construção.

## Consequências

### Positivas

- A janela TOCTOU de `Sources.destinationName` (documentada em `srv/service.js` e descrita na `DT-CTX-SOURCE-UNIQUE-INERTE-01`) é **fechada pelo árbitro certo**: sob corrida, um CREATE vence e o outro recebe `409 entity_duplicate_key` — nunca duplicata silenciosa.
- O invariante do wizard (uma fonte por destination) passa a valer **por construção**, para qualquer caminho de escrita presente ou futuro.
- A assimetria entre os dois identificadores fica **decidida e datada**, com gatilho objetivo de revisão — em vez de re-discutida a cada PLAN que tangencia a região.
- O trim persistido elimina a divergência "compara com trim, grava cru" — o dado passa a ser o que o produto compara.

### Negativas e custos aceitos

- **Upgrade de frota com pré-condição de dados:** a constraint falha o `cds upgrade` de qualquer tenant com duplicata pré-existente; a contagem prévia e a eventual limpeza (ato do operador) entram no caminho crítico da entrega do PLAN_CTX_GUARDRAILS_CUD.
- **Divergência deliberada entre colunas irmãs:** um identificador com constraint, outro com política — quem ler o schema precisa do comentário in-loco (mantido) e deste ADR para entender que a diferença é decisão, não esquecimento.
- **`Systems.name` continua com a janela aberta** até o gatilho da Decisão 2 — duplicata sob corrida permanece possível ali, aceita por ser o caso de custo desproporcional.
- Mensagens do caminho concorrente (`entity_duplicate_key`) nascem genéricas (rótulo best-effort do driver — regra de segurança do PLAN §3.1), menos específicas que a do pré-check (`source_destination_taken`); é o preço de o árbitro ser genérico.

## Status

Aceita — 2026-08-14 (aprovada pelo operador na mesma data, ao autorizar a derivação do PROMPT_CTX_GUARDRAILS_CUD). A partir desta data o corpo é inalterável — adendos datados só na seção `## Observações`.
