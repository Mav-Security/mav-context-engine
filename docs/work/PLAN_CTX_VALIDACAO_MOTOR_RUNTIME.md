# PLAN — Validação do motor de regras com eventos reais: 3 regras de Audit Log e 3 de Cloud Foundry, da ação do operador ao e-mail

**TL;DR:** Valida no DEV o motor de regras atual com **estímulo provocado e veredito declarado antes**, da ação humana no cockpit do BTP e no `cf` CLI até o e-mail, com 6 regras de pack numa matriz USER dedicada: `access-principal-grant`, `user-deleted` e `mass-user-delete` (fonte `Central_Audit_Log_Service`), e `access-principal-grant-self-cf`, `mass-cf-cleanup` e `audit-svc-deactivated-cf` (fonte `CFEvents_CTX_Provider`), escolhidas e provadas localmente para cobrir `eq`, `in`, `regex`, `valueField`, `all`/`any`, `isSystemUser`, agregação em janela fixa, cooldown, supressão por atributo, overrides com republicação, interruptor de vínculo, regra protegida, `firstMatchWins` e afinidade de conector. O operador só provoca os eventos, com o próprio usuário, e julga os e-mails; o agente configura, antecipa a varredura e confere cada cenário `TM-MOT` com a sonda versionada `scripts/probe-motor-runtime.js`, cujo oráculo tem suíte, e a validação se repete depois de cada mudança no motor. Defeito encontrado vira DT, não correção, e a análise que escolheu as regras já confirmou cinco (§1.4).
**Status:** Planejamento
**Responsável:** operador
**Coordenação:** nenhuma
**Dependências:** [ADR-0024](../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) (matriz = unidade de ativação; publicar ≠ ativar) · [ADR-0026](../architecture/adr/ADR-0026-cadencia-de-digest-por-matriz.md) (resumo e cadência por matriz) · [ADR-0033](../architecture/adr/ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) / [ADR-0034](../architecture/adr/ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md) (dialeto e vocabulário) · [ADR-0035](../architecture/adr/ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md) / [ADR-0036](../architecture/adr/ADR-0036-contagem-exactly-once-livro-de-contribuicoes.md) (janela fixa e livro) · [ADR-0022](../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) (packs) · [PLAN_CTX_PACKS_AUDITLOG_POR_AREA](PLAN_CTX_PACKS_AUDITLOG_POR_AREA.md) (as áreas `identity`, `platform` e `compliance`) · [PLAN_CTX_INGESTAO_CF_EVENTS](done/PLAN_CTX_INGESTAO_CF_EVENTS.md) e [PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO](done/PLAN_CTX_CATALOGO_REGRAS_COMPARTILHADO.md) (fonte CF e regras CF nos packs).
**Escopo:** Sonda de runtime com oráculo exportado (`scripts/`) | Teste unitário do oráculo | Docs (plano de testes manuais, runbook do DEV, pitfalls, anexo) | Registries de DT. **Sem schema change, sem mudança em `srv/`, sem app UI5, sem capacidade de IA e sem deploy** — a sonda exercita o artefato que já está no ar.
**Arquivos afetados:**
- `scripts/probe-motor-runtime.js` — **NOVO**: sonda no droplet do `mav-ctx-srv`, modos `--foto`, `--preparar`, `--varrer`, `--vinculos`, `--overrides`, `--simular`, `--conferir` e `--restaurar`; exporta o catálogo `CENARIOS` e os juízes puros `julgar`, `julgarEstado` e `julgarSimulacao` (§4.1, §4.2)
- `test/lib/test-oraculo-motor.js` — **NOVO**: `TC-VM-1..15` sobre os juízes e o catálogo (§5.1)
- `docs/tests/PLANO_DE_TESTES_CTX.md` — §4.7 nova (*Motor de regras com eventos reais*: `TM-MOT-00..29`, comandos literais e a regra de repetição) e as linhas de execução na §5
- `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` — §4.1: quando o `.with` do serve é necessário; §5.1: receita "antecipar a próxima varredura"; §5.3: tabela de destinatários; §5.7: a nota do `.with` remete ao §4.1
- `docs/standards/pitfalls.md` — o serve resolve o `.js` irmão a partir de `cds.root` (cwd); `sdkOptions.timeout` não é lido pelo mail-client nem pelo nodemailer
- `docs/work/anexos/PLAN_CTX_VALIDACAO_MOTOR_RUNTIME/` — **NOVO**: `README.txt` e a evidência da análise prévia (`analise-previa.txt`, `provas-regras/`, `suspeitas/`, gravados com este PLAN); depois, a evidência de cada execução em `execucao-<AAAA-MM-DD>/`
- `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md` — as 5 DTs da §1.4 e uma por defeito de produto que a execução confirmar
- `docs/INDEX.md` — regenerado por `npm run gen:index`

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **O teste mede o motor com o conteúdo que o cliente recebe**: as 6 regras são regras de pack, sem cópia e sem regra USER nova | Nenhum `UpsertSimpleRule`/`copyRule`. Operador fora das 6 regras se exercita por `dryRunRule` com `definition` sobre os eventos reais do teste, sem persistir (TM-MOT-23) |
| P2 | **Uma matriz USER dedicada, `MCE Teste Motor`**, só com as 6 regras, escopo nas duas fontes, um destinatário, `digestEveryMinutes = 15`, `firstMatchWins = false` | O resumo só leva achados do teste. Matriz gerenciada recusa composição (`srv/service.js:2556-2561`); matriz USER aceita vínculo de regra de pack, conferindo só a afinidade (`:2566-2575`) |
| P3 | **O operador executa só os estímulos** — no cockpit do BTP e no `cf` CLI, com o **próprio usuário humano** — e os atos de plataforma que já são dele (`cf login`, religar o HANA, habilitar SSH, informar o endereço, conferir a caixa postal). **O agente faz todo o resto** | O estímulo tem de ser humano: com conta técnica, `isSystemUser = "true"` cala as 6 regras (`srv/connectors/adapters/kit.js:150-172`; `CF_EVENTS/normalize.js:114-120`). O uso que o agente faz do `cf` é o da D2 |
| P4 | **Defeito encontrado vira DT com evidência; esta frente não corrige o motor** — diagnóstico separado do ajuste, como no [REVIEW_GUIDE](../process/REVIEW_GUIDE.md) | Nenhuma ETAPA edita `srv/`. O runbook do DEV é ajustado porque o procedimento novo vive nele (§4.3) |
| P5 | **Ambiente:** DEV us10-001, tenant `customer-consumer-subaccount` (`90ea880a-45db-4c36-a2c9-59634e2e9715`). BTP: a subaccount desse tenant, onde a destination de fonte é resolvida (`alwaysSubscriber`, `srv/lib/destinations.js`). CF: a org `MAV-context-engine-cf-dev` (a de `MAV.cfOrgGuid` da destination CF), num **space descartável `mce-teste-motor`** | O portão G1 confirma que o feed da `Central_Audit_Log_Service` é o dessa subaccount antes das rodadas. Nada acontece no space `mav-context-engine-dev`, onde rodam `mav-ctx-srv` e `mav-ctx-worker` |
| P6 | **Nada destrutivo, nada fora do prefixo de teste:** só objetos `mce.teste.*`, `MCE_TESTE_*` e `mce-teste-*` | Intocados: trust/IdP, subaccount, entitlement, destinations, a instância `mav-ctx-auditlog` (a regex de `audit-svc-deactivated-cf` casa esse nome) e o papel Org Auditor do usuário técnico da fonte CF ([RUNBOOK_FONTE_CF_EVENTS](../operations/runbooks/RUNBOOK_FONTE_CF_EVENTS.md)) |
| P7 | **Antecipar o SCAN é técnica de teste aceita.** A sonda move o `scheduledAt` do job `SCAN` `QUEUED` que já existe; nunca insere job. A cadência natural é **medida** na foto, não esperada | Sem o atalho, cada passo esperaria `scanEveryMinutes × fator de crédito` (até 4×, `srv/lib/credit.js:36`). Com ele, o agente decide quando cada lote é classificado, e as expectativas de cooldown ficam determinísticas (§3.4) |
| P8 | **O estado de antes é fotografado e restaurado** — matrizes desativadas na janela, `scanOverlapMinutes`, `enabled` da fonte CF | A dedicada fica **inativa**, sem destinatário habilitado e sem overrides, como evidência e para a próxima execução reaproveitá-la (§4.1) |

### 0.1 Correção de premissa herdada

- *"Confirmar que as regras estão devidamente ativadas"* — no MCE **regra não se ativa**; quem se ativa é a matriz ([ADR-0024](../architecture/adr/ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md); `AGENTS.md`, invariante 8). A regra está **efetivamente ativa para uma fonte** quando cinco condições valem juntas: (1) matriz `active = true` com `publishedVersion` preenchida (`srv/lib/classifier.js:331-337`); (2) a regra no `snapshotRules` dessa versão; (3) `MatrixRules.enabled` e `Rules.enabled` ligados, lidos ao vivo; (4) a fonte no escopo `MatrixSources`, ou a matriz sem escopo; (5) afinidade compatível — o `connectorType` da entrada do snapshot igual ao da fonte (`classifier.js:527-530`; a afinidade da matriz, `:381-422`, é nula na dedicada). É isso que a TM-MOT-00 responde, regra a regra.
- *"Testes ativando/desativando alguma configuração"* — os toggles de configuração do BTP são inseguros (trust/IdP pode trancar o login do cockpit e do produto) ou não notificam (`conn-dest-*` com `notify = false`, `srv/packs/btp-auditlog-security.v1.json:556`, `:612`, `:668`). O liga/desliga desta frente é do lado do MCE: vínculo, overrides, publicação e a tentativa de desligar regra protegida. No BTP/CF, os estímulos são usuários, atribuições de role collection, papéis de space, service keys e instâncias.

### 0.2 Decisões que a aprovação fecha

| # | Decisão | Recomendação (o desenho assume) | Se o operador escolher a outra |
|---|---|---|---|
| D1 | Matrizes **já ativas** no tenant durante a janela | `setMatrixActive(false)` em todas, pela sonda, com foto; restauradas só depois de drenados os eventos da limpeza (§5.3). Custo: os eventos da janela ficam consumidos pela dedicada (`classifiedAt` é por evento, `classifier.js:1148`) e nunca serão avaliados por elas — aceitável porque o DEV não tem tenant produtivo | Manter as áreas ativas: cada estímulo também gera achado e e-mail nelas, para os destinatários delas. As contagens continuam válidas (o oráculo filtra por `matrix_ID`) |
| D2 | Uso do `cf` pelo agente | Só `cf ssh mav-ctx-srv` (a sonda), `cf logs mav-ctx-worker --recent` e leituras sem efeito (`cf target` sem argumento, `cf ssh-enabled mav-ctx-srv`), no `CF_HOME` padrão, alvo `mav-context-engine-dev`. Os estímulos de CF rodam num **segundo terminal com `CF_HOME` próprio** (§5.3, Pré), então nenhum `cf target` de um lado muda o outro. O agente nunca cria, altera ou apaga recurso de CF e nunca age no cockpit | Sem `cf` pelo agente: configuração e leituras pela sessão autenticada (`/sessao-dev`, com credencial temporária de DEV), sem antecipar SCAN e sem ler estados internos. As TM-MOT-07/08/10 passam a afirmar só a contagem de `Findings`, e a conferência de `suppressUntil` vira espera pelo cooldown inteiro. Duração de 5 a 6 h |
| D3 | Destinatário | Um endereço do operador já aceito pelo SMTP do canal. Endereço recusado faz o envio inteiro falhar e repetir | — |

---

## 1. Contexto

### 1.1 Estado atual

- **Pipeline.** O SCAN lê a janela `watermark − overlap … início do executor` (`srv/connectors/scan.js:131-143`, `:155`; overlap padrão 5 min) e normaliza pelo adaptador da origem. O classificador (`classifyPending`, `srv/lib/classifier.js`) lê os pendentes **sem `ORDER BY`** (`:850-857`), avalia cada matriz ativa pelo **snapshot publicado** e marca `classifiedAt` **depois** dos achados (`:1148`): evento classificado não volta a ser avaliado. O cooldown é um livro por `(matriz, regra, hash de atributos)` consultado no **relógio da classificação** (`:1082-1098`). A agregação usa janela fixa alinhada à época sobre `occurredAt` (`janelaDe`, `srv/lib/aggregate-matcher.js:82-92`), com estado em `AggregateStates`. O resumo pega os `NEW` notificáveis **mais antigos** da matriz (`srv/lib/notify/digest.js:184-207`) e os move para `NOTIFIED`.
- **O que já foi provado e como.** A entrega por matriz com `deliveryId` real do SMTP está provada no DEV ([PLAN_CTX_CLASSIFY_NOTIFY](done/PLAN_CTX_CLASSIFY_NOTIFY.md), [PLAN_CTX_MATRIZES](done/PLAN_CTX_MATRIZES.md), [PLAN_CTX_DIGEST_CADENCIA](done/PLAN_CTX_DIGEST_CADENCIA.md)). O conteúdo é provado contra `test/fixtures/auditlog-payloads-referencia.json` (TC-AREA-8, `test/lib/test-pack-areas.js`), cujos casos "reais" vêm do produto de referência — outra subaccount, abril de 2026. A cadeia de runtime das áreas (`scripts/probe-areas-runtime.js`, E5/E6) **semeia** `Events` já normalizados numa fonte sintética e chama `classifyPending` direto. Nenhuma prova provoca um estímulo conhecido no BTP ou no CF e confere, regra a regra, o veredito que o motor deveria dar.
- **Diagnóstico sem evento real** é servido: `dryRunRule` (action; `sampleEvents` com `occurredAt` por item, `srv/service.js:1470-1489`), `dryRunMatrix` (com `inScope` e `skippedEntries`, `:1639-1642`), `describeRuleDefinition`, `ruleDslCapabilities`.
- **Estado do DEV não medido nesta redação** (matrizes ativas, destinatários, cadências, fator de crédito, fonte CF ligada): é a TM-MOT-00.

### 1.2 Problema

1. **A cadeia "ação conhecida → ingestão → veredito esperado → e-mail" nunca foi provada para o motor atual** (árvore de condições, agregação, supressão, overrides). As provas dele param na fixture ou começam num evento já normalizado.
2. **As regras dependem de campos derivados provados só contra payload copiado:** `isSystemUser` (formato de `raw.user` e `actor.type`), a grafia de `objectTypeNorm` (`scim user` × `users`), `actorGuid = targetGuid` em evento de papel CF (nenhum registro real de papel no repositório traz guid), `delete` × `start_delete` de instância.
3. **A semântica sutil do motor só aparece no runtime:** cooldown no relógio da classificação, evento consumido para sempre, janela que divide a rajada na fronteira, rascunho que não vale até republicar, `NEW → NOTIFIED` mudando o que se conta.
4. **O atraso da Audit Log Retrieval API nunca foi medido.** Registro que fique disponível depois de a janela ter passado do seu `occurredAt` se perde **em silêncio**.

### 1.3 Objetivo (verificável)

- `--foto` responde, para cada uma das 6 regras, `ativa para <fonte> em <matrizes>` ou `NÃO ativa — falta <condição>` (as cinco da §0.1), por matriz que a vincula (TM-MOT-00).
- Todo cenário de máquina (TM-MOT-01..29, menos o 26) imprime, pelo modo que o executa na §5.2, `OK — TM-MOT-<n>` com o medido, ou `FALHA — TM-MOT-<n>: esperado … medido …`. Rodada sem evento é `FALHA`; lote ainda incompleto é `PENDENTE`.
- Todo notificável termina `NOTIFIED`, com `notification_ID` de uma `Notifications` `SENT` e `deliveryId` preenchido; nenhum `SUPPRESSED` tem `notification_ID`. O operador confirma cada e-mail contra o gabarito impresso pela sonda (TM-MOT-25/26).
- O atraso da Retrieval API fica medido como intervalo, registro a registro, e comparado ao overlap em vigor (TM-MOT-01).
- Depois do encerramento, `--foto` coincide com a foto de antes, exceto a dedicada (inativa, sem destinatário habilitado, sem overrides).
- A mesma sonda e os mesmos `TM-MOT` repetem a validação depois de qualquer mudança no motor (§4.3); cenário que era `OK` e vira `FALHA` é regressão.
- `npm test` verde com `test/lib/test-oraculo-motor.js`; todo defeito de produto confirmado tem DT nos dois registries.

### 1.4 Suspeitas levantadas na análise

A leitura do motor, da ingestão e da entrega levantou suspeitas. Cada uma passou por um cético que tentou refutá-la reproduzindo o código real, e a que sobreviveu passou por uma contraprova independente, por outro caminho. Comandos e saídas literais em [`anexos/PLAN_CTX_VALIDACAO_MOTOR_RUNTIME/`](anexos/PLAN_CTX_VALIDACAO_MOTOR_RUNTIME/README.txt). As confirmadas entram nos registries na ETAPA 3; a correção fica fora desta frente (P4).

| # | Achado | Efeito neste PLAN | DT |
|---|---|---|---|
| A1 | `dryRunMatrix` guarda o estado de agregação com chave `windowStart\|grupo`, **sem a regra** (`srv/service.js:188`, `:1668-1677`); o motor usa `(matriz, regra, janela, grupo)` (`db/schema.cds:683-687`). Regras de agregação irmãs na mesma matriz dividem `count` e `fired`: a simulação mostra disparo que o motor não dá e esconde disparo que o motor dá. `dryRunRule` cria estado por regra e não é afetado | `dryRunMatrix` não serve de oráculo numérico de agregação; aqui ele só lê política, `inScope` e `skippedEntries`. R3 e R5 nunca dividem uma chamada (fontes diferentes) | `DT-CTX-DRYRUN-MATRIZ-AGREGACAO-ESTADO-COMPARTILHADO-01` · Média |
| A2 | Erro de **transporte** SMTP (porta fechada, queda de socket, servidor mudo) vira `ACCEPTED_NO_ID`, contado como entregue: o SDK engole a exceção e devolve `[{}]`, e `verdictOf` cai no ramo "aceito sem identificador" (`srv/lib/notify/mail-channel.js:64-83`; `digest.js:65`). O achado fica `NOTIFIED` sem e-mail, sem nova tentativa, e cadência e consumo avançam. Recusa com código (421, 550) continua `FAILED` | TM-MOT-25 reprova `ACCEPTED_NO_ID`; a TM-MOT-26 é a prova final. O caminho feliz do DEV não exercita o defeito: a reprodução do anexo é o critério de aceite da DT | `DT-CTX-NOTIFY-ERRO-DE-TRANSPORTE-VIRA-ENTREGA-01` · Alta |
| A3 | `NOTIFY_MAIL_TIMEOUT_MS` não tem efeito: vai em `sdkOptions.timeout` (`mail-channel.js:144`), chave que nem o mail-client nem o nodemailer leem. O teto real é o padrão do nodemailer por fase (30 s sem saudação, 2 min sem conexão) ou o `runtimeCap` do job (300 s) com a sessão aberta e muda | nenhuma expectativa depende do parâmetro | `DT-CTX-NOTIFY-TIMEOUT-INERTE-01` · Média |
| A4 | No worker, o executor do resumo roda numa transação (`srv/worker/loop.js:166-172`): na falha de entrega, o rollback apaga a `Notifications` `FAILED`, o claim `NOTIFIED` e o payload de retomada; só `Jobs.attempts`/`lastError` sobrevivem. TC-CTX-7b/7c/7e/7f e TC-OCP-5 (`test/integration/test-notify-pipeline.js`) rodam em autocommit e afirmam a linha `FAILED` que a produção nunca grava. No job legado sem matriz, a retomada reenvia a quem já recebeu | falha de entrega no DEV se lê em `Jobs` e no log do worker, nunca em `Notifications` `FAILED` (§5.4, elo 6) | `DT-CTX-DIGEST-FALHA-DESFEITA-PELO-ROLLBACK-01` · Média |
| A5 | Em `cred-dest-secret-change`, `^` e `$` da regex sobre `attributes` nunca casam: o campo é o `JSON.stringify` do array (`AUDITLOG/normalize.js:140`). Só casa chave sensível no **meio** do CSV de `changedConfigurationPropertyKeys`; trocar um segredo só (`clientSecret, etag`, `etag, Password`) não dispara o HIGH e fica em `conn-dest-update` (MEDIUM, `notify = false`). A fixture positiva casa porque tem 7 chaves | regra fora das 6 | `DT-CTX-PACK-CRED-DEST-SECRET-BORDA-CSV-01` · Média |
| A6 | O runbook do DEV, §5.3, consulta `MAV_CONTEXT_NOTIFICATIONTARGETS`, tabela removida com o ADR-0024 | corrigido nesta frente (§4.3), sem DT | — |

**Refutadas, e o que muda:** *`dryRunRule` com `rule` lê a última `RuleVersion`* — desenho declarado (`srv/service.cds:276-277`) e fixado por teste (TC-CTX-12 d); aqui as simulações usam `sampleEvents`. *As `access-group-*` estariam mudas por `xsrolecollections`* — o plural só aparece em ator técnico do boot, que `isSystemUser` exclui; fica a **vigilância de grafia** no G1 e nas TM-MOT-21/27. *A sonda precisaria de `.with` para subir os handlers* — só fora da raiz do app (o CAP resolve o `.js` irmão por `cds.root`, que é o cwd); a sonda nova usa `.with` explícito e prova que não está oca (§4.1). *Com `firstMatchWins = true`, material de agregação que não dispara encerra a vez* — desenho declarado (A67, `srv/lib/classifier.js:895-899`).

**Confirmada como premissa (P7):** mover o `scheduledAt` do SCAN `QUEUED` faz o worker rodar uma varredura normal — janela, watermark, orçamento, guarda de fonte e `scheduleNext` sem duplicar job —, provado com o loop real do worker. As pré-condições medidas estão na §4.1.

---

## 2. Modelo de dados

**Sem schema change.** A frente lê entidades existentes e escreve só o que a §4.1 lista.

| Recurso | Estado | Localização verificável |
|---|---|---|
| `RuleMatrices` (nome único, `@assert.unique`) | **Existente** | `db/schema.cds:305-306` |
| `MatrixRules` | **Existente** | `db/schema.cds:371` |
| `MatrixVersions` | **Existente** | `db/schema.cds:393` |
| `MatrixSources` | **Existente** | `db/schema.cds:411` |
| `MatrixNotificationTargets` | **Existente** | `db/schema.cds:427` |
| `Rules` / `RuleVersions` / `ContentPacks` | **Existente** | `db/schema.cds:241` / `:442` / `:457` |
| `Sources` | **Existente** | `db/schema.cds:176` |
| `Events` | **Existente** | `db/schema.cds:484` |
| `RawStaging` (`capturedAt` = início do SCAN que trouxe o registro; a linha morre no fecho do ARCHIVE) | **Existente** | `db/schema.cds:513` |
| `Jobs` | **Existente** | `db/schema.cds:532` |
| `JobRuns` (projeção OData de `Jobs`, sem `payload`) | **Existente** | `srv/service.cds:219` |
| `Findings` / `Notifications` | **Existente** | `db/schema.cds:564` / `:596` |
| `CooldownStates` / `SuppressionStates` / `AggregateStates` / `AggregateContributions` | **Existente** | `db/schema.cds:624` / `:654` / `:683` / `:720` |
| `NotificationSettings` | **Existente** | `db/schema.cds:784` |
| `scripts/probe-motor-runtime.js`, `test/lib/test-oraculo-motor.js` | **NOVA (criada neste PLAN)** | `scripts/`, `test/lib/` |

---

## 3. Arquitetura — decisões

### 3.1 Decisão central: a prova é uma sonda versionada com oráculo testado, sobre evento real

| Critério | **A — sonda versionada + oráculo + cenários manuais** | B — scripts avulsos da sessão | C — E2E automatizado no CI | D — só sessão autenticada |
|---|---|---|---|---|
| Repetível depois de cada mudança no motor | sim: mesma sonda, mesmos `TM-MOT` | não: a prova morre com a sessão | sim | sim, lento |
| Estímulo humano real no BTP/CF | sim (operador) | sim | **impossível**: exige login humano e ingestão real | sim |
| Estados internos (cooldown, agregação) | sim, por SQL no droplet | sim | — | não (sem OData) |
| Controle do instante da classificação | sim (P7) | sim | — | não |

**B rejeitada:** instrumento de prova é entrega, não rascunho (o mesmo motivo de `scripts/probe-areas-runtime.js` ser versionado). **C rejeitada:** o estímulo depende de ator humano e de registro real na origem, e o produto não escreve em sistema observado (`AGENTS.md`, invariante 7). **D** fica como degrau complementar quando houver credencial (D2). **A escolhida:** o oráculo é dado declarativo + funções puras dentro da sonda, exportados para a suíte. A sonda roda no droplet a partir de um arquivo único (`scripts/lib/` não vai no deploy); sondas `probe-*` são isentas da autoprova por nome (`scripts/check-autoprova.js:43-44`), e a suíte TC-VM prova que o oráculo morde.

**Não é PLAN de revisão** ([REVIEW_GUIDE](../process/REVIEW_GUIDE.md)): o objeto é o comportamento em runtime sob estímulo real. Da revisão, ele herda só a separação entre diagnóstico e ajuste (P4).

### 3.2 As 6 regras — critério, cobertura e prova local

**Critério:** `notify = true`; estímulo simples, reversível e seguro num DEV compartilhado; payload com evidência; no conjunto, o máximo de recursos distintos do motor. Cada regra foi provada localmente antes desta redação: normalizador e avaliador reais sobre o payload da fixture e mutações de um campo, e `classifyPending` real em `cds.test` com a pack instalada e matriz USER. Um ensaio geral da sequência inteira da §5.3 pelo mesmo caminho conferiu todos os esperados de TM-MOT-01..20 e 28.

| # | Regra (pack) · criticidade · cooldown | Lógica (literais do pack) | Recursos do motor | Estímulo | Evidência do payload |
|---|---|---|---|---|---|
| R1 | `access-principal-grant` (`identity`) · HIGH · 30 | `all`: `category eq audit.configuration`, `objectTypeNorm eq xsrolecollection2user`, `crudType eq CREATE`, `isSystemUser eq "false"` | `eq` sensível a caixa, `all`, cooldown, interruptor de vínculo, consumo do evento | atribuir `MCE_TESTE_RC` a usuário de teste | tipo e `crudType` medidos pela sonda real do MCE (`AUDITLOG/normalize.js:6-15`, `:39-41`); ator humano só no registro de referência → **G1** |
| R2 | `user-deleted` (`identity`) · MEDIUM · 60 | `all`: `category`; `any`(`objectTypeNorm eq scim user`, `eq users`); `crudType eq DELETE`; `isSystemUser` | `any` aninhado em `all` | excluir usuário de teste | `scim user` DELETE real do *Remove User* do cockpit (fixture `:126-155`) |
| R3 | `mass-user-delete` (`identity`) · MEDIUM · 60 | `when` como R2, só `scim user`; `aggregate`: `count gte 3`, `5m`, `groupBy [actorId]` | agregação `count`, janela fixa, `groupBy`, disparo único | 6 exclusões em 2 baldes de 5 min | idem R2 |
| R4 | `access-principal-grant-self-cf` (`identity`) · CRITICAL · 15 | `all`: `category eq cf.audit`; `cfEventType` regex ancorada, `space`/`organization` e sufixo `_add`; `isSystemUser`; `actorGuid eq valueField targetGuid` | `regex` ancorada, `valueField`, overrides (cooldown 0, criticidade), rascunho e republicação, interruptor de vínculo | autoatribuir SpaceAuditor/SpaceSupporter no space de teste | tipo medido nesta fonte (`CF_EVENTS/normalize.js:61-63`); guid em papel sem registro real → **G2 eliminatório** |
| R5 | `mass-cf-cleanup` (`platform`) · HIGH · 30 | `when`: `category`; `cfEventType in [audit.service_instance.delete, audit.service_key.delete, audit.route.delete-request]`; `isSystemUser`; `aggregate`: `count gte 5`, `30m`, `groupBy [actorGuid]` | `in`, agregação em 30 min, `groupBy actorGuid` | apagar service keys e instâncias de teste em 2 baldes de 30 min | `service_key.delete` real com `actor.guid` (fixture `:2617-2650`), tipo medido nesta org |
| R6 | `audit-svc-deactivated-cf` (`compliance`, **protegida**) · CRITICAL · 15 | `all`: `category`; `cfEventType eq audit.service_instance.delete`; `targetName` regex `(?i).*audit.?log.*`; `isSystemUser` | `regex` `(?i)` sem âncora, supressão por atributo (override), `baselineProtected` (403), `firstMatchWins = false` | apagar instâncias descartáveis com "AuditLog" no nome | `service_instance.delete` real (fixture `:990-1013`) |

A afinidade de conector e o escopo não se provam pelos achados — nas 6 regras a folha `category` já separa as fontes (`CF_EVENTS/normalize.js:124`; `AUDITLOG/normalize.js:78`). Eles se provam pelo `dryRunMatrix`: `skippedEntries` conta as entradas puladas por afinidade, e `inScope` responde o escopo (TM-MOT-28).

**Reservas**, trocadas antes de T0 se um portão reprovar (`DELETE` do vínculo reprovado + `POST MatrixRules` da reserva + `publishMatrix`); o catálogo traz desde a ETAPA 1 a variante de estímulo e esperado de cada uma:
- AUDITLOG → `user-created` (repõe R1 se G1 mostrar ator técnico ou ausência de `xsrolecollection2user`; a TM-MOT-04 vira 1 notificável + 5 `SUPPRESSED`) · `mass-role-revoke` (`distinctCount` de `targetUserId`; repõe R3 se o DELETE vier como `users`).
- CF → `plat-env-delete-cf` (repõe R6 se G2 mostrar `targetName` ausente na exclusão; é a mesma condição sem a regex — ator não humano cala as duas e é achado de `isSystemUser`, não troca de regra) · `access-principal-grant-cf-developer-supporter` (`in` de `space_developer_add`/`space_supporter_add`; repõe R4 se G2 mostrar guid ausente ou diferente; com ela, o estímulo das TM-MOT-11/19/20 passa a SpaceDeveloper + SpaceSupporter).

**Coberto só por simulação** (`dryRunRule` com `sampleEvents` do `normalized` real, nada persistido): `distinctCount` (`mass-role-revoke-cf` — `targetGuid` de papel sem registro real, e 3 alvos distintos exigiriam 3 outros membros da org), fronteiras de janela e os operadores `exists`, `contains`, `startsWith`, `notContains`, `neq`, `notIn` e `not` (TM-MOT-21..24).

**Fora, com o motivo:** modo v1 (nenhuma regra de pack o usa) · classificação adiada (só sem nenhuma matriz ativa no tenant; provocá-la consumiria eventos de outras áreas) · `firstMatchWins = true` no classificador real (mudaria todos os vereditos; o controle é local, TM-MOT-24) · `notify = false`/`notifyOverride` (o pedido exige e-mail, e o resumo lê `notify` ao vivo enquanto o classificador lê do snapshot, `DT-CTX-POLITICA-RESIDUO-E2-01`) · expurgo de `AggregateStates` (~25 h de espera) · `dryRunMatrix` como oráculo numérico de agregação (A1) · regras de trust/IdP, subaccount, entitlement e quota (inseguras ou de global account).

### 3.3 Matriz dedicada e a ordem que impede o teste vazio

1. **Vínculos nascem desligados**, e as duas fontes passam por um **dreno** (L0): um lote de estímulos de forma é ingerido e consumido sem achado. Isso esvazia o acumulado da fonte CF, se ela estiver religando, e captura as formas reais para G1 e G2. Evento classificado antes de a matriz certa existir não volta (`classifier.js:1148`): a ordem é matriz publicada e ativa → dreno → portões → ligar vínculos (**T0**) → rodadas → vínculos desligados → limpeza drenada → restauração.
2. **Ligar e desligar vínculo é interruptor ao vivo** e não abre rascunho (`srv/service.js:2550-2554`). **Override, escopo e `sortOrder` abrem rascunho**, e o motor segue na `publishedVersion` até o `publishMatrix` (TM-MOT-17).
3. **`sortOrder`:** R1 10, R2 20, R3 30, R4 40, R5 50, R6 60. R5 antes de R6 faz a TM-MOT-14 provar `firstMatchWins = false`: a exclusão de `mce-teste-AuditLog` é material de R5 e, ainda assim, gera o achado de R6.
4. **Toda contagem filtra por `matrix_ID` da dedicada, `rule_ID` e os eventos da rodada** (janela de `occurredAt` + discriminador: prefixo do usuário de teste, `spaceGuid` de `mce-teste-motor`, `targetName`). Há regras homônimas no pack descontinuado `btp-auditlog-corpus`: o vínculo usa a linha de `Rules` com `pack_packId` da área.

### 3.4 Relógios que governam o que o oráculo pode afirmar

| Relógio | Valor | Consequência na expectativa |
|---|---|---|
| Cooldown (R1 30, R2/R3 60, R4/R6 15 min) | contado da **classificação**, persistido em `CooldownStates` e consultado em toda execução | `k` eventos da mesma regra classificados dentro da janela dão 1 notificável + `k−1` `SUPPRESSED`, na mesma execução ou não. Antes de cada rodada positiva, a sonda confere que o `suppressUntil` da regra na dedicada passou |
| Janela de agregação (R3 5 min, R5 30 min) | fixa, alinhada à época UTC sobre `occurredAt` | o agente informa os baldes (`hh:m0`/`hh:m5`; `hh:00`/`hh:30`) e confere os `occurredAt`; rajada que cruza a fronteira não soma |
| Ordem dentro do lote | sem `ORDER BY` | o oráculo conta por status e confere criticidade; nunca afirma qual evento virou `NEW` nem qual foi o gatilho, só que o gatilho está no balde certo |
| Resumo | tick da política 600 s; cadência 15 min; 1ª entrega sem cadência | 1º e-mail até ~10 min depois do 1º notificável, os seguintes a cada ≥ 15 min + tick. Notificável = `NEW` ∪ `NOTIFIED`; `NEW` mais novo que cadência + 600 s é `PENDENTE` no TM-MOT-25 |
| Atraso da origem | CF: segundos; Audit Log: **não medido** | depois do lote, a sonda antecipa o SCAN no máximo 1 vez a cada 3 min e 10 vezes por lote (teto de 30 min), até chegar a contagem `n` declarada no cenário. Cada passada gasta orçamento de páginas (120/h por fonte) e entra na apuração. Durante a janela, `scanOverlapMinutes` fica no máximo aceito (`≤ scanEveryMinutes`, `srv/service.js:831`) |

### 3.5 Tabela de corrida — o atalho de SCAN sobre a fila

| Caminho | Periodicidade | Predicado de seleção | Estado terminal que grava |
|---|---|---|---|
| `claim` do worker (`srv/lib/job-queue.js:102-108`) | poll 5 s; 1 claim por tenant por tick, `ORDER BY scheduledAt` | `status = 'QUEUED' ∧ scheduledAt ≤ agora` | `RUNNING` → `COMPLETED`/`FAILED` |
| `scheduleNext` no SCAN (`scan.js:286`, `:326`) | a cada SCAN | a própria fonte | 1 SCAN `QUEUED` em `início do executor + scanEveryMinutes × fator` |
| **`--varrer` (NOVO)** | ≤ 1 a cada 3 min, ≤ 10 por lote | o único SCAN `QUEUED` da fonte | `scheduledAt = agora`; o claim o pega no poll seguinte quando não há job vencido do tenant à frente, e depois deles quando há |
| `scan-recovery` | tick 10 min | fonte `enabled` sem job vivo | 1 SCAN `QUEUED` |
| `silence-watchdog` | tick 10 min | fonte sem evento há `max(3 × cadência × fator, 30 min)` | evento sintético `source.silent` |
| `digest-schedule` (`digest.js:549-583`) | tick 600 s | **qualquer** matriz, ativa ou não, com `NEW` notificável ∧ cadência vencida | 1 DIGEST `QUEUED`; sem destinatário habilitado, os achados voltam a `NEW` (`:453-463`) e o ciclo se repete a cada tick |

**Leitura:** `--varrer` não cria job, então não disputa com o `scan-recovery` (que só age sem job vivo) nem duplica o job único; mais de 1 linha afetada é instância de `DT-CTX-SCAN-JOB-UNICO-SEM-UNIQUE-01`, registrada como evidência dela. Job em `RUNNING` dá 0 linhas e o fencing fica intocado. Fonte **desligada** com o atalho fecha o job sem ler e encerra a cadeia (`scan.js:159-162`; o recovery não repõe, `:347`): `enabled = true` é pré-condição dura. O `source.silent` de fonte parada entre rodadas não casa nenhuma das 6 regras (todas filtram `category`). O `digest-schedule` sobre matriz inativa é a razão de o `--restaurar` exigir 0 `NEW` notificável na dedicada (§4.1). Nenhum caminho grava estado terminal diferente para a mesma causa.

### 3.6 Diagrama

```
 operador (humano, terminal B)          MCE no DEV (agente, terminal A)
 ─────────────────────────────          ───────────────────────────────────────────
 cockpit BTP ──► Audit Log ──┐
                             ├─► SCAN ◄── --varrer (scheduledAt=agora)
 cf CLI ───────► /v3/audit ──┘      │
                                    ▼
                         normalize ──► Events (classifiedAt=NULL)
                                    ▼
                classifyPending ── "MCE Teste Motor" (snapshot vN)
                  │  R1..R6 · cooldown · agregação · supressão
                  ▼
               Findings NEW/SUPPRESSED ──► digest (600 s; 15 min) ──► SMTP ──► caixa postal
                  │                                │                          (juízo)
                  └── --conferir (oráculo) ◄───────┴── Notifications SENT + deliveryId
```

---

## 4. Implementação

### 4.1 `scripts/probe-motor-runtime.js` (NOVO)

Receita de `scripts/probe-areas-runtime.js`: injetada por stdin no `mav-ctx-srv` (`cat scripts/probe-motor-runtime.js | cf ssh mav-ctx-srv -c "cat > /tmp/pm.js && cd /home/vcap/app && CDS_ENV=production NODE_ENV=production PROBE_TENANT=<zid> /home/vcap/deps/0/bin/node /tmp/pm.js <modo>"`), modelo linkado antes do `connect`, tudo em `cds.tx({ tenant })`, contrato `OK —`/`FALHA —`/`PENDENTE —` com exit 0/1/3. O `MainService` é servido com `.with(path.join(APP, 'srv/service.js'))` explícito, e na abertura de todo modo a sonda imprime o space alvo do `cf` e prova que o serviço não está oco: `ruleDslCapabilities()` tem de devolver a lista de operadores (serviço sem handler responde 501). `normalized`, `snapshotRules` e `raw` são lidos por `JSON.parse` em JS, nunca em `WHERE` (NCLOB no HANA; volta como `Buffer`).

| Modo | Lê | Escreve |
|---|---|---|
| `--foto` | matrizes (`active`, `publishedVersion`, `status`, `firstMatchWins`, `digestEveryMinutes`), vínculos e snapshot das 6 regras em toda matriz que as tenha, `MatrixSources`, destinatários, `Rules` das 6 por `pack_packId` + `ruleKey` (`enabled`, `currentVersionNo`), `NotificationSettings`, as duas `Sources` (`enabled`, `connectorType`, cadência, overlap, watermark, orçamento), os últimos 10 SCAN por fonte (intervalo real), `getCreditStatement`, `CooldownStates` das 6 na dedicada. Imprime o veredito de ativação por regra e a linha `PROBE_MOTOR_ANTES=…` | nada |
| `--preparar` | a foto | D1; overlap das fontes; `enabled` da CF se desligada; a dedicada com 6 vínculos **desligados**, `sortOrder` da §3.3, 2 escopos, 1 destinatário (`PROBE_EMAIL`); `publishMatrix`; confere 6 entradas no snapshot, sem override; `setMatrixActive(true)`. Se `MCE Teste Motor` já existir (nome único, `db/schema.cds:305`): ativa, **recusa**; inativa (execução anterior), **reaproveita** — zera `criticalityOverride`, `cooldownMinutesOverride` e `suppressionKeyFieldsOverride` dos 6 vínculos, reconfere escopos, `sortOrder` e destinatário, e republica |
| `--varrer <AUDITLOG\|CF_EVENTS>` | pré-condições: fonte com `enabled = true` e `destinationName`; exatamente 1 SCAN `QUEUED` e nenhum `RUNNING` da fonte; `lastError` nulo nesse job; orçamento > 0 ou recarga vencida; jobs vencidos do tenant (impressos) | `UPDATE … SET SCHEDULEDAT = CURRENT_UTCTIMESTAMP WHERE STATUS='QUEUED' AND KIND='SCAN' AND SOURCE_ID=<id>`, exigindo **1** linha. Depois do fecho, confere `windowFrom` = watermark anterior − overlap, watermark avançado e 1 SCAN `QUEUED` novo em `início do executor + cadência × fator` (`scan.js:155`, `:326`) |
| `--vinculos <on\|off> [--regra <ruleKey>]` | vínculos da dedicada | `MatrixRules.enabled`; confere `status` e `MatrixVersions` inalterados |
| `--overrides` | vínculos de R4 e R6 | R4: `cooldownMinutesOverride = 0`, `criticalityOverride = HIGH`; R6: `suppressionKeyFieldsOverride = ["targetName"]`; confere rascunho com `publishedVersion` inalterada; `publishMatrix`; `dryRunMatrix` com as origens `override` (TM-MOT-17) |
| `--simular` | `normalized` reais da janela; a travessia `matchesOf` | `dryRunRule` com `sampleEvents` e com `definition`; `dryRunMatrix` só para `inScope`/`skippedEntries`; a tentativa `PATCH Rules(<R6>) {enabled:false}` da TM-MOT-16 (esperado 403; se aceitar, religa na hora e sai `FALHA`). Confere `Findings` e `Events` iguais antes e depois |
| `--conferir <rodada> --desde <iso> --ate <iso>` | `Events`, `Findings`, `Notifications`, `Jobs`, `CooldownStates`, `SuppressionStates`, `AggregateStates`, `RawStaging` | nada; aplica os juízes aos cenários da rodada e a TM-MOT-28 (vigilância) a todo achado da dedicada desde T0 |
| `--restaurar` (com `PROBE_MOTOR_ANTES`) | a foto; `Events` pendentes das duas fontes; `Findings` `NEW` notificáveis e DIGEST vivos da dedicada | **recusa**, nomeando o motivo, enquanto houver evento das duas fontes com `classifiedAt` nulo (uma matriz reativada o classificaria) ou `NEW` notificável / DIGEST `QUEUED`/`RUNNING` na dedicada (matriz sem destinatário devolve o achado a `NEW` a cada tick). Depois: devolve `active`, overlap e `enabled`; desliga vínculos e destinatário da dedicada; zera os overrides; inativa a dedicada; relê e falha nomeando o que divergir |

**Nunca:** `classifyPending` (classificar evento real é do worker), `INSERT` em `Jobs`, escrita em `ContentPacks`, `Events`, `Findings` ou destinations, e escrita em `Rules` além da tentativa recusada da TM-MOT-16. As ações da sonda gravam `privileged` em `activeChangedBy`/`publishedBy`, o que é esperado.

### 4.2 O oráculo (exportado pela sonda)

```js
// NOVO — scripts/probe-motor-runtime.js (parte pura; sem cds, sem I/O)
// Cenário: { id, regra, rodada, tipo, eventos: { fonte, onde, n }, esperado }
//   n = registros que o estímulo produz; uma entrada por (id, regra) — TM-MOT-04 e 09 têm duas
//   tipo 'contagem':  esperado { notificaveis, suprimidos, criticidade?, versionNo? }
//   tipo 'agregacao': esperado { achados, gatilhoEm: { desde, ate }, criticidade? }
//   tipo 'zero':      esperado {}
const NOTIFICAVEL = new Set(['NEW', 'NOTIFIED']);

function julgar(cenario, { eventos, achados, matrixId, ruleId }) {
  const doCenario = eventos.filter((e) => cenario.eventos.onde(e.normalized, e));
  if (!doCenario.length) return falha('evento do cenário', 'nenhum — mediria o vácuo');
  if (doCenario.length < cenario.eventos.n) return pendente(`${doCenario.length}/${cenario.eventos.n} ingerido(s)`);
  if (doCenario.length > cenario.eventos.n) return falha(`${cenario.eventos.n} evento(s)`, `${doCenario.length}`);
  const semClasse = doCenario.filter((e) => !e.classifiedAt).length;
  if (semClasse) return pendente(`${semClasse} evento(s) sem classificação`);
  const ids = new Set(doCenario.map((e) => e.ID));
  const meus = achados.filter((a) => a.matrix_ID === matrixId && a.rule_ID === ruleId && ids.has(a.event_ID));
  if (cenario.tipo === 'zero') return meus.length ? falha('0 achados', `${meus.length}`) : ok(`0 em ${doCenario.length} evento(s)`);
  const esp = cenario.esperado;
  const notif = meus.filter((a) => NOTIFICAVEL.has(a.status));
  if (esp.criticidade && notif.some((a) => a.criticality !== esp.criticidade)) return falha(`criticidade ${esp.criticidade}`, distintos(notif, 'criticality'));
  if (esp.versionNo !== undefined && meus.some((a) => a.versionNo !== esp.versionNo)) return falha(`versionNo ${esp.versionNo}`, distintos(meus, 'versionNo'));
  if (cenario.tipo === 'agregacao') {
    if (meus.length !== esp.achados) return falha(`${esp.achados} achado(s)`, `${meus.length}`);
    return meus.every((a) => dentro(eventoDe(doCenario, a).occurredAt, esp.gatilhoEm))
      ? ok(`${meus.length} achado(s), gatilho no balde`) : falha('gatilho no balde', 'gatilho fora');
  }
  const s = meus.filter((a) => a.status === 'SUPPRESSED').length;
  return (notif.length === esp.notificaveis && s === esp.suprimidos)
    ? ok(`${notif.length} notificável(is) + ${s} suprimido(s)`)
    : falha(`${esp.notificaveis} + ${esp.suprimidos}`, `${notif.length} + ${s}`);
}
```

`ok`, `falha`, `pendente`, `distintos`, `dentro` e `eventoDe` são auxiliares de poucas linhas. `PENDENTE` não é veredito final: depois do teto da §3.4, a sonda converte o último `PENDENTE` em `FALHA — lote incompleto após o teto`. `versionNo: 'corrente'` no catálogo é resolvido pela sonda a partir de `Rules.currentVersionNo` da foto.

**`julgarEstado(cenario, linhas)`** julga os cenários sobre estado — `AggregateStates` (`count`, `fired` por balde), `CooldownStates.suppressUntil`, `MatrixVersions`/`RuleMatrices.status` antes e depois de interruptor ou override, `inScope`/`skippedEntries` do `dryRunMatrix` — comparando campo a campo e devolvendo `FALHA` quando a linha não existe. **`julgarSimulacao(cenario, { resposta, antes, depois })`** julga os cenários de simulação: o `matched` devolvido igual ao declarado, e `Findings`/`Events` idênticos antes e depois. As três funções e `CENARIOS` são exportadas; o catálogo é a tabela da §5.2 em forma de dado, com as variantes das reservas (§3.2).

### 4.3 Docs

- `docs/tests/PLANO_DE_TESTES_CTX.md` §4.7 — *Motor de regras com eventos reais*: os `TM-MOT-00..29`, com papel, comandos literais do operador (§5.3), esperado e instrumento, pela regra da §6 do próprio documento. **Repetição:** depois de mudança em `srv/lib/classifier.js`, `srv/lib/aggregate-matcher.js`, `srv/lib/rule-evaluator.js`, `srv/lib/notify/`, `srv/connectors/scan.js`, nos normalizadores ou nos packs das 6 regras, rodam de novo as ETAPAs 4–10 com a mesma sonda e os mesmos `TM-MOT`; a evidência vai para `execucao-<AAAA-MM-DD>/` no anexo, e cenário que era `OK` e vira `FALHA` é regressão e vira DT. As linhas de execução entram na §5.
- `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` — §4.1: o serve de sonda sobe os handlers com cwd na raiz do app (`cd /home/vcap/app`); fora dela, o `.with(<app>/srv/service.js)` é o que os traz, e a sonda confere com uma chamada que só o handler responde. §5.1: receita "antecipar a próxima varredura" — pré-condições e `UPDATE` da §4.1, o que ele não faz (não cria job, não toca `RUNNING`, encerra a cadeia de fonte desligada) e como conferir o fecho. §5.3: destinatários em `MAV_CONTEXT_MATRIXNOTIFICATIONTARGETS`, por `MATRIX_ID`. §5.7: a nota do `.with` remete ao §4.1. Voz do procedimento, sem errata (`AGENTS.md`, invariante 12b).
- `docs/standards/pitfalls.md` — duas armadilhas medidas na análise: o `cds.serve` acha o `.js` irmão pelo `cds.root` (cwd), não pelo caminho do `.cds`; `sdkOptions.timeout` do `@sap-cloud-sdk/mail-client` não chega a nenhum timeout do nodemailer.
- `docs/work/anexos/PLAN_CTX_VALIDACAO_MOTOR_RUNTIME/README.txt` — abre pelo objetivo e lista cada arquivo com o comando que o produziu.

---

## 5. Testes

### 5.1 Bancada — os juízes (`test/lib/test-oraculo-motor.js`, `node`, contrato 0/42/FAIL)

| # | Cenário | Setup | Request | Esperado |
|---|---|---|---|---|
| TC-VM-1 | contagem confere | 3 eventos, 1 `NEW` + 2 `SUPPRESSED` da regra na matriz | `julgar`, esperado 1 + 2 | `OK` |
| TC-VM-2 | `NOTIFIED` é notificável | o mesmo, com `NOTIFIED` | idem | `OK` |
| TC-VM-3 | `SUPPRESSED` não é notificável | 2 `NEW` + 1 `SUPPRESSED` | esperado 1 + 2 | `FALHA` |
| TC-VM-4 | outra matriz não conta | TC-VM-1 com 1 achado noutro `matrix_ID` | idem | `FALHA` |
| TC-VM-5 | outra regra não conta | 1 dos 3 com `rule_ID` de R2 | idem | `FALHA` |
| TC-VM-6 | evento fora do filtro é ignorado | + 1 evento de outro `spaceGuid` com achado | idem | `OK` |
| TC-VM-7 | anti-vacuidade | nenhum evento casa o filtro | qualquer | `FALHA` com "vácuo" |
| TC-VM-8a / 8b / 8c | pendente e cardinalidade | 1 evento sem `classifiedAt` / `n: 3` com 2 eventos / `n: 3` com 4 | qualquer | `PENDENTE` / `PENDENTE` / `FALHA` |
| TC-VM-9a / 9b | zero | 4 eventos sem achado / com 1 achado | `tipo: zero` | `OK` / `FALHA` |
| TC-VM-10a / 10b | agregação no balde | 1 achado com evento em B2 / em B1 | `{ achados: 1, gatilhoEm: B2 }` | `OK` / `FALHA` |
| TC-VM-11 | disparo duplo | 2 achados no balde | `{ achados: 1 }` | `FALHA` |
| TC-VM-12 | catálogo completo | `CENARIOS` exportado | ids × §5.2 menos TM-MOT-00, 26 e 29 | conjuntos iguais; entrada por (id, regra), com `rodada`, `tipo` ∈ {contagem, agregacao, zero, estado, simulacao} e `eventos.n` nos três primeiros; variantes das reservas presentes |
| TC-VM-13a / 13b / 13c | estado | `AggregateStates` com `count 4, fired true` / `fired false` / sem linha | `julgarEstado`, esperado `count 4, fired true` | `OK` / `FALHA` / `FALHA` |
| TC-VM-14a / 14b / 14c | criticidade e versão | 2 `NEW` HIGH v1 / 1 HIGH + 1 CRITICAL / `versionNo` 2 | esperado 2 + 0, `criticidade: HIGH`, `versionNo: 1` | `OK` / `FALHA` / `FALHA` |
| TC-VM-15a / 15b | simulação | `matched` igual e contagens iguais / `Findings` cresceu | `julgarSimulacao` | `OK` / `FALHA` |

Cada `FALHA` esperada discrimina o `OK` vizinho: um juiz que sempre diz `OK` reprova em TC-VM-3, 4, 5, 7, 8c, 9b, 10b, 11, 13b, 13c, 14b, 14c e 15b. Baseline da suíte medido na ETAPA 0.

### 5.2 Cenários em runtime (`TM-MOT`) — matriz `MCE Teste Motor`, contagens por `(matrix_ID, rule_ID, eventos da rodada)`

| ID | Regra | Rodada · modo | Estímulo / ação | Esperado |
|---|---|---|---|---|
| TM-MOT-00 | 6 | Foto · `--foto` | agente | por regra: `ativa para <fonte> em <matrizes>` ou `NÃO ativa — falta <condição>` (resposta ao operador; regra sem matriz ativa é achado de configuração, não `FALHA` do motor); cadência real das fontes; plano e fator de crédito; `digestEnabled` |
| TM-MOT-01 | — | L0 · `--conferir` | lote L0 | todo registro da origem produzido pelo L0 tem exatamente 1 `Events` (sem falta e sem duplicata por `nativeEventId`; `cf create-space` traz `audit.space.create` e as autoatribuições, `cf target`/`cf marketplace` nada); todos com `classifiedAt`; 0 `Findings` na dedicada. Atraso de cada registro do Audit Log como intervalo: piso = `windowTo` do último SCAN cuja janela cobria `occurredAt` sem trazê-lo (ou 0), teto = `capturedAt − occurredAt`; `FALHA` só quando o piso passa do overlap. Vigilância de grafia: eventos `rolecollection.*` com `isSystemUser = "false"` e `objectTypeNorm` fora de `xsrolecollection`, `xsrolecollection2role`, `xsrolecollection2user` = 0 (o plural com ator humano seria DT Alta). G1 e G2 registrados no anexo |
| TM-MOT-02 | R1 | A1 · `--conferir` | atribuir `MCE_TESTE_RC` a u1, u2, u3 | 1 notificável HIGH + 2 `SUPPRESSED`; `versionNo` corrente; `sourceName` da Central |
| TM-MOT-03 | R1 | A1 · `--conferir` | remover a RC de u1 | zero (só `crudType eq CREATE` recusa); evento consumido |
| TM-MOT-04 | R2, R3 | A1 · `--conferir` | criar u1..u6 | zero de R2 e zero de R3 |
| TM-MOT-05 | R1 | A1-D · `--vinculos` + `--conferir` | vínculo de R1 off → atribuir a u4 → on → depois do `suppressUntil` de R1, atribuir a u5 | u4: zero, consumido, `MatrixVersions` e `status` inalterados, e religar não o reavalia; u5: 1 notificável HIGH |
| TM-MOT-06 | R2 | A2 · `--conferir` | remover a RC de u2..u5; excluir u4, u5 (B1) e u1, u2, u3, u6 (B2) | 1 notificável MEDIUM + 5 `SUPPRESSED` |
| TM-MOT-07 | R3 | A2-B1 · `--conferir` | as 2 exclusões de B1 | zero com evento em B1; `AggregateStates` do balde `count 2`, `fired false` |
| TM-MOT-08 | R3 | A2-B2 · `--conferir` | as 4 exclusões de B2 | 1 achado MEDIUM, gatilho em B2; `AggregateStates` `count 4`, `fired true` |
| TM-MOT-09 | R5, R6 | CF1-B1 · `--conferir` | criar as 4 instâncias `mce-teste-AuditLog*` | zero de R5 e zero de R6 |
| TM-MOT-10 | R5 | CF1-B1 · `--conferir` | apagar k01..k04 | zero; `AggregateStates` `count 4`, `fired false` |
| TM-MOT-11 | R4 | CF1-B1 · `--conferir` | autoatribuir SpaceAuditor e SpaceSupporter | 1 notificável CRITICAL + 1 `SUPPRESSED` |
| TM-MOT-12 | R4 | CF1-B1 · `--conferir` | remover os dois papéis | zero (só a âncora `_add$` recusa) |
| TM-MOT-13 | R5 | CF1-B2 · `--conferir` | apagar k05..k09, `mce-teste-AuditLog`, `mce-teste-audit--log` e `mce-teste-keys` | 1 achado HIGH, gatilho em B2; `AggregateStates` do balde `fired true` |
| TM-MOT-14 | R6 | CF1-B2 · `--conferir` | a exclusão de `mce-teste-AuditLog` | 1 notificável CRITICAL num evento que também é material de R5 (`firstMatchWins = false`) |
| TM-MOT-15 | R6 | CF1-B2 · `--conferir` | a exclusão de `mce-teste-audit--log` | zero (`audit.?log` não aceita dois hífens) |
| TM-MOT-16 | R6 | agente · `--simular` | `PATCH Rules(<R6>) {enabled:false}` | 403 `rule_baseline_protected`; `enabled` continua `true` |
| TM-MOT-17 | R4, R6 | agente · `--overrides` | overrides + `publishMatrix` | `status = draft` com `publishedVersion` inalterada até o `publishMatrix`; depois v+1; `dryRunMatrix` com `cooldownMinutesSource` e `criticalitySource` (R4) e `suppressionKeyFieldsSource` (R6) = `override` |
| TM-MOT-18 | R6 | CF2-B3 · `--conferir` | num balde de 30 min sem outra exclusão: apagar `-1`, apagar `-2`, recriar `-1`, apagar `-1` | 2 notificáveis CRITICAL + 1 `SUPPRESSED` (mesmo `targetName`); zero de R5 (3 materiais) |
| TM-MOT-19 | R4 | CF2 · `--conferir` | depois do `suppressUntil` de R4 da CF1: autoatribuir SpaceAuditor e SpaceSupporter | 2 notificáveis **HIGH** (cooldown 0 e criticidade do override) |
| TM-MOT-20 | R4 | CF2-D · `--vinculos` + `--conferir` | vínculo de R4 off → remover e reatribuir SpaceAuditor → on → remover e reatribuir de novo | vínculo desligado: zero, evento consumido; religado: 1 notificável HIGH |
| TM-MOT-21 | R1, R2, R4, R6 | agente · `--simular` | mutações de 1 campo sobre o `normalized` real | R1: original 1; `isSystemUser "true"`, `crudType "create"`, `objectTypeNorm "xsrolecollections"` e `crudType` ausente 0. R2: original e `users` 1; `scim users`, `"true"` e `Delete` 0. R4: original e `organization_user_add` 1; outro `targetGuid`, `targetGuid` ausente e `"true"` 0. R6: `AUDITLOG` em maiúsculas 1; `audit--log`, `"true"` e `start_delete` 0. `access-group-create` sobre a criação real de `MCE_TESTE_RC` (L0) 1 |
| TM-MOT-22 | R3, R5, `mass-role-revoke-cf` | agente · `--simular` | agregação, com `occurredAt` em cada item | R3: fronteira 0; mesmo balde 1; 3 atores 0; `users` 0. R5: fronteira 0; 5 atores 0; 5 no balde 1. `distinctCount`: mesmo alvo 3× 0; 3 distintos 1; 2 + ausente 0; cruzando o balde 0 |
| TM-MOT-23 | — | agente · `--simular` | `definition` sobre os eventos reais de A2 e CF1 | contagens declaradas no anexo **antes** de rodar, pelas formas do G1/G2: `exists`, `not(exists)`, `startsWith`, `contains` sensível a caixa, `notContains` e `notIn` em campo ausente (casam), `neq` em campo ausente (não casa), `regex '^$'` em campo ausente (casa) |
| TM-MOT-24 | R5, R6 | agente · `--simular` | `matchesOf` com as entradas do snapshot e o `normalized` real da exclusão de `mce-teste-AuditLog` | `firstMatchWins = false` → [R5, R6]; `true` → [R5] |
| TM-MOT-25 | 6 | E-mail · `--conferir email` | agente, depois do último resumo, sobre todas as rodadas | todo notificável `NOTIFIED` com `notification_ID`; a `Notifications` correspondente `SENT`, `deliveryId` preenchido e `findingCount` = achados daquele `notification_ID`; nenhum `SUPPRESSED` com `notification_ID`; `ACCEPTED_NO_ID` é `FALHA` (A2); `Jobs` DIGEST da dedicada `COMPLETED` e sem `lastError` (falha de entrega aparece ali e no log, A4); `NEW` mais novo que cadência + 600 s é `PENDENTE`. Imprime, por `Notifications`, o **gabarito**: assunto e linhas (regra, criticidade) esperados |
| TM-MOT-26 | 6 | E-mail · **juízo do operador** | caixa postal do endereço D3, e-mail a e-mail contra o gabarito da TM-MOT-25 | antes de A1: nenhum e-mail de `MCE Teste Motor`; depois: assunto `[MAV Context Engine] MCE Teste Motor — N achado(s) · <maior criticidade>` e uma linha por notificável com regra e criticidade do gabarito, nenhuma de `SUPPRESSED`. Confirmação nas palavras do operador em `email.txt` |
| TM-MOT-27 | — | Encerramento · `--conferir encerramento`, `--simular`, `--restaurar`, `--foto` | limpeza do operador | registros da limpeza em `Events` com `classifiedAt` e zero achados na dedicada; a exclusão de `MCE_TESTE_RC` com `objectTypeNorm = xsrolecollection`, e `access-group-delete` simulada sobre ela dá 1; foto final igual à de antes, exceto a dedicada (inativa, sem destinatário habilitado, sem overrides) |
| TM-MOT-28 | 6 | toda rodada + `--simular` | agente | `dryRunMatrix(<dedicada>, Central)` com `inScope = true`, `skippedEntries = 3`; `(<dedicada>, CF)` idem; `(<dedicada>, <outra fonte do tenant, fora do escopo>)` com `inScope = false` — sem outra fonte no tenant, o caso sai registrado como não exercitado, nunca como `OK`. Vigilância em todo `--conferir`: achado de R1–R3 só com a Central, de R4–R6 só com a CF, nenhum de fonte fora do escopo nem de `source.silent` |
| TM-MOT-29 | — | Oportunista · `probe-areas-runtime.js --gates` | agente, só leitura | as service keys do dreno podem abrir o portão das `DT-CTX-PACK-REGRA-SEM-EVIDENCIA-service-binding-*`; o resultado vai ao anexo e ao gatilho das DTs, sem mudar pack |

### 5.3 Roteiro — quem faz o quê, na ordem

**Dois terminais.** O **A** é o do agente: `CF_HOME` padrão, alvo `MAV-context-engine-cf-dev` / `mav-context-engine-dev`, sem nenhum outro `cf target` durante a janela. O **B** é o dos estímulos de CF, com `CF_HOME` próprio: `$env:CF_HOME = "$env:LOCALAPPDATA\cf-teste-motor"; New-Item -ItemType Directory -Force $env:CF_HOME | Out-Null; cf login -a https://api.cf.us10-001.hana.ondemand.com --sso`. Todo comando de CF abaixo roda no B. AUDITLOG e CF correm em paralelo, porque um alvo nunca muda o outro. Durante a janela, nenhum `cf deploy` nem sonda além desta na org (a fonte CF lê a org inteira). **Duração com o operador presente: da ordem de 3 a 4 h**, numa janela única: o atraso do Audit Log no L0 (teto de 30 min), o cooldown de R1 antes de u5 (30 min), viradas de balde de 5 min (A2) e de 30 min (CF1-B1 → CF1-B2 → CF2-B3), o cooldown de R4 antes da CF2 (15 min) e o primeiro resumo (até ~10 min). O agente abre cada rodada com o horário UTC, os baldes e o bloco literal a executar, e fecha com `--varrer` + `--conferir`.

**BTP, sempre pelo mesmo caminho** (é a forma dele que o G1 mede): cockpit → subaccount `customer-consumer-subaccount` → *Security*. Criar RC: *Role Collections* → *Create*, sem roles. Criar usuário: *Users* → *Create*, *Identity Provider* padrão. Atribuir: abrir o usuário → *Role Collections* → *Assign Role Collection*; remover na mesma seção. Excluir: na lista *Users*. Nos comandos de papel, `<usuario>` é o login do operador e `<ORIGEM>` é o `origin` lido no L0.

| Fase | Operador | Agente |
|---|---|---|
| Pré | Terminal A: `cf login -a https://api.cf.us10-001.hana.ondemand.com --sso -o MAV-context-engine-cf-dev -s mav-context-engine-dev`; religar o HANA se parado (runbook §2); terminal B como acima; informar o endereço (D3). Conferir: Org Manager em `MAV-context-engine-cf-dev`; Space Developer em `mav-context-engine-dev` e `cf ssh-enabled mav-ctx-srv` = *enabled* (senão `cf enable-ssh mav-ctx-srv` e `cf restart mav-ctx-srv`, no A); `cf version` ≥ 8; na subaccount, *User & Role Administrator* ou *Subaccount Administrator* no próprio usuário | ETAPA 0; `--foto` → TM-MOT-00; registro de D1–D3 |
| Preparo | — | `--preparar` (vínculos desligados) |
| L0 (dreno) | **BTP:** criar `MCE_TESTE_RC`; criar `mce.teste.u0@example.com`; atribuir a RC a u0, remover, excluir u0. **CF:** `cf create-space mce-teste-motor -o MAV-context-engine-cf-dev`; `cf target -o MAV-context-engine-cf-dev -s mce-teste-motor`; `cf marketplace -e destination` (plano `lite`); `cf curl "/v3/roles?types=space_manager&space_guids=$(cf space mce-teste-motor --guid)&include=user"` e informar o `origin` do próprio usuário; `cf create-service destination lite mce-teste-keys --wait`; `0..9 \| % { cf create-service-key mce-teste-keys ('k{0:D2}' -f $_) --wait }`; `cf delete-service-key mce-teste-keys k00 -f --wait`; `cf create-service destination lite mce-teste-shape --wait`; `cf delete-service mce-teste-shape -f --wait`; ensaio do papel: `cf set-space-role <usuario> MAV-context-engine-cf-dev mce-teste-motor SpaceSupporter --origin <ORIGEM>` e `cf unset-space-role` com os mesmos argumentos | `--varrer` nas duas fontes até tudo chegar → TM-MOT-01. **G1:** `raw.user` em formato humano; grafia de `objectTypeNorm` na criação e na exclusão; `xsrolecollection2user` com `crudType`; atraso. **G2:** a autoatribuição do `create-space` e o `space_supporter_add` do ensaio com `actorGuid = targetGuid` presentes e iguais; `delete` × `start_delete` em `mce-teste-shape`; `actor.type = user`. Portão reprovado → reserva da §3.2. Então `--vinculos on` = **T0** |
| A1 | criar u1..u6; atribuir a RC a u1, u2, u3; remover de u1 | `--varrer`; `--conferir A1` → TM-MOT-02/03/04 |
| A1-D | quando avisado: atribuir a u4; quando avisado de novo: atribuir a u5 | vínculo de R1 off → varrer/conferir → on → esperar `suppressUntil` → liberar u5 → TM-MOT-05 |
| A2 | remover a RC de u2, u3, u4, u5; na janela B1 informada, excluir u4 e u5; depois da virada do balde, na B2, excluir u1, u2, u3 e u6 | conferir `suppressUntil` de R2/R3 vencido; `--varrer`; `--conferir A2` → TM-MOT-06/07/08 |
| CF1-B1 | `'mce-teste-AuditLog','mce-teste-audit--log','mce-teste-AuditLog-1','mce-teste-AuditLog-2' \| % { cf create-service destination lite $_ --wait }`; `1..4 \| % { cf delete-service-key mce-teste-keys ('k{0:D2}' -f $_) -f --wait }`; `cf set-space-role <usuario> MAV-context-engine-cf-dev mce-teste-motor SpaceAuditor --origin <ORIGEM>` e o mesmo com `SpaceSupporter`; depois `cf unset-space-role` dos dois, com os mesmos argumentos | `--varrer`; `--conferir CF1` → TM-MOT-09..12 |
| CF1-B2 | no balde seguinte: `cf services` (só `mce-teste-*`); `5..9 \| % { cf delete-service-key mce-teste-keys ('k{0:D2}' -f $_) -f --wait }`; `'mce-teste-AuditLog','mce-teste-audit--log','mce-teste-keys' \| % { cf delete-service $_ -f --wait }` | `--varrer`; `--conferir CF1` → TM-MOT-13/14/15 |
| Overrides | — | `--overrides` → TM-MOT-17 |
| CF2-B3 | num balde novo, sem outra exclusão: `cf delete-service mce-teste-AuditLog-1 -f --wait`; `cf delete-service mce-teste-AuditLog-2 -f --wait`; `cf create-service destination lite mce-teste-AuditLog-1 --wait`; `cf delete-service mce-teste-AuditLog-1 -f --wait` | `--varrer`; `--conferir CF2` → TM-MOT-18 |
| CF2 | quando avisado: os dois `cf set-space-role` da CF1-B1 | → TM-MOT-19 |
| CF2-D | quando avisado, duas vezes: `cf unset-space-role` e depois `cf set-space-role` de `SpaceAuditor`, com os argumentos da CF1-B1 | vínculo de R4 off/on → TM-MOT-20 |
| Simulações | — | `--simular` → TM-MOT-16, 21..24 e a parte de `dryRunMatrix` da 28 |
| E-mail | conferir a caixa contra o gabarito (juízo) | `--conferir email` → TM-MOT-25 e o gabarito; TM-MOT-26 é do operador |
| Encerramento | quando o agente avisar que os vínculos estão desligados: `cf delete-space mce-teste-motor -o MAV-context-engine-cf-dev -f` (os papéis do space vão junto); excluir `MCE_TESTE_RC` no cockpit | `--vinculos off` e o aviso; `--varrer` nas duas fontes até a limpeza estar em `Events` com `classifiedAt` (a dedicada ainda ativa, as áreas ainda desligadas); `--conferir encerramento` e `--simular` (`access-group-delete`); só então `--restaurar` e `--foto` → TM-MOT-27; TM-MOT-29 |

### 5.4 Cadeia de observação — de uma ação do operador à caixa postal

| # | Elo | Fonte de verdade | Ação se quebrar |
|---|---|---|---|
| 1 | O operador age | horário UTC anotado pelo agente na abertura da rodada; o objeto existe no cockpit / `cf` | estímulo não aconteceu: refazer, nunca concluir sobre o motor |
| 2 | A origem é lida | `Jobs` do SCAN da fonte (projeção `JobRuns`) com `windowTo` posterior ao estímulo e `COMPLETED` | `FAILED` → `lastError` (credencial, `connector_type_changed`); 0 registros na CF → papel Org Auditor da fonte |
| 3 | **SQL bruto** — o evento persistido | `SELECT ID, NATIVEEVENTID, OCCURREDAT, CLASSIFIEDAT FROM "<schema>".MAV_CONTEXT_EVENTS WHERE SOURCE_ID = '<fonte>' AND OCCURREDAT >= '<início>'`, `normalized` parseado em JS | ausente → atraso além da janela (perda silenciosa) ou filtro da leitura: finding de ingestão, não do motor |
| 4 | O vocabulário | campos que a regra lê, impressos pela sonda | campo ausente ou grafia diferente → G1/G2 e reserva |
| 5 | **SQL bruto** — o veredito | `SELECT RULE_ID, STATUS, CRITICALITY, VERSIONNO, DETECTEDAT, EVENT_ID, NOTIFICATION_ID FROM "<schema>".MAV_CONTEXT_FINDINGS WHERE MATRIX_ID = '<mx>'` | divergência → `--conferir` nomeia o cenário; `CooldownStates`/`AggregateStates` explicam |
| 6 | O resumo sai | `Jobs` DIGEST da dedicada `COMPLETED`; `Notifications` `SENT` com `deliveryId` | sem job → `digestEnabled`, destinatário habilitado, `NEW` notificável; falha → `Jobs.lastError`/`attempts` e `cf logs mav-ctx-worker` (a linha `FAILED` some no rollback, A4); `ACCEPTED_NO_ID` → erro de transporte (A2) |
| 7 | O e-mail chega | caixa postal contra o gabarito (TM-MOT-26, juízo) | `SENT` sem e-mail → `deliveryId` no log do provedor de SMTP; filtro de spam |

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| K1 | Estímulo por conta técnica (`sb-*`, `client/*`, UUID) | as 6 regras calam e parecem quebradas | P3; G1/G2 registram o ator literal antes de T0 |
| K2 | Operador e agente no mesmo alvo do `cf` | o `cf ssh` da sonda cai no space de teste no meio da rodada | dois terminais com `CF_HOME` distintos (§5.3); a sonda imprime o space alvo na abertura |
| K3 | Atraso da Retrieval API além da janela | evento nunca ingerido, sem erro | overlap no máximo aceito; `--varrer` até 30 min; TM-MOT-01 mede o piso e o teto |
| K4 | Feed da Central é de outra subaccount | estímulos de BTP nunca chegam | G1 com u0 antes das rodadas; sem chegada, o operador confere a subaccount da credencial da destination |
| K5 | O CF não grava guid em evento de papel, ou o papel vai para outra identidade | R4 muda | `--origin` explícito; G2 eliminatório sobre o comando real (ensaio do L0); reserva |
| K6 | Exclusão assíncrona emite `start_delete` | materiais a menos em R5/R6 | `--wait` e o mesmo serviço/plano em todas as instâncias; `mce-teste-shape` mede no dreno; o limiar de R5 se cumpre só com as 5 chaves |
| K7 | Rajada cruza a fronteira do balde | agregação não dispara | baldes informados pelo agente; conferência por `occurredAt`; TM-MOT-22 prova a fronteira em simulação |
| K8 | Cooldown armado antes da rodada | `SUPPRESSED` no lugar de notificável | conferência de `suppressUntil` antes de cada rodada positiva; o dreno roda com vínculos desligados |
| K9 | Lote parcialmente ingerido | `FALHA` falsa | `eventos.n` no catálogo: lote incompleto é `PENDENTE` (TC-VM-8b) |
| K10 | Atividade de CF fora do teste na mesma org | contaminação de R5 (`groupBy` só por ator) | congelar deploy e sondas na janela; filtro por `spaceGuid`/`targetName` |
| K11 | Apagar recurso real por engano | produto quebrado | P6; `cf services` no space de teste antes das exclusões; prefixo `mce-teste-` |
| K12 | Sonda servindo `MainService` oco | prova verde sobre serviço sem handler | `.with` explícito + `ruleDslCapabilities()` na abertura |
| K13 | Falha de entrega invisível onde se procura | "nenhuma falha" lido em `Notifications`, ou `ACCEPTED_NO_ID` lido como entrega | elo 6 lê `Jobs` e o log; TM-MOT-25 reprova `ACCEPTED_NO_ID`; TM-MOT-26 fecha pela caixa |
| K14 | Matriz reativada classifica a limpeza | e-mail de teste aos destinatários das áreas | encerramento drena a limpeza antes do `--restaurar`, que recusa com evento pendente |
| K15 | Dedicada inativa com `NEW` restante | um DIGEST por tick, para sempre | `--restaurar` recusa com `NEW` notificável ou DIGEST vivo |
| K16 | Reexecução herda estado | `FALHA` falsa sem regressão | `--preparar` reaproveita a dedicada zerando overrides; `--restaurar` também os zera |
| K17 | Atalho de SCAN numa fonte desligada | o job fecha sem ler e a cadeia acaba | `enabled = true` é pré-condição dura do `--varrer`; a CF é ligada no `--preparar` |
| K18 | HANA free para à noite; `cf ssh` pendura no Windows | 500 em tudo; sonda sem retorno | o operador religa (runbook §2); stdin do arquivo, prazo com encerramento do processo, saída gravada em arquivo |

---

## 7. Checklist

- [ ] `ls scripts/probe-motor-runtime.js test/lib/test-oraculo-motor.js` → os dois existem; `node --check scripts/probe-motor-runtime.js` sem erro
- [ ] `grep -c "^function julgar(" scripts/probe-motor-runtime.js` → 1; `grep -c "^function julgarEstado(" scripts/probe-motor-runtime.js` → 1; `grep -c "^function julgarSimulacao(" scripts/probe-motor-runtime.js` → 1; `grep -c "module.exports" scripts/probe-motor-runtime.js` → 1, exportando os três juízes e `CENARIOS`; `grep -c "require.main === module" scripts/probe-motor-runtime.js` → 1
- [ ] `grep -n "classifyPending" scripts/probe-motor-runtime.js` → só em comentário; `grep -niE "INSERT\.into\([^)]*jobs" scripts/probe-motor-runtime.js` → sem saída; `grep -n "INSERT INTO" scripts/probe-motor-runtime.js` → sem saída
- [ ] `grep -n "ruleDslCapabilities" scripts/probe-motor-runtime.js` → a auto-checagem; `grep -n "srv/service.js" scripts/probe-motor-runtime.js` → o `.with` explícito; `grep -c "CURRENT_UTCTIMESTAMP" scripts/probe-motor-runtime.js` → 1
- [ ] `node test/lib/test-oraculo-motor.js` → exit 0 com TC-VM-1..15; `npm test` → 0 FAIL contra o baseline da ETAPA 0
- [ ] `grep -c "TM-MOT-" docs/tests/PLANO_DE_TESTES_CTX.md` → ≥ 30 (§4.7 + §5)
- [ ] `grep -n "antecipar a próxima varredura" docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` → 1; `grep -n "é OBRIGATÓRIO (medido em" docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` → sem saída; `grep -n "MAV_CONTEXT_NOTIFICATIONTARGETS" docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` → sem saída; `grep -n "MAV_CONTEXT_MATRIXNOTIFICATIONTARGETS" docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md` → ≥ 1
- [ ] `grep -n "cds.root" docs/standards/pitfalls.md` → ≥ 1; `grep -n "sdkOptions" docs/standards/pitfalls.md` → ≥ 1
- [ ] Saída literal de cada cenário de máquina no anexo, pelo modo que o produz (§5.2), com `OK — TM-MOT-<n>` ou com a DT que a explica; TM-MOT-26 com as palavras do operador em `email.txt`
- [ ] As 5 DTs da §1.4 e toda DT da execução nos dois registries com o mesmo ID (`grep -c "<ID>"` em cada → ≥ 1), cada uma citando a reprodução do anexo
- [ ] `npm run gen:index` → exit 0; `npm run lint:docs` → exit 0

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Pré-voo: greps das âncoras deste PLAN, baseline de `npm test`, D1–D3 registradas | leitura |
| 1 | Sonda com juízes e catálogo, incluindo as variantes das reservas (§4.1, §4.2) | `scripts/probe-motor-runtime.js` |
| 2 | Bancada TC-VM-1..15 (§5.1) | `test/lib/test-oraculo-motor.js` |
| 3 | Plano de testes §4.7; runbook §4.1/§5.1/§5.3/§5.7; pitfalls; as 5 DTs da §1.4 nos dois registries, com a reprodução do anexo como critério de aceite | `docs/tests/PLANO_DE_TESTES_CTX.md`, `docs/operations/runbooks/RUNBOOK_DEV_HANA_FREE.md`, `docs/standards/pitfalls.md`, `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md` |
| 4 | Foto e preparo no DEV → TM-MOT-00 | anexo `execucao-<data>/` |
| 5 | Dreno, portões G1/G2, troca por reserva se preciso, T0 → TM-MOT-01 | anexo |
| 6 | Rodadas AUDITLOG A1, A1-D, A2 → TM-MOT-02..08 | anexo |
| 7 | Rodadas CF1, overrides, CF2 → TM-MOT-09..15 e 17..20 | anexo |
| 8 | Simulações → TM-MOT-16, 21..24 e a parte de `dryRunMatrix` da 28 | anexo |
| 9 | E-mail → TM-MOT-25 (Prova de máquina) e TM-MOT-26 (Juízo do operador) | anexo, `email.txt` |
| 10 | Encerramento: limpeza drenada, restauração, foto final, medição oportunista → TM-MOT-27/29 | anexo |
| 11 | Uma revisão adversarial consolidada da entrega: juiz que não morde, cenário verde sobre o vácuo, finding sem evidência, restauração incompleta | este par + anexo |
| 12 | Uma DT por `FALHA` de produto da execução, nos dois registries no mesmo ato; linhas de execução na §5 do plano de testes; nota de fecho; README do anexo e saídas citadas pelas DTs publicados como `.md`; rodada final: `npm run gen:index`, `npm test` contra o baseline da ETAPA 0 e `npm run lint:docs` → exit 0 | `docs/debt/`, `docs/tests/PLANO_DE_TESTES_CTX.md`, este PLAN, anexo, `docs/INDEX.md` |

**Estímulo do operador dentro das ETAPAs 5 a 10.** Cada uma delas traz, antes da validação, um bloco **Estímulo do operador** com o horário UTC, os baldes e o bloco literal da linha correspondente da §5.3. A ETAPA só avança para `--varrer`/`--conferir` depois que o operador responde "feito" na conversa; a espera é um passo do roteiro, não uma parada do [PROMPT_GUIDE](../process/PROMPT_GUIDE.md) §10.2. Rodada que o operador não executar na sessão, e a TM-MOT-26 sem confirmação, viram itens de `DT-VALIDATION-RUNTIME-PENDING-<SUFIXO>-<NN>` com o comando `--conferir <rodada>`, o `OK — TM-MOT-<n>` esperado de cada cenário e o bloqueador; o par fica em `docs/work/` até elas fecharem.

Estimativa: sonda ~650 linhas (modos ~430, juízes e catálogo ~220), bancada ~280, docs ~180. **Um PLAN só:** sonda, juízes e roteiro são a mesma região (`scripts/` + o mesmo anexo) e o mesmo eixo de risco (a prova mente ou não); dividir instrumento e execução deixaria um instrumento sem consumidor (invariante 11).

**Sem frontend:** a mudança não inclui app UI5. **Sem capacidade de IA:** nenhuma chamada a modelo de linguagem. **Sem contrato de frente:** sem coordenação e sem executor de fora do time interno.
