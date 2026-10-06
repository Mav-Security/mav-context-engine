# Content packs

Pacotes de conteúdo prontos da MAV: regras e matriz gerenciada instaladas no tenant, sincronizadas automaticamente sem sobrescrever as escolhas do cliente.

## Status

| Campo | Valor |
|---|---|
| Capacidade | Pack built-in imutável por área, instalação como matriz gerenciada, sync de conteúdo e descontinuação de pack |
| Entregue por | F2/F5 ([PLAN_CTX_CORRECAO_ARQUITETURA](../work/done/PLAN_CTX_CORRECAO_ARQUITETURA.md) + [PLAN_CTX_MATRIZES](../work/done/PLAN_CTX_MATRIZES.md); decisão em [ADR-0022](../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md)); packs por área, gêmeas e descontinuação na M6 ([PLAN_CTX_PACKS_AUDITLOG_POR_AREA](../work/done/PLAN_CTX_PACKS_AUDITLOG_POR_AREA.md)) |
| Docs técnicos | [api/01_Motor_de_Regras.md](../api/01_Motor_de_Regras.md) |
| Status | Atual |

## O que é e para quem

O cliente que assina o produto não começa de uma tela em branco: a MAV mantém pacotes de regras prontas **por área**, e cada pacote se instala no tenant como uma **matriz gerenciada**. A área é um público — quem recebe o resumo daquela matriz e age primeiro —, e por isso cada matriz tem os seus destinatários e a sua cadência. O cliente decide o que liga, quem é avisado e com que cooldown; a MAV mantém o **conteúdo** das regras atualizado por sincronização automática.

| Área | Pack | Para quem | Pergunta que responde |
|---|---|---|---|
| Gestão de acessos | `btp-auditlog-identity` (13 regras) | gestor de identidades e acessos | quem ganhou ou perdeu acesso no SAP BTP, e quem fez isso? |
| Segurança da informação | `btp-auditlog-security` (17) | SOC | como o tenant confia, se autentica, guarda segredos e para onde se conecta? |
| Auditoria e conformidade | `btp-auditlog-compliance` (7, protegido) | auditoria interna e compliance | a trilha de auditoria continua viva? houve ação crítica que entra no relatório de conformidade (autoatribuição, exclusão de subconta, backup de keystore)? |
| Operação de plataforma | `btp-auditlog-platform` (8) | time de plataforma (Basis, integração) | o que mudou no perímetro e na capacidade, e o que foi entregue? |
| Conectividade | `connectivity-baseline` (1) | quem opera as fontes | alguma fonte habilitada parou de produzir eventos? |

As 4 áreas leem o Audit Log do SAP BTP; o conteúdo de cada uma está em [api/01_Motor_de_Regras.md](../api/01_Motor_de_Regras.md) (§ Content packs do produto).

## Conceitos e vocabulário

- **Content pack** — arquivo de catálogo versionado, imutável no tenant, com as definições de regras de uma área.
- **Área** — o público do pack (`area`: `IDENTITY`, `SECURITY`, `COMPLIANCE`, `BASIS` e `CONNECTIVITY` nos packs de hoje; o enum também tem `S4`). Área não é conector: cada regra declara de que tipo de fonte trata, e a matriz de uma área de Audit Log nasce sem afinidade própria — a variante de outro conector entra depois na mesma matriz.
- **`ruleKey`** — a identidade estável de cada regra dentro do pack: é por ela que o sync casa a regra do arquivo com a regra instalada (o nome é rótulo livre; renomear no pack **não** é remover+criar). A mesma `ruleKey` pode existir em packs diferentes: a identidade é o par (pack, `ruleKey`).
- **Gêmea** — a mesma detecção entregue a dois públicos: a regra de um pack declara `twinOf` apontando a regra-casa de outro pack, com a mesma condição e o mesmo conector. As 5 gêmeas de hoje vivem na área de conformidade.
- **Matriz gerenciada** — a matriz criada pela instalação do pack: a MAV é dona de QUAIS regras ela contém; o cliente é dono da ativação e dos overrides.
- **Sync** — reconciliação automática entre o pack e o conteúdo instalado, a cada upgrade de pack.
- **Pack descontinuado** — pack cujo conteúdo foi para outros packs (`deprecated.replacedBy`): continua no catálogo, mas não é oferecido nem instala, e no tenant que já o tem o sync o esvazia.

## Caminho feliz

1. No assistente de onboarding (ou por `installContentPack`), o tenant escolhe **um pack por execução** — uma área — e o instala.
2. A instalação cria as regras (origem PACK) e a matriz gerenciada — que nasce **inativa**: a ativação é do cliente, sem exceção.
3. O cliente define destinatários e cadência **dessa** matriz, ajusta `enabled`/`notify`/cooldown por regra e ativa a matriz.
4. Para outra área, o cliente executa o assistente de novo: a fonte já conectada é reaproveitada; com um único pack instalado, ele vem pré-selecionado, e escolher outro pack descarta a matriz pré-selecionada — o passo seguinte instala a área escolhida e configura a matriz dela.
5. Quando a MAV publica uma versão nova do pack, o sync atualiza o **conteúdo** das regras já instaladas — condição, criticidade sugerida e conector (`connectorType`) — casando por `ruleKey`; o **texto** não entra nesse diff (*Limitações conhecidas*, adiante). Regra que o pack passou a trazer é criada com o texto do arquivo; regra que saiu do pack é desabilitada, nunca apagada.
6. As escolhas do cliente atravessam o upgrade intactas.

## Estados e transições

| Estado | Significado | O que provoca |
|---|---|---|
| Catálogo carregado | Catálogo conferido em duas camadas: a estrutura de cada pack (a mesma validação do install e do sync) e as relações entre packs — todo `replacedBy` existe e é pack vivo, e cada gêmea tem casa que existe, não é gêmea, tem a mesma `ruleKey`, a mesma condição e o mesmo conector efetivo, e fica num pack vivo quando a gêmea é viva. Catálogo inconsistente derruba o boot do `srv` e do worker (os dois saem com código 1), nomeando pack e regra | Boot do `srv` e do worker |
| Pack válido | Pack aceito na validação estrutural (`ruleKey` obrigatório e único, forma de `deprecated` e de `twinOf`) | Instalação e sync do pack |
| Matriz gerenciada inativa | Instalada, nada roda | Instalação do pack |
| Matriz gerenciada ativa | Regras do pack em avaliação | Ativação pelo cliente |
| Regra desabilitada pelo sync | Saiu do pack; permanece no tenant desligada | Upgrade de pack sem a regra |
| Pack descontinuado | Esvaziado pelo sync: regras desabilitadas, vínculos removidos, matriz republicada vazia. A matriz permanece, com o `active` que o cliente deixou, e só o cliente a desativa | Versão nova do pack com `deprecated` + passada do sync |

## Regras de negócio, limites e defaults

- O sync **nunca toca** `notify` e `cooldownMinutes` de regra existente, nem o `active` da matriz, nem os overrides dos vínculos que permanecem, nem o escopo e os destinatários da matriz — só conteúdo ([ADR-0022](../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md)). O `enabled` de regra ele só escreve para desabilitar: a regra que saiu do pack e todas as regras de um pack descontinuado. O vínculo da regra que saiu do pack, e todos os vínculos de um pack descontinuado, são removidos junto com os seus overrides.
- Regra nova instalada nasce com `enabled: true`, `notify` ligado (salvo o pack dizer o contrário) e **cooldown default de 60 minutos** quando o pack não define (fixo do produto; ajustável por regra pelo cliente).
- `ruleKey` duplicado ou ausente **rejeita o pack inteiro** na validação.
- Customizar conteúdo de regra de pack = **copiar** a regra (a cópia é do cliente); o conteúdo da regra gerenciada é imutável pelo cliente.
- **Gêmea é linha própria.** Instalar a área da gêmea cria outra regra no tenant, e com as duas matrizes ativas o mesmo evento gera **2 achados** — um por matriz, cada um no resumo do seu público; o cooldown de uma não cala a outra. A paridade (mesma `ruleKey`, mesma condição — `definition`, ou `field`/`operator`/`value` na v1 —, mesmo conector) é conferida no carregamento do catálogo; criticidade, cooldown e `notify` são livres por pack.
- **Área protegida.** As regras da área de conformidade (`baselineProtected`) não podem ser removidas nem desligadas no catálogo (`Rules.enabled`); o cliente desliga cada uma na matriz (`MatrixRules.enabled`) ou desativa a matriz da área (`setMatrixActive`). As das outras áreas o cliente também desliga no catálogo, regra a regra.
- **Pack descontinuado** não aparece na lista, não instala (409 `content_pack_deprecated`, com os substitutos em `replacedBy`) e, sem matriz gerenciada no tenant, o sync não cria uma.
- **Decisão ADIADA — instalar todas as áreas numa execução do assistente.** Hoje o cliente repete o fluxo por área (ou chama `installContentPack` uma vez por área). Gatilho: 1º tenant produtivo com as 4 áreas instaladas. Sede: a frente de UI que reorganizar o passo 2 do assistente ([PLAN_CTX_PACKS_AUDITLOG_POR_AREA §3.1](../work/done/PLAN_CTX_PACKS_AUDITLOG_POR_AREA.md)).

## Onde vive tecnicamente (ponte)

| Aspecto | Contrato/Detalhe | Onde |
|---|---|---|
| Validação e identidade do pack | `assertValid`: dedup de `ruleKey`, forma de `deprecated` e de `twinOf` | `srv/lib/content-packs.js` |
| Consistência do catálogo | `assertValid` em cada pack e `assertCatalogConsistent` (`replacedBy` existente e vivo; gêmea com casa que não é gêmea, mesma `ruleKey`, mesma condição e mesmo conector efetivo, em pack vivo), chamados por `catalog()` antes de memoizar | `srv/lib/content-packs.js` |
| Catálogo no boot | `packs.catalog()` no `bootstrap` do `srv` e no `main()` do worker | `srv/server.js`, `srv/worker/index.js` |
| Instalação e lista | 409 `content_pack_deprecated`; `listContentPacks` sem descontinuados | `srv/service.js` |
| Reconciliação no upgrade | sync de conteúdo, matriz nasce inativa, pack descontinuado esvaziado sem tocar `active` | `srv/lib/pack-sync.js` |
| Packs vivos | 4 áreas de Audit Log + conectividade | `srv/packs/btp-auditlog-identity.v1.json`, `srv/packs/btp-auditlog-security.v1.json`, `srv/packs/btp-auditlog-compliance.v1.json`, `srv/packs/btp-auditlog-platform.v1.json`, `srv/packs/connectivity-baseline.v1.json` |
| Packs descontinuados | `2.0.0`, `deprecated.replacedBy` = as 4 áreas; as regras continuam no arquivo | `srv/packs/btp-audit-baseline.v1.json`, `srv/packs/btp-auditlog-corpus.v1.json` |
| Retirada de pack com tenant instalado | release em 2 deploys | [RUNBOOK_DESCONTINUACAO_DE_PACK](../operations/runbooks/RUNBOOK_DESCONTINUACAO_DE_PACK.md) |
| Decisão de imutabilidade + cópia | ADR | [ADR-0022](../architecture/adr/ADR-0022-content-packs-built-in-sync-e-copia.md) |

## Interação com outras capacidades

- Instala regras e matrizes no modelo de [Regras, versões e matrizes](01_Regras_Versoes_Matrizes.md) — publicação e ativação seguem as regras de lá.
- Os textos do pack chegam ao e-mail de [notificação](04_Notificacao_e_Digest.md) na língua em que foram gravados no tenant.
- O assistente de onboarding instala um pack por execução — [api/05_Autorizacao_e_Onboarding.md](../api/05_Autorizacao_e_Onboarding.md).

## Dívida técnica e planos

### Dívida técnica atual

- [ ] `DT-CTX-UPSERT-PACK-GUARD-01` — a imutabilidade do conteúdo gerenciado vale só no PATCH; `UpsertSimpleRule` reescreve campos de conteúdo de regra PACK sem passar pelo guard ([DIVIDAS_PENDENTES](../debt/DIVIDAS_PENDENTES.md)).
- [ ] `DT-CTX-I18N-BACKEND-01` (recorte packs) — o texto do pack é **gravado** no tenant numa língua só; servir multilíngue exige decisão de produto ([DIVIDAS_PENDENTES](../debt/DIVIDAS_PENDENTES.md)).

### Limitações conhecidas

- Instalação de uma área por execução do assistente (decisão ADIADA acima).
- Desinstalar pack não existe: a matriz de um pack descontinuado permanece no tenant, vazia, e o cliente a desativa quando quiser.
- Corrigir o **texto** de um pack no catálogo não alcança quem já o instalou: `name` e `description` estão fora de `CONTENT_FIELDS`, então o diff do sync não os enxerga — nem com versão nova —, e a tradução na leitura só troca o que o catálogo ainda conhece, o que deixa de valer para o texto anterior no instante em que ele sai do arquivo. O tenant fica com o texto da instalação até ser corrigido nele mesmo.

### Planos futuros

_Sem itens registrados._

### Fora do escopo deste documento

- Contrato das actions de instalação/upgrade — [api/01_Motor_de_Regras.md](../api/01_Motor_de_Regras.md).
