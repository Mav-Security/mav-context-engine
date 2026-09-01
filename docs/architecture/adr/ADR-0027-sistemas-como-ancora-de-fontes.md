# ADR-0027 — Sistemas como âncora lógica de fontes + catálogo de tipos de sistema

Fontes ganham agrupamento opcional por Sistema (entidade por tenant) e o produto passa a embarcar um catálogo versionado de tipos de sistema com fontes recomendadas e guias SAP.

## Contexto

Um mesmo sistema real do cliente produz **várias fontes** de dados de auditoria: um IAS emite Audit Log e Change Logs; um S/4HANA expõe log de auditoria e Change Documents; uma subaccount BTP emite Audit Log e CF Events; um IAG idem. Uma fonte isolada não tem onde registrar esse vínculo: ela é conexão (`destinationName`) mais estado de varredura, sem nome amigável e sem tipo próprio — o `connectorType` vive nas Additional Properties da destination ([ADR-0023](ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md)). Consequência: a pergunta "o que aconteceu no meu IAS?" é irrespondível por filtro — para o operador humano, para as telas do produto e para a camada de IA (Copilot/Analyze), que precisa de um identificador estável para ancorar buscas e correlação (a correlação `cross-engine`, entre fontes, não teria escopo de junção).

O Sentinel, referência funcional, tem exatamente essa dor: fontes soltas, agrupamento apenas na cabeça do operador. E o onboarding sofre do mesmo vazio: o cliente pensa "vou conectar meu S/4", não "vou criar uma fonte AUDITLOG" — sem um mapa de "que fontes esse tipo de sistema oferece, e como configurá-las", cada fonte nova exige conhecimento tribal.

Restrições que a decisão precisa respeitar: o produto **não** custodia credencial nem tem CRUD de conexão (ADR-0019→0023 — a destination na subaccount do assinante é o único cadastro de conexão); conteúdo embarcado é built-in versionado, nunca feed externo (ADR-0022); nada sem consumidor entra ativo (AGENTS.md invariante 11); e, por diretriz do operador, **nenhum campo do agrupamento é obrigatório**.

## Decisão

Adotamos **Sistema** como âncora lógica opcional de fontes, em duas peças de natureza distinta:

1. **`Systems` — dado do tenant (schema aditivo):** entidade mínima `{ type, name, description? }`, com `Sources` ganhando associação **opcional** `system`. Zero credencial, zero campo obrigatório: fonte sem sistema continua válida para sempre (`system` NULL — retrocompatibilidade permanente). Agregação por sistema (achados, execuções, extrações) resolve por join `source→system`; **nenhuma desnormalização** de `system` em `Events`/`Findings`.
2. **Catálogo de tipos de sistema — conteúdo do produto (built-in, versionado):** `srv/catalog/system-types.v1.json`, no mesmo regime dos content packs (ADR-0022): distribuído pelo deploy, nunca lido de fonte externa. Por tipo (`IAS`, `BTP_SUBACCOUNT`, `S4HANA`, `IAG`, …): as fontes recomendadas com `connectorType`, o que cada uma captura, **link do guia oficial SAP** e a receita de destination (`MAV.*` a preencher) — e um campo **`availability`** honesto (`available` | `planned`), porque o catálogo descreve fontes cujo conector pode ainda não existir. Regras operacionais:
   1. O wizard oferece como clicável **apenas** fonte de conector implementado; entrada `planned` aparece como roadmap informativo, nunca cria `Sources`.
   2. Entrada nova no catálogo com `available` exige o conector correspondente no registry (`srv/connectors/index.js`) — verificação estrutural na suíte, no padrão do teste PACK×TABELA.
   3. Tipo de sistema fora do catálogo: o cliente ainda pode criar o `Systems` com o tipo `OTHER` — o catálogo sugere, não limita.

**Escopo — onde a decisão NÃO vale:** `Systems` não é cadastro de conexão (credencial continua exclusivamente na destination do assinante — ADR-0023 intacto); não é unidade de ativação (essa é a matriz — ADR-0024 intacto); não participa do isolamento (que é por container HDI); e o catálogo não é canal de distribuição de conteúdo de terceiros.

## Alternativas rejeitadas

### Agrupamento por convenção de nome/tag em `Sources`

- **Descrição:** prefixo no `destinationName` ou campo texto livre `tag` na fonte, sem entidade nova.
- **Motivo da rejeição:** convenção não é contrato — não dá chave estável para a IA nem integridade referencial para as telas; cada consumidor re-inventaria o parse, e a experiência do Sentinel mostra que agrupamento implícito vira conhecimento tribal.

### Sistema como pai OBRIGATÓRIO da fonte

- **Descrição:** toda `Sources` nasce dentro de um `Systems` (FK not null).
- **Motivo da rejeição:** quebra as fontes existentes (migração forçada), adiciona fricção exatamente no fluxo que se quer encurtar e contraria a diretriz explícita do operador ("nenhum campo é obrigatório").

### Catálogo de tipos como serviço/feed externo

- **Descrição:** catálogo mantido fora do produto (mavhub/repositório público) e consumido em runtime.
- **Motivo da rejeição:** a mesma do ADR-0022 — canal externo de conteúdo cria superfície de supply-chain e dependência de disponibilidade; regionalização/atualização são dimensões do catálogo built-in, resolvidas por deploy.

### Desnormalizar `system` em `Events`/`Findings`

- **Descrição:** gravar o sistema em cada evento/achado para filtrar sem join.
- **Motivo da rejeição:** amplificação de escrita e reprocesso em massa quando o vínculo fonte→sistema mudar; o join por `source` responde as mesmas perguntas sem custo de manutenção.

## Consequências

### Positivas

- "Tudo do meu IAS" vira filtro de primeira classe em telas, extrações e correlação — e identificador estável para a camada de IA (Copilot/Analyze).
- Onboarding em dois níveis (sistema → fontes) com mapa embarcado: fontes recomendadas por tipo, guia SAP e receita de destination — inclusive as `planned`, que documentam o roadmap sem prometer o que não existe.
- Escopo de correlação pronto para a correlação entre fontes (`cross-engine`) do pilar Analyze.

### Negativas e custos aceitos

- Uma entidade e uma FK a mais para manter — e **toda UI/consulta convive para sempre com `system` NULL** (o opcional é permanente, não transitório).
- O catálogo vira dever de manutenção acoplado à entrega de conectores: cada conector novo exige atualizar a entrada correspondente (mitigado pela verificação estrutural, regra 2.2).
- `availability` desatualizado engana o onboarding — o teste estrutural cobre `available` sem conector, mas `planned` esquecido após a entrega do conector só é pego em revisão.

## Status

Aceita — 2026-08-10. *(Decisão do operador na revisão da F7, aprovada no mesmo dia; materialização: pré-etapa do [PLAN_CTX_UI_WORKZONE](../../work/done/PLAN_CTX_UI_WORKZONE.md).)*

> **Nota de correção de Status — 2026-08-10, ajuste solicitado explicitamente pelo operador.** A linha de Status deste arquivo dizia `Proposta` enquanto o [índice da §5](README.md) já a registrava como `Aceita`; a divergência foi detectada na redação do [PLAN_CTX_CONECTIVIDADE_SCC](../../work/done/PLAN_CTX_WATCHDOG_SILENCIO.md). O operador confirmou que a decisão **estava aceita** e autorizou o ajuste. Alterou-se **somente** a linha de Status — à época, a única mudança permitida em ADR aceito ([README §4](README.md)); o corpo permanece intacto.

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.

## Observações

- **2026-08-10** — Adendo de regra ([ADR-0029](ADR-0029-escopo-multitenant-only-sem-cloud-connector.md)): a decisão deste ADR (Sistema como âncora opcional + catálogo built-in com `availability` honesto) permanece intacta, mas o **conteúdo** do catálogo muda: a frase do corpo "S4_PRIVATE chega na F4b" está superada — `S4_PRIVATE` saiu do portfólio e o tipo `S4HANA` aponta apenas `S4_EVENTS` via Event Mesh (`planned` até a F4b, com o pré-requisito de event enablement na receita); não existe tipo `CLOUD_CONNECTOR` no catálogo (o conector `SCC_MONITOR` morreu com a proibição do túnel; F4c reescopada para registry de leitores + watchdog de silêncio); SuccessFactors/Ariba não entram nem como `planned`. Restrições materializadas na P11 do [PLAN_CTX_UI_WORKZONE](../../work/done/PLAN_CTX_UI_WORKZONE.md), que cria o `system-types.v1.json`.
- **2026-08-10** — Adendo de regra (decisão do operador na revisão da F7, mesma data): **reestruturação do catálogo e fim da exibição de roadmap.** O catálogo passa a ter quatro famílias — `BTP_SUBACCOUNT` (Audit Log API, CF Events), `BTP_GLOBAL_ACCOUNT` (Central Audit Log API), `IAS` (Audit Log API, CF Events, Change Log Events) e `CPI` (Audit Log API, CF Events, Monitoring Events) — mais o `OTHER`, que **permanece** por exigência da regra 2.3 ("o catálogo sugere, não limita"). **Saem `S4HANA` e `IAG`:** o `IAG` porque roda sobre uma subaccount BTP e já está coberto por `BTP_SUBACCOUNT`; o `S4HANA` porque suas fontes eram `S4_PRIVATE` — que o [ADR-0029](ADR-0029-escopo-multitenant-only-sem-cloud-connector.md) §5 **proíbe listar** — e `S4_CHANGEDOCS`, sem porta sem túnel. Registro honesto: o arquivo `srv/catalog/system-types.v1.json` **violava o ADR-0029 §5 até esta data**, listando `S4_PRIVATE` "via Cloud Connector" como `planned`; a remoção é também a correção dessa violação, agora travada por asserção estrutural na suíte (TC-F7-12). **Apresentação:** a regra 2.1 ("entrada `planned` aparece como roadmap informativo") fica **superada na parte da apresentação** — por decisão do operador, roadmap não aparece na superfície do produto. Continua valendo integralmente: `planned` **nunca** cria `Sources` (a recusa é do backend, com `connector_not_available`), o campo `availability` segue no dado como está descrito no corpo, e a regra 2.2 (entrada `available` exige conector no registry) segue verificada na suíte.
- **2026-08-11** — Esclarecimento de leitura (manutenção de normas): a nota de correção datada de 2026-08-10 que vive dentro da seção Status (acima) é **histórica** — foi escrita antes da metodologia 1.2.0, quando trocar a linha de Status era a única mudança permitida em ADR aceito e não existia lugar canônico para adendos. Desde a 1.2.0, adendo/correção/esclarecimento entram **aqui**, em `## Observações` ([README §4](README.md)). A nota permanece onde está: movê-la seria editar o corpo de ADR aceito.
- **2026-08-21** — Esclarecimento de leitura (normalização editorial): a primeira observação acima cita textualmente uma frase do corpo (`S4_PRIVATE chega na F4b`) que **não existe mais** — o corpo foi normalizado para a forma "ADR é princípio" e as menções a frentes de entrega saíram dele (registro na seção Status). O adendo continua valendo na íntegra quanto ao CONTEÚDO do catálogo; só a citação perdeu o correspondente literal no texto.
- **2026-08-30** — Confirmação de leitura (decisão do operador): a regra 1 (**zero campo obrigatório**) e a regra 2.3 (**o catálogo sugere, não limita**) valem juntas e sem exceção para o `type` do sistema — **vazio e só-espaços são valores legítimos**, e nenhum caminho os valida, normaliza ou apara. A razão é de produto: criar fonte e matriz **sem** cadastrar sistema é uso previsto, e exigir tipo reintroduziria pela porta lateral a obrigatoriedade que a alternativa *Sistema como pai OBRIGATÓRIO* rejeitou. Um guard de validação de `type` já foi proposto uma vez como higiene — a proposta foi descartada por contrariar esta decisão, e o que impede o retorno não é esta nota, é o caso de teste que fica vermelho quando o guard volta.
