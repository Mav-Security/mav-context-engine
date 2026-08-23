# ADR-0020 — Validação em duas camadas: suíte sqlite local + ambiente integrado com HANA como gate definitivo (sem QAS)

Suíte local/CI roda em sqlite; 100% da validação de motor e arquitetura acontece pós-deploy no ambiente com HANA real; não há terceiro ambiente (QAS).

## Contexto

Validar um sistema de dados se paga em duas moedas que se opõem. A moeda da **cadência** compra iteração em segundos, sem credencial e sem infraestrutura: é o que uma suíte contra banco em memória entrega, e é o que permite exercitar lógica, guardas e mutações a cada push. A moeda da **fidelidade** compra a verdade do motor e da plataforma reais: contrato de driver, shape de erro, semântica de DML, pool de conexões multitenant e integrações de plataforma só se comportam como se comportarão em produção quando exercitados contra o alvo real.

As duas moedas cobrem classes de risco disjuntas — nenhuma delas paga a conta sozinha:

- **Divergência de contrato de motor.** O banco em memória aceita, serializa ou reporta de um jeito o que o banco real aceita, serializa ou reporta de outro (código e shape do erro de violação de unicidade, formato de retorno de DML, concorrência que um motor leve serializa por natureza). É falha na camada de escrita SQL: barata de descobrir e de corrigir, desde que exista um gate que a exponha antes do cliente.
- **Comportamento exclusivo da plataforma.** Pool de conexões multitenant do driver, callback de provisionamento de assinatura, enriquecimento de titular na auditoria. Essa classe **não passa** por suíte local de motor nenhum, por definição: só existe contra a plataforma real, depois do deploy.

O critério que decide a paisagem é o custo do erro tardio. Divergência capaz de **inviabilizar arquitetura** ou de provocar regressão grave descoberta tarde justificaria reforçar a paisagem com um ambiente adicional; divergência que se resolve com ajuste na camada de escrita SQL é coberta por um único gate contra o motor real, desde que esse gate seja obrigatório e verificável. Divergência de contrato de motor pertence à segunda categoria: uma vez exposta, é ajuste local, não redesenho.

Um ambiente adicional, por sua vez, não captura nada da classe exclusiva de plataforma que um gate pós-deploy já não capture — ele apenas repete o mesmo tipo de gate mais uma vez, ao custo permanente de operar mais um ambiente (religamento, ciclo de expiração de instância, entitlements, drift de configuração) e de alongar a distância entre escrever e provar. Degrau intermediário pouco exercido também apodrece: quanto mais degraus entre a mudança e a prova, maior a chance de o do meio virar formalidade.

## Decisão

1. **Duas camadas, e somente duas.** A suíte local e o CI permanecem em sqlite (iteração em segundos, CI sem credencial, mutações baratas); o **ambiente integrado com HANA real é o gate definitivo** — toda frente valida 100% do comportamento de motor e arquitetura ali, pós-deploy, com outputs colados (a porta de runtime do DoD).
2. **Não há ambiente QAS.** O custo de operação de um terceiro ambiente (religamento, ciclo de expiração de instância, entitlements, drift de configuração) não compensa em um sistema deste porte. A virada a produção promove **o mesmo `mtar` validado no ambiente integrado** diretamente, com smoke próprio em produção antes de qualquer cliente.
3. **Norma de paridade SQL (verificável):** SQL cru/DML vive em ponto único com teste de contrato; toda frente que toque essa camada **cola o shape observado contra HANA real** na etapa de validação em runtime. Duas cláusulas impedem que a norma vire boa intenção: (a) a probe é **item de checklist grepável**, que nomeia onde o shape observado está colado — nunca passo de prosa; (b) **bump do driver de banco no lockfile conta como "tocar a camada"** — re-executa as probes na frente que o carregar.
4. **Gatilho de reavaliação:** um defeito de divergência de motor que **escape do gate** (descoberto em produção ou por cliente), ou exigência contratual de cliente/escala, reabre a paisagem — **por ADR novo**, nunca por decisão de execução. Divergência capturada dentro do ciclo da própria frente é o sistema funcionando, não o gatilho.

## Alternativas rejeitadas

### QAS com HANA antes da virada a produção

- **Descrição:** terceira subaccount espelhando a produção, promovendo o `mtar` em dois saltos — do ambiente integrado ao QAS, do QAS à produção.
- **Motivo da rejeição:** a classe de risco que um QAS capturaria (contrato de SQL/driver) já é capturada pela norma de paridade SQL somada ao gate contra HANA real em cada frente; o que sobraria de exclusivo dele é ensaiar o próprio ato de promoção — ganho marginal diante do custo permanente de um terceiro ambiente em um sistema deste porte.

### Suíte local/CI direto em HANA (container HDI de teste)

- **Descrição:** apontar `npm test` e o CI para um container HDI descartável.
- **Motivo da rejeição:** minutos por rodada contra segundos; credencial de banco no CI; e ganho nulo na classe relevante — os casos exclusivos de plataforma não são detectáveis por suíte local de motor nenhum, e sim pelo smoke pós-deploy da porta de runtime.

### Confiar apenas na suíte sqlite, sem porta HANA por frente

- **Descrição:** DoD fechando com checklist + suíte local; deploy só em marcos.
- **Motivo da rejeição:** já proibido pelo DoD (porta de runtime); é justamente essa porta que captura a classe exclusiva de plataforma, no mesmo ciclo em que o defeito nasce — adiar o deploy adia a única prova que essa classe admite. Citada por completude.

## Consequências

### Positivas

- Paisagem mínima e honesta com o porte: dois ambientes, papéis nítidos — sqlite prova lógica e guardas; o ambiente com HANA real prova contrato de motor, arquitetura e integrações de plataforma.
- Cadência preservada (suíte em segundos, CI simples) com o risco residual coberto por norma **verificável**, não por esperança.
- Zero custo de ambiente ocioso.

### Negativas e custos aceitos

- **A promoção para produção não tem ensaio intermediário**: o primeiro deploy produtivo é também o primeiro exercício do descriptor de deployment num ambiente virgem. Mitigado pelo smoke em produção antes do primeiro cliente e pelo fato de o `mtar` promovido ser o mesmo artefato já implantado repetidamente no ambiente integrado; risco aceito pelo operador.
- A **concorrência real** não é exercitada continuamente pela suíte (o sqlite serializa): coberta por probes direcionadas contra o driver real e pelo smoke — cobertura pontual, não contínua. Aceito enquanto o worker rodar com instância única (`instances: 1`); escala horizontal do worker reabre o ponto.
- A norma de paridade SQL depende de disciplina de execução, e o modo de falha é conhecido: a probe é pulada e o registro afirma que ela rodou. Mitigação: probe como item grepável de checklist (cláusula a) e revisão adversarial cruzando o que o registro promete contra o que foi de fato executado.

## Status

Aceita — 2026-08-07 (decisão do operador na revisão da F3).

A partir desta data o conteúdo é imutável (regras no [README.md](README.md) deste diretório): mudança de paisagem exige ADR novo que substitua este.

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.
