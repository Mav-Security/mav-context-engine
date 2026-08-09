# ADR-0024 — Matrizes de regras como unidade de ativação (modelo do Sentinel; substitui ADR-0015)

Reintroduz a camada de matrizes espelhando o modelo provado do Sentinel: regra é DEFINIÇÃO de catálogo; o que se ativa, versiona, publica e reporta é a MATRIZ.

## Contexto

O ADR-0015 (2026-08-05) removeu deliberadamente a camada de matrizes: a regra referenciava fontes diretamente (`RuleSources`) e era a própria unidade de ativação (`Rules.enabled`). O custo foi declarado no ato: *"'conjuntos de regras' avançados (combinações nomeadas, publicação em bloco) ficam limitados ao que packs + versões oferecem — reavaliação exigiria ADR novo"*. Este é o ADR novo.

A reavaliação foi provocada por uma cadeia de fatos, não por preferência:

1. A onda de correção de arquitetura (2026-08-08) implementou o invariante de auditoria do operador ("publicar em draft deixa inativo") e, para isso, reintroduziu **meia** camada de conjunto — `ContentPacks.enabled` ligava/desligava o pack inteiro, mas só para conteúdo da MAV; conteúdo do cliente ficava solto e sempre ativo (finding F12: `copyRule` nascia detectando).
2. O operador diagnosticou a causa (2026-08-08): *"as regras existem como definição de monitoramento; o que são ativas são as matrizes (que possuem conjuntos de regra, endereço de notificadores etc)"* — e avaliou o modelo sem matrizes como **erro grave**: *"a gestão de regras fica muito difícil e complicada; a visibilidade e ações de ativar/desativar e logs/relatórios ficam muito dispersos; em cenários práticos, ao invés de 1~5 matrizes segregadas por área/tipo (ex.: compras / gestão de acessos / RH) seria necessário modificar manualmente dezenas de regras"*.
3. A referência (Sentinel) opera exatamente esse modelo em produção — `RuleMatrices` + `MatrixRules` + `MatrixVersions` + `DestinationMatrices` (`sentinel/db/schema.cds:44-160,346-385`) — com as propriedades que o produto precisa: `active` SEPARADO de `status` draft/published; **snapshot-only** (matriz nunca publicada é DORMENTE; matriz em draft continua avaliando a última versão publicada); publicação com snapshot imutável + hash; overrides por vínculo. Diretriz do operador: *"pode deixar essa parte do motor bem parecida com o feito no Sentinel, pois lá funcionou muito bem e os testes das funcionalidades foram feitos até a exaustão"*.

## Decisão

Adotamos a camada de matrizes do Sentinel, adaptada ao modelo deste produto (container = tenant). **A matriz é a unidade de ativação, versionamento, publicação e relatório; a regra é definição de catálogo e não é avaliada fora de uma matriz.**

1. **Entidades novas** (espelho do Sentinel, sem `orgUnit_ID` — o container HDI é a fronteira):
   - `RuleMatrices` — `name` (único no tenant), `description`, **`active`** (kill-switch operacional, com trilha `activeChangedBy/At`), `firstMatchWins`, `status` `draft|published`, `publishedVersion`, `draftVersion`, `publishedBy/At`, `origin` (`MAV|USER`), `baselineProtected`.
   - `MatrixRules` — vínculo N:N matriz↔regra com `enabled`, `sortOrder` e overrides por vínculo (`criticalityOverride`, `notifyOverride`, `cooldownMinutesOverride`).
   - `MatrixVersions` — snapshot imutável da publicação (`snapshotRules` JSON + `snapshotHash` SHA-256, `publishedBy/At`, `comment`).
   - `MatrixSources` — vínculo matriz↔fonte (com `active` e `processingOrder`); **sem vínculo = vale para todas as fontes** (preserva o zero-config da baseline — divergência deliberada do Sentinel, que exigia vínculo explícito).
2. **Semântica de avaliação (o coração do Sentinel):** o classifier avalia somente matrizes `active = true` **e** com `publishedVersion` não-nula, usando o **snapshot** da versão publicada (conteúdo pinado). Matriz nunca publicada é dormente; matriz em draft com publicação anterior continua avaliando a versão publicada. `firstMatchWins = true` para no primeiro vínculo (por `sortOrder`) que casar. Divergência deliberada: os flags de **liveness** (`RuleMatrices.active`, `MatrixRules.enabled`, `Rules.enabled`, `MatrixSources.active`) são lidos **ao vivo**, não do snapshot — o estado operacional do cliente vale imediatamente (contrato do ADR-0022), enquanto o conteúdo só muda por publicação.
3. **Publicar ≠ ativar (invariante de auditoria do operador):** `publishMatrix` gera versão+snapshot e nunca toca `active`; `setMatrixActive` é ato separado com trilha. Matriz criada ou copiada nasce `status: draft`, `active: false` e sem versão — inerte por construção até publicar E ativar. `discardDraft` e `rollbackMatrix` (republicação de versão anterior) completam o ciclo, como no Sentinel.
4. **Content packs instalam COMO matriz:** `installContentPack` cria as regras de catálogo (como hoje) **e** a matriz gerenciada (`origin MAV`, `baselineProtected` herdado), vinculando as regras e publicando a v1 — **nascendo INATIVA**: o cliente decide quais matrizes ativa (refinamento do operador, 2026-08-08); a ativação é SEMPRE ato do cliente, para qualquer matriz — não existe guarda que impeça desativar a baseline (o `baselineProtected` protege o CONTEÚDO, nunca o estado operacional). A matriz gerenciada nasce com os valores sugeridos (overrides/cooldown default do catálogo), e o cliente é livre para ajustá-los. O `pack-sync` continua dono do CONTEÚDO (regras por `ruleKey` + composição dos vínculos) e **republica** a matriz gerenciada (`publishedBy: 'pack-sync'`), preservando o estado operacional do cliente (`active` da matriz, `enabled` de vínculos/regras). `ContentPacks` volta a ser só o registro de instalação/sync (os campos `enabled/origin/enabledChangedBy/At` criados na onda de correção migram para a matriz — `setPackEnabled` morre em favor de `setMatrixActive`).
5. **Customização = cópia de matriz:** `copyMatrix` cria matriz `origin USER` em draft inativo, com os vínculos apontando para as MESMAS regras de catálogo (o cliente então troca/copia regras à vontade — `copyRule` permanece, e a cópia avulsa fica **inerte até ser vinculada a uma matriz**, exatamente o modelo mental do operador). `copyContentPack` morre em favor de `copyMatrix`.
6. **Detecção carrega a matriz:** `Findings` ganham a matriz que produziu o match; o dedup físico passa a `(event, rule, matrix)` (a mesma regra via duas matrizes são dois findings — semântica do Sentinel, base dos relatórios por matriz). `RuleSources` morre (o escopo por fonte é da matriz).
7. **Notificação é POR MATRIZ** (refinamento do operador, 2026-08-08 — divergência deliberada do Sentinel, onde era por orgUnit): cada matriz carrega a própria lista de destinatários (`MatrixNotificationTargets`) e o próprio canal (`SMTP_CENTRAL` hoje; `TENANT_SMTP + lista` e `ANS + atributos` chegam na F5b). O digest agrupa achados por matriz e envia um e-mail por matriz, à lista dela; a lista plana por tenant (`NotificationTargets`) morre. O kill-switch global do digest (`NotificationSettings.digestEnabled`) permanece por tenant.
8. **O que o ADR-0015 decidiu e SOBREVIVE** (este ADR o substitui por inteiro, então re-afirma): nenhum discriminador de tenant no modelo (container é a fronteira); nenhuma hierarquia organizacional; `RuleVersions` imutáveis por regra continuam (histórico/simulação/reversão de CONTEÚDO, usados pelo Change Gate e pelo pack-sync); content packs como artefato de primeira classe.
9. **Fora do escopo agora** (chegam com gatilho próprio, não junto): flags `compliance/realtime` por matriz (um pipeline só; realtime é F5b), DSL avançado de regra (`evaluateWhen` — harvest §1.5-④), canais avançados por matriz (`TENANT_SMTP`/`ANS` — F5b; a ESTRUTURA por matriz da decisão 7 já nasce agora, com o canal central).

## Alternativas rejeitadas

### Manter a regra como unidade e consertar só a cópia (opção B da DT-CTX-ATIVACAO-UNIDADE-01)

- **Descrição:** cópia avulsa nasceria inativa; UI evitaria a palavra "matriz"; ~1 linha de correção.
- **Motivo da rejeição:** rejeitada pelo operador com cenário concreto — gestão por área/tipo (compras / acessos / RH) exigiria modificar dezenas de regras manualmente onde 1–5 matrizes resolvem; visibilidade de relatórios e trilha de ativação ficam dispersas por regra. O sintoma da cópia era só a ponta do problema.

### "Grupos" leves (tag/atributo em Rules) sem versionamento próprio

- **Descrição:** um campo `group` em `Rules` + ações em massa por grupo, sem entidades novas.
- **Motivo da rejeição:** não entrega publicação em bloco com snapshot auditável, nem trilha de ativação do conjunto, nem relatório por versão de matriz — e criaria um TERCEIRO modelo (nem o limpo do 0015, nem o provado do Sentinel), sem referência testada.

### Portar o modelo do Sentinel por inteiro (com orgUnits, realtime, DSL e notifyChannel)

- **Descrição:** máxima fidelidade — copiar também a hierarquia organizacional, os modos de processamento e o DSL.
- **Motivo da rejeição:** arrasta o que os ADRs 0014/0015 descartaram com razão que permanece válida (container é a fronteira; hierarquia = custo espalhado por ~29 tabelas na referência) e viola o invariante 11 (infraestrutura sem consumidor: não há realtime-worker nem canais por matriz nesta fase).

## Consequências

### Positivas

- Gestão como o operador descreveu: 1–5 matrizes por área/tipo, ativar/desativar em bloco com trilha, relatórios e visibilidade por conjunto — o modelo que os clientes do Sentinel já validaram em produção.
- Publicação em dois atos (publicar ≠ ativar) vira estrutura, valendo igual para conteúdo MAV e do cliente — fecha a assimetria da DT-CTX-ATIVACAO-UNIDADE-01 pela raiz.
- Snapshot imutável com hash dá ao relatório e à auditoria uma âncora estável por versão de matriz.

### Negativas e custos aceitos

- **Churn assumido:** `ContentPacks.enabled/origin/trilha` e `setPackEnabled`, entregues dias antes na onda de correção, morrem em favor da matriz — retrabalho aceito conscientemente pelo operador ao decidir com o dado novo ("é uma mudança profunda de arquitetura mas precisa ser feita").
- Migração de dados obrigatória no DEV (pack instalado → matriz gerenciada publicada; `RuleSources` é removida) e reescrita de parte das suítes de classifier/packs/notify.
- +4 entidades e um ciclo editorial (draft→publish→active) que a UI da F7 precisa expor com clareza — complexidade real, comprada em troca da gestão em bloco.
- Regra recém-criada não detecta até ser vinculada a uma matriz publicada e ativa — é o comportamento DESEJADO pelo operador, mas exige onboarding claro na UI (wizard da F7).

## Status

Aceita — 2026-08-08 (decisão do operador na mesma data, verbatim: *"é uma mudança profunda de arquitetura mas precisa ser feita. crie o ADR novo e faça todas as alterações […] o modelo do sentinel funcionava muito bem e deve ser feito o mais parecido possível"*). Substitui o [ADR-0015](archived/ADR-0015-modelo-de-dados-limpo.md) (arquivado).

*Revisada pelo operador em 2026-08-08, ANTES do início da execução (nenhum consumidor existia): (a) matriz gerenciada nasce INATIVA — ativação é sempre ato do cliente, sem guarda de baseline no estado operacional (decisão 4); (b) destinatários e canal de notificação são POR MATRIZ (decisão 7, divergindo do Sentinel). O template de e-mail gerenciado é decisão própria: [ADR-0025](ADR-0025-template-de-notificacao-gerenciado.md).*
