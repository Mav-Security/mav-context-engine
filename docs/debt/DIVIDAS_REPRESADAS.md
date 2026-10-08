# Dívidas Represadas — trabalho deliberadamente adiado por gatilho externo

Recorte das DTs cuja execução hoje seria prematura ou impossível, cada uma com a condição de disparo conferível que a destrava.

> **Isto NÃO é backlog.** Nada aqui deve ser "pego para fazer". Cada entrada é uma DT **real e aberta** cuja execução depende de uma condição do mundo (escala, carga, GA, piloto, demanda de cliente, versão de terceiro) que ainda não aconteceu. A única ação correta sobre este arquivo é **conferir os gatilhos periodicamente** — e, quando um disparar, mover a DT de volta para [`DIVIDAS_PENDENTES.md`](./DIVIDAS_PENDENTES.md).

**Registro canônico:** cada DT daqui continua existindo em [`DIVIDA_TECNICA_CONSOLIDADA.md`](./DIVIDA_TECNICA_CONSOLIDADA.md), marcada `[⏸️ represada]`. Este arquivo é um **recorte por gatilho**, não uma segunda fonte de verdade. Regras completas: [`../process/DT_GUIDE.md`](../process/DT_GUIDE.md) (gatilhos conferíveis na §5).

**Como usar este arquivo:**

1. **Cadência:** conferir os gatilhos na virada de marcos (fim de ciclo longo, pré-deploy grande, decisão de release) — não a cada semana. Gatilho que o sistema produz sozinho precisa de **data de reconferência**, não de espera passiva.
2. **Ao registrar:** todo gatilho precisa ser **conferível** — uma query, um número medível ou um evento datado. Se o número veio da própria DT, marque **VERIFICÁVEL**; se foi derivado do texto, marque **(limiar proposto)**.
3. **Quando um gatilho disparar:** mover a linha para `DIVIDAS_PENDENTES.md` na faixa de severidade correta e remover o marcador `[⏸️ represada]` da CONSOLIDADA. **Não** apagar daqui sem registrar lá.
4. **Conforme o volume crescer:** agrupar as entradas por classe de gatilho (volume/escala, carga de infra, demanda de cliente, dependência de terceiro, regra de N consumidores, maturação em runtime) e manter no topo um **painel de conferência** com as queries/comandos que destravam a maioria.

---

## Registro — 5 DTs

| DT | Sev | Área | § origem | Condição de disparo |
|---|---|---|---|---|
| DT-CTX-EM-CONTRACT-01 | Média | Ingestão / Porta push | [CONSOLIDADA §11](DIVIDA_TECNICA_CONSOLIDADA.md#11--porta-push-event-mesh-prompt_ctx_ingestao_s4_push) | **VERIFICÁVEL** *(represada 2026-08-19 — a conexão S/4HANA do assinante não está ativa, declaração do operador)*: `cf services \| grep enterprise-messaging` listar instância na subaccount do assinante **E** existir emissor apto (S/4 com event enablement ou equivalente de teste conectado ao broker). Ao disparar: medir handshake, header de credencial, modo de lote e política de reentrega (ETAPA 0.0 do [PROMPT_CTX_INGESTAO_S4_PUSH](../work/PROMPT_CTX_INGESTAO_S4_PUSH.md)) e ajustar os 3 pontos `MEDIR:` de `srv/connectors/push.js`. Todo o resto da porta push está entregue e provado no DEV (RESOLVIDA §16) — só o contrato de transporte espera o broker |
| DT-CTX-PURGE-QUEUE-01 | Média | Sidecar/jobs | [CONSOLIDADA §2](DIVIDA_TECNICA_CONSOLIDADA.md#2--f1--saas-multitenant-prompt_ctx_saas_mtxs) | **VERIFICÁVEL** *(reescrito 2026-08-08 — o glob antigo `PROMPT_CTX_FILA*` nunca casaria)*: existir mecânica de fila aplicável a operação de **provider** — `grep -rn "job-queue" mtx/sidecar/` → ≥1 hit, ou decisão registrada de criar fila de provider. **Conferido na F3: não dispara** — a fila entregue é por tenant; o purge é do provider. **Reconferido na F4 (2026-08-08): 0 hits — não dispara** (a F4 não tocou o sidecar). **Reconferido na entrega da retenção (2026-08-14): `grep -rn "job-queue" mtx/sidecar/` → 0 hits — não dispara.** A fila continua sendo POR TENANT; o expurgo entregue naquela frente é job de tenant, e nada de fila foi criado para operação de provider |
| DT-CTX-AI-TITULO-LATENCIA-AB-01 | Baixa | IA / UX | [CONSOLIDADA §23](DIVIDA_TECNICA_CONSOLIDADA.md#23--revisão-de-arquitetura-do-copiloto-prompt_ctx_copilot_escopo_e_navegacao) | **Evento datado** *(represada 2026-09-10 — decisão do operador: o teste tem esforço alto e seria refeito no fim do desenvolvimento)*: abertura do [gate final e handoff](../ROTEIRO_IMPLEMENTACAO.md#7-gate-final-e-handoff) do ROTEIRO (§7). Ao disparar: A/B com `AI_CHAT_TITLE_GENERATED` ligado e desligado, pelo menos cinco perguntas de cada lado, comparação por milissegundos por token de saída. Hoje o proxy por vista reprovou a conversa bifurcada (8.075 ms com 304 tokens de saída) e o controle natural, com título e sem bifurcação, ficou dentro da faixa (4.258 ms) |
| DT-CTX-AI-STREAMING-01 | Média | IA / UX | [CONSOLIDADA §20](DIVIDA_TECNICA_CONSOLIDADA.md#20--copiloto-conversacional-prompt_ctx_ia_conversa) | **VERIFICÁVEL** *(represada 2026-10-07; o limiar é o da própria DT)*: reclamação de latência registrada, **ou** `SELECT AVG(DURATIONMS) FROM "<schema>".MAV_CONTEXT_AITRACES WHERE OPERATION = 'copilot.chat' AND CREATEDAT >= ADD_DAYS(CURRENT_DATE, -30)` acima de 8000 no container do tenant (receita de acesso no RUNBOOK_IA_COPILOTO §2.2). Reconferir na abertura do [gate final e handoff](../ROTEIRO_IMPLEMENTACAO.md#7-gate-final-e-handoff) do ROTEIRO (§7). Ao disparar: rota de streaming ao lado da action, como o corpo da DT descreve |
| DT-CTX-IA-RG-SEM-ROTULO-DE-GROUNDING-01 | Baixa | IA / grounding | [CONSOLIDADA §40](DIVIDA_TECNICA_CONSOLIDADA.md#40--organização-do-módulo-de-ia-plan_ctx_ia_organizacao_do_modulo) | **Evento datado** *(represada 2026-10-07)*: primeiro contrato de AI Core do assinante (BYO) **ou** decisão registrada de coleção de grounding por tenant. Ao disparar: rotular o RG na criação (`ensureResourceGroup` e `mtx/sidecar/lib/ai-rg.js`) e contar com a janela de onboarding de horas |
---

## O que este arquivo NÃO cobre

- **DTs bloqueadas por decisão** (o fix é conhecido, falta alguém escolher) → seção 2 de [`DIVIDAS_PENDENTES.md`](./DIVIDAS_PENDENTES.md), marcadas `⛔`. Elas destravam com uma conversa, não com um evento do mundo.
- **DTs acionáveis** → seção 1 de [`DIVIDAS_PENDENTES.md`](./DIVIDAS_PENDENTES.md).
- **DTs resolvidas** → [`../work/done/DIVIDA_TECNICA_RESOLVIDA.md`](../work/done/DIVIDA_TECNICA_RESOLVIDA.md).

> **Nota de honestidade editorial.** Represar não é resolver: separar estas entradas tira ruído da leitura de quem chega, **sem** transformar dívida em vitória — cada uma continua aberta e íntegra na CONSOLIDADA.
