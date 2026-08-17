# PLAN — i18n do backend: mensagens de erro e texto de pack bilíngues (pt/en)

**TL;DR:** Materializar os bundles `_i18n/messages*.properties` que o [contrato de erro §4–§5](../../api/00_Contrato_de_Erro.md) especifica e que hoje não existem, plugá-los como camada **lazy** sobre o mapa pt-BR embutido de `srv/lib/errors.js` (o seam já está previsto no header do módulo), converter os 16 call sites de `{detail}` em texto pronto para chaves de fragmento, e servir os 14 campos de texto do content pack no locale do request por resolução **na leitura** (padrão `{pt, en}` já provado no catálogo de tipos). Resultado observável: o mesmo request com `Accept-Language: en` devolve `error.code` idêntico e `message` em inglês; `GET /main/Rules` com `en` mostra as regras de baseline em inglês enquanto o banco continua gravado em pt. Fecha as frentes 1 e 3 da DT-CTX-I18N-BACKEND-01; o resíduo (digest/e-mail, `Jobs.lastError`, `[TRUNCADO]`, notas de versão) fica declarado.
**Status:** Executado *(aprovado pelo operador em 2026-08-15, no mesmo ato em que autorizou a criação e o aceite do [ADR-0031](../../architecture/adr/archived/ADR-0031-texto-de-conteudo-gerenciado-resolvido-na-leitura.md) — a trava de ADR desta linha está satisfeita)*
**Dependências:** contrato de `srv/lib/i18n-content.js` e das suítes `test/lib/test-i18n-content.js`/`test-system-types.js` — entregues pelo par F7 [PLAN_CTX_UI_WORKZONE](../done/PLAN_CTX_UI_WORKZONE.md), **arquivado** (re-verificado em 2026-08-15) · **ordem da onda satisfeita**: [PLAN_CTX_GUARDRAILS_CUD](../done/PLAN_CTX_GUARDRAILS_CUD.md) e [PLAN_CTX_OCP_MOTOR](../done/PLAN_CTX_OCP_MOTOR.md) executaram e acrescentaram suas chaves a `MESSAGES` (38 → **42** na re-medição de 2026-08-15) — os bundles nascem com o conjunto FINAL, contado na ETAPA 0 · **[ADR-0031](../../architecture/adr/archived/ADR-0031-texto-de-conteudo-gerenciado-resolvido-na-leitura.md) (Aceita 2026-08-15)** registra a decisão estrutural do §3.4.
**Escopo:** Service (`srv/service.js`, `srv/lib/`) | Recursos i18n (`_i18n/`, `srv/packs/`) | Testes | Docs de API. **Sem schema change. Sem frontend** (mudança de service — §9 omitida; o elo do shell está declarado em §5.2).

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-08-16 (nota de fecho)
>
> **Entregue e provado:** os bundles que o contrato de erro §5 descrevia e que **nunca existiram** passaram a existir com 59 chaves cada (42 códigos + 17 fragmentos `detail_*`), gerados a partir do próprio mapa embutido — o pt é byte a byte o mesmo, e é isso que a suíte cobra. `buildError` resolve `bundle → mapa pt → chave crua`, o helper `msg()` substituiu os 16 call sites que congelavam português no handler, e o texto de content pack passou a `{pt, en}` com troca **na leitura** ([ADR-0031](../../architecture/adr/archived/ADR-0031-texto-de-conteudo-gerenciado-resolvido-na-leitura.md)). Suíte **36/36 pass** (baseline 34 + `test-messages` + `test-error-locale`), `npm run lint`/`lint:docs`/`cds compile` verdes, 5 mutações discriminadoras com revert por hash. **Runtime no DEV:** no droplet, `cds.tx({locale:'en'})` devolve inglês, `'pt'` português, **`'ja'` português** (allowlist, nunca o default do framework) e sem contexto português — sem override explícito, que era a premissa do GATE; o container do tenant continua com as 6 regras de pack, a matriz gerenciada e o `ContentPacks` **em português**, provando que o swap de leitura não vazou para a escrita.
>
> **Na mesma janela, 5 DTs fechadas** (3 da triagem de "prontas para resolução" + 2 de runtime): `UPSERT-PACK-GUARD` (a action contornava a imutabilidade do conteúdo gerenciado), `GUARD-BATCH` (4 guards liam `req.data` de um array — o de destinatário estava **inerte, gravando endereço inválido**), `SETTINGS-CREATE-TRAIL` (desligar a notificação pela primeira vez é um CREATE e ficava sem autor), `PURGE-SETTINGS` (o expurgo não limpava `TenantSettings`; a função deployada foi executada contra o HANA real e o resíduo de 2026-08-09 deixou de existir) e a pendência de runtime desta entrega.
>
> **O que a execução ensinou sobre ESTE PLAN:**
> 1. **O §4.4 mapeou as escritas de texto de pack só no `pack-sync.js`, e faltava o caminho de INSTALAÇÃO.** `installContentPack` (mais o `copyRule`) tem 4 escritas próprias que gravariam `[object Object]` no tenant — 4 casos de suítes existentes quebraram no primeiro `npm test` depois da conversão. **Regra que fica:** ao mudar a FORMA de um dado do catálogo, o inventário de escritores se faz por `grep` do campo, não pela memória de quem escreveu o PLAN.
> 2. **O eixo anti-órfã nasceu satisfeito por prosa.** O scanner de `msg('<chave>')` contava menção em comentário: o exemplo no JSDoc do próprio `msg` mascarou uma chave, e o eixo que existe para provar "declarar é ligar" teria virado decoração. Passou a remover comentários antes de varrer. **Regra que fica:** varredura de call site ignora comentário, ou não é varredura de call site.
> 3. **A mutação prescrita não era discriminada pelo caso prescrito.** `M-I18N-1` (allowlist devolvendo o tag cru) não derruba o TC-I18N-2: o fallback ao bundle base entrega o mesmo português. Quem morde é a suíte unitária de `i18n-content` — só rodar a bateria INTEIRA mostrou isso. **Regra que fica:** mutação se mede contra `npm test`, nunca contra a suíte que se espera ver falhar.
> 4. **O gate de empacotamento valeu o que custou.** Antes de qualquer deploy, `npm run build` provou que os 3 `.properties` vão para `gen/srv/_i18n/` e que o `errors.js` buildado resolve o caminho do droplet — se o `cds build` os tivesse deixado para trás, a entrega inteira nasceria inerte em produção com todas as suítes verdes.
> 5. **A decisão do ADR-0031 (banco monolíngue) se paga na primeira leitura do banco.** O elo que mais informa não é o texto traduzido na API: é o `SELECT` mostrando português no container enquanto a API responde inglês. É ele que separa "traduziu" de "reescreveu o dado do cliente".
>
> **Correção posterior — 2026-08-17 ([ADR-0032](../../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md), que substitui o ADR-0031).** A nota acima descreve a entrega como ela foi executada. Antes do commit, o operador corrigiu **qual** é o idioma canônico: o padrão do produto e o texto gravado no banco passaram a ser **inglês** (idioma universal), com o português mantido de primeira classe — bundle e catálogo completos — justamente para exercitar a resolução de idioma. O que a entrega provou continua valendo, com os idiomas trocados de papel: o banco segue **monolíngue**, o swap continua **só de leitura**, e a condição do swap passou a aceitar **qualquer** idioma registrado do catálogo — é isso que migra sem script o tenant que já tinha o texto gravado em pt. Detalhe e prova no [ADR-0032](../../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md) e na [RESOLVIDA §11](DIVIDA_TECNICA_RESOLVIDA.md).


**Arquivos afetados:**
- `_i18n/messages.properties`, `_i18n/messages_pt.properties`, `_i18n/messages_en.properties` — **NOVOS**: mesmo conjunto de chaves nos 3 = **toda** chave de `MESSAGES` (**42** na re-medição de 2026-08-15, já com as chaves de [PLAN_CTX_GUARDRAILS_CUD](../done/PLAN_CTX_GUARDRAILS_CUD.md) e [PLAN_CTX_OCP_MOTOR](../done/PLAN_CTX_OCP_MOTOR.md)) + 17 fragmentos `detail_*`; o total é **contado na execução**, nunca fixado no PLAN
- `srv/lib/messages.js` — **NOVO**: leitura lazy dos bundles + `resolveTemplate(key, localeOverride)` + locale corrente via `cds.context` tardio
- `srv/lib/errors.js` — seam em `buildError` (bundle antes do mapa embutido) + export `msg(key, params, localeOverride)`; header atualizado
- `srv/service.js` — 13 call sites de `{detail}` viram `msg('detail_…')`; `after('READ', Rules/RuleMatrices)` com swap condicional de texto de pack; `listContentPacks` localizado por `req.locale`
- `srv/lib/notify/mail-channel.js` — 3 call sites de `{detail}` viram `msg('detail_…')`
- `srv/lib/content-packs.js` — aceita `{pt, en}` em `name`/`description`, helper `ptText`, índice de texto por `ruleKey`, `syncPlan` casando legacy por texto pt
- `srv/lib/pack-sync.js` — grava **pt** (via `ptText`) nos 4 pontos de escrita de texto
- `srv/packs/btp-audit-baseline.v1.json` — os 14 campos de texto passam à forma `{pt, en}`
- `test/lib/test-messages.js`, `test/integration/test-error-locale.js` — **NOVOS**; ajustes pontuais em `test/lib/test-pack-sync.js`
- `docs/api/00_Contrato_de_Erro.md` — §4 corrigido para o contrato medido (header ausente → `en`), §5 ganha a família `detail_*`

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Harvest = adaptação, nunca import** ([PLAN_CTX_MASTER](../PLAN_CTX_MASTER.md) §1.5/P1). A lição do `sentinel/srv/lib/service-messages.js` entra como **requisito** (bundle lazy), não como cópia: aquele módulo usa `cds.i18n.bundle4`, que este repo rejeita de propósito (P3) | `grep -rn "sentinel/" srv/` continua 0; nosso loader lê `.properties` com `fs`, sem `cds.i18n` |
| P2 | O [contrato de erro §4–§5](../../api/00_Contrato_de_Erro.md) é a **spec** desta entrega — nomes de arquivo, assinatura `msg(key, params, localeOverride)`, allowlist explícita, placeholder literal quando falta param, chave crua quando falta template | Nenhuma dessas regras é redecidida aqui; onde o contrato diverge do medido (header ausente), corrige-se o **doc**, não se sniffa header (decisão já registrada em `srv/lib/i18n-content.js:32-38`) |
| P3 | **Desenho do `errors.js` é mantido** (header, `srv/lib/errors.js:13-16`): mapa pt-BR embutido é fallback, bundle é camada opcional por cima; o módulo permanece carregável com `require` direto, **sem `npm install` e sem boot do CAP** | Nenhuma dependência dura nova em `errors.js`; `@sap/cds` só via `require` tardio em try/catch dentro de função |
| P4 | **Bundle resolvido na PRIMEIRA mensagem, nunca no require** — lição paga na referência (`sentinel/srv/lib/service-messages.js`, header: resolver no topo fazia todo módulo importador herdar dependência de boot do CAP e estourar o harness de unit test) | `require('./messages')` não toca disco; a leitura dos `.properties` acontece dentro de `resolveTemplate`, com cache e falha → `null` (cai no mapa embutido) |
| P5 | **`error.code` é estável** (contrato §1.1): tradução muda só `message`; `code` e status HTTP são idênticos em qualquer locale | Teste discriminador exige `code` igual e `message` diferente entre pt e en (TC-I18N-1) |
| P6 | **Invariante 11 do `AGENTS.md`**: nada entra sem consumidor. Toda chave criada nos bundles tem call site ativo; nenhuma chave "para o futuro" | Paridade cobrada nos dois sentidos: chave de bundle sem uso é tão vermelha quanto uso sem chave (TC-I18N-3) |
| P7 | **Escopo = superfícies resolvidas por request** (erros + packs). Digest/e-mail (idioma do destinatário não modelado), `Jobs.lastError`, marca `[TRUNCADO]` do Excel, notas de `RuleVersions` e os `detail` dinâmicos de `rule-evaluator.js`/`content-packs.js` ficam FORA — resíduo declarado em §6/R6 | A DT-CTX-I18N-BACKEND-01 vira `⚠️ PARCIAL`, reescrita e reduzida ao resíduo (rito do `DT_GUIDE`) — nunca fechada em silêncio |
| P8 | **Fonte única de resolução de locale é `srv/lib/i18n-content.js`** (`resolveLocale`, allowlist `{pt, en}`, default `pt`) — já testada em `test/lib/test-i18n-content.js` | `messages.js` importa e reusa; proibido duplicar allowlist ou normalização |

### 0.1 Correção de premissa herdada

Dois números do levantamento (health-check MCE×Sentinel de 2026-08-10/11, `../temp/healthcheck-mce-vs-sentinel/06` — **fora do repositório**, diretório irmão de `mav-context-engine/`, por isso citado em code span e nunca como link — e a própria DT) defasaram com o working tree:

- **"36 mensagens de `errors.js`" — 38 na redação; 42 na re-medição de 2026-08-15** (pós GUARDRAILS_CUD: `entity_duplicate_key`, `entity_has_children`, `payload_property_unknown`; pós OCP_MOTOR: `notify_unknown_channel`): `sed -n '32,120p' srv/lib/errors.js | grep -cE "^  [a-z_]+:"` → `42`. O número é re-contado na ETAPA 0 do PROMPT — os bundles nascem com o conjunto medido lá.
- **"16 fragmentos (13 em `srv/service.js`, 3 em `mail-channel.js`)" — são 16 call sites, mas 17 templates**: o ternário de `srv/service.js:1046-1048` carrega **dois** textos (`regra nova…`/`remover regra…`). Os 13 call sites: `service.js:667, 1000, 1031, 1046, 1341, 1344, 1347, 1391, 1396, 1453, 1454, 1456, 1461`; os 3 de `mail-channel.js`: `:107, :113, :128`.

---

## 1. Contexto

### 1.1 Estado atual

- `errors.js` resolve toda `message` de um mapa pt-BR embutido (`MESSAGES`, `srv/lib/errors.js:32-97`, 38 templates) — o header do próprio módulo (`:13-16`) declara o bundle `_i18n/messages*.properties` como camada opcional **que nunca foi construída**: `ls _i18n` → inexistente; `find . -name "messages*.properties"` (fora de `node_modules/`) → 0.
- 16 call sites interpolam texto pt pronto no `{detail}` (§0.1) — exatamente o anti-padrão que o contrato §10 proíbe ("texto de erro hardcoded no handler").
- O texto do content pack é **gravado** no container do assinante na instalação: `pack-sync.js:454-455` (name/description das regras), `:279-280` (name/description da matriz gerenciada). O JSON do pack (`srv/packs/btp-audit-baseline.v1.json`) tem 14 campos de texto monolíngues (2 do pack + 6 regras × 2). `listContentPacks` (`srv/service.js:1761-1764`) devolve `p.name` cru.
- O caminho certo **já existe e está provado** para o catálogo de tipos: forma `{pt, en}` + `srv/lib/i18n-content.js` (`resolveLocale`/`pickText`/`translationViolations`) + `listTypes(req.locale)` no handler (`srv/service.js:1669`) + paridade cobrada por teste (`test/lib/test-system-types.js:164-224`). O helper foi escrito sem dependências justamente para o `errors.js` ser "o próximo consumidor natural" (`i18n-content.js:41-42`).
- Contrato medido do `req.locale` (registrado em `i18n-content.js:24-38`): `pt-BR`→`pt`, `ja-JP`→`ja`, header **ausente** → `en` — divergindo da tabela §4 do contrato de erro, que promete pt sem header.

### 1.2 Problema

Cliente com a tela em inglês recebe **toda** mensagem de erro, **todo** nome/descrição de regra de baseline e o catálogo de packs em português (DT-CTX-I18N-BACKEND-01, [detalhe na CONSOLIDADA §8](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md)). O produto promete duas línguas (norma de UI, contrato de erro §4-5) e entrega uma na metade da superfície — e o documento de contrato descreve arquivos que não existem, mandando o próximo leitor depurar o roteador (§9 do contrato) atrás de um defeito que está no `errors.js`.

### 1.3 Objetivo (verificável)

- `POST /main/…` inválido com `Accept-Language: en` → mesmo `error.code`/status de hoje, `message` em inglês; com `pt-BR` → em português; com `ja-JP` → português (allowlist, nunca o default do framework).
- `GET /main/Rules` com `Accept-Language: en` → regras `origin='PACK'` não renomeadas com `name`/`description` em inglês; SQL bruto no container mostra os mesmos registros **em pt** (a resolução é na leitura).
- `ls _i18n/` → 3 arquivos; suíte de paridade verde; suíte completa sem regressão.

---

## 2. Modelo de dados

**Sem schema change.** Texto de pack continua gravado em pt nas colunas existentes (decisão §3.4); os bundles e a forma `{pt, en}` do JSON do pack são recursos de arquivo, não de banco.

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `Rules` (name, description, origin, ruleKey) | **Existente** | `db/schema.cds`, `entity Rules` (hoje `:185`) |
| `RuleMatrices` (name, description, origin) | **Existente** | `db/schema.cds`, `entity RuleMatrices` (hoje `:225`) |
| `RuleVersions.note` (resíduo, não tocado) | **Existente** | `db/schema.cds`, `entity RuleVersions` (elemento `note`) |
| `ContentPacks` | **Existente** | `db/schema.cds`, `entity ContentPacks` (hoje `:356`) |
| `_i18n/messages*.properties` (3) | **NOVOS (criados neste PLAN)** | raiz do repo, `_i18n/` |
| `srv/lib/messages.js` | **NOVO (criado neste PLAN)** | `srv/lib/` |
| `test/lib/test-messages.js`, `test/integration/test-error-locale.js` | **NOVOS (criados neste PLAN)** | `test/` |
| `msg(key, params, localeOverride)` | **NOVA (criada neste PLAN)** | `srv/lib/errors.js` |
| `resolveTemplate` / `currentLocale` / `parseProperties` | **NOVAS (criadas neste PLAN)** | `srv/lib/messages.js` |
| `ptText` / `localizedTextIndex` | **NOVAS (criadas neste PLAN)** | `srv/lib/content-packs.js` |
| `resolveLocale` | **Existente** | `srv/lib/i18n-content.js:72` |
| `pickText` | **Existente** | `srv/lib/i18n-content.js:100` |
| `translationViolations` | **Existente** | `srv/lib/i18n-content.js:135` |

> **Âncoras de linha de `db/schema.cds`:** [PLAN_CTX_RETENCAO_DADOS](../done/PLAN_CTX_RETENCAO_DADOS.md) (enum `JobKind`, `Notifications`) e [PLAN_CTX_GUARDRAILS_CUD](../done/PLAN_CTX_GUARDRAILS_CUD.md) inserem linhas acima destas entidades na mesma onda; a âncora **nominal** (`entity <Nome>`) é a canônica e a etapa 0 do §8 re-valida antes de editar.

---

## 3. Arquitetura — decisões

### 3.1 Decisão central — bundle como camada lazy sobre o mapa embutido

| Critério | **A — bundle `fs` lazy + fallback ao mapa (escolhida)** | B — `cds.i18n.bundle4` | C — segundo mapa EN embutido em `errors.js` |
|---|---|---|---|
| Carregável sem boot do CAP (P3/P4) | Sim — `fs` só na 1ª mensagem, try/catch → mapa | **Não** — `cds.i18n` só existe pós-boot (lição da referência) | Sim |
| Cumpre o contrato §5 (arquivos `.properties`) | Sim | Sim | **Não** — contrato especifica arquivos |
| Idioma novo sem tocar handler (contrato §4.2) | Sim — arquivo novo + allowlist | Sim | Não — editar `errors.js` inteiro |
| Falha de bundle | degrada para pt embutido nos **códigos** de `MESSAGES` (falha contida); o fragmento `detail_*` sai como **chave crua** dentro do `{detail}` (falha visível — contrato §5 regra 4) | chave crua na tela, inclusive nos códigos | n/a |

**Opção B rejeitada:** herda dependência de boot do CAP em todo módulo importador — exatamente o defeito que a referência pagou e documentou. **Opção C rejeitada:** viola o contrato §5 que esta entrega existe para cumprir. **Opção A escolhida:** honra o seam previsto no header do `errors.js`; invariante que a protege: TC-I18N-4 (require de `errors.js` não toca disco; bundle ilegível → mensagem-mãe pt intacta).

**Por que os 17 `detail_*` NÃO entram no mapa embutido `MESSAGES`** (o que tornaria o fallback total): `Object.keys(MESSAGES)` é cobrado como paridade **bidirecional** com a §6 do contrato de erro (códigos) por [PLAN_CTX_GUARDS_COBERTURA](../PLAN_CTX_GUARDS_COBERTURA.md); fragmento não é `error.code` (§3.3) e vive na §5 do contrato. Misturá-los quebraria aquela paridade. Consequência assumida e declarada: com bundle ilegível o `{detail}` degrada para chave crua, não para texto pt.

### 3.2 Locale por request sem mudar assinatura de 40 builders

O locale entra por `cds.context.locale`, lido **tardiamente** dentro de `messages.js` (`require('@sap/cds')` em try/catch dentro de função, cacheado). Fora do CAP (unit test, worker sem request) → `undefined` → `resolveLocale` → `pt`, o comportamento de hoje.

**Rejeitada — passar `req`/locale por parâmetro nos 40 builders:** mudaria a assinatura de todos os call sites do produto para resolver um dado que o CAP já carrega no contexto assíncrono da request. **Rejeitada — sniffar `Accept-Language` cru:** criaria segunda fonte de verdade para a pergunta que `req.locale` já responde (decisão registrada em `i18n-content.js:32-38`).

**Gate de probe (ETAPA 0 do PROMPT):** o contrato medido em `i18n-content.js` é do `req.locale`; a equivalência `cds.context.locale === req.locale` dentro do handler é **assumida e precisa ser medida** antes do seam. Se divergir, `currentLocale()` muda, o desenho não.

### 3.3 `{detail}` vira chave de fragmento `detail_*`

Os 17 templates ganham chaves próprias nos bundles (família `detail_*` — **não** são `error.code`; o code externo continua o da mensagem-mãe). Call site: `extractionWindowInvalid(msg('detail_window_from_missing'))` — `msg` resolve no mesmo locale da mensagem externa (mesma request). **Rejeitada — um `error.code` novo por variante:** mudaria contrato público roteado pelos clientes. **Rejeitada — manter texto pt no call site:** é o anti-padrão §10 do contrato, e congela o idioma no ponto errado da cadeia (§5.5 do contrato).

Chaves (17): `detail_definition_json_malformed`, `detail_matrix_fields_not_editable` `{fields}`, `detail_matrix_whole_pack_content`, `detail_matrix_rule_add_pack_only`, `detail_matrix_rule_remove_pack_only`, `detail_template_empty`, `detail_template_too_long` `{length},{max}`, `detail_template_token_missing` `{token}`, `detail_target_empty`, `detail_target_format`, `detail_window_from_missing`, `detail_window_to_missing`, `detail_window_inverted`, `detail_window_above_ceiling` `{days},{ceiling}`, `detail_channel_destination_missing`, `detail_channel_type_not_mail` `{type}`, `detail_channel_no_valid_recipient`.

### 3.4 Texto de pack — resolução NA LEITURA (registrada como [ADR-0031](../../architecture/adr/archived/ADR-0031-texto-de-conteudo-gerenciado-resolvido-na-leitura.md), Aceita 2026-08-15)

**Decisão estrutural duradoura** (contrato de dados do conteúdo gerenciado): o registro canônico é o **ADR-0031** — este parágrafo é o material que o originou e o detalhe de implementação que o PROMPT executa. Opções levantadas, com a recomendação (a aceita no ADR):

| Critério | **(b) resolver na leitura por `ruleKey`/texto do catálogo (recomendada)** | (a) elementos `localized` no CDS | (c) colunas `name_en`/`description_en` |
|---|---|---|---|
| Schema change / upgrade de frota | **Nenhum** | Sim (tabelas `_texts` + extend em todo container) | Sim (colunas novas) |
| Língua congela na instalação | Não — o catálogo built-in é a fonte na leitura | Não | Sim, para packs já instalados (backfill) |
| Regime da cópia (`origin: USER`) | Cópia é do cliente, serve texto gravado — regime único e declarado | Idem | Cópia herdaria colunas _en órfãs |
| Idioma novo | Editar o JSON do pack | Migração de dados | Coluna nova por idioma |

**Recomendação (b):** o pack JSON adota `{pt, en}` (mesma forma do catálogo de tipos); o banco **continua pt** (fonte operacional estável — unicidade, logs, sync casam pelo texto pt); o service faz **swap condicional na leitura**: `after('READ', Rules)` troca `name`/`description` de linha `origin='PACK'` quando o texto gravado é **exatamente** o pt do catálogo (`ruleKey` → entrada do pack) — texto divergente = o cliente renomeou, serve-se como está. `RuleMatrices origin='MAV'`: mesmo swap, casando pelo texto pt do pack (não há FK de pack na matriz — `entity RuleMatrices` em `db/schema.cds`, âncora nominal por causa da deriva de linha da onda). `listContentPacks` resolve `p.name` com `pickText(p.name, req.locale)`, como o catálogo de tipos já faz.

### 3.5 Tabela de corrida

Não se aplica: nenhum caminho periódico/varredor novo — toda resolução acontece dentro da request que já existia.

### 3.6 Diagrama

```
request (Accept-Language) ──► CAP ──► cds.context.locale ─┐
                                                          ▼
handler ─► builder errors.js ─► buildError(code,…)        │ lazy (1ª msg)
              │                    template = bundle[locale][code]   ◄─ _i18n/messages*.properties
              │                        ?? MESSAGES[code]  (pt embutido, fallback)
              │                        ?? code (chave crua = falha visível)
              └─ msg('detail_*') ──► mesmo caminho, para o {detail}

GET Rules ─► after READ ─► origin='PACK' && texto == pt do catálogo?
                              sim → pickText({pt,en}, locale)   não → texto gravado
```

---

## 4. Implementação

### 4.1 `srv/lib/messages.js` — NOVO (completo)

```js
'use strict';
// messages.js — camada de bundle do contrato de erro (§4-§5) sobre o mapa
// embutido de errors.js. LAZY por lição paga na referência: o bundle é
// resolvido na PRIMEIRA mensagem, nunca no require — resolver no topo faz
// todo módulo importador herdar dependência de boot do CAP e quebra o
// harness de unit test. Sem dependências duras (mesma regra do errors.js).
const fs = require('node:fs');
const path = require('node:path');
const { resolveLocale } = require('./i18n-content'); // só o que é usado — nada de import morto

const I18N_DIR = path.join(__dirname, '..', '..', '_i18n');
const FILES = { base: 'messages.properties', pt: 'messages_pt.properties', en: 'messages_en.properties' };

/** Parser mínimo de .properties: `chave=valor`, `#`/`!` comentam, UTF-8. */
function parseProperties(text) {
  const out = {};
  for (const line of String(text).split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#') || t.startsWith('!')) continue;
    const eq = t.indexOf('=');
    if (eq > 0) out[t.slice(0, eq).trim()] = t.slice(eq + 1).trim();
  }
  return out;
}

let _bundles; // undefined = ainda não carregado; null = falha (fallback: mapa embutido)
function bundles() {
  if (_bundles === undefined) {
    try {
      _bundles = {};
      for (const [tag, file] of Object.entries(FILES)) {
        _bundles[tag] = parseProperties(fs.readFileSync(path.join(I18N_DIR, file), 'utf8'));
      }
    } catch { _bundles = null; } // falha contida: mensagens saem do mapa pt embutido
  }
  return _bundles;
}

/** Locale da request corrente. Fora do CAP → undefined → default pt. */
let _cds; // cache do require tardio
function currentLocale() {
  if (_cds === undefined) { try { _cds = require('@sap/cds'); } catch { _cds = null; } }
  return _cds?.context?.locale;
}

/** Template do bundle para a chave, no locale efetivo; undefined se não há. */
function resolveTemplate(key, localeOverride) {
  const b = bundles();
  if (!b) return undefined;
  const locale = resolveLocale(localeOverride !== undefined ? localeOverride : currentLocale());
  const hit = b[locale] && b[locale][key];
  return hit !== undefined ? hit : (b.base ? b.base[key] : undefined);
}

/** Só para testes: derruba os caches (bundle e cds). */
function _resetForTests() { _bundles = undefined; _cds = undefined; }

module.exports = { resolveTemplate, currentLocale, parseProperties, _resetForTests, I18N_DIR, FILES };
```

### 4.2 `srv/lib/errors.js` — seam + `msg`

```js
// ANTES (srv/lib/errors.js:131-132)
function buildError(code, status, params, messageOverride) {
  const template = messageOverride || MESSAGES[code] || String(code);

// DEPOIS (require de './messages' no topo é barato: nada de disco no load — P4)
const { resolveTemplate } = require('./messages');
function buildError(code, status, params, messageOverride) {
  const template = messageOverride || resolveTemplate(code) || MESSAGES[code] || String(code);

// NOVO export — o helper do contrato §5:
/** Fragmento/mensagem resolvido no locale do request (ou no override). */
function msg(key, params, localeOverride) {
  return interpolate(resolveTemplate(key, localeOverride) ?? MESSAGES[key] ?? String(key), params);
}
```

Header do módulo (`:13-16`): trocar "é camada OPCIONAL" por "a camada existe em `./messages.js`; o mapa abaixo é o fallback".

### 4.3 Call sites de `{detail}` — 13 em `srv/service.js`, 3 em `mail-channel.js`

```js
// ANTES (srv/service.js:1453)
if (!from) return req.reject(extractionWindowInvalid('windowFrom ausente ou não é um instante válido'));
// DEPOIS
if (!from) return req.reject(extractionWindowInvalid(msg('detail_window_from_missing')));

// ANTES (srv/lib/notify/mail-channel.js:113)
throw asError(channelDestinationInvalid(name, `esperado Type MAIL, encontrado '${type || 'desconhecido'}'`));
// DEPOIS
throw asError(channelDestinationInvalid(name, msg('detail_channel_type_not_mail', { type: type || '?' })));
```

Mapa completo site→chave na §3.3; os textos pt atuais migram literalmente para `messages_pt.properties`/`messages.properties`.

`msg` entra no destructuring de `require('./lib/errors')` em `srv/service.js:34` e no `require` correspondente de `srv/lib/notify/mail-channel.js` — sem isso os call sites acima referenciam identificador inexistente.

### 4.4 Packs — forma `{pt, en}` + swap condicional na leitura

- `srv/packs/btp-audit-baseline.v1.json`: os 14 campos (`name`/`description` do pack e das 6 regras) viram `{ "pt": "…", "en": "…" }`. Valores de receita (`field`, `operator`, `value`) permanecem literais.
- `srv/lib/content-packs.js`: `ptText(v) = pickText(v, 'pt')` exportado; `assertValid` aceita string **ou** `{pt,en}` em name/description — nos **dois** pontos que hoje exigem `typeof … === 'string'`: o `name` do pack (`:65`) e o `name` da regra (`:72`); fixtures de teste com string continuam válidas (a paridade do catálogo REAL é cobrada pela suíte, como no system-types); `syncPlan` casa legacy por `ptText(wanted.name)` (`:150-160`); novo `localizedTextIndex()` → `Map(ruleKey → {name, description})` + texto do pack, para o swap.
- **Consumidores que hoje tratam `name` como string e quebram com objeto — os 4 passam por `ptText(...)`.** Sem isso a guarda de nome duplicado do pack fica **inerte** e o `ID` da regra recém-criada volta `undefined`:
  - `content-packs.js:73` — `if (names.has(rule.name)) …` / `names.add(rule.name)`: o `Set` de dedup passa a guardar `ptText(rule.name)`. Dois objetos distintos **nunca** colidem num `Set` — seria guarda inerte, a classe mais perigosa (CONSOLIDADA §8).
  - `content-packs.js:78` e `:84` — interpolam `rule.name` na mensagem (`regra '${rule.name}' sem 'ruleKey'`, `regra '${rule.name}': …`) → `[object Object]` sem `ptText`.
  - `pack-sync.js:470` — `SELECT.one.from(RULES).where({ name: rule.name, pack_packId: inst.packId })`, o fallback de recuperação do `ID` após o INSERT: com objeto no `where` a query não casa e `ruleId` chega `undefined` em `publish(...)` (`:471`).
- `srv/lib/pack-sync.js`: os 4 pontos de escrita gravam pt — `:279-280` (matriz), `:454-455` (regra), e os usos de `rule.name`/`name` em log e `freeMatrixName` passam por `ptText`.
- `srv/service.js` — swap na leitura, com o discriminador garantido e o locale resolvido uma vez:
  - `before('READ', [Rules, RuleMatrices])`: quando `req.query.SELECT.columns` existe e **não** traz `origin`/`ruleKey` (Rules) ou `origin` (matriz), acrescenta as colunas faltantes e registra no `req` (ex.: `req._i18nAdded = [...]`) quais foram acrescentadas. Sem isso, `?$select=name,description` — projeção que a UI e o elo 3 da §5.2 usam, e que não traz `origin` nem `ruleKey` — esconde o discriminador: o swap nunca dispara e a linha volta em pt, lido como defeito.
  - `after('READ', [Rules, RuleMatrices])`: resolve o locale **uma vez por request** — `const lang = resolveLocale(req.locale);`, mesmo padrão de `srv/lib/system-types.js:85`. (`pickText` exige locale **já resolvido**, documentado em `srv/lib/i18n-content.js:97`; passar `req.locale` cru faz `pt-BR` cair no default sem passar pela allowlist, contra P8.) Para linha `origin='PACK'` (Rules, via `ruleKey`) ou `origin='MAV'` (matriz, casando texto), **se** o valor gravado for exatamente o pt do catálogo, substitui por `pickText(entry, lang)`; só troca campo presente na linha e, ao final, **remove** as colunas que o `before` acrescentou (`req._i18nAdded`) — o contrato do `$select` sai intacto para o cliente.
  - `listContentPacks` (`srv/service.js:1758`): a assinatura de hoje é `async () => {` — **`req` não existe no escopo**. Trocar para `async (req) => {`, resolver `const lang = resolveLocale(req.locale);` antes do `.map` e servir `name: pickText(p.name, lang)` (`:1761-1764`).

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Request/ação | Esperado |
|---|---|---|---|---|
| TC-I18N-1 | happy — erro muda de língua | serviço up (`cds.test`) | mesma violação 2× (`Accept-Language: pt-BR` e `en`) | `code` e status idênticos; `message` pt ≠ en; en sem `PT_ONLY_CHARS` |
| TC-I18N-2 | guard — allowlist | idem | `Accept-Language: ja-JP` | `message` em pt (nunca en do framework, nunca chave crua) |
| TC-I18N-3 | paridade tripla + anti-drift | unit, node puro (Setup: varre `srv/**/*.js` atrás de `msg('<chave>')` e dos builders, para o eixo "chave sem consumidor") | carregar 3 bundles + `MESSAGES` | mesmo conjunto de chaves nos 3 — **toda** chave de `MESSAGES` presente nos 3 bundles, contada na execução (nunca número fixo); para os códigos, texto de `messages.properties` **e de `messages_pt.properties`** ≡ `MESSAGES[code]`, byte a byte; chave de bundle sem consumidor → FAIL nomeando |
| TC-I18N-4 | lazy + falha contida | unit, spy em `fs.readFileSync` | `require('./errors')` e só depois 1ª mensagem; depois `_resetForTests` + dir inválido | zero leitura de disco no require; bundle ilegível → mensagem-mãe em pt do mapa embutido **E** `extractionWindowInvalid(msg('detail_window_from_missing'))` devolve a chave crua no `{detail}` (falha visível declarada em §3.1), nunca texto corrompido nem exceção |
| TC-I18N-5 | retrocompat | unit sem CAP | `buildError`/builders sem locale | saída byte a byte igual à de hoje (pt); placeholder sem param permanece literal |
| TC-I18N-6 | fragmentos | unit + grep | 17 chaves `detail_*` | presentes nos 3 bundles; nenhum literal pt restante nos 16 call sites (grep proibitivo do §7) |
| TC-I18N-7a | pack happy — sem `$select` | pack instalado (fixture sync) | `GET Rules` com `en` vs SQL | OData en para PACK não renomeada; `SELECT name FROM MAV_CONTEXT_RULES` continua pt |
| TC-I18N-7b | pack happy — **com `$select`** (caso difícil) | idem | `GET Rules?$select=name,description` com `en` | `name`/`description` em **en** (o `before` acrescentou `origin`/`ruleKey`) **e** a resposta traz **apenas** `name`/`description` — nenhuma coluna acrescentada vaza para o cliente |
| TC-I18N-8 | pack guard — rename do cliente | regra PACK renomeada; regra USER | `GET Rules` com `en` | ambas servem o texto gravado, sem swap |
| TC-I18N-9 | catálogo de packs | — | `listContentPacks` com `en`/`pt` | `name` localizado; `packId`/`version` intactos |
| TC-I18N-10 | paridade do pack | unit | `translationViolations` sobre os 14 campos do JSON real | `[]`; campo mutilado (mutação) → FAIL nomeando campo e idioma |
| TC-I18N-11 | guard — dedup de nome no pack sobrevive ao `{pt,en}` | unit | `assertValid` sobre fixture com dois `name.pt` idênticos | recusa com `content_pack_invalid` nomeando o duplicado (a guarda de `content-packs.js:73` não pode virar inerte) |

Mutações mínimas: **M-I18N-1** (`resolveLocale` devolvendo o tag cru) → TC-I18N-2; **M-I18N-2** (remover fallback ao mapa em `buildError`) → TC-I18N-4; **M-I18N-3** (apagar 1 chave de `messages_en`) → TC-I18N-3; **M-I18N-3b** (alterar 1 texto em `messages_pt.properties`) → TC-I18N-3; **M-I18N-4** (swap incondicional, sem comparar com o pt do catálogo) → TC-I18N-8; **M-I18N-5** (remover o `ptText` do dedup de `content-packs.js:73`) → TC-I18N-11.

**Isolamento de tenant** não ganha caso próprio: a resolução é por request, o swap compara o texto do catálogo built-in com a linha **já lida** do container corrente e não lê nem escreve dado de outro container.

### 5.2 Cadeia de observação — mensagem e texto de pack no idioma da tela

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Request de erro com locale trocado | `POST /main/…` inválido, `Accept-Language: en` → `error.code` de hoje + `message` em inglês; repetir com `pt-BR` → português | igual nos dois → seam de `buildError` não resolveu bundle; conferir probe do `cds.context.locale` (§3.2) |
| 2 | **SQL bruto** — banco permanece pt | `SELECT name, description FROM MAV_CONTEXT_RULES WHERE origin='PACK'` → textos pt do pack | en no banco → o swap vazou para escrita (defeito grave; reverter) |
| 3 | Leitura localizada (com `$select` — o caso difícil de propósito: a projeção não traz `origin` nem `ruleKey`) | `GET /main/Rules?$select=name,description` com `Accept-Language: en` → PACK em en, e a resposta traz só as 2 colunas pedidas | pt → o `before('READ')` não acrescentou `origin`/`ruleKey` (§4.4) ou o `after` não casou (`ruleKey`/comparação); coluna extra na resposta → o `after` não removeu o que o `before` acrescentou |
| 4 | UI renderiza | `ctx-rules`/`ctx-matrices` com o **navegador** em inglês mostram baseline e erros em en | pt na tela com elo 3 verde → header não chegou (contrato §4.3: propagação) |
| 5 | Elo declarado do shell (fora deste repo) | o navegador envia `Accept-Language` sozinho (caso comum coberto); o idioma **escolhido no app** viaja só por URL (`sap-ui-language`, `mav-context-engine-shell/apps/ctx-matrices/webapp/controller/BaseController.js:121-137`) e os `fetch` dos apps não setam header de idioma (`…/service/Backend.js:121-129`) | usuário com navegador pt + app em en continua vendo erros pt → resíduo do shell (R4): carimbar `Accept-Language` nos fetch compartilhados |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Drift entre `MESSAGES` e bundles (duas fontes do texto pt) | tradução parcial silenciosa | TC-I18N-3 exige igualdade byte a byte entre `messages.properties` e o mapa, e paridade de chaves nos 3 arquivos |
| R2 | `cds.context.locale` indisponível/diferente de `req.locale` no handler | tudo cai em pt em silêncio | probe GATE na ETAPA 0 do PROMPT (§3.2) + TC-I18N-1 é de integração (pega em runtime) |
| R3 | Pack renomeia texto no catálogo em versão futura → gravado pt antigo ≠ catálogo → swap não casa | baseline volta a pt para aquele campo | aceito e declarado no ADR (§3.4): raro, degrada para pt legível; `pack-sync` futuro pode re-sincronizar texto intocado |
| R4 | UI escolhida em idioma ≠ navegador → header errado | metade front não fecha nesse caso | elo 5 declarado; resíduo registrado para o shell (`mav-context-engine-shell`, fetch compartilhado) — fora deste repo |
| R5 | `.properties` com acento lido em encoding errado | texto corrompido na tela | leitura explícita `utf8` + caso com acento em TC-I18N-3/6 |
| R6 | Escopo (P7): resíduo da DT | promessa de fecho total não cumprida | DT-CTX-I18N-BACKEND-01 → `⚠️ PARCIAL` reduzida a: digest/renderer (decisão de idioma do destinatário pendente), `Jobs.lastError`, `[TRUNCADO]` do Excel, notas de `RuleVersions`, `detail` dinâmicos de `rule-evaluator.js` — candidato a PLAN ainda **não derivado** (`PLAN_CTX_I18N_NOTIFY`, inexistente em `docs/work/`), a nascer quando a decisão de produto sair |
| R7 | Suítes existentes fixadas no shape string do pack | vermelho em cascata | `assertValid` aceita as duas formas (fixtures intactas); ajustes só onde o teste asserta texto (`test/lib/test-pack-sync.js`) |

---

## 7. Checklist

- [ ] `ls _i18n/messages.properties _i18n/messages_pt.properties _i18n/messages_en.properties` → 3 arquivos
- [ ] Seam (guarda E call site): `grep -n "resolveTemplate" srv/lib/errors.js` → ≥2 hits (require + `buildError`) **E** TC-I18N-1 verde por request real
- [ ] `grep -c "msg('detail_" srv/service.js` → ≥14 · `grep -c "msg('detail_" srv/lib/notify/mail-channel.js` → 3
- [ ] Proibitivo **estrutural** (independe do texto — alcança os 17 literais, não só 5 como o grep por frase): `` grep -nE "(extractionWindowInvalid|templateInvalid|ruleDefinitionInvalid)\((\`|')" srv/service.js `` → **0** · `` grep -nE "(matrixManagedComposition|notificationTargetInvalid|channelDestinationInvalid)\([^,]+, *(\`|')" srv/service.js srv/lib/notify/mail-channel.js `` → **0** — nenhum builder recebe literal de template/aspas simples. (As 3 linhas dinâmicas `e.detail || e.message` de `srv/service.js:571,589,683` continuam fora: resíduo declarado em P7.)
- [ ] Swap (guarda E call site): `grep -n "before('READ'" srv/service.js` acrescentando `origin`/`ruleKey` **E** `grep -n "after('READ'" srv/service.js` com `Rules` **E** TC-I18N-7a/7b/8 verdes; `grep -n "pickText" srv/service.js` → inclui `listContentPacks` (assinatura `async (req) =>`, `srv/service.js:1758`)
- [ ] `{pt,en}` sem consumidor quebrado (guarda E call site): `grep -c "ptText(" srv/lib/content-packs.js` → ≥4 (dedup `:73`, mensagens `:78`/`:84`, export) · `grep -n "ptText(" srv/lib/pack-sync.js` → inclui o `where` do fallback de `ID` (`:470`) **E** TC-I18N-11 verde
- [ ] `grep -rn "cds.i18n\|bundle4" srv/lib/messages.js srv/lib/errors.js` → 0 (P1/P3) · `grep -rn "sentinel/" srv/` → 0
- [ ] `node --check` limpo em `srv/lib/messages.js`, `srv/lib/errors.js`, `srv/service.js`, `srv/lib/content-packs.js`, `srv/lib/pack-sync.js`, `srv/lib/notify/mail-channel.js`
- [ ] Paridade **medida no ato** (nunca número fixo): toda chave de `MESSAGES` presente nos 3 bundles — inclusive as acrescentadas por [PLAN_CTX_GUARDRAILS_CUD](../done/PLAN_CTX_GUARDRAILS_CUD.md) e [PLAN_CTX_OCP_MOTOR](../done/PLAN_CTX_OCP_MOTOR.md) — e nenhuma chave de bundle sem consumidor (TC-I18N-3)
- [ ] `npm test` → **baseline vigente + 2 suítes novas, 0 FAIL**, sem regressão vs baseline; mutações M-I18N-1..5 (e M-I18N-3b) provadas
- [ ] [00_Contrato_de_Erro.md](../../api/00_Contrato_de_Erro.md): §4 com a linha "header ausente → en (contrato medido)" e §5 com a família `detail_*`

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Probe `cds.context.locale` ≟ `req.locale` no handler (GATE — §3.2); re-validação dos números do §0.1; **re-validar as âncoras de `db/schema.cds` e o conjunto final de `MESSAGES` antes de editar** (os PLANs anteriores da onda deslocam linhas e acrescentam chaves) | — |
| 1 | Bundles (uma chave por código de `MESSAGES` medido na etapa 0 + os 17 `detail_*`, × 3 arquivos) + loader lazy (§4.1) + seam e `msg` (§4.2) | `_i18n/*`, `srv/lib/messages.js`, `srv/lib/errors.js` |
| 2 | Suíte unitária de mensagens (TC-I18N-3/4/5 + M-I18N-1/2/3/3b) | `test/lib/test-messages.js` |
| 3 | Call sites `detail_*` (§4.3) + grep proibitivo | `srv/service.js`, `srv/lib/notify/mail-channel.js` |
| 4 | Pack `{pt, en}` + `ptText`/índice/validação + os 4 consumidores de `name` como string (`content-packs.js:73/:78/:84`, `pack-sync.js:470`) + gravação pt no sync (§4.4) | `srv/packs/btp-audit-baseline.v1.json`, `srv/lib/content-packs.js`, `srv/lib/pack-sync.js` |
| 5 | `before('READ')` que garante o discriminador sob `$select` + swap condicional no `after` + `listContentPacks` com `req` (§4.4) | `srv/service.js` |
| 6 | Integração TC-I18N-1/2/6/7a/7b/8/9/10/11 + M-I18N-4/5; ajustes de fixtures | `test/integration/test-error-locale.js`, `test/lib/test-pack-sync.js` |
| 7 | Docs na mesma janela: contrato §4 corrigido + família `detail_*` em §5; nota em `docs/api/03` (packs/`listContentPacks` localizado) | `docs/api/00_Contrato_de_Erro.md`, `docs/api/03_Classificacao_e_Notificacao.md` |
| 8 | Validação consolidada: suítes + lints vs baseline (§7) | — |
| 9 | Sincronização dos registries de DT (DT-CTX-I18N-BACKEND-01 → `⚠️ PARCIAL` reduzida ao resíduo R6) | `docs/debt/*` |

Estimativa: ~350 linhas de código de produto + ~250 de teste (~600 código+teste; os `.properties` são ~170 linhas de recurso fora da conta) — dentro do alvo de 300–700.

---

**§9 Frontend — não se aplica:** sem app UI5; mudança de service/lib. O elo do shell (envio do idioma escolhido no app) está declarado na cadeia §5.2 (elo 5) e no risco R4 como resíduo do repositório `mav-context-engine-shell`.
