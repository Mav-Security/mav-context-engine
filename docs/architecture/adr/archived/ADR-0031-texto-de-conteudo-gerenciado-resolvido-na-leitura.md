# ADR-0031 — Texto de conteúdo gerenciado resolvido na leitura

O texto de content pack fica gravado SÓ em pt no container; o service troca por `{pt, en}` do catálogo built-in na leitura, quando o gravado é o pt intocado.

## Contexto

Content packs são conteúdo gerenciado pela MAV instalado no container de cada assinante: o `pack-sync` **grava** `name`/`description` das regras e da matriz gerenciada nas colunas existentes na instalação e no sync ([ADR-0022](../ADR-0022-content-packs-built-in-sync-e-copia.md)). O produto promete duas línguas (norma de UI; contrato de erro §4–§5), mas texto gravado congela o idioma da instalação: o cliente com a tela em inglês vê a baseline inteira em português (DT-CTX-I18N-BACKEND-01).

Três forças restringem a solução: (1) o texto pt gravado é **fonte operacional** — unicidade de nome, casamento do `syncPlan` com legado e logs dependem dele; (2) upgrade de schema em produto multitenant custa um `cds-mtx upgrade '*'` de frota inteira ([ADR-0014](../ADR-0014-hana-cloud-e-cds-mtxs.md)) — caro demais para texto que a MAV controla no catálogo; (3) o padrão de texto bilíngue **já existe e está provado** no catálogo de tipos de sistema: forma `{pt, en}` no recurso estático + `srv/lib/i18n-content.js` (`resolveLocale`/`pickText`) + resolução por `req.locale` no handler ([ADR-0027](../ADR-0027-sistemas-como-ancora-de-fontes.md)).

A cópia do cliente (`origin: USER`, [ADR-0022](../ADR-0022-content-packs-built-in-sync-e-copia.md)) é um caso à parte: depois de copiada, o texto é DO CLIENTE — traduzi-la seria reescrever conteúdo que ele pode ter editado.

## Decisão

Adotamos **resolução na leitura** para o texto de conteúdo gerenciado, com o banco permanecendo monolíngue em pt:

1. **O catálogo built-in é a fonte bilíngue**: os campos de texto do JSON do pack (`srv/packs/*.json` — `name`/`description` do pack e de cada regra) adotam a forma `{ "pt": "…", "en": "…" }`, a mesma do catálogo de tipos. Valores de receita (`field`, `operator`, `value`) permanecem literais.
2. **O banco grava SÓ pt**: instalação e sync continuam escrevendo o texto pt (`ptText`) nas colunas existentes. Nenhum schema change, nenhuma tabela `_texts`, nenhuma coluna por idioma.
3. **O service troca na leitura, condicionalmente**: no `after('READ')` de `Rules` (linha `origin='PACK'`, casada por `ruleKey`) e de `RuleMatrices` (`origin='MAV'`, casada pelo texto pt do pack), **se** o valor gravado é exatamente o pt do catálogo, serve-se `pickText({pt,en}, locale)`; texto divergente = o cliente renomeou → serve-se o gravado, sem swap. `listContentPacks` resolve `name` por `pickText` com o locale do request.
4. **Escopo**: vale para o texto de conteúdo gerenciado servido pela API (`Rules`/`RuleMatrices`/`listContentPacks`). **NÃO vale** para cópias `origin: USER` (texto é do cliente), para trilhas históricas (`RuleVersions.note`, logs, `lastSyncOutcome`) nem para consultas SQL diretas ao container — essas superfícies continuam pt.
5. **Idioma novo** = acrescentar a chave no JSON do pack e na allowlist de `i18n-content.js` — sem migração de dados, sem upgrade de frota.

## Alternativas rejeitadas

### Elementos `localized` do CDS

- **Descrição:** marcar `name`/`description` como `localized`, deixando o CAP criar tabelas `_texts` e resolver por locale nativamente.
- **Motivo da rejeição:** schema change + upgrade de frota inteira (toda subaccount assinante) para servir texto que a MAV já tem no catálogo built-in; a mecânica `_texts` existe para conteúdo editável por locale pelo usuário, não para conteúdo gerenciado cuja fonte é um arquivo versionado no produto.

### Colunas `name_en`/`description_en`

- **Descrição:** acrescentar colunas por idioma às entidades e gravar as duas línguas na instalação.
- **Motivo da rejeição:** congela o idioma na instalação (pack já instalado exigiria backfill a cada correção de texto); a cópia `origin: USER` herdaria colunas `_en` órfãs sem semântica; cada idioma futuro é nova coluna + migração — o custo cresce com o produto, enquanto na leitura ele é constante.

## Consequências

### Positivas

- Zero schema change e zero upgrade de frota — a entrega é código de service + recursos de arquivo.
- Correção/tradução de texto gerenciado passa a valer no próximo release do catálogo, sem tocar dado de tenant.
- Regime único e declarado para a cópia do cliente: `origin: USER` serve sempre o texto gravado — nenhuma tradução sobrescreve conteúdo do cliente.
- A unicidade, o `syncPlan` e os logs continuam operando sobre um texto estável (pt) — nenhum caminho operacional muda.

### Negativas e custos aceitos

- **Drift de catálogo:** se uma versão futura do pack alterar o texto pt de um campo, o gravado antigo deixa de casar com o catálogo e aquele campo degrada para pt até o `pack-sync` re-sincronizar texto intocado — raro, legível e sem perda de função.
- **Custo por leitura:** a comparação linha a linha (via índice em memória por `ruleKey`/texto) roda em toda página de `Rules`/`RuleMatrices` — O(n) da página, aceito por ser lookup de `Map` sobre poucas dezenas de linhas gerenciadas.
- **SQL direto vê só pt:** relatórios e diagnósticos que leem o container sem passar pelo service não enxergam o en — consequência deliberada do banco monolíngue, documentada na API.

## Status

Substituída por [ADR-0032](../ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md) — arquivada em 2026-08-16.

Foi Aceita em 2026-08-15 e implementada; um dia depois o operador corrigiu o idioma canônico do banco de `pt` para `en` (inglês é o idioma universal do produto; português é o que só a MAV usa). A mecânica que este ADR fixou — catálogo bilíngue, resolução na LEITURA, swap condicional, cópia do cliente intocada, zero schema change — **sobrevive inteira** no sucessor; o que mudou foi qual idioma é o canônico gravado e o padrão de resposta.
