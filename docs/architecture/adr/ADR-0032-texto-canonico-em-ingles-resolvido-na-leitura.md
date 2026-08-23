# ADR-0032 — Texto canônico em inglês, resolvido na leitura

Inglês é o idioma canônico do produto: o banco grava en, o catálogo carrega `{pt, en}` e o service resolve o idioma da tela na leitura.

## Contexto

O [ADR-0031](archived/ADR-0031-texto-de-conteudo-gerenciado-resolvido-na-leitura.md) fixou o padrão de resolução na leitura para o texto de conteúdo gerenciado e escolheu o **português** como idioma canônico do banco, pelo argumento operacional de que era o texto já gravado na base instalada.

Essa escolha está errada no eixo que importa mais. O produto é multitenant e vendido para clientes que não falam português: **inglês é o idioma universal**, e português é o idioma que só a MAV usa internamente. Um banco canônico em pt significa que todo dado que sai do service sem passar pela camada de tradução — relatório, diagnóstico por SQL, exportação de evidência, integração de terceiro — fala uma língua que o cliente não lê. O mesmo vale para o idioma **padrão** de resposta: um request sem `Accept-Language`, ou com um locale que o produto não suporta, cai no canônico do banco se nada o impedir.

Permanece válido tudo o que o ADR-0031 estabeleceu sobre a mecânica: schema change em produto multitenant custa `cds-mtx upgrade '*'` de frota inteira ([ADR-0014](ADR-0014-hana-cloud-e-cds-mtxs.md)); o padrão `{pt, en}` + `srv/lib/i18n-content.js` é o mesmo já adotado no catálogo de tipos de sistema ([ADR-0027](ADR-0027-sistemas-como-ancora-de-fontes.md)); e a cópia do cliente (`origin: USER`, [ADR-0022](ADR-0022-content-packs-built-in-sync-e-copia.md)) é conteúdo dele, que tradução alguma pode sobrescrever.

Trocar o idioma canônico tem um efeito que a base instalada não acompanha sozinha: o texto gravado sob o canônico anterior permanece no banco como está. Como `name`/`description` não fazem parte da dimensão CONTEÚDO que o `pack-sync` reescreve (`CONTENT_FIELDS`), esse texto não converge por sincronização — logo é a regra de leitura, e não um script de migração, que precisa resolver a convivência.

## Decisão

Adotamos o **inglês como idioma canônico** do produto, mantendo a resolução na leitura:

1. **Padrão sempre `en`.** `DEFAULT_LOCALE` do projeto é `en`: request sem `Accept-Language`, com locale vazio ou com locale fora da allowlist recebe **inglês**. A allowlist explícita continua sendo a fonte única (`srv/lib/i18n-content.js`) — nunca o `default_language` do framework.
2. **O banco grava `en`.** Instalação e sync de content pack escrevem o texto **inglês** em `name`/`description`; o mesmo vale para o nome da matriz gerenciada e para o `ContentPacks`. Nenhum schema change: continua uma coluna por campo.
3. **O catálogo built-in continua bilíngue** (`{pt, en}` nos `srv/packs/*.json`) e é a fonte da tradução na leitura.
4. **A condição do swap aceita QUALQUER idioma registrado.** No `after('READ')`, a linha é considerada "intocada pelo cliente" quando o texto gravado é igual a **algum** dos textos que o catálogo conhece para aquela entrada (`pt` ou `en`) — e só então é substituída pelo texto do locale pedido. Isso: (a) migra sem script o texto gravado sob o canônico anterior, em pt; (b) sobrevive a uma futura troca de canônico; (c) preserva a regra que importa — **texto divergente de todos os conhecidos = o cliente renomeou, e serve-se o gravado**.
5. **Português permanece idioma de primeira classe**, com bundle completo (`_i18n/messages_pt.properties`) e entradas `pt` em todo campo bilíngue do catálogo. É por ele que a resolução de idioma é exercitada e validada — um produto com um idioma só não tem como provar que traduz.
6. **Escopo**: vale para o texto de conteúdo gerenciado servido pela API (`Rules`, `RuleMatrices`, `listContentPacks`) e para as mensagens de erro (`srv/lib/errors.js` + bundles). **NÃO vale** para cópias `origin: USER`, para trilhas históricas (`RuleVersions.note`, logs, `lastSyncOutcome`) nem para o texto que nasce fora de request (digest/e-mail, `Jobs.lastError`) — esses seguem como estão, e o resíduo é tratado como dívida técnica declarada.

## Alternativas rejeitadas

### Manter o português como canônico do banco (a decisão do ADR-0031)

- **Descrição:** continuar gravando `pt` em `name`/`description` e resolver o idioma só na leitura, como o ADR-0031 fixou.
- **Motivo da rejeição:** deixa em português todo caminho que não passa pela camada de tradução — SQL de diagnóstico, relatório, exportação, integração de terceiro — num produto cujo cliente pode não falar a língua. O argumento que sustentava a escolha era migratório (a base instalada já gravava pt), e ele se resolve pela decisão 4 (condição que aceita qualquer idioma conhecido), sem script de migração.

### Gravar os dois idiomas no banco (colunas `name_en`/`name_pt`)

- **Descrição:** persistir as duas versões e escolher a coluna na leitura.
- **Motivo da rejeição:** schema change + upgrade de frota para um dado que a MAV já versiona no catálogo; a cópia `origin: USER` herdaria colunas órfãs sem semântica; e cada idioma novo vira coluna nova — custo que cresce com o produto, enquanto na leitura ele é constante. (Mesmo motivo do ADR-0031, que segue válido.)

### Deixar o `default_language` do framework decidir o fallback

- **Descrição:** não manter allowlist própria e aceitar o que o CAP resolver para locales não suportados.
- **Motivo da rejeição:** o idioma da resposta passaria a depender de configuração de plataforma, mudando em silêncio num upgrade; e o produto perderia a distinção entre "idioma suportado" e "idioma que o CAP conhece". A allowlist é o que torna a regra testável.

## Consequências

### Positivas

- O dado que sai do produto por qualquer via — API, SQL, exportação — fala o idioma universal por padrão; ler o banco direto deixa de exigir português.
- O texto gravado sob o canônico anterior (pt) continua sendo traduzido corretamente na leitura, sem script de migração, por força da decisão 4.
- A condição de "intocado pelo cliente" fica robusta a mudanças futuras de canônico: ela pergunta "é algum texto que o catálogo conhece?", não "é o texto de um idioma específico?".
- Português segue coberto por bundle e catálogo completos, o que mantém a resolução de idioma **provável** por teste e por validação manual.

### Negativas e custos aceitos

- **Duas gerações de texto convivem no banco**: instalação feita sob um canônico anterior guarda `name` em pt, instalação nova guarda en. A leitura normaliza, mas um `SELECT` cru mostra a mistura — e `name` não faz parte de `CONTENT_FIELDS`, então o `pack-sync` não converge sozinho. Aceito: a alternativa seria uma migração de dados por tenant, cara e arriscada para um campo que a API já resolve.
- **A condição do swap ficou mais permissiva**: um cliente que renomeasse uma regra exatamente para o texto pt do catálogo teria essa renomeação tratada como "intocada" e traduzida na leitura. É um caso de colisão improvável e de consequência pequena (ele vê o texto do catálogo no idioma que pediu).
- O texto embutido de fallback em `srv/lib/errors.js` é inglês; quem depurar o módulo sem bundle lê inglês, não português.

## Status

Aceita — 2026-08-16 (decisão do operador, registrada no ato em que corrigiu o ADR-0031 antes do commit da entrega de i18n). A partir desta data o corpo é inalterável — adendos datados só na seção `## Observações`.

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.
