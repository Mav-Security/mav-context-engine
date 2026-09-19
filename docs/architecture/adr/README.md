# ADRs — Registro de Decisões de Arquitetura

Regras do registro de decisões: numeração sequencial, formato fixo, corpo inalterável após aceite (adendos só na seção Observações) e substituição por ADR novo.

## 1. O que é um ADR

Um ADR (Architecture Decision Record) é um documento curto que registra UMA decisão de arquitetura: o contexto que a motivou, a decisão em si, as alternativas rejeitadas (com motivo) e as consequências — inclusive os custos aceitos. O conjunto de ADRs é a memória de longo prazo do projeto: responde "por que fizemos assim?" sem depender de quem estava presente.

## 2. Quando escrever um ADR

Escreva um ADR quando a decisão for **estrutural**: difícil de reverter, afeta mais de um módulo ou repositório, ou define contrato entre partes (banco de dados, topologia de repositórios, framework, modelo de tenancy, contrato de API/erro). Sinal prático: se alguém vai perguntar "por que fizemos assim?" daqui a 6 meses, é ADR.

Regra-mãe da metodologia: **PLAN referencia ADR, nunca contém a decisão estrutural**. Se durante a escrita de um PLAN surgir uma decisão estrutural, escreva o ADR primeiro (status `Proposta`), aceite-o e então referencie-o no PLAN — ver [PLAN_GUIDE.md](../../process/PLAN_GUIDE.md).

## 3. Como criar (numeração sequencial)

1. Copie o esqueleto de [TEMPLATE_ADR.md](TEMPLATE_ADR.md) — ou use a skill `/new-adr`, que copia e numera por você.
2. Nome do arquivo: `ADR-NNNN-<slug-em-kebab-case>.md`, neste diretório.
3. `NNNN` tem 4 dígitos, começa em `0001` e é sempre **o próximo número livre** da sequência — a varredura inclui `archived/`, porque número de ADR arquivada continua ocupado para sempre (a skill `/new-adr` já varre os dois diretórios). Um número nunca é reutilizado — nem mesmo o de um ADR substituído. O número identifica a decisão para sempre: PLANs, código e docs referenciam "ADR-NNNN" e essa referência não pode mudar de significado — nem quando o arquivo vai para `archived/` (§4).
4. Adicione a linha correspondente no índice da §5 abaixo.
5. Adicione a linha no **mapa de roteamento** ([OVERVIEW.md §7](../OVERVIEW.md)), no domínio da decisão, com a **pergunta que a ADR responde**. O índice da §5 diz o que cada ADR é; o mapa diz quando abri-la — é ele que evita que o leitor abra o acervo inteiro para achar uma decisão. `npm run lint:docs` reprova ADR ativa ausente do mapa (`[lint:adr-mapa]`).
6. Se a decisão nova **restringe ou revoga parte** de uma ADR aceita sem substituí-la, apende a Observação recíproca nela **no mesmo ato** (§4.1).

## 4. Estados, imutabilidade e arquivamento

| Estado | Significado | Onde vive o arquivo | Pode editar? |
|---|---|---|---|
| `Proposta` | Em discussão; ainda não vigora. | `adr/` | Sim, livremente. |
| `Aceita` | Decisão vigente no projeto. | `adr/` | **Corpo, não** — inalterável, exceto: apendar entradas na seção **Observações** ao final (regras abaixo), trocar a linha de Status e corrigir typo que não altera sentido. |
| `Substituída por ADR-NNNN` | Deixou de vigorar; um ADR mais novo a substitui. | **`adr/archived/`** | Só a atualização de Status descrita abaixo. |

**Inalterabilidade do corpo + Observações** *(regra revisada pelo operador em 2026-08-10 — a versão anterior, "imutável sem exceção", obrigava a espalhar por outros documentos o efeito de decisões posteriores sobre ADRs aceitos)*: o **corpo** de um ADR aceito (Contexto, Decisão, Alternativas, Consequências) não se edita. O que PODE ser feito é apendar uma seção final **`## Observações`** (criada no primeiro adendo; o TEMPLATE não a traz), com entradas **aditivas e datadas**, no formato `- **AAAA-MM-DD** — texto`, para:

1. **Adendo de regra** — registrar que um ADR posterior restringe/afeta a leitura deste (ex.: menção a fonte que o [ADR-0029](ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) removeu do portfólio), com link para o ADR que manda.
2. **Correção factual descoberta depois** — premissa do Contexto que se provou incorreta, sem reescrever o texto original.
3. **Esclarecimento de leitura** — ambiguidade que causou interpretação errada em execução.

Limite: observação **nunca muda a decisão**. Se o adendo que você quer escrever inverte ou substitui a Decisão, o caminho continua sendo ADR **novo** + arquivamento do antigo (abaixo). Mudou de ideia? Escreva um ADR **novo** com a decisão nova e, no ADR antigo, troque a seção Status para `Substituída por ADR-NNNN` com link para o sucessor. O corpo antigo permanece intacto como registro histórico. **ADR nunca é apagado.**

**Normalização editorial (forma, nunca conteúdo)** *(autorizada pelo operador em 2026-08-21, no endurecimento de "ADR é princípio")*: quando a norma de FORMA muda, o corpo de um ADR aceito pode ser reescrito para se conformar a ela, sob três condições cumulativas: (1) **autorização explícita do operador** para a rodada de normalização; (2) **nenhuma definição funcional muda** — decisão, numeração de regras, parâmetros, limites, alternativas e consequências permanecem os mesmos, e só a redação que carregava data, estado, âncora de código ou artefato de processo é reescrita; (3) **registro datado no Status**, no formato `- **AAAA-MM-DD** — Normalização editorial …`, dizendo o que saiu e afirmando que a decisão não mudou. Isto **não** é exceção à inalterabilidade da decisão: é a distinção entre o que o ADR decide (imutável) e como o ADR está escrito (conformável à norma vigente). Mudança de decisão continua exigindo ADR novo + substituição.

**Arquivamento — no MESMO ato da substituição:** marcar o Status e **mover o arquivo para `archived/`** são um passo só. O diretório ativo `adr/` contém **apenas o que vigora**; misturar decisão viva e decisão morta no mesmo lugar obriga cada leitor (humano ou IA) a conferir o Status de todo arquivo antes de confiar nele. Os quatro atos do arquivamento:

1. Status do ADR antigo → `Substituída por [ADR-NNNN](../ADR-NNNN-<slug>.md)` + data do arquivamento (o link sobe um nível: o sucessor fica em `adr/`).
2. `mkdir -p docs/architecture/adr/archived && mv docs/architecture/adr/ADR-MMMM-<slug>.md docs/architecture/adr/archived/` — conteúdo intacto; só os caminhos dos links internos ganham o nível a mais (`../../` → `../../../`), senão o `npm run lint:docs` reprova.
3. Índice da §5: a linha sai da tabela principal e entra na tabela **Arquivadas**.
4. **Relink:** documento **ativo** que citava o ADR antigo passa a citar o **sucessor**, com a frase ajustada quando ela descrevia o modelo antigo — citar o número velho num doc vivo é catalogar o que deixou de ser. Só três lugares continuam apontando para o arquivado: o **Contexto do sucessor** (que explica o que mudou e por quê), a tabela **Arquivadas** da §5 e os pares PLAN/PROMPT já em `docs/work/done/` (histórico congelado — neles muda **só o caminho** do link, nunca o texto).

O sucessor resume no Contexto o que a decisão antiga dizia e o que exatamente mudou — quem lê só o vigente não precisa abrir o arquivado para entender o presente. O passo 2 é verificado por lint: `npm run lint:docs` **quebra o build** se um ADR com Status "Substituída por" continuar no diretório ativo (`checkArchivedAdrs()` em `scripts/lint-doc-links.js`, tag `[lint:adr-archived]`).

## 5. Índice dos ADRs deste repositório

Só o que vigora. As substituídas estão logo abaixo, em **Arquivadas**.

| Nº | Título | Status |
|---|---|---|
| [0001](ADR-0001-metodologia-plan-prompt-dt.md) | Metodologia PLAN/PROMPT/DT | Aceita |
| [0002](ADR-0002-apps-ui5-em-shell-separado.md) | Apps UI5 em shell separado | Aceita |
| [0006](ADR-0006-canal-de-notificacao.md) | Canal de notificação: e-mail central do provider como default | Aceita |
| [0007](ADR-0007-operacao-provider-sem-servico-interno.md) | Operação do provider sem serviço interno | Aceita |
| [0008](ADR-0008-isolamento-object-store-por-prefixo.md) | Isolamento no Object Store por prefixo de tenant | Aceita |
| [0009](ADR-0009-artefato-dual-e-retencao-por-tier.md) | Extração com artefato dual e retenção por tier | Aceita |
| [0010](ADR-0010-fronteira-de-acao-da-ia.md) | Fronteira de ação da IA (Plano A/B) e governança agêntica | Aceita |
| [0011](ADR-0011-consumo-de-ia-via-orchestration.md) | Consumo de IA via Orchestration, hospedagem MAV e RG por tenant | Aceita |
| [0012](ADR-0012-grounding-gerenciado-vs-corpus.md) | Grounding gerenciado × acervo de extração | Aceita |
| [0013](ADR-0013-ui-hibrida-work-zone.md) | UI híbrida com Work Zone como entrada principal | Aceita |
| [0014](ADR-0014-hana-cloud-e-cds-mtxs.md) | SAP HANA Cloud + cds-mtxs (um HDI container por tenant) | Aceita |
| [0016](ADR-0016-job-orchestration-unica.md) | Job Orchestration única (política fora da fila) | Aceita |
| [0017](ADR-0017-porta-de-eventos-event-mesh.md) | Porta de eventos push via SAP Event Mesh | Aceita |
| [0018](ADR-0018-auditoria-via-cap-audit-logging.md) | Auditoria e dados pessoais via @cap-js/audit-logging | Aceita |
| [0020](ADR-0020-validacao-em-duas-camadas-sem-qas.md) | Validação em duas camadas: sqlite local + ambiente integrado com HANA como gate definitivo (sem QAS) | Aceita |
| [0021](ADR-0021-unidade-comercial-credito-unico.md) | Unidade comercial: crédito único, pacotes pré-pagos e o que cada modo de IA cobra | Aceita |
| [0022](ADR-0022-content-packs-built-in-sync-e-copia.md) | Content packs built-in permanentes: imutáveis no tenant, sync automático e customização por cópia | Aceita |
| [0023](ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) | Destinations de sistema-fonte na subaccount do TENANT, resolução tenant-aware (substitui ADR-0019) | Aceita |
| [0024](ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) | Matrizes de regras como unidade de ativação (modelo do Sentinel; substitui ADR-0015) | Aceita |
| [0025](ADR-0025-template-de-notificacao-gerenciado.md) | Template de notificação gerenciado por tenant (oficial MAV atualizável + versão própria) | Aceita |
| [0026](ADR-0026-cadencia-de-digest-por-matriz.md) | Cadência de digest por matriz (job de notificação por matriz) | Aceita |
| [0027](ADR-0027-sistemas-como-ancora-de-fontes.md) | Sistemas como âncora lógica de fontes + catálogo de tipos de sistema | Aceita |
| [0028](ADR-0028-conectores-de-estado-transicao-e-heartbeat.md) | Conectores de estado: evento sintético por transição + heartbeat quantizado | Proposta |
| [0029](ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) | Escopo multitenant-only: Cloud Connector proibido, S/4HANA somente via Event Mesh | Aceita |
| [0030](ADR-0030-unicidade-de-identificadores-naturais-constraint-x-politica.md) | Unicidade de identificadores naturais: constraint em `Sources.destinationName`, política em `Systems.name` | Aceita |
| [0032](ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md) | Texto canônico em inglês: banco grava en, catálogo `{pt, en}`, resolução na leitura | Aceita |
| [0033](ADR-0033-representacao-da-definicao-de-regra-colunas-x-arvore.md) | Definição de regra: dialeto do Sentinel (árvore `when`, 15 operadores, `valueField`) em JSON autoritativo; discretas são o modo v1 | Aceita |
| [0034](ADR-0034-vocabulario-de-avaliacao-normalizado-x-payload-cru.md) | Superfície de avaliação: vocabulário normalizado por categoria, catalogado; payload cru nunca é superfície de regra | Aceita |
| [0035](ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md) | Agregação: janela fixa ancorada na época, estado persistido por (matriz, regra, janela, grupo), disparo único por escrita condicional | Aceita |
| [0036](ADR-0036-contagem-exactly-once-livro-de-contribuicoes.md) | Contagem exactly-once por livro de contribuições: unicidade (matriz, regra, evento), decisão por travessia derivada do livro; exclusão mútua é só otimização | Aceita |
| [0037](ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md) | Motor de IA embarcado é o produto; copiloto, catálogo e agente de terceiro são canal de distribuição (A2A/MCP) sobre o mesmo motor | Aceita |
| [0038](ADR-0038-conversa-persistida-turno-deterministico.md) | Diálogo de IA vive no servidor como conversa auditável de escopo declarado; cada turno remonta o contexto por código e trata texto do usuário como dado | Aceita |
| [0039](ADR-0039-motor-agnostico-e-adaptadores-de-eventos.md) | Motor independente de origem, adaptadores por contrato e registros derivados | Aceita |
| [0040](ADR-0040-apuracao-de-consumo-nas-fronteiras-de-execucao.md) | Apuração de consumo nas fronteiras de execução (job, política, canal); a tarifa versionada decide o que é cobrado — apurado ≠ cobrado | Proposta |

### Arquivadas (`archived/`)

Decisões que deixaram de vigorar. Ficam fora do índice principal e fora do diretório ativo — o conteúdo permanece intacto, para responder "por que fizemos assim antes?".

| Nº | Substituída por | Arquivo |
|---|---|---|
| 0003 | [ADR-0014](ADR-0014-hana-cloud-e-cds-mtxs.md) | [PostgreSQL como banco de dados](archived/ADR-0003-postgresql-como-banco.md) |
| 0015 | [ADR-0024](ADR-0024-matrizes-de-regras-como-unidade-de-ativacao.md) | [Modelo de dados limpo (Rules/RuleVersions; sem OrgUnits/matrizes)](archived/ADR-0015-modelo-de-dados-limpo.md) |
| 0019 | [ADR-0023](ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) | [Cadastro de sistema-fonte exclusivamente via BTP Destinations (`MAV.*`)](archived/ADR-0019-fontes-via-btp-destinations.md) |
| 0031 | [ADR-0032](ADR-0032-texto-canonico-em-ingles-resolvido-na-leitura.md) | [Texto de conteúdo gerenciado resolvido na leitura (canônico em pt)](archived/ADR-0031-texto-de-conteudo-gerenciado-resolvido-na-leitura.md) |

> **Numeração 0004/0005:** reservada a decisões de um baseline de porte que foi abandonado antes de virar arquivo neste repositório. Os números permanecem ocupados para sempre (§3): nunca serão reutilizados, e não existe arquivo correspondente a procurar.

> Ao criar um ADR, adicione a linha aqui (a skill `/new-adr` já faz isso). O [docs/INDEX.md](../../INDEX.md) geral é gerado por script e também lista os ADRs.

## 6. Checklist de qualidade de um ADR

- [ ] Título no formato `# ADR-NNNN — <decisão em poucas palavras>` e resumo de 1 frase na linha seguinte.
- [ ] Seções na ordem fixa: Contexto → Decisão → Alternativas rejeitadas → Consequências → Status.
- [ ] Ao menos 2 alternativas rejeitadas, cada uma com motivo objetivo.
- [ ] Consequências negativas/custos aceitos explícitos — decisão sem custo declarado é decisão mal analisada.
- [ ] Status e data preenchidos.
- [ ] Linha adicionada ao índice da §5.
- [ ] PLANs relacionados referenciam o ADR em vez de repetir a decisão.
- [ ] O documento pode ser lido isoladamente por uma IA.
- [ ] Linha acrescentada ao **mapa de roteamento** ([OVERVIEW.md §7](../OVERVIEW.md)), no domínio certo, com a pergunta que a ADR responde (`npm run lint:docs` reprova ADR ativa fora do mapa).
- [ ] **Observação recíproca** apendada na ADR aceita que esta restringe ou revoga em parte, no mesmo ato (§4.1).
- [ ] **A ADR inteira é princípio — "cravada na pedra"** (AGENTS.md invariante 12c): NENHUMA seção (Contexto incluso) menciona evento temporal, estado atual do projeto, medição datada, infraestrutura viva, arquivo:linha ou artefato de processo (PLAN/levantamento). O Contexto descreve as forças como princípios; a Decisão declara regras autossuficientes; Alternativas se rejeitam por argumento lógico; Consequências são propriedades. Medições e estado vivem no PLAN que materializa a ADR. Permitido: referenciar outra ADR e a data do Status. Teste: o documento inteiro continua verdadeiro daqui a 5 anos sem editar uma linha. **Executável**: `npm run lint:docs` reprova violação (`scripts/lint-adr-principle.js` — detectores de data, âncora arquivo:linha, artefato de processo, linguagem temporal e ambiente; allowlist congelada nos números pré-norma).

## 6.1 Economia de contexto — cinco regras de redação

O acervo é lido por agentes que pagam contexto por linha, e ele só cresce. Estas cinco regras não mudam o que uma ADR decide: mudam quanto ela custa para ser lida. Cada uma tem um **teste objetivo** — se o teste falha, o texto sai.

1. **Consequência é propriedade emergente, nunca a Decisão reescrita.**
   *Teste:* se o bullet pode ser deduzido lendo **apenas** a seção Decisão, ele é eco — corte. Uma consequência boa nomeia algo observável que a Decisão não diz (um custo que só aparece na operação, um efeito de segunda ordem, uma porta que fecha). Máximo sugerido: 5 bullets no total das duas subseções.

2. **O veredito mora na alternativa; o Contexto enuncia a força.**
   *Teste:* se uma frase do Contexto pode ser colada como "Motivo da rejeição" **sem edição**, ela está no lugar errado. O Contexto descreve a tensão; a rejeição é onde ela se resolve. Quando a alternativa depende de um argumento já feito no Contexto, **referencie-o** em vez de reescrevê-lo ("pela assimetria de custo do Contexto").

3. **Restrição herdada se referencia, não se resume.**
   Uma ADR anterior que condiciona esta entra como **uma linha com link**, sem repetir os parâmetros dela. Transcrever regra de outra ADR cria duas cópias que divergem no dia em que uma mudar.

4. **Uma regra tem UMA sede.**
   Antes de escrever regra numerada, `grep` no acervo. Se a regra já existe em outra ADR, **referencie a sede** — não a reenuncie. Duas ADRs vigentes com a mesma regra normativa não é redundância inofensiva: é ambiguidade sobre qual manda, e nenhum lint pega isso.

5. **Declare o que NÃO entra na tensão.**
   Uma frase dizendo quais assuntos vizinhos são de outras ADRs elimina a suspeita de sobreposição **e** serve de navegação. Padrão a copiar (ADR-0025): *"O armazenamento não entra na tensão: a segregação por tenant é propriedade do ADR-0014, e a distribuição automática é mecanismo do ADR-0022."*

## Anti-padrões (não faça)

- Editar o **corpo** de ADR aceito para "mantê-lo atualizado" — adendo vai na seção **Observações** (§4); mudança de decisão exige ADR novo com o antigo marcado como substituído.
- Usar uma Observação para **reverter ou reescrever** a Decisão — observação registra efeito de decisão posterior, correção factual ou esclarecimento; nunca decide.
- Decisão estrutural enterrada dentro de um PLAN, sem ADR.
- ADR sem alternativas rejeitadas — vira descrição, não decisão.
- **Consequência positiva que repete a Decisão com outras palavras** — é a gordura mais comum do acervo (§6.1, regra 1).
- **Reenunciar em duas ADRs a mesma regra normativa** em vez de declarar uma sede (§6.1, regra 4).
- **Ancorar o corpo em item numerado de outro documento** (`P14`, `risco R5`, `lição L7`) — escreva a condição que o item representa; o lint reprova.
- ADR guarda-chuva com várias decisões independentes — um ADR por decisão.
- Reutilizar ou renumerar um número de ADR.
- **Manter ADR substituída no diretório ativo** — quem lê `adr/` tem de poder confiar em tudo que está lá sem conferir Status arquivo por arquivo.
- **Apagar ADR em vez de arquivar em `archived/`** — o "por quê" da decisão anterior é justamente o que o registro existe para preservar.
- Deixar documento vivo citando o número da ADR arquivada (fora do Contexto do sucessor, da tabela Arquivadas e dos pares em `docs/work/done/`).

## Fontes normativas

- [TEMPLATE_ADR.md](TEMPLATE_ADR.md) — esqueleto copiável
- [PLAN_GUIDE.md](../../process/PLAN_GUIDE.md) — quando um PLAN exige ADR
- [OVERVIEW.md](../OVERVIEW.md) — visão geral que referencia os ADRs
