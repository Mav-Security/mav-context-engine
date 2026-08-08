# ADR-0020 — Validação em duas camadas: suíte sqlite local + DEV com HANA como gate definitivo (sem QAS)

Suíte local/CI roda em sqlite; 100% da validação de motor e arquitetura acontece no DEV (HANA real) pós-deploy, por frente; não há ambiente QAS — decisão do operador.

## Contexto

O projeto tem **duas camadas de validação**: a suíte local/CI (`npm test`), que roda em sqlite em memória (segundos, sem credencial, roda em qualquer push), e o ambiente **DEV em CF**, que roda **HANA Cloud real** (`hana-free`, mesmo motor da produção futura — `hana-td` difere em capacidade/SLA, não em semântica SQL) e é a **porta 3 do DoD**: nenhuma frente arquiva seu par sem outputs de runtime colados desse ambiente.

Na revisão da F3 (2026-08-07) o operador levantou o risco de um erro mascarado pelo sqlite ser descoberto tarde, e fixou o critério: se o risco pudesse **inviabilizar arquitetura** ou causar regressão grave tardia, reforçar a paisagem (QAS com HANA, ou HANA no lugar do sqlite); se fosse **falha na camada de escrita SQL**, descobrível e ajustável num gate com HANA, bastaria esse gate.

Inventário do que as frentes executadas mostraram (conferido contra os registros em `done/` por revisão adversarial):

- **Contratos de driver/SQL** (a classe que o sqlite mascara): shape do erro de UNIQUE divergente do presumido (`errcode` 1555/2067 no sqlite — F2/F4) e corrida serializada pelo sqlite (F2/TC-F2-3, compensada por teste contra o erro real do driver). O episódio mais instrutivo foi um **furo de disciplina**: a metade HANA da probe (ETAPA 8.2 da F2) não foi executada na entrega e ninguém notou — o classificador rodou dias com `code: 301` presumido (finding F10 da F2). Medição a posteriori no mesmo dia, nas duas camadas (`hdb` cru e `@cap-js/hana`): shape idêntico `{ code: 301, sqlState: '23000' }`, e DML devolvendo `{ changes: N }` também no HANA. Nenhum caso exigiu redesenho; correções em minutos.
- **Comportamentos exclusivos de HANA/BTP** (invisíveis ao sqlite por definição): pool multitenant do `@cap-js/hana` (F1/F14), callback do saas-manager (F1/F17), enriquecimento de titular da auditoria (F2/F8). Essa classe **nunca passa pelo sqlite** — é exercitada contra o BTP real na porta 3 de cada frente, onde todos os casos apareceram e foram corrigidos **dentro do ciclo da própria frente**. Zero escapes em F0–F2.

Com a classe de risco confirmada como benigna, o operador decidiu (2026-08-07): o porte do sistema não justifica um terceiro ambiente — a validação é **100% no DEV, pós-deploy**. Paralelo citado: o próprio IAS do produto opera com uma única instância, sem par DEV+QAS.

## Decisão

1. **Duas camadas, e somente duas.** A suíte local e o CI permanecem em sqlite (iteração em segundos, CI sem credencial, mutações baratas); o **DEV com HANA real é o gate definitivo** — toda frente valida 100% do comportamento de motor e arquitetura ali, pós-deploy, com outputs colados (porta 3 do DoD, já vigente).
2. **Não há ambiente QAS.** Custo de operação de um terceiro ambiente (religamento, relógio de 30 dias, entitlements, drift de configuração) não compensa no porte atual do sistema. A virada a PRD (F8) promove **o mesmo mtar validado no DEV** diretamente, com smoke próprio na PRD antes de qualquer cliente.
3. **Norma de paridade SQL (verificável):** SQL cru/DML vive em ponto único com teste de contrato (lição L5); toda frente que toque essa camada **cola no PROMPT o shape observado contra HANA real** na etapa de runtime (Diretiva 7). Duas cláusulas pagas com a lição do F10/F2: (a) a probe é **item de checklist grepável** ("shape colado em `<arquivo:linha>`"), nunca passo de prosa; (b) **bump do driver de banco no lockfile conta como "tocar a camada"** — re-executa as probes na frente que o carregar.
4. **Gatilho de reavaliação:** um defeito de divergência de motor que **escape da porta 3** (descoberto em PRD ou por cliente), ou exigência contratual de cliente/escala, reabre a paisagem — **por ADR novo**, nunca por decisão de execução. Divergências capturadas dentro do ciclo da frente (F14, F17, F8, F10) são o sistema funcionando, não o gatilho.

## Alternativas rejeitadas

### QAS com HANA na virada a PRD (proposta original desta revisão)

- **Descrição:** terceira subaccount espelhando a PRD, promovendo o mtar DEV → QAS → PRD a partir da F8.
- **Motivo da rejeição:** decisão do operador (2026-08-07) — sistema pequeno, custo do terceiro ambiente não compensa; a classe de risco que um QAS capturaria (contrato SQL/driver) já é capturada pela norma 3 + porta 3 no DEV, como o histórico F0–F2 comprova; nem o IAS do produto tem par DEV+QAS.

### Suíte local/CI direto em HANA (container HDI de teste)

- **Descrição:** apontar `npm test` e o CI para um container HDI descartável.
- **Motivo da rejeição:** minutos por rodada contra segundos; credencial de banco no CI; e ganho nulo na classe relevante — os casos exclusivos de HANA/BTP que importaram (F14, F17, F8) não são detectáveis por suíte local de qualquer motor, e sim pelo smoke pós-deploy da porta 3.

### Confiar apenas na suíte sqlite, sem porta HANA por frente

- **Descrição:** DoD fechando com checklist + suíte local; deploy só em marcos.
- **Motivo da rejeição:** já proibido pelo DoD (porta 3); o histórico mostra que é essa porta que captura a classe exclusiva de HANA/BTP no mesmo dia. Citada por completude.

## Consequências

### Positivas

- Paisagem mínima e honesta com o porte: dois ambientes, papéis nítidos — sqlite prova lógica e guardas; DEV-HANA prova contrato de motor, arquitetura e integrações BTP.
- Cadência preservada (suíte em segundos, CI simples) com o risco residual coberto por norma **verificável**, não por esperança.
- Zero custo de ambiente ocioso.

### Negativas e custos aceitos

- **A promoção DEV → PRD não tem ensaio intermediário**: o primeiro deploy produtivo é também o primeiro teste do descriptor num ambiente virgem desde a F1. Mitigado pelo smoke de PRD antes do primeiro cliente (F8) e pelo fato de o mtar ser o mesmo artefato já deployado dezenas de vezes no DEV; risco aceito pelo operador.
- A **concorrência real** não é exercitada continuamente pela suíte (o sqlite serializa): coberta por probes direcionadas contra o driver real e pelo smoke — cobertura pontual, não contínua. Aceito enquanto o worker rodar com `instances: 1`; escala horizontal reabre o ponto (F3/R2).
- A norma 3 depende de disciplina de execução — e o risco não é teórico: a F2 arquivou o par com a probe HANA pulada e o registro dizendo "medido" (F10). Mitigação: probe como item grepável de checklist (cláusula a) e revisão adversarial pós-onda cruzando promessa×registro, que foi como o furo apareceu.

## Status

Aceita — 2026-08-07 (decisão do operador na revisão da F3).

A partir desta data o conteúdo é imutável (regras no [README.md](README.md) deste diretório): mudança de paisagem exige ADR novo que substitua este.
