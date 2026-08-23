# ADR-0024 — Matrizes de regras como unidade de ativação (modelo do Sentinel; substitui ADR-0015)

A camada de matrizes espelha o modelo do Sentinel: regra é DEFINIÇÃO de catálogo; o que se ativa, versiona, publica e reporta é a MATRIZ.

## Contexto

Um produto de monitoramento por regras precisa escolher **qual objeto é a unidade de ativação** — aquilo que se liga, se desliga, se versiona, se publica e sobre o que se reporta. A escolha é entre a regra individual e um conjunto nomeado de regras, e as duas opções não são equivalentes.

**A regra como unidade não corresponde à forma como o monitoramento é gerido.** Decisões de monitoramento são tomadas por área ou por tema (compras, gestão de acessos, RH), não regra a regra: quem decide "suspender o monitoramento de compras" quer um ato, e com a regra como unidade precisa de dezenas de atos manuais — sem garantia de ter alcançado todas. Pior que o esforço é a dispersão: a trilha de ativação, a visibilidade do que está ligado e os relatórios ficam espalhados por dezenas de objetos, sem nenhum lugar onde a intenção original esteja registrada. A regra é uma **definição** — o enunciado do que caracteriza um achado; o que uma organização ativa é um **conjunto nomeado e endereçado**: quais regras, sobre quais fontes, notificando quem.

**Publicar e ativar são atos distintos, com responsáveis e riscos distintos.** Congelar conteúdo (o que passa a valer) e ligar a detecção (se vale agora) atendem a perguntas diferentes; fundi-los faz de todo salvamento editorial uma mudança de comportamento em produção e destrói a auditabilidade — não há como responder "o que estava valendo quando este achado foi gerado". Separá-los cria um estado inerte por construção (definido, não vigente), que é exatamente o que um ciclo editorial auditável exige.

**Conteúdo do fornecedor e conteúdo do cliente precisam da MESMA estrutura de ativação.** Qualquer assimetria — conjunto para um lado, itens soltos para o outro — produz objetos ativos por construção, sem que ninguém tenha decidido ativá-los. É a mesma falha, seja qual for a origem do conteúdo.

**Duas propriedades em tensão dentro do conjunto ativado:** o conteúdo avaliado deve ser **pinado** (previsível e reproduzível: um achado precisa ser explicável pelo que estava publicado), enquanto o estado operacional deve ser **vivo** (um kill-switch que só vale na próxima publicação não é um kill-switch). A decisão precisa separar essas duas naturezas em vez de escolher uma.

**Fidelidade a um modelo de referência tem limite.** Espelhar um modelo já exercitado poupa a redescoberta de armadilhas de um ciclo editorial, mas importar o que não se aplica — hierarquia organizacional, discriminador de tenant, infraestrutura sem consumidor — traz custo espalhado por todo o modelo em troca de nada. A fidelidade vale para a mecânica do ciclo, não para as fronteiras de multitenancy, que são decididas em outra sede ([ADR-0014](ADR-0014-hana-cloud-e-cds-mtxs.md)).

## Decisão

Adotamos a camada de matrizes do Sentinel, adaptada ao modelo deste produto (container = tenant). **A matriz é a unidade de ativação, versionamento, publicação e relatório; a regra é definição de catálogo e não é avaliada fora de uma matriz.**

1. **Entidades novas** (espelho do Sentinel, sem `orgUnit_ID` — o container HDI é a fronteira):
   - `RuleMatrices` — `name` (único no tenant), `description`, **`active`** (kill-switch operacional, com trilha `activeChangedBy/At`), `firstMatchWins`, `status` `draft|published`, `publishedVersion`, `draftVersion`, `publishedBy/At`, `origin` (`MAV|USER`), `baselineProtected`.
   - `MatrixRules` — vínculo N:N matriz↔regra com `enabled`, `sortOrder` e overrides por vínculo (`criticalityOverride`, `notifyOverride`, `cooldownMinutesOverride`).
   - `MatrixVersions` — snapshot imutável da publicação (`snapshotRules` JSON + `snapshotHash` SHA-256, `publishedBy/At`, `comment`).
   - `MatrixSources` — vínculo matriz↔fonte (com `active` e `processingOrder`); **sem vínculo = vale para todas as fontes** (preserva o zero-config da baseline — divergência deliberada do Sentinel, que exigia vínculo explícito).
2. **Semântica de avaliação (o coração do Sentinel):** o classifier avalia somente matrizes `active = true` **e** com `publishedVersion` não-nula, usando o **snapshot** da versão publicada (conteúdo pinado). Matriz nunca publicada é dormente; matriz em draft com publicação anterior continua avaliando a versão publicada. `firstMatchWins = true` para no primeiro vínculo (por `sortOrder`) que casar. Divergência deliberada: os flags de **liveness** (`RuleMatrices.active`, `MatrixRules.enabled`, `Rules.enabled`, `MatrixSources.active`) são lidos **ao vivo**, não do snapshot — o estado operacional do cliente vale imediatamente (contrato do ADR-0022), enquanto o conteúdo só muda por publicação.
3. **Publicar ≠ ativar (invariante de auditoria do operador):** `publishMatrix` gera versão+snapshot e nunca toca `active`; `setMatrixActive` é ato separado com trilha. Matriz criada ou copiada nasce `status: draft`, `active: false` e sem versão — inerte por construção até publicar E ativar. `discardDraft` e `rollbackMatrix` (republicação de versão anterior) completam o ciclo, como no Sentinel.
4. **Content packs instalam COMO matriz:** `installContentPack` cria as regras de catálogo **e** a matriz gerenciada (`origin MAV`, `baselineProtected` herdado), vinculando as regras e publicando a v1 — **nascendo INATIVA**: o cliente decide quais matrizes ativa; a ativação é SEMPRE ato do cliente, para qualquer matriz — não existe guarda que impeça desativar a baseline (o `baselineProtected` protege o CONTEÚDO, nunca o estado operacional). A matriz gerenciada nasce com os valores sugeridos (overrides/cooldown default do catálogo), e o cliente é livre para ajustá-los. O `pack-sync` é dono do CONTEÚDO (regras por `ruleKey` + composição dos vínculos) e **republica** a matriz gerenciada (`publishedBy: 'pack-sync'`), preservando o estado operacional do cliente (`active` da matriz, `enabled` de vínculos/regras). `ContentPacks` é somente o registro de instalação/sync: estado operacional e trilha de ativação não vivem no pack e sim na matriz — não existe ação de habilitar/desabilitar pack, o kill-switch é `setMatrixActive`.
5. **Customização = cópia de matriz:** `copyMatrix` cria matriz `origin USER` em draft inativo, com os vínculos apontando para as MESMAS regras de catálogo (o cliente então troca/copia regras à vontade — a cópia avulsa de regra por `copyRule` fica **inerte até ser vinculada a uma matriz**). A cópia se dá no nível da matriz, nunca no do pack: não existe `copyContentPack`.
6. **Detecção carrega a matriz:** `Findings` ganham a matriz que produziu o match; o dedup físico é `(event, rule, matrix)` (a mesma regra via duas matrizes são dois findings — semântica do Sentinel, base dos relatórios por matriz). Não existe vínculo direto regra↔fonte (`RuleSources`): o escopo por fonte é da matriz.
7. **Notificação é POR MATRIZ** (divergência deliberada do Sentinel, onde a lista era por orgUnit): cada matriz carrega a própria lista de destinatários (`MatrixNotificationTargets`) e o próprio canal — `SMTP_CENTRAL` é o canal de partida, e canais adicionais (`TENANT_SMTP + lista`, `ANS + atributos`) entram como valor novo do mesmo campo, sem mudança estrutural. O digest agrupa achados por matriz e envia um e-mail por matriz, à lista dela; não existe lista plana por tenant (`NotificationTargets`) — destinatário é sempre de uma matriz. O kill-switch global do digest (`NotificationSettings.digestEnabled`) é por tenant.
8. **O que o ADR-0015 decidiu e SOBREVIVE** (este ADR o substitui por inteiro, então re-afirma): nenhum discriminador de tenant no modelo (container é a fronteira); nenhuma hierarquia organizacional; `RuleVersions` imutáveis por regra continuam (histórico/simulação/reversão de CONTEÚDO, usados pelo Change Gate e pelo pack-sync); content packs como artefato de primeira classe.
9. **Fora do escopo desta decisão** (cada um exige gatilho próprio, e nenhum entra junto): flags `compliance/realtime` por matriz (o pipeline é único), DSL avançado de regra (`evaluateWhen`), canais avançados por matriz (`TENANT_SMTP`/`ANS`) — a ESTRUTURA por matriz da decisão 7 já os acomoda, sem mudança de modelo, quando existirem.

## Alternativas rejeitadas

### Manter a regra como unidade e consertar só a cópia

- **Descrição:** cópia avulsa de regra nasceria inativa; a UI evitaria a palavra "matriz"; correção pontual, de escopo mínimo.
- **Motivo da rejeição:** trata o sintoma e deixa a causa — a ausência de uma unidade de ativação. Gestão por área/tipo (compras / acessos / RH) continuaria exigindo dezenas de edições manuais onde 1–5 matrizes resolvem, e visibilidade, relatórios e trilha de ativação continuariam dispersos por regra.

### "Grupos" leves (tag/atributo em Rules) sem versionamento próprio

- **Descrição:** um campo `group` em `Rules` + ações em massa por grupo, sem entidades novas.
- **Motivo da rejeição:** não entrega publicação em bloco com snapshot auditável, nem trilha de ativação do conjunto, nem relatório por versão de matriz — e criaria um TERCEIRO modelo (nem o limpo do 0015, nem o provado do Sentinel), sem referência testada.

### Portar o modelo do Sentinel por inteiro (com orgUnits, realtime, DSL e notifyChannel)

- **Descrição:** máxima fidelidade — copiar também a hierarquia organizacional, os modos de processamento e o DSL.
- **Motivo da rejeição:** arrasta o que os ADRs 0014/0015 descartaram com razão que permanece válida (o container é a fronteira de tenant; hierarquia organizacional espalha custo por praticamente toda tabela do modelo) e viola o invariante de não materializar infraestrutura sem consumidor — não há realtime-worker nem canais adicionais por matriz no escopo desta decisão.

## Consequências

### Positivas

- Gestão em bloco na granularidade em que o monitoramento é decidido: 1–5 matrizes por área/tipo, ativar/desativar com trilha, relatórios e visibilidade por conjunto.
- Publicação em dois atos (publicar ≠ ativar) é estrutura, e vale igual para conteúdo MAV e do cliente — elimina pela raiz a assimetria entre conteúdo gerenciado e conteúdo próprio.
- Snapshot imutável com hash dá ao relatório e à auditoria uma âncora estável por versão de matriz.

### Negativas e custos aceitos

- **Churn assumido:** o estado operacional sai do pack — qualquer superfície de ativação por pack (campo `enabled`, `origin`, trilha, ação `setPackEnabled`) é descartada em favor da matriz. Manter as duas seria manter duas unidades de ativação, e é justamente isso que a decisão proíbe.
- Base que já tenha packs instalados exige migração de dados (pack instalado → matriz gerenciada publicada; o vínculo regra↔fonte deixa de existir) e reescrita de parte das suítes de classifier/packs/notify.
- +4 entidades e um ciclo editorial (draft→publish→active) que a UI precisa expor com clareza — complexidade real, comprada em troca da gestão em bloco.
- Regra recém-criada não detecta até ser vinculada a uma matriz publicada e ativa — é o comportamento DESEJADO, mas exige onboarding claro na UI.

## Status

Aceita — 2026-08-08 (decisão do operador na mesma data, verbatim: *"é uma mudança profunda de arquitetura mas precisa ser feita. crie o ADR novo e faça todas as alterações […] o modelo do sentinel funcionava muito bem e deve ser feito o mais parecido possível"*). Substitui o [ADR-0015](archived/ADR-0015-modelo-de-dados-limpo.md) (arquivado).

*Revisada pelo operador em 2026-08-08, ANTES do início da execução (nenhum consumidor existia): (a) matriz gerenciada nasce INATIVA — ativação é sempre ato do cliente, sem guarda de baseline no estado operacional (decisão 4); (b) destinatários e canal de notificação são POR MATRIZ (decisão 7, divergindo do Sentinel). O template de e-mail gerenciado é decisão própria: [ADR-0025](ADR-0025-template-de-notificacao-gerenciado.md).*

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.
