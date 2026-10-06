# Descontinuação de content pack — Runbook

Como retirar do catálogo um content pack que algum tenant tem instalado: release em dois deploys, o que o `pack-sync` grava na retirada e como conferir que a matriz antiga ficou vazia sem que o `active` mudasse.

**Componente:** catálogo de content packs (`srv/packs/`) e política `pack-sync` do worker (`srv/lib/pack-sync.js`)
**Severidade típica:** média — a retirada desliga detecção em tenant instalado
**Última revisão:** 2026-09-11

## 1. Sintoma

A MAV precisa tirar um pack do catálogo, porque o conteúdo dele foi para outros packs — como `btp-audit-baseline` e `btp-auditlog-corpus`, substituídos pelas 4 áreas de Audit Log — e ao menos um tenant tem esse pack instalado. O caso se reconhece por:

- o pack a retirar tem linha em `MAV_CONTEXT_CONTENTPACKS` de algum tenant (§2, passo 1); e
- apagar o arquivo de `srv/packs/` não resolve: o `pack-sync` pula o pack que saiu do catálogo, e as regras dele continuam ligadas e a matriz dele continua avaliando indefinidamente.

Depois do deploy de retirada, o estado correto se reconhece por: o pack some de `listContentPacks`, o `installContentPack` dele responde 409 `content_pack_deprecated`, e a matriz dele fica sem regras (§4).

## 2. Diagnóstico

Os comandos SQL rodam no schema do container do **tenant**: credenciais pela API do Service Manager e execução por script `hdb` via `cf ssh`, pela receita do [runbook DEV §4](RUNBOOK_DEV_HANA_FREE.md). `<schema>` é o schema do container; `<packId>` é o pack a retirar.

1. **O pack está instalado neste tenant?**

   ```sql
   SELECT PACKID, VERSION, LASTSYNCOUTCOME, MATRIX_ID
     FROM "<schema>".MAV_CONTEXT_CONTENTPACKS;
   ```

   - Confirmado: há linha com `PACKID = '<packId>'` — anote `VERSION` e `MATRIX_ID`. `MATRIX_ID` nulo é pack instalado antes da matriz gerenciada (ADR-0024).
   - Descartado: nenhuma linha com esse `PACKID` — o tenant não é afetado.

2. **Estado da matriz do pack** (guardar para a verificação):

   ```sql
   SELECT ID, NAME, ACTIVE, PUBLISHEDVERSION
     FROM "<schema>".MAV_CONTEXT_RULEMATRICES WHERE ID = '<MATRIX_ID>';
   SELECT COUNT(*) AS VINCULOS
     FROM "<schema>".MAV_CONTEXT_MATRIXRULES WHERE MATRIX_ID = '<MATRIX_ID>';
   SELECT COUNT(*) AS LIGADAS
     FROM "<schema>".MAV_CONTEXT_RULES WHERE PACK_PACKID = '<packId>' AND ENABLED = TRUE;
   ```

   - Esperado antes da retirada: uma linha com o `ACTIVE` que o cliente escolheu (anote o valor), `VINCULOS` com os vínculos das regras do pack e `LIGADAS` com as regras dele que ainda avaliam — é o que a retirada vai desligar.

3. **Os packs substitutos já estão instalados e ativos?**

   ```sql
   SELECT c.PACKID, c.VERSION, m.ACTIVE, m.PUBLISHEDVERSION
     FROM "<schema>".MAV_CONTEXT_CONTENTPACKS c
     LEFT JOIN "<schema>".MAV_CONTEXT_RULEMATRICES m ON m.ID = c.MATRIX_ID;
   ```

   - Pronto para o deploy 2 (§3, passo 3): cada substituto tem linha com `ACTIVE = TRUE`.
   - Não pronto: substituto ausente ou com `ACTIVE = FALSE` — a retirada deixaria o tenant sem a detecção que o pack antigo fazia, até o cliente ativar os substitutos.

4. **Alguma matriz do cliente vincula regras do pack?** A retirada remove os vínculos só da matriz gerenciada do pack; a matriz que o cliente montou ou copiou (`copyMatrix`) mantém os dela.

   ```sql
   SELECT m.ID, m.NAME, m.ACTIVE, COUNT(*) AS VINCULOS
     FROM "<schema>".MAV_CONTEXT_MATRIXRULES mr
     JOIN "<schema>".MAV_CONTEXT_RULES r ON r.ID = mr.RULE_ID
     JOIN "<schema>".MAV_CONTEXT_RULEMATRICES m ON m.ID = mr.MATRIX_ID
    WHERE r.PACK_PACKID = '<packId>' AND m.ORIGIN = 'USER'
    GROUP BY m.ID, m.NAME, m.ACTIVE;
   ```

   - Matriz listada: depois da retirada ela para de detectar essas regras — o motor lê `RULES.ENABLED` ao vivo — e o cliente não recebe aviso; combinar com ele antes do deploy 2. Cópias de regra feitas por `copyRule` têm `PACK_PACKID` nulo, não aparecem aqui e seguem avaliando.
   - Nenhuma linha: nenhuma matriz do cliente é afetada.

## 3. Ação

Release em **dois deploys**. Entre eles, o cliente adota os substitutos; é o deploy 2 que desliga o conteúdo antigo.

1. **Deploy 1 — catálogo aditivo.** Os packs substitutos entram em `srv/packs/`; o arquivo do pack a retirar fica **inalterado**. Deploy pela receita do [runbook DEV §3](RUNBOOK_DEV_HANA_FREE.md). Conferir com o token do assinante:

   ```http
   GET /main/listContentPacks()
   ```

   Esperado: os substitutos na lista, com `installed: false` até o cliente instalar.

2. **O cliente adota os substitutos** — ato do cliente, pelo assistente de onboarding ou pela API, com um `installContentPack` por pack (coleção em [`01_motor_de_regras.http`](../../api/requests/01_motor_de_regras.http)):

   ```http
   POST /main/installContentPack
   { "packId": "<packId-substituto>" }

   POST /main/setMatrixActive
   { "matrix": "<ID-da-matriz-do-substituto>", "active": true }
   ```

   Pré-condição para o passo 3: o §2, passo 3, mostra todos os substitutos com `ACTIVE = TRUE` em cada tenant do §2, passo 1.

3. **Deploy 2 — descontinuar.** ⚠️ **Aviso:** a partir da primeira passada do `pack-sync` depois deste deploy, o conteúdo do pack para de detectar em todo tenant que o tem. **Pré-condição:** passo 2 concluído, ou a janela sem detecção aceita e registrada. No arquivo do pack a retirar, acrescentar `deprecated` ao cabeçalho e **aumentar a versão**, mantendo `rules` como está:

   ```json
   "version": "2.0.0",
   "deprecated": { "replacedBy": ["<packId-substituto-1>", "<packId-substituto-2>"] }
   ```

   O aumento de versão é obrigatório: o sync só entra no pack quando `ContentPacks.version` difere da versão do catálogo. Antes do deploy, conferir na raiz do repositório cada pack e o catálogo inteiro (todo `replacedBy` precisa existir e ser pack vivo), e rodar a suíte do catálogo:

   ```bash
   node -e "const p=require('./srv/lib/content-packs'); p.catalog().forEach((k) => { p.assertValid(k); console.log(k.packId, k.version, k.deprecated ? 'descontinuado' : 'vivo'); })"
   node test/lib/test-pack-areas.js
   ```

   Esperado: o pack a retirar com a versão nova e `descontinuado`, e a suíte com exit 0. Pack ou catálogo inconsistente lança `content pack inválido: …` nomeando pack e regra — corrigir o arquivo antes de seguir. Deploy pela mesma receita do passo 1.

4. **O que o sync grava** (nenhuma ação manual). O worker roda a política `pack-sync` 5 s depois do boot e a cada `WORKER_POLICY_INTERVAL_MS` (default 600 000 ms). Na passada seguinte ao deploy, em cada tenant com o pack:

   | Onde | O que fica gravado |
   |---|---|
   | `MAV_CONTEXT_RULES` do pack (`ORIGIN = 'PACK'`) | `ENABLED = FALSE` em **todas**, inclusive nas que o cliente já tinha desligado; nenhuma é apagada, porque achados históricos apontam para elas |
   | `MAV_CONTEXT_MATRIXRULES` da matriz do pack | os vínculos das regras do pack são removidos — a matriz fica vazia |
   | `MAV_CONTEXT_MATRIXSOURCES` e `MAV_CONTEXT_MATRIXNOTIFICATIONTARGETS` da matriz do pack | intocados — escopo e destinatários são do cliente |
   | `MAV_CONTEXT_MATRIXRULES` de matrizes do cliente (`ORIGIN = 'USER'`, §2 passo 4) | intocados — as regras do pack param de avaliar nelas porque `ENABLED = FALSE` é lido ao vivo; cópias feitas por `copyRule` seguem avaliando |
   | `MAV_CONTEXT_MATRIXVERSIONS` | quando havia vínculo a remover: versão nova (`PUBLISHEDVERSION + 1`) com `SNAPSHOTRULES` = `[]`, `PUBLISHEDBY = 'pack-sync'` e o outcome em `COMMENT` |
   | `MAV_CONTEXT_CONTENTPACKS` | `VERSION` = a nova; `LASTSYNCOUTCOME` = `descontinuado → <replacedBy>: v<versão>: 0 atualizada(s), 0 criada(s), <N> desativada(s)` |
   | `MAV_CONTEXT_RULEMATRICES.ACTIVE` | **inalterado** — a ativação é do cliente ([ADR-0022](../../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md)) |

   Pack instalado sem matriz (`MATRIX_ID` nulo): as regras são desativadas e nenhuma matriz é criada.

5. **Depois, se o cliente quiser:** a matriz antiga continua visível no app de matrizes, e o cliente a desativa com `setMatrixActive(false)`. A matriz gerenciada não se exclui: o DELETE de matriz `origin = MAV` responde 403 `matrix_managed_composition`, com ou sem histórico.

## 4. Verificação

1. **Log do worker:**

   ```bash
   cf logs mav-ctx-worker --recent | grep "\[pack-sync\]"
   ```

   Esperado, por tenant com o pack: uma linha `regra '<nome>' desativada (pack descontinuado — pack <packId> v<antiga> → v<nova>)` por regra, `matriz do pack <packId> republicada (v<N> — …)` e `<packId> sincronizado — descontinuado → <replacedBy>: …`. Sem essas linhas 10 min depois do deploy, uma de três causas:

   - a versão do arquivo não foi aumentada;
   - a política falhou no tenant — `cf logs mav-ctx-worker --recent | grep "política 'pack-sync' falhou"` mostra a mensagem, que se repete a cada passada até a causa ser corrigida;
   - o catálogo foi recusado no boot. O `srv` roda o mesmo catálogo e cai primeiro, no bootstrap, antes de escutar a porta e sem a linha `falha no boot`: `cf logs mav-ctx-srv --recent | grep "content pack inválido"`. No worker, `cf logs mav-ctx-worker --recent | grep "falha no boot"`. Se o deploy parou na partida do `mav-ctx-srv`, o worker pode seguir de pé com o droplet anterior, e aí não há linha `falha no boot` a achar.

2. **SQL** (mesmo schema do §2):

   ```sql
   SELECT PACKID, VERSION, LASTSYNCOUTCOME
     FROM "<schema>".MAV_CONTEXT_CONTENTPACKS WHERE PACKID = '<packId>';
   SELECT COUNT(*) AS LIGADAS
     FROM "<schema>".MAV_CONTEXT_RULES WHERE PACK_PACKID = '<packId>' AND ENABLED = TRUE;
   SELECT COUNT(*) AS VINCULOS
     FROM "<schema>".MAV_CONTEXT_MATRIXRULES WHERE MATRIX_ID = '<MATRIX_ID>';
   SELECT TOP 1 VERSION, PUBLISHEDBY, SNAPSHOTRULES
     FROM "<schema>".MAV_CONTEXT_MATRIXVERSIONS WHERE MATRIX_ID = '<MATRIX_ID>' ORDER BY VERSION DESC;
   SELECT ACTIVE
     FROM "<schema>".MAV_CONTEXT_RULEMATRICES WHERE ID = '<MATRIX_ID>';
   ```

   Esperado, na ordem: `VERSION` = a nova e `LASTSYNCOUTCOME` começando por `descontinuado →`; `LIGADAS = 0`; `VINCULOS = 0`; a última versão com `PUBLISHEDBY = pack-sync` e `SNAPSHOTRULES` = `[]`; `ACTIVE` igual ao anotado no §2, passo 2.

   `SNAPSHOTRULES` é NCLOB: leia o valor na projeção e **nunca** o compare no `WHERE` — o HANA recusa comparar NCLOB ([pitfalls §3.1b](../../standards/pitfalls.md)).

3. **API** (token do assinante):

   ```http
   GET /main/listContentPacks()

   POST /main/installContentPack
   { "packId": "<packId>" }
   ```

   Esperado: o pack ausente da lista, e o install respondendo 409 `content_pack_deprecated` com a mensagem nomeando os substitutos.

## 5. Causa-raiz e prevenção

- Semântica da descontinuação e contrato: [api/01_Motor_de_Regras.md](../../api/01_Motor_de_Regras.md) (§ Content packs do produto) e [features/02_Content_Packs.md](../../features/02_Content_Packs.md); decisão do catálogo built-in com sync que preserva o estado do cliente: [ADR-0022](../../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md).
- Primeira aplicação: `btp-audit-baseline` e `btp-auditlog-corpus` → as 4 áreas de Audit Log ([PLAN_CTX_PACKS_AUDITLOG_POR_AREA](../../work/done/PLAN_CTX_PACKS_AUDITLOG_POR_AREA.md)), desenhada num único deploy, sem o deploy 1 separado, porque o único tenant instalado era o DEV — a janela sem detecção foi aceita.
