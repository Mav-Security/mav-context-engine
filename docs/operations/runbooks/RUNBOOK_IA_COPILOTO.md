# Copiloto e camada de IA — Runbook

Como reconhecer, diagnosticar e corrigir os problemas recorrentes da camada de IA — teto de consumo, filtro de conteúdo, janela de onboarding do grounding, ação pendente no AI Core, latência, conversas órfãs, deployment indisponível e capacidade desligada —, com os comandos que rodam de dentro do droplet e no container do tenant, o ato de desligar uma capacidade e o pedido de eliminação do titular.

**Componente:** camada de IA — `srv/lib/ai/`, serviço `/ai` (`AiAssistService`), SAP AI Core pela destination `mav-ctx-aicore`
**Severidade típica:** média
**Última revisão:** 2026-10-08

Como a camada funciona está na [camada-de-ia.md](../../architecture/camada-de-ia.md); o contrato servido, no [07_IA_Copiloto.md](../../api/07_IA_Copiloto.md); o comportamento funcional, no [07_Motor_de_IA_Embarcado.md](../../features/07_Motor_de_IA_Embarcado.md); a ativação do ambiente, no [GUIDE de ativação](../GUIDE_ATIVACAO_AI_CORE.md).

## 1. Sintoma

| Sintoma | Primeiro olhar | Onde seguir |
|---|---|---|
| Chat, explicação ou narrativa devolvem `ai_budget_exhausted` (429) | O teto mensal do tenant (`AI_MONTHLY_TOKEN_CAP`) contra a soma do mês em `AiConsumptionCounters` | §2.2 consulta 2 · §3.1 |
| Resposta com `outcome: FILTERED` | Não é erro: o content filter do Orchestration recusou a entrada ou a saída; o trace guarda `code` e `message` | §2.2 consulta 1 · §3.2 |
| Narrativa com `grounded: false` | Janela de onboarding de grounding do resource group (500/503 por horas) ou coleção inexistente (400) | §2.1 · §3.3 |
| `409 Conflicting ongoing action` ao tocar um resource group | Ação administrativa pendente no AI Core | §2.4 · §3.4 |
| Turno de conversa acima de 8 s | `AiTraces.durationMs`; o 1º turno paga até quatro gerações | §2.2 consulta 1 · §3.5 |
| `500` no chat ao reenviar o mesmo `clientTurnId` | Mensagens e traces órfãos de conversa apagada | §2.2 consulta 3 · §3.6 |
| `ai_call_failed` sem outro sinal | Deployment do Orchestration indisponível ou recriado pela SAP; log do serviço; a linha `FAILED` mais recente, com o `requestId` do provedor em `GENERATIONS` | §2.1 passo 2 · §2.2 consulta 1 · §3.7 |
| Explicação, conversa ou narrativa devolvem `503 ai_capability_disabled` | A capacidade está desligada por `AI_DISABLED_CAPABILITIES` (`cf env mav-ctx-srv`); um ID que não é de ficha desliga todas e loga as conhecidas | §3.8 |
| Tela do copiloto em branco com `$metadata` 200 | HANA free parada | [RUNBOOK_DEV_HANA_FREE](RUNBOOK_DEV_HANA_FREE.md) §2 |

## 2. Diagnóstico

### 2.1 De dentro do droplet — o único lugar com a destination resolvida

Pré-requisito: `cf target` no espaço do DEV (org `MAV-context-engine-cf-dev`, space `mav-context-engine-dev`). Todo comando abaixo é somente leitura e não gera custo de IA.

**Passo 1 — a destination resolve.**

```bash
cf ssh mav-ctx-srv -c "cd /home/vcap/app && /home/vcap/deps/0/node/bin/node -e 'require(\"/home/vcap/app/srv/lib/destinations.js\").resolveChannelDestination(\"mav-ctx-aicore\").then(d => console.log(\"host=\" + new URL(d.url).host)).catch(e => { console.error(\"ERRO \" + e.message); process.exit(1); })'"
```

- Saudável: `host=api.ai.prod.us-east-1.aws.ml.hana.ondemand.com`, exit 0.
- Destination ausente ou credencial vencida: `ERRO …`, exit 1 — conferir a destination `mav-ctx-aicore` no cockpit do provider ([GUIDE de ativação](../GUIDE_ATIVACAO_AI_CORE.md) §3).

**Passo 2 — o Orchestration está de pé.**

```bash
cf ssh mav-ctx-srv -c "cd /home/vcap/app && /home/vcap/deps/0/node/bin/node -e 'const { resolveChannelDestination } = require(\"/home/vcap/app/srv/lib/destinations.js\"); const { executeHttpRequest } = require(\"/home/vcap/app/node_modules/@sap-cloud-sdk/http-client\"); resolveChannelDestination(\"mav-ctx-aicore\").then(d => executeHttpRequest(d, { method: \"get\", url: \"/v2/lm/deployments?scenarioId=orchestration\", headers: { \"AI-Resource-Group\": \"default\" } }, { fetchCsrfToken: false })).then(r => console.log(\"orchestration=\" + r.data.resources.map(x => x.status).join(\",\"))).catch(e => { console.error(\"ERRO \" + e.message); process.exit(1); })'"
```

- Saudável: `orchestration=RUNNING`.
- Vazio, `PENDING` ou `DEAD`: o deployment gerido pela SAP está fora — §3.7.

**Para sondas maiores** (completion de teste, Vector API, coleção do acervo): script descartável no scratchpad da sessão, nunca no repositório, levado por stdin e executado com o node do buildpack. A sonda resolve a destination como no passo 1 e chama com `require('/home/vcap/app/node_modules/@sap-cloud-sdk/http-client').executeHttpRequest(dest, cfg, { fetchCsrfToken: false })`, **sempre** com o cabeçalho `AI-Resource-Group: default`. Sonda em `/tmp` requer o SDK por caminho absoluto: o `require` resolve pelo diretório do arquivo, não pelo cwd. Credencial nunca vai a arquivo. Requests e responses reais de cada rota estão no [anexo de medição do grounding](../../work/anexos/PLAN_CTX_IA_NARRATIVA/probe-grounding.md).

**O que se sabe sobre `grounded: false`.** Duas causas produzem o sinal. (a) A janela de onboarding de grounding do resource group: depois que o RG recebe o rótulo `ext.ai.sap.com/document-grounding: true`, toda superfície de grounding responde 500 por mais de 45 min e menos de ~18 h (medido 2026-09-25/26), e o status do RG não avisa. (b) Coleção inexistente: a completion com o módulo responde 400 com `location: "Grounding Module"` e o id da coleção na mensagem. O limite de chunks por documento e de documentos por coleção não foi medido; a biblioteca do produto (8 documentos, 76 chunks de até 1.200 caracteres) fica abaixo de qualquer valor razoável.

### 2.2 No container do tenant — o que a geração deixou

Como obter as credenciais do container do tenant e rodar SQL sem `hdbsql` local: [RUNBOOK_DEV_HANA_FREE](RUNBOOK_DEV_HANA_FREE.md) §4. As consultas qualificam a tabela com o schema do container, como as do §5.5 daquele runbook.

```sql
-- 1. Como os últimos textos foram produzidos, e a que custo
SELECT OPERATION, PROMPTID, PROMPTVERSION, MODEL,
       CASE WHEN CACHEKEY <> ID THEN 1 ELSE 0 END AS CACHEAVEL,
       OUTCOME, PLANNEROUTCOME, PROMPTTOKENS, COMPLETIONTOKENS, DURATIONMS, TRUNCATED, GENERATIONS
  FROM "<schema>".MAV_CONTEXT_AITRACES ORDER BY CREATEDAT DESC LIMIT 20;

-- 2. O consumo do mês por operação (a soma das linhas = espelho aiTokens do extrato)
SELECT PERIOD, OPERATION, MODEL, CALLS, TOTALTOKENS
  FROM "<schema>".MAV_CONTEXT_AICONSUMPTIONCOUNTERS WHERE PERIOD = '<AAAA-MM>';

-- 3. Órfãs: mensagens e traces cuja conversa não existe mais (o saudável é 0 e 0)
SELECT COUNT(*) FROM "<schema>".MAV_CONTEXT_AIMESSAGES
 WHERE CONVERSATION_ID NOT IN (SELECT ID FROM "<schema>".MAV_CONTEXT_AICONVERSATIONS);
SELECT COUNT(*) FROM "<schema>".MAV_CONTEXT_AITRACES
 WHERE CONVERSATION_ID NOT IN (SELECT ID FROM "<schema>".MAV_CONTEXT_AICONVERSATIONS);

-- 4. O painel (ai-capabilities §9.1): por operação e desfecho, nos últimos 30 dias
SELECT OPERATION, OUTCOME, COUNT(*) AS LINHAS, ROUND(AVG(DURATIONMS)) AS DURACAO_MEDIA_MS,
       SUM(PROMPTTOKENS) AS PROMPT_TOKENS, SUM(COMPLETIONTOKENS) AS COMPLETION_TOKENS
  FROM "<schema>".MAV_CONTEXT_AITRACES
 WHERE CREATEDAT >= ADD_DAYS(CURRENT_UTCTIMESTAMP, -30)
 GROUP BY OPERATION, OUTCOME ORDER BY OPERATION, OUTCOME;
```

`<schema>` é o `credentials.schema` do binding do container do tenant; `<AAAA-MM>` é o mês UTC. Trace de explicação de achado tem `CONVERSATION_ID` nulo e fica fora da contagem 3, porque `NULL NOT IN (…)` não é verdadeiro.

**Como ler a consulta 1.** `CACHEAVEL` é 1 nas linhas em regime de cache — explicação e narrativa, cuja chave é o hash da evidência com o modelo — e 0 no turno, no preparo de bifurcação e em toda linha `FAILED` ou `UNREADABLE` (o envelope da narrativa ilegível ou cortado no teto), que gravam o próprio `ID` como chave e nunca ocupam o cache. Linha de explicação ou narrativa gravada com uma chave sem o modelo também sai com 1, mas não volta a ser servida: a consulta do cache não a encontra mais. `MODEL` é a identidade `modelo@versão`. `GENERATIONS` lista as chamadas que a linha pagou, uma por chamada, com o par de prompt, o desfecho, os tokens, a duração e o `requestId` do provedor — é por ele que um incidente se cruza com o suporte da SAP.

**Como ler o painel.** A consulta 4 responde quatro das seis medidas do §9.1 da norma: volume (`LINHAS`), latência (`DURACAO_MEDIA_MS`), taxa de erro e de bloqueio (a parte `FAILED` e `FILTERED` do total da operação) e consumo (os tokens somados, contra o teto pela consulta 2). As duas restantes não vêm do registro: intervenção humana não existe numa capacidade informativa, e a qualidade amostrada vem da amostra humana anotada na ficha. A operação pertence à capacidade que a ficha declara na seção 5; a linha do turno (`copilot.chat`) soma o plano, o título e a resposta.

### 2.3 Pela suíte — sem tocar a plataforma

`_setHttp` em `srv/lib/ai/orchestration.js` dubla o transporte; os dublês identificam a operação pelo `max_tokens`. A bateria `T-PARIDADE` (`test/lib/test-ia-conversa.js`) itera as allowlists do planner e do executor — um campo aceito por um e não executado pelo outro reprova sozinho. O E2E real é opt-in:

```bash
AI_E2E=1 AICORE_KEY='<service key em JSON, só em env>' node test/integration/test-ai-e2e.js
```

- Com as envs: exit 0 contra o Orchestration de verdade.
- Sem as envs: exit 42 (SKIP declarado, nunca PASS disfarçado).

### 2.4 Pelo AI Launchpad

A UI de administração ([GUIDE de ativação](../GUIDE_ATIVACAO_AI_CORE.md) §3, Etapa 3) mostra resource groups, deployments e consumo. Uma ação pendente que responde `409 Conflicting ongoing action` aparece lá com o estado da ação.

## 3. Ação

### 3.1 `ai_budget_exhausted`

Detecção, coleta e notificação seguem funcionando; só a IA recusa. O `TenantAdmin` sobe o teto ou o zera (`0` = sem teto) pelo parâmetro `AI_MONTHLY_TOKEN_CAP` na tela de Administração (`setTenantParameter`, [05_Autorizacao_e_Onboarding.md](../../api/05_Autorizacao_e_Onboarding.md) §7). Sem mudança de teto, a IA volta na virada do mês UTC.

### 3.2 `outcome: FILTERED`

Nada a corrigir no produto: o filtro estrito do Orchestration recusou o conteúdo, e a recusa é desfecho registrado, não falha. Ler `code` e `message` no trace (consulta 1) para saber se foi a entrada ou a saída. Reformular a pergunta é o único caminho; o filtro não tem fallback de modelo por decisão ([ADR-0011](../../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md) r.5).

### 3.3 `grounded: false`

- Janela de onboarding: esperar e repetir a narrativa. `ensureRegulatoryLibrary` trata 500 e 503 como janela, com cooldown, e a narrativa sai sem citação normativa enquanto ela durar — o produto antepõe ao resumo a frase do bundle que declara a ausência (`ai_narrative_notice_library_unavailable`), em qualquer idioma.
- Coleção inexistente (400): a garantia da coleção do acervo fica em memória do processo depois da primeira narrativa, e uma coleção apagada por fora não é percebida. Reiniciar o app refaz a garantia na narrativa seguinte (`cf restart mav-ctx-srv`, **interrompe as requisições em curso**).
- Desligar a fundamentação de propósito: `AI_GROUNDING_ENABLED=false` ([ENVIRONMENT_PARAMS.md](../../runtime/ENVIRONMENT_PARAMS.md)).

### 3.4 `409 Conflicting ongoing action`

Não insistir: `PATCH` e `DELETE` sobre um resource group com ação pendente voltam 409 até a ação terminar. Esperar a conclusão e conferir o estado no AI Launchpad (§2.4). Resource group preso em `PROVISIONING` consome cota do teto de 50 resource groups.

### 3.5 Turno lento

Conferir na consulta 1 se a lentidão é do 1º turno (plano, retentativa do plano, título e resposta somam) ou de todos. Desligar o título gerado (`AI_CHAT_TITLE_GENERATED=false`) corta uma geração do 1º turno. A ausência de streaming está registrada como `DT-CTX-AI-STREAMING-01`, represada com gatilho de latência.

### 3.6 Órfãs de conversa

**Ação destrutiva — apaga dado de tenant.** Pré-condições: a contagem 3 do §2.2 devolveu mais que 0, e a medição foi refeita no momento da limpeza; a contagem de antes e a de depois entram no registro da limpeza. As órfãs que o modo `LIMPA` deixou no DEV foram varridas em 2026-10-15 (`DT-CTX-AI-ORFAS-PREEXISTENTES-01`, [RESOLVIDA §77](../../work/done/DIVIDA_TECNICA_RESOLVIDA.md)). Com as arestas de escopo da conversa em `ANULA`, o produto não produz órfã, e uma órfã nova é defeito: investigar a causa antes de limpar. A ordem importa: mensagem antes de trace, porque a mensagem aponta o trace.

```sql
DELETE FROM "<schema>".MAV_CONTEXT_AIMESSAGES
 WHERE CONVERSATION_ID NOT IN (SELECT ID FROM "<schema>".MAV_CONTEXT_AICONVERSATIONS);
DELETE FROM "<schema>".MAV_CONTEXT_AITRACES
 WHERE CONVERSATION_ID NOT IN (SELECT ID FROM "<schema>".MAV_CONTEXT_AICONVERSATIONS);
```

### 3.7 Orchestration indisponível

O produto procura o deployment `RUNNING` a cada 60 s e nunca fixa id: um deployment recriado pela SAP volta sozinho no próximo lookup. Se o passo 2 do §2.1 não mostrar `RUNNING`, conferir no AI Launchpad e no `cf logs mav-ctx-srv --recent`. A detecção não depende da IA, e nada além das superfícies de IA fica fora.

### 3.8 Desligar e religar uma capacidade

O ato de emergência de uma capacidade de IA ([ai-capabilities.md](../../standards/ai-capabilities.md) §8.4): em um passo, por configuração, sem deploy. Os IDs válidos são os das fichas — `EXPLICAR_ACHADO`, `CONVERSA_DE_RECORTE`, `NARRATIVA_DE_EVIDENCIA` —, separados por vírgula; `*` desliga todas.

```bash
cf set-env mav-ctx-srv AI_DISABLED_CAPABILITIES <ID>
cf restart mav-ctx-srv --strategy rolling
```

Religar:

```bash
cf unset-env mav-ctx-srv AI_DISABLED_CAPABILITIES
cf restart mav-ctx-srv --strategy rolling
```

Desligada, a capacidade responde `503 ai_capability_disabled` na entrada dos handlers — antes do cache e do replay de turno, sem chamar o modelo e sem deixar linha —, e as outras seguem respondendo. Ler, renomear e excluir conversas e a ficha técnica não geram e continuam no ar. Um ID que não é de ficha (erro de digitação) **desliga todas** e loga uma vez as conhecidas (`AI_DISABLED_CAPABILITIES cita capacidade desconhecida`): o erro num ato de emergência nunca deixa ligada a capacidade que se quis desligar. O reinício rolling não derruba o app, mas encerra as requisições em curso em cada instância trocada.

### 3.9 Pedido de eliminação do titular

**Ação destrutiva — apaga dado de tenant.** Pré-condições: o pedido de eliminação está registrado pelo operador com o identificador do usuário (o `createdBy`, o mesmo id que a sessão grava) e o tenant; e a contagem abaixo foi medida no momento da execução — o número faz parte do registro do atendimento. A ordem importa: mensagem antes de trace, trace antes de conversa, porque cada `DELETE` encontra vazio o conjunto que o referenciava.

```sql
-- Medição: o que existe do titular
SELECT COUNT(*) FROM "<schema>".MAV_CONTEXT_AICONVERSATIONS WHERE CREATEDBY = '<usuário>';
SELECT COUNT(*) FROM "<schema>".MAV_CONTEXT_AITRACES WHERE CREATEDBY = '<usuário>';

-- 1. As mensagens das conversas dele
DELETE FROM "<schema>".MAV_CONTEXT_AIMESSAGES
 WHERE CONVERSATION_ID IN (SELECT ID FROM "<schema>".MAV_CONTEXT_AICONVERSATIONS WHERE CREATEDBY = '<usuário>');
-- 2. Os traces dessas conversas; todo trace de conversa que ele originou, mesmo órfão
--    (`copilot.*`, gravado antes da coluna `CACHEKEY` ou de conversa já apagada); e as
--    linhas fora do cache que ele originou (a falha de um 1º turno leva o plano dele)
DELETE FROM "<schema>".MAV_CONTEXT_AITRACES
 WHERE CONVERSATION_ID IN (SELECT ID FROM "<schema>".MAV_CONTEXT_AICONVERSATIONS WHERE CREATEDBY = '<usuário>')
    OR (CREATEDBY = '<usuário>' AND (OPERATION LIKE 'copilot.%' OR CACHEKEY = ID));
-- 3. As conversas
DELETE FROM "<schema>".MAV_CONTEXT_AICONVERSATIONS WHERE CREATEDBY = '<usuário>';
-- 4. Explicações e narrativas que ele originou: cache compartilhado do tenant — o autor sai, a linha fica
UPDATE "<schema>".MAV_CONTEXT_AITRACES SET CREATEDBY = 'titular-eliminado' WHERE CREATEDBY = '<usuário>';
-- Conferência: nenhuma linha de conversa ficou anonimizada (o passo 2 as apagou todas)
SELECT COUNT(*) FROM "<schema>".MAV_CONTEXT_AITRACES WHERE CREATEDBY = 'titular-eliminado' AND OPERATION LIKE 'copilot.%';
```

Verificação: as duas contagens da medição, refeitas, devolvem 0, e a conferência do fim também. O marcador é o **mesmo** para todo titular: um marcador por pessoa permitiria reagrupar as linhas dela. As linhas de explicação e narrativa seguem servindo a repetição — a chave do cache não leva o autor — e saem com a retenção, como as outras. O consumo já medido permanece no extrato, que não identifica pessoa.

### 3.10 Voltar o serviço a uma versão anterior ao registro de falha

A versão anterior a 2026-10-08 consulta o cache da explicação sem `CACHEKEY`, e a linha `FAILED` de uma explicação casa os outros campos da consulta: ela seria servida como explicação em cache, sem texto, em todo clique. **Ação destrutiva — apaga registro de geração.** Pré-condição: o deploy da versão anterior está decidido; a contagem abaixo, medida antes, faz parte do registro da ação.

```sql
SELECT COUNT(*) FROM "<schema>".MAV_CONTEXT_AITRACES WHERE OPERATION = 'finding.explain' AND OUTCOME = 'FAILED';
DELETE FROM "<schema>".MAV_CONTEXT_AITRACES WHERE OPERATION = 'finding.explain' AND OUTCOME = 'FAILED';
```

Em cada container de tenant, antes do deploy da versão anterior. A narrativa não precisa do passo: a consulta dela já levava `CACHEKEY`, e a linha de falha grava o próprio `ID` ali.

## 4. Verificação

1. O passo 1 do §2.1 devolve `host=api.ai.prod.us-east-1.aws.ml.hana.ondemand.com`.
2. O passo 2 do §2.1 devolve `orchestration=RUNNING`.
3. A superfície que falhou responde: no copiloto, uma pergunta nova numa conversa nova volta com `outcome: OK`, e a consulta 1 do §2.2 mostra a linha nova com `OUTCOME = 'OK'` e `DURATIONMS` preenchido.
4. Para órfãs: a contagem 3 do §2.2 devolve 0 e 0.

## 5. Causa-raiz e prevenção

- Dívidas do módulo: `grep -n "IA /" docs/debt/DIVIDAS_PENDENTES.md docs/debt/DIVIDAS_REPRESADAS.md`, uma linha por DT, com o detalhe na [CONSOLIDADA](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md). As deste runbook: `DT-CTX-AI-STREAMING-01`, `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01` e `DT-CTX-IA-RG-SEM-ROTULO-DE-GROUNDING-01`.
- Defeito visto em operação vira caso de suíte antes da correção, na ficha da capacidade ([contrato das fichas](../../ai/README.md)); o procedimento de incidente é o de [ai-capabilities.md](../../standards/ai-capabilities.md) §9.3.
- O comportamento medido da plataforma, com datas: [camada-de-ia.md](../../architecture/camada-de-ia.md) §5 e §6.2.
- Armadilhas genéricas de CAP e BTP: [pitfalls.md](../../standards/pitfalls.md).
- Fontes da SAP, lidas como documentação a conferir por medição: [SAP AI Core — SAP Help](https://help.sap.com/docs/sap-ai-core) (Orchestration, Document Grounding, resource groups) e a [AI Core API no Business Accelerator Hub](https://api.sap.com/api/AI_CORE_API). O que elas disserem diferente do medido, é o medido que vale.
