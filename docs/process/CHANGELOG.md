# CHANGELOG da metodologia

Registro versionado da evolução da metodologia PLAN/PROMPT/DT deste template; cada entrada espelha o valor do arquivo `TEMPLATE_VERSION` na raiz.

## Como registrar uma mudança

Mudança de metodologia (regra nova, formato alterado, correção de processo) entra aqui como nova entrada **no topo**, no formato `## X.Y.Z (AAAA-MM-DD)`, dizendo o que mudou e por quê. Na mesma mudança: o arquivo [`TEMPLATE_VERSION`](../../TEMPLATE_VERSION) é atualizado para o mesmo valor e os guias/templates afetados são atualizados junto — o CHANGELOG registra a evolução, não substitui os guias. Projetos instanciados absorvem mudanças comparando o seu `TEMPLATE_VERSION` com o do template.

## 1.8.0 (2026-10-08)

**Absorvido do template o golden path de capacidades de IA** (origem: a entrada 1.8.0 de `tpl:docs/process/CHANGELOG.md`, de 2026-09-30) — decisão do operador em 2026-10-07, no `PLAN_CTX_IA_ADOCAO_GOLDEN_PATH`. O que passou a valer:

- **Norma** — [../standards/ai-capabilities.md](../standards/ai-capabilities.md) é a sede: classes de risco R1–R3, autonomia A0–A3, portões, avaliação, snapshot e as classes de discrepância `IA-1` a `IA-17`.
- **Invariante 10c** do [AGENTS.md](../../AGENTS.md) — capacidade de IA nasce governada —, com a linha *Camada de IA* apontando a norma e as fichas.
- **Fichas e guarda na cadeia** — [../ai/README.md](../ai/README.md) é o contrato; as três capacidades do produto têm ficha em `docs/ai/`, inventário gerado e trava de hash dos prompts (`srv/ai/prompts/prompts.lock.json`); `scripts/check-ai-capacidades.js` fecha o `lint:docs` (`npm run lint:ai`, `npm run gen:ai`). Toda operação do registry declara a capacidade que responde por ela, com paridade testada contra as fichas; o E2E real roda numa operação de produção, e a sonda `ai.ping` saiu do registry.
- **Harness e runner** — `test/evals/support/` traz o harness, o esqueleto de suíte e os casos de exemplo; `scripts/run-all-tests.js` ganhou `--only` (`npm run test:evals`) e `TEST_SUITE_TIMEOUT_MS`.
- **Guias** — [PLAN_GUIDE §4b](PLAN_GUIDE.md), [PROMPT_GUIDE §5.6](PROMPT_GUIDE.md), a seção 10 do [TEMPLATE_PLAN](templates/TEMPLATE_PLAN.md), a ETAPA 4 do [TEMPLATE_PROMPT](templates/TEMPLATE_PROMPT.md), [testing.md §5b](../standards/testing.md), [pitfalls.md §8](../standards/pitfalls.md) e a linha de capacidade de IA do [REVIEW_GUIDE](REVIEW_GUIDE.md); as skills `/new-ai-capability` e `/run-evals`; e o [revisor adversarial](../../.claude/agents/revisor-adversarial.md), declarado agente de leitura e com a frente de capacidade de IA.

**Adaptações locais** — cada uma na linha da cópia em [ORIGEM.md](ORIGEM.md):

- A guarda das capacidades se prova antes de julgar (`selfTest()` em subprocesso, com `--root` sobre duas raízes temporárias) e compara o número de fichas com o piso nomeado `PISO_FICHAS_COM_CAMADA` — o que o `check-autoprova` daqui exige de todo script que decide.
- O invariante é o **10c**, porque o 9 daqui é a fila única; a guarda, a skill e o teste da guarda o citam.
- A sede cita o §7.8 das armadilhas, que é o §7.6 da origem.
- `scripts/lib/contrato-suite.js` reconhece `Resultado: N passed, M failed` como fecho, e o `check-harness` aceita a suíte de avaliação que delega o fecho ao harness — só quando o harness o imprime.
- `check-exports-sem-consumidor` resolve o `require` por constantes encadeadas a partir de `__dirname`, a forma do teste do harness. `avaliar` e `skipSeAusente`, que o harness exporta para as suítes de avaliação, ficam sob `PENDENTE-CONSUMIDOR(PLAN_CTX_IA_ADOCAO_GOLDEN_PATH)` em `scripts/check-harness.js` até essas suítes existirem.
- O revisor adversarial mantém a frente 5 daqui (avaliação arquitetural); a de capacidade de IA é a 6.

**Decisão de aplicação:** as três capacidades — `EXPLICAR_ACHADO`, `CONVERSA_DE_RECORTE` e `NARRATIVA_DE_EVIDENCIA` — ficam em `Construção` até a avaliação do terceiro PROMPT do PLAN (`PROMPT_CTX_IA_ADOCAO_GOLDEN_PATH_AVALIACAO`); o segundo (`…_CONFORMIDADE`) fecha antes o que as fichas exigem do código.

## 1.7.0 (2026-09-23)

**Uma porta de runtime para os dois repositórios: build, deploy e navegador são do agente; juízo é do operador, item a item; git fica fora do DoD** — decisão do operador em 2026-09-23, medida antes de ser escrita:

- [PROMPT_GUIDE §5.4](PROMPT_GUIDE.md) passa a ser a **única sede** de quem executa a porta de runtime, nos dois repositórios: build, deploy e a sonda em navegador são do agente, em ciclo build → prova → ajuste até a ETAPA fechar, com a última volta contra o artefato deployado. A tabela de degraus ganha o quarto, **navegador** (renderização e comportamento; o que ele não fecha é **juízo**). Toda ETAPA de runtime traz dois blocos — *Prova de máquina* (o agente executa e cola o output) e *Juízo do operador* (item, onde olhar, o que tem de aparecer, o que era antes) —, e a `DT-VALIDATION-RUNTIME-PENDING` só carrega itens do segundo. Cláusula de transição, com gatilho: até `tools/navegador/` existir no shell (`PLAN_CTX_FERRAMENTAL_NAVEGADOR`), os itens de comportamento entram na dívida marcados `aguarda degrau 4`.
- [PROMPT_GUIDE §7 e §10.4](PROMPT_GUIDE.md) e [DT_GUIDE §6.5](DT_GUIDE.md): **git não é porta, não é dívida, não é pendência** — o arquivamento não espera commit. A dívida de runtime só nasce de item de juízo ou de ambiente genuinamente indisponível, e o ID leva o **sufixo do PROMPT** (`DT-VALIDATION-RUNTIME-PENDING-<SUFIXO>-<NN>`): a série reciclou `-01` três vezes e `-03` duas mesmo com a regra do "próximo número livre" escrita.
- [templates/TEMPLATE_PROMPT.md](templates/TEMPLATE_PROMPT.md): o bullet 7 do protocolo e o bloco `Runtime` com as duas listas. A guarda `scripts/check-prompt-validacoes.js` ganha a regra **(e)**: bloco de juízo sem bloco de máquina é reprovado (self-test de 4/4 para 5/6; mutação M-PR-1).
- Skills [`/run-prompt`](../../.claude/skills/run-prompt/SKILL.md) (FASE 3, itens 6 e 7; FASE 4, item 3) e [`/sessao-dev`](../../.claude/skills/sessao-dev/SKILL.md) ("o que não faz"): apontam para a sede em vez de repetir a regra.
- `mav-context-engine-shell/docs/new-app-guide.md` §10 item 4, §11 item 3, §12 e "Fora do código": deixam de dizer que build é do operador e passam a apontar para a sede; ficam só as armadilhas específicas do shell (`mbt` global, `check-dist` antes do deploy, exit do build antes do pipe).

**Por que virou norma — a medição de 2026-09-23:** desde a decisão de 2026-09-08 que tirou build e deploy do shell do agente (reproduzida em `mav-context-engine-shell/docs/work/done/PROMPT_CTX_ONBOARDING_EDICAO_FONTES.md:22`, **sem razão registrada em lugar nenhum**), dos 7 fechamentos de porta de runtime do shell, 2 têm ressalva escrita de evidência não colada e 1 nunca foi confirmado, encerrado por superação. Antes do corte, o ciclo que esta entrada escreve **já existia e já era do agente**: `docs/work/done/DIVIDA_TECNICA_RESOLVIDA.md:268` registra, em 2026-08-19, *"Chromium headless (Playwright) com sessão real de usuário … em 3 rodadas de correção + build + deploy … 3 defeitos Altos que nenhum teste em node pegaria"*. Na E3a, a regressão do `capsReady` só apareceu na sessão autenticada, depois de suíte verde e roteiro conferido. A decisão de 2026-09-08 juntou numa frase só duas coisas de natureza diferente — build/deploy (parte da entrega, verificável) e git (gestão do repositório, do operador) —; esta entrada as desamarra. Os pares arquivados que citam "Diretiva 8" e "build do operador" são história e não foram reescritos.

**Piloto:** a E3b (`PROMPT_CTX_REGRAS_AUTORIA_COMPLETA_AUTORIA_RULES`) é a primeira entrega sob a regra: build, deploy e sessão autenticada executados pelo agente, e a dívida `-E3B-01` reduzida a dois itens de juízo (U1, U4) e seis `aguarda degrau 4`.

**Retropropagação:** ao golden path `mav-cap-template` foram a `1.6.4` e esta, juntas (o quarto degrau referencia o terceiro); `1.6.0`, `1.6.1` e `1.6.3` seguem pendentes, nomeadas em `TEMPLATE_VERSION`.

## 1.6.4 (2026-09-18)

**Sessão autenticada no DEV como degrau mais alto da porta de runtime** — pedido do operador, depois de a prática achar três defeitos que a suíte não via, um deles reproduzido no artefato deployado:

- [PROMPT_GUIDE §5.4](PROMPT_GUIDE.md) passa a exigir, **sem perguntar**, que havendo credencial de usuário temporário de DEV na conversa o executor abra a sessão e exercite o artefato deployado. A seção nomeia os três degraus (bancada com dublês, sonda com autenticação simulada, sessão autenticada), o que a sessão tem de provar, o que ela **não** fecha (renderização) e a higiene da credencial.
- Skill nova [`/sessao-dev`](../../.claude/skills/sessao-dev/SKILL.md) carrega a receita executável — rotas, *password grant* no subdomínio do assinante, o fluxo de navegador até o cookie do approuter, a bateria e o cruzamento em cinco lentes. Ela referencia a norma em vez de repeti-la.
- A skill [`/run-prompt`](../../.claude/skills/run-prompt/SKILL.md) ganha o passo correspondente na FASE 3.

**Por que virou norma:** a mesma entrega tinha passado por suíte verde, sonda no contêiner e roteiro conferido, e ainda assim três defeitos sobreviveram — o mais grave travava os campos de conteúdo da segunda regra aberta em diante. Nenhum caso encadeava os verbos na ordem em que o usuário os usa. Sessão autenticada e comparação do artefato servido contra a fonte é o que os achou.

## 1.6.3 (2026-09-16)

**Classificação de findings e avaliação arquitetural na revisão** — ajustes solicitados pelo operador:

- [DT_GUIDE §1](DT_GUIDE.md) consolida a definição de finding crítico, o tratamento de correções ordinárias e a consideração de decisões já autorizadas. [PROMPT_GUIDE §10.2](PROMPT_GUIDE.md) referencia essa sede; a parada por contrato divergente e o critério de custo do §6.11 permanecem.
- [REVIEW_GUIDE §3.1](REVIEW_GUIDE.md) acrescenta avaliação explícita de acoplamento, extensibilidade, crescimento de estado e dívida introduzida. O [template de revisão](templates/TEMPLATE_PLAN_REVISAO.md), o [roteiro compartilhado](../../.claude/agents/revisor-adversarial.md) e a [skill do Codex](../../.agents/skills/revisor-adversarial/SKILL.md) incorporam essa avaliação.
- Aplicação ao [PLAN do motor agnóstico](../work/done/PLAN_CTX_MOTOR_REGRAS_AGNOSTICO_MASTER.md): custos de extensão, ciclo de vida do estado e aceites correspondentes, com decisões de custo anteriores à implementação.

## 1.6.2 (2026-09-12)

**A regra de consumidor ganha leitor, condição de saída e portão executável** — correção de processo ORIGINADA neste repositório, medida sobre a própria regra: desde 2026-08-07 nove marcadores entraram no código e cinco foram consumidos em dias, mas os três vivos pertencem a frentes já arquivadas ou nunca abertas, e a revisão de 2026-09-11 achou coluna gravada e nunca lida sem marcador. A regra cobria só o código antecipado; o código morto real vinha de sobre-exportação, de coluna com escritor sem leitor e de sobra. O que passou a valer:

- **[../standards/cap-backend.md §4 regra 6](../standards/cap-backend.md)** (sede) e **[../../AGENTS.md](../../AGENTS.md) invariante 11** — consumidor de coluna é **leitor**, não escritor; o marcador **morre com a frente** que o nomeia (consumido ou removido antes de o par ir para `done/`); a guarda `scripts/check-exports-sem-consumidor.js`, especificada na onda de guardas do PLAN de ajustes da revisão (§4.3.4, regras d–f), acusa export sem leitor, coluna sem leitor e marcador de frente arquivada, com `--diff HEAD` como triagem da entrega.
- **[templates/TEMPLATE_PROMPT.md](templates/TEMPLATE_PROMPT.md) N+1.0** e **[PROMPT_GUIDE §6.10](PROMPT_GUIDE.md)** — a última ETAPA de todo PROMPT roda o inventário e decide cada marcador e cada símbolo novo sem consumidor: call site, marcador ou remoção. Nada é herdado.
- **[PLAN_GUIDE §3.4](PLAN_GUIDE.md)** — a marca do PLAN é a mesma palavra do código, `PENDENTE-CONSUMIDOR`; a marca `PROJETADA` (zero usos em 45 PLANs arquivados) sai.
- **`mav-context-engine-shell/docs/qualidade-ui.md §22`** — a regra chega ao shell, para membro de controller, caminho de modelo, chave i18n e dependência AMD, com as guardas da mesma onda.
- Retropropagada ao `mav-cap-template` na mesma data (1.5.1: invariante 8 lá, cap-backend §4 regra 6, PROMPT_GUIDE §6.10, PLAN_GUIDE §3.4, TEMPLATE_PROMPT N+1.0).

## 1.6.1 (2026-09-12)

**O PLAN de revisão nomeia o sucessor, e o anexo abre pelo objetivo** — correção de processo ORIGINADA neste repositório, depois que o operador abriu o par arquivado da revisão dos módulos de maior risco e não encontrou a especificação do que seria implementado: ela vivia no PLAN de ajustes sucessor, nomeado só no último parágrafo da nota de fecho, e o `README.txt` do anexo começava pelo índice. O que passou a valer:

- **[REVIEW_GUIDE §6](REVIEW_GUIDE.md)** — o PLAN de revisão não implementa nenhum destino; a especificação é de um PLAN de ajustes `PLAN_<DOMINIO>_AJUSTES_<SLUG>` derivado da §5, e o TL;DR da revisão e o README do anexo o nomeiam antes de qualquer índice. Item novo no checklist do §8 — vale para revisões criadas a partir desta versão; o par arquivado de 2026-09-11 que a motivou recebeu só o README do anexo.
- **[../work/README.md §5](../work/README.md)** — sede da convenção de anexos de um par: `anexos/<NOME_DO_PLAN>/`, `README.txt` obrigatório que abre pelo objetivo do PLAN, `.txt`/`.json` durante a execução e `.md` na publicação, backup fora de `docs/`.
- **[templates/TEMPLATE_PLAN_REVISAO.md](templates/TEMPLATE_PLAN_REVISAO.md)** — o TL;DR já nasce com a frase do sucessor.

## 1.6.0 (2026-09-07)

**PLAN de revisão, catálogo de discrepâncias e endurecimento em quatro sedes** — mecanismo ORIGINADO neste repositório, a partir da revisão adversarial das duas entregas do copiloto (2026-09-06/07), que encontrou nove classes de discrepância com a suíte verde. O que passou a valer:

- **[REVIEW_GUIDE.md](REVIEW_GUIDE.md)** — um tipo próprio de PLAN cujo produto é uma tabela de achados, não uma funcionalidade: perímetro inventariado, catálogo fechado de **16 classes de discrepância** (cada uma com assinatura, detector mecânico e instância registrada neste repo), gatilhos de periodicidade, método com passada cética de ônus invertido, e destinos declarados (correção, DT, norma na sede, guarda executável, aceito). Premissa: um gerador probabilístico oscila e inventa; regra em guia reduz, medição periódica é o que pega.
- **[templates/TEMPLATE_PLAN_REVISAO.md](templates/TEMPLATE_PLAN_REVISAO.md)** — o esqueleto copiável, com as 16 classes pré-listadas (classe pulada leva motivo).
- **[PLAN_GUIDE §2](PLAN_GUIDE.md)** — o PLAN de revisão como tipo próprio.
- **[PROMPT_GUIDE §6.4](PROMPT_GUIDE.md)** — a segunda âncora de premissa de framework é o projeto de referência; sem nenhuma, é HIPÓTESE com porta em tela. Comentário que afirma é asserção e vem com o grep.
- **[PROMPT_GUIDE §6.7](PROMPT_GUIDE.md)** — a validação do PROMPT é guarda e pode ter o sinal errado: cada grep é rodado contra o código como deve ficar antes de valer.
- **[../standards/testing.md §4.5](../standards/testing.md)** — o dublê que injeta o que a produção resolve depois tem ponto cego, inventariado membro a membro.
- **`mav-context-engine-shell/docs/qualidade-ui.md §21`** — texto padrão é da view; o controller só calcula o que leva parâmetro, nunca num construtor de estado.

## 1.5.0 (2026-08-26)

**Leitura por tarefa, invariante como ponteiro, invariante 8 executável** — mecanismo ORIGINADO neste
repositório e retropropagado ao `mav-cap-template` na mesma data. O que passou a valer:

1. [docs/ONBOARDING.md](../ONBOARDING.md) §1 lê **conforme a tarefa**: executar PROMPT não lê contexto de
   produto (o PLAN já traz as premissas); escrever PLAN lê `PLAN_CTX_MASTER §0` + a entrada da frente no
   ROTEIRO; decidir arquitetura lê `OVERVIEW §7`. Os quatro documentos fundadores ficam como leitura de
   primeira vez do humano. Armadilhas se listam por `grep -n "^### "`, não lendo `pitfalls.md` inteiro.
2. [AGENTS.md](../../AGENTS.md): cada invariante é a regra em uma linha + link para a **sede** do texto
   integral (runbook, standard, ADR README, ADR); a numeração 1–12c é estável porque outros documentos a
   citam por número. A sede manda; o AGENTS não a repete.
3. Invariante 8 (`orgunit` em 0) deixou de ser prosa: `test/lib/test-invariante-orgunit.js` roda em
   `npm test` e no CI e nomeia arquivo:linha.
4. `docs/standards/cap-backend.md` §1 ganhou o item 8 — escrita é CRUD guardado; action só com semântica
   própria — a única regra que ainda não tinha sede.
5. **"Uma regra tem UMA sede" virou gate executável**: [scripts/lint-regra-uma-sede.js](../../scripts/lint-regra-uma-sede.js)
   (tag `[lint:regra-uma-sede]`, dentro de `npm run lint:docs`) acusa regra com lead em negrito copiada ou
   quase-copiada (Jaccard ≥ 0,75) entre dois documentos normativos vivos **sem que um referencie o outro**
   — link, nome-base do documento ou `invariante N`. Referenciar isenta, porque é o que a regra pede.
   Fora do corpus: `work/`, `done/`, `archived/`, templates, CHANGELOG, INDEX. Calibrado no acervo real
   antes de ligar: os dois falsos positivos encontrados (adendo datado em `## Observações`; rótulo
   "Escopo — onde a decisão NÃO vale:") são casos negativos permanentes de
   `test/lib/test-lint-regra-uma-sede.js`, e as duas duplicatas reais que ele achou na primeira rodada
   foram corrigidas por referência à sede. O lint não julga paráfrase — isso continua sendo o `grep` de revisão.

Motivação: um agente sem memória entre sessões lia ~82k tokens de documentação antes de tocar código
(54k só nos fundadores, 17k no `pitfalls.md`), a maior parte sem relação com a tarefa. Contexto gasto
em leitura que a tarefa não usa é contexto que falta para o código. A regra geral: **uma regra tem
uma sede** ([ADR README §6.1](../architecture/adr/README.md), regra 4) — e princípio genérico de
engenharia mora em `standards/`, nunca em ADR.

## 1.3.0 (2026-08-10)

**ADR substituída sai do diretório ativo (`archived/`), com lint como call site** — mecanismo ORIGINADO
neste repositório e retropropagado ao `mav-cap-template` na mesma data. O que passou a valer aqui:

1. `checkArchivedAdrs()` em [scripts/lint-doc-links.js](../../scripts/lint-doc-links.js) (tag
   `[lint:adr-archived]`): ADR no diretório ativo cuja seção Status diga `Substituída por` derruba
   `npm run lint:docs`, com arquivo:linha e o ponteiro para os 4 atos do
   [README de ADRs §4](../architecture/adr/README.md).
2. [AGENTS.md](../../AGENTS.md) — invariante 12: marcar Status e mover para `archived/` são o MESMO ato;
   relink dos documentos ativos para o sucessor.
3. Praticado nos 3 arquivamentos reais deste repo: ADR-0003→0014, ADR-0015→0024, ADR-0019→0023
   (tabela Arquivadas do índice §5).

Motivação: sem lint, o passo do `mv` dependia de disciplina — decisão morta convivendo com decisão viva
obriga cada leitor a conferir Status arquivo por arquivo.

## 1.2.0 (2026-08-10)

**ADR aceito: corpo inalterável + seção `## Observações` apendável** — regra revisada pelo operador em
2026-08-10 ("essa regra de nunca modificar ADR está prejudicando o projeto"), na revisão de escopo em que o
[ADR-0029](../architecture/adr/ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) restringiu a leitura
de ADRs aceitos. O corpo (Contexto, Decisão, Alternativas, Consequências) segue inalterável; adendos entram
como entradas **aditivas e datadas** (`- **AAAA-MM-DD** — texto`) na seção final `## Observações`, para três
usos: adendo de regra, correção factual descoberta depois, esclarecimento de leitura — observação **nunca**
muda a Decisão. Codificada no [README de ADRs §4](../architecture/adr/README.md); praticada em
ADR-0017, ADR-0023 e ADR-0027. Originada neste repositório e retropropagada ao `mav-cap-template`.

## 1.1.0 (2026-08-08)

**Protocolo de execução para PROMPTs** — a metodologia passa a disciplinar também o comportamento do agente EXECUTOR, não só a redação:

1. [PROMPT_GUIDE.md](PROMPT_GUIDE.md) ganhou o **§10 — Protocolo de execução** (Fontes normativas renumeradas para §11): execução em sequência como regra-mestra; 3 regras de qualidade (Read-antes-de-Edit no mesmo turno, validação por etapa com linha de progresso verbatim, TodoWrite de todas as ETAPAs); lista FECHADA de "PARE E PERGUNTE" consolidando as paradas antes espalhadas (ETAPA 0 divergente §5.3, finding crítico DT_GUIDE §1, MEIO-TERMO §5.5, fronteira PLAN_GUIDE §4.1, premissa caída ONBOARDING §3) mais os gatilhos de âncora morta, contrato divergente, ambiguidade sem caminho conservador e invenção; lista "NÃO PARE PARA" (etapa verde não pede confirmação); contrato do RELATÓRIO FINAL alinhado ao DoD de 3 portas — pendência de runtime só como `DT-VALIDATION-RUNTIME-PENDING-<NN>` completa, nunca "smoke pendente — checks listados" (§5.4).
2. [templates/TEMPLATE_PROMPT.md](templates/TEMPLATE_PROMPT.md) carrega o bloco `## Protocolo de execução` — todo PROMPT novo nasce com o contrato inline; checklist do §9 e anti-padrões do §8 amarrados ao §10.
3. Skill nova `/run-prompt` (`.claude/skills/run-prompt/`) executa PROMPTs sob o protocolo (com handoff para `/close-dt`); `/new-prompt` valida a presença do bloco; `AGENTS.md` aponta o §10.

Motivação: execuções paravam entre etapas verdes para pedir confirmação (fricção sem ganho de segurança) e relatórios registravam pendência de runtime na fórmula vaga que o §5.4 já rejeitava.

## 1.0.0+ctx.f0 (2026-08-06) — instanciação MAV Context Engine

Repositório instanciado do `mav-cap-template` v1.0.0 (frente F0, `PLAN_CTX_FUNDACAO`): nome `mav-context-engine`, namespace `mav.context`; banco adaptado de PostgreSQL para **SAP HANA Cloud + `cds-mtxs`** ([ADR-0014](../architecture/adr/ADR-0014-hana-cloud-e-cds-mtxs.md) substitui o ADR-0003; geração `@sap/cds` ^10); ADRs 0006–0018 materializados; lições L1–L10 registradas em [pitfalls.md](../standards/pitfalls.md); os 4 documentos fundadores do produto (POSICIONAMENTO, OVERVIEW, PLAN master, ROTEIRO) preexistiam à instanciação e foram preservados byte a byte.

## 1.0.0 (2026-08-04)

Primeira versão do template. Conteúdo destilado dos repositórios do produto MAV Sentinel (backend CAP e shells UI5, 2025–2026): as variantes backend e frontend da metodologia foram unificadas, tudo que era específico do domínio de origem foi removido e os defeitos estruturais observados na prática foram corrigidos deliberadamente:

1. Guias normativos vivem em `docs/process/` e `docs/standards/` — nunca em pasta `archive/` (norma viva não sinaliza obsolescência).
2. Todo formato normatizado tem template copiável ao lado, em [templates/](templates/TEMPLATE_PLAN.md) — na origem os formatos eram descritos apenas em prosa.
3. ADRs existem desde o dia zero ([../architecture/adr/README.md](../architecture/adr/README.md)); decisão arquitetural não fica enterrada dentro de PLAN.
4. **Remover, não tachar** é a regra única para dívida técnica resolvida — a contradição entre os guias de origem foi resolvida a favor de remover ([DT_GUIDE.md](DT_GUIDE.md)).
5. `docs/INDEX.md` é GERADO por `scripts/gen-index.js` — não existe índice manual defasado.
6. Metodologia única backend+frontend — fim das duas variantes divergentes ([PLAN_GUIDE.md](PLAN_GUIDE.md) e [PROMPT_GUIDE.md](PROMPT_GUIDE.md) unificados, com seções condicionais por camada).
7. CI existe desde o dia zero e roda os lints de invariante: links relativos, INDEX em dia, suíte de testes e compilação CDS.
8. Instrução de agente vive em UM lugar (`AGENTS.md` + `.claude/`), sem duplicatas em outros diretórios de instruções.
9. Conhecimento de execução é versionado no repositório em [../standards/pitfalls.md](../standards/pitfalls.md) — nunca em memória local de agente.
10. Scripts de automação em Node.js puro (não bash), portáveis Windows/Linux, com contrato de saída de suítes `0`/`42`/FAIL.

Contexto histórico completo e alternativas rejeitadas: [ADR-0001 — Metodologia PLAN/PROMPT/DT](../architecture/adr/ADR-0001-metodologia-plan-prompt-dt.md).
