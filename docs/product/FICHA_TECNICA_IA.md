# Ficha técnica de IA

Como a camada de IA deste produto funciona: onde a inferência acontece, qual modelo e qual teto cada operação usa, quais prompts estão publicados, o que é pseudonimizado antes de sair do perímetro, o que entra no contexto e o que nunca entra, qual base regulatória fundamenta as citações, que rastro fica e por quanto tempo, quais são os limites e onde está a fronteira de ação.

> **Documento gerado.** Ele é a projeção dos registries do produto, renderizada por `npm run gen:factsheet`. Editá-lo à mão é perda de trabalho: `node scripts/gen-ai-factsheet.js --check` roda na cadeia de lint e reprova qualquer divergência. A mesma projeção é servida por `GET /ai/aiFactsheet()`.

Gerado a partir de: política de modelo `f9295ea85b80fe14` · prompts `cb85b9a67776c7be` · acervo regulatório `v1` (`1f809a4f2e6ebefe`).

## 1. Hospedagem e caminho da inferência

SAP AI Core (plano extended) na conta do fornecedor do produto, com toda inferência passando pelo Orchestration — nunca por endpoint direto de modelo. AI Core na conta do cliente (BYO) é exceção contratada por jurisdição de processamento, e a diferença fica em destination e resource group, nunca em código.

Decisões: [ADR-0011](../architecture/adr/ADR-0011-consumo-de-ia-via-orchestration.md) (consumo e hospedagem) · [ADR-0012](../architecture/adr/ADR-0012-grounding-gerenciado-vs-corpus.md) (fundamentação) · [ADR-0037](../architecture/adr/ADR-0037-motor-de-ia-embarcado-e-canal-de-agente.md) (motor embarcado × canal).

## 2. Operações, modelos e tetos

Uma operação é uma finalidade de geração. O modelo e os parâmetros de cada uma vivem num registry fechado: nenhum ponto do código escolhe modelo, e trocar o de uma operação é editar uma linha de registry.

| Operação | Capacidade | Modelo | Versão | Teto de saída (tokens) | Envelope | Grupo | Filtro de conteúdo |
|---|---|---|---|---|---|---|---|
| copilot.branch | CONVERSA_DE_RECORTE | gpt-4o-mini | 2024-07-18 | 200 | texto | GENERATION | sim |
| copilot.chat | CONVERSA_DE_RECORTE | gpt-4o-mini | 2024-07-18 | 700 | JSON livre | GENERATION | sim |
| copilot.plan | CONVERSA_DE_RECORTE | gpt-4o-mini | 2024-07-18 | 300 | JSON livre | GENERATION | sim |
| copilot.title | CONVERSA_DE_RECORTE | gpt-4o-mini | 2024-07-18 | 40 | texto | GENERATION | sim |
| finding.explain | EXPLICAR_ACHADO | gpt-4o-mini | 2024-07-18 | 500 | texto | GENERATION | sim |
| narrative.full | NARRATIVA_DE_EVIDENCIA | gpt-4o-mini | 2024-07-18 | 2400 | esquema JSON | GENERATION | sim |
| narrative.summary | NARRATIVA_DE_EVIDENCIA | gpt-4o-mini | 2024-07-18 | 600 | esquema JSON | GENERATION | sim |

## 3. Prompts versionados

O par (id, versão) é imutável: mudar o texto de um prompt publicado cria uma versão nova. A versão é chave do rastro e do cache — editar no lugar faria uma geração antiga ser lida como se tivesse nascido do texto novo.

| Prompt | Versão | SHA-256 do arquivo |
|---|---|---|
| chat-branch | v1 | 33f10847428dd91630dc215438fa2e869cf2a8e7f34f3e675c94b8609be7879d |
| chat-scoped | v1 | 219586c5148551c3e21b00d1ab100f215c3cd3407cff881ef259f1f184ea1f45 |
| chat-scoped | v2 | fdd3f5598f9098234e77fba3699a4cb84f02a3447183c344cb059c872209c24f |
| chat-title | v1 | 462cb08b95e94a846d72a03c84502f5442d2d6aded92dc1d0effdb09b4df4cfc |
| explain-finding | v1 | 224257ce48610e82437762cdccb0c7000332efe984f6d885a882fd6e232048a8 |
| explain-finding | v2 | 3839da91be7118290b1ea1cb509f55f020484101b23fc6b83d26681825dea138 |
| narrative-compose | v1 | 1e30ff57499c03efaa51212e262fbec1de05dcdb8ebde5692511a9d61a5910b8 |
| narrative-compose | v2 | c860a359631bb4c1ed238515a97213059c289667899ce6ff7bed5b601944d469 |
| narrative-compose | v3 | cefe12d46976d6d745bacd04b870ad69a158bfecff67c10c853863591d086863 |
| plan-analysis | v1 | 5e04cfe24f4fb3f0decb9411b73473bc2b8edb497bbd75457057b706e4e43c98 |
| plan-analysis | v2 | 92007fcf8f614d63484f18e37723f81b355e21b5d6c539aae36ff04e54d7ade4 |

## 4. O que é pseudonimizado, e como

Pseudonimização determinística por tenant (HMAC com chave derivada do tenant) ANTES da inferência: o mesmo valor vira o mesmo rótulo em toda geração daquele tenant e é inútil fora dele. As chaves que o catálogo de vocabulário declara como dado pessoal são substituídas por identidade; o texto livre escrito pelo cliente passa por varredura de padrão.

| Item | Valor |
|---|---|
| Perfil | catalog-v1 |
| Chaves declaradas como dado pessoal no catálogo | 13 |
| Classes varridas em texto livre | email, ipv4, uuid |

## 5. O que entra no contexto, e o que nunca entra

Do payload do evento entram apenas as chaves declaradas no catálogo de vocabulário do produto. Campo que uma porta de ingestão traga e o catálogo não declare nunca chega ao modelo.

Todo número de uma resposta vem de consulta agregada no banco. As linhas de exemplo ilustram e declaram o universo de onde saíram — nunca servem de base de cálculo.

| Teto | Valor |
|---|---|
| Atributos do evento no contexto de um achado | 40 |
| Janela do histórico correlato de um achado (dias) | 30 |
| Linhas de exemplo na evidência de um recorte | 10 |
| Atributos por linha de exemplo | 8 |

Nunca entram na fundamentação documental: evento bruto, achado e conteúdo de evidência. A base regulatória é conteúdo do produto, igual para todos os assinantes, e nenhum dado de tenant é vetorizado ([ADR-0012](../architecture/adr/ADR-0012-grounding-gerenciado-vs-corpus.md)).

## 6. Base regulatória

Acervo `v1`, hash `1f809a4f2e6ebefe1fb6bba980d6cde2abcccb6202d5c23894387d76fc287a44`. O texto que a tela exibe numa citação é o do acervo, servido pelo perímetro a partir do identificador — nunca a paráfrase do modelo. O campo de conferência de vigência diz quando cada documento foi reconferido na fonte oficial, e por qual meio.

| Documento | Referência | Idioma | Tradução | Versão | Vigência desde | Trechos | Vigência conferida em | Fonte |
|---|---|---|---|---|---|---|---|---|
| lgpd-seguranca | LGPD | en | unofficial | Law No. 13,709 of 14 August 2018 | 2020-09-18 | 9 | 2026-09-25 — product translation of the Portuguese text transcribed from the Chamber of Deputies consolidated version; there is no official English version of this Law, and the Portuguese file is the authoritative text | https://www2.camara.leg.br/legin/fed/lei/2018/lei-13709-14-agosto-2018-787077-normaatualizada-pl.html |
| lgpd-seguranca | LGPD | pt | n/a | Lei nº 13.709, de 14 de agosto de 2018 | 2020-09-18 | 9 | 2026-09-25 — texto atualizado/compilado da Câmara dos Deputados conferido contra a publicação original; nenhum dos dispositivos transcritos aqui traz nota de alteração | https://www2.camara.leg.br/legin/fed/lei/2018/lei-13709-14-agosto-2018-787077-normaatualizada-pl.html |
| marco-civil-registros | Marco Civil da Internet | en | unofficial | Law No. 12,965 of 23 April 2014 | 2014-06-23 | 9 | 2026-09-25 — product translation of the Portuguese text transcribed from the Chamber of Deputies consolidated version; the Portuguese file is the authoritative text | https://www2.camara.leg.br/legin/fed/lei/2014/lei-12965-23-abril-2014-778630-normaatualizada-pl.html |
| marco-civil-registros | Marco Civil da Internet | pt | n/a | Lei nº 12.965, de 23 de abril de 2014 | 2014-06-23 | 9 | 2026-09-25 — página da Câmara dos Deputados conferida; as notas de alteração da página recaem sobre o art. 7º, X e o art. 16, II (Lei nº 13.709/2018), não sobre os dispositivos transcritos aqui | https://www2.camara.leg.br/legin/fed/lei/2014/lei-12965-23-abril-2014-778630-normaatualizada-pl.html |
| nbc-ta-500-evidencia | NBC TA 500 | en | unofficial | NBC TA 500, approved by CFC Resolution No. 1,217/09 (international equivalent ISA 500) | 2010-01-01 | 9 | 2026-09-25 — product translation of the Portuguese text transcribed from the CFC's official publication; this is NOT the IAASB text of ISA 500, and the Portuguese file is the authoritative text | https://cfc.org.br/wp-content/uploads/2018/04/Publicacao_NBC_TA_AUDITORIA.pdf |
| nbc-ta-500-evidencia | NBC TA 500 | pt | official | NBC TA 500, aprovada pela Resolução CFC nº 1.217/09 (equivalente internacional ISA 500) | 2010-01-01 | 9 | 2026-09-25 — texto transcrito da publicação oficial do CFC; a norma teve revisão consolidada (R1) em 2016, e a conferência do texto vigente dessa revisão é a primeira tarefa da próxima rodada de curadoria | https://cfc.org.br/wp-content/uploads/2018/04/Publicacao_NBC_TA_AUDITORIA.pdf |
| susep-638-ciberseguranca | Circular SUSEP 638/2021 | en | unofficial | SUSEP Circular No. 638 of 27 July 2021 | 2021-09-01 | 11 | 2026-09-25 — product translation of the Portuguese text transcribed from SUSEP's official PDF; the Portuguese file is the authoritative text and carries the same caveat about later circulars | https://www2.susep.gov.br/safe/scripts/bnweb/bnmapi.exe?router=upload/25121 |
| susep-638-ciberseguranca | Circular SUSEP 638/2021 | pt | n/a | Circular SUSEP nº 638, de 27 de julho de 2021 | 2021-09-01 | 11 | 2026-09-25 — texto transcrito do PDF oficial da SUSEP (processo SEI 15414.600373/2021-23, documento 1092675); NÃO houve verificação independente contra circulares posteriores, e essa conferência é a primeira tarefa da próxima rodada de curadoria | https://www2.susep.gov.br/safe/scripts/bnweb/bnmapi.exe?router=upload/25121 |

## 7. Rastro e retenção

Uma linha por superfície que gera — explicação, turno de conversa, narrativa e preparo de bifurcação —, inclusive quando a chamada ao modelo falha: operação, prompt e versão, modelo com a versão pinada, hash do contexto, regime de cache, perfil de pseudonimização, idioma, desfecho, texto produzido, identificadores citados, recorte executado, tokens de entrada e de saída, latência e autor — e a lista das chamadas ao modelo que a linha pagou, cada uma com o par de prompt, o desfecho, os tokens e o identificador da requisição no provedor.

A janela de retenção dos achados do tenant (RETENTION_FINDINGS_DAYS). O expurgo remove mensagem antes do trace e trace antes do achado que ele explica: nenhum acessório sobrevive ao que descreve.

## 8. Limites

Os valores abaixo são os **defaults declarados do produto**. O que um ambiente está rodando é pergunta de operação, e a sede de cada parâmetro é o [registro central](../runtime/ENVIRONMENT_PARAMS.md) — este documento é conferido contra ele.

| Parâmetro | Default | Governa |
|---|---|---|
| AI_HTTP_TIMEOUT_MS | 60000 | teto por requisição da chamada ao modelo |
| CONTEXT_MAX_ATTRIBUTES | 40 | atributos do evento no contexto de um achado |
| AI_CHAT_HISTORY_MAX_TURNS | 8 | turnos anteriores reapresentados por geração |
| AI_CHAT_CONTEXT_MAX_FINDINGS | 10 | linhas de exemplo na evidência de um recorte |
| AI_CHAT_FINDING_ATTRS | 8 | atributos por linha de exemplo |
| AI_CHAT_INPUT_MAX_CHARS | 4000 | tamanho da pergunta de um turno |
| AI_CHAT_SPEC_MAX_DAYS | 90 | janela máxima de análise |
| AI_CHAT_SPEC_MAX_ROWS | 50 | linhas por consulta do recorte |
| AI_GROUNDING_ENABLED | true | fundamentação documental da narrativa |
| AI_GROUNDING_MAX_CHUNKS | 8 | trechos do acervo por narrativa |
| AI_NARRATIVE_MAX_SECTIONS | 6 | seções da narrativa completa |
| AI_DISABLED_CAPABILITIES |  | capacidades de IA desligadas por ato de emergência — IDs de ficha, ou * para todas; vazio, nenhuma |

## 9. Fronteira de ação e escopos

Geração apenas: explicar, conversar e narrar sobre a evidência do tenant, sem nenhum efeito de estado sobre a configuração do produto. A IA não age em nenhuma hipótese sobre os sistemas conectados, e o acesso a eles é somente leitura no nível da conexão, para toda a aplicação. Agência dentro do próprio produto existe no desenho e nasce atrás de um Change Gate, nas fases seguintes do trilho.

Escopo exigido: `AI.Read`. Decisão: [ADR-0010](../architecture/adr/ADR-0010-fronteira-de-acao-da-ia.md).
