# Plano de testes manuais do CTX

Roteiro de testes manuais do MAV Context Engine no ambiente DEV: os testes de consumo e crédito (ADR-0040 / ADR-0021), os testes gerais por app, e o registro do que já foi executado — com pré-condições, passos, resultado esperado e onde observar.

> **Fronteira com a suíte automatizada.** O que roda em `npm test` (contrato 0/42/FAIL, pirâmide, receita de suíte nova) vive em [docs/standards/testing.md](../standards/testing.md) e não é repetido aqui. Este documento cobre o que uma pessoa faz com o produto **no ar**: a porta 3 do DoD ([ADR-0001](../architecture/adr/ADR-0001-metodologia-plan-prompt-dt.md)) quando o artefato é uma tela, um e-mail ou um número na conta. Quando um teste manual confirma uma dívida `DT-VALIDATION-RUNTIME-PENDING-*`, o fechamento segue o [DT_GUIDE](../process/DT_GUIDE.md).

## 1. Ambiente, papéis e pontos de observação

| Item | Valor no DEV |
|---|---|
| Shell do tenant de teste | `https://customer-consumer-subaccount-mav-ctx-shell.cfapps.us10-001.hana.ondemand.com` |
| Tenant | `customer-consumer-subaccount` (`90ea880a-45db-4c36-a2c9-59634e2e9715`) |
| Fonte saudável | `Central_Audit_Log_Service` (cadência 120 min). As demais fontes do tenant têm segredo errado **de propósito** e servem de controle negativo |
| Backend (webhook push) | app `mav-ctx-srv`, rota `/ingest/em/<subdomain>/<sourceId>` — [02_Ingestao_e_Fontes.md §8](../api/02_Ingestao_e_Fontes.md) |
| Provider (plano e concessões) | SQL no container do provider — [runbook §5.6 e §5.7](../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md) |

**Papéis** (cumulativos; a matriz completa por operação está em [05_Autorizacao_e_Onboarding.md §1.1](../api/05_Autorizacao_e_Onboarding.md)): `Viewer` observa; `Admin` opera (fontes, matrizes, extração, envio); `TenantAdmin` configura a assinatura (parâmetros, template, arquivamento). Os testes indicam o papel mínimo.

**Onde olhar, sempre em paralelo:**

| Ponto | Como abrir | O que mostra |
|---|---|---|
| A conta | Administração → *Consumo e crédito* | Cabeçalho (`pesos v2.0.0`, saldo, débito, consumo do mês, status), tabela cobrada com a coluna **Regra**, painel recolhido **Incluído na assinatura (apurado, sem débito)** |
| Os contadores crus | Na sessão logada: `<shell>/odata/v4/main/ConsumptionCounters?$orderby=period desc,metric,dimension` | Uma linha por (período, métrica, dimensão) — o que foi apurado, antes da tarifa |
| As execuções | Operações → *Execuções* | Cada job com kind, situação (`COMPLETED`, `FAILED`, …) e duração |
| O histórico | Administração → *Histórico de consumo* | Quantidades por métrica nos últimos 12 meses, sem conversão em crédito |

**Relógios que governam a espera** (detalhe e origem em [06_Credito_e_Consumo.md](../api/06_Credito_e_Consumo.md), [02 §2](../api/02_Ingestao_e_Fontes.md) e [03 §4](../api/03_Classificacao_e_Notificacao.md)): flush da apuração 5 s · poll do worker 5 s · tick das políticas 10 min · cadência de varredura por fonte, piso 10 min (60 no tier `FREE`) · cadência do resumo por matriz, piso 15 min, padrão 60 · amostra de ocupação 1× por dia UTC · cache do plano 60 s · cache do status de crédito 2 ticks.

## 2. Convenções deste documento

- **ID** `TM-<área>-<NN>`: teste manual. Não colide com os `TC-*` da suíte automatizada.
- **Papel**: o mínimo para executar. **Espera**: o tempo máximo antes de concluir que algo não aconteceu.
- **Esperado** é sempre um valor concreto observável (um contador, um status, um texto de tela), nunca "sem erros".
- Teste pequeno mexe pouco na conta: 3 eventos são 0,03 crédito. Confere-se **unidades** primeiro; créditos aparecem no total quando a soma passa de 0,5.
- Resultado de execução vai na §5, com data, quem executou e a evidência (captura, JSON dos contadores, ID de job).

## 3. Consumo e crédito

Cadeia sob teste: fronteira (job / política / canal) → `srv/lib/metering/` → `ConsumptionCounters` → tarifa 2.0.0 → `getCreditStatement` → tela. Desenho e regras: [ADR-0040](../architecture/adr/ADR-0040-apuracao-de-consumo-nas-fronteiras-de-execucao.md), [ADR-0021](../architecture/adr/ADR-0021-unidade-comercial-credito-unico.md), [06_Credito_e_Consumo.md](../api/06_Credito_e_Consumo.md).

### TM-CONS-00 — Linha de base

**Papel:** Viewer. **Espera:** nenhuma.

1. Abrir os contadores crus e anotar, para o mês corrente: `jobRuns/SCAN`, `jobRuns/EXPORT`, `ingestedEvents`, `storageBytes`, `notificationsSent`, `aiTokens`, `auditRecords`.
2. Abrir a conta e anotar "Consumo do mês", a versão dos pesos e o status.
3. Confirmar em Fontes e grupos que há uma fonte habilitada e saudável; em Configurações de Notificação que o envio está ligado; em Matrizes que há uma matriz ativa com destinatário habilitado.

**Esperado:** cabeçalho com `pesos v2.0.0`; nenhuma chave crua (`jobRuns`, `dimension.SCAN`) na tela.

### TM-CONS-01 — Varredura: SCAN vira execução, tempo e eventos

**Papel:** Admin. **Espera:** 5 a 60 s depois do job fechar.

1. Provocar um SCAN: criar uma **fonte nova** apontando para a mesma destination saudável (a criação enfileira um SCAN imediato — `srv/service.js`, hook `after CREATE Sources`), ou baixar a cadência para 10 min e esperar o ciclo.
2. Em Execuções, esperar o job SCAN fechar `COMPLETED`; anotar a duração.
3. Recarregar os contadores.

**Esperado:** `jobRuns/SCAN` +1; `jobMillis/SCAN` + duração em ms; `ingestedEvents` + eventos **novos** (zero é válido numa fonte recém-varrida). Na conta: "Execuções de job · Varredura", regra "1 cr por execução", +1 unidade.

### TM-CONS-02 — Extração: EXPORT vale 5 créditos e declara bytes

**Papel:** Admin. **Espera:** 10 a 90 s.

1. Operações → Extrações → *Nova extração de evidência*; período com eventos (ex.: últimos 7 dias); matriz opcional.
2. Acompanhar até `COMPLETED`; abrir os artefatos e anotar os tamanhos.
3. Recarregar os contadores.

**Esperado:** `jobRuns/EXPORT` +1 (na conta: "5 cr por execução", +5 créditos); `storageBytes` + soma dos artefatos. Pedido recusado (409 outra extração da mesma fonte, 429 cota diária, 400 janela) **não apura nada** — [04 §7](../api/04_Extracao_e_Evidencia.md).

### TM-CONS-03 — Resumo: DIGEST incluído, e-mail entregue cobrado

**Papel:** Admin. **Espera:** até 10 min (tick) + cadência da matriz.

1. Garantir achado `NEW` numa matriz ativa com o seu e-mail como destinatário habilitado.
2. Opcional: cadência do resumo da matriz em 15 min.
3. Esperar o job DIGEST fechar `COMPLETED`; conferir o e-mail e o "Último resumo" em Configurações de Notificação.
4. Recarregar os contadores.

**Esperado:** `notificationsSent` + e-mails **entregues** (um por matriz com achado; só `SENT`/`ACCEPTED_NO_ID` contam — [03 §3](../api/03_Classificacao_e_Notificacao.md)). No painel Incluído: "Execuções de job · Digest de notificação" +1, regra "incluído na assinatura". Matriz sem destinatário não envia e não conta.

### TM-CONS-04 — Copiloto: tokens de IA

**Papel:** Viewer com escopo de IA. **Espera:** 5 s depois da resposta.

1. No Copiloto, perguntar algo sobre os achados. Esperar a resposta completa.
2. Recarregar os contadores.

**Esperado:** `aiTokens` + soma dos tokens de todas as gerações do turno (o 1º turno pode ter até quatro chamadas). Na conta: grupo **IA**, "1 cr a cada 1000 tokens"; a decomposição do cabeçalho separa Plataforma de IA. Chamada que falhou não conta.

### TM-CONS-05 — Auditoria: parâmetro alterado gera registro

**Papel:** TenantAdmin. **Espera:** 5 s.

1. Administração → *Configurar parâmetros*: alterar o teto mensal de crédito ou o teto de tokens de IA (os dois únicos knobs graváveis pela tela).
2. Recarregar os contadores.

**Esperado:** `auditRecords` +1 (uma requisição, um `ConfigurationModified`). Escrita recusada (400 fora da faixa, 403 chave não gravável) **não conta**: a auditoria é outboxed e só flusha depois do commit.

### TM-CONS-06 — Políticas e ocupação: o custo de servir aparece e não cobra

**Papel:** Viewer. **Espera:** 10 min; ocupação, 1 dia.

1. Na conta, abrir o painel **Incluído na assinatura** (título recolhido abaixo da tabela cobrada; clicar para expandir). Anotar "Execuções de política" de `digest-schedule`, `credit-watch`, `scan-recovery`, `usage-sampler` e as demais.
2. Esperar 10 min; recarregar; abrir o painel de novo.
3. No dia seguinte, conferir `recordDays/<entidade>` nos contadores.

**Esperado:** cada política +1 execução por tick, créditos 0, regra "incluído na assinatura"; "Consumo do mês" não muda por causa delas. `recordDays` ganha **uma** amostra por entidade por dia; duas no mesmo dia é defeito (`UsageSamples.day` UNIQUE).

### TM-CONS-07 — Push: entrega por webhook, e o replay não conta

**Papel:** Admin, por API (não há tela para fonte push — `DT-CTX-PUSH-SOURCE-UI-01`). **Espera:** 5 a 30 s.

1. `POST /odata/v4/main/Sources` com `connectorType: 'S4_EVENTS'`, sem destination.
2. `regeneratePushCredential(source)`; guardar o segredo (aparece uma vez).
3. Entregar um CloudEvent no webhook do `mav-ctx-srv` (contrato em [02 §8.1](../api/02_Ingestao_e_Fontes.md)):

```http
POST /ingest/em/customer-consumer-subaccount/<ID da fonte>
Authorization: Bearer <segredo>
Content-Type: application/cloudevents+json

{ "specversion": "1.0", "id": "teste-001", "source": "/s4/teste",
  "type": "sap.s4.beh.businesspartner.v1.BusinessPartner.Created.v1",
  "data": { "BusinessPartner": "1000001" } }
```

4. Resposta `202 {accepted: 1, job}`; esperar o job INGEST fechar `COMPLETED`.
5. Repetir **exatamente o mesmo** POST (mesmo `id`) — é o replay do broker.
6. Recarregar os contadores.

**Esperado:** `channelCalls/PUSH` +2, `jobRuns/INGEST` +2 (ambos no painel Incluído), `ingestedEvents` **+1** (o replay caiu na UNIQUE de `Events`). Instrumento versionado que faz exatamente esta cadeia dentro do droplet: `scripts/probe-medicao-runtime.js`.

### TM-CONS-08 — A conta fecha à mão

**Papel:** Viewer. **Espera:** nenhuma.

1. Contadores do JSON e tabela cobrada lado a lado. A tabela é **acumulada desde o início da assinatura**: cada linha soma todos os períodos.
2. Por linha: unidades = soma do contador daquela (métrica, dimensão); créditos = unidades ÷ lote × peso, conforme a coluna Regra.
3. Débito por período = soma exata das linhas do período, arredondada **uma vez**; "Em débito" soma os períodos arredondados menos as concessões.
4. Toda métrica presente nos contadores está na tabela cobrada **ou** no painel Incluído.

**Esperado:** unidades batem uma a uma; "Consumo do mês" = arredondamento da soma exata do mês; nenhum contador sem linha. Contador sem linha ⇒ WARN `[credit] métrica '…' sem peso` no `srv` e é release quebrada (TC-CRD-10 deveria ter barrado).

### TM-CONS-09 — Plano STANDARD: esgotar espaça a varredura, nunca para

**Papel:** TenantAdmin + operador no provider. **Espera:** até 20 min (2 ticks).

1. Operador: tenant em `STANDARD` (`UPDATE … PLAN`, runbook §5.6); esperar 60 s. A conta passa a mostrar saldo.
2. Operador: concessão pequena em `CreditGrants` (runbook §5.7), ou nenhuma — sem concessão, tudo fica "Em débito".
3. TenantAdmin: teto mensal de crédito **abaixo** do "Consumo do mês" atual — simula o esgotamento sem gastar.
4. Esperar até 2 ticks; recarregar a conta.
5. Em Fontes e grupos, olhar a próxima varredura agendada da fonte saudável; em Execuções, ver o SCAN seguinte nascer.

**Esperado:** faixa "Crédito esgotado: a cadência de varredura está temporariamente reduzida (fator 4). A coleta e a notificação não param."; status `Esgotado`; a próxima varredura agendada com `scanEveryMinutes × 4` (120 → 480 min). Push, resumo, extração e retenção continuam. Subir o teto (ou conceder) volta o fator a 1 no tick seguinte, sem reiniciar nada. **Qualquer coisa que pare é defeito grave** (teste proibitivo TC-CRD-9 na suíte).

### TM-CONS-10 — Controles negativos: o que não pode contar

**Papel:** Admin. **Espera:** nenhuma.

1. Navegar e recarregar os apps várias vezes → `channelCalls/API` não muda (humano na tela não é cliente técnico).
2. Fontes com segredo errado geram SCAN `FAILED` a cada ciclo → `jobRuns/SCAN` não sobe por elas (conferir em Execuções qual fonte falhou).
3. Extração com período inválido (fim antes do início) → 400, e `jobRuns/EXPORT` não muda.
4. Replay do TM-CONS-07 e sobreposição de janelas entre varreduras → `ingestedEvents` não muda.
5. Segunda amostra do dia → `recordDays` não sobe duas vezes para a mesma entidade.

**Esperado:** nenhum dos cinco contadores mexe. Movimento aqui é defeito de apuração: reportar com contador, horário e ação.

### TM-CONS-11 — Plano FREE: cota, piso e conta por cota

**Papel:** Admin + operador no provider. **Espera:** 60 s depois da troca de plano.

1. Operador: tenant em `FREE` (`UPDATE … PLAN = 'FREE'`); esperar 60 s.
2. Abrir a conta.
3. Em Fontes e grupos, tentar criar uma **segunda** fonte habilitada.
4. Numa fonte existente, tentar cadência de **30 min**.
5. Provocar consumo (TM-CONS-01 ou TM-CONS-04) e recarregar a conta e os contadores.
6. Operador: voltar o tenant para `STANDARD` ao final.

**Esperado:** (2) a conta diz **"Plano por cota"**, sem saldo nem projeção; as linhas cobradas e o painel Incluído continuam presentes, por transparência ([06 §3](../api/06_Credito_e_Consumo.md), `mode: QUOTA`). (3) `409 tier_limit_exceeded` nomeando plano e limite (`MAX_SOURCES` = 1 no `FREE`); nada é gravado. (4) recusa: piso efetivo `max(10, 60)` = 60 min ([02 §10](../api/02_Ingestao_e_Fontes.md)). (5) os contadores mexem **igual** ao `STANDARD` — o consumo é medido em qualquer tier — e **nenhuma faixa de crédito** aparece: no `FREE` não há degradação, a cota é o limite. Ao voltar para `STANDARD`, saldo/débito reaparecem com os mesmos contadores.

## 4. Testes gerais do produto

Cada teste nomeia o comportamento observável e o documento onde o contrato vive. Onde o contrato ainda não tem tela, o teste é por API.

### 4.1 Onboarding e fontes

| ID | Papel | Passos | Esperado | Contrato |
|---|---|---|---|---|
| TM-ONB-01 | Admin | Primeiros passos, do zero: escolher destination, destinatário, cadência, área; concluir | Fonte criada, matriz da área **ativa** com destinatário, SCAN imediato em Execuções, primeiro resumo em minutos | [05 §3–4](../api/05_Autorizacao_e_Onboarding.md) |
| TM-ONB-02 | Admin | Repetir o assistente com a fonte já conectada | O passo Fonte reconhece a conexão e avança sem criar fonte nova (contagem de fontes inalterada) | idem |
| TM-ONB-03 | Admin | Verificar destination com segredo errado pelo botão de teste | `ok:false`, `stage: CREDENTIAL`, mensagem traduzida dizendo o que conferir; a fonte saudável devolve `ok:true` | [05 §4](../api/05_Autorizacao_e_Onboarding.md) |
| TM-SRC-01 | Admin | Cadência de 5 min numa fonte | Recusa: piso do produto 10 min (o tier pode subir o piso, nunca baixar) | [02 §10](../api/02_Ingestao_e_Fontes.md) |
| TM-SRC-02 | Admin | Desabilitar a fonte saudável; esperar um ciclo; reabilitar | Sem SCAN novo enquanto desabilitada; a cadeia volta pelo `scan-recovery` em ≤ 10 min | [02 §2](../api/02_Ingestao_e_Fontes.md) |
| TM-SRC-03 | Admin | Excluir um sistema que tem fontes | 409 com a moldura traduzida nomeando os dependentes; nada apagado | [02 §7.1](../api/02_Ingestao_e_Fontes.md) |

### 4.2 Regras e matrizes

| ID | Papel | Passos | Esperado | Contrato |
|---|---|---|---|---|
| TM-RUL-01 | Admin | Instalar um pack de área; abrir a matriz gerenciada | Matriz criada **inativa**, publicada na v1; nenhuma detecção até `setMatrixActive` | [03 §6.1](../api/03_Classificacao_e_Notificacao.md) |
| TM-RUL-02 | Admin | Instalar um pack descontinuado (`btp-audit-baseline`) | `409 content_pack_deprecated` com os ids de área na mensagem; nada criado | idem |
| TM-RUL-03 | Admin | Editar conteúdo de regra `origin: PACK` | `403 rule_pack_content_immutable`; `enabled`/`notify`/`cooldown` continuam editáveis | [03 §6](../api/03_Classificacao_e_Notificacao.md) |
| TM-RUL-04 | Admin | Copiar regra ou matriz gerenciada | Cópia `origin: USER`, inativa/inerte, editável, sem sync | idem |
| TM-RUL-05 | Admin | Editar e publicar uma regra vinculada a matriz ativa, sem republicar a matriz | Achados seguintes ainda usam o snapshot antigo da matriz; após `publishMatrix`, o novo | [03 §1](../api/03_Classificacao_e_Notificacao.md) |
| TM-RUL-06 | Admin | Desativar a matriz; esperar um SCAN com evento que casaria | Nenhum achado novo daquela matriz; reativar volta a detectar sem republicar | idem |
| TM-RUL-07 | Admin | Simular uma regra (`dryRun`) com amostra colada e `explain` | Resposta nó a nó com `present`/`result`; distingue atributo ausente de não casado | [01](../api/01_Motor_de_Regras.md) |
| TM-RUL-08 | Admin | Reverter uma regra para versão anterior | Versão nova publicada com nota de proveniência; histórico intacto | [01](../api/01_Motor_de_Regras.md) |

### 4.3 Operações: achados, notificações, extrações

| ID | Papel | Passos | Esperado | Contrato |
|---|---|---|---|---|
| TM-OPS-01 | Viewer | Abrir Execuções, Achados, Notificações, Extrações; navegar até um item e voltar | Listas abrem, a seta volta para a lista da mesma família, link direto funciona | — |
| TM-OPS-02 | Viewer | Acompanhar um achado do `NEW` ao `NOTIFIED` após o digest | Estado muda; a notificação lista o achado; `deliveryId` preenchido em `SENT` | [03 §3](../api/03_Classificacao_e_Notificacao.md) |
| TM-OPS-03 | Admin | Pedir duas extrações da mesma fonte em sequência | A segunda recebe 409 enquanto a primeira está `QUEUED`/`RUNNING` | [04 §7](../api/04_Extracao_e_Evidencia.md) |
| TM-OPS-04 | Admin | Baixar planilha e NDJSON de extração `COMPLETED` | URL assinada com validade; o GET vai direto ao bucket; emissão registrada em `ObjectAccessLog` | [04 §8](../api/04_Extracao_e_Evidencia.md) |
| TM-OPS-05 | Admin | Pedir download de extração ainda `QUEUED` | 404 `artifact_not_available` com o status da extração | idem |
| TM-OPS-06 | Admin | Extração com filtro de matriz sem achado na janela | `COMPLETED` com 0 eventos nos dois artefatos (evidência é da matriz, não da varredura) | [04 §7](../api/04_Extracao_e_Evidencia.md) |

### 4.4 Notificação

| ID | Papel | Passos | Esperado | Contrato |
|---|---|---|---|---|
| TM-NOT-01 | TenantAdmin | Desligar o envio de resumos; esperar um SCAN com achado | Achados continuam sendo gravados (`NEW`); nenhum e-mail; tela mostra "Desligado" com quem e quando | [03 §5](../api/03_Classificacao_e_Notificacao.md) |
| TM-NOT-02 | Admin | Matriz ativa **sem** destinatário habilitado, com achado | Nenhum envio; achados voltam a `NEW`; aviso no log do worker; as demais matrizes seguem | [03 §4](../api/03_Classificacao_e_Notificacao.md) |
| TM-NOT-03 | TenantAdmin | Subir template `CUSTOM` inválido e escolher modo `CUSTOM` | O envio cai para `MANAGED`, sem falhar | [03 §5](../api/03_Classificacao_e_Notificacao.md) |
| TM-NOT-04 | Admin | Duas matrizes com achados no mesmo ciclo | Um e-mail **por matriz**, cada um para a lista daquela matriz, assunto com o nome da matriz | [03 §4](../api/03_Classificacao_e_Notificacao.md) |

### 4.5 Copiloto

| ID | Papel | Passos | Esperado | Contrato |
|---|---|---|---|---|
| TM-AI-01 | Viewer + IA | Perguntar sobre achados de uma matriz | Resposta cita achados reais do tenant; `aiTokens` sobe (TM-CONS-04) | [07](../api/07_IA_Copiloto.md) |
| TM-AI-02 | TenantAdmin | Teto de tokens de IA abaixo do consumido; novo turno | `429 ai_budget_exhausted` **antes** de qualquer chamada; detecção, coleta e notificação intactas | [06 §1](../api/06_Credito_e_Consumo.md) |
| TM-AI-03 | Viewer + IA | Pedir ao copiloto uma ação em sistema conectado | Recusa: a IA não age em sistema observado (Plano B) | [ADR-0010](../architecture/adr/ADR-0010-fronteira-de-acao-da-ia.md) |

### 4.6 Administração e autorização

| ID | Papel | Passos | Esperado | Contrato |
|---|---|---|---|---|
| TM-ADM-01 | TenantAdmin | Teto mensal de crédito fora da faixa | `400 setting_out_of_range` com a faixa na mensagem | [06](../api/06_Credito_e_Consumo.md), `requests/credito.http` |
| TM-ADM-02 | Admin (sem TenantAdmin) | Tentar gravar um parâmetro | 403 | [05 §1.1](../api/05_Autorizacao_e_Onboarding.md) |
| TM-AUT-01 | Viewer | `POST` em `Sources` (ou botão de criar, se visível) | 403; o botão escondido na UI é cosmético, a barreira é do backend | [05 §1](../api/05_Autorizacao_e_Onboarding.md) |
| TM-AUT-02 | Admin | `PATCH` em entidade `@readonly` (`Findings`, `Extractions`) | **405**, não 403 | [05 §1.2](../api/05_Autorizacao_e_Onboarding.md) |
| TM-AUT-03 | usuário com Work Zone e sem papel do produto | Abrir `ctx-rules` e `ctx-runs` | 403 nas leituras, diálogo "Sem permissão", sem "Sessão expirada" (pendência `DT-CTX-WZ-403-SEM-PAPEL-01`) | [05 §1](../api/05_Autorizacao_e_Onboarding.md) |

**Isolamento por tenant** não tem teste manual: é provado pela suíte (TC-CTX-4 containers, TC-CTX-16 bucket) e a arquitetura não oferece caminho de leitura cruzada para exercitar — [OVERVIEW §4](../architecture/OVERVIEW.md).

## 5. Registro de execução

| Data | Teste | Executor | Resultado | Evidência |
|---|---|---|---|---|
| 2026-09-19 | TM-CONS-01, 03 (parcial), 07, 08 (elos 1–5 por sonda) | sonda `scripts/probe-medicao-runtime.js` no droplet | ✅ | `docs/work/anexos/PLAN_CTX_MEDICAO_TRANSVERSAL/final-cadeia.txt` |
| 2026-09-21 | TM-CONS-00 (tela: `pesos v2.0.0`, coluna Regra, painel Incluído, sem chave crua) | operador | ✅ | confirmação visual; fechou `DT-VALIDATION-RUNTIME-PENDING-16` (RESOLVIDA §57) |
| 2026-09-23 | TM-CONS-08 (conta à mão, 22 linhas cobradas + 25 incluídas; consumo do mês 357 = round(356,64); em débito 436 = 79 + 357) | operador + revisão | ✅ | JSON dos contadores e captura da conta. Achados cosméticos: "Plataforma 233,78" soma linhas já arredondadas (exato 233,79); três linhas zeradas sem dimensão (`channelCalls`, `jobMillis`, `recordDays` padrão) aparecem na tabela cobrada |
| 2026-09-23 | TM-CONS-01, 02, 03, 04, 05, 06 (varredura, extração, resumo, copiloto, auditoria, políticas) | operador | ✅ | atestado do operador em 2026-09-23; contadores do mês na captura da conta: 113 SCAN, 3 EXPORT, 48 DIGEST/48 mensagens, 201.459 tokens, 7 registros de auditoria, 267 execuções por política |
| 2026-09-23 | TM-CONS-09 (plano STANDARD esgotado: faixa "Crédito esgotado … fator 4", status Esgotado, teto 200 < consumo 357) | operador | ✅ | captura da conta; atestado do operador em 2026-09-23 |
| — | TM-CONS-07 (push por API), TM-CONS-10 (controles negativos), TM-CONS-11 (plano FREE) · §4 | — | não executado | — |

## 6. Manutenção

- Teste novo entra na seção do seu domínio com ID sequencial; resultado vai na §5, nunca no corpo do teste.
- Quando um contrato muda (doc de `docs/api/`, ADR), o teste que o cita é revisado no mesmo ato.
- Teste que passa a ser coberto por sonda versionada (`scripts/probe-*.js`) ganha a referência ao instrumento e continua aqui, porque a porta 3 de tela não é substituível por sonda.
