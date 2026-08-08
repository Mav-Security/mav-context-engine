# ADR-0022 — Content packs built-in permanentes: imutáveis no tenant, sync automático e customização por cópia

Conteúdo managed vive no repo do produto (built-in, permanente); tenant recebe updates por política `pack-sync`, customiza só por cópia, e todo update vira RuleVersion local.

## Contexto

A F2 entregou content packs como arquivos versionados em `srv/packs/*.json`, com instalação idempotente por `packId` e regras `origin: PACK` (baseline protegida contra edição/remoção). A F4, medindo o Audit Log real, encontrou uma regra do pack baseline **morta desde a instalação** (`CONTAINS 'servicekey'` — o BTP emite `service-binding.*`; os dados reais do tenant DEV trazem 20 ocorrências que a regra corrigida casaria). O JSON do catálogo foi corrigido, mas a instalação idempotente **não reprocessa conteúdo**: o tenant que já instalou segue com a regra inerte — o pior falso conforto num produto de detecção. Isso abriu a [DT-CTX-PACK-UPGRADE-01](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md) com três perguntas de produto: upgrade automático ou explícito? o que fazer com regra de pack editada pelo cliente? baseline pode mudar sem ação humana?

O operador decidiu a linha em 2026-08-08 (conversa da F4): conteúdo managed **imutável** dentro do sistema, customização por **cópia**, atualização **automática por job**, catálogo **built-in como caminho permanente** (sem feed externo), com packs por região no futuro e publicação pública das regras como atividade de **negócio**, apartada do código. O produto criará múltiplos packs por área (gestão de acessos, segurança, operação, …) e possivelmente por jurisdição (ex.: pack LGPD só faz sentido no Brasil).

Duas invariantes existentes condicionam a solução: o versionamento imutável de `RuleVersions` (F2 — publicar é o ato que passa a valer; reversão = republicar) e o registry de **políticas periódicas** do worker (F4 — trabalho recorrente por tenant que não é job de fila).

## Decisão

Adotamos o ciclo de vida de conteúdo managed em cinco regras:

1. **Catálogo built-in é o canal permanente.** A fonte de verdade do conteúdo é `srv/packs/*.json` no repositório do produto; a distribuição é o deploy (um deploy atualiza o catálogo de todas as instalações). O CI é gate de conteúdo: o teste `PACK×TABELA` (`test/lib/test-normalize.js`) impede regra que case `eventType` que nenhum mapper emite. **Não existe** feed externo, endpoint de conteúdo nem leitura de repositório público pelo produto — nem agora, nem como evolução planejada.
2. **Regra managed é imutável no tenant — na dimensão CONTEÚDO.** Em regras `origin: PACK`, o cliente não altera `field/operator/value/criticality` (a definição da detecção). O **estado operacional** (`enabled`, `notify`, `cooldownMinutes`, roteamento) é do cliente e o sync o preserva — exceto em regra **baseline** (`baselineProtected`), que segue não-desativável e não-removível como hoje.
3. **Customização = cópia com proveniência.** Actions `copyContentPack(packId)` / `copyRule(rule)` criam regras `origin: USER`, sem proteção, registrando pack e versão de origem. Cópias nunca são tocadas pelo sync; a proveniência permite à UI apontar divergência da standard sem prometer merge.
4. **Sync automático por política `pack-sync`** (registry de políticas do worker, tick lento — ordem de horas — com execução pós-boot). Por tenant: pack instalado com versão < catálogo → sobrescreve o conteúdo de cada regra PACK (**publicando `RuleVersion` nova** — o snapshot local imutável é requisito de auditoria: histórico do tenant, rollback em 1 passo, `publishedBy` identificando o sync), cria regras novas do pack, **desativa com nota** (nunca deleta) regra que saiu do catálogo, e atualiza a trilha local do pack. Baseline atualiza sem ação humana — as salvaguardas são o versionamento imutável, a trilha e o gate de CI.
5. **Trilha local por tenant é dado de primeira classe.** `ContentPacks` registra a história daquele tenant (instalação, versão corrente, última execução/resultado do sync); as `RuleVersions` carregam o histórico por regra. Tenants com datas de onboarding diferentes têm trilhas diferentes — isso é correto e auditável, não é drift.

**Escopo:** vale para conteúdo de detecção distribuído pela MAV (content packs). NÃO vale para código/modelo (deploy normal), configuração do cliente (Sources/TenantSettings) nem para regras `origin: USER`. **Regionalização futura** (packs por jurisdição — LGPD/Brasil, EUA, EEA) é uma dimensão do catálogo built-in (elegibilidade por tenant na instalação/sync), nunca um canal de distribuição novo. **Publicação pública das regras** (marketing para equipes de segurança) é atividade de negócio totalmente apartada: o repositório público é derivado do catálogo, mantido fora do produto, e não participa de nenhuma cadeia técnica — o que elimina por construção o vetor de supply-chain sobre conteúdo de detecção.

## Alternativas rejeitadas

### Feed externo de conteúdo (endpoint MAV via destination, conteúdo assinado)

- **Descrição:** `MAV.connectorType=CONTENT_FEED` apontando para um serviço da MAV (ex.: `mavhub.com/getMatrix('security')`) devolvendo packs com manifest assinado (Ed25519); o produto sincroniza sem depender de deploy.
- **Motivo da rejeição:** decisão do operador — infraestrutura pública, custódia de chave de assinatura e superfície de supply-chain permanentes para resolver um problema que o deploy já resolve (a cadência de conteúdo pode acompanhar a cadência de release; o gate de CI sobre o conteúdo é desejável, não um estorvo). Multi-região não muda o cálculo: packs regionais continuam embarcados.

### Repositório GitHub público como canal técnico de distribuição

- **Descrição:** o produto leria os packs de um repo público (raw/releases), ganhando versionamento e CDN de graça.
- **Motivo da rejeição:** acoplaria a raiz de confiança da cadeia de detecção a uma conta de terceiro e criaria vetor direto de supply-chain (comprometer o repo = alterar o que todos os tenants detectam). A publicação pública **existe**, mas como marketing derivado e apartado — sem o produto jamais ler de lá.

### Merge de edições do cliente com conteúdo novo (three-way merge)

- **Descrição:** permitir edição de regra managed e mesclar com o conteúdo novo no upgrade, resolvendo conflitos.
- **Motivo da rejeição:** conflitos semanticamente indecidíveis (qual `value` vence numa regra de detecção?) e complexidade permanente. A cópia com proveniência entrega o mesmo valor — customização sem perder o rastro da origem — a custo estrutural zero, e elimina a pergunta "o que fazer com regra editada" por construção.

## Consequências

### Positivas

- Upgrade **seguro por construção**: sobrescrever conteúdo managed não destrói nada do cliente (estado preservado, cópias intocadas), e cada mudança é uma `RuleVersion` — rollback em 1 passo e trilha de auditoria de graça (reuso integral da F2).
- O caso real da F4 (regra `servicekey` morta no tenant DEV) se corrige sozinho no primeiro `pack-sync` após o deploy do catálogo corrigido.
- Conteúdo passa pelo CI antes de alcançar qualquer tenant — regra morta quebra a suíte, não o cliente.
- Zero infraestrutura nova; nenhum segredo ou chave de distribuição a custodiar.

### Negativas e custos aceitos

- **Cadência de conteúdo = cadência de deploy**: um hotfix de regra exige release do produto. Aceito — o deploy é barato, e o gate de CI sobre conteúdo é parte do valor.
- Cliente que quer variar um único parâmetro de regra managed precisa copiá-la (e a cópia não recebe updates). Aceito — a proveniência mitiga, e o caso comum ("só desligar/ajustar cooldown") é coberto pela separação conteúdo×estado.
- Packs regionais exigirão critério de elegibilidade por tenant (região do subaccount/`TenantSettings`) — trabalho da frente que os criar.
- A implementação (guards por dimensão conteúdo×estado, actions de cópia, política `pack-sync`, trilha em `ContentPacks`) é uma entrega própria — registrada em [DT-CTX-PACK-UPGRADE-01](../../debt/DIVIDA_TECNICA_CONSOLIDADA.md), agora acionável.

## Status

Aceita — 2026-08-08 *(aprovada pelo operador: "concordo com o 'ADR-0022', aprovado"; implementação definida como pré-etapa do PLAN da F5)*.
