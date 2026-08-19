# PLAN — Watchdog de silêncio de fonte: finding sintético pelo pipeline normal, pisos 10/15 desacoplados e pack CONNECTIVITY

**TL;DR:** Política do worker (`silence-watchdog`) que, por tenant e a cada tick, compara a última ingestão efetiva de cada fonte `enabled` com a cadência esperada e, estourada a janela de silêncio, **sintetiza um evento canônico `source.silent` direto em `Events`** — idempotente por janela pela UNIQUE que já existe — para o pipeline normal classificar (pack novo da área `CONNECTIVITY`) e o digest entregar. Junto: **desacopla os pisos de cadência** (fonte 15 → 10 min; digest permanece 15 — emenda à P3 do master já aprovada) e **alarga `PackArea` para `String(20)`**. Resultado observável: fonte silenciada no DEV produz **exatamente 1 finding sintético por janela** e o digest o entrega com `messageId` real (L1); piso 10 aceito em fonte e recusado em digest. Re-derivação da F4c pelo charter do [ROTEIRO §4.5c](../../ROTEIRO_IMPLEMENTACAO.md) — substitui `PLAN_CTX_CONECTIVIDADE_SCC.md` (Revisão 9/ADR-0029).
**Status:** Executado *(aprovado pelo operador em 2026-08-19, na mesma decisão que autorizou derivar o PROMPT; executado e validado no mesmo dia)*
**Dependências:** [ADR-0029](../../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) (reescopo da frente — decisão-mãe) · [ADR-0016](../../architecture/adr/ADR-0016-job-orchestration-unica.md) (worker/policies) · [ADR-0017](../../architecture/adr/ADR-0017-porta-de-eventos-event-mesh.md) (pipeline único) · [ADR-0022](../../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) (packs built-in) · [ADR-0024](../../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) (governança pela matriz) · [ADR-0026](../../architecture/adr/ADR-0026-cadencia-de-digest-por-matriz.md) (piso de digest é decisão dele) · F4/F5 executadas · [PLAN_CTX_OCP_MOTOR](PLAN_CTX_OCP_MOTOR.md) (item 1 da F4c — registry de leitores — **entregue lá**, não re-planejado aqui). O [ADR-0028](../../architecture/adr/ADR-0028-conectores-de-estado-transicao-e-heartbeat.md) permanece **Proposta** — esta entrega NÃO o materializa (§0/P5).
**Escopo:** Schema (`PackArea`) · Service (pisos) · Worker/Connectors (política nova) · Content pack · Testes · Docs. **Sem app UI5** (§9 do template removida — o efeito visível é o digest; governança de ativação já tem tela na F7). **Fora de escopo (declarado):** leitor de estado do ADR-0028; 2º leitor pull e a guarda de troca de tipo (R4 do [PLAN_CTX_OCP_MOTOR](PLAN_CTX_OCP_MOTOR.md)); porta push S/4 ([PLAN_CTX_INGESTAO_S4_PUSH](../PLAN_CTX_INGESTAO_S4_PUSH.md)); fontes `CALM`/`CPI_MPL` (ROTEIRO §4.5d); knob de janela por fonte (§3.4 — invariante 11).
**Arquivos afetados:**
- `db/schema.cds` — `PackArea : String(10)` → `String(20)` + valor `CONNECTIVITY` (linhas 112-117)
- `srv/service.js` — `SCAN_FLOOR_MINUTES` 15 → 10 (linha 66) e **nova** `DIGEST_FLOOR_MINUTES = 15` usada só em `validateDigestCadence` (linhas 1187-1195)
- `srv/connectors/watchdog.js` — **NOVO**: a política `silence-watchdog` (detecção + síntese + classificação)
- `srv/connectors/index.js` — call site: `policies.register('silence-watchdog', …)` no bloco `registerAll()` (linhas 40-62)
- `srv/connectors/normalize.js` — vocabulário canônico ganha `source.silent` (origem sintética, com decisão de produto = este PLAN)
- `srv/packs/connectivity-baseline.v1.json` — **NOVO**: pack da área `CONNECTIVITY` com a regra `source-silent`
- `test/lib/test-watchdog.js` — **NOVO**: bateria TC-WDG (detecção, idempotência, anti-autoalimentação, grace)
- `test/lib/*` — suítes que assumem piso 15 em fonte ajustadas ao 10/15 desacoplado
- `docs/api/02_Ingestao_e_Fontes.md` + `docs/runtime/ENVIRONMENT_PARAMS.md` — semântica do watchdog + params novos
- `docs/ROTEIRO_IMPLEMENTACAO.md` — §4.5c itens 2-4 marcados entregues no fecho; labels do mermaid §"Dependências" já corrigidos na redação (ver §0.1)

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-08-19 (nota de fecho)
>
> **Entregue e provado.** A política `silence-watchdog` (`srv/connectors/watchdog.js`, call site `srv/connectors/index.js:52`) sintetiza `source.silent` em `Events` para fonte `enabled` sem evento não-sintético na janela **deslizante** `[now − winMs, now]`, com id determinístico pelo **slot** da grade, idempotência estrutural pela UNIQUE (hash = função exata do id) e classificação feita por ela mesma. Pisos desacoplados (`SCAN_FLOOR_MINUTES = 10` em `srv/service.js:70`, `DIGEST_FLOOR_MINUTES = 15` em `:78`), `PackArea String(20)` com `CONNECTIVITY`, pack `connectivity-baseline` e as duas envs registradas. Suíte **42/42 pass, 0 fail** (baseline 41; 15 casos TC-WDG), `npm run lint` e `lint:docs` exit 0, **8 mutações discriminadoras** com revert por hash (as duas últimas nasceram da revisão adversarial). **Runtime no HANA do DEV** (probe do módulo deployado via `cf ssh mav-ctx-srv`): medido DEPOIS da correção adversarial — `silencio=[03:26:04.909Z → 05:26:04.909Z] slot=2026-08-19T04:00:00.000Z synth=1`, 2º sweep no mesmo slot `deduped:1`, 1 `FINDING NEW crit=HIGH` e digest `SENT` com `deliveryId=<6b16bacf-7fd1-f20a-87bb-1ec7d6914e32@mavhub.com>` (messageId real — L1), tenant devolvido ao estado anterior. Detalhe e outputs na [RESOLVIDA §15](DIVIDA_TECNICA_RESOLVIDA.md).
>
> **O que a execução ensinou sobre ESTE PLAN:**
> 1. **O §3.3/§3.4 colou duas janelas que são coisas diferentes, e a colagem alarmava fonte saudável.** Medir o silêncio contra o início do SLOT dá um look-back de `now − slotStart` — de ~0 a `winMs`. Reproduzido antes de corrigir: fonte de cadência 60 com evento às 11:55 virava `source.silent` no tick das 12:04, com `lastEventAt` de 9 minutos antes **dentro do próprio payload** que afirmava 180 min de silêncio; como o 1º tick após cada fronteira cai 0–10 min dentro do slot novo, seriam ~8 alarmes falsos HIGH por dia **por fonte saudável**. O desenho entregue separa: grade **só** para identidade, medição **deslizante** `[now − winMs, now]` — que é, aliás, a disciplina que a própria grace do §3.4 já usava três linhas acima no código. **Regra que fica:** quando uma janela serve para *identificar* e para *medir*, são duas janelas; escrever "a janela" no PLAN é o bastante para a implementação colar as duas.
> 1b. **O hash da identidade tem de ser função EXATA do id — e "quase" reabre o buraco.** O §3.4 pôs o payload inteiro no `payloadHash`; corrigi tirando `scanWatermarkTo`/`lastEventAt` e **deixei** `expectedEveryMinutes`/`windowEnd`, que também são voláteis: as grades **aninham** (toda fronteira de 180 min também é de 60/30), então um `PATCH` de cadência mantém o `nativeEventId` e muda o hash — 2 sintéticos com id idêntico, medido. **Regra que fica:** com UNIQUE composta, o hash de um registro que o produto **fabrica** deve depender só do que a chave natural já codifica; qualquer campo a mais é uma porta de duplicata, e meia-correção não fecha porta.
> 2. **O §3.1 acertou a decisão que mais importava.** Escolher "ausência de eventos" em vez de "watermark parado" foi o que separou um watchdog que funciona de um cego: medido no DEV, a fonte tinha `scanWatermarkTo` em 03:55 e último evento real em 01:55 — watermark **avançando** sobre silêncio real. A tabela de opções do §3.1 já dizia isso; a medição confirmou com número.
> 3. **A §5.1 subdimensionou os efeitos colaterais em suítes alheias.** O pack novo derrubou o TC-F2-4b (que fixava `list.length === 1`) e a política nova derrubou a asserção das "5 políticas" do `test-scan-pipeline`. É o guard funcionando (R6 previu), mas o PLAN não listou **quais** suítes teriam de mudar — e essa lista é conferível na redação com um grep. **Regra que fica:** artefato que entra num registry enumerado por teste (packs, políticas, executores, áreas) exige, no PLAN, o inventário dos testes que fixam contagem.
> 4. **O §5.2 pediu "≥1 elo em SQL bruto" e a execução mostrou algo melhor: rodar o módulo deployado dentro do droplet.** `not like`, comparação de `Timestamp` ISO e o código de violação de UNIQUE são todos dialeto — no sqlite tudo passa. O probe com `cds.model` linkado **antes** do `connect` provou os três contra o HANA real e ainda permitiu semear e **limpar** a matriz de teste no mesmo ato.
> 5. **A §3.4 acertou ao deixar o knob por fonte fora (invariante 11), e a execução mostrou por quê:** os dois parâmetros globais bastaram para toda a bateria e para o probe (que usou `cycles:1, minWindow:10` como override de teste, não como coluna nova).
> 6. **A suíte verde, as 6 mutações e a prova em runtime NÃO teriam pego os dois defeitos Altos — quem pegou foi a revisão adversarial.** Os casos existentes semeavam o evento real *dentro* do slot e nunca mexiam na cadência entre sweeps: exatamente os dois pontos cegos. Cinco lentes independentes atacaram o código e quatro convergiram no mesmo defeito da janela, cada achado passando ainda por um cético instruído a refutar. **Regra que fica:** teste prova a tabela-verdade que o autor imaginou; para entrega que decide sozinha (política de fundo, guarda, classificador) a revisão adversarial não é luxo de fim de onda — é o passo que encontra a premissa errada, e ela custa menos do que um alarme falso 8×/dia na caixa do cliente.

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **Revisão 9/[ADR-0029](../../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md)** (operador, 2026-08-10): sem conexão nova, sem túnel — o watchdog opera **somente sobre dados já ingeridos** | Nenhuma destination, credencial ou chamada externa entra neste PLAN; a detecção é 100% SQL sobre `Events`/`Sources` do próprio tenant |
| P2 | **Emenda à P3 do master** (operador, 2026-08-10): piso de cadência de **fonte** = 10 min; piso de **digest** permanece 15; teto 1440 continua compartilhado | Duas constantes separadas em `srv/service.js`; leitura conservadora já emendada no master: **detecção ≤ 10 min possível; aviso ponta-a-ponta = detecção + cadência do digest** (o ponto R9 do PLAN histórico foi resolvido assim) |
| P3 | **Silêncio vira EVENTO no pipeline normal, nunca Finding direto** — decorre de [ADR-0024](../../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) (a matriz é a unidade de ativação) e [ADR-0017](../../architecture/adr/ADR-0017-porta-de-eventos-event-mesh.md) (pipeline único) | Cliente governa o alarme ativando/desativando a **regra** na matriz — nenhum flag novo; classificação, supressão, cooldown, digest e L1 vêm de graça; nenhuma segunda fonte de verdade para o digest ler |
| P4 | Item 1 da F4c (registry de leitores) **ENTREGUE em 2026-08-14** pelo [PLAN_CTX_OCP_MOTOR](PLAN_CTX_OCP_MOTOR.md) | Não re-planejar; a guarda de troca de tipo sob fonte em uso segue como pré-condição registrada do 2º leitor (R4 daquele PLAN) |
| P5 | [ADR-0028](../../architecture/adr/ADR-0028-conectores-de-estado-transicao-e-heartbeat.md) permanece **Proposta** (sem consumidor sem túnel; candidata: `CALM`) | Nada de modelo transição/heartbeat aqui: o watchdog não é leitor de estado, é política sobre dados ingeridos — o contrato de `readers.js` **não** é estendido (a nota `PENDENTE-CONSUMIDOR` de `srv/connectors/readers.js:16-18` continua verdadeira) |
| P6 | Inglês é o idioma canônico ([ADR-0032](../../architecture/adr/ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md)); catálogo/pack servem `pt`+`en` | Pack novo nasce com os dois idiomas em `name`/`description` das regras (contrato TC-F7-15) |
| P7 | O DEV consegue simular o cenário (fonte silenciada = revogar credencial da destination OU desligar o serviço de auditoria na origem) | Porta 3 do DoD é exigível — esta frente **não** nasce com `DT-VALIDATION-RUNTIME-PENDING` |

### 0.1 Correção de premissa herdada (medições do husk que envelheceram)

O corpo histórico (`PLAN_CTX_CONECTIVIDADE_SCC.md`, §0.2) mediu os pisos em `srv/service.js:57/212/753` (2026-08-10). Medição desta redação (2026-08-19): a constante está em **`srv/service.js:66`**, o guard de fonte em **`:523-527`** (com `tierFloorFor` comentado ao lado — futura precedência por tier, fora deste escopo) e o guard de digest em **`:1187-1195`** (`validateDigestCadence`). O achado central segue válido: **é a mesma constante nos dois guards**.

Segunda correção: o mermaid do [ROTEIRO §"Dependências entre frentes"](../../ROTEIRO_IMPLEMENTACAO.md) ainda rotulava F4c com o gatilho morto `/api/monitoring exposto` (pré-Revisão 9) e F4b com `CC + Event Mesh` — a prosa da mesma seção já dizia o contrário ("F4c … sem gatilho externo"). **Corrigido nesta redação** (labels alinhados à prosa), não na execução: link/label quebrado não espera PROMPT.

---

## 1. Contexto

### 1.0 Linhagem

Este arquivo **substitui** `PLAN_CTX_CONECTIVIDADE_SCC.md` — a re-derivação prevista no cabeçalho daquele arquivo desde a Revisão 9. O conector `SCC_MONITOR` morreu com o [ADR-0029](../../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) (o túnel que ele leria é proibido; o `S4_PRIVATE` que ele vigiava saiu do portfólio); o corpo histórico vive no histórico git e as decisões de morte no ADR-0029 e no [ROTEIRO §4.5c](../../ROTEIRO_IMPLEMENTACAO.md). Desta linhagem sobrevivem, absorvidos aqui: a decisão dos **pisos 10/15 desacoplados** (§0.2 de lá → §0.1/P2 daqui), a **área `CONNECTIVITY` com `PackArea String(20)`**, e o desenho do registry de leitores — já entregue (P4).

### 1.1 Estado atual (com âncora)

- **Pipeline pull**: o executor `SCAN` lê por janela via registry `READERS` (`srv/connectors/readers.js:23-25`), normaliza (`MAPPERS`, `srv/connectors/normalize.js:205`), insere em `Events` com dedupe estrutural pela UNIQUE (`db/schema.cds:415` — `[source, nativeEventId, payloadHash]`), **classifica antes de avançar o watermark** (`srv/connectors/scan.js:207-218`, chamando `classifier.classifyPending` — `srv/lib/classifier.js:248`) e agenda o próximo ciclo. O watermark só avança monotonicamente (`scan.js:217-218`).
- **Consequência medida**: janela varrida com sucesso e **0 registros** avança o watermark normalmente — fonte muda na origem (ex.: serviço de auditoria desligado) é invisível para toda a telemetria atual.
- **Políticas por tenant**: registry `policies` (`srv/worker/policies.js:21-37`), tick do worker (`srv/worker/loop.js:238-243`); registradas hoje: `scan-recovery`, `pack-sync`, `digest-schedule`, `storage-janitor`, `retention-schedule` (`srv/connectors/index.js:46-60`).
- **Pisos**: `SCAN_FLOOR_MINUTES = 15` (`srv/service.js:66`) governa a cadência da FONTE (`:523-527`) **e** a do DIGEST (`:1187-1195`); teto `SCAN_CEILING_MINUTES = 1440` (`:68`) compartilhado.
- **Packs**: `PackArea : String(10) enum { SECURITY, BASIS, IDENTITY, S4 }` (`db/schema.cds:112-117`); pack built-in existente `srv/packs/btp-audit-baseline.v1.json` (regras casam `field`/`operator`/`value` sobre o evento normalizado — ex.: `eventType EQ authentication.failed`); distribuição pela política `pack-sync` (ADR-0022).
- **Findings**: UNIQUE `[event, rule, matrix]` (`db/schema.cds:484`); digest por matriz (ADR-0026) com contrato anti-falso-SENT (L1).
- **`Sources`**: `cuid, managed` (tem `createdAt`), `enabled`, `scanEveryMinutes` (default 60), `scanWatermarkTo`, `scanLookbackMinutes` (`db/schema.cds`, entidade `Sources`).
- **`Events` não tem timestamp de inserção** — os campos são `source, nativeEventId, payloadHash, occurredAt, actorId, normalized, classifiedAt`; `occurredAt` é o relógio da ORIGEM.

### 1.2 Problema

"`Findings` vazio é indistinguível de 'nada aconteceu'" ([ROTEIRO §4.5c](../../ROTEIRO_IMPLEMENTACAO.md)) — e as duas causas de silêncio são invisíveis hoje:

1. **Origem muda** (auditoria desligada, escopo revogado, categoria desativada no emissor): os scans **continuam verdes**, watermark avança, 0 eventos — nenhum warn, nenhum finding, nenhum aviso ao cliente. É exatamente o gap que o `audit-gap-watchdog` do Sentinel fecha (harvest §1.5-⑥ do [PLAN master](../PLAN_CTX_MASTER.md)) — para um produto de vigilância, auditoria silenciada é **o** incidente, não ausência de incidente.
2. **Cadeia de varredura quebrada por causa externa** (credencial expirada, destination apagada): o job falha e o `scan-recovery` re-enfileira, mas se a causa persistir a fonte fica indefinidamente sem ingestão — o operador vê `lastError` se olhar; **o cliente não vê nada**.

Nenhum sinal alcança o canal do cliente (digest). A frente é aditiva sobre F4+F5, sem gatilho externo, fora do caminho crítico (ROTEIRO §"Leituras práticas").

### 1.3 Objetivo (verificável)

- Fonte `enabled` sem evento não-sintético dentro da janela de silêncio → **exatamente 1** linha em `Events` com `nativeEventId = ctx.silence:<sourceID>:<windowStart>` por janela (SQL bruto conta 1), classificada → **exatamente 1** `Finding` (UNIQUE), entregue no digest com `messageId` real (L1).
- Rodar a política N vezes na mesma janela **não** duplica nada (idempotência estrutural).
- `POST /odata/v4/main/Sources` com `scanEveryMinutes: 10` → aceito; `9` → `cadence_below_floor` citando 10; `PATCH` de matriz com `digestEveryMinutes: 14` → `cadence_below_floor` citando 15 (pisos desacoplados, discrimináveis).
- Pack `connectivity-baseline` instalado pelo `pack-sync` com `area: CONNECTIVITY` aceita pelo schema.

---

## 2. Modelo de dados

Uma única mudança de schema, sem migração de dados:

```cds
// db/schema.cds:112 — ANTES
type PackArea : String(10) enum {
  SECURITY = 'SECURITY'; BASIS = 'BASIS'; IDENTITY = 'IDENTITY'; S4 = 'S4';
}
// DEPOIS (alargamento + valor novo; valores existentes ≤ 10 chars → widening puro, sem migration)
type PackArea : String(20) enum {
  SECURITY     = 'SECURITY';
  BASIS        = 'BASIS';
  IDENTITY     = 'IDENTITY';
  S4           = 'S4';
  CONNECTIVITY = 'CONNECTIVITY';   // F4c — silêncio/atraso de ingestão; recebe CALM/CPI_MPL depois (ROTEIRO §4.5d)
}
```

**Nenhuma coluna nova** em `Sources`/`Events`: a idempotência do evento sintético usa a UNIQUE existente e a detecção usa colunas existentes (§3.3). Knob por fonte fica de fora (invariante 11 — §3.4).

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `type PackArea` | **Existente (alterado)** | `db/schema.cds:112` |
| `Events` + UNIQUE idempotência | **Existente** | `db/schema.cds:398` (`entity Events`), `:415` (annotate) |
| `Findings` UNIQUE `[event, rule, matrix]` | **Existente** | `db/schema.cds:484` |
| `Sources.enabled/scanEveryMinutes/createdAt` | **Existente** | `db/schema.cds` (entity `Sources : cuid, managed`) |
| `classifier.classifyPending` | **Existente** | `srv/lib/classifier.js:248` (export `:403`) |
| registry `policies` | **Existente** | `srv/worker/policies.js:21` (`register`), call sites `srv/connectors/index.js:46-60` |
| `srv/connectors/watchdog.js` | **NOVO (criado neste PLAN)** | política + síntese |
| `srv/packs/connectivity-baseline.v1.json` | **NOVO (criado neste PLAN)** | pack da área nova |
| `source.silent` no vocabulário | **NOVO (criado neste PLAN)** | `srv/connectors/normalize.js` (tabela exportada) |
| `DIGEST_FLOOR_MINUTES` | **NOVA (criada neste PLAN)** | `srv/service.js` (ao lado da `SCAN_FLOOR_MINUTES`) |

---

## 3. Arquitetura — decisões

### 3.1 O sinal de silêncio: ausência de EVENTOS, não watermark nem jobs

| Critério | **A — ausência de eventos não-sintéticos na janela (escolhida)** | B — watermark parado | C — ausência de job `COMPLETED` |
|---|---|---|---|
| Detecta origem muda (scans verdes, 0 registros) | **Sim** — é o caso do harvest ⑥ | **Não** — watermark avança com 0 registros (`scan.js:217`) | **Não** — job completa normalmente |
| Detecta cadeia quebrada (scan falhando) | **Sim** — sem scan, sem evento | Sim | Sim |
| Mede o que o cliente compra | **Sim** — "estou recebendo o que a fonte devia produzir?" | Não — mede a mecânica interna | Não — mede o worker (`scan-recovery` já cobre) |
| Custo | 1 `SELECT` com `EXISTS`/`max` por fonte por tick, limitado pela retenção | 1 leitura de `Sources` | 1 leitura de `Jobs` |

**B e C rejeitadas** como sinal (cegas para a causa nº 1 — a mais grave); B entra apenas como **enriquecimento** do payload sintético (`scanWatermarkTo` distingue "varri e não havia" de "não consegui varrer" — diagnóstico, não predicado).

### 3.2 Onde o silêncio nasce: evento sintético no pipeline, nunca atalho

| Critério | **A — evento sintético em `Events` (escolhida)** | B — `Finding` direto | C — notificação direta |
|---|---|---|---|
| Governança do cliente | Regra do pack na matriz (ADR-0024) — ativa/desativa sem flag novo | Exigiria flag/knob próprio | Idem + fura canal |
| Idempotência | UNIQUE de `Events` **já existente** absorve corrida entre ticks/instâncias | UNIQUE de Findings exige `event` — teria de inventar evento fantasma | Nenhuma — spam |
| Supressão/cooldown/digest/L1 | **De graça** — caminho normal da F5 | Parcial | Nada |
| Auditabilidade | O evento é registro factual ("janela X sem ingestão") mesmo sem regra ativa | Só existe se alarmar | Nada persiste |

**Decisão:** A. O watchdog **afirma um fato** (evento); a **política de alarme** é do cliente (regra na matriz) — separação idêntica à do resto do produto.

### 3.3 Identidade determinística e janela em grade fixa

> **⚠️ CORRIGIDO NA EXECUÇÃO (2026-08-19) — esta seção colava duas janelas que são coisas diferentes.** O texto original mandava medir o silêncio contra o mesmo `windowStart` da grade, e isso alarma fonte SAUDÁVEL em toda virada (look-back efetivo = `now − windowStart`, de ~0 a `winMs`). O desenho entregue separa: **slot da grade só para a IDENTIDADE**; **medição em janela DESLIZANTE `[now − winMs, now]`**; `payloadHash` = função exata do que o `nativeEventId` codifica; `occurredAt` = instante da detecção (o fim do slot está no futuro). Detalhe e prova na nota de fecho (lições 1 e 6) e nos findings F3/F8/F9 do PROMPT.

- `nativeEventId = 'ctx.silence:' + source.ID + ':' + slotStart.toISOString()` — o prefixo **`ctx.silence:`** é o namespace reservado de evento sintético (colisão com id nativo de fonte real é impossível por construção: nenhum emissor usa esse prefixo; teste estrutural garante).
- `slotStart = floor(now / windowMs) * windowMs` — **grade alinhada à época**, independente do instante do tick: dois ticks (ou duas instâncias do worker) no mesmo slot calculam o MESMO id e o segundo INSERT morre na UNIQUE (mesmo padrão M2 do scan). *Sem* grade, cada tick criaria janela própria → duplicata por corrida.
- `payloadHash = sha256(stableStringify({ eventType, sourceId, slotStart }))` — **só o que o id já codifica**. Campo volátil no hash faz a 2ª inserção do mesmo slot deixar de colidir (a UNIQUE é a tripla), e volta a duplicar. `occurredAt` = instante da detecção; o payload de diagnóstico (cadência, ciclos, watermark, última ingestão) fica **fora** do hash.
- **Recorrência**: silêncio persistente produz 1 evento por janela subsequente — é a semântica desejada ("continua mudo"), com taxa limitada pela própria janela; `cooldownMinutes: 0` na regra (a janela já é o rate-limit; cooldown extra silenciaria janelas legítimas).

### 3.4 Parâmetros e vocabulário (o charter §4.5c delega a este PLAN)

| Parâmetro | Valor | Racional |
|---|---|---|
| `WATCHDOG_SILENCE_CYCLES` (env, novo) | default **3** | Janela = `max(cycles × scanEveryMinutes, WATCHDOG_MIN_WINDOW_MINUTES)`; 3 ciclos toleram 1 falha transitória + 1 recovery sem alarmar |
| `WATCHDOG_MIN_WINDOW_MINUTES` (env, novo) | default **30** | Piso anti-ruído: em cadência 10, janela nunca < 30 por default; operador pode baixar para 10 (`cycles=1`, min=10) onde "qualquer silêncio é anômalo" — é isso que a P2 tornou possível |
| Grace de fonte nova | `Sources.createdAt > now − janela` → não avalia | Fonte recém-criada ainda não deve nada; **fonte nunca-varrida vencida a grace ALARMA** (destination quebrada desde o dia 1 é exatamente o caso "comprou e não ligou") |
| Fonte `disabled` | fora do escopo do watchdog | Silêncio escolhido não é incidente (charter: "cada fonte `enabled`") |
| `eventType` canônico | **`source.silent`** (novo, origem sintética) | Entra no vocabulário FECHADO de `normalize.js` **com decisão de produto = este PLAN** (contrato do registry); a tabela exportada alimenta teste e doc — regra do pack casa `eventType EQ source.silent`, nunca formato cru |
| Payload normalizado | `{ eventType, objectType:'source', windowStart, windowEnd, lastEventAt\|null, expectedEveryMinutes, cycles, scanWatermarkTo\|null }` | `scanWatermarkTo` distingue as duas causas (§3.1); `actorId = null` (não há ator) |

Ambos os env params entram em `docs/runtime/ENVIRONMENT_PARAMS.md` na mesma janela (guard `test-env-registry` exige). **Knob por fonte NÃO entra** (invariante 11): o consumidor real de tuning fino ainda não existe; quando existir, a decisão é coluna em `Sources` — registrado como fora de escopo, não como esquecimento.

### 3.5 Tabela de corrida — o watchdog alcança linhas que já têm dono

| Caminho | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|
| `SCAN` (executor, existente) | cadência da fonte (≥ 10 min) | janela watermark → now | `Events` novos + `classifiedAt` via `classifyPending` + watermark |
| `silence-watchdog` (política, NOVO) | tick de política (~10 min) | fonte `enabled`, sem evento não-sintético na janela, grace vencida | `Events` sintético + `classifiedAt` via `classifyPending` |
| `classifyPending` (chamado pelos dois) | idem chamadores | `classifiedAt IS NULL` por fonte | `Findings` (UNIQUE `[event, rule, matrix]`) + `classifiedAt` |

Convergências e por que não há corrida: (1) os dois INSERTs em `Events` convergem na **mesma UNIQUE** — estados idênticos para a mesma causa; (2) `classifyPending` é idempotente por `classifiedAt IS NULL` + UNIQUE de `Findings` — dois chamadores simultâneos não duplicam (já provado na F5). **O watchdog PRECISA chamar `classifyPending` ele mesmo**: no cenário "cadeia quebrada" (causa nº 2) o scan não roda — sem a chamada própria, o evento sintético ficaria `classifiedAt IS NULL` para sempre e o watchdog seria inútil exatamente no pior caso. **Anti-autoalimentação**: o predicado de detecção EXCLUI eventos com prefixo `ctx.silence:` — senão o próprio evento sintético contaria como "atividade" e uma fonte muda alarmaría uma janela e calaria para sempre (TC-WDG-6 prova por mutação).

### 3.6 Pisos desacoplados (decisão herdada da linhagem, P2)

`SCAN_FLOOR_MINUTES = 10` e **nova** `DIGEST_FLOOR_MINUTES = 15`, cada uma no seu guard; teto 1440 continua único (nada o distingue entre eixos). Consequência aritmética já emendada no master §3.2: com o piso da fonte em 10, o pior caso do recovery numa fonte no piso é reparado um ciclo depois (10 min), não antes dele — sem corrida nova (predicado "sem job vivo" inalterado).

### 3.7 Diagrama

```
tick de políticas (~10 min, por tenant)
  └─ silence-watchdog
       para cada Source enabled com grace vencida:
         janela = grade( max(cycles×cadência, minWindow) )
         EXISTS Events não-sintético com occurredAt ≥ windowStart?
           ├─ sim → nada (fonte ativa)
           └─ não → INSERT Events { ctx.silence:<src>:<winStart>, occurredAt=winEnd }
                      │  (UNIQUE absorve tick/instância concorrente → idempotente)
                      └─ classifyPending(src)  →  Findings (regra source-silent
                                                   do pack CONNECTIVITY, se ativa
                                                   na matriz)  →  digest (L1)
```

---

## 4. Implementação

### 4.1 `srv/service.js` — pisos

```js
// ANTES (srv/service.js:66-68)
const SCAN_FLOOR_MINUTES = 15;
// …
const SCAN_CEILING_MINUTES = 1440;
// DEPOIS
const SCAN_FLOOR_MINUTES = 10;    // fonte — P3 do master (emenda 2026-08-10)
const DIGEST_FLOOR_MINUTES = 15;  // digest — ADR-0026; NUNCA a mesma constante da fonte (linhagem §0.2)
const SCAN_CEILING_MINUTES = 1440; // teto único, deliberado
```

Em `validateDigestCadence` (`:1187-1195`): as duas ocorrências de `SCAN_FLOOR_MINUTES` trocam para `DIGEST_FLOOR_MINUTES` (o envelope `cadenceBelowFloor(v, floor)` já carrega o número — mensagem continua correta sem mudança de i18n). O guard da fonte (`:523-527`) **não muda de texto** — passa a valer 10 pela constante.

### 4.2 `srv/connectors/watchdog.js` (NOVO — esqueleto de contrato)

```js
'use strict';
/**
 * silence-watchdog — política por tenant (ADR-0016): fonte `enabled` sem
 * evento NÃO-sintético dentro da janela de silêncio ganha 1 evento canônico
 * `source.silent` por janela, direto em `Events`, e classificação imediata.
 * Idempotência ESTRUTURAL pela UNIQUE de Events (id determinístico em grade
 * fixa — §3.3 do PLAN). NÃO é leitor (readers.js intacto — ADR-0028 Proposta).
 */
const SYNTH_PREFIX = 'ctx.silence:';

function windowFor(source, nowMs, { cycles, minWindowMinutes }) {
  const winMs = Math.max(cycles * source.scanEveryMinutes, minWindowMinutes) * 60000;
  const start = Math.floor(nowMs / winMs) * winMs;            // grade fixa (§3.3)
  return { startMs: start, endMs: start + winMs, winMs };
}

async function sweep(db, ctx /* { tenant, logger, now? } */) {
  // 1. SELECT Sources enabled com createdAt ≤ now − janela (grace)
  // 2. por fonte: EXISTS Events (source, occurredAt ≥ windowStart,
  //    nativeEventId NOT LIKE 'ctx.silence:%')  → ativa? continue
  // 3. INSERT Events { nativeEventId: SYNTH_PREFIX+ID+':'+startISO,
  //    occurredAt: windowEnd, payloadHash: sha256(stable(payload)),
  //    normalized: JSON.stringify(payload) } — duplicata da UNIQUE = já feito (ok)
  // 4. classifyPending(db, { cds, sourceId, now, logger })  — SEMPRE (§3.5)
}
module.exports = { sweep, windowFor, SYNTH_PREFIX };
```

Detalhes fixados: erro em uma fonte **não** derruba a varredura das demais (try/catch por fonte, mesmo padrão das políticas vizinhas); log 1 linha por síntese (`[watchdog] tenant=… source=… window=…`); leitura de env pelo helper `positiveIntEnv` existente (`srv/service.js` `_testables`) ou equivalente local — nunca `parseInt` solto.

### 4.3 `srv/connectors/index.js` — call site

```js
// DEPOIS (dentro de registerAll(), junto das políticas F4/F5 — :46-60)
// F4c — silêncio de fonte vira evento sintético no pipeline normal (PLAN_CTX_WATCHDOG_SILENCIO §3).
policies.register('silence-watchdog', (db, ctx) => watchdog.sweep(db, ctx));
```

### 4.4 `srv/connectors/normalize.js` — vocabulário

`source.silent` entra na estrutura exportada do vocabulário canônico com origem `synthetic` (produzido por `watchdog.js`, não por mapper — a tabela é o contrato que teste TC-F4-1 e doc de API consomem; a regra do pack referencia este valor). `MAPPERS` **não** muda.

### 4.5 `srv/packs/connectivity-baseline.v1.json` (NOVO)

```json
{
  "packId": "connectivity-baseline",
  "name": { "pt": "Conectividade — silêncio de ingestão", "en": "Connectivity — ingestion silence" },
  "area": "CONNECTIVITY",
  "version": "1.0.0",
  "baselineProtected": false,
  "description": { "pt": "…", "en": "…" },
  "rules": [{
    "ruleKey": "source-silent",
    "name": { "pt": "Fonte sem ingestão", "en": "Source gone silent" },
    "description": { "pt": "Fonte habilitada não produziu nenhum evento dentro da janela esperada — auditoria desligada na origem ou cadeia de varredura quebrada.", "en": "An enabled source produced no events within the expected window — auditing disabled at the origin or a broken scan chain." },
    "field": "eventType", "operator": "EQ", "value": "source.silent",
    "criticality": "HIGH", "cooldownMinutes": 0, "notify": true
  }]
}
```

`baselineProtected: false` — deliberado: silêncio pode ser esperado (sandbox, ambiente sazonal); o cliente pode desativar **a regra** sem perder o registro factual (o evento sintético continua nascendo — §3.2, auditabilidade).

---

## 5. Testes

### 5.1 Cenários (`test/lib/test-watchdog.js` + ajustes)

| # | Cenário | Setup | Ação | Esperado |
|---|---|---|---|---|
| TC-WDG-1 | Silêncio → 1 evento+finding | fonte `enabled`, grace vencida, 0 eventos na janela; regra ativa em matriz | `sweep()` | 1 `Events` `ctx.silence:*`, 1 `Finding`; log de síntese |
| TC-WDG-2 | Idempotência intra-janela | estado do TC-WDG-1 | `sweep()` 3× na mesma janela | continua **1** evento, **1** finding |
| TC-WDG-3 | Janela seguinte | avançar `now` para a próxima janela da grade | `sweep()` | 2º evento (id da janela nova), 2º finding |
| TC-WDG-4 | Fonte ativa não alarma | evento real com `occurredAt` dentro da janela | `sweep()` | 0 sintéticos |
| TC-WDG-5 | Grace de fonte nova | `createdAt` dentro da janela | `sweep()` | 0 sintéticos; vencida a grace sem varredura alguma → alarma |
| TC-WDG-6 | **Anti-autoalimentação (mutação)** | só o sintético da janela anterior como "atividade" | `sweep()` | alarma de novo; **remover o filtro `NOT LIKE 'ctx.silence:%'` faz o teste FALHAR** (discriminador provado) |
| TC-WDG-7 | `disabled` fora | fonte `enabled:false` muda | `sweep()` | 0 sintéticos |
| TC-WDG-8 | Cadeia quebrada classifica | scan nunca rodou (sem watermark); evento sintético inserido | `sweep()` | `classifyPending` foi chamado pelo watchdog (finding existe sem nenhum SCAN) |
| TC-WDG-9 | Pisos desacoplados (discriminador) | — | `Sources` com 10 / 9; digest com 15 / 14 | 10 aceito, 9 → `cadence_below_floor(10)`; 15 aceito, 14 → `cadence_below_floor(15)` — **um teste que falha se as constantes voltarem a ser uma** |
| TC-WDG-10 | Pack×vocabulário síncronos | — | teste estrutural | `value` de toda regra do pack ∈ vocabulário exportado de `normalize.js`; `CONNECTIVITY` ∈ `PackArea` do CSN |
| TC-WDG-11 | Erro por fonte não derruba a varredura | 2 fontes, 1ª com erro injetado | `sweep()` | 2ª fonte avaliada; erro logado |

Suítes existentes que assumem piso 15 em **fonte** são ajustadas (baseline atual da suíte: 41/41 — regressão zero é critério).

### 5.2 Cadeia de observação — silêncio no DEV até o e-mail

Material declarado (lição do [PLAN_CTX_OCP_MOTOR](PLAN_CTX_OCP_MOTOR.md), nota de fecho nº 3): o tenant DEV precisa de **matriz com a regra `source-silent` ativa** — configurada no NOSSO tenant de teste via API, receita no próprio PROMPT.

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | Silenciar a fonte | revogar credencial da destination do DEV (causa 2) OU desligar auditoria na origem (causa 1) | `cf env` / cockpit |
| 2 | Evento sintético (SQL bruto) | `SELECT NATIVEEVENTID, OCCURREDAT FROM …_EVENTS WHERE NATIVEEVENTID LIKE 'ctx.silence:%'` → **1 linha por janela** | log `[watchdog]` no `cf logs` |
| 3 | Finding (SQL bruto) | `SELECT COUNT(*) FROM …_FINDINGS WHERE RULE_ID = <source-silent>` → 1 por janela | `classifiedAt` NULL? watchdog não chamou classify (§3.5) |
| 4 | Digest entregue | `Notifications` com `SENT` + `ansEventId` = **messageId real** (L1; UUID puro = falso-SENT) | pipeline do smtp-publisher |
| 5 | Religar a fonte | próximo ciclo ingere; janela seguinte SEM sintético novo | TC-WDG-4 em produção |

≥1 elo em SQL bruto ✓ (elos 2-3). Lembrete de plataforma: colunas de SQL cru voltam em minúsculas/maiúsculas conforme o client — usar o probe do droplet com `cds.model` linkado antes do `connect`.

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Falso positivo em fonte legitimamente quieta (sandbox à noite) | Ruído no digest → dessensibilização | Default 3 ciclos + janela mínima 30 min (§3.4); cliente desativa a **regra** na matriz (P3); doc de API explica a semântica |
| R2 | Autoalimentação (sintético conta como atividade) | Fonte muda alarma 1 janela e cala para sempre | Filtro `NOT LIKE 'ctx.silence:%'` no predicado + TC-WDG-6 **por mutação** |
| R3 | Sintético órfão (`classifiedAt` NULL) no cenário cadeia-quebrada | Watchdog inútil no pior caso | Watchdog chama `classifyPending` ele mesmo (§3.5); TC-WDG-8 |
| R4 | `max/EXISTS` por fonte por tick em `Events` grande | Custo de tick | Predicado `EXISTS … occurredAt ≥ windowStart` com corte temporal (nunca full-scan lógico); tabela limitada pela retenção (RETENTION own) — medir no DEV na porta 3 |
| R5 | Widening `String(10)→(20)` no deploy HANA | Recriação de coluna inesperada | Widening puro é `ALTER` de metadado no HANA; conferir no deploy DEV (porta 3) antes de declarar |
| R6 | Suítes/guards do mesh reprovam por contrato (env novo sem doc, enum novo sem cobertura) | Lint/test vermelhos | É o comportamento DESEJADO dos guards — a execução registra `ENVIRONMENT_PARAMS.md` e ajusta as suítes na MESMA etapa da mudança |
| R7 | Regra `HIGH` + `cooldown 0` gerar 1 finding por janela indefinidamente em fonte abandonada | Digest sempre cheio | Semântica desejada ("continua mudo" é informação); mitigação de produto: cliente desativa regra ou fonte; futuro knob por fonte só com consumidor (invariante 11) |

---

## 7. Checklist

- [ ] `grep -n "SCAN_FLOOR_MINUTES = 10" srv/service.js` → 1 hit; `grep -n "DIGEST_FLOOR_MINUTES = 15" srv/service.js` → 1 hit; `grep -c "DIGEST_FLOOR_MINUTES" srv/service.js` → ≥3 (const + 2 usos em `validateDigestCadence`)
- [ ] Guarda E call site: `grep -n "silence-watchdog" srv/connectors/index.js` → 1 (registro) **e** `grep -n "function sweep" srv/connectors/watchdog.js` → 1
- [ ] `grep -n "ctx.silence:" srv/connectors/watchdog.js test/lib/test-watchdog.js` → prefixo nos dois lados; `grep -n "NOT LIKE" srv/connectors/watchdog.js` (ou equivalente CQN) → filtro anti-autoalimentação presente
- [ ] `grep -n "CONNECTIVITY" db/schema.cds srv/packs/connectivity-baseline.v1.json` → schema + pack; `grep -n "String(20)" db/schema.cds` → `PackArea`
- [ ] `grep -n "source.silent" srv/connectors/normalize.js srv/packs/connectivity-baseline.v1.json` → vocabulário + regra (TC-WDG-10 cobre estruturalmente)
- [ ] `grep -n "WATCHDOG_SILENCE_CYCLES\|WATCHDOG_MIN_WINDOW_MINUTES" docs/runtime/ENVIRONMENT_PARAMS.md` → 2 linhas novas com consumidor `arquivo:linha`
- [ ] `node --check srv/connectors/watchdog.js` sem erro; `npm test` → 0 fail (baseline 41 + TC-WDG novos)
- [ ] TC-WDG-6 e TC-WDG-9 **provados discriminadores** (falham com a mutação/regressão respectiva)
- [ ] `npm run lint:docs` → exit 0

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 1 | `PackArea String(20)` + `CONNECTIVITY` (§2) | `db/schema.cds` |
| 2 | Pisos desacoplados (§4.1) + ajuste das suítes que assumem 15 em fonte | `srv/service.js`, `test/lib/*` |
| 3 | Vocabulário `source.silent` (§4.4) | `srv/connectors/normalize.js` |
| 4 | `watchdog.js` (§4.2) + call site (§4.3) | `srv/connectors/watchdog.js`, `srv/connectors/index.js` |
| 5 | Pack `connectivity-baseline` (§4.5) | `srv/packs/connectivity-baseline.v1.json` |
| 6 | Bateria TC-WDG-1..11 (§5.1) | `test/lib/test-watchdog.js` |
| 7 | Docs: semântica do watchdog + params novos + §4.5c itens 2-4 do ROTEIRO | `docs/api/02_Ingestao_e_Fontes.md`, `docs/runtime/ENVIRONMENT_PARAMS.md`, `docs/ROTEIRO_IMPLEMENTACAO.md` |
| 8 | Suítes + lints completos vs baseline; cadeia §5.2 no DEV (porta 3) | — |

*(Sem etapa de commit/PR — operações git são exclusivas do operador humano.)*

**Estimativa:** ~120 l (watchdog) + ~15 (service/schema) + ~60 (pack) + ~250 (testes) + docs → dentro do alvo 300-700 do §6 do PLAN_GUIDE; frente única, sem portfólio.

*(§9 Frontend removida: sem app UI5 nesta entrega — o efeito visível é o digest; a governança de ativação usa as telas existentes da F7.)*
