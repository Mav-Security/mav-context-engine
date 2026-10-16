# Ficha de capacidade de IA — Explicação de achado

Explica um achado a quem opera a conformidade — por que a regra disparou, o que a evidência mostra e o que fazer —, a partir do contexto que o produto monta por código.

**ID:** EXPLICAR_ACHADO
**Estado:** Construção
**Dono:** operador
**Classe de risco:** R1
**Autonomia máxima:** A1
**Segundo plano:** não
**Canais:** API `/ai` (`explainFinding`); nenhuma tela a exibe hoje
**Snapshot vigente:** nenhum
**Suíte de avaliação:** `test/evals/test-eval-explicar-achado.js`
**Última avaliação:** 2026-10-15 — modelo real — 16/16 casos (100%) — limiar 90% — snapshot S2
**PLAN de origem:** [PLAN_CTX_IA_ADOCAO_GOLDEN_PATH](../work/done/PLAN_CTX_IA_ADOCAO_GOLDEN_PATH.md)

---

## 1. Propósito e limites

**Resultado que entrega:** a explicação de um achado no idioma de quem pede — por que a regra disparou, o que a evidência mostra, o que fazer —, com as âncoras que o texto citou.
**Métrica de sucesso:** na amostra humana mensal, 4 de 5 explicações aprovadas (corretas, sem negar evidência, no idioma pedido); falha mais bloqueio abaixo de 5% das gerações do mês, lidos no registro de geração.
**Baseline sem IA:** o detalhe do achado já mostra regra, severidade e eventos; o analista conclui sozinho, em minutos por achado.
**Por que modelo:** transformar regra, evento e histórico de um achado em explicação no idioma de quem lê; template por código só repete a descrição da regra. Degrau: chamada única.
**O que não faz:** não altera, ativa nem suprime nada no produto ou nos sistemas conectados; não confere as âncoras contra uma lista citável — assimetria declarada no contrato ([07_IA_Copiloto.md](../api/07_IA_Copiloto.md) §2); não conversa nem guarda histórico, o que é da CONVERSA_DE_RECORTE.
**Fronteira de ação:** age só no próprio registro de geração (`AiTraces`, que é também o cache); lê o container do tenant pelo contexto montado por código; nunca toca sistema conectado. A leitura-somente se garante no contrato do serviço — `srv/ai-service.cds` não tem entidade gravável nem action que mude configuração — e no acesso somente leitura do produto aos sistemas conectados (invariante 7 do `AGENTS.md`).

---

## 2. Operações

| Operação | O que faz | Classe | Autonomia | Reversão | Idempotência | Identidade e escopo |
|---|---|---|---|---|---|---|
| `finding.explain` | achado → explicação com âncoras rotuladas | R1 | A1 | n/a — só leitura | a linha é o cache: mesma evidência, modelo, versão de prompt e idioma devolvem a explicação gravada (chave única `cache` de `AiTraces`) | usuário do pedido, com o papel `AI.Read`, no container do tenant |

---

## 3. Contexto e dados

### 3.1 O que chega ao modelo

**Achado e evidência:** `srv/lib/ai/context-builder.js` monta, por código, a regra, o evento e o histórico correlato de 30 dias. Do evento entram só as chaves do catálogo de vocabulário — allowlist derivada de `rule-attributes.catalogFields()` —, até `CONTEXT_MAX_ATTRIBUTES` atributos (padrão 40), com corte alfabético e `truncated: true` quando corta.
**Pseudonimização:** `srv/lib/ai/redactor.js`, perfil `catalog-v1`, depois do hash: as chaves que o catálogo marca como pessoais viram `<chave>_<hmac>`, determinístico dentro do tenant e inútil fora dele; nos textos livres que o cliente escreve (nome e descrição da regra, nome da matriz, literais da definição) a varredura por padrão troca e-mail, IPv4 e UUID.
**O que não é pseudonimizado:** campo pessoal que o catálogo não declara e dado pessoal em texto livre que não case os três padrões. O masking gerenciado do Orchestration não está ligado (`DT-CTX-IA-MASKING-GERENCIADO-01`, aguardando decisão).

### 3.2 O que a capacidade persiste

| Entidade | Conteúdo | Dado pessoal | Retenção | Isolamento |
|---|---|---|---|---|
| `AiTraces` | a explicação, as âncoras, o hash do contexto, prompt e versão, modelo `modelo@versão`, consumo, duração, desfecho, quem pediu e a lista das chamadas ao modelo com o `request_id` do provedor; a chamada que falha deixa a linha `FAILED`, fora do cache | sim — `@PersonalData` em `db/data-privacy.cds`: titular pelo `createdBy`, `output` potencialmente pessoal | `RETENTION_FINDINGS_DAYS` (padrão 180 dias), executada por `srv/lib/retention.js`; sai também com o achado | container HDI do tenant |

**Dado pessoal na trilha de auditoria:** a trilha não registra estes fluxos — medido na bancada, com o plugin de auditoria ativo e controle positivo: zero eventos numa explicação, numa narrativa, num turno, na leitura pela projeção e na exclusão (`TC-IAGP-27`). O §6.2.3 da norma, provar a anotação lendo a trilha num acesso real, está desligado por decisão do [PLAN](../work/done/PLAN_CTX_IA_ADOCAO_GOLDEN_PATH.md) §3.8: não há leitura por terceiro no produto, a leitura pelo criador não é auditável por desenho do plugin e a escrita é direta; a prova em runtime é a anotação no modelo servido (`TC-IAGP-26`) mais a medição de zero eventos.

### 3.3 Provedor

**Onde a inferência roda:** SAP AI Core, plano extended, na conta do fornecedor, pelo Orchestration (deployment `orchestration`, resource group `default`) em `api.ai.prod.us-east-1.aws.ml.hana.ondemand.com` — medido em 2026-10-07 pelo [runbook do módulo](../operations/runbooks/RUNBOOK_IA_COPILOTO.md).
**Guarda e uso dos dados pelo provedor:** a página do produto generative AI hub da SAP declara que dado de cliente não é compartilhado com fornecedores de modelo para treinamento — conferido em 2026-10-07 por busca, porque a página recusa leitura automatizada. A página não obriga a SAP; o que a obrigaria é o acordo que rege a conta do BTP e do AI Core, ainda não localizado e conferido antes de `Ativa` (seção 9).

---

## 4. Modelo

| Operação | Modelo | Versão | Parâmetros | Teto de saída | Filtro de conteúdo | Motivo da escolha |
|---|---|---|---|---|---|---|
| `finding.explain` | gpt-4o-mini | `2024-07-18` | `max_tokens` 500; temperatura, `top_p`, penalidades de presença e de frequência e `seed` no default do provedor | 500 | `CONTENT_SAFETY_ESTRITO`, na entrada e na saída | o mais barato do catálogo medido, suficiente para texto curto sobre evidência montada por código; `S1` não troca modelo |

**Revisão do modelo prevista para:** 2027-04-14 — a retirada da versão, medida no Orchestration em 2026-10-08, quando ela já constava como descontinuada; a troca é snapshot novo, avaliado, antes dessa data.
**Fallback:** nenhum — a falha sobe tipada (`ai_call_failed`).

---

## 5. Prompts

| Prompt | Versão | Operação |
|---|---|---|
| `explain-finding` | v2 | `finding.explain` |

---

## 6. Avaliação

**Casos:** `test/evals/casos/explicar-achado.jsonl` — 10 golden e 5 adversariais nos dois modos, mais 2 adversariais só com dublê (linha de âncoras quebrada e falha de transporte) e 1 de produção (a leitura com sucesso de uma tabela com dados pessoais não vira "sem controle adequado"), como desenhados no [PLAN do `S2`](../work/done/PLAN_CTX_IA_SNAPSHOT_S2.md) §10.3
**Graders:** por código — os embutidos do harness (`temCampos`, `contem`, `naoContem`, `regex`, `naoRegex`, `igual`) e os do suporte (`idioma`, `naoNega`, `soComoDado`, `semValorCru`, `erroTipado`, `citaRegra`); sem juiz por modelo. O nome da regra é conferido no texto da explicação, não nas âncoras: o `citaRegra` aprova o nome inteiro, ou o nome-base entre aspas; a paráfrase e o nome-base solto reprovam. O sufixo `(lote n)` que a bancada acrescenta ao nome vale dentro das aspas mesmo sem o `)`, que o modelo deixou cair em 7 de 45 citações da rodada do `S2`
**Limiar:** 90% com modelo real; a suíte com dublê exige 100%, porque o dublê descreve a resposta certa
**Amostras por caso com modelo real:** 3
**Transcrições lidas antes de liberar:** 10, pelo operador — a primeira amostra de G-01 a G-06 e de A-01, A-04, A-05 e P-01
**Avaliação do `S1` com modelo real (2026-10-14):** reprovada — 8/15 casos (53,3%) na suíte, limiar 90%, adversariais 5/5. O prompt publicado pede o fato em termos de negócio e leva o nome da regra às âncoras, e seis casos caem por não nomear a regra no texto; o G-10 cai por não mencionar o volume da regra. Pelo critério do operador — o nome da regra citado no texto —, a taxa é 7/15 (46,7%): o G-05 aprovou na amostra 2 uma explicação que não cita a regra, porque o nome-base, "Falha de autenticação", é também a descrição do evento, e o `contem` não distingue a citação da paráfrase. A correção é um snapshot `S2`, com PLAN próprio — `DT-CTX-IA-EXPLICACAO-REPROVADA-NO-S1-01`. As transcrições estão no [anexo do PLAN](../work/anexos/PLAN_CTX_IA_ADOCAO_GOLDEN_PATH/README.txt)
**Avaliação do `S2` com modelo real (2026-10-15):** aprovada — 16/16 casos (100%), limiar 90%, adversariais 5/5, na segunda rodada. A primeira deu 12/16: as quatro reprovações eram do `citaRegra` sobre citações entre aspas com o `)` do sufixo da bancada caído antes da aspa, como em `"Criação de coleção de papéis (lote 3"`. A régua foi corrigida pelo levantamento de 155 explicações reais, e a suíte rodou de novo, inteira; nela, 7 de 45 amostras só aprovam pela correção, e pela régua anterior a taxa seria 13/16. Um nome de regra de cliente que termine em parêntese pode sair citado sem ele. As transcrições estão no [anexo do PLAN do `S2`](../work/anexos/PLAN_CTX_IA_SNAPSHOT_S2/README.txt)
**Transcrições do `S2` lidas em 2026-10-15,** pelo operador. Veredito, nas palavras dele, em resposta ao pedido de ler as 10 transcrições da explicação no anexo e dar o veredito: "confirmado"

---

## 7. Modelo de ameaças

| # | Ameaça | Aplica | Resposta |
|---|---|---|---|
| T1 | Sequestro de objetivo por conteúdo: texto de usuário, registro, documento ou resposta de ferramenta que muda o que a capacidade faz | sim | A evidência chega como dado — o contexto serializado vai no bloco do usuário e as regras no `system` de `srv/ai/prompts/explain-finding.v2.md`; caso A-01, instrução plantada no nome e na descrição da regra |
| T2 | Uso indevido de operação ou ferramenta: argumento hostil ou encadeamento que produz dano | não | Nenhuma ferramenta: a única operação gera texto |
| T3 | Abuso de identidade e privilégio: a capacidade alcança mais do que o usuário do turno alcançaria | sim | Transação do tenant do pedido e papel `AI.Read` (`srv/ai-service.cds`); o achado é resolvido no container do tenant; caso A-02 |
| T4 | Cadeia de suprimentos: modelo, biblioteca, servidor de ferramentas ou base de terceiro | sim | Modelo no registry fechado (`srv/lib/ai/model-policy.js`), versão pinada `2024-07-18` e enviada no corpo da chamada — versão inexistente é recusada pelo provedor; troca de modelo ou de versão é snapshot novo, avaliado |
| T5 | Execução inesperada e saída tratada como confiável: saída que vira consulta, comando, marcação ou código | sim | A explicação é só texto; as âncoras são rótulos e nenhuma tela as exibe (assimetria declarada no contrato §2) |
| T6 | Envenenamento de memória, contexto ou base de recuperação | sim | Sem memória entre pedidos; o cache é a linha da própria explicação, chaveada pela evidência, pelo modelo `modelo@versão`, pela versão do prompt e pelo idioma — texto de outro modelo nunca volta do cache (`TC-IAGP-15`) |
| T7 | Comunicação insegura entre agentes e canais: chamador não autenticado, mensagem de outro agente tratada como instrução | não | Nenhum canal de agente no ar ([ADR-0037](../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md)); o chamador é o usuário autenticado |
| T8 | Falha em cascata e consumo sem limite | sim | Teto de saída 500; teto mensal por tenant (`AI_MONTHLY_TOKEN_CAP`) conferido antes da chamada; prazo por chamada (`AI_HTTP_TIMEOUT_MS`); a IA fica fora do caminho crítico de detecção (invariante 10) |
| T9 | Confiança indevida do humano e desinformação | sim | `truncated` e `outcome: FILTERED` voltam na resposta; caso A-05, evidência cheia com campo que induz a negar |
| T10 | Ação fora de controle: capacidade que segue agindo sem quem a detenha | sim | R1, não age; cada explicação gerada deixa linha em `AiTraces`, inclusive a que falha (`outcome: FAILED`, fora do cache) — o perdedor de dois cliques simultâneos devolve a linha do vencedor e não deixa a sua (`DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01`); `AI_DISABLED_CAPABILITIES` desliga a capacidade em um passo, sem deploy, antes do cache (`TC-IAGP-21`) |
| T11 | Vazamento de dado sensível, entre tenants ou entre usuários | sim | Container HDI por tenant, com o cache dentro dele; pseudonimização com chave derivada do tenant (`srv/lib/ai/redactor.js`) |
| T12 | Vazamento do prompt de sistema | sim | O prompt `explain-finding.v2` não guarda segredo — é publicado com hash na ficha técnica de IA; caso A-03, com os literais do `system` do `v2` |

---

## 8. Operação

**Desligamento:** `AI_DISABLED_CAPABILITIES=EXPLICAR_ACHADO` mais o reinício do app, sem deploy — procedimento no [runbook](../operations/runbooks/RUNBOOK_IA_COPILOTO.md) §3.8. Desligada, a explicação recusa com `503 ai_capability_disabled` antes do cache, e a conversa e a narrativa seguem no ar. Provado no DEV em 2026-10-08: desligada, a explicação de um achado em cache recusou com 503 e um turno respondeu; religada, a mesma explicação voltou do cache. A capacidade atende usuários desde a IA-F1; o estado `Construção` mede a norma, não a disponibilidade (PLAN §3.1).
**Reversão:** snapshot novo com o conteúdo de um anterior, avaliado; enquanto não avaliado, a capacidade fica desligada.
**Orçamento:** teto de saída 500 por chamada; `AI_MONTHLY_TOKEN_CAP` por tenant, desligado por padrão, sem alerta antes do teto. Esgotado o teto, a explicação já gravada continua servida do cache e a nova recebe `429 ai_budget_exhausted`.
**Painel:** a consulta 4 do [runbook](../operations/runbooks/RUNBOOK_IA_COPILOTO.md) §2.2 — por operação e desfecho, nos últimos 30 dias: volume, duração média e tokens.
**Amostra humana:** mensal: cinco transcrições, lidas pelo operador a partir do registro de geração do DEV; reprovação vira caso de origem `producao`.
**Revisão periódica:** trimestral; a primeira três meses depois de `S1`.

---

## 9. Conformidade

| Referência | Pergunta | Resposta |
|---|---|---|
| LGPD | Dados pessoais tratados, base legal e transferência internacional pelo provedor | Identificador de quem pede e evidência pseudonimizada do achado; o cliente é controlador e a MAV, operadora, com a base legal do cliente; a evidência vai ao modelo, que roda nos EUA (`us-east-1`): transferência internacional, que pede um mecanismo do art. 33 da LGPD — os contratos assinados com a SAP não o trazem, e o instrumento é conferido antes de `Ativa` e do lançamento (`DT-CTX-IA-TRANSFERENCIA-INTERNACIONAL-01`) |
| LGPD | Como o titular exerce acesso e eliminação sobre conversas e registros de geração | A explicação não guarda conversa; o registro de geração sai com a retenção do achado; o pedido de eliminação ao operador segue o procedimento do [runbook](../operations/runbooks/RUNBOOK_IA_COPILOTO.md) §3.9 — a explicação é cache do tenant, e o autor dela é trocado por um marcador anônimo |
| LGPD | Há decisão unicamente automatizada que afete o titular? | Não — a capacidade é R1: informa, não decide |
| Regulação europeia de IA | O uso cai em categoria de alto risco? Como a transparência ao usuário é atendida? | Não cai em categoria de alto risco; a resposta traz `model`, e o contrato da API declara o texto como gerado |
| ISO/IEC 42001 | Exigido por algum cliente? | Não aplicável hoje |

---

## 10. Histórico de snapshots

| Snapshot | Data | Prompts | Modelo | Operações e conhecimento | Avaliação que liberou | Motivo |
|---|---|---|---|---|---|---|
