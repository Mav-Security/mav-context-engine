# ADR-0028 — Conectores de estado: evento sintético por transição + heartbeat quantizado

Fonte de estado corrente (não log) sintetiza eventos no conector: transição contra o estado anterior persistido e heartbeat quantizado, identidade por ciclo.

## Contexto

O pipeline de ingestão do produto é orientado a **log**: `Events` exige `nativeEventId`, `payloadHash` e `occurredAt`, tem UNIQUE `(source, nativeEventId, payloadHash)` como dedupe estrutural e o executor `SCAN` lê uma **janela de tempo** por watermark (`computeWindow`). O conector `AUDITLOG` cabe nesse formato porque o Audit Log Retrieval API é exatamente isso: registros imutáveis, cada um com identidade (`message_uuid`) e instante próprios, filtráveis por `time_from`/`time_to`.

A próxima classe de fonte não cabe. As APIs de monitoramento — Monitoring API do Cloud Connector, health/exception de agregadores, status de runtime de integração — devolvem uma **fotografia do estado corrente**: não há identificador de registro, não há instante do fato e não há parâmetro de janela. "O túnel da subaccount X está `Connected`" não é um evento; é um nível. Ingerido cru, ou vira uma linha idêntica por ciclo para sempre (ruído que nenhuma regra consegue transformar em "o túnel caiu", porque a regra veria a mesma verdade a cada varredura), ou não vira nada avaliável.

O problema é estrutural e não é do Cloud Connector: ele reaparece em toda fonte de monitoramento que o produto conectar, e a resposta define contrato entre três partes — o conector (que lê), o executor `SCAN` (que orquestra e persiste) e o motor de regras (que avalia o vocabulário canônico de `normalize.js`). Sem uma decisão única, cada conector de estado inventaria a sua, e o dedupe estrutural do `Events` — que é o que torna a ingestão idempotente sob overlap e retry — deixaria de valer justamente onde o retry é mais provável.

Restrições que a decisão precisa respeitar: a mecânica de fila e o executor `SCAN` continuam **agnósticos de conector** (ADR-0016 — política fora da fila, extensibilidade preservada); o dedupe permanece **estrutural no banco**, nunca em memória; a leitura segue **somente leitura no nível da conexão**; e nada entra ativo sem consumidor (AGENTS.md invariante 11).

## Decisão

Adotamos **conector de estado** como categoria de primeira classe do registry de ingestão. Um conector de estado devolve, por ciclo, **duas emissões** derivadas da fotografia lida, e o produto as trata como eventos normais a partir daí.

1. **Transição (edge-triggered)** — o conector compara a fotografia atual com o **estado anterior persistido** e emite um registro sintético **por escopo que mudou** (túnel, backend, recurso). Escopo que aparece ou desaparece entre ciclos também é transição. Escopo estável não emite nada.
2. **Heartbeat (level-triggered)** — um registro sintético por ciclo com a fotografia **restrita a campos quantizados**: estado por escopo, contagens, faixas/baldes e grandezas de granularidade grossa (dias, não segundos). É ele que dá substrato às regras de limiar, que um modelo puramente edge-triggered não teria.

**Identidade determinística (`nativeEventId`)**: `sha256(escopo | tipo | estadoAnterior | estadoNovo | ciclo)`, onde `ciclo` é um contador monotônico por fonte, incrementado **junto com a persistência do estado**, no fecho do job. A propriedade que isso compra: o retry de um job que morreu antes do fecho recomputa o **mesmo** identificador (o ciclo não avançou) e a UNIQUE absorve a reemissão; um segundo `A→B` genuíno, depois de um `B→A`, cai num ciclo diferente e **não** é confundido com o primeiro. Sem o ciclo no hash, um túnel oscilando — o sinal mais valioso da fonte — seria deduplicado até virar uma ocorrência só.

Regras operacionais:

1. **O estado anterior vive no container do tenant, na própria fonte** — uma coluna JSON com envelope `{connectorType, cycle, scopes}`. É lida antes da leitura e escrita no fecho, na mesma transação lógica do watermark.
2. **A síntese é do conector, não do executor** — o `SCAN` passa o estado anterior e persiste o que o conector devolver, sem saber o que há dentro. Conector de log (`AUDITLOG`) simplesmente não devolve estado novo de escopos. Um conector de estado que vaze a comparação para o executor quebra a agnosticidade do ADR-0016.
3. **A comparação de fotografias nunca vive na regra.** Para regra simples, a avaliação de um evento contra `RuleVersions` publicadas continua sem memória de ciclo anterior (ADR-0024). A [ADR-0035](ADR-0035-agregacao-janela-tumbling-e-estado-persistido.md) acrescentou estado persistido à regra de agregação; esse estado conta eventos da janela e não substitui a síntese de transição do conector.
4. **Primeiro ciclo não emite transição** — sem estado anterior não há transição, e emitir uma por escopo transformaria o onboarding numa enxurrada de alarmes falsos. O primeiro ciclo emite só o heartbeat e estabelece a linha de base.
5. **`occurredAt` é o instante da observação** quando a fonte não fornece um instante do fato; quando fornece (um "conectado desde"), o do fato prevalece. A defasagem máxima é a cadência da fonte, e é declarada por conector — nunca implícita.
6. **O heartbeat só carrega campo quantizado.** Contador que muda a cada segundo entra na transição ou no log, nunca no payload do heartbeat: campo volátil faz o `payloadHash` diferir entre a emissão original e o retry, e a UNIQUE deixa de absorver a duplicata.

**Escopo — onde a decisão NÃO vale:** conector de log continua como está (seu contrato não muda); a porta push do Event Mesh (ADR-0017) recebe eventos já com identidade da origem e não sintetiza nada; e isto não é mecanismo de alerta próprio — o que transforma a transição em aviso continua sendo matriz + regra + digest (ADR-0024/0026), sem caminho paralelo.

## Alternativas rejeitadas

### Ingerir a fotografia crua, um evento por ciclo por escopo

- **Descrição:** cada varredura insere o estado de cada escopo como um evento; a regra casa `estado = 'Disconnected'`.
- **Motivo da rejeição:** cardinalidade constante e alta (escopos × ciclos, para sempre) sobre uma tabela que já é a maior do container, e — pior — o achado se repetiria a cada ciclo enquanto o problema durasse, empurrando toda a distinção entre "caiu agora" e "continua caído" para o cooldown, que é um mecanismo de frequência e não de semântica.

### Só transição, sem heartbeat

- **Descrição:** emitir exclusivamente as mudanças de estado.
- **Motivo da rejeição:** regra de limiar (dias para expirar, faixa de latência, contagem de backends em falha) fica sem substrato — não existe transição quando a grandeza varia continuamente —, e a ausência de eventos fica ambígua: fonte saudável e fonte que parou de responder produzem o mesmo silêncio.

### Comparação no motor de regras (regra com estado)

- **Descrição:** ingerir a fotografia e dar ao avaliador memória do ciclo anterior.
- **Motivo da rejeição:** viola a regra 3 acima — o avaliador deixaria de ser função pura do evento, a simulação contra janela histórica perderia o sentido e o `evaluatedAttributes` deixaria de explicar o achado sozinho.

### Derivar o estado anterior consultando os últimos `Events` da fonte

- **Descrição:** dispensar coluna nova, reconstruindo a fotografia anterior a partir do JSON `normalized` do último evento de cada escopo.
- **Motivo da rejeição:** exige uma consulta "última linha por escopo" a cada ciclo sobre a tabela mais quente do container e, sobretudo, torna a linha de base **derivada de um dado que a retenção apaga** — expirado o evento, o conector voltaria a se comportar como primeiro ciclo, em silêncio.

## Consequências

### Positivas

- Fonte de monitoramento entra pelo pipeline existente sem caminho paralelo: mesmo `SCAN`, mesmo orçamento, mesmo dedupe estrutural, mesmo vocabulário canônico, mesmas matrizes e mesmo digest.
- "Caiu" e "continua caído" são eventos **diferentes**, o que é a condição para um aviso que o operador leia — e "voltou" fica disponível pelo mesmo mecanismo, fechando o ciclo do incidente.
- A identidade por ciclo dá idempotência real ao retry sem inventar dedupe em memória, e preserva a oscilação como sinal em vez de colapsá-la.

### Negativas e custos aceitos

- **A defasagem é a cadência.** Uma queda é percebida em até um ciclo de varredura — cuja cadência tem **piso de 10 min** — mais a cadência do digest. Conector de estado **não** é monitoração em tempo real, e prometer isso seria falso — quem precisa de segundos precisa de porta push.
- Uma coluna JSON a mais por fonte, que cresce com o número de escopos do sistema observado; fonte com centenas de escopos exige teto declarado por conector.
- O heartbeat pode duplicar num retry se algum campo escapar da quantização (regra 6) — defeito de conector, não do modelo, mas silencioso: só aparece como par de eventos quase idênticos no mesmo ciclo.
- `occurredAt` sintético não é o instante do fato: correlação fina com log de terceiro (o trace do próprio sistema observado) fica limitada à janela do ciclo.

## Status

Proposta — 2026-08-10. *(A primeira materialização planejada — conector `SCC_MONITOR` do [PLAN_CTX_CONECTIVIDADE_SCC](../../work/done/PLAN_CTX_WATCHDOG_SILENCIO.md) — morreu no mesmo dia com o [ADR-0029](ADR-0029-escopo-multitenant-only-sem-cloud-connector.md), que proibiu conexão por túnel e reescopou a F4c. O modelo de estado permanece Proposta, sem consumidor, até existir fonte de estado **sem túnel** — candidata natural: `CALM`, ROTEIRO §4.5d. Não promover a Aceita antes disso: decisão sem materialização violaria o invariante "nada sem consumidor".)*

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.
