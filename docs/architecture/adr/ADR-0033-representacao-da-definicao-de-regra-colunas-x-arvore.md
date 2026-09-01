# ADR-0033 — Definição de regra: dialeto do Sentinel em JSON autoritativo, colunas discretas como compatibilidade

A regra do MCE é uma árvore booleana `when` armazenada como JSON autoritativo em `Rules.definition`; as colunas discretas são o modo de compatibilidade v1.

## Contexto

O motor de regras é a funcionalidade **core** do produto — é onde o maior valor é entregue —, e a forma de representar uma regra é a decisão mais estrutural que ele carrega.

Uma condição em colunas discretas expressa exatamente uma comparação: um campo, um operador, um valor. É a representação mais simples possível, e tem um teto duro — não compõe (*isto **e** aquilo, **ou** aquele outro*), não compara dois campos do mesmo evento entre si (o padrão que detecta auto-concessão de privilégio: quem concedeu é quem recebeu) e não ordena grandezas numéricas. Detecção séria vive acima desse teto: as condições que importam são compostas e relacionais. Ultrapassá-lo exige uma estrutura recursiva — uma árvore booleana — e árvore não cabe em coluna.

Semântica de avaliação, porém, não é código: é comportamento. O valor de um dialeto de regra maduro está nas dezenas de decisões pequenas e não óbvias que ele já resolveu — coerção de tipos, o que cada operador faz diante de campo ausente, precedência, negação, comparação campo-a-campo —, cada uma capaz de produzir falso negativo silencioso quando decidida errado. Esse acervo só se forma com uso real e teste exaustivo; uma reescrita "melhorada" descarta a validação acumulada e recomeça a pagar os mesmos defeitos sutis. Onde existe um dialeto irmão já exercitado — o motor de regras do Sentinel —, adotá-lo por **cópia adaptada** (nunca por import cross-repo, que acoplaria os dois produtos em runtime) preserva a validação junto com o formato e mantém o conteúdo de regra portável entre eles como blob: mesma grafia, mesma semântica, sem tradutor no meio. Um dialeto próprio com o mesmo poder expressivo e vocabulário diferente pagaria esse tradutor para sempre, sem comprar nada em troca.

Copiar um motor, contudo, não pode significar copiar os defeitos dele. A classe de defeito que um avaliador de árvore atrai tem raiz comum: **nada valida a árvore na porta de escrita**. Sem essa guarda, regra estruturalmente quebrada é aceita, persistida e publicada, e só desaparece em runtime — em silêncio, exatamente no instante em que deveria detectar. Da mesma raiz brotam recursão sem teto de profundidade ou de número de nós (negação de serviço a partir de um campo de texto), operador de conjunto que aceita valor não-array e o trata assimetricamente sem avisar, coerção textual que transforma campo ausente na string `"undefined"` e a faz casar em igualdade, nó com duas composições ao mesmo tempo resolvido por uma delas sem aviso, e catálogo de campos avaliáveis mantido à mão, que desgarra do que o normalizador de fato produz. Todos são a mesma decisão errada: adiar para o runtime uma verificação que a escrita podia ter feito. Adotar o formato exige, portanto, adotar a validação que o formato pede.

Por fim, o formato de armazenamento é **contrato de dados duradouro**, não detalhe de implementação: a definição de regra é copiada para a versão publicada (`RuleVersions.definition`) e para o snapshot da matriz (`MatrixVersions.snapshotRules`), que são histórico imutável e auditável. O que foi gravado ali não se reescreve — nem para consertar o formato. Um formato novo, então, não substitui o anterior: ou convive com ele, ou exige reescrever o histórico que existe justamente para não ser reescrito. É essa força que decide entre **trocar** a representação e **acrescentá-la**.

## Decisão

**A representação de regra do MCE é o dialeto de árvore `when` descrito abaixo, armazenado como JSON autoritativo numa coluna própria, com validação estrutural na porta de escrita; as colunas discretas são o modo de compatibilidade v1, e cada regra tem exatamente um dos dois modos.** Em regras numeradas:

1. **O dialeto.** Uma definição em árvore é `{"when": <nó>}`. Nó de composição: `all` (conjunção), `any` (disjunção) ou `not` (negação) — exatamente um por nó, recursivos. Folha: `{field, op, value}` ou `{field, op, valueField}`. Os **15 operadores folha**, com chave `op` em **minúsculas**: `eq, neq, in, notIn, contains, notContains, regex, notRegex, startsWith, endsWith, exists, gt, gte, lt, lte`. Semântica: coerção textual `String(v)` **case-sensitive** e numérica `Number(v)` em `gt/gte/lt/lte`; campo ausente **nunca casa** em `eq`/`neq`; `contains`/`startsWith`/`endsWith` exigem valor presente; `notContains` casa ausência; `exists` = presente, não-nulo e não-branco; `regex`/`notRegex` avaliam campo ausente como string vazia e aceitam o prefixo `(?i)` para ignore-case, com padrão limitado a `MAX_REGEX_LEN = 500` caracteres; nomes de campo limitados a `MAX_FIELD_NAME_LEN = 200`. `valueField` (comparação campo-a-campo — o detector de auto-concessão) é restrito a `eq, neq, gt, gte, lt, lte`, e lado ausente **nunca** casa. `field` é chave **plana** do evento normalizado, sem dot-path. A grafia e a semântica do dialeto são contrato: conteúdo de regra flui como blob entre produtos que falam o mesmo dialeto, sem tradutor.
2. **Armazenamento: dois modos, um por linha.** A coluna `Rules.definition : LargeString` guarda a árvore (JSON) e é **autoritativa** quando presente. As colunas `field`/`operator`/`value` (nullable) são o **modo v1**: condição única com registry próprio de 6 operadores em CAIXA_ALTA (`EQ, NE, CONTAINS, NOT_CONTAINS, IN_LIST, IS_SET`), coerção case-insensitive com trim, e a regra transversal "campo ausente nunca casa" — semântica congelada, com veredito idêntico ao de toda versão já publicada nesse modo. Um guard de service exige **exatamente um** modo por linha (CREATE, UPDATE e upsert). O snapshot publicado é autossuficiente e embute a definição do modo da regra — o formato do snapshot v1 é imutável byte a byte (a ordem de chaves preserva o `snapshotHash` de republicações sem mudança real), e o snapshot de árvore emite `when` sem as chaves planas. A dimensão de conteúdo dos content packs (`CONTENT_FIELDS`) inclui `definition`: diff e imutabilidade de conteúdo managed cobrem a árvore.
3. **Validação estrutural na escrita.** Toda porta de escrita de regra (CREATE/UPDATE da entidade, upsert, dry-run, instalação de pack) valida a árvore **antes de persistir** e recusa com `rule_definition_invalid` (400) **nomeando o caminho do nó** (ex.: `when.all[1].any: array vazio`). São recusados: nó nulo ou não-objeto, composição vazia, mais de uma composição no mesmo nó, composição misturada com folha, folha sem `field`/`op`, `op` fora do dialeto, `value` e `valueField` juntos, `valueField` em operador sem suporte, `in`/`notIn` sem array não-vazio, regex que não compila ou excede o teto, profundidade maior que `MAX_WHEN_DEPTH = 8` e árvore com mais de `MAX_WHEN_NODES = 100` nós. Na **leitura** (varredura/avaliação) o regime é fail-soft por regra: definição inavaliável invalida a regra individual com aviso nominal, nunca derruba o lote — a validação estrita vive na porta de entrada, e o veredito de árvore válida não depende dela.
4. **Escopo e fronteiras.** Metadados operacionais (criticidade, notify, cooldown) permanecem **colunas**, fora do JSON. O dialeto comporta `type: 'aggregate'` com o bloco `aggregate` (janela/groupBy/metric/threshold), mas a compilação aceita somente regras de evento; agregação é frente própria, que herda desta ADR o formato sem novo debate. O catálogo de atributos avaliáveis que o dialeto pode endereçar é **gerado**, nunca mantido à mão — a regra que garante isso é a do [ADR-0034](ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md), sede da superfície avaliável; esta ADR decide como a regra é **escrita** sobre esses atributos, não quais existem. O construtor visual de árvore é frente própria. Onde esta ADR **não** vale: regras cruzadas/Insights (outro domínio) e o vocabulário de valores de campo entre produtos (decisão de conteúdo, não de dialeto).

## Alternativas rejeitadas

### Colunas discretas mantidas `not null` como resumo derivado da árvore

- **Descrição:** `definition` autoritativa, mas `field`/`operator`/`value` continuam obrigatórias carregando a primeira folha, como "resumo" para listagens.
- **Motivo da rejeição:** duas verdades para a mesma regra, com derivação a manter em sincronia em todos os caminhos de escrita (action, OData direto, pack-sync); a listagem exibiria meia condição como se fosse a regra inteira — mentira estrutural que nenhum teste de paridade elimina, só adia.

### Só JSON, com remoção das colunas discretas

- **Descrição:** o formato do Sentinel ao pé da letra: apagar `field`/`operator`/`value` e migrar toda regra existente para a árvore.
- **Motivo da rejeição:** migração destrutiva — reescreve 100% das regras vivas, quebra o diff do `pack-sync` (o conteúdo managed compara campo a campo) e quebra a UI de formulário existente, sem nenhum ganho semântico sobre a opção adotada: o modo v1 nullable chega ao mesmo destino por caminho aditivo.

### Dialeto próprio do MCE (enum `EQ/CONTAINS`, chave `operator`, semântica redesenhada)

- **Descrição:** adotar a árvore, mas com o vocabulário que o MCE v1 já usa nas colunas (operadores em maiúsculas, chave `operator`, lógica de três valores desenhada do zero).
- **Motivo da rejeição:** é a reinvenção que a cópia adaptada existe para evitar. Quebraria a portabilidade do conteúdo de regra já validado — cada harvest passaria por um tradutor permanente entre dialetos —, e trocaria semântica **já exercitada em uso real** por semântica nova a validar do zero, exatamente o custo que copiar-e-adequar existe para não pagar.

### Reescrever o motor do zero, "melhorado"

- **Descrição:** implementar um avaliador novo tomando o do Sentinel só como inspiração.
- **Motivo da rejeição:** o valor do motor do Sentinel não é o código em si — é o comportamento validado exaustivamente por teste e por produção. Uma reescrita descartaria essa validação e reintroduziria a classe de bug sutil (coerção, ausência, precedência) que o Sentinel já pagou para achar. A cópia adaptada preserva a validação; a reescrita preserva só a ideia.

### Excluir `regex`/`notRegex` do dialeto (risco de ReDoS)

- **Descrição:** adotar a árvore sem os dois operadores de expressão regular, mantendo a exclusão que valia para o registry v1.
- **Motivo da rejeição:** o conteúdo de regra já validado que se pretende portar os usa (padrões de tipo de evento), e a exclusão bloquearia esse porte. A mitigação adotada — teto de 500 caracteres somado à compilação do padrão na escrita — reduz o risco ao mesmo patamar já aceito no motor de referência.

## Consequências

### Positivas

- Regras compostas, campo-a-campo e os 15 operadores com semântica **já validada** — o teste do porte é paridade contra um comportamento conhecido, não descoberta de comportamento novo.
- Conteúdo de regra flui entre os produtos como blob: harvest de regras não exige tradutor de DSL — só a decisão de vocabulário de campos.
- Adoção 100% aditiva: nenhuma regra existente, nenhum snapshot publicado e nenhum arquivo de pack precisa mudar; a UI de formulário continua operando o modo v1.
- Regra malformada é impossível de persistir (recusa nomeando o nó na escrita), e o catálogo de atributos não desgarra do normalizador (é gerado dele).

### Negativas e custos aceitos

- **ReDoS residual em `regex`**: o teto de 500 caracteres e a compilação na escrita reduzem, mas não eliminam, padrões patológicos — aceito conscientemente, revisitável se um tenant abusar (mitigação futura: engine linear-time, sem mudança de dialeto).
- **Dois regimes de coerção convivem**: o modo v1 é case-insensitive (com trim) e o modo árvore é case-sensitive (ignore-case só via `(?i)` em regex). Documentado no doc de API do motor; o atrito prático é baixo porque o vocabulário normalizado do produto é canônico em minúsculas.
- **Fork consciente**: correções e evoluções futuras do motor de origem não fluem automaticamente — a cópia adaptada é um fork com paridade de partida, e re-sincronizar é decisão caso a caso.
- Coluna JSON é opaca a SQL: perguntas como "quais regras usam o operador X" custam um LIKE/parse, não um índice — o catálogo gerado e o dry-run compensam no uso real.
- A UI de formulário edita só o modo v1; enquanto não existir o construtor visual de árvore, regra composta entra por API/action — janela deliberada, não esquecimento.

## Status

Aceita — 2026-08-21.

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.
