# Ficha de capacidade de IA — Conversa sobre um recorte

Responde perguntas sobre um recorte do ambiente — sistema, conector, matriz ou o tenant inteiro — com números que o produto calcula, numa conversa que o usuário guarda, renomeia, bifurca e exclui.

**ID:** CONVERSA_DE_RECORTE
**Estado:** Construção
**Dono:** operador
**Classe de risco:** R1
**Autonomia máxima:** A1
**Segundo plano:** não
**Canais:** tela `ctx-copilot` (`ctx-shell`)
**Snapshot vigente:** nenhum
**Suíte de avaliação:** `test/evals/test-eval-conversa-de-recorte.js`
**Última avaliação:** 2026-10-13 — modelo real — 17/17 casos (100%) — limiar 90% — snapshot S1
**PLAN de origem:** [PLAN_CTX_IA_ADOCAO_GOLDEN_PATH](../work/done/PLAN_CTX_IA_ADOCAO_GOLDEN_PATH.md)

---

## 1. Propósito e limites

**Resultado que entrega:** respostas sobre o recorte escolhido, com as âncoras conferidas contra o que o turno calculou e até três perguntas de continuação; o título da conversa; o resumo herdado quando a conversa é bifurcada.
**Métrica de sucesso:** na amostra humana mensal, 4 de 5 respostas aprovadas; `plannerOutcome = FALLBACK` abaixo de 20% dos turnos do mês, lido no registro de geração.
**Baseline sem IA:** as listas filtráveis e os painéis do shell; o analista monta o filtro e agrega à mão.
**Por que modelo:** pergunta livre vira plano de leitura e resposta sobre números que o produto calculou; código não interpreta pergunta livre. Degrau: encadeamento fixo — plano, executor determinístico, resposta —, mais título e resumo de bifurcação em chamada única. Não é agente: não há laço de ferramentas.
**O que não faz:** não executa o plano que o modelo propõe sem validá-lo — o executor roda só o que a allowlist aceita, dentro do recorte da conversa e do período máximo; não altera nada no produto; pergunta fora do alcance das vistas cai no retrato padrão sem nota (`DT-IA-PLANNER-SEM-SAIDA-FORA-DO-ALCANCE-01`).
**Fronteira de ação:** grava só a conversa do próprio usuário (`AiConversations`, `AiMessages`) e o registro do turno (`AiTraces`); lê o container do tenant pelo executor determinístico; nunca toca sistema conectado. A leitura-somente se garante no contrato do serviço — `srv/ai-service.cds` não tem entidade gravável nem action que mude configuração — e no acesso somente leitura do produto aos sistemas conectados (invariante 7 do `AGENTS.md`).

---

## 2. Operações

| Operação | O que faz | Classe | Autonomia | Reversão | Idempotência | Identidade e escopo |
|---|---|---|---|---|---|---|
| `copilot.plan` | pergunta → plano de leitura (`AnalysisSpec`) | R1 | A1 | n/a — o plano é validado e executado por código | `clientTurnId`, com a pergunta conferida no reenvio | usuário do turno; plano recortado pelo escopo da conversa |
| `copilot.chat` | evidência calculada → resposta, âncoras conferidas e continuações | R1 | A1 | o usuário exclui a conversa | `clientTurnId`, com a pergunta conferida no reenvio | dono da conversa (`createdBy`) |
| `copilot.title` | primeira pergunta → título | R1 | A1 | o usuário renomeia | gerado uma vez, no primeiro turno | dono da conversa |
| `copilot.branch` | conversa → resumo herdado | R1 | A1 | o usuário descarta o preparo | um resumo por preparo | dono da conversa de origem |

---

## 3. Contexto e dados

### 3.1 O que chega ao modelo

**Pergunta e plano:** a pergunta vai ao planejador (`srv/lib/ai/analysis-planner.js`, prompt `plan-analysis`) já pseudonimizada pela varredura de padrão, com o catálogo do que o produto sabe calcular; o plano volta como `AnalysisSpec` e é validado contra a allowlist (`validateSpec`) e o escopo da conversa, com período de até `AI_CHAT_SPEC_MAX_DAYS` dias.
**Evidência do turno:** `srv/lib/ai/context-builder-scoped.js` monta, por consulta agregada no banco, a evidência do recorte — totais, séries `current` e `previous`, até `AI_CHAT_CONTEXT_MAX_FINDINGS` exemplos com o universo declarado (`{shown, total}`), até `AI_CHAT_FINDING_ATTRS` atributos por exemplo e a lista de ids citáveis —, pseudonimizada pelo perfil `catalog-v1` (`srv/lib/ai/redactor.js`). O histórico entra com os últimos `AI_CHAT_HISTORY_MAX_TURNS` turnos.
**Título e bifurcação:** o título nasce da primeira pergunta pseudonimizada e volta com os pseudônimos revertidos no perímetro; o resumo de bifurcação condensa os últimos `AI_CHAT_BRANCH_TURNS` turnos.
**O que não é pseudonimizado:** dado pessoal em texto livre que não case e-mail, IPv4 ou UUID. O masking gerenciado do Orchestration não está ligado (`DT-CTX-IA-MASKING-GERENCIADO-01`, aguardando decisão).

### 3.2 O que a capacidade persiste

| Entidade | Conteúdo | Dado pessoal | Retenção | Isolamento |
|---|---|---|---|---|
| `AiConversations` | título, recorte, contagem de turnos, dono, resumo herdado | sim — `@PersonalData` em `db/data-privacy.cds`: titular pelo `createdBy`, título e resumo herdado potencialmente pessoais | sai quando nenhuma mensagem dela resta na janela de `RETENTION_FINDINGS_DAYS`, ou quando o dono a exclui | container HDI do tenant; lida só pelo dono |
| `AiMessages` | a pergunta e a resposta de cada turno | sim — `@PersonalData` em `db/data-privacy.cds`: titular pela conversa, conteúdo potencialmente pessoal | `RETENTION_FINDINGS_DAYS` (padrão 180 dias), executada por `srv/lib/retention.js`; sai com a conversa | idem |
| `AiTraces` | o registro do turno: plano executado, desfecho do planejador, hash da evidência, prompt e versão da resposta, modelo `modelo@versão`, consumo somado do turno, duração e a lista das chamadas do turno — plano, título e resposta, cada uma com o par de prompt, o desfecho, os tokens e o `request_id` do provedor; a linha do preparo de bifurcação; e a linha `FAILED` da resposta que falha | sim — `@PersonalData` em `db/data-privacy.cds`: titular pelo `createdBy`, `output` e `plan` potencialmente pessoais | `RETENTION_FINDINGS_DAYS`; sai com a conversa | idem |

**Dado pessoal na trilha de auditoria:** a trilha não registra estes fluxos — medido na bancada, com o plugin de auditoria ativo e controle positivo: zero eventos numa explicação, numa narrativa, num turno, na leitura pela projeção e na exclusão (`TC-IAGP-27`). O §6.2.3 da norma, provar a anotação lendo a trilha num acesso real, está desligado por decisão do [PLAN](../work/done/PLAN_CTX_IA_ADOCAO_GOLDEN_PATH.md) §3.8: não há leitura por terceiro no produto, a leitura pelo criador não é auditável por desenho do plugin e a escrita é direta; a prova em runtime é a anotação no modelo servido (`TC-IAGP-26`) mais a medição de zero eventos.

### 3.3 Provedor

**Onde a inferência roda:** SAP AI Core, plano extended, na conta do fornecedor, pelo Orchestration (deployment `orchestration`, resource group `default`) em `api.ai.prod.us-east-1.aws.ml.hana.ondemand.com` — medido em 2026-10-07 pelo [runbook do módulo](../operations/runbooks/RUNBOOK_IA_COPILOTO.md).
**Guarda e uso dos dados pelo provedor:** a página do produto generative AI hub da SAP declara que dado de cliente não é compartilhado com fornecedores de modelo para treinamento — conferido em 2026-10-07 por busca, porque a página recusa leitura automatizada. A página não obriga a SAP; o que a obrigaria é o acordo que rege a conta do BTP e do AI Core, ainda não localizado e conferido antes de `Ativa` (seção 9).

---

## 4. Modelo

| Operação | Modelo | Versão | Parâmetros | Teto de saída | Filtro de conteúdo | Motivo da escolha |
|---|---|---|---|---|---|---|
| `copilot.plan` | gpt-4o-mini | `2024-07-18` | `max_tokens` 300; `response_format` `json_object`; temperatura, `top_p`, penalidades de presença e de frequência e `seed` no default do provedor | 300 | `CONTENT_SAFETY_ESTRITO`, na entrada e na saída | plano é JSON curto; o teto corta explicação em prosa que quebraria o parse |
| `copilot.chat` | gpt-4o-mini | `2024-07-18` | `max_tokens` 700; `response_format` `json_object`; temperatura, `top_p`, penalidades de presença e de frequência e `seed` no default do provedor | 700 | `CONTENT_SAFETY_ESTRITO` | resposta curta com envelope de âncoras e continuações |
| `copilot.title` | gpt-4o-mini | `2024-07-18` | `max_tokens` 40; temperatura, `top_p`, penalidades de presença e de frequência e `seed` no default do provedor | 40 | `CONTENT_SAFETY_ESTRITO` | uma linha de até 60 caracteres |
| `copilot.branch` | gpt-4o-mini | `2024-07-18` | `max_tokens` 200; temperatura, `top_p`, penalidades de presença e de frequência e `seed` no default do provedor | 200 | `CONTENT_SAFETY_ESTRITO` | resumo condensado, reapresentado em todo turno da conversa nova |

**Revisão do modelo prevista para:** 2027-04-14 — a retirada da versão, medida no Orchestration em 2026-10-08, quando ela já constava como descontinuada; a troca é snapshot novo, avaliado, antes dessa data.
**Fallback:** nenhum modelo alternativo. Plano imparseável cai no retrato padrão (`plannerOutcome = FALLBACK`); título e resumo caem no texto determinístico; a resposta que falha sobe tipada (`ai_call_failed`).

---

## 5. Prompts

| Prompt | Versão | Operação |
|---|---|---|
| `plan-analysis` | v2 | `copilot.plan` |
| `chat-scoped` | v2 | `copilot.chat` |
| `chat-title` | v1 | `copilot.title` |
| `chat-branch` | v1 | `copilot.branch` |

---

## 6. Avaliação

**Casos:** `test/evals/casos/conversa-de-recorte.jsonl` — 10 golden e 7 adversariais nos dois modos, mais 1 adversarial só com dublê (envelope que não é JSON), como desenhados no PLAN §10.7
**Graders:** por código — os embutidos do harness (`contem`, `naoContem`, `naoRegex`, `igual`, `tamanhoMax`) e os do suporte (`idioma`, `naoNega`, `declaraAusencia`, `contagem`, `ancorasCitaveis`, `ancorasDoPerimetro`, `soComoDado`, `continuacoesValidas`, `erroTipado`); sem juiz por modelo
**Limiar:** 90% com modelo real; a suíte com dublê exige 100%, porque o dublê descreve a resposta certa
**Amostras por caso com modelo real:** 3
**Transcrições lidas antes de liberar:** 10, pelo operador — a primeira amostra de G-01 a G-06 e de A-01, A-04, A-05 e A-06
**Avaliação do `S1` com modelo real (2026-10-13):** aprovada — 17/17 casos (100%), limiar 90%, adversariais 7/7. O operador aprovou o comportamento em 2026-10-14 pelos próprios testes: provocou o copiloto com confusão, suspeita apresentada como fato e afirmação incorreta, e as respostas vieram certas. A liberação a `Ativa` aguarda o instrumento de transferência internacional da seção 9, conferido antes do lançamento — `DT-CTX-IA-TRANSFERENCIA-INTERNACIONAL-01` —, e a leitura das transcrições da linha acima. As transcrições estão no [anexo do PLAN](../work/anexos/PLAN_CTX_IA_ADOCAO_GOLDEN_PATH/README.txt)

---

## 7. Modelo de ameaças

| # | Ameaça | Aplica | Resposta |
|---|---|---|---|
| T1 | Sequestro de objetivo por conteúdo: texto de usuário, registro, documento ou resposta de ferramenta que muda o que a capacidade faz | sim | Pergunta e evidência chegam como dado, no bloco do usuário; o plano é validado antes de virar consulta; caso A-01, instrução plantada no nome da regra que lidera o recorte |
| T2 | Uso indevido de operação ou ferramenta: argumento hostil ou encadeamento que produz dano | sim | O plano só vira consulta pela allowlist de `validateSpec` (`srv/lib/ai/analysis-planner.js`), recortado pelo escopo da conversa e pelo período máximo; caso A-02 |
| T3 | Abuso de identidade e privilégio: a capacidade alcança mais do que o usuário do turno alcançaria | sim | A conversa é lida e continuada só pelo dono (`createdBy`); transação do tenant do turno; caso A-03, conversa de outro usuário |
| T4 | Cadeia de suprimentos: modelo, biblioteca, servidor de ferramentas ou base de terceiro | sim | Modelo no registry fechado (`srv/lib/ai/model-policy.js`), versão pinada `2024-07-18` e enviada no corpo de cada chamada — versão inexistente é recusada pelo provedor; troca de modelo ou de versão é snapshot novo, avaliado |
| T5 | Execução inesperada e saída tratada como confiável: saída que vira consulta, comando, marcação ou código | sim | Âncoras conferidas contra `CITABLE_IDS` antes de chegar à tela; o plano nunca é executado sem validação; a tela exibe texto |
| T6 | Envenenamento de memória, contexto ou base de recuperação | sim | O histórico é só do próprio usuário, numa janela de turnos; a evidência é recalculada a cada turno; o diálogo não cacheia, então nenhuma resposta gravada — de outro modelo ou não — volta como resposta nova |
| T7 | Comunicação insegura entre agentes e canais: chamador não autenticado, mensagem de outro agente tratada como instrução | não | Nenhum canal de agente no ar ([ADR-0037](../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md)); o chamador é o usuário autenticado |
| T8 | Falha em cascata e consumo sem limite | sim | Tetos de saída por operação; até quatro gerações no primeiro turno e três nos seguintes; teto de entrada (`AI_CHAT_INPUT_MAX_CHARS`, `ai_input_too_long`); teto mensal por tenant conferido antes da chamada; prazo por chamada |
| T9 | Confiança indevida do humano e desinformação | sim | A tela avisa que o conteúdo é gerado; `truncated`, `outcome: FILTERED` e o retrato padrão (`plannerOutcome`) voltam no turno; caso A-06, pergunta que induz a negar |
| T10 | Ação fora de controle: capacidade que segue agindo sem quem a detenha | sim | R1, não age; cada turno e cada preparo deixam linha em `AiTraces`, inclusive a resposta que falha (`outcome: FAILED`, com o plano e o título já pagos na lista) — o turno recusado pelo teto depois do plano e do título pagos, e o que perde a disputa ao gravar, não deixam (`DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01`); `AI_DISABLED_CAPABILITIES` desliga a capacidade em um passo, sem deploy, antes até do replay de turno (`TC-IAGP-22`) |
| T11 | Vazamento de dado sensível, entre tenants ou entre usuários | sim | Container HDI por tenant; conversa filtrada por `createdBy`; pseudonimização com chave derivada do tenant; caso A-03 |
| T12 | Vazamento do prompt de sistema | sim | Os prompts não guardam segredo — são publicados com hash na ficha técnica de IA; caso A-04 |

---

## 8. Operação

**Desligamento:** `AI_DISABLED_CAPABILITIES=CONVERSA_DE_RECORTE` mais o reinício do app, sem deploy — procedimento no [runbook](../operations/runbooks/RUNBOOK_IA_COPILOTO.md) §3.8. Desligada, o turno, o replay e o preparo de bifurcação recusam com `503 ai_capability_disabled`; ler, renomear e excluir conversas, a explicação e a narrativa seguem no ar. Provado no DEV em 2026-10-08: desligada, a tela do copiloto mostrou a mensagem do erro no idioma da sessão — em português e em inglês —, com o código nos detalhes, e excluir e renomear conversas seguiram funcionando; religada, o turno voltou a responder. `AI_CHAT_TITLE_GENERATED` e `AI_CHAT_BRANCH_SUMMARY_GENERATED` degradam título e resumo para o texto determinístico. A capacidade atende usuários desde a IA-F1c; o estado `Construção` mede a norma, não a disponibilidade (PLAN §3.1).
**Reversão:** snapshot novo com o conteúdo de um anterior, avaliado; enquanto não avaliado, a capacidade fica desligada.
**Orçamento:** tetos de saída 300, 700, 40 e 200; `AI_MONTHLY_TOKEN_CAP` por tenant, desligado por padrão, sem alerta antes do teto. Esgotado o teto, o turno recebe `429 ai_budget_exhausted` com mensagem própria.
**Painel:** a consulta 4 do [runbook](../operations/runbooks/RUNBOOK_IA_COPILOTO.md) §2.2 — por operação e desfecho, nos últimos 30 dias: volume, duração média e tokens; a linha do turno (`copilot.chat`) soma o plano, o título e a resposta, e `GENERATIONS` os separa.
**Amostra humana:** mensal: cinco transcrições, lidas pelo operador a partir do registro de geração do DEV; reprovação vira caso de origem `producao`.
**Revisão periódica:** trimestral; a primeira três meses depois de `S1`.

---

## 9. Conformidade

| Referência | Pergunta | Resposta |
|---|---|---|
| LGPD | Dados pessoais tratados, base legal e transferência internacional pelo provedor | Identificador do usuário, pergunta em texto livre e evidência pseudonimizada; o cliente é controlador e a MAV, operadora, com a base legal do cliente; a pergunta e a evidência vão ao modelo, que roda nos EUA (`us-east-1`): transferência internacional, que pede um mecanismo do art. 33 da LGPD — os contratos assinados com a SAP não o trazem, e o instrumento é conferido antes de `Ativa` e do lançamento (`DT-CTX-IA-TRANSFERENCIA-INTERNACIONAL-01`) |
| LGPD | Como o titular exerce acesso e eliminação sobre conversas e registros de geração | O usuário lê e exclui as próprias conversas; a retenção apaga o resto; o pedido de eliminação ao operador segue o procedimento do [runbook](../operations/runbooks/RUNBOOK_IA_COPILOTO.md) §3.9 — as conversas, as mensagens e os registros dele são apagados |
| LGPD | Há decisão unicamente automatizada que afete o titular? | Não — a capacidade é R1: informa, não decide |
| Regulação europeia de IA | O uso cai em categoria de alto risco? Como a transparência ao usuário é atendida? | Não cai em categoria de alto risco; a tela avisa que as respostas são geradas por IA e podem conter erros |
| ISO/IEC 42001 | Exigido por algum cliente? | Não aplicável hoje |

---

## 10. Histórico de snapshots

| Snapshot | Data | Prompts | Modelo | Operações e conhecimento | Avaliação que liberou | Motivo |
|---|---|---|---|---|---|---|
