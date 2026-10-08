# Guia de criação de PLAN de revisão

Como planejar e conduzir a revisão periódica do que a IA produziu — código, testes, guardas, comentários e documentos — com um único objetivo: encontrar discrepâncias entre o que está escrito e o que é verdade, antes que elas virem defeito em produção ou premissa falsa da próxima entrega.

---

## 1. O que é um PLAN de revisão

Um PLAN de revisão é um PLAN cujo produto **não é uma funcionalidade: é uma tabela de discrepâncias com evidência**. O objeto da revisão é o que execuções anteriores de PROMPT deixaram no repositório — e o sujeito sob suspeita é a própria IA que as executou.

Ele se distingue de três coisas parecidas:

| Não é | Por quê |
|---|---|
| Revisão de PR | Essa é ato do operador, em git, sobre um diff. O PLAN de revisão olha o **estado**, não o diff — inclusive o que nenhum diff recente tocou e a entrega nova expôs |
| A revisão adversarial dentro de um PROMPT | Essa é etapa da entrega ([PROMPT_GUIDE §6.7](PROMPT_GUIDE.md)) e mede a mudança recém-feita. O PLAN de revisão é periódico, tem perímetro próprio e mede também o que já estava lá |
| Auditoria pontual (a de front-end de 2026-09-06) | Aquela mediu sintomas em navegador, uma vez. Esta é sistemática, repetível, e nasce de um catálogo fechado de classes de discrepância |

## 2. Por que existe

Um gerador probabilístico **oscila e inventa**. Não é defeito de configuração nem de prompt: é a natureza da ferramenta, e nenhuma regra em guia elimina o comportamento — regras reduzem a frequência e dão nome ao que aconteceu. O que resta é **medir depois**, periodicamente, com o mesmo rigor que se exige da entrega.

Este repositório tem o registro do que isso produz na prática. Só nas duas entregas do copiloto de 2026-09-06/07, medidas por revisão adversarial:

- um comentário afirmando que só havia um `placeholder` na tela, quando havia dois;
- um `noDataText` movido da view (binding i18n, sempre correto) para um cálculo no controller que roda **antes** de o bundle chegar — chave crua na tela para quem não tem `AI.Read`, invisível à suíte porque a bancada injeta o bundle;
- uma validação de PROMPT (`grep filtrarMatrizes → 0`) que **reprovaria a implementação correta**, porque o teste nomeia a função para provar que ela sumiu;
- uma instrução de validação em runtime ("concluir o assistente e ver o polling") irreproduzível por omitir três precondições;
- uma guarda executável que, como especificada, **não alcançaria nenhuma** das duas ocorrências históricas que ela existia para pegar;
- três guardas no executor que sobreviviam à própria remoção com a suíte verde;
- um teste que passava antes de qualquer asserção rodar (IIFE síncrona com `process.exit`);
- um comentário de código prometendo "a conversa fica com o escopo nulo" na linha imediatamente acima da aresta que **apaga** a conversa;
- número em documento (23 casos) que o comando de medição desmente (36 chamadas).

Nenhum desses foi pego pela suíte. Todos foram pegos por **medição adversarial posterior**. É isso que este guia sistematiza.

## 3. O catálogo de discrepâncias

O núcleo do PLAN de revisão é este catálogo. Cada classe tem uma **assinatura** (como ela se apresenta), um **detector** (mecânico — grep, comando, mutação; nunca "ler com atenção") e uma **instância registrada** neste repositório. Uma revisão que não percorre o catálogo inteiro declara, por classe, por que a pulou.

| # | Classe | Assinatura | Detector | Instância registrada |
|---|---|---|---|---|
| D1 | **Prosa que afirma o que o código não faz** | Comentário, doc ou PLAN com "só existe aqui", "nunca", "sempre", "N ocorrências", "X garante Y" | Toda afirmação de unicidade, ausência, contagem ou garantia → o `grep`/comando que a prova, rodado agora | `placeholder` "só existe aqui" com dois na view; `AiTraces.promptVersion` documentado como v2 e gravado v1 ([done/PROMPT_CTX_COPILOT_REFINO F14](../work/done/PROMPT_CTX_COPILOT_REFINO.md)) |
| D2 | **Premissa de API sem âncora** | Nome de propriedade/evento/parâmetro de framework usado em código, comentário ou PROMPT sem `arquivo:linha` que o prove | Toda API de framework citada → âncora no repo, ou no projeto de referência; sem nenhuma, marcar **HIPÓTESE** com porta em tela (ver [PROMPT_GUIDE §6.4](PROMPT_GUIDE.md)) | `getParameter("newValue")` (ancorado depois no Sentinel `MatrixList.controller.ts:347`); `DetailAndActive` (hipótese declarada, [PLAN_CTX_COPILOT_MANUTENCAO_CONVERSAS §3.6](../work/done/PLAN_CTX_COPILOT_MANUTENCAO_CONVERSAS.md)) |
| D3 | **Movimento de responsabilidade que abre janela de tempo** | "Movi X de A para B" sem perguntar quem preenche B e quando | Para cada valor movido: quem o popula, em que momento do ciclo de vida, e quais caminhos rodam **antes** | `noDataText` da view para `_emptyState()`, que roda antes do bundle ([PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO F5](../work/done/PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md)) |
| D4 | **Ponto cego de bancada** | O dublê injeta pronto o que a produção resolve depois (bundle, view, modelo, sessão) | Listar cada membro injetado em cada `montar*`/`alvo`; para cada um, quando a produção o popula e se algum caminho roda antes — regra em [testing.md §4.5](../standards/testing.md) | `_oBundle` injetado no `alvo` do `montarChat`; o dublê permissivo do paginador que aprovava o `$top` que o módulo real recusa ([done/PLAN_CTX_COPILOT_REFINO §1.1](../work/done/PLAN_CTX_COPILOT_REFINO.md)) |
| D5 | **Guarda ou validação com sinal errado** | Guarda que aprovaria o errado; validação de PROMPT que reprovaria o certo | Mutação em toda guarda ([PROMPT_GUIDE §6.7](PROMPT_GUIDE.md)); toda validação de PROMPT rodada contra o código **como ele deve ficar** antes de valer | `grep -c filtrarMatrizes → 0` reprovando o TC-CEN-1 correto (F3); a guarda de call site que não alcançava nenhuma ocorrência histórica ([refino F4](../work/done/PROMPT_CTX_COPILOT_REFINO.md)) |
| D6 | **Número ou âncora que não se reproduz** | Contagem, linha ou hash em documento sem o comando que o gerou | Todo número em PLAN/PROMPT/DT é saída de um comando nomeado; re-rodar na ETAPA 0 e na revisão | "23 casos" contra `grep -c "montarChat("` = 36 (F1); cinco âncoras de linha defasadas no PROMPT do refino |
| D7 | **Instrução de validação sem precondição** | "Abrir X e ver Y" sem dizer o estado necessário, o botão exato, a cadência e o que uma ausência significa | Toda instrução de runtime tem: precondições, ação exata, saída esperada concreta, e o que falha se não aparecer ([PROMPT_GUIDE §5.4](PROMPT_GUIDE.md)) | Item 5 da `DT-VALIDATION-RUNTIME-PENDING-08`, reescrito em [RESOLVIDA §33](../work/done/DIVIDA_TECNICA_RESOLVIDA.md) |
| D8 | **Reimplementação do que o core já dá** | Método num controller de app com o mesmo papel de um método do `base-controller-core` (ou de `srv/lib`) | Para cada método privado de app, `grep` do core pelo nome e pelo papel; duplicata é achado mesmo quando funciona — diverge na primeira correção que alcança só uma | `_t` do copiloto (bundle cacheado) × `t()` do core (`base-controller-core.js:133`, bundle lido a cada chamada) |
| D9 | **Caminho escrito sem leitor** | Propriedade de modelo, coluna ou campo que só aparece em escrita | `grep` de cada caminho `setProperty`/coluna contra leituras e bindings; zero leitor = morto ou PROJETADO sem marca ([cap-backend §4 regra 6](../standards/cap-backend.md)) | `/conversations/count` no copiloto |
| D10 | **Escrita dupla** | Dois escritores para o mesmo caminho (binding TwoWay + handler; dois handlers) | Para cada caminho de modelo, contar escritores; dois é redundância a decidir, não a tolerar | `value="{ui>/conversations/query}"` TwoWay + `onSearchConversations` gravando o mesmo valor |
| D11 | **Desvio de norma compartilhado por vizinhos** | Dois ou mais controles/arquivos violando a mesma norma da mesma forma | Rodar o `grep` que cada norma declara (a "Verificação rápida" de `mav-context-engine-shell/docs/qualidade-ui.md`), app a app; desvio com 2+ instâncias é **conflito norma × prática** a decidir — nunca corrigir em silêncio só o novo | `enabled=` em vez de `visible=` sem permissão, em dois botões da mesma barra (norma §6 diz "esconde") |
| D12 | **Teste que passa medindo o vácuo** | Suíte verde com a guarda removida; asserção que nunca roda; contador anti-vacuidade ausente | Mutação; conferir que cada `caso()` é aguardado; contadores de cobertura mínimos | IIFE síncrona com `process.exit` antes das asserções ([refino F5](../work/done/PROMPT_CTX_COPILOT_REFINO.md)); BAT-1/2/3 (F9); CP4 medindo um toast já removido (F6) |
| D13 | **Promessa sem código que a cumpra** | Comentário de schema, ADR ou PLAN afirmando um comportamento que nenhum handler implementa | Para cada "X deixa Y nulo / X continua legível / X é atômico", o teste que mede Y; sem teste, o `grep` do handler | "A conversa fica com o escopo nulo" na linha acima da aresta `LIMPA`, que é `DELETE` ([PLAN_CTX_COPILOT_MANUTENCAO_CONVERSAS §1.1](../work/done/PLAN_CTX_COPILOT_MANUTENCAO_CONVERSAS.md)) |
| D14 | **Importação, stub ou dependência sem uso** | Dependência AMD declarada e não usada; dublê para dependência inexistente; helper importado e não chamado | `grep` de cada nome importado/dublado pelo uso no arquivo | O dublê de `sap/ui/core/Fragment` declarado para um controller que carrega fragmento pelo core (F4 da onda 1) |
| D15 | **Divergência da referência sem decisão declarada** | Padrão diferente do projeto de referência sem uma linha dizendo por quê | Diff por padrão contra a referência, não analogia ([PROMPT_GUIDE §6.6](PROMPT_GUIDE.md)); toda divergência é **declarada com motivo** ou corrigida | `+` só ícone e `Transparent` × Sentinel texto + ícone `Emphasized` — declarada (instrução do operador) |
| D16 | **Dano de sessão paralela ou merge** | Símbolo recém-escrito que sumiu; dois blocos concorrentes na mesma view; `dist/` construído no meio | `grep` do estado antes e depois de cada etapa; `check-view-integrity`; conteúdo do `dist` conferido, não a data ([pitfalls §5.9 e §4.14b](../standards/pitfalls.md)) | Frentes A e C revertidas no meio da execução ([refino F3](../work/done/PROMPT_CTX_COPILOT_REFINO.md)); o merge `4a56530` com 22 ids duplicados |

**Regra do catálogo:** uma classe nova entra aqui quando uma revisão encontra uma discrepância que nenhuma linha acima descreve — com detector mecânico e instância. Classe sem detector é intenção, não regra.

**Capacidade de IA.** Revisão que alcança código que chama modelo de linguagem percorre também as classes `IA-1` a `IA-17` de [ai-capabilities.md](../standards/ai-capabilities.md) §9.4, com o detector de cada uma; a sede das classes é lá.

### 3.1 Avaliação arquitetural

Além das classes do catálogo, a revisão avalia os quatro aspectos abaixo sobre o perímetro informado. Cada aspecto recebe evidência do código/desenho e um resultado: conforme, achado, não aplicável com motivo ou não pôde ser medido. Em PLAN ainda não implementado, diferencie estado atual observado de consequência prevista; critérios de aceite planejados não são provas já executadas.

| Aspecto | Avaliação e evidência exigidas |
|---|---|
| Acoplamento | Identificar donos das responsabilidades e dependências diretas/transitivas entre núcleo, adaptadores e consumidores. Confrontar imports e call sites com os contratos aprovados; indicar onde uma variação de origem obriga a mudar outro domínio. Aplicar [cap-backend §1](../standards/cap-backend.md). |
| Extensibilidade | Percorrer uma próxima extensão concreta da mesma classe: arquivos que seriam adicionados, arquivos existentes que precisariam mudar e por quê. Comparar com o contrato de extensão e seu teste quando existir. Avaliar custo inicial e recorrente conforme [PLAN_GUIDE §3.5.1](PLAN_GUIDE.md); descoberta durante execução segue [PROMPT_GUIDE §6.11](PROMPT_GUIDE.md). |
| Crescimento de estado | Para tabelas, caches, filas ou coleções alcançados pela mudança, identificar chave, fatores de cardinalidade, crescimento por evento/grupo/versão, limite ou retenção, e quem executa a limpeza. Conferir também reprocessamento, concorrência e recursos desativados; expiração lógica não prova remoção física. Distinguir estado temporário de histórico preservado por contrato. |
| Dívida introduzida | Comparar o resultado com o escopo e as decisões aprovadas: registrar resíduos, duplicação de contratos e trabalho transferido à próxima entrega. Separar dívida preexistente, custo aceito e dívida introduzida, com impacto de curto/longo prazo e decisão que autoriza o resíduo. Classificar a necessidade de parada pelo [DT_GUIDE §1](DT_GUIDE.md). |

Os achados entram na saída da §6 com o aspecto identificado e a classe do catálogo quando aplicável. Uma preferência de desenho sem consequência demonstrável permanece fora da tabela. A avaliação não autoriza ampliar escopo nem alterar decisões aceitas.

## 4. Perímetro e periodicidade

**Perímetro.** Tudo o que execuções de PROMPT deixaram desde a última revisão: código, testes, guardas em `tools/`/`scripts/`, comentários, PLANs/PROMPTs arquivados, DTs criadas, entradas em `pitfalls.md`. O perímetro é **inventariado** (§6 do template), arquivo a arquivo, com o PROMPT que o criou ou alterou — a revisão que não sabe o que revisa está revisando a memória.

**A referência.** O projeto que o operador nomeia como padrão de qualidade (hoje o Sentinel: `sentinel-shell/apps/admin_matrix` para front-end; ver [PLAN_CTX_COPILOT_REFINO P3](../work/done/PLAN_CTX_COPILOT_REFINO.md)). Comparar é **diff por padrão**, com `arquivo:linha` dos dois lados — nunca "a referência faz assim" de memória, que é exatamente o modo de falha que a revisão existe para pegar.

**Gatilhos** (qualquer um dispara um PLAN de revisão):

1. **Três pares** PLAN/PROMPT arquivados desde a última revisão.
2. **Toda entrega classificada CRÍTICO** ([PROMPT_GUIDE §5.5](PROMPT_GUIDE.md)), antes do par ir para `done/`.
3. **Uma onda paralela de correções** — várias frentes editando os mesmos arquivos no mesmo dia ([pitfalls §7.2](../standards/pitfalls.md)).
4. **Sessão paralela ou merge** que tocou um repositório em execução.
5. **Pedido do operador** — em especial a frase "as respostas estão meio bagunçadas": é sintoma, e o PLAN de revisão é o instrumento.

**Fora do perímetro:** reescrever, refatorar por gosto, entregar funcionalidade. A revisão **produz a tabela**; o que ela descobre vai para os destinos da §6.

## 5. Método

1. **Inventariar antes de opinar.** A lista de arquivos do perímetro, cada um com o PROMPT de origem, é a primeira seção preenchida. Sem ela a revisão amostra o que lembra.
2. **Percorrer o catálogo inteiro (§3), classe a classe**, rodando o detector de cada uma sobre o perímetro, e avaliar os quatro aspectos arquiteturais da §3.1. Classe ou aspecto não aplicável é declarado com motivo.
3. **Medir, nunca opinar.** Todo achado carrega: `arquivo:linha`, o comando que o mostra (ou a mutação que o prova), e o rótulo **observado** ou **inferido**. Achado sem os três não entra na tabela.
4. **Ceticismo com ônus de refutar.** Todo achado de severidade Média ou acima passa por uma segunda leitura cuja tarefa é **derrubá-lo**: abrir a âncora, procurar guarda a montante, default ou caminho que o torne inofensivo. Pode ser outro agente, outro contexto ou a mesma pessoa com a pergunta explícita "o que tornaria isto falso?". Achados refutados **ficam na tabela como refutados** — a taxa de refutação é medida de calibração, e uma revisão com zero refutações não foi cética.
5. **Classificar cada achado** em exatamente uma de quatro origens: **introduzido** (nasceu na entrega revisada), **pré-existente exposto** (estava lá e a entrega o tornou visível), **divergência declarável** (escolha legítima que falta declarar) ou **não pude medir** (só em tela, só com dado real — listado com o que seria preciso).
6. **Não corrigir durante a revisão.** O valor da revisão é a tabela íntegra. Corrigir no meio muda o objeto sob medição e mistura dois relatórios. Correções são destino (§6), nunca etapa.
7. **Dizer o que se sustenta.** Um relatório só de defeitos é tão enviesado quanto um só de elogios: o que casa com a referência e o que a suíte prova de verdade também entram, porque é isso que diz ao operador **onde não gastar** a próxima revisão.

## 6. Saída — o que o PLAN de revisão produz

**A tabela de achados**, neste formato (um achado por linha; ordem de severidade):

| # | Classe (§3) | Onde | Achado | Evidência (comando/mutação) | Observado/Inferido | Origem (§5.5) | Severidade | Destino |
|---|---|---|---|---|---|---|---|---|

**O veredito**, em três blocos curtos: o que se sustenta (com a referência ao lado), o que não se sustenta (os achados), o que não pôde ser medido (e o que seria preciso).

**Os destinos.** Cada achado vai para exatamente um:

| Destino | Quando | Como |
|---|---|---|
| Correção num PROMPT | Defeito introduzido ou pré-existente que a entrega em curso alcança | Finding na tabela do PROMPT + etapa de correção com TC e mutação ([PROMPT_GUIDE §6.7](PROMPT_GUIDE.md)) |
| DT | Pré-existente fora do alcance da entrega, ou decisão que é do operador | Nos dois registries no mesmo ato ([DT_GUIDE §4.1](DT_GUIDE.md)) |
| Endurecimento de norma | A classe se repetiu, ou a norma não a previa | Na **sede** da norma (standards/, guides) — nunca cópia ([lint-regra-uma-sede](../../scripts/lint-regra-uma-sede.js)) |
| Guarda executável | O detector é mecanizável e a classe reincidiu | Tool em `tools/`/`scripts/` com self-test por mutação, na cadeia do lint (molde: `check-view-integrity.js`) |
| Aceito e declarado | Divergência legítima | Uma linha no lugar (comentário ou PLAN) dizendo o motivo |

**O sucessor.** O PLAN de revisão não implementa nenhum destino: a especificação das correções, guardas, normas e declarações é de um PLAN de ajustes, `PLAN_<DOMINIO>_AJUSTES_<SLUG>`, derivado da §5 depois que a tabela fecha — um item por achado, com o `arquivo:linha` do estado final, o discriminador e a mutação. Quem abre a revisão procurando o que será implementado encontra diagnóstico; por isso o TL;DR do PLAN de revisão e o `README.txt` do anexo nomeiam o sucessor antes de qualquer índice ([work/README.md §5](../work/README.md)).

**A nota de fecho** ([PLAN_GUIDE §7](PLAN_GUIDE.md)): o que a revisão ensinou sobre o **método** — classe nova para o catálogo, detector que não mordeu, referência que faltou.

## 7. Anti-padrões (não faça)

| Anti-padrão | Correção |
|---|---|
| Revisar lendo os documentos | Os documentos são parte do objeto sob suspeita (D1, D6, D13); a fonte de verdade é o código e o comando |
| Tomar a suíte verde como prova | A bancada tem pontos cegos por construção (D4); suíte verde é precondição, não veredito |
| Achado sem `arquivo:linha` e sem comando | Não é achado, é impressão — fica fora da tabela |
| Opinião de estilo como achado | Sem norma violada e sem consequência mensurável, não há discrepância |
| Corrigir no meio da revisão | Muda o objeto medido; correção é destino (§6) |
| Revisar só o que a entrega tocou | A entrega expõe o antigo (D8, D9); o perímetro é o estado, não o diff |
| "A referência faz assim" de memória | Diff com `arquivo:linha` dos dois lados, ou não é comparação |
| Mesmo contexto que escreveu, sem cético | O ônus de refutar (§5.4) é o que separa revisão de releitura |
| Zero refutações | Sinal de que ninguém tentou derrubar os achados; a taxa é métrica de calibração |
| Encerrar sem "não pude medir" | O que só se prova em tela ou com dado real é declarado, não omitido |

## 8. Checklist de revisão do PLAN de revisão

Antes de aprovar (Status → Planejado):

- [ ] Perímetro inventariado arquivo a arquivo, com o PROMPT de origem de cada um
- [ ] Referência nomeada, com o caminho de onde os padrões serão lidos
- [ ] As 16 classes do catálogo (§3) listadas com o detector que será rodado, ou o motivo de pular
- [ ] Avaliação arquitetural da §3.1 prevista para o perímetro, com evidência por aspecto ou justificativa de não aplicabilidade
- [ ] Gatilho que disparou a revisão nomeado (§4)
- [ ] Método da §5 declarado, inclusive **quem** faz a passada cética
- [ ] Tabela de achados no formato da §6, vazia, pronta para receber
- [ ] Destinos (§6) previstos: para onde vai cada tipo de achado
- [ ] Sem etapa de correção, sem etapa git ([PLAN_GUIDE §5.4](PLAN_GUIDE.md))
- [ ] TL;DR diz que o produto é diagnóstico e nomeia o PLAN de ajustes sucessor; o `README.txt` do anexo abre pela mesma frase (§6)
- [ ] O documento pode ser lido isoladamente por uma IA.

## 9. Checklist de qualidade deste guia

- [ ] Toda classe do catálogo tem detector mecânico e instância com link
- [ ] Toda regra reenunciada de outro guia referencia a sede (lint `regra-uma-sede` verde)
- [ ] O guia cabe numa leitura de 15 minutos e o template numa cópia literal
- [ ] Nenhuma instância citada é hipotética — todas apontam para achado registrado neste repositório

## 10. Fontes normativas

- [PLAN_GUIDE.md](PLAN_GUIDE.md) — estrutura de PLAN, ciclo de vida, nota de fecho
- [PROMPT_GUIDE.md](PROMPT_GUIDE.md) — §5.4 validação, §5.5 classe de risco, §6.4 premissas de framework, §6.6 paridade por diff, §6.7 guardas discriminadoras
- [DT_GUIDE.md](DT_GUIDE.md) — nascimento e ciclo de vida das DTs que a revisão cria
- [../standards/testing.md](../standards/testing.md) — §4.5 pontos cegos de bancada
- [../standards/pitfalls.md](../standards/pitfalls.md) — §4.14b, §5.9, §5.10, §7.2 — as armadilhas que originaram classes do catálogo
- [templates/TEMPLATE_PLAN_REVISAO.md](templates/TEMPLATE_PLAN_REVISAO.md) — o esqueleto copiável
- [../work/done/PROMPT_CTX_COPILOT_REFINO.md](../work/done/PROMPT_CTX_COPILOT_REFINO.md) e [../work/done/PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md](../work/done/PROMPT_CTX_COPILOT_ESCOPO_E_NAVEGACAO.md) — as tabelas de findings de onde o catálogo foi extraído
