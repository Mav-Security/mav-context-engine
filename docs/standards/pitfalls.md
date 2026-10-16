# Armadilhas conhecidas (pitfalls)

Catálogo versionado das armadilhas genéricas de CAP, PostgreSQL, Cloud Foundry/BTP, UI5 e processo — cada item no formato Sintoma → Causa → Regra prática.

## 1. Como usar este catálogo

Este arquivo é a memória técnica versionada do projeto. Todo conhecimento descoberto durante a execução — contrato de biblioteca, comportamento de framework, mania de driver, defeito de processo — é registrado **aqui**, no mesmo PR que o contornou, e nunca apenas na memória local de quem depurou (humano ou agente de IA). Consulte-o **antes** de depurar um sintoma que pareça familiar e **antes** de escrever código que toque SQL cru, deploy, build de front-end ou bibliotecas externas.

Formato fixo de cada item:

- **Sintoma** — o que se observa (log, tela, saída de comando).
- **Causa** — o mecanismo real por trás do comportamento.
- **Regra prática** — o que fazer (e o que nunca fazer), de forma verificável.

Para acrescentar um item novo, siga a §9. Os itens estão agrupados por tema: CAP runtime (§2), banco e SQL (§3), deploy CF/BTP (§4), UI5 (§5), testes (§6), processo (§7) e IA — modelo, prompt e avaliação (§8).

## 2. CAP runtime

### 2.1 `$top` acima do limite é cortado em silêncio (com `@odata.nextLink`)

- **Sintoma:** uma leitura OData devolve exatamente o valor do limite do servidor (tipicamente 1000 linhas) e os registros excedentes "somem" sem nenhum erro.
- **Causa:** o CAP aplica `cds.env.query.limit.max` a qualquer `$top` maior que ele: devolve só a primeira página mais um `@odata.nextLink`, sem sinalizar truncamento. O `nextLink` vem **relativo à entity set** (sem o prefixo do serviço).
- **Regra prática:** nunca assuma que `$top=N` devolve N linhas. Qualquer leitura potencialmente maior que o limite segue o `@odata.nextLink` em laço com teto de páginas; ao montar a URL da próxima página, prefixe o caminho do serviço quando o link não começar com `/` nem `http`. Verifique o limite vigente com `node -e "console.log(require('@sap/cds').env.query.limit)"` na raiz do projeto. Efeito típico na interface: item 5.5.

### 2.2 Override parcial da configuração de pool serializa o serviço inteiro

- **Sintoma:** `TimeoutError: ResourceRequest timed out` sob carga; requisições enfileiradas; uma transação pinada trava o serviço todo.
- **Causa:** um override **parcial** de `cds.requires.db.[production].pool` **substitui** o objeto inteiro — as chaves omitidas não são herdadas e o pool volta ao default `max: 1`. Além disso, o `acquireTimeoutMillis` default (1000 ms) é curto demais para handshake TLS ou conexão via túnel.
- **Regra prática:** ao customizar o pool, declare o objeto completo (por exemplo `{ min: 0, max: 5, acquireTimeoutMillis: 10000 }`). Confira a configuração **efetiva** em runtime (`cds.env.requires.db`), não a intenção escrita no `package.json`.

### 2.3 Biblioteca externa que "nunca lança": sucesso sem evidência positiva é falso sucesso

- **Sintoma:** operação de saída (e-mail, webhook, chamada a API externa) marcada como enviada/concluída no banco, mas nada chegou ao destino — e nenhum erro nos logs.
- **Causa:** várias bibliotecas cliente capturam o erro de protocolo internamente e **resolvem** a Promise normalmente (exemplo real: `@sap-cloud-sdk/mail-client` v3 resolve com `[{ response, rejected }]` mesmo em erro SMTP 535/550). Um `try/catch` nunca dispara, e o código carimba sucesso por **ausência de exceção**.
- **Regra prática:** sucesso exige evidência **positiva** do contrato de retorno — identificador real devolvido pelo provedor (por exemplo `messageId`), lista `accepted` não-vazia, status 2xx do corpo. Confira o contrato de retorno da biblioteca **na fonte** (`node_modules`) antes de confiar nele — é uma das Diretivas fixas do [PROMPT_GUIDE](../process/PROMPT_GUIDE.md). Persista o identificador do provedor junto ao registro: ele é o discriminador entre entrega real e falso sucesso.

### 2.4 Contratos de framework mudam entre versões — ancore em chaves, não em texto

- **Sintoma:** após upgrade de dependência, testes quebram assertando mensagens de erro (texto mudou de idioma) ou assinaturas de API (`req.reject` deixou de aceitar argumentos posicionais).
- **Causa:** entre versões, o CAP mudou `req.reject(code, msg, target)` para `req.reject({ code, status, message, target })` e o bundle i18n default mudou de idioma. Asserts ancorados em prosa quebram sem defeito real.
- **Regra prática:** asserts ancoram na **chave** i18n e em códigos estáveis do [contrato de erro](../api/00_Contrato_de_Erro.md), nunca no texto da mensagem. Toda premissa de framework se verifica contra o código real da versão instalada, não contra a lembrança da versão anterior.

### 2.5 Comentário herdado promete escopo automático que não existe

- **Sintoma:** uma leitura sem filtro devolve dados de outros clientes/escopos; o comentário ao lado do código jura que "o backend injeta o filtro automaticamente".
- **Causa:** código clonado de outro serviço trouxe o comentário junto — mas o serviço de destino registra os handlers **sem** o escopo automático. O comentário descreve o serviço de origem, não o que executa.
- **Regra prática:** comentário sobre escopo/segurança é suspeito até prova no **ponto de registro do handler**. Toda leitura de entidade escopada exige filtro provado no código que executa. Em revisão, faça grep pelo registro real em vez de aceitar o comentário.

### 2.6 Configuração via variável de ambiente pode ser normalizada e ignorada

- **Sintoma:** uma opção configurada por variável de ambiente (por exemplo SSL do banco) não tem efeito nenhum, sem erro.
- **Causa:** o CAP normaliza chaves compostas de env vars para minúsculas ao materializá-las (`REJECTUNAUTHORIZED` → `rejectunauthorized`), e o driver espera a chave em camelCase — a opção nunca chega a quem a consome.
- **Regra prática:** opções sensíveis a caixa entram por perfil no `package.json` ou por configuração programática (preload), não por env var composta. Sempre valide a configuração **efetiva** com `cds.env` em runtime.

### 2.7 No sidecar mtxs, `@cap-js/hana` é multitenant — binding estático não conecta

- **Sintoma:** `Pool failed connecting to 'sap-provisioning'` (ou `'undefined'`) ao usar uma conexão `kind: hana` com credenciais estáticas de binding dentro do sidecar; a mesma conexão funciona no perfil normal.
- **Causa:** no perfil `mtx-sidecar` o driver resolve o pool pelo **tenant do contexto da requisição** (callbacks do saas-registry chegam como `sap-provisioning`; timers rodam sem tenant) e busca credenciais via service-manager — as credenciais estáticas declaradas no `cds.requires` nunca são usadas.
- **Regra prática:** acesso a um banco fixo (por exemplo o container do provider) a partir do sidecar usa driver dedicado (`hdb` puro) com as credenciais do binding lidas de `cds.env.requires.<svc>.credentials`, `SET SCHEMA` explícito e prepared statements — nunca `cds.connect.to` com `kind: hana` nesse perfil. Caso real: F14 do PROMPT_CTX_SAAS_MTXS; implementação de referência em `mtx/sidecar/lib/platform-conn.js`.

### 2.8 `@assert.unique` em ELEMENTO é inerte — só a forma de entidade vale

- **Sintoma:** um elemento anotado `@assert.unique` aceita valores repetidos sem erro nenhum; o código (e os comentários ao redor) tratam o campo como chave natural que o banco protege.
- **Causa:** a anotação só é interpretada na forma **de entidade** — `@assert.unique: { <nome>: [<elem>, …] }` acima do `entity`, que vira `CONSTRAINT … UNIQUE (…)` no DDL. Escrita como `@assert.unique` solta na frente de um elemento, ela não gera constraint **nem** validação de runtime. Medido em 2026-08-10 neste repositório (CAP 10): `Sources.destinationName` tem a anotação de elemento, o `cds compile db/schema.cds --to sql` **não** emite constraint para a tabela, e dois INSERTs com o mesmo `destinationName` pelo serviço são ambos aceitos.
- **Regra prática:** confira a anotação no DDL gerado (`npx cds compile db/schema.cds --to sql`) antes de confiar nela — a ausência da linha `CONSTRAINT` é a prova. Unicidade **insensível a caixa/espaço** não é expressável por essa anotação em nenhuma das formas: exige coluna normalizada persistida ou guard de service (é o caso de `Systems.name`, guardado em `srv/service.js` com `system_name_taken`, com a janela TOCTOU documentada no próprio comentário).

### 2.9 Erro 5xx tipado chega ao cliente higienizado em produção

- **Sintoma:** em produção, o cliente recebe `{"error":{"code":"503","message":"Service Unavailable"}}` (ou `500`/`Internal Server Error`, `502`/`Bad Gateway`) no lugar do código e da mensagem que o handler lançou; o log do app mostra o erro tipado inteiro (`503 - Error: <mensagem> { code: '<codigo>', status: 503 }`), e a suíte fica verde — ela roda fora de produção, e o teste que chama o serviço em processo (`tx.send`) nem passa pelo adaptador HTTP.
- **Causa:** o adaptador HTTP do CAP (`sanitized` em `@sap/cds/lib/srv/protocols/http.js`, chamado pelo middleware final `lib/srv/middlewares/errors.js`) troca, com `NODE_ENV=production` ou `CDS_ENV=prod`, todo erro de `status >= 500` pelo número do status e o texto do protocolo — proteção para não vazar detalhe interno. A regra é avaliada a cada resposta, e só o erro que declara `$sanitize = false` escapa. Medido no CAP 10.0.5 em 2026-10-08.
- **Regra prática:** 5xx cuja mensagem é escrita para o usuário — recusa deliberada, sem detalhe de infraestrutura — declara `$sanitize: false` no envelope da fábrica do erro, e o conversor para `Error` a carrega adiante (`req.reject` preserva o objeto que recebe). Falha interna continua higienizada: a mensagem dela leva detalhe de quem falhou. A prova é um pedido HTTP com `NODE_ENV=production` ligado em volta dele, mais um controle de que outro 5xx segue higienizado. Caso real: o desligamento de capacidade de IA (`aiCapabilityDisabled` em `srv/lib/errors.js`); o efeito no contrato está no [00_Contrato_de_Erro.md](../api/00_Contrato_de_Erro.md) §3.

## 3. Banco de dados e SQL

### 3.0 A caixa das colunas do SQL cru muda com o motor — sempre use alias quotado

- **Sintoma:** o mesmo `SELECT` funciona na suíte (sqlite) e devolve `undefined` em todos os campos no HANA — sem erro de SQL. O código segue adiante com valores fantasma (`kind: undefined`, `attempts: undefined`) e falha por um motivo falso.
- **Causa:** identificador **não quotado** é dobrado para MAIÚSCULAS pelo HANA no resultado (`kind` → `KIND`), enquanto o sqlite ecoa a caixa que você escreveu. A leitura `row.kind` acerta em dev e erra em produção; nenhum dos dois lança exceção. Ver também §3.1 (variante minúsculas do adaptador PG).
- **Regra prática:** em SQL cru, **toda coluna projetada leva alias quotado** — `SELECT kind AS "kind", attempts AS "attempts" …`. Cubra com teste estrutural que percorre os SELECTs da lib e falha se algum alias sumir (roda em sqlite e protege o HANA), e ponha uma **guarda de leitura** no consumidor: linha sem os campos esperados quebra alto, em vez de seguir com `undefined`. Caso real: F1 do PROMPT_CTX_JOB_ORCHESTRATION — o worker ficaria com job eterno na fila, invisível para a suíte local.

### 3.0a Processo próprio sem `cds.model` degrada TODO CQN a SQL genérico

- **Sintoma:** num processo que não passa pelo bootstrap do `cds-serve` (worker, script, job one-off), o CQN "funciona" — devolve linhas, sem erro — mas com as **chaves em MAIÚSCULAS** e `Boolean` como **1/0**. Uma leitura idiomática como `source.enabled` vira `undefined`; a guarda `if (!source.enabled)` dispara e o trabalho é pulado em silêncio, com o job fechando `COMPLETED` sem ter feito nada. Em sqlite o mesmo código passa 100%.
- **Causa:** `cds.connect.to('db')` **não** carrega o CSN. Sem `cds.model`, o CAP não expande a projeção da entidade nem aliasa as colunas — sai `SELECT *` sem aspas, e aí vale a §3.0 (HANA dobra para maiúsculas). O defeito é invisível em dev porque o sqlite ecoa a caixa pedida mesmo sem modelo.
- **Regra prática:** todo processo próprio carrega o modelo **antes** de conectar — `if (!cds.model) cds.model = await cds.load('*')` — e loga a contagem de entidades no boot (modelo vazio vira sintoma visível, não varredura inerte). Cubra com teste estrutural de **ordem** (`cds.load` antes de `cds.connect.to('db')`): o sintoma só existe no HANA, então nenhum teste local o reproduz. Caso real: F10 do PROMPT_CTX_INGESTAO — o worker da F4 marcava toda fonte como desabilitada em produção com a suíte inteira verde. *(A F3 escapou por acidente: usava só SQL cru com aliases quotados.)*

### 3.0b `req.subject` NÃO carrega o `where` de UPDATE/DELETE programático

- **Sintoma:** um guard de `before(['UPDATE','DELETE'])` que lê `SELECT.from(req.subject)` passa a recusar escrita **legítima** assim que a tabela ganha uma segunda linha — ou valida o estado da linha errada. Com uma linha só na entidade, tudo parece funcionar; o defeito aparece quando o cenário cresce.
- **Causa:** quando o alvo é endereçado por **chave** (`UPDATE(entity, id)`, o caminho do OData/UI), `req.subject` resolve exatamente aquela linha. Quando é endereçado por **where-clause** (`UPDATE(entity).where(...)` — comum em código e em teste), o `where` fica em `req.query.UPDATE.where` / `req.query.DELETE.where` e **não** entra no subject: `SELECT.from(req.subject)` devolve a **entidade inteira**.
- **Regra prática:** resolva o alvo por um helper único que combina as duas fontes — `SELECT.from(req.subject)` + `.where(req.query.UPDATE?.where ?? req.query.DELETE?.where)` quando houver — e cubra com teste que tenha **pelo menos duas linhas** na entidade (uma protegida e uma livre): com uma linha só, guard correto e guard furado passam igual. Medido em 2026-08-08 (CAP 10); caso real: F5 do PROMPT_CTX_CLASSIFY_NOTIFY — os guards de baseline e de cadência da F2 nasceram com o furo e ninguém viu, porque os testes usavam uma linha por cenário.

### 3.1 SQL cru devolve colunas em minúsculas

- **Sintoma:** `r.ID` é `undefined` ao consumir linhas vindas de SQL cru; um `UPDATE ... WHERE ID = ANY(...)` afeta 0 linhas; registros ficam presos em estado intermediário aos milhares, sem nenhum erro.
- **Causa:** o PostgreSQL dobra identificadores não-quotados para **minúsculas** — `SELECT *` e `RETURNING *` devolvem a coluna como `id`, nunca `ID`. O mapeamento camelCase do CDS vale **somente** para CDS QL, não para o que passa por `db.run` cru.
- **Regra prática:** consuma linhas de SQL cru pela chave minúscula, ou normalize na fronteira (padrão defensivo `row.id ?? row.ID` de forma aditiva). Stubs de teste devem **emular o lowercasing** do driver — senão o teste passa e a produção quebra (item 6.3).

### 3.1a `LargeString` volta como **Buffer** no HANA (e como string no sqlite)

- **Sintoma:** todo job de um kind falha em produção com "campo do payload ausente", enquanto a suíte inteira passa verde. Vale para qualquer coluna `LargeString`/NCLOB — `Jobs.payload`, `MatrixVersions.snapshotRules`, `NotificationTemplates.html`, `Events.normalized`.
- **Causa:** o driver do HANA entrega LOB como `Buffer`; o sqlite da suíte entrega `string`. `JSON.parse(buffer)` até funciona (o `ToString` implícito resolve), mas qualquer atalho do tipo `if (typeof x === 'object') return x;` **devolve o Buffer cru** — `Buffer` é `typeof 'object'`. Medido em runtime (us10-001, 2026-08-09): o executor `EXPORT` morria com `payload sem 'extraction'` no primeiro job real, sem um único teste local acusar.
- **Regra prática:** trate `Buffer.isBuffer(x)` **antes** de qualquer checagem de `typeof === 'object'`, convertendo com `x.toString('utf8')`. E quando um caso de teste depende do TIPO que o banco devolve, injete o tipo do HANA à mão (`Buffer.from(String(valor), 'utf8')`) — é a única forma de o sqlite provar o caminho de produção (mesma lição do item 3.1 com o lowercasing).

### 3.1b `LargeString` não pode ser COMPARADO no HANA — nada de `WHERE lob = ?`

- **Sintoma:** um `UPDATE ... WHERE <coluna LargeString> = <valor lido>` (o padrão do compare-and-swap otimista) passa verde na suíte inteira e estoura em produção com `general error: = Cannot compare NCLOB and NCLOB`. Medido no DEV em 2026-08-21, no merge do conjunto de distintos de `AggregateStates.distinctJson`.
- **Causa:** `LargeString` vira NCLOB no HANA, e NCLOB **não é comparável** em predicado — nem com outro NCLOB, nem com literal. O sqlite da suíte compara texto sem reclamar, então o defeito é invisível localmente. `IS NULL` continua válido (não é comparação), o que torna a armadilha pior: a **primeira** escrita da linha funciona e só a segunda quebra.
- **Regra prática:** compare-and-swap sobre conteúdo de LOB usa um **token comparável** na mesma linha — um inteiro que todo escritor mova (contador, versão), nunca o próprio LOB. Vale para qualquer predicado: filtrar, deduplicar ou ordenar por coluna `LargeString` é erro de banco esperando o primeiro dado real. Caso concreto no repo: `srv/lib/classifier.js` faz CAS do conjunto de distintos com `WHERE ... count = <lido>`, com o motivo escrito no ponto do código.

### 3.1c `UPDATE.set({ campo: undefined })` grava **NULL** — não ignora o campo

- **Sintoma:** um `UPDATE` que monta o `set` a partir de um objeto parcial zera colunas que ninguém pretendia tocar. Aparece como "o revert limpou os campos do outro modo" ou "o patch apagou dado que não estava no payload".
- **Causa:** o `set` do CQN trata `undefined` como valor a gravar, não como ausência. Medido em 2026-08-23 no `revertRule`: `set({ value: undefined })` deixou a coluna `NULL`.
- **Regra prática:** decida explicitamente por campo — ou monte o `set` só com o que vai mudar, ou escreva `null` de propósito quando limpar for a intenção. Onde existe um invariante de "um modo por linha" (ADR-0033), o UPDATE tem de gravar o modo novo **e** zerar o oposto no MESMO comando; contar com o `undefined` para "não mexer" deixa os dois modos na linha.

### 3.1d NULL **participa** de UNIQUE composta no HANA — "a coluna é nula, logo a linha não disputa a chave" é premissa do sqlite

- **Sintoma:** um INSERT quebra em produção com violação de unicidade e o serviço devolve **409 de concorrência sem que haja concorrência**: um único usuário, sozinho, repetindo a mesma operação — a segunda vez falha, e o texto do erro manda tentar de novo. A suíte inteira passa verde, porque nela as duas linhas coexistem. Agrava quando a operação é **paga antes de a transação reverter** (geração de IA, chamada a API externa): cada retentativa compra de novo o que será descartado.
- **Causa:** o HANA trata NULL como VALOR dentro de uma UNIQUE **composta** — duas linhas com a mesma tupla e o mesmo nulo são duplicata. Evidência literal medida no container do DEV (2026-09-07): `code 301 ... unique constraint violated: Table(<TABELA>), Index(<TABELA>_<CHAVE>) ... value=';11,chat-scoped;2,v1;64,7d0ef26055…'` — o `;` inicial é a coluna nula ocupando a sua posição na chave, ao lado dos demais valores. O sqlite da suíte trata NULL como distinto e deixa as duas linhas passarem, então a premissa "esta família de linhas tem a coluna nula e por isso está isenta" nasce verde e só quebra onde há dado e HANA. O defeito costuma ficar **latente**: enquanto alguma outra coluna da chave variar sozinha (um hash que carrega o relógio, um contador), a colisão não acontece — ela aparece no dia em que essa coluna vira determinística, e aí parece regressão de quem mexeu por último. O que se mediu foi a chave **composta**; chave de UMA coluna é outro caso e exige a sua própria medição — não conclua nenhum dos dois sentidos por analogia.
- **Regra prática:** **toda premissa sobre semântica de NULL em constraint se mede no HANA**, nunca no sqlite da suíte — verde local não é evidência (mesma família dos itens 3.1a e 3.1b: verde no dialeto de teste, quebrado só em produção). Linha que precisa ficar **fora** de uma chave única recebe um valor único por construção (o próprio ID da linha) numa coluna discriminadora de regime; ausência de valor não isenta ninguém. E quando a chave já vigora em containers com dado, a coluna nova **entra na chave** em vez de substituir uma existente: acrescentar coluna só enfraquece a unicidade, então o índice do upgrade sobe em qualquer assinante sem inspeção de dado de tenant, enquanto trocar coluna produz chave incomparável com a atual e pode quebrar o deploy no upgrade (item 4.12, o outro lado desta moeda). No dublê de banco da suíte, faça o nulo participar da chave composta — enquanto o dublê pular as linhas com coluna nula, nenhum caso de teste consegue reprovar a regressão.

### 3.2 Contrato de retorno de `db.run` para DML: `{changes}`, e as rows são descartadas

- **Sintoma:** `INSERT ... RETURNING id` via `db.run` nunca devolve o id; `r.rowCount` de UPDATE/DELETE cru é sempre `undefined`; guardas baseadas em "linhas afetadas" nunca disparam.
- **Causa:** o `@cap-js/db-service` só roteia para "consulta com resultado" o SQL que começa com `SELECT|WITH|CALL`; todo o resto cai no caminho de execução, que no adapter Postgres retorna `{ changes: rowCount }` e **descarta as rows — mesmo com RETURNING**. (Detalhe traiçoeiro: `WITH ... UPDATE ... RETURNING` devolve rows, porque começa com WITH.)
- **Regra prática:** para contagem de afetados use o compat `typeof r === 'number' ? r : (r?.changes ?? r?.rowCount ?? 0)`. Para "INSERT-or-fetch", use `ON CONFLICT DO NOTHING` (sem RETURNING) seguido de `SELECT` do id real. Nunca dependa de RETURNING em DML cru via `db.run`.

### 3.3 Array como primeiro bind vira execução em lote (batch)

- **Sintoma:** erro `bind message supplies N parameters, but prepared statement requires 1` — ou a query executa N vezes sem você pedir.
- **Causa:** `db.run(sql, [array])` com um array na primeira posição é interpretado como **batch** (executemany): cada elemento vira o conjunto de parâmetros de uma execução separada.
- **Regra prática:** com `= ANY($n)`, garanta um **escalar** como primeiro parâmetro (`[escalar, array]`); ou use subquery `IN (SELECT ...)`; ou expanda `IN ($1,$2,...)` com o array achatado.

### 3.4 Lacuna na numeração de placeholders

- **Sintoma:** `could not determine data type of parameter $3`, mesmo com a quantidade certa de binds.
- **Causa:** a numeração dos placeholders tem lacuna (`$1, $2, $4`). Uma checagem do tipo `max === nBinds` não detecta o problema.
- **Regra prática:** valide que o conjunto de `$n` usados na query é exatamente a sequência `1..max`, sem buracos.

### 3.5 Fallback de contagem mascara UPDATE de 0 linhas

- **Sintoma:** um processamento em lote reporta "N de N processados" indefinidamente, mas os dados nunca mudam de estado.
- **Causa:** um helper de contagem com fallback (`extractRowCount(result, ids.length)`) reporta **sucesso total** quando não sabe interpretar o retorno do driver — um UPDATE que afetou 0 linhas (por causa dos itens 3.1/3.2, tipicamente) vira "sucesso de N".
- **Regra prática:** contagem de afetados vem do driver ou é **erro explícito**. Fallback com o tamanho do lote é proibido: mascara defeitos por meses. Logue e trate divergência entre esperado e afetado (`stale-finish`) como falha.

### 3.6 Advisory lock de sessão vaza entre conexões do pool

- **Sintoma:** exclusão mútua intermitentemente furada; unlock retornando `false`; dois processos dentro da mesma seção crítica.
- **Causa:** advisory lock de **sessão** adquirido através de um pool de conexões vaza — a conexão que fez o lock volta ao pool, e o unlock pode sair por **outra** conexão.
- **Regra prática:** use lock **transacional** (`pg_try_advisory_xact_lock`) numa transação dedicada que dura exatamente a seção crítica. Nunca lock de sessão através de pool.

### 3.7 DDL sob carga e DELETE em massa sem índice de apoio

- **Sintoma:** `CREATE INDEX`/`ALTER` pendura e, atrás dele, todos os escritores enfileiram; expurgos/DELETEs em massa levam dezenas de segundos.
- **Causa:** DDL espera lock exclusivo e forma fila na frente de transações longas; DELETE com predicado sem índice de apoio faz seq scan da tabela inteira a cada chamada.
- **Regra prática:** DDL em tabela quente roda com `SET lock_timeout` curto + retry. Meça expurgos com `EXPLAIN ANALYZE` e crie índice de apoio para as colunas do predicado antes de ligar rotinas periódicas de limpeza.

## 4. Deploy e operação em Cloud Foundry/BTP

### 4.1 Backend roda de `gen/srv` buildado — `cf restage` não pega edição em `srv/`

- **Sintoma:** correção feita em `srv/` não aparece no ambiente; o app continua exibindo o comportamento (ou a mensagem de erro) da versão antiga, mesmo após `cf restage`.
- **Causa:** os módulos do `mta.yaml` deployam de `gen/srv` — artefato do `cds build --production`, gitignored — e não de `srv/`. Um `cf restage` reusa o droplet com o `gen/` velho.
- **Regra prática:** edição em `srv/` só tem efeito após rebuild + deploy: `rm -rf gen mta_archives`, `mbt build`, `cf deploy mta_archives/*.mtar` (em Windows, prefira os scripts npm equivalentes). Em suspeita de defasagem, compare o fonte em `srv/` com a cópia dentro de `gen/srv/` **antes** de depurar "o bug que já foi corrigido". Paralelo no front-end: item 5.1.

### 4.2 Redeploy rotaciona credenciais de serviço e derruba túneis

- **Sintoma:** scripts e túneis que funcionavam quebram logo após um deploy — autenticação recusada no banco, sessão SSH morta.
- **Causa:** o deploy **rebinda** os serviços do módulo: credenciais de binding (usuário/senha do banco, chaves) rotacionam, e o restart do app derruba túneis e sessões abertas.
- **Regra prática:** nunca persista credenciais de binding entre deploys. Após cada deploy: re-extraia as credenciais (`cf env <app>`) e reabra os túneis. Scripts de diagnóstico leem as credenciais na hora — e apagam qualquer arquivo temporário de credenciais ao terminar (é senha em texto plano).

### 4.3 Módulo novo sem binding falha em loop

- **Sintoma:** um módulo novo (ou recém-separado de outro) falha repetidamente em runtime — "Failed to load destination", serviço não encontrado — enquanto os módulos irmãos funcionam com o mesmo código.
- **Causa:** o módulo consome um serviço (destination, connectivity, banco) que não foi declarado nos `requires` **dele** no `mta.yaml`. Bindings não são herdados entre módulos.
- **Regra prática:** ao criar ou clonar um módulo, revise os `requires` um a um contra o que o código realmente consome. Após o deploy, valide com `cf env <app>` que todos os serviços esperados aparecem em `VCAP_SERVICES`. Correção imediata sem redeploy: `cf bind-service` + restage — e corrija o `mta.yaml` na sequência.

### 4.4 Plano de serviço BTP indisponível na sua região

- **Sintoma:** o entitlement existe, mas o binding é rejeitado pelo broker; ou, com o plano alternativo, os endpoints que a biblioteca usa retornam 404.
- **Causa:** alguns planos de serviço BTP só estão habilitados em regiões centrais (por exemplo EU10/US10); o plano alternativo bindable pode expor uma **API diferente** da que o plugin/biblioteca espera.
- **Regra prática:** valide a disponibilidade do plano **na região alvo** antes de arquitetar em cima dele. Se adotar plano alternativo, confira se o contrato de API é o mesmo que a biblioteca consome — pode exigir implementação custom ou pedido de enablement à SAP (canal comercial). Variante do sintoma: `Service plan X not found` no `cf deploy` com a região certa = **entitlement não atribuído ao subaccount** (cockpit → Entitlements → Add Service Plans) — `cf marketplace` mostra o que o subaccount realmente enxerga (caso real: F11 — `hana`/hdi-shared e `saas-registry`/application são tiles separados que não vêm com o `hana-cloud`).

### 4.7 A task hana do `cds build` alimenta DOIS destinos — deployer estático e resources do sidecar

- **Sintoma:** com multitenancy mtxs, o container do TENANT nasce com o modelo errado (tabelas de outro modelo, views de serviço ausentes → 500 `invalid table name` no OData), embora `gen/<pasta>` do deployer esteja correto.
- **Causa:** o build `mtx-sidecar` empacota como `resources.tgz` (o modelo que o sidecar deploya POR TENANT) a saída da task `hana` do projeto. Trocar a task `db→hana` por outro `src` (por exemplo um modelo de plataforma) troca também, silenciosamente, o que os tenants recebem.
- **Regra prática:** com dois modelos (tenant × plataforma), declare DUAS tasks hana — a do modelo de **tenant primeiro** (`src: db`, sem `dest`) e a da plataforma com `dest` próprio — e valide o pacote do sidecar por **NOMES de arquivo**: `tar -tzf gen/mtx/sidecar/_main/resources.tgz` deve listar o modelo de tenant e zero artefatos de plataforma (grep por conteúdo é inerte: os DDLs usam nomes underscored). Caso real: F16 do PROMPT_CTX_SAAS_MTXS.

### 4.8 Callback ao SaaS registry antes da resposta do próprio callback HTTP = 500

- **Sintoma:** unsubscribe (ou subscribe) assíncrono falha no cockpit ("Couldn't unsubscribe… open a support case"), com o saas-manager devolvendo 500 ao callback de resultado, apesar de toda a lógica local ter executado.
- **Causa:** o saas-manager só registra a operação assíncrona ao receber o 2xx do callback HTTP original; um handler custom que executa o trabalho inline e envia `_sendCallback` **antes de responder** entrega o resultado de uma operação que ainda não existe. O fluxo default do mtxs não sofre disso porque enfileira job e o callback sai muito depois da resposta.
- **Regra prática:** em override de handler do `SaasProvisioningService`, o callback de resultado sai **depois** da resposta (`setTimeout` de alguns segundos — o timer herda o AsyncLocalStorage, então `cds.context.http` continua visível). Falha local: **propague sem callback** — o não-2xx da resposta já sinaliza ao registry, que re-tenta. Caso real: F17 do PROMPT_CTX_SAAS_MTXS.

### 4.9 Additional Properties de Destination não estão onde o objeto do SDK parece dizer

- **Sintoma:** a destination está correta no cockpit (a propriedade customizada aparece no export JSON), mas o código a lê como `undefined` e recusa a configuração — o erro tipado acusa o operador de um defeito que é do produto.
- **Causa:** `getDestination` (`@sap-cloud-sdk/connectivity`) devolve um objeto com os campos **conhecidos** mapeados na raiz (`url`, `authentication`, `clientId`, `tokenServiceUrl`…). As Additional Properties ficam no payload cru, em **`originalProperties.destinationConfiguration`**, ao lado de `Name`/`Type`/`URL`/`ProxyType`. O primeiro nível de `originalProperties` tem só `owner`, `destinationConfiguration` e `authTokens` — ler dali (ou da raiz) devolve `undefined` sem erro.
- **Regra prática:** leia as Additional Properties de `originalProperties.destinationConfiguration` (mantendo fallbacks por defesa) e **modele a fixture do teste no shape real** — fixture "plana" com a propriedade na raiz passa verde e esconde o defeito. Medido em runtime com o SDK 4.8.0 (2026-08-08); caso real: F11 do PROMPT_CTX_INGESTAO.

### 4.10 `getDestination` é AGREGADOR: `iss` e `selectionStrategy` só governam o último degrau

- **Sintoma:** o código passa `iss` do assinante (e até `selectionStrategy`), a suíte está verde, e mesmo assim **dois tenants diferentes recebem a MESMA destination do provider** — sem nenhuma chamada ao Destination Service.
- **Causa (duas camadas, ambas medidas no SDK 4.8.0):**
  1. `getDestination` tenta quatro fontes em ordem (`dist/scp-cf/destination/destination-accessor.js:71-76`): env var `destinations` → registro de `registerDestination` → **service bindings do próprio app** → Destination Service. As três primeiras casam **só por nome** e ignoram `iss`/`selectionStrategy`.
  2. Mesmo chegando à quarta, o default de `selectionStrategy` é `subscriberFirst` = `findDestination(subscriber) || findDestination(provider)` (`destination-selection-strategies.js:36-40`); e se o token de subscriber falhar, o SDK apenas faz `logger.warn` (`get-subscriber-token.js:41-45`), `isSubscriberNeeded()` vira false e a busca acontece **só no provider**.
- **Regra prática:** para recurso **do tenant**, chame `getDestinationFromDestinationService` (export público, mesmo contrato `null`) com `selectionStrategy: alwaysSubscriber` — a ausência vira erro tipado em vez de leitura silenciosa do provider; para recurso **central**, `alwaysProvider` explícito. E o teste tem de existir **sem stub do lookup**: um `_setLookup` global substitui o agregador inteiro e passa verde por cima dos três degraus. Caso real: F3 do PROMPT_CTX_CORRECAO_ARQUITETURA (2026-08-08).

### 4.11 Ler destination de SUBSCRIBER exige o Destination Service como dependência da assinatura

- **Sintoma:** com `iss` e `alwaysSubscriber` corretos, **toda** destination do assinante resolve `null`; no log, `Failed to fetch subscriber service token for destination`.
- **Causa:** a instância do Destination Service vive na subaccount do provider e **não tem cliente OAuth na do assinante** enquanto não for declarada em `getDependencies`. Teste que separa a hipótese em dois: `client_credentials` contra `https://<subdomain-do-consumer>.<uaadomain>/oauth/token` com as credenciais do **XSUAA do app** → `200` (a assinatura está sã), com as do **destination** → `401 invalid_client` (é a dependência que falta).
- **Regra prática (CAP/cds-mtxs):** ligar a instância do destination **ao módulo do sidecar** e ativar o kind pronto `"destinations": true` em `cds.requires` — ele traz `vcap.label: destination` + `subscriptionDependency: "xsappname"` (no binding do destination o `xsappname` está na **raiz**, não em `.uaa`). Valide offline com `cds env get requires.destinations --profile production` (precisa vir `credentials.xsappname` preenchido). Depois do deploy, **a assinatura de cada tenant JÁ EXISTENTE precisa ser atualizada** — o SaaS registry congela a lista no ato da assinatura e só a relê nesse comando (cockpit do provider: *Services* → *Instances and Subscriptions* → instância `saas-registry` do plano `application` → *View Dashboard* → atualizar dependências, individual ou em massa — exige a role *Subscription Management Dashboard Administrator*; ou `PATCH {saas_registry_url}/saas-manager/v1/application/tenants/{tenantId}/subscriptions`). Assinante novo já nasce com a lista corrente; deploy comum não precisa disso — só mudança na LISTA de dependências. Caso real: F2 do PROMPT_CTX_CORRECAO_ARQUITETURA (2026-08-08).

### 4.5 Diga o ambiente pelo `cf target`, não pelo título do documento

- **Sintoma:** "correção validada em produção" que nunca tocou produção; janela de manutenção calculada para o ambiente errado.
- **Causa:** documento ou manual chamando de "produção" um procedimento cujo target real é org/space de desenvolvimento.
- **Regra prática:** antes de afirmar o ambiente em qualquer diagnóstico ou documento, rode `cf target` e nomeie org/space reais. O ambiente é o que o target diz, não o que o título do manual diz.

### 4.6 A saída de `cf env` não é JSON puro

- **Sintoma:** parser de credenciais quebra ao ler a saída de `cf env`.
- **Causa:** o `cf env` imprime `VCAP_SERVICES: {` sem aspas na raiz — o todo não é JSON válido.
- **Regra prática:** extraia o bloco por casamento de chaves (brace-match) ou use `cf curl`/plugin `copyenv`; não jogue a saída inteira num `JSON.parse`.

### 4.12 Coluna de CHAVE nova não entra em tabela com linhas (HDI)

- **Sintoma:** o upgrade da frota falha com `com.sap.hana.di.table: "<TABELA>": could not migrate the database object` e, logo abaixo, `Database error 287: cannot insert NULL or update to NULL: <COLUNA>`. A suíte local (sqlite, banco recriado a cada execução) passa verde — o defeito só existe onde há dado.
- **Causa:** acrescentar um campo `key` a uma entidade existente vira uma coluna `NOT NULL` sem default; o HDI tenta migrar a tabela e as linhas antigas não têm valor para ela. Não é erro de modelagem: é o custo de mudar chave primária com dado gravado.
- **Regra prática:** decida ANTES do deploy em que categoria a tabela cai. **Estado regenerável** (janelas de cooldown, caches, marcadores que o próximo ciclo refaz): esvazie a tabela no container do tenant e repita o deploy — foi o caso de `CooldownStates` ao ganhar `matrix` na chave (2026-08-09). **Dado de negócio**: a coluna precisa nascer opcional, ser preenchida por migração de dados e só então virar chave — nunca "esvaziar e seguir". Em qualquer dos dois, o passo entra no PROMPT como etapa explícita: o `cf deploy` sozinho não avisa antes de falhar.
- **Ressalva (2026-09-16):** "estado regenerável" **não** quer dizer "estado que se limpa sozinho". `SuppressionStates` é regenerável no mesmo sentido de `CooldownStates` — a próxima detecção o reconstrói —, mas acumula uma linha por **combinação de valores** em vez de uma por regra, e por isso precisou de varredura própria na retenção (`unit: 'expiry'`, corte no vencimento que a própria linha carrega). Ao criar estado novo, pergunte as duas coisas: *pode ser esvaziado num deploy?* e *o que limita a cardinalidade dele em regime?* — a primeira decide a migração, a segunda decide se ele entra em `RETENTION_OWNED`.

### 4.13 Renomear recurso de plataforma é **in place**, não `delete` + `create`

- **Sintoma:** a equipe conclui que trocar o nome de uma instância/app exige recriar tudo — e o plano vira `undeploy --delete-services` + re-provisionamento + re-assinatura, com perda de role collections, containers de tenant órfãos e risco de quota. O custo imaginado congela a nomenclatura por meses.
- **Causa:** a premissa de que "para o MTA, nome de recurso é identidade". Falso: `cf rename-service` e `cf rename` trocam o nome preservando o GUID, e o **deploy service rastreia por GUID/label** — medido em 2026-08-09 renomeando uma instância e conferindo que `cf mta <id>` seguiu listando-a sob o nome novo, ainda bindada. A frota inteira (6 instâncias + 4 apps) foi renomeada assim, com `cf deploy` normal em seguida, sem recriar nada.
- **Regra prática:** renomeie in place, depois sincronize o descriptor e faça um `cf deploy` comum. A ordem importa — e quatro coisas precisam de atenção:
  1. **Bindings resolvidos por NOME quebram em silêncio.** Aqui são `package.json` e `mtx/sidecar/package.json` (`cds.requires.platform-db.vcap.name`). Sem atualizá-los no mesmo deploy, o sidecar sobe, loga um `warn` e **desliga grace, hooks e purge-sweep** sem falhar. O sinal de que deu certo é a linha `hooks de ciclo de vida registrados` no log — procure-a sempre.
  2. **O `ID:` do `mta.yaml` NÃO se renomeia.** Não é recurso CF: é a identidade do deployment. Mantê-lo é o que faz o deploy seguinte ser um *update*; alterá-lo cria um deployment novo e deixa a frota atual órfã.
  3. **Nem todo broker aceita.** O `hana-cloud` recusa: `Renaming or Updating instance name is not allowed` — e a tentativa deixa a instância com `last operation = update failed`, o que confunde quem usa esse campo como semáforo de outra operação.
  4. **`xsappname` é imutável no XSUAA.** Trocá-lo é a única parte que realmente exige recriar a instância, com reconstrução das role collections — decida esse eixo à parte do rename.
- **Referências cruzadas:** o inverso também vale — recursos `org.cloudfoundry.existing-service` não são tocados por `--delete-services` nem aparecem em `cf mta` (por desenho, [ADR-0008](../architecture/adr/ADR-0008-isolamento-object-store-por-prefixo.md)).

### 4.14 Build que falha + `.mtar` antigo no disco = deploy verde com código velho

- **Sintoma:** `cf deploy` termina com sucesso, os apps sobem, e o comportamento em runtime continua o de antes da correção. O `grep` no droplet mostra o código **antigo** — enquanto a fonte local tem o novo.
- **Causa:** duas coisas se somam. (1) `mta_archives/*.mtar` é um artefato **persistente**: se `mbt build` falhar, o arquivo da build anterior continua lá, e `cf deploy` o aceita sem reclamar — não existe checagem de frescor. (2) Encadear `mbt build | tail -N && cf deploy` **mascara o exit status**: em pipeline, `$?` é o do último comando (`tail`, sempre 0), então o `&&` dispara mesmo com o build quebrado. Medido em 2026-08-21: `pre_build` falhou por `node_modules` corrompido (`@sap/cds-mtxs` sem `package.json`, erro `Required CDS models [@sap/cds-mtxs/srv/bootstrap] cannot be resolved`) e o deploy seguinte publicou o mtar da build anterior — verde ponta a ponta.
- **Regra prática:** guarde o exit status do build **antes** de qualquer pipe (`mbt build > log 2>&1; MBT=$?`) e só deploie com `MBT = 0`. Depois do deploy, **prove no droplet** que o binário é o esperado (`cf ssh <app> -c "grep -c '<marcador da correção>' /home/vcap/app/srv/<arquivo>"`) — a mesma disciplina do item 4.1, agora valendo para o `.mtar`. Se o `pre_build` falhar, suspeite de `node_modules` incompleto antes de suspeitar do código: `npm install` e refaça (ver §7.3 sobre `node_modules` em pasta sincronizada em nuvem).

### 4.14b `dist/` construído no MEIO de uma entrega mistura view nova com controller velho — e é pior que um `dist/` defasado

- **Sintoma:** o app deployado fica **pior do que antes** da entrega. Caso medido (2026-09-06): um build disparado enquanto a entrega estava pela metade congelou a `Copilot.view.xml` NOVA (cards de sugestão, com `text="{ui>title}"`) junto do controller VELHO (`_sugestoes()` devolvendo só `{text}`), do `i18n` sem as chaves novas e do CSS sem as classes. Resultado na tela: sete cards com as duas linhas em branco, o cabeçalho imprimindo literalmente a chave `suggestionsTitle` (ResourceBundle devolve a própria chave quando ela falta) e o clique escrevendo `suggestion.inventory` no campo de pergunta. Antes da entrega, o mesmo estado vazio mostrava chips com texto.
- **Causa:** `tools/check-dist.js` compara **mtimes** — ele responde "o `dist/` é mais novo que o `webapp/`?", que é uma pergunta sobre RECÊNCIA, não sobre COERÊNCIA. Um `dist/` gerado no meio da edição passa nesse teste e continua misturando gerações de arquivos diferentes. Com duas sessões trabalhando no mesmo repositório, a janela para isso acontecer deixa de ser teórica.
- **Regra prática:** depois de rebuildar, confira **conteúdo**, não data: para cada frente da entrega, um `grep` de um marcador dela dentro de `dist/Component-preload.js`, do `dist/i18n/*.properties` e do `dist/css/*.css` — os três, porque o `ui5 build` os empacota por caminhos distintos e é exatamente aí que a mistura aparece. Lembre que o minificador renomeia identificadores: `Api.read(sJobPath)` vira `r.read(i)`, então marque por string literal (uma URL, uma chave de i18n, um nome de classe CSS) ou confira no `-dbg`. E se outra sessão puder estar buildando, meça o estado do `webapp/` imediatamente antes do build e de novo depois.
- **Corolário para quem roda MUTAÇÃO no `webapp/`:** como o portão olha data, desfazer a mutação **restaurando o conteúdo** não basta — o arquivo revertido fica mais novo que o `dist/` e o `check-dist` reprova sem existir diferença de código nenhuma. Medido em 2026-09-11 no `ctx-onboarding`: `touch` no `Wizard.controller.js` → `[check-dist] FALHA — ctx-onboarding: dist/ DEFASADO`; `touch -d` com o mtime original → `[check-dist] OK`, com o mesmo `sha256`. Reverta preservando o mtime (guarde-o com `stat -c %y` antes de mutar) ou rebuilde o `dist/` depois de terminar a bateria.

### 4.15b `npm run build` pega o `mbt` de `node_modules` — e é o caminho do BINÁRIO que quebra, não o do repositório

- **Sintoma:** `mbt build` roda direto e funciona; `npm run build` falha em 1 segundo com `/usr/bin/sh: line 1: C:/Users/…/OneDrive - MAV SoluÃ§Ãµes/…/mbt.exe: No such file or directory` e `make: *** [pre_validate] Error 127` — o mesmo modo falho que o §4.15 dá como superado, no mesmo repositório e com a mesma versão do `mbt`.
- **Causa:** o npm põe `node_modules/.bin` na frente do PATH, então `mbt` resolve para o binário LOCAL do projeto — que mora sob o caminho acentuado. O `mbt` gera um Makefile com o caminho do **próprio executável**, e é esse caminho que o `make` do MSYS não abre. O `mbt` global vive em `AppData/Roaming/npm` (ASCII) e passa. Ou seja: o que decide não é onde está o repositório, é **onde está o binário** — as duas instalações eram a mesma versão 1.2.47.
- **Regra prática:** para buildar MTA neste ambiente, chame `mbt build -p=cf` **direto** (o do PATH), como o runbook manda; `npm run build` serve para o build por app (`ui5 build`), não para o MTA. Diagnóstico em 5 segundos: `which mbt` × `ls node_modules/.bin/mbt` — se o erro cita um caminho com acento, é o binário local.
- **Modo falho vizinho, fácil de confundir:** o timeout de 10 min por módulo do `mbt` conta tempo de **relógio**. Uma máquina que hiberna no meio do build acorda com `the build timed out after 10m0s` num módulo que estava saudável (medido: build iniciado 03:16, erro 11:57). Antes de culpar o módulo, confira o intervalo entre o carimbo do `Makefile_*.mta` e o do erro — se não bate com a duração real, foi suspensão.

### 4.15 `mbt build` em caminho com acento: o que decide é o caminho do BINÁRIO — a junção ASCII é dívida

> **O binário GLOBAL builda direto no caminho acentuado.** Medido em 2026-09-06 e reconfirmado em 2026-09-08 no `mav-context-engine-shell`: `C:\Users\<u>\AppData\Roaming\npm\mbt.cmd` (`mbt 1.2.47` + `GNU Make 4.4.1`) com o repositório em `…\OneDrive - MAV Soluções\…` → `EXIT=0`, `.mtar` íntegro, **sem junção nenhuma**. As junções `C:\mavctxbuild`, `C:\mavctxbe` e `C:\mavengbuild` foram removidas e **não devem ser recriadas**.

- **Sintoma (quando aparece):** morte em ~1 segundo no `pre_validate`, com `process_begin: CreateProcess(NULL, "C:/Users/…/OneDrive - MAV Soluções/…/mbt.exe" …) failed` e, no fallback, `/usr/bin/sh: line 1: C:/Users/…/OneDrive - MAV SoluÃ§Ãµes/…: No such file or directory`; termina em `make: *** [pre_validate] Error 127` ou `Error 2` (`e=2`).
- **Causa:** o `mbt` escreve no `Makefile` gerado o caminho absoluto do **próprio executável**, em UTF-8; o `make` do MSYS (ANSI) reinterpreta esses bytes ao montar a linha de comando, e `Soluções` vira `SoluÃ§Ãµes`. Logo, **o que quebra é o caminho do binário, não o do repositório** — o detalhe que a §4.15b isola.
- **Regra prática:** chame o `mbt` **do PATH** (`mbt build -p=cf`), que resolve para `AppData/Roaming/npm` — ASCII. Confirme em 5 segundos com `where mbt` / `(Get-Command mbt).Source`.
- **O que NÃO serve, e por quê** — resolvem para um `mbt` de `node_modules/.bin`, sob o caminho acentuado: `npx mbt`, `& ".\node_modules\mbt\unpacked_bin\mbt.exe"` e — **enquanto o `mbt` for devDependency do projeto** — `npm run build`, porque o npm põe `node_modules/.bin` na frente do PATH. Medido em 2026-09-07: os três falharam no mesmo `Error 127`/`e=2`, no mesmo repositório em que o binário global passava. **Não são o mesmo comando com sintaxe diferente — são binários diferentes.**
- **A causa foi ARRANCADA no `mav-context-engine-shell` (2026-09-08), e é o molde para os outros repos:** o `mbt` deixou de ser devDependency (`npm uninstall mbt`), então `mbt` ali significa só o global; e `tools/check-mbt.js` entrou como **primeiro elo** do `npm run build` (`node tools/check-mbt.js && mbt build && node tools/check-dist.js`) — ele varre o PATH na ordem, pega o PRIMEIRO `mbt` e reprova se o caminho dele tiver caractere fora do ASCII, nomeando o arquivo e os caracteres. Com isso `npm run build` voltou a ser seguro naquele repo. **Enquanto um repositório não tiver essa guarda, a regra acima vale como está.**
- **O que também NÃO ajuda** (medido em 2026-09-07): trocar Git Bash por PowerShell, e rodar do **caminho curto 8.3** (`C:\Users\<u>\ONEDRI~1\…`). O `mbt` resolve o caminho canônico sozinho e o escreve acentuado no `Makefile` de qualquer jeito.
- **Armadilha de diagnóstico, e ela já custou uma reversão:** ver `npm run build` falhar e concluir que "a premissa caiu" — que o ferramental regrediu e a junção voltou a ser necessária. Em 2026-09-07 foi exatamente isso: três tentativas (`npm run build`, `npx mbt`, `mbt.exe` local), todas com o **binário local**, levaram a recriar uma junção e a reescrever esta seção como "intermitente". O binário global, que o runbook manda usar, nunca foi tentado — e passou de primeira quando foi. **Antes de declarar que uma premissa caiu, confira que você executou o comando que a premissa descreve.**
- **Regra histórica (só se o modo falho aparecer com o binário GLOBAL):** junção ASCII (`C:\<nome>` → repo) criada **de fora do repositório**, `mbt` chamado **direto** a partir dela, e removida no mesmo ato — `npx`/`npm run` não servem nem por dentro dela, porque fazem `realpath`. Para desfazer: `cmd /c rmdir C:\<nome>` **sem `/s`** — `Remove-Item -Recurse` segue a junção e apaga o **alvo**, isto é, o repositório de verdade. Junção criada de DENTRO do repo vira gitlink fantasma (submódulo `160000` que o GitHub não abre).
- **Armadilha na leitura do erro:** `make: *** Error 143` **não** é o acento — 143 é **SIGTERM (128+15)**, um `timeout` externo matando um build que ia bem (num caso medido, o `ctx-admin` já tinha compilado). O acento mata em ~1 s no `pre_validate`, com 127 ou 2.
- **Ortogonal ao acento, e sempre válido (§4.14):** capture o exit **antes de qualquer pipe** (`mbt build > log 2>&1; MBT=$?`), porque `.mtar` é artefato **persistente** — um build que falha deixa o pacote anterior no disco, pronto para um `cf deploy` verde publicando código velho. Confira o pacote por **conteúdo** antes de publicar (`unzip -p <mtar> …` até o `Component-preload.js` do app, procurando os símbolos que a entrega criou **e** os que ela removeu), nunca pela data.

### 4.18 Reusar coluna existente com significado NOVO não é mudança aditiva — quem já a lia continua lendo pelo significado velho

- **Sintoma:** uma entrega que só ACRESCENTA código quebra um guard a um módulo de distância. Caso medido (2026-09-01): `Sources.connectorType` era "declaração de fonte push"; uma guarda nova passou a gravá-la também em fonte **pull**, como vínculo. O guard de regime do service (`srv/service.js`) decidia "é push" pela **presença** da coluna no estado efetivo — e toda fonte pull já varrida virou **ineditável** (`connector_not_available` em qualquer PATCH). A suíte tinha o caso que pegava isso, e ele estava vermelho no meio de uma falha pré-existente conhecida, passando por ela.
- **Causa:** o custo de reusar uma coluna não está na escrita — está em **todo leitor que já existia**. `grep` do nome da coluna encontra os leitores; o que não se vê é que cada um deles carrega uma premissa sobre o que a presença do valor significa.
- **Regra prática:** antes de dar significado novo a coluna existente, **enumere os leitores** (`grep -rn "<coluna>" srv/ db/`) e, para cada um, escreva qual premissa ele faz sobre ela — é isso, não o diff, que diz se a mudança é aditiva. Discriminador da premissa: o teste tem de exercitar o **caminho de escrita depois** da mudança de estado (aqui: um PATCH na fonte **depois** da primeira varredura), porque é aí que o leitor antigo encontra o valor novo. E ao ler uma suíte vermelha com falha conhecida, **conte as falhas** antes de atribuí-las: uma falha nova se esconde atrás de uma velha.

### 4.17 Filtro de data de API externa pode recusar milissegundos — e o erro só aparece em runtime

- **Sintoma:** toda varredura de uma fonte falha com `400` e um código proprietário; no CF, `{"title":"CF-BadQueryParameter","code":10005,"detail":"Timestamps should be formatted as 'YYYY-MM-DDThh:mm:ssZ'"}`. A suíte fica verde: o formato só é exercido contra a API real.
- **Causa:** `Date#toISOString()` produz `YYYY-MM-DDThh:mm:ss.sssZ`, e APIs com parser estrito de RFC 3339 recusam a fração de segundo. Cada API tem a sua exigência: o CF quer **com `Z` e sem ms**; o Audit Log Retrieval da BTP quer **sem `Z` e sem ms**. Copiar o normalizador de um conector para outro erra em silêncio até o primeiro request.
- **Regra prática:** normalizador de tempo por conector, com o formato exigido no comentário e a MEDIÇÃO que o comprova; data inválida FALHA ALTO (janela errada em silêncio leria o período errado para sempre); e o caso de teste asserta a **URL inteira**, não só o caminho. Melhor ainda: um discriminador vivo na probe de contrato — a mesma chamada com `.000Z` tem de dar 400.

### 4.16 API que responde **200 com lista vazia** quando falta permissão — a falha de autorização vira "sistema quieto"

- **Sintoma:** a verificação de conexão passa (`ok: true`), a fonte fica habilitada e **nunca** ingere nada. Nenhum 401, nenhum 403, nenhum log de erro: só zero registro, execução após execução. Medido no Cloud Foundry em 2026-09-01 — a mesma janela de 7 dias devolvia `total_results: 0` para a credencial da fonte e **696** para um token com o papel de leitura.
- **Causa:** APIs de listagem com escopo por objeto (o `/v3/audit_events` do CF é o caso vivo) tratam "você não enxerga esta org" como **conjunto vazio**, não como acesso negado. E há uma segunda camada, mais traiçoeira: conceder o papel ao e-mail certo pode não bastar — o Cloud Controller e o UAA podem ter **dois shadow records para a mesma identidade** (mesmo `origin`, mesmo `username`, GUIDs diferentes), e o papel vai parar no registro que NÃO é o que o grant de senha autentica. O token continua válido, com `cloud_controller.read` no escopo, e vendo zero.
- **Segunda causa, mais comum que a primeira e medida em 2026-09-02: o token vem do LANDSCAPE ERRADO.** Numa destination `OAuth2Password`, `URL` e `tokenServiceURL` são campos independentes — e nada valida que apontam para o mesmo lugar. `https://api.cf.us10-001…` com `https://uaa.cf.us10…/oauth/token` (sem o `-001`) são **landscapes distintos**, com issuers distintos (confira em `/.well-known/openid-configuration` de cada um). O grant autentica no landscape A, e o token é apresentado à API do landscape B — que o **aceita** e responde `200`, mas onde o mesmo e-mail tem **outro GUID de usuário** e, portanto, **nenhum papel**. Sintomas colaterais que confundem: os papéis "somem" (estão na identidade do outro landscape), e `cf curl "/v3/users?guids=<user_id do token>"` devolve `total_results 0` — o que parece registro fantasma e é só identidade de outro landscape.
- **O que separa as duas causas em um comando:** com a credencial da fonte, `GET /v3/organizations?guids=<org>`. Vendo a org (`total_results 1`) mas sem eventos → é papel. **Não vendo a org** (nem `/v3/spaces`, nem nada) → é landscape/identidade: compare o `iss` do token com o host da `URL` da destination; sufixo de região diferente é o defeito.
- **Regra prática:** trate lista vazia como resultado legítimo no código (org quieta é o caso comum e recusar seria pior), mas **nunca** confie nela como prova de conexão. Discrimine com um token que você SABE que enxerga (`cf curl` de admin na mesma org e janela) — divergência entre os dois é falha de permissão, não silêncio. Confira a identidade pelo `user_id` do token contra o GUID que tem o papel (`/v3/roles?organization_guids=…&include=user`), não pelo e-mail. E deixe a mitigação em camadas: instrução do papel mínimo na receita da conexão, diagnóstico no runbook e alarme de silêncio no produto — nenhuma das três sozinha pega o caso.

### 4.19 Probe no droplet: serviço PROVIDO pelo app se **serve**, não se **conecta**

- **Sintoma:** um probe injetado por `cf ssh` morre na primeira linha útil com `Didn't find a configuration for 'cds.requires.MainService' in /home/vcap/app`, mesmo com `CDS_ENV=production`, `cds.model` linkado e `cds.connect.to('db')` funcionando na linha anterior. Medido em 2026-09-10.
- **Causa:** `cds.connect.to(<nome>)` procura o serviço em `cds.requires` — a lista do que o app **consome**. `MainService` (e qualquer serviço do próprio `srv/`) é o que o app **provê**: não existe entrada de `requires` para ele, e não há o que conectar. O `db` funciona porque ele É um required.
- **Correção:** `const srv = await cds.serve('<Nome>').from(cds.model)` — isso instancia o serviço **com os handlers**, que costuma ser justamente o ponto do probe (guardas, actions e validações vivem neles, não no banco). Depois vale o regime normal: `srv.tx({ tenant, user: new cds.User.Privileged() }, tx => tx.send('<action>', {...}))`.
- **Regra prática:** no droplet, `connect.to` para o que o app consome (`db`, destinations, mensageria) e `serve(...).from(cds.model)` para o que ele expõe. Exemplo vivo: `scripts/probe-afinidade-runtime.js`.

### 4.20 HANA `hana-free` parou e voltou — o serviço continua 500 até um `cf restart`

- **Sintoma:** todos os apps em 500 depois de o HANA Cloud do plano gratuito ter parado sozinho e sido **religado**. `cf service` diz `HanaService is ready`, `$metadata` responde 200, e mesmo assim toda leitura de dados falha, cada uma demorando exatamente o tempo do `acquireTimeoutMillis`: `500 - Error: Pool resource could not be acquired within 10s` (`@cap-js/db-service/lib/common/generic-pool.js`).
- **Causa:** o pool de conexões do `mav-ctx-srv` (e do `mav-ctx-worker`) ficou com as conexões abertas ANTES da parada, que morreram com ela, e o pool não as evicta nem as substitui sozinho. O banco está de pé — uma conexão nova aberta de dentro do droplet (`cf ssh mav-ctx-srv` + `cds.connect.to('db')`) lê em menos de meio segundo. Medido em 2026-09-10.
- **Regra prática:** depois de religar o HANA, `cf restart mav-ctx-srv` e `cf restart mav-ctx-worker`. Não é deploy, não é código, e ler o fonte à procura do defeito é o erro caro deste caso. Diagnóstico em dois comandos: `cf logs mav-ctx-srv --recent | grep '"level":"error"'` mostra o `Pool resource could not be acquired`; a conexão nova pelo droplet prova que o banco responde. O caminho interno do serviço no droplet é `localhost:8080/main/...` e `/ai/...` (quem prefixa `/odata/v4/` é o approuter) — `curl` em `/odata/v4/main/$metadata` dentro do droplet dá 404 e não prova nada.
- **Corolário:** um `cf restart` apaga o `/tmp` do droplet. Sondas que guardam linha de base lá (`probe-copilot-titulo-runtime.js`) precisam do valor em base64 fora do droplet, e é por isso que elas o imprimem.

## 5. UI5/Fiori

### 5.1 Apps são servidos de `dist/` — editar `webapp/` exige rebuild

- **Sintoma:** correção feita em `webapp/` não aparece no navegador; o usuário continua vendo o bug antigo.
- **Causa:** os apps rodam a partir do `dist/` buildado — o `Component-preload.js` empacota views e fragments. Editar `webapp/` não tem efeito até regenerar o `dist/`; e o preload antigo ainda pode ficar em cache do navegador.
- **Regra prática:** após editar qualquer `webapp/`, rebuilde o `dist/` **real** do app (`ui5 build --clean-dest --dest dist`, ou o `npm run build` do app) antes de considerar a mudança concluída. Nunca valide buildando para uma pasta descartável. Após o rebuild, hard-refresh no navegador. Pipeline completo em [ui5-frontend.md](ui5-frontend.md).

### 5.2 `setFilterFunction` substitui o filtro default do ComboBox por completo

- **Sintoma:** um recurso nativo do ComboBox (busca pelo texto secundário, por exemplo) para de funcionar apenas nas telas que instalam filtro custom.
- **Causa:** `setFilterFunction` **substitui** o filtro default do UI5 inteiro — o default é o único que considera `getAdditionalText()` e o terceiro argumento (`bFilterSecondaryValues`); o custom precisa reimplementar tudo que quiser manter.
- **Regra prática:** um filtro custom de ComboBox/MultiComboBox honra a assinatura completa `(sValue, oItem, bFilterSecondaryValues)`. Se o filtro for padronizado num BaseController para todos os campos da view, documente esse comportamento herdado e teste os recursos nativos que dependiam do default.

### 5.3 Controle embrulhado em contêiner perde a associação com o Label

- **Sintoma:** clicar no rótulo do formulário não foca o campo; leitores de tela não anunciam o rótulo nem a obrigatoriedade (`aria-labelledby`/`aria-required` ausentes).
- **Causa:** em um SimpleForm, embrulhar o controle num contêiner (por exemplo VBox) quebra a associação implícita Label→controle.
- **Regra prática:** quando o campo não for filho direto do form, declare `labelFor` explícito no Label.

### 5.4 A rota efetiva é a do approuter standalone

- **Sintoma:** convicção de que "o app chama a rota errada" (ou de que a rota nem existe), mas em runtime tudo funciona — ou o inverso.
- **Causa:** quando o approuter é standalone, o `xs-app.json` **dele** é o que vale em runtime, incluindo rewrites e aliases de rota; os `xs-app.json` de cada app são ignorados nesse modo.
- **Regra prática:** antes de reportar defeito de rota, confira a tabela de rotas do approuter efetivo. A URL montada pelo app se julga contra ela. Defeito real é chamar um recurso que **não existe** no serviço de destino — não usar um alias que o approuter reescreve.

### 5.5 Lista "perdendo registros" na tela: cheque o corte de `$top` antes do filtro

- **Sintoma:** uma tabela/lista deixa de mostrar registros que existem no banco; a suspeita cai no `$filter`.
- **Causa:** o controller pede `$top` alto e lê apenas `data.value` — o servidor corta no limite (item 2.1) e a tela trunca em silêncio.
- **Regra prática:** ao auditar tela que "perde registros", verifique o corte de `$top` **antes** de suspeitar do filtro. A correção é um helper de paginação que segue `@odata.nextLink` em laço com teto de páginas — e ela só chega ao usuário após o rebuild do `dist/` (item 5.1).

### 5.6 URL raiz-absoluta funciona numa superfície e dá 404 na outra

- **Sintoma:** a app renderiza dentro do launchpad do cliente, mas as chamadas de dados vão para a raiz do host do launchpad (`https://<launchpad>/user-api/…`, `/odata/…`) e respondem 404; no approuter próprio tudo funciona — ou o inverso. Variante silenciosa: com a uri relativa no manifest, o `ODataModel` pede `odata/v4/main/$batch` (sem barra) e um casador de sessão por `indexOf("/odata/")` deixa de reconhecer a página de login — sessão morta sem diálogo, só no standalone.
- **Causa:** o mesmo artefato é servido sob prefixos diferentes por superfície. URL que começa por `/` resolve na raiz do host e o `Manifest#resolveUri` não a toca; URL relativa num `fetch` resolve contra o DOCUMENTO, que no launchpad é o runtime (`/cp.portal/…`), não a pasta da app. E uma base `./` é prefixada DUAS vezes por gateways que distinguem "já resolvido" pela barra inicial.
- **Regra prática:** base = `sap.ui.require.toUrl(<namespace>)` absolutizada, num helper único que devolve caminho raiz-absoluto calculado e LANÇA em vez de adivinhar; `dataSources.uri` relativa no manifest; casador de request por segmento; cada roteador (standalone e da app) roteia o prefixo que ele mesmo impõe; guard executável que varre literais como o motor os lê (comentários fora), simula os roteadores e olha o `dist/` — ver [ui5-frontend.md §5.6](ui5-frontend.md).

### 5.7 O padrão da rota vira caminho OData: List Report de Fiori Elements precisa de `bindingContextPattern: ""`

- **Sintoma:** duas caras do mesmo defeito. **Barulhenta** (observada) — clicar na visão leva a uma página de erro sem saída, com `Failed to read path /achados` e `Invalid resource path "MainService.achados"` (404) no console. **Muda** (derivada da fonte do UI5 1.136.21, não observada em navegador) — quando o apelido por acaso É um entity set existente, não há 404: a página liga um contexto à COLEÇÃO, sai um `GET <EntitySet>` além do request que a tabela já faz, e o modelo v4 aceita a resposta como se fosse um objeto. Nada na tela, nada no console.
- **Causa:** o Fiori Elements liga a PÁGINA a um contexto OData montado a partir de um padrão, escolhido nesta ordem (`sap/fe/core/controllerextensions/InternalRouting`, `_onRouteMatched`): `options.settings.bindingContextPattern` do componente da página → `contextPattern` do alvo → **o padrão da rota**. Sem declarar nenhum dos dois, o padrão da rota é enviado como caminho OData: um apelido (`achados`) não existe no serviço e dá 404; o nome de um entity set (`Systems`) existe, e aí a página pede a COLEÇÃO inteira como se fosse um objeto — o modelo v4 aceita a resposta sem reclamar. Só a **string vazia** curto-circuita o binding, e ela sobrevive porque o framework usa `??` e checa `null`/`undefined` explicitamente.
- **Regra prática:** todo alvo de List Report declara `"bindingContextPattern": ""` em `options.settings`, ao lado do `contextPath` — inclusive o da rota raiz, porque a regra é do TIPO da página (lista não se liga a objeto; quem busca é a tabela), não do padrão da rota. Em Object Page é o contrário: o padrão da rota É o caminho do objeto, e a string vazia ali apagaria a página. Renomear a rota para o nome do entity set NÃO conserta: troca o 404 por um GET mudo e ainda quebra o voltar do NAVEGADOR, porque o `RouterProxy` do FE extrai a mesma chave de hash da lista e da Object Page, trata a navegação como troca lateral e substitui a entrada da lista em vez de empilhar (medido no `RouterProxy` real do 1.136.21: apelido → `append`, nome do entity set → `replace`). O caminho OData é executável — `tools/check-fe-routing.js` no shell confere fonte **e** o manifest embutido em `dist/Component-preload.js` (item 5.1); a colisão de chave de hash, não: é regra de desenho, e o `ctx-sources` ainda a viola em `SystemsList` (registrado como dívida).

### 5.10 Refatoração de moldura move o controle para um contêiner com política de visibilidade PRÓPRIA — o requisito continua no código e some da tela

- **Sintoma:** depois de trocar a moldura de uma tela, o usuário relata que a funcionalidade "sumiu" ou que "voltou uma versão antiga sem os filtros". Nenhum teste falha, nenhum binding foi removido, e o diff parece só reestruturação.
- **Causa:** o controle foi para dentro de um contêiner que decide sozinho quando aparecer. Medido no `ctx-copilot`: os três seletores de recorte saíram de uma barra fixa (FlexBox artesanal) e foram para o `f:DynamicPageHeader` do `sap.f.DynamicPage` — que **recolhe por conta própria assim que o conteúdo rola**, e o que rola ali é a transcrição, ou seja, sempre que existe conversa. O texto que sobra no título recolhido vinha de `{ui>/chat/scopeLabel}`, preenchido só ao abrir conversa **existente**; em conversa nova nascia vazio. Header recolhido + fallback vazio = zero escopo na tela, com o arquivo íntegro.
- **Regra prática:** ao mover um controle para header recolhível, aba, painel colapsável ou popover, decida explicitamente **o estado padrão** e **o que o estado fechado mostra no lugar** — e garanta que o substituto tenha valor em TODOS os caminhos, não só naquele em que o autor pensou. No `sap.f.DynamicPage` isso é `headerPinned="true"` (com `pinnable` ligado, para o usuário poder despinar) mais um `snappedContent` com fallback (`{= ${caminho} || ${i18n>padrão} }`).
- **Corolário — como se mede "requisito perdido":** não é por diff de linhas, que num refactor de moldura acusa a tela inteira. É comparando o arquivo atual contra a **união dos candidatos** em três eixos: caminhos de binding do modelo, nomes de handler e chaves de i18n. Se os três vierem vazios, nada foi perdido — foi **movido**, e o problema é de visibilidade, não de conteúdo. Foi o que separou "restauração descartou trabalho" de "restauração mudou a moldura" em 2026-09-07, em minutos e sem abrir o navegador.

### 5.9 Merge automático produz view XML INVÁLIDA — e a cadeia de build inteira aceita

- **Sintoma:** a tela abre em branco (ou uma coluna some) depois de um merge que não teve conflito nenhum. `eslint` passa, `check-dist` passa, `mbt build` empacota, o deploy fica verde. O erro só aparece no console do navegador, no parse da view.
- **Causa:** quando os dois lados reescrevem a mesma região de uma view grande, o merge junta os dois blocos em vez de escolher um — e o estrago é invisível no diff, porque **todo id duplicado aparece como linha adicionada**, que é exatamente o que um merge legitimamente faz. Medido no `ctx-copilot`: um merge manteve a estrutura antiga e a nova (FlexibleColumnLayout) lado a lado, gerando 22 ids repetidos, um `</f:midColumnPages>` comido e um `<f:content>` que perdeu o prefixo do namespace. Para o UI5, id repetido na mesma view é erro de parse e a view inteira deixa de renderizar. Nada no ferramental lê XML: o lint olha JS, o `check-dist` mede a cadeia `webapp/ → dist/ → .mtar` e não a validade do conteúdo, e o `mbt` empacota o arquivo quebrado sem reclamar.
- **Regra prática:** a validade da view é um CHECK executável, não um item de revisão — revisão humana não escala contra um diff em que o defeito tem a mesma forma da mudança legítima. `tools/check-view-integrity.js` no shell varre toda view/fragmento e prova três coisas: id único por arquivo, árvore que fecha (pilha, não contagem) e aggregation do `sap.f` com o prefixo certo. Ele está na cadeia do `npm run lint` e é validado contra o commit real que quebrou.
- **Corolário — não se tokeniza XML com regex de contagem:** a primeira versão do guard comparava quantos `<f:x>` e `</f:x>` existiam e acusou **11 arquivos sãos**, todos pelo mesmo motivo: o binding de i18n (`text="{i18n>btnSend}"`) tem um `>` **dentro do valor do atributo**, e isso encerra a tag cedo para qualquer varredura que ignore aspas — as auto-fechadas passavam a contar como abertura sem par. Corrigido o tokenizador, um segundo defeito apareceu: com o grupo do auto-fechamento opcional (`(\/?)>`), a classe gulosa engolia a barra de `<core:Item .../>` sem nunca precisar devolvê-la, e a tag auto-fechada continuava contando como abertura. Só um controle NEGATIVO — uma view sã que usa binding de i18n e tags auto-fechadas — separa guarda que funciona de guarda que só acusa; a contagem também não pega troca de ordem (`<a><b></a></b>`), que a pilha pega.

### 5.8 Fora do launchpad, nenhuma página do Fiori Elements tem botão de voltar

- **Sintoma:** o usuário abre um item da lista e não tem como voltar a ela a não ser pelo botão do navegador. Nada no console.
- **Causa:** a raiz do app é um `NavContainer` pelado; o cabeçalho da Object Page só traz paginador (a partir do segundo nível), ações e migalhas — e a migalha de uma página de primeiro nível não tem link nenhum, porque o caminho `/Entidade(ID=x)` não tem segmento intermediário. O único voltar que o FE conhece é DELEGAR ao launchpad (`ShellServices.setBackNavigation`), e fora do Work Zone a fábrica dele instancia um mock cujos métodos são no-op: o registro acontece e cai no vazio, sem erro.
- **Regra prática:** em app Fiori Elements a saída é responsabilidade da MOLDURA do shell — `showNavButton` ligado por rota (`nav>/canGoBack`) e `navButtonPressed` na `ShellBar` própria. Ela só existe na superfície standalone (o host dela vem do `index.html`, que o launchpad não carrega), então não há como duplicar botão; que o launchpad ofereça a sua própria seta é o comportamento esperado dele, **não observado** nesta federação. O destino sai de um mapa rota-filha → rota-pai com `navTo`, nunca de `history.back()` nem do `navBack()` do RouterProxy: os dois saem do app quando o usuário entrou por link direto na Object Page, que é justamente quando ele mais precisa da volta. O estado inicial da seta vem do hash corrente **além** do `routeMatched` — a moldura nasce em paralelo com o `router.initialize()` do FE e pode perder o primeiro evento.

### 5.10 `Select` com `forceSelection="false"` NÃO seleciona a chave vazia — o campo renderiza em branco

- **Sintoma:** a opção que é o **default do produto** ("Qualquer fonte", "Todos", "Nenhum") existe na lista suspensa, mas o campo aparece vazio ao abrir a tela — só a setinha. Escolhendo o item pela lista o texto aparece; salvando e recarregando, o campo volta a ficar em branco. Zero erro no console, e o dado gravado está certo.
- **Causa:** `sap.m.Select.prototype.setSelectedKey` faz curto-circuito quando `forceSelection` é `false` **e** a chave é a default (`""`): ele executa `setSelection(null)` + `setValue("")` e retorna, sem nunca procurar o item. O renderer escreve o texto do item SELECIONADO, que é `null`. A reconciliação do `onBeforeRendering` também recusa a chave vazia (`if (vItem && sKey !== "")`), então nem o re-render conserta. `setSelectedItem` **não** tem esse curto-circuito.
- **Regra prática:** onde a chave vazia é um valor de produto (e não "nada escolhido"), selecione pelo **item**: `sKey ? oSelect.setSelectedKey(sKey) : oSelect.setSelectedItem(oSelect.getItemByKey(""))`. Aplique em **todos** os pontos que reaplicam o valor — a carga, o cancelamento da edição (o `setData` reaplica a chave pelo binding) e cada abertura de diálogo reaproveitado, esta última FORA da guarda de "já preenchi os itens", que não roda da segunda vez. Remover o `forceSelection="false"` não é a saída: ele impede que o controle escolha o primeiro item sozinho antes de o catálogo chegar e o binding grave isso por cima de um registro que tem valor.
- **Corolário:** a opção contrária também engana. O Select **sem** `forceSelection="false"` cai em `getDefaultSelectedItem()` e seleciona o primeiro item — por isso os Selects de FILTRO da mesma tela funcionavam e os de EDIÇÃO não, com o mesmo item de chave vazia. Comportamento oposto, mesma linha de XML.

### 5.11 `min-height: 0` no filho ou no pai não alcança o item de flex do `VBox`/`HBox` — só a `FlexItemData` chega nele

- **Sintoma:** numa coluna `VBox` que reparte a altura entre um corpo rolável (`ScrollContainer` com `growFactor="1"`) e uma barra fixa abaixo (composer, rodapé), o corpo toma a coluna inteira e a barra nasce **fora da viewport**; sob uma `Page` com `enableScrolling="false"` ela fica invisível e inalcançável. Medido no `ctx-copilot` (SAPUI5 1.136.21, Chromium, 40 turnos): dock em `top: 800px` numa viewport de 800px, com `min-height: 0` declarado em CSS no pai (`.ctxChatShell`) e no filho (`.ctxChatBodyScroll`) — os dois inertes.
- **Causa:** o `sap.m.FlexBox` (`renderType="Div"`, o default) envolve cada filho num `div.sapMFlexItem`, e é **nesse invólucro** que a `FlexItemData` escreve `flex: grow shrink basis`. Item de flex nasce com `min-height: auto`, que o proíbe de encolher abaixo do próprio conteúdo — e o conteúdo é a transcrição inteira. O CSS do app não tem seletor estável para o invólucro (a classe é do framework), e `min-height` no controle de dentro ou no contêiner de fora não muda o mínimo do item.
- **Regra prática:** o mínimo do item de flex se declara na própria `layoutData`: `<FlexItemData growFactor="1" shrinkFactor="1" baseSize="0%" minHeight="0" />` (o eixo horizontal é `minWidth="0"`, o mesmo que faz um título com `wrapping="false"` virar reticências em vez de empurrar o botão da linha). Prove em navegador com o pior caso (conteúdo maior que a viewport): `getComputedStyle(scroll.parentElement).minHeight` → `0px`, e o `getBoundingClientRect().bottom` da barra fixa ≤ `innerHeight`. A guarda estática confere a `FlexItemData` na view (`tools/test-verbos-runtime.js`, TC-CRV-3), não o CSS.

## 6. Testes e validação

### 6.1 Suíte unit roda com `node` puro — runner configurável injeta mocks globais

- **Sintoma:** FAILs "impossíveis" na suíte unitária — uma dependência resolve valor errado, uma camada inteira é pulada — que não se reproduzem executando o arquivo diretamente.
- **Causa:** rodar a suíte unit com um runner que lê arquivo de configuração (mocha e afins) injeta os require-hooks globais do projeto — mocks pensados para a suíte de integração — que sequestram dependências reais. O spec default do runner pode nem incluir a pasta unit.
- **Regra prática:** suítes de `test/lib/` rodam **sempre** com `node test/lib/<arquivo>.js` (documente isso no cabeçalho de cada suíte). Antes de atribuir uma regressão a um FAIL obtido via runner, reexecute com `node`. Contrato de saída e pirâmide: [testing.md](testing.md).

### 6.2 Falha com cara de `[object Object]`: drift de contrato no stub, não defeito de produção

- **Sintoma:** `unexpected sql: [object Object]`, `got [object Object]`, ou asserts de texto quebrando após um refactor/upgrade — com o código de produção correto.
- **Causa:** o stub ou o assert congelou um contrato antigo: SQL como string virou CQN; retorno escalar virou objeto; texto de mensagem mudou de idioma (item 2.4). O defeito está no teste.
- **Regra prática:** diante desses sintomas, atualize o **stub** — não o código de produção. Antes, confirme que o arquivo de produção está intocado (`git diff --stat HEAD -- <arquivo>`). Cuidado com o conserto falso-verde: em CQN, `SELECT.one` devolve **objeto** e `SELECT.from` devolve **array** — embrulhar o `.one` em array faz o teste passar sem testar nada.

### 6.3 Stub mais tolerante que o driver = suíte verde com produção quebrada

- **Sintoma:** a suíte passa; a produção quebra exatamente no caminho testado.
- **Causa:** o stub devolve o shape que o próprio teste criou (chaves em camelCase, rows em DML) — mais permissivo que o driver real, que lowercasa colunas (item 3.1) e descarta rows de DML (item 3.2).
- **Regra prática:** stub de banco **emula as manias do driver real**: lowercase de colunas, contrato `{changes}` para DML, batch quando o primeiro bind é array. Para o que depende do driver de verdade (locks, `FOR UPDATE SKIP LOCKED`, overflow de coluna), só banco real prova — item 6.8.

### 6.4 Boot pendura sem o profile de teste; o pool segura o event loop

- **Sintoma:** o processo de teste fica pendurado minutos no boot; ou todos os testes passam e o processo nunca encerra.
- **Causa:** sem `NODE_ENV=test` (ou profile equivalente), o CAP carrega o profile default e tenta conectar serviços reais inexistentes no boot. Depois dos testes, o pool de conexões mantém o event loop vivo.
- **Regra prática:** toda execução de integração exporta o profile de teste e usa `--exit` (ou fecha o pool no teardown). Ao usar `--no-config` no runner, recoloque **explicitamente** tudo que o arquivo de configuração fazia (profile, hooks, exit) — perder isso é silencioso.

### 6.5 Probes ad-hoc: require absoluto, servidor só sob runner, stdout engolido

- **Sintoma:** um probe ad-hoc morre sem output; toda request falha com "server was not started"; `console.log` não aparece.
- **Causa:** três armadilhas silenciosas: `require('@sap/cds')` fora da árvore do projeto resolve para outra instalação; `cds.test()` só sobe o servidor sob os hooks do runner; o stdout do teste pode ser engolido.
- **Regra prática:** o probe requer o cds pelo caminho **absoluto** do `node_modules` do projeto; roda sob o runner; grava resultados em arquivo JSON em vez de confiar no stdout. Para payloads com chaves especiais (`constructor`, `__proto__`): clients HTTP de teste as removem na serialização — testar essas chaves exige request HTTP cru.

Finalize probes HTTP com `await cds.shutdown()` para encerrar o servidor pelo teardown do CAP. Em Windows com Node 24.14.1 e SQLite, o smoke de Findings concluiu as assertions e, ao chamar `process.exit(0)` imediatamente, terminou com `Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)` e exit -1073740791; com shutdown gracioso, terminou com exit 0 (medido em 2026-09-14). Preserve o exit de falha com `process.exitCode = 1` antes do shutdown quando uma assertion reprovar. O procedimento de encerramento está no source `@sap/cds/bin/serve.js`, função `_shutdown`.

### 6.6 URL de chave composta exige o key predicate completo

- **Sintoma:** uma auditoria/probe reporta 400 `Key "x" is missing` em massa — com aparência de falha de validação de payload.
- **Causa:** entidade de chave composta exige o predicate completo na URL (`Entidade(a=...,b=...)`); com chave parcial, o parse da URL falha **antes** de qualquer validação — gerando falsos positivos em lote.
- **Regra prática:** monte URLs de chave a partir dos metadados da entidade (`entity.elements`, filtrando `key && !isAssociation`) — nunca assumindo chave única.

### 6.7 Fixture em banco compartilhado: identificador único, cleanup por padrão, prova de pristino

- **Sintoma:** a segunda execução da suíte colide com `duplicate key`; ou dados/contadores reais do ambiente compartilhado ficam inflados por resíduo de teste.
- **Causa:** fixtures com identificadores fixos e cleanup ausente ou frágil (script externo que nem sempre roda).
- **Regra prática:** cada execução usa identificadores **únicos** (sufixo uuid) e nomes com prefixo reconhecível; o cleanup roda no teardown por **padrão de nome** (self-healing, não depende de script externo); ao final, prove o pristino com uma contagem pelo padrão (deve ser 0). Só rode contra banco compartilhado com fixtures escopadas assim.

### 6.8 Validação runtime local: Postgres efêmero com deploy programático (não CLI)

- **Sintoma:** é preciso validar comportamento que depende do driver/banco real sem tocar o ambiente compartilhado; ou o `cds deploy` CLI "funciona" mas cria 0 tabelas.
- **Causa:** stubs são tautológicos para contratos do driver (itens 3.1–3.3). E o CLI `cds deploy --to postgres` pode ignorar credenciais injetadas por env e cair silenciosamente em SQLite.
- **Regra prática:** suba um Postgres efêmero local e faça o deploy do schema **programaticamente**: configure `cds.env.requires.db` em processo, antes do load, e use `await cds.deploy(await cds.load('*')).to(db)`. No preload local, **sem** a chave `ssl` (o PG local não tem TLS). Desabilite side-effects de boot (flags de worker) e injete o db de teste pelo ponto de injeção da suíte.

### 6.9 `cds.tx()` no teste passa por cima dos handlers do serviço

- **Sintoma:** suíte de integração verde com **todos** os casos de rejeição "passando" — o `INSERT`/`UPDATE` que deveria ser recusado por um guard é aceito, e o teste que esperava a rejeição é o único a falhar (ou nem isso, se ele só verificasse o estado final).
- **Causa:** `cds.tx({...}, tx => tx.run(query))` cria uma transação **do banco**: a query vai direto ao `cds.db`, sem passar pela cadeia de handlers do serviço. Guards `before`, validações de enum e actions vivem no **serviço** — nada disso roda por esse caminho.
- **Regra prática:** teste de comportamento de serviço usa **`srv.tx(...)`** (ou `srv.send`/HTTP); `cds.tx`/`db.run` só para montar fixture do que a API expõe como `@readonly` (ex.: ingestão que pertence a outra frente). Ao escrever o teste de um guard novo, confirme que ele **falha** com o guard removido — guard inerte + teste pelo caminho errado é suíte verde sobre produção quebrada (§6.3).

### 6.10 Anotação de dado pessoal aceita pelo compilador ≠ trilha de auditoria completa

- **Sintoma:** modelo compila, plugin de auditoria carrega, requisição responde 200 — e o log traz `"No DataSubject entity reachable … Skipping data-subject enrichment"`. A trilha registra o acesso, mas **sem identificar o titular**.
- **Causa:** `@PersonalData.EntitySemantics: 'Other'` pressupõe uma **associação navegável** até uma entidade anotada como `'DataSubject'`. Quando o titular chega como identificador solto no próprio registro (id de usuário vindo de sistema externo, sem cadastro de pessoas no modelo), não há caminho a navegar e o plugin descarta a informação — em silêncio, do ponto de vista de quem só olha o HTTP.
- **Regra prática:** anotação de dado pessoal se valida **em runtime**, lendo o log do plugin durante um READ real — nunca por compilação. Sem entidade de identidade no modelo, o portador do identificador é declarado `EntitySemantics: 'DataSubject'` + `DataSubjectRole` + campo `FieldSemantics: 'DataSubjectID'`. Caso real: F8 do PROMPT_CTX_MODELO_MOTOR; regressão barrada por teste discriminador que falha se a semântica voltar a `'Other'`.

### 6.11 `this.on('error')` alcança TAMBÉM os erros tipados de `req.reject` — o discriminador é a única proteção

- **Sintoma potencial (não observado em produção; medido em probe):** um hook global de erro escrito para converter uma classe específica (ex.: violação de UNIQUE → 409) reescreve **todos** os erros de negócio do serviço, e o cliente passa a receber o mesmo `code` para causas distintas.
- **Causa (medido no cds 10.0.5, 2026-08-14):** o `this.on('error')` do CAP é invocado para **qualquer** erro que chegue ao fim do dispatch — inclusive os que o handler produziu com `req.reject(<erro tipado>)`, não só exceções não capturadas. Na probe, um `cadence_below_floor` legítimo entrou no hook e um hook de teste que mutava incondicionalmente o devolveu como outro `code`. Ou seja: **"o erro tipado não se propaga até o hook" é falso**.
- **Regra prática:** hook global de erro começa **sempre** por um discriminador estreito e de preferência **não-textual**, com `return` imediato quando não casa — no MCE, `if (!isUniqueViolation(err)) return;`, e `isUniqueViolation` casa por código **numérico** do driver (`errcode` 1555/2067 no sqlite, `code` 301 no HANA — `srv/lib/errors.js`), nunca por texto de mensagem. E o par de testes que guarda a fronteira é obrigatório: um caso provando que a conversão acontece na classe alvo, outro **proibitivo** provando que um erro tipado vizinho atravessa intacto.

### 6.12 Parâmetro desconhecido de action: o CAP recusa sozinho — mas sem `code` no envelope

- **Sintoma:** ao planejar um guard de payload estrito, presume-se que actions precisem da mesma proteção que entidades.
- **Causa (medido no cds 10.0.5, 2026-08-14, com controle e experimento em duas actions):** para **actions** o CAP já valida a assinatura e recusa parâmetro fora dela com **400** e `Property "<x>" does not exist in MainService.<action>`; sem o parâmetro extra, a mesma chamada chega ao handler. Diferente do CRUD de **entidade**, onde campo desconhecido é descartado em silêncio (§5.1 de [cap-backend.md](cap-backend.md)) — a assimetria é a pegadinha.
- **Regra prática:** guard de payload estrito escopa **entidades graváveis**, não actions. Ressalva ao escrever contrato de erro: a recusa nativa de action vem **sem `code`** (só `message`), então clientes que roteiam por `code` (§1.1 do contrato de erro) veem um erro sem chave — se isso importar, é caso de tratar, não de duplicar o guard.

### 6.13 Fixture com data literal contra código que lê o relógio: o teste apodrece na virada

- **Sintoma:** uma suíte que passou meses inteiros começa a falhar num dia específico, sem ninguém ter tocado no código. O valor esperado vira `0`, ou some uma linha. Caso medido: `TC-CRD-12` semeava `period: '2026-08'` e o extrato de crédito soma o **mês corrente** (`periodOf(Date.now())`) — passou agosto todo e quebrou em **2026-09-01**, deixando a suíte vermelha e bloqueando o gate do portfólio, que compara contra um baseline de 0 falhas.
- **Causa:** o literal congela metade da comparação; a outra metade anda com o calendário. Vale para mês/dia/ano, para janelas deslizantes (`now − 24 h`) e para qualquer `expiresAt`/`cutoff` calculado em runtime. A armadilha é silenciosa porque a fixture *parece* explícita — e explícito é justamente o que engana aqui.
- **Regra prática:** derive a data da fixture **da mesma fonte que a produção usa** (`new Date()` normalizado do mesmo jeito), nunca de um literal; e, quando o código FILTRA por período, semeie também um período **vizinho que não pode entrar** — sem ele o caso volta a passar sem provar o filtro, que é o mecanismo que a virada quebrou. Se o comportamento precisar ser determinista, injete o relógio (`ctx.now`) em vez de literalizar a data. Antes de culpar o código por uma falha nova numa suíte parada, **cheque a data**: `git log -1` no arquivo de teste contra o dia em que quebrou.

### 6.14 Suíte e `mbt build` ao mesmo tempo: falso vermelho em bloco, todas verdes isoladas

- **Sintoma:** `npm test` acusa um punhado de suítes falhando — na medição, **6** — e todas passam quando reproduzidas uma a uma, sem nenhuma mudança no meio. As acusadas costumam ser um bloco contíguo do fim da execução, o que reforça a impressão de "regressão numa área".
- **Causa:** o `mbt build` roda o `cds build`, que **reconstrói `gen/`** enquanto as suítes carregam o modelo de lá. Quem estava no ar naquele instante lê um diretório meio apagado e morre com exit 1, sem mensagem que aponte para o build. Não é flakiness: é duas coisas escrevendo e lendo o mesmo artefato.
- **Regra prática:** build e suíte não se sobrepõem — rode um, espere, rode o outro. E, antes de investigar uma falha em bloco, **reproduza isolada**: a diferença entre "6 vermelhas juntas / 6 verdes separadas" é o diagnóstico inteiro, e leva segundos.
- **Corolário — o exit code some no pipe:** `npm test | tail -12` devolve o status do `tail`, não o da suíte, então a execução acima terminou com `exit 0` **relatando 6 falhas**. Quem lê só o código de saída conclui verde. O sinal confiável é a linha de sumário do runner (`OK — nenhuma suíte falhou`), não o `$?` de um comando canalizado.

### 6.15 Promessa pendente permite encerrar Node sem a linha de fecho

- **Sintoma:** uma bancada imprime falhas ou para no meio, mas o processo encerra com exit 0 sem executar a contagem final.
- **Causa:** uma Promise pendente não mantém o event loop ativo; a verificação no fim da função assíncrona pode nunca ser alcançada.
- **Regra prática:** fixe `process.exitCode = 1` ao registrar uma falha, trate a rejeição da função principal e confira o fecho em `beforeExit`. Para detectar travamentos com handles ativos, mantenha um watchdog referenciado. Prove separadamente promessa pendente, caso reprovado e erro assíncrono, além do controle completo com exit 0.

### 6.16 A codificação do PowerShell pode alterar sondas e logs

- **Sintoma:** uma sonda enviada a Node perde acentos; um log que parece legível no terminal contém bytes NUL quando lido como UTF-8 e suas verificações não encontram o sumário.
- **Causa:** no Windows PowerShell, a codificação do pipe para processos externos e a codificação da redireção para arquivo podem diferir; ASCII perde caracteres e UTF-16 exige decodificação própria.
- **Regra prática:** defina `$OutputEncoding` como UTF-8 antes de enviar código com caracteres não ASCII a um processo externo. Capture saída com codificação explícita e grave os anexos em UTF-8; ao importar um log existente, reconheça o BOM antes de pesquisar seu conteúdo.

### 6.17 Mascaramento lexical precisa distinguir divisão, regex e template

- **Sintoma:** uma guarda acusa variável efetivamente usada ou deixa de inspecionar o código após uma divisão; `${variavel}` aparece como ausência de consumidor.
- **Causa:** tratar toda barra como início de regex apaga código executável; apagar um template inteiro também apaga suas expressões. Iterar por pontos de código e indexar por unidades UTF-16 desloca posições após caracteres suplementares.
- **Regra prática:** preserve comprimento e quebras de linha, distinga contexto de divisão e regex, e mantenha expressões de templates na análise de leitores. Inclua controles para divisão após `)`, regex após `return`, marcador dentro de string e caracteres suplementares antes do símbolo analisado.

### 6.18 Autoprova precisa percorrer o leitor real e isolar o motivo

- **Sintoma:** desligar um parser mantém o self-test verde, ou uma segunda violação mascara a regra removida.
- **Causa:** fixtures com classificações prontas não exercitam a coleta; um fixture com duas violações continua sendo acusado quando uma delas desaparece. Output vazio de comando externo também pode ser confundido com contagem zero.
- **Regra prática:** passe fonte crua pelos mesmos leitores usados na coleta, com uma violação por discriminador e o motivo esperado conferido. Prove a perda de cada regra por mutação externa. Só aceite zero de processo externo com contagem numérica observada; erro de execução e ausência de output reprovam.

### 6.19 Projeção sem coluna física ainda precisa atualizar a view do tenant

- **Sintoma:** o CDS local expõe aliases novos, mas o HANA implantado ainda serve a projeção anterior.
- **Causa:** o build também gera a view de serviço em `_main/resources.tgz`; no multitenant, o sidecar aplica esse artefato aos containers dos assinantes. Não alterar tabelas físicas dispensa backfill, mas não dispensa publicar o modelo e atualizar a view.
- **Regra prática:** compare os artefatos físicos e publique srv/sidecar com a view de serviço, executando o upgrade dos tenants. Para isolar uma entrega em workspace com outras frentes, compare o pacote com o droplet atual e preserve handlers e locks alheios. No smoke de Findings de 2026-09-14, o expand de um nível passou no baseline HANA; a variante adicional com fonte aninhada expirou em 60 segundos. Use a leitura de tabela existente e prove o caminho de dois saltos pelo groupby de sourceName, com timeout explícito.

### 6.20 DEBUG herdado do CLI pode expor autenticação nos anexos

- **Sintoma:** `cf deploy` imprime cabeçalhos HTTP, inclusive Authorization, sem o comando solicitar rastreamento.
- **Causa:** o plugin MultiApps respeita `DEBUG=1` herdado do ambiente do processo.
- **Regra prática:** desabilite DEBUG e CF_TRACE explicitamente no subprocesso de deploy e filtre valores sensíveis antes de gravar ou exibir a saída. Se um monitor já começou com rastreamento, reinicie apenas o monitor local e preserve a operação remota; sanitize também o anexo anterior.

## 7. Processo e disciplina de engenharia

### 7.1 Gap fechado exige guarda E call site — `arquivo:linha` dos dois lados

- **Sintoma:** fix declarado "pronto" com o mecanismo inerte: a guarda existe, mas nada a invoca no caminho real; um parâmetro novo opcional que nenhum call site passa; uma métrica emitida que ninguém lê.
- **Causa:** work package fatiado por arquivo deixou o consumidor fora do escopo. O executor (humano ou agente) respeitou a lista de arquivos, entregou metade do mecanismo e declarou fechado. Um gap "fechado" pela metade é pior que aberto: sai do registro de dívida e ninguém volta nele.
- **Regra prática:** um gap só é fechado com `arquivo:linha` da guarda **e** do call site. Ao aceitar um relatório de conclusão, faça grep pelo nome da função/parâmetro **fora** do arquivo que o define. Ao fatiar escopos, se guarda e consumidor caírem em pacotes distintos, crie um item explícito de ligação. Relatório de subagente não é evidência.

### 7.0 Controle que mede OUTRO mecanismo não é controle

- **Sintoma:** um experimento conclui "esta configuração é dispensável", o controle parece confirmar (mexer numa variável vizinha muda o resultado na janela medida), e a conclusão está errada. O defeito só aparece depois, em produção, quando a configuração é removida de verdade.
- **Causa:** o controle exercitou um **caminho diferente** do que se estava sondando. Medido em 2026-08-23, na destination de business service do Work Zone: remover `html5-apps-repo.app_host_id` mantinha a rota em 200, e o controle — quebrar `sap.cloud.service` — derrubava a rota para 404 em menos de 8s, o que parecia provar que a propagação era rápida e portanto que o resultado valia. Não valia: `sap.cloud.service` é a **chave de registro da rota** (invalidação imediata), enquanto `app_host_id` só é consultado na **resolução do conteúdo** (cache de minutos). O deploy seguinte removeu a propriedade "dispensável" e derrubou o serving com `500 … html5-apps-repo part is missing`.
- **Regra prática:** o controle tem de percorrer o **mesmo caminho de código** que a variável sob teste. Antes de aceitá-lo, pergunte: *este controle passa pelo mesmo cache, pela mesma consulta, pelo mesmo ponto de decisão que a coisa que quero medir?* Quando a resposta for "não sei", o experimento não decidiu nada — e a saída barata é remover a configuração num ambiente descartável e observar o efeito real, em vez de inferi-lo de um vizinho.

### 7.1a O DISCRIMINADOR de uma guarda não pode ser gravável por quem ela restringe

- **Sintoma:** a guarda existe, tem call site, tem teste discriminador e mutação — e mesmo assim é contornável por um `PATCH` de uma linha, porque o campo que ela usa para decidir "isto é protegido" está aberto a escrita.
- **Causa:** a lista de campos que a guarda protege (aqui `CONTENT_FIELDS`) e o campo que ela consulta para saber SE deve proteger (aqui `Rules.origin`) são coisas diferentes, e é fácil blindar a primeira e esquecer a segunda. Medido em 2026-08-23: `PATCH Rules(id) {origin:'USER'}` numa regra de content pack era **aceito**, e a partir dali o PATCH de conteúdo e o `revertRule` passavam — com `pack_packId` intacto, de modo que o sync passaria a brigar com a linha.
- **Regra prática:** ao escrever uma guarda condicional, pergunte **quem pode mudar a condição**. Procedência (`origin`), proteção (`baselineProtected`) e qualquer flag que decida regime são campos de **sistema**: o servidor os escreve, o payload não opina — no CREATE e no UPDATE. O teste da guarda tem de incluir a tentativa de virar o discriminador, e também a prova de que a guarda **não ficou larga demais** (o que é legitimamente do cliente continua editável). Precedente no repo: `MATRIX_MANAGED_FIELDS`/`MATRIX_SYSTEM_FIELDS` fazem isso para `RuleMatrices` desde o ADR-0024; `Rules` só ganhou o mesmo em 2026-08-23.

### 7.1b Regra portada de outro motor: traduzir o CAMPO não basta — o valor tem de casar o payload real

- **Sintoma:** a regra instala, publica, é avaliada a cada evento e **nunca dispara**. Nenhum teste acusa: a suíte prova que a regra COMPILA e que o `field` existe no vocabulário, não que ela case alguma coisa.
- **Causa:** `attributes` e `secData` entram como **estrutura em string** (ADR-0034 r.2), e essa string é `JSON.stringify` do array de `{name, old, new}`. O encoding difere do motor de origem, e erra nos **dois sentidos**: quando `new` é texto simples as aspas ficam simples (literal herdado com `\"` sobra escape); quando `new` é JSON aninhado elas ficam escapadas (literal sem `\"` falta escape). Medido em 2026-08-23 no porte do corpus de Audit Log: 3 de 32 regras nasceram mudas, uma delas por um valor (`isSystemUser eq ""`) que o normalizador deste produto nunca emite.
- **Regra prática:** todo porte de regra leva junto o **payload real** do conector como fixture e um caso que passa esse payload pelo normalizador DESTE produto exigindo o veredito esperado — inclusive os exemplos NEGATIVOS, que provam que a regra não é larga demais. Preservar `value` byte a byte só é correto quando o encoding do campo é o mesmo dos dois lados; onde não for, a correção vai no gerador, com o motivo escrito e uma guarda que falha se a âncora da correção morrer. Caso concreto: `test/lib/test-pack-areas.js` (TC-AREA-8) sobre `test/fixtures/auditlog-payloads-referencia.json`.

### 7.2 Onda paralela de fixes exige revisão adversarial — suíte verde não prova ausência de regressão

- **Sintoma:** vários lotes de correções aplicados em paralelo, suíte inteira verde — e, dias depois, defeitos graves introduzidos por aqueles mesmos fixes: hang assíncrono, starvation, processo que não termina no SIGTERM.
- **Causa:** suítes convencionais não exercitam espera assíncrona sem escape, caminho de sinal, nem ordenação sob falha repetida. Passam por cima de todos esses defeitos.
- **Regra prática:** após qualquer onda paralela de fixes, rode uma revisão adversarial **antes** de declarar entregue — e por lote, logo após cada um, em vez de só no fim. Lentes que pagam: (1) guarda inerte — achar o call site real de cada guarda nova (item 7.1); (2) timers/await — unref, cancelamento no shutdown, escape por erro/deadline; (3) handler de sinal — limpeza com orçamento (`Promise.race([limpeza, timeout])`) e exit garantido fora do `.finally()`; (4) estado "em voo" registrado **antes** da operação que o cria (senão o shutdown o vê vazio); (5) teste tautológico. Use o subagent [revisor-adversarial](../../.claude/agents/revisor-adversarial.md). A porta de runtime do DoD continua valendo: sem validação em runtime, a dívida correspondente fica aberta ([DT_GUIDE](../process/DT_GUIDE.md)).

### 7.3 Scripts de automação em Node puro — bash quebra no Windows

- **Sintoma:** build/lint/testes que passam no Linux quebram no Windows: `rm -rf` inexistente, `spawn`/`spawnSync` com ENOENT ao chamar binários `.cmd`, testes de sinal (SIGTERM) falhando.
- **Causa:** scripts npm assumindo bash/POSIX; no Windows, `spawnSync` exige o sufixo `.cmd` ou `shell: true`; a semântica de sinais POSIX não existe nativamente.
- **Regra prática:** scripts de automação deste repo são Node puro (`fs`/`path`/`child_process` com cuidado de plataforma) — decisão deliberada do template. Testes que dependem de semântica POSIX declaram a limitação e saem com SKIP (código 42) fora de Linux, em vez de FAIL ([testing.md](testing.md)). Evite `node_modules` dentro de pastas sincronizadas em nuvem (OneDrive e afins): churn de sincronização e lentidão.

### 7.4 Configuração global do agente de IA engolida por regravação automática

- **Sintoma:** uma edição manual no settings **global** do agente de IA (fora do repo) desaparece minutos depois.
- **Causa:** o harness do agente mantém as settings em memória e regrava o arquivo global inteiro a cada nova permissão concedida — engolindo edições externas que ainda não tinham sido recarregadas.
- **Regra prática:** permissões e configurações de agente do projeto vivem no `.claude/settings.json` **do repo** (versionado e não regravado pelos grants globais). Edite o global apenas quando não houver concessões de permissão pendentes no mesmo turno.

### 7.5 Conhecimento novo vem para este arquivo — não para memória local

- **Sintoma:** a mesma armadilha custa horas de novo, meses depois, porque a lição ficou na cabeça de quem depurou ou na memória local de um agente.
- **Causa:** conhecimento operacional não versionado não sobrevive à troca de pessoas, de máquinas nem de sessões de agente.
- **Regra prática:** toda armadilha descoberta em execução (contrato de lib, comportamento de framework, mania de driver, defeito de processo) entra **neste arquivo**, no mesmo PR que a contornou — formato da §9. Se a armadilha revelou dívida a corrigir, registre-a também pelo fluxo do [DT_GUIDE](../process/DT_GUIDE.md).

### 7.6 Redirecionamento do Windows PowerShell pode gravar stdout em UTF-16LE

- **Sintoma:** o comando termina com sucesso, mas o log publicado exibe caracteres NUL, texto ilegível ou falha ao ser consumido por ferramentas Node/Unix que esperam UTF-8.
- **Causa:** no Windows PowerShell, o redirecionamento do fluxo de um comando nativo para arquivo pode serializar a saída em UTF-16LE. A extensão `.txt` ou `.log` não informa essa codificação, e o erro só aparece quando outro processo lê os bytes.
- **Regra prática:** capture evidências portáveis com `child_process` usando `encoding: 'utf8'` e grave-as explicitamente como UTF-8. Se um log já foi redirecionado, normalize-o uma única vez, confira a ausência de BOM/NUL e preserve no próprio arquivo o código de saída do comando.

### 7.7 `fs.cpSync` aborta o processo Node, sem exceção, copiando de pasta sincronizada em nuvem

- **Sintoma:** um teste que copia a árvore do produto para um diretório temporário morre com **exit 127**, sem stdout depois da última linha impressa, com **stderr vazio** e sem passar pelo `catch` nem pelo `finally`. `process.on('exit')` também não roda: não é exceção, é aborto do processo.
- **Causa:** `fs.cpSync(origem, destino, { recursive: true })` com a **origem** dentro de uma pasta sincronizada em nuvem (OneDrive e afins, com caminho acentuado e com espaços). A cópia no sentido inverso — de temporário para temporário — funciona, o que faz o defeito parecer intermitente.
- **Regra prática:** em teste que precisa de uma cópia da árvore, use uma cópia recursiva explícita (`readdirSync(..., { withFileTypes: true })` + `readFileSync`/`writeFileSync`) em vez de `fs.cpSync`. Medido em 2026-09-22 (Node v24.14.1, Windows): a cópia manual de `srv/` levou 36 ms para 102 arquivos, e o `cpSync` da mesma árvore abortou. Quem escreve o teste não descobre isso pelo código de saída — descobre pela ausência do fecho da suíte.

### 7.8 Revisão adversarial com agente que pode ESCREVER muta o código de produção

- **Sintoma:** durante a validação de uma entrega, uma guarda de integridade de artefato (hash de arquivo, conferência de pacote) acusa divergência que **não se reproduz**: o comando isolado passa em seguida, o arquivo tem o conteúdo esperado, e a falha volta minutos depois. Um build chega a falhar e o seguinte passa. O instinto é culpar o ambiente — sistema de arquivos sincronizado, antivírus, cache.
- **Causa:** a revisão adversarial foi delegada a agentes com ferramenta de **escrita**, e um deles tomou a pergunta "esta guarda pegaria a mutação X?" como instrução para **aplicar** a mutação na árvore viva. Ele reverte depois, o que torna o sintoma intermitente e apaga o rastro. Enquanto a mutação está aplicada, qualquer build ou empacotamento pode levá-la adiante — e a revisão passa a ser a fonte do defeito que ela deveria achar.
- **Regra prática:** revisão adversarial roda em agente de **leitura**. No enunciado, proíba alteração explicitamente e mande **raciocinar** sobre "e se X mudasse", nunca executar. E prove: tire uma impressão digital (hash de conteúdo de todo arquivo versionável) **antes** e confira **depois** — a prova de que a revisão não escreveu é a comparação, não a promessa. Antes de atribuir a uma guarda flutuação de ambiente, meça o conteúdo do arquivo: guarda de hash não flutua.

## 8. IA — modelo, prompt e avaliação

As normas que estas armadilhas originaram estão em [ai-capabilities.md](ai-capabilities.md); aqui fica o que se observa quando elas são violadas.

### 8.1 Regra de prompt sem condição vira frase pronta — o modelo nega evidência que existe

- **Sintoma:** resposta bem formada afirma "nenhum registro foi encontrado" e, no mesmo texto, cita o total de registros. Nenhuma guarda acusa: o resultado é `OK`, nada foi descartado, nada foi truncado.
- **Causa:** a regra do caso vazio foi escrita sem condição ("evidência vazia é resposta: diga que não há registros"). Ela entrega ao modelo uma frase pronta, que ele usa como abertura mesmo com evidência. E uma **negação não tem âncora nem citação**: toda conferência de referência olha o que foi citado, e numa negação não há o que conferir. Baixar a temperatura não corrige — no caso de origem, piorou.
- **Regra prática:** regra de caso-limite no prompt é **condicional a um valor que o contexto traz** ("se o total for 0…"), com a proibição explícita do contrário ("com total maior que 0, nunca afirme ausência"). O que é obrigatório se escreve como obrigação: regra que só proíbe ("nunca cite fora do bloco") deixa o comportamento desejado opcional — e a obrigação vem com escotilha declarada para quando não se aplica. A suíte tem, para sempre, o caso de evidência cheia com um grader que reprova a negação ([ai-capabilities.md](ai-capabilities.md) §7.3).

### 8.2 Uma execução não prova comportamento de modelo — amostre, e meça a hipótese antes de codar

- **Sintoma:** ajuste de prompt "validado" com uma chamada volta a falhar no dia seguinte; ou duas hipóteses plausíveis de causa (redação ambígua, temperatura) são implementadas em sequência e nenhuma muda o resultado.
- **Causa:** a saída é amostra de uma distribuição. Uma execução boa convive com um defeito que aparece em uma de cada quatro; e a intuição sobre a causa erra — no caso de origem, as duas primeiras hipóteses caíram quando medidas.
- **Regra prática:** comportamento de modelo se afirma sobre N amostras da mesma entrada, com o N da classe da capacidade ([ai-capabilities.md](ai-capabilities.md) §4.4). Na suíte, o caso roda até N amostras, para na primeira que falha e só passa com as N. Hipótese de causa é medida **antes** de virar mudança, e aí a forma é **"k de N"**: uma sonda monta a entrada real pelo caminho de produção, troca em memória só a variável candidata e chama N vezes, sem gravar nada. Para separar "o modelo não fez" de "o perímetro descartou" de "não havia o que fazer", a sonda lê o que chegou ao modelo **e** o que ele devolveu, antes de qualquer filtro.

### 8.3 Instrução longe do ponto de escrita perde — e o histórico realimenta a deriva

- **Sintoma:** a resposta sai no idioma ou no formato errado de forma intermitente em conversa nova, e de forma **estável** numa conversa que já tem uma resposta fora do padrão.
- **Causa:** a instrução vivia só no bloco de sistema; entre ela e o ponto em que o modelo escreve entram o histórico e a evidência. E o histórico reapresenta as respostas anteriores: a primeira fora do padrão vira exemplo em todo turno seguinte — a deriva deixa de ser aleatória e vira **estado da conversa**.
- **Regra prática:** instrução que governa a forma da saída (idioma, formato, tamanho) é reafirmada no **fim da mensagem do usuário**, junto do dado. O caso que discrimina é conversa **existente** cuja última resposta está fora do padrão, mais pergunta nova — conversa nova passa e esconde o defeito. A posição da instrução no prompt de maior versão de cada identificador é conferível por script.

### 8.4 Marcador de template que ninguém preenche: viaja literal, vira a palavra "undefined" ou derruba a chamada

- **Sintoma:** o modelo recebe `{locale}` literal, ou `ESCREVA EM: undefined`; ou o serviço de orquestração recusa o template com erro de parâmetro não usado — exatamente no caminho de degradação, quando um recurso opcional está desligado.
- **Causa:** um render ingênuo devolve intacto o marcador que não conhece e escreve `undefined` quando a chave existe sem valor. Já um serviço gerenciado de templates **recusa** o marcador que nenhum módulo alimenta: o mesmo arquivo de prompt não serve, por si, aos caminhos com e sem o recurso opcional.
- **Regra prática:** o render falha alto com marcador sem valor. O caso de teste afirma sobre o **payload enviado**, não sobre o arquivo de prompt. Quem tem interruptor de recurso opcional (desligamento, indisponibilidade, espera) **retira o marcador** antes de enviar, e o caminho degradado tem caso próprio — é ele que roda quando algo já está errado.

### 8.5 Dublê do modelo mais permissivo que o serviço — ou contornado pelo módulo

- **Sintoma:** suíte verde e a primeira chamada real falha; ou uma bateria inteira passa e, despejando as consultas que o banco falso de fato recebeu, as que os casos deveriam exercitar não estão lá.
- **Causa:** (a) o transporte dublado devolve sucesso para qualquer payload, e o serviço real recusa o que a bancada aceitou; (b) o módulo usa a dependência importada no topo do arquivo em vez da injetada por parâmetro — em produção são o mesmo objeto, na bancada não, e os casos afirmam sobre contexto vazio.
- **Regra prática:** toda recusa medida no serviço real é **ensinada ao dublê** — a regra no dublê pega qualquer regressão naquele ponto; a asserção no caso pega só aquele caso. Dependência entra por parâmetro até a folha. Caso que afirma sobre dado derivado (agregado, rótulo, junção) exige que o dublê **tenha** o dado, e a prova de que o caso não mede o vazio é a mutação. Mesma família do item 6.3.

### 8.6 Idempotência de turno que casa só a chave devolve a resposta de outra pergunta

- **Sintoma:** nova tentativa com a mesma chave de idempotência e uma pergunta **diferente** devolve a resposta anterior, marcada como repetição, com custo zero e nenhum sinal no envelope.
- **Causa:** a arbitragem confere a chave, o dono e a completude do turno — nunca o conteúdo do pedido. O mecanismo protege a nova tentativa legítima e, no mesmo movimento, transforma um escorregão do cliente em resposta plausível para a pergunta errada.
- **Regra prática:** repetição só quando o pedido é o mesmo, comparado aparado nas pontas. Chave reusada com pedido diferente é **recusa tipada** (conflito), antes de qualquer chamada paga: com chave única não existe "seguir como turno novo". Ao endurecer a guarda, leia a intenção dos casos existentes — um fixture descuidado pode estar codificando o comportamento frouxo.

### 8.7 Filtro de conteúdo é opt-in, e o bloqueio depois de gerar ainda cobra

- **Sintoma:** sem o filtro configurado, um pedido impróprio recebe 200 com uma recusa educada do próprio modelo — indistinguível de resposta boa. Com o filtro, o bloqueio de saída chega como erro HTTP e o consumo daquela chamada some do extrato.
- **Causa:** num serviço de orquestração gerenciado, o módulo de filtro só roda se for declarado no pedido. O filtro de **saída** reprova depois de o modelo gerar — a chamada custou —, e o corpo do erro ainda traz os contadores de consumo.
- **Regra prática:** o filtro é declarado por operação no registry, e o que fica sem filtro leva o motivo escrito. Bloqueio é **resultado tipado e registrado** — tratá-lo como exceção desfaz a transação e leva o registro junto. O consumo da chamada reprovada é apurado. E contador de consumo ausente ou parcial na resposta do provedor é falha por campo, nunca `|| 0`.

### 8.8 Transação aberta durante a geração prende o pool — e o produto inteiro para por causa da IA

- **Sintoma:** com algumas conversas em andamento, requisições que nada têm a ver com IA começam a falhar por tempo de aquisição de conexão.
- **Causa:** a chamada ao modelo leva segundos e acontece dentro da transação do request; cada geração em voo segura uma conexão do pool até terminar.
- **Regra prática:** conferência de teto, gravação e apuração usam transações **curtas e próprias**, antes e depois da chamada; nenhuma conexão fica retida durante a geração. Dimensionamento do pool: item 2.2.

### 8.9 Prompt publicado editado no lugar: o cache serve o texto antigo e o registro passa a mentir

- **Sintoma:** depois de "um ajuste pequeno" no prompt, parte das respostas segue vindo com a redação antiga; e o registro de geração aponta a mesma versão para textos produzidos por prompts diferentes.
- **Causa:** a **versão** do prompt está na chave do cache e no registro de geração; o **texto** não. Editar o arquivo da versão publicada muda o comportamento sem mudar a identidade.
- **Regra prática:** o par (identificador, versão) é imutável — texto novo é versão nova, e o call site passa a apontá-la. A trava de hash torna isso executável: `npm run lint:ai` reprova prompt publicado alterado ([ai-capabilities.md](ai-capabilities.md) §8.2).

### 8.10 Recurso de plataforma recém-habilitado responde erro opaco por horas

- **Sintoma:** logo depois de habilitar um recurso gerenciado de IA (recuperação de documentos, por exemplo), toda chamada a ele responde erro interno genérico, por horas, enquanto o estado administrativo diz que o provisionamento terminou. Alterações administrativas no mesmo período são recusadas por conflito.
- **Causa:** o provisionamento é assíncrono e longo, e o estado administrativo não cobre aquele passo. O erro genérico é o que o gateway responde durante a janela.
- **Regra prática:** antes de concluir "a capacidade não existe nesta conta ou região", repita **a mesma requisição** depois da janela — e só então investigue cabeçalhos e payload. O código trata erro de servidor de recurso opcional como degradação com espera, nunca como falha da operação inteira. O recurso é habilitado no provisionamento do ambiente, não na primeira chamada. Disponibilidade por região: item 4.4.

## 9. Como registrar uma armadilha nova

1. Escolha a seção temática (§2–§8) e acrescente um subitem numerado com título de uma linha que resuma a armadilha.
2. Preencha o formato fixo — **Sintoma**, **Causa**, **Regra prática** — nessa ordem. Generalize: nada de nomes de entidades, apps ou serviços específicos do seu domínio; a armadilha precisa fazer sentido para o próximo projeto.
3. Se a regra prática merece virar norma permanente, proponha também a mudança no guia correspondente ([cap-backend.md](cap-backend.md), [ui5-frontend.md](ui5-frontend.md) ou [testing.md](testing.md)) e apenas referencie daqui.
4. Rode `npm run lint:docs` (valida links e regenera a checagem do índice) antes de concluir.

Checklist de qualidade do item novo:

- [ ] O item tem Sintoma, Causa e Regra prática, nesta ordem.
- [ ] O sintoma é observável (log, tela, saída de comando) — dá para reconhecer o problema só pelo texto.
- [ ] A regra prática é acionável e verificável (comando, padrão de código ou grep).
- [ ] O conteúdo está generalizado: nenhum nome de entidade/app/serviço específico de um domínio.
- [ ] O título resume a armadilha em uma linha e o item está na seção temática certa.
- [ ] Links relativos resolvem (`npm run lint:docs` verde).
- [ ] O documento pode ser lido isoladamente por uma IA.

## 10. Fontes normativas

- [ai-capabilities.md](ai-capabilities.md) — normas das capacidades de IA (porta de modelo, prompts, avaliação, snapshot); as armadilhas da §8 são o que as motivou.
- [cap-backend.md](cap-backend.md) — normas do backend CAP (handlers, validação, SQL cru delega os detalhes finos para cá).
- [ui5-frontend.md](ui5-frontend.md) — normas UI5/Fiori e o pipeline de build `webapp/` → `dist/`.
- [testing.md](testing.md) — pirâmide de testes, contrato de saída 0/42/FAIL e como criar suítes novas.
- [../api/00_Contrato_de_Erro.md](../api/00_Contrato_de_Erro.md) — envelope de erro padronizado (códigos estáveis e chaves i18n usados nos asserts).
- [../process/PROMPT_GUIDE.md](../process/PROMPT_GUIDE.md) — Diretivas fixas de implementação (leitura antes de escrita; contrato de lib externa conferido na fonte) e validação Estática+Runtime por etapa.
- [../process/PLAN_GUIDE.md](../process/PLAN_GUIDE.md) — cadeia de observação e tabela de corrida para concorrência.
- [../process/DT_GUIDE.md](../process/DT_GUIDE.md) — ciclo de dívida técnica, incluindo a dívida de validação runtime pendente.
- [../../.claude/agents/revisor-adversarial.md](../../.claude/agents/revisor-adversarial.md) — subagent de revisão adversarial (item 7.2).

## Lições do produto (L1–L10) — herança da referência Sentinel

Requisitos pagos pela operação do produto de referência, absorvidos pelo MAV Context Engine **como especificação, nunca como código portado** ([PLAN master §1.4](../work/PLAN_CTX_MASTER.md)). Cada lição tem caso de prova na suíte TC-CTX-11 do gate final.

### L1 — Envio sem prova gera falso SENT

**Sintoma:** entregas marcadas `SENT` que nunca chegaram. **Causa:** cliente de e-mail resolve sem lançar em erro SMTP; aceite sem `messageId` existe. **Requisito:** `SENT` só com identificador real do canal; aceito-sem-id é estado próprio tipado; id interno nunca ocupa o campo de correlação.

### L2 — Upload antes do registro deixa bytes órfãos

**Sintoma:** objetos no bucket sem dono, invisíveis e cobrados. **Causa:** registro do artefato após o upload, em best-effort. **Requisito:** registry-first (catalogar antes do primeiro byte); falha de registro aborta o job; sweep de reconciliação por prefixo.

### L3 — Janela por "dia fechado" trava a cadência

**Sintoma:** leitura 1×/dia por construção; re-leitura cara. **Causa:** janela derivada de data-calendário, não de watermark. **Requisito:** watermark deslizante + overlap + idempotência por UNIQUE — janela reprocessável.

### L4 — Fila sem fencing re-executa job vivo

**Sintoma:** job duplicado após lease vencido; teto de runtime que não age. **Causa:** lease sem fencing por dono; teto fora da linha do job (o poll fica bloqueado durante a execução). **Requisito:** claim atômico, fencing por dono em toda escrita de fecho, teto de runtime na própria linha, reaper, devolução no SIGTERM.

### L5 — SQL cru tem contratos traiçoeiros de adaptador

**Sintoma:** `r.ID` undefined; DML "sem resultado". **Causa:** casing de colunas e shape de retorno variam por adaptador. **Requisito:** caminho de negócio só via CQL/CDS; SQL nativo restrito à lib de fila, com teste de contrato próprio.

### L6 — Retenção sem clamp e sem dono

**Sintoma:** dado que nunca expira (custo) ou expira cedo demais (perda). **Causa:** retenção implícita, sem dono de execução. **Requisito:** retenção por entidade com clamp declarado; no storage, `expiresAt` obrigatório por tier; janitor + expurgo de tenant como únicos apagadores.

### L7 — Dois leitores sem orçamento comum estouram a fonte

**Sintoma:** 429/bloqueio na API de origem quando varredura e extração coincidem. **Causa:** tetos por worker que não limitam a soma. **Requisito:** token bucket de páginas por fonte, compartilhado por todos os leitores.

### L8 — Guard sem call site é gap com aparência de fechado

**Sintoma:** mecanismo declarado pronto, inerte em runtime; suíte verde não pega hang assíncrono pós-onda de fixes. **Causa:** guarda criada sem chamador; validação só estática. **Requisito:** checklist exige arquivo:linha da guarda E do call site; revisão adversarial obrigatória após onda paralela.

### L9 — Configuração sensível como texto solto

**Sintoma:** destino de notificação errado por typo em param genérico. **Causa:** config chave-valor sem tipo nem validação. **Requisito:** destinos e parâmetros tipados no modelo e na UI, validados no service.

### L10 — Enum/validação só no cliente vaza pelo backend

**Sintoma:** valor fora do domínio persistido em silêncio. **Causa:** validação apenas na UI; runtime não valida enum server-side por padrão. **Requisito:** toda validação de domínio no service; UI nunca é barreira.

### Instanciação — o init substitui placeholders também em docs que os documentam

**Sintoma:** após `init-project.js`, documentos que citavam os literais de placeholder como texto (PLAN/PROMPT da própria instanciação) ficam sem sentido — inclusive greps de validação que passam a casar com o nome novo em todo o repo. **Causa:** o script substitui em TODOS os arquivos de texto, sem distinguir código de documentação (tokens escapados em regex, como `mav\.novoprojeto`, sobrevivem; os não escapados, não). **Requisito:** docs que precisem citar os placeholders devem fazê-lo ciente da substituição (grafia restaurada pós-init + exclusão explícita nos greps de validação) — descoberto na execução da F0 deste produto (finding F4 do `PROMPT_CTX_FUNDACAO`).
