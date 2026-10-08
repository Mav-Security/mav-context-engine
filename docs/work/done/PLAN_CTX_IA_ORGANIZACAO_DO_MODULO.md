# PLAN — Organização do módulo de IA: sedes, catálogo de operações e higiene dos documentos vivos

**TL;DR:** Dar ao módulo de IA do produto (copiloto e tudo o que chama modelo) uma organização que uma pessoa dedicada consiga operar sem percorrer doze lugares: uma linha própria na tabela de frentes do `AGENTS.md` com o perímetro, a porta de entrada e as convenções de nome; o documento funcional `07_Motor_de_IA_Embarcado.md`, projetado desde a IA-F1 e nunca escrito; um runbook do módulo, que recebe o "como investigar" hoje embutido no texto de arquitetura; o conceito de **catálogo de operações** explicado em um lugar só — as três naturezas (geração, consulta, ação), onde cada uma vive hoje e como a terceira nasce na agência, sem uma linha de código nova; e a higiene dos documentos vivos do módulo: backlog só nos registros de dívida, história só no git e em `done/`, nenhum "antes era / agora é" em documento, comentário ou contrato. Resultado observável: `npm run lint:docs` verde com os dois documentos novos indexados; os greps de narrativa histórica nos arquivos do módulo sem saída; as 21 dívidas do módulo sob uma área única, `IA /`, cada uma pendente, aguardando decisão ou represada com gatilho conferível; e `npm test` com o mesmo resultado do baseline, porque nenhum comportamento muda.
**Status:** Executado *(aprovado pelo operador em 2026-10-07 — "PLAN aprovado, gere o PROMPT e pode já iniciar a implementação"; executado no mesmo dia)*
**Responsável:** operador
**Coordenação:** nenhuma
**Dependências:** [ADR-0010](../../architecture/adr/ADR-0010-fronteira-de-acao-da-ia.md), [ADR-0011](../../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md), [ADR-0012](../../architecture/adr/ADR-0012-grounding-gerenciado-vs-corpus.md), [ADR-0037](../../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md), [ADR-0038](../../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md) (decisões que o módulo já segue; este PLAN não as reabre); [PLAN master §10–§11](../PLAN_CTX_MASTER.md) (trilho de IA, Change Gate, classes de ação); [features/guide.md §5](../../features/guide.md) (linha projetada do `07`); invariantes 11, 12 e 12b do [AGENTS.md](../../../AGENTS.md); [DT_GUIDE](../../process/DT_GUIDE.md). Não depende da adoção do golden path de capacidades de IA do template (`tpl:docs/standards/ai-capabilities.md`, versão 1.8.0) — ver P1.
**Escopo:** Docs | Service (somente comentários, sem alteração de comportamento) | Registros de dívida
**Arquivos afetados:**
- `AGENTS.md` — linha nova na tabela *Frentes de mudança*: a camada de IA, com perímetro, porta de entrada e convenções de nome
- `docs/features/07_Motor_de_IA_Embarcado.md` — **NOVO**: o documento funcional do módulo, porta de entrada de quem o opera
- `docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md` — **NOVO**: sintoma → diagnóstico → ação → verificação do módulo
- `docs/architecture/camada-de-ia.md` — §4.1 ganha a terceira superfície; §4.2 nova com as três naturezas do catálogo de operações; §6.3 e §7 saem; §8 vira ponteiro para o runbook; §9 atualizada
- `docs/api/07_IA_Copiloto.md` — §4 reescrita no que é; §4.1/§4.2 reordenadas; bloco *Dívida técnica e planos* criado (obrigatório pelo [api/guide.md §5.10](../../api/guide.md), ausente hoje)
- `srv/ai-service.cds`, `srv/ai-service.js`, `srv/lib/ai/orchestration.js`, `srv/lib/ai/context-builder-scoped.js`, `srv/lib/ai/analysis-planner.js` — só comentários: sai a narrativa de estado anterior e a citação de DT fechada; referência a versão substituída de prompt passa a citar o id
- `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/debt/DIVIDAS_REPRESADAS.md` — três DTs novas (nascem do que hoje é backlog em prosa), área única `IA /` nas 21 do módulo, duas represadas com gatilho, dois gatilhos vencidos reescritos, totais declarados recontados
- `docs/INDEX.md` — regenerado

> ## ✅ EXECUTADO E VALIDADO EM RUNTIME — 2026-10-07 (nota de fecho)
>
> **Entregue e provado:** a linha de frente da camada de IA no `AGENTS.md`; o documento funcional `07_Motor_de_IA_Embarcado.md` (nove seções); o `RUNBOOK_IA_COPILOTO.md` (cinco seções); a `camada-de-ia.md` com as três superfícies, a §4.2 do catálogo de operações e sem §6.3, §7 nem procedimento; o contrato `07_IA_Copiloto.md` com a §4 na voz do que é e o bloco de dívida; os comentários de cinco arquivos de `srv/` sem narrativa nem citação de DT fechada, com o diff de `srv/` conferido só em comentários; e os registros com a §40 (três DTs), as 21 do módulo sob `IA /` e o total recontado, 88 = 79 + 4 + 5. Cadeias: `npm test` → `81 suíte(s): 80 pass, 0 fail, 1 skip`, igual à linha de base; `npm run lint` → exit 0, com os 64 avisos da linha de base; `npm run lint:docs` → exit 0. Runtime: os dois comandos do runbook, copiados do arquivo e rodados no droplet `mav-ctx-srv`, devolveram `host=api.ai.prod.us-east-1.aws.ml.hana.ondemand.com` e `orchestration=RUNNING`; as sete suítes de IA saíram com exit 0; e a mutação `M-IAORG-1` derrubou o `lint-doc-links` na linha exata, com o arquivo restaurado pelo hash.
>
> **O que a execução ensinou sobre ESTE PLAN:** o inventário foi escrito por leitura e saiu incompleto em três eixos, todos corrigidos antes da derivação. Ele contou as dívidas do módulo por prefixo de ID e perdeu quatro que tinham área de IA com ID de outro domínio; deu como aberta uma DT já resolvida que o código citava; e não viu que o texto de arquitetura ainda chamava de "reservado" o grounding que a narrativa já usava. A execução achou mais três trechos da mesma classe, acoplados às linhas inventariadas, e os corrigiu com registro. A lição para o próximo PLAN de higiene: inventário se mede por classe, com o grep que a define — ID de DT citado em `srv/` cruzado com a CONSOLIDADA, palavras de estado vencido, área do registro —, e não pela lista que a leitura produz. O PROMPT também trouxe duas consultas SQL que o HANA recusaria e uma validação de tachado que acertava texto antigo; as duas foram corrigidas na execução (findings F6 e F10 do PROMPT).
>
> **Sucessor:** nenhum PLAN. O que fica: três DTs da §40 da CONSOLIDADA — duas aguardando decisão do operador, uma represada — e dois findings informativos no PROMPT (F3, a nomenclatura de runbook do contrato diverge da prática; F4, o `README.txt` do anexo da IA-F2 descreve um estado vencido). A adoção do golden path de capacidades de IA do template continua decisão do operador.

---

## 0. Premissas — decisões já tomadas (não reabrir na execução)

| # | Premissa | Consequência no desenho |
|---|---|---|
| P1 | **A adoção do golden path de IA do template (1.8.0) não faz parte deste PLAN** — ela espera a revisão do operador, e nada aqui a antecipa nem a contraria | Nenhuma pasta `docs/ai/`, ficha, guarda `lint:ai`, trava de prompts ou suíte de avaliação nasce aqui. Tudo o que este PLAN cria vive nas pastas por tipo que a adoção não ocupa (`features/`, `runbooks/`, `AGENTS.md`, `debt/`). A tabela das três naturezas (§3.2) é explicação técnica em `camada-de-ia.md`; quando a adoção vier, a ficha de cada capacidade é o **contrato** e aponta para ela — não há conflito de sede |
| P2 | **Documento vivo descreve o que É** (invariantes 12 e 12b; [PLAN_GUIDE §7](../../process/PLAN_GUIDE.md)) — história vive no git e em `done/`; backlog vive nos registros de dívida | Todo trecho dos documentos, contratos e comentários do módulo que narra estado anterior ("enquanto a exceção morava aqui", "até esta data", "fecha DT-…") sai ou vira a regra em voz afirmativa. Toda lacuna, pergunta aberta ou desenho sem consumidor que hoje mora em prosa ganha um destino único: DT, limitação por decisão com a sede citada, ou remoção |
| P3 | **Uma regra tem uma sede** (`scripts/lint-regra-uma-sede.js`) | Os documentos novos referenciam ADR, norma e contrato; nunca os reenunciam. O `07` é funcional e aponta; a `camada-de-ia` explica e aponta; o runbook procede e aponta |
| P4 | **Nenhum código de agência nasce aqui** — ordem do master §10 (simulação antes de governança, governança antes de escrita) e invariante 11 (nada sem consumidor entra ativo) | O catálogo de operações é definido como **conceito** e documentado; a natureza *ação* ganha forma e sede declaradas (master §11.4) e o código dela nasce na IA-F4. Nenhum registry vazio, nenhum marcador `PENDENTE-CONSUMIDOR` |
| P5 | **Dentro do perímetro do módulo, só comentários mudam** | O diff dos arquivos `srv/` é restrito a linhas de comentário; `npm test` repete o baseline; `node scripts/gen-openapi.js --check` e `node scripts/gen-ai-factsheet.js --check` continuam verdes (os comentários de documentação do `.cds` não são exportados ao OpenAPI — medido: `grep -c "Explica UM achado" docs/api/openapi/ai-assist.v1.json` → `0`) |
| P6 | **Dívida de código do shell não muda de repositório nesta frente** ([acordo §5](../../process/ACORDO_DE_ENTREGA.md): uma execução edita só o repositório em que roda) | As cinco DTs do módulo cujo código é do `ctx-copilot` ficam nos registros do CTX com a área `IA / ctx-copilot (ctx-shell)`. A mudança de sede delas é **decisão adiada com sede**: PLAN de coordenação em `pf`, aberto pela próxima frente do shell que tocar o `ctx-copilot` |
| P7 | **A biblioteca regulatória e os prompts substituídos não são lixo** | Versões `v1` de `chat-scoped` e `plan-analysis` ficam em `srv/ai/prompts/` enquanto houver trace dentro da retenção que as cite; a regra de baixa é a do padrão de capacidades quando adotado (`tpl:docs/standards/ai-capabilities.md` §8.2). A curadoria do acervo tem sede própria (`content/regulatory-library/README.md`) |

---

## 1. Contexto

### 1.1 Estado atual

**O perímetro do módulo**, nos dois repositórios: `srv/lib/ai/` (14 módulos, 4.905 linhas), `srv/ai/prompts/` (8 arquivos, 4 ids em 2 versões), `srv/ai-service.cds` (406 linhas) e `srv/ai-service.js` (1.700), `content/regulatory-library/` e o manifesto `content/regulatory-library.v1.json`, `mtx/sidecar/lib/ai-rg.js`, as entidades `AiTraces` (`db/schema.cds:1020`), `AiConversations` (`:1130`) e `AiMessages` (`:1173`), oito suítes (`test/lib/test-ai-fundacao.js`, `test-ia-copiloto.js`, `test-ia-conversa.js`, `test-ia-narrativa.js`; `test/integration/test-ai-surface.js`, `test-ai-chat-surface.js`, `test-ai-narrative-surface.js`, `test-ai-e2e.js`), os geradores `scripts/gen-ai-factsheet.js`, `scripts/gen-reglib-manifest.js` e a guarda `scripts/check-prompt-idioma.js`; no shell, `ctx-shell:apps/ctx-copilot/`. A tabela *Frentes de mudança* do `AGENTS.md` (linhas 32–44) não tem linha para essa camada: quem vai tocar a IA não encontra o perímetro nem o documento principal.

**Onde a documentação está**, hoje: a arquitetura em [camada-de-ia.md](../../architecture/camada-de-ia.md) (253 linhas, educativo); as decisões em cinco ADRs; o desenho da agência no [master §11](../PLAN_CTX_MASTER.md); o contrato em [07_IA_Copiloto.md](../../api/07_IA_Copiloto.md); a ficha gerada em [FICHA_TECNICA_IA.md](../../product/FICHA_TECNICA_IA.md); o ambiente no [GUIDE de ativação](../../operations/GUIDE_ATIVACAO_AI_CORE.md); os 13 knobs `AI_*` em [ENVIRONMENT_PARAMS.md](../../runtime/ENVIRONMENT_PARAMS.md), misturados aos demais; nove pares arquivados em `done/` sob dois domínios (`IA_*` e `COPILOT_*`); a tela e as normas de UI no shell. O documento funcional da capacidade, [`07_Motor_de_IA_Embarcado.md`](../../features/guide.md) (linha 53 do guia, projetado "IA-F1+"), não existe: `ls docs/features/07_Motor_de_IA_Embarcado.md` falha. Não existe runbook do módulo; o procedimento de investigação vive na `camada-de-ia.md` §8 (linhas 203–243).

**Backlog e história em prosa**, dentro de documentos vivos:

| Onde | O que há | Classe |
|---|---|---|
| `camada-de-ia.md` §6.3 (linhas 188–195) | Cinco "lacunas conhecidas" com a frase *"Não está em registry de dívida: nasce aqui, como constatação de leitura"* | Backlog fora dos registros |
| `camada-de-ia.md` §7 (linhas 197–201) | "Onde a IA-F2 quer chegar, e onde parou" — a parada de 2026-09-25 e a retomada de 26; a IA-F2a foi arquivada em 2026-09-29 | História; estado vencido |
| `camada-de-ia.md` §4.1 (linhas 125–136) | "As duas superfícies de hoje" — são três desde a IA-F2a (`composeNarrative`, [07_IA §12](../../api/07_IA_Copiloto.md)) | Estado vencido |
| `camada-de-ia.md` §8.5 (linhas 232–239) | Quatro "perguntas abertas" à SAP | Backlog fora dos registros |
| `07_IA_Copiloto.md` §4 (linha 246) | *"o que mudou (2026-09-08) é onde. Enquanto a exceção morava aqui…"* | Narrativa era/agora |
| `07_IA_Copiloto.md` §4.2 (linhas 250–263) | Contrato de uma projeção de auditoria **que não existe**, com cinco requisitos; a §4.2 vem antes da §4.1 | Desenho sem consumidor em contrato vivo |
| `07_IA_Copiloto.md` | Sem o bloco final *Dívida técnica e planos*, obrigatório pelo [api/guide.md §5.10](../../api/guide.md) | Bloco ausente |
| `srv/ai-service.cds:21-25` | *"(fecha DT-CTX-AI-OPENAPI-META-01)"* — DT resolvida citada no código | Citação de DT fechada |
| `srv/ai-service.cds:335-370` | *"POR QUE NEM O AUDITOR LÊ AQUI (diretriz do operador, 2026-09-08)… Enquanto a exceção morava aqui…"* e *"A PORTA DE AUDITORIA, QUANDO O APP NASCER"* com os mesmos cinco requisitos | Narrativa era/agora + desenho sem consumidor |
| `srv/ai-service.js:64-66` | *"fecha DT-CTX-AI-TX-ABERTA-01"* | Citação de DT fechada |
| `srv/ai-service.js:754-770` | *"Até esta data os três handlers abriam exceção… O efeito medido da exceção anterior…"* (17 linhas) | Narrativa era/agora |
| `srv/ai-service.js:1338-1344` | *"Foi literalmente o que faltou quando a UNIQUE … passou a derrubar o 2º turno: dias de caça…"* | Anedota no lugar da regra |
| `srv/ai-service.cds:274`; `srv/ai-service.js:1505` | *"(DT-CTX-AI-LEITURA-SEM-TETO-01)"* — DT resolvida (`grep -c` na RESOLVIDA → 1, na CONSOLIDADA → 0) | Citação de DT fechada |
| `srv/lib/ai/orchestration.js:210-214` | *"Antes, o handler emprestava a `cds.tx(req)` e ela ficava presa… (DT-CTX-AI-TX-ABERTA-01)"* | Narrativa era/agora + citação de DT fechada |
| `camada-de-ia.md` §1.2 (linhas 40–41), §1.3 (linhas 50 e 54) | Document Grounding, `module_results`, `grounding_module_config` e Vector API descritos como **reservados** à IA-F2 — a IA-F2a os usa desde 2026-09-29 (`srv/lib/ai/grounding.js`, `composeNarrative`) | Estado vencido |
| `camada-de-ia.md` §2 item 1 (linha 58) | *"Seis operações hoje… (16 · 40 · 200 · 300 · 500 · 700)"* — o registry tem oito (`narrative.summary` 350, `narrative.full` 1200) | Estado vencido |
| `camada-de-ia.md` §2 item 7 (linha 70); §3 (linhas 84 e 108) | *"É esta regra que fez a IA-F2 parar na medição…"*; `module_configurations = { llm, templating, filtering? }` sem o `grounding`; *"`grounding` entraria aí"* | História; estado vencido |
| `srv/lib/ai/context-builder-scoped.js:63,124,983,1149,1380`; `srv/lib/ai/analysis-planner.js:781` | Comentários citam a regra das notas como *"regra do `chat-scoped.v1`"*; o call site usa a `v2` (`srv/ai-service.js:116`), e a `v2` mantém a regra (`grep -c -i nota srv/ai/prompts/chat-scoped.v2.md` → 7) | Referência a versão substituída |

Fora do inventário, de propósito: `srv/lib/ai/orchestration.js:91` ("aparecem MUITO antes disso") é posicional, não histórico; as datas de medição de plataforma em `orchestration.js`, `model-policy.js`, `grounding.js` e na tabela §5 da `camada-de-ia` são **permitidas** pelo invariante 12b ("medido em <data>" para comportamento de plataforma que o código não deixa deduzir); as citações de DT **aberta** no código (`srv/ai-service.js:413`, `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01`; `srv/lib/ai/context-builder-scoped.js:978`, `DT-COPILOT-AFINIDADE-POR-REGRA-1`) ficam — ver R6; a tabela §5 da `camada-de-ia` (medições datadas contra a plataforma) fica inteira.

**O catálogo de operações**, como está no código: a natureza *geração* tem sede em `srv/lib/ai/model-policy.js` — registry fechado, oito operações (`ai.ping` `:53`, `finding.explain` `:60`, `copilot.plan` `:90`, `copilot.chat` `:104`, `copilot.title` `:130`, `copilot.branch` `:148`, `narrative.summary` `:171`, `narrative.full` `:181`), operação desconhecida falha sem HTTP; a natureza *consulta* tem sede no planner (`srv/lib/ai/analysis-planner.js`, `validateSpec` em `:829`, prompt `plan-analysis` `v2` em `:62-64`) e no executor (`srv/lib/ai/context-builder-scoped.js`, `CITABLE_IDS`), com a paridade entre as duas allowlists coberta pela bateria `T-PARIDADE` de `test/lib/test-ia-conversa.js`; a natureza *ação* não existe — o `AiAssistService` não tem entidade gravável nem action que mude configuração (`srv/ai-service.cds:3-13`), e o `RuleOpsService` com Change Gate é desenho do master §11.1 e §11.4 para a IA-F4+. Nenhum documento explica as três como um conceito só; a sugestão de "registry de ações como código" nasceu dessa lacuna.

**A dívida do módulo**: 21 entradas na CONSOLIDADA — 17 com prefixo de ID do módulo (`grep -cE "^### .*DT-(CTX-)?(AI|IA|COPILOT|AICORE)" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → 17, com `DT-COPILOT-AFINIDADE-POR-REGRA-1` e a represada `DT-CTX-AI-TITULO-LATENCIA-AB-01`) e 4 com ID de outro domínio e área de IA ou do copiloto na PENDENTES (`DT-CTX-EXTRATO-CUSTO-POR-OPERACAO-01`, `DT-CTX-DEGRADACAO-IA-SEM-CREDITO-01`, `DT-CTX-PLANNER-NAO-RECUSA-ADR0012-01`, `DT-CTX-ESCOPO-CONGELADO-SEM-REGISTRO-01`) —, espalhadas por §19, §20, §22, §23, §24, §26, §38 e §39, sob **seis** prefixos de ID (`DT-CTX-AI-`, `DT-CTX-COPILOT-`, `DT-COPILOT-`, `DT-IA-`, `DT-IA-F2A-`, `DT-CTX-IA-`) e **vinte** valores distintos na coluna Área ("Backend / IA — planner", "IA / custo", "Frontend / ctx-copilot", "Copiloto / produto", "Dados / IA"…). Não há forma mecânica de listar o backlog do módulo. Duas carregam gatilho já disparado no texto: `DT-CTX-AI-CUSTO-SEM-DETECTOR-01` ("o botão Excluir chegar ao ar" — chegou em 2026-09-09, como a própria `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01` registra) e `DT-CTX-COPILOT-HELPER-T-DUPLICADO-01` ("a ETAPA 0 da onda de manutenção de conversas pergunta ao operador" — a onda está em `done/`). Cinco têm código no shell. O grupo *Aguardando decisão* da PENDENTES está vazio (linha 110) embora duas DTs do módulo esperem decisão de dono no próprio texto. E o total declarado no topo da CONSOLIDADA (86 = 83 acionáveis + 0 + 3) não fecha com a contagem real (`grep -c "^### "` → 85; acionáveis 82; os conjuntos de IDs das três views coincidem).

### 1.2 Problema

1. **Não há porta de entrada.** Quem vai operar o módulo precisa saber de antemão que existem doze lugares e em que ordem lê-los; o `AGENTS.md` não roteia a camada, o documento funcional projetado nunca nasceu e o único procedimento operacional está dentro de um texto de arquitetura.
2. **Backlog em três lugares.** Lacunas e perguntas abertas vivem em prosa (`camada-de-ia` §6.3 e §8.5), em contrato (`07_IA` §4.2) e em comentário de código (`ai-service.cds:347-370`), fora dos registros que o DT_GUIDE declara como única fonte de verdade. Nenhum grep os encontra; nenhum gatilho os destrava.
3. **História e estado vencido em documento vivo.** Contrato e comentários narram o estado anterior a 2026-09-08 ou citam DT já fechada, e o texto de arquitetura ainda chama de "reservado" o grounding que a narrativa usa. Cada trecho custa leitura sem instruir — ou instrui errado —, e é o padrão que o invariante 12 e o PLAN_GUIDE §7 proíbem.
4. **Conceito sem sede.** As três naturezas de operação existem no código, mas não como conceito nomeado — por isso "registry de ações" soa como um artefato novo, quando é a terceira coluna de uma tabela que já tem duas.
5. **Dívida sem recorte.** Seis prefixos e catorze áreas tornam impossível responder "o que está aberto no módulo" sem ler a CONSOLIDADA inteira; gatilhos vencidos no texto fazem a REPRESADAS e a PENDENTES mentirem sobre o estado.

### 1.3 Objetivo (verificável)

- `grep -c "Camada de IA" AGENTS.md` → `1`, na tabela *Frentes de mudança*, com o perímetro, a porta de entrada e as convenções `PLAN_CTX_IA_*` / `DT-CTX-IA-*` / área `IA /`.
- `ls docs/features/07_Motor_de_IA_Embarcado.md docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md` → os dois existem; `npm run lint:docs` → exit 0 com os dois no `docs/INDEX.md`.
- `grep -n -iE "enquanto a exceção|até esta data|morava aqui|literalmente o que faltou|diretriz do operador|Antes, o handler" srv/ai-service.cds srv/ai-service.js srv/lib/ai/*.js docs/architecture/camada-de-ia.md docs/api/07_IA_Copiloto.md` → sem saída; `grep -rn "DT-CTX-AI-OPENAPI-META-01\|DT-CTX-AI-TX-ABERTA-01\|DT-CTX-AI-LEITURA-SEM-TETO-01" srv/` → sem saída.
- `grep -n "chat-scoped.v1" srv/lib/ai/*.js srv/ai-service.js` → sem saída.
- `grep -n "^### 6.3\|Onde a IA-F2 quer chegar\|Reservado" docs/architecture/camada-de-ia.md` → sem saída; `grep -c "^### 4.2" docs/architecture/camada-de-ia.md` → `1`.
- `grep -c "IA /" docs/debt/DIVIDAS_PENDENTES.md` → `21` e `grep -c "IA /" docs/debt/DIVIDAS_REPRESADAS.md` → `3` — as 21 DTs do módulo mais as 3 novas, cada uma em uma linha só; nenhuma das 21 removida (`grep -c "<ID>" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥ 1 para cada).
- Totais declarados da CONSOLIDADA fechando com a contagem: corpo 88 = 79 acionáveis + 4 aguardando decisão + 5 represadas.
- `npm test` → o mesmo resultado do baseline medido na ETAPA 0 (hoje `81 suíte(s): 80 pass, 0 fail, 1 skip`).

---

## 2. Modelo de dados

**Sem schema change.**

**Grep validador dos recursos citados:**

| Recurso | Estado | Localização verificável |
|---|---|---|
| `AiTraces` | **Existente** | `db/schema.cds:1020` |
| `AiConversations` | **Existente** | `db/schema.cds:1130` |
| `AiMessages` | **Existente** | `db/schema.cds:1173` |
| Registry de política de modelo | **Existente** | `srv/lib/ai/model-policy.js:53-182` |
| `validateSpec` (allowlist do planner) | **Existente** | `srv/lib/ai/analysis-planner.js:829` |
| `ensureResourceGroup` | **Existente** | `srv/lib/ai/resource-groups.js` |
| `ensureRegulatoryLibrary` | **Existente** | `srv/lib/ai/grounding.js:163` |
| `docs/features/07_Motor_de_IA_Embarcado.md` | **NOVO (criado neste PLAN)** | `docs/features/` |
| `docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md` | **NOVO (criado neste PLAN)** | `docs/operations/runbooks/` |
| `RuleOpsService`, Change Gate, `AiRuleChangeLog` | **Desenho** — não criados aqui (P4); sede master §11.1/§11.4; frente IA-F4 | citados só como conceito |

Nenhum item `PENDENTE-CONSUMIDOR`: este PLAN não cria código sem consumidor.

---

## 3. Arquitetura — decisões

### 3.1 Decisão central — o módulo ganha uma linha de frente, não uma pasta

| Critério | **A — linha no `AGENTS.md` + documentos nas pastas por tipo** (escolhida) | B — pasta vertical `docs/ia/` com README e painel | C — repositório próprio do módulo |
|---|---|---|---|
| Sede única (P3) | Cada fato continua na sua casa; a linha só roteia | README reenuncia o que já tem sede; diverge na primeira correção que alcança um lado só | Duplica modelo CDS e invariantes nos dois repositórios |
| Compatibilidade com a adoção da 1.8.0 (P1) | Nenhuma colisão: `docs/ai/` fica livre para as fichas | Colide com `docs/ai/` do template em nome e função | Fora do alcance: o padrão pressupõe um `srv/lib/ai/` por produto |
| Descoberta por quem chega | Tabela de frentes → `07` → ponte técnica | Mais um lugar para saber que existe | Repositório a mais para clonar e conhecer |
| Custo recorrente | Zero: o `07` muda só quando o comportamento muda; o runbook, quando o procedimento muda | Painel autoral envelhece a cada entrega | Change Gate imposto no handler CAP exigiria chamada serviço-a-serviço (master §11.1) |

**Opção B rejeitada:** cria sede paralela e colide com a pasta que a adoção do template vai ocupar.
**Opção C rejeitada:** viola o desenho do master §11.1 — a agência roda no mesmo handler CAP e lê o mesmo container do tenant.
**Opção A escolhida:** a linha de frente é o roteamento que o repositório já usa para toda camada; o documento funcional é a porta de entrada prevista pelo guia de features; o runbook é a casa prevista pelo contrato de runbooks. Invariante que protege: `lint-regra-uma-sede` sobre `AGENTS.md`, `lint-doc-links` sobre os dois documentos, `gen-index --check` sobre o índice.

### 3.2 O catálogo de operações — o conceito, explicado uma vez

**Operação** é qualquer coisa que o modelo pode **pedir** ou **produzir** e que o perímetro aceita sob um contrato fechado. O catálogo é o conjunto dessas operações. O que faz dele um conceito só é que **toda natureza tem as mesmas quatro peças**: um registry fechado (o que existe), uma única função de validação (o que é aceito), um executor tipado (quem faz) e um teste de paridade que reprova quando o registry e o executor divergem. O modelo nunca executa nada: ele **propõe**, o perímetro **decide e executa** ([ADR-0038](../../architecture/adr/ADR-0038-conversa-persistida-turno-deterministico.md)).

| Natureza | O modelo… | O perímetro… | Registry (o que existe) | Validação | Executor | Paridade | Estado |
|---|---|---|---|---|---|---|---|
| **Geração** | produz texto | escolhe modelo, teto, filtro e envelope **por operação**; mede e grava o trace | `srv/lib/ai/model-policy.js` | `policyOf(operation)` — desconhecida falha sem HTTP | `orchestrate()` em `srv/lib/ai/orchestration.js` | dublês da suíte identificam a operação pelo teto; `model_name` fora do registry é defeito (TC-IAF-3) | **Existe** — 8 operações |
| **Consulta** | propõe um plano de leitura (`AnalysisSpec`: vista, período, filtros, agrupamento) | valida contra a allowlist de vistas e campos, intersecta com o escopo da conversa, clampa período e linhas, executa CQN agregado e enumera os ids citáveis | vistas e campos em `srv/lib/ai/analysis-planner.js` | `validateSpec` (`:829`) — o que não é executável é descartado com nota tipada | `srv/lib/ai/context-builder-scoped.js` | `T-PARIDADE` em `test/lib/test-ia-conversa.js` itera as duas allowlists | **Existe** — 3 vistas |
| **Ação** | propõe uma mudança de configuração do produto (criar rascunho de regra, simular, ativar, desativar, suprimir, operar job) | classifica a ação (aditiva, modificadora, redutora — master §11.4), exige o escopo correspondente (`AI.Author`, `AI.Activate`), a simulação e a aprovação quando a classe pede, executa por action tipada do `RuleOpsService` e grava no `AiRuleChangeLog` append-only | registry de ações (nasce na IA-F4) | Change Gate no handler, igual para toda origem (ADR-0010 r.5) | `RuleOpsService` | teste que itera registry × actions do serviço | **Não existe** — desenho do master §11.1/§11.4/§11.6 |

Três exemplos, um por natureza, do que acontece quando o usuário escreve:

1. *"Explique este achado."* — **Geração.** O contexto é montado por código, pseudonimizado e resumido num hash; a operação `finding.explain` pede 500 tokens ao modelo com o filtro ligado; a resposta vira trace, e o trace é o cache.
2. *"Quantos achados críticos por sistema na última semana?"* — **Consulta e depois geração.** O modelo propõe `{ view: "findings", period: 7d, groupBy: ["system"], filters: [criticality = CRITICAL] }`; `validateSpec` confere a vista, os campos e o período, intersecta com o recorte da conversa; o executor roda o agregado e lista os ids citáveis; só então `copilot.chat` redige a resposta, e toda âncora fora da lista é descartada. O modelo nunca escreveu SQL.
3. *"Desative a regra X."* — **Ação.** Hoje: não existe operação dessa natureza; o copiloto responde que não pode e aponta a tela de matrizes. Na IA-F4+: o modelo propõe `{ action: "rule.deactivate", ruleId }`; o registry diz que é **redutora** (exige `AI.Activate`, simulação contra a janela histórica, prazo de validade e entrada destacada no change log); o Change Gate recusa sem o escopo ou sem a aprovação do usuário no turno; a action tipada `deactivateRule` executa; o `AiRuleChangeLog` grava quem, o quê, antes e depois. "Informar parâmetros do sistema" é consulta (uma vista nova no registry de vistas); "modificar parâmetros" é ação modificadora.

**O que este PLAN faz com o conceito:** escreve a tabela acima na [camada-de-ia.md](../../architecture/camada-de-ia.md) como §4.2 (explicação técnica, sede única) e narra as três naturezas em linguagem funcional no `07` (§6.3 e §6.4 do guia de features), apontando para a §4.2. **O que não faz:** não cria registry de ações, não escreve `RuleOpsService`, não fixa campos do contrato de ação — a forma está decidida no master §11.4 e, quando a adoção vier, no `tpl:docs/standards/ai-capabilities.md` §2.5; a IA-F4 materializa. Esta é a tradução de "registry de ações como código": a terceira linha da tabela, com as mesmas quatro peças das outras duas, criada por quem trouxer o consumidor.

### 3.3 Higiene dos documentos vivos — a regra aplicada ao módulo

Não há norma nova: valem o invariante 12 (o que deixou de ser sai da rotina), o 12b (procedimento na voz do que fazer; "medido em <data>" só para plataforma) e o [PLAN_GUIDE §7](../../process/PLAN_GUIDE.md) (remover, nunca justificar). O que este PLAN decide é o **destino de cada item** do inventário de §1.1 — a decisão fica aqui, e o PROMPT só executa:

| Item | Destino |
|---|---|
| `camada-de-ia` §6.3, lacuna "só a pseudonimização do produto está ligada" + §8.5 pergunta 3 (masking gerenciado) | **DT nova** `DT-CTX-IA-MASKING-GERENCIADO-01`, *aguardando decisão* (§4.7) |
| §6.3, "`AI.Author` e `AI.Activate` não existem" | **Limitação por decisão** — vai para §6.1: escopos de autoria e ativação nascem na IA-F4 (master §11.2/§11.6). Não é dívida |
| §6.3, "o RG por tenant nasce sem o rótulo de grounding" | **DT nova** `DT-CTX-IA-RG-SEM-ROTULO-DE-GROUNDING-01`, *represada* (§4.7) — `grep -n "document-grounding" srv/lib/ai/resource-groups.js` → sem saída confirma que o rótulo não entra na criação |
| §6.3, "`explainFinding` cita pelo protocolo v1" | **Já tem sede**: [07_IA §2](../../api/07_IA_Copiloto.md) (linha 51) declara a assimetria e o gatilho da migração. Sai daqui |
| §6.3, "a biblioteca nasceu menor que o candidato" | **Já tem sede**: `content/regulatory-library/README.md` (regra editorial) e a ficha gerada. Sai daqui |
| §6.3, "`citationsVerified` depende de `module_results.grounding` cujo conteúdo nunca foi observado" | **Vencido**: a própria tabela §5 registra o shape medido em 2026-09-26. Sai |
| §7 inteira | **Sai**: estado do trilho tem sede no [ROTEIRO §5](../../ROTEIRO_IMPLEMENTACAO.md) e no master §11.6; a história da parada está em `done/PROMPT_CTX_IA_NARRATIVA_GROUNDING.md` |
| §8.1–§8.4 (como investigar) | **Migra para o runbook** (§4.3); §8 vira um parágrafo de ponteiro |
| §8.5 perguntas 1 e 2 (duração do onboarding; limites de chunk) | **Runbook**, como "o que se sabe" no diagnóstico do sintoma de grounding — são fatos de operação, não dívida |
| §8.5 pergunta 4 (`grounding_query` com rótulo fixo) | **Sai**: o próprio texto a declara irrelevante para o produto |
| §8.6 fontes da SAP | **Runbook** §5 e `camada-de-ia` §9 |
| `07_IA` §4 linha 246; `ai-service.cds:335-345`; `ai-service.js:754-770` | **Reescritos na voz do que é** (§4.5, §4.6) |
| `07_IA` §4.2 e `ai-service.cds:347-370` (porta de auditoria) | **DT nova** `DT-CTX-IA-PORTA-DE-AUDITORIA-01`, *aguardando decisão*: o desenho dos cinco requisitos vive nela; o contrato e o código dizem só que a porta não existe e como nasce |
| `ai-service.cds:21-25`; `ai-service.js:64-66` | **Sai a citação da DT fechada**; a regra e o porquê ficam |
| `ai-service.js:1338-1344` | **Anedota vira regra**: o comentário diz o que o log garante, não o que custou descobrir |
| `ai-service.cds:274`; `ai-service.js:1505` | **Sai a citação da DT fechada**; o porquê (a aba Desempenho é agregado, não lista) fica |
| `orchestration.js:210-214` | **Regra na voz do que é**: emprestar a transação do request a prenderia durante a geração; sai o "Antes" e a citação da DT fechada |
| `camada-de-ia` §1.2, §1.3, §2 e §3 (estado vencido) | **Reescritos no que é**: grounding, Vector API e `module_results` usados pela narrativa; oito operações; o módulo `grounding` no pipeline; a regra "medido antes de codado" sem a história da parada |
| Comentários com `chat-scoped.v1` | **Citam o id** `chat-scoped`: a versão vigente é a do registry (`CHAT_PROMPT_ID`/versão em `srv/ai-service.js:116`) |

### 3.4 Dívida do módulo — área única, prefixo único, triagem

Decisões, todas dentro do [DT_GUIDE](../../process/DT_GUIDE.md):

1. **ID é imutável** (DT_GUIDE §3): nenhuma das 21 é renomeada. DT **nova** do módulo nasce `DT-CTX-IA-<SLUG>-NN`. A convenção fica registrada na linha de frente do `AGENTS.md` (§4.1).
2. **Área começa por `IA /`** em toda DT do módulo, nas três views; a sub-área é livre após a barra e carrega `(ctx-shell)` quando o código é do shell. É o que torna o backlog do módulo um grep: `grep -n "IA /" docs/debt/DIVIDAS_PENDENTES.md docs/debt/DIVIDAS_REPRESADAS.md`, uma linha por DT. Para isso nenhuma descrição dos dois registros pode conter o texto `IA /` fora da coluna Área.
3. **Triagem** de cada uma das 21 pela tabela de §4.7: *pendente* (trabalho possível agora), *aguardando decisão* (destrava com uma decisão de pessoa — grupo 2 da PENDENTES), *represada* (destrava com evento do mundo — gatilho conferível na REPRESADAS). Gatilho vencido no texto é **removido**; a DT volta ao trabalho.
4. **As cinco de código do shell** ficam (P6), com a área `IA / ctx-copilot (ctx-shell)`.
5. **Nenhuma DT fecha aqui.** Fechar exige prova (DT_GUIDE §4.2) e é escopo de outra frente; este PLAN só põe cada uma no estado verdadeiro.

### 3.5 Diagrama (ASCII) — o mapa do módulo depois do PLAN

```
AGENTS.md ─ tabela de frentes ─ linha "Camada de IA"
   │   perímetro · porta de entrada · PLAN_CTX_IA_* · DT-CTX-IA-* · área "IA /"
   ▼
docs/features/07_Motor_de_IA_Embarcado.md      ← porta de entrada (funcional)
   │ Status ─ docs técnicos ─┬─ docs/architecture/camada-de-ia.md   (como funciona; §4.2 = catálogo de operações)
   │                         ├─ docs/api/07_IA_Copiloto.md          (contrato servido)
   │                         ├─ docs/product/FICHA_TECNICA_IA.md    (gerada)
   │                         ├─ docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md (sintoma → ação)
   │                         ├─ docs/operations/GUIDE_ATIVACAO_AI_CORE.md · docs/runtime/ENVIRONMENT_PARAMS.md
   │                         └─ ADRs 0010 · 0011 · 0012 · 0037 · 0038 — decisões
   └─ Dívida técnica e planos ── grep "IA /" nos registros · ROTEIRO §5 (trilho) · master §11 (agência)

Código: srv/lib/ai/ · srv/ai/prompts/ · srv/ai-service.* · content/regulatory-library/ · mtx/sidecar/lib/ai-rg.js
Tela:   ctx-shell:apps/ctx-copilot/   (frente do shell)
```

Tabela de corrida: não se aplica — nenhum caminho de execução novo.

---

## 4. Implementação

### 4.1 `AGENTS.md` — a linha de frente

```markdown
// ANTES (AGENTS.md:44 — última linha da tabela)
| Automação de invariantes | `scripts/`, `.github/` | cabeçalho de cada script + [.github/workflows/ci.yml](.github/workflows/ci.yml) |
// DEPOIS (linha nova logo após "Componentes de background", antes de "Operação")
| Camada de IA (copiloto, geração, grounding) | `srv/lib/ai/`, `srv/ai/prompts/`, `srv/ai-service.cds`/`.js`, `content/regulatory-library/`, `mtx/sidecar/lib/ai-rg.js`; tela em `ctx-shell:apps/ctx-copilot/` | Porta de entrada: [docs/features/07_Motor_de_IA_Embarcado.md](docs/features/07_Motor_de_IA_Embarcado.md) · como funciona: [docs/architecture/camada-de-ia.md](docs/architecture/camada-de-ia.md) · operação: [RUNBOOK_IA_COPILOTO.md](docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md). Convenções: PLAN `PLAN_CTX_IA_<SLUG>`; DT nova `DT-CTX-IA-<SLUG>-NN`, área `IA /` |
```

### 4.2 `docs/features/07_Motor_de_IA_Embarcado.md` — NOVO

Nasce com conteúdo, nunca como esqueleto ([features/guide.md §4 e §9](../../features/guide.md)). Estrutura fixa do guia §6; o que cada seção contém e **de onde o PROMPT confirma** (regra: docs técnicos primeiro, código para confirmar valores; o PLAN arquivado é contexto, não estado):

| Seção (guia §6) | Conteúdo | Fonte de confirmação |
|---|---|---|
| Status | Capacidade "Motor de IA embarcado — copiloto"; entregue por IA-F0, IA-F1, IA-F1c, IA-F2a (links a `done/`); docs técnicos: `07_IA`, `camada-de-ia`, ficha, runbook, `ENVIRONMENT_PARAMS`; Status **Parcial** (geração entregue; agência é plano) | `ROTEIRO §5` |
| O que é e para quem | Explicar, conversar e narrar sobre a evidência do próprio tenant, sem o modelo tocar o sistema observado; para quem opera a conformidade e para o auditor | [OVERVIEW §2](../../architecture/OVERVIEW.md) linha "Copilot"; ADR-0010/0037 referenciados |
| Conceitos e vocabulário | *operação*, *catálogo de operações* e as três *naturezas* (geração, consulta, ação); *recorte*, *conversa*, *turno*, *âncora*, *citação*, *acervo regulatório*, *trace*, *pseudonimização*, *crédito de IA* | `camada-de-ia` §1.2 e §4.2; `07_IA` §1, §3.1, §3.4, §12.2 |
| Caminho feliz | Três narrativas numeradas na perspectiva do usuário: explicar um achado; conversar sobre um recorte (pergunta → plano → evidência → resposta com âncoras); narrar um período com citações do acervo | `07_IA` §2, §3, §12 |
| Estados e transições | Conversa: criada com escopo imutável → turnos → renomeada / excluída / expurgada pela retenção; resposta: `OK` / `FILTERED` / `truncated`; plano: `PLANNED` / `DEFAULT` / `FALLBACK`; narrativa: `grounded` e `citationsVerified`; `cached` | `07_IA` §3.0, §3.2, §3.6, §12.4 |
| Regras de negócio, limites e defaults | Teto mensal de tokens (`AI_MONTHLY_TOKEN_CAP`, 0 = sem teto); histórico de 8 turnos; 10 linhas de exemplo e 8 atributos por linha; 40 atributos por achado; 30 dias de histórico correlato; idioma da sessão; visibilidade por dono; retenção pela janela dos achados (180 dias); 1 crédito por 1.000 tokens; cada um marcado **produto** ou **tenant** | `ENVIRONMENT_PARAMS.md`, ficha gerada §2–§7, `07_IA` §4, `06_Credito_e_Consumo` |
| Onde vive tecnicamente (ponte) | Uma linha por aspecto citado → `07_IA` §n, `camada-de-ia` §n, runbook, ficha, ADR | — |
| Interação com outras capacidades | Regras e matrizes produzem os achados que a IA explica; a extração entrega o relatório (IA-F2b); a notificação não usa IA | `features/01`, `05`, `04` |
| Dívida técnica e planos | Bloco de quatro sub-seções do [api/guide §5.10](../../api/guide.md): *dívida atual* = o grep `IA /` na PENDENTES e na REPRESADAS, sem copiar linhas; *limitações conhecidas* = as "por decisão" da `camada-de-ia` §6.1, referenciadas; *decisões em aberto* = as três DTs *aguardando decisão*; *planos* = o trilho IA-F2b..F8 **por referência** ao ROTEIRO §5, com uma frase inequívoca: **hoje a IA não cria, não ativa, não altera e não exclui nada no produto** | `ROTEIRO §5`, master §11.6 |

Regras de escrita que o PROMPT segue: linguagem funcional no corpo (nenhum nome de handler, variável ou SQL fora da ponte); valores reais confirmados no código; nenhum comportamento planejado descrito como atual; nada copiado de `07_IA`, `camada-de-ia` ou ADR — só referenciado (P3).

### 4.3 `docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md` — NOVO

Nome com o prefixo `RUNBOOK_`, como os três runbooks existentes. Estrutura fixa do [contrato de runbooks §2](../../operations/runbooks/README.md): cabeçalho (componente, severidade típica, última revisão), sintoma, diagnóstico, ação, verificação, causa-raiz. Conteúdo, com a origem de cada parte — todo comando copiável, todo passo com output esperado nos dois casos:

**Sintoma** — tabela *sintoma → onde olhar primeiro*:

| Sintoma | Primeiro olhar |
|---|---|
| Chat, explicação ou narrativa devolvem `ai_budget_exhausted` (429) | Soma do mês em `AiConsumptionCounters` contra `AI_MONTHLY_TOKEN_CAP` |
| Resposta com `outcome: FILTERED` | Não é erro: content filter do Orchestration; o trace registra `code`/`message` |
| Narrativa com `grounded: false` | Janela de onboarding de grounding do resource group (500/503, dura horas) ou coleção inexistente (400) |
| `409 Conflicting ongoing action` ao tocar um resource group | Ação administrativa pendente no AI Core; só espera ou AI Launchpad |
| Turno acima de 8 s | `AiTraces.durationMs`; o 1º turno paga até quatro gerações |
| `500` no chat ao reenviar com o mesmo `clientTurnId` | Mensagens/traces órfãos de conversa apagada (`DT-CTX-AI-ORFAS-PREEXISTENTES-01`) |
| `ai_call_failed` sem outro sinal | Deployment do Orchestration recriado pela SAP (lookup com cache de 60 s); `cf logs mav-ctx-srv --recent` |
| Tela do copiloto em branco com `$metadata` 200 | HANA free parada — [RUNBOOK_DEV_HANA_FREE](../../operations/runbooks/RUNBOOK_DEV_HANA_FREE.md) |

**Diagnóstico** — quatro instrumentos, migrados da `camada-de-ia` §8.1–§8.4 com os comandos literais: a sonda de dentro do droplet (`cf ssh mav-ctx-srv …`, destination resolvida por `srv/lib/destinations.js`, SDK por caminho absoluto, cabeçalho `AI-Resource-Group` sempre — receita completa no `README.txt` do anexo `anexos/PLAN_CTX_IA_NARRATIVA/`); as duas consultas SQL do trace e do extrato (§8.2, literais); a suíte sem plataforma (`_setHttp`, `T-PARIDADE`, `AI_E2E=1` + `AICORE_KEY` → `test/integration/test-ai-e2e.js`, `exit 42` sem as envs); o AI Launchpad (GUIDE §3.3). O que se sabe sobre a janela de onboarding (> 45 min, < ~18 h, medido 2026-09-25/26) e sobre limites de chunk (não medidos; a biblioteca fica abaixo de qualquer teto razoável) entra aqui, no sintoma de grounding.

**Ação** — por sintoma: subir o teto ou esperar a virada do mês; nada a fazer no filtro além de ler o trace; esperar a janela de onboarding e reexecutar (`ensureRegulatoryLibrary` trata 500/503 como janela, com cooldown); limpeza de órfãs por varredura `AiMessages → AiTraces` por tenant (SQL de conferência antes, marcado como destrutivo, com a pré-condição de conversa inexistente); religar o HANA pelo runbook próprio.

**Verificação** — a completion de sondagem `ai.ping` respondendo 200 pela destination (probe do GUIDE §3.4) e a linha nova em `AiConsumptionCounters` para a operação.

**Causa-raiz e prevenção** — links para as DTs do módulo envolvidas e para os itens de `pitfalls.md` sobre AI Core; as fontes da SAP (ex-§8.6).

### 4.4 `docs/architecture/camada-de-ia.md` — edições

| Trecho | Mudança |
|---|---|
| §1.2, linha 40 (Document Grounding) | Coluna "Como o produto o usa": *a narrativa fundamenta as citações numa coleção do produto — a biblioteca regulatória — no RG `default`*; coluna "Onde": `grounding.js` e o link já existente para a ADR-0012 |
| §1.2, linha 41 (`module_results`) | *Lido em dois lugares: o `usage` de erro (`usageDeErro`) e, na narrativa, o resultado de `grounding`, onde a conferência das citações acontece*; "Onde": `usageDeErro`, `grounding.js`; §5 |
| §1.3, linhas 50 e 54 | `grounding_module_config` e Vector API passam a **Usa** (narrativa; ingestão da biblioteca pela Vector API, sem *pipelines*), com a condição operacional da janela de onboarding citando §5; a linha 51 (`masking`) troca "lacuna declarada em §6.3" por `DT-CTX-IA-MASKING-GERENCIADO-01` |
| §2 item 1 (linha 58) | *Oito operações hoje, todas `gpt-4o-mini`, cada uma com um teto de saída único (16 · 40 · 200 · 300 · 350 · 500 · 700 · 1200)* — valores do `model-policy.js` |
| §2 item 7 (linha 70) | Fica a regra e o artefato; sai a frase sobre a IA-F2 ter parado; a referência passa a §5 |
| §3, linhas 84 e 108 | `module_configurations = { llm, templating, filtering?, grounding? }`; *"`grounding` entra aí na narrativa"* |
| §4.1 "As duas superfícies de hoje" (linhas 125–136) | Título "As três superfícies de hoje"; coluna nova `composeNarrative`: unidade = 1 recorte + janela → narrativa; gerações = 1 (`narrative.summary` 350 ou `narrative.full` 1200); cache = **sim** (chave com acervo, janela ancorada no dia, idioma); âncoras conferidas **e** citações conferidas contra os trechos devolvidos; medido no DEV = o que o `07_IA` §12 e o anexo registram |
| §4.2 — NOVA | "O catálogo de operações — três naturezas, quatro peças": a tabela e os três exemplos de §3.2 deste PLAN, com a frase de fecho: *a natureza ação não existe; nasce na IA-F4 com as mesmas quatro peças (master §11.4)* |
| §6.1 | Ganha o item: **Sem escopos de autoria e ativação.** `AI.Author` e `AI.Activate` nascem com o Change Gate (IA-F4; master §11.2) — até lá a IA só lê e gera |
| §6.3 (188–195) | **Removida** inteira — cada item teve destino na tabela de §3.3 |
| §7 (197–201) | **Removida** inteira |
| §8 (203–243) | Substituída por um parágrafo: *"Investigar e operar: o procedimento — sonda no droplet, consultas ao trace, suíte sem plataforma, AI Launchpad e os sintomas conhecidos — está no `RUNBOOK_IA_COPILOTO.md`."*, com o nome como link relativo ao runbook criado na mesma ETAPA. Renumera para §7 |
| §9 Referências | Ganha o `07` funcional e o runbook; remove "IA-F2 (em curso)" e o PROMPT de grounding da linha *Entregas* (sede do trilho: ROTEIRO §5); renumera para §8 |
| Parágrafo 2 (linha 5) | A frase "as medições de grounding, no anexo da IA-F2" permanece (anexo é evidência, não história) |

### 4.5 `docs/api/07_IA_Copiloto.md` — §4 na voz do que é

```markdown
// ANTES (linha 246)
Auditar conversas alheias continua sendo legítimo; o que mudou (2026-09-08) é **onde**. Enquanto a exceção morava aqui, qualquer app que lesse `AiConversations` com um papel de auditoria recebia as conversas de todos — inclusive apps que nunca pediram isso, como o próprio copiloto, cuja lista misturava as conversas dos colegas às do usuário. O default passou a ser **restritivo**: uma tela nova nasce vendo só o que é do usuário, e ver mais exige um ato deliberado.
// DEPOIS
Auditar conversas alheias é legítimo, mas não é função deste serviço: é outra tela, com porta própria (§4.2). O default é **restritivo** — uma tela nova nasce vendo só o que é do usuário, e ver mais exige um ato deliberado, com nome e papel próprios.
```

```markdown
// ANTES (linhas 250–263): "### 4.2 A porta de auditoria — o contrato de quem construir a tela" + tabela de cinco requisitos + "Criar a projeção antes do app seria publicar superfície que ninguém consome."
// DEPOIS — a seção passa a vir DEPOIS da 4.1 (ordem corrigida) e diz só o que é:
### 4.2 Auditoria de conversas alheias — fora deste serviço

Não existe projeção de auditoria. Quando um app precisar ler conversas de outros usuários, ele nasce com uma projeção própria — `@readonly`, sob papel de auditoria, sem o filtro de dono — criada junto com a tela que a consome; a manutenção (§4.1) já aceita o auditor e é chamada de lá. O desenho está registrado em `DT-CTX-IA-PORTA-DE-AUDITORIA-01` (bloco *Dívida técnica e planos*).
```

**Bloco final `## Dívida técnica e planos`** (NOVO, formato do [api/guide §5.10](../../api/guide.md)): *Dívida técnica atual* = as DTs do módulo que tocam o contrato (`DT-CTX-AI-OUTCOME-FAILED-01`, `DT-CTX-AI-TRACE-PROMPT-DO-PLANNER-01`, `DT-IA-PLANNER-SEM-SAIDA-FORA-DO-ALCANCE-01`, `DT-IA-F2A-PROMPT-NA-CHAVE-DO-CACHE-01`, `DT-CTX-COPILOT-BIFURCADA-SEM-AVISO-01`), uma linha cada, apontando para a CONSOLIDADA; *Limitações conhecidas* = assimetria do `explainFinding` (§2), sem streaming (`DT-CTX-AI-STREAMING-01`, represada); *Decisões em aberto* = `DT-CTX-IA-PORTA-DE-AUDITORIA-01`, `DT-CTX-IA-MASKING-GERENCIADO-01`; *Planos* = `requestReport`/`getReportDownloadUrl`/`AiReports` (IA-F2b), por referência ao [PLAN_CTX_IA_NARRATIVA §8](../PLAN_CTX_IA_NARRATIVA.md).

### 4.6 Comentários de código — só o que é, e por quê

```cds
// ANTES (srv/ai-service.cds:21-25)
// Título e descrição do SERVIÇO, não decoração: são eles que o gerador de
// OpenAPI publica em `info.title`/`info.description` (fecha
// DT-CTX-AI-OPENAPI-META-01). Sem eles o contrato que o parceiro lê abre com o
// nome técnico do serviço e sem uma linha dizendo o que ele faz — e o que ele
// NÃO faz, que aqui é a informação mais importante.
// DEPOIS
// Título e descrição do SERVIÇO, não decoração: são eles que o gerador de
// OpenAPI publica em `info.title`/`info.description`. Sem eles o contrato que
// o parceiro lê abre com o nome técnico do serviço e sem uma linha dizendo o
// que ele faz — e o que ele NÃO faz, que aqui é a informação mais importante.
```

```cds
// ANTES (srv/ai-service.cds:331-370): "VISIBILIDADE: do dono, sem exceção…" + "── POR QUE NEM O AUDITOR LÊ AQUI (diretriz do operador, 2026-09-08) ──" (11 linhas) + "── A PORTA DE AUDITORIA, QUANDO O APP NASCER ──" (24 linhas, cinco requisitos)
// DEPOIS (substitui as duas sub-seções; o parágrafo "VISIBILIDADE" fica)
   * Ler o alheio é AUDITORIA — outro propósito, outra tela — e entra por
   * projeção própria, com papel próprio e nome que diga isso, criada junto
   * com o app que a consome; nunca por exceção de papel nestes handlers.
   * Contrato em docs/api/07_IA_Copiloto.md §4.
```

```js
// ANTES (srv/ai-service.js:64-66)
 * TRANSAÇÕES CURTAS E DESANEXADAS — sempre `cds.tx({ tenant })`, nunca a
 * transação emprestada do request: fecha DT-CTX-AI-TX-ABERTA-01, e o zero do
 * grep que vigia a regra é a prova de que ninguém a reintroduziu num caminho
 * novo. Segurar a transação do request durante os 2–8 s
// DEPOIS
 * TRANSAÇÕES CURTAS E DESANEXADAS — sempre `cds.tx({ tenant })`, nunca a
 * transação emprestada do request; o grep que vigia a regra devolve zero, e
 * é essa a prova de que ninguém a reintroduziu num caminho novo. Segurar a
 * transação do request durante os 2–8 s
```

```js
// ANTES (srv/ai-service.js:754-770): "── POR QUE NEM O AUDITOR PASSA AQUI (diretriz do operador, 2026-09-08) ──" + 16 linhas narrando a exceção anterior e o efeito medido
// DEPOIS (o bloco "VISIBILIDADE POR DONO — SEM EXCEÇÃO NESTE SERVIÇO" e a GUARDA das linhas 747–752 ficam)
  // Leitura é do DONO para todo papel, inclusive `Admin`/`TenantAdmin`: este
  // serviço é o do copiloto. Auditoria de conversas alheias é outra porta —
  // projeção própria, papel próprio, sem este filtro — e nasce com o app que a
  // consome (contrato em docs/api/07_IA_Copiloto.md §4). O call site irmão vive
  // no handler de `chat`, que recusa continuar conversa de outro dono com
  // `ai_conversation_forbidden`: ler e continuar são duas portas, e fechar só
  // uma deixa a outra aberta.
```

```js
// ANTES (srv/ai-service.js:1340-1342)
      // como um 409 genérico e não sobra pista nenhuma de qual chave caiu. Foi
      // literalmente o que faltou quando a UNIQUE `cache` de `AiTraces` passou a
      // derrubar o 2º turno da mesma pergunta: dias de caça a uma concorrência
      // que nunca existiu. O `message` do driver NÃO vai ao cliente (fica no log
// DEPOIS
      // como um 409 genérico e não sobra pista nenhuma de qual chave caiu — e
      // uma colisão da UNIQUE `cache` de `AiTraces` é indistinguível de
      // concorrência sem o nome do índice. O `message` do driver NÃO vai ao
      // cliente (fica no log
```

```cds
// ANTES (srv/ai-service.cds:273-275)
   * só para somar tokens: aquele caminho arrasta o `output` LargeString de cada
   * turno para o cliente (DT-CTX-AI-LEITURA-SEM-TETO-01). Aqui a leitura nomeia
   * as colunas e devolve seis números.
// DEPOIS
   * só para somar tokens: aquele caminho arrasta o `output` LargeString de cada
   * turno para o cliente. Aqui a leitura nomeia as colunas e devolve seis
   * números.
```

```js
// ANTES (srv/ai-service.js:1503-1505)
      // COLUNAS NOMEADAS, nunca `*`: `output` é LargeString e somar tokens não
      // pode arrastar o texto de cada turno para o cliente
      // (DT-CTX-AI-LEITURA-SEM-TETO-01 — a aba Desempenho é agregado, não lista).
// DEPOIS
      // COLUNAS NOMEADAS, nunca `*`: `output` é LargeString e somar tokens não
      // pode arrastar o texto de cada turno para o cliente — a aba Desempenho é
      // agregado, não lista.
```

```js
// ANTES (srv/lib/ai/orchestration.js:210-214)
 * HTTP ao modelo. Antes, o handler emprestava a `cds.tx(req)` e ela ficava
 * presa os 2–8 s da geração — com N usuários conversando ao mesmo tempo, o
 * `pool.max` do tenant esgotava e o produto INTEIRO parava por causa da IA
 * (DT-CTX-AI-TX-ABERTA-01). Aqui cada fase abre a sua, faz uma consulta curta e
 * fecha; entre elas o pool fica livre.
// DEPOIS
 * HTTP ao modelo. Emprestar a `cds.tx(req)` a deixaria presa os 2–8 s da
 * geração — com N usuários conversando ao mesmo tempo, o `pool.max` do tenant
 * esgota e o produto INTEIRO para por causa da IA. Aqui cada fase abre a sua,
 * faz uma consulta curta e fecha; entre elas o pool fica livre.
```

Nas seis ocorrências de `chat-scoped.v1` em comentários (`srv/lib/ai/context-builder-scoped.js:63,124,983,1149,1380`; `srv/lib/ai/analysis-planner.js:781`): `chat-scoped.v1` → `chat-scoped` (o id; a versão vigente é a do call site). Nenhuma outra linha de `srv/` muda.

### 4.7 Registros de dívida

**Três DTs novas** na CONSOLIDADA, numa seção nova `## §40 — Organização do módulo de IA (PLAN_CTX_IA_ORGANIZACAO_DO_MODULO)`, no formato do [DT_GUIDE §6.1](../../process/DT_GUIDE.md):

```markdown
### [decisão] DT-CTX-IA-PORTA-DE-AUDITORIA-01 — não existe porta de leitura de conversas alheias

- **ID:** DT-CTX-IA-PORTA-DE-AUDITORIA-01
- **Tipo:** Decisão não especificada (produto: haverá app de auditoria de conversas?)
- **Severidade:** 🟢 Baixa
- **Arquivo afetado:** `srv/ai-service.cds` (projeções `AiConversations`, `AiMessages`, `AiTraces`); `srv/ai-service.js` (`before READ` por dono)
- **Descrição:** Leitura no `/ai` é do dono para todo papel. Auditar conversas de outros usuários exige uma porta que hoje não existe. Desenho decidido para quando o app nascer: (1) projeção nova (`AiConversationsAudit` ou equivalente), `@readonly`; (2) `@(requires: ['Admin','TenantAdmin'])` próprio, porque o serviço exige só `AI.Read`; (3) sem `before READ` de dono — a ausência do filtro é a funcionalidade e por isso precisa de nome próprio; (4) irmãs para transcript e traces se a tela abrir o diálogo; (5) `createdBy` visível na tela; (6) nenhuma escrita nova — `renameConversation`/`deleteConversation` já aceitam o auditor.
- **Decisão tomada:** não criar a projeção antes do app — seria superfície sem consumidor (invariante 11). A `before READ` permanece sem exceção de papel.
- **Impacto / Risco:** pedido de titular de dados ou saída de colaborador é atendido hoje só pela manutenção (renomear/excluir), não por leitura.
- **Gatilho (se houver):** decisão de produto de criar o app de auditoria (abre PLAN próprio; a projeção nasce com a tela).
- **Data:** <data da execução>
```

```markdown
### [decisão] DT-CTX-IA-MASKING-GERENCIADO-01 — o módulo de masking do Orchestration não está ligado

- **ID:** DT-CTX-IA-MASKING-GERENCIADO-01
- **Tipo:** Decisão não especificada (ligar ou não a segunda camada de pseudonimização)
- **Severidade:** 🟢 Baixa
- **Arquivo afetado:** `srv/lib/ai/orchestration.js` (`module_configurations`); `srv/lib/ai/redactor.js`
- **Descrição:** `masking_module_config` não é enviado (`grep -c masking_module_config srv/lib/ai/orchestration.js` → 0). A pseudonimização que existe é a do produto (HMAC por tenant, catálogo como motor, varredura de texto livre). Decidir se a camada gerenciada entra exige medir custo, latência e o que ela alcança que o Redactor não alcança.
- **Decisão tomada:** manter só a camada do produto até a medição.
- **Impacto / Risco:** nenhum conhecido; a camada existente cobre as chaves do catálogo e as classes varridas (ficha §4).
- **Gatilho (se houver):** decisão do operador após medição no droplet (receita no runbook).
- **Data:** <data da execução>
```

```markdown
### [novo] DT-CTX-IA-RG-SEM-ROTULO-DE-GROUNDING-01 — o resource group do tenant nasce sem o rótulo de grounding

- **ID:** DT-CTX-IA-RG-SEM-ROTULO-DE-GROUNDING-01
- **Tipo:** Dívida técnica
- **Severidade:** 🟢 Baixa
- **Arquivo afetado:** `srv/lib/ai/resource-groups.js` (`ensureResourceGroup`); `mtx/sidecar/lib/ai-rg.js`
- **Descrição:** o RG `ctx-<tenant>` é criado sem `ext.ai.sap.com/document-grounding: true` (`grep -n "document-grounding" srv/lib/ai/resource-groups.js` → sem saída). Sem efeito hoje: a coleção do acervo vive no RG `default` (decisão IA-F0/IA-F2a). Passa a ser defeito quando um tenant usar BYO AI Core ou quando houver coleção por tenant — e a onboarding de grounding leva horas (medido 2026-09-25/26), então o rótulo precisa nascer com o RG.
- **Decisão tomada:** não rotular hoje — rotular todo RG abre uma janela de horas de 500 em cada onboarding sem consumidor.
- **Impacto / Risco:** primeiro tenant BYO ou primeira coleção por tenant espera horas pelo rótulo aplicado a posteriori.
- **Gatilho (se houver):** **VERIFICÁVEL**: PLAN com destination de AI Core de assinante (BYO) em `Planejado`, ou decisão de coleção por tenant.
- **Data:** <data da execução>
```

Linhas correspondentes: as duas de decisão no grupo *2. Aguardando decisão* da PENDENTES (hoje "0 DTs"); a de rótulo na REPRESADAS, com a condição de disparo acima; as três com área `IA / …`.

**Triagem das 21** — estado e área que cada uma passa a ter (ID, §, severidade e texto preservados, salvo a coluna "Mudança no texto"):

| DT | § | Área nova | Estado | Mudança no texto |
|---|---|---|---|---|
| DT-IA-PLANNER-SEM-SAIDA-FORA-DO-ALCANCE-01 | §38 | `IA / planner` | pendente | — |
| DT-IA-F2A-PROMPT-NA-CHAVE-DO-CACHE-01 | §38 | `IA / cache` | pendente | — |
| DT-CTX-COPILOT-TRANSCRICAO-SEM-ROLAGEM-01 | §39 | `IA / ctx-copilot (ctx-shell)` | pendente (bloqueada por `DT-CTX-FERRAMENTAL-NAVEGADOR-01`) | — |
| DT-COPILOT-AFINIDADE-POR-REGRA-1 | §24 | `IA / contexto` | **aguardando decisão** ("decisão do dono do copiloto", texto próprio) | — |
| DT-CTX-AI-CUSTO-SEM-DETECTOR-01 | §22 | `IA / custo` | pendente | o gatilho disparado em 2026-09-09 sai: na CONSOLIDADA, a linha *Gatilho* e a *Gatilho DISPARADO* viram **Decisão (operador, 2026-09-09):** alternativa (c), contador de `TurnoPerdido`, e **Gatilho:** a retomada da `DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01`, com a qual se funde; a linha da PENDENTES diz o mesmo em uma frase |
| DT-CTX-AI-TURNO-PAGO-E-PERDIDO-01 | §22 | `IA / custo` | pendente | — |
| DT-CTX-AI-TRACE-PROMPT-DO-PLANNER-01 | §22 | `IA / auditoria` | pendente | — |
| DT-CTX-COPILOT-CASCATA-FIM-DE-TURNO-01 | §22 | `IA / ctx-copilot (ctx-shell)` | pendente | — |
| DT-CTX-AI-STREAMING-01 | §20 | `IA / UX` | **represada** — condição **VERIFICÁVEL** (o limiar é o da própria DT): reclamação de latência registrada **ou** `SELECT AVG(durationMs) FROM mav_context_AiTraces WHERE operation = 'copilot.chat' AND createdAt >= ADD_DAYS(CURRENT_DATE, -30)` > 8000 no tenant | sai da PENDENTES, entra na REPRESADAS com a condição, e o título na CONSOLIDADA ganha `[⏸️ represada]`; o corpo fica intacto ([DT_GUIDE §4.4](../../process/DT_GUIDE.md)) |
| DT-CTX-AI-OUTCOME-FAILED-01 | §19 | `IA / contrato` | pendente | — |
| DT-CTX-AI-ORFAS-PREEXISTENTES-01 | §23 | `IA / dados` | pendente (procedimento de limpeza no runbook §3) | ganha o link ao runbook |
| DT-CTX-COPILOT-NORMAS-UI-RESIDUO-01 | §23 | `IA / ctx-copilot (ctx-shell)` | pendente | — |
| DT-CTX-COPILOT-HELPER-T-DUPLICADO-01 | §23 | `IA / ctx-copilot (ctx-shell)` | pendente | o gatilho fica só com a metade válida: **Gatilho:** a próxima frente que tocar o controller do copiloto (a onda de manutenção de conversas está em `done/`); a linha da PENDENTES idem |
| DT-CTX-COPILOT-CAMPOS-SEM-LEITOR-01 | §23 | `IA / ctx-copilot (ctx-shell)` | pendente | — |
| DT-CTX-COPILOT-BIFURCADA-SEM-AVISO-01 | §26 | `IA / contrato` | **aguardando decisão** ("decidir entre expor um sinal próprio na projeção ou parar de prometer", texto próprio) | — |
| DT-CTX-IA-TRES-CORRECOES-SEM-DISCRIMINADOR-01 | §26 | `IA / bancada` | pendente (⚠️ PARCIAL mantido) | — |
| DT-CTX-AI-TITULO-LATENCIA-AB-01 | §23 | `IA / UX` | represada (já) | só a área |
| DT-CTX-EXTRATO-CUSTO-POR-OPERACAO-01 | §26 | `IA / medição` (já) | pendente | — |
| DT-CTX-DEGRADACAO-IA-SEM-CREDITO-01 | §26 | `IA / crédito` (já) | pendente | — |
| DT-CTX-PLANNER-NAO-RECUSA-ADR0012-01 | §26 | `IA / arquitetura` (já) | pendente | — |
| DT-CTX-ESCOPO-CONGELADO-SEM-REGISTRO-01 | §26 | `IA / escopo` | pendente | — |

O índice de seções da CONSOLIDADA ganha a linha da §40 e a §20 passa a "1 (represada)". Os totais declarados no bloco conferível da CONSOLIDADA, no título dos grupos da PENDENTES e no título da REPRESADAS são recontados pelo critério já documentado lá, e fecham assim: corpo **88** = **79** acionáveis + **4** aguardando decisão + **5** represadas.

---

## 5. Testes

### 5.1 Cenários

| # | Cenário | Setup | Request | Esperado |
|---|---|---|---|---|
| TC-IAORG-1 | Documentação íntegra (happy) | ETAPAs 1–5 executadas; `npm run gen:index` | `npm run lint:docs` | exit 0 — links, regra-uma-sede, ADR, INDEX em dia, OpenAPI e ficha `--check` |
| TC-IAORG-2 | Nenhum comportamento muda (retrocompatibilidade) | baseline de `npm test` medido na ETAPA 0 | `npm test` | mesmo resultado do baseline (hoje `81 suíte(s): 80 pass, 0 fail, 1 skip`); diff de `srv/` restrito a linhas de comentário (`git diff -U0 srv/ \| grep -E "^[+-]" \| grep -vE "^[+-]{3}\|^[+-]\s*(//\|\*\|/\*)"` → sem saída) |
| TC-IAORG-3 | Guarda de link (rejeição) | inserir no `07` um link para `docs/ia/README.md` (inexistente) | `node scripts/lint-doc-links.js` | exit ≠ 0 nomeando o link; remover o link → exit 0 |
| TC-IAORG-4 | Narrativa histórica ausente | — | os greps de §1.3 (padrões `enquanto a exceção`, `até esta data`, `morava aqui`, `literalmente o que faltou`, `diretriz do operador`, `Antes, o handler`, e os três IDs de DT fechada) nos arquivos do módulo | sem saída — e, na ETAPA 0, cada padrão acerta ao menos uma linha, senão a prova seria vazia |
| TC-IAORG-5 | Conservação da dívida | contagem de `### ` na CONSOLIDADA antes (ETAPA 0: 85) | `grep -c "^### " docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` | 88; cada um dos 21 IDs com `grep -c` ≥ 1; nenhuma linha `~~` nos três registros |
| TC-IAORG-6 | Recorte do módulo por grep | — | `grep -c "IA /"` na PENDENTES e na REPRESADAS; o `awk` da seção 2 | 21 e 3; seção 2 com 4 linhas, todas `IA /` |
| TC-IAORG-7 | Contrato e ficha intactos | comentários do `.cds` editados | `node scripts/gen-openapi.js --check && node scripts/gen-ai-factsheet.js --check` | exit 0 nos dois |
| TC-IAORG-8 | Código compila | comentários editados | `node --check` em `srv/ai-service.js`, `srv/lib/ai/orchestration.js`, `srv/lib/ai/context-builder-scoped.js` e `srv/lib/ai/analysis-planner.js`; `npx cds compile srv/ai-service.cds --to json > /dev/null` | exit 0 |

Fallback/default e isolamento de tenant: não se aplicam — nenhum caminho de execução muda.

### 5.2 Cadeia de observação

Não se aplica: PLAN de documentação, comentários e registros, sem efeito visível ao usuário em runtime ([PLAN_GUIDE §3.8](../../process/PLAN_GUIDE.md), "quando não aplicar").

---

## 6. Riscos

| # | Risco | Impacto | Mitigação |
|---|---|---|---|
| R1 | Editar comentário altera código por acidente (uma crase, um `*/`) | Serviço não sobe | TC-IAORG-2 (diff só em comentários) e TC-IAORG-8 (compilação); P5 |
| R2 | A higiene vira reescrita cosmética do módulo inteiro | Diff grande, revisão impossível, risco R1 multiplicado | O inventário de §1.1 e a tabela de §3.3 são **fechados**: nada fora deles muda. Item novo descoberto na execução vai para os findings do PROMPT, não para o diff |
| R3 | Remover §6.3, §7 e §8 da `camada-de-ia` perde informação | Fato útil some | Cada item tem destino nomeado em §3.3 (DT, runbook, sede existente ou "vencido"); o texto removido continua no git |
| R4 | O `07` descreve a agência como se existisse | Leitor age sobre o que não existe (anti-padrão do guia §9) | Frase obrigatória no bloco *planos*: "hoje a IA não cria, não ativa, não altera e não exclui nada"; checklist com `grep -c "não cria, não ativa" docs/features/07_Motor_de_IA_Embarcado.md` → 1 |
| R5 | A adoção da 1.8.0 realoca parte do conteúdo (a tabela §4.2 vira seção 2 das fichas) | Duas sedes para o contrato das operações | Aceito e delimitado em P1: a §4.2 é **explicação** (como as naturezas funcionam); a ficha é **contrato** (o que cada capacidade declara) e aponta para a §4.2. O PLAN de adoção confere e re-aponta |
| R6 | Citações de DT **aberta** no código apodrecem quando a DT fechar (`srv/ai-service.js:413`; `context-builder-scoped.js:978`) — é exatamente o que aconteceu com as três DTs fechadas que este PLAN limpa | Comentário aponta para ID que só existe na RESOLVIDA | Aceito com detector: o checklist (§7) confere que toda DT citada em `srv/` está aberta, e a lição vai para a nota de fecho; a skill `close-dt` limpa só `docs/debt/`, e acrescentar `srv/` a ela é proposta de processo, registrada como finding |
| R7 | As cinco DTs de código do shell seguem em registro do backend | Quem opera o shell não as vê nos registros do shell | Decisão adiada com sede (P6): PLAN de coordenação em `pf` na próxima frente do shell que tocar o `ctx-copilot`; até lá a área `(ctx-shell)` as torna visíveis por grep |
| R8 | O runbook nasce com procedimento não executável (comando sem output esperado) | Runbook que não ajuda no incidente | Contrato de runbooks §3: todo comando copiável, todo passo com output nos dois casos; os comandos vêm **literais** da `camada-de-ia` §8 e do `README.txt` do anexo, ambos executados em 2026-09-25/26 |

---

## 7. Checklist

- [ ] `grep -c "Camada de IA (copiloto" AGENTS.md` → `1`; `grep -c "DT-CTX-IA-<SLUG>-NN" AGENTS.md` → `1`
- [ ] `ls docs/features/07_Motor_de_IA_Embarcado.md` → existe; `grep -c "^## " docs/features/07_Motor_de_IA_Embarcado.md` → ≥ 9 (as seções do guia §6); `grep -c "não cria, não ativa" docs/features/07_Motor_de_IA_Embarcado.md` → `1`
- [ ] `ls docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md` → existe; `grep -c "^## [1-5]\." docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md` → `5`; `grep -c "cf ssh mav-ctx-srv" docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md` → ≥ 1
- [ ] `grep -c "^### 4.2" docs/architecture/camada-de-ia.md` → `1`; `grep -n "^### 6.3\|Onde a IA-F2 quer chegar\|^### 8\.[1-6]\|Reservado\|Seis operações" docs/architecture/camada-de-ia.md` → sem saída; `grep -c "três superfícies" docs/architecture/camada-de-ia.md` → `1`
- [ ] `grep -n "Enquanto a exceção\|o que mudou (2026-09-08)" docs/api/07_IA_Copiloto.md` → sem saída; `grep -c "^## Dívida técnica e planos" docs/api/07_IA_Copiloto.md` → `1`; a linha `### 4.1` vem antes da `### 4.2` (`grep -n "^### 4\.[12]" docs/api/07_IA_Copiloto.md` em ordem crescente)
- [ ] `grep -n "diretriz do operador\|QUANDO O APP NASCER\|Até esta data\|literalmente o que faltou\|Antes, o handler" srv/ai-service.cds srv/ai-service.js srv/lib/ai/orchestration.js` → sem saída
- [ ] `grep -n "chat-scoped.v1" srv/lib/ai/*.js srv/ai-service.js` → sem saída; `grep -c "chat-scoped" srv/lib/ai/context-builder-scoped.js` → `5`
- [ ] Cada DT nova com `grep -c "<ID>" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥ 1; `grep -c "^## §40" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → `1`
- [ ] `grep -c "IA /" docs/debt/DIVIDAS_PENDENTES.md` → `21`; `grep -c "IA /" docs/debt/DIVIDAS_REPRESADAS.md` → `3`; `grep -n "Gatilho DISPARADO\|ETAPA 0 da onda de manutenção" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → sem saída
- [ ] Para cada um dos 21 IDs de §1.1: `grep -c "<ID>" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥ 1; `grep -n "~~" docs/debt/*.md` → sem saída
- [ ] Toda DT citada em `srv/` está aberta: para cada ID de `grep -rhoE "DT-[A-Z0-9-]+" srv/ai-service.cds srv/ai-service.js srv/lib/ai/ | sort -u`, `grep -c "<ID>" docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md` → ≥ 1
- [ ] `node scripts/gen-openapi.js --check && node scripts/gen-ai-factsheet.js --check` → exit 0
- [ ] `node --check` sem erro nos quatro `.js` tocados; `npx cds compile srv/ai-service.cds --to json > /dev/null` → exit 0
- [ ] `npm run gen:index` incluído; `npm run lint:docs` → exit 0
- [ ] `npm test` → igual ao baseline da ETAPA 0

---

## 8. Ordem de execução

| Etapa | Tarefa | Arquivo |
|---|---|---|
| 0 | Baseline e premissas: `npm test` (guardar o resumo); `grep -c "^### " docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`; o grep de narrativa de §1.3 (deve listar exatamente o inventário de §1.1); `ls docs/features/07_Motor_de_IA_Embarcado.md` falha; `grep -n "document-grounding" srv/lib/ai/resource-groups.js` sem saída; `grep -c -i nota srv/ai/prompts/chat-scoped.v2.md` ≥ 1 | — |
| 1 | Linha de frente (§4.1) | `AGENTS.md` |
| 2 | Runbook nasce com o conteúdo migrado (§4.3) e, na mesma janela, a `camada-de-ia` recebe as edições de §4.4 — §8 só vira ponteiro depois de o runbook existir | `docs/operations/runbooks/RUNBOOK_IA_COPILOTO.md`, `docs/architecture/camada-de-ia.md` |
| 3 | Documento funcional (§4.2), confirmando cada valor no código e nos docs técnicos | `docs/features/07_Motor_de_IA_Embarcado.md` |
| 4 | Contrato na voz do que é e bloco de dívida (§4.5); comentários de código (§4.6) | `docs/api/07_IA_Copiloto.md`, `srv/ai-service.cds`, `srv/ai-service.js`, `srv/lib/ai/orchestration.js`, `srv/lib/ai/context-builder-scoped.js`, `srv/lib/ai/analysis-planner.js` |
| 5 | Registros: §40 com as três DTs, triagem das 21, áreas, gatilhos vencidos, totais e índice (§4.7) | `docs/debt/DIVIDA_TECNICA_CONSOLIDADA.md`, `docs/debt/DIVIDAS_PENDENTES.md`, `docs/debt/DIVIDAS_REPRESADAS.md` |
| 6 | `npm run gen:index`; TC-IAORG-1..8; checklist §7 contra o baseline da ETAPA 0 | `docs/INDEX.md`, — |

Sem app UI5: o `ctx-copilot` não é tocado (frente do shell).
Sem *Contrato da frente*: frente única, executada pelo time interno, sem coordenação.
