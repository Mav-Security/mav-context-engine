# Contrato de Erro

Envelope de erro padronizado e transversal a todos os serviços do backend: estrutura do payload, códigos estáveis, resolução de idioma e exemplos.

> Documento transversal: os documentos de API por domínio (`docs/api/NN_<Dominio>.md`) **referenciam esta página** em vez de repetir o contrato. Como implementar as validações que emitem esses erros: [../standards/cap-backend.md](../standards/cap-backend.md) §5–§6.

## 1. Formato da resposta de erro

Toda rejeição de handler retorna o payload de erro OData padrão do CAP:

```json
{
  "error": {
    "code": "entity_not_found_by_id",
    "message": "Pedido '2eb83189-b9f1-4d1b-8fca-9e07532cd0b2' não encontrado",
    "target": "ID",
    "@Common.numericSeverity": 4
  }
}
```

*(payload de exemplo — a entidade `Pedido` é fictícia)*

| Campo | Semântica | Estável? |
|---|---|---|
| `error.code` | **Chave i18n** da mensagem (snake_case). Identifica a condição de erro. | **Sim** — use para lógica de cliente |
| `error.message` | Texto para leitura humana, resolvido no idioma do request. | **Não** — muda por idioma e pode ser reescrito |
| `error.target` | Campo/parâmetro que causou o erro (quando aplicável). | Sim, quando presente |
| Status HTTP | `400/403/404/409/410/422/429/500` conforme a condição (§3). | Sim |

O envelope é montado **sempre** pelo builder central [`srv/lib/errors.js`](../../srv/lib/errors.js), que produz `{ code, status, message }` — handlers nunca montam o payload à mão. `error.target` é acréscimo opcional do call site (o `req.error`/`req.reject` do CAP o aceita) quando a condição aponta um campo específico. O builder não tem dependências externas e é coberto pela suíte unit (ver [../standards/testing.md](../standards/testing.md)).

### 1.1 Regra do cliente: match por `code`, nunca por `message`

Clientes que precisam distinguir condições **casam `error.code`** (e/ou o status HTTP). Fazer match em `error.message` quebra em silêncio na primeira tradução ou reescrita do texto: o cliente cai no tratamento genérico sem nenhum erro visível.

## 2. Códigos: convenção de nomenclatura

- Formato: `snake_case`, padrão `<contexto>_<condicao>` (ex.: `field_required`, `entity_not_found`).
- Cada código identifica **uma condição**, não um endpoint — o mesmo código é reutilizado por todos os handlers que rejeitam pela mesma razão.
- Código novo só nasce se nenhuma família existente (§5) cobre a condição; a chave entra em **todos** os bundles de idioma no mesmo commit (§4).
- O código **não** carrega o status HTTP (o status vai no próprio HTTP da resposta). Não usar `"404"` como code.

## 3. Status HTTP por condição

| Status | Condição | Exemplos de código |
|---|---|---|
| `400` | Payload/contrato inválido: campo ausente, tipo errado, valor fora do domínio, campo imutável no UPDATE, divergência URL × payload | `field_required`, `field_invalid_value`, `payload_invalid_fields` |
| `403` | Autorização/escopo: papel insuficiente ou recurso fora do escopo do contexto (geralmente emitido pelo próprio CAP ou pelo guard de tenant) | `entity_not_owned_by_tenant` |
| `404` | Recurso não encontrado | `entity_not_found`, `entity_not_found_by_id` |
| `409` | Conflito de estado: duplicidade, filhos bloqueando remoção, concorrência otimista | `entity_duplicate_key`, `entity_has_children`, `entity_state_changed` |
| `410` | Recurso **existiu e não existe mais** por decisão de retenção — distinto de `404` (nunca existiu ou não é seu): a resposta afirma que o pedido estava certo e chegou tarde | `artifact_expired` |
| `422` | Regra de negócio violada com payload sintaticamente válido (usar com parcimônia; na dúvida, `400`) | — |
| `429` | Teto de consumo atingido (quota do tenant ou orçamento de fonte) — o pedido é válido e pode ser repetido depois | `quota_exceeded`, `source_budget_exhausted` |
| `500` | Falha interna não mapeada — nunca usada para erro de validação | — |

**5xx em produção.** O corpo de todo erro com status ≥ 500 chega ao cliente higienizado em produção: `error.code` vira o número do status e `error.message`, o texto do protocolo ([pitfalls §2.9](../standards/pitfalls.md)). A exceção é declarada código a código na fábrica, em `srv/lib/errors.js`, e só para mensagem escrita para quem usa, sem detalhe de infraestrutura. Os cinco 5xx deste contrato a declaram: `ai_capability_disabled` (503), `ai_call_failed` (502), `platform_unavailable` (503) e `destination_tenant_context_required` (500) atravessam a higienização do adaptador do CAP e chegam com `error.code` e `error.message` próprios; `push_ingest_failed` (500) sai pelo Express da porta push, onde nunca houve higienização. O detalhe de infraestrutura — a resposta do provedor de IA, o nome da destination — não vai na mensagem: vai no campo interno `detail` (§5.2), que o log lê e o cliente não recebe. Um 5xx sem a marca, como uma falha não prevista, continua higienizado; o cliente trata um 5xx pelo status HTTP e, quando vier, pelo `error.code`.

## 4. Resolução de idioma

O idioma vem do header `Accept-Language` do request; o CAP normaliza a variante regional antes de o handler rodar (`cds.context.locale`).

| `Accept-Language` | Locale resolvido | Idioma da `message` |
|---|---|---|
| `pt-BR`, `pt-PT`, `pt` | `pt` | Português |
| `en-US`, `en-GB`, `en` | `en` | Inglês |
| locale não suportado (ex.: `ja-JP`) | `ja` → **fora da allowlist** | **Inglês** (padrão do projeto, [ADR-0032](../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md)) |
| *(header ausente)* | `en` — **medido**, é o default do CAP | **Inglês** |

> **A linha do header ausente é contrato MEDIDO, não desejo.** O CAP resolve `req.locale = 'en'` quando o request não manda `Accept-Language` — comprovado pela probe da entrega de i18n (2026-08-16, `cds.context.locale === req.locale` nos quatro casos da tabela). A tabela dizia "Português"; o produto nunca se comportou assim. Corrigiu-se o DOC, e não o código: sniffar o header cru criaria uma segunda fonte de verdade para a pergunta que `req.locale` já responde (decisão registrada em `srv/lib/i18n-content.js`). Desde o [ADR-0032](../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md) as duas razões concordam — o default do framework e o padrão do produto são o mesmo `en`. Cliente que queira português manda `Accept-Language: pt-BR` — que é o que o shell faz.

Regras:

1. **O fallback para o idioma padrão do projeto (`en`) é decisão explícita**, implementada com uma allowlist de locales suportados (`srv/lib/i18n-content.js`, `resolveLocale`) — nunca delegada ao `default_language` do framework. Sem o guard, clientes de locale não suportado mudariam de idioma silenciosamente em um upgrade de configuração. Inglês é o padrão porque é o idioma universal do produto; **português é idioma suportado de primeira classe** — bundle e catálogo completos —, e é por ele que a resolução de idioma é exercitada ([ADR-0032](../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md), decisão 5): produto com um idioma só não tem como provar que traduz. O comportamento é protegido por suíte dedicada (`test/lib/test-i18n-content.js`) e pelo caso de integração TC-I18N-2.
2. Adicionar um idioma = criar `_i18n/messages_<xx>.properties` completo + incluir o locale na allowlist do helper. Nenhum handler muda.
3. Se o cliente recebe o idioma errado apesar do header, verifique a **propagação do header** pela cadeia (roteador/proxy pode filtrar `Accept-Language`) antes de suspeitar do backend.

## 5. Onde vivem as mensagens

| Arquivo | Conteúdo |
|---|---|
| `_i18n/messages.properties` | Fallback base — **inglês**, o idioma padrão do projeto ([ADR-0032](../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md)) |
| `_i18n/messages_pt.properties` | Português |
| `_i18n/messages_en.properties` | Inglês |
| `srv/lib/messages.js` | Loader **lazy** dos bundles (`resolveTemplate`) — lê disco na PRIMEIRA mensagem, nunca no `require` |
| `srv/lib/errors.js` | `msg(key, params, localeOverride)` — resolve chave + interpolação + locale; e o mapa `MESSAGES` embutido, que é o **fallback em inglês** |

**Ordem de resolução** (a mesma para `buildError` e para `msg`):

```text
messageOverride → bundle[locale][chave] → bundle[base][chave] → MESSAGES[chave] (en embutido) → chave crua
```

Bundle ilegível é falha **contida**: todo `error.code` volta a sair em inglês do mapa embutido, sem exceção e sem 500. `errors.js` continua carregável com `require` direto, sem `npm install` e sem boot do CAP — é por isso que a leitura é lazy.

### 5.1 Fragmentos `detail_*` — o texto que entra no `{detail}`

Mensagens compostas (`extraction_window_invalid`, `template_invalid`, `channel_destination_invalid`, `matrix_managed_composition`, `notification_target_invalid`, `rule_definition_invalid`, `rule_suppression_key_invalid`, `dry_run_sample_invalid`) recebem um **fragmento** no placeholder `{detail}`. Esse fragmento **não é `error.code`**: o code externo continua o da mensagem-mãe, e o fragmento é chave própria de bundle, na família `detail_*`.

```js
// errado — congela o idioma no handler (anti-padrão §10)
req.reject(extractionWindowInvalid('windowFrom ausente ou não é um instante válido'));
// certo — resolve no MESMO locale da mensagem-mãe
req.reject(extractionWindowInvalid(msg('detail_window_from_missing')));
```

São **72** chaves `detail_*` hoje, e a lista canônica é o próprio bundle — `grep '^detail_' _i18n/messages.properties`. Enumerá-las aqui já envelheceu uma vez (este parágrafo dizia "as 17 chaves" quando o bundle tinha 28), e a duplicata não acrescenta nada que o `grep` não responda melhor. As famílias, essas sim, valem nomear: `detail_definition_*` e `detail_when_*` (recusa do avaliador de regra, a maior delas), `detail_aggregate_*`, `detail_in_list_*`, `detail_suppression_key_*`, `detail_matrix_*`, `detail_duplicate_*`, `detail_sample_*`, `detail_template_*`, `detail_target_*`, `detail_window_*` e `detail_channel_*`.

Fragmentos **não entram** no mapa `MESSAGES` de propósito: `Object.keys(MESSAGES)` tem paridade bidirecional com a tabela da §6 (códigos), e misturar as duas listas quebraria aquela conferência. Consequência assumida: sem bundle legível, o `{detail}` sai como **chave crua** — falha visível, enquanto a mensagem-mãe continua legível em inglês.

Regras:

1. Todos os bundles têm o **mesmo conjunto de chaves** — a paridade é verificada por teste (chave adicionada em um arquivo e esquecida em outro = suíte vermelha), e o texto do bundle **base** é **byte a byte** igual ao mapa embutido: são duas cópias do mesmo inglês e nada no runtime perceberia a divergência. A suíte também cobra que o `_pt` **difira** do base — bundle traduzido que virou cópia do inglês é tradução perdida, e sem esse caso ninguém notaria.
2. **Chave de bundle sem consumidor é tão vermelha quanto consumidor sem chave** (invariante 11): a suíte varre `srv/**` atrás de `msg('<chave>')`, ignorando comentários — menção em exemplo de JSDoc não conta como uso.
3. **Interpolação:** placeholders são `{nome}`, resolvidos pelo helper:

   ```text
   entity_not_found_by_id={entity} '{id}' not found.
   → msg('entity_not_found_by_id', { entity: 'Order', id: '2eb83189-…' })
   ```

4. Placeholder sem valor correspondente **permanece literal** (`{id}`) de propósito: denuncia o defeito de call site em vez de virar `undefined` no meio da frase, que passaria por texto legítimo.
5. Se a chave não existe no bundle, a `message` sai com a **chave crua** — também deliberado: torna o esquecimento visível em qualquer teste manual.
6. Funções auxiliares de validação retornam `{ code, params }` para o handler rejeitar via builder — nunca texto pronto (texto pronto congela o idioma no ponto errado da cadeia).

### 5.2 Campo interno `detail` — o detalhe de infraestrutura dos 5xx

`ai_call_failed` e `destination_tenant_context_required` devolvem, ao lado de `code`, `status` e `message`, o campo `detail`: a resposta do provedor de IA (status HTTP e corpo) ou o nome da destination, truncado em 300 caracteres. `asError` o copia para o `Error`, como copia a marca de mensagem pública. O campo **não é serializado ao cliente**: é não enumerável no envelope e no `Error`, e o adaptador HTTP do CAP só serializa as propriedades enumeráveis do erro — sem isso, a marca levaria o detalhe ao corpo da resposta em produção. Pela mesma razão, o consumo e o identificador da requisição que a falha de IA carrega também não são enumeráveis. Quem lê `detail` é o log — `[ai] operation=… ERRO … detalhe=…` em toda falha de chamada de IA e `[destinations] destination '<nome>' sem contexto do assinante …` — e o classificador do filtro de conteúdo, que procura o marcador da recusa em `detail` e em `message`. Não confundir com o placeholder `{detail}` da §5.1, que é texto público de mensagem 4xx.

## 6. Famílias de chave genéricas

As famílias abaixo cobrem a maior parte das validações — **reutilize antes de criar chave nova**. Todas têm emissor hoje; as que ainda não têm vivem na [§6.3](#63-famílias-reservadas--documentadas-antes-do-emissor) e **não** aparecem aqui.

| Chave | Uso | Status | Placeholders |
|---|---|---|---|
| `field_required` | Campo obrigatório ausente | 400 | `{field}` |
| `field_invalid_value` | Valor fora do domínio aceito (enum/allowlist) | 400 | `{field}`, `{value}`, `{accepted}` |
| `payload_property_unknown` | Propriedade **inexistente no modelo** | 400 | `{property}`, `{entity}` |
| `entity_not_found_by_id` | Registro ausente, com identificador | 404 | `{entity}`, `{id}` |
| `entity_duplicate_key` | Chave natural já existe | 409 | `{entity}`, `{key}` |
| `entity_has_children` | Remoção/alteração bloqueada por registros filhos | 409 | `{entity}`, `{children}`, `{count}` |

**Emissores dos guard-rails transversais de escrita** (implementados em 2026-08-14 — antes eram chaves reservadas sem emissor):

| Chave | Quem emite | Quando |
|---|---|---|
| `entity_duplicate_key` | hook `this.on('error')` de `srv/service.js`, via `entityDuplicateKey` | violação de UNIQUE/PK reconhecida por `isUniqueViolation` (discriminador **numérico** do driver). Cobre toda constraint do modelo, inclusive as futuras. Onde existe erro mais específico (`rule_version_conflict`, `source_destination_taken`), ele vem antes e permanece intacto |
| `entity_has_children` | `srv/lib/referential-integrity.js`, chamado nos `before DELETE` de `Systems`/`Sources`/`Rules`/`RuleMatrices` | o pai tem dependentes históricos. A mensagem traz a contagem por filha e a remediação ("desative em vez de excluir") |
| `payload_property_unknown` | `srv/lib/strict-payload.js` + o mesmo hook de erro | o **CAP** recusa a propriedade fora do modelo (400 sem `code`) e o hook re-envelopa com a chave do produto. A detecção é do framework — ver [cap-backend.md §5.1](../standards/cap-backend.md) |

**Emissor fora do OData — o webhook da porta push** (F4b, `srv/connectors/push.js`). A rota `/ingest/em/:subdomain/:sourceId` não é OData e o cliente dela é um **broker**, não uma tela: o envelope é o mesmo (`{ error: { code, message } }`), mas os status carregam semântica de entrega, e é por eles que o Event Mesh decide reentregar.

| Chave reusada | Status na porta push | Quando | O que o broker faz |
|---|---|---|---|
| `entity_not_found_by_id` | 404 | subdomínio sem tenant ativo, ou `sourceId` inexistente | não reentrega (recusa definitiva) |
| `field_invalid_value` (`authorization`) | **401** | segredo ausente ou errado | não reentrega — reconfigurar a subscription |
| `field_invalid_value` (`source.enabled`) | 409 | fonte desabilitada pelo cliente | não reentrega |
| `connector_not_available` | 409 | `connectorType` da fonte fora do registry `PUSH_TYPES` | não reentrega |
| `field_required` / `field_invalid_value` (`event.*`) | 422 | CloudEvent sem `id`/`source`/`type`/`specversion`, ou `source` fora do padrão | não reentrega |
| `field_invalid_value` (`batch`) | 413 | lote acima do teto do tipo | não reentrega |
| `push_ingest_failed` | 500 | falha NOSSA (banco, fila) | **reentrega** — e é o que se quer: perder evento é pior, e a UNIQUE de `Events` deduplica |

Famílias de **ingestão** (F4 — destination/conector; consumidor: [02_Ingestao_e_Fontes.md](02_Ingestao_e_Fontes.md)):

| Chave | Uso | Status | Placeholders |
|---|---|---|---|
| `destination_not_found` | Destination inexistente na subaccount **do assinante** (ou binding ausente) | 404 | `{name}` |
| `destination_missing_contract` | Destination sem `MAV.connectorType` (ADR-0023) | 422 | `{name}` |
| `destination_tenant_context_required` | Resolução de destination de FONTE sem contexto do assinante (`subdomain` ausente no ctx). **Não é erro do usuário**: é defeito de topologia — o [ADR-0023](../architecture/adr/ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) proíbe o fallback à subaccount do provider, que devolveria dado de outro tenant. Falha ANTES de qualquer lookup. O nome da destination vai ao log do call site e ao campo interno `detail` (§5.2), nunca à mensagem | 500 | — |
| `destination_wrong_connector` | Destination de tipo ≠ do exigido pela fonte | 422 | `{name}`, `{actual}`, `{expected}` |
| `source_budget_exhausted` | Token bucket da fonte esgotou no meio da janela (job re-tenta pós-refill) | 429 | `{consumed}` |
| `ingest_unknown_connector` | `connectorType` sem mapper no registry do Normalize | 422 | `{connectorType}` |
| `ingest_event_time_missing` | Registro sem instante (`time`/`created_at`) ou instante ilegível — a porta push recusa síncrona (422 na resposta, nenhum job); a normalização recusa também, e no pull o job `SCAN` falha carregando a **mensagem** no `lastError` (a fila grava `error.message`, não o código — `srv/lib/job-queue.js`) | 422 | `{connectorType}` |

Famílias de **conteúdo gerenciado e notificação** (F5 — ADR-0022/0006; consumidor: [03_Classificacao_e_Notificacao.md](03_Classificacao_e_Notificacao.md)):

| Chave | Uso | Status | Placeholders |
|---|---|---|---|
| `rule_pack_content_immutable` | Alteração da dimensão CONTEÚDO (`field/operator/value/criticality`) de regra `origin: PACK` — customização é por cópia | 403 | `{name}`, `{fields}` |
| `matrix_managed_composition` | Mudança de COMPOSIÇÃO em matriz gerenciada pela MAV (add/remove de vínculo, DELETE). Ativação, destinatários e overrides continuam do cliente | 403 | `{name, detail}` |
| `matrix_version_not_found` | `rollbackMatrix` para versão inexistente | 404 | `{matrix, version}` |
| `matrix_version_conflict` | Duas publicações simultâneas da mesma matriz | 409 | `{matrix}` |
| `matrix_not_published` | Operação que exige snapshot publicado numa matriz que ainda é dormente — `dryRunMatrix` só simula o que o motor leria | 409 | `{matrix}` |
| `template_managed_immutable` | Tentativa de editar a linha `MANAGED` do template (é conteúdo da MAV) | 403 | — |
| `template_invalid` | Template enviado sem `{{findingsRows}}`, vazio ou acima do limite | 422 | `{detail}` |
| `channel_destination_invalid` | Destination não serve como canal de e-mail (ausente, tipo ≠ MAIL, sem destinatário válido) | 422 | `{name}`, `{detail}` |
| `notification_target_invalid` | Endereço de destinatário fora do formato aceito | 400 | `{address}`, `{detail}` |
| `notify_unknown_channel` | `Notifications.channel` sem entrada no registry de canais — entrega recusada (nunca default silencioso: o canal certo já foi decidido na escrita, e entregar por outro é pior que não entregar). Não é resposta HTTP: nasce em job de fundo e o rastro é a própria linha, que fecha `status='FAILED'` com o **código** no `reason` | 422 | `{channel}` |

Famílias do **motor de regras e content packs** (F2/F5 — ADR-0022/0024; consumidor: [01_Motor_de_Regras.md](01_Motor_de_Regras.md)):

| Chave | Uso | Status | Placeholders |
|---|---|---|---|
| `cadence_below_floor` | Intervalo de varredura abaixo do piso permitido pelo plano | 400 | `{value}`, `{floor}` |
| `cadence_above_ceiling` | Intervalo de varredura acima do teto (1 dia) | 400 | `{value}`, `{ceiling}` |
| `overlap_exceeds_interval` | Sobreposição da janela maior que o próprio intervalo — a varredura seguinte começaria antes do fim da anterior | 400 | `{overlap}`, `{interval}` |
| `rule_definition_invalid` | `definition` da regra ilegível ou fora do contrato do motor. O `{detail}` diz **qual** falha (chave de fragmento, nunca literal — §5.1) | 400 | `{detail}` |
| `rule_suppression_key_invalid` | `suppressionKeyFields` da regra (ou o override do vínculo) fora do contrato: não é array JSON de chaves, passa de 10, repete uma chave ou usa chave fora do vocabulário avaliável. O `{detail}` nomeia o campo | 400 | `{detail}` |
| `dry_run_sample_invalid` | `sampleEvents` do `dryRunRule` fora do contrato: não é array JSON de objetos, passa do teto de eventos, ou traz um item que não é objeto. O `{detail}` diz qual | 400 | `{detail}` |
| `rule_version_conflict` | Duas publicações simultâneas da mesma regra | 409 | `{rule}` |
| `rule_version_not_found` | `revertRule` para versão inexistente | 404 | `{rule}`, `{versionNo}` |
| `rule_not_published` | Operação que exige versão publicada numa regra que ainda só tem rascunho | 409 | `{rule}` |
| `rule_baseline_protected` | Alteração/remoção de regra de baseline protegida — a baseline é conteúdo da MAV, customização é por cópia | 403 | `{name}` |
| `rule_connector_mismatch` | Vínculo (`MatrixRules`) ou publicação (`publishMatrix`/`rollbackMatrix`) com regra e matriz de conectores conhecidos e diferentes — a regra nunca seria avaliada ali | 400 | `{name}`, `{ruleType}`, `{matrix}`, `{matrixType}` |
| `content_pack_not_found` | `packId` inexistente no catálogo built-in | 404 | `{packId}` |
| `content_pack_invalid` | Pack do catálogo reprovado na validação estrutural (`assertValid`). O `{detail}` nomeia o campo | 400 | `{packId}`, `{detail}` |
| `content_pack_deprecated` | Pack descontinuado no catálogo: substituído pelos packs em `{replacedBy}` — não instala, instalado ou não; o sync esvazia a matriz gerenciada de quem já o tinha | 409 | `{packId}`, `{replacedBy}` |

Famílias de **extração e evidência** (F6 — ADR-0008/0009; consumidor: [04_Extracao_e_Evidencia.md](04_Extracao_e_Evidencia.md)):

| Chave | Uso | Status | Placeholders |
|---|---|---|---|
| `extraction_active_conflict` | Já existe extração `QUEUED`/`RUNNING` da mesma fonte (pedido sem fonte ocupa o bucket "todas as fontes"). É política de service — nunca chave primária: o histórico continua sendo uma linha por execução | 409 | — |
| `extraction_window_invalid` | Janela ausente, ilegível, invertida (`from >= to`) ou acima do teto de dias. O `{detail}` diz **qual** das quatro | 400 | `{detail}` |
| `quota_exceeded` | Teto de consumo do período atingido (hoje: execuções de extração por dia) | 429 | `{metric}`, `{limit}` |
| `artifact_not_available` | O artefato pedido ainda não existe: sem registro no `ObjectRegistry`, registro `PENDING`, ou parte inexistente. O `{status}` reportado é o da **extração** quando não há registro — é ele que explica se o artefato ainda vai nascer | 404 | `{extraction}`, `{artifactType}`, `{status}` |
| `artifact_expired` | Retenção do tier vencida: os bytes foram (ou serão) apagados pelo janitor, e o registro é marcado `EXPIRED` na própria emissão negada | 410 | `{extraction}`, `{artifactType}`, `{expiresAt}` |

Famílias de **limites de plano** (F8a — [ADR-0021](../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md); consumidor: [02_Ingestao_e_Fontes.md](02_Ingestao_e_Fontes.md)):

| Chave | Uso | Status | Placeholders |
|---|---|---|---|
| `tier_limit_exceeded` | A assinatura já usa toda a cota do plano para aquele recurso (hoje: fontes cadastradas). **Não confundir com `quota_exceeded`**: aquele é teto de consumo por *período* e o ciclo seguinte o zera; este é conflito com o **estado atual** — esperar não resolve, o cliente remove um item ou muda de plano. `{resource}` sai de lista fechada do produto, nunca do payload | 409 | `{plan}`, `{limit}`, `{resource}` |

Famílias de **sistemas, catálogo de tipos e onboarding** (F7 — ADR-0027/0023; consumidor: [05_Autorizacao_e_Onboarding.md](05_Autorizacao_e_Onboarding.md)):

| Chave | Uso | Status | Placeholders |
|---|---|---|---|
| `system_name_taken` | Outro `Systems` do tenant já usa o nome (comparação **sem caixa e sem espaços de borda**). Vale em CREATE e em UPDATE que renomeia. É política de service — o nome é rótulo do cliente, a chave continua sendo o `ID` | 409 | `{name}` |
| `connector_not_available` | O catálogo marca o `connectorType` como `planned`: o conector ainda não existe no produto e a fonte **não** pode ser criada | 422 | `{connectorType}` |
| `destination_missing_property` | Falta na destination uma Additional Property `MAV.*` que **não** é o `MAV.connectorType` — hoje, o `MAV.cfOrgGuid` que dá escopo à fonte `CF_EVENTS`. Existe separada de `destination_missing_contract` porque aquela nomeia o `MAV.connectorType` no texto e mandaria o cliente conferir o campo que está certo | 422 | `{name}`, `{property}`, `{hint}` |
| `connector_type_changed` | A destination da fonte passou a declarar um `MAV.connectorType` diferente daquele com que a fonte já ingeriu. A varredura é recusada **antes de ler qualquer página**: o cursor (watermark) de uma API aplicado a outra pularia eventos sem aviso. Saída para o cliente: restaurar o tipo original na destination, ou criar uma fonte nova para ela. Erro de caminho de **worker** — chega ao usuário como falha do job em `JobRuns`, não como resposta de request | 422 | `{sourceId}`, `{pinned}`, `{resolved}` |
| `destination_listing_tenant_unresolved` | Não se provou o contexto do assinante antes de listar destinations — recusar em vez de devolver as do provedor (ADR-0023) | 403 | — |
| `source_destination_taken` | Outra `Sources` do tenant já aponta para a mesma destination. Duas fontes para a mesma origem fariam o produto ler o sistema duas vezes — e o cliente receberia cada alerta em dobro. Vale em CREATE, em UPDATE que reaponta e **dentro do mesmo lote** (a colisão intra-batch não é vista por `SELECT`) | 409 | `{destinationName}` |

Família da **fundação de IA** (IA-F0 — ADR-0011; emissor: `srv/lib/ai/`):

| Chave | Uso | Status | Placeholders |
|---|---|---|---|
| `ai_budget_exhausted` | O teto mensal de tokens de IA do tenant (`AI_MONTHLY_TOKEN_CAP`, 0 = sem teto) esgotou. O gate roda **antes** de qualquer chamada ao Orchestration; só o grupo de IA recusa — detecção, coleta e notificação seguem intactas (ADR-0011 r.4) | 429 | `{group}`, `{cap}`, `{used}` |
| `ai_call_failed` | A chamada via Orchestration falhou (operação fora do registry de política, deployment ausente, transporte, shape inesperado). A resposta do provedor vai no campo interno `detail` (§5.2), truncada em 300 caracteres, e ao log; a mensagem não a carrega. A falha nunca derruba nada além da própria operação de IA | 502 | `{operation}` |
| `ai_capability_disabled` | A capacidade de IA está desligada neste ambiente por `AI_DISABLED_CAPABILITIES` — o ato de emergência sem deploy ([ai-capabilities.md](../standards/ai-capabilities.md) §8.4). Desligada, ela não serve nem o cache; listar, abrir, renomear e excluir conversas, `conversationStats` e `aiFactsheet` seguem respondendo | 503 | `{capability}` |

Família da **conversa do copiloto** (IA-F1c — [ADR-0038](../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md); emissor: `srv/ai-service.js`, action `chat`/`conversationStats`). Nenhuma delas deixa turno meio-gravado: ou a recusa vem **antes** de qualquer geração, ou **nada** do turno foi escrito.

| Chave | Uso | Status | Placeholders |
|---|---|---|---|
| `ai_scope_not_found` | O escopo declarado da conversa aponta para um `Systems`/`Sources`/`RuleMatrices` que não existe neste tenant. Conferido **antes** da geração de propósito: um id inexistente produziria evidência vazia e o copiloto responderia "não há achados" com convicção — a resposta mais cara e mais errada do produto. `{dimension}` nomeia qual dos três seletores recarregar | 404 | `{dimension}`, `{id}` |
| `ai_conversation_not_found` | `conversation` inexistente no tenant (inclusive já expurgada pela retenção, que apaga `AiMessages` → `AiTraces` → `AiConversations`) | 404 | `{conversation}` |
| `ai_conversation_forbidden` | Tentativa de **continuar** conversa de outro dono. Ler também é só do dono: os três `before READ` de `/ai` filtram por `createdBy` para **todo** papel, sem exceção para `Admin`/`TenantAdmin` | 403 | `{conversation}` |
| `ai_conversation_busy` | Token otimista do turno: outro turno da mesma conversa concluiu entre a montagem da evidência e a persistência (`turns` mudou, ou a UNIQUE `[conversation, seq]` arbitrou a janela residual). **Nada fica meio-gravado** — a persistência do turno é uma transação atômica. A geração já foi paga: é o custo raro de dois envios simultâneos, e a UI evita o caso desabilitando o envio em voo | 409 | `{conversation}` |
| `ai_client_turn_id_in_use` | O `clientTurnId` do pedido já está gravado numa conversa de **outro dono**. O id vem do cliente (a UI gera um por envio e o REUSA no retry) e a UNIQUE que o guarda é **global no tenant** — é o que faz o retry do primeiro turno casar sem `conversationId` —, então a colisão entre dois usuários existe e é **terminal**: enquanto o id não mudar, toda tentativa morre na mesma chave. Chave própria, e nunca `ai_conversation_busy`: aquele manda recarregar e perguntar de novo, instrução que aqui vira laço infinito (cada volta pagaria duas gerações e depositaria uma conversa nova). A saída é gerar um id de turno novo, e é isso que a mensagem diz. O id ecoado é o do próprio pedido — nada da conversa alheia (id, dono ou conteúdo) atravessa a recusa | 409 | `{clientTurnId}` |
| `ai_client_turn_id_reused` | O `clientTurnId` do pedido é do **próprio dono**, mas já está gravado para uma pergunta **diferente**. Irmão do de cima e separado dele de propósito: lá a chave é de outra pessoa e a recusa protege a conversa alheia; aqui a chave é da própria pessoa e a recusa protege a RESPOSTA. Sem esta recusa, o contrato de idempotência devolve o turno anterior para a pergunta nova — `replayed: true`, `seq` inalterado, custo zero — e quem perguntou lê uma resposta plausível para a **pergunta errada**, sem nada no envelope que denuncie (medido no vivo em 2026-09-28). Não existe "seguir adiante": a UNIQUE global `[clientTurnId]` impede gravar um segundo turno com a mesma chave, então a única saída é um id novo — e é isso que a mensagem diz. A pergunta anterior NÃO entra no texto: devolvê-la colocaria transcript em mensagem de erro | 409 | `{clientTurnId}` |
| `ai_input_too_long` | Pergunta acima de `AI_CHAT_INPUT_MAX_CHARS`. Recusada antes da chamada — o teto existe para o custo por turno não ser escolhido pelo tamanho do texto colado. A mensagem carrega os dois números para o `TextArea` espelhar o limite | 400 | `{length}`, `{max}` |
| `ai_branch_context_too_long` | O `branchContext` do 1º turno de uma conversa **bifurcada** acima de 2.000 caracteres. O texto vem do cliente ("o que você viu é o que foi enviado" — [07_IA_Copiloto.md](07_IA_Copiloto.md) §3.8), então é entrada do usuário como a pergunta e é recusado antes de qualquer geração. O preparo (`prepareBranch`) já devolve o resumo dentro do teto; a saída é bifurcar de novo | 400 | `{length}`, `{max}` |
| `ai_narrative_depth_invalid` | Profundidade de narrativa fora das duas que existem (`SUMMARY`, `FULL`). Recusada antes de qualquer geração, e **sem default silencioso**: cair no resumo quando o cliente pediu o texto completo entregaria menos do que ele pediu com a mesma cara de sucesso, e o contrário cobraria o teto de saída maior por um pedido que não o fez. O parâmetro é `String` e não enum porque enum em parâmetro de action não sobrevive ao gerador de OpenAPI sem perder o `enum` no contrato — a validação mora no handler, onde o cliente a lê | 400 | `{depth}` |
| `ai_narrative_period_invalid` | Janela da narrativa vazia, invertida ou acima de `AI_CHAT_SPEC_MAX_DAYS`. Um código só para os três casos porque a reação do cliente é a mesma — escolher outra janela —, e a mensagem carrega as duas pontas mais o teto para a tela mostrar o que foi recusado sem adivinhar. Recusada antes da geração: a janela decide quanta evidência entra no prompt, ou seja, decide o custo. A janela EXECUTADA sempre termina no instante do pedido (o executor sabe "últimos N dias"); janela cujo fim ficou mais de um dia no passado é aceita e vira **nota declarada** no contexto, nunca silêncio | 400 | `{windowFrom}`, `{windowTo}`, `{max}` |

Família da **parametrização governada** (ADMIN_CONSUMO — `setTenantParameter`; consumidor: [05_Autorizacao_e_Onboarding.md](05_Autorizacao_e_Onboarding.md)):

| Chave | Uso | Status | Placeholders |
|---|---|---|---|
| `unknown_setting` | A chave pedida não está no registry fechado de knobs (`tenant-settings-registry.js`) — erro de chamada, não de estado | 400 | `{name}` |
| `setting_not_client_writable` | A chave existe mas não carrega `clientWritable` (allowlist: os dois tetos do cliente, `CREDIT_MONTHLY_CAP` e `AI_MONTHLY_TOKEN_CAP` — coerência com o 429 de teto, que manda ajustar a chave). Retenções/arquivo/cotas são do operador ou do tier — abrir uma chave é decisão de produto no registry | 403 | `{name}` |
| `setting_out_of_range` | Valor fora da faixa `min–max` do registry; a mensagem carrega a faixa para a tela exibir verbatim | 400 | `{name}`, `{value}`, `{min}`, `{max}` |
| `platform_unavailable` | Binding do banco da plataforma indisponível na ESCRITA — fail-closed deliberado (a leitura é fail-open; aceitar sem gravar mentiria para o cliente). Nada foi escrito | 503 | — |

Chaves de **diagnóstico**, não de rejeição (F7 — `checkSourceDestination`; consumidor: [05_Autorizacao_e_Onboarding.md §4](05_Autorizacao_e_Onboarding.md)):

| Chave | Quando | Status | Params |
|---|---|---|---|
| `ai_content_filtered` | O content filter do Orchestration bloqueou a geração do copiloto (ADR-0011 r.5). Viaja no **resultado** de `explainFinding` (`outcome: 'FILTERED'` + `code`/`message`), com **200**, nunca como envelope de erro: a operação completou e o desfecho é "não pude explicar". Duas razões — semântica (recusa prevista, não falha) e integridade (`req.reject` desfaria a transação e com ela o registro do bloqueio no Trace Store, que o mesmo r.5 exige). O achado, a evidência e a notificação seguem intactos | 200 (no resultado) | `{finding}` |
| `ai_chat_content_filtered` | O mesmo bloqueio, no **turno de conversa** (`chat`). Chave própria porque a frase de `ai_content_filtered` fala de um achado, e o turno não tem achado nenhum — reusá-la faria a recusa citar um `{finding}` que não existe. Viaja no `ChatResult` (`outcome: 'FILTERED'` + `code`/`message`) com **200**, e a mensagem `assistant` do turno **é persistida com `content` nulo**: a recusa faz parte da história da conversa e sumiria se a linha não fosse gravada (ADR-0038). A conversa segue viva — a próxima pergunta funciona | 200 (no resultado) | `{conversation}` |
| `ai_narrative_content_filtered` | O mesmo bloqueio, na **narrativa de evidência** (`composeNarrative`). Chave própria porque a frase de `ai_content_filtered` fala de um achado, e a narrativa não tem achado. Viaja no `NarrativeResult` (`outcome: 'FILTERED'` + `code`/`message`) com **200**, `summary` nulo e o trace gravado: a recusa de entrada é determinística, e a linha ocupa a chave do cache como na explicação | 200 (no resultado) | — |
| `ai_narrative_unreadable` | O envelope da narrativa saiu ilegível ou cortado no teto de saída. Viaja no `NarrativeResult` (`outcome: 'UNREADABLE'` + `code`/`message`) com **200** e `summary` nulo — o texto bruto do modelo nunca vira resumo. A linha é gravada **fora do cache** (`cacheKey` = ID, como a `FAILED`), com o consumo da chamada, e o pedido seguinte gera de novo | 200 (no resultado) | — |
| `source_check_read_failed` | A destination resolve e o produto tem conector, mas a leitura mínima contra o sistema de origem falhou (credencial recusada, URL sem a API, cliente OAuth sem permissão). O `{detail}` sai só de status HTTP e código de rede — **nunca** do corpo da resposta, que pode ecoar token do cliente | 422 | `{name}`, `{detail}` |
| `source_check_timeout` | A leitura mínima não respondeu dentro do teto (`SOURCE_CHECK_TIMEOUT_MS`). Chave própria porque a reação é outra: timeout costuma ser indisponibilidade momentânea, e a tela oferece "testar de novo" em vez de mandar mexer no cadastro | 422 | `{name}`, `{timeoutMs}` |
| `archive_probe_failed` | A Destination `ARCHIVE` do assinante reprovou na sonda de 3 camadas de `checkArchiveDestination` (resolução, cliente S3 a partir das properties, objeto-sonda no bucket). Código único — o campo `stage` do `ArchiveCheckResult` (`DESTINATION`/`CLIENT`/`PROBE`) discrimina onde parou; erro tipado do produto (ex. `destination_not_found`) passa adiante com o próprio código. O `{detail}` sai de mensagem tipada ou do erro do SDK S3 — **nunca** do corpo de resposta do bucket | 422 | `{name}`, `{detail}` |

**As três últimas nunca aparecem em `error.code` nas actions de verificação** — reprovar é desfecho normal e responde `200`, com a chave viajando em `SourceCheckResult.code`/`ArchiveCheckResult.code`. A exceção deliberada é `setArchiveMode`, que **lança** o veredito reprovado da sonda (`422`, `error.code = archive_probe_failed` ou o código tipado passado adiante): mudar o destino do arquivo com sonda vermelha não é desfecho normal, é recusa. Cliente que roteia por `code` procura no resultado nas actions de check e no envelope de erro no `setArchiveMode`.

### 6.1 `entity_state_changed` vs precondição de estado

Dois `409` de estado com semânticas distintas — não confundir:

- **`entity_state_changed`** — o UPDATE levou o estado esperado no `WHERE` e **nenhuma linha foi afetada**: outro ator mudou o estado entre a validação e a gravação. Nada foi gravado. O `{status}` informado é **relido dentro da mesma transação** (estado real corrente, não o que a validação tinha lido). Tratamento do cliente: recarregar e decidir a partir do estado real — nunca repetir a chamada às cegas.
- **Precondição do pedido** (ex.: cancelar algo já concluído) — rejeitada **antes** de tentar gravar, por regra do próprio pedido. Use uma chave específica da condição, não `entity_state_changed`.

### 6.2 `payload_property_unknown` vs `payload_invalid_fields`

- `payload_property_unknown`: a propriedade **não existe** no modelo (typo, campo aninhado indevido). A **detecção é do próprio CAP** (400 nativo, sem `code`); `srv/lib/strict-payload.js` a reconhece e o hook de erro do serviço a re-envelopa com esta chave, para o cliente poder rotear por `code` (§1.1). Vale para a raiz e para o interior de Compositions.
- `payload_invalid_fields`: a propriedade **existe** no modelo, mas não é gravável naquela operação (campo de sistema, projeção read-only). Reservada — ver §6.3.

### 6.3 Famílias reservadas — documentadas antes do emissor

Nomes e placeholders **decididos e congelados**, ainda sem nenhum emissor no código. Existem para que a primeira validação que precisar da condição use o nome já combinado em vez de inventar o seu — é mais barato reservar do que renomear depois que um cliente já roteia pelo `code`.

**Esta tabela é exclusiva:** chave daqui que ganhar emissor (entrar em `MESSAGES`) **tem de sair** desta seção e entrar na tabela de famílias correspondente, com quem emite e quando. Quem cobra o movimento é `test/lib/test-error-contract-sync.js` — reservada com emissor é FAIL, e implementada sem linha de tabela também.

| Chave | Uso previsto | Status previsto | Placeholders | Consumidor previsto |
|---|---|---|---|---|
| `field_cannot_be_empty` | String vazia onde o campo é obrigatório mas presente | 400 | `{field}` | genérica — primeiro emissor leva |
| `field_must_be_uuid` | Formato UUID inválido | 400 | `{field}` | genérica — primeiro emissor leva |
| `field_must_be_boolean` | Tipo boolean esperado | 400 | `{field}` | genérica — primeiro emissor leva |
| `field_must_be_integer` | Tipo inteiro esperado | 400 | `{field}` | genérica — primeiro emissor leva |
| `field_max_length` | Tamanho máximo excedido | 400 | `{field}`, `{max}` | genérica — primeiro emissor leva |
| `field_immutable_on_update` | Campo não alterável em UPDATE | 400 | `{field}` | genérica — primeiro emissor leva |
| `field_url_payload_mismatch` | Chave da URL diverge da chave no payload | 400 | `{field}` | genérica — primeiro emissor leva |
| `payload_invalid_fields` | Campos que existem no modelo mas **não são graváveis** na operação (§6.2) | 400 | `{entity}`, `{fields}` | guard de handler, quando houver |
| `entity_not_found` | Registro ausente, sem identificador no texto (a variante com id, `entity_not_found_by_id`, **é** implementada) | 404 | `{entity}` | genérica — primeiro emissor leva |
| `entity_not_owned_by_tenant` | Registro fora do escopo do contexto | 403 | `{entity}` | genérica — primeiro emissor leva |
| `entity_state_changed` | Guard otimista de concorrência, com a semântica fixada na §6.1 | 409 | `{status}` | primeiro UPDATE com `WHERE` de estado |

## 7. Exemplos de payload

*(todos os exemplos abaixo usam a entidade fictícia `Pedidos`, com o request mandando `Accept-Language: pt-BR` — sem header, as mesmas respostas saem em inglês (§4). O que o cliente casa é o `code`, que não muda com o idioma.)*

**400 — campo obrigatório ausente:**

```json
{
  "error": {
    "code": "field_required",
    "message": "O campo 'titulo' é obrigatório",
    "target": "titulo",
    "@Common.numericSeverity": 4
  }
}
```

**400 — valor fora do enum (validação server-side de allowlist):**

```json
{
  "error": {
    "code": "field_invalid_value",
    "message": "Valor 'FINALIZADO' inválido para o campo 'status'. Aceitos: ABERTO, EM_ANDAMENTO, CONCLUIDO",
    "target": "status",
    "@Common.numericSeverity": 4
  }
}
```

**404 — registro não encontrado:**

```json
{
  "error": {
    "code": "entity_not_found_by_id",
    "message": "Pedido '2eb83189-b9f1-4d1b-8fca-9e07532cd0b2' não encontrado",
    "@Common.numericSeverity": 4
  }
}
```

**409 — concorrência otimista:**

```json
{
  "error": {
    "code": "entity_state_changed",
    "message": "O estado do registro mudou para 'CONCLUIDO' durante a operação. Recarregue e tente novamente",
    "@Common.numericSeverity": 4
  }
}
```

## 8. Como adicionar uma condição de erro nova

- [ ] Confirmar que nenhuma família existente (§6) cobre a condição.
- [ ] Definir a chave `snake_case` no padrão `<contexto>_<condicao>` e o status HTTP (§3).
- [ ] Adicionar a chave em **todos** os bundles `_i18n/messages*.properties` no mesmo commit.
- [ ] Emitir o erro no handler via builder de [`srv/lib/errors.js`](../../srv/lib/errors.js) + helper `msg(key, params)` — nunca texto hardcoded.
- [ ] Passar `target` quando a condição aponta um campo/parâmetro específico.
- [ ] Cobrir com teste: a condição dispara, o `code` é o esperado, o status é o esperado (ver [../standards/testing.md](../standards/testing.md)).
- [ ] Documentar a condição na página de API do domínio (`docs/api/`), referenciando esta página para o envelope.

## 9. Erros e troubleshooting

| Sintoma | Causa provável | Ação |
|---|---|---|
| `message` mostra a chave crua (`field_required`) | Chave ausente no bundle, ou typo no call site | Adicionar a chave em **todos** os bundles |
| `message` contém `{field}` literal | `msg()` chamado sem o `params` correspondente | Passar o objeto de params no call site |
| Cliente recebe o idioma padrão mesmo com `Accept-Language` válido | Header não chega (roteador/proxy filtra) ou locale mal formado | Conferir `cds.context.locale` no handler e a propagação do header |
| Idioma do framework "vazou" para locale não suportado | Allowlist de locales removida do helper | Restaurar o guard; manter o teste discriminador |
| Cliente trata condição errada | Match feito em `error.message` | Migrar o cliente para `error.code` |

## 10. Anti-padrões (não faça)

- Fazer match em `error.message` no cliente (quebra na primeira tradução).
- Usar o status HTTP como `error.code` (`"404"`) — o code é chave semântica.
- Texto de erro hardcoded no handler ou retornado pronto por função auxiliar.
- Chave adicionada em um bundle e esquecida nos demais (a paridade é testada — mas não conte com o teste para lembrar).
- Criar chave nova quando uma família genérica (§6) já cobre a condição.
- Mensagem que não nomeia o campo/parâmetro técnico nem explica por que falhou.
- Reutilizar `entity_state_changed` para precondição de estado rejeitada antes da gravação (§6.1).
- Montar o payload de erro à mão em vez de usar o builder central.

## 11. Checklist de qualidade

Ao alterar este contrato (código novo, idioma novo, mudança de envelope):

- [ ] A tabela de famílias de chave (§6) reflete os bundles `_i18n/messages*.properties` reais.
- [ ] Os exemplos de payload (§7) são JSON válido e usam apenas entidades fictícias marcadas como exemplo.
- [ ] Toda mudança de comportamento do envelope está datada e explicada (o `code` é contrato público).
- [ ] Os documentos de API por domínio continuam referenciando esta página em vez de repetir o contrato.
- [ ] O documento pode ser lido isoladamente por uma IA.

## 12. Fontes normativas

- [../standards/cap-backend.md](../standards/cap-backend.md) — garantias obrigatórias do handler que emitem estes erros (§5) e resumo operacional do contrato (§6).
- [../standards/testing.md](../standards/testing.md) — como cobrir condições de erro e paridade de bundles com testes.
- [../standards/pitfalls.md](../standards/pitfalls.md) — armadilhas de runtime relacionadas (contrato de retorno de DML, colunas minúsculas em SQL cru).
- [guide.md](guide.md) — contrato editorial dos documentos de API por domínio.
- [`srv/lib/errors.js`](../../srv/lib/errors.js) — builder do envelope (implementação de referência).
