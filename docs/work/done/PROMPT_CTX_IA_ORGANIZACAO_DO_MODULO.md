# PROMPT — Organização do módulo de IA: sedes, catálogo de operações e higiene dos documentos vivos

**Ref:** [PLAN_CTX_IA_ORGANIZACAO_DO_MODULO.md](PLAN_CTX_IA_ORGANIZACAO_DO_MODULO.md) (fonte da verdade das decisões — este PROMPT executa, não re-decide); contrato editorial do documento funcional em [../features/guide.md](../../features/guide.md) §6; do runbook em [../operations/runbooks/README.md](../../operations/runbooks/README.md) §2–§3; do bloco de dívida em [../api/guide.md](../../api/guide.md) §5.10; estados e formatos de dívida em [../process/DT_GUIDE.md](../../process/DT_GUIDE.md) §3–§6.
**Pré-requisito:** IA-F2a integrada (`srv/lib/ai/grounding.js` e `composeNarrative` commitados — conferido na ETAPA 0.1). Nenhum PROMPT anterior desta frente.
**Resultado:** `docs/features/07_Motor_de_IA_Embarcado.md` e `docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md` existem e estão no índice; o `AGENTS.md` roteia a camada de IA; a `camada-de-ia.md` descreve o que é, com o catálogo de operações na §4.2 e sem §6.3, §7 nem procedimento; o `07_IA_Copiloto.md` e os comentários do módulo não narram estado anterior nem citam DT fechada; os registros de dívida fecham em corpo 88 = 79 acionáveis + 4 aguardando decisão + 5 represadas, com `grep -c "IA /"` → 21 na PENDENTES e 3 na REPRESADAS; `npm test` igual à linha de base (`81 suíte(s): 80 pass, 0 fail, 1 skip`).

**Categoria:** SIMPLES — documentação, comentários e registros; nenhum caminho de execução muda. Sem atalho de validação profunda.

## Diretivas de Implementação

1. **Consistência de padrão** — Replicar a forma dos documentos irmãos: runbook no molde de `docs/operations/runbooks/RUNBOOK_FONTE_CF_EVENTS.md`; documento funcional no molde de `docs/features/05_Extracao_de_Evidencia.md`; entrada de dívida no molde do DT_GUIDE §6.
2. **Zero breaking changes** — Nenhum comportamento, contrato, env var ou prompt muda. Dentro de `srv/`, só linhas de comentário.
3. **Leitura antes de escrita** — Ler o trecho alvo no mesmo turno da edição. As linhas citadas foram medidas em 2026-10-07; o arquivo evolui.
4. **Validação de premissas externas** — Todo arquivo, linha, ID de dívida e recurso citado tem a existência conferida na ETAPA 0 antes da primeira edição.
5. **Findings** — Registrar divergências e dívidas ao final de cada etapa na tabela `FINDINGS E DÍVIDA TÉCNICA`.
6. **Premissas de framework** — Nenhuma API de framework nova. A receita do runbook que roda no droplet foi exercitada na derivação (destination resolvida, host `api.ai.prod.us-east-1.aws.ml.hana.ondemand.com`).
7. **Contrato de retorno de lib externa** — Nenhum contrato de lib externa controla fluxo nesta entrega.
8. **Inventário fechado** — Só mudam os trechos listados no PLAN §1.1, §3.3 e §4.4–§4.7. Trecho vencido ou histórico descoberto fora dessa lista vira linha na tabela de findings, nunca edição.
9. **Voz do que é** — Texto novo ou reescrito não usa "antes", "passou a", "deixou de", "agora", "até esta data" nem cita DT fechada (invariantes 12 e 12b do `AGENTS.md`). Datas só para medição de plataforma ou para registro de decisão em entrada de dívida.
10. **Recorte por grep** — Nos dois registros de dívida, o texto `IA /` aparece só na coluna Área; descrição nova não o contém.

## Protocolo de execução (obrigatório para o agente executor)

Contrato de conduta da execução — lista completa de paradas e formato do relatório em `docs/process/PROMPT_GUIDE.md` §10:

1. **EXECUTE AS ETAPAS EM SEQUÊNCIA** — validação verde da ETAPA N autoriza a N+1 automaticamente; não peça permissão para continuar.
2. **TodoWrite antes da primeira edição** — 1 todo por ETAPA (0 → N+1); `in_progress` ao iniciar, `completed` só com a validação da etapa verde.
3. **Read antes de Edit, no MESMO turno** — sem grounding do turno, não edite.
4. **Ao fechar cada etapa** — rode o bloco `Validação da ETAPA N` e reporte 1-2 linhas com o resultado-chave verbatim (grep/exit code/contagens); falha trivial no escopo da etapa: corrija e re-rode sem consultar.
5. **PARE somente se** (lista fechada, §10.2): grep da ETAPA 0 diverge; âncora `arquivo:linha` inexistente; shape/contrato real difere do assumido; comando de validação falha com erro não trivial; ambiguidade sem caminho conservador claro; seria preciso inventar nome/caminho/shape/valor; finding crítico; dúvida de fronteira.
6. **NÃO pare para**: confirmar etapa verde, anunciar o próximo passo, re-perguntar o que o PLAN/PROMPT já decidem, registrar finding não-crítico (tabela + seguir).
7. **Deploy não é parada, nem no shell** — build, `mbt build`, `cf deploy` e a sonda em navegador são do agente, em ciclo até a ETAPA fechar, última volta contra o deployado. Bloqueio de plataforma → parada do §10.2. Item de juízo do operador ou ambiente indisponível → `DT-VALIDATION-RUNTIME-PENDING-<SUFIXO>-<NN>`, só com esses itens. Git nunca aparece como pendência.
8. **RELATÓRIO FINAL** no formato do §10.4 — linha-resumo, arquivos tocados, tabela de findings preenchida NO arquivo, as 3 portas com evidência real, estado do par; git nunca (operador).

## Contexto

O módulo de IA tem a documentação espalhada por tipo e dois repositórios, sem porta de entrada; parte do backlog vive em prosa; contrato e comentários narram o estado anterior a 2026-09-08; o texto de arquitetura chama de "reservado" o grounding que a narrativa já usa; e as 21 dívidas do módulo têm seis prefixos e vinte áreas. Este PROMPT aplica o desenho do PLAN: dois documentos novos nas pastas por tipo, uma linha de frente, a §4.2 do catálogo de operações, a reescrita na voz do que é e a triagem dos registros. Nenhum código de agência nasce aqui; o deploy não muda, porque comentário não altera o artefato servido.

Ordem das ETAPAs: o runbook nasce antes do documento funcional e da linha de frente, porque os dois linkam para ele; a linha do `AGENTS.md` vem depois dos dois documentos que ela aponta.

---

## ETAPA 0 — Re-validação de premissas (Complexidade: Baixa — bloqueador)

**Arquivos:** somente leitura.

PLAN e PROMPT redigidos em 2026-10-07. Se a execução ocorrer depois de 2026-10-14, re-validar **todos** os greps abaixo e abortar/atualizar em divergência.

### 0.1 Pré-requisito integrado

```bash
git log --oneline -1 -- srv/lib/ai/grounding.js     # um commit, não vazio
git status --short                                   # só docs/INDEX.md, o PLAN e este PROMPT
```

- `srv/lib/ai/grounding.js` sem commit, ou `git status` com arquivo de `srv/`, `db/` ou `docs/debt/` modificado: **ABORTAR** — a base mudou desde a derivação.

### 0.2 Alvos novos ainda inexistentes

- [ ] `ls docs/features/07_Motor_de_IA_Embarcado.md docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md` → os dois inexistentes.
- [ ] `grep -n "Camada de IA" AGENTS.md` → sem saída.
- [ ] `grep -n "^## §40" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → sem saída.
- [ ] `grep -rln "DT-CTX-IA-PORTA-DE-AUDITORIA-01" docs/` → só o PLAN e este PROMPT.

### 0.3 Âncoras do inventário (cada padrão tem de acertar — senão a prova final seria vazia)

- [ ] `grep -n "Enquanto a exceção morava aqui" srv/ai-service.cds docs/api/07_IA_Copiloto.md` → `srv/ai-service.cds:338` e `docs/api/07_IA_Copiloto.md:246`.
- [ ] `grep -n "diretriz do operador" srv/ai-service.cds srv/ai-service.js` → `srv/ai-service.cds:335` e `srv/ai-service.js:754`.
- [ ] `grep -n "Até esta data" srv/ai-service.js` → `:755`; `grep -n "literalmente o que faltou" srv/ai-service.js` → `:1341`; `grep -n "Antes, o handler" srv/lib/ai/orchestration.js` → `:210`.
- [ ] `grep -n "A PORTA DE AUDITORIA, QUANDO O APP NASCER" srv/ai-service.cds` → `:347`; `grep -n "criá-la antes seria publicar" srv/ai-service.cds` → `:370`.
- [ ] `grep -rn "DT-CTX-AI-OPENAPI-META-01\|DT-CTX-AI-TX-ABERTA-01\|DT-CTX-AI-LEITURA-SEM-TETO-01" srv/` → cinco linhas: `srv/ai-service.cds:23`, `srv/ai-service.cds:274`, `srv/ai-service.js:65`, `srv/ai-service.js:1505`, `srv/lib/ai/orchestration.js:213`. As três DTs estão fechadas: `grep -c` de cada ID na RESOLVIDA = **1** hoje e na CONSOLIDADA = **0** hoje.
- [ ] `grep -n "chat-scoped.v1" srv/lib/ai/context-builder-scoped.js srv/lib/ai/analysis-planner.js` → `:63`, `:124`, `:983`, `:1149`, `:1380` e `analysis-planner.js:781`. O call site usa a `v2`: `grep -n "CHAT_PROMPT_VERSION = " srv/ai-service.js` → `:120` com `'v2'`, e a `v2` mantém a regra das notas (`grep -ci "nota" srv/ai/prompts/chat-scoped.v2.md` = **2** hoje).
- [ ] `docs/architecture/camada-de-ia.md`: `grep -n "^### 4.1 As duas\|^### 6.3\|^## 7\. Onde\|^## 8\. Como investigar\|^## 9\. Referências" docs/architecture/camada-de-ia.md` → `:125`, `:188`, `:197`, `:203`, `:245`; `grep -n "Reservado" docs/architecture/camada-de-ia.md` → `:40`, `:50` e `:54`; `grep -n "Seis operações" docs/architecture/camada-de-ia.md` → `:58`; `grep -n "IA-F2 parar" docs/architecture/camada-de-ia.md` → `:70`; `grep -n "filtering? }" docs/architecture/camada-de-ia.md` → `:84`.
- [ ] `docs/api/07_IA_Copiloto.md`: `grep -n "^### 4\.[12] \|^## 13\." docs/api/07_IA_Copiloto.md` → `:250` (4.2), `:265` (4.1), `:426`; `wc -l docs/api/07_IA_Copiloto.md` → 436.
- [ ] Fatos das DTs novas: `grep -n "masking_module_config" srv/lib/ai/orchestration.js` → sem saída; `grep -n "document-grounding" srv/lib/ai/resource-groups.js mtx/sidecar/lib/ai-rg.js` → sem saída.
- [ ] Tetos de saída do registry (para a `camada-de-ia` §2): `grep -n "max_tokens" srv/lib/ai/model-policy.js` → oito valores, 16 · 40 · 200 · 300 · 350 · 500 · 700 · 1200.

### 0.4 Registros de dívida — linha de base

- [ ] `grep -c "^### " docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` = **85** hoje; acionáveis `awk '/^## 1\./{f=1;next} /^## 2\./{f=0} f&&/^\| DT-/{n++} END{print n}' docs/debt/DIVIDAS_PENDENTES.md` = **82**; aguardando decisão = **0**; `grep -c "^| DT-" docs/debt/DIVIDAS_REPRESADAS.md` = **3**. O total declarado na CONSOLIDADA (86 = 83 + 0 + 3) está defasado — é a correção do item (d) da ETAPA 6.
- [ ] `grep -c "IA /" docs/debt/DIVIDAS_PENDENTES.md` = **10** hoje; na REPRESADAS = **1** hoje.
- [ ] As 21 DTs do módulo existem na CONSOLIDADA — cada ID com ao menos uma linha:

  ```bash
  for id in DT-IA-PLANNER-SEM-SAIDA-FORA-DO-ALCANCE-01 DT-IA-F2A-PROMPT-NA-CHAVE-DO-CACHE-01 DT-CTX-COPILOT-TRANSCRICAO-SEM-ROLAGEM-01 DT-COPILOT-AFINIDADE-POR-REGRA-1 DT-CTX-AI-CUSTO-SEM-DETECTOR-01 DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01 DT-CTX-AI-TRACE-PROMPT-DO-PLANNER-01 DT-CTX-COPILOT-CASCATA-FIM-DE-TURNO-01 DT-CTX-AI-STREAMING-01 DT-CTX-AI-OUTCOME-FAILED-01 DT-CTX-AI-ORFAS-PREEXISTENTES-01 DT-CTX-COPILOT-NORMAS-UI-RESIDUO-01 DT-CTX-COPILOT-HELPER-T-DUPLICADO-01 DT-CTX-COPILOT-CAMPOS-SEM-LEITOR-01 DT-CTX-COPILOT-BIFURCADA-SEM-AVISO-01 DT-CTX-IA-TRES-CORRECOES-SEM-DISCRIMINADOR-01 DT-CTX-AI-TITULO-LATENCIA-AB-01 DT-CTX-EXTRATO-CUSTO-POR-OPERACAO-01 DT-CTX-DEGRADACAO-IA-SEM-CREDITO-01 DT-CTX-PLANNER-NAO-RECUSA-ADR0012-01 DT-CTX-ESCOPO-CONGELADO-SEM-REGISTRO-01; do n=$(grep -c "$id" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md); [ "$n" -ge 1 ] || echo "AUSENTE $id"; done
  ```

  → sem saída.
- [ ] Gatilhos vencidos: `grep -n "botão Excluir chegar ao ar" docs/debt/*.md` → `DIVIDAS_PENDENTES.md:54` e `DIVIDA_TECNICA_CONSOLIDADA.md:320`; `grep -n "ETAPA 0 da onda de manutenção" docs/debt/*.md` → `DIVIDAS_PENDENTES.md:72` e `DIVIDA_TECNICA_CONSOLIDADA.md:337`; `grep -n "Gatilho DISPARADO" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → `:321`.
- [ ] Linhas a mover na PENDENTES: `grep -n "^| DT-CTX-AI-STREAMING-01 \|^| DT-COPILOT-AFINIDADE-POR-REGRA-1 \|^| DT-CTX-COPILOT-BIFURCADA-SEM-AVISO-01 " docs/debt/DIVIDAS_PENDENTES.md` → `:60`, `:49`, `:76`.

### 0.5 Linha de base das cadeias e acesso

- [ ] `npm test` (linha de base medida em 2026-10-07 antes de qualquer edição) → `81 suíte(s): 80 pass, 0 fail, 1 skip`, exit 0; o skip é `test/integration/test-ai-e2e.js`.
- [ ] `npm run lint` → exit 0 (anotar na tabela de findings se não for).
- [ ] `npm run lint:docs` → exit 0.
- [ ] `cf target` → org `MAV-context-engine-cf-dev`, space `mav-context-engine-dev`. Sem login: parada do §10.2 (bloqueio de plataforma) só para a prova de runtime da ETAPA 1; as demais seguem.

**Runtime:** n/a (only static) — etapa de leitura e verificação.

---

## ETAPA 1 — Runbook do módulo e a `camada-de-ia` no que é (Complexidade: Média)

**Arquivos:** `docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md` (novo), `docs/architecture/camada-de-ia.md`, `docs/INDEX.md` (gerado)

O runbook nasce com o procedimento migrado; só então a `camada-de-ia` perde a §8 e ganha o resto das edições do PLAN §4.4.

### 1.1 Criar o runbook

Estrutura do contrato de runbooks §2, nesta ordem: `# Copiloto e camada de IA — Runbook`; parágrafo-resumo de uma frase; `**Componente:**` (camada de IA: `srv/lib/ai/`, `/ai`, SAP AI Core via destination `mav-ctx-aicore`), `**Severidade típica:** média`, `**Última revisão:** 2026-10-07`; e as seções `## 1. Sintoma`, `## 2. Diagnóstico`, `## 3. Ação`, `## 4. Verificação`, `## 5. Causa-raiz e prevenção`. Conteúdo pelo PLAN §4.3:

- **§1 Sintoma** — a tabela *sintoma → primeiro olhar* do PLAN §4.3, com as oito linhas.
- **§2 Diagnóstico** — quatro subseções, com os comandos **literais** de `docs/architecture/camada-de-ia.md:205-230` (ler o trecho antes de copiar): 2.1 sonda de dentro do droplet, com a receita do `docs/work/anexos/PLAN_CTX_IA_NARRATIVA/README.txt` (linhas 61–72) e, como primeiro passo, o comando que resolve a destination e imprime só o host:

  ```bash
  cf ssh mav-ctx-srv -c "cd /home/vcap/app && /home/vcap/deps/0/node/bin/node -e 'require(\"/home/vcap/app/srv/lib/destinations.js\").resolveChannelDestination(\"mav-ctx-aicore\").then(d => console.log(\"host=\" + new URL(d.url).host)).catch(e => { console.error(\"ERRO \" + e.message); process.exit(1); })'"
  ```

  com o output esperado `host=api.ai.prod.us-east-1.aws.ml.hana.ondemand.com` no caso saudável e `ERRO …` no caso de destination ausente; 2.2 as duas consultas SQL de `camada-de-ia.md:215-222`, literais; 2.3 a suíte sem plataforma (`_setHttp`, a bateria `T-PARIDADE`, `AI_E2E=1` + `AICORE_KEY` → `test/integration/test-ai-e2e.js`, `exit 42` sem as envs); 2.4 o AI Launchpad. No diagnóstico de `grounded: false`, o que se sabe: a onboarding de grounding de um resource group leva mais de 45 min e menos de ~18 h (medido 2026-09-25/26), responde 500 durante a janela, e os limites de chunk não foram medidos.
- **§3 Ação** — por sintoma, como no PLAN §4.3. A limpeza de órfãs (`DT-CTX-AI-ORFAS-PREEXISTENTES-01`) vem marcada **destrutiva**, com a pré-condição (conversa inexistente) e o `SELECT` de conferência antes do `DELETE`.
- **§4 Verificação** — o comando da 2.1 devolvendo o host, e a probe `ai.ping` do `docs/operations/GUIDE_ATIVACAO_AI_CORE.md` §3 (Etapa 4) devolvendo 200 com `usage`.
- **§5 Causa-raiz e prevenção** — as DTs do módulo por ID, as armadilhas de AI Core do `docs/standards/pitfalls.md` por título, e as fontes da SAP de `camada-de-ia.md:241-243`.

Links relativos a partir de `docs/operations/runbooks/`.

### 1.2 Editar a `camada-de-ia.md`

Ler o arquivo inteiro antes. Aplicar o PLAN §4.4, linha a linha:

1. §1.2, linhas 40–41: as duas células do Document Grounding e do `module_results`.
2. §1.3, linhas 50, 51 e 54: `grounding_module_config` e Vector API como **Usa**; o `masking` aponta `DT-CTX-IA-MASKING-GERENCIADO-01` no lugar de "lacuna declarada em §6.3"; a referência a §7 sai.
3. §2 item 1 (linha 58): oito operações e os oito tetos; §2 item 7 (linha 70): fica a regra, sai a frase sobre a IA-F2 parar, a referência passa a §5.
4. §3, linhas 84 e 108: `grounding?` no pipeline; `grounding` na narrativa.
5. §4.1: título "As três superfícies de hoje" e a coluna `composeNarrative` — valores do `docs/api/07_IA_Copiloto.md` §12 e do anexo `probe-grounding.md`, nunca de memória.
6. §4.2 nova, "O catálogo de operações — três naturezas, quatro peças": a tabela e os três exemplos do PLAN §3.2, com as âncoras de código do PLAN §2, e a frase de fecho sobre a natureza *ação* nascer na IA-F4.
7. §6.1: o item dos escopos `AI.Author`/`AI.Activate`.
8. §6.3 e §7: removidas inteiras.
9. §8 → `## 7. Como investigar e operar`: um parágrafo que aponta o runbook.
10. §9 → `## 8. Referências`, com o `07` funcional e o runbook, sem a linha "IA-F2 (em curso)" nem o PROMPT de grounding.

### 1.3 Índice

`npm run gen:index`.

### Validação da Etapa 1

**Estática:**

- [ ] `grep -c "^## [1-5]\. " docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md` → `5`
- [ ] `grep -c "resolveChannelDestination" docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md` → ≥ 1; `grep -c "MAV_CONTEXT_AITRACES" docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md` → ≥ 1
- [ ] `grep -c "^### 4.2 O catálogo de operações" docs/architecture/camada-de-ia.md` → `1`
- [ ] `grep -c "^### 4.1 As três superfícies" docs/architecture/camada-de-ia.md` → `1`
- [ ] `grep -n "^### 6.3\|Onde a IA-F2 quer chegar\|^### 8\.[1-6]\|Reservado\|Seis operações\|IA-F2 parar\|filtering? }" docs/architecture/camada-de-ia.md` → sem saída
- [ ] `grep -c "^## 8\. Referências" docs/architecture/camada-de-ia.md` → `1`
- [ ] `npm run lint:docs` → exit 0, com `[gen-index] OK` e `[lint:regra-uma-sede] OK`

**Runtime:**

*Prova de máquina — o agente executa e cola o output:*
- [ ] `cf ssh mav-ctx-srv -c "ls /home/vcap/app/srv/lib/destinations.js /home/vcap/deps/0/node/bin/node /home/vcap/app/node_modules/@sap-cloud-sdk/http-client/package.json"` → os três caminhos listados, exit 0 — os caminhos que o runbook prescreve existem no droplet deployado.
- [ ] O comando da 2.1 do runbook, copiado do arquivo, → `host=api.ai.prod.us-east-1.aws.ml.hana.ondemand.com`, exit 0.

**Após concluir:** documentar findings.

---

## ETAPA 2 — Documento funcional `07_Motor_de_IA_Embarcado.md` (Complexidade: Média)

**Arquivos:** `docs/features/07_Motor_de_IA_Embarcado.md` (novo), `docs/INDEX.md` (gerado)

### 2.1 Escrever o documento

Primeira linha `# Motor de IA embarcado`; parágrafo-resumo de uma frase; depois as nove seções do `docs/features/guide.md` §6, nesta ordem e com estes títulos `##`: `Status`, `O que é e para quem`, `Conceitos e vocabulário`, `Caminho feliz`, `Estados e transições`, `Regras de negócio, limites e defaults`, `Onde vive tecnicamente`, `Interação com outras capacidades`, `Dívida técnica e planos`. Conteúdo pela tabela do PLAN §4.2, confirmando cada valor na fonte que ela nomeia — `docs/runtime/ENVIRONMENT_PARAMS.md` (linhas 23–35 para os `AI_*`), `docs/product/FICHA_TECNICA_IA.md`, `docs/api/07_IA_Copiloto.md`, `srv/lib/credit-weights.js:70` (1 crédito a cada 1.000 tokens).

Regras de escrita:

- Linguagem funcional no corpo; nome de arquivo, handler, variável e SQL só na seção *Onde vive tecnicamente*.
- *Conceitos e vocabulário* explica **operação**, **catálogo de operações** e as três **naturezas** em linguagem de uso, cada uma com um exemplo de frase do usuário, e aponta a `camada-de-ia.md` §4.2.
- *Dívida técnica e planos* usa os quatro títulos `###` do `docs/api/guide.md` §5.10 (`Dívida técnica atual`, `Limitações conhecidas`, `Planos futuros`, `Fora do escopo deste documento`). *Dívida técnica atual* aponta o recorte `grep -n "IA /"` nos dois registros sem copiar linhas e nomeia as quatro DTs aguardando decisão; *Planos futuros* aponta o trilho no `docs/ROTEIRO_IMPLEMENTACAO.md` §5 e traz a frase: **hoje a IA não cria, não ativa, não altera e não exclui nada no produto**.
- Nada copiado de `07_IA_Copiloto.md`, `camada-de-ia.md` ou ADR: referência.

### 2.2 Links que a ETAPA 1 deixou em crase

As duas menções a `07_Motor_de_IA_Embarcado.md` — na abertura do runbook e na linha *Comportamento, contrato e operação* da `camada-de-ia` §8 — viram link relativo para o documento criado em 2.1.

### 2.3 Índice

`npm run gen:index`.

### Validação da Etapa 2

**Estática:**

- [ ] `grep -c "^## " docs/features/07_Motor_de_IA_Embarcado.md` → `9`
- [ ] `grep -c "não cria, não ativa, não altera e não exclui" docs/features/07_Motor_de_IA_Embarcado.md` → `1`
- [ ] `grep -c "^### Fora do escopo deste documento" docs/features/07_Motor_de_IA_Embarcado.md` → `1`
- [ ] `grep -c "(features/07_Motor_de_IA_Embarcado.md)" docs/INDEX.md` → `1`
- [ ] `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — documento funcional; nenhum caminho de código.

---

## ETAPA 3 — Linha de frente no `AGENTS.md` (Complexidade: Baixa)

**Arquivos:** `AGENTS.md`

### 3.1 Inserir a linha

Na tabela *Frentes de mudança*, logo depois da linha `| Componentes de background (workers, jobs) |` (`AGENTS.md:39`), inserir a linha do PLAN §4.1 sem alteração.

### Validação da Etapa 3

**Estática:**

- [ ] `grep -c "Camada de IA (copiloto, geração, grounding)" AGENTS.md` → `1`
- [ ] `grep -c "DT-CTX-IA-<SLUG>-NN" AGENTS.md` → `1`
- [ ] `npm run lint:docs` → exit 0, com `[lint:doc-links] OK` e `[lint:regra-uma-sede] OK`

**Runtime:** n/a (only static) — roteamento documental.

---

## ETAPA 4 — Contrato `07_IA_Copiloto.md` na voz do que é (Complexidade: Baixa)

**Arquivos:** `docs/api/07_IA_Copiloto.md`

### 4.1 Edições

1. Linha 246: o parágrafo DEPOIS do PLAN §4.5.
2. Mover a `### 4.1 Manutenção…` (linhas 265–271) para antes da `### 4.2` e substituir a `### 4.2` (linhas 250–263) pelo texto DEPOIS do PLAN §4.5.
3. Acrescentar ao fim do arquivo `## Dívida técnica e planos` com os quatro títulos do `docs/api/guide.md` §5.10. *Dívida técnica atual*: `DT-CTX-AI-OUTCOME-FAILED-01`, `DT-CTX-AI-TRACE-PROMPT-DO-PLANNER-01`, `DT-IA-PLANNER-SEM-SAIDA-FORA-DO-ALCANCE-01`, `DT-IA-F2A-PROMPT-NA-CHAVE-DO-CACHE-01` e, aguardando decisão, `DT-CTX-COPILOT-BIFURCADA-SEM-AVISO-01`, `DT-CTX-IA-PORTA-DE-AUDITORIA-01` e `DT-CTX-IA-MASKING-GERENCIADO-01` — uma linha cada, com link para a CONSOLIDADA. *Limitações conhecidas*: a assimetria de âncoras do `explainFinding` (§2) e a resposta sem streaming (`DT-CTX-AI-STREAMING-01`, represada). *Planos futuros*: `requestReport`, `getReportDownloadUrl` e `AiReports` (IA-F2b), por referência ao `PLAN_CTX_IA_NARRATIVA` §8. *Fora do escopo deste documento*: o comportamento funcional (`docs/features/07_Motor_de_IA_Embarcado.md`) e a operação (o runbook).

### Validação da Etapa 4

**Estática:**

- [ ] `grep -n "Enquanto a exceção\|o que mudou (2026-09-08)\|contrato de quem construir a tela" docs/api/07_IA_Copiloto.md` → sem saída
- [ ] `grep -c "^## Dívida técnica e planos" docs/api/07_IA_Copiloto.md` → `1`
- [ ] `grep -n "^### 4\.[12] " docs/api/07_IA_Copiloto.md` → a linha da 4.1 menor que a da 4.2
- [ ] `grep -c "^### 4.2 Auditoria de conversas alheias" docs/api/07_IA_Copiloto.md` → `1`
- [ ] `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — contrato documental; o serviço não muda.

---

## ETAPA 5 — Comentários do módulo na voz do que é (Complexidade: Baixa)

**Arquivos:** `srv/ai-service.cds`, `srv/ai-service.js`, `srv/lib/ai/orchestration.js`, `srv/lib/ai/context-builder-scoped.js`, `srv/lib/ai/analysis-planner.js`

### 5.1 Edições

Aplicar os ANTES/DEPOIS do PLAN §4.6, lendo cada trecho no turno da edição:

1. `srv/ai-service.cds:21-25` — sai "(fecha DT-CTX-AI-OPENAPI-META-01)".
2. `srv/ai-service.cds:273-275` — sai "(DT-CTX-AI-LEITURA-SEM-TETO-01)".
3. `srv/ai-service.cds:335-370` — as duas sub-seções ("POR QUE NEM O AUDITOR LÊ AQUI" e "A PORTA DE AUDITORIA, QUANDO O APP NASCER") viram as quatro linhas do DEPOIS; o parágrafo `VISIBILIDADE` (331–334) fica.
4. `srv/ai-service.js:64-66` — sai "fecha DT-CTX-AI-TX-ABERTA-01".
5. `srv/ai-service.js:754-770` — o bloco vira as sete linhas do DEPOIS; a `GUARDA` (747–752) e o `this.before('READ', …)` (776) ficam.
6. `srv/ai-service.js:1340-1343` — a anedota vira a regra.
7. `srv/ai-service.js:1503-1505` — sai a citação da DT fechada.
8. `srv/lib/ai/orchestration.js:210-214` — a regra na voz do que é.
9. As seis ocorrências de `chat-scoped.v1` em `srv/lib/ai/context-builder-scoped.js` (`:63`, `:124`, `:983`, `:1149`, `:1380`) e `srv/lib/ai/analysis-planner.js:781` → `chat-scoped`.

### Validação da Etapa 5

**Estática:**

- [ ] `grep -rn "DT-CTX-AI-OPENAPI-META-01\|DT-CTX-AI-TX-ABERTA-01\|DT-CTX-AI-LEITURA-SEM-TETO-01" srv/` → sem saída
- [ ] `grep -n "diretriz do operador\|QUANDO O APP NASCER\|Até esta data\|literalmente o que faltou\|Antes, o handler\|Enquanto a exceção" srv/ai-service.cds srv/ai-service.js srv/lib/ai/orchestration.js` → sem saída
- [ ] `grep -n "chat-scoped.v1" srv/lib/ai/context-builder-scoped.js srv/lib/ai/analysis-planner.js` → sem saída
- [ ] `grep -c "chat-scoped" srv/lib/ai/context-builder-scoped.js` → `5`
- [ ] `grep -c "chat-scoped" srv/lib/ai/analysis-planner.js` → `1`
- [ ] `grep -c "DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01" srv/ai-service.js` → `1`
- [ ] `grep -c "DT-COPILOT-AFINIDADE-POR-REGRA-1" srv/lib/ai/context-builder-scoped.js` → `1`
- [ ] Só comentários mudaram: `git diff -U0 -- srv/ | grep -E "^[+-]" | grep -vE "^(\+\+\+|---)" | grep -vE "^[+-][[:space:]]*(//|\*|/\*|$)"` → sem saída
- [ ] `node --check srv/ai-service.js && node --check srv/lib/ai/orchestration.js && node --check srv/lib/ai/context-builder-scoped.js && node --check srv/lib/ai/analysis-planner.js` → exit 0
- [ ] `npx cds compile srv/ai-service.cds --to json > /dev/null` → exit 0
- [ ] `node scripts/gen-openapi.js --check && node scripts/gen-ai-factsheet.js --check` → exit 0
- [ ] `npx eslint srv/ai-service.js srv/lib/ai/orchestration.js srv/lib/ai/context-builder-scoped.js srv/lib/ai/analysis-planner.js` → exit 0

**Runtime:**

*Prova de máquina — o agente executa e cola o output:*
- [ ] As sete suítes de IA que carregam os arquivos tocados, uma a uma: `node test/lib/test-ai-fundacao.js`, `node test/lib/test-ia-copiloto.js`, `node test/lib/test-ia-conversa.js`, `node test/lib/test-ia-narrativa.js`, `node test/integration/test-ai-surface.js`, `node test/integration/test-ai-chat-surface.js`, `node test/integration/test-ai-narrative-surface.js` → exit 0 em cada uma.

---

## ETAPA 6 — Registros de dívida: §40, triagem das 21 e totais (Complexidade: Média)

**Arquivos:** `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/debt/DIVIDAS_REPRESADAS.md`

Ler os três arquivos inteiros antes. Nenhuma DT é removida, renomeada ou tem a severidade alterada.

### 6.1 CONSOLIDADA

- (a) **§40 nova**, no fim do arquivo: `## §40 — Organização do módulo de IA (PLAN_CTX_IA_ORGANIZACAO_DO_MODULO)`, uma frase de origem com link para `../work/PLAN_CTX_IA_ORGANIZACAO_DO_MODULO.md`, e as três entradas do PLAN §4.7, literais, com `**Data:** 2026-10-07`. O título da `DT-CTX-IA-RG-SEM-ROTULO-DE-GROUNDING-01` termina em `` `[⏸️ represada]` ``.
- (b) **STREAMING** (linha 238): o título ganha `` `[⏸️ represada]` `` no fim; o corpo fica intacto.
- (c) **CUSTO-SEM-DETECTOR** (linhas 320–323), três trocas:
  1. As linhas *Gatilho* (320) e *Gatilho DISPARADO* (321) dão lugar a um bullet **Decisão (operador, 2026-09-09):** alternativa (c), instrumentar o ponto da falha com um contador de `TurnoPerdido`.
  2. A linha *Por quê* (322) fica como está.
  3. A *Consequência de escopo* (323) dá lugar a dois bullets: **Escopo:** com a (c), esta DT é sobre instrumentar a falha de persistência e se funde na `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01`, dona daquele ponto do código, e quem retomar aquela retoma esta junto; e **Gatilho:** a retomada da `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01`.
- (d) **HELPER-T** (linha 337): o bullet passa a **Gatilho:** a próxima frente que tocar o controller do copiloto.
- (e) **Índice e totais**: linha da §20 com `1 (represada)`; linha nova da §40 depois da §39 com `3 (1 represada)`; `**Total: 88 DTs ativas**`; no bloco conferível, os comentários `# 88`, `# 79`, `#  4`, `#  5`.

### 6.2 PENDENTES

- (a) Seção 1: título `— 79 DTs`; sai a linha da `DT-CTX-AI-STREAMING-01` (vai para a REPRESADAS); saem as da `DT-COPILOT-AFINIDADE-POR-REGRA-1` e da `DT-CTX-COPILOT-BIFURCADA-SEM-AVISO-01` (vão para a seção 2).
- (b) Coluna Área das demais DTs do módulo na seção 1, pela tabela do PLAN §4.7: `IA / planner`, `IA / cache`, `IA / ctx-copilot (ctx-shell)` (cinco linhas), `IA / custo` (duas), `IA / auditoria`, `IA / contrato`, `IA / dados`, `IA / bancada`, `IA / escopo`; `IA / medição`, `IA / crédito` e `IA / arquitetura` já estão certas.
- (c) Descrições da `DT-CTX-AI-CUSTO-SEM-DETECTOR-01` e da `DT-CTX-COPILOT-HELPER-T-DUPLICADO-01`: a frase de gatilho vencido dá lugar ao que a CONSOLIDADA passa a dizer (6.1 c e d), em uma frase.
- (d) Seção 2: título `— 4 DTs`; a linha-placeholder sai; entram quatro linhas com as colunas da seção (`DT | Sev | § | Área | O que precisa ser decidido — e por quem`):
  - `DT-COPILOT-AFINIDADE-POR-REGRA-1` · 🟢 Baixa · §24 · `IA / contexto` · Dono do copiloto: a nota de incompatibilidade passa a conferir o snapshot publicado regra a regra? Muda o que o prompt da conversa recebe.
  - `DT-CTX-COPILOT-BIFURCADA-SEM-AVISO-01` · 🟠 Média · §26 · `IA / contrato` · Dono do copiloto: expor na projeção um sinal de origem excluída, ou retirar da prosa a promessa do aviso.
  - `DT-CTX-IA-PORTA-DE-AUDITORIA-01` · 🟢 Baixa · §40 · `IA / auditoria` · Produto (operador): haverá app de auditoria de conversas? A projeção nasce com a tela.
  - `DT-CTX-IA-MASKING-GERENCIADO-01` · 🟢 Baixa · §40 · `IA / pseudonimização` · Operador, depois de medir custo e latência no droplet: ligar ou não o masking do Orchestration além do Redactor.

### 6.3 REPRESADAS

- (a) Título `## Registro — 5 DTs`.
- (b) `DT-CTX-AI-TITULO-LATENCIA-AB-01`: Área `IA / UX`.
- (c) Duas linhas novas, nas colunas da tabela (`DT | Sev | Área | § origem | Condição de disparo`):
  - `DT-CTX-AI-STREAMING-01` · Média · `IA / UX` · CONSOLIDADA §20 · **VERIFICÁVEL** *(represada 2026-10-07; o limiar é o da própria DT)*: reclamação de latência registrada, **ou** `SELECT AVG(durationMs) FROM mav_context_AiTraces WHERE operation = 'copilot.chat' AND createdAt >= ADD_DAYS(CURRENT_DATE, -30)` acima de 8000 no container do tenant. Reconferir na abertura do gate final e handoff do ROTEIRO (§7). Ao disparar: rota de streaming ao lado da action, como o corpo da DT descreve.
  - `DT-CTX-IA-RG-SEM-ROTULO-DE-GROUNDING-01` · Baixa · `IA / grounding` · CONSOLIDADA §40 · **Evento datado**: primeiro contrato de AI Core do assinante (BYO) **ou** decisão registrada de coleção de grounding por tenant. Ao disparar: rotular o RG na criação (`ensureResourceGroup` e `mtx/sidecar/lib/ai-rg.js`) e contar com a janela de onboarding de horas.

### Validação da Etapa 6

**Estática:**

- [ ] `grep -c "^### " docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → `88`
- [ ] `awk '/^## 1\./{f=1;next} /^## 2\./{f=0} f&&/^\| DT-/{n++} END{print n}' docs/debt/DIVIDAS_PENDENTES.md` → `79`; o mesmo `awk` entre `## 2.` e `## 3.` → `4`
- [ ] `awk '/^\| DT-/{n++} END{print n}' docs/debt/DIVIDAS_REPRESADAS.md` → `5`
- [ ] `grep -c "Total: 88 DTs ativas" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → `1`
- [ ] `grep -c "Acionável agora — 79 DTs" docs/debt/DIVIDAS_PENDENTES.md` → `1`
- [ ] `grep -c "Aguardando decisão — 4 DTs" docs/debt/DIVIDAS_PENDENTES.md` → `1`
- [ ] `grep -c "Registro — 5 DTs" docs/debt/DIVIDAS_REPRESADAS.md` → `1`
- [ ] `grep -c "IA /" docs/debt/DIVIDAS_PENDENTES.md` → `21`
- [ ] `grep -c "IA /" docs/debt/DIVIDAS_REPRESADAS.md` → `3`
- [ ] `grep -c "ctx-copilot (ctx-shell)" docs/debt/DIVIDAS_PENDENTES.md` → `5`
- [ ] `grep -c "^## §40" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → `1`
- [ ] `grep -c "DT-CTX-IA-PORTA-DE-AUDITORIA-01" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → `2`
- [ ] `grep -c "DT-CTX-IA-MASKING-GERENCIADO-01" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → `2`
- [ ] `grep -c "DT-CTX-IA-RG-SEM-ROTULO-DE-GROUNDING-01" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → `2`
- [ ] `grep -c "DT-CTX-IA-PORTA-DE-AUDITORIA-01" docs/debt/DIVIDAS_PENDENTES.md` → `1`
- [ ] `grep -c "DT-CTX-IA-MASKING-GERENCIADO-01" docs/debt/DIVIDAS_PENDENTES.md` → `1`
- [ ] `grep -c "DT-CTX-IA-RG-SEM-ROTULO-DE-GROUNDING-01" docs/debt/DIVIDAS_REPRESADAS.md` → `1`
- [ ] `grep -c "DT-CTX-AI-STREAMING-01" docs/debt/DIVIDAS_REPRESADAS.md` → `1`
- [ ] `grep -n "DT-CTX-AI-STREAMING-01\|DT-CTX-IA-RG-SEM-ROTULO-DE-GROUNDING-01" docs/debt/DIVIDAS_PENDENTES.md` → sem saída
- [ ] `grep -n "botão Excluir chegar ao ar\|Gatilho DISPARADO\|ETAPA 0 da onda de manutenção" docs/debt/DIVIDAS_PENDENTES.md docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → sem saída
- [ ] O laço da ETAPA 0.4 sobre os 21 IDs → sem saída; `grep -nE "~~[[:alnum:]]" docs/debt/DIVIDAS_PENDENTES.md docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md docs/debt/DIVIDAS_REPRESADAS.md` → sem saída
- [ ] Conjuntos de IDs iguais entre a CONSOLIDADA e as duas views (o comando de 6.4) → sem saída
- [ ] `npm run lint:docs` → exit 0

### 6.4 Comando de paridade de IDs

```bash
grep -oE "^\| DT-[A-Za-z0-9-]+" docs/debt/DIVIDAS_PENDENTES.md docs/debt/DIVIDAS_REPRESADAS.md | sed 's/.*| //' | sort -u > "$TEMP/ids_views.txt"
grep -oE "^### [^D]*DT-[A-Za-z0-9-]+" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md | grep -oE "DT-[A-Za-z0-9-]+" | sort -u > "$TEMP/ids_cons.txt"
diff "$TEMP/ids_views.txt" "$TEMP/ids_cons.txt"
```

**Runtime:** n/a (only static) — registros de dívida; nenhum caminho de código.

---

## ETAPA 7 — Validação consolidada (Complexidade: Baixa)

**Arquivos:** somente execução; a mutação de 7.2 é revertida.

### 7.1 Cadeias

**Runtime (obrigatória):**

- [ ] `npm test` → `81 suíte(s): 80 pass, 0 fail, 1 skip`, exit 0 — igual à linha de base da ETAPA 0.5
- [ ] `npm run lint` → exit 0
- [ ] `npm run lint:docs` → exit 0

### 7.2 A guarda de link ainda morde (TC-IAORG-3)

| # | Mutação (reverter após cada) | Caso que TEM de falhar |
|---|---|---|
| M-IAORG-1 | Acrescentar ao fim de `docs/features/07_Motor_de_IA_Embarcado.md` a linha `Ver [hub](../ia/README.md).` | `TC-IAORG-3` — `node scripts/lint-doc-links.js` sai com exit ≠ 0 nomeando `docs/features/07_Motor_de_IA_Embarcado.md` e `../ia/README.md` |

Sequência: `sha256sum docs/features/07_Motor_de_IA_Embarcado.md` → anotar; aplicar; rodar; reverter; `sha256sum` igual ao anotado; `node scripts/lint-doc-links.js` → exit 0.

### 7.3 Checklist do PLAN §7

Percorrer o checklist do PLAN item a item e colar o resultado de cada um na tabela de findings, como uma linha de evidência.

---

## ETAPA 8 — Sincronização de registries de dívida e arquivamento do par (Complexidade: Trivial)

**Arquivos:** `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md`, `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, este PROMPT e o PLAN associado, `docs/INDEX.md`.

### 8.0 Inventário de `PENDENTE-CONSUMIDOR` — nada é herdado (invariante 11)

- [ ] `grep -rn "PENDENTE-CONSUMIDOR" db/ srv/ mtx/` → cada hit listado nos findings com a frente dona; nenhum é desta frente.
- [ ] `node scripts/check-exports-sem-consumidor.js --diff HEAD` → sem saída (esta entrega não cria símbolo).

### 8.1 Dívidas resolvidas ou descartadas

Nenhuma — esta frente não fecha DT. As três DTs fechadas citadas no código já estão na RESOLVIDA.

### 8.2 Dívidas novas residuais

As três DTs da §40 nasceram na ETAPA 6, pelo desenho do PLAN. Finding desta execução que vire dívida entra na §40, nos dois registros no mesmo ato, e a validação da ETAPA 6 é refeita com os números novos.

### 8.3 Triagem do PROMPT e arquivamento

- [ ] Nota de fecho no topo do PLAN (PLAN_GUIDE §7) e `**Status:** Executado`.
- [ ] Marco de execução na RESOLVIDA, em seção própria (`## §72 — Organização do módulo de IA (PROMPT_CTX_IA_ORGANIZACAO_DO_MODULO)`), no molde da §71: nenhuma dívida fechou, três abriram, e as contagens das cadeias.
- [ ] `node scripts/check-prompt-validacoes.js --prompt docs/work/PROMPT_CTX_IA_ORGANIZACAO_DO_MODULO.md` → exit 0 (depois do marco, que ela confere, e antes de mover).
- [ ] Mover o par: `mv docs/work/PROMPT_CTX_IA_ORGANIZACAO_DO_MODULO.md docs/work/done/` e `mv docs/work/PLAN_CTX_IA_ORGANIZACAO_DO_MODULO.md docs/work/done/`.
- [ ] Links cruzados: `grep -rln "work/PLAN_CTX_IA_ORGANIZACAO_DO_MODULO\|work/PROMPT_CTX_IA_ORGANIZACAO_DO_MODULO" docs/ srv/ test/ | grep -v "/done/"` — cada hit passa a apontar `docs/work/done/…` (a §40 da CONSOLIDADA é um deles); links internos do par movido ganham um nível (`../` → `../../`).
- [ ] `npm run gen:index` e `npm run lint:docs` → exit 0.

### Validação da Etapa 8

- [ ] `ls docs/work/PROMPT_CTX_IA_ORGANIZACAO_DO_MODULO.md docs/work/PLAN_CTX_IA_ORGANIZACAO_DO_MODULO.md` → os dois inexistentes; `ls docs/work/done/PROMPT_CTX_IA_ORGANIZACAO_DO_MODULO.md docs/work/done/PLAN_CTX_IA_ORGANIZACAO_DO_MODULO.md` → presentes
- [ ] `grep -c "PROMPT_CTX_IA_ORGANIZACAO_DO_MODULO" docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md` → `1`
- [ ] `grep -rln "work/PROMPT_CTX_IA_ORGANIZACAO_DO_MODULO" docs/ | grep -v "/done/"` → sem saída
- [ ] `npm run lint:docs` → exit 0

**Runtime:** n/a (only static) — sincronização de registries e arquivamento.

---

## Resumo de Etapas

| Etapa | Descrição | Complexidade | Arquivos |
|---|---|---|---|
| 0 | Re-validação de premissas (bloqueador) | Baixa | somente leitura |
| 1 | Runbook do módulo e `camada-de-ia` no que é | Média | runbook novo, `camada-de-ia.md`, INDEX |
| 2 | Documento funcional `07` | Média | `features/07…` novo, INDEX |
| 3 | Linha de frente | Baixa | `AGENTS.md` |
| 4 | Contrato na voz do que é + bloco de dívida | Baixa | `api/07_IA_Copiloto.md` |
| 5 | Comentários do módulo | Baixa | cinco arquivos de `srv/` |
| 6 | Registros: §40, triagem das 21, totais | Média | três registros de dívida |
| 7 | Validação consolidada + mutação da guarda de link | Baixa | somente execução |
| 8 | Sync de registries + arquivamento do par | Trivial | RESOLVIDA, par, INDEX |

**Ordem:** 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8. A ETAPA 3 depende de 1 e 2 (os links da linha de frente); 4, 5 e 6 são independentes entre si.

## FINDINGS E DÍVIDA TÉCNICA

### Findings

| # | Etapa | Severidade | Descrição | Impacto | Correção |
|---|---|---|---|---|---|
| F1 | derivação | Média | O PLAN aprovado contava 17 DTs no módulo (só por prefixo de ID), 3 no grupo "aguardando decisão" e dava `DT-CTX-AI-LEITURA-SEM-TETO-01` como aberta; a medição achou 21 DTs (quatro com ID de outro domínio e área de IA ou do copiloto), 4 no grupo e a DT resolvida, com outra citação de DT fechada em `srv/lib/ai/orchestration.js:213`. A `camada-de-ia` ainda chamava de "reservado" o grounding que a IA-F2a usa | Contagens e inventário do PLAN errados; a triagem deixaria quatro DTs fora do recorte | PLAN corrigido antes da derivação, reescrito no desenho atual; este PROMPT executa os números corretos |
| F2 | derivação | Baixa | O total declarado no topo da CONSOLIDADA (86 = 83 + 0 + 3) não fecha com a contagem real (85 = 82 + 0 + 3); os conjuntos de IDs das views coincidem. A RESOLVIDA §71 registrou 86 em 2026-10-04 | Leitor confia num número errado | Recontado na ETAPA 6 |
| F3 | derivação | Info | O contrato de runbooks (`docs/operations/runbooks/README.md` §4) prescreve `<TEMA>_RUNBOOK.md`; os três runbooks existentes usam `RUNBOOK_<TEMA>.md`, e o novo segue a prática | Norma e prática divergem | Fora do escopo; decisão de quem mantém o contrato |
| F5 | 0 | Info | Duas contagens de pré-estado da ETAPA 0.3 saíram erradas na derivação: `grep -ci "nota"` na `chat-scoped.v2` dá 2 (a medição da derivação somava "note"), e "Reservado" acerta também a linha 40 da `camada-de-ia`. A premissa vale nos dois casos — a `v2` mantém a regra das notas, e a linha 40 já está no inventário | Nenhum: pré-estado, sem efeito sobre o que muda | Números corrigidos na ETAPA 0.3 |
| F6 | 1 | Baixa | As consultas da `camada-de-ia` §8.2 não rodavam como estavam no HANA: sem o schema do container e com `cacheKey = contextHash AS cacheavel`, comparação que o HANA não aceita no `SELECT`. O runbook as escreve na convenção do `RUNBOOK_DEV_HANA_FREE` §5.5 (`"<schema>".MAV_CONTEXT_…`) e com `CASE WHEN`. A validação de 1.1 passou a procurar `MAV_CONTEXT_AITRACES` | Comando de runbook que não executa | Corrigido no runbook; a validação acompanha a convenção |
| F7 | 1 | Baixa | Para a `camada-de-ia` ficar coerente com as linhas inventariadas, mudaram junto três trechos acoplados a elas: a linha da AI API (§1.2, "(IA-F2) a Vector API"), a dos módulos ("Usa três; reservou um") e o título da §1.3 ("o que reservou"); a linha das *pipelines* virou linha própria (**Não usa**). Na mesma §3 já editada, a frase das transações (linha 92) narrava o pool preso no passado e citava a `DT-CTX-AI-TX-ABERTA-01`, fechada: reescrita no molde do item 8 da ETAPA 5, na ETAPA 7, depois de confirmar que nenhuma suíte lê o documento | Nenhum restante | Corrigido |
| F8 | 1 | Info | O runbook e as referências da `camada-de-ia` apontam o documento funcional, que nasce na ETAPA 2: o link quebrava o `lint:docs` da ETAPA 1. Nesta etapa a referência ficou como nome em crase; a ETAPA 2 a converte em link | Ordem de criação entre documentos que se citam | Convertido na ETAPA 2 |
| F9 | 5 | Info | No `srv/ai-service.js`, o parágrafo das transações (64–71) continuava, depois do trecho do PLAN, no passado ("prendia", "esgotava", "o deadlock da IA-F1 era"); foi reescrito até o fim na voz do que é, sem mudar o que afirma. Fica como está, por ser atribuição de medição de biblioteca, `orchestration.js:216-219` ("o deadlock que a IA-F1 mediu"). No contrato, a frase "nenhum erro novo foi criado" (§4.1, seção movida na ETAPA 4) passou a dizer o que é | Nenhum sobre o código: só comentário | Diff de `srv/` conferido só em comentários |
| F10 | 6 | Info | A validação de tachado (`grep -n "~~"`) acertava uma linha da CONSOLIDADA que já existia no HEAD: a `DT-CTX-AUDITORIA-FRONT-RESIDUO-01` cita o símbolo dentro de um padrão de busca, `(~~)?`. Não é tachado | A validação reprovaria o estado certo | Trocada por `grep -nE "~~[[:alnum:]]"`, que só acerta texto tachado |
| F11 | 8 | Info | A triagem do PROMPT estava prescrita antes do marco na RESOLVIDA, que ela mesma confere: rodada nessa ordem, reprovou só essa linha. Rodada depois do marco, saiu com exit 0 | Ordem de passos | A ordem da 8.3 foi corrigida |
| F4 | derivação | Info | O `README.txt` do anexo `docs/work/anexos/PLAN_CTX_IA_NARRATIVA/` descreve a IA-F2a como parada e aponta o PROMPT de grounding em `docs/work/` (está em `done/`) | Anexo com estado vencido | Fora do inventário (Diretiva 8); o anexo é evidência datada |

### Dívida Técnica

| # | Etapa | Descrição | Prioridade | Justificativa |
|---|---|---|---|---|
| — | — | Nenhuma além das três da §40, que nascem do desenho do PLAN | — | — |
